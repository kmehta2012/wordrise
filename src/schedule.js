// Dates use local calendar days, including across midnight and daylight-saving changes.
const dateKey=(d=new Date())=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')
const shift=(key,n)=>{const d=new Date(key+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d)}
const labels=['Again','Close','Got it'], gaps=[2,5,12,30,60,120,240]
function interval(previous,grade){
  if(grade===0)return 1
  if(grade===1)return Math.max(1,Math.min(5,Math.floor((previous?.gap||1)/2)))
  return gaps[Math.min(gaps.length-1,previous?.level||0)]
}
function schedule(previous,grade,today){
  const gap=interval(previous,grade)
  return {grade,gap,level:grade===2?Math.min(gaps.length,(previous?.level||0)+1):grade===1?Math.max(0,(previous?.level||0)-1):0,
    due:shift(today,gap),seen:(previous?.seen||0)+1,misses:(previous?.misses||0)+Number(grade===0),last:today}
}
function blank(){return {version:1,cards:{},notes:{},saved:[],extra:[],history:{},goal:10,theme:0,session:null}}
function candidates(state,ids,today,exclude=[]){
  const skip=new Set(exclude),due=[],fresh=[]
  for(const w of ids){
    if(skip.has(w))continue
    const c=state.cards[w]
    if(!Object.hasOwn(state.cards,w))fresh.push(w)
    else if(c.due<=today)due.push(w)
  }
  return [...due.sort((a,b)=>state.cards[a].due.localeCompare(state.cards[b].due)||state.cards[a].grade-state.cards[b].grade),...fresh]
}
function session(day,words){return {day,words,queue:[...words],marks:{},retry:[],undo:null}}
function review(s,db,rating,w=s.queue[0]){
  if(!s.queue.includes(w))return
  const redo=Object.hasOwn(s.marks,w)
  s.undo={w,queue:[...s.queue],retry:[...s.retry],marks:{...s.marks},previous:db?.cards[w]||null}
  s.queue.splice(s.queue.indexOf(w),1)
  if(!redo){
    s.marks[w]=rating
    if(db){
      db.cards[w]=schedule(db.cards[w],rating,s.day)
      db.history[s.day]=s.marks
    }
    if(rating===0){
      s.retry.push(w)
      s.queue.splice(Math.min(3,s.queue.length),0,w)
    }
  }else{
    s.retry=s.retry.filter(word=>word!==w)
    // Each missed card gets one same-day retry. Its next review is tomorrow.
  }
}
function undoReview(s,db){
  const u=s.undo
  if(!u)return
  s.queue=u.queue;s.retry=u.retry;s.marks=u.marks;s.undo=null
  if(db){
    if(u.previous)db.cards[u.w]=u.previous
    else delete db.cards[u.w]
    if(Object.keys(s.marks).length)db.history[s.day]=s.marks
    else delete db.history[s.day]
  }
}
function streak(history,today){
  let n=0,key=Object.keys(history[today]||{}).length?today:shift(today,-1)
  while(Object.keys(history[key]||{}).length){n++;key=shift(key,-1)}
  return n
}
function extend(s,db,ids,n){
  const next=candidates(db,ids,s.day,s.words).slice(0,n)
  s.words.push(...next);s.queue.push(...next);s.undo=null
}
function setGoal(db,ids,n){
  db.goal=n
  const s=db.session
  if(!s)return
  if(n>s.words.length)extend(s,db,ids,n-s.words.length)
  else if(n<s.words.length){
    const keep=new Set(Object.keys(s.marks))
    for(const w of s.words)if(keep.size<n)keep.add(w)
    s.words=s.words.filter(w=>keep.has(w))
    s.queue=s.queue.filter(w=>keep.has(w))
    s.undo=null
  }
}
