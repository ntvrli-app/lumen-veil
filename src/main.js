import {renderer,camera,screen,ground} from './render.js'
import {Journey,points} from './journey.js'
import {film,cues} from './film.js'
import {Reef} from './reef.js'
import {Soundscape} from './sound.js'

const $=id=>document.getElementById(id)
const canvas=$('world'), sound=new Soundscape(), modal=$('modal')
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const mix=(x,y,a)=>x+(y-x)*a
const ease=s=>clamp(s)**2*(3-2*clamp(s))
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const saveKey='lv.field.1', mission=['Awaken three seeds','Dissolve the crystal','Link the three seeds','Shape the basin']
const chapter=['I  /  Awakening','II  /  Reversal','III  /  Resonance','∞  /  Open field']
const hints=['Hold a glowing seed, then release. Repeat to grow crystal.','Release violet waves on each crystal until it dissolves.','Drag from one seed to another. Connect all three pairs.','Grow islands side by side to weave light. Pause to share.']
let reef=new Reef(),run=new Journey(), app, muted=false, shared=false, hasSave=false, playing=false, t=0, cam, intro=0
let aim=points[0],holding=null,polarity=1,sel=0,reveal=0,ending=0,notice,confirming=false,dirty=false
let links=[0,0,0],moveX=0,moveZ=0,yaw=0,tilt=.585,zoom=1,orbit=null,pinch=null
let dx=0,dz=0,ang=0,pitch=tilt,radius=1,keys=new Set(),contacts=new Map(),quality=1
let filmFrame=null,filmStart=0,cue=0,filmAudio=null
const mobile=()=>innerWidth/innerHeight<1
function warn(msg){$('error').hidden=false;$('error').textContent=msg}
try{
  const hash=location.hash.slice(1)
  if(hash)shared=run.loadLink(hash)
  if(!shared){
    let data=localStorage.getItem(saveKey)
    hasSave=data&&run.restore(JSON.parse(data))
  }
}catch{$('saving').textContent='Storage is unavailable. Use a world link to keep a copy.'}
function save(){
  if(shared||!playing||!dirty)return
  try{localStorage.setItem(saveKey,JSON.stringify(run.serialize()));hasSave=true;dirty=false}
  catch{$('saving').textContent='Storage is full. Use a world link to keep a copy.'}
}
function title(){
  $('enter').firstElementChild.textContent=shared?'Visit world':hasSave?'Continue':'Enter the Veil'
}
function toast(s,ms=2400){
  $('toast').textContent=s;$('toast').style.opacity=1
  clearTimeout(notice);notice=setTimeout(()=>$('toast').style.opacity=0,ms)
}
function hint(){
  const n=run.stage
  $('hint').textContent=holding?'Release to cast  ·  Drag to carry light':n===0&&polarity<0?'Switch to Grow to awaken the seeds.':n===1&&polarity>0?'Switch to Erode to dissolve the crystals.':n===2&&polarity<0?'Switch to Grow to link the seeds.':hints[n]
}
function refresh(){
  $('part').textContent=chapter[run.stage];$('mission').textContent=mission[run.stage]
  $('reverse').classList.toggle('negative',polarity<0)
  $('reverse').querySelector('span').textContent=polarity>0?'Grow':'Erode'
  $('reverse').setAttribute('aria-label',polarity>0?'Grow active. Switch to Erode':'Erode active. Switch to Grow')
  ;[...$('pips').children].forEach((el,i)=>el.classList.toggle('lit',run.progress[i]||run.stage===3))
  $('pips').hidden=run.stage===3
  hint()
}
function attach(){
  reef=new Reef()
  run.onBloom=i=>{sound.bloom(i);refresh();dirty=true}
  run.onStage=n=>{
    polarity=n===1?-1:1;refresh()
    $('reveal').firstElementChild.textContent=n===3?'The Veil remembers':chapter[n]
    $('reveal').lastElementChild.textContent=n===3?'A world of your own':mission[n]
    $('reveal').style.opacity=1;reveal=n===3?4.6:2.65
    if(n===3){sound.finale();for(const pt of points)run.field.emit(...pt,1,1)}
    dirty=true
  }
  ending=run.stage===3?1:0;polarity=run.stage===1?-1:1
  if(run.stage===3)reef.update(run.field,0)
  links=run.progress.map((x,i)=>run.stage===3?reef.core[i]:run.stage===2&&x?1:0)
  refresh();title()
}
function resetCam(){
  moveX=moveZ=yaw=0;zoom=1;tilt=.585
}
function start(){
  if(playing||filmFrame||!app)return
  playing=true;document.body.classList.add('playing')
  intro=reduced?1:0;sound.enable(!muted);resetCam();canvas.focus()
  aim=points[0];sel=0;refresh()
  if(shared)toast('Visiting a shared field  ·  Local save protected')
}
function cancel(){
  holding=null;contacts.clear();keys.clear();orbit=pinch=null
  sound.cancel();hint()
}
function pause(guide=false){
  if(filmFrame){endFilm();return}
  cancel();save();confirming=false;$('reset').textContent='Start over'
  $('manual').hidden=!guide;$('rest').hidden=guide
  $('resume').textContent=playing?'Resume':'Back'
  if(!modal.open)modal.showModal()
  sound.enable(false)
}
function resume(){
  modal.close();sound.enable(!muted&&playing)
  if(playing)canvas.focus()
}
function toggle(){
  polarity*=-1;refresh();sound.hover()
}
function toggleSound(){
  muted=!muted;$('audio').setAttribute('aria-pressed',String(!muted))
  sound.enable(!muted&&!filmFrame)
  if(filmAudio)filmAudio.muted=muted
  if(!muted)sound.hover()
}
function photo(){
  if(!playing)return
  paint(true)
  canvas.toBlob(blob=>{
    if(!blob)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download='Lumen-Veil.png';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
}
$('photo').onclick=photo;$('enter').onclick=start;$('audio').onclick=toggleSound
$('guide').onclick=$('help').onclick=()=>pause(true)
$('pause').onclick=()=>pause()
$('resume').onclick=$('close').onclick=resume
modal.oncancel=e=>{e.preventDefault();resume()}
$('reverse').onclick=toggle;$('recenter').onclick=resetCam
$('exit').onclick=()=>{
  save();playing=false;intro=0;resume();title()
  document.body.classList.remove('playing');$('reveal').style.opacity=0;reveal=0
}
$('reset').onclick=()=>{
  if(!confirming){confirming=true;$('reset').textContent=shared?'Leave shared field and reset local save?':'Erase this field? Press again to confirm';return}
  if(shared)history.replaceState(null,'',location.pathname)
  shared=false;run=new Journey();attach();resetCam();dirty=true;save();resume()
  reveal=0;$('reveal').style.opacity=0
}
$('copy').onclick=async()=>{
  const link=location.origin+location.pathname+'#'+run.link()
  try{await navigator.clipboard.writeText(link);$('copy').textContent='World link copied';setTimeout(()=>$('copy').textContent='Copy world link',2400)}
  catch{prompt('Copy this world link',link)}
}

function targetAt(x,y){
  let nearest=Infinity,result=null
  for(const [px,pz,h] of run.targets()){
    for(let dy of [0,.62,1.2]){
      const p=screen(cam,[px,dy+(1+dy*1.15)*h,pz])
      const d=Math.hypot((p[0]-x)*innerWidth,(p[1]-y)*innerHeight)
      if(p[2]>0 && d<nearest && d<clamp(innerHeight*1.62/p[2],29,80)){nearest=d;result=[px,pz]}
    }
  }
  if(result && run.stage!==3)return result
  return ground(cam,x,y).map(v=>clamp(v,-22,22))
}
const pointer=e=>targetAt(e.clientX/innerWidth,e.clientY/innerHeight)
function begin(pt,key){
  if(holding)return
  aim=pt
  holding={source:run.capture(...pt),start:performance.now(),key}
  sound.hold(polarity);hint()
}
function charge(){return holding?clamp((performance.now()-holding.start)/920):0}
function release(pt){
  if(!holding)return
  const q=charge(),cap=holding.source;holding=null;aim=pt
  run.release(...pt,q,polarity,cap);sound.release(q,polarity)
  dirty=true;hint()
  if(run.stage===2 && polarity===1&&(!points.some(([x,z],i)=>i!==cap.id&&Math.hypot(x-pt[0],z-pt[1])<2.4)||cap.id<0))
    toast('Begin on one seed and release on another')
  else if(run.stage===0&&run.casts<3)toast(q<.48?'Hold longer for a stronger wave':'Cast again where the light remains')
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(filmFrame){endFilm();return}
  if(!playing||intro<.78||modal.open)return
  canvas.setPointerCapture(e.pointerId);contacts.set(e.pointerId,[e.clientX,e.clientY])
  if(contacts.size>1){
    holding=null;sound.cancel();hint()
    const [[a,b],[c,d]]=[...contacts.values()]
    pinch={gap:Math.max(1,Math.hypot(a-c,b-d)),x:(a+c)*.5,y:(b+d)*.5,yaw,tilt,zoom}
  }else if(e.button===2||e.shiftKey||e.button===1)orbit=[e.clientX,e.clientY,yaw,tilt]
  else begin(pointer(e),'mouse')
}
canvas.onpointermove=e=>{
  if(!playing||!cam||modal.open)return
  if(contacts.has(e.pointerId))contacts.set(e.pointerId,[e.clientX,e.clientY])
  if(pinch&&contacts.size>=2){
    const [[a,b],[c,d]]=[...contacts.values()]
    yaw=pinch.yaw+((a+c)*.5-pinch.x)*.006
    tilt=clamp(pinch.tilt+((b+d)*.5-pinch.y)*.004,.18,1.45)
    zoom=clamp(pinch.zoom*pinch.gap/Math.max(1,Math.hypot(a-c,b-d)),.33,1.54)
  }else if(orbit){
    yaw=orbit[2]+(e.clientX-orbit[0])*.005;tilt=clamp(orbit[3]+(e.clientY-orbit[1])*.004,.18,1.45)
  }else if(!pinch&&(!holding||holding.key==='mouse'))aim=pointer(e)
}
canvas.onpointerup=e=>{
  if(contacts.has(e.pointerId)&&!orbit&&!pinch&&holding?.key==='mouse')release(pointer(e))
  contacts.delete(e.pointerId)
  if(!contacts.size)orbit=pinch=null
}
canvas.onpointercancel=cancel
canvas.onwheel=e=>{if(playing){e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.33,1.54)}}
window.addEventListener('keydown',e=>{
  if(e.repeat||modal.open)return
  const k=e.code
  if(filmFrame){if(k==='Escape')endFilm();return}
  if(k==='KeyM')toggleSound()
  if(k==='KeyH')pause(true)
  if(!playing){if(k==='Enter'&&document.activeElement===document.body)start();return}
  if(k==='Escape'){e.preventDefault();pause();return}
  if(k==='KeyR')resetCam()
  if(k==='KeyQ')toggle()
  if(k==='KeyP')photo()
  keys.add(k)
  if(/^Digit[123]$/.test(k)){
    sel=Number(k[5])-1;aim=points[sel]
    if(holding)release(aim)
    else begin(aim,k)
  }
  if(k==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();begin(points[sel],k)}
})
window.addEventListener('keyup',e=>{
  keys.delete(e.code)
  if(holding?.key===e.code)release(aim)
})
window.addEventListener('blur',cancel)
window.addEventListener('pagehide',save)
window.addEventListener('hashchange',()=>{save();location.reload()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){save();cancel();if(filmFrame)endFilm()}
})
setInterval(save,2400)
function update(dt){
  t+=dt
  if(!playing)return
  intro=clamp(intro+dt*.66)
  if(reveal>0 && (reveal-=dt)<=0)$('reveal').style.opacity=0
  const strafe=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
  const walk=Number(keys.has('KeyS'))-Number(keys.has('KeyW'))
  moveX=clamp(moveX+(strafe*Math.cos(yaw)+walk*Math.sin(yaw))*dt*9,-16,16)
  moveZ=clamp(moveZ+(walk*Math.cos(yaw)-strafe*Math.sin(yaw))*dt*9,-16,16)
  const a=1-Math.exp(-dt*8)
  dx=mix(dx,moveX,a);dz=mix(dz,moveZ,a);ang=mix(ang,yaw,a)
  pitch=mix(pitch,tilt,a);radius=mix(radius,zoom,a)
  if(run.field._awake>0)dirty=true
  const before=run.progress.join()
  run.step(dt)
  if(before!==run.progress.join())refresh()
  if(run.stage===3)reef.update(run.field,dt)
  links=links.map((x,i)=>{
    const goal=run.stage===3?reef.core[i]:run.stage===2&&run.progress[i]?1:0
    return x+clamp(goal-x,-dt*.84,dt*.84)
  })
  ending=clamp(ending+(run.stage===3?1:-1)*dt*.56)
}
function paint(clean=false){
  const ar=innerWidth/innerHeight,portrait=mobile()
  const j=reduced?0:Math.sin(.18*t)
  const from=portrait?[0,4.2,22,0,.3,-16,clamp(26/ar,47,68)]:[j*.38,4.4,19,-4.65*ar,4.36+.15*j,-16,40]
  const d=radius*(portrait?clamp(24/ar,24,49):21.5)
  const to=[dx+Math.sin(ang)*d*Math.cos(pitch),Math.sin(pitch)*d,dz+Math.cos(ang)*d*Math.cos(pitch)-1,dx,0,dz-1,portrait?56:51]
  const pose=blend(from,to,ease(intro))
  cam=camera(pose.slice(0,3),pose.slice(3,6),pose[6],ar)
  const cursor=clean||!playing||orbit||pinch?[0,0,0,0]:[...aim,charge(),polarity]
  app.draw({cam,field:run.field,t,cursor,targets:run.targets(),visible:clean?0:ease(intro),links,ending,arcs:reef.uniforms(run.field)})
}
function resize(){
  if(!app)return
  const w=filmFrame?Math.min(innerWidth,innerHeight*16/9):innerWidth
  const h=filmFrame?w*9/16:innerHeight
  const s=Math.min(devicePixelRatio,Math.sqrt(2450000/(w*h)))*quality
  app.resize(Math.round(w*s),Math.round(h*s))
}
window.addEventListener('resize',resize)
let prev=0,slow=0,fast=0
function loop(now){
  requestAnimationFrame(loop)
  const delta=(now-prev)/1000;prev=now
  if(modal.open||document.hidden)return
  if(delta>.032){slow++;fast=0}else if(delta<.019){slow=0;fast++}
  if(slow>24&&quality>.55){quality=Math.max(.55,quality-.14);slow=0;resize()}
  if(fast>300&&quality<1){quality=Math.min(1,quality+.08);fast=0;resize()}
  if(filmFrame){
    const elapsed=Math.max(0,(now-filmStart)/1000)
    if(elapsed>=72){endFilm();return}
    while(cue<cues.length&&cues[cue][0]<=elapsed){
      const [,fn,...args]=cues[cue++]
      if(sound.enabled)sound[fn](...args)
    }
    const f=filmFrame(elapsed,canvas.width/canvas.height);app.draw(f)
    $('filmTitle').style.opacity=ease((elapsed-64)/1.6)*ease((72-elapsed)/1.5)
    return
  }
  const dt=clamp(delta,0,.15),steps=Math.ceil(dt*60)
  for(let j=0;j<steps;j++)update(dt/steps)
  paint()
}
function endFilm(){
  filmFrame=null;filmAudio?.pause();sound.enable(false);document.body.classList.remove('cinema');resize()
}
$('watch').onclick=()=>{
  if(!app)return
  filmFrame=film();filmStart=performance.now();cue=0
  document.body.classList.add('cinema');resize()
  sound.enable(!muted&&!filmFrame)
  if(!filmAudio)filmAudio=new Audio('./score.m4a')
  filmAudio.currentTime=0;filmAudio.muted=muted;filmAudio.volume=1
  filmAudio.play().catch(()=>sound.enable(!muted))
}
$('endFilm').onclick=endFilm
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();save();warn('Graphics paused. Reload to return to the field.')})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
try{
  attach()
  app=renderer(canvas);resize();paint()
  $('enter').disabled=false
  requestAnimationFrame(loop)
}catch(e){console.error(e);warn(e.message.includes('WebGL')?e.message:'Unable to start the world. Reload with graphics acceleration enabled.')}
