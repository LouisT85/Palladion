/** le déplacement des sommets : gestes, foulées, chutes, vent. Partagé par la scène et son ombre. */
export const DEPLACEMENT = /* glsl */ `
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
