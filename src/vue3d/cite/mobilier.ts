import { C, MAT, Maillage, type Teinte } from '../maillage'
import { borne, lisse, mix, norm, sub, type V3 } from '../maths'
import { courbe, nappe, TRAME, tube } from '../personnages'
import { nuancer, meler, P, type Atelier } from './commun'
import { botte, petale } from './ornements'

/*
 * ═══════════════════════════ LE MOBILIER DES RUES ═══════════════════════════
 *
 * Ce qui fait qu'une place vit : on y vend, on y boit, on y dépose une offrande.
 * Chaque pièce a deux états. Le gros œuvre se voit de l'autre bout de la rue et
 * arrête le passant ; le menu (une olive, une écaille, un dé d'enfant) part dans
 * `Atelier.fin`, que la ville ne montre qu'à qui s'approche.
 *
 * Rien ici ne tire dans le hasard du voisin : tout passe par `Atelier.apart`.
 */

// commun.ts nous importe aussi : rien de lui ne se lit avant le premier appel
const { PI, cos, sin, abs, max, floor, round, sqrt, hypot } = Math
const TAU = PI * 2
type Alea = () => number
/** un sommet de choix dans une liste */
const un = <T>(R: Alea, l: readonly T[]): T => l[floor(R() * l.length) % l.length]

/** une petite chose tournée, sans adoucir le profil : elle tient dans la main */
const petit = (m: Maillage, x: number, y: number, z: number, p: [number, number][], seg: number, mat: number, t: Teinte): void => m.galbe(x, y, z, p, seg, mat, t, 1, 1)
/** le dessus d'une olive : quinze sommets, il y en a des centaines */
export function bille(m: Maillage, x: number, y: number, z: number, r: number, h: number, t: Teinte): void {
  const o = m.sommet([x, y + h, z], [0, 1, 0], t, 0, 0, MAT.UNI)
  for (const [k, e] of [[0.72, 0.68], [1, 0]]) for (let i = 0; i < 7; i++) {
    const [s, c] = [sin((i / 6) * TAU), cos((i / 6) * TAU)]
    m.sommet([x + s * r * k, y + h * e, z + c * r * k], [s * k, e, c * k], t, 0, 0, MAT.UNI)
  }
  for (let i = 0; i < 6; i++) m.idx.push(o, o + 1 + i, o + 2 + i, o + 1 + i, o + 8 + i, o + 9 + i, o + 1 + i, o + 9 + i, o + 2 + i)
}

// ── La vannerie ──────────────────────────────────────────────────────────────
/** un panier : les brins montent et descendent entre les côtes, la torsade ferme le bord */
export function corbeille(m: Maillage, x: number, y: number, z: number, r: number, h: number, t: Teinte, o: { ez?: number; evase?: number; anses?: boolean } = {}): void {
  const { ez = 1, evase = 0.72, anses = false } = o
  const N = 18
  const tresse = (u: number, w: number) => cos(u * N * PI) * (round(w * 7) % 2 ? 1 : -1)
  nappe(m, N, 7, (u, w) => {
    const a = u * TAU
    const q = r * mix(evase, 1, sin((w * PI) / 2)) * (w === 0 ? 0.96 : 1) + 0.0035 * tresse(u, w) * (w > 0 ? 1 : 0)
    return [x + sin(a) * q, y + w * h, z + cos(a) * q * ez]
  }, { mat: MAT.CHAUME, boucle: true, uv: [r * 6, h * 1.4], t: (u, w) => nuancer(t, (0.62 + 0.42 * w) * (1 + 0.16 * tresse(u, w))) })
  // l'intérieur, sombre, et la torsade
  nappe(m, 12, 1, (u, w) => { const a = u * TAU; const q = r * mix(0.96, 0.7, w); return [x + sin(a) * q, y + h * (1 - 0.6 * w), z + cos(a) * q * ez] }, { mat: MAT.CHAUME, boucle: true, uv: [r * 6, h], t: (_, w) => nuancer(t, 0.7 - 0.4 * w) })
  tube(m, Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * TAU; return [x + sin(a) * r * 1.01, y + h, z + cos(a) * r * 1.01 * ez] }), (u) => 0.011 + 0.0025 * sin(u * TAU * 12), 4, 24, MAT.CHAUME, (u, w) => nuancer(t, 0.78 + 0.3 * abs(cos(w * PI * 12 + u * PI))))
  if (anses) for (const s of [-1, 1]) tube(m, [[x + s * r, y + h * 0.95, z - r * 0.32], [x + s * r * 1.16, y + h + r * 0.4, z - r * 0.16], [x + s * r * 1.16, y + h + r * 0.4, z + r * 0.16], [x + s * r, y + h * 0.95, z + r * 0.32]], () => 0.0095, 5, 9, MAT.CHAUME, nuancer(t, 0.8))
}
type Fruit = 'olive' | 'noire' | 'figue' | 'grenade' | 'poire' | 'raisin' | 'amande' | 'citron'
const FRUITS: Record<Fruit, { t: Teinte; r: number; ry: number; n: number }> = {
  olive: { t: [126, 134, 62], r: 0.019, ry: 0.015, n: 40 }, noire: { t: [58, 44, 52], r: 0.019, ry: 0.015, n: 40 }, amande: { t: [172, 122, 74], r: 0.021, ry: 0.013, n: 34 },
  figue: { t: [76, 54, 66], r: 0.031, ry: 0.033, n: 17 }, grenade: { t: [176, 56, 40], r: 0.043, ry: 0.041, n: 11 }, poire: { t: [206, 172, 74], r: 0.036, ry: 0.042, n: 13 }, raisin: { t: [88, 44, 66], r: 0.02, ry: 0.02, n: 38 }, citron: { t: [226, 190, 62], r: 0.033, ry: 0.029, n: 14 },
}
/** le tas, vu de loin : un dôme bosselé de la bonne couleur */
function comble(m: Maillage, x: number, y: number, z: number, r: number, h: number, t: Teinte, ez = 1): void {
  nappe(m, 14, 5, (u, w) => {
    const a = u * TAU
    const q = r * (1 - w)
    return [x + sin(a) * q, y + h * sqrt(max(0, 1 - (1 - w) ** 2)) + 0.012 * sin(a * 5 + w * 9) * sin(w * PI), z + cos(a) * q * ez]
  }, { mat: MAT.UNI, boucle: true, t: (u, w) => nuancer(t, 0.68 + 0.3 * w + 0.12 * sin(u * TAU * 5 + w * 14)) })
}
/** et de près : les fruits eux-mêmes, un par un */
function fruits(m: Maillage, R: Alea, x: number, y: number, z: number, r: number, h: number, f: Fruit, ez = 1): void {
  const { t, r: q, ry, n } = FRUITS[f]
  for (let i = 0; i < n; i++) {
    const d = sqrt((i + 0.5) / n) * 0.94
    const a = i * 2.39996 + R() * 0.5
    const p: V3 = [x + sin(a) * d * r, y + h * sqrt(max(0, 1 - d * d)) + ry * 0.45, z + cos(a) * d * r * ez]
    const c = nuancer(t, 0.78 + R() * 0.42)
    // les petits ne montrent jamais que leur dessus
    if (q > 0.03) m.sphere(p[0], p[1], p[2], q * (0.88 + R() * 0.2), MAT.UNI, c, 8, ry)
    else bille(m, p[0], p[1] - ry * 0.3, p[2], q * (0.92 + R() * 0.2), ry * 1.4, c)
    if (f === 'grenade') petit(m, p[0] + sin(a) * q * 0.5, p[1] + q * 0.72, p[2] + cos(a) * q * 0.5, [[0.008, 0], [0.007, 0.007], [0.015, 0.017]], 6, MAT.UNI, nuancer(c, 0.72))
    else if (f === 'figue') petit(m, p[0], p[1] + ry * 0.7, p[2], [[0.014, 0], [0.006, 0.014], [0.003, 0.024]], 5, MAT.UNI, [118, 128, 74])
    else if (f === 'poire') m.poutre([p[0], p[1] + ry * 0.9, p[2]], [p[0] + 0.006, p[1] + ry * 1.5, p[2]], 0.0025, MAT.UNI, C.boisSombre, 3)
  }
}

// ── La céramique ─────────────────────────────────────────────────────────────
export type Forme = 'amphore' | 'hydrie' | 'cratere' | 'oenochoe' | 'lecythe' | 'coupe' | 'skyphos'
const PROFILS: Record<Forme, [number, number][]> = {
  amphore: [[0.13, 0], [0.14, 0.03], [0.09, 0.055], [0.17, 0.2], [0.27, 0.42], [0.285, 0.56], [0.22, 0.7], [0.115, 0.77], [0.1, 0.86], [0.115, 0.94], [0.165, 0.97], [0.16, 1], [0.12, 0.99], [0.09, 0.9]],
  hydrie: [[0.13, 0], [0.14, 0.03], [0.1, 0.06], [0.2, 0.2], [0.31, 0.44], [0.31, 0.58], [0.2, 0.72], [0.1, 0.78], [0.095, 0.88], [0.17, 0.97], [0.165, 1], [0.12, 0.99], [0.08, 0.9]],
  cratere: [[0.2, 0], [0.21, 0.04], [0.12, 0.1], [0.24, 0.2], [0.34, 0.36], [0.345, 0.56], [0.32, 0.78], [0.41, 0.97], [0.4, 1], [0.34, 0.97], [0.28, 0.7], [0, 0.6]],
  oenochoe: [[0.14, 0], [0.15, 0.03], [0.21, 0.18], [0.26, 0.4], [0.22, 0.58], [0.115, 0.72], [0.095, 0.82], [0.14, 0.96], [0.12, 1], [0.08, 0.9]],
  lecythe: [[0.12, 0], [0.13, 0.03], [0.06, 0.08], [0.15, 0.14], [0.17, 0.34], [0.165, 0.62], [0.06, 0.71], [0.045, 0.84], [0.09, 0.97], [0.08, 1], [0.05, 0.96]],
  coupe: [[0.2, 0], [0.21, 0.05], [0.05, 0.12], [0.05, 0.36], [0.24, 0.5], [0.44, 0.78], [0.47, 1], [0.45, 0.99], [0.3, 0.7], [0, 0.58]],
  skyphos: [[0.2, 0], [0.21, 0.06], [0.24, 0.12], [0.34, 0.4], [0.37, 0.8], [0.36, 1], [0.34, 0.98], [0.3, 0.4], [0, 0.2]],
}
/** un vase tourné, sa frise et ses anses ; `code` est un des vases de TRAME, `n` le nombre de figures qui en font le tour */
export function ceramique(m: Maillage, x: number, y: number, z: number, k: number, f: Forme, code: number = TRAME.VASE, n = 6, lacet = 0, seg = k < 0.4 ? 14 : 18): void {
  const c = courbe(PROFILS[f].map(([r, h], i) => [i, r, h]))
  const L = (PROFILS[f].length - 1) * (seg > 20 ? 2 : 1)
  const at = (j: number) => c((borne(j, 0, L) / L) * (PROFILS[f].length - 1))
  const de = m.n
  // la matière se compte en figures et non en unités : on défait l'échelle du repère
  const e0 = 1 / hypot(...sub(m.monde([1, 0, 0]), m.monde([0, 0, 0])))
  for (let j = 0; j <= L; j++) {
    const [r, h] = at(j)
    const [a, b] = [at(j - 0.5), at(j + 0.5)]
    const e = hypot(b[0] - a[0], b[1] - a[1]) || 1
    for (let i = 0; i <= seg; i++) {
      const w = lacet + (i / seg) * TAU
      m.sommet([x + sin(w) * r * k, y + h * k, z + cos(w) * r * k], [(sin(w) * (b[1] - a[1])) / e, (a[0] - b[0]) / e, (cos(w) * (b[1] - a[1])) / e], [255, 255, 255], (i / seg) * n * e0, h * e0, MAT.TEINTE, code)
    }
  }
  for (let j = 0; j < L; j++) for (let i = 0; i < seg; i++) {
    const q = de + j * (seg + 1) + i
    m.idx.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1)
  }
  const noir: Teinte = code === TRAME.ROUGE || code === TRAME.VASE ? [34, 28, 28] : [150, 92, 60]
  const anse = (p: [number, number][], a: number, r: number) => tube(m, p.map(([q, h]): V3 => [x + sin(a) * q * k, y + h * k, z + cos(a) * q * k]), () => r * k, 5, 8, MAT.UNI, noir)
  const cote = [lacet + PI / 2, lacet - PI / 2]
  if (f === 'amphore') for (const a of cote) anse([[0.105, 0.93], [0.24, 0.92], [0.25, 0.8], [0.2, 0.68]], a, 0.022)
  else if (f === 'hydrie') { for (const a of cote) anse([[0.29, 0.5], [0.41, 0.55], [0.4, 0.64], [0.25, 0.64]], a, 0.024); anse([[0.12, 0.95], [0.27, 0.93], [0.27, 0.75], [0.2, 0.68]], lacet + PI, 0.022) }
  else if (f === 'cratere') for (const a of cote) anse([[0.33, 0.44], [0.47, 0.52], [0.46, 0.8], [0.39, 0.95]], a, 0.026)
  else if (f === 'oenochoe' || f === 'lecythe') anse([[0.08, 0.93], [0.2, 1], [0.24, 0.8], [0.19, 0.6]].map(([q, h]) => [q * (f === 'lecythe' ? 0.75 : 1), h * (f === 'lecythe' ? 0.96 : 1)] as [number, number]), lacet + PI, 0.022)
  else for (const a of cote) anse([[0.36, 0.72], [0.53, 0.82], [0.52, 0.93], [0.43, 0.9]], a, 0.02)
}

// ── Les étals ────────────────────────────────────────────────────────────────
/** 0 le verger, 1 la marée, 2 les étoffes, 3 le potier, 4 l'épicier et le fromager */
export type Metier = 0 | 1 | 2 | 3 | 4
const YT = 0.716

/** le poisson : un fuseau d'argent, le dos sombre, la queue en croissant ; `p` : la pente de la claie où il est couché de flanc */
function poisson(m: Maillage, x: number, y: number, z: number, lacet: number, l: number, dos: Teinte, p = 0): void {
  m.dans(x, y, z, lacet, () => {
    const c = courbe([[0, 0.004, 0.006], [0.12, 0.028, 0.045], [0.35, 0.046, 0.08], [0.65, 0.032, 0.058], [0.88, 0.012, 0.022], [1, 0.006, 0.018]])
    nappe(m, 10, 10, (u, w) => {
      const a = u * TAU
      const [e, h] = c(w)
      return [cos(a) * h * l, 0.03 * l + sin(a) * e * l + 0.02 * l * sin(w * PI) + p * cos(a) * h * l, (0.5 - w) * l]
    }, { mat: MAT.UNI, boucle: true, envers: true, t: (u, w) => (w < 0.19 ? nuancer(dos, 0.95) : meler(nuancer([232, 230, 220], 0.9 + 0.12 * sin(w * 60) * sin(u * 40)), nuancer(dos, 0.9 + 0.1 * sin(w * 44)), lisse(-0.95, -0.05, cos(u * TAU)))) })
    // la queue et la nageoire se couchent sur la claie, comme le reste
    const q = (x: number, z: number): V3 => [x * l, (0.034 + p * x) * l, z * l]
    for (const s of [-1, 1]) m.quad(q(0, -0.45), q(s * 0.125, -0.65), q(s * 0.05, -0.59), q(0, -0.55), MAT.UNI, nuancer(dos, 0.72))
    petale(m, q(0.07, 0.12), q(0.14, -0.08), 0.06 * l, [-p, 1, 0], 0, MAT.UNI, nuancer(dos, 0.62))
    m.sphere(0.022 * l, 0.056 * l, 0.41 * l, 0.017 * l, MAT.UNI, [232, 216, 160], 6)
    m.sphere(0.024 * l, 0.062 * l, 0.412 * l, 0.01 * l, MAT.UNI, [12, 12, 14], 5)
  })
}
/** un linge plié : des couches rondes au pli, qu'une main a aplanies */
const plie = (m: Maillage, x: number, y: number, z: number, w: number, d: number, h: number, t: Teinte): void =>
  nappe(m, 12, 4, (u, v) => {
    const a = u * TAU
    const [c, s] = [cos(a), sin(a)]
    return [x + (v - 0.5) * w, y + h * (0.5 + 0.5 * Math.sign(s) * abs(s) ** 0.5), z + Math.sign(c) * abs(c) ** 0.35 * d * 0.5 * (1 - 0.04 * (v === 0 || v === 1 ? 1 : 0))]
  }, { mat: MAT.TEINTE, boucle: true, envers: true, uv: [0.06, w / 9], trame: () => [TRAME.SEULE], t: (u, v) => nuancer(t, (0.78 + 0.26 * abs(sin(u * PI))) * (v === 0 || v === 1 ? 0.7 : 1)) })
/** une pièce d'étoffe pendue à sa perche, en tuyaux, l'ourlet tissé */
export function pendue(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, g = 0, nu = 16): void {
  const pli = (u: number) => sin(u * w * 34 + 1.4 * sin(u * 7 + g) + g)
  nappe(m, nu, 7, (u, v) => [x + (u - 0.5) * w * (1 - 0.06 * v), y - v * h + 0.012 * v * sin(u * 9 + g), z + (0.012 + 0.022 * v) * pli(u) + 0.02 * v], {
    mat: MAT.TEINTE, envers: true, uv: [w / 9 * 3.3, h / 9 * 3.3], trame: (_, v) => [TRAME.PROPRE + round(borne(((1 - v) * h) / 0.303, 0, 0.99) * 99)], t: (u) => nuancer(t, 0.84 + 0.2 * pli(u)),
  })
}
/** un ruban noué qui retombe, le bout en queue d'aronde */
export const ruban = (m: Maillage, x: number, y: number, z: number, l: number, w: number, t: Teinte, g = 0): void =>
  nappe(m, 2, 9, (u, v) => [x + (u - 0.5) * w * (1 - 0.15 * sin(v * PI)) + l * 0.07 * sin(v * 6 + g) * v, y - v * l + (v === 1 && u === 0.5 ? w * 0.7 : 0), z + l * 0.05 * sin(v * 8 + g * 2) * v], { mat: MAT.TEINTE, envers: true, uv: [0.012, l / 3], trame: () => [TRAME.SEULE], t: (_, v) => nuancer(t, 0.86 + 0.16 * sin(v * 8 + g * 2)) })
/** le poulpe mis à sécher, la tête en haut */
function poulpe(m: Maillage, x: number, y: number, z: number): void {
  const t: Teinte = [182, 110, 92]
  m.sphere(x, y - 0.06, z, 0.045, MAT.UNI, t, 9, 0.062)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    tube(m, [[x + sin(a) * 0.02, y - 0.1, z + cos(a) * 0.02], [x + sin(a) * 0.055, y - 0.17, z + cos(a) * 0.04], [x + sin(a) * 0.05, y - 0.29, z + cos(a) * 0.03], [x + sin(a + 0.6) * 0.075, y - 0.36 - (i % 3) * 0.03, z + cos(a + 0.6) * 0.045]], (u) => 0.0135 * (1 - 0.75 * u), 5, 8, MAT.UNI, (u, w) => nuancer(sin(u * TAU) > 0.4 ? [224, 176, 150] : t, 0.85 + 0.2 * abs(sin(w * 40))))
  }
  m.poutre([x, y, z], [x, y - 0.03, z], 0.004, MAT.UNI, C.boisSombre, 3)
}
/** l'ail ou l'oignon tressés par leurs fanes, le thym en bottes */
function tresse(m: Maillage, x: number, y: number, z: number, quoi: number): void {
  if (quoi === 2) return botte(m, x, y, z, 2)
  tube(m, [[x, y, z], [x + 0.006, y - 0.2, z + 0.02], [x, y - 0.42, z + 0.025]], (u) => 0.012 + 0.004 * sin(u * 60), 5, 14, MAT.CHAUME, P.chaume)
  for (let i = 0; i < 11; i++) {
    const [b, k] = [i * 2.2, 1 - i * 0.022]
    const t: Teinte = nuancer(quoi ? [158, 88, 54] : [234, 224, 204], 0.84 + (i % 3) * 0.08)
    m.galbe(x + sin(b) * 0.03, y - 0.12 - i * 0.032, z + 0.022 + cos(b) * 0.022, [[0, 0], [0.027 * k, 0.008], [0.034 * k, 0.026], [0.022 * k, 0.048], [0.006, 0.066]], 9, MAT.UNI, t, 1, 2)
  }
}
/** la balance de bronze, pendue à la perche */
function balance(m: Maillage, x: number, y: number, z: number): void {
  m.poutre([x, y, z], [x, y - 0.13, z], 0.005, MAT.UNI, C.boisSombre, 4)
  tube(m, [[x - 0.17, y - 0.155, z], [x - 0.08, y - 0.135, z], [x, y - 0.13, z], [x + 0.08, y - 0.145, z], [x + 0.17, y - 0.175, z]], (u) => 0.0045 + 0.005 * sin(u * PI), 6, 10, MAT.BRONZE, C.bronze)
  m.sphere(x, y - 0.13, z, 0.013, MAT.BRONZE, C.or, 7)
  for (const s of [-1, 1]) {
    const h = y - 0.165 - s * 0.01
    for (let k = 0; k < 3; k++) m.poutre([x + s * 0.17, h, z], [x + s * 0.17 + cos(k * 2.09) * 0.068, h - 0.21, z + sin(k * 2.09) * 0.068], 0.0032, MAT.BRONZE, C.bronze, 3)
    petit(m, x + s * 0.17, h - 0.235, z, [[0.004, 0], [0.045, 0.008], [0.074, 0.028], [0.07, 0.029], [0.04, 0.014], [0, 0.01]], 12, MAT.BRONZE, C.bronze)
  }
  for (let i = 0; i < 3; i++) m.sphere(x + 0.15 + i * 0.022, y - 0.392, z + (i % 2) * 0.02, 0.016, MAT.UNI, [176, 60, 42], 6)
}

/** un disque peint, à plat sur une planche face à +Z */
const disque = (m: Maillage, x: number, y: number, z: number, rx: number, ry: number, t: Teinte, a = 0, n = 12): void => {
  const o = m.sommet([x, y, z], [0, 0, 1], t, 0, 0, MAT.UNI)
  for (let i = 0; i <= n; i++) {
    const [u, v] = [cos((i / n) * TAU) * rx, sin((i / n) * TAU) * ry]
    m.sommet([x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a), z], [0, 0, 1], t, 0, 0, MAT.UNI)
    if (i) m.idx.push(o, o + i, o + i + 1)
  }
}
/** l'enseigne : on ne sait pas toujours lire, on sait reconnaître un poisson */
export function enseigne(m: Maillage, x: number, y: number, z: number, quoi: number, fond: Teinte, k = 1): void {
  m.dans(x, y, z, 0, () => {
    m.boite(0, -0.17, -0.012, 0.52, 0.34, 0.024, MAT.BOIS, C.boisSombre, true)
    m.quad([-0.24, -0.15, 0.0135], [0.24, -0.15, 0.0135], [0.24, 0.15, 0.0135], [-0.24, 0.15, 0.0135], MAT.UNI, fond)
    for (const s of [-1, 1]) {
      m.quad([-0.225, s * 0.128 - 0.005, 0.0145], [0.225, s * 0.128 - 0.005, 0.0145], [0.225, s * 0.128 + 0.005, 0.0145], [-0.225, s * 0.128 + 0.005, 0.0145], MAT.UNI, C.creme)
      m.poutre([s * 0.2, 0.17, 0], [s * 0.2, 0.3, 0], 0.006, MAT.CHAUME, C.chaume, 4)
    }
    const [c, z1, z2] = [C.creme, 0.0155, 0.0165]
    if (quoi === 0) {
      for (let i = 0; i < 10; i++) disque(m, [-0.06, -0.02, 0.02, 0.06, -0.04, 0, 0.04, -0.02, 0.02, 0][i], [0.05, 0.05, 0.05, 0.05, 0.012, 0.012, 0.012, -0.026, -0.026, -0.064][i], z1, 0.022, 0.022, i % 3 ? c : nuancer(c, 0.82), 0, 9)
      for (const s of [-1, 1]) disque(m, s * 0.05, 0.095, z1, 0.055, 0.022, [148, 168, 92], s * 0.35)
    } else if (quoi === 1) {
      disque(m, 0.02, 0, z1, 0.125, 0.052, c)
      m.quad([-0.19, -0.06, z1], [-0.08, 0, z1], [-0.19, 0.06, z1], [-0.155, 0, z1], MAT.UNI, c)
      disque(m, 0.095, 0.014, z2, 0.012, 0.012, fond)
      for (let i = 0; i < 3; i++) disque(m, 0.03 - i * 0.04, -0.004, z2, 0.004, 0.032, fond)
    } else if (quoi === 2) {
      disque(m, 0, -0.01, z1, 0.026, 0.085, c)
      m.quad([-0.004, -0.11, z1], [0.004, -0.11, z1], [0.004, 0.11, z1], [-0.004, 0.11, z1], MAT.UNI, c)
      disque(m, 0, -0.07, z2, 0.05, 0.013, C.or)
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) disque(m, s * (0.09 + i * 0.03), 0.03 * sin(i * 1.4), z1, 0.018, 0.006, c, 0.6 * s)
    } else if (quoi === 3) {
      disque(m, 0, -0.015, z1, 0.06, 0.072, c)
      m.quad([-0.022, 0.03, z1], [0.022, 0.03, z1], [0.026, 0.105, z1], [-0.026, 0.105, z1], MAT.UNI, c)
      m.quad([-0.03, -0.1, z1], [0.03, -0.1, z1], [0.02, -0.075, z1], [-0.02, -0.075, z1], MAT.UNI, c)
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) disque(m, s * (0.032 + 0.034 * sin((i / 4) * PI)), 0.095 - i * 0.018, z1, 0.008, 0.012, c)
      m.quad([-0.058, -0.02, z2], [0.058, -0.02, z2], [0.058, -0.002, z2], [-0.058, -0.002, z2], MAT.UNI, fond)
    } else {
      disque(m, 0, -0.012, z1, 0.115, 0.068, [222, 172, 100])
      for (const a of [-0.5, 0, 0.5]) disque(m, a * 0.12, -0.006, z2, 0.006, 0.05, [132, 86, 44], a)
      for (let i = 0; i < 3; i++) disque(m, (i - 1) * 0.05, 0.09 + (i % 2) * 0.012, z1, 0.007, 0.018, c, (i - 1) * -0.3)
    }
  }, k)
}

/** ce que l'on vend : les volumes d'abord, qui se voient de l'autre côté de la place */
function garnir(a: Atelier, R: Alea, q: Metier, vif: Teinte): void {
  const { m } = a
  const osier: Teinte = [168, 126, 74]
  /** le gradin du fond, qui présente la marchandise */
  const gradin = (h: number) => {
    m.boite(0, YT, -0.2, 1.5, h, 0.24, MAT.BOIS, nuancer(C.bois, 0.86), true)
  }
  if (q === 0) {
    gradin(0.12)
    const D: [Fruit, number, number, number][] = [['figue', -0.55, YT + 0.12, -0.2], ['poire', -0.08, YT + 0.12, -0.2], ['noire', 0.4, YT + 0.12, -0.2], ['grenade', -0.6, YT, 0.14], ['olive', -0.2, YT, 0.14], ['raisin', 0.2, YT, 0.14], ['citron', 0.6, YT, 0.14]]
    D.forEach(([f, x, y, z], i) => {
      const r = i < 3 ? 0.17 : 0.155
      const [h, c] = [0.1 + (i % 2) * 0.025, nuancer(osier, 0.85 + R() * 0.3)]
      // la corbeille tressée se pose sur un cône nu, qui la remplace de loin
      petit(m, x, y, z, [[r * 0.6, 0], [r * 0.82, h * 0.97]], 9, MAT.CHAUME, nuancer(c, 0.85))
      a.fin(({ m: f }) => corbeille(f, x, y, z, r, h, c, { ez: 0.84 }))
      comble(m, x, y + 0.085 + (i % 2) * 0.025, z, r * 0.9, 0.075, FRUITS[f].t, 0.84)
    })
  } else if (q === 1) {
    // les poissons brillent sur leurs claies, un bac de pierre garde les vivants
    // une claie en pente, pour que la pêche se voie de loin : trois rangs couchés de flanc sur la fougère
    const pente = (v: number) => YT + 0.025 + v * 0.2
    nappe(m, 8, 5, (u, v) => [-0.76 + u * 1.2, pente(v) + 0.006 * sin(u * 31 + v * 9), 0.31 - v * 0.42], { mat: MAT.UNI, t: (u, v) => nuancer([74, 98, 58], 0.76 + 0.34 * sin(u * 43) * sin(v * 17)) })
    for (const s of [-0.77, 0.45]) m.quad([s, YT, 0.32], [s, YT, -0.12], [s, YT + 0.25, -0.12], [s, YT + 0.055, 0.32], MAT.BOIS, C.bois)
    m.boite(-0.16, YT, 0.325, 1.24, 0.05, 0.02, MAT.BOIS, nuancer(C.bois, 1.1), true)
    const PECHE: [Teinte, number][] = [[[102, 132, 148], 0.29], [[196, 100, 78], 0.26], [[158, 146, 104], 0.31]]
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 + (r % 2); i++) {
      const o = [-0.62 + (i * 1.1) / (4 + (r % 2)) + (R() - 0.5) * 0.03, pente(0.14 + r * 0.31) + 0.012, 0.25 - r * 0.13, PI / 2 + (R() - 0.5) * 0.3, PECHE[r][1] * (0.94 + R() * 0.12), PECHE[r][0], 0.476] as const
      // de loin, un éclat de la bonne couleur
      m.dans(o[0], o[1], o[2], 0, () => m.quad([-0.34 * o[4], -0.003, -0.006], [0, -0.007, 0.004], [0.34 * o[4], -0.003, -0.006], [0, 0.006, -0.018], MAT.UNI, meler([226, 226, 218], o[5], 0.5)))
      a.fin(({ m: f }) => poisson(f, ...o))
    }
    m.boite(0.62, YT, 0.08, 0.3, 0.16, 0.42, MAT.PIERRE, C.pierreClaire)
    m.quad([0.5, YT + 0.162, 0.27], [0.74, YT + 0.162, 0.27], [0.74, YT + 0.162, -0.11], [0.5, YT + 0.162, -0.11], MAT.BRONZE, [58, 96, 104])
    for (let i = 0; i < 3; i++) a.fin(({ m: f }) => ceramique(f, -0.6 + i * 0.3, YT, -0.24, 0.3, 'amphore', TRAME.FRUSTE, 5, i))
  } else if (q === 2) {
    // garance, gaude, guède, noix de galle : des teintures de plantes, que le soleil a déjà passées
    const T = ([vif, [190, 150, 82], [104, 72, 98], [76, 104, 122], [156, 72, 54], [222, 206, 170], [110, 118, 80]] as Teinte[]).map((c) => meler(c, P.sable, 0.24))
    // les rouleaux debout au fond, les piles devant, trois pièces pendues à la perche
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - (i % 2); j++) plie(m, -0.58 + i * 0.38, YT + j * 0.052, 0.12 + (R() - 0.5) * 0.02, 0.3 + (R() - 0.5) * 0.03, 0.3, 0.052, T[(i * 3 + j * 2) % 7])
    for (let i = 0; i < 7; i++) {
      const x = -0.66 + i * 0.22
      tube(m, [[x, YT, -0.2], [x + (R() - 0.5) * 0.03, YT + 0.3 + (i % 3) * 0.05, -0.25]], () => 0.05, 10, 3, MAT.TEINTE, (u, w) => nuancer(T[(i * 2 + 1) % 7], (0.84 + 0.18 * sin(u * TAU * 2)) * (w > 0.9 ? 0.62 : 1)), 1, [0, 0, 1], () => [TRAME.SEULE], [0.035, 0.04])
    }
    for (let i = 0; i < 3; i++) pendue(m, -0.6 + i * 0.6, 2.0, -0.44, 0.52, 0.86 + (i % 2) * 0.12, T[[4, 1, 3][i]], i * 2.1)
  } else if (q === 3) {
    gradin(0.16)
    const D: [Forme, number, number, number, number, number][] = [['amphore', -0.56, 0.16, -0.2, 0.42, TRAME.VASE], ['hydrie', -0.18, 0.16, -0.2, 0.38, TRAME.ROUGE], ['cratere', 0.2, 0.16, -0.2, 0.34, TRAME.VASE], ['amphore', 0.56, 0.16, -0.2, 0.4, TRAME.FRUSTE], ['oenochoe', -0.62, 0, 0.13, 0.27, TRAME.ROUGE], ['coupe', -0.36, 0, 0.16, 0.2, TRAME.VASE], ['lecythe', -0.12, 0, 0.12, 0.29, TRAME.FRUSTE], ['skyphos', 0.1, 0, 0.17, 0.19, TRAME.VASE], ['oenochoe', 0.35, 0, 0.12, 0.26, TRAME.FRUSTE], ['coupe', 0.62, 0, 0.14, 0.21, TRAME.ROUGE]]
    // le rang du fond se lit de l'autre côté de la place ; le reste attend qu'on approche
    D.forEach(([f, x, y, z, k, c], i) => {
      const l = i * 0.9 + R() * 0.4
      const poser = (n: Maillage) => ceramique(n, x, YT + y, z, k, f, c, f === 'coupe' || f === 'skyphos' ? 8 : 6, l, 14)
      if (i < 4) poser(m)
      else a.fin((b) => poser(b.m))
    })
    // au sol, ce qui est trop grand pour la table
    ceramique(m, -1.12, 0, 0.16, 0.78, 'amphore', TRAME.VASE, 6, 0.5, 20)
    ceramique(m, -1.08, 0, -0.32, 0.62, 'hydrie', TRAME.FRUSTE, 6, 0.2, 18)
  } else {
    gradin(0.11)
    const E: Teinte[] = [[216, 142, 34], [146, 42, 32], [150, 110, 58], [228, 220, 204], [112, 104, 58], [94, 58, 40]]
    E.forEach((t, i) => {
      const x = -0.62 + i * 0.25
      petit(m, x, YT + 0.11, -0.2, [[0.05, 0], [0.095, 0.03], [0.11, 0.065], [0.1, 0.066], [0.06, 0.04]], 12, MAT.UNI, nuancer(C.argile, 0.86 + (i % 2) * 0.16))
      nappe(m, 12, 3, (u, w) => { const b = u * TAU; const r = 0.101 * (1 - w); return [x + sin(b) * r, YT + 0.165 + 0.115 * w ** 1.15, -0.2 + cos(b) * r] }, { mat: MAT.UNI, boucle: true, t: (_, w) => nuancer(t, 0.82 + 0.22 * w) })
    })
    // les fromages en meules, les pains en couronne
    for (let i = 0; i < 5; i++) petit(m, [-0.6, -0.37, -0.49, -0.6, -0.36][i], YT + [0, 0, 0.085, 0, 0][i], [0.18, 0.12, 0.13, -0.02, 0.27][i], [[0.1, 0], [0.112, 0.02], [0.112, 0.066], [0.1, 0.084], [0, 0.086]], 16, MAT.UNI, un(R, [[232, 210, 158], [214, 178, 110], [238, 226, 194]] as Teinte[]))
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = [0.06 + (i % 3) * 0.24, YT + (i > 2 ? 0.075 : 0), 0.12 + (i > 2 ? 0.05 : 0)]
      m.sphere(x + (i > 2 ? 0.1 : 0), y + 0.035, z, 0.112, MAT.UNI, nuancer([198, 142, 78], 0.85 + R() * 0.25), 12, 0.058)
    }
  }
}
/** et le menu, pour qui se penche */
function detailler(m: Maillage, q: Metier, vif: Teinte): void {
  const R = m.rnd
  if (q === 0) {
    const D: [Fruit, number, number, number, number][] = [['figue', -0.55, YT + 0.12, -0.2, 0], ['poire', -0.08, YT + 0.12, -0.2, 1], ['noire', 0.4, YT + 0.12, -0.2, 0], ['grenade', -0.6, YT, 0.14, 1], ['olive', -0.2, YT, 0.14, 0], ['raisin', 0.2, YT, 0.14, 1], ['citron', 0.6, YT, 0.14, 0]]
    D.forEach(([f, x, y, z, i], k) => {
      const r = (k < 3 ? 0.17 : 0.155) * 0.9
      fruits(m, R, x, y + 0.085 + i * 0.025, z, r, 0.078, f, 0.84)
      for (let j = 0; j < 4; j++) { const b = R() * 6.3; petale(m, [x + sin(b) * r * 0.8, y + 0.11 + i * 0.025, z + cos(b) * r * 0.66], [x + sin(b) * r * 1.35, y + 0.12 + i * 0.02, z + cos(b) * r * 1.1], 0.05, [0, 1, 0], 0.008, MAT.UNI, nuancer([104, 130, 66], 0.8 + R() * 0.4)) }
    })
    // une grenade ouverte montre ses grains
    m.sphere(-0.4, YT + 0.036, 0.29, 0.042, MAT.UNI, [176, 56, 40], 9, 0.036)
    disque(m, -0.4, YT + 0.04, 0.3335, 0.03, 0.028, [236, 208, 160])
    for (let i = 0; i < 14; i++) m.sphere(-0.4 + sin(i * 2.4) * 0.0062 * sqrt(i), YT + 0.04 + cos(i * 2.4) * 0.006 * sqrt(i), 0.335, 0.0058, MAT.UNI, [156, 18, 34], 5)
  } else if (q === 1) {
    for (let i = 0; i < 2; i++) poulpe(m, -0.55 + i * 0.24, 1.56, 0.6)
    // les coquilles, les éponges, le citron du bord de table
    for (let i = 0; i < 16; i++) petit(m, -0.72 + (i % 8) * 0.05 + R() * 0.02, YT, 0.345 + R() * 0.012, [[0.02, 0], [0.024, 0.006], [0.012, 0.018], [0, 0.022]], 7, MAT.UNI, nuancer(un(R, [[214, 188, 160], [94, 74, 92], [226, 206, 176]] as Teinte[]), 0.85 + R() * 0.3))
    for (let i = 0; i < 4; i++) m.sphere(0.52 + (i % 3) * 0.1, YT + 0.035 + (i > 2 ? 0.06 : 0), 0.3, 0.048, MAT.ENDUIT, [206, 164, 92], 8, 0.04)
    for (let i = 0; i < 64; i++) { const [x, v] = [-0.74 + ((i * 11) % 64) * 0.0182, (i % 4) / 3.2]; const [y, z] = [YT + 0.034 + v * 0.2, 0.31 - v * 0.42]; petale(m, [x, y + 0.012, z - 0.03], [x + (R() - 0.5) * 0.09, y - 0.004, z + 0.075], 0.022, norm([(R() - 0.5) * 0.6, 1, 0.45]), 0.006, MAT.UNI, nuancer([104, 138, 72], 0.66 + R() * 0.5)) }
    for (let i = 0; i < 3; i++) poisson(m, 0.56 + i * 0.06, YT + 0.15, 0.02 + i * 0.05, 1.2 + i * 0.3, 0.15, [86, 98, 106])
  } else if (q === 2) {
    // des écheveaux teints, des franges, un fuseau et ses pesons
    for (let i = 0; i < 6; i++) {
      const x = -0.75 + i * 0.1
      const t = meler(([[160, 66, 48], [72, 102, 122], [204, 162, 82], [104, 70, 98], [222, 206, 170], [108, 118, 78]] as Teinte[])[i], P.sable, 0.2)
      for (let j = 0; j < 3; j++) tube(m, [[x + (j - 1) * 0.012, 1.55, 0.6], [x + (j - 1) * 0.022, 1.42, 0.61], [x + (j - 1) * 0.017, 1.28 - j * 0.012, 0.6]], (u) => 0.013 + 0.006 * sin(u * PI), 6, 7, MAT.TEINTE, (u) => nuancer(t, 0.76 + 0.34 * abs(sin(u * PI * 3))), 1, [0, 0, 1], () => [TRAME.SEULE], [0.01, 0.03])
      m.poutre([x, 1.36, 0.6], [x, 1.33, 0.6], 0.026, MAT.UNI, nuancer(t, 0.7), 7)
    }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 19; k++) { const u = -0.715 + i * 0.38 + k * 0.0152; m.quad([u, YT + 0.004, 0.284 + (k % 3) * 0.004], [u + 0.003, YT + 0.004, 0.284 + (k % 3) * 0.004], [u + 0.004, YT + 0.03, 0.272], [u - 0.001, YT + 0.03, 0.272], MAT.UNI, nuancer(C.creme, 0.8 + (k % 2) * 0.1)) }
    m.poutre([0.55, YT + 0.215, 0.05], [0.78, YT + 0.22, 0.2], 0.007, MAT.BOIS, C.boisClair, 5)
    m.sphere(0.64, YT + 0.22, 0.11, 0.03, MAT.UNI, C.creme, 8, 0.028)
  } else if (q === 3) {
    // les coupes empilées, les lampes, une poignée de figurines
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) petit(m, -0.24 + j * 0.62, YT + i * 0.021, 0.29, [[0.03, 0], [0.052, 0.012], [0.062, 0.03], [0.058, 0.03], [0.03, 0.012]], 12, MAT.UNI, i % 2 ? [40, 32, 32] : nuancer(C.argile, 0.95))
    for (let i = 0; i < 5; i++) {
      const [x, z] = [-0.68 + i * 0.09, 0.31]
      petit(m, x, YT, z, [[0.022, 0], [0.034, 0.012], [0.026, 0.024], [0.012, 0.022]], 9, MAT.UNI, nuancer(C.argile, 0.8 + R() * 0.3))
      m.poutre([x, YT + 0.014, z + 0.025], [x, YT + 0.018, z + 0.052], 0.011, MAT.UNI, nuancer(C.argile, 0.85), 6, 0.007)
    }
    for (let i = 0; i < 4; i++) {
      const x = 0.62 + (i % 2) * 0.07
      petit(m, x - 0.03, YT + 0, 0.26 + floor(i / 2) * 0.05, [[0.022, 0], [0.014, 0.03], [0.02, 0.055], [0.008, 0.068], [0.013, 0.08], [0, 0.094]], 7, MAT.UNI, i % 2 ? C.creme : nuancer(C.argile, 1.1))
    }
  } else {
    // une meule entamée, le couteau, un rayon de miel qui coule
    petit(m, -0.14, YT, 0.29, [[0.07, 0], [0.078, 0.014], [0.078, 0.05], [0, 0.052]], 12, MAT.UNI, [240, 226, 188])
    m.dans(-0.14, YT + 0.053, 0.29, 0.6, () => m.quad([0, 0, 0], [0.078, 0, -0.02], [0.078, 0, 0.03], [0, 0, 0.002], MAT.UNI, [176, 132, 74]))
    m.poutre([-0.02, YT + 0.008, 0.33], [0.1, YT + 0.008, 0.3], 0.009, MAT.BRONZE, C.bronze, 5, 0.003)
    m.poutre([-0.09, YT + 0.01, 0.345], [-0.02, YT + 0.008, 0.33], 0.012, MAT.BOIS, C.bois, 6)
    m.boite(0.66, YT, 0.29, 0.16, 0.05, 0.1, MAT.UNI, [214, 146, 48])
    for (let i = 0; i < 15; i++) m.poutre([0.6 + (i % 5) * 0.03, YT + 0.05, 0.255 + floor(i / 5) * 0.034], [0.6 + (i % 5) * 0.03, YT + 0.0535, 0.255 + floor(i / 5) * 0.034], 0.013, MAT.UNI, [168, 98, 24], 6)
    for (let i = 0; i < 6; i++) for (const b of [0.4, 1.97]) m.dans(0.06 + (i % 3) * 0.24 + (i > 2 ? 0.1 : 0), YT + (i > 2 ? 0.075 : 0) + 0.092, 0.12 + (i > 2 ? 0.05 : 0), b, () => m.boite(0, 0, 0, 0.13, 0.006, 0.012, MAT.UNI, [126, 82, 42], true))
    for (let i = 0; i < 6; i++) m.poutre([-0.62 + i * 0.25, YT + 0.22, -0.2], [-0.57 + i * 0.25, YT + 0.33, -0.13], 0.006, MAT.BOIS, C.boisClair, 4, 0.004)
  }
  // l'ail et le thym laissent l'enseigne libre ; le poulpe et la laine ont pris leur place chez les autres
  if (q !== 1 && q !== 2) for (let i = 0; i < 3; i++) tresse(m, -0.74 + i * 0.17, 1.6, 0.6, (i + q) % 3)
  balance(m, 0.62, 1.58, 0.6)
  // les coutures des pièces, un nœud de corde à chaque perche
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) petit(m, s * 0.82, 1.53 + i * 0.014, 0.62, [[0.036, 0], [0.043, 0.007], [0.036, 0.014]], 7, MAT.CHAUME, nuancer(P.chaume, 0.9))
  void vif
}

/** un marchand et son auvent. `metier` : ce qu'il vend ; à défaut, l'endroit en décide */
export function etal(a: Atelier, x: number, z: number, rot: number, t: Teinte, metier?: Metier): void {
  const { m } = a
  // l'ancien étal tirait cinquante-sept fois : ses voisins gardent leur hasard
  for (let i = 0; i < 57; i++) m.rnd()
  a.dans(x, 0, z, rot, () => {
    const ou = m.monde([0, 0, 0])
    const q = metier ?? ((floor(abs(ou[0] * 4.2 + ou[2] * 4.7)) % 5) as Metier)
    a.apart(floor(abs(ou[0] * 131 + ou[2] * 71)) + 5, (R) => monter(a, R, q, t))
  })
}
function monter(a: Atelier, R: Alea, q: Metier, t: Teinte): void {
  const { m } = a
  const vif = meler(t, P.sable, 0.22)
  const ecru: Teinte = [226, 210, 176]
  for (let i = 0; i < 4; i++) m.boite((R() - 0.5) * 0.02, 0.66, -0.27 + i * 0.18, 1.62 + R() * 0.07, 0.055, 0.17, MAT.BOIS, nuancer(C.bois, 0.85 + R() * 0.3), true)
  for (const u of [-0.6, 0.6]) {
    for (const s of [-1, 1]) m.poutre([u, 0, s * 0.3], [u, 0.66, s * 0.12], 0.032, MAT.BOIS, C.boisSombre, 6)
    m.poutre([u, 0.3, -0.24], [u, 0.3, 0.24], 0.022, MAT.BOIS, C.boisSombre, 5)
  }
  // la nappe : elle déborde du plateau, casse au bord et tombe en tuyaux jusqu'au galon
  const devant: Teinte = q === 0 ? ecru : q === 1 ? [118, 146, 152] : q === 2 ? [214, 190, 140] : q === 3 ? [206, 182, 140] : [220, 196, 150]
  const h = 0.4
  const pli = (u: number) => sin(u * 41 + 1.6 * sin(u * 9 + q)) * 0.7 + sin(u * 17 + q * 2) * 0.3
  nappe(m, 30, 5, (u, w) => {
    const v = max(0, (w - 0.2) / 0.8)
    const e = w < 0.19 ? [YT - 0.002, 0.3] : w < 0.21 ? [YT, 0.364] : [YT - v * h * (1 + 0.05 * sin(u * 8 + q)), 0.366 + (0.006 + 0.026 * v) * (1 + pli(u)) * 0.5 + 0.012 * v]
    return [-0.83 + u * 1.66, e[0], e[1]]
  }, { mat: MAT.TEINTE, envers: true, uv: [0.62, 0.16], trame: (_, w) => [TRAME.PROPRE + round(borne(((1 - w) * h * 1.2) / 0.303, 0, 0.99) * 99)], t: (u, w) => nuancer(devant, w < 0.18 ? 0.98 : 0.82 + 0.2 * pli(u)) })
  for (const u of [-0.82, 0.82]) {
    m.poutre([u, 0, 0.62], [u * 0.99, 1.64, 0.62], 0.032, MAT.BOIS, C.boisSombre, 7, 0.027)
    m.poutre([u, 0, -0.5], [u * 1.01, 2.08, -0.5], 0.034, MAT.BOIS, C.boisSombre, 7, 0.028)
    m.poutre([u, 1.58, 0.66], [u, 2.02, -0.54], 0.024, MAT.BOIS, C.bois, 5)
  }
  m.poutre([-0.95, 1.58, 0.62], [0.95, 1.58, 0.62], 0.024, MAT.BOIS, C.bois, 6)
  m.poutre([-0.95, 2.02, -0.5], [0.95, 2.02, -0.5], 0.024, MAT.BOIS, C.bois, 6)
  // l'auvent : des lés cousus bord à bord, qui pèsent entre les perches ; le soleil a mangé la couleur au faîte
  const en = (u: number, v: number, e = 0): V3 => [-0.98 + u * 1.96, 1.625 + v * 0.45 - sin(v * PI) * (0.095 + 0.03 * sin(u * 9 + q)) - sin(u * PI) * 0.05 * sin(v * PI) + 0.012 * sin(u * 37 + q) * sin(v * PI) + e, 0.76 - v * 1.36]
  const n = [7, 6, 5, 8, 6][q]
  const lame = (i: number): Teinte => {
    const s = ([i % 2 ? ecru : vif, i === 0 || i === n - 1 ? ecru : vif, i % 2 ? nuancer(vif, 0.8) : vif, i % 2 ? ecru : vif, i === 2 ? vif : ecru] as Teinte[])[q]
    return nuancer(s, 0.92 + R() * 0.14)
  }
  for (let i = 0; i < n; i++) {
    const c = lame(i)
    const [u0, u1] = [i / n, (i + 1) / n]
    nappe(m, 3, 7, (u, v) => en(mix(u0, u1, u), v), { mat: MAT.TISSU, uv: [0.2, 0.9], t: (u, v) => nuancer(meler(c, ecru, 0.34 * lisse(0.45, 1, v)), 0.95 + 0.08 * sin(u * PI)) })
    // le lambrequin et sa frange, que le vent remue
    const b = (u: number, w: number): V3 => {
      const [p, f] = [en(mix(u0, u1, u), 0), abs(u * 2 - 1) ** 2.2]
      return [p[0], p[1] - w * (0.2 - 0.075 * f), p[2] + 0.01 + 0.012 * w * sin(u * PI * 2 + i)]
    }
    const c2 = q === 1 || q === 4 ? vif : c
    // les rangs du galon se dédoublent : la bande est tissée, pas fondue
    const rang = [0, 0.6, 0.602, 0.72, 0.722, 1]
    nappe(m, 4, 5, (u, w) => b(u, rang[round(w * 5)]), { mat: MAT.TISSU, envers: true, uv: [0.03, 0.02], trame: (_, w) => [round(rang[round(w * 5)] * 46)], t: (_, w) => (round(w * 5) === 2 || round(w * 5) === 3 ? nuancer(c2 === ecru ? vif : ecru, 0.95) : nuancer(c2, 0.9)) })
    a.fin(({ m: f }) => {
      for (let k = 0; k < 17; k++) {
        const [p, l] = [b((k + 0.5) / 17, 1), 0.045 + 0.012 * sin(k * 5 + i)]
        f.panneau([[p[0] - 0.0035, p[1] - l, p[2]], [p[0] + 0.0035, p[1] - l, p[2]], [p[0] + 0.005, p[1] + 0.006, p[2]], [p[0] - 0.005, p[1] + 0.006, p[2]]], [[0, 0], [0.01, 0], [0.01, 0.05], [0, 0.05]], [0, 0, 1], MAT.TISSU, nuancer(k % 2 ? ecru : c2, 0.86), [62, 62, 46, 46])
      }
    }, true)
  }
  // les pièces : la toile a plusieurs étés, et pas toujours le même tisserand
  for (let i = 0; i < 3; i++) {
    const [u, v, w, l] = [0.12 + R() * 0.66, 0.14 + R() * 0.5, 0.1 + R() * 0.07, 0.14 + R() * 0.12]
    const c = un(R, [nuancer(vif, 0.72), [198, 158, 96], [150, 132, 112], nuancer(ecru, 0.84)] as Teinte[])
    nappe(m, 2, 2, (p, s) => en(u + p * w + (R() - 0.5) * 0.008, v + s * l, 0.007), { mat: MAT.TISSU, uv: [0.1, 0.1], t: c })
    a.fin(({ m: f }) => { for (let k = 0; k < 7; k++) for (const s of [0, 1]) {
      const [p, r] = [en(u + ((k + 0.2) / 7) * w, v + s * l, 0.011), en(u + ((k + 0.7) / 7) * w, v + s * l, 0.011)]
      f.quad([p[0], p[1], p[2] + 0.005], [r[0], r[1], r[2] + 0.005], [r[0], r[1], r[2] - 0.005], [p[0], p[1], p[2] - 0.005], MAT.UNI, [92, 66, 44])
    } }, true)
  }
  // les tendeurs, un piquet, une amphore au frais dans l'ombre
  for (const s of [-1, 1]) {
    m.poutre([s * 0.94, 2.03, -0.5], [s * 1.1, 0.02, -1.0], 0.008, MAT.CHAUME, P.chaume, 4)
    m.poutre([s * 1.09, -0.06, -0.98], [s * 1.12, 0.16, -1.04], 0.022, MAT.BOIS, C.bois, 5)
  }
  garnir(a, R, q, vif)
  if (q !== 3) {
    ceramique(m, -1.1, 0, 0.14, 0.66 + R() * 0.12, R() < 0.5 ? 'amphore' : 'hydrie', un(R, [TRAME.VASE, TRAME.FRUSTE, TRAME.ROUGE]), 6, R() * 6, 16)
    const [bx, f] = [1.1, (['grenade', 'olive', 'amande', 'olive', 'figue'] as const)[q]]
    corbeille(m, bx, 0, 0.12, 0.21, 0.3, [172, 130, 78], { anses: true })
    comble(m, bx, 0.27, 0.12, 0.19, 0.1, FRUITS[f].t)
    a.fin((b) => fruits(b.m, b.m.rnd, bx, 0.27, 0.12, 0.19, 0.105, f), true)
  } else a.caisse(1.12, -0.08, 0.42, 0.3)
  a.fin((b) => detailler(b.m, q, vif), true)
  a.fin((b) => {
    enseigne(b.m, 0, 1.36, 0.63, q, ([vif, [62, 104, 122], [118, 46, 38], [150, 62, 40], [128, 88, 48]] as Teinte[])[q], 0.82)
  })
}

// ── Le feu ───────────────────────────────────────────────────────────────────
/** le brasero : trois pattes de lion, une vasque à godrons, des braises qui couvent sous la flamme */
export function brasero(a: Atelier, x: number, z: number, y = 0, k = 1): void {
  const { m } = a
  // sur les remparts, ils vont par neuf et ne se voient que d'en bas
  const pres = a.meuble
  a.dans(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) {
      const b = i * 2.094
      const p = (r: number, h: number): V3 => [cos(b) * r, h, sin(b) * r]
      tube(m, [p(0.235, 0.03), p(0.185, 0.16), p(0.14, 0.4), p(0.155, 0.62), p(0.225, 0.8)], (u) => 0.021 + 0.01 * (1 - u) ** 3 + 0.006 * u, pres ? 5 : 4, pres ? 7 : 5, MAT.BRONZE, (_, w) => nuancer(C.bronze, 0.72 + 0.35 * w))
      const [q, r] = [p(0.252, 0.026), p(0.23, 0.835)]
      a.fin(({ m: f }) => {
        f.sphere(q[0], q[1], q[2], 0.036, MAT.BRONZE, C.bronze, 7, 0.026)
        f.sphere(r[0], r[1], r[2], 0.03, MAT.BRONZE, C.or, 7)
      }, true)
    }
    tube(m, Array.from({ length: 10 }, (_, i): V3 => [cos((i / 9) * TAU) * 0.145, 0.42, sin((i / 9) * TAU) * 0.145]), () => 0.0095, pres ? 4 : 3, pres ? 12 : 9, MAT.BRONZE, C.bronze)
    nappe(m, pres ? 18 : 12, 8, (u, w) => {
      const b = u * TAU
      const [r, h] = courbe([[0, 0.02, 0.7], [0.2, 0.13, 0.735], [0.45, 0.235, 0.81], [0.7, 0.272, 0.9], [0.8, 0.312, 0.935], [0.88, 0.312, 0.952], [0.94, 0.27, 0.945], [1, 0.2, 0.905]])(w)
      return [cos(-b) * (r + (w > 0.15 && w < 0.7 ? 0.007 * abs(sin(b * 6)) : 0)), h, sin(-b) * (r + (w > 0.15 && w < 0.7 ? 0.007 * abs(sin(b * 6)) : 0))]
    }, { mat: MAT.BRONZE, boucle: true, t: (u, w) => (w > 0.9 ? [58, 46, 40] : nuancer(C.bronze, w > 0.72 ? 1.12 : 0.74 + 0.28 * abs(sin(u * TAU * 6)))) })
    // le lit de braise, qui suffit aux feux qu'on ne voit que du bas des murs ; puis chaque charbon
    m.tour(0, 0.9, 0, [[0.212, 0], [0, 0.022]], 9, MAT.UNI, [104, 48, 30])
    a.fin(({ m: f }) => { for (let i = 0; i < 13; i++) {
      const [b, r] = [i * 2.4, 0.235 * sqrt(i / 13)]
      f.sphere(cos(b) * r, 0.915 + 0.035 * (1 - r / 0.24), sin(b) * r, 0.042, i % 4 ? MAT.UNI : MAT.FEU, i % 4 ? ([[46, 36, 32], [150, 54, 24], [92, 78, 70]] as Teinte[])[i % 3] : [196, 72, 26], 5, 0.03)
    } }, true)
  }, k)
  a.flamme(x, y + 0.93 * k, z, 0.65 * k, 1.5 * k)
}

// ── La pierre ────────────────────────────────────────────────────────────────
/** un banc : l'assise creusée par l'usage, deux pattes de lion */
export function banc(a: Atelier, l: number): void {
  const { m } = a
  nappe(m, 10, 8, (u, w) => {
    // la coupe : un boudin adouci, et le creux où l'on s'assied
    const b = u * TAU
    const [c, s] = [cos(b), sin(b)]
    const x = (w - 0.5) * l
    const creux = 0.014 * sin(w * PI) ** 0.6 * max(0, s)
    return [x, 0.4 + Math.sign(s) * abs(s) ** 0.32 * 0.048 - creux, -Math.sign(c) * abs(c) ** 0.24 * 0.215]
  }, { mat: MAT.PIERRE, boucle: true, uv: [1.1, l], t: (u, w) => nuancer(C.pierreClaire, 0.88 + 0.16 * max(0, sin(u * TAU)) * (0.8 + 0.2 * sin(w * PI))) })
  for (const s of [-1, 1]) {
    const x = (s * l) / 2
    for (const g of [-0.44, 0.44]) m.sommet([x, 0.4, g], [s, 0, 0], C.pierreClaire, 0, 0, MAT.PIERRE)
    m.boite(x - s * 0.006, 0.355, 0, 0.014, 0.088, 0.41, MAT.PIERRE, nuancer(C.pierreClaire, 0.92), true)
    m.boite(x - s * 0.24, 0, 0, 0.15, 0.36, 0.24, MAT.PIERRE, nuancer(C.pierre, 1.05))
    for (const g of [-1, 1]) {
      tube(m, [[x - s * 0.24, 0.34, g * 0.1], [x - s * 0.24, 0.24, g * 0.175], [x - s * 0.24, 0.1, g * 0.145], [x - s * 0.24, 0.03, g * 0.185]], (u) => 0.062 - 0.02 * sin(u * PI), 7, 5, MAT.PIERRE, C.pierreClaire)
      a.fin(({ m: f }) => { for (const d of [-1, 0, 1]) f.sphere(x - s * 0.24 + d * 0.032, 0.026, g * 0.225, 0.024, MAT.PIERRE, C.pierreClaire, 6) }, true)
    }
  }
}
/** l'autel d'un carrefour : un dé mouluré, ses volutes, et ce que les passants y ont laissé */
export function autel(a: Atelier, k = 1, g = 0): void {
  const { m } = a
  a.dans(0, 0, 0, 0, () => {
    const t = P.marbre
    const etage = (y: number, h: number, w: number, d: number, c: Teinte) => m.boite(0, y, 0, w, h, d, MAT.MARBRE, c)
    etage(0, 0.1, 0.62, 0.5, nuancer(C.pierre, 1.04))
    etage(0.1, 0.06, 0.52, 0.4, t)
    etage(0.16, 0.46, 0.42, 0.31, nuancer(t, 0.97))
    etage(0.62, 0.05, 0.5, 0.38, t)
    m.boite(0, 0.67, 0, 0.55, 0.06, 0.43, MAT.MARBRE, nuancer(t, 1.03), true)
    // les deux bourrelets du dessus, comme des coussins roulés
    for (const s of [-1, 1]) m.poutre([s * 0.225, 0.755, -0.21], [s * 0.225, 0.755, 0.21], 0.05, MAT.MARBRE, t, 12)
    for (const [y, c] of [[0.575, P.rouge], [0.2, P.bleu]] as const) for (const s of [0, 1, 2, 3]) m.dans(0, y, 0, (s * PI) / 2, () => { const [w, d] = s % 2 ? [0.31, 0.21] : [0.42, 0.155]; m.quad([-w / 2, 0, d + 0.002], [w / 2, 0, d + 0.002], [w / 2, 0.026, d + 0.002], [-w / 2, 0.026, d + 0.002], MAT.UNI, c) })
    petit(m, 0, 0.73, 0, [[0.11, 0], [0.13, 0.018], [0.122, 0.024], [0.08, 0.012]], 14, MAT.BRONZE, C.bronze)
    a.fin((b) => {
      const R = b.m.rnd
      const n = b.m
      fruits(n, R, 0, 0.742, 0, 0.09, 0.05, g % 2 ? 'grenade' : 'figue')
      // la cire des lampes, des fleurs, un gâteau de miel, une boucle de cheveux dans son ruban
      for (const s of [-1, 1]) { petit(n, s * 0.09, 0.73, 0.165, [[0.022, 0], [0.034, 0.012], [0.026, 0.024], [0.012, 0.022]], 9, MAT.UNI, nuancer(C.argile, 0.95)); n.sphere(s * 0.09, 0.762, 0.178, 0.008, MAT.FEU, C.or, 5, 0.014) }
      for (let i = 0; i < 26; i++) {
        const u = i / 25
        const p: V3 = [mix(-0.2, 0.2, u), 0.6 - 0.36 * 4 * u * (1 - u) * 0.45, 0.17 + 0.01 * sin(i)]
        const b1 = i * 2.4
        petale(n, p, [p[0] + sin(b1) * 0.05, p[1] + cos(b1) * 0.035, p[2] + 0.02], 0.026, [0, 0.2, 1], 0.004, MAT.UNI, i % 4 ? nuancer([104, 126, 66], 0.8 + R() * 0.4) : [206, 74, 58])
      }
      for (let i = 0; i < 9; i++) { const b1 = R() * TAU; const r = 0.3 + R() * 0.14; petale(n, [sin(b1) * r, 0.012, cos(b1) * r * 0.85], [sin(b1) * r + 0.035, 0.014, cos(b1) * r * 0.85 + 0.02], 0.026, [0, 1, 0], 0.004, MAT.UNI, un(R, [[206, 74, 58], [226, 190, 82], [232, 220, 200]] as Teinte[])) }
    }, true)
    a.fin(({ m: f }) => {
      ceramique(f, 0.24, 0.1, 0.3, 0.2, 'oenochoe', TRAME.VASE, 6, 0.4)
      ceramique(f, -0.26, 0.0, 0.31, 0.13, 'coupe', TRAME.ROUGE, 8)
    })
  }, k)
}

// ── Le pas des portes ────────────────────────────────────────────────────────
/** un pot et sa plante : basilic en boule, laurier, câpres qui retombent */
export function pot(m: Maillage, R: Alea, x: number, z: number, k: number, y = 0): void {
  const t = nuancer(un(R, [C.argile, P.terre, [188, 108, 70], [206, 178, 132]] as Teinte[]), 0.85 + R() * 0.25)
  m.galbe(x, y, z, [[0.1 * k, 0], [0.13 * k, 0.05 * k], [0.165 * k, 0.2 * k], [0.15 * k, 0.27 * k], [0.18 * k, 0.29 * k], [0.18 * k, 0.32 * k], [0.15 * k, 0.32 * k], [0.13 * k, 0.27 * k], [0, 0.27 * k]], 14, MAT.ENDUIT, t, 1, 2)
  m.tour(x, y + 0.17 * k, z, [[0.158 * k, 0], [0.168 * k, 0.012 * k], [0.164 * k, 0.03 * k]], 14, MAT.UNI, R() < 0.5 ? P.rouge : nuancer(t, 0.7))
  const port = R()
  const c: Teinte = un(R, [[96, 128, 62], [118, 138, 72], [122, 140, 98]] as Teinte[])
  const n = 34
  for (let i = 0; i < n; i++) {
    const [b, e] = [i * 2.4, sqrt((i + 0.5) / n)]
    const h = port < 0.3 ? 0.34 : port < 0.65 ? 0.22 : 0.12
    const p: V3 = [x + sin(b) * e * 0.1 * k, y + 0.27 * k, z + cos(b) * e * 0.1 * k]
    const q: V3 = [x + sin(b) * e * (port < 0.65 ? 0.2 : 0.3) * k, y + (0.29 + h * (1 - 0.7 * e * e) - (port < 0.65 ? 0 : 0.14 * e * e)) * k, z + cos(b) * e * (port < 0.65 ? 0.2 : 0.3) * k]
    petale(m, [mix(p[0], q[0], 0.45), mix(p[1], q[1], 0.45), mix(p[2], q[2], 0.45)], q, 0.075 * k, norm([sin(b) * e, 0.9, cos(b) * e]), 0.012 * k, MAT.UNI, nuancer(c, 0.62 + 0.5 * (i / n < 0.5 ? 1 : 0.62) + R() * 0.24))
    if (port > 0.4 && i % 5 === 0) m.sphere(q[0], q[1] + 0.012 * k, q[2], 0.017 * k, MAT.UNI, port > 0.7 ? [226, 214, 196] : [188, 66, 62], 5)
  }
}
/** l'outre de chèvre, gonflée d'eau, les pattes nouées */
export function outre(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const t: Teinte = [126, 84, 52]
  m.dans(x, y, z, 0, () => {
    nappe(m, 12, 10, (u, w) => {
      const b = u * TAU
      const [r, e] = courbe([[0, 0.012, 0], [0.1, 0.03, 0], [0.25, 0.09, 0.01], [0.55, 0.135, 0.02], [0.85, 0.11, 0.015], [1, 0.01, 0]])(w)
      return [sin(b) * r * 1.1, -w * 0.5, e + cos(b) * r * 0.8]
    }, { mat: MAT.TEINTE, boucle: true, envers: true, uv: [0.08, 0.055], trame: () => [TRAME.POIL], t: (u, w) => nuancer(t, 0.8 + 0.3 * (0.5 + 0.5 * cos(u * TAU)) * (1 - 0.3 * w)) })
    for (const [s, h] of [[-1, -0.16], [1, -0.16], [-1, -0.42], [1, -0.42]]) m.poutre([s * 0.1, h, 0.02], [s * 0.165, h - 0.05, 0.03], 0.03, MAT.UNI, nuancer(t, 0.8), 6, 0.014)
    m.poutre([0, 0.03, 0], [0, -0.02, 0], 0.017, MAT.UNI, [70, 46, 32], 6)
    tube(m, [[-0.1, -0.13, 0.02], [-0.06, 0.06, 0.0], [0, 0.12, -0.02], [0.06, 0.06, 0], [0.1, -0.13, 0.02]], () => 0.007, 4, 10, MAT.CHAUME, P.chaume)
  }, k)
}
/** ce qu'un enfant laisse derrière lui : un cheval à roulettes, une balle, des osselets, une toupie, une poupée */
export function jouets(m: Maillage, R: Alea, x: number, z: number, l: number): void {
  m.dans(x, 0, z, l, () => {
    const b: Teinte = [206, 158, 96]
    // le cheval à roulettes et sa ficelle
    tube(m, [[0, 0.14, -0.1], [0, 0.15, 0], [0, 0.145, 0.07], [0, 0.2, 0.105], [0, 0.245, 0.12]], (u) => 0.036 - 0.013 * u, 8, 8, MAT.UNI, (_, w) => (sin(w * 30) > 0.72 ? P.rouge : b))
    m.poutre([0, 0.255, 0.105], [0, 0.225, 0.17], 0.02, MAT.UNI, b, 7, 0.013)
    m.boite(0, 0.21, 0.085, 0.01, 0.055, 0.05, MAT.UNI, P.rouge, true)
    for (const s of [-1, 1]) for (const v of [-0.08, 0.07]) {
      m.poutre([s * 0.02, 0.13, v], [s * 0.026, 0.035, v], 0.011, MAT.UNI, nuancer(b, 0.9), 5)
      m.poutre([s * 0.036, 0.036, v], [s * 0.05, 0.036, v], 0.035, MAT.UNI, P.bleu, 12)
      m.poutre([s * 0.05, 0.036, v], [s * 0.0515, 0.036, v], 0.013, MAT.UNI, C.creme, 8)
    }
    tube(m, [[0, 0.07, 0.11], [0.03, 0.01, 0.2], [-0.03, 0.008, 0.32], [0.05, 0.008, 0.42]], () => 0.0035, 4, 10, MAT.CHAUME, P.chaume)
    // la balle de cuir à quartiers
    nappe(m, 16, 9, (u, w) => { const [p, q] = [u * TAU, w * PI]; return [0.3 + sin(q) * sin(p) * 0.062, 0.062 - cos(q) * 0.062, 0.1 + sin(q) * cos(p) * 0.062] }, { mat: MAT.UNI, boucle: true, t: (u) => [P.rouge, C.creme, P.bleu, C.creme][floor(u * 7.99) % 4] })
    for (let i = 0; i < 5; i++) m.dans(0.16 + R() * 0.16, 0.01, -0.12 + R() * 0.12, R() * 6, () => m.boite(0, 0, 0, 0.026, 0.014, 0.014, MAT.UNI, [232, 220, 190], true))
    petit(m, -0.2, 0, 0.12, [[0.002, 0], [0.034, 0.035], [0.036, 0.05], [0.006, 0.056], [0.005, 0.08]], 10, MAT.UNI, P.rouge)
    // la poupée de terre, bras et jambes articulés
    m.dans(-0.26, 0.022, -0.06, 0.8, () => {
      m.poutre([0, 0, -0.03], [0, 0, 0.055], 0.022, MAT.UNI, C.argile, 8, 0.017)
      m.sphere(0, 0.004, 0.085, 0.022, MAT.UNI, nuancer(C.argile, 1.1), 8)
      for (const s of [-1, 1]) { m.poutre([s * 0.024, 0, 0.045], [s * 0.05, 0, -0.012], 0.008, MAT.UNI, C.argile, 5); m.poutre([s * 0.012, 0, -0.03], [s * 0.016, 0, -0.1], 0.0095, MAT.UNI, C.argile, 5) }
      m.boite(0, 0.004, -0.008, 0.048, 0.02, 0.05, MAT.UNI, P.bleu, true)
    })
  })
}
/** les clous des bandages, et les olives une à une */
export function clouter(m: Maillage, charge: boolean): void {
  for (const s of [-1, 1]) for (let i = 0; i < 18; i++) { const b = (i / 18) * TAU; m.sphere(s * 0.58 + s * 0.036, 0.42 + sin(b) * 0.385, cos(b) * 0.385, 0.009, MAT.BRONZE, C.boisSombre, 4) }
  if (!charge) fruits(m, m.rnd, -0.16, 0.77, 0.42, 0.18, 0.09, 'olive')
}
/** ce que le charretier a fini : le bout scié des bois, la corde qui les bride, sa cruche */
export function chargement(m: Maillage, charge: boolean): void {
  const R = m.rnd
  for (const s of [-1, 1]) m.poutre([s * 0.66, 0.42, 0], [s * 0.71, 0.42, 0], 0.055, MAT.BRONZE, nuancer(C.bronze, 0.8), 9, 0.035)
  if (charge) {
    for (let i = 0; i < 7; i++) {
      const [x, y] = [-0.28 + (i % 4) * 0.18 + (i > 3 ? 0.09 : 0), 0.65 + (i > 3 ? 0.15 : 0)]
      for (const [z, d] of [[0.925, 1], [-0.955, -1]]) {
        m.poutre([x, y, z], [x, y, z + d * 0.006], 0.077, MAT.UNI, nuancer([206, 166, 112], 0.86 + R() * 0.2), 11)
        for (const r of [0.055, 0.03]) m.poutre([x, y, z + d * 0.006], [x, y, z + d * 0.0072], r, MAT.UNI, nuancer([178, 132, 84], r > 0.04 ? 0.95 : 1.12), 10)
      }
    }
    for (const z of [-0.45, 0.38]) tube(m, [[-0.5, 0.72, z], [-0.38, 0.84, z], [-0.2, 0.9, z + 0.01], [0, 0.905, z], [0.2, 0.9, z - 0.01], [0.38, 0.82, z], [0.5, 0.72, z]], () => 0.013, 6, 22, MAT.CHAUME, (u, w) => nuancer(P.chaume, 0.8 + 0.3 * abs(sin(w * 60 + u * PI))))
  } else {
    corbeille(m, -0.16, 0.56, 0.42, 0.2, 0.24, [170, 128, 76], { anses: true })
    comble(m, -0.16, 0.76, 0.42, 0.18, 0.09, FRUITS.olive.t)
    for (let i = 0; i < 3; i++) m.sphere(0.12 + (i % 2) * 0.16, 0.65 + (i > 1 ? 0.14 : 0), -0.3 + (i % 2) * 0.12, 0.16, MAT.ENDUIT, nuancer([196, 170, 124], 0.9 + R() * 0.2), 9, 0.12)
  }
  outre(m, 0.46, 0.84, 0.62, 0.72)
}
