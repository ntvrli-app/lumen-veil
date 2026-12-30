import * as S from './shaders.js'
import {random,grid,basin,shards,ranges,dust} from './geometry.js'

const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)}
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
export function camera(eye,look,fov,aspect) {
  const forward=norm(look.map((v,i)=>v-eye[i])), rightDir=norm(cross(forward,[0,1,0])),upDir=cross(rightDir,forward)
  const zoom=1/Math.tan(fov*Math.PI/360),lens=[zoom/aspect,zoom]
  return {eye,forward,rightDir,upDir,lens}
}
export function screen(cam,pos) {
  const d=pos.map((x,i)=>x-cam.eye[i]),z=dot(d,cam.forward)
  return [.5+.5*dot(cam.rightDir,d)*cam.lens[0]/z,.5-.5*dot(cam.upDir,d)*cam.lens[1]/z,z]
}
export function ground(cam,x,y,level=0){
  const d=cam.forward.map((f,i)=>f+cam.rightDir[i]*(x*2-1)/cam.lens[0]+cam.upDir[i]*(1-y*2)/cam.lens[1])
  const r=(level-cam.eye[1])/Math.min(-.01,d[1])
  return [cam.eye[0]+r*d[0],cam.eye[2]+r*d[2]]
}
export function renderer(canvas,record=false){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:record,depth:false,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL 2 is needed. Enable graphics acceleration or try another browser.')
  const {TEXTURE_2D:T,FRAMEBUFFER:FB,COLOR_BUFFER_BIT:COLOR,DEPTH_BUFFER_BIT:DEPTH}=gl
  let world={},baked=0
  function program(v,f){
    const p=gl.createProgram()
    for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
      const sh=gl.createShader(type)
      gl.shaderSource(sh,S.common+source);gl.compileShader(sh)
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
      gl.attachShader(p,sh);gl.deleteShader(sh)
    }
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    const u=[]
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const a=gl.getActiveUniform(p,i)
      const loc=gl.getUniformLocation(p,a.name),name=a.name.replace('[0]','')
      const setter=({[gl.FLOAT]:'uniform1f',[gl.FLOAT_VEC2]:'uniform2fv',[gl.FLOAT_VEC3]:'uniform3fv',[gl.FLOAT_VEC4]:'uniform4fv',[gl.SAMPLER_2D]:'uniform1i'})[a.type]
      u.push(o=>gl[setter](loc,o[name]))
    }
    return (extra={})=>{gl.useProgram(p);const o={...world,...extra}; for(let fn of u)fn(o)}
  }
  function tex(unit,w,h,data=null,wrap=gl.CLAMP_TO_EDGE){
    const id=gl.createTexture()
    bind(unit,id)
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(T,gl.TEXTURE_WRAP_T,wrap)
    gl.texImage2D(T,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
    return id
  }
  function bind(unit,id){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(T,id)
  }
  let fieldTex=tex(0,128,128),rng=random(66)
  tex(1,256,256,Uint8Array.from({length:256*256*4},()=>rng()*256),gl.REPEAT)
  let tile=tex(2,1,1,null,gl.REPEAT)
  const img=new Image()
  const ready=new Promise(done=>{
    img.onload=()=>{
      bind(2,tile);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
      gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      baked=1;done(true)
    }
    img.onerror=()=>done(false)
    img.src=new URL('../caustics.webp',import.meta.url)
  })
  function mesh(vs,fs,[vertices,indices]){
    const use=program(vs,fs),vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
    }
    if(indices){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW)
    }
    const count=indices?indices.length:vertices.length/6,draw=indices?
      ()=>gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0):()=>gl.drawArrays(gl.POINTS,0,count)
    gl.bindVertexArray(null)
    return extra=>{use(extra);gl.bindVertexArray(vao);draw()}
  }
  const param=(x,y,k)=>[x,y,k,0,0,0]
  const sky=program(S.quad,S.sky), grade=program(S.quad,S.grade),blur=program(S.quad,S.blur)
  const landscape=mesh(S.mountainV,S.mountainF,ranges())
  const water=mesh(S.waterV,S.waterF,basin(record?300:190))
  const crystals=mesh(S.crystalV,S.crystalF,shards())
  const silk=mesh(S.veilV,S.veilF,grid(144,30,param,4))
  const halo=mesh(S.haloV,S.haloF,grid(300,4,param,3))
  const sparkle=mesh(S.dustV,S.dustF,dust(4700))
  const seeds=mesh(S.seedV,S.seedF,grid(1,1,param,4))
  const span=mesh(S.bridgeV,S.bridgeF,grid(60,12,param))
  const bridges=mesh(S.bridgeV,S.bridgeF,grid(96,18,param,3))
  const rays=mesh(S.rayV,S.rayF,grid(30,10,param,52))
  const crown=mesh(S.crownV,S.crownF,grid(64,14,param,14))
  const zeroSchool=new Float32Array(48),zeroCourse=new Float32Array(24)
  let buffers=[],background
  function target(w,h,depth=false){
    w=Math.max(1,w|0);h=Math.max(1,h|0)
    const id=tex(3,w,h),fb=gl.createFramebuffer()
    gl.bindFramebuffer(FB,fb);gl.framebufferTexture2D(FB,gl.COLOR_ATTACHMENT0,T,id,0)
    let rb
    if(depth){
      rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb)
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
      gl.framebufferRenderbuffer(FB,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb)
    }
    return {id,fb,rb,w,h}
  }
  function focus(b){
    gl.bindFramebuffer(FB,b?b.fb:null);gl.viewport(0,0,b?b.w:canvas.width,b?b.h:canvas.height)
  }
  function resize(w,h){
    if(buffers.length&&w===canvas.width&&h===canvas.height)return
    canvas.width=w;canvas.height=h
    for(let b of buffers){
      gl.deleteTexture(b.id);gl.deleteFramebuffer(b.fb);if(b.rb)gl.deleteRenderbuffer(b.rb)
    }
    if(background)gl.deleteTexture(background)
    background=tex(6,w,h)
    buffers=[target(w,h,true),target(w/3,h/3),target(w/3,h/3),target(w/9,h/9),target(w/9,h/9)]
  }
  const quad=()=>gl.drawArrays(gl.TRIANGLES,0,3)
  function soften(a,b,x,y){
    focus(b);bind(3,a.id);blur({axis:[x/b.w,y/b.h]});quad()
  }
  function draw({cam,field,t,cursor=[0,0,0,0],targets,visible=1,ending=0,brightness=1,school=zeroSchool,course=zeroCourse,passage=0,arcs=[],links=[0,0,0]}){
    const [base,h,v,x,y]=buffers
    world={...cam,t,field:0,noiseMap:1,tile:2,res:[base.w,base.h],cursor,targets:targets.flat(),visible,ending,brightness,links,school,course,passage,backdrop:6,baked,pic:3,glow:4,haze:5}
    bind(0,fieldTex)
    gl.texSubImage2D(T,0,0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,field.pack())
    focus(base);gl.depthMask(true);gl.clear(COLOR|DEPTH)
    gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null)
    sky();quad()
    gl.enable(gl.DEPTH_TEST)
    landscape();water()
    // Keep the opaque valley so each crystal can refract its surroundings.
    bind(6,background)
    gl.copyTexSubImage2D(T,0,0,0,0,0,base.w,base.h)
    crystals()
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false)
    silk();if(ending>.01)crown();halo();sparkle()
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);rays()
    gl.blendFunc(gl.ONE,gl.ONE)
    if(visible>0)seeds()
    if(links.some(x=>x>0))bridges()
    for(const arc of arcs)span(arc)
    gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null)
    soften(base,h,1,0);soften(h,v,0,1);soften(v,x,1.6,0);soften(x,y,0,1.6)
    focus(null);bind(3,base.id);bind(4,v.id);bind(5,y.id);grade();quad()
  }
  return {resize,draw,ready,gl}
}
