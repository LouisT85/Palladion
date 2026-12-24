import { DENSE } from './agrandir'
import type { Moteur } from './moteur'

/**
 * Du plus beau au plus sobre : palier du moteur, pixels calculés par pixel affiché.
 * À chaque palier on rogne d'abord la finesse : l'œil pardonne un peu de flou, il ne
 * pardonne pas l'herbe qui disparaît.
 */
const dense = typeof devicePixelRatio === 'number' && devicePixelRatio > DENSE
export const ECHELONS: readonly [palier: number, echelle: number][] = [[3, 1.5], [3, 1.25],
  // sur un écran de téléphone, un pixel de plus se voit mieux qu'un brin d'herbe de plus
  dense ? [2, 1.25] : [3, 1], [2, 1], [2, 0.85], [1, 1], [1, 0.85], [1, 0.7], [0, 0.85], [0, 0.7], [0, 0.55]]
/** le calme qu'il faut avant de retenter l'échelon qui a échoué, en secondes ; il double à chaque échec */
const PATIENCE = 20
/** descendre d'autant d'échelons divise le travail par deux au moins : si la cadence n'a pas bougé, la carte n'y est pour rien */
const PREUVE = 4
/** une carte mesurée sait où remonter : une fois passé ce qui pesait, on tient tant de secondes à chaque marche */
const MARCHE = 6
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

/** ce qu'on accepte de calculer, en points */
const POINTS = 4.6e6
/**
 * La taille de la toile et ce qu'on calcule par pixel de toile. Un écran de téléphone
 * a trois pixels par point : on part de deux, et la finesse gagnée va à ses vrais pixels.
 * Sa toile garde toujours la taille de l'écran : ce qui manque, l'agrandisseur le dessine
 * (voir agrandir.ts), et changer de finesse ne refait plus la toile. Un portable à
 * l'affichage grossi est dense lui aussi, mais il a trop de points pour s'y tromper.
 */
export function tailler(w: number, h: number, echelle: number, dense: number): [w: number, h: number, k: number, agrandit: boolean] {
  const base = Math.min(2, dense)
  if (dense > DENSE && w * h * dense * dense <= POINTS) return [w * dense, h * dense, Math.min(1, (base * echelle) / dense), true]
  const dpr = Math.min(dense, base * Math.max(1, echelle))
  // un écran dense n'a pas besoin qu'on suréchantillonne en plus : on borne le nombre de pixels calculés
  return [w * dpr, h * dpr, Math.min((base * echelle) / dpr, Math.sqrt(POINTS / (w * h * dpr * dpr))), false]
}

type Reglable = Pick<Moteur, 'qualite' | 'force' | 'gpu' | 'regler' | 'oublierMesures'> & Partial<Pick<Moteur, 'chronometree' | 'hate'>>

/*
 * L'ÉTALON. Un téléphone ne donne pas le temps de sa carte graphique, et l'écran
 * arrondit tout au balayage : à regarder passer les images, on ne distingue pas une
 * puce qui a de la marge d'une puce à bout. Le réglage tâtonnait donc en pleine partie,
 * dix-neuf fois en deux minutes, et chaque essai coûtait un à-coup. On mesure une fois
 * pour toutes, derrière le rideau : quelques images de suite sans attendre l'écran,
 * puis on oblige la carte à finir. Le résultat se garde pour les visites suivantes.
 */
/** à changer quand une image coûte autre chose qu'avant : les vieilles mesures ne valent plus */
const ETALON = 4
const CLE_ETALON = 'palladion-etalon'
/** ce qu'une image peut prendre, en ms, sur les seize et demi d'un écran : le reste est pour le jeu, et pour un téléphone qui chauffe */
const BUDGET = 12.5
/** un échelon plus sobre qui ne rend pas cette part du temps ne vaut pas ce qu'il enlaidit */
const RENTE = 1.2
/** au-delà, en ms, l'œil voit qu'une image a manqué son tour */
const RETARD = 23
/** ce qu'on dessine pour mesurer une vue */
export interface Prise {
  vue: string
  dessiner: () => void
}
/** `couts` : une image à chaque échelon essayé ; `fil` : ce que le jeu met à la commander ; `nu` : la même, presque sans pixels. Le tout en ms */
const rond = (v: number) => Math.round(v * 10) / 10
/** `mp` : la taille de l'image mesurée, en millions de points de l'écran */
type Etalon = Record<string, { echelon: number; mp: number; couts: Record<string, number>; fil?: number; nu?: number }>
/**
 * une mesure vaut pour une image à peu près de la même taille : une barre d'adresse qui se
 * replie n'est pas un autre écran. Et une mesure un peu trop prudente vaut mieux qu'une autre attente
 */
const convient = (e: Etalon[string] | undefined, mp: number): boolean => !!e && mp < e.mp * 1.2 && mp > e.mp * 0.6
function lireEtalon(puce: string): Etalon {
  try {
    const l = JSON.parse(localStorage.getItem(CLE_ETALON) ?? '{}') as { puce?: string; vues?: Etalon }
    return l.puce === `${ETALON}|${puce}` && l.vues ? l.vues : {}
  } catch {
    return {}
  }
}
/** d'après ce que coûte chaque échelon essayé, le plus beau qui tienne ; si aucun ne tient, le plus beau de ceux qui coûtent autant que le plus sobre */
export function trancher(couts: ReadonlyMap<number, number>): number {
  const l = [...couts].sort((a, b) => a[0] - b[0])
  const tient = l.find(([, ms]) => ms <= BUDGET)
  if (tient) return tient[0]
  const bas = l[l.length - 1][1]
  return l.find(([, ms]) => ms <= bas * RENTE)![0]
}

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
  /** ce que la mesure a trouvé pour chaque vue, et ce que coûte chaque échelon, en ms */
  etalon: Etalon = {}
  private puce = ''
  private mp = 0
  /** ce qui pesait vient de cesser : on remonte sans patienter, jusqu'à la mesure ou au premier retard */
  private elan = false
  /** la part des images en retard, lissée, et depuis combien de secondes on tient cet échelon */
  private part = 0
  constructor(private m: Reglable) {}

  /**
   * Faut-il mesurer cette carte sur cet écran ? Non si c'est fait, si le joueur a choisi, si
   * elle dit elle-même son temps, ou si ce n'est qu'un processeur qui dessine. `points` : ceux de l'écran que l'image occupe.
   */
  ignore(puce: string, points: number, vues: readonly string[]): boolean {
    if (this.m.chronometree || this.m.qualite < 1 || this.m.force || qualiteChoisie() !== 'auto') return false
    this.puce = puce
    this.mp = Math.round(points / 1e4) / 100
    const su = lireEtalon(puce)
    this.etalon = Object.fromEntries(vues.filter((v) => convient(su[v], this.mp)).map((v) => [v, su[v]]))
    return vues.some((v) => !this.etalon[v])
  }
  /**
   * Mesure chaque vue, un échelon par tour. `cadrer` donne aux cibles la taille de
   * l'échelon en cours ; `finir` attend que la carte ait tout rendu.
   */
  *etalonner(vues: readonly Prise[], cadrer: () => void, finir: () => void): Generator<void, void> {
    const { m } = this
    const dernier = ECHELONS.length - 1
    // immobile, le moteur ne referait ni ses ombres ni son sol : la mesure croirait l'image moins chère qu'en marche
    m.hate = true
    const depart = Math.max(0, ECHELONS.findIndex(([q]) => q === m.qualite))
    for (const { vue, dessiner } of vues) {
      if (this.etalon[vue]) continue
      const couts = new Map<number, number>()
      let fil = 1e9
      const chronometrer = (): number => {
        cadrer()
        // les premières images d'un échelon paient sa mise en place
        for (let k = 0; k < 2; k++) dessiner()
        finir()
        let mieux = 1e9
        for (let essai = 0; essai < 2; essai++) {
          const t = performance.now()
          // quatre : les cartes d'ombre lointaines ne se refont qu'une image sur deux ou quatre
          for (let k = 0; k < 4; k++) dessiner()
          fil = Math.min(fil, (performance.now() - t) / 4)
          finir()
          mieux = Math.min(mieux, (performance.now() - t) / 4)
          if (mieux > 60) break
        }
        return mieux
      }
      const peser = (i: number): number => {
        this.graduer(i)
        const ms = chronometrer()
        couts.set(i, rond(ms))
        return ms
      }
      let i = depart
      // la toute première image d'une vue compile ce que le pilote gardait pour ce moment
      peser(i)
      yield
      let ms = peser(i)
      yield
      if (ms <= BUDGET)
        while (i > 0) {
          ms = peser(--i)
          yield
          if (ms > BUDGET) break
        }
      else
        while (i < dernier && ms > BUDGET) {
          const saut = ms > BUDGET * 2 ? 2 : 1
          i = Math.min(dernier, i + saut)
          ms = peser(i)
          yield
          if (ms <= BUDGET && saut > 1) {
            peser(i - 1)
            yield
          }
        }
      const echelon = trancher(couts)
      this.graduer(echelon)
      this.echelle *= 0.3
      this.etalon[vue] = { echelon, mp: this.mp, couts: Object.fromEntries([...couts].map(([i, ms]) => [ECHELONS[i].join(' x'), ms])), fil: rond(fil), nu: rond(chronometrer()) }
      yield
    }
    try {
      // l'expédition et la cité se mesurent chacune à son tour : l'une n'efface pas l'autre
      localStorage.setItem(CLE_ETALON, JSON.stringify({ puce: `${ETALON}|${this.puce}`, vues: { ...lireEtalon(this.puce), ...this.etalon } }))
    } catch {
      // stockage refusé : on mesurera de nouveau à la prochaine visite
    }
    m.hate = false
    this.echelon = -1
  }

  /** le choix du joueur, gardé d'une visite à l'autre */
  choisir(q: Qualite): void {
    try {
      localStorage.setItem(CLE, q)
      // rendre la main au jeu, c'est aussi lui demander de mesurer de nouveau, à la prochaine ouverture
      if (q === 'auto') localStorage.removeItem(CLE_ETALON)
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
    const q = this.vues.get(vue) ?? { echelon: this.etalon[vue]?.echelon ?? this.tenus[vue] ?? this.premier, plafond: 0, attente: PATIENCE }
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
      this.graduer(this.etalon[this.vue]?.echelon ?? this.tenus[this.vue] ?? this.premier)
      if (qualiteChoisie() !== 'auto') this.imposer(qualiteChoisie())
    }
    if (ms > 250) return
    this.mesures.push(ms)
    if (this.etalon[this.vue] && !m.force) return this.surveiller(this.etalon[this.vue].echelon)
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

  /**
   * Quand on sait ce que vaut la carte, on n'essaie plus rien au-dessus. On ne descend que
   * si l'image manque son tour pour de bon, plusieurs secondes de suite (un téléphone qui
   * chauffe), et l'on remonte après un long calme, sans dépasser ce que la mesure permet.
   */
  private surveiller(haut: number): void {
    if (this.mesures.length < 60) return
    const n = this.mesures.length
    const passe = this.mesures.reduce((a, b) => a + b, 0) / 1000
    const moyenne = (passe * 1000) / n
    const retards = this.mesures.filter((d) => d > RETARD).length / n
    this.duree = this.mesures.sort((a, b) => a - b)[n >> 1]
    this.mesures = []
    this.tenu += passe
    this.sourd = Math.max(0, this.sourd - passe)
    this.part += (retards - this.part) * 0.3
    if (this.tenu < 4) return
    if (this.part > 0.3) {
      this.calme = 0
      this.elan = false
      if (this.sourd > 0) return
      const d = (this.depart ??= { echelon: this.echelon, ms: moyenne })
      // deux échelons plus bas et rien de gagné : ce n'est pas l'image qui est lente
      if (this.echelon - d.echelon >= 2 && moyenne > d.ms * 0.88) {
        this.sourd = this.surdite
        this.surdite = Math.min(this.surdite * 2, 900)
        this.depart = null
        this.graduer(d.echelon)
        return
      }
      if (this.echelon === ECHELONS.length - 1) return
      if (this.echelon < this.plafond) this.attente = Math.min(this.attente * 2, 900)
      this.plafond = Math.min(ECHELONS.length - 1, this.echelon + (moyenne > RAME ? 2 : 1))
      this.graduer(this.plafond)
    } else if (this.part < 0.06) {
      this.depart = null
      this.calme += passe
      if (this.echelon <= haut || this.calme < (this.elan ? MARCHE : this.attente * 3)) return
      this.calme = 0
      this.graduer(this.echelon - 1)
    } else {
      this.depart = null
      this.calme = 0
    }
  }

  /**
   * L'averse est finie, la bataille aussi : ce qui a fait descendre n'est plus là, inutile d'attendre comme
   * on attend qu'un téléphone refroidisse. Le joueur gardait trois minutes une image de temps de pluie.
   */
  soulager(): void {
    this.elan = true
    // l'autre vue a pu descendre pour la même raison : elle repartira de sa mesure
    for (const [v, q] of this.vues) if (this.etalon[v]) this.vues.set(v, { ...q, echelon: Math.min(q.echelon, this.etalon[v].echelon + 1) })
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
    this.part = 0
    this.echelle = ECHELONS[i][1]
    this.m.regler(ECHELONS[i][0])
    this.m.oublierMesures()
  }
}
