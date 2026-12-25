import { CARRURE, QUI } from './individus'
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
 * pour un tireur de combien il lève son trait, de 0 à 7 ; s'il a jeté son bouclier ;
 * à quel point il souffre (0 à 3) ; et si son arme est une lame, qui se tient haute.
 */
export const enArmes = (cote: number, d = 0, nu = false, mal = 0, lame = false): number => -1 - Math.round((Math.max(-1, Math.min(1, cote / 1.5708)) + 1) * 31) - 64 * d - (nu ? 512 : 0) - 1024 * mal - (lame ? 4096 : 0)
/**
 * Celle d'un corps qui tombe : `sorte` dit comment (voir `placer`), `u` où il en est ; `nu` quand ses armes ont
 * roulé plus loin. Ses jambes ne courent plus : les cases de la phase et de la marche disent la pente du sol où il
 * se couche, vers sa gauche et devant lui (hauteur gagnée par unité).
 */
export const enChute = (sorte: number, u: number, nu = false): number => sorte * 2 + Math.max(0.001, Math.min(1.99, u)) + (nu ? 16 : 0)

const v3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(4)).join(',')})`
const f1 = (x: number) => x.toFixed(4)

/** ce que porte chaque sommet du modèle */
const SOMMET = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=3) in vec2 aUv;
${OCTETS}
`
/** ce que l'on sait de chaque homme, et l'heure */
const EXEMPLAIRE = /* glsl */ `
layout(location=5) in vec4 iPos;   // xyz, lacet
layout(location=6) in vec4 iCol;   // teinte rvb, échelle
layout(location=7) in vec4 iAnim;  // phase, marche, geste, chute (négative : voir enPaix)
uniform float uT;
/** où en est la foulée, en radians */
float phase(){ return uT*7.5*(.4+iAnim.y)+iAnim.x; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
${QUI}`
/** ce qui n'intéresse que le tracé */
const TRACE = /* glsl */ `
uniform vec4 uMod;                 // étirement vertical, coupe, vent, -
uniform vec4 uTraine;              // la cape du chef, voir traine.ts : allure ressentie, écart de côté, phase, présence
uniform vec2 uChef;                // où il se tient : c'est ainsi que sa cape le reconnaît
`
/** les mots communs à la posture et au corps qui la prend */
const SOCLE = /* glsl */ `
// ── les gestes de guerre : voir COMBAT et OS_G dans engins.ts ──
// d, g : épaules ; cd, cg : coudes ; l : lance (0 droite, 1,5 couchée) ; b : bouclier
// (0 au bras, 1 devant, 2 dessus, -1 au dos) ; pl, tw : buste penché, tourné ; av : fente ; ec : jambes
struct Pose{ float d,cd,g,cg,l,b,pl,tw,av,ec; };
float gr, cote, venu, mal; bool lame;                   // graine ; de quel côté il marche, d'où vient le coup reçu, combien il souffre, s'il tient une lame : voir enArmes
// Une arme a une trajectoire, le bras la suit. Où vont les poings, dans le repère du bassin ; le côté où se range
// chaque coude ; l'axe de l'arme. w : combien ils y tiennent, 0 quand le bras va au naturel.
vec3 vD, vG, pD, pG, fer; float wD, wG, wF;
float bas, inc, hw, hoche;                              // accroupi ; buste versé ; hanches de profil ; la tête qui pique
// le bélier : on le retire lentement (-1), il part d'un trait (+1 à mi-course), il revient
float coup(float u){ return u<.4?-smoothstep(0.,.36,u):u<.52?mix(-1.,1.,smoothstep(.4,.52,u)):1.-smoothstep(.62,1.,u); }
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
/** la même d'une image à l'autre, et pour tout ce qu'il porte : ni sa taille ni le dieu qui le bénit n'y entrent */
float graine(){ float q=qui(); return 91.9+(q>.5?q*.618034:dot(vec3(mod(iCol.rg,4.),iCol.b),vec3(17.3,9.1,23.7))); } // au-delà de 4, le rouge dit quel dieu l'a béni, le vert qui il est
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 repere(vec3 u, vec3 n){ return mat3(u,n,cross(u,n)); }
/** le repère du buste : penché, incliné, tourné */
mat3 buste(){ float a=cos(cr), b=sin(cr), e=cos(ct), f=sin(ct); return mat3(e,0.,-f, 0.,1.,0., f,0.,e)*mat3(a,b,0., -b,a,0., 0.,0.,1.)*rx(cp); }
float smin(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
`
/** la posture d'un homme : tout ce qui ne dépend pas du sommet */
const POSTURE = /* glsl */ `
Pose meler(Pose a, Pose b, float t){ return Pose(mix(a.d,b.d,t),mix(a.cd,b.cd,t),mix(a.g,b.g,t),mix(a.cg,b.cg,t),mix(a.l,b.l,t),mix(a.b,b.b,t),mix(a.pl,b.pl,t),mix(a.tw,b.tw,t),mix(a.av,b.av,t),mix(a.ec,b.ec,t)); }
/** le chemin d'un coup : il s'arme en A, part par M, touche en C à 0,52, finit sa course en S */
vec3 course(float u, vec3 A, vec3 M, vec3 C, vec3 S){ float t=clamp((u-.4)/.12,0.,1.); t*=t*(1.6-.6*t)*.4+.6; return u<.52?mix(mix(A,M,t),mix(M,C,t),t):mix(C,S,smoothstep(.55,.74,u)); }
Pose guerre(int k, float u, float ph, Pose repos){
  // chacun tient sa garde à sa façon, et la reprend sans cesse : bouclier haut ou bas, lance au flanc ou par-dessus l'orle, lame haute, buste rentré ou droit
  float h1=fract(gr*1.37)-.5, h2=fract(gr*2.61)-.5, h3=fract(gr*4.19)-.5, o1=sin(uT*(.9+h1*.7)+gr*5.), o2=sin(uT*(.55+h2*.5)+gr*9.);
  bool haute=!lame&&h2>.1; float w0=lame||haute?1.:0.;
  Pose garde=Pose(.28+.5*h1+.07*o1,-.75-.55*h2-.05*o2,-.6-.55*h3-.09*o2,-1.1+.45*h1+.05*o1,haute?1.52+.04*o1:1.42-.3*(h2+.5)+.05*o1,1.+.3*h3+.07*o2,.08+.2*h2+.025*o1,.25+.45*h1+.08*o2,.035*o1,.3+.2*h3+.03*o2);
  vec3 G=lame?vec3(.27+.05*h1,.79+.1*h3+.015*o1,.17+.03*o2):vec3(.28,1.07+.015*o1,.03+.02*o2), GF=lame?normalize(vec3(-.2+.4*h1,.9,.5+.5*h3)):vec3(0.,0.,1.);
  vec3 K=G, KF=GF; pD=vec3(.85,-.5,-.3); pG=vec3(-.6,-.72,-.42);
  // le bassin mène, le buste suit, le bras finit
  float a=smoothstep(0.,.34,u)*(1.-smoothstep(.38,.5,u)), vb=smoothstep(.35,.48,u)*(1.-smoothstep(.66,1.,u)), v=smoothstep(.39,.52,u)*(1.-smoothstep(.64,1.,u)), t=smoothstep(0.,.18,u)*(1.-smoothstep(.76,1.,u)), tc=smoothstep(.4,.52,u);
  Pose q=garde; wD=wF=w0; bool porte=k==4||k==5||k==14||k==16||k==17||k==42||k==40;
  if(k==4){ // d'estoc, le long du bouclier
    K=course(u,vec3(.3,.78,-.17),vec3(.3,.9,.16),vec3(.18,.93,.47),vec3(.21,.9,.32)); q.l=mix(q.l,mix(1.5,1.58,tc),t);
    q.tw+=.38*a-.8*v; q.pl+=-.08*a+.24*v; q.av=-.06*a+.2*vb; q.ec+=.1*a+.34*vb; bas=.02*a+.05*vb; }
  else if(k==14){ // par-dessus l'orle : la pointe plonge au cou
    K=course(u,vec3(.27,1.13,-.13),vec3(.25,1.2,.18),vec3(.15,1.07,.5),vec3(.19,1.06,.32)); q.l=mix(q.l,mix(1.52,1.8,tc),t); pD=vec3(1.,-.25,-.2);
    q.tw+=.38*a-.75*v; q.pl+=-.12*a+.22*v; q.av=-.06*a+.18*vb; q.ec+=.1*a+.3*vb; bas=.03*vb; q.b=mix(q.b,1.12,t); }
  else if(k==17){ // d'en bas : on se fend, la pointe cherche la cuisse
    K=course(u,vec3(.3,.68,-.14),vec3(.31,.68,.14),vec3(.2,.72,.47),vec3(.23,.74,.3)); q.l=mix(q.l,mix(1.6,1.74,tc),t);
    q.tw+=.32*a-.75*v; q.pl+=.1*a+.36*v; q.av=-.07*a+.27*vb; q.ec+=.1*a+.44*vb; bas=.05*a+.09*vb; }
  else if(k==5){ // de taille : la lame tombe de l'épaule et traverse
    K=course(u,vec3(.27,1.14,-.07),vec3(.28,1.24,.26),vec3(.1,.92,.5),vec3(-.1,.7,.36)); KF=course(u,vec3(-.05,.62,-.78),vec3(.05,1.1,.25),vec3(-.12,.28,.95),vec3(-.62,-.62,.48)); pD=vec3(1.,-.35,-.2);
    q.tw+=.42*a-.85*v; q.pl+=-.13*a+.3*v; q.av=-.05*a+.18*vb; q.ec+=.1*a+.3*vb; bas=.05*vb; q.b=mix(q.b,.6,t); }
  else if(k==16){ // le revers : la lame part de l'autre épaule et fauche à plat
    K=course(u,vec3(-.02,1.07,.23),vec3(.04,1.08,.43),vec3(.17,.99,.44),vec3(.38,.9,.17)); KF=course(u,vec3(-.92,.3,-.25),vec3(-.6,.15,.85),vec3(.12,.05,1.),vec3(.92,-.12,.3)); pD=vec3(.8,-.55,.2);
    q.tw+=-.7*a+.28*v; q.pl+=.1*a+.16*v; q.av=-.04*a+.16*vb; q.ec+=.1*a+.25*vb; bas=.04*vb; q.b=mix(q.b,.6,t); }
  else if(k==42){ // la hache à deux mains : le bouclier passe au dos, elle monte derrière la tête et tombe de tout le poids
    K=course(u,vec3(.1,1.13,-.01),vec3(.14,1.24,.3),vec3(.05,.83,.5),vec3(-.02,.62,.38)); KF=course(u,vec3(.12,.42,-.9),vec3(.05,1.15,.15),vec3(-.04,-.02,1.),vec3(-.12,-.78,.62)); pD=vec3(1.,-.3,0.);
    q.tw+=.3*a-.3*v; q.pl+=-.16*a+.44*v; q.av=-.05*a+.14*vb; q.ec+=.15*a+.32*vb; bas=.07*vb; q.b=mix(q.b,-1.,smoothstep(0.,.12,u)*(1.-smoothstep(.9,1.,u))); }
  else if(k==40){ // le javelot, la torche : on s'ouvre loin derrière, et tout le corps passe devant
    K=course(u,vec3(.2,1.12,-.35),vec3(.24,1.27,.05),vec3(.12,1.12,.36),vec3(-.04,.8,.3)); KF=course(u,vec3(.1,.8,-.6),vec3(0.,1.1,.1),vec3(-.1,.5,.85),vec3(-.3,-.4,.8)); pD=vec3(1.,-.3,-.3);
    q.l=mix(q.l,mix(1.36,1.5,tc),t); q.g=mix(q.g,-1.25,a); q.cg=mix(q.cg,-.5,a); q.tw+=.7*a-.75*v; q.pl+=-.2*a+.32*v; q.av=-.1*a+.22*vb; q.ec+=.28*a+.34*vb; q.b=mix(q.b,.5,t); }
  else if(k==6){ // l'archer en quatre temps : il encoche l'arc bas, monte et bande jusqu'à la mâchoire, vise, lâche
    float m=smoothstep(0.,.1,u)*(1.-smoothstep(.88,1.,u)), e=smoothstep(.1,.26,u)*(1.-smoothstep(.84,.98,u)), d=smoothstep(.2,.52,u), r=smoothstep(.72,.765,u), h=.1*venu*e, r2=smoothstep(.72,.75,u)*(1.-smoothstep(.75,.86,u));
    q=meler(repos,Pose(0.,0.,0.,0.,0.,0.,mix(.1,-.03,e)-.35*h,mix(.55,1.12,e),0.,.34),m);
    vG=mix(vec3(-.13,.73,.33),vec3(-.03,.975-.02*r2,.55+.012*r2),e); vG.yz=vec2(1.02,.05)+rot(-h)*(vG.yz-vec2(1.02,.05));
    vec3 c=mix(vG+vec3(.02,.02,-.1),vec3(.045,1.02,.055),d); vD=mix(c,vec3(.2,1.0,-.12),r); vD.y+=.003*sin(uT*9.+gr)*d*(1.-r);
    pD=vec3(.45,mix(-.6,-.06,e),-1.); pG=vec3(-.6,-.8,.1); wD=wG=m; hw=.6*m*mix(.5,1.,e); hoche=.04*e; fer=normalize(vG-vD+vec3(0.,0.,1e-3)); wF=0.; return q; }
  else if(k==9){ // la fronde tourne au-dessus de l'épaule, puis tout part devant
    float m=smoothstep(0.,.14,u)*(1.-smoothstep(.84,1.,u)), r=smoothstep(.64,.73,u), s=smoothstep(.73,.84,u), w=uT*15.+iAnim.x;
    q=meler(repos,Pose(0.,0.,-.75-.35*(1.-r),-.5,0.,0.,mix(-.08,.26,r),mix(.45,-.5,r),mix(-.04,.12,r),.42),m);
    vD=mix(mix(vec3(.27+.025*cos(w),1.14,.0+.025*sin(w)),vec3(.12,1.12,.38),r),vec3(-.02,.78,.3),s); pD=vec3(1.,-.35,-.2); wD=m; wF=0.; return q; }
  else if(k==7||k==41){ // touché : l'épaule part du côté où le coup l'envoie, le genou plie, la tête suit ; 41 : il met un genou à terre
    float A=1.+.25*mal+(k==41?.5:0.), r=(k==41?smoothstep(0.,.2,u)*(1.-smoothstep(.55,1.,u)):smoothstep(0.,.15,u)*(1.-smoothstep(.3,1.,u)))*A, s=venu>2.5||venu<.5?(h1>0.?1.:-1.):venu>1.5?1.:-1.;
    q.b=mix(q.b,.75,min(1.,r)); q.ec+=(k==41?.12:.05)*r; bas=(k==41?.13:.05)*r; inc=.17*s*r*(venu>.5&&venu<2.5?1.3:.8); q.tw+=-s*.55*r; hoche=(venu>2.5?-.35:.4)*r; q.g+=.3*r; K+=vec3(.05,-.09,-.06)*r; q.d+=.3*r;
    if(venu>2.5){ q.pl+=.32*r; q.av=.12*r; } else { q.pl+=(k==41?.3:venu>.5?.05:-.22)*r; q.av=(k==41?.03:-.1)*r; } }
  else if(k==8){ q=meler(repos,garde,u); wD=wF=w0*u; }
  else if(k==10){ q=Pose(0.,0.,0.,0.,0.,0.,.4,0.,0.,.25); vD=vec3(.2,.74,.34); vG=vec3(-.2,.74,.34); fer=vec3(0.,0.,1.); wD=wG=1.; wF=0.; return q; }
  else if(k==11){ q=meler(garde,Pose(.1,-.5,-1.3,-1.2,.12,2.,.2,.1,0.,.42),u); vG=vec3(-.09,1.1,.24); wG=u; wD=wF=w0*(1.-u); bas=.07*u; }
  else if(k==12){ q=Pose(0.,0.,0.,0.,.25,-1.,.06,0.,0.,0.); float s=.15*sin(ph); vD=vec3(.13,1.01+s,.29); vG=vec3(-.13,1.01-s,.29); wD=wG=1.; wF=0.; return q; }
  else if(k==13){ q=meler(garde,Pose(0.,0.,-.3,-.4,.1,.35,-.08,0.,0.,.2),u); K=mix(w0>0.?G:vec3(.28,1.13,.1),vec3(.28,1.12+.05*sin(uT*7.+gr),.1),u); KF=normalize(mix(GF,vec3(0.,1.,.12),u)); wD=max(w0,u); wF=wD; pD=vec3(1.,-.6,-.1); }
  else if(k==15){ // la parade : le bouclier va au coup, l'encaisse, et rend
    float r=smoothstep(0.,.3,u)*(1.-smoothstep(.6,1.,u)), h=smoothstep(.34,.4,u)*(1.-smoothstep(.42,.85,u));
    q.b=1.+.38*r; q.g-=.5*r; q.tw-=.35*r-.35*h; q.pl+=.14*r-.3*h; q.av=.05*r-.14*h; q.ec+=.2*r; q.d+=.25*r; bas=.04*r+.04*h; }
  else if(k==18){ // l'esquive : le buste s'efface, le pied suit
    float r=smoothstep(0.,.3,u)*(1.-smoothstep(.5,1.,u)), s=venu>1.5?1.:-1.; q.pl-=.2*r; q.tw-=s*.8*r; inc=s*.18*r; q.av=-.2*r; q.ec+=.3*r; bas=.04*r; }
  if(porte){ wD=max(w0,t); wF=wD; vD=w0>0.?mix(G,K,t):K; fer=w0>0.?mix(GF,KF,t):KF; } else if(wD>0.){ vD=K; fer=KF; }
  if(!lame&&k!=40) fer=vec3(0.,cos(q.l),sin(q.l))*(vD.y>1.?-1.:1.); // par-dessus, le pouce regarde le talon de la lance
  if(k==42){ wG=t; vG=vD-normalize(fer)*.15; pG=vec3(-1.,-.3,0.); }
  // qui souffre se voûte, baisse la garde ; plus mal encore, il se tient le flanc
  if(mal>.5&&(k==8||k==13)){ float b=mal/3.*(k==8?u:1.); q.pl+=.24*b; q.g+=.35*b; q.b*=1.-.75*b; bas+=.035*b; hoche+=.3*b; q.l=mix(q.l,.55,b*(1.-w0)); if(mal>1.5){ vG=vec3(-.1,.76,.135); pG=vec3(-1.,-.4,-.3); wG=k==8?u:1.; vD.y-=.1*b; } }
  return q;
}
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
  bool arme=g>3.5&&g<19.5||g>39.5;
  cote=venu=choir=mal=0.; nu=lame=false; vD=vG=pD=pG=vec3(0.); fer=vec3(0.,0.,1.); wD=wG=wF=bas=inc=hw=hoche=0.; if(w>0.) gM=0.; // un corps qui tombe ne court plus
  if(arme&&w<-.5){ float q=-w-1.; cote=(mod(q,64.)/31.-1.)*1.5708; q=floor(q/64.); venu=mod(q,8.); q=floor(q/8.); nu=mod(q,2.)>.5; q=floor(q/2.); mal=mod(q,4.); lame=q>3.5; }
  else if(w<-.5){ float q=-w-1.; gB=mod(q,64.)/63.; tl=(floor(q/64.)-256.)/200.; }
  if(g>19.5&&!arme){ gK=int(g)-20; gU=fract(g); }
  else if(g<-.5){ gK=14; }
  else if(g>.001&&g<3.5){ gK=g>2.5?9:g>1.5?5:0; gU=fract(uT*(g>1.5?.62:1.1)+iAnim.x*.37); if(g<1.) gB=min(1.,g*4.); }
  // rien dans la main : les doigts s'ouvrent
  lache=w>-.5||arme?0.:gK<0?gB:gK==18||gK==14||gK==15?1.:0.;
  float c=smoothstep(.6,1.,gM), mm=smoothstep(0.,.16,gM), wk=min(1.,gM/.42);
  // les bras au naturel : ils répondent à la jambe opposée, et se plient quand on court
  float o=cos(ph), lent=sin(uT*.7+gr);
  float am=wk*mix(.36,.72,c), ba=mix(-.02,.12,c);
  qp=Pose(-am*o+ba+.02*lent,-.1-wk*mix(.16-.14*o,1.35-.25*o,c),am*o+ba-.02*lent,-.1-wk*mix(.16+.14*o,1.35+.25*o,c),0.,0.,0.,0.,0.,0.);
  if(arme) qp=guerre(int(g),fract(g),ph,qp);
  if(gK>=0){ ouvrage(gK,gU); cp*=gB; ct*=gB; tp*=gB; accr*=gB; ecj*=gB; }
  if(arme){ cp=qp.pl; ct=qp.tw; bp.z=qp.av; ecj=qp.ec; accr=bas; tp=hoche; }
  if(mal>0.){ float b=mal*max(0.,sin(ph))*mm; accr+=.02*b; inc+=.05*b; cp+=.03*b; } // il boite : tout le corps verse sur la bonne jambe
  float lg=0., ld=0.;
  if(w>0.){ // en tombant, les genoux cèdent, les bras battent l'air ; à terre, chacun se pose à sa façon
    nu=w>15.5; float q=mod(w,16.), v=floor(q*.5), u=min(1.,q-2.*v), e=fract(gr*7.13), f=fract(gr*3.71), m=smoothstep(.1,.9,u), h=sin(3.1416*min(1.,u*1.1)); bool genoux=v>3.5&&v<5.5||v>6.5, ventre=v>.5&&v<1.5||v>3.5&&v<4.5, flanc=v>1.5&&v<3.5||v>6.5;
    qp=meler(qp,Pose(0.,0.,0.,0.,1.1,.35,0.,0.,0.,0.),m); ecj=mix(ecj,ventre?.1:.12+.3*f,m);
    vec3 D=vec3(mix(.27,.5,e),mix(.64,1.06,f),ventre?.075:-.05), A=vec3(-mix(.27,.5,f),mix(1.08,.66,e),D.z), vol=ventre?vec3(-.1,.1,.34):vec3(0.,.12,.3); if(flanc){ D=vec3(mix(-.02,.14,e),mix(.62,.84,f),.3); A=vec3(-mix(-.02,.14,f),mix(.9,.7,e),.32); } // sur le flanc, les bras retombent devant lui
    vD=mix(wD>0.?vD:D,D,m)+vol*h*(1.-m*.6); vG=mix(wG>0.?vG:A,A,m)+vol*vec3(-1.,1.,1.)*h*(1.-m*.6); wD=max(wD,m); wG=max(wG,m); wF*=1.-m; pD=vec3(.6,-.8,ventre?.1:-.1); pG=vec3(-.6,-.8,ventre?.1:-.1);
    choir=genoux?smoothstep(0.,.42,u)*(1.-.75*smoothstep(.6,1.,u)):0.; if(ventre) choir*=1.-smoothstep(.6,1.,u);
    accr=max(accr*(1.-m),choir*.27+(ventre?.012:.05*e)*m+(genoux?0.:.1*h*(1.-m))); cp=mix(cp,.16*(e-.5)+(flanc?.3:0.),m)+(v<.5||v>5.5&&v<6.5?.55:ventre?-.2:.15)*h*(1.-m*.5); ct=mix(ct,.4*(f-.5),m); inc*=1.-m; hoche=(v<.5||v>4.5&&v<6.5?.5:-.3)*h; tp=mix(tp,0.,m)+hoche; tl=.9*(e-.5)*m; bp.z*=1.-m;
    if(!ventre){ lg=(flanc?.2:.17*step(.45,f))*m; ld=(flanc?.09:.17*step(f,.25))*m; } }
  // au repos, le poids passe d'une jambe à l'autre, et l'on respire
  float seul=(1.-mm)*(1.-min(1.,ecj*5.)), k=clamp(sin(uT*.21+gr*3.1)*2.4,-1.,1.); k*=1.5-.5*k*k; k*=seul;
  tl+=(1.-mm)*(gK>=0||arme?0.:.32*sin(uT*.37+gr*1.3)*sin(uT*.23+gr*2.7));
  // le bassin accompagne le pas ; les épaules le contrarient
  bl=mix(.16,.22,c)*o*wk*mm-.35*cote*mm+hw; br=-(mix(.045,.03,c)*sin(ph))*wk*mm+.055*k;
  bp.x+=-.013*sin(ph)*wk*(1.-c)*mm-.02*k;
  ct+=-mix(.1,.26,c)*o*wk*mm*(gK==14||gK==16?.4:1.); cr=-br*.7+inc; cp+=mm*mix(.035*wk,.2+.08*(gM-1.),c);
  bp.z-=.16*sin(max(cp,0.))*(1.-mm)+.09*chg*gB;
  bp.z+=.02*c;
  // les pieds : plantés quand on est debout, déroulés quand on marche
  float fg=fract(ph/6.28318), fd=fract(ph/6.28318+.5);
  float ez=.52*sin(ecj);
  vec3 cg=vec3(CHEV,ez+.045*max(k,0.),0.), cd=vec3(CHEV,-ez+.045*max(-k,0.),0.);
  if(ecj>.01){ float a=min(.35,ecj*.9); cd=vec3(cheville(a,-ez-.02),a); }
  if(chg>0.){ float a=.55*chg*gB; cd=vec3(cheville(a,-.07*chg),a); cg.y+=.05*chg; }
  cg.x+=lg; cd.x+=ld; // un genou reste plié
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
  Tb=buste();
}
`
const BRAS = /* glsl */ `
Bras brasDe(float s, float a, float e){
  // les bras ballants retombent le long du corps
  float q=gK<0&&iAnim.z<3.5?s*.1:0., d=lache*(1.-min(1.,gM*2.)); mat3 z=mat3(cos(q),-sin(q),0., sin(q),cos(q),0., 0.,0.,1.);
  vec3 k=vec3(s,1.,1.); Bras b; b.s=REINS+bp+Tb*(S0*k-REINS); b.r1=Tb*z*rx(a); b.r2=Tb*z*mat3(cos(q),-sin(q),0., sin(q),cos(q),0., 0.,0.,1.)*rx(a+e+.24*d);
  b.e=b.s+b.r1*((E0-S0)*k); b.m=b.e+b.r2*((M0-E0)*k); b.r3=b.r2; return b;
}
`
const TENDRE = /* glsl */ `
/** la main va au point c ; f dit combien elle y tient. Le coude se range dehors et en bas. */
void tendre(inout Bras b, float s, vec3 c, vec3 axe, float f, vec3 o){
  vec3 k=vec3(s,1.,1.); c=mix(b.m,c,f); b.s.y+=.035*smoothstep(.95,1.15,c.y); b.s.z+=.03*f*smoothstep(.2,.45,c.z-b.s.z);
  vec3 v=c-b.s; float l=length(v), m=clamp(l,gK<0?.122:.07,.4545); vec3 d=v/max(l,1e-4); b.m=b.s+d*m;
  float x=(m*m-.01035)/(2.*m), h=sqrt(max(0.,.04696-x*x));
  o=normalize(o-d*dot(o,d));
  // un bras ne monte pas derrière la tête : le coude trop haut redescend autour de l'axe épaule-main
  if(gK<0&&d.y*x+o.y*h>.05){ float q=sqrt(max(1e-3,1.-d.y*d.y)); vec3 k0=(vec3(0.,-1.,0.)+d*d.y)/q, k1=o-k0*dot(o,k0); float w=clamp((d.y*x-.05)/(h*q+1e-4),-1.,1.); o=k0*w+k1/max(length(k1),1e-3)*sqrt(1.-w*w); }
  b.e=b.s+d*x+o*h;
  vec3 u=normalize(b.e-b.s), g=normalize(b.m-b.e), n=normalize(cross(o,d));
  vec3 u0=normalize((E0-S0)*k), g0=normalize((M0-E0)*k), n0=normalize(cross(u0,g0));
  b.r1=repere(u,n)*transpose(repere(u0,n0)); b.r2=repere(g,n)*transpose(repere(g0,n0));
  // la lame sort du poing un peu vers le bas : on tourne le poing pour qu'elle, elle suive l'axe
  if(gK<0&&lame&&s>0.&&wF>0.){ axe=normalize(axe); vec3 q=normalize(-g-axe*dot(-g,axe)+1e-4); axe=.892*axe+.452*q; f=max(f,1./.85*wF); }
  vec3 z=normalize(mix(b.r2*vec3(0.,0.,1.),axe,.85*f)), y=normalize(-g-z*dot(-g,z)), y0=normalize(vec3(-g0.xy,0.));
  b.r3=mat3(cross(y,z),y,z)*transpose(mat3(cross(y0,vec3(0.,0.,1.)),y0,vec3(0.,0.,1.)));
}
Bras lesBras(float s){
  Bras b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg);
  if(gK<0){ float f=s>0.?wD:wG; if(f>0.) tendre(b,s,(s>0.?vD:vG)+bp,s>0.||wG>0.&&int(iAnim.z)==42?fer:b.r2*vec3(0.,0.,1.),f,s>0.?pD:pG); return b; }
  if(gK==17&&s<0.) return b;
  vec3 c=s>0.?mD:mG, a=s>0.?axD:axG; float f=gB;
  if(gK==14||gK==15){ // la charge tient au buste ; au sol, elle ne le suit plus
    vec3 h=REINS+bp+Tb*(c-REINS); c=mix(h,c+vec3(0.,-.55,.07),chg); if(gK==15&&gU<.5) f*=chg; }
  tendre(b,s,c,a,f,vec3(s*.6,-.72,-.42)); return b;
}
`
/** chaque sommet suit son os */
const CORPS = /* glsl */ `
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
  q.y+=e.x+bp.y*.12; q.x+=bp.x+mix(jg.x,jd.x,c)*.7+bas*(.012*sin(phase()-.7)*min(1.,gM*2.)+.008*uMod.z*sin(air*1.3));
  p=mix(p,q,w); p.y=max(p.y,.012); n.yz=rot(mix(jg.a+jg.e*.5,jd.a+jd.e*.5,c)*w*.6)*n.yz;
}
/** la cape pend des épaules, s'envole avec la course, et ne rentre jamais dans la jambe qui traîne */
void cape(inout vec3 p, inout vec3 n){
  float y=p.y, t=clamp((.955-y)/.76,0.,1.); vec3 q=p; tronc(p,n,0.); vec3 a=q; a.y+=bp.y*(1.-.4*t); a.xz+=bp.xz;
  a.z+=(p.z-q.z-bp.z)*(1.-t); a.x+=(p.x-q.x-bp.x)*(1.-t*.6);
  p=mix(p,a,smoothstep(.14,.52,t));
  bool mien=uTraine.w>.5&&distance(iPos.xz,uChef)<.02;
  float dos=smoothstep(.03,-.05,q.z), v=min(1.5,mien?uTraine.x:gM);
  float jz=min(ecart(jg,y).y,ecart(jd,y).y)*smoothstep(.62,.4,y);
  float porte=min(0.,jz-bp.z)*.95;
  // jamais « temps × allure » ici : au moindre écart de vitesse, la phase sauterait
  float o=mien?uTraine.z:uT*4.2+gr;
  p.z-=dos*.012*smoothstep(.04,.2,t); // un doigt d'air : les plis de la tunique ne percent plus
  // entre deux pas, l'étoffe reste portée par l'air au lieu de battre les mollets
  if(mien) porte=smin(porte,-.2*v*smoothstep(.75,.2,y),.05);
  p.z+=dos*porte-(t*t*(.03+(mien?.09:.2)*v*v+.05*uMod.z)+.045*min(1.,v)*smoothstep(.02,.16,t))*dos; p.y+=t*t*(.07*v*v);
  if(mien) p.x-=t*t*uTraine.y;
  p.z+=dos*t*(.012+.028*v+.018*uMod.z)*sin(o-t*5.5+q.x*7.)*(1.+.8*t*min(1.,v)); p.x+=t*(.008+.018*v+.02*uMod.z)*sin(o*.7-t*3.6+q.x*3.);
  // le bras qui recule soulève l'étoffe au lieu de la percer
  float s=q.x<0.?-1.:1.; Bras b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg); float leve=0.;
  for(int i=0;i<2;i++){ vec3 h=i==0?b.s:b.e, c=i==0?b.e:b.m; h=mix(h,c,clamp((h.y-p.y)/max(h.y-c.y,.03),0.,1.));
    leve=min(leve,(h.z-(i==0?.078:.062)-p.z)*smoothstep(.15,.06,abs(p.x-h.x))*smoothstep(.17,.05,abs(p.y-h.y))); }
  p.z+=leve*smoothstep(.05,-.01,q.z); p.x+=s*.016*smoothstep(.12,.17,abs(q.x))*min(1.,v*2.); p.y+=.012*smoothstep(.09,.15,abs(q.x))*smoothstep(.3,.1,t)*min(1.,v*2.);
  p.y=max(p.y,.014); n=normalize(n+vec3(0.,.35*t*v,0.));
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
  if(nu&&(os==12||os==34||iAnim.w>0.)){ p=vec3(0.,-9.,0.); return; } // ce qu'il a lâché est dessiné ailleurs
  if(os==13){ // la prise glisse vers l'arrière à mesure que la lance se couche
    if(k==40){ if(!lame&&u>.52&&u<.94){ p=vec3(0.,-9.,0.); return; } if(lame){ hd=BG.m; q.l=.2; } } // le javelot est parti ; qui jette une torche tient sa lance dans l'autre main
    // la pointe rentre vers l'homme d'en face
    float r=atan(hd.x,1.5)*smoothstep(.9,1.4,q.l);
    vec3 v=p-M0; v.y-=.32*clamp(q.l/1.42,0.,1.); v.yz=rot(q.l)*v.yz; n.yz=rot(q.l)*n.yz; v.xz=rot(r)*v.xz; n.xz=rot(r)*n.xz; p=hd+v; return; }
  if(os==17){ vec3 v=p-M0;
    if(k==9&&u>.12&&u<.7){ float t=uT*15.+iAnim.x; vec3 d=vec3(cos(t),-.12,sin(t)); v=d*-v.y+vec3(v.x,v.z,0.); }
    p=hd+v; return; }
  Bras L=BG; const vec3 MG=M0*vec3(-1.,1.,1.);
  if(os==12||os==34){
    float av=max(q.b-1.,0.), ba=clamp(q.b,-1.,1.);
    vec3 c0=vec3(-.27,.62,.06), c=L.e+L.r2*(c0-E0*vec3(-1.,1.,1.));
    vec3 v=p-c0; mat2 r=rot(-1.5708*ba); v.xz=r*v.xz; n.xz=r*n.xz; mat2 h=rot(-.62*av); v.yz=h*v.yz; n.yz=h*n.yz;
    vec3 but=ba<0.?vec3(0.,.78,-.2):mix(vec3(-.09,.8,.3),vec3(-.05,1.07,.3),av);
    mat2 y=rot(-.35*ct*max(ba,0.)); but.xz=y*but.xz; v.xz=y*v.xz; n.xz=y*n.xz; if(ba>0.) but.y-=.06*mal; but+=bp; // il tourne avec les épaules, et s'ouvre devant le bras qui frappe
    c=mix(c,but,abs(ba)); c.z+=max(0.,L.m.z+.05-c.z)*smoothstep(0.,.35,ba)*(1.-av); // jamais le poing à travers la peau du bouclier
    p=c+v; return; }
  // l'arc reste droit et pointé, quoi que fasse l'épaule
  vec3 hg=L.m; float bande=k==6?smoothstep(.06,.12,u)*step(u,.72):0.;
  vec3 encoche=mix(hg+vec3(0.,0.,-.09),hd,bande); if(k==6&&u>.72) encoche+=vec3(.03,0.,.05)*sin(uT*170.)*exp((.72-u)*24.); // la corde vibre
  // bras tendu, le bois se couche autant que le trait monte
  float hausse=k==6?.1*venu*smoothstep(.1,.26,u)*(1.-smoothstep(.84,.98,u)):0.;
  if(os==9||os==10){ p.yz=rot(-hausse)*(p.yz-MG.yz)+MG.yz; n.yz=rot(-hausse)*n.yz; }
  if(os==9){ p=hg+p-MG; return; }
  if(os==10){ float w=1.-abs(p.y-MG.y)/.42; vec3 v=p-MG; p=hg+mix(v,vec3(v.x*.2,0.,0.)+encoche-hg,clamp(w,0.,1.)*(k==6&&u>.06?1.:0.)); return; }
  if(os==11){ // la flèche encochée ne paraît qu'une fois la main à la corde
    vec3 d=normalize(hg+vec3(0.,.03,.02)-encoche); vec3 e=normalize(cross(vec3(0,1,0),d)); vec3 f=cross(d,e);
    p=encoche+(e*p.x+f*p.y+d*p.z)*step(.02,bande); n=e*n.x+f*n.y+d*n.z; }
}
/** un outil tenu : à l'ouvrage il suit sa course, sinon il pend au poing */
void outil(float s, inout vec3 p, inout vec3 n){
  outils(); Bras b; vec3 O=s>0.?oO:lO, D=s>0.?oD:lD, U=s>0.?oU:lU, v=p-M0*vec3(s,1.,1.);
  b=brasDe(s,s>0.?qp.d:qp.g,s>0.?qp.cd:qp.cg);
  float f=gK<0?0.:gB; O=mix(b.m,O,f); D=normalize(mix(b.r2*vec3(0.,0.,1.),D,f)); U=mix(b.r2*vec3(0.,1.,0.),U,f); U=normalize(U-D*dot(U,D));
  mat3 r=mat3(cross(U,D),U,D); p=O+r*v; n=r*n;
}
/** une flèche plantée, un emblème, un cimier ne paraissent que si leur bit est mis, au-dessus de la teinte : voir armurerie.ts */
bool absente(int os){ return os>33&&mod(floor(iCol.r/floor(exp2(4.+aMat.w)+.5)),2.)<.5; }
/** l'os d'un corps humain ou de ce qu'il porte ; vrai si le sommet en était un */
bool humain(int os, float ph, inout vec3 p, inout vec3 n){
  if(os<3||os==5||os==6||os==7||os==8||os==15||os==16||os==18||os==19) return false;
  if(absente(os)){ p=vec3(0.,-9.,0.); return true; }
  animer(ph);
  float cote=os==22||os==33||os==24||os==4||os==28?1.:-1.;
  if(os==31&&aUv.x>30.){ // l'œil vit : la paupière tombe en un éclair, la prunelle saute d'un point à l'autre. aUv porte son centre, voir personnages.ts
    float k=aUv.x>50.?1.:0., t=uT*.31+gr*5., i=floor(uT*.7+gr*3.); vec2 c=vec2(aUv.x-(k>.5?60.:40.),aUv.y), q=vec2(p.y,p.z)-c;
    if(k>.5) q=rot(.66*smoothstep(.965,.98,fract(t))*smoothstep(1.,.985,fract(t)))*q;
    else p.x+=q.y*.24*(fract(sin(i*12.99+gr)*437.5)-.5);
    p.yz=q+c; }
  carrure(os,cote,p,n);
  if(os==20||os==31||os==36) tronc(p,n,os>30?1.:smoothstep(.985,1.045,p.y));
  else if(os==21||os==22||os==32||os==33){ Jambe j=jg; if(cote>0.) j=jd; jambe(j,cote,os>30?1.:0.,p,n); }
  else if(os==23||os==24||os==3||os==4) peauBras(lesBras(cote),cote,p,n,os<5?1.:0.);
  else if(os==27) etoffe(p,n);
  else if(os==14) cape(p,n);
  else if(os==28||os==25) outil(cote,p,n);
  else if(os==29){ vec3 h=REINS+bp+Tb*(p-REINS); p=mix(h,p+vec3(0.,-.55,.07),chg); n=mix(Tb*n,n,chg); }
  else if(os==30){}
  else if(os==35) tronc(p,n,0.);
  else { BD=lesBras(1.); BG=lesBras(-1.); armer(os,p,n); }
  // le tailleur modèle face à lui : sa droite est notre gauche
  p.x=-p.x; n.x=-n.x; return true;
}
/** bêtes et engins */
void machine(int os, float ph, inout vec3 p, inout vec3 n){
  if(os==15){ // la roue tourne autour de son essieu, inscrit dans le sommet
    vec2 c=vec2(.34,aCol.a*6.-4.); p.yz=rot(-ph)*(p.yz-c)+c; n.yz=rot(-ph)*n.yz; }
  else if(os==16){ float c=coup(clamp(-iAnim.z-2.,0.,1.))*aCol.a; p.z+=c*.5; p.y+=c*c*.07; }
  else if(os==18){ p.z-=aCol.a*iAnim.x; p.xy*=1.+iAnim.z; p.yz=rot(-iAnim.y)*p.yz; n.yz=rot(-iAnim.y)*n.yz; }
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
  if(os==37){ if(absente(os)) p=vec3(0.,-9.,0.); os=18; } // l'emblème d'un bouclier tombé
  bool vif=humain(os,ph,p,n);
  if(!vif&&os>0) machine(os,ph,p,n);
  if(iAnim.w>0.){ // la chute : à la renverse, face contre terre, ou sur un flanc
    // 4, 5 : les genoux cèdent d'abord, puis il verse en avant, en arrière ; 6 : projeté ; 7 : à genoux, puis sur le flanc
    float w=mod(iAnim.w,16.); int v=int(w*.5); float u=w-2.*float(v);
    if(v>3&&v!=6){ u=smoothstep(.36,1.,u); v=v==7?2:5-v; } else if(v==6) v=0;
    if(v<2){ float a=(v==0?-1.5:1.5)*u; p.yz=rot(a)*p.yz; n.yz=rot(a)*n.yz; p.y+=u*(v==0?.1:.11); }
    else { float a=(v==2?1.6:-1.6)*u; p.xy=rot(a)*p.xy; n.xy=rot(a)*n.xy; p.y+=u*.15; }
    if(vif) p.y+=(p.x*iAnim.x+p.z*iAnim.y)*u; // il épouse la pente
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

/** le tout d'une pièce : la posture y est recalculée à chaque sommet. C'est la référence, celle que mesurent les essais. */
export const DEPLACEMENT = SOMMET + EXEMPLAIRE + TRACE + SOCLE + POSTURE + 'void outils(){}' + BRAS + TENDRE + CARRURE + CORPS

/**
 * LA POSTURE, CALCULÉE UNE FOIS PAR HOMME. Elle ne dépend que de lui et de l'heure, et chacun de ses quatre mille
 * sommets la refaisait, dans l'image, dans son ombre et dans la passe nette ; et ce long calcul se compilait trois
 * fois à l'ouverture du jeu. Un programme l'écrit dans une ligne de texture ({@link POSTURES} points), les autres l'y lisent.
 *
 * Les deux listes qui suivent se répondent : ce que l'une écrit au point i, l'autre l'y relit. Voir postures.test.ts.
 */
export const POSTURES = 30
export const ECRIT = [
  'vec4(bp,gM)', 'vec4(cp,ct,cr,br)', 'vec4(bl,tl,tp,lache)', 'vec4(jg.a,jg.e,jg.p,jg.x)', 'vec4(jg.h,jd.h)', 'vec4(jd.a,jd.e,jd.p,jd.x)',
  'vec4(qp.d,qp.cd,qp.g,qp.cg)', 'vec4(qp.l,qp.b,gB,chg)', 'vec4(float(gK),gU,cote,venu)', 'vec4(mal,lame?1.:0.,nu?1.:0.,0.)',
  ...['BD', 'BG'].flatMap((b) => [`vec4(${b}.s,${b}.e.x)`, `vec4(${b}.e.yz,${b}.m.xy)`, `vec4(${b}.m.z,${b}.r1[0])`, `vec4(${b}.r1[1],${b}.r2[0].x)`, `vec4(${b}.r2[0].yz,${b}.r2[1].xy)`, `vec4(${b}.r2[1].z,${b}.r3[0])`, `vec4(${b}.r3[1],0.)`]),
  'vec4(oO,oD.x)', 'vec4(oD.yz,oU.xy)', 'vec4(oU.z,lO)', 'vec4(lD,lU.x)', 'vec4(lU.yz,0.,0.)', 'vec4(0.)',
]
/** `posture(i)` : le point i de la ligne de cet homme */
export const LIGNE = /* glsl */ `
uniform highp sampler2D uPostures; // voir postures.ts
uniform int uRang;                 // la ligne du premier exemplaire de ce dessin
vec4 posture(int i){ return texelFetch(uPostures,ivec2(i,uRang+gl_InstanceID),0); }
`
const RELIRE = /* glsl */ `
void animer(float ph){
  gr=graine(); vec4 a=posture(0), b=posture(1), c=posture(2); bp=a.xyz; gM=a.w; cp=b.x; ct=b.y; cr=b.z; br=b.w; bl=c.x; tl=c.y; tp=c.z; lache=c.w;
  a=posture(3); b=posture(4); c=posture(5); jg=Jambe(a.x,a.y,a.z,a.w,b.xy); jd=Jambe(c.x,c.y,c.z,c.w,b.zw);
  a=posture(6); b=posture(7); qp=Pose(a.x,a.y,a.z,a.w,b.x,b.y,0.,0.,0.,0.); gB=b.z; chg=b.w;
  a=posture(8); b=posture(9); gK=int(floor(a.x+.5)); gU=a.y; cote=a.z; venu=a.w; mal=b.x; lame=b.y>.5; nu=b.z>.5; Tb=buste();
}
Bras lesBras(float s){
  int i=s>0.?10:17; vec4 a=posture(i), b=posture(i+1), c=posture(i+2), d=posture(i+3), e=posture(i+4), f=posture(i+5), g=posture(i+6);
  Bras q; q.s=a.xyz; q.e=vec3(a.w,b.xy); q.m=vec3(b.zw,c.x); q.r1=repere(c.yzw,d.xyz); q.r2=repere(vec3(d.w,e.xy),vec3(e.zw,f.x)); q.r3=repere(f.yzw,g.xyz); return q;
}
/** l'outil de la main droite, ou celui de la gauche */
void outils(){ vec4 a=posture(24), b=posture(25), c=posture(26), d=posture(27), e=posture(28); oO=a.xyz; oD=vec3(a.w,b.xy); oU=vec3(b.zw,c.x); lO=c.yzw; lD=d.xyz; lU=vec3(d.w,e.xy); }
`
/** le corps qui relit sa posture */
export const DEPLACEMENT_LU = SOMMET + EXEMPLAIRE + TRACE + SOCLE + LIGNE + RELIRE + BRAS + CARRURE + CORPS

/** quinze points par passage : c'est ce que tout pilote sait faire passer du sommet au point */
const PAR_PASSAGE = POSTURES / 2
const N = Array.from({ length: PAR_PASSAGE }, (_, i) => i)
export const VS_POSTURES = /* glsl */ `#version 300 es
precision highp float;
${EXEMPLAIRE}${SOCLE}${POSTURE}${BRAS}${TENDRE}
uniform int uMoitie, uRang; uniform float uLignes;
${N.map((i) => `flat out vec4 v${i};`).join(' ')}
void main(){
  animer(phase()); BD=lesBras(1.); BG=lesBras(-1.);
  if(uMoitie==0){ ${N.map((i) => `v${i}=${ECRIT[i]};`).join(' ')} }
  else { ${N.map((i) => `v${i}=${ECRIT[i + PAR_PASSAGE]};`).join(' ')} }
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); gl_Position=vec4(float(uMoitie)+c.x-1.,(float(uRang+gl_InstanceID)+c.y)/uLignes*2.-1.,0.,1.);
}`
export const FS_POSTURES = /* glsl */ `#version 300 es
precision highp float;
${N.map((i) => `flat in vec4 v${i};`).join(' ')}
out vec4 o;
void main(){ int i=int(gl_FragCoord.x)%${PAR_PASSAGE}; o=${N.slice(0, -1).map((i) => `i==${i}?v${i}:`).join('')}v${PAR_PASSAGE - 1}; }`
