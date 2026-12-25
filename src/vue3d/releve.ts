import type { Enceinte } from './cite/murs'
import { borne, lisse, type V3 } from './maths'
import type { Porte } from './seuils'

/*
 * LA RELÈVE. L'assaut fini, nul ne s'évanouit et nul ne surgit : chacun regagne
 * une place que la vie en paix lui garde, la porte de la caserne, ou la tour la
 * plus proche ; et la garde montante sort des tours pour gagner son créneau.
 */
export interface Homme {
  /** sa tenue de bataille, qu'il garde en rentrant : voir armurerie.ts */
  modele: string
  teinte: number[]
  taille: number
}
/** où les hommes d'armes se tiennent en temps de paix */
export interface Logis {
  /** x, z, lacet, dans l'ordre de l'exercice */
  places: [number, number, number][]
  /** les seuils où l'on rentre : la caserne, à défaut les maisons ; aucun, et l'on regagne ses champs */
  portes: Porte[]
  heros: (id: string) => [number, number, number] | null
}

/** ce point est-il à l'écran, ou tout près d'y entrer ? */
export function dansLeCadre(cam: { oeil: V3; cible: V3; fov: number } | null, x: number, y: number, z: number): boolean {
  if (!cam) return false
  const { oeil, cible, fov } = cam
  const [ax, ay, az] = [cible[0] - oeil[0], cible[1] - oeil[1], cible[2] - oeil[2]]
  const [bx, by, bz] = [x - oeil[0], y + 0.6 - oeil[1], z - oeil[2]]
  const d = Math.hypot(bx, by, bz)
  // le coin d'un écran très large, et un peu de marge
  const demi = Math.atan(Math.tan(fov / 2) * 2.5) + 0.06
  return d < 2 || (ax * bx + ay * by + az * bz) / (d * Math.hypot(ax, ay, az) || 1) > Math.cos(demi)
}

const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
/** au pas, sur le chemin de ronde */
export const PAS_DE_RONDE = 1.45

/** la tour la plus proche que l'on gagne sans franchir une brèche */
export function tourProche(guets: Enceinte['guets'], breches: number[], a: number): number | null {
  let mieux: number | null = null
  for (const g of guets) {
    const e = ecart(g.a, a)
    if (mieux !== null && Math.abs(e) >= Math.abs(ecart(mieux, a))) continue
    if (breches.some((q) => ecart(q, a) * Math.sign(e) > 0 && Math.abs(ecart(q, a)) < Math.abs(e))) continue
    mieux = g.a
  }
  return mieux
}

/** où en est une sentinelle qui rejoint l'angle `a`, `depuis` secondes après l'assaut ; `null` si elle est encore dans la tour */
export function monter(guets: Enceinte['guets'], breches: number[], a: number, rayon: number, depuis: number, i: number): { a: number; chemin: number; marche: boolean; lacet: number; surgit?: boolean } | null {
  const face = Math.PI / 2 - a
  if (depuis > 90) return { a, chemin: 0, marche: false, lacet: face }
  const tour = tourProche(guets, breches, a)
  if (tour === null) return { a, chemin: 0, marche: false, lacet: face, surgit: true }
  const t = depuis - 0.4 - (i % 7) * 0.9
  if (t <= 0) return null
  const e = ecart(a, tour)
  const long = Math.abs(e) * rayon
  const fait = Math.min(long, t * PAS_DE_RONDE)
  const ici = tour + Math.sign(e) * (fait / rayon)
  // il longe le parapet, puis se tourne vers la plaine
  const long0 = Math.PI / 2 - ici - Math.sign(e) * (Math.PI / 2)
  const u = lisse(0, 0.6, borne(t - long / PAS_DE_RONDE, 0, 1))
  return { a: ici, chemin: fait, marche: fait < long, lacet: long0 + ecart(face, long0) * u }
}
