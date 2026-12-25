import { COTE } from './carreaux'
import { DEPLACEMENT_LU } from './animation'
import { PARURE } from './individus'
import { CASES } from './lueurs'
import { ENTREES_FINES } from './flux'
import { ETENDUE, GLSL_COUCHES } from './matieres'
import { MAT } from './maillage'
import { OCTETS } from './octets'
import { PEAU } from './peau'

/*
 * ═══════════════════════════ LES SHADERS ═══════════════════════════
 *
 * Aucune texture n'est chargée : les matières sont cuites au lancement (voir
 * matieres.ts), et ce qui dépend du LIEU se décide ici, par pixel : coulures
 * sous les toits, pied de mur sali, mousse au nord, dalles mangées par l'herbe.
 *
 * Règle d'or sous Direct3D : aucune dérivée, aucun échantillonnage implicite
 * dans une branche. Le compilateur aplatirait tout, et l'ouverture gèlerait.
 */

export const BRUIT = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// table de hasard tirée au lancement (voir moteur.ts) : une lecture au lieu de quatre hachages
uniform sampler2D uBruit;
float bruit(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(uBruit,(i+f+.5)/256.,0.).r; }
float fbm(vec2 p){ return .5*bruit(p)+.25*bruit(p*2.03+vec2(17.1,9.7))+.125*bruit(p*4.12+vec2(51.8,29.4))+.0625*bruit(p*8.37+vec2(122.3,69.4)); }
// la matière des nuages, vue du ciel : elle les dessine, et porte leur ombre au sol
float masse(vec2 p){ return bruit(p*.55+3.)*.62+bruit(p*1.25+vec2(9.1,4.7))*.3+bruit(p*2.7+vec2(1.3,7.9))*.13; }
`

/**
 * Le tampon HDR garde des couleurs COMPRESSÉES : la moyenne des quatre
 * échantillons d'un bord éclatant resterait sinon crénelée après le tirage.
 */
export const PLAGE = /* glsl */ `
vec3 serrer(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))*.25); }
vec3 ouvrir(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b))*.25,.004); }
`

/** de la lumière à l'écran */
const PELLICULE = /* glsl */ `
// courbe filmique (Hable) : un pied qui creuse les ombres, une épaule qui retient les blancs
vec3 film(vec3 x){ return (x*(.22*x+.03)+.002)/(x*(.22*x+.3)+.06)-.0333; }
// les couches de la pellicule bavent l'une sur l'autre : une lumière forte blanchit au lieu de saturer, un ocre au soleil va vers la crème et non vers la moutarde
vec3 pellicule(vec3 c){ c=c*.87+vec3(c.r*.03+c.g*.07+c.b*.03,c.r*.05+c.g*.05+c.b*.03,c.r*.03+c.g*.06+c.b*.04); return pow(clamp(film(c)/film(vec3(8.5)),0.,1.),vec3(1./2.2)); }`
/** la fin du tirage : l'étalonnage et le coin sombre de l'objectif */
const ETALONNER = /* glsl */ `
vec3 etalonner(vec3 c, vec2 q){
  // étalonnage : ombres un peu froides, lumières de crème
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,mix(1.3-.3*smoothstep(.6,1.,l),1.04,uNuit));
  // sous la lune l'œil ne voit plus le vert : l'ombre tire au bleu, les braises gardent leur feu
  c=mix(c,l*vec3(.8,.97,1.28),uNuit*.38*(1.-smoothstep(.2,.7,l))*smoothstep(.12,-.06,c.r-max(c.g,c.b)));
  c+=(vec3(-.006,.002,.012)*(1.-smoothstep(0.,.45,l))+vec3(.012,.004,-.012)*smoothstep(.4,.95,l))*(1.-uNuit);
  vec2 v=q-.5; return c*(1.-dot(v,v)*.38); }`

/** ciel analytique, partagé par le fond, la brume et les reflets de l'eau */
export const CIEL = /* glsl */ `
uniform vec3 uSoleil;      // direction de l'astre qui éclaire
uniform vec3 uSoleilCol;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNuit;
uniform float uCouvert;    // 0 ciel clair → 1 plafond bas
vec3 cielBase(vec3 d){
  float h=clamp(d.y,0.,1.), k=1.-pow(1.-h,4.6), s=max(dot(d,uSoleil),0.);
  // soleil bas : le miel reste de son côté, l'horizon d'en face bleuit ; entre l'or et le bleu,
  // une bande pâle, car en ligne droite de l'un à l'autre le ciel virerait au mauve
  float bas=smoothstep(.5,.16,uSoleil.y)*(1.-uCouvert), dos=.5-.5*dot(d.xz,uSoleil.xz)/max(length(d.xz)*length(uSoleil.xz),1e-3);
  vec3 hz=mix(uHorizon,dot(uHorizon,vec3(.33))*vec3(.8,.96,1.22),bas*.6*dos*dos);
  vec3 c=mix(hz,uZenith,k)+vec3(.06,.1,.055)*6.75*k*k*(1.-k)*bas;
  c+=uSoleilCol*(pow(s,4.)*.045+pow(s,40.)*.14)*(1.-uCouvert*.8)*(1.-uNuit*.75);
  return c;
}
// la brume prend la couleur du ciel, et s'embrase vers le soleil. Elle dort au ras du sol :
// de haut, le regard n'en traverse qu'une tranche, et l'air qu'il voit dessous est bleu
vec3 voiler(vec3 col, vec3 V, float dist, float brume){
  float dy=abs(V.y)*dist/34.+.001, b=1.-exp(-pow(dist*brume*(1.-exp(-dy))/dy,1.35)); vec3 dv=normalize(vec3(-V.x,max(-V.y,0.)+.03,-V.z));
  float s=max(dot(-V,uSoleil),0.); vec3 c=cielBase(dv)*.94+uSoleilCol*pow(s,3.)*.085*(1.-uCouvert);
  c=mix(c,uZenith*1.15+uHorizon*.22,smoothstep(.12,.6,V.y)*.75);
  return mix(col,c,clamp(b,0.,1.));
}
`

/**
 * Trois cartes d'ombre, une par couche d'une même texture ; uCasc dit laquelle. Le filtre à neuf
 * lectures pondérées (tente de 5 x 5) est lisse sans tirage au sort : rien ne grouille.
 *
 * Le soleil n'est pas un point : ce qui touche le sol y porte une ombre franche,
 * ce qui le domine de haut une ombre molle. La carte suivante, aux mailles trois
 * fois plus larges, donne ce flou sans une lecture de trop au même endroit.
 */
export const OMBRES = /* glsl */ `
uniform highp sampler2DArrayShadow uOmbre;
// la carte n'a qu'un niveau : texture() n'a pas de finesse à choisir, et GLSL n'offre pas textureLod() pour des ombres à couches
#define LIRE(x,y,k,z) texture(uOmbre,vec4(x,y,k,z))
uniform mat4 uVPO[3];
uniform vec4 uCasc[3];   // décalage le long de la normale, biais en profondeur, texel, couche
uniform int uNbCasc;
uniform int uQualite;
// quatre lectures bien placées : la pénombre la plus étroite, au prix d'une seule sur toutes les cartes qui filtrent d'elles-mêmes
float carteMolle(vec3 c, float k, float px){
  vec2 uv=c.xy/px, b=floor(uv+.5), st=uv+.5-b; b=(b-.5)*px; vec2 w0=3.-2.*st, w1=1.+2.*st, d0=((2.-st)/w0-1.)*px, d1=(st/w1+1.)*px;
  return (w0.x*w0.y*LIRE(b.x+d0.x,b.y+d0.y,k,c.z)+w1.x*w0.y*LIRE(b.x+d1.x,b.y+d0.y,k,c.z)
    +w0.x*w1.y*LIRE(b.x+d0.x,b.y+d1.y,k,c.z)+w1.x*w1.y*LIRE(b.x+d1.x,b.y+d1.y,k,c.z))/16.;
}
float carte(vec3 c, float k, float px){
  if(uQualite<1) return LIRE(c.x,c.y,k,c.z);
  if(uQualite<3) return carteMolle(c,k,px);
  float n=1./px; vec2 uv=c.xy*n; vec2 b=floor(uv+.5); vec2 st=uv+.5-b; b=(b-.5)*px;
  vec3 wu=vec3(4.-3.*st.x,7.,1.+3.*st.x), wv=vec3(4.-3.*st.y,7.,1.+3.*st.y);
  vec3 du=vec3((3.-2.*st.x)/wu.x-2.,(3.+st.x)/7.,st.x/wu.z+2.)*px, dv=vec3((3.-2.*st.y)/wv.x-2.,(3.+st.y)/7.,st.y/wv.z+2.)*px;
  float s=0.;
  for(int j=0;j<3;j++) for(int i=0;i<3;i++) s+=wu[i]*wv[j]*LIRE(b.x+du[i],b.y+dv[j],k,c.z);
  return s/144.;
}
const float HAUT=.0082;
uniform vec3 uNues;       // dérive des nuages, seuil où ils prennent corps, force de leur ombre
float ombre(vec3 P, vec3 N){
  float s=1., reste=1.;
  for(int i=0;i<3;i++){
    if(i>=uNbCasc||reste<=0.) break;
    vec3 c=(uVPO[i]*vec4(P+N*uCasc[i].x,1.)).xyz*.5+.5; vec2 m=abs(c.xy-.5); float bord=max(m.x,m.y);
    if(bord>.49||c.z>1.) continue;
    float w=1.-smoothstep(.44,.49,bord), net=carte(vec3(c.xy,c.z-uCasc[i].y),uCasc[i].w,uCasc[i].z);
    if(uQualite>1&&i+1<uNbCasc){
      vec3 e=(uVPO[i+1]*vec4(P+N*uCasc[i+1].x,1.)).xyz*.5+.5; vec2 q=abs(e.xy-.5); float dans=1.-smoothstep(.42,.48,max(q.x,q.y));
      // HAUT : on ne compte plus que ce qui se dresse à plus de trois mètres
      float mou=dans>0.?carteMolle(vec3(e.xy,e.z-uCasc[i+1].y-HAUT),uCasc[i+1].w,uCasc[i+1].z):1.;
      // sans seuil sur mou : là où la carte lointaine ne voit plus rien, la fine garderait son ombre dure, en marches d'escalier
      // au grand jour comme en pleine ombre haute, rien à départager : on s'épargne la dernière lecture
      if(dans>0.) net=mix(net,min(mou,net>.998||mou<.002?1.:1.-clamp(carteMolle(vec3(c.xy,c.z-uCasc[i].y-HAUT),uCasc[i].w,uCasc[i].z)-net,0.,1.)),dans);
    }
    s-=reste*w*(1.-net); reste*=1.-w;
  }
  if(uNues.z<=0.||s<=0.) return s;
  vec2 nu=(P.xz+uSoleil.xz/max(uSoleil.y,.25)*80.)*.0181+vec2(uNues.x,0.);
  return s*(1.-uNues.z*smoothstep(uNues.y-.02,uNues.y+.13,masse(nu)));
}
`

/**
 * La même ombre, lue au SOMMET d'un brin ou d'un pétale : une lecture suffit à ce
 * qui est plus étroit que la pénombre, et le pixel n'a plus rien à chercher.
 * texture() et non textureLod() : dans un shader de sommets, ANGLE traduit la seconde
 * par SampleCmp, que Direct3D n'admet qu'au pixel ; le contexte tombe au premier dessin.
 */
export const OMBRE_SOMMET = /* glsl */ `
uniform highp sampler2DArrayShadow uOmbre;
uniform mat4 uVPO[3];
uniform vec4 uCasc[3];
uniform int uNbCasc;
uniform vec3 uNues, uSoleil;
float ombreSommet(vec3 P){
  vec3 a=(uVPO[0]*vec4(P+vec3(0.,uCasc[0].x,0.),1.)).xyz*.5+.5, b=(uVPO[1]*vec4(P+vec3(0.,uCasc[1].x,0.),1.)).xyz*.5+.5, c=(uVPO[2]*vec4(P+vec3(0.,uCasc[2].x,0.),1.)).xyz*.5+.5;
  bool A=max(abs(a.x-.5),abs(a.y-.5))<.475, B=max(abs(b.x-.5),abs(b.y-.5))<.475||uNbCasc<3; vec3 q=A?a:B?b:c; float k=A?uCasc[0].w:B?uCasc[1].w:uCasc[2].w, pr=A?uCasc[0].y:B?uCasc[1].y:uCasc[2].y;
  float s=texture(uOmbre,vec4(clamp(q.x,.004,.996),q.y,k,min(q.z-pr,1.))); s=max(s,smoothstep(.47,.49,max(abs(q.x-.5),abs(q.y-.5))));
  return s*(1.-uNues.z*smoothstep(uNues.y-.02,uNues.y+.13,masse((P.xz+uSoleil.xz/max(uSoleil.y,.25)*80.)*.0181+vec2(uNues.x,0.)))); }
`

/** ce qui surplombe : hauteur du plus haut volume et du sol, puis part de ciel visible */
export const TOITS = /* glsl */ `
uniform sampler2D uToits;   // r dessus des volumes, v le plus haut d'entre eux à deux cases à la ronde (voir FS_ENFLER), b sol
uniform sampler2D uVoute;   // r part de ciel visible du sol
const float TOITS_U=170.;
vec2 enToits(vec2 w){ return w/TOITS_U+.5; }
vec2 couvert(float h){ return vec2(smoothstep(.15,.9,h)*(1.-smoothstep(2.5,7.,h)*.35),smoothstep(.3,.8,h)); }
`

const COUVRE = /* glsl */ `
// ce qui couvre ce point, pesé sur neuf cases : une seule dessinerait son escalier en dents de scie sur les murs en pente
vec2 couvre(vec2 w, float y){
  vec2 q=enToits(w)*vec2(textureSize(uToits,0));
  if(uQualite<2){ ivec2 e=ivec2(floor(q-.5)); vec2 z=smoothstep(0.,1.,fract(q-.5)); // quatre au palier moyen, fondues l'une dans l'autre
    return mix(mix(couvert(texelFetch(uToits,e,0).r-y),couvert(texelFetch(uToits,e+ivec2(1,0),0).r-y),z.x),mix(couvert(texelFetch(uToits,e+ivec2(0,1),0).r-y),couvert(texelFetch(uToits,e+ivec2(1),0).r-y),z.x),z.y); }
  ivec2 c=ivec2(floor(q)); vec2 f=fract(q), s=vec2(0.);
  vec2 k0=.5*(1.-f)*(1.-f), k2=.5*f*f, k1=1.-k0-k2;
  for(int j=0;j<9;j++){ int a=j%3, b=j/3; float h=texelFetch(uToits,c+ivec2(a-1,b-1),0).r-y;
    s+=(a==0?k0.x:a==1?k1.x:k2.x)*(b==0?k0.y:b==1?k1.y:k2.y)*couvert(h); }
  return s; }
`

export const FEUX = /* glsl */ `
uniform int uNbFeux;
uniform vec4 uFeux[24];
uniform float uT;
uniform highp usampler2D uFoyers; // par case, les feux qui l'atteignent, cinq bits chacun : voir lueurs.ts
uniform vec4 uAire;
uniform float uPorteeFeu; // au carré, pour un feu de force un : voir porteeFeu dans lueurs.ts
vec3 lueurs(vec3 P, vec3 N){
  vec3 s=vec3(0); ivec2 ou=ivec2(floor((P.xz-uAire.xy)*uAire.zw)); if(min(ou.x,ou.y)<0||max(ou.x,ou.y)>=${CASES}) return s;
  for(uint k=texelFetch(uFoyers,ou,0).r;k!=0u;k>>=5){
    int i=int(k&31u)-1; vec3 d=uFeux[i].xyz-P; float q=dot(d,d); float r=uFeux[i].w;
    if(q<r*r*uPorteeFeu){
      float va=.82+.18*sin(uT*9.+float(i)*2.3)*sin(uT*5.3+float(i));
      float at=r*r/(q+.6)*smoothstep(r*r*uPorteeFeu,0.,q);
      s+=vec3(1.,.46,.15)*at*va*(max(dot(N,normalize(d)),0.)*.8+.2);
    }
  }
  return s*(1.3*uNuit+.1);
}
`

/**
 * Ce qui ne marche pas se passe des gestes : murs, arbres et brins ont leur
 * propre placement. Le compilateur met plusieurs secondes sur celui des gens ;
 * autant ne le lui donner que deux fois, et l'ombre des murs y gagne aussi.
 */
const ENTREES_FIXES = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=3) in vec2 aUv;
${OCTETS}`
const POSER_FIXE = /* glsl */ `
layout(location=5) in vec4 iPos;
layout(location=6) in vec4 iCol;
layout(location=7) in vec4 iAnim;
uniform float uT;
uniform vec4 uMod;                 // étirement vertical, coupe, vent, chute en secondes ; négatif, -(50 + la cote sous laquelle on ne dessine plus)
uniform vec4 uSocle;               // de ce qui tombe : le milieu, la cote du sol, la demi-largeur
void placer(out vec3 P, out vec3 N){
  vec3 p=aPos, n=aNor.xyz; int mat=int(aMat.x+.5);
  p.y*=uMod.x; p*=iCol.w; if(iAnim.y>0.){ p.xz*=iAnim.xy; n=normalize(vec3(n.x/iAnim.x,n.y,n.z/iAnim.y)); } float c=cos(iPos.w), s=sin(iPos.w); mat2 r=mat2(c,-s,s,c);
  p.xz=r*p.xz; n.xz=r*n.xz; p.y+=dot(p.xz,iAnim.zw); p+=iPos.xyz; // un pavé, une travée suivent la pente du sol
  if(mat==7||mat==16||mat==18){
    float k=aCol.a*uMod.z;
    p.x+=k*(sin(uT*1.7+p.x*.35+p.z*.21)*.16+sin(uT*4.3+p.z*1.7+p.y*2.)*.05);
    p.z+=k*sin(uT*1.3+p.z*.3+p.x*.4)*.09;
  }
  if(mat==9){ float k=aCol.a; p.z+=k*sin(uT*3.2+p.x*1.6+p.y*1.1)*.16*uMod.z; p.x+=k*sin(uT*2.6+p.y*1.5)*.06; }
  if(uMod.w>0.){
    if(aMat.y>63.5){ // taillé en blocs, voir blocs.ts : le cœur s'effondre d'abord, des murs les uns s'écroulent sur place, les autres basculent dehors ; chacun tombe d'une pièce
      int b=int(aMat.y+.5)-64; bool coeur=(b&1)==1; float A=(float(b/12)+.5)*.3927, et=float((b/2)%6), h=fract(float(b)*.618), verse=coeur?0.:step(.45,fract(float(b/36)*.754+.31));
      vec2 u=vec2(cos(A),sin(A)); vec3 C=vec3(uSocle.x+u.x*uSocle.w*(coeur?.35:.8),uSocle.y+(et+.5)*1.6,uSocle.z+u.y*uSocle.w*(coeur?.35:.8)), e=p-C;
      float t=max(0.,uMod.w-(coeur?h*.14:.14+h*.24+(5.-et)*.03)), v=min(t,sqrt(max(C.y-uSocle.y-.4,.04)/4.9)), a=v*(h-.5)*2.2+verse*min(1.45,v*v*1.9), c1=cos(a), s1=sin(a), r=dot(e.xz,u), nr=dot(n.xz,u), k=1.-smoothstep(1.5,2.05,uMod.w);
      e=vec3(e.x-u.x*r,e.y*c1-r*s1,e.z-u.y*r)+vec3(u.x,0.,u.y)*(r*c1+e.y*s1); n=vec3(n.x-u.x*nr,n.y*c1-nr*s1,n.z-u.y*nr)+vec3(u.x,0.,u.y)*(nr*c1+n.y*s1);
      C.xz+=u*v*(coeur?0.:.25+h*.6+verse*(.5+et*.45)); C.y-=4.9*v*v+(t-v)*.6; p=C+e*k;
    } else { // d'un seul tenant : il s'affaisse, le milieu d'abord, sans se déchirer
      vec2 e=aPos.xz-uSocle.xz; float l=length(e), k=min(l/max(uSocle.w,.5),1.2), t=max(0.,uMod.w-(.5+.5*sin(e.x*.9+e.y*.7+1.))*.16-k*.26), d=4.6*t*t; p.y-=d; p.xz+=e/max(l,.01)*min(d,2.5)*.16*k;
    }
  }
  P=p; N=n;
}
`
const PLACER_FIXE = ENTREES_FIXES + POSER_FIXE

/** un garde ou une torche posés sur un pan qui remonte : on ne les montre qu'une fois la pierre arrivée sous eux */
const APPUI = /* glsl */ `
uniform vec4 uPans[4];             // les pans qui remontent : angle, demi-largeur, cote atteinte, rayon du mur
bool enLair(){ for(int i=0;i<4;i++){ vec4 q=uPans[i]; if(q.y<=0.) break;
    float a=atan(iPos.z,iPos.x)-q.x; if(abs(atan(sin(a),cos(a)))<q.y&&abs(length(iPos.xz)-q.w)<5.&&iPos.y>q.z+.15) return true; }
  return false; }
float ras(float y){ for(int i=0;i<4;i++){ vec4 q=uPans[i]; if(q.y<=0.) break; // les vantaux, eux, montent avec elle
    float a=atan(iPos.z,iPos.x)-q.x; if(abs(atan(sin(a),cos(a)))<q.y&&abs(length(iPos.xz)-q.w)<4.) y=min(y,max(q.z,1.8)); }
  return y; }
`

const vsScene = (placer: string, parure = '') => /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uOeil;
uniform vec3 uFondu;               // l'arbre change de modèle entre ces deux distances de l'œil ; 1 : il s'en va, -1 : il vient, 0 : il n'en a qu'un
${placer}
${APPUI}
${parure}
out vec3 vP; out vec3 vN; out vec4 vC; out vec2 vUv; out vec3 vTeinte; flat out int vMat; flat out int vFil; flat out int vBeni; out float vPh; flat out float vFondu; out vec2 vRive; flat out int vLot;
void main(){ deballer(); { uvec2 e=uvec2(oNor>>24,oNor>>26)&3u; vRive=mix(vec2(e)-1.,vec2(.5),equal(e,uvec2(0u))); vLot=int(oNor>>28); } // voir RIVE
  float loin=clamp((length(uOeil-iPos.xyz)-uFondu.x)/max(uFondu.y-uFondu.x,.01),0.,1.); vFondu=uFondu.z==0.?0.:uFondu.z>0.?loin:1.-loin;
  vec3 P,N; placer(P,N); P.y=ras(P.y);
  vP=P; vN=N; vC=aCol; vUv=aUv; vMat=int(aMat.x+.5); vFil=int(aMat.z+.5); vBeni=int(iCol.r*.25); vTeinte=vec3(mod(iCol.rg,4.),iCol.b); vPh=iAnim.x;${parure && '\n  { vec4 c=vC; vec3 t=vTeinte; parer(c,t); vC=c; vTeinte=t; }'}
  gl_Position=enLair()?vec4(0.,0.,9.,1.):uVP*vec4(P,1.);
}`

const vsOmbre = (placer: string) => /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP;
${placer}
${APPUI}
out vec3 vP; out vec2 vUv; flat out int vMat;
void main(){ deballer(); vec3 P,N; placer(P,N); P.y=ras(P.y); vP=P; vUv=aUv; vMat=int(aMat.x+.5); gl_Position=enLair()?vec4(0.,0.,9.,1.):uVP*vec4(P,1.); }`

export const VS_SCENE = vsScene(PLACER_FIXE)
export const VS_OMBRE = vsOmbre(PLACER_FIXE)
/** la même ombre, tirée d'un flux quatre fois plus léger : voir flux.ts */
export const VS_OMBRE_FINE = vsOmbre(ENTREES_FINES + POSER_FIXE)
export const VS_GENS = vsScene(DEPLACEMENT_LU, PARURE)
export const VS_OMBRE_GENS = vsOmbre(DEPLACEMENT_LU)

/**
 * La case d'herbier d'un panneau de feuillage : u et v portent la feuille (-1..1),
 * plus quatre fois le rang de la case (u) et quatre fois son épaisseur dans l'arbre (v).
 */
const HERBIER = /* glsl */ `
vec2 rang(vec2 t){ return floor(t*.25+.5); }
vec2 herbier(vec2 t, vec2 r){ return (vec2(mod(r.x,4.),floor(r.x*.25))+(t-r*4.)*.5+.5)*.25; }
`

export const FS_OMBRE = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vP; in vec2 vUv; flat in int vMat; uniform vec4 uMod; uniform sampler2DArray uMatA;
${GLSL_COUCHES}
${HERBIER}
void main(){ vec2 g=fwidth(vUv); if(vP.y>uMod.y||vMat==10||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard;
  if(vMat==7){ float l=clamp(log2(max(g.x,g.y)*.125*float(textureSize(uMatA,0).x)+1e-6)-.5,0.,5.);
    // l'ombre suit la même règle que l'image : le bord des feuilles de près, leur densité de loin
    if(textureLod(uMatA,vec3(herbier(vUv,rang(vUv)),C_RAMEAU),l).a<mix(.5,.36,smoothstep(.6,2.8,l))) discard; } }`

/** l'ombre de ce qui est plein : la carte n'a rien à calculer, elle va deux fois plus vite */
export const FS_RIEN = /* glsl */ `#version 300 es
precision mediump float; void main(){}`

/**
 * Des carreaux d'une carte d'ombre, ceux que notent seize entiers : voir carreaux.ts. On les met de côté et on les remet en les
 * PEIGNANT, jamais par blitFramebuffer : vers une couche, le pilote des Adreno se trompe de couche (voir epreuve.ts).
 */
export const VS_CARREAUX = /* glsl */ `#version 300 es
precision highp float; uniform int uLignes[${COTE}]; uniform float uZ;
void main(){ int k=gl_VertexID/6, c=gl_VertexID%6, x=k%${COTE}, y=k/${COTE};
  vec2 p=vec2(c==1||c==2||c==4?1.:0.,c==2||c==4||c==5?1.:0.);
  gl_Position=((uLignes[y]>>x)&1)==1?vec4((vec2(float(x),float(y))+p)*${(2 / COTE).toFixed(4)}-1.,uZ*2.-1.,1.):vec4(0.,0.,9.,1.); }`
/** remet dans une carte ce que la réserve en gardait */
export const FS_REMETTRE = /* glsl */ `#version 300 es
precision highp float; uniform highp sampler2D uReserve; void main(){ gl_FragDepth=texelFetch(uReserve,ivec2(gl_FragCoord.xy),0).r; }`
/** met de côté, dans la réserve, un morceau de cette carte */
export const FS_GARDER = /* glsl */ `#version 300 es
precision highp float; uniform highp sampler2DArray uCartes; uniform int uCouche; void main(){ gl_FragDepth=texelFetch(uCartes,ivec3(ivec2(gl_FragCoord.xy),uCouche),0).r; }`
/** pour l'épreuve : le milieu de chaque carreau, une carte à côté de l'autre */
export const FS_RELEVER = /* glsl */ `#version 300 es
precision highp float; uniform highp sampler2DArray uCartes; uniform int uPas; out vec4 o;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); o=vec4(texelFetch(uCartes,ivec3((p%${COTE})*uPas+uPas/2,p.x/${COTE}),0).r); }`

/**
 * La profondeur des murs, posée avant leur peinture : le pinceau coûte cher, on ne
 * le passe que sur ce qui se verra. N'y entre que ce qui est plein à coup sûr — ni
 * feuille, ni étoffe, ni flamme, ni poil, ni rien de ce que FS_SCENE efface entre
 * l'œil et le sujet : un doute ici ferait un trou dans l'image.
 */
export const FS_FOND = /* glsl */ `#version 300 es
precision highp float; in vec3 vP; in vec2 vUv; flat in int vMat; uniform vec4 uMod, uSujet; uniform vec3 uOeil;
void main(){ if(vMat==7||vMat==9||vMat==10||vMat==15||vMat==16||vMat==18||vP.y>uMod.y||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard;
  if(uSujet.w>0.){ vec3 ax=uSujet.xyz-uOeil, d=vP-uOeil; float L=length(ax); ax/=L; float t=dot(d,ax), q=length(d-ax*t)/(uSujet.w*mix(.35,1.,clamp(t/L,0.,1.)));
    if(length(d)<min(8.,L*.65)||(q<1.&&t<L-uSujet.w*1.1)) discard; } }`

/** le relevé des toits, vu d'aplomb : dessus des volumes, ou niveau du sol */
export const FS_TOITS = /* glsl */ `#version 300 es
precision highp float; in vec3 vP; in vec2 vUv; flat in int vMat; out vec4 o;
void main(){ if(vMat==7||vMat==10) discard; o=vec4(vP.y,1.,vP.y,1.); }`

/** le plus haut à deux cases à la ronde, en long puis en large : là où lui-même ne couvre rien, inutile de regarder neuf cases */
export const FS_ENFLER = /* glsl */ `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uA; uniform ivec2 uDir;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), m=textureSize(uA,0)-1; float h=-9.; for(int i=-2;i<=2;i++) h=max(h,texelFetch(uA,clamp(c+uDir*i,ivec2(0),m),0).r); o=vec4(h); }`

/** de ce relevé, la part de ciel que voit chaque point du sol : l'ombre douce au pied des murs */
export const FS_VOUTE = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA;
void main(){ vec4 c=textureLod(uA,vQ,0.); float y=c.b, s=0.;
  for(int i=0;i<14;i++){ float a=float(i)*.4488+.2, m=0.; vec2 d=vec2(cos(a),sin(a));
    for(int j=1;j<=7;j++){ float r=.12+float(j*j)*.075; float h=textureLod(uA,vQ+d*r/170.,0.).r-y; m=max(m,h/sqrt(h*h+r*r)); }
    s+=1.-m*m; }
  float couvert=smoothstep(.7,1.6,c.r-y); o=vec4(s/14.*mix(1.,.5,couvert),0,0,1); }`

/**
 * La lumière rebondie, tirée du même relevé et refaite quand le soleil a tourné :
 * r, le sol de cette case est au soleil ; v, un mur ensoleillé lui fait face, et
 * de quelle distance. Une rue à l'ombre s'éclaire de ce qui l'entoure.
 */
export const FS_REBOND = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec3 uSoleil;
float haut(vec2 w){ return textureLod(uA,w/170.+.5,0.).r; }
float auSoleil(vec3 p){ float s=1., t=.7; for(int i=0;i<14;i++){ vec3 q=p+uSoleil*t; s=min(s,smoothstep(.5,-.4,haut(q.xz)-q.y)); t*=1.38; } return s; }
void main(){ vec2 w=(vQ-.5)*170., d=-normalize(uSoleil.xz+1e-4); vec4 c=textureLod(uA,vQ,0.); float y=max(c.b,-2.), mur=0.;
  for(int i=0;i<6;i++){ float t=.7+float(i)*.9+float(i*i)*.12; vec2 q=w+d*t; float h=haut(q)-y; if(h>1.2) mur=max(mur,auSoleil(vec3(q.x-d.x*.9,y+min(h*.6,3.),q.y-d.y*.9))*exp(-t*.17)); }
  o=vec4(auSoleil(vec3(w.x,y+.15,w.y))*(1.-smoothstep(.4,1.,c.r-y)),mur,0.,1.); }`

const couches: Record<number, keyof typeof ETENDUE> = {
  [MAT.UNI]: 'LISSE', [MAT.ENDUIT]: 'ENDUIT', [MAT.PIERRE]: 'PIERRE', [MAT.MOELLON]: 'MOELLON', [MAT.TUILE]: 'TUILE', [MAT.BOIS]: 'BOIS', [MAT.CHAUME]: 'CHAUME',
  [MAT.FEUILLE]: 'RAMEAU', [MAT.MARBRE]: 'MARBRE', [MAT.TISSU]: 'TISSU', [MAT.FEU]: 'LISSE', [MAT.BRONZE]: 'LISSE', [MAT.SOL]: 'HERBE', [MAT.ROCHE]: 'ROCHE',
  [MAT.FENETRE]: 'LISSE', [MAT.TEINTE]: 'TISSU', [MAT.HERBE]: 'LISSE', [MAT.PAVE]: 'GALET', [MAT.PETALE]: 'LISSE',
}
const nbMat = Object.keys(couches).length
const f1 = (v: number) => (1 / v).toFixed(5)
/** numéro de matière → couche du tableau et répétitions par unité */
const TABLE = `const vec3 COUCHE[${nbMat}]=vec3[${nbMat}](${Array.from({ length: nbMat }, (_, i) => `vec3(${f1(ETENDUE[couches[i]][0])},${f1(ETENDUE[couches[i]][1])},C_${couches[i]})`).join(',')});`

export const LUMIERE = /* glsl */ `
uniform vec3 uAmbHaut, uAmbBas;
// lobe de Trowbridge-Reitz ; la rugosité ne descend jamais jusqu'au miroir
float reflet(vec3 N, vec3 V, vec3 L, float rug){ vec3 H=normalize(L+V); float nh=max(dot(N,H),0.), a=max(rug*rug,.02), d=nh*nh*(a*a-1.)+1.; return a*a/(3.1416*d*d)*.25/max(.12+max(dot(N,V),0.),.2); }
vec3 ambiante(vec3 N){ return mix(uAmbBas,uAmbHaut,smoothstep(-.7,.9,N.y))+uSoleilCol*vec3(.036,.032,.026)*max(dot(N,normalize(vec3(-uSoleil.x,.15,-uSoleil.z))),0.); }
`

/** ce que le sol et les murs au soleil renvoient à leur voisinage : voir FS_REBOND */
export const REBOND = /* glsl */ `
uniform sampler2D uRebond;
vec3 rebond(vec3 P, vec3 N, float pied){
  vec2 r=textureLod(uRebond,enToits(P.xz+N.xz*1.6),0.).rg, dos=-normalize(uSoleil.xz+1e-4);
  float sol=r.x*max(uSoleil.y,0.)*(.5-.5*N.y)*exp(-max(pied,0.)*.14), mur=r.y*length(uSoleil.xz)*max(.3+.7*dot(N.xz,dos),0.)*exp(-max(pied,0.)*.07);
  return uSoleilCol*(vec3(.46,.37,.25)*sol+vec3(.2,.155,.1)*mur);
}
`

/**
 * Le film d'eau que la pluie laisse sur ce qui est à plat : il reflète le ciel,
 * les murs qui le cachent, et la nuit les braseros. Appelé sous la pluie seulement.
 *
 * Une averse coûtait les trois quarts d'une image en plus : partout six lectures du relevé et la revue de
 * tous les feux. Or vu de haut, l'eau ne renvoie que trois centièmes du ciel : les murs ne s'y lisent que
 * de près et de biais, et un feu ne luit que dans les cases qu'il éclaire.
 */
export const MOUILLURE = /* glsl */ `
vec3 mouillure(vec3 P, vec3 N, vec3 V, float film, float dist){
  if(film<.01) return vec3(0.);
  vec3 Nm=mix(N,vec3(0.,1.,0.),.55); if(dist<45.) Nm.xz+=(vec2(bruit(P.xz*11.+uT*3.1),bruit(P.xz*11.-uT*2.7))-.5)*.05*smoothstep(45.,25.,dist);
  Nm=normalize(Nm); vec3 R=reflect(-V,Nm); R.y=max(R.y,.03); R=normalize(R);
  float F=.025+.62*pow(1.-max(dot(Nm,V),0.),4.), vif=smoothstep(.034,.06,F)*smoothstep(70.,45.,dist); vec3 c=cielBase(R)*1.15;
  if(vif>0.){ float mur=0., t=.5; for(int i=0;i<6;i++){ vec3 q=P+R*t; if(max(abs(q.x),abs(q.z))<TOITS_U*.49) mur=max(mur,smoothstep(-.3,.5,textureLod(uToits,enToits(q.xz),0.).r-q.y)); t*=1.75; }
    c=mix(c,uAmbBas*vec3(.42,.36,.28)*1.3,mur*.9*vif); }
  c*=F; ivec2 ou=ivec2(floor((P.xz-uAire.xy)*uAire.zw)); if(min(ou.x,ou.y)<0||max(ou.x,ou.y)>=${CASES}) return c*film;
  for(uint k=texelFetch(uFoyers,ou,0).r;k!=0u;k>>=5){ vec4 f=uFeux[int(k&31u)-1]; vec3 d=f.xyz-P; float q2=dot(d,d), l=f.w*f.w*uPorteeFeu;
    if(q2<l) c+=vec3(1.,.47,.15)*(.25+.75*uNuit)*pow(max(dot(R,normalize(d)),0.),48.)*2.4/(2.+q2*.09)*smoothstep(l,l*.5,q2); }
  return c*film;
}
`

/**
 * Le pré se décrit une seule fois. Le brin, la touffe et le sol peint au loin lisent
 * les mêmes nappes et s'éclairent de la même main : là où s'arrête l'un, l'autre
 * reprend, et la couture ne se voit pas. Demande BRUIT, uHerbeA, uHerbeB et uSec.
 */
export const PRE = /* glsl */ `
// herbe haute, herbe rase et trèfle, foin sec, fleurs : ce que porte ce coin de pré
vec4 nappes(vec2 W, float n2){
  float ha=smoothstep(.44,.68,bruit(W*.085+vec2(71.,13.))*.68+n2*.36), ra=smoothstep(.56,.76,bruit(W*.17+vec2(5.,47.)))*(1.-ha);
  return vec4(ha,ra,smoothstep(.5,.8,bruit(W*.21+vec2(31.,88.))),smoothstep(.5,.74,bruit(W*.115+vec2(21.,3.))+(n2-.47)*.3)); }
vec3 verdure(float n1, float n2, float n3, vec4 q){
  vec3 g=mix(uHerbeA,uHerbeB,smoothstep(.26,.66,n1*.6+n2*.4))*mix(vec3(.82,.9,.8),vec3(1.22,1.07,.82),smoothstep(.25,.7,n3));
  g*=mix(vec3(1.),vec3(.78,.98,.86),q.x*.55); g=mix(g,g*vec3(.74,.94,1.05),q.y*.6);
  return mix(g,vec3(dot(g,vec3(.5,.6,.1)))*vec3(1.42,1.06,.42),clamp(q.z*uSec*.62+uSec*.08,0.,.7)); }
// la corolle du lieu : une nappe, une espèce ; h mêle quelques voisines. Au printemps blanc, or, mauve et ponceau ; l'été s'éteint, l'automne a ses colchiques
vec3 corolles(vec2 W, float h){ float k=bruit(W*.075+vec2(5.,60.))*1.5-.25+(h-.5)*.34;
  if(uSec<.4) return k<.3?vec3(.84,.82,.76):k<.52?vec3(.86,.58,.04):k<.72?vec3(.5,.33,.74):vec3(.74,.045,.03);
  if(uSec>.9) return k<.42?vec3(.82,.6,.12):k<.68?vec3(.52,.37,.68):vec3(.8,.74,.58);
  return k<.56?vec3(.6,.34,.66):vec3(.82,.52,.07); }
float floraison(){ return uSec<.4?1.:uSec>.9?.6:uSec>.6?.5:0.; }
`
/** la teinte du pré, peinte une fois pour toute la prairie : une lecture au lieu de seize. Hors de la carte, on la calcule. Demande BRUIT et PRE. */
const TEINTE_DU_PRE = /* glsl */ `
uniform sampler2D uPrairie;
vec3 pre(vec2 W){ if(max(abs(W.x),abs(W.y))<84.){ vec3 c=textureLod(uPrairie,W/170.+.5,0.).rgb; return c*c; }
  float n2=fbm(W*.55+9.); return verdure(fbm(W*.07),n2,fbm(W*2.1+3.),nappes(W,n2)); }
`
export const FS_PRAIRIE = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform vec3 uHerbeA, uHerbeB; uniform float uSec;
${BRUIT}
${PRE}
void main(){ vec2 W=(vQ-.5)*170.; float n2=fbm(W*.55+9.); o=vec4(sqrt(max(verdure(fbm(W*.07),n2,fbm(W*2.1+3.),nappes(W,n2)),0.)),1.); }`

/** un brin : il prend le soleil debout, le laisse passer en jaune quand on regarde vers lui, et son pied reste dans l'ombre des autres. Demande CIEL et LUMIERE. */
export const BRIN = /* glsl */ `
vec3 brin(vec3 A, vec3 N, vec3 V, float s, float h, float pied, float petale){
  vec3 L=uSoleil; float dos=max(dot(-V,L),0.), ras=1.-clamp(L.y*1.15,0.,1.); dos=dos*dos*(.35+.65*dos);
  // une paille sèche est claire mais ne laisse guère passer le jour : sans ce frein, un blé mûr à contre-jour vire au blanc
  vec3 T=mix(A*vec3(1.5,1.28,.4)/(1.+2.4*dot(A,vec3(.3,.6,.1))),A*vec3(1.2,1.12,1.1),petale);
  return uSoleilCol*s*(A*(max(dot(N,L),0.)+.3*ras*h)*mix(.3,1.,pied)+T*(.1+1.05*dos)*h*pied)+A*ambiante(N)*pied; }
`

/**
 * Ce qu'un point de l'écran prend d'un point calculé : quand l'image s'accumule, la matière se lit et les joints se
 * tracent à la finesse de l'écran, non à celle d'une image ; c'est le cumul qui les adoucit.
 */
const FIN = /* glsl */ `uniform float uFin;
vec2 enX(vec2 v){ return dFdx(v)*uFin; } vec3 enX(vec3 v){ return dFdx(v)*uFin; }
vec2 enY(vec2 v){ return dFdy(v)*uFin; } vec3 enY(vec3 v){ return dFdy(v)*uFin; }`

/**
 * Deux programmes d’un même texte. SOLIDE ne peint que ce qui n'a ni trou ni fondu et n'a pas un seul
 * « discard » : dès qu'il s'en trouve un, même jamais atteint, les puces de téléphone renoncent à
 * écarter d'avance ce qui est caché, et peignent la rue autant de fois qu'elle a de murs.
 */
/** les galons, tels qu'on les compte au métier : une case, un fil clair. Le rang du haut d'abord ; le motif reprend toutes les six cases */
const tisser = (d: string): string => String([...d.split(' ').reverse().join('')].reduce((n, c, i) => n + (c === '#' ? 2 ** i : 0), 0))
const GALON = {
  grecque: tisser('#####. #...#. #.#.#. #.###. #....#'),
  dents: tisser('..#... .###.. .###.. #####. #####.'),
}
/**
 * Un même texte, plusieurs programmes : une carte graphique réserve à chaque pixel de quoi tenir le plus long
 * chemin, même s'il n'en prend jamais que le plus court. SOLIDE : ce qui ne troue pas. ARBRE : du bois et des feuilles,
 * ni pierre, ni étoffe, ni tuile. LOIN : passé trente mètres, ce qui tient dans un pixel — le grain, la profondeur des
 * joints, l'arête émoussée, la lèvre d'un enduit — ne se calcule plus.
 */
const fsScene = (...options: ('SOLIDE' | 'ARBRE' | 'LOIN' | 'PAVE')[]) => /* glsl */ `#version 300 es
${options.map((o) => `#define ${o}\n`).join('')}${options.some((o) => o !== 'SOLIDE') ? '#define SIMPLE\n' : ''}precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
in vec3 vP; in vec3 vN; in vec4 vC; in vec2 vUv; in vec3 vTeinte; flat in int vMat; flat in int vFil; flat in int vBeni; in float vPh; flat in float vFondu; in vec2 vRive; flat in int vLot;
out vec4 o;
uniform vec3 uOeil; uniform vec2 uBeni; // l'égide et l'ardeur, tant qu'elles durent
uniform vec4 uMod; uniform float uPlage;
uniform vec2 uFuse; // le tour de l'image quand elle s'accumule, zéro sinon ; ce que l'on écrit dans la transparence (voir accumuler.ts)
${FIN}
uniform float uNeige, uMouille, uBrume, uSurvol, uGraine;
uniform vec4 uSujet; // ce que l'on suit des yeux, et le rayon à dégager devant lui ; négatif : la distance où un passant s'efface
uniform sampler2DArray uMatA, uMatN;
${GLSL_COUCHES}
${TABLE}
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${TOITS}
${FEUX}
${LUMIERE}
${REBOND}
${MOUILLURE}
${COUVRE}
${HERBIER}
// une trame qui change à chaque image quand l'image s'accumule : ce qui s'efface devient un voile
float trame(){ return fract(52.98*fract(dot(gl_FragCoord.xy+uFuse.x*5.588,vec2(.0671,.00584)))); }
// fbm, ou s tant qu'elle ne le dépasse pas : pour qui ne commence qu'à ce seuil, une lecture ou deux suffisent le plus souvent
float fbmDes(vec2 p, float s){ float v=.5*bruit(p); if(v+.4375<=s) return s; v+=.25*bruit(p*2.03+vec2(17.1,9.7)); if(v+.1875<=s) return s; v+=.125*bruit(p*4.12+vec2(51.8,29.4)); return v+.0625<=s?s:v+.0625*bruit(p*8.37+vec2(122.3,69.4)); }
// trois octaves suffisent aux taches et aux souillures : la matière cuite apporte le fin
float fb2(vec2 p){ return .6*bruit(p)+.28*bruit(p*2.13+vec2(17.1,9.7))+.12*bruit(p*4.7+vec2(51.8,29.4)); }
#ifndef SOLIDE
// un galon, case par case : 1 où passe le fil clair ; le motif tient dans les bits d'un entier, entre deux filets
float maille(int m, vec2 c){ int a=int(mod(c.x,6.)), b=int(c.y); return b==-2||b==6?1.:b<0||b>4?0.:float((m>>(b*6+a))&1); }
#endif
void main(){
#ifndef SOLIDE
  if(vP.y>uMod.y||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard;
  float efface=vFondu; // le feuillage ne disparaît pas en pointillé : ses feuilles s'amincissent
#endif
  vec3 V=uOeil-vP; float dist=length(V); V/=dist;
#ifndef SOLIDE
  if(uSujet.w>0.){ // ce qui se dresse entre l'œil et le sujet s'efface en fondu
    vec3 ax=uSujet.xyz-uOeil; float L=length(ax); ax/=L; float t=dot(-V,ax)*dist, q=length(-V*dist-ax*t)/(uSujet.w*mix(.35,1.,clamp(t/L,0.,1.)));
    float v=max(smoothstep(.6,1.,q),smoothstep(L-uSujet.w*2.,L-uSujet.w*1.1,t)); v=smoothstep(.35,.65,v); if(vN.y>.8&&vP.y<uSujet.y-.5) v=1.; if(vMat==7||vFil==3||vFil==4) v*=smoothstep(min(3.,L*.25),min(8.,L*.65),dist);
    v=v*1.1-.1; // sous un dixième, plus rien : il resterait des points noirs semés dans le vide
    if(vMat==7){ efface=max(efface,1.-v); if(v<=.02) discard; }
    else if(v<.99&&v<=trame()) discard;
  }
  // un passant qui frôle l'œil boucherait l'image : il s'efface lui aussi
  if(uSujet.w<0.&&smoothstep(.6,1.,dist/-uSujet.w)*1.1-.1<=trame()&&dist<-uSujet.w) discard;
#endif
  // une face vue de dos se retourne ; une face enroulée à l'envers mais tournée vers l'œil garde sa normale (les yeux des gens en luisaient)
  vec3 Ng=normalize(vN); float sens=gl_FrontFacing||dot(Ng,V)>0.?1.:-1.; vec3 N=vMat==7||vMat==18?Ng:Ng*sens;
  vec3 dPx=enX(vP), dPy=enY(vP);
  // ── les rives : à quelle distance finit la face, combien elle mesure, de quel côté est le vide (voir RIVE dans maillage.ts)
  vec3 r1=cross(dPy,N), r2=cross(N,dPx); vec4 dr=vec4(enX(vRive),enY(vRive)); float det=max(abs(dot(dPx,r1)),1e-12); vec3 Rx=(r1*dr.x+r2*dr.z)/det, Ry=(r1*dr.y+r2*dr.w)/det;
  vec2 ech=1./max(vec2(length(Rx),length(Ry)),1e-5), pu=vec2(length(dr.xz),length(dr.yw))*ech, bord=min(clamp(min(vRive,1.-vRive),0.,1.)*ech,vec2(9.));
  // ── une seule paire de lectures pour toutes les matières, hors de toute branche
  // vFil, posé par moteur.ts sur le bois rond : 1 et 2, fil selon u ou v ; 3 et 4, de même sous l'écorce ; sur la pierre, 5 dit un seul bloc et 6 de petites pierres ; sur l'enduit, 7 dit torchis (voir calibrer) ; 8, de la chair, et sur la même matière 1 et 2 disent du poil (voir FIL dans personnages.ts)
  vec3 K=vFil==5?COUCHE[17]:vFil==6?vec3(COUCHE[3].xy*1.8,C_MOELLON):vFil==7?vec3(${f1(ETENDUE.TORCHIS[0])},${f1(ETENDUE.TORCHIS[1])},C_TORCHIS):vFil==0||vFil==8?COUCHE[vMat]:vFil<3?vec3(${f1(ETENDUE.FIL[0])},${f1(ETENDUE.FIL[1])},C_FIL):vec3(${f1(ETENDUE.ECORCE[0])},${f1(ETENDUE.ECORCE[1])},C_ECORCE);
  vec2 uv=(vFil==2||vFil==4?vUv.yx:vUv)*K.xy, gx=enX(uv), gy=enY(uv);
#ifndef SOLIDE
  vec2 tige=rang(vUv);
  if(vMat==7){ // au-delà du cinquième niveau, les cases de l'herbier se mêleraient : on s'arrête avant
    uv=herbier(vUv,tige); gx*=.25; gy*=.25; float e=.03125*inversesqrt(max(max(dot(gx,gx),dot(gy,gy)),1e-12)); if(e<1.){ gx*=e; gy*=e; } }
#endif
#ifndef ARBRE
  if(vMat==17){ uv=vP.xz*K.xy; gx=dPx.xz*K.xy; gy=dPy.xz*K.xy; }
  if(vMat==13){ // la roche se projette selon la face qu'elle présente
    vec3 n=abs(Ng); vec2 q=n.y>max(n.x,n.z)*1.15?vP.xz:n.x>n.z?vP.zy:vP.xy; vec2 qx=n.y>max(n.x,n.z)*1.15?dPx.xz:n.x>n.z?dPx.zy:dPx.xy, qy=n.y>max(n.x,n.z)*1.15?dPy.xz:n.x>n.z?dPy.zy:dPy.xy;
    if(n.y>max(n.x,n.z)*1.15) K=COUCHE[1]; // vu d'aplomb, un banc n'a plus de strates : rien que son grain
    uv=q*K.xy+vC.rg; gx=qx*K.xy; gy=qy*K.xy;
  }
#endif
  // le repère de la matière, que dessinent ses coordonnées ; l'œil et le soleil y descendent
  vec3 T=(r1*gx.x+r2*gy.x)/K.x, B=(r1*gx.y+r2*gy.y)/K.y; { float l=max(dot(T,T),dot(B,B)); l=l>1e-14?inversesqrt(l):0.; T*=l; B*=l; }
  vec3 Lt=vec3(dot(uSoleil,T),dot(uSoleil,B),dot(uSoleil,N));
  float lod=max(log2(max(min(length(gx),length(gy)),1e-6)*float(textureSize(uMatA,0).x))+.6,0.), pres=1.-smoothstep(7.,17.,dist);
#ifndef SIMPLE
  // la pierre a de l'épaisseur : le regard descend dans ses joints
  if(uQualite>1&&dist<12.&&(vMat==2&&K.z==C_PIERRE||vMat==3)){
    float H=vMat==2?.058:.1; vec2 pas=-vec2(dot(V,T),dot(V,B))/max(dot(V,N),.22)*K.xy*H*(1.-smoothstep(7.,12.,dist)); float t=0., av=0., h=0.;
    for(int i=0;i<6;i++){ t+=1./6.; h=(textureLod(uMatA,vec3(uv+pas*t,K.z),lod).a-.1)/7./H-(1.-t); if(h>0.) break; av=h; }
    uv+=pas*(t-clamp(h/max(h-av,1e-4),0.,1.)/6.); }
#endif
  vec4 ta=textureGrad(uMatA,vec3(uv,K.z),gx,gy), tn=textureGrad(uMatN,vec3(uv,K.z),gx,gy);
  float bordF=max(fwidth(ta.a)*uFin,.001);
  // au bord d'une pierre plus petite qu'un point d'écran, la teinte s'extrapole sous zéro : sa puissance n'existe pas, et le point sort noir
  vec3 A=pow(max(vC.rgb,0.),vec3(2.2)); float crete=smoothstep(.18,.86,vC.r);
  if(vMat==15&&vC.a<.783){ // la guède et la garance n'ont pas l'éclat d'une encre : plus la teinte crie, plus elle rabat ; le soleil a passé les crêtes, le creux du pli garde la couleur du bain
    bool sien=vC.a>.39, pli=vC.a>.002&&!sien; if(!sien) A=pow(vTeinte,vec3(2.2));
    if(pli) crete=mix(crete,.7,.6*smoothstep(.075,.14,max(length(gx),length(gy)))); // le modèle de loin tend un creux sur toute une jupe
    float vif=min(max(A.r,max(A.g,A.b))-min(A.r,min(A.g,A.b)),.1)*(sien?smoothstep(.41,.5,vC.a):1.); A=mix(A,dot(A,vec3(.3,.59,.11))*vec3(1.16,.98,.6),vif*(pli?.5+.7*crete:1.)); if(!sien) A*=pli?mix(.32,1.15,crete):.66+.44*vC.r; }
  vec3 tex=ta.rgb*2.; vec2 pente=tn.xy*2.-1.; float rug=tn.z, creux=tn.w, haut=ta.a; if(vMat==2&&K.z==C_GALET){ tex=mix(textureLod(uMatA,vec3(uv,K.z),12.).rgb*2.,tex,.4); pente*=.55; }
  float spec=.03, emis=0., trans=0., ao=1., alpha=1., metal=0., mince=0.;
  vec2 W=vP.xz;
  // ce qui surplombe ce point : un avant-toit, la crête du mur, ou rien
  vec4 toit=textureLod(uToits,enToits(W+Ng.xz*.16),0.);
  float vou=textureLod(uVoute,enToits(W+Ng.xz*.3),0.).r;
  bool dedans=max(abs(W.x),abs(W.y))<TOITS_U*.49;
  float pied=dedans?max(vP.y-toit.b,0.):9.;           // hauteur au-dessus du sol
  float abri=dedans?toit.r-vP.y:-1.;                  // positif : quelque chose nous couvre
#if defined(SIMPLE) && !defined(PAVE)
  vec2 couv=dedans?couvert(toit.r-vP.y):vec2(0.);
#else
  vec2 couv=!dedans?vec2(0.):toit.g-vP.y<=.15?vec2(0.):max(dot(dPx,dPx),dot(dPy,dPy))>.0064?couvert(toit.r-vP.y):couvre(W+Ng.xz*.16,vP.y); // l'ombre qu'il fait, et la pluie qu'il arrête
#endif
  float mur=1.-smoothstep(.25,.6,abs(Ng.y));

  float lo=vLot==0||vLot==15?0.:fract(float(vLot)*.382)-.5; // pas deux blocs du même banc, pas deux planches du même arbre
  float rb=vMat==2||vMat==3?.03:vMat==1?.026:vMat==8?.015:vMat==5?.012:vMat==0?.008:0., arete=0.; vec2 coin=vec2(0);
#ifndef SIMPLE
  if(rb>0.&&vLot<15){ // l'arête est émoussée : la normale y tourne vers la face voisine ; de loin elle s'éteint avant de grésiller
    vec2 rm=min(vec2(rb),ech*.3), rr=max(rm,pu*1.4); coin=max(1.-max(bord+(haut-.45)*rm*1.4,0.)/rr,0.); float fin=uQualite<2?16.:uQualite<3?25.:29.; coin*=coin*(rm/rr)*(1.-smoothstep(fin-8.,fin,dist)); arete=max(coin.x,coin.y); }
#endif
#ifndef SIMPLE
  if(pres>0.&&(vMat==1||vMat==2||vMat==3||vMat==8)&&uQualite>0){ // à bout de bras, le grain de la pierre
    float w=1.-smoothstep(2.5,8.,dist); if(w>0.){ vec2 q=uv/K.xy*.93+.37; float lg=max(lod+log2(.93/K.x),0.); vec4 g=textureLod(uMatA,vec3(q,C_GALET),lg), h=textureLod(uMatN,vec3(q,C_GALET),lg); tex*=mix(vec3(1.),vec3(dot(g.rgb,vec3(.8))),w*.6); pente+=(h.xy*2.-1.)*w*.7; } }
#endif

#ifndef ARBRE
  if(vMat==1||vMat==2||vMat==3||vMat==8){
    float n1=fb2(vUv*.45+uGraine*7.), n2=fb2(vUv*2.3+uGraine*3.), us=vMat==8?.45:1.;
    A*=1.+lo*.16+.05*sin(dot(Ng,vec3(5.,2.,9.))+uGraine*3.); A*=mix(vec3(1.),vec3(1.03,.99,.93),lo+.5);
    if(vMat==1&&vFil!=7&&uQualite>0){ // sous le torchis il n'y a ni brique ni moellon, seulement des claies
      // l'enduit s'est décollé par plaques, aux angles et au pied d'abord : la brique crue paraît, ou le moellon du soubassement
      float f0=n1*.62+n2*.46, f=f0+(smoothstep(.8,0.,pied)*.11+smoothstep(.42,0.,bord.x)*step(.8,ech.x)*.16-mix(.2,0.,vC.a))*mur-(1.-mur)*.2+(haut-.4)*.09;
      if(f>.56){ f+=(bruit(vUv*7.)-.5)*.045+(bruit(vUv*23.)-.5)*.035; float fl=.004+length(dPx)*.12, trou=smoothstep(.66-fl,.66+fl,f); vec3 K2=pied>.86&&dot(W,W)<840.?COUCHE[2]*vec3(2.6,3.55,1.):COUCHE[3]; vec2 q=vUv*K2.xy, qx=gx*K2.xy/K.xy, qy=gy*K2.xy/K.xy; vec4 a2=textureGrad(uMatA,vec3(q,K2.z),qx,qy), b2=textureGrad(uMatN,vec3(q,K2.z),qx,qy);
        tex=mix(tex,a2.rgb*2.,trou); A=mix(A,K2.z==C_PIERRE?vec3(.4,.27,.165):vec3(.44,.355,.25),trou); pente=mix(pente,(b2.xy*2.-1.)*.8,trou); creux=mix(creux,b2.w*.9,trou); coin*=1.-trou; arete*=1.-trou;
#ifndef LOIN
        // la croûte a son épaisseur : une lèvre au soleil, l'autre dans son ombre
        if(f<.7&&dist<30.){ vec2 d=normalize(Lt.xy+1e-4)*.022; float g=(fb2((vUv+d)*.45+uGraine*7.)*.62+fb2((vUv+d)*2.3+uGraine*3.)*.46-f0)*38.; float lev=smoothstep(.635,.658,f)*(1.-smoothstep(.662,.685,f));
        creux*=1.-lev*trou*clamp(.35-g,0.,.7); A*=1.+lev*(1.-trou)*(.12+clamp(g,-.5,.6)*.5); }
#endif
      }
    }
    // le soleil et la pluie n'ont pas la main égale
    A*=mix(vec3(.8,.765,.71),vec3(1.09,1.05,.99),smoothstep(.24,.74,n1)); A*=.93+.14*n2;
    // coulures sous l'avant-toit, sous la crête, sous un appui
    float dessus=max(abri,dedans?textureLod(uToits,enToits(W-Ng.xz*.07),0.).r-vP.y:-1.); if(vLot==15||dessus>.04&&dessus<2.8){ float file=bruit(vec2(vUv.x*5.5+uGraine*9.,vUv.y*.22))*.6+bruit(vec2(vUv.x*19.,vUv.y*.5))*.4;
    float coule=smoothstep(.4,.8,file)*smoothstep(2.8,.1,dessus)*step(.04,dessus); if(vLot==15) coule=max(coule,smoothstep(.22,.62,file)*smoothstep(1.2,.0,(1.-vRive.y)*ech.y)*smoothstep(0.,.1,bord.x)); A*=1.-vec3(.4,.45,.52)*coule*mur*us*.85; }
    // l'humidité remonte, et laisse son liseré de sel ; la boue du pied, éclaboussée par les pluies
    float hu=pied+(n2-.5)*.7-n1*.35, boue=smoothstep(.6,-.05,hu)*mur; A*=1.-smoothstep(.42,.3,hu)*mur*us*vec3(.15,.17,.19); A*=1.+smoothstep(.12,.0,abs(hu-.42))*mur*us*.09; A=mix(A,A*vec3(.6,.49,.36),boue*.65*us);
    // la mousse aime le nord et les pieds de mur, et part des joints
    float nord=smoothstep(-.1,.75,-Ng.z+Ng.y*.35)*us; if(nord>0.) A=mix(A,vec3(.105,.125,.045)*(.6+.8*haut),smoothstep(.55,.78,fb2(vUv*1.4+31.)+smoothstep(1.6,0.,pied)*.2+max(-Ng.z,0.)*.12-haut*.16)*nord*.6);
    if(vMat!=1){ // le lichen, en pastilles ; l'arête, que tout le monde frôle, est plus claire
      if(n2>.44&&dist<45.){ float li=smoothstep(.68,.76,bruit(vUv*13.+4.)*.62+n2*.5)*us; A=mix(A,mix(vec3(.5,.47,.36),vec3(.46,.33,.12),step(.62,bruit(vUv*2.1+50.))),li*.4); } A*=1.+arete*.38; } else A*=1.+arete*.14;
    if(vMat==8){ spec=.045; rug*=mix(.75,1.,boue); A*=mix(vec3(1.),vec3(1.06,.94,.77),smoothstep(.45,.75,n1)*.6); }
  } else if(vMat==4||vMat==6){
    float n1=fb2(vUv*.55+uGraine*5.), n2=fb2(vUv*1.7+9.); A*=mix(vec3(.7,.71,.74),vec3(1.14,1.05,.94),smoothstep(.26,.72,n1));
    A=mix(A,vMat==4?vec3(.115,.125,.055)*(.7+.7*haut):vec3(.12,.125,.06),smoothstep(.5,.74,n2+max(-Ng.z,0.)*.2-(haut-.5)*.16)*mix(.3,.62,step(.2,-Ng.z)));
    if(vMat==4) A=mix(A,vec3(.47,.43,.33),smoothstep(.7,.78,bruit(vUv*15.)*.62+n2*.5)*.4);
  } else
#endif
  if(vMat==5){
    float n1=fb2(vP.xz*.7+vP.y); A*=(.88+.3*n1)*(1.+lo*.34); A=mix(A,vec3(dot(A,vec3(.35,.45,.2)))*vec3(1.08,1.03,.97),(.22+.3*max(Ng.y,0.))*smoothstep(.3,.7,n1)+.1*lo); // le bois grise dehors
    A*=mix(.62,1.,smoothstep(.0,.35,pied)); A*=1.-.4*smoothstep(.1,.0,bord.x+(haut-.5)*.05)*step(ech.y,ech.x)*(1.-arete); A*=1.+arete*.42; // l'about boit l'eau et noircit ; l'arête s'use
#ifndef SOLIDE
  } else if(vMat==7){
    // de près, chaque feuille a son bord ; quand elles passent sous le pixel, seuiller leur moyenne en ferait
    // des plaques pleines : on montre alors la part de ciel qu'elles laissent, que les quatre échantillons savent rendre
    float menu=smoothstep(.6,2.8,log2(max(length(gx),length(gy))*float(textureSize(uMatA,0).x)+1e-6));
    alpha=mix(clamp((ta.a-.5-efface*.3)/bordF+.5,0.,1.),clamp((ta.a-.14)*2.5,0.,1.),menu);
    // un rameau vu par la tranche n'est qu'une lame : il s'efface, comme celui qui cède la place à l'autre modèle
    alpha*=smoothstep(.04,.3,abs(dot(normalize(cross(dPx,dPy)),V)))*(1.-efface); if(alpha<.12) discard;
    mince=1.-tige.y/7.; pente*=.75; spec=.04; if(dot(N,V)<-.2) N=normalize(N+V*.5);
    A*=.84+.32*bruit(W*.6+vP.y); A*=mix(vec3(1.),vec3(1.12,1.04,.8),bruit(W*2.3)*.6);
#endif
#ifndef ARBRE
  } else if(vMat==17){
    // le dessus poli par les pas, la poussière dans les creux, la mousse où l'on ne marche guère
    // vUv.x : une dalle de place, plutôt qu'un pavé, et son hasard ; vC.a : ce que les pas ont poli
    A*=vTeinte; float n1=fbm(W*1.7+3.), poli=clamp(vC.a,0.,1.), large=step(.05,vUv.x); A*=mix(vec3(.8,.79,.77),vec3(1.1,1.06,1.),smoothstep(.25,.7,n1));
    float bas=smoothstep(.95,.55,Ng.y)*(vUv.x<-.5?.3:1.); A=mix(A,vec3(.16,.105,.055)*(.7+.6*n1),bas*.55); // un caillou roulé n'a pas de flanc à salir
    float dm=bas*.12-poli*.16, mou=smoothstep(.6,.78,fbmDes(W*.8+17.,.6-dm)+dm); A=mix(A,vec3(.1,.13,.04),mou*.42);
    // la veine du calcaire, et la poussière blonde que le vent laisse sur les dalles
    if(large>0.){ float an=vUv.x*37., vei=fbm(vec2(dot(W,vec2(cos(an),sin(an)))*1.3,dot(W,vec2(-sin(an),cos(an)))*7.)+vUv.x*91.);
    A*=1.+.22*(vei-.5); A=mix(A,A*vec3(1.08,.98,.84),smoothstep(.5,.75,fbmDes(W*.9+51.,.5))*.6); }
    spec=.05+.03*poli; rug*=mix(.86-.2*poli,1.,bas); creux*=1.-.45*bas; // entre deux pierres, le ciel ne se voit qu'à moitié
#ifndef SOLIDE
  } else if(vMat==15&&vC.a>.002){
    // ce qui se tisse, se peint au pinceau ou porte un poil. L'alpha dit quoi : voir TRAME dans personnages.ts
    float code=vC.a*255., px=max(length(gx),length(gy)), h=fract(dot(vTeinte,vec3(17.13,31.71,53.17)));
    if(code<199.5){ // l'étoffe : des plis fins entre les grands, un fil irrégulier, un galon tissé, de la poussière en bas
      bool sien=code>99.; float d=sien?(code-100.)*.00303:vC.g*.5, serre=sien?0.:vC.b;
      vec2 q=vec2(vUv.x*1.55+bruit(vUv*.31)*1.6,vUv.y*.3); float f0=bruit(q), f1=.5, k=smoothstep(.16,.03,px), fil=smoothstep(.035,.008,px);
      // de loin rien de cela ne se lit : on ne le calcule pas. Et le modèle léger prend à un flanc de pli la normale de tout un pan, qui tournait le dos au soleil : on la rend à sa facette
      float pan=.8*smoothstep(.07,.13,px); if(pan>0.){ vec3 G=normalize(cross(dPx,dPy)); N=normalize(mix(N,dot(G,V)<0.?-G:G,pan)); }
      A*=.86+.24*f0; if(!sien) creux*=mix(.3,1.,crete); // le fond d'un pli ne voit qu'un fil de ciel
      if(k>0.){ f1=bruit(q*vec2(2.7,1.7)+9.); float w=vUv.x*8.+f0*5.; pente.x+=((f0-bruit(q+vec2(.22,0.)))*2.+serre*cos(w)*.34)*k; A*=.94+.12*f1+serre*.12*sin(w)*k; }
      if(fil>0.) A*=mix(1.,textureGrad(uMatA,vec3(vUv*.29,K.z),gx*.29,gy*.29).r*(2.05+.9*(bruit(vec2(vUv.x*2.,vUv.y*31.))-.5)+.7*(bruit(vec2(vUv.x*37.,vUv.y*2.))-.5)),.55*fil);
      if(d<.16&&(sien||code<1.5)){
        // le motif se tisse case par case. Une case garde deux points d'écran à six pas, un à dix ; plus loin, il se fond en une bande unie avant de moirer
        float cote=sien?.0065:.0075, lu=dot(A,vec3(.3,.59,.11)); vec2 t=vec2(fract(vUv.x*2.)*6.,(d-(sien?.0125:.014))/cote), e=vec2((abs(gx.x)+abs(gy.x))*12.,(abs(dPx.y)+abs(dPy.y))/cote);
        float f=max(e.x,e.y), large=clamp((4.5-abs(t.y-2.5))/max(e.y,1.)+.5,0.,1.), m=large*.5;
        if(f<1.7){
          int motif=sien||h>.55?${GALON.grecque}:h>.3?${GALON.dents}:0; vec2 c=floor(t-.5), w=clamp((t-.5-c-.5)/clamp(e,.01,1.)+.5,0.,1.);
          float n=mix(mix(maille(motif,c),maille(motif,c+vec2(1,0)),w.x),mix(maille(motif,c+vec2(0,1)),maille(motif,c+1.),w.x),w.y);
          if(motif==0){ float l=length(t-2.5); n+=clamp((.5-abs(l-2.))/max(f,.01)+.5,0.,1.)+clamp((.65-l)/max(f,.01)+.5,0.,1.); } // les ocelles, eux, sont brodés : de vrais cercles
          m=mix(m,min(n,1.),smoothstep(1.7,1.,f)); }
        vec3 bord=sien?vec3(.17,.045,.012):lu>.16?(h>.5?vec3(.2,.028,.018):vec3(.022,.05,.12)):(h>.5?vec3(.47,.3,.1):vec3(.47,.4,.27));
        if(!sien) A*=1.-.3*large; A=mix(A,bord*(.65+.6*f0)*mix(.5,1.,crete),m*(sien?.72:.7+.25*f1)); }
      // l'ourlet : ombré par sa couture, puis gris de la route ; et ce qui passe près du sol en ramasse la poussière
      A*=1.-.45*smoothstep(.007,.0,d); A=mix(A,vec3(.2,.15,.095)*(.6+.5*f0),max(smoothstep(.13,.0,d+(f1-.5)*.16)*.28,smoothstep(.3,.0,pied+(f1-.5)*.12)*(sien?.2:.4)));
      float nv=1.-abs(dot(Ng,V)); A*=1.+.45*nv*nv*nv; trans=sien?.32:.13; spec=.02; // la laine a un duvet, qui prend le jour au contour
    } else if(code<215.){ // le vase : vernis noir et argile rouge, une frise qui court sur la panse
      float x=fract(vUv.x), v=vUv.y, id=mod(floor(vUv.x),2.), n=0., e=max(px*.6,.004); vec2 p=vec2(x-.5,(v-.34)/.3);
      n=max(n,step(v,.07)); n=max(n,smoothstep(-e,e,(1.-abs(fract(x*3.)*2.-1.))*.13-(v-.09))*step(.09,v)*step(v,.24)); n=max(n,step(abs(v-.27),.011)); n=max(n,step(abs(v-.307),.006)); n=max(n,step(abs(v-.67),.008));
      n=max(n,smoothstep(.16,.16+e,abs(fract(x*7.)-.5))*step(.7,v)*step(v,.79)); n=max(n,step(.8,v));
      if(p.y>0.&&p.y<1.){ float s=9.;
        #define TRAIT(a,b,r) { vec2 u=p-a, w=b-a; s=min(s,length(u-w*clamp(dot(u,w)/dot(w,w),0.,1.))-r); }
        if(id<.5){ s=min(s,length(p-vec2(.03,.83))-.075); s=min(s,length((p-vec2(.01,.91))*vec2(.75,1.))-.06); TRAIT(vec2(0.,.4),vec2(-.17,.03),.05) TRAIT(vec2(.03,.4),vec2(.19,.04),.05) TRAIT(vec2(-.4,.6),vec2(.44,.74),.014) s=min(s,length(p-vec2(.02,.54))-.2); s=max(s,-abs(length(p-vec2(.02,.54))-.135)+.012); }
        else { s=min(s,length(p-vec2(0.,.84))-.07); TRAIT(vec2(0.,.68),vec2(.02,.4),.075) TRAIT(vec2(.02,.42),vec2(-.03,.05),.11) TRAIT(vec2(.03,.66),vec2(.27,.8),.03) TRAIT(vec2(-.03,.64),vec2(-.24,.5),.03) s=min(s,abs(length(p-vec2(.31,.86))-.06)-.014); }
        n=max(n,smoothstep(e*2.,-e*2.,s)); }
      if(code>201.5&&code<203.) n=v>.12&&v<.8?1.-n:n;
      vec3 terre=code>203.?vec3(.5,.36,.2):vec3(.5,.185,.065); A=mix(terre*(.8+.35*fbm(vUv*vec2(3.,8.))),code>203.?vec3(.16,.06,.025):vec3(.014,.011,.012),n)*mix(.75,1.,vC.r); tex=vec3(1); pente=vec2(0); creux=1.; spec=mix(.03,.05,n); rug=mix(.6,.34,n);
    } else if(code<219.5){ // le cuir : ciré, pâli où il frotte, gercé de près ; le lin encollé d'un corselet : des couches piquées ensemble, chaque carreau rebondit
      float n=bruit(vUv*1.3+h*9.), k=smoothstep(.16,.03,px);
      if(code<217.5){ float g=bruit(vUv*vec2(17.,21.)); tex=vec3(1); creux=1.; pente=vec2(n-.5,g-.5)*.4*k; A*=(.62+.55*n)*(1.+.35*(g-.5)*k); spec=.05; rug=.66-.3*n; }
      else { vec2 c=fract(vUv*vec2(2.2,1.9))-.5, a=abs(c); pente=pente*.6+c*a*1.1*k; A*=(.8+.3*n)*(1.-.2*k*smoothstep(.42,.5,max(a.x,a.y))); spec=.03; }
      A=mix(A,vec3(.25,.185,.115),smoothstep(.75,.2,pied)*.2);
    } else { // le poil : couché le long du corps, plus clair à contre-jour, hirsute au contour. La plume va par rangs ; la laine frise
      A*=vTeinte; float l=clamp((code-220.)/20.,0.,1.), k=smoothstep(.02,.003,px), s1, s2; tex=vec3(1); creux=1.; rug=.8; spec=.025; trans=.12; pente=vec2(0);
      if(code>250.5){ vec2 q=vUv*31.; vec2 w=q+vec2(bruit(q*.4),bruit(q*.4+7.))*1.7; s1=bruit(w); s2=bruit(w*2.1+3.); pente=vec2(s1-bruit(w+vec2(.3,0.)),s1-bruit(w+vec2(0.,.3)))*1.5*k; A*=.66+.5*s1+.14*s2; creux=.55+.5*s1; l=.9; }
      else if(code>244.5){ vec2 q=vec2(vUv.x*24.,vUv.y*19.); float r=floor(q.y); q.x+=mod(r,2.)*.5; float b=fract(q.y)-.55*pow(abs(fract(q.x)-.5)*2.,2.); s1=.5+.5*bruit(vec2(floor(q.x)*3.7,r*5.3)); s2=bruit(vUv*vec2(160.,30.)); A*=mix(1.,(.72+.4*s1)*(.8+.3*smoothstep(-.4,.35,b))*(.9+.2*s2),k); pente.y=-.22*k*smoothstep(.2,-.2,b); l=.1; }
      else { vec2 w=vec2(vUv.x+(bruit(vUv*vec2(9.,6.))-.5)*.06*(.5+l),vUv.y+.04*bruit(vUv*vec2(60.,2.))), f=mix(vec2(150.,38.),vec2(105.,17.),l); s1=bruit(w*f); s2=bruit(w*f*2.3+5.); pente.x=(s1-bruit(w*f+vec2(.35,0.)))*(.55+.7*l)*k; A*=mix(1.,mix(.8,.68,l)+mix(.26,.42,l)*s1+.15*s2,k); creux=mix(1.,.74+.36*s1,k); A*=.84+.32*fbm(vUv*vec2(9.,5.)); }
      float nv=abs(dot(N,V)); A*=1.+.45*pow(1.-nv,2.); alpha=mix(1.,smoothstep(.0,.1+.16*l,nv-.17*l*s2),smoothstep(9.,5.,dist)); if(alpha<.1) discard; }
#endif
  } else if(vMat==9){ // une étoffe pend en plis, passe au soleil, et la lumière la traverse
    float pl=bruit(vec2(vUv.x*6.+vP.x*.7,vUv.y*.5+3.)), p2=bruit(vec2(vUv.x*6.+vP.x*.7+.35,vUv.y*.5+3.)); trans=.6; A*=(.8+.3*fb2(vUv*1.1))*(.9+.18*pl); pente.x+=(pl-p2)*.38; creux*=.8+.28*pl;
#ifndef SOLIDE
  } else if(vMat==10){
    // un corps qui monte et se déchire : le bruit file vers le haut, creuse le bord et détache des lambeaux ; ni pointes ni hampes
    float y=vUv.y, g=vP.x*1.3+vP.z*1.7;
    vec2 q=vec2(vUv.x*1.25+g,y*1.5-uT*1.75); float n1=fbm(q), n2=fbm(q*2.7+vec2(n1*2.2,-uT*1.3));
    float x=vUv.x+(n1-.48)*1.5*y+sin(uT*3.1+g+y*5.)*.07*y, w=(.62+.2*smoothstep(0.,.25,y))*pow(max(1.-y,0.),.62);
    float f=1.-abs(x)/max(w,.02); f+=(n2-.5)*mix(.9,2.6,y)-.42*y-(1.-smoothstep(0.,.2,y))*(.25+1.1*n1); f=min(f,smoothstep(1.,.8,abs(vUv.x))*2.);
    alpha=smoothstep(.02,.42,f)*mix(.95,.6,y); if(alpha<.1) discard;
    float ch=clamp(f*1.05+.28*(1.-y)-.38*y,0.,1.); vec3 c=mix(vec3(.7,.075,.008),vec3(1.05,.3,.035)*1.6,smoothstep(.05,.4,ch)); c=mix(c,vec3(1.,.54,.13)*1.9,smoothstep(.5,1.,ch));
    if(uFuse.x>0.){ if(alpha<=trame()) discard; alpha=uFuse.y; }
    o=vec4(serrer(c),alpha); return;
  } else if(vMat==16){ A=pow(vTeinte,vec3(2.2))*mix(.55,1.25,vC.a); tex=vec3(1); pente=vec2(0); creux=mix(.6,1.,vC.a); trans=.35; spec=0.; N=vec3(0,1,0);
#endif
#ifndef SOLIDE
  } else if(vMat==11){ // le bronze que l'on porte : martelé, frotté sur ses reliefs, brun où le chiffon ne va pas
    float n1=fb2(vUv*3.+5.), m0=bruit(vUv*11.+n1*3.); vec2 q=vUv*19.+n1*4.; pente=(vec2(bruit(q),bruit(q+37.))-.5)*.34*pres; metal=1.; rug=.26+.3*n1*n1+.1*m0;
    float terne=smoothstep(.5,.72,n1*.72+m0*.28+max(-Ng.y,0.)*.12); A*=(.86+.3*m0)*mix(vec3(1.),vec3(.6,.53,.47),terne); rug+=terne*.2;
    float ver=smoothstep(.62,.8,n1*.6+m0*.4)*smoothstep(.66,.5,vC.r); A=mix(A,vec3(.12,.21,.15),ver*.4); metal=1.-ver*.4;
#else
  } else if(vMat==11){ // battu au marteau, poli par les mains, verdi où l'eau séjourne
    float n1=fb2(vUv*3.+5.), m0=fb2(vUv*11.+n1*3.); vec2 mt=vec2(bruit(vUv*13.+n1*4.),bruit(vUv*13.+n1*4.+37.))-.5; pente=mt*.12*pres+pente*.6; rug=.24+.2*bruit(vUv*7.)+.22*n1; metal=1.; A*=.78+.42*m0+.14*arete;
    float ver=smoothstep(.6,.84,n1*.7+m0*.3+max(-Ng.y,0.)*.14+smoothstep(.4,0.,pied)*.1)*smoothstep(.82,.74,vC.r); A=mix(A,vec3(.12,.21,.15)*(.6+.8*m0),ver*.3); metal=1.-ver*.3; rug=mix(rug,.8,ver*.6);
#endif
  } else if(vMat==13){ A*=mix(vec3(.8,.78,.74),vec3(1.1,1.02,.9),fbm(W*.3+vP.y*.4)); ao=mix(.6,1.,smoothstep(0.,.5,pied)); A=mix(A,vec3(.13,.13,.06),smoothstep(.55,.75,fbm(W*1.1+vP.y)+max(-Ng.z,0.)*.15)*.45*smoothstep(-.2,.5,N.y));
  } else if(vMat==14){ tex=vec3(1); A=vec3(.03,.026,.022); rug=.35; spec=.05; emis=uNuit*(.7+.3*sin(uT*3.+vP.x*5.+vP.z));
#ifndef SOLIDE
  } else if(vFil==8){ // la chair : un peu grasse, et le soleil passe où elle est mince
    float n=clamp((haut-.1)*27.,0.,1.); A*=mix(vec3(1.06,.95,.93),vec3(.95,1.03,1.04),n); rug=.56; spec=.034; trans=vC.a; pente*=1.4;
  } else if(vMat==0&&(vFil==1||vFil==2)){ // le poil : le fil du bois fait les brins ; là où il est clairsemé, les plus gros seuls restent, et la peau paraît dessous
    float n=clamp((haut-.1)*8.,0.,1.); alpha=vC.a<.004?1.:clamp((.55-vC.a*2.2+n*1.5)*2.5,0.,1.); if(alpha<.1) discard;
    tex=vec3(mix(1.,dot(tex,vec3(.42)),.85)); pente*=1.8; rug=.6; spec=.024; trans=.08;
#endif
#endif
  }
  A*=tex;

  // ── le relief
  { float q=dot(pente,pente); if(q>.9) pente*=sqrt(.9/q); vec2 e=(step(.5,vRive)*2.-1.)*coin*ech*.85; N=normalize(T*pente.x+B*pente.y+N*sqrt(max(1.-dot(pente,pente),.05))+Rx*e.x+Ry*e.y); }
  if(!gl_FrontFacing&&vMat==18) N=-N;

  // la neige se pose sur ce qui regarde le ciel, et jamais sous un toit ; le hasard du terrain compte peu
  // pour un feuillage : il tient dans une seule tache, l'arbre entier serait blanc et son voisin nu
  if(uNeige>0.&&vMat!=14&&vP.y-uPlage>-.25){
    float nq=fbm(W*.32+5.); float nn=smoothstep(.0,.3,N.y-(vMat==7?.21+.4*(1.-mince):vMat==18?.05:.42)+(nq-.55)*(vMat==7?.3:.9))*uNeige*(1.-couv.y);
    if(vMat==7) nn*=mix(.12,1.,smoothstep(.34,.62,bruit(W*3.7+vP.y*2.9)))*mix(1.,.72,mince); // elle tient par paquets : un arbuste tout blanc passait pour du corail
    if(vMat==17) nn*=1.-.85*vC.a*smoothstep(.36,.56,fbm(W*.9+3.)); // là où l'on passe, la neige ne tient pas
    A=mix(A,vec3(.82,.87,.95)*(.92+.1*nq),nn); rug=mix(rug,.75,nn); creux=mix(creux,1.,nn);
  }
  float plat=smoothstep(.5,.95,N.y); float mo=uMouille*(1.-couv.y*.8);
  A*=1.-mo*.36*(.4+.6*plat); if(metal<.5){ rug=mix(rug,.34,mo*.65); spec=mix(spec,.05,mo); }
  // l'eau de pluie s'étale sur les pierres creusées par les pas
  if(vMat==17&&uMouille>0.){ float fl=mo*smoothstep(.47,.56,fbm(W*.5+13.)-(1.-vC.a)*.08)*smoothstep(.93,.985,N.y); N=normalize(mix(N,vec3(0,1,0),fl*.85)); rug=mix(rug,.07,fl); A*=1.-fl*.4; }

  // ── la lumière
  vec3 L=uSoleil; float nl=dot(N,L);
  // une face que le soleil ne frappe pas n'a pas d'ombre à chercher
  float s=nl>0.&&dot(Ng,L)*sens>-.25||trans>0.||vMat==7?ombre(vP,vMat==9?L*2.:Ng*sens):0.;
#ifndef LOIN
  // en lumière rasante, chaque pierre fait de l'ombre à sa voisine
  if(uQualite>0&&pres>0.&&s>0.&&Lt.z>.02&&(vMat<6&&vMat>0||vMat==13||vMat==6)){ float n=length(Lt.xy); vec2 d=Lt.xy/n*K.xy; float p=Lt.z/n, h=0.;
    for(int i=0;i<3;i++){ float e=i==0?.012:i==1?.032:.07; h=max(h,(textureLod(uMatA,vec3(uv+d*e,K.z),lod).a-haut)/7.-e*p); } s*=1.-clamp(h*70.,0.,1.)*pres*.85; }
#endif
  // l'occlusion : ce que le relevé des toits cache de ciel, puis le creux de la matière
  float ciel=dedans?mix(max(vou,.4),1.,smoothstep(.1,3.2,pied)):1.; ciel*=mix(1.,.5,couv.x);
  if(vMat==7){ ciel=mix(.48,1.42,mince)*mix(.6,1.06,smoothstep(-.6,.7,N.y)); nl=nl*.8+.2; } // le coeur de l'arbre est sombre, son bord respire
  if(vMat==16) ciel=1.;
  ao*=ciel*mix(1.,creux,.85);
  vec3 dir=uSoleilCol*s; float dif=max(nl,0.)*mix(1.,creux,.45);
  vec3 col=A*(1.-metal)*(dir*dif+ambiante(N)*ao);
#ifndef SOLIDE
  // sous la peau la lumière se diffuse : l'ombre y tourne au rouge avant de tourner au noir, et le contour se voile d'un duvet
  if(vFil==8){ float q=1.-clamp(nl,0.,1.), v=1.-max(dot(N,V),0.); col+=A*(dir*dif*q*vec3(.36,.07,0.)+ambiante(N)*ao*(vec3(.1,-.02,-.05)+.4*v*v*v)); }
#endif
  if(dedans) col+=A*(1.-metal)*rebond(vP,N,pied)*mix(1.,creux,.7);
  col+=A*(vFil==8?vec3(2.6,.75,.45):vec3(1.))*dir*trans*(vMat==9?max(-dot(N,L),0.)*1.1:max(dot(-V,L)*.5+.3,0.)*(1.-dif)*.6);
  if(vMat==7){ // la feuille à contre-jour s'allume, d'un vert plus jaune que le sien ; d'autant plus qu'il y a moins d'arbre derrière elle
    float dos=max(dot(-V,L),0.); dos*=dos; col+=A*vec3(1.28,1.15,.54)*dir*(.16+1.15*dos*dos+.25*dos)*mix(.3,1.,mince)*creux; }
  vec3 F0=mix(vec3(spec),A,metal); float fr=pow(1.-max(dot(N,V),0.),5.)*(1.-rug); vec3 F=F0+(1.-F0)*fr*.7;
  col+=dir*max(nl,0.)*F*reflet(N,V,L,rug);
  vec3 R=reflect(-V,N); vec3 env=cielBase(vec3(R.x,abs(R.y),R.z)); env=mix(uAmbBas,env,smoothstep(-.25,.25,R.y));
#ifndef SOLIDE
  if(metal>.5) env*=.5+.75*smoothstep(.0,.3,abs(R.y-.07)); // une cuirasse rend le monde : le ciel, le sol, et entre eux la ligne sombre des arbres
#endif
  col+=env*F*ao*mix(.35,1.7,metal)*(1.-rug*.5);
  if(mo>0.&&metal<.5&&trans<=0.) col+=mouillure(vP,N,V,mo*plat*mix(.45,1.,creux)*ao*(vMat==7?.14:1.),dist); // une feuille mouillée luit, mais trop petite et trop tournée pour rendre tout le ciel : l'olivier y paraîtrait en fleurs
  col+=A*lueurs(vP,N)*mix(1.,creux,.5);
  col+=vec3(1.,.5,.16)*emis*1.9;
  col+=vec3(.95,.72,.25)*uSurvol*(.1+.5*pow(1.-max(dot(N,V),0.),3.));
#ifndef SIMPLE
  if(vBeni>0){ // la main d'un dieu : un liseré d'or qui remonte, ou le bronze porté au rouge
    float li=pow(1.-max(dot(N,V),0.),2.2), g=bruit(vP.xz*7.+vec2(0.,vP.y*5.-uT*2.4));
    if((vBeni&1)==1) { float o=smoothstep(.55,1.,sin(vP.y*4.6-uT*2.1+vPh)); col+=vec3(1.5,.9,.22)*mix(1.,.32,uNuit)*uBeni.x*(li*(.75+1.1*o)+.09*o+(vMat==11?.16+.3*g:0.)); }
    if((vBeni&2)==2) col+=vec3(2.1,.34,.05)*uBeni.y*(vMat==11?.07+.42*g*g:li*(.15+.45*g)); }
#endif
#ifndef SOLIDE
  if(uFuse.x>0.){ if(alpha<=trame()) discard; alpha=uFuse.y; }
#endif
  o=vec4(serrer(voiler(col,V,dist,uBrume)),alpha);
}`
/**
 * Ce qu'un programme sait d'avance de ce qu'il peindra : la question dont on connaît la réponse disparaît de son texte.
 * Le pilote n'y peut rien de lui-même, une matière lui est un nombre quelconque ; et chaque question gardée se paie à
 * chaque pixel, posée ou non. Un pavé peint par le programme des murs coûtait une fois et demie le sien.
 */
const restreindre = (src: string, mats: readonly number[], fils: readonly number[]): string => {
  const [[, mat], [, fil]] = ([['vMat', mats], ['vFil', fils]] as const).map(([nom, l]) => {
    src = src.replace(new RegExp(`${nom}([=!]=)(\\d+)`, 'g'), (q, op: string, n: string) => (l.includes(+n) ? q : `${op !== '=='}`))
    return [nom, l.length === 1 ? l[0] : null] as const
  })
  if (mat !== null) src = src.replace('flat in int vMat;', `const int vMat=${mat};`)
  if (fil !== null) src = src.replace('flat in int vFil;', `const int vFil=${fil};`)
  return mats.length === 2 ? src.replace('COUCHE[vMat]', `(vMat==${mats[0]}?COUCHE[${mats[0]}]:COUCHE[${mats[1]}])`) : src
}
/** ce que peint FS_SOLIDE ; le pavé a son programme, voir PAVE dans morceaux.ts */
export const MATS_SOLIDE: readonly number[] = [MAT.UNI, MAT.ENDUIT, MAT.PIERRE, MAT.MOELLON, MAT.TUILE, MAT.BOIS, MAT.CHAUME, MAT.MARBRE, MAT.TISSU, MAT.BRONZE, MAT.SOL, MAT.ROCHE, MAT.FENETRE]
const FILS = [0, 1, 2, 3, 4, 5, 6, 7]
/** de la chair, il n'y en a que sur les gens : voir FIL dans personnages.ts */
const FILS_GENS = [...FILS, 8]
export const FS_SCENE = fsScene()
/** ce qui marche, vole ou navigue : ni feuille, ni fleur, ni brin, ni pavé, ni terre */
export const MATS_GENS: readonly number[] = Object.values(MAT).filter((m) => ![MAT.FEUILLE, MAT.PETALE, MAT.HERBE, MAT.PAVE, MAT.SOL].some((n) => n === m))
export const FS_GENS = restreindre(FS_SCENE, MATS_GENS, FILS_GENS)
/**
 * Les mêmes, peints une seconde fois sur l'image finie, à la finesse de l'écran : voir `detailler` dans moteur.ts. Un mur
 * les cache d'après la profondeur de la petite image, où ils sont aussi ; la fumée qui passe devant, d'après ce qu'elle a
 * laissé de transparence. Les tirer comme le reste de l'image, sans quoi un liseré de l'autre teinte les cernerait.
 */
export const FS_GENS_NET = FS_GENS.replace('void main(){', `
uniform sampler2D uLoin, uVoile; uniform vec4 uTirage; uniform vec2 uPlans; // la profondeur et l'image de la petite scène ; l'écran, l'exposition, les rais dorés
float plan(float z){ return uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x)); }
${PELLICULE}
${ETALONNER}
void main(){ vec2 ici=gl_FragCoord.xy/uTirage.xy; float d=plan(gl_FragCoord.z), cache=step(plan(textureLod(uLoin,ici,0.).r)+.06+d*.004,d);
  // le dos, et celui qui est derrière : la petite image sait déjà qu'on ne les verra pas. On ne s'arrête que si les voisins
  // s'arrêtent aussi : ils se servent les uns des autres pour choisir la finesse de leurs textures
  if(cache>.5&&abs(dFdx(cache))+abs(dFdy(cache))<.5) discard;`)
  .replaceAll('if(uFuse.x>0.){ if(alpha<=trame()) discard; alpha=uFuse.y; }', `vec2 pt=.5/vec2(textureSize(uVoile,0));
  if(alpha<.5||cache>.5) discard;
  alpha=clamp(3.*min(min(textureLod(uVoile,ici+pt,0.).a,textureLod(uVoile,ici-pt,0.).a),min(textureLod(uVoile,ici+vec2(pt.x,-pt.y),0.).a,textureLod(uVoile,ici+vec2(-pt.x,pt.y),0.).a)),0.,1.);`)
  .replaceAll(/o=vec4\(serrer\((c|voiler\(col,V,dist,uBrume\))\),alpha\)/g, 'o=vec4(etalonner(pellicule($1*uTirage.z*mix(vec3(1.),vec3(1.05,1.,.86),uTirage.w)),ici),alpha)')
export const FS_ARBRE = restreindre(fsScene('ARBRE'), [MAT.FEUILLE, MAT.BOIS], FILS.slice(0, 5))
export const FS_SOLIDE = restreindre(fsScene('SOLIDE'), MATS_SOLIDE, FILS)
export const FS_SOLIDE_LOIN = restreindre(fsScene('SOLIDE', 'LOIN'), MATS_SOLIDE, FILS)
/** les pavés, les dalles, les galets : la moitié de l'image dès que l'on marche en ville */
export const FS_PAVE = restreindre(fsScene('SOLIDE', 'PAVE'), [MAT.PAVE], [0])

/** au sol, les coordonnées de matière sont celles du monde */
const lire = (c: keyof typeof ETENDUE) => `vec4 a${c}=texture(uMatA,vec3(W*${f1(ETENDUE[c][0])},C_${c})), n${c}=texture(uMatN,vec3(W*${f1(ETENDUE[c][0])},C_${c}));`

/**
 * Le sol se peint en deux temps. La matière d'abord : cinq matières mêlées, là où un mur n'en lit qu'une,
 * les chemins, les labours, les dalles, la roche ; elle ne dépend que du lieu et de la saison, et se peint
 * une fois pour toutes sur les carreaux de peau.ts. La lumière ensuite, à chaque image.
 */
export const FS_PEINDRE = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vP; in vec3 vN;
in vec4 vC; in vec2 vUv; // ce que l'horizon sait de lui-même (creux, forêt, neige, 1) et ce qui lui cache le soleil : voir lointains.ts
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
uniform vec3 uHerbeA, uHerbeB, uSoleil;
uniform float uSec, uPlage, uTapis; // uPlage : cote du rivage ; uTapis : jusqu'où poussent les brins, voir gazon.ts
uniform float uRecul, uHaut;        // d'où l'on verra ce carreau : la distance à l'œil, et sa hauteur au-dessus du sol
uniform sampler2D uSol;        // r terre, g dallage, b ornières, a labours
uniform sampler2D uGuide;      // vers le centre de la dalle, hasard, distance au joint
uniform sampler2D uPays;       // hors de la plaine : r blés, g terre nue, b ombre des arbres
uniform sampler2D uVoute;      // part de ciel visible du sol
uniform sampler2DArray uMatA, uMatN;
const float TOITS_U=170.;
vec2 enToits(vec2 w){ return w/TOITS_U+.5; }
${GLSL_COUCHES}
${BRUIT}
${PRE}
void main(){
  float dist=uRecul; vec2 W=vP.xz; vec3 Ng=normalize(vN);
  float n1=fbm(W*.07), n2=fbm(W*.55+9.), n3=fbm(W*2.1+3.); float pres=1.-smoothstep(18.,42.,dist);
  // toutes les lectures d'abord, hors des branches
  ${lire('TERRE')}
  ${lire('HERBE')}
  ${lire('DALLE')}
  ${lire('GRAVIER')}
  // la même herbe, tournée et plus large : elle casse la répétition
  vec2 W2=vec2(W.x*.76+W.y*.65,W.y*.76-W.x*.65); vec4 h2=texture(uMatA,vec3(W2*.151,C_HERBE),3.5), t2=texture(uMatA,vec3(W2*.087,C_TERRE)), t3=texture(uMatN,vec3(W2*.087,C_TERRE));
  vec2 qr=abs(Ng.x)>abs(Ng.z)?vP.zy:vP.xy; vec2 mr=Ng.y>.8?W:qr; vec2 mx=Ng.y>.8?dFdx(W):dFdx(vP.xy)*step(abs(Ng.x),abs(Ng.z))+dFdx(vP.zy)*step(abs(Ng.z),abs(Ng.x)), my=Ng.y>.8?dFdy(W):dFdy(vP.xy)*step(abs(Ng.x),abs(Ng.z))+dFdy(vP.zy)*step(abs(Ng.z),abs(Ng.x));
  // les bancs de la montagne plongent et ondulent : droits, ils rayeraient tout l'horizon
  // la plaine n'a ni roche ni cadastre : elle ne paie pas leurs lectures
  vec4 ro=vec4(.5), rl=ro, rn=vec4(.5,.5,1.,1.), rm=rn; vec3 pa=vec3(0.); vec2 wx=dFdx(W)/520., wy=dFdy(W)/520.;
  if(vP.y-uPlage>.8){
    mr.y+=Ng.y>.8?0.:mr.x*.27+(fbm(W*.035)-.5)*mix(22.,9.,vC.a);
    ro=textureGrad(uMatA,vec3(mr*.07,C_ROCHE),mx*.07,my*.07); rl=textureGrad(uMatA,vec3(mr*.011,C_ROCHE),mx*.011,my*.011); rn=textureGrad(uMatN,vec3(mr*.07,C_ROCHE),mx*.07,my*.07);
    if(vC.a>0.) rm=textureGrad(uMatN,vec3(mr*.019,C_ROCHE),mx*.019,my*.019);
  }
  if(vC.a>0.) pa=textureGrad(uPays,W/520.+.5,wx,wy).rgb;

  vec2 q=W/170.+.5; bool plan=all(greaterThan(q,vec2(.003)))&&all(lessThan(q,vec2(.997)));
  float niv=clamp(log2(dist*.02),0.,5.);
  vec4 s=plan?textureLod(uSol,q,niv):vec4(0); vec4 gu=textureLod(uGuide,W/6.,0.);
  // au plus bas de son échelle, le calque des dalles dit autre chose : de vraies pierres sont posées là, il ne reste à peindre que leur lit
  vec2 centre=W+(gu.xy*2.-1.); float pc=plan?clamp(textureLod(uSol,centre/170.+.5,0.).g*1.6-.6,0.,1.):0.; float dal=clamp(s.g*1.6-.6,0.,1.), pose=smoothstep(.05,.17,s.g)*(1.-smoothstep(.0,.1,dal));

  bool dedans=max(abs(W.x),abs(W.y))<TOITS_U*.49;
  float fond=smoothstep(-.45,-1.,vP.y-uPlage)*step(39.,length(W)); /* le fond de la mer : le jour y arrive de partout, un quai n'y fait ni pénombre ni ombre nette */
  float vou=mix(dedans?textureLod(uVoute,enToits(W),0.).r:1.,1.,fond);

  // ── herbe : verte ou brûlée selon la saison, éclaircie par plaques
  vec4 pq=nappes(W,n2); vec3 teinte=verdure(n1,n2,n3,pq); float hH=aHERBE.a;
  // passé le tapis, plus aucun brin : le relief des touffes et la couleur des nappes se peignent, et s'effacent avant de papilloter
  float pas=max(length(dFdx(W)),length(dFdy(W))), net1=1.-smoothstep(.14,.6,pas), net2=1.-smoothstep(.05,.22,pas), brins=uTapis>0.?smoothstep(uTapis*.92,uTapis*.58,dist)*smoothstep(15.,9.,uHaut):0.;
  float b0=bruit(W*1.55+11.), b1=bruit(W*4.1+5.); vec2 touffu=vec2(bruit(W*1.55+vec2(11.45,11.)),bruit(W*1.55+vec2(11.,11.45)))-b0;
  float recul=smoothstep(3.,14.,dist)*(1.-.4*smoothstep(9.,24.,uHaut)), mou=(b0-.5)*net1*mix(.3,.62,recul)+(b1-.5)*net2*.6; // à deux pas, sans brins, une bosse d'un mètre ferait une tache ; vue du ciel, une vérole
  vec3 cH=teinte*mix(mix(aHERBE.rgb,h2.rgb,.3)*2.,vec3(.98),.42*(1.-pres))*(1.+mou*(1.-brins*.5));
  // des fleurs, pas du lichen : un semis plus fin que le pas, qui se fond en une teinte dès que l'œil ne le sépare plus
  float grain=mix(.3,smoothstep(.4,.8,bruit(W*8.7+40.)*.6+b1*.4),net2); cH=mix(cH,corolles(W,.35+.5*b0)*.9,pq.w*floraison()*(.02+.27*grain)*(1.-brins*.8)*(1.-.5*pq.x));
  vec3 cT=mix(aTERRE.rgb,t2.rgb,.4)*1.62*mix(vec3(.84,.82,.8),vec3(1.1,1.03,.94),n2);
  // ── terre : le chemin, les plaques sèches, le pied des murs où rien ne pousse
  float sec=smoothstep(.46,.82,fbm(W*.11+31.)+n3*.16)*uSec*.62; float murs=smoothstep(.86,.55,vou)*.75;
  float tt=max(max(s.r,sec),murs)+(n2-.5)*.42+(n3-.5)*.34+(aTERRE.a-hH)*.22*pres;
  float terre=smoothstep(.3,.72,tt);
  vec3 A=mix(cH,cT,terre); vec2 pente=mix((nHERBE.xy*2.-1.)*.3+touffu*(net1*mix(.25,1.1,recul))*(1.-brins),mix(nTERRE.xy,t3.xy,.3)*2.-1.,terre); float creux=mix(mix(1.,nHERBE.w,.5),nTERRE.w,terre), rug=.95; /* vue de près, une herbe trop creusée tourne au cuir froissé */ float hau=mix(hH,aTERRE.a,terre);
  // un liseré de gravier là où les pas poussent les cailloux, et au bord des murs
  float gr=smoothstep(.55,.75,fbm(W*.42+77.)+smoothstep(.8,.5,vou)*.25-abs(s.r-.62)*.35)*terre*(.35+.65*smoothstep(-.05,.12,aGRAVIER.a-hau+.05));
  A=mix(A,aGRAVIER.rgb*2.,gr*.6); pente=mix(pente,nGRAVIER.xy*2.-1.,gr*.6); creux=mix(creux,nGRAVIER.w,gr*.6);
  // ── ornières : deux sillons tassés, plus sombres au fond
  float e=.22; vec2 go=plan?vec2(textureLod(uSol,(W+vec2(e,0))/170.+.5,0.).b-textureLod(uSol,(W-vec2(e,0))/170.+.5,0.).b,textureLod(uSol,(W+vec2(0,e))/170.+.5,0.).b-textureLod(uSol,(W-vec2(0,e))/170.+.5,0.).b):vec2(0);
  float orn=s.b*(.55+.6*n3)*terre; A*=1.-.32*orn; pente+=go*.75*(.5+n3)*pres; creux*=1.-.25*orn*pres;
  // ── flaques sèches : là où l'eau tient quand il pleut, le soleil laisse une croûte claire qui se fend
  vec4 cra=textureGrad(uMatA,vec3(W*.83,C_DALLE),dFdx(W)*.83,dFdy(W)*.83); float bou=smoothstep(.56,.62,fbm(W*.5+13.)+s.b*.1+(.45-hau)*.12)*smoothstep(.62,.9,terre*s.r)*pres;
  A=mix(A,cT*vec3(1.16,1.17,1.2)*mix(.5,1.,smoothstep(.12,.3,cra.a)),bou*.75); pente*=1.-.75*bou; creux=mix(creux,mix(.6,1.,smoothstep(.12,.3,cra.a)),bou);
  // ── labours
  // un sillon par rang de blé (voir semer) ; entre les rangs, selon la saison, l'ombre verte, la paille ou l'éteule
  float ph=vP.z*14.28, net=1.-smoothstep(.1,.26,pas), sil=mix(.5,.5+.5*sin(ph),net); vec3 rang=uSec<.4?vec3(.14,.27,.055):uSec>.9?vec3(.36,.26,.12):uSec>.6?vec3(.4,.29,.13):cT*.6;
  A=mix(A,mix(cT*vec3(.6,.5,.42)*(.5+.6*sil)*(.8+.4*b1),rang*(.55+.6*b1),(uSec<.4?.92:uSec>.9?.35:uSec>.6?.5:0.)*smoothstep(.6,.97,s.a)*smoothstep(uSec<.4?-.15:.1,.7,sil+(n3-.5)*.8)),s.a); pente.y+=-cos(ph)*.5*s.a*pres*net;

  // ── dallage : une dalle est posée entière ou absente, l'herbe et la terre tiennent les joints
  float posee=smoothstep(.0,.05,pc-.34-(gu.z-.5)*.5); float loin=smoothstep(.3,.62,dal+(n3-.5)*.2);
  float joint=smoothstep(.0,.05,aDALLE.a-.24); float pave=mix(loin*(.72+.28*joint),posee*joint,pres);
  vec3 sable=mix(cT*.72,cH*.9,smoothstep(.5,.62,n3+(.5-n2)*.4)*.8); A=mix(A,sable,mix(loin,posee,pres)*(1.-joint)*.8);
  vec3 cD=aDALLE.rgb*1.8*mix(vec3(.8,.77,.73),vec3(1.08,1.04,.98),smoothstep(.25,.7,n2)); cD=mix(cD,cT*1.05,smoothstep(.5,.75,fbm(W*.9+51.))*.38); // la poussière reste dans les creux
  A=mix(A,cD,pave); pente=mix(pente,nDALLE.xy*2.-1.,mix(loin,posee,pres)); creux=mix(creux,nDALLE.w,mix(loin,posee,pres)); rug=mix(rug,nDALLE.z,pave);
  creux*=1.-.4*smoothstep(.12,.0,abs(pc-.34-(gu.z-.5)*.5))*(1.-posee)*pres;

  // ── lit de pose : la terre tassée dont on a garni les joints ; la mousse y tient à l'écart des pas
  A=mix(A,cT*mix(vec3(.5,.43,.34),vec3(.34,.4,.17),smoothstep(.48,.66,fbm(W*.8+17.))*.75)*(.75+.5*n3),pose*.97); creux*=1.-.45*pose; pente*=1.-.5*pose; // au fond d'un joint, le soleil n'entre qu'à demi

  // ── la campagne : blés verts, puis d'or, puis chaumes ; guérets, pistes, et l'ombre au pied des arbres
  float lo=vC.a, cav=mix(.5,vC.r,lo);
  float avril=smoothstep(.42,.28,uSec); vec3 cB=mix(mix(vec3(.15,.22,.045),vec3(.4,.35,.085),smoothstep(.52,.84,pa.r)),mix(vec3(.62,.44,.15),vec3(.42,.32,.17),smoothstep(.95,.7,uSec)),smoothstep(.3,.6,uSec))*(.78+.3*n3+.22*n2);
  cB=mix(cB,vec3(.5,.07,.03),smoothstep(.54,.7,n3+(aGRAVIER.a-.5)*.3)*smoothstep(.44,.6,n2)*avril*.7); A=mix(A,cB,smoothstep(.0,.55,pa.r));
  A=mix(A,mix(cT*vec3(.8,.72,.6),dot(cT,vec3(.4,.4,.2))*vec3(1.24,1.,.7),smoothstep(.7,.95,pa.g))*(.8+.35*n2),pa.g); A*=1.-pa.b*.6;

  // ── hors les murs : roche des pentes, sable du rivage, forêts, neiges de l'Ida
  float inc=1.-Ng.y; float roc=smoothstep(.1,.3,inc+(n2-.5)*.16+(rl.a-.4)*.16+lo*((cav-.5)*.3-(rm.y-.5)*.55*smoothstep(.17,.26,inc)-.05-.12*smoothstep(66.,22.,vP.y)))*smoothstep(.8,4.5,vP.y-uPlage);
  vec3 cR=mix(vec3(.2,.185,.16),vec3(.33,.3,.25),n1)*mix(vec3(1),ro.rgb*2.,.7)*mix(vec3(1),rl.rgb*2.,.8)*.95;
  // le calcaire de l'Ida : plus gris que nos rochers, et rayé de haut en bas par ce que l'eau y a laissé
  if(lo>0.&&roc>0.){ float ru=bruit(vec2(qr.x*.3+n2*1.8,vP.y*.03))*.6+bruit(vec2(qr.x*.85+n2*2.4,vP.y*.06+9.))*.4; cR=mix(cR,mix(vec3(.25,.25,.24),vec3(.42,.4,.36),n1)*mix(vec3(1),ro.rgb*2.,.6)*mix(vec3(1),rl.rgb*2.,.5)*mix(1.,.38+1.2*ru,smoothstep(.2,.42,inc)),lo); }
  A=mix(A,cR,roc); pente=mix(pente,(rn.xy*2.-1.)*1.5+(rm.xy*2.-1.)*2.2*lo,roc); creux=mix(creux,rn.w*mix(1.,rm.w,lo),roc);
  float greve=smoothstep(.05,-.45,vP.y-uPlage+(n2-.5)*.35); A=mix(A,mix(vec3(.5,.39,.25),aGRAVIER.rgb*2.,smoothstep(.5,.7,n3)*.55)*(.8+.35*n2),greve); 
  // le sable mouillé : la laisse ondule, l'eau s'y retire en laissant un miroir
  float hum=greve*smoothstep(-.3,-.47,vP.y-uPlage+(fbm(W*.45+3.)-.5)*.22); A*=mix(1.,.52,hum); pente*=1.-hum*.75; rug=mix(rug,.32,hum); creux=mix(creux,1.,hum*.7);
  float bois=smoothstep(2.5,10.,vP.y)*(1.-smoothstep(24.,38.,vP.y+n1*12.)), cime=.5;
  if(lo>0.||bois>0.){ cime=bruit(W*.42)*.6+bruit(W*1.1)*.4; bois=mix(bois*smoothstep(.42,.5,fbm(W*.035+7.)+cime*.12),smoothstep(.3,.62,vC.g+(cime-.5)*.5)*(1.-max(pa.r,pa.g)),lo); }
  // chaque houppier a son côté du soleil : sans cela, une forêt n'est qu'une mousse
  float jour=0.; if(lo>0.&&bois>0.){ vec2 v=W+normalize(uSoleil.xz)*1.3; jour=(cime-bruit(v*.42)*.6-bruit(v*1.1)*.4)*1.7*smoothstep(560.,200.,dist); }
  A=mix(A,uHerbeA*mix(vec3(.42,.56,.4),vec3(.47,.5,.42),lo)*max(.3+1.1*cime+jour*2.,.12),bois*(1.-roc*.8)*.92); creux=mix(creux,.55+.45*cime,bois);
  // les genêts d'avril, en nappes sur les pentes
  A=mix(A,vec3(.58,.41,.03)*(.35+1.1*n3),lo*avril*smoothstep(.45,.62,n1*.55+n2*.45)*smoothstep(.5,.6,cime*.4+n3*.6+(aHERBE.a-.5)*.12)*(1.-bois)*(1.-roc)*(1.-max(pa.r,pa.g))*smoothstep(1.5,5.,vP.y)*.85);
  float nv=mix(smoothstep(40.,52.,vP.y+n2*16.+(rl.a-.45)*34.+(ro.a-.45)*12.-inc*(46.+max(vP.y,0.)*1.1)),smoothstep(.42,.56,vC.b+(rl.a-.45)*.55+(ro.a-.45)*.3+(n2-.5)*.2)*smoothstep(.04,.24,vC.b),lo); A=mix(A,vec3(.84,.88,.95),nv); pente*=1.-nv*.7;

  float pre=(1.-terre)*(1.-s.a)*(1.-mix(loin,posee,pres))*(1.-roc)*(1.-greve)*(1.-nv)*(1.-bois*.92)*(1.-gr*.6)*(1.-max(pa.r,pa.g));

  // ce que la neige et la pluie voudront savoir : où l'une tient, où l'autre fait flaque, et ce qui luit une fois mouillé
  float nq=fbm(W*.32+5.), nn=smoothstep(.0,.3,Ng.y-.42+(nq-.55)*.9); nn*=1.-max(pa.g*.55,pa.r*.25)-bois*lo*.45*smoothstep(.35,.6,cime); nn*=1.-.8*smoothstep(.35,.75,s.r+(n3-.5)*.5)*step(abs(W.x),84.);
  // l'eau tient dans les creux des chemins
  float flaque=smoothstep(.45,.53,fbm(W*.5+13.)+s.b*.16+(.45-hau)*.16)*smoothstep(.25,.6,max(s.r,pave*.8))*smoothstep(.97,.995,Ng.y);
  oA=vec4(sqrt(clamp(A/1.5,0.,1.)),creux); oB=vec4(clamp(pente/3.2+.5,0.,1.),rug,pre); oC=vec4(nn,hau,flaque,pave*.75+terre*.14);
}`

/** … et la lumière, qui relit la peau : voir FS_PEINDRE */
export const FS_SOL = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp usampler2DArray;
in vec3 vP; in vec3 vN;
in vec4 vC; in vec2 vUv;
out vec4 o;
uniform vec3 uOeil;
uniform float uNeige, uMouille, uBrume, uPlage, uTapis;
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${TOITS}
${FEUX}
${LUMIERE}
${REBOND}
${MOUILLURE}
${BRIN}
${FIN}
${PEAU}
void main(){
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec2 W=vP.xz; vec3 Ng=normalize(vN);
  bool temps=uNeige>0.||uMouille>0.; vec4 a,b,c; peau(W,enX(W),enY(W),temps,a,b,c);
  vec3 A=a.rgb*a.rgb*1.5; vec2 pente=(b.xy-.5)*3.2; float creux=a.a, rug=b.z, pre=b.w, lo=vC.a, cav=mix(.5,vC.r,lo), cote=vP.y-uPlage;
  bool dedans=max(abs(W.x),abs(W.y))<TOITS_U*.49; float abri=dedans&&temps?textureLod(uToits,enToits(W),0.).r-vP.y:-1.;
  float fond=smoothstep(-.45,-1.,cote)*step(39.,length(W)); /* le fond de la mer : le jour y arrive de partout, un quai n'y fait ni pénombre ni ombre nette */
  float vou=mix(dedans?textureLod(uVoute,enToits(W),0.).r:1.,1.,fond);
  // le sable mouillé : un miroir là où l'eau se retire
  float hum=cote<0.?smoothstep(.05,-.45,cote)*smoothstep(-.3,-.47,cote+(fbm(W*.45+3.)-.5)*.22):0.;

  // sous les brins, l'herbe est dans leur ombre ; au loin elle s'éclaire comme eux
  float brins=uTapis>0.?smoothstep(uTapis*.92,uTapis*.58,dist)*smoothstep(15.,9.,uOeil.y-vP.y):0.; A*=mix(vec3(1.),mix(vec3(.66,.84,.56),vec3(.36,.5,.3),smoothstep(12.,4.,dist)),pre*brins);

  // sur une paroi, le relief de la roche se lit debout : les vires au jour, leurs dessous à l'ombre
  vec3 dn=lo>.5&&Ng.y<=.8?(abs(Ng.x)>abs(Ng.z)?vec3(0.,pente.y,pente.x):vec3(pente.x,pente.y,0.)):vec3(pente.x,0.,pente.y);
  vec3 N=normalize(Ng+dn*mix(1.,.55,smoothstep(20.,90.,dist))*1.15);
  float flaque=0.;
  if(uNeige>0.&&vP.y-uPlage>-.25){
    float nn=c.r*uNeige*(1.-smoothstep(.3,.9,abri)); nn*=smoothstep(.1,.5,nn+(1.-c.g)*.3);
    A=mix(A,vec3(.79,.84,.93),nn); creux=mix(creux,1.,nn*.8); N=normalize(mix(N,Ng+vec3(pente.x,0.,pente.y)*.08,nn*.8)); rug=mix(rug,.7,nn); pre*=1.-nn;
  }
  if(uMouille>0.){
    float mo=uMouille*(1.-smoothstep(.3,.9,abri)); A*=1.-mo*.42; rug=mix(rug,.45,mo*.7); flaque=mo*c.b;
    N=normalize(mix(N,vec3(0,1,0)+vec3(sin(bruit(W*9.+uT*3.)*12.),0.,cos(bruit(W*9.-uT*3.)*12.))*.03,flaque)); A*=1.-flaque*.5; rug=mix(rug,.06,flaque); creux=mix(creux,1.,flaque);
  }
  vec3 L=uSoleil; float nl=dot(N,L); float om=mix(ombre(vP,Ng),.75,fond*.8); float az=uSoleil.x/max(length(uSoleil.xz),.01), hz=mix(vUv.y,vUv.x,az*.5+.5); om*=mix(1.,smoothstep(-.04,.14,uSoleil.y/max(length(uSoleil.xz),.01)-hz),lo); vec3 dir=uSoleilCol*om; float ao=vou*mix(1.,creux,.85)*mix(1.,.5+cav,lo);
  vec3 col=mix(A*(dir*max(nl,0.)*mix(1.,creux,.5)+ambiante(N)*ao),brin(A,N,V,om,mix(.7,.3,brins),.88*ao,0.),pre);
  if(dedans) col+=A*rebond(vP,N,0.)*creux;
  float fr=pow(1.-max(dot(N,V),0.),5.)*(1.-rug), F=.025+.975*fr*.7; col+=dir*max(nl,0.)*F*reflet(N,V,L,rug);
  if(uMouille>0.) col+=mouillure(vP,N,V,uMouille*(1.-smoothstep(.3,.9,abri))*max(flaque,c.a*mix(.4,1.,creux))*ao,dist);
  if(hum>0.){ vec3 R=reflect(-V,N); col+=cielBase(vec3(R.x,abs(R.y),R.z))*F*ao*(1.-rug)*1.1*hum; } // le miroir du sable mouillé
  col+=A*lueurs(vP,N)*mix(1.,creux,.5);
  o=vec4(serrer(voiler(col,V,dist,uBrume)),1.);
}`

/** la touffe : un brin ne vaut pas un pixel cher, sa couleur se décide au sommet */
export const VS_HERBE = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB; uniform float uSec, uPortee, uNeige, uMouille;
${PLACER_FIXE}
${BRUIT}
${OMBRE_SOMMET}
${PRE}
${TEINTE_DU_PRE}
out vec3 vP; out vec3 vA; out vec3 vN; out vec4 vH; // hauteur dans la touffe, clarté du pied, 1 pour un pétale, part de soleil
void main(){
  deballer(); vec3 P,N; placer(P,N); vec2 W=iPos.xz; float g=fract(iAnim.x*3.7);
  // le blé garde sa couleur et se voit de partout ; le reste, passé la portée, rentre dans le sol au lieu de disparaître d'un coup
  bool ble=iCol.r>1.5; float d=length(uOeil-iPos.xyz); if(!ble) P.y-=(P.y-iPos.y)*smoothstep(uPortee*(.55+.35*g),uPortee*(.65+.35*g),d);
  // une teinte blanche prend la couleur du pré ; toute autre est celle d'un épi ou d'une tige morte
  vec3 h=!ble&&min(aCol.r,aCol.b)>=.985?pre(W)*(.84+.34*g):pow(aCol.rgb,vec3(2.2));
  if(ble) h*=mix(vec3(.9,.86,.8),vec3(1.1,1.08,1.),bruit(W*.6+3.));
  vA=mix(h*mix(.8,1.22,aCol.a),vec3(.8,.85,.93),uNeige*smoothstep(.35,1.,aCol.a)*.55)*(1.-uMouille*.3); vN=N; vP=P;
  vH=vec4(aCol.a,mix(ble?.42:.36,1.,smoothstep(0.,ble?.75:.6,aCol.a)),ble&&uSec>.6?.42:0.,ombreSommet(P+vec3(0.,.02,0.))); gl_Position=uVP*vec4(P,1.);
}`
/** les talus fleuris : la feuille prend la couleur du pré, le pétale garde la sienne ; tout se décide au sommet */
export const VS_FLEUR = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB, uPied; uniform float uSec, uPortee, uNeige, uMouille;
${PLACER_FIXE}
${BRUIT}
${OMBRE_SOMMET}
${PRE}
${TEINTE_DU_PRE}
out vec3 vP; out vec3 vA; out vec3 vN; out vec4 vH; // hauteur dans la touffe, clarté du pied, 1 pour un pétale, part de soleil
void main(){
  deballer(); vec3 P,N; placer(P,N); vec2 W=iPos.xz; float g=fract(iAnim.x*3.7), d=length(uOeil-iPos.xyz);
  P=mix(P,iPos.xyz-vec3(0.,.02,0.),smoothstep(uPortee*(.6+.3*g),uPortee*(.7+.3*g),d));
  vec2 e=P.xz-uPied.xz; float le=length(e), foule=smoothstep(.5,.12,le)*step(abs(iPos.y-uPied.y),.4)*aCol.a; P.xz+=e/max(le,.03)*foule*.22; P.y-=(P.y-iPos.y)*foule*.7;
  float pet=step(17.,aMat.x); vec3 h=pet>0.?vec3(0.):pre(W); h=mix(h,vec3(.46,.36,.15),uSec*.4*smoothstep(.4,.95,g));
  vec3 A=mix(h*aCol.rgb*mix(.82,1.3,aCol.a),pow(aCol.rgb,vec3(2.2))*iCol.rgb,pet); A=mix(A,vec3(.8,.85,.93),uNeige*smoothstep(.3,1.,aCol.a)*.6)*(1.-uMouille*.25);
  // au pied, tiges et feuilles se font de l'ombre : c'est elle qui assoit la touffe
  vA=A; vN=N; vP=P; vH=vec4(aCol.a,mix(mix(.2,1.,smoothstep(0.,.16,P.y-iPos.y)),1.,pet*.85),pet,ombreSommet(P+vec3(0.,.03,0.))); gl_Position=uVP*vec4(P,1.);
}`
/** tapis, touffes et fleurs partagent ce pinceau. L'ombre vient du sommet : au pixel, sa tente coûtait plus que tout le reste de l'herbe */
export const FS_VERDURE = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vA; in vec3 vN; in vec4 vH; out vec4 o;
uniform vec3 uOeil; uniform float uBrume, uMouille;
${PLAGE}
${CIEL}
${FEUX}
${LUMIERE}
${BRIN}
void main(){ vec3 V=uOeil-vP; float dist=length(V), s=vH.w, pet=vH.z; V/=dist; vec3 N=normalize(vN), A=vA;
  // un pétale n'a pas d'envers : il s'éclaire des deux faces, et le jour le traverse
  if(pet>.5){ if(dot(N,V)<0.) N=-N; N=normalize(N+vec3(0.,.55,0.)); }
  vec3 col=brin(A,N,V,s,max(vH.x,.75*pet),vH.y,pet)+A*(uSoleilCol*s*.2+uAmbHaut*.35)*pet;
  if(uNuit>.02) col+=A*lueurs(vP,vec3(0.,1.,0.))*vH.y;
  col+=uSoleilCol*s*reflet(N,V,uSoleil,mix(.5,.3,uMouille))*.04*vH.x*(1.-pet);
  o=vec4(serrer(voiler(col,V,dist,uBrume)),2./3.); }` // elle ondule : voir VIF dans accumuler.ts

export const VS_PLEIN = /* glsl */ `#version 300 es
out vec2 vQ;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vQ=p; gl_Position=vec4(p*2.-1.,1.,1.); }`

/**
 * Les nuages, à demi-définition : une couche épaisse traversée pas à pas. Leur
 * matière est assez molle pour s'agrandir sans perte, et ce que l'on gagne en
 * pixels paie les pas qui leur donnent du volume. En sortie, la couleur déjà
 * pesée et ce qu'ils laissent voir du ciel.
 */
export const FS_NUAGES = /* glsl */ `#version 300 es
precision highp float;
in vec2 vQ; out vec4 o;
uniform mat4 uInv; uniform vec3 uOeil; uniform float uT; uniform int uPas;
${BRUIT}
${CIEL}
// la hauteur jusqu'où le nuage bourgeonne au-dessus de ce point ; le bruit replié fait des lobes ronds et des plis francs
float dome(vec2 p, float seuil){ float m=masse(p)-seuil; if(m<-.05) return -1.;
  return sqrt(max(m,0.))*1.75-.12+(abs(bruit(p*3.9+2.7)*2.-1.)-.4)*.5*smoothstep(-.05,.12,m); }
float volume(vec2 p, float h, float seuil, vec2 fin){ float s=dome(p,seuil); if(s<-.5) return -1.; vec2 g=vec2(h*2.7,-h*3.3);
  return s+((abs(bruit(p*9.1+g)*2.-1.)-.45)*.32*fin.x+(abs(bruit(p*20.7-g*2.)*2.-1.)-.45)*.17*fin.y)*smoothstep(-.06,.3,s)-h; }
void main(){
  vec4 q=uInv*vec4(vQ*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil); o=vec4(0.,0.,0.,1.); if(d.y<=.005) return;
  vec2 e=d.xz/(d.y+.12), so=normalize(uSoleil.xz+1e-4);
  float s=max(dot(d,uSoleil),0.), seuil=mix(.56,.2,uCouvert), pas=1./float(uPas), T=1.; ivec2 dam=ivec2(gl_FragCoord.xy)&1; float h=pas*(float(dam.x^dam.y)*.5+float(dam.y)*.25);
  // d'un pas à l'autre le regard glisse d'autant plus que la couche est loin : un lobe plus fin que ce glissement se dédoublerait en peigne
  vec2 fin=smoothstep(vec2(1.05),vec2(.4),length(e)*.61*pas*vec2(9.1,20.7)); float pente=max(uSoleil.y,.1)*1.3, g=pow(s,6.); vec3 S=vec3(0.);
  vec3 omb=mix(uHorizon*vec3(.62,.64,.72),uZenith*1.5,.42)*.8, cla=uHorizon*.3+vec3(dot(uSoleilCol,vec3(.33)))*.2+uSoleilCol*.27;
  for(int i=0;i<uPas&&T>.02;i++,h+=pas){
    vec2 p=e*(1.+h*.42)*1.45+vec2(uT*.006,0.); float v=volume(p,h,seuil,fin); if(v<=0.) continue;
    // ce qui se dresse entre ce point et le soleil : le lobe voisin, puis la masse derrière lui ; et la base, que rien n'éclaire
    float ep=max(dome(p+so*.09,seuil)-h-.09*pente,0.)+max(dome(p+so*.3,seuil)-h-.3*pente,0.)*.8+(1.-h)*.16;
    float lum=exp(-ep*2.6)*.8+exp(-ep*.7)*.2, a=1.-exp(-min(v,.3)*pas*110.);
    vec3 nu=mix(omb*mix(.72,1.15,h),cla,lum)+uSoleilCol*g*(.04+exp(-v*9.))*.24; nu=mix(nu,uHorizon*mix(.45,.98,lum)*mix(.8,1.05,h),uCouvert*.85); S+=T*a*nu; T*=1.-a; }
  float k=smoothstep(.01,.14,d.y); o=vec4(S*k,mix(1.,T<.03?0.:T,k));
}`

export const FS_CIEL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vQ; out vec4 o;
uniform mat4 uInv; uniform vec3 uOeil; uniform float uT; uniform float uEclair;
uniform float uBrume; uniform vec3 uAstre; uniform int uPas; // 0 : pas de nuages en volume, une simple nappe
uniform sampler2D uNuees;
${BRUIT}
${PLAGE}
${CIEL}
// des cumulus : une masse, festonnée de bouillons, sur une base plate
float nuage(vec2 p){ float m=fbm(p*.5+3.)*1.07; vec2 w=p*2.3; float b=0., a=.5; for(int i=0;i<4;i++){ b+=a*abs(bruit(w)*2.-1.); w=w*2.13+vec2(5.2,1.3); a*=.5; } return m*1.05-b*.34+.1; }
void main(){
  vec4 q=uInv*vec4(vQ*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil);
  vec3 c=cielBase(d);
  float s=dot(d,uAstre);
  if(uNuit<.6) c+=uSoleilCol*(smoothstep(.99955,.9997,s)*6.+pow(max(s,0.),900.)*.8)*(1.-uCouvert);
  else { // la lune, et ses mers
    float m=smoothstep(.9993,.9995,s); c+=vec3(.9,.93,1.)*(m*(1.1-.5*bruit(d.xy*90.))+pow(max(s,0.),500.)*.12)*(1.-uCouvert);
  }
  if(d.y>0.){
    vec2 e=d.xz/(d.y+.12);
    vec3 g=floor(d*190.); float st=h21(g.xy+g.z*7.13); vec3 fg=fract(d*190.)-.5;
    c+=vec3(.85,.92,1.)*smoothstep(.9965,1.,st)*smoothstep(.42,.05,length(fg))*uNuit*(1.-uCouvert)*2.*smoothstep(.02,.2,d.y)*(.7+.3*sin(uT*2.+st*900.));
    // des cirrus très hauts, peignés par le vent : ils prennent le soleil avant tout le monde
    vec2 ci=vec2(e.x*.35+e.y*.12,e.y*1.5-e.x*.4)+uT*.002; float fil=smoothstep(.5,.95,fbm(ci+fbm(ci*.6)*.9)*1.25)*smoothstep(.1,.4,d.y)*(1.-uCouvert); c=mix(c,c*.6+uHorizon*.3+uSoleilCol*.13,fil*.34);
    if(uPas>0){
      // la moyenne exacte d'un carré de deux mailles : le décalage des pas, réglé sur la même maille, s'y annule
      vec2 t=vec2(textureSize(uNuees,0)), p=vQ*t-1., f=fract(p), i0=floor(p); vec2 pa=(i0+.5+1./(2.-f))/t, pb=(i0+2.5)/t, wa=(2.-f)*.5, wb=f*.5;
      vec4 n=(textureLod(uNuees,pa,0.)*wa.x+textureLod(uNuees,vec2(pb.x,pa.y),0.)*wb.x)*wa.y+(textureLod(uNuees,vec2(pa.x,pb.y),0.)*wa.x+textureLod(uNuees,pb,0.)*wb.x)*wb.y;
      c=c*n.a+n.rgb;
    } else {
    vec2 w=e*1.55+vec2(uT*.006,0.); float seuil=mix(.5,.1,uCouvert); float n=nuage(w);
    float k=smoothstep(seuil,seuil+mix(.09,.25,uCouvert),n)*smoothstep(.015,.12,d.y);
    // la lumière traverse : on compte la matière entre ce point et le soleil
    vec2 vs=normalize(uSoleil.xz-d.xz*dot(uSoleil,d)+1e-4)*.13; float ep=0.; for(int i=1;i<=3;i++) ep+=max(nuage(w+vs*float(i))-seuil,0.);
    float lum=exp(-ep*2.2), coeur=smoothstep(0.,.3,n-seuil);
    vec3 omb=mix(uHorizon*vec3(.66,.68,.76),uZenith*1.5,.4)*mix(1.,.8,coeur), cla=uHorizon*.35+vec3(dot(uSoleilCol,vec3(.33)))*.19+uSoleilCol*.25;
    vec3 nu=mix(omb,cla,lum*(1.-coeur*.4))+uSoleilCol*pow(max(s,0.),12.)*(1.-coeur)*.25;
    nu=mix(nu,uHorizon*mix(.42,.95,lum)*(1.1-.4*coeur),uCouvert*.85);
    c=mix(c,nu,k*mix(.92,.95,uCouvert)); }
  }
  // par temps de brume le plafond se perd dans le lait, surtout au ras de l'horizon
  c=mix(c,cielBase(normalize(vec3(d.x,.06,d.z)))*1.04,smoothstep(.004,.013,uBrume)*exp(-max(d.y,0.)*1.7)*.9);
  c+=vec3(.75,.8,1.)*uEclair*.8;
  o=vec4(serrer(c),1.);
}`

export const VS_EAU = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP;   // xyz, profondeur du fond
uniform mat4 uVP; uniform float uT, uDort; out vec3 vP; out float vF;
// la mer respire : la même houle qui soulève les navires (voir animerRivage), sans quoi ils glisseraient dessus ; la laisse avance et recule d'autant
void main(){ float y=uDort>.5?0.:sin(uT*.9+aP.x*.3+aP.z*.2)*.07; vP=aP.xyz+vec3(0.,y,0.); vF=aP.w+y; gl_Position=uVP*vec4(vP,1.); }`

/** combien de coques l'eau connaît : elle s'y brise, et les reflète */
export const COQUES_MAX = 7

/** trois eaux, trois programmes : 0 la mer, 1 l'eau d'un fossé, 2 un fleuve. Réunies, chacune payait le chemin des deux autres : un tiers de plus */
const fsEau = (dort: 0 | 1 | 2) => /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vP; in float vF; out vec4 o;
uniform vec3 uOeil; uniform float uT, uBrume;
uniform vec3 uAmbHaut; uniform int uNbFeux; uniform vec4 uFeux[24]; const int DORT=${dort};
uniform float uQuai; uniform int uNbCoques; uniform vec4 uCoques[${COQUES_MAX}]; uniform vec3 uBaux[${COQUES_MAX}]; // x, z, lacet, demi-longueur ; demi-largeur à l'eau, hauteur du bord, 1 s'il fait route
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${TOITS}
const vec2 VENTS[8]=vec2[8](vec2(.68,-.73),vec2(.95,-.31),vec2(.2,-.98),vec2(.99,.12),vec2(-.35,-.94),vec2(.55,-.84),vec2(.86,.51),vec2(-.7,-.71));
/** huit trains de vagues, chacun bousculé par les précédents. px : l'emprise d'un pixel sur l'eau ; ce qui passe dessous ne se dessine plus, mais ternit le miroir.
 *  rend la hauteur, les deux pentes, et la part perdue */
vec4 vagues(vec2 p, float px){
  float f=.5, a=1., v=.85, h=0., w=0., perdu=0.; vec2 g=vec2(0.); int n=uQualite<1?5:8;
  for(int i=0;i<n;i++){ vec2 d=VENTS[i]; float x=dot(p,d)*f-uT*v+float(i)*1.7, e=exp(sin(x)-1.), c=e*cos(x)*a, net=clamp((2.3-f*px)*.8,0.,1.), q=f*a;
    g+=d*(c*f*net); p-=d*c*.3; h+=e*a*net; w+=a; perdu+=(1.-net*net)*q*q*.12; f*=1.6; a*=.69; v*=1.28; }
  return vec4(h/w,g/w,perdu/(w*w)); }
/** la dentelle que laisse une lame : des mailles qui s'ouvrent */
float dentelle(vec2 p){ float a=abs(bruit(p*1.9)*2.-1.), b=abs(bruit(p*4.3+11.)*2.-1.), c=abs(bruit(p*9.7+5.)*2.-1.); return smoothstep(.42,.98,1.-a*.42-b*.34-c*.3); }
// k : finesse et force du reflet, lueur autour
vec3 braises(vec3 V, vec3 N, vec3 k){ vec3 c=vec3(0); if(uNuit<=0.) return c; // en plein jour, aucun feu ne se mire
  for(int i=0;i<uNbFeux;i++){ vec3 d=uFeux[i].xyz-vP; float q2=dot(d,d); if(q2>700.) continue;
    vec3 r=normalize(reflect(-V,N)); c+=vec3(1.,.5,.18)*uNuit*(pow(max(dot(r,normalize(d)),0.),k.x)*k.y/(3.+q2*.12)+k.z/(q2+4.)); }
  return c; }
float ride(vec2 p){ return bruit(p*1.5+vec2(uT*.11,-uT*.07))*.6+bruit(p*3.7+vec2(-uT*.13,uT*.16))*.28+bruit(p*8.3+uT*.21)*.12; }
/** l'eau qui dort au pied des murs : verte, trouble, presque lisse ; le quai et le rempart s'y assombrissent */
vec4 dormante(vec3 V, float dist){
  vec2 p=vP.xz; float e=.05+dist*.003, k=.075/(1.+dist*.03), h=ride(p);
  vec3 N=normalize(vec3(-(ride(p+vec2(e,0))-h)/e*k,1.,-(ride(p+vec2(0,e))-h)/e*k));
  float s=ombre(vP+vec3(N.x,0.,N.z)*.2,vec3(0,1,0)), pr=1.-exp(-max(vF,0.)*2.4);
  vec3 ec=uSoleilCol*max(uSoleil.y,.06)*(.3+.7*s)+uAmbHaut;
  // la vase et les cailloux près des bords, puis le vert qui s'épaissit ; des lentilles par plaques, le long des quais
  vec3 c=mix(vec3(.135,.125,.066)*(.6+.8*bruit(p*2.6)),vec3(.027,.054,.026)*(.8+.4*bruit(p*.45)),pr)*ec*.62;
  float al=smoothstep(.56,.74,bruit(p*.55+7.)*.65+bruit(p*3.1)*.35)*smoothstep(.95,.35,vF); c=mix(c,vec3(.085,.125,.034)*ec*.6*(.75+.5*bruit(p*9.)),al*.7);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; float mur=0., t=.45;
  int n=uQualite<1?4:8; for(int i=0;i<n;i++){ vec3 q=vP+R*t; if(max(abs(q.x),abs(q.z))<TOITS_U*.49) mur=max(mur,smoothstep(-.25,.35,textureLod(uToits,enToits(q.xz),0.).r-q.y)); t*=uQualite<1?2.3:1.55; }
  vec3 pierre=vec3(.21,.165,.105)*(uAmbHaut*.55+uSoleilCol*.10);
  float fr=(.035+.8*pow(1.-max(dot(N,V),0.),4.))*(1.-al*.75);
  c=mix(c,mix(cielBase(R)*vec3(.5,.58,.46),pierre,mur),fr);
  c+=uSoleilCol*pow(max(dot(N,normalize(uSoleil+V)),0.),700.)*1.6*s*(1.-mur)*(1.-uCouvert*.9)*(1.-al);
  return vec4(c+braises(V,N,vec3(420.,2.6,.06)),mix(.5,.97,smoothstep(0.,.75,vF)));
}
/** l'eau vive du Scamandre : des graviers blonds au bord, le vert des fonds, et tout le ciel par-dessus */
vec4 vive(vec3 V, float dist){
  vec2 p=vP.xz; float e=.06+dist*.003, k=.11/(1.+dist*.018), h=ride(p*.8); vec3 N=normalize(vec3(-(ride((p+vec2(e,0))*.8)-h)/e*k,1.,-(ride((p+vec2(0,e))*.8)-h)/e*k));
  float s=ombre(vP,vec3(0,1,0)), pr=1.-exp(-max(vF,0.)*1.9); vec3 ec=uSoleilCol*max(uSoleil.y,.06)*(.4+.6*s)+uAmbHaut;
  vec3 c=mix(vec3(.3,.26,.16),vec3(.035,.17,.15),pr)*(.8+.4*bruit(p*.6))*ec*.75; vec3 R=reflect(-V,N); R.y=abs(R.y)+.02;
  c=mix(c,cielBase(R)*1.08,.16+.84*pow(1.-max(dot(N,V),0.),4.)); c+=uSoleilCol*pow(max(dot(N,normalize(uSoleil+V)),0.),160.)*2.6*s*(1.-uCouvert*.9);
  return vec4(c,mix(.25,.97,smoothstep(0.,.5,vF)));
}
void main(){
  if(vF<-.02) discard;
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec2 p=vP.xz;
  if(DORT==2){ vec4 d=vive(V,dist); o=vec4(serrer(voiler(d.rgb,V,dist,uBrume)),d.a); return; }
  if(DORT==1){ vec4 d=dormante(V,dist); o=vec4(serrer(voiler(d.rgb,V,dist,uBrume)),d.a); return; }
  // ── la surface : les risées la foncent par plaques, la côte la calme
  float px=dist*.0009/max(V.y,.02), ris=smoothstep(.32,.7,bruit(p*.038+vec2(uT*.025,-uT*.02))*.6+bruit(p*.011+7.)*.4);
  float force=mix(.3,.64,ris)*mix(.35,1.,smoothstep(.1,3.,vF)); vec4 v=vagues(p,px); vec2 n=v.yz*force; float s2=.0026+v.w*force*force;
  n+=(vec2(bruit(p*10.7+vec2(uT*.7,-uT*.5)),bruit(p*10.7+vec2(37.-uT*.6,19.+uT*.8)))-.5)*.36*clamp(1.-px*6.,0.,1.)*(.45+.55*ris);
  // ── le ressac : des lames qui montent au rivage, raides devant, et leur dentelle derrière
  float peu=smoothstep(1.3,.12,vF), u=vF*1.25+uT*.17+(bruit(p*.13)-.5)*1.6, c=fract(u), large=smoothstep(.22,.62,bruit(p*.19+floor(u)*5.3));
  n+=vec2(-.684,.729)*(smoothstep(0.,.03,c)*smoothstep(.12,.05,c)*.3-exp(-c*4.)*.12)*peu*large;
  float couv=smoothstep(0.,.06,c)*exp(-c*3.6)*peu*large*1.15+smoothstep(-.02,.015,vF)*smoothstep(.13,.02,vF)*.7+smoothstep(.55,0.,vF)*.22;
  // ── ce qui trempe dans l'eau : quais, môle, rochers ; la houle y claque
  bool pres=vF<9.&&max(abs(p.x),abs(p.y))<84.; float bat=.55+.45*sin(uT*.9+p.x*.3+p.y*.2+.8), mur=0., mur2=0.;
  if(pres) for(int i=0;i<4;i++){ vec2 d=i<2?vec2(.73,.684):vec2(-.684,.73); d*=(i&1)==0?1.:-1.;
    mur+=smoothstep(-5.,-1.,textureLod(uToits,enToits(p+d*.17),0.).r); mur2+=smoothstep(-5.,-1.,textureLod(uToits,enToits(p+d*.5),0.).r); }
  couv+=(min(mur,1.4)*.52+min(mur2,1.6)*.2)*bat*(.35+.65*uQuai);
  // les moutons, au large et sous les risées seulement
  couv+=smoothstep(.6,.86,v.x)*smoothstep(.7,1.,ris)*smoothstep(3.,7.,vF)*.55;
  vec3 N=normalize(vec3(-n.x,1.,-n.y)); vec3 R=reflect(-V,N); R=normalize(vec3(R.x,abs(R.y)+sqrt(s2)*.7,R.z));
  // ── les coques : l'eau s'y brise, et leur flanc s'y mire
  float bord=0.; vec3 flanc=vec3(0.);
  for(int i=0;i<uNbCoques;i++){ vec4 q=uCoques[i]; vec3 b=uBaux[i]; vec2 e=p-q.xy; if(dot(e,e)>q.w*q.w*(b.z>.5?30.:5.)+14.) continue;
    float cs=cos(q.z), sn=sin(q.z); vec2 k=1./vec2(b.x,q.w), l=vec2(e.x*cs-e.y*sn,e.x*sn+e.y*cs)*k, r=vec2(R.x*cs-R.z*sn,R.x*sn+R.z*cs)*k; float m=length(l), sd=m*(m-1.)/max(length(l*k),.01);
    couv+=(smoothstep(.12,.02,sd)*.75+smoothstep(.6,.05,sd)*.38)*(b.z>.5?1.4:bat);
    if(b.z>.5){ float ar=.7-l.y, ev=.7+max(ar,0.)*1.1; couv+=step(0.,ar)*(smoothstep(.8,.0,abs(abs(l.x)-ev))*exp(-ar*.7)*.75+smoothstep(1.1,.2,abs(l.x))*exp(-ar*.45)*.5); }
    float A=dot(r,r), B=dot(l,r), D=B*B-A*(m*m-1.); if(m>1.&&B<0.&&D>0.){ float y=R.y*(-B-sqrt(D))/A, z=smoothstep(b.y*1.15,b.y*.8,y); if(z>bord){ bord=z; flanc=mix(vec3(.022,.016,.012),i%2==0?vec3(.2,.05,.025):vec3(.03,.075,.13),smoothstep(.42,.6,y/b.y)); } } }
  // ── la lumière
  float s=ombre(vP+vec3(n.x,0.,n.y)*1.6,vec3(0,1,0)); vec3 ec=uSoleilCol*max(uSoleil.y,.06)*(.62+.38*s)+uAmbHaut; // l'ombre d'un mât se brise sur la houle, et la lumière passe dessous
  float nv=max(dot(N,V),0.), fr=.02+.98*pow(1.-nv,5.*exp(-2.7*sqrt(s2)))/(1.+16.*pow(s2,.75));
  // le ciel, ses nuages, et ce qui se dresse au bord
  vec3 ciel=cielBase(R); ciel=mix(ciel,uHorizon*.7+uSoleilCol*.13,smoothstep(uNues.y-.03,uNues.y+.22,masse(R.xz/(R.y+.12)*1.45+vec2(uNues.x,0.)))*.5*(1.-uNuit));
  if(pres&&uQualite>0){ float m=0., t=.45+.3*bruit(p*7.); for(int i=0;i<6;i++){ vec3 q=vP+R*t; if(max(abs(q.x),abs(q.z))<TOITS_U*.49) m=max(m,smoothstep(-.4,.5,textureLod(uToits,enToits(q.xz),0.).r-q.y)*smoothstep(10.,2.,t)); t*=1.7; } ciel=mix(ciel,vec3(.23,.185,.12)*(uAmbHaut*.6+uSoleilCol*.12),m*.9); }
  ciel=mix(ciel,flanc*(uAmbHaut*1.1+uSoleilCol*.16),bord*.92);
  // l'eau même : verte sur le sable, bleue passé l'herbier, presque noire au large ; la crête laisse filtrer le jour
  float herbier=smoothstep(.47,.6,fbm(p*.075+21.))*smoothstep(.7,1.7,vF)*smoothstep(7.5,3.5,vF);
  vec3 eau=mix(mix(vec3(.085,.33,.29),vec3(.014,.135,.185),smoothstep(.3,2.4,vF)),vec3(.0045,.034,.088),smoothstep(1.6,6.5,vF+(bruit(p*.05)-.5)*1.5));
  eau=mix(eau,vec3(.008,.05,.055),herbier*.62)*mix(1.12,.84,ris); eau+=vec3(.012,.085,.075)*v.x*v.x*(.45+1.6*pow(max(dot(-V,uSoleil),0.),3.))*mix(1.,.45,smoothstep(1.,6.,vF));
  // le chemin du regard sous l'eau : le fond plonge vers le large, un rayon rasant ne le rejoint jamais ; sans cela le pied des quais paraîtrait en plein jour
  float vy=max(V.y,.1), pf=max(vF,0.), lg=pf/vy; if(max(abs(p.x),abs(p.y))<74.) for(int i=0;i<2;i++) lg=clamp(pf/max(vy-(vP.y-textureLod(uToits,enToits(p-V.xz*lg),0.).b-pf)/max(lg,.05),.03),lg*.5,9.);
  float T=exp(-lg*.56-pf*.5);
  // s'il bute sur un quai, c'est le sable amassé à son pied qu'on devine : la pierre à l'ombre y découperait un pan noir
  float pied=pres?uQuai*smoothstep(-.6,-.45,textureLod(uToits,enToits(p-V.xz*lg),0.).r):0.;
  vec3 S=(1.-fr)*((1.-T)*eau*ec*.62+T*pied*vec3(.74,.42,.26)*(uSoleilCol*max(uSoleil.y,.06)*.75+uAmbHaut))+fr*ciel;
  // les réseaux de lumière qui courent sur le fond
  float ca=pow(1.-abs(bruit(p*1.7+n*1.5+uT*.22)*2.-1.),7.)+pow(1.-abs(bruit(p*2.5-uT*.19+9.)*2.-1.),7.); S+=(1.-fr)*T*(1.-T)*ca*uSoleilCol*s*vec3(.05,.075,.05)*max(uSoleil.y,.1);
  // le chemin du soleil : large quand l'eau est loin, éclats détachés quand elle est près
  vec3 H=normalize(uSoleil+V); float nh=max(dot(N,H),.05), t2=(1.-nh*nh)/(nh*nh), G=exp(-t2/(2.*s2))/(6.283*s2*nh*nh*nh*nh);
  vec3 ec2=uSoleilCol*min((.02+.98*pow(1.-max(dot(H,V),0.),5.))*G*.25/max(nv,.2),1.9)*s*(1.-uCouvert*.9); S+=ec2;
  float A=1.-(1.-fr)*T*(1.-pied); A=max(A,min(max(ec2.r,ec2.g),1.));
  // ── l'écume
  float d=dentelle(p*mix(1.,.6,smoothstep(20.,60.,dist))+n*.6), ec1=couv>.02?smoothstep(1.-couv,1.16-couv*.9,d)*min(couv*2.4,1.):0.; ec1=mix(ec1,clamp(couv*.7,0.,.75),smoothstep(.05,.2,px));
  S=mix(S,vec3(.88,.93,.92)*ec*.62,ec1*.94); A=mix(A,1.,ec1*.94);
  S+=braises(V,N,vec3(70.,6.,.25))*(1.-ec1);
  A=clamp(A*smoothstep(-.02,.03,vF),.004,1.); o=vec4(serrer(voiler(S/max(A,.12),V,dist,uBrume)),A);
}`
export const FS_EAU = fsEau(0)
export const FS_DOUVE = fsEau(1)
export const FS_FLEUVE = fsEau(2)

/** particules : fumées, poussières, étincelles - des disques bruités face à l'œil */
export const VS_PART = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP;   // xyz, taille
layout(location=1) in vec4 aC;   // rvb, opacité
layout(location=2) in float aG;
uniform mat4 uVP; uniform vec3 uDroite, uHautCam; uniform float uT; out vec2 vQ; out vec2 vB; out vec4 vC; out float vG;
void main(){ vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vQ=c; vC=aC; vG=aG;
  // chaque bouffée tourne à sa façon ; la colonne entière ondule, d'autant plus qu'elle s'est élargie
  float a=aG*37.+uT*(fract(aG*9.7)-.5)*.5; vB=mat2(cos(a),-sin(a),sin(a),cos(a))*c;
  vec3 P=aP.xyz; if(aG>0.){ float k=.42*smoothstep(.3,1.9,aP.w), y=P.y+(P.x+P.z)*.13; P.xz+=k*vec2(sin(y*.62-uT*.8)+.5*sin(y*1.41-uT*1.5),sin(y*.8-uT*.6+2.)); }
  gl_Position=uVP*vec4(P+(uDroite*c.x+uHautCam*c.y)*aP.w,1.); }`
export const FS_PART = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; in vec2 vB; in vec4 vC; in float vG; out vec4 o; uniform vec3 uLum, uSol; uniform vec2 uCote; // ce que le ciel, puis le soleil, donnent à la fumée, et de quel côté de l'image il se tient
${BRUIT}
${PLAGE}
void main(){ float r=length(vQ); if(r>1.) discard; bool vif=vG<0.;
  // la fumée se déchire par le bord et s'éclaire par la tranche ; son dessous reste dans l'ombre
  float n=fbm(vB*1.5+vG*31.), m=vif?pow(1.-r,1.4):smoothstep(.12,.95,(1.-r)*1.25+(n-.5)*1.5)*(.45+n);
  vec3 lu=uLum*(.8+.25*vQ.y)+uSol*clamp(.45+.6*dot(vQ,uCote)+(n-.5)*.8,0.,1.);
  o=vec4(serrer(vC.rgb*(vif?vec3(1.):lu)),clamp(vC.a*m,0.,1.)); }`

/**
 * Ce qui tombe ou flotte : un cube de gouttes qui suit la caméra, sans une donnée
 * en mémoire. 0 la pluie, 1 la neige, 2 la poussière d'or des contre-jours, 3 les
 * feuilles de l'automne.
 */
export const VS_METEO = /* glsl */ `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uOeil, uDroite, uSoleil; uniform float uT, uType; out float vA; out vec2 vQ; out vec3 vT;
${TOITS}
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ int id=gl_VertexID/6; int c=gl_VertexID%6; float i=float(id);
  vec2 q=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1))[c];
  vec3 B=uType<.5?vec3(34.,24.,34.):uType<1.5?vec3(30.,20.,30.):uType<2.5?vec3(20.,7.,20.):vec3(28.,11.,28.); vec3 p=vec3(h(i+.1),h(i+.37),h(i+.71))*B;
  float v=uType<.5?26.+8.*h(i):uType<1.5?1.3+h(i):uType<2.5?.03+.05*h(i):.45+.5*h(i); p.y-=uT*v; p.x+=uT*(uType<.5?3.:uType<1.5?.7:uType<2.5?.12:.55);
  if(uType>.5) p.xz+=vec2(sin(uT*.9+i),cos(uT*.7+i*1.3))*(uType>2.5?.9:.5);
  if(uType>1.5&&uType<2.5) p.y+=sin(uT*.5+i*2.1)*.35;
  p=mod(p-uOeil,B)-B*.5+uOeil; vT=vec3(1.);
  float d=length(p-uOeil); vA=smoothstep(17.,9.,d)*smoothstep(2.5,6.,d); vQ=q;
  if(uType<.5) p+=uDroite*q.x*.0045+vec3(.12,1.,0.)*q.y*.5;
  else if(uType<1.5) p+=(uDroite*q.x+vec3(0,1,0)*(q.y*2.-1.))*(.013+.019*h(i+5.));
  else if(uType<2.5){
    // un grain ne se voit que là où le soleil le frappe, et quand on regarde vers lui ; le relevé des toits dit quels murs l'en privent
    // (la carte d'ombre le dirait mieux, mais lue d'un shader de sommets elle fait tomber le contexte sous Direct3D)
    float s=1., t=.8; for(int k=0;k<6;k++){ vec3 e=p+uSoleil*t; if(max(abs(e.x),abs(e.z))<TOITS_U*.49) s=min(s,smoothstep(.3,-.3,textureLod(uToits,enToits(e.xz),0.).r-e.y)); t*=1.9; }
    vA=smoothstep(9.8,6.,d)*smoothstep(1.4,3.,d)*s*(.06+pow(max(dot(normalize(p-uOeil),uSoleil),0.),3.))*(.5+.5*sin(uT*(.6+h(i+2.))+i*3.));
    p+=(uDroite*q.x+vec3(0,1,0)*(q.y*2.-1.))*max(.004+.005*h(i+5.),d*.0011);
  } else {
    // elle tourne sur elle-même en tombant, et montre tantôt son plat, tantôt sa tranche
    vA=smoothstep(13.5,10.,d)*smoothstep(1.2,2.4,d); float a=uT*(1.1+2.*h(i+3.))+i, b=uT*(.8+1.5*h(i+4.))+i*2.; vec3 u=normalize(vec3(cos(a),sin(b)*.8,sin(a))), w=normalize(cross(u,vec3(sin(b),.4,cos(a))));
    p+=(u*q.x*.5+w*(q.y*2.-1.))*(.028+.022*h(i+5.)); vT=mix(vec3(.5,.13,.03),vec3(.62,.36,.07),h(i+6.))*(.65+.6*abs(w.y)); }
  gl_Position=uVP*vec4(p,1.); }`
const fsMeteo = (net: boolean) => /* glsl */ `#version 300 es
precision highp float; in float vA; in vec2 vQ; in vec3 vT; uniform float uType; uniform vec3 uLum; out vec4 o;
${PLAGE}
${net ? `${PELLICULE}
uniform sampler2D uProf; uniform vec4 uTirage; // la profondeur de la scène ; la définition de l'écran, l'exposition, les rais dorés` : ''}
void main(){ float a=vA;${net ? ' if(gl_FragCoord.z>textureLod(uProf,gl_FragCoord.xy/uTirage.xy,0.).r) discard;' : ''} vec2 q=vec2(vQ.x,vQ.y*2.-1.); float r=length(q);
  if(uType>2.5){ float w=(1.-q.y*q.y)*(.8+.25*q.y); a*=smoothstep(w,w-.18,abs(q.x)); if(a<.02) discard; o=vec4(serrer(uLum*vT*(1.-.35*smoothstep(.12,.0,abs(q.x)))),a); }
  else if(uType>1.5) o=vec4(serrer(uLum*3.2),a*smoothstep(1.,.1,r));
  else if(uType>.5) o=vec4(serrer(uLum*1.5),a*smoothstep(1.,.3,r)*.9);
  else o=vec4(serrer(uLum*1.15),a*.2);${net ? ' o=vec4(pellicule(ouvrir(o.rgb)*uTirage.z*mix(vec3(1.),vec3(1.05,1.,.86),uTirage.w)),o.a*(uType<.5?1.35:1.));' : ''} }`
export const FS_METEO = fsMeteo(false)
/** la même averse, tombée sur l'image finie : à la finesse de l'écran, et sans que l'image qui s'accumule ne l'efface */
export const FS_METEO_NET = fsMeteo(true)

export const VS_ECLAIR = /* glsl */ `#version 300 es
precision highp float; layout(location=0) in vec4 aP; uniform mat4 uVP; out float vA; out float vU; void main(){ vA=aP.w; int c=gl_VertexID%6; vU=c==1||c>3?-1.:1.; gl_Position=uVP*vec4(aP.xyz,1.); }`
/** un cœur blanc dans sa gaine de lumière ; une intensité négative le fait d'or */
export const FS_ECLAIR = /* glsl */ `#version 300 es
precision highp float; in float vA; in float vU; out vec4 o;
${PLAGE}
void main(){ float f=abs(vA), u=min(abs(vU),1.), c=smoothstep(.24,.08,u), h=pow(1.-u,2.6); vec3 t=vA<0.?vec3(1.,.66,.24):vec3(.5,.62,1.);
  o=vec4(serrer(mix(t*5.,vA<0.?vec3(1.,.72,.3)*4.:vec3(1.,.97,.95)*11.,c)*(.3+.7*f)),clamp((c+h*.55)*f*1.4,0.,1.)); }`

/** occlusion ambiante en espace écran, à demi-résolution */
export const FS_SSAO = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uProf; uniform mat4 uInvP; uniform mat4 uP;
// l'inverse d'une perspective est presque vide : on n'en calcule que ce qui compte
vec3 pos(vec2 q){ float z=textureLod(uProf,q,0.).r*2.-1.; return vec3((q*2.-1.)*vec2(uInvP[0][0],uInvP[1][1]),uInvP[3][2])/(uInvP[2][3]*z+uInvP[3][3]); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 P=pos(vQ); if(-P.z>220.){ o=vec4(1.,1.,.5,1); return; }
  vec2 t=1./vec2(textureSize(uProf,0));
  vec3 a=pos(vQ+vec2(t.x,0))-P, a2=P-pos(vQ-vec2(t.x,0)); vec3 b=pos(vQ+vec2(0,t.y))-P, b2=P-pos(vQ-vec2(0,t.y));
  vec3 N=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
  // deux portées d'un coup : le contact au centre de la spirale, le volume à son bord
  float R=clamp(-P.z*.035,.7,2.6), s=0., an=h21(gl_FragCoord.xy)*6.283; vec2 d=vec2(cos(an),sin(an)), k=vec2(uP[0][0],uP[1][1])/(-P.z)*.5;
  // d'un pas au suivant la spirale tourne de l'angle d'or : on la tourne, sans repasser par le sinus
  for(int i=0;i<16;i++,d=mat2(-.73736,.67549,-.67549,-.73736)*d){ float f=(float(i)+.6)/16.; f*=f;
    vec3 v=pos(vQ+d*(f*R+.03)*k)-P; float l=dot(v,v); s+=max(0.,dot(v,N)+.0015*P.z)/(sqrt(l)+.02)*smoothstep(R*R*1.6,0.,l); }
  o=vec4(pow(clamp(1.-s/16.*1.9,0.,1.),1.25),-P.z/300.,0.,1.);
}`
export const FS_FLOU = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec2 c=textureLod(uA,vQ,0.).rg; float s=c.r*.3, w=.3, p=600./(1.+c.g*60.);
  for(int i=1;i<4;i++){ float f=exp(-float(i*i)*.14)*.3; vec2 d=uDir*float(i), a=textureLod(uA,vQ-d,0.).rg, b=textureLod(uA,vQ+d,0.).rg, k=f*exp(-abs(vec2(a.g,b.g)-c.g)*p); s+=dot(vec2(a.r,b.r),k); w+=k.x+k.y; }
  o=vec4(s/w,c.g,0.,1.); }`
export const FS_SEUIL = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uSeuil;
${PLAGE}
void main(){ vec2 t=1./vec2(textureSize(uA,0)); vec4 c=vec4(0);
  // -1 : l'image compressée s'ouvre ; 0 : simple réduction, l'éclat va dans l'alpha ; au-dessus, le seuil des éclats
  for(int i=0;i<4;i++){ vec3 s=texture(uA,vQ+(vec2(i&1,i>>1)*2.-1.)*t).rgb; if(uSeuil<0.) s=ouvrir(s); s=min(s,vec3(12.)); float l=max(s.r,max(s.g,s.b)), k=smoothstep(uSeuil,uSeuil*2.4,l); c+=uSeuil>0.?vec4(s*k,1.):vec4(s,l*smoothstep(1.2,3.2,l)); }
  o=c*.25; }`
/**
 * Une cloche de neuf points, floutée `n` fois : deux passages d'une petite cloche valent un passage de leur produit,
 * et chaque passage de moins épargne à une puce de téléphone de ranger puis de reprendre une image.
 */
export function cloche(n: number): [ecart: number, poids: number][] {
  const une = [0.0703 * 0.23, 0.0703 * 0.77, 0.316 * 0.385, 0.316 * 0.615]
  const petite = [...une, 0.227, ...[...une].reverse()]
  let l = [1]
  for (let k = 0; k < n; k++) l = Array.from({ length: l.length + 8 }, (_, i) => petite.reduce((s, p, j) => s + p * (l[i - j] ?? 0), 0))
  const c = l.length >> 1
  // la carte sait moyenner deux points voisins : une lecture entre eux, au bon endroit, en vaut deux
  const r: [number, number][] = [[0, l[c]]]
  for (let i = 1; i <= c; i += 2) {
    const [a, b] = [l[c + i], l[c + i + 1] ?? 0]
    r.push([i + b / (a + b), a + b])
  }
  return r
}
export const fsFlouG = (n: number): string => /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
vec4 deux(float e){ return textureLod(uA,vQ+uDir*e,0.)+textureLod(uA,vQ-uDir*e,0.); }
void main(){ o=${cloche(n).map(([e, p]) => (e ? `deux(${e.toFixed(5)})*${p.toFixed(6)}` : `textureLod(uA,vQ,0.)*${p.toFixed(6)}`)).join('+')}; }`

/** le flou que mérite une profondeur : à vingt-cinq mètres tout est encore net */
const NETTETE = /* glsl */ `float flouDe(float z, float zl){ return z>.99999?0.:max(smoothstep(28.,160.,zl)*.55,smoothstep(1.5,.5,zl)*.8); }`
/**
 * La source du flou : l'image réduite, où chaque point ne pèse que s'il est
 * flou lui-même. Le manteau du chef ne bave donc pas sur la colline derrière lui.
 */
export const FS_CHAMP = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA, uProf; uniform vec2 uPlans;
${NETTETE}
void main(){ vec2 t=1.6/vec2(textureSize(uA,0)); vec4 s=vec4(0.);
  for(int i=0;i<9;i++){ vec2 q=vQ+t*vec2(float(i%3)-1.,float(i/3)-1.); float z=textureLod(uProf,q,0.).r, w=flouDe(z,uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x))); s+=vec4(textureLod(uA,q,0.).rgb,1.)*w; }
  o=s/9.; }`

/**
 * Les rais : du point regardé vers le soleil, on compte les trouées par où il
 * passe, entre les branches, les merlons, les nuages. Seul compte ce qui
 * l'entoure de près : un ciel grand ouvert ne voile pas l'image.
 */
export const FS_RAIS = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uProf, uNuees; uniform vec3 uAstreEcran; // x, y, largeur sur hauteur
void main(){ vec2 d=(uAstreEcran.xy-vQ)/26., p=vQ+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float s=0.;
  for(int i=0;i<26;i++){ vec2 a=(p-uAstreEcran.xy)*vec2(uAstreEcran.z,1.); s+=step(.99999,textureLod(uProf,p,0.).r)*textureLod(uNuees,p,0.).a*exp(-dot(a,a)*26.)*(1.-float(i)/34.); p+=d; }
  vec2 l=(vQ-uAstreEcran.xy)*vec2(uAstreEcran.z,1.); o=vec4(s/26.*exp(-length(l)*1.5)); }`

/**
 * LES REPÈRES. Chaque édifice que l'on veut nommer se dessine à part, en silhouette : son numéro, et
 * à quelle distance il se tient. Le tirage en tire un liseré de sa couleur (voir cerne, plus bas).
 */
export const REPERES_MAX = 12
export const FS_REPERE = /* glsl */ `#version 300 es
precision highp float; in vec3 vP; flat in int vMat; uniform vec4 uMod; uniform vec3 uOeil, uAxe; uniform float uRang; out vec4 o;
void main(){ if(vP.y>uMod.y||vMat==10||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard;
  o=vec4(uRang/255.,log2(max(dot(vP-uOeil,uAxe),1.))/9.,0.,1.); }`
/**
 * Autour de chaque pixel, deux cercles de huit voisins : s'il en est d'une silhouette dont il n'est pas, il est
 * sur son bord ; ce qui passe devant le garde pour soi. Un filet d'ivoire tout contre l'édifice, sa couleur
 * autour : seule, la couleur de la forge se perdait parmi les tuiles, et celle des bûcherons dans l'herbe.
 */
const CERNE = /* glsl */ `
uniform sampler2D uSilhouettes; uniform vec4 uReperes[${REPERES_MAX}]; uniform vec2 uTrait;
int rangEn(vec2 q){ return int(texture(uSilhouettes,q).r*255.+.5); }
vec3 cerne(vec3 c, float zl){
  int ici=rangEn(vQ); vec4 s=vec4(0.); float pres=0., loin=0.;
  for(int i=0;i<16;i++){ float a=float(i)*.7854+(i<8?0.:.3927); vec2 v=texture(uSilhouettes,vQ+vec2(cos(a),sin(a))*uTrait*(i<8?1.:2.5)).rg; int k=int(v.r*255.+.5);
    // le liseré est celui de l'édifice, pas de l'homme ou de l'arbre qui le cache
    if(k>0&&k!=ici&&zl>exp2(v.g*9.)*.93-.6){ s+=vec4(uReperes[k-1].rgb,1.)*uReperes[k-1].a; if(i<8) pres+=.125; else loin+=.125; } }
  if(ici>0){ vec4 e=uReperes[ici-1]; float v=texture(uSilhouettes,vQ).g; if(zl>exp2(v*9.)*.93-.6) c=mix(c,e.rgb*(.35+.65*dot(c,vec3(.3,.59,.11))+.14),.2*e.a); }
  if(s.a<=0.) return c;
  // une corde, un pot isolé ne font pas un bord : il faut plusieurs voisins d'accord ; s'ils le sont presque tous, ce n'est qu'un jour entre deux poteaux
  float jour=1.-smoothstep(.72,.9,loin), force=s.a/((pres+loin)*8.); vec3 t=mix(s.rgb/s.a,vec3(1.,.95,.82),smoothstep(.08,.3,pres));
  return mix(c,t,smoothstep(.08,.26,max(pres,loin))*jour*min(1.,force*1.1)); }`
/** `cerne` : avec le liseré de l'édifice que l'on touche. Sans lui, un programme à part : ses trente lectures se payaient même quand rien n'était à cerner, plus de la moitié de la passe */
const fsFinal = (cerne: boolean) => /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uAO, uB1, uB2, uProf, uFlou, uRais; uniform vec2 uChamp, uPlans; uniform float uRayons, uExpo, uT, uNuit, uForceAO, uHalo, uPique, uGrain; uniform vec3 uTeinte;
${PLAGE}
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
${NETTETE}
${cerne ? CERNE : ''}
${PELLICULE}
${ETALONNER}
void main(){
  // un soupçon de piqué, borné par les voisins : la netteté sans liseré
  vec2 t=1./vec2(textureSize(uA,0)); vec4 m4=texture(uA,vQ); vec3 m=m4.rgb;
  vec3 a1=texture(uA,vQ+vec2(t.x,0)).rgb, a2=texture(uA,vQ-vec2(t.x,0)).rgb, a3=texture(uA,vQ+vec2(0,t.y)).rgb, a4=texture(uA,vQ-vec2(0,t.y)).rgb;
  vec3 mi=min(m,min(min(a1,a2),min(a3,a4))), ma=max(m,max(max(a1,a2),max(a3,a4))); m=clamp(m+(m-(a1+a2+a3+a4)*.25)*uPique,mi,ma);
  vec3 c=ouvrir(m); vec4 a=texture(uAO,vQ);
  // l'occlusion mord l'ombre plus que le plein soleil
  float clair=smoothstep(.25,1.6,dot(c,vec3(.3,.59,.11))*uExpo); float k=exp(-a.g*2.2)*uForceAO;
  c*=mix(vec3(1),mix(vec3(.2,.16,.14),vec3(1),mix(a.r,1.,clair*.4)),k); // au fond d'un creux la lumière a rebondi plusieurs fois : elle en sort brune, jamais noire c*=1.+(a.b-.5)*.5*k*exp(-a.g*9.);
  // le lointain se fond, le nez dans l'herbe aussi ; le ciel, lui, est déjà assez mou
  float z=texture(uProf,vQ).r, zl=uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x)); vec4 fl=texture(uFlou,vQ);
  c=mix(c,fl.rgb/max(fl.a,.01),uChamp.x*flouDe(z,zl)*smoothstep(.01,.12,fl.a));
  // la clarté : chaque plage se détache un peu de ce qui l'entoure de loin ; bornée, elle ne cerne personne
  vec4 large=texture(uB2,vQ); float lp=dot(c,vec3(.3,.59,.11)), lg=dot(large.rgb,vec3(.3,.59,.11));
  c*=mix(1.,exp2(clamp(log2((lp+.02)/(lg+.02)),-1.3,1.3)*.13),uHalo);
  // le halo de l'objectif : serré autour des éclats, large et léger au-delà ; il s'ajoute, il ne voile pas
  c+=(texture(uB1,vQ).rgb*(.11+.05*uChamp.y)+large.rgb/(lg+.02)*large.a*(.1+.12*uChamp.y))*uHalo;
  // les rais emplissent l'air : plus il y en a jusqu'à la chose, plus ils se voient
  c+=uTeinte*texture(uRais,vQ).r*uRayons*mix(.25,1.,smoothstep(2.,35.,zl));
  c=pellicule(c*uExpo*2.6*mix(vec3(1.),vec3(1.05,1.,.86),uChamp.y));
  c=etalonner(c,vQ);
  ${cerne ? 'c=cerne(c,zl);' : ''}
  if(uGrain>0.) c+=(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.; // une image à agrandir reçoit son grain ensuite
  o=vec4(c,uGrain>0.?1.:m4.a);
}`
export const FS_FINAL = fsFinal(false)
export const FS_FINAL_CERNE = fsFinal(true)
