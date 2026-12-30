import {camera} from './render.js'
import {Life} from './life.js'
import {Field} from './field.js'

const A=[0,4], B=[-8,-4], C=[8,-5]
const seeds=[A,B,C]
const mix=(x,y,a)=>x+(y-x)*a
const sat=x=>Math.max(0,Math.min(1,x))
const smooth=a=>sat(a)**2*(3-2*sat(a))
// Every shot is a quadratic rail. The camera, subject and angle of view each
// have their own control point, so an orbit need not cut through its subject.
// Columns: cut time, then opening pose, guide pose and closing pose.
// Pose: eye XYZ, look-at XYZ, vertical field of view in degrees.
const shots=[
 // Trace the reflection first. Rise slowly enough to see the prism's full ring.
 [7, [-7.7,.68,20, 1.6,1.36,-9,38], [-5.9,1.24,14, 1.2,5.8,-16,40], [-1.5,2.9,11, .1,6.5,-16,40]],
 // Approach a single seed. At the first cast the expanding circle fills the image.
 [11.8, [2.7,2.25,11.1, -.3,1.08,4,39], [5.6,3,10.4, 0,1,4,42], [7.1,6.7,6.5, 0,.51,4,51]],
 // Stay with the first cluster as it emerges, then tilt up to its tip.
 [16.8, [5.7,3.13,7.5, .24,1.12,4.6,39], [4.1,3.3,7.8, .5,1.23,5.1,45], [2.55,4.55,8.05, .62,1.54,5.25,47]],
 // Use the first golden ridge in the foreground to find the second seed.
 [25, [-4.5,6.25,10.6, -6.8,1.03,-3,43], [-12.6,4.3,6.2, -8,.78,-4,45], [-13,5.65,-.18, -8,1.92,-4,52]],
 // Cross to the opposite shore before lifting above the whole constellation.
 [32, [6.8,3.65,6.22, 8,1.24,-5,44], [12.4,4.55,4.85, 8,.61,-5,49], [13,11,1, 6.5,1,-4.5,57]],
 // Near-nadir, put the eroding wavefronts in silhouette against the remaining gold.
 [41, [3.5,20,4.8, 0,.4,-.55,51], [.65,25.4,3.5, 0,.3,-1.5,54], [-4,20,6.7, 0,.13,-2.1,51]],
 // Follow each side of the triangle. Each cut anticipates the next cast.
 [45.75, [-10.7,8.3,11, -4.6,.25,-.14,49], [-8.6,6.1,10.5, -4,.73,-.34,50], [-6,6.2,10.9, -4,1,0,53]],
 [50.12, [-4.1,10,10, .3,.74,-4.51,53], [-.4,8.55,9.05, 0,1.5,-4.5,53], [4,7.5,8.7, -.19,2.3,-4.5,56]],
 [55.5, [12.6,6,9.7, 4,1.7,-.6,54], [10.5,5.1,11.6, 4,2.2,-.9,55], [6.9,5.8,11.6, 2.4,2.65,-2,59]],
 // Pull straight back and crane up in one uninterrupted movement. The growing
 // foreground passes below the camera as the complete valley comes into view.
 [64, [2.2,5.1,10.8, .1,3.5,-4,61], [-1.6,10,18.8, .4,3.5,-6,53], [-2.1,14.3,25, .2,3.6,-6,46]],
 // Hold negative space at frame left for the title and let the field settle.
 [72, [-2.5,7.3,8, -6.5,7.1,-16,44], [-2.48,7.53,11.6, -7.15,6.88,-16,42], [-1.5,7.5,14, -7.4,6.9,-16,41]]
]

export function filmCamera(t,aspect=16/9){
  const time=Math.max(0,Math.min(t,72))
  const i=shots.findIndex(([end])=>end>time)
  const index=i<0?shots.length-1:i
  const [end,start,guide,stop]=shots[index]
  const begin=index?shots[index-1][0]:0
  const k=(time-begin)/(end-begin)
  const u=.57*k+.43*smooth(k)
  const pose=start.map((x,j)=>mix(mix(x,guide[j],u),mix(guide[j],stop[j],u),u))
  // Let the seed begin rising just before the tilt.
  if(index===2)pose[4]+=1.5*smooth((time-12.75)/1.9)
  return camera(pose.slice(0,3),pose.slice(3,6),pose[6],aspect)
}
const gestures=[
 [10,A],[13,A],[20,B],[23,B],[27,C],[29,C],
 [35,A,A,-1],[37,B,B,-1],[39,C,C,-1],
 [43,A,B],[45,B,A],[47,B,C],[49,C,B],[51,C,A],[53,A,C]
]
export const cues=gestures.flatMap(([at,a,b=a,pol=1])=>[[at-(pol===1?1.2:.9),'hold',pol],[at,'release',1,pol]])
  .concat([14,24,30,46,50,54].map((at,i)=>[at,'bloom',i%3]),[[55.5,'finale']]).sort((a,b)=>a[0]-b[0])
export function film(){
  const field=new Field(),life=new Life()
  let tick=0
  const events=new Map()
  function add(t,f){const n=Math.round(t*60),prev=events.get(n);events.set(n,prev?()=>{prev();f()}:f)}
  for(const [t,a,b=a,sign=1] of gestures){
    let held
    add(t-(sign===1?1.2:.9),()=>held=field.capture(...a))
    add(t,()=>{
      field.emit(...b,1,sign,held)
      if(a!==b)field.emit(...a,1,sign,held)
    })
  }
  for(const [i,j,when] of [[0,1,45.8],[1,2,49.8],[2,0,53.8]]){
    add(when,()=>field.emit(...seeds[i].map((x,k)=>(x+seeds[j][k])*.5),1))
  }
  for(let i=0;i<3;i++)add(55.5+i*1.16,()=>{
    for(let j=0;j<9;j++)field.emit(Math.sin(j*2.094+i)*(.6+Math.floor(j/3)*5),Math.cos(j*2.094+i)*(.6+Math.floor(j/3)*5)-2,1)
  })
  return function frame(t,aspect=16/9){
    // Linger on the first travelling front. This smooth retime rejoins the
    // music at full speed before the next capture, without skipping any ticks.
    const u=sat((t-10)/1.8)
    const simulationTime=t-.29*(4*u*(1-u))**2
    while(tick<=Math.floor(simulationTime*60+.00001)){
      events.get(tick)?.()
      field.step(1/60)
      life.update(field,1/60)
      tick++
    }
    const cam=filmCamera(t,aspect)
    const targets=seeds.map(([x,z])=>{const s=field.sample(x,z);return [x,z,s.solid,s.memory]})
    let cursor=[0,0,0,0]
    for(const [when,a,b=a,sign=1] of gestures){
      const u=1-(when-t)/(sign>0?1.2:.9)
      if(u>=0 && u<1)cursor=[...a.map((x,k)=>mix(x,b[k],smooth((u-.16)*1.47))),u,sign]
    }
    const brightness=smooth(t/1.9)*smooth((72-t)/2.4)*(1-.86*smooth(1-Math.abs(t-64)/.72))
    return {cam,field,school:Array.from(life.uniforms()),course:Array.from(life.headings()),passage:sat((t-55.5)/8.5),t:t+2,targets,cursor,visible:smooth((t-5.8)*.88)*(1-smooth((t-59)*.35)),
      links:[45.6,49.6,53.6].map(s=>smooth((t-s)*1.2)*(1-smooth((t-61)/3))),ending:smooth((t-54)/3.6)*(1-.67*smooth((t-60)/4)),brightness}
  }
}
