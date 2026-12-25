import { DENSE } from './agrandir'
import type { Moteur } from './moteur'

/**
 * Du plus beau au plus sobre : palier du moteur, pixels calculés par pixel affiché.
 * À chaque palier on rogne d'abord la finesse : l'œil pardonne un peu de flou, il ne
 * pardonne pas l'herbe qui disparaît.
 */
const dense = typeof devicePixelRatio === 'number' && devicePixelRatio > DENSE
export const ECHELONS: readonly [palier: number, echelle: number][] = dense
  // au téléphone l'image s'accumule (voir accumuler.ts) : la finesse se rattrape d'une image sur l'autre, l'herbe et les ombres non. On garde donc le palier et l'on rogne les points
  ? [[3, 1.25], [3, 1], [3, 0.85], [3, 0.7], [2, 0.7], [2, 0.6], [1, 0.7], [1, 0.6], [0, 0.7], [0, 0.6], [0, 0.5]]
  : [[3, 1.5], [3, 1.25], [3, 1], [2, 1], [2, 0.85], [1, 1], [1, 0.85], [1, 0.7], [0, 0.85], [0, 0.7], [0, 0.55]]
/**
 * Ce que vaut une image à chaque palier, la plus belle valant un ; et la moitié tient à ses points, l'autre à ce qu'elle montre. Relevé
 * sur une puce Intel, dans une expédition ; le Galaxy S25 Ultra, qui n'a pas la même architecture, trouve la même moitié.
 */
const PRIX = [0.55, 0.65, 0.75, 1]
export const prix = (i: number): number => PRIX[ECHELONS[i][0]] * (0.5 + 0.5 * ECHELONS[i][1] ** 2)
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

/**
 * Ce que le joueur peut imposer, faute de quoi le jeu règle lui-même. `belle` se règle seule aussi, mais à trente
 * images par seconde : chacune a deux fois plus de temps, et un téléphone le met dans les ombres, l'herbe et la finesse.
 */
export const QUALITES = { auto: null, belle: null, sobre: 6, fine: 3, maximale: 0 } as const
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

const libre = (q: Qualite): boolean => QUALITES[q] === null

type Reglable = Pick<Moteur, 'qualite' | 'force' | 'gpu' | 'regler' | 'oublierMesures'> & Partial<Pick<Moteur, 'chronometree' | 'retour' | 'sondable' | 'hate' | 'sans'>>

/*
 * L'ÉTALON. Un téléphone ne donne pas le temps de sa carte graphique, et l'écran
 * arrondit tout au balayage : à regarder passer les images, on ne distingue pas une
 * puce qui a de la marge d'une puce à bout. Le réglage tâtonnait donc en pleine partie,
 * dix-neuf fois en deux minutes, et chaque essai coûtait un à-coup. On mesure une fois,
 * derrière le rideau, et le résultat se garde pour les visites suivantes.
 *
 * On a d'abord chronométré des images dessinées à la chaîne. Une puce de téléphone change de
 * régime sans cesse : sur un Galaxy S25 Ultra, la même image valait 9,3 ms, puis 16,8 quelques
 * secondes plus tard ; et l'échelon à qui l'on en prêtait vingt tenait en jeu ses soixante
 * images par seconde. On lui pose donc la seule question qui compte : à cet échelon, au rythme
 * de l'écran, une image manque-t-elle son tour ? Et ce n'est pas un plafond : voir `surveiller`.
 *
 * Mais quarante images ne disent que ce que la puce sait faire en pointe. Le même téléphone a tenu l'épreuve à la plus belle
 * finesse, puis l'expédition est tombée à trente images par seconde, et à dix-huit : en régime, avec le jeu qui
 * tourne à côté et la bataille par-dessus, une image lui coûte près du double. On part donc de ce que la pointe permet avec de la réserve,
 * et c'est la partie elle-même qui dit le reste.
 */
/** à changer quand une image coûte autre chose qu'avant : les vieilles mesures ne valent plus */
const ETALON = 7
const CLE_ETALON = 'palladion-etalon'
/** la toute première image compile ce que le pilote gardait pour ce moment, et la puce sort de son sommeil : on lui laisse ce temps, en ms */
const REVEIL = 900
/** à l'ouverture, un échelon se juge sur tant d'images, les premières ne comptant pas : elles paient la mise en place */
const EPREUVE = [10, 30] as const
/** entre deux images quand on n'en veut que trente par seconde, en ms ; un peu moins, pour ne pas manquer le tour d'écran qui vient */
const TRENTIEME = 1000 / 30 - 5
/** ce que la puce tient en pointe, elle le tient en régime à condition d'en ôter autant */
const RESERVE = 1.75
/** une puce plus modeste a moins de pointe : on ne lui retire que tant d'échelons, et le jeu descendra de lui-même s'il le faut */
const MODESTE = [4, 2] as const
/** trente images par seconde laissent deux fois plus de temps à chacune : cela vaut environ tant d'échelons */
const BELLE = 2
/** en jeu, on tente plus beau que la mesure : après tant de secondes de calme si la carte rend ses images bien en avance, sinon après tant */
const AISE = 12
const AUDACE = 30
/** la carte est en avance quand elle a fini une image, à l'échelon du dessus, en tant de ms après qu'on a commencé à la demander */
const AVANCE = 13
/** un essai se juge sur tant d'images, les premières ne comptant pas : elles paient la mise en place ; au-delà de cette part en retard, on revient */
const JURY = [12, 100] as const
const FAUTES = 0.1
/** un essai réussi reste en sursis tant de secondes : une puce tient deux secondes ce qu'elle ne tient pas vingt */
const SURSIS = 20
/** la carte met plus de tant de ms à rendre une image : elle est à bout ; moins de tant : elle attend, et ce n'est pas elle qui est lente */
const [PLEIN, LIBRE] = [38, 15]
/** quand elle est à bout, une image sur dix en retard s'entend comme un grincement : on ne le supporte pas plus de tant de secondes */
const GRINCE = 5
/** la vue où l'on se bat toujours : elle n'attend pas une accalmie pour apprendre */
const COMBAT = 'expedition'
/** une bataille calme tant de secondes : la prochaine se jouera un cran plus beau ; après un échec, il en faut tant d'affilée */
const [PROMESSE, SAGES] = [20, 4]
/** un échelon plus sobre qui ne rend pas cette part du temps ne vaut pas ce qu'il enlaidit */
const RENTE = 1.2
/** au-delà, en ms, l'œil voit qu'une image a manqué son tour */
const RETARD = 23
/** ce qu'on dessine pour mesurer une vue */
export interface Prise {
  vue: string
  /** la `k`-ième image : la caméra avance, comme en jeu, pour que les ombres se refassent à leur rythme */
  dessiner: (k: number) => void
}
const rond = (v: number) => Math.round(v * 10) / 10
/**
 * `couts` : ce qu'a duré une image à chaque échelon essayé, au rythme de l'écran, et `retours` ce que la carte a mis à la rendre, en ms.
 * `echelon` : ce qu'on sait tenir, et `belle` à trente images par seconde ; `mesure` : ce que l'épreuve proposait, quand le jeu a trouvé
 * mieux, ou moins bien, depuis. `pointe` : le plus beau qui ait tenu l'épreuve. `butoir` : celui qui a manqué en bataille, et `sages` les
 * batailles calmes depuis. `mp` : la taille de l'image mesurée, en millions de points de l'écran. `poids` : voir `peser`
 */
type Etalon = Record<string, { echelon: number; belle?: number; mesure?: number; pointe?: string; butoir?: number; sages?: number; mp: number; couts: Record<string, number>; retours?: Record<string, number>; poids?: Record<string, number> }>
/** les couches que l'on pèse, et les noms que leur donne le moteur */
const COUCHES: readonly [string, readonly string[]][] = [
  ['ombres', ['ombres']],
  ['bâti', ['solide', 'solideLoin', 'scene', 'pave']],
  ['arbres', ['arbre']],
  ['sol', ['sol']],
  ['herbe', ['gazon', 'herbe', 'fleur']],
  ['gens', ['gens']],
  ['ciel et eau', ['ciel', 'eau', 'nuages']],
  ['halo et occlusion', ['halo', 'occlusion']],
]
/** la vue que l'on pèse : la plus chargée */
const PESEE = 'ciel'
/** ce qu'on dessine d'affilée pour une pesée, en ms, et combien de fois on pèse chaque couche : une seule laissait quinze centièmes d'erreur */
const [LOT, PESEES] = [70, 2]
const nommer = (i: number) => ECHELONS[i].join(' x')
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
/** le plus bel échelon qui laisse de la réserve à une puce qui tient `i` en pointe */
export function moderer(i: number): number {
  const dernier = ECHELONS.length - 1
  const but = prix(i) / RESERVE
  let q = i
  while (q < dernier && prix(q) > but) q++
  return i < MODESTE[0] ? q : Math.min(q, i + MODESTE[1])
}
/** aucun échelon ne tient : le plus beau de ceux qui durent autant que le plus sobre. Ce n'est pas l'image qui est lente, l'enlaidir ne rendrait rien */
export function trancher(couts: ReadonlyMap<number, number>): number {
  const l = [...couts].sort((a, b) => a[0] - b[0])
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
  /** depuis combien de secondes l'image grince : voir GRINCE */
  private grince = 0
  /** on a cru que l'image n'y était pour rien, et l'on est remonté : ce qu'elle durait plus bas, pour en avoir le cœur net */
  private doute: { echelon: number; ms: number } | null = null
  /** l'échelon d'où vient un essai réussi, tant qu'il n'a pas duré */
  private sursis: number | null = null
  /** pourquoi on en est là : le journal de fluidité le dit */
  motif = ''
  /** l'échelon d'où l'on tente plus beau, les images vues depuis, et celles qui étaient en retard */
  private essai: { de: number; vues: number; tard: number } | null = null
  /** il pleut ou l'on se bat : l'image coûte plus que d'ordinaire, ce n'est pas le moment de tenter mieux */
  charge = false
  /** combien de tours d'écran, à soixante par seconde, chaque image a pour elle : deux quand le joueur préfère la beauté */
  pas = qualiteChoisie() === 'belle' ? 2 : 1
  private rendue = 0
  constructor(private m: Reglable) {}

  /** cette image de l'écran se passe-t-elle de nous ? À trente par seconde, une sur deux, ou trois sur quatre quand l'écran bat à cent vingt : toujours au même pas */
  saute(ms: number): boolean {
    if (this.pas < 2) return false
    if (ms - this.rendue < TRENTIEME) return true
    this.rendue = ms
    return false
  }
  private haut(su: Etalon[string] | undefined): number | undefined {
    return this.pas > 1 ? (su?.belle ?? su?.echelon) : su?.echelon
  }

  /**
   * Faut-il mesurer cette carte sur cet écran ? Non si c'est fait, si le joueur a choisi, si
   * elle dit elle-même son temps, ou si ce n'est qu'un processeur qui dessine. `points` : ceux de l'écran que l'image occupe.
   */
  ignore(puce: string, points: number, vues: readonly string[]): boolean {
    if (this.m.chronometree || this.m.qualite < 1 || this.m.force || !libre(qualiteChoisie())) return false
    this.puce = puce
    this.mp = Math.round(points / 1e4) / 100
    const su = lireEtalon(puce)
    this.etalon = Object.fromEntries(vues.filter((v) => convient(su[v], this.mp)).map((v) => [v, su[v]]))
    return vues.some((v) => !this.etalon[v])
  }
  /**
   * Éprouve chaque vue, une image par tour d'écran : du premier échelon supposé, on monte tant que cela tient, ou l'on
   * descend jusqu'à ce que cela tienne. `cadrer` donne aux cibles la taille de l'échelon en cours ; `finir` attend que la carte ait tout rendu.
   */
  *etalonner(vues: readonly Prise[], cadrer: () => void, finir: () => void): Generator<void, void> {
    const { m } = this
    const dernier = ECHELONS.length - 1
    const depart = Math.max(0, ECHELONS.findIndex(([q]) => q === m.qualite))
    let [k, reveillee] = [0, false]
    for (const { vue, dessiner } of vues) {
      if (this.etalon[vue]) continue
      const couts = new Map<number, number>()
      const retours: Record<string, number> = {}
      const suivante = () => dessiner(k++)
      if (!reveillee) {
        this.graduer(depart)
        cadrer()
        const t = performance.now()
        m.hate = true
        m.sondable = false
        while (performance.now() - t < REVEIL) {
          for (let i = 0; i < 4; i++) suivante()
          finir()
          yield
        }
        m.hate = false
        m.sondable = true
        reveillee = true
      }
      const tenir = (i: number) => this.tenir(i, suivante, cadrer, couts, retours)
      let i = depart
      let bon = yield* tenir(i)
      while (!bon && i < dernier) {
        // plusieurs échelons plus bas et rien de gagné : le téléphone économise sa batterie, ou bien c'est le processeur
        if (i - depart >= PREUVE && couts.get(i)! > couts.get(depart)! * 0.88) break
        i = Math.min(dernier, i + (couts.get(i)! > RAME ? 2 : 1))
        bon = yield* tenir(i)
      }
      // un échelon n'est refusé qu'au second raté : autre chose a pu voler la carte pendant le premier
      if (bon)
        for (let rates = couts.has(i - 1) ? 1 : 0; i > 0 && rates < 2; )
          if (yield* tenir(i - 1)) rates = couts.has(--i - 1) ? 1 : 0
          else rates++
      else i = trancher(couts)
      const pointe = nommer(i)
      if (bon) i = moderer(i)
      const [echelon, belle] = this.pas > 1 ? [Math.min(dernier, i + BELLE), i] : [i, Math.max(0, i - BELLE)]
      this.etalon[vue] = { echelon, belle, pointe, mp: this.mp, couts: Object.fromEntries([...couts].map(([i, ms]) => [nommer(i), rond(ms)])), retours }
      if (vue === PESEE && m.sans) this.etalon[vue].poids = yield* this.peser(i, suivante, cadrer, finir)
    }
    this.graver()
    this.echelon = -1
  }
  /**
   * Où passe le temps d'une image, sur cette carte-ci ? Celle d'un ordinateur ne lui ressemble pas : seul le joueur peut
   * nous le dire, par son journal. La puce change de régime en cours de route : chaque pesée se glisse donc entre deux
   * images entières, et l'on ne garde que son rapport à elles, en centièmes de ce que l'image gagne à se passer de la couche.
   */
  private *peser(i: number, dessiner: () => void, cadrer: () => void, finir: () => void): Generator<void, Record<string, number>> {
    const { m } = this
    m.sondable = false
    this.graduer(i)
    cadrer()
    let n = 4
    const lot = function* (): Generator<void, number> {
      // les premières images d'un changement paient sa mise en place
      dessiner()
      dessiner()
      finir()
      const t = performance.now()
      for (let k = 0; k < n; k++) dessiner()
      finir()
      const ms = (performance.now() - t) / n
      n = Math.max(3, Math.min(16, Math.round(LOT / Math.max(1, ms))))
      yield
      return ms
    }
    yield* lot()
    let entiere = yield* lot()
    const l: Record<string, number> = { 'image entière, ms': rond(entiere) }
    const essais: [string, readonly string[], number][] = [...COUCHES.map(([nom, sans]): [string, readonly string[], number] => [nom, sans, 1]), ['tout le décor', COUCHES.flatMap(([, s]) => s), 1], ['neuf points sur dix', [], 0.3]]
    const releves: Record<string, number[]> = {}
    for (const [nom, sans, k] of Array.from({ length: PESEES }, () => essais).flat()) {
      m.sans = new Set(sans)
      if (k < 1) {
        this.echelle *= k
        cadrer()
      }
      const ms = yield* lot()
      m.sans = new Set()
      if (k < 1) {
        this.graduer(i)
        cadrer()
      }
      const apres = yield* lot()
      ;(releves[nom] ??= []).push(100 * (1 - (2 * ms) / (entiere + apres)))
      entiere = apres
    }
    m.sondable = true
    for (const [nom, v] of Object.entries(releves)) l[nom] = Math.round(v.reduce((a, b) => a + b) / v.length)
    return l
  }
  /** à cet échelon, l'image suit-elle l'écran ? */
  private *tenir(i: number, dessiner: () => void, cadrer: () => void, couts: Map<number, number>, retours: Record<string, number>): Generator<void, boolean> {
    const { m } = this
    const permis = Math.floor(EPREUVE[1] * FAUTES)
    this.graduer(i)
    cadrer()
    let [avant, n, duree, tard] = [0, 0, 0, 0]
    for (let v = 0; v < EPREUVE[0] + EPREUVE[1] && tard <= permis; v++) {
      // ombres et sol se refont d'un trait pour ce palier : en jeu, cela s'étale, et l'on jugerait le chantier au lieu de l'image
      m.hate = v < 3
      dessiner()
      let t = 0
      // à trente par seconde, on laisse passer un tour sur deux, comme en jeu
      do {
        yield
        t = performance.now()
      } while (this.pas > 1 && t - avant < TRENTIEME)
      if (v >= EPREUVE[0]) {
        n++
        duree += t - avant
        if (t - avant > RETARD * this.pas) tard++
      }
      avant = t
    }
    m.hate = false
    couts.set(i, Math.min(couts.get(i) ?? 1e9, duree / n))
    if (m.retour) retours[nommer(i)] = rond(m.retour)
    return tard <= permis
  }
  /**
   * Au premier dessin d'un palier, le pilote prépare ce qu'il n'avait jamais tracé : un tiers de seconde d'arrêt sur un
   * téléphone, en pleine partie, le jour où l'on tentait mieux. On le lui fait faire derrière le rideau, une fois. Au téléphone,
   * chaque finesse a aussi ses toiles (voir `Moteur.dimensionner`) : celles du dessus et du dessous sont prêtes avant qu'on en ait besoin.
   */
  devancer(cadrer: () => void, dessiner: () => void, finir: () => void): void {
    const { m, echelon: i } = this
    const l = [i + 1, i - 1].filter((e) => e >= 0 && e < ECHELONS.length && (dense || (e < i && ECHELONS[e][0] !== ECHELONS[i][0])))
    if (m.force || i < 0 || !l.length) return
    m.hate = true
    for (const e of [...l, i]) {
      this.graduer(e)
      cadrer()
      dessiner()
    }
    m.hate = false
    finir()
  }
  private graver(): void {
    try {
      // l'expédition et la cité se mesurent chacune à son tour : l'une n'efface pas l'autre
      localStorage.setItem(CLE_ETALON, JSON.stringify({ puce: `${ETALON}|${this.puce}`, vues: { ...lireEtalon(this.puce), ...this.etalon } }))
    } catch {
      // stockage refusé : on mesurera de nouveau à la prochaine visite
    }
  }

  /** le choix du joueur, gardé d'une visite à l'autre */
  choisir(q: Qualite): void {
    try {
      localStorage.setItem(CLE, q)
      // rendre la main au jeu, c'est aussi lui demander de mesurer de nouveau, à la prochaine ouverture
      if (libre(q)) localStorage.removeItem(CLE_ETALON)
    } catch {
      // stockage refusé : le choix vaut pour cette visite
    }
    this.imposer(q)
  }
  private imposer(q: Qualite): void {
    const i = QUALITES[q]
    const pas = q === 'belle' ? 2 : 1
    const change = pas !== this.pas
    this.pas = pas
    this.m.force = i !== null
    this.calme = 0
    this.plafond = 0
    this.attente = PATIENCE
    this.depart = null
    this.sourd = 0
    this.essai = this.doute = this.sursis = null
    this.vues.clear()
    if (i !== null) this.graduer(i, 'choix du joueur')
    else if (change) this.graduer(this.haut(this.etalon[this.vue]) ?? this.echelon, 'choix du joueur')
  }

  /** on change de façon de regarder : chacune retrouve l'échelon qu'elle tenait */
  regarder(vue: string): void {
    if (vue === this.vue) return
    // un essai qu'on interrompt ne prouve rien
    if (this.essai) this.graduer(this.essai.de, 'essai interrompu')
    this.essai = this.doute = this.sursis = null
    if (this.echelon >= 0) this.vues.set(this.vue, { echelon: this.echelon, plafond: this.plafond, attente: this.attente })
    this.vue = vue
    if (this.echelon < 0 || this.m.force) return
    const q = this.vues.get(vue) ?? { echelon: this.haut(this.etalon[vue]) ?? this.tenus[vue] ?? this.premier, plafond: 0, attente: PATIENCE }
    this.mesures = []
    this.calme = 0
    this.depart = null
    this.plafond = q.plafond
    this.attente = q.attente
    if (q.echelon !== this.echelon) this.graduer(q.echelon, 'autre vue')
  }

  doser(ms: number): void {
    const { m } = this
    if (this.echelon < 0) {
      this.premier = ECHELONS.findIndex(([q]) => q === m.qualite) + (m.qualite === 3 ? 2 : 0)
      this.graduer(this.haut(this.etalon[this.vue]) ?? this.tenus[this.vue] ?? this.premier)
      if (qualiteChoisie() !== 'auto') this.imposer(qualiteChoisie())
    }
    if (ms > 250) return
    // tout se juge comme à soixante images par seconde : chacune a seulement deux tours pour elle
    ms /= this.pas
    this.mesures.push(ms)
    if (this.etalon[this.vue] && !m.force) return this.essai ? this.juger(ms) : this.surveiller(this.etalon[this.vue])
    if (this.mesures.length < 50) return
    const passe = this.mesures.reduce((a, b) => a + b, 0) / 1000
    // la moyenne voit les demi-mesures que la médiane arrondit au balayage de l'écran
    const moyenne = passe * 20
    this.duree = this.mesures.sort((a, b) => a - b)[25]
    this.mesures = []
    if (m.force) return
    const gpu = m.gpu === null ? null : m.gpu / this.pas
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
   * Quand on sait ce que vaut la carte, on part de là. On descend si l'image manque son tour plusieurs secondes de suite, ou si
   * elle grince longtemps quand la carte est à bout ; d'autant plus bas qu'elle rame. Ce qui a tenu en jeu se garde d'une visite à
   * l'autre, en moins bien comme en mieux : l'épreuve du lancement n'est qu'un point de départ.
   *
   * Quand la carte rend ses images en avance, ou quand tout est calme depuis longtemps, on tente l'échelon du dessus. Un essai
   * manqué ne dure pas deux secondes, et le suivant attend deux fois plus ; un essai réussi doit encore durer vingt secondes.
   *
   * Descendre ne rend parfois rien : c'est le processeur, ou l'économie d'énergie, et l'on remonte. Mais on le vérifie : sur un
   * Galaxy S25 Ultra, c'était bien l'image, que la bataille alourdissait plus vite qu'on ne l'allégeait. Le jeu était remonté au
   * plus beau, à dix-huit images par seconde, et n'écoutait plus rien pendant une minute et demie.
   */
  private surveiller(su: Etalon[string]): void {
    if (this.mesures.length < 60) return
    const haut = this.haut(su)!
    const n = this.mesures.length
    const passe = this.mesures.reduce((a, b) => a + b, 0) / 1000
    const moyenne = (passe * 1000) / n
    const retards = this.mesures.filter((d) => d > RETARD).length / n
    this.duree = this.mesures.sort((a, b) => a - b)[n >> 1]
    this.mesures = []
    this.tenu += passe
    this.sourd = Math.max(0, this.sourd - passe)
    this.part += (retards - this.part) * 0.3
    const retour = this.m.retour ? this.m.retour / this.pas : null
    const pleine = retour !== null && retour > PLEIN
    if (this.doute && this.tenu > 1.5) {
      const { echelon, ms } = this.doute
      this.doute = null
      // on allait mieux plus bas : c'était bien l'image
      if (moyenne > ms * 1.1) {
        this.sourd = 0
        this.surdite = SURDITE
        this.attente = Math.min(this.attente * 2, 900)
        this.plafond = echelon
        return this.graduer(echelon, 'on allait mieux plus bas')
      }
    }
    const rame = pleine && moyenne > 27 && this.tenu > 1.5
    if (this.tenu < 4 && !rame) return
    const tard = rame || this.part > 0.3
    this.grince = tard || !pleine || this.part < 0.1 ? 0 : this.grince + passe
    if (tard || this.grince > GRINCE) {
      this.calme = this.grince = 0
      this.elan = false
      // la carte attend qu'on lui donne de l'ouvrage : lui en donner moins ne changerait rien
      if (this.sourd > 0 || (retour !== null && retour < LIBRE)) return
      if (this.sursis !== null) {
        this.attente = Math.min(this.attente * 2, 900)
        this.plafond = this.sursis
        return this.graduer(this.sursis, 'l’essai n’a pas duré')
      }
      const dernier = ECHELONS.length - 1
      const d = (this.depart ??= { echelon: this.echelon, ms: moyenne })
      const pas = this.echelon - d.echelon
      // plusieurs échelons plus bas et rien de gagné : ce n'est peut-être pas l'image qui est lente
      if (moyenne > d.ms * 0.88 && (pas >= (pleine ? PREUVE : 2) || (pas > 0 && this.echelon === dernier))) {
        this.sourd = this.surdite
        this.surdite = Math.min(this.surdite * 2, 900)
        this.depart = null
        this.doute = { echelon: this.echelon, ms: moyenne }
        return this.graduer(d.echelon, 'descendre ne rendait rien')
      }
      if (this.echelon === dernier) return
      if (this.echelon < this.plafond) this.attente = Math.min(this.attente * 2, 900)
      this.plafond = this.plusBas(moyenne, pleine)
      this.graduer(this.plafond, `une image dure ${Math.round(moyenne * this.pas)} ms`)
    } else if (this.part < 0.06) {
      this.depart = null
      this.calme += passe
      if (this.sursis !== null && this.calme >= SURSIS) {
        this.sursis = null
        this.garder(su, this.echelon)
      }
      if (this.echelon > haut) {
        // ce n'est ni l'averse ni la mêlée, ou bien l'on s'y bat toujours : voilà ce que la carte tient, et l'on en repartira
        if (!this.elan && this.calme >= TENUE && (!this.charge || this.vue === COMBAT)) {
          if (this.vue === COMBAT) su.butoir = this.echelon - 1
          return this.garder(su, this.echelon)
        }
        if (this.calme < (this.elan ? MARCHE : this.attente * 3)) return
        this.calme = 0
        this.graduer(this.echelon - 1, 'le calme revient')
      } else if (this.echelon > 0 && !this.charge && this.sursis === null && this.calme >= (this.enAvance() ? AISE : AUDACE) * (this.attente / PATIENCE)) {
        this.calme = 0
        const de = this.echelon
        this.graduer(de - 1, 'essai')
        this.essai = { de, vues: 0, tard: 0 }
      }
    } else {
      this.depart = null
      this.calme = 0
    }
  }

  /** où descendre quand une image dure tant : d'un échelon au moins, et d'un coup là où elle devrait tenir. Chaque marche de trop, c'est deux secondes à ramer */
  private plusBas(moyenne: number, pleine: boolean): number {
    // une carte à bout enchaîne les images : ce qui les sépare est ce qu'elles coûtent, à l'arrondi de l'écran près
    const but = prix(this.echelon) * Math.max(0.5, (pleine ? 19 : 22) / moyenne)
    let i = this.echelon + 1
    while (i < ECHELONS.length - 1 && prix(i) > but) i++
    return i
  }
  /**
   * La bataille s'achève. On n'y tente rien, de peur d'arrêter l'image en pleine mêlée ; mais si elle est restée calme, la
   * prochaine partira d'un cran plus haut, préparé derrière le rideau. Un cran qui a déjà manqué se fait attendre.
   */
  conclure(): void {
    const su = this.etalon[this.vue]
    const { retour } = this.m
    if (!su || this.m.force || this.echelon < 1 || this.echelon !== this.haut(su) || this.calme < PROMESSE || (retour && retour / this.pas > PLEIN)) return
    su.sages = (su.sages ?? 0) + 1
    if (this.echelon - 1 <= (su.butoir ?? -1) && su.sages < SAGES) return this.graver()
    su.sages = 0
    this.garder(su, this.echelon - 1)
  }

  /** l'échelon du dessus tiendrait-il dans le temps que la carte met à rendre une image ? */
  private enAvance(): boolean {
    const retour = (this.m.retour ?? 0) / this.pas
    if (!retour) return false
    const [a, b] = [ECHELONS[this.echelon], ECHELONS[this.echelon - 1]]
    // la moitié d'une image tient à ses pixels, l'autre à ce qu'elle montre
    const surcout = (0.5 + 0.5 * (b[1] / a[1]) ** 2) * (b[0] > a[0] ? 1.35 : 1)
    return retour * Math.max(1, surcout) < AVANCE
  }
  private juger(ms: number): void {
    const e = this.essai!
    this.mesures = []
    if (++e.vues <= JURY[0]) return
    if (ms > RETARD) e.tard++
    const fautes = FAUTES * (JURY[1] - JURY[0])
    if (e.tard > fautes) {
      this.essai = null
      this.attente = Math.min(this.attente * 2, 900)
      this.graduer(e.de, 'essai manqué')
    } else if (e.vues >= JURY[1]) {
      this.essai = null
      this.sursis = e.de
    }
  }
  private garder(su: Etalon[string], echelon: number): void {
    if (this.pas > 1) su.belle = echelon
    else {
      su.mesure ??= su.echelon
      su.echelon = echelon
    }
    this.graver()
  }

  /**
   * L'averse est finie, la bataille aussi : ce qui a fait descendre n'est plus là, inutile d'attendre comme
   * on attend qu'un téléphone refroidisse. Le joueur gardait trois minutes une image de temps de pluie.
   */
  soulager(): void {
    this.elan = true
    // l'autre vue a pu descendre pour la même raison : elle repartira de sa mesure
    for (const [v, q] of this.vues) if (this.etalon[v]) this.vues.set(v, { ...q, echelon: Math.min(q.echelon, this.haut(this.etalon[v])! + 1) })
  }

  private retenir(): void {
    this.tenus[this.vue] = this.echelon
    try {
      localStorage.setItem(CLE_TENU, JSON.stringify(this.tenus))
    } catch {
      // stockage refusé : la prochaine visite repartira de l'estimation
    }
  }

  private graduer(i: number, motif = ''): void {
    this.echelon = i
    this.motif = motif
    this.sursis = null
    this.tenu = 0
    this.part = 0
    this.grince = 0
    this.echelle = ECHELONS[i][1]
    this.m.regler(ECHELONS[i][0])
    this.m.oublierMesures()
  }
}
