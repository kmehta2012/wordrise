import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const html=fs.readFileSync('dist/index.html','utf8')
const code=html.split('<script>')[1].split('</script>')[0]
const memory=new Map(),fields=new Map(),listen={},localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
const element=k=>{if(!fields.has(k))fields.set(k,{dataset:{},classList:{add(){},remove(){}},innerHTML:'',showModal(){this.open=true},close(){this.open=false},focus(){},scrollIntoView(){},addEventListener(){}});return fields.get(k)}
const doc={querySelector:k=>k==='.scene'?null:element(k),querySelectorAll:()=>[],addEventListener:(k,f)=>listen[k]=f}
const app=()=>{const ctx=vm.createContext({console,document:doc,localStorage,setTimeout(){},clearTimeout(){},addEventListener(){},setInterval(){},scrollTo(){},scrollY:0})
vm.runInContext(code,ctx)
return s=>vm.runInContext(s,ctx)}
let run=app()
const page=()=>element('#main').innerHTML
const click=a=>run(`processAction('${a}')`)
assert.match(page(),/ephemeral/)
assert.equal(run('ids.length'),1050)
assert.equal(run('new Set(ids).size'),1050)
assert.equal(run('active().queue.length'),10)
click('notes:ephemeral')
const note={target:{dataset:{word:'ephemeral'},id:'memory',value:'<tag> a flash of light'}}
listen.input(note)
click('close')
click('save:ephemeral')
click('reveal')
assert.match(page(),/lasting only a short time/i)
assert.match(page(),/&lt;tag&gt;/)
assert.match(page(),/Online fame/)
click('grade:0')
assert.equal(run('active().queue[3]'),'ephemeral')
assert.equal(run('state.cards.ephemeral.due===shift(current,1)'),true)
run=app()
assert.equal(run('saved("ephemeral")'),true)
assert.equal(run('state.notes.ephemeral'),note.target.value)
assert.equal(run('active().queue[0]'),'abate')
click('undo')
assert.match(page(),/Online fame/)
assert.equal(run('state.cards.ephemeral'),undefined)
click('grade:0')
for (let i=0;i<10;i++){click('reveal');click('grade:'+(i===0?1:2))}
assert.equal(run('active().queue.length'),0)
assert.match(page(),/Deck cleared/)
assert.equal(run('Object.keys(state.history[current]).length'),10)
assert.equal(run('streak(state.history,current)'),1)
assert.equal(run('state.cards.ephemeral.level'),0)
assert.equal(run('state.cards.ephemeral.seen'),1)
click('challenge')
for (let i=0;i<5;i++){
 assert.equal(run('quiz.list[quiz.n].choices.length'),4)
 run('pick(quiz.list[quiz.n].w)');click('next')
}
assert.match(page(),/5 of 5 correct/)
click('endquiz')
click('extend')
assert.equal(run('active().queue.length'),5)
click('bank')
assert.equal((element('#results').innerHTML.match(/data-do="group:/g)||[]).length,42)
click('group:1')
assert.equal(run('bankWords().length'),25)
const copy=run('JSON.stringify(state.cards)')
click('practice')
click('reveal')
click('grade:2')
assert.equal(copy,run('JSON.stringify(state.cards)'))
click('today')
click('progress')
assert.match(page(),/Words studied/)
click('bank')
click('add')
for(let [id,value] of Object.entries({newTerm:'testword',pos:'n',def:'a sample word',first:'A testword in the wild.',second:'Here is the testword.'}))element('#'+id).value=value
run('saveWord()')
assert.equal(run('state.session.queue.at(-1)'),'testword')
assert.equal(run('validBackup(JSON.parse(JSON.stringify(state))).version'),1)
assert.throws(()=>run('validBackup({version:1})'))
run('current=shift(current,1);todaySession()')
assert.equal(run('active().queue.slice(0,3).join()'),'ephemeral,abate,testword')
assert.equal(run('active().words.length'),10)
run('setGoal(state,ids,5)')
assert.equal(run('active().queue.length'),5)
run('setGoal(state,ids,15)')
assert.equal(run('active().queue.length'),15)
run('current=shift(current,20);todaySession()')
assert.equal(run('active().queue[0]'),'ephemeral')
assert.equal(run('streak(state.history,current)'),0)
assert.equal(run('shift("2028-02-28",1)'),'2028-02-29')
assert.equal(run('shift("2026-12-31",1)'),'2027-01-01')
assert.equal(run('(()=>{let c;return gaps.map(()=>{c=schedule(c,2,current);return c.gap}).join()})()'),'2,5,12,30,60,120,240')
run(`{
  const db=blank()
  for (let d=0;d<400;d++){
    const key=shift(current,d)
    const s=session(key,candidates(db,ids,key).slice(0,10))
    const count=s.queue.length
    for(let n=0;n<count;n++)review(s,db,(n===3&&d%5===0)?0:2)
    while(s.queue.length)review(s,db,2)
    if(s.words.length!==new Set(s.words).size)throw Error('Repeated scheduled word')
  }
  if(streak(db.history,shift(current,399))!==400)throw Error('Streak')
}`)
console.log('Passed: app flow, rating, retry, reload, undo, notes, quiz, group practice, new cards, backup, dates and 400-day scheduling simulation.')
run(`{
  const list=deck.map(r=>r[0])
  for (const w of list){
    practice=session(current,[w])
    beginQuiz()
    const options=quiz.list[0].choices
    if(new Set(options).size!==4||!options.includes(w)||options.some(o=>catalog.get(o).pos!==catalog.get(w).pos))throw Error('Bad cloze for '+w)
  }
  practice=quiz=null
  state=blank();indexDeck()
  state.cards.ephemeral=schedule(null,2,shift(current,-2))
  state.session=session(current,['ephemeral'])
  flipped=false;hint=true;page='today';render()
}`)
assert.match(page(),/Name the adjective/)
assert.match(page(),/The e__ glow/)
assert.doesNotMatch(page(),/The ephemeral glow/)
run('state.recall=false;render()')
assert.match(page(),/Reveal meaning/)
console.log('Passed: all 1,050 sentence challenges, matching parts of speech, reverse recall and hidden hints.')
run(`{
  const db=blank()
  for (const count of [1,2,10,50]){
    const s=session(current,ids.slice(0,count))
    for(let i=0;i<count*2;i++)review(s,db,0)
    if(s.queue.length||s.retry.length)throw Error('Retry loop')
    undoReview(s,db)
    if(s.queue.length!==1||s.retry.length!==1)throw Error('Cannot undo retry')
  }
  state=blank();indexDeck();todaySession()
  while(active().queue.length)review(active(),state,2)
  beginQuiz()
  const correct=quiz.list[0].w
  pick(quiz.list[0].choices.find(w=>w!==correct))
  if(state.cards[correct].due!==shift(current,1))throw Error('Missed quiz question not due tomorrow')
  if(state.cards[correct].level!==0)throw Error('Missed quiz answer promoted')
}`)
console.log('Passed: repeated misses, last retry undo, daily sentence miss rescheduling.')

// Navigation never mutates the queue and allows looking at earlier cards.
run('current=dateKey();state=blank();indexDeck();todaySession();practice=quiz=null;page="today";modal.close();resetFace();render()')
const keypress=(key,input=false,opts={})=>{
 let blocked=false
 listen.keydown({key,target:{closest:()=>input},preventDefault(){blocked=true},...opts})
 return blocked
}
const snapshot=run('JSON.stringify(state)')
keypress(' ');assert.match(page(),/Flip back/)
keypress(' ');assert.match(page(),/Reveal meaning/)
keypress('ArrowRight');assert.match(page(),/>abate</)
keypress('ArrowRight',true);assert.match(page(),/>abate</)
keypress('ArrowLeft');assert.match(page(),/>ephemeral</)
keypress('ArrowLeft');assert.match(page(),/>ephemeral</)
assert.equal(run('JSON.stringify(state)'),snapshot)
click('nextcard');click('reveal');click('grade:2')
assert.equal(run('state.cards.abate.seen'),1)
assert.equal(run('state.cards.ephemeral'),undefined)
click('nextcard');click('reveal')
assert.match(page(),/Resume review/)
click('grade:0')
assert.equal(run('state.cards.abate.grade'),2)
click('undo')
assert.match(page(),/To become less intense/)
assert.equal(run('state.cards.abate'),undefined)
assert.equal(run('state.session.queue[0]'),'ephemeral')
click('bank');click('group:1');click('bankdetail:ephemeral')
keypress('ArrowRight');assert.match(element('#modal').innerHTML,/To become less intense/)
keypress(' ');assert.doesNotMatch(element('#modal').innerHTML,/To become less intense/)
keypress('ArrowLeft');assert.match(element('#modal').innerHTML,/ephemeral/)
click('close');click('practice')
for(let i=0;i<28;i++)keypress('ArrowRight')
assert.match(page(),/>candid</)
assert.equal(run('active().queue.length'),25)
click('today');click('settings')
element('#goal').value='15';element('#palette').value='2';element('#recall').checked=true
listen.submit({target:{id:'prefs'},preventDefault(){}})
assert.equal(run('state.goal'),15);assert.equal(run('state.theme'),2)
console.log('Passed: card flipping, keyboard and touch navigation, group boundaries, no accidental ratings, out-of-order undo and settings.')

// Quick ratings must behave like the existing buttons on both faces.
run('state=blank();indexDeck();todaySession();practice=quiz=null;page="today";modal.close();resetFace();render()')
assert.match(page(),/aria-keyshortcuts="3 ArrowUp"/)
assert.match(page(),/aria-keyshortcuts="1 ArrowDown"/)
for(const arrow of ['ArrowUp','ArrowDown']){
 assert.equal(keypress(arrow,true),false)
 for(const modifier of ['altKey','ctrlKey','metaKey','shiftKey','isComposing','defaultPrevented']){
   assert.equal(keypress(arrow,false,{[modifier]:true}),false)
 }
 click('notes:ephemeral');assert.equal(keypress(arrow),false);click('close')
 click('keys');assert.equal(keypress(arrow),false);click('close')
}
assert.equal(run('Object.keys(state.cards).length'),0)
assert.equal(keypress('ArrowUp'),true)
assert.equal(run('state.cards.ephemeral.grade'),2)
assert.equal(run('state.cards.ephemeral.due===shift(current,2)'),true)
assert.equal(keypress('ArrowUp',false,{repeat:true}),true)
assert.equal(run('state.cards.abate'),undefined)
keypress('ArrowLeft');keypress('ArrowDown')
assert.equal(run('state.cards.ephemeral.grade'),2)
assert.doesNotMatch(page(),/data-do="grade:/)
keypress('z');assert.match(page(),/Reveal meaning/)
assert.equal(run('state.cards.ephemeral'),undefined)
assert.equal(keypress('ArrowDown'),true)
assert.equal(run('active().queue[3]'),'ephemeral')
assert.equal(run('state.cards.ephemeral.due===shift(current,1)'),true)
keypress(' ');keypress('ArrowUp')
assert.equal(run('state.cards.abate.grade'),2)
keypress('z');assert.match(page(),/Flip back/)
keypress('ArrowDown');assert.equal(run('state.cards.abate.grade'),0)
assert.equal(run('state.cards.abate.misses'),1)
keypress('3');keypress('2')
assert.equal(run('shown(active())'),'ephemeral')
keypress('ArrowUp')
assert.equal(run('state.cards.ephemeral.seen'),1)
assert.equal(run('state.cards.ephemeral.grade'),0)
assert.equal(run('active().retry.includes("ephemeral")'),false)
assert.equal(run('Object.values(active().marks).join()'),'0,0,2,1')
run('while(active().queue.length)review(active(),state,2);render()')
assert.equal(keypress('ArrowDown'),false)
click('challenge');assert.equal(keypress('ArrowUp'),false);click('endquiz')
const dailyState=run('JSON.stringify(state)')
click('bank');assert.equal(keypress('ArrowDown'),false);click('group:1');click('practice')
keypress('ArrowUp');keypress(' ');keypress('ArrowDown')
assert.equal(run('active().marks.ephemeral'),2)
assert.equal(run('active().marks.abate'),0)
assert.equal(run('JSON.stringify(state)'),dailyState)
click('today')
run('state=blank();indexDeck();state.cards.ephemeral=schedule(null,2,shift(current,-2));todaySession();resetFace();render()')
assert.match(page(),/Name the adjective/)
keypress('ArrowUp');assert.equal(run('state.cards.ephemeral.gap'),5)
keypress('z');assert.match(page(),/Name the adjective/)
console.log('Passed: up/down on both faces, repeat protection, editable fields, dialogs, quiz, retry, undo, group practice and reverse recall.')

// Two isolated JS runtimes with separate local storage, communicating only
// through an in-memory implementation of the documented Puter KV API.
const cloudStorage=new Map()
const kv={
 async list(prefix,values){assert.equal(values,true);return [...cloudStorage].filter(([k])=>k.startsWith(prefix.slice(0,-1))).map(([key,value])=>({key,value:structuredClone(value)}))},
 async get(keys){return keys.map(k=>structuredClone(cloudStorage.get(k)??null))},
 async set(key,value,options){
   if(Array.isArray(key)){assert.equal(value.disableSharing,true);for(const entry of key)cloudStorage.set(entry.key,structuredClone(entry.value))}
   else{assert.equal(options.disableSharing,true);cloudStorage.set(key,structuredClone(value))}
   return true
 }
}
const device=(name,initial)=>{
 const browser=new Map()
 if(initial)browser.set('wordrise:study:v1',initial)
 const store={getItem:k=>browser.get(k),setItem:(k,v)=>browser.set(k,v)}
 const auth={getUser:async()=>({uuid:'user-a',username:'learner'}),signIn:async()=>{},isSignedIn:()=>true,signOut:async()=>{}}
 const els=new Map()
 const querySelector=k=>{if(k==='.scene')return null;if(!els.has(k))els.set(k,{...element(k),open:false,dataset:{}});return els.get(k)}
 const ctx=vm.createContext({console,crypto,window:{puter:{kv,auth},addEventListener(){}},document:{...doc,querySelector,addEventListener(){}},location:{protocol:'https:'},navigator:{onLine:true},localStorage:store,setTimeout(){},clearTimeout(){},addEventListener(){},setInterval(){},scrollTo(){},scrollY:0})
 vm.runInContext(code,ctx)
 const ev=s=>vm.runInContext(s,ctx)
 return {name,ev,browser,auth,connect:async()=>{await ev('connectAccount()');assert.equal(ev('syncStage'),'ok');ev('modal.close()')},
  sync:async()=>{await ev('syncNow()');assert.equal(ev('syncStage'),'ok',name)},
  edit:s=>ev(s+';persist()')}
}
const initial=run(`JSON.stringify((()=>{const d=blank();d.session=session(current,ids.slice(0,10));d.notes.ephemeral='like a bubble';review(d.session,d,2);return d})())`)
const desk=device('desktop',initial)
await desk.connect()
const phone=device('phone')
await phone.connect()
assert.equal(phone.ev('state.notes.ephemeral'),'like a bubble')
assert.equal(phone.ev('state.cards.ephemeral.seen'),1)
assert.equal(phone.ev('state.session.queue[0]'),'abate')
phone.edit("navigator.onLine=false;review(active(),state,0);state.notes.abate='wind';state.saved.push('laconic')")
await phone.ev("syncNow()")
assert.equal(phone.ev('syncStage'),'error')
desk.edit("review(active(),state,1,'magnanimous');state.notes.laconic='few words';state.theme=3")
await desk.sync()
phone.ev('navigator.onLine=true')
await phone.sync()
await desk.sync()
for(const d of [desk,phone]){
 assert.equal(d.ev('Object.keys(state.cards).length'),3)
 assert.equal(d.ev('state.notes.abate'),'wind')
 assert.equal(d.ev('state.notes.laconic'),'few words')
 assert.equal(d.ev('state.saved.includes("laconic")'),true)
 assert.equal(d.ev('state.theme'),3)
 assert.equal(d.ev('state.session.retry.includes("abate")'),true)
 assert.equal(d.ev('state.session.queue.includes("abate")'),true)
}
phone.edit("delete state.notes.laconic;state.saved=[];state.extra.unshift(['sampleword','n','','an example','Here is a sampleword.','Look at this sampleword.']);indexDeck()")
await phone.sync();await desk.sync()
assert.equal(desk.ev('state.notes.laconic'),undefined)
assert.equal(desk.ev('state.saved.length'),0)
assert.equal(desk.ev("catalog.has('sampleword')"),true)
desk.edit("for(let i=0;i<270;i++)state.notes[ids[i]]='📝'.repeat(1000)")
await desk.sync();await phone.sync()
assert.equal(phone.ev("state.notes.ephemeral.length"),2000)
assert.equal(phone.ev("Object.keys(state.notes).length"),270)
const third=device('new phone')
await third.connect()
assert.equal(third.ev("Object.keys(state.notes).length"),270)
assert.equal(third.ev('state.session.queue.length'),8)
assert.equal(third.ev('state.session.queue.filter(w=>w==="abate").length'),1)
const runs=cloudStorage.size
third.auth.getUser=async()=>({uuid:'user-b'})
third.edit("state.notes.abate='never leak'")
await third.ev('syncNow()')
assert.equal(third.ev('syncStage'),'auth')
assert.equal(cloudStorage.size,runs)
assert.doesNotMatch(JSON.stringify([...cloudStorage]),/never leak/)
console.log('Passed: mock device pairing, first sync with existing data, offline conflicts, retry queue, note deletion, bookmarks, custom words, large split snapshots, account mismatch.')
