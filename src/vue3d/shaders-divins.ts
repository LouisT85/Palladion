import { OCTETS } from './octets'
import { BRUIT, CIEL, PLAGE } from './shaders'

/*
 * ═════════════════════════ LES SHADERS DES DIEUX ═════════════════════════
 *
 * Le corps se peint à part, à demi-définition : un fantôme se recouvre lui-même,
 * et ne doit laisser voir ni son dos ni son bras à travers sa poitrine. On le
 * pose ensuite dans la scène avec sa propre profondeur : un toit peut le cacher.
 */
export const VS_DIEU = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; ${OCTETS}
uniform mat4 uVP; uniform vec4 uLieu; uniform vec3 uGeste; // place et lacet ; échelle, buste penché, bras qui s'abat
out vec3 vP, vN, vL; out vec4 vC; flat out int vMat;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
void main(){ deballer(); vec3 p=aPos, n=aNor.xyz; vL=p; vC=aCol; vMat=int(aMat.x+.5);
  mat2 b=rot(uGeste.z*aMat.w/255.); p.yz-=vec2(.95,0.); p.yz=b*p.yz; p.yz+=vec2(.95,0.); n.yz=b*n.yz;
  mat2 a=rot(uGeste.y*smoothstep(.6,.95,aPos.y)); p.y-=.64; p.yz=a*p.yz; p.y+=.64; n.yz=a*n.yz;
  p.y-=.66; p*=uGeste.x; mat2 r=rot(-uLieu.w); p.xz=r*p.xz; n.xz=r*n.xz; vP=p+uLieu.xyz; vN=n; gl_Position=uVP*vec4(vP,1.); }`

export const FS_DIEU = /* glsl */ `#version 300 es
precision highp float; in vec3 vP, vN, vL; in vec4 vC; flat in int vMat; out vec4 o;
uniform vec3 uOeil, uAmbHaut, uAmbBas, uAura; uniform vec2 uVie; uniform float uT, uBrume, uPied; // uVie : présence, éclat ; uPied : là où l'arme est plantée
${BRUIT}
${PLAGE}
${CIEL}
void main(){
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N;
  vec3 q=vL*vec3(9.,11.,9.); float n=(fbm(q.xy+vec2(uT*.03,-uT*.05))+fbm(q.zy*1.4+vec2(7.,-uT*.07)))*.55, fin=fbm(q.xy*5.+q.z*3.);
  // la nuée ronge le corps par le bas, et par grands trous tant qu'il n'est pas tout à fait là
  float bas=smoothstep(.70,.92,vL.y+(n-.5)*.3), la=smoothstep(0.,.3,uVie.x*1.35-n*.95-.05);
  float li=pow(1.-max(dot(N,V),0.),2.4);
  vec3 A=mix(pow(vC.rgb,vec3(2.2)),vec3(.62,.63,.66),.42)*(.72+.5*fin)*mix(vec3(1.),uAura/max(uAura.r,max(uAura.g,uAura.b)),.3); float nl=dot(N,uSoleil);
  vec3 col=A*(uSoleilCol*smoothstep(-.35,1.,nl)*.95+mix(uAmbBas,uAmbHaut,N.y*.5+.5)*1.1);
  // il porte sa propre lumière : elle monte de la nuée et court sur ses contours
  col+=uAura*uVie.y*(li*1.3+.05+A*(.3*smoothstep(1.05,.7,vL.y)+.2*max(-nl,0.)));
  float a=bas*la*mix(.74,1.,li)*uVie.x;
  if(vC.a>.15&&vC.a<.4){ // l'arme est de la même matière que lui, mais elle descend jusqu'au sol
    if(vP.y<uPied) discard; a=la*mix(.8,1.,li)*uVie.x; col+=uSoleilCol*pow(max(dot(reflect(-V,N),uSoleil),0.),18.)*.7+uAura*uVie.y*.18*max(N.y,0.); }
  if(vC.a>.5){ col=(uAura*4.5+.6)*uVie.y; a=max(a,bas*la*uVie.x); }
  if(vMat==10){ col=mix(uAura,vec3(1.),.35)*(2.4+.6*sin(uT*5.+vL.y*30.))*(.35+uVie.y); a=la*uVie.x; }
  col=mix(col,cielBase(-V),clamp(1.-exp(-dist*uBrume*.8),0.,.35));
  a=clamp(a,0.,1.); o=vec4(serrer(max(col,0.))*a,a);
}`

export const FS_POSER = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uA, uProf;
void main(){ vec2 t=1./vec2(textureSize(uProf,0)); vec4 c=vec4(0.);
  // le contour se fond dans l'air : sans cela, la demi-taille se verrait en marches d'escalier
  for(int i=0;i<9;i++){ vec2 d=vec2(i%3-1,i/3-1); c+=textureLod(uA,vQ+d*t,0.)*(d.x==0.?2.:1.)*(d.y==0.?2.:1.)/16.; } if(c.a<.004) discard;
  float z=1.; for(int i=0;i<9;i++) z=min(z,textureLod(uProf,vQ+vec2(i%3-1,i/3-1)*t,0.).r); gl_FragDepth=z; o=c; }`

/** ce que les dieux et les héros jettent sur le champ : eau, feu, lumière. Les numéros sont ceux de VOILE (dieux.ts) */
export const VS_DIVIN = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=3) in vec2 aUv; ${OCTETS}
layout(location=5) in vec4 iPos; layout(location=6) in vec4 iCol; layout(location=7) in vec4 iAnim; // avancement, force, réglage, graine
uniform mat4 uVP; uniform float uT;
${BRUIT}
out vec3 vP, vN, vL, vT; out vec2 vUv; flat out int vK; flat out vec4 vI;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
void main(){ deballer();
  vec3 p=aPos, n=aNor.xyz; int k=int(aMat.x+.5); vK=k; vI=iAnim; vUv=aUv; vL=p; vT=iCol.rgb; float g=iAnim.w;
  if(k==20) p.y*=iAnim.z;
  if(k==21) p+=n*(sin(p.y*26.+uT*8.+g)*.35+sin(p.y*61.-uT*13.+p.x*40.)*.25+(bruit(vec2(p.y*18.-uT*5.,p.x*30.+p.z*30.))-.5)*1.2)*.009;
  if(k==22){ // la vague court le long du mur, s'enroule et retombe
    float a=iPos.w+aUv.x*iAnim.z, v=aUv.y, e=1.-smoothstep(.8,1.,abs(aUv.x)); float w=bruit(vec2(a*16.,uT*1.6))*.6+bruit(vec2(a*47.,uT*2.7))*.4;
    float H=iAnim.x*e*(.55+.75*w); float r=iCol.w+mix(3.4,1.2,v)-sin(v*2.8)*(.3+.9*w)*min(1.,H*.4)+(bruit(vec2(a*60.,v*5.-uT*3.))-.5)*.5;
    vP=vec3(iPos.x+cos(a)*r,iPos.y+H*sin(v*1.75)*1.02,iPos.z+sin(a)*r); vL=vec3(w,H,e); vN=normalize(vec3(cos(a),.35+v,sin(a))); gl_Position=uVP*vec4(vP,1.); return; }
  if(k==23){ // le galop : les pattes par paires, l'échine qui se tend
    float f=uT*13.+g*6.283; if(aCol.a>.5){ float h=aCol.b*255./127.-1., a=sin(f+aCol.g*6.283+(aCol.r>.5?0.:2.6))*.85*smoothstep(.62,.1,p.y); vec2 c=vec2(.62,h); p.yz=rot(a)*(p.yz-c)+c; }
    p.y+=sin(f)*.07+sin(f+p.z*2.2)*.05; p+=n*(bruit(vec2(p.z*9.+uT*6.,p.y*9.+g))-.4)*.07*(1.+max(-p.z,0.)*2.); }
  if(k==24) p.y*=iAnim.z;
  p*=iCol.w; mat2 r=rot(-iPos.w); p.xz=r*p.xz; n.xz=r*n.xz; vP=p+iPos.xyz; vN=n; gl_Position=uVP*vec4(vP,1.); }`

export const FS_DIVIN = /* glsl */ `#version 300 es
precision highp float; in vec3 vP, vN, vL, vT; in vec2 vUv; flat in int vK; flat in vec4 vI; out vec4 o;
uniform vec3 uOeil, uAmbHaut; uniform float uT, uBrume;
${BRUIT}
${PLAGE}
${CIEL}
/** distance au bord de l'alvéole, puis son numéro */
vec3 ruche(vec2 p){ const vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-s*.5)/s.xyxy)+.5;
  vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s); vec4 r=dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+9.43); vec2 q=abs(r.xy); return vec3(.5-max(dot(q,s*.5),q.x),r.zw); }
void main(){
  vec3 V=uOeil-vP; float dist=length(V); V/=dist; vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N; float li=pow(1.-max(dot(N,V),0.),2.), f=vI.y; vec3 c=vT; float a=0.;
  vec3 jour=uSoleilCol*.35+uAmbHaut;
  if(vK==20){ // l'égide : des écailles d'or qui s'assemblent depuis le faîte, et se défont de même
    vec3 d=normalize(vL); vec2 q=d.xz/sqrt(1.+max(d.y,0.)); vec3 h=ruche(q*15.); float g=h21(h.yz+vI.w), rang=length(q);
    float t=rang*.72+g*.25, pose=smoothstep(t,t+.07,vI.x), neuf=pose*(1.-smoothstep(0.,.3,vI.x-t));
    float pres=smoothstep(5.,19.,dist), bord=smoothstep(min(.05,fwidth(h.x)*3.2+.002),0.,h.x) /* jamais plus de trois pixels, et rien sous le nez du chef */, creux=1.-smoothstep(0.,.5,h.x), onde=smoothstep(.9,1.,sin(rang*7.-uT*2.2+g*.6));
    a=pose*(bord*bord*(.5+.4*li)+.015+.16*li+creux*.05+onde*.1+neuf*.4)*f*smoothstep(0.,.05,vL.y+.03)*pres;
    c=mix(vT*vec3(1.5,1.3,.9),vec3(2.4,1.9,1.1),bord*.35+neuf*.5)*(1.+neuf*1.4);
  } else if(vK==21){ // l'eau vive : on voit le ciel dans ses bords, l'écume dans ses creux
    float e=bruit(vec2(vL.x*38.+vL.z*20.,vL.y*22.-uT*6.)), m=bruit(vec2(vL.y*60.-uT*9.,vL.x*70.)), use=smoothstep(vI.x,vI.x+.16,e*.6+m*.4+.02);
    vec3 R=reflect(-V,N); float s=pow(max(dot(R,uSoleil),0.),40.);
    c=mix(vT*(jour*.75+.12),cielBase(vec3(R.x,abs(R.y),R.z))*1.1,.2+.55*li)+uSoleilCol*s*1.4; c=mix(c,vec3(.85,.95,.97)*(jour*.8+.12),smoothstep(.6,.82,e*.65+m*.35)*.8); c+=vT*(.22+.5*li);
    a=(.62+.36*li)*use*f;
  } else if(vK==22){
    float v=vUv.y, e=bruit(vec2(vUv.x*90.*vI.z,v*7.-uT*5.)), m=bruit(vec2(vUv.x*260.*vI.z,v*20.-uT*8.)); float ec=smoothstep(.5,.85,v*.75+e*.45+m*.2-.12+(1.-vL.z)*.4);
    vec3 R=reflect(-V,N); c=mix(vT*(jour*.6+.05)*(.6+.7*v),cielBase(vec3(R.x,abs(R.y),R.z)),.15+.5*li); c=mix(c,vec3(.86,.94,.95)*(jour*.85+.08),ec);
    a=smoothstep(1.02,.8,v+m*.3-.15)*smoothstep(.05,.6,vL.y)*(.7+.3*ec)*f*smoothstep(0.,.12,vL.z);
  } else if(vK==23){ // un loup de feu : braise au ventre, flammes au dos, qui s'effilochent derrière
    float n=fbm(vec2(vL.z*3.4+uT*4.4,vL.y*5.+vL.x*4.+vI.w*9.)), m=bruit(vec2(vL.z*12.+uT*9.,vL.y*14.)), queue=smoothstep(.1,-1.3,vL.z);
    float k=1.-smoothstep(.2,.95,li+queue*.35+(n-.45)*.9); a=smoothstep(queue*.55-.12,queue*.55+.16,n*.75+m*.25)*f*(1.-.35*li);
    c=mix(vec3(.75,.05,.004),vec3(1.35,.27,.02),smoothstep(.1,.7,k)); c=mix(c,vec3(1.9,.85,.17),smoothstep(.72,1.,k)*.7);
    if(vL.z>.8&&abs(vL.y-.955)<.03&&abs(vL.x)>.05) c=vec3(4.,3.4,2.);
  } else if(vK==24){ // un fût de lumière : ses bords fondent, des poussières y montent
    float n=bruit(vec2(vUv.x*34.,vUv.y*2.-uT*.5))*.6+bruit(vec2(vUv.x*80.,vUv.y*9.-uT*1.6))*.4; a=pow(abs(dot(normalize(vN),vec3(V.x,0.,V.z))),1.6)*(.3+.85*n)*pow(1.-vUv.y,1.3)*f*.5; c=vT*1.6;
  } else if(vK==25){ // un écu : l'orbe, l'étoile, le bord ; il se dessine du centre vers le cercle
    float r=vI.z>.5?pow(pow(abs(vUv.x),5.)+pow(abs(vUv.y),5.),.2):length(vUv), an=atan(vUv.y,vUv.x);
    float b=smoothstep(.8,.86,r)*smoothstep(1.,.97,r), e=smoothstep(.03,0.,abs(r-.42))+smoothstep(.3,.1,r)*.6, ra=smoothstep(.75,1.,cos(an*8.))*smoothstep(.42,.5,r)*smoothstep(.8,.7,r);
    a=smoothstep(r*.8,r*.8+.2,vI.x*1.2)*(b*.85+e*.55+ra*.4+.1+li*.4)*f*(.85+.15*sin(uT*2.4+vI.w*6.)); c=mix(vT*1.2,vec3(1.5),b*.15);
  } else { // le sillage d'une lame : vif à la tête, fondu derrière
    float d=vI.x*1.7-vUv.x; a=smoothstep(0.,.02,d)*exp(-max(d,0.)*2.4)*smoothstep(0.,.12,vUv.y)*pow(1.-vUv.y,1.2)*2.4*f; c=mix(vT*2.2,vec3(3.,2.7,2.2),exp(-max(d,0.)*18.)); }
  if(a<.004) discard; o=vec4(serrer(mix(c,cielBase(-V),clamp(1.-exp(-dist*uBrume),0.,.7))),clamp(a,0.,1.)); }`

export const NB = { LUM: 10, ONDE: 6, BRULE: 10 } as const
/**
 * Leur lumière sur les murs, l'onde au sol, la terre brûlée, l'eau qui danse :
 * tout cela se lit dans la profondeur de l'image déjà peinte. Rien à remodeler,
 * et la pierre, l'herbe et les hommes la reçoivent pareillement.
 */
export const FS_EMPREINTE = /* glsl */ `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uA, uProf; uniform mat4 uInv; uniform vec3 uAmbHaut, uAmbBas; uniform float uT;
uniform int uNbL, uNbO, uNbB;
uniform vec4 uLum[${NB.LUM}], uLumC[${NB.LUM}];     // place, portée ; couleur, force
uniform vec4 uOnde[${NB.ONDE}], uOndeC[${NB.ONDE}]; // centre, rayon, largeur ; couleur, force
uniform vec4 uBrule[${NB.BRULE}], uBruleC[${NB.BRULE}]; // place, rayon ; présence, chaleur
uniform vec3 uOeil; uniform vec4 uDome; uniform vec2 uDomeC;          // centre, rayon ; aplatissement, force
uniform vec4 uEauMur, uEauC;                        // centre du mur, son rayon, angle ; couleur, force
uniform float uEauL;                                // demi-angle mouillé
${BRUIT}
${PLAGE}
${CIEL}
vec3 lieu(vec2 q){ vec4 p=uInv*vec4(vec3(q,textureLod(uProf,q,0.).r)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  vec4 m4=textureLod(uA,vQ,0.); vec3 m=m4.rgb; o=m4; if(textureLod(uProf,vQ,0.).r>.99999) return;
  vec2 t=1./vec2(textureSize(uProf,0)); vec3 P=lieu(vQ);
  vec3 a=lieu(vQ+vec2(t.x,0))-P, a2=P-lieu(vQ-vec2(t.x,0)), b=lieu(vQ+vec2(0,t.y))-P, b2=P-lieu(vQ-vec2(0,t.y));
  vec3 N=normalize(cross(dot(a,a)<dot(a2,a2)?a:a2,dot(b,b)<dot(b2,b2)?b:b2)+vec3(0.,1e-9,0.));
  // la couleur propre des choses, à peu près : ce qu'on voit, privé du jour qu'il fait
  vec3 c=max(ouvrir(m),0.), A=min(c/(mix(uAmbBas,uAmbHaut,.6)+uSoleilCol*.42+.004),vec3(.85)); float plat=smoothstep(.35,.8,N.y);
  for(int i=0;i<uNbB;i++){ // un cœur noir, des griffes autour, puis la braise qui s'éteint
    vec4 q=uBrule[i]; vec2 v=P.xz-q.xz; float d=length(v), r=q.w; if(d>r*2.2||abs(P.y-q.y)>.8) continue;
    float an=atan(v.y,v.x), g=bruit(vec2(an*5.+q.x,d*.6+q.z)), h=bruit(P.xz*3.1), k=smoothstep(1.05,.25,d/r-(g-.35)*1.1+(h-.5)*.3)*plat*uBruleC[i].x;
    c*=mix(vec3(1.),vec3(.13,.11,.1)*(.7+.6*h),k*.9); float ve=pow(max(1.-abs(2.*bruit(P.xz*4.7+q.xz)-1.),0.),9.); c+=vec3(1.8,.42,.06)*(ve*1.3+smoothstep(.5,0.,d/r)*.5)*k*uBruleC[i].y*(.75+.25*sin(uT*2.+h*9.)); }
  if(uEauC.w>0.){ // le mur ruisselle, et la lumière de l'eau y danse
    vec2 w=P.xz-uEauMur.xy; float an=atan(w.y,w.x), e=an-uEauMur.w; e=abs(atan(sin(e),cos(e))); float k=uEauC.w*(1.-smoothstep(uEauL*.8,uEauL,e))*smoothstep(6.5,3.,abs(length(w)-uEauMur.z))*smoothstep(12.,5.,P.y);
    vec2 s=mix(vec2(an*uEauMur.z,P.y),P.xz,plat); float v1=1.-abs(2.*bruit(s*1.1+vec2(uT*.7,-uT*.5))-1.), v2=1.-abs(2.*bruit(s*1.4-vec2(uT*.6,uT*.4)+9.)-1.);
    c*=1.-.3*k; c+=(A*.7+.03)*uEauC.rgb*k*(.35+4.*pow(max(v1,0.)*max(v2,0.),3.5)); }
  for(int i=0;i<uNbL;i++){ vec3 d=uLum[i].xyz-P; float q=dot(d,d), r=uLum[i].w; if(q>r*r) continue;
    float at=smoothstep(r*r,0.,q)/(1.+q*14./(r*r)); c+=A*uLumC[i].rgb*uLumC[i].w*at*(max(dot(N,d/sqrt(q+.01)),0.)*.85+.15); }
  for(int i=0;i<uNbO;i++){ vec4 q=uOnde[i]; vec2 v=P.xz-q.xy; float an=atan(v.y,v.x), d=length(v)+(bruit(vec2(an*7.,q.z*.3))-.5)*q.w*1.6-q.z;
    float k=(exp(-d*d/(q.w*q.w))+smoothstep(-q.w*7.,0.,d)*step(d,0.)*.3*bruit(vec2(an*16.,length(v)*.5)))*smoothstep(5.,.3,abs(P.y))*(.35+.65*plat); c+=(A*.9+.18)*uOndeC[i].rgb*uOndeC[i].w*k; }
  if(uDomeC.y>0.){ vec3 d=(P-uDome.xyz)*vec3(1.,1./uDomeC.x,1.); float e=length(d)-uDome.w; c+=(A+.12)*vec3(1.,.74,.34)*uDomeC.y*exp(-e*e*9.)*1.5*smoothstep(4.,16.,length(uOeil-P)); }
  o=vec4(serrer(max(c,0.)),m4.a); }`
