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
 * servait à rien d'autre ici : voir VIF. Là, on se fie surtout à l'image du moment, sauf pour ceux dont on sait
 * d'où ils viennent : voir mouvement.ts. Et le passé ne sort jamais
 * de ce que montrent les neuf voisins d'aujourd'hui : une ombre qui s'en va ne laisse pas de fantôme.
 *
 * On y gagne deux fois : les quatre échantillons par point ne servent plus, et une scène peinte sans eux se
 * peint droit dans sa texture, sans le voyage aller et retour que font quatre images entières en mémoire.
 */

/**
 * Ce qu'un peintre écrit dans la transparence : ce qui bouge, ce qui ondule, ce qui ne bouge pas. Deux bits la portent : pas d'autre
 * valeur. Le chef que l'on suit avait la sienne, zéro : on le croyait collé à l'écran. Mais il se balance, la caméra traîne derrière lui,
 * et ses cheveux comme l'ourlet de sa cape bavaient ; son vrai chemin, celui de tout le monde, le rend presque à la perfection.
 */
export const VIF = { gens: 1 / 3, souple: 2 / 3, pierre: 1 } as const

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

/**
 * Ce que montrent les neuf voisins de chaque point calculé : leurs bornes, le plus proche et le plus lointain, et ce
 * qui bouge. Une fois par point calculé, et non par point de l'écran, qui en a cinq fois plus : la passe suivante n'a
 * plus qu'une lecture à faire où il lui en fallait dix-huit.
 */
export const FS_SONDER = /* glsl */ `#version 300 es
precision highp float; layout(location=0) out vec4 oBas; layout(location=1) out vec4 oHaut; layout(location=2) out vec4 oFond;
uniform sampler2D uA, uProf; uniform vec2 uPlans;
float loin(float z){ return uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x)); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), fin=textureSize(uA,0)-1; vec4 m=texelFetch(uA,c,0); vec3 bas=m.rgb, haut=bas; float z=texelFetch(uProf,c,0).r, pres=z, fond=z, vif=m.a;
  for(int i=0;i<9;i++){ if(i==4) continue; ivec2 e=ivec2(i%3-1,i/3-1), q=clamp(c+e,ivec2(0),fin); vec4 s=texelFetch(uA,q,0); bas=min(bas,s.rgb); haut=max(haut,s.rgb);
    float d=texelFetch(uProf,q,0).r; pres=min(pres,d); fond=max(fond,d); if(e.x*e.y==0) vif=min(vif,s.a); }
  oBas=vec4(bas,1.); oHaut=vec4(haut,1.); oFond=vec4(loin(pres),loin(fond),loin(z),vif); }`

export const FS_ACCUMULER = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uBas, uHaut, uFond, uAvant, uFondAvant, uElan; // l'image du moment et ce qu'on en a sondé ; ce qu'on a gardé, et la profondeur d'alors ; le chemin de chaque homme
uniform mat4 uPasse; // de l'écran d'aujourd'hui à celui d'avant
uniform vec4 uGigue; uniform vec2 uPlans; uniform vec3 uPose; // 1 si le regard n'a pas bougé ; 1 si l'on a un passé ; 1 si quelqu'un se montre
// cinq lectures filtrées au lieu de seize : la courbe de Catmull-Rom sans ses coins, qui ne pèsent presque rien
vec4 relire(vec2 q){ vec2 n=vec2(textureSize(uAvant,0)), p=q*n, c=floor(p-.5)+.5, f=p-c, f2=f*f, f3=f2*f;
  vec2 w0=f2-.5*(f3+f), w1=1.5*f3-2.5*f2+1., w3=.5*(f3-f2), w2=1.-w0-w1-w3, w12=w1+w2, m=(c+w2/w12)/n, a=(c-1.)/n, b=(c+2.)/n;
  vec4 s=textureLod(uAvant,m,0.)*(w12.x*w12.y)+textureLod(uAvant,vec2(a.x,m.y),0.)*(w0.x*w12.y)+textureLod(uAvant,vec2(b.x,m.y),0.)*(w3.x*w12.y)+textureLod(uAvant,vec2(m.x,a.y),0.)*(w12.x*w0.y)+textureLod(uAvant,vec2(m.x,b.y),0.)*(w12.x*w3.y);
  s/=w12.x*w12.y+w0.x*w12.y+w3.x*w12.y+w12.x*w0.y+w12.x*w3.y; return max(s,vec4(0.)); }
/** où était, une image plus tôt, ce que l'on voit là à telle distance ; et à quelle distance */
vec3 jadis(float d){ float z=(uPlans.y-uPlans.x*uPlans.y/d)/(uPlans.y-uPlans.x); vec4 w=uPasse*vec4(vQ*2.-1.,z*2.-1.,1.); return vec3(w.xy/w.w*.5+.5,w.w); }
// le point calculé d'alors : la finesse a pu changer d'une image à l'autre
ivec2 veille(vec2 q){ vec2 n=vec2(textureSize(uFondAvant,0)); return clamp(ivec2(floor(q*n+uGigue.zw)),ivec2(0),ivec2(n)-1); }
void main(){
  vec2 n=vec2(textureSize(uA,0)), p=vQ*n+uGigue.xy; ivec2 fin=ivec2(n)-1, c=clamp(ivec2(floor(p)),ivec2(0),fin); vec2 ecran=vec2(textureSize(uAvant,0)), e=(vec2(c)+.5-p)*ecran/n;
  // l'échantillon le plus proche et ce qu'il vaut ici ; à défaut, l'image du moment, adoucie
  vec4 un=texelFetch(uA,c,0); vec3 net=un.rgb, mou=textureLod(uA,p/n,0.).rgb, bas=texelFetch(uBas,c,0).rgb, haut=texelFetch(uHaut,c,0).rgb; vec4 fond=texelFetch(uFond,c,0); float vif=fond.w;
  // un homme dont on sait d'où il vient a un passé comme les murs, là où il était
  vec4 elan=vif<.5&&uPose.z>.5?texelFetch(uElan,c,0):vec4(0.); bool sait=elan.w>.25; float pos=elan.w>.75?0.:uPose.x, pic=exp(-mix(1.6,2.5,pos)*dot(e,e));
  // d'où vient ce point ?
  bool passant=vif<.5, pose=pos>.5, la=uPose.y>.5; vec2 q=vQ; float foi=64.; vec3 w=vec3(vQ,0.);
  if(!pose){ q=jadis(fond.x).xy+elan.xy; w=jadis(fond.z); if(un.a<.5) w.xy+=elan.xy; la=la&&all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)));
    // un mur que le pilier cachait à l'image d'avant n'a pas de passé : ce qu'on trouverait là, c'est le pilier
    if(la&&texelFetch(uFondAvant,veille(w.xy),0).y<w.z*.96-.02) foi=0.;
    // au ras d'un pilier, le mur prend le mouvement du pilier : c'est bon pour le bord, mais ce qu'il en garde ne vaut rien
    foi=min(foi,mix(12.,1.,smoothstep(.1,.8,length((q-w.xy)*ecran)))); }
  // ce qui vient de passer là, ou vient d'en partir, n'y a pas de passé non plus : une flèche se voit dès sa première image, et ne laisse rien derrière elle
  if(la&&passant!=(texelFetch(uFondAvant,veille(w.xy),0).w<.5)) foi=0.;
  vec4 h=!la?vec4(0.):pose?texelFetch(uAvant,ivec2(gl_FragCoord.xy),0):relire(q); foi=min(foi,h.a*64.);
  // le passé reste dans ce que montrent les voisins ; immobile, on lui laisse plus de jeu : une tuile fine n'est pas dans toutes les images
  vec3 jeu=haut-bas, marge=jeu*(pose&&vif>.9?.6:0.), tenu=clamp(h.rgb,bas-marge,haut+marge); float ecart=length(tenu-h.rgb)/(length(jeu)*.35+.02);
  foi*=1.-smoothstep(.1,1.5,ecart)*mix(1.,.7,pos); foi=min(foi,mix(4.,${MARCHE.toFixed(1)},sait?1.:vif)+pos*vif*${(POSE - MARCHE).toFixed(1)});
  // sans passé, on se contente d'une image adoucie ; avec, seul compte l'échantillon tombé juste ici. En marche, nul point n'attend trop longtemps le sien
  // un passant, un oiseau, la cape qui vole : dès que le passé les dément on l'oublie, et l'on préfère un bord doux à un bord en dents de peigne
  float calme=passant?1.-smoothstep(.02,.35,ecart):1.; foi*=calme; float su=smoothstep(1.,4.,foi)*(passant?mix(.5,1.,(sait?1.:pos)*calme):1.); pic=max(pic,.2*(1.-pos)); vec3 ici=mix(mou,net,su*smoothstep(0.,.3,pic)); float poids=mix(1.,pic,su);
  o=vec4((tenu*foi+ici*poids)/max(foi+poids,1e-4),min(foi+poids,63.)/64.); }`

/** ce qu'on a gardé, à l'écran : un rien de piqué, borné par ses voisins, et le grain */
export const FS_MONTRER = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uT;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), fin=textureSize(uA,0)-1;
  vec3 m=texelFetch(uA,c,0).rgb, a=texelFetch(uA,min(c+ivec2(1,0),fin),0).rgb, b=texelFetch(uA,max(c-ivec2(1,0),ivec2(0)),0).rgb, d=texelFetch(uA,min(c+ivec2(0,1),fin),0).rgb, e=texelFetch(uA,max(c-ivec2(0,1),ivec2(0)),0).rgb;
  vec3 mi=min(m,min(min(a,b),min(d,e))), ma=max(m,max(max(a,b),max(d,e)));
  o=vec4(clamp(m+(m-(a+b+d+e)*.25)*1.,mi,ma)+(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.,1.); }`
