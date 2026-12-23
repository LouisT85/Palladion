/*
 * ═════════════════════════ LES TRACES DU TRAVAIL ═════════════════════════
 *
 * Un atelier trop propre est un décor de théâtre. Ce qui le fait croire habité,
 * c'est ce que l'ouvrage laisse : copeaux, suie, coulures, chevilles, cordes
 * lovées, éclats. Il en faut beaucoup, donc chaque chose ne coûte presque rien :
 * une facette nue plutôt qu'une boule, un ruban plutôt qu'un pavé.
 *
 * Tout tire son hasard de la suite qu'on lui passe, jamais de `m.rnd` : ajouter
 * trois copeaux ne doit pas rebattre les cartes du reste du bâtiment.
 */

import { C, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { meler, nuancer, PI, cos, sin } from './commun'

export type Alea = () => number
// et non `2 * PI` : commun.ts lit ce fichier-ci avant d'avoir posé son PI
const TAU = 2 * Math.PI

/** la fumée grasse des foyers, le bois frais, la pierre fraîche : les trois couleurs du travail */
export const SUIE: Teinte = [44, 35, 30]
export const FRAIS: Teinte = [214, 176, 118]
export const AUBIER: Teinte = [198, 158, 104]
export const ECORCE: Teinte = [104, 78, 54]
export const NOIR_METAL: Teinte = [84, 72, 62]
export const CORDE: Teinte = [190, 164, 116]
export const CUIR: Teinte = [112, 74, 46]

/** du bruit lisse et bon marché, de -1 à 1, pour les reliefs et les taches */
export const flou = (x: number, y: number, g = 0): number => sin(x * 1.7 + g) * sin(y * 1.9 - g * 1.3) * 0.5 + sin(x * 3.9 - y * 2.3 + g * 2.1) * 0.3 + sin(x * 7.7 + y * 6.1 + g) * 0.2
const borne = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
/** passage adouci de 0 à 1 entre `a` et `b`, dans un sens ou dans l'autre */
export const doux = (a: number, b: number, v: number): number => {
  const u = borne((v - a) / (b - a))
  return u * u * (3 - 2 * u)
}

// ── les surfaces ─────────────────────────────────────────────────────────────

/** un pan gauche a→b→c→d en damier : `t` le teinte et `relief` le gonfle, l'un et l'autre selon (u, v) de 0 à 1 */
export function nappe(m: Maillage, q: readonly [V3, V3, V3, V3], nu: number, nv: number, mat: number, t: (u: number, v: number) => Teinte, o: { u0?: number; v0?: number; relief?: (u: number, v: number) => number } = {}): void {
  const [a, b, c, d] = q
  const n0 = norm(cross(sub(b, a), sub(d, a)))
  const [lu, lv] = [Math.hypot(...sub(b, a)), Math.hypot(...sub(d, a))]
  const r = o.relief
  const p = (u: number, v: number): V3 => {
    const e = r ? r(u, v) : 0
    return [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v + n0[k] * e) as unknown as V3
  }
  const base = m.n
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [u, v] = [i / nu, j / nv]
      const n = r ? norm(cross(sub(p(u + 0.02, v), p(u - 0.02, v)), sub(p(u, v + 0.02), p(u, v - 0.02)))) : n0
      m.sommet(p(u, v), n, t(u, v), (o.u0 ?? 0) + u * lu, (o.v0 ?? 0) + v * lv, mat)
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = base + j * (nu + 1) + i
      m.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
    }
}

/**
 * La patine d'un mur face à +Z. Le mur se redit un cheveu devant lui-même, de la
 * même matière et aux mêmes coordonnées : les joints se superposent, seule la
 * teinte change, et son bord se perd dans la pierre nue.
 */
export function patine(m: Maillage, x0: number, x1: number, y0: number, y1: number, z: number, nx: number, ny: number, mat: number, t: (x: number, y: number) => Teinte, u0 = 0): void {
  nappe(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], nx, ny, mat, (u, v) => t(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v), { u0: x0 + u0, v0: y0 })
}
/** la même au sol, face au ciel ; `u0`, `v0` sont ceux du dessus d'un pavé posé en (x0', z0') */
export function patineAuSol(m: Maillage, x0: number, x1: number, z0: number, z1: number, y: number, nx: number, nz: number, mat: number, t: (x: number, z: number) => Teinte, coin: [number, number]): void {
  nappe(m, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], nx, nz, mat, (u, v) => t(x0 + (x1 - x0) * u, z1 - (z1 - z0) * v), { u0: x0, v0: coin[0] + (coin[1] - z1) })
}

/** la courbe douce qui passe par `profil`, et le rayon qu'elle a à la hauteur `h` */
export function affiner(profil: [number, number][], fin: number): [number, number][] {
  const at = (i: number) => profil[Math.max(0, Math.min(profil.length - 1, i))]
  const l: [number, number][] = [profil[0]]
  for (let i = 0; i < profil.length - 1; i++)
    for (let k = 1; k <= fin; k++) {
      const u = k / fin
      const f = (d: 0 | 1) => {
        const [a, b, c, e] = [at(i - 1)[d], at(i)[d], at(i + 1)[d], at(i + 2)[d]]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
      }
      l.push(fin === 1 ? profil[i + 1] : [Math.max(0, f(0)), f(1)])
    }
  return l
}
export function rayon(l: readonly [number, number][], h: number): number {
  for (let i = 1; i < l.length; i++) if (h <= l[i][1]) return l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * (h - l[i - 1][1])) / (l[i][1] - l[i - 1][1] || 1)
  return l[l.length - 1][0]
}

/** un solide tourné dont la teinte et le galbe varient d'un point à l'autre : `t(angle, hauteur)`, `relief(angle, hauteur)` */
export function tourner(m: Maillage, x: number, y: number, z: number, profil: [number, number][], seg: number, mat: number, t: Teinte | ((a: number, h: number) => Teinte), o: { relief?: (a: number, h: number) => number; ez?: number; fin?: number } = {}): void {
  const [ez, fin] = [o.ez ?? 1, o.fin ?? 1]
  const l = affiner(profil, fin)
  const rm = Math.max(...l.map((q) => q[0])) * 0.8
  const rel = o.relief
  const base = m.n
  const long = [0]
  for (let k = 1; k < l.length; k++) long.push(long[k - 1] + Math.hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1]))
  const p = (k: number, a: number): V3 => {
    const [r, h] = l[Math.max(0, Math.min(l.length - 1, k))]
    const q = r + (rel && r > 0.001 ? rel(a, h) : 0)
    return [x + sin(a) * q, y + h, z + cos(a) * q * ez]
  }
  for (let k = 0; k < l.length; k++)
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU
      const n = cross(sub(p(k, a + 0.15), p(k, a - 0.15)), sub(p(k + 1, a), p(k - 1, a)))
      const nn: V3 = Math.hypot(...n) > 1e-7 ? norm(n) : [0, l[k][1] >= l[Math.max(0, k - 1)][1] ? 1 : -1, 0]
      m.sommet(p(k, a), nn, typeof t === 'function' ? t(a, l[k][1]) : t, a * rm, y + long[k], mat)
    }
  for (let k = 0; k < l.length - 1; k++)
    for (let s = 0; s < seg; s++) {
      const j = base + k * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}

/** un boyau qui suit une ligne [x, y, z, rayon] : corde, manche tors, branche, pince de bronze */
export function fil(m: Maillage, p: readonly (readonly number[])[], mat: number, t: Teinte | ((k: number, s: number) => Teinte), seg = 4, o: { rug?: (k: number, s: number) => number; bouts?: boolean } = {}): void {
  const base = m.n
  let u: V3 = [0, 0, 0]
  let long = 0
  const teinte = (k: number, s: number) => (typeof t === 'function' ? t(k, s % seg) : t)
  const bord: V3[][] = []
  p.forEach((c, k) => {
    const an: V3[] = []
    const [a, b] = [p[Math.max(0, k - 1)], p[Math.min(p.length - 1, k + 1)]]
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    if (!k) u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    else {
      const e = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]
      u = norm([u[0] - d[0] * e, u[1] - d[1] * e, u[2] - d[2] * e])
      long += Math.hypot(c[0] - p[k - 1][0], c[1] - p[k - 1][1], c[2] - p[k - 1][2])
    }
    const v = cross(d, u)
    for (let s = 0; s <= seg; s++) {
      const w = (s / seg) * TAU
      const n: V3 = [u[0] * cos(w) + v[0] * sin(w), u[1] * cos(w) + v[1] * sin(w), u[2] * cos(w) + v[2] * sin(w)]
      const r = c[3] * (1 + (o.rug ? o.rug(k, s % seg) : 0))
      an.push([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r])
      m.sommet(an[s], n, teinte(k, s), long, w * c[3], mat)
    }
    bord.push(an)
  })
  for (let k = 0; k < p.length - 1; k++)
    for (let s = 0; s < seg; s++) {
      const j = base + k * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
  if (o.bouts)
    for (const k of [0, p.length - 1]) {
      const [c, q] = [p[k], p[k ? k - 1 : 1]]
      const d = norm([c[0] - q[0], c[1] - q[1], c[2] - q[2]])
      const i = m.sommet([c[0], c[1], c[2]], d, teinte(k, 0), 0, 0, mat)
      for (const q of bord[k]) m.sommet(q, d, teinte(k, 0), q[0] - c[0], q[1] - c[1] + q[2] - c[2], mat)
      for (let s = 0; s < seg; s++) k ? m.idx.push(i, i + 1 + s, i + 2 + s) : m.idx.push(i, i + 2 + s, i + 1 + s)
    }
}

/** une cuve taillée d'un bloc : dehors mouillé au pied, verdi au bord, l'eau dedans à la cote `eau` */
export function cuve(m: Maillage, x: number, y: number, z: number, w: number, d: number, h: number, ep: number, mat: number, t: Teinte, eau: number | null, fond: Teinte = [52, 78, 84], sale = 1): void {
  const g = x * 3.1 + z
  const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2]
  const H = (u: number, v: number) => y + h + flou(u * 5, v * 5, g) * 0.012
  const lave = (u: number, v: number): Teinte => {
    const coule = doux(0.25, 0.75, flou(u * 11, v * 1.1, g) * 0.5 + 0.5)
    return meler(meler(t, [74, 70, 52], sale * (0.5 * (1 - doux(0, 0.5, v)) + 0.3 * coule * v)), [92, 108, 62], sale * 0.3 * doux(0.72, 1, v) * (0.4 + coule))
  }
  const f = (p: V3, q: V3, n: number) => nappe(m, [p, q, [q[0], H(q[0], q[2]), q[2]], [p[0], H(p[0], p[2]), p[2]]], n, 3, mat, lave, { relief: (u, v) => flou(u * 7 + p[0], v * 4, g) * 0.008 * (v > 0.98 || v < 0.02 ? 0.3 : 1), u0: p[0] + p[2], v0: y })
  f([a, y, e], [b, y, e], 5)
  f([b, y, c], [a, y, c], 5)
  f([b, y, e], [b, y, c], 3)
  f([a, y, c], [a, y, e], 3)
  // la margelle, usée au milieu, et les parois du dedans
  const s = y + (eau ?? 0.06)
  const O: [number, number][] = [[a, e], [b, e], [b, c], [a, c]]
  const I: [number, number][] = [[a + ep, e - ep], [b - ep, e - ep], [b - ep, c + ep], [a + ep, c + ep]]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    const p = (q: [number, number], k = 0): V3 => [q[0], H(q[0], q[1]) - k, q[1]]
    m.quad(p(O[i]), p(O[j]), p(I[j], 0.008), p(I[i], 0.008), mat, nuancer(t, 1.06), O[i][0], O[i][1])
    m.quad([I[j][0], s, I[j][1]], [I[i][0], s, I[i][1]], p(I[i], 0.008), p(I[j], 0.008), mat, meler(t, [70, 76, 54], 0.5), O[i][0], 0)
  }
  m.quad([a + ep, s, e - ep], [b - ep, s, e - ep], [b - ep, s, c + ep], [a + ep, s, c + ep], eau === null ? mat : MAT.BRONZE, fond)
}

// ── le bois ──────────────────────────────────────────────────────────────────

/** une pièce équarrie, arêtes abattues : le fil court d'un bout à l'autre, là où un pavé montrerait des planches */
export function madrier(m: Maillage, a: V3, b: V3, l: number, h: number, t: Teinte, o: { mat?: number; ch?: number; haut?: V3; bout?: Teinte } = {}): void {
  const d = norm(sub(b, a))
  const dr: V3 = o.haut ?? (Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])
  const e1 = norm(cross(dr, d))
  const e2 = cross(d, e1)
  const [w, q] = [l / 2, h / 2]
  const c = Math.min(o.ch ?? 0.012, w * 0.6, q * 0.6)
  const mat = o.mat ?? MAT.BOIS
  const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]]
  const P: [number, number, V3][] = [[w, -q + c, e1], [w, q - c, e1], [w - c, q, e2], [c - w, q, e2], [-w, q - c, neg(e1)], [-w, c - q, neg(e1)], [c - w, -q, neg(e2)], [w - c, -q, neg(e2)], [w, -q + c, e1]]
  const long = Math.hypot(...sub(b, a))
  const en = (o: V3, x: number, y: number): V3 => [o[0] + e1[0] * x + e2[0] * y, o[1] + e1[1] * x + e2[1] * y, o[2] + e1[2] * x + e2[2] * y]
  const base = m.n
  let v = 0
  P.forEach(([x, y, n], k) => {
    if (k) v += Math.hypot(x - P[k - 1][0], y - P[k - 1][1])
    m.sommet(en(a, x, y), n, t, 0, v, mat)
    m.sommet(en(b, x, y), n, t, long, v, mat)
  })
  for (let k = 0; k < 8; k++) {
    const j = base + k * 2
    m.idx.push(j, j + 2, j + 3, j, j + 3, j + 1)
  }
  const tb = o.bout ?? nuancer(t, 1.14)
  const [x, y] = [w - c * 0.4, q - c * 0.4]
  const i = m.n
  for (const [o, n, s] of [[b, d, 1], [a, neg(d), -1]] as const) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.sommet(en(o, u * s * x, v * y), n, tb, u * x, v * y, mat)
  m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 4, i + 5, i + 6, i + 4, i + 6, i + 7)
}

/** la tête d'une cheville, ou d'un clou, qui dépasse de `l` dans la direction `n` */
export function cheville(m: Maillage, p: V3, n: V3, r = 0.017, l = 0.016, t: Teinte = FRAIS, mat: number = MAT.UNI): void {
  const u = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(n, u)
  const i = m.n
  for (const [e, k] of [[0, 1], [l, 0.86]])
    for (let s = 0; s < 5; s++) {
      const [c, d] = [cos(s * 1.2566), sin(s * 1.2566)]
      const q: V3 = [u[0] * c + v[0] * d, u[1] * c + v[1] * d, u[2] * c + v[2] * d]
      m.sommet([p[0] + q[0] * r * k + n[0] * e, p[1] + q[1] * r * k + n[1] * e, p[2] + q[2] * r * k + n[2] * e], e ? norm([q[0] + n[0] * 1.4, q[1] + n[1] * 1.4, q[2] + n[2] * 1.4]) : q, t, c * r, d * r, mat)
    }
  const c = m.sommet([p[0] + n[0] * l, p[1] + n[1] * l, p[2] + n[2] * l], n, nuancer(t, 0.9), 0, 0, mat)
  for (let s = 0; s < 5; s++) {
    const w = (s + 1) % 5
    m.idx.push(i + s, i + w, i + 5 + w, i + s, i + 5 + w, i + 5 + s, c, i + 5 + s, i + 5 + w)
  }
}

/** le bout scié d'un tronc : l'écorce, l'aubier pâle, le cœur roux. Les coordonnées tournent, les cernes aussi */
export function bout(m: Maillage, c: V3, d: V3, r: number, seg = 12, t: Teinte = AUBIER, bord: Teinte = ECORCE, mat: number = MAT.BOIS): void {
  const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(d, u)
  const i = m.n
  const R: [number, Teinte][] = [[0.04, nuancer(t, 0.62)], [0.5, nuancer(t, 0.86)], [0.84, nuancer(t, 1.12)], [0.9, nuancer(bord, 0.8)], [1, bord]]
  for (const [k, c1] of R)
    for (let s = 0; s <= seg; s++) {
      const w = (s / seg) * TAU
      const q = k * r
      m.sommet([c[0] + (u[0] * cos(w) + v[0] * sin(w)) * q, c[1] + (u[1] * cos(w) + v[1] * sin(w)) * q, c[2] + (u[2] * cos(w) + v[2] * sin(w)) * q], d, nuancer(c1, 1 + flou(s * 1.9, k * 9, r * 31) * 0.1), w * r, q, mat)
    }
  for (let k = 0; k < R.length - 1; k++)
    for (let s = 0; s < seg; s++) {
      const j = i + k * (seg + 1) + s
      m.idx.push(j, j + seg + 1, j + seg + 2, j, j + seg + 2, j + 1)
    }
}
/** une bille de bois en grume, bosselée, ses deux bouts sciés */
export function bille(m: Maillage, R: Alea, a: V3, b: V3, r: number, seg = 11, t: Teinte = C.bois, o: { r2?: number; bouts?: boolean } = {}): void {
  const g = R() * 9
  const r2 = o.r2 ?? r
  const p = [0, 0.3, 0.7, 1].map((u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, r + (r2 - r) * u])
  fil(m, p, MAT.BOIS, t, seg, { rug: (k, s) => flou(s * 1.3, k * 2.1, g) * 0.07 })
  if (o.bouts === false) return
  const d = norm(sub(b, a))
  const c = nuancer(AUBIER, 0.88 + R() * 0.24)
  bout(m, b, d, r2 * 0.985, seg, c)
  bout(m, a, [-d[0], -d[1], -d[2]], r * 0.985, seg, c)
}
/** une bûche fendue : un quartier, son écorce au dos */
export function quartier(m: Maillage, R: Alea, x: number, y: number, z: number, l: number, r: number, lac: number, roule = R() * 6): void {
  m.dans(x, y, z, lac, () => {
    const p = (a: number, k: number, s: number): V3 => [s * l * 0.5, sin(a + roule) * r * k, cos(a + roule) * r * k]
    const t = nuancer(FRAIS, 0.72 + R() * 0.4)
    const A = [0, 0.85, 1.7]
    const o: V3 = [-l / 2, 0, 0]
    const e: V3 = [l / 2, 0, 0]
    m.quad(o, e, p(A[0], 1, 1), p(A[0], 1, -1), MAT.BOIS, t)
    m.quad(e, o, p(A[2], 1, -1), p(A[2], 1, 1), MAT.BOIS, nuancer(t, 0.92))
    for (let i = 0; i < 2; i++) m.quad(p(A[i], 1, -1), p(A[i], 1, 1), p(A[i + 1], 1, 1), p(A[i + 1], 1, -1), MAT.BOIS, nuancer(ECORCE, 0.8 + R() * 0.3))
    for (const s of [-1, 1]) m.quad(s < 0 ? o : e, p(A[0], 1, s), p(A[1], 1, s), p(A[2], 1, s), MAT.BOIS, nuancer(t, 1.12))
  })
}

// ── ce qui tombe et ce qui s'entasse ─────────────────────────────────────────

/** un éclat : une base gauche, une arête au sommet, quatre ou cinq facettes entre les deux ; `coupe` la rogne en plateau. Moitié moins de sommets qu'une boule, et des angles */
export function eclat(m: Maillage, R: Alea, x: number, y: number, z: number, r: number, mat: number, t: Teinte, ry = r * 0.75, coupe = 0): void {
  const nb = R() < 0.45 ? 5 : 4
  const a0 = R() * TAU
  const [dx, dz, h] = [(R() - 0.5) * r * 0.5, (R() - 0.5) * r * 0.5, ry * (0.8 + R() * 0.4)]
  const p: V3[] = []
  const s: V3[] = []
  for (let i = 0; i < nb; i++) {
    const a = a0 + ((i + (R() - 0.5) * 0.5) * TAU) / nb
    const q = r * (0.72 + R() * 0.5)
    p.push([x + sin(a) * q, y - ry * 0.3, z + cos(a) * q])
    if (coupe) s.push([x + dx + sin(a) * q * coupe * (0.8 + R() * 0.35), y + h * (0.66 + R() * 0.6), z + dz + cos(a) * q * coupe * (0.8 + R() * 0.35)])
  }
  // sans plateau, le sommet est une arête de travers : une pointe ferait une petite pyramide
  if (!coupe) for (const e of [1, -1]) s.push([x + dx + sin(a0 - 0.7) * r * 0.42 * e, y + h * (0.78 + R() * 0.32), z + dz + cos(a0 - 0.7) * r * 0.42 * e])
  for (let i = 0; i < nb; i++) {
    const j = (i + 1) % nb
    const k = nuancer(t, 0.84 + R() * 0.3)
    if (coupe) m.quad(p[i], p[j], s[j], s[i], mat, k, x, z)
    else {
      // chaque pied monte au bout d'arête le plus proche : deux pieds du même côté font un triangle, sinon un pan
      const haut = (n: number) => (n === 0 || n === nb - 1 ? 0 : 1)
      const [c, d] = [s[haut(i)], s[haut(j)]]
      if (c !== d) m.quad(p[i], p[j], d, c, mat, k, x, z)
      else {
        const n = norm(cross(sub(p[j], p[i]), sub(c, p[i])))
        const b = m.sommet(p[i], n, k, x, z, mat)
        m.sommet(p[j], n, k, x + r, z, mat)
        m.sommet(c, n, k, x, z + r, mat)
        m.idx.push(b, b + 1, b + 2)
      }
    }
  }
  if (coupe) {
    const b = m.n
    for (const q of s) m.sommet(q, [0, 1, 0], nuancer(t, 1.05), q[0], q[2], mat)
    for (let i = 2; i < nb; i++) m.idx.push(b, b + i - 1, b + i)
  }
}

/** le sol sous une chose : une cote, ou la hauteur du terrain */
export type Assise = number | ((x: number, z: number) => number)
const cote = (y: Assise, x: number, z: number) => (typeof y === 'number' ? y : y(x, z))

/** de menues choses à plat, semées autour d'un point : sciure, paille, battitures, éclats de pierre. Quatre sommets la pièce */
export function bribes(m: Maillage, R: Alea, x: number, y: Assise, z: number, r: number, nb: number, taille: readonly [number, number], t: readonly Teinte[], o: { mat?: number; ez?: number; haut?: number; serre?: number } = {}): void {
  const mat = o.mat ?? MAT.UNI
  const haut = o.haut ?? 0.014
  for (let i = 0; i < nb; i++) {
    const [a, d, w] = [R() * TAU, r * R() ** (o.serre ?? 0.7), R() * TAU]
    const [u, v] = [x + sin(a) * d, z + cos(a) * d * (o.ez ?? 1)]
    const [l, k] = [taille[0] * (0.3 + R() * 0.4), taille[1] * (0.3 + R() * 0.4)]
    const [c, s] = [cos(w), sin(w)]
    const [b, e] = [cote(y, u, v) + 0.006 + R() * 0.006, R() * haut]
    const n = norm([-(c * e) / l / 2, 1, (s * e) / l / 2])
    const tt = nuancer(t[Math.floor(R() * t.length)], 0.85 + R() * 0.3)
    const j = m.n
    // aucune pièce n'est un rectangle : chaque coin rentre à sa guise
    for (const [p0, q0] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const [p, q] = [p0 * (0.45 + R() * 0.55), q0 * (0.35 + R() * 0.65)]
      m.sommet([u + c * p * l + s * q * k, b + (p > 0 ? e : 0), v - s * p * l + c * q * k], n, tt, p * l, q * k, mat)
    }
    m.idx.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
}

/** un copeau roulé, tel qu'il sort de sous l'herminette */
export function copeau(m: Maillage, R: Alea, x: number, y: number, z: number, k = 1, t: Teinte = FRAIS): void {
  const [r, l, tours] = [(0.016 + R() * 0.022) * k, (0.03 + R() * 0.035) * k, 0.8 + R() * 1.3]
  const c = nuancer(t, 0.85 + R() * 0.3)
  m.dans(x, y + r, z, R() * TAU, () => {
    const N = 7
    const i = m.n
    for (let j = 0; j <= N; j++) {
      const a = PI + (j / N) * tours * TAU
      const q = r * (1.25 - (j / N) * 0.6)
      const e = (j / N) * l * 1.1
      for (const s of [-0.5, 0.5]) m.sommet([e + s * l, cos(a) * q, sin(a) * q], [0, cos(a), sin(a)], nuancer(c, s > 0 ? 1.06 : 0.94), s * l, (j / N) * r * 8, MAT.UNI)
    }
    for (let j = 0; j < N; j++) m.idx.push(i + j * 2, i + j * 2 + 1, i + j * 2 + 3, i + j * 2, i + j * 2 + 3, i + j * 2 + 2)
  })
}

/** un tas meuble, gauche et affaissé : sciure, cendre, grain, gravats */
export function talus(m: Maillage, R: Alea, x: number, y: Assise, z: number, r: number, h: number, mat: number, t: Teinte, o: { seg?: number; rangs?: number; rug?: number; ez?: number } = {}): void {
  const [seg, rangs, rug, ez] = [o.seg ?? 12, o.rangs ?? 3, o.rug ?? 0.2, o.ez ?? 1]
  const g = R() * 50
  const p = (k: number, i: number): V3 => {
    const q = k / rangs
    const a = (i / seg) * TAU
    const e = 1 + rug * q * (flou(cos(a) * 2, sin(a) * 2, g) * 1.4 + flou(cos(a) * 5, sin(a) * 5, g + 3) * 0.6)
    const [u, v] = [x + sin(a) * r * q * e, z + cos(a) * r * q * e * ez]
    return [u, cote(y, u, v) + (k === rangs ? -0.015 : h * (1 - doux(-0.12, 1, q)) * (1 + (k ? flou(a * 1.5, q * 4, g) * rug : 0))), v]
  }
  const base = m.n
  for (let k = 0; k <= rangs; k++)
    for (let i = 0; i <= seg; i++) {
      const w = i % seg
      const n = k ? norm(cross(sub(p(k, w + 1), p(k, w - 1)), sub(p(k - 1, w), p(Math.min(rangs, k + 1), w)))) : ([0, 1, 0] as V3)
      const c = p(k, w)
      m.sommet(c, n, nuancer(t, 0.92 + flou(w * 2.3, k * 3.1, g) * 0.16), c[0], c[2], mat)
    }
  for (let k = 0; k < rangs; k++)
    for (let i = 0; i < seg; i++) {
      const j = base + k * (seg + 1) + i
      m.idx.push(j, j + seg + 1, j + seg + 2, j, j + seg + 2, j + 1)
    }
}

/** un tas d'éclats sur son cœur : charbon, scories, moellons */
export function monceau(m: Maillage, R: Alea, x: number, y: number, z: number, r: number, h: number, nb: number, t: readonly Teinte[], taille = 0.07, mat: number = MAT.ROCHE): void {
  talus(m, R, x, y, z, r * 0.92, h * 0.86, mat, nuancer(t[0], 0.72), { seg: 9, rangs: 2, rug: 0.14 })
  for (let i = 0; i < nb; i++) {
    const q = Math.sqrt((i + 0.5) / nb)
    const a = i * 2.39996 + R() * 0.4
    const d = q * r * (0.96 + R() * 0.16)
    eclat(m, R, x + cos(a) * d, y + h * Math.max(0, 1 - q) ** 1.1 * 0.92, z + sin(a) * d, taille * (0.6 + R() * 0.75), mat, nuancer(t[Math.floor(R() * t.length)], 0.8 + R() * 0.4))
  }
}

// ── les cordes ───────────────────────────────────────────────────────────────

/** une corde lovée, à plat sur le sol */
export function glene(m: Maillage, R: Alea, x: number, y: number, z: number, r = 0.22, t: Teinte = CORDE): void {
  const p: number[][] = []
  const N = 40
  for (let i = 0; i <= N; i++) {
    const a = i * 0.62
    const u = i / N
    const q = r * (0.62 + 0.38 * Math.abs(((u * 3) % 2) - 1)) * (1 + (R() - 0.5) * 0.06)
    p.push([x + cos(a) * q, y + 0.02 + u * 0.06 + R() * 0.012, z + sin(a) * q, 0.017])
  }
  p.push([x + r * 1.5, y + 0.015, z + r * 0.4, 0.016])
  fil(m, p, MAT.CHAUME, (k) => nuancer(t, k % 2 ? 0.86 : 1.06), 4)
}
/** un écheveau pendu à sa cheville, contre un mur face à +Z */
export function echeveau(m: Maillage, R: Alea, x: number, y: number, z: number, h = 0.5, t: Teinte = CORDE): void {
  for (let j = 0; j < 3; j++) {
    const p: number[][] = []
    const [w, l] = [0.075 + R() * 0.035, h * (0.88 + R() * 0.2)]
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU
      p.push([x + sin(a) * w * (0.55 + 0.45 * (0.5 - cos(a) * 0.5)) + (j - 1) * 0.012, y - l / 2 + cos(a) * (l / 2), z + 0.02 + j * 0.016, 0.014])
    }
    fil(m, p, MAT.CHAUME, nuancer(t, 0.84 + j * 0.12), 4)
  }
  madrier(m, [x - 0.07, y - h * 0.32, z + 0.035], [x + 0.07, y - h * 0.32, z + 0.035], 0.07, 0.06, nuancer(t, 0.8), { mat: MAT.CHAUME })
  cheville(m, [x, y - 0.005, z], [0, 0, 1], 0.016, 0.09, C.bois)
}
/** un brêlage : la corde qui serre deux bois croisés, enroulée autour de l'axe `d` */
export function brelage(m: Maillage, c: V3, d: V3, r: number, tours = 4, pas = 0.032, t: Teinte = CORDE): void {
  const n = norm(d)
  const u = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(n, u)
  const p: number[][] = []
  const N = tours * 7
  for (let i = 0; i <= N; i++) {
    const a = (i / 7) * TAU
    const e = (i / N - 0.5) * tours * pas
    p.push([0, 1, 2].map((k) => c[k] + (u[k] * cos(a) + v[k] * sin(a)) * r + n[k] * e).concat(pas * 0.56))
  }
  fil(m, p, MAT.CHAUME, (k) => nuancer(t, 0.9 + (k % 3) * 0.07), 3)
}

// ── les outils, pendus tête en bas à leur cheville en (x, y, z), contre un mur face à +Z ─────

export type Pendu = 'pince' | 'masse' | 'marteau' | 'louche' | 'hache' | 'herminette' | 'maillet' | 'scie' | 'ciseau' | 'pic' | 'gabarit' | 'tariere' | 'compas'
const BR: Teinte = [164, 116, 62]

/** une lame : deux joues qui se rejoignent au tranchant. `p` : talon haut, talon bas, tranchant bas, tranchant haut, dans le plan (x, y) */
function lame(m: Maillage, p: [number, number][], z: number, ep: number, t: Teinte): void {
  const f = (i: number, s: number): V3 => [p[i][0], p[i][1], z + (i < 2 ? s * ep : 0)]
  // les deux joues se tournent le dos : l'ordre s'inverse avec le côté
  const aire = (p[1][0] - p[0][0]) * (p[3][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[3][0] - p[0][0])
  for (const s of [-1, 1]) {
    const o = aire * s > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]
    m.quad(f(o[0], s), f(o[1], s), f(o[2], s), f(o[3], s), MAT.BRONZE, t)
  }
}
export function outil(m: Maillage, R: Alea, genre: Pendu, x: number, y: number, z: number, k = 1, metal: Teinte = BR): void {
  const bois = nuancer(C.boisClair, 0.72 + R() * 0.4)
  const t = nuancer(metal, 0.84 + R() * 0.32)
  const B = MAT.BRONZE
  cheville(m, [x, y, z], [0, 0, 1], 0.014, 0.085, C.boisSombre)
  m.dans(x, y, z + 0.045, 0, () => {
    const manche = (l: number, r = 0.014) => fil(m, [[0, 0.02, 0, r * 1.25], [0.004, -l * 0.4, 0, r], [0, -l, 0, r * 1.1]], MAT.BOIS, bois, 5)
    if (genre === 'pince') {
      for (const s of [-1, 1]) fil(m, [[s * 0.05, 0.03, s * 0.008, 0.01], [s * 0.055, -0.1, s * 0.008, 0.012], [s * 0.022, -0.29, s * 0.009, 0.014], [-s * 0.02, -0.35, s * 0.009, 0.017], [-s * 0.052, -0.42, 0, 0.013], [-s * 0.008, -0.5, 0, 0.01]], B, nuancer(t, 0.72), 4)
      cheville(m, [0, -0.32, 0.018], [0, 0, 1], 0.018, 0.014, C.or, B)
    } else if (genre === 'masse') {
      manche(0.44, 0.016)
      madrier(m, [-0.1, -0.45, 0], [0.1, -0.45, 0], 0.085, 0.095, nuancer(t, 0.75), { mat: B, ch: 0.02, bout: nuancer(t, 1.15) })
    } else if (genre === 'marteau') {
      manche(0.34)
      fil(m, [[-0.075, -0.34, 0, 0.026], [-0.03, -0.34, 0, 0.03], [0.03, -0.34, 0, 0.03], [0.09, -0.35, 0, 0.006]], B, t, 5, { bouts: true })
    } else if (genre === 'louche') {
      fil(m, [[0, 0.03, 0, 0.009], [0, -0.42, 0, 0.011], [0.02, -0.5, 0.02, 0.013]], B, nuancer(t, 0.7), 4)
      m.dans(0.03, -0.6, 0.045, 0, () => tourner(m, 0, 0, 0, [[0.02, 0], [0.065, 0.03], [0.078, 0.09], [0.062, 0.088], [0.03, 0.03], [0, 0.028]], 9, MAT.ENDUIT, [92, 74, 62]))
    } else if (genre === 'hache') {
      manche(0.56, 0.016)
      // la double hache : ses deux joues s'ouvrent en éventail
      for (const s of [-1, 1]) lame(m, [[s * 0.02, -0.49], [s * 0.02, -0.57], [s * 0.15, -0.63], [s * 0.15, -0.42]], 0, 0.02, t)
      madrier(m, [0, -0.48, 0], [0, -0.58, 0], 0.05, 0.05, nuancer(t, 0.8), { mat: B })
    } else if (genre === 'herminette') {
      fil(m, [[0, 0.02, 0, 0.018], [0.01, -0.2, 0, 0.014], [0, -0.36, 0, 0.016], [0.03, -0.43, 0, 0.026]], MAT.BOIS, bois, 5)
      lame(m, [[-0.02, -0.4], [-0.02, -0.46], [0.16, -0.36], [0.15, -0.3]], 0, 0.012, t)
      brelage(m, [0.01, -0.42, 0], [1, 0.2, 0], 0.036, 3, 0.016)
    } else if (genre === 'maillet') {
      manche(0.3, 0.017)
      fil(m, [[-0.085, -0.34, 0, 0.058], [0, -0.34, 0, 0.066], [0.085, -0.34, 0, 0.058]], MAT.BOIS, nuancer(C.bois, 0.9), 8, { bouts: true })
    } else if (genre === 'scie') {
      const L = 0.62 * k
      fil(m, [[0, 0.03, 0, 0.018], [0.02, -0.06, 0, 0.022], [0, -0.13, 0, 0.02]], MAT.BOIS, bois, 5)
      m.quad([-0.045, -0.12 - L, 0], [0.045, -0.12 - L, 0], [0.05, -0.12, 0], [-0.05, -0.12, 0], B, t)
      for (let i = 0; i < 11; i++) {
        const v = -0.14 - (i / 11) * L
        const j = m.sommet([0.048, v, 0], [0, 0, 1], t, 0, 0, B)
        m.sommet([0.048, v - L / 11, 0], [0, 0, 1], t, 0, 0.05, B)
        m.sommet([0.072, v - L / 11, 0], [0, 0, 1], nuancer(t, 1.2), 0.03, 0.05, B)
        m.idx.push(j, j + 1, j + 2)
      }
    } else if (genre === 'ciseau') {
      fil(m, [[0, 0.02, 0, 0.018], [0, -0.1, 0, 0.02], [0, -0.11, 0, 0.01], [0, -0.26, 0, 0.012]], MAT.BOIS, bois, 5)
      m.quad([-0.022, -0.32, 0.006], [0.022, -0.32, 0.006], [0.011, -0.12, 0.012], [-0.011, -0.12, 0.012], B, t)
    } else if (genre === 'pic') {
      manche(0.6, 0.017)
      fil(m, [[-0.2, -0.54, 0, 0.005], [-0.1, -0.585, 0, 0.022], [0, -0.6, 0, 0.031], [0.1, -0.585, 0, 0.022], [0.2, -0.54, 0, 0.005]], B, nuancer(t, 0.8), 5)
    } else if (genre === 'tariere') {
      fil(m, [[0, 0.02, 0, 0.01], [0, -0.34, 0, 0.012], [0, -0.44, 0, 0.005]], B, t, 4)
      fil(m, [[-0.13, -0.02, 0, 0.014], [0.13, -0.02, 0, 0.014]], MAT.BOIS, bois, 5)
    } else if (genre === 'compas') {
      for (const s of [-1, 1]) fil(m, [[0, 0.02, 0, 0.014], [s * 0.05, -0.2, 0, 0.011], [s * 0.1, -0.42, 0, 0.004]], MAT.BOIS, bois, 4)
      cheville(m, [0, 0.0, 0.012], [0, 0, 1], 0.018, 0.012, C.or, B)
    } else {
      // un gabarit de membrure : la courbe du navire, gardée en bois mince
      const p: number[][] = []
      for (let i = 0; i <= 7; i++) p.push([sin(i * 0.24) * 0.34 - 0.1, -i * 0.13 * (1 - i * 0.02), 0, 0.03])
      for (let i = 0; i < 7; i++) madrier(m, [p[i][0], p[i][1], 0], [p[i + 1][0], p[i + 1][1], 0], 0.075, 0.02, nuancer(FRAIS, 0.8), { haut: [0, 0, 1] })
    }
  }, k)
}

/** la marque du carrier ou du scieur, à la peinture rouge, sur une face tournée vers +Z */
export function marque(m: Maillage, x: number, y: number, z: number, k: number, lettre: number, t: Teinte = [150, 52, 36]): void {
  const L: number[][][] = [
    [[-0.5, 0, -0.5, 1], [0.5, 0, 0.5, 1], [-0.5, 1, 0.5, 1]], // Π
    [[-0.5, 0, 0, 1], [0.5, 0, 0, 1], [-0.5, 0, 0.5, 0]], // Δ
    [[-0.4, 0, -0.4, 1], [-0.4, 1, 0.4, 1], [-0.4, 0.5, 0.3, 0.5], [-0.4, 0, 0.4, 0]], // Ε
    [[-0.45, 0, 0.45, 1], [0.45, 0, -0.45, 1]], // Χ
    [[0, 0, 0, 1], [-0.45, 1, 0.45, 1]], // Τ
  ]
  for (const [x0, y0, x1, y1] of L[lettre % 5]) {
    const [a, b]: V3[] = [[x + x0 * k * 0.7, y + y0 * k, z], [x + x1 * k * 0.7, y + y1 * k, z]]
    const d = norm(sub(b, a))
    const [ex, ey] = [-d[1] * k * 0.075, d[0] * k * 0.075]
    m.quad([a[0] - ex, a[1] - ey, z], [b[0] - ex, b[1] - ey, z], [b[0] + ex, b[1] + ey, z], [a[0] + ex, a[1] + ey, z], MAT.UNI, t)
  }
}

export { meler }
