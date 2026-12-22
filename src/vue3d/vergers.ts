import { MAT, type Maillage, type Teinte } from './maillage'
import { cross, norm, type V3 } from './maths'
import { houppier, tronc, type Saison3D } from './plantes'

/*
 * ═══════════════════════════ LES ARBRES DU VERGER ═══════════════════════════
 *
 * La charpente d'abord : elle se divise comme pousse un arbre, chaque branche
 * cherchant sa lumière. Le feuillage vient ensuite sur le bois jeune, et l'on
 * voit le ciel entre les branches. `loin` : le même arbre pour l'horizon, bien
 * plus léger.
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
  grenadier: { haut: 0.6, ouvert: 0.7, plat: 0.2, fourches: 5, ordres: 4, rayon: 0.09, ecorce: [116, 92, 72] },
}
/** ceux qu'on taille ici, ramure et feuillage fins : ils ont un modèle de près et un d'horizon */
export const ARBRES = ['grenadier'] as const
export type Arbre = (typeof ARBRES)[number]

/** ce que porte l'arbre à chaque saison ; `fruits` : les fleurs écarlates du grenadier, puis ses grenades */
const PARURE: Record<Arbre, Record<Saison3D, { feuilles?: Teinte; fruits?: Teinte }>> = {
  grenadier: {
    printemps: { feuilles: [118, 142, 62], fruits: [214, 62, 34] },
    ete: { feuilles: [106, 132, 58], fruits: [222, 70, 36] },
    automne: { feuilles: [206, 158, 56], fruits: [168, 44, 36] },
    hiver: {},
  },
}

export function arbre(m: Maillage, e: Arbre, saison: Saison3D, loin = false): void {
  const R = m.rnd
  const o = PORT[e]
  const { feuilles, fruits } = PARURE[e][saison]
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

  if (!feuilles) return
  for (const { b, w } of jeunes) {
    if (w < 0.7) continue
    if (!loin || R() < 0.5) houppier(m, b, loin ? [0.46, 0.34, 0.46] : [0.32, 0.25, 0.32], loin ? 3 : 9, loin ? 0.28 : 0.12, feuilles, { bouquets: 1, large: 0.5, long: 1.35, monte: 0.08, clair: 1.12 })
    if (fruits && !loin && R() < 0.3) m.sphere(b[0] + (R() - 0.5) * 0.3, b[1] - 0.08, b[2] + (R() - 0.5) * 0.3, saison === 'automne' ? 0.048 : 0.026, MAT.UNI, fruits, 6)
  }
}
