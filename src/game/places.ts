import { RAYON_METRES, auCentre, echelle, metres } from './mesures'
import type { BattleGeo } from './types'

/*
 * ═══════════════════ AUTOUR D'UN BÂTIMENT ═══════════════════
 *
 * Tous les assaillants visaient le centre du même édifice, le plus proche, et frappaient
 * à vingt-six unités de carte : la jauge d'un donjon descendait avant qu'on ne l'eût
 * touché, et vingt hommes tenaient sur un point. Un bâtiment a maintenant une emprise ;
 * on s'y range à la file, chacun face à son bout de mur, et l'on ne frappe qu'une fois là.
 */

/** ce qu'un homme occupe le long d'un mur, bouclier compris (m) */
export const LARGEUR = 1.45
/** ce qu'il laisse entre le mur et lui : la longueur du bras et de l'arme (m) */
export const DEVANT = 0.7
/** d'où l'on jette le feu sur un toit : assez loin pour voir le faîte (m) */
export const JET = 8

/** ce que l'on sait d'un édifice pour s'y ranger ; `r` : demi-largeur de son emprise, en mètres */
export interface Emprise {
  id: string
  x: number
  y: number
  r?: number
}
/** une bâtisse dont on ne sait rien : une maison de quatre pièces */
export const EMPRISE_DEFAUT = 2.6
export const emprise = (c: Emprise): number => c.r ?? EMPRISE_DEFAUT

/** combien d'hommes tiennent autour */
export const nbPlaces = (r: number): number => Math.max(5, Math.floor((2 * Math.PI * (r + DEVANT)) / LARGEUR))

/** la k-ième place, en coordonnées de carte ; `recul` : de combien on se tient en arrière du mur */
export function placeAutour(geo: BattleGeo, c: Emprise, k: number, recul = DEVANT): { x: number; y: number } {
  const [kx, ky] = echelle(geo)
  const a = (k * 2 * Math.PI) / nbPlaces(emprise(c))
  const d = emprise(c) + recul
  return { x: c.x + (Math.cos(a) * d) / kx, y: c.y + (Math.sin(a) * d) / ky }
}

/**
 * La place libre la plus proche de l'homme, ou -1. On n'en donne ni dans le mur de la
 * maison voisine, ni dans l'épaisseur du rempart : il faut pouvoir s'y tenir.
 */
export function placeLibre(geo: BattleGeo, f: { x: number; y: number }, c: Emprise, prises: ReadonlySet<number> | undefined, autres: readonly Emprise[]): number {
  let mieux = -1
  let court = Infinity
  for (let k = nbPlaces(emprise(c)) - 1; k >= 0; k--) {
    if (prises?.has(k)) continue
    const p = placeAutour(geo, c, k)
    const d = metres(geo, f, p)
    if (d >= court) continue
    if (Math.abs(auCentre(geo, p) - RAYON_METRES) < 1.6) continue
    if (autres.some((o) => o.id !== c.id && metres(geo, o, p) < emprise(o) + 0.2)) continue
    mieux = k
    court = d
  }
  return mieux
}
