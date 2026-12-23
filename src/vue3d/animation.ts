import { OCTETS } from './octets'
/*
 * LE DÉPLACEMENT DES SOMMETS : foulées, gestes, chutes, vent. Partagé par la
 * scène et son ombre.
 *
 * Un personnage n'est pas articulé par des boudins qui tournent : son squelette
 * est résolu à chaque image. Le pied se pose et ne bouge plus tant qu'il porte,
 * le bassin descend juste ce qu'il faut pour que la jambe l'atteigne, le genou en
 * découle. À l'ouvrage, c'est l'outil qui a une trajectoire : les mains vont à
 * son manche, et les coudes suivent.
 */

/** mesures du squelette au repos, lues par les shaders comme par le tailleur (personnages.ts) */
export const SQUELETTE = {
  hanche: 0.615,
  genou: 0.335,
  cheville: 0.055,
  ecartHanche: 0.066,
  /** pivot du dos */
  reins: 0.64,
  nuque: 1.01,
  epaule: [0.132, 0.945, -0.008],
  coude: [0.172, 0.732, -0.01],
  /** le creux de la main fermée : tout ce qui se tient est modelé autour */
  main: [0.212, 0.516, 0.085],
} as const

/**
 * Les gestes de paix, tels que le shader les lit : 20 + numéro + avancement.
 * Voir `gestuelle` dans travail.ts, qui les choisit selon l'outil.
 */
export const OEUVRE = {
  FRAPPER: 0,
  FORGER: 1,
  TAILLER: 2,
  PIOCHER: 3,
  FENDRE: 4,
  BINER: 5,
  SCIER: 6,
  SOUFFLER: 7,
  TREUIL: 8,
  HALER: 9,
  FAUCHER: 10,
  REMUER: 11,
  TREMPER: 12,
  RAVAUDER: 13,
  PORTER: 14,
  PRENDRE: 15,
  POUSSER: 16,
  EPAULER: 17,
  PARLER: 18,
} as const

/** distance parcourue par radian de foulée, pour une ampleur de 1 : voir `foulee` */
export const PAR_RADIAN = 0.3756

/** engagement du geste (0 au repos, 1 à l'ouvrage) et regard tourné, rangés dans la case de la chute */
export const enPaix = (engage: number, regard = 0): number => -1 - Math.round(Math.max(0, Math.min(1, engage)) * 63) - 64 * Math.max(0, Math.min(511, Math.round(regard * 200) + 256))

/**
 * La même case, pour un homme en armes : de quel côté il marche, par rapport à là
 * où il regarde (de -pi/2 à pi/2 ; reculer, c'est compter la foulée à rebours) ;
 * d'où vient le coup reçu (0 devant, 1 sa gauche, 2 sa droite, 3 dans le dos), ou
 * pour un tireur de combien il lève son trait, de 0 à 7 ; et s'il a jeté son bouclier.
 */
export const enArmes = (cote: number, d = 0, nu = false): number => -1 - Math.round((Math.max(-1, Math.min(1, cote / 1.5708)) + 1) * 31) - 64 * d - (nu ? 512 : 0)
/** celle d'un corps qui tombe : `sorte` dit comment (voir `placer`), `u` où il en est ; `nu` quand ses armes ont roulé plus loin */
export const enChute = (sorte: number, u: number, nu = false): number => sorte * 2 + Math.max(0.001, Math.min(1.99, u)) + (nu ? 16 : 0)

const v3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(4)).join(',')})`
const f1 = (x: number) => x.toFixed(4)

export const DEPLACEMENT = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=3) in vec2 aUv;
${OCTETS}
layout(location=5) in vec4 iPos;   // xyz, lacet
layout(location=6) in vec4 iCol;   // teinte rvb, échelle
layout(location=7) in vec4 iAnim;  // phase, marche, geste, chute (négative : voir enPaix)
uniform float uT;
uniform vec4 uMod;                 // étirement vertical, coupe, vent, -
/** où en est la foulée, en radians */
float phase(){ return uT*7.5*(.4+iAnim.y)+iAnim.x; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }

// ── les gestes de guerre : voir COMBAT et OS_G dans engins.ts ──
// d, g : épaules ; cd, cg : coudes ; l : lance (0 droite, 1,5 couchée) ; b : bouclier
// (0 au bras, 1 devant, 2 dessus, -1 au dos) ; pl, tw : buste penché, tourné ; av : fente ; ec : jambes
struct Pose{ float d,cd,g,cg,l,b,pl,tw,av,ec; };
Pose meler(Pose a, Pose b, float t){ return Pose(mix(a.d,b.d,t),mix(a.cd,b.cd,t),mix(a.g,b.g,t),mix(a.cg,b.cg,t),mix(a.l,b.l,t),mix(a.b,b.b,t),mix(a.pl,b.pl,t),mix(a.tw,b.tw,t),mix(a.av,b.av,t),mix(a.ec,b.ec,t)); }
float gr, cote, venu;                                   // graine ; de quel côté il marche, d'où vient le coup reçu : voir enArmes
// un coup : on arme lentement (-1), il part d'un trait (+1 à mi-course), on revient en garde
float coup(float u){ return u<.4?-smoothstep(0.,.36,u):u<.52?mix(-1.,1.,smoothstep(.4,.52,u)):1.-smoothstep(.62,1.,u); }
Pose guerre(int k, float u, float ph, Pose repos){
  // chacun tient sa garde à sa façon, et la reprend sans cesse : bouclier haut ou bas, lance au flanc ou à l'épaule, buste rentré ou droit
  float h1=fract(gr*1.37)-.5, h2=fract(gr*2.61)-.5, h3=fract(gr*4.19)-.5, o1=sin(uT*(.9+h1*.7)+gr*5.), o2=sin(uT*(.55+h2*.5)+gr*9.);
  Pose garde=Pose(.28+.5*h1+.07*o1,-.75-.55*h2-.05*o2,-.6-.55*h3-.09*o2,-1.1+.45*h1+.05*o1,1.42-.3*(h2+.5)+.05*o1,1.+.3*h3+.07*o2,.08+.2*h2+.025*o1,.25+.45*h1+.08*o2,.035*o1,.3+.2*h3+.03*o2);
  Pose q=garde; float c=coup(u), a=max(-c,0.), v=max(c,0.), tenu=smoothstep(0.,.16,u)*(1.-smoothstep(.8,1.,u));
  if(k==4){ q.d+=.6*a-1.45*v; q.cd+=-.35*a+.62*v; q.tw+=.2*a-.65*v; q.pl+=-.08*a+.2*v; q.av=-.05*a+.17*v; q.ec+=.25*v; }
  else if(k==5){ q.d=-.45-2.*a-.45*v; q.cd=-.9-.1*a+.7*v; q.tw+=-.1*a-.55*v; q.pl+=-.12*a+.26*v; q.av=.14*v; q.ec+=.2*v; q=meler(garde,q,tenu); }
  else if(k==6){ // l'archer s'efface, bande jusqu'à la poitrine, tient, lâche
    float m=smoothstep(0.,.22,u)*(1.-smoothstep(.86,1.,u)), t=smoothstep(.16,.58,u);
    q=meler(repos,Pose(mix(-1.4,.75,t),mix(-.05,-2.5,t),-1.5,-.04,0.,0.,-.02,.95,0.,.34),m); float h=venu*m*smoothstep(.1,.5,u); q.pl-=.05*h; q.g-=.085*h; q.d+=.05*h;
  }
  else if(k==7){ // touché : le corps part du côté où le coup l'envoie, puis se reprend
    float r=smoothstep(0.,.16,u)*(1.-smoothstep(.3,1.,u)); q.b=1.; q.ec+=.2*r;
    if(venu>2.5){ q.pl+=.42*r; q.av=.16*r; q.d+=.5*r; q.g+=.3*r; }
    else { q.pl-=(venu>.5?.16:.36)*r; q.av=-.16*r; q.g-=.35*r; q.d+=.35*r; q.tw+=(venu>1.5?-.75:venu>.5?.75:.3)*r; }
  }
  else if(k==8) q=meler(repos,garde,u);
  else if(k==9){ float m=smoothstep(0.,.2,u)*(1.-smoothstep(.86,1.,u)); q=meler(repos,Pose(u>.72?-1.5:-2.75,-.25,-.7,-.4,0.,0.,u>.72?.25:-.05,u>.72?-.4:.3,0.,.4),m); }
  else if(k==10) q=Pose(-1.12,-.35,-1.12,-.35,0.,0.,.4,0.,0.,.25);
  else if(k==11) q=meler(garde,Pose(.1,-.5,-1.95,-1.05,.12,2.,.2,.1,0.,.42),u);
  else if(k==12) q=Pose(-2.45+.4*sin(ph),-.35,-2.45-.4*sin(ph),-.35,.25,-1.,.06,0.,0.,0.);
  else if(k==13) q=meler(garde,Pose(-2.7+.3*sin(uT*7.+gr),-.1,-.3,-.4,.1,.35,-.08,0.,0.,.2),smoothstep(0.,1.,u));
  else if(k==15){ // la parade : le bouclier va au coup, l'encaisse, et rend
    float r=smoothstep(0.,.3,u)*(1.-smoothstep(.6,1.,u)), h=smoothstep(.34,.4,u)*(1.-smoothstep(.42,.85,u));
    q.b=1.+.38*r; q.g-=.5*r; q.tw-=.35*r-.3*h; q.pl+=.12*r-.26*h; q.av=.05*r-.12*h; q.ec+=.2*r; q.d+=.25*r; }
  else if(k==16){ // le revers : la lame fauche à plat, les reins la portent
    q.d=.28-1.5*tenu; q.cd=-.75-.55*a+.55*v; q.tw+=.75*a-1.05*v; q.pl+=.06*a+.18*v; q.av=-.05*a+.14*v; q.ec+=.2*(a+v); }
  else if(k==17){ // d'en bas : on se fend, la pointe cherche la cuisse
    q.d+=.72*a-1.02*v; q.cd+=-.2*a+.52*v; q.l+=.16*v; q.tw+=.3*a-.7*v; q.pl+=.05*a+.36*v; q.av=-.07*a+.27*v; q.ec+=.1*a+.42*v; }
  else if(k==18){ // l'esquive : le buste s'efface, le pied suit
    float r=smoothstep(0.,.3,u)*(1.-smoothstep(.5,1.,u)); q.pl-=.24*r; q.tw+=(venu>1.5?-.8:.75)*r; q.av=-.2*r; q.ec+=.3*r; }
  else if(k==14){ q.d=-1.5+.7*a-.85*v; q.cd=-.9-.5*a+.8*v; q.l=.62; q.b=1.65; q.g=-1.7; q.pl=-.04+.1*v; q.av=.1*v; q=meler(garde,q,tenu); }
  return q;
}

// ══ LE SQUELETTE ══
const vec3 S0=${v3(SQUELETTE.epaule)}, E0=${v3(SQUELETTE.coude)}, M0=${v3(SQUELETTE.main)};
const vec3 REINS=vec3(0.,${f1(SQUELETTE.reins)},0.), NUQUE=vec3(0.,${f1(SQUELETTE.nuque)},-.008);
const float HANCHE=${f1(SQUELETTE.hanche)}, GENOU=${f1(SQUELETTE.genou)}, CHEV=${f1(SQUELETTE.cheville)}, XH=${f1(SQUELETTE.ecartHanche)};
struct Jambe{ float a,e,p,x; vec2 h; };                 // hanche, genou, pied ; écart en x ; hanche posée (y,z)
struct Bras{ vec3 s,e,m; mat3 r1,r2,r3; };              // épaule, coude, creux de la main, et leurs repères
Pose qp; Jambe jg, jd; Bras BD, BG;
float gM, gB, lache; int gK; float gU, choir; bool nu;                         // marche, engagement, geste de paix, avancement
vec3 bp; float bl, br;                                  // bassin : place, lacet, roulis
float cp, ct, cr;                                       // buste : penché, tourné, incliné
float tl, tp;                                           // tête : lacet, tangage
mat3 Tb;                                                // repère du buste
vec3 oO, oD, oU, lO, lD, lU;                            // l'outil de la main droite, celui de la gauche
vec3 mD, mG, axD, axG; float accr, ecj, chg;            // les mains, leur prise ; accroupi, jambes ouvertes, charge baissée

/** chacun respire et se balance à son heure, sans dépendre de sa foulée */
float graine(){ return dot(vec4(mod(iCol.r,4.),iCol.gba),vec4(17.3,9.1,23.7,91.9)); } // au-delà de 4, le rouge dit quel dieu l'a béni
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 repere(vec3 u, vec3 n){ return mat3(u,n,cross(u,n)); }

/** où est la cheville quand la semelle, tournée de a, porte sur le talon ou sur la pointe */
vec2 cheville(float a, float z){ vec2 P=a<0.?vec2(0.,-.045):vec2(0.,.085); return rot(a)*(vec2(CHEV,0.)-P)+P+vec2(0.,z); }
/** un pied au long du cycle : hauteur et avancée de la cheville, tangage de la semelle */
vec3 pied(float f, float m){
  float c=smoothstep(.6,1.,m), d=mix(.58,mix(.34,.22,clamp((m-.95)/.5,0.,1.)),smoothstep(.5,.95,m)), S=2.36*m*d, zc=-.035-.06*c;
  float k=min(1.,m*3.), t0=mix(-.3,-.08,c)*k, t1=mix(.8,1.05,c)*k;
  if(f<d){ float s=f/d, a=t0*(1.-smoothstep(0.,.22,s))+t1*smoothstep(.5,1.,s); return vec3(cheville(a,S*(.5-s)+zc),a); }
  float t=(f-d)/(1.-d); vec2 u=mix(cheville(t1,-S*.5+zc),cheville(t0,S*.5+zc),t-sin(6.28318*t)*.13);
  u.x+=mix(.035,.2+.08*(m-1.),c)*k*sin(3.1416*pow(t,.8));
  return vec3(u,mix(t1,t0,smoothstep(0.,.8,t))+c*.75*sin(3.1416*t)*(1.-t));
}
Jambe resoudre(vec2 h, vec3 c, float x){
  vec2 v=c.xy-h; float al=acos(clamp(length(v),.15,.5597)/.56), a=-(atan(v.y,-v.x)+al);
  return Jambe(a,2.*al,c.z-a-2.*al,x,h);
}
float smin(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }

/** la hauteur r d'un outil qu'on lève (jusqu'en a) et qu'on abat (jusqu'en b) */
float lever(float u, float a, float b){ return u<a?smoothstep(.04,a,u):u<b?1.-pow((u-a)/(b-a),2.2):.07*sin(clamp((u-b)*14.,0.,3.1416)); }
vec3 arcDe(vec3 a, vec3 m, vec3 b, float t){ return mix(mix(a,m,t),mix(m,b,t),t); }

/** ce que font les mains, le dos et les jambes d'un ouvrier. Voir OEUVRE. */
void ouvrage(int k, float u){
  float s=sin(u*6.28318), r=0., q=0.;
  oD=vec3(0.,0.,1.); oU=vec3(0.,1.,0.); lO=vec3(-.2,.6,.2); lD=oD; lU=oU; axD=axG=vec3(0.,0.,1.);
  bool deux=false; float gd=0., gg=-.04;                // deux mains sur le manche, et où
  if(k<=2){ // un marteau à la main ; l'autre tient la pièce, les pinces ou le ciseau
    r=lever(u,.56,.7); q=u<.56?r*r:pow(r,.55);
    vec3 cible=k==0?vec3(.0,.575,.42):k==1?vec3(-.1,.585,.4):vec3(-.1,.735,.225);
    vec3 bas=k==0?vec3(.13,.64,.2):k==1?vec3(.06,.655,.2):vec3(.1,.77,.09);
    oO=arcDe(bas,vec3(.2,.82,.33),vec3(.19,1.02,.1),r);
    oD=normalize(mix(normalize(cible-bas),normalize(vec3(-.12,.93,-.35)),q));
    lO=k==0?vec3(-.1,.6,.3):k==1?vec3(-.19,.6,.17):vec3(-.115,.655,.3);
    lD=k==1?normalize(vec3(.09,-.03,.25)):k==2?normalize(vec3(.02,-.72,.69)):vec3(0.,0.,1.);
    lU=normalize(cross(lD,vec3(1.,0.,0.))); lU=normalize(cross(cross(lD,lU),lD));
    mD=oO; mG=lO; axD=oD; axG=k==2?-lD:lD;
    cp=.24-.1*r+(k==0?0.:.04); ct=-.12+.3*r; ecj=.12; tp=.34; accr=.015*(1.-r);
  } else if(k<=5){ // à deux mains : la pioche mord devant, la hache tombe, la houe racle
    r=lever(u,.5,.64); q=u<.5?r*r*(1.6-.6*r):pow(r,.6);
    vec3 bas=k==3?vec3(-.07,.5,.27):k==4?vec3(-.07,.555,.24):vec3(-.05,.5,.3);
    float g0=k==3?.95:k==4?-.17:-.78;
    if(k==5) bas.z-=.07*smoothstep(.66,.85,u)*(1.-smoothstep(.9,1.,u)); // la motte vient à soi
    oO=arcDe(bas,vec3(.0,.98,.46),vec3(.06,1.14,.05),r);
    float g=mix(g0,2.5,q); oD=normalize(vec3(mix(-.25,.1,r),sin(g),cos(g)));
    deux=true; gd=mix(.08,.24,r); gg=-.03;
    cp=mix(k==5?.62:k==4?.46:.36,-.1,r); ct=mix(-.12,.28,r); accr=mix(k==5?.07:.05,.0,r); ecj=.2; tp=mix(.25,.05,r);
  } else if(k==6){ // la scie : on tire de tout le corps, on se laisse ramener
    oO=vec3(0.,.8,.36+.1*s); cp=.2+.13*s; ct=.06*s; ecj=.24; accr=.03; tp=.18;
    mD=oO+vec3(.0,.055,0.); mG=oO+vec3(0.,-.035,0.); axD=axG=vec3(0.,1.,0.);
  } else if(k==7){ // le soufflet pivote au loin : on lève, on pèse
    float h=.5-.5*cos(u*6.28318); h=h*h*(3.-2.*h);
    oO=vec3(0.,mix(.62,.88,h),.33); oD=normalize(vec3(0.,.62,.84)-oO); cp=mix(.38,.08,h); accr=mix(.05,0.,h); ecj=.14; tp=.2;
    mD=oO+vec3(.15,0.,0.); mG=oO-vec3(.15,0.,0.);
  } else if(k==8){ // le treuil : une barre après l'autre, de haut en bas
    float t=u<.62?smoothstep(0.,.62,u):1.-smoothstep(.66,1.,u), a=mix(.95,-.85,t); vec3 A=vec3(0.,.74,.57);
    float l=.28-(u>.62?.05*sin(3.1416*(u-.62)/.38):0.);
    oO=A+l*vec3(0.,sin(a),-cos(a)); oD=normalize(A-oO); cp=mix(.05,.5,t); accr=mix(0.,.09,t); ecj=.2; tp=.1;
    mD=oO+vec3(.13,0.,0.); mG=oO-vec3(.13,0.,0.);
  } else if(k==9){ // haler un cordage, main sur main
    float a=fract(u), b=fract(u+.5); a=a<.6?a/.6:1.-(a-.6)/.4; b=b<.6?b/.6:1.-(b-.6)/.4; a=a*a*(3.-2.*a); b=b*b*(3.-2.*b);
    mD=vec3(.015,mix(1.08,.66,a),mix(.32,.24,a)); mG=vec3(-.015,mix(1.08,.66,b),mix(.32,.24,b)); axD=axG=vec3(0.,1.,0.);
    oO=mD; cp=.02+.08*(a+b); ct=.18*(b-a); ecj=.22; accr=.03; tp=-.2;
  } else if(k==10){ // moissonner : la gauche serre les tiges, la lame passe dessous et tranche vers soi
    r=smoothstep(0.,.35,u)*(1.-smoothstep(.45,.72,u));
    oO=vec3(mix(.02,.3,r),.44+.05*r,mix(.27,.38,r)); float a=mix(.9,-.35,r); oD=normalize(vec3(-sin(a),-.12,cos(a)));
    mD=oO; axD=oD; mG=vec3(-.1,.56,mix(.3,.36,r)); cp=.62; ct=mix(-.12,.2,r); accr=.07; ecj=.16; tp=.05;
  } else if(k==11||k==12){ // les pinces : on tourne la barre dans la braise, on la plonge dans l'auge
    oO=vec3(.1+.02*s,(k==11?.64:.62)+.015*sin(u*12.566),k==11?.2+.04*s:.17); oD=normalize(vec3(-.28,(k==11?-.2:-.75+.12*s),.9));
    mD=oO; axD=oD; mG=oO+oD*.11; axG=oD; cp=k==11?.2:.34; ecj=.12; tp=.3; ct=-.1;
  } else if(k==13){ // ravauder : l'aiguille va et vient
    mD=vec3(.05+.05*s,.7+.03*cos(u*6.28318),.21+.02*s); mG=vec3(-.09,.69,.22); oO=mD; cp=.1; tp=.5;
  } else if(k==16){ // le traîneau : bras tendus, tout le poids devant
    mD=vec3(.2,.715,.355); mG=vec3(-.2,.715,.355); axD=axG=vec3(0.,0.,1.); oO=mD; cp=.34; accr=.05; tp=-.25; ecj=gM>.05?0.:.2;
  } else if(k==17){ // l'outil sur l'épaule
    oO=vec3(.14,.84,.2); oD=normalize(vec3(.06,.6,-.8)); mD=oO; axD=vec3(0.,.8,.6); mG=vec3(0.);
  } else if(k==18){ // la parole a ses gestes
    float a=smoothstep(-.3,.7,sin(uT*.9+gr)), b=smoothstep(.1,.9,sin(uT*.63+gr*1.7));
    mD=vec3(.2+.05*sin(uT*2.1+gr),mix(.55,.8,a)+.02*sin(uT*3.3),mix(.12,.27,a)); mG=vec3(-.17,mix(.55,.74,b),mix(.12,.24,b)); oO=mD; tp=-.02;
  } else { // porter, et se baisser pour prendre ou poser
    chg=k==15?(u<.5?smoothstep(0.,.44,u):1.-smoothstep(.54,1.,u)):0.;
    cp=mix(-.05,.95,chg); accr=.27*chg; ecj=.1*chg; tp=mix(0.,-.1,chg); oO=vec3(.17,.66,.27);
    mD=vec3(.17,.66,.27); mG=vec3(-.17,.66,.27);
  }
  oU=normalize(cross(oD,vec3(1.,0.,0.))); 
  if(k==10) oU=normalize(vec3(0.,1.,0.)-oD*oD.y);
  if(deux){ mD=oO+oD*gd; mG=oO+oD*gg; axD=axG=oD; }
}

/** tout ce que le corps fait, avant de savoir quel os porte ce sommet */
void animer(float ph){
  float g=iAnim.z, w=iAnim.w; gM=iAnim.y; gr=graine(); gK=-1; gU=0.; gB=1.; tl=0.; tp=0.; accr=0.; ecj=0.; chg=0.;
  bp=vec3(0.); cp=ct=cr=0.;
  oO=oD=oU=lO=lD=lU=mD=mG=axD=axG=vec3(0.);
  bool arme=g>3.5&&g<19.5;
  cote=venu=choir=0.; nu=false;
  if(arme&&w<-.5){ float q=-w-1.; cote=(mod(q,64.)/31.-1.)*1.5708; q=floor(q/64.); venu=mod(q,8.); nu=q>7.5; }
  else if(w<-.5){ float q=-w-1.; gB=mod(q,64.)/63.; tl=(floor(q/64.)-256.)/200.; }
  if(g>19.5){ gK=int(g)-20; gU=fract(g); }
  else if(g<-.5){ gK=14; }
  else if(g>.001&&g<3.5){ gK=g>2.5?9:g>1.5?5:0; gU=fract(uT*(g>1.5?.62:1.1)+iAnim.x*.37); if(g<1.) gB=min(1.,g*4.); }
  // rien dans la main : les doigts s'ouvrent
  lache=w>-.5?0.:gK<0?gB:gK==18||gK==14||gK==15?1.:0.;
  float c=smoothstep(.6,1.,gM), mm=smoothstep(0.,.16,gM), wk=min(1.,gM/.42);
  // les bras au naturel : ils répondent à la jambe opposée, et se plient quand on court
  float o=cos(ph), lent=sin(uT*.7+gr);
  float am=wk*mix(.36,.72,c), ba=mix(-.02,.12,c);
  qp=Pose(-am*o+ba+.02*lent,-.1-wk*mix(.16-.14*o,1.35-.25*o,c),am*o+ba-.02*lent,-.1-wk*mix(.16+.14*o,1.35+.25*o,c),0.,0.,0.,0.,0.,0.);
  if(arme) qp=guerre(int(g),fract(g),ph,qp);
  if(gK>=0){ ouvrage(gK,gU); cp*=gB; ct*=gB; tp*=gB; accr*=gB; ecj*=gB; }
  if(arme){ cp=qp.pl; ct=qp.tw; bp.z=qp.av; ecj=qp.ec; }
  if(w>0.){ // en tombant, chacun lâche ses membres à sa façon
    nu=w>15.5; float q=mod(w,16.), v=floor(q*.5), u=min(1.,q-2.*v), e=fract(gr*7.13), f=fract(gr*3.71), m=smoothstep(.1,.9,u);
    qp=meler(qp,Pose(mix(.5,-2.6,e),mix(-.2,-1.5,f),mix(.4,-2.3,f),mix(-.3,-1.6,e),1.1,.35,0.,0.,0.,0.),m); ecj=mix(ecj,.12+.4*f,m);
    choir=v>3.5?smoothstep(0.,.42,u)*(1.-.75*smoothstep(.6,1.,u)):0.; bool ventre=v>.5&&v<1.5||v>3.5&&v<4.5; if(ventre){ choir*=1.-smoothstep(.6,1.,u); ecj=mix(ecj,.1,m); } accr=max(accr*(1.-m),choir*.27+(ventre?.012:.09)*m*e); cp=mix(cp,.18*(e-.5),m); ct=mix(ct,.5*(f-.5),m); bp.z*=1.-m; }
  // au repos, le poids passe d'une jambe à l'autre, et l'on respire
  float seul=(1.-mm)*(1.-min(1.,ecj*5.)), k=clamp(sin(uT*.21+gr*3.1)*2.4,-1.,1.); k*=1.5-.5*k*k; k*=seul;
  tl+=(1.-mm)*(gK>=0||arme?0.:.32*sin(uT*.37+gr*1.3)*sin(uT*.23+gr*2.7));
  // le bassin accompagne le pas ; les épaules le contrarient
  bl=mix(.16,.22,c)*o*wk*mm-.35*cote*mm; br=-(mix(.045,.03,c)*sin(ph))*wk*mm+.055*k;
  bp.x+=-.013*sin(ph)*wk*(1.-c)*mm-.02*k;
  ct+=-mix(.1,.26,c)*o*wk*mm*(gK==14||gK==16?.4:1.); cr=-br*.7; cp+=mm*mix(.035*wk,.2+.08*(gM-1.),c);
  bp.z-=.16*sin(max(cp,0.))*(1.-mm)+.09*chg*gB;
  bp.z+=.02*c;
  // les pieds : plantés quand on est debout, déroulés quand on marche
  float fg=fract(ph/6.28318), fd=fract(ph/6.28318+.5);
  float ez=.52*sin(ecj);
  vec3 cg=vec3(CHEV,ez+.045*max(k,0.),0.), cd=vec3(CHEV,-ez+.045*max(-k,0.),0.);
  if(ecj>.01){ float a=min(.35,ecj*.9); cd=vec3(cheville(a,-ez-.02),a); }
  if(chg>0.){ float a=.55*chg*gB; cd=vec3(cheville(a,-.07*chg),a); cg.y+=.05*chg; }
  cg=mix(cg,pied(fg,gM),mm); cd=mix(cd,pied(fd,gM),mm);
  float hz=sin(bl)*XH, hr=sin(br)*XH;
  // le bassin descend juste assez pour que les deux jambes atteignent le sol
  float dg=cg.y-bp.z-hz, dd=cd.y-bp.z+hz;
  float H=HANCHE-.003-accr-mm*mix(.004,.045,c)-c*.03*cos(2.*ph-6.28318*.3);
  H=smin(H,cg.x+sqrt(max(.01,.3125-dg*dg))+hr,mix(.009,.02,c)); H=smin(H,cd.x+sqrt(max(.01,.3125-dd*dd))-hr,mix(.009,.02,c));
  bp.y=H-HANCHE;
  float ouv=(1.-mm)*(.012+.05*accr)+.02*min(ecj*3.,1.)-mm*.024;
  jg=resoudre(vec2(H-hr,bp.z+hz),cg,-ouv); jd=resoudre(vec2(H+hr,bp.z-hz),cd,ouv);
  if(arme&&int(g)==12){ // l'échelle : le genou cherche le barreau
    float s=sin(ph); jg=Jambe(-.75+.5*s,.95-.5*s,-.2,0.,vec2(HANCHE,0.)); jd=Jambe(-.75-.5*s,.95+.5*s,-.2,0.,vec2(HANCHE,0.)); bp=vec3(0.); }
  mat3 R=rx(cp); float a=cos(cr), b=sin(cr), e=cos(ct), f=sin(ct);
  Tb=mat3(e,0.,-f, 0.,1.,0., f,0.,e)*mat3(a,b,0., -b,a,0., 0.,0.,1.)*R;
}
/** le dos se courbe des reins aux épaules ; la tête garde son cap */
void tronc(inout vec3 p, inout vec3 n, float tete){
  float s=sin(uT*1.7+gr)*.5+.5, w=smoothstep(.62,.84,p.y);
  if(tete>0.){
    mat2 b=rot((tp-cp*.75)*tete), l=rot(-(tl-ct)*tete), r=rot(-cr*tete);
    p.y-=.031*tete; // le crâne est taillé un peu haut : le cou s'enfonce dans les épaules
    p-=NUQUE; p.yz=b*p.yz; p.xy=r*p.xy; p.xz=l*p.xz; p+=NUQUE; n.yz=b*n.yz; n.xy=r*n.xy; n.xz=l*n.xz;
  }
  p.z+=s*.0055*exp(-pow((p.y-.87)/.07,2.))*sign(p.z+.02); p.y+=s*.0035*w;
  mat2 a=rot(cp*mix(.25,1.,w)), b=rot(mix(br,cr,w)), c=rot(-mix(bl,ct,w));
  p-=REINS; p.yz=a*p.yz; p.xy=b*p.xy; p.xz=c*p.xz; p+=REINS+bp; n.yz=a*n.yz; n.xy=b*n.xy; n.xz=c*n.xz;
}
/** de combien l'axe d'une jambe s'écarte du repos, à cette hauteur */
vec2 ecart(Jambe j, float y){ vec2 v=rot(j.e*smoothstep(.42,.25,y))*vec2(y-GENOU,0.); v.x+=GENOU-HANCHE; return rot(j.a)*v+j.h-vec2(y,0.); }
/** qui marche de côté sans quitter l'autre des yeux porte ses pas de travers, pas ses pieds */
void deCote(Jambe j, float y, inout vec3 p){ if(cote==0.) return; float d=(ecart(j,y).y-bp.z)*smoothstep(0.,.16,gM); p.x-=d*sin(cote); p.z-=d*(1.-cos(cote)); }
void jambe(Jambe j, float s, float pied, inout vec3 p, inout vec3 n){
  float t=clamp((HANCHE-p.y)/HANCHE,0.,1.), wk=pied>.5?1.:smoothstep(.39,.28,p.y), wa=pied>.5?1.:smoothstep(.095,.045,p.y);
  p.x+=j.x*t+bp.x*(1.-t); vec2 v=p.yz;
  v.x-=CHEV; v=rot(j.p*wa)*v; v.x+=CHEV-GENOU; v=rot(j.e*wk)*v; v.x+=GENOU-HANCHE; p.yz=rot(j.a)*v+j.h; n.yz=rot(j.a+j.e*wk+j.p*wa)*n.yz;
  deCote(j,HANCHE*(1.-t),p);
}
uniform vec4 uCape[18]; uniform float uCapeVive;   // celle du chef obéit à son étoffe : voir drape.ts
/** l'étoffe tombe de la taille ; les jambes la poussent, l'air la retient */
void etoffe(inout vec3 p, inout vec3 n){
  vec3 q=p; float y=p.y, w=smoothstep(.67,.45,y); tronc(p,n,0.); if(w<=0.) return;
  vec2 g=ecart(jg,y), d=ecart(jd,y); float f=q.z/(length(q.xz)+1e-4), c=smoothstep(-.085,.085,q.x);
  vec2 e=mix(g,d,c); e.y=mix(e.y,f>0.?max(g.y,d.y):min(g.y,d.y),.62*abs(f)*smoothstep(0.,.1,abs(q.z)));
  e.x=mix(e.x,max(g.x,d.x),.3)*.8; float bas=smoothstep(.6,.1,y);
  float air=uT*2.3+gr+q.x*9.;
  // accroupi, le devant de la jupe se couche sur les cuisses
  float ac=mix(jg.a,jd.a,c), couche=smoothstep(.3,.85,-ac)*(1.-mix(0.,1.,smoothstep(0.,.16,gM)))*smoothstep(-.25,.35,f);
  q.y+=couche*(sin(-ac)*(max(q.z,0.)+.012)+mix(g.x,d.x,c)-e.x); q.z+=couche*.018;
  q.z+=e.y-bas*gM*.03+bas*.012*(.4+uMod.z)*sin(air+y*7.); if(cote!=0.){ float d=(e.y-bp.z)*smoothstep(0.,.16,gM); q.x-=d*sin(cote); q.z-=d*(1.-cos(cote)); }
  if(uCapeVive>.5) q.z+=.02*bas*smoothstep(0.,-.6,f); // sous la cape, la tunique colle un peu plus aux jambes
  q.y+=e.x+bp.y*.12; q.x+=bp.x+mix(jg.x,jd.x,c)*.7+bas*(.012*sin(phase()-.7)*min(1.,gM*2.)+.008*uMod.z*sin(air*1.3));
  p=mix(p,q,w); p.y=max(p.y,.012); n.yz=rot(mix(jg.a+jg.e*.5,jd.a+jd.e*.5,c)*w*.6)*n.yz;
}
Bras brasDe(float s, float a, float e){
  // les bras ballants retombent le long du corps
  float q=gK<0&&iAnim.z<3.5?s*.1:0., d=lache*(1.-min(1.,gM*2.)); mat3 z=mat3(cos(q),-sin(q),0., sin(q),cos(q),0., 0.,0.,1.);
  vec3 k=vec3(s,1.,1.); Bras b; b.s=REINS+bp+Tb*(S0*k-REINS); b.r1=Tb*z*rx(a); b.r2=Tb*z*mat3(cos(q),-sin(q),0., sin(q),cos(q),0., 0.,0.,1.)*rx(a+e+.24*d);
  b.e=b.s+b.r1*((E0-S0)*k); b.m=b.e+b.r2*((M0-E0)*k); b.r3=b.r2; return b;
}
/** la cape pend des épaules, s'envole avec la course, et ne rentre jamais dans la jambe qui traîne */
vec3 trainer(float x, float t){
  float s=t*5., i=floor(s+.5), f=s-i+.5, c=clamp(-x/.2,-1.,1.); int r=int(i); vec3 w=vec3(.5*(1.-f)*(1.-f),0.,.5*f*f), h=vec3(c*(c-1.)*.5,1.-c*c,c*(c+1.)*.5), e=vec3(0.); w.y=1.-w.x-w.z;
  for(int j=0;j<3;j++){ int l=clamp(r+j-1,0,5)*3; e+=w[j]*(uCape[l].xyz*h.x+uCape[l+1].xyz*h.y+uCape[l+2].xyz*h.z); }
  return vec3(-e.x,e.yz); }
void cape(inout vec3 p, inout vec3 n){
  float y=p.y, t=clamp((.955-y)/.76,0.,1.); vec3 q=p; tronc(p,n,0.); vec3 a=q; a.y+=bp.y*(1.-.4*t); a.xz+=bp.xz;
  a.z+=(p.z-q.z-bp.z)*(1.-t); a.x+=(p.x-q.x-bp.x)*(1.-t*.6);
  p=mix(p,a,smoothstep(.14,.52,t));
  float dos=smoothstep(.03,-.05,q.z), v=min(1.5,gM);
  float jz=min(ecart(jg,y).y,ecart(jd,y).y)*smoothstep(.62,.4,y);
  float o=uT*(2.6+v*3.4)+gr, onde=1.; vec3 tr=vec3(0.);
  if(uCapeVive>.5){ // la jambe qui recule ne pousse que ce que l'air n'a pas déjà écarté
    tr=trainer(q.x,t); tr.xz*=mix(.55,1.,dos); p+=tr; p.z+=dos*(min(0.,jz-bp.z-min(tr.z,0.))*.95-.05*smoothstep(.01,-.04,jz-bp.z)); onde=.3; }
  else { p.z+=dos*min(0.,jz-bp.z)*.95-(t*t*(.03+.2*v*v+.05*uMod.z)+.045*min(1.,v)*smoothstep(.02,.16,t))*dos; p.y+=t*t*(.07*v*v); }
  p.z+=onde*dos*t*(.012+.028*v+.018*uMod.z)*sin(o-t*5.5+q.x*7.)*(1.+.8*t*min(1.,v)); p.x+=onde*t*(.008+.018*v+.02*uMod.z)*sin(o*.7-t*3.6+q.x*3.);
  // le bras qui recule soulève l'étoffe au lieu de la percer
  float s=q.x<0.?-1.:1.; Bras b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg); float leve=0.;
  for(int i=0;i<2;i++){ vec3 h=i==0?b.s:b.e, c=i==0?b.e:b.m; h=mix(h,c,clamp((h.y-p.y)/max(h.y-c.y,.03),0.,1.));
    leve=min(leve,(h.z-(i==0?.078:.062)-p.z)*smoothstep(.15,.06,abs(p.x-h.x))*smoothstep(.17,.05,abs(p.y-h.y))); }
  p.z+=leve*smoothstep(.05,-.01,q.z); p.x+=s*.016*smoothstep(.12,.17,abs(q.x))*min(1.,v*2.); p.y+=.012*smoothstep(.09,.15,abs(q.x))*smoothstep(.3,.1,t)*min(1.,v*2.);
  p.y=max(p.y,.014); n=normalize(n+vec3(0.,uCapeVive>.5?clamp(-tr.z*1.3-.1,-.2,.8)*t:.35*t*v,0.));
}
/** la main va au point c ; f dit combien elle y tient. Le coude se range dehors et en bas. */
void tendre(inout Bras b, float s, vec3 c, vec3 axe, float f){
  vec3 k=vec3(s,1.,1.); c=mix(b.m,c,f); b.s.y+=.035*smoothstep(.95,1.15,c.y); b.s.z+=.03*f*smoothstep(.2,.45,c.z-b.s.z);
  vec3 v=c-b.s; float l=length(v), m=clamp(l,.07,.4545); vec3 d=v/max(l,1e-4); b.m=b.s+d*m;
  float x=(m*m-.01035)/(2.*m), h=sqrt(max(0.,.04696-x*x));
  vec3 o=vec3(s*.6,-.72,-.42); o=normalize(o-d*dot(o,d)); b.e=b.s+d*x+o*h;
  vec3 u=normalize(b.e-b.s), g=normalize(b.m-b.e), n=normalize(cross(o,d));
  vec3 u0=normalize((E0-S0)*k), g0=normalize((M0-E0)*k), n0=normalize(cross(u0,g0));
  b.r1=repere(u,n)*transpose(repere(u0,n0)); b.r2=repere(g,n)*transpose(repere(g0,n0));
  vec3 z=normalize(mix(b.r2*vec3(0.,0.,1.),axe,.85*f)), y=normalize(-g-z*dot(-g,z)), y0=normalize(vec3(-g0.xy,0.));
  b.r3=mat3(cross(y,z),y,z)*transpose(mat3(cross(y0,vec3(0.,0.,1.)),y0,vec3(0.,0.,1.)));
}
Bras lesBras(float s){
  Bras b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg);
  if(gK<0||(gK==17&&s<0.)) return b;
  vec3 c=s>0.?mD:mG, a=s>0.?axD:axG; float f=gB;
  if(gK==14||gK==15){ // la charge tient au buste ; au sol, elle ne le suit plus
    vec3 h=REINS+bp+Tb*(c-REINS); c=mix(h,c+vec3(0.,-.55,.07),chg); if(gK==15&&gU<.5) f*=chg; }
  tendre(b,s,c,a,f); return b;
}
void peauBras(Bras b, float s, inout vec3 p, inout vec3 n, float rigide){
  if(lache>0.&&aUv.x>7.){ // on déroule chaque phalange autour de sa jointure
    vec3 v=p-M0*vec3(s,1.,1.); vec2 q=vec2(v.x*s,v.y); 
    if(aUv.x<15.){ const float A=.419, G=.0178; float K=1.+2.4*lache, t=atan(q.y,q.x); if(t>1.6) t-=6.28318; t=min(t,A);
      float a=A-(A-t)/K, l=length(q)-G+G*K; q=G*(1.-K)*vec2(cos(A),sin(A))+l*vec2(cos(a),sin(a)); }
    else { vec2 o=vec2(.006,.026); q=o+rot(-.2*lache)*(q-o); vec2 t=vec2(q.y,v.z)-vec2(.026,.01); t=rot(.75*lache)*t; q.y=.026+t.x; v.z=.01+t.y; }
    v.x=q.x*s; v.y=q.y; p=M0*vec3(s,1.,1.)+v; }
  vec3 k=vec3(s,1.,1.); float e=smoothstep(.79,.675,p.y), m=smoothstep(.588,.548,p.y); if(rigide>.5) e=m=1.;
  p=mix(mix(b.s+b.r1*(p-S0*k),b.e+b.r2*(p-E0*k),e),b.m+b.r3*(p-M0*k),m); n=mix(mix(b.r1*n,b.r2*n,e),b.r3*n,m);
}
/** ce que la bataille ajoute au corps : lances, boucliers, arcs */
void armer(int os, inout vec3 p, inout vec3 n){
  float g=iAnim.z; int k=int(g); float u=fract(g); Pose q=qp; vec3 hd=BD.m;
  if(nu&&(os==12||iAnim.w>0.)){ p=vec3(0.,-9.,0.); return; } // ce qu'il a lâché est dessiné ailleurs
  if(os==13){ // la prise glisse vers l'arrière à mesure que la lance se couche
    vec3 v=p-M0; v.y-=.32*clamp(q.l/1.42,0.,1.); v.yz=rot(q.l)*v.yz; n.yz=rot(q.l)*n.yz; p=hd+v; return; }
  if(os==17){ vec3 v=p-M0;
    if(k==9&&u>.12&&u<.72){ float t=uT*15.+iAnim.x; vec3 d=vec3(cos(t),-.12,sin(t)); v=d*-v.y+vec3(v.x,v.z,0.); }
    p=hd+v; return; }
  Bras L=BG; const vec3 MG=M0*vec3(-1.,1.,1.);
  if(os==12){
    float av=max(q.b-1.,0.), ba=clamp(q.b,-1.,1.);
    vec3 c0=vec3(-.27,.62,.06), c=L.e+L.r2*(c0-E0*vec3(-1.,1.,1.));
    vec3 v=p-c0; mat2 r=rot(-1.5708*ba); v.xz=r*v.xz; n.xz=r*n.xz; mat2 h=rot(-.62*av); v.yz=h*v.yz; n.yz=h*n.yz;
    vec3 but=bp+(ba<0.?vec3(0.,.78,-.2):mix(vec3(-.09,.8,.3),vec3(-.05,1.07,.3),av));
    c=mix(c,but,abs(ba)); c.z+=max(0.,L.m.z+.05-c.z)*max(ba,0.)*(1.-av); // jamais le poing à travers la peau du bouclier
    p=c+v; return; }
  // l'arc reste droit et pointé, quoi que fasse l'épaule
  vec3 hg=L.m; float bande=k==6?smoothstep(.16,.3,u)*step(u,.72):0.;
  vec3 encoche=mix(hg+vec3(0.,0.,-.09),hd,bande);
  // bras tendu, le bois se couche autant que le trait monte
  float hausse=k==6?.1*venu*smoothstep(.1,.5,u)*(1.-smoothstep(.86,1.,u)):0.;
  if(os==9||os==10){ p.yz=rot(-hausse)*(p.yz-MG.yz)+MG.yz; n.yz=rot(-hausse)*n.yz; }
  if(os==9){ p=hg+p-MG; return; }
  if(os==10){ float w=1.-abs(p.y-MG.y)/.35; vec3 v=p-MG; p=hg+mix(v,vec3(v.x*.2,0.,0.)+encoche-hg,clamp(w,0.,1.)*step(.001,bande)); return; }
  if(os==11){ // la flèche encochée ne paraît qu'une fois la main à la corde
    vec3 d=normalize(hg+vec3(0.,.03,.02)-encoche); vec3 e=normalize(cross(vec3(0,1,0),d)); vec3 f=cross(d,e);
    p=encoche+(e*p.x+f*p.y+d*p.z)*step(.02,bande); n=e*n.x+f*n.y+d*n.z; }
}
/** un outil tenu : à l'ouvrage il suit sa course, sinon il pend au poing */
void outil(float s, inout vec3 p, inout vec3 n){
  Bras b; vec3 O=s>0.?oO:lO, D=s>0.?oD:lD, U=s>0.?oU:lU, v=p-M0*vec3(s,1.,1.);
  b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg);
  float f=gK<0?0.:gB; O=mix(b.m,O,f); D=normalize(mix(b.r2*vec3(0.,0.,1.),D,f)); U=mix(b.r2*vec3(0.,1.,0.),U,f); U=normalize(U-D*dot(U,D));
  mat3 r=mat3(cross(U,D),U,D); p=O+r*v; n=r*n;
}
/** l'os d'un corps humain ou de ce qu'il porte ; vrai si le sommet en était un */
bool humain(int os, float ph, inout vec3 p, inout vec3 n){
  if(os<3||os==5||os==6||os==7||os==8||os==15||os==16||os==18||os==19) return false;
  animer(ph);
  float cote=os==22||os==33||os==24||os==4||os==28?1.:-1.;
  if(os==31&&aUv.x>30.){ // l'œil vit : la paupière tombe en un éclair, la prunelle saute d'un point à l'autre. aUv porte son centre, voir personnages.ts
    float k=aUv.x>50.?1.:0., t=uT*.31+gr*5., i=floor(uT*.7+gr*3.); vec2 c=vec2(aUv.x-(k>.5?60.:40.),aUv.y), q=vec2(p.y,p.z)-c;
    if(k>.5) q=rot(.66*smoothstep(.965,.98,fract(t))*smoothstep(1.,.985,fract(t)))*q;
    else p.x+=q.y*.24*(fract(sin(i*12.99+gr)*437.5)-.5);
    p.yz=q+c; }
  if(os==20||os==31) tronc(p,n,os==31?1.:smoothstep(.985,1.045,p.y));
  else if(os==21||os==22||os==32||os==33){ Jambe j=jg; if(cote>0.) j=jd; jambe(j,cote,os>30?1.:0.,p,n); }
  else if(os==23||os==24||os==3||os==4) peauBras(lesBras(cote),cote,p,n,os<5?1.:0.);
  else if(os==27) etoffe(p,n);
  else if(os==14) cape(p,n);
  else if(os==28||os==25) outil(cote,p,n);
  else if(os==29){ vec3 h=REINS+bp+Tb*(p-REINS); p=mix(h,p+vec3(0.,-.55,.07),chg); n=mix(Tb*n,n,chg); }
  else if(os==30){}
  else { BD=lesBras(1.); BG=lesBras(-1.); armer(os,p,n); }
  // le tailleur modèle face à lui : sa droite est notre gauche
  p.x=-p.x; n.x=-n.x; return true;
}
/** bêtes et engins */
void machine(int os, float ph, inout vec3 p, inout vec3 n){
  if(os==15){ // la roue tourne autour de son essieu, inscrit dans le sommet
    vec2 c=vec2(.34,aCol.a*6.-4.); p.yz=rot(-ph)*(p.yz-c)+c; n.yz=rot(-ph)*n.yz; }
  else if(os==16){ float c=coup(clamp(-iAnim.z-2.,0.,1.))*aCol.a; p.z+=c*.5; p.y+=c*c*.07; }
  else if(os==18){ p.yz=rot(-iAnim.y)*p.yz; n.yz=rot(-iAnim.y)*n.yz; }
  else if(os==1||os==2){ // la cuisse reste dans le corps, le canon se plie quand la patte revient devant
    float s=os==1?1.:-1., a=sin(ph)*.75*iAnim.y*s*smoothstep(.66,.44,p.y), f=max(0.,-cos(ph)*s)*min(iAnim.y,1.)*max(0.,.28-p.y);
    p.yz+=vec2(.45,-.95)*f; p.y-=.5; p.yz=rot(a)*p.yz; n.yz=rot(a)*n.yz; p.y+=.5; }
  else if(os==5||os==6){ // l'aile bat du poignet : le bout suit avec retard et se referme en remontant ; geste 1, elle plane
    float s=os==5?1.:-1., w=uT*(5.+iAnim.y)+iAnim.x, e=aCol.a, v=1.-iAnim.z, b=(sin(w)*.6*v-.12*iAnim.z+e*e*.62*sin(w-1.15)*v)*s;
    p.x*=1.-.2*e*max(0.,-cos(w))*v; p.xy=rot(b)*p.xy; n.xy=rot(b)*n.xy; }
  else if(os==7){ // l'échine d'une bête : elle respire, tourne la tête, bat de la queue
    float t=smoothstep(.28,.8,p.z), q=max(-p.z-.42,0.), g=iAnim.x; p.x*=1.+.02*sin(uT*1.9+g); p.x+=t*.085*sin(uT*.43+g)*sin(uT*.29+g*2.)+q*.8*(.25+iAnim.y)*sin(uT*(4.+4.*iAnim.y)+g); p.y+=t*(.022*sin(uT*.61+g*3.)+.03*iAnim.y*sin(ph*2.)); }
}
void placer(out vec3 P, out vec3 N){
  vec3 p=aPos; vec3 n=aNor.xyz;
  int os=int(aMat.y+.5); int mat=int(aMat.x+.5);
  float ph=phase();
  bool vif=humain(os,ph,p,n);
  if(!vif&&os>0) machine(os,ph,p,n);
  if(iAnim.w>0.){ // la chute : à la renverse, face contre terre, ou sur un flanc
    // 4 : les genoux cèdent d'abord, puis il verse en avant ; 5 : en arrière
    float w=mod(iAnim.w,16.); int v=int(w*.5); float u=w-2.*float(v);
    if(v>3){ u=smoothstep(.36,1.,u); v=5-v; }
    // les bras s'ouvrent, l'arme roule avec la main
    float cote=os==3||os==12||os==23||os==25?1.:os==4||os==13||os==17||os==24||os==28?-1.:0.;
    if(cote!=0.&&v>0){ mat2 r=rot(cote*u*(v==1?1.1:.6)); p.xy=r*(p.xy-vec2(cote*.13,.94))+vec2(cote*.13,.94); n.xy=r*n.xy; }
    if(v<2){ float a=(v==0?-1.5:1.5)*u; p.yz=rot(a)*p.yz; n.yz=rot(a)*n.yz; p.y+=u*(v==0?.1:.11); }
    else { float a=(v==2?1.6:-1.6)*u; p.xy=rot(a)*p.xy; n.xy=rot(a)*n.xy; p.y+=u*.15; }
  }
  if(!vif&&os!=18) p.y-=.5*(1.-cos(sin(ph)*.65*iAnim.y)); // jambes ouvertes, la bête descend : le pied reste au sol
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
