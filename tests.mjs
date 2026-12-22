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
