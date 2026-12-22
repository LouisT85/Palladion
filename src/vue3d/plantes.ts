import { alea } from '../components/map/art'
import { type BuildingId } from '../game/types'
import { MAT, Maillage } from './maillage'
import { borne, bruit, cross, fbm, mix, norm, sub, type V3 } from './maths'
import { RAMEAUX, type Rameau } from './matieres'
import { arbre, FORMES } from './vergers'
import { clore, courbe, DEMI_VOIE, ecart, paver, VARIANTES } from './voirie'
import { fleurir, fleurirPre, FLEURS } from './fleurs'
import { ROUTES, surPont, LIEUX, auLarge, hauteur, lit, parcelles, ENCLOS, versRoute, type PlanSol } from './terrain'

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
  o: { bouquets?: number; large?: number; long?: number; monte?: number; clair?: number; vent?: number; port?: Rameau } = {},
): void {
  const R = m.rnd
  const nq = o.bouquets ?? 9
  const ru = RAMEAUX.indexOf(o.port ?? 'menu') * 4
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
      const rv = Math.round((1 - dehors) * 7) * 4
      m.panneau([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], [[ru - 1, rv - 1], [ru + 1, rv - 1], [ru + 1, rv + 1], [ru - 1, rv + 1]], norm([n[0] + (R() - 0.5) * 0.5, n[1] + (R() - 0.5) * 0.5, n[2] + (R() - 0.5) * 0.5]), MAT.FEUILLE, teinte(t[0] * lum * (0.86 + 0.24 * f), t[1] * lum * (0.95 + 0.08 * f), t[2] * lum * (1.12 - 0.26 * f)), o.vent === 0 ? [0, 0, 0, 0] : [110, 170, 255, 170])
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

/** à cette distance de l'œil, l'arbre prend son modèle d'horizon ; un arbuste, plus tôt. L'herbe folle n'en a qu'un */
const HORIZON: Record<Essence, number> = { cypres: 30, olivier: 30, chene: 30, pin: 28, parasol: 30, figuier: 28, grenadier: 26, buisson: 20, laurier: 24, lavande: 18, haute: 0 }
/** sur combien l'un se fond dans l'autre */
const FONDU = 7

export function plante(e: Essence, saison: Saison3D, forme = 0, loin = false): Maillage {
  const m = new Maillage(11 + ESSENCES.indexOf(e))
  if (e === 'haute') dresser(m, e, saison)
  else arbre(m, e, saison, forme, loin)
  return m
}
const cle = (e: string, forme: number) => e + "'".repeat(forme)
/** tous les modèles d'une essence, nommés comme `partager` les remplit : ses silhouettes, chacune de près et de loin */
export function* modeler(e: Essence, saison: Saison3D): Generator<[string, Maillage, [number, number, number] | undefined]> {
  const d = HORIZON[e]
  if (!d) return yield [e, plante(e, saison), undefined]
  for (let f = 0; f < FORMES; f++) {
    yield [cle(e, f), plante(e, saison, f), [0, d + FONDU / 2, FONDU]]
    yield [`${cle(e, f)}~`, plante(e, saison, f, true), [d - FONDU / 2, 1e9, FONDU]]
  }
}
/** les exemplaires d'une essence, partagés entre ses silhouettes : c'est le lieu qui choisit, jamais le hasard du semis */
export function partager(e: string, v: Float32Array): [string, Float32Array][] {
  if (!(HORIZON as Record<string, number>)[e]) return [[e, v], [`${e}~`, v]]
  const l: number[][] = Array.from({ length: FORMES }, () => [])
  for (let i = 0; i < v.length; i += 12) l[Math.floor(Math.abs(Math.sin(v[i] * 12.99 + v[i + 2] * 78.23) * 437.58)) % FORMES].push(...v.subarray(i, i + 12))
  return l.flatMap((q, f): [string, Float32Array][] => [[cle(e, f), new Float32Array(q)], [`${cle(e, f)}~`, new Float32Array(q)]])
}
/** fait pousser une plante dans un maillage existant : l'arbre d'une cour appartient à la cour */
export function dresser(m: Maillage, e: Essence, saison: Saison3D): void {
  const R = m.rnd
  const hiver = saison === 'hiver'
  if (e !== 'haute') {
    arbre(m, e, saison)
  } else {
    // les herbes folles : hautes, penchées, montées en graine
    const epi = RAMEAUX.indexOf('graminee') * 4
    for (let i = 0; i < 13; i++) {
      const a = R() * 6.28
      const r = 0.26 * Math.sqrt(R())
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      const h = 0.34 + R() * 0.42
      const [px, pz] = [Math.cos(a) * (0.08 + R() * 0.2), Math.sin(a) * (0.08 + R() * 0.2)]
      const b = R() * 3.14
      const [dx, dz] = [Math.cos(b) * 0.014, Math.sin(b) * 0.014]
      const mi: V3 = [x + px * 0.35, h * 0.6, z + pz * 0.35]
      m.panneau([[x - dx, -0.03, z - dz], [x + dx, -0.03, z + dz], [mi[0] + dx, mi[1], mi[2] + dz], [mi[0] - dx, mi[1], mi[2] - dz]], [[0, 0], [1, 0], [1, 0.6], [0, 0.6]], [0, 1, 0], MAT.HERBE, [255, 255, 255], [0, 0, 170, 170])
      m.panneau([[mi[0] - dx, mi[1], mi[2] - dz], [mi[0] + dx, mi[1], mi[2] + dz], [x + px + dx * 0.2, h, z + pz], [x + px - dx * 0.2, h, z + pz]], [[0, 0.6], [1, 0.6], [1, 1], [0, 1]], [0, 1, 0], MAT.HERBE, [255, 255, 255], [170, 170, 255, 255])
      if (i % 2) continue
      const g = 0.035 + R() * 0.02
      const c: RVB = hiver ? [150, 134, 104] : i === 4 ? [186, 156, 74] : i === 8 ? [168, 150, 112] : [158, 132, 82]
      m.panneau([[x + px - dx * 5, h - g * 3, z + pz - dz * 5], [x + px + dx * 5, h - g * 3, z + pz + dz * 5], [x + px * 1.12 + dx * 5, h + g * 2.2, z + pz * 1.12 + dz * 5], [x + px * 1.12 - dx * 5, h + g * 2.2, z + pz * 1.12 - dz * 5]], [[epi - 1, -1], [epi + 1, -1], [epi + 1, 1], [epi - 1, 1]], [0, 1, 0], MAT.FEUILLE, c, [230, 230, 255, 255])
    }
  }
}

export function touffe(ble: boolean): Maillage {
  const m = new Maillage(ble ? 31 : 30)
  const R = m.rnd
  /** une lame du point p au point q, large de w puis de v ; a, b : clarté en bas et en haut, qui dit aussi la prise au vent */
  const lame = (p: V3, q: V3, a: number, w: number, v: number, bas: number, haut: number) => {
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    m.panneau(
      [[p[0] - dx * w, p[1], p[2] - dz * w], [p[0] + dx * w, p[1], p[2] + dz * w], [q[0] + dx * v, q[1], q[2] + dz * v], [q[0] - dx * v, q[1], q[2] - dz * v]],
      [[0, 0], [1, 0], [1, 1], [0, 1]],
      [0, 1, 0], MAT.HERBE, [255, 255, 255], [bas, bas, haut, haut],
    )
  }
  if (!ble) {
    for (let i = 0; i < 6; i++) {
      const [a, x, z, h] = [R() * 6.28, (R() - 0.5) * 0.36, (R() - 0.5) * 0.36, 0.12 + R() * 0.2]
      lame([x, -0.03, z], [x + (R() - 0.5) * 0.22, h, z + (R() - 0.5) * 0.22], a, 0.011, 0.0015, 0, 255)
    }
    return m
  }
  // une tige fine, une feuille qui retombe, et l'épi, barbu, qui penche sous son poids
  for (let i = 0; i < 13; i++) {
    const [a, x, z, h] = [R() * 6.28, (R() - 0.5) * 0.46, (R() - 0.5) * 0.46, 0.6 + R() * 0.2]
    const [px, pz] = [(R() - 0.5) * 0.14, (R() - 0.5) * 0.14]
    const cou: V3 = [x + px, h, z + pz]
    lame([x, -0.03, z], cou, a, 0.0065, 0.0045, 0, 190)
    const l = 0.1 + R() * 0.045
    const p = Math.hypot(px, pz) || 1
    const bout: V3 = [cou[0] + (px / p) * l * 0.5, h + l * 0.86, cou[2] + (pz / p) * l * 0.5]
    const mil: V3 = [mix(cou[0], bout[0], 0.4), mix(cou[1], bout[1], 0.5), mix(cou[2], bout[2], 0.4)]
    for (const q of [a, a + 1.57]) {
      lame(cou, mil, q, 0.007, 0.0165, 190, 225)
      lame(mil, bout, q, 0.0165, 0.004, 225, 255)
    }
    lame(bout, [bout[0] + (px / p) * 0.05, bout[1] + 0.075, bout[2] + (pz / p) * 0.05], a, 0.007, 0.001, 235, 255)
    if (i % 2) {
      const b = R() * 6.28
      const y = h * (0.35 + R() * 0.3)
      lame([x + px * 0.5, y, z + pz * 0.5], [x + px * 0.5 + Math.cos(b) * 0.13, y + 0.05, z + pz * 0.5 + Math.sin(b) * 0.13], b + 1.57, 0.007, 0.001, 110, 170)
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
  const l: Record<string, number[]> = { touffe: [], ble: [], rocher: [], fanal: [], cloture0: [], cloture1: [], cloture2: [], ...Object.fromEntries([...ESSENCES, ...FLEURS, ...Array.from({ length: VARIANTES }, (_, i) => `pave${i}`)].map((e) => [e, []])) }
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
  // les blés : verts au printemps, d'or en été, chaumes en automne, rien l'hiver
  if (saison !== 'hiver')
    for (const p of parcelles(niv.ferme)) {
      const c = Math.cos(p.a)
      const s = Math.sin(p.a)
      for (let u = -p.w / 2 + 0.3; u < p.w / 2; u += 0.3)
        for (let v = -p.d / 2 + 0.3; v < p.d / 2; v += 0.36) {
          if (saison === 'automne' && u > 0) continue
          const du = u + (R() - 0.5) * 0.16
          const x = p.x + du * c + v * s
          const z = p.z - du * s + v * c
          const g = saison === 'printemps' ? 1 : 2
          l.ble.push(x, hauteur(x, z), z, R() * 6.28, g, 1, 1, (saison === 'printemps' ? 0.55 : 0.95) * (0.9 + R() * 0.25), R() * 6.28, 0, 0, 0)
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
  const dalle = (x: number, z: number) => sol.dalle?.(x, z) ?? false
  const passe = (x: number, z: number) => (douve && surPont(x, z, 0.1)) || dalle(x, z)
  // la vieille voie a perdu des pierres ; la cité la relève en grandissant
  paver(l, route, { demi: DEMI_VOIE, y, entier: [0.72, 0.84, 0.94, 1, 1][niv.remparts], saute: passe }, 31)
  if (niv.remparts >= 4)
    for (const i of [1, 2, 3, 4, 5]) {
      const avant = [route, ...ROUTES.slice(1, i)].map((r) => courbe(r, 0.4))
      paver(l, ROUTES[i], { demi: 0.95, y, entier: 0.97, saute: (x, z) => passe(x, z) || avant.some((c, k) => ecart(c, x, z).d < (k ? 0.95 : DEMI_VOIE) + 0.1) }, 40 + i)
    }
  // rien ne pousse sur une autre route, dans un champ, au pied des autels de la porte, ni dans la ville
  const champs = (x: number, z: number) => parcelles(4).some((p) => Math.abs(x - p.x) < p.w / 2 + 1 && Math.abs(z - p.z) < p.d / 2 + 1)
  const autres = ROUTES.slice(1).map((r) => courbe(r, 0.4))
  const herbeux = (x: number, z: number) => Math.hypot(x, z) > 40.5 && !champs(x, z) && auLarge(x, z) < -7 && autres.every((c) => ecart(c, x, z).d > 1.6)
  fleurir(l, route, saison, { y, libre: (x, z) => herbeux(x, z) && ecart(axe, x, z).d > DEMI_VOIE - 0.1, demi: DEMI_VOIE, large: 2.6, dense: 17 }, 51)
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
