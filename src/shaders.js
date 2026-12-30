// WebGL 2 shader library. The field texture is linear RGBA8.
// All passes share an orthonormal camera frame. Values are in world metres.
export const common=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye, forward, rightDir, upDir;
uniform vec2 res, lens;
uniform vec4 cursor, targets[3]; // x,z,charge,mode or x,z,growth,state
uniform float t, awake, visible, ending, baked;
uniform sampler2D field, noiseMap, tile;
const float PI=3.14159265;
const vec3 core=vec3(0.,7.,-16.);
const vec3 blue=vec3(.15,.68,1.);
const vec3 ice=vec3(.56,.95,1.);
const vec3 violet=vec3(.61,.32,1.);
const vec3 gold=vec3(1.,.68,.26);
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float sat(float x){return clamp(x,0.,1.);}
float sq(float a){return a*a;}
float noise2(vec2 p){return textureLod(noiseMap,(p+.5)/256.,0.).r;}
float fbm(vec2 p){
  mat2 m=mat2(1.7,1.1,-1.1,1.7);
  return noise2(p)*.51+noise2(m*p)*.26+noise2(m*m*p)*.15+noise2(m*m*m*p)*.08;
}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
vec4 state(vec2 x){
  return mix(vec4(.5,0.,0.,0.),textureLod(field,x/64.+.5,0.),1.-smoothstep(29.,32.,max(abs(x.x),abs(x.y))));
}
vec4 project(vec3 p){
  vec3 d=p-eye;float z=dot(forward,d);
  return vec4(vec2(dot(rightDir,d),dot(upDir,d))*lens,z*1.0006-.12,z);
}
float level(vec4 f){return (f.r-.5)*3.3+.98*f.a+.2*f.b;}
vec3 air(vec3 c,vec3 p){
  float d=length(p-eye);
  float fog=1.-exp(-max(0.,d-8.)*(.008+.006*exp(-.35*max(0.,p.y))));
  vec3 mist=mix(vec3(.11,.15,.31),vec3(.27,.46,.62),exp(-abs(p.y)*.16));
  return mix(c,mist,fog);
}
`
export const quad=`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
export const sky=`
in vec2 uv;out vec4 outColor;
void main(){
  vec2 st=(uv*2.-1.)/lens;
  vec3 d=normalize(forward+st.x*rightDir+st.y*upDir);
  vec3 light=normalize(core-eye);
  float a=length(d-light),h=max(d.y,0.);
  vec2 p=d.xy/(abs(d.z)+.72);
  float n=fbm(6.*p+vec2(.012*t,6.));
  float neb=fbm((p+vec2(n*.05,n*.11))*12.+vec2(t*.009,1.));
  float ray=fbm(vec2(d.x*25.+d.y*6.,d.y*1.8+t*.02));
  vec3 c=mix(vec3(.008,.017,.061),vec3(.17,.28,.52),exp(-h*6.));
  c+=vec3(.13,.12,.26)*smoothstep(.38,.85,neb)*n;
  c+=vec3(.085,.19,.24)*exp(-2.7*a)*(.5+ray);
  c+=vec3(.25,.24,.26)*exp(-4.7*a);
  c+=vec3(.055,.1,.15)*sq(ray);
  c+=gold*(.36+.26*ending)*exp(-4.*a);
  // A distant crescent with a suspended dust ring and a scatter halo.
  // The finite centre adds parallax during the crane and opening reflection.
  vec3 pole=normalize(vec3(-112.,65.,-312.)-eye);
  vec3 east=normalize(cross(pole,vec3(0.,1.,0.)));
  vec2 lunar=vec2(dot(east,d),dot(cross(east,pole),d));
  float rho=length(lunar), radius=.178;
  if(dot(pole,d)>.75){
    vec2 q=lunar/radius;
    float z=sqrt(max(.0,1.-dot(q,q)));
    vec3 sphere=vec3(q,z);
    float lit=sat(dot(sphere,normalize(vec3(.95,.46,-.53))));
    float disc=1.-smoothstep(radius-.0008,radius+.0005,rho);
    vec3 stone=mix(vec3(.047,.084,.172),vec3(.56,.8,1.),lit*(.46+.58*neb));
    c=mix(c,stone,disc*.74);
    c+=vec3(.17,.34,.62)*exp(-abs(rho-radius)*130.)*(.18+.82*lit);
    vec2 plane=rot(.27)*lunar;
    float dust=length(plane*vec2(1.,6.));
    float rings=(.13+.35*sq(sin(dust*117.))+.22*sq(sin(dust*319.)));
    rings*=smoothstep(.203,.221,dust)*(1.-smoothstep(.285,.32,dust));
    c+=vec3(.26,.39,.66)*rings*(.8+.2*neb)*(1.-step(0.,plane.y)*disc);
  }
  float curtain=fbm(vec2(d.x*59.+d.z*15.+sin(d.y*3.+t*.05),d.y*1.2+t*.018));
  float skywave=.24+.085*sin(11.*d.x+t*.087)+.04*sin(d.z*9.+t*.23);
  c+=mix(vec3(.06,.31,.48),vec3(.6,.26,.53),ending)*sq(curtain)*exp(-abs(d.y-skywave)*8.);
  vec2 stars=p*650.;
  float s=hash(floor(stars));
  c+=vec3(.82,.9,1.)*smoothstep(.994,1.,s)*(1.-smoothstep(.03,.46,length(fract(stars)-.5)))*(.8+.2*sin(s*9192.+t));
  outColor=vec4(c,1.);
}`
export const geo=`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 info;
out vec3 P,U;
out vec4 F;
`
export const surface=`
in vec3 P,U;in vec4 F;out vec4 outColor;
float line(float dist,float width){return 1.-smoothstep(width,width+max(.0001,fwidth(dist)),abs(dist));}
`
export const waterV=geo+`
void main(){
  P=pos;U=info;vec2 p=P.xz;
  F=state(p);
  float roll=sin(p.x*.77+p.y*.39+t*.69)+.6*sin(p.y*1.52+sin(p.x*.8+t*.44)-t*.5);
  float ridge=sin(.45*p.y+.3*p.x-t*.28);
  P.y=level(F)+.086*roll+.08*ridge;
  P.y+=.18*F.a*sin(2.4*p.y+sin(p.x*2.8));
  P.y+=.32*cursor.z*exp(-.62*length(p-cursor.xy))*sin(6.*length(p-cursor.xy)+t*4.);
  gl_Position=project(P);
}`
export const waterF=surface+`
float lightFold(vec2 p){
  vec2 w=vec2(noise2(p*.54+vec2(.08*t,0.)),noise2(p*.43+vec2(0.,.06*t)));
  vec2 u=(p+w*1.52)/13.;
  if(baked>.5) {
    float x=texture(tile,u+t*.003).r;
    float y=texture(tile,rot(.9)*u*.73-t*.005).r;
    return smoothstep(.13,.67,x)*.82+smoothstep(.21,.64,y)*.45;
  }
  return exp(-11.*abs(sin(u.x*23.+w.x*4.)+cos(u.y*19.+w.y*6.)));
}
void main(){
  vec2 p=P.xz;
  vec3 view=normalize(eye-P);
  vec4 f=state(p);
  float age=f.b,phase=(f.r-.5)*2.;
  vec2 v=vec2(noise2(p*1.35+t*.15),noise2(p*.8-t*.13));
  vec2 w=p+v*.44;
  float n=fbm(w*vec2(.54,1.25)+vec2(0.,.21*t));
  float g=lightFold(w);
  float r=sin(w.y*2.+w.x*.62+3.*n+t*.31);
  float q=w.y*5.8+w.x*1.41+5.*n+2.1*r-t*.8+2.*phase;
  float ripple=smoothstep(.68,.995,sin(q))*.68+.32*smoothstep(.73,.999,sin(q*3.46));
  vec3 norm=normalize(cross(dFdx(P),dFdy(P)));
  norm=normalize(vec3(norm.x+.12*(v.x-.5),abs(norm.y),norm.z+.12*(n-.5)+.09*r));
  vec3 refl=reflect(-view,norm);
  vec3 L=normalize(core-P);
  float shine=pow(max(0.,dot(refl,L)),25.);
  float fresnel=pow(1.-sat(dot(norm,view)),3.);
  float dist=length(P-eye);
  float pool=exp(-.044*abs(p.y+12.)-.14*abs(p.x));
  vec3 c=mix(vec3(.008,.026,.076),vec3(.065,.24,.35),n*n+pool*.31);
  c+=vec3(.09,.19,.32)*(r*.5+.5)*(.18+.45*n);
  c+=vec3(.085,.25,.37)*(g*(.47+.65*n)+ripple*.32)*(.57+.6*fresnel);
  c+=vec3(.12,.21,.35)*fresnel+vec3(.48,.76,.9)*.61*shine*(.47+.61*ripple+n*.22);
  c+=mix(blue,gold,.45+.4*sin(p.y*1.6+n*5.))*pool*(g*.32+.21*ripple);
  vec3 healed=mix(violet,gold,smoothstep(.27,.73,f.a));
  c+=healed*(.14+.51*g+.25*ripple+.18*r)*age;
  c+=ice*line(age-.49,.004)*.24*smoothstep(.03,.6,age);
  c+=mix(violet,ice,smoothstep(-.52,.49,phase))*(f.g*(.4+.4*g)+abs(phase)*.73);
  c+=vec3(.85,.97,1.)*smoothstep(.23,.69,abs(phase))*(.5+.55*ripple);
  for(int i=0;i<3;i++){
    vec4 b=targets[i];
    float d=length(p-b.xy);
    vec3 hue=mix(ice,gold,smoothstep(.0,.55,b.z));
    float m=1.+.08*sin(t*1.6+float(i));
    c+=hue*(.14*exp(-.45*d)+.5*line(d-1.12*m,.018)+.13*line(d-1.3*m,.013)+.2*exp(-abs(d-1.12*m)*8.))*visible;
    c+=hue*(.19+.56*g)*exp(-.5*d)*visible;
  }
  float m=length(p-cursor.xy);
  vec3 tint=cursor.w<0.?violet:ice;
  c+=tint*(.72*line(m-.41-.6*cursor.z,.024)+.24*line(m-.54-.6*cursor.z,.008)+(.12+cursor.z)*exp(-2.*m))*abs(cursor.w);
  c+=tint*cursor.z*exp(-.6*m)*(.4+.42*sin(m*8.+t*7.));
  c+=gold*ending*pool*(.24+.35*ripple);
  c=air(c*.7,P);
  outColor=vec4(c,1.);
}`
export const mountainV=geo+`
void main(){P=pos;U=info;F=vec4(0.);gl_Position=project(P);}`
export const mountainF=surface+`
void main(){
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  float l=sat(dot(n,normalize(core-P)));
  vec3 c=vec3(.013,.027,.065)+vec3(.14,.23,.34)*l*l;
  float band=fbm(P.xy*vec2(.7,.13)+P.z*.24);
  c+=(.055+.15*l)*vec3(.44,.7,1.)*band;
  outColor=vec4(air(c,P),1.);
}`
export const crystalV=geo+`
void main(){
  P=pos;U=info;F=vec4(0.);
  if(info.x==1.){
    vec3 a=P-core;
    a.xz=rot(.24*sin(t*.24)+t*.051)*a.xz;
    a.y+=.16*sin(t*.82+info.y*3.);
    a.xz*=1.+.14*ending;
    P=core+a;
  }else if(info.x>1.5){
    F=state(info.yz);
    U.y=hash(info.yz);U.z=.2*pos.y;
    if(F.a<.035){ gl_Position=vec4(0.,0.,-3.,1.);return;}
    P.xz=mix(info.yz,P.xz,sqrt(F.a));
    P.y=P.y*F.a*F.a+level(F)-.19+.14*sin(P.x*3.)*F.a;
  }
  gl_Position=project(P);
}`
export const crystalF=surface+`
uniform sampler2D backdrop;
void main(){
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  vec3 v=normalize(eye-P);
  vec3 R=reflect(-v,n);
  float grazing=pow(1.-abs(dot(n,v)),3.);
  float s=fbm(P.xy*vec2(3.,.38)+P.z*.72);
  float glint=pow(sat(.5+.5*R.y),7.);
  float seam=smoothstep(.95,.997,sin(P.y*4.+s*17.+R.x*5.));
  vec3 c;
  if(U.x<.5){
    c=vec3(.006,.015,.041)+vec3(.052,.135,.23)*(2.*s*glint+.18*s+.56*grazing);
    c+=blue*.39*pow(sat(dot(R,normalize(core-P))),12.);
    c+=blue*seam*glint*.11;
  }else{
    float hot=U.x>1.5 ? .78+.22*F.a : .12+.74*ending;
    vec3 dye=mix(vec3(.27,.78,1.),vec3(1.,.69,.27),hot);
    float split=sin(R.x*7.+R.z*4.+U.y*6.);
    vec3 sh=mix(vec3(.046,.08,.21),vec3(.08,.49,.62),s*abs(R.x));
    sh=mix(sh,vec3(.52,.25,.67),.36*(.5+.5*split));
    c=sh*(.29+.85*s)+dye*(.34*seam*s+.24*s*abs(split));
    c+=dye*(glint*.9+grazing*.66+pow(abs(R.x),9.)*.62);
    c+=mix(ice,gold,smoothstep(.35,.92,U.y))*(smoothstep(.8,.95,split)*(.35+.55*s));
    c+=dye*pow(abs(U.z)*2.,4.)*.94;
    c+=vec3(.55,.78,1.)*smoothstep(.78,.96,s);
    // Split the transmitted ray by wavelength, modulate absorption by
    // estimated thickness, then add the internal edge and scattered light.
    float facing=abs(dot(n,v));
    float thickness=(.45+.6*s)*(.38+.62*facing);
    vec2 uv=gl_FragCoord.xy/res;
    vec3 transmitted=refract(-v,n,1./1.49)+v;
    vec2 bend=vec2(dot(rightDir,transmitted),dot(upDir,transmitted))*lens;
    bend*=thickness*min(.12,(U.x<1.5?2.9:.85)/max(1.,length(P-eye)));
    vec3 trace=vec3(texture(backdrop,uv+1.09*bend).r,texture(backdrop,uv+bend).g,
                    texture(backdrop,uv+.9*bend).b);
    vec3 filterColor=mix(vec3(.46,.84,1.),vec3(1.,.69,.32),hot);
    vec3 through=trace*exp(-(1.-filterColor)*thickness*2.7);
    float inner=pow(sat(dot(-v,normalize(core-P+vec3(.0,3.,.0)))),4.);
    float glimmer=pow(sat(dot(R,normalize(vec3(.35,.82,-.36)))),45.);
    float layers=abs(sin((P.y*.86+s*.55+P.x*.32+R.z)*26.));
    float cut=smoothstep(.945,.997,layers);
    if(U.x>1.5)c=c*vec3(.84,.58,.39)+gold*(.035+.11*s)+violet*(1.-F.a)*.4;
    float glass=(U.x<1.5?.34:mix(.54,.26,F.a))*(1.-.65*grazing);
    c=mix(c,through*1.4,glass);
    c+=filterColor*(.11*cut*s+.25*inner*thickness+.15*grazing);
    c+=vec3(.96,.95,1.)*glimmer*.65;
  }
  outColor=vec4(air(c,P),1.);
}`

// Each ribbon is a folded surface. Its parameter lines become fine luminous
// fibres, stretched by the same vertex displacement that bends the sheet.
export const veilV=geo+`
void main(){
  U=pos;float k=pos.z,x=(pos.x-.5)*72.,v=pos.y-.5;
  float a=x*.135+t*.24+k*1.86;
  float bend=sin(a+1.6*v)+.36*cos(.32*x-t*.18+k+2.2*v);
  float y=4.8+k*2.1+3.3*bend+v*(5.2+2.6*sin(a*.81));
  float z=-13.-k*3.5+5.*cos(a+.7*v)+v*4.+.32*x;
  if(k==0.){y=2.35+1.5*bend+v*3.8;z=-10.+x*.57+4.5*sin(a+v*1.3);}
  if(k==3.){y=8.2+6.1*bend+v*6.;z=-23.+9.*sin(a+v*1.9);}
  F=state(vec2(x,z));
  P=vec3(x,y+F.g*1.8+F.a*1.2,z);
  gl_Position=project(P);
}`
export const veilF=surface+`
void main(){
  float k=U.z,u=U.x,v=U.y;
  float a=u*14.+t*.42+k*1.6;
  float f=fbm(vec2(6.*u+t*.025,v*4.+k));
  float p=v+.018*sin(a+v*6.)+.024*f;
  float fil=sin(1030.*p+3.*sin(a*2.+v*13.));
  float aa=1.-smoothstep(1.,4.,1030.*fwidth(p));
  float silk=mix(.22,pow(.5+.5*fil,5.),aa);
  float crest=.5+.5*sin(p*105.+2.*cos(a+v*8.));
  float edge=exp(-abs(p-.22)*40.)+exp(-abs(p-.81)*86.);
  float gate=smoothstep(.0,.31,v)*(1.-smoothstep(.66,1.,v));
  float amp=(.12+.17*crest+.58*silk+.93*edge)*gate*(.23+f);
  float thin=line(p-.22,.0006)+.73*line(p-.81,.0003);
  vec3 c=mix(vec3(.19,.4,1.),vec3(.28,1.,.98),.5+.5*sin(a*.7+v*4.5));
  c=mix(c,vec3(.75,.4,1.),.48*smoothstep(.31,.9,f)*step(1.,k));
  c=mix(c,gold,.28*ending+.38*F.a);
  float fade=(.54+.46*sq(sin(4.*u+k+t*.17)))*smoothstep(.0,.13,u)*(1.-smoothstep(.84,1.,u));
  outColor=vec4((c*amp+ice*thin*.49)*fade*(.65+.5*F.g+.18*ending),1.);
}`

// Concentric orbits, suspended in space with the central prism.
export const haloV=geo+`
void main(){
  U=pos;float k=pos.z;
  float a=pos.x*6.2831853, w=(pos.y-.5)*1.9;
  float R=6.34+w;
  vec3 q=vec3(cos(a)*R,sin(a)*R,0.);
  if(k>0.) {
    q*=k==1.?1.09:1.39;
    q.yz=rot(1.27+.16*k+.15*sin(t*.25))*q.yz;
    q.xy=rot(.34*sin(t*.24+k)+.25*k)*q.xy;
  }else q.xz=rot(.18*sin(t*.16))*q.xz;
  P=core+q; F=vec4(0.);
  gl_Position=project(P);
}`
export const haloF=surface+`
void main(){
  float a=U.x*PI*2.,x=U.y-.5;
  float gl=exp(-abs(x)*13.);
  float m=.45+.55*sq(sin(a*2.+t*.27));
  float b=1.2*line(x,.008)+.34*line(x-.065,.001)+.56*line(x+.04,.001);
  if(U.z==0.){
    b+=.6*line(x-.224,.001)*smoothstep(-.4,.5,sin(a*5.+t*.3));
    b+=line(x-.137,.028)*smoothstep(.93,1.,cos(a*120.+t*.17))*.84;
    b+=line(x+.28,.13)*smoothstep(.999,.99997,cos(a*8.));
  }else m*=.63;
  vec3 tint=mix(gold,vec3(.94,.98,1.),.18+.16*sin(a*3.+t*.48));
  outColor=vec4((b+.42*gl)*m*tint*vec3(1.,.77,.52),1.);
}`

export const dustV=geo+`
void main(){
  U=info;
  vec3 q=pos*vec3(58.,18.,54.)-vec3(29.,0.,28.);
  q.y=mod(q.y+t*(.09+.09*info.x),18.);
  q.xz+=.58*vec2(sin(t*.36+q.y),cos(t*.41+q.x));
  if(info.x<.34)q.y=q.y*.14+.1;
  if(info.x>.82){
    float a=pos.z*2.*PI+.25*t;
    q=core+vec3(sin(a)*6.34,cos(a)*6.34,(pos.y-.5)*.64);
    q.xz=rot(.18*sin(t*.16))*q.xz;
    q.xz+=.32*(pos.xy-.5);
  }
  if(info.x>.93){
    vec4 b=targets[int(mod(float(gl_VertexID),3.))];
    float a=pos.z*6.28+.87*t;
    float r=pos.x*(1.1+b.z*1.2);
    q=vec3(b.x+cos(a)*r,mod(pos.y*4.+.62*t,4.)*(.61+b.z),b.y+sin(a)*r);
  }
  if(info.y>.94 && cursor.z>0.){
    float a=pos.z*6.28+3.*t;
    float r=fract(pos.y-t*.58)*2.3*cursor.z;
    q=vec3(cursor.x+cos(a)*r,.33+cursor.z*(1.+pos.x)*.5,cursor.y+sin(a)*r);
  }
  F=state(q.xz);
  P=q;
  gl_Position=project(q);
  float zoom=res.y/max(2.,gl_Position.w);
  gl_PointSize=clamp((.023+.19*pow(info.z,7.))*zoom,1.6,42.);
  if(info.x>.93)gl_PointSize*=visible;
}`
export const dustF=surface+`
void main(){
  vec2 p=gl_PointCoord-.5;
  float d=length(p);
  float lum=exp(-d*8.)+1.-smoothstep(.025,.113,d);
  float tw=.37+.63*sq(sin(U.y*320.+t*(1.+U.z)));
  vec3 c=mix(ice,gold,smoothstep(.38,.66,U.x)+.09*F.a);
  outColor=vec4(c*lum*tw*(.57+.74*U.z+.6*F.g)*smoothstep(.55,2.,length(P-eye)),1.);
}`

// Billboards are depth tested at the root of each seed, with a crystalline
// nucleus, aperture, vertical diffraction and soft radiance.
export const seedV=geo+`
void main(){
  U=pos;int id=int(pos.z);
  vec4 b=id<3?targets[id]:cursor;
  F=b;float s=id<3?1.:.47+.32*b.z;
  vec2 p=b.xy;
  float l=level(state(p));
  vec3 center=vec3(p.x,1.15+.14*sin(t*1.6+pos.z)+l+b.z*1.38,p.y);
  if(id==3)center.y=.22+l+b.z*1.;
  P=center+s*((pos.x-.5)*rightDir+(pos.y-.5)*upDir)*7.;
  gl_Position=project(P);
}`
export const seedF=surface+`
void main(){
  vec2 p=(U.xy-.5)*7.;float d=length(p);
  float h=F.z;
  vec3 hue=mix(ice,gold,smoothstep(.1,.55,h));
  if(U.z==3.&&F.w<0.)hue=violet;
  float dim=U.z==3.?abs(F.w)*(.24+.76*h):visible;
  float north=atan(p.x,p.y);
  float di=abs(p.x)+abs(p.y)*.53;
  float body=(1.-smoothstep(.105,.124,di))+.61*line(di-.187,.009);
  float ray=exp(-abs(p.x)*44.-abs(p.y)*1.56);
  float glow=exp(-d*5.)+.23*exp(-d*1.56);
  float ring=line(d-.48,.012)*(.13+.8*step(abs(north),PI*F.w));
  if(U.z==3.)ring=line(d-.54,.021)*step(abs(north),PI*h);
  if(U.z==3.&&cursor.w<0.)hue=vec3(.9,.32,1.);
  float shine=ray*.73+body+glow+.73*ring;
  outColor=vec4((hue*shine+vec3(.49)*body)*dim,1.);
}`
export const blur=`
in vec2 uv;out vec4 outColor;
uniform sampler2D pic;
uniform vec2 axis;
void main(){
  vec3 s=texture(pic,uv).rgb*.227;
  s+=(texture(pic,uv+axis*1.385).rgb+texture(pic,uv-axis*1.385).rgb)*.316;
  s+=(texture(pic,uv+axis*3.23).rgb+texture(pic,uv-axis*3.23).rgb)*.0705;
  outColor=vec4(s,1.);
}`
export const grade=`
in vec2 uv;out vec4 outColor;
uniform sampler2D pic,glow,haze;
uniform float brightness;
void main(){
  vec2 q=uv-.5;
  vec2 delta=q*dot(q,q)*.003;
  vec3 c=texture(pic,uv).rgb;
  c.r=texture(pic,uv+delta).r;
  c.b=texture(pic,uv-delta).b;
  vec3 b=texture(glow,uv).rgb;
  vec3 a=texture(haze,uv).rgb;
  c+=.41*b*b+.42*a*a+.085*a;
  c=c*(1.054-.9*dot(q,q));
  c=max(vec3(0.),(c-.05)*1.085);
  c=1.-exp(-1.23*c*(.67+.71*c));
  c=mix(c,vec3(dot(c,vec3(.21,.72,.07))),-.08);
  c+=(hash(gl_FragCoord.xy+fract(t)*100.)-.5)*.025;
  outColor=vec4(c*brightness,1.);
}`

export const bridgeV=geo+`
uniform vec3 links;
void main(){
  U=pos;int i=int(pos.z);
  vec4 a=targets[i],b=targets[(i+1)%3];
  float u=pos.x,v=pos.y-.5,w=sin(u*PI);
  vec2 p=mix(a.xy,b.xy,u);
  vec2 tangent=normalize(b.xy-a.xy);
  float f=t*.58+pos.z*2.+u*5.;
  p+=vec2(-tangent.y,tangent.x)*w*(v*2.4+.8*sin(f+v*2.6));
  float h=1.1+mix(a.z,b.z,u)*2.6+w*(1.9+1.5*sin(f)+v*2.8+.55*cos(v*5.+f));
  P=vec3(p.x,h,p.y);F=vec4(links[i],0.,0.,0.);
  gl_Position=project(P);
}`
export const bridgeF=surface+`
void main(){
  float u=U.x,v=U.y;
  float gate=1.-smoothstep(F.x-.12,F.x+.01,2.*abs(u-.5));
  float k=v+.02*sin(u*13.+v*6.+t);
  float threads=pow(.5+.5*sin(k*223.+3.*sin(v*6.+u*9.+t)),6.);
  float edge=.72*line(k-.12,.006)+.83*line(k-.88,.004);
  float light=.4+.6*sq(sin(4.*u+t+v*2.));
  vec3 hue=mix(violet,gold,smoothstep(.1,.75,v+.18*sin(t)));
  outColor=vec4(gate*light*(hue*(.21+.53*threads)+edge*ice)*smoothstep(.0,.08,F.x),1.);
}`

// A flexible arabesque of wings and three wake filaments per ray. A phase
// delay down the fin lets the tip follow the root instead of rotating a plane.
export const rayV=geo+`
uniform vec4 school[12];
uniform vec2 course[12];
uniform float passage;
void main(){
  int i=int(pos.z)/4;
  float part=mod(pos.z,4.);
  bool giant=i==12;
  vec4 origin=school[min(i,11)];
  vec2 heading=course[min(i,11)];
  float phase=t*3.26+float(i)*2.4;
  float scale=i%3==0 ? 1.16 : .85;
  if(giant){
    float k=sat(passage);
    origin=vec4(3.*sin(k*4.)-1.35,4.1+3.4*k+3.2*k*k,-16.+22.*k,
      smoothstep(.02,.24,k)*(1.-smoothstep(.77,.99,k)));
    heading=normalize(vec2(.65*cos(k*4.),1.));
    scale=mix(2.4,10.2,smoothstep(.0,.47,k));
    phase=1.3+12.*k;
  }
  U=vec3(pos.xy,part);
  F=vec4(origin.w,float(i),giant?1.:0.,0.);
  if(origin.w<.008){gl_Position=vec4(0.,0.,-3.,1.);P=vec3(0.);return;}
  float u=pos.x*2.-1., v=pos.y, a=abs(u);
  float fold=phase-1.85*a-v*1.4;
  float sweep=sin(fold);
  float width=.79*u*(1.-.19*sq(sweep)*a);
  float nose=.4-.7*pow(a,1.65)+.056*exp(-sq((a-.17)*13.));
  float chord=.69*(1.-a)+.16*exp(-sq(a*4.));
  float longitudinal=nose-v*chord;
  float rise=.08*sin(PI*v)*(1.-a)+.41*pow(a,1.62)*sweep+.053*sin(phase*.71)*u;
  if(part>.5){
    float side=part-2.;
    float tail=phase-4.*v;
    width=.095*side+u*(.012+.006*F.z)*(1.-v)+(.08*side+.086*sin(tail))*v;
    longitudinal=-.24-v*(1.37-.31*abs(side));
    rise=.048*sin(phase-1.4)+.12*sin(tail-1.)*v-.08*v;
  }
  vec2 sideDir=vec2(heading.y,-heading.x);
  P=origin.xyz;
  P.xz+=(sideDir*width+heading*longitudinal)*scale;
  P.y+=(rise+F.z*.49*longitudinal)*scale;
  F.x*=smoothstep(.65,2.9,length(P-eye));
  gl_Position=project(P);
}`
export const rayF=surface+`
void main(){
  float x=abs(2.*U.x-1.),v=U.y;
  vec3 color=mix(vec3(.18,.73,.98),vec3(.86,.65,1.),.5+.5*cos(F.y*1.7));
  color=mix(color,vec3(1.,.76,.43),.66*F.z+.15*ending);
  float edge=.9*line(v-.065,.018)+.48*line(v-.91,.009);
  float vein=(x+.097*v+.043*sin(7.*v+x*5.))*18.;
  float detail=pow(.5+.5*sin(6.283*vein),9.)*(1.-smoothstep(.3,1.6,fwidth(vein)));
  float back=exp(-x*11.);
  float ridges=.45+.55*sq(sin(x*9.-v*2.+t*.9));
  float lum=.16+.26*ridges+.46*detail+.42*back;
  vec3 c=color*lum+vec3(.68,.94,1.)*(.21*back+edge+.07);
  if(U.z>.5)c=color*(1.-v)*(.44+.55*(1.-x));
  // The great ray eclipses the prism. Keep its translucent skin darker
  // than the light behind it, with two distinct layers of nacre.
  float body=F.z*(1.-step(.5,U.z));
  vec3 skin=mix(vec3(.02,.06,.16),vec3(.11,.47,.75),ridges*.65);
  skin+=mix(vec3(.28,.85,1.),gold,back)*(.49*detail+.43*back+1.36*edge);
  outColor=vec4(mix(c,skin,body)*F.x,F.x*(.22+.66*body));
}`

// The terminal veil unfurls into a luminous corolla around the prism.
export const crownV=geo+`
void main(){
  float u=pos.x, v=pos.y*2.-1., i=pos.z;
  float a=2.*PI*i/14.+t*.055;
  float w=sin(PI*u);
  float r=2.7+(5.7+2.7*mod(i,2.)+sin(2.*a+t*.37))*u;
  float phi=a+.25*u+.12*v*w;
  P=core+vec3(cos(phi)*r,sin(phi)*r,3.1*w*cos(i*4.+t*.28)+v*w+.9*u);
  U=pos;F=vec4(0.);
  gl_Position=project(P);
}`
export const crownF=surface+`
void main(){
  float u=U.x,v=2.*U.y-1.;
  float thread=pow(.5+.5*sin(v*81.+sin(8.*u+t*.48)*2.),6.);
  float luminous=.24+.76*sq(sin(7.*u-t*.75+U.z));
  float energy=(.16+.29*thread+.58*line(abs(v)-.94,.01)+.47*line(v,.02))*luminous;
  vec3 c=mix(ice,mix(vec3(.64,.45,.95),gold,.5+.5*sin(U.z*2.4)),u);
  outColor=vec4(c*energy*smoothstep(.0,.3,u)*ending*.66,1.);
}`
export const copy=`
in vec2 uv;out vec4 outColor;
uniform sampler2D pic;
void main(){outColor=texture(pic,uv);}
`
