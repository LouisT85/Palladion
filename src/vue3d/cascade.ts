import type { Champ } from './champ'
import type { M4 } from './maths'

/** une carte d'ombre déjà peinte */
export interface Cascade {
  vp: M4
  r: number
  /** son centre, vu du soleil, et l'image où elle fut peinte */
  x: number
  y: number
  z: number
  quand: number
  /** sa part immobile est à l'abri dans la réserve : il suffit d'y remettre les gens */
  fixe: boolean
  /** où elle est rangée dans la texture des ombres */
  couche: number
  /** le regard, un peu élargi, pour lequel on l'a peinte : ce dont l'ombre n'y tombe pas n'y est pas */
  champ: Champ
  /** la vue du soleil d'alors */
  lum: M4
}

/** de combien on élargit une carte pour qu'elle couvre longtemps */
export const AISANCE = 1.16

/** de combien de mètres elle déborde encore ce que l'on regarde ; négatif, il lui manque un bord */
export const marge = (v: Cascade, r: number, m: readonly number[]): number => v.r - r - Math.hypot(v.x - m[0], v.y - m[1])

/**
 * Cette carte peut-elle resservir telle quelle, et combien d'images encore la garderait-on ?
 *
 * `fixe` demande la carte proche d'un chef à pied : ses murs viennent de la réserve, ses gens se repeignent
 * à chaque image. Une carte peinte vue du ciel n'a rien mis dans cette réserve. La reprendre en descendant
 * arrêtait la vue 3D d'un téléphone (décembre 2026), ou lui rendait les ombres d'un lieu quitté depuis longtemps.
 */
export function couvre(v: Cascade | undefined, r: number, m: readonly number[], fixe: boolean): boolean {
  if (!v || (fixe && !v.fixe)) return false
  return v.r >= r && v.r < r * AISANCE * 1.3 && marge(v, r, m) >= 0 && Math.abs(v.z - m[2]) < 90
}
