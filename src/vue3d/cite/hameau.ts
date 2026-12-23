import { auvent, cloche, lits, type Versant } from '../chaume'
import { C, hasard, MAT, type Maillage, type Teinte } from '../maillage'
import { norm, type V3 } from '../maths'
import { bloc } from '../plantes'
import { type Atelier, meler, nuancer, P, PI, cos, sin } from './commun'
import { botte, bucrane, guirlande, rosace } from './ornements'
import { ecu } from './statuaire'
import { AUBIER, brelage, bribes, cheville, CORDE, doux, eclat, ECORCE, fil, flou, FRAIS, madrier, nappe, SUIE, talus, tourner } from './traces'

/*
 * ═══════════════════════════ LE HAMEAU ET LE BOURG ═══════════════════════════
 *
 * Les deux premiers âges de la ville. Rien n'y est d'équerre : les bois sont ceux
 * qu'on a trouvés, la terre celle qu'on avait sous les pieds, et chaque printemps
 * on répare. Humble n'est pas pauvre en travail : tout ce qui tient ici tient par
 * une ligature, une entaille ou un pieu, et c'est cela qu'on montre.
 *
 * Ce module tire dans ses propres graines (`Atelier.apart`) : enrichir une case ne
 * déplace pas l'étal d'à côté.
 */

export const TERRE: Teinte = [186, 156, 116]
const BOUE: Teinte = [104, 80, 56]
const CLAIR: Teinte = [218, 198, 160]
const PEAU: Teinte = [138, 98, 64]
const POIL: Teinte = [176, 142, 100]
const OS: Teinte = [222, 210, 184]
export const OSIER: Teinte = [150, 118, 74]

/** un bois tel qu'il a poussé : jamais droit, plus fort au pied, l'écorce par places */
export function tors(m: Maillage, a: V3, b: V3, r: number, t: Teinte, o: { g?: number; jeu?: number; r2?: number; seg?: number; bouts?: boolean } = {}): void {
  const g = o.g ?? a[0] * 3.1 + a[2] * 7.7 + b[1] * 2.3 + b[0]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const n = Math.max(2, Math.min(7, Math.round(l / 0.4)))
  const jeu = (o.jeu ?? 0.03) * Math.min(1.6, l)
  const r2 = o.r2 ?? r * 0.8
  const p = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n
    const e = sin(u * PI) * jeu
    return [a[0] + (b[0] - a[0]) * u + flou(u * 3.1, g, 1) * e, a[1] + (b[1] - a[1]) * u + flou(u * 2.7, g, 5) * e * 0.4, a[2] + (b[2] - a[2]) * u + flou(u * 3.7, g, 9) * e, (r + (r2 - r) * u) * (1 + (hasard(i, g) - 0.5) * 0.14)]
  })
  fil(m, p, MAT.BOIS, (k, s) => meler(nuancer(t, 0.84 + hasard(k * 7 + s, g) * 0.3), ECORCE, hasard(k * 3 + (s >> 1), g + 5) > 0.68 ? 0.6 : 0), o.seg ?? 6, { rug: (k, s) => flou(s * 1.9, k * 2.1, g) * 0.12, bouts: o.bouts ?? true })
}
/** deux tours de corde autour d'un bois, le minimum pour qu'on y croie */
export function lien(m: Maillage, c: V3, d: V3, r: number, t: Teinte = CORDE): void {
  brelage(m, c, d, r, 2, 0.034, t)
}
/** une peau : jamais rectangulaire, plus claire au ventre, sombre le long de l'échine ; `q` : ses quatre coins, bas gauche d'abord */
export function peau(m: Maillage, q: readonly [V3, V3, V3, V3], t: Teinte, o: { g?: number; pli?: number; nu?: number; nv?: number; dos?: boolean } = {}): void {
  const g = o.g ?? q[0][0] * 3 + q[2][1] * 5
  const pli = o.pli ?? 0.03
  const [nu, nv] = [o.nu ?? 8, o.nv ?? 7]
  // le contour se creuse entre les pattes : on tire les bords vers le milieu
  const p = (u: number, v: number): V3 => {
    const bu = 0.075 * sin(v * PI) ** 2 - 0.05 * sin(v * PI * 3) ** 2
    const bv = 0.06 * sin(u * PI) ** 2
    const [x, y] = [u + (0.5 - u) * 2 * bu * (Math.abs(u - 0.5) * 2) ** 2, v + (0.5 - v) * 2 * bv * (Math.abs(v - 0.5) * 2) ** 2]
    const e = pli * (sin(u * 11 + g + v * 2) * 0.6 + flou(u * 4, v * 3, g) * 0.8)
    const c = (k: 0 | 1 | 2) => (q[0][k] * (1 - x) + q[1][k] * x) * (1 - y) + (q[3][k] * (1 - x) + q[2][k] * x) * y
    const n = norm([(q[1][1] - q[0][1]) * (q[3][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[3][1] - q[0][1]), (q[1][2] - q[0][2]) * (q[3][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[3][2] - q[0][2]), (q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])])
    return [c(0) + n[0] * e, c(1) + n[1] * e, c(2) + n[2] * e]
  }
  const base = m.n
  const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2])
  const h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2])
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [u, v] = [i / nu, j / nv]
      const [a, b, c, d] = [p(u + 0.03, v), p(u - 0.03, v), p(u, v + 0.03), p(u, v - 0.03)]
      const [x, y] = [[a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]]
      const n = norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]])
      const echine = Math.exp(-(((u - 0.5) / 0.13) ** 2))
      const bord = Math.max(0, Math.abs(u - 0.5) * 2 - 0.72) / 0.28 + Math.max(0, Math.abs(v - 0.5) * 2 - 0.8) / 0.2
      m.sommet(p(u, v), n, nuancer(meler(meler(t, nuancer(t, 0.55), echine * 0.75), POIL, Math.min(1, bord) * 0.55), 0.92 + flou(u * 7, v * 6, g) * 0.14), u * w, v * h, MAT.TISSU)
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = base + j * (nu + 1) + i
      m.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
    }
}

/** le mur d'une case : de quoi le tourner, le crever, l'éclabousser */
interface Paroi {
  /** rayon au point (angle, hauteur) */
  r: (b: number, y: number) => number
  t: (b: number, y: number) => Teinte
}
function paroi(a: Atelier, o: Paroi, b0: number, b1: number, h: number, trous: [b: number, y: number, db: number, dy: number][]): void {
  const { m } = a
  const g = o.r(0.3, 0.4) * 17
  const nb = Math.max(8, Math.round((b1 - b0) * o.r(PI, h / 2) / 0.2))
  const Y = [-0.08, 0.1, 0.26, 0.46, 0.68, 0.9, 1.12, h - 0.2, h + 0.06]
  const dans = (i: number, j: number) => {
    const [b, y] = [b0 + ((i + 0.5) / nb) * (b1 - b0), (Y[j] + Y[j + 1]) / 2]
    return trous.some(([tb, ty, db, dy]) => ((b - tb) / db) ** 2 + ((y - ty) / dy) ** 2 < 1)
  }
  /** au bord d'un trou, la croûte s'est cassée où elle a voulu */
  const casse = (i: number, j: number) => {
    let k = 0
    for (const [x, y] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (i + x >= 0 && i + x < nb && j + y >= 0 && j + y < Y.length - 1 && dans(i + x, j + y)) k++
    return k > 0 && k < 4
  }
  const p = (i: number, j: number, e = 0): V3 => {
    let [b, y] = [b0 + (i / nb) * (b1 - b0), Y[j]]
    if (casse(i, j)) {
      b += (hasard(i * 3 + j, g) - 0.5) * 0.11
      y += (hasard(i + j * 5, g + 2) - 0.5) * 0.13
    }
    const r = o.r(b, y) - e
    return [sin(b) * r, y, cos(b) * r]
  }
  const base = m.n
  for (let j = 0; j < Y.length; j++)
    for (let i = 0; i <= nb; i++) {
      const [a, b, c, d] = [p(Math.min(nb, i + 1), j), p(Math.max(0, i - 1), j), p(i, Math.min(Y.length - 1, j + 1)), p(i, Math.max(0, j - 1))]
      const [x, y] = [[a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]]
      const q = p(i, j)
      const an = Math.atan2(q[0], q[2])
      m.sommet(q, norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]), nuancer(o.t(an < 0 ? an + 2 * PI : an, q[1]), casse(i, j) ? 1.12 : 1), (i / nb) * (b1 - b0) * o.r(PI, 0.6), q[1], MAT.ENDUIT)
    }
  for (let j = 0; j < Y.length - 1; j++)
    for (let i = 0; i < nb; i++) {
      const k = base + j * (nb + 1) + i
      if (!dans(i, j)) {
        m.idx.push(k, k + 1, k + nb + 2, k, k + nb + 2, k + nb + 1)
        continue
      }
      // la tranche de la croûte, là où le voisin tient encore
      for (const [x, y, u, v] of [[-1, 0, [0, 1], [0, 0]], [1, 0, [1, 0], [1, 1]], [0, -1, [0, 0], [1, 0]], [0, 1, [1, 1], [0, 1]]] as const) {
        const [ni, nj] = [i + x, j + y]
        if (ni < 0 || nj < 0 || ni >= nb || nj >= Y.length - 1 || dans(ni, nj)) continue
        const [A, B] = [p(i + u[0], j + u[1]), p(i + v[0], j + v[1])]
        const [A2, B2] = [p(i + u[0], j + u[1], 0.075), p(i + v[0], j + v[1], 0.075)]
        m.quad(A, B, B2, A2, MAT.ENDUIT, nuancer(CLAIR, y > 0 ? 0.62 : 0.95))
      }
    }
  // sous la croûte, le noir de la paroi ; de près, les claies tressées sur leurs montants
  for (const [b, y, db, dy] of trous) {
    const at = (u: number, v: number, e: number): V3 => {
      const r = o.r(b + u * db, y) - e
      return [sin(b + u * db) * r, y + v * dy, cos(b + u * db) * r]
    }
    const k = 1.35
    for (let i = 0; i < 3; i++) {
      const [u0, u1] = [((i / 3) * 2 - 1) * k, (((i + 1) / 3) * 2 - 1) * k]
      m.quad(at(u0, -k, 0.1), at(u1, -k, 0.1), at(u1, k, 0.1), at(u0, k, 0.1), MAT.UNI, [52, 38, 27])
    }
    a.fin(({ m }) => {
    const nm = Math.max(2, Math.round((db * 2 * o.r(b, y)) / 0.17))
    for (let i = 0; i <= nm; i++) fil(m, [-k, 0, k].map((v) => [...at((i / nm) * 2.2 - 1.1 + v * 0.04, v, 0.062), 0.017]), MAT.BOIS, nuancer(ECORCE, 0.9 + hasard(i, g) * 0.4), 4)
    const nr = Math.round((dy * 2 * k) / 0.052)
    for (let j = 0; j < nr; j++) {
      const v = ((j + 0.5) / nr) * 2 * k - k
      fil(m, Array.from({ length: nm * 2 + 1 }, (_, i) => [...at((i / (nm * 2)) * 2.5 - 1.25, v + (hasard(j, g) - 0.5) * 0.06, 0.062 + ((i >> 1) + j) % 2 * 0.026 - 0.013), 0.018]), MAT.BOIS, nuancer(OSIER, 0.75 + hasard(j, g + 3) * 0.5), 4)
    }
    })
  }
}

/** le pan de sol, de pénombre et de braise qu'on devine par une porte entrouverte */
function dedans(a: Atelier, z: number, l: number, h: number): void {
  const { m } = a
  const f = z - 0.5
  m.quad([-l, 0, f], [l, 0, f], [l, h, f], [-l, h, f], MAT.UNI, [30, 21, 15])
  for (const s of [-1, 1]) m.quad(...((s > 0 ? [[l, 0, f], [l * 0.9, 0, z], [l * 0.9, h, z], [l, h, f]] : [[-l * 0.9, 0, z], [-l, 0, f], [-l, h, f], [-l * 0.9, h, z]]).map((p) => (s > 0 ? p : p)) as [V3, V3, V3, V3]), MAT.UNI, [58, 42, 30])
  m.quad([-l, 0.012, z + 0.02], [l, 0.012, z + 0.02], [l, 0.012, f], [-l, 0.012, f], MAT.UNI, [88, 66, 44])
  // le foyer couvre sous sa cendre : une lueur, pas une lampe
  m.quad([-l * 0.7, 0.02, f + 0.012], [l * 0.5, 0.02, f + 0.012], [l * 0.3, 0.34, f + 0.012], [-l * 0.5, 0.34, f + 0.012], MAT.UNI, [96, 48, 20])
  a.flamme(-0.06, 0.02, f + 0.1, 0.2, 0)
}

/** la porte de planches mal jointes, ouverte de `u` sur ses gonds de cuir ; pivot à gauche */
function vantail(m: Maillage, w: number, h: number, t: Teinte, g: number): void {
  const nb = 4
  for (let i = 0; i < nb; i++) {
    const [x0, x1] = [(i / nb) * w + 0.008, ((i + 1) / nb) * w - 0.008]
    const [y0, y1] = [0.05 + hasard(i, g) * 0.05, h - hasard(i, g + 1) * 0.07]
    madrier(m, [(x0 + x1) / 2, y0, 0], [(x0 + x1) / 2 + (hasard(i, g + 2) - 0.5) * 0.02, y1, 0], x1 - x0, 0.045, nuancer(t, 0.8 + hasard(i, g + 3) * 0.4), { haut: [0, 0, 1], ch: 0.01 })
  }
  for (const y of [h * 0.2, h * 0.74]) {
    for (const s of [-1, 1]) madrier(m, [0.02, y, s * 0.04], [w - 0.03, y + 0.03, s * 0.04], 0.09, 0.035, nuancer(t, 0.72), { haut: [0, 1, 0] })
    for (let i = 0; i < nb; i++) cheville(m, [((i + 0.5) / nb) * w, y + 0.02, 0.058], [0, 0, 1], 0.014, 0.014)
    m.boite(-0.02, y - 0.03, 0.03, 0.12, 0.08, 0.03, MAT.UNI, [74, 48, 30])
  }
}

export interface Case {
  /** la grande case où l'on tient conseil : fronton de cornes, montants peints */
  conseil?: boolean
  /** ce qui tient sa paille : 0 le filet lesté, 1 les perches serrées, 2 les perches rares ; sans quoi l'endroit décide */
  genre?: 0 | 1 | 2
}
/** la case ronde : des claies entre des pieux, de la terre et de la paille, une cloche de chaume ; l'entrée est en +Z */
export function hutte(a: Atelier, r: number, h = 1.55, t: Teinte = P.terre, o: Case = {}): void {
  const { m } = a
  // la frange d'autrefois tirait deux nombres par mèche ; ce qui suit dans le quartier est semé d'après eux
  for (let i = Math.round((r + 0.45) * 46) * 2; i > 0; i--) m.rnd()
  const [gx, , gz] = m.monde([0, 0, 0])
  const g = (Math.abs(Math.round(gx * 31.7 + gz * 17.3)) % 89) + 1
  a.apart(g * 13 + 5, (R) => {
    const genre = o.genre ?? g % 3
    const terre = meler(t, TERRE, 0.72)
    const bw = 0.42 / r
    const mur: Paroi = {
      r: (b, y) => r * (1 + 0.02 * flou(b * 1.3, 0.4, g)) + 0.045 * sin((PI * Math.max(0, y)) / h) + 0.022 * flou(b * 5, y * 3, g + 2) + 0.05 * doux(0.3, 0, y),
      t: (b, y) => {
        const q = flou(b * r * 1.6, y * 1.7, g + 4)
        let c = meler(terre, CLAIR, doux(0.02, 0.2, q) * 0.72)
        c = meler(c, nuancer(terre, 0.76), doux(-0.3, -0.5, q) * 0.5)
        c = meler(c, BOUE, doux(0.5 + 0.16 * flou(b * 6, 1, g), 0.05, y) * 0.8)
        // on touche les montants en entrant, et la fumée sort par où elle peut
        const porte = doux(bw + 0.4, bw, Math.min(b, 2 * PI - b))
        c = meler(c, SUIE, porte * 0.28 * doux(0.4, 1, y))
        return nuancer(c, 1 - 0.38 * doux(h - 0.36, h - 0.02, y))
      },
    }
    // l'enduit est tombé en deux endroits, jamais les mêmes d'une case à l'autre
    const trous: [number, number, number, number][] = [
      [0.95 + (g % 5) * 0.09, 0.82, 0.3 / r, 0.3],
      [5.05 + (g % 4) * 0.13, 0.62, 0.36 / r, 0.24],
      [2.7 + (g % 7) * 0.2, 0.9, 0.34 / r, 0.28],
    ]
    const f0 = m.fil
    m.fil = 7
    paroi(a, mur, bw, 2 * PI - bw, h, trous)
    for (const s of [-1, 1]) {
      // l'épaisseur du mur à la porte
      const [x, z, x2, z2] = [s * sin(bw) * mur.r(bw, 0.7), cos(bw) * mur.r(bw, 0.7), s * sin(bw) * (r - 0.2), cos(bw) * (r - 0.2)]
      const q: [V3, V3, V3, V3] = [[x, 0, z], [x2, 0, z2], [x2, h, z2], [x, h, z]]
      if (s > 0) m.quad(q[1], q[0], q[3], q[2], MAT.ENDUIT, nuancer(terre, 0.7))
      else m.quad(q[0], q[1], q[2], q[3], MAT.ENDUIT, nuancer(terre, 0.7))
    }
    m.fil = f0
    dedans(a, r - 0.12, 0.42, h)
    // les pieux de l'armature affleurent la terre qui les a recouverts
    const nb = Math.round((2 * PI * r) / 0.66)
    const pieux: number[] = []
    m.parure(() => { for (let i = 0; i < nb; i++) {
      const b = bw + 0.2 / r + ((i + 0.5 * R()) / (nb - 0.5)) * (2 * PI - 2 * bw - 0.4 / r)
      if (b > 2 * PI - bw - 0.1) continue
      pieux.push(b)
      const e = (R() - 0.5) * 0.09
      const at = (y: number, k: number): V3 => [sin(b + e * k) * (mur.r(b, y) + 0.012), y, cos(b + e * k) * (mur.r(b, y) + 0.012)]
      tors(m, at(-0.12, -1), at(h + 0.1, 1), 0.052 + R() * 0.02, meler(C.bois, P.boisGris, R() * 0.8), { jeu: 0.02, g: g + i * 3.3, seg: 6 })
    } })
    // la sablière et la lisse : des gaules ployées, liées à chaque pieu
    const cercle = (y: number, k: number, ep: number, b0: number, b1: number, c: Teinte) =>
      fil(m, Array.from({ length: Math.round((b1 - b0) / 0.3) + 1 }, (_, i, l = Math.round((b1 - b0) / 0.3)) => {
        const b = b0 + (i / l) * (b1 - b0)
        const q = mur.r(b, y) + k + 0.012 * flou(b * 3, y, g)
        return [sin(b) * q, y + 0.03 * flou(b * 1.7, y * 3, g + 7), cos(b) * q, ep]
      }), MAT.BOIS, (k2) => nuancer(c, 0.86 + hasard(k2, g) * 0.28), 5)
    m.parure(() => {
      cercle(h - 0.09, 0.055, 0.042, bw, 2 * PI - bw, C.boisSombre)
      cercle(0.76, 0.045, 0.024, bw + 0.05, 2 * PI - bw - 0.05, C.bois)
    })
    a.fin(({ m }) => { for (const b of pieux) for (const [y, e] of [[h - 0.09, 0.105], [0.76, 0.085]]) lien(m, [sin(b) * (mur.r(b, y) + 0.03), y, cos(b) * (mur.r(b, y) + 0.03)], [cos(b) * 0.4, 1, -sin(b) * 0.4], e) })
    // le rang de pierres qui garde le pied du mur de la pluie
    m.parure(() => { for (let b = bw + 0.18; b < 2 * PI - bw - 0.1; b += (0.24 + R() * 0.12) / r) {
      const [q, k] = [mur.r(b, 0) + 0.07 + R() * 0.05, 0.12 + R() * 0.075]
      eclat(m, R, sin(b) * q, 0.0, cos(b) * q, k, MAT.ROCHE, nuancer(meler(C.pierre, C.pierreClaire, R()), 0.8 + R() * 0.3), k * 0.8, 0.62)
    } })

    // l'huisserie : deux forts montants, un linteau entaillé au couteau et frotté d'ocre
    const zp = r + 0.05
    for (const s of [-1, 1]) {
      tors(m, [s * 0.45, -0.12, zp], [s * 0.42, h + 0.02, zp - 0.01], 0.075, meler(C.boisSombre, C.bois, 0.35), { jeu: 0.018, r2: 0.066, g: g + s, seg: 7 })
      lien(m, [s * 0.43, h - 0.1, zp + 0.02], [0.2, 1, 0], 0.095)
    }
    const yl = h - 0.02
    madrier(m, [-0.7, yl - 0.02, zp + 0.05], [0.7, yl + 0.035, zp + 0.05], 0.13, 0.15, meler(C.bois, AUBIER, 0.35), { haut: [0, 1, 0], ch: 0.03 })
    for (let i = 0; i < 9; i++) {
      const [x, c] = [-0.52 + i * 0.13, [P.rouge, C.creme, P.ocre][i % 3]]
      const y = yl - 0.02 + (x + 0.7) * 0.039
      const k = m.sommet([x - 0.05, y - 0.05, zp + 0.118], [0, 0, 1], c, 0, 0, MAT.UNI)
      m.sommet([x + 0.05, y - 0.05, zp + 0.118], [0, 0, 1], c, 0.1, 0, MAT.UNI)
      m.sommet([x, y + 0.05, zp + 0.118], [0, 0, 1], c, 0.05, 0.1, MAT.UNI)
      m.idx.push(k, k + 1, k + 2)
    }
    // le seuil : une dalle creusée par les pieds
    bloc(m, 0, -0.03, r + 0.26, 0.46, 0.1, [158, 148, 126])
    if (genre === 1 && !o.conseil) a.dans(-0.38, 0, zp + 0.03, -0.95, () => vantail(m, 0.74, h - 0.12, C.bois, g))
    else {
      // la peau, pendue à sa tringle et relevée d'un côté par une lanière
      tors(m, [-0.48, h - 0.13, zp + 0.13], [0.48, h - 0.11, zp + 0.13], 0.018, C.bois, { seg: 5, jeu: 0.01 })
      peau(m, [[-0.42, 0.07, zp + 0.09], [0.05, 0.3, zp + 0.2], [0.38, h - 0.13, zp + 0.13], [-0.42, h - 0.13, zp + 0.13]], ([PEAU, [120, 84, 58], [156, 118, 78]] as Teinte[])[genre], { g, pli: 0.035 })
      for (let i = 0; i < 6; i++) lien(m, [-0.38 + i * 0.145, h - 0.13, zp + 0.13], [1, 0, 0], 0.024, nuancer(CORDE, 0.8))
    }

    // ── le toit ──
    const [Re, y0, y1] = [r + 0.54, h - 0.2, h + r * 1.05 + 0.12]
    const la = Math.hypot(Re, y1 - y0)
    const haut = 1 - 0.36 / la
    const cl = cloche(0, 0, Re, 0.1, y0, y1, { creux: 0.09, gauche: 0.03 })
    // l'égout se relève au-dessus de la porte, comme un sourcil
    const s: Versant = (u, v, e) => {
      const w = Math.min(u, 1 - u) * 2 * PI
      const p = cl(u, v, e)
      return [p[0], p[1] + 0.2 * Math.exp(-((w / (0.62 / r)) ** 2)) * Math.max(0, 1 - v * 1.6) ** 2, p[2]]
    }
    const paille = meler(P.chaume, ([[196, 164, 104], [168, 150, 116], [186, 146, 84]] as Teinte[])[g % 3], 0.5)
    m.tour(0, y0 + 0.02, 0, [[Re - 0.1, 0], [0.12, y1 - y0 - 0.06]], 20, MAT.CHAUME, nuancer(paille, 0.55))
    lits(m, s, { lg: 2 * PI * Re, la, t: paille, graine: g, ferme: true, part: (v) => 1 - v * 0.95, k: 1, dessous: 0.14, haut, pas: 0.12 })
    // sous l'égout, les chevrons et l'envers sombre de la paille
    const N = 24
    for (let i = 0; i < N; i++) {
      const [b, c] = [(i / N) * 2 * PI, ((i + 1) / N) * 2 * PI]
      const [p, q] = [s(i / N, 0.03, -0.12), s((i + 1) / N, 0.03, -0.12)]
      m.quad(q, p, [sin(b) * (r - 0.02), h + 0.12, cos(b) * (r - 0.02)], [sin(c) * (r - 0.02), h + 0.12, cos(c) * (r - 0.02)], MAT.CHAUME, nuancer(paille, 0.38))
    }
    for (let i = 0; i < pieux.length; i++) {
      const b = pieux[i] + 0.12
      const p = s(b / 2 / PI, -0.015, -0.17)
      tors(m, [sin(b) * (r - 0.05), h + 0.06, cos(b) * (r - 0.05)], p, 0.036, C.boisSombre, { jeu: 0.008, seg: 5 })
    }
    // ce qui tient la paille contre le vent change d'une case à l'autre
    const sur = (b: number, v: number, e: number): [number, number, number] => s(((b % (2 * PI)) + 2 * PI) % (2 * PI) / (2 * PI), v, e) as [number, number, number]
    const serrer = () => { if (genre === 0) {
      // un filet de cordes lesté de pierres
      const M = 9
      for (let i = 0; i < M; i++) {
        const b = (i + 0.5) * ((2 * PI) / M)
        fil(m, [0.8, 0.6, 0.4, 0.2, 0.03, -0.03].map((v, k) => [...sur(b + (k % 2 ? 0.05 : -0.05), v, 0.16), 0.02]), MAT.CHAUME, (k) => nuancer(CORDE, k % 2 ? 0.8 : 1), 4)
        const p = sur(b, -0.03, 0.14)
        fil(m, [[...p, 0.018], [p[0] * 1.01, p[1] - 0.2, p[2] * 1.01, 0.018]], MAT.CHAUME, CORDE, 4)
        // un galet de rivière, plus haut que large, pris dans la boucle de la corde : on le frôle en passant sous l'avancée
        const [q, h] = [0.038 + R() * 0.01, 0.058 + R() * 0.014]
        const [cx, cy, cz] = [p[0] * 1.01, p[1] - 0.2 - h, p[2] * 1.01]
        m.sphere(cx, cy, cz, q, MAT.ROCHE, nuancer(meler([128, 126, 122], C.pierreSombre, R()), 0.6 + R() * 0.24), 12, h)
        // la corde passe dessous et fait un tour par le milieu ; en cerceau de face, on croirait une poêle
        const de = (l: number, w: number): [number, number, number, number] => [cx + sin(w) * sin(l) * (q + 0.003), cy + cos(w) * (h + 0.003), cz + sin(w) * cos(l) * (q + 0.003), 0.007]
        const l = Math.atan2(p[0], p[2]) + 0.35
        fil(m, Array.from({ length: 13 }, (_, k) => de(l, (k / 12) * 2 * PI)), MAT.CHAUME, CORDE, 4)
        fil(m, Array.from({ length: 13 }, (_, k) => de((k / 12) * 2 * PI, 1.45 + 0.12 * sin((k / 12) * 2 * PI))), MAT.CHAUME, nuancer(CORDE, 0.85), 4)
      }
      for (const v of [0.3, 0.58]) fil(m, Array.from({ length: 28 }, (_, i) => [...sur((i / 27) * 2 * PI, v + (i % 2) * 0.012, 0.17), 0.02]), MAT.CHAUME, (k) => nuancer(CORDE, k % 2 ? 0.8 : 1), 4)
    } else {
      // des perches couchées dans la pente, serrées par des harts d'osier
      const M = genre === 1 ? 10 : 7
      for (let i = 0; i < M; i++) {
        const b = i * ((2 * PI) / M) + 0.22
        const [v0, v1] = [0.12 + R() * 0.08, 0.86]
        const L = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => sur(b + (k - 0.5) * 0.12 + 0.03 * flou(k * 3, i, g), v0 + (v1 - v0) * k, 0.12))
        fil(m, L.map((p, k) => [...p, 0.03 - k * 0.002]), MAT.BOIS, (k) => nuancer(meler(C.bois, P.boisGris, hasard(i, g)), 0.8 + hasard(i + k, g) * 0.3), 5, { bouts: true })
      }
      for (const v of genre === 1 ? [0.34, 0.62] : [0.48]) fil(m, Array.from({ length: 26 }, (_, i) => [...sur((i / 25) * 2 * PI, v + 0.012 * flou(i, v, g), 0.14), 0.019]), MAT.BOIS, (k) => nuancer(OSIER, 0.72 + (k % 3) * 0.16), 5)
    } }
    m.parure(serrer)
    // le trou à fumée : les maîtres chevrons s'y croisent, liés, noirs de suie
    const yt = y0 + (y1 - y0) * haut
    const nc = 7
    for (let i = 0; i < nc; i++) {
      const b = (i / nc) * 2 * PI + 0.3
      const l = 0.34 + R() * 0.3
      tors(m, [sin(b) * 0.27, yt - 0.12, cos(b) * 0.27], [-sin(b + 0.5) * (0.1 + l * 0.3), y1 + l, -cos(b + 0.5) * (0.1 + l * 0.3)], 0.034, meler(C.boisSombre, SUIE, 0.35), { jeu: 0.012, r2: 0.024, seg: 5 })
    }
    brelage(m, [0, y1 + 0.02, 0], [0, 1, 0], 0.13, 4, 0.04, nuancer(CORDE, 0.75))
    m.tour(0, yt - 0.02, 0, [[0.34, 0], [0.12, 0.2]], 12, MAT.UNI, [40, 30, 24])
    // le collet de paille, brûlé au bord
    const NC = 18
    const base = m.n
    for (let j = 0; j < 4; j++)
      for (let i = 0; i <= NC; i++) {
        const w = i % NC
        const b = (w / NC) * 2 * PI
        const [q, y] = [[0.44, -0.12 - hasard(w, g + 20) * 0.1], [0.42, 0.02], [0.31, 0.13], [0.2, 0.2 + hasard(w, g + 21) * 0.1]][j]
        m.sommet([sin(b) * q, yt + y, cos(b) * q], norm([sin(b), 0.7, cos(b)]), nuancer(j === 3 ? meler(paille, SUIE, 0.6) : paille, [0.55, 1.05, 0.95, 0.8][j] * (0.85 + hasard(w, g + 22) * 0.3)), b * 0.4, j * 0.14, MAT.CHAUME)
      }
    for (let j = 0; j < 3; j++) for (let i = 0; i < NC; i++) {
      const k = base + j * (NC + 1) + i
      m.idx.push(k, k + 1, k + NC + 2, k, k + NC + 2, k + NC + 1)
    }
    a.fumee(0, y1 + 0.25, 0, 0.5)
    if (o.conseil) {
      for (const s of [-1, 1]) bucrane(m, s * 0.62, 0.98, mur.r(0.6 / r, 1) * cos(0.6 / r) + 0.1, 0.42, OS)
      bucrane(m, 0, h + 0.2, zp + 0.2, 0.56, OS)
    }
    a.fin((a) => autourDeLaCase(a, r, h, g, mur.r, o))
  })
}

/** ce qui vit contre le mur d'une case, à main droite et à main gauche de la porte ; jamais devant */
function autourDeLaCase(a: Atelier, r: number, h: number, g: number, rayon: (b: number, y: number) => number, o: Case): void {
  const { m } = a
  const R = m.rnd
  /** contre le mur, à l'angle `b`, tourné vers le dehors ; `d` : à quelle distance de la paroi */
  const contre = (b: number, d: number, f: () => void) => a.dans(sin(b) * (rayon(((b % 6.283) + 6.283) % 6.283, 0.3) + d), 0, cos(b) * (rayon(((b % 6.283) + 6.283) % 6.283, 0.3) + d), b, f)
  const k = 0.98 / r
  // à droite : la jarre calée de pierres, le panier, le banc fait d'un demi-tronc
  contre(k + 0.12, 0.27, () => {
    jarre(m, 0, 0, 0, 0.86, g)
    for (let i = 0; i < 4; i++) eclat(m, R, cos(i * 1.6) * 0.24, 0, sin(i * 1.6) * 0.24, 0.08, MAT.ROCHE, C.pierre, 0.07, 0.6)
  })
  contre(k + 0.44, 0.24, () => a.panier(0, 0, 0.95, g % 2 ? [186, 140, 62] : [104, 116, 56]))
  contre(k + 1.05, 0.3, () => bancDeTronc(m, R, 1.05))
  // à gauche : le bois d'hiver entre deux piquets, les outils debout
  contre(-k - 0.5, 0.26, () => fagots(m, R, 1.05, 0.72))
  contre(-k - 0.02, 0.16, () => {
    tors(m, [0.1, 0, 0.12], [0.02, 1.5, -0.06], 0.017, C.boisClair, { seg: 5 })
    m.boite(0.1, 0, 0.17, 0.15, 0.2, 0.025, MAT.BRONZE, [120, 92, 60], true)
    tors(m, [-0.12, 0, 0.14], [-0.06, 1.35, -0.05], 0.016, C.bois, { seg: 5 })
    for (let i = 0; i < 5; i++) fil(m, [[-0.06, 1.3, -0.04, 0.01], [-0.06 + (i - 2) * 0.05, 1.56, -0.04 + (i % 2) * 0.03, 0.005]], MAT.BOIS, C.boisClair, 4)
  })
  // sous l'égout pend ce qui sèche
  for (let i = 0; i < 4; i++) {
    const b = k + 0.25 + i * 0.26
    botte(m, sin(b) * (r + 0.2), h - 0.22, cos(b) * (r + 0.2), (i + g) % 3)
  }
  for (let i = 0; i < 5; i++) {
    const b = -k - 0.3 - i * 0.16
    const [x, z] = [sin(b) * (r + 0.24), cos(b) * (r + 0.24)]
    poisson(m, x, h - 0.26, z, b, 0.2 + R() * 0.07)
  }
  if (g % 3 === 1 || o.conseil) contre(2.25, 0.34, () => claie(m, 1.0, 1.25, [150, 112, 78], g))
  if (g % 3 === 2) contre(-2.05, 0.3, () => claie(m, 0.85, 1.1, [176, 150, 112], g + 1))
  // la paille et la poussière du seuil, la cendre jetée
  bribes(m, R, 0.1, 0.012, r + 0.62, 0.72, 34, [0.16, 0.012], [P.chaume, [196, 164, 104], [150, 120, 74]], { ez: 0.6 })
  bribes(m, R, sin(k + 0.7) * (r + 0.5), 0.012, cos(k + 0.7) * (r + 0.5), 0.5, 16, [0.12, 0.012], [P.chaume, OSIER])
}

/** une jarre de terre à cuire l'hiver dedans : épaule large, deux cordons, un couvercle de bois ou une étoffe liée */
export function jarre(m: Maillage, x: number, y: number, z: number, k: number, g: number): void {
  const t = meler([C.argile, P.terre, [156, 104, 72] as Teinte][g % 3], [176, 128, 88], hasard(g, 2) * 0.6)
  tourner(m, x, y, z, [[0.1 * k, 0], [0.2 * k, 0.1 * k], [0.31 * k, 0.36 * k], [0.32 * k, 0.54 * k], [0.23 * k, 0.74 * k], [0.15 * k, 0.82 * k], [0.19 * k, 0.88 * k], [0.13 * k, 0.87 * k]], 14, MAT.UNI, (a, u) => meler(nuancer(t, 0.86 + 0.18 * flou(a * 2, u * 6, g)), BOUE, doux(0.2 * k, 0, u) * 0.5), { fin: 2, relief: (_, u) => (Math.abs(u - 0.56 * k) < 0.03 * k || Math.abs(u - 0.3 * k) < 0.02 * k ? 0.012 * k : 0) })
  if (g % 2) m.tour(x, y + 0.86 * k, z, [[0.17 * k, 0], [0.17 * k, 0.03], [0, 0.035]], 10, MAT.BOIS, C.bois)
  else {
    tourner(m, x, y + 0.8 * k, z, [[0.235 * k, -0.05 * k], [0.18 * k, 0.04 * k], [0.16 * k, 0.09 * k], [0.09 * k, 0.12 * k], [0, 0.115 * k]], 11, MAT.TISSU, (a) => nuancer(P.sable, 0.9 + 0.12 * sin(a * 5)), { relief: (a, u) => (u < 0 ? 0.018 * k * sin(a * 6) : 0) })
    fil(m, Array.from({ length: 10 }, (_, i) => [x + sin(i * 0.698) * 0.183 * k, y + 0.835 * k, z + cos(i * 0.698) * 0.183 * k, 0.01]), MAT.CHAUME, CORDE, 4)
  }
}
/** un demi-tronc posé sur deux billots, le plat poli par l'usage */
export function bancDeTronc(m: Maillage, R: () => number, l: number, peauDessus = false): void {
  const g = R() * 30
  for (const s of [-1, 1]) {
    bloc(m, s * l * 0.32, 0.04, 0, 0.17, 0.16, [150, 140, 118])
  }
  const N = 5
  const base = m.n
  for (let i = 0; i <= N; i++) {
    const x = -l / 2 + (i / N) * l
    const q = 0.17 * (1 + 0.12 * flou(i * 1.3, 2, g))
    for (let j = 0; j <= 8; j++) {
      const w = PI * (j / 8)
      m.sommet([x, 0.36 - sin(w) * q, -cos(w) * q], norm([0, -sin(w), -cos(w)]), nuancer(ECORCE, 0.8 + hasard(i * 9 + j, g) * 0.4), x, w * q, MAT.BOIS)
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) {
    const k = base + i * 9 + j
    m.idx.push(k, k + 9, k + 10, k, k + 10, k + 1)
  }
  nappe(m, [[-l / 2, 0.36, 0.17], [l / 2, 0.36, 0.17], [l / 2, 0.36, -0.17], [-l / 2, 0.36, -0.17]], 6, 3, MAT.BOIS, (u, v) => nuancer(meler(AUBIER, C.bois, 0.45), 0.86 + 0.2 * flou(u * 7, v * 2, g)), { relief: (u, v) => 0.012 * flou(u * 5, v * 3, g) - 0.02 * sin(u * PI) * sin(v * PI) })
  for (const s of [-1, 1]) {
    // la tranche sciée
    const i = m.sommet([s * l / 2, 0.34, 0], [s, 0, 0], AUBIER, 0, 0, MAT.BOIS)
    for (let j = 0; j <= 8; j++) m.sommet([s * l / 2, 0.36 - sin((j / 8) * PI) * 0.17, -cos((j / 8) * PI) * 0.17], [s, 0, 0], nuancer(AUBIER, j % 2 ? 0.86 : 1), sin(j) * 0.1, cos(j) * 0.1, MAT.BOIS)
    for (let j = 0; j < 8; j++) s > 0 ? m.idx.push(i, i + 2 + j, i + 1 + j) : m.idx.push(i, i + 1 + j, i + 2 + j)
    m.idx.push(...(s > 0 ? [i, i + 1, i + 9] : [i, i + 9, i + 1]))
  }
  if (peauDessus) {
    peau(m, [[-0.34, 0.375, 0.17], [0.32, 0.375, 0.17], [0.34, 0.385, -0.17], [-0.32, 0.385, -0.17]], [168, 140, 104], { g, pli: 0.012, nv: 4 })
    peau(m, [[-0.31, 0.08, 0.215], [0.29, 0.12, 0.215], [0.32, 0.375, 0.172], [-0.34, 0.375, 0.172]], [168, 140, 104], { g: g + 1, pli: 0.012, nv: 4 })
  }
}
/** le bois d'hiver entre deux piquets : des branches, pas des rondins */
export function fagots(m: Maillage, R: () => number, l: number, h: number): void {
  for (const s of [-1, 1]) tors(m, [s * l * 0.5, -0.1, 0.06], [s * l * 0.52, h + 0.22, 0.04], 0.034, C.boisSombre, { seg: 5 })
  const rangs = Math.round(h / 0.095)
  for (let j = 0; j < rangs; j++)
    for (let i = 0; i < 3; i++) {
      const [y, z, q] = [0.05 + j * 0.095 + R() * 0.02, -0.08 + i * 0.1 + R() * 0.03, 0.036 + R() * 0.022]
      const e = (R() - 0.5) * 0.24
      const c = nuancer(R() < 0.4 ? ECORCE : R() < 0.5 ? P.boisGris : C.bois, 0.75 + R() * 0.45)
      fil(m, [[-l * 0.56 + e, y, z, q], [0, y + (R() - 0.5) * 0.04, z + (R() - 0.5) * 0.04, q * 0.95], [l * 0.56 + e, y + R() * 0.02, z, q * 0.8]], MAT.BOIS, c, 5, { bouts: true })
    }
}
/** un poisson fendu qui sèche, pendu par la queue */
export function poisson(m: Maillage, x: number, y: number, z: number, b: number, l: number): void {
  m.dans(x, y, z, b, () => {
    m.poutre([0, 0.1, 0], [0, 0, 0], 0.005, MAT.UNI, CORDE, 3)
    m.panneau([[-0.045, -0.03, 0], [0.045, -0.03, 0], [0.012, 0.02, 0], [-0.012, 0.02, 0]], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [0, 0, 1], MAT.TISSU, [140, 122, 92])
    m.galbe(0, -l, 0, [[0, 0], [0.035, 0.03], [0.046, l * 0.4], [0.03, l * 0.75], [0.01, l]], 6, MAT.UNI, [176, 156, 122], 0.35, 1)
  })
}
/** une peau tendue sur son cadre de gaules, lacée tout autour ; appuyée au mur, face à +Z */
export function claie(m: Maillage, w: number, h: number, t: Teinte, g: number): void {
  const p = 0.3
  const at = (x: number, y: number, e = 0): V3 => [x, y * 0.985, 0.12 - (y / h) * p + e]
  for (const s of [-1, 1]) tors(m, at((s * w) / 2, -0.04), at((s * w) / 2 - s * 0.03, h + 0.16), 0.03, C.bois, { seg: 5, g: g + s })
  for (const y of [0.16, h]) {
    tors(m, at(-w / 2 - 0.1, y, 0.035), at(w / 2 + 0.1, y + 0.03, 0.035), 0.026, C.boisClair, { seg: 5, g: g + y })
    for (const s of [-1, 1]) lien(m, at((s * w) / 2, y, 0.015), [0.5, 0.6, 0], 0.052)
  }
  const [x, y0, y1] = [w / 2 - 0.13, 0.27, h - 0.11]
  peau(m, [at(-x, y0, 0.02), at(x, y0 + 0.02, 0.02), at(x * 0.94, y1, 0.02), at(-x * 0.94, y1 - 0.02, 0.02)], t, { g, pli: 0.01 })
  for (let i = 0; i < 5; i++) {
    const u = (i / 4) * 2 - 1
    for (const [a, b] of [[at(u * x, y1 - 0.03, 0.03), at(u * x * 1.12, h, 0.04)], [at(u * x, y0 + 0.02, 0.03), at(u * x * 1.12, 0.17, 0.04)]] as const) m.poutre(a, b, 0.006, MAT.UNI, CORDE, 3)
    const v = y0 + 0.1 + (i / 4) * (y1 - y0 - 0.2)
    for (const s of [-1, 1]) m.poutre(at(s * (x - 0.05), v, 0.03), at((s * w) / 2, v + 0.03, 0.03), 0.006, MAT.UNI, CORDE, 3)
  }
}

// ── Le camp : tentes, feux, palissades ───────────────────────────────────────

/** un pieu planté, taillé en pointe à la hache */
export function pieu(m: Maillage, x: number, z: number, h: number, r: number, t: Teinte, g: number, ply = 0.05): void {
  const [dx, dz] = [flou(g, 1.3) * ply, flou(2.1, g) * ply]
  fil(m, [[x, -0.15, z, r * 1.06], [x + dx * 0.6, h * 0.45, z + dz * 0.5, r], [x + dx, h - r * 2.6, z + dz, r * 0.92], [x + dx + r * 0.1, h, z + dz, 0.012]], MAT.BOIS, (k, s) => (k > 1 ? nuancer(FRAIS, k > 2 ? 0.95 : 0.7) : meler(nuancer(t, 0.8 + hasard(k * 7 + s, g) * 0.36), ECORCE, hasard(s, g + 3) > 0.6 ? 0.5 : 0)), 7, { rug: (k, s) => (k < 3 ? flou(s * 1.7, k * 2, g) * 0.11 : 0) })
}
/** le feu à même la terre : un rond de pierres noircies, la cendre, les bûches en étoile */
export function foyerRond(a: Atelier, x: number, z: number, k = 1): void {
  const { m } = a
  const g = Math.abs(x * 13.7 + z * 5.1) + 1
  a.apart(Math.round(g * 10), (R) => {
    talus(m, R, x, 0.005, z, 0.5 * k, 0.1 * k, MAT.UNI, [98, 90, 82], { seg: 13, rangs: 3, rug: 0.18 })
    const nb = 11
    for (let i = 0; i < nb; i++) {
      const b = (i / nb) * 2 * PI + R() * 0.2
      const q = (0.5 + R() * 0.05) * k
      eclat(m, R, x + cos(b) * q, 0.0, z + sin(b) * q, (0.13 + R() * 0.05) * k, MAT.ROCHE, meler(nuancer(C.pierre, 0.8 + R() * 0.3), SUIE, 0.15 + R() * 0.4), 0.15 * k, 0.6)
    }
    for (let i = 0; i < 6; i++) {
      const b = i * 1.05 + R() * 0.3
      const [c, s] = [cos(b), sin(b)]
      fil(m, [[x + c * 0.62 * k, 0.06, z + s * 0.62 * k, 0.055 * k], [x + c * 0.34 * k, 0.12 * k, z + s * 0.34 * k, 0.052 * k], [x + c * 0.05 * k, 0.26 * k, z + s * 0.05 * k, 0.03 * k]], MAT.BOIS, (j) => (j === 0 ? nuancer(C.bois, 0.9) : j === 1 ? [58, 42, 32] : [32, 26, 24]), 6, { bouts: true })
    }
    for (let i = 0; i < 9; i++) {
      const [b, q] = [R() * 6.28, R() * 0.26 * k]
      eclat(m, R, x + cos(b) * q, 0.09 * k, z + sin(b) * q, 0.045 * k, MAT.UNI, i % 2 ? [214, 92, 30] : [44, 34, 30], 0.03)
    }
  })
  a.flamme(x, 0.12, z, 0.8 * k, 1.7 * k)
  a.fumee(x, 1, z, 0.6)
}
/** le trépied de gaules et la marmite pendue à sa crémaillère, au-dessus d'un feu */
export function marmite(a: Atelier, x: number, z: number, k = 1): void {
  const { m } = a
  const h = 1.5 * k
  for (let i = 0; i < 3; i++) {
    const b = i * 2.094 + 0.55
    tors(m, [x + sin(b) * 0.74 * k, -0.05, z + cos(b) * 0.74 * k], [x - sin(b) * 0.09, h + 0.12, z - cos(b) * 0.09], 0.038 * k, meler(C.bois, C.boisSombre, 0.4), { jeu: 0.02, g: i + x })
  }
  brelage(m, [x, h, z], [0, 1, 0], 0.085 * k, 4, 0.036)
  const y = 0.62 * k
  fil(m, [[x, h - 0.04, z, 0.012], [x + 0.01, y + 0.55 * k, z, 0.012]], MAT.CHAUME, nuancer(CORDE, 0.6), 4)
  for (const s of [-1, 1]) fil(m, [[x + 0.01, y + 0.56 * k, z, 0.011], [x + s * 0.13 * k, y + 0.46 * k, z, 0.011], [x + s * 0.2 * k, y + 0.33 * k, z, 0.012]], MAT.BRONZE, [70, 54, 44], 4)
  tourner(m, x, y, z, [[0.02 * k, 0], [0.15 * k, 0.03 * k], [0.225 * k, 0.13 * k], [0.225 * k, 0.23 * k], [0.175 * k, 0.31 * k], [0.215 * k, 0.355 * k], [0.18 * k, 0.345 * k], [0.17 * k, 0.27 * k], [0, 0.265 * k]], 14, MAT.BRONZE, (_, u) => (u > 0.26 * k && u < 0.3 * k ? [120, 84, 48] : meler([96, 70, 46], SUIE, doux(0.3 * k, 0, u) * 0.8)), { fin: 1 })
}

/** la tente de peaux : des dépouilles cousues sur une faîtière, tendues au sol par des cordes et lestées de pierres */
export function tentePeaux(a: Atelier, x: number, z: number, ang: number, w: number, h: number, t: Teinte, motif: Teinte = P.rouge): void {
  const { m } = a
  a.dans(x, 0, z, ang, () => a.apart(Math.round(Math.abs(x * 37 + z * 91)) + 3, (R) => {
    const g = Math.abs(x * 3.3 + z * 1.7) + 2
    const l = w * 1.3
    const [NU, NV] = [18, 8]
    const [LU, LV] = [3, 2] // des peaux, trois de long sur deux de haut
    const p = (s: number, u: number, v: number, e = 0): V3 => {
      // la peau creuse entre le faîte et le sol, et plisse là où un piquet la tire
      const q = v * v * (3 - 2 * v) * 0.12
      const tire = Math.abs(sin(u * PI * 3)) ** 0.7
      const [X, Y] = [w * 0.72 * (1 - v) * (1 - 0.2 * sin(PI * v)) + 0.02 * flou(u * 9, v * 4, g + s) + e * 0.75, v * h - 0.07 * h * (1 - (2 * u - 1) ** 2) * v + (1 - v) ** 4 * 0.1 * (1 - tire) - q * 0.1 + e * 0.6]
      return [s * X, Math.max(0.01, Y), (u - 0.5) * l * (1 + 0.05 * (1 - v)) + 0.03 * (1 - v) * sin(u * 23 + g)]
    }
    const teinte = (s: number, u: number, v: number): Teinte => {
      const [i, j] = [Math.min(LU - 1, Math.floor(u * LU + (v > 0.5 ? 0.18 : 0))), Math.min(LV - 1, Math.floor(v * LV))]
      const [fu, fv] = [u * LU + (v > 0.5 ? 0.18 : 0) - i, v * LV - j]
      const c = hasard(i * 3 + j + (s > 0 ? 40 : 0), g)
      const base = meler(meler(t, c > 0.66 ? [112, 80, 56] : c > 0.33 ? [186, 156, 116] : t, 0.55), nuancer(t, 0.5), Math.exp(-(((fu - 0.5) / 0.16) ** 2)) * 0.6)
      const bord = doux(0.12, 0.0, Math.min(fu, 1 - fu, fv, 1 - fv))
      return nuancer(meler(meler(base, POIL, bord * 0.35), BOUE, doux(0.16, 0, v) * 0.75), 0.92 + 0.13 * flou(u * 14, v * 9, g + s))
    }
    for (const s of [-1, 1]) {
      const base = m.n
      for (let j = 0; j <= NV; j++)
        for (let i = 0; i <= NU; i++) {
          const [u, v] = [i / NU, j / NV]
          const [A, B, D, E] = [p(s, Math.min(1, u + 0.03), v), p(s, Math.max(0, u - 0.03), v), p(s, u, Math.min(1, v + 0.05)), p(s, u, Math.max(0, v - 0.05))]
          const [X, Y] = [[A[0] - B[0], A[1] - B[1], A[2] - B[2]], [D[0] - E[0], D[1] - E[1], D[2] - E[2]]]
          const n = norm([X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]])
          m.sommet(p(s, u, v), n[0] * s < 0 ? [-n[0], -n[1], -n[2]] : n, teinte(s, u, v), u * l, v * h, MAT.TISSU)
        }
      for (let j = 0; j < NV; j++)
        for (let i = 0; i < NU; i++) {
          const k = base + j * (NU + 1) + i
          if (s < 0) m.idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1)
          else m.idx.push(k, k + NU + 2, k + 1, k, k + NU + 1, k + NU + 2)
        }
      // cordes, piquets, et les pierres qui tiennent l'ourlet
      for (const u of [0.02, 0.35, 0.65, 0.98]) {
        const A = p(s, u, 0.36, 0.02)
        const B: V3 = [s * w * 1.05, 0.05, (u - 0.5) * l * 1.18]
        fil(m, [[...A, 0.013], [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.05, (A[2] + B[2]) / 2, 0.013], [...B, 0.013]], MAT.CHAUME, CORDE, 4)
        tors(m, [B[0] - s * 0.05, 0.17, B[2]], [B[0] + s * 0.05, -0.08, B[2]], 0.026, C.bois, { seg: 5 })
      }
      for (let i = 0; i < 7; i++) {
        const q = p(s, (i + 0.3 + R() * 0.4) / 7, 0)
        eclat(m, R, q[0] + s * 0.05, 0, q[2], 0.1 + R() * 0.06, MAT.ROCHE, nuancer(C.pierre, 0.8 + R() * 0.35), 0.09, 0.6)
      }
    }
    // le fond est clos ; devant, deux pans relevés sur le noir
    m.quad([w * 0.7, 0, -l / 2], [-w * 0.7, 0, -l / 2], [0, h, -l / 2], [0, h, -l / 2], MAT.TISSU, nuancer(t, 0.8))
    m.quad([-w * 0.62, 0.01, -l / 2 + 0.02], [w * 0.62, 0.01, -l / 2 + 0.02], [0, h - 0.06, -l / 2 + 0.02], [0, h - 0.06, -l / 2 + 0.02], MAT.UNI, [44, 32, 23])
    for (const s of [-1, 1]) {
      const [e0, e1, e2, e3]: V3[] = [[s * w * 0.71, 0.01, l / 2 + 0.02], [s * w * 0.4, 0.03, l / 2 + 0.24], [s * w * 0.13, h * 0.7, l / 2 + 0.06], [s * w * 0.2, h * 0.74, l / 2]]
      peau(m, s > 0 ? [e1, e0, e3, e2] : [e0, e1, e2, e3], nuancer(t, 0.95), { g: g + s, pli: 0.03 })
      m.quad(...((s > 0 ? [[0, h * 0.7, l / 2 + 0.02], [w * 0.22, h * 0.7, l / 2 + 0.02], [0, h, l / 2 + 0.02], [0, h, l / 2 + 0.02]] : [[-w * 0.22, h * 0.7, l / 2 + 0.02], [0, h * 0.7, l / 2 + 0.02], [0, h, l / 2 + 0.02], [0, h, l / 2 + 0.02]]) as [V3, V3, V3, V3]), MAT.TISSU, nuancer(t, 0.86))
      // les perches croisées, et la corde qui les épouse
      for (const e of [-1, 1]) tors(m, [s * w * 0.5, -0.08, e * (l / 2 + 0.07)], [-s * 0.17, h + 0.5, e * (l / 2 + 0.05)], 0.046, C.boisSombre, { jeu: 0.02, r2: 0.03, g: g + s * 2 + e })
    }
    for (const e of [-1, 1]) brelage(m, [0, h + 0.05, e * (l / 2 + 0.06)], [0, 1, 0], 0.09, 4, 0.036)
    tors(m, [0, h + 0.02, -l / 2 - 0.3], [0, h + 0.04, l / 2 + 0.34], 0.042, C.bois, { jeu: 0.02, g })
    // l'écu de qui dort là, pendu à la fourche : on sait chez qui l'on entre
    m.dans(0, h * 0.87, l / 2 + 0.19, 0, () => ecu(m, 0.25, motif === P.bleu ? 'trident' : 'taureau', motif === P.bleu ? P.bleu : P.creme, 22))
    // la couche : une brassée de fougère, une fourrure
    talus(m, R, 0, 0, -l * 0.08, w * 0.44, 0.13, MAT.CHAUME, P.chaume, { seg: 12, rangs: 3, ez: 1.5 })
    peau(m, [[-w * 0.3, 0.13, l * 0.34], [w * 0.3, 0.13, l * 0.32], [w * 0.28, 0.17, -l * 0.34], [-w * 0.3, 0.17, -l * 0.34]], [120, 96, 74], { g: g + 8, pli: 0.025 })
    a.fin(({ m }) => {
      // les coutures, au gros point, et la frise peinte à l'ocre
      for (const s of [-1, 1]) {
        for (let i = 1; i < LU; i++) for (let j = 0; j < 13; j++) {
          const v = (j + 0.5) / 13
          const u = (i - (v > 0.5 ? 0.18 : 0)) / LU
          const [A, B] = [p(s, u - 0.018, v - 0.012, 0.012), p(s, u + 0.018, v + 0.012, 0.012)]
          m.poutre(A, B, 0.0075, MAT.UNI, [74, 50, 34], 3)
        }
        for (let i = 0; i < 26; i++) {
          const [A, B] = [p(s, (i + 0.2) / 26, 0.485, 0.012), p(s, (i + 0.7) / 26, 0.515, 0.012)]
          m.poutre(A, B, 0.0075, MAT.UNI, [74, 50, 34], 3)
        }
        // assez grande pour qu'on reconnaisse sa tente en revenant du rempart
        const nf = 9
        for (let i = 0; i < nf; i++) {
          const [A, B, D] = [p(s, (i + 0.08) / nf, 0.2, 0.012), p(s, (i + 0.92) / nf, 0.2, 0.012), p(s, (i + 0.5) / nf, 0.36, 0.012)]
          const n: V3 = norm([s * h, w * 0.7, 0])
          const k = m.sommet(s > 0 ? B : A, n, nuancer(motif, 0.85 + hasard(i, g) * 0.3), 0, 0, MAT.UNI)
          m.sommet(s > 0 ? A : B, n, nuancer(motif, 0.85 + hasard(i, g) * 0.3), 0.1, 0, MAT.UNI)
          m.sommet(D, n, nuancer(motif, 0.9), 0.05, 0.1, MAT.UNI)
          m.idx.push(k, k + 1, k + 2)
        }
        for (const v of [0.155, 0.385]) for (let i = 0; i < 12; i++) {
          const [A, B, D, E] = [p(s, i / 12, v, 0.011), p(s, (i + 1) / 12, v, 0.011), p(s, (i + 1) / 12, v + 0.032, 0.011), p(s, i / 12, v + 0.032, 0.011)]
          if (s < 0) m.quad(A, B, D, E, MAT.UNI, nuancer(motif, 0.8))
          else m.quad(B, A, E, D, MAT.UNI, nuancer(motif, 0.8))
        }
      }
      // l'outre pendue à la perche, le bouclier contre le montant
      outre(m, w * 0.27, h * 0.68, l / 2 + 0.16)
    })
  }))
}
/** l'outre d'eau : une chèvre retournée, le col ligaturé */
export function outre(m: Maillage, x: number, y: number, z: number, k = 1): void {
  tourner(m, x, y - 0.34 * k, z, [[0.02 * k, 0], [0.1 * k, 0.05 * k], [0.125 * k, 0.14 * k], [0.085 * k, 0.25 * k], [0.03 * k, 0.31 * k], [0.045 * k, 0.35 * k], [0, 0.35 * k]], 10, MAT.TISSU, (b, h) => nuancer([128, 88, 58], 0.8 + 0.2 * sin(b * 2 + h * 9)), { ez: 0.75 })
  for (const s of [-1, 1]) m.poutre([x + s * 0.08 * k, y - 0.3 * k, z], [x + s * 0.13 * k, y - 0.4 * k, z], 0.02 * k, MAT.TISSU, [110, 74, 48], 5, 0.012 * k)
  fil(m, [[x, y - 0.02 * k, z, 0.008], [x + 0.02, y + 0.2 * k, z - 0.03, 0.008]], MAT.CHAUME, CORDE, 4)
}

/** une claie de noisetier : des piquets, et l'osier passé devant, derrière. Remplace deux lisses de bois scié */
export function haie(a: Atelier, p: [number, number][], h = 0.72): void {
  const { m } = a
  for (let i = 0; i < p.length - 1; i++) {
    const [A, B] = [p[i], p[i + 1]]
    const l = Math.hypot(B[0] - A[0], B[1] - A[1])
    const [dx, dz] = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]
    const n = Math.max(2, Math.round(l / 0.42))
    const g = A[0] * 3 + B[1] * 7
    for (let k = i ? 1 : 0; k <= n; k++) pieu(m, A[0] + dx * (k / n) * l, A[1] + dz * (k / n) * l, h + 0.12 + hasard(k, g) * 0.16, 0.036, nuancer(C.bois, 0.75 + hasard(k, g + 1) * 0.4), g + k)
    const brins = Math.round(h / 0.085)
    for (let j = 0; j < brins; j++) {
      const y = 0.09 + j * 0.085
      const q = Array.from({ length: n + 1 }, (_, k) => {
        const e = ((k + j) % 2 ? 1 : -1) * 0.04
        return [A[0] + dx * (k / n) * l - dz * e, y + 0.02 * flou(k, j, g), A[1] + dz * (k / n) * l + dx * e, 0.026]
      })
      // chaque brin dépasse un peu du dernier piquet
      q.unshift([A[0] - dx * 0.12, y, A[1] - dz * 0.12, 0.016])
      q.push([B[0] + dx * 0.12, y + 0.01, B[1] + dz * 0.12, 0.014])
      fil(m, q, MAT.BOIS, nuancer(j % 3 === 1 ? ECORCE : OSIER, 0.72 + hasard(j, g) * 0.5), 5)
    }
  }
}

// ── La place du hameau ───────────────────────────────────────────────────────

/** le mât du hameau : un tronc écorcé, bagué de couleurs, chargé des crânes des bœufs offerts */
export function matVotif(a: Atelier, x: number, z: number, h: number): void {
  const { m } = a
  const bagues: [number, Teinte][] = [[0.8, P.rouge], [2.0, P.rouge], [h - 0.12, P.ocre]]
  tourner(m, x, -0.1, z, [[0.13, 0], [0.115, 0.5], [0.112, 0.6], [0.125, 0.66], [0.125, 0.96], [0.108, 1.02], [0.1, 1.86], [0.115, 1.92], [0.115, 2.1], [0.095, 2.16], [0.085, h - 0.1], [0.11, h], [0.1, h + 0.1], [0, h + 0.14]], 12, MAT.BOIS, (b, y) => {
    const c = bagues.find(([q]) => Math.abs(y - 0.1 - q) < 0.056)
    return nuancer(c ? c[1] : meler(C.boisClair, P.boisGris, 0.5 + 0.4 * flou(b * 2, y * 2)), 0.9 + 0.14 * flou(b * 3, y * 5, 2))
  }, { relief: (b, y) => 0.006 * flou(b * 3, y * 4) })
  a.dans(x, 0, z, 0.35, () => {
    bucrane(m, 0, 2.36, 0.1, 0.46, nuancer(OS, 0.86))
    lien(m, [0, 2.42, 0], [0, 1, 0.1], 0.12)
    guirlande(m, [-0.1, 1.78, 0.1], [0.1, 1.78, 0.1], 0.16, 0.05, P.feuille, P.rouge, 9)
  })
  // calé de pierres, comme tout ce qui doit rester debout
  a.apart(77, (R) => { for (let i = 0; i < 9; i++) eclat(m, R, x + sin(i * 0.7) * 0.3, 0, z + cos(i * 0.7) * 0.3, 0.13 + R() * 0.07, MAT.ROCHE, nuancer(C.pierre, 0.85 + R() * 0.3), 0.14, 0.6) })
}
/** un tronc couché, équarri d'un côté pour qu'on s'y asseye ; le long de x */
export function troncAssis(m: Maillage, R: () => number, l: number, r: number, t: Teinte, peauDessus: boolean): void {
  const g = R() * 40
  const N = 5
  const S = 11
  const p = (i: number, s: number): V3 => {
    const w = (s / S) * 2 * PI + PI / 2 + 0.55
    const q = r * (1 + 0.09 * flou(s * 1.3, i * 1.7, g))
    return [-l / 2 + (i / N) * l, Math.min(r * 1.62, r * 0.94 + sin(w) * q), cos(w) * q]
  }
  const base = m.n
  for (let i = 0; i <= N; i++) for (let s = 0; s <= S; s++) {
    const q = p(i, s)
    const plat = q[1] >= r * 1.6
    m.sommet(q, plat ? [0, 1, 0] : norm([0, q[1] - r * 0.94, q[2]]), nuancer(plat ? meler(AUBIER, C.bois, 0.5) : meler(t, ECORCE, 0.55), 0.82 + hasard(i * 13 + s, g) * 0.34), q[0], (s / S) * 2 * PI * r, MAT.BOIS)
  }
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) {
    const k = base + i * (S + 1) + s
    m.idx.push(k, k + S + 1, k + S + 2, k, k + S + 2, k + 1)
  }
  for (const e of [0, N]) {
    const d = e ? 1 : -1
    const c = m.sommet([(d * l) / 2, r * 0.94, 0], [d, 0, 0], nuancer(AUBIER, 0.7), 0, 0, MAT.BOIS)
    for (let s = 0; s <= S; s++) m.sommet(p(e, s), [d, 0, 0], nuancer(AUBIER, 0.92 + hasard(s, g) * 0.16), (s / S) * 1.2, r, MAT.BOIS)
    for (let s = 0; s < S; s++) d < 0 ? m.idx.push(c, c + 1 + s, c + 2 + s) : m.idx.push(c, c + 2 + s, c + 1 + s)
  }
  if (peauDessus) {
    const y = r * 1.62
    peau(m, [[-0.36, y + 0.012, r * 0.72], [0.33, y + 0.012, r * 0.72], [0.35, y + 0.012, -r * 0.8], [-0.34, y + 0.012, -r * 0.8]], [172, 146, 110], { g, pli: 0.012, nv: 4 })
    peau(m, [[-0.3, 0.09, r * 1.12], [0.27, 0.14, r * 1.12], [0.33, y + 0.012, r * 0.73], [-0.36, y + 0.012, r * 0.73]], [172, 146, 110], { g: g + 2, pli: 0.014, nv: 4 })
  }
}
/** l'étal du hameau : quatre pieux, un toit de paille ou une peau tendue, une planche sur deux billots */
export function etalRustique(a: Atelier, x: number, z: number, ang: number, genre: 0 | 1): void {
  const { m } = a
  a.dans(x, 0, z, ang, () => a.apart(Math.round(Math.abs(x * 53 + z * 29)) + 7, (R) => {
    const g = x * 2.3 + z
    const bois = () => meler(nuancer(C.bois, 0.8 + R() * 0.4), P.boisGris, R() * 0.5)
    for (const s of [-1, 1]) {
      tors(m, [s * 0.88, -0.1, 0.6], [s * 0.86, 1.68, 0.58], 0.045, bois(), { g: g + s })
      tors(m, [s * 0.88, -0.1, -0.52], [s * 0.88, 2.12, -0.5], 0.048, bois(), { g: g + s * 3 })
      tors(m, [s * 0.88, 1.58, 0.82], [s * 0.88, 2.14, -0.72], 0.034, bois(), { jeu: 0.015, g: g + s * 5 })
      // l'écharpe qui empêche le tout de se coucher
      tors(m, [s * 0.88, 0.85, -0.5], [s * 0.88, 1.6, 0.42], 0.026, bois(), { jeu: 0.012, g: g + s * 7, seg: 5 })
    }
    for (const [y, q] of [[1.62, 0.62], [2.06, -0.5]]) tors(m, [-1.06, y, q], [1.06, y + 0.02, q], 0.034, bois(), { jeu: 0.012, g: g + y })
    // le plateau : deux dosses fendues, l'écorce au bord
    for (const s of [-1, 1]) tourner(m, s * 0.56, -0.03, 0.02, [[0.21, 0], [0.19, 0.12], [0.18, 0.5], [0.185, 0.62], [0, 0.63]], 10, MAT.BOIS, (b, y) => nuancer(ECORCE, 0.9 + 0.3 * flou(b * 3, y * 4, s)), { relief: (b, y) => 0.016 * flou(b * 2, y * 2, s) })
    for (let i = 0; i < 3; i++) madrier(m, [-0.88 - R() * 0.06, 0.64 + R() * 0.012, -0.24 + i * 0.235], [0.88 + R() * 0.06, 0.64 + R() * 0.012, -0.24 + i * 0.235], 0.22, 0.07, nuancer(meler(C.boisClair, C.bois, R()), 0.85 + R() * 0.25), { ch: 0.02 })
    if (genre === 0) {
      const [A, B, D, E]: V3[] = [[-1.08, 1.62, 0.92], [1.08, 1.62, 0.92], [1.08, 2.16, -0.8], [-1.08, 2.16, -0.8]]
      m.quad(A, B, D, E, MAT.CHAUME, nuancer(P.chaume, 0.6))
      m.quad(B, A, E, D, MAT.CHAUME, nuancer(P.chaume, 0.42))
      auventDe(m, A, B, D, E, meler(P.chaume, [186, 150, 92], 0.4), g)
    } else {
      // une peau de bœuf, lacée à ses perches
      peau(m, [[-0.98, 1.6, 0.78], [0.98, 1.6, 0.78], [0.94, 2.13, -0.62], [-0.94, 2.13, -0.62]], [158, 118, 80], { g, pli: 0.045, nu: 12, nv: 8 })
      peau(m, [[-0.62, 1.28, 0.84], [0.7, 1.22, 0.84], [0.9, 1.6, 0.79], [-0.9, 1.6, 0.79]], [178, 146, 106], { g: g + 3, pli: 0.03, nu: 10, nv: 4 })
    }
    a.fin((a) => {
      const { m } = a
      const D: Teinte[] = [[146, 52, 40], [186, 140, 62], [104, 116, 56], [168, 96, 58]]
      for (let i = 0; i < 3; i++) a.panier(-0.6 + i * 0.38, 0.12, 0.82, D[(i + genre * 2) % 4], 0.68)
      jarre(m, 0.6, 0.68, 0.02, 0.46, 1 + genre)
      jarre(m, 0.36, 0.68, -0.22, 0.36, 2 + genre)
      a.panier(-1.1, 0.42, 1.15, D[(1 + genre) % 4])
      jarre(m, 1.14, 0, 0.2, 0.74, 4 + genre)
      for (let i = 0; i < 6; i++) {
        const u = -0.72 + i * 0.27
        if (genre) poisson(m, u, 1.5, 0.63, 0.3 * flou(i, 2), 0.2 + (i % 3) * 0.04)
        else botte(m, u, 1.5, 0.63, i % 3)
      }
      for (const s of [-1, 1]) for (const [y, q] of [[1.62, 0.6], [2.06, -0.5]]) lien(m, [s * 0.87, y, q], [0.5, 1, 0], 0.066)
      bribes(m, m.rnd, 0, 0.012, 0.3, 1.1, 26, [0.15, 0.012], [P.chaume, OSIER, [120, 96, 60]], { ez: 0.7 })
    })
  }))
}
/** `auvent` de chaume.ts, sa paille un peu moins lourde */
const auventDe = (m: Maillage, A: V3, B: V3, D: V3, E: V3, t: Teinte, g: number) => auvent(m, A, B, D, E, t, { graine: g, k: 0.62, dessous: 0.05 })

/** le séchoir : deux cadres dressés dos à dos, leurs peaux lacées, la perche aux poissons entre eux */
export function sechoir(a: Atelier): void {
  const { m } = a
  for (const [x, t, g, l] of [[-0.62, [152, 114, 78], 3, 0.12], [0.62, [190, 162, 124], 8, -0.1]] as [number, Teinte, number, number][]) a.dans(x, 0, 0, l, () => {
    claie(m, 1.08, 1.45, t, g)
    tors(m, [-0.42, -0.05, -0.75], [-0.3, 1.32, -0.2], 0.026, C.bois, { seg: 5 })
    tors(m, [0.42, -0.05, -0.75], [0.3, 1.32, -0.2], 0.026, C.bois, { seg: 5 })
  })
  a.fin(({ m }) => {
    for (const s of [-1, 1]) for (const e of [-1, 1]) tors(m, [1.42 + e * 0.02, 0, s * 0.5 + e * 0.2], [1.42, 1.4, s * 0.5], 0.024, C.bois, { seg: 5, g: s + e * 2 })
    tors(m, [1.42, 1.34, -0.72], [1.42, 1.36, 0.72], 0.022, C.boisClair, { seg: 5 })
    for (let i = 0; i < 8; i++) poisson(m, 1.42, 1.22, -0.5 + i * 0.145, PI / 2, 0.22 + (i % 3) * 0.03)
    // le racloir et l'auge à tan
    bribes(m, m.rnd, 0, 0.012, 0.3, 0.9, 20, [0.05, 0.04], [[182, 152, 112], [136, 100, 70]])
  })
}
/** le métier à tisser, ses pesons, l'ouvrage commencé par le haut ; appuyé, face à +Z */
export function metier(a: Atelier, t: Teinte = P.rouge): void {
  const { m } = a
  for (const s of [-1, 1]) {
    tors(m, [s * 0.58, -0.05, 0.12], [s * 0.54, 1.68, -0.14], 0.042, C.bois, { g: s + 4 })
    // la fourche où tourne l'ensouple
    tors(m, [s * 0.545, 1.5, -0.1], [s * 0.66, 1.74, -0.1], 0.026, C.bois, { seg: 5 })
  }
  fil(m, [[-0.78, 1.55, -0.12, 0.04], [0, 1.545, -0.12, 0.043], [0.78, 1.55, -0.12, 0.04]], MAT.BOIS, C.boisClair, 7, { bouts: true })
  tors(m, [-0.66, 0.62, 0.05], [0.66, 0.63, 0.05], 0.022, C.boisClair, { seg: 5 })
  // la pièce : des bandes et un rang de losanges, plus lâche vers le bas
  const [x, y0, y1] = [0.44, 0.78, 1.52]
  const bandes: Teinte[] = [t, t, C.creme, t, P.bleu, C.creme, t, t]
  const N = 16
  for (let i = 0; i < N; i++) {
    const [v0, v1] = [i / N, (i + 1) / N]
    const p = (s: number, v: number): V3 => [s * x * (1 - 0.03 * sin(v * 9)), y0 + (y1 - y0) * v, 0.03 - v * 0.13 + 0.02]
    m.quad(p(-1, v0), p(1, v0), p(1, v1), p(-1, v1), MAT.TISSU, nuancer(bandes[Math.min(7, i >> 1)], 0.92 + (i % 2) * 0.1), 0, v0)
  }
  a.fin(({ m }) => {
    for (let i = 0; i < 15; i++) {
      const u = -0.42 + i * 0.06
      m.poutre([u, 0.26, 0.1 + (i % 2) * 0.03], [u, 0.79, 0.052], 0.004, MAT.UNI, C.creme, 3)
      if (i % 2 === 0) m.tour(u, 0.17, 0.1, [[0.012, 0.1], [0.034, 0.02], [0.03, 0], [0, 0]].reverse() as [number, number][], 6, MAT.UNI, nuancer(C.argile, 0.8 + hasard(i) * 0.3))
    }
    for (let i = 0; i < 7; i++) {
      const c = -0.36 + i * 0.12
      const k = m.sommet([c - 0.035, 1.12, 0.012], [0, 0, 1], C.creme, 0, 0, MAT.UNI)
      m.sommet([c, 1.085, 0.016], [0, 0, 1], C.creme, 0, 0, MAT.UNI)
      m.sommet([c + 0.035, 1.12, 0.012], [0, 0, 1], C.creme, 0, 0, MAT.UNI)
      m.sommet([c, 1.155, 0.004], [0, 0, 1], C.creme, 0, 0, MAT.UNI)
      m.idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
    a.panier(0.86, 0.1, 0.85)
    for (let i = 0; i < 4; i++) m.sphere(0.8 + (i % 2) * 0.12, 0.2, 0.05 + (i >> 1) * 0.1, 0.06, MAT.TISSU, [t, C.creme, P.bleu, P.ocre][i], 7)
  })
}

// ── Les armes du hameau ──────────────────────────────────────────────────────

/** l'abri du râtelier : pieux tors, toit de paille à une pente, un fond de palis ; ouvert vers +Z */
export function abriDArmes(a: Atelier): void {
  const { m } = a
  a.apart(311, (R) => {
    for (const s of [-1, 0, 1]) {
      if (s) tors(m, [s * 1.7, -0.12, 0.8], [s * 1.7, 1.82, 0.8], 0.085, meler(C.bois, P.boisGris, R() * 0.6), { g: s + 3, seg: 7 })
      tors(m, [s * 1.7, -0.12, -0.72], [s * 1.7, 2.36, -0.72], 0.09, meler(C.bois, C.boisSombre, R()), { g: s + 9, seg: 7 })
      tors(m, [s * 1.72, 1.72, 1.12], [s * 1.7, 2.38, -1], 0.056, C.boisSombre, { jeu: 0.015, g: s + 14 })
      if (s) tors(m, [s * 1.7, 1.1, 0.78], [s * 1.7, 1.98, 0.1], 0.04, C.bois, { jeu: 0.012, seg: 5 })
    }
    tors(m, [-2, 1.78, 0.8], [2, 1.8, 0.8], 0.06, C.bois, { jeu: 0.012, seg: 7 })
    tors(m, [-2, 2.3, -0.72], [2, 2.3, -0.72], 0.055, C.bois, { jeu: 0.012, seg: 7 })
    const [A, B, D, E]: V3[] = [[-2.12, 1.76, 1.2], [2.12, 1.76, 1.2], [2.1, 2.5, -1.12], [-2.1, 2.5, -1.12]]
    m.quad(A, B, D, E, MAT.CHAUME, nuancer(P.chaume, 0.6))
    m.quad(B, A, E, D, MAT.CHAUME, nuancer(P.chaume, 0.4))
    auvent(m, A, B, D, E, meler(P.chaume, [178, 146, 92], 0.5), { graine: 21, k: 0.85, dessous: 0.06 })
    // le palis du fond : des pieux épointés, liés à deux lisses
    for (let i = 0; i < 17; i++) pieu(m, -1.72 + i * 0.215, -0.9 + R() * 0.03, 1.72 + R() * 0.3, 0.1, nuancer(C.bois, 0.72 + R() * 0.4), i * 3.7, 0.03)
    for (const y of [0.55, 1.4]) tors(m, [-1.86, y, -0.77], [1.86, y + 0.03, -0.77], 0.04, C.boisSombre, { jeu: 0.012, g: y })
    a.fin(({ m }) => {
      for (let i = 0; i < 8; i++) for (const y of [0.55, 1.4]) lien(m, [-1.5 + i * 0.43, y + 0.01, -0.8], [1, 0.3, 0], 0.07)
      for (const s of [-1, 1]) for (const [y, z] of [[1.79, 0.8], [2.3, -0.72]]) brelage(m, [s * 1.7, y, z], [0.7, 0.7, 0], 0.115, 3, 0.034)
      bribes(m, m.rnd, 0, 0.012, 0.6, 1.7, 40, [0.16, 0.012], [P.chaume, OSIER, [120, 96, 60]], { ez: 0.5 })
    })
  })
}
/** un pan de palissade : des pieux épointés, liés, le talus au pied */
export function palis(a: Atelier, x0: number, z0: number, x1: number, z1: number, h: number): void {
  const { m } = a
  const l = Math.hypot(x1 - x0, z1 - z0)
  const n = Math.round(l / 0.25)
  a.dans((x0 + x1) / 2, 0, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), () => a.apart(Math.round(l * 100), (R) => {
    for (let i = 0; i <= n; i++) pieu(m, -l / 2 + (i / n) * l, (R() - 0.5) * 0.05, h * (0.88 + R() * 0.2), 0.12 + R() * 0.02, meler(nuancer(C.bois, 0.72 + R() * 0.42), P.boisGris, R() * 0.6), i * 2.3 + l)
    for (const y of [0.5, h * 0.72]) {
      tors(m, [-l / 2 - 0.2, y, 0.15], [l / 2 + 0.2, y + 0.02, 0.15], 0.045, C.boisSombre, { jeu: 0.012, g: y })
      a.fin(({ m }) => { for (let i = 0; i <= n; i += 2) lien(m, [-l / 2 + (i / n) * l, y + 0.01, 0.08], [1, 0.4, 0], 0.12) })
    }
    talus(m, R, 0, 0, 0.02, l * 0.56, 0.17, MAT.UNI, [118, 94, 64], { seg: 16, rangs: 3, ez: 0.24, rug: 0.12 })
    // côté camp, la garde y pend ses écus et y appuie ses lances
    a.dans(0, 0, 0, PI, () => {
      tors(m, [-l / 2 - 0.12, h * 0.68, 0.17], [l / 2 + 0.12, h * 0.69, 0.17], 0.04, C.boisSombre, { jeu: 0.012, g: 7 })
      const B = [['soleil', P.rouge], ['chouette', P.bleu], ['taureau', P.creme], ['lambda', P.rouge]] as const
      for (const [i, [b, t]] of B.entries()) m.dans(-l / 2 + ((i + 0.5) / 4) * l, h * 0.52 + (i % 2) * 0.05, 0.26, 0, () => ecu(m, 0.29, b, t, 22))
      for (let i = 0; i < 6; i++) {
        const x = -l / 2 + 0.08 + i * 0.12 + (i > 2 ? l - 0.78 : 0)
        const c = h + 0.5 + R() * 0.25
        m.poutre([x, 0, 0.62 - (i % 3) * 0.06], [x + 0.04, c, 0.16], 0.019, MAT.BOIS, nuancer(C.boisClair, 0.85 + R() * 0.2), 5)
        m.poutre([x + 0.04, c, 0.16], [x + 0.046, c + 0.25, 0.1], 0.038, MAT.BRONZE, C.bronze, 5, 0.004)
      }
    })
  }))
}

// ── Le bois sacré ────────────────────────────────────────────────────────────

/** la petite maison du dieu : quatre poteaux taillés, un pignon peint, un toit de paille ; le dieu de bois regarde +Z */
export function maisonDuDieu(a: Atelier): void {
  const { m } = a
  a.apart(419, (R) => {
    // le socle de pierres sèches, sa dalle
    m.boite(0, 0, 0, 1.14, 0.3, 1, MAT.MOELLON, C.pierreClaire)
    for (let i = 0; i < 11; i++) {
      const b = (i / 11) * 2 * PI
      const q = 1 / Math.max(Math.abs(sin(b)) / 0.6, Math.abs(cos(b)) / 0.53)
      eclat(m, R, sin(b) * q, -0.02, cos(b) * q, 0.12 + R() * 0.05, MAT.ROCHE, nuancer(C.pierre, 0.82 + R() * 0.3), 0.1, 0.62)
    }
    madrier(m, [-0.6, 0.34, 0], [0.6, 0.34, 0], 1.04, 0.1, nuancer(C.pierreClaire, 0.95), { mat: MAT.ROCHE, ch: 0.03 })

    for (const s of [-1, 1]) {
      for (const [z, r] of [[0.46, 0.066], [-0.42, 0.058]]) {
        tourner(m, s * 0.58, -0.05, z, [[r * 1.3, 0], [r * 1.25, 0.38], [r, 0.44], [r * 1.05, 0.9], [r * 1.35, 0.95], [r * 1.35, 1.12], [r, 1.17], [r * 0.95, 1.72], [r * 1.5, 1.86], [r * 1.5, 2.02]], 9, MAT.BOIS, (b, y) => nuancer(z > 0 && y > 0.94 && y < 1.13 ? P.rouge : z > 0 && y > 1.8 ? P.ocre : meler(C.bois, C.boisClair, 0.4 + 0.4 * flou(b * 2, y * 3)), 0.88 + 0.16 * flou(b * 3, y * 4, s)))
      }
      madrier(m, [s * 0.58, 2.02, -0.66], [s * 0.58, 2.02, 0.74], 0.1, 0.12, C.bois, { ch: 0.02 })
    }
    for (const z of [-0.42, 0.46]) madrier(m, [-0.86, 2.1, z], [0.86, 2.1, z], 0.11, 0.13, z > 0 ? P.rouge : C.bois, { ch: 0.02 })
    // le pignon : trois planches peintes, l'œil du dieu au milieu
    for (const [z, d] of [[0.5, 1], [-0.46, -1]]) for (let i = 0; i < 6; i++) {
      const [u0, u1] = [-0.62 + i * 0.207, -0.62 + (i + 1) * 0.207 - 0.012]
      const y = (u: number) => 2.16 + 0.64 * (1 - Math.abs(u) / 0.68)
      const q: [V3, V3, V3, V3] = [[u0, 2.15, z], [u1, 2.15, z], [u1, y(u1), z], [u0, y(u0), z]]
      const t = nuancer(meler(C.boisClair, C.creme, 0.35), 0.82 + R() * 0.25)
      if (d > 0) m.quad(q[1], q[2], q[3], q[0], MAT.BOIS, t, i, 0)
      else m.quad(q[0], q[3], q[2], q[1], MAT.BOIS, t, i, 0)
    }
    for (const s of [-1, 1]) {
      // les rampants dépassent et se croisent en cornes
      madrier(m, [s * 0.98, 1.98, 0.58], [-s * 0.19, 3.08, 0.58], 0.11, 0.05, P.rouge, { haut: [0, 0, 1], ch: 0.012 })
      madrier(m, [s * 0.98, 1.98, -0.54], [-s * 0.19, 3.08, -0.54], 0.1, 0.05, C.bois, { haut: [0, 0, 1], ch: 0.012 })
    }
    rosace(m, 0, 2.4, 0.505, 0.15, 8, MAT.UNI, P.rouge, P.ocre)
    a.dans(0, 0, 0.02, PI / 2, () => m.toit(0, 2.12, 0, 0.92, 1.24, 0.68, MAT.CHAUME, meler(P.chaume, [184, 150, 94], 0.5), C.boisClair, MAT.BOIS, 0.17))
    // le dieu : un tronc à peine dégrossi, deux yeux de nacre, un collier, un manteau
    tourner(m, 0, 0.39, -0.02, [[0.22, 0], [0.2, 0.1], [0.17, 0.5], [0.15, 0.64], [0.21, 0.86], [0.2, 0.96], [0.09, 1.04], [0.085, 1.09], [0.125, 1.17], [0.13, 1.29], [0.105, 1.4], [0, 1.44]], 13, MAT.BOIS, (b, y) => nuancer(y > 1.3 ? [92, 54, 36] : meler(C.boisClair, C.bois, 0.5 + 0.4 * flou(b * 3, y * 4)), 0.9 + 0.14 * flou(b * 4, y * 7, 3)), { ez: 0.72, fin: 2, relief: (b, y) => (y > 0.08 && y < 0.6 ? 0.008 * sin(b * 14) : 0) })
    for (const s of [-1, 1]) {
      fil(m, [[s * 0.19, 1.27, 0, 0.05], [s * 0.21, 1.04, 0.05, 0.042], [s * 0.08, 0.96, 0.17, 0.034], [s * 0.03, 1.0, 0.18, 0.03]], MAT.BOIS, C.boisClair, 6, { bouts: true })
      m.sphere(s * 0.042, 1.66, 0.082, 0.016, MAT.UNI, [214, 196, 160], 6)
      m.sphere(s * 0.042, 1.66, 0.092, 0.009, MAT.UNI, C.noir, 5)
      fil(m, [[s * 0.085, 1.69, 0.072, 0.01], [s * 0.045, 1.702, 0.096, 0.016], [s * 0.004, 1.688, 0.1, 0.012]], MAT.BOIS, C.bois, 4)
    }
    // un nez droit d'un seul coup d'herminette, une entaille pour la bouche
    fil(m, [[0, 1.695, 0.1, 0.013], [0, 1.625, 0.118, 0.018], [0, 1.605, 0.098, 0.014]], MAT.BOIS, C.boisClair, 5)
    fil(m, [[-0.035, 1.562, 0.084, 0.006], [0.035, 1.562, 0.084, 0.006]], MAT.UNI, [70, 40, 30], 4)
    tourner(m, 0, 0.42, -0.03, [[0.27, 0], [0.245, 0.3], [0.225, 0.62], [0.25, 0.86], [0.15, 1.0]], 14, MAT.TISSU, (b, y) => (y < 0.12 ? C.creme : nuancer(P.rouge, 0.86 + 0.2 * sin(b * 7))), { ez: 0.8, relief: (b) => (cos(b) > 0.72 ? -0.05 : 0.014 * sin(b * 7)) })
    a.fin(({ m }) => {
      for (let i = 0; i < 13; i++) {
        const b = -1.1 + i * 0.183
        m.sphere(sin(b) * 0.155, 1.4 - cos(b) * 0.1, 0.03 + cos(b) * 0.145, 0.018, MAT.UNI, i % 3 ? P.bleu : C.or, 5)
      }
      guirlande(m, [-0.56, 2.0, 0.56], [0.56, 2.0, 0.56], 0.17, 0.05, P.feuille, P.rouge, 14)
      // les offrandes au pied : bols, figurines, fleurs séchées
      for (let i = 0; i < 5; i++) {
        const u = -0.42 + i * 0.21
        if (i % 2) m.tour(u, 0.39, 0.4, [[0.03, 0], [0.066, 0.045], [0.058, 0.045], [0, 0.02]], 9, MAT.UNI, nuancer(C.argile, 0.85 + i * 0.05))
        else m.galbe(u, 0.39, 0.4, [[0.035, 0], [0.022, 0.05], [0.032, 0.09], [0.013, 0.115], [0.02, 0.14], [0, 0.155]], 7, MAT.UNI, nuancer([188, 122, 84], 0.85 + i * 0.05), 0.7, 1)
      }
      for (let i = 0; i < 6; i++) bandelette(m, (i % 2 ? 1 : -1) * 0.58, 1.72 - (i >> 1) * 0.05, 0.53 + (i >> 1) * 0.012, 0.42 + (i % 3) * 0.12, [P.rouge, C.creme, P.ocre][i % 3])
    })
  })
}
/** une bandelette de laine nouée à une branche ou à un poteau : elle flotte par le bas */
export function bandelette(m: Maillage, x: number, y: number, z: number, l: number, t: Teinte, b = 0): void {
  const N = 4
  const [c, s] = [cos(b), sin(b)]
  const p = (i: number, e: number): V3 => {
    const v = i / N
    const d = 0.03 * sin(v * 5 + x * 9) * v
    return [x + (e * 0.032 + d) * c, y - v * l, z - (e * 0.032 + d) * s + 0.03 * v * sin(v * 4 + y * 7)]
  }
  for (let i = 0; i < N; i++) m.panneau([p(i + 1, -1), p(i + 1, 1), p(i, 1), p(i, -1)], [[0, (i + 1) * 0.1], [0.07, (i + 1) * 0.1], [0.07, i * 0.1], [0, i * 0.1]], [s, 0, c], MAT.TISSU, nuancer(t, 0.9 + (i % 2) * 0.12), [((i + 1) / N) * 220, ((i + 1) / N) * 220, (i / N) * 220, (i / N) * 220])
  m.sphere(x, y, z, 0.026, MAT.TISSU, t, 5)
}
/** l'autel : des pierres levées sans mortier, une table lourde, deux cornes, la cendre des ans */
export function autelBrut(a: Atelier, x: number, z: number): void {
  const { m } = a
  a.dans(x, 0, z, 0, () => a.apart(523, (R) => {
    // un fruit de pierres sèches : plus large du pied, et les plus grosses en bas
    const T0: [number, number][] = [[-0.92, 0.48], [0.92, 0.48], [0.92, -0.48], [-0.92, -0.48]]
    for (let k = 0; k < 4; k++) {
      const [p, q] = [T0[k], T0[(k + 1) % 4]]
      nappe(m, [[p[0], -0.06, p[1]], [q[0], -0.06, q[1]], [q[0] * 0.86, 0.7, q[1] * 0.8], [p[0] * 0.86, 0.7, p[1] * 0.8]], k % 2 ? 5 : 9, 4, MAT.MOELLON, (u, v) => nuancer(C.pierreClaire, 0.86 + 0.14 * v + 0.14 * flou(u * 8, v * 4, k)), { u0: k * 2.3, relief: (u, v) => 0.028 * flou(u * 9, v * 5, k) })
    }
    for (let i = 0; i < 15; i++) {
      const b = (i / 15) * 2 * PI
      const q = 1 / Math.max(Math.abs(sin(b)) / 0.98, Math.abs(cos(b)) / 0.54)
      eclat(m, R, sin(b) * q, -0.03, cos(b) * q, 0.14 + R() * 0.07, MAT.ROCHE, nuancer(meler(C.pierre, C.pierreClaire, R()), 0.78 + R() * 0.3), 0.13, 0.62)
    }
    nappe(m, [[-0.98, 0.86, 0.52], [0.98, 0.86, 0.5], [0.95, 0.88, -0.5], [-0.97, 0.88, -0.5]], 9, 5, MAT.ROCHE, (u, v) => meler(nuancer(C.pierreClaire, 0.9 + 0.16 * flou(u * 7, v * 5)), SUIE, 0.75 * Math.exp(-(((u - 0.5) / 0.2) ** 2 + ((v - 0.5) / 0.28) ** 2))), { relief: (u, v) => 0.014 * flou(u * 8, v * 6, 2) - 0.03 * Math.exp(-(((u - 0.5) / 0.2) ** 2 + ((v - 0.5) / 0.3) ** 2)) })
    // la tranche de la table, épaufrée
    const T: [number, number][] = [[-0.98, 0.52], [0.98, 0.5], [0.95, -0.5], [-0.97, -0.5]]
    for (let k = 0; k < 4; k++) {
      const [p, q] = [T[k], T[(k + 1) % 4]]
      nappe(m, [[p[0] * 0.95, 0.68, p[1] * 0.93], [q[0] * 0.95, 0.68, q[1] * 0.93], [q[0], 0.868, q[1]], [p[0], 0.868, p[1]]], k % 2 ? 5 : 9, 2, MAT.ROCHE, (u, v) => nuancer(C.pierreClaire, 0.72 + v * 0.2 + 0.14 * flou(u * 9, v * 3, k)), { relief: (u, v) => 0.02 * flou(u * 11, v * 4, k + 1) })
    }
    for (const s of [-1, 1]) {
      // les cornes de consécration, signe des dieux de la mer d'en face
      const c = (y: number, e: number, r: number) => [s * (0.66 + e), 0.86 + y, 0, r]
      fil(m, [c(-0.03, -0.04, 0.1), c(0.08, 0, 0.092), c(0.2, 0.09, 0.074), c(0.33, 0.13, 0.05), c(0.46, 0.12, 0.016)], MAT.ROCHE, (k) => nuancer(C.pierreClaire, 0.82 + k * 0.05), 8, { bouts: true })
    }
    for (let i = 0; i < 5; i++) {
      const b = i * 1.257
      fil(m, [[cos(b) * 0.27, 0.9, sin(b) * 0.17, 0.036], [cos(b) * 0.05, 1.02, sin(b) * 0.04, 0.022]], MAT.BOIS, i % 2 ? [48, 36, 30] : [84, 62, 46], 5, { bouts: true })
    }
    talus(m, R, 0, 0.85, 0, 0.34, 0.06, MAT.UNI, [112, 104, 96], { seg: 10, rangs: 2, ez: 0.65 })
  }))
}
/** une pierre dressée des anciens : gauche, moussue au nord, frottée d'huile et d'ocre à hauteur de main */
export function menhir(m: Maillage, h: number, g: number): void {
  const [w, d] = [0.3 + hasard(g, 1) * 0.12, 0.17 + hasard(g, 2) * 0.06]
  const N = 11
  const J = 7
  const p = (j: number, i: number): V3 => {
    const v = j / J
    const b = (i / N) * 2 * PI
    const q = (1 - 0.32 * v ** 1.6) * (v > 0.99 ? 0.35 : v > 0.84 ? 0.78 : 1) * (1 + 0.14 * flou(b * 1.3, v * 2.4, g) + 0.05 * flou(b * 4, v * 7, g + 3))
    const c = Math.abs(cos(b)) ** 0.7 * Math.sign(cos(b))
    const s = Math.abs(sin(b)) ** 0.7 * Math.sign(sin(b))
    return [s * w * q + (hasard(g, 5) - 0.5) * 0.3 * v, -0.12 + v * (h + 0.12) + (v > 0.8 ? 0.08 * sin(b + g) * (1 - v) * 4 : 0), c * d * q + (hasard(g, 6) - 0.5) * 0.2 * v]
  }
  const base = m.n
  for (let j = 0; j <= J; j++) for (let i = 0; i <= N; i++) {
    const w1 = i % N
    const [A, B, D, E] = [p(j, w1 + 1), p(j, w1 - 1), p(Math.min(J, j + 1), w1), p(Math.max(0, j - 1), w1)]
    const [X, Y] = [[A[0] - B[0], A[1] - B[1], A[2] - B[2]], [D[0] - E[0], D[1] - E[1], D[2] - E[2]]]
    const n: V3 = j === J ? [0, 1, 0] : norm([X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]])
    const q = p(j, w1)
    const ocre = cos((w1 / N) * 2 * PI) > 0.55 && Math.abs(q[1] - h * 0.62) < 0.17 ? 0.55 : 0
    m.sommet(q, n, meler(nuancer(meler(C.pierreClaire, [150, 146, 118], 0.5 + 0.5 * flou(w1, j, g)), 0.86 + 0.22 * flou(w1 * 1.7, j * 1.3, g + 1)), P.rouge, ocre), (i / N) * 1.4, q[1], MAT.ROCHE)
  }
  for (let j = 0; j < J; j++) for (let i = 0; i < N; i++) {
    const k = base + j * (N + 1) + i
    m.idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1)
  }
}
