import { PAR_RADIAN } from './animation'
import { borne, lisse, mix, type V3 } from './maths'
import { cadence, foulee } from './travail'
import { hauteurVolee, type Enceinte, type Guet, type Volee } from './cite/murs'
import type { Camera } from './moteur'
import type { Obstacles } from './obstacles'
import type { Haies } from './voirie'
import type { Cible } from './paroles'
import { Itineraire, percee, type Pied, type Prise, type Relief, type Trace } from './suivi'
import { DOUVE, hauteur, R_MUR, Y_EAU } from './terrain'

/** le chef va au petit trot ; Maj, un double clic ou un long trajet le font sprinter */
export const TROT = 4.4
export const SPRINT = 7.4
/** au-delà, un simple clic vaut un sprint : on ne traverse pas la ville au pas */
export const LOIN = 12
/** ce qui serre un corps arrêté contre un mur : voir Obstacles.serre */
const SERRE = 0.06
const TAILLE = 1.06

/** le rempart tel qu'on l'arpente ; sans plan détaillé, un simple anneau */
export type Ronde = Pick<Enceinte, 'h' | 'r0' | 'r1' | 'coupes'> & Partial<Enceinte>
/** un trajet imposé : on gravit une échelle ou une volée, pas à pas */
export interface Trajet {
  pas: V3[]
  /** ce vers quoi le corps reste tourné sur une échelle, et le regard à l'arrivée */
  face?: number
  vers?: number
  fin: () => void
}
/** le pays qu'on arpente ; par défaut, celui de la cité */
export interface Pays {
  hauteur: (x: number, z: number, douve?: boolean) => number
  /** niveau de la mer, où l'on n'entre pas */
  eau: number
  /** les pieds ne descendent jamais plus bas */
  fond: number
}
const TROADE: Pays = { hauteur, eau: Y_EAU, fond: -0.1 }
/** un point du rempart : `u` le long du mur, `v` depuis son axe vers la plaine */
export const auMur = (a: number, u: number, v: number): [number, number] => {
  const r = R_MUR + v
  return [Math.cos(a) * r + Math.sin(a) * u, Math.sin(a) * r - Math.cos(a) * u]
}
/** un point de la plaine, en x et z, et l'altitude à laquelle on l'a pris */
type Sol = [x: number, z: number, h: number]
const tour = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** un ressort amorti au plus juste : il rejoint `but` en `temps` secondes, sans à-coup ni dépassement. [place, vitesse] */
export const ressort = (x: number, v: number, but: number, temps: number, dt: number): [number, number] => {
  const w = 2 / temps
  const e = Math.exp(-w * dt)
  const d = x - but
  const q = (v + w * d) * dt
  return [but + (d + q) * e, (v - w * q) * e]
}
/**
 * Le même ressort derrière un but qui avance de `de` à `but` pendant l'image. Le traiter comme immobile
 * rend une traîne plus ou moins longue selon la durée de l'image : dès que la cadence hésite entre
 * seize et trente-trois millisecondes, ce que l'on suit tremble devant la caméra.
 */
export const ressortMobile = (x: number, v: number, de: number, but: number, temps: number, dt: number): [number, number] => {
  if (dt <= 0) return [x, v]
  const u = (but - de) / dt
  const [y, vy] = ressort(x - de + u * temps, v - u, 0, temps, dt)
  return [but - u * temps + y, u + vy]
}

/*
 * ═══════════════════════════ TROIS FAÇONS DE REGARDER ═══════════════════════════
 *  · SURVOL : on tourne autour du village comme autour d'une maquette ;
 *  · VISITE : la caméra se promène seule, de plan en plan ;
 *  · À PIED : à hauteur d'homme, murs et mer font obstacle.
 */
export type Mode = 'survol' | 'visite' | 'pied' | 'portrait'

export interface Pose {
  x: number
  y: number
  z: number
  lacet: number
  site: number
  dist: number
}

/** la caméra est-elle encore là où on l'avait laissée ? */
export const memePose = (a: Pose, b: Pose) => (['x', 'z', 'lacet', 'site', 'dist'] as const).every((k) => Math.abs(a[k] - b[k]) < 0.01)

/** l'ouverture verticale de la vue du ciel */
const FOV = 0.68
/** d'ensemble : du port aux carrières, tout ce qui se bâtit est dans l'image */
export const DEPART: Pose = { x: -7, y: 4, z: 13, lacet: -0.26, site: 0.44, dist: 102 }

/** un point de vue tenu pour le joueur : d'où l'on voit, ce que l'on vise, et l'ouverture */
export interface Plan {
  oeil: V3
  cible: V3
  fov: number
  /** ce vers quoi le chef se tourne pendant qu'on regarde d'ici */
  face?: [number, number]
  /** en combien de secondes l'œil y vient */
  pas?: number
}

/** où l'on demande au chef d'aller */
export interface But {
  x: number
  z: number
  ronde?: boolean
  vers?: [number, number]
}

const VISITE: (Pose & { d: number })[] = [
  { x: 0, y: 1, z: 4, lacet: -0.5, site: 0.42, dist: 96, d: 8 },
  { x: 24, y: 3, z: 0, lacet: 0.75, site: 0.2, dist: 38, d: 7 },
  { x: 14, y: 2, z: 0, lacet: 1.35, site: 0.17, dist: 24, d: 7 },
  { x: 0, y: 1.6, z: 0, lacet: 0.55, site: 0.22, dist: 19, d: 8 },
  { x: -11, y: 3.4, z: -14, lacet: 0.35, site: 0.15, dist: 20, d: 7 },
  { x: -11, y: 3, z: -14, lacet: -0.65, site: 0.27, dist: 27, d: 7 },
  { x: -15, y: 1.5, z: 12, lacet: -0.9, site: 0.3, dist: 22, d: 7 },
  { x: -36, y: 1.5, z: 49, lacet: -1.25, site: 0.22, dist: 34, d: 8 },
  { x: -16, y: 1, z: 40, lacet: -0.35, site: 0.27, dist: 62, d: 8 },
]

/** les deux vues que l'on mesure à l'ouverture (voir Dosage.etalonner) : la cité entière, et la grand-place derrière le chef, là où il y a le plus à voir */
export const VUES_TYPES: { ciel: Camera; pied: Camera } = {
  ciel: { oeil: [DEPART.x + Math.sin(DEPART.lacet) * Math.cos(DEPART.site) * DEPART.dist, DEPART.y + Math.sin(DEPART.site) * DEPART.dist, DEPART.z + Math.cos(DEPART.lacet) * Math.cos(DEPART.site) * DEPART.dist], cible: [DEPART.x, DEPART.y, DEPART.z], fov: FOV },
  pied: { oeil: [2, 1.9, 6], cible: [-1, 0, 0], fov: 0.95 },
}

/** la même vue en marche, à la `k`-ième image : celle de qui court en cercle et regarde autour de lui, ou fait glisser la cité sous son doigt */
export function promener(c: Camera, k: number): Camera {
  const dist = Math.hypot(c.oeil[0] - c.cible[0], c.oeil[1] - c.cible[1], c.oeil[2] - c.cible[2])
  // sept centimètres par image à pied, vingt du ciel
  const [r, pas] = dist < 12 ? [1.6, 0.07] : [6, 0.2]
  const a = (k * pas) / r
  const [x, z] = [r * (Math.cos(a) - 1), r * Math.sin(a)]
  const tour = dist < 12 ? 0.5 * Math.sin(k * 0.025) : 0
  const [dx, dz] = [c.cible[0] - c.oeil[0], c.cible[2] - c.oeil[2]]
  return { ...c, oeil: [c.oeil[0] + x, c.oeil[1], c.oeil[2] + z], cible: [c.oeil[0] + x + dx * Math.cos(tour) - dz * Math.sin(tour), c.cible[1], c.oeil[2] + z + dx * Math.sin(tour) + dz * Math.cos(tour)] }
}

export class Regard {
  pays: Pays = TROADE
  mode: Mode = 'survol'
  but: Pose = { ...DEPART }
  private p: Pose = { ...DEPART, dist: 150, site: 0.75, lacet: -0.75 }
  private tv = 0
  /** temps depuis que la caméra est partie d'elle-même : elle démarre doucement ; la main, elle, commande net */
  private elan = 9
  private leve = 0
  private glisse = { x: 0, z: 0, l: 0 }
  /** le point de la plaine que tient le doigt */
  private tenue: Sol | null = null
  /** ce que montre le cadreur de la bataille, quand il tient la caméra */
  suivi: (Prise & { x: number; y: number; z: number }) | null = null
  /** part de la largeur que les panneaux couvrent, à gauche et à droite : le sujet se tient dans ce qui reste */
  marges: [number, number] = [0, 0]
  private marge = [0, 0]
  /** le joueur a repris la caméra */
  prise: (() => void) | null = null
  relief: Relief | null = null
  /** d'une façon de regarder à l'autre, la caméra glisse au lieu de sauter */
  private passage: { de: Camera; t: number; d: number; vol?: boolean } | null = null
  private derniere: Camera | null = null
  /** à pied, le point de vue que tient la vigie pendant un assaut : voir vigie.ts */
  plan: Plan | null = null
  /** part de la largeur que l'interface couvre à pied, à gauche et à droite : ce que l'on vise se tient au milieu du reste */
  zone: [number, number] = [0, 0]
  /** le joueur a tourné la tête : on regarde du même endroit, mais où il veut */
  libre = false
  private loupe = 0.95
  private vu: { o: V3; vo: V3; c: V3; vc: V3; f: number } | null = null
  /** l'habitant qu'on incarne : ses pieds, son corps, et la caméra derrière lui */
  px = 3
  pz = 8
  py = 0
  corps = Math.PI + 0.9
  plac = -0.9
  psite = -0.22
  /** recul de la caméra ; à zéro, on voit par ses yeux */
  recul = 3.6
  private reculVrai = 3.6
  allure = 0
  foulee = 0
  private vy = 0
  /** l'élan de la marche, en x et z : on ne part, ne tourne ni ne s'arrête d'un coup */
  private elanX = 0
  private elanZ = 0
  /** ce que la main a demandé de tourner et que la caméra n'a pas encore rendu */
  private reste: [number, number] = [0, 0]
  /** à quelle vitesse la vue tourne sous la main, et en combien de temps elle la rejoint */
  private tourne: [number, number] = [0, 0]
  private souple = 0.045
  /** la caméra qui vient d'elle-même derrière celui qui file de côté */
  private vire = 0
  private giro = 0
  /** le point que suit la caméra : il traîne un peu derrière le chef */
  private suite = { x: NaN, z: NaN, vx: 0, vz: 0, dx: 0, dz: 0 }
  private large = 0
  private cote = 0.4
  private voute = 0
  private lache = 0
  private oeilY = 0
  /** sur le chemin de ronde : la ville en contrebas, la plaine de l'autre côté */
  perche = false
  ronde: Ronde | null = null
  /** au sommet d'une tour de guet */
  guet: Guet | null = null
  /** sur les marches, entre la rue et la ronde */
  volee: Volee | null = null
  trajet: Trajet | null = null
  /** là où un clic lui a demandé d'aller */
  but2: [number, number] | null = null
  /** la suite du trajet : des points à rejoindre, ou un escalier à prendre */
  etapes: ([number, number] | (() => void))[] = []
  court = false
  /** le lieu demandé, marqué au sol */
  dest: But | null = null
  itineraire: Itineraire | null = null
  /** trop loin, ou pas de passage : on y va le temps d'un fondu */
  fondre: ((d: But, ferme: boolean) => void) | null = null
  private essais = 0
  private coince = 0
  private main = 9
  private vise = 0
  /** la porte est barrée pendant l'assaut */
  barree = false
  /** l'écran de création : à quelle distance on se regarde */
  cadre = 2.6
  private face = 0
  /** ce que le chef ne quitte pas des yeux pendant qu'il suit ses hommes ; tourner la tête l'en détache un instant */
  veille: V3 | null = null
  /** on se bat là-bas : le champ se resserre, et le chef s'écarte du milieu de l'image */
  serre = false
  private pres = 0
  /** une conversation est ouverte : on ne marche pas en parlant */
  occupe = false
  touches = new Set<string>()
  /** un doigt tient la caméra : elle le suit au plus près, sans traîner */
  tenu = false
  /** la manette : le stick gauche (x à droite, y vers soi), et la course */
  pousse: [number, number] = [0, 0]
  presse = false
  /** le stick à l'écran, sous le pouce : même repère, et s'il court */
  pouce: [number, number, boolean] = [0, 0, false]
  douve = false
  mur = true
  obstacles: Obstacles | null = null
  /** la clôture du chemin : elle n'arrête que le chef, l'ennemi l'a couchée avant de passer */
  haies: Haies | null = null
  /** cadrage à retrouver après l'assaut ; oublié dès que le joueur prend la main */
  private avant: Pose | null = null

  changer(m: Mode): void {
    const de = this.mode
    if (m === 'survol' && de === 'visite') this.but = { ...this.p }
    if (m === 'survol' && de === 'pied') {
      this.p = { x: this.px, y: this.py + 1, z: this.pz, lacet: -this.plac, site: 0.2, dist: 5 }
      this.but = { ...DEPART, lacet: -this.plac + tour(DEPART.lacet + this.plac) }
    }
    if (m === 'portrait') this.poserDevant()
    if (m !== de && m !== 'portrait' && de !== 'portrait' && this.derniere) this.passage = { de: this.derniere, t: 0, d: m === 'pied' ? 1.25 : 0.7 }
    if (m === 'pied') this.oeilY = this.py + 1.12
    this.elan = 0
    this.tv = 0
    this.mode = m
    this.suivi = null
    this.plan = this.vu = null
    this.libre = false
    this.arreter()
    this.touches.clear()
  }
  /** pour son portrait, le chef se tourne là où rien ne passe entre lui et l'œil */
  private poserDevant(): void {
    const libre = (a: number) => {
      const [s, c] = [Math.sin(a + 0.18), Math.cos(a + 0.18)]
      let q = 0.5
      while (q < 3.8 && ![0.3, 0.8, 1.2].some((h) => [-0.35, 0, 0.35].some((l) => this.masque(this.px + s * q + c * l, this.py + h, this.pz + c * q - s * l)))) q += 0.15
      return q
    }
    let [mieux, a0] = [0, this.corps]
    for (let i = 0; i < 16; i++) {
      const a = this.corps + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8)
      const q = libre(a)
      if (q > mieux + 0.2) [mieux, a0] = [q, a]
    }
    this.face = this.corps = a0
  }
  /** la caméra vole-t-elle encore entre le ciel et le chef ? */
  get enVol(): boolean {
    return !!this.passage
  }
  /** de ce que l'on voyait au point de vue qui vient d'être posé : on s'élève, on passe les toits, on redescend */
  voler(): void {
    if (this.derniere) this.passage = { de: this.derniere, t: 0, d: 0, vol: true }
  }
  /** la part du vol déjà faite ; 1 quand on ne vole pas */
  get vole(): number {
    return this.passage ? this.passage.t : 1
  }
  /** du point de vue tenu à la main du joueur : l'image ne bouge pas d'un pixel, elle lui obéit */
  detacher(): void {
    const c = this.derniere
    const p = this.plan
    if (!p || this.libre) return
    this.libre = true
    if (this.passage?.vol) {
      // en plein vol, il se pose d'abord ; la tête tourne déjà
      this.vers(p)
      this.loupe = p.fov
      this.vu = { o: [...p.oeil], vo: [0, 0, 0], c: [...p.cible], vc: [0, 0, 0], f: p.fov }
    } else if (c) {
      this.passage = null
      this.vers(c)
      this.loupe = c.fov
      this.vu = { o: [...c.oeil], vo: [0, 0, 0], c: [...c.cible], vc: [0, 0, 0], f: c.fov }
    }
    this.prise?.()
  }
  /** il fait un pas : la caméra revient dans son dos, sans changer de cap */
  rendre(muet = false): void {
    if (!this.plan) return void (muet || this.prise?.())
    if (this.derniere) {
      this.vers(this.derniere)
      this.psite = Math.max(this.psite, -0.42)
      // de tout près, un clin d'œil ; d'au-dessus des toits, on revole jusqu'à lui
      const loin = Math.hypot(this.derniere.oeil[0] - this.px, this.derniere.oeil[2] - this.pz) > 12
      this.passage = { de: this.derniere, t: 0, d: loin ? 0 : 0.75, vol: loin }
    }
    this.plan = this.vu = null
    this.libre = false
    if (!muet) this.prise?.()
  }
  /** depuis combien de temps la main n'a plus touché la vue */
  get repos(): number {
    return this.main
  }
  /** le chef est encore en chemin, à pied ou sur une échelle */
  get enMarche(): boolean {
    return !!(this.dest || this.but2 || this.trajet || this.etapes.length)
  }
  private vers(c: Camera): void {
    const [x, y, z] = [c.cible[0] - c.oeil[0], c.cible[1] - c.oeil[1], c.cible[2] - c.oeil[2]]
    this.plac = Math.atan2(x, -z)
    this.psite = borne(Math.atan2(y, Math.hypot(x, z)), -1.25, 0.7)
  }
  /** la main du joueur l'emporte sur tout ce qui bouge seul */
  private reprendre(): void {
    this.avant = null
    this.elan = 9
    if (this.suivi) {
      this.but = { ...this.p }
      this.suivi = null
    }
    this.prise?.()
  }
  /** la caméra se penche d'elle-même sur le front attaqué, puis rend le cadrage */
  suivreAssaut(front: [number, number] | null): void {
    if (this.mode !== 'survol') return
    if (front && !this.avant) {
      this.avant = { ...this.but }
      this.elan = 0
      const a = Math.atan2(front[0], front[1]) + 0.55
      const l = a + Math.round((this.but.lacet - a) / (2 * Math.PI)) * 2 * Math.PI
      this.but = { x: front[0] * 1.06, y: 1.5, z: front[1] * 1.06, lacet: l, site: 0.42, dist: 46 }
    } else if (!front && this.avant) {
      this.but = this.avant
      this.elan = 0
      this.avant = null
    }
  }
  /** du ciel, on va voir ce lieu de plus près */
  allerVoir(x: number, z: number, dist = 40): void {
    this.avant = null
    this.elan = 0
    this.but = { ...this.but, x, z, y: Math.max(0, this.pays.hauteur(x, z)) + 1.5, site: borne(this.but.site, 0.4, 0.8), dist }
  }
  /** le corps cache-t-il la vue ? alors on ne le dessine pas */
  get visible(): boolean {
    return !!this.plan || this.reculVrai > 0.95
  }
  /** rendre une vue d'avant */
  revoir(p: Pose): void {
    this.elan = 0
    this.but = { ...p }
  }
  recentrer(): void {
    this.elan = 0
    // par le plus court : après trois tours autour du village, on n'en refait pas trois à l'envers
    this.but = { ...DEPART, lacet: DEPART.lacet + Math.round((this.but.lacet - DEPART.lacet) / (2 * Math.PI)) * 2 * Math.PI }
  }
  poser(p: Partial<Pose>): void {
    this.but = { ...this.but, ...p }
    this.p = { ...this.but }
  }
  tourner(dx: number, dy: number): void {
    if (this.mode === 'portrait') {
      this.corps += dx * 0.01
      return
    }
    if (this.mode === 'pied') {
      this.detacher()
      this.reste[0] += dx * 0.0035
      this.reste[1] -= dy * 0.003
      this.souple = this.tenu ? 0.07 : 0.045
      this.main = 0
      return
    }
    this.reprendre()
    this.but.lacet -= dx * 0.0052
    this.but.site = borne(this.but.site + dy * 0.0042, 0.06, 1.45)
  }
  /** le doigt se lève : la tête finit son mouvement au lieu de s'arrêter net. Il se repose : elle s'arrête sous lui. */
  filer(temps = 0.22): void {
    this.souple = temps
    this.reste = [this.tourne[0] * temps, this.tourne[1] * temps]
  }
  glisser(dx: number, dy: number): void {
    this.reprendre()
    const k = this.but.dist * 0.00095
    const c = Math.cos(this.but.lacet)
    const s = Math.sin(this.but.lacet)
    this.but.x -= (dx * c + dy * s) * k
    this.but.z -= (-dx * s + dy * c) * k
    this.border()
  }
  /** ce que vaut un geste de (dx, dy) sur la plaine, pour un écran de 900 de haut */
  private sousLeDoigt(dx: number, dy: number): [number, number] {
    const k = (this.but.dist * 2 * Math.tan(FOV / 2)) / 900
    // vu de biais, le sol défile plus vite en profondeur ; au ras de l'horizon il filerait à l'infini
    const v = dy / Math.max(0.45, Math.sin(this.but.site))
    const c = Math.cos(this.but.lacet)
    const s = Math.sin(this.but.lacet)
    return [-(dx * c + v * s) * k, -(-dx * s + v * c) * k]
  }
  /**
   * Le point de la plaine sous (nx, ny), de -1 à 1, pour la pose qu'on VISE et non pour celle
   * qu'on voit : la caméra traîne un peu, et s'y fier ferait courir la plaine après le doigt.
   * `h` : l'altitude du plan qu'on tient ; sans elle, celle du terrain à cet endroit. Tant que
   * le geste dure elle ne change plus : sur une montagne, la prise sauterait d'un pli à l'autre.
   */
  solSous(nx: number, ny: number, ratio: number, h?: number): Sol {
    const { x, y, z, lacet, site, dist } = this.but
    const [m0, m1] = this.marges
    const d = dist * (ratio < 1.35 ? Math.min(2, 1.35 / ratio) : 1) * (1 + (m0 + m1) * 0.6)
    const [s, c] = [Math.sin(lacet), Math.cos(lacet)]
    const [si, ci] = [Math.sin(site), Math.cos(site)]
    const t = Math.tan(FOV / 2)
    const lat = nx * t * ratio
    const haut = ny * t
    const e = (m1 - m0) * d * t * ratio
    // près de l'horizon la plaine filerait à l'infini : on la tient au plus loin à huit degrés
    const chute = Math.max(0.14, si - ci * haut)
    const av = ci + si * haut
    const viser = (h: number): Sol => {
      const u = Math.max(1, y + si * d - h) / chute
      return [x + c * e + s * ci * d + (c * lat - s * av) * u, z - s * e + c * ci * d + (-s * lat - c * av) * u, h]
    }
    if (h !== undefined) return viser(h)
    const [qx, qz] = viser(0)
    return viser(borne(this.pays.hauteur(qx, qz), this.pays.eau, 4))
  }
  /** un doigt se pose : c'est ce point de la plaine qu'il tient, et tout ce qui courait encore s'arrête */
  saisir(nx: number, ny: number, ratio: number): void {
    this.glisse.x = this.glisse.z = 0
    this.tenue = this.mode === 'survol' ? this.solSous(nx, ny, ratio) : null
  }
  /** le doigt bouge : la plaine reste dessous */
  trainer(nx: number, ny: number, ratio: number): void {
    const suivait = this.suivi
    this.reprendre()
    if (suivait || !this.tenue) this.tenue = this.solSous(nx, ny, ratio)
    // au bout du pays on reprend prise, sinon le doigt reviendrait dans le vide
    if (this.amener(this.tenue, nx, ny, ratio)) this.tenue = this.solSous(nx, ny, ratio)
  }
  /** ce point de la plaine vient se placer là ; vrai s'il n'a pas pu, faute de pays */
  amener(p: Sol, nx: number, ny: number, ratio: number): boolean {
    let bute = false
    for (let i = 0; i < 3; i++) {
      const q = this.solSous(nx, ny, ratio, p[2])
      this.but.x += p[0] - q[0]
      this.but.z += p[1] - q[1]
      bute = this.border()
    }
    return bute
  }
  /** le doigt a lâché la plaine en mouvement : elle court encore un peu */
  lancer(vx: number, vy: number): void {
    const n = Math.hypot(vx, vy)
    if (n < 220) return
    const [x, z] = this.sousLeDoigt(vx * Math.min(1, 2200 / n), vy * Math.min(1, 2200 / n))
    this.glisse.x = x
    this.glisse.z = z
  }
  /** deux doigts qui tournent, comme sur une carte posée à plat */
  pivoter(a: number): void {
    if (this.mode !== 'survol') return
    this.reprendre()
    this.but.lacet += a
  }
  /** on ne perd pas la ville : plus on recule, plus elle reste au milieu */
  private border(): boolean {
    const b = this.but
    const max = mix(84, 40, lisse(60, 190, b.dist))
    const r = Math.hypot(b.x, b.z)
    if (r > max) {
      b.x *= max / r
      b.z *= max / r
    }
    // de près on vise le sol, de loin le cœur de la cité
    b.y = Math.max(0, this.pays.hauteur(b.x, b.z)) + mix(1.2, 8, lisse(24, 95, b.dist))
    return r > max
  }
  /** `vers` : le point du sol sous le pointeur, qui ne bouge pas pendant qu'on approche */
  zoomer(f: number, vers: [number, number] | null = null): void {
    if (this.mode === 'portrait') {
      this.cadre = borne(this.cadre * f, 0.9, 3.4)
      return
    }
    if (this.mode === 'pied' && this.plan) {
      // du haut du mur on ne recule pas dans le vide : on resserre ou l'on rouvre le champ
      this.detacher()
      this.loupe = borne(this.loupe * f, 0.32, 1.1)
      return
    }
    if (this.mode === 'pied') {
      this.recul = this.recul * f < 1.1 ? (f < 1 ? 0 : 1.3) : Math.min(9, this.recul * f)
      return
    }
    this.reprendre()
    const d = this.but.dist
    this.but.dist = borne(d * f, 9, 190)
    if (!vers) return
    const k = 1 - this.but.dist / d
    this.but.x += (vers[0] - this.but.x) * k
    this.but.z += (vers[1] - this.but.z) * k
    this.border()
  }

  /** monter et descendre se voient : le chef suit les marches ou les barreaux */
  gravir(c: Cible): void {
    const p = this.ronde
    if (!p || this.trajet || (c.genre !== 'escalier' && c.genre !== 'descente')) return
    const a = c.genre === 'escalier' ? c.a : (this.guet?.a ?? Math.atan2(this.pz, this.px))
    const loin = (b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
    if (c.tour) {
      const g = p.guets?.find((g) => loin(g.a) < 0.01)
      if (!g) return
      const en = (u: number, v: number, y: number): V3 => {
        const [x, z] = auMur(g.a, u, v)
        return [x, y, z]
      }
      const v = g.v1 - 0.42
      const pas = [en(g.eu, (g.v0 + g.v1) / 2, p.h), en(g.eu, v, p.h), en(g.eu, v, g.y), en(Math.min(g.eu - 0.6, 0.1), g.vc - 0.2, g.y), en(Math.min(g.eu - 0.6, 0.1), g.vc + 0.15, g.y)]
      const haut = c.genre === 'escalier'
      this.trajet = {
        pas: haut ? pas : pas.reverse().slice(2),
        face: Math.PI / 2 - g.a,
        vers: haut ? Math.PI / 2 + g.a : undefined,
        fin: () => {
          this.guet = haut ? g : null
          this.perche = true
        },
      }
      return
    }
    const v = p.volees && [...p.volees].sort((v, w) => loin(v.a) - loin(w.a))[0]
    if (!v || loin(v.a) * R_MUR > 5) return
    const en = (b: number, q: number, y: number): V3 => [Math.cos(b) * q, y, Math.sin(b) * q]
    const m = (v.r0 + v.r1) / 2
    const q = (p.r0 + p.r1) / 2
    const pas = v.echelle
      ? [en(v.a, R_MUR - 2.75, 0), en(v.a, R_MUR - 2.2, p.h), en(v.a, q, p.h)]
      : [en(v.a0 - 0.025, R_MUR - 2.9, 0), en(v.a0 - 0.012, m, 0), en(v.a1, m, p.h), en((v.a1 + v.a2) / 2, m, p.h), en((v.a1 + v.a2) / 2, q, p.h)]
    const haut = c.genre === 'escalier'
    this.volee = null
    this.trajet = {
      pas: haut ? pas : pas.reverse(),
      face: v.echelle ? Math.PI / 2 - v.a : undefined,
      vers: haut ? Math.PI / 2 + v.a : undefined,
      fin: () => {
        this.perche = haut
      },
    }
  }

  // ── le chemin à pied ───────────────────────────────────────────────────────
  arreter(): void {
    this.but2 = this.dest = null
    this.etapes = []
    this.vise = this.coince = this.essais = 0
    this.itineraire?.oublier()
  }
  /** ce que `permis` autorise, dit case par case à qui cherche un chemin */
  private readonly pied: Pied = (x, z, depuis, marge = 0) => {
    const r = Math.hypot(x, z)
    if (this.mur && r > R_MUR - 2.6 && r < (this.douve ? DOUVE[1] + 1.4 : R_MUR + 2.7)) {
      if (this.ronde?.creux?.(x, z)) return { y: 0, large: true }
      const l = 0.85 + 0.5 * lisse(R_MUR + 1.7, R_MUR + 3, r)
      return x > 0 && Math.abs(z) < l ? { y: Math.max(this.pays.fond, this.pays.hauteur(x, z, this.douve)), large: true } : null
    }
    for (const [bx, bz, br] of this.ronde?.bornes ?? []) if (Math.hypot(x - bx, z - bz) < br + 0.35) return null
    if (this.haies?.dedans(x, z)) return null
    const o = this.obstacles
    const sec = Math.max(this.pays.hauteur(x, z, this.douve), o?.sol(x, z, depuis) ?? -9)
    const y = Math.max(this.pays.fond, sec)
    if (sec < this.pays.eau + 0.24 || (o && !(o.libre(x, z, y) && o.libre(x, z, Math.min(y, depuis) - marge)))) return null
    // un muret que l'on n'enjambe que d'un côté compte comme une gêne
    const b = y - 0.24
    return { y, large: !o || (o.libre(x + 0.2, z + 0.2, b) && o.libre(x - 0.2, z + 0.2, b) && o.libre(x + 0.2, z - 0.2, b) && o.libre(x - 0.2, z - 0.2, b)) }
  }
  /** s'y tient-on à l'aise ? */
  tient(x: number, z: number): boolean {
    return !!this.pied(x, z, 0)?.large
  }
  /** rien n'arrête le regard, à hauteur d'épaule ou à celle-ci, d'un point à l'autre */
  degage(x0: number, z0: number, x1: number, z1: number, y = 1.7): boolean {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4)
    for (let i = 1; i <= n; i++) {
      const [x, z] = [mix(x0, x1, i / n), mix(z0, z1, i / n)]
      if (this.masque(x, Math.max(this.pays.fond, this.pays.hauteur(x, z, this.douve)) + y, z)) return false
    }
    return true
  }
  /** un mur, une maison ont changé : la carte des passages est à refaire */
  arpenter(): void {
    this.itineraire = new Itineraire(this.pied)
    if (this.dest) this.aller(this.dest, this.court)
  }
  /** le long du chemin de ronde, du côté où nulle brèche ne barre */
  private ronder(a: number, b: number): Trace | null {
    const p = this.ronde!
    const court = tour(b - a)
    for (const e of [court, court - Math.sign(court || 1) * 2 * Math.PI]) {
      const n = Math.max(1, Math.ceil(Math.abs(e) / 0.09))
      const l: Trace = []
      let libre = true
      for (let i = 1; i <= n && libre; i++) {
        const q = a + (e * i) / n
        libre = !p.coupes.some(([c, d, plein]) => plein && Math.abs(tour(q - c)) < d + 0.02)
        const [r0, r1] = this.couloir(q)
        l.push([Math.cos(q) * mix(r0, r1, 0.45), Math.sin(q) * mix(r0, r1, 0.45)])
      }
      if (libre) return l
    }
    return null
  }
  /** se rend à pied quelque part : rues, porte, pont, escaliers et chemin de ronde */
  aller(ou: But, court = false, voyage = false): void {
    const d = this.horsTour(ou)
    const essais = this.dest === d ? this.essais : 0
    this.arreter()
    this.essais = essais
    this.dest = d
    this.court = court
    const sans = (ferme: boolean) => {
      this.arreter()
      if (this.fondre) this.fondre(d, ferme)
    }
    // déjà en train de monter ou de descendre : on finit d'abord
    if (this.trajet) return void this.etapes.push(() => this.aller(d, court, voyage))
    // sa tour n'est plus là : rien à descendre, et l'on tournerait en rond à le vouloir
    if (this.guet && !this.ronde?.guets?.some((g) => Math.abs(tour(g.a - this.guet!.a)) < 0.01)) this.guet = null
    if (this.guet) return void this.etapes.push(() => this.gravir({ genre: 'descente', tour: true }), () => this.aller(d, court, voyage))
    if (this.volee) {
      const v = this.volee
      const r = (v.r0 + v.r1) / 2
      return void this.etapes.push([Math.cos(v.a0 + 0.02) * r, Math.sin(v.a0 + 0.02) * r], [Math.cos(v.a0 - 0.06) * (R_MUR - 3.2), Math.sin(v.a0 - 0.06) * (R_MUR - 3.2)], () => this.aller(d, court, voyage))
    }
    // là-haut, le bout du chemin est au milieu de la ronde
    const arriver = (l: Trace, vers: typeof this.etapes) => {
      vers.push(...l)
      const [x, z] = l[l.length - 1]
      this.dest = { ...d, x, z }
    }
    const p = this.ronde
    const ici = Math.atan2(this.pz, this.px)
    const la = Math.atan2(d.z, d.x)
    if (d.ronde && !p) return sans(false)
    if (this.perche && p && d.ronde) {
      const l = this.ronder(ici, la)
      if (l) return void (voyage && l.length > 14 ? sans(false) : arriver(l, this.etapes))
    }
    const I = this.itineraire
    if (!I) return void (this.but2 = [d.x, d.z])
    const pieds = (v: Volee): [number, number] => {
      const a = v.echelle ? v.a : v.a0 - 0.05
      return [Math.cos(a) * (R_MUR - 3.1), Math.sin(a) * (R_MUR - 3.1)]
    }
    // l'escalier qui fait le moins de détour
    const marches = (depuis: [number, number], a: number) =>
      (p?.volees ?? [])
        .map((v) => ({ v, l: this.ronder(v.a, a), n: Math.hypot(pieds(v)[0] - depuis[0], pieds(v)[1] - depuis[1]) }))
        .filter((q) => q.l)
        .sort((x, y) => x.n + x.l!.length * 3 - y.n - y.l!.length * 3)[0]
    const suite: typeof this.etapes = []
    let de: [number, number] = [this.px, this.pz]
    let n = 0
    if (this.perche) {
      const m = marches([d.x, d.z], ici)
      if (!m) return sans(false)
      const l = this.ronder(ici, m.v.a)!
      suite.push(...l, () => this.gravir({ genre: 'descente' }))
      n += l.length * 3
      de = pieds(m.v)
    }
    const m = d.ronde ? marches(de, la) : undefined
    if (d.ronde && !m) return sans(false)
    const vers: [number, number] = m ? pieds(m.v) : [d.x, d.z]
    I.chercher(...de, ...vers, this.barree, (t) => {
      if (!t) return sans(this.barree)
      let [x, z] = de
      for (const q of t) {
        n += Math.hypot(q[0] - x, q[1] - z)
        ;[x, z] = q
      }
      suite.push(...t)
      if (Math.hypot(vers[0], vers[1]) > 86 || Math.max(Math.abs(vers[0]), Math.abs(vers[1])) > 62) suite.push(vers)
      if (m) {
        suite.push(() => this.gravir({ genre: 'escalier', a: m.v.a }))
        arriver(m.l!, suite)
        n += m.l!.length * 3
      }
      if (voyage && n > 46) return sans(false)
      // le repère se pose là où l'on arrivera vraiment
      if (!d.ronde) this.dest = { ...d, x, z }
      this.etapes = suite
    })
  }
  /** sur la ronde on s'arrête à l'air libre : dans une tour, on ne verrait que ses murs */
  private horsTour(d: But): But {
    if (!d.ronde || !this.ronde) return d
    const a = Math.atan2(d.z, d.x)
    const dans = (q: number) => !!this.ronde?.guets?.some((g) => Math.abs(tour(q - g.a)) < (g.w / 2 + 1.6) / R_MUR)
    for (let i = 0; i < 24; i++) {
      const q = a + ((i + 1) >> 1) * (i % 2 ? 0.05 : -0.05)
      if (!dans(q)) return i ? { ...d, x: Math.cos(q) * R_MUR, z: Math.sin(q) * R_MUR } : d
    }
    return d
  }
  /**
   * D'où l'on voit ce vers quoi l'on se tourne : la ville s'est serrée, et une maison peut se
   * dresser devant la brèche. On prend, tout près du poste prévu, la première place dégagée.
   */
  enVue<D extends But>(d: D): D {
    const o = this.obstacles
    if (!o || !d.vers || d.ronde) return d
    const [vx, vz] = d.vers
    const a = Math.atan2(d.z - vz, d.x - vx)
    const loin = Math.hypot(d.x - vx, d.z - vz)
    let choix = d
    let prix = Infinity
    for (let r = loin; r > 5.4; r -= 0.75)
      for (let i = -6; i <= 6; i++) {
        const p = loin - r + Math.abs(i) * 0.9
        const [c, s] = [Math.cos(a + i * 0.15), Math.sin(a + i * 0.15)]
        const [x, z] = [vx + c * r, vz + s * r]
        if (p >= prix || !this.pied(x, z, 0)?.large) continue
        // de la caméra, dans son dos, jusqu'au bord des gravats
        let libre = true
        for (let q = 3.6; q < r + 2.6 && libre; q += 0.3) libre = [-0.4, 0, 0.4].every((w) => !o.bute(vx + c * q - s * w, vz + s * q + c * w, 1.2, 2))
        if (libre) [choix, prix] = [{ ...d, x, z }, p]
      }
    return choix
  }
  /** s'y trouver d'un coup : ce qui se passe derrière le fondu */
  deposer(ou: But): void {
    const d = this.horsTour(ou)
    const [x, z] = d.ronde ? [d.x, d.z] : (this.itineraire?.sortie(d.x, d.z) ?? [d.x, d.z])
    this.placer(x, z, this.corps, !!d.ronde && !!this.ronde)
    this.elanX = this.elanZ = this.vy = 0
    if (d.vers) {
      this.plac = Math.atan2(d.vers[0] - this.px, this.pz - d.vers[1])
      this.corps = Math.PI - this.plac
    }
  }
  /** ce que touche le pointeur : le sol, le chemin de ronde, ou le pied d'un édifice */
  toucher(o: V3, d: V3, portee = 90): But | null {
    const p = this.ronde
    for (let u = 0.6; u < portee; u += 0.2) {
      const [x, y, z] = [o[0] + d[0] * u, o[1] + d[1] * u, o[2] + d[2] * u]
      const r = Math.hypot(x, z)
      if (p && r > p.r0 - 0.4 && r < p.r1 + 0.7 && y < p.h + 0.15 && y > p.h - 0.7) return { x, z, ronde: true }
      if (y <= this.pays.hauteur(x, z, this.douve) + 0.02 || this.obstacles?.bute(x, z, y - 0.1, y + 0.1)) return y < this.pays.eau && r > 45 ? null : { x, z }
      if (p && Math.abs(r - R_MUR) < (p.e ?? 1) && y < p.h - 0.7 && !(x > 0 && Math.abs(z) < 1.2)) return { x, z }
    }
    return null
  }

  /** au sommet d'une tour, d'un coup : ce point-là, ou le plus proche où l'on se tienne */
  jucher(g: Guet, x: number, z: number): void {
    this.placer(x, z, this.corps, true)
    ;[this.px, this.pz] = this.surTour(x, z, g)
    this.guet = g
    this.py = g.y
  }
  /** la pierre, les toits ou les branches arrêtent-ils le regard en ce point ? */
  arrete(x: number, y: number, z: number): boolean {
    return this.masque(x, y, z) || (this.relief?.ramure(x, y, z, 0.2) ?? -9) > -9
  }
  /** déplace l'habitant d'un coup : on prend sa place, ou l'on monte au rempart */
  placer(x: number, z: number, corps = this.corps, perche = false): void {
    this.px = x
    this.pz = z
    this.corps = corps
    this.perche = perche
    this.guet = null
    this.volee = null
    this.trajet = null
    this.arreter()
    this.elanX = this.elanZ = 0
    if (perche && this.ronde?.saillies) {
      // jamais dans l'épaisseur d'une tour ni contre un râtelier
      const a = Math.atan2(z, x)
      const q = borne(Math.hypot(x, z), ...this.couloir(a))
      this.px = Math.cos(a) * q
      this.pz = Math.sin(a) * q
    }
    this.py = perche && this.ronde ? this.ronde.h : Math.max(this.pays.fond, this.pays.hauteur(x, z, this.douve))
  }
  sauter(): void {
    if (!this.occupe && !this.trajet && this.vy === 0 && this.py <= this.sol() + 0.01) this.vy = 3.4
  }
  private sol(): number {
    if (this.guet) return this.guet.y
    if (this.perche && this.ronde) return this.ronde.h
    if (this.volee && this.ronde) return hauteurVolee(this.volee, Math.atan2(this.pz, this.px), this.ronde.h)
    return Math.max(this.pays.fond, this.pays.hauteur(this.px, this.pz, this.douve), this.obstacles?.sol(this.px, this.pz, this.py) ?? -9)
  }

  /** avance sur le trajet imposé ; une échelle se monte moins vite qu'on ne marche */
  private suivre(dt: number, j: Trajet): void {
    let reste = dt
    while (reste > 1e-5 && j.pas.length) {
      const [x, y, z] = j.pas[0]
      const dx = x - this.px
      const dy = y - this.py
      const dz = z - this.pz
      const plat = Math.hypot(dx, dz)
      const d = Math.hypot(plat, dy)
      const droit = Math.abs(dy) > plat * 2
      const v = droit ? 1.9 : 2.8
      const k = d < 1e-4 ? 1 : Math.min(1, (v * reste) / d)
      this.px += dx * k
      this.py += dy * k
      this.pz += dz * k
      reste -= (d * k) / v
      if (k === 1) j.pas.shift()
      const a = droit && j.face !== undefined ? j.face : plat > 0.02 ? Math.atan2(dx, dz) : this.corps
      this.corps += tour(a - this.corps) * (1 - Math.exp(-dt * 10))
    }
    if (j.vers !== undefined) this.plac += tour(j.vers - this.plac) * (1 - Math.exp(-dt * 2.2))
    this.allure += (0.85 - this.allure) * (1 - Math.exp(-dt * 12))
    this.foulee += dt * 9
    this.vy = 0
    if (!j.pas.length) {
      this.trajet = null
      j.fin()
    }
  }

  private marcher(dt: number): void {
    if (this.trajet) return this.suivre(dt, this.trajet)
    const t = this.touches
    const ici = (...k: string[]) => (k.some((c) => t.has(c)) ? 1 : 0)
    const av = this.occupe ? 0 : ici('KeyW', 'ArrowUp') - ici('KeyS', 'ArrowDown') || -this.pousse[1] || -this.pouce[1]
    const lat = this.occupe ? 0 : ici('KeyD') - ici('KeyA') || this.pousse[0] || this.pouce[0]
    if (av || lat) this.rendre()
    if (ici('ArrowRight', 'ArrowLeft')) this.detacher()
    this.giro += ((ici('ArrowRight') - ici('ArrowLeft')) * 2 - this.giro) * (1 - Math.exp(-dt * 10))
    this.plac += this.giro * dt
    // qui file de côté voit la caméra venir derrière lui, tant que sa main ne la tient pas : d'autant plus
    // qu'il va de travers, et plus du tout s'il vient droit vers elle. Le pouce, qui n'est pas une
    // touche, dérive toujours un peu vers le bas : rien ne doit basculer d'un coup en passant l'horizontale.
    const biais = Math.atan2(lat, av)
    const aide = this.pouce[0] || this.pouce[1] ? 0.95 : 0.5
    const vire = Math.sin(biais) * lisse(3.1, 2, Math.abs(biais)) * aide * Math.min(1.4, Math.hypot(this.elanX, this.elanZ) / TROT) * lisse(0.15, 1, this.main)
    this.vire += (vire - this.vire) * (1 - Math.exp(-dt * 6))
    this.plac += this.vire * dt
    const fx = Math.sin(this.plac)
    const fz = -Math.cos(this.plac)
    let dx = fx * av - fz * lat
    let dz = fz * av + fx * lat
    // les touches vont au trot ou au sprint ; un stick à demi poussé, à demi-pas
    let cible = (this.presse || this.pouce[2] || ici('ShiftLeft', 'ShiftRight') ? SPRINT : TROT) * Math.min(1, Math.hypot(av, lat) || 1)
    // un doigt posé tient la vue, même s'il ne bouge plus
    this.main = this.tenu ? Math.min(this.main, 0.1) : this.main + dt
    if (av || lat) this.arreter()
    else if (!this.occupe) {
      while (!this.but2 && !this.trajet && this.etapes.length) {
        const e = this.etapes.shift()!
        if (typeof e === 'function') e()
        else this.but2 = e
      }
      if (this.trajet) return
      if (this.but2) {
        dx = this.but2[0] - this.px
        dz = this.but2[1] - this.pz
        const d = Math.hypot(dx, dz)
        const bout = !this.etapes.length
        if (this.court) cible = SPRINT
        // on ralentit en arrivant, pas à chaque coin de rue
        if (bout) cible = Math.min(cible, 0.9 + d * 2.6)
        if (d < 0.25) {
          this.but2 = null
          dx = dz = 0
          if (bout) {
            const v = this.dest?.vers
            if (v) {
              dx = v[0] - this.px
              dz = v[1] - this.pz
              this.vise = Math.atan2(dx, -dz) || 1e-6
              dx = dz = 0
            }
            this.dest = null
          } else {
            const e = this.etapes[0]
            if (typeof e !== 'function') {
              dx = e[0] - this.px
              dz = e[1] - this.pz
            }
          }
        }
        // la caméra se range derrière le marcheur, sauf si l'on regarde ailleurs
        if (this.but2 && this.main > 1.2 && !this.veille) this.plac += tour(Math.atan2(dx, -dz) - this.plac) * (1 - Math.exp(-dt * 1.5))
      } else if (this.vise && this.plan) this.vise = 0
      else if (this.vise && this.main > 0.4) {
        const e = tour(this.vise - this.plac)
        this.plac += e * (1 - Math.exp(-dt * 3))
        this.corps += tour(Math.PI - this.vise - this.corps) * (1 - Math.exp(-dt * 6))
        if (Math.abs(e) < 0.03) this.vise = 0
      }
    }
    if (this.veille && this.main > 2.2) {
      const [x, y, z] = this.veille
      const d = Math.hypot(x - this.px, z - this.pz)
      const k = 1 - Math.exp(-dt * 2.4)
      if (d > 1) this.plac += tour(Math.atan2(x - this.px, this.pz - z) - this.plac) * k
      this.psite = mix(this.psite, borne(Math.atan2(y - this.py, Math.max(4, d)) - 0.24, -0.6, 0.3), k)
      // arrêté, il se tient face à ce qu'il regarde
      if (!dx && !dz) this.corps += tour(Math.PI - this.plac - this.corps) * (1 - Math.exp(-dt * 6))
    }
    // de garde là-haut, il fait face à ce qui vient
    const f = this.plan?.face
    if (f && !dx && !dz) this.corps += tour(Math.atan2(f[0] - this.px, f[1] - this.pz) - this.corps) * (1 - Math.exp(-dt * 4))
    const n = Math.hypot(dx, dz)
    let v = 0
    // l'élan rejoint la vitesse voulue : on part et on s'arrête net, mais on arrondit les virages
    const [wx, wz] = n > 0 ? this.longer((dx / n) * cible, (dz / n) * cible) : [0, 0]
    const ex = wx - this.elanX
    const ez = wz - this.elanZ
    const vif = !n ? 13 : this.but2 ? 18 : Math.hypot(this.elanX, this.elanZ) < cible ? 9 : 13
    const k = 1 - Math.exp(-dt * vif)
    this.elanX += ex * k
    this.elanZ += ez * k
    const vit = Math.hypot(this.elanX, this.elanZ)
    if (n > 0 || vit > 0.12) {
      const [x0, z0] = [this.px, this.pz]
      // par petits bouts : lancé, il ne doit pas enjamber une cloison entre deux images
      const bouts = Math.max(1, Math.ceil((vit * dt) / 0.15))
      for (let i = 0; i < bouts; i++) {
        const [lx, lz] = this.longer(this.elanX, this.elanZ)
        ;[this.px, this.pz] = this.permis(this.px + (lx * dt) / bouts, this.pz + (lz * dt) / bouts)
      }
      v = Math.hypot(this.px - x0, this.pz - z0) / dt
      if (v < vit * 0.97) {
        // contre un mur on ne garde que l'élan qui le longe
        this.elanX = (this.px - x0) / dt
        this.elanZ = (this.pz - z0) / dt
      }
      // vif, mais jamais d'un bloc : un demi-tour prend un cinquième de seconde
      // le long d'un mur, il regarde où il va et non la pierre qu'on lui demande de traverser
      const file = Math.hypot(wx, wz) > cible * 0.25
      if (n > 0) this.corps += borne(tour((file ? Math.atan2(wx, wz) : Math.atan2(dx, dz)) - this.corps) * (1 - Math.exp(-dt * 12)), -14 * dt, 14 * dt)
      this.coince = this.but2 && v < cible * 0.3 ? this.coince + dt : 0
      if (this.coince > 0.4) {
        // on cherche un autre passage, une fois ou deux, puis on renonce
        const d = this.dest
        this.coince = 0
        if (d && this.essais++ < 2) this.aller(d, this.court)
        else {
          this.arreter()
          if (d) this.fondre?.(d, false)
        }
      }
    } else this.elanX = this.elanZ = 0
    // le pas couvre exactement le sol parcouru : le pied posé ne glisse pas
    this.allure += ((v > 0.3 ? foulee(v / TAILLE) : 0) - this.allure) * (1 - Math.exp(-dt * 12))
    if (this.allure > 0.02) this.foulee += Math.min((v * dt) / (PAR_RADIAN * this.allure * TAILLE), cadence(this.allure) * dt * 1.6)
    const sol = this.sol()
    if (this.vy !== 0 || this.py > sol + 0.4) {
      this.vy -= dt * 11
      this.py += this.vy * dt
      if (this.py <= sol) {
        this.py = sol
        this.vy = 0
      }
    } else this.py = mix(this.py, sol, 1 - Math.exp(-dt * 14))
  }

  private sousVoute(x: number, z: number): boolean {
    const a = (Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)
    return !!this.ronde?.galeries?.some(([a0, a1]) => a > a0 + 0.012 && a < a1 - 0.012)
  }
  /** le chef est dans l'épaisseur du mur, entre ses piliers et son parement */
  private enGalerie(): boolean {
    const p = this.ronde
    return !!p?.creux && !this.perche && Math.hypot(this.px, this.pz) > R_MUR - (p.e ?? 1.25) + 0.15 && p.creux(this.px, this.pz)
  }
  /** la pierre arrête-t-elle le regard en ce point ? */
  private masque(x: number, y: number, z: number): boolean {
    if (this.obstacles?.bute(x, z, y - 0.2, y + 0.2)) return true
    const p = this.ronde
    if (!this.mur || !p || y < -0.5) return false
    const v = Math.hypot(x, z) - R_MUR
    if (v < -4 || v > 5) return false
    // le vide des galeries, sous leur voûte
    // de la galerie, l'œil ne sort pas par une baie : il perdrait le chef
    // les piliers, eux, ne l'arrêtent pas : il glisse derrière le chef dans l'axe du couloir
    if (y < 1.9 && this.enGalerie()) return v < 0.34 - (p.e ?? 1.25) || v > 0.42 || !this.sousVoute(x, z)
    if (y < 1.9 && p.creux?.(x, z)) return false
    const a = Math.atan2(z, x)
    const porte = x > 0 && Math.abs(z) < 1.9
    const e = p.e ?? 1.25
    const m = 0.2 // l'épaisseur du plan proche
    // les tours : pleines, sauf le passage de la ronde et l'étage de guet
    for (const g of p.guets ?? []) {
      const d = tour(a - g.a)
      if (Math.abs(d) > 0.13) continue
      const r = v + R_MUR
      const u = Math.abs(Math.sin(d) * r)
      const w = Math.cos(d) * r - R_MUR
      const q = g.w / 2 + m
      if (u > q + 0.5 || Math.abs(w - g.vc) > q + 0.5) continue
      if (g.toit !== null && y > g.toit - m) {
        if (y < g.toit + 1.5 - Math.max(u, Math.abs(w - g.vc)) * 0.6) return true
        continue
      }
      if (u > q || Math.abs(w - g.vc) > q || y > g.y + 0.1) continue
      if (y > g.y - 0.22 - m) return true
      if (p.h < 2.5) continue // au niveau 1, quatre poteaux n'arrêtent rien
      if (y > p.h && w > g.v0 - 0.1 && w < g.v1 - m) {
        // sous les arches latérales, la tête de mur descend plus bas que le plafond
        if (u > g.w / 2 - 0.34 - m && (y > p.h + 1.6 || w < g.v0 + 0.2)) return true
        continue
      }
      if (y > p.h && y < p.h + 1.9 && u < g.w / 2 - 0.8 && w < g.v1) continue
      return true
    }
    if (p.coupes.some(([c, l]) => Math.abs(tour(a - c)) < l)) return y < 0.6 && Math.abs(v) < 2
    if (porte) {
      const h2 = p.h + (p.h < 3 ? 2.1 : 2.5)
      if (y > h2 - m && y < h2 + 1.6 && v > -1.7 && v < 1.8) return true
      if (y > p.h && y < h2 && v > 0.55 && v < 1.5 && p.h > 2.5) return true
      if (y < p.h - 0.6 && Math.abs(z) < 1.15) return this.barree && v > 0.3 && v < 1.1
      return y < p.h + 0.1 && v > -e - 0.3 && v < 1.5
    }
    // sous un hourd ou une galerie, le toit arrête aussi
    for (const c of p.couverts ?? []) if (Math.abs(tour(a - c.a)) < c.d + 0.01 && v > c.v0 - m && v < e + 0.6 && (y > c.y - m ? y < c.y + 1 : p.h < 3 && v > e && y > p.h - 0.4)) return true
    if (Math.abs(v) < e + m && y < p.h + (v > e - 0.4 ? 0.75 : 0.1)) return true
    return (p.volees ?? []).some((q) => !q.echelle && v + R_MUR > q.r0 - m && v < 0 && Math.abs(tour(a - (q.a0 + q.a2) / 2)) < (q.a2 - q.a0) / 2 && y < hauteurVolee(q, a, p.h) + 0.15)
  }

  /** la ronde se resserre au passage des tours, des échelles et des râteliers */
  private couloir(a: number): [number, number] {
    const p = this.ronde!
    let { r0, r1 } = p
    // devant la porte, la ronde s'élargit sur la terrasse du saillant
    if (p.saillant && Math.abs(tour(a - p.saillant.a)) < p.saillant.d - 0.55 / R_MUR) r1 = R_MUR + p.saillant.v1 - 0.5
    for (const s of p.saillies ?? []) {
      const d = Math.abs(tour(a - s.a)) * R_MUR
      if (d > s.d + 0.5) continue
      const k = lisse(s.d + 0.5, s.d, d)
      if (s.v0 !== undefined) r0 = Math.max(r0, mix(p.r0, R_MUR + s.v0, k))
      if (s.v1 !== undefined) r1 = Math.min(r1, mix(p.r1, R_MUR + s.v1, k))
    }
    return [r0, Math.max(r0, r1)]
  }

  /** sur la plate-forme : ni par-dessus le parapet, ni dans la trappe */
  private surTour(x: number, z: number, g: Guet): [number, number] {
    const c = Math.cos(g.a)
    const s = Math.sin(g.a)
    let u = borne(x * s - z * c, -g.demi, g.demi)
    let w = borne(x * c + z * s - R_MUR - g.vc, -g.demi, g.demi)
    // les angles sont pris par les pierres, les javelots et le feu
    const trop = Math.abs(u) + Math.abs(w) - (g.demi * 2 - 0.62)
    if (trop > 0) {
      u -= (Math.sign(u) * trop) / 2
      w -= (Math.sign(w) * trop) / 2
    }
    const du = u - g.eu
    const dw = w - (g.v1 - 0.38 - g.vc)
    if (Math.abs(du) < 0.55 && Math.abs(dw) < 0.55) {
      // on contourne la trappe par le bord le plus proche
      const gauche = 0.55 + du
      const devant = 0.55 - dw
      const derriere = 0.55 + dw
      if (gauche <= devant && gauche <= derriere) u -= gauche
      else w += devant < derriere ? devant : -derriere
    }
    const r = R_MUR + g.vc + w
    return [c * r + s * u, s * r - c * u]
  }

  /**
   * Une vitesse qui mène dans un mur, ou dans l'eau, devient une vitesse qui le longe. Elle ralentit
   * à l'approche au lieu de buter, et suit la vraie pente de l'obstacle : autour d'une hutte ronde,
   * le chef tourne au lieu de rester collé.
   */
  private longer(vx: number, vz: number): [number, number] {
    const o = this.obstacles
    const v = Math.hypot(vx, vz)
    if (!o || v < 0.05 || this.perche || this.guet || this.volee) return [vx, vz]
    const [ux, uz] = [vx / v, vz / v]
    let [d, nx, nz, net] = [0, 0, 0, 1]
    if (!o.libre(this.px + ux * 0.16, this.pz + uz * 0.16, this.py) || !o.libre(this.px + ux * 0.32, this.pz + uz * 0.32, this.py)) [d, nx, nz, net] = o.serre(this.px, this.pz, this.py)
    else if (this.noye(this.px + ux * 0.2, this.pz + uz * 0.2)) {
      // la rive : on s'écarte de ce qui manque sous les pieds
      for (let i = 0; i < 16; i++) {
        const [c, s] = [Math.cos(i * 0.3927), Math.sin(i * 0.3927)]
        for (const q of [0.3, 0.5, 0.7])
          if (this.vide(this.px + c * q, this.pz + s * q)) {
            nx -= c
            nz -= s
          }
      }
      const n = Math.hypot(nx, nz) || 1
      ;[d, nx, nz] = [SERRE, nx / n, nz / n]
    }
    const face = -(ux * nx + uz * nz)
    if (face <= 0) return [vx, vz]
    const k = lisse(SERRE * 0.35, SERRE, d) * net
    let [tx, tz] = [ux + nx * face, uz + nz * face]
    let l = Math.hypot(tx, tz)
    if (l < 0.6) {
      // presque de face, les cases ne disent plus de quel côté fuit le mur : on le regarde de plus loin
      const [, gx, gz] = o.serre(this.px, this.pz, this.py, 1.2)
      const f = Math.min(0, ux * gx + uz * gz)
      const loin = ((uz - gz * f) * nx - (ux - gx * f) * nz) * lisse(0.6, 0.4, l) * (f < 0 ? 1 : 0)
      const ici = uz * nx - ux * nz
      // les deux d'accord, le plus franc l'emporte ; en désaccord, ils se retiennent l'un l'autre
      const c = loin * ici < 0 ? loin + ici : Math.abs(loin) > Math.abs(ici) ? loin : ici
      ;[tx, tz, l] = [-nz * c, nx * c, Math.abs(c)]
      // un coin : ce mur-ci le renvoie à celui-là, il s'arrête au lieu d'hésiter de l'un à l'autre
      if (l > 0 && !o.libre(this.px + (tx / l) * 0.24 + nx * 0.12, this.pz + (tz / l) * 0.24 + nz * 0.12, this.py)) tx = tz = l = 0
    }
    // ce que le mur prend à la course, il ne le perd pas tout entier
    const e = l > 0.02 ? mix(1, l ** -0.35, k) : 1
    // trop serré, il s'écarte d'un rien
    const r = Math.min(0.35, Math.max(0, d - SERRE) * 9) * net - face * (1 - k)
    return [(tx * e + nx * r) * v, (tz * e + nz * r) * v]
  }
  /** rien ne porte le pied : un quai, lui, porte au-dessus de l'eau */
  private vide(x: number, z: number): boolean {
    return Math.max(this.pays.hauteur(x, z), this.obstacles?.sol(x, z, this.py) ?? -99) < this.pays.eau + 0.12
  }
  /** les deux pieds, pas seulement le milieu du corps */
  private noye(x: number, z: number): boolean {
    return this.vide(x + 0.16, z) || this.vide(x - 0.16, z) || this.vide(x, z + 0.16) || this.vide(x, z - 0.16)
  }

  /** où l'on a le droit de mettre le pied : on glisse le long des obstacles */
  private permis(x: number, z: number): [number, number] {
    const o = this.obstacles
    if (this.guet) return this.surTour(x, z, this.guet)
    if (this.volee) return this.surMarches(x, z, this.volee)
    if (o && !this.perche && !o.libre(x, z, this.py) && o.libre(this.px, this.pz, this.py)) {
      // on glisse le long de ce qui arrête
      if (o.libre(x, this.pz, this.py)) z = this.pz
      else if (o.libre(this.px, z, this.py)) x = this.px
      else return [this.px, this.pz]
    }
    // la perche du haut est à mi-cuisse : qui saute passe par-dessus
    if (this.haies && !this.perche && this.py < this.pays.hauteur(this.px, this.pz, this.douve) + 0.36) [x, z] = this.haies.glisser(this.px, this.pz, x, z)
    if (!this.perche)
      for (const [bx, bz, br] of this.ronde?.bornes ?? []) {
        const d = Math.hypot(x - bx, z - bz)
        if (d < br + 0.25 && d > 1e-3) [x, z] = [bx + ((x - bx) / d) * (br + 0.25), bz + ((z - bz) / d) * (br + 0.25)]
      }
    if (this.perche && this.ronde) {
      const { coupes } = this.ronde
      let a = Math.atan2(z, x)
      const r = Math.hypot(x, z)
      const [r0, r1] = this.couloir(a)
      // au palier, on s'engage dans l'escalier
      if (r < r0)
        for (const v of this.ronde.volees ?? [])
          if (!v.echelle && Math.abs(tour(a - (v.a1 + v.a2) / 2)) < (v.a2 - v.a1) / 2 - 0.004) {
            if (r > v.r1) return [x, z]
            this.perche = false
            this.volee = v
            return [x, z]
          }
      const q = borne(r, r0, r1)
      const sens = Math.sign(Math.sin(a - Math.atan2(this.pz, this.px))) || 1
      // une tour se traverse par ses portes ; une brèche ne se saute pas. Deux tours peuvent se toucher.
      for (let i = 0; i < 3; i++)
        for (const [c, l, plein] of coupes) {
          if (Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) >= l) continue
          if (plein) return [this.px, this.pz]
          a = c + sens * (l + 0.002)
        }
      return [Math.cos(a) * q, Math.sin(a) * q]
    }
    const r = Math.hypot(x, z)
    const r0 = Math.hypot(this.px, this.pz)
    if (this.mur) {
      const dedans = R_MUR - 2.5
      const dehors = this.douve ? DOUVE[1] + 0.7 : R_MUR + 2
      if (r > dedans && r < dehors) {
        // l'axe de la porte : étroit sous la voûte, plus large sur le pont
        const l = 1.05 + 0.5 * lisse(R_MUR + 1.7, R_MUR + 3, r) + 0.65 * lisse(dedans + 1, dedans, r)
        const engage = r0 > dedans && r0 < dehors && this.px > 0 && Math.abs(this.pz) < 1.7
        if (x > 0 && (engage || Math.abs(z) < l)) {
          // vantaux clos, on s'arrête devant, de quelque côté qu'on soit
          const v = R_MUR + ((this.ronde?.h ?? 9) < 2.5 ? -0.35 : 0.7) // au niveau 1, ils battent en retrait
          if (this.barree) x = this.px < v ? Math.min(x, v - 0.4) : Math.max(x, v + 0.4)
          return [x, borne(z, -l, l)]
        }
        // le pied d'un escalier : on y monte sans rien demander
        const a = Math.atan2(z, x)
        for (const v of (r0 <= R_MUR && this.ronde?.volees) || [])
          if (!v.echelle && r < v.r1 && tour(a - v.a0) > -1.3 / R_MUR && tour(a - v.a0) < 0.012) {
            this.volee = v
            return [x, z]
          }
        // dans l'épaisseur du mur : on suit le couloir, on glisse contre ses piliers
        const creux = this.ronde?.creux
        if (creux?.(x, z)) return [x, z]
        if (creux && r0 > dedans && creux(this.px, this.pz)) {
          const b = Math.atan2(this.pz, this.px)
          for (const [k, q] of [[a, r0], [b, r]]) if (creux(Math.cos(k) * q, Math.sin(k) * q)) return [Math.cos(k) * q, Math.sin(k) * q]
          return [this.px, this.pz]
        }
        const q = r0 <= R_MUR ? dedans : dehors
        return [(x / r) * q, (z / r) * q]
      }
    }
    if (r > 130) return [this.px, this.pz]
    if (this.noye(x, z)) {
      if (!this.noye(x, this.pz)) return [x, this.pz]
      if (!this.noye(this.px, z)) return [this.px, z]
      return [this.px, this.pz]
    }
    return [x, z]
  }

  /** entre le pied et le palier : le mur d'un côté, le vide de l'autre */
  private surMarches(x: number, z: number, v: Volee): [number, number] {
    let r = Math.hypot(x, z)
    const p = this.ronde
    const a = Math.min(Math.atan2(z, x) + (v.a2 > Math.PI && z < 0 ? 2 * Math.PI : 0), v.a2 - 0.008)
    const u = tour(a - v.a0)
    if (!p) return [this.px, this.pz]
    const h = hauteurVolee(v, a, p.h)
    const dedans = R_MUR - 2.5
    // au pied, la rue et les marches se rejoignent en biais : ni l'une ni les autres ne le happent d'un coup
    const pied = u * R_MUR
    const marche = ((v.a1 - v.a0) * R_MUR) / Math.round(p.h / 0.3)
    const bord = mix(dedans, v.r0 + 0.22, lisse(-0.9, marche, pied))
    const avant = Math.hypot(this.px, this.pz)
    if (h >= 0.45 && avant < v.r0 + 0.05) {
      // il longe la volée sans être monté dessus
      this.volee = null
      return [Math.cos(a) * Math.min(r, dedans), Math.sin(a) * Math.min(r, dedans)]
    }
    if (r > v.r1 - 0.2) {
      if (tour(a - v.a1) > 0.004) {
        // le palier donne de plain-pied sur la ronde
        if (r > v.r1) {
          this.volee = null
          this.perche = true
        }
      } else r = v.r1 - 0.2
    }
    if (h < 0.45 && (r < dedans || pied < -1.2)) {
      this.volee = null
      r = Math.min(r, dedans)
    } else if (h >= 0.45) r = Math.max(r, v.r0 + 0.22)
    else {
      r = Math.min(r, mix(v.r1 - 0.2, dedans, lisse(0, -1.2, pied)))
      // qui monte est guidé vers les marches ; qui s'en détourne reste libre d'en redescendre
      const monte = tour(a - Math.atan2(this.pz, this.px)) * R_MUR
      if (monte > 0 && r > avant - monte * 0.5) r = Math.max(r, bord)
    }
    return [Math.cos(a) * r, Math.sin(a) * r]
  }

  /** le sujet à dégager de ce qui le cache : son point, et le rayon à ouvrir */
  get sujet(): [number, number, number, number] {
    // du haut de la muraille, la vue a été choisie franche : on n'ouvre que devant son buste, sans ronger le créneau d'à côté
    if (this.mode === 'pied') return [this.px, this.py + 0.75, this.pz, this.visible ? (this.plan ? 0.45 : 1) : 0]
    if (this.mode !== 'survol') return [0, 0, 0, 0]
    const p = this.p
    return [p.x, p.y, p.z, percee(p.dist) * Math.max(1.6, p.dist * (this.suivi ? 0.17 : 0.13))]
  }

  camera(dt: number, ratio: number): Camera {
    let c = this.cadrer(dt, ratio)
    const j = this.passage
    if (j) {
      // le temps que demande la distance : un clin d'œil d'une tour à l'autre, deux secondes depuis le ciel
      if (j.vol) j.d ||= borne(1 + Math.hypot(c.oeil[0] - j.de.oeil[0], c.oeil[1] - j.de.oeil[1], c.oeil[2] - j.de.oeil[2]) / 45, 1.1, 2.4)
      j.t += dt / j.d
      if (j.t >= 1) this.passage = null
      else {
        if (j.vol) return (this.derniere = this.survoler(j, c))
        const u = lisse(0, 1, j.t)
        const oeil: V3 = [mix(j.de.oeil[0], c.oeil[0], u), mix(j.de.oeil[1], c.oeil[1], u), mix(j.de.oeil[2], c.oeil[2], u)]
        // en plongeant vers la rue, on passe par-dessus les toits
        const toit = this.relief ? this.relief.autour(oeil[0], oeil[2], 1) + 0.8 : -9
        oeil[1] = Math.max(oeil[1], mix(toit, -9, lisse(0.8, 1, j.t)))
        c = { oeil, cible: [mix(j.de.cible[0], c.cible[0], u), mix(j.de.cible[1], c.cible[1], u), mix(j.de.cible[2], c.cible[2], u)], fov: mix(j.de.fov, c.fov, u) }
      }
    }
    return (this.derniere = c)
  }

  /** d'un point de vue à l'autre par-dessus la ville : d'abord monter, puis glisser en tournant la tête par le plus court */
  private survoler(j: { de: Camera; t: number }, c: Camera): Camera {
    const u = lisse(0.06, 1, j.t)
    const oeil: V3 = [mix(j.de.oeil[0], c.oeil[0], u), mix(j.de.oeil[1], c.oeil[1], u), mix(j.de.oeil[2], c.oeil[2], u)]
    const loin = Math.hypot(c.oeil[0] - j.de.oeil[0], c.oeil[2] - j.de.oeil[2])
    const toit = (this.relief?.autour(oeil[0], oeil[2], 1) ?? -9) + 0.8
    const arc = Math.max(toit - oeil[1], Math.min(6, loin * 0.1) * 4 * u * (1 - u))
    oeil[1] += Math.max(0, arc) * lisse(0, 0.24, j.t) * lisse(1, 0.8, j.t)
    const cap = (q: Camera): [number, number, number] => {
      const [x, y, z] = [q.cible[0] - q.oeil[0], q.cible[1] - q.oeil[1], q.cible[2] - q.oeil[2]]
      return [Math.atan2(x, -z), Math.atan2(y, Math.hypot(x, z)), Math.hypot(x, y, z)]
    }
    const [a, b] = [cap(j.de), cap(c)]
    const l = a[0] + tour(b[0] - a[0]) * u
    const s = mix(a[1], b[1], u)
    const d = mix(a[2], b[2], u)
    return { oeil, cible: [oeil[0] + Math.sin(l) * Math.cos(s) * d, oeil[1] + Math.sin(s) * d, oeil[2] - Math.cos(l) * Math.cos(s) * d], fov: mix(j.de.fov, c.fov, u) }
  }
  /** le point de vue tenu : l'œil et ce qu'il vise glissent chacun à leur pas, l'un ne traîne pas l'autre */
  private tenir(p: Plan, dt: number, ratio: number): Camera {
    // écran étroit : la hauteur se paie en largeur, on ouvre
    const large = (f: number) => (ratio < 1.35 ? 2 * Math.atan(Math.tan(f / 2) * Math.min(1.5, 1.35 / ratio)) : f)
    // le milieu de ce qui reste libre entre les commandes n'est pas le milieu de l'écran
    const e = Math.atan((this.zone[0] - this.zone[1]) * Math.tan(large(p.fov) / 2) * ratio)
    const [dx, dz] = [p.cible[0] - p.oeil[0], p.cible[2] - p.oeil[2]]
    const but: V3 = [p.oeil[0] + dx * Math.cos(e) + dz * Math.sin(e), p.cible[1], p.oeil[2] + dz * Math.cos(e) - dx * Math.sin(e)]
    const v = (this.vu ??= { o: [...p.oeil], vo: [0, 0, 0], c: [...but], vc: [0, 0, 0], f: large(p.fov) })
    if (this.libre) {
      const c = Math.cos(this.psite)
      v.f = mix(v.f, this.loupe, 1 - Math.exp(-dt * 10))
      v.c = [v.o[0] + Math.sin(this.plac) * c * 12, v.o[1] + Math.sin(this.psite) * 12, v.o[2] - Math.cos(this.plac) * c * 12]
      return { oeil: [...v.o], cible: [...v.c], fov: v.f }
    }
    for (let i = 0; i < 3; i++) {
      ;[v.o[i], v.vo[i]] = ressort(v.o[i], v.vo[i], p.oeil[i], p.pas ?? 1.1, dt)
      ;[v.c[i], v.vc[i]] = ressort(v.c[i], v.vc[i], but[i], 0.9, dt)
    }
    v.f = mix(v.f, large(p.fov), 1 - Math.exp(-dt * 1.6))
    // qui prend la main doit la prendre dans l'axe
    this.vers({ oeil: v.o, cible: v.c, fov: v.f })
    return { oeil: [...v.o], cible: [...v.c], fov: v.f }
  }

  private cadrer(dt: number, ratio: number): Camera {
    if (this.mode === 'portrait') {
      // de face, légèrement décalé : le panneau de création occupe la droite
      const a = this.face + 0.18
      const y = this.py + 0.62 + (1 - Math.min(1, (this.cadre - 0.9) / 1.7)) * 0.42
      // en hauteur, le panneau prend le bas : on recule un peu, on ouvre l'angle, et le chef monte dans ce qui reste
      const c = ratio > 1 ? this.cadre : this.cadre * 1.3
      const cote = ratio > 1 ? c * 0.3 : 0
      const cible: V3 = [this.px - Math.cos(a) * -cote, y - (ratio > 1 ? 0 : c * 0.29), this.pz + Math.sin(a) * -cote]
      return { oeil: [cible[0] + Math.sin(a) * c, y + 0.12, cible[2] + Math.cos(a) * c], cible, fov: ratio > 1 ? 0.62 : 0.98 }
    }
    if (this.mode === 'pied') {
      // un ressort, pas un simple rattrapage : la vitesse de la vue elle-même ne saute jamais, et le
      // pas irrégulier d'un pouce sur le verre ne se voit plus
      const [a, va] = ressort(-this.reste[0], this.tourne[0], 0, this.souple, dt)
      const [b, vb] = ressort(-this.reste[1], this.tourne[1], 0, this.souple, dt)
      this.plac += a + this.reste[0]
      this.psite = borne(this.psite + b + this.reste[1], -1.25, 0.7)
      this.reste = [-a, -b]
      this.tourne = [va, vb]
      this.marcher(dt)
      if (this.plan) return this.tenir(this.plan, dt, ratio)
      const s = this.suite
      if (!(Math.hypot(s.x - this.px, s.z - this.pz) < 1.6) || this.recul === 0) Object.assign(s, { x: this.px, z: this.pz, vx: 0, vz: 0 })
      else {
        ;[s.x, s.vx] = ressortMobile(s.x, s.vx, s.dx, this.px, 0.1, dt)
        ;[s.z, s.vz] = ressortMobile(s.z, s.vz, s.dz, this.pz, 0.1, dt)
      }
      s.dx = this.px
      s.dz = this.pz
      const vit = Math.hypot(this.elanX, this.elanZ)
      this.large = mix(this.large, lisse(TROT, SPRINT, vit), 1 - Math.exp(-dt * 3.5))
      // la tête suit de près, mais sans les à-coups du terrain
      const y = this.py + 1.12
      this.oeilY = Math.abs(this.oeilY - y) > 2 ? y : mix(this.oeilY, y, 1 - Math.exp(-dt * 12))
      const c = Math.cos(this.psite)
      const d: V3 = [Math.sin(this.plac) * c, Math.sin(this.psite), -Math.cos(this.plac) * c]
      // l'épaule se resserre au lieu d'entrer dans le mur que l'on longe
      const voute = this.recul > 0 && this.enGalerie()
      this.pres = mix(this.pres, this.serre && this.veille && this.main > 2.2 && this.recul > 0 ? 1 : 0, 1 - Math.exp(-dt * 1.4))
      let large = this.recul > 0 && !voute ? Math.min(0.4, this.recul * 0.12) + 0.55 * this.pres : 0
      const [cx, cz] = [Math.cos(this.plac), Math.sin(this.plac)]
      while (large > 0.05 && this.masque(s.x + cx * (large + 0.2), this.oeilY, s.z + cz * (large + 0.2))) large -= 0.1
      this.cote = mix(this.cote, Math.max(0, large), 1 - Math.exp(-dt * 7))
      const cote = this.cote
      const tete: V3 = [s.x + cx * cote, this.oeilY + cote * 0.4, s.z + cz * cote]
      // sous la voûte, l'œil tient le milieu du couloir et se hausse un peu
      this.voute = mix(this.voute, voute ? 1 : 0, 1 - Math.exp(-dt * 6))
      if (this.voute > 0.01) {
        const r = Math.hypot(this.px, this.pz)
        const q = 1 + ((R_MUR - 0.25 - r) / r) * this.voute
        tete[0] *= q
        tete[1] += 0.24 * this.voute
        tete[2] *= q
      }
      const recul = voute ? Math.min(this.recul, 2.4) : this.recul
      const jusque = (ox: number, oz: number, fin: boolean): number => {
        const arrete = (q: number) => this.masque(ox - d[0] * q, tete[1] - d[1] * q, oz - d[2] * q)
        let libre = 0
        while (libre < recul && !arrete(libre + 0.25)) libre += 0.15
        if (libre < recul && fin) {
          // au plus juste : un cran de 15 cm se verrait à chaque pas
          let [a, b] = [Math.max(0, libre - 0.15), libre]
          for (let i = 0; i < 4; i++) {
            const m = (a + b) / 2
            if (arrete(m + 0.25)) b = m
            else a = m
          }
          libre = a
        }
        return Math.min(libre, recul)
      }
      const libre = jusque(tete[0], tete[2], true)
      // un mur qui vient : elle s'approche avant d'y être, sans se presser
      const bientot = vit > 0.5 ? jusque(tete[0] + this.elanX * 0.28, tete[2] + this.elanZ * 0.28, false) : libre
      // elle se rapproche en un dixième de seconde, et ne recule qu'une fois la voie durablement libre ;
      // ce qui la cache entre-temps s'efface en fondu (voir uSujet)
      this.lache = Math.min(libre, bientot) < this.reculVrai + 0.05 ? 0 : this.lache + dt
      if (libre < this.reculVrai) this.reculVrai = mix(this.reculVrai, libre, 1 - Math.exp(-dt * 17))
      else if (bientot < this.reculVrai) this.reculVrai = mix(this.reculVrai, bientot, 1 - Math.exp(-dt * 5))
      else if (this.lache > 0.25) this.reculVrai = mix(this.reculVrai, libre, 1 - Math.exp(-dt * 2.6))
      const k = this.reculVrai
      const oeil: V3 = [tete[0] - d[0] * k, tete[1] - d[1] * k, tete[2] - d[2] * k]
      oeil[1] = Math.max(oeil[1], this.pays.hauteur(oeil[0], oeil[2], this.douve) + 0.3, this.pays.fond - 0.1)
      // sous les lampes et le départ de la voûte, qui sinon couperaient la tête du chef
      oeil[1] = mix(oeil[1], Math.min(oeil[1], this.py + 1.22), this.voute)
      // et sur un écran étroit, il se tourne vers le chef qui longe un pilier
      const e = this.voute * Math.max(0, 1 - ratio) * 3.2
      return { oeil, cible: [tete[0] + d[0] * 4 + (this.px - tete[0]) * e, tete[1] + d[1] * 4, tete[2] + d[2] * 4 + (this.pz - tete[2]) * e], fov: 0.95 + 0.07 * this.large - 0.24 * this.pres }
    }
    if (this.mode === 'visite') {
      this.tv += dt
      let t = this.tv
      let i = 0
      while (t > VISITE[i % VISITE.length].d) t -= VISITE[i++ % VISITE.length].d
      const a = VISITE[i % VISITE.length]
      const b = VISITE[(i + 1) % VISITE.length]
      const u = lisse(0, 1, t / a.d)
      for (const k of ['x', 'y', 'z', 'lacet', 'site', 'dist'] as const) this.but[k] = mix(a[k], b[k], u)
    }
    if (this.mode === 'survol') this.piloter(dt)
    const s = this.suivi
    if (s) {
      const l = this.but.lacet + tour(s.lacet - this.but.lacet)
      if (Math.hypot(s.x - this.but.x, s.z - this.but.z) > 4 || Math.abs(l - this.but.lacet) > 0.35) this.elan = 0
      this.but = { x: s.x, y: s.y, z: s.z, lacet: l, site: s.site, dist: s.dist }
    }
    this.elan += dt
    const f = 1 - Math.exp(-dt * (this.mode === 'visite' ? 1.6 : this.tenu ? 20 : mix(1, 7, lisse(0, 2, this.elan))))
    for (const k of ['x', 'y', 'z', 'lacet', 'site', 'dist'] as const) this.p[k] = mix(this.p[k], this.but[k], f)
    const p = this.p
    // écran étroit : on recule pour garder l'enceinte dans le cadre
    const m = this.marge
    for (const i of [0, 1]) m[i] = mix(m[i], this.marges[i], 1 - Math.exp(-dt * 4))
    const d = p.dist * (ratio < 1.35 ? Math.min(s ? 1.3 : 2, 1.35 / ratio) : 1) * (1 + (m[0] + m[1]) * 0.6)
    const c = Math.cos(p.site)
    // on se décale d'autant que les panneaux mordent d'un côté plus que de l'autre
    const e = (m[1] - m[0]) * d * Math.tan(FOV / 2) * ratio
    const vise: V3 = [p.x + Math.cos(p.lacet) * e, p.y, p.z - Math.sin(p.lacet) * e]
    const oeil: V3 = [vise[0] + Math.sin(p.lacet) * c * d, p.y + Math.sin(p.site) * d, vise[2] + Math.cos(p.lacet) * c * d]
    oeil[1] = Math.max(oeil[1], this.pays.hauteur(oeil[0], oeil[2], this.douve) + 1.4, 0.9)
    if (this.relief) {
      // par-dessus les toits et l'enceinte : on s'élève avant d'y toucher
      const trop = Math.max(0, this.relief.autour(oeil[0], oeil[2], 1.8) + 1.1 - oeil[1])
      this.leve = mix(this.leve, trop, 1 - Math.exp(-dt * (trop > this.leve ? 9 : 2.5)))
      oeil[1] = Math.max(oeil[1] + this.leve, this.relief.autour(oeil[0], oeil[2], 0.5) + 0.5)
    }
    return { oeil, cible: vise, fov: FOV }
  }

  /** le clavier, vu du ciel : on glisse, on tourne, on approche ; tout part et s'arrête en douceur */
  private piloter(dt: number): void {
    const t = this.touches
    const ici = (...k: string[]) => (k.some((c) => t.has(c)) ? 1 : 0)
    const av = ici('KeyW', 'ArrowUp') - ici('KeyS', 'ArrowDown')
    const lat = ici('KeyD', 'ArrowRight') - ici('KeyA', 'ArrowLeft')
    const rot = ici('KeyE') - ici('KeyQ')
    const pres = ici('Minus', 'NumpadSubtract', 'PageDown') - ici('Equal', 'NumpadAdd', 'PageUp')
    if (av || lat || rot || pres) this.reprendre()
    const g = this.glisse
    const v = this.but.dist * (ici('ShiftLeft', 'ShiftRight') ? 1.1 : 0.55)
    const c = Math.cos(this.but.lacet)
    const s = Math.sin(this.but.lacet)
    const k = 1 - Math.exp(-dt * 6)
    g.x += ((lat * c - av * s) * v - g.x) * k
    g.z += ((-lat * s - av * c) * v - g.z) * k
    g.l += (rot * 1.5 - g.l) * k
    if (pres) this.but.dist = borne(this.but.dist * Math.exp(pres * dt * 1.2), 9, 190)
    if (this.suivi) return
    this.but.lacet += g.l * dt
    if (Math.hypot(g.x, g.z) < 0.05 && !pres) return
    this.but.x += g.x * dt
    this.but.z += g.z * dt
    this.border()
  }
}
