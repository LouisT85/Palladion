import { alea } from '../components/map/art'
import { type BuildingId } from '../game/types'
import { MAT, Maillage } from './maillage'
import { borne, bruit, cross, fbm, mix, norm, sub, type V3 } from './maths'
import { arbre, ARBRES, type Arbre } from './vergers'
import { border as margeller, MARGELLES, pierrer } from './rues'
import { CLOTURES, clore, courbe, DEMI_VOIE, ecart, VARIANTES, type Point } from './voirie'
import { fleurir, fleurirPre, FLEURS, herbesFolles, lame } from './fleurs'
import { ROUTES, surPont, LIEUX, auLarge, hauteur, lit, parcelles, ENCLOS, versRoute, voirie, type PlanSol } from './terrain'
import type { Voirie } from './rues'

// ── Les plantes ──────────────────────────────────────────────────────────────

type RVB = readonly [number, number, number]
const teinte = (r: number, v: number, b: number): RVB => [borne(r, 0, 255), borne(v, 0, 255), borne(b, 0, 255)]

/**
 * Une masse de feuillage. Pas une boule : des bouquets serrés autour de points
 * tirés sur l'ellipsoïde, avec du ciel entre eux. Chaque rameau est éclairé comme
 * un morceau de SON bouquet, puis assombri selon sa place dans l'arbre.
 */
export function houppier(
  m: Maillage, [x, y, z]: V3, [rx, ry, rz]: V3, nb: number, taille: number, t: RVB,
  o: { bouquets?: number; large?: number; long?: number; monte?: number; clair?: number; vent?: number } = {},
): void {
  const R = m.rnd
  const nq = o.bouquets ?? 9
  const monte = o.monte ?? 0.1
  for (let q = 0; q < nq; q++) {
    // une spirale de points réguliers, un peu bousculés
    const h = 1 - (2 * (q + 0.5)) / nq
    const a0 = q * 2.39996 + R() * 0.7
    const s0 = Math.sqrt(1 - h * h)
    const k0 = nq === 1 ? 0 : 0.5 + R() * 0.24
    const c0: V3 = [x + Math.cos(a0) * s0 * rx * k0, y + h * ry * k0, z + Math.sin(a0) * s0 * rz * k0]
    const e = nq === 1 ? 1 : 0.44 + R() * 0.16
    const ton = 0.88 + R() * 0.24
    for (let i = 0; i < nb / nq; i++) {
      const v = R() * 2 - 1
      const a = R() * Math.PI * 2
      const s = Math.sqrt(1 - v * v)
      const k = 0.55 + 0.45 * Math.sqrt(R())
      const n: V3 = norm([Math.cos(a) * s, v * 0.9 + 0.15, Math.sin(a) * s])
      const c: V3 = [c0[0] + Math.cos(a) * s * rx * e * k, c0[1] + v * ry * e * k * 1.1, c0[2] + Math.sin(a) * s * rz * e * k]
      // le rameau part vers le dehors et vers le haut
      const w: V3 = norm([n[0] + (R() - 0.5) * 1.3, n[1] * 0.6 + monte * 2 + (R() - 0.5) * 1.3, n[2] + (R() - 0.5) * 1.3])
      const u: V3 = norm([w[1] * n[2] - w[2] * n[1] + (R() - 0.5) * 0.5, w[2] * n[0] - w[0] * n[2] + (R() - 0.5) * 0.5 + 0.01, w[0] * n[1] - w[1] * n[0] + (R() - 0.5) * 0.5])
      const T = taille * (0.65 + R() * 0.7)
      const [l, g] = [T * (o.large ?? 0.8), T * (o.long ?? 1.15)]
      const pt = (p: number, r: number): V3 => [c[0] + u[0] * p * l + w[0] * r * g, c[1] + u[1] * p * l + w[1] * r * g, c[2] + u[2] * p * l + w[2] * r * g]
      const haut = borne((c[1] - y) / ry, -1, 1) * 0.5 + 0.5
      const dehors = borne(Math.hypot((c[0] - x) / rx, (c[1] - y) / ry, (c[2] - z) / rz), 0, 1)
      const lum = (0.4 + 0.42 * haut + 0.22 * (v * 0.5 + 0.5)) * (0.5 + 0.5 * dehors) * ton * (0.84 + R() * 0.32) * (o.clair ?? 1.05)
      // l'ombre tire vers le bleu, la cime vers le jaune
      const f = haut * dehors
      m.panneau([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], [[-1, -1], [1, -1], [1, 1], [-1, 1]], norm([n[0] + (R() - 0.5) * 0.5, n[1] + (R() - 0.5) * 0.5, n[2] + (R() - 0.5) * 0.5]), MAT.FEUILLE, teinte(t[0] * lum * (0.86 + 0.24 * f), t[1] * lum * (0.95 + 0.08 * f), t[2] * lum * (1.12 - 0.26 * f)), o.vent === 0 ? [0, 0, 0, 0] : [110, 170, 255, 170])
    }
  }
}

/** un tronc noueux : `p` ses nœuds (position, rayon) de la souche à la cime, `noeud` la profondeur des côtes */
export function tronc(m: Maillage, p: [number, number, number, number][], seg: number, noeud: number, t: RVB, fin = 2, ph = 0, mat: number = MAT.BOIS): void {
  // on affine la ligne : une branche tourne, elle ne se plie pas
  const q = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]
  const l: number[][] = [p[0]]
  for (let i = 0; i < p.length - 1; i++)
    for (let k = 1; k <= fin; k++) {
      const u = k / fin
      l.push([0, 1, 2, 3].map((d) => {
        const [a, b, c, e] = [q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d]]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
      }))
    }
  const an = l.map((c, i) => {
    const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]]
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const u = norm(cross(Math.abs(d[1]) > 0.55 ? [0, 0, 1] : [0, 1, 0], d))
    const v = cross(d, u)
    return Array.from({ length: seg }, (_, s): V3 => {
      const w = (s / seg) * Math.PI * 2
      const r = Math.max(0.004, c[3]) * (1 + noeud * (Math.sin(w * 3 + i * 0.7 + ph) * 0.55 + Math.sin(w * 5 - i * 1.1 + ph * 2) * 0.45))
      return [c[0] + (u[0] * Math.cos(w) + v[0] * Math.sin(w)) * r, c[1] + (u[1] * Math.cos(w) + v[1] * Math.sin(w)) * r, c[2] + (u[2] * Math.cos(w) + v[2] * Math.sin(w)) * r]
    })
  })
  const base = m.n
  let lon = 0
  an.forEach((r, i) => {
    if (i) lon += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2])
    for (let s = 0; s <= seg; s++) {
      const k = s % seg
      const n = norm(cross(sub(r[(k + 1) % seg], r[(k + seg - 1) % seg]), sub(an[Math.min(an.length - 1, i + 1)][k], an[Math.max(0, i - 1)][k])))
      // les creux de l'écorce sont plus sombres que les côtes
      const e = Math.hypot(r[k][0] - l[i][0], r[k][1] - l[i][1], r[k][2] - l[i][2]) / Math.max(0.004, l[i][3])
      const f = borne(0.95 + (e - 1) * 1.8, 0.55, 1.25)
      m.sommet(r[k], n, teinte(t[0] * f, t[1] * f, t[2] * f), lon, (s / seg) * l[i][3] * 6.28, mat)
    }
  })
  for (let i = 0; i < an.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const j = base + i * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}

export type Saison3D = 'printemps' | 'ete' | 'automne' | 'hiver'
export const ESSENCES = ['cypres', 'olivier', 'chene', 'pin', 'parasol', 'figuier', 'buisson', 'laurier', 'lavande', 'haute', 'grenadier'] as const
export type Essence = (typeof ESSENCES)[number]

const ECORCE: RVB = [118, 98, 76]
const GRIS: RVB = [138, 126, 106]

export function plante(e: Essence, saison: Saison3D): Maillage {
  const m = new Maillage(11 + ESSENCES.indexOf(e))
  dresser(m, e, saison)
  return m
}
/** ceux dont le modèle est trop fin pour l'horizon : on en taille un second, voir `BANDES` */
export const FLEURIS = ARBRES
export function planteLoin(e: Arbre, saison: Saison3D): Maillage {
  const m = new Maillage(11 + ESSENCES.indexOf(e))
  arbre(m, e, saison, true)
  return m
}
/** fait pousser une plante dans un maillage existant : l'arbre d'une cour appartient à la cour */
export function dresser(m: Maillage, e: Essence, saison: Saison3D): void {
  const R = m.rnd
  const hiver = saison === 'hiver'
  const fleuri = saison === 'ete' || saison === 'printemps'
  if (e === 'cypres') {
    // une flamme étroite, faite de rameaux dressés, un peu dépeignée
    tronc(m, [[0, -0.3, 0, 0.17], [0.02, 0.5, 0, 0.12], [0, 1.4, 0.02, 0.07]], 7, 0.12, ECORCE)
    for (let i = 0; i < 9; i++) {
      const u = i / 8
      const r = 0.5 * Math.pow(Math.sin(Math.PI * (0.16 + u * 0.8)), 0.75) * (1 - u * 0.42)
      houppier(m, [(R() - 0.5) * 0.12, 0.72 + u * 4.55, (R() - 0.5) * 0.12], [r, 0.52, r], 74 - i * 3, 0.21, [74, 92, 54], { bouquets: 4, large: 0.52, long: 1.35, monte: 0.9 })
    }
    houppier(m, [0.02, 5.6, 0], [0.09, 0.32, 0.09], 16, 0.16, [84, 100, 58], { bouquets: 1, large: 0.45, long: 1.3, monte: 1.4 })
  } else if (e === 'olivier') {
    // deux siècles de vent : une souche large, un fût qui se tord et se dédouble
    tronc(m, [[0, -0.25, 0, 0.42], [0.03, 0.08, 0.02, 0.3], [0.12, 0.42, 0.06, 0.23], [0.02, 0.78, 0.13, 0.21], [-0.12, 1.02, 0.06, 0.17]], 12, 0.24, GRIS, 3)
    const br: [number, number, number, number][][] = [
      [[-0.08, 0.95, 0.07, 0.15], [-0.36, 1.25, 0.12, 0.11], [-0.46, 1.62, -0.05, 0.08], [-0.86, 2.02, -0.02, 0.04]],
      [[-0.06, 0.9, 0.06, 0.14], [0.26, 1.2, 0, 0.11], [0.42, 1.56, 0.18, 0.08], [0.84, 1.98, 0.12, 0.035]],
      [[-0.1, 1, 0.04, 0.12], [-0.04, 1.4, -0.24, 0.08], [0.14, 1.85, -0.42, 0.05], [0.1, 2.3, -0.62, 0.025]],
      [[0.4, 1.5, 0.16, 0.06], [0.28, 1.85, 0.44, 0.04], [0.02, 2.2, 0.66, 0.02]],
    ]
    br.forEach((b, i) => tronc(m, b, 7, 0.16, GRIS, 2, i))
    const t: V3 = hiver ? [138, 144, 118] : [152, 158, 118]
    for (const [x, y, z, r, k] of [[-0.88, 2.15, 0, 0.72, 0.92], [0.86, 2.12, 0.14, 0.74, 1], [0.08, 2.46, -0.58, 0.7, 1.05], [0, 2.3, 0.68, 0.68, 0.96], [-0.06, 2.72, 0.02, 0.62, 1.12]])
      houppier(m, [x, y, z], [r, r * 0.66, r], 128, 0.17, [t[0] * k, t[1] * k, t[2] * k], { bouquets: 6, large: 0.6, long: 1.35, monte: 0.15, clair: 1.12 })
  } else if (e === 'chene') {
    tronc(m, [[0, -0.3, 0, 0.42], [0.02, 0.15, 0, 0.27], [0.08, 0.9, 0.05, 0.21], [0.02, 1.7, 0, 0.17], [0.1, 2.6, -0.05, 0.09], [0.05, 3.4, 0, 0.03]], 10, 0.12, ECORCE)
    const bouts: V3[] = [[0.05, 3.7, 0]]
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898 + R() * 0.5
      const y = 1.3 + (i % 3) * 0.42
      const l = 1.15 + R() * 0.45
      const b: V3 = [Math.cos(a) * l, y + 0.75 + R() * 0.75, Math.sin(a) * l]
      tronc(m, [[0.05, y, 0.02, 0.12], [Math.cos(a) * l * 0.45, y + 0.22, Math.sin(a) * l * 0.45, 0.085], [...b, 0.03]], 6, 0.12, ECORCE)
      for (let j = 0; j < (hiver ? 5 : 2); j++) {
        const a2 = a + (R() - 0.5) * 2.4
        const k = 0.6 + j * 0.08
        m.poutre([b[0] * k, y + (b[1] - y) * k, b[2] * k], [b[0] + Math.cos(a2) * 0.6, b[1] + 0.25 + R() * 0.5, b[2] + Math.sin(a2) * 0.6], 0.024, MAT.BOIS, ECORCE, 4, 0.006)
      }
      bouts.push(b)
    }
    if (!hiver) {
      const t: V3 = saison === 'automne' ? [172, 112, 52] : saison === 'printemps' ? [124, 142, 74] : [108, 122, 66]
      bouts.forEach(([x, y, z], i) => {
        const k = 0.88 + (i % 4) * 0.08
        const roux = saison === 'automne' && i % 3 === 1
        houppier(m, [x * 0.95, y + 0.15, z * 0.95], [0.88 + (i % 3) * 0.12, 0.6, 0.88 + (i % 2) * 0.14], 96, 0.2, roux ? [152, 78, 44] : [t[0] * k, t[1] * k, t[2] * k], { bouquets: 6 })
      })
    }
  } else if (e === 'pin') {
    // le pin de l'Ida : un fût droit, des étages irréguliers et clairsemés
    tronc(m, [[0, -0.3, 0, 0.26], [0.03, 0.4, 0, 0.17], [0.1, 2, 0.05, 0.13], [0.05, 3.6, 0, 0.07], [0.08, 4.7, 0, 0.02]], 8, 0.1, [122, 88, 64])
    for (let i = 0; i < 13; i++) {
      const u = i / 12
      const a = i * 2.39996
      const l = (1.35 - u * 1.05) * (0.8 + R() * 0.35)
      const y = 1.25 + u * 3.3
      const b: V3 = [0.06 + Math.cos(a) * l * 0.68, y - 0.06, Math.sin(a) * l * 0.68]
      m.poutre([0.06, y - 0.12, 0], b, 0.036, MAT.BOIS, [104, 76, 56], 4, 0.012)
      houppier(m, [b[0], b[1] + 0.1, b[2]], [0.3 + l * 0.33, 0.24, 0.3 + l * 0.33], 42, 0.21, [84, 102, 62], { bouquets: 4, large: 0.42, long: 1.25, monte: 0.32 })
    }
    houppier(m, [0.08, 4.75, 0], [0.22, 0.42, 0.22], 26, 0.18, [92, 110, 66], { bouquets: 2, large: 0.42, long: 1.25, monte: 0.8 })
  } else if (e === 'parasol') {
    // le parasol du rivage : tout en haut, un nuage plat sur ses baleines
    tronc(m, [[0, -0.3, 0, 0.3], [0.05, 0.3, 0, 0.2], [0.26, 1.5, 0.04, 0.16], [0.2, 2.9, 0.08, 0.14], [0.32, 3.7, 0, 0.11]], 9, 0.1, [134, 96, 70])
    for (let i = 0; i < 9; i++) {
      const a = i * 0.898 + R() * 0.3
      const l = i < 7 ? 1.35 + R() * 0.35 : 0.4
      const b: V3 = [0.32 + Math.cos(a) * l, 4.45 + R() * 0.22 + (i > 6 ? 0.3 : 0), Math.sin(a) * l]
      tronc(m, [[0.31, 3.6, 0, 0.09], [0.32 + Math.cos(a) * l * 0.5, 4.05, Math.sin(a) * l * 0.5, 0.06], [...b, 0.02]], 5, 0.08, [122, 88, 64])
      houppier(m, [b[0], b[1] + 0.16, b[2]], [0.74, 0.32, 0.74], 78, 0.2, [98, 116, 62], { bouquets: 6, large: 0.42, long: 1.2, monte: 0.45 })
    }
  } else if (e === 'figuier') {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.4
      const l = 0.75 + R() * 0.3
      const b: V3 = [Math.cos(a) * l, 1.35 + R() * 0.55, Math.sin(a) * l]
      tronc(m, [[Math.cos(a) * 0.06, -0.2, Math.sin(a) * 0.06, 0.11], [Math.cos(a) * 0.22, 0.5, Math.sin(a) * 0.22, 0.08], [...b, 0.03]], 6, 0.08, [150, 142, 126])
      if (!hiver) houppier(m, [b[0] * 0.95, b[1] + 0.1, b[2] * 0.95], [0.6, 0.44, 0.6], 52, 0.24, saison === 'automne' ? [168, 146, 62] : [112, 134, 66], { bouquets: 5, large: 1.05, long: 1.05, monte: -0.1 })
    }
  } else if (e === 'buisson') {
    houppier(m, [0, 0.32, 0], [0.62, 0.4, 0.56], 120, 0.14, saison === 'automne' ? [146, 116, 66] : [112, 122, 74], { bouquets: 8, monte: 0.3 })
  } else if (e === 'laurier') {
    // le laurier-rose : des gerbes dressées, des bouquets au bout
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996
      const r = 0.11 * Math.sqrt(i)
      const h = 1.15 - r * 0.9 + R() * 0.25
      m.poutre([Math.cos(a) * r * 0.4, -0.05, Math.sin(a) * r * 0.4], [Math.cos(a) * r * 1.5, h, Math.sin(a) * r * 1.5], 0.018, MAT.BOIS, GRIS, 4, 0.008)
      houppier(m, [Math.cos(a) * r * 1.3, h * 0.66, Math.sin(a) * r * 1.3], [0.24, h * 0.42, 0.24], 26, 0.17, [92, 116, 70], { bouquets: 1, large: 0.42, long: 1.4, monte: 0.8 })
      if (fleuri) houppier(m, [Math.cos(a) * r * 1.55, h + 0.06, Math.sin(a) * r * 1.55], [0.13, 0.09, 0.13], 9, 0.075, i % 4 ? [214, 116, 132] : [226, 184, 180], { bouquets: 1, large: 1.1, long: 1, clair: 1.4 })
    }
  } else if (e === 'lavande') {
    houppier(m, [0, 0.14, 0], [0.32, 0.18, 0.32], 44, 0.11, [142, 148, 118], { bouquets: 1, large: 0.4, long: 1.4, monte: 0.8 })
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996
      const r = 0.05 * Math.sqrt(i)
      const b: V3 = [Math.cos(a) * r * 1.5, 0.36 + R() * 0.16 - r * 0.3, Math.sin(a) * r * 1.5]
      const d: V3 = [Math.cos(a) * 0.05 + 0.01, 0.13, Math.sin(a) * 0.05]
      const c: RVB = fleuri ? [118 + R() * 26, 96 + R() * 18, 150 + R() * 20] : [150, 136, 104]
      const w: V3 = [Math.sin(a + i) * 0.024, 0, Math.cos(a + i) * 0.024]
      const q = (s: number, k: number): V3 => [b[0] + d[0] * k + w[0] * s, b[1] + d[1] * k, b[2] + d[2] * k + w[2] * s]
      m.panneau([q(-1, -1.1), q(1, -1.1), q(1, 1), q(-1, 1)], [[-1, -1], [1, -1], [1, 1], [-1, 1]], [0, 0.9, 0.3], MAT.FEUILLE, c, [90, 90, 200, 200])
    }
  } else if (e === 'grenadier') {
    arbre(m, e, saison)
  } else {
    // les herbes folles : hautes, penchées, montées en graine ; rien que des brins fins, voir fleurs.ts
    herbesFolles(m, { n: 11, r: 0.28, h: 0.66, mat: MAT.HERBE, sec: hiver ? 0.95 : saison === 'printemps' ? 0.2 : 0.6, graine: 911 })
  }
}

/** la touffe du pré : elle porte l'herbe au-delà du tapis (gazon.ts), et l'épaissit par endroits sous les pas */
export function touffe(loin = false): Maillage {
  const m = new Maillage(30)
  const R = alea(130)
  for (let i = 0; i < 9; i++) {
    const a = R() * 6.28
    const r = 0.13 * Math.sqrt(R())
    const [h, l, b, g] = [0.13 + R() * 0.17, 0.03 + R() * 0.1, a + (R() - 0.5) * 1.4, 0.0048 + R() * 0.003]
    if (!loin || i % 2 === 0) lame(m, [Math.cos(a) * r, -0.03, Math.sin(a) * r], b, h, l, loin ? g * 2.6 : g, 2, 0.28)
  }
  return m
}

/** une poignée de blé, selon la saison : vert et feuillu au printemps, d'or et l'épi lourd l'été, coupé ras l'automne. Il garde sa propre couleur. */
export function moisson(saison: Saison3D, loin = false): Maillage {
  const m = new Maillage(31)
  const R = alea(131)
  const haut = 0.85
  if (saison === 'automne' || saison === 'hiver') {
    // l'éteule : des chaumes sciés à la faucille, clairs à la coupe, et l'herbe qui revient entre eux
    for (let i = 0; i < 15; i++) {
      const [x, z, h, a, q] = [(R() - 0.5) * 0.34, (R() - 0.5) * 0.15, 0.11 + R() * 0.08, R() * 6.28, R()]
      if (loin && i % 3) continue
      if (i < 12) lame(m, [x, -0.02, z], a, h, 0.03 * q, loin ? 0.02 : 0.0048, 1, 0.16, [222, 190, 122], 0)
      else lame(m, [x, -0.02, z], a, h * 0.8, 0.07, loin ? 0.016 : 0.005, 2, 0.2, [136, 148, 66])
    }
    return m
  }
  const vert = saison === 'printemps'
  const [tigeT, feuilleT, epiT]: RVB[] = vert ? [[104, 132, 62], [86, 124, 56], [138, 158, 88]] : [[214, 182, 116], [204, 174, 112], [234, 198, 124]]
  const nuance = (t: RVB, k: number): RVB => teinte(t[0] * k, t[1] * k, t[2] * k)
  for (let i = 0; i < 11; i++) {
    const [a, x, z] = [R() * 6.28, (R() - 0.5) * 0.36, (R() - 0.5) * 0.17]
    const h = (vert ? 0.42 : 0.6) + R() * 0.16
    const [p, k, u, w] = [0.03 + R() * 0.06, 0.88 + R() * 0.24, R() * 6.28, R()]
    if (loin && i % 3) continue
    // de loin, une seule large lame vaut la tige, sa feuille et son épi
    if (loin) {
      lame(m, [x, -0.03, z], a, h + 0.1, 0.12, 0.036, 2, haut, nuance(vert ? [168, 192, 98] : epiT, k * 0.96), 0.2)
      continue
    }
    const cou: V3 = [x + Math.cos(a) * p, h, z + Math.sin(a) * p]
    lame(m, [x, -0.03, z], a, h * 1.06, p * 1.4, 0.0036, 2, haut, nuance(tigeT, k), 0)
    for (let j = 0; j < (vert ? 3 : 1); j++) {
      const y = h * (0.16 + 0.24 * j + 0.1 * w)
      lame(m, [x + Math.cos(a) * p * 0.2, y, z + Math.sin(a) * p * 0.2], u + j * 2.3, 0.15 + 0.05 * w, 0.13, vert ? 0.0072 : 0.005, 3, haut, nuance(feuilleT, k * (0.9 + 0.1 * j)), vert ? 0.35 : 1.1)
    }
    // l'épi : deux rangs de grains sur leurs barbes, qui penche sous son poids une fois mûr
    const [l, c] = [0.085 + 0.03 * w, vert ? 0.25 : 0.75]
    const d = norm([Math.cos(a) * c, 1, Math.sin(a) * c])
    const bout: V3 = [cou[0] + d[0] * l, cou[1] + d[1] * l, cou[2] + d[2] * l]
    for (const q of [a, a + 1.57]) {
      const e: V3 = [Math.cos(q) * (vert ? 0.0064 : 0.0088), 0, Math.sin(q) * (vert ? 0.0064 : 0.0088)]
      const mil: V3 = [mix(cou[0], bout[0], 0.42), mix(cou[1], bout[1], 0.42), mix(cou[2], bout[2], 0.42)]
      m.panneau([cou, [mil[0] - e[0], mil[1], mil[2] - e[2]], bout, [mil[0] + e[0], mil[1], mil[2] + e[2]]], [[0, 0], [0, 1], [1, 1], [1, 0]], norm([Math.cos(q + 1.57), 0.7, Math.sin(q + 1.57)]), MAT.HERBE, nuance(epiT, k * (q === a ? 1.04 : 0.9)), [200, 225, 255, 225])
      for (const s of [-1, 1]) m.panneau([[mil[0] + e[0] * s, mil[1], mil[2] + e[2] * s], [mil[0] + e[0] * s * 0.5, mil[1] + 0.01, mil[2] + e[2] * s * 0.5], [bout[0] + e[0] * s * 1.9, bout[1] + 0.05, bout[2] + e[2] * s * 1.9], [bout[0] + e[0] * s * 1.9, bout[1] + 0.05, bout[2] + e[2] * s * 1.9]], [[0, 0], [0, 1], [1, 1], [1, 0]], [0, 1, 0], MAT.HERBE, nuance(epiT, k * 1.08), [225, 225, 255, 255])
    }
  }
  return m
}

export interface Semis {
  [cle: string]: Float32Array
}

/** répartit arbres, herbe et blés ; tout est tiré d'une graine fixe */
export function semer(niv: Record<BuildingId, number>, saison: Saison3D, sol: PlanSol, enVille: readonly (readonly [Essence, number, number, number])[] = []): Semis {
  const R = alea(77)
  const l: Record<string, number[]> = { touffe: [], ble: [], rocher: [], fanal: [], about: [], caniveau: [], caillasse0: [], caillasse1: [], ...Object.fromEntries([...ESSENCES, ...FLEURS, ...Array.from({ length: VARIANTES }, (_, i) => `pave${i}`), ...Array.from({ length: MARGELLES }, (_, i) => `margelle${i}`), ...Array.from({ length: CLOTURES }, (_, i) => `cloture${i}`)].map((e) => [e, []])) }
  const douve = niv.remparts >= 3
  const planter = (e: string, x: number, z: number, k: number, y = lit(x, z, douve)) => {
    const t = 0.86 + R() * 0.28
    l[e].push(x, y, z, R() * 6.28, t, t, t * (0.9 + R() * 0.2), k, R() * 6.28, 0, 0, 0)
  }
  const batis = Object.entries(LIEUX).filter(([b]) => b !== 'remparts').map(([, v]) => v)
  const champ = (x: number, z: number) =>
    (Math.abs(x - ENCLOS.x) < 4.5 && Math.abs(z - ENCLOS.z) < 4) || parcelles(4).some((p) => Math.abs(x - p.x) < p.w / 2 + 1.4 && Math.abs(z - p.z) < p.d / 2 + 1.4)
  // une clairière s'ouvre devant la scierie, sinon sa propre forêt la cache
  const clairiere = (x: number, z: number) => Math.abs(x - LIEUX.scierie.x + 2) < 11 && z > LIEUX.scierie.z - 5 && z < LIEUX.scierie.z + 17
  const libre = (x: number, z: number, marge: number) =>
    !clairiere(x, z) &&
    auLarge(x, z) < -7 && !champ(x, z) && versRoute(x, z) > 1.8 + marge * 0.4 && batis.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + marge)
  // la plaine : bosquets clairsemés
  for (let i = 0; i < 900; i++) {
    const a = R() * 6.28
    const r = 43 + Math.pow(R(), 0.8) * 105
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const f = bruit(x * 0.045 + 3, z * 0.045)
    if (f < 0.5 && R() > 0.14) continue
    if (!libre(x, z, 2)) continue
    const nord = z < -30
    const q = R()
    planter(nord ? (q < 0.55 ? 'pin' : q < 0.8 ? 'chene' : 'cypres') : q < 0.36 ? 'olivier' : q < 0.55 ? 'cypres' : q < 0.72 ? 'chene' : q < 0.88 ? 'parasol' : 'buisson', x, z, 0.8 + R() * 0.55)
  }
  // la forêt du bûcheron, qu'il éclaircit à mesure qu'il s'agrandit
  for (let i = 0; i < 190; i++) {
    const a = R() * 6.28
    const r = 7 + R() * 24 + niv.scierie * 0.7
    const x = LIEUX.scierie.x + 5 + Math.cos(a) * r
    const z = LIEUX.scierie.z - 6 + Math.sin(a) * r
    if (Math.hypot(x, z) > 44 && libre(x, z, 0.4)) planter(R() < 0.72 ? 'pin' : 'chene', x, z, 0.85 + R() * 0.6)
  }
  for (let i = 0; i < 260; i++) {
    const a = R() * 6.28
    const r = 41 + R() * 48
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (libre(x, z, 1)) planter(R() < 0.62 ? 'buisson' : 'rocher', x, z, 0.5 + R() * 0.8)
  }
  border(l, niv, saison, sol, libre)
  // en ville : chaque arbre a sa place, voir cite/vie.ts
  for (const [e, x, z, k] of enVille) planter(e, x, z, k, 0)
  // les herbes folles, par nappes, là où personne ne passe
  for (let i = 0; i < 9000; i++) {
    const a = R() * 6.28
    const r = Math.sqrt(R()) * 74
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(r - 33) < 2.6 || auLarge(x, z) > -6 || champ(x, z) || !sol.herbe(x, z)) continue
    if (bruit(x * 0.22 + 9, z * 0.22) < 0.55 + R() * 0.14 || versRoute(x, z) < 1.9) continue
    const y = lit(x, z, douve)
    if (y < -0.2 || (douve && surPont(x, z, 0.5))) continue
    const v = saison === 'hiver' ? 0.8 : 0.85 + R() * 0.25
    const vert = saison === 'printemps' ? 0.8 : saison === 'hiver' ? 0 : R() * 0.6
    l.haute.push(x, y, z, R() * 6.28, (0.6 - vert * 0.17) * v, (0.53 - vert * 0.02) * v, (0.32 - vert * 0.08) * v, (0.75 + R() * 0.5) * (r < 30 ? 0.8 : 1) * (saison === 'hiver' ? 0.7 : 1), R() * 6.28, 0, 0, 0)
  }
  // l'herbe : dense près des murs, là où l'on regarde
  const nbH = 46000
  for (let i = 0; i < nbH; i++) {
    const a = R() * 6.28
    const r = Math.sqrt(R()) * 84
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(r - 33) < 2.3 || auLarge(x, z) > -5.5 || !sol.herbe(x, z)) continue
    const f = fbm(x * 0.13, z * 0.13 + 4, 3)
    if (f < 0.34 + R() * 0.16) continue
    const y = lit(x, z, douve)
    if (y < -0.2 || (douve && surPont(x, z, 0.5))) continue
    l.touffe.push(x, y, z, R() * 6.28, 1, 1, 1, (0.65 + f * 1.15) * (saison === 'hiver' ? 0.65 : 1), R() * 6.28, 0, 0, 0)
  }
  // les blés, semés au sommet des sillons que peint FS_SOL (un tous les 0,44) : verts au printemps, d'or en été, éteule en automne, rien l'hiver
  if (saison !== 'hiver') {
    const G = alea(4407)
    const rang = 6.2832 / 14.28
    for (const p of parcelles(niv.ferme)) {
      const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
      const [ex, ez] = [(p.w * c + p.d * Math.abs(s)) / 2, (p.w * Math.abs(s) + p.d * c) / 2]
      for (let k = Math.ceil((p.z - ez) / rang); k * rang < p.z + ez; k++)
        for (let u = -ex; u < ex; u += 0.25) {
          const [x, z] = [p.x + u + (G() - 0.5) * 0.1, (k + 0.25) * rang + (G() - 0.5) * 0.07]
          const [lu, lv] = [(x - p.x) * c - (z - p.z) * s, (x - p.x) * s + (z - p.z) * c]
          if (Math.abs(lu) > p.w / 2 - 0.14 || Math.abs(lv) > p.d / 2 - 0.14 || G() < 0.03) continue
          // le champ ondule : la terre n'est pas égale partout
          const f = bruit(x * 0.35 + 6, z * 0.35)
          l.ble.push(x, hauteur(x, z), z, (G() - 0.5) * 0.7 + (G() < 0.5 ? 3.14 : 0), 2, 1, 1, 0.78 + f * 0.34 + G() * 0.12, G() * 6.28, 0, 0, 0)
        }
    }
  }
  return Object.fromEntries(Object.entries(l).map(([k, v]) => [k, new Float32Array(v)]))
}

/** la grand-route et ses abords : la chaussée, les talus en fleurs, les oliviers, la clôture et ses lampes */
function border(l: Record<string, number[]>, niv: Record<BuildingId, number>, saison: Saison3D, sol: PlanSol, libre: (x: number, z: number, marge: number) => boolean): void {
  const R = alea(1207)
  const douve = niv.remparts >= 3
  const y = (x: number, z: number) => lit(x, z, douve)
  const route = ROUTES[0]
  const axe = courbe(route, 0.1)
  // la vieille voie a perdu des pierres ; la cité la relève en grandissant, et pave ses rues à son tour
  const v = sol.voirie ?? voirie(niv)
  pierrer(l, v, ROUTES as Point[][], y, niv.remparts, (x, z) => douve && surPont(x, z, 0.36))
  margeller(l, v, y)
  caillouter(l, v, douve)
  // rien ne pousse sur une autre route, dans un champ, au pied des autels de la porte, ni dans la ville
  const champs = (x: number, z: number) => parcelles(4).some((p) => Math.abs(x - p.x) < p.w / 2 + 1 && Math.abs(z - p.z) < p.d / 2 + 1)
  const autres = ROUTES.slice(1).map((r) => courbe(r, 0.4))
  const herbeux = (x: number, z: number) => Math.hypot(x, z) > 40.5 && !champs(x, z) && auLarge(x, z) < -7 && autres.every((c) => ecart(c, x, z).d > 1.6)
  fleurir(l, route, saison, { y, libre: (x, z) => herbeux(x, z) && ecart(axe, x, z).d > DEMI_VOIE - 0.1, demi: DEMI_VOIE, large: 2.6, dense: 24 }, 51)
  for (const i of [6, 7, 8]) {
    const moi = courbe(ROUTES[i], 0.4)
    fleurir(l, ROUTES[i], saison, { y, libre: (x, z) => Math.hypot(x, z) > 40.5 && !champs(x, z) && auLarge(x, z) < -7 && ecart(moi, x, z).d > 1.1 && ecart(axe, x, z).d > 2.6 && sol.herbe(x, z), demi: 1.15, large: 1.7, dense: 5 }, 52 + i)
  }
  fleurirPre(l, saison, 9000, (r) => {
    const a = r() * 6.28
    const q = 41 + r() * 50
    return [Math.cos(a) * q, Math.sin(a) * q]
  }, (x, z) => herbeux(x, z) && ecart(axe, x, z).d > DEMI_VOIE + 0.4 && sol.herbe(x, z), y, 60)
  // ceux du pays, et eux seuls : l'olivier d'abord, le cyprès qui jalonne, le chêne, le pin parasol, le grenadier et le laurier-rose
  const planter = (e: string, x: number, z: number, k: number) => {
    l[e].push(x, y(x, z), z, R() * 6.28, 1, 1, 1, k, R() * 6.28, 0, 0, 0)
  }
  const espece = () => {
    const q = R()
    return q < 0.42 ? 'olivier' : q < 0.6 ? 'cypres' : q < 0.72 ? 'grenadier' : q < 0.84 ? 'chene' : q < 0.93 ? 'laurier' : 'parasol'
  }
  for (const cote of [-1, 1])
    for (let s = 1; s < 42; s += 6.4 + R() * 3.4) {
      const p = axe[Math.min(axe.length - 1, Math.round(s / 0.1))]
      const e = 4.3 + R() * 2.4 + (cote > 0 ? 0.7 : 0)
      const [x, z] = [p.x - p.dz * e * cote, p.z + p.dx * e * cote]
      if (libre(x, z, 1.4) && ecart(axe, x, z).d > 3.6) planter(espece(), x, z, 0.92 + R() * 0.4)
    }
  for (let i = 0; i < 26; i++) {
    const a = R() * 6.28
    const q = 52 + R() * 92
    const [cx, cz] = [Math.cos(a) * q, Math.sin(a) * q]
    const e = R() < 0.7 ? 'olivier' : 'grenadier'
    for (let j = 0; j < 4 + R() * 5; j++) {
      const [x, z] = [cx + (R() - 0.5) * 15, cz + (R() - 0.5) * 15]
      if (Math.hypot(x, z) > 45 && libre(x, z, 2) && ecart(axe, x, z).d > 5) planter(R() < 0.75 ? e : espece(), x, z, 0.8 + R() * 0.5)
    }
  }
  // la clôture, au sud de la route : au-delà, les prés du village
  clore(l, route, { y, libre: herbeux, cote: 1, ecart: DEMI_VOIE + 1.15, de: 1, a: 41 }, 71)
}

/** les cailloux que les pas et les roues poussent au bord : le long des chemins de terre, au pied des places et des rues */
function caillouter(l: Record<string, number[]>, v: Voirie, douve: boolean): void {
  const R = alea(1511)
  const poser = (x: number, z: number, k: number) => {
    const y = lit(x, z, douve)
    if (y < -0.2 || (douve && surPont(x, z, 0.5)) || v.lit(x, z) > 0.25) return
    const t = 0.96 + R() * 0.3
    l[`caillasse${R() < 0.5 ? 0 : 1}`].push(x, y, z, R() * 6.28, t, t * 0.98, t * 0.95, k, R() * 6.28, 0, 0, 0)
  }
  ROUTES.forEach((r, i) => {
    if (i === 0) return
    const c = courbe(r, 0.42)
    const large = i < 6 ? 1.5 : 1.15
    for (const p of c) {
      // au milieu et au bord, jamais dans l'ornière : la roue les en a chassés
      for (let k = 0; k < (i < 6 ? 1 : 2); k++) {
        const q = R()
        const e = (q < 0.3 ? (R() - 0.5) * 0.5 : (0.78 + R() * (large - 0.78)) * (R() < 0.5 ? -1 : 1)) + (R() - 0.5) * 0.1
        if (R() < 0.42) poser(p.x - p.dz * e + (R() - 0.5) * 0.2, p.z + p.dx * e + (R() - 0.5) * 0.2, 0.55 + R() * R() * 0.9)
      }
    }
  })
  if (v.rang < 1) return
  // dans la ville, là où le sol est nu
  for (let i = 0; i < 620; i++) {
    const [a, q] = [R() * 6.28, Math.sqrt(R()) * 30]
    const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
    if (bruit(x * 0.4 + 5, z * 0.4) > 0.5) poser(x, z, 0.5 + R() * R() * 1.1)
  }
}

/** un bloc de calcaire : une sphère bousculée puis taillée à facettes */
export function bloc(m: Maillage, x: number, y: number, z: number, r: number, ry: number, t: RVB): void {
  const g = m.rnd() * 50
  const [la, lo] = [6, 9]
  const p = Array.from({ length: la + 1 }, (_, i) =>
    Array.from({ length: lo }, (_, j): V3 => {
      const u = (i / la) * Math.PI
      const v = ((j + (i % 2) * 0.5) / lo) * Math.PI * 2
      const k = 0.66 + 0.62 * bruit(g + i * 1.3, i % la ? g + j * 1.7 : 9)
      return [x + Math.sin(u) * Math.cos(v) * r * k, y - Math.cos(u) * ry * k, z + Math.sin(u) * Math.sin(v) * r * k]
    }),
  )
  for (let i = 0; i < la; i++)
    for (let j = 0; j < lo; j++) {
      const n = (j + 1) % lo
      const c = 0.8 + bruit(g + i * 3.1, j * 2.3) * 0.38 - (i < 2 ? 0.18 : 0)
      // aux pôles un côté est nul : on laisse à `quad` une arête de base franche
      const q: [V3, V3, V3, V3] = i === 0 ? [p[1][j], p[1][n], p[0][0], p[0][0]] : [p[i][n], p[i][j], p[i + 1][j], p[i + 1][n]]
      m.quad(q[0], q[1], q[2], q[3], MAT.ROCHE, teinte(t[0] * c, t[1] * c, t[2] * c))
    }
}

export function rocher(): Maillage {
  const m = new Maillage(5)
  bloc(m, 0, 0.12, 0, 0.72, 0.52, [186, 174, 150])
  bloc(m, 0.62, 0.02, 0.28, 0.42, 0.32, [176, 164, 140])
  bloc(m, -0.42, 0, 0.44, 0.26, 0.2, [190, 176, 150])
  return m
}
