import { alea } from '../components/map/alea'
import { ARMEMENT, postesArchers } from '../game/combat'
import { structureMax } from '../game/data'
import { HEROS } from '../game/heros'
import type { useGame } from '../game/store'
import type { BattleState, BuildingId, Coup, Fighter, HeroId, UnitId } from '../game/types'
import { enArmes, enChute, PAR_RADIAN } from './animation'
import { RONDE } from './cite'
import { hauteurVolee, planDeBataille, surPasserelle, type Enceinte, type Payes } from './cite/murs'
import { Chemins } from './chemins'
import { aLame, Carnet, DELAI, gesteContre, planter, salve, souffrance, type Ordre } from './coups'
import { Affrontement, allonge, ARME, Duels, IMPACT, vaillant, type Duelliste } from './duels'
import { garde, tenue, vetir } from './armurerie'
import { CAISSE, COMBAT, DEPOUILLES, ECHELLE, selonDistance } from './engins'
import type { Defense } from './defense'
import { File12 } from './file'
import { Front } from './front'
import { anonyme, identite, signer } from './individus'
import { hex } from './maillage'
import { borne, lisse, mix, type V3 } from './maths'
import * as T from './terrain'
import type { Divin } from './divin'
import { PAS_DE_RONDE, tourProche, type Homme, type Logis } from './releve'
import { cadence, foulee } from './travail'
import { Vies, type Vivant } from './vies'

type Etat = ReturnType<typeof useGame.getState>
// deux camps, deux couleurs, que l'on ne confond pas du haut du ciel : l'azur et le garance
export const BLEU = [0.17, 0.33, 0.6]
const ROUGE = [0.66, 0.13, 0.09]
const BRUN = [0.62, 0.23, 0.1]
const SANG = [0.5, 0.07, 0.09]
const OLIVE = [0.25, 0.44, 0.4]
/** une goutte, jamais une mare */
const GOUTTE = [0.3, 0.035, 0.03]
const NEUTRE = [1, 1, 1]
const TERRE = [0.62, 0.52, 0.38]
const PLATRE = [0.72, 0.68, 0.58]
const ETINCELLE = [2.2, 1.5, 0.6]
const BOIS = [0.5, 0.36, 0.2]
const FLAMME = [2.6, 1.15, 0.28]

/** les dépouilles restent où elles sont tombées ; au-delà de ce nombre, la terre reprend les plus anciennes */
const GISANTS = 48
/** qui tombe avec son mur se relève au bout de */
const RELEVE = 3.4
/** nul ne court plus vite, quoi qu'en dise le moteur ; un attelage, si */
const COURSE = 6.2
const GALOP = 12
/** ce que les jambes donnent d'élan ou de frein, en unités par seconde carrée */
const ELAN = 17
/** on ne pivote pas plus vite, en radians par seconde */
const VOLTE = 7
/** le pas de calcul le plus long : au-delà, l'image se découpe */
const TRANCHE = 0.034
const ENFOUI = 5
const TAU = Math.PI * 2

/** la place assiégée. Rien d'autre, dans ce fichier, ne sait qu'il s'agit de Palladion. */
export interface Lieu {
  cx: number
  cz: number
  /** rayon de l'enceinte, à l'axe du mur */
  rayon: number
  versMonde: (x: number, y: number) => [number, number]
  /** où posent les pieds, au niveau de rempart `n` */
  hauteur: (x: number, z: number, n: number) => number
  /** en dessous de cette cote, on se tient sur des fascines */
  gue: number
  plan: (n: number, tours: number, payes?: Payes) => Enceinte
  ronde: (n: number) => number
  /** l'angle de la porte, par où l'on sort */
  porte: number
  /** la garnison adverse n'est qu'une bande : ni casque ni cuirasse */
  brigands?: boolean
}
/** ce qui se joue là ; par défaut, l'assaut de la cité du joueur */
export interface Assaut {
  b: BattleState
  /** niveau du rempart, et tours */
  n: number
  tours: number
  /** le camp qui l'a emporté, s'il ne se déduit pas des morts */
  gagne?: 'attaque' | 'defense' | null
}
export const PALLADION: Lieu = {
  cx: 0,
  cz: 0,
  rayon: T.R_MUR,
  versMonde: T.versMonde,
  hauteur: (x, z, n) => Math.max(T.Y_DOUVE - 0.45, T.hauteur(x, z, n >= 3), surPasserelle(x, z)),
  gue: T.Y_DOUVE,
  plan: planDeBataille,
  ronde: (n) => RONDE[n],
  porte: 0,
}

/** ce qui dit si un corps tient debout à cet endroit */
interface Arrets {
  libre: (x: number, z: number, pieds: number) => boolean
}

/** ce que la scène met à disposition : ses files d'exemplaires et ses effets */
export interface Outillage {
  files: Record<string, File12>
  foudroyer: (x: number, z: number) => void
  /** les dieux et les héros, quand ils s'en mêlent : voir divin.ts */
  divin?: Pick<Divin, 'signaler' | 'benir'>
  gerbe: (x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number) => void
  /** l'horloge des shaders */
  temps: () => number
  /** le chef, s'il marche dans la mêlée : on s'écarte de lui */
  chef: () => { px: number; py: number; pz: number } | null
  /** à qui il parle */
  parle: () => string | null
  /** d'où l'on regarde : au loin, un homme se dessine plus simplement */
  oeil?: () => V3 | null
  /** ce qui arrête un corps à l'intérieur de l'enceinte */
  obstacles?: () => Arrets | null
  /** tours, scorpions et porte : voir defense.ts */
  defense?: Pick<Defense, 'depart' | 'belier' | 'passage' | 'payes'>
  /** où les hommes d'armes se tiennent en temps de paix : c'est là qu'ils rentrent */
  logis?: () => Logis
  /** un coup vient de porter, à l'écran, sur un pan (`pan:0`) ou un ouvrage (`bat:donjon`) : où, comment, et la part de sa vie qu'il coûte ; `bat:` tout court quand le moteur ne nomme pas ses coups */
  impact?: (sur: string, x: number, y: number, z: number, sorte: Coup['sorte'], part: number) => void
  /** ce qui craque et va tomber : on s'en écarte */
  perils?: () => readonly { x: number; z: number; r: number }[]
  /** ce point est-il sous les yeux du joueur ? Nul ne disparaît tant qu'on le regarde. */
  cadre?: (x: number, y: number, z: number) => boolean
}

/** ce que l'œil retient d'un combattant entre deux battements du moteur */
interface Suivi extends Duelliste {
  f: Fighter
  vu: number
  /** le modèle qui le dessine ; `modele`, lui, dit son métier */
  tenue: string
  teinte: number[]
  taille: number
  /** trajet en cours entre deux positions du moteur, et la place vraie qui en découle */
  ax: number
  az: number
  bx: number
  bz: number
  u: number
  fx: number
  fy: number
  mx: number
  mz: number
  /** où il veut aller, et le prochain pas pour y arriver ; `direct` si c'est le même */
  gx: number
  gz: number
  wx: number
  wz: number
  direct: boolean
  allure: number
  /** il a quitté sa place, et marche pour la rejoindre */
  va: boolean
  rival: Suivi | null
  /** place précédente, pour mesurer l'allure */
  px: number
  pz: number
  sol: number
  solX: number
  solZ: number
  vy: number
  but: number
  tourne: number
  v: number
  marche: number
  foulee: number
  /** chemin des roues, en unités */
  roule: number
  /** l'inclinaison de l'affût, en radians ; positive quand l'arrière est plus haut */
  pente: number
  /** de quel côté il marche, par rapport à là où il regarde */
  biais: number
  garde: number
  abri: number
  /** secondes pendant lesquelles il se couvre : une flèche vient */
  alerte: number
  cri: number
  /** l'arme brandie, de 0 à 1 */
  leve: number
  arme: boolean
  nh: number
  hp: number
  /** façon de tomber, et si le corps a touché terre */
  chute: number
  pose: boolean
  /** depuis quand la terre le reprend, ou -1 */
  enfoui: number
  /** ses armes ont roulé plus loin */
  nu: boolean
  /** l'angle de son échelle, son cycle et la hauteur où il en est */
  echelle: number | null
  cycle: number
  /** rang au créneau, pour les tireurs du rempart */
  creneau: number
  perche: boolean
  neuf: boolean
  /** poussées des voisins, remises à zéro à chaque pas */
  ex: number
  ez: number
  serreX: number
  serreZ: number
  /** ce qu'il vise, pour un tireur, et de combien il lève l'arc */
  mire: number | null
  hausse: number
  g: { p: V3; unite: UnitId; heros?: HeroId }
  /** le front où il tient son rang */
  front: string | null
  /** la colonne où il marche, et son numéro dedans */
  colonne: string | null
  numero: number
  /** le détour en cours, et le but pour lequel on l'a tracé */
  route: number[]
  /** pas de nouveau tracé avant cette image */
  guide: number
  rx: number
  rz: number
  /** un tronc, une borne : de combien il oblique, et pour combien de temps encore */
  devie: number
  devieT: number
  /** du chemin de ronde à la cour : points à suivre, et celui qu'il vise */
  descente: Pas[] | null
  /** temps depuis qu'il est tombé avec son pan de mur, ou -1 */
  culbute: number
  brise?: boolean
  /** l'assaut fini : il a repris sa place, ou il est entré, au loin, hors de vue */
  rendu: boolean
  parti: boolean
  /** la porte qui lui est échue, parmi celles du logis */
  seuil: number
  /** le pas de la porte franchi, il entre : distance parcourue */
  entre: number
  bloque: number
  /** au plus près de chez lui qu'il soit venu */
  pres: number
  /** le dernier tracé n'a rien donné : on n'en redemande pas un tout de suite */
  vain: boolean
  /** l'angle où il en est sur la ronde, et la tour où il va */
  ronde: number | null
  /** l'angle par où ce vainqueur quitte la place */
  exode: number | null
  tour: number | null
  /** il s'affaisse lentement : tout le monde le regarde */
  lent: boolean
  /** à quel point il souffre, de 0 à 3 ; les flèches qu'il porte, bit à bit ; l'instant où il lâchera la corde */
  mal: number
  fiches: number
  /** condamné, celui qui vient l'achever */
  bourreau: Suivi | null
  tir: number
  /** la pente du sol sous le corps : vers sa gauche, devant lui */
  px_: number
  pz_: number
  /** ce que les jauges lisent de lui */
  vivant: Vivant
}
/** un corps à terre, des pieds à la tête */
type Gisant = [x: number, z: number, x1: number, z1: number, y: number]
/** ce qui a roulé des mains d'un mort */
interface Tombe {
  k: string
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  lacet: number
  pente: number
  but: number
  t: number[]
  taille: number
  age: number
  sol: number
}
interface Colonne {
  /** du pan visé vers le large */
  ox: number
  oz: number
  ux: number
  uz: number
  /** distances du plus avancé et du dernier, et combien de numéros sont donnés */
  tete: number
  queue: number
  n: number
  crie: boolean
}
/** un point de la descente ; `volee` : on y va par les marches ; `echelle` : barreau par barreau */
interface Pas {
  p: V3
  volee?: number
  echelle?: boolean
}
interface Trait {
  /** le modèle qui vole, s'il n'est pas une flèche */
  piece?: string
  /** un trait enflammé */
  feu?: boolean
  /** qui l'a lancé */
  de?: string
  vu: number
  age: number
  dur: number
  p0: V3
  p1: V3
  fleche: number
  k: number
  /** qui l'attend, et la blessure que le moteur lui a comptée */
  cible?: string
  ordre?: Ordre<Duelliste>
  /** il a touché, ou il est tombé */
  fini?: boolean
}
interface Eclat {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  lacet: number
  roule: number
  k: number
  age: number
  bois?: boolean
}

/** la demi-largeur d'un affût et de son toit, pour que deux se croisent sans se toucher */
const VOIE = 0.88
/** secondes pendant lesquelles on reste sur le champ de bataille : on acclame, puis on rentre */
const EPILOGUE = { hors: 45, sous: 150 }
/** le rayon qu'on laisse à deux chefs aux prises */
const CERCLE = 3.1
/** d'aussi loin, le héros et le champion se reconnaissent et marchent l'un sur l'autre */
const DEFI = 24
/** secondes sans progrès, sur le chemin du retour, avant de passer outre */
const PATIENCE = 5
const ACCLAME = 5
const COINS = [[0, 0], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]
const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** l'assaut, tel que le moteur de bataille le calcule : ici, on ne fait que le montrer */
export class Bataille {
  private suivis = new Map<string, Suivi>()
  /** la vie que l'œil donne à chacun : elle ne baisse que lorsqu'un coup porte à l'écran */
  readonly vies = new Vies()
  private carnet = new Carnet()
  private etat: Etat | null = null
  private rangs: Suivi[] = []
  private duels: Duels
  private colonnes = new Map<string, Colonne>()
  private tombes: Tombe[] = []
  /** d'où viennent les traits qui vont toucher : direction, et instant de l'arrivée */
  private menaces = new Map<string, { dx: number; dz: number; a: number }>()
  /** l'image précédente, à l'horloge du moteur : la scène plafonne son pas de temps, pas lui */
  private avant = 0
  /** la panique de chaque camp, de 0 à 1, et le temps d'arrêt que cause la mort d'un champion */
  private peur = { attaque: 0, defense: 0 }
  private stupeur = { attaque: 0, defense: 0 }
  private fin = 0
  private vainqueur: 'attaque' | 'defense' | null = null
  private ordre = false
  private logis: Logis | null = null
  private corps: Gisant[] = []
  /** les affûts, par disques : ils bouchent la moitié d'une brèche, debout ou brisés */
  private affuts: [number, number, Suivi][] = []
  /** le rayon qu'occupe la réserve quand rien ne la range */
  private ampleur = 0
  private voies = new Map<number, { image: number; c: number | null }>()
  /** la relève : quand les survivants ont repris leur place, et qui tient laquelle */
  relais: { t: number; hommes: Homme[]; perdu: boolean } | null = null
  private traits = new Map<string, Trait>()
  private vus = new Set<string>()
  /** flèches fichées : x, y, z, lacet, pente, âge ; les plus vieilles cèdent la place */
  private fichees = new Float32Array(90 * 6).fill(1e6)
  private suivante = 0
  private eclats: Eclat[] = []
  private ruines: { a: number; reste: number }[] = []
  private echelles: { a: number; age: number; chute: number; seule: number }[] = []
  /** celles que l'on jette du haut du mur pour en descendre */
  private cordes: { a: number; r: number; age: number }[] = []
  private R = alea(41)
  private image_ = 0
  private tic = 0
  private depuis = 0
  private pas = 0.25
  private goutte = 0
  private porteurs: (string | undefined)[] = []
  private debut = -1
  /** le plan de l'enceinte : où sont les tours, jusqu'où va le chemin de ronde */
  private plan!: Enceinte
  private clePlan = ''
  /** les défenseurs debout, à qui le chef peut parler */
  readonly gens = new Map<string, { p: V3; unite: UnitId; heros?: HeroId }>()
  private fronts = new Map<string, Front>()
  private chemins: Chemins | null = null
  private cleChemins: unknown[] = []
  /** la carte suivante, relevée peu à peu pendant que l'ancienne sert encore */
  private releves: { cle: unknown[]; c: Chemins } | null = null
  /** ce que l'on sait déjà des édifices : une brèche n'oblige pas à tout relire */
  private maisons = new Uint8Array(1 << 18)
  private maisonsDe: Arrets | null = null
  /** tracés de route encore permis dans cette image */
  private credit = 0
  private phalange = 1
  private releve = 0
  /** le camp du joueur : ses couleurs, sa bannière, ceux à qui il parle */
  private nous: 'attaque' | 'defense' = 'defense'
  private gagne: Assaut['gagne']
  /** la bataille telle qu'on l'a vue pour la dernière fois, et le compte des assauts d'alors */
  private derniere: { b: BattleState; n: number; tours: number; repousses: number; perdus: number; age: number; gagne?: 'attaque' | 'defense' } | null = null
  constructor(private o: Outillage, private L: Lieu = PALLADION) {
    this.duels = new Duels(
      this.R,
      (genre, x, y, z, dx, dz) => this.eclater(genre, x, y, z, dx, dz),
      (l, dx, dz, par) => this.abattre(l as Suivi, dx, dz, par?.f.type === 'char'),
      // le duel des chefs montre d'un coup tout ce qui est dû ; ailleurs, chaque fer sa blessure
      (_, b, o) => this.vies.porter(b.f.id, o && !o.tue ? o.part : 1),
    )
  }
  /** tous ceux qu'on voit, debout ou à terre. L'objet rendu est réutilisé d'une image à l'autre : le lire, ne pas le garder. */
  *vivants(): Iterable<Vivant> {
    for (const l of this.suivis.values()) {
      if (l.parti || l.vu !== this.image_) continue
      const v = l.vivant
      v.x = l.x
      v.y = l.y
      v.z = l.z
      v.mort = l.mort >= 0
      v.haut = l.f.type === 'belier' ? 2.1 : (l.f.type === 'char' ? 1.75 : 1.3) * l.taille
      yield v
    }
  }
  /** où l'on voit un combattant, quel que soit son camp */
  ou(id: string): V3 | null {
    const l = this.suivis.get(id)
    return l ? [l.x, l.y, l.z] : null
  }

  /** le même homme, tel que le moteur le compte ; et celui à qui on le voit se mesurer : pour les jauges et l'étiquette */
  qui(id: string): Fighter | undefined {
    return this.suivis.get(id)?.f
  }
  contre(id: string): Fighter | undefined {
    const l = this.suivis.get(id)
    return l?.rival?.f ?? (l?.f.cibleId ? this.suivis.get(l.f.cibleId)?.f : undefined)
  }

  /** ce héros est-il encore des nôtres sur le champ de bataille ? La place ne le montre pas deux fois. */
  tient(id: HeroId): boolean {
    if (!this.derniere) return false
    for (const l of this.suivis.values()) if (l.f.heros === id && l.f.camp === this.nous && !l.parti) return true
    return false
  }

  /** le combat est fini, mais on le voit encore : corps, vainqueurs et retours */
  get enEpilogue(): boolean {
    return this.derniere?.gagne !== undefined
  }
  /** quelqu'un arrive-t-il à la porte `i` du logis, ou la passe-t-il ? */
  auSeuil(i: number): boolean {
    const q = this.logis?.portes[i]
    if (!q || !this.enEpilogue || this.fin <= ACCLAME) return false
    for (const l of this.suivis.values())
      if (l.seuil === i && l.f.camp === 'defense' && l.mort < 0 && !l.parti && (l.entre > 0 || (!l.perche && Math.hypot(q.x - l.x, q.z - l.z) < 2.6 && !this.poste(l)))) return true
    return false
  }
  /** le chemin d'un point à l'autre de la place */
  itineraire(x0: number, z0: number, x1: number, z1: number): number[] {
    const c = this.chemins
    return !c || c.voit(x0, z0, x1, z1) ? [x1, z1] : [...c.route(x0, z0, x1, z1), x1, z1]
  }

  /** l'ennemi vainqueur est encore dans la place */
  get occupee(): boolean {
    return this.derniere?.gagne === 'attaque'
  }

  private rayonDe(x: number, z: number): number {
    return Math.hypot(x - this.L.cx, z - this.L.cz)
  }
  private angleDe(x: number, z: number): number {
    return Math.atan2(z - this.L.cz, x - this.L.cx)
  }
  private polaire(a: number, r: number): [number, number] {
    return [this.L.cx + Math.cos(a) * r, this.L.cz + Math.sin(a) * r]
  }

  /**
   * Le moteur efface la bataille à l'instant où elle est gagnée. On la garde
   * encore un peu sous les yeux : les vainqueurs acclament parmi les corps.
   */
  epilogue(s: Etat, dt: number, now: number): boolean {
    const d = this.derniere
    if (!d) return false
    if (d.gagne && s.buildings.remparts.level !== d.n) {
      this.derniere = null
      return false
    }
    if (!d.gagne) {
      d.gagne = s.stats.repousses > d.repousses ? 'defense' : s.stats.perdus > d.perdus ? 'attaque' : undefined
      // une partie remise à zéro ou un acte qui commence n'a pas de vainqueur
      if (!d.gagne || s.buildings.remparts.level !== d.n) {
        this.derniere = null
        return false
      }
      // le dernier coup est tombé entre deux images
      const { gagne } = d
      d.b = { ...d.b, phase: 'fini', projectiles: [], effects: [], fighters: d.b.fighters.map((f) => (gagne === 'defense' && f.camp === 'attaque' && f.etat !== 'mort' ? { ...f, hp: 0, etat: 'mort', mortAt: now } : f)) }
    }
    d.age += dt
    this.fin = d.age
    this.logis = this.o.logis?.() ?? null
    this.image(s, dt, now, { b: d.b, n: d.n, tours: d.tours, gagne: d.gagne })
    // la vie en paix ne reprend ses hommes que lorsque chacun est à sa place, ou hors de vue
    let reste = 0
    const hommes: Homme[] = []
    for (const l of this.suivis.values()) {
      if (l.mort >= 0 || l.parti) continue
      if (d.age > EPILOGUE.sous || (!l.rendu && d.age > EPILOGUE.hors && !this.o.cadre?.(l.x, l.y, l.z))) l.parti = true
      else if (!l.rendu) reste++
      if (l.rendu && !l.f.heros) hommes[l.numero] = { modele: l.tenue, teinte: l.teinte, taille: l.taille }
    }
    if (!reste && d.age > ACCLAME + 3) {
      this.derniere = null
      this.relais = { t: this.o.temps(), hommes, perdu: d.gagne === 'attaque' }
    }
    return true
  }

  /** la bataille est finie, la vie reprend : la terre reprend les corps un à un */
  veiller(dt: number): void {
    if (!this.suivis.size && !this.tombes.length) return
    let i = 0
    for (const [id, l] of this.suivis) {
      if (l.mort < 0 || l.f.hp > 0 || l.enfoui > ENFOUI) {
        this.suivis.delete(id)
        continue
      }
      l.mort += dt
      if (l.enfoui < 0 && i++ < 4) l.enfoui = 0
      this.gesir(l, dt)
    }
    this.joncher(dt)
    if (!this.suivis.size) for (const t of this.tombes) t.age = Math.max(t.age, 1e3)
  }

  image(s: Etat, dt: number, now: number, assaut: Assaut = { b: s.battle!, n: s.buildings.remparts.level, tours: s.tours }): void {
    const { b, n, tours } = assaut
    this.nous = b.campJoueur ?? 'defense'
    this.gagne = assaut.gagne
    if (b === s.battle) this.derniere = { b, n, tours, repousses: s.stats.repousses, perdus: s.stats.perdus, age: 0 }
    this.image_++
    this.etat = s
    this.gens.clear()
    if (b === s.battle) this.fin = 0
    if (this.debut !== b.startedAt) {
      this.debut = b.startedAt
      this.suivis.clear()
      this.vies.oublier()
      this.carnet.oublier()
      this.fronts.clear()
      this.colonnes.clear()
      this.ordre = false
      this.relais = null
      this.duels.champions = null
      this.menaces.clear()
      this.tombes.length = this.cordes.length = 0
      this.peur = { attaque: 0, defense: 0 }
      this.stupeur = { attaque: 0, defense: 0 }
      this.avant = now
      this.traits.clear()
      this.vus.clear()
      this.fichees.fill(1e6)
      this.eclats.length = this.ruines.length = this.echelles.length = 0
    }
    this.planifier(n, tours)
    this.arpenter(b.secteurs.filter((q) => q.breche).map((q) => q.angle), n, 1.6)
    // le moteur bat à quatre temps par seconde : on mesure son pas pour glisser d'un battement à l'autre
    const ecoule = (now - this.avant) / 1000
    this.avant = now
    // l'onglet dormait : on ne rejoue pas ce qui a été manqué, chacun reparaît à sa place
    if (ecoule > 1.2 && this.image_ > 1) for (const l of this.suivis.values()) if (l.mort < 0) l.neuf = true
    dt = borne(ecoule, dt, 0.25)
    this.depuis += dt
    if (this.tic !== s.lastSeen) {
      this.pas = mix(this.pas, borne(this.depuis, 0.08, 0.6), 0.3)
      this.depuis = 0
      this.tic = s.lastSeen
    }
    this.placer(b, n, dt, now)
    this.mouvoir(b, n, dt)
    this.agir(b, n, dt, now)
    this.dessiner(b, n, dt)
    this.tirer(b, n, dt, now)
    this.effets(b, n, dt)
    this.vies.avancer(dt)
    for (const [id, l] of this.suivis)
      if (l.vu !== this.image_) {
        this.suivis.delete(id)
        this.vies.oublier(id)
      }
  }

  /** en temps de paix, on relève la place par petits morceaux : l'alarme ne doit pas saccader */
  reconnaitre(n = 0, tours = 0): void {
    if (!this.o.obstacles?.()) return
    this.planifier(n, tours)
    this.arpenter([], n, 0.6)
    if (this.repetition < 60 && !this.releves) this.repeter()
  }
  private repetition = 0
  private figurants: { bat: Bataille; b: BattleState; files: Record<string, File12> } | null = null
  /**
   * La répétition générale. La première image d'une bataille coûterait quinze
   * millisecondes, le temps que la machine apprenne tout ce code : on le lui fait
   * apprendre en coulisse, avec quelques figurants que personne ne dessine.
   */
  private repeter(): void {
    const i = this.repetition++
    if (!this.figurants) {
      const f = (k: number): Fighter => {
        const att = k % 2 === 0
        const type = k > 13 ? 'archer' : att ? (['pillard', 'guerrier', 'mercenaire'] as const)[(k / 2) % 3] : 'hoplite'
        const x = 600 + (att ? 30 : 0)
        return { id: `r${k}`, camp: att ? 'attaque' : 'defense', type, hp: 9, maxHp: 9, atk: 1, x, y: 440 + k * 3, tx: x, ty: 445, speed: 40, etat: att ? 'marche' : 'melee', secteur: att ? 0 : undefined, nextHit: 0, seed: (k * 0.37) % 1 }
      }
      const geo = { cx: 0, cy: 0, rx: 1, ry: 1, porte: { x: 640, y: 445 }, ralliement: { x: 600, y: 445 }, place: { x: 600, y: 445 }, spawn: { x: 700, y: 445 } }
      const files = Object.fromEntries(Object.keys(this.o.files).map((k) => [k, new File12()]))
      const b = { wave: [], fighters: Array.from({ length: 16 }, (_, k) => f(k)), projectiles: [], toursDef: [], secteurs: [{ nom: '', angle: 0, x: 625, y: 445, hp: 0, max: 0, breche: true }], effects: [], phase: 'melee', breche: true, startedAt: 1, campJoueur: 'defense', geo, defBuffUntil: 0, atkBuffUntil: 0, result: null, engages: {} } as BattleState
      const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => this.o.temps(), chef: () => null, parle: () => null, oeil: () => [0, 0, 0] }, this.L)
      bat.repetition = 1e9
      this.figurants = { bat, b, files }
    }
    const { bat, b, files } = this.figurants
    for (const f of Object.values(files)) f.vider()
    const now = 1000 + i * 50
    b.fighters = b.fighters.map((f, k) => (i > 40 && k < 4 ? { ...f, etat: 'mort', hp: 0, mortAt: now } : { ...f, etat: 'melee', x: f.x + (f.camp === 'attaque' ? -1 : 0), nextHit: now + 100, cibleId: `r${k ^ 1}` }))
    bat.image({ lastSeen: now, battle: null } as unknown as Etat, 0.05, now, { b, n: 0, tours: 0 })
    if (this.repetition >= 60) this.figurants = null
  }
  private planifier(n: number, tours: number): void {
    const cle = `${n}/${tours}/${!!this.o.defense?.payes.bastion}`
    if (cle === this.clePlan) return
    this.clePlan = cle
    this.plan = this.L.plan(n, tours, this.o.defense?.payes)
  }
  /** une case n'est ouverte que si un homme et son bouclier y tiennent où qu'ils se posent */
  private degage(o: Arrets, x: number, z: number): boolean {
    if (o !== this.maisonsDe) {
      this.maisonsDe = o
      this.maisons.fill(0)
    }
    const k = ((Math.round((x - this.L.cx) * 4) + 256) & 511) * 512 + ((Math.round((z - this.L.cz) * 4) + 256) & 511)
    if (!this.maisons[k]) this.maisons[k] = COINS.every(([i, j]) => o.libre(x + i, z + j, 0)) ? 1 : 2
    return this.maisons[k] === 1
  }
  /** la carte des détours, refaite quand un édifice, une tour ou une brèche change */
  private arpenter(breches: number[], n: number, ms: number): void {
    const o = this.o.obstacles?.() ?? null
    // qui charge sort par la poterne, si on l'a creusée et si l'on vient de l'ouvrir
    const sortie = this.o.defense?.passage ?? this.L.porte
    const cle = [o, this.clePlan, breches.join(), sortie]
    const pareille = (q: unknown[]) => cle.every((c, i) => c === q[i])
    if (this.chemins && pareille(this.cleChemins)) return void (this.releves = null)
    if (this.releves && pareille(this.releves.cle)) return this.relever(ms)
    const { L, plan } = this
    const passages = [...breches, sortie]
    const mur = L.rayon - plan.e - 0.45
    const libre = (x: number, z: number): boolean => {
      const r = this.rayonDe(x, z)
      if (n > 0 && r > mur) {
        if (r > L.rayon + 1.5) return true
        const a = this.angleDe(x, z)
        return passages.some((p) => Math.abs(ecart(a, p)) * L.rayon < (p === sortie && p !== L.porte ? 0.75 : 1.9))
      }
      if (n > 0 && r > mur - 1.5) {
        const a = this.angleDe(x, z)
        if (plan.volees.some((v) => r > v.r0 - 0.3 && (v.echelle ? Math.abs(ecart(a, v.a)) < 0.02 : ecart(a, v.a0) > -0.012 && ecart(a, v.a2) < 0.012))) return false
      }
      return !o || this.degage(o, x, z)
    }
    this.releves = { cle, c: new Chemins(L.cx, L.cz, L.rayon + 2, libre, this.polaire(L.porte, L.rayon - 4)) }
    this.relever(ms)
  }
  /** la carte neuve ne remplace l'ancienne qu'achevée ; la toute première tient lieu de place vide en attendant */
  private relever(ms: number): void {
    const { cle, c } = this.releves!
    const premiere = !this.chemins
    if (premiere) this.chemins = c
    if (!c.avancer(ms)) return
    this.chemins = c
    this.cleChemins = cle
    this.releves = null
    // un mur ouvert ailleurs, une maison de moins : les lignes se reforment
    this.fronts.clear()
    for (const l of this.suivis.values()) l.route.length = 0
  }
  /** la ligne qui barre cette ouverture, ou celle de la réserve au point de ralliement */
  private ligne(b: BattleState, secteur: number): Front {
    const cle = `${secteur}`
    let f = this.fronts.get(cle)
    if (f) return f
    const q = b.secteurs[secteur]
    const libre = (x: number, z: number) => this.chemins!.libre(x, z)
    if (q) {
      const [x, z] = this.L.versMonde(q.x, q.y)
      f = new Front(x, z, q.angle + Math.PI, [8.5, 7, 5.5, 4.2], 1.12, libre)
    } else {
      const [x, z] = this.L.versMonde(b.geo.ralliement.x, b.geo.ralliement.y)
      const a = this.L.porte
      f = new Front(x + Math.cos(a) * 20, z + Math.sin(a) * 20, a + Math.PI, [20, 18, 16], 0.3, libre)
    }
    this.fronts.set(cle, f)
    return f
  }

  /** face extérieure du mur, là où l'on cogne */
  private face(a: number): number {
    for (const g of this.plan.guets) if (Math.abs(ecart(a, g.a)) * this.L.rayon < g.w / 2 + 0.3) return this.L.rayon + g.vc + g.w / 2
    return this.L.rayon + this.plan.e + (this.plan.e > 0.5 ? 0.22 : 0)
  }

  private naitre(f: Fighter, x: number, z: number, now: number): Suivi {
    const att = f.camp === 'attaque'
    const eux = f.camp !== this.nous
    const tir = f.type === 'archer' || f.type === 'frondeur' ? f.type : null
    const modele =
      f.type === 'belier' ? 'belier'
      : f.type === 'char' ? 'char'
      : f.heros ? (eux ? 'champion' : 'heros')
      : tir ?? (f.type === 'peltaste' ? 'peltaste' : !eux ? (f.type === 'hoplite' || f.seed < 0.2 ? 'veteran' : 'soldat') : f.type === 'mercenaire' || f.type === 'hoplite' ? 'mercenaire' : f.type === 'pillard' || this.L.brigands ? 'pillard' : 'acheen')
    // deux hommes n'ont ni tout à fait la même taille, ni la même étoffe
    const nuance = 0.88 + ((f.seed * 7.3) % 1) * 0.24
    const t = f.heros ? hex(HEROS[f.heros].couleur).map((v) => (v / 255) * 1.12) : (eux ? (f.type === 'pillard' || this.L.brigands ? BRUN : f.type === 'mercenaire' ? SANG : ROUGE) : f.allie ? OLIVE : BLEU).map((v) => v * nuance)
    const [lx, lz] = [x - this.L.cx, z - this.L.cz]
    const lacet = att ? Math.atan2(-lx, -lz) : Math.atan2(lx, lz)
    const h = tenue(modele, f.seed)
    return {
      f, vu: 0, modele, tenue: h.k, teinte: vetir(f.heros ? t : signer(t, identite(f.seed)), h.bits), taille: f.heros ? 1.3 : (f.type === 'mercenaire' ? 1.14 : 1.05) + (((f.seed * 13.7) % 1) - 0.5) * 0.08,
      rayon: f.type === 'belier' ? 0 : f.type === 'char' ? 0.8 : f.heros ? 0.55 : 0.41,
      ax: x, az: z, bx: x, bz: z, u: 1, fx: f.x, fy: f.y, mx: x, mz: z, gx: x, gz: z, ex: 0, ez: 0, serreX: 0, serreZ: 0, wx: x, wz: z, direct: true, allure: 2, va: false,
      x, y: 0, z, vx: 0, vz: 0, px: x, pz: z, sol: 0, solX: 1e9, solZ: 0, vy: 0,
      lacet, but: lacet, tourne: 0, v: 0, marche: 0, foulee: f.seed * TAU, roule: 0, pente: 0, biais: 0, garde: 0, abri: 0, alerte: 0, cri: 0, leve: 0,
      rival: null, coup: -1, sorte: COMBAT.ESTOC, duree: 0.85, issue: 'pare', sur: null, reac: 0, reacU: -1, reacDur: 0.5, cote: 0, pause: f.seed * 0.8, du: 0, sursis: -1, occupe: false,
      arme: false, nh: f.nextHit, hp: f.hp,
      mort: f.etat === 'mort' ? Math.max(0, now - (f.mortAt ?? now - 60000)) / 1000 : -1, chute: Math.floor(f.seed * 97) % 6, pose: f.etat === 'mort', enfoui: -1, nu: false,
      echelle: null, cycle: f.seed * 3, haut: 0, creneau: -1, perche: false, neuf: true, mire: null, hausse: 0,
      g: { p: [x, 0, z], unite: f.type as UnitId, heros: f.heros },
      front: null, rang: 0, colonne: null, numero: 0, route: [], guide: 0, rx: 1e9, rz: 0, devie: 0, devieT: 0, descente: null, culbute: -1, rendu: false, parti: false, seuil: 0, entre: 0, bloque: 0, pres: 1e9, vain: false, ronde: null, tour: null, lent: false, exode: null,
      ordres: [], ordre: null, retenu: -1, heure: 1e9, attendus: 0, orphelin: false, mal: 0, fiches: 0, bourreau: null, tir: 0, px_: 0, pz_: 0,
      vivant: { id: f.id, camp: f.camp, type: f.type, heros: f.heros, x, y: 0, z, haut: 1.3, mort: false },
    }
  }

  /** suit les positions du moteur, et règle ce qu'il ignore : les maisons, le créneau, la brèche, le rang */
  private placer(b: BattleState, n: number, dt: number, now: number): void {
    this.rangs.length = 0
    this.credit = 1
    this.releve += dt
    if (this.releve > 0.4) {
      this.releve = 0
      for (const f of this.fronts.values()) f.serrer()
      // des hoplites en nombre se tiennent bouclier contre bouclier ; des lanciers gardent leurs coudées
      let [h, m] = [0, 0]
      for (const f of b.fighters) if (f.camp === this.nous && f.etat !== 'mort' && f.type !== 'archer' && f.type !== 'frondeur') m++, (h += f.type === 'hoplite' ? 1 : 0)
      this.phalange = h > 3 && h * 2 >= m ? 0.84 : 1
    }
    for (const camp of ['attaque', 'defense'] as const) {
      const m = b.moral?.[camp] ?? 1
      this.stupeur[camp] = Math.max(0, this.stupeur[camp] - dt)
      this.peur[camp] = mix(this.peur[camp], Math.max(this.stupeur[camp] > 0 ? 1 : 0, lisse(0.55, 0.25, m) * 0.8), 1 - Math.exp(-dt * 3))
      const c = b.ordres?.ligne
      if (camp === this.nous) for (const [k, f] of this.fronts) if (k !== '-1' || camp === 'defense') f.serrerLesRangs(c === 'mur' ? 0.74 : this.phalange)
    }
    // les traits en l'air : qui va être touché, et par où
    for (const p of b.projectiles) {
      if (this.menaces.has(p.id)) continue
      const [x0, z0] = this.L.versMonde(p.x0, p.y0)
      const [x1, z1] = this.L.versMonde(p.x1, p.y1)
      const d = Math.hypot(x1 - x0, z1 - z0) || 1
      const m = { dx: (x1 - x0) / d, dz: (z1 - z0) / d, a: p.start + p.dur }
      this.menaces.set(p.id, m)
      this.menaces.set(p.targetId, m)
      const c = this.suivis.get(p.targetId)
      if (c) for (const l of this.suivis.values()) if (l.f.camp === c.f.camp && Math.hypot(l.x - c.x, l.z - c.z) < 2.2 && l.f.seed < 0.85) l.alerte = Math.max(l.alerte, (m.a - now) / 1000 + 0.5 + l.f.seed * 0.7)
    }
    for (const [k, m] of this.menaces) if (now > m.a + 600) this.menaces.delete(k)

    let creneaux = 0
    let beliers = 0
    let nbBeliers = 0
    for (const f of b.fighters) if (f.type === 'belier') nbBeliers++
    for (const f of b.fighters) {
      let l = this.suivis.get(f.id)
      if (!l) {
        const [x, z] = this.L.versMonde(f.x, f.y)
        this.suivis.set(f.id, (l = this.naitre(f, x, z, now)))
      }
      l.f = f
      l.vu = this.image_
      if (f.x !== l.fx || f.y !== l.fy) {
        const [x, z] = this.L.versMonde(f.x, f.y)
        l.ax = l.mx
        l.az = l.mz
        l.bx = x
        l.bz = z
        l.u = 0
        l.fx = f.x
        l.fy = f.y
      }
      if (l.u < 1) {
        l.u = Math.min(1, l.u + dt / (this.pas * 1.12))
        l.mx = mix(l.ax, l.bx, l.u)
        l.mz = mix(l.az, l.bz, l.u)
      }
      if (f.hp < l.hp) l.du += (l.hp - f.hp) / Math.max(1, f.maxHp)
      this.vies.dire(f.id, f.hp / Math.max(1, f.maxHp))
      l.mal = f.type === 'belier' || f.type === 'char' ? 0 : souffrance(this.vies.vue(f.id))
      // l'instant où le moteur le fera frapper, si c'est bien un homme qu'il vise
      l.heure = f.cibleId && f.etat === 'melee' && f.enPlace !== undefined ? (Math.max(f.nextHit, f.enPlace + ARMEMENT) - now) / 1000 : 1e9
      // qui court trop longtemps après son coup y renonce : la jauge glissera seule
      if (l.ordres.length) {
        for (const o of l.ordres) o.age += dt
        // le mur a cédé, ou un défenseur se dresse : on ne cogne plus la pierre
        if (f.etat === 'melee')
          for (const o of l.ordres)
            if (!o.v && (f.cibleId || !o.ou)) {
              o.age = 99
              const i = o.sur.startsWith('pan:') ? b.secteurs[+o.sur.slice(4)] : undefined
              if (i?.breche) this.o.impact?.(o.sur, ...this.surLeMur(i.angle, 1.6, n), o.sorte, o.part)
            }
        l.ordres = l.ordres.filter((o) => o.age < (!o.v ? DELAI.mur : o.tue ? DELAI.fatal : DELAI.homme) && l.mort < 0 && !(o.v && o.v.mort >= 0))
      }
    }
    this.carnet.lire(b, now, (c) => this.compter(b, c, n))
    this.duels.compte = this.carnet.actif
    if (this.carnet.actif) {
      for (const l of this.suivis.values()) l.attendus = 0
      const compter = (o: Ordre<Duelliste> | null | undefined, d: number) => void (o?.v && !o.tue && d < 4.5 && o.v.attendus++)
      for (const l of this.suivis.values()) {
        if (l.mort >= 0) continue
        if (l.ordre) compter(l.ordre, 0)
        for (const o of l.ordres) if (o.v) compter(o, Math.hypot(l.x - o.v.x, l.z - o.v.z))
      }
      for (const q of this.traits.values()) if (!q.fini) compter(q.ordre, 0)
    }
    let [garde, assaut] = [0, 0]
    for (const l of this.suivis.values()) if (l.f.etat === 'melee' && l.mort < 0 && l.front === null) l.f.camp === 'defense' ? garde++ : assaut++
    this.ampleur = Math.min(3.4, Math.sqrt(Math.max(garde, assaut)) * 0.42)
    this.former(b)
    this.opposer()
    if (this.fin > 0 && !this.ordre && this.fin > ACCLAME) this.repartir(b)
    for (const f of b.fighters) {
      const l = this.suivis.get(f.id)!
      if (l.parti) continue
      if (f.etat === 'mort') this.mourir(l, now, dt)
      const tireur = f.camp === 'defense' && (f.type === 'archer' || f.type === 'frondeur')
      if (tireur && l.creneau < 0) l.creneau = creneaux
      if (tireur) creneaux++
      const perche = tireur && n > 0 && (f.etat === 'siege' || (f.etat === 'mort' && l.perche))
      if (l.perche && !perche && !l.neuf) this.quitterLeMur(b, l, n)
      l.perche = perche
      l.occupe = perche || l.descente !== null || l.culbute >= 0
      this.enligner(b, l)
      if (f.type === 'belier' && (l.va || (f.etat !== 'mort' && (this.fin > 0 || this.rayonDe(l.mx, l.mz) < this.L.rayon - 5)))) {
        // le mur passé, l'affût suit les rues ; s'il verse, son épave y reste
        l.va = true
        if (f.etat !== 'mort') this.rouler(b, l, n, dt)
      } else if (f.type === 'belier') {
        // deux béliers visent le même vantail : ils s'y présentent côte à côte
        const c = nbBeliers > 1 ? (beliers++ % 2 ? VOIE : -VOIE) : 0.45
        const a = b.secteurs[f.secteur ?? 0]?.angle ?? 0
        // chacun tient sa voie bien avant le pont : l'un peut dépasser l'épave de l'autre
        const ecartVoie = (l.mz - this.L.cz) * Math.cos(a) - (l.mx - this.L.cx) * Math.sin(a)
        const v = c - ecartVoie * lisse(this.L.rayon + 34, this.L.rayon + 16, this.rayonDe(l.mx, l.mz))
        l.x = l.mx - Math.sin(a) * v
        l.z = l.mz + Math.cos(a) * v
      } else if (l.perche) {
        if (f.etat !== 'mort' && !this.longer(b, l, n, dt)) [l.x, l.z] = this.creneau(b, l, n)
      } else if (l.mort >= 0 || l.culbute >= 0) {
        // il reste où il est tombé
      } else if (l.descente) this.descendre(l, n, dt)
      else {
        let [gx, gz] = this.but(b, l, n)
        for (const q of this.o.perils?.() ?? []) if (Math.hypot(gx - q.x, gz - q.z) < q.r) { const a = Math.atan2(l.z - q.z, l.x - q.x); [gx, gz] = [q.x + Math.cos(a) * q.r, q.z + Math.sin(a) * q.r] }
        const c = this.duels.champions
        if (c && !c.a_(l)) {
          // on fait cercle : nul ne se mêle du combat des chefs
          const [dx, dz] = [gx - c.x, gz - c.z]
          const e = Math.hypot(dx, dz) || 1
          const r = CERCLE + e / 2
          if (e < r) [gx, gz] = [c.x + (dx / e) * r, c.z + (dz / e) * r]
        }
        l.gx = gx
        l.gz = gz
        if (l.neuf) {
          ;[l.x, l.z] = this.chemins!.sortie(gx, gz)
          l.vx = l.vz = 0
          l.route.length = 0
          l.wx = l.x
          l.wz = l.z
        } else if (!this.prendrePlace(l, dt)) this.cheminer(b, l, n)
      }
      if (l.neuf) {
        l.px = l.x
        l.pz = l.z
      }
      if (l.rayon > 0 && l.mort < 0 && !l.perche && !l.descente && l.culbute < 0 && l.echelle === null) this.rangs.push(l)
    }
  }

  /** le moteur l'a tué : un trait l'abat sur l'heure ; en mêlée, il attend le coup qui l'emporte */
  private mourir(l: Suivi, now: number, dt: number): void {
    if (l.mort >= 0) return void (l.mort += dt)
    if (l.f.hp > 0) {
      // il a rompu, et il est loin : il ne se bat plus, mais il ne s'évanouit pas
      l.rival = null
      return
    }
    if (l.sursis >= 0) return
    if (this.carnet.actif && !l.neuf && !l.occupe && l.haut < 0.05 && !this.duels.champions?.a_(l)) {
      // le moteur a dit qui l'emporte : on attend ce fer-là, ou ce trait-là
      for (const q of this.suivis.values()) {
        const d = Math.hypot(q.x - l.x, q.z - l.z)
        if (!vaillant(q) || d > 17 || !(q.ordre?.v === l || q.ordres.some((o) => o.v === l && o.tue))) continue
        // le moteur les croit déjà au contact, l'œil les voit courir : ils se rejoignent d'abord
        l.bourreau = q
        return void (l.sursis = borne(0.9 + d / 3.2, 1.9, 3.6))
      }
      for (const t of this.traits.values()) if (t.ordre?.v === l) return void (l.sursis = Math.max(0.1, t.dur - t.age + 0.25))
      if (l.attendus > 0) {
        l.orphelin = true
        return void (l.sursis = 1.6)
      }
    }
    const m = this.menaces.get(l.f.id)
    // un trait perdu n'achève pas un duel de chefs
    const trait = m && Math.abs(now - m.a) < 450 && !this.duels.champions?.a_(l)
    if (!l.neuf && !trait && !l.occupe && l.haut < 0.05 && l.f.type !== 'belier' && (this.gagne === undefined || this.duels.champions?.a_(l)) && this.duels.condamner(l, this.suivis.values())) return
    this.abattre(l, m?.dx ?? -Math.sin(l.lacet), m?.dz ?? -Math.cos(l.lacet))
  }
  /** il tombe, dans le sens où le coup l'envoie */
  private abattre(l: Suivi, dx: number, dz: number, projete = false): void {
    l.mort = 0
    l.sursis = l.coup = l.reacU = l.retenu = -1
    l.sur = l.rival = l.ordre = null
    l.ordres.length = 0
    this.vies.porter(l.f.id)
    l.pose = false
    const c = ecart(Math.atan2(dx, dz), l.lacet)
    const u = l.f.seed * 7.7 % 1
    // de face on part à la renverse, ou les genoux cèdent ; de flanc, on verse de l'autre côté
    l.chute = projete ? 6 : Math.abs(c) > 2.2 ? (u < 0.4 ? 0 : u < 0.6 ? 4 : u < 0.8 ? 7 : 5) : Math.abs(c) < 0.9 ? (u < 0.6 ? 1 : 4) : u > 0.75 ? 7 : c > 0 ? 3 : 2
    // le long du chemin de ronde ou de la berge, pas à moitié dans le vide
    if (l.perche || l.descente || this.auFosse(l)) l.chute = 2 + (l.chute % 2)
    if (l.f.type !== 'char' && !l.perche && !l.descente) {
      l.vx += dx * (projete ? 6.5 : 1.7)
      l.vz += dz * (projete ? 6.5 : 1.7)
      if (projete) this.o.gerbe(l.x, l.y + 0.3, l.z, 5, TERRE, 1, 0.45, 1.4)
    }
    if (l.f.heros && this.derniereDe(l)) this.stupeur[l.f.camp] = 1.8
    const duel = this.duels.champions
    if (duel?.a_(l)) {
      // il tombe à genoux, lentement ; un temps, puis le cri de l'autre camp
      l.lent = true
      l.chute = u < 0.6 ? 4 : 5
      for (const q of this.suivis.values()) if (q.f.camp !== l.f.camp && q.mort < 0 && Math.hypot(q.x - l.x, q.z - l.z) < 14) q.cri = q === duel.autre(l) ? 3.2 : 2 + q.f.seed * 1.1
    }
    for (const q of this.suivis.values()) if (q.rival === l) q.rival = null
  }
  private derniereDe(l: Suivi): boolean {
    return l.modele === 'champion' || l.modele === 'heros'
  }
  private auFosse(l: Suivi): boolean {
    return this.plan.h > 0 && l.f.camp === 'attaque' && Math.abs(this.rayonDe(l.x, l.z) - this.L.rayon - 3) < 3
  }

  /** la troupe marche en colonne par quatre ; la tête de chaque corps donne l'allure */
  private former(b: BattleState): void {
    for (const c of this.colonnes.values()) [c.tete, c.queue] = [1e9, -1e9]
    let neufs: Suivi[] | undefined
    for (const f of b.fighters) {
      if (f.camp !== 'attaque' || f.etat !== 'marche' || f.type === 'belier' || f.type === 'char') continue
      const l = this.suivis.get(f.id)!
      const q = b.secteurs[f.secteur ?? 0]
      if (!q) continue
      const cle = `${f.secteur ?? 0}/${f.heros ? 'chef' : f.type}`
      let c = this.colonnes.get(cle)
      if (!c) {
        const [ox, oz] = this.L.versMonde(q.x, q.y)
        // l'axe passe par le milieu du corps, pas par le premier venu
        let [x, z] = [0, 0]
        for (const g of b.fighters)
          if (g.camp === 'attaque' && g.etat === 'marche' && g.type === f.type && !g.heros === !f.heros && (g.secteur ?? 0) === (f.secteur ?? 0)) {
            const p = this.suivis.get(g.id)!
            x += p.mx - ox
            z += p.mz - oz
          }
        const d = Math.hypot(x, z) || 1
        this.colonnes.set(cle, (c = { ox, oz, ux: x / d, uz: z / d, tete: 1e9, queue: -1e9, n: 0, crie: false }))
      }
      const s = (l.mx - c.ox) * c.ux + (l.mz - c.oz) * c.uz
      c.tete = Math.min(c.tete, s)
      c.queue = Math.max(c.queue, s)
      if (l.colonne === null) {
        l.colonne = cle
        ;(neufs ??= []).push(l)
      }
    }
    if (!neufs) return
    // le premier parti marche devant
    const loin = (l: Suivi) => {
      const c = this.colonnes.get(l.colonne!)!
      return (l.mx - c.ox) * c.ux + (l.mz - c.oz) * c.uz
    }
    neufs.sort((p, q) => loin(p) - loin(q))
    for (const l of neufs) l.numero = this.colonnes.get(l.colonne!)!.n++
  }
  /** sa place en colonne, puis, à portée du mur, celle que le moteur lui donne : la troupe se déploie */
  private enColonne(l: Suivi): [number, number] {
    const c = l.colonne === null ? undefined : this.colonnes.get(l.colonne)
    if (!c || c.tete > 1e8) return [l.mx, l.mz]
    const chef = !!l.f.heros
    const w = lisse(25, 12, c.tete)
    if (w > 0.12 && !c.crie) {
      // la ligne se forme, et le cri part
      c.crie = true
      for (const q of this.suivis.values()) if (q.colonne === l.colonne && q.f.seed < 0.75) q.cri = 0.5 + q.f.seed * 1.8
    }
    const large = chef ? 1.8 : 1.25
    const de = chef ? 2 : 4
    const e = ((l.numero % de) - (de - 1) / 2) * large + (((l.f.seed * 31.7) % 1) - 0.5) * 0.25
    // le moteur les égrène sur quarante pas : on serre les rangs, un peu en arrière de la tête
    const long = c.queue - c.tete
    const rangs = Math.max(1, Math.ceil(c.n / de) - 1)
    const pas = borne((long / rangs) * 0.5, 1.35, 2.3)
    const s = c.tete + Math.max(0, long - pas * rangs) * 0.3 + Math.floor(l.numero / de) * pas + (((l.f.seed * 57.3) % 1) - 0.5) * 0.3 - (chef ? 1.5 : 0)
    // on attend l'ordre sur place : personne ne recule pour se ranger
    const vrai = (l.mx - c.ox) * c.ux + (l.mz - c.oz) * c.uz
    const ici = l.neuf ? 1e9 : (l.x - c.ox) * c.ux + (l.z - c.oz) * c.uz
    const u = Math.min(ici, mix(s, vrai, w))
    const f = mix(e, (l.mz - c.oz) * c.ux - (l.mx - c.ox) * c.uz, w)
    return [c.ox + c.ux * u - c.uz * f, c.oz + c.uz * u + c.ux * f]
  }

  /** prend, garde ou rend sa place dans une ligne */
  private enligner(b: BattleState, l: Suivi): void {
    const f = l.f
    let cle: string | null = null
    if (this.fin === 0 && f.etat === 'melee' && f.type !== 'char' && f.type !== 'belier' && !l.perche && !l.descente && (f.camp === 'defense' || f.cibleId)) {
      let d = l.front === null ? 9.5 : 12
      b.secteurs.forEach((q, i) => {
        if (!q.breche) return
        const [x, z] = this.L.versMonde(q.x, q.y)
        const e = Math.hypot(l.mx - x, l.mz - z)
        if (e < d) {
          d = e
          cle = `${i}`
        }
      })
      if (cle === null && f.camp === 'defense' && !f.cibleId) {
        const [x, z] = this.L.versMonde(b.geo.ralliement.x, b.geo.ralliement.y)
        if (Math.hypot(l.mx - x, l.mz - z) < 9) cle = '-1'
      }
    }
    if (l.front !== null && (l.front !== cle || !this.fronts.has(l.front))) {
      this.fronts.get(l.front)?.quitter(f.id)
      l.front = null
    }
    l.front = cle
  }

  /** où l'œil voudrait le voir : à son rang, au pied du mur, face à son adversaire, autour de ce qu'il pille */
  private but(b: BattleState, l: Suivi, n: number): [number, number] {
    const f = l.f
    if (f.etat !== 'siege') l.echelle = null
    const duel = this.duels.champions
    if (duel?.a_(l)) return duel.fini > 0 ? [l.x, l.z] : duel.place(l)
    if (this.fin > 0) return this.rentrer(l)
    if (f.etat === 'marche') return this.enColonne(l)
    if (f.etat === 'mort' && f.hp > 0) return [l.x, l.z]
    if (l.sursis >= 0 && l.bourreau && l.bourreau.mort < 0) return this.aborder(l, l.bourreau)
    const recul = this.peur[f.camp] * (0.35 + f.seed * 0.5)
    // un coup lui est compté : il va le porter
    const o = l.ordres[0] ?? l.ordre
    if (o?.v && o.v.mort < 0 && !this.separes(b, l, o.v) && !l.perche && !l.descente && l.echelle === null && (f.etat === 'melee' || f.etat === 'siege')) return this.aborder(l, o.v)
    if (l.front !== null) {
      const p = this.ligne(b, +l.front).place(f.id, f.camp, l.x, l.z, !!f.heros, f.type === 'archer' || f.type === 'frondeur')
      if (p) {
        l.rang = p.rang
        const w = this.carnet.actif && l.rival && Math.hypot(l.rival.x - l.x, l.rival.z - l.z) < 3.2 ? l.rival : undefined
        const v = w ?? (p.face ? this.suivis.get(p.face) : undefined)
        if (v && v.mort < 0 && Math.hypot(v.x - l.x, v.z - l.z) < 3.2) return this.tenirEnRespect(l, v, p.x, p.z, recul)
        // personne ne tient un alignement parfait
        const h = b.ordres?.ligne === 'mur' && f.camp === this.nous ? 0.1 : 0.32
        const [x, z] = [p.x + (((f.seed * 31.7) % 1) - 0.5) * h, p.z + (((f.seed * 57.3) % 1) - 0.5) * h]
        if (recul < 0.05 || l.front === '-1') return [x, z]
        const q = b.secteurs[+l.front]
        const [ox, oz] = this.L.versMonde(q.x, q.y)
        const [ix, iz] = [this.L.cx - ox, this.L.cz - oz]
        const k = ((f.camp === 'attaque' ? -1 : 1) * recul * 1.3) / Math.hypot(ix, iz)
        return [x + ix * k, z + iz * k]
      }
    }
    l.rang = 0
    if (f.etat === 'melee' && !l.perche && !l.descente && !f.heros && (f.type === 'archer' || f.type === 'frondeur')) {
      // un archer ne se laisse pas approcher : il rompt, et retire de plus loin
      let v: Suivi | null = null
      let e = 4.2
      for (const q of this.suivis.values()) {
        if (q.f.camp === f.camp || q.mort >= 0) continue
        const d = Math.hypot(q.x - l.x, q.z - l.z)
        if (d < e) [e, v] = [d, q]
      }
      if (v) {
        const k = (4.6 - e) / Math.max(0.1, e)
        const [x, z] = [l.x + (l.x - v.x) * k, l.z + (l.z - v.z) * k]
        return e < 3 && this.chemins!.libre(x, z) ? [x, z] : [l.x, l.z]
      }
    }
    if (f.camp === 'attaque' && n > 0 && f.etat === 'siege') {
      const r = this.rayonDe(l.mx, l.mz)
      const a = this.angleDe(l.mx, l.mz)
      const cogne = l.ordres.length > 0 || l.coup >= 0
      if (l.echelle === null && l.u >= 1 && !l.rival && !cogne) this.dresser(l, r, a)
      if (l.echelle !== null) return this.polaire(l.echelle, this.pied(n, l.haut))
      // qui doit un coup à la pierre s'avance jusqu'à elle ; les autres gardent leur rang
      return this.polaire(a, cogne ? this.face(a) + 0.7 : Math.max(r, this.face(a) + 0.6))
    }
    const v = l.rival
    if (v && f.etat === 'melee') {
      const d = Math.hypot(v.x - l.x, v.z - l.z)
      if (v.rival === l && d < 6) return this.tenirEnRespect(l, v, l.mx, l.mz, recul)
      if (d < 5) {
        // un autre l'occupe déjà : on se présente sur son flanc, ou l'on attend derrière
        const w = v.rival ?? l
        const e = allonge(l, v) + 0.35
        const k = Math.atan2(w.x - v.x, w.z - v.z) + (l.f.seed < 0.5 ? -1.05 : 1.05)
        return [v.x + Math.sin(k) * e, v.z + Math.cos(k) * e]
      }
    }
    const toit = f.camp === 'attaque' && f.etat === 'melee' && !f.cibleId && f.type !== 'archer' && f.type !== 'frondeur' ? this.chantier(l) : undefined
    if (toit) {
      // le moteur lui a donné SA place, à un bras d'une emprise ronde : on la colle au vrai mur, sur le même rayon ; s'il doit encore un coup au toit d'avant, il l'achève
      const [x, z] = toit
      const [px, pz] = f.vise && !(l.ordres[0]?.ou && l.ordres[0].sur !== f.vise.id) ? this.L.versMonde(f.tx, f.ty) : [l.x, l.z]
      const d = Math.hypot(px - x, pz - z) || 1
      const [ux, uz] = [(px - x) / d, (pz - z) / d]
      const w = l.ordres[0]?.sorte === 'torche' ? 1.5 : 0.15 // qui jette une torche prend un peu de champ
      for (let r = d * 0.5; r < d + 4; r += 0.2)
        if (this.chemins!.libre(x + ux * r, z + uz * r)) return this.chemins!.libre(x + ux * (r + w), z + uz * (r + w)) ? [x + ux * (r + w), z + uz * (r + w)] : [x + ux * (r + 0.15), z + uz * (r + 0.15)]
    }
    if (f.etat === 'melee' && !f.heros) {
      // le moteur envoie toute une troupe au même point : à l'œil, elle s'y déploie
      const [a, r] = [f.seed * 97, Math.sqrt((f.seed * 31.7) % 1) * this.ampleur]
      const [x, z] = [l.mx + Math.cos(a) * r, l.mz + Math.sin(a) * r]
      if (this.chemins!.libre(x, z)) return [x, z]
    }
    return [l.mx, l.mz]
  }
  /** l'ouvrage qu'il abat : celui où il doit encore un coup, sinon celui que le moteur lui montre */
  private chantier(l: Suivi): readonly [number, number] | undefined {
    return l.ordres[0]?.ou ?? (l.f.vise ? this.L.versMonde(l.f.vise.x, l.f.vise.y) : undefined)
  }
  /** un mur debout entre ces deux-là : on ne se bat pas au travers, on fait d'abord le tour */
  private separes(b: BattleState, p: Duelliste, q: Duelliste): boolean {
    const R = this.L.rayon
    if (!this.plan.h || this.rayonDe(p.x, p.z) < R === this.rayonDe(q.x, q.z) < R) return false
    const a = this.angleDe(p.x, p.z)
    return !b.secteurs.some((c) => c.breche && Math.abs(ecart(a, c.angle)) * R < 4.5)
  }
  /** à portée de celui qu'il doit frapper */
  private aborder(l: Suivi, v: Duelliste): [number, number] {
    const [dx, dz] = [l.x - v.x, l.z - v.z]
    const d = Math.hypot(dx, dz) || 1
    const e = Math.min(d, allonge(l, v) + 0.05)
    return [v.x + (dx / d) * e, v.z + (dz / d) * e]
  }
  /** à longueur d'arme de l'autre, en tournant un peu, sans trop s'éloigner de (cx, cz) */
  private tenirEnRespect(l: Suivi, v: Suivi, cx: number, cz: number, recul: number): [number, number] {
    let [dx, dz] = [l.x - v.x, l.z - v.z]
    const d = Math.hypot(dx, dz) || 1
    dx /= d
    dz /= d
    const e = allonge(l, v) + recul * 0.6 + (l.coup < 0 && l.pause > 0.45 ? 0.16 : 0)
    // les deux tournent dans le même sens : ils se guettent
    const w = Math.sin((this.image_ > 0 ? this.o.temps() : 0) * 0.55 + (l.f.seed + v.f.seed) * 20) * 0.3
    const x = v.x + dx * e - dz * w
    const z = v.z + dz * e + dx * w
    const h = Math.hypot(cx - x, cz - z)
    // le moteur les entasse sur quelques pas ; tant qu'on est dans la mêlée, rien ne presse d'y revenir
    const k = h > Math.max(0.01, this.ampleur) ? Math.min(0.35, h * 0.18) / h : 0
    return [x + (cx - x) * k, z + (cz - z) * k]
  }
  /** le combat fini, on acclame ; puis les défenseurs gagnent la caserne, les pillards la plaine */
  private rentrer(l: Suivi): [number, number] {
    // les vaincus encore debout n'attendent pas la fin des chants
    if (this.fin < (l.f.camp === this.gagne ? ACCLAME : 0.2) + l.f.seed * (l.f.camp === this.gagne ? 2.5 : 1)) return [l.x, l.z]
    if (l.f.camp === 'attaque') {
      return this.auLoin(l)
    }
    // l'attelage poursuit les fuyards dans la plaine
    if (l.f.type === 'char') return this.auLoin(l)
    const p = this.chezLui(l)
    if (p) return [p[0], p[1]]
    // ni caserne ni toit debout : ils regagnent leurs champs
    return this.auLoin(l)
  }

  /** la plaine, droit devant l'ouverture qu'il prend : une fois dehors, il n'a pas la ville à contourner */
  private auLoin(l: Suivi): [number, number] {
    l.exode ??= this.issueDe(l)
    return this.polaire(l.exode + (l.f.seed - 0.5) * 0.35, this.L.rayon + 30)
  }
  /** par où l'on quitte la place : la brèche la plus proche, ou droit devant soi si l'on est déjà hors les murs */
  private issueDe(l: Suivi): number {
    const { L } = this
    const secteurs = this.derniere?.b.secteurs ?? []
    const a = this.angleDe(l.x, l.z)
    const dehors = this.rayonDe(l.x, l.z) > L.rayon
    // un affût préfère la route de la porte, si elle est ouverte
    if (l.f.type === 'belier' && !dehors && secteurs.some((q) => q.breche && Math.abs(ecart(q.angle, L.porte)) < 0.1)) return L.porte
    let p = (l.f.camp === 'defense' ? this.o.defense?.passage : null) ?? L.porte
    let e = 9
    for (const q of secteurs)
      if ((dehors || q.breche) && Math.abs(ecart(a, q.angle)) < e) [p, e] = [q.angle, Math.abs(ecart(a, q.angle))]
    return p
  }

  /** à qui l'exercice, à qui la caserne : chacun prend la place la plus proche, et n'en change plus */
  private repartir(b: BattleState): void {
    this.ordre = true
    const libres = (this.logis?.places ?? []).map((p, i) => ({ p, i }))
    let premier = true
    let tour = 0
    const nb = Math.max(1, this.logis?.portes.length ?? 1)
    for (const allie of [false, true])
      for (const f of b.fighters) {
        const l = this.suivis.get(f.id)
        if (!l || l.mort >= 0 || f.camp !== 'defense' || !f.allie !== !allie) continue
        l.numero = -1
        l.seuil = tour++ % nb
        if (f.heros || f.type === 'char' || f.type === 'archer' || f.type === 'frondeur') continue
        // l'étendard rentre à la caserne avec celui qui le porte
        if (premier) {
          premier = false
          continue
        }
        let k = -1
        let e = 1e9
        libres.forEach((q, j) => {
          const d = Math.hypot(q.p[0] - l.x, q.p[1] - l.z)
          if (d < e) [k, e] = [j, d]
        })
        if (k >= 0) l.numero = libres.splice(k, 1)[0].i
      }
  }
  /** la place qui l'attend, ou null : il rentre alors par la porte de la caserne */
  private poste(l: Suivi): [number, number, number] | null {
    if (l.f.heros) return this.logis?.heros(l.f.heros) ?? null
    return (this.ordre && this.logis?.places[l.numero]) || null
  }
  /** l'instructeur, l'homme sans vis-à-vis et les héros se tiennent au repos */
  private enGarde(l: Suivi): boolean {
    const p = this.logis?.places ?? []
    return !l.f.heros && !!p[l.numero] && p[l.numero][2] !== Math.PI && (l.numero > 0 || p.length < 5)
  }
  private chezLui(l: Suivi): [number, number] | null {
    const p = this.poste(l)
    if (p) return [p[0], p[1]]
    const q = this.logis?.portes[l.seuil]
    return q ? [q.x, q.z] : null
  }
  /** l'affût dans la place : il roule par les rues comme un homme y marche, sans traverser les étals */
  private rouler(b: BattleState, l: Suivi, n: number, dt: number): void {
    const ch = this.chemins!
    ;[l.gx, l.gz] = this.fin > 0 ? this.rentrer(l) : ch.sortie(l.mx, l.mz)
    this.cheminer(b, l, n)
    const [dx, dz] = [l.wx - l.x, l.wz - l.z]
    const d = Math.hypot(dx, dz)
    if (d < 0.05) return
    // deux affûts ne passent pas de front : celui de derrière attend
    if (this.fin > 0) {
      const reste = (q: Suivi) => Math.hypot(l.gx - q.x, l.gz - q.z)
      for (const q of this.suivis.values())
        if (q !== l && q.f.type === 'belier' && q.mort < 0 && !q.parti && Math.hypot(q.x - l.x, q.z - l.z) < 4.6 && (reste(q) - reste(l) || (q.f.id < l.f.id ? -1 : 1)) < 0) return
    }
    const pas = Math.min(d, dt * Math.min(l.allure, 2.6))
    this.avancer(l, (dx / d) * pas, (dz / d) * pas, n, ch, dt)
  }
  /** les derniers pas : on se range au cordeau, ou l'on passe le seuil. Vrai s'il n'a plus à chercher son chemin. */
  private prendrePlace(l: Suivi, dt: number): boolean {
    if (this.fin <= ACCLAME || l.f.camp !== 'defense' || l.f.type === 'char') return false
    const p = this.poste(l)
    const q = this.logis?.portes[l.seuil]
    if (l.entre > 0 && q) {
      // d'abord bien en face de la porte, puis dedans
      const pas = dt * 1.3
      const [ex, ez] = [q.x - l.x, q.z - l.z]
      const e = Math.hypot(ex, ez)
      if (l.entre < 0.01 && e > 0.06) {
        const k = Math.min(1, pas / e)
        l.x += ex * k
        l.z += ez * k
        l.but = Math.atan2(ex, ez)
      } else {
        l.entre += pas
        l.x += q.dx * pas
        l.z += q.dz * pas
        if (l.entre > 2) l.parti = true
      }
    } else if (p && (l.rendu || Math.hypot(p[0] - l.x, p[1] - l.z) < (l.bloque > PATIENCE ? 1.8 : 0.9))) {
      // les derniers pas se font sans que les voisins l'en écartent
      l.bloque = 9
      const [dx, dz] = [p[0] - l.x, p[1] - l.z]
      const d = Math.hypot(dx, dz)
      const k = d < 1e-4 ? 1 : Math.min(1, (dt * 1.1) / d)
      l.x += dx * k
      l.z += dz * k
      l.but = p[2]
      l.rendu = l.rendu || (d < 0.02 && Math.abs(ecart(p[2], l.lacet)) < 0.03 && l.garde > 0.99 === this.enGarde(l))
    } else if (!p && q && Math.hypot(q.x - l.x, q.z - l.z) < 0.6) l.entre = 1e-3
    else {
      // une presse, un râtelier sur sa route : s'il n'avance plus, il se faufile
      let e = 0
      let [x, z] = [l.x, l.z]
      for (let i = 0; i < l.route.length; i += 2) {
        e += Math.hypot(l.route[i] - x, l.route[i + 1] - z)
        ;[x, z] = [l.route[i], l.route[i + 1]]
      }
      const but = p ?? (q ? [q.x, q.z] : [x, z])
      e += Math.hypot(but[0] - x, but[1] - z)
      if (l.bloque < PATIENCE) l.bloque += dt
      if (e < l.pres - 0.25) [l.pres, l.bloque] = [e, l.bloque < PATIENCE ? 0 : l.bloque]
      return false
    }
    l.vx = l.vz = 0
    l.gx = l.wx = l.x
    l.gz = l.wz = l.z
    return true
  }
  /** les tireurs du rempart gagnent la tour la plus proche par le chemin de ronde */
  private longer(b: BattleState, l: Suivi, n: number, dt: number): boolean {
    if (this.fin < ACCLAME + l.f.seed * 4) return false
    if (l.ronde === null) {
      l.ronde = this.angleDe(l.x, l.z)
      l.tour = tourProche(this.plan.guets, b.secteurs.filter((q) => q.breche).map((q) => q.angle), l.ronde)
    }
    // ni tour ni passage : il descend, et rentre avec les autres
    if (l.tour === null) {
      this.quitterLeMur(b, l, n)
      l.f = { ...l.f, etat: 'melee' }
      b.fighters[b.fighters.findIndex((f) => f.id === l.f.id)] = l.f
      return true
    }
    const e = ecart(l.tour, l.ronde)
    const r = mix(this.rayonDe(l.x, l.z), (this.plan.r0 + this.plan.r1) / 2, 1 - Math.exp(-dt * 2))
    const pas = (PAS_DE_RONDE * dt) / this.L.rayon
    l.ronde += Math.sign(e) * Math.min(Math.abs(e), pas)
    ;[l.x, l.z] = this.polaire(l.ronde, r)
    if (Math.abs(e) <= pas) l.parti = true
    return true
  }

  /** le héros et le champion se trouvent : on leur fait place ; l'un tombé, un temps de silence et la mêlée reprend */
  private opposer(): void {
    const c = this.duels.champions
    if (c) {
      const [a, d] = [c.a as Suivi, c.b as Suivi]
      const loin = (l: Suivi) => Math.hypot(l.x - l.mx, l.z - l.mz) > DEFI
      // la bataille finie, seul s'achève le duel que le moteur a tranché
      const tranche = a.f.hp <= 0 || d.f.hp <= 0
      const las = !c.perdu && !tranche && (a.f.etat === 'fuite' || d.f.etat === 'fuite' || loin(a) || loin(d) || (c.phase === 'approche' && c.age > 9) || this.fin > 0)
      if (c.fini > 2.6 || las || this.suivis.get(a.f.id) !== a || this.suivis.get(d.f.id) !== d) this.duels.champions = null
      return
    }
    if (this.fin > 0) return
    const pret = (l: Suivi) => (l.modele === 'champion' || l.modele === 'heros') && vaillant(l) && l.f.etat === 'melee' && !l.occupe && !l.neuf && l.haut < 0.05
    const mur = this.plan.h > 0
    for (const a of this.suivis.values()) {
      if (a.f.camp !== 'attaque' || !pret(a)) continue
      const preux = [...this.suivis.values()].filter((d) => d.f.camp === 'defense' && pret(d) && Math.hypot(a.x - d.x, a.z - d.z) < DEFI)
      preux.sort((p, q) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(a.x - q.x, a.z - q.z))
      for (const d of preux) {
        // le milieu d'un terrain où l'on puisse tourner, et que nul mur ne coupe
        const [mx, mz] = [(a.x + d.x) / 2, (a.z + d.z) / 2]
        const dehors = this.rayonDe(d.x, d.z) > this.L.rayon
        let lieu: [number, number] | null = null
        for (let i = 0; i < 70 && !lieu; i++) {
          const [x, z] = [mx + Math.cos(i * 2.4) * i * 0.12, mz + Math.sin(i * 2.4) * i * 0.12]
          if (mur && (dehors ? this.rayonDe(x, z) < this.L.rayon + 5 : this.rayonDe(x, z) > this.L.rayon - 5.5)) continue
          if ([0, 1, 2, 3, 4, 5].every((k) => this.chemins!.libre(x + Math.cos(k * 1.05) * 1.7, z + Math.sin(k * 1.05) * 1.7))) lieu = [x, z]
        }
        if (!lieu) continue
        this.duels.champions = new Affrontement(a, d, ...lieu, Math.atan2(a.z - d.z, a.x - d.x))
        a.cri = 1.4
        d.cri = 1.8
        return
      }
    }
  }

  /** le prochain pas vers son but, en contournant ce qui barre la route ; et l'allure qu'il y met */
  private cheminer(b: BattleState, l: Suivi, n: number): void {
    const { L } = this
    const { x, z, gx, gz } = l
    let vx = gx
    let vz = gz
    const r = this.rayonDe(x, z)
    const rg = this.rayonDe(gx, gz)
    const dedans = L.rayon - 1.9
    const dehors = L.rayon + 1.9
    l.direct = true
    const a = this.angleDe(x, z)
    // au pied d'un mur entier on est d'un côté ou de l'autre ; dans une ouverture, on n'a pas fini de passer
    const ouvert = n > 0 && (Math.abs(ecart(a, L.porte)) * L.rayon < 2.2 || b.secteurs.some((q) => q.breche && Math.abs(ecart(a, q.angle)) * L.rayon < 2.2))
    if (n > 0 && ((r > (ouvert ? dedans : L.rayon) && rg < dedans) || (r < (ouvert ? dehors : L.rayon) && rg > dehors))) {
      // d'un côté du mur à l'autre : par la brèche la plus proche, sinon par la porte
      // les nôtres ont leur poterne quand on l'ouvre : étroite, on y passe un par un
      const derobee = l.f.camp === 'defense' ? (this.o.defense?.passage ?? null) : null
      let p = derobee ?? L.porte
      let e = 9
      for (const q of b.secteurs)
        if (q.breche && Math.abs(ecart(a, q.angle)) < e) {
          e = Math.abs(ecart(a, q.angle))
          p = q.angle
        }
      // qui s'en va sort du côté où il va
      if (l.exode !== null && rg > dehors) p = l.exode
      const etroit = p === derobee
      const voie = etroit ? null : this.voie(p, l)
      const c = voie === null ? p + (l.f.seed - 0.5) * (etroit ? 0.012 : 0.085) : voie + (l.f.seed - 0.5) * 0.008
      const entre = rg < dedans
      const seuil = entre ? dehors : dedans
      const devant = voie === null ? Math.abs(ecart(a, p)) * L.rayon < (etroit ? 0.6 : 1.75) : Math.abs(ecart(a, c)) * L.rayon < 0.45
      // passé le milieu de l'embrasure, on finit de traverser : reculer pour se remettre en voie boucherait tout
      const engage = ouvert && (entre ? r < L.rayon : r > L.rayon)
      ;[vx, vz] = this.polaire(c, !engage && ((entre ? r > seuil + 0.3 : r < seuil - 0.3) || !devant) ? seuil : entre ? dedans - 0.6 : dehors + 0.6)
      l.direct = false
    }
    const ch = this.chemins!
    if (r < L.rayon) {
      if (ch.voit(x, z, vx, vz)) l.route.length = 0
      else {
        // poussé hors de son tracé, il ne voit plus l'angle à tourner : on le lui refait
        const perdu = l.route.length > 0 && this.image_ > l.guide && ((this.image_ + Math.floor(l.f.seed * 64)) & 15) === 0 && !ch.voit(x, z, l.route[0], l.route[1])
        if ((l.route.length === 0 || perdu || Math.hypot(vx - l.rx, vz - l.rz) > Math.max(1.5, Math.hypot(vx - x, vz - z) * 0.3)) && this.credit > 0 && (this.image_ > l.guide || (l.route.length === 0 && !l.vain))) {
          this.credit--
          l.route = ch.route(x, z, vx, vz)
          l.guide = this.image_ + 24
          l.vain = l.route.length === 0
          l.rx = vx
          l.rz = vz
        }
        while (l.route.length > 2 && Math.hypot(l.route[0] - x, l.route[1] - z) < 0.35) l.route.splice(0, 2)
        // au coin d'une maison, la foule n'a pas à toucher la même pierre : on coupe dès qu'on voit la suite
        if (l.route.length > 2 && ((this.image_ + Math.floor(l.f.seed * 64)) & 3) === 0 && Math.hypot(l.route[0] - x, l.route[1] - z) < 3 && ch.voit(x, z, l.route[2], l.route[3])) l.route.splice(0, 2)
        l.direct &&= l.route.length === 2
        if (l.route.length) [vx, vz] = l.route
        else [vx, vz] = [x, z]
      }
    } else if (r > L.rayon + 4) [vx, vz] = this.contourner(l, vx, vz)
    if (l.direct && l.front === null && !l.rival) {
      // une troupe qui court s'étale : chacun sa ligne
      const d = Math.hypot(vx - x, vz - z)
      const e = (((l.f.seed * 43.3) % 1) - 0.5) * Math.min(1, Math.max(0, d - 3) * 0.2) * 1.8
      vx += ((vz - z) / Math.max(1, d)) * e
      vz -= ((vx - x) / Math.max(1, d)) * e
    }
    l.wx = vx
    l.wz = vz
    const moteur = l.u < 1 ? Math.hypot(l.bx - l.ax, l.bz - l.az) / this.pas : 0
    const loin = Math.hypot(gx - x, gz - z)
    const max = l.f.type === 'char' ? GALOP : l.f.etat === 'fuite' ? COURSE + 0.6 : COURSE
    // il presse le pas pour regagner sa place ; en ligne, face à l'autre, on se range sans courir
    l.allure = l.rival && loin < 2.5 ? 2.1 : borne(moteur * 0.95 + loin * 0.75, 1.5, max)
    if (l.ordres[0]?.v && l.modele !== 'peltaste') l.allure = Math.max(l.allure, Math.min(max, 2.4 + loin * 1.6))
    if (l.mal > 1) l.allure *= 0.86
    if (this.fin > 0) l.allure = l.f.camp !== this.gagne ? 5 : l.f.camp === 'attaque' ? 4.2 : l.f.type === 'char' ? 6 : borne(0.9 + loin * 0.09, 1.35, 2.9) + l.f.seed * 0.3
    if (this.duels.champions?.a_(l)) l.allure = { approche: 4.2, jauge: 2, passe: 3 }[this.duels.champions.phase]
  }
  /** par où l'on passe quand un bélier encombre l'ouverture `p` ; `null` si elle est nette */
  private voie(p: number, l: Suivi): number | null {
    const { L } = this
    // un affût ne se gêne pas lui-même, et n'a que les épaves à éviter : derrière un autre, il attend
    const roule = l.f.type === 'belier'
    const v = roule ? undefined : this.voies.get(p)
    if (v?.image === this.image_) return v.c
    const S: number[] = []
    for (const [x, z, q] of this.affuts) {
      if (roule && (q === l || q.mort < 0)) continue
      const s = ecart(this.angleDe(x, z), p) * L.rayon
      if (Math.abs(this.rayonDe(x, z) - L.rayon) < 3.4 && Math.abs(s) < 3) S.push(s)
    }
    let c: number | null = null
    if (S.length) {
      let mieux = -1
      for (let i = -5; i <= 5; i++) {
        const q = i * 0.29
        const e = Math.min(1.5, ...S.map((s) => Math.abs(q - s))) - Math.abs(q) * 0.05
        if (e > mieux) [mieux, c] = [e, p + q / L.rayon]
      }
    }
    if (!roule) this.voies.set(p, { image: this.image_, c })
    return c
  }
  /** hors les murs, un tronc ou une borne se contourne à vue */
  private contourner(l: Suivi, vx: number, vz: number): [number, number] {
    const o = this.o.obstacles?.()
    if (!o) return [vx, vz]
    const d = Math.hypot(vx - l.x, vz - l.z)
    if (d < 0.8) return [vx, vz]
    const a = Math.atan2(vx - l.x, vz - l.z)
    const passe = (e: number) => o.libre(l.x + Math.sin(a + e) * 0.7, l.z + Math.cos(a + e) * 0.7, l.y) && o.libre(l.x + Math.sin(a + e) * 1.4, l.z + Math.cos(a + e) * 1.4, l.y)
    if ((this.image_ + l.numero) % 3 === 0) {
      if (passe(0)) {
        if (--l.devieT <= 0) l.devie = 0
      } else {
        const s = l.devie ? Math.sign(l.devie) : l.f.seed < 0.5 ? -1 : 1
        l.devieT = 5
        l.devie = [0.6 * s, 1.1 * s, -0.7 * s, -1.2 * s, 1.6 * s].find(passe) ?? 0
      }
    }
    if (!l.devie) return [vx, vz]
    l.direct = false
    return [l.x + Math.sin(a + l.devie) * 2, l.z + Math.cos(a + l.devie) * 2]
  }

  /** son pan est tombé : il tombe avec, ou gagne l'escalier du bon côté de la brèche */
  private quitterLeMur(b: BattleState, l: Suivi, n: number): void {
    const { L, plan } = this
    const { x, z } = l
    const a = this.angleDe(x, z)
    const breches = b.secteurs.filter((q) => q.breche).map((q) => q.angle)
    if (breches.some((q) => Math.abs(ecart(a, q)) * L.rayon < 3.6)) {
      l.culbute = 0
      return
    }
    const h = L.ronde(n)
    let mieux: Enceinte['volees'][number] | undefined
    let c = 9
    for (const v of plan.volees) {
      const e = ecart(v.a, a)
      if (Math.abs(e) < c && !breches.some((q) => ecart(q, a) * Math.sign(e) > -0.05 && Math.abs(ecart(q, a)) < Math.abs(e) + 0.12)) {
        c = Math.abs(e)
        mieux = v
      }
    }
    const r = (plan.r0 + plan.r1) / 2
    const pas: Pas[] = []
    const pose = (u: number, q: number, y: number, volee?: number, echelle?: boolean) => {
      const [px, pz] = this.polaire(u, q)
      pas.push({ p: [px, y, pz], volee, echelle })
    }
    // l'escalier est trop loin : on jette une échelle par-dessus la ronde, chacun à la sienne ou presque
    const jetee = !mieux || c * L.rayon > 5
    if (jetee) mieux = undefined
    const droite = mieux && !mieux.echelle ? mieux : undefined
    const but = droite ? (droite.a1 + droite.a2) / 2 : mieux ? mieux.a : this.jeter(a, plan.r0 - 0.42)
    const e = ecart(but, a)
    const nb = Math.ceil(Math.abs(e) / 0.05)
    for (let i = 0; i <= nb; i++) pose(a + (e * i) / Math.max(1, nb), r, h)
    if (droite) {
      const m = (droite.r0 + droite.r1) / 2
      const i = plan.volees.indexOf(droite)
      pose(but, m, h)
      for (let k = 0; k <= 6; k++) pose(mix(droite.a1, droite.a0 - 0.02, k / 6), m, 0, i)
    } else {
      // pas de marches : il enjambe et descend une échelle
      const q = mieux ? mieux.r0 - 0.1 : plan.r0 - 0.42
      pose(but, plan.r0, h)
      pose(but, q, h, undefined, true)
      pose(but, q, 0, undefined, true)
      pose(but, q - 0.5, 0)
    }
    l.descente = pas
  }
  /** l'échelle de corde la plus proche, ou une nouvelle */
  private jeter(a: number, r: number): number {
    const e = this.cordes.find((q) => Math.abs(ecart(q.a, a)) * this.L.rayon < 0.8)
    if (e) return e.a
    let c = a
    // ni dans un escalier, ni contre une maison
    const libre = (u: number) => this.chemins!.libre(...this.polaire(u, r - 0.7)) && !this.plan.volees.some((v) => ecart(u, v.a0) > -0.02 && ecart(u, v.a2) < 0.02) && !this.plan.guets.some((g) => Math.abs(ecart(u, g.a)) * this.L.rayon < g.w / 2 + 0.3)
    for (const d of [0, 0.03, -0.03, 0.06, -0.06, 0.09, -0.09, 0.13, -0.13])
      if (libre(a + d)) {
        c = a + d
        break
      }
    this.cordes.push({ a: c, r, age: 0 })
    return c
  }
  private descendre(l: Suivi, n: number, dt: number): void {
    const D = l.descente!
    // l'escalier et l'échelle se prennent à la file : on laisse passer celui qui est devant
    let gene = 1
    const d0 = Math.hypot(D[0].p[0] - l.x, D[0].p[2] - l.z)
    for (const q of this.suivis.values()) {
      if (q === l || !q.descente || q.mort >= 0 || Math.abs(q.y - l.y) > (D[0].echelle ? 1.5 : 0.7)) continue
      if (Math.hypot(q.x - l.x, q.z - l.z) > 0.75) continue
      const avance = D.length - q.descente.length || (D[0].echelle ? l.y - q.y : d0 - Math.hypot(q.descente[0].p[0] - q.x, q.descente[0].p[2] - q.z)) || (q.f.id < l.f.id ? 1 : -1)
      if (avance > 0) gene = 0
    }
    const h = this.L.ronde(n)
    // une image longue franchit plusieurs points : on dépense tout son temps, pas plus
    for (let reste = dt; reste > 1e-4 && D.length; ) {
      const { p, volee, echelle } = D[0]
      const dy = echelle ? p[1] - l.y : 0
      const d = Math.hypot(p[0] - l.x, dy, p[2] - l.z)
      const v = (echelle ? 3 : volee !== undefined ? 3 : 5) * gene
      const k = d < 1e-4 ? 1 : Math.min(1, (v * reste) / d)
      l.x += (p[0] - l.x) * k
      l.z += (p[2] - l.z) * k
      const marches = volee === undefined ? undefined : this.plan.volees[volee]
      if (echelle) {
        l.y += dy * k
        l.haut = Math.max(0.06, l.y)
        l.foulee += Math.abs(dy * k) * 9
      } else {
        l.haut = 0
        l.y = mix(l.y, marches ? hauteurVolee(marches, this.angleDe(l.x, l.z), h) : p[1], 1 - Math.exp(-dt * 14))
      }
      if (k < 1) break
      reste -= v > 0 ? d / v : reste
      D.shift()
    }
    if (!D.length) {
      l.descente = null
      l.haut = 0
    }
  }

  /**
   * Le moteur entasse les tireurs en deux ou quatre points, dont certains tombent
   * dans la maçonnerie d'une tour. On les aligne sur le chemin de ronde, au plus
   * près de leur poste, à côté de la tour.
   */
  private creneau(b: BattleState, l: Suivi, n: number): [number, number] {
    const a0 = this.angleDe(l.mx, l.mz)
    // le poste vrai, débarrassé du flottement du moteur
    const poste = postesArchers(b.geo, n).map((p) => this.angleDe(...this.L.versMonde(p.x, p.y))).reduce((u, v) => (Math.abs(ecart(v, a0)) < Math.abs(ecart(u, a0)) ? v : u))
    const nb = n >= 3 ? 4 : 2
    const k = Math.floor(l.creneau / nb)
    const front = n >= 3 ? 2 : 4
    let a = poste + ((k % front) - (front - 1) / 2) * 0.02
    for (const g of this.plan.guets) {
      const demi = (g.w / 2 + 0.45) / this.L.rayon
      if (Math.abs(ecart(poste, g.a)) > demi) continue
      a = g.a + (Math.sign(ecart(poste, g.a)) || 1) * (demi + (k % front) * 0.02)
    }
    let r = this.plan.r1 - Math.floor(k / front) * 0.55
    // un râtelier ou un brasero l'écarte du parapet
    for (const q of this.plan.saillies) if (q.v1 !== undefined && Math.abs(ecart(a, q.a)) * this.L.rayon < q.d + 0.15) r = Math.min(r, this.L.rayon + q.v1 - 0.2)
    r = Math.max(r, this.plan.r0)
    return this.polaire(a, r)
  }

  /** où se tient un homme sur son échelle, à la hauteur h */
  private pied(n: number, h: number): number {
    return this.L.rayon + this.plan.e + 0.46 + (this.L.ronde(n) + 1.15 - h) * ECHELLE.pente
  }
  /** un assaillant du premier rang sur deux dresse une échelle, là où le mur est nu */
  private dresser(l: Suivi, r: number, a: number): void {
    if (this.gagne || l.f.heros || l.f.type === 'belier' || l.f.type === 'mercenaire' || l.f.seed < 0.35 || r > this.L.rayon + 3.3) return
    if (Math.abs(ecart(a, this.L.porte)) < 0.09 || this.plan.guets.some((g) => Math.abs(ecart(a, g.a)) * this.L.rayon < g.w / 2 + 0.35)) return
    let e = this.echelles.find((q) => Math.abs(ecart(q.a, a)) < 0.05)
    if (e && e.chute > 0) return
    if (e && [...this.suivis.values()].some((q) => q.echelle === e!.a && q.mort < 0)) return
    if (!e) this.echelles.push((e = { a, age: 0, chute: 0, seule: 0 }))
    l.echelle = e.a
  }

  /** les voisins se poussent, l'attelage et le bélier poussent tout le monde ; chacun avance vers son prochain pas */
  private mouvoir(b: BattleState, n: number, dt: number): void {
    const R = this.rangs
    const c = this.o.chef()
    const ch = this.chemins!
    const { L } = this
    const duel = this.duels.champions
    this.coucher()
    // l'affût est long : quatre disques le bornent, épave comprise
    const { affuts } = this
    affuts.length = 0
    for (const l of this.suivis.values())
      if (l.f.type === 'belier' && l.vu === this.image_) for (let i = 0; i < 4; i++) affuts.push([l.x - Math.sin(l.lacet) * (i * 0.95 - 0.1), l.z - Math.cos(l.lacet) * (i * 0.95 - 0.1), l])
    const nb = Math.max(1, Math.ceil(dt / TRANCHE))
    const h = dt / nb
    for (let pas = 0; pas < nb; pas++) {
      for (const p of R) p.ex = p.ez = p.serreX = p.serreZ = 0
      for (let i = 0; i < R.length; i++) {
        const p = R[i]
        for (let j = i + 1; j < R.length; j++) {
          const q = R[j]
          const dx = p.x - q.x
          if (dx > 2 || dx < -2) continue
          const dz = p.z - q.z
          const face = p.rival === q || q.rival === p
          let m = p.rayon + q.rayon
          // la troupe s'ouvre devant un chef qui va à son duel ; lui ne dévie pas
          const chef = duel?.a_(p) ? 1 : duel?.a_(q) ? -1 : 0
          // dans les rangs de l'exercice, on se faufile
          if (p.bloque > PATIENCE || q.bloque > PATIENCE) m = 0.5
          if (!face) {
            if (p.f.camp !== q.f.camp) m += 0.2
            // sorti du rang pour frapper, il faut de l'air autour des coudes ; à son rang ou en route, on reste serré
            else if (p.direct && q.direct && (p.front === null || q.front === null || p.ordre || q.ordre || p.ordres.length || q.ordres.length)) m += 0.4
            // on fait cercle autour d'un héros qui se bat
            if ((p.f.heros && p.rival) || (q.f.heros && q.rival)) m += 0.35
          }
          const d = dx * dx + dz * dz
          if (d >= m * m) continue
          const e = Math.sqrt(d)
          const [ux, uz] = e < 0.02 ? [Math.cos(i * 2.4 + j), Math.sin(i * 2.4 + j)] : [dx / e, dz / e]
          const f = (m - e) * 3.4
          if (chef < 1) {
            p.ex += ux * f
            p.ez += uz * f
          }
          if (chef > -1) {
            q.ex -= ux * f
            q.ez -= uz * f
          }
          // deux corps ne tiennent pas dans le même : là, ce n'est plus une politesse
          if (e < 0.62) {
            const g = (0.62 - e) * 0.5
            p.serreX += ux * g
            p.serreZ += uz * g
            q.serreX -= ux * g
            q.serreZ -= uz * g
          }
        }
        if (duel && !duel.a_(p)) {
          const [dx, dz] = [p.x - duel.x, p.z - duel.z]
          const e = Math.hypot(dx, dz)
          if (e < CERCLE && e > 0.01) {
            p.ex += (dx / e) * (CERCLE - e) * 2.2
            p.ez += (dz / e) * (CERCLE - e) * 2.2
          }
        } else if (!duel)
          // on ne marche pas sur les morts tant qu'il y a la place de passer à côté
          for (const g of this.corps) {
            if (Math.abs(g[0] - p.x) > 2 || Math.abs(g[1] - p.z) > 2) continue
            const [e, ux, uz] = this.ecartDuCorps(g, p.x, p.z)
            if (e >= 0.44) continue
            p.ex += ux * (0.44 - e) * 5
            p.ez += uz * (0.44 - e) * 5
          }
        for (const [x, z] of affuts) {
          const [dx, dz] = [p.x - x, p.z - z]
          const e = Math.hypot(dx, dz)
          // dans l'embrasure, on le frôle : il n'y a pas d'autre passage
          const large = n > 0 && Math.abs(this.rayonDe(p.x, p.z) - L.rayon) < 3 ? 0.85 : 1.35
          if (e < large && e > 0.01) {
            p.ex += (dx / e) * (large - e) * 7
            p.ez += (dz / e) * (large - e) * 7
          }
        }
        if (c && Math.abs(c.py - p.y) < 1.5) {
          const [dx, dz] = [p.x - c.px, p.z - c.pz]
          const e = Math.hypot(dx, dz)
          if (e < 0.95 && e > 0.01) {
            p.ex += (dx / e) * (0.95 - e) * 8
            p.ez += (dz / e) * (0.95 - e) * 8
          }
        }
      }
      for (const p of R) {
        if (p.rendu || p.entre > 0) continue
        const dx = p.wx - p.x
        const dz = p.wz - p.z
        const d = Math.hypot(dx, dz)
        if (p.bloque > PATIENCE) {
          const k = d > 0.01 ? Math.min(1, (1.3 * h) / d) : 0
          p.x += dx * k
          p.z += dz * k
          p.vx = p.vz = 0
          continue
        }
        // arrivé, on ne piétine pas : il faut un vrai écart pour se remettre en marche
        p.va = !p.direct || d > (p.va ? 0.07 : p.rival ? 0.17 : 0.34)
        let v = p.va ? (p.direct ? Math.min(p.allure, d * 3.2 + 0.12) : p.allure) : 0
        // campé sur ses jambes pour frapper ou parer
        if ((p.coup >= 0 && p.coup < 0.75) || p.reacU >= 0 || (p.sursis >= 0 && !duel?.a_(p))) v *= 0.35
        let vx = d > 1e-3 ? (dx / d) * v : 0
        let vz = d > 1e-3 ? (dz / d) * v : 0
        const e = Math.hypot(p.ex, p.ez)
        // la place est prise : on attend derrière, on n'insiste pas
        if (e > 0.6 && p.direct && d < 3 && !p.rival) {
          vx *= 0.25
          vz *= 0.25
        }
        const k = e > 2.6 ? 2.6 / e : e < 0.22 && !p.va ? 0 : 1
        vx += p.ex * k
        vz += p.ez * k
        const max = Math.max(p.allure, 2.4)
        const s = Math.hypot(vx, vz)
        if (s > max) {
          vx *= max / s
          vz *= max / s
        }
        const [ax, az] = [vx - p.vx, vz - p.vz]
        const a = Math.hypot(ax, az)
        const q = a > ELAN * h ? (ELAN * h) / a : 1
        p.vx += ax * q
        p.vz += az * q
        const g = Math.hypot(p.serreX, p.serreZ)
        const u = g > 2.6 * h ? (2.6 * h) / g : 1
        const [mx, mz] = [p.vx * h + p.serreX * u, p.vz * h + p.serreZ * u]
        // bousculé en plein galop, nul ne va plus vite que ses jambes
        const trop = Math.min(1, ((GALOP + 0.8) * h) / Math.max(1e-6, Math.hypot(mx, mz)))
        this.avancer(p, mx * trop, mz * trop, n, ch, h)
      }
    }
    // celui qui tombe glisse encore un peu sur sa lancée
    for (const l of this.suivis.values())
      if (l.mort >= 0 && l.mort < 1 && l.vu === this.image_ && (l.vx || l.vz)) {
        const k = Math.exp(-dt * 5)
        const [x, z] = [l.x + l.vx * dt, l.z + l.vz * dt]
        if (this.rayonDe(x, z) < L.rayon ? ch.libre(x, z) : n === 0 || b.secteurs.every((q) => !q.breche) === false || this.rayonDe(x, z) > this.face(this.angleDe(x, z)) + 0.3) [l.x, l.z] = [x, z]
        l.vx *= k
        l.vz *= k
      }
  }
  /** où gisent les morts : pieds, tête, et ce que le corps relève sous le pas */
  private coucher(): void {
    this.corps.length = 0
    for (const l of this.suivis.values()) {
      if (l.mort < 0.4 || l.enfoui > 2 || l.perche || l.modele === 'belier' || l.modele === 'char') continue
      // à la renverse, face contre terre, ou sur un flanc : voir la chute, dans animation.ts
      const a = l.lacet + (l.chute === 0 || l.chute === 5 ? Math.PI : l.chute === 2 ? -Math.PI / 2 : l.chute === 3 ? Math.PI / 2 : 0)
      this.corps.push([l.x, l.z, l.x + Math.sin(a) * 1.15 * l.taille, l.z + Math.cos(a) * 1.15 * l.taille, l.y])
    }
  }
  /** distance d'un point à ce corps, et la direction qui s'en éloigne */
  private ecartDuCorps(g: Gisant, x: number, z: number): [number, number, number] {
    const [dx, dz] = [g[2] - g[0], g[3] - g[1]]
    const u = borne(((x - g[0]) * dx + (z - g[1]) * dz) / (dx * dx + dz * dz), 0, 1)
    const [ex, ez] = [x - g[0] - dx * u, z - g[1] - dz * u]
    const e = Math.hypot(ex, ez)
    return e > 0.01 ? [e, ex / e, ez / e] : [0, -dz, dx]
  }
  private avancer(p: Suivi, dx: number, dz: number, n: number, ch: Chemins, h: number): void {
    const { L } = this
    let x = p.x + dx
    let z = p.z + dz
    const r = this.rayonDe(x, z)
    if (r < L.rayon) {
      // contre un mur, on glisse le long de celui des deux axes qui reste ouvert
      if (!ch.libre(x, z)) {
        if (!ch.libre(p.x, p.z)) {
          const [sx, sz] = ch.sortie(p.x, p.z)
          const e = Math.hypot(sx - p.x, sz - p.z) || 1
          x = p.x + ((sx - p.x) / e) * Math.min(e, 2.5 * h)
          z = p.z + ((sz - p.z) / e) * Math.min(e, 2.5 * h)
        } else if (ch.libre(x, p.z)) {
          z = p.z
          p.vz = 0
        } else if (ch.libre(p.x, z)) {
          x = p.x
          p.vx = 0
        } else {
          x = p.x
          z = p.z
          p.vx = p.vz = 0
        }
      }
    } else if (n > 0 && p.f.camp === 'attaque' && p.f.etat === 'siege') {
      // la poussée d'un voisin n'enfonce personne dans la maçonnerie
      const a = this.angleDe(x, z)
      const m = this.face(a) + 0.5
      if (r < m) {
        const k = Math.min(m, r + 2.5 * h)
        ;[x, z] = this.polaire(a, k)
      }
    }
    p.x = x
    p.z = z
  }

  /** qui se bat avec qui : les vis-à-vis d'une ligne d'abord, puis au plus près, sans changer d'avis à tout moment */
  private apparier(b: BattleState): void {
    const duel = this.duels.champions
    this.marier(b, duel)
    if (!duel) return
    for (const l of this.suivis.values()) if (l.rival && duel.a_(l.rival)) l.rival = null
    const [p, q] = [duel.a as Suivi, duel.b as Suivi]
    if (p.mort < 0 && q.mort < 0) [p.rival, q.rival] = [q, p]
    else p.rival = q.rival = null
  }
  private marier(b: BattleState, duel: Affrontement | null): void {
    const pret = (l: Suivi) => l.vu === this.image_ && vaillant(l) && !l.occupe && l.haut < 0.05 && l.f.type !== 'belier' && l.f.type !== 'archer' && l.f.type !== 'frondeur' && l.f.hp > 0 && !(duel && Math.hypot(l.x - duel.x, l.z - duel.z) < CERCLE + 1.3)
    const D: Suivi[] = []
    const A: Suivi[] = []
    const sortie = b.ordres?.ligne === 'charge'
    for (const l of this.suivis.values()) {
      // sa vraie bataille est ailleurs : qu'il y coure, au lieu de s'attarder ici
      const ok = pret(l) && Math.hypot(l.x - l.mx, l.z - l.mz) < (l.front !== null || l.f.heros ? 15 : 9) && (l.f.etat === 'melee' || (sortie && l.f.etat === 'siege'))
      const v = l.rival
      if (v && (!ok || !vaillant(v) || v.vu !== this.image_ || Math.hypot(v.x - l.x, v.z - l.z) > 6.5)) l.rival = null
      if (ok) (l.f.camp === 'defense' ? D : A).push(l)
    }
    if (!D.length || !A.length || this.fin > 0) {
      for (const l of D) l.rival = null
      for (const l of A) l.rival = null
      return
    }
    const unir = (p: Suivi, q: Suivi) => {
      for (const l of [p.rival, q.rival]) if (l && l !== p && l !== q && (l.rival === p || l.rival === q)) l.rival = null
      p.rival = q
      q.rival = p
    }
    for (const l of A) {
      if (l.front === null) continue
      const p = this.fronts.get(l.front)?.place(l.f.id, l.f.camp, l.x, l.z)
      const v = p?.face ? this.suivis.get(p.face) : undefined
      if (v && v.rival !== l && !v.rival?.f.heros && !l.rival?.f.heros && pret(v) && Math.hypot(v.x - l.x, v.z - l.z) < 3.2) unir(l, v)
    }
    // les couples déjà formés restent ; on marie les autres par proximité
    for (const l of [...A, ...D]) {
      if (l.rival?.rival === l) continue
      const autres = l.f.camp === 'attaque' ? D : A
      let mieux: Suivi | null = null
      let c = 6
      for (const q of autres) {
        const e = Math.hypot(q.x - l.x, q.z - l.z)
        // un homme libre vaut un détour ; celui qu'on visait déjà aussi
        const pris = q.rival && q.rival !== l && q.rival.rival === q
        const v = e + (pris ? 2.2 : 0) - (l.rival === q ? 0.7 : 0)
        if (v < c) {
          c = v
          mieux = q
        }
      }
      l.rival = mieux
      if (mieux && !(mieux.rival && mieux.rival.rival === mieux)) mieux.rival = l
    }
    if (!this.carnet.actif) return
    // le moteur sait qui il fait frapper, et sur qui : c'est à celui-là qu'on fait face
    for (const l of [...A, ...D]) {
      const c = (l.ordre?.v ?? l.ordres[0]?.v ?? (l.f.cibleId ? this.suivis.get(l.f.cibleId) : undefined)) as Suivi | undefined
      if (c && c.mort < 0 && c.vu === this.image_ && c.f.camp !== l.f.camp && !c.perche && !(duel && duel.a_(c)) && Math.hypot(c.x - l.x, c.z - l.z) < 6.5 && !this.separes(b, l, c)) l.rival = c
    }
  }
  /** un coup neuf du moteur : on le donne à l'homme qui l'a porté, ou au trait qui est en l'air ; ce qui n'a pas de bras frappe sur l'heure */
  private compter(b: BattleState, c: Coup, n: number): void {
    const v = this.suivis.get(c.sur) ?? null
    const de = this.suivis.get(c.de)
    const o: Ordre<Duelliste> = { n: c.n, sur: c.sur, part: c.dmg / Math.max(1, v ? v.f.maxHp : this.pleine(b, c.sur)), dmg: c.dmg, sorte: c.sorte, tue: !!c.tue, age: 0, v }
    if (v && v.mort >= 0) return
    const vole = c.sorte === 'trait' || c.sorte === 'pierre' || c.sorte === 'torche'
    if (vole)
      for (const q of this.traits.values())
        if (q.cible === c.sur && !q.ordre && !q.fini && q.de === c.de) {
          q.ordre = o
          return
        }
    if (de && de.mort < 0 && !vole) {
      if (c.sur.startsWith('bat:') && de.f.vise) {
        o.ou = this.L.versMonde(de.f.vise.x, de.f.vise.y)
        // une fois sur quatre, il jette une torche au lieu de cogner : le toit prend feu sous nos yeux
        if (c.n % 4 === 0 && de.f.type !== 'belier') o.sorte = 'torche'
      }
      return void de.ordres.push(o)
    }
    if (v && c.de === 'bastion') {
      // du haut de la porte, on lâche des pierres sur ceux d'en bas
      const [x, z] = this.polaire(this.angleDe(v.x, v.z), this.face(this.angleDe(v.x, v.z)) - 0.2)
      return void this.traits.set(`p${c.n}`, { vu: 0, age: 0, dur: 0.55, p0: [x, this.L.ronde(n) + 1.1, z], p1: [v.x, v.y + 0.9, v.z], fleche: 0.12, k: 0.3, piece: 'gravat', cible: c.sur, ordre: o })
    }
    if (!v) {
      // un dieu, une machine : la pierre reçoit le coup là où elle est
      const i = c.sur.startsWith('pan:') ? b.secteurs[+c.sur.slice(4)] : undefined
      if (i) this.o.impact?.(c.sur, ...this.surLeMur(i.angle, 1.6, n), c.sorte, o.part)
      return
    }
    const a = de ? Math.atan2(v.x - de.x, v.z - de.z) : this.R() * TAU
    this.atteindre(v, o, Math.sin(a), Math.cos(a))
  }
  private surLeMur(a: number, y: number, n: number): V3 {
    const [x, z] = this.polaire(a, n > 0 ? this.face(a) : this.L.rayon)
    return [x, y, z]
  }
  /** la vie entière d'un pan ou d'un ouvrage, pour dire ce qu'un coup en retire */
  private pleine(b: BattleState, sur: string): number {
    const [k, id] = sur.split(':')
    if (k === 'pan') return b.secteurs[+id]?.max ?? 1
    const s = this.etat
    const o = (s?.expedition as { ouvrages?: { id: string; max: number }[] } | null | undefined)?.ouvrages?.find((q) => q.id === id)
    if (o) return o.max
    const e = s?.buildings?.[id as BuildingId]
    return e ? structureMax(id as BuildingId, e.level) : 1
  }
  /** touché sans qu'un bras le touche : une flèche, une pierre, la foudre */
  private atteindre(l: Suivi, o: Ordre<Duelliste>, dx: number, dz: number, plante = false): void {
    if (l.mort >= 0) return
    const c = ecart(Math.atan2(-dx, -dz), l.lacet)
    const cote = Math.abs(c) > 2.2 ? 3 : Math.abs(c) < 0.6 ? 0 : c > 0 ? 1 : 2
    const machine = l.f.type === 'belier' || l.f.type === 'char'
    if (o.dmg < 1 && !o.tue) {
      // au créneau, la pierre a tout pris
      this.vies.porter(l.f.id, o.part)
      return this.o.gerbe(l.x - dx * 0.5, l.y + 0.75, l.z - dz * 0.5, 2, PLATRE, 1, 0.1, 0.5)
    }
    // de face, le bouclier en prend la moitié ; couvert, presque toutes
    const pare = !machine && !l.nu && cote !== 3 && !!DEPOUILLES[l.tenue]?.[1] && this.R() < (l.abri > 0.5 ? 0.92 : cote === 2 ? 0.2 : 0.55)
    if (plante && !machine) l.fiches = planter(l.fiches, cote, pare, this.R())
    this.eclater(pare ? 'pare' : 'touche', l.x - dx * (pare ? 0.36 : 0.15), l.y + 0.85, l.z - dz * (pare ? 0.36 : 0.15), dx, dz)
    this.vies.porter(l.f.id, o.tue ? 1 : o.part)
    l.du = 0
    if (o.tue || (l.orphelin && l.attendus <= 1)) return void this.abattre(l, dx, dz, o.sorte === 'divin' || o.sorte === 'belier')
    if (machine || l.haut > 0.05 || l.ordre || l.creneau >= 0 || (l.coup > 0.3 && l.coup < 0.7)) return
    l.coup = l.retenu = -1
    l.sur = null
    l.reac = pare ? COMBAT.PARADE : o.part > 0.3 && !l.f.heros ? COMBAT.GENOU : COMBAT.TOUCHE
    l.reacU = 0
    l.reacDur = l.reac === COMBAT.GENOU ? 1 : 0.55
    l.cote = cote
    if (l.rayon > 0) {
      l.vx += dx * 0.9
      l.vz += dz * 0.9
    }
  }
  /** un trait quitte sa main vers ce point : javelot, torche, flèche en rase campagne */
  private lancer(l: Suivi, p1: V3, piece: string | undefined, o: Ordre<Duelliste> | null, cible?: string): void {
    const p0: V3 = [l.x + Math.sin(l.lacet) * 0.35, l.y + (piece ? 1.2 : 1.02) * l.taille, l.z + Math.cos(l.lacet) * 0.35]
    const d = Math.hypot(p1[0] - p0[0], p1[2] - p0[2])
    this.traits.set(`v${l.f.id}/${this.image_}`, { vu: 0, age: 0, dur: (piece === 'torcheV' ? 0.3 : piece ? 0.14 : 0.16) + d * (piece === 'torcheV' ? 0.09 : piece ? 0.055 : 0.032), p0, p1, fleche: piece === 'torcheV' ? 0.25 + d * 0.07 : Math.min(3, 0.05 + d * (piece ? 0.03 : 0.12)), k: piece === 'lanceT' ? 0.78 : piece ? 1.05 : 1.25, piece, cible, ordre: o ?? undefined })
  }

  /** ce que fait chacun : où il regarde, quand le coup part, ce qu'il encaisse */
  private agir(b: BattleState, n: number, dt: number, now: number): void {
    const parle = this.o.parle()
    const chef = this.o.chef()
    let ennemis = 0
    for (const l of this.suivis.values()) if (l.f.camp === 'attaque' && l.mort < 0 && l.f.etat !== 'fuite') ennemis++
    this.apparier(b)
    const duel = this.duels.champions
    const mur = b.ordres?.ligne === 'mur'
    const cloche = b.ordres?.tir === 'cloche'
    this.duels.battre(this.suivis.values(), dt, (q) => {
      const l = q as Suivi
      return (l.f.camp === this.nous && mur ? 0.7 : 1) * (1 - 0.45 * this.peur[l.f.camp]) * (l.front !== null && l.rang > 0 ? 0 : 1)
    })
    for (const l of this.suivis.values()) {
      if (l.vu !== this.image_ || l.parti) continue
      const f = l.f
      const att = f.camp === 'attaque'
      const r = this.rayonDe(l.x, l.z)
      const tireur = l.creneau >= 0
      // ── le sol sous ses pieds
      if (Math.abs(l.x - l.solX) + Math.abs(l.z - l.solZ) > 0.04) {
        l.solX = l.x
        l.solZ = l.z
        l.sol = this.L.hauteur(l.x, l.z, n)
      }
      let sol = l.sol
      if (l.perche) sol = this.L.ronde(n)
      // tué sur les marches il y reste ; tué sur l'échelle, il lâche les barreaux
      else if (l.descente && !(l.mort >= 0 && l.descente[0].echelle)) sol = l.y
      else if (sol < this.L.gue && f.etat === 'siege') sol = this.L.gue + 0.16 // il se tient sur ses fascines
      if (l.echelle !== null && l.mort < 0) {
        l.cycle = (l.cycle + dt) % 10
        const c = l.cycle
        const h = this.L.ronde(n) * 0.62 * lisse(1.5, 6, c) * lisse(9.6, 8, c)
        l.foulee += Math.abs(h - l.haut) * 9
        l.haut = h
        sol = Math.max(sol, h)
      } else if (!l.descente || l.mort >= 0) l.haut = 0
      if (l.culbute >= 0) {
        l.culbute += dt
        if (l.culbute > RELEVE) l.culbute = -1
      }
      // pas la place de contourner : on enjambe
      if (l.mort < 0 && l.haut === 0 && l.v > 0.3)
        for (const g of this.corps) {
          if (Math.abs(g[0] - l.x) > 2 || Math.abs(g[1] - l.z) > 2 || Math.abs(g[4] - l.y) > 0.6) continue
          const [e] = this.ecartDuCorps(g, l.x, l.z)
          if (e < 0.34) sol = Math.max(sol, g[4] + 0.17 * lisse(0.34, 0.12, e))
        }
      if (l.neuf) l.y = sol
      else if (l.y > sol + (l.vy < 0 || l.mort >= 0 ? 0.03 : 0.9) && l.haut === 0) {
        // une berge se descend, mais du haut d'une échelle on tombe
        l.vy -= dt * 11
        l.y = Math.max(sol, l.y + l.vy * dt)
      } else {
        l.vy = 0
        l.y = mix(l.y, sol, 1 - Math.exp(-dt * 12))
      }
      // ── l'allure : la foulée suit le sol parcouru
      if (l.echelle !== null && l.mort < 0) {
        const k = Math.min(1, (2.2 * dt) / Math.max(1e-4, Math.hypot(l.gx - l.x, l.gz - l.z)))
        l.x += (l.gx - l.x) * k
        l.z += (l.gz - l.z) * k
      }
      const dx = l.x - l.px
      const dz = l.z - l.pz
      const d = Math.hypot(dx, dz)
      l.px = l.x
      l.pz = l.z
      if (!l.neuf) l.v += (Math.min(10, d / Math.max(0.004, dt)) - l.v) * (1 - Math.exp(-dt * 11))
      if (l.v < 0.04) l.v = 0
      l.marche = l.mort >= 0 || l.haut > 0.05 ? 0 : foulee(l.v / l.taille)
      const cap = Math.atan2(dx, dz)
      const cotoie = d > 1e-4 ? ecart(cap, l.lacet) : 0
      const arriere = Math.abs(cotoie) > (l.biais > 5 ? 1.35 : 1.8)
      if (l.marche > 0.02 && d > 1e-4) l.foulee += (arriere ? -1 : 1) * Math.min(d / (PAR_RADIAN * l.marche * l.taille), cadence(l.marche) * dt * 1.6)
      l.roule += d * Math.cos(cotoie)
      const biais = l.v < 0.15 ? 0 : borne(arriere ? cotoie - Math.sign(cotoie) * Math.PI : cotoie, -1.5, 1.5)
      l.biais = mix(l.biais, biais, 1 - Math.exp(-dt * 12))
      l.neuf = false
      if (l.mort >= 0) {
        l.garde = Math.max(0, l.garde - dt * 3)
        continue
      }
      // ── l'adversaire
      const v = l.sur && l.coup >= 0 ? l.sur : l.rival
      const loin = v ? Math.hypot(v.x - l.x, v.z - l.z) : 1e9
      const assiege = att && f.etat === 'siege'
      const premier = assiege && !v && r < this.face(this.angleDe(l.x, l.z)) + 1.35
      const arc = !tireur && (f.type === 'archer' || f.type === 'frondeur')
      const pille = att && !arc && f.etat === 'melee' && !f.cibleId && l.v < 0.8 && this.fin === 0 && (l.ordres[0]?.ou !== undefined || (f.vise !== undefined && f.enPlace !== undefined)) && (f.type === 'belier' || Math.hypot(l.gx - l.x, l.gz - l.z) < 1.7)
      const contact = f.type === 'belier' ? assiege || pille : premier || loin < 2.35 || pille
      const c = arc && f.cibleId ? this.suivis.get(f.cibleId) : undefined
      const proie = c && c.mort < 0 ? c : undefined
      if (parle === f.id && chef) l.but = Math.atan2(chef.px - l.x, chef.pz - l.z)
      else if (f.type === 'belier' && l.va && !pille) l.but = l.v > 0.2 ? cap : l.lacet
      else if (f.type === 'belier' && !pille) l.but = Math.atan2(this.L.cx - l.mx, this.L.cz - l.mz)
      else if (l.descente && l.haut > 0.05) l.but = Math.atan2(l.x - this.L.cx, l.z - this.L.cz)
      else if (v && loin < 5 && l.v < 3) l.but = Math.atan2(v.x - l.x, v.z - l.z)
      else if (assiege) l.but = Math.atan2(this.L.cx - l.x, this.L.cz - l.z)
      else if (l.v > (l.front !== null && l.rang > 0 ? 1.5 : 0.7)) l.but = cap
      else if (tireur && l.mire !== null && !l.descente) l.but = l.mire
      else if (arc && l.ordres[0]?.v) l.but = Math.atan2(l.ordres[0].v.x - l.x, l.ordres[0].v.z - l.z)
      else if (arc && l.mire !== null && l.coup >= 0) l.but = l.mire
      else if (proie) l.but = Math.atan2(proie.x - l.x, proie.z - l.z)
      else if (pille) {
        const [x, z] = this.chantier(l)!
        if (Math.hypot(x - l.x, z - l.z) > 0.3) l.but = Math.atan2(x - l.x, z - l.z)
      } else if (l.perche) l.but = Math.atan2(l.x - this.L.cx, l.z - this.L.cz)
      else if (duel && !duel.a_(l) && Math.hypot(l.x - duel.x, l.z - duel.z) < CERCLE + 2) l.but = Math.atan2(duel.x - l.x, duel.z - l.z) // on regarde
      else if (l.entre > 0.01 && this.logis?.portes[l.seuil]) l.but = Math.atan2(this.logis.portes[l.seuil].dx, this.logis.portes[l.seuil].dz)
      else if (this.fin > ACCLAME && this.ordre && f.camp === 'defense' && Math.hypot(l.gx - l.x, l.gz - l.z) < 0.02) l.but = this.poste(l)?.[2] ?? l.but
      else if (this.fin > 0) {
        // on lève les armes vers les siens, pas vers un mur
        if (this.fin < 0.1) l.but = l.lacet
      } else if (l.front !== null && l.front !== '-1') {
        const q = b.secteurs[+l.front]
        const [x, z] = this.L.versMonde(q.x, q.y)
        const s = att ? -1 : 1
        l.but = Math.atan2((x - this.L.cx) * s, (z - this.L.cz) * s)
      } else if (!att) {
        // en ligne, face au pan le plus menacé
        const q = b.secteurs.find((e) => e.breche) ?? b.secteurs[f.secteur ?? 0] ?? b.secteurs[0]
        if (q) {
          const [x, z] = this.polaire(q.angle, this.L.rayon + 3)
          l.but = Math.atan2(x - l.x, z - l.z)
        }
      }
      const e = ecart(l.but, l.lacet)
      l.tourne = mix(l.tourne, borne(e * 9, -VOLTE, VOLTE), 1 - Math.exp(-dt * 20))
      l.lacet += Math.abs(l.tourne * dt) > Math.abs(e) && l.tourne * e > 0 ? e : l.tourne * dt
      // ── le coup que le moteur commande : au mur, à l'arc, sur un édifice. Les duels ont leur propre horloge.
      if (tireur || arc || f.type === 'belier' || premier || pille) this.commander(l, b, n, dt, now, ennemis, contact, tireur || arc, assiege, pille)
      else if (l.coup >= 0 && !l.sur) {
        // le mur n'est plus là : le bras armé retombe ; un javelot, lui, part toujours
        l.coup += (dt / l.duree) * (l.coup < 0.45 && l.sorte !== COMBAT.JET ? -1.5 : 1)
        if (l.coup >= 1 || l.coup < 0) l.coup = -1
      }
      // blessé sans qu'un duel l'explique : une flèche, une pierre
      if (!this.carnet.actif && f.hp < l.hp - f.maxHp * 0.03 && l.reacU < 0 && !(l.coup > 0.3 && l.coup < 0.7) && f.type !== 'belier' && f.type !== 'char' && !tireur) {
        const m = this.menaces.get(f.id)
        if (m && Math.abs(now - m.a) < 500) {
          const c = ecart(Math.atan2(-m.dx, -m.dz), l.lacet)
          l.du = 0
          l.coup = -1
          l.sur = null
          l.reac = l.abri > 0.7 ? COMBAT.PARADE : COMBAT.TOUCHE
          l.reacU = 0
          l.reacDur = 0.6
          l.cote = Math.abs(c) > 2.2 ? 3 : Math.abs(c) < 0.6 ? 0 : c > 0 ? 1 : 2
        }
      }
      l.hp = f.hp
      l.hausse = cloche && f.camp === this.nous ? 6 : l.perche ? 0 : 2
      l.alerte = Math.max(0, l.alerte - dt)
      l.cri = Math.max(0, l.cri - dt)
      const vainqueur = this.fin > 0 ? f.camp === this.gagne && this.fin < ACCLAME + f.seed * 2.5 : f.camp === this.vainqueur
      l.leve = borne(l.leve + ((l.cri > 0 && l.cri < 1.5) || (vainqueur && !v && l.v < 1 && l.coup < 0) ? dt : -dt) * 3.5, 0, 1)
      const calme = this.fin > 0 || f.etat === 'mort' || f.etat === 'fuite'
      // devant son vis-à-vis de l'exercice, il se remet en garde
      const loge = this.ordre && f.camp === 'defense' && this.enGarde(l) && Math.hypot(l.gx - l.x, l.gz - l.z) < 0.02
      const veille = b.phase !== 'approche' && f.seed > 0.4
      const garde = tireur || arc ? 0 : loge || (duel?.a_(l) && duel.fini === 0) ? 1 : calme ? 0 : contact || (att ? r < this.L.rayon + 19 : loin < 14 || mur || (l.front !== null && l.front !== '-1') || veille) ? (contact || l.rang === 0 || f.heros ? 1 : borne(0.75 + 0.75 * Math.sin(this.o.temps() * (0.25 + f.seed * 0.3) + f.seed * 40), 0.15, 1)) : 0
      l.garde = borne(l.garde + Math.sign(garde - l.garde) * dt * 3, 0, 1)
      if (Math.abs(garde - l.garde) < dt * 3) l.garde = garde
      // on se couvre quand les traits arrivent ; au pied du mur, un sur trois ne s'y fie jamais
      const couvre = l.coup < 0 && l.reacU < 0 && !v && !calme && f.type !== 'char' && !l.nu && (l.alerte > 0 || (assiege && n > 0 && l.v < 1 && f.seed > 0.62))
      l.abri = borne(l.abri + (couvre ? 1 : -1) * dt * 3.4, 0, 1)
      if (f.etat === 'fuite' && !l.nu && f.seed < 0.55 && l.v > 1.5 && DEPOUILLES[l.tenue]) {
        // qui jette son bouclier court plus vite
        l.nu = true
        this.jeterArme(l, 1)
      }
      if (l.v > 2.4 && this.R() < dt * (0.35 + l.v * 0.22)) this.o.gerbe(l.x - Math.sin(cap) * 0.12, l.y + 0.05, l.z - Math.cos(cap) * 0.12, 1, TERRE, 1, 0.2 + l.v * 0.025, 0.4)
    }
  }
  /** le coup armé un peu avant l'heure du moteur, pour toucher quand il touche */
  private commander(l: Suivi, b: BattleState, n: number, dt: number, now: number, ennemis: number, contact: boolean, tire: boolean, assiege: boolean, pille: boolean): void {
    const f = l.f
    // il en est au couteau : il lâche la corde, son duel le tient
    if (tire && l.ordres[0]?.v && !l.sur) l.coup = -1
    if (l.sur || (tire && l.ordres[0]?.v)) return
    const { actif } = this.carnet
    // le coup que le moteur lui a compté contre le mur ou l'ouvrage
    const du = l.ordres.find((o) => !o.v)
    const torche = du?.sorte === 'torche' || (l.coup >= 0 && l.sorte === COMBAT.JET)
    const duree = (l.duree = f.type === 'belier' ? 1.15 : tire ? 1.5 : 1)
    const impact = tire ? 0.72 : IMPACT
    const tenue = tire ? impact - 0.02 : ARME
    const partir = (u: number) => {
      l.coup = u
      l.retenu = actif && !tire ? 0 : -1
      l.sorte = gesteContre(l.modele, du?.sorte, f.seed)
    }
    if (f.nextHit !== l.nh) {
      l.nh = f.nextHit
      l.arme = false
      if (!tire && l.coup < 0 && contact && !actif) partir(0)
    }
    // le premier coup attend aussi qu'il soit en place depuis un moment
    const heure = Math.max(f.nextHit, f.enPlace === undefined ? 0 : f.enPlace + ARMEMENT)
    const pret = tire ? ennemis > 0 && b.phase !== 'fini' && this.fin === 0 && l.v < 1 && (l.perche || f.camp === 'defense' || !!f.cibleId || !!f.vise || assiege) : contact
    if (!l.arme && heure > 0 && now > heure - (duree * (actif && !tire ? tenue : impact) - 0.12) * 1000 && l.haut < 0.05 && (l.perche || !l.occupe) && pret) {
      l.arme = true
      if (l.coup < 0) partir(0)
    }
    // arrivé après l'heure : il porte alors le coup qu'il doit
    if (!tire && l.coup < 0 && du && contact && l.haut < 0.05 && !l.occupe) partir(0)
    if (l.coup < 0) return
    const avant = l.coup
    l.coup += dt / duree
    // corde tendue, l'archer attend que sa cible soit à portée, puis renonce ; et la volée part d'un seul coup
    if (tire && avant < impact && l.coup >= tenue) l.coup = l.tir > 0 && now >= l.tir ? impact : l.tir > 0 || now < f.nextHit + 900 ? tenue : 0.87
    if (tire && l.coup >= impact) l.tir = 0
    // bras levé, on attend que le coup soit compté ; s'il ne l'est pas, ce n'était qu'un essai
    if (l.retenu >= 0 && l.coup >= tenue) {
      if (du) l.retenu = -1
      else {
        l.retenu += dt
        if (l.retenu < 0.6) l.coup = tenue
        else l.retenu = -1
      }
    }
    if (avant < impact && l.coup >= impact && !tire) {
      if (torche) this.embraser(l, n, pille)
      else {
        if (assiege) this.cogner(l, n)
        this.payer(l, n, assiege, pille)
      }
    }
    if (l.coup >= 1) l.coup = l.retenu = -1
  }
  /** où son arme touche la pierre ou le bois, devant lui */
  private devant(l: Suivi, n: number, assiege: boolean): V3 {
    const d = (l.f.type === 'belier' ? 1.1 : 1.15) * l.taille
    if (assiege && n > 0) return this.surLeMur(this.angleDe(l.x, l.z), l.y + 0.85, n)
    return [l.x + Math.sin(l.lacet) * d, l.y + 0.9, l.z + Math.cos(l.lacet) * d]
  }
  /** le fer a touché l'ouvrage : on rend ce qui était dû, et l'on voit où */
  private payer(l: Suivi, n: number, assiege: boolean, pille: boolean): void {
    const p = this.devant(l, n, assiege)
    if (pille) {
      const lourd = l.f.type === 'belier'
      this.o.gerbe(...p, lourd ? 9 : 2, PLATRE, 1, lourd ? 0.45 : 0.2, lourd ? 1.4 : 0.7)
      this.o.gerbe(...p, lourd ? 12 : 5, l.sorte === COMBAT.HACHE || lourd ? BOIS : ETINCELLE, l.sorte === COMBAT.HACHE || lourd ? 1 : -1, l.sorte === COMBAT.HACHE || lourd ? 0.07 : 0.035, 2.1)
    }
    // le moteur ne nomme pas ses coups : celui-ci montre tout ce qui est dû
    if (!this.carnet.actif) this.o.impact?.(assiege ? `pan:${l.f.secteur ?? 0}` : 'bat:', ...p, l.f.type === 'belier' ? 'belier' : aLame(l.modele) ? 'lame' : 'pointe', 1)
    else this.rendre(l.ordres, p)
  }
  private rendre(ordres: Ordre<Duelliste>[], p: V3): void {
    const ici = ordres.find((o) => !o.v)?.sur
    for (let i = 0; i < ordres.length; i++) {
      const o = ordres[i]
      if (o.v || o.sur !== ici) continue
      this.o.impact?.(o.sur, ...p, o.sorte, o.part)
      ordres.splice(i--, 1)
    }
  }
  /** la torche part vers le toit ou la charpente, en tournant sur elle-même */
  private embraser(l: Suivi, n: number, pille: boolean): void {
    const i = l.ordres.findIndex((o) => !o.v)
    const o = i < 0 ? null : l.ordres.splice(i, 1)[0]
    let p: V3
    if (pille) {
      const [x, z] = o?.ou ?? this.chantier(l) ?? [l.x, l.z]
      const d = Math.hypot(x - l.x, z - l.z) || 1
      const u = Math.min(1, 3.1 / d)
      p = [l.x + (x - l.x) * u, l.y + 1.5 + this.R() * 0.9, l.z + (z - l.z) * u]
    } else p = this.surLeMur(this.angleDe(l.x, l.z), this.L.ronde(n) * (0.5 + this.R() * 0.4), n)
    this.lancer(l, p, 'torcheV', o)
  }

  /** ce qu'un coup fait jaillir, là où il porte et quand il porte */
  private eclater(genre: 'pare' | 'touche' | 'tue', x: number, y: number, z: number, dx: number, dz: number): void {
    const { gerbe } = this.o
    if (genre === 'pare') {
      gerbe(x, y, z, 8, ETINCELLE, -1, 0.055, 1.9)
      if (this.R() < 0.4) gerbe(x, y, z, 1, PLATRE, 1, 0.08, 0.3)
    } else gerbe(x + dx * 0.05, y, z + dz * 0.05, genre === 'tue' ? 3 : 2, GOUTTE, 1, 0.045, 0.5)
  }
  /** l'arme (0) ou le bouclier (1) quitte la main */
  private jeterArme(l: Suivi, quoi: 0 | 1): void {
    const k = DEPOUILLES[l.tenue]?.[quoi]
    if (!k) return
    const s = quoi ? 1 : -1
    const [c, d] = [Math.cos(l.lacet), Math.sin(l.lacet)]
    const k0 = l.taille
    // la gauche d'un homme tourné vers (sin, cos) est en (cos, -sin)
    const x = l.x + (c * s * 0.24 + d * 0.2) * k0
    const z = l.z + (-d * s * 0.24 + c * 0.2) * k0
    const v = 0.5 + this.R() * 0.9
    const a = this.R() * TAU
    if (this.tombes.length > 90) this.tombes.shift()
    this.tombes.push({ k, x, y: l.y + 0.62 * k0, z, vx: Math.cos(a) * v * 0.6 + l.vx * 0.4 + c * s * 0.5, vy: 0.9 + this.R() * 0.7, vz: Math.sin(a) * v * 0.6 + l.vz * 0.4 - d * s * 0.5, lacet: quoi ? l.lacet + s * 1.2 : l.lacet + (this.R() - 0.5) * 1.6, pente: quoi ? 0 : k === 'lanceT' ? 0.5 : 0, but: quoi ? (this.R() < 0.7 ? 1.5 : -1.5) : k === 'lanceT' ? 0.015 : 0.45, t: l.teinte, taille: k0, age: 0, sol: l.sol })
  }
  /** boucliers et lances finissent leur course, puis gisent avec les morts */
  private joncher(dt: number): void {
    const F = this.o.files
    for (const q of this.tombes) {
      q.age += dt
      // un bouclier retourné repose sur sa bosse
      const bas = q.sol + (q.k === 'lanceT' ? 0.02 : q.but < 0 ? (q.k.startsWith('huit') ? 0.15 : 0.12) * q.taille : 0.05)
      if (q.y > bas || q.vy > 0) {
        q.vy -= dt * 10
        q.x += q.vx * dt
        q.y = Math.max(bas, q.y + q.vy * dt)
        q.z += q.vz * dt
        q.lacet += dt * 1.8
        if (q.y <= bas) {
          if (q.vy < -2) this.o.gerbe(q.x, bas + 0.03, q.z, 1, TERRE, 1, 0.16, 0.3)
          q.vy = q.vy < -2 ? -q.vy * 0.25 : 0
          q.vx *= 0.4
          q.vz *= 0.4
        }
      }
      q.pente = mix(q.pente, q.but, 1 - Math.exp(-dt * (q.y > bas ? 4 : 14)))
      F[q.k]?.mettre(q.x, q.y - lisse(1e3, 1e3 + ENFOUI, q.age) * 0.3, q.z, q.lacet, q.t, q.taille, 0, q.pente)
    }
    this.tombes = this.tombes.filter((q) => q.age < 1e3 + ENFOUI)
  }

  /** le coup porte sur le mur : poussière, éclats de bois ou de pierre */
  private cogner(l: Suivi, n: number): void {
    if (n === 0) return
    const a = this.angleDe(l.x, l.z)
    if (l.f.type === 'belier' && Math.abs(ecart(a, this.L.porte)) < 0.12) this.o.defense?.belier()
    const poudre = (r: number, y: number, ...g: [number, number[], number, number, number]) => {
      const [x, z] = this.polaire(a, r)
      this.o.gerbe(x, y, z, ...g)
    }
    if (l.f.type === 'belier') {
      const x = this.L.rayon + 0.75
      poudre(x, 0.9, 9, PLATRE, 1, 0.42, 1.3)
      poudre(x, 0.9, 14, n === 4 ? ETINCELLE : [0.3, 0.19, 0.09], -1, 0.05, 2.6)
      // de l'autre côté, la porte rend sa poussière
      poudre(this.L.rayon - 0.7, 1.4, 7, PLATRE, 1, 0.36, 0.7)
    } else if (this.R() < 0.55) {
      const r = this.face(a) + 0.05
      poudre(r, l.y + 0.8, 2, PLATRE, 1, 0.16, 0.6)
      poudre(r, l.y + 0.8, 3, ETINCELLE, -1, 0.03, 1.6)
    }
  }

  private geste(l: Suivi): number {
    const f = l.f
    const u = Math.min(0.995, Math.max(0, l.coup))
    if (l.mort >= 0) return COMBAT.GARDE + Math.max(0.005, l.garde * 0.99)
    if (l.haut > 0.05) return COMBAT.GRIMPER
    if (l.creneau >= 0) {
      if (l.coup >= 0) return (f.type === 'archer' ? COMBAT.ARC : COMBAT.FRONDE) + u
      return l.leve > 0.01 ? COMBAT.ACCLAMER + l.leve * 0.99 : 0
    }
    if (l.reacU >= 0) return l.reac + Math.min(0.995, l.reacU)
    if (l.coup >= 0) {
      if (f.type === 'archer') return COMBAT.ARC + u
      if (f.type === 'frondeur') return COMBAT.FRONDE + u
      return l.sorte + u
    }
    if (l.leve > 0.01) return COMBAT.ACCLAMER + l.leve * 0.99
    if (l.abri > 0.01) return COMBAT.ABRI + l.abri * 0.99
    // qui marche de côté ou a jeté son bouclier le dit au shader par cette case
    return l.garde > 0.01 || Math.abs(l.biais) > 0.12 || l.nu || l.mal > 0 ? COMBAT.GARDE + Math.max(0.005, l.garde * 0.99) : 0
  }

  private dessiner(b: BattleState, n: number, dt: number): void {
    const F = this.o.files
    const oeil = this.o.oeil?.() ?? null
    const t = this.o.temps()
    const debout = (camp: string) => b.fighters.some((f) => f.camp === camp && f.etat !== 'mort' && f.etat !== 'fuite')
    const gagne = this.gagne !== undefined ? this.gagne : b.phase !== 'approche' && !debout('attaque') ? 'defense' : null
    this.vainqueur = gagne
    this.porteurs.length = 0
    let gisants = 0
    for (const l of this.suivis.values()) if (l.mort >= 0 && l.enfoui < 0) gisants++
    let enseigne: string | undefined
    for (const f of b.fighters) {
      const l = this.suivis.get(f.id)!
      if (l.parti) {
        // l'étendard est rentré avec son homme : il ne saute pas dans une autre main
        if (f.camp === this.nous && l.creneau < 0 && !f.heros) enseigne ??= f.id
        else if (f.camp !== this.nous && !f.heros) this.porteurs[f.secteur ?? 0] ??= f.id
        continue
      }
      // au village, un héros n'est qu'un homme parmi les siens
      if (this.ordre && f.heros && f.camp === 'defense') l.taille = Math.max(1.18, l.taille - dt * 0.02)
      let k = l.taille
      let y = l.y
      let chute = 0
      if (l.mort >= 0 && l.modele !== 'belier' && l.modele !== 'char') {
        if (gisants > GISANTS && l.enfoui < 0 && l.pose) {
          l.enfoui = 0
          gisants--
        }
        if (l.enfoui <= ENFOUI) this.gesir(l, dt)
        continue
      }
      if (l.mort >= 0) {
        const u = Math.min(1, l.mort / 0.6)
        chute = enChute(2 + (l.chute % 2), u * u)
      }
      // au loin, celui qui a rompu ou qui rentre finit par se perdre dans la plaine
      if (this.fin > 0 && l.mort < 0 && (f.camp === 'attaque' || f.type === 'char' || !this.logis?.portes.length)) {
        const u = lisse(this.L.rayon + 27.5, this.L.rayon + 18, this.rayonDe(l.x, l.z))
        if (u <= 0.02) {
          l.parti = true
          continue
        }
        k *= u
      }
      if (l.culbute >= 0) chute = l.chute * 2 + 0.97 * lisse(0, 0.5, l.culbute) * lisse(RELEVE, RELEVE - 1.1, l.culbute)
      // qui tombe n'a plus de foulée : ces deux cases disent la pente du sol, voir `enChute`
      const marche = chute > 0 ? 0 : l.marche
      const phase = chute > 0 ? 0 : (l.foulee - t * 7.5 * (0.4 + l.marche)) % TAU
      if (l.modele === 'belier') {
        this.montrerBelier(l, y, t, k / l.taille, n, dt)
        continue
      }
      // le nôtre, quand un dieu le protège ou l'échauffe, en porte la lueur
      const teinte = f.camp === b.campJoueur && l.mort < 0 && this.o.divin ? this.o.divin.benir(l.teinte) : l.teinte
      const g = this.geste(l)
      const torche = Math.floor(g) === COMBAT.JET && l.modele !== 'peltaste'
      if (chute === 0 && g >= COMBAT.ESTOC) chute = enArmes(l.biais, g < COMBAT.TOUCHE && g >= COMBAT.ARC ? l.hausse : l.reacU >= 0 ? l.cote : 0, l.nu, l.mal, torche || aLame(l.modele))
      let { x, z } = l
      if (l.modele === 'char') {
        const galop = Math.min(1.1, l.v * 0.2)
        F.char.mettre(x, y, z, l.lacet, teinte, k / l.taille, (l.roule * 2.94 - t * 7.5 * (0.4 + galop)) % TAU, galop, 0, chute)
        x += Math.sin(l.lacet) * CAISSE
        z += Math.cos(l.lacet) * CAISSE
        if (l.mort < 0) y += 0.42
        const h = garde('soldat', Math.floor(f.seed * 97), teinte)
        F[selonDistance(h.k, oeil, x, y, z)].mettre(x, y, z, l.lacet, h.t, k / l.taille, phase, 0, g, chute)
      } else F[selonDistance(l.tenue, oeil, x, y, z)].mettre(x, y, z, l.lacet, teinte, k, phase, marche, g, chute)
      if (l.fiches) this.herisser(l, oeil, x, y, z, teinte, k, phase, marche, g, chute)
      if (torche && l.coup < IMPACT) {
        F.torche.mettre(x, y, z, l.lacet, teinte, k, phase, marche, g, chute)
        // la flamme suit le poing, qui part loin derrière l'épaule
        if (this.R() < dt * 34) {
          const d = mix(0.1, -0.62, lisse(0, 0.34, l.coup)) + 1.1 * lisse(0.4, 0.52, l.coup)
          const c = -0.22 * k
          this.o.gerbe(x + Math.sin(l.lacet) * d * k + Math.cos(l.lacet) * c, y + 1.42 * k, z + Math.cos(l.lacet) * d * k - Math.sin(l.lacet) * c, 1, FLAMME, -1, 0.15, 0.5)
        }
      }
      if (l.mort < 0 && f.etat !== 'mort') {
        if (f.camp === this.nous) {
          l.g.p[0] = x
          l.g.p[1] = y
          l.g.p[2] = z
          this.gens.set(f.id, l.g)
          if (!enseigne && l.creneau < 0 && !f.heros) {
            enseigne = f.id
            F.etendardT.mettre(x, y, z, l.lacet, NEUTRE, k, phase, marche, g, chute)
          }
        } else if (!f.heros && l.haut === 0 && !this.porteurs[f.secteur ?? 0]) {
          this.porteurs[f.secteur ?? 0] = f.id
          F.etendardA.mettre(x, y, z, l.lacet, NEUTRE, k, phase, marche, g, chute)
        }
      }
      if (n >= 3 && f.etat === 'siege' && f.camp === 'attaque' && l.sol < this.L.gue) F.fascine.mettre(x, this.L.gue + 0.16, z, l.lacet, NEUTRE)
    }
    this.montrerCordes(n, dt)
    this.joncher(dt)
    for (const e of this.echelles) {
      e.age += dt
      // le pan tombe, l'échelle qui s'y appuyait part à la renverse
      if (e.chute > 0 || b.secteurs.some((q) => q.breche && Math.abs(ecart(q.angle, e.a)) < 0.2)) e.chute += dt
      else {
        // vide trop longtemps, ou l'assaut fini, on la repousse du haut du mur
        let prise = false
        for (const l of this.suivis.values()) if (l.echelle === e.a && l.mort < 0) prise = true
        e.seule = prise ? 0 : e.seule + dt
        if (e.seule > 2.5 + (Math.abs(e.a * 97) % 1) * 3) e.chute = 1e-3
      }
      if (e.chute > 14) continue
      const r = this.pied(n, 0) - 0.18
      const h = this.L.ronde(n) + 1.15 - ECHELLE.haut
      const leve = e.chute > 0 ? Math.min(1, (e.chute / 1.2) ** 2) : Math.max(0, 1 - e.age / 1.1) ** 2
      const [x, z] = this.polaire(e.a, r - h * ECHELLE.pente)
      F.echelle.mettre(x, mix(h, Math.max(h, 0) + 0.05, leve) - lisse(10, 14, e.chute) * 0.6, z, Math.atan2(-Math.cos(e.a), -Math.sin(e.a)), NEUTRE, 1, 0, 0, 0, leve)
    }
  }

  /** les flèches qu'il porte, dessinées avec ses propres gestes ; au loin, elles ne se verraient pas */
  private herisser(l: Suivi, oeil: V3 | null, x: number, y: number, z: number, t: readonly number[], k: number, phase: number, marche: number, g: number, chute: number): void {
    if (oeil && (oeil[0] - x) ** 2 + (oeil[1] - y) ** 2 + (oeil[2] - z) ** 2 > 30 * 30) return
    // la même teinte que lui, qui il est compris : sans quoi il n'aurait pas la même graine, ni la même pose, ni la même carrure
    const q = this.hampe
    q[0] = (t[0] % 4) + 16 * l.fiches
    q[1] = t[1]
    q[2] = t[2]
    this.o.files.hampes?.mettre(x, y, z, l.lacet, q, k, phase, marche, g, chute)
  }
  private hampe = [0, 0, 0]
  /** les échelles jetées du chemin de ronde vers la cour */
  private montrerCordes(n: number, dt: number): void {
    for (const c of this.cordes) {
      c.age += dt
      const u = Math.min(1, c.age / 0.35)
      const h = this.L.ronde(n) + 0.35 - ECHELLE.haut
      const [x, z] = this.polaire(c.a, c.r - 0.24)
      this.o.files.echelle.mettre(x, h + (1 - u) * 1.6, z, Math.atan2(Math.cos(c.a), Math.sin(c.a)), NEUTRE)
    }
  }
  /** un corps à terre : il tombe, touche, se pose ; son arme roule, et un jour la terre le reprend */
  private gesir(l: Suivi, dt: number): void {
    const plie = l.chute > 3 && l.chute !== 6
    const u = Math.min(1, l.mort / (l.lent ? 1.9 : plie ? 1.05 : l.chute === 6 ? 0.62 : 0.58 + (l.chute % 2) * 0.16))
    if (!l.pose || l.mort < 1.2) this.pencher(l)
    if (u > 0.5 && !l.nu && DEPOUILLES[l.tenue]) {
      l.nu = true
      if (l.mort < 2.5 && !l.pose && !l.perche) {
        this.jeterArme(l, 0)
        this.jeterArme(l, 1)
      }
    }
    if (u >= 0.9 && !l.pose) {
      l.pose = true
      if (l.mort < 2.5) this.o.gerbe(l.x, l.y + 0.08, l.z, l.lent ? 9 : 3, TERRE, 1, l.lent ? 0.55 : 0.3, l.lent ? 0.9 : 0.5)
    }
    // le corps touche, rebondit à peine, se pose
    const c = plie ? u : Math.min(1, u * u + (u > 0.92 ? 0 : 0.02))
    if (l.enfoui >= 0) l.enfoui += dt
    if (l.modele === 'belier' || l.modele === 'char') return
    // projeté, il quitte le sol
    const y = l.y - lisse(0, ENFOUI, Math.max(0, l.enfoui)) * 0.75 + (l.chute === 6 ? 2.2 * u * (1 - u) : 0)
    const oeil = this.o.oeil?.() ?? null
    const g = COMBAT.GARDE + Math.max(0.005, l.garde * 0.99)
    const chute = enChute(l.chute, c, l.nu)
    this.o.files[selonDistance(l.tenue, oeil, l.x, y, l.z)].mettre(l.x, y, l.z, l.lacet, l.teinte, l.taille, l.px_, l.pz_, g, chute)
    if (l.fiches && l.enfoui < 0) this.herisser(l, oeil, l.x, y, l.z, l.teinte, l.taille, l.px_, l.pz_, g, chute)
  }
  /** la pente du sol là où il se couche, prise des pieds à la tête et d'une épaule à l'autre */
  private pencher(l: Suivi): void {
    const n = this.derniere?.n ?? 0
    const s = Math.sin(l.lacet)
    const c = Math.cos(l.lacet)
    // en avant, en arrière, à sa gauche ou à sa droite : le corps ne s'étend que d'un côté
    const [av, co] = l.chute === 1 || l.chute === 4 ? [1, 0] : l.chute === 0 || l.chute === 5 || l.chute === 6 ? [-1, 0] : l.chute === 3 ? [0, 1] : [0, -1]
    const h = (a: number, b: number) => {
      const y = this.L.hauteur(l.x + s * a + c * b, l.z + c * a - s * b, n)
      return Math.abs(y - l.y) < 0.7 ? y : l.y
    }
    const e = 1.1 * l.taille
    const borner = (v: number) => borne(v, -0.5, 0.5)
    if (av) {
      l.pz_ = borner(((h(av * e, 0) - l.y) / e) * av)
      l.px_ = borner((h(av * e * 0.6, 0.3) - h(av * e * 0.6, -0.3)) / 0.6)
    } else {
      l.px_ = borner(((h(0, co * e) - l.y) / e) * co)
      l.pz_ = borner((h(0.3, co * e * 0.6) - h(-0.3, co * e * 0.6)) / 0.6)
    }
  }

  /** l'affût, et les six hommes qui le poussent */
  private montrerBelier(l: Suivi, y: number, t: number, k: number, n: number, dt: number): void {
    const F = this.o.files
    const mort = l.mort >= 0
    const c = Math.cos(l.lacet)
    const s = Math.sin(l.lacet)
    // l'affût brisé s'affaisse sur ses essieux
    const casse = mort ? Math.min(1, l.mort / 0.6) : 0
    if (mort && l.mort > 90) return
    // l'affût est long : il porte sur ses deux essieux, et s'incline avec la pente
    const [av, ar] = [-0.35, -2.55].map((q) => this.L.hauteur(l.x + s * q * k, l.z + c * q * k, n))
    const porte = Math.abs((av + ar) / 2 - y) < 0.7
    l.pente = mix(l.pente, porte ? borne(Math.atan2(ar - av, 2.2 * k), -0.3, 0.3) : 0, l.pente === 0 ? 1 : 1 - Math.exp(-dt * 9))
    const sol = porte ? (av + ar) / 2 - Math.sin(l.pente) * 1.45 * k : y
    if (mort && !l.brise) {
      // les essieux cèdent : planches et peaux volent, la poussière monte
      l.brise = true
      if (l.mort < 1) {
        for (let i = 0; i < 16; i++) {
          const v = 1 + this.R() * 2.2
          const a = this.R() * TAU
          this.eclats.push({ x: l.x + s * (-0.3 - i * 0.17), y: 0.6 + this.R(), z: l.z + c * (-0.3 - i * 0.17), vx: Math.cos(a) * v, vy: 1.5 + this.R() * 2, vz: Math.sin(a) * v, lacet: a, roule: 0, k: 0.12 + this.R() * 0.2, age: this.R() * 2, bois: true })
        }
        for (let i = 0; i < 4; i++) this.o.gerbe(l.x - s * i * 0.8, y + 0.3, l.z - c * i * 0.8, 6, TERRE, 1, 0.8, 1.4)
      }
    }
    // la case de la chute fait basculer la pièce autour de son avant : 1,5 radian par unité
    const u = l.pente / 1.5 - casse * 0.06
    F.belier.mettre(l.x, sol - casse * 0.2 - Math.abs(u) * 0.105 * k, l.z, l.lacet, NEUTRE, k, (l.roule * 2.94 - t * 3) % TAU, 0, -2 - Math.max(0, l.coup), u > 0 ? 2 + u : -u)
    for (let i = 0; i < 6; i++) {
      const x = (i % 2 ? 0.34 : -0.34) * k
      const z = (-0.8 - (i >> 1) * 0.75) * k
      const u = mort ? borne((l.mort - i * 0.09) / 0.55, 0, 1) : 0
      const ph = (l.foulee + i * 1.9 - t * 7.5 * (0.4 + l.marche)) % TAU
      const [px, pz] = [l.x + c * x + s * z, l.z - s * x + c * z]
      F.civil.mettre(px, porte ? this.L.hauteur(px, pz, n) : y, pz, l.lacet, signer(l.f.camp === this.nous ? (i % 3 ? BLEU : OLIVE) : i % 3 ? BRUN : ROUGE, anonyme(i, l.f.seed)), (0.98 + (i % 3) * 0.03) * k, u > 0 ? 0 : ph, u > 0 ? 0 : l.marche, u > 0 ? 0 : COMBAT.POUSSER, u > 0 ? (i % 4) * 2 + u * u : 0)
    }
  }

  private tirer(b: BattleState, n: number, dt: number, now: number): void {
    const { fleche } = this.o.files
    for (const p of b.projectiles) {
      let q = this.traits.get(p.id)
      if (!q) this.traits.set(p.id, (q = this.decocher(b, n, p, now)))
      q.vu = this.image_
    }
    for (const [id, q] of this.traits) {
      q.age += dt
      const u = q.age / q.dur
      if (u < 0) continue // la volée n'est pas encore partie
      if (q.cible && u < 0.92) this.suivreCible(q, dt)
      if (u >= 1 || q.fini) {
        if (q.vu === this.image_) continue // elle a touché ; on attend que le moteur l'oublie
        this.traits.delete(id)
        continue
      }
      this.poserFleche(q.piece ? this.o.files[q.piece] : fleche, q, u)
      if (q.age + dt < q.dur) continue
      if (q.piece === 'd-trait') {
        // le trait d'un scorpion cloue ce qu'il touche : on doit voir où il a porté
        this.o.gerbe(q.p1[0], q.p1[1] + 0.35, q.p1[2], 7, TERRE, 1, 0.32, 1.5)
        this.o.gerbe(q.p1[0], q.p1[1] + 0.6, q.p1[2], 6, ETINCELLE, -1, 0.035, 2)
      }
      q.fini = true
      this.arriver(q)
    }
    const oeil = this.o.oeil?.() ?? null
    const f = this.fichees
    for (let i = 0; i < f.length; i += 6) {
      if (f[i + 5] > 12) continue
      f[i + 5] += dt
      fleche.mettre(f[i], f[i + 1] - lisse(9, 12, f[i + 5]) * 0.7, f[i + 2], f[i + 3], NEUTRE, 1.25, 0, f[i + 4], this.epaissir(oeil, f[i], f[i + 1], f[i + 2]) * 0.6)
    }
  }
  /** une hampe d'un doigt disparaît à trente pas : on l'épaissit avec la distance, juste assez pour que l'œil la tienne */
  private epaissir(oeil: V3 | null, x: number, y: number, z: number): number {
    return oeil ? borne((Math.hypot(oeil[0] - x, oeil[1] - y, oeil[2] - z) - 7) * 0.085, 0, 3.4) : 0
  }
  /** sa cible bouge : le trait vise l'homme, pas l'endroit où il était */
  private suivreCible(q: Trait, dt: number): void {
    const v = this.suivis.get(q.cible!)
    if (!v || v.mort >= 0 || v.parti) return
    const k = 1 - Math.exp(-dt * 7)
    q.p1[0] = mix(q.p1[0], v.x, k)
    q.p1[1] = mix(q.p1[1], v.y + (v.f.type === 'belier' ? 1.6 : 0.82 * v.taille), k)
    q.p1[2] = mix(q.p1[2], v.z, k)
  }
  /** au bout de sa course : dans un corps ou un bouclier, dans un ouvrage, ou dans la terre derrière celui qu'il a manqué */
  private arriver(q: Trait): void {
    const [dx, dz] = [q.p1[0] - q.p0[0], q.p1[2] - q.p0[2]]
    const d = Math.hypot(dx, dz) || 1
    const o = q.ordre
    const v = q.cible ? this.suivis.get(q.cible) : undefined
    if (q.piece === 'torcheV' || q.feu) {
      this.o.gerbe(...q.p1, q.feu ? 8 : 14, FLAMME, -1, 0.2, 1.5)
      this.o.gerbe(...q.p1, 5, [0.16, 0.14, 0.13], 1, 0.45, 0.9)
      if (o && !v) this.rendre([o], q.p1)
      if (!v) return q.feu ? this.ficher(q) : undefined
    }
    if (o && v) {
      if (v.mort < 0) this.atteindre(v, o, dx / d, dz / d, !q.piece)
      return
    }
    if (q.cible?.includes(':')) {
      // dans la pierre ou le bois : des éclats, et la hampe y reste
      this.o.gerbe(...q.p1, 3, PLATRE, 1, 0.14, 0.7)
      if (o) this.rendre([o], q.p1)
      return q.piece ? undefined : this.ficher(q)
    }
    if (q.piece === 'gravat') return this.o.gerbe(q.p1[0], q.p1[1] - 0.6, q.p1[2], 4, TERRE, 1, 0.16, 0.8)
    if (q.piece === 'lanceT') return void this.tombes.push({ k: 'lanceT', x: q.p1[0], y: q.p1[1], z: q.p1[2], vx: (dx / d) * 2, vy: 0, vz: (dz / d) * 2, lacet: Math.atan2(dx, dz), pente: -0.3, but: 0.015, t: NEUTRE, taille: q.k, age: 0, sol: this.L.hauteur(q.p1[0], q.p1[2], this.derniere?.n ?? 0) })
    if (q.cible) {
      // passée à côté : elle finit sa course dans la terre, un pas plus loin
      const e = 0.35 + this.R() * 0.5
      const c = (this.R() - 0.5) * 0.7
      q.p1[0] += (dx / d) * e - (dz / d) * c
      q.p1[2] += (dz / d) * e + (dx / d) * c
      q.p1[1] = this.L.hauteur(q.p1[0], q.p1[2], this.derniere?.n ?? 0)
    }
    this.o.gerbe(q.p1[0], q.p1[1] + 0.04, q.p1[2], 2, TERRE, 1, 0.15, 0.6)
    this.ficher(q)
  }
  /** d'où part le trait, et où il tombera : une flèche se plante près de l'homme, un peu au hasard */
  private decocher(b: BattleState, n: number, p: BattleState['projectiles'][number], now: number): Trait {
    const engin = this.o.defense?.depart(b, p)
    let p0: V3 | null = engin?.p ?? null
    let k = engin?.k ?? 1.25
    let t0 = p.start
    let piece = engin?.piece
    // le moteur nomme qui tire, du créneau comme de la plaine
    const l = p.de ? this.suivis.get(p.de) : undefined
    if (!p0 && l) {
      const jet = l.modele === 'peltaste'
      p0 = [l.x + Math.sin(l.lacet) * 0.3, l.y + (jet ? 1.2 : 1.02) * l.taille, l.z + Math.cos(l.lacet) * 0.3]
      const [x, z] = this.L.versMonde(p.x1, p.y1 + 6)
      l.mire = Math.atan2(x - l.x, z - l.z)
      if (jet) {
        // le bras part en arrière, et le javelot un quart de seconde plus tard
        ;[piece, k, t0] = ['lanceT', 0.78, p.start + 260]
        if (l.mort < 0 && !l.ordre) [l.coup, l.sorte, l.duree, l.sur, l.retenu] = [0.24, COMBAT.JET, 0.9, null, -1]
      } else {
        // les archers lâchent au même battement : une volée, pas des traits égrenés
        l.tir = t0 = salve(p.start)
        if (l.mort < 0 && !l.sur) l.coup = l.coup >= 0 ? Math.min(l.coup, 0.7) : 0.5
        if (p.sorte === 'pierre') [piece, k] = ['gravat', 0.1]
      }
    }
    if (!p0) {
      const tour = b.toursDef.some((e) => Math.abs(e.x - p.x0) < 0.5 && Math.abs(e.y - 12 - p.y0) < 0.5)
      const [x, z] = this.L.versMonde(p.x0, p.y0 + (tour ? 44 : 8))
      p0 = [x, tour ? (this.plan.guets.find((g) => g.sorte === 'tour')?.y ?? 4) + 1 : 3.4, z]
      if (!tour) k = 1.9 // le trait d'un scorpion
    }
    const c = this.suivis.get(p.targetId)
    const [x, z] = c ? [c.x, c.z] : this.L.versMonde(p.x1, p.y1 + 6)
    const a = this.R() * TAU
    const e = 0.22 + this.R() * 0.45
    let [x1, z1] = [x + Math.cos(a) * e, z + Math.sin(a) * e]
    let y1 = this.L.hauteur(x1, z1, n)
    if (p.targetId.startsWith('pan:')) [x1, y1, z1] = this.surLeMur((b.secteurs[+p.targetId.slice(4)]?.angle ?? 0) + (this.R() - 0.5) * 0.1, this.L.ronde(n) * (0.3 + this.R() * 0.5), n)
    else if (p.targetId.startsWith('bat:')) {
      // sur le toit, du côté d'où il tire
      const d = Math.hypot(p0[0] - x, p0[2] - z) || 1
      let q = Math.min(d, 6)
      while (q > 0.6 && this.chemins?.libre(x + ((p0[0] - x) / d) * q, z + ((p0[2] - z) / d) * q)) q -= 0.3
      ;[x1, y1, z1] = [x + ((p0[0] - x) / d) * q * 0.8 + Math.cos(a) * e, y1 + 1.7 + this.R() * 0.8, z + ((p0[2] - z) / d) * q * 0.8 + Math.sin(a) * e]
    }
    const long = Math.hypot(x1 - p0[0], z1 - p0[2])
    // le moteur compte le coup un battement après l'arrivée : le trait vole d'autant plus longtemps, et touche quand on sait qui il blesse
    const actif = this.carnet.actif && (!!c || p.targetId.includes(':'))
    const dur = actif ? Math.max(0.2, (p.start + p.dur + 270 - t0) / 1000) : p.dur / 1000
    return { cible: actif ? p.targetId : undefined, vu: 0, age: (now - (actif ? t0 : Math.min(now, p.start))) / 1000, dur, p0, p1: [x1, y1, z1], fleche: engin?.piece === 'd-trait' ? long * 0.012 : piece === 'lanceT' ? 0.05 + long * 0.03 : !engin && b.ordres?.tir === 'cloche' && (!l || l.f.camp === this.nous) ? Math.min(8.5, long * 0.24) : Math.min(4.5, long * 0.11), k, piece, de: p.de, feu: p.sorte === 'torche' }
  }
  private poserFleche(F: File12, q: Trait, u: number): void {
    const { p0, p1 } = q
    const dx = p1[0] - p0[0]
    const dz = p1[2] - p0[2]
    const pente = p1[1] - p0[1] + q.fleche * 4 * (1 - 2 * u)
    const d = Math.hypot(dx, dz)
    const [x, y, z] = [p0[0] + dx * u, p0[1] + (p1[1] - p0[1]) * u + q.fleche * 4 * u * (1 - u), p0[2] + dz * u]
    if (q.piece === 'torcheV') {
      F.mettre(x, y, z, Math.atan2(dx, dz), NEUTRE, q.k, 0, 1.2 - q.age * 9)
      if (this.R() < 0.7) this.o.gerbe(x, y, z, 1, FLAMME, -1, 0.17, 0.4)
      return
    }
    if (q.piece === 'gravat') return F.mettre(x, y, z, u * 9, [0.8, 0.75, 0.64], q.k, 0, 0, 0, 0.5)
    if (q.feu && this.R() < 0.6) this.o.gerbe(x, y, z, 1, FLAMME, -1, 0.13, 0.35)
    // la traînée naît avec la flèche, s'allonge avec sa course, et meurt où elle touche
    const loin = this.epaissir(this.o.oeil?.() ?? null, x, y, z)
    F.mettre(x, y, z, Math.atan2(dx, dz), NEUTRE, q.k, q.piece ? 0 : Math.min(2.4, d * 0.22) * lisse(0, 0.25, u) * lisse(1, 0.8, u), Math.atan2(pente, d), q.piece ? 0 : loin)
  }
  private ficher(q: Trait): void {
    const dx = q.p1[0] - q.p0[0]
    const dz = q.p1[2] - q.p0[2]
    const pente = Math.atan2(q.p1[1] - q.p0[1] - q.fleche * 4, Math.hypot(dx, dz))
    this.fichees.set([q.p1[0], q.p1[1] - 0.09, q.p1[2], Math.atan2(dx, dz), borne(pente, -1.25, -0.45), 0], this.suivante * 6)
    this.suivante = (this.suivante + 1) % 90
  }

  private auPoint(x: number, y: number): Suivi | undefined {
    for (const l of this.suivis.values()) if (Math.abs(l.f.x - x) < 2.6 && Math.abs(l.f.y - y) < 1.5) return l
    return undefined
  }
  private effets(b: BattleState, n: number, dt: number): void {
    const { gerbe, foudroyer } = this.o
    for (const e of b.effects) {
      if (this.vus.has(e.id)) continue
      this.vus.add(e.id)
      // le moteur écrit la hauteur de l'effet dans le « nord » de la carte : on la lui rend
      const [x, z] = this.L.versMonde(e.x, e.y + (e.type === 'impact' ? 8 : e.type === 'poussiere' ? 5 : 0))
      if (this.o.divin && (e.type === 'foudre' || e.type === 'divin' || e.type === 'benediction' || e.type === 'heros')) this.o.divin.signaler(e, x, z, b)
      else if (e.type === 'foudre' || (e.type === 'divin' && e.dieu === 'zeus')) foudroyer(x, z)
      else if (e.type === 'divin' || e.type === 'benediction' || e.type === 'heros') gerbe(x, 0.4, z, 34, [2.6, 1.8, 0.6], -1, 0.22, 2.2)
      // un ouvrage abattu au cœur du bourg porte le même nom qu'une brèche : le mur, lui, n'a rien
      else if (e.type === 'breche') this.rayonDe(x, z) > this.L.rayon * 0.9 && this.crouler(this.angleDe(x, z), n)
      else if (e.type === 'impact' || e.type === 'poussiere') {
        // les coups nommés ont leur propre poussière, là où le fer porte et quand il porte
        if (this.carnet.actif) continue
        // le moteur parle d'un point de la carte : on montre l'homme qui s'y trouve, là où on le voit. Les duels ont leurs propres éclats.
        const l = this.auPoint(e.x, e.y + (e.type === 'impact' ? 8 : 3))
        if (l && (l.mort >= 0 || l.sursis >= 0 || l.rival)) continue
        const [px, py, pz] = l ? [l.x, l.y, l.z] : [x, 0, z]
        if (e.type === 'impact') gerbe(px, py + 0.75, pz, 1, TERRE, 1, 0.12, 0.5)
        else gerbe(px, py + 0.2, pz, 6, TERRE, 1, 0.5, 0.9)
      } else gerbe(x, 0.2, z, 6, TERRE, 1, 0.5, 0.9)
    }
    if (this.vus.size > 900) this.vus = new Set(b.effects.map((e) => e.id))
    // le pan achève de tomber dans sa propre poussière
    for (const q of this.ruines) {
      q.reste -= dt
      if (this.R() < dt * 26) {
        const a = q.a + (this.R() - 0.5) * 0.24
        const [x, z] = this.polaire(a, this.L.rayon + (this.R() - 0.4) * 5)
        gerbe(x, 0.3 + this.R() * 1.6, z, 2, PLATRE, 1, 1 + this.R(), 1.2)
      }
    }
    this.ruines = this.ruines.filter((q) => q.reste > 0)
    for (const q of this.eclats) {
      q.age += dt
      const sol = 0.05
      if (q.y > sol || q.vy > 0) {
        q.vy -= dt * 12
        q.x += q.vx * dt
        q.y += q.vy * dt
        q.z += q.vz * dt
        q.roule = Math.min(1, q.roule + dt * 0.8)
        if (q.y <= sol) {
          q.y = sol
          if (q.vy < -5) gerbe(q.x, 0.15, q.z, 1, PLATRE, 1, 0.5, 0.8)
          q.vy = q.vy < -3 ? -q.vy * 0.22 : 0
          q.vx *= 0.45
          q.vz *= 0.45
        }
      }
      this.o.files.gravat.mettre(q.x, q.y - lisse(12, 15, q.age) * 0.9, q.z, q.lacet, n === 1 || q.bois ? [0.55, 0.42, 0.28] : [0.8, 0.75, 0.64], q.k, 0, 0, 0, q.roule)
    }
    if (this.eclats.length && this.eclats[0].age > 15) this.eclats = this.eclats.filter((q) => q.age < 15)
    // la manœuvre d'un champion se voit autour de lui
    const c = b.champion
    const l = c && !c.abattu ? this.suivis.get(c.fighterId) : undefined
    this.goutte += dt
    if (c && l && this.goutte > 0.12) {
      this.goutte = 0
      const h = Math.max(c.atkUntil, c.reducUntil, c.terreurUntil)
      if (h > b.startedAt && h > this.tic) gerbe(l.x, l.y + 0.2, l.z, 2, c.atkUntil === h ? [2.6, 0.9, 0.3] : [2.2, 1.7, 0.7], -1, 0.06, 0.8)
    }
  }
  /** un édifice s'abat sur lui-même */
  ebouler(x: number, z: number, r: number, h: number, bois = false, n = 26): void {
    for (let i = 0; i < n; i++) {
      const a = this.R() * TAU
      const d = Math.sqrt(this.R()) * r
      const v = 0.6 + this.R() * 1.8
      this.eclats.push({ x: x + Math.cos(a) * d, y: 0.4 + this.R() * h, z: z + Math.sin(a) * d, vx: Math.cos(a) * v, vy: this.R() * 1.8, vz: Math.sin(a) * v, lacet: this.R() * TAU, roule: this.R() * 0.4, k: (0.12 + this.R() * 0.3) * Math.min(1, 0.3 + h / 6), age: this.R() * 2, bois })
    }
    for (let i = 0; i < (n < 26 ? 0 : 12); i++) {
      const a = (i / 12) * TAU
      this.o.gerbe(x + Math.cos(a) * r * 0.8, 0.3 + this.R() * h * 0.6, z + Math.sin(a) * r * 0.8, 5, PLATRE, 1, 1.2, 1.8)
    }
  }

  /** un pan s'écroule : les blocs partent de toute la hauteur du mur */
  private crouler(a: number, n: number): void {
    if (n === 0) return
    this.ruines.push({ a, reste: 3.2 })
    for (let i = 0; i < 54; i++) {
      const c = a + (this.R() - 0.5) * 0.2
      const [x, z] = this.polaire(c, this.L.rayon + (this.R() - 0.5) * 1.8)
      const v = (this.R() - 0.35) * 3.4
      this.eclats.push({ x, y: 0.4 + this.R() * this.L.ronde(n), z, vx: Math.cos(c) * v + (this.R() - 0.5), vy: this.R() * 1.6, vz: Math.sin(c) * v + (this.R() - 0.5), lacet: this.R() * TAU, roule: this.R() * 0.4, k: 0.3 + this.R() * 0.5, age: this.R() * 2 })
    }
    for (let i = 0; i < 9; i++) {
      const c = a + (i / 8 - 0.5) * 0.2
      const [x, z] = this.polaire(c, this.L.rayon)
      this.o.gerbe(x, 0.4 + this.R() * this.L.ronde(n), z, 7, PLATRE, 1, 1.4, 1.9)
    }
  }
}
