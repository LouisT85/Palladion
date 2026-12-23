import type { Bande, Moteur } from '../moteur'
import type { Decor, Finition } from './commun'

/*
 * LE PETIT MOBILIER. Un tapis au parapet, les gouttes sous une corniche, la lampe
 * du foyer : rien de cela ne se distingue à trente pas, et tout manque à trois.
 * Chaque édifice le confie donc à `Atelier.fin`, et on le pose ici par coins de
 * quartier de huit mètres, que la carte oublie dès qu'on s'éloigne. La portée
 * suit le palier de netteté : un téléphone s'en défait plus tôt.
 *
 * Il ne porte pas d'ombre. Les murs, les auvents et les ébauches des statues jettent
 * déjà celles qu'on remarque ; les siennes, peintes trois fois par image, coûtaient
 * autant que lui sans qu'on les retrouve d'une photo à l'autre.
 */

/** jusqu'où on le montre, au palier 2 */
const PORTEE = 22
/** ce qui tient dans la main : une figue, une frange, qui s'effacent grain à grain, et vite : à demi présentes, elles feraient une résille */
const MENU: Bande = [0, 14, 1.6]
const UN = (x: number, z: number) => new Float32Array([x, 0, z, 0, 1, 1, 1, 1, 0, 0, 0, 0])

export class Finitions {
  private poses = new Map<string, { cle: string; la: boolean; coins: [string, number, number][]; g?: Generator<void, Finition[]> }>()
  constructor(private m: Moteur) {}

  /**
   * L'édifice `b`, tel que `cle` le décrit, montre-t-il son mobilier ? Ce qu'on
   * bâtit ou qu'on abîme n'en a plus ; il revient avec les murs, sans se refaire.
   */
  montrer(b: string, cle: string, la: boolean, decor: () => Decor | null | undefined): void {
    let p = this.poses.get(b)
    if (la && p?.cle !== cle) {
      for (const [k] of p?.coins ?? []) this.m.repartir(k, UN(0, 0), 0)
      this.poses.set(b, (p = { cle, la, coins: [], g: decor()?.fins?.() }))
    }
    if (!p || p.la === la) return
    p.la = la
    this.placer(p)
  }
  private placer({ coins, la }: { coins: [string, number, number][]; la: boolean }): void {
    for (const [k, x, z] of coins) this.m.repartir(k, UN(x, z), la ? 1 : 0, true)
  }
  /** on meuble maison après maison, `ms` par image : le jeu s'ouvre sans attendre le dernier tapis */
  avancer(ms: number): void {
    const fin = performance.now() + ms
    for (const [b, p] of this.poses) while (p.g) {
      const q = p.g.next()
      if (q.done) {
        p.g = undefined
        p.coins = q.value.map(({ m, x, z, menu }, i) => {
          this.m.grouper(`menu-${b}-${i}`, m, false, undefined, menu ? MENU : [0, PORTEE])
          return [`menu-${b}-${i}`, x, z]
        })
        this.placer(p)
      }
      if (performance.now() > fin) return
    }
  }
}
