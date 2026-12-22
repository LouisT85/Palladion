/**
 * Normale, couleur et matière : quatre octets chacune, lus d'un bloc comme un
 * entier. Laisser WebGL les convertir (octets normalisés) obligeait le pilote de
 * Windows à recompiler chaque programme à son premier dessin : cinq secondes de
 * gel à l'ouverture, rien que pour les gens. `deballer()` s'appelle en tête de main.
 */
export const OCTETS = /* glsl */ `layout(location=1) in uint oNor; layout(location=2) in uint oCol; layout(location=4) in uint oMat;
vec4 aNor, aCol, aMat;
void deballer(){ uvec4 d=uvec4(0u,8u,16u,24u), o=uvec4(255u);
  aNor=max(vec4(ivec4(uvec4(oNor)<<(24u-d))>>24)/127.,-1.); aCol=vec4((uvec4(oCol)>>d)&o)/255.; aMat=vec4((uvec4(oMat)>>d)&o); }`
