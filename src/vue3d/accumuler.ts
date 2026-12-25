import type { M4 } from './maths'

/*
 * L'IMAGE QUI S'ACCUMULE. Un téléphone n'a pas le temps de calculer tous les points de son écran, mais d'une
 * image à la suivante presque rien ne change : le regard glisse, la cité reste. Chaque image décale donc sa
 * grille d'une fraction de point, et l'on garde ce que les précédentes ont vu : en une demi-seconde, chaque
 * point de l'écran a reçu son propre échantillon. C'est ce que font les jeux d'aujourd'hui, sur téléphone
 * comme ailleurs (FSR 2, SGSR 2, TAAU) ; rien n'est repris de leur code.
 *
 * L'image d'avant se retrouve par la profondeur : on sait où était, une image plus tôt, le point de mur que
 * l'on voit. Ce qui bouge de soi-même — les gens, les bêtes, la fumée — l'écrit dans la transparence, qui ne
 * servait à rien d'autre ici : voir VIF. Là, on se fie surtout à l'image du moment. Et le passé ne sort jamais
 * de ce que montrent les neuf voisins d'aujourd'hui : une ombre qui s'en va ne laisse pas de fantôme.
 *
 * On y gagne deux fois : les quatre échantillons par point ne servent plus, et une scène peinte sans eux se
 * peint droit dans sa texture, sans le voyage aller et retour que font quatre images entières en mémoire.
 */

/** ce qu'un peintre écrit dans la transparence : ce qui suit le chef, ce qui bouge, ce qui ondule, ce qui ne bouge pas. Deux bits la portent : pas d'autre valeur */
export const VIF = { chef: 0, gens: 1 / 3, souple: 2 / 3, pierre: 1 } as const

/** la suite de Halton : des décalages qui remplissent le point sans jamais se répéter ni s'aligner */
export function halton(i: number, base: number): number {
  let [f, r] = [1, 0]
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}
/** combien de décalages pour couvrir tous les points de l'écran que recouvre un point calculé, huit fois chacun */
export const cycle = (grossit: number): number => Math.max(8, Math.min(64, Math.round(8 * grossit * grossit)))
/** le décalage de la `n`-ième image, en points de la petite image, entre -0,5 et 0,5 */
export function gigue(n: number, grossit: number): [number, number] {
  const i = (n % cycle(grossit)) + 1
  return [halton(i, 2) - 0.5, halton(i, 3) - 0.5]
}
/** la même projection, la grille décalée de tant de points */
export function decaler(proj: M4, x: number, y: number, w: number, h: number): M4 {
  const p = proj.slice() as M4
  // le quatrième nombre d'un point projeté est l'opposé de sa profondeur : d'où le signe
  p[8] -= (2 * x) / w
  p[9] -= (2 * y) / h
  return p
}

/** au-delà de tant d'images, le passé ne pèse pas davantage : immobile, puis en marche */
const [POSE, MARCHE] = [24, 7]

export const FS_ACCUMULER = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uProf, uAvant, uProfAvant; // l'image du moment, sa profondeur ; ce qu'on a gardé, et la profondeur d'alors
uniform mat4 uPasse; // de l'écran d'aujourd'hui à celui d'avant
uniform vec4 uGigue; uniform vec2 uPlans; uniform vec2 uPose; // 1 si le regard n'a pas bougé ; 1 si l'on a un passé
float loin(float z){ return uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x)); }
vec3 teindre(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 rendre(vec3 c){ float t=c.x-c.z; return vec3(t+c.y,c.x+c.z,t-c.y); }
// cinq lectures filtrées au lieu de seize : la courbe de Catmull-Rom sans ses coins, qui ne pèsent presque rien
vec4 relire(vec2 q){ vec2 n=vec2(textureSize(uAvant,0)), p=q*n, c=floor(p-.5)+.5, f=p-c, f2=f*f, f3=f2*f;
  vec2 w0=f2-.5*(f3+f), w1=1.5*f3-2.5*f2+1., w3=.5*(f3-f2), w2=1.-w0-w1-w3, w12=w1+w2, m=(c+w2/w12)/n, a=(c-1.)/n, b=(c+2.)/n;
  vec4 s=textureLod(uAvant,m,0.)*(w12.x*w12.y)+textureLod(uAvant,vec2(a.x,m.y),0.)*(w0.x*w12.y)+textureLod(uAvant,vec2(b.x,m.y),0.)*(w3.x*w12.y)+textureLod(uAvant,vec2(m.x,a.y),0.)*(w12.x*w0.y)+textureLod(uAvant,vec2(m.x,b.y),0.)*(w12.x*w3.y);
  s/=w12.x*w12.y+w0.x*w12.y+w3.x*w12.y+w12.x*w0.y+w12.x*w3.y; return max(s,vec4(0.)); }
void main(){
  ivec2 fin=textureSize(uA,0)-1; vec2 n=vec2(fin+1), p=vQ*n+uGigue.xy; ivec2 c=ivec2(floor(p)); vec2 g=vec2(textureSize(uAvant,0))/n;
  // les neuf voisins : ce qu'ils montrent, leur étendue, le plus proche de l'œil
  vec3 m1=vec3(0.), m2=m1, net=m1, mou=m1, bas=vec3(9.), haut=vec3(-9.); float wn=0., wm=0., pic=0., z=1., vif=1.; ivec2 zc=c;
  for(int i=0;i<9;i++){ ivec2 q=clamp(c+ivec2(i%3-1,i/3-1),ivec2(0),fin); vec4 s=texelFetch(uA,q,0); float d=texelFetch(uProf,q,0).r; vec3 t=teindre(s.rgb);
    vec2 e=vec2(q)+.5-p; float r=dot(e,e), k=exp(-2.3*r), f=exp(-mix(1.6,2.5,uPose.x)*dot(e*g,e*g));
    m1+=t; m2+=t*t; bas=min(bas,t); haut=max(haut,t); net+=t*f; wn+=f; mou+=t*k; wm+=k; pic=max(pic,f); if(d<z){ z=d; zc=q; } if(r<1.2) vif=min(vif,s.a); }
  m1/=9.; m2=sqrt(max(m2/9.-m1*m1,0.));
  // d'où vient ce point ? ce qui suit le chef est resté au même endroit de l'écran
  vec2 q=vQ; bool chef=vif<.1; if(!chef&&uPose.x<.5){ vec4 w=uPasse*vec4(vQ*2.-1.,z*2.-1.,1.); q=w.xy/w.w*.5+.5; }
  bool la=uPose.y>.5&&all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)));
  vec4 h=!la?vec4(0.):uPose.x>.5?texelFetch(uAvant,ivec2(gl_FragCoord.xy),0):relire(q);
  float foi=h.a*64.; vec3 passe=teindre(h.rgb);
  // un mur que le pilier cachait à l'image d'avant n'a pas de passé : ce qu'on trouverait là, c'est le pilier
  if(la&&uPose.x<.5&&!chef){ vec4 w=uPasse*vec4(vQ*2.-1.,texelFetch(uProf,clamp(c,ivec2(0),fin),0).r*2.-1.,1.); w.xyz=w.xyz/w.w*.5+.5; vec2 a=w.xy*n+uGigue.zw-.5; float d=0.;
    for(int i=0;i<4;i++) d=max(d,texelFetch(uProfAvant,clamp(ivec2(floor(a))+ivec2(i&1,i>>1),ivec2(0),fin),0).r);
    if(loin(d)<loin(w.z)*.96-.02) foi=0.;
    // au ras d'un pilier, le mur prend le mouvement du pilier : c'est bon pour le bord, mais ce qu'il en garde ne vaut rien
    foi=min(foi,mix(12.,1.,smoothstep(.4,2.,length((q-w.xy)*vec2(textureSize(uAvant,0)))))); }
  // le passé reste dans ce que montrent les voisins ; immobile, on leur laisse plus de jeu : une tuile fine n'est pas dans toutes les images
  vec3 marge=(haut-bas)*(uPose.x>.5&&vif>.9?.6:0.), b0=bas-marge, b1=haut+marge;
  vec3 tenu=clamp(passe,b0,b1); float ecart=length(tenu-passe)/(length(m2)+.02); foi*=1.-smoothstep(.1,1.5,ecart)*mix(1.,.7,uPose.x); foi=min(foi,mix(3.,${MARCHE.toFixed(1)},vif)+uPose.x*vif*${(POSE - MARCHE).toFixed(1)});
  // sans passé, on se contente d'une image adoucie ; avec, seul compte l'échantillon tombé juste ici
  pic=max(pic,.12*(1.-uPose.x)); // en marche, nul point n'attend trop longtemps le sien
  vec3 ici=mix(mou/wm,net/max(wn,1e-4),smoothstep(1.,4.,foi)*smoothstep(0.,.05,wn)); float poids=mix(1.,pic,smoothstep(1.,4.,foi));
  vec3 r=(tenu*foi+ici*poids)/max(foi+poids,1e-4);
  o=vec4(max(rendre(r),0.),min(foi+poids,63.)/64.); }`

/** ce qu'on a gardé, à l'écran : un rien de piqué, borné par ses voisins, et le grain */
export const FS_MONTRER = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uT;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), fin=textureSize(uA,0)-1;
  vec3 m=texelFetch(uA,c,0).rgb, a=texelFetch(uA,min(c+ivec2(1,0),fin),0).rgb, b=texelFetch(uA,max(c-ivec2(1,0),ivec2(0)),0).rgb, d=texelFetch(uA,min(c+ivec2(0,1),fin),0).rgb, e=texelFetch(uA,max(c-ivec2(0,1),ivec2(0)),0).rgb;
  vec3 mi=min(m,min(min(a,b),min(d,e))), ma=max(m,max(max(a,b),max(d,e)));
  o=vec4(clamp(m+(m-(a+b+d+e)*.25)*1.,mi,ma)+(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.,1.); }`
