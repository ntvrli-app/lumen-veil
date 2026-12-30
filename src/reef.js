import {points} from './journey.js'

// Reconstruct a canopy directly from the field. A cut through a bridge's
// weakest cross-section can bring the whole span down. Load and sharing don't
// need to remember a separate list of decorative objects.
const anchors=[...points]
for(let z=-16;z<=16;z+=8)for(let x=-16;x<=16;x+=8){
  if(points.every(([a,b])=>Math.hypot(x-a,z-b)>6))anchors.push([x,z])
}
const edges=[]
for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++){
  const [x,z]=anchors[i], [u,v]=anchors[j]
  const length=Math.hypot(u-x,v-z)
  if(j<3||length<7||length>12)continue
  edges.push({i,j,x,z,u,v,length})
}
function support(field,[x,z],[u,v]){
  let min=1
  for(let k=0;k<=8;k++){
    const s=field.sample(x+(u-x)*k/8,z+(v-z)*k/8)
    min=Math.min(min,s.memory*.67+s.solid*.33)
  }
  return min
}
const unit=x=>Math.min(1,Math.max(0,x))
export function canopy(field){
  const strength=anchors.map(([x,z])=>field.sample(x,z).solid)
  const core=points.map((p,i)=>unit((support(field,p,points[(i+1)%3])-.09)*3))
  const candidates=[]
  for(const edge of edges){
    const {i,j}=edge
    const ends=Math.min(strength[i],strength[j])
    if(ends<.36)continue
    const spine=support(field,anchors[i],anchors[j])
    if(spine<.18)continue
    candidates.push({...edge,weight:unit((ends-.36)*2.3)*unit((spine-.18)*4.7)})
  }
  candidates.sort((a,b)=>b.weight-a.weight||a.length-b.length)
  const picked=[],degree=new Uint8Array(anchors.length)
  for(const e of candidates){
    if(degree[e.i]>=2||degree[e.j]>=2)continue
    degree[e.i]++;degree[e.j]++
    picked.push(e)
    if(picked.length===7)break
  }
  return {core,picked}
}

export class Reef{
  constructor(){this.arcs=new Map();this.core=[0,0,0];this.timer=0}
  update(field,dt){
    this.timer-=dt
    if(this.timer<=0){
      const {core,picked}=canopy(field)
      this.timer=.22
      this.core=core
      for(const a of this.arcs.values())a.target=0
      for(const e of picked){
        const key=e.i*100+e.j
        if(!this.arcs.has(key))this.arcs.set(key,{...e,value:0})
        this.arcs.get(key).target=e.weight
      }
    }
    const rate=1-Math.exp(-dt*1.24)
    for(const [key,e] of this.arcs){
      e.value+=(e.target-e.value)*rate
      if(e.target===0&&e.value<.015)this.arcs.delete(key)
    }
  }
  uniforms(field){
    const endpoint=(x,z)=>[x,z,field.sample(x,z).solid,1]
    return Array.from(this.arcs.values()).slice(0,10).map(({x,z,u,v,value})=>({
      targets:[...endpoint(x,z),...endpoint(u,v),0,0,0,0],links:[value,0,0]
    }))
  }
}
