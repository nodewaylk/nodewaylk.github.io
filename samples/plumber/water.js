// A tiled room with water, big letters, a duck and a tap, drawn by one shader.
// The waves are a real (small) wave simulation: the pointer, the tap, the duck
// and falling letters all push the same water.
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NX = 208, NZ = 40, ZF = 1.2, ZB = -1.4, CW = 320, CH = 288, MAX = 6, ZT = 0.42;

const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform float uTime, uLevel, uXW, uFov, uAspect, uTapX, uWheel, uFlow, uShift;
uniform vec3 uCam, uLook, uDuck, uFrame; uniform vec4 uDuckRot; uniform float uDuckS;
uniform sampler2D uWave, uWord; uniform int uN; uniform vec4 uL[${MAX}]; uniform vec4 uCell; uniform vec3 uInk;
const float ZF=${ZF.toFixed(2)}, ZB=${ZB.toFixed(2)}, ZT=${ZT.toFixed(2)}, ZW=-.25, HD=.24, RD=.045;
const vec3 L=normalize(vec3(-.38,.62,.86));
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }

// ---- letters: a distance picture for each letter, pulled out to a solid ----
int cellOf(float x){ int k=0; for(int i=1;i<${MAX};i++){ if(i>=uN) break; if(x>uL[i].z) k=i; } return k; }
float flat2(vec2 p, int i){
  vec2 q=vec2(p.x-uL[i].x, p.y-uL[i].y), c=clamp(q,vec2(-uCell.x*.5,0.)+uCell.z,vec2(uCell.x*.5,uCell.y)-uCell.z);
  float d=textureLod(uWord, vec2((c.x/uCell.x+.5+float(i))/float(${MAX}), c.y/uCell.y), 0.).r;
  return d+length(q-c);
}
float word(vec3 p){
  int i=cellOf(p.x); float d=flat2(p.xy,i)+RD;
  vec2 w=vec2(d,abs(p.z-ZW)-HD+RD);
  d=min(max(w.x,w.y),0.)+length(max(w,0.))-RD;
  float l=i>0?p.x-uL[i].z:9., r=i<uN-1?uL[i+1].z-p.x:9.;
  return min(d, max(min(l,r),.02)+.02);
}
// ---- duck ----
float ell(vec3 p, vec3 r){ float k=length(p/r); return k*(k-1.)/length(p/(r*r)); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec3 duckSpace(vec3 p){
  p-=uDuck; float c=uDuckRot.x,s=uDuckRot.y; p.xz=mat2(c,s,-s,c)*p.xz;
  p.xy=mat2(cos(uDuckRot.z),sin(uDuckRot.z),-sin(uDuckRot.z),cos(uDuckRot.z))*p.xy;
  p.yz=mat2(cos(uDuckRot.w),sin(uDuckRot.w),-sin(uDuckRot.w),cos(uDuckRot.w))*p.yz; return p/uDuckS;
}
vec2 duck(vec3 p){
  p.z=abs(p.z);
  float b=ell(p-vec3(-.02,.02,0.),vec3(.46,.27,.33));
  vec3 t=p-vec3(-.44,.17,0.); t.xy=mat2(.8,.6,-.6,.8)*t.xy; b=smin(b,ell(t,vec3(.2,.09,.15)),.2);
  b=smin(b,ell(p-vec3(-.06,.1,.27),vec3(.25,.13,.08)),.07);
  float h=length(p-vec3(.24,.45,0.))-.215; b=smin(b,h,.13);
  float k=ell(p-vec3(.47,.41,0.),vec3(.13,.045,.11)); k=smin(k,ell(p-vec3(.45,.37,0.),vec3(.1,.03,.08)),.03);
  float e=length(p-vec3(.375,.51,.135))-.036;
  float m=b<k?4.:5.; float d=min(b,k); if(e<d){ d=e; m=6.; }
  return vec2(d*uDuckS*.9,m);
}
// ---- tap ----
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,c=b-a; return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.))-r; }
vec2 tap(vec3 p){
  p-=vec3(uTapX,2.36+uShift,ZT); float R=.17;
  float pipe=max(length(p.yz)-.082,R-p.x);
  vec2 e=p.xy-vec2(R,-R); float bend=max(length(vec2(length(e)-R,p.z))-.082,max(e.x,-e.y));
  float down=max(length(p.xz)-.082,max(p.y+R,-p.y-.36));
  float ring=max(length(p.xz)-.112,abs(p.y+.35)-.035)-.008; ring=min(ring,max(length(p.yz)-.112,abs(p.x-.27)-.03)-.008); ring=min(ring,max(length(p.yz)-.112,abs(p.x-.83)-.03)-.008);
  float d=min(min(pipe,bend),min(down,ring)); float m=7.;
  vec3 w=p-vec3(.55,0.,0.); float body=length(w)-.135; if(body<d) d=body;
  float stem=max(length(w.xy)-.03,abs(w.z-.17)-.17); if(stem<d) d=stem;
  w.z-=.33; float c=cos(uWheel),s=sin(uWheel); w.xy=mat2(c,s,-s,c)*w.xy;
  float t=length(vec2(length(w.xy)-.2,w.z))-.034; float a=atan(w.y,w.x), st=6.28318/5.; a=mod(a+st*.5,st)-st*.5; vec2 u=length(w.xy)*vec2(cos(a),sin(a));
  t=min(t,length(vec2(max(abs(u.x-.1)-.09,0.),length(vec2(u.y,w.z))))-.021); t=min(t,length(w)-.055);
  if(t<d){ d=t; m=8.; } return vec2(d,m);
}
// ---- what does this ray meet? ----
bool slab(vec3 ro,vec3 rd,vec3 a,vec3 b,out float t0,out float t1){ vec3 i=1./rd,x=(a-ro)*i,y=(b-ro)*i,mn=min(x,y),mx=max(x,y); t0=max(max(mn.x,mn.y),max(mn.z,0.)); t1=min(min(mx.x,mx.y),mx.z); return t1>t0; }
float trace(vec3 ro, vec3 rd, float far, out float id){
  float t=far; id=0.;
  if(rd.z<0.){ float w=(ZB-ro.z)/rd.z; if(w>0.&&w<t){ t=w; id=2.; } }
  if(rd.y<0.){ float f=-ro.y/rd.y; if(f>0.&&f<t){ t=f; id=1.; } }
  float a,b;
  vec4 A=uL[0],Z=uL[uN-1]; float top=0.,low=9.; for(int i=0;i<${MAX};i++){ if(i>=uN) break; top=max(top,uL[i].y+uCell.w); low=min(low,uL[i].y); }
  if(slab(ro,rd,vec3(A.x-A.w-.05,low+.0,ZW-HD),vec3(Z.x+Z.w+.05,top+.02,ZW+HD),a,b)&&a<t){
    float s=a; b=min(b,t);
    for(int i=0;i<44;i++){ float d=word(ro+rd*s); if(d<.0012+.0004*float(i)){ t=s; id=3.; break; } s+=d; if(s>b) break; }
  }
  vec3 q=ro-uDuck-vec3(0.,.16*uDuckS,0.); float B=dot(q,rd), D=B*B-dot(q,q)+.62*.62*uDuckS*uDuckS;
  if(D>0.){ D=sqrt(D); float s=max(-B-D,0.),e=min(-B+D,t); 
    for(int i=0;i<34;i++){ if(s>e) break; vec2 d=duck(duckSpace(ro+rd*s)); if(d.x<.0012+.0003*float(i)){ t=s; id=d.y; break; } s+=d.x; } }
  if(slab(ro,rd,vec3(uTapX-.16,1.92+uShift,ZT-.18),vec3(uTapX+30.,2.62+uShift,ZT+.42),a,b)&&a<t){
    float s=a; b=min(b,t); for(int i=0;i<36;i++){ vec2 d=tap(ro+rd*s); if(d.x<.0012+.0003*float(i)){ t=s; id=d.y; break; } s+=d.x; if(s>b) break; }
  }
  return t;
}
vec3 normalOf(vec3 p,float id){
  float h=id<3.5?.007:.0025; vec3 n=vec3(0.);
  for(int i=0;i<4;i++){
    vec3 e=i==0?vec3(1.,-1.,-1.):i==1?vec3(-1.,-1.,1.):i==2?vec3(-1.,1.,-1.):vec3(1.), q=p+e*h;
    n+=e*(id<3.5?word(q):id<6.5?duck(duckSpace(q)).x:tap(q).x);
  }
  return normalize(n);
}
vec3 env(vec3 d){
  vec3 c=mix(vec3(.62,.70,.72),vec3(.98,1.,1.),smoothstep(-.5,.8,d.y));
  vec2 w=vec2(d.x+.42,d.y-.52)/max(d.z+.6,.2); float k=smoothstep(.42,.38,abs(w.x))*smoothstep(.34,.30,abs(w.y));
  k*=smoothstep(.012,.03,abs(w.x))*smoothstep(.012,.03,abs(w.y)); return c+k*1.7*step(-.4,d.z);
}
float wave(vec2 xz){ return textureLod(uWave, vec2(xz.x/uXW*.5+.5,(xz.y-ZB)/(ZF-ZB)), 0.).r; }
vec2 slope(vec2 xz){
  vec2 s=textureLod(uWave, vec2(xz.x/uXW*.5+.5,(xz.y-ZB)/(ZF-ZB)), 0.).gb; float t=uTime;
  s+=.010*vec2(cos(xz.x*9.+t*1.7+xz.y*4.),cos(xz.y*11.-t*1.3+xz.x*3.))+.007*vec2(cos(xz.x*17.-t*2.3+xz.y*9.),cos(xz.y*19.+t*2.1-xz.x*7.)); return s;
}
// light dancing on whatever is under water
float caustic(vec2 p){
  vec3 q=vec3(p*.62+vec2(uTime*.018,0.),uTime*.075); float d=1.;
  mat3 m=mat3(-.72,-.36,.60,.66,-.62,.42,.22,.70,.68);
  for(int i=0;i<3;i++){ q=m*q*(1.75-float(i)*.12)+vec3(.37,.11,.53); d=min(d,length(.5-fract(q))); }
  return pow(d*1.55,6.)*1.9;
}
vec3 shade(vec3 p, vec3 rd, float id){
  vec3 n,al; float gloss=.5,ao=1.,depth=uLevel+wave(p.xz)-p.y; bool wet=depth>0.;
  if(id<.5) return env(rd);
  if(id>2.5) n=normalOf(p,id);
  if(id<2.5){
    vec2 u=id<1.5?p.xz:p.xy; n=id<1.5?vec3(0.,1.,0.):vec3(0.,0.,1.);
    float S=.34; vec2 g=u/S+vec2(.5,id<1.5?.35:0.), c=floor(g), f=fract(g)-.5; vec2 r=vec2(hash(c),hash(c+7.3))-.5; vec2 k=abs(f);
    float e=max(k.x,k.y), line=smoothstep(.476,.488,e); vec2 bend=sign(f)*smoothstep(.40,.48,k)*.5+r*.07;
    al=mix(vec3(1.,1.005,.995)*(1.+r.x*.03),vec3(.80,.84,.845),line);
    if(id<1.5) n=normalize(n+vec3(bend.x,0.,bend.y)*(1.-line)); else n=normalize(n+vec3(bend,0.)*(1.-line));
    gloss=mix(.55,.05,line);
    float room=id<1.5?p.z-ZB:p.y; ao*=1.-.3*exp(-room*5.);
    if(id<1.5){ int i=cellOf(p.x); float d=length(vec2(max(flat2(vec2(p.x,uL[i].y+.06),i),0.),max(abs(p.z-ZW)-HD,0.))); ao*=1.-.55*exp(-d*7.)*smoothstep(.5,.0,uL[i].y); }
  } else if(id<3.5){ al=uInk; gloss=.75; ao*=.55+.45*smoothstep(-.1,.7,p.y); }
  else if(id<4.5){ al=vec3(1.,.77,.05); gloss=.7; }
  else if(id<5.5){ al=vec3(1.,.36,.05); gloss=.6; }
  else if(id<6.5){ al=vec3(.03); gloss=1.; }
  else if(id<7.5){ al=vec3(.93,.53,.33); gloss=1.6; }
  else { al=uInk; gloss=.8; }
  // sun, with soft shadows of the letters and the duck
  float sh=1.;
  if(id<2.5||(id>3.5&&id<6.5)){ float s=(ZW-p.z)/L.z; if(s>0.){ vec3 q=p+L*s; int i=cellOf(q.x); float d=flat2(q.xy,i); sh*=mix(.42,1.,smoothstep(-.12,.05+.16*min(s,1.5),d)); } }
  if(id<3.5){ vec3 q=uDuck+vec3(0.,.15,0.)*uDuckS-p; float s=dot(q,L); if(s>0.) sh*=mix(.5,1.,smoothstep(.2,.62,length(q-L*s)/uDuckS)); }
  float df=max(dot(n,L),0.);
  vec3 sun=vec3(1.,.97,.92), sky=mix(vec3(.80,.84,.86),vec3(.93,.97,1.),n.y*.5+.5);
  vec3 c;
  if(wet){ float k=caustic(p.xz*vec2(1.)+p.y*vec2(.35,.6)); sun*=.82+k*1.5*exp(-depth*.35); gloss*=.35; }
  c=al*(sky*.62*ao+sun*df*sh*.62);
  float fr=.04+.96*pow(clamp(1.-dot(n,-rd),0.,1.),5.); if(id>6.5&&id<7.5){ c*=.45; c+=al*env(reflect(rd,n))*.62*ao; fr*=.5; }
  c+=env(reflect(rd,n))*fr*gloss*mix(.6,1.,sh);
  return c;
}
const vec3 AB=vec3(.62,.10,.06), SC=vec3(.16,.80,.90);
vec3 clear(float d){ return exp(-AB*d*.62); }
vec3 murk(float d){ return SC*(1.-exp(-d*.17))*.60; }
void main(){
  vec2 s=vec2((v.x*2.-1.-uFrame.x)*uFrame.z*uAspect,v.y*2.*uFrame.z-1.-uFrame.y)*uFov;
  vec3 f=normalize(uLook-uCam), r=normalize(cross(f,vec3(0.,1.,0.))), u=cross(r,f), rd=normalize(f+r*s.x+u*s.y), ro=uCam, c;
  float tf=(ZF-ro.z)/rd.z; vec3 q=ro+rd*tf; float lv=uLevel+wave(vec2(q.x,ZF)), px=2.2*uFov*uFrame.z/uRes.y*tf;
  // running water: a clear rope of water bends what is behind it
  vec3 sp=vec3(uTapX,2.0+uShift,ZT); float glint=0.;
  if(uFlow>.01&&q.y>lv){ float t=(sp.z-ro.z)/rd.z; vec3 p=ro+rd*t; float ls=uLevel+wave(p.xz); if(p.y<sp.y&&p.y>ls-.02){ float k=(sp.y-p.y); float w=(.062/(1.+k*.38))*uFlow*(1.+.09*sin(p.y*7.+uTime*13.)+.05*sin(p.y*17.+uTime*24.)); float x=(p.x-sp.x)/w; if(abs(x)<1.){ rd=normalize(rd+vec3(-x*abs(x)*.55,.012*sin(p.y*13.+uTime*20.),0.)); glint=smoothstep(.10,.0,abs(x+.45))*.75+smoothstep(.75,1.,abs(x))*-.28; } } }
  if(q.y<.0){ o=vec4(.62,.90,.93,1.); return; }
  // Follow the light: straight on, and where it meets the water also into it and
  // off it. One loop does all three, so the long code is there only once.
  bool wet=q.y<lv, more=false; vec3 at=ro, w=vec3(1.), at2=vec3(0.), rd2=vec3(0.), w2=vec3(0.); c=vec3(0.);
  if(wet){ c+=.035*env(reflect(rd,vec3(0.,0.,1.))); at=q; rd=refract(rd,vec3(0.,0.,1.),1./1.33); }
  for(int k=0;k<3;k++){
    float id,t=trace(at,rd,30.,id);
    if(k==0&&(wet?rd.y>0.:rd.y<0.)){
      float s=(uLevel-at.y)/rd.y; vec3 p=at+rd*s;
      if(!wet) for(int i=0;i<3;i++){ s=(uLevel+wave(p.xz)-at.y)/rd.y; p=at+rd*s; }
      if(s>0.&&s<t&&(wet||(p.z<ZF+.02&&p.z>ZB))){
        vec2 g=slope(p.xz); vec3 n=wet?normalize(vec3(g.x,-1.,g.y)):normalize(vec3(-g.x,1.,-g.y)), rl=reflect(rd,n), rf=refract(rd,n,wet?1.33:1./1.33);
        float ci=max(dot(-rd,n),0.), F=.02+.98*pow(clamp(1.-ci,0.,1.),5.);
        if(wet){
          F=dot(rf,rf)>.1?clamp(mix(F,1.,smoothstep(.75,.66,ci)),0.,1.):1.;
          c+=w*murk(s); w*=clear(s); c+=w*env(rf)*1.05*(1.-F); w*=F; rl.y=min(rl.y,-.01); at=p+rl*.004; at.z=max(at.z,ZB+.001); rd=rl;
        } else {
          F=clamp(F*.9,0.,.85); p.z=clamp(p.z,ZB+.015,ZF-.01); rl.y=max(rl.y,.01);
          more=true; at2=p+rl*.004; rd2=rl; w2=w*F; w*=1.-F; at=p+rf*.004; rd=rf; wet=true;
        }
        continue;
      }
    }
    vec3 h=shade(at+rd*t,rd,id);
    if(wet){ float d=id>2.5&&id<6.5?t*.38:t; c+=w*(h*clear(d)+murk(d)); } else c+=w*h;
    if(!more) break;
    more=false; at=at2; rd=rd2; w=w2; wet=false;
  }
  c+=glint;
  // the edge of the water against the glass
  float d=(q.y-lv)/px; c=mix(c,vec3(.93,1.,1.),smoothstep(2.2,.4,abs(d-.9))*.75); c*=1.-.22*smoothstep(7.,0.,abs(d+5.));
  c=c/(1.+max(c-.8,0.)*.55); o=vec4(pow(clamp(c,0.,1.),vec3(1./1.06)),1.);
}`;

// second pass: smooth the edges and lift the picture to screen size
const FX = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uPic; uniform vec2 uPx;
float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){
  vec3 m=texture(uPic,v).rgb; float nw=lu(texture(uPic,v+uPx*vec2(-.75,.75)).rgb),ne=lu(texture(uPic,v+uPx*.75).rgb),sw=lu(texture(uPic,v-uPx*.75).rgb),se=lu(texture(uPic,v+uPx*vec2(.75,-.75)).rgb),c=lu(m);
  float lo=min(c,min(min(nw,ne),min(sw,se))),hi=max(c,max(max(nw,ne),max(sw,se)));
  if(hi-lo<.035){ o=vec4(m,1.); return; }
  vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float k=1./(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03,.008)); d=clamp(d*k,-6.,6.)*uPx;
  vec3 A=.5*(texture(uPic,v+d*(1./3.-.5)).rgb+texture(uPic,v+d*(2./3.-.5)).rgb),B=A*.5+.25*(texture(uPic,v-d*.5).rgb+texture(uPic,v+d*.5).rgb); float l=lu(B);
  o=vec4(l<lo||l>hi?A:B,1.);
}`;
// drops that fly up when something falls in
const PV = `#version 300 es
in vec4 a; out float k; void main(){ gl_Position=vec4(a.xy,0.,1.); gl_PointSize=a.z; k=a.w; }`;
const PF = `#version 300 es
precision mediump float; in float k; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; float h=smoothstep(.25,.0,length(p-vec2(-.35,-.38))); vec3 c=mix(vec3(.62,.90,.94),vec3(.86,.98,1.),sqrt(1.-r))-.35*smoothstep(.55,1.,r); o=vec4(c+h,1.)*k*smoothstep(1.,.8,r); }`;

// ---------- distance picture of a letter ----------
const edt = (f, w, h) => { // squared distance to the nearest 0, rows then columns (Felzenszwalb)
  const n = Math.max(w, h), v = new Int16Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  const one = (at, step, len) => {
    let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
    for (let q = 0; q < len; q += 1) g[q] = f[at + q * step];
    for (let q = 1; q < len; q += 1) {
      let s;
      do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && (k -= 1) > -1);
      k += 1; v[k] = q; z[k] = s; z[k + 1] = 1e9;
    }
    k = 0;
    for (let q = 0; q < len; q += 1) { while (z[k + 1] < q) k += 1; const r = v[k]; f[at + q * step] = (q - r) ** 2 + g[r]; }
  };
  for (let y = 0; y < h; y += 1) one(y * w, 1, w);
  for (let x = 0; x < w; x += 1) one(x, w, h);
  return f;
};
const soften = (a, b) => { // rounds off the steps of the pixels
  for (let n = 0; n < 3; n += 1) {
    for (let y = 0; y < CH; y += 1) for (let x = 0; x < CW; x += 1) { const k = y * CW + x; b[k] = (a[x ? k - 1 : k] + 2 * a[k] + a[x < CW - 1 ? k + 1 : k]) / 4; }
    for (let y = 0; y < CH; y += 1) for (let x = 0; x < CW; x += 1) { const k = y * CW + x; a[k] = (b[y ? k - CW : k] + 2 * b[k] + b[y < CH - 1 ? k + CW : k]) / 4; }
  }
};
const letters = (text, wide, tall) => {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  c.width = CW; c.height = CH;
  const unit = tall * 1.25 / CH, capPx = tall / unit, base = CH - 14, list = [...text].slice(0, MAX), each = wide / list.length / tall, stretch = each > 0.72 ? 'expanded' : each > 0.5 ? 'normal' : 'extra-condensed', font = (s) => `900 ${stretch} ${s}px Archivo, "Arial Black", sans-serif`;
  x.font = font(200);
  const cap = x.measureText('H').actualBoundingBoxAscent || 140, size = 200 * (capPx - 18) / cap;
  x.font = font(size);
  const nat = list.map((l) => { const m = x.measureText(l); return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight }; });
  const gap = tall * 0.055, room = (wide - gap * (list.length - 1)) / unit, sum = nat.reduce((s, m) => s + m.l + m.r, 0), sx = clamp(room / sum, 0.4, 1.35);
  const data = new Float32Array(CW * MAX * CH), pos = [];
  const total = sum * sx * unit + gap * (list.length - 1);
  let at = -total / 2;
  list.forEach((l, i) => {
    const w = (nat[i].l + nat[i].r) * sx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, CW, CH); x.fillStyle = '#fff'; x.font = font(size);
    x.setTransform(Math.min(sx, (CW - 24) / (nat[i].l + nat[i].r)), 0, 0, 1, CW / 2, base); x.fillText(l, (nat[i].l - nat[i].r) / 2, 0);
    const px = x.getImageData(0, 0, CW, CH).data, inn = new Float32Array(CW * CH), out = new Float32Array(CW * CH);
    for (let k = 0; k < CW * CH; k += 1) { const a = px[k * 4] / 255; inn[k] = a > 0.996 ? 1e9 : a < 0.004 ? 0 : Math.max(0, a - 0.5) ** 2; out[k] = a > 0.996 ? 0 : a < 0.004 ? 1e9 : Math.max(0, 0.5 - a) ** 2; }
    edt(inn, CW, CH); edt(out, CW, CH);
    for (let r = 0; r < CH; r += 1) for (let q = 0; q < CW; q += 1) { const k = r * CW + q; inn[k] = (Math.sqrt(out[k]) - Math.sqrt(inn[k])) * unit; }
    soften(inn, out);
    for (let r = 0; r < CH; r += 1) data.set(inn.subarray(r * CW, r * CW + CW), (CH - 1 - r) * CW * MAX + i * CW);
    const half = w * unit / 2;
    pos.push({ x: at + half, half, border: at - gap / 2 });
    at += half * 2 + gap;
  });
  return { data, pos, cell: [CW * unit, CH * unit, unit * 1.5, (CH - 14 + 0) * unit], foot: 14 * unit };
};

export const startWater = async ({ canvas, word, ink = [0.96, 0.2, 0.1], level = 0.62, calm = false, view, duck = true, tapOn = true }) => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  await Promise.all([document.fonts.load('900 expanded 40px Archivo', 'A'), document.fonts.load('900 extra-condensed 40px Archivo', 'A')]).catch(() => {});
  // The browser prepares the shaders on the side, so the page never waits for them.
  const side = gl.getExtension('KHR_parallel_shader_compile');
  const make = async (vs, fs) => {
    const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    while (side && !gl.isContextLost() && !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)) await new Promise((go) => { setTimeout(go, 30); });
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(parts.map((o) => gl.getShaderInfoLog(o)).join(' ') || gl.getProgramInfoLog(p) || 'context lost');
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i -= 1) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const [main, fx, dots] = await Promise.all([make(VS, FS), make(VS, FX), make(PV, PF)]);
  const quad = gl.createBuffer(), dotBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const tex = (f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t; };
  const waveT = tex(gl.LINEAR), wordT = tex(gl.LINEAR), pic = tex(gl.LINEAR), fbo = gl.createFramebuffer();

  // ---------- state ----------
  const S = { level, want: level, flow: tapOn ? 1 : 0, open: tapOn, wheel: 0, time: 0, word, next: null, ink, look: 0, lookTo: 0, rate: 0.35 };
  let W = 0, H = 0, V = null, set = null, quality = Math.min(1.25, (devicePixelRatio || 1)), slow = 0.016, seen = 0, off = [], fall = [], drops = [];
  if (innerWidth < 700) quality = Math.min(quality, 0.9);
  const cur = new Float32Array(NX * NZ), old = new Float32Array(NX * NZ), pack = new Float32Array(NX * NZ * 4);
  const D = { x: 0, z: 0.62, vx: 0, vz: 0, y: level, turn: 0.4, spin: 0, a: 0, b: 0, s: 0.5, hop: 0, vh: 0 };
  const spell = (w) => { set = letters(w, V.word[0], V.word[1]); gl.bindTexture(gl.TEXTURE_2D, wordT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, CW * MAX, CH, 0, gl.RED, gl.FLOAT, set.data); S.word = w; };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if ((w === W && h === H) || !w || !h) return;
    W = w; H = h;
    V = { ...view(w / h) }; if (S.noTap) V.tap = 40;
    canvas.width = Math.round(w * Math.min(devicePixelRatio || 1, 2)); canvas.height = Math.round(h * Math.min(devicePixelRatio || 1, 2));
    V.fw = Math.max(2, Math.round(w * quality)); V.fh = Math.max(2, Math.round(h * quality));
    gl.bindTexture(gl.TEXTURE_2D, pic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, V.fw, V.fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
    V.dist = V.high / 2 / Math.tan(0.24); V.fov = Math.tan(0.24); V.half = V.high * w / h / 2;
    V.xw = Math.max(V.half * (V.deep ? 1.9 : 1.25), 1.2); D.s = V.duck; D.x = clamp(D.x || V.duckX * V.half, -V.half, V.half);
    spell(S.word); off = set.pos.map(() => 0);
  };
  const cell = (x, z) => [clamp((x / V.xw * 0.5 + 0.5) * NX, 1, NX - 2) | 0, clamp((z - ZB) / (ZF - ZB) * NZ, 1, NZ - 2) | 0];
  const poke = (x, z, r, f) => { // push the water down in a soft round spot
    const [cx, cz] = cell(x, z), rx = Math.max(1, r / (2 * V.xw) * NX), rz = Math.max(1, r / (ZF - ZB) * NZ);
    for (let j = Math.max(1, cz - Math.ceil(rz * 2)); j < Math.min(NZ - 1, cz + Math.ceil(rz * 2) + 1); j += 1) for (let i = Math.max(1, cx - Math.ceil(rx * 2)); i < Math.min(NX - 1, cx + Math.ceil(rx * 2) + 1); i += 1) { const q = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2; cur[j * NX + i] -= f * Math.exp(-q * 1.4) * (1 - q * 0.42); }
  };
  const high = (x, z) => { const [i, j] = cell(x, z); return cur[j * NX + i]; };
  const splash = (x, z, n, power) => { for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.28, r = Math.random(); drops.push({ x: x + Math.cos(a) * 0.1, y: S.level + 0.02, z: z + Math.sin(a) * 0.08, vx: Math.cos(a) * power * (0.2 + r * 0.55), vy: power * (0.75 + Math.random() * 0.9), vz: Math.sin(a) * power * 0.3, r: 0.008 + Math.random() ** 2 * 0.026, life: 1 }); } if (drops.length > 160) drops.splice(0, drops.length - 160); };
  // The water has its own steady clock: with steps of changing length the waves would grow into spikes.
  let owed = 0;
  const steps = (dt) => {
    const dx = 2 * V.xw / NX, dz = (ZF - ZB) / NZ, c2 = 2.1, h = Math.min(1 / 120, 0.55 * Math.min(dx, dz) / Math.sqrt(c2)), n = Math.floor((owed + dt) / h), ax = c2 * h * h / dx / dx, az = c2 * h * h / dz / dz, damp = Math.exp(-h * 1.15);
    owed += dt - n * h;
    for (let s = 0; s < n; s += 1) {
      let sum = 0;
      for (let j = 0; j < NZ; j += 1) for (let i = 0; i < NX; i += 1) {
        const k = j * NX + i, c = cur[k], l = i ? cur[k - 1] : c, r = i < NX - 1 ? cur[k + 1] : c, d = j ? cur[k - NX] : c, u = j < NZ - 1 ? cur[k + NX] : c;
        old[k] = clamp(c + (c - old[k]) * damp + ax * (l + r - 2 * c) + az * (d + u - 2 * c), -0.35, 0.35); sum += old[k];
      }
      sum /= NX * NZ;
      for (let k = 0; k < NX * NZ; k += 1) { const c = cur[k]; cur[k] = old[k] - sum * 0.5; old[k] = c; }
    }
    for (let j = 0; j < NZ; j += 1) for (let i = 0; i < NX; i += 1) { const k = j * NX + i, l = cur[i ? k - 1 : k], r = cur[i < NX - 1 ? k + 1 : k], d = cur[j ? k - NX : k], u = cur[j < NZ - 1 ? k + NX : k]; pack[k * 4] = cur[k]; pack[k * 4 + 1] = (r - l) / (2 * dx); pack[k * 4 + 2] = (u - d) / (2 * dz); }
  };
  const frame = () => { const a = V.frame || [0, 0, 1], b = V.deep || a, l = S.look; return a.map((q, i) => mix(q, b[i], l)); };
  const lift = () => V.lift + S.look * 2.4;
  const cam = () => { const l = S.look; return { pos: [0, mix(V.eye, V.eye - 0.25, l), V.dist], at: [0, mix(V.mid, V.mid - 0.1, l), 0] }; };
  const project = (x, y, z) => { const c = cam(), f = [c.at[0] - c.pos[0], c.at[1] - c.pos[1], c.at[2] - c.pos[2]], L = Math.hypot(...f), F = f.map((q) => q / L), up = [0, -F[2], F[1]], d = [x - c.pos[0], y - c.pos[1], z - c.pos[2]], t = d[0] * F[0] + d[1] * F[1] + d[2] * F[2], X = d[0] / (t * V.fov * W / H), Y = (d[1] * up[1] + d[2] * up[2]) / (t * V.fov); const F3 = frame(); return [X / F3[2] + F3[0], (Y + 1 + F3[1]) / F3[2] - 1, t]; };
  const toScreen = (x, y, z) => { const [a, b] = project(x, y, z); return [(a + 1) / 2 * W, (1 - b) / 2 * H]; };

  const move = (dt) => {
    S.time += dt;
    S.flow = mix(S.flow, S.open ? 1 : 0, 1 - Math.exp(-dt * (S.open ? 4 : 5)));
    S.wheel = mix(S.wheel, S.open ? 0 : 5.2, 1 - Math.exp(-dt * 3.2));
    S.level = mix(S.level, S.want, 1 - Math.exp(-dt * S.rate));
    S.look = mix(S.look, S.lookTo, 1 - Math.exp(-dt * 4));
    if (S.flow > 0.05 && S.level < 2) { poke(V.tap * V.half + (Math.random() - 0.5) * 0.03, ZT, 0.07, 0.011 * S.flow * (0.5 + Math.random())); if (Math.random() < dt * 16 * S.flow) drops.push({ x: V.tap * V.half + (Math.random() - 0.5) * 0.12, y: S.level + 0.03, z: ZT, vx: (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random() * 0.7, vz: 0.2, r: 0.006 + Math.random() * 0.012, life: 1 }); }
    // letters that fall in, one after the other
    let busy = false;
    fall.forEach((f, i) => {
      if (f.wait > 0) { f.wait -= dt; busy = true; return; }
      const was = off[i];
      if (f.up) { f.v += dt * 16; off[i] += f.v * dt; if (off[i] < V.high * 1.7) busy = true; return; }
      const wet = off[i] + 0.1 < S.level;
      f.v -= dt * (wet ? 3.2 : 11); if (wet) f.v *= Math.exp(-dt * 5.5);
      off[i] += f.v * dt;
      if (was + 0.02 >= S.level && off[i] + 0.02 < S.level) { poke(set.pos[i].x, -0.1, set.pos[i].half * 0.8, 0.2); splash(set.pos[i].x, 0.1, 16, 1.9); }
      if (off[i] <= 0) { off[i] = 0; f.v = Math.abs(f.v) > 0.5 ? -f.v * 0.18 : 0; if (!f.v) return; }
      busy = true;
    });
    if (S.next && !busy) { const w = S.next; S.next = null; spell(w); off = set.pos.map(() => V.high * 1.7); fall = set.pos.map((_, i) => ({ v: 0, wait: i * 0.11 })); } else if (!busy) fall = [];
    // the duck rides the waves
    if (duck) {
      const e = 0.14, gx = (high(D.x + e, D.z) - high(D.x - e, D.z)) / (2 * e), gz = (high(D.x, D.z + e) - high(D.x, D.z - e)) / (2 * e);
      D.vx += (-gx * 5 + Math.sin(S.time * 0.23) * 0.02) * dt; D.vz += (-gz * 5 + (0.66 - D.z) * 0.6) * dt;
      const edge = V.half * 0.86 - D.s * 0.4; if (Math.abs(D.x) > edge) D.vx -= Math.sign(D.x) * (Math.abs(D.x) - edge) * 9 * dt;
      const sx = D.x - V.tap * V.half; if (S.flow > 0.2 && Math.abs(sx) < 0.42) D.vx += Math.sign(sx || 1) * (0.42 - Math.abs(sx)) * 6 * dt;
      const drag = Math.exp(-dt * 0.9); D.vx *= drag; D.vz *= drag; D.x += D.vx * dt; D.z = clamp(D.z + D.vz * dt, 0.42, 0.9);
      D.spin += (D.vx * 0.5 - (D.turn - (D.vx < -0.05 ? 2.7 : 0.45)) * 0.10) * dt; D.spin *= Math.exp(-dt * 0.8); D.turn += D.spin * dt;
      D.vh -= dt * 7; D.hop += D.vh * dt; if (D.hop < 0) { if (D.vh < -1) { poke(D.x, D.z, 0.2, 0.09); splash(D.x, D.z, 10, 1.1); } D.hop = 0; D.vh = 0; }
      const floor = D.s * 0.24; D.y = mix(D.y, Math.max(floor, S.level + high(D.x, D.z) - 0.02), 1 - Math.exp(-dt * 11));
      D.a = mix(D.a, clamp(-gx, -0.5, 0.5), 1 - Math.exp(-dt * 7)); D.b = mix(D.b, clamp(gz, -0.4, 0.4), 1 - Math.exp(-dt * 7));
      poke(D.x, D.z, 0.13, Math.hypot(D.vx, D.vz) * 0.006);
    }
    drops = drops.filter((p) => { p.vy -= 6.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < S.level && p.vy < 0) { if (p.r > 0.014) poke(p.x, clamp(p.z, -1.3, 1.1), 0.05, 0.012); return false; } return true; });
    steps(Math.min(dt, 0.034));
  };
  const draw = () => {
    const { p, u } = main, c = cam();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, V.fw, V.fh); gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, waveT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NX, NZ, 0, gl.RGBA, gl.FLOAT, pack);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wordT);
    gl.uniform1i(u.uWave, 0); gl.uniform1i(u.uWord, 1);
    gl.uniform2f(u.uRes, V.fw, V.fh); gl.uniform1f(u.uTime, S.time); gl.uniform1f(u.uLevel, S.level); gl.uniform1f(u.uXW, V.xw); gl.uniform1f(u.uFov, V.fov); gl.uniform1f(u.uAspect, W / H);
    gl.uniform1f(u.uTapX, V.tap * V.half); gl.uniform1f(u.uShift, lift()); gl.uniform1f(u.uWheel, S.wheel); gl.uniform1f(u.uFlow, S.flow);
    gl.uniform3f(u.uFrame, ...frame()); gl.uniform3f(u.uCam, ...c.pos); gl.uniform3f(u.uLook, ...c.at);
    gl.uniform3f(u.uDuck, duck ? D.x : 99, D.y + D.hop, D.z); gl.uniform4f(u.uDuckRot, Math.cos(D.turn), Math.sin(D.turn), D.a, D.b); gl.uniform1f(u.uDuckS, D.s);
    gl.uniform1i(u.uN, set.pos.length); gl.uniform4fv(u.uL, set.pos.flatMap((q, i) => [q.x, off[i] - set.foot, q.border, q.half])); gl.uniform4f(u.uCell, ...set.cell); gl.uniform3f(u.uInk, ...S.ink);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(fx.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic); gl.uniform1i(fx.u.uPic, 0); gl.uniform2f(fx.u.uPx, 1 / V.fw, 1 / V.fh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (drops.length) {
      const k = canvas.height / 2 / V.fov, d = new Float32Array(drops.flatMap((q) => { const [x, y, t] = project(q.x, q.y, q.z); return [x, y, Math.max(1.5, q.r * 2 * k / t / frame()[2]), 0.95]; }));
      const a = gl.getAttribLocation(dots.p, 'a'); gl.useProgram(dots.p); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, drops.length);
    }
  };

  // ---------- hands ----------
  const plane = (e) => { // where the pointer meets the water (or the glass in front)
    const b = canvas.getBoundingClientRect(), F3 = frame(), X = ((e.clientX - b.left) / b.width * 2 - 1 - F3[0]) * F3[2] * V.fov * W / H, Y = ((1 - (e.clientY - b.top) / b.height) * 2 * F3[2] - 1 - F3[1]) * V.fov, c = cam(), f = [0, c.at[1] - c.pos[1], c.at[2] - c.pos[2]], L = Math.hypot(...f), fy = f[1] / L, fz = f[2] / L, d = [X, fy - Y * fz, fz + Y * fy];
    const t = (S.level - c.pos[1]) / d[1], z = c.pos[2] + d[2] * t;
    if (t > 0 && z < ZF && z > ZB) return [d[0] * t, z, true];
    const g = (ZF - c.pos[2]) / d[2], y = c.pos[1] + d[1] * g; return [d[0] * g, 1.05, Math.abs(y - S.level) < 0.5];
  };
  let last = null;
  const stir = (e) => { if (!V) return; const [x, z, near] = plane(e), m = last ? Math.hypot(x - last[0], z - last[1]) : 0; last = [x, z]; if (!near || m > 1.2) return; poke(x, z, 0.11, clamp(m * 0.13, 0, 0.045)); const dx = D.x - x, dz = D.z - z, r = Math.hypot(dx, dz); if (duck && r < 0.45 * D.s + 0.2) { D.vx += dx / (r + 0.1) * clamp(m, 0, 0.2) * 3.2; D.spin += clamp(dz * m * 16, -1, 1); } };
  const area = canvas.parentElement;
  area.addEventListener('pointermove', stir, { passive: true });
  area.addEventListener('pointerdown', (e) => { if (!V || e.target.closest('a,button,input,select,textarea')) return; const [x, z, near] = plane(e); last = [x, z]; if (near) { poke(x, z, 0.16, 0.1); splash(x, z, 8, 1.1); } if (duck && Math.hypot(D.x - x, (S.level + 0.15) - (S.level + 0.1)) < 0.4 * D.s + 0.05 && D.hop === 0) { D.vh = 1.7; D.spin += 2.2; } }, { passive: true });

  resize(); if (!V) throw new Error('no size');
  let shownAt = 0;
  const api = {
    S, D, toScreen,
    wheel: () => toScreen(V.tap * V.half + 0.55, 2.36 + lift(), ZT + 0.33),
    wheelSize: () => Math.abs(toScreen(0.25, 1, ZT + 0.33)[0] - toScreen(-0.25, 1, ZT + 0.33)[0]),
    setWord: (w) => { if (w === (S.next || S.word) || !V) return; if (calm) { spell(w); off = set.pos.map(() => 0); return; } S.next = w; fall = set.pos.map((_, i) => ({ v: 1.5, wait: i * 0.03, up: true })); },
    setTap: (on) => { S.open = on; },
    hideTap: () => { S.noTap = true; V.tap = 40; },
    setLevel: (l, rate = 0.35) => { S.want = l; S.rate = rate; },
    dropIn: () => { if (calm) return; off = set.pos.map(() => V.high * 1.7); fall = set.pos.map((_, i) => ({ v: 0, wait: 0.15 + i * 0.13 })); },
    frame: (dt) => { resize(); if (!V) return; move(dt); draw(); seen += 1; slow = mix(slow, dt, 0.05); if (!api.locked && seen > 25 && slow > 0.024 && quality > 0.45) { quality = Math.max(0.45, quality * (slow > 0.045 ? 0.62 : 0.8)); seen = 0; W = 0; } },
    still: (n = 90) => { resize(); for (let i = 0; i < n; i += 1) move(1 / 60); draw(); },
    info: () => ({ quality, slow, size: [V.fw, V.fh], drops: drops.length, shownAt }),
    set quality(q) { quality = q; W = 0; api.locked = true; },
    get view() { return V; },
  };
  return api;
};
