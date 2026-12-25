import type { M4 } from './maths'
import type { Boite } from './morceaux'

/*
 * ═══════════════════════ LES CARREAUX QUE L'ON FOULE ═══════════════════════
 *
 * À pied, les murs de la carte d'ombre proche servent plusieurs images et les gens
 * n'en servent qu'une. On recopiait donc à chaque image la carte entière, un million
 * de points ou quatre, pour en effacer une dizaine de passants.
 *
 * On ne touche plus qu'aux carreaux où quelqu'un se tient : avant d'y peindre son
 * ombre, on met de côté ce qu'il y avait dessous, et on le remet à l'image suivante.
 */

/** combien de carreaux dans un côté de la carte */
export const COTE = 16

/** note les carreaux où peut tomber l'ombre de cette boîte ; `vp` : la vue du soleil, sans perspective */
export function fouler(l: Uint8Array, vp: M4, b: Boite): void {
  const bord = (k: number): [number, number] => {
    let c = vp[12 + k]
    let e = 0
    for (let a = 0; a < 3; a++) {
      c += (vp[a * 4 + k] * (b[a] + b[a + 3])) / 2
      e += (Math.abs(vp[a * 4 + k]) * (b[a + 3] - b[a])) / 2
    }
    return [Math.max(0, Math.floor(((c - e + 1) / 2) * COTE)), Math.min(COTE - 1, Math.floor(((c + e + 1) / 2) * COTE))]
  }
  const [x0, x1] = bord(0)
  const [y0, y1] = bord(1)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) l[y * COTE + x] = 1
}

/** les carreaux notés, sauf ceux de `sauf`, un bit chacun et un entier par rangée, comme les lit VS_CARREAUX ; combien il y en a */
export function aligner(l: Uint8Array, vers: Int32Array, sauf?: Uint8Array): number {
  let n = 0
  for (let y = 0; y < COTE; y++) {
    let r = 0
    for (let x = 0; x < COTE; x++)
      if (l[y * COTE + x] && !sauf?.[y * COTE + x]) {
        r |= 1 << x
        n++
      }
    vers[y] = r
  }
  return n
}
