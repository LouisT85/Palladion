/*
 * ═══════════════════════════════ LA CASSE ═══════════════════════════════
 *
 * Un édifice frappé n'est pas redessiné : on part de l'ouvrage INTACT et l'on en
 * retire ce que les coups ont pris. En chaque point, un champ dit à quel palier
 * la matière tombe ; franchir un palier n'est qu'abaisser le seuil. Ce qui
 * manquait manque donc encore, au même endroit, et tout est déterministe.
 *
 * Là où un mur est rompu, on lui rend son épaisseur, son âme de moellon et son
 * parement intérieur ; sous les tuiles envolées paraissent les chevrons. Ce qui
 * est tombé du mur est au pied du mur.
 *
 * Tout se fait en pleine bataille : ce sont des générateurs, que la scène avance
 * de quelques millisecondes par image.
 */

import type { BuildingId } from '../../game/types'
import { alea } from '../../components/map/alea'
import { C, MAT, Maillage, PAS, type Teinte } from '../maillage'
import { borne, lisse, type V3 } from '../maths'
import { hauteur, LIEUX, ROUTES } from '../terrain'
import type { Tache } from '../travail'
import { concasser } from './blocs'
import { cos, nuancer, P, PI, sin, type Decor } from './commun'
import { caillou, chevron, eclat, SUIE, tambour, tesson } from './decombres'
import { de } from './macon'

/** intact, entamé, ravagé, près de céder, en ruine */
export type Palier = 0 | 1 | 2 | 3 | 4
export const RUINE = 4

/** ce que la part de structure restante donne à voir */
export const palierDe = (part: number): Palier => (part > 0.88 ? 0 : part > 0.58 ? 1 : part > 0.28 ? 2 : 3)

/** un point où l'on a frappé : il s'ouvre au palier `t`, puis s'élargit de `g` unités par palier */
interface Coup {
  x: number
  y: number
  z: number
  t: number
  g: number
  /** vers le dehors, pour un mur ; nul pour un toit */
  nx: number
  nz: number
  toit: boolean
  mat: number
}
/** un pan de toiture : son égout de `a` à `b`, son faîte de `d` à `c` */
interface Pan {
  a: V3
  b: V3
  c: V3
  d: V3
  n: V3
}
/** où l'ouvrage est posé : une place que l'on assiège n'a ni la terre de la cité, ni ses rues, ni ses ouvriers */
export interface Assiette {
  x: number
  z: number
  /** vers où regarde sa façade */
  lacet: number
  hauteur: (x: number, z: number) => number
  /** à `e` près, passe-t-on ou travaille-t-on ici ? Rien ne doit alors y traîner */
  gene: (x: number, z: number, e: number) => boolean
  /** d'où l'on va frapper : les plaies s'ouvrent devant ceux qui les font */
  fronts?: readonly (readonly [number, number])[]
  /** au moins tant de plaies : un petit ouvrage que l'on assiège se défait de partout, et dès les premiers coups */
  plaies?: number
  /** les pièces qui portent un toit rond : de l'égout au faîte ; un toit droit donne les siennes tout seul */
  chevrons?: readonly (readonly [V3, V3])[]
}
/** l'édifice intact, reconnu une fois pour toutes */
export interface Releve<K extends string = BuildingId> {
  id: K
  lieu: Assiette
  /** la cote de la terre sous lui */
  base: number
  decor: Decor
  m: Maillage
  /** composant de chaque sommet */
  de: Int32Array
  corps: Corps
  coups: Coup[]
  pans: Pan[]
  /** hauteur du sol et présence d'un couvert, par cases de G */
  sol: Float32Array
  couvert: Uint8Array
  haut: number
  graine: number
  /** pieux, peaux et chaume : cela laisse de la cendre, pas des gravats */
  leger: boolean
  /** sous l'enduit, du moellon : ces murs-là cassent par assises ; en deçà c'est du torchis, qui se déchire */
  maconne: boolean
  /** la chute de chaque sommet, calculée au premier besoin : elle ne dépend pas du palier */
  chutes: Float32Array
  /** ce qui porte : voir `porter` */
  tient?: Tient
}
/** les morceaux d'un seul tenant : boîte englobante, matière, et manière de céder */
interface Corps {
  n: number
  boite: Float32Array
  mat: Uint8Array
  genre: Uint8Array
}
const GENRE = { MUR: 0, ATOME: 1, FUT: 2, SOCLE: 3, HAUT: 4 }

export interface Abime {
  palier: Palier
  m: Maillage
  /** les décombres seuls : le relèvement les déblaie */
  tas: Maillage
  /** foyers et panaches de l'ouvrage encore en service */
  feux: Decor['feux']
  fumees: Decor['fumees']
  /** où l'incendie prend : x, y, z, hauteur de flamme */
  foyers: [number, number, number, number][]
  /** d'où partent éclats et poussière quand ce palier est franchi : x, y, z, rayon */
  impacts: [number, number, number, number][]
}

const G = 0.5
const N = 56
const L_MAX = 0.5
/** au-delà, l'édifice s'arrête */
const LOIN = 13
const MURS: number[] = [MAT.ENDUIT, MAT.PIERRE, MAT.MOELLON, MAT.MARBRE]
const COUVERTS: number[] = [MAT.TUILE, MAT.CHAUME]
const LEGERS: number[] = [MAT.TUILE, MAT.CHAUME, MAT.TISSU, MAT.FEUILLE, MAT.FENETRE, MAT.FEU, MAT.HERBE]
/** un mur cède plus tard qu'un toit */
const TENUE = 0.5

// ── le hasard d'un point de l'espace ─────────────────────────────────────────
const hacher = (i: number, j: number, k: number): number => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function grain(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  let [u, v, w] = [x - i, y - j, z - k]
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  w *= w * (3 - 2 * w)
  const a = hacher(i, j, k) * (1 - u) + hacher(i + 1, j, k) * u
  const b = hacher(i, j + 1, k) * (1 - u) + hacher(i + 1, j + 1, k) * u
  const c = hacher(i, j, k + 1) * (1 - u) + hacher(i + 1, j, k + 1) * u
  const d = hacher(i, j + 1, k + 1) * (1 - u) + hacher(i + 1, j + 1, k + 1) * u
  return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w
}

const case_ = (l: { x: number; z: number }, x: number, z: number): number => {
  const i = Math.floor((x - l.x) / G) + N / 2
  const j = Math.floor((z - l.z) / G) + N / 2
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
}
/** la hauteur à laquelle on pose ses gravats ; -9 là où il n'y a que de l'eau */
export function solDe(r: Releve<string>, x: number, z: number): number {
  const k = case_(r.lieu, x, z)
  return k < 0 ? -9 : r.sol[k]
}

const vues = (m: Maillage) => {
  const o = m.tampon()
  return { o, f: new Float32Array(o.buffer, o.byteOffset, m.n * 8), w: new Uint32Array(o.buffer, o.byteOffset, m.n * 8), s: new Int8Array(o.buffer, o.byteOffset, m.n * PAS) }
}

// ── reconnaître l'ouvrage ────────────────────────────────────────────────────

/** un édifice de la cité, à sa place : ses rues et ses ateliers restent libres */
const chezNous = (id: BuildingId, d: Decor): Assiette => ({
  ...LIEUX[id],
  hauteur,
  gene: (x, z, e) =>
    ROUTES.some((l) => l.some((p, i) => i > 0 && distance(x, z, l[i - 1], p) < 0.8 + e)) ||
    d.taches.some((t) => trajets(t).some(([a, b]) => distance(x, z, a, b) < 0.45 + e)) ||
    d.postes.some((p) => Math.hypot(p[0] - x, p[2] - z) < 0.5 + e),
})
export function relever(id: BuildingId, decor: Decor, niveau: number): Generator<void, Releve>
export function relever<K extends string>(id: K, decor: Decor, niveau: number, l: Assiette): Generator<void, Releve<K>>
export function* relever(id: string, decor: Decor, niveau: number, l: Assiette = chezNous(id as BuildingId, decor)): Generator<void, Releve<string>> {
  const { m } = decor
  const { o, f } = vues(m)
  const nt = m.idx.length
  // les sommets qui se touchent ne font qu'un : on retrouve les morceaux d'un seul tenant
  const pere = new Int32Array(m.n)
  for (let i = 0; i < m.n; i++) pere[i] = i
  const tete = (i: number): number => {
    while (pere[i] !== i) i = pere[i] = pere[pere[i]]
    return i
  }
  const lier = (a: number, b: number) => {
    const [p, q] = [tete(a), tete(b)]
    if (p !== q) pere[Math.max(p, q)] = Math.min(p, q)
  }
  let T = 1024
  while (T < m.n * 2) T *= 2
  const table = new Int32Array(T).fill(-1)
  const q = (v: number) => Math.round(v * 400)
  let marque = -1
  for (let i = 0; i < m.n; i++) {
    const [x, y, z] = [q(f[i * 8]), q(f[i * 8 + 1]), q(f[i * 8 + 2])]
    // deux matières qui se touchent ne sont pas pour autant scellées : le volet n'est pas le mur
    const mat = o[i * PAS + 28]
    let h = (mat ^ Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (T - 1)
    for (; table[h] >= 0; h = (h + 1) & (T - 1)) {
      const j = table[h]
      if (q(f[j * 8]) === x && q(f[j * 8 + 1]) === y && q(f[j * 8 + 2]) === z && o[j * PAS + 28] === mat) break
    }
    if (table[h] < 0) table[h] = i
    else lier(i, table[h])
    const k = o[i * PAS + 31]
    if (k) {
      if (marque >= 0 && o[marque * PAS + 31] === k && i - marque < 400) lier(i, marque)
      marque = i
    }
    if (i % 1500 === 0) yield
  }
  for (let t = 0; t < nt; t += 3) {
    lier(m.idx[t], m.idx[t + 1])
    lier(m.idx[t], m.idx[t + 2])
    if (t % 9000 === 0) yield
  }
  const num = new Int32Array(m.n).fill(-1)
  const deQui = new Int32Array(m.n)
  let n = 0
  for (let i = 0; i < m.n; i++) {
    const p = tete(i)
    if (num[p] < 0) num[p] = n++
    deQui[i] = num[p]
  }
  yield
  const corps: Corps = { n, boite: new Float32Array(n * 6), mat: new Uint8Array(n), genre: new Uint8Array(n) }
  const B = corps.boite
  for (let c = 0; c < n; c++) for (let k = 0; k < 6; k++) B[c * 6 + k] = k < 3 ? 1e9 : -1e9
  for (let i = 0; i < m.n; i++) {
    const c = deQui[i]
    corps.mat[c] = o[i * PAS + 28]
    for (let k = 0; k < 3; k++) {
      const v = f[i * 8 + k]
      if (v < B[c * 6 + k]) B[c * 6 + k] = v
      if (v > B[c * 6 + 3 + k]) B[c * 6 + 3 + k] = v
    }
    if (i % 9000 === 0) yield
  }

  // le sol porteur et ce qui est couvert
  const sol = new Float32Array(N * N)
  const couvert = new Uint8Array(N * N)
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const h = l.hauteur(l.x + (i - N / 2 + 0.5) * G, l.z + (j - N / 2 + 0.5) * G)
      sol[j * N + i] = h < -0.25 ? -9 : h
    }
    if (j % 6 === 0) yield
  }
  const base = Math.max(0, l.hauteur(l.x, l.z))
  const pans: Pan[] = []
  // de quoi tirer au sort les points frappés, à proportion de ce qu'ils offrent
  type Point = { x: number; y: number; z: number; n: V3; aire: number; toit: boolean; mat: number }
  let cibles: Point[] = []
  /** un hameau de pieux et de peaux n'offre aucun grand pan : on frappe alors ce qu'il y a */
  const menues: Point[] = []
  const facade: V3 = [sin(l.lacet), 0, cos(l.lacet)]
  let haut = 0
  for (let t = 0; t < nt; t += 3) {
    if (t % 6000 === 0) yield
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]]
    const mat = o[a * PAS + 28]
    const p = (i: number): V3 => [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    const [A, D, E] = [p(a), p(b), p(c)]
    const [ux, uy, uz, vx, vy, vz] = [D[0] - A[0], D[1] - A[1], D[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]]
    const nn: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const d = Math.hypot(...nn)
    if (d < 1e-6) continue
    const aire = d / 2
    for (let k = 0; k < 3; k++) nn[k] /= d
    const toit = COUVERTS.includes(mat) && nn[1] > 0.3
    const ym = (A[1] + D[1] + E[1]) / 3
    // une terrasse, un étage : cela s'effondre aussi, bien que ce ne soit pas un toit
    const plancher = id !== 'carriere' && nn[1] > 0.9 && aire > 0.3 && ym > base + 1.8 && (MURS.includes(mat) || mat === MAT.BOIS)
    if (toit || plancher || (nn[1] > 0.75 && Math.max(A[1], D[1], E[1]) < base + 1.3 && !LEGERS.includes(mat))) {
      // on remplit les cases que le triangle recouvre
      const s = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz), Math.hypot(vx - ux, vz - uz)) / 0.3))
      for (let i = 0; i <= s; i++)
        for (let j = 0; j <= s - i; j++) {
          const k = case_(l, A[0] + (ux * i + vx * j) / s, A[2] + (uz * i + vz * j) / s)
          if (k < 0) continue
          if (toit) couvert[k] = 1
          else if (plancher) couvert[k] ||= 2
          // une arase, un rondin : des gravats n'y tiennent pas
          else if (aire > 0.06 && !(l.plaies && d / Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz), Math.hypot(vx - ux, vz - uz)) < 0.3)) sol[k] = Math.max(sol[k], A[1] + (uy * i + vy * j) / s)
        }
    }
    if (MURS.includes(mat) || COUVERTS.includes(mat)) haut = Math.max(haut, ym - base)
    // `quad` pose ses sommets par quatre : a et b à l'égout, c et d au faîte
    if (toit && aire > 0.5 && nn[1] < 0.985 && b === a + 1 && c === a + 2 && m.idx[t + 5] === a + 3 && Math.abs(A[1] - D[1]) < 0.02 && E[1] > A[1]) pans.push({ a: A, b: D, c: E, d: p(a + 3), n: nn })
    const grand = aire > 0.35 && (toit || (MURS.includes(mat) && Math.abs(nn[1]) < 0.3 && ym > base + 1.1))
    // les dépendances lointaines, au bord de l'eau ou au bout des champs, ne sont pas l'édifice
    if (Math.hypot(A[0] - l.x, A[2] - l.z) > LOIN) continue
    if (grand || (aire > 0.03 && ym > base + 0.9 && mat !== MAT.ROCHE && mat !== MAT.FEUILLE && t % 5 === 0)) {
      const face = nn[0] * facade[0] + nn[2] * facade[2]
      const g: Point = { x: 0, y: 0, z: 0, n: nn, aire: aire * (toit ? 1 : face > 0.5 ? 2.2 : 1), toit, mat }
      // un point au hasard du triangle, mais toujours le même ; un grand pan que l'on assiège en offre plusieurs
      const de_ = l.fronts && grand ? borne(Math.round(aire / 1.6), 1, 9) : 1
      g.aire /= de_
      for (let e = 0; e < de_; e++) {
        let [u, v] = [de(t, 3 + e * 7), de(t, 4 + e * 7)]
        if (u + v > 1) [u, v] = [1 - u, 1 - v]
        ;(grand ? cibles : menues).push({ ...g, x: A[0] + ux * u + vx * v, y: A[1] + uy * u + vy * v, z: A[2] + uz * u + vz * v })
      }
    }
  }
  for (let c = 0; c < n; c++) {
    const k = c * 6
    const [w, h, d] = [B[k + 3] - B[k], B[k + 4] - B[k + 1], B[k + 5] - B[k + 2]]
    const mat = corps.mat[c]
    const ici = Math.max(base, sol[case_(l, (B[k] + B[k + 3]) / 2, (B[k + 2] + B[k + 5]) / 2)] ?? base)
    const pied = B[k + 1] - ici
    corps.genre[c] =
      Math.hypot((B[k] + B[k + 3]) / 2 - l.x, (B[k + 2] + B[k + 5]) / 2 - l.z) > LOIN || (mat === MAT.ROCHE && Math.max(w, d) > 1.6) || mat === MAT.SOL || B[k + 4] - base < 0.3 ? GENRE.SOCLE
      : Math.hypot(w, h, d) < 1.15 || mat === MAT.FEU || mat === MAT.FEUILLE || mat === MAT.HERBE ? GENRE.ATOME
      : h > 1 && Math.max(w, d) < 0.9 && pied < 0.7 ? GENRE.FUT
      : pied > 1.1 ? GENRE.HAUT
      : GENRE.MUR
  }
  yield

  // les coups : toits et murs tour à tour, loin les uns des autres
  const graine = id.charCodeAt(0) * 31 + id.length * 7 + niveau
  const R = alea(graine)
  const coups: Coup[] = []
  if (cibles.length < 6) cibles = cibles.concat(menues)
  const aire = couvert.reduce((a, b) => a + (b === 1 ? 1 : 0), 0) * G * G
  const nb = cibles.length ? borne(Math.round(aire / 11), l.plaies ?? 3, 10) : 0
  const ampleur = borne(Math.sqrt(aire) / 8, 0.8, 1.35) * (l.plaies ? 0.72 : 1)
  for (let i = 0; i < nb; i++) {
    const veut = i % 5 !== 1 && i % 5 !== 3
    const l0 = cibles.filter((q) => q.toit === veut)
    const choix = l0.length ? l0 : cibles
    const total = choix.reduce((a, q) => a + q.aire, 0)
    let mieux = choix[0]
    let score = -Infinity
    const front = l.fronts?.length ? l.fronts[i % l.fronts.length] : null
    for (let k = 0; k < (front ? 16 : 8); k++) {
      let u = R() * total
      const q = choix.find((q) => (u -= q.aire) <= 0) ?? choix[0]
      const ecart = Math.min(6, ...coups.map((e) => Math.hypot(e.x - q.x, (e.y - q.y) * 0.5, e.z - q.z))) - (front ? Math.hypot(front[0] - q.x, front[1] - q.z) * 1.5 + (q.toit ? 0 : Math.abs(q.y - base - 1.9)) : 0)
      if (ecart > score) [score, mieux] = [ecart, q]
    }
    coups.push({ x: mieux.x, y: mieux.y, z: mieux.z, t: (l.plaies ? 0.2 : 0.45) + (i / nb) * (l.plaies ? 1.6 : 1.35), g: ampleur * (0.85 + R() * 0.35), nx: mieux.toit ? 0 : mieux.n[0], nz: mieux.toit ? 0 : mieux.n[2], toit: mieux.toit, mat: mieux.mat })
    yield
  }
  return { id, lieu: l, base, decor, m, de: deQui, corps, coups, pans, sol, couvert, haut, graine, leger: niveau === 1, maconne: niveau >= 3, chutes: new Float32Array(m.n).fill(NaN) }
}

/**
 * Le palier auquel la matière tombe en ce point. Au-dessus d'un coup, seule la
 * distance à plat compte : ce qui n'est plus porté tombe avec le reste.
 */
function chute(r: Releve<string>, x: number, y: number, z: number, lisse = false): number {
  let t = 9
  for (const c of r.coups) {
    const [dx, dy, dz] = [x - c.x, y < c.y ? c.y - y : 0, z - c.z]
    const d = c.t + Math.sqrt(dx * dx + dy * dy * 0.8 + dz * dz) / c.g
    if (d < t) t = d
  }
  // le pied des murs tient jusqu'à la ruine
  const pied = y - pose(r, x, z)
  return t + (lisse ? 0 : (grain(x * 2.3 + 7, y * 2.3, z * 2.3) - 0.5) * 0.5 + (grain(x * 6, y * 6 + 3, z * 6) - 0.5) * 0.2) + (pied < 1 ? (1 - Math.max(0, pied)) * 2.2 : 0)
}
// on relit toujours la mémoire, même au premier calcul : elle arrondit, et une ruine doit renaître au bit près
const chuteDe = (r: Releve<string>, i: number, x: number, y: number, z: number): number => {
  if (Number.isNaN(r.chutes[i])) r.chutes[i] = chute(r, x, y, z)
  return r.chutes[i]
}
/** le sol qui porte l'ouvrage ici : la terre, ou le haut d'un soubassement */
const pose = (r: Releve<string>, x: number, z: number): number => Math.max(r.base, solDe(r, x, z))

/** par cases d'une demi-unité : jusqu'à quel palier il y reste de la matière, et celui où elle n'est plus portée par rien */
interface Tient {
  reste: Float32Array
  lache: Uint8Array
}
const NY = 40
const cube = (r: Releve<string>, x: number, y: number, z: number): number => {
  const c = case_(r.lieu, x, z)
  const h = Math.floor((y - r.base) / G) + 4
  return c < 0 || h < 0 || h >= NY ? -1 : h * N * N + c
}
/**
 * Rien ne flotte : à chaque palier on part du sol et l'on remonte de proche en
 * proche dans ce qui reste ; ce qu'on n'atteint pas tombe avec ce qui le portait.
 */
function* porter(r: Releve<string>): Generator<void, Tient> {
  const { m, corps } = r
  const { o, f } = vues(m)
  const B = corps.boite
  const reste = new Float32Array(N * N * NY).fill(-9)
  /** la même chose sans le menu : un bout de solive ou une cruche ne portent rien */
  const fort = new Float32Array(N * N * NY).fill(-9)
  const pied = new Uint8Array(N * N * NY)
  const mettre = (x: number, y: number, z: number, v: number, socle = false, menu = false) => {
    const k = cube(r, x, y, z)
    if (k < 0) return
    if (v > reste[k]) reste[k] = v
    if (!menu && v > fort[k]) fort[k] = v
    if (socle || y < pose(r, x, z) + 0.7) pied[k] = 1
  }
  // un fût rompu perd tout ce qui dépasse la cassure
  for (let c = 0; c < corps.n; c++) {
    if (corps.genre[c] !== GENRE.FUT) continue
    const k = c * 6
    const [x, z] = [(B[k] + B[k + 3]) / 2, (B[k + 2] + B[k + 5]) / 2]
    let v = 9
    for (let y = B[k + 1]; y <= B[k + 4]; y += 0.25) {
      v = Math.min(v, chute(r, x, y, z) + TENUES(corps.mat[c]))
      // une hampe ne porte pas un toit
      mettre(x, y, z, v, false, Math.min(B[k + 3] - B[k], B[k + 5] - B[k + 2]) < 0.2)
    }
    if (c % 40 === 0) yield
  }
  let travail = 0
  const blocs = new Float32Array(corps.n).fill(NaN)
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, d] = [m.idx[t] * 8, m.idx[t + 1] * 8, m.idx[t + 2] * 8]
    const c = r.de[m.idx[t]]
    const g = corps.genre[c]
    if (g === GENRE.FUT) continue
    const mat = o[m.idx[t] * PAS + 28]
    const l = Math.max(Math.hypot(f[a] - f[b], f[a + 1] - f[b + 1], f[a + 2] - f[b + 2]), Math.hypot(f[d] - f[b], f[d + 1] - f[b + 1], f[d + 2] - f[b + 2]), Math.hypot(f[a] - f[d], f[a + 1] - f[d + 1], f[a + 2] - f[d + 2]))
    const s = Math.max(1, Math.ceil(l / 0.42))
    const k = c * 6
    if (g === GENRE.ATOME && Number.isNaN(blocs[c])) blocs[c] = chute(r, (B[k] + B[k + 3]) / 2, (B[k + 1] + B[k + 4]) / 2, (B[k + 2] + B[k + 5]) / 2)
    for (let i = 0; i <= s; i++)
      for (let j = 0; j <= s - i; j++) {
        const [u, v] = [i / s, j / s]
        const [x, y, z] = [0, 1, 2].map((q) => f[a + q] + (f[b + q] - f[a + q]) * u + (f[d + q] - f[a + q]) * v)
        // aux trois coins, le sommet le sait peut-être déjà
        const coin = i === s ? t + 1 : j === s ? t + 2 : i + j === 0 ? t : -1
        mettre(x, y, z, g === GENRE.SOCLE ? 9 : (g === GENRE.ATOME ? blocs[c] : coin < 0 ? chute(r, x, y, z) : chuteDe(r, m.idx[coin], x, y, z)) + TENUES(mat), g === GENRE.SOCLE && B[k + 1] < r.base + 1, g === GENRE.ATOME)
        if ((travail += 1) > 350) {
          travail = 0
          yield
        }
      }
  }
  const lache = new Uint8Array(N * N * NY).fill(9)
  const voisins: number[] = []
  for (const h of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const i of [-1, 0, 1]) if (h || j || i) voisins.push((h * N + j) * N + i)
  const faces = [1, -1, N, -N, N * N, -N * N]
  const deja = new Uint8Array(lache.length)
  for (let p = 0; p <= 3; p++) {
    const vu = new Uint8Array(lache.length)
    const file: number[] = []
    const tient = (k: number) => reste[k] >= p && lache[k] === 9
    for (let k = 0; k < vu.length; k++) if (pied[k] && tient(k)) file.push(k), (vu[k] = 1)
    yield
    for (let q = 0; q < file.length; q++) {
      // il faut de la matière franche pour porter : une esquille à la limite de la brèche n'y suffit pas
      if (fort[file[q]] < p + (p ? 0.2 : 0)) continue
      for (const v of voisins) {
        const k = file[q] + v
        // le menu ne tient que s'il touche : d'une case en diagonale, il pendrait dans le vide
        if (k >= 0 && k < vu.length && !vu[k] && tient(k) && (fort[k] >= p || faces.includes(v))) file.push(k), (vu[k] = 1)
      }
      if (q % 2500 === 2499) yield
    }
    for (let k = 0; k < vu.length; k++) {
      if (vu[k] || !tient(k)) continue
      // ce que rien ne porte déjà dans l'ouvrage intact est voulu ainsi
      if (!p) deja[k] = 1
      else if (!deja[k]) {
        lache[k] = p
        for (const v of voisins) if (lache[k + v] === 9 && reste[k + v] < p) lache[k + v] = p
      }
    }
    yield
  }
  return { reste, lache }
}
/** le premier appui sous un point, pour qu'une flamme ne brûle pas dans le vide */
function appui(r: Releve<string>, n: number, x: number, y: number, z: number): number {
  const t = r.tient!
  const bas = solDe(r, x, z)
  for (let h = y; h > bas + 0.3; h -= G) {
    const k = cube(r, x, h, z)
    if (k >= 0 && t.reste[k] >= n && t.lache[k] > n) return h - 0.15
  }
  return bas
}

/** de ce que l'on a pris d'assaut, il reste peu de chose ; d'un donjon, un moignon plus haut que les maisons */
const moignon = (r: Releve<string>): number => Math.max(borne(r.haut, 3, 6) * 0.6, r.haut * 0.42)
/** l'arase d'une ruine : des murs rongés, quelques pans qui résistent */
function arase(r: Releve<string>, x: number, z: number): number {
  const g = grain(x * 0.75 + 11, r.graine, z * 0.75)
  return 0.5 + Math.pow(g, 2.2) * (r.lieu.plaies ? moignon(r) : borne(r.haut, 3, 7) * 0.95) + (grain(x * 2.6, 5, z * 2.6) - 0.5) * 0.5
}

/** celle d'un mur de pierre : plus ample, pour qu'il descende en escalier au lieu de finir en cornes */
function crete(r: Releve<string>, x: number, z: number): number {
  const g = grain(x * 0.34 + 11, r.graine, z * 0.34)
  return 0.6 + Math.pow(g, 1.9) * (r.lieu.plaies ? moignon(r) : borne(r.haut, 3, 6) * 0.95)
}

// ── l'appareil : où passent les joints ───────────────────────────────────────
/** le tirage de matieres.ts, au bit près : les murs se rompent sur les joints que la texture dessine */
function tirer(i: number, j: number, pi: number, pj: number, g: number): number {
  let [x, y] = [(((i % pi) + pi) % pi) + Math.floor(g * 131), (((j % pj) + pj) % pj) + Math.floor(g * 977)]
  const [A, B] = [1664525, 1013904223]
  x = (Math.imul(x, A) + B) >>> 0
  y = (Math.imul(y, A) + B) >>> 0
  for (let k = 0; k < 2; k++) {
    x = (x + Math.imul(y, A)) >>> 0
    y = (y + Math.imul(x, A)) >>> 0
    ;[x, y] = [(x ^ (x >>> 16)) >>> 0, (y ^ (y >>> 16)) >>> 0]
  }
  return ((x ^ y) & 0xffffff) / 16777215
}
interface Appareil {
  /** hauteur d'assise */
  h: number
  /** le bord gauche du bloc `k` de l'assise `l` */
  joint: (k: number, l: number) => number
  /** le bloc de l'assise `l` où tombe `u` */
  bloc: (u: number, l: number) => number
}
function appareiller(large: number, h: number, decale: (l: number) => number, ecart: (k: number, l: number) => number): Appareil {
  const joint = (k: number, l: number) => (k + ecart(k, l) - decale(l)) * large
  return {
    h,
    joint,
    bloc: (u, l) => {
      let k = Math.floor(u / large + decale(l))
      while (u < joint(k, l)) k--
      while (u >= joint(k + 1, l)) k++
      return k
    },
  }
}
const TAILLE = appareiller(1.05, 0.52, (l) => tirer(l, 0, 8, 1, 3) * 0.9 + (((l % 2) + 2) % 2) * 0.5, (k, l) => (tirer(k, l, 4, 8, 4) - 0.5) * 0.5)
const TOUT_VENANT = appareiller(0.52, 0.36, (l) => (((l % 2) + 2) % 2) * 0.5 + hacher(l, 31, 0) * 0.3, (k, l) => (hacher(k, l, 32) - 0.5) * 0.5)
const appareilDe = (r: Releve<string>, mat: number): Appareil | null => (mat === MAT.PIERRE || mat === MAT.MARBRE ? TAILLE : mat === MAT.MOELLON || (mat === MAT.ENDUIT && r.maconne) ? TOUT_VENANT : null)

const TENUES = (mat: number): number => (MURS.includes(mat) ? TENUE : mat === MAT.BOIS ? 0.15 : mat === MAT.TISSU ? -0.25 : 0)

/** l'âme d'un mur ou d'un pan, là où il est rompu */
function ame(mat: number, c: Teinte): [number, Teinte] {
  if (mat === MAT.ENDUIT) return [MAT.MOELLON, [150, 128, 98]]
  if (COUVERTS.includes(mat)) return [MAT.BOIS, C.bois]
  if (mat === MAT.BOIS) return [MAT.BOIS, nuancer(C.boisClair, 1.05)]
  return [mat, nuancer(c, 0.8)]
}

/** un sommet en cours de taille : position, normale, teinte, matière déroulée, tenue ; puis les numéros sous lesquels on l'a déjà posé, dehors, à vif et dedans */
type S = [x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, v: number, b: number, a: number, u: number, w: number, val: number, i0: number, i1: number, i2: number]
const entre = (a: S, b: S, k: number): S => {
  const q = a.slice() as S
  for (let i = 0; i < 13; i++) q[i] += (b[i] - q[i]) * k
  q[13] = q[14] = q[15] = -1
  return q
}
/** un point posé sur une arête l'est une fois pour toutes : les deux triangles qu'elle sépare partagent le même */
class Aretes {
  private m = new Map<S, Map<S, S>>()
  sur(a: S, b: S, f: () => S): S {
    const q = this.m.get(a)?.get(b) ?? this.m.get(b)?.get(a)
    if (q) return q
    const n = f()
    const l = this.m.get(a)
    if (l) l.set(b, n)
    else this.m.set(a, new Map([[b, n]]))
    return n
  }
}
/** la part d'un polygone où `val` dépasse le seuil, et le segment de coupe */
function trancher(p: S[], seuil: number, dessus: boolean, l: Aretes): { p: S[]; coupe: S[] } {
  const q: S[] = []
  const coupe: S[] = []
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]]
    const [da, db] = [a[12] - seuil, b[12] - seuil]
    if (da >= 0 === dessus) q.push(a)
    if (da >= 0 !== db >= 0) {
      const c = l.sur(a, b, () => entre(a, b, da / (da - db)))
      c[12] = seuil
      q.push(c)
      coupe.push(c)
    }
  }
  return { p: q, coupe }
}

/** l'ouvrage au palier `n` */
export function* abimer(r: Releve<string>, n: Palier): Generator<void, Abime> {
  const { m, corps, decor } = r
  const { lache } = (r.tient ??= yield* porter(r))
  const { o, f, w, s } = vues(m)
  const B = corps.boite
  const { base } = r
  const ruine = n === RUINE
  const seuil = Math.min(n, 3)
  const neuf = new Maillage(r.graine)
  neuf.idx = []

  // ── ce que devient chaque sommet, puis chaque morceau ──
  const val = new Float32Array(m.n)
  /** pour un morceau qui tient ou tombe d'un bloc ; pour un fût, la cote où il est rompu */
  const sort = new Float32Array(corps.n)
  /** ce qui reste au-dessus du seuil ; en ruine, l'arase compte aussi */
  const tenue = (x: number, y: number, z: number, mat: number, haut: boolean, i = -1): number => {
    const k = cube(r, x, y, z)
    const v = k >= 0 && lache[k] <= seuil ? -1 : (i < 0 ? chute(r, x, y, z) : chuteDe(r, i, x, y, z)) + TENUES(mat) - seuil
    if (!ruine) return v
    return Math.min(v, haut || LEGERS.includes(mat) ? -1 : (arase(r, x, z) - (y - pose(r, x, z))) * 0.9)
  }
  for (let i = 0; i < m.n; i++) {
    const c = r.de[i]
    val[i] = corps.genre[c] === GENRE.SOCLE ? 9 : tenue(f[i * 8], f[i * 8 + 1], f[i * 8 + 2], o[i * PAS + 28], corps.genre[c] === GENRE.HAUT, i)
    // hors d'atteinte des coups, mais posé sur ce qu'ils ont abattu
    if (corps.genre[c] === GENRE.SOCLE) {
      const k = cube(r, f[i * 8], f[i * 8 + 1], f[i * 8 + 2])
      if (k >= 0 && lache[k] <= seuil) sort[c] = -1
    }
    if (i % 1200 === 0) yield
  }
  for (let c = 0; c < corps.n; c++) {
    if (c % 800 === 0) yield
    const k = c * 6
    const [x, z] = [(B[k] + B[k + 3]) / 2, (B[k + 2] + B[k + 5]) / 2]
    const y = (B[k + 1] + B[k + 4]) / 2
    const g = corps.genre[c]
    const mat = corps.mat[c]
    if (g === GENRE.ATOME) {
      sort[c] = tenue(x, y, z, mat, false)
      if (mat === MAT.FEU && n >= 2) sort[c] = -1
      // en ruine, le menu mobilier est enseveli
      if (ruine && (B[k + 4] - base > 1 || hacher(c, 7, r.graine) < 0.6)) sort[c] = -1
    } else if (g === GENRE.FUT) {
      sort[c] = 1e3
      for (let h = B[k + 1]; h < B[k + 4]; h += 0.15)
        if (tenue(x, h, z, mat, false) < 0) {
          sort[c] = h + 0.05
          break
        }
    }
  }

  // ── teintes : la suie autour des brèches, puis partout ──
  const autour = [0, 0.3, 0.7, 0.9, 0.62][n]
  const partout = [0, 0, 0.08, 0.2, 0.24][n]
  const suie = (x: number, y: number, z: number, v: number): number => borne(lisse(n > 1 ? 1.1 : 0.6, 0, v) * autour + partout * (0.4 + 1.2 * grain(x * 0.7, y * 0.5, z * 0.7 + 9)), 0, 0.93)
  const teindre = (c: number, k: number, i: number): number => c + (SUIE[i] - c) * k

  // ── tailler ──
  const carte = new Int32Array(m.n).fill(-1)
  const garder = (i: number): number => {
    if (carte[i] >= 0) return carte[i]
    const j = neuf.reprendre(w, i)
    const k = i * PAS
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    // un fût noircit à partir de sa cassure : ses tronçons entiers et ses tronçons taillés doivent s'accorder
    const v = corps.genre[r.de[i]] === GENRE.FUT ? (sort[r.de[i]] - y) * 1.4 : val[i]
    // la roche du front de taille ne brûle pas
    const g = o[k + 28] === MAT.ROCHE ? 0 : suie(x, y, z, v)
    const enduit = o[k + 28] === MAT.ENDUIT
    if (g > 0.01 || enduit) neuf.retoucher(j, x, y, z, teindre(o[k + 16], g, 0), teindre(o[k + 17], g, 1), teindre(o[k + 18], g, 2), enduit ? Math.max(o[k + 19], 255 * lisse(1.5, 0.3, val[i])) : -1)
    return (carte[i] = j)
  }
  const poser = (p: S[], mat: number, t: Teinte | null, envers = false, dos = 0): void => {
    if (p.length < 3) return
    const k = envers ? -1 : 1
    const id: number[] = []
    const memo = envers ? 15 : t ? 14 : 13
    for (const q of p) {
      if (q[memo] >= 0) {
        id.push(q[memo])
        continue
      }
      const g = suie(q[0], q[1], q[2], q[12])
      const c: Teinte = t ?? [q[6], q[7], q[8]]
      neuf.usure = mat === MAT.ENDUIT ? Math.max(q[9] / 255, lisse(1.5, 0.3, q[12])) : 0
      const j = neuf.sommet([q[0] - q[3] * dos, q[1] - q[4] * dos, q[2] - q[5] * dos], [q[3] * k, q[4] * k, q[5] * k], [teindre(c[0], g, 0), teindre(c[1], g, 1), teindre(c[2], g, 2)], q[10], q[11], mat)
      q[memo] = j
      id.push(j)
    }
    for (let i = 1; i < id.length - 1; i++) envers ? neuf.idx.push(id[0], id[i + 1], id[i]) : neuf.idx.push(id[0], id[i], id[i + 1])
  }
  /** la tranche d'un mur rompu, du parement vers l'intérieur */
  const tranche = (a: S, b: S, ep: number, mat: number, t: Teinte): void => {
    const cote = (q: S): S[] => {
      const e = ep * (0.92 + 0.16 * grain(q[0] * 5, q[1] * 5, q[2] * 5))
      const d = q.slice() as S
      d[0] -= q[3] * e
      d[1] -= q[4] * e
      d[2] -= q[5] * e
      return [q, d]
    }
    const [[a0, a1], [b0, b1]] = [cote(a), cote(b)]
    const [ux, uy, uz, vx, vy, vz] = [b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2], a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]]
    const nn: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const d = Math.hypot(...nn)
    if (d < 1e-7) return
    const lg = Math.hypot(ux, uy, uz)
    const q = [a0, b0, b1, a1].map((e, i) => {
      const c = e.slice() as S
      c[13] = c[14] = c[15] = -1
      ;[c[3], c[4], c[5]] = [nn[0] / d, nn[1] / d, nn[2] / d]
      ;[c[10], c[11]] = [a0[10] + (i === 1 || i === 2 ? lg : 0), i > 1 ? ep : 0]
      return c
    })
    poser(q, mat, t)
  }
  const normaleDe = (i: number): V3 => [s[i * PAS + 12] / 127, s[i * PAS + 13] / 127, s[i * PAS + 14] / 127]
  const lus: (S | undefined)[] = []
  const lire = (i: number): S => {
    const k = i * PAS
    return (lus[i] ??= [f[i * 8], f[i * 8 + 1], f[i * 8 + 2], ...normaleDe(i), o[k + 16], o[k + 17], o[k + 18], o[k + 19], f[i * 8 + 5], f[i * 8 + 6], val[i], -1, -1, -1])
  }
  const zone = n === 1 ? 0.7 : 1.1
  /** ce que vaut la pierre en ce point, sans le grain qui déchire le bois et l'enduit */
  const massif = (x: number, y: number, z: number, mat: number, haut: boolean): number => {
    const k = cube(r, x, y, z)
    if ((k >= 0 && lache[k] <= seuil) || (ruine && haut)) return -1
    const v = chute(r, x, y, z, true) + TENUES(mat) - seuil
    return ruine ? Math.min(v, (crete(r, x, z) - (y - pose(r, x, z))) * 0.9) : v
  }
  /** au-delà, ni brèche ni suie à dessiner : les blocs se fondent en un seul pan */
  const SAUF = 1.05
  /** les blocs déjà jugés, par morceau : toutes les facettes d'un même bloc partagent son sort */
  const juges = new Map<string, { p: V3; v: number }[]>()
  const juger = (cle: string, p: V3, f: () => number): number => {
    let l = juges.get(cle)
    if (!l) juges.set(cle, (l = []))
    const d = l.find((e) => Math.hypot(e.p[0] - p[0], e.p[1] - p[1], e.p[2] - p[2]) < 0.8)
    if (d) return d.v
    travail += 4
    const v = f()
    l.push({ p, v })
    return v
  }
  /** taille un triangle de maçonnerie bloc par bloc ; faux s'il n'a pas de quoi porter un appareil */
  const debiter = function* (T: Tri, q: Appareil, corpsN: number, mat: number, haut: boolean, ep: number, lisere: number, double: boolean, am: number, at: Teinte): Generator<void, boolean> {
    const [A, D, E] = T
    const [u1, v1, u2, v2] = [D[10] - A[10], D[11] - A[11], E[10] - A[10], E[11] - A[11]]
    const det = u1 * v2 - u2 * v1
    if (Math.abs(det) < 1e-5) return false
    const plat = Math.abs(A[4]) > 0.6
    /** le sommet qui se trouve en (u, v) de la matière déroulée */
    const en = (u: number, v: number): S => {
      const [b, c] = [((u - A[10]) * v2 - (v - A[11]) * u2) / det, ((v - A[11]) * u1 - (u - A[10]) * v1) / det]
      const s = A.map((a, i) => a + (D[i] - a) * b + (E[i] - a) * c) as S
      s[13] = s[14] = s[15] = -1
      s[12] = tenue(s[0], s[1], s[2], mat, haut)
      return s
    }
    /** le sort d'un bloc, jugé au cœur du mur : ses deux parements tombent ensemble */
    const sortDe = (k: number, l: number): number => {
      const [u, v] = [(q.joint(k, l) + q.joint(k + 1, l)) / 2, (l + 0.5) * q.h]
      const [b, c] = [((u - A[10]) * v2 - (v - A[11]) * u2) / det, ((v - A[11]) * u1 - (u - A[10]) * v1) / det]
      const e = Math.min(0.18, ep / 2)
      const p = [0, 1, 2].map((i) => A[i] + (D[i] - A[i]) * b + (E[i] - A[i]) * c - A[i + 3] * e) as V3
      return juger(`${corpsN}/${k}/${l}`, p, () => massif(...p, mat, haut) + (hacher(k, l, corpsN) - 0.5) * 0.3)
    }
    /** un bloc n'est là que si l'un des deux qui le portent y est aussi */
    const la = (k: number, l: number): boolean => {
      if (sortDe(k, l) < 0) return false
      if (plat || v2 * v2 + v1 * v1 < 1e-6) return true
      const [g, d] = [q.joint(k, l) + 0.06, q.joint(k + 1, l) - 0.06]
      return sortDe(q.bloc(g, l - 1), l - 1) >= 0 || sortDe(q.bloc(d, l - 1), l - 1) >= 0
    }
    type P2 = [number, number]
    /** garde d'un polygone ce qui est au-delà de `c` sur l'axe donné, ou en deçà */
    const rogner = (p: P2[], axe: 0 | 1, c: number, s: 1 | -1): P2[] => {
      const r: P2[] = []
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length]
        const [da, db] = [(a[axe] - c) * s, (b[axe] - c) * s]
        if (da >= 0) r.push(a)
        if (da >= 0 !== db >= 0) {
          const t = da / (da - db)
          const m: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
          m[axe] = c
          r.push(m)
        }
      })
      return r
    }
    const ferme = (a: P2, b: P2) => {
      if (ep > 0 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) tranche(en(...a), en(...b), ep, am, at)
    }
    const tout: P2[] = T.map((s) => [s[10], s[11]])
    const [bas, haute] = [Math.min(...tout.map((p) => p[1])), Math.max(...tout.map((p) => p[1]))]
    const [gauche, droite] = [Math.min(...tout.map((p) => p[0])), Math.max(...tout.map((p) => p[0]))]
    const entiere = (l: number): boolean => {
      for (let k = q.bloc(gauche + 1e-4, l); q.joint(k, l) < droite; k++) if (sortDe(k, l) < SAUF) return false
      return true
    }
    for (let l = Math.floor(bas / q.h + 1e-4); l * q.h < haute - 1e-4; l++) {
      const l0 = l
      if (entiere(l)) while ((l + 1) * q.h < haute - 1e-4 && entiere(l + 1)) l++
      const [y0, y1] = [l0 * q.h, (l + 1) * q.h]
      const rang = rogner(rogner(tout, 1, y0, 1), 1, y1, -1)
      if (rang.length < 3) continue
      const [g, d] = [Math.min(...rang.map((p) => p[0])), Math.max(...rang.map((p) => p[0]))]
      travail += 3
      if (travail > 200) {
        travail = 0
        yield
      }
      for (let k = q.bloc(g + 1e-4, l); q.joint(k, l) < d - 1e-4; k++) {
        if ((travail += 5) > 200) {
          travail = 0
          yield
        }
        if (!la(k, l)) continue
        // loin des brèches, les blocs d'une assise ne font qu'un
        const k0 = k
        if (sortDe(k, l) > SAUF) while (q.joint(k + 1, l) < d && sortDe(k + 1, l) > SAUF) k++
        const [x0, x1] = [q.joint(k0, l), q.joint(k + 1, l)]
        const p = rogner(rogner(rang, 0, x0, 1), 0, x1, -1)
        if (p.length < 3) continue
        const s = p.map((e) => en(...e))
        const v0 = Math.min(...s.map((e) => e[12]))
        if (lisere && v0 < lisere) {
          poser(trancher(s, lisere, true, liseres).p, mat, null)
          poser(trancher(s, lisere, false, liseres).p, am, at)
        } else poser(s, mat, null)
        if (double && v0 < 1) poser(s, MAT.ENDUIT, nuancer(P.sable, 0.72), true, ep)
        // les faces que les blocs absents découvrent
        const sur = (axe: 0 | 1, c: number): P2 | null => {
          const e = p.filter((a) => Math.abs(a[axe] - c) < 1e-5).map((a) => a[1 - axe])
          return e.length > 1 ? [Math.min(...e), Math.max(...e)] : null
        }
        for (const [x, kk] of [[x0, k0 - 1], [x1, k + 1]]) {
          const e = sur(0, x)
          if (e && !la(kk, l)) ferme([x, e[0]], [x, e[1]])
        }
        for (const [y, ll] of [[y0, l0 - 1], [y1, l + 1]]) {
          const e = sur(1, y)
          if (!e) continue
          for (let j = q.bloc(e[0] + 1e-4, ll); q.joint(j, ll) < e[1] - 1e-4; j++)
            if (!la(j, ll)) ferme([Math.max(e[0], q.joint(j, ll)), y], [Math.min(e[1], q.joint(j + 1, ll)), y])
        }
      }
    }
    return true
  }
  /** de combien la tenue peut baisser entre les sommets d'un triangle de côté `l` : la distance aux coups, et le grain */
  const gm = Math.min(...r.coups.map((c) => c.g), 1)
  const portee = (l: number): number => (l * 0.58) / gm + Math.min(0.6, l) + (ruine ? Math.min(2, l) : 0)
  let travail = 0
  type Tri = [S, S, S]
  const [milieux, bords, liseres] = [new Aretes(), new Aretes(), new Aretes()]
  const suieDe = (q: S): number => suie(q[0], q[1], q[2], q[12])
  for (let t = 0; t < m.idx.length; t += 3) {
    if ((travail += 1) > 260) {
      travail = 0
      yield
    }
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]]
    const e = r.de[a]
    const g = corps.genre[e]
    const mat = o[a * PAS + 28]
    if (g === GENRE.SOCLE) {
      if (sort[e] < 0) continue
      neuf.idx.push(garder(a), garder(b), garder(c))
      continue
    }
    if (g === GENRE.ATOME) {
      if (sort[e] >= 0) neuf.idx.push(garder(a), garder(b), garder(c))
      continue
    }
    const T3: Tri = [lire(a), lire(b), lire(c)]
    if (g === GENRE.FUT) {
      if (Math.min(T3[0][1], T3[1][1], T3[2][1]) > sort[e] + 0.6) continue
      if (Math.max(T3[0][1], T3[1][1], T3[2][1]) < sort[e] - 0.6) {
        neuf.idx.push(garder(a), garder(b), garder(c))
        continue
      }
      // la cassure d'un fût est à peu près plane, un peu de biais
      for (const q of T3) q[12] = (sort[e] - q[1] + (grain(q[0] * 4, 2, q[2] * 4) - 0.5) * 0.5) * 1.4
    }
    const lg = Math.max(Math.hypot(T3[0][0] - T3[1][0], T3[0][1] - T3[1][1], T3[0][2] - T3[1][2]), Math.hypot(T3[1][0] - T3[2][0], T3[1][1] - T3[2][1], T3[1][2] - T3[2][2]), Math.hypot(T3[0][0] - T3[2][0], T3[0][1] - T3[2][1], T3[0][2] - T3[2][2]))
    const bas = Math.min(T3[0][12], T3[1][12], T3[2][12])
    const mur = MURS.includes(mat)
    /** l'enduit et les tuiles tombent plus large que ce qu'ils couvrent */
    const lisere = mat === MAT.ENDUIT ? 0.5 : COUVERTS.includes(mat) ? 0.2 : 0
    // hors d'atteinte, ou trop petit pour qu'on le retaille : le sommet d'origine suffit
    const appareil = g === GENRE.FUT || lg < 0.8 ? null : appareilDe(r, mat)
    if (bas - portee(lg) > (appareil ? 1.4 : zone) || (!appareil && lg <= L_MAX && bas >= (mur && g !== GENRE.FUT ? Math.max(lisere, 0.6) : lisere))) {
      neuf.idx.push(garder(a), garder(b), garder(c))
      continue
    }
    const [am, at] = ame(mat, [o[a * PAS + 16], o[a * PAS + 17], o[a * PAS + 18]])
    // l'épaisseur : celle du morceau si c'est un volume fermé, celle d'un mur si ce n'est qu'une feuille
    const nor = T3[0]
    const k = e * 6
    const prof = Math.abs(nor[3]) * (B[k + 3] - B[k]) + Math.abs(nor[4]) * (B[k + 4] - B[k + 1]) + Math.abs(nor[5]) * (B[k + 5] - B[k + 2])
    const plat = Math.max(B[k + 3] - B[k], B[k + 5] - B[k + 2], B[k + 4] - B[k + 1])
    const feuille = prof > Math.min(1.2, plat * 0.6) || prof < 0.02
    const ep = mat === MAT.TISSU || mat === MAT.FENETRE || mat === MAT.BRONZE ? 0 : COUVERTS.includes(mat) ? 0.13 : mat === MAT.UNI ? 0.05 : mat === MAT.BOIS ? Math.min(0.07, feuille ? 0.07 : prof * 0.9) : g === GENRE.FUT ? Math.min(0.3, prof * 0.55) : feuille ? 0.2 : Math.min(0.22, prof * 0.95)
    if (appareil && (yield* debiter(T3, appareil, e, mat, g === GENRE.HAUT, feuille ? 0.34 : Math.min(0.34, prof * 0.95), lisere, mur && feuille, am, at))) continue
    /** ce qu'un triangle laisse, du plus gros au plus fin ; `entier` : rien n'y manque, il peut se refondre avec son voisin */
    const feuilles: Tri[] = []
    const affiner = (q: Tri): boolean => {
      travail += 2
      const l2 = [0, 1, 2].map((i) => Math.hypot(q[i][0] - q[(i + 1) % 3][0], q[i][1] - q[(i + 1) % 3][1], q[i][2] - q[(i + 1) % 3][2]))
      const L = Math.max(...l2)
      const [v0, v1] = [Math.min(q[0][12], q[1][12], q[2][12]), Math.max(q[0][12], q[1][12], q[2][12])]
      // fin au bord de la brèche, plus large là où seule la suie varie
      if (g !== GENRE.FUT && v1 + portee(L) >= 0 && L > L_MAX && v0 - portee(L) < (L > 1.1 ? zone : lisere)) {
        const i = l2.indexOf(L)
        const [A, D, E] = [q[i], q[(i + 1) % 3], q[(i + 2) % 3]]
        const M = milieux.sur(A, D, () => {
          const q = entre(A, D, 0.5)
          q[12] = tenue(q[0], q[1], q[2], mat, g === GENRE.HAUT)
          return q
        })
        const debut = feuilles.length
        const [u, v] = [affiner([A, M, E]), affiner([M, D, E])]
        // la coupure n'a servi à rien : ni brèche, ni suie que les coins ne disent déjà
        if (!u || !v || Math.abs(suieDe(M) - (suieDe(A) + suieDe(D)) / 2) > 0.14) return false
        feuilles.length = debut
        feuilles.push(q)
        return true
      }
      feuilles.push(q)
      return v0 >= lisere
    }
    if (affiner(T3) && g !== GENRE.FUT && (!mur || bas >= 0.8)) {
      neuf.idx.push(garder(a), garder(b), garder(c))
      continue
    }
    for (const q of feuilles) {
      const [v0, v1] = [Math.min(q[0][12], q[1][12], q[2][12]), Math.max(q[0][12], q[1][12], q[2][12])]
      if (v1 < 0) continue
      const { p, coupe } = v0 < 0 ? trancher(q, 0, true, bords) : { p: q as S[], coupe: [] }
      if (p.length < 3) continue
      if (coupe.length === 2 && ep > 0) tranche(coupe[0], coupe[1], ep, am, at)
      if (lisere && v0 < lisere) {
        poser(trancher(p, lisere, true, liseres).p, mat, null)
        poser(trancher(p, lisere, false, liseres).p, am, at)
      } else poser(p, mat, null)
      // le parement intérieur, qui ferme l'épaisseur
      if (mur && feuille && g !== GENRE.FUT && v0 < 0.8) poser(p, MAT.ENDUIT, nuancer(P.sable, 0.72), true, ep)
    }
  }
  yield

  // ── les volets pendent à leur gond ──
  if (!ruine && n > 0) yield* pendre(r, carte, neuf, sort)

  // ── la charpente mise à nu ──
  const bois = new Maillage(r.graine + 1)
  const { reste } = r.tient
  const porte = ([x, y, z]: V3): boolean =>
    [0, -G * 0.7].some((d) => {
      const k = cube(r, x, y + d, z)
      return k >= 0 && reste[k] >= seuil && lache[k] > seuil
    })
  const poutrelle = (f: (k: number) => V3, r0: number, cle: number, i: number) => {
    const M = 8
    const vals = Array.from({ length: M + 1 }, (_, k) => {
      const p = f(k / M)
      const c = cube(r, ...p)
      return c >= 0 && lache[c] <= seuil ? -3 : chute(r, ...p) - seuil
    })
    if (Math.min(...vals) > 0.25) return
    // de ce que l'on assiège, la carcasse tient longtemps après le toit
    const tient = 0.45 + de(cle, i) * 0.8 + (r.lieu.plaies ? 0.7 : 0)
    for (let k = 0; k < M; ) {
      if (vals[k] + tient < 0) {
        k++
        continue
      }
      let j = k
      while (j < M && vals[j + 1] + tient >= 0) j++
      // un tronçon que ni mur ni couverture ne touche plus est tombé lui aussi
      let tenu = false
      for (let q = k; q <= j && !tenu; q++) tenu = porte(f(q / M))
      if (j > k && tenu) bois.poutre(f(k / M), f(j / M), r0, MAT.BOIS, n >= 3 && Math.min(vals[k], vals[j]) < 0 ? nuancer(SUIE, 1 + de(cle, 4)) : nuancer(C.bois, 0.75 + de(cle, 5) * 0.3), 5)
      k = j + 1
    }
  }
  for (const [i, p] of r.pans.entries()) {
    if (ruine) break
    const large = Math.hypot(p.b[0] - p.a[0], p.b[2] - p.a[2])
    const nb = Math.max(2, Math.round(large / 0.52))
    const point = (u: number, v: number): V3 => [0, 1, 2].map((k) => (p.a[k] + (p.b[k] - p.a[k]) * u) * (1 - v) + (p.d[k] + (p.c[k] - p.d[k]) * u) * v - p.n[k] * 0.09) as V3
    for (let k = 0; k < nb; k++) poutrelle((v) => point((k + 0.5) / nb, v), 0.05, k, i)
    for (const v of [0.3, 0.68]) poutrelle((u) => point(u, v), 0.062, 40 + v * 10, i)
    yield
  }
  if (!ruine) for (const [k, [bas, faite]] of (r.lieu.chevrons ?? []).entries()) poutrelle((v) => [0, 1, 2].map((q) => bas[q] + (faite[q] - bas[q]) * v) as V3, 0.055, k, 90)

  // ── ce qui est tombé ──
  const tas = new Maillage(r.graine + 2)
  const foyers: Abime['foyers'] = []
  const impacts: Abime['impacts'] = []
  if (ruine) yield* ensevelir(r, tas, foyers)
  else yield* joncher(r, n, tas, foyers)
  for (const c of r.coups) if (n >= 3 || c.t < n) impacts.push([c.x, c.y, c.z, c.g * Math.max(0.3, seuil - c.t)])
  // les fûts rompus gisent au pied de leur souche
  const l = r.lieu
  if (n >= 2)
    for (let c = 0; c < corps.n; c++) {
      const k = c * 6
      if (corps.genre[c] !== GENRE.FUT || sort[c] > B[k + 4] - 0.4 || !(MURS.includes(corps.mat[c]) || corps.mat[c] === MAT.BOIS)) continue
      const [x, z, q] = [(B[k] + B[k + 3]) / 2, (B[k + 2] + B[k + 5]) / 2, Math.min(B[k + 3] - B[k], B[k + 5] - B[k + 2]) / 2]
      if (q < 0.07) continue
      const a = Math.atan2(x - l.x, z - l.z) + (de(c, 1) - 0.5) * 1.6
      const lg = Math.min(1.5, (B[k + 4] - sort[c]) * 0.6)
      const [u, v] = [x + sin(a) * (0.35 + lg / 2), z + cos(a) * (0.35 + lg / 2)]
      const y = solDe(r, u, v)
      if (y < -1 || gene(r, u, v, 0.3 + lg / 2)) continue
      tambour(tas, u, y, v, a, q * 0.86, lg, corps.mat[c], nuancer(couleurDe(o, r, c), 0.86), de(c, 2))
    }
  yield

  // ── tout réunir, prêt pour la carte graphique ──
  for (const e of [bois, tas]) {
    if (!e.n) continue
    const ew = vues(e).w
    const d = neuf.n
    for (let i = 0; i < e.n; i++) neuf.reprendre(ew, i)
    for (let i = 0; i < e.idx.length; i++) neuf.idx.push(e.idx[i] + d)
    yield
  }
  neuf.oriente = true
  // la prochaine étape est la chute : il se brisera en blocs
  if (n === 3) yield* concasser(neuf)
  yield* appreter(neuf)
  const sert = n < 2
  return { palier: n, m: neuf, tas, feux: sert ? decor.feux : [], fumees: sert ? decor.fumees : [], foyers, impacts }
}

/** calcule d'avance ce que le téléversement calculerait d'un trait */
export function* appreter(m: Maillage): Generator<void, void> {
  const { f } = vues(m)
  const boite: [number, number, number, number, number, number] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < m.n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = f[i * 8 + k]
      if (v < boite[k]) boite[k] = v
      if (v > boite[k + 3]) boite[k + 3] = v
    }
    if (i % 12000 === 11999) yield
  }
  const idx = new Uint32Array(m.idx.length)
  for (let i = 0; i < idx.length; i++) {
    idx[i] = m.idx[i]
    if (i % 60000 === 59999) yield
  }
  m.appret = { boite, idx }
}

function couleurDe(o: Uint8Array, r: Releve<string>, c: number): Teinte {
  const i = r.de.indexOf(c) * PAS
  return [o[i + 16], o[i + 17], o[i + 18]]
}

/** les volets que le choc a dégondés penchent, chacun de son côté */
function* pendre(r: Releve<string>, carte: Int32Array, neuf: Maillage, sort: Float32Array): Generator<void> {
  const { o, f } = vues(r.m)
  const B = r.corps.boite
  const { o: no } = vues(neuf)
  for (let i = 0; i < r.m.n; i++) {
    if (i % 4000 === 0) yield
    if (!o[i * PAS + 31] || carte[i] < 0) continue
    const c = r.de[i]
    if (sort[c] > 0.9 || hacher(c, 3, r.graine) < 0.25) continue
    const k = c * 6
    // il tourne dans son plan autour du gond du haut
    const [wx, wz] = [B[k + 3] - B[k], B[k + 5] - B[k + 2]]
    const lg = Math.hypot(wx, wz) || 1
    const [ux, uz] = [wx / lg, wz / lg]
    const sens = hacher(c, 4, r.graine) < 0.5 ? 1 : -1
    const a = sens * (0.18 + hacher(c, 5, r.graine) * 0.4)
    const [gx, gy, gz] = [sens > 0 ? B[k] : B[k + 3], B[k + 4], sens > 0 ? B[k + 2] : B[k + 5]]
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    const u = (x - gx) * ux + (z - gz) * uz
    const h = y - gy
    const du = u * cos(a) - h * sin(a) - u
    const j = carte[i]
    neuf.retoucher(j, x + ux * du, gy + u * sin(a) + h * cos(a), z + uz * du, no[j * PAS + 16], no[j * PAS + 17], no[j * PAS + 18])
  }
}

// ── les décombres ────────────────────────────────────────────────────────────

const distance = (x: number, z: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]): number => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = borne(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}
const trajets = (t: Tache): [readonly [number, number], readonly [number, number]][] => t.map((e, i) => [[e.p[0], e.p[2]], [t[(i + 1) % t.length].p[0], t[(i + 1) % t.length].p[2]]])
/** là où l'on passe et où l'on travaille, rien ne traîne */
const gene = (r: Releve<string>, x: number, z: number, e: number): boolean => r.lieu.gene(x, z, e)

/** un bout de toile retombé en deux plis */
function lambeau(m: Maillage, x: number, y: number, z: number, l: number, t: Teinte, cle: number): void {
  const a = de(cle, 14) * 6.28
  const p = (u: number, v: number, h: number): V3 => [x + (cos(a) * u - sin(a) * v) * l, y + h * l, z + (sin(a) * u + cos(a) * v) * l]
  const h = 0.12 + de(cle, 15) * 0.3
  m.quad(p(-1, 0.6, 0.02), p(0, 0.75, h), p(0.1, -0.6, h * 0.8), p(-0.8, -0.7, 0.02), MAT.TISSU, t)
  m.quad(p(0, 0.75, h), p(0.9, 0.5, 0.02), p(1, -0.4, 0.02), p(0.1, -0.6, h * 0.8), MAT.TISSU, nuancer(t, 0.82))
}
/** un morceau de ce dont l'édifice est fait */
function morceau(m: Maillage, x: number, y: number, z: number, taille: number, c: Pick<Coup, 'toit' | 'mat'>, cle: number, noir: number): void {
  const q = de(cle, 11)
  const g = (t: Teinte): Teinte => [t[0] + (SUIE[0] - t[0]) * noir, t[1] + (SUIE[1] - t[1]) * noir, t[2] + (SUIE[2] - t[2]) * noir]
  if (c.toit && q < 0.62) {
    if (c.mat === MAT.TUILE) tesson(m, x, y, z, 0.16 + taille * 0.5, g(nuancer(C.toit, 0.7 + de(cle, 12) * 0.5)), cle)
    else eclat(m, x, y, z, 0.3 + taille, MAT.CHAUME, g(nuancer(C.chaume, 0.6 + de(cle, 12) * 0.4)), cle)
  } else if (q > 0.88 || c.mat === MAT.BOIS || (c.mat === MAT.TISSU && q > 0.5)) eclat(m, x, y, z, 0.35 + taille * 1.5, MAT.BOIS, g(nuancer(C.bois, 0.6 + de(cle, 12) * 0.5)), cle)
  else if (c.mat === MAT.UNI) tesson(m, x, y, z, 0.12 + taille * 0.6, g(nuancer(C.argile, 0.7 + de(cle, 12) * 0.5)), cle)
  // de la toile il reste des lambeaux
  else if (c.mat === MAT.TISSU) lambeau(m, x, y, z, 0.2 + taille * 1.3, g(nuancer([152, 116, 78], 0.6 + de(cle, 12) * 0.45)), cle)
  else {
    const mur = c.toit || c.mat === MAT.ENDUIT ? MAT.MOELLON : c.mat
    caillou(m, x, y, z, taille, mur === MAT.MOELLON ? MAT.ENDUIT : mur, g(nuancer(mur === MAT.MOELLON ? [158, 138, 108] : mur === MAT.MARBRE ? P.marbre : C.pierreClaire, 0.7 + de(cle, 13) * 0.35)), cle)
  }
}
/**
 * Ce qu'un tas a de rompu : chaque point appartient au bloc le plus proche, qui penche
 * à sa manière. Sans cela une coulée de gravats contre un mur n'est qu'une rampe lisse.
 */
function bloc(x: number, z: number): { h: number; nx: number; nz: number; t: number } {
  const T = 0.46
  let [d, m, n, px, pz] = [9, 0, 0, 0, 0]
  for (let i = Math.floor(x / T) - 1, a = 0; a < 3; a++, i++)
    for (let j = Math.floor(z / T) - 1, b = 0; b < 3; b++, j++) {
      const [u, v] = [(i + hacher(i, 1, j)) * T, (j + hacher(i, 2, j)) * T]
      const e = Math.hypot(x - u, z - v)
      if (e < d) [d, m, n, px, pz] = [e, i, j, u, v]
    }
  const [nx, nz] = [(hacher(m, 3, n) - 0.5) * 1.5, (hacher(m, 4, n) - 0.5) * 1.5]
  return { h: hacher(m, 5, n) - (nx * (x - px) + nz * (z - pz)) * 1.4 - d * 0.9, nx, nz, t: hacher(m, 6, n) }
}
const BOSSE = 0.17
/** un tas en dôme : de la terre et du plâtre, que les blocs crèvent */
function dome(m: Maillage, x: number, z: number, q: number, h: number, sol: (x: number, z: number) => number, cle: number, t: Teinte): void {
  const [A, K] = [14, 4]
  const p: V3[][] = Array.from({ length: K + 1 }, (_, k) =>
    Array.from({ length: A }, (_, i) => {
      const a = (i / A) * 2 * PI
      const e = (k / K) * q * (0.78 + 0.4 * grain(cos(a) * 1.4 + cle, 3, sin(a) * 1.4))
      const [u, v] = [x + cos(a) * e, z + sin(a) * e]
      const y = Math.max(sol(u, v), -0.2)
      return [u, y + (k === K ? -0.04 : h * (1 - (k / K) ** 2) * (0.6 + 0.6 * grain(u * 2.4, 1, v * 2.4) + 0.5 * bloc(u, v).h)), v]
    }),
  )
  nappe(m, p, t)
}
/** une facette à arêtes vives, d'une seule teinte ; un peu de ciel dans sa normale, pour que le tas ne scintille pas comme un cristal */
function eclater(m: Maillage, p: V3[], c: Teinte): void {
  const [ux, uy, uz, vx, vy, vz] = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2], p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]
  const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
  const d = Math.hypot(...n) || 1
  const y = n[1] / d + 0.45
  const e = Math.hypot(n[0] / d, y, n[2] / d) || 1
  const b = m.n
  for (const q of p) m.sommet(q, [n[0] / d / e, y / e, n[2] / d / e], c, q[0], q[2], MAT.ENDUIT)
  m.idx.push(b, b + 1, b + 2)
}
/** une surface réglée, refermée sur elle-même, toute en éclats */
function nappe(m: Maillage, p: V3[][], t: Teinte): void {
  const A = p[0].length
  m.usure = 0
  for (let k = 0; k < p.length - 1; k++)
    for (let i = 0; i < A; i++) {
      const j = (i + 1) % A
      const [a, b, c, d] = [p[k][i], p[k][j], p[k + 1][j], p[k + 1][i]]
      const g = 0.52 + 0.3 * grain(a[0] * 1.8, 4, a[2] * 1.8) + 0.34 * bloc(a[0], a[2]).t
      if (k) eclater(m, [a, b, c], nuancer(t, g))
      eclater(m, [a, c, d], nuancer(t, g + (hacher(i, k, 13) - 0.5) * 0.2))
    }
}
const GRAVOIS: Teinte = [160, 144, 118]
const CENDRE: Teinte = [104, 90, 74]

/** au pied de chaque coup, ce qu'il a fait tomber : le tas grossit d'un palier à l'autre, sans rien déplacer */
function* joncher(r: Releve<string>, n: number, m: Maillage, foyers: Abime['foyers']): Generator<void> {
  for (const [i, c] of r.coups.entries()) {
    const ro = (n - c.t) * c.g
    if (ro < 0.12) continue
    const [bx, bz] = [c.x + c.nx * 0.45, c.z + c.nz * 0.45]
    const noir = n >= 3 ? 0.35 : 0
    const h = 0.1 + BOSSE * ro
    const q = ro * 0.62
    const mont = ro > 0.8 && !gene(r, bx, bz, q) && solDe(r, bx, bz) > -1
    if (mont) dome(m, bx, bz, q, h, (x, z) => solDe(r, x, z), i, nuancer(r.leger ? CENDRE : GRAVOIS, 1 - noir * 0.6))
    const nb = Math.min(46, Math.round(5 + ro * ro * 9))
    for (let j = 0; j < nb; j++) {
      const k = i * 100 + j
      const a = de(k, 1) * 2 * PI
      const e = (0.12 + Math.sqrt(de(k, 2)) * 0.95) * Math.min(ro, 0.55 + j * 0.05)
      const [x, z] = [bx + cos(a) * e, bz + sin(a) * e]
      const y = solDe(r, x, z)
      const s = 0.06 + de(k, 3) ** 2 * 0.2
      if (y < -1 || gene(r, x, z, s)) continue
      morceau(m, x, y + (mont && e < q ? h * (1 - (e / q) ** 2) * 0.8 : 0), z, s, c, k, noir * de(k, 4))
    }
    if (ro > 1.1)
      for (let j = 0; j < (n >= 3 ? 3 : 1); j++) {
        const a = de(i, j + 20) * 2 * PI
        const [x, z] = [bx + cos(a) * 0.3, bz + sin(a) * 0.3]
        const y = solDe(r, x, z)
        if (y > -1 && !gene(r, x, z, 1)) chevron(m, x, y, z, a, 0.8 + de(i, j + 30) * 0.7, 0.35 + de(i, j + 40) * 0.8, n >= 3 ? nuancer(SUIE, 1.4) : nuancer(C.bois, 0.8))
      }
    // le feu prend au ravage, au bord des brèches les plus larges
    if (n >= 2 && ro > (n === 2 ? 0.7 : 0.6) && foyers.length < (n === 2 ? 2 : 6)) {
      const [x, z] = [c.x - c.nx * 0.3, c.z - c.nz * 0.3]
      const y = appui(r, n, x, c.toit ? c.y : c.y - 0.4, z)
      if (y > -1) foyers.push([x, y, z, n === 2 ? 0.75 : 1.1 + de(i, 9) * 0.7])
    }
    yield
  }
}

/** l'édifice entier est à terre : une nappe de gravats épouse son plan, d'où sortent blocs et poutres calcinées */
function* ensevelir(r: Releve<string>, m: Maillage, foyers: Abime['foyers']): Generator<void> {
  const l = r.lieu
  const plein = (i: number, j: number) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : r.couvert[j * N + i] ? 1 : 0)
  const H = new Float32Array(N * N)
  const jonche = new Uint8Array(N * N)
  const cases: number[] = []
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let q = 0
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) q += plein(i + a, j + b) / (1 + Math.abs(a) + Math.abs(b))
      const [x, z] = [l.x + (i - N / 2 + 0.5) * G, l.z + (j - N / 2 + 0.5) * G]
      const k = j * N + i
      if (r.sol[k] < -1) continue
      // le bord plonge sous la terre : c'est leur rencontre qui le dessine, et non les cases
      H[k] = lisse(1.2, 7.5, q) * (0.08 + 0.55 * grain(x * 0.8, 21, z * 0.8) ** 1.3 + 0.3 * grain(x * 1.9, 9, z * 1.9)) * borne(r.haut / 5, 0.6, 1.1) * (r.leger ? 0.45 : 1) - 0.45 * (1 - lisse(0, 2.4, q))
      if (q > 0) jonche[k] = 1
      if (r.couvert[k] || q > 1.6) cases.push(k)
    }
  yield
  const hauteurEn = (x: number, z: number): number => {
    const [u, v] = [(x - l.x) / G + N / 2 - 0.5, (z - l.z) / G + N / 2 - 0.5]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return -9
    const [a, b] = [u - i, v - j]
    const y = (k: number) => r.sol[k] + H[k]
    const k = j * N + i
    return (y(k) * (1 - a) + y(k + 1) * a) * (1 - b) + (y(k + N) * (1 - a) + y(k + N + 1) * a) * b
  }
  // la nappe, au quart d'unité, et rien là où elle est tout entière sous terre
  const F = N * 2
  const cotes = new Float32Array(F * F).fill(NaN)
  const t = r.leger ? CENDRE : GRAVOIS
  m.usure = 0
  const lieu = (i: number, j: number): [number, number] => [l.x + (i / 2 - N / 2 + 0.5) * G, l.z + (j / 2 - N / 2 + 0.5) * G]
  const point = (i: number, j: number): V3 => {
    const k = j * F + i
    const [x, z] = lieu(i, j)
    if (Number.isNaN(cotes[k])) {
      const c = Math.min(N - 2, j >> 1) * N + Math.min(N - 2, i >> 1)
      const e = G / 2
      const y = hauteurEn(x, z)
      const pente = Math.min(1.2, Math.hypot(hauteurEn(x - e, z) - hauteurEn(x + e, z), hauteurEn(x, z - e) - hauteurEn(x, z + e)) / G)
      const haut = (H[c] + H[c + 1] + H[c + N] + H[c + N + 1]) / 4
      // plus la coulée est raide, plus elle est chaotique ; à fleur de sol, elle reste à plat
      cotes[k] = y + (haut > 0 ? Math.min(0.4, haut * 0.6 + pente * 0.22) * (r.leger ? 0.5 : 1) * (bloc(x, z).h - 0.25) : 0)
    }
    // les coins se décalent : sans maille droite, l'œil ne lit que des éclats
    return [x + (hacher(i, 9, j) - 0.5) * 0.14, cotes[k], z + (hacher(i, 10, j) - 0.5) * 0.14]
  }
  for (let j = 1; j < N - 2; j++) {
    for (let i = 1; i < N - 2; i++) {
      const k = j * N + i
      if (!(jonche[k] || jonche[k + 1] || jonche[k + N] || jonche[k + N + 1]) || Math.min(r.sol[k], r.sol[k + 1], r.sol[k + N], r.sol[k + N + 1]) < -1) continue
      if (Math.max(H[k], H[k + 1], H[k + N], H[k + N + 1]) < -0.01) continue
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const [x, z] = [i * 2 + u, j * 2 + v]
        const [a, b, c, d] = [point(x, z + 1), point(x + 1, z + 1), point(x + 1, z), point(x, z)]
        const [px, pz] = lieu(x + 0.5, z + 0.5)
        const g = 0.42 + 0.36 * grain(px * 1.3, 4, pz * 1.3) + 0.36 * bloc(px, pz).t
        const [e, f] = [nuancer(t, g + (hacher(x, 11, z) - 0.5) * 0.12), nuancer(t, g + (hacher(x, 12, z) - 0.5) * 0.12)]
        // la diagonale tourne d'une maille à l'autre : aucune strie
        if (hacher(x, 8, z) < 0.5) eclater(m, [a, b, c], e), eclater(m, [a, c, d], f)
        else eclater(m, [a, b, d], e), eclater(m, [b, c, d], f)
      }
    }
    if (j % 4 === 0) yield
  }
  const R = alea(r.graine + 77)
  if (!cases.length) return
  const tuile = r.pans.length && r.coups.find((c) => c.toit)
  const nb = Math.min(560, Math.round(cases.length * 1.5))
  for (let i = 0; i < nb; i++) {
    const k = cases[Math.floor(R() * cases.length)]
    const [x, z] = [l.x + ((k % N) - N / 2 + 0.5) * G + (R() - 0.5) * 1.4, l.z + (Math.floor(k / N) - N / 2 + 0.5) * G + (R() - 0.5) * 1.4]
    const y = hauteurEn(x, z)
    const s = 0.07 + R() ** 2 * 0.36
    const c = r.coups[Math.floor(R() * r.coups.length)]
    if (y > -1 && !(R() < 0.7 && gene(r, x, z, s))) morceau(m, x, y - s * 0.15, z, s, i % 3 === 0 && tuile ? tuile : r.leger ? { toit: true, mat: MAT.CHAUME } : c, i + 1000, R() * 0.35)
    if (i % 25 === 0) yield
  }
  // le menu : ce qui remplit entre les blocs, trois facettes chacun
  for (let i = 0; i < Math.min(900, cases.length * 2.4); i++) {
    const k = cases[Math.floor(R() * cases.length)]
    const [x, z] = [l.x + ((k % N) - N / 2 + 0.5) * G + (R() - 0.5) * 1.2, l.z + (Math.floor(k / N) - N / 2 + 0.5) * G + (R() - 0.5) * 1.2]
    const y = hauteurEn(x, z)
    const [s, a] = [0.05 + R() * 0.1, R() * 6.28]
    if (y < -1 || H[k] < 0.03) continue
    const p = [0, 2.1, 4.2].map((d): V3 => [x + cos(a + d) * s * 1.3, y - 0.05, z - sin(a + d) * s * 1.3])
    const q: V3 = [x + (R() - 0.5) * s, y + s * (0.8 + R() * 0.9), z + (R() - 0.5) * s]
    const c = tuile && R() < 0.3 ? nuancer(C.toit, 0.6 + R() * 0.4) : nuancer(t, 0.55 + R() * 0.75)
    for (let e = 0; e < 3; e++) eclater(m, [p[e], p[(e + 1) % 3], q], c)
    if (i % 60 === 0) yield
  }
  const poutres = Math.min(24, Math.round(cases.length / 18))
  for (let i = 0; i < poutres; i++) {
    const k = cases[Math.floor(R() * cases.length)]
    const [x, z] = [l.x + ((k % N) - N / 2 + 0.5) * G, l.z + (Math.floor(k / N) - N / 2 + 0.5) * G]
    const y = hauteurEn(x, z)
    if (y > -1) chevron(m, x, y - 0.12, z, R() * 2 * PI, 1 + R() * 1.1, 0.2 + R() ** 2 * (r.leger ? 0.7 : 1.7), nuancer(SUIE, 1 + R() * 0.7))
    if (foyers.length < 5 && i % 4 === 0 && y > -1) foyers.push([x, y - 0.05, z, 0.45 + R() * 0.45])
  }
  yield
}

// ── les réparations ──────────────────────────────────────────────────────────

/** en paix, on étaie ce qui penche, on dresse l'échelle, on trie les pierres */
export function etayer(r: Releve<string>, n: Palier): Maillage {
  const m = new Maillage(r.graine + 5)
  let echelle = false
  for (const [i, c] of r.coups.entries()) {
    const ro = (Math.min(n, 3) - c.t) * c.g
    if (ro < 0.15 || c.toit) continue
    const [ux, uz] = [-c.nz, c.nx]
    const e = Math.min(1.4, 0.5 + ro * 0.6)
    const h = Math.min(c.y, 2.9)
    for (const k of [-1, 1]) {
      const [x, z] = [c.x + ux * e * k, c.z + uz * e * k]
      const [px, pz] = [x + c.nx * h * 0.5, z + c.nz * h * 0.5]
      const y = solDe(r, px, pz)
      if (y < -1 || gene(r, px, pz, 0.35)) continue
      m.poutre([px, y - 0.05, pz], [x + c.nx * 0.07, y + h, z + c.nz * 0.07], 0.065, MAT.BOIS, nuancer(C.boisClair, 0.8 + de(i, k + 2) * 0.25), 7)
      m.poutre([px + ux * 0.25, y + 0.05, pz + uz * 0.25], [px - ux * 0.25, y + 0.05, pz - uz * 0.25], 0.06, MAT.BOIS, C.boisSombre, 6)
      m.poutre([x + c.nx * 0.09, y + h - 0.5, z + c.nz * 0.09], [x + c.nx * 0.09, y + h + 0.3, z + c.nz * 0.09], 0.075, MAT.BOIS, C.bois, 6)
    }
    if (echelle) continue
    // l'échelle, entre les deux étais
    const H = Math.min(4.4, c.y + 0.8)
    const pied: V3 = [c.x + c.nx * (0.3 + H * 0.24), solDe(r, c.x + c.nx, c.z + c.nz), c.z + c.nz * (0.3 + H * 0.24)]
    if (pied[1] < -1 || gene(r, pied[0], pied[2], 0.4)) continue
    echelle = true
    const en = (v: number, k: number): V3 => [pied[0] + (c.x + c.nx * 0.12 - pied[0]) * v + ux * k * 0.21, pied[1] + H * v, pied[2] + (c.z + c.nz * 0.12 - pied[2]) * v + uz * k * 0.21]
    for (const k of [-1, 1]) m.poutre(en(0, k), en(1, k), 0.036, MAT.BOIS, C.bois, 6)
    for (let v = 0.3 / H; v < 0.97; v += 0.31 / H) m.poutre(en(v, -1), en(v, 1), 0.024, MAT.BOIS, C.boisClair, 5)
  }
  return m
}

/** va au bout d'un travail étalé : pour l'ouverture de la vue et pour les tests */
export function aussitot<T>(g: Generator<void, T>): T {
  for (;;) {
    const e = g.next()
    if (e.done) return e.value
  }
}
