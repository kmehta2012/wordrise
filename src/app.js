const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), main=$('#main'), modal=$('#modal')
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const icon=(name,size=19)=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[name]||''}</svg>`
const logo=`<svg width="42" height="40" viewBox="0 0 48 44" aria-hidden="true"><g stroke="#f36536" stroke-width="2.9" stroke-linecap="round"><path d="M24 2v4M14 5l2 3M6 12l4 2M34 5l-2 3M42 12l-4 2"/></g><path fill="#fa7038" d="M10 22a14 14 0 0 1 28 0l-14 6z"/><path fill="currentColor" d="M1 19q13 0 22 7v6Q13 25 1 25zm46 0q-13 0-22 7v6q10-7 22-7zM1 28q13 0 22 7v6Q13 34 1 34zm46 0q-13 0-22 7v6q10-7 22-7z"/></svg>`
const btn=(action,body,cl='',attr='')=>`<button type="button" data-do="${esc(action)}" class="${cl}" ${attr}>${body}</button>`
const ib=(action,name,title,cl='',size=20)=>btn(action,icon(name,size),'icon '+cl,`title="${esc(title)}" aria-label="${esc(title)}"`)
const part={adj:'adjective',n:'noun',v:'verb',adv:'adverb'}
const pad=n=>String(n).padStart(2,'0'), upper=s=>s[0].toUpperCase()+s.slice(1), pretty=n=>n.toLocaleString('en-US')
const format=(key,options={month:'short',day:'numeric'})=>new Date(key+'T12:00:00').toLocaleDateString('en-US',options)
const groupName=num=>num===0?'My words':'Group '+pad(num)
const storageKey='wordrise:study:v1'
let state=blank(), catalog, ids, current=dateKey(),page='today',flipped=false,hint=false,practice=null,quiz=null,query='',filter='all',group=-1,bankLimit=40,toastTimer,restoreData=null,revision='',lostStorage=false
const notify=msg=>{const t=$('#toast');t.textContent=msg;t.classList.add('up');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('up'),2200)}
function noStorage(){lostStorage=true;$('#warning').hidden=false}
try{let raw=localStorage.getItem(storageKey);if(raw)state=JSON.parse(raw);revision=raw||''}catch{noStorage()}
function persist(){
  try{
    if(lostStorage)return
    if(JSON.stringify(state)===revision)return
    if(revision)saveLocalChanges(JSON.parse(revision),state)
    const raw=JSON.stringify(state)
    localStorage.setItem(storageKey,raw);revision=raw
  }catch{noStorage()}
}
function indexDeck(){
  catalog=new Map()
  const add=([w,pos,say,meaning,a,b],g)=>catalog.set(w,{w,pos,say,meaning,a,b,g})
  deck.forEach((r,i)=>add(r,Math.floor(i/25)+1))
  state.extra.forEach(row=>add(row,0))
  ids=[...state.extra.map(r=>r[0]),...deck.map(r=>r[0])]
}
function todaySession(){
  if(state.session?.day!==current){
    state.session=session(current,candidates(state,ids,current).slice(0,state.goal));persist()
  }
  return state.session
}
const active=()=>practice||todaySession()
// Browsing is independent of the scheduler. Only grading consumes a pending card.
let cursor=null,detailList=[],detailWord=null,detailFace=true
const shown=s=>cursor&&s.words.includes(cursor)?cursor:s.queue[0]
const canRate=(s,w)=>s.queue.includes(w)&&(!Object.hasOwn(s.marks,w)||w===s.queue[0])
function resetFace(){cursor=null;flipped=false;hint=false}
function browse(w){
  if(!active().words.includes(w))return
  cursor=w;flipped=hint=false
  if(modal.open)modal.close()
  renderStudy()
  if(scrollY>130)scrollTo(0,0)
}
function turn(step){
  const s=active(),i=s.words.indexOf(shown(s))
  if(i<0){if(s.words.length)browse(step<0?s.words.at(-1):s.words[0]);return}
  if(s.words[i+step])browse(s.words[i+step])
}
function pager(list,w,mode=''){
  const j=list.indexOf(w)
  const control=(back,off)=>btn(mode+(back?'prev':'nextcard'),icon(back?'ChevronLeft':'ChevronRight',19),'step-card',`aria-label="${back?'Previous':'Next'} card" title="${back?'Previous':'Next'} card" ${off?'disabled':''}`)
  return `<div class="cardpager">${control(true,j<1)}<span aria-live="polite">${j+1} / ${list.length}</span>${control(false,j>=list.length-1)}</div>`
}
function checkDate(){
  if(current===dateKey())return false
  current=dateKey();practice=null;resetFace();quiz=null
  modal.close();todaySession();render();notify('A fresh deck is ready for today.');return true
}
const navItems=[['today','Sun','Today'],['bank','BookOpen','Word bank'],['progress','ChartNoAxesColumn','Progress']]
function header(){
  const n=streak(state.history,current)
  $('#nav').innerHTML=`<div class="wrap">
    ${btn('today',logo+'Wordrise','brand','aria-label="Wordrise home"')}
    <nav>${navItems.map(([key,i,text])=>btn(key,icon(i)+text,key===page?'active':'',key===page?'aria-current="page"':'')).join('')}</nav>
    <div class="controls">${btn('progress',`<span class="flame">${icon('Flame',22)}</span><b>${n}</b><span class="streak-label">day streak</span>`,'streak',`aria-label="${n} day streak"`)}<i></i>${syncButton()}${ib('settings','Settings','Settings','',22)}</div></div>`
}
function go(to){
  if(modal.open)modal.close()
  page=to;quiz=null
  if(to==='today'){practice=null;resetFace()}
  if(to==='bank'){group=-1;query='';filter='all';bankLimit=40}
  render();scrollTo(0,0)
}
function render(){
  header()
  main.className=page
  if(page==='bank')renderBank()
  else if(page==='progress')renderProgress()
  else if(quiz)renderQuiz()
  else renderStudy()
}
const saved=w=>state.saved.includes(w)
function bookmark(w){
  return ib('save:'+w,'Bookmark',saved(w)?'Remove bookmark':'Bookmark word',saved(w)?'mark on':'mark',21)
}
function voice(w){return ib('say:'+w,'Volume2','Hear '+w,'voice',19)}
function speak(w){
  if(!('speechSynthesis' in window))return notify('Audio is unavailable in this browser.')
  const u=new SpeechSynthesisUtterance(w)
  u.lang='en-US';u.rate=.85;u.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))notify('No English voice available on this device.')}
  speechSynthesis.cancel();speechSynthesis.speak(u)
}
function highlight(s,w){
  const pos=s.search(new RegExp('\\b'+w+'\\b','i'))
  if(pos<0)return esc(s)
  return esc(s.slice(0,pos))+'<strong>'+esc(s.slice(pos,pos+w.length))+'</strong>'+esc(s.slice(pos+w.length))
}
function definition(item){
  const {w,meaning,a,b}=item
  return `<p class="meaning">${esc(upper(meaning).replace(/[.]?$/,'.'))}</p>
   <div class="usage"><div class="kicker">In context</div><p>${highlight(a,w)}</p>${b?`<p>${highlight(b,w)}</p>`:''}</div>`
}
function titleRow(s){
  const reviewed=Object.keys(s.marks).length, total=s.words.length
  const sub=practice?'Extra practice':format(current,{weekday:'long',month:'long',day:'numeric'})
  return `<div class="heading"><div><h1>${practice?esc(practice.name):'Today’s deck'}</h1><span class="date">${sub}</span></div>
    <div class="count">${practice?btn('today',icon('X',17)+' Exit','soft'):''}${btn('lineup',`<b>${reviewed}</b> / ${total} words ${icon('List',18)}`,'counter','title="View deck"')}</div></div>
    <div class="tracker" role="img" aria-label="${reviewed} of ${total} reviewed">${s.words.map(w=>`<i class="${w===shown(s)?'now ':''}${Object.hasOwn(s.marks,w)?'g'+s.marks[w]:''}"></i>`).join('')}</div>`
}
function actionRow(s,w){
  return `<div class="tools">${btn('undo',icon('Undo2',18)+'Undo','',s.undo?'':'disabled')}
   ${btn('hint',icon('Lightbulb',19)+(hint?'Hide hint':'Hint'),hint?'lit':'',flipped?'disabled':'')}
   ${btn('notes:'+w,icon('NotebookPen',18)+(state.notes[w]?'My note':'Add note'),state.notes[w]?'lit':'')}
   ${ib('keys','Keyboard','Keyboard shortcuts','kb',21)}</div>`
}
const ratingKeys=[['ArrowDown','↓'],null,['ArrowUp','↑']]
function ratingButton(i,time){
  const arrow=ratingKeys[i],quick=time===undefined
  const keys=(quick?'':'<kbd>'+(i+1)+'</kbd>')+(arrow?'<kbd>'+arrow[1]+'</kbd>':'')
  const label=quick?labels[i]:icon(['X','Minus','Check'][i],18)+labels[i]
  return btn('grade:'+i,`<span>${label}${keys}</span>${quick?'':'<small>'+time+'</small>'}`,`grade grade${i}`,`aria-keyshortcuts="${i+1}${arrow?' '+arrow[0]:''}"`)
}
function grades(w,s){
  const isRetry=Object.hasOwn(s.marks,w)
  return `<div class="grades">${labels.map((_,i)=>{
    const days=interval(state.cards[w],i)
    let time=i===0?isRetry?'Tomorrow':'This round':(days===1?'Tomorrow':`In ${days} days`)
    if(isRetry&&i>0)time='Tomorrow'
    if(practice)time=i===0&&!isRetry?'This round':'Practice only'
    return ratingButton(i,time)
  }).join('')}</div>`
}
function renderStudy(){
  const s=active(),w=shown(s),i=catalog.get(w)
  if(!w){renderFinish(s);return}
  const redo=Object.hasOwn(s.marks,w),rated=!canRate(s,w)
  const pos=s.words.indexOf(w)
  const recall=!practice&&!redo&&state.recall!==false&&state.cards[w]?.seen%2===1
  const cue=recall?`<div class="cue"><span class="kicker">Name the ${part[i.pos]}</span><p>${esc(upper(i.meaning))}</p><span class="cue-length">${w.length} letters</span></div>`:''
  const meta=`<div class="meta"><div class="group-tag">${icon('Layers',17)}${groupName(i.g)}</div><span class="phase">${rated?labels[s.marks[w]]:redo?'Retry':practice?'Practice':state.cards[w]?'Review':'New'}</span><div class="right">${pager(s.words,w)}${bookmark(w)}</div></div>`
  const pron=`<div class="pron"><em>${part[i.pos]}</em>${i.say?`<span>·</span>${esc(i.say)}`:''}${voice(w)}</div>`
  main.innerHTML=titleRow(s)+`<div class="stack">
    <article class="card ${flipped?'reverse':'front'}">
      <canvas class="scene" aria-hidden="true"></canvas>${meta}
      ${!flipped?`<div class="face">${cue||`<div class="wordblock"><h2 class="word">${esc(w)}</h2>${pron}</div>`}</div>
      <div class="quick-ratings">${rated?'':ratingButton(0)}
        ${btn('reveal',(recall?'Reveal word':'Reveal meaning')+' <kbd>Space</kbd>','reveal','aria-keyshortcuts="Space"')}
        ${rated?'':ratingButton(2)}</div>`:`<div class="backcopy"><div class="answerword"><h2>${esc(w)}</h2>${pron}${btn('reveal',icon('RotateCcw',15)+'Flip back','flip-back')}</div>
      ${definition(i)}
      ${state.notes[w]?btn('notes:'+w,icon('NotebookPen',17)+esc(state.notes[w]),'inline-note'):''}</div>${rated?`<div class="already"><span class="badge g${s.marks[w]}">${labels[s.marks[w]]}</span>${btn('resume',s.queue.length?'Resume review':'View results','primary')}</div>`:grades(w,s)}`}
    </article></div>
    ${actionRow(s,w)}
    ${hint&&!flipped?`<section class="hintbox"><b>${icon('Lightbulb',17)} In context</b><p>${recall?esc(i.a.replace(new RegExp('\\b'+w+'\\b','i'),w[0]+'__')):highlight(i.a,w)}</p></section>`:''}`
  const pal=state.theme?(state.theme-1):pos%4
  displayArt(pal,pos%3)
}
let resizeFrame
function displayArt(pal,seed){
  const canvas=$('.scene')
  if(!canvas)return
  canvas.dataset.pal=pal;canvas.dataset.seed=seed
  sizeScene()
}
function sizeScene(){
  const c=$('.scene'),el=$('.word')
  if(!c)return
  if(el){
    el.style.fontSize=''
    let px=parseFloat(getComputedStyle(el).fontSize)
    const max=$('.card').clientWidth*(innerWidth>740?.74:.88)
    if(el.scrollWidth>max)el.style.fontSize=Math.max(14,Math.floor(px*max/el.scrollWidth))+'px'
  }
  landscape(c,+c.dataset.pal,+c.dataset.seed)
}
addEventListener('resize',()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(sizeScene)})
function renderFinish(s){
  const results=Object.values(s.marks)
  const more=candidates(state,ids,current,s.words)
  const fresh=ids.filter(v=>!state.cards[v]).length
  const tomorrow=Math.min(state.goal,ids.filter(w=>state.cards[w]?.due<=shift(current,1)).length)
  const plan=[tomorrow?tomorrow+(tomorrow===1?' review':' reviews'):'',fresh&&tomorrow<state.goal?Math.min(fresh,state.goal-tomorrow)+' new':''].filter(Boolean).join(' · ')
  main.innerHTML=titleRow(s)+`<section class="card finish"><canvas class="scene" aria-hidden="true"></canvas>
    <div class="finished"><div class="kicker">${practice?'Practice complete':'Daily review complete'}</div>
    <h2>${results.length?'Deck cleared.':'All caught up.'}</h2>
    <p>${practice?'Your daily schedule is unchanged.':plan?'Tomorrow’s deck · '+plan:'No reviews due tomorrow.'}</p>
    <div class="recap">${labels.map((v,i)=>`<span class="badge g${i}">${results.filter(x=>x===i).length} ${v}</span>`).join('')}</div></div>
    ${results.length?btn('challenge',icon('Sparkles',18)+'Sentence challenge','reveal'):btn('bank','Browse words','reveal')}
  </section>
  <div class="tools finish-tools">${s.words.length?btn('browse:'+s.words[0],icon('Layers',17)+'Browse cards'):''}${s.undo?btn('undo',icon('Undo2',18)+'Undo'):''}
    ${practice?btn('today','Back to today'):more.length?btn('extend',icon('Plus',18)+'Study '+Math.min(more.length,5)+' more'):''}
    ${btn('lineup',icon('ListChecks',18)+'Review results')}</div>`
  displayArt(2,5)
}
function openModal(title,body,cl=''){
  modal.className=cl
  modal.innerHTML=`<div class="modalheading"><h2 id="modalTitle">${esc(title)}</h2>${ib('close','X','Close')}</div><div class="modalbody">${body}</div>`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function noteField(w){
  return `<label class="note-label" for="memory">${icon('NotebookPen',18)}Memory note</label><textarea id="memory" rows="4" maxlength="2200" data-word="${esc(w)}" placeholder="Write a memory trick or try using the word in your own sentence…">${esc(state.notes[w])}</textarea><div class="fine" id="saveState">${lostStorage?'Temporary note':'Saves automatically on this device'}</div>`
}
function showDetail(w,list){
  detailList=list||[w]
  if(!detailList.includes(w))detailList=[w]
  detailWord=w;detailFace=true;wordModal(w)
}
function turnDetail(step){
  const w=detailList[detailList.indexOf(detailWord)+step]
  if(w)showDetail(w,detailList)
}
function wordModal(w,note=false){
  const i=catalog.get(w),c=state.cards[w]
  openModal(note?'My note':groupName(i.g),`<div class="detail">${note?'':`<div class="detailnav">${pager(detailList,w,'detail-')}${btn('detail-flip',detailFace?'Hide meaning':'Reveal meaning','soft')}</div>`}<div class="answerword"><h2>${esc(w)}</h2>${voice(w)}${bookmark(w)}</div><div class="pron"><em>${part[i.pos]}</em> ${esc(i.say)}</div>${note||!detailFace?'':definition(i)}${note||detailFace?noteField(w):''}
  ${note?btn('close','Done','primary full'):`<div class="row"><span class="fine">${c?('Next review · '+(c.due<=current?'Due now':format(c.due))):'New word'}</span>${!c&&!todaySession().words.includes(w)?btn('queue:'+w,icon('Plus',16)+'Add to today','soft'):''}</div>`}</div>`,note?'note-editor':'word-detail')
  if(note)$('#memory').focus()
}
function lineup(){
  const s=active()
  openModal(practice?practice.name:'Today’s deck',`<p class="sub">${s.retry.length?`${s.retry.length} to retry. `:''}Colors show your first answer for each word.</p>${s.words.map((w,j)=>{
    const m=s.marks[w],done=Object.hasOwn(s.marks,w)
    return btn('browse:'+w,`<span class="index">${pad(j+1)}</span><strong>${esc(w)}</strong><span class="badge ${done?'g'+m:''}">${done?labels[m]:shown(s)===w?'Current':state.cards[w]?'Review':'New'}</span>`,'line')
  }).join('')}`)
}
function bankWords(){
  const q=query.trim().toLowerCase()
  return ids.filter(w=>{
    const c=state.cards[w],i=catalog.get(w)
    if(group>=0&&group!==i.g)return false
    if(filter==='saved'&&!saved(w)||filter==='notes'&&!state.notes[w]||filter==='missed'&&c?.grade!==0||filter==='mastered'&&!(c?.gap>=30)||filter==='new'&&c||filter==='mine'&&i.g!==0)return false
    return !q||[w,i.meaning,state.notes[w]||''].some(s=>s.toLowerCase().includes(q))
  })
}
function renderBank(){
  const options=[['all','All words'],['saved','Bookmarks'],['notes','With notes'],['missed','Missed'],['mastered','Mastered'],['new','Unseen'],['mine','My words']]
  main.innerHTML=`<div class="heading"><div><h1>Word bank</h1><span class="date">${pretty(ids.length)} words · ${deck.length/25} groups</span></div>${btn('add',icon('Plus',17)+'Add word','primary')}</div>
    <div class="searchbar"><label class="search">${icon('Search',19)}<input id="search" placeholder="Search words, meanings or notes" aria-label="Search word bank" value="${esc(query)}"></label><label class="select"><select aria-label="Filter word bank" id="filter">${options.map(([k,t])=>`<option value="${k}" ${filter===k?'selected':''}>${t}</option>`).join('')}</select>${icon('ChevronDown',17)}</label></div>
    <div id="results"></div>`
  renderResults()
}
function renderResults(){
  const words=bankWords(),el=$('#results')
  if(group<0&&filter==='all'&&!query.trim()){
    let groups=Array.from({length:deck.length/25},(_,n)=>n+1)
    if(state.extra.length)groups.unshift(0)
    el.innerHTML=`<div class="groups">${groups.map(num=>{
      const list=words.filter(w=>catalog.get(w).g===num),count=list.filter(w=>state.cards[w]).length
      return btn('group:'+num,`<div class="row"><b>${groupName(num)}</b><span>${count} / ${list.length}</span></div>
        <div class="samples">${esc(list.slice(0,3).join(' · '))}</div><div class="bars">${list.map(w=>`<i class="g${state.cards[w]?.grade??''}"></i>`).join('')}</div>`,'group')
    }).join('')}</div>`
    return
  }
  el.innerHTML=`<div class="result-head"><div>${group>=0?btn('groups',groupName(group)+icon('X',16),'soft'):''} <span class="sub">${words.length} word${words.length===1?'':'s'}</span></div>
  ${words.length?btn('practice',icon('Layers',17)+'Practice '+Math.min(25,words.length),'soft dark'):''}</div>
  <div class="entries">${words.slice(0,bankLimit).map(w=>{
    const i=catalog.get(w),c=state.cards[w]
    return `<div class="entry">${btn('bankdetail:'+w,`<div><h3>${esc(w)} <em>${i.pos}.</em>${state.notes[w]?icon('NotebookPen',14):''}</h3><p>${esc(i.meaning)}</p></div><span class="badge g${c?.grade??''}">${!c?'New':c.gap>=30?'Mastered':labels[c.grade]}</span>`,'openword')}${bookmark(w)}</div>`
  }).join('')||`<div class="empty"><b>No matching words</b><p>${filter==='mine'?'Add your first word above.':'Try another search or filter.'}</p>${btn('bank','See all groups','soft')}</div>`}</div>
  ${bankLimit<words.length?btn('more','Show more','soft more'):''}`
}
function renderProgress(){
  const cards=Object.values(state.cards),h=state.history,days=Object.keys(h).sort()
  const total=days.flatMap(d=>Object.values(h[d])),hits=total.filter(n=>n===2).length
  const stats=[['Flame','Day streak',streak(h,current)],['BookOpen','Words studied',cards.length],['Trophy','Mastered',cards.filter(c=>c.gap>=30).length],['Target','First try',total.length?Math.round(100*hits/total.length)+'%':'—']]
  const forecast=Array.from({length:7},(_,n)=>shift(current,n+1))
  const due=forecast.map((d,j)=>cards.filter(c=>j===0?c.due<=d:c.due===d).length)
  const activeDays=Array.from({length:28},(_,n)=>shift(current,n-27))
  main.innerHTML=`<div class="heading"><div><h1>Progress</h1><span class="date">${pretty(total.length)} reviews across ${days.length} study days</span></div>${ib('statshelp','CircleHelp','How progress works')}</div>
    <div class="stats">${stats.map(([i,t,n])=>`<div><span>${icon(i,18)}${t}</span><b>${n}</b></div>`).join('')}</div>
    <div class="charts"><section><h2>Upcoming reviews</h2><p class="sub">Due dates for words you’ve studied</p>
      <div class="hist">${forecast.map((d,j)=>`<div><strong>${due[j]}</strong><i style="height:${Math.max(3,90*due[j]/Math.max(...due,1))}px"></i><span>${format(d,{weekday:'short'})}</span></div>`).join('')}</div></section>
      <section><h2>Daily practice</h2><p class="sub">The last four weeks, through today</p><div class="heat">${activeDays.map(d=>{
        const n=Object.keys(h[d]||{}).length
        return btn('history:'+d,new Date(d+'T12:00:00').getDate(),(n?'studied ':'')+(d===current?'current':''),`title="${format(d)} · ${n} words" aria-label="${format(d)} · ${n} words"`)
      }).join('')}</div></section></div>
    <div class="section-title"><h2>Tricky words</h2><span class="sub">Most often missed</span></div>
    <div class="entries">${Object.keys(state.cards).filter(w=>state.cards[w].misses).sort((a,b)=>state.cards[b].misses-state.cards[a].misses).slice(0,10).map(w=>btn('detail:'+w,esc(w)+`<span class="badge g0">${state.cards[w].misses}× missed</span>`,'line')).join('')||'<div class="empty">Words you mark “Again” will appear here.</div>'}</div>`
}
const mixed=arr=>{const copy=arr.slice();for(let j=copy.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[copy[j],copy[k]]=[copy[k],copy[j]]}return copy}
function beginQuiz(){
  let pool=mixed(active().words),list=pool.slice(0,5)
  quiz={n:0,correct:0,picked:'',list:list.map(w=>{
    const i=catalog.get(w),same=ids.filter(v=>v!==w&&catalog.get(v).pos===i.pos&&!i.b.toLowerCase().includes(v))
    if(same.length<3)same.push(...ids.filter(v=>v!==w&&catalog.get(v).pos===i.pos&&!same.includes(v)))
    const choices=mixed([...same.filter(v=>pool.includes(v)),...mixed(same.filter(v=>!pool.includes(v)))].slice(0,3).concat(w))
    return {w,choices}
  })}
  render();scrollTo(0,0)
}
function renderQuiz(){
  const {n,correct,picked,list}=quiz
  const heading=`<div class="heading"><h1>Sentence challenge</h1>${ib('endquiz','X','Exit challenge')}</div>`
  if(n>=list.length){
    main.innerHTML=heading+`<div class="card finish"><canvas class="scene" aria-hidden="true"></canvas><div class="finished"><div class="kicker">In context</div><h2>${correct} of ${n} correct</h2><p>${correct===n?'You found the right word every time.':practice?'Try another round to practice the ones you missed.':'Missed words are due for review tomorrow.'}</p></div>${btn('endquiz','Back to deck','reveal')}</div>`
    displayArt(1,2);return
  }
  const {w,choices}=list[n],i=catalog.get(w),sentence=i.b||i.a
  const index=sentence.search(new RegExp('\\b'+w+'\\b','i'))
  main.innerHTML=heading+`<section class="challenge"><div class="kicker">Choose the missing word · ${n+1} / ${list.length}</div>
    <h2>${esc(sentence.slice(0,index))}<span class="blank">${picked?esc(index===0?upper(w):w):'______'}</span>${esc(sentence.slice(index+w.length))}</h2>
    <div class="choices">${choices.map((v,j)=>btn('pick:'+v,`<kbd>${j+1}</kbd>${esc(v)}${picked&&v===w?icon('Check'):picked===v?icon('X'):''}`,picked?(v===w?'g2':picked===v?'g0':''):'',picked?'disabled':'')).join('')}</div>
    ${picked?`<div class="feedback"><b>${w===picked?'Correct!':'The word is '+esc(w)+'.'}</b> ${esc(upper(i.meaning))}.</div>${btn('next',n===list.length-1?'See results':'Next sentence','primary')}`:practice?'<p class="fine">Choose the best fit. Practice leaves your daily schedule unchanged.</p>':'<p class="fine">Choose the best fit. Missed words are due again tomorrow.</p>'}</section>`
}
function pick(w){
  if(quiz.picked)return
  quiz.picked=w
  const correct=quiz.list[quiz.n].w
  if(correct===w)quiz.correct++
  else if(!practice){
    const card=state.cards[correct]
    if(card){card.due=shift(current,1);card.gap=1;card.level=0;card.misses++;card.grade=0;state.session.undo=null;persist()}
  }
  renderQuiz()
}
function settings(){
  openModal('Settings',`${btn('cloud',icon(account?.enabled?'CloudCheck':'Cloud',21)+`<div>Sync devices<small>${account?.enabled?esc(syncText||'Connected to Puter'):'Sign in to sync with Puter'}</small></div>`+icon('ChevronRight',18),'sync-summary')}<form id="prefs">
  <label for="goal">Daily words</label><div class="sub">Due reviews come first. Lowering the goal keeps your completed cards.</div>
  <div class="stepper">${ib('less','Minus','Decrease daily words')}<input type="number" id="goal" required min="1" max="50" value="${state.goal}">${ib('moreGoal','Plus','Increase daily words')}</div>
  <label for="palette">Card landscape</label><label class="select"><select id="palette">${['Rotate through all four','Apricot sunrise','Rose valley','Alpine lake','Lavender dusk'].map((t,i)=>`<option value="${i}" ${state.theme===i?'selected':''}>${t}</option>`).join('')}</select>${icon('ChevronDown',18)}</label>
  <label class="toggle"><input id="recall" type="checkbox" ${state.recall!==false?'checked':''}>Recall words from their definitions</label><p class="fine">On alternating reviews, try to say the word before revealing it.</p>
  <button class="primary full">Save settings</button></form>
  <hr><b>Backups</b><p class="sub">Export your reviews, notes and custom cards to a file. Restore only a backup you trust.</p>
  <div class="row pair">${btn('backup',icon('Download',16)+'Export','soft')}${btn('restore',icon('Upload',16)+'Import','soft')}</div>
  <hr>${btn('statshelp',icon('CircleHelp')+'How reviews work','textbtn')}${btn('keys',icon('Keyboard')+'Shortcuts','textbtn')}`)
}
function addWord(){
  openModal('Add a word',`<form id="newWord"><label for="newTerm">Word</label><input id="newTerm" placeholder="e.g. liminal" required pattern="[A-Za-z]{2,32}" maxlength="32" title="Use 2–32 English letters">
  <label for="pos">Part of speech</label><label class="select"><select id="pos">${Object.entries(part).map(([v,t])=>`<option value="${v}">${upper(t)}</option>`).join('')}</select>${icon('ChevronDown',17)}</label>
  <label for="def">Meaning</label><input id="def" required maxlength="180" placeholder="In your own words">
  <label for="first">Example sentence</label><input required maxlength="250" id="first" placeholder="Include the exact word">
  <label for="second">Second sentence</label><input required maxlength="250" id="second" placeholder="Try a different context">
  <p class="fine">Added to your current deck and the My words group.</p><p id="invalid" role="alert"></p>
  <button class="primary full">Add to today</button></form>`)
  $('#newTerm').focus()
}
function saveWord(){
  const w=$('#newTerm').value.trim().toLowerCase(),i=[$('#pos').value,...['#def','#first','#second'].map(id=>$(id).value.trim())]
  let error=''
  if(catalog.has(w))error='This word is already in your word bank.'
  else if(w in Object.prototype)error='Please choose another word.'
  else if(!i[1]||![i[2],i[3]].every(s=>new RegExp('\\b'+w+'\\b','i').test(s)))error='Enter a meaning and use the exact word in both sentences.'
  else if(i[2]===i[3])error='Please use two different sentences.'
  if(error){$('#invalid').textContent=error;return}
  state.extra.unshift([w,i[0],'',...i.slice(1)])
  indexDeck();queueWord(w);group=0;filter='all';query='';render()
}
function queueWord(w){
  const s=todaySession()
  if(!s.words.includes(w)&&!state.cards[w]){
    s.words.push(w);s.queue.push(w);s.undo=null;persist();notify('Added to today’s deck')
  }
  modal.close()
}
function backup(){
  const a=document.createElement('a')
  a.download='Wordrise-'+current+'.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function validBackup(d){
  const check=v=>{if(!v)throw Error('Invalid backup')}
  const dateOk=k=>/^\d{4}-\d\d-\d\d$/.test(k)&&shift(k,0)===k
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)
  check(d.version===1&&Number.isInteger(d.goal)&&d.goal>0&&d.goal<=50&&Number.isInteger(d.theme)&&d.theme>=0&&d.theme<=4)
  const all=new Set(deck.map(r=>r[0]))
  check(Array.isArray(d.extra))
  for(const row of d.extra){
    check(Array.isArray(row)&&row.length===6&&row.every(v=>typeof v==='string'&&v.length<500))
    const [w,p,,m,a,b]=row
    check(/^[a-z]{2,32}$/.test(w)&&!(w in Object.prototype)&&!all.has(w)&&Object.hasOwn(part,p)&&m&&[a,b].every(s=>new RegExp('\\b'+w+'\\b','i').test(s)));all.add(w)
  }
  const legal=ls=>Array.isArray(ls)&&ls.every(v=>all.has(v))&&new Set(ls).size===ls.length
  const marks=m=>obj(m)&&Object.keys(m).every(w=>all.has(w)&&[0,1,2].includes(m[w]))
  check(legal(d.saved)&&obj(d.notes)&&obj(d.cards)&&obj(d.history))
  for(let [w,n] of Object.entries(d.notes))check(all.has(w)&&typeof n==='string'&&n.length<=2200)
  for(let [w,c] of Object.entries(d.cards))check(all.has(w)&&[0,1,2].includes(c.grade)&&dateOk(c.due)&&[c.level,c.misses,c.gap,c.seen].every(n=>Number.isInteger(n)&&n>=0))
  for(let [k,m] of Object.entries(d.history))check(dateOk(k)&&marks(m))
  if(d.session){
    const s=d.session
    check(dateOk(s.day)&&legal(s.words)&&legal(s.queue)&&legal(s.retry)&&marks(s.marks)&&s.queue.every(w=>s.words.includes(w)))
    check(Object.keys(s.marks).every(w=>s.words.includes(w)&&d.cards[w]))
    check(s.retry.every(w=>s.queue.includes(w)&&s.marks[w]===0))
    s.undo=null
  }
  return d
}
$('#restore').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
    if(f.size>10000000)throw Error()
    restoreData=validBackup(JSON.parse(await f.text()));delete restoreData._v
    openModal('Restore backup?',`<p>This backup has ${Object.keys(restoreData.cards).length} studied words and ${Object.keys(restoreData.notes).length} notes. Restoring it replaces the study data in this browser. ${account?.enabled?'These changes also sync to your linked devices.':''}</p>${btn('backup','Export current data first','soft full')}${btn('confirmRestore','Restore backup','primary full')}`)
  }catch{restoreData=null;notify('That file is not a valid Wordrise backup.')}
}
document.addEventListener('submit',event=>{
  event.preventDefault()
  if(event.target.id==='prefs'){
    const n=Number($('#goal').value)
    if(n!==state.goal){setGoal(state,ids,n);resetFace()}
    state.recall=$('#recall').checked
    state.theme=Number($('#palette').value);persist();modal.close();render();notify('Settings saved')
  }else if(event.target.id==='newWord')saveWord()
})
document.addEventListener('input',e=>{
  const el=e.target
  if(el.id==='memory'){
    if(el.value.trim())state.notes[el.dataset.word]=el.value
    else delete state.notes[el.dataset.word]
    persist();$('#saveState').textContent=lostStorage?'Temporary note':'Saved on this device'
  }
  if(el.id==='search'){query=el.value;bankLimit=40;renderResults()}
})
document.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;bankLimit=40;renderResults()}})
modal.addEventListener('close',()=>{if(page==='bank')renderResults();else if(page==='today'&&!quiz)renderStudy()})
modal.addEventListener('click',e=>{
  const r=modal.getBoundingClientRect()
  if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
function processAction(action){
  if(!action||checkDate())return
  const [a,x]=action.split(':'),s=active(),w=shown(s)
  switch(a){
    case 'today':case 'bank':case 'progress':go(a);break
    case 'settings':settings();break
    case 'cloud':startCloud();break
    case 'connect':connectAccount();break
    case 'syncnow':syncNow();break
    case 'disconnect':disconnectCloud();break
    case 'close':modal.close();break
    case 'save':{
      if(saved(x))state.saved=state.saved.filter(v=>v!==x);else state.saved.push(x)
      persist()
      $$('[data-do="save:'+x+'"]').forEach(el=>el.outerHTML=bookmark(x))
      if(page==='bank')renderResults()
      notify(saved(x)?'Saved to bookmarks':'Bookmark removed');break
    }
    case 'say':speak(x);break
    case 'notes':wordModal(x,true);break
    case 'detail':showDetail(x);break
    case 'bankdetail':showDetail(x,bankWords());break
    case 'detail-prev':turnDetail(-1);break
    case 'detail-nextcard':turnDetail(1);break
    case 'detail-flip':detailFace=!detailFace;wordModal(detailWord);break
    case 'prev':turn(-1);break
    case 'nextcard':turn(1);break
    case 'browse':browse(x);break
    case 'resume':resetFace();renderStudy();break
    case 'hint':if(!flipped&&w){hint=!hint;renderStudy();if(hint) $('.hintbox').scrollIntoView({behavior:'smooth',block:'nearest'})}break
    case 'reveal':if(!w)return;hint=false;flipped=!flipped;renderStudy();break
    case 'grade':
      if(!w||!canRate(s,w)||page!=='today'||quiz||modal.open||!['0','1','2'].includes(x))return
      review(s,practice?null:state,+x,w)
      s.undo.flipped=flipped
      resetFace();persist();render();if(scrollY>125)scrollTo(0,0);break
    case 'undo':if(s.undo){cursor=s.undo.w;flipped=s.undo.flipped??true;undoReview(s,practice?null:state);hint=false;persist();render();notify('Last rating undone')}break
    case 'extend':resetFace();extend(s,state,ids,5);persist();render();break
    case 'lineup':lineup();break
    case 'challenge':beginQuiz();break
    case 'pick':pick(x);break
    case 'next':quiz.picked='';quiz.n++;renderQuiz();break
    case 'endquiz':quiz=null;render();break
    case 'group':group=+x;query='';filter='all';renderBank();scrollTo(0,0);break
    case 'groups':group=-1;renderResults();break
    case 'more':bankLimit+=40;renderResults();break
    case 'practice':{
      const list=bankWords()
      practice=session(current,list.length<=25?list:mixed(list).slice(0,25))
      practice.name=group>=0?groupName(group):'Word practice'
      page='today';resetFace();render();scrollTo(0,0);break
    }
    case 'add':addWord();break
    case 'queue':queueWord(x);break
    case 'less':$('#goal').stepDown();break
    case 'moreGoal':$('#goal').stepUp();break
    case 'backup':backup();break
    case 'restore':$('#restore').click();break
    case 'confirmRestore':if(restoreData){state=restoreData;restoreData=null;indexDeck();todaySession();persist();practice=null;flipped=hint=false;go('today');notify('Backup restored')}break
    case 'keys':openModal('Keyboard shortcuts',[['← / →','Previous / next card'],['Space','Flip card either way'],['↑ / ↓','Got it / Again on either side'],['1 / 2 / 3','Again / Close / Got it'],['H','Show a hint'],['N','Memory note'],['B','Bookmark'],['P','Play pronunciation'],['Z','Undo last rating'],['Esc','Close window']].map(([k,v])=>`<div class="shortcut"><span>${v}</span><kbd>${k}</kbd></div>`).join(''));break
    case 'history':{
      const m=state.history[x]||{}
      openModal(format(x,{weekday:'long',day:'numeric',month:'long'}),Object.entries(m).map(([v,g])=>btn('detail:'+v,esc(v)+`<span class="badge g${g}">${labels[g]}</span>`,'line')).join('')||'<p>No reviews on this day.</p>');break
    }
    case 'statshelp':openModal('How reviews work',`<div class="guide">
      <p>Say the meaning aloud or use the word in a sentence. Press Space to check your answer. Rate either side with ↑ for Got it or ↓ for Again. Press Z to undo.</p>
      <p><b>Again</b> brings the card back after up to three other words and schedules it for tomorrow. Your first answer sets the color, even if you get the retry right.</p>
      <p><b>Close</b> shortens the interval to 1–5 days. <b>Got it</b> spaces successful reviews 2, 5, 12, 30, 60, 120 and then 240 days apart.</p>
      <p>At local midnight, due words take priority. Extra reviews roll forward. Change your daily goal in Settings or keep going after finishing a deck.</p>
      <p><b>Mastered</b> means a gap of at least 30 days. <b>First try</b> is the share of daily cards marked Got it on the first attempt. Studying one daily card keeps your streak alive.</p>
      <p>Word bank practice leaves your schedule alone. A miss in the daily sentence challenge brings the word back tomorrow.</p></div>`);break
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(b){if(!b.disabled)processAction(b.dataset.do);return}
  if(e.target.closest('.front,.reverse')&&!modal.open&&!window.getSelection()?.toString())processAction('reveal')
})
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||e.target.closest('input,textarea,select,[contenteditable]'))return
  const key=e.key.toLowerCase(),s=active(),w=shown(s)
  if(!modal.open&&page==='today'&&!quiz&&w&&!e.shiftKey&&(key==='arrowup'||key==='arrowdown')){
    if(canRate(s,w)){
      e.preventDefault()
      if(!e.repeat)processAction(key==='arrowup'?'grade:2':'grade:0')
    }
    return
  }
  if(e.repeat)return
  const step=key==='arrowleft'?-1:key==='arrowright'?1:0
  if(modal.open){
    if(modal.className==='word-detail'){
      if(step){e.preventDefault();turnDetail(step)}
      else if(key===' '&&(!e.target.closest('button')||e.target.dataset.do==='close')){e.preventDefault();processAction('detail-flip')}
    }
    return
  }
  if(page!=='today')return
  if(!quiz&&step){e.preventDefault();processAction(step<0?'prev':'nextcard');return}
  if(e.target.closest('button')&&[' ','enter'].includes(key))return
  let action
  if(quiz){
    if(!quiz.picked&&quiz.list[quiz.n]&&/^[1-4]$/.test(key))action='pick:'+quiz.list[quiz.n].choices[+key-1]
    if(quiz.picked&&[' ','enter'].includes(key))action='next'
  }else if(w){
    action=({' ':'reveal',enter:'reveal',h:'hint',z:'undo',b:'save:'+w,n:'notes:'+w,p:'say:'+w,'?':'keys'})[key]
    if(/^[123]$/.test(key))action='grade:'+(+key-1)
  }else if(key==='z')action='undo'
  if(action){e.preventDefault();processAction(action)}
})
addEventListener('storage',event=>{
  if(event.key!==storageKey||!event.newValue||revision===event.newValue)return
  try{state=JSON.parse(event.newValue);revision=event.newValue;indexDeck();practice=null;quiz=null;resetFace();modal.close();todaySession();render()}catch{}
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate()})
setInterval(checkDate,30000)
indexDeck();todaySession();render();watchCloud()
