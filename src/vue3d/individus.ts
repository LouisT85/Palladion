import { MAT, PAS } from './codes'
import type { Maillage, Teinte } from './maillage'

/*
 * QUI EST QUI. Soixante hommes sortent de dix modèles : ce qui les distingue tient dans un entier, le même toute leur
 * vie, porté au-dessus du vert de leur teinte comme le rouge porte le dieu qui les bénit. Le shader en tire la carrure,
 * le teint, le poil, le bain de l'étoffe, l'usure du cuir et du bronze : ni modèle, ni dessin, ni texture de plus. Tout
 * se règle au sommet ; le point, lui, n'en sait rien.
 *
 * 0, c'est personne en particulier : le chef, les héros, les bêtes et les machines restent tels qu'on les a peints.
 */
const NOMBRE = 1023
const reste = (v: number): number => v - Math.floor(v)

/** les pas qui tirent d'un seul entier des traits sans rapport entre eux : deux voisins de rang sont loin l'un de l'autre en tout */
const PAS_CORPS = [0.7549, 0.4503, 0.2207]
const PAS_TETE = [0.3247, 0.6393, 0.9128]
const PAS_CHAIR = [0.5698, 0.8192]
const PAS_ETOFFE = [0.6711, 0.3805, 0.1459, 0.5281]
/** au-delà, le poil grisonne */
const GRIS = 0.88

export const grisonne = (q: number): boolean => reste(q * PAS_CHAIR[1]) > GRIS - 0.01
/** l'entier d'une personne, d'après son hasard de 0 à 1 ; `jeune` : qui naît, grandit et vieillit sous nos yeux n'a pas de cheveux gris à dix ans */
export function identite(h: number, jeune = false): number {
  let q = 1 + Math.floor(reste(h) * NOMBRE)
  while (jeune && grisonne(q)) q = (q % NOMBRE) + 1
  return q
}
/** la même teinte, portée par cette personne */
export const signer = (t: readonly number[], q: number): number[] => [t[0], (t[1] % 4) + 4 * q, t[2]]
/** celui qui la porte */
export const quiPorte = (t: readonly number[]): number => Math.floor(t[1] / 4)
/** le énième d'une troupe sans noms, gardes ou aides : toujours le même à la même place ; `de` distingue une troupe d'une autre */
export const anonyme = (i: number, de = 0): number => identite(de + i * 0.618034)
/** un habitant, d'après l'empreinte de son nom : deux empreintes voisines font deux personnes que rien ne rapproche */
export const habitant = (h: number): number => identite(h * 0.618034, true)
export const troupe = (t: readonly number[], n: number, de = 0): number[][] => Array.from({ length: n }, (_, i) => signer(t, anonyme(i, de)))

// ── Ce que le modèle dit de lui-même ────────────────────────────────────────
/** l'alpha d'une matière unie ne servait à rien : 1 dit la peau ; au-delà, c'est du poil, et voici sa clarté */
const PEAU = 1
const clarte = (r: number, v: number, b: number): number => r * 0.3 + v * 0.59 + b * 0.11
/** les sommets de `de` à `a` sont de la peau, ou du poil de cette couleur */
export function reconnaitre(m: Maillage, de: number, a: number, poil?: Teinte): void {
  const b = m.tampon()
  const f = new Float32Array(b.buffer, b.byteOffset)
  const code = poil ? Math.max(PEAU + 1, Math.round(clarte(...poil))) : PEAU
  for (let i = de; i < a; i++) {
    const o = i * PAS
    const u = f[i * 8 + 5]
    // le globe de l'œil porte son centre dans sa matière, voir `tete` ; son reflet est blanc
    if (b[o + 28] !== MAT.UNI || (u > 30 && u < 50) || b[o + 18] > 235) continue
    b[o + 19] = code
  }
}

// ── Ce que le shader en fait ────────────────────────────────────────────────
const v = (l: readonly number[]) => `vec${l.length}(${l.map((x) => x.toFixed(4)).join(',')})`
const rvb = (r: number, g: number, b: number) => v([r / 255, g / 255, b / 255])

export const QUI = /* glsl */ `
float qui(){ return floor(iCol.g*.25); }                // qui il est, au-dessus du vert de sa teinte ; 0, personne en particulier : voir individus.ts
`
/**
 * La carrure. On ne gonfle pas la peau : on déforme l'espace où l'homme se tient au repos, avant qu'aucun os ne tourne.
 * Peau, étoffe, cuirasse, carquois et flèches fichées passent par le même moule : rien ne perce, rien ne se décolle.
 * Le poing, le pied et ce qu'ils tiennent n'y passent pas : la prise et l'appui restent ceux de la posture.
 */
export const CARRURE = /* glsl */ `
void carrure(int os, float s, inout vec3 p, inout vec3 n){
  float q=qui(); if(q<.5||os==3||os==4||os==32||os==33) return;
  vec3 h=fract(q*${v(PAS_CORPS)}); float c=h.x*2.-1., y=p.y;
  if(os==23||os==24){ // le bras s'épaissit autour de son axe, et suit l'épaule
    float a=clamp((y-M0.y)/(E0.y-M0.y),0.,1.), b=clamp((y-E0.y)/(S0.y-E0.y),0.,1.); vec2 x=mix(mix(M0.xz,E0.xz,a),S0.xz,b); x.x*=s;
    p.xz=x+(p.xz-x)*(1.+.2*c*smoothstep(.56,.68,y)); p.x+=s*.0145*c*b; return; }
  if(os==21||os==22){ vec2 x=vec2(s*.07,0.); p.xz=x+(p.xz-x)*(1.+(.16*c+.05*h.y*h.y)*smoothstep(.07,.2,y)); return; }
  if(os!=20&&os!=27&&os!=14&&os!=31&&os!=35) return;
  float w=os==31?1.:os==20?smoothstep(.985,1.045,y):0., k=c*(.06+.05*smoothstep(.68,.88,y)*smoothstep(1.02,.96,y))*(1.-w);
  float g=(y-.75)/.085, v=h.y*h.y*smoothstep(-.02,.06,p.z)*exp(-g*g)*(1.-w); // le ventre pousse devant, et l'on voit d'en haut qu'il est rond
  n.y+=n.z*p.z*v*.4*2.*g/.085;
  p.x*=1.+k+.13*v; p.z*=1.+k*.8+.4*v;
  if(w<=0.) return;
  vec3 f=fract(q*${v(PAS_TETE)})-.5; const vec3 T=vec3(0.,1.045,-.004); // large et court, ou long et étroit ; la barbe, le casque et les yeux suivent
  if(os==31){ p.x*=1.+.17*f.y*smoothstep(1.1,1.06,y); // la mâchoire
    float a=(y-1.094)/.016; if(p.z>.04) p.z+=.012*f.z*max(1.-abs(p.x)*70.,0.)*exp(-a*a); } // le nez
  p=mix(p,T+(p-T)*(1.+.06*(h.z-.5)+.015*c+vec3(.1,-.08,.03)*f.x),w);
}
`
/** le teint, le poil, le bain de teinture ; `c` : la couleur du sommet, `t` : la teinte de l'exemplaire */
export const PARURE = /* glsl */ `
void parer(inout vec4 c, inout vec3 t){
  float q=qui(); if(q<.5) return;
  int os=int(aMat.y+.5), mat=int(aMat.x+.5);
  if(mat==0&&c.a>.002&&(os>19||os==3||os==4)){ // une machine, une arme à terre y rangent un poids
    vec2 h=fract(q*${v(PAS_CHAIR)});
    if(c.a<.006){ c.rgb*=mix(vec3(1.09,1.12,1.15),vec3(.7,.635,.575),h.x); return; }
    if(c.a>.5) return; // un poil déjà blanc le reste
    vec3 p=mix(mix(${rvb(34, 26, 22)},${rvb(62, 41, 27)},smoothstep(.1,.45,h.y)),${rvb(104, 70, 42)},smoothstep(.5,.74,h.y));
    if(h.y>.78) p=${rvb(92, 43, 25)}; if(h.y>${GRIS.toFixed(2)}) p=mix(${rvb(96, 86, 78)},${rvb(142, 134, 124)},(h.y-${GRIS.toFixed(2)})*${(1 / (1 - GRIS)).toFixed(3)});
    c.rgb=p*min(dot(c.rgb,vec3(.3,.59,.11))/c.a,1.6); return; }
  vec4 e=fract(q*${v(PAS_ETOFFE)});
  if(mat>14){ // plus ou moins longtemps à la cuve, passé au soleil, pris par la poussière ; l'écu et le cimier gardent mieux la couleur du camp
    vec3 d=t*mix(.7,1.2,e.x)*(1.+vec3(.1,.02,-.1)*(e.y*2.-1.));
    d=mix(d,vec3(1.04,1.,.9)*(dot(t,vec3(.3,.5,.2))*.7+.2),.34*e.z*e.z); d=mix(d,vec3(.42,.34,.24),.26*e.w*e.w); t=mix(t,d,os==12||os==18||os==31?.55:1.);
    if(mat>15||c.a<.39) return; }
  if(mat==11) c.rgb*=mix(vec3(1.08,1.05,.98),vec3(.7,.68,.7),e.w);                  // astiqué du matin, ou bruni par dix campagnes
  else if(mat==0?os!=31:mat==9||mat==15) c.rgb*=mix(1.16,.62,e.z)*vec3(1.,1.-.07*e.w,1.-.2*e.w); // le lin jaunit, le cuir noircit
}
`
