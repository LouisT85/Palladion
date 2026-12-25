import type { Coup } from '../game/types'

/** le plâtre et la pierre, le bois, les braises : ce qui vole quand un coup porte, dans la cité comme chez l'ennemi */
export const PLATRE = [0.62, 0.56, 0.46]
export const SCIURE = [0.5, 0.38, 0.23]
export const BRAISE = [2.6, 1.1, 0.25]

export interface Souffle {
  gerbe: (x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number) => void
  /** des morceaux qui volent : du bois, ou de la pierre */
  ebouler: (x: number, z: number, r: number, h: number, bois?: boolean, n?: number) => void
}
/** x, y, z, âge en secondes */
export type Torche = [number, number, number, number]

/** un coup porte sur un ouvrage : la bonne matière saute, au point touché. Rend la secousse, de 0 à 1 ; une torche, elle, reste et couve */
export function entamer({ gerbe, ebouler }: Souffle, torches: Torche[], dur: boolean, x: number, y: number, z: number, sorte: Coup['sorte']): number {
  if (sorte === 'torche') {
    gerbe(x, y, z, 7, BRAISE, -1, 0.05, 1.6)
    // la même torche au même endroit nourrit le feu, elle n'en allume pas un second
    const d = torches.find((e) => Math.hypot(e[0] - x, e[1] - y, e[2] - z) < 0.9)
    if (d) d[3] += 2
    else if (torches.length < 4) torches.push([x, y, z, 0])
    return 0
  }
  const fort = sorte === 'belier' || sorte === 'pierre' || sorte === 'divin'
  // la matière saute, sa poussière reste un instant dans l'air
  gerbe(x, y, z, fort ? 6 : 2, dur ? PLATRE : SCIURE, 1, fort ? 0.5 : 0.16, fort ? 1.6 : 0.7)
  ebouler(x, z, 0.12, Math.max(0.15, y - 0.4), !dur, fort ? 7 : 2)
  return fort ? 1 : 0.35
}
/** un coup, un craquement : l'ouvrage entier tressaille, de quelques centimètres ; rend sa hauteur, 1 au repos */
export const tressaillir = (secousse: number, t: number, h: number): number => (secousse > 0.01 ? 1 - Math.abs(Math.sin(t * 46)) * secousse * Math.min(0.012, 0.05 / h) : 1)
/** la flamme qu'une torche nourrit : haute comme la main, puis comme un homme */
export const couver = (l: readonly Torche[]): [number, number, number, number][] => l.map(([x, y, z, a]) => [x, y, z, 0.28 + 0.5 * Math.min(1, a / 7)])
