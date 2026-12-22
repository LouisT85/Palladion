import { DEPLACEMENT } from './animation'
import { ETENDUE, GLSL_COUCHES } from './matieres'
import { MAT } from './maillage'
import { OCTETS } from './octets'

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

/** ciel analytique, partagé par le fond, la brume et les reflets de l'eau */
export const CIEL = /* glsl */ `
uniform vec3 uSoleil;      // direction de l'astre qui éclaire
uniform vec3 uSoleilCol;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNuit;
uniform float uCouvert;    // 0 ciel clair → 1 plafond bas
vec3 cielBase(vec3 d){
  float h=clamp(d.y,0.,1.);
  vec3 c=mix(uHorizon,uZenith,1.-pow(1.-h,4.6));
  float s=max(dot(d,uSoleil),0.);
  c+=uSoleilCol*(pow(s,4.)*.045+pow(s,40.)*.14)*(1.-uCouvert*.8)*(1.-uNuit*.75);
  return c;
}
// la brume prend la couleur du ciel, et s'embrase vers le soleil
vec3 voiler(vec3 col, vec3 V, float dist, float brume){
  float b=1.-exp(-pow(dist*brume,1.35)); vec3 dv=normalize(vec3(-V.x,max(-V.y,0.)+.03,-V.z));
  float s=max(dot(-V,uSoleil),0.); vec3 c=cielBase(dv)*.94+uSoleilCol*pow(s,3.)*.075*(1.-uCouvert);
  return mix(col,c,clamp(b,0.,1.));
}
`

/**
 * Trois cartes d'ombre côte à côte dans une seule texture. Le filtre à neuf
 * lectures pondérées (tente de 5 x 5) est lisse sans tirage au sort : rien ne grouille.
 */
export const OMBRES = /* glsl */ `
uniform sampler2DShadow uOmbre;
uniform mat4 uVPO[3];
uniform vec4 uCasc[3];   // décalage le long de la normale, biais en profondeur, texel, -
uniform int uNbCasc;
uniform int uQualite;
float carte(vec3 c, float k, float px){
  if(uQualite<1) return textureLod(uOmbre,vec3((c.x+k)/3.,c.y,c.z),0.);
  float n=1./px; vec2 uv=c.xy*n; vec2 b=floor(uv+.5); vec2 st=uv+.5-b; b=(b-.5)*px;
  vec3 wu=vec3(4.-3.*st.x,7.,1.+3.*st.x), wv=vec3(4.-3.*st.y,7.,1.+3.*st.y);
  vec3 du=vec3((3.-2.*st.x)/wu.x-2.,(3.+st.x)/7.,st.x/wu.z+2.)*px, dv=vec3((3.-2.*st.y)/wv.x-2.,(3.+st.y)/7.,st.y/wv.z+2.)*px;
  float s=0.;
  for(int j=0;j<3;j++) for(int i=0;i<3;i++) s+=wu[i]*wv[j]*textureLod(uOmbre,vec3((b.x+du[i]+k)/3.,b.y+dv[j],c.z),0.);
  return s/144.;
}
uniform vec3 uNues;       // dérive des nuages, seuil où ils prennent corps, force de leur ombre
float ombre(vec3 P, vec3 N){
  float s=1., reste=1.;
  for(int i=0;i<3;i++){
    if(i>=uNbCasc||reste<=0.) break;
    vec3 c=(uVPO[i]*vec4(P+N*uCasc[i].x,1.)).xyz*.5+.5; vec2 m=abs(c.xy-.5); float bord=max(m.x,m.y);
    if(bord>.49||c.z>1.) continue;
    float w=1.-smoothstep(.44,.49,bord);
    s-=reste*w*(1.-carte(vec3(c.xy,c.z-uCasc[i].y),float(i),uCasc[i].z)); reste*=1.-w;
  }
  vec2 nu=(P.xz+uSoleil.xz/max(uSoleil.y,.25)*80.)*.0181+vec2(uNues.x,0.);
  return s*(1.-uNues.z*smoothstep(uNues.y-.02,uNues.y+.13,masse(nu)));
}
`

/** ce qui surplombe : hauteur du plus haut volume et du sol, puis part de ciel visible */
export const TOITS = /* glsl */ `
uniform sampler2D uToits;   // r dessus des volumes, b sol
uniform sampler2D uVoute;   // r part de ciel visible du sol
const float TOITS_U=170.;
vec2 enToits(vec2 w){ return w/TOITS_U+.5; }
// ce qui couvre ce point, pesé sur neuf cases : une seule dessinerait son escalier en dents de scie sur les murs en pente
vec2 couvre(vec2 w, float y){
  vec2 q=enToits(w)*vec2(textureSize(uToits,0)); ivec2 c=ivec2(floor(q)); vec2 f=fract(q), s=vec2(0.);
  vec2 k0=.5*(1.-f)*(1.-f), k2=.5*f*f, k1=1.-k0-k2;
  for(int j=0;j<9;j++){ int a=j%3, b=j/3; float h=texelFetch(uToits,c+ivec2(a-1,b-1),0).r-y;
    s+=(a==0?k0.x:a==1?k1.x:k2.x)*(b==0?k0.y:b==1?k1.y:k2.y)*vec2(smoothstep(.15,.9,h)*(1.-smoothstep(2.5,7.,h)*.35),smoothstep(.3,.8,h)); }
  return s; }
`

export const FEUX = /* glsl */ `
uniform int uNbFeux;
uniform vec4 uFeux[24];
uniform float uT;
vec3 lueurs(vec3 P, vec3 N){
  vec3 s=vec3(0);
  for(int i=0;i<uNbFeux;i++){
    vec3 d=uFeux[i].xyz-P; float q=dot(d,d); float r=uFeux[i].w;
    if(q<r*r*90.){
      float va=.82+.18*sin(uT*9.+float(i)*2.3)*sin(uT*5.3+float(i));
      float at=r*r/(q+.6)*smoothstep(r*r*90.,0.,q);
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
const PLACER_FIXE = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=3) in vec2 aUv;
${OCTETS}
layout(location=5) in vec4 iPos;
layout(location=6) in vec4 iCol;
layout(location=7) in vec4 iAnim;
uniform float uT;
uniform vec4 uMod;                 // étirement vertical, coupe, vent, chute en secondes ; négatif, -(50 + la cote sous laquelle on ne dessine plus)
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
  if(uMod.w>0.){ // l'édifice s'affaisse par pans : chacun cède à son heure, et la terre l'avale
    vec2 q=floor(aPos.xz*.5); float h=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453), g=fract(h*17.3), t=max(0.,uMod.w-h*.45), d=4.6*t*t;
    p.y-=d; p.xz+=(vec2(h,g)-.5)*min(d,3.)*.42;
  }
  P=p; N=n;
}
`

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

const vsScene = (placer: string) => /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP;
${placer}
${APPUI}
out vec3 vP; out vec3 vN; out vec4 vC; out vec2 vUv; out vec3 vTeinte; flat out int vMat; flat out int vFil; flat out int vBeni; out float vPh;
void main(){ deballer();
  vec3 P,N; placer(P,N); P.y=ras(P.y);
  vP=P; vN=N; vC=aCol; vUv=aUv; vMat=int(aMat.x+.5); vFil=int(aMat.z+.5); vBeni=int(iCol.r*.25); vTeinte=vec3(mod(iCol.r,4.),iCol.gb); vPh=iAnim.x;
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
export const VS_GENS = vsScene(DEPLACEMENT)
export const VS_OMBRE_GENS = vsOmbre(DEPLACEMENT)

export const FS_OMBRE = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vP; in vec2 vUv; flat in int vMat; uniform vec4 uMod; uniform sampler2DArray uMatA;
${GLSL_COUCHES}
void main(){ if(vP.y>uMod.y||vMat==10||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard; if((vMat==7||vMat==18)&&textureLod(uMatA,vec3(vUv*.5+.5,vMat==7?C_RAMEAU:C_FLEUR),1.).a<.5) discard; }`

/** le relevé des toits, vu d'aplomb : dessus des volumes, ou niveau du sol */
export const FS_TOITS = /* glsl */ `#version 300 es
precision highp float; in vec3 vP; in vec2 vUv; flat in int vMat; out vec4 o;
void main(){ if(vMat==7||vMat==10||vMat==18) discard; o=vec4(vP.y,1.,vP.y,1.); }`

/** de ce relevé, la part de ciel que voit chaque point du sol : l'ombre douce au pied des murs */
export const FS_VOUTE = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA;
void main(){ vec4 c=textureLod(uA,vQ,0.); float y=c.b, s=0.;
  for(int i=0;i<14;i++){ float a=float(i)*.4488+.2, m=0.; vec2 d=vec2(cos(a),sin(a));
    for(int j=1;j<=7;j++){ float r=.12+float(j*j)*.075; float h=textureLod(uA,vQ+d*r/170.,0.).r-y; m=max(m,h/sqrt(h*h+r*r)); }
    s+=1.-m*m; }
  float couvert=smoothstep(.7,1.6,c.r-y); o=vec4(s/14.*mix(1.,.5,couvert),0,0,1); }`

const couches: Record<number, keyof typeof ETENDUE> = {
  [MAT.UNI]: 'LISSE', [MAT.ENDUIT]: 'ENDUIT', [MAT.PIERRE]: 'PIERRE', [MAT.MOELLON]: 'MOELLON', [MAT.TUILE]: 'TUILE', [MAT.BOIS]: 'BOIS', [MAT.CHAUME]: 'CHAUME',
  [MAT.FEUILLE]: 'RAMEAU', [MAT.MARBRE]: 'MARBRE', [MAT.TISSU]: 'TISSU', [MAT.FEU]: 'LISSE', [MAT.BRONZE]: 'LISSE', [MAT.SOL]: 'LISSE', [MAT.ROCHE]: 'ROCHE',
  [MAT.FENETRE]: 'LISSE', [MAT.TEINTE]: 'TISSU', [MAT.HERBE]: 'LISSE', [MAT.PAVE]: 'GALET', [MAT.PETALE]: 'FLEUR',
}
const nbMat = Object.keys(couches).length
const f1 = (v: number) => (1 / v).toFixed(5)
/** numéro de matière → couche du tableau et répétitions par unité */
const TABLE = `const vec3 COUCHE[${nbMat}]=vec3[${nbMat}](${Array.from({ length: nbMat }, (_, i) => `vec3(${f1(ETENDUE[couches[i]][0])},${f1(ETENDUE[couches[i]][1])},C_${couches[i]})`).join(',')});`

export const LUMIERE = /* glsl */ `
uniform vec3 uAmbHaut, uAmbBas;
// lobe de Trowbridge-Reitz ; la rugosité ne descend jamais jusqu'au miroir
float reflet(vec3 N, vec3 V, vec3 L, float rug){ vec3 H=normalize(L+V); float nh=max(dot(N,H),0.), a=max(rug*rug,.02), d=nh*nh*(a*a-1.)+1.; return a*a/(3.1416*d*d)*.25/max(.12+max(dot(N,V),0.),.2); }
vec3 ambiante(vec3 N){ return mix(uAmbBas,uAmbHaut,smoothstep(-.7,.9,N.y))+uSoleilCol*.05*max(dot(N,normalize(vec3(-uSoleil.x,.15,-uSoleil.z))),0.); }
`

export const FS_SCENE = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
in vec3 vP; in vec3 vN; in vec4 vC; in vec2 vUv; in vec3 vTeinte; flat in int vMat; flat in int vFil; flat in int vBeni; in float vPh;
out vec4 o;
uniform vec3 uOeil; uniform vec2 uBeni; // l'égide et l'ardeur, tant qu'elles durent
uniform vec4 uMod; uniform float uPlage;
uniform float uNeige, uMouille, uBrume, uSurvol, uGraine;
uniform vec4 uSujet; // ce que l'on suit des yeux, et le rayon à dégager devant lui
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
void main(){
  if(vP.y>uMod.y||(uMod.w<0.&&vP.y<-uMod.w-50.)) discard;
  vec3 V=uOeil-vP; float dist=length(V); V/=dist;
  if(uSujet.w>0.){ // ce qui se dresse entre l'œil et le sujet s'efface en fondu
    vec3 ax=uSujet.xyz-uOeil; float L=length(ax); ax/=L; float t=dot(-V,ax)*dist, q=length(-V*dist-ax*t)/(uSujet.w*mix(.35,1.,clamp(t/L,0.,1.)));
    float v=max(smoothstep(.6,1.,q),smoothstep(L-uSujet.w*2.,L-uSujet.w*1.1,t)); if(vN.y>.8&&vP.y<uSujet.y-.5) v=1.; if(vMat==7||vFil>2) v*=smoothstep(min(3.,L*.25),min(8.,L*.65),dist);
    v=v*1.1-.1; // sous un dixième, plus rien : il resterait des points noirs semés dans le vide
    if(v<.99&&v<=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))) discard;
  }
  vec3 Ng=normalize(vN); vec3 N=Ng;
  vec3 dPx=dFdx(vP), dPy=dFdy(vP);
  // ── une seule paire de lectures pour toutes les matières, hors de toute branche
  // vFil, posé par moteur.ts sur le bois rond : 1 et 2, fil selon u ou v ; 3 et 4, de même sous l'écorce
  vec3 K=vFil==0?COUCHE[vMat]:vFil<3?vec3(${f1(ETENDUE.FIL[0])},${f1(ETENDUE.FIL[1])},C_FIL):vec3(${f1(ETENDUE.ECORCE[0])},${f1(ETENDUE.ECORCE[1])},C_ECORCE); vec2 uv=((vFil&1)==1||vFil==0?vUv:vUv.yx)*K.xy, gx=dFdx(uv), gy=dFdy(uv);
  if(vMat==7||vMat==18) uv+=.5;
  if(vMat==17){ uv=vP.xz*K.xy; gx=dPx.xz*K.xy; gy=dPy.xz*K.xy; }
  if(vMat==13){ // la roche se projette selon la face qu'elle présente
    vec3 n=abs(Ng); vec2 q=n.y>max(n.x,n.z)*1.15?vP.xz:n.x>n.z?vP.zy:vP.xy; vec2 qx=n.y>max(n.x,n.z)*1.15?dPx.xz:n.x>n.z?dPx.zy:dPx.xy, qy=n.y>max(n.x,n.z)*1.15?dPy.xz:n.x>n.z?dPy.zy:dPy.xy;
    if(n.y>max(n.x,n.z)*1.15) K=COUCHE[1]; // vu d'aplomb, un banc n'a plus de strates : rien que son grain
    uv=q*K.xy+vC.rg; gx=qx*K.xy; gy=qy*K.xy;
  }
  vec4 ta=textureGrad(uMatA,vec3(uv,K.z),gx,gy), tn=textureGrad(uMatN,vec3(uv,K.z),gx,gy);
  float bordF=max(fwidth(ta.a),.001);
  vec3 A=pow(vC.rgb,vec3(2.2)); if(vMat==15) A=pow(vTeinte,vec3(2.2))*(.72+.45*vC.r);
  vec3 tex=ta.rgb*2.; vec2 pente=tn.xy*2.-1.; float rug=tn.z, creux=tn.w, haut=ta.a;
  float spec=.03, emis=0., trans=0., ao=1., alpha=1., metal=0.;
  vec2 W=vP.xz;
  // ce qui surplombe ce point : un avant-toit, la crête du mur, ou rien
  vec4 toit=textureLod(uToits,enToits(W+Ng.xz*.16),0.); vec4 ici=textureLod(uToits,enToits(W-Ng.xz*.07),0.);
  float vou=textureLod(uVoute,enToits(W+Ng.xz*.3),0.).r;
  bool dedans=max(abs(W.x),abs(W.y))<TOITS_U*.49;
  float pied=dedans?max(vP.y-toit.b,0.):9.;           // hauteur au-dessus du sol
  float abri=dedans?toit.r-vP.y:-1.;                  // positif : quelque chose nous couvre
  vec2 couv=dedans?couvre(W+Ng.xz*.16,vP.y):vec2(0.); // l'ombre qu'il fait, et la pluie qu'il arrête
  float mur=1.-smoothstep(.25,.6,abs(Ng.y));

  if(vMat==1||vMat==2||vMat==3||vMat==8){
    float n1=fbm(vUv*.45+uGraine*7.), n2=fbm(vUv*2.3+uGraine*3.);
    float us=vMat==8?.45:1.;
    if(vMat==1&&uQualite>0){
      // l'enduit s'est décollé par plaques, surtout en bas : le moellon paraît dessous
      float f=n1*.72+n2*.42+smoothstep(1.1,0.,pied)*.12-mix(.295,0.,vC.a); float trou=smoothstep(.652,.668,f+(haut-.4)*.05)*mur;
      float levre=smoothstep(.615,.654,f)*(1.-trou);
      if(trou>0.){ vec3 K2=COUCHE[3]; vec4 a2=textureGrad(uMatA,vec3(vUv*K2.xy,K2.z),gx*K2.xy/K.xy,gy*K2.xy/K.xy), b2=textureGrad(uMatN,vec3(vUv*K2.xy,K2.z),gx*K2.xy/K.xy,gy*K2.xy/K.xy);
        tex=mix(tex,a2.rgb*2.,trou); A=mix(A,vec3(.47,.38,.265),trou); pente=mix(pente,b2.xy*2.-1.,trou); creux=mix(creux,b2.w*.85,trou); }
      A*=1.+levre*.1; creux*=1.-smoothstep(.646,.66,f)*(1.-smoothstep(.66,.69,f))*.35*mur;
    }
    // le soleil et la pluie n'ont pas la main égale
    A*=mix(vec3(.84,.8,.74),vec3(1.06,1.03,.98),smoothstep(.25,.7,n1));
    // coulures sous l'avant-toit ou sous la crête
    float dessus=max(abri,dedans?ici.r-vP.y:-1.); float file=bruit(vec2(vUv.x*5.5+uGraine*9.,vUv.y*.22))*.65+bruit(vec2(vUv.x*17.,vUv.y*.5))*.35;
    float coule=smoothstep(.42,.8,file)*smoothstep(2.6,.1,dessus)*step(.04,dessus)*mur; A*=1.-vec3(.42,.47,.55)*coule*us*.8;
    // la boue du pied, éclaboussée par les pluies
    float boue=smoothstep(.85,.0,pied+(n2-.5)*.7)*mur; A=mix(A,A*vec3(.62,.51,.38),boue*.6*us);
    // la mousse aime le nord et les pieds de mur
    float mou=smoothstep(.5,.72,fbm(vUv*1.4+31.)+smoothstep(1.6,0.,pied)*.22+max(-Ng.z,0.)*.12-haut*.12)*smoothstep(-.1,.75,-Ng.z+Ng.y*.35)*us; A=mix(A,vec3(.1,.125,.045),mou*.5);
    if(vMat==8){ spec=.045; rug*=mix(.75,1.,boue); }
  } else if(vMat==4||vMat==6){
    float n1=fbm(vUv*.55+uGraine*5.); A*=mix(vec3(.74,.76,.78),vec3(1.12,1.04,.95),smoothstep(.28,.66,n1));
    A=mix(A,vec3(.13,.13,.06),smoothstep(.55,.72,fbm(vUv*1.7+9.)+max(-Ng.z,0.)*.12)*.5);
  } else if(vMat==5){
    float n1=fbm(vP.xz*.7+vP.y); A*=.82+.32*n1; A=mix(A,vec3(dot(A,vec3(.35,.45,.2)))*vec3(1.05,1.,.94),.28*smoothstep(.35,.7,n1)); // le bois grise dehors
    A*=mix(.66,1.,smoothstep(.0,.35,pied));
  } else if(vMat==7){
    // couverture d'alpha : le bord du feuillage se fond dans les quatre échantillons
    // de loin, la moyenne du rameau passe sous le seuil et l'arbre se dépouille : le seuil descend avec elle
    float seuil=mix(.5,min(.5,textureLod(uMatA,vec3(.5,.5,C_RAMEAU),20.).a-.06),smoothstep(3.,7.5,log2(max(length(gx),length(gy))*float(textureSize(uMatA,0).x)+1e-6)));
    alpha=clamp((ta.a-seuil)/bordF+.5,0.,1.); if(alpha<.1) discard;
    A*=.8+.4*bruit(W*.6+vP.y); A*=mix(vec3(1.),vec3(1.12,1.04,.8),bruit(W*2.3)*.7); trans=.6; spec=.035; pente*=.4;
    if(dot(N,V)<0.) N=normalize(N+V*.6);
  } else if(vMat==18){
    // la dentelle des corolles : même bord que le feuillage, mais le jour passe à travers
    float seuil=mix(.5,min(.5,textureLod(uMatA,vec3(.5,.5,C_FLEUR),20.).a-.04),smoothstep(3.,7.5,log2(max(length(gx),length(gy))*float(textureSize(uMatA,0).x)+1e-6)));
    alpha=clamp((ta.a-seuil)/bordF+.5,0.,1.); if(alpha<.1) discard;
    A*=.88+.24*bruit(W*.9+vP.y); trans=1.; spec=.02; pente=vec2(0); if(dot(N,V)<0.) N=normalize(N+V*.6);
  } else if(vMat==17){
    // le dessus poli par les pas, la poussière dans les creux, la mousse où l'on ne marche guère
    A*=vTeinte; float n1=fbm(W*1.7+3.); A*=mix(vec3(.8,.79,.77),vec3(1.1,1.06,1.),smoothstep(.25,.7,n1));
    float bas=smoothstep(.95,.55,Ng.y); A=mix(A,vec3(.16,.105,.055)*(.7+.6*n1),bas*.55); A=mix(A,vec3(.1,.13,.04),smoothstep(.6,.78,fbm(W*.8+17.)+bas*.12)*.42);
    spec=.05; rug*=mix(.78,1.,bas);
  } else if(vMat==9){ trans=.35; if(!gl_FrontFacing) N=-N; A*=.86+.26*fbm(vUv*1.1);
  } else if(vMat==10){
    // un corps qui monte et se déchire : le bruit file vers le haut, creuse le bord et détache des lambeaux ; ni pointes ni hampes
    float y=vUv.y, g=vP.x*1.3+vP.z*1.7;
    vec2 q=vec2(vUv.x*1.25+g,y*1.5-uT*1.75); float n1=fbm(q), n2=fbm(q*2.7+vec2(n1*2.2,-uT*1.3));
    float x=vUv.x+(n1-.48)*1.5*y+sin(uT*3.1+g+y*5.)*.07*y, w=(.62+.2*smoothstep(0.,.25,y))*pow(max(1.-y,0.),.62);
    float f=1.-abs(x)/max(w,.02); f+=(n2-.5)*mix(.9,2.6,y)-.42*y-(1.-smoothstep(0.,.2,y))*(.25+1.1*n1); f=min(f,smoothstep(1.,.8,abs(vUv.x))*2.);
    alpha=smoothstep(.02,.42,f)*mix(.95,.6,y); if(alpha<.1) discard;
    float ch=clamp(f*1.05+.28*(1.-y)-.38*y,0.,1.); vec3 c=mix(vec3(.7,.075,.008),vec3(1.05,.3,.035)*1.6,smoothstep(.05,.4,ch)); c=mix(c,vec3(1.,.54,.13)*1.9,smoothstep(.5,1.,ch));
    o=vec4(serrer(c),alpha); return;
  } else if(vMat==16){ A=pow(vTeinte,vec3(2.2))*mix(.55,1.25,vC.a); tex=vec3(1); pente=vec2(0); creux=mix(.6,1.,vC.a); trans=.35; spec=0.; N=vec3(0,1,0);
  } else if(vMat==11){ rug=.3+.3*bruit(vUv*7.); metal=1.; A*=.82+.35*bruit(vUv*9.); A=mix(A,vec3(.1,.17,.12),smoothstep(.62,.8,fbm(vUv*3.+5.))*.15);
  } else if(vMat==13){ A*=mix(vec3(.8,.78,.74),vec3(1.1,1.02,.9),fbm(W*.3+vP.y*.4)); ao=mix(.6,1.,smoothstep(0.,.5,pied)); A=mix(A,vec3(.13,.13,.06),smoothstep(.55,.75,fbm(W*1.1+vP.y)+max(-Ng.z,0.)*.15)*.45*smoothstep(-.2,.5,N.y));
  } else if(vMat==14){ tex=vec3(1); A=vec3(.03,.026,.022); rug=.35; spec=.05; emis=uNuit*(.7+.3*sin(uT*3.+vP.x*5.+vP.z)); }
  A*=tex;

  // ── le relief, dans le repère que dessinent les coordonnées de matière
  vec3 r1=cross(dPy,N), r2=cross(N,dPx); vec3 T=r1*gx.x+r2*gy.x, B=r1*gx.y+r2*gy.y;
  T/=K.x; B/=K.y; float l=max(dot(T,T),dot(B,B));
  if(l>1e-14){ float k=inversesqrt(l); float z=sqrt(max(1.-dot(pente,pente),.05)); N=normalize(T*k*pente.x+B*k*pente.y+N*z); }
  if(!gl_FrontFacing&&vMat!=9&&vMat!=7) N=-N;

  // la neige se pose sur ce qui regarde le ciel, et jamais sous un toit
  if(uNeige>0.&&vMat!=14&&vP.y-uPlage>-.25){
    float nq=fbm(W*.32+5.); float nn=smoothstep(.0,.3,N.y-(vMat==7||vMat==18?.05:.42)+(nq-.55)*.9)*uNeige*(1.-couv.y);
    A=mix(A,vec3(.82,.87,.95)*(.92+.1*nq),nn); rug=mix(rug,.75,nn); creux=mix(creux,1.,nn);
  }
  float plat=smoothstep(.5,.95,N.y); float mo=uMouille*(1.-couv.y*.8);
  A*=1.-mo*.36*(.4+.6*plat); if(metal<.5){ rug=mix(rug,.34,mo*.65); spec=mix(spec,.05,mo); }

  // ── la lumière
  vec3 L=uSoleil; float nl=dot(N,L);
  float s=dot(Ng,L)*(gl_FrontFacing?1.:-1.)>-.25||trans>0.?ombre(vP,Ng*(gl_FrontFacing?1.:-1.)):0.;
  // l'occlusion : ce que le relevé des toits cache de ciel, puis le creux de la matière
  float ciel=dedans?mix(max(vou,.4),1.,smoothstep(.1,3.2,pied)):1.; ciel*=mix(1.,.5,couv.x);
  if(vMat==7||vMat==18){ s=mix(s,1.,.18); ciel=1.45; nl=nl*.65+.35; }
  if(vMat==16) ciel=1.;
  ao*=ciel*mix(1.,creux,.85);
  vec3 dir=uSoleilCol*s; float dif=max(nl,0.)*mix(1.,creux,.45);
  vec3 col=A*(1.-metal)*(dir*dif+ambiante(N)*ao);
  col+=A*dir*trans*max(dot(-V,L)*.5+.3,0.)*(1.-dif)*.6;
  if(vMat==18) col+=A*dir*pow(max(dot(-V,L),0.),4.)*.9; // le soleil derrière l'arbre l'allume tout entier
  vec3 F0=mix(vec3(spec),A,metal); float fr=pow(1.-max(dot(N,V),0.),5.)*(1.-rug); vec3 F=F0+(1.-F0)*fr*.7;
  col+=dir*max(nl,0.)*F*reflet(N,V,L,rug);
  vec3 R=reflect(-V,N); vec3 env=cielBase(vec3(R.x,abs(R.y),R.z)); env=mix(uAmbBas,env,smoothstep(-.25,.25,R.y));
  col+=env*F*ao*mix(.35,1.7,metal)*(1.-rug*.5);
  col+=A*lueurs(vP,N)*mix(1.,creux,.5);
  col+=vec3(1.,.5,.16)*emis*1.9;
  col+=vec3(.95,.72,.25)*uSurvol*(.1+.5*pow(1.-max(dot(N,V),0.),3.));
  if(vBeni>0){ // la main d'un dieu : un liseré d'or qui remonte, ou le bronze porté au rouge
    float li=pow(1.-max(dot(N,V),0.),2.2), g=bruit(vP.xz*7.+vec2(0.,vP.y*5.-uT*2.4));
    if((vBeni&1)==1) { float o=smoothstep(.55,1.,sin(vP.y*4.6-uT*2.1+vPh)); col+=vec3(1.5,.9,.22)*mix(1.,.32,uNuit)*uBeni.x*(li*(.75+1.1*o)+.09*o+(vMat==11?.16+.3*g:0.)); }
    if((vBeni&2)==2) col+=vec3(2.1,.34,.05)*uBeni.y*(vMat==11?.07+.42*g*g:li*(.15+.45*g)); }
  o=vec4(serrer(voiler(col,V,dist,uBrume)),alpha);
}`

/** au sol, les coordonnées de matière sont celles du monde */
const lire = (c: keyof typeof ETENDUE) => `vec4 a${c}=texture(uMatA,vec3(W*${f1(ETENDUE[c][0])},C_${c})), n${c}=texture(uMatN,vec3(W*${f1(ETENDUE[c][0])},C_${c}));`

/** le sol a son propre programme : il mêle cinq matières là où un mur n'en lit qu'une */
export const FS_SOL = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
in vec3 vP; in vec3 vN;
out vec4 o;
uniform vec3 uOeil, uHerbeA, uHerbeB;
uniform float uNeige, uMouille, uBrume, uSec, uPlage; // uPlage : cote du rivage
uniform sampler2D uSol;        // r terre, g dallage, b ornières, a labours
uniform sampler2D uGuide;      // vers le centre de la dalle, hasard, distance au joint
uniform sampler2DArray uMatA, uMatN;
${GLSL_COUCHES}
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${TOITS}
${FEUX}
${LUMIERE}
void main(){
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec2 W=vP.xz; vec3 Ng=normalize(vN);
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
  mr.y+=Ng.y>.8?0.:mr.x*.27+(fbm(W*.035)-.5)*22.;
  vec4 ro=textureGrad(uMatA,vec3(mr*.07,C_ROCHE),mx*.07,my*.07), rl=textureGrad(uMatA,vec3(mr*.011,C_ROCHE),mx*.011,my*.011), rn=textureGrad(uMatN,vec3(mr*.07,C_ROCHE),mx*.07,my*.07);

  vec2 q=W/170.+.5; bool plan=all(greaterThan(q,vec2(.003)))&&all(lessThan(q,vec2(.997)));
  float niv=clamp(log2(dist*.02),0.,5.);
  vec4 s=plan?textureLod(uSol,q,niv):vec4(0); vec4 gu=textureLod(uGuide,W/6.,0.);
  vec2 centre=W+(gu.xy*2.-1.); float pc=plan?textureLod(uSol,centre/170.+.5,0.).g:0.;

  vec4 vt=textureLod(uToits,enToits(W),0.); bool dedans=max(abs(W.x),abs(W.y))<TOITS_U*.49;
  float fond=smoothstep(-.45,-1.,vP.y-uPlage)*step(39.,length(W)); /* le fond de la mer : le jour y arrive de partout, un quai n'y fait ni pénombre ni ombre nette */
  float vou=mix(dedans?textureLod(uVoute,enToits(W),0.).r:1.,1.,fond); float abri=dedans?vt.r-vP.y:-1.;

  // ── herbe : verte ou brûlée selon la saison, éclaircie par plaques
  vec3 teinte=mix(uHerbeA,uHerbeB,smoothstep(.26,.66,n1*.6+n2*.4)); teinte*=mix(vec3(.82,.9,.8),vec3(1.25,1.08,.8),smoothstep(.25,.7,n3));
  teinte=mix(teinte,vec3(dot(teinte,vec3(.35,.5,.15)))*vec3(1.1,1.,.72),.15); vec3 cH=teinte*mix(aHERBE.rgb,h2.rgb,.3)*2.; float hH=aHERBE.a;
  vec3 cT=mix(aTERRE.rgb,t2.rgb,.4)*1.62*mix(vec3(.84,.82,.8),vec3(1.1,1.03,.94),n2);
  // ── terre : le chemin, les plaques sèches, le pied des murs où rien ne pousse
  float sec=smoothstep(.46,.82,fbm(W*.11+31.)+n3*.16)*uSec*.62; float murs=smoothstep(.86,.55,vou)*.75;
  float tt=max(max(s.r,sec),murs)+(n2-.5)*.42+(n3-.5)*.34+(aTERRE.a-hH)*.22*pres;
  float terre=smoothstep(.3,.72,tt);
  vec3 A=mix(cH,cT,terre); vec2 pente=mix((nHERBE.xy*2.-1.)*.3,mix(nTERRE.xy,t3.xy,.3)*2.-1.,terre); float creux=mix(mix(1.,nHERBE.w,.5),nTERRE.w,terre), rug=.95; /* vue de près, une herbe trop creusée tourne au cuir froissé */ float hau=mix(hH,aTERRE.a,terre);
  // un liseré de gravier là où les pas poussent les cailloux, et au bord des murs
  float gr=smoothstep(.55,.75,fbm(W*.42+77.)+smoothstep(.8,.5,vou)*.25-abs(s.r-.62)*.35)*terre*(.35+.65*smoothstep(-.05,.12,aGRAVIER.a-hau+.05));
  A=mix(A,aGRAVIER.rgb*2.,gr*.6); pente=mix(pente,nGRAVIER.xy*2.-1.,gr*.6); creux=mix(creux,nGRAVIER.w,gr*.6);
  // ── ornières : deux sillons tassés, plus sombres au fond
  float e=.22; vec2 go=plan?vec2(textureLod(uSol,(W+vec2(e,0))/170.+.5,0.).b-textureLod(uSol,(W-vec2(e,0))/170.+.5,0.).b,textureLod(uSol,(W+vec2(0,e))/170.+.5,0.).b-textureLod(uSol,(W-vec2(0,e))/170.+.5,0.).b):vec2(0);
  float orn=s.b*(.55+.6*n3); A*=1.-.26*orn; pente+=go*.42*(.5+n3)*pres;
  // ── labours
  float ph=vP.z*7.2; float sil=.5+.5*sin(ph); A=mix(A,cT*vec3(.62,.52,.44)*(.55+.65*sil),s.a); pente.y+=-cos(ph)*.42*s.a*pres;

  // ── dallage : une dalle est posée entière ou absente, l'herbe et la terre tiennent les joints
  float posee=smoothstep(.0,.05,pc-.34-(gu.z-.5)*.5); float loin=smoothstep(.3,.62,s.g+(n3-.5)*.2);
  float joint=smoothstep(.0,.05,aDALLE.a-.24); float pave=mix(loin*(.72+.28*joint),posee*joint,pres);
  vec3 sable=mix(cT*.72,cH*.9,smoothstep(.5,.62,n3+(.5-n2)*.4)*.8); A=mix(A,sable,mix(loin,posee,pres)*(1.-joint)*.8);
  vec3 cD=aDALLE.rgb*1.8*mix(vec3(.8,.77,.73),vec3(1.08,1.04,.98),smoothstep(.25,.7,n2)); cD=mix(cD,cT*1.05,smoothstep(.5,.75,fbm(W*.9+51.))*.38); // la poussière reste dans les creux
  A=mix(A,cD,pave); pente=mix(pente,nDALLE.xy*2.-1.,mix(loin,posee,pres)); creux=mix(creux,nDALLE.w,mix(loin,posee,pres)); rug=mix(rug,nDALLE.z,pave);
  creux*=1.-.4*smoothstep(.12,.0,abs(pc-.34-(gu.z-.5)*.5))*(1.-posee)*pres;

  // ── hors les murs : roche des pentes, sable du rivage, forêts, neiges de l'Ida
  float inc=1.-Ng.y; float roc=smoothstep(.1,.3,inc+(n2-.5)*.16+(rl.a-.4)*.16)*smoothstep(.8,4.5,vP.y-uPlage);
  vec3 cR=mix(vec3(.2,.185,.16),vec3(.33,.3,.25),n1)*mix(vec3(1),ro.rgb*2.,.7)*mix(vec3(1),rl.rgb*2.,.8)*.95; A=mix(A,cR,roc); pente=mix(pente,(rn.xy*2.-1.)*1.5,roc); creux=mix(creux,rn.w,roc);
  float greve=smoothstep(.05,-.45,vP.y-uPlage+(n2-.5)*.35); A=mix(A,mix(vec3(.5,.39,.25),aGRAVIER.rgb*2.,smoothstep(.5,.7,n3)*.55)*(.8+.35*n2),greve); 
  // le sable mouillé : la laisse ondule, l'eau s'y retire en laissant un miroir
  float hum=greve*smoothstep(-.3,-.47,vP.y-uPlage+(fbm(W*.45+3.)-.5)*.22); A*=mix(1.,.52,hum); pente*=1.-hum*.75; rug=mix(rug,.32,hum); creux=mix(creux,1.,hum*.7);
  float bois=smoothstep(2.5,10.,vP.y)*(1.-smoothstep(24.,38.,vP.y+n1*12.)); float cime=bruit(W*.42)*.6+bruit(W*1.1)*.4;
  bois*=smoothstep(.42,.5,fbm(W*.035+7.)+cime*.12); A=mix(A,uHerbeA*vec3(.42,.56,.4)*(.3+1.1*cime),bois*(1.-roc*.8)*.92); creux=mix(creux,.55+.45*cime,bois);
  float nv=smoothstep(40.,52.,vP.y+n2*16.+(rl.a-.45)*34.+(ro.a-.45)*12.-inc*(46.+max(vP.y,0.)*1.1)); A=mix(A,vec3(.84,.88,.95),nv); pente*=1.-nv*.7;

  vec3 N=normalize(Ng+vec3(pente.x,0.,pente.y)*mix(1.,.55,smoothstep(20.,90.,dist))*1.15);
  float flaque=0.;
  if(uNeige>0.&&vP.y-uPlage>-.25){
    float nq=fbm(W*.32+5.); float nn=smoothstep(.0,.3,Ng.y-.42+(nq-.55)*.9)*uNeige; nn*=1.-.8*smoothstep(.35,.75,s.r+(n3-.5)*.5)*step(abs(W.x),84.); nn*=1.-smoothstep(.3,.9,abri); nn*=smoothstep(.1,.5,nn+(1.-hau)*.3);
    A=mix(A,vec3(.8,.85,.94)*(.9+.14*nq),nn); creux=mix(creux,1.,nn*.8); N=normalize(mix(N,Ng+vec3(n3-.5,0.,n2-.5)*.12,nn*.8)); rug=mix(rug,.7,nn);
  }
  if(uMouille>0.){
    float mo=uMouille*(1.-smoothstep(.3,.9,abri)); A*=1.-mo*.42; rug=mix(rug,.45,mo*.7);
    flaque=mo*smoothstep(.45,.53,fbm(W*.5+13.)+s.b*.16+(.45-hau)*.16)*smoothstep(.25,.6,max(s.r,pave*.8))*step(Ng.y,1.1)*smoothstep(.97,.995,Ng.y); // l'eau tient dans les creux des chemins
    N=normalize(mix(N,vec3(0,1,0)+vec3(sin(bruit(W*9.+uT*3.)*12.),0.,cos(bruit(W*9.-uT*3.)*12.))*.03,flaque)); A*=1.-flaque*.5; rug=mix(rug,.06,flaque); creux=mix(creux,1.,flaque);
  }
  vec3 L=uSoleil; float nl=dot(N,L); float om=mix(ombre(vP,Ng),.75,fond*.8); vec3 dir=uSoleilCol*om; float ao=vou*mix(1.,creux,.85);
  vec3 col=A*(dir*max(nl,0.)*mix(1.,creux,.5)+ambiante(N)*ao);
  float fr=pow(1.-max(dot(N,V),0.),5.)*(1.-rug), F=.025+.975*fr*.7; col+=dir*max(nl,0.)*F*reflet(N,V,L,rug);
  if(uMouille+hum>0.){ vec3 R=reflect(-V,N); col+=cielBase(vec3(R.x,abs(R.y),R.z))*F*ao*(1.-rug)*1.1; }
  col+=A*lueurs(vP,N)*mix(1.,creux,.5);
  o=vec4(serrer(voiler(col,V,dist,uBrume)),1.);
}`

/** un brin d'herbe ne vaut pas un pixel cher : sa couleur se décide au sommet */
export const VS_HERBE = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB; uniform float uSec, uPortee;
${PLACER_FIXE}
${BRUIT}
out vec3 vP; out vec3 vA; out float vH;
void main(){
  deballer(); vec3 P,N; placer(P,N); vec2 W=iPos.xz; float g=fract(iAnim.x*3.7);
  // passé la portée, la touffe rentre dans le sol au lieu de disparaître d'un coup
  float d=length(uOeil-iPos.xyz); if(iCol.r<1.5) P.y-=(P.y-iPos.y)*smoothstep(uPortee*(.55+.35*g),uPortee*(.65+.35*g),d);
  float n1=fbm(W*.07), n2=fbm(W*.55+9.); vec3 h=mix(uHerbeA,uHerbeB,smoothstep(.26,.66,n1*.6+n2*.4)); h=mix(h,vec3(.42,.33,.15),clamp(uSec*.55*smoothstep(.25,.8,g)+smoothstep(.5,.78,fbm(W*.11+31.))*uSec*.4,0.,.85));
  vA=iCol.r>1.5?mix(vec3(.3,.17,.05),vec3(.78,.53,.18),aCol.a):h*mix(.5,1.25,aCol.a)*(.8+.4*fract(iAnim.x)); vP=P; vH=aCol.a; gl_Position=uVP*vec4(P,1.);
}`
export const FS_HERBE = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP; in vec3 vA; in float vH; out vec4 o;
uniform vec3 uOeil; uniform float uBrume, uNeige, uMouille;
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${FEUX}
${LUMIERE}
void main(){ vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec3 A=mix(vA,vec3(.8,.85,.93),uNeige*smoothstep(.35,1.,vH)*.7)*(1.-uMouille*.3);
  float s=ombre(vP,vec3(0,1,0)); vec3 col=A*(uSoleilCol*s*(max(uSoleil.y,0.)*.8+.12+.45*pow(max(dot(-V,uSoleil),0.),3.)*vH)+uAmbHaut*mix(.45,1.,vH)+lueurs(vP,vec3(0,1,0)));
  o=vec4(serrer(voiler(col,V,dist,uBrume)),1.); }`

/** les talus fleuris : la feuille prend la couleur du pré, le pétale garde la sienne ; tout se décide au sommet */
export const VS_FLEUR = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uOeil, uHerbeA, uHerbeB, uPied; uniform float uSec, uPortee;
${PLACER_FIXE}
${BRUIT}
out vec3 vP; out vec3 vA; out vec3 vN; out vec2 vH; // hauteur dans la touffe, et 1 pour un pétale
void main(){
  deballer(); vec3 P,N; placer(P,N); vec2 W=iPos.xz; float g=fract(iAnim.x*3.7), d=length(uOeil-iPos.xyz);
  P=mix(P,iPos.xyz-vec3(0.,.02,0.),smoothstep(uPortee*(.6+.3*g),uPortee*(.7+.3*g),d));
  vec2 e=P.xz-uPied.xz; float le=length(e), foule=smoothstep(.5,.12,le)*step(abs(iPos.y-uPied.y),.4)*aCol.a; P.xz+=e/max(le,.03)*foule*.22; P.y-=(P.y-iPos.y)*foule*.7;
  float pet=step(17.,aMat.x), n1=fbm(W*.07), n2=fbm(W*.55+9.);
  vec3 h=mix(uHerbeA,uHerbeB,smoothstep(.26,.66,n1*.6+n2*.4)); h=mix(h,vec3(.46,.36,.15),uSec*.5*smoothstep(.35,.9,g));
  vA=mix(h*aCol.rgb*mix(.6,1.5,aCol.a),pow(aCol.rgb,vec3(2.2))*iCol.rgb,pet); vN=N; vP=P; vH=vec2(aCol.a,pet); gl_Position=uVP*vec4(P,1.);
}`
export const FS_FLEUR = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP; in vec3 vA; in vec3 vN; in vec2 vH; out vec4 o;
uniform vec3 uOeil; uniform float uBrume, uNeige, uMouille;
${BRUIT}
${PLAGE}
${CIEL}
${OMBRES}
${FEUX}
${LUMIERE}
void main(){ vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec3 L=uSoleil, N=normalize(vN), A=mix(vA,vec3(.8,.85,.93),uNeige*smoothstep(.3,1.,vH.x)*.7)*(1.-uMouille*.25);
  float s=ombre(vP+vec3(0.,.03,0.),vec3(0,1,0)), dos=max(dot(-V,L),0.); dos*=dos*dos;
  // ce qui traverse la feuille en sort jaune, ce qui traverse le pétale garde sa couleur
  vec3 T=mix(A*vec3(1.35,1.2,.5),A*1.1,vH.y); float nl=.3+.45*abs(dot(N,L))+.3*max(L.y,0.);
  vec3 col=uSoleilCol*s*(A*nl*mix(.55,1.,vH.x)+T*(.12+.85*dos)*(.35+.65*vH.x))+A*(ambiante(vec3(0.,1.,0.))*mix(.42,1.,vH.x)+lueurs(vP,vec3(0,1,0)));
  o=vec4(serrer(voiler(col,V,dist,uBrume)),1.); }`

export const VS_PLEIN = /* glsl */ `#version 300 es
out vec2 vQ;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vQ=p; gl_Position=vec4(p*2.-1.,1.,1.); }`

export const FS_CIEL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vQ; out vec4 o;
uniform mat4 uInv; uniform vec3 uOeil; uniform float uT; uniform float uEclair;
uniform vec3 uAstre; uniform int uPas; // pas de la marche dans les nuages ; 0 : une simple nappe
${BRUIT}
${PLAGE}
${CIEL}
// des cumulus : une masse, festonnée de bouillons, sur une base plate
float nuage(vec2 p){ float m=fbm(p*.5+3.)*1.07; vec2 w=p*2.3; float b=0., a=.5; for(int i=0;i<4;i++){ b+=a*abs(bruit(w)*2.-1.); w=w*2.13+vec2(5.2,1.3); a*=.5; } return m*1.05-b*.34+.1; }
// le même, en volume : une base plate, un sommet qui bourgeonne ; h : 0 en bas, 1 en haut
float volume(vec2 p, float h, float seuil){ float m=masse(p)-seuil-h*h*.3-.05*smoothstep(.12,0.,h); if(m<-.02) return 0.;
  float e=abs(bruit(p*4.6+vec2(h*3.1,-h*2.3))*2.-1.)*.62+abs(bruit(p*10.3+vec2(-h*5.7,h*6.1))*2.-1.)*.38; return max(m-e*.16*(.35+h),0.); }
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
    // des cirrus très hauts, peignés par le vent
    vec2 ci=vec2(e.x*.35+e.y*.12,e.y*1.5-e.x*.4)+uT*.002; float fil=smoothstep(.5,.95,fbm(ci+fbm(ci*.6)*.9)*1.25)*smoothstep(.1,.4,d.y)*(1.-uCouvert); c=mix(c,uHorizon*.7+uSoleilCol*.12,fil*.3);
    if(uPas>0){
      float seuil=mix(.56,.2,uCouvert), pas=1./float(uPas), T=1.; vec3 S=vec3(0.); float h=pas*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
      vec2 so=uSoleil.xz/max(uSoleil.y,.25)*.16; float g=pow(max(s,0.),10.);
      vec3 omb=mix(uHorizon,uZenith*1.25,.35)*.92, cla=uHorizon*.5+vec3(dot(uSoleilCol,vec3(.33)))*.17+uSoleilCol*.21;
      for(int i=0;i<uPas&&T>.02;i++,h+=pas){
        vec2 p=e*(1.+h*.3)*1.45+vec2(uT*.006,0.); float v=volume(p,h,seuil); if(v<=0.) continue;
        float ep=v*.35+volume(p+so*.5,min(h+.16,1.),seuil)+max(masse(p+so*1.6)-seuil-.12,0.)*.8;
        float lum=exp(-ep*7.)*.75+exp(-ep*1.8)*.25; float a=1.-exp(-v*pas*95.);
        vec3 nu=mix(omb*mix(.78,1.08,h),cla,lum)+uSoleilCol*g*exp(-ep*5.)*.3; nu=mix(nu,uHorizon*mix(.45,.98,lum)*mix(.85,1.05,h),uCouvert*.85); S+=T*a*nu; T*=1.-a; }
      float k=(1.-T)*smoothstep(.01,.14,d.y); c=mix(c,S/max(1.-T,.001),k*.97);
    } else {
    vec2 w=e*1.55+vec2(uT*.006,0.); float seuil=mix(.5,.1,uCouvert); float n=nuage(w);
    float k=smoothstep(seuil,seuil+mix(.09,.25,uCouvert),n)*smoothstep(.015,.12,d.y);
    // la lumière traverse : on compte la matière entre ce point et le soleil
    vec2 vs=normalize(uSoleil.xz-d.xz*dot(uSoleil,d)+1e-4)*.13; float ep=0.; for(int i=1;i<=3;i++) ep+=max(nuage(w+vs*float(i))-seuil,0.);
    float lum=exp(-ep*2.2), coeur=smoothstep(0.,.3,n-seuil);
    vec3 omb=mix(uHorizon*1.05,uZenith*1.3,.3)*mix(1.1,.85,coeur), cla=uHorizon*.55+vec3(dot(uSoleilCol,vec3(.33)))*.16+uSoleilCol*.2;
    vec3 nu=mix(omb,cla,lum*(1.-coeur*.25))+uSoleilCol*pow(max(s,0.),12.)*(1.-coeur)*.25;
    nu=mix(nu,uHorizon*mix(.42,.95,lum)*(1.1-.4*coeur),uCouvert*.85);
    c=mix(c,nu,k*mix(.92,.95,uCouvert)); }
  }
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

export const FS_EAU = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vP; in float vF; out vec4 o;
uniform vec3 uOeil; uniform float uT, uBrume;
uniform vec3 uAmbHaut; uniform int uNbFeux; uniform vec4 uFeux[24]; uniform float uDort; // uDort : l'eau d'un fossé, et non la mer
uniform int uNbCoques; uniform vec4 uCoques[${COQUES_MAX}]; uniform vec3 uBaux[${COQUES_MAX}]; // x, z, lacet, demi-longueur ; demi-largeur à l'eau, hauteur du bord, 1 s'il fait route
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
vec3 braises(vec3 V, vec3 N, vec3 k){ vec3 c=vec3(0);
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
void main(){
  if(vF<-.02) discard;
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec2 p=vP.xz;
  if(uDort>.5){ vec4 d=dormante(V,dist); o=vec4(serrer(voiler(d.rgb,V,dist,uBrume)),d.a); return; }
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
  couv+=(min(mur,1.4)*.52+min(mur2,1.6)*.2)*bat;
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
  float vy=max(V.y,.1), lg=max(vF,0.)/vy; if(max(abs(p.x),abs(p.y))<74.) for(int i=0;i<2;i++) lg=clamp((vP.y-textureLod(uToits,enToits(p-V.xz*lg),0.).b)/vy,lg*.7,9.);
  float T=exp(-lg*.62-max(vF,0.)*.5);
  vec3 S=(1.-fr)*(1.-T)*eau*ec*.62+fr*ciel;
  // les réseaux de lumière qui courent sur le fond
  float ca=pow(1.-abs(bruit(p*1.7+n*1.5+uT*.22)*2.-1.),7.)+pow(1.-abs(bruit(p*2.5-uT*.19+9.)*2.-1.),7.); S+=(1.-fr)*T*(1.-T)*ca*uSoleilCol*s*vec3(.05,.075,.05)*max(uSoleil.y,.1);
  // le chemin du soleil : large quand l'eau est loin, éclats détachés quand elle est près
  vec3 H=normalize(uSoleil+V); float nh=max(dot(N,H),.05), t2=(1.-nh*nh)/(nh*nh), G=exp(-t2/(2.*s2))/(6.283*s2*nh*nh*nh*nh);
  vec3 ec2=uSoleilCol*min((.02+.98*pow(1.-max(dot(H,V),0.),5.))*G*.25/max(nv,.2),1.9)*s*(1.-uCouvert*.9); S+=ec2;
  float A=1.-(1.-fr)*T; A=max(A,min(max(ec2.r,ec2.g),1.));
  // ── l'écume
  float d=dentelle(p*mix(1.,.6,smoothstep(20.,60.,dist))+n*.6), ec1=couv>.02?smoothstep(1.-couv,1.16-couv*.9,d)*min(couv*2.4,1.):0.; ec1=mix(ec1,clamp(couv*.7,0.,.75),smoothstep(.05,.2,px));
  S=mix(S,vec3(.88,.93,.92)*ec*.62,ec1*.94); A=mix(A,1.,ec1*.94);
  S+=braises(V,N,vec3(70.,6.,.25))*(1.-ec1);
  A=clamp(A*smoothstep(-.02,.03,vF),.004,1.); o=vec4(serrer(voiler(S/max(A,.12),V,dist,uBrume)),A);
}`

/** particules : fumées, poussières, étincelles - des disques bruités face à l'œil */
export const VS_PART = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP;   // xyz, taille
layout(location=1) in vec4 aC;   // rvb, opacité
layout(location=2) in float aG;
uniform mat4 uVP; uniform vec3 uDroite, uHautCam; out vec2 vQ; out vec4 vC; out float vG;
void main(){ vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vQ=c; vC=aC; vG=aG;
  gl_Position=uVP*vec4(aP.xyz+(uDroite*c.x+uHautCam*c.y)*aP.w,1.); }`
export const FS_PART = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; in vec4 vC; in float vG; out vec4 o; uniform vec3 uLum;
${BRUIT}
${PLAGE}
void main(){ float r=length(vQ); if(r>1.) discard; bool vif=vG<0.;
  float n=vif?1.:.35+fbm(vQ*1.7+vG*31.)*1.35;
  float a=vC.a*pow(1.-r,vif?1.4:.9)*n; o=vec4(serrer(vC.rgb*(vif?vec3(1):uLum)),clamp(a,0.,1.)); }`

/** pluie et neige : un cube de gouttes qui suit la caméra, sans une donnée en mémoire */
export const VS_METEO = /* glsl */ `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uOeil, uDroite; uniform float uT, uType; out float vA; out vec2 vQ;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ int id=gl_VertexID/6; int c=gl_VertexID%6; float i=float(id);
  vec2 q=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1))[c];
  vec3 B=uType<.5?vec3(34.,24.,34.):vec3(30.,20.,30.); vec3 p=vec3(h(i+.1),h(i+.37),h(i+.71))*B;
  float v=uType<.5?26.+8.*h(i):1.3+h(i); p.y-=uT*v; p.x+=uT*(uType<.5?3.:.7);
  if(uType>.5) p.xz+=vec2(sin(uT*.9+i),cos(uT*.7+i*1.3))*.5;
  p=mod(p-uOeil,B)-B*.5+uOeil;
  float d=length(p-uOeil); vA=smoothstep(17.,9.,d)*smoothstep(2.5,6.,d); vQ=q;
  if(uType<.5) p+=uDroite*q.x*.0045+vec3(.12,1.,0.)*q.y*.5; else p+=(uDroite*q.x+vec3(0,1,0)*(q.y*2.-1.))*(.02+.022*h(i+5.));
  gl_Position=uVP*vec4(p,1.); }`
export const FS_METEO = /* glsl */ `#version 300 es
precision highp float; in float vA; in vec2 vQ; uniform float uType; uniform vec3 uLum; out vec4 o;
${PLAGE}
void main(){ float a=vA; if(uType>.5){ float r=length(vec2(vQ.x,vQ.y*2.-1.)); a*=smoothstep(1.,.3,r); o=vec4(serrer(uLum*1.5),a*.9); }
  else o=vec4(serrer(uLum*1.15),a*.2); }`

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
vec3 pos(vec2 q){ float z=texture(uProf,q).r; vec4 p=uInvP*vec4(vec3(q,z)*2.-1.,1.); return p.xyz/p.w; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 P=pos(vQ); if(-P.z>220.){ o=vec4(1.,1.,.5,1); return; }
  vec2 t=1./vec2(textureSize(uProf,0));
  vec3 a=pos(vQ+vec2(t.x,0))-P, a2=P-pos(vQ-vec2(t.x,0)); vec3 b=pos(vQ+vec2(0,t.y))-P, b2=P-pos(vQ-vec2(0,t.y));
  vec3 N=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
  // deux portées d'un coup : le contact au centre de la spirale, le volume à son bord
  float R=clamp(-P.z*.035,.7,2.6); float s=0., arete=0.; float an=h21(gl_FragCoord.xy)*6.283;
  for(int i=0;i<16;i++){ float f=(float(i)+.6)/16.; f*=f; float g=an+float(i)*2.39996;
    vec2 d=vec2(cos(g),sin(g))*(f*R+.03)*vec2(uP[0][0],uP[1][1])/(-P.z)*.5; vec3 v=pos(vQ+d)-P; float l=dot(v,v), n=dot(v,N);
    float pr=smoothstep(R*R*1.6,0.,l); s+=max(0.,n+.0015*P.z)/(sqrt(l)+.02)*pr; arete+=max(0.,-n-.004)/(sqrt(l)+.02)*step(l,.12); }
  o=vec4(pow(clamp(1.-s/16.*1.9,0.,1.),1.25),-P.z/300.,clamp(.5+arete*.05,0.,1.),1);
}`
export const FS_FLOU = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec4 c=texture(uA,vQ); vec2 s=c.rb*.3; float w=.3;
  for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=texture(uA,vQ+uDir*float(i)); float k=exp(-float(i*i)*.14)*.3*exp(-abs(q.g-c.g)*600./(1.+c.g*60.)); s+=q.rb*k; w+=k; }
  s/=w; o=vec4(s.x,c.g,s.y,1); }`
export const FS_SEUIL = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform float uSeuil;
${PLAGE}
void main(){ vec2 t=1./vec2(textureSize(uA,0)); vec3 c=vec3(0);
  // -1 : l'image compressée s'ouvre ; 0 : simple réduction ; au-dessus, le seuil des éclats
  for(int i=0;i<4;i++){ vec3 s=texture(uA,vQ+(vec2(i&1,i>>1)*2.-1.)*t).rgb; if(uSeuil<0.) s=ouvrir(s); s=min(s,vec3(12.)); float l=max(s.r,max(s.g,s.b)); c+=s*(uSeuil>0.?smoothstep(uSeuil,uSeuil*2.4,l):1.); }
  o=vec4(c*.25,1); }`
export const FS_FLOUG = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec3 c=texture(uA,vQ).rgb*.227; c+=(texture(uA,vQ+uDir*1.385).rgb+texture(uA,vQ-uDir*1.385).rgb)*.316; c+=(texture(uA,vQ+uDir*3.23).rgb+texture(uA,vQ-uDir*3.23).rgb)*.0703; o=vec4(c,1); }`

export const FS_FINAL = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uAO, uB1, uB2, uProf, uFlou; uniform vec2 uAstreEcran, uChamp, uPlans; uniform float uRayons, uExpo, uT, uNuit, uForceAO, uHalo, uPique; uniform vec3 uTeinte;
${PLAGE}
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// courbe filmique (Hable) : un pied qui creuse les ombres, une épaule qui retient les blancs
vec3 film(vec3 x){ return (x*(.22*x+.03)+.002)/(x*(.22*x+.3)+.06)-.0333; }
void main(){
  // un soupçon de piqué, borné par les voisins : la netteté sans liseré
  vec2 t=1./vec2(textureSize(uA,0)); vec3 m=texture(uA,vQ).rgb;
  vec3 a1=texture(uA,vQ+vec2(t.x,0)).rgb, a2=texture(uA,vQ-vec2(t.x,0)).rgb, a3=texture(uA,vQ+vec2(0,t.y)).rgb, a4=texture(uA,vQ-vec2(0,t.y)).rgb;
  vec3 mi=min(m,min(min(a1,a2),min(a3,a4))), ma=max(m,max(max(a1,a2),max(a3,a4))); m=clamp(m+(m-(a1+a2+a3+a4)*.25)*uPique,mi,ma);
  vec3 c=ouvrir(m); vec4 a=texture(uAO,vQ);
  // l'occlusion mord l'ombre plus que le plein soleil
  float clair=smoothstep(.25,1.6,dot(c,vec3(.3,.59,.11))*uExpo); float k=exp(-a.g*2.2)*uForceAO;
  c*=mix(vec3(1),mix(vec3(.13,.1,.11),vec3(1),mix(a.r,1.,clair*.4)),k); c*=1.+(a.b-.5)*.5*k*exp(-a.g*9.);
  // le lointain se fond, le nez dans l'herbe aussi ; puis un voile : la lumière bave un peu, comme dans un objectif
  float z=texture(uProf,vQ).r, zl=uPlans.x*uPlans.y/(uPlans.y-z*(uPlans.y-uPlans.x)); vec3 fl=texture(uFlou,vQ).rgb;
  c=mix(c,fl,uChamp.x*max(smoothstep(24.,150.,zl)*.62,smoothstep(1.5,.55,zl)*.8));
  c=mix(c,texture(uB2,vQ).rgb,(.07+.09*uChamp.y)*uHalo); c+=texture(uB1,vQ).rgb*(.1+.07*uChamp.y)*uHalo;
  if(uRayons>.01){ vec2 d=(uAstreEcran-vQ)/28.; vec2 p=vQ+d*h21(gl_FragCoord.xy); float s=0.;
    for(int i=0;i<28;i++){ s+=step(.99999,textureLod(uProf,p,0.).r)*(1.-float(i)/28.); p+=d; }
    c+=uTeinte*s/14.*uRayons*exp(-length(uAstreEcran-vQ)*2.2); }
  c=film(c*uExpo*2.6)/film(vec3(9.));
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  // étalonnage : ombres froides, lumières de miel
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,mix(1.14+.06*uChamp.y,1.02,uNuit)); c*=mix(vec3(1.),vec3(1.035,1.,.93),uChamp.y);
  c+=(vec3(-.008,.0,.016)*(1.-smoothstep(0.,.45,l))+vec3(.01,.004,-.012)*smoothstep(.4,.95,l))*(1.-uNuit);
  vec2 v=vQ-.5; c*=1.-dot(v,v)*.38;
  c+=(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/200.;
  o=vec4(c,1.);
}`
