import type { BattleState } from '../game/types'
import type { Guet } from './cite/murs'
import { borne, lisse, mix, type V3 } from './maths'
import type { But, Mode, Plan, Pose, Regard, Ronde } from './regard'
import type { Ou } from './suivi'
import { R_MUR } from './terrain'

/*
 * ═══════════════════════════ LE CHEF SUR LA MURAILLE ═══════════════════════════
 * L'alarme sonne : le chef est à son poste, au-dessus de la porte, et l'on voit
 * par-dessus son épaule ce qui vient. L'ennemi au loin d'abord ; puis le pied du
 * mur, quand il y pose ses échelles ; puis la brèche et la cour, s'il entre ; et
 * jusqu'au fond de la ville, s'il s'y répand.
 *
 * La vigie ne tient la vue que tant que le joueur n'y touche pas : le premier
 * geste la lui rend (voir Regard.detacher et Regard.rendre), un bouton la reprend.
 */
export type Moment = 'loin' | 'mur' | 'cour' | 'fond'

const tour = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** un point devant un front : `u` pas à droite de qui regarde la plaine, `v` pas au-delà de l'axe du mur */
export const duFront = (a: number, u: number, v: number, y: number): V3 => {
  const [b, r] = [a + u / R_MUR, R_MUR + v]
  return [Math.cos(b) * r, y, Math.sin(b) * r]
}
/** le même point à l'équerre, de côté puis vers la plaine, et retour : au milieu de la ville, l'arc de cercle ne veut plus rien dire */
const plat = (u: number, v: number): [number, number] => [Math.sin(u / R_MUR) * (R_MUR + v), Math.cos(u / R_MUR) * (R_MUR + v) - R_MUR]
const rond = (l: number, d: number): [number, number] => [Math.atan2(l, R_MUR + d) * R_MUR, Math.hypot(l, R_MUR + d) - R_MUR]

/** une place pour le chef et une pour l'œil, dans le repère du front */
export interface Cadre {
  chef: [number, number]
  guet?: Guet
  oeil: V3
  cible: V3
  /** l'œil n'a pas de place fixe : toujours à tant de pas dans le dos du chef, à l'opposé de ce que l'on vise */
  recul?: number
  /** l'œil a quitté le mur : au-dessus des toits, à tant de pas de ce que l'on vise, tourné de tant depuis le côté du chef */
  survol?: [tourne: number, pas: number]
}
/** la place de l'œil dans ce cadre, selon ce que l'on vise */
export function oeilDe(c: Cadre, p: V3): V3 {
  if (!c.recul && !c.survol) return c.oeil
  const [a, b] = [plat(...c.chef), plat(p[0], p[1])]
  if (c.survol) {
    const q = Math.atan2(a[1] - b[1], a[0] - b[0]) + c.survol[0]
    return [...rond(b[0] + Math.cos(q) * c.survol[1], b[1] + Math.sin(q) * c.survol[1]), c.oeil[2]]
  }
  // un peu de côté : le chef tient un tiers de l'image, pas le milieu
  const q = Math.atan2(a[1] - b[1], a[0] - b[0]) + 0.2 * Math.sign(c.chef[0])
  return [...rond(a[0] + Math.cos(q) * c.recul!, a[1] + Math.sin(q) * c.recul!), c.oeil[2]]
}

/** d'où l'on peut voir ce moment-là, le meilleur d'abord ; `cote` 1 : à droite de la porte */
export function cadresDe(m: Moment, ronde: Ronde | null, a: number): Cadre[] {
  const l: Cadre[] = []
  if (m === 'fond') {
    // ils sont loin dans les rues : par-dessus l'épaule du chef si on les voit de là, sinon au-dessus des toits, tout près d'eux
    const chef = (s: number): [number, number] => (ronde ? [6.9 * s, ronde.r1 - R_MUR] : [5 * s, -7])
    for (const h of [3.4, 5.6]) for (const s of [1, -1]) l.push({ chef: chef(s), oeil: [8 * s, 5, (ronde?.h ?? 1.2) + h], cible: [0, -22, 0.8], recul: (ronde ? 5 : 6) + (h - 3.4) * 0.5 })
    for (const s of [1, -1]) for (const [h, pas] of [[7, 10], [9.5, 9.5], [12, 8.5]]) for (const e of [0, 0.6, -0.6, 1.3, -1.3]) l.push({ chef: chef(s), oeil: [8 * s, -14, h], cible: [0, -22, 0.8], survol: [e, pas] })
    return l
  }
  if (!ronde) {
    // pas de mur : un peu en retrait de la ligne, l'œil assez haut pour voir par-dessus les casques
    for (const [e, h] of [[0, 4.8], [7, 5], [-7, 5], [0, 7.5], [13, 5.5], [-13, 5.5]]) for (const s of [1, -1]) l.push({ chef: [e + 1.6 * s, -9], oeil: [e + 3.4 * s, -15.6, h], cible: [0, 4, 0.8] })
    return l
  }
  const [H, bord] = [ronde.h, ronde.r1 - R_MUR]
  if (m === 'loin')
    for (const g of [...(ronde.guets ?? [])].sort((p, q) => tour(q.a - a) - tour(p.a - a))) {
      // une tour au droit du front : c'est de là-haut qu'on voit le mieux venir
      const u = tour(g.a - a) * R_MUR
      const s = Math.sign(u) || 1
      if (ronde.h > 2.5 && g.sorte !== 'bastion' && Math.abs(u) < 4.5) l.push({ chef: [u - 0.2 * s, 1.1], guet: g, oeil: [u + 0.75 * s, -1.6, Math.min(g.y + 2.1, (g.toit ?? 99) - 0.65)], cible: [0, 16, 0.5] })
    }
  for (const s of [1, -1])
    if (m === 'loin') l.push({ chef: [4.4 * s, bord], oeil: [5.2 * s, -4, H + 2.4], cible: [0.6 * s, 12, 0] }, { chef: [6.2 * s, bord], oeil: [7.6 * s, -3, H + 2.4], cible: [s, 12, 0] })
    else if (m === 'mur') l.push({ chef: [6.9 * s, bord], oeil: [10.4 * s, bord + 2.5, H + 3.1], cible: [0.5 * s, 3, 0.5] }, { chef: [6.9 * s, bord], oeil: [9.4 * s, bord + 1.2, H + 3.4], cible: [1.2 * s, 4, 0.5] })
    else l.push({ chef: [6.9 * s, bord], oeil: [9.6 * s, 1.4, H + 3.4], cible: [0, -3, 0.6] }, { chef: [6.9 * s, bord], oeil: [9.8 * s, -1.5, H + 3.8], cible: [0, -4, 0.6] })
  return l
}

/** ce qui se passe devant ce front : combien ils sont, jusqu'où ils sont venus, et où se tient le gros */
export interface Lecture {
  n: number
  dedans: number
  proche: number
  u: number
  v: number
  /** dans la ville, celui autour de qui ils sont le plus serrés */
  chef: string
}
/** `garde` : le meneur d'avant ; on ne saute pas d'une bande à l'autre pour un homme de plus */
export function lire(b: BattleState, i: number, ou: Ou, garde = ''): Lecture {
  const a = b.secteurs[i].angle
  const l: [number, number, number, string][] = []
  let proche = Infinity
  for (const f of b.fighters) {
    if (f.camp !== 'attaque' || f.secteur !== i || f.etat === 'mort' || f.etat === 'fuite') continue
    const p = ou(f.id)
    if (!p) continue
    const v = Math.hypot(p[0], p[2]) - R_MUR
    l.push([tour(Math.atan2(p[2], p[0]) - a) * R_MUR, v, f.etat === 'siege' || f.etat === 'melee' ? 2.5 : 1, f.id])
    proche = Math.min(proche, v)
  }
  // le gros de la troupe : les plus avancés pèsent, les traînards non
  let [x, z, k] = [0, 0, 0]
  const dans = l.filter((q) => q[1] < -1.8)
  // entrés, ils se séparent : la moyenne des bandes tombe entre elles, on regarde donc la plus serrée
  const m = dans.length > 1 ? bande(dans, garde) : null
  for (const [u, v, p] of m?.l ?? l) {
    const w = m ? 1 : p / (1 + Math.max(0, v - proche) / 5) ** 2
    const q = plat(u, v)
    x += q[0] * w
    z += q[1] * w
    k += w
  }
  const [u, v] = k ? rond(x / k, z / k) : [0, 0]
  return { n: l.length, dedans: dans.length, proche, u, v, chef: m?.id ?? '' }
}
function bande<T extends [number, number, number, string]>(l: T[], garde: string): { id: string; l: T[] } {
  const p = l.map((q) => plat(q[0], q[1]))
  const pres = (i: number) => l.filter((_, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) < 6)
  let [m, note, mieux] = ['', -1, [] as T[]]
  l.forEach((q, i) => {
    const v = pres(i)
    const n = v.reduce((s, o) => s + o[2], 0) * (q[3] === garde ? 1.6 : 1)
    if (n > note) [m, note, mieux] = [q[3], n, v]
  })
  return { id: m, l: mieux }
}

/** où monter quand l'alarme sonne : sur le mur, ou plus haut encore */
export type Poste = 'muraille' | 'ciel'
/** ce que l'on regardait avant l'alarme */
interface Avant {
  mode: Mode
  pose: Pose
  x: number
  z: number
  corps: number
  perche: boolean
  plac: number
  psite: number
}
/** ce morceau de ronde tient-il encore ? sinon, l'angle le plus proche où l'on se tienne à l'air libre */
export function replier(ronde: Ronde, a: number): number {
  const plein = (q: number) => ronde.coupes.some(([c, d, plein]) => plein && Math.abs(tour(q - c)) < d + 0.03) || !!ronde.guets?.some((g) => Math.abs(tour(q - g.a)) * R_MUR < g.w / 2 + 0.5)
  for (let i = 0; i < 80; i++) {
    const q = a + ((i + 1) >> 1) * (i % 2 ? 0.025 : -0.025)
    if (!plein(q)) return q
  }
  return a
}
/** le temps de voir la victoire, ou la défaite, avant de rendre la vue */
export const APRES = 6.5

export class Vigie {
  /** l'alarme a sonné : on y montera dès que rien ne couvre l'image */
  attend: Poste | null = null
  /** la vigie tient la caméra */
  tient = false
  /** le front que l'on regarde */
  front = 0
  moment: Moment = 'loin'
  /** le chef court vers un autre front */
  route = false
  /** le chef tel qu'on le voyait en bas, le temps que l'œil s'en éloigne : il ne disparaît pas sous nos yeux */
  fantome: [number, number, number, number] | null = null
  private avant: Avant | null = null
  /** le joueur a bougé la caméra depuis que la vue lui a été donnée */
  private touche = false
  private cadre: Cadre | null = null
  private angle = 0
  private vu: Lecture = { n: 0, dedans: 0, proche: 99, u: 0, v: 20, chef: '' }
  private point: V3 = [0, 16, 0.5]
  /** l'œil en chemin d'une place à l'autre, dans le repère du front */
  private de: V3 | null = null
  private t = 1
  private examen = 0
  private gene = 0
  private halte = 0
  private relances = 0
  private ecart = 0
  private course = 0
  private vide = 0
  private fini = -1

  constructor(private r: Regard) {}

  /** un assaut commence, et le joueur veut le vivre de là */
  sonner(ou: Poste): void {
    this.avant ??= this.retenir()
    this.attend = ou
    this.fini = -1
    this.touche = false
  }
  private retenir(): Avant {
    const r = this.r
    return { mode: r.mode, pose: { ...r.but }, x: r.px, z: r.pz, corps: r.corps, perche: r.perche, plac: r.plac, psite: r.psite }
  }

  /** le chef à son poste, et l'œil qui y vole ; le regard est déjà « à pied », `deja` s'il l'était avant */
  prendre(b: BattleState, ou: Ou, deja = false, front = this.menace(b)): void {
    const r = this.r
    this.avant ??= this.retenir()
    this.attend = null
    this.route = this.touche = false
    this.front = front
    this.angle = b.secteurs[front].angle
    this.vu = lire(b, front, ou)
    this.moment = this.juger(b, 'loin')
    const c = (this.cadre = this.choisir(this.moment))
    const [x, , z] = duFront(this.angle, c.chef[0], c.chef[1], 0)
    r.arreter()
    // déjà là : on ne le bouscule pas, seul l'œil revient
    if (!deja || r.trajet || r.guet !== (c.guet ?? null) || Math.hypot(r.px - x, r.pz - z) > 2.5) {
      this.fantome = deja ? [r.px, r.py, r.pz, r.corps] : null
      if (c.guet) r.jucher(c.guet, x, z)
      else r.deposer({ x, z, ronde: !!r.ronde })
    }
    const [fx, , fz] = duFront(this.angle, 0, 20, 0)
    r.corps = Math.atan2(fx - r.px, fz - r.pz)
    this.point = [...c.cible]
    this.de = null
    this.viser(0)
    r.plan = null
    r.libre = false
    this.poser()
    r.voler()
    this.tient = true
  }
  /** un autre front : le chef y court par le chemin de ronde, la caméra dans son dos */
  courir(b: BattleState, ou: Ou, front: number): void {
    const r = this.r
    const ici = this.tient && !this.route && this.front === front
    if (ici) return
    this.front = front
    this.angle = b.secteurs[front].angle
    this.vu = lire(b, front, ou)
    this.moment = this.juger(b, 'loin')
    // on ne monte pas à la tour pour en redescendre : là-bas, ils sont déjà au mur ou presque
    this.cadre = this.choisir(this.moment, false)
    if (r.guet && r.ronde) this.quitterTour(r.guet, r.ronde)
    else r.rendre(true)
    this.tient = this.route = true
    this.halte = this.relances = this.course = 0
    r.aller(this.but(this.cadre), true, !r.perche)
  }
  /** l'escalier d'une tour ne montre que ses pierres : il repart du pied, du côté où il va, et l'œil le rejoint par-dessus */
  private quitterTour(g: Guet, ronde: Ronde): void {
    const r = this.r
    const s = Math.sign(tour(this.angle - g.a)) || 1
    const q = replier(ronde, g.a + (s * (g.w / 2 + 1.4)) / R_MUR)
    this.fantome = [r.px, r.py, r.pz, r.corps]
    r.placer(Math.cos(q) * R_MUR, Math.sin(q) * R_MUR, r.corps, true)
    // le long du mur, dans le sens de la course
    r.plac = Math.atan2(-Math.sin(q) * s, -Math.cos(q) * s)
    r.psite = -0.2
    r.plan = null
    r.libre = false
    r.voler()
  }
  /** le joueur a pris la main */
  lacher(): void {
    this.tient = this.route = false
    this.touche = true
  }
  /** il a choisi une autre vue : on ne le ramène pas sur le mur */
  quitter(): void {
    this.lacher()
    this.touche = false
    this.attend = null
    this.fantome = null
  }
  /** l'assaut est terminé */
  finir(): void {
    this.attend = null
    if (this.avant) this.fini = 0
  }
  /** la fin a été montrée et la main est au repos : c'est le moment de rendre la vue */
  get aRendre(): boolean {
    return this.fini > APRES && (this.r.mode !== 'pied' || this.r.repos > 3.5)
  }
  /**
   * La vue d'avant l'alarme. À pied c'est fait ici : le chef retrouve sa place, la caméra y revole.
   * Sinon on dit où retourner ; null, il n'y a rien à défaire.
   */
  rendre(): { mode: Mode; pose: Pose | null } | null {
    const [q, r, tenait, touche] = [this.avant, this.r, this.tient, this.touche]
    this.avant = null
    this.fini = -1
    this.lacher()
    if (!q) return null
    if (r.mode === 'survol') return touche ? null : { mode: q.mode === 'pied' ? 'pied' : 'survol', pose: q.mode === 'survol' ? q.pose : null }
    if (r.mode !== 'pied') return null
    // il se promène déjà ailleurs, et c'est à pied qu'il était
    if (q.mode === 'pied' && !tenait) return r.rendre(true), null
    if (tenait) {
      this.fantome = [r.px, r.py, r.pz, r.corps]
      r.placer(q.x, q.z, q.corps, q.perche && !!r.ronde)
    }
    r.plan = null
    r.libre = false
    if (q.mode !== 'pied') return { mode: 'survol', pose: q.mode === 'survol' ? q.pose : null }
    ;[r.plac, r.psite] = [q.plac, q.psite]
    r.voler()
    return null
  }

  /** le front où cela presse le plus */
  menace(b: BattleState): number {
    let [m, mieux] = [0, -Infinity]
    b.secteurs.forEach((q, i) => {
      const n = b.fighters.filter((f) => f.camp === 'attaque' && f.secteur === i && f.etat !== 'mort' && f.etat !== 'fuite').length
      // à force égale, la porte : c'est là qu'on l'attend
      const p = n + (q.breche ? 12 : 0) + (i === 0 ? 4 : 0) - (n ? 0 : 50)
      if (p > mieux) [m, mieux] = [i, p]
    })
    return m
  }

  private but(c: Cadre): But {
    const [x, , z] = duFront(this.angle, c.chef[0], c.chef[1], 0)
    const [fx, , fz] = duFront(this.angle, 0, 9, 0)
    return { x, z, ronde: !!this.r.ronde, vers: [fx, fz] }
  }
  /** de loin en près, puis dedans : on ne revient en arrière que si le mur est relevé et la cour vide */
  private juger(b: BattleState, m: Moment): Moment {
    const { n, dedans, proche } = this.vu
    const q = b.secteurs[this.front]
    if (dedans > 1 || (q.breche && n > 0 && proche < 6)) return this.vu.v < -5 && Math.hypot(...plat(this.vu.u, this.vu.v)) > (m === 'fond' ? 10 : 14) ? 'fond' : 'cour'
    if (m === 'cour' || m === 'fond') return this.vide > 3 ? 'mur' : 'cour'
    // plus la tour est haute, plus tôt son parapet cache ceux qui approchent : on descend avant de les perdre
    const seuil = 10 + Math.max(0, (this.r.guet?.y ?? 0) - 5) * 1.6
    return m === 'mur' || (n > 0 && proche < seuil) ? 'mur' : 'loin'
  }

  /** le premier cadre d'où rien ne gêne, à défaut le moins gêné */
  private choisir(m: Moment, tours = true): Cadre {
    const l = cadresDe(m, this.r.ronde, this.angle).filter((c) => tours || !c.guet)
    let [mieux, note] = [l[0], Infinity]
    l.forEach((c, i) => {
      const [x, , z] = duFront(this.angle, ...c.chef, 0)
      const d = Math.hypot(x - this.r.px, z - this.r.pz)
      // il est déjà d'un côté de la porte : passer de l'autre, par-dessus une brèche, demande une bonne raison
      // là-haut on n'y retourne pas pour un rien, et l'on n'en revient pas non plus à chaque pas qu'ils font
      const g = this.gener(c, m === 'fond' ? this.point : c.cible) + (c.survol ? (this.cadre?.survol ? 0 : 0.3) + (i - 4) * 0.015 : i * 0.035) + (this.r.perche && d > 6 && d < 16 ? 0.4 : 0)
      if (g < note) [mieux, note] = [c, g]
    })
    return mieux
  }
  /** ce qui gêne la vue d'ici : l'œil dans la pierre, un mur devant l'action, ou devant le chef */
  gener(c: Cadre, cible: V3): number {
    const r = this.r
    const o = duFront(this.angle, ...oeilDe(c, cible))
    let g = 0
    for (const [x, y, z] of [[0, 0, 0], [0.4, 0, 0], [-0.4, 0, 0], [0, 0, 0.4], [0, 0, -0.4], [0, 0.35, 0], [0, -0.35, 0]]) if (r.arrete(o[0] + x, o[1] + y, o[2] + z)) g += 0.6
    const sonder = (p: V3, poids: number, loin: number) => {
      const d = Math.min(loin, Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]))
      const l = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) || 1
      const n = Math.max(4, Math.ceil(d / 0.6))
      let k = 0
      for (let i = 1; i < n; i++) if (r.arrete(mix(o[0], p[0], (i * d) / n / l), mix(o[1], p[1], (i * d) / n / l), mix(o[2], p[2], (i * d) / n / l))) k++
      // de loin, une maison ne prend que trois pas du rayon et cache tout
      g += (k / n + (k && (c.recul || c.survol) ? 0.33 : 0)) * poids
    }
    for (const e of [-1.8, 0, 1.8]) sonder(duFront(this.angle, cible[0] + e, cible[1], cible[2] + 0.4), 1, c.recul ? 60 : 18)
    if (c.survol) return g
    const [cx, , cz] = duFront(this.angle, c.chef[0], c.chef[1], 0)
    sonder([cx, (c.guet?.y ?? r.ronde?.h ?? 0) + 1.3, cz], 0.5, 9)
    return g
  }

  /** ce que l'on vise : le gros de la troupe, sans jamais perdre le chef du cadre */
  private viser(dt: number): void {
    const c = this.cadre!
    const { n, u, v } = this.vu
    const p: V3 =
      !n ? c.cible
      : this.moment === 'loin' ? [borne(u, -14, 14) * 0.8, borne(v, 9, 46), c.cible[2]]
      : this.moment === 'mur' ? [mix(c.cible[0], borne(u, -5, 5), 0.6), borne(v, 1, 9) * 0.6 + 1, 0.7]
      : this.moment === 'cour' ? [borne(u, -16, 16), borne(v, -24, 7), 0.8]
      : this.auFond(u, v)
    // un pas de côté de l'un d'eux ne fait pas tourner la tête
    if (!dt || Math.hypot(p[0] - this.point[0], p[1] - this.point[1]) > (this.moment === 'loin' ? 2.5 : 1.4)) this.point = p
  }
  private auFond(u: number, v: number): V3 {
    const [l, d] = plat(u, v)
    return [...rond(borne(l, -22, 22), borne(d, -33, 0)), 0.8]
  }
  /** par-dessus le parapet d'abord, de côté ensuite, et l'on ne descend qu'une fois sorti : jamais au travers de la tour */
  private oeil(): V3 {
    const [a, c, t] = [this.de, this.cadre!, this.t]
    // d'une tour à ciel ouvert, l'œil se hausse à mesure qu'ils avancent, pour les suivre par-dessus les créneaux
    const b: V3 = c.guet?.toit === null ? [c.oeil[0], c.oeil[1], c.oeil[2] + 1.3 * lisse(32, 16, this.point[1])] : oeilDe(c, this.point)
    if (!a || t >= 1) return b
    const bas = b[2] < a[2]
    if (c.survol || a[1] < -8) {
      // au travers de la ville, tout droit : le long du mur, on en ferait le tour
      const [p, q, k] = [plat(a[0], a[1]), plat(b[0], b[1]), lisse(0, 1, t)]
      return [...rond(mix(p[0], q[0], k), mix(p[1], q[1], k)), mix(a[2], b[2], lisse(0, 0.7, t))]
    }
    return [mix(a[0], b[0], lisse(0.12, 0.9, t)), mix(a[1], b[1], lisse(0, 0.62, t)), mix(a[2], b[2], bas ? lisse(0.3, 1, t) : lisse(0, 0.7, t))]
  }
  private poser(): void {
    const c = this.cadre!
    const oeil = duFront(this.angle, ...this.oeil())
    const cible = duFront(this.angle, ...this.point)
    // de là-haut, l'édifice qu'ils abattent monte dans l'image : on vise plus haut, qu'il ne passe pas sous le bandeau
    if (c.survol) cible[1] += 1.5
    if (c.survol || (this.t < 1 && this.de && this.de[1] < -8)) oeil[1] = Math.max(oeil[1], (this.r.relief?.autour(oeil[0], oeil[2], 1) ?? -9) + 1)
    const [dx, dy, dz] = [cible[0] - oeil[0], cible[1] - oeil[1], cible[2] - oeil[2]]
    const d = Math.hypot(dx, dz)
    // loin, le champ se resserre : on les compte ; tout près, il s'ouvre. Dans la cour, ce sont des hommes que l'on veut voir
    const fov = this.moment === 'fond' ? mix(0.82, 0.44, lisse(12, 34, d)) : this.moment === 'cour' ? mix(0.88, 0.66, lisse(9, 22, d)) : mix(0.95, 0.74, lisse(16, 38, d))
    // jamais si haut que le chef sorte par le bas : d'une tour il est juste sous l'œil, ailleurs un peu plus loin
    const y = Math.min(dy, -d * (c.guet ? 0.2 : c.recul ? 0.18 : 0.3))
    const plan: Plan = this.r.plan ?? { oeil, cible, fov, pas: 0.4 }
    plan.oeil = oeil
    plan.cible = [cible[0], oeil[1] + y, cible[2]]
    plan.fov = fov
    plan.face = [cible[0], cible[2]]
    this.r.plan = plan
  }
  /** à chaque image, avant que la caméra ne se place */
  image(b: BattleState | null, dt: number, ou: Ou): void {
    const r = this.r
    if (this.fini >= 0) this.fini += dt
    if (this.fantome && r.vole > 0.34) this.fantome = null
    if (!this.tient) return
    if (r.mode !== 'pied') return this.lacher()
    this.examen += dt
    if (b && this.examen > 0.25) {
      const q = b.secteurs[this.front] ?? b.secteurs[0]
      this.vu = lire(b, this.front, ou, this.vu.chef)
      this.vide = q.breche || this.vu.dedans ? 0 : this.vide + this.examen
      const m = this.juger(b, this.moment)
      if (m !== this.moment) this.passer(m)
      else if (!this.route) {
        this.changer()
        this.veiller(this.examen)
        this.rallier(this.examen)
      }
      this.examen = 0
    }
    if (this.route) {
      const [x, , z] = duFront(this.angle, ...this.cadre!.chef, 0)
      const loin = Math.hypot(r.px - x, r.pz - z) > 5
      // arrêté en chemin, ce peut être le temps d'un fondu ; au-delà, une brèche a refait la ronde sous ses pas ou coupé
      // sa route : il repart, et s'il n'y a plus de passage l'œil y va d'un trait. Le joueur, lui, l'arrête par `prise`.
      this.halte = r.enMarche || !loin ? 0 : this.halte + dt
      this.course += dt
      // les brèches l'obligent au tour de la ville : pendant ce temps on ne verrait rien de ce que l'on a demandé
      if (b && loin && this.course > 9) return this.prendre(b, ou, true, this.front)
      if (this.halte > 0.8) {
        this.halte = 0
        if (!b) return this.lacher()
        if (this.relances++ > 1) return this.prendre(b, ou, true, this.front)
        this.cadre = this.choisir(this.moment, false)
        return r.aller(this.but(this.cadre), true, true)
      }
      if (loin || r.enMarche || r.repos < 1) return
      this.route = false
      this.viser(0)
      this.poser()
      return r.voler()
    }
    this.t = Math.min(1, this.t + dt / 2.2)
    this.viser(dt)
    this.poser()
  }
  private glisser(c: Cadre): void {
    this.de = this.oeil()
    this.t = 0
    this.cadre = c
  }
  /** l'assaut change de visage : l'œil change de place, et le chef le rejoint par l'échelle et la ronde */
  private passer(m: Moment): void {
    this.moment = m
    if (m === 'fond') this.point = this.auFond(this.vu.u, this.vu.v)
    const c = this.choisir(m)
    const [de, a] = [this.cadre!, c]
    this.glisser(c)
    this.gene = 0
    if (de.guet !== a.guet || Math.hypot(de.chef[0] - a.chef[0], de.chef[1] - a.chef[1]) > 2) this.r.aller(this.but(c), true, false)
    if (!this.route) this.viser(0)
  }
  /** au fond de la ville, une autre bande fait plus de mal : l'œil y va, d'un vol */
  private changer(): void {
    if (this.moment !== 'fond' || !this.vu.n) return
    const p = this.auFond(this.vu.u, this.vu.v)
    const [a, b] = [plat(p[0], p[1]), plat(this.point[0], this.point[1])]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 8) return
    this.point = p
    this.glisser(this.choisir('fond'))
    this.gene = 0
  }
  /** écarté de sa place par un pan qui tombe, il y revient : la vue l'attend là */
  private rallier(dt: number): void {
    const [r, c] = [this.r, this.cadre!]
    const [x, , z] = duFront(this.angle, ...c.chef, 0)
    this.ecart = c.guet || r.enMarche || Math.hypot(r.px - x, r.pz - z) < 2.5 ? Math.min(0, this.ecart + dt) : this.ecart + dt
    if (this.ecart < 0.7) return
    this.ecart = -5
    r.aller(this.but(c), true, false)
  }
  /** une maison qui s'élève, une branche : si la vue reste bouchée, on se déplace */
  private veiller(dt: number): void {
    const g = this.gener(this.cadre!, this.point)
    this.gene = g > 0.45 ? this.gene + dt : 0
    if (this.gene < 1.5) return
    this.gene = -6
    const c = this.choisir(this.moment, !!this.cadre!.guet)
    if (this.gener(c, this.point) < g - 0.25) {
      this.glisser(c)
      this.r.aller(this.but(c), true, false)
    }
  }
}
