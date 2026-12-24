/** au-delà de tant d'arrêts en une minute, ce n'est plus un accident : on le dit au joueur, et c'est lui qui décide */
const ARRETS = 2
const FENETRE = 60_000

/**
 * La vue 3D peut s'arrêter : le système reprend la carte graphique d'un téléphone qui change d'application,
 * ou une erreur interrompt une image. Elle se rouvre alors toute seule, là où en est la partie.
 */
export class Relance {
  private quand: number[] = []

  constructor(private rouvrir: () => void) {}

  /** la vue vient de s'arrêter ; vrai si elle va se rouvrir */
  tenter(t = performance.now()): boolean {
    this.quand = this.quand.filter((x) => t - x < FENETRE)
    if (this.quand.length >= ARRETS) return false
    this.quand.push(t)
    // page cachée, la carte graphique se refuserait encore : on attend le retour du joueur
    if (document.hidden) document.addEventListener('visibilitychange', () => this.rouvrir(), { once: true })
    else setTimeout(() => this.rouvrir(), 300)
    return true
  }

  /** à la demande du joueur : on oublie les arrêts passés */
  forcer(): void {
    this.quand = []
    this.rouvrir()
  }
}
