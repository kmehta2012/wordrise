// Each browser publishes to its own slot. Merge by word and field so that two
// devices can study offline without replacing one another's unrelated answers.
const syncKey='wordrise:cloud:v1',headPrefix='wordrise:head:v1:',partPrefix='wordrise:part:v1:'
let account=null, pendingSync, syncBusy=false, syncAgain=false, syncStage='off', syncText='', sdkPromise, lastPull=0, lastEdit=Date.now()
const seenHeads=new Map()
try{account=JSON.parse(localStorage.getItem(syncKey)||'null')}catch{}
const encoded=v=>JSON.stringify(v)
function entriesOf(d){
  const m=new Map()
  for(const [w,c] of Object.entries(d.cards))m.set('c/'+w,c)
  for(const [w,n] of Object.entries(d.notes))m.set('n/'+w,n)
  for(const w of d.saved)m.set('s/'+w,true)
  for(const row of d.extra)m.set('x/'+row[0],row)
  for(const [day,ratings] of Object.entries(d.history))
    for(const [w,r] of Object.entries(ratings))m.set('h/'+day+'/'+w,r)
  for(const k of ['goal','theme','recall'])m.set(k,d[k]??true)
  const s=d.session
  if(s){
    m.set('p/'+s.day,{words:s.words,queue:s.queue})
    for(const w of s.retry)m.set('r/'+s.day+'/'+w,true)
  }
  return m
}
function editStamps(prev,d){
  const before=entriesOf(prev),after=entriesOf(d)
  // Deletions keep a revision, so cleared notes and undone ratings stay cleared.
  const clocks=Object.assign(Object.create(null),prev._v||{})
  let t=Date.now()
  for(const v of Object.values(clocks))if(v>=t)t=v+1
  for(const k of new Set([...before.keys(),...after.keys()])){
    if(encoded(before.get(k))!==encoded(after.get(k)))clocks[k]=t
  }
  d._v=clocks
}
function stamp(d,m,key){
  const t=d._v?.[key]
  if(Number.isSafeInteger(t)&&t>0)return t
  if(!m.has(key))return 0
  if(key==='goal'&&d.goal===10||key==='theme'&&d.theme===0||key==='recall'&&d.recall!==false)return 1
  if(key.startsWith('p/')&&!Object.keys(d.session.marks).length)return 1
  if(key.startsWith('c/'))return Date.parse(m.get(key).last+'T00:00:00Z')||2
  return 2
}
function mergeStudy(local,remote){
  const a=entriesOf(local),b=entriesOf(remote),out=blank(),data=new Map(),clocks=Object.create(null)
  const day=[local.session?.day,remote.session?.day].filter(Boolean).sort().pop()
  for(const k of new Set([...a.keys(),...b.keys(),...Object.keys(local._v||{}),...Object.keys(remote._v||{})])){
    if((k.startsWith('r/')||k.startsWith('p/'))&&k.split('/')[1]!==day)continue
    const av=stamp(local,a,k),bv=stamp(remote,b,k)
    const src=av>bv||av===bv&&String(encoded(a.get(k)))>=String(encoded(b.get(k)))?a:b
    const v=src.get(k),[prefix,id,w]=k.split('/')
    const version=Math.max(av,bv)
    if(version>2||v===undefined)clocks[k]=version
    if(v===undefined)continue
    data.set(k,v)
    switch(prefix){
      case 'n':out.notes[id]=v;break
      case 's':out.saved.push(id);break
      case 'c':out.cards[id]=v;break
      case 'x':out.extra.push(v);break
      case 'h':(out.history[id]??={})[w]=v;break
      case 'theme':case 'goal':case 'recall':out[prefix]=v;break
    }
  }
  out._v=clocks
  const order=(prefix,x,y)=>(clocks[prefix+y]||0)-(clocks[prefix+x]||0)||x.localeCompare(y)
  out.extra.sort((x,y)=>order('x/',x[0],y[0]))
  out.saved.sort((x,y)=>order('s/',x,y))
  if(day){
    const plan=data.get('p/'+day),marks=out.history[day]||{}
    const words=[...new Set([...(plan?.words||[]),...Object.keys(marks)])]
    const retry=words.filter(w=>marks[w]===0&&data.has('r/'+day+'/'+w))
    const pending=w=>!Object.hasOwn(marks,w)||retry.includes(w)
    const queue=[...new Set([...(plan?.queue||[]),...words])].filter(w=>words.includes(w)&&pending(w))
    out.session={day,words,marks,retry,queue,undo:null}
  }
  validBackup(out)
  // Undo is local to the exact review it belongs to.
  if(local.session?.undo&&encoded(local.session.marks)===encoded(out.session?.marks)&&encoded(local.session.queue)===encoded(out.session?.queue)&&encoded(local.session.words)===encoded(out.session?.words)&&local.session.day===day&&encoded(out.cards[local.session.undo.w])===encoded(local.cards[local.session.undo.w]))out.session.undo=local.session.undo
  return out
}
function publicSnapshot(d){
  const copy={...d}
  if(copy.session)copy.session={...copy.session,undo:null}
  return encoded(copy)
}
function splitPayload(raw){
  const parts=[]
  for(let off=0;off<raw.length;){
    let end=Math.min(off+52000,raw.length)
    if(end<raw.length&&/[\uD800-\uDBFF]/.test(raw[end-1]))end--
    parts.push(raw.slice(off,end));off=end
  }
  return parts
}
function safeCloudState(d){
  validBackup(d)
  if(d._v!==undefined){
    if(!d._v||typeof d._v!=='object'||Array.isArray(d._v))throw Error('format')
    for(const [k,t] of Object.entries(d._v)){
      if(!/^(?:goal|theme|recall|[csnx]\/[a-z-]+|p\/\d{4}-\d\d-\d\d|[hr]\/\d{4}-\d\d-\d\d\/[a-z-]+)$/.test(k)||!Number.isSafeInteger(t)||t<0||t>9e15)throw Error('format')
    }
  }
  return d
}
async function fetchChanges(kv,cache){
  const all=await kv.list(headPrefix+'*',true)
  if(!Array.isArray(all))throw Error('format')
  const updates=[],parts=[]
  for(const {key,value:h} of all){
    if(!key.startsWith(headPrefix)||!h||!Number.isInteger(h.n)||h.n<1||h.n>240||typeof h.id!=='string'||typeof h.body!=='string'||![0,1].includes(h.slot))throw Error('format')
    if(cache.get(key)===h.id)continue
    const device=key.slice(headPrefix.length)
    const u={key,id:h.id,chunks:[h.body]}
    updates.push(u)
    for(let i=1;i<h.n;i++)parts.push({key:partPrefix+device+':'+h.slot+':'+i,u})
  }
  if(parts.length){
    const values=await kv.get(parts.map(p=>p.key))
    for(const [i,p] of parts.entries()){
      if(values[i]?.id!==p.u.id||typeof values[i].body!=='string')throw Error('changed')
      p.u.chunks.push(values[i].body)
    }
  }
  return {all,updates:updates.map(u=>({key:u.key,id:u.id,data:safeCloudState(JSON.parse(u.chunks.join('')))}))}
}
async function pushChanges(kv,device,raw,previous,guard){
  const chunks=splitPayload(raw),id=crypto.randomUUID(),slot=previous?.slot===1?0:1
  if(chunks.length>240)throw Error('size')
  // Write extra chunks first and switch the manifest last. A failed upload
  // leaves the previous generation available to the other devices.
  if(chunks.length>1){
    const batch=chunks.slice(1).map((body,i)=>({key:partPrefix+device+':'+slot+':'+(i+1),value:{id,body}}))
    guard()
    if(!await kv.set(batch,{disableSharing:true}))throw Error('storage')
  }
  guard()
  if(!await kv.set(headPrefix+device,{id,slot,n:chunks.length,body:chunks[0]},{disableSharing:true}))throw Error('storage')
  return id
}
function rememberAccount(a){
  localStorage.setItem(syncKey,encoded(a));account=a
}
function saveLocalChanges(prev,d){
  if(account?.enabled||prev?._v)editStamps(prev||blank(),d)
  if(account?.enabled){
    lastEdit=Date.now()
    if(!account.pending)rememberAccount({...account,pending:true})
    syncStatus('pending','Saved here. Syncing shortly…')
    scheduleSync(850)
  }
}
function sdk(){
  if(window.puter?.auth&&window.puter?.kv)return Promise.resolve(window.puter)
  if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://js.puter.com/v2/';script.async=true
    const tm=setTimeout(()=>reject(Error('sdk')),18000)
    script.onload=()=>{clearTimeout(tm);window.puter?.auth&&window.puter?.kv?resolve(window.puter):reject(Error('sdk'))}
    script.onerror=()=>{clearTimeout(tm);reject(Error('sdk'))}
    document.head.appendChild(script)
  }).catch(e=>{sdkPromise=null;throw e})
  return sdkPromise
}
function syncButton(){
  const on=account?.enabled,problem=syncStage==='error'||syncStage==='auth'
  return ib('cloud',problem?'CloudAlert':on?'CloudCheck':'Cloud',on?'Sync status':'Sync devices','sync-trigger '+(problem?'problem':on?'connected':'')+(on&&account.pending?' pending':''),22)
}
function syncStatus(stage,text){
  syncStage=stage;syncText=text
  const old=$('.sync-trigger')
  if(old)old.outerHTML=syncButton()
  if(modal.open&&modal.className==='cloud-panel')syncPanel()
}
function syncPanel(){
  const linked=account?.enabled,busy=['loading','signin','saving'].includes(syncStage)
  const info=syncText||'Local only. Your study data is saved in this browser.'
  const ready=linked&&syncStage!=='auth'
  const label=syncStage==='loading'?'Connecting…':syncStage==='signin'?'Waiting for sign-in…':syncStage==='sdkerror'?'Try again':linked?'Sign in again':'Sign in with Puter'
  openModal('Sync devices',`<p class="synccopy">${linked?`<b>${esc(account.name)}</b> · Puter<br>Use the same Puter account on your other devices. Changes sync after edits and when you return to Wordrise.`:'Sign in with the same Puter account on each device. Start on the device with your latest progress.'}</p>
   <div class="sync-info ${['error','auth','sdkerror'].includes(syncStage)?'error':''}" role="status">${esc(info)}</div>
   ${linked?'':'<p class="sub" style="margin-top:16px">Signing in merges this browser’s reviews, notes, bookmarks, custom words and settings with your account. Newer edits win when the same item changes. A copy stays here.</p>'}
   ${!ready?btn(syncStage==='sdkerror'?'cloud':'connect',label,'primary full',busy?'disabled':''):''}
   ${linked?`<div class="sync-actions">${ready?btn('syncnow',busy?'Syncing…':'Sync now','primary',busy?'disabled':''):''}${btn('disconnect','Turn off sync','soft',busy?'disabled':'')}</div>`:''}
   <p class="fine">Puter provides a monthly free allowance. Sync uses your account’s storage and usage quota. You can keep studying locally if you run out.</p>
   ${btn('backup',icon('Download',16)+'Export a backup','textbtn full')}`,'cloud-panel')
}
function startCloud(){
  if(location.protocol==='file:'){
    openModal('Sync devices','<p>Sync runs on the <a href="https://kmehta2012.github.io/wordrise/" target="_blank" rel="noopener">hosted Wordrise app</a>. Export here, then use Settings → Import there before signing in.</p>'+btn('backup','Export a backup','primary full'))
    return
  }
  if(lostStorage){openModal('Sync unavailable','<p>Enable site storage in your browser to connect your account.</p>');return}
  if(account?.enabled||syncStage==='signin'){syncPanel();return}
  syncStage='loading';syncText='Connecting to Puter…';syncPanel()
  sdk().then(()=>{if(syncStage==='loading')syncStatus('off','Local only. Ready to connect this browser.')}).catch(()=>syncStatus('sdkerror','Could not load Puter. Check your connection and try again.'))
}
async function connectAccount(){
  if(syncBusy||syncStage==='signin')return
  const api=window.puter
  if(!api?.auth){syncStatus('sdkerror','Could not load Puter. Please try again.');return}
  syncStatus('signin','Complete sign-in in the Puter window.')
  try{
    await api.auth.signIn({attempt_temp_user_creation:false,request_auth:true})
    const user=await api.auth.getUser()
    if(!user?.uuid||user.is_temp)throw Error('temporary')
    if(account?.uid&&user.uuid!==account.uid){
      await api.auth.signOut()
      syncStatus(account.enabled?'auth':'off','These local records belong to a different account. Sign in to the original account or use a separate browser profile.')
      return
    }
    rememberAccount({uid:user.uuid,name:user.username||'Connected',device:account?.device||crypto.randomUUID(),enabled:true,pending:true})
    seenHeads.clear();syncStatus('pending','Merging your study data…')
    await syncNow()
  }catch(e){syncStatus(account?.enabled?'auth':'off',e?.code==='popup_blocked'?'Allow the sign-in popup and try again.':'Sign-in did not finish. Your progress is still saved here.')}
}
async function disconnectCloud(){
  clearTimeout(pendingSync)
  if(account)rememberAccount({...account,enabled:false})
  seenHeads.clear()
  try{await window.puter?.auth?.signOut()}catch{}
  modal.close();syncStatus('off','Sync is off. Copies remain here and in your Puter account.');notify('Sync off · Local progress kept')
}
function scheduleSync(ms=0){
  if(!account?.enabled)return
  clearTimeout(pendingSync)
  pendingSync=setTimeout(()=>syncNow(),ms)
}
function refreshAfterSync(before,d){
  const old=shown(before.session||{words:[],queue:[]})
  state=d;indexDeck()
  if(state.session?.day!==current)state.session=session(current,candidates(state,ids,current).slice(0,state.goal))
  if(!practice&&!quiz&&old!==shown(state.session))resetFace()
  if(practice?.words.some(w=>!catalog.has(w))||quiz?.list.some(row=>!catalog.has(row.w))){practice=quiz=null;resetFace()}
  if(page==='bank'){header();renderResults()}else render()
}
async function syncNow(){
  if(!account?.enabled||lostStorage)return
  if(syncBusy){syncAgain=true;return}
  if(modal.open&&!['cloud-panel','word-detail','note-editor'].includes(modal.className)){scheduleSync(3500);return}
  if(!navigator.onLine){syncStatus('error','Offline. Changes are saved here and will sync when you reconnect.');return}
  syncBusy=true;syncAgain=false
  const device=account.device,uid=account.uid
  syncStatus('saving','Syncing…')
  try{
    const api=await sdk()
    const guard=()=>{
      if(!account?.enabled||account.uid!==uid||account.device!==device||!api.auth.isSignedIn())throw Error('login')
    }
    guard()
    const user=await api.auth.getUser()
    if(user?.uuid!==uid||user.is_temp)throw Error('login')
    const {all,updates}=await fetchChanges(api.kv,seenHeads)
    guard()
    if(modal.open&&modal.className!=='cloud-panel'&&updates.length){scheduleSync(3000);syncStatus('pending','Sync will resume when you finish editing.');return}
    const d=updates.reduce((s,u)=>mergeStudy(s,u.data),state)
    if(d!==state&&encoded(d)!==encoded(state)){
      const before=state
      if(!Object.keys(before.cards).length&&!Object.keys(before.session?.marks||{}).length&&before.goal!==d.goal&&d.session?.day===current&&!Object.keys(d.session.marks).length){
        const order=[...d.extra.map(r=>r[0]),...deck.map(r=>r[0])]
        setGoal(d,order,d.goal)
      }
      const raw=encoded(d)
      localStorage.setItem(storageKey,raw);revision=raw
      refreshAfterSync(before,d)
    }
    for(const item of updates)seenHeads.set(item.key,item.id)
    const own=all.find(h=>h.key===headPrefix+device)?.value
    if(account.pending||!own){
      const copy=publicSnapshot(state)
      const id=await pushChanges(api.kv,device,copy,own,guard)
      guard();seenHeads.set(headPrefix+device,id)
      if(copy===publicSnapshot(state))rememberAccount({...account,pending:false})
      else syncAgain=true
    }
    lastPull=Date.now()
    syncStatus(account.pending?'pending':'ok',account.pending?'New changes waiting to sync.':'Last synced at '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'.')
  }catch(e){
    if(account?.enabled){
      if(e?.message==='login')syncStatus('auth','Sign in again with the same Puter account. Your progress is saved here.')
      else syncStatus('error','Sync paused. Local progress is safe. Check your connection and Puter allowance, then retry.')
    }
  }finally{
    syncBusy=false
    if(syncAgain&&account?.enabled)scheduleSync(700)
  }
}
function watchCloud(){
  if(typeof window==='undefined')return
  if(account?.enabled)scheduleSync()
  const resume=()=>{if(!document.hidden&&account?.enabled&&syncStage!=='auth'&&(account.pending||Date.now()-lastPull>5000))scheduleSync(350)}
  window.addEventListener('online',resume)
  window.addEventListener('focus',resume)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&account?.pending&&!syncBusy)syncNow()
    else resume()
  })
  window.addEventListener('storage',e=>{
    if(e.key!==syncKey)return
    try{account=JSON.parse(e.newValue||'null');seenHeads.clear();syncStatus(account?.enabled?'pending':'off','');resume()}catch{}
  })
  setInterval(()=>{if(!document.hidden&&account?.enabled&&syncStage!=='auth'&&Date.now()-Math.max(lastPull,lastEdit)>25000&&Date.now()-lastEdit<600000)resume()},30000)
}
