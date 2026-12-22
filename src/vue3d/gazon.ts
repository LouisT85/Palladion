import { BRUIT, CIEL, FEUX, LUMIERE, OMBRES, PLAGE, TOITS } from './shaders'

/*
 * ═══════════════════════════ L'HERBE SOUS LES PAS ═══════════════════════════
 * Aucun brin n'est stocké : chacun naît dans le shader, du numéro de sa case.
 * Le tapis suit le regard case par case, un brin reste donc où il a poussé. Il
 * lit le même plan et les mêmes bruits que le sol (FS_SOL) : là où le sol se peint
 * en herbe, il y en a ; chemins, dalles, labours, maisons et rivages restent nus.
 */

/** un tapis : cases par côté, côté d'une case, largeur du brin, segments */
export interface Tapis {
  n: number
  pas: number
  large: number
  seg: number
}
/** du palier le plus sobre au plus beau : au premier, rien ; au dernier, un tapis fin sous les pieds et un autre jusqu'à l'horizon proche */
export const TAPIS: readonly (readonly Tapis[])[] = [
  [],
  [{ n: 170, pas: 0.19, large: 0.02, seg: 2 }],
  [{ n: 150, pas: 0.095, large: 0.0095, seg: 3 }, { n: 230, pas: 0.19, large: 0.018, seg: 2 }],
  [{ n: 230, pas: 0.075, large: 0.008, seg: 3 }, { n: 320, pas: 0.165, large: 0.015, seg: 2 }],
]
/** plus haut que cela, on ne distingue plus un brin */
export const PLAFOND_GAZON = 15

/** le coin du tapis, en cases : il s'étend surtout devant l'œil */
export function coin(t: Tapis, x: number, z: number, vx: number, vz: number): [number, number] {
  const a = (t.n * t.pas) / 2
  const l = Math.hypot(vx, vz) || 1
  const k = 0.38 * a * Math.min(1, l * 1.4)
  return [Math.floor((x + (vx / l) * k - a) / t.pas), Math.floor((z + (vz / l) * k - a) / t.pas)]
}

export const VS_GAZON = /* glsl */ `#version 300 es
precision highp float; precision highp int;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB, uPied; uniform float uT, uSec, uNeige, uPlage, uVent;
uniform ivec3 uCoin;   // coin du tapis, cases par côté
uniform vec4 uBrin;    // côté d'une case, largeur du brin, segments, portée
uniform sampler2D uSol;
${BRUIT}
${TOITS}
out vec3 vP; out vec3 vA; out vec3 vN; out float vH;
vec4 alea(ivec2 c){ uvec4 v=uvec4(uint(c.x)*1664525u+1013904223u,uint(c.y)*22695477u+1u,uint(c.x)^(uint(c.y)<<16),uint(c.y)*1103515245u+uint(c.x)*12345u);
  v=v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return vec4(v>>8u)/16777216.; }
void main(){
  gl_Position=vec4(0.,0.,9.,1.); vP=vA=vN=vec3(0.); vH=0.;
  int n=uCoin.z; ivec2 k=ivec2(gl_InstanceID%n,gl_InstanceID/n), c=uCoin.xy+((k-uCoin.xy)%n+n)%n;
  vec4 h=alea(c); vec2 W=(vec2(c)+h.xy)*uBrin.x; float d=length(W-uOeil.xz), borde=max(abs(W.x),abs(W.y));
  if(d>uBrin.w||borde>TOITS_U*.49) return;
  vec4 t=textureLod(uToits,enToits(W),0.); vec4 q=uVP*vec4(W.x,t.b+.1,W.y,1.);
  if(q.w<-.6||abs(q.x)>q.w*1.05+.7||t.b<uPlage-.24||t.r-t.b>.12) return;
  vec4 s=textureLod(uSol,W/170.+.5,0.);
  float n1=fbm(W*.07), n2=fbm(W*.55+9.), n3=fbm(W*2.1+3.), vou=textureLod(uVoute,enToits(W),0.).r;
  // la même terre nue que celle du sol
  float sec=smoothstep(.46,.82,fbm(W*.11+31.)+n3*.16)*uSec*.62, murs=smoothstep(.86,.55,vou)*.75;
  float tt=max(max(s.r,sec),murs)+(n2-.5)*.42+(n3-.5)*.34, dru=(1.-smoothstep(.26,.68,tt))*(1.-smoothstep(.08,.3,s.g))*(1.-smoothstep(.1,.3,s.a))*(1.-smoothstep(.0,.4,smoothstep(.05,-.45,t.b-uPlage+(n2-.5)*.35)));
  if(h.z>dru*(1.15-.6*uNeige)) return;
  // au bord des chemins, là où le pied ne va plus et où l'eau s'arrête, l'herbe est grasse
  float talus=smoothstep(.015,.12,s.r)*smoothstep(.62,.25,s.r);
  float haut=(.105+.17*smoothstep(.3,.72,n2*.6+n1*.4)+.05*n3+.1*talus)*(.55+.8*h.w)*mix(.45,1.,dru)*(1.-.45*uNeige);
  haut*=smoothstep(uBrin.w,uBrin.w*(.62+.2*h.x),d)*smoothstep(TOITS_U*.49,TOITS_U*.45,borde)*smoothstep(${PLAFOND_GAZON.toFixed(1)},${(PLAFOND_GAZON * 0.6).toFixed(1)},uOeil.y-t.b);
  if(haut<.012) return;
  int seg=int(uBrin.z), v=gl_VertexID; float u=float(v/2)/float(seg), cote=v==seg*2?0.:float(v&1)*2.-1.;
  float a=h.x*6.2832; vec2 face=vec2(cos(a),sin(a)), bord=vec2(-face.y,face.x), vue=normalize(W-uOeil.xz+1e-4), trav=vec2(-vue.y,vue.x);
  // un brin vu par la tranche s'ouvre un peu vers l'œil, et ne maigrit jamais sous le pixel
  bord=normalize(mix(bord,trav*(dot(bord,trav)<0.?-1.:1.),.55));
  float large=max(uBrin.y*(.7+.6*h.w),d*.00085)*(1.-u*u*.75);
  // les rafales passent en nappes sur la prairie
  float raf=bruit(W*.13-uT*vec2(.62,.24)*(.5+.5*uVent)), fr=sin(uT*(2.6+h.y*1.8)+a+W.x*.7);
  vec2 pli=face*(.18+.42*h.y)+vec2(.93,.36)*uVent*(.62*raf*raf+.07*fr)+face.yx*.04*fr*uVent;
  vec2 e=W-uPied.xz; float le=length(e), foule=smoothstep(.42,.12,le)*step(abs(t.b-uPied.y),.4); pli=mix(pli,e/max(le,.02)*1.5,foule);
  float l=length(pli), x=haut*u*u*min(l,1.6)*.8; vec3 P=vec3(W.x,t.b-.01,W.y); P.y+=haut*u*(1.-.3*min(l,1.5)*u)*(1.-.55*foule); P.xz+=pli/max(l,.01)*x+bord*cote*large;
  vec3 g=mix(uHerbeA,uHerbeB,smoothstep(.26,.66,n1*.6+n2*.4)); g*=mix(vec3(.82,.9,.8),vec3(1.25,1.08,.8),smoothstep(.25,.7,n3)); g=mix(g,vec3(dot(g,vec3(.35,.5,.15)))*vec3(1.1,1.,.72),.06);
  g=mix(g,vec3(.46,.36,.15),smoothstep(1.-.42*uSec,1.,h.w+.12*n3)*.75); g*=mix(vec3(.88,1.,.82),vec3(1.12,1.04,.95),h.y); g=mix(g,vec3(.8,.85,.93),uNeige*smoothstep(.1,.75,u)*(.55+.4*h.y));
  vA=g*mix(.62,1.32,u); vH=u; vP=P; vN=normalize(vec3(pli.x*.35+face.x*.3+bord.x*cote*.25,1.,pli.y*.35+face.y*.3+bord.y*cote*.25)); gl_Position=uVP*vec4(P,1.);
}`

export const FS_GAZON = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP; in vec3 vA; in vec3 vN; in float vH; out vec4 o;
uniform vec3 uOeil; uniform float uBrume, uMouille;
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${FEUX}
${LUMIERE}
void main(){
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec3 N=normalize(vN), A=vA*(1.-uMouille*.3), L=uSoleil;
  float s=ombre(vP+vec3(0.,.02,0.),vec3(0.,1.,0.)), jour=mix(.5,1.,vH);
  // le soleil traverse le brin quand on regarde vers lui
  float trav=pow(max(dot(-V,L),0.),3.)*(.35+.65*vH);
  vec3 col=A*vec3(1.35,1.2,.5)*uSoleilCol*s*(trav*1.05+.1*vH)+A*(uSoleilCol*s*max(dot(N,L),0.)*jour+ambiante(N)*mix(.42,1.,vH)+lueurs(vP,vec3(0.,1.,0.)));
  col+=uSoleilCol*s*reflet(N,V,L,mix(.55,.3,uMouille))*.035*vH;
  o=vec4(serrer(voiler(col,V,dist,uBrume)),1.);
}`
