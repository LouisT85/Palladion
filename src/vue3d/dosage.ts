import type { Moteur } from './moteur'

/**
 * Du plus beau au plus sobre : palier du moteur, pixels calculés par pixel affiché.
 * À chaque palier on rogne d'abord la finesse : l'œil pardonne un peu de flou, il ne
 * pardonne pas l'herbe qui disparaît.
 */
export const ECHELONS: readonly [palier: number, echelle: number][] = [[3, 1.5], [3, 1.25], [3, 1], [2, 1], [2, 0.85], [1, 1], [1, 0.85], [1, 0.7], [0, 0.85], [0, 0.7], [0, 0.55]]
/** le calme qu'il faut avant de retenter l'échelon qui a échoué, en secondes ; il double à chaque échec */
const PATIENCE = 20

type Reglable = Pick<Moteur, 'qualite' | 'force' | 'gpu' | 'regler' | 'oublierMesures'>

/**
 * Le réglage automatique monte et descend l'échelle. Il suit le temps de la carte
 * graphique quand elle le donne ; sinon la seule cadence, qui ne dit jamais s'il
 * reste de la marge : on ne fait alors que descendre.
 */
export class Dosage {
  echelle = 1
  echelon = -1
  /** durée médiane d'une image, en ms */
  duree = 16
  private rythme = 99
  /** l'échelon au-dessus duquel la carte n'a pas suivi ; il ne vaut que jusqu'à la prochaine tentative */
  private plafond = 0
  private attente = PATIENCE
  private calme = 0
  private mesures: number[] = []
  constructor(private m: Reglable) {}

  doser(ms: number): void {
    const { m } = this
    if (this.echelon < 0) this.graduer(ECHELONS.findIndex(([q]) => q === m.qualite) + (m.qualite === 3 ? 2 : 0))
    if (ms > 250) return
    this.mesures.push(ms)
    if (this.mesures.length < 50) return
    const passe = this.mesures.reduce((a, b) => a + b, 0) / 1000
    this.duree = this.mesures.sort((a, b) => a - b)[25]
    this.mesures = []
    if (m.force) return
    const { gpu } = m
    // une carte au repos baisse sa fréquence, et son chrono compte l'attente de l'écran : tant que la cadence tient, rien ne presse
    // au-dessus de x1, une image qui déborde du balayage de l'écran coûte la moitié de la cadence : la finesse ne le vaut pas
    this.rythme = Math.min(this.rythme, this.duree)
    const saute = this.echelle > 1 && this.duree > Math.max(this.rythme, 6) * 1.5
    const lent = gpu === null ? this.duree > 23 : gpu > 9 && (this.duree > 19.5 || saute)
    if (lent) {
      this.calme = 0
      if (this.echelon === ECHELONS.length - 1) return
      // retomber juste après avoir retenté : la prochaine fois, on attendra davantage
      if (this.echelon < this.plafond) this.attente = Math.min(this.attente * 2, 600)
      this.plafond = this.echelon + 1
      this.graduer(this.echelon + 1)
    } else if (gpu !== null && this.duree < 19.5 && this.echelon > 0) {
      this.calme += passe
      // une autre application a pu voler la carte un moment : l'échec d'hier ne condamne pas toute la partie
      if (this.echelon <= this.plafond && this.calme < this.attente) return
      // un palier de plus coûte aussi quand la finesse, elle, redescend
      const surface = Math.max(1.15, (ECHELONS[this.echelon - 1][1] / ECHELONS[this.echelon][1]) ** 2)
      if (Math.min(gpu, this.duree) * surface < 11) {
        // s'il tient, le suivant n'attend plus que quelques secondes
        this.calme = this.attente - 4
        this.graduer(this.echelon - 1)
      }
    }
  }

  private graduer(i: number): void {
    this.echelon = i
    this.echelle = ECHELONS[i][1]
    this.m.regler(ECHELONS[i][0])
    this.m.oublierMesures()
  }
}
