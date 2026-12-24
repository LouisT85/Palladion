/*
 * L'AGRANDISSEUR. Au téléphone, la scène se peint sur moins de points que l'écran n'en a : 1560 × 720
 * pour 2340 × 1080. Le navigateur étirait la toile, et un étirement ordinaire mêle quatre voisins sans
 * regarder ce qu'ils montrent : tout bord devient une pente molle. Ici la toile a la taille de l'écran,
 * et une passe de plus agrandit l'image finie, tons et couleurs faits, en suivant ses arêtes.
 *
 * Quatre voisins donnent le sens de l'arête (la croix de Roberts) et les bornes à ne pas franchir. Puis
 * cinq lectures filtrées, en croix couchée sur l'arête : le long, on ajoute, et l'escalier se lisse ; en
 * travers, on retranche, et le bord se resserre. Bornée par ses voisins, la netteté ne cerne personne.
 *
 * Mesuré contre les agrandisseurs des jeux, sur quatre vues de la cité, 1560 × 720 vers 2340 × 1080. FSR 1
 * d'AMD (EASU) n'est plus proche du natif que de 0,1 dB et coûte près du triple. SGSR 1 de Qualcomm compte sur
 * `textureGather`, que WebGL2 n'a pas : il coûte un bon tiers de plus, s'éloigne du natif de 0,2 à 0,8 dB
 * et laisse un escalier sur les biais. Rien n'est repris de leur code.
 */

/** au-delà de tant de pixels par point, l'écran est celui d'un téléphone */
export const DENSE = 2.4

/** le piqué du tirage quand l'image va être agrandie : plus vif, les deux nettetés se cumulent et le pavé fourmille */
export const PIQUE = 0.4

/** pas le long de l'arête et en travers, en points de la petite image ; poids de ce qu'on ajoute et de ce qu'on retranche */
const [LONG, TRAVERS, LISSE, NET] = [0.6, 1.2, 0.4, 0.3]
/** ce qu'il reste de netteté à un point seul de son avis : la trame d'un mur qui s'efface, un gravier. Un vrai bord, lui, monte d'un côté et descend de l'autre */
const SEUL = 0.3
const f = (v: number) => v.toFixed(4)

export const FS_AGRANDIR = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uT;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float gris(vec3 c){ return dot(c,vec3(.25,.5,.25)); }
void main(){
  vec2 t=1./vec2(textureSize(uA,0)), q=(floor(vQ/t-.5)+.5)*t; vec3 m=textureLod(uA,vQ,0.).rgb;
  vec3 a=textureLod(uA,q,0.).rgb, b=textureLodOffset(uA,q,0.,ivec2(1,0)).rgb, c=textureLodOffset(uA,q,0.,ivec2(0,1)).rgb, d=textureLodOffset(uA,q,0.,ivec2(1,1)).rgb;
  vec3 mi=min(min(a,b),min(c,d)), ma=max(max(a,b),max(c,d));
  // un ciel, un mur à l'ombre : rien à redresser, et le grain n'y gagne rien
  if(gris(ma)-gris(mi)>.03){
    float u=gris(d)-gris(a), v=gris(b)-gris(c); vec2 s=vec2(v-u,u+v); s*=inversesqrt(dot(s,s)+3e-5);
    vec2 l=s*t*${f(LONG)}, n=vec2(-s.y,s.x)*t*${f(TRAVERS)};
    vec3 k=textureLod(uA,vQ+l,0.).rgb+textureLod(uA,vQ-l,0.).rgb, w=textureLod(uA,vQ+n,0.).rgb, z=textureLod(uA,vQ-n,0.).rgb;
    float g=gris(m), g1=gris(w)-g, g2=gris(z)-g, net=${f(NET)}*mix(${f(SEUL)},1.,abs(g1-g2)/(abs(g1)+abs(g2)+1e-3));
    m=clamp((m+k*${f(LISSE)}-(w+z)*net)/(${f(1 + 2 * LISSE)}-2.*net),mi,ma); }
  // le grain se pose à la taille de l'écran : agrandi, il se verrait
  o=vec4(m+(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.,1.);
}`
