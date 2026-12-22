import { MAT, type Maillage, type Teinte } from './maillage'
import { cross, norm, type V3 } from './maths'
import { houppier, tronc, type Saison3D } from './plantes'

/*
 * ═══════════════════════════ LES ARBRES EN FLEURS ═══════════════════════════
 *
 * L'amandier de Troade, l'arbre de Judée et le tamaris du Scamandre. La charpente
 * d'abord : elle se divise comme pousse un arbre, chaque branche cherchant sa
 * lumière. Les fleurs viennent ensuite le long du bois jeune, et l'on voit le
 * ciel entre elles. `loin` : le même arbre pour l'horizon, vingt fois plus léger.
 */

interface Port {
  haut: number
  /** ouverture de la fourche, et goût pour l'horizontale */
  ouvert: number
  plat: number
  fourches: number
  ordres: number
  rayon: number
  ecorce: Teinte
}
const PORT: Record<Arbre, Port> = {
  amandier: { haut: 1.35, ouvert: 0.62, plat: 0.32, fourches: 4, ordres: 5, rayon: 0.17, ecorce: [92, 70, 58] },
  judee: { haut: 0.8, ouvert: 0.74, plat: 0.42, fourches: 4, ordres: 5, rayon: 0.14, ecorce: [84, 62, 54] },
  tamaris: { haut: 0.55, ouvert: 0.6, plat: 0.12, fourches: 5, ordres: 4, rayon: 0.11, ecorce: [104, 74, 58] },
}
export const ARBRES = ['amandier', 'judee', 'tamaris'] as const
export type Arbre = (typeof ARBRES)[number]

/** les corolles d'une saison : clair, foncé, et ce qu'il en reste ; null quand l'arbre porte ses feuilles */
const CORSAGE: Record<Arbre, Record<Saison3D, { fleurs?: [Teinte, Teinte]; feuilles?: Teinte }>> = {
  amandier: {
    printemps: { fleurs: [[255, 244, 242], [250, 196, 206]] },
    ete: { feuilles: [112, 136, 66] },
    automne: { feuilles: [206, 142, 52] },
    hiver: {},
  },
  judee: {
    printemps: { fleurs: [[250, 176, 204], [226, 104, 154]] },
    ete: { feuilles: [116, 140, 78] },
    automne: { feuilles: [214, 160, 58] },
    hiver: {},
  },
  tamaris: {
    printemps: { fleurs: [[252, 206, 216], [236, 150, 178]] },
    ete: { fleurs: [[250, 190, 206], [226, 132, 166]] },
    automne: { feuilles: [196, 132, 62] },
    hiver: {},
  },
}

export function arbre(m: Maillage, e: Arbre, saison: Saison3D, loin = false): void {
  const R = m.rnd
  const o = PORT[e]
  const { fleurs, feuilles } = CORSAGE[e][saison]
  const jeunes: { a: V3; b: V3; w: number }[] = []
  const seg = (r: number) => (loin ? 3 : r > 0.09 ? 9 : r > 0.04 ? 6 : r > 0.016 ? 4 : 3)
  /** une branche : une ligne qui ploie, puis se divise */
  const pousser = (p: V3, d: V3, l: number, r: number, ordre: number): void => {
    const n = ordre < 2 ? 3 : 2
    const q: [number, number, number, number][] = [[...p, r]]
    let c = p
    let v = d
    for (let i = 1; i <= n; i++) {
      v = norm([v[0] + (R() - 0.5) * 0.34, v[1] + (R() - 0.5) * 0.24 + (ordre > 1 ? 0.05 : 0.1), v[2] + (R() - 0.5) * 0.34])
      c = [c[0] + (v[0] * l) / n, c[1] + (v[1] * l) / n, c[2] + (v[2] * l) / n]
      q.push([...c, r * (1 - (i / n) * 0.36)])
    }
    if (!loin || ordre < 3) tronc(m, q, seg(r), ordre < 2 ? 0.14 : 0.05, o.ecorce, loin || ordre > 1 ? 1 : 2, R() * 6)
    if (ordre >= o.ordres - 3) jeunes.push({ a: [q[0][0], q[0][1], q[0][2]], b: c, w: ordre === o.ordres ? 1 : ordre === o.ordres - 1 ? 0.8 : 0.32 })
    if (ordre >= o.ordres) return
    const f = ordre === 0 ? o.fourches : R() < 0.35 ? 3 : 2
    const de = R() * 6.28
    for (let i = 0; i < f; i++) {
      const a = de + (i / f) * 6.283 + (R() - 0.5) * 0.6
      const u = norm(cross(v, Math.abs(v[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]))
      const w = cross(v, u)
      const k = o.ouvert * (0.75 + R() * 0.5) * (ordre === 0 ? 1.1 : 1)
      const s: V3 = [v[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * k, (v[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * k) * (1 - o.plat * (ordre > 0 ? 1 : 0.3)), v[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * k]
      pousser(c, norm(s), l * (ordre === 0 ? 0.92 : 0.74) * (0.82 + R() * 0.36), r * (ordre === 0 ? 0.62 : 0.6), ordre + 1)
    }
  }
  const pied: [number, number, number, number][] = [[0, -0.35, 0, o.rayon * 1.75], [0.02, 0.1, 0, o.rayon * 1.18], [0.07, o.haut * 0.55, 0.04, o.rayon]]
  tronc(m, pied, loin ? 4 : 11, 0.18, o.ecorce, loin ? 1 : 2)
  pousser([0.07, o.haut * 0.55, 0.04], norm([0.08, 1, 0.05]), o.haut * 0.75, o.rayon, 0)

  // la couronne, mesurée : le dedans est à l'ombre
  let [y0, y1, rr] = [9, 0, 0]
  for (const { b } of jeunes) {
    y0 = Math.min(y0, b[1])
    y1 = Math.max(y1, b[1])
    rr = Math.max(rr, Math.hypot(b[0], b[2]))
  }
  if (feuilles) {
    const nb = loin ? 3 : 7
    for (const { b, w } of jeunes) if (w > 0.7 && (!loin || R() < 0.5)) houppier(m, b, loin ? [0.5, 0.36, 0.5] : [0.34, 0.26, 0.34], nb, loin ? 0.3 : 0.15, feuilles, { bouquets: 1, large: 0.55, long: 1.3, monte: 0.05, clair: 1.1 })
    return
  }
  if (!fleurs) return
  const total = jeunes.reduce((s, j) => s + j.w * Math.hypot(j.b[0] - j.a[0], j.b[1] - j.a[1], j.b[2] - j.a[2]), 0)
  const nb = loin ? 420 : 4200
  const taille = loin ? 0.3 : 0.105
  for (const { a, b, w } of jeunes) {
    const n = (nb * w * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) / total
    for (let i = 0; i < Math.floor(n + R()); i++) {
      const k = R()
      const an = R() * 6.28
      const v = R() * 2 - 1
      const s = Math.sqrt(1 - v * v)
      const n3: V3 = [Math.cos(an) * s, v, Math.sin(an) * s]
      const e2 = (loin ? 0.2 : 0.15) * Math.cbrt(R())
      const c: V3 = [a[0] + (b[0] - a[0]) * k + n3[0] * e2, a[1] + (b[1] - a[1]) * k + n3[1] * e2, a[2] + (b[2] - a[2]) * k + n3[2] * e2]
      const u = norm(cross(n3, Math.abs(n3[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
      const q = cross(n3, u)
      const T = taille * (0.62 + R() * 0.76)
      const pt = (x: number, y: number): V3 => [c[0] + (u[0] * x + q[0] * y) * T, c[1] + (u[1] * x + q[1] * y) * T, c[2] + (u[2] * x + q[2] * y) * T]
      const dehors = Math.min(1, Math.hypot(Math.hypot(c[0], c[2]) / rr, Math.max(0, (c[1] - y0) / (y1 - y0 || 1)) * 0.9))
      const f = Math.min(1, Math.max(0, R() * 0.75 + (1 - dehors) * 0.5))
      const lum = 0.7 + 0.34 * dehors
      const t = fleurs[0].map((x, i2) => Math.min(255, (x + (fleurs[1][i2] - x) * f) * lum)) as unknown as Teinte
      m.panneau([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], [[-1, -1], [1, -1], [1, 1], [-1, 1]], norm([n3[0] * 0.6 + (c[0] / rr) * 0.7, n3[1] * 0.6 + 0.5, n3[2] * 0.6 + (c[2] / rr) * 0.7]), MAT.PETALE, t, [150, 150, 150, 150])
    }
  }
}
