/*
 * ═══════════════════════════ LES MATIÈRES CUITES ═══════════════════════════
 *
 * Aucune image n'est chargée : au premier lancement, la carte graphique peint
 * elle-même un tableau de textures, une couche par matière. Les cuire une fois,
 * au lieu de les recalculer à chaque pixel, donne ce qui manquait : des mipmaps
 * (rien ne fourmille au loin) et un relief fin sans blocs de 2 x 2 pixels.
 *
 * Deux tableaux : la couleur (hauteur dans l'alpha), puis la pente xy, la
 * rugosité et le creux. La couleur est un FACTEUR autour de 1, rangé à moitié :
 * la teinte reste celle du sommet, et un même enduit sert au blanc et à l'ocre.
 */

export const COUCHES = ['PIERRE', 'MOELLON', 'ENDUIT', 'TUILE', 'BOIS', 'CHAUME', 'TISSU', 'MARBRE', 'TERRE', 'GRAVIER', 'HERBE', 'DALLE', 'ROCHE', 'LISSE', 'RAMEAU', 'FIL', 'ECORCE', 'GALET', 'FLEUR'] as const
export type Couche = (typeof COUCHES)[number]

/** étendue d'une couche dans le monde, en unités : au-delà, le motif se répète */
export const ETENDUE: Record<Couche, readonly [number, number]> = {
  PIERRE: [4.2, 4.16],
  MOELLON: [3.2, 3.2],
  ENDUIT: [4, 4],
  TUILE: [3, 2.94],
  BOIS: [3.84, 1.92],
  CHAUME: [2.2, 2.2],
  TISSU: [1, 1],
  MARBRE: [4, 4],
  TERRE: [4, 4],
  GRAVIER: [2.4, 2.4],
  HERBE: [3.4, 3.4],
  DALLE: [6, 6],
  ROCHE: [6, 6],
  LISSE: [1.6, 1.6],
  RAMEAU: [2, 2],
  FIL: [5.76, 0.96],
  ECORCE: [3.84, 1.92],
  GALET: [1.8, 1.8],
  FLEUR: [2, 2],
}

/** constantes de couche, à inclure dans les shaders qui lisent le tableau */
export const GLSL_COUCHES = COUCHES.map((c, i) => `const float C_${c}=${i}.;`).join('\n')

const OUTILLAGE = /* glsl */ `#version 300 es
precision highp float; precision highp int;
in vec2 vQ;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
uint mel(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v.x^v.y; }
// tout se répète : la case p modulo per
float al(vec2 p, vec2 per, float g){ p=mod(p+.01,per); return float(mel(uvec2(p)+uvec2(uint(g*131.),uint(g*977.)))&0xffffffu)/16777215.; }
vec2 al2(vec2 p, vec2 per, float g){ return vec2(al(p,per,g),al(p,per,g+3.7)); }
float br(vec2 p, vec2 per, float g){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(al(i,per,g),al(i+vec2(1,0),per,g),f.x),mix(al(i+vec2(0,1),per,g),al(i+vec2(1,1),per,g),f.x),f.y); }
float fb(vec2 p, vec2 per, float g){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*br(p,per,g+float(i)); p*=2.; per*=2.; a*=.5; } return s/.97; }
float cr(vec2 p, vec2 per, float g){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*(1.-abs(br(p,per,g+float(i))*2.-1.)); p*=2.; per*=2.; a*=.5; } return s/.97; }
// pavage de Voronoï : distance au joint, au germe, hasard, vecteur vers le germe
struct Pave{ float e; float d; float id; vec2 v; };
Pave pav(vec2 p, vec2 per, float jeu, float g){
  vec2 n=floor(p), f=fract(p), mg=vec2(0), mr=vec2(0); float md=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); vec2 r=c+.5+(al2(n+c,per,g)-.5)*jeu-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=c; } }
  float e=9.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 c=mg+vec2(x,y); vec2 r=c+.5+(al2(n+c,per,g)-.5)*jeu-f; vec2 q=r-mr; if(dot(q,q)>1e-4) e=min(e,dot(.5*(mr+r),normalize(q))); }
  return Pave(e,sqrt(md),al(n+mg,per,g+9.),mr);
}
// des cailloux épars : hauteur, hasard, bord
vec3 galets(vec2 p, vec2 per, float dens, float g){
  vec2 n=floor(p), f=fract(p); vec3 o=vec3(0);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); float k=al(n+c,per,g+5.); if(k>dens) continue;
    vec2 r=c+al2(n+c,per,g)-f; float a=k*40.; r=mat2(cos(a),sin(a),-sin(a),cos(a))*r; float t=mix(.18,.46,al(n+c,per,g+7.)); r/=t*vec2(1.,.72);
    float h=1.-dot(r,r); if(h>0.&&sqrt(h)*t>o.x) o=vec3(sqrt(h)*t,al(n+c,per,g+8.),smoothstep(0.,.45,h)); }
  return o;
}
#define PI 3.14159265
void main(){ vec2 q=vQ; vec3 a=vec3(1); float h=0., r=.9, c=1.;
`
const FIN = /* glsl */ `
oA=vec4(max(a,0.),h); oB=vec4(clamp(r,0.,1.),clamp(c,0.,1.),0.,1.); }`

/** h : hauteur en unités du monde ; r : rugosité ; c : creux (1 à l'air libre) */
const CORPS: Record<Couche, string> = {
  // huit assises de pierres de taille, joints vifs, arêtes émoussées
  PIERRE: /* glsl */ `
  vec2 p=q*vec2(4.,8.); vec2 on=vec2(fb(q*9.,vec2(9.),1.),fb(q*9.,vec2(9.),2.))-.5; p+=on*vec2(.045,.07);
  float l=floor(p.y); p.x+=al(vec2(l,0.),vec2(8.,1.),3.)*.9+mod(l,2.)*.5; float k=floor(p.x);
  float j0=(al(vec2(k,l),vec2(4.,8.),4.)-.5)*.5, j1=1.+(al(vec2(k+1.,l),vec2(4.,8.),4.)-.5)*.5; float x=p.x-k;
  if(x<j0){ j1=j0; k-=1.; x+=1.; j1+=1.; j0=(al(vec2(k,l),vec2(4.,8.),4.)-.5)*.5; }
  else if(x>j1){ j0=j1-1.; k+=1.; x-=1.; j1=1.+(al(vec2(k+1.,l),vec2(4.,8.),4.)-.5)*.5; }
  float id=al(vec2(k,l),vec2(4.,8.),6.), id2=al(vec2(k,l),vec2(4.,8.),7.);
  vec2 b=vec2(min(x-j0,j1-x)*1.05,min(fract(p.y),1.-fract(p.y))*.52);
  float e=min(b.x,b.y)-.02*max(0.,1.-length(b)/.07); float g=fb(q*vec2(26.),vec2(26.),8.), g2=fb(q*7.,vec2(7.),9.);
  e-=smoothstep(.6,.8,g2)*.022; // les angles s'épaufrent
  float corps=smoothstep(.001,.017,e); float t=q.x*4.2*id2+q.y*4.16*(1.-id2);
  float taille=sin((q.x*(id>.5?1.:-1.)+q.y)*PI*2.*62.)*.5+.5; vec3 pit=galets(q*40.,vec2(40.),.05,11.);
  h=corps*.017+smoothstep(.0,.07,e)*.008+(id-.5)*.014+g*.02*corps+g2*.016-pit.x*.012*corps+taille*.0006*step(.7,id2);
  a=vec3(.7+.48*id)*mix(vec3(1.),id2>.66?vec3(1.1,.95,.76):id2<.25?vec3(.86,.93,1.):vec3(1),.9);
  a*=.8+.36*g2; a*=.88+.22*g; a*=1.-.35*pit.z*corps; a*=1.+.12*smoothstep(.045,.012,e)*corps; a=mix(vec3(.55,.48,.38),a,mix(.25,1.,corps)); r=.88; c=mix(.55,1.,smoothstep(0.,.03,e));`,

  MOELLON: /* glsl */ `
  vec2 p=q*vec2(7.,9.); p+=(vec2(fb(q*8.,vec2(8.),1.),fb(q*8.,vec2(8.),2.))-.5)*.5; Pave v=pav(p,vec2(7.,9.),.78,3.);
  float g=fb(q*22.,vec2(22.),4.), g2=fb(q*6.,vec2(6.),5.); float e=v.e*.4-(g-.5)*.03; float m=smoothstep(.012,.05,e); float id2=fract(v.id*7.3);
  h=m*.045+smoothstep(.0,.16,e)*.035+(v.id-.5)*.03+g*.016; vec3 sab=galets(q*52.,vec2(52.),.7,6.);
  a=vec3(.68+.55*v.id)*(id2>.7?vec3(1.12,.95,.76):id2<.25?vec3(.86,.94,1.):vec3(1)); a*=.7+.55*g; a*=1.+.16*smoothstep(.1,.04,e);
  vec3 mort=vec3(1.05,.93,.72)*(.62+.3*g2)*(.9+.35*sab.y*sab.z); a=mix(mort,a,m); h+=(1.-m)*sab.x*.01; r=.93; c=mix(.5,1.,smoothstep(0.,.07,e));`,

  // la taloche laisse des ondes, le soleil des craquelures
  ENDUIT: /* glsl */ `
  float g=fb(q*5.,vec2(5.),1.), g2=fb(q*17.,vec2(17.),2.), f=fb(q*70.,vec2(70.),3.); vec2 w=(vec2(g2,fb(q*17.,vec2(17.),4.))-.5);
  float t=fb(vec2(q.x*4.+w.x,q.y*14.+g*3.),vec2(4.,14.),5.); Pave v=pav(q*5.+w*.9,vec2(5.),.95,6.);
  float fis=smoothstep(.012,.0,v.e)*smoothstep(.5,.68,fb(q*3.,vec2(3.),7.)); vec3 pit=galets(q*97.,vec2(97.),.03,8.);
  h=g*.022+t*.011+g2*.006+f*.0035-fis*.012-pit.x*.012;
  a=vec3(.83+.24*g)*(.92+.16*t)*(.95+.1*f); a*=mix(vec3(1.),vec3(1.03,.96,.85),smoothstep(.4,.7,g2)); a*=1.-.24*fis; a*=1.-.2*pit.z; r=.94; c=1.-.28*fis-.3*pit.z;`,

  // tuiles canal : v remonte la pente, chaque tuile recouvre le haut de celle du dessous
  TUILE: /* glsl */ `
  vec2 p=q*vec2(10.,7.); float col=floor(p.x); float x=fract(p.x)*2.-1.; float ga=al(vec2(col,0.),vec2(10.,1.),1.);
  float dec=(br(vec2(p.x*.5,3.),vec2(5.,8.),2.)-.5)*.1; float y=p.y+dec; float l=floor(y), fr=y-l; float id=al(vec2(col,l),vec2(10.,7.),3.), id2=al(vec2(col,l),vec2(10.,7.),4.);
  x+=(id-.5)*.13; float ax=abs(x); float lg=.64-.09*fr; float dos=sqrt(max(0.,1.-(ax/lg)*(ax/lg))); float creux=smoothstep(lg,1.,ax);
  // la tuile de dessous est décalée d'une demi-longueur
  float fb2=fract(y+.5); float hb=.02-.022*creux-fb2*.022; float ht=dos*.075+.02-fr*.03; float des=step(ax,lg);
  h=mix(hb,ht,des); float g=fb(q*30.,vec2(30.),5.), lic=smoothstep(.6,.72,fb(q*11.,vec2(11.),6.)+id*.08);
  float tb=al(vec2(col+step(0.,x),floor(y+.5)),vec2(10.,7.),7.); float ton=mix(tb,id,des);
  a=vec3(.68+.55*ton)*mix(vec3(1.1,.98,.9),vec3(.92,1.03,1.05),mix(ga,id2,des)); a*=.8+.36*g; a=mix(a,vec3(.98,1.32,1.38)*(.7+.4*g),lic*.42);
  c=mix(mix(.62,.3,smoothstep(.75,lg,ax)),mix(.72,1.,dos),des); c*=mix(1.,.5,smoothstep(.86,1.,des>.5?fr:fb2)); a*=mix(.62,1.,c); a*=1.+.16*des*smoothstep(.09,.0,fr); h+=g*.004; r=.86;`,

  BOIS: /* glsl */ `
  vec2 p=vec2(q.x*2.,q.y*8.); float l=floor(p.y), y=fract(p.y); float id=al(vec2(l,0.),vec2(8.,1.),1.); float dx=p.x+id*2.; float bout=min(fract(dx),1.-fract(dx))*1.92;
  float id2=al(vec2(floor(dx),l),vec2(2.,8.),2.); vec2 n=vec2(q.x*5.,q.y*8.); Pave no=pav(n+vec2(0.,.0),vec2(5.,8.),.7,3.);
  float noeud=smoothstep(.2,.02,length(no.v*vec2(1.,.55)))*step(.72,no.id); float ond=fb(q*vec2(5.,9.),vec2(5.,9.),4.);
  float ve=y*7.+ond*4.+noeud*3.+id2*9.; float an=.5+.5*sin(ve*PI*2.*.5); float fi=br(vec2(q.x*14.,q.y*230.),vec2(14.,230.),5.), fi2=br(vec2(q.x*40.,q.y*420.),vec2(40.,420.),6.);
  float fen=smoothstep(.74,.86,br(vec2(q.x*6.,q.y*90.),vec2(6.,90.),7.)); float j=min(min(y,1.-y)*.24,bout); float bord=smoothstep(.003,.016,j);
  h=bord*.018+an*.003+fi*.004+fi2*.002-fen*.008+(id2-.5)*.008-noeud*.004;
  a=vec3(.72+.5*id2)*(.8+.22*an+.2*fi)*(.92+.14*fi2); a=mix(a,a*vec3(.92,.98,1.06),smoothstep(.4,.7,ond)); a*=1.-.5*fen; a*=1.-.5*noeud;
  float clou=smoothstep(.012,.007,length(vec2(bout-.07,(abs(y-.5)-.26)*.24))); a=mix(a,vec3(.32,.3,.3),clou); a*=mix(.34,1.,bord); r=.8; c=mix(.4,1.,smoothstep(0.,.02,j));`,

  // le bois rond : un seul fil d'un bout à l'autre, sans joint
  FIL: /* glsl */ `
  float ond=fb(q*vec2(6.,4.),vec2(6.,4.),4.), la=br(q*vec2(4.,9.),vec2(4.,9.),2.); float ve=q.y*20.+ond*4.; float an=.5+.5*sin(ve*PI*2.);
  float fi=br(q*vec2(30.,150.),vec2(30.,150.),5.), fi2=br(q*vec2(90.,340.),vec2(90.,340.),6.), fen=smoothstep(.76,.9,br(q*vec2(11.,58.)+vec2(0.,ond*2.),vec2(11.,58.),7.));
  h=an*.003+fi*.004+fi2*.002-fen*.009+la*.006; a=vec3(.78+.3*la)*(.88+.14*an+.12*(fi-.5))*(.92+.14*fi2); a=mix(a,a*vec3(.93,.98,1.05),smoothstep(.4,.7,ond)); a*=1.-.42*fen; r=.82; c=1.-.4*fen;`,

  ECORCE: /* glsl */ `
  vec2 w=vec2(fb(q*vec2(6.,8.),vec2(6.,8.),1.),fb(q*vec2(8.,6.),vec2(8.,6.),2.))-.5; Pave v=pav(q*vec2(9.,17.)+w*2.2,vec2(9.,17.),.95,3.), v2=pav(q*vec2(26.,52.)+w*4.,vec2(26.,52.),.95,4.);
  float f=br(q*vec2(40.,170.),vec2(40.,170.),5.), g=fb(q*vec2(20.,30.),vec2(20.,30.),6.); float pl=smoothstep(0.,.3+.2*v.id,v.e), p2=smoothstep(0.,.3,v2.e);
  h=pl*.022+(v.id-.5)*.008+p2*.005+f*.004+g*.006; a=vec3(.86+.2*v.id)*(.78+.34*g)*(.88+.2*f)*mix(.5,1.,pl)*mix(.86,1.,p2); a=mix(a,a*vec3(.9,.98,1.04),smoothstep(.4,.7,w.y+.5)); r=.95; c=mix(.5,1.,pl);`,

  CHAUME: /* glsl */ `
  float l=q.y*4.+br(vec2(q.x*9.,1.),vec2(9.,1.),1.)*.32+br(vec2(q.x*40.,2.),vec2(40.,4.),2.)*.16; float fr=fract(l); float m=0., id=0.;
  for(int i=0;i<4;i++){ float k=float(i); vec2 p=vec2(q.x*(90.+k*22.)+(br(vec2(q.x*8.,q.y*7.),vec2(8.,7.),k+2.)-.5)*9.,q.y*6.); float col=floor(p.x); float per=90.+k*22.; float d=al(vec2(col,0.),vec2(per,1.),k+7.);
    float t=(1.-abs(fract(p.x)*2.-1.))*(.4+.6*br(vec2(col+.5,p.y+d*6.),vec2(per,6.),k+12.)); if(t>m){ m=t; id=d; } }
  h=m*.022+(1.-fr)*.03; a=vec3(.52+.62*id*m+.3*m)*mix(vec3(1.),vec3(.9,.95,1.02),fb(q*4.,vec2(4.),20.)); a*=mix(.72,1.06,smoothstep(1.,.7,fr)); r=.95; c=mix(.35,1.,m)*mix(.5,1.,smoothstep(1.,.78,fr));`,

  TISSU: /* glsl */ `
  vec2 p=q*150.; float d=mod(floor(p.x)+floor(p.y),2.); vec2 f=abs(fract(p)*2.-1.); float fil=mix(1.-f.x*f.x,1.-f.y*f.y,d); float g=fb(q*vec2(5.,3.),vec2(5.,3.),1.), s=br(q*vec2(64.,8.),vec2(64.,8.),2.);
  h=fil*.0007+g*.02; a=vec3(.86+.12*fil)*(.88+.22*g)*(.94+.1*s); r=.95; c=.75+.25*fil;`,

  MARBRE: /* glsl */ `
  vec2 w=vec2(fb(q*4.,vec2(4.),1.),fb(q*4.,vec2(4.),2.))-.5; float v=cr(q*3.+w*2.2,vec2(3.),3.), g=fb(q*9.,vec2(9.),4.), f=fb(q*60.,vec2(60.),5.); float ve=smoothstep(.74,.97,v)+.6*smoothstep(.985,1.,1.-abs(fb(q*5.+w*3.,vec2(5.),7.)*2.-1.));
  vec3 pit=galets(q*70.,vec2(70.),.03,6.); h=g*.01+f*.002-pit.x*.004-ve*.002; a=vec3(.93+.12*g)*(.97+.06*f); a=mix(a,a*vec3(.72,.75,.8),ve*.55); a*=mix(vec3(1.),vec3(1.02,.95,.84),smoothstep(.45,.75,w.x+.5)); a*=1.-.25*pit.z; r=.5+.2*g; c=1.-.3*pit.z;`,

  // terre battue : poussière tassée, gravier fin, quelques cailloux affleurants
  TERRE: /* glsl */ `
  float g=fb(q*4.,vec2(4.),1.), g2=fb(q*15.,vec2(15.),2.), f=fb(q*80.,vec2(80.),3.); vec3 s1=galets(q*95.,vec2(95.),.34,4.), s2=galets(q*42.,vec2(42.),.13,5.), s3=galets(q*13.,vec2(13.),.1,6.);
  h=g*.03+g2*.016+f*.006+s1.x*.017+s2.x*.036+s3.x*.05; vec3 t=mix(vec3(.225,.145,.074),vec3(.345,.24,.135),smoothstep(.25,.75,g*.5+g2*.5)); t*=.84+.32*f; a=t;
  a=mix(a,vec3(.35,.29,.21)*(.5+.9*s1.y),s1.z*.6); a=mix(a,vec3(.37,.32,.245)*(.5+.85*s2.y),s2.z*.85); a=mix(a,vec3(.36,.315,.25)*(.6+.6*s3.y)*(.85+.3*f),s3.z*.9);
  a*=2.; r=.96; c=.72+.28*smoothstep(.2,.6,g2)-.18*(1.-s2.z)*step(.001,s2.x);`,

  // du gravier roulé, de toutes les tailles, à demi pris dans la poussière
  GRAVIER: /* glsl */ `
  float f=fb(q*70.,vec2(70.),5.), g=fb(q*6.,vec2(6.),1.); vec3 s0=galets(q*13.,vec2(13.),.34,3.), s1=galets(q*23.,vec2(23.),.7,4.), s2=galets(q*34.+.5,vec2(34.),.75,7.), s3=galets(q*61.,vec2(61.),.8,9.);
  float k0=s0.x*.115, k1=s1.x*.075, k2=s2.x*.052, k3=s3.x*.03; vec3 s=k0>max(k1,max(k2,k3))?s0:k1>max(k2,k3)?s1:k2>k3?s2:s3; h=max(max(k0,k1),max(k2,k3))+g*.012+f*.003;
  float i2=fract(s.y*9.7); vec3 t=mix(vec3(.235,.165,.095),vec3(.33,.24,.145),g)*(.82+.36*f); a=mix(t,(i2>.55?vec3(.4,.365,.305):i2<.22?vec3(.37,.27,.175):vec3(.405,.345,.255))*(.62+.62*s.y)*(.84+.3*f),s.z*.92); a*=2.; r=.92; c=mix(.62,1.,s.z);`,

  // herbe rase : des brins couchés en tous sens, par nappes
  HERBE: /* glsl */ `
  float m=0., id=0., lo=0.;
  for(int k=0;k<11;k++){ float n=20.+float(k)*5.; vec2 p=q*n; vec2 i=floor(p), f=fract(p);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 c0=i+g; vec2 o=g+al2(c0,vec2(n),float(k)+1.)-f; float an=al(c0,vec2(n),float(k)+20.)*2.2+br(q*5.,vec2(5.),float(k)+80.)*7.; vec2 d=vec2(cos(an),sin(an)); float u=dot(-o,d), v=dot(-o,vec2(-d.y,d.x)); v+=u*u*(al(c0,vec2(n),float(k)+31.)-.5)*.7; float l=.95;
      float t=u/l; if(t<0.||t>1.) continue; float w=.038*(1.-t*.85); float b=1.-abs(v)/w; if(b<=0.) continue; float z=(.35+.65*t)*(.55+.45*al(c0,vec2(n),float(k)+40.))+float(k)*.028; if(z>m){ m=z; id=al(c0,vec2(n),float(k)+50.); lo=t; } } }
  float g=fb(q*5.,vec2(5.),60.); h=m*.011+g*.012; float s=smoothstep(.55,.95,id); a=mix(vec3(.86,1.,.8),vec3(1.5,1.28,1.05),s)*(.54+.58*m)*(.84+.28*lo)*(.74+.5*g); a=mix(vec3(.84,.68,.52),a,smoothstep(.1,.35,m)); r=.95; c=mix(.72,1.,smoothstep(.1,.7,m));`,

  // dallage polygonal, une pierre par foulée ; voir aussi le guide
  DALLE: /* glsl */ `
  vec2 w=(vec2(fb(q*6.,vec2(6.),1.),fb(q*6.,vec2(6.),2.))-.5)*.22; Pave v=pav(q*11.+w,vec2(11.),.86,3.); float g=fb(q*13.,vec2(13.),4.), g2=fb(q*48.,vec2(48.),5.); float e=v.e*.545-(g-.5)*.03-(g2-.5)*.012; float m=smoothstep(.008,.026,e); float i2=fract(v.id*7.13), i3=fract(v.id*23.7);
  Pave f=pav(q*13.+w*3.,vec2(13.),.95,6.); float fis=smoothstep(.012,.002,f.e)*step(.74,i3)*m; vec3 pit=galets(q*90.,vec2(90.),.07,7.); float us=fb(q*24.,vec2(24.),12.);
  h=m*.03+smoothstep(.01,.09,e)*.012+dot(v.v,vec2(i2,i3)-.5)*.03+(v.id-.5)*.014+g*.026*m+us*.012*m+g2*.007-fis*.014-pit.x*.008*m;
  vec3 t=mix(vec3(.27,.225,.16),vec3(.42,.365,.28),v.id); t=mix(t,i2>.72?vec3(.36,.255,.165):vec3(.29,.275,.24),step(.45,i2)*.7); a=t*(.62+.5*g)*(.74+.5*g2)*(.8+.38*us); a*=1.-.5*fis; a*=1.-.3*pit.z*m; a*=1.+.12*smoothstep(.075,.03,e); a=mix(vec3(.25,.18,.105)*(.75+.5*g2),a,m); a*=2.; r=mix(.96,.78,m); c=mix(.45,1.,smoothstep(0.,.05,e));`,

  // des bancs couchés, inégaux ; quelques diaclases fines les traversent, et le grain fait le reste
  ROCHE: /* glsl */ `
  vec2 w=vec2(fb(q*3.,vec2(3.),1.),fb(q*vec2(4.,3.),vec2(4.,3.),2.))-.5; float g=fb(q*14.,vec2(14.),4.), f=fb(q*56.,vec2(56.),5.), gr=br(q*300.,vec2(300.),8.);
  float y=q.y*7.+w.y*.9+.32*sin(q.y*PI*4.), l=floor(y), k=fract(y), id=al(vec2(0.,l),vec2(1.,7.),6.); float y2=q.y*26.+w.y*4.+w.x*1.5, l2=floor(y2), k2=fract(y2), id2=al(vec2(0.,l2),vec2(1.,26.),7.);
  float use=br(q*vec2(5.,9.),vec2(5.,9.),9.), use2=smoothstep(.35,.7,br(q*vec2(7.,26.),vec2(7.,26.),10.));
  float lit=smoothstep(.0,mix(.05,.26,use),k)*smoothstep(1.,.93,k), lit2=1.-(1.-smoothstep(.0,.3,k2))*use2;
  float x=q.x*4.+id*3.+w.x*.5+k*.12, dx=abs(fract(x)-.5)/4.*6.; float dia=(1.-smoothstep(.004,.02,dx+(g-.5)*.02))*step(.45,al(vec2(floor(x),l),vec2(4.,7.),11.));
  h=(id-.5)*.09+lit*.035+(id2-.5)*.022+lit2*.01+g*.07+f*.022+gr*.003-dia*.02;
  a=vec3(.84+.2*id)*(.94+.12*id2)*(.72+.42*g)*(.8+.38*f)*(.94+.12*gr); a=mix(a,a*vec3(1.12,.97,.78),smoothstep(.4,.75,id2*.5+w.x+.35)); a*=mix(.8,1.,lit)*mix(.93,1.,lit2)*(1.-.3*dia); r=.95; c=mix(.72,1.,lit)*mix(.9,1.,lit2)*(1.-.3*dia);`,

  LISSE: /* glsl */ `
  float g=fb(q*6.,vec2(6.),1.), f=fb(q*40.,vec2(40.),2.); h=g*.004+f*.0012; a=vec3(.95+.07*g)*(.97+.06*f); r=.75+.2*g; c=1.;`,

  // un rameau : neuf folioles alternées le long d'une tige ; l'alpha porte la distance au bord
  RAMEAU: /* glsl */ `
  vec2 p=q*2.-1.; float m=-1., id=0., ner=0.;
  for(int i=0;i<9;i++){ float s=i%2==0?1.:-1., y=-.82+float(i)*.19; vec2 d=i==8?vec2(0,1):normalize(vec2(s*.85,.6)); vec2 o=p-vec2(0.,y)-d*.34; vec2 l=vec2(dot(o,d),dot(o,vec2(-d.y,d.x))); float t=1.-length(l/vec2(.36,.15)); if(t>m){ m=t; id=al(vec2(i,1.),vec2(16.),2.); ner=smoothstep(.02,.0,abs(l.y)); } }
  m=max(m,1.-abs(p.x)/.03-step(.75,p.y)*9.); h=clamp(.5+m*.5,0.,1.); a=vec3(.78+.36*id)*(.82+.3*clamp(m,0.,1.)); a*=1.-.16*ner; r=.7; c=1.;`,

  // la pierre qu'on foule : grain serré, piqûres, un voile de lichen, quelques fils de quartz
  GALET: /* glsl */ `
  float g=fb(q*5.,vec2(5.),1.), g2=fb(q*19.,vec2(19.),2.), f=fb(q*84.,vec2(84.),3.); vec3 pit=galets(q*66.,vec2(66.),.1,4.), gr=galets(q*31.,vec2(31.),.05,5.);
  float ve=smoothstep(.93,1.,cr(q*3.+(g2-.5)*.4,vec2(3.),6.)); float li=smoothstep(.56,.7,fb(q*8.,vec2(8.),9.))*smoothstep(.35,.6,g2);
  h=g*.012+g2*.01+f*.0045-pit.x*.014-gr.x*.012+ve*.002; a=vec3(.8+.32*g)*(.82+.32*g2)*(.84+.3*f); a*=1.-.13*pit.z; a*=1.-.08*gr.z; a=mix(a,a*vec3(1.12,1.1,1.02),ve*.6); a=mix(a,vec3(1.02,1.02,.84)*(.8+.3*f),li*.45);
  r=.72+.2*g2; c=1.-.16*pit.z-.1*gr.z;`,

  // la dentelle d'un rameau fleuri : cinq corolles de cinq pétales, du ciel entre elles
  FLEUR: /* glsl */ `
  vec2 p=q*2.-1.; float m=-1., co=0., id=0., et=0.;
  for(int i=0;i<6;i++){ float k=float(i); vec2 c=i==0?vec2(.05,-.02):vec2(cos(k*1.2566+.3),sin(k*1.2566+.3))*(.6+.1*al(vec2(k,2.),vec2(16.),3.)); float R=i==0?.42:.3+.1*al(vec2(k,3.),vec2(16.),4.);
    vec2 d=p-c; float a=atan(d.y,d.x)+k*2.1, l=length(d)/R; float pe=abs(cos(a*2.5)); float bord=.5+.5*pow(pe,.55)-.07*smoothstep(.9,1.,pe); float t=1.-l/bord; if(t>m){ m=t; co=l; id=al(vec2(k,5.),vec2(16.),6.); et=smoothstep(.13,.07,abs(l-.26))*step(.55,abs(sin(a*7.)))+smoothstep(.14,.05,l); } }
  h=clamp(.5+m*1.1,0.,1.); a=mix(vec3(.98,.62,.7),vec3(1.04),smoothstep(.08,.6,co))*(.88+.2*id); a=mix(a,vec3(1.05,.82,.36),clamp(et,0.,1.)*.7); r=.8; c=1.;`,
}

export const FS_CUISSON = Object.fromEntries(COUCHES.map((c) => [c, OUTILLAGE + CORPS[c] + FIN])) as Record<Couche, string>

/** le guide du dallage : pour chaque point, où est le centre de SA dalle. Une dalle est posée entière ou pas du tout. */
export const FS_GUIDE = `${OUTILLAGE}
  vec2 w=(vec2(fb(q*6.,vec2(6.),1.),fb(q*6.,vec2(6.),2.))-.5)*.22; Pave v=pav(q*11.+w,vec2(11.),.86,3.); oA=vec4(v.v*.545*.5+.5,v.id,clamp(v.e*2.,0.,1.)); oB=vec4(0); }`

/** de la hauteur à la pente, puis rangement dans les deux tableaux */
export const FS_PENTE = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
uniform sampler2D uA, uB; uniform vec2 uEtendue; uniform float uBrut;
void main(){ vec2 t=1./vec2(textureSize(uA,0)); vec4 a=textureLod(uA,vQ,0.), b=textureLod(uB,vQ,0.);
  vec2 d=vec2(textureLod(uA,vQ+vec2(t.x,0),0.).a-textureLod(uA,vQ-vec2(t.x,0),0.).a,textureLod(uA,vQ+vec2(0,t.y),0.).a-textureLod(uA,vQ-vec2(0,t.y),0.).a)/(2.*t*uEtendue);
  if(uBrut>.5) d=vec2(0); vec3 n=normalize(vec3(-d,1.));
  oC=vec4(a.rgb*.5,uBrut>.5?a.a:clamp(a.a*7.+.1,0.,1.)); oN=vec4(n.xy*.5+.5,b.r,b.g); }`
