import type { BattleState, Coup } from '../game/types'
import { COMBAT } from './engins'

/*
 * LE CARNET DES COUPS. Le moteur note qui a frappé qui ; chaque homme reçoit ici les siens, et les rend un par un :
 * il court, il arme, il touche, et c'est à cet instant que la blessure se voit. Un coup se montre une fois, ou pas
 * du tout s'il a trop attendu : la jauge, elle, glisse alors toute seule (voir vies.ts).
 */

/** un coup que le moteur a compté et que l'œil attend encore ; `v` : l'homme visé, ou rien si c'est la pierre ou le bois */
export interface Ordre<V> {
  n: number
  sur: string
  part: number
  /** ce qu'il coûte en points de vie : sous un point, on n'en fait pas une affaire */
  dmg: number
  sorte: Coup['sorte']
  tue: boolean
  age: number
  v: V | null
  /** où se dresse l'ouvrage visé : on l'achève avant de courir au suivant */
  ou?: readonly [number, number]
}
/** combien de secondes un homme peut courir après son coup : contre un autre, pour l'achever, puis contre un mur qui, lui, ne bouge pas */
export const DELAI = { homme: 2.6, fatal: 3.8, mur: 6 } as const
/** un coup déjà vieux quand on ouvre la vue ne se rejoue pas */
const VIEUX = 700

export class Carnet {
  private lu = -1
  /** le moteur nomme-t-il ses coups ? Sinon, on devine comme avant. */
  actif = false
  oublier(): void {
    this.lu = -1
    this.actif = false
  }
  /** chaque coup neuf, une seule fois, dans l'ordre où il fut porté */
  lire(b: BattleState, now: number, faire: (c: Coup) => void): void {
    this.actif = b.coups !== undefined
    if (!b.coups) return
    const premier = this.lu < 0
    for (const c of b.coups) {
      if (c.n <= this.lu) continue
      this.lu = c.n
      if (!premier || now - c.at < VIEUX) faire(c)
    }
  }
}

/** qui manie une lame : son poing la tient haute, voir `enArmes` */
export const aLame = (modele: string): boolean => modele === 'mercenaire' || modele === 'pillard'
/** contre le bois ou la pierre, chacun y va de son métier */
export const gesteContre = (modele: string, sorte: Coup['sorte'] | undefined, seed: number): number =>
  sorte === 'torche' ? COMBAT.JET : modele === 'pillard' ? COMBAT.HACHE : modele === 'mercenaire' ? (seed < 0.5 ? COMBAT.TAILLE : COMBAT.REVERS) : seed < 0.5 ? COMBAT.HAUT : COMBAT.ESTOC

/** les archers d'un même camp lâchent ensemble : le trait attend le prochain battement, en millisecondes */
const VOLEE = 450
export const salve = (t: number): number => Math.ceil(t / VOLEE) * VOLEE

/** à quel point il souffre, de 0 à 3, selon la vie que l'œil lui voit */
export const souffrance = (vie: number): number => (vie > 0.5 ? 0 : vie > 0.3 ? 1 : vie > 0.15 ? 2 : 3)

/** où se plante une flèche : trois bits au bouclier, quatre au corps, dans l'ordre de `hampes` (engins.ts) */
export function planter(deja: number, cote: number, bouclier: boolean, u: number): number {
  if (bouclier) {
    const i = Math.floor(u * 3) % 3
    for (let k = 0; k < 3; k++) if (!(deja & (1 << ((i + k) % 3)))) return deja | (1 << ((i + k) % 3))
    return deja
  }
  return deja | (1 << (3 + cote))
}
