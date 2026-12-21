import type { Allure } from '../game/allure'
import { C, hex, MAT, Maillage, PAS, type Teinte } from './maillage'
import type { V3 } from './maths'
import * as G from './personnages'

/*
 * L'ATTIRAIL DE GUERRE. Les corps viennent du tailleur (terrain.ts) ; ici on les
 * arme. Chaque arme a son os propre, car un bouclier qui se lève ne suit pas le
 * bras qui le porte : il se présente de face. Voir `guerrier` dans les shaders.
 */
export const OS_G = { ARC: 9, CORDE: 10, TRAIT: 11, BOUCLIER: 12, LANCE: 13, CAPE: 14, ROUE: 15, TETE: 16, FRONDE: 17, VOL: 18, JAMBE_G: 1, JAMBE_D: 2, BRAS_G: 3, BRAS_D: 4 } as const

/** gestes de guerre : la partie entière dit lequel, la fraction où il en est */
export const COMBAT = { ESTOC: 4, TAILLE: 5, ARC: 6, TOUCHE: 7, GARDE: 8, FRONDE: 9, POUSSER: 10, ABRI: 11, GRIMPER: 12, ACCLAMER: 13, HAUT: 14 } as const

const B: Teinte = [230, 230, 230]
const CUIR = hex('#6b4a30')
const SOMBRE = hex('#7d5a34')
const NOIR = hex('#2b221c')
const DEFENSES = hex('#e6dcc0')
const ROUGE = hex('#8e2a1e')
const AZUR = hex('#2c5688')

/** la main droite, la gauche : les mêmes que dans `corps` et dans le shader */
const MD: V3 = [0.212, 0.516, 0.085]
const MG: V3 = [-0.212, 0.516, 0.085]
/** le milieu du bouclier au repos, tourné vers la gauche */
const BOUC: V3 = [-0.27, 0.62, 0.06]

const nu = (al: Partial<Allure>): Maillage =>
  G.habiller({ silhouette: 'tunique', carrure: 'moyenne', coiffure: 'rase', barbe: 'courte', parure: 'aucune', peau: '#c99568', poil: '#3b281b', tunique: '#ffffff', cape: null, ...al })

/** inscrit une valeur 0..1 dans les sommets posés par `f`, que le shader relit */
function marquer(m: Maillage, v: number, f: () => void): void {
  const de = m.n
  f()
  const b = m.tampon()
  for (let i = de; i < m.n; i++) b[i * PAS + 19] = Math.round(v * 255)
}

/** disque de bouclier, face à -X */
function disque(m: Maillage, y: number, z: number, r: number, x: number, ep: number, mat: number, t: Teinte, bombe = 0.86): void {
  m.poutre([x, y, z], [x - ep, y, z], r, mat, t, 20, r * bombe)
}
function rondache(m: Maillage, r: number, champ: number, t: Teinte, orne: Teinte): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  disque(m, y, z, r + 0.014, x + 0.015, 0.018, MAT.BRONZE, C.bronze, 1)
  disque(m, y, z, r, x, 0.035, champ, t)
  // l'emblème : un astre à huit rais, qui se lit de loin
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    m.poutre([x - 0.036, y + Math.sin(a) * 0.04, z + Math.cos(a) * 0.04], [x - 0.036, y + Math.sin(a) * r * 0.74, z + Math.cos(a) * r * 0.74], 0.017, MAT.UNI, orne, 5, 0.004)
  }
  disque(m, y, z, r * 0.24, x - 0.03, 0.03, MAT.BRONZE, C.bronze, 0.4)
  m.os = 0
}
/** le bouclier en huit des Achéens : deux lobes de cuir de bœuf */
function huit(m: Maillage, k: number, champ: number, t: Teinte): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  for (const s of [-1, 1]) {
    disque(m, y + s * 0.15 * k, z, 0.205 * k, x + 0.012, 0.018, MAT.UNI, NOIR, 1)
    disque(m, y + s * 0.15 * k, z, 0.19 * k, x, 0.045, champ, t, 0.8)
  }
  for (const [dy, dz, r] of [[0.2, 0.06, 0.05], [0.1, -0.08, 0.04], [-0.13, 0.05, 0.045], [-0.22, -0.05, 0.05]]) disque(m, y + dy * k, z + dz * k, r * k, x - 0.044, 0.006, MAT.UNI, DEFENSES, 0.9)
  m.poutre([x - 0.05, y - 0.27 * k, z], [x - 0.05, y + 0.27 * k, z], 0.02, MAT.UNI, SOMBRE, 6)
  m.os = 0
}
function lance(m: Maillage, long = 1.62): void {
  m.os = OS_G.LANCE
  const [x, , z] = MD
  m.poutre([x, 0.03, z], [x, long, z], 0.0125, MAT.BOIS, C.boisClair, 6)
  m.poutre([x, long - 0.02, z], [x, long + 0.05, z], 0.017, MAT.BRONZE, SOMBRE, 6, 0.03)
  m.poutre([x, long + 0.05, z], [x, long + 0.2, z], 0.03, MAT.BRONZE, C.pierreClaire, 6, 0.002)
  m.poutre([x, 0.05, z], [x, -0.04, z], 0.016, MAT.BRONZE, SOMBRE, 5, 0.002)
  m.os = 0
}
/** la lame prolonge le poing, un peu vers le bas : au bout du coup, elle est à plat */
function lame(m: Maillage, hache = false): void {
  m.os = OS_G.BRAS_D
  const [x, y, z] = MD
  const p = (l: number, h = 0): V3 => [x, y - l * 0.45 + h * 0.9, z + l * 0.89 + h * 0.45]
  m.poutre(p(-0.07), p(hache ? 0.42 : 0.07), 0.014, MAT.BOIS, hache ? C.bois : C.boisSombre, 6)
  if (hache) for (const s of [0, 1]) m.quad(p(0.33), p(0.41), p(0.45, -0.15), p(0.27, -0.13), MAT.BRONZE, s ? SOMBRE : C.bronze)
  else {
    m.poutre([x - 0.045, p(0.07)[1], p(0.07)[2]], [x + 0.045, p(0.07)[1], p(0.07)[2]], 0.012, MAT.BRONZE, SOMBRE, 5)
    m.poutre(p(0.07), p(0.36), 0.019, MAT.BRONZE, C.pierreClaire, 4, 0.022)
    m.poutre(p(0.36), p(0.52), 0.022, MAT.BRONZE, C.pierreClaire, 4, 0.002)
  }
  m.os = 0
}
function cimier(m: Maillage, haut: number, mat: number, t: Teinte): void {
  for (let i = 0; i < 9; i++) {
    const a = 0.75 - i * 0.29
    const [y, z] = [1.125 + Math.cos(a) * 0.1, -0.01 + Math.sin(a) * 0.102]
    m.poutre([0, y, z], [0, y + Math.cos(a) * haut, z + Math.sin(a) * haut - 0.012], 0.019, mat, t, 5, 0.026)
  }
}
/** casque troyen : calotte de bronze, joues couvertes, brosse à la couleur du camp */
function casqueTroyen(m: Maillage, haut = 0.07): void {
  m.sphere(0, 1.128, -0.01, 0.106, MAT.BRONZE, C.bronze, 14, 0.102)
  m.tour(0, 1.1, -0.008, [[0.11, 0], [0.11, 0.022]], 14, MAT.BRONZE, SOMBRE)
  for (const s of [-1, 1]) m.boite(s * 0.086, 1.025, 0.035, 0.012, 0.085, 0.055, MAT.BRONZE, C.bronze)
  m.boite(0, 1.06, 0.1, 0.014, 0.06, 0.012, MAT.BRONZE, C.bronze)
  cimier(m, haut, MAT.TEINTE, B)
}
/** casque achéen : rangs de défenses de sanglier cousues sur le cuir, queue de crin noir */
function casqueAcheen(m: Maillage, roi = false): void {
  m.sphere(0, 1.125, -0.01, 0.1, MAT.UNI, CUIR, 12, 0.112)
  for (let l = 0; l < 3; l++) {
    const r = 0.107 - l * 0.02
    const n = 13 - l * 2
    for (let i = 0; i < n; i++) {
      const a = ((i + (l % 2) * 0.5) / n) * Math.PI * 2
      m.poutre([Math.sin(a) * r, 1.118 + l * 0.04, Math.cos(a) * r - 0.01], [Math.sin(a) * (r - 0.017), 1.158 + l * 0.037, Math.cos(a) * (r - 0.017) - 0.01], 0.013, MAT.UNI, roi ? C.or : DEFENSES, 5, 0.007)
    }
  }
  for (const s of [-1, 1]) m.boite(s * 0.084, 1.025, 0.03, 0.014, 0.085, 0.05, MAT.UNI, CUIR)
  m.poutre([0, 1.22, -0.01], [0, 1.275, -0.01], 0.012, MAT.BRONZE, SOMBRE, 6, 0.02)
  const q: V3[] = [[0, 1.27, -0.01], [0, 1.3, -0.07], [0, 1.24, -0.15], [0, 1.1, -0.18], [0, 0.97, -0.17]]
  for (let i = 0; i < 4; i++) m.poutre(q[i], q[i + 1], [0.018, 0.028, 0.032, 0.026][i], MAT.UNI, roi ? ROUGE : NOIR, 7, [0.028, 0.032, 0.026, 0.006][i])
  if (roi) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.poutre([s * (0.09 + i * 0.022), 1.18 + i * i * 0.012, 0.03], [s * (0.112 + i * 0.022), 1.18 + (i + 1) ** 2 * 0.012, 0.03], 0.016 - i * 0.003, MAT.UNI, DEFENSES, 6, 0.013 - i * 0.003)
}
function cape(m: Maillage): void {
  m.os = OS_G.CAPE
  const N = 8
  const q = (i: number, j: number, r = 1): V3 => {
    const u = (i / N) * 2 - 1
    const v = j / N
    const l = 0.15 + v * 0.1
    return [Math.sin(u * 1.35) * l * r, 0.945 - v * 0.74, (-Math.cos(u * 1.35) * (0.115 + v * 0.1) - 0.012 + Math.sin(i * 2.4) * 0.016 * v) * r]
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      m.quad(q(i + 1, j + 1), q(i, j + 1), q(i, j), q(i + 1, j), MAT.TEINTE, B)
      m.quad(q(i, j + 1, 0.97), q(i + 1, j + 1, 0.97), q(i + 1, j, 0.97), q(i, j, 0.97), MAT.TEINTE, [90, 90, 90])
    }
  m.os = 0
  for (const s of [-1, 1]) m.sphere(s * 0.11, 0.935, 0.055, 0.02, MAT.BRONZE, C.or, 7)
  m.poutre([-0.11, 0.935, 0.055], [0.11, 0.935, 0.055], 0.008, MAT.BRONZE, C.or, 5)
}
/** corselet de lin blanc, à lambrequins : le fantassin troyen reste clair et bleu */
function lin(m: Maillage): void {
  m.galbe(0, 0, 0, [[0.136, 0.64], [0.14, 0.7], [0.161, 0.83], [0.146, 0.91], [0.09, 0.955]], 16, MAT.UNI, C.creme, 0.72)
  m.tour(0, 0.7, 0, [[0.147, 0], [0.15, 0.03]], 16, MAT.TEINTE, B, false, 0.73)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    m.dans(Math.sin(a) * 0.152, 0.5, Math.cos(a) * 0.117, a, () => m.boite(0, 0, 0, 0.055, 0.15, 0.012, MAT.UNI, C.creme))
  }
}
function baudrier(m: Maillage): void {
  const p = [0, 1, 2, 3, 4, 5, 6].map((i): V3 => {
    const a = (i / 6) * Math.PI
    return [Math.cos(a) * 0.13, 0.68 + (i / 6) * 0.24, Math.sin(a) * 0.122]
  })
  for (let i = 0; i < 6; i++) m.poutre(p[i], p[i + 1], 0.013, MAT.UNI, CUIR, 5)
}
function arc(m: Maillage): void {
  const [x, y, z] = MG
  m.os = OS_G.ARC
  // double courbure : le bois revient vers la corde aux deux bouts
  const p = Array.from({ length: 11 }, (_, i): V3 => {
    const u = i / 5 - 1
    return [x, y + u * 0.36, z + 0.02 - 0.13 * Math.abs(u) ** 1.7 + (Math.abs(u) > 0.9 ? 0.035 : 0)]
  })
  for (let i = 0; i < 10; i++) m.poutre(p[i], p[i + 1], 0.0135 - Math.abs(i - 4.5) * 0.0012, MAT.BOIS, i > 3 && i < 6 ? CUIR : C.boisClair, 6)
  m.os = OS_G.CORDE
  const c: V3 = [x, y, z - 0.09]
  m.poutre([x, y - 0.35, z - 0.08], c, 0.0035, MAT.UNI, C.creme, 4)
  m.poutre(c, [x, y + 0.35, z - 0.08], 0.0035, MAT.UNI, C.creme, 4)
  m.os = OS_G.TRAIT
  trait(m, 0, 0.62)
  m.os = 0
  // le carquois, bandoulière et empennages
  m.poutre([0.09, 0.6, -0.15], [-0.07, 0.96, -0.15], 0.043, MAT.UNI, CUIR, 9, 0.05)
  for (let i = 0; i < 5; i++) m.poutre([-0.07 + (i - 2) * 0.014, 0.95, -0.15 + (i % 2) * 0.02], [-0.1 + (i - 2) * 0.018, 1.04, -0.15 + (i % 2) * 0.024], 0.004, MAT.UNI, C.creme, 4, 0.014)
  baudrier(m)
}
function trait(m: Maillage, z0: number, z1: number): void {
  m.poutre([0, 0, z0], [0, 0, z1 - 0.05], 0.006, MAT.BOIS, C.boisClair, 4)
  m.poutre([0, 0, z1 - 0.06], [0, 0, z1 + 0.02], 0.015, MAT.BRONZE, SOMBRE, 4, 0.001)
  for (const a of [0, 2.1, 4.2]) {
    const [c, s] = [Math.cos(a) * 0.026, Math.sin(a) * 0.026]
    m.quad([0, 0, z0 + 0.02], [0, 0, z0 + 0.13], [c, s, z0 + 0.1], [c, s, z0], MAT.UNI, C.creme)
  }
}

function soldat(): Maillage {
  const m = nu({})
  lin(m)
  casqueTroyen(m)
  rondache(m, 0.245, MAT.TEINTE, B, C.creme)
  lance(m)
  return m
}
function archer(): Maillage {
  const m = nu({ barbe: 'aucune' })
  // le bonnet phrygien : on reconnaît le tireur à sa pointe rabattue
  m.sphere(0, 1.13, -0.012, 0.103, MAT.TEINTE, B, 12, 0.096)
  m.poutre([0, 1.19, -0.03], [0, 1.27, 0.015], 0.062, MAT.TEINTE, B, 9, 0.036)
  m.sphere(0, 1.275, 0.025, 0.037, MAT.TEINTE, B, 8)
  m.tour(0, 1.1, -0.008, [[0.105, 0], [0.105, 0.022]], 14, MAT.UNI, C.creme)
  arc(m)
  return m
}
function frondeur(): Maillage {
  const m = nu({ coiffure: 'boucles', parure: 'bandeau', barbe: 'aucune' })
  baudrier(m)
  m.sphere(-0.17, 0.6, 0.02, 0.075, MAT.UNI, CUIR, 9, 0.085)
  m.os = OS_G.FRONDE
  const [x, y, z] = MD
  for (const s of [-1, 1]) m.poutre([x, y, z], [x + s * 0.012, y - 0.34, z], 0.005, MAT.UNI, C.creme, 4)
  m.sphere(x, y - 0.36, z, 0.03, MAT.UNI, C.pierreSombre, 7)
  m.os = 0
  return m
}
function acheen(epee: boolean): Maillage {
  const m = nu({ silhouette: 'armure', carrure: epee ? 'forte' : 'moyenne', barbe: 'longue', poil: '#241812' })
  casqueAcheen(m)
  huit(m, epee ? 1.1 : 1, MAT.TEINTE, B)
  if (epee) lame(m)
  else lance(m, 1.7)
  return m
}
function pillard(): Maillage {
  const m = nu({ coiffure: 'long', barbe: 'courte', poil: '#2a1c14' })
  // un bonnet de cuir, une peau de bête en travers des épaules
  m.sphere(0, 1.135, -0.012, 0.1, MAT.UNI, CUIR, 11, 0.086)
  m.galbe(0, 0, 0, [[0.15, 0.76], [0.172, 0.84], [0.155, 0.92], [0.08, 0.965]], 14, MAT.CHAUME, SOMBRE, 0.76)
  baudrier(m)
  m.os = OS_G.BOUCLIER
  disque(m, BOUC[1], BOUC[2], 0.19, BOUC[0] + 0.012, 0.016, MAT.UNI, NOIR, 1)
  disque(m, BOUC[1], BOUC[2], 0.177, BOUC[0], 0.028, MAT.TEINTE, B)
  disque(m, BOUC[1], BOUC[2], 0.05, BOUC[0] - 0.026, 0.02, MAT.UNI, DEFENSES, 0.6)
  lame(m, true)
  return m
}
/** les héros : la cape porte leur couleur, le bouclier celle de leur camp */
function heros(): Maillage {
  const m = nu({ silhouette: 'armure', carrure: 'forte', coiffure: 'long' })
  casqueTroyen(m, 0.13)
  cape(m)
  rondache(m, 0.27, MAT.UNI, AZUR, C.or)
  lance(m, 1.72)
  return m
}
function champion(): Maillage {
  const m = nu({ silhouette: 'armure', carrure: 'forte', barbe: 'longue' })
  casqueAcheen(m, true)
  cape(m)
  huit(m, 1.18, MAT.UNI, ROUGE)
  lance(m, 1.8)
  return m
}

/** une roue pleine de trois planches, cerclée ; `z` est l'essieu, relu par le shader */
const RAYON = 0.34
const essieu = (z: number) => (z + 4) / 6
function roue(m: Maillage, x: number, z: number, rais: boolean): void {
  m.os = OS_G.ROUE
  marquer(m, essieu(z), () => {
    const e = 0.035
    const n = 18
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
      m.poutre([x, RAYON + Math.sin(a) * (RAYON - 0.035), z + Math.cos(a) * (RAYON - 0.035)], [x, RAYON + Math.sin(b) * (RAYON - 0.035), z + Math.cos(b) * (RAYON - 0.035)], 0.035, MAT.BOIS, C.boisSombre, 6)
    }
    if (rais) for (let i = 0; i < 4; i++) m.poutre([x, RAYON, z], [x, RAYON + Math.sin(i * 1.571) * 0.3, z + Math.cos(i * 1.571) * 0.3], 0.018, MAT.BOIS, C.boisClair, 5)
    else {
      m.poutre([x - e, RAYON, z], [x + e, RAYON, z], RAYON - 0.03, MAT.BOIS, C.bois, 18)
      // deux traverses clouées tiennent les planches ensemble
      for (const s of [-1, 1]) for (const k of [-1, 1]) m.poutre([x + k * (e + 0.012), RAYON - 0.24, z + s * 0.12], [x + k * (e + 0.012), RAYON + 0.24, z + s * 0.12], 0.02, MAT.BOIS, C.boisSombre, 4)
    }
    m.poutre([x - 0.075, RAYON, z], [x + 0.075, RAYON, z], 0.055, MAT.BRONZE, SOMBRE, 8)
  })
  m.os = 0
}

/** bélier couvert ; l'origine est au pied du mur, devant l'affût, qui traîne derrière */
export function belier(): Maillage {
  const m = new Maillage(6)
  const L = 0.58
  for (const s of [-1, 1]) {
    m.poutre([s * L, RAYON, 0.15], [s * L, RAYON, -3.05], 0.06, MAT.BOIS, C.bois, 6)
    for (const z of [0, -1.45, -2.9]) {
      m.poutre([s * L, RAYON, z], [s * L, 1.42, z], 0.05, MAT.BOIS, C.bois, 6)
      m.poutre([s * L, 1.42, z], [0, 1.86, z], 0.042, MAT.BOIS, C.boisSombre, 6)
    }
    m.poutre([s * L, 1.42, 0.15], [s * L, 1.42, -3.05], 0.05, MAT.BOIS, C.bois, 6)
    for (const z of [-0.35, -2.55]) roue(m, s * 0.7, z, false)
  }
  for (const z of [-0.35, -2.55]) m.poutre([-0.78, RAYON, z], [0.78, RAYON, z], 0.035, MAT.BOIS, C.boisSombre, 6)
  // les barres où l'on pousse, une par rang de servants
  for (const z of [-0.42, -1.17, -1.92]) for (const s of [-1, 1]) m.poutre([s * 0.17, 0.74, z], [s * L, 0.74, z], 0.024, MAT.BOIS, C.boisClair, 5)
  m.poutre([0, 1.86, 0.2], [0, 1.86, -3.1], 0.05, MAT.BOIS, C.boisSombre, 6)
  // le toit : des peaux fraîches qui se chevauchent, contre le feu
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 2; j++) {
        const z = 0.28 - i * 0.57
        const [y0, y1] = j ? [1.62, 1.95] : [1.3, 1.69]
        const [x0, x1] = j ? [0.42, 0.0] : [0.82, 0.36]
        const t = [hex('#5a4030'), hex('#4e3b2a'), hex('#645040'), hex('#423224')][(i * 3 + j * 2 + (s > 0 ? 1 : 0)) % 4]
        const o = m.rnd() * 0.05
        // chaque peau recouvre la suivante : le bord avant est un doigt plus haut
        const p: V3[] = [[s * x0, y0 - o + 0.03, z], [s * x0, y0 - o, z - 0.63], [s * x1, y1, z - 0.63], [s * x1, y1 + 0.03, z]]
        const q = p.map(([x, y, w]): V3 => [x * 0.97, y - 0.025, w])
        m.quad(p[0], p[1], p[2], p[3], MAT.ENDUIT, t)
        m.quad(q[1], q[0], q[3], q[2], MAT.BOIS, C.boisSombre)
      }
  m.os = OS_G.TETE
  for (const z of [-0.45, -2.3])
    for (const s of [-1, 1]) {
      const de = m.n
      m.poutre([s * 0.05, 1.8, z], [s * 0.13, 0.84, z], 0.016, MAT.UNI, C.stucOcre, 5)
      // la corde pend du faîte : seul son bas accompagne la poutre
      const f = new Float32Array(m.tampon().buffer)
      for (let i = de; i < m.n; i++) m.tampon()[i * PAS + 19] = f[i * 8 + 1] < 1.3 ? 255 : 0
    }
  marquer(m, 1, () => {
    m.poutre([0, 0.84, -3.0], [0, 0.84, 0.45], 0.115, MAT.BOIS, C.boisClair, 12, 0.13)
    for (const z of [-2.3, -0.45, 0.2]) m.poutre([0, 0.84, z - 0.05], [0, 0.84, z + 0.05], 0.14, MAT.UNI, C.stucOcre, 12)
    // la tête de bélier : col, front, mufle, et les cornes enroulées
    const F: Teinte = hex('#6f5233')
    m.poutre([0, 0.84, 0.4], [0, 0.85, 0.6], 0.145, MAT.BRONZE, F, 12, 0.15)
    m.poutre([0, 0.85, 0.6], [0, 0.82, 0.76], 0.15, MAT.BRONZE, F, 12, 0.115)
    m.poutre([0, 0.82, 0.76], [0, 0.79, 0.86], 0.115, MAT.BRONZE, F, 12, 0.085)
    for (const s of [-1, 1]) {
      let q: V3 = [s * 0.1, 0.95, 0.58]
      for (let i = 1; i <= 11; i++) {
        const a = 1.9 - i * 0.48
        const r = 0.125 - i * 0.006
        const p: V3 = [s * (0.12 + i * 0.008), 0.85 + Math.sin(a) * r, 0.56 - Math.cos(a) * r]
        m.poutre(q, p, 0.036 - i * 0.0021, MAT.BRONZE, SOMBRE, 7, 0.034 - i * 0.0021)
        q = p
      }
      m.sphere(s * 0.1, 0.88, 0.72, 0.016, MAT.UNI, NOIR, 6)
    }
  })
  m.os = 0
  return m
}

/** char léger ; l'origine est au poitrail des chevaux, la caisse suit à 1,5 */
export const CAISSE = -1.55
function char(): Maillage {
  const m = new Maillage(12)
  for (const [s, robe] of [[-1, hex('#6a4229')], [1, hex('#8c6a4a')]] as [number, Teinte][]) {
    const x = s * 0.27
    m.os = 0
    m.poutre([x, 0.78, -0.72], [x, 0.76, 0.02], 0.155, MAT.UNI, robe, 12, 0.15)
    m.sphere(x, 0.78, -0.72, 0.165, MAT.UNI, robe, 11)
    m.sphere(x, 0.77, 0.02, 0.155, MAT.UNI, robe, 11)
    m.poutre([x, 0.82, 0.05], [x, 1.16, 0.26], 0.105, MAT.UNI, robe, 10, 0.065)
    m.poutre([x, 1.2, 0.24], [x, 1.03, 0.5], 0.072, MAT.UNI, robe, 9, 0.042)
    for (const e of [-1, 1]) m.poutre([x + e * 0.035, 1.23, 0.22], [x + e * 0.042, 1.31, 0.22], 0.018, MAT.UNI, robe, 5, 0.004)
    for (let i = 0; i < 6; i++) m.boite(x, 0.92 + i * 0.055, -0.03 + i * 0.036, 0.025, 0.1, 0.06, MAT.UNI, NOIR)
    m.poutre([x, 0.86, -0.86], [x, 0.42, -0.98], 0.035, MAT.UNI, NOIR, 6, 0.015)
    m.tour(x, 0.62, -0.05, [[0.162, 0], [0.162, 0.05]], 12, MAT.TEINTE, B)
    for (const [z, o] of [[0.02, OS_G.JAMBE_G], [-0.7, OS_G.JAMBE_D]] as const)
      for (const e of [-1, 1]) {
        m.os = e * s > 0 ? o : o === OS_G.JAMBE_G ? OS_G.JAMBE_D : OS_G.JAMBE_G
        m.poutre([x + e * 0.075, 0.68, z], [x + e * 0.075, 0.34, z], 0.058, MAT.UNI, robe, 7, 0.03)
        m.poutre([x + e * 0.075, 0.34, z], [x + e * 0.075, 0.05, z], 0.029, MAT.UNI, robe, 6, 0.024)
        m.poutre([x + e * 0.075, 0.06, z], [x + e * 0.075, 0, z + 0.01], 0.034, MAT.UNI, NOIR, 6, 0.042)
      }
  }
  m.os = 0
  m.poutre([-0.4, 0.95, 0], [0.4, 0.95, 0], 0.028, MAT.BOIS, C.boisClair, 6)
  m.poutre([0, 0.95, 0], [0, 0.4, CAISSE + 0.35], 0.03, MAT.BOIS, C.bois, 6)
  m.boite(0, 0.38, CAISSE, 0.74, 0.05, 0.62, MAT.BOIS, C.boisClair, true)
  for (let i = 0; i <= 10; i++) {
    const a = -1.75 + i * 0.35
    const b = a + 0.35
    const p = (u: number, y: number): V3 => [Math.sin(u) * 0.37, y, CAISSE + Math.cos(u) * 0.31]
    if (i === 10) break
    m.quad(p(a, 0.42), p(b, 0.42), p(b, 0.84), p(a, 0.84), MAT.TEINTE, B)
    m.quad(p(b, 0.42), p(a, 0.42), p(a, 0.84), p(b, 0.84), MAT.UNI, CUIR)
    m.poutre(p(a, 0.85), p(b, 0.85), 0.022, MAT.BOIS, C.boisSombre, 5)
  }
  m.poutre([-0.55, RAYON, CAISSE], [0.55, RAYON, CAISSE], 0.03, MAT.BOIS, C.boisSombre, 6)
  for (const s of [-1, 1]) roue(m, s * 0.5, CAISSE, true)
  return m
}

/** le haut de l'échelle s'appuie au mur ; on l'enfonce dans le sol selon la hauteur voulue */
export const ECHELLE = { haut: 6.4, pente: 0.085 }
function echelle(): Maillage {
  const m = new Maillage(7)
  const { haut: h, pente } = ECHELLE
  for (const s of [-1, 1]) m.poutre([s * 0.21, 0, 0], [s * 0.19, h, h * pente], 0.032, MAT.BOIS, C.bois, 6, 0.026)
  for (let y = 0.2; y < h; y += 0.27) m.poutre([-0.23, y, y * pente], [0.23, y, y * pente], 0.02, MAT.BOIS, C.boisClair, 5)
  return m
}
/** fagots jetés dans la douve, liés en radeau ; le dessus est à zéro */
function fascine(): Maillage {
  const m = new Maillage(14)
  for (let i = 0; i < 9; i++) m.poutre([-0.52 + i * 0.13, -0.075 + m.rnd() * 0.02, -0.85 - m.rnd() * 0.1], [-0.52 + i * 0.13, -0.075 + m.rnd() * 0.02, 0.85 + m.rnd() * 0.1], 0.07, MAT.BOIS, i % 2 ? C.bois : C.boisSombre, 7)
  for (const z of [-0.55, 0.55]) m.poutre([-0.6, -0.02, z], [0.6, -0.02, z], 0.03, MAT.UNI, C.stucOcre, 5)
  return m
}
function etendard(acheen: boolean): Maillage {
  const m = new Maillage(15)
  const z = -0.18
  m.poutre([0, 0.45, z], [0, 2.32, z], 0.015, MAT.BOIS, C.boisSombre, 6)
  m.poutre([0, 2.32, z], [0, 2.44, z], 0.03, MAT.BRONZE, C.bronze, 6, 0.003)
  const [champ, signe] = acheen ? [ROUGE, DEFENSES] : [AZUR, C.or]
  const N = 6
  const [l, h] = [0.62, 0.42]
  const p = (i: number, v: number): V3 => [0, 2.26 - h * v - (acheen ? 0 : (i / N) * 0.05 * (1 - 2 * v)), z - (i / N) * l]
  const pan = (u0: number, u1: number, v0: number, v1: number, t: Teinte, x: number) => {
    const q = (u: number, v: number): V3 => { const a = p(u * N, v); return [x, a[1], a[2]] }
    const e = (u: number) => Math.round(u * 255)
    m.panneau([q(u0, v1), q(u1, v1), q(u1, v0), q(u0, v0)], [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], [1, 0, 0], MAT.TISSU, t, [e(u0), e(u1), e(u1), e(u0)])
  }
  for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N]
    // la flamme achéenne se fend en deux langues ; la troyenne est carrée, rayée d'or
    if (acheen && i >= 4) for (const s of [0, 1]) pan(a, b, s ? 0.5 + (i - 3) * 0.12 : 0, s ? 1 : 0.5 - (i - 3) * 0.12, champ, 0)
    else pan(a, b, 0, 1, champ, 0)
    for (const x of [-0.006, 0.006]) {
      if (acheen) { if (i > 0 && i < 4) pan(a, b, 0.2 + (i === 2 ? 0 : 0.22), 0.4 + (i === 2 ? 0 : 0.4), signe, x) }
      else { pan(a, b, 0.06, 0.16, signe, x); pan(a, b, 0.84, 0.94, signe, x); if (i === 2 || i === 3) pan(a, b, 0.32, 0.68, C.creme, x) }
    }
  }
  return m
}
export function fleche(): Maillage {
  const m = new Maillage(4)
  m.os = OS_G.VOL
  trait(m, -0.62, 0)
  return m
}
function gravat(): Maillage {
  const m = new Maillage(16)
  const p = Array.from({ length: 8 }, (_, i): V3 => [((i & 1) - 0.5) * (0.8 + m.rnd() * 0.4), ((i >> 1) & 1) * (0.6 + m.rnd() * 0.25), ((i >> 2) - 0.5) * (0.6 + m.rnd() * 0.4)])
  for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) m.quad(p[a], p[b], p[c], p[d], MAT.TEINTE, [200, 200, 200])
  return m
}

/** tout ce que la bataille fait paraître : nom de file, modèle, ombre portée */
export const MODELES: [string, () => Maillage, boolean][] = [
  ['soldat', soldat, true],
  ['archer', archer, true],
  ['frondeur', frondeur, true],
  ['acheen', () => acheen(false), true],
  ['mercenaire', () => acheen(true), true],
  ['pillard', pillard, true],
  ['heros', heros, true],
  ['champion', champion, true],
  ['char', char, true],
  ['belier', belier, true],
  ['echelle', echelle, true],
  ['fascine', fascine, false],
  ['etendardA', () => etendard(true), true],
  ['etendardT', () => etendard(false), true],
  ['fleche', fleche, false],
  ['gravat', gravat, true],
]
