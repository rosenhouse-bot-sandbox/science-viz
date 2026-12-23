// The shaders. Space: the Sun, Earth and Moon are balls at their true sizes and places, and the Sun is the only light. What one
// ball hides of the Sun's disc is worked out at every point, so phases, night, eclipses and the dark sky of a total eclipse all
// come out of one rule. Ground: the land, the houses and the sea of one beach, lit by the Sun, the Moon and the same air.
export const FULL_VS = `#version 300 es
uniform float uZ; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,uZ,1.); }`;

const NOISE = `float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*97.); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
const float RS=695700000., RE=6371000., RM=1737400., PI=3.14159265;
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);} vec3 lin(vec3 c){return pow(c,vec3(2.2));}
${NOISE}float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

const AIR = `
uniform vec3 uS,uE,uM;              // centers of Sun, Earth and Moon from the camera, m
uniform float uCE,uExpo;            // |E|^2 - RE^2, worked out in doubles; how bright the eye takes the light
const float ATM=90000.;
const vec3 BR=vec3(5.8e-6,13.56e-6,33.1e-6), BO=vec3(.65e-6,1.881e-6,.085e-6); const float BM=2.2e-6, HR=8000., HM=1200.;
// share of the Sun's disc still showing from p past a ball at C of radius R
float discLeft(vec3 p, vec3 C, float R){
  vec3 a=uS-p,b=C-p; float la=length(a),lb=length(b); if(lb>=la||lb<=R) return 1.; a/=la; b/=lb; if(dot(a,b)<.9&&R/lb<.4) return 1.;
  float rs=RS/la, k=asin(min(R/lb,1.))/rs, x=atan(length(cross(a,b)),dot(a,b))/rs;     // in units of the Sun's own radius
  if(x>=1.+k) return 1.; if(x<=k-1.) return 0.; if(x<=1.-k) return 1.-k*k;
  float A=acos(clamp((x*x+1.-k*k)/(2.*x),-1.,1.)), B=acos(clamp((x*x+k*k-1.)/(2.*x*k),-1.,1.));
  return sat(1.-(A-sin(2.*A)*.5+k*k*(B-sin(2.*B)*.5))/PI);
}
float chap(float X,float h,float c){ float q=sqrt(X+h); if(c>=0.) return q/(q*c+1.)*exp(-h); float x0=sqrt(1.-c*c)*(X+h), c0=sqrt(x0); return min(2.*c0*exp(min(X-x0,60.))-q/(1.-q*c)*exp(-h),1e6); }
// light left after the air between a point at height h and the Sun or Moon (c: cosine from straight up)
vec3 airTo(float h,float c){
  float r=RE+h, tan0=r*sqrt(max(1.-c*c,0.))-RE, hit=(c<0.)?smoothstep(-9000.,3000.,tan0):1.; if(h<200.) hit=smoothstep(-.012,.004,c);
  float oz=15000./sqrt(max(1.-pow(r*sqrt(max(1.-c*c,0.))/(RE+25000.),2.),.012))*((h<40000.||c<0.)?1.:0.);
  vec3 od=BR*HR*chap(RE/HR,h/HR,c)+BM*1.1*HM*chap(RE/HM,h/HM,c)+BO*oz; return exp(-od)*hit;
}
float phR(float c){return 3./(16.*PI)*(1.+c*c);} float phM(float c){const float g=.77; return 3./(8.*PI)*((1.-g*g)*(1.+c*c))/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));}
uniform float uMoonE;               // moonlight as a share of sunlight
// light the air sends toward the camera along d between t0 and t1; T is what gets through
vec3 air(vec3 d,float t0,float t1,int N,float pw,out vec3 T){
  vec3 L=vec3(0.),od=vec3(0.); vec3 sd=normalize(uS), md=normalize(uM); float cs=dot(d,sd), cm=dot(d,md);
  float pr=phR(cs),pm=phM(cs),qr=phR(cm),qm=phM(cm); float prev=t0;
  for(int i=0;i<N;i++){ float f=pow(float(i+1)/float(N),pw), t2=mix(t0,t1,f), t=.5*(prev+t2), ds=t2-prev; prev=t2;
    vec3 p=d*t, u=p-uE; float r=length(u), h=max(r-RE,0.); u/=r; float dr=exp(-h/HR), dm=exp(-h/HM), dz=max(0.,1.-abs(h-25000.)/15000.);
    vec3 e=BR*dr+BM*1.1*dm+BO*dz; vec3 Tv=exp(-(od+e*ds*.5)); od+=e*ds;
    float v=discLeft(p,uM,RM), c=dot(u,sd); vec3 J=airTo(h,c)*v*(BR*dr*pr+BM*dm*pm)+(BR*dr+BM*dm)*smoothstep(-.12,.35,c)*max(v,.0012)*vec3(.075,.086,.100);
    if(uMoonE>0.){ float c2=dot(u,md); J+=uMoonE*(airTo(h,c2)*(BR*dr*qr+BM*dm*qm)+(BR*dr+BM*dm)*smoothstep(-.1,.3,c2)*.05); }
    L+=Tv*J*ds; }
  T=exp(-od); return L*PI;           // sunlight above the air is PI, so a white wall facing the Sun has brightness 1
}
`;

// What everything on the ground shares: the camera, the light and the haze. Local axes: x east, y north, z up, from the person's feet.
const GROUND = `
uniform vec3 uEye; uniform float uDip;                                  // camera; how far the horizon lies below level, radians
uniform vec3 uSH[9],uAmb,uKeyL,uKeyC,uSkyFloor; uniform float uFloor;   // light from the sky, and the Sun or the Moon: where it stands and how bright it is
uniform vec3 uHaze; uniform sampler2D tSky;
uniform float uTide,uTideHi,uTideLo,uWet,uTime,uLamps,uPx;              // sea level now, the highest and lowest it gets, the highest it was lately; lamps on; size of a pixel, radians
vec3 irr(vec3 n){ return max(uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y),vec3(0.))+uFloor*vec3(.6,.8,1.25); }
vec3 sky(vec3 l){ float e=max(asin(clamp(l.z,-1.,1.))+uDip,0.), v=sqrt(e/(PI*.5+uDip)); vec2 z=vec2(textureSize(tSky,0)); return textureLod(tSky,vec2(atan(l.x,l.y)/(2.*PI)+.5,clamp(v,.5/z.y,1.-.5/z.y)),0.).rgb+uSkyFloor; }
vec3 clear(float t,float h0,float h1){      // what gets through t meters of air between two heights
  h0=max(h0,0.); h1=max(h1,0.); float d=h1-h0; vec3 b=vec3(5.8e-6,13.56e-6,33.1e-6); float r=abs(d)<30.?exp(-(h0+h1)*.5/8000.):8000.*(exp(-h0/8000.)-exp(-h1/8000.))/d, m=abs(d)<30.?exp(-(h0+h1)*.5/1200.):1200.*(exp(-h0/1200.)-exp(-h1/1200.))/d; return exp(-t*(b*r+2.42e-6*m*2.2)); }
vec3 haze(vec3 c,float t,float h){ vec3 T=clear(t,uEye.z,h); return c*T+uHaze*(1.-T); }
`;
const SHADE = `
uniform sampler2DShadow tSh0,tSh1; uniform mat4 uSh0,uSh1; uniform int uShOn;
float tap(sampler2DShadow s,vec3 q,float r){ float k=0.; for(int i=0;i<4;i++){ vec2 o=vec2((i&1)*2-1,(i&2)-1)*r; k+=texture(s,vec3(q.xy+o,q.z)); } return k*.25; }
float shadow(vec3 p,vec3 n){ if(uShOn==0) return 1.; vec4 a=uSh0*vec4(p+n*.035,1.); vec3 q=a.xyz*.5+.5; vec2 e=abs(q.xy-.5); if(max(e.x,e.y)<.48&&q.z<1.) return tap(tSh0,q,.0006);
  a=uSh1*vec4(p+n*.9,1.); q=a.xyz*.5+.5; e=abs(q.xy-.5); float m=max(e.x,e.y); if(m>.49||q.z>1.) return 1.; return mix(tap(tSh1,q,.0006),1.,smoothstep(.42,.49,m)); }
vec3 lit(vec3 n,vec3 a,float sh){ return a*(irr(n)+uKeyC*max(dot(n,uKeyL),0.)*sh); }
float glint(vec3 v,vec3 n,vec3 l,float s2){ vec3 h=normalize(l+v); float c=dot(n,h); if(c<=0.||l.z<-.01) return 0.; float t2=(1.-c*c)/(c*c); float D=exp(-t2/(2.*s2))/(2.*PI*s2*c*c*c*c), F=.02+.98*pow(1.-max(dot(h,v),0.),5.); return D*F/(4.*max(dot(n,v),.05)); }
`;

// ---------- the sky as seen from one spot, as a small picture that the ground's shaders look colors up in ----------
export const SKY_FS = HEAD + AIR + `
out vec4 o; uniform mat3 uL; uniform vec2 uRes; uniform float uDip;
void main(){ vec2 q=gl_FragCoord.xy/uRes; float az=(q.x-.5)*2.*PI, e=q.y*q.y*(PI*.5+uDip)+1e-4-uDip; vec3 d=uL*vec3(cos(e)*sin(az),cos(e)*cos(az),sin(e));
  float b=dot(d,uE), R2=RE+ATM, c=uCE+RE*RE-R2*R2, t1=b+sqrt(max(b*b-c,0.)); vec3 T; vec3 L=air(d,0.,t1,24,2.2,T); o=vec4(L*uExpo,dot(T,vec3(.333))); }`;

// ---------- everything beyond the beach: Sun, Moon, Earth from above, sky, and the sea and land too far off for the mesh ----------
export const WORLD_FS = HEAD + AIR + GROUND + `
out vec4 o; uniform vec2 uRes,uJit,uShift; uniform float uTan; uniform mat3 uCam,uEr,uMr,uL;
uniform sampler2D tDay,tNight,tMoon,tMoonN,tN0,tN1,tN2,tN3,tN4;
uniform vec4 uNest;                 // middle of the close-up pictures: latitude, longitude (radians), cosine, on or off
uniform vec3 uSunT; uniform float uShade,uSunB,uMoonB,uCorona,uNightB,uEclB,uMoonG,uGnd,uNoEarth,uMarch; uniform vec3 uBack; uniform vec4 uBand[2];

float ball(vec3 C,float R,float cc,vec3 d,out float disc){   // nearest hit, or -1
  float L=length(C), b=dot(C,d); if(L>R*20.){ vec3 x=cross(C,d); disc=R*R-dot(x,x); } else disc=b*b-cc;
  if(disc<0.||b<0.) return -1.; float s=sqrt(disc); return (L>R*20.)?b-s:cc/(b+s); }
vec3 sunDisc(vec3 d){      // the Sun's disc, less what the Moon covers. A sliver narrower than a pixel lights that share of it.
  vec3 a=normalize(uS), m=normalize(uM); float R=asin(min(RS/length(uS),1.)), px=2.*uTan/uRes.y, w=atan(length(cross(a,d)),dot(a,d)); if(w>R+px) return vec3(0.);
  float r=min(w/R,1.), k=sat((R-w)/px+.5)+sat((atan(length(cross(m,d)),dot(m,d))-asin(min(RM/length(uM),1.)))/px+.5)-1.; return uSunT*(.42+.58*sqrt(1.-r*r))*uSunB*max(k,0.); }
vec3 sunLook(vec3 d){
  vec3 a=normalize(uS); float L=length(uS), r=atan(length(cross(a,d)),dot(a,d))/asin(min(RS/L,1.)); vec3 c=sunDisc(d);
  if(uCorona>0.&&r<9.){ vec3 e1=normalize(cross(a,vec3(0.,0.,1.))),e2=cross(e1,a); float th=atan(dot(d,e2),dot(d,e1)), rr=max(r,1.);
    float st=.55+.9*pow(fbm(vec2(th*2.2+cos(th)*2.,rr*.35)),1.5)+.35*pow(abs(cos(th+.35)),6.), fil=.8+.4*noise(vec2(th*38.,rr*1.3))*noise(vec2(th*13.+4.,rr*.7));
    c+=uCorona*vec3(.93,.96,1.)*(1.25*exp(-(rr-1.)*4.5)+.34*st*fil*pow(rr,-2.6)); c+=uCorona*vec3(1.,.25,.22)*.9*exp(-(rr-1.)*70.)*smoothstep(.45,.75,noise(vec2(th*7.,3.))); }
  return c; }
vec3 moonLook(vec3 p,vec3 d){
  vec3 n=normalize(p-uM), q=uMr*n; vec2 uv=vec2(atan(q.y,q.x)/(2.*PI)+.5,.5-asin(clamp(q.z,-1.,1.))/PI);
  vec3 e=normalize(vec3(-q.y,q.x,1e-5)), nn=cross(q,e); float lod=log2(max(length(p)*uTan*2./uRes.y/(RM*2.*PI/2048.),1.));
  vec2 g=(textureLod(tMoonN,uv,lod).rg-.5)*.8; vec3 nw=normalize(q-e*g.x-nn*g.y)*uMr, alb=pow(lin(textureLod(tMoon,uv,lod).rgb),vec3(1.25))*1.25;
  vec3 s=normalize(uS-p); float m0=max(dot(nw,s),0.), mv=max(dot(n,-d),.02), f=sat(dot(n,s)*12.+.5), v=discLeft(p,uE,RE); 
  vec3 c=alb*(2.*m0/(m0+mv+.02))*.62*v*f*mix(1.,uMoonG*1.5,uGnd);                              // the lit half
  c+=alb*vec3(.55,.75,1.)*uNightB*.02;                                                         // earthlight on the dark half
  // inside Earth's shadow: only light bent and reddened by Earth's air
  float la=length(uS-p), lb=length(uE-p); vec3 a=(uS-p)/la,b=(uE-p)/lb; float ro=asin(RE/lb), rs=RS/la, x=atan(length(cross(a,b)),dot(a,b)), dep=sat(x/(ro-rs)), inU=1.-smoothstep(ro-rs,ro-rs*.6,x);
  vec3 red=mix(vec3(.30,.040,.012),vec3(1.,.27,.085),dep*dep); red=mix(red,vec3(.85,.72,.72),smoothstep(.93,1.02,dep)*.7);
  c+=alb*red*inU*uEclB*mix(.45,1.,dep*dep)*sat(dot(n,s)*3.+.1)*mix(1.,2.2,uGnd);
  return c*uMoonB; }
vec2 eqr(vec3 q){ return vec2(atan(q.y,q.x)/(2.*PI)+.5,.5-asin(clamp(q.z,-1.,1.))/PI); }
vec3 landColor(vec3 q,float px){      // the picture of Earth, and round one beach five closer pictures, each inside the last
  vec2 uv=eqr(q); vec3 c=lin(textureLod(tDay,uv,log2(max(px/(2.*PI*RE/4096.),1.))).rgb);
  if(uNest.w>0.){ vec2 ll=vec2(atan(q.y,q.x)-uNest.y,asin(clamp(q.z,-1.,1.))-uNest.x); ll.x=mod(ll.x+PI,2.*PI)-PI; ll*=180./PI; ll.x*=uNest.z; float m=max(abs(ll.x),abs(ll.y)), h=12.;
    for(int i=0;i<5;i++){ float res=i==0?768.:1024., one=h*2.*111320./res, w=(1.-smoothstep(.72,1.,m/h))*smoothstep(i==0?3.6:4.4,1.2,px/one);
      if(w>0.){ vec2 t=vec2(.5+ll.x/h*.5,.5-ll.y/h*.5); float l=log2(max(px/one,1.)); vec3 k; if(i==0)k=textureLod(tN0,t,l).rgb; else if(i==1)k=textureLod(tN1,t,l).rgb; else if(i==2)k=textureLod(tN2,t,l).rgb; else if(i==3)k=textureLod(tN3,t,l).rgb; else k=textureLod(tN4,t,l).rgb; c=mix(c,lin(k)*1.12,w); } h*=.25; } }
  return c; }
vec3 earthLook(vec3 p,vec3 d,float t){
  vec3 n=normalize(p-uE), q=uEr*n; float cosv=max(dot(n,-d),.002), px=t*uTan*2./uRes.y/sqrt(max(cosv,.03)); vec3 c=landColor(q,px), s=normalize(uS-p);
  float isSea=smoothstep(1.7,3.2,c.b/max(c.r,.003)), m0=dot(n,s), v=discLeft(p+n*10.,uM,RM), eg=mix(1.,1./uExpo,uGnd); vec3 sunl=airTo(0.,m0)*max(m0,0.)*v, L=c*(sunl*1.25+smoothstep(-.14,.3,m0)*max(v,uShade)*vec3(.13,.17,.24));
  if(uGnd>0.){ vec3 l=vec3(0.,0.,1.); vec3 g=c*(irr(l)+uKeyC*max(uKeyL.z,0.)); vec3 r=reflect(d*uL,normalize(l+vec3(0.,0.,.0))); r.z=abs(r.z)+.12; float F=.02+.6*pow(1.-cosv,5.); vec3 w=mix(uBack*vec3(.7,.72,1.15)*(uAmb+uKeyC*max(uKeyL.z,0.)*.6),sky(normalize(r)),F); L=mix(L,mix(g,w,isSea)/uExpo,uGnd); }
  // the Sun's glint on the sea
  vec3 h=normalize(s-d); float nh=dot(n,h), t2=(1.-nh*nh)/(nh*nh), sg=.022, D=exp(-t2/sg)/(PI*sg*nh*nh*nh*nh), F=.02+.98*pow(1.-max(dot(h,-d),0.),5.); L+=isSea*sunl*D*F/(4.*max(cosv,.03))*PI*.25;
  float dark=1.-smoothstep(-.14,.02,m0); vec3 town=lin(textureLod(tNight,eqr(q),log2(max(px*float(textureSize(tNight,0).x)/(2.*PI*RE),1.))).rgb)*vec3(1.,.82,.55); L+=town*uNightB*1.6*dark*(1.-uGnd)+c*vec3(.58,.60,1.25)*.011*uNightB*(1.-uGnd);
  float la=asin(clamp(q.z,-1.,1.)); for(int i=0;i<2;i++){ vec4 K=uBand[i]; if(K.w<9.){ float k=1.-smoothstep(.9,1.7,abs(la-K.w)*RE/px); float day=smoothstep(-.02,.0,m0); L=mix(L,K.rgb*mix(.16,1.,day)/uExpo,k*mix(.8,1.,day)); } }
  return L; }
void main(){
  vec2 q=((gl_FragCoord.xy-uJit)/uRes*2.-1.-uShift)*vec2(uRes.x/uRes.y,1.)*uTan; vec3 d=normalize(uCam*vec3(q,-1.)), col=vec3(0.); float a=1.,dE,dM;
  float tM=ball(uM,RM,dot(uM,uM)-RM*RM,d,dM), tE=ball(uE,RE,uCE,d,dE), t=1e30; if(uNoEarth>.5) tE=-1.;
  bool moon=tM>0.&&(tE<0.||tM<tE); if(moon){ col=moonLook(d*tM,d)+sunDisc(d); t=tM; a=0.; } else if(tE>0.){ col=earthLook(d*tE,d,tE); t=tE; a=0.; } else col=sunLook(d);
  vec3 near=vec3(0.),far=vec3(0.); float an=a,af=a;
  if(uMarch<1.&&uNoEarth<.5){ vec3 l=d*uL;                                   // low down: the sky's small picture, and the haze
    if(tE>0.&&!moon) near=haze(col*uExpo,tE,0.); else { vec3 T=airTo(max(uEye.z,0.),max(l.z,.001)); near=sky(l)+(moon?col*mix(vec3(1.),pow(T,vec3(.6)),.9):col*T*uExpo); an=moon?-.001:a*T.g; } }
  if(uMarch>0.||uNoEarth>.5){ far=col+(a>0.&&uGnd<1.?vec3(.0010,.0016,.0044)*(1.-uGnd):vec3(0.)); float L=length(uE), Rt=RE+ATM, b=dot(uE,d), D; if(L>Rt*20.){ vec3 x=cross(uE,d); D=Rt*Rt-dot(x,x); } else D=b*b-(uCE+RE*RE-Rt*Rt);
    if(uNoEarth<.5&&D>0.&&(b>0.||L<Rt)&&L<RE*4000.){ float s=sqrt(D), t0=max(b-s,0.), t1=min(b+s,tE>0.?tE:1e30); if(t1>t0&&t0<t){ vec3 T; vec3 I=air(d,t0,t1,L<Rt?18:14,L<Rt?1.7:1.,T); far=far*T+I; af*=T.g; } }
    far*=uExpo; if(moon&&uGnd>0.) far=col*(uGnd>.5?1.:uExpo); }
  o=vec4(mix(near,far,uNoEarth>.5?1.:uMarch),mix(an,af,uMarch)); }`;

// ---------- the ground ----------
const PROJ = `uniform mat3 uV; uniform vec4 uP; uniform float uNear,uFlat;      // turns local axes to the camera's; 1/tan, 1/(tan x aspect), shift
vec4 see(vec3 p){ vec3 c=uV*(p-uEye); return vec4(c.x*uP.y+uP.z*-c.z,c.y*uP.x+uP.w*-c.z,-c.z-2.*uNear,-c.z); }
float bend(vec2 p){ return dot(p,p)/(2.*6371000.); }                      // the ground curves away
`;
const VHEAD = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 uEye; uniform float uTide,uTime,uSwell,uFlip;
`;
export const LAND_VS = VHEAD + PROJ + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; out vec3 vP,vN;
void main(){ vec3 p=aP; p.z*=uFlat; vP=p; vN=normalize(vec3(aN.xy*uFlat,aN.z)); p.z-=bend(p.xy); if(uFlip>.5) p.z=2.*uTide-p.z; gl_Position=see(p); }`;
export const LAND_FS = HEAD + GROUND + SHADE + `
in vec3 vP,vN; out vec4 o; uniform float uFlip,uTop,uKind,uFade; uniform vec3 uDry,uWetC; uniform vec4 uNestL; uniform sampler2D tN2,tN3,tN4;      // uNestL: this beach's place in the close-up pictures
vec3 pic(vec2 p,float px){ vec3 c=vec3(.1); float h=.75; vec2 ll=(p/111320.+uNestL.xy); for(int i=0;i<3;i++){ float m=max(abs(ll.x),abs(ll.y))/h; if(m<1.){ vec2 t=vec2(.5+ll.x/h*.5,.5-ll.y/h*.5); float l=log2(max(px/(h*2.*111320./1024.),1.)); vec3 k=i==0?textureLod(tN2,t,l).rgb:i==1?textureLod(tN3,t,l).rgb:textureLod(tN4,t,l).rgb; c=mix(c,lin(k)*1.12,1.-smoothstep(.8,1.,m)); } h*=.25; } return c; }
void main(){
  if(vP.z<uTide-.02||fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=uFade*(1.-smoothstep(2.1e4,2.53e4,length(vP.xy)))) discard; vec3 e=(uFlip>.5?vec3(uEye.xy,2.*uTide-uEye.z):uEye)-vP; float t=length(e), px=t*uPx; vec3 v=e/t, n=normalize(vN); float r=length(vP.xy);
  vec3 sat0=pic(vP.xy,max(px,8.)); float blue=smoothstep(1.7,3.2,sat0.b/max(sat0.r,.003)); sat0=mix(sat0,vec3(.16,.15,.11),blue);
  float near=1.-smoothstep(120.,420.,r), sand=1.-smoothstep(uTop+.1,uTop+.55,vP.z+.35*(fbm(vP.xy*.35)-.5)), k=near*max(sand,.0); sand*=1.-smoothstep(900.,2200.,r);
  float g=noise(vP.xy*47.)*exp(-px*30.), f=fbm(vP.xy*1.3), f2=fbm(vP.xy*.21+3.);
  vec3 dry=uDry*(.90+.16*f+.13*(g-.5)), wet=uWetC*(.92+.16*f);
  float film=1.-smoothstep(uTide+.05,uTide+.32,vP.z+.10*(f-.5)), damp=1.-smoothstep(uWet+.05,uWet+.35,vP.z+.22*(f2-.5)); damp=max(damp,film);
  vec3 a=mix(dry,mix(dry,wet,.55),1.-smoothstep(uTideHi-.05,uTideHi+.20,vP.z+.12*(f-.5))); a=mix(a,wet,damp);
  float wrack=(1.-smoothstep(.0,.022+.05*f2,abs(vP.z-uTideHi*.8-.12+.16*(f2-.5)+.05*(f-.5))))*smoothstep(.52,.70,noise(vP.xy*3.3)); a=mix(a,vec3(.07,.060,.034),wrack*.62*smoothstep(.35,.6,noise(vP.xy*19.)*.7+noise(vP.xy*41.)*.3)*(uKind>4.5?.4:1.));      // weed left by the last high water
  if(uKind>2.5&&uKind<3.5){ float w=smoothstep(uTideLo,uTideHi,vP.z); vec3 weed=mix(vec3(.030,.036,.012),vec3(.105,.095,.028),noise(vP.xy*5.)); a=mix(a,weed,(1.-w)*smoothstep(.36,.58,fbm(vP.xy*.55))*.9); float cob=noise(vP.xy*7.)*.6+noise(vP.xy*17.)*.4; a*=.62+.75*cob*exp(-px*9.)+.3*(1.-exp(-px*9.)); }      // Eastport: cobbles and rockweed
  // grass, earth and paving behind the sand
  float rock=smoothstep(.80,.62,n.z)*step(1.5,uKind)*step(uKind,2.5); vec3 back=sat0*(.72+.56*mix(f,.5,smoothstep(.2,3.,px))); vec3 turf=mix(vec3(.075,.115,.030),vec3(.17,.165,.060),f2)*(.62+.75*mix(noise(vP.xy*9.),.5,smoothstep(.05,.5,px))); turf=mix(turf,vec3(.21,.19,.165)*(.6+.7*f),rock);
  float pave=(uKind<1.5||(uKind>3.5&&uKind<4.5))?1.:0.; if(pave>.5) turf=mix(vec3(.36,.32,.26),vec3(.30,.28,.25),f)*(uKind>3.5?1.:1.05); vec3 ground=mix(turf,back,smoothstep(40.,260.,r)); a=mix(ground,a,sand);
  vec2 h=vec2(.05+px*.8,0.); float b=.05*(1.-damp)+.012; if(sand>0.&&px<.4){ float z0=fbm(vP.xy*.9)*b*2.2+noise(vP.xy*6.)*b*.22, zx=fbm((vP.xy+h)*.9)*b*2.2+noise((vP.xy+h)*6.)*b*.22, zy=fbm((vP.xy+h.yx)*.9)*b*2.2+noise((vP.xy+h.yx)*6.)*b*.22; n=normalize(n-vec3((zx-z0)/h.x,(zy-z0)/h.x,0.)*sand*(1.-smoothstep(.1,.4,px))); }
  float sh=shadow(vP,normalize(vN)); vec3 c=lit(n,a,sh);
  if(film>0.&&sand>0.){ vec3 m=normalize(mix(n,vec3(0.,0.,1.),.9)), q=reflect(-v,m); q.z=abs(q.z); float F=.02+.98*pow(1.-max(dot(m,v),0.),5.), w=film*sand; c=mix(c,min(sky(q),uAmb*8.),F*w*.75); c+=w*uKeyC*min(glint(v,m,uKeyL,.004),30.)*sh; }
  o=vec4(haze(c,t,vP.z),uFlip); }`;

// Houses, landmarks, boats, posts and the person: one shader, with a branch for each material (shapes.js, MAT).
export const THING_VS = VHEAD + PROJ + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aI; layout(location=4) in vec2 aJ; uniform float uTree; uniform vec4 uAt;
out vec3 vP,vN,vC; flat out float vK; out float vS;
void main(){ vec3 p=aP,n=aN.xyz; float k=floor(aC.a*255.+.5); vS=0.; vC=pow(aC.rgb,vec3(2.2));
  if(uTree>.5){ float c=cos(aJ.x),s=sin(aJ.x); mat2 R=mat2(c,s,-s,c); p*=aI.w; p.xy=R*p.xy; n.xy=R*n.xy; p+=aI.xyz; vS=aJ.y; vC*=.75+.5*aJ.y; }
  if(uAt.w!=0.){ float c=cos(uAt.w),s=sin(uAt.w); mat2 R=mat2(c,s,-s,c); p.xy=R*p.xy; n.xy=R*n.xy; p+=uAt.xyz; }
  if(k>63.5){ k-=64.; p.z+=uTide+.06*sin(uTime*.9+p.x*.02)*uSwell; } vK=k; p.z*=mix(1.,uFlat,step(uFlat,.999)); vP=p; vN=normalize(n); p.z-=bend(p.xy); if(uFlip>.5) p.z=2.*uTide-p.z; gl_Position=see(p); }`;
export const THING_FS = HEAD + GROUND + SHADE + `
in vec3 vP,vN,vC; flat in float vK; in float vS; out vec4 o; uniform float uFlip,uKind,uMan;
void main(){
  if(uFlip>.5&&vP.z<uTide) discard; vec3 e=(uFlip>.5?vec3(uEye.xy,2.*uTide-uEye.z):uEye)-vP; float t=length(e), px=t*uPx; vec3 v=e/t, n=normalize(vN); if(dot(n,v)<0.) n=-n; vec3 a=vC, glow=vec3(0.), side=normalize(vec3(-n.y,n.x,1e-4)); float u=dot(vP,side), gl=0., wetz=1.-smoothstep(uWet,uWet+.25,vP.z), leaf=0.; int k=int(vK+.5);
  if(k==1||k==11){ bool tower=k==11; vec2 cell=tower?vec2(3.4,3.7):vec2(2.9,3.1), q=vec2(u,vP.z)/cell, w=fwidth(q)+.001, f=abs(fract(q)-.5), s=tower?vec2(.44,.36):vec2(.17,.27); float fine=1.-smoothstep(.25,.8,max(w.x,w.y)); float win=smoothstep(s.x+w.x,s.x-w.x,f.x)*smoothstep(s.y+w.y,s.y-w.y,f.y); win=mix(s.x*s.y*4.,win,fine)*(1.-smoothstep(.5,.7,abs(n.z)));
    float id=hash(floor(q)+floor(n.xy*3.)*17.), on=step(id,.34); vec3 pane=mix(vec3(.035,.045,.055),vec3(.09,.12,.15),id); a=mix(a*(.93+.1*noise(vec2(u,vP.z)*.4)),tower?a*.35:pane,win); if(tower) gl=win*.7; else gl=win*.35; glow=win*mix(.34,on,fine)*mix(vec3(1.,.66,.30),vec3(1.,.86,.62),hash(floor(q)+4.))*uLamps*(tower?.55:.8); if(k==1&&fine>0.&&!tower){ float fr=smoothstep(s.x+.05,s.x+.03,f.x)*smoothstep(s.y+.045,s.y+.03,f.y); a=mix(a,vC*1.08+.05,(fr-min(fr,smoothstep(s.x+w.x,s.x-w.x,f.x)*smoothstep(s.y+w.y,s.y-w.y,f.y)))*fine*(1.-smoothstep(.5,.7,abs(n.z)))); } }
  else if(k==2){ float g=noise(vP.xy*3.+vP.z*2.3), g2=noise(vP.xz*11.+vP.y*7.); a*=.62+.55*g+.35*(g2-.5)*exp(-px*8.); leaf=1.; }
  else if(k==3){ float r=fract((abs(n.z)<.98?dot(vP,normalize(cross(n,side))):vP.x)*2.4); a*=.80+.3*smoothstep(.1,.5,r)*exp(-px*3.)+.12*noise(vP.xy*2.); gl=.08; }
  else if(k==4||k==9){ float th=atan(vN.y,vN.x), g=fbm(vec2(th*3.+vP.x*2.,vP.z*.9)), hi=uTideHi+.12*(noise(vec2(th*2.,vP.x*3.))-.5), w=1.-smoothstep(hi-.08,hi+.08,vP.z); a*=.70+.6*g; vec3 weed=mix(vec3(.022,.030,.012),vec3(.075,.080,.030),noise(vec2(th*5.+vP.x,vP.z*5.))); float barn=smoothstep(.50,.72,noise(vec2(th*9.+vP.y*3.,vP.z*11.))); float up=(vP.z-uTideLo)/(uTideHi-uTideLo); weed=mix(weed,vec3(.40,.39,.35),barn*.55*smoothstep(.35,.7,up)*(1.-smoothstep(.85,1.,up))); a=mix(a,weed,w*.92*(uTideHi>.4?1.:.35)); a*=1.-.35*wetz; gl=wetz*.12;
    if(k==9){ float m=abs(vP.z-floor(vP.z+.5)), ww=fwidth(vP.z)+.002; float ring=1.-smoothstep(.030,.030+ww,m); a=mix(a,vec3(.86,.85,.80),ring*.94*(abs(vN.z)<.5?1.:0.)); } }
  else if(k==5){ a=vC; glow=vC*uLamps*2.6; }
  else if(k==6){ vec2 q=vec2(u*.8,vP.z*.8); a*=.93+.1*smoothstep(.0,.12,abs(fract(q.x+q.y)-.5))*exp(-px*2.); gl=.30; }
  else if(k==7){ vec2 q=vec2(u*.9+floor(vP.z*1.6)*.5,vP.z*1.6), f=abs(fract(q)-.5); if(abs(n.z)>.7){ q=vP.xy*.9; f=abs(fract(q)-.5); } float j=smoothstep(.5,.46,max(f.x,f.y)); a*=(.86+.2*hash(floor(q)+3.))*mix(1.,.72+.28*j,exp(-px*5.))*(.88+.24*noise(vP.xy*.3+vP.z*.2)); }
  else if(k==13){ vec2 q=vec2(u*.45+floor(vP.z*.9)*.5,vP.z*.9), f=abs(fract(q)-.5); float j=smoothstep(.5,.47,max(f.x,f.y)); a*=(.80+.28*hash(floor(q)+5.))*mix(1.,.7+.3*j,exp(-px*3.)); float st=fbm(vec2(u*.6,vP.z*.25)); a*=.74+.45*st; a=mix(a,a*vec3(.45,.47,.38),1.-smoothstep(uTideHi+.6,uTideHi+1.7,vP.z+st)); }
  else if(k==10){ float g=fbm(vP.xy*2.1+vP.z*1.7), g2=noise(vP.xy*14.+vP.z*9.); a*=.62+.65*g+.25*(g2-.5)*exp(-px*20.); if(uKind>1.5&&uKind<4.){ float w=1.-smoothstep(uTideHi-.9,uTideHi-.1,vP.z+.5*g); vec3 weed=mix(vec3(.030,.034,.010),vec3(.115,.095,.026),noise(vP.xy*6.+vP.z*4.)); a=mix(a,weed,w*smoothstep(.25,.7,n.z)*.95); } a*=1.-.42*wetz; gl=wetz*.10; }
  else if(k==12) a*=.78+.4*noise(vec2(atan(vN.y,vN.x)*2.,vP.z*4.));
  float sh=uMan>.5?shadow(vP+uKeyL*2.2,uKeyL):shadow(vP,n); vec3 c;
  if(leaf>.5){ float w=dot(n,uKeyL); c=a*(irr(n)+uKeyC*(max(w,0.)*.85+max(-w,0.)*.30*vec3(1.1,1.2,.5)+.10)*sh); } else c=lit(n,a,sh);
  if(uMan>.5){ float rim=pow(1.-max(dot(n,v),0.),3.); c*=.55+.45*sat(vP.z*0.+1.); c+=rim*min(sky(reflect(-v,n)),uAmb*5.)*.10; }
  if(gl>0.){ vec3 r=reflect(-v,n); float F=.04+.96*pow(1.-max(dot(n,v),0.),5.); c+=gl*F*min(sky(vec3(r.xy,abs(r.z))),uAmb*6.)*1.6+gl*uKeyC*min(glint(v,n,uKeyL,.012),14.)*sh; }
  c+=glow; o=vec4(haze(c,t,vP.z),uFlip-.001*sat(glow.r*6.)); }`;
export const CAST_FS = `#version 300 es
precision highp float; void main(){}`;
export const CAST_VS = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=2) in vec4 aC; layout(location=3) in vec4 aI; layout(location=4) in vec2 aJ; uniform mat4 uSh; uniform float uTree,uTide; uniform vec4 uAt;
void main(){ vec3 p=aP; if(uTree>.5){ float c=cos(aJ.x),s=sin(aJ.x); p*=aI.w; p.xy=mat2(c,s,-s,c)*p.xy; p+=aI.xyz; } if(uAt.w!=0.){ float c=cos(uAt.w),s=sin(uAt.w); p.xy=mat2(c,s,-s,c)*p.xy; p+=uAt.xyz; } if(uTree<.5&&floor(aC.a*255.+.5)>63.5) p.z+=uTide; gl_Position=uSh*vec4(p,1.); }`;

// ---------- the sea near the beach ----------
const WAVES = `
uniform sampler2D tH0,tH1; uniform float uSlope;
float bed(vec2 p){ float m=max(abs(p.x),abs(p.y)); float a=textureLod(tH0,vec2(.5+p.x/512.,.5-p.y/512.),0.).r; if(m<235.) return a; float b=textureLod(tH1,vec2(.5+p.x/4096.,.5-p.y/4096.),0.).r; b=mix(b,-25.,smoothstep(1700.,2000.,m)); return mix(a,b,smoothstep(235.,252.,m)); }
// long low waves that steepen as the water gets shallow, and break: x is height, y how much of it is foam
vec2 swell(vec2 p,float dep){ if(dep<-1.) return vec2(0.); float run=dep/uSlope, wob=2.2*noise(p*.028)+.7*noise(p*.11+5.), T=5.4, L=15.; float ph=(sqrt(max(run,0.)+3.)*6.2+wob*2.)/L+uTime/T, f=fract(ph), set=.55+.75*noise(vec2(floor(ph)*3.7,dot(p,vec2(.011,.017)))); float crest=exp(-pow((f-.5)/.085,2.))+.35*exp(-pow((f-.5)/.24,2.))-.18;
  float A=uSwell*set, shoal=smoothstep(-.02,.35,dep)*mix(1.25,.5,smoothstep(1.,6.,dep)), brk=smoothstep(1.5,.85,dep/max(A*1.9,.02))*smoothstep(-.05,.10,dep); float z=A*.72*crest*shoal; float front=smoothstep(.40,.52,f)*(1.-smoothstep(.54,.86,f)); return vec2(z,brk*front*smoothstep(.35,.75,set)); }
`;
export const SEA_VS = VHEAD + NOISE + PROJ + WAVES + `
layout(location=0) in vec3 aP; out vec3 vP; out float vD;
void main(){ vec3 p=vec3(aP.xy,uTide); float r=length(p.xy); vD=uTide-bed(p.xy); if(r<420.){ float far=1.-smoothstep(160.,420.,r); p.z+=(swell(p.xy,vD).x+.05*uSwell*sin(uTime*1.1+dot(p.xy,vec2(.21,.13))))*far*smoothstep(-.15,.15,vD); } vP=p; p.z-=bend(p.xy); gl_Position=see(p); }`;
export const SEA_FS = HEAD + GROUND + SHADE + `uniform float uSwell;` + WAVES + `
in vec3 vP; in float vD; out vec4 o; uniform sampler2D tMir; uniform vec2 uRes; uniform vec3 uDie,uBack,uSandC; uniform float uWind,uMirOn,uFade;
vec3 waveN(vec2 p,float px,vec3 l,out float rest){ vec2 lh=normalize(l.xy); float st=1./max(-l.z,.004); vec2 g=vec2(0.); rest=0.; float lam=11.; vec2 wp=p+vec2(fbm(p*.09),fbm(p*.09+4.))*4.;
  for(int i=0;i<13;i++){ float r1=hash(vec2(float(i),9.)),r2=hash(vec2(float(i),4.)), th=1.3+(r1-.5)*(lam>5.?1.4:3.4); vec2 k=vec2(cos(th),sin(th)); float ka=dot(k,lh), w=smoothstep(1.6,5.,lam/(px*sqrt(1.+ka*ka*st*st*.6))); float gate=.25+1.5*noise(p/lam*.33+r2*19.), sl=.034*uWind*(lam>5.?.45:1.)*gate, ph=dot(k,wp)*2.*PI/lam+uTime*sqrt(9.81*2.*PI/lam)+r2*6.28, s=cos(ph);
    g+=k*sl*(s+.35*s*abs(s))*w; rest+=sl*sl*.5*(1.-w*w); lam*=.74; } rest+=.0010; return normalize(vec3(-g,1.)); }
void main(){
  vec3 e=uEye-vP; float t=length(e), px=t*uPx; vec3 v=e/t; float dep=uTide-bed(vP.xy); vec2 sw=swell(vP.xy,dep); float r=length(vP.xy); if(dep<-1.2||fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=uFade*(1.-smoothstep(2.1e4,2.53e4,r))) discard;
  float rest; vec3 n=waveN(vP.xy,px,-v,rest); float calm=smoothstep(.0,.7,dep); n=normalize(mix(vec3(0.,0.,1.),n,calm*.75+.25)); rest*=mix(.4,1.,calm);
  if(r<420.&&px<.6){ float h=.25+px; vec2 a=vP.xy+vec2(h,0.),b=vP.xy+vec2(0.,h); float z=swell(vP.xy,dep).x, zx=swell(a,uTide-bed(a)).x, zy=swell(b,uTide-bed(b)).x; n=normalize(n-vec3(zx-z,zy-z,0.)/h*(1.-smoothstep(160.,420.,r))); }
  float nv=max(dot(n,v),0.), F=min(.02+.98*pow(1.-max(nv,sqrt(rest)*.5),5.),.78); vec3 rf=vec3(0.); { float sg=sqrt(rest)*1.5; vec3 vh=normalize(vec3(-v.xy,0.)); for(int i=0;i<3;i++){ vec3 nn=normalize(n-vh*(float(i)-1.)*.8*sg), q=reflect(-v,nn); q.z=abs(q.z)+.004; rf+=min(sky(normalize(q)),uAmb*7.); } rf/=3.; }
  if(uMirOn>0.){ vec2 s=gl_FragCoord.xy/uRes; vec2 d=n.xy; vec3 q=vec3(0.); float w=0.; for(int i=0;i<3;i++){ float j=(float(i)-1.); vec4 m=textureLod(tMir,s+vec2(d.x*.10+j*.002,-abs(d.y)*.16-j*sqrt(rest)*.35*(1.-smoothstep(0.,.5,nv))),0.); q+=m.rgb*m.a; w+=m.a; } w/=3.; rf=mix(rf,q/3./max(w,.01),w*.92*uMirOn); }
  vec3 down=uAmb+uKeyC*max(uKeyL.z,0.)*.8; vec3 thru=exp(-uDie*max(dep,0.)*(1.+1./max(v.z*.6+.4,.3))); float stir=smoothstep(2.2,.2,dep)*smoothstep(.02,.4,uSwell); vec3 back=mix(uBack*mix(vec3(1.),vec3(.7,.72,1.15),smoothstep(150.,1200.,r)),uSandC*.35,stir*.45); float cau=1.+.5*(pow(noise(vP.xy*1.3+uTime*.25)*noise(vP.xy*1.9-uTime*.2)*2.4,2.)-.35)*exp(-px*9.)*smoothstep(.05,.5,dep)*sat(uKeyC.g/(uAmb.g+.001)*.3);
  vec3 body=(back*(1.-thru)+uSandC*cau*thru)*down; float sh=t<900.?shadow(vP,vec3(0.,0.,1.)):1.; vec3 c=mix(body*mix(.72,1.,sh),rf,F);
  { vec3 g=uKeyC*glint(v,n,uKeyL,rest+.0004)*sh; float m=max(g.r,max(g.g,g.b)); c+=g/(1.+m*.30); }
  // foam: the broken front of each wave, the lace it leaves behind, and the edge that slides up the sand
  float lace=smoothstep(.46,.70,fbm(vP.xy*vec2(1.7,2.1)+vec2(0.,uTime*.05))*.72+noise(vP.xy*7.)*.32), swash=(1.-smoothstep(.015,.085,dep+sw.x))*smoothstep(.02,.12,uSwell), foam=sat(sw.y*(.55+.75*lace)+smoothstep(1.2,.1,dep)*lace*.42*smoothstep(.12,.4,uSwell)+swash*.65*smoothstep(.3,.6,noise(vP.xy*4.)));
  float far=smoothstep(150.,700.,r); foam=mix(foam,smoothstep(1.6,.7,dep)*step(.3,dep)*.55*smoothstep(.35,.62,fbm(vP.xy*.05+uTime*.02)),far); vec3 white=(uAmb*1.0+uKeyC*max(uKeyL.z*.6+.25,0.)*sh)*.80; c=mix(c,white,foam*.92);
  float edge=smoothstep(-.02,.05,vP.z-bed(vP.xy)); if(edge<=.0) discard; o=vec4(haze(c,t,0.),0.); }`;

// ---------- stars, and from light to screen ----------
export const STAR_VS = `#version 300 es
layout(location=0) in vec3 aD; layout(location=1) in float aM; layout(location=2) in float aB; uniform mat3 uCam,uTurn; uniform float uTan,uAsp,uDot; uniform vec2 uShift; out vec3 vC;
void main(){ vec3 p=(uTurn*normalize(aD))*uCam; vec2 q=p.xy/-p.z/uTan/vec2(uAsp,1.)+uShift; gl_Position=p.z<0.?vec4(q,.9999,1.):vec4(9.,9.,9.,1.); float m=aM/20.,f=pow(10.,-.4*m); gl_PointSize=clamp(1.2*pow(f,.24)+.85,1.,4.6)*uDot*1.7; float t=clamp(aB/100.-.4,-.3,1.7); vC=mix(vec3(.72,.82,1.),vec3(1.,.82,.62),clamp((t+.1)/1.5,0.,1.))*pow(f,.50); }`;
export const STAR_FS = `#version 300 es
precision highp float; in vec3 vC; uniform float uB; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(vC*uB*exp(-r*r*4.5),0.); }`;
export const BLUR_FS = `#version 300 es
precision highp float; uniform sampler2D tA; uniform vec2 uRes,uDir; uniform float uCut; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec3 s=vec3(0.); float w=0.; for(int i=-8;i<=8;i++){ float k=exp(-float(i*i)/22.); vec3 c=texture(tA,u+uDir*float(i)/uRes).rgb; if(uCut>0.) c=min(max(c-uCut,0.),vec3(40.)); s+=k*c; w+=k; } o=vec4(s/w,1.); }`;
export const POST_FS = `#version 300 es
precision highp float; uniform sampler2D tA,tB,tC; uniform vec4 uBox; uniform vec2 uCrop; uniform float uBloom,uNight,uRound; out vec4 o;
vec3 tone(vec3 x){ x=max(x,0.); return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 k=(gl_FragCoord.xy-uBox.xy)/uBox.zw; if(uRound>.5&&length(k-.5)>.5) discard; vec2 u=k*uCrop; vec4 A=texture(tA,u); vec3 c=A.rgb+uBloom*(texture(tB,k).rgb*.6+texture(tC,k).rgb*.4); float l=dot(c,vec3(.25,.6,.15)); c=mix(c,l*vec3(.60,.82,1.32),uNight*(1.-smoothstep(.45,1.3,l))*(1.-clamp(-A.a*1000.,0.,1.))*(1.-smoothstep(1.3,2.4,c.r/max(c.b,.02))*smoothstep(.22,.5,l)*.9)); c=tone(c*.8); c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy)-.5)/255.*1.6; o=vec4(c,1.); }`;
