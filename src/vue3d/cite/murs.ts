import { TOUR_ANGLES } from '../../game/data'
import { C, hex, MAT, Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { Atelier, fronton, PI, cos, sin, type Decor } from './commun'
import { R_MUR } from '../terrain'
import { pont } from './pont'

/** hauteur du chemin de ronde, là où la garnison monte la garde */
export const RONDE = [0, 2.1, 2.9, 4, 4.9]
/** demi-épaisseur du mur, et jusqu'où la ronde déborde vers la ville */
const EPAIS = [0, 0.3, 0.75, 1, 1.25]
const DEDANS = [0, 1.8, 1.2, 1.3, 1.5]
const DEMI_PORTE = 0.06
const PAN = 0.11
/** au-delà du pan tombé, le mur s'effiloche encore sur cette largeur */
const LEVRE = 0.05

/** les volées qui mènent au chemin de ronde, en angles autour de la ville */
export const ESCALIERS = [0.75, 2.3, 3.3, 4.95]
const bastionsDe = (n: number) => (n === 1 ? [0.9, 2.2, -2.2, -0.9] : n === 2 ? [1.1, 2.4, -2.4, -1.1] : [1, 2.1, 2.7, -2.7, -2.1, -1])
const ecart = (x: number, y: number) => Math.abs(Math.atan2(sin(x - y), cos(x - y)))
const presDe = (breches: number[], t: number) => Math.min(9, ...breches.map((b) => ecart(t, b) - PAN))

/** ce qui coupe la ronde : [angle, demi-largeur, infranchissable]. Tours et porte se traversent, pas les brèches. */
export function coupures(_n: number, _tours: number, breches: number[]): [number, number, boolean][] {
  return breches.map((a) => [a, PAN + LEVRE + 0.012, true])
}

/**
 * Une tour, dans le repère du rempart : `u` court le long du mur, `v` s'éloigne
 * de la ville depuis l'axe R_MUR. La ronde la traverse entre `v0` et `v1`.
 */
export interface Guet {
  a: number
  /** centre et côté */
  vc: number
  w: number
  v0: number
  v1: number
  /** plancher de la plate-forme, et dessous du toit s'il y en a un */
  y: number
  toit: number | null
  /** demi-côté où l'on marche, là-haut */
  demi: number
  /** l'échelle et sa trappe */
  eu: number
  sorte: 'porte' | 'tour' | 'bastion'
}
/** un escalier longe le mur du pied `a0` au palier `a1`-`a2` ; au niveau 1, ce n'est qu'une échelle */
export interface Volee {
  a: number
  a0: number
  a1: number
  a2: number
  r0: number
  r1: number
  echelle: boolean
}
/** ce qui rétrécit la ronde : autour de `a`, sur `d` de part et d'autre, on passe entre `v0` et `v1` */
export interface Saillie {
  a: number
  d: number
  v0?: number
  v1?: number
}
interface Garniture {
  a: number
  quoi: 'brasero' | 'ratelier' | 'javelots' | 'pierres'
}
export interface Enceinte {
  h: number
  /** demi-épaisseur du mur */
  e: number
  r0: number
  r1: number
  coupes: [number, number, boolean][]
  guets: Guet[]
  volees: Volee[]
  saillies: Saillie[]
  garnitures: Garniture[]
}

export const hauteurVolee = (v: Volee, a: number, h: number): number => {
  const nm = Math.round(h / 0.3)
  const k = Math.atan2(sin(a - v.a0), cos(a - v.a0)) / (v.a1 - v.a0)
  return k <= 0 ? 0 : Math.min(h, (h * Math.ceil(k * nm)) / nm)
}

/** le plan de l'enceinte : le dessin et la marche lisent le même */
export function tracer(n: number, tours: number, breches: number[]): Enceinte {
  const R = R_MUR
  const h = RONDE[n]
  const e = EPAIS[n]
  const v0 = [0, -1.8, -0.85, -0.95, -1][n]
  const v1 = [0, -0.35, 0.5, 0.65, 0.9][n]
  const guets: Guet[] = []
  const guet = (sorte: Guet['sorte'], a: number, w: number, y: number, toit: number | null) => {
    if (presDe(breches, a) < 0.05) return
    guets.push({ a, vc: n === 1 ? -0.75 : sorte === 'porte' ? -0.05 : 0.35, w, v0, v1, y, toit: toit === null ? null : y + toit, demi: w / 2 + 0.15 - 0.26 - 0.26, eu: w / 2 - (n === 1 ? 0.5 : 0.82), sorte })
  }
  if (n >= 2) for (const s of [-1, 1]) guet('porte', s * (n >= 4 ? 0.1076 : 0.104), n >= 4 ? 3.4 : 3.1, [0, 0, 5.3, 7, 8.6][n], n === 3 ? null : 2.55)
  if (n >= 1) for (const t of TOUR_ANGLES.slice(0, tours)) guet('tour', t, n >= 3 ? 3.6 : 3.1, [0, 4.5, 5.9, 7.6, 9][n], n === 3 ? null : 2.55)
  if (n >= 1) for (const t of bastionsDe(n)) guet('bastion', t, n >= 3 ? 3.3 : n === 2 ? 3 : 2.8, [0, 4.4, 5.2, 6.4, 7.4][n], n >= 3 ? null : 2.45)
  const volees: Volee[] = []
  for (const a of n >= 1 ? ESCALIERS : []) {
    if (presDe(breches, a) < 0.1) continue
    const a2 = a + 1.6 / R
    const a1 = a2 - 1.3 / R
    volees.push(n === 1 ? { a, a0: a, a1: a, a2: a, r0: R - 2.5, r1: R - 1.8, echelle: true } : { a, a0: a1 - (h * 0.95) / R, a1, a2, r0: R - e - 1.25, r1: R - e, echelle: false })
  }
  const saillies: Saillie[] = []
  for (const g of guets) {
    saillies.push({ a: g.a, d: g.w / 2 + 0.1, v0: g.v0 + 0.28, v1: g.v1 - 0.3 })
    saillies.push({ a: g.a - g.eu / R, d: 0.35, v1: g.v1 - 0.78 })
  }
  // la ronde perd son débord au droit des marches
  if (n >= 2) for (const v of volees) saillies.push({ a: (v.a0 + v.a1) / 2, d: ((v.a1 - v.a0) / 2) * R - 0.3, v0: -e + 0.22 })
  const garnitures: Garniture[] = []
  const sortes: Garniture['quoi'][] = ['brasero', 'pierres', 'ratelier', 'javelots']
  for (let i = 0; n >= 1 && i < 38; i++) {
    const a = 0.24 + i * 0.157
    if (guets.some((g) => ecart(g.a, a) * R < g.w / 2 + 0.8) || presDe(breches, a) < LEVRE + 0.03 || ecart(a, 0) < 0.2) continue
    const quoi = sortes[garnitures.length % 4]
    garnitures.push({ a, quoi })
    saillies.push({ a, d: quoi === 'ratelier' ? 0.6 : 0.35, v1: v1 - 0.72 })
  }
  return { h, e, r0: R - DEDANS[n] + 0.24, r1: R + v1 - 0.28, coupes: coupures(n, tours, breches), guets, volees, saillies, garnitures }
}

/** `barree` : pendant un assaut, on ferme les vantaux */
export function batirRemparts(n: number, tours: number, breches: number[], barree = false): Decor {
  const m = new Maillage(90 + n)
  const a = new Atelier(m)
  if (n <= 0) return a
  const R = R_MUR
  const plan = tracer(n, tours, breches)
  const { h, e } = plan
  const mat = n === 1 ? MAT.BOIS : n === 2 ? MAT.MOELLON : MAT.PIERRE
  const t = n === 1 ? C.bois : n === 2 ? C.pierre : n === 3 ? C.pierreClaire : hex('#cfc3a6')
  const clair = n >= 4 ? hex('#d8caa6') : n === 3 ? hex('#cdc19f') : C.pierreClaire
  const tombe = (x: number) => presDe(breches, x) < 0
  const P = (x: number, r: number, y: number): V3 => [cos(x) * r, y, sin(x) * r]
  /** dans le repère du mur : x le long, z vers la plaine, origine sur l'axe */
  const auMur = (x: number, y: number, f: () => void) => a.dans(cos(x) * R, y, sin(x) * R, PI / 2 - x, f)
  const nuance = (c: Teinte, k = 0.12): Teinte => {
    const q = 1 + (m.rnd() - 0.5) * 2 * k
    return [Math.min(255, c[0] * q), Math.min(255, c[1] * q), Math.min(255, c[2] * q)].map(Math.round) as unknown as Teinte
  }
  /** facette dont la matière suit x et y, quelle que soit la coupe du bord */
  const facette = (p: [V3, V3, V3, V3], teinte: Teinte, mt: number = mat) => {
    const nn = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])))
    const lat = Math.abs(nn[0]) > 0.7
    const i = m.n
    for (const q of p) m.sommet(q, nn, teinte, lat ? q[2] : q[0], q[1], mt)
    m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** tronçon d'anneau : parement extérieur, intérieur, dessus et abouts */
  const anneau = (t0: number, t1: number, r0: number, r1: number, y0: number, y1: number, mt: number, c: Teinte, bouts = false, dessous = false) => {
    const u = t0 * R
    m.quad(P(t1, r1, y0), P(t0, r1, y0), P(t0, r1, y1), P(t1, r1, y1), mt, c, -t1 * R, y0)
    m.quad(P(t0, r0, y0), P(t1, r0, y0), P(t1, r0, y1), P(t0, r0, y1), mt, c, u, y0)
    m.quad(P(t1, r0, y1), P(t0, r0, y1), P(t0, r1, y1), P(t1, r1, y1), mt, c, u, 0)
    if (dessous) m.quad(P(t0, r0, y0), P(t0, r1, y0), P(t1, r1, y0), P(t1, r0, y0), mt, c, u, 0)
    if (bouts) {
      m.quad(P(t0, r1, y0), P(t0, r0, y0), P(t0, r0, y1), P(t0, r1, y1), mt, c)
      m.quad(P(t1, r0, y0), P(t1, r1, y0), P(t1, r1, y1), P(t1, r0, y1), mt, c)
    }
  }
  /** un mur percé d'une arche centrée en x = 0, de rayon r, naissance en ys */
  const arche = (r: number, xg: number, xd: number, yb: number, ys: number, yt: number, z0: number, z1: number, claveaux = true) => {
    const K = 11
    const X = (i: number) => -cos((i / K) * PI) * r
    const Y = (i: number) => ys + sin((i / K) * PI) * r
    for (const [z, s] of [[z1, 1], [z0, -1]] as const) {
      const f = (x0: number, x1: number, y0: number, y1: number) => {
        const q: [V3, V3, V3, V3] = [[x0, y0, z], [x1, y1, z], [x1, yt, z], [x0, yt, z]]
        facette(s > 0 ? q : [q[1], q[0], q[3], q[2]], t)
      }
      if (xg < -r - 0.01) f(xg, -r, yb, yb)
      if (xd > r + 0.01) f(r, xd, yb, yb)
      for (let i = 0; i < K; i++) f(X(i), X(i + 1), Y(i), Y(i + 1))
      if (!claveaux) continue
      for (let i = 0; i < K; i++) {
        const c = i === (K - 1) / 2 ? clair : nuance(i % 2 ? (n >= 4 ? hex('#b5a786') : C.pierre) : clair, 0.05)
        const g = i === (K - 1) / 2 ? 0.46 : 0.34
        const [b0, b1] = [(i / K) * PI, ((i + 1) / K) * PI]
        const q = (b: number, d: number): V3 => [-cos(b) * d, ys + sin(b) * d, z + s * 0.02]
        const v: [V3, V3, V3, V3] = [q(b0, r), q(b1, r), q(b1, r + g), q(b0, r + g)]
        // teinte unie : les joints sont ceux des claveaux eux-mêmes
        facette(s > 0 ? v : [v[1], v[0], v[3], v[2]], c, MAT.ENDUIT)
      }
    }
    for (let i = 0; i < K; i++) m.quad([X(i + 1), Y(i + 1), z0], [X(i), Y(i), z0], [X(i), Y(i), z1], [X(i + 1), Y(i + 1), z1], mat, t)
    for (const s of [-1, 1]) m.quad([s * r, yb, z0], [s * r, yb, z1], [s * r, ys, z1], [s * r, ys, z0], mat, t)
  }
  /** corbeau : les seules faces qu'on voie, le reste est dans le mur ; `s` dit de quel côté il avance */
  const corbeau = (x: number, y: number, z: number, w: number, haut: number, d: number, s: 1 | -1) => {
    const [g, k] = [x - (s * w) / 2, x + (s * w) / 2]
    const z1 = z + s * d
    m.quad([g, y, z1], [k, y, z1], [k, y + haut, z1], [g, y + haut, z1], MAT.ENDUIT, clair)
    m.quad([k, y, z1], [k, y, z], [k, y + haut, z], [k, y + haut, z1], MAT.ENDUIT, clair)
    m.quad([g, y, z], [g, y, z1], [g, y + haut, z1], [g, y + haut, z], MAT.ENDUIT, clair)
    m.quad([g, y, z], [k, y, z], [k, y, z1], [g, y, z1], MAT.ENDUIT, clair)
  }
  /** étoffe pendue : elle bat du bas, le haut est tenu */
  const tenture = (x: number, y: number, z: number, w: number, haut: number, c: Teinte) => {
    m.poutre([x - w / 2 - 0.12, y, z], [x + w / 2 + 0.12, y, z], 0.04, MAT.BOIS, C.boisSombre, 5)
    const L = 5
    for (let i = 0; i < L; i++) {
      const y0 = y - (haut * i) / L
      const y1 = y - (haut * (i + 1)) / L
      const k = (j: number) => Math.round((j / L) * 90)
      m.panneau([[x - w / 2, y1, z], [x + w / 2, y1, z], [x + w / 2, y0, z], [x - w / 2, y0, z]], [[0, i], [1, i], [1, i + 1], [0, i + 1]], [0, 0, 1], MAT.TISSU, i === 1 || i === L - 1 ? C.or : c, [k(i + 1), k(i + 1), k(i), k(i)])
    }
  }
  const pierres = (x: number, y: number, z: number, k = 1) => {
    for (const [u, v, w] of [[-0.17, 0, -0.09], [0.17, 0, -0.09], [0, 0, 0.12], [0.02, 0.2, -0.02]]) m.sphere(x + u * k, y + (v + 0.12) * k, z + w * k, 0.14 * k, MAT.ROCHE, C.pierreClaire, 6)
  }
  const javelots = (x: number, y: number, z: number) => {
    m.tour(x, y, z, [[0.13, 0], [0.18, 0.25], [0.16, 0.5], [0.12, 0.5]], 9, MAT.CHAUME, C.chaume)
    for (let i = 0; i < 5; i++) {
      const [c, s] = [cos(i * 1.257) * 0.1, sin(i * 1.257) * 0.1]
      m.poutre([x + c * 0.6, y + 0.1, z + s * 0.6], [x + c * 1.7, y + 1.15, z + s * 1.7], 0.016, MAT.BOIS, C.boisClair, 3)
      m.poutre([x + c * 1.7, y + 1.15, z + s * 1.7], [x + c * 1.95, y + 1.36, z + s * 1.95], 0.034, MAT.BRONZE, C.bronze, 4, 0.004)
    }
  }
  const echelle = (x: number, z: number, y0: number, y1: number, incline = 0) => {
    const barreaux = Math.round((y1 - y0) / 0.3)
    for (const s of [-0.23, 0.23]) m.poutre([x + s, y0, z - incline], [x + s, y1, z], 0.042, MAT.BOIS, C.bois, 6)
    for (let i = 1; i < barreaux; i++) {
      const k = i / barreaux
      m.poutre([x - 0.23, y0 + (y1 - y0) * k, z - incline * (1 - k)], [x + 0.23, y0 + (y1 - y0) * k, z - incline * (1 - k)], 0.026, MAT.BOIS, C.boisClair, 4)
    }
  }
  /** rondin dressé, taillé en pointe ; le fil du bois monte, contrairement à celui de `tour` */
  const pieu = (x: number, y: number, z: number, r: number, haut: number, pointe: number, bout: number, c: Teinte) => {
    const S = 6
    for (const [r0, y0, r1, y1] of [[r, 0, r * 0.95, haut], [r * 0.95, haut, bout, haut + pointe]]) {
      const base = m.n
      const ny = (r0 - r1) / Math.hypot(r0 - r1, y1 - y0)
      for (let i = 0; i <= S; i++) {
        const b = (i / S) * 2 * PI
        const nn = norm([sin(b), ny / Math.sqrt(1 - ny * ny + 1e-6), cos(b)])
        m.sommet([x + sin(b) * r0, y + y0, z + cos(b) * r0], nn, c, y0, b * r, MAT.BOIS)
        m.sommet([x + sin(b) * r1, y + y1, z + cos(b) * r1], nn, c, y1, b * r, MAT.BOIS)
      }
      for (let i = 0; i < S; i++) m.idx.push(base + i * 2, base + i * 2 + 2, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 1)
    }
  }
  /** bloc équarri tombé n'importe comment */
  const bloc = (x: number, y: number, z: number, s: number, c: Teinte) => {
    const [ra, rb, rc] = [m.rnd() * 6.28, (m.rnd() - 0.5) * 1.1, (m.rnd() - 0.5) * 0.9]
    const [dx, dy, dz] = [s * (0.6 + m.rnd() * 0.4), s * 0.42, s * 0.45]
    const q = (i: number, j: number, k: number): V3 => {
      let [px, py, pz] = [i * dx, j * dy, k * dz]
      ;[py, pz] = [py * cos(rb) - pz * sin(rb), py * sin(rb) + pz * cos(rb)]
      ;[px, py] = [px * cos(rc) - py * sin(rc), px * sin(rc) + py * cos(rc)]
      return [x + px * cos(ra) + pz * sin(ra), y + py, z - px * sin(ra) + pz * cos(ra)]
    }
    const mt = n === 2 ? MAT.ROCHE : MAT.ENDUIT
    m.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), mt, c)
    m.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), mt, c)
    m.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), mt, c)
    m.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), mt, c)
    m.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), mt, c)
    m.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), mt, c)
  }

  // le pont survit à la porte : il se bâtit avant tout ce qu'une brèche peut emporter
  pont(a, n)
  if (n >= 3) for (const s of [-1, 1]) a.brasero(R + 2.3, s * 2.44, 0, 1.25)

  // ── le mur et son chemin de ronde
  const N = 180
  const pas = (2 * PI) / N
  const dansTour = (x: number) => plan.guets.some((g) => ecart(g.a, x) * R < g.w / 2)
  const surVolee = (x: number) => n >= 2 && plan.volees.some((v) => ecart(x, (v.a0 + v.a2) / 2) < (v.a2 - v.a0) / 2)
  if (n === 1) {
    const nb = 480
    for (let i = 0; i < nb; i++) {
      const x = (i / nb) * 2 * PI
      if (ecart(x, 0) < 1.62 / R || tombe(x)) continue
      // au bord d'une brèche, les pieux sont rompus
      const g = presDe(breches, x)
      const casse = g < LEVRE && m.rnd() < 0.7
      const haut = casse ? 0.7 + (g / LEVRE) * 1.2 + m.rnd() * 0.6 : h + 0.34 + m.rnd() * 0.26
      const d = (m.rnd() - 0.5) * 0.1
      pieu(cos(x) * (R + d), -0.2, sin(x) * (R + d), 0.21, haut + 0.2, casse ? 0.11 : 0.36, casse ? 0.1 : 0.015, nuance(m.rnd() < 0.5 ? C.bois : C.boisClair, 0.1))
    }
    for (let i = 0; i < N; i++) {
      const x = i * pas
      const xm = x + pas / 2
      if (presDe(breches, xm) < LEVRE) continue
      const porte = ecart(xm, 0) < 1.6 / R
      if (!porte) for (const y of [0.9, h + 0.22]) m.poutre(P(x, R - 0.24, y), P(x + pas, R - 0.24, y), 0.07, MAT.BOIS, C.boisSombre, 4)
      // le platelage : des planches en travers, d'inégale longueur
      for (let j = 0; j < 3; j++) {
        const x0 = x + (pas * j) / 3
        anneau(x0 + 0.0004, x0 + pas / 3 - 0.0004, R - DEDANS[1] - m.rnd() * 0.08, R - 0.3, h - 0.09, h - m.rnd() * 0.012, MAT.BOIS, nuance(C.boisClair, 0.13), false, true)
      }
      m.poutre(P(x, R - 1.6, h - 0.17), P(x + pas, R - 1.6, h - 0.17), 0.075, MAT.BOIS, C.bois, 4)
      if (i % 3 === 0 && ecart(x, 0) > 2 / R) {
        m.poutre(P(x, R - 1.6, -0.1), P(x, R - 1.6, h - 0.15), 0.09, MAT.BOIS, C.bois, 6)
        m.poutre(P(x, R - 1.55, h - 0.75), P(x, R - 0.9, h - 0.2), 0.05, MAT.BOIS, C.boisSombre, 5)
      }
    }
    for (const v of plan.volees) auMur(v.a, 0, () => echelle(0, -1.84, 0, h + 0.75, 0.5))
  } else {
    for (let i = 0; i < N; i++) {
      const t0 = i * pas
      const tm = t0 + pas / 2
      if (ecart(tm, 0) < DEMI_PORTE || tombe(tm)) continue
      const g = presDe(breches, tm)
      if (g < LEVRE) {
        // les lèvres de la brèche : trois épaisseurs de mur, rompues à des hauteurs différentes
        const nb = 4
        for (let j = 0; j < nb; j++) {
          const x0 = t0 + (pas * j) / nb
          const gj = Math.max(0, presDe(breches, x0 + pas / nb / 2))
          for (let k = 0; k < 3; k++) {
            const r0 = R - e + (2 * e * k) / 3
            const y = Math.min(h, h * (0.2 + (gj / LEVRE) * 0.75) + (m.rnd() - 0.5) * 0.9)
            anneau(x0, x0 + pas / nb, r0, r0 + (2 * e) / 3, -0.4, Math.max(0.35, y), k === 1 ? MAT.MOELLON : mat, k === 1 ? C.pierreSombre : nuance(t, 0.08), true)
          }
        }
        continue
      }
      const bord = g < LEVRE + pas
      const tour = dansTour(tm)
      anneau(t0, t0 + pas, R - e, R + e, -0.4, h - 0.01, mat, t, bord)
      // un pied taluté, où s'écrasent les béliers
      const yt = n >= 4 ? 1.2 : 0.7
      m.quad(P(t0 + pas, R + e + 0.42, -0.9), P(t0, R + e + 0.42, -0.9), P(t0, R + e, yt), P(t0 + pas, R + e, yt), mat, n >= 4 ? C.pierre : t, -(t0 + pas) * R, -0.9)
      // le dallage : deux rangs de dalles posés à la main
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < 2; j++) {
          const [x0, r0] = [t0 + (pas * j) / 2, R - e + k * e]
          m.quad(P(x0 + pas / 2, r0, h), P(x0, r0, h), P(x0, r0 + e, h), P(x0 + pas / 2, r0 + e, h), n === 2 ? MAT.MOELLON : MAT.PIERRE, nuance(clair, 0.025), x0 * R, k * 0.52)
        }
      if (!surVolee(tm) && !tour) {
        // vers la ville, la ronde déborde sur des consoles
        const r0 = R - DEDANS[n]
        if (n === 2) {
          anneau(t0, t0 + pas, r0, R - e, h - 0.1, h, MAT.BOIS, nuance(C.boisClair), false, true)
          if (i % 2 === 0) {
            m.poutre(P(t0, R - e, h - 0.17), P(t0, r0 + 0.05, h - 0.17), 0.07, MAT.BOIS, C.bois, 5)
            m.poutre(P(t0, R - e, h - 0.65), P(t0, r0 + 0.1, h - 0.2), 0.05, MAT.BOIS, C.boisSombre, 5)
          }
        } else {
          anneau(t0, t0 + pas, r0, R - e, h - 0.18, h, mat, clair, false, true)
          anneau(t0, t0 + pas, r0, r0 + 0.14, h, h + 0.13, mat, t)
          auMur(t0, 0, () => {
            corbeau(0, h - 0.42, -e, 0.22, 0.24, 0.2, -1)
            if (i % 4 === 0) m.boite(0, 0, -e - 0.06, 0.5, h - 0.42, 0.14, mat, clair)
          })
        }
      }
      // parapet et merlons : le chef passe la tête par-dessus
      if (tour) continue
      if (n === 2) {
        anneau(t0, t0 + pas, R + e - 0.2, R + e, h, h + 0.4, mat, t)
        anneau(t0 + pas * 0.06, t0 + pas * 0.64, R + e - 0.17, R + e - 0.05, h + 0.4, h + 0.86, MAT.BOIS, nuance(C.boisClair), true)
        m.poutre(P(t0 + pas * 0.35, R + e - 0.2, h + 0.1), P(t0 + pas * 0.35, R + e - 0.2, h + 0.93), 0.045, MAT.BOIS, C.boisSombre, 4)
        m.poutre(P(t0, R + e + 0.02, 1.5), P(t0 + pas, R + e + 0.02, 1.5), 0.08, MAT.BOIS, C.bois, 4)
      } else {
        const s = n >= 4 ? 0.2 : 0 // au niveau 4, le parapet s'avance sur des corbeaux
        if (n >= 4) {
          anneau(t0, t0 + pas, R + e, R + e + s, h - 0.22, h, mat, clair, false, true)
          auMur(tm, 0, () => corbeau(0, h - 0.5, e, 0.26, 0.28, 0.17, 1))
        } else anneau(t0, t0 + pas, R + e, R + e + 0.09, h - 0.2, h - 0.04, mat, clair, false, true)
        anneau(t0, t0 + pas, R + e - 0.32, R + e + s, h, h + 0.4, mat, t)
        anneau(t0 + pas * 0.12, t0 + pas * 0.66, R + e - 0.32, R + e + s, h + 0.4, h + 0.82, mat, t, true)
        anneau(t0 + pas * 0.09, t0 + pas * 0.69, R + e - 0.36, R + e + s + 0.04, h + 0.82, h + 0.9, MAT.ENDUIT, clair, true, true)
        if (i % 5 === 2) auMur(tm, 0, () => {
          m.boite(0, h * 0.42, e, 0.4, 1.1, 0.05, MAT.ENDUIT, clair)
          m.boite(0, h * 0.42 + 0.14, e + 0.02, 0.12, 0.82, 0.04, MAT.UNI, C.noir)
        })
      }
    }
    // les volées, avec leur limon et leur palier
    for (const v of plan.volees) {
      const nm = Math.round(h / 0.3)
      for (let i = 0; i < nm; i++) {
        const [x0, x1] = [v.a0 + ((v.a1 - v.a0) * i) / nm, v.a0 + ((v.a1 - v.a0) * (i + 1)) / nm]
        const y = (h * (i + 1)) / nm
        anneau(x0, x1, v.r0 + 0.05, v.r1, -0.2, y - 0.07, mat, t, true)
        anneau(x0 - 0.0014, x1, v.r0, v.r1, y - 0.07, y, n === 2 ? MAT.MOELLON : MAT.ENDUIT, nuance(clair, 0.06), true, true)
      }
      anneau(v.a1, v.a2, v.r0 + 0.05, v.r1, -0.2, h - 0.09, mat, t, true)
      anneau(v.a1, v.a2 + 0.002, v.r0, v.r1, h - 0.09, h, n === 2 ? MAT.MOELLON : MAT.ENDUIT, clair, true, true)
    }
  }

  // ── les brèches : les blocs s'amassent contre les lèvres et laissent un passage au milieu
  for (const b of breches) {
    for (let i = 0; i < 120; i++) {
      const u = (m.rnd() + m.rnd() - 1) * 1.05
      const loin = (m.rnd() + m.rnd() - 1) * 3.6
      const tas = Math.max(0, Math.abs(u) - 0.25) * 2.1 * Math.max(0, 1 - Math.abs(loin) / 3)
      const s = 0.13 + m.rnd() ** 2 * 0.42
      const [x, , z] = P(b + u * PAN * 1.25, R + loin, 0)
      if (n === 1) {
        if (i % 3 === 0) a.dans(x, 0.1, z, m.rnd() * 6, () => m.poutre([-0.9, tas * 0.2, 0], [0.9, 0.05 + m.rnd() * (0.2 + tas * 0.5), 0], 0.15, MAT.BOIS, nuance(C.bois), 6))
      } else bloc(x, m.rnd() * tas + s * 0.15, z, s, nuance(n === 2 ? C.pierre : t, 0.13))
    }
    if (n >= 2) for (const s of [-1, 1]) auMur(b + s * PAN * 0.68, 0, () => m.poutre([0, 0.12, -1.7], [s * 0.5, 0.62, 0.8], 0.1, MAT.BOIS, C.boisSombre, 6))
  }
  // d'une tour emportée avec le pan, il reste un chicot
  for (const x of [...TOUR_ANGLES.slice(0, tours), ...bastionsDe(n)]) {
    const g = presDe(breches, x)
    if (g >= 0.05 || n < 2) continue
    const b = breches.find((q) => ecart(q, x) - PAN < 0.05)!
    const s = Math.sign(sin(b - x)) || 1
    auMur(x, 0, () => {
      for (let i = 0; i < 5; i++) for (const z of [-1, 1.5]) m.boite(s * (0.7 + i * 0.36), -0.4, z, 0.36, 0.7 + i * 0.42 + m.rnd() * 0.5, 0.5, mat, nuance(t, 0.08))
      for (let i = 0; i < 5; i++) m.boite(s * 2.3, -0.4, -0.7 + i * 0.5, 0.45, 1.6 + m.rnd() * 1.1, 0.5, mat, nuance(t, 0.08))
    })
  }

  // ── ce que la garnison garde sous la main, contre le parapet
  for (const g of plan.garnitures)
    auMur(g.a, h, () => {
      const z = plan.guets[0] ? plan.guets[0].v1 - 0.02 : -0.4
      if (g.quoi === 'brasero') a.brasero(0, z - 0.25, 0, 0.75)
      else if (g.quoi === 'pierres') pierres(0, 0, z - 0.24)
      else if (g.quoi === 'javelots') javelots(0, 0, z - 0.22)
      else {
        for (const s of [-0.5, 0.5]) m.poutre([s, 0, z - 0.1], [s, 0.82, z - 0.1], 0.035, MAT.BOIS, C.boisSombre, 5)
        m.poutre([-0.58, 0.74, z - 0.14], [0.58, 0.74, z - 0.14], 0.03, MAT.BOIS, C.bois, 5)
        for (let i = 0; i < 4; i++) {
          const x = -0.36 + i * 0.24
          m.poutre([x, 0, z - 0.36], [x, 1.35, z - 0.03], 0.018, MAT.BOIS, C.boisClair, 5)
          m.poutre([x, 1.35, z - 0.03], [x, 1.56, z + 0.02], 0.04, MAT.BRONZE, C.bronze, 4, 0.005)
        }
        m.poutre([0.62, 0.3, z - 0.2], [0.64, 0.34, z - 0.14], 0.26, MAT.BRONZE, C.bronze, 14, 0.2)
      }
    })

  // ── les tours
  /** les chaînes d'angle, longues et courtes tour à tour ; vers la ville, elles s'arrêtent aux baies */
  const chaine = (w: number, y0: number, y1: number, ajoure: boolean) => {
    const q = w / 2 + 0.022
    for (let i = 0; i < 4; i++)
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        for (const s of [-1, 1]) {
          // i = 0 : le front ; 2 : la ville ; à côté, seul l'angle du front est plein
          const pile = !ajoure || i === 0 ? 0.62 : i === 2 ? 0.52 : (i === 1) === s < 0 ? 0.62 : 0.33
          for (let y = y0, k = i % 2; y + 0.5 < y1; y += 0.52, k++) {
            const l = k % 2 ? pile : Math.min(pile, 0.36)
            const [x0, x1] = s > 0 ? [q - l, q] : [-q, -q + l]
            m.quad([x0, y, q], [x1, y, q], [x1, y + 0.49, q], [x0, y + 0.49, q], MAT.ENDUIT, nuance(clair, 0.04))
          }
        }
      })
  }
  const plateforme = (g: Guet) => {
    const { m } = a
    const H = g.w / 2 + 0.15
    const bois = n <= 2
    const mp = bois ? MAT.BOIS : mat
    const tp = bois ? C.boisClair : clair
    // le plancher, moins la trappe où passe l'échelle
    const [x0, x1] = [g.eu - 0.36, g.eu + 0.36]
    const [z0, z1] = [g.v1 - 0.74 - g.vc, g.v1 - 0.02 - g.vc]
    const ep = 0.22
    m.boite((x0 - H) / 2, g.y - ep, 0, x0 + H, ep, 2 * H, mp, tp, true)
    m.boite((x1 + H) / 2, g.y - ep, 0, H - x1, ep, 2 * H, mp, tp, true)
    m.boite(g.eu, g.y - ep, (z0 - H) / 2, 0.72, ep, z0 + H, mp, tp, true)
    m.boite(g.eu, g.y - ep, (z1 + H) / 2, 0.72, ep, H - z1, mp, tp, true)
    // le battant relevé contre le parapet
    a.dans(x1 + 0.04, g.y, (z0 + z1) / 2, 0, () => m.boite(0.03, 0, 0, 0.06, 0.62, 0.68, MAT.BOIS, C.bois))
    echelle(g.eu, z1 - 0.1, h, g.y + 0.62)
    // le parapet et ses merlons bas
    for (let i = 0; i < 4; i++)
      a.dans(0, g.y, 0, (i * PI) / 2, () => {
        if (bois) {
          m.boite(0, 0.08, H - 0.1, 2 * H - 0.1, 0.6, 0.07, MAT.BOIS, nuance(C.boisClair))
          m.poutre([-H, 0.72, H - 0.1], [H, 0.72, H - 0.1], 0.055, MAT.BOIS, C.bois, 5)
        } else {
          m.boite(0, 0, H - 0.13, 2 * H - 0.52, 0.4, 0.26, mat, t)
          m.boite(H - 0.13, 0, H - 0.13, 0.26, 0.86, 0.26, mat, t)
          for (const [x, w] of [[0, 0.62], [-(H - 0.44), 0.38], [H - 0.44, 0.38]]) {
            m.boite(x, 0.4, H - 0.13, w, 0.4, 0.26, mat, t)
            m.boite(x, 0.8, H - 0.13, w + 0.06, 0.07, 0.32, MAT.ENDUIT, clair, true)
          }
          // des corbeaux portent le débord
          for (let k = -2; k <= 2; k++) corbeau((k * g.w) / 4.6, -ep - 0.3, g.w / 2, 0.22, 0.3, 0.14, 1)
        }
      })
    // sous le ciel, ou sous un toit porté par quatre piliers
    if (g.toit !== null) {
      const q = g.toit
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const [x, z] = [sx * (H - 0.13), sz * (H - 0.13)]
        if (bois) m.poutre([x, g.y - 0.5, z], [x, q, z], 0.085, MAT.BOIS, C.bois, 6)
        else {
          m.boite(x, g.y + 0.86, z, 0.36, 0.1, 0.36, MAT.ENDUIT, clair, true)
          m.boite(x, g.y + 0.96, z, 0.26, q - g.y - 1.12, 0.26, MAT.ENDUIT, clair)
          m.boite(x, q - 0.16, z, 0.38, 0.16, 0.38, MAT.ENDUIT, clair, true)
        }
      }
      for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
        m.boite(0, q, H - 0.13, 2 * H + 0.1, 0.18, 0.24, MAT.BOIS, C.bois, true)
        for (const s of [-1, 1]) m.poutre([s * (H - 0.13), q - 0.5, H - 0.13], [s * (H - 0.62), q + 0.02, H - 0.13], 0.05, MAT.BOIS, C.boisSombre, 5)
      })
      const p = bois ? 1.15 : 1.35
      m.pavillon(0, q + 0.17, 0, 2 * H, 2 * H, p, bois ? MAT.CHAUME : MAT.TUILE, bois ? C.chaume : C.toit, 0.36)
      a.drapeau(0, q + p, 0, 1.6, g.sorte === 'bastion' ? C.bleu : C.rouge)
    } else a.drapeau(-(H - 0.13), g.y + 0.8, -(H - 0.13), 2.3, g.sorte === 'bastion' ? C.bleu : C.rouge)
    // aux angles : pierres, javelots, feu
    const k = g.demi - 0.12
    pierres(-k, g.y, k, 0.95)
    javelots(-k, g.y, -k)
    if (n >= 3) a.brasero(k, -k, g.y, 0.7)
    else pierres(k, g.y, -k, 0.8)
  }
  for (const g of plan.guets)
    a.dans(cos(g.a) * (R + g.vc), 0, sin(g.a) * (R + g.vc), PI / 2 - g.a, () => {
      const w = g.w
      const [f0, f1] = [-w / 2, w / 2]
      const [z0, z1] = [g.v0 - g.vc, g.v1 - g.vc]
      const plafond = g.y - 0.22
      if (n === 1) {
        for (const x of [-1, 1]) for (const z of [-1, 1]) m.poutre([x * (w / 2 - 0.02), -0.2, z * (w / 2 - 0.02)], [x * (w / 2 - 0.02), g.y, z * (w / 2 - 0.02)], 0.13, MAT.BOIS, C.bois, 7)
        for (const s of [-1, 1]) {
          m.poutre([f0, g.y - 0.3, s * (w / 2 - 0.02)], [f1, g.y - 0.3, s * (w / 2 - 0.02)], 0.09, MAT.BOIS, C.bois, 6)
          for (const q of [-1, 1]) m.poutre([q * (w / 2), g.y - 1.1, s * (w / 2 - 0.02)], [q * (w / 2 - 0.8), g.y - 0.32, s * (w / 2 - 0.02)], 0.055, MAT.BOIS, C.boisSombre, 5)
          m.poutre([-s * w * 0.48, 0.2, f0], [s * w * 0.48, h - 0.3, f0], 0.055, MAT.BOIS, C.boisSombre, 5)
        }
        plateforme(g)
        return
      }
      // le fût : plein sous la ronde, le front plein jusqu'en haut
      const bas = n >= 3 ? -2.6 : -0.5
      m.boite(0, bas, 0, w, h - 0.03 - bas, w, mat, t)
      for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
        const q = w / 2
        const s = g.sorte === 'porte' ? 0.14 : 0.3 // la porte laisse la place aux culées du pont
        const yt = n >= 4 ? 1.3 : 0.8
        const b = bas < -1 ? -2.6 : -0.5
        m.quad([-q - s, b, q + s], [q + s, b, q + s], [q, yt, q], [-q, yt, q], mat, n >= 4 ? C.pierre : t, 0, b)
      })
      m.boite(0, h - 0.03, (z1 + f1) / 2, w, plafond - h + 0.03, f1 - z1, mat, t)
      // vers la ville : une arche ouverte ; sur les côtés, les portes de la ronde
      const ri = Math.min(w / 2 - 0.55, 1.15)
      const ni = Math.min(h + 1.2, plafond - ri - 0.1)
      arche(ri, f0, f1, h - 0.03, ni, plafond, f0, z0)
      m.boite(0, h, f0 + 0.1, 2 * ri, 0.42, 0.16, n === 2 ? MAT.BOIS : mat, n === 2 ? C.bois : clair)
      const rp = (z1 - z0) / 2 - 0.02
      for (const s of [-1, 1])
        a.dans(s * (w / 2 - 0.17), 0, (z0 + z1) / 2, (s * PI) / 2, () => arche(rp, -rp - 0.02, rp + 0.02, h - 0.03, Math.min(h + 1.2, plafond - rp - 0.08), plafond, -0.17, 0.17))
      if (n >= 3) {
        chaine(w, 1.35, h - 0.1, false)
        chaine(w, h + 0.1, plafond - 0.3, true)
        m.boite(0, h - 0.05, f1 + 0.02, w + 0.1, 0.14, 0.1, MAT.ENDUIT, clair, true)
      }
      // le front : une archère, une fenêtre haute, une étoffe
      for (const y of [h * 0.4, ...(g.y - h > 2.9 ? [h + 1.2] : [])]) {
        m.boite(0, y, f1, 0.42, 1.12, 0.06, MAT.ENDUIT, clair)
        m.boite(0, y + 0.14, f1 + 0.02, 0.13, 0.84, 0.05, MAT.UNI, C.noir)
      }
      if (n >= 3 && g.sorte !== 'bastion') tenture(0, g.y - 0.62, f1 + 0.24, 0.9, 2.1, C.rouge)
      if (n >= 3) m.poutre([-0.35, h + 1.45, z1], [-0.35, h + 1.45, z1 - 0.09], 0.3, MAT.BRONZE, C.bronze, 16, 0.2)
      plateforme(g)
    })

  // ── la porte, face à l'est
  if (breches.some((b) => ecart(b, 0) < PAN)) {
    // les vantaux arrachés, dans l'éboulis
    auMur(0, 0, () => {
      for (const s of [-1, 1]) a.dans(s * 1.1, 0.25, -1.7 - s * 0.5, s * 0.6, () => {
        m.boite(0, 0, 0, 1.2, 0.12, 2.1, MAT.BOIS, C.boisSombre, true)
        for (const z of [-0.6, 0.6]) m.boite(0, 0.12, z, 1.2, 0.03, 0.12, MAT.BRONZE, C.bronze)
      })
    })
    return a
  }
  /** deux vantaux de planches ferrées, arrondis au rayon `r` si la baie est voûtée */
  const vantaux = (r: number, ys: number, z: number, voute: boolean) => {
    for (const s of [-1, 1])
      a.dans(s * (r + 0.04), 0.04, z, barree ? 0 : -s * 1.52, () => {
        const NB = 5
        const l = r / NB
        const haut = (x: number) => ys + (voute ? Math.sqrt(Math.max(0, r * r - x * x)) : 0)
        for (let i = 0; i < NB; i++) {
          // la planche i part du gond ; sa tête suit l'arc
          const x = r - (i + 0.5) * l
          const [ya, yb] = [haut(x + l / 2), haut(x - l / 2)]
          const [p, q] = [-s * (i * l + 0.04), -s * ((i + 1) * l + 0.04)]
          const c = nuance(n >= 4 ? hex('#7a5836') : C.bois, 0.1)
          for (const [zz, o] of [[0.06, 1], [-0.06, -1]] as const) {
            const f: [V3, V3, V3, V3] = [[p, 0, zz], [q, 0, zz], [q, yb, zz], [p, ya, zz]]
            m.quad(...((o > 0) === (q > p) ? f : ([f[1], f[0], f[3], f[2]] as typeof f)), MAT.BOIS, c, i, 0)
          }
          m.quad([p, ya, 0.06], [q, yb, 0.06], [q, yb, -0.06], [p, ya, -0.06], MAT.BOIS, C.boisSombre)
          if (i === NB - 1) m.quad([q, 0, 0.06], [q, 0, -0.06], [q, yb, -0.06], [q, yb, 0.06], MAT.BOIS, C.boisSombre)
        }
        // pentures, clous et anneau, des deux côtés
        const fer = n >= 4 ? C.or : n === 3 ? C.bronze : C.noir
        const mf = n >= 3 ? MAT.BRONZE : MAT.UNI
        for (const zz of [0.075, -0.075]) {
          for (const y of [0.35, ys * 0.62, ys - 0.1]) {
            m.boite(-s * r * 0.46, y, zz, r * 0.88, 0.1, 0.035, mf, fer, true)
            for (let i = 0; i < 4; i++) m.sphere(-s * (0.18 + (i * r) / 4.6), y + 0.05, zz + Math.sign(zz) * 0.02, 0.035, mf, fer, 5)
          }
          m.tour(-s * (r - 0.2), ys * 0.42, zz + Math.sign(zz) * 0.02, [[0.03, 0], [0.09, 0.05], [0.09, 0.12], [0.03, 0.17]], 8, mf, fer, false, 0.3)
        }
        if (barree && s > 0) m.boite(-r, ys * 0.5, -0.17, r * 1.9, 0.16, 0.14, MAT.BOIS, C.boisSombre, true)
      })
  }
  auMur(0, 0, () => {
    if (n === 1) {
      const y = h + 2.45
      for (const s of [-1, 1]) for (const z of [-1.75, 0.12]) m.poutre([s * 1.55, -0.2, z], [s * 1.55, y, z], 0.17, MAT.BOIS, C.bois, 8)
      for (const z of [-1.75, 0.12]) {
        m.poutre([-1.75, h - 0.2, z], [1.75, h - 0.2, z], 0.12, MAT.BOIS, C.bois, 7)
        m.poutre([-1.8, y, z], [1.8, y, z], 0.12, MAT.BOIS, C.bois, 7)
        for (const s of [-1, 1]) m.poutre([s * 1.5, y - 0.7, z], [s * 0.85, y - 0.05, z], 0.06, MAT.BOIS, C.boisSombre, 5)
      }
      // au-dessus du passage, un garde-corps de rondins
      for (let i = 0; i < 8; i++) pieu(-1.26 + i * 0.36, h - 0.3, 0.02, 0.17, 0.9, 0.28, 0.015, nuance(C.boisClair, 0.1))
      m.toit(0, y + 0.1, -0.81, 3.5, 2.1, 0.95, MAT.CHAUME, C.chaume, C.bois, MAT.BOIS)
      vantaux(1.36, h - 0.42, -0.35, false)
      a.drapeau(0, y + 1.1, -0.81, 1.5, C.rouge)
      return
    }
    // le passage : une arche au-dehors, une autre au-dedans, un plafond de poutres entre les deux
    const X = 2.05
    const [ar, av] = [-(e + 0.08), n === 2 ? 1.1 : 1.25]
    const r = 1.32
    const hv = h - 1.75
    arche(r, -X, X, -0.3, hv, h - 0.02, av - 0.4, av)
    arche(r, -X, X, -0.3, hv, h - 0.02, ar, ar + 0.42)
    for (const s of [-1, 1]) m.boite(s * 1.775, -0.3, (ar + av - 0.4) / 2, 0.55, h + 0.28, av - 0.4 - ar, mat, t)
    m.boite(0, h - 0.24, (ar + av) / 2, 2 * X, 0.25, av - ar, mat, clair, true)
    for (let z = ar + 0.6; z < av - 0.45; z += 0.42) m.boite(0, h - 0.38, z, 3.02, 0.16, 0.16, MAT.BOIS, C.boisSombre, true)
    vantaux(1.4, hv, av - 0.5, true)
    // le seuil, usé par les chars, rejoint celui du pont
    m.boite(0, -0.2, (ar - 0.35 + 1.32) / 2, 2.62, 0.22, 1.67 - ar, n === 2 ? MAT.MOELLON : MAT.PIERRE, C.pierre)
    // chasse-roues et torchères de part et d'autre de la baie
    for (const s of [-1, 1]) {
      m.tour(s * 1.5, -0.1, av + 0.14, [[0.2, 0], [0.17, 0.4], [0.05, 0.55]], 9, MAT.ENDUIT, clair)
      for (const z of [av, ar]) {
        const o = z > 0 ? 1 : -1
        m.poutre([s * 1.72, hv + 0.25, z], [s * 1.72, hv + 0.5, z + o * 0.24], 0.035, MAT.BRONZE, C.bronze, 6)
        m.tour(s * 1.72, hv + 0.46, z + o * 0.26, [[0.04, 0], [0.11, 0.16], [0.08, 0.16]], 8, MAT.BRONZE, C.bronze)
        a.flamme(s * 1.72, hv + 0.58, z + o * 0.26, 0.42, 1.1)
      }
    }
    // la chambre au-dessus : front percé de baies, ouverte sur la ville ; la ronde la traverse
    const yc = h + (n === 2 ? 2.1 : 2.5)
    const [f0, f1] = [av - 0.34, av]
    const nb = 3
    const pasB = (2 * X) / nb
    for (let i = 0; i < nb; i++)
      a.dans(-X + pasB * (i + 0.5), 0, 0, 0, () => {
        arche(0.42, -pasB / 2, pasB / 2, h + 0.55, h + 1.3, yc, f0, f1)
        m.boite(0, h, (f0 + f1) / 2, pasB, 0.55, f1 - f0, mat, t)
        m.boite(0, h + 0.51, (f0 + f1) / 2, 0.98, 0.08, f1 - f0 + 0.14, MAT.ENDUIT, clair, true)
      })
    const zc = ar + 0.2
    for (const x of [-1.85, -0.62, 0.62, 1.85]) {
      if (n >= 4) a.colonne(x, zc, h, yc - h, 0.15)
      else if (n === 3) m.boite(x, h, zc, 0.3, yc - h, 0.3, MAT.ENDUIT, clair)
      else m.poutre([x, h, zc], [x, yc, zc], 0.1, MAT.BOIS, C.bois, 7)
    }
    m.boite(0, h + 0.5, zc, 3.7, 0.08, 0.14, n === 2 ? MAT.BOIS : MAT.ENDUIT, n === 2 ? C.bois : clair, true)
    for (let i = 0; i < 9; i++) m.poutre([-1.5 + i * 0.375, h, zc], [-1.5 + i * 0.375, h + 0.5, zc], 0.04, MAT.BOIS, C.bois, 5)
    const zm = (ar + av) / 2
    if (n === 2) {
      m.boite(0, yc, zm, 2 * X, 0.14, av - ar, MAT.BOIS, C.bois, true)
      m.toit(0, yc + 0.14, zm, 2 * X - 0.7, av - ar, 0.85, MAT.CHAUME, C.chaume, C.bois, MAT.BOIS)
    } else if (n === 3) {
      m.boite(0, yc, zm, 2 * X, 0.26, av - ar + 0.24, mat, clair, true)
      for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of [av - 0.05, ar + 0.05]) m.boite(x, yc + 0.26, z, 0.6, 0.45, 0.26, mat, t)
    } else fronton(a, 0, yc, zm, 2 * X - 0.42, av - ar, 0.95, false)
    if (n >= 3) for (const s of [-1, 1]) tenture(s * 1.02, h + 0.42, av + 0.12, 0.6, 0.72, C.rouge)
  })
  return a
}
