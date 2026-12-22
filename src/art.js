// A small, deterministic landscape renderer. The time of day shifts between cards.
const skies=[
  ['#fff4dc','#ffdfb2','#ffad85','#ff7446','#f99578','#dd716d','#a34d64','#573853','#28243f','#171b33','#ffb285','#fde0aa'],
  ['#e2ecff','#fbe3ea','#ffaeb1','#ff7964','#e597ab','#b382a2','#846899','#544874','#393358','#1c2446','#dfa0bd','#ffdfca'],
  ['#e1f2ed','#fff4ce','#ffcd83','#f9984e','#dab181','#9fa892','#698c87','#35636a','#233e4b','#102835','#a2c2a3','#fff1b3'],
  ['#d9e5ff','#efdcff','#f8c4c3','#fff7dc','#cf99bd','#9780b6','#686ba4','#484784','#2f3066','#191c45','#baa3d1','#ffddc5']
]
function randomSource(seed){
  let x=(seed+38247)>>>0
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}
}
const scenes=new Map()
function landscape(canvas,palette,variant){
  const rect=canvas.getBoundingClientRect()
  if(!rect.width||!rect.height)return
  const density=Math.min(2,Math.max(1.5,window.devicePixelRatio||1))
  const W=canvas.width=Math.round(rect.width*density),H=canvas.height=Math.round(rect.height*density)
  const ctx=canvas.getContext('2d'),key=[W,H,palette,variant].join('-')
  if(scenes.has(key)){ctx.drawImage(scenes.get(key),0,0);return}
  const p=skies[palette],rnd=randomSource(variant*731+4),narrow=W/H<1.22
  const x0=W*(narrow?.819:.822),y0=H*(narrow?.61:.508),rad=Math.min(W*.097,H*.156)
  function grad(y1,y2,...colors){
    const g=ctx.createLinearGradient(0,y1,0,y2)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g
  }
  function rectFill(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  rectFill(0,0,W,H,grad(0,H*.78,p[0],p[1],p[2]))
  let haze=ctx.createRadialGradient(W*.48,H*.32,0,W*.48,H*.32,W*.55)
  haze.addColorStop(0,'#fffbea93');haze.addColorStop(1,'#fff8e300')
  rectFill(0,0,W,H,haze)
  function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
  circle(x0,y0,rad,grad(y0-rad,y0+rad,p[3],palette===3?'#ffe5ae':p[3]+'9a'))
  // Long, fine clouds, with the central sky kept clear for the typography.
  for(let i=0;i<18;i++){
    let x=(i%2?rnd()*.22:.82+rnd()*.2)*W,y=(.16+rnd()*.47)*H,w=(.045+rnd()*.19)*W
    const c=i%3?'#fffbe657':p[2]+'40'
    ctx.fillStyle=c
    ctx.beginPath()
    ctx.moveTo(x-w*.7,y)
    for(let k=0;k<25;k++){
      let t=k/24
      ctx.lineTo(x+w*(t*1.4-.7),y-Math.pow(Math.sin(t*Math.PI),2)*H*(.004+rnd()*.003))
    }
    ctx.lineTo(x+w*.8,y);ctx.fill()
  }
  const rise=narrow?.095:0
  function ridge(points,rough){
    const path=[]
    for(let k=0;k<points.length-1;k++){
      function divide(x1,y1,x2,y2,r){
        if(x2-x1<1.9){path.push([x1,y1]);return}
        const x=(x1+x2)/2,y=(y1+y2)/2+(rnd()-.5)*r
        divide(x1,y1,x,y,r*.62);divide(x,y,x2,y2,r*.62)
      }
      const [a,b]=points[k],[c,d]=points[k+1]
      divide(a*W,(b+rise*(1-b)*1.9)*H,c*W,(d+rise*(1-d)*1.9)*H,rough*H)
    }
    return path
  }
  function paint(path,color,bottom=H){
    ctx.fillStyle=color;ctx.beginPath()
    ctx.moveTo(path[0][0],bottom)
    for(let [x,y] of path)ctx.lineTo(x,y)
    ctx.lineTo(path.at(-1)[0]+1,bottom);ctx.closePath();ctx.fill()
  }
  function pine(x,y,h,c){
    ctx.fillStyle=c
    const half=h*(.15+rnd()*.085)
    ctx.beginPath();ctx.moveTo(x,y-h)
    for(let side of [1,-1]){
      if(side===-1)ctx.moveTo(x,y-h)
      for(let k=1;k<24;k++){
        let t=k/24
        ctx.lineTo(x+side*half*t*(.65+rnd()*.62),y-h*(1-t)+h*(.035+rnd()*.021))
        ctx.lineTo(x+side*half*t*(.19+rnd()*.2),y-h*(1-t))
      }
      ctx.lineTo(x,y);ctx.closePath()
    }
    ctx.fill();rectFill(x-h*.01,y-h*.24,h*.02,h*.32,c)
  }
  let far=ridge([[0,.432],[.055,.474],[.145,.41],[.202,.492],[.24,.473],[.346,.57],[.42,.6],[.485,.552],[.54,.584],[.6,.54],[.653,.574],[.721,.53],[.78,.581],[.89,.493],[.96,.39],[1.01,.415]],.038)
  paint(far,grad(H*.43,H*.73,p[4],p[2]))
  let back=ridge([[0,.355],[.053,.408],[.12,.51],[.164,.523],[.23,.595],[.28,.606],[.38,.67],[.505,.62],[.56,.648],[.68,.589],[.74,.639],[.842,.578],[.921,.505],[1.01,.438]],.027)
  paint(back,grad(H*.38,H*.75,p[5],p[4]))
  const bank=ridge([[0,.56],[.08,.501],[.18,.642],[.25,.65],[.34,.704],[.45,.658],[.58,.693],[.687,.637],[.77,.689],[.884,.612],[.95,.555],[1.01,.5]],.022)
  paint(bank,grad(H*.55,H*.77,p[6],p[5]))
  const water=H*(narrow?.798:.754)
  rectFill(0,water,W,H-water,grad(water,H,p[10],p[6]))
  for(let i=0;i<1450;i++){
    const t=rnd(),sun=i%4===0,x=sun?x0+(rnd()-.5)*W*(.05+t*.48):rnd()*W
    rectFill(x,water+t*(H-water),rnd()*W*.052+2,rnd()*density*1.25,(sun?p[11]:rnd()>.48?p[11]:p[5])+(sun?'b0':'51'))
  }
  const left=ridge([[-.01,.511],[.073,.586],[.135,.656],[.21,.65],[.357,.732],[.52,.75],[.54,.758]],.015)
  const right=ridge([[.646,.755],[.73,.735],[.84,.694],[.9,.647],[.98,.59],[1.01,.556]],.015)
  for(let a of [left,right]){
    paint(a,p[7],water+H*.017)
    for(let [x,y] of a)if(rnd()>.15)pine(x,y+H*.004,H*rnd()*.045*Math.min(1,Math.abs(x/W-(a===left?.54:.646))*8+.05),p[7])
  }
  // Broken dark reflections and two nearer, tree-lined headlands.
  for(let i=0;i<105;i++){
    const side=i%2===0, t=rnd()**2
    rectFill(side?0:W*(.663+rnd()*.05+t*.3),water+H*(.016+t*.06),W*(.535-t*.34-rnd()*.1),density*rnd()*1.5,p[7]+'ba')
  }
  const mid=ridge([[-.01,.625],[.073,.706],[.20,.786],[.26,.81],[.329,.85],[.4,.899],[.66,.96],[.74,.925],[.85,.862],[.946,.731],[1.01,.672]],.02)
  paint(mid,p[8])
  for(let [x,y] of mid)if(rnd()>.24)pine(x,y+H*.013,H*(.015+(.04+rnd()**2*.088)*Math.abs(x/W-.5)*2),p[8])
  const close=ridge([[-.01,.711],[.08,.808],[.15,.871],[.272,.94],[.397,.97],[.59,1.014],[.75,.975],[.86,.921],[.928,.878],[1.01,.772]],.018)
  paint(close,p[9])
  for(let [x,y] of close)if(rnd()>.37)pine(x,y+H*.01,H*(.018+(.017+rnd()**2*.09)*Math.abs(x/W-.5)*2),p[9])
  for(let [x,y,h] of [[.013,.794,.332],[.052,.833,.26],[.085,.863,.193],[.132,.895,.127],[.955,.895,.237],[.983,.811,.308],[.911,.917,.178],[.887,.935,.112]]){
    pine(W*x,H*(y+rise*.5),H*h*(narrow?.67:1),p[9])
  }
  function bird(x,y,size,angle){
    ctx.save();ctx.translate(W*x,H*y);ctx.rotate(angle);ctx.scale(size,size);ctx.fillStyle='#382d38'
    ctx.beginPath();ctx.moveTo(-1,-.3);ctx.quadraticCurveTo(-.38,-.32,0,0);ctx.quadraticCurveTo(.31,-.49,1,-.52);ctx.quadraticCurveTo(.22,-.27,.05,.2);ctx.quadraticCurveTo(-.32,-.12,-1,-.3);ctx.fill();ctx.restore()
  }
  const b=narrow?.13:0
  bird(.116,.313+b,W*.016,-.07);bird(.151,.267+b,W*.009,.33)
  bird(.19,.325+b,W*.012,-.22);bird(.075,.238+b,W*.007,-.12)
  bird(.748,.218,W*.009,-.12);bird(.784,.179,W*.012,.16)
  // Grain is blended into the print, never over the text.
  let pix=ctx.getImageData(0,0,W,H),a=pix.data
  for(let i=0;i<a.length;i+=4){
    let g=(rnd()+rnd()-1)*(i<a.length*.37?12:21)
    a[i]+=g;a[i+1]+=g;a[i+2]+=g
  }
  ctx.putImageData(pix,0,0)
  const cache=document.createElement('canvas');cache.width=W;cache.height=H;cache.getContext('2d').drawImage(canvas,0,0)
  if(scenes.size>4)scenes.delete(scenes.keys().next().value)
  scenes.set(key,cache)
}
