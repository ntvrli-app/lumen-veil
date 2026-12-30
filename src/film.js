import {camera} from './render.js'
import {Field} from './field.js'

const A=[0,4], B=[-8,-4], C=[8,-5]
const seeds=[A,B,C]
const mix=(x,y,a)=>x+(y-x)*a
const sat=x=>Math.max(0,Math.min(1,x))
const smooth=a=>sat(a)**2*(3-2*sat(a))
// Shot end, start and end poses (eye, subject, vertical field of view).
const shots=[
 [7, [-6,1.17,19, 1,3,-11,37],[-3,2.2,13, 0,5,-13,42]],
 [16, [6,4.5,9, 0,1,4,42], [1,3.8,12, 0,1.75,4,46]],
 [25, [-11,2.1,5, -8,1,-4,43],[-14,5.2,-2, -8,1.4,-4,47]],
 [32, [8,11,9, 4,0,-4,55],[14,5.6,2, 7,1.6,-5,48]],
 [41, [3,23,2, 0,0,0,53],[-5,21,6, 0,0,-1.5,55]],
 [49, [-8,7.7,15, -1,1.2,-1,48],[-3,10,16, 0,1.2,-2,52]],
 [55.5, [13,4,10, 0,1.3,-2,54],[7,6,13, 0,2,-3,60]],
 [64, [1,6,20, 0,3,-6,55],[0,9,23, 0,3.65,-6,45]],
 [72, [-2.5,7.3,8, -6.5,7.1,-16,44],[-1.5,7.5,14, -7.4,6.9,-16,41]]
]
const gestures=[
 [10,A],[13,A],[20,B],[23,B],[27,C],[29,C],
 [35,A,A,-1],[37,B,B,-1],[39,C,C,-1],
 [43,A,B],[45,B,A],[47,B,C],[49,C,B],[51,C,A],[53,A,C]
]
export const cues=gestures.flatMap(([at,a,b=a,pol=1])=>[[at-(pol===1?1.2:.9),'hold',pol],[at,'release',1,pol]])
  .concat([14,24,30,46,50,54].map((at,i)=>[at,'bloom',i%3]),[[55.5,'finale']]).sort((a,b)=>a[0]-b[0])
export function film(){
  const field=new Field()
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
    while(tick<=Math.floor(t*60+.00001)){
      events.get(tick)?.()
      field.step(1/60)
      tick++
    }
    const i=shots.findIndex(([end])=>end>t)
    const [end,start,stop]=shots[i<0?shots.length-1:i]
    const begin=i>0?shots[i-1][0]:0
    const k=(t-begin)/(end-begin)
    const pose=start.map((x,j)=>mix(x,stop[j],.57*k+.43*smooth(k)))
    const cam=camera(pose.slice(0,3),pose.slice(3,6),pose[6],aspect)
    const targets=seeds.map(([x,z])=>{const s=field.sample(x,z);return [x,z,s.solid,s.memory]})
    let cursor=[0,0,0,0]
    for(const [when,a,b=a,sign=1] of gestures){
      const u=1-(when-t)/(sign>0?1.2:.9)
      if(u>=0 && u<1)cursor=[...a.map((x,k)=>mix(x,b[k],smooth((u-.16)*1.47))),u,sign]
    }
    const brightness=smooth(t/1.9)*smooth((72-t)/2.4)*(1-.86*smooth(1-Math.abs(t-64)/.72))
    return {cam,field,t:t+2,targets,cursor,visible:smooth((t-5.8)*.88)*(1-smooth((t-59)*.35)),
      links:[45.6,49.6,53.6].map(s=>smooth((t-s)*1.2)*(1-smooth((t-61)/3))),ending:smooth((t-54)/3.6)*(1-.67*smooth((t-60)/4)),brightness}
  }
}
