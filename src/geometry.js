// Every mesh uses a common layout: xyz | local coordinate | local coordinate.
export function random(seed) {
  return () => ((seed = Math.imul(1664525,seed)+1013904223>>>0) / 4294967296)
}
const TAU=2*Math.PI, {cos,sin,pow,abs}=Math
export function grid(nx,ny,fn,layers=1) {
  const v=[], idx=[]
  for (let layer=0;layer<layers;layer++) {
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
      let n=v.length/6
      v.push(...fn(i/nx,j/ny,layer))
      if(i && j) idx.push(n-nx-2,n-nx-1,n, n-nx-2,n,n-1)
    }
  }
  return [v,idx]
}
export function basin(res) {
  return grid(res,res,(a,b)=>{
    // Central 64 m contains the editable field. Stretch only the far skirt.
    const axis=t=> (t-.5)*76+Math.sign(t-.5)*pow(Math.max(0,abs(t-.5)*10-4),3)*93
    return [axis(a),0,axis(b),a,b,0]
  })
}
export function ranges(){
  const rand=random(112)
  return grid(400,18,(u,v,k)=>{
    const a=u*TAU, h=a+k*5
    const ridges=abs(sin(5*h+.65*sin(h*13)))**3*.63+abs(sin(11*h))**5*.25+abs(sin(h*25))**3*.2
    const distance=[32,47,70,102][k]
    const channel=(.1+.9*Math.min(1,abs(sin(a))*2.7))
    const y=(2.4+ridges*distance*.33+sin(71*h)*.76+rand()*1.2)*channel
    const d=distance+(v-.3)*13+sin(h*13)*1.4+sin(h*7)*3+rand()*.7
    const slope=pow(Math.max(0,1-abs(v-.75)*1.34),1.5)
    return [sin(a)*d,y*slope+rand()*.5-.65,-cos(a)*d,k,v,rand()]
  },4)
}
// A shard is an irregular hexagonal bipyramid split at two offset shoulders.
// Separate triangles give the fragment shader sharp facet normals.
export function shards(){
  const r=random(601),v=[],idx=[]
  function gem(cx,cy,cz,w,h,lean,tilt,kind,tint,spin){
    const N=6
    const vert=(j,y,k)=>{
      const a=TAU*(j%N)/N+spin
      return [cx+w*k*cos(a)+y*h*lean,cy+h*y,cz+w*k*sin(a)+y*h*tilt,kind,kind===2?cx:tint,kind===2?cz:y]
    }
    const bot=vert(0,-.5,.015), tip=vert(0,.5,.006)
    let low=[],high=[]
    for(let j=0;j<N;j++) {
      low.push(vert(j,-.24+.18*r(),.7+.3*r()))
      high.push(vert(j,.07+.23*r(),.64+.36*r()))
    }
    let n=v.length/6
    for(let j=0;j<N;j++)v.push(...low[j],...high[j])
    v.push(...bot,...tip)
    for(let j=0;j<12;j+=2){
      const a=n+j,b=n+(j+2)%12
      idx.push(n+12,b,a,a,b,b+1,a,b+1,a+1,a+1,b+1,n+13)
    }
  }
  // Suspended prism, with several broken blade-like satellites.
  gem(0,7,-16,1.34,10.5,.14,.025,1,.19,.32)
  for(let j=0;j<27;j++){
    const a=TAU*r(), rad=1+r()*.95,y=(r()-.5)*4.8
    gem(cos(a)*rad+y*.14,7+y,-16+sin(a)*rad*.64,.12+r()*.43,1+r()*4.3,.14+.1*cos(a),.06*sin(a),1,r(),a)
  }
  for(let j=0;j<164;j++){
    const a=r()*TAU,d=1.9+r()**2*5.8,y=(r()-.5)*10,w=.018+.155*r()**4
    gem(cos(a)*d+.14*y,7+y,-16+sin(a)*d,w,w*(2+6*r()),r()-.42,r()-.5,1,r(),a)
  }
  // Jagged cliffs, split prisms and outcrops frame the open valley.
  for(let j=0;j<780;j++){
    const a=r()*TAU, rad=24+r()*26, s=abs(sin(a))
    const h=(2+21*r()**3)*(s*.87+.13)
    gem(sin(a)*rad,h*.08,-cos(a)*rad,.45+2.4*r(),h*1.6,.46*sin(a+.4),.14,0,r(),a)
  }
  for(let j=0;j<135;j++){
    const x=(j%2?1:-1)*(14+r()*11),z=16-38*r(),w=.12+r()**3*1.5
    gem(x,-.08,z,w,w*(.8+r()*3.8),.25*Math.sign(x),.3*r(),0,r(),r()*6)
  }
  // Field crystals have a fixed root, individual tilt, slenderness and colour.
  for(let j=0;j<1300;j++){
    let x=r()*48-24,z=r()*46-23
    let size=.14+.33*r(), h=.6+2.7*r()**2
    for(let k=0;k<3;k++){
      const a=r()*TAU, c=k? .3+.42*r():1
      gem(x+cos(a)*k*.18,h*c*.41,z+sin(a)*k*.18,size*c,h*c,.45*cos(a),.45*sin(a),2,r(),a)
    }
  }
  return [v,idx]
}
export function dust(count){
  let r=random(741),v=[]
  for(let i=0;i<count;i++) v.push(r(),r(),r(),r(),r(),r())
  return [v,null]
}
