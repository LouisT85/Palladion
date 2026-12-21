/*
 * ═══════════════════════════ LES SHADERS ═══════════════════════════
 *
 * Toute la matière du village est ici : aucune texture n'est chargée. Joints de
 * pierre, tuiles canal, veines du marbre et vagues sont calculés par pixel.
 */

const BRUIT = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// table de hasard tirée au lancement (voir moteur.ts) : une lecture au lieu de quatre hachages
uniform sampler2D uBruit;
float bruit(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(uBruit,(i+f+.5)/256.,0.).r; }
float fbm(vec2 p){ return .5*bruit(p)+.25*bruit(p*2.03+vec2(17.1,9.7))+.125*bruit(p*4.12+vec2(51.8,29.4))+.0625*bruit(p*8.37+vec2(122.3,69.4)); }
`

/** ciel analytique, partagé par le fond, la brume et les reflets de l'eau */
const CIEL = /* glsl */ `
uniform vec3 uSoleil;      // direction de l'astre qui éclaire
uniform vec3 uSoleilCol;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNuit;
uniform float uCouvert;    // 0 ciel clair → 1 plafond bas
vec3 cielBase(vec3 d){
  float h=clamp(d.y,0.,1.);
  vec3 c=mix(uHorizon,uZenith,1.-pow(1.-h,3.2));
  float s=max(dot(d,uSoleil),0.);
  c+=uSoleilCol*(pow(s,6.)*.07+pow(s,48.)*.12)*(1.-uCouvert*.8)*(1.-uNuit*.75);
  return c;
}
`

const DEPLACEMENT = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNor;
layout(location=2) in vec4 aCol;
layout(location=3) in vec2 aUv;
layout(location=4) in vec4 aMat;
layout(location=5) in vec4 iPos;   // xyz, lacet
layout(location=6) in vec4 iCol;   // teinte rvb, échelle
layout(location=7) in vec4 iAnim;  // phase, marche, geste, chute
uniform float uT;
uniform vec4 uMod;                 // étirement vertical, coupe, vent, -
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }

// ── les gestes de guerre : voir COMBAT et OS_G dans engins.ts ──
// d, g : épaules ; cd, cg : coudes ; l : lance (0 droite, 1,5 couchée) ; b : bouclier
// (0 au bras, 1 devant, 2 dessus, -1 au dos) ; pl, tw : buste penché, tourné ; av : fente ; ec : jambes
struct Pose{ float d,cd,g,cg,l,b,pl,tw,av,ec; };
Pose meler(Pose a, Pose b, float t){ return Pose(mix(a.d,b.d,t),mix(a.cd,b.cd,t),mix(a.g,b.g,t),mix(a.cg,b.cg,t),mix(a.l,b.l,t),mix(a.b,b.b,t),mix(a.pl,b.pl,t),mix(a.tw,b.tw,t),mix(a.av,b.av,t),mix(a.ec,b.ec,t)); }
// un coup : on arme lentement (-1), il part d'un trait (+1 à mi-course), on revient en garde
float coup(float u){ return u<.4?-smoothstep(0.,.36,u):u<.52?mix(-1.,1.,smoothstep(.4,.52,u)):1.-smoothstep(.62,1.,u); }
Pose guerre(int k, float u, float ph, Pose repos){
  Pose garde=Pose(.28,-.75,-.6,-1.1,1.42,1.,.08,.25,0.,.3);
  Pose q=garde; float c=coup(u), a=max(-c,0.), v=max(c,0.);
  if(k==4){ q.d+=.6*a-1.45*v; q.cd+=-.35*a+.62*v; q.tw+=.2*a-.65*v; q.pl+=-.08*a+.2*v; q.av=-.05*a+.17*v; q.ec+=.25*v; }
  else if(k==5){ q.d=-.45-2.*a-.45*v; q.cd=-.9-.1*a+.7*v; q.tw+=-.1*a-.55*v; q.pl+=-.12*a+.26*v; q.av=.14*v; q.ec+=.2*v; }
  else if(k==6){ // l'archer s'efface, bande jusqu'à la poitrine, tient, lâche
    float m=smoothstep(0.,.22,u)*(1.-smoothstep(.86,1.,u)), t=smoothstep(.16,.58,u);
    q=meler(repos,Pose(mix(-1.4,.75,t),mix(-.05,-2.5,t),-1.5,-.04,0.,0.,-.02,.95,0.,.34),m);
  }
  else if(k==7){ float r=sin(3.1416*u); q.b=1.2; q.pl=-.3*r; q.tw+=.3*r; q.av=-.2*r; q.g-=.35*r; q.ec+=.2*r; }
  else if(k==8) q=meler(repos,garde,u);
  else if(k==9){ float m=smoothstep(0.,.2,u)*(1.-smoothstep(.86,1.,u)); q=meler(repos,Pose(u>.72?-1.5:-2.75,-.25,-.7,-.4,0.,0.,u>.72?.25:-.05,u>.72?-.4:.3,0.,.4),m); }
  else if(k==10) q=Pose(-1.12,-.35,-1.12,-.35,0.,0.,.4,0.,0.,.25);
  else if(k==11) q=meler(garde,Pose(.1,-.5,-2.3,-.6,.12,2.,.12,.1,0.,.36),u);
  else if(k==12) q=Pose(-2.45+.4*sin(ph),-.35,-2.45-.4*sin(ph),-.35,.25,-1.,.06,0.,0.,0.);
  else if(k==13) q=Pose(-2.7+.3*sin(uT*7.+iAnim.x),-.1,-.3,-.4,.1,.35,-.08,0.,0.,.2);
  else if(k==14){ q.d=-1.5+.7*a-.85*v; q.cd=-.9-.5*a+.8*v; q.l=.62; q.b=1.65; q.g=-1.7; q.pl=-.04+.1*v; q.av=.1*v; }
  return q;
}
void plier(inout vec3 p, inout vec3 n, float a, float e){
  float w=smoothstep(.73,.65,p.y);
  p.yz=rot(e*w)*(p.yz-vec2(.69,.012))+vec2(.69-.86,.012); p.yz=rot(a)*p.yz; p.y+=.86; n.yz=rot(a+e*w)*n.yz;
}
void buste(inout vec3 p, inout vec3 n, Pose q, float w){
  p.y-=.55; p.yz=rot(q.pl*w)*p.yz; p.y+=.55; n.yz=rot(q.pl*w)*n.yz;
  mat2 r=rot(-q.tw*w); p.xz=r*p.xz; n.xz=r*n.xz; p.z+=q.av*w;
}
vec3 poing(float s, float a, float e, Pose q){ vec3 p=vec3(s*.212,.516,.085), n=vec3(0,1,0); plier(p,n,a,e); buste(p,n,q,1.); return p; }
float brasAncien(float s, float ph){
  float g=iAnim.z;
  if(g<-.5) return -1.05+.04*sin(ph);
  if(g>2.5) return -1.05+.42*sin(uT*3.6+iAnim.x);
  if(g>1.5) return -1.25-1.15*sin(uT*3.4+iAnim.x);
  return s*sin(ph)*.55*iAnim.y-(s>0.?g*(1.1+.9*sin(uT*6.+iAnim.x)):0.);
}
/** tout ce qui porte une arme, et les engins ; rend faux si le geste de paix suffit */
bool guerrier(int os, float ph, inout vec3 p, inout vec3 n){
  float g=iAnim.z;
  if(g<3.5&&os<9) return false;
  if(os==15){ // la roue tourne autour de son essieu, inscrit dans le sommet
    vec2 c=vec2(.34,aCol.a*6.-4.); p.yz=rot(-ph)*(p.yz-c)+c; n.yz=rot(-ph)*n.yz; return true; }
  if(os==16){ float c=coup(clamp(-g-2.,0.,1.))*aCol.a; p.z+=c*.5; p.y+=c*c*.07; return true; }
  if(os==18){ p.yz=rot(-iAnim.y)*p.yz; n.yz=rot(-iAnim.y)*n.yz; return true; }
  int k=int(g); float u=fract(g), s=sin(ph)*iAnim.y;
  Pose repos=Pose(brasAncien(1.,ph),0.,brasAncien(-1.,ph),0.,0.,0.,0.,0.,0.,0.);
  Pose q=repos; if(g>3.5) q=guerre(k,u,ph,repos);
  if(os==1||os==2||os==7||os==8){
    float c=os==1||os==7?1.:-1.;
    float a=k==12?-.55+.5*c*sin(ph):c*s*.75-c*q.ec*(1.-min(1.,iAnim.y));
    // le genou plie quand la jambe revient de derrière, ou quand elle cherche l'échelon
    float e=k==12?.55-.5*c*sin(ph):max(0.,c*cos(ph)*-.9+.25)*min(1.,iAnim.y)*.95;
    float w=smoothstep(.32,.24,p.y);
    p.yz=rot(e*w)*(p.yz-vec2(.28,0.))+vec2(.28-.5,0.); p.yz=rot(a)*p.yz; p.y+=.5-.05*q.ec*(1.-min(1.,iAnim.y)); n.yz=rot(a+e*w)*n.yz;
    return true; }
  if(os==3){ plier(p,n,q.g,q.cg); buste(p,n,q,1.); return true; }
  if(os==4){ plier(p,n,q.d,q.cd); buste(p,n,q,1.); return true; }
  if(os==0){ // la tête reste vers l'ennemi quand les épaules tournent
    float w=smoothstep(.5,.72,p.y), t=q.tw; q.tw*=1.-.85*smoothstep(.96,1.02,p.y); buste(p,n,q,w); q.tw=t; return true; }
  if(os==14){ float w=clamp((.94-p.y)/.74,0.,1.); buste(p,n,q,1.);
    p.z-=w*w*(.05+.3*min(1.3,iAnim.y))+w*.05*sin(uT*5.+p.y*9.+iAnim.x); p.y+=w*w*.16*min(1.3,iAnim.y); p.x+=w*.03*sin(uT*3.7+p.y*6.+iAnim.x); return true; }
  vec3 hd=poing(1.,q.d,q.cd,q);
  if(os==13){ // la prise glisse vers l'arrière à mesure que la lance se couche
    vec3 v=p-vec3(.212,.516,.085); v.y-=.32*clamp(q.l/1.42,0.,1.); v.yz=rot(q.l)*v.yz; n.yz=rot(q.l)*n.yz; p=hd+v; return true; }
  if(os==17){ vec3 v=p-vec3(.212,.516,.085);
    if(k==9&&u>.12&&u<.72){ float t=uT*15.+iAnim.x; vec3 d=vec3(cos(t),-.12,sin(t)); v=d*-v.y+vec3(v.x,v.z,0.); }
    p=hd+v; return true; }
  if(os==12){
    float av=max(q.b-1.,0.), ba=clamp(q.b,-1.,1.);
    vec3 c0=vec3(-.27,.62,.06), c=c0, z=vec3(0,1,0); plier(c,z,q.g,q.cg); buste(c,z,q,1.);
    vec3 v=p-c0; mat2 r=rot(-1.5708*ba); v.xz=r*v.xz; n.xz=r*n.xz; mat2 h=rot(-1.2*av); v.yz=h*v.yz; n.yz=h*n.yz;
    vec3 but=ba<0.?vec3(0.,.74,-.2):mix(vec3(-.09,.76,.3+q.av),vec3(-.03,1.3,.12+q.av),av);
    p=mix(c,but,abs(ba))+v; return true; }
  // l'arc reste droit et pointé, quoi que fasse l'épaule
  vec3 hg=poing(-1.,q.g,q.cg,q), o=vec3(-.212,.516,.085);
  float bande=k==6?smoothstep(.16,.3,u)*step(u,.72):0.;
  vec3 encoche=mix(hg+vec3(0.,0.,-.09),hd,bande);
  if(os==9){ p=hg+p-o; return true; }
  if(os==10){ float w=1.-abs(p.y-o.y)/.35; vec3 v=p-o; p=hg+mix(v,vec3(v.x*.2,0.,0.)+encoche-hg,clamp(w,0.,1.)*step(.001,bande)); return true; }
  if(os==11){ // la flèche encochée ne paraît qu'une fois la main à la corde
    vec3 d=normalize(hg+vec3(0.,.03,.02)-encoche); vec3 e=normalize(cross(vec3(0,1,0),d)); vec3 f=cross(d,e);
    p=encoche+(e*p.x+f*p.y+d*p.z)*step(.02,bande); n=e*n.x+f*n.y+d*n.z; return true; }
  return true;
}
void placer(out vec3 P, out vec3 N){
  vec3 p=aPos; vec3 n=aNor.xyz;
  int os=int(aMat.y+.5); int mat=int(aMat.x+.5);
  float ph=uT*7.5*(.4+iAnim.y)+iAnim.x;
  bool arme=guerrier(os,ph,p,n);
  if(!arme&&os>0){
    float a=0., piv=0.;
    if(os==1){ a=sin(ph)*.75*iAnim.y; piv=.5; }
    if(os==2){ a=-sin(ph)*.75*iAnim.y; piv=.5; }
    // sous une robe longue, la foulée est courte
    if(os==7){ a=sin(ph)*.3*iAnim.y; piv=.5; }
    if(os==8){ a=-sin(ph)*.3*iAnim.y; piv=.5; }
    // les gestes : voir GESTE dans travail.ts
    if(os==3||os==4){
      piv=.86; float g=iAnim.z, bal=sin(ph)*.55*iAnim.y*(os==4?1.:-1.);
      if(g<-.5) a=-1.05+.04*sin(ph);
      else if(g>2.5) a=-1.05+.42*sin(uT*3.6+iAnim.x);
      else if(g>1.5) a=-1.25-1.15*sin(uT*3.4+iAnim.x);
      else a=bal-(os==4?g*(1.1+.9*sin(uT*6.+iAnim.x)):0.);
    }
    if(os<=4||os>=7){ p.y-=piv; p.yz=rot(a)*p.yz; n.yz=rot(a)*n.yz; p.y+=piv; }
    else { float b=sin(uT*(5.+iAnim.y)+iAnim.x)*.6*(os==5?1.:-1.); p.xy=rot(b)*p.xy; n.xy=rot(b)*n.xy; }
  }
  if(!arme&&iAnim.z>1.5&&(os==0||os==3||os==4)){ // le buste accompagne l'effort
    float pl=(iAnim.z>2.5?.16+.13*sin(uT*3.6+iAnim.x):.2+.2*sin(uT*3.4+iAnim.x+.5))*smoothstep(.5,.72,p.y);
    p.y-=.55; p.yz=rot(pl)*p.yz; n.yz=rot(pl)*n.yz; p.y+=.55;
  }
  if(iAnim.w>0.){ // la chute : à la renverse, face contre terre, ou sur un flanc
    int v=int(iAnim.w*.5); float u=iAnim.w-2.*float(v);
    // les bras s'ouvrent, l'arme roule avec la main
    float cote=os==3||os==12?-1.:os==4||os==13||os==17?1.:0.;
    if(cote!=0.&&v>0){ mat2 r=rot(cote*u*(v==1?1.1:.6)); p.xy=r*(p.xy-vec2(cote*.15,.86))+vec2(cote*.15,.86); n.xy=r*n.xy; }
    if(v<2){ float a=(v==0?-1.5:1.5)*u; p.yz=rot(a)*p.yz; n.yz=rot(a)*n.yz; p.y+=u*(v==0?.12:.14); }
    else { float a=(v==2?1.6:-1.6)*u; p.xy=rot(a)*p.xy; n.xy=rot(a)*n.xy; p.y+=u*.15; }
  }
  if(os!=18) p.y-=.5*(1.-cos(sin(ph)*.65*iAnim.y)); // jambes ouvertes, le corps descend : le pied reste au sol
  p.y*=uMod.x;
  p*=iCol.w;
  mat2 r=rot(-iPos.w);
  p.xz=r*p.xz; n.xz=r*n.xz;
  p+=iPos.xyz;
  if(mat==7||mat==16){
    float k=aCol.a*uMod.z;
    p.x+=k*(sin(uT*1.7+p.x*.35+p.z*.21)*.16+sin(uT*4.3+p.z*1.7+p.y*2.)*.05);
    p.z+=k*sin(uT*1.3+p.z*.3+p.x*.4)*.09;
  }
  if(mat==9){ float k=aCol.a; p.z+=k*sin(uT*3.2+p.x*1.6+p.y*1.1)*.16*uMod.z; p.x+=k*sin(uT*2.6+p.y*1.5)*.06; }
  P=p; N=n;
}
`

export const VS_SCENE = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP;
${DEPLACEMENT}
out vec3 vP; out vec3 vN; out vec4 vC; out vec2 vUv; out vec3 vTeinte; flat out int vMat; out float vPh;
void main(){
  vec3 P,N; placer(P,N);
  vP=P; vN=N; vC=aCol; vUv=aUv; vMat=int(aMat.x+.5); vTeinte=iCol.rgb; vPh=iAnim.x;
  gl_Position=uVP*vec4(P,1.);
}`

export const VS_OMBRE = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP;
${DEPLACEMENT}
out vec3 vP; out vec2 vUv; flat out int vMat;
void main(){ vec3 P,N; placer(P,N); vP=P; vUv=aUv; vMat=int(aMat.x+.5); gl_Position=uVP*vec4(P,1.); }`

const FEUILLE = /* glsl */ `
// un rameau : neuf folioles alternées le long d'une tige, dans le carré [-1,1]²
float feuille(vec2 q){
  float m=0.;
  for(int i=0;i<9;i++){
    float s=i%2==0?1.:-1.; float y=-.82+float(i)*.19; vec2 d=i==8?vec2(0,1):normalize(vec2(s*.85,.6));
    vec2 c=q-vec2(0.,y)-d*.34; vec2 l=vec2(dot(c,d),dot(c,vec2(-d.y,d.x)));
    m=max(m,1.-length(l/vec2(.36,.15)));
  }
  return m;
}
`

export const FS_OMBRE = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec2 vUv; flat in int vMat; uniform vec4 uMod;
${FEUILLE}
void main(){ if(vP.y>uMod.y||vMat==10) discard; if(vMat==7&&feuille(vUv)<.02) discard; }`

export const FS_SCENE = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec4 vC; in vec2 vUv; in vec3 vTeinte; flat in int vMat; in float vPh;
out vec4 o;
uniform vec3 uOeil;
uniform vec4 uMod;
uniform float uT;
uniform mat4 uVPOmbre;
uniform sampler2DShadow uOmbre;
uniform sampler2D uSol;        // r chemins, g dallage, b usure et ombre de contact, a labours
uniform vec3 uAmbHaut, uAmbBas;
uniform float uNeige, uMouille, uBrume, uSec;
uniform float uSurvol;
uniform int uNbFeux;
uniform vec4 uFeux[24];
uniform vec3 uHerbeA, uHerbeB;
${BRUIT}
${CIEL}
${FEUILLE}
float ombre(vec3 P, vec3 N){
  vec4 q=uVPOmbre*vec4(P+N*.09,1.); vec3 c=q.xyz*.5+.5;
  if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))) return 1.;
  vec2 px=1./vec2(textureSize(uOmbre,0));
  float a=h21(gl_FragCoord.xy)*6.283; mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  float s=0.;
  for(int i=0;i<12;i++){
    float t=(float(i)+.5)/12.; float b=float(i)*2.39996;
    s+=textureLod(uOmbre,vec3(c.xy+r*vec2(cos(b),sin(b))*sqrt(t)*1.9*px,c.z-.0006),0.);
  }
  vec2 e=smoothstep(vec2(.5),vec2(.44),abs(c.xy-.5));
  return mix(1.,s/12.,e.x*e.y);
}
// relief : on incline la normale selon la dérivée écran d'une hauteur
vec3 relief(vec3 N, float h, float k){
  vec3 dx=dFdx(vP), dy=dFdy(vP);
  vec3 r1=cross(dy,N), r2=cross(N,dx); float det=dot(dx,r1);
  vec3 g=k*(dFdx(h)*r1+dFdy(h)*r2)/(det+sign(det)*1e-9+(det==0.?1e-9:0.));
  // bornée : une marche de hauteur entre deux pixels donnerait sinon un éclat noir
  float l=length(g); return normalize(N-g*min(1.,.65/max(l,1e-4)));
}
// appareil de pierres : rend (joint, hasard de la pierre)
vec2 blocs(vec2 u, vec2 t){
  u/=t; float l=floor(u.y); u.x+=fract(l*.5)+h21(vec2(l,3.))*.35;
  vec2 i=floor(u), f=fract(u); vec2 b=min(f,1.-f)*t;
  return vec2(smoothstep(.0,.055,min(b.x,b.y)),h21(i+.5));
}
vec3 moellon(vec2 u){
  vec2 i=floor(u), f=fract(u); float d1=9.,d2=9.; float id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y); vec2 r=g+vec2(h21(i+g),h21(i+g+7.7))*.8+.1-f; float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; id=h21(i+g+3.3); } else if(d<d2) d2=d;
  }
  float e=sqrt(d2)-sqrt(d1);
  return vec3(smoothstep(.02,.16,e),id,1.-d1);
}
void main(){
  if(vP.y>uMod.y) discard;
  vec3 V=uOeil-vP; float dist=length(V); V/=dist;
  vec3 N=normalize(vN);
  bool dos=!gl_FrontFacing;
  vec3 A=pow(vC.rgb,vec3(2.2));
  float rug=.9, spec=.04, emis=0., trans=0., ao=1., hr=0.;
  float pres=1.-smoothstep(45.,150.,dist);     // le grain fin s'éteint au loin
  float fin=1.-smoothstep(18.,60.,dist);
  vec2 W=vP.xz;

  if(vMat==1){
    float t=fbm(vUv*.9+4.); A*=.86+.26*t;
    A=mix(A,A*vec3(.72,.63,.5),smoothstep(.62,.0,vP.y)*.45*fbm(vUv*2.6));
    hr=bruit(vUv*7.)*.02*fin;
  } else if(vMat==2){
    vec2 b=blocs(vUv,vec2(1.05,.52)); float g=fbm(vUv*3.1);
    A*=mix(1.,.74+.42*b.y,pres)*(.84+.3*g); A*=mix(1.,mix(.5,1.,b.x),pres);
    A=mix(A,A*vec3(1.1,.98,.8),step(.72,b.y)*.6);
    hr=(b.x*.05+g*.03)*pres;
  } else if(vMat==3){
    vec3 m=moellon(vUv*1.75); A*=mix(1.,(.62+.62*m.y)*mix(.42,1.,m.x),pres);
    A=mix(A,A*vec3(.92,.96,.84),step(.6,m.y)*.7);
    hr=(m.x*.07+m.z*.05)*pres;
  } else if(vMat==4){
    // v court le long de la pente : rangs de tuiles, u : canaux
    float rang=vUv.y/.42; float r=floor(rang); float fr=fract(rang);
    float can=vUv.x/.3; float id=h21(vec2(floor(can),r));
    float cy=abs(sin(can*3.14159));
    A*=mix(1.,.72+.5*id,pres); A*=mix(1.,mix(.5,1.08,cy)*mix(.66,1.,smoothstep(0.,.22,fr)),pres);
    A=mix(A,A*vec3(.8,.8,.72),smoothstep(.55,.75,fbm(vUv*.8))*.5);
    hr=(cy*.09-fr*.05)*pres;
  } else if(vMat==5){
    float pl=vUv.y/.24; float id=h21(vec2(floor(pl),2.)); float g=bruit(vec2(vUv.x*2.2+id*9.,vUv.y*26.));
    float j=smoothstep(0.,.09,min(fract(pl),1.-fract(pl)));
    A*=mix(1.,(.74+.4*id)*(.78+.36*g)*mix(.5,1.,j),pres);
    hr=(j*.03+g*.012)*fin;
  } else if(vMat==6){
    float g=bruit(vec2(vUv.x*24.,vUv.y*2.2)); float l=fract(vUv.y/.55+bruit(vec2(vUv.x*5.,1.))*.35);
    A*=(.6+.62*g)*mix(.72,1.08,l); hr=(g*.05+l*.05)*pres;
  } else if(vMat==7){
    float f=feuille(vUv); if(f<.02) discard;
    A*=.72+.5*h21(floor(vC.rg*255.)+floor(vP.xz*.5))*.5+.35*f; trans=.55; rug=1.; spec=0.;
    if(dot(N,V)<0.) N=normalize(N+V*.6);
  } else if(vMat==8){
    float v=fbm(vUv*1.3+fbm(vUv*2.1)*2.4); A*=.9+.14*smoothstep(.35,.62,v); rug=.45; spec=.05;
  } else if(vMat==9){
    if(dos) N=-N; float s=bruit(vUv*vec2(38.,38.)); A*=.88+.2*s*fin; trans=.3;
  } else if(vMat==10){
    // flamme : panneau qui se tord, blanc au cœur
    vec2 q=vUv; float n=fbm(vec2(q.x*3.+vPh,q.y*2.4-uT*2.6+vPh)); q.x+=(n-.45)*.7*q.y;
    float f=(1.-abs(q.x)*(1.25+q.y*1.5))*(1.05-q.y)-n*.42*q.y; if(f<.12) discard;
    o=vec4(mix(vec3(1.,.2,.02),vec3(1.,.72,.25),smoothstep(.12,.6,f))*(3.5+7.*f),1.); return;
  } else if(vMat==11){
    rug=.32; spec=.75; A*=.8+.35*bruit(vUv*9.);
  } else if(vMat==12||vMat==16){
    vec4 s=vec4(0); vec2 q=W/170.+.5;
    if(all(greaterThan(q,vec2(.003)))&&all(lessThan(q,vec2(.997)))) s=textureLod(uSol,q,clamp(log2(dist*.012),0.,5.));
    float n1=fbm(W*.07), n2=fbm(W*.55+9.), n3=bruit(W*4.);
    vec3 herbe=mix(uHerbeA,uHerbeB,smoothstep(.3,.62,n1*.65+n2*.35));
    if(vMat==16){
      // un brin prend la couleur du sol qui le porte, éclaircie vers la pointe
      A=vTeinte.r>1.5?mix(vec3(.38,.2,.05),vec3(.85,.57,.17),vC.a):mix(herbe,pow(vec3(.66,.54,.37),vec3(2.2))*1.05,smoothstep(.56,.72,fbm(W*.11+31.))*uSec*.75)*mix(.85,1.5,vC.a)*(.85+.3*fract(vPh));
      N=normalize(mix(N,vec3(0,1,0),.75)); trans=.35;
    } else {
      vec3 terre=pow(vec3(.66,.54,.37),vec3(2.2))*(.7+.55*n2+.15*n3*fin);
      herbe*=.76+.4*n2+.14*n3*fin;
      float cailloux=smoothstep(.74,.86,bruit(W*15.))*fin;
      A=mix(herbe,terre,smoothstep(.36,.7,s.r+(n2-.5)*.5));
      A=mix(A,terre*1.35,cailloux*s.r*.7);
      // plaques sèches
      A=mix(A,terre*1.12,smoothstep(.56,.72,fbm(W*.11+31.))*uSec*.75);
      vec2 d=blocs(W*1.,vec2(1.25,.95));
      vec3 dalle=pow(vec3(.76,.71,.6),vec3(2.2))*(.74+.4*d.y)*mix(.5,1.,d.x)*(.85+.3*n2);
      float pave=smoothstep(.35,.6,s.g+(n3-.5)*.12); A=mix(A,dalle,pave);
      float sil=.5+.5*sin(vP.z*7.2); A=mix(A,pow(vec3(.45,.33,.21),vec3(2.2))*(.55+.7*sil),s.a);
      // pente : la roche affleure ; rivage : le sable
      float pente=1.-N.y; float roc=smoothstep(.12,.34,pente+(n2-.5)*.16)*smoothstep(1.,5.,vP.y);
      vec3 pierre=mix(vec3(.12,.115,.1),vec3(.25,.235,.2),fbm(W*.24)*.55+fbm(vec2(W.x*.16,vP.y*.55))*.45);
      A=mix(A,pierre,roc);
      float sable=smoothstep(.0,-.5,vP.y+(n2-.5)*.35); A=mix(A,vec3(.6,.47,.29)*(.8+.3*n2),sable);
      A*=mix(1.,.45,smoothstep(-.42,-.7,vP.y));
      // forêts lointaines, puis neiges de l'Ida
      float loin=smoothstep(3.,12.,vP.y)*(1.-smoothstep(24.,40.,vP.y+n1*12.));
      A=mix(A,uHerbeA*vec3(.5,.62,.5)*(.55+.9*fbm(W*.8)),loin*(1.-roc*.75)*.85);
      float nv=smoothstep(40.,50.,vP.y+n2*16.-pente*14.); A=mix(A,vec3(.86,.9,.96),nv);
      ao=1.-s.b*.55;
      hr=(n2*.12+n3*.035*fin+(d.x*pave*.05)+sil*s.a*.12+cailloux*.012)*pres;
      rug=mix(.95,.4,uMouille*max(s.r,pave));
    }
  } else if(vMat==13){
    float g=fbm(vec2(vP.x+vP.z,vP.y*1.5)*.8)+.5*fbm(W*1.7+vP.y); float st=fract(vP.y*1.35+g*.5);
    A*=.3+.62*g; A=mix(A,A*vec3(1.12,.93,.74),smoothstep(.5,.8,fbm(vec2(vP.x*.5,vP.y*1.3)))); A*=mix(.84,1.,smoothstep(0.,.4,st)*smoothstep(1.,.75,st)); hr=g*.45*pres;
  } else if(vMat==14){
    A=vec3(.03,.025,.02); emis=uNuit*(.7+.3*sin(uT*3.+vP.x*5.+vP.z)); 
  } else if(vMat==15){ A=pow(vTeinte,vec3(2.2))*(.7+.5*vC.r); A*=.9+.2*bruit(vUv*20.); }

  // UNE seule dérivée pour toutes les matières : dans chaque branche, elle
  // obligeait le compilateur Direct3D à tout aplatir, et l'ouverture gelait 6 s
  N=relief(N,hr*(1.-smoothstep(30.,85.,dist)),1.);
  if(dos&&vMat!=9&&vMat!=7&&vMat!=16) N=-N; // un brin d'herbe n'a pas d'envers
  // la neige se pose sur ce qui regarde le ciel, et sur rien d'autre
  if(uNeige>0.&&vMat!=14&&vP.y>-.25){
    float acc=N.y-(vMat==7?.05:.42); float nq=fbm(W*.32+5.);
    float nn=smoothstep(.0,.3,acc+(nq-.55)*.9)*uNeige;
    if(vMat==12){ vec4 s=textureLod(uSol,W/170.+.5,1.); nn*=1.-.85*smoothstep(.3,.7,s.r)*step(abs(W.x),84.); }
    A=mix(A,vec3(.82,.87,.95)*(.92+.1*nq),nn); rug=mix(rug,.75,nn);
  }
  float plat=smoothstep(.5,.95,N.y); A*=1.-uMouille*.32*(.4+.6*plat); 
  if(vMat!=11){ rug=mix(rug,.35,uMouille*.6); spec=mix(spec,.06,uMouille); }

  vec3 L=uSoleil; float nl=dot(N,L);
  float s=nl>-.3||trans>0.?ombre(vP,normalize(vN)*sign(dot(vN,L)+1e-4)):0.;
  if(vMat==7){ s=mix(s,1.,.2); ao=1.35; } // le feuillage laisse filtrer le jour
  vec3 dir=uSoleilCol*s;
  float dif=max(nl,0.);
  vec3 col=A*dir*dif;
  col+=A*dir*trans*max(dot(-V,L)*.5+.25,0.)*(1.-dif)*.55;
  // ciel au-dessus, rebond chaud du sol au-dessous
  float hemi=N.y*.5+.5; vec3 amb=mix(uAmbBas,uAmbHaut,hemi);
  col+=A*amb*ao;
  // l'enduit clair d'en face renvoie un peu de soleil
  col+=A*uSoleilCol*.045*max(dot(N,normalize(vec3(-L.x,.15,-L.z))),0.);
  vec3 H=normalize(L+V); float nh=max(dot(N,H),0.); float e=mix(260.,6.,rug);
  float fr=spec+(1.-spec)*pow(1.-max(dot(N,V),0.),5.)*(1.-rug)*.6;
  col+=dir*dif*fr*pow(nh,e)*(e+8.)*.05*(vMat==11?A*3.:vec3(1));
  if(vMat==11){ vec3 R=reflect(-V,N); col+=A*cielBase(vec3(R.x,abs(R.y),R.z))*.85; }
  for(int i=0;i<uNbFeux;i++){
    vec3 d=uFeux[i].xyz-vP; float q=dot(d,d); float r=uFeux[i].w;
    if(q>r*r*90.) continue;
    float va=.82+.18*sin(uT*9.+float(i)*2.3)*sin(uT*5.3+float(i));
    float at=r*r/(q+.6)*smoothstep(r*r*90.,0.,q);
    col+=A*vec3(1.,.46,.15)*at*va*(max(dot(N,normalize(d)),0.)*.8+.2)*(1.3*uNuit+.1);
  }
  col+=vec3(1.,.5,.16)*emis*1.9;
  col+=vec3(.95,.72,.25)*uSurvol*(.1+.5*pow(1.-max(dot(N,V),0.),3.));
  // perspective aérienne
  float b=1.-exp(-pow(dist*uBrume,1.4)); vec3 dv=normalize(vec3(-V.x,max(-V.y,.0)+.02,-V.z));
  col=mix(col,cielBase(dv),clamp(b,0.,1.));
  o=vec4(col,1.);
}`

export const VS_PLEIN = /* glsl */ `#version 300 es
out vec2 vQ;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vQ=p; gl_Position=vec4(p*2.-1.,1.,1.); }`

export const FS_CIEL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vQ; out vec4 o;
uniform mat4 uInv; uniform vec3 uOeil; uniform float uT; uniform float uEclair;
uniform vec3 uAstre;
${BRUIT}
${CIEL}
void main(){
  vec4 q=uInv*vec4(vQ*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil);
  vec3 c=cielBase(d);
  float s=dot(d,uAstre);
  if(uNuit<.6) c+=uSoleilCol*(smoothstep(.99955,.9997,s)*6.+pow(max(s,0.),900.)*.8)*(1.-uCouvert);
  else { // la lune, et ses mers
    float m=smoothstep(.9993,.9995,s); c+=vec3(.9,.93,1.)*(m*(1.1-.5*bruit(d.xy*90.))+pow(max(s,0.),500.)*.12)*(1.-uCouvert);
  }
  if(d.y>0.){
    vec2 e=d.xz/(d.y+.09);
    vec3 g=floor(d*190.); float st=h21(g.xy+g.z*7.13); vec3 fg=fract(d*190.)-.5;
    c+=vec3(.85,.92,1.)*smoothstep(.9965,1.,st)*smoothstep(.42,.05,length(fg))*uNuit*(1.-uCouvert)*2.*smoothstep(.02,.2,d.y)*(.7+.3*sin(uT*2.+st*900.));
    vec2 w=e*.55+vec2(uT*.006,0.); float n=fbm(w+fbm(w*1.7)*.55); float seuil=mix(.53,.24,uCouvert);
    float k=smoothstep(seuil,seuil+.26,n)*smoothstep(.015,.2,d.y);
    float n2=fbm(w+uSoleil.xz*.09+fbm(w*1.7)*.55);
    float lum=clamp(.62+(n-n2)*3.2,.2,1.25);
    vec3 nu=mix(uHorizon*.75+uSoleilCol*.2*lum,uHorizon*.55*lum,uCouvert*.75);
    c=mix(c,nu,k*mix(.8,.94,uCouvert));
  }
  c+=vec3(.75,.8,1.)*uEclair*.8;
  o=vec4(c,1.);
}`

export const VS_EAU = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP;   // xyz, profondeur du fond
uniform mat4 uVP; out vec3 vP; out float vF;
void main(){ vP=aP.xyz; vF=aP.w; gl_Position=uVP*vec4(aP.xyz,1.); }`

export const FS_EAU = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vP; in float vF; out vec4 o;
uniform vec3 uOeil; uniform float uT, uBrume; uniform mat4 uVPOmbre; uniform sampler2DShadow uOmbre;
uniform vec3 uAmbHaut; uniform int uNbFeux; uniform vec4 uFeux[24];
${BRUIT}
${CIEL}
float houle(vec2 p){
  float h=0., a=.5; vec2 d=vec2(.8,.6);
  for(int i=0;i<5;i++){ float f=pow(1.85,float(i))*.55; float s=sin(dot(p,d)*f+uT*(.7+float(i)*.35)+bruit(p*f*.3)*3.);
    h+=a*(1.-abs(s)); a*=.52; d=mat2(.62,.785,-.785,.62)*d; }
  return h;
}
void main(){
  if(vF<-.02) discard;
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec2 p=vP.xz;
  float e=.06+dist*.0035; float k=.22/(1.+dist*.012);
  float h=houle(p), hx=houle(p+vec2(e,0)), hz=houle(p+vec2(0,e));
  vec3 N=normalize(vec3(-(hx-h)/e*k,1.,-(hz-h)/e*k));
  vec4 q=uVPOmbre*vec4(vP,1.); vec3 c=q.xyz*.5+.5; float s=1.;
  if(all(greaterThan(c,vec3(0)))&&all(lessThan(c,vec3(1)))) s=texture(uOmbre,vec3(c.xy+N.xz*.002,c.z-.001));
  float jour=clamp(dot(uSoleilCol,vec3(.33)),0.,3.);
  vec3 ec=uSoleilCol*max(uSoleil.y,.06)*(.45+.55*s)+uAmbHaut;
  float pr=1.-exp(-vF*1.15);
  vec3 fond=mix(vec3(.10,.27,.25),vec3(.006,.052,.098),pr)*ec*.5;
  fond+=vec3(.01,.07,.07)*ec*h*.35*(1.-pr*.6);
  float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
  vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 col=mix(fond,cielBase(R),fr*.85);
  vec3 H=normalize(uSoleil+V);
  col+=uSoleilCol*pow(max(dot(N,H),0.),420.)*5.*s*(1.-uCouvert*.9);
  // l'écume vient mourir sur le sable par vagues successives
  float v=vF*3.2+bruit(p*1.3)*.9; float l=sin(v*2.6+uT*1.1)*.5+.5;
  float ecume=smoothstep(.95,.1,vF)*smoothstep(.55,.95,l*(.55+.75*bruit(p*4.+uT*.25)));
  ecume=max(ecume,smoothstep(.2,.02,vF)*.75);
  col=mix(col,vec3(.86,.92,.92)*ec*.62,ecume);
  for(int i=0;i<uNbFeux;i++){ vec3 d=uFeux[i].xyz-vP; float q2=dot(d,d); if(q2>700.) continue;
    vec3 r=normalize(reflect(-V,N)); col+=vec3(1.,.5,.18)*uNuit*(pow(max(dot(r,normalize(d)),0.),70.)*6./(3.+q2*.12)+.25/(q2+4.)); }
  float b=1.-exp(-pow(dist*uBrume,1.4)); vec3 dv=normalize(vec3(-V.x,max(-V.y,0.)+.02,-V.z));
  col=mix(col,cielBase(dv),clamp(b,0.,1.));
  o=vec4(col,mix(.35,1.,smoothstep(0.,.55,vF+ecume)));
}`

/** particules : fumées, poussières, étincelles - des disques bruités face à l'œil */
export const VS_PART = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP;   // xyz, taille
layout(location=1) in vec4 aC;   // rvb, opacité
layout(location=2) in float aG;
uniform mat4 uVP; uniform vec3 uDroite, uHautCam; out vec2 vQ; out vec4 vC; out float vG;
void main(){ vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vQ=c; vC=aC; vG=aG;
  gl_Position=uVP*vec4(aP.xyz+(uDroite*c.x+uHautCam*c.y)*aP.w,1.); }`
export const FS_PART = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; in vec4 vC; in float vG; out vec4 o; uniform vec3 uLum;
${BRUIT}
void main(){ float r=length(vQ); if(r>1.) discard; bool vif=vG<0.;
  float n=vif?1.:.35+fbm(vQ*1.7+vG*31.)*1.35;
  float a=vC.a*pow(1.-r,vif?1.4:.9)*n; o=vec4(vC.rgb*(vif?vec3(1):uLum),clamp(a,0.,1.)); }`

/** pluie et neige : un cube de gouttes qui suit la caméra, sans une donnée en mémoire */
export const VS_METEO = /* glsl */ `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uOeil, uDroite; uniform float uT, uType; out float vA; out vec2 vQ;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ int id=gl_VertexID/6; int c=gl_VertexID%6; float i=float(id);
  vec2 q=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1))[c];
  vec3 B=uType<.5?vec3(34.,24.,34.):vec3(30.,20.,30.); vec3 p=vec3(h(i+.1),h(i+.37),h(i+.71))*B;
  float v=uType<.5?26.+8.*h(i):1.3+h(i); p.y-=uT*v; p.x+=uT*(uType<.5?3.:.7);
  if(uType>.5) p.xz+=vec2(sin(uT*.9+i),cos(uT*.7+i*1.3))*.5;
  p=mod(p-uOeil,B)-B*.5+uOeil;
  float d=length(p-uOeil); vA=smoothstep(17.,9.,d)*smoothstep(2.5,6.,d); vQ=q;
  if(uType<.5) p+=uDroite*q.x*.0045+vec3(.12,1.,0.)*q.y*.5; else p+=(uDroite*q.x+vec3(0,1,0)*(q.y*2.-1.))*(.02+.022*h(i+5.));
  gl_Position=uVP*vec4(p,1.); }`
export const FS_METEO = /* glsl */ `#version 300 es
precision highp float; in float vA; in vec2 vQ; uniform float uType; uniform vec3 uLum; out vec4 o;
void main(){ float a=vA; if(uType>.5){ float r=length(vec2(vQ.x,vQ.y*2.-1.)); a*=smoothstep(1.,.3,r); o=vec4(uLum*1.5,a*.9); }
  else o=vec4(uLum*1.15,a*.2); }`

export const VS_ECLAIR = /* glsl */ `#version 300 es
precision highp float; layout(location=0) in vec4 aP; uniform mat4 uVP; out float vA; void main(){ vA=aP.w; gl_Position=uVP*vec4(aP.xyz,1.); }`
export const FS_ECLAIR = /* glsl */ `#version 300 es
precision highp float; in float vA; out vec4 o; void main(){ o=vec4(vec3(.8,.85,1.)*9.*vA,vA); }`

/** occlusion ambiante en espace écran, à demi-résolution */
export const FS_SSAO = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uProf; uniform mat4 uInvP; uniform mat4 uP;
vec3 pos(vec2 q){ float z=texture(uProf,q).r; vec4 p=uInvP*vec4(vec3(q,z)*2.-1.,1.); return p.xyz/p.w; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 P=pos(vQ); if(-P.z>260.){ o=vec4(1.,1.,0,1); return; }
  vec2 t=1./vec2(textureSize(uProf,0));
  vec3 a=pos(vQ+vec2(t.x,0))-P, a2=P-pos(vQ-vec2(t.x,0)); vec3 b=pos(vQ+vec2(0,t.y))-P, b2=P-pos(vQ-vec2(0,t.y));
  vec3 N=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
  float R=clamp(-P.z*.03,.5,2.2); float s=0.; float an=h21(gl_FragCoord.xy)*6.283;
  for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.; float g=an+float(i)*2.39996;
    vec2 d=vec2(cos(g),sin(g))*f*R*vec2(uP[0][0],uP[1][1])/(-P.z)*.5; vec3 v=pos(vQ+d)-P; float l=dot(v,v);
    s+=max(0.,dot(v,N)-.012*-P.z*.12)/(l+.08)*smoothstep(R*R*2.2,0.,l); }
  o=vec4(clamp(1.-s*R*.22,0.,1.),-P.z/300.,0,1);
}`
export const FS_FLOU = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec4 c=texture(uA,vQ); float s=c.r*.3, w=.3;
  for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=texture(uA,vQ+uDir*float(i)); float k=exp(-float(i*i)*.14)*.3*exp(-abs(q.g-c.g)*600./(1.+c.g*60.)); s+=q.r*k; w+=k; }
  o=vec4(s/w,c.g,0,1); }`
export const FS_SEUIL = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uSeuil;
void main(){ vec2 t=1./vec2(textureSize(uA,0)); vec3 c=vec3(0);
  for(int i=0;i<4;i++){ vec3 s=texture(uA,vQ+(vec2(i&1,i>>1)*2.-1.)*t).rgb; s=min(s,vec3(12.)); float l=max(s.r,max(s.g,s.b)); c+=s*(uSeuil>0.?smoothstep(uSeuil,uSeuil*2.2,l):1.); }
  o=vec4(c*.25,1); }`
export const FS_FLOUG = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec3 c=texture(uA,vQ).rgb*.227; c+=(texture(uA,vQ+uDir*1.385).rgb+texture(uA,vQ-uDir*1.385).rgb)*.316; c+=(texture(uA,vQ+uDir*3.23).rgb+texture(uA,vQ-uDir*3.23).rgb)*.0703; o=vec4(c,1); }`

export const FS_FINAL = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uAO, uB1, uB2, uProf; uniform vec2 uAstreEcran; uniform float uRayons, uExpo, uT, uNuit; uniform vec3 uTeinte;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec3 c=texture(uA,vQ).rgb; vec4 a=texture(uAO,vQ);
  c*=mix(vec3(1),mix(vec3(.2,.17,.2),vec3(1),a.r),exp(-a.g*2.4));
  c+=texture(uB1,vQ).rgb*.10+texture(uB2,vQ).rgb*.12;
  if(uRayons>.01){ vec2 d=(uAstreEcran-vQ)/28.; vec2 p=vQ+d*h21(gl_FragCoord.xy); float s=0.;
    for(int i=0;i<28;i++){ s+=step(.99999,texture(uProf,p).r)*(1.-float(i)/28.); p+=d; }
    c+=uTeinte*s/14.*uRayons*exp(-length(uAstreEcran-vQ)*2.2); }
  c=aces(c*uExpo);
  c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.02);
  c=mix(c,c*vec3(1.035,1.,.95),smoothstep(.3,.9,l)*(1.-uNuit));
  vec2 v=vQ-.5; c*=1.-dot(v,v)*.42;
  c+=(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.;
  o=vec4(c,1.);
}`
