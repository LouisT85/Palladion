import type { File12 } from './file'
import { lisse } from './maths'

export type Foyer = readonly [x: number, y: number, z: number, h: number]
const BLANC = [1, 1, 1]

/** ce qui brûle, dans la cité comme chez l'ennemi : une flamme par foyer, `feu` de 0 à 1 ; `t`, l'horloge */
export function embraser(brasier: File12, foyers: readonly Foyer[], feu: number, t: number): void {
  for (let i = 0; i < foyers.length; i++) {
    const [x, y, z, h] = foyers[i]
    const k = h * lisse(0, 0.8, feu) * (0.92 + 0.08 * Math.sin(t * 5 + i * 2))
    brasier.mettre(x, y, z, i * 1.3, BLANC, k, i)
    // un foyer s'étale : de petites flammes tout autour, qui montent et retombent chacune à son tour
    for (let j = 0; j < (h > 0.8 ? 4 : 2); j++) {
      const [a, r] = [i * 2.2 + j * 1.9, h * (0.3 + 0.13 * j)]
      const u = 0.34 + 0.26 * Math.abs(Math.sin(t * (0.7 + j * 0.23) + i * 1.7 + j * 2.1))
      brasier.mettre(x + Math.cos(a) * r, y - 0.08, z + Math.sin(a) * r, a, BLANC, k * u, i + j * 7)
    }
  }
}
