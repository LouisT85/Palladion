import { borne } from './maths'

const TAU = Math.PI * 2
/** le shader lit la phase et ses sept dixièmes : on ne la replie que là où les deux font un tour entier */
const TOUR = TAU * 10

/**
 * L'inertie de la cape du chef. L'étoffe suit le corps avec retard : elle se
 * lève en une demi-seconde quand il part, retombe plus lentement quand il
 * s'arrête, et reste en arrière dans les virages.
 *
 * L'ondulation est intégrée image par image. Écrite « temps × vitesse » dans le
 * shader, elle changeait de phase d'un coup au moindre écart d'allure, et
 * d'autant plus fort que la partie durait : la cape sautait.
 */
export class Traine {
  /** l'allure telle que l'étoffe la ressent */
  v = 0
  /** l'écart de côté dans un virage */
  roulis = 0
  phase = 0
  private corps: number | null = null

  avancer(dt: number, marche: number, corps: number): void {
    if (dt <= 0) return
    this.v += (marche - this.v) * (1 - Math.exp(-dt * (marche > this.v ? 4 : 2.6)))
    const d = this.corps === null ? 0 : corps - this.corps
    this.corps = corps
    const tourne = borne(Math.atan2(Math.sin(d), Math.cos(d)) / dt, -5, 5)
    this.roulis += (tourne * 0.035 - this.roulis) * (1 - Math.exp(-dt * 5))
    this.phase = (this.phase + dt * (2.4 + this.v * 3.2)) % TOUR
  }
}
