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

/** les carreaux notés, sauf ceux de `sauf`, en aussi peu de rectangles que l'on sait faire vite : x, y, puis x et y d'après la fin */
export function assembler(l: Uint8Array, sauf?: Uint8Array): [number, number, number, number][] {
  const r: [number, number, number, number][] = []
  // ceux qui touchent la ligne d'avant : la même travée un cran plus bas les allonge
  let ouverts: [number, number, number, number][] = []
  for (let y = 0; y < COTE; y++) {
    const suite: typeof ouverts = []
    for (let x = 0; x < COTE; x++) {
      const pris = (k: number) => k < COTE && l[y * COTE + k] && !sauf?.[y * COTE + k]
      if (!pris(x)) continue
      const x0 = x
      while (pris(x + 1)) x++
      const q = ouverts.find((o) => o[0] === x0 && o[2] === x + 1)
      if (q) q[3] = y + 1
      else r.push([x0, y, x + 1, y + 1])
      suite.push(q ?? r[r.length - 1])
    }
    ouverts = suite
  }
  return r
}
