/*
 * ═════════════════════════ LE BOIS QU'ON A SOUS LA MAIN ═════════════════════════
 *
 * Au hameau, rien n'est scié : un pieu est un arbre, avec son tors, ses nœuds et
 * ce qu'il lui reste d'écorce. On l'appointe à la hache, on le durcit au feu, on
 * le lie à la corde. Un cylindre droit d'une seule teinte ne dit rien de tout
 * cela, même de loin : ce sont ces gestes qui font la différence entre une
 * palissade et une rangée de crayons.
 *
 * Tout ici tire son hasard d'une graine de LIEU, jamais de `m.rnd` : les tranches
 * de l'enceinte se bâtissent chacune de son côté et doivent tomber juste.
 */

import { C, hex, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { CHANVRE, nappe, pendre, tube } from './armement'
import { cos, meler, nuancer, P, PI, sin } from './commun'
import { de } from './macon'
import { tournure } from './sculpture'

const ECORCES = [hex('#77624b'), hex('#69533f'), hex('#83735f'), hex('#725a42')]
const NUS = [hex('#97774f'), hex('#8a6d4f'), hex('#8f806a'), hex('#a08055')]
const CHARBON = hex('#2b231d')
const OS = hex('#d9cdb1')

/** le bois tel qu'il est tombé là : brun de l'aubier, ou gris des hivers */
export const aubier = (g: number): Teinte => nuancer(NUS[Math.floor(de(g, 398) * 4)], 0.84 + de(g, 399) * 0.3)
const ecorceDe = (g: number): Teinte => nuancer(ECORCES[Math.floor(de(g, 396) * 4)], 0.84 + de(g, 397) * 0.34)

export interface Tronc {
  /** côtés, et anneaux le long du fût */
  S?: number
  J?: number
  r2?: number
  t?: Teinte
  /** de combien l'axe s'écarte de la droite */
  tors?: number
  /** la part du fût, depuis `a`, qui garde son écorce ; le bord en est déchiré */
  ecorce?: number
  /** longueur de la pointe, au-delà de `b` ; durcie au feu */
  pointe?: number
  /** rompu net : le bout finit en échardes */
  casse?: boolean
  /** bouts sciés à montrer : 1, le départ ; 2, l'arrivée ; 3, les deux */
  bouts?: number
  /** suie et âge du lieu */
  k?: number
}

/** un fût d'un seul arbre, de `a` à `b` */
export function tronc(m: Maillage, a: V3, b: V3, r: number, g: number, o: Tronc = {}): void {
  const { S = 6, J = 3, tors = 0.05, r2 = r * 0.84, ecorce = 0, pointe = 0, casse = false, bouts = 0, k = 1 } = o
  const ab = sub(b, a)
  const L = Math.hypot(...ab)
  const d = norm(ab)
  const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const w = cross(d, u)
  const [c1, c2, c3] = [(de(g, 401) - 0.5) * 2 * tors, (de(g, 402) - 0.5) * 2 * tors, (de(g, 403) - 0.5) * tors]
  const noeud = 0.2 + de(g, 404) * 0.6
  const lacet = de(g, 405) * 6.28
  const nu = nuancer(o.t ?? aubier(g), k)
  const brun = nuancer(ecorceDe(g), k)
  const v0 = de(g, 406) * 3
  // un village en porte des milliers : ce qui ne change pas d'un anneau à l'autre ne se calcule qu'une fois
  let [q0, c0, l0]: [number, V3, number] = [-1, a, 0]
  const au = (q: number): V3 => {
    if (q !== q0) [q0, c0, l0] = [q, axe(q), rayon(q)]
    return c0
  }
  const axe = (q: number): V3 => {
    const [s, t] = [sin(PI * q) * c1 + sin(2 * PI * q) * c3, sin(PI * q) * c2]
    return [a[0] + d[0] * L * q + u[0] * s + w[0] * t, a[1] + d[1] * L * q + u[1] * s + w[1] * t, a[2] + d[2] * L * q + u[2] * s + w[2] * t]
  }
  const rayon = (q: number) => (r + (r2 - r) * q) * (1 + 0.13 * Math.exp(-(((q - noeud) / 0.1) ** 2)) + (de(g, Math.round(q * 9) + 410) - 0.5) * 0.07)
  // un tronc n'est pas rond : ses côtes montent d'un bout à l'autre
  const cotes = Array.from({ length: S + 1 }, (_, s) => 1 + (de(g, (s % S) + 430) - 0.5) * 0.17)
  const regard = (s: number): V3 => {
    const b = lacet + (s / S) * 2 * PI
    const [x, y] = [cos(b), sin(b)]
    return [u[0] * x + w[0] * y, u[1] * x + w[1] * y, u[2] * x + w[2] * y]
  }
  const regards = Array.from({ length: S + 1 }, (_, s) => regard(s))
  const dehors = (s: number): V3 => regards[s] ?? regard(s)
  const pt = (q: number, s: number, e = 1): V3 => {
    const c = au(q)
    const n = dehors(s)
    const l = l0 * (cotes[s] ?? 1) * e
    return [c[0] + n[0] * l, c[1] + n[1] * l, c[2] + n[2] * l]
  }
  const garde = m.fil
  /** une manche entre deux bords, qui peuvent être déchirés */
  const manche = (q0: (s: number) => number, q1: (s: number) => number, nj: number, e: number, t: (q: number, s: number) => Teinte) => {
    const base = m.n
    for (let j = 0; j <= nj; j++)
      for (let s = 0; s <= S; s++) {
        const q = q0(s) + ((q1(s) - q0(s)) * j) / nj
        m.sommet(pt(q, s, e), dehors(s), t(q, s), v0 + q * L, (s / S) * 2 * PI * r, MAT.BOIS)
      }
    for (let j = 0; j < nj; j++)
      for (let s = 0; s < S; s++) {
        const p = base + j * (S + 1) + s
        m.idx.push(p, p + S + 2, p + S + 1, p, p + 1, p + S + 2)
      }
  }
  const [bas, haut] = [() => 0, () => 1]
  // le pied boit l'eau du sol, la tête blanchit au soleil : la teinte n'est jamais la même deux fois
  const jeu = Array.from({ length: S * 2 + 1 }, (_, i) => 0.93 + de(g * 3 + i, 440) * 0.15)
  const ton = (t: Teinte, q: number, s: number) => nuancer(t, (0.86 + 0.2 * q) * jeu[((s % S) + Math.round(q * 6) * 2) % (S * 2 + 1)])
  if (ecorce > 0) {
    const bord = (s: number) => Math.min(1, Math.max(0.03, ecorce + (de(g, (s % S) + 450) - 0.5) * (ecorce < 1 ? 0.24 : 0)))
    m.fil = 131
    manche(bas, ecorce < 1 ? bord : haut, ecorce > 0.6 ? J : Math.max(1, J - 1), 1.06, (q, s) => ton(brun, q, s))
    m.fil = 129
    // sous l'écorce arrachée, le bois est plus clair qu'ailleurs
    if (ecorce < 1) manche(bord, haut, Math.max(1, J - 1), 1, (q, s) => ton(nuancer(nu, q - ecorce < 0.2 ? 1.12 : 1), q, s))
  } else {
    m.fil = 129
    manche(bas, haut, J, 1, (q, s) => ton(nu, q, s))
  }
  m.fil = 129
  if (pointe > 0) {
    // à chacun son coup de hache : la pointe franche, le biseau d'un seul côté, le bout qu'on a laissé court
    const q = de(g, 459)
    const [ecart, long] = q < 0.4 ? [0.82, 1.15] : q < 0.62 ? [0.3, 0.55] : [0.35, 1]
    const sens = de(g, 460) * 6.28
    const [o1, o2] = [cos(sens) * r2 * ecart, sin(sens) * r2 * ecart]
    const c = axe(1)
    const fin = pointe * long
    const bout: V3 = [c[0] + d[0] * fin + u[0] * o1 + w[0] * o2, c[1] + d[1] * fin + u[1] * o1 + w[1] * o2, c[2] + d[2] * fin + u[2] * o1 + w[2] * o2]
    const frais = nuancer(meler(nu, hex('#c9a878'), 0.55), 1.08 * k)
    const mi = 0.5 + de(g, 462) * 0.2
    for (let s = 0; s < S; s++) {
      // un plat prend deux côtes : la lumière y tombe d'un bloc
      const n0 = dehors(Math.floor(s / 2) * 2 + 1)
      const e = r2 / fin
      const n = norm([n0[0] + d[0] * e, n0[1] + d[1] * e, n0[2] + d[2] * e])
      const [p, q] = [pt(1, s), pt(1, s + 1)]
      const M = (v: V3): V3 => [v[0] + (bout[0] - v[0]) * mi, v[1] + (bout[1] - v[1]) * mi, v[2] + (bout[2] - v[2]) * mi]
      const f = nuancer(frais, 0.9 + de(g, 463 + (s >> 1)) * 0.22)
      const brun2 = nuancer(meler(f, CHARBON, 0.62), 1)
      const i = m.sommet(p, n, f, 0, 0, MAT.BOIS)
      m.sommet(q, n, f, 0, r, MAT.BOIS)
      m.sommet(M(p), n, brun2, pointe * mi, 0, MAT.BOIS)
      m.sommet(M(q), n, brun2, pointe * mi, r * 0.5, MAT.BOIS)
      m.sommet(bout, n, CHARBON, pointe, r * 0.25, MAT.BOIS)
      m.idx.push(i, i + 1, i + 3, i, i + 3, i + 2, i + 2, i + 3, i + 4)
    }
  } else if (casse) {
    const clair = nuancer(hex('#c2a272'), k)
    for (let s = 0; s < S; s++) {
      const [p, q, c] = [pt(1, s), pt(1, s + 1), axe(1)]
      const e = 0.06 + de(g, 470 + s) ** 2 * 0.5
      const x = pt(1, s + 0.5, 0.6)
      const bout: V3 = [x[0] + d[0] * e, x[1] + d[1] * e, x[2] + d[2] * e]
      const n = dehors(s + 0.5)
      const i = m.sommet(p, n, nu, 0, 0, MAT.BOIS)
      m.sommet(q, n, nu, 0, r, MAT.BOIS)
      m.sommet(bout, n, clair, e, 0, MAT.BOIS)
      m.sommet(c, [-n[0], 0.4, -n[2]], nuancer(clair, 0.7), 0, 0, MAT.BOIS)
      m.idx.push(i, i + 1, i + 2, i + 3, i + 2, i + 1, i + 3, i, i + 2)
    }
  }
  // l'about d'une branche ne se lit qu'à deux pas
  const abouts = () => {
    for (const [f, q, s1] of [[1, 0, -1], [2, 1, 1]] as const) {
      if (!(bouts & f)) continue
      // l'about : l'écorce autour, l'aubier clair, le cœur
      const n: V3 = [d[0] * s1, d[1] * s1, d[2] * s1]
      const rond = (e: number, t: Teinte) => {
        const i = m.n
        for (let s = 0; s <= S; s++) m.sommet(pt(q, s, e), n, t, e * r * cos(s), e * r * sin(s), MAT.UNI)
        return i
      }
      const clair = nuancer(meler(hex('#b3925f'), hex('#86745c'), de(g, 482 + f)), k * (0.8 + de(g, 480 + f) * 0.26))
      const i = rond(1, nuancer(ecorce ? brun : nu, r < 0.09 ? 1 : 0.8))
      if (r < 0.09) {
        // un rondin mince se passe de cernes
        const c = m.sommet(axe(q), n, nuancer(clair, 1.06), 0, 0, MAT.UNI)
        for (let s = 0; s < S; s++) m.idx.push(c, s1 > 0 ? i + s : i + s + 1, s1 > 0 ? i + s + 1 : i + s)
        continue
      }
      const j = rond(0.84, clair)
      const c = m.sommet(axe(q), n, nuancer(clair, 0.74), 0, 0, MAT.UNI)
      for (let s = 0; s < S; s++) {
        if (s1 > 0) m.idx.push(i + s, i + s + 1, j + s + 1, i + s, j + s + 1, j + s, c, j + s, j + s + 1)
        else m.idx.push(i + s, j + s + 1, i + s + 1, i + s, j + s, j + s + 1, c, j + s + 1, j + s)
      }
    }
  }
  if (bouts && r < 0.075) m.dePres(abouts)
  else abouts()
  m.fil = garde
}

/** des tours de corde serrés autour d'un fût d'axe `d` ; `r` : le rayon qu'ils enserrent */
export const lien = (m: Maillage, c: V3, d: V3, r: number, nb = 3, e = 0.024, S = 8, t: Teinte = CHANVRE): void => m.dePres(() => lier(m, c, d, r, nb, e, S, t))
function lier(m: Maillage, c: V3, d: V3, r: number, nb: number, e: number, S: number, t: Teinte): void {
  d = norm(d)
  const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const w = cross(d, u)
  const K = nb * 2
  const base = m.n
  for (let j = 0; j <= K; j++) {
    const creux = j % 2 === 0
    const l = (j - K / 2) * e * 0.92
    const q = r + (creux ? e * 0.35 : e * 1.55)
    for (let s = 0; s < S; s++) {
      const b = (s / S) * 2 * PI
      const n: V3 = [u[0] * cos(b) + w[0] * sin(b), u[1] * cos(b) + w[1] * sin(b), u[2] * cos(b) + w[2] * sin(b)]
      // la corde monte en vis : chaque tour est un peu penché
      const h = l + sin(b + 0.7) * e * 0.8
      m.sommet([c[0] + n[0] * q + d[0] * h, c[1] + n[1] * q + d[1] * h, c[2] + n[2] * q + d[2] * h], n, nuancer(t, creux ? 0.52 : 0.9 + ((j * 5 + s * 3) % 4) * 0.06), 0, 0, MAT.UNI)
    }
  }
  for (let j = 0; j < K; j++)
    for (let s = 0; s < S; s++) {
      const [p, q] = [base + j * S + s, base + j * S + ((s + 1) % S)]
      m.idx.push(p, q + S, p + S, p, q, q + S)
    }
}

/** une ligature en croix sur une perche couchée le long d'une paroi tournée vers +z */
export const croix = (m: Maillage, x: number, y: number, z: number, k = 0.12, e = 0.07, brins = 2): void => m.dePres(() => croiser(m, x, y, z, k, e, brins))
function croiser(m: Maillage, x: number, y: number, z: number, k: number, e: number, brins: number): void {
  for (const s of [-1, 1])
    for (let i = 0; i < brins; i++) {
      const o = (i - (brins - 1) / 2) * 0.034
      tube(m, [[x - s * k + o, y - k, z], [x - s * k * 0.45 + o, y - k * 0.45, z + e], [x + s * k * 0.45 + o, y + k * 0.45, z + e], [x + s * k + o, y + k, z]], 0.014, MAT.UNI, nuancer(CHANVRE, 0.82 + ((i + (s > 0 ? 1 : 0)) % 3) * 0.13), 3)
    }
}

/** un fagot : des branches de longueurs inégales, serrées de deux liens */
export function fascine(m: Maillage, a: V3, b: V3, r: number, g: number, nb = 5): void {
  const d = norm(sub(b, a))
  m.deLoin(() => tube(m, [a, b], r * 0.95, MAT.BOIS, nuancer(ECORCES[Math.floor(de(g, 1) * 4)], 0.94 + de(g, 2) * 0.3), 5))
  m.dePres(() => brancher(m, a, b, d, r, g, nb))
}
function brancher(m: Maillage, a: V3, b: V3, d: V3, r: number, g: number, nb: number): void {
  const u = norm(cross(d, [0, 1, 0]))
  const w = cross(d, u)
  const L = Math.hypot(...sub(b, a))
  const garde = m.fil
  m.fil = 131
  for (let i = 0; i < nb; i++) {
    const t = i ? (i / (nb - 1)) * 2 * PI + de(g, i) * 0.4 : 0
    const q = i ? r * 0.62 : 0
    const [x, y] = [cos(t) * q, sin(t) * q]
    const [l0, l1] = [-de(g, i + 20) * 0.16, L + de(g, i + 40) * 0.2]
    const c = (l: number, k: number): V3 => [a[0] + d[0] * l + (u[0] * x + w[0] * y) * k, a[1] + d[1] * l + (u[1] * x + w[1] * y) * k, a[2] + d[2] * l + (u[2] * x + w[2] * y) * k]
    const j = Math.floor(de(g, i + 60) * 4)
    tube(m, [c(l0, 1.25), c(L * 0.5, 0.94), c(l1, 1.3)], (v) => r * 0.42 * (1.08 - v * 0.3), MAT.BOIS, nuancer(ECORCES[j], 0.9 + de(g, i + 80) * 0.6), 4)
  }
  m.fil = garde
  for (const q of [0.22, 0.78]) lien(m, [a[0] + d[0] * L * q, a[1] + d[1] * L * q, a[2] + d[2] * L * q], d, r * 1.02, 1, 0.022, 6)
}

/** une claie : des brins d'osier qui passent devant, derrière, devant ; face à +z */
export function claie(m: Maillage, x: number, y: number, z: number, w: number, h: number, g: number, e = 0.032, pas = 0.095): void {
  m.deLoin(() => m.quad([x - w / 2, y, z + 0.02], [x + w / 2, y, z + 0.02], [x + w / 2, y + h, z + 0.02], [x - w / 2, y + h, z + 0.02], MAT.CHAUME, hex('#7d6440')))
  m.dePres(() => tresser(m, x, y, z, w, h, g, e, pas))
}
function tresser(m: Maillage, x: number, y: number, z: number, w: number, h: number, g: number, e: number, pas: number): void {
  const N = Math.max(3, Math.round(w / 0.3))
  for (let i = 0; i <= N; i++) {
    const u = x + (i / N - 0.5) * w
    tube(m, [[u, y - 0.12, z], [u + (de(g, i) - 0.5) * 0.05, y + h + 0.06 + de(g, i + 20) * 0.16, z]], 0.028, MAT.BOIS, nuancer(C.bois, 0.8 + de(g, i + 40) * 0.4), 4)
  }
  const nb = Math.round(h / pas)
  for (let j = 0; j < nb; j++) {
    const v = y + (j + 0.5) * pas
    const t = nuancer(meler(hex('#8d7147'), hex('#66543d'), de(g, j + 60)), 0.76 + de(g, j + 80) * 0.5)
    const l: V3[] = [[x - w / 2 - 0.05 - de(g, j + 100) * 0.1, v, z]]
    for (let i = 0; i <= N; i++) l.push([x + (i / N - 0.5) * w, v + (de(g * 3 + i, j) - 0.5) * 0.02, z + ((i + j) % 2 ? e : -e) * 1.25])
    l.push([x + w / 2 + 0.05 + de(g, j + 120) * 0.1, v, z])
    tube(m, l, pas * 0.5, MAT.UNI, t, 4)
  }
}

const CUIRS = [hex('#8a5a38'), hex('#74492f'), hex('#5a3d2c'), hex('#93683f')]
const lisse = (t: number) => t * t * (3 - 2 * t)
/** un bruit doux, pour les taches d'une robe : de grandes plages aux bords ronds */
function tachete(g: number, x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [lisse(x - i), lisse(y - j)]
  const n = (a: number, b: number) => de(g * 3 + a * 7, b * 5 + 11)
  return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v
}
/** la robe d'un bœuf : pie, ou d'une seule couleur, toujours plus sombre au bord où le cuir a séché */
const robe = (g: number) => {
  const t = CUIRS[Math.floor(de(g, 1) * 4)]
  const pie = de(g, 2) < 0.62
  return (u: number, v: number, bord: boolean): Teinte => {
    const q = tachete(g, u * 2.1 + 9, v * 2.6 + 5)
    const c = pie && q > 0.52 ? hex('#cbb794') : nuancer(t, 0.86 + q * 0.3)
    return bord ? nuancer(meler(c, t, 0.7), 0.62) : c
  }
}
/** la demi-largeur d'une peau, du col à la queue : les pattes s'écartent, le ventre rentre */
const COUPE = [0.13, 0.3, 0.55, 0.47, 0.4, 0.4, 0.42, 0.5, 0.58, 0.36, 0.1]
/** une peau de bœuf entière, pattes comprises, pendue face à +z */
export function cuir(m: Maillage, x: number, y: number, z: number, w: number, h: number, g: number, creux = 0.07): void {
  const N = 8
  const M = COUPE.length - 1
  const c = robe(g)
  nappe(m, Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N + 1 }, (_, i): V3 => {
    const [u, v] = [(i / N) * 2 - 1, j / M]
    const l = COUPE[j] * (0.94 + de(g + (u > 0 ? 3 : 0), j + 30) * 0.14)
    // les pattes tombent plus bas que le ventre ; le cuir gondole en séchant
    const chute = Math.abs(u) ** 3 * (l > 0.48 ? 0.05 : 0)
    return [x + u * l * w, y + 0.03 - (v + chute) * h, z + creux * sin(PI * v) * (1 - u * u) + (tachete(g + 5, u * 1.6 + 4, v * 3) - 0.5) * creux * 0.5]
  })).reverse(), MAT.TISSU, (i, j) => c((i / N) * 2 - 1, j / M, i === 0 || i === N || j === 0 || j === M))
}

/** la même, lacée dans un cadre de perches */
export function cuirTendu(m: Maillage, x: number, y: number, z: number, w: number, h: number, g: number): void {
  cuir(m, x, y, z, w, h * 0.92, g, 0.05)
  const [l, b, H] = [w * 0.66, y - h * 1.12, y + h * 0.16]
  for (const s of [-1, 1]) {
    tronc(m, [x + s * l, b, z - 0.02], [x + s * l * 0.98, H + 0.08, z - 0.02], 0.038, g + s, { S: 5, J: 1, ecorce: 1 })
    tronc(m, [x - l - 0.12, s > 0 ? H - 0.03 : b + 0.1, z + 0.02], [x + l + 0.12, s > 0 ? H : b + 0.12, z + 0.02], 0.036, g + 5 + s, { S: 5, J: 1, ecorce: 1 })
  }
  m.dePres(() => {
    for (const s of [-1, 1]) for (const [u, v, c] of [[0.12, 0.02, 0.1], [0.53, -0.22, -0.16], [0.4, -0.46, -0.44], [0.55, -0.83, -0.9], [0.1, -0.98, -1]]) tube(m, [[x + s * u * w * 0.98, y + v * h * 0.92, z + 0.02], [x + s * l, y + c * h, z + 0.03]], 0.009, MAT.UNI, CHANVRE, 3)
    for (const s of [-1, 1]) for (const q of [H - 0.02, b + 0.11]) lien(m, [x + s * l, q, z], [s, 1, 0], 0.056, 2, 0.013, 6)
  })
}

/** le grand bouclier des anciens, en huit, une peau de bœuf tendue sur des éclisses ; `s` : vers où il regarde */
export function huit(m: Maillage, x: number, y: number, z: number, k: number, g: number, s: 1 | -1 = 1): void {
  const [N, M] = [8, 12]
  const c = robe(g)
  // la taille est à peine pincée : c'est ce qui sépare un bouclier d'une gourde
  const demi = (v: number) => 0.5 * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 3.2)) * (1 - 0.2 * Math.exp(-((v / 0.24) ** 2))) * (v > 0 ? 0.93 : 1)
  m.dans(x, y, z, s > 0 ? 0 : PI, () => {
    nappe(m, Array.from({ length: M + 1 }, (_, j) => {
      const v = sin(((j / M) * 2 - 1) * PI * 0.5)
      const l = demi(v)
      return Array.from({ length: N + 1 }, (_, i): V3 => {
        const u = (i / N) * 2 - 1
        return [u * l, v, 0.02 + (1 - u * u) * l * 0.24 + (1 - v * v) * 0.05]
      })
    }), MAT.TISSU, (i, j) => c((i / N) * 2 - 1, (j / M) * 2, false))
    // l'orle de cuir roulé, l'épine de bois au milieu, trois paires de clous
    const K = 26
    tube(m, Array.from({ length: K + 1 }, (_, i): V3 => {
      const v = -cos((i / K) * 2 * PI)
      return [demi(v) * (i < K / 2 ? 1 : -1), v, 0.02]
    }), 0.045, MAT.UNI, hex('#4a3426'), 5)
    tube(m, [[0, -0.88, 0.09], [0, -0.45, 0.19], [0, 0, 0.18], [0, 0.45, 0.19], [0, 0.88, 0.08]], 0.03, MAT.BOIS, C.boisSombre, 5)
    m.dePres(() => { for (const v of [-0.55, -0.12, 0.34]) for (const u of [-0.2, 0.2]) tournure(m, u, v, 0.14, 0.04, 1, [[1, 0, C.bronze, MAT.BRONZE], [0, 0.6, C.or, MAT.BRONZE]], 7) })
  }, k)
}

/** le casque des héros, en défenses de sanglier, son cimier de crin */
export function casque(m: Maillage, x: number, y: number, z: number, k: number, g: number): void {
  m.dans(x, y, z, de(g, 1) * 0.6 - 0.3, () => {
    const p: [number, number, number][] = [[0.17, 0, 0.55], [0.185, 0.03, 0.55], [0.18, 0.05, 1], [0.165, 0.11, 0.84], [0.15, 0.12, 0.6], [0.15, 0.125, 1], [0.115, 0.19, 0.84], [0.095, 0.2, 0.6], [0.095, 0.205, 1], [0.04, 0.25, 0.86], [0.03, 0.27, 0.6], [0, 0.3, 0.6]]
    const base = m.n
    const S = 12
    p.forEach(([r, h, c]) => {
      for (let s = 0; s <= S; s++) {
        const b = (s / S) * 2 * PI
        m.sommet([sin(b) * r, h, cos(b) * r * 1.12], norm([sin(b), 0.5, cos(b)]), c > 0.7 ? nuancer(OS, c * (s % 2 ? 1 : 0.8)) : nuancer(C.bois, c), 0, 0, MAT.UNI)
      }
    })
    for (let j = 0; j < p.length - 1; j++) for (let s = 0; s < S; s++) {
      const i = base + j * (S + 1) + s
      m.idx.push(i, i + 1, i + S + 2, i, i + S + 2, i + S + 1)
    }
    tube(m, [[0, 0.28, 0], [0, 0.42, -0.04], [0, 0.38, -0.2], [0, 0.16, -0.32]], (u) => 0.02 + 0.045 * sin(PI * Math.min(1, u * 1.1)), MAT.CHAUME, nuancer(de(g, 2) < 0.5 ? P.rouge : hex('#3b2d24'), 1), 5)
    for (const s of [-1, 1]) m.boite(s * 0.155, -0.1, 0.05, 0.02, 0.12, 0.09, MAT.UNI, nuancer(C.bois, 0.6), true)
  }, k)
}

/** une corne d'appel, pendue par son lien ; `o` : le pavillon */
export function corne(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const l: V3[] = [[x - 0.3 * k, y - 0.02 * k, z], [x - 0.14 * k, y - 0.17 * k, z], [x + 0.08 * k, y - 0.16 * k, z], [x + 0.26 * k, y - 0.02 * k, z], [x + 0.32 * k, y + 0.14 * k, z]]
  tube(m, l, (u) => (0.085 * (1 - u) ** 1.2 + 0.016) * k, MAT.MARBRE, (u) => nuancer(meler(hex('#cdbb92'), hex('#4a3a2c'), u), 1), 8)
  lien(m, l[1], sub(l[2], l[0]), 0.07 * k, 1, 0.016 * k, 7, C.bronze)
  for (const q of [l[1], l[3]]) tube(m, [q, [x, y + 0.34 * k, z]], 0.008, MAT.UNI, CHANVRE, 3)
}

/** un rameau d'olivier ou de laurier, cueilli pour les dieux : `d` est sa direction, il s'étale face à +z */
export const rameau = (m: Maillage, x: number, y: number, z: number, dx: number, dy: number, g: number, t: Teinte = C.olivier): void => m.dePres(() => effeuiller(m, x, y, z, dx, dy, g, t))
function effeuiller(m: Maillage, x: number, y: number, z: number, dx: number, dy: number, g: number, t: Teinte): void {
  const L = Math.hypot(dx, dy)
  const [ux, uy] = [dx / L, dy / L]
  tube(m, [[x, y, z], [x + dx * 0.5 - uy * L * 0.06, y + dy * 0.5 + ux * L * 0.06, z + 0.05], [x + dx, y + dy, z + 0.03]], (u) => 0.013 * (1 - u * 0.7), MAT.UNI, C.boisSombre, 3)
  const nb = Math.round(L / 0.045)
  for (let i = 1; i <= nb; i++) {
    const q = i / nb
    const s = i % 2 ? 1 : -1
    const [px, py] = [x + dx * q, y + dy * q]
    const a = 0.55 + de(g, i) * 0.5
    const [vx, vy] = [ux * cos(a) - uy * sin(a) * s, uy * cos(a) + ux * sin(a) * s]
    const l = (0.13 + de(g, i + 40) * 0.06) * (1.1 - q * 0.4)
    const e = l * 0.17
    const c = nuancer(de(g, i + 80) < 0.35 ? meler(t, hex('#b9bd9a'), 0.6) : t, 0.8 + de(g, i + 120) * 0.4)
    const n = norm([vx * 0.3, vy * 0.3 + 0.25, 1])
    const z1 = z + 0.045 + de(g, i + 160) * 0.06
    const o = m.sommet([px, py, z + 0.04], n, nuancer(c, 0.75), 0, 0, MAT.UNI)
    m.sommet([px + vx * l * 0.5 - vy * e, py + vy * l * 0.5 + vx * e, z1], n, c, 0, 0, MAT.UNI)
    m.sommet([px + vx * l * 0.5 + vy * e, py + vy * l * 0.5 - vx * e, z1 + 0.012], n, c, 0, 0, MAT.UNI)
    m.sommet([px + vx * l, py + vy * l, z1 - 0.02], n, nuancer(c, 1.1), 0, 0, MAT.UNI)
    m.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3)
  }
}

/** une corde qui pend entre deux points */
export const cordage = (m: Maillage, a: V3, b: V3, creux = 0.1, r = 0.018, n = 5): void => tube(m, pendre(a, b, creux, n), r, MAT.UNI, (u) => nuancer(CHANVRE, 0.8 + 0.2 * Math.abs(sin(u * 23))), 4)

/** une spirale en relief, comme on en grave au couteau dans un linteau */
export function volute(m: Maillage, x: number, y: number, z: number, r: number, s: 1 | -1, t: Teinte, e = 0.02): void {
  const N = 15
  tube(m, Array.from({ length: N + 1 }, (_, i): V3 => {
    const q = i / N
    const b = q * 2.1 * 2 * PI
    return [x + s * cos(b) * r * (1 - q * 0.86), y + sin(b) * r * (1 - q * 0.86), z]
  }), e, MAT.UNI, t, 4, 0.7)
}

/** seuls les remparts trient leurs détails de près ; ailleurs, ce que `f` y met se pose avec le reste */
export function deSuite(m: Maillage, f: () => void): void {
  const q = m as unknown as { dePres?: (g: () => void) => void; deLoin?: () => void }
  q.dePres = (g) => g()
  q.deLoin = () => {}
  f()
  delete q.dePres
  delete q.deLoin
}

/** un gabion : l'osier court en vagues autour de ses piquets, la terre bombe au-dessus */
export function gabion(m: Maillage, x: number, y: number, z: number, r: number, h: number, g: number): void {
  const S = 14
  const K = Math.round(h / 0.105)
  const base = m.n
  const t = meler(hex('#94764a'), hex('#77624a'), de(g, 1))
  const pt = (s: number, v: number, e: number): V3 => {
    const b = (s / S) * 2 * PI + de(g, 2)
    const q = r * (0.93 + 0.1 * sin(PI * Math.min(1, v * 1.1))) + e
    return [x + sin(b) * q, y + v * h, z + cos(b) * q]
  }
  for (let j = 0; j <= K * 2; j++) {
    const rang = j >> 1
    const creux = j % 2 === 0
    const c = nuancer(t, creux ? 0.5 : 0.84 + de(g, rang + 10) * 0.44)
    for (let s = 0; s <= S; s++) {
      const b = (s / S) * 2 * PI + de(g, 2)
      m.sommet(pt(s % S, j / (K * 2), creux ? 0 : (s + rang) % 2 ? 0.045 : 0.006), norm([sin(b), creux ? 0 : 0.15, cos(b)]), c, b * r, (j / (K * 2)) * h, MAT.UNI)
    }
  }
  for (let j = 0; j < K * 2; j++) for (let s = 0; s < S; s++) {
    const o = base + j * (S + 1) + s
    m.idx.push(o, o + 1, o + S + 2, o, o + S + 2, o + S + 1)
  }
  for (let s = 0; s < S; s += 2) tube(m, [pt(s, 0.02, 0.02), pt(s, 1, 0.02), [pt(s, 1, 0.02)[0], y + h + 0.06 + de(g, s + 40) * 0.14, pt(s, 1, 0.02)[2]]], 0.022, MAT.UNI, nuancer(C.bois, 0.75 + de(g, s + 60) * 0.4), 4)
  m.sphere(x, y + h * 0.93, z, r * 0.94, MAT.ENDUIT, nuancer(hex('#8d7550'), 0.9 + de(g, 3) * 0.16), 10, h * 0.2)
}

/** un toit de peaux cousues jeté sur une faîtière ; chaque peau a sa robe, le bord pend et se déchire */
export function toitDePeaux(m: Maillage, w: number, z1: number, y0: number, y1: number, g: number): void {
  const [N, M] = [12, 6]
  for (const s of [-1, 1]) {
    const p = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N + 1 }, (_, i): V3 => {
      const [u, v] = [i / N, j / M]
      // elle creuse entre les chevrons, et davantage au milieu du versant
      const creux = Math.abs(sin(u * PI * 4)) * 0.07 * (0.4 + sin(PI * v)) + sin(PI * v) * 0.05
      const bord = j === M ? de(g + s, i) * 0.2 : 0
      const z = z1 * (v + (j === M ? bord * 0.2 : 0))
      return [(u - 0.5) * w * (1 + 0.06 * (de(g + s, j + 40) - 0.5)) * -s, y1 + (y0 - y1) * v - creux - bord, s * z]
    }))
    const pieces = Array.from({ length: 10 }, (_, q) => robe(g + q * 3 + s))
    const cousu = (i: number, j: number): Teinte => pieces[Math.min(3, i >> 2) + (j > 3 ? 5 : 0)]((i % 4) * 0.4, j * 0.35, i % 4 === 0 || j === 3 || j === M)
    nappe(m, p, MAT.TISSU, cousu)
    nappe(m, p.map((l) => l.slice().reverse().map((q): V3 => [q[0], q[1] - 0.02, q[2]])), MAT.TISSU, hex('#5b4633'))
  }
}
