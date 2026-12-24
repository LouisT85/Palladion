import { BRUIT, OMBRE_SOMMET, PRE, TOITS } from './shaders'

/*
 * ═══════════════════════════ L'HERBE SOUS LES PAS ═══════════════════════════
 * Aucun brin n'est stocké : chacun naît dans le shader, du numéro de sa case.
 * Le tapis suit le regard case par case, un brin reste donc où il a poussé. Il
 * lit le même plan et les mêmes bruits que le sol (FS_SOL) : là où le sol se peint
 * en herbe, il y en a ; chemins, dalles, labours, maisons et rivages restent nus.
 *
 * L'herbe ne pousse pas brin par brin mais par pieds : chaque brin se rattache à
 * une touffe, s'en écarte en montant, et c'est la touffe entière qui vient ou manque.
 * Entre les pieds il fait sombre ; c'est cette ombre qui donne au pré son épaisseur.
 *
 * On sème par carreaux d'un mètre environ : ceux qui sont dans le cadre, et où le plan
 * laisse pousser quelque chose. Tout le tapis autour du chef faisait cent mille brins à
 * calculer par image, dont les trois quarts dans son dos ou sous les pavés.
 */

/** un tapis : cases par côté, côté d'une case, largeur du brin, segments, cases par pied d'herbe */
export interface Tapis {
  n: number
  pas: number
  large: number
  seg: number
  pied: number
}
/** du palier le plus sobre au plus beau : au premier, rien ; au dernier, un tapis fin sous les pieds et un autre jusqu'à l'horizon proche */
export const TAPIS: readonly (readonly Tapis[])[] = [
  [],
  [{ n: 200, pas: 0.16, large: 0.021, seg: 2, pied: 3.4 }],
  [{ n: 190, pas: 0.066, large: 0.0066, seg: 3, pied: 4.4 }, { n: 256, pas: 0.165, large: 0.0165, seg: 2, pied: 3 }],
  [{ n: 260, pas: 0.058, large: 0.006, seg: 3, pied: 4.8 }, { n: 340, pas: 0.15, large: 0.015, seg: 2, pied: 3.2 }],
]
/** plus haut que cela, on ne distingue plus un brin */
export const PLAFOND_GAZON = 15
/** où finit le plus grand tapis d'un palier : le sol peint prend le relais, voir FS_SOL */
export const lisiere = (q: number): number => Math.max(0, ...TAPIS[q].map((t) => t.n * t.pas * 0.55))

/** combien de cases sur le côté d'un carreau */
export const carreau = (t: Tapis): number => (t.pas < 0.1 ? 16 : 8)
/** les triangles d'un carreau : le brin `b` prend les numéros b × (2 seg + 1) et suivants, voir VS_GAZON */
export function brins(t: Tapis): Uint16Array {
  const [n, s] = [carreau(t) ** 2, t.seg * 2 + 1]
  const l = new Uint16Array(n * (s - 2) * 3)
  let q = 0
  for (let b = 0; b < n; b++) for (let i = 0; i + 2 < s; i++) for (let k = 0; k < 3; k++) l[q++] = b * s + i + k
  return l
}

/** côté du plan du sol, en mètres, et la case du registre des terres nues */
const PLAN = 170
/** où quelque chose peut pousser, mètre par mètre : ni dalle ni labour, voir `dru` dans VS_GAZON */
export function terresNues(px: Uint8Array, cote: number): Uint8Array {
  const v = new Uint8Array(PLAN * PLAN)
  const k = PLAN / cote
  for (let j = 0; j < cote; j++) {
    const z = Math.floor((j + 0.5) * k) * PLAN
    for (let i = 0; i < cote; i++) {
      const q = (j * cote + i) * 4
      if (px[q + 1] < 77 && px[q + 3] < 77) v[z + Math.floor((i + 0.5) * k)] = 1
    }
  }
  return v
}
/** ce carreau de `l` mètres a-t-il de quoi pousser ? Un pied déborde sur ses voisins : on regarde un peu autour */
export function pousse(terres: Uint8Array, x: number, z: number, l: number): boolean {
  const c = (v: number) => Math.max(0, Math.min(PLAN - 1, Math.floor(v + PLAN / 2)))
  for (let j = c(z - 0.6); j <= c(z + l + 0.6); j++) for (let i = c(x - 0.6); i <= c(x + l + 0.6); i++) if (terres[j * PLAN + i]) return true
  return false
}

/** combien de carreaux de côté garde la réserve d'un tapis : assez pour que deux carreaux en vue n'y prennent jamais la même place */
export const anneau = (t: Tapis): number => Math.ceil((t.n * t.pas * 1.1) / (carreau(t) * t.pas)) + 2
/** la place d'un carreau dans la réserve */
export const place = (i: number, m: number): number => ((i % m) + m) % m

/** le hasard d'une case, le pied d'herbe dont son brin sort : le même texte sème et dessine */
const CASE = /* glsl */ `
uniform float uSouche; uniform vec4 uBrin;    // cases par pied d'herbe ; côté d'une case, largeur du brin, segments, portée
vec4 alea(ivec2 c){ uvec4 v=uvec4(uint(c.x)*1664525u+1013904223u,uint(c.y)*22695477u+1u,uint(c.x)^(uint(c.y)<<16),uint(c.y)*1103515245u+uint(c.x)*12345u);
  v=v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return vec4(v>>8u)/16777216.; }
vec4 menus(vec4 h){ return fract(h*vec4(61.3,87.1,43.7,29.9)); }
// le pied d'herbe dont ce brin sort : l'un des voisins, au hasard, pour que nulle grille ne paraisse
void souche(ivec2 c, vec4 h, vec4 g4, out vec2 W0, out vec2 T, out vec4 ht){
  W0=(vec2(c)+h.xy)*uBrin.x; float tp=uBrin.x*uSouche; ivec2 ct=ivec2(floor(W0/tp+(g4.xy-.5)*.95)); ht=alea(ct+ivec2(4711,-1933)); T=(vec2(ct)+.12+.76*ht.xy)*tp; }
`

/*
 * LE SEMIS. Ce qu'est un brin — vient-il ou non, sa taille, sa teinte — ne dépend que de sa case, du plan et de la
 * saison. Cinq bruits et une dizaine de lectures le disent ; chaque sommet les refaisait, à chaque image, deux fois
 * sur les cartes de téléphone. On le calcule une fois, quand le carreau arrive en vue, dans une réserve qui s'enroule
 * sur elle-même ; ensuite chaque sommet y lit sa case. L'image est la même.
 */
export const VS_SEMIS = /* glsl */ `#version 300 es
precision highp float; precision highp int;
layout(location=5) in ivec2 aCarreau; // première case du carreau
uniform int uCote, uAnneau;           // cases par côté d'un carreau, et de la réserve
flat out ivec2 vCarreau; out vec2 vCase;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vCarreau=aCarreau; vCase=q*float(uCote);
  gl_Position=vec4((vec2((aCarreau+uAnneau*64)%uAnneau)+vCase)/float(uAnneau)*2.-1.,0.,1.);
}`
export const FS_SEMIS = /* glsl */ `#version 300 es
precision highp float; precision highp int;
flat in ivec2 vCarreau; in vec2 vCase;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; // taille, vigueur du pré + 2 × l'espèce, talus, paille ; puis la teinte
uniform vec3 uHerbeA, uHerbeB; uniform float uSec, uNeige, uPlage;
uniform sampler2D uSol;
${BRUIT}
${TOITS}
${PRE}
${CASE}
float fb2(vec2 p){ return .5*bruit(p)+.25*bruit(p*2.03+vec2(17.1,9.7))+.094; }
float nu(vec2 p, float b){ return step(textureLod(uToits,enToits(p),0.).r-b,.12); }
void main(){
  oA=oB=vec4(0.); ivec2 c=vCarreau+ivec2(vCase); vec4 h=alea(c), g4=menus(h), ht; vec2 W0,T; souche(c,h,g4,W0,T,ht);
  float borde=max(abs(W0.x),abs(W0.y)); if(borde>TOITS_U*.49) return;
  vec4 t=textureLod(uToits,enToits(T),0.); if(t.b<uPlage-.24) return;
  vec4 s=textureLod(uSol,T/170.+.5,0.);
  float n1=fb2(T*.07), n2=fbm(T*.55+9.), n3=fb2(T*2.1+3.), vou=textureLod(uVoute,enToits(T),0.).r, R=length(T);
  // la même terre nue que celle du sol
  float sec=smoothstep(.46,.82,fb2(T*.11+31.)+n3*.16)*uSec*.62, murs=smoothstep(.86,.55,vou)*.75;
  float tt=max(max(s.r,sec),murs)+(n2-.5)*.42+(n3-.5)*.34;
  // au pied des murs nul ne marche : l'herbe folle s'y tient par plaques, jusque sous l'égout du toit, là où la pluie goutte
  float folle=0., cv=t.r-t.b;
  if(vou<.93&&R<48.){ vec2 e=vec2(.36,0.); float b=t.b; bool mur=cv>.9; float vide=mur?max(max(nu(T+e.xy,b),nu(T-e.xy,b)),max(nu(T+e.yx,b),nu(T-e.yx,b))):1.-min(min(nu(T+e.xy,b),nu(T-e.xy,b)),min(nu(T+e.yx,b),nu(T-e.yx,b)));
    folle=vide*smoothstep(.4,.58,bruit(T*.62+vec2(3.,9.)))*(1.-smoothstep(.88,.98,s.r)); if(mur&&folle<.05) return; tt=mix(tt,.12+.3*n3,folle); }
  if(cv>.12&&folle<.05) return;
  float dru=(1.-smoothstep(.26,.68,tt))*(1.-smoothstep(.08,.3,s.g))*(1.-smoothstep(.1,.3,s.a))*(1.-smoothstep(.0,.4,smoothstep(.05,-.45,t.b-uPlage+(n2-.5)*.35)));
  if(ht.z>dru*(1.5-1.05*uNeige)||h.z>.42+dru*.75) return;
  vec4 pq=nappes(T,n2); float ville=smoothstep(33.,29.,R);
  // le bord des chemins : le plan, lu flou, dit à quelle distance on en est ; là où le pied ne va plus, l'herbe monte en talus
  float loin=textureLod(uSol,T/170.+.5,4.6).r, talus=smoothstep(.02,.15,loin)*smoothstep(.55,.12,s.r)*smoothstep(38.,42.,R)*(1.-ville);
  // au ras des pavés elle reste basse, pour qu'on voie les petites fleurs ; elle monte derrière elles
  float haut=(.185+.09*n3+.17*pq.x)*(1.-.5*pq.y*(1.-talus))*(1.-.25*ville)+talus*(.08+.16*n2)*smoothstep(.5,.2,loin)-.05*talus*smoothstep(.2,.5,loin)+folle*(.05+.16*ht.w);
  vec2 ec=(W0-T)*(1.-mix(.34,.62,1.-dru))/(uBrin.x*uSouche);
  haut*=(.62+.62*h.w*h.w+.2*g4.z)*(.72+.56*ht.w)*(1.-.4*min(length(ec),1.))*mix(.62,1.,dru)*(1.-.25*uNeige)*smoothstep(TOITS_U*.49,TOITS_U*.45,borde);
  // ce qu'il est : une fleur, une tige sèche montée en graine, ou un brin
  float quoi=g4.w, fine=step(2.5,uBrin.z), pf=(pq.w*(.042+.03*talus)+talus*.022)*floraison()*(1.-.75*ville)*(1.-.6*pq.x*(1.-talus));
  float espece=quoi<pf*(fine>.5?1.:1.25)?1.:quoi>1.-(.016+.075*pq.x+.1*uSec*pq.z+.06*uNeige)?2.:0.;
  oA=vec4(haut,dru+2.*espece,talus,smoothstep(1.-(.01+.4*uSec*(.25+.75*pq.z)),1.,ht.x+.06*h.w)*.7);
  oB=vec4(verdure(n1,n2,n3,pq)*mix(vec3(.84,.98,.8),vec3(1.18,1.05,.95),ht.y)*(.88+.26*h.y),1.);
}`

export const VS_GAZON = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB, uPied; uniform float uSec, uNeige, uVent, uT, uMouille;
layout(location=5) in ivec2 aCarreau; // première case du carreau
uniform int uCote, uAnneau; // cases par côté d'un carreau, et de la réserve
uniform highp sampler2D uSemisA, uSemisB;
${BRUIT}
${TOITS}
${OMBRE_SOMMET}
${PRE}
${CASE}
out vec3 vP; out vec3 vA; out vec3 vN; out vec4 vH; // hauteur dans le brin, clarté du pied, 1 pour une corolle, part de soleil
void main(){
  gl_Position=vec4(0.,0.,9.,1.); vP=vA=vN=vec3(0.); vH=vec4(0.);
  int seg=int(uBrin.z), brin=gl_VertexID/(seg*2+1), v=gl_VertexID%(seg*2+1); ivec2 c=aCarreau+ivec2(brin%uCote,brin/uCote), k=(c+uAnneau*64)%uAnneau;
  // ce que le semis a dit de cette case : voir FS_SEMIS
  vec4 sa=texelFetch(uSemisA,k,0); if(sa.x<.008) return;
  vec4 h=alea(c), g4=menus(h), ht; vec2 W0,T; souche(c,h,g4,W0,T,ht); if(length(W0-uOeil.xz)>uBrin.w+.4) return;
  float sol=textureLod(uToits,enToits(T),0.).b; vec4 q=uVP*vec4(T.x,sol+.12,T.y,1.);
  if(q.w<-.7||abs(q.x)>q.w*1.05+.9||q.y>q.w*1.05+.9||q.y<-q.w*1.05-1.1) return;
  float espece=floor(sa.y*.5), dru=sa.y-2.*espece, talus=sa.z, tp=uBrin.x*uSouche, fine=step(2.5,uBrin.z);
  vec2 W=mix(W0,T,mix(.34,.62,1.-dru)), ec=(W-T)/tp; float d=length(W-uOeil.xz);
  bool fl=espece==1.&&(fine>.5||d>7.), gr=espece==2.;
  float haut=sa.x*(gr?1.42:fl?1.16:1.);
  haut*=smoothstep(uBrin.w,uBrin.w*(.6+.22*h.x),d)*smoothstep(${PLAFOND_GAZON.toFixed(1)},${(PLAFOND_GAZON * 0.6).toFixed(1)},uOeil.y-sol);
  if(haut<.012) return;
  float u=float(v/2)/float(seg), cote=v==seg*2?0.:float(v&1)*2.-1.;
  float a=h.x*6.2832; vec2 face=vec2(cos(a),sin(a)), bord=vec2(-face.y,face.x), vue=normalize(W-uOeil.xz+1e-4), trav=vec2(-vue.y,vue.x);
  // un brin vu par la tranche s'ouvre un peu vers l'œil, et ne maigrit jamais sous le pixel
  bord=normalize(mix(bord,trav*(dot(bord,trav)<0.?-1.:1.),.5));
  float lg=mix(min(uBrin.y,max(.0068,uBrin.y*.52)),uBrin.y,smoothstep(3.,13.,d))*(.72+.6*h.w)*mix(1.,1.3,talus), pro=.62+1.25*u-1.87*u*u*u;
  if(gr){ lg*=.62; pro=u<.5?.8:u<.99?(fine>.5?2.1:1.7):0.; }
  float large=max(lg,d*.00062)*pro;
  // les rafales passent en nappes sur la prairie
  float raf=bruit(W*.13-uT*vec2(.62,.24)*(.5+.5*uVent)), fr=sin(uT*(2.6+h.y*1.8)+a+W.x*.7);
  vec2 pli=(ec*1.05+face*(.1+.5*h.y*h.y))*(gr||fl?.4:1.)*(.8+haut*1.3)+vec2(.93,.36)*uVent*(.55*raf*raf+.07*fr)+face.yx*.04*fr*uVent;
  vec2 e=W-uPied.xz; float le=length(e), foule=smoothstep(.42,.12,le)*step(abs(sol-uPied.y),.4); pli=mix(pli,e/max(le,.02)*1.5,foule);
  float l=length(pli); vec2 dp=pli/max(l,.01); vec3 pr=vec3(0.), P=vec3(W.x,sol-.012,W.y);
  float uu=fl?.93:u;
  P.y+=haut*uu*(1.-.34*min(l,1.6)*uu)*(1.-.55*foule); P.xz+=dp*haut*uu*uu*min(l,1.7)*.8;
  vec3 g=texelFetch(uSemisB,k,0).rgb;
  // la pointe jaunit la première, les tiges mortes tiennent debout
  vec3 paille=vec3(.52,.4,.17)*(.75+.5*h.y); g=mix(g,paille,clamp((gr?.55+.4*u:0.)+sa.w+uSec*.22*u*u*h.y,0.,.92));
  float gauche=.45+.55*h.y, som=mix(1.,mix(.46,.32,clamp(haut*3.,0.,1.)),dru), clair=mix(som,1.,smoothstep(0.,1.,u*1.15)); vH=vec4(u,clair,0.,0.); vA=g*mix(.78,1.24,u);
  if(fl){ // la corolle : une petite facette ronde tournée à demi vers l'œil ; sa tige se perd dans l'herbe
    float r=min(max(.006+.006*h.w,d*.00125),.03); vec3 ax=normalize(vec3(vue.x+face.x*.6,.8,vue.y+face.y*.6)), sd=vec3(trav.x,0.,trav.y);
    vec2 f=fine>.5?(v<2?vec2(cote*.5,-.87):v<4?vec2(cote,0.):vec2(v==4?-.5:.5,.87)):(v<2?vec2(cote*.62,-.8):v<4?vec2(cote,.2):vec2(0.,1.));
    P+=(sd*f.x+ax*f.y)*r; vA=corolles(T,h.x)*(.92+.2*f.y)*(.86+.28*ht.w); vH=vec4(1.); vN=normalize(vec3(vue.x*-.35,1.,vue.y*-.35));
  } else { P.xz+=bord*cote*large; vN=normalize(vec3(pli.x*.35+face.x*.22+bord.x*cote*.42,1.,pli.y*.35+face.y*.22+bord.y*cote*.42)); }
  vA=mix(vA,vec3(.8,.85,.93),uNeige*smoothstep(.1,.75,u)*(.45+.45*h.y)*(gr?.4:1.)); vA*=1.-uMouille*.3;
  // un brin est plus étroit que son ombre n'est floue : on la lit à ses sommets
  vH.w=ombreSommet(P+vec3(0.,.02,0.)); vP=P; gl_Position=uVP*vec4(P,1.);
}`
