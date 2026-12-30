// Four schools of light rays. Only the field is persistent. The schools find
// their habitat again after a reload, including in a shared landscape.
const COUNT = 12
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(x,b))
const ease = x => { x=clamp(x);return x*x*(3-2*x) }
const {sin, cos, sqrt, exp} = Math
const cell = (x,z) => clamp(Math.floor(z*2+64),0,127)*128+clamp(Math.floor(x*2+64),0,127)

export class Life {
  constructor(){
    this.time = 0
    this.scan = 0
    this.xyz = new Float32Array(COUNT*4)
    this.xz = new Float32Array(COUNT*2)
    this.habitat = new Float32Array(23*23)
    this.schools = Array.from({length:4},(_,i)=>{
      const angle = 1.3+i*1.72
      return {x:8*cos(angle), z:6*sin(angle)-3, tx:0, tz:0, active:i?0:1, orbit:0}
    })
    this.rays = Array.from({length:COUNT},(_,i)=>{
      const s = i/3|0, wing = [0,-1,1][i%3], phase=i*2.4
      const x=this.schools[s].x+wing*1.35, z=this.schools[s].z-Math.abs(wing)*1.4
      return {x,z,y:1.42+.21*sin(phase),angle:phase*.053+s*1.72, speed:2.1, flash:0,
        turn:0,cruise:0,altitude:0,wing,phase,light:s?0:.6}
    })
    this._pack()
  }

  // Sample on a two-metre lattice. The strongest islands attract more rays,
  // and the weaker schools search the unoccupied parts of the basin.
  _survey(field){
    let food=0
    for(let k=0;k<this.habitat.length;k++){
      const x=(k%23)*2-22, z=(k/23|0)*2-22, j=cell(x,z)
      const value=.34*field.memory[j]+.66*field.solid[j]-.88*field.scar[j]
      this.habitat[k]=Math.max(0,value)
      food+=this.habitat[k]
    }
    for(let s=0;s<4;s++){
      const school=this.schools[s]
      school.active = s ? ease((food-[0,1.5,12,30][s])/[1,6,11,14][s]) : 1
      let best=0, px=0, pz=0
      for(let k=0;k<this.habitat.length;k++){
        if(this.habitat[k]<.015)continue
        const x=(k%23)*2-22,z=(k/23|0)*2-22
        const d2=(x-school.x)**2+(z-school.z)**2
        let score=this.habitat[k]*(.74+.26/(1+d2*.035))
        for(let j=0;j<s;j++){
          const other=this.schools[j]
          const gap=(other.tx-x)**2+(other.tz-z)**2
          score*=1-.89*clamp(1-gap/90)
        }
        if(score>best){ best=score;px=x;pz=z }
      }
      school.orbit=ease(best*4)
      school.tx=px;school.tz=pz
    }
  }

  update(field,dt){
    if(!Number.isFinite(dt)||dt<=0)return
    const count=Math.ceil(Math.min(dt,.15)*60)
    for(let n=0;n<count;n++)this._advance(field,Math.min(dt,.15)/count)
    this._pack()
  }

  _advance(field,dt){
    this.time+=dt
    this.scan-=dt
    if(this.scan<=1e-8){this._survey(field);this.scan+=.25}
    const t=this.time
    for(let s=0;s<4;s++){
      const g=this.schools[s]
      const a=t*.31+s*1.72
      let x=g.tx*g.orbit+(1-g.orbit)*7*cos(a)
      let z=g.tz*g.orbit+(1-g.orbit)*(5*sin(a*1.33)-2)
      // A newly released positive pulse draws nearby schools to investigate.
      let interest=0
      for(const p of field.pulses){
        if(p.polarity<0)continue
        const pull=clamp(1-((g.x-p.x)**2+(g.z-p.z)**2)/324)*exp(-p.age*1.6)
        if(pull>interest){interest=pull;x+=pull*(p.x-x);z+=pull*(p.z-z)}
      }
      const follow=1-exp(-dt*(.7+interest*2))
      g.x+=(x-g.x)*follow;g.z+=(z-g.z)*follow
    }

    // Compute all steering vectors before moving the flock so neighbours
    // observe exactly the same instant regardless of iteration order.
    for(let i=0;i<COUNT;i++){
      const r=this.rays[i], s=i/3|0, g=this.schools[s]
      const side=s%2?-1:1, leader=this.rays[s*3]
      const a=side*t*.76+s*2.07+.24*sin(t*.53+s)
      let x=g.x+3.25*cos(a)-r.x, z=g.z+2.8*sin(a)-r.z
      if(r.wing){
        const c=cos(leader.angle),l=sin(leader.angle),w=r.wing*(1.16+.21*sin(t+r.phase))
        x=.21*x+.79*(leader.x-r.x-1.12*c-w*l)
        z=.21*z+.79*(leader.z-r.z-1.12*l+w*c)
      }
      const d=sqrt(x*x+z*z)
      const pursuit=3/Math.max(1.45,d)
      x*=pursuit;z*=pursuit
      if(!r.wing){x-=side*sin(a)*1.8;z+=side*cos(a)*1.8}
      let escape=0
      for(let j=0;j<COUNT;j++){
        if(i===j)continue
        const b=this.rays[j], dx=r.x-b.x,dz=r.z-b.z
        const dist=dx*dx+dz*dz
        if(dist<2.56){
          const push=(2.56-dist)*b.light*1.7/(dist+.22)
          x+=dx*push;z+=dz*push
        }else if(dist<13 && (j/3|0)===s){
          x+=cos(b.angle)*.34;z+=sin(b.angle)*.34
        }
      }
      for(const p of field.pulses){
        const dx=r.x-p.x, dz=r.z-p.z
        const dist=sqrt(dx*dx+dz*dz+.01)
        if(dist>12)continue
        const front=clamp(1-Math.abs(dist-p.speed*p.age)/(p.width+1))
        const kick=front*front*(p.polarity<0?8:2.9)
        x+=kick*dx/dist;z+=kick*dz/dist
        escape=Math.max(escape,front)
      }
      const dx=cos(r.angle),dz=sin(r.angle)
      const u=r.x+dx*1.45, v=r.z+dz*1.45
      const j=cell(r.x,r.z), k=cell(u,v), scar=field.scar
      x+=9*(scar[cell(u-1.5,v)]-scar[cell(u+1.5,v)])-dx*scar[k]*4
      z+=9*(scar[cell(u,v-1.5)]-scar[cell(u,v+1.5)])-dz*scar[k]*4
      x+=clamp(-r.x-19,0,4)*2-clamp(r.x-19,0,4)*2
      z+=clamp(-r.z-19,0,4)*2-clamp(r.z-19,0,4)*2
      // Veer around the hanging prism before reaching its lower splinters.
      const dCore = sqrt(u*u+(v+16)**2+.015)
      if(dCore<4) {
        const deflect = 4*(4-dCore)/dCore
        x+=u*deflect;z+=(v+16)*deflect
      }
      const turn=Math.atan2(dx*z-dz*x,dx*x+dz*z)
      const limit=2.05+escape*2.75
      r.turn=clamp(turn*3.3,-limit,limit)
      r.cruise=1.95+.21*sin(t*1.14+r.phase)+clamp((d-1)*.59,0,2.1)+escape*2.6
      const lift=Math.max(field.solid[j],field.solid[k])
      r.flash=Math.max(r.flash*exp(-dt*1.66),field.energy[j],escape)
      r.altitude=1.36+.24*sin(1.75*t+r.phase)+.18*cos(.8*t+s)+3.36*lift+1.32*r.flash
      const glow=g.active*(.62+.12*sin(t*1.5+r.phase)+.22*lift+.46*r.flash)
      r.light+=(clamp(glow)-r.light)*(1-exp(-dt*(r.flash>.4?8:1.25)))
    }
    for(const r of this.rays){
      r.angle+=r.turn*dt
      r.speed+=(r.cruise-r.speed)*(1-exp(-dt*3.6))
      r.x+=cos(r.angle)*r.speed*dt
      r.z+=sin(r.angle)*r.speed*dt
      r.y+=(r.altitude-r.y)*(1-exp(-dt*(r.altitude>r.y?5.8:2.15)))
    }
  }

  _pack(){
    for(let i=0;i<COUNT;i++){
      const r=this.rays[i]
      this.xyz[i*4]=r.x;this.xyz[i*4+1]=r.y;this.xyz[i*4+2]=r.z;this.xyz[i*4+3]=r.light
      this.xz[i*2]=cos(r.angle);this.xz[i*2+1]=sin(r.angle)
    }
  }
  uniforms(){return this.xyz}
  headings(){return this.xz}
}
