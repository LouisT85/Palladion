import { TOUR_ANGLES } from '../../game/data'
import { DOUVE, R_MUR } from '../terrain'

const { cos, sin } = Math

/** hauteur du chemin de ronde, là où la garnison monte la garde */
export const RONDE = [0, 2.1, 2.9, 4, 4.9]
/** demi-épaisseur du mur, et jusqu'où la ronde déborde vers la ville */
export const EPAIS = [0, 0.3, 0.75, 1, 1.25]
export const DEDANS = [0, 1.8, 1.2, 1.3, 1.5]
export const DEMI_PORTE = 0.06
export const PAN = 0.11
/** au-delà du pan tombé, le mur s'effiloche encore sur cette largeur */
export const LEVRE = 0.05

/** les volées qui mènent au chemin de ronde, en angles autour de la ville */
export const ESCALIERS = [0.75, 2.3, 3.3, 4.95]
export const bastionsDe = (n: number) => (n === 1 ? [0.9, 2.2, -2.2, -0.9] : n === 2 ? [1.1, 2.4, -2.4, -1.1] : [1, 2.1, 2.7, -2.7, -2.1, -1])
export const ecart = (x: number, y: number) => Math.abs(Math.atan2(sin(x - y), cos(x - y)))
export const presDe = (breches: number[], t: number) => Math.min(9, ...breches.map((b) => ecart(t, b) - PAN))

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
export interface Garniture {
  a: number
  quoi: 'brasero' | 'ratelier' | 'javelots' | 'pierres' | 'marmite' | 'banc' | 'cordes' | 'cible'
}
/** un tronçon de ronde à l'abri : autour de `a`, sur `d` rad, dessous du toit à `y`, depuis `v0` vers la plaine */
export interface Couvert {
  a: number
  d: number
  y: number
  v0: number
}
/** le saillant de la porte : une terrasse à hauteur de ronde, de part et d'autre de `a` sur `d` rad, poussée jusqu'à `v1` */
export interface Saillant {
  a: number
  d: number
  v1: number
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
  couverts: Couvert[]
  /** ce qui se dresse hors les murs et arrête la marche : x, z, rayon */
  bornes: [number, number, number][]
  /** les couloirs voûtés pris dans l'épaisseur du mur, en angles ; deux pans par baie */
  galeries: [number, number][]
  poterne: number | null
  saillant: Saillant | null
  /** à pied, l'épaisseur du mur se parcourt ici : le couloir, ses baies et ce qui y mène */
  creux?: (x: number, z: number) => boolean
}

export const hauteurVolee = (v: Volee, a: number, h: number): number => {
  const nm = Math.round(h / 0.3)
  const k = Math.atan2(sin(a - v.a0), cos(a - v.a0)) / (v.a1 - v.a0)
  return k <= 0 ? 0 : Math.min(h, (h * Math.ceil(k * nm)) / nm)
}

/** l'enceinte se bâtit par tranches : un pan touché ne fait pas refaire tout le tour */
export const TRANCHES = 12
export const PASU = Math.PI / 90
export const trancheDe = (x: number): number => Math.floor(((((x / PASU + 7) % 180) + 180) % 180) / 15)

/** ce que le joueur a payé en plus du mur : voir DEFENSES_DEFS */
export type Payes = Partial<{ acropole: number; bastion: boolean; galeries: boolean; poterne: boolean; citerne: boolean }>
/** la poterne se cache au flanc nord de la tour ; elle prend deux pans de mur */
export const POTERNE = 164 * PASU - 2 * Math.PI
export const SAILLANT: Saillant = { a: -0.257, d: 0.07, v1: 2.7 }
/** jusqu'où va le couloir, de la face vers la ville à la doublure du parement */
export const COULOIR = [0, 0, 0, 0.5, 0.55]
/** la passerelle qu'on pousse de la poterne par-dessus la douve : de 0, rentrée, à 1 */
export const PASSERELLE = { ouverte: false, sortie: 0 }
/** la hauteur des planches ici, ou très bas s'il n'y en a pas */
export function surPasserelle(x: number, z: number): number {
  if (PASSERELLE.sortie < 0.9) return -99
  const r = Math.hypot(x, z)
  return r > R_MUR + 1 && r < R_MUR + 6.6 && Math.abs(Math.atan2(z, x) - POTERNE) * r < 0.7 ? 0.08 : -99
}
const GALERIES: [number, number][] = [[5, 9], [31, 41], [154, 162], [171, 175]]

/** le même plan pour qui se bat : le saillant y compte comme une tour, on ne se tient pas dans sa pierre */
export function planDeBataille(n: number, tours: number, payes: Payes = {}): Enceinte {
  const p = tracer(n, tours, [], payes)
  const s = p.saillant
  if (!s) return p
  const w = 2 * s.d * R_MUR
  return { ...p, guets: [...p.guets, { a: s.a, vc: s.v1 + 0.3 - w / 2, w, v0: p.guets[0].v0, v1: s.v1, y: p.h, toit: null, demi: 1.5, eu: 0, sorte: 'bastion' }] }
}

/** le plan de l'enceinte : le dessin et la marche lisent le même */
export function tracer(n: number, tours: number, breches: number[], payes: Payes = {}): Enceinte {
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
  if (n >= 2) for (const s of [-1, 1]) guet('porte', s * (n >= 4 ? 0.1076 : 0.104), n >= 4 ? 3.4 : 3.1, [0, 0, 5.3, 7.2, 10.2][n], n >= 3 ? null : 2.55)
  if (n >= 1) for (const t of TOUR_ANGLES.slice(0, tours)) guet('tour', t, n >= 3 ? 3.6 : 3.1, [0, 4.5, 5.9, 8.2, 9.2][n], 2.55)
  if (n >= 1) for (const t of bastionsDe(n)) guet('bastion', t, n >= 3 ? 3.3 : n === 2 ? 3 : 2.8, [0, 4.4, 5.2, 6.4, 7.6][n], n >= 3 ? null : 2.45)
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
  // hourds du bourg, galeries de la cité : là où ni tour ni escalier ne gênent leurs poteaux
  const couverts: Couvert[] = (n === 2 ? [0.74, -0.76, 1.97, -1.97, 2.86] : n === 3 ? [1.275, -0.71, -1.83, -2.4] : [])
    .filter((a) => presDe(breches, a) > 0.26)
    .map((a) => ({ a, d: n === 2 ? 0.17 : 0.19, y: h + (n === 2 ? 1.75 : 2.05), v0: n === 2 ? -0.15 : -1.6 }))
  const garnitures: Garniture[] = []
  // la première place est entre l'œil et le chef à son poste (voir vigie.ts) : du feu là, et les flammes lui mangent les jambes
  const sortes: Garniture['quoi'][] = n === 1 ? ['pierres', 'brasero', 'banc', 'javelots', 'cordes'] : ['pierres', 'brasero', 'ratelier', 'marmite', 'javelots', 'banc', 'cible', 'cordes']
  const seches: Garniture['quoi'][] = ['ratelier', 'banc', 'javelots', 'cordes']
  for (let i = 0; n >= 1 && i < 38; i++) {
    const a = 0.24 + i * 0.157
    if (guets.some((g) => ecart(g.a, a) * R < g.w / 2 + 0.8) || presDe(breches, a) < LEVRE + 0.03 || ecart(a, 0) < 0.2) continue
    // le rang vient de la place, pas du compte : une brèche ne change rien à l'autre bout du mur
    // pas de feu sous une charpente
    const quoi = couverts.some((c) => ecart(c.a, a) < c.d + 0.02) ? seches[i % 4] : sortes[i % sortes.length]
    garnitures.push({ a, quoi })
    saillies.push({ a, d: quoi === 'ratelier' || quoi === 'banc' ? 0.6 : 0.35, v1: v1 - 0.72 })
  }
  const bornes: Enceinte['bornes'] = n >= 4 ? [-1, 1].flatMap((s): Enceinte['bornes'] => [[DOUVE[1] + 2.3, s * 3.05, 0.75], [DOUVE[1] + 4.4, s * 2.95, 0.5]]) : []
  const poterne = payes.poterne && n >= 2 && presDe(breches, POTERNE) > LEVRE + 0.04 ? POTERNE : null
  const saillant = payes.bastion && n >= 3 && presDe(breches, SAILLANT.a) > SAILLANT.d ? { ...SAILLANT, v1: n >= 4 ? 3 : 2.7 } : null
  // une baie sur deux pans ; celles qu'une brèche emporte manquent
  const galeries: [number, number][] = []
  if (payes.galeries && n >= 3)
    for (const [i0, i1] of GALERIES) {
      let d = -1
      for (let i = i0; i <= i1; i += 2) {
        const tient = i < i1 && presDe(breches, (i + 1) * PASU) > LEVRE + 2 * PASU
        if (tient && d < 0) d = i
        if (!tient && d >= 0) {
          galeries.push([d * PASU, i * PASU])
          d = -1
        }
      }
    }
  const creux = (x: number, z: number): boolean => {
    const v = Math.hypot(x, z) - R
    if (v > COULOIR[n] - 0.2 || v < -4) return false
    const a = (Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)
    const g = galeries.find(([a0, a1]) => a > a0 + 0.012 && a < a1 - 0.012)
    if (!g) return false
    if (v < -e - 0.3 || v > -e + 0.5) return true
    // on passe le parement par une baie, pas à travers un pilier
    const u = ((a - g[0]) / PASU) % 2
    return Math.abs(u - 1) * PASU * R < 0.5
  }
  if (saillant) {
    // la terrasse est nette : on y court, on y tire
    const loin = (s: { a: number }) => ecart(s.a, saillant.a) > saillant.d + 0.01
    garnitures.splice(0, 99, ...garnitures.filter(loin))
    saillies.splice(0, 999, ...saillies.filter((s) => loin(s) || guets.some((g) => ecart(g.a, s.a) < 0.06)))
  }
  return { galeries, poterne, saillant, ...(galeries.length ? { creux } : {}), h, e, r0: R - DEDANS[n] + 0.24, r1: R + v1 - 0.28, coupes: coupures(n, tours, breches), guets, volees, saillies, garnitures, couverts, bornes }
}
