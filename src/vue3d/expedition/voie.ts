import { alea } from '../../components/map/alea'
import type { VillageCible } from '../../game/expeditions'
import { FLEURS, fleurir, fleurirPre, type Fleur } from '../fleurs'
import { bruit, lisse } from '../maths'
import type { Saison3D } from '../plantes'
import { border as margeller, MARGELLES, SEUIL_PORTE, type Place, type Voirie } from '../rues'
import { surPont } from '../terrain'
import { CLOTURES, clore, courbe, ecart, paver, penteDe, tonDe, VARIANTES, type Liste, type Point } from '../voirie'
import { boiser } from './campagne'
import { LAUZES, MURET, MURETS } from './parures'
import { auLarge, CHEMIN, CHAMPS, lit, type Emprise, type PlanSol, type Terrain } from './site'

/*
 * ═══════════════════════ LA ROUTE DES AUTRES ═══════════════════════
 *
 * Même main que chez nous (voirie.ts, fleurs.ts), mais chaque place a la route
 * qu'elle peut se payer : le camp n'a qu'une piste où traînent quelques pierres,
 * la colline un sentier de grandes lauzes, la cité de l'île une voie blanche et
 * bordée. Et rien de solide ne se dresse là où la colonne marche : tout ce qui
 * s'y trouve se foule, ou est déjà couché.
 */
export type Decor = VillageCible['decor']
export interface Voie {
  pierre: 'pave' | 'lauze'
  /** demi-largeur, et part des pierres encore en place : hors les murs, puis dedans */
  demi: number
  dehors: number
  rue: number
  dedans: number
  /** ce que la pierre du pays a de couleur, par-dessus celle de la carrière */
  teinte: readonly [number, number, number]
  places: Place[]
  /** la place se dalle à neuf, dans son lit ; sinon ce sont de vieilles dalles que l'herbe a disjointes */
  belle: boolean
}
export const VOIES: Record<Decor, Voie> = {
  camp: { pierre: 'pave', demi: 1.5, dehors: 0.34, rue: 1.3, dedans: 0.14, teinte: [0.98, 0.94, 0.86], places: [], belle: false },
  hameau: { pierre: 'lauze', demi: 1.3, dehors: 0.9, rue: 1.1, dedans: 0.62, teinte: [1, 0.99, 0.97], places: [], belle: false },
  comptoir: { pierre: 'pave', demi: 1.7, dehors: 0.86, rue: 1.5, dedans: 0.86, teinte: [1.05, 1, 0.92], places: [{ x: 7.6, z: 2, w: 9.4, d: 7.6, a: 0.05 }], belle: false },
  village: { pierre: 'pave', demi: 1.9, dehors: 0.95, rue: 1.6, dedans: 0.9, teinte: [1.02, 0.99, 0.94], places: [{ x: 6.4, z: 1.6, w: 8.6, d: 8.4, a: -0.06 }], belle: false },
  fort: { pierre: 'pave', demi: 1.7, dehors: 0.8, rue: 1.4, dedans: 0.62, teinte: [1.03, 0.98, 0.9], places: [], belle: false },
  cite: { pierre: 'pave', demi: 2, dehors: 1, rue: 1.8, dedans: 1, teinte: [1.13, 1.12, 1.1], places: [{ x: 6.5, z: 0.5, w: 19, d: 17, a: 0 }], belle: true },
  citadelle: { pierre: 'pave', demi: 1.8, dehors: 1, rue: 1.6, dedans: 1, teinte: [1.08, 1.07, 1.04], places: [{ x: 6, z: 1, w: 18, d: 15, a: 0 }], belle: true },
  forteresse: { pierre: 'pave', demi: 1.8, dehors: 1, rue: 1.6, dedans: 1, teinte: [0.98, 0.97, 0.98], places: [{ x: 7, z: 1.5, w: 18, d: 15, a: 0 }], belle: true },
}
/** au-delà, le plan du sol s'arrête, et la chaussée avec lui */
const FIN = 84

// ── Là où marche la colonne ──────────────────────────────────────────────────

/*
 * L'emprise d'une troupe de soixante hommes avec ses béliers et ses chars, relevée
 * pas à pas du débarquement au pied du mur (voir expedition.test.ts), arrondie vers
 * l'extérieur : au nord ceux qui débordent le rempart, au sud ceux qui montent du camp.
 */
const NORD: readonly Point[] = [[30, -17.5], [38, -21], [50, -21.5], [57, -18.5], [63, -15], [70, -12], [78, -9.5], [84, -5.5], [90, -3], [120, -3]]
const SUD: readonly Point[] = [[30, 17], [40, 20.6], [57, 21], [62, 18.2], [68, 17.3], [120, 17.3]]
const lire = (l: readonly Point[], x: number): number => {
  let i = 1
  while (i < l.length - 1 && l[i][0] < x) i++
  const [[a, u], [b, v]] = [l[i - 1], l[i]]
  return u + (v - u) * Math.max(0, Math.min(1, (x - a) / (b - a)))
}
/** distance signée au bord du passage : négative dedans */
export const horsPassage = (x: number, z: number): number => (x < 30 ? Math.hypot(x, z) - 30 : Math.max(lire(NORD, x) - z, z - lire(SUD, x)))
export const surPassage = (x: number, z: number): boolean => horsPassage(x, z) < 0

// ── Le tracé ─────────────────────────────────────────────────────────────────

/** la route entière, du camp à la place, relevée tous les demi-pas */
const AXE = courbe(CHEMIN, 0.3)
export const versVoie = (x: number, z: number): { d: number; cote: number; i: number } => ecart(AXE, x, z)

const signee = (p: Place, x: number, z: number): number => {
  const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
  const u = Math.abs((x - p.x) * c - (z - p.z) * s) - p.w / 2
  const v = Math.abs((x - p.x) * s + (z - p.z) * c) - p.d / 2
  return Math.max(u, v) > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v)
}

/** de chaque bâtisse on rejoint la rue par le plus court, en contournant ce qui se dresse */
function allees(bati: readonly Emprise[], place: (x: number, z: number) => number): Point[][] {
  const l: Point[][] = []
  for (const b of bati) {
    if (b.r < 2.2) continue
    // d'où part-on ? du point de la rue ou de la place le plus proche
    let [m, px, pz] = [1e9, 0, 0]
    for (const p of AXE) {
      if (p.x > 28 || p.x < 7) continue
      const d = Math.hypot(p.x - b.x, p.z - b.z)
      if (d < m) [m, px, pz] = [d, p.x, p.z]
    }
    for (let a = 0; a < 6.28; a += 0.12)
      for (const q of [2, 4, 6, 8, 10]) {
        const [x, z] = [b.x + Math.cos(a) * (b.r + q), b.z + Math.sin(a) * (b.r + q)]
        const d = b.r + q
        if (d < m && place(x, z) < 0.1) [m, px, pz] = [d, x, z]
      }
    if (m < b.r + 0.6) continue
    const [dx, dz] = [(px - b.x) / m, (pz - b.z) / m]
    const fin: Point = [b.x + dx * b.r * 0.86, b.z + dz * b.r * 0.86]
    const gene = (r: Point[]) => courbe(r, 0.6).reduce((n, p) => n + (bati.some((q) => q !== b && Math.hypot(p.x - q.x, p.z - q.z) < q.r + 0.5) || Math.hypot(p.x, p.z) > 29 ? 1 : 0), 0)
    let mieux: Point[] | null = null
    for (const e of [0.7, -0.7, 2, -2, 3.6, -3.6, 5.4, -5.4]) {
      const r: Point[] = [[px, pz], [(px + fin[0]) / 2 - dz * e, (pz + fin[1]) / 2 + dx * e], fin]
      if (!gene(r)) {
        mieux = r
        break
      }
    }
    if (mieux) l.push(mieux)
  }
  return l
}

const PLANS = new Map<string, Plan>()
export interface Plan extends Voirie {
  voie: Voie
  /** les ruelles, de la rue à chaque seuil */
  allees: Point[][]
}
const DEMI_ALLEE = 0.85
/** la voirie d'une place étrangère, telle que rues.ts la dallerait et que le maillage du sol la creuse */
export function voirieDe(v: Pick<VillageCible, 'id' | 'decor' | 'mur' | 'terrain'>, bati: readonly Emprise[]): Plan {
  const deja = PLANS.get(v.id)
  if (deja) return deja
  const V = VOIES[v.decor]
  const place = (x: number, z: number) => V.places.reduce((m, p) => Math.min(m, signee(p, x, z)), 9)
  const al = allees(bati, place)
  const rues = V.belle ? al.map((r) => ({ axe: courbe(r, 0.3), demi: DEMI_ALLEE })) : []
  const boites = rues.map(({ axe }) => [Math.min(...axe.map((p) => p.x)) - 2, Math.min(...axe.map((p) => p.z)) - 2, Math.max(...axe.map((p) => p.x)) + 2, Math.max(...axe.map((p) => p.z)) + 2])
  const voute = v.mur >= 2
  const plan: Plan = {
    voie: V,
    cle: v.id,
    rang: V.belle ? 4 : 3,
    voute,
    places: V.places,
    rues: [{ axe: AXE, demi: V.demi }, ...rues],
    allees: al,
    place,
    lit: (x, z) => {
      let k = V.belle ? lisse(0.5, 0.05, place(x, z)) : 0
      const dehors = x > SEUIL_PORTE[0]
      // une piste où il ne reste qu'une pierre sur trois n'a plus de lit : elles sont posées dans la terre
      if ((dehors ? V.dehors : V.dedans) > 0.75 && k < 1 && x > 4 && z < 30 && z > -4 && !(voute && dehors && x < SEUIL_PORTE[1])) {
        const demi = dehors ? V.demi : V.rue
        k = Math.max(k, lisse(demi + 0.7, demi - 0.1, versVoie(x, z).d) * lisse(FIN + 1, FIN - 3, x) * lisse(-3, -6, auLarge(v.terrain, x, z)))
      }
      for (let i = 0; i < rues.length && k < 1; i++) {
        const b = boites[i]
        if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) continue
        k = Math.max(k, lisse(DEMI_ALLEE + 0.5, DEMI_ALLEE - 0.1, ecart(rues[i].axe, x, z).d))
      }
      return k
    },
  }
  PLANS.set(v.id, plan)
  return plan
}

// ── Les pierres ──────────────────────────────────────────────────────────────

const listes = (): Record<string, Liste> =>
  Object.fromEntries([
    ...FLEURS, 'touffe', 'fanal', 'about', 'about!', 'caniveau', 'caillasse0', 'caillasse1', 'genet', 'tamaris', 'couche0', 'couche1',
    ...Array.from({ length: VARIANTES }, (_, i) => `pave${i}`), ...Array.from({ length: MARGELLES }, (_, i) => `margelle${i}`), ...Array.from({ length: LAUZES }, (_, i) => `lauze${i}`), ...Array.from({ length: MURETS }, (_, i) => `muret${i}`),
    ...Array.from({ length: CLOTURES }, (_, i) => [`cloture${i}`, `cloture${i}!`]).flat(),
  ].map((k) => [k, []]))

/** le sentier de la colline : de grandes pierres plates, deux ou trois de front, que l'on a choisies pour qu'elles se touchent */
function lauzer(l: Record<string, Liste>, r: readonly Point[], o: { demi: number; entier: (x: number, z: number) => number; y: (x: number, z: number) => number; saute: (x: number, z: number) => boolean; haut?: number }, graine: number): void {
  const R = alea(graine)
  const c = courbe(r, 0.05)
  const fin = c[c.length - 1].s
  let rang = 0
  for (let s = 0.2; s < fin - 0.3; rang++) {
    const long = 0.46 + R() * 0.24
    const p = c[Math.min(c.length - 1, Math.round((s + long / 2) / 0.05))]
    const [g, d] = [0, 1].map((k) => o.demi * (0.86 + 0.34 * bruit(s * 0.5 + k * 9, graine)) + R() * 0.16)
    s += long
    for (let t = -g + (rang % 2) * 0.2 * R(); t < d - 0.12; ) {
      const w = Math.min(0.46 + R() * 0.42, d - t + 0.16)
      const m = t + w / 2
      t += w + 0.015
      if (w < 0.3) continue
      const u = (R() - 0.5) * 0.09
      const [x, z] = [p.x - p.dz * m + p.dx * u, p.z + p.dx * m + p.dz * u]
      if (o.saute(x, z)) continue
      const bord = Math.max(0, Math.abs(m) / o.demi - 0.6) / 0.4
      const q = R()
      if (q < (1 - o.entier(x, z)) * (0.55 + bord * 0.6) + bord * 0.1) {
        // la place d'une absente : du thym, ou l'herbe que nul ne foule
        if (R() < 0.6) l.touffe.push(x, o.y(x, z) - 0.04, z, R() * 6.28, 1, 1, 1, 0.36 + R() * 0.4, R() * 6.28, 0, 0, 0)
        else if (R() < 0.5) l.thym.push(x, o.y(x, z) - 0.02, z, R() * 6.28, 1, 1, 1, 0.7 + R() * 0.4, R() * 6.28, 0, 0, 0)
        continue
      }
      const [px, pz] = penteDe(o.y, x, z)
      l[`lauze${Math.floor(R() * LAUZES)}`].push(x, o.y(x, z) + (o.haut ?? 0) + (R() - 0.5) * 0.02 - bord * 0.014, z, Math.atan2(p.dx, p.dz) + (R() - 0.5) * 0.24 + (R() < 0.5 ? Math.PI : 0), ...tonDe(R), 1, w * 1.03, long * 1.05, px + (R() - 0.5) * 0.025, pz + (R() - 0.5) * 0.025)
      if (bord > 0.3 && R() < 0.4) l.touffe.push(x - p.dz * w * 0.55 * Math.sign(m), o.y(x, z) - 0.05, z + p.dx * w * 0.55 * Math.sign(m), R() * 6.28, 1, 1, 1, 0.34 + R() * 0.4, R() * 6.28, 0, 0, 0)
    }
    // une pierre a glissé dans l'herbe
    if (R() < 0.12) {
      const m = (R() < 0.5 ? -1 : 1) * (o.demi + 0.3 + R() * 1.1)
      const [x, z] = [p.x - p.dz * m, p.z + p.dx * m]
      if (!o.saute(x, z)) l[`lauze${Math.floor(R() * LAUZES)}`].push(x, o.y(x, z) - 0.02 - R() * 0.03, z, R() * 6.28, ...tonDe(R), 1, 0.3 + R() * 0.3, 0.26 + R() * 0.2, 0, 0)
    }
  }
}

/** toutes les pierres de la place et de sa route, dalles exceptées */
function empierrer(l: Record<string, Liste>, v: VillageCible, plan: Plan, bati: readonly Emprise[]): void {
  const V = VOIES[v.decor]
  const { terrain: t } = v
  const douve = v.mur >= 3
  const y = (x: number, z: number) => lit(t, x, z, douve)
  const seuil = (x: number, z: number) => plan.voute && x > SEUIL_PORTE[0] && x < SEUIL_PORTE[1] && Math.abs(z) < 2.2
  /** la chaussée finit comme finissent les vieilles routes : pierre à pierre, dans l'herbe ou dans le sable */
  const finie = (x: number, z: number) => x > FIN - 3 * bruit(z * 1.3, x * 0.9) || auLarge(t, x, z) > -5 - 2 * bruit(x * 0.8, z * 0.8)
  const dehors = (x: number, z: number) => x < SEUIL_PORTE[0] || seuil(x, z) || finie(x, z) || (douve && surPont(x, z, 0.12))
  const dedans = (x: number, z: number) => x >= SEUIL_PORTE[0] || plan.place(x, z) < 0.24 || bati.some((b) => b.r > 2.1 && Math.hypot(x - b.x, z - b.z) < b.r * 0.62)
  // vers le bout, elles se font rares
  const age = (x: number, z: number) => V.dehors * lisse(FIN + 1, FIN - 14, x) * lisse(-4, -11, auLarge(t, x, z)) ** 0.6
  const debut = Object.fromEntries(Object.entries(l).map(([k, q]) => [k, q.length]))
  const G = 31 + v.id.length
  const haut = (e: number) => (e > 0.75 ? 0 : 0.014)
  if (V.pierre === 'lauze') {
    lauzer(l, CHEMIN, { demi: V.demi, y, entier: age, saute: dehors, haut: haut(V.dehors) }, G)
    lauzer(l, CHEMIN, { demi: V.rue, y, entier: () => V.dedans, saute: dedans, haut: haut(V.dedans) }, G + 5)
  } else {
    paver(l, CHEMIN, { demi: V.demi, y, entier: age, saute: dehors, haut: haut(V.dehors), talus: true }, G)
    paver(l, CHEMIN, { demi: V.rue, y, entier: V.dedans, saute: dedans, haut: haut(V.dedans), talus: !V.belle }, G + 5)
  }
  const rue = (x: number, z: number, e = 0.1) => versVoie(x, z).d < V.rue + e
  plan.allees.forEach((r, i) => {
    const pris = (x: number, z: number) => dedans(x, z) || rue(x, z) || plan.allees.slice(0, i).some((q) => ecart(courbe(q, 0.4), x, z).d < (V.belle ? DEMI_ALLEE + 0.08 : 0.4))
    if (V.belle) paver(l, r, { demi: DEMI_ALLEE, y, entier: 1, saute: pris }, G + 11 + i * 7)
    else pas(l, r, y, pris, v.decor === 'camp' ? 0.35 : 0.9, G + 11 + i * 7)
  })
  if (V.belle) {
    margeller(l, plan, y)
    longer(l, plan, V, y, dedans, G + 3)
  }
  // la pierre d'ici n'est pas celle de chez nous
  for (const [k, q] of Object.entries(l))
    if (/^(pave|lauze|margelle)/.test(k)) for (let i = debut[k]; i < q.length; i += 12) for (let c = 0; c < 3; c++) q[i + 4 + c] *= V.teinte[c]
}
/** des pas japonais, comme on n'en dit pas ici : une pierre plate par enjambée, du seuil à la rue */
function pas(l: Record<string, Liste>, r: readonly Point[], y: (x: number, z: number) => number, pris: (x: number, z: number) => boolean, part: number, graine: number): void {
  const R = alea(graine)
  const c = courbe(r, 0.05)
  for (let s = 0.4; s < c[c.length - 1].s - 0.1; s += 0.56 + R() * 0.16) {
    const p = c[Math.min(c.length - 1, Math.round(s / 0.05))]
    const m = (R() - 0.5) * 0.36
    const [x, z] = [p.x - p.dz * m, p.z + p.dx * m]
    if (R() > part || pris(x, z)) continue
    l[`lauze${Math.floor(R() * LAUZES)}`].push(x, y(x, z) + 0.012 + R() * 0.012, z, R() * 6.28, ...tonDe(R), 1, 0.52 + R() * 0.24, 0.42 + R() * 0.16, 0, 0)
    // et une petite à côté, pour qui marche à deux
    if (R() < 0.45) l[`lauze${Math.floor(R() * LAUZES)}`].push(x + (R() < 0.5 ? -1 : 1) * p.dz * 0.52, y(x, z) + 0.008, z + (R() < 0.5 ? -1 : 1) * p.dx * 0.52, R() * 6.28, ...tonDe(R), 1, 0.3 + R() * 0.14, 0.28 + R() * 0.1, 0, 0)
    if (R() < 0.5) l.touffe.push(x + (R() - 0.5) * 0.8, y(x, z), z + (R() - 0.5) * 0.8, R() * 6.28, 1, 1, 1, 0.3 + R() * 0.3, R() * 6.28, 0, 0, 0)
  }
}
/** une belle rue a ses bordures, dehors comme dedans, et un caniveau du côté de l'ombre */
function longer(l: Record<string, Liste>, plan: Plan, V: Voie, y: (x: number, z: number) => number, dedans: (x: number, z: number) => boolean, graine: number): void {
  const R = alea(graine)
  const c = courbe(CHEMIN, 0.05)
  const autre = (x: number, z: number) => plan.rues.slice(1).some((r) => ecart(r.axe, x, z).d < r.demi + 0.1)
  for (const cote of [-1, 1])
    for (let s = 0.2; s < c[c.length - 1].s - 0.4; ) {
      const long = 0.5 + R() * 0.45
      const p = c[Math.min(c.length - 1, Math.round((s + long / 2) / 0.05))]
      s += long
      const dehors = p.x > SEUIL_PORTE[1]
      if (dehors ? p.x > 58 || p.x < 41 : dedans(p.x, p.z) || p.x > SEUIL_PORTE[0] - 0.5) continue
      const e = (dehors ? V.demi : V.rue) + 0.14
      const [x, z] = [p.x - p.dz * e * cote, p.z + p.dx * e * cote]
      if (plan.place(x, z) < 0.2 || autre(x, z) || (dehors && R() < lisse(50, 58, p.x))) continue
      const t = 0.84 + R() * 0.24
      const [px, pz] = penteDe(y, x, z)
      l[`margelle${Math.floor(R() * MARGELLES)}`].push(x, y(x, z) + 0.026 + (R() - 0.5) * 0.012, z, -Math.atan2(p.dz, p.dx) + (R() - 0.5) * 0.04, t, t * 0.99, t * 0.96, 1, long - 0.018, 0.2, px, pz)
    }
}

// ── Ce qui pousse au bord ────────────────────────────────────────────────────

/** le pays a ses fleurs : là où chez nous viendrait celle-ci, pousse là-bas celle-là */
const FLORE: Record<Terrain, Partial<Record<Fleur, Fleur>>> = {
  plaine: { souci: 'coquelicot' },
  colline: { coquelicot: 'thym', souci: 'pre' },
  cote: {},
  ile: { coquelicot: 'sauge', souci: 'thym', marguerite: 'pre' },
}
/** en avril, l'île est aux asphodèles et la grève aux herbes blondes ; l'été venu, le bleu passe au mauve du thym */
const flore = (t: Terrain, s: Saison3D): Partial<Record<Fleur, Fleur>> => ({
  // passé les moissons, plus un coquelicot : le souci d'automne garde sa place
  ...(s === 'automne' && t === 'plaine' ? {} : FLORE[t]),
  ...(s === 'printemps' ? { sauge: t === 'ile' ? 'asphodele' : t === 'cote' ? 'souci' : t === 'colline' ? 'marguerite' : 'sauge' } : s === 'ete' && t !== 'plaine' ? { sauge: 'thym' } : {}),
})
const TALUS: Record<Decor, { large: number; dense: number }> = {
  camp: { large: 2.2, dense: 13 }, hameau: { large: 2.4, dense: 22 }, comptoir: { large: 2.4, dense: 18 }, village: { large: 2.7, dense: 24 },
  fort: { large: 2.3, dense: 16 }, cite: { large: 2.5, dense: 22 }, citadelle: { large: 2.4, dense: 18 }, forteresse: { large: 2.3, dense: 18 },
}
/** ce qui se dresse au bord du passage, par part cumulée */
const RIDEAU: Record<Terrain, [string, number][]> = {
  plaine: [['olivier', 0.42], ['cypres', 0.58], ['chene', 0.72], ['grenadier', 0.86], ['figuier', 1]],
  colline: [['chene', 0.4], ['pin', 0.62], ['olivier', 0.76], ['cypres', 0.86], ['grenadier', 1]],
  cote: [['tamaris', 0.36], ['parasol', 0.56], ['olivier', 0.78], ['pin', 0.88], ['cypres', 1]],
  ile: [['couche', 0.62], ['parasol', 0.78], ['cypres', 0.9], ['figuier', 1]],
}
const SOUS: Record<Terrain, [string, number][]> = {
  plaine: [['buisson', 0.4], ['laurier', 0.6], ['lavande', 0.74], ['haute', 1]],
  colline: [['genet', 0.6], ['buisson', 0.8], ['haute', 1]],
  cote: [['laurier', 0.42], ['buisson', 0.62], ['haute', 1]],
  ile: [['lavande', 0.4], ['laurier', 0.55], ['buisson', 0.75], ['haute', 1]],
}

const HAUTS = new Set(['olivier', 'cypres', 'chene', 'pin', 'parasol', 'figuier', 'grenadier', 'tamaris', 'couche'])
export interface Ornement {
  semis: Record<string, Float32Array>
  /** ce qui arrête le marcheur hors les murs : troncs, murets */
  solides: Emprise[]
}
/** habille la route et ses abords, par-dessus ce que `semer` a déjà mis ; `sol.herbe` dit où l'herbe tient encore */
export function orner(v: VillageCible, saison: Saison3D, sol: PlanSol, bati: readonly Emprise[], semis: Record<string, Float32Array>): Ornement {
  const { terrain: t, decor } = v
  const V = VOIES[decor]
  const douve = v.mur >= 3
  const plan = voirieDe(v, bati)
  const l = listes()
  const y = (x: number, z: number) => lit(t, x, z, douve)
  const solides: Emprise[] = []
  const graine = v.id.length * 31 + v.id.charCodeAt(1)
  const R = alea(graine)
  const pose: Point[] = []
  // ce que le premier semis avait mis sur le passage s'en va, et le reste garde sa place
  for (const [k, q] of Object.entries(semis)) {
    const mou = k === 'touffe' || k === 'ble'
    l[k] ??= []
    for (let i = 0; i < q.length; i += 12) {
      const [x, z, e] = [q[i], q[i + 2], q[i + 7]]
      if (mou ? versVoie(x, z).d < (Math.abs(x) < 33 ? V.rue : V.demi) - 0.2 && V.dehors > 0.5 : Math.hypot(x, z) > 34 && (horsPassage(x, z) < 1.3 || versVoie(x, z).d < 4.5)) continue
      for (let c = 0; c < 12; c++) l[k].push(q[i + c])
      if (!HAUTS.has(k) || Math.hypot(x, z) < 34) continue
      pose.push([x, z])
      solides.push({ x, z, r: 0.4 * e })
    }
  }
  empierrer(l, v, plan, bati)

  const champ = (x: number, z: number, m = 0) => CHAMPS[t].some((p) => {
    const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
    return Math.abs((x - p.x) * c - (z - p.z) * s) < p.w / 2 + m && Math.abs((x - p.x) * s + (z - p.z) * c) < p.d / 2 + m
  })
  const occupe = (x: number, z: number, m: number) => bati.some((b) => Math.hypot(x - b.x, z - b.z) < b.r + m)
  const raide = (x: number, z: number) => Math.hypot(...penteDe(y, x, z, 0.8))
  const pied = douve ? 40.6 : v.mur > 0 ? 36.4 : 30.5
  const pre = (x: number, z: number) => Math.hypot(x, z) > pied && auLarge(t, x, z) < -6 && !champ(x, z, 0.4) && !occupe(x, z, 0.2)

  // ── les talus de la route
  const fl = { ...l, ...Object.fromEntries(Object.entries(flore(t, saison)).map(([a, b]) => [a, l[b as string]])) }
  const hors: Point[] = [[86, 16.1], ...CHEMIN.slice(2, 6)]
  fleurir(fl, hors, saison, { y, libre: (x, z) => pre(x, z) && versVoie(x, z).d > V.demi - 0.05, demi: V.demi, ...TALUS[decor] }, 51 + graine)
  // ── le pré, plus loin
  fleurirPre(fl, saison, t === 'ile' ? 5200 : 8000, (r) => {
    const a = r() * 6.28
    const q = pied + r() * (84 - pied)
    return [Math.cos(a) * q, Math.sin(a) * q]
  }, (x, z) => pre(x, z) && versVoie(x, z).d > V.demi + 0.4 && sol.herbe(x, z), y, 60 + graine)

  // ── la clôture : debout au bord des champs, déjà couchée là où la troupe est passée
  const debout = (l0: Record<string, Liste>) => {
    for (const [k, q] of Object.entries(l0))
      for (let i = 0; i < q.length; i += 12) {
        const e = q.slice(i, i + 12)
        const [x1, z1] = [e[0] + Math.cos(e[3]) * 2.3 * e[8], e[2] - Math.sin(e[3]) * 2.3 * e[8]]
        const bas = horsPassage(e[0], e[2]) < 1 || (k !== 'about' && horsPassage(x1, z1) < 1)
        l[bas ? `${k}!` : k].push(...e)
      }
  }
  const vide = () => ({ ...Object.fromEntries(Array.from({ length: CLOTURES }, (_, i) => [`cloture${i}`, [] as Liste])), about: [] as Liste, fanal: [] as Liste })
  const barrer = (r: readonly Point[], o: { cote: 1 | -1; ecart: number; de: number; a: number }, g: number, libre = pre) => {
    const q: Record<string, Liste> = vide()
    clore(q, r, { y, libre, ...o }, g)
    delete q.fanal
    debout(q)
  }
  if (decor === 'village' || decor === 'comptoir') {
    const [aller, retour] = [hors, [...hors].reverse() as Point[]]
    const fin = courbe(aller, 0.05).at(-1)!.s
    barrer(aller, { cote: 1, ecart: V.demi + 1.5, de: 2, a: fin - 7 }, 71)
    if (decor === 'village') barrer(retour, { cote: 1, ecart: V.demi + 1.6, de: 8, a: fin - 6 }, 72)
  }
  for (const [i, p] of CHAMPS[t].entries()) {
    const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
    const coin = (u: number, w: number): Point => [p.x + u * (p.w / 2 + 0.9) * c + w * (p.d / 2 + 0.9) * s, p.z - u * (p.w / 2 + 0.9) * s + w * (p.d / 2 + 0.9) * c]
    const q = [coin(-1, -1), coin(1, -1), coin(1, 1), coin(-1, 1)]
    q.forEach((a, k) => {
      const b = q[(k + 1) % 4]
      barrer([a, b], { cote: 1, ecart: 0, de: 0, a: Math.hypot(b[0] - a[0], b[1] - a[1]) - 1.2 }, 80 + i * 4 + k, (x, z) => auLarge(t, x, z) < -3 && Math.hypot(x, z) > pied)
    })
  }

  // ── les murets de la colline et de l'île : ils tiennent la terre, de niveau, à l'écart du passage
  const murer = (r: number, a0: number, a1: number, g: number) => {
    let suite = 0
    for (let a = a0; a < a1; a += MURET / r) {
      const b = a + MURET / r
      const f = (q: number): Point => [Math.cos(q) * (r + Math.sin(q * 5 + g) * 1.6), Math.sin(q) * (r + Math.sin(q * 5 + g) * 1.6)]
      const [[x, z], [x1, z1]] = [f(a), f(b)]
      const d = Math.hypot(x1 - x, z1 - z)
      const bien = horsPassage(x, z) > 1.6 && horsPassage(x1, z1) > 1.6 && auLarge(t, x, z) < -6 && !occupe(x, z, 1.2) && !champ(x, z, 1.2) && versVoie(x, z).d > 4
      // un muret ne va jamais seul : il tient, s'éboule, reprend
      suite = bien && bruit(a * r * 0.09 + g, r) > (suite ? 0.36 : 0.5) ? suite + 1 : 0
      if (!suite) continue
      const [y0, y1] = [y(x, z), y(x1, z1)]
      const [ux, uz, p] = [(x1 - x) / d, (z1 - z) / d, (y1 - y0) / d]
      if (Math.abs(p) > 0.8) continue
      const k = t === 'ile' ? [1.16, 1.15, 1.12] : [1, 1, 1]
      const c = 0.9 + R() * 0.18
      l[`muret${Math.floor(R() * MURETS)}`].push(x, Math.min(y0, y1 + 0.02) - 0.02, z, -Math.atan2(z1 - z, x1 - x), k[0] * c, k[1] * c, k[2] * c, 1, d / MURET, 1, ux * p, uz * p)
      for (const q of [0.25, 0.75]) solides.push({ x: x + (x1 - x) * q, z: z + (z1 - z) * q, r: 0.62 })
      // l'herbe et le genêt se tiennent à son pied
      for (let i = 0; i < 3; i++) {
        const [q, e] = [R(), 0.45 + R() * 0.5]
        const [px, pz] = [x + (x1 - x) * q - uz * e, z + (z1 - z) * q + ux * e]
        if (R() < 0.62) l[R() < 0.5 ? 'feuillage' : R() < 0.5 ? 'graminee' : 'thym'].push(px, y(px, pz), pz, R() * 6.28, 1, 1, 1, 0.8 + R() * 0.5, R() * 6.28, 0, 0, 0)
      }
    }
  }
  if (t === 'colline' || t === 'ile')
    for (const [i, r] of (t === 'ile' ? [46, 53.5, 61] : [46.5, 54, 62, 71, 80]).entries()) {
      murer(r, 0.2, 2.5, i * 3.7 + graine)
      murer(r, -2.6, -0.16, i * 5.3 + graine)
    }

  // ── les arbres : serrés au bord du passage, plus lâches derrière, et leur petit peuple à leur pied
  const planter = (e: string, x: number, z: number, k: number) => {
    const u = 0.9 + R() * 0.2
    // tous couchés du même côté : c'est le vent de mer qui les a taillés
    const lacet = e === 'couche' ? 2.5 + (R() - 0.5) * 0.7 : R() * 6.28
    const cle = e === 'couche' ? `couche${R() < 0.5 ? 0 : 1}` : e
    ;(l[cle] ??= []).push(x, y(x, z) - 0.02, z, lacet, u, u, u * (0.93 + R() * 0.12), k, R() * 6.28, 0, 0, 0)
  }
  const tirer = (q: [string, number][]) => {
    const r = R()
    return q.find(([, s]) => r < s)![0]
  }
  const essayer = (x: number, z: number, e: string, k: number, marge: number): boolean => {
    if (Math.hypot(x, z) < pied + 3 || horsPassage(x, z) < marge || auLarge(t, x, z) > (e === 'tamaris' || e === 'laurier' ? -3.4 : -5) || champ(x, z, 1.4) || occupe(x, z, 1.6) || raide(x, z) > 0.7 || versVoie(x, z).d < 4.5) return false
    const haut = HAUTS.has(e)
    if (haut && pose.some(([u, w]) => Math.hypot(x - u, z - w) < 3.4)) return false
    planter(e, x, z, k)
    if (haut) {
      pose.push([x, z])
      solides.push({ x, z, r: 0.42 * k })
    }
    return true
  }
  for (const [bord, sens] of [[NORD, -1], [SUD, 1]] as const)
    for (let x = 40; x < 118; x += 1.5 + R() * 2.2) {
      const e = 1.4 + R() ** 1.7 * 11
      const z = lire(bord, x) + sens * e
      const s = tirer(RIDEAU[t])
      if (!essayer(x, z, s, 0.92 + R() * 0.4, 1)) continue
      for (let i = 0; i < 2 + R() * 3; i++) {
        const [a, q] = [R() * 6.28, 1.1 + R() * 2.1]
        essayer(x + Math.cos(a) * q, z + Math.sin(a) * q, tirer(SOUS[t]), 0.75 + R() * 0.6, 0.6)
      }
    }
  // les genêts en nappes sur la pente ; sur l'île, les coussins de lavande et de thym
  if (t === 'colline' || t === 'ile')
    for (let i = 0; i < 1500; i++) {
      const [a, q] = [R() * 6.28, 41 + R() * 62]
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
      if (bruit(x * 0.06 + 31, z * 0.06 + graine) < 0.56) continue
      essayer(x, z, t === 'colline' ? (R() < 0.8 ? 'genet' : 'buisson') : R() < 0.55 ? 'lavande' : R() < 0.5 ? 'buisson' : 'haute', 0.7 + R() * 0.7, 0.5)
    }
  // au bord de l'eau, le tamaris et le laurier-rose
  if (t === 'cote' || t === 'ile')
    for (let i = 0; i < 900; i++) {
      const [a, q] = [R() * 6.28, 44 + R() * 60]
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
      const m = auLarge(t, x, z)
      if (m > -3.4 || m < -10 || bruit(x * 0.08 + 3, z * 0.08 + graine) < 0.5) continue
      const s = R()
      essayer(x, z, s < 0.3 ? 'tamaris' : s < 0.55 ? 'laurier' : 'haute', 0.75 + R() * 0.5, 0.8)
    }

  laisser(l, t, y, R)
  ombrager(l, v, plan, bati, alea(graine + 9))
  verdir(l, v, plan, bati, saison, R)
  boiser(l, t)
  return { semis: Object.fromEntries(Object.entries(l).filter(([, q]) => q.length).map(([k, q]) => [k, new Float32Array(q)])), solides }
}

/** la laisse de mer : le varech en cordon, les galets par bancs au bord de l'eau, un bois blanchi ; les modèles sont ceux de greve.ts */
function laisser(l: Record<string, Liste>, t: Terrain, y: (x: number, z: number) => number, R: () => number): void {
  if (t !== 'cote' && t !== 'ile') return
  const mettre = (k: string, x: number, z: number, e: number, g: number, lacet = R() * 6.28) => (l[k] ??= []).push(x, y(x, z) - 0.006, z, lacet, g, g * 0.98, g * 0.94, e, 0, 0, 0, 0)
  for (let i = 0; i < 26000; i++) {
    const [a, q] = [R() * 6.28, 42 + R() * 50]
    const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
    const m = auLarge(t, x, z)
    if (m > 1.6 || m < -6) continue
    // en falaise, il n'y a pas de grève
    if (Math.hypot(...penteDe(y, x, z, 0.8)) > 0.5) continue
    const banc = bruit(x * 0.12 + 7, z * 0.12)
    const cordon = -2.1 + (bruit(x * 0.17, z * 0.17 + 5) - 0.5) * 1.6
    if (Math.abs(m - cordon) < 0.3 && banc > 0.3) mettre(`varech${R() < 0.5 ? 0 : 1}`, x, z, 0.8 + R() * 0.7, 1, Math.atan2(auLarge(t, x + 0.5, z) - m, auLarge(t, x, z + 0.5) - m) + (R() - 0.5) * 0.9)
    else if (m > -2.2 && banc > 0.4 && R() < banc * 1.1) mettre(`galets${R() < 0.5 ? 0 : 1}`, x, z, 0.7 + R() * R() * 1.8, 0.84 + R() * 0.3)
    else if (m < -1 && m > -3 && R() < 0.03) mettre('coquilles', x, z, 0.8 + R() * 0.6, 1)
    else if (m < -2.4 && R() < 0.004) mettre(`epave${R() < 0.5 ? 0 : 1}`, x, z, 0.8 + R() * 0.8, 1)
  }
}

/** l'arbre de la cour, planté à la naissance de l'aîné : par part cumulée */
const COUR: Record<Terrain, [string, number][]> = {
  plaine: [['figuier', 0.32], ['olivier', 0.62], ['grenadier', 0.86], ['cypres', 1]],
  colline: [['figuier', 0.3], ['chene', 0.5], ['olivier', 0.74], ['grenadier', 1]],
  cote: [['figuier', 0.34], ['olivier', 0.66], ['parasol', 0.78], ['grenadier', 1]],
  ile: [['olivier', 0.42], ['figuier', 0.7], ['grenadier', 0.86], ['cypres', 1]],
}
const OMBRE: Record<Decor, number> = { camp: 0, hameau: 6, comptoir: 6, village: 9, fort: 2, cite: 9, citadelle: 5, forteresse: 5 }
/** un arbre par cour ou presque, et des arbrisseaux contre les murs ; ni dans l'axe de la porte, ni devant un seuil */
function ombrager(l: Record<string, Liste>, v: VillageCible, plan: Plan, bati: readonly Emprise[], R: () => number): void {
  const V = VOIES[v.decor]
  const sentes = plan.allees.map((r) => courbe(r, 0.4))
  const degage = (x: number, z: number, m: number) => Math.hypot(x, z) < 28.4 - m && !(x > 5 && Math.abs(z - 1) < 5 + m) && plan.place(x, z) > m && versVoie(x, z).d > V.rue + m && sentes.every((c) => ecart(c, x, z).d > 0.7 + m) && bati.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + (b.r > 2 ? 0.25 : 0) + m * 0.4)
  const debout: Point[] = []
  for (const e of HAUTS) for (let i = 0; i < (l[e] ?? []).length; i += 12) if (Math.hypot(l[e][i], l[e][i + 2]) < 32) debout.push([l[e][i], l[e][i + 2]])
  const maisons = bati.filter((b) => b.r >= 2.4 && Math.hypot(b.x, b.z) < 30)
  const planter = (e: string, x: number, z: number, k: number) => {
    const u = 0.9 + R() * 0.2
    ;(l[e] ??= []).push(x, 0, z, R() * 6.28, u, u, u * (0.93 + R() * 0.12), k, R() * 6.28, 0, 0, 0)
  }
  let nb = 0
  for (let i = 0; i < 700 && maisons.length && nb < OMBRE[v.decor]; i++) {
    const b = maisons[i % maisons.length]
    const [a, q] = [R() * 6.28, b.r + 0.5 + R() * 1.6]
    const [x, z] = [b.x + Math.cos(a) * q, b.z + Math.sin(a) * q]
    if (!degage(x, z, 0.8) || debout.some(([u, w]) => Math.hypot(x - u, z - w) < 5)) continue
    const s = R()
    planter(COUR[v.terrain].find(([, p]) => s < p)![0], x, z, 0.74 + R() * 0.24)
    debout.push([x, z])
    nb++
  }
  // contre les murs, ce qui sent bon : laurier-rose, lavande, romarin en boule
  if (OMBRE[v.decor])
    for (const b of maisons)
      for (let i = 0; i < 9; i++) {
        const [a, q] = [R() * 6.28, b.r * 0.98 + R() * 0.7]
        const [x, z] = [b.x + Math.cos(a) * q, b.z + Math.sin(a) * q]
        if (!degage(x, z, 0.35) || debout.some(([u, w]) => Math.hypot(x - u, z - w) < 1)) continue
        const s = R()
        planter(s < 0.24 ? 'laurier' : s < 0.6 ? 'lavande' : s < 0.8 ? 'buisson' : 'haute', x, z, 0.5 + R() * 0.3)
      }
}

/** dans les murs : l'herbe et la fleur tiennent au pied de ce qui ne bouge pas, jamais là où l'on marche */
function verdir(l: Record<string, Liste>, v: VillageCible, plan: Plan, bati: readonly Emprise[], saison: Saison3D, R: () => number): void {
  if (saison === 'hiver') return
  const V = VOIES[v.decor]
  const sentes = plan.allees.map((r) => courbe(r, 0.4))
  const foule = (x: number, z: number) => plan.place(x, z) < 0.35 || versVoie(x, z).d < V.rue + 0.35 || sentes.some((c) => ecart(c, x, z).d < (V.belle ? DEMI_ALLEE + 0.3 : 0.5))
  const F: [Fleur, number][] = saison === 'printemps' ? [['feuillage', 0.4], ['pre', 0.56], ['marguerite', 0.66], ['souci', 0.76], ['graminee', 0.88], ['sauge', 1]] : saison === 'ete' ? [['graminee', 0.36], ['feuillage', 0.62], ['souci', 0.74], ['thym', 0.88], ['sauge', 1]] : [['graminee', 0.45], ['feuillage', 0.75], ['souci', 0.86], ['chardon', 1]]
  const mettre = (x: number, z: number, k: number) => {
    const q = R()
    l[F.find(([, s]) => q < s)![0]].push(x, 0, z, R() * 6.28, 1, 1, 1, k, R() * 6.28, 0, 0, 0)
  }
  for (const b of bati) {
    if (Math.hypot(b.x, b.z) > 32) continue
    for (let i = 0; i < b.r * 16; i++) {
      const a = R() * 6.28
      if (bruit(b.x + Math.cos(a) * 1.4, b.z + Math.sin(a) * 1.4) < 0.42) continue
      const q = b.r * (0.86 + R() * 0.22) + R() * 0.3
      const [x, z] = [b.x + Math.cos(a) * q, b.z + Math.sin(a) * q]
      if (!foule(x, z) && !bati.some((o) => o !== b && Math.hypot(x - o.x, z - o.z) < o.r * 0.8)) mettre(x, z, 0.6 + R() * 0.5)
    }
  }
  // le long du rempart, là où le soleil donne, une bande d'herbes folles
  if (v.mur > 0)
    for (let i = 0; i < 1500; i++) {
      const [a, q] = [R() * 6.28, 28.4 + R() * 2.3]
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
      if ((x > 20 && Math.abs(z) < 5) || bruit(a * 7, 3) < 0.4 || bati.some((o) => Math.hypot(x - o.x, z - o.z) < o.r)) continue
      mettre(x, z, 0.7 + R() * 0.6)
    }
}
