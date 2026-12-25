import { borne } from './maths'

/*
 * ═══════════════════════════ LA VIE QUE L'ON VOIT ═══════════════════════════
 *
 * Le moteur de bataille compte un coup à l'instant où il le décide ; l'écran, lui, le
 * montre quand le fer arrive : l'homme a dû courir jusque-là, lever le bras, frapper. La
 * jauge d'un donjon descendait donc avant que le premier soldat ne l'ait touché.
 *
 * On tient ici deux comptes. La vie VRAIE est celle du moteur. La vie VUE est celle que
 * l'œil a vu perdre : elle ne baisse que lorsqu'un coup porte à l'écran. Ce qui reste dû
 * se paie au coup suivant, et au plus tard après `PATIENCE` secondes : si personne n'est
 * là pour le montrer, la jauge glisse d'elle-même, elle ne ment jamais longtemps.
 */

/** combien de secondes une blessure peut attendre le coup qui la montre */
export const PATIENCE = 2.2
/** ce que la vue rattrape alors par seconde, en part de vie */
const GLISSE = 0.5
/** la traîne claire derrière la jauge : elle attend, puis fond, en part de vie par seconde */
const TRAINE = [0.35, 0.7] as const

interface Compte {
  vraie: number
  vue: number
  traine: number
  /** secondes depuis la dernière blessure montrée, et depuis qu'on en doit une */
  touche: number
  du: number
}

export class Vies {
  private l = new Map<string, Compte>()

  /** ce que dit le moteur, à chaque image : la part de vie qui reste, de 0 à 1 */
  dire(id: string, part: number): void {
    const p = borne(Number.isFinite(part) ? part : 0, 0, 1)
    const c = this.l.get(id)
    if (!c) return void this.l.set(id, { vraie: p, vue: p, traine: p, touche: Infinity, du: 0 })
    c.vraie = p
    // soigné, relevé : on le voit tout de suite
    if (p > c.vue) c.vue = p
    if (p > c.traine) c.traine = p
  }
  /** un coup porte sous nos yeux ; `part` : ce qu'il coûte, ou tout ce qui est dû. Rend ce que la jauge a perdu */
  porter(id: string, part = 1): number {
    const c = this.l.get(id)
    if (!c) return 0
    const p = Math.min(part, c.vue - c.vraie)
    c.touche = 0
    if (p <= 0) return 0
    c.vue -= p
    c.du = 0
    return p
  }
  /** `solder` : l'affaire est jouée, plus personne ne frappera ; ce qui est dû se paie sans attendre */
  avancer(dt: number, solder = false): void {
    for (const c of this.l.values()) {
      c.touche += dt
      if (c.vue - c.vraie > 1e-4) {
        c.du += dt
        if (solder || c.du > PATIENCE) c.vue = Math.max(c.vraie, c.vue - (solder ? 2 : 1) * GLISSE * dt)
      } else c.du = 0
      if (c.traine > c.vue && c.touche > TRAINE[0]) c.traine = Math.max(c.vue, c.traine - TRAINE[1] * dt)
    }
  }
  /** la part de vie que l'œil lui donne ; 1 pour qui l'on ne connaît pas */
  vue(id: string): number {
    return this.l.get(id)?.vue ?? 1
  }
  /** où en était la jauge juste avant le coup, qui fond ensuite */
  traine(id: string): number {
    return this.l.get(id)?.traine ?? 1
  }
  /** secondes depuis le dernier coup vu, Infinity si aucun */
  touche(id: string): number {
    return this.l.get(id)?.touche ?? Infinity
  }
  /** a-t-il encore une blessure que l'on n'a pas montrée ? */
  doit(id: string): number {
    const c = this.l.get(id)
    return c ? Math.max(0, c.vue - c.vraie) : 0
  }
  oublier(id?: string): void {
    if (id === undefined) this.l.clear()
    else this.l.delete(id)
  }
}

/** ce qu'il faut savoir d'un combattant pour dessiner sa jauge : tenu par la bataille, lu par barres.ts */
export interface Vivant {
  id: string
  camp: 'attaque' | 'defense'
  type: string
  heros?: string
  /** où il se tient à l'écran, et la hauteur du sommet de son casque au-dessus du sol */
  x: number
  y: number
  z: number
  haut: number
  /** à terre, à l'écran */
  mort: boolean
}
