import type { Moteur } from './moteur'

/**
 * Du plus beau au plus sobre : palier du moteur, pixels calculés par pixel affiché.
 * À chaque palier on rogne d'abord la finesse : l'œil pardonne un peu de flou, il ne
 * pardonne pas l'herbe qui disparaît.
 */
export const ECHELONS: readonly [palier: number, echelle: number][] = [[3, 1.5], [3, 1.25], [3, 1], [2, 1], [2, 0.85], [1, 1], [1, 0.85], [1, 0.7], [0, 0.85], [0, 0.7], [0, 0.55]]
/** le calme qu'il faut avant de retenter l'échelon qui a échoué, en secondes ; il double à chaque échec */
const PATIENCE = 20
/** descendre d'autant d'échelons divise le travail par deux au moins : si la cadence n'a pas bougé, la carte n'y est pour rien */
const PREUVE = 4
/** le temps pendant lequel on n'écoute plus une lenteur qui ne vient pas de l'image, en secondes ; il double aussi */
const SURDITE = 90
/** une image plus longue que cela, en ms, ne se rattrape pas d'un seul échelon : on en descend deux */
const RAME = 42
/** ce qu'il faut tenir, en secondes, pour qu'un échelon serve de point de départ à la visite suivante */
const TENUE = 8
const CLE_TENU = 'palladion-finesse'

/** ce que le joueur peut imposer, faute de quoi le jeu règle lui-même */
export const QUALITES = { auto: null, sobre: 6, fine: 3, maximale: 0 } as const
export type Qualite = keyof typeof QUALITES
const CLE = 'palladion-qualite'
export function qualiteChoisie(): Qualite {
  try {
    const q = localStorage.getItem(CLE)
    return q && q in QUALITES ? (q as Qualite) : 'auto'
  } catch {
    return 'auto'
  }
}

/** l'échelon que chaque vue tenait la dernière fois : sans lui, un téléphone rejouait sa descente à chaque visite, à dix images par seconde */
function lireTenus(): Record<string, number> {
  try {
    const l = JSON.parse(localStorage.getItem(CLE_TENU) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(l ?? {}).filter((e): e is [string, number] => Number.isInteger(e[1]) && (e[1] as number) >= 0 && (e[1] as number) < ECHELONS.length))
  } catch {
    return {}
  }
}

/**
 * La taille de la toile et ce qu'on calcule par pixel de toile. Un écran de téléphone
 * a trois pixels par point : on part de deux, et la finesse gagnée va à ses vrais pixels.
 */
export function tailler(w: number, h: number, echelle: number, dense: number): [w: number, h: number, k: number] {
  const base = Math.min(2, dense)
  const dpr = Math.min(dense, base * Math.max(1, echelle))
  // un écran dense n'a pas besoin qu'on suréchantillonne en plus : on borne le nombre de pixels calculés
  return [w * dpr, h * dpr, Math.min((base * echelle) / dpr, Math.sqrt(4.6e6 / (w * h * dpr * dpr)))]
}

type Reglable = Pick<Moteur, 'qualite' | 'force' | 'gpu' | 'regler' | 'oublierMesures'>

/**
 * Le réglage automatique monte et descend l'échelle. Il suit le temps de la carte
 * graphique quand elle le donne. Bien des téléphones ne le donnent pas : la cadence
 * seule ne dit pas s'il reste de la marge, alors on essaie, et l'on redescend si
 * l'image accroche. L'attente entre deux essais double à chaque échec.
 *
 * Une cadence basse ne dit pas qui est lent. Quand c'est le processeur, l'économie
 * d'énergie ou la chaleur, retirer des pixels ne rend rien : le jeu finissait en gros
 * carrés sur un téléphone puissant, sans une image de plus. Une descente doit donc
 * faire ses preuves, faute de quoi on remonte d'où l'on vient.
 *
 * Du ciel, on voit toute la cité ; derrière le chef, une rue. Chaque vue garde donc son
 * échelon : la première ne dicte plus sa finesse à la seconde.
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
  /** d'où l'on est parti quand la cadence s'est mise à manquer, et ce que durait alors une image */
  private depart: { echelon: number; ms: number } | null = null
  private sourd = 0
  private surdite = SURDITE
  private mesures: number[] = []
  private vue = 'ciel'
  private vues = new Map<string, { echelon: number; plafond: number; attente: number }>()
  /** d'où part une vue qu'on n'a encore jamais mesurée */
  private premier = 0
  private tenus = lireTenus()
  /** depuis combien de secondes on tient cet échelon */
  private tenu = 0
  constructor(private m: Reglable) {}

  /** le choix du joueur, gardé d'une visite à l'autre */
  choisir(q: Qualite): void {
    try {
      localStorage.setItem(CLE, q)
    } catch {
      // stockage refusé : le choix vaut pour cette visite
    }
    this.imposer(q)
  }
  private imposer(q: Qualite): void {
    const i = QUALITES[q]
    this.m.force = i !== null
    this.calme = 0
    this.plafond = 0
    this.attente = PATIENCE
    this.depart = null
    this.sourd = 0
    this.vues.clear()
    if (i !== null) this.graduer(i)
  }

  /** on change de façon de regarder : chacune retrouve l'échelon qu'elle tenait */
  regarder(vue: string): void {
    if (vue === this.vue) return
    if (this.echelon >= 0) this.vues.set(this.vue, { echelon: this.echelon, plafond: this.plafond, attente: this.attente })
    this.vue = vue
    if (this.echelon < 0 || this.m.force) return
    const q = this.vues.get(vue) ?? { echelon: this.tenus[vue] ?? this.premier, plafond: 0, attente: PATIENCE }
    this.mesures = []
    this.calme = 0
    this.depart = null
    this.plafond = q.plafond
    this.attente = q.attente
    if (q.echelon !== this.echelon) this.graduer(q.echelon)
  }

  doser(ms: number): void {
    const { m } = this
    if (this.echelon < 0) {
      this.premier = ECHELONS.findIndex(([q]) => q === m.qualite) + (m.qualite === 3 ? 2 : 0)
      this.graduer(this.tenus[this.vue] ?? this.premier)
      if (qualiteChoisie() !== 'auto') this.imposer(qualiteChoisie())
    }
    if (ms > 250) return
    this.mesures.push(ms)
    if (this.mesures.length < 50) return
    const passe = this.mesures.reduce((a, b) => a + b, 0) / 1000
    // la moyenne voit les demi-mesures que la médiane arrondit au balayage de l'écran
    const moyenne = passe * 20
    this.duree = this.mesures.sort((a, b) => a - b)[25]
    this.mesures = []
    if (m.force) return
    const { gpu } = m
    // une carte au repos baisse sa fréquence, et son chrono compte l'attente de l'écran : tant que la cadence tient, rien ne presse
    // au-delà du beau, une image qui déborde du balayage de l'écran coûte la moitié de la cadence : le mieux ne le vaut pas
    this.rythme = Math.min(this.rythme, this.duree)
    const saute = this.echelon < 3 && this.duree > Math.max(this.rythme, 6) * 1.5
    const lent = gpu === null ? this.duree > 23 || saute : gpu > 9 && (this.duree > 19.5 || saute)
    this.sourd = Math.max(0, this.sourd - passe)
    if (lent) {
      this.calme = 0
      if (this.sourd > 0) return
      const d = (this.depart ??= { echelon: this.echelon, ms: moyenne })
      const pas = this.echelon - d.echelon
      if (gpu === null && moyenne > d.ms * 0.88 && (pas >= PREUVE || (pas > 1 && this.echelon === ECHELONS.length - 1))) {
        this.sourd = this.surdite
        this.surdite = Math.min(this.surdite * 2, 900)
        this.depart = null
        this.graduer(d.echelon)
        return
      }
      if (this.echelon === ECHELONS.length - 1) return
      // retomber juste après avoir retenté : la prochaine fois, on attendra davantage
      if (this.echelon < this.plafond) this.attente = Math.min(this.attente * 2, 600)
      const bas = Math.min(ECHELONS.length - 1, this.echelon + (moyenne > RAME ? 2 : 1))
      this.plafond = bas
      this.graduer(bas)
    } else {
      this.depart = null
      this.tenu += passe
      if (this.tenu > TENUE && this.tenus[this.vue] !== this.echelon) this.retenir()
      if (this.duree >= 19.5 || this.echelon === 0) return
      this.calme += passe
      // une autre application a pu voler la carte un moment : l'échec d'hier ne condamne pas toute la partie
      if (this.calme < (this.echelon <= this.plafond ? this.attente : gpu === null ? 5 : 0)) return
      // un palier de plus coûte aussi quand la finesse, elle, redescend
      const surface = Math.max(1.15, (ECHELONS[this.echelon - 1][1] / ECHELONS[this.echelon][1]) ** 2)
      if (gpu === null || Math.min(gpu, this.duree) * surface < 11) {
        // s'il tient, le suivant n'attend plus que quelques secondes
        this.calme = this.attente - 4
        this.graduer(this.echelon - 1)
      }
    }
  }

  private retenir(): void {
    this.tenus[this.vue] = this.echelon
    try {
      localStorage.setItem(CLE_TENU, JSON.stringify(this.tenus))
    } catch {
      // stockage refusé : la prochaine visite repartira de l'estimation
    }
  }

  private graduer(i: number): void {
    this.echelon = i
    this.tenu = 0
    this.echelle = ECHELONS[i][1]
    this.m.regler(ECHELONS[i][0])
    this.m.oublierMesures()
  }
}
