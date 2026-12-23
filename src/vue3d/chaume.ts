import { C, hasard, MAT, type Maillage, type Teinte } from './maillage'
import { cross, norm, sub, type V3 } from './maths'

/*
 * ═══════════════════════════════ LE CHAUMIER ═══════════════════════════════
 *
 * Un toit de chaume n'est pas un pan jaune : ce sont des bottes couchées en rangs,
 * épaisses d'une main, dont chacun recouvre le pied du suivant. Vu de loin, ce qui
 * le dit est l'ombre sous chaque rang et l'égout qui n'est jamais droit ; vu de
 * près, ce sont les brins qui dépassent et la corde qui tient le faîte.
 *
 * Tout toit de paille du jeu passe par ici, du poulailler à la tour de garde. Rien
 * n'y tire dans `m.rnd` : le décor d'à côté dépend de l'ordre des tirages.
 */

/** un versant : `u` court le long de l'égout et `v` monte au faîte, de 0 à 1 ; `e` est l'épaisseur au-dessus du lattis */
export type Versant = (u: number, v: number, e: number) => V3

export interface Pose {
  /** longueur de l'égout, longueur du rampant */
  lg: number
  la: number
  t: Teinte
  graine?: number
  /** le versant se referme sur lui-même : une case ronde, un pavillon */
  ferme?: boolean
  /** la largeur qui reste à la hauteur `v`, en part de l'égout */
  part?: (v: number) => number
  /** de combien la paille descend sous le lattis, à l'égout */
  dessous?: number
  /** l'épaisseur des bottes : un auvent n'en porte pas autant qu'une halle */
  k?: number
  /** le pouce du chaumier : l'écart entre deux colonnes */
  pas?: number
  /** jusqu'où monte la paille : un faîtage ou une ligature couvre le reste */
  haut?: number
  /** la rive de gauche et celle de droite se voient */
  rives?: [boolean, boolean]
  brins?: number
}

const MOUSSE: Teinte = [118, 116, 62]
const PLUIE: Teinte = [158, 146, 124]
/** la paille de l'année, sous le gris : elle garde le toit blond même vieux */
const BLONDE: Teinte = [222, 176, 102]
const mele = (a: Teinte, b: Teinte, k: number, f: number): Teinte => {
  const c = (i: 0 | 1 | 2) => Math.max(0, Math.min(255, (a[i] + (b[i] - a[i]) * k) * f))
  return [c(0), c(1), c(2)]
}
/** une ondulation lente, de -1 à 1 : la main du chaumier, pas un tirage au sort */
const onde = (x: number, g: number) => Math.sin(x * 1.7 + g) * 0.5 + Math.sin(x * 4.3 + g * 2.7) * 0.32 + Math.sin(x * 9.1 + g * 1.3) * 0.18

/** un boyau le long d'une ligne [x, y, z, rayon] : perche torse, ligature, bourrelet */
export function boyau(m: Maillage, p: readonly (readonly [number, number, number, number])[], mat: number, t: (k: number) => Teinte, seg = 5): void {
  const base = m.n
  let u: V3 = [0, 0, 0]
  let long = 0
  p.forEach((c, k) => {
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
      const w = (s / seg) * 2 * Math.PI
      const n: V3 = [0, 1, 2].map((i) => u[i] * Math.cos(w) + v[i] * Math.sin(w)) as unknown as V3
      m.sommet([c[0] + n[0] * c[3], c[1] + n[1] * c[3], c[2] + n[2] * c[3]], n, t(k), long, w * c[3], mat)
    }
  })
  for (let k = 0; k < p.length - 1; k++)
    for (let s = 0; s < seg; s++) {
      const j = base + k * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}

/**
 * Les rangs de bottes sur un versant, de l'égout au faîte. Chaque rang est une bande à lui :
 * sa lèvre se relève, puis il plonge sous le suivant. On pose par-dessus le lattis, sans
 * y toucher : la casse et le chantier lisent toujours les grands pans d'origine, et ce sont
 * eux qui portent l'ombre.
 */
export const lits = (m: Maillage, s: Versant, o: Pose): void => m.parure(() => rangs(m, s, o))
function rangs(m: Maillage, s: Versant, o: Pose): void {
  const k = o.k ?? 1
  const g = o.graine ?? 0
  const haut = o.haut ?? 1
  const part = o.part ?? (() => 1)
  const nb = Math.max(2, Math.round((o.la * haut) / (0.46 * Math.max(0.7, k))))
  const pas = o.pas ?? 0.155
  const dessous = o.dessous ?? 0.17
  const paille = mele(o.t, BLONDE, 0.42, 1)
  // aucun rang n'a tout à fait la hauteur du précédent
  const cote = (r: number) => (r <= 0 ? 0 : r >= nb ? haut : ((r + (hasard(r, g + 1) - 0.5) * 0.34) / nb) * haut)
  for (let r = 0; r < nb; r++) {
    const [v0, v1] = [cote(r), Math.min(1, cote(r + 1) + 0.06 / o.la)]
    const lg = o.lg * part(v0)
    const N = Math.max(o.ferme ? 8 : 2, Math.round(lg / pas))
    const x = (i: number) => ((o.ferme ? i % N : i) / N) * lg
    // ce qui ne dépend que de la colonne se calcule une fois : il y a des centaines de toits
    const C1 = Array.from({ length: N + 1 }, (_, i0) => {
      const i = o.ferme ? i0 % N : i0
      return {
        dent: (onde(x(i) * 0.9 + r * 2.3, g + r) * (r ? 0.085 : 0.05) + (hasard(i + r * 131, g + 3) - 0.38) * (r ? 0.085 : 0.1)) * k,
        gonfle: 1 + 0.35 * Math.sin(x(i) * 2.4 + r * 5.3 + g + 11),
        // les bottes d'un même rang ne sont ni de la même gerbe ni du même âge
        botte: 1.06 * (0.84 + 0.32 * hasard(Math.floor(x(i) / 0.34 + r * 0.37), r + g)),
        // la mousse aime le bas des versants, par plaques ; le haut sèche et grise
        mou: onde(x(i) * 0.8 + r * 1.9, g + 4) * 0.8 - 0.3,
        gris: 0.02 + 0.26 * Math.sin(x(i) * 0.85 - r * 1.7 + g + 9),
      }
    })
    const teinte = (i: number, v: number, f: number): Teinte => {
      const c = C1[i]
      return mele(mele(paille, PLUIE, Math.max(0, Math.min(0.5, c.gris + 0.26 * v)), 1), MOUSSE, Math.max(0, Math.min(0.45, c.mou - v * 0.6)), f * c.botte)
    }
    // chaque rang : [sa part du rang, l'épaisseur, l'éclairement, la matière], du dessous de la lèvre à ce qui file sous le rang d'après
    const coupe: [number, number, number, number][] = r
      ? [[0, 0.005, 0.42, 0.1], [0.02, 0.085, 0.94, 0.16], [0.24, 0.115, 1.12, 0.3], [1, 0.03, 0.62, 0.78]]
      : [[0.3, -dessous / k, 0.3, 0.02], [0.02, -dessous / k - 0.035, 0.46, 0.06], [-0.02, 0.05, 0.86, 0.16], [0.2, 0.125, 1.14, 0.3], [1, 0.03, 0.62, 0.78]]
    const R = coupe.length
    const frange = coupe.map((_, j) => (r ? [1, 0.9, 0.2, 0][j] : [0, 1, 0.85, 0.2, 0][j]))
    const P: V3[][] = coupe.map(([q, e], j) =>
      Array.from({ length: N + 1 }, (_, i0) => {
        const i = o.ferme ? i0 % N : i0
        // la rive aussi est inégale : chaque rang dépasse à sa façon
        const bord = !o.ferme && (i === 0 || i === N) ? ((hasard(r + (i ? 40 : 0), g + 6) - 0.3) * 0.09 * k * (i ? 1 : -1)) / lg : 0
        return s((o.ferme ? i0 : i) / N + bord, v0 + (v1 - v0) * q - (C1[i0].dent * frange[j]) / o.la, e * k * (e > 0.04 ? C1[i0].gonfle : 1))
      }),
    )
    const base = m.n
    for (let j = 0; j < R; j++)
      for (let i = 0; i <= N; i++) {
        const w = o.ferme ? i % N : i
        const du = sub(P[j][o.ferme ? (w + 1) % N : Math.min(N, i + 1)], P[j][o.ferme ? (w + N - 1) % N : Math.max(0, i - 1)])
        const dv = sub(P[Math.min(R - 1, j + 1)][w], P[Math.max(0, j - 1)][w])
        const n = norm(cross(du, dv))
        const v = v0 + (v1 - v0) * Math.max(0, coupe[j][0])
        m.sommet(P[j][i], n, teinte(i, v, coupe[j][2]), (i / N) * lg + r * 0.47, (r + coupe[j][3]) * 0.55, MAT.CHAUME)
      }
    for (let j = 0; j < R - 1; j++)
      for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i
        m.idx.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1)
      }
    // la tranche des bottes, à la rive
    if (!o.ferme)
      for (const [i, vue] of [[0, o.rives?.[0] ?? true], [N, o.rives?.[1] ?? true]] as const) {
        if (!vue) continue
        const n = norm(sub(P[0][i], P[0][i ? i - 1 : 1]))
        const ou = P[1][i ? N : 0]
        const b = [s(i / N, v0, -dessous), s(i / N, v1, -dessous)].map((q, j) => m.sommet([q[0] + (ou[0] - P[1][i ? N - 1 : 1][0]) * 0.1, q[1], q[2] + (ou[2] - P[1][i ? N - 1 : 1][2]) * 0.1], n, mele(o.t, PLUIE, 0.2, 0.4), 0.3 + j * 0.4, 0.1, MAT.CHAUME))
        P.forEach((q, j) => m.sommet(q[i], n, mele(o.t, PLUIE, 0.25, coupe[j][2] * 0.86), coupe[j][0] * 0.4, 0.1 + coupe[j][1], MAT.CHAUME))
        const tri = (a: number, c: number, d: number) => (i ? m.idx.push(a, d, c) : m.idx.push(a, c, d))
        // du pied du rang à sa crête, puis au rang d'après
        for (let j = 0; j < R - 1; j++) tri(b[0], b[1] + 1 + j, b[1] + 2 + j)
        tri(b[0], b[1] + R, b[1])
      }
    // les brins échappés : sans eux la silhouette est taillée au couteau
    const nbr = Math.round((lg / (r ? 0.34 : 0.075)) * (o.brins ?? 1))
    for (let i = 0; i < nbr; i++) {
      const h = i + r * 977
      const u = (i + hasard(h, g + 20) * 1.8) / (nbr + 1)
      const l = ((r ? 0.05 : 0.09) + hasard(h, g + 21) ** 2 * (r ? 0.14 : 0.2)) * k
      const w = (0.006 + hasard(h, g + 22) ** 2 * 0.013) / lg
      const [vp, e] = [v0 + 0.05 / o.la, (r ? 0.09 : 0.02 + hasard(h, g + 23) * 0.08) * k]
      const bout = s(u + ((hasard(h, g + 24) - 0.5) * 0.11) / lg, v0 - l / o.la, e - 0.05 * k)
      const [a, b] = [s(u - w, vp, e + 0.02), s(u + w, vp, e + 0.02)]
      const n = norm(cross(sub(b, a), sub(a, bout)))
      const c = teinte(Math.max(0, Math.min(N, Math.round(u * N))), v0, 0.78 + hasard(h, g + 25) * 0.5)
      const j = m.sommet(bout, n, c, u * lg, 0.06, MAT.CHAUME)
      m.sommet(b, n, c, u * lg + 0.03, 0.2, MAT.CHAUME)
      m.sommet(a, n, c, u * lg, 0.2, MAT.CHAUME)
      m.idx.push(j, j + 1, j + 2)
    }
  }
}

/** le versant d'une cloche : rayon `r` à l'égout, `r1` au sommet, `y0` et `y1` leurs hauteurs ; `carre` l'équarrit en pavillon aux arêtes molles, `creux` la cambre */
export function cloche(x: number, z: number, r: number, r1: number, y0: number, y1: number, o: { carre?: boolean; creux?: number; ez?: number; gauche?: number } = {}): Versant {
  const cr = o.creux ?? 0
  const ny = (r - r1) / Math.hypot(r - r1, y1 - y0)
  const nr = (y1 - y0) / Math.hypot(r - r1, y1 - y0)
  return (u, v, e) => {
    const a = u * 2 * Math.PI
    const [s, c] = [Math.sin(a), Math.cos(a)]
    const q = o.carre ? 1.03 / (Math.abs(s) ** 7 + Math.abs(c) ** 7) ** (1 / 7) : 1 + (o.gauche ?? 0) * onde(a, 3 + r)
    const w = Math.max(0, Math.min(1, v))
    const d = (r + (r1 - r) * v - cr * r * w * (1 - w)) * q + e * nr
    return [x + s * d, y0 + (y1 - y0) * v + e * ny, z + c * d * (o.ez ?? 1)]
  }
}

/**
 * Le faîtage : une selle de paille à cheval sur les deux versants, deux perches de chaque
 * côté, et les jougs de bois croisés qui la pincent. `p` est la pente, `sel` la retombée.
 */
export const selle = (m: Maillage, a: V3, b: V3, pente: number, t: Teinte, o: { k?: number; graine?: number; sel?: number } = {}): void => m.parure(() => faitage(m, a, b, pente, t, o))
function faitage(m: Maillage, a: V3, b: V3, pente: number, t: Teinte, o: { k?: number; graine?: number; sel?: number }): void {
  const k = o.k ?? 1
  const g = o.graine ?? 0
  const sel = (o.sel ?? 0.46) * k
  const h = norm(sub(b, a))
  const l = Math.hypot(...sub(b, a))
  const tr: V3 = [-h[2], 0, h[0]]
  const c = 1 / Math.hypot(1, pente)
  const [cx, sx] = [c, c * pente]
  /** au droit de `w`, à la distance `d` du faîte (signée), `e` au-dessus de la paille */
  const en = (w: number, d: number, e: number): V3 => {
    // le faîte s'est affaissé au milieu, et relève du nez aux deux bouts
    const f = (Math.abs(w / l - 0.5) * 2) ** 2 * 0.07 * k - 0.03 * k + onde(w * 1.3, g) * 0.018
    const s = Math.sign(d)
    const q = Math.abs(d)
    return [a[0] + h[0] * w + tr[0] * s * (q * cx + e * sx), a[1] - q * sx + e * cx + f, a[2] + h[2] * w + tr[2] * s * (q * cx + e * sx)]
  }
  const N = Math.max(4, Math.round(l / 0.14))
  const dent = (i: number, s: number) => (onde(i * 0.31 + s, g + 2) * 0.05 + (hasard(i + (s > 0 ? 500 : 0), g + 31) - 0.4) * 0.12) * k
  const coupe = [[-1, 0.07, 0.4], [-0.97, 0.17, 0.98], [-0.5, 0.21, 1.06], [-0.13, 0.27, 0.96], [0.13, 0.27, 0.96], [0.5, 0.21, 1.06], [0.97, 0.17, 0.98], [1, 0.07, 0.4]] as const
  const P = coupe.map(([d, e]) =>
    Array.from({ length: N + 1 }, (_, i) => {
      const fr = Math.abs(d) > 0.9 ? dent(i, d) : 0
      const bout = (i === 0 ? -0.05 : i === N ? 0.05 : 0) * k
      return en((i / N) * l + bout, d * sel + Math.sign(d) * fr, e * k)
    }),
  )
  const base = m.n
  for (let j = 0; j < 8; j++)
    for (let i = 0; i <= N; i++) {
      const n = norm(cross(sub(P[Math.max(0, j - 1)][i], P[Math.min(7, j + 1)][i]), sub(P[j][Math.max(0, i - 1)], P[j][Math.min(N, i + 1)])))
      const f = coupe[j][2] * (0.84 + 0.3 * hasard(Math.floor(i / 2.4), g + 33 + (j > 3 ? 1 : 0)))
      m.sommet(P[j][i], n, mele(t, PLUIE, 0.3 + 0.2 * onde(i * 0.4, g), f), (i / N) * l, (j < 4 ? 0.08 + j * 0.12 : 0.08 + (7 - j) * 0.12) + 0.55, MAT.CHAUME)
    }
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < N; i++) {
      const q = base + j * (N + 1) + i
      m.idx.push(q, q + N + 1, q + N + 2, q, q + N + 2, q + 1)
    }
  // les deux bouts, tranchés
  for (const i of [0, N]) {
    const n: V3 = i ? h : [-h[0], -h[1], -h[2]]
    const o0 = m.sommet(en((i / N) * l, 0, -0.1 * k), n, mele(t, PLUIE, 0.2, 0.5), 0.3, 0.1, MAT.CHAUME)
    P.forEach((q, j) => m.sommet(q[i], n, mele(t, PLUIE, 0.25, coupe[j][2] * 0.78), j * 0.06, 0.2, MAT.CHAUME))
    for (let j = 0; j < 7; j++) i ? m.idx.push(o0, o0 + 1 + j, o0 + 2 + j) : m.idx.push(o0, o0 + 2 + j, o0 + 1 + j)
  }
  // les perches, torses, et les jougs croisés
  const bois = (i: number): Teinte => mele(C.boisSombre, [128, 112, 92], hasard(i, g + 40) * 0.55, 0.92 + hasard(i, g + 41) * 0.3)
  for (const s of [-1, 1]) {
    const M = Math.max(3, Math.round(l / 0.7))
    boyau(m, Array.from({ length: M + 1 }, (_, i) => [...en((i / M) * (l + 0.3 * k) - 0.15 * k, s * (sel * 0.62 + (hasard(i, g + 42 + s) - 0.5) * 0.05), 0.225 * k), (0.034 - 0.008 * Math.abs(i / M - 0.4)) * k] as [number, number, number, number]), MAT.BOIS, () => bois(s + 3), 5)
  }
  const J = Math.max(2, Math.round(l / (0.78 * k)))
  for (let i = 0; i < J; i++) {
    const w = ((i + 0.5) / J) * l + (hasard(i, g + 43) - 0.5) * 0.12
    for (const s of [-1, 1]) {
      const dx = s * 0.05 * k
      const bas = en(w + dx * 2.2, s * sel * (0.9 + hasard(i, g + 44 + s) * 0.18), 0.25 * k)
      const cime = en(w - dx, s * 0.02, 0.26 * k)
      const f = (0.2 + hasard(i, g + 46 + s) * 0.16) * k
      const d = norm(sub(cime, bas))
      boyau(m, [[...bas, 0.026 * k], [...cime, 0.028 * k], [cime[0] + d[0] * f, cime[1] + d[1] * f + 0.02, cime[2] + d[2] * f, 0.02 * k]], MAT.BOIS, () => bois(i * 2 + s), 5)
    }
    // la corde qui les tient
    const q = en(w, 0, 0.21 * k)
    const A = Array.from({ length: 7 }, (_, j): [number, number, number, number] => {
      const v = (j / 6) * 2 * Math.PI
      return [q[0] + h[0] * Math.cos(v) * 0.05 * k + tr[0] * Math.sin(v) * 0.052 * k, q[1] + 0.02 + Math.sin(v * 2) * 0.012, q[2] + h[2] * Math.cos(v) * 0.05 * k + tr[2] * Math.sin(v) * 0.052 * k, 0.017 * k]
    })
    boyau(m, A, MAT.CHAUME, (j) => mele([190, 164, 116], PLUIE, 0.1, j % 2 ? 0.8 : 1), 4)
  }
}

/** le bouquet qui coiffe une cloche ou un pavillon : la dernière gerbe, serrée par deux tours de corde, ses épis au vent */
export function bouquet(m: Maillage, x: number, y: number, z: number, r: number, t: Teinte, graine = 0, k = 1): void {
  const N = 12
  const coupe: [number, number, number][] = [[r * 1.5, -0.2 * k, 0.5], [r * 1.42, -0.1 * k, 1.05], [r * 0.95, 0.06 * k, 0.95], [r * 0.62, 0.17 * k, 0.6], [r * 0.95, 0.32 * k, 1.05], [r * 0.6, 0.3 * k, 0.5]]
  const base = m.n
  const p = (j: number, i: number): V3 => {
    const w = i % N
    const a = (w / N) * 2 * Math.PI
    const [q, h] = coupe[j]
    const e = j === 0 ? (hasard(w, graine + 50) - 0.4) * 0.12 : j >= 4 ? (hasard(w, graine + 51) - 0.3) * 0.16 : 0
    return [x + Math.sin(a) * q, y + h + e * k * (j ? 1 : -1), z + Math.cos(a) * q]
  }
  for (let j = 0; j < coupe.length; j++)
    for (let i = 0; i <= N; i++) {
      const n = norm(cross(sub(p(j, i + 1), p(j, i + N - 1)), sub(p(Math.min(5, j + 1), i), p(Math.max(0, j - 1), i))))
      m.sommet(p(j, i), n, mele(t, PLUIE, 0.25, coupe[j][2] * (0.86 + hasard(i % N, graine + 52) * 0.28)), (i / N) * r * 6, 0.1 + j * 0.08, MAT.CHAUME)
    }
  for (let j = 0; j < coupe.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const q = base + j * (N + 1) + i
      m.idx.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1)
    }
  for (const h of [0.15, 0.2]) boyau(m, Array.from({ length: 10 }, (_, i): [number, number, number, number] => [x + Math.sin(i * 0.698) * r * 0.7, y + h * k + (i % 2) * 0.006, z + Math.cos(i * 0.698) * r * 0.7, 0.022 * k]), MAT.CHAUME, (i) => mele([176, 146, 98], PLUIE, 0.1, i % 2 ? 0.75 : 0.95), 4)
}

/** un versant plat : l'égout de `a` à `b`, le faîte de `d` à `c` */
export function rampant(a: V3, b: V3, c: V3, d: V3): Versant {
  const n = norm(cross(sub(b, a), sub(d, a)))
  return (u, v, e) => [0, 1, 2].map((i) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v + n[i] * e) as unknown as V3
}

/** un toit à une seule pente, à poser sur son lattis (l'ombre, c'est lui) : ses rangs, et la botte repliée qui ferme le haut */
export function auvent(m: Maillage, a: V3, b: V3, c: V3, d: V3, t: Teinte, o: { graine?: number; k?: number; dessous?: number } = {}): void {
  const lg = Math.hypot(...sub(b, a))
  const la = Math.hypot(...sub(d, a))
  const k = o.k ?? Math.min(0.9, 0.4 + la * 0.25)
  const g = o.graine ?? a[0] * 3.1 + a[2] * 5.7 + lg
  lits(m, rampant(a, b, c, d), { lg, la, t, graine: g, k, dessous: o.dessous ?? 0.14 })
  const p = (d[1] - a[1]) / Math.max(0.05, Math.hypot(d[0] - a[0], d[2] - a[2]))
  selle(m, d, c, Math.max(0.3, p), t, { k: k * 0.72, graine: g + 1, sel: 0.4 })
}

/** le toit d'une case ronde, de l'égout (rayon `r`, hauteur `y0`) à la pointe `y1` */
export function coiffe(m: Maillage, x: number, z: number, r: number, y0: number, y1: number, t: Teinte, o: { graine?: number; k?: number; creux?: number; dessous?: number; haut?: number; r1?: number; bouquet?: number; pas?: number } = {}): void {
  const la = Math.hypot(r, y1 - y0)
  const g = o.graine ?? r * 7.3 + x + z
  const r1 = o.r1 ?? 0.06
  lits(m, cloche(x, z, r, r1, y0, y1, { creux: o.creux ?? 0.1, gauche: 0.025 }), { lg: 2 * Math.PI * r, la, t, graine: g, ferme: true, part: (v) => 1 - v * (1 - r1 / r), k: o.k ?? Math.min(1, 0.45 + la * 0.25), dessous: o.dessous ?? 0.14, haut: o.haut ?? 1 - 0.14 / la, pas: o.pas ?? 0.12 })
  if (o.bouquet !== 0) bouquet(m, x, y1 + 0.02, z, o.bouquet ?? 0.15, t, g)
}
