import type { Fighter } from '../game/types'
import { borne, lisse, mix, type M4 } from './maths'
import type { Boite } from './morceaux'
import { R_MUR } from './terrain'
import type { Vies, Vivant } from './vies'

/*
 * ═══════════════════════════ LES JAUGES DE VIE ═══════════════════════════
 *
 * Une barre fine au-dessus de chaque casque : bleue pour les nôtres, rouge pour l'ennemi,
 * vert d'eau pour un allié, or pour un héros ou un champion. Elle lit la vie que l'œil a
 * vu perdre (voir vies.ts), jamais celle que le moteur a déjà décomptée.
 *
 * Elle sait se taire. Un homme indemne que personne ne touche n'a qu'un point ; ce point
 * s'étire en barre dès qu'il est aux prises, et s'efface quand il tombe. De loin, où vingt
 * barres ne feraient qu'une tache, chaque troupe n'en a qu'une, avec son compte d'hommes ;
 * en approchant, les barres de ses hommes en sortent une à une, sans saut. Trop serrées,
 * elles s'étagent ; au-delà de trois étages, les plus lointaines cèdent la place.
 *
 * Tout tient en UN dessin d'exemplaires, posé en dernier sur l'écran lui-même : une image
 * calculée en petit garde des jauges nettes. Aucun objet n'est créé d'une image à l'autre.
 */

// ── Le réglage du joueur ──────────────────────────────────────────────────────
export const MONTRES = { toutes: 'Jauges : toutes', blesses: 'Jauges : blessés seulement', aucune: 'Jauges : aucune' } as const
export type Montre = keyof typeof MONTRES
const CLE = 'palladion-jauges'
export const MONTRE_DEFAUT: Montre = 'toutes'
let choix: Montre | null = null
export function jaugesChoisies(): Montre {
  if (choix) return choix
  try {
    const q = localStorage.getItem(CLE)
    choix = q && q in MONTRES ? (q as Montre) : MONTRE_DEFAUT
  } catch {
    choix = MONTRE_DEFAUT
  }
  return choix
}
/** retenu d'une visite à l'autre ; la cité et l'expédition le lisent toutes deux à l'image suivante */
export function choisirJauges(q: Montre): void {
  choix = q
  try {
    localStorage.setItem(CLE, q)
  } catch {
    // navigation privée : le choix vaut pour cette visite
  }
}

// ── Les mesures, en pixels de l'interface sauf mention contraire ──────────────
/** un homme debout, en mètres (les soldats du jeu sont petits), et le vide entre son casque et sa jauge */
const HOMME = 1.3
const VIDE = 0.12
/** à l'écran, un homme plus petit que le premier se compte dans sa troupe ; plus grand que le second, il a sa barre à lui */
const PLI = [12, 15] as const
/** un écran d'ordinateur a trois fois moins de points par pixel d'interface : on y déplie plus tard, et plus épais */
const GROSSIER = { pli: 1.35, h: 0.9 }
/** largeur d'une barre, en mètres, et ses bornes à l'écran */
const LARGE = { homme: 0.62, chef: 0.95, char: 1.5, belier: 1.9, ouvrage: 3.2 }
const [ETROITE, AMPLE] = [11, 27]
/** derrière le chef, on n'en montre qu'autant : les plus proches */
export const PRES_DU_CHEF = 16
/** étages permis quand on se serre */
const ETAGES = 3
/** la pastille d'une troupe : sa hauteur, son signe, un chiffre, sa barre */
const TROUPE = { h: 13, signe: 10, chiffre: 5.6, barre: 28 }
const OUVRAGE = { h: 5.4, min: 34, max: 62 }
/** trois éclats par seconde au plus, tous ensemble : au-delà, un écran qui clignote peut faire mal */
export const ENTRE_ECLATS = 1 / 3
const ECLAT = 0.2
/** aux prises, on le reste un moment après le dernier coup */
const PRISES = 5
/** le mort garde sa jauge le temps que la traîne fonde */
const DEUIL = 0.45

/** les teintes, telles que l'écran les montre : lisibles sur la neige, le sable et la nuit, toujours sur leur fond sombre */
export const TEINTES = { nous: [0.36, 0.7, 1], eux: [1, 0.34, 0.22], allie: [0.36, 0.9, 0.74], or: [1, 0.79, 0.27], creme: [0.97, 0.93, 0.84] } as const

const BARRE = 0
/** la barre d'un héros porte un filet à la couleur de son camp */
const BARRE_NOUS = 1
const BARRE_EUX = 2
const PASTILLE = 3
const SIGNE = 4

/** les signes de la planche : dix chiffres, puis un dessin par arme */
const SIGNES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'lancier', 'hoplite', 'archer', 'frondeur', 'peltaste', 'pillard', 'guerrier', 'mercenaire', 'belier', 'char', 'coeur', 'mur'] as const
const COLONNES = 8
const LIGNES = 3
const CASE = 64
const signe = (k: string): number => SIGNES.indexOf(k as (typeof SIGNES)[number])
const COEUR = signe('coeur')

/** ce que la scène met à la disposition des jauges */
export interface Source {
  vivants(): Iterable<Vivant>
  /** la vie que l'on voit aux hommes, et celle des pans de mur et des ouvrages */
  vies: Pick<Vies, 'vue' | 'traine' | 'touche'>
  viesOuvrages: Pick<Vies, 'vue' | 'traine' | 'touche'>
  /** le même homme, tel que le moteur de bataille le compte */
  qui(id: string): Fighter | undefined
}

/** une jauge, d'une image à l'autre */
export interface Jauge {
  id: string
  genre: 'homme' | 'ouvrage'
  f: Fighter | undefined
  x: number
  y: number
  z: number
  haut: number
  /** où elle s'accroche à l'écran, combien y mesure un mètre, et à quelle distance */
  sx: number
  sy: number
  pm: number
  dist: number
  dehors: boolean
  cache: boolean
  part: number
  traine: number
  touche: number
  eclat: number
  poids: number
  teinte: readonly number[]
  forme: number
  large: number
  /** héros, champion, bélier, char : jamais fondu dans une troupe */
  seul: boolean
  chef: boolean
  /** de 0, fondue dans la jauge de sa troupe, à 1 */
  depli: number
  /** d'un point à une barre, et son opacité */
  ouvert: number
  a: number
  /** ce qu'elle veut cette image-ci */
  veut: number
  ouvre: number
  prio: number
  etage: number
  leve: number
  mort: number
  front: number
  troupe: Troupe | null
  vu: number
  neuf: boolean
  montre: boolean
  signe: number
  /** où on l'a dessinée */
  dx: number
  dy: number
  dl: number
}
/** ceux d'un même camp et d'une même arme, devant le même mur */
export interface Troupe {
  cle: string
  camp: 'attaque' | 'defense'
  type: string
  teinte: readonly number[]
  x: number
  y: number
  z: number
  /** sommes de cette image : le poids de ceux qui sont fondus en elle, leur place, leur vie, et celle qu'ils avaient tous */
  s: number
  k: number
  sx: number
  sy: number
  sz: number
  /** les mêmes sommes, pour ceux qui sont devant leur mur ; où est ce mur, et si la pastille s'y tient */
  fk: number
  fx: number
  fy: number
  fz: number
  mx: number
  mz: number
  mur: boolean
  /** combien d'entre eux ne sont pas derrière un mur */
  vus: number
  debout: number
  vie: number
  traine: number
  total: number
  prises: boolean
  /** place à l'écran, là où elle est dessinée, sa largeur et son opacité */
  px: number
  py: number
  l: number
  nb: number
  part: number
  /** sa barre ne se déplie que si la troupe est aux prises ou entamée */
  ouvert: number
  a: number
  leve: number
  etage: number
  dehors: boolean
  neuf: boolean
}

/** les étages, dans l'ordre où on les essaie : vers le haut, ou un coup en haut, un coup en bas */
const cran = (k: number, deux: boolean): number => (!deux ? k : k & 1 ? (k + 1) / 2 : -k / 2)
const parPrio = (a: Jauge, b: Jauge): number => b.prio - a.prio
const PLACES = 12
/**
 * La pastille se tient devant le mur que la troupe attaque ou garde, avec ceux qui y sont ;
 * et s'il n'y a presque plus personne là, sur le gros des hommes. Jamais au milieu de gens
 * épars : ce serait en pleine ville. Au-delà de ces mètres, on ne pèse plus guère.
 */
const GROS = 7
const DEVANT = 16
const proche = (d2: number, r: number): number => 1 / (1 + (d2 / (r * r)) ** 2)

export class Barres {
  // ── ce que la scène dit à chaque image ──
  dt = 0
  /** la fenêtre, en pixels de l'interface, et ce que son bandeau en couvre en haut */
  l = 780
  h = 360
  marge = 0
  pied = false
  /** se bat-on ? Sinon tout s'efface */
  actif = false
  nuit = 0
  nous: 'attaque' | 'defense' = 'defense'
  secteurs: readonly { angle: number }[] = []

  /** les exemplaires : place et taille, valeurs, teinte et forme */
  d = new Float32Array(PLACES * 128)
  n = 0
  private tenus = new Map<string, Jauge>()
  private troupes = new Map<string, Troupe>()
  private file: Jauge[] = []
  /** les rectangles déjà pris à l'écran */
  private pris = new Float32Array(4 * 256)
  private nbPris = 0
  private image = 0
  private temps = 0
  /** l'écran a-t-il de gros points ? On l'apprend au premier dessin */
  private grossier = false
  private eclatA = -1
  private boite: Boite = [0, 0, 0, 0, 0, 0]
  private vp: M4 = new Float32Array(16)

  private vao: WebGLVertexArrayObject | null = null
  private vbo: WebGLBuffer | null = null
  private planche: WebGLTexture | null = null

  constructor(private gl: WebGL2RenderingContext | null, readonly source: Source) {
    if (gl) this.brancher(gl)
  }

  // ═══ ce que la scène annonce ═══════════════════════════════════════════════
  /** un pan de mur ou un ouvrage, à redire à chaque image : `y`, là où poser sa jauge */
  ouvrage(id: string, x: number, y: number, z: number, ami: boolean, montre: boolean, dessin = ''): void {
    let t = this.tenus.get(id)
    if (!t) {
      if (!montre) return
      t = this.naitre(id, 'ouvrage')
      t.large = LARGE.ouvrage
      t.seul = true
      t.signe = signe(dessin)
    }
    t.teinte = ami ? TEINTES.nous : TEINTES.eux
    t.x = x
    t.y = y
    t.z = z
    t.montre = montre
    t.vu = this.image + 1
  }

  private naitre(id: string, genre: Jauge['genre']): Jauge {
    const t: Jauge = { id, genre, f: undefined, x: 0, y: 0, z: 0, haut: 0, sx: 0, sy: 0, pm: 1, dist: 0, dehors: true, cache: false, part: 1, traine: 1, touche: Infinity, eclat: 0, poids: 1, teinte: TEINTES.eux, forme: BARRE, large: LARGE.homme, seul: false, chef: false, depli: 1, ouvert: 0, a: 0, veut: 0, ouvre: 0, prio: 0, etage: 0, leve: 0, mort: 0, front: -1, troupe: null, vu: 0, neuf: true, montre: true, signe: -1, dx: 0, dy: 0, dl: 0 }
    this.tenus.set(id, t)
    return t
  }

  // ═══ composer l'image ══════════════════════════════════════════════════════
  /** range dans `d` tout ce qu'il y a à dessiner, vu d'ici ; rend combien. `cache` : cette boîte est-elle derrière un mur ? */
  composer(vp: M4, fov: number, cache: (b: Boite) => boolean): number {
    this.n = 0
    this.image++
    this.temps += this.dt
    if (!this.actif && !this.tenus.size) return 0
    this.vp = vp
    this.nbPris = 0
    const montre = jaugesChoisies()
    const foyer = this.h / 2 / Math.tan(fov / 2)
    this.relever(foyer, cache)
    this.oublier()
    this.batirOuvrages(montre, foyer)
    this.rassembler(montre)
    this.etager(montre)
    return this.n
  }

  private situer(t: Jauge, foyer: number): void {
    const m = this.vp
    const y = t.y + t.haut + VIDE
    const w = m[3] * t.x + m[7] * y + m[11] * t.z + m[15]
    t.dist = w
    if (w < 0.4) {
      t.dehors = true
      return
    }
    t.sx = (((m[0] * t.x + m[4] * y + m[8] * t.z + m[12]) / w) * 0.5 + 0.5) * this.l
    t.sy = (0.5 - ((m[1] * t.x + m[5] * y + m[9] * t.z + m[13]) / w) * 0.5) * this.h
    t.pm = foyer / w
    t.dehors = t.sx < -16 || t.sx > this.l + 16 || t.sy < -8 || t.sy > this.h + 8
  }

  private lire(t: Jauge, v: Source['vies']): void {
    t.part = v.vue(t.id)
    t.traine = Math.max(t.part, v.traine(t.id))
    const q = v.touche(t.id)
    t.eclat = Math.max(0, t.eclat - this.dt / ECLAT)
    if (q < t.touche && q < 0.15 && this.temps - this.eclatA >= ENTRE_ECLATS) {
      t.eclat = 1
      this.eclatA = this.temps
    }
    t.touche = q
  }

  /** devant quel mur se bat-il ? L'assaillant le sait ; le défenseur, c'est celui dont il est le plus près */
  private frontDe(t: Jauge, f: Fighter | undefined): number {
    if (f?.secteur !== undefined) return f.secteur
    let mieux = 0
    let c = -2
    const r = Math.hypot(t.x, t.z) || 1
    for (let i = 0; i < this.secteurs.length; i++) {
      const a = this.secteurs[i].angle
      const q = (t.x * Math.cos(a) + t.z * Math.sin(a)) / r
      if (q > c) {
        c = q
        mieux = i
      }
    }
    return mieux
  }
  private enroler(t: Jauge, camp: Troupe['camp'], type: string): void {
    const front = this.frontDe(t, t.f)
    if (front === t.front) return
    t.front = front
    const cle = `${camp}/${t.f?.allie ? 'allie/' : ''}${type}/${front}`
    let g = this.troupes.get(cle)
    const a = this.secteurs[front]?.angle ?? 0
    const [mx, mz] = [Math.cos(a) * R_MUR, Math.sin(a) * R_MUR]
    if (!g) this.troupes.set(cle, (g = { cle, camp, type, teinte: t.teinte, x: mx, y: 1, z: mz, s: 0, k: 0, sx: 0, sy: 0, sz: 0, fk: 0, fx: 0, fy: 0, fz: 0, mx, mz, mur: true, vus: 0, debout: 0, vie: 0, traine: 0, total: 0, prises: false, px: 0, py: 0, l: 0, nb: 0, part: 1, ouvert: 0, a: 0, leve: 0, etage: 0, dehors: true, neuf: true }))
    t.troupe = g
  }

  /** chaque homme : où il est à l'écran, ce qu'il a de vie, et ce qu'il apporte à sa troupe */
  private relever(foyer: number, cache: (b: Boite) => boolean): void {
    const { source, dt, image } = this
    // une troupe à un seul homme n'en est plus une : son compte date de l'image d'avant
    for (const g of this.troupes.values()) {
      g.nb = g.debout
      g.s = g.k = g.vus = g.fk = g.fx = g.fy = g.fz = g.sx = g.sy = g.sz = g.vie = g.traine = g.total = g.debout = 0
      g.prises = false
    }
    const vite = 1 - Math.exp(-dt * 7)
    const pli = this.grossier ? GROSSIER.pli : 1
    let i = 0
    for (const v of source.vivants()) {
      i++
      let t = this.tenus.get(v.id)
      if (!t) {
        t = this.naitre(v.id, 'homme')
        const ami = v.camp === this.nous
        t.f = source.qui(v.id)
        t.chef = !!v.heros
        t.teinte = t.chef ? TEINTES.or : !ami ? TEINTES.eux : t.f?.allie ? TEINTES.allie : TEINTES.nous
        t.forme = t.chef ? (ami ? BARRE_NOUS : BARRE_EUX) : BARRE
        t.seul = t.chef || v.type === 'belier' || v.type === 'char'
        t.large = t.chef ? LARGE.chef : v.type === 'belier' ? LARGE.belier : v.type === 'char' ? LARGE.char : LARGE.homme
      }
      t.vu = image
      const f = (t.f = source.qui(v.id) ?? t.f)
      t.poids = f?.maxHp || 1
      if (v.mort) t.mort += dt
      else {
        t.mort = 0
        t.x = v.x
        t.y = v.y
        t.z = v.z
        t.haut = v.haut
      }
      this.lire(t, source.vies)
      this.situer(t, foyer)
      if (t.seul) t.depli = 1
      else {
        if (!t.troupe || (image + i) % 32 === 0) this.enroler(t, v.camp, v.type)
        const but = t.troupe!.nb === 1 ? 1 : t.dist < 0.4 ? t.depli : lisse(PLI[0] * pli, PLI[1] * pli, HOMME * t.pm)
        t.depli = t.neuf ? but : t.depli + (but - t.depli) * vite
        if (Math.abs(but - t.depli) < 0.004) t.depli = but
      }
      // un mur ne se dresse pas d'une image à l'autre : on ne l'interroge que tour à tour
      if (t.neuf || (image + i) % 3 === 0) {
        const { boite: b } = this
        b[0] = t.x - 0.12
        b[1] = t.y + t.haut - 0.3
        b[2] = t.z - 0.12
        b[3] = t.x + 0.12
        b[4] = t.y + t.haut
        b[5] = t.z + 0.12
        t.cache = !t.dehors && cache(b)
      }
      const g = t.troupe
      if (!g) continue
      const plie = 1 - t.depli
      if (t.mort > 0) {
        g.total += t.poids * plie
        continue
      }
      g.debout++
      g.s += plie
      if (!t.cache) g.vus += plie
      const m = plie * proche((t.x - g.mx) ** 2 + (t.z - g.mz) ** 2, DEVANT)
      g.fk += m
      g.fx += t.x * m
      g.fy += (t.y + t.haut) * m
      g.fz += t.z * m
      const k = plie * proche((t.x - g.x) ** 2 + (t.z - g.z) ** 2, GROS)
      g.k += k
      g.sx += t.x * k
      g.sy += (t.y + t.haut) * k
      g.sz += t.z * k
      g.vie += t.part * t.poids * plie
      g.traine += t.traine * t.poids * plie
      g.total += t.poids * plie
      if (plie > 0.5 && this.auxPrises(t)) g.prises = true
    }
  }
  private auxPrises(t: Jauge): boolean {
    // dans la mêlée, mais face à quelqu'un : qui cherche encore un adversaire n'est pas aux prises
    return (t.f?.etat === 'melee' && !!t.f.cibleId) || t.touche < PRISES
  }
  /** qui a quitté la scène s'efface, puis on l'oublie */
  private oublier(): void {
    for (const [id, t] of this.tenus) if (t.vu !== this.image && t.a < 0.02) this.tenus.delete(id)
    if (!this.tenus.size) this.troupes.clear()
  }

  // ── les ouvrages et les pans de mur ──
  private batirOuvrages(montre: Montre, foyer: number): void {
    for (const t of this.tenus.values()) {
      if (t.genre !== 'ouvrage') continue
      const la = t.vu === this.image
      if (la) this.lire(t, this.source.viesOuvrages)
      this.situer(t, foyer)
      // la jauge d'un haut mur vu de son pied se retient sous le bandeau, au lieu de sortir de l'image
      const bas = this.marge + 9
      const sort = t.dist < 0.4 || t.sx < 0 || t.sx > this.l || t.sy > this.h || t.sy < bas - this.h * 0.7
      const veut = la && this.actif && t.montre && !sort && montre !== 'aucune' && t.part > 0.001 ? 1 : 0
      t.a = this.vers(t.a, veut, t.part > 0.001 ? 7 : 2.5)
      if (t.a < 0.02 || t.dist < 0.4) continue
      const l = borne(t.large * t.pm, OUVRAGE.min, OUVRAGE.max)
      const y = Math.max(bas, t.sy)
      t.dx = t.sx
      t.dy = y
      t.dl = l
      // un pan de mur, le cœur de la place : la même pastille que les troupes, son signe devant
      const plus = t.signe >= 0 ? TROUPE.signe + 3 : 0
      this.prendre(t.sx, y, l + plus + 8, plus ? TROUPE.h : OUVRAGE.h + 3)
      if (plus) {
        this.ecrire(t.sx, y, l + plus + 7, TROUPE.h, 0, 0, 0, t.a, TEINTES.creme, PASTILLE)
        this.ecrire(t.sx - l / 2 - 1.5, y, TROUPE.signe, TROUPE.signe, t.signe, 0, 0, t.a, t.signe === COEUR ? TEINTES.or : TEINTES.creme, SIGNE)
      }
      this.ecrire(t.sx + plus / 2, y, l, OUVRAGE.h, this.mince(t.part), t.traine, t.eclat, t.a, t.teinte, BARRE)
    }
  }

  // ── les troupes, vues de loin ──
  private rassembler(montre: Montre): void {
    const { dt } = this
    const m = this.vp
    for (const g of this.troupes.values()) {
      g.nb = Math.round(g.s)
      const indemne = g.total <= 0 || g.vie / g.total > 0.995
      let veut = this.actif && montre !== 'aucune' && g.nb >= 2 ? lisse(0.8, 2, g.s) : 0
      if (montre === 'blesses' && indemne && !g.prises) veut = 0
      if (g.s > 0.05) {
        const k = g.neuf ? 1 : 1 - Math.exp(-dt * 3.5)
        g.mur = g.fk > (g.mur ? 0.1 : 0.22) * g.s
        g.x += ((g.mur ? g.fx / g.fk : g.sx / g.k) - g.x) * k
        g.y += ((g.mur ? g.fy / g.fk : g.sy / g.k) - g.y) * k
        g.z += ((g.mur ? g.fz / g.fk : g.sz / g.k) - g.z) * k
        g.neuf = false
        g.part = g.vie / Math.max(1, g.total)
      } else if (g.debout === 0) g.part = 0
      const y = g.y + 0.6
      const w = m[3] * g.x + m[7] * y + m[11] * g.z + m[15]
      if (w > 0.4) {
        g.px = (((m[0] * g.x + m[4] * y + m[8] * g.z + m[12]) / w) * 0.5 + 0.5) * this.l
        g.py = (0.5 - ((m[1] * g.x + m[5] * y + m[9] * g.z + m[13]) / w) * 0.5) * this.h
      }
      g.dehors = w <= 0.4 || g.px < 20 || g.px > this.l - 20 || g.py < this.marge + 4 || g.py > this.h - 4
      if (g.dehors || g.vus < 0.12 * g.s) veut = 0
      const nait = g.a === 0
      g.a = this.vers(g.a, veut, 7)
      const but = indemne && !g.prises ? 0 : 1
      g.ouvert = g.a < 0.02 ? but : this.vers(g.ouvert, but, 7)
      g.l = 3 + TROUPE.signe + 2 + TROUPE.chiffre * (g.nb > 9 ? 2 : 1) + 3 + (TROUPE.barre + 2) * g.ouvert
      if (g.a < 0.02) {
        g.a = 0
        continue
      }
      g.etage = this.loger(g.px, g.py, g.l, TROUPE.h + 1, g.etage, 15, true)
      const leve = cran(Math.max(0, g.etage), true) * (TROUPE.h + 2)
      // elle naît à sa place ; ensuite seulement, elle s'y déplace
      g.leve = nait ? leve : this.vers(g.leve, leve, 8)
      this.inscrire(g)
    }
  }
  private inscrire(g: Troupe): void {
    const { h } = TROUPE
    const y = g.py - g.leve
    let x = g.px - g.l / 2
    this.ecrire(g.px, y, g.l, h, 0, 0, 0, g.a, TEINTES.creme, PASTILLE)
    x += 3 + TROUPE.signe / 2
    const s = signe(g.type)
    if (s >= 0) this.ecrire(x, y, TROUPE.signe, TROUPE.signe, s, 0, 0, g.a, g.teinte, SIGNE)
    x += TROUPE.signe / 2 + 2 + TROUPE.chiffre / 2
    if (g.nb > 9) {
      this.ecrire(x, y, 9.5, 9.5, Math.floor(g.nb / 10) % 10, 0, 0, g.a, TEINTES.creme, SIGNE)
      x += TROUPE.chiffre
    }
    this.ecrire(x, y, 9.5, 9.5, g.nb % 10, 0, 0, g.a, TEINTES.creme, SIGNE)
    if (g.ouvert < 0.1) return
    const l = TROUPE.barre * g.ouvert
    x += TROUPE.chiffre / 2 + 2.5 + l / 2
    this.ecrire(x, y, l, 4.6, this.mince(g.part), Math.max(g.part, g.total > 0 ? g.traine / g.total : 0), 0, g.a, g.teinte, BARRE)
  }

  // ── les hommes, de près ──
  private etager(montre: Montre): void {
    const { file, image } = this
    file.length = 0
    for (const t of this.tenus.values()) {
      if (t.genre !== 'homme') continue
      const blesse = t.part < 0.995 || t.traine > t.part + 0.01
      const prises = this.auxPrises(t)
      t.ouvre = blesse || prises || t.seul ? 1 : 0
      t.veut = !this.actif || t.vu !== image || montre === 'aucune' || t.dehors || t.cache || t.mort > DEUIL ? 0 : montre === 'blesses' ? (blesse || t.touche < PRISES ? 1 : 0) : 1
      if (t.neuf) t.ouvert = t.ouvre
      t.neuf = false
      if (t.veut === 0 && t.a < 0.02) {
        t.a = 0
        t.etage = -1
        continue
      }
      // qui a déjà sa place la garde : sinon deux voisins se la disputeraient à chaque image
      t.prio = (t.chef ? 400 : 0) + (t.etage >= 0 ? 2.5 : 0) - t.dist + (t.ouvre ? 6 : 0)
      file.push(t)
    }
    file.sort(parPrio)
    let reste = this.pied ? PRES_DU_CHEF : 1e9
    for (let i = 0; i < file.length; i++) {
      const t = file[i]
      const g = t.troupe
      const h = this.epais(t)
      const l = borne(t.large * t.pm, t.seul ? 18 : ETROITE, t.seul ? 44 : AMPLE)
      t.ouvert = this.vers(t.ouvert, t.ouvre, 9)
      t.dl = mix(h, l, t.ouvert) * (0.45 + 0.55 * t.depli)
      const k = g && !g.dehors ? t.depli : 1
      t.dx = mix(g ? g.px : t.sx, t.sx, k)
      const y = mix(g ? g.py - g.leve : t.sy, t.sy, k)
      let veut = t.veut
      if (veut > 0 && reste-- <= 0) veut = 0
      if (veut > 0) {
        // une barre s'étage ; un point qui ne trouve pas sa place s'efface, il ne dit rien d'urgent
        t.etage = this.loger(t.dx, y, t.dl + 1, h + 1, t.etage, t.ouvre || t.seul ? ETAGES : 1)
        if (t.etage < 0) veut = 0
      }
      const leve = Math.max(0, t.etage) * (h + 1.2)
      t.leve = t.a === 0 ? leve : this.vers(t.leve, leve, 10)
      t.dy = y - h / 2 - t.leve
      t.a = this.vers(t.a, veut, t.mort > 0 ? 4 : 8)
    }
    // les plus proches en dernier : ils passent devant
    for (let i = file.length - 1; i >= 0; i--) {
      const t = file[i]
      const a = t.a * lisse(0, 0.7, t.depli) * (0.8 + 0.2 * t.ouvert)
      if (a < 0.02) continue
      // une vie entière se dit d'un trait plus fin : ce sont les blessés que l'œil doit trouver
      const h = this.epais(t) * (t.chef ? 1 : 1 - 0.24 * t.ouvert * lisse(0.96, 1, t.traine))
      this.ecrire(t.dx, t.dy, t.dl, h, this.mince(t.part), t.traine, t.eclat, a, t.teinte, t.forme)
    }
  }

  // ── les outils ──
  private epais(t: Jauge): number {
    return borne(2.7 + 0.034 * t.pm, 3.3, 4.6) + (t.chef ? 1 : 0) + (this.grossier ? GROSSIER.h : 0)
  }
  private vers(a: number, b: number, k: number): number {
    const v = a + (b - a) * (1 - Math.exp(-this.dt * k))
    return Math.abs(b - v) < 0.004 ? b : v
  }
  /** un homme debout a toujours un peu de couleur dans sa jauge : vide, elle dirait qu'il est mort */
  private mince(p: number): number {
    return p <= 0.001 ? 0 : Math.max(0.07, p)
  }
  private prendre(x: number, y: number, l: number, h: number): void {
    if (this.nbPris * 4 + 4 > this.pris.length) return
    const i = this.nbPris++ * 4
    this.pris[i] = x
    this.pris[i + 1] = y
    this.pris[i + 2] = l / 2
    this.pris[i + 3] = h / 2
  }
  private libre(x: number, y: number, l: number, h: number): boolean {
    const p = this.pris
    for (let i = 0; i < this.nbPris * 4; i += 4) if (Math.abs(p[i] - x) < p[i + 2] + l && Math.abs(p[i + 1] - y) < p[i + 3] + h) return false
    return true
  }
  /** l'étage où elle tient sans en couvrir une autre, celui d'avant d'abord ; -1 s'il n'y en a pas. `deux` : elle peut aussi descendre */
  private loger(x: number, y: number, l: number, h: number, avant: number, etages: number, deux = false): number {
    for (let k = avant >= 0 && avant < etages ? -1 : 0; k < etages; k++) {
      const e = k < 0 ? avant : k
      const v = y - cran(e, deux) * (h + 1)
      if (!this.libre(x, v, l / 2, h / 2)) continue
      this.prendre(x, v, l, h)
      return e
    }
    return -1
  }
  private ecrire(x: number, y: number, l: number, h: number, a: number, b: number, c: number, o: number, t: readonly number[], forme: number): void {
    if ((this.n + 1) * PLACES > this.d.length) {
      const d = new Float32Array(this.d.length * 2)
      d.set(this.d)
      this.d = d
    }
    const { d } = this
    const i = this.n++ * PLACES
    d[i] = x
    d[i + 1] = y
    d[i + 2] = l
    d[i + 3] = h
    d[i + 4] = a
    d[i + 5] = b
    d[i + 6] = c
    d[i + 7] = o
    d[i + 8] = t[0]
    d[i + 9] = t[1]
    d[i + 10] = t[2]
    d[i + 11] = forme
  }

  // ═══ ce que l'on touche ════════════════════════════════════════════════════
  /** qui est sous ce point de l'écran : un homme (`id`), un ouvrage, ou une troupe (`troupe:…`) ; null, personne */
  designer(x: number, y: number): string | null {
    if (!this.actif) return null
    for (const g of this.troupes.values()) if (g.a > 0.5 && Math.abs(x - g.px) < g.l / 2 + 5 && Math.abs(y - g.py + g.leve) < 13) return `troupe:${g.cle}`
    let mieux: string | null = null
    let dm = 1
    for (const t of this.tenus.values()) {
      if (t.vu !== this.image || t.dehors || t.mort > 0 || t.cache || t.dist < 0.4) continue
      if (t.genre === 'ouvrage') {
        if (t.a > 0.5 && Math.abs(x - t.dx) < t.dl / 2 + 10 && Math.abs(y - t.dy) < 13) return t.id
        continue
      }
      // du casque aux pieds : le regard qui plonge raccourcit l'homme
      const pied = this.basDe(t)
      const v = borne(y, t.sy - 6, Math.max(t.sy, pied))
      const large = Math.max(11, 0.42 * t.pm)
      const e = Math.hypot(x - t.sx, y - v) / large
      if (e < dm) {
        dm = e
        mieux = t.id
      }
    }
    return mieux
  }
  private basDe(t: Jauge): number {
    const m = this.vp
    const w = m[3] * t.x + m[7] * t.y + m[11] * t.z + m[15]
    return w < 0.2 ? this.h : (0.5 - ((m[1] * t.x + m[5] * t.y + m[9] * t.z + m[13]) / w) * 0.5) * this.h
  }
  jauge(id: string): Jauge | undefined {
    return this.tenus.get(id)
  }
  troupe(cle: string): Troupe | undefined {
    return this.troupes.get(cle)
  }

  // ═══ la carte graphique ════════════════════════════════════════════════════
  private brancher(gl: WebGL2RenderingContext): void {
    this.vao = gl.createVertexArray()
    this.vbo = gl.createBuffer()
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, PLACES * 4, i * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    this.planche = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.planche)
    const c = peindrePlanche()
    if (c) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1))
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  /** un seul dessin, dans le tampon déjà branché ; `large` : sa largeur en vrais pixels */
  dessiner(p: { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }, large: number): void {
    const { gl, n } = this
    this.grossier = large < this.l * 1.5
    if (!gl || !n) return
    gl.useProgram(p.p)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.planche)
    gl.uniform1i(p.u.uSignes, 0)
    gl.uniform4f(p.u.uE, this.l, this.h, large / this.l, 1 - 0.2 * this.nuit)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo)
    gl.bufferData(gl.ARRAY_BUFFER, this.d, gl.DYNAMIC_DRAW, 0, n * PLACES)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    gl.disable(gl.BLEND)
  }
  detruire(): void {
    const { gl } = this
    if (!gl) return
    gl.deleteVertexArray(this.vao)
    gl.deleteBuffer(this.vbo)
    gl.deleteTexture(this.planche)
    this.gl = null
  }
}

// ── La planche des signes ─────────────────────────────────────────────────────
const cercle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
/** chaque signe sur une case de 24 : ce qui se remplit, puis ce qui se trace et son épaisseur ; de la famille de ceux de l'interface (Picto.tsx), en plus gras */
const DESSINS: Record<string, [plein: string, trait?: string, large?: number]> = {
  lancier: ['M20.8 3.2L18.6 11.2L15.4 8.6L12.8 5.4Z', 'M3.4 20.6L16.4 7.6', 2.6],
  hoplite: [cercle(12, 12, 10) + cercle(12, 12, 7.2) + cercle(12, 12, 3.4)],
  archer: ['M23 12L16.6 8L18.2 12L16.6 16Z', 'M8 2.4Q20.6 12 8 21.6ZM2 12H18', 2],
  frondeur: [cercle(17.4, 6.4, 3.8), 'M15 9.4Q12 17 5 21M18 10.4Q15 18 5 21', 1.9],
  peltaste: ['M4 7Q12 13 20 7Q21 20 12 21.4Q3 20 4 7Z'],
  pillard: ['M12.6 6.8C9 4.4 6 3.8 3 4.2C4.4 7.6 4.4 11 3 14.4C6 14.8 9 14 12.6 11.6Z', 'M14 2.6V22', 3],
  guerrier: ['M22.6 1.4L21.4 7.6L11.8 17.2L6.8 12.2L16.4 2.6Z', 'M4.4 11.4L12.6 19.6M7.8 16.2L3 21', 3],
  mercenaire: ['M6 12.6C6 8.2 9 5.8 13 5.8C17 5.8 19.6 8.4 19.6 12.2L15.4 12.6L17.6 16.6L14.4 22H9.4V17.2C7 16.6 6 15 6 12.6Z', 'M2.6 13.4C2.2 6 7 1.9 13 1.9C17 1.9 20 3.4 21.4 6.4', 2.9],
  belier: ['M2.4 9L12 3.4L21.6 9V11.4H2.4Z' + cercle(7, 19, 2.8) + cercle(17, 19, 2.8), 'M3 14.4H21', 3],
  char: [cercle(12, 12, 10.4) + cercle(12, 12, 7.6) + cercle(12, 12, 2.6), 'M12 4V20M4 12H20', 2],
  coeur: ['M12 1.4L15 8.6L22.8 9.2L16.9 14.2L18.7 21.8L12 17.7L5.3 21.8L7.1 14.2L1.2 9.2L9 8.6Z'],
  mur: ['M2 4H7V8H9.5V4H14.5V8H17V4H22V21H2Z'],
}
function peindrePlanche(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = COLONNES * CASE
  c.height = LIGNES * CASE
  const g = c.getContext('2d')
  if (!g) return null
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = g.strokeStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.font = `700 ${CASE * 0.98}px 'Segoe UI', Roboto, system-ui, sans-serif`
  SIGNES.forEach((s, i) => {
    const [x, y] = [(i % COLONNES) * CASE, Math.floor(i / COLONNES) * CASE]
    if (i < 10) return void g.fillText(s, x + CASE / 2, y + CASE * 0.85)
    const [plein, trait, large = 2] = DESSINS[s]
    g.save()
    // un rien de marge : le signe voisin ne doit pas baver
    g.translate(x + CASE * 0.06, y + CASE * 0.06)
    g.scale((CASE * 0.88) / 24, (CASE * 0.88) / 24)
    g.fill(new Path2D(plein), 'evenodd')
    if (trait) {
      g.lineWidth = large
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.stroke(new Path2D(trait))
    }
    g.restore()
  })
  return c
}

// ── Les deux petits programmes ────────────────────────────────────────────────
export const VS_BARRES = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aV; layout(location=2) in vec4 aC;
// la fenêtre en pixels de l'interface, combien de vrais pixels pour un des siens, et le jour qu'il fait
uniform vec4 uE;
out vec2 vP; flat out vec2 vD; flat out vec4 vV, vC;
void main(){
  vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  vD=aP.zw*.5*uE.z; vP=q*(vD+1.); vV=aV; vC=vec4(aC.rgb*uE.w,aC.a);
  vec2 p=(aP.xy*uE.z+vP)/(uE.xy*uE.z);
  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
}`
const FOND = '.055,.045,.04'
export const FS_BARRES = /* glsl */ `#version 300 es
precision highp float; in vec2 vP; flat in vec2 vD; flat in vec4 vV, vC; out vec4 o;
uniform sampler2D uSignes; uniform vec4 uE;
float pilule(vec2 p, vec2 d, float r){ vec2 q=abs(p)-d+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  // le signe se lit toujours, hors de tout embranchement : ses pentes restent justes
  vec2 c=vec2(mod(vV.x,${COLONNES}.),floor(vV.x/${COLONNES}.)), u=clamp(vP/vD*.5+.5,.01,.99);
  float s=texture(uSignes,(c+u)/vec2(${COLONNES}.,${LIGNES}.)).r;
  if(vC.a>3.5){ o=vec4(vC.rgb,s*vV.w); if(o.a<.004) discard; return; }
  float dehors=pilule(vP,vD,vD.y), bord=min(max(1.,.85*uE.z),max(0.,vD.y-.55*max(uE.z,1.)));
  if(vC.a>2.5){ o=vec4(${FOND},clamp(.5-dehors,0.,1.)*.74*vV.w); return; }
  vec2 d=vD-bord; float dedans=clamp(.5-pilule(vP,d,d.y),0.,1.), l=2.*d.x, x=vP.x+d.x;
  // la vie, puis la traîne claire de ce qu'on vient de perdre
  float plein=clamp(vV.x*l-x+.5,0.,1.), traine=clamp(vV.y*l-x+.5,0.,1.);
  vec3 vie=vC.rgb*(1.1-.3*smoothstep(-d.y,d.y,vP.y));
  vec3 k=mix(vec3(${FOND})+.05,vec3(.98,.9,.74),traine*.85);
  k=mix(k,vie,plein);
  k=mix(k,vec3(1.,.98,.92),vV.z*.8);
  // le filet d'un héros dit son camp
  vec3 cadre=vC.a>1.5?vec3(.86,.2,.13):vC.a>.5?vec3(.2,.5,.86):vec3(${FOND});
  k=mix(cadre,k,dedans);
  float a=clamp(.5-dehors,0.,1.)*mix(vC.a>.5?.95:.74,.96,dedans*max(plein,traine));
  o=vec4(k,a*vV.w);
}`
