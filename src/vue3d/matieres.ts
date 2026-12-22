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
// des piqûres : deux grilles désaccordées et gauchies, sans quoi un seuil dessinerait des carrés
float piq(vec2 q, vec2 n, float s, float g){ vec2 w=(vec2(br(q*n*2.,n*2.,g),br(q*n*2.,n*2.,g+1.))-.5)*1.3; return smoothstep(s,s+.13,.5*(br(q*n+w,n,g+2.)+br(q*floor(n*vec2(.71,1.37))-w.yx,floor(n*vec2(.71,1.37)),g+3.))); }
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
  float id=al(vec2(k,l),vec2(4.,8.),6.), id2=al(vec2(k,l),vec2(4.,8.),7.), id3=al(vec2(k,l),vec2(4.,8.),12.), y=fract(p.y);
  vec2 b=vec2(min(x-j0,j1-x)*1.05,min(y,1.-y)*.52), c0=vec2((x-(j0+j1)*.5)*1.05,(y-.5)*.52);
  // une place sur trois tient deux pierres : couchées l'une sur l'autre, ou côte à côte
  float su=0.; if(id3>.8){ float d=(y-mix(.36,.64,fract(id3*37.)))*.52; b.y=min(b.y,abs(d)); su=step(0.,d); } else if(id3<.16){ float d=(x-mix(j0,j1,mix(.34,.66,fract(id3*43.))))*1.05; b.x=min(b.x,abs(d)); su=step(0.,d); }
  id=fract(id+su*.37); id2=fract(id2+su*.53);
  float g=fb(q*vec2(26.),vec2(26.),8.), g2=fb(q*7.,vec2(7.),9.), g3=fb(q*vec2(60.,68.),vec2(60.,68.),13.), ec=fb(q*21.,vec2(21.),14.);
  // l'angle s'arrondit, l'arête s'épaufre par éclats
  float e=min(b.x,b.y)-.03*max(0.,1.-length(b)/.09); e-=smoothstep(.6,.8,g2)*.02+smoothstep(.55,.8,ec)*.022*smoothstep(.07,.015,e)+(g3-.5)*.008;
  float corps=smoothstep(.0,.013,e), dos=smoothstep(.0,.075,e);
  // trois mains : la pierre bossagée entre ses ciselures, la dressée à la gradine, l'usée qui se pique
  float bos=smoothstep(.62,.66,id2), use=1.-smoothstep(.27,.31,id2); float pan=smoothstep(.034,.062,e);
  float lit=br(vec2(q.x*5.,q.y*104.+g2*6.),vec2(5.,104.),15.); float an=id>.5?1.:-1.; float taille=sin((q.x*an*46.+q.y*62.)*PI*2.+g2*9.)*.5+.5; taille*=smoothstep(.3,.6,br(q*22.,vec2(22.),16.));
  float pit=piq(q,vec2(46.,66.),.7-.07*use-(g2-.5)*.14,17.)*corps;
  h=corps*.024+dos*.011+dot(c0,vec2(id2,id)-.5)*.034+(id-.5)*.014+g*mix(.013,.03,use)*corps+g3*.006+bos*pan*(.008+g*.034+g2*.012)-pit*.01+taille*.0011*(1.-bos)*(1.-use)-lit*.0025*use;
  vec3 to=id2>.72?vec3(1.12,.93,.72):id2<.2?vec3(.84,.9,.96):id3>.45&&id3<.6?vec3(1.06,.9,.8):vec3(1); a=vec3(.68+.46*id)*mix(vec3(1.),to,.85);
  a*=.76+.46*g2; a*=.84+.3*g; a*=.9+.2*g3; a*=mix(1.,.86+.26*lit,.35+.5*use); a*=1.-.2*pit; a*=mix(.8,1.,smoothstep(0.,.07,e)); a*=1.+.2*smoothstep(.05,.016,e)*corps*smoothstep(.3,.7,ec+.2); a*=1.+bos*pan*.05;
  a=mix(vec3(.5,.42,.32)*(.7+.5*g),a,mix(.2,1.,corps)); r=.9-.1*use; c=mix(.42,1.,smoothstep(-.002,.04,e))*(1.-.2*pit); a*=vec3(1.07,1.07,1.05);`,

  MOELLON: /* glsl */ `
  vec2 p=q*vec2(7.,9.); p+=(vec2(fb(q*8.,vec2(8.),1.),fb(q*8.,vec2(8.),2.))-.5)*.34; Pave v=pav(p,vec2(7.,9.),.78,3.);
  float g=fb(q*22.,vec2(22.),4.), g2=fb(q*6.,vec2(6.),5.), g3=fb(q*64.,vec2(64.),9.); float id2=fract(v.id*7.3), id3=fract(v.id*23.9); float e=v.e*.4-(g-.5)*.034-(g3-.5)*.01-.008;
  // chaque pierre a sa face, tournée comme elle a pu se poser ; le bord s'arrondit, le cœur s'aplatit
  float m=smoothstep(.0,.03,e), ro=1.-exp(-max(e,0.)*19.);
  h=m*.028+ro*.05*(.7+.6*id3)+dot(v.v,vec2(id2,id3)-.5)*.045+(v.id-.5)*.02+g*.034*m+g3*.006;
  a=vec3(.66+.52*v.id)*(id2>.72?vec3(1.14,.93,.72):id2<.26?vec3(.88,.94,.99):id3>.7?vec3(1.08,.9,.82):vec3(1)); a*=.62+.7*g; a*=.88+.24*g3; a*=mix(.78,1.08,smoothstep(.0,.11,e));
  // le mortier de terre et de chaux, ses gravillons, une cale glissée ici ou là
  vec3 sab=galets(q*46.,vec2(46.),.6,6.); vec3 mort=vec3(1.,.87,.66)*(.52+.42*g2)*(.8+.5*sab.y*sab.z)*(.84+.3*g3); a=mix(mort,a,m); h+=(1.-m)*(sab.x*.018+g2*.006); r=.94; c=mix(.46,1.,smoothstep(-.01,.06,e)); a*=vec3(1.14,1.14,1.13);`,

  // la taloche laisse des ondes, le soleil des craquelures
  ENDUIT: /* glsl */ `
  float g=fb(q*5.,vec2(5.),1.), g2=fb(q*17.,vec2(17.),2.), f=fb(q*78.,vec2(78.),3.), g3=fb(q*36.,vec2(36.),12.); vec2 w=vec2(g2,fb(q*17.,vec2(17.),4.))-.5;
  // la main talochée : des passes en arc, chacune de son élan, qui se recouvrent
  Pave z=pav(q*6.+w*.25,vec2(6.),.95,20.); vec2 d=z.v+vec2(cos(z.id*6.28),sin(z.id*6.28))*(1.1+z.id); float ra=length(d);
  float t=(br(vec2(ra*11.+z.id*50.,z.id*90.),vec2(256.),24.)*.65+br(vec2(ra*37.+z.id*70.,z.id*40.),vec2(256.),25.)*.35-.5)*smoothstep(0.,.25,z.e);
  // fentes de retrait, fines comme un cheveu
  Pave v=pav(q*4.+w*.62,vec2(4.),.95,6.); float zf=fb(q*3.,vec2(3.),8.); float fis=smoothstep(.0085,.0015,v.e)*smoothstep(.46,.62,zf);
  // la dernière couche a sauté par écailles : la chaux grise et son sable paraissent
  float ek=fb(q*7.,vec2(7.),9.)+(g3-.5)*.16+(f-.5)*.07, ecl=smoothstep(.71,.718,ek), lev=smoothstep(.67,.71,ek)*(1.-ecl), pit=piq(q,vec2(84.,90.),.76-(g2-.5)*.1,11.)*(1.-ecl);
  h=g*.028+t*.0075+g2*.009+g3*.003+f*.0035-fis*.011-pit*.006-ecl*.0085+ecl*f*.012+lev*.0022;
  a=vec3(.84+.22*g)*(1.+t*.16)*(.92+.16*f)*(.9+.2*g3); a*=mix(vec3(1.),vec3(1.04,.95,.82),smoothstep(.4,.7,g2)); a*=1.-.46*fis; a*=1.-.2*pit; a*=1.+.07*lev;
  a=mix(a,vec3(.86,.8,.71)*(.66+.36*g2)*(.7+.6*f),ecl*.55); r=.94; c=(1.-.4*fis-.3*pit)*mix(1.,.86,ecl)*mix(1.,.72,ecl*smoothstep(.73,.716,ek)); a*=vec3(1.02,1.02,1.03);`,

  // tuiles canal : v remonte la pente, chaque tuile recouvre le haut de celle du dessous
  TUILE: /* glsl */ `
  vec2 p=q*vec2(10.,7.); float col=floor(p.x); float x=fract(p.x)*2.-1.; float ga=al(vec2(col,0.),vec2(10.,1.),1.); float g=fb(q*30.,vec2(30.),5.), g2=fb(q*8.,vec2(8.),8.), f=fb(q*90.,vec2(90.),9.);
  float dec=(br(vec2(p.x*.5,3.),vec2(5.,8.),2.)-.5)*.1; float y=p.y+dec; float l=floor(y), fr=y-l; float id=al(vec2(col,l),vec2(10.,7.),3.), id2=al(vec2(col,l),vec2(10.,7.),4.), id3=al(vec2(col,l),vec2(10.,7.),11.);
  x+=(id-.5)*.15+(fr-.5)*(id2-.5)*.13; float ax=abs(x); float lg=.65-.09*fr; float dos=sqrt(max(0.,1.-(ax/lg)*(ax/lg))); float creux=smoothstep(lg,1.,ax);
  // la tuile de dessous est décalée d'une demi-longueur
  float fb2=fract(y+.5); float hb=.02-.022*creux-fb2*.022; float ht=dos*.075+.02-fr*.03; float des=step(ax,lg);
  // la lèvre s'ébrèche, une tuile sur quinze s'est fendue en travers
  des*=step((g-.46)*.42*step(.45,id3)+(f-.5)*.02,fr); float cas=smoothstep(.022,.006,abs(fr-.5-(x*.32+(g-.5)*.5)*(id2>.5?1.:-1.)))*step(.93,id3);
  h=mix(hb,ht,des); float lic=smoothstep(.56,.7,fb(q*13.,vec2(13.),6.)+(id-.5)*.14);
  float tb=al(vec2(col+step(0.,x),floor(y+.5)),vec2(10.,7.),7.); float ton=mix(tb,id,des), to2=mix(ga,id2,des);
  a=vec3(.62+.6*ton)*(to2>.8?vec3(1.05,1.16,1.12):to2<.2?vec3(.86,.78,.86):to2<.45?vec3(1.12,.98,.84):vec3(1)); a*=.68+.58*g; a*=.84+.32*f; a*=mix(vec3(.74,.72,.72),vec3(1.05),smoothstep(.3,.62,g2)); a=mix(a,vec3(1.,1.3,1.32)*(.55+.55*g),lic*.42*mix(.5,1.,dos));
  c=mix(mix(.5,.24,smoothstep(.78,lg,ax)),mix(.62,1.,dos),des); c*=mix(1.,.42,smoothstep(.86,1.,des>.5?fr:fb2)); a*=mix(.58,1.,c); a*=1.+.2*des*smoothstep(.12,.03,fr); a*=1.-.5*cas*des; h+=g*.007+f*.003-cas*des*.008; r=.88; a*=vec3(1.18,1.19,1.18);`,

  BOIS: /* glsl */ `
  vec2 p=vec2(q.x*2.,q.y*8.); float l=floor(p.y), y=fract(p.y); float id=al(vec2(l,0.),vec2(8.,1.),1.); float dx=p.x+id*2.; float bout=min(fract(dx),1.-fract(dx))*1.92;
  float id2=al(vec2(floor(dx),l),vec2(2.,8.),2.), id3=fract(id2*13.7); vec2 n=vec2(q.x*5.,q.y*8.); Pave no=pav(n,vec2(5.,8.),.7,3.);
  float rn=length(no.v*vec2(1.,.6)), noeud=smoothstep(.13,.03,rn)*step(.7,no.id), tour=smoothstep(.4,.06,rn)*step(.7,no.id); float ond=fb(q*vec2(5.,9.),vec2(5.,9.),4.);
  // le fil contourne le nœud ; sur dosse il dessine des flammes, sur quartier il file droit
  float ve=(y-.5)*mix(5.,11.,id3)+ond*mix(5.5,1.6,id3)+tour*2.6+id2*9.; float an=abs(fract(ve)*2.-1.); an=an*an;
  float fi=br(vec2(q.x*14.,q.y*230.),vec2(14.,230.),5.), fi2=br(vec2(q.x*44.,q.y*440.),vec2(44.,440.),6.), fi3=br(vec2(q.x*7.,q.y*120.),vec2(7.,120.),9.);
  float fen=smoothstep(.72,.84,br(vec2(q.x*6.,q.y*90.),vec2(6.,90.),7.)+smoothstep(.22,.0,bout)*.17); float j=min(min(y,1.-y)*.24,bout+.004); j-=(br(vec2(q.x*24.,l),vec2(24.,8.),10.)-.5)*.005; float bord=smoothstep(.002,.013,j);
  h=bord*.02+smoothstep(.0,.03,j)*.004+(1.-an)*.0032+fi*.0045+fi2*.0022-fen*.011+(id2-.5)*.012-noeud*.003+dot(vec2(y-.5,0.),vec2(id3-.5))*.016;
  a=vec3(.68+.52*id2)*mix(vec3(1.),id3>.6?vec3(1.06,.98,.88):vec3(.95,1.,1.04),.8)*(.72+.36*(1.-an))*(.8+.36*fi)*(.9+.2*fi2)*(.88+.24*fi3); a=mix(a,a*vec3(.94,1.,1.07),smoothstep(.4,.7,ond)); a*=1.-.62*fen; a*=1.-.34*tour; a*=1.-.45*noeud;
  // l'eau noircit les abouts, le clou pleure sa rouille le long du fil
  a*=mix(.7,1.,smoothstep(.0,.16,bout+(fi-.5)*.1)); vec2 dc=vec2(bout-.07,(abs(y-.5)-.26)*.24); float clou=smoothstep(.012,.007,length(dc)); a*=1.-.3*smoothstep(.09,.0,abs(dc.x))*smoothstep(.011,.0,abs(dc.y)); a=mix(a,vec3(.3,.28,.28),clou); h+=clou*.003;
  a*=mix(.3,1.,bord); r=.82; c=mix(.36,1.,smoothstep(0.,.018,j))*(1.-.35*fen); a*=vec3(1.27,1.25,1.22);`,

  // le bois rond : un seul fil d'un bout à l'autre, sans joint
  FIL: /* glsl */ `
  float ond=fb(q*vec2(6.,4.),vec2(6.,4.),4.), la=br(q*vec2(4.,9.),vec2(4.,9.),2.); float ve=q.y*20.+ond*4.; float an=.5+.5*sin(ve*PI*2.); an=an*an*(1.6-.6*an);
  float fi=br(q*vec2(30.,150.),vec2(30.,150.),5.), fi2=br(q*vec2(90.,340.),vec2(90.,340.),6.), fz=q.y*46.+ond*3.+(br(q*vec2(5.,46.),vec2(5.,46.),9.)-.5)*.9, fen=(1.-smoothstep(.0,.13,abs(fract(fz)-.5)))*smoothstep(.62,.8,br(q*vec2(3.,46.),vec2(3.,46.),7.));
  h=an*.003+fi*.004+fi2*.002-fen*.007+la*.006; a=vec3(.78+.3*la)*(.86+.16*an+.12*(fi-.5))*(.9+.18*fi2); a=mix(a,a*vec3(.93,.98,1.05),smoothstep(.4,.7,ond)); a*=1.-.46*fen; r=.82; c=1.-.45*fen;`,

  ECORCE: /* glsl */ `
  vec2 w=vec2(fb(q*vec2(6.,8.),vec2(6.,8.),1.),fb(q*vec2(8.,6.),vec2(8.,6.),2.))-.5; Pave v=pav(q*vec2(9.,17.)+w*2.2,vec2(9.,17.),.95,3.), v2=pav(q*vec2(26.,52.)+w*4.,vec2(26.,52.),.95,4.);
  float f=br(q*vec2(40.,170.),vec2(40.,170.),5.), g=fb(q*vec2(20.,30.),vec2(20.,30.),6.); float pl=smoothstep(0.,.3+.2*v.id,v.e), p2=smoothstep(0.,.3,v2.e);
  h=pl*.022+(v.id-.5)*.008+p2*.005+f*.004+g*.006; a=vec3(.86+.2*v.id)*(.78+.34*g)*(.88+.2*f)*mix(.5,1.,pl)*mix(.86,1.,p2); a=mix(a,a*vec3(.9,.98,1.04),smoothstep(.4,.7,w.y+.5)); r=.95; c=mix(.5,1.,pl);`,

  CHAUME: /* glsl */ `
  // des bottes couchées en rangs, jamais au même niveau ; leurs bouts coupés font la frange, et la pluie grise le dessus
  float bo=q.x*18.+(br(q*vec2(9.,5.),vec2(9.,5.),31.)-.5)*1.4, bk=floor(bo), bf=fract(bo); float l=q.y*4.+br(vec2(q.x*5.,1.),vec2(5.,1.),1.)*.4+(al(vec2(bk,1.),vec2(18.,3.),33.)-.5)*.13+br(vec2(q.x*70.,2.),vec2(70.,4.),2.)*.09; float fr=fract(l), rg=floor(l); float m=0., id=0.;
  for(int i=0;i<4;i++){ float k=float(i); vec2 p=vec2(q.x*(90.+k*22.)+(br(vec2(q.x*8.,q.y*7.),vec2(8.,7.),k+2.)-.5)*9.+(bf-.5)*fr*.9,q.y*6.); float col=floor(p.x); float per=90.+k*22.; float d=al(vec2(col,rg),vec2(per,4.),k+7.);
    float t=(1.-abs(fract(p.x)*2.-1.))*(.4+.6*br(vec2(col+.5,p.y+d*6.),vec2(per,6.),k+12.)); if(t>m){ m=t; id=d; } }
  float botte=sqrt(max(1.-pow(abs(bf*2.-1.),2.6),0.)), usu=fb(q*4.,vec2(4.),20.), fra=smoothstep(1.,.86,fr), bt=al(vec2(bk,rg),vec2(18.,4.),35.);
  h=m*.02+(1.-fr)*.034+botte*.007; a=vec3(.58+.62*id*m+.34*m)*(.93+.17*bt)*mix(vec3(1.05,1.,.9),vec3(.84,.87,.92),smoothstep(.35,.68,usu)); a*=mix(.55,1.05,fra)*mix(.92,1.02,botte); a*=1.+.18*smoothstep(.74,.86,fr)*fra*step(.4,id);
  r=.95; c=mix(.35,1.,m)*mix(.38,1.,fra)*mix(.88,1.,botte);`,

  TISSU: /* glsl */ `
  // toile de lin filée à la main : des fils plus gros que d'autres, une armure qui respire, des plis que le coffre a marqués
  vec2 p=q*150.; float d=mod(floor(p.x)+floor(p.y),2.); vec2 f=abs(fract(p)*2.-1.); vec2 gr=vec2(al(vec2(floor(p.x),0.),vec2(150.,1.),5.),al(vec2(floor(p.y),1.),vec2(150.,2.),6.)); float fil=mix((1.-f.x*f.x)*(.7+.5*gr.x),(1.-f.y*f.y)*(.7+.5*gr.y),d);
  float g=fb(q*vec2(5.,3.),vec2(5.,3.),1.), s=br(q*vec2(64.,8.),vec2(64.,8.),2.), s2=br(q*vec2(6.,90.),vec2(6.,90.),3.); vec2 pl=abs(fract(q*vec2(3.,2.)+(g-.5)*.05)-.5)/vec2(3.,2.); float pli=smoothstep(.012,.0,min(pl.x,pl.y));
  float gros=max(smoothstep(.9,.97,gr.x)*smoothstep(.35,.6,s),smoothstep(.9,.97,gr.y)*smoothstep(.35,.6,s2));
  h=fil*.0008+g*.02+gros*.0011-pli*.0015; a=vec3(.8+.17*fil)*(.86+.26*g)*(.92+.08*s+.08*s2)*(1.+.09*gros)*(1.-.035*pli); r=.95; c=(.7+.3*fil)*(1.-.05*pli);`,

  MARBRE: /* glsl */ `
  vec2 w=vec2(fb(q*3.,vec2(3.),1.),fb(q*3.,vec2(3.),2.))-.5; float g=fb(q*9.,vec2(9.),4.), f=fb(q*60.,vec2(60.),5.), g2=fb(q*24.,vec2(24.),8.);
  // les veines filent de biais, se dédoublent et se perdent
  float v1=abs(sin((q.x*1.+q.y*2.)*PI+w.x*8.+g*1.9)), v2=abs(sin((q.x*3.-q.y*2.)*PI+w.y*9.+g2*1.8)), nu=smoothstep(.36,.66,fb(q*4.,vec2(4.),7.)); float ve=pow(1.-v1,18.)*(.3+.9*nu)+.7*pow(1.-v2,30.)*nu, voile=pow(1.-v1,3.);
  float us=smoothstep(.55,.75,g2+(g-.5)*.6), pit=piq(q,vec2(60.,70.),.77-(g-.5)*.08,6.);
  h=g*.013+g2*.006+f*.0024-pit*.004-us*.0035-ve*.0015; a=vec3(.88+.17*g)*(.93+.14*f)*(.93+.14*g2); a=mix(a,a*vec3(.6,.66,.75),clamp(ve*.75+voile*.22,0.,1.));
  // la patine : le fer de la pierre remonte et la dore
  a*=mix(vec3(1.),vec3(1.05,.93,.74),smoothstep(.42,.75,w.x+.5+(g2-.5)*.3)*.85); a*=1.-.2*pit; a*=1.-.08*us; r=.46+.24*g+.2*us; c=1.-.32*pit-.05*us; a*=vec3(1.05,1.05,1.06);`,

  // terre battue : poussière tassée, gravier fin, quelques cailloux affleurants
  TERRE: /* glsl */ `
  float g=fb(q*4.,vec2(4.),1.), g2=fb(q*15.,vec2(15.),2.), f=fb(q*80.,vec2(80.),3.); vec3 s1=galets(q*95.,vec2(95.),.34,4.), s2=galets(q*42.,vec2(42.),.13,5.), s3=galets(q*13.,vec2(13.),.1,6.);
  h=g*.03+g2*.016+f*.006+s1.x*.017+s2.x*.036+s3.x*.05; vec3 t=mix(vec3(.225,.145,.074),vec3(.345,.24,.135),smoothstep(.25,.75,g*.5+g2*.5)); t*=.84+.32*f; a=t;
  a=mix(a,vec3(.35,.29,.21)*(.5+.9*s1.y),s1.z*.6); a=mix(a,vec3(.37,.32,.245)*(.5+.85*s2.y),s2.z*.85); a=mix(a,vec3(.36,.315,.25)*(.6+.6*s3.y)*(.85+.3*f),s3.z*.9);
  a*=2.; r=.96; c=.72+.28*smoothstep(.2,.6,g2)-.18*(1.-s2.z)*step(.001,s2.x);`,

  GRAVIER: /* glsl */ `
  vec2 w=(vec2(fb(q*7.,vec2(7.),1.),fb(q*7.,vec2(7.),2.))-.5)*.5; Pave v=pav(q*22.+w,vec2(22.),.9,3.), v2=pav(q*47.+w,vec2(47.),.95,4.); float f=fb(q*70.,vec2(70.),5.); float gros=smoothstep(.02,.14,v.e)*step(.34,v.id); float pe=smoothstep(.02,.16,v2.e);
  float k=sqrt(clamp(1.-v.d*1.3,0.,1.)); h=gros*(.012+.03*k)+(1.-gros)*pe*.011+f*.003; float id=mix(v2.id,v.id,gros), i2=fract(id*9.7); a=mix(vec3(.46,.37,.25),i2>.6?vec3(.5,.46,.39):i2<.2?vec3(.36,.27,.19):vec3(.47,.4,.3),.8)*(.5+.75*id)*(.82+.32*f); float m=max(gros,pe*.85); a=mix(vec3(.2,.15,.09),a,m); a*=2.; r=.92; c=mix(.4,1.,m);`,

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
