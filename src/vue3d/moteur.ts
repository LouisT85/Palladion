import { alea } from '../components/map/alea'
import { allegerPeuAPeu, CASE_PAR_ERREUR, type Loin } from './allege'
import { CASES, porteeFeu, reperer } from './lueurs'
import { MAT, orienterBois, PAS, type Maillage } from './maillage'
import { add, borne, cross, dot, dUnTrait, inverse, mix, mix3, mul, norm, ortho, perspective, produit, projeter, regarder, sub, type M4, type V3 } from './maths'
import { decouper, frole, maniere, ranger, recoller, type Boite, type Decoupe, type Rangs } from './morceaux'
import { COUCHES, ETENDUE, FS_CUISSON, FS_GUIDE, FS_PENTE, herbier, RAMEAUX, type Couche } from './matieres'
import { AISANCE, couvre, marge, type Cascade } from './cascade'
import { aligner, COTE, fouler } from './carreaux'
import { aisance, champ, porter, type Champ } from './champ'
import { fondre, partager } from './flux'
import { choisir, couper, doser, type Etat } from './tour'
import { Masque, Sondeur } from './masque'
import { eprouver, type Banc, type Ombres, type Verdict } from './epreuve'
import * as Peau from './peau'
import type { Plein } from './pleins'
import { FS_BARRES, VS_BARRES, type Barres } from './barres'
import { enEntiers } from './precision'
import * as G from './gazon'
import * as S from './shaders'
import { cycle, decaler, FS_ACCUMULER, FS_MONTRER, FS_SONDER, gigue, VIF } from './accumuler'
import { FS_ELAN, Mouvements, PAR_HOMME, VS_ELAN, type Troupe } from './mouvement'
import { DENSE, FS_AGRANDIR, PIQUE } from './agrandir'
import { FS_POSTURES, VS_POSTURES } from './animation'
import { Postures } from './postures'
import { taire } from './redites'
import * as D from './shaders-divins'

/*
 * ═══════════════════════════ LE MOTEUR WEBGL2 ═══════════════════════════
 *
 * Une image se peint en six temps : trois cartes d'ombre vues du soleil (près,
 * moyen, loin), la scène en HDR à quatre échantillons, l'eau et les fumées
 * par-dessus, l'occlusion ambiante tirée de la profondeur, le halo des
 * lumières, puis le tirage final, piqué et étalonné.
 *
 * Aucune dépendance : le jeu ne télécharge ni image ni son, il n'allait pas
 * embarquer six cents kilo-octets de moteur pour montrer un village.
 */

export interface Ambiance {
  /** vers l'astre qui éclaire (soleil ou lune) */
  astre: V3
  lumiere: V3
  zenith: V3
  horizon: V3
  ambHaut: V3
  ambBas: V3
  nuit: number
  couvert: number
  brume: number
  neige: number
  mouille: number
  sec: number
  herbeA: V3
  herbeB: V3
  expo: number
  /** 0 rien, 1 pluie, 2 neige */
  chute: 0 | 1 | 2
  vent: number
  /** l'heure dorée, 0..1 : brume de miel, halo plus large */
  dor?: number
  /** les feuilles rousses que le vent d'automne emporte, 0..1 */
  feuilles?: number
  /** cote où le sable remplace la terre ; 0, le bord de mer de la cité */
  plage?: number
}

export interface Camera {
  oeil: V3
  cible: V3
  fov: number
}

/** ce que le maillage contient décide du programme qui le peint */
type Genre = 'bati' | 'gens' | 'sol' | 'herbe' | 'fleur' | 'dieu' | 'voile'

export interface Objet {
  vao: WebGLVertexArrayObject
  vbo: WebGLBuffer
  ibo: WebGLBuffer
  n: number
  boite: Boite
  genre: Genre
  montee: number
  coupe: number
  /** remplacé depuis : plus rien à y tailler */
  mort?: boolean
  /** depuis combien de secondes l'édifice s'effondre */
  chute: number
  survol: number
  /** combien de ses morceaux sont déjà debout ; tous, si l'on n'en dit rien */
  leves?: number
  /** ses maisons, et pour chacune ce qui se lit de loin, de près, ce qui est plein ou découpé : voir morceaux.ts */
  d: Decoupe
  legers?: Leger[]
  /** ce que son ombre lit, à part et bien plus léger : voir flux.ts */
  flux?: FluxPose
  /** pour un sol : jusqu'où il monte et descend, case par case */
  releve?: Peau.Hauteurs
  /** ce qu'il a de plein, qui cache le reste : voir pleins.ts */
  plein?: Plein
}
/** le modèle de loin (voir allege.ts) : la maille de ses cases, et ses deux couches, ce qui porte ombre puis le reste */
interface Leger {
  maille: number
  rangs: Rangs
  /** les mêmes, dans la liste de l'ombre */
  fins?: Rangs
}
/** un flux d'ombre chez la carte ; `vaos` : les pleins, puis ce qui se troue */
interface FluxPose {
  vaos: [WebGLVertexArrayObject, WebGLVertexArrayObject]
  tampons: WebGLBuffer[]
  coupure: number
  /** octets par indice */
  mot: 2 | 4
  coin: V3
  grain: V3
  base: Rangs
  /** le premier exemplaire que lit chacun des deux */
  de: [number, number]
}
/** un dessin d'ombre, noté pour plus tard : des plages d'un objet, ou des exemplaires d'un groupe */
interface Trait {
  plein: boolean
  o: Objet | Groupe
  flux?: FluxPose
  l: number[]
  /** pour un groupe : le premier exemplaire, et combien */
  de: number
  nb: number
}
/** la carte d'ombre que l'on peint, un peu à chaque image : voir tour.ts */
interface Ouvrage {
  i: number
  v: Cascade
  t: number
  traits: Trait[]
  fins: number[]
  faites: number
  /** la cité telle qu'elle était quand on a commencé, et à quelle image */
  cite: number
  debut: number
}
type ATailler = { o: Objet | Groupe; m: Maillage; idx: ArrayLike<number>; /** ce qu'en a fait le tailleur (voir tailleur.ts), et s'il l'a en main */ loins?: (Loin | null)[]; parti?: boolean }
export type Bande = [number, number, number?]
interface Groupe {
  vao: WebGLVertexArrayObject
  vbo: WebGLBuffer
  ibo: WebGLBuffer
  inst: WebGLBuffer
  n: number
  nb: number
  ombre: boolean
  boite: Boite
  genre: Genre
  /** entre quelles distances de l'œil on le dessine : le même arbre a un modèle de près et un de loin ; le troisième nombre, sur combien l'un se fond dans l'autre */
  bande?: Bande
  /** où se tient chaque exemplaire, quand on les compte un par un */
  ou?: Float32Array
  /** les exemplaires rangés par carré de terrain : on ne dessine que les carrés visibles */
  carres: { de: number; nb: number; boite: Boite }[]
  /** rien que du bois et des feuilles : son programme ignore la pierre, l'étoffe et la tuile */
  arbre?: boolean
  /** rien que du pavé : lui aussi a son programme */
  pave?: boolean
  /** le premier exemplaire que lisent ses attributs : on ne les rebranche que s'il change */
  de?: number
  /** la ligne où se lit la posture du premier d'entre eux, et ce que chacun a de propre : voir postures.ts */
  rang: number
  hommes?: Float32Array
  /** ils ne bougent pas : des arbres, des pierres */
  fixe?: boolean
  /** pour ceux qui bougent : la place de chacun, dans l'ordre où la carte les lit, et jusqu'où va le plus grand */
  places?: { v: Float32Array; large: number }
  /** à la taille d'un homme : ce qui se peint une seconde fois à la finesse de l'écran, voir `detailler` */
  menu?: boolean
  mort?: boolean
  d: Decoupe
  legers?: Leger[]
  flux?: FluxPose
  /** ce que son nom dit de lui : on ne le relit pas à chaque passe */
  traits: { haute: boolean; touffe: boolean; menue: boolean; de: string | null }
}
/** ce qu'une passe dessine : les pleins, avec le programme qui ne troue jamais ; le reste ; ou tout d'un trait */
type Passe = 'solide' | 'reste' | 'arbre' | 'pave' | 'chef' | 'foule' | 'net' | 'tout'
/** les pleins se partagent entre deux programmes, selon leur distance ; sans zone, tous */
type Zone = 'pres' | 'loin' | undefined
export interface Feu {
  x: number
  y: number
  z: number
  r: number
}
export interface Particule {
  x: number
  y: number
  z: number
  taille: number
  r: number
  v: number
  b: number
  a: number
  graine: number
}

/** ce que les dieux font à l'image : voir divin.ts, qui le remplit, et shaders-divins.ts, qui le peint */
export interface Manifeste {
  /** le dieu qui se montre : son modèle, sa place et son lacet, échelle, buste, bras, aura, présence et éclat */
  dieu: { cle: string; lieu: [number, number, number, number]; geste: V3; aura: V3; vie: [number, number]; /** hauteur du sol sous l'arme plantée */ sol: number } | null
  /** quatre flottants chacun, dans l'ordre des tableaux de FS_EMPREINTE */
  lumieres: { p: number[]; c: number[] }
  ondes: { p: number[]; c: number[] }
  brulures: { p: number[]; c: number[] }
  dome: { p: number[]; c: [number, number] } | null
  eau: { mur: number[]; c: number[]; l: number } | null
  /** les pans qui remontent : angle, demi-largeur, cote atteinte, rayon */
  pans: number[]
  /** éclat de l'égide et de l'ardeur sur ceux qui les portent */
  beni: [number, number]
}

const FEUX_MAX = 24
/** les deux plans de coupe de la caméra */
const PRES = 0.25
const LOIN = 1400
/** côté d'un carré de tri des exemplaires, et relevé des toits : étendue (voir TOITS_U), définition */
const CARRE = 18
/** ceux qui marchent : de plus petits carrés, pour que chacun ait le modèle de sa distance */
const CARRE_GENS = 6
/** ce qu'il faut pour que l'image s'accumule : voir accumuler.ts */
const CUMUL: readonly [nom: string, vs: string, fs: string][] = [['sonder', S.VS_PLEIN, FS_SONDER], ['elan', VS_ELAN, FS_ELAN], ['accumuler', S.VS_PLEIN, FS_ACCUMULER], ['montrer', S.VS_PLEIN, FS_MONTRER], ['averse', S.VS_METEO, S.FS_METEO_NET]]
/**
 * La part de l'écran que tiennent, au plus, les rectangles des gens peints à sa finesse : eux-mêmes n'en couvrent qu'un cinquième.
 * Au-delà, ce sont les plus proches qui y renoncent, ceux que l'on regarde : à 0,3, la vigie laissait flous le chef et tous ceux du
 * pied du mur, pour gagner 3 ms sur 47 (puce Intel) ; dans une mêlée d'expédition, rien de mesurable.
 */
const NETS = 0.9
/** et jamais plus près de l'œil que cela, en mètres : là, un passant s'efface. Le chef, lui, est toujours net : c'est lui que l'on regarde */
const NET_PRES = 2
const TOITS_U = 170
const TOITS_PX = 2048
const REBOND_PX = 256
/** de combien de mètres un modèle de loin peut s'écarter du vrai, et combien de pixels cet écart peut couvrir au plus */
const MAILLES = [0.008, 0.02, 0.045, 0.11]
/** celle-là ne sert qu'aux ombres lointaines : à l'image, une colonne s'y perdrait */
const MAILLE_OMBRE = 0.25
/** un visage et des mains ne souffrent pas les cases d'une charpente ; leur ombre en demande moins encore */
const MAILLES_GENS = [0.005, 0.011, 0.025, 0.06]
const OMBRE_GENS = 2.2
const CASE_PX = [2.2, 1.8, 1.2, 0.9]
/** le sol ondule sans arêtes ; les routes sont posées dessus : un centimètre suffit déjà à lui ôter quatre triangles sur cinq */
const MAILLES_SOL = [0.01, 0.03, 0.08, 0.2]
/** passé cette distance, à chaque palier, un mur se peint avec le programme qui ignore ce qui tient dans un pixel : voir fsScene */
const LOIN_BATI = [16, 18, 26, 30]
/** au-delà de cette distance au sujet, on regarde la cité d'en haut : les trois cartes d'ombre se relaient, une par image */
const D_EN_HAUT = 45
/** la carte de la teinte du pré : ses points par côté, et en combien de bandes elle se repeint */
const [PRAIRIE, BANDES] = [1024, 16]
/** quand on regarde si la carte a fini son image, en ms : serré là où la réponse compte */
const REVEILS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 19, 22, 26, 32, 38, 45, 60]
/** combien de finesses gardent leurs toiles, celle du moment comprise : la sienne, celle du dessus et celle du dessous */
const JEUX = 3
/** une carte d'ombre qui couvre encore ce que l'on voit peut resservir tant d'images au plus : à chaque palier, de près, puis du ciel */
const REPOS = [
  [[6, 7, 15], [3, 7, 15]],
  [[5, 6, 14], [3, 7, 15]],
  [[3, 4, 10], [3, 5, 10]],
  [[1, 2, 4], [3, 3, 3]],
]
/** au téléphone, le plus beau palier se contente de trente ombres par seconde : une sur chaque image coûtait à elle seule un douzième du temps */
const REPOS_TEL = [[2, 3, 8], [3, 4, 9]]

/** une carte qui découvre un peu le bord de ce que l'on regarde sert encore, le temps que la suivante soit prête ; en parts de son aisance */
const TOLERANCE = 0.25
/** de combien on élargit le regard pour choisir ce qui entre dans une carte : en radians, et en mètres vers l'arrière pour chacune */
const JEU = 0.24
const RECUL = [2, 4, 8]
/** les cartes qui se relaient : trois en service, et celle que l'on peint */
const CARTES = 4
/** entre quelles cotes une ombre peut se poser, et jusqu'à quelle distance on la cherche */
const COTES = [-12, 40, 450] as const

/**
 * Les paliers, du plus sobre au plus beau. `reglages` est public : on peut les
 * forcer (`moteur.forcer(0)`) pour voir ce que verra une puce modeste.
 */
export interface Palier {
  ombre: number
  cascades: number
  echantillons: number
  occlusion: boolean
  halo: boolean
  /** part des touffes dessinées, et distance où elles s'effacent */
  herbe: number
  portee: number
  /** côté des matières cuites */
  matiere: number
  aniso: number
  /** ce que lisent les shaders : 0 ombres dures et enduits lisses, 1 ombres filtrées, 2 pénombres qui s'élargissent et joints de pierre creusés sous le regard */
  finesse: number
}
export const PALIERS: readonly Palier[] = [
  { ombre: 1024, cascades: 2, echantillons: 2, occlusion: false, halo: false, herbe: 0.25, portee: 34, matiere: 512, aniso: 2, finesse: 0 },
  { ombre: 1024, cascades: 3, echantillons: 4, occlusion: false, halo: true, herbe: 0.5, portee: 48, matiere: 512, aniso: 4, finesse: 1 },
  { ombre: 2048, cascades: 3, echantillons: 4, occlusion: true, halo: true, herbe: 0.8, portee: 64, matiere: 1024, aniso: 8, finesse: 2 },
  { ombre: 2048, cascades: 3, echantillons: 4, occlusion: true, halo: true, herbe: 1, portee: 90, matiere: 1024, aniso: 16, finesse: 3 },
]

/**
 * La peau du sol à chaque palier : combien de carreaux elle garde, combien de lectures le long du regard,
 * de combien elle se contente de moins fin que l'écran, et combien de carreaux on peint au moins par image.
 */
const PEAUX = [
  { places: 384, lectures: 1, grain: 1.5, main: 3 },
  { places: 640, lectures: 2, grain: 1.25, main: 5 },
  { places: 992, lectures: 3, grain: 1.1, main: 8 },
  { places: 992, lectures: 4, grain: 1, main: 14 },
] as const
/** l'établi où l'on peint quelques carreaux avant de les ranger : tant de carreaux de côté */
const ETABLI = 4

/** ce qu'une caméra, ou un soleil, peut voir : la boîte touche-t-elle son cadre ? */
function voit(vp: M4): (b: Boite) => boolean {
  // les six plans à la suite : on pose la question des milliers de fois par image
  const p = Float64Array.from([0, 1, 2].flatMap((k) => [1, -1].flatMap((s) => [3, 7, 11, 15].map((c) => vp[c] + s * vp[c - 3 + k]))))
  return (b) => {
    for (let i = 0; i < 24; i += 4) {
      const x = p[i]
      const y = p[i + 1]
      const z = p[i + 2]
      if (x * b[x > 0 ? 3 : 0] + y * b[y > 0 ? 4 : 1] + z * b[z > 0 ? 5 : 2] + p[i + 3] <= 0) return false
    }
    return true
  }
}
const long = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z)
/** de l'œil au bord d'une boîte ; zéro dedans */
const auBord = (b: Boite, o: V3): number => long(Math.max(b[0] - o[0], 0, o[0] - b[3]), Math.max(b[1] - o[1], 0, o[1] - b[4]), Math.max(b[2] - o[2], 0, o[2] - b[5]))
/** de l'œil au milieu d'une boîte */
const auMilieu = (b: Boite, o: V3): number => long((b[0] + b[3]) / 2 - o[0], (b[1] + b[4]) / 2 - o[1], (b[2] + b[5]) / 2 - o[2])

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }
/** un tapis d'herbe : ses brins, les carreaux à dessiner, et la réserve où ils sont semés ; `cles` : quel carreau occupe chaque place */
interface Rouleau {
  vao: WebGLVertexArrayObject
  inst: WebGLBuffer
  n: number
  cote: number
  cles: Int32Array
  version: string
  cartes: WebGLTexture[]
  fb: WebGLFramebuffer
}
/** pour noter des dessins sans les faire : aucun uniforme à poser */
const SANS_PROGRAMME: Prog = { p: null!, u: {} }
interface Cible {
  fb: WebGLFramebuffer
  tex: WebGLTexture
  w: number
  h: number
}
/** les bornes de ce que montrent les voisins, et la profondeur dans `tex` : voir FS_SONDER */
type Sonde = Cible & { bas: WebGLTexture; haut: WebGLTexture }
/** tout ce qui se peint à la taille de l'image calculée, et change donc avec la finesse */
interface Jeu {
  hdr: (Cible & { prof: WebGLTexture }) | null
  corps: (Cible & { prof: WebGLTexture }) | null
  apres: Cible | null
  nuees: Cible | null
  petite: Cible | null
  ao: Cible[]
  halo: Cible[]
  ms: { fb: WebGLFramebuffer; c: WebGLRenderbuffer; d: WebGLRenderbuffer } | null
  silhouettes: (Cible & { d: WebGLRenderbuffer }) | null
  sondes: [Sonde, Sonde] | null
  chemins: Cible | null
}
const RIEN: Readonly<Jeu> = { hdr: null, corps: null, apres: null, nuees: null, petite: null, ao: [], halo: [], ms: null, silhouettes: null, sondes: null, chemins: null }

export class Moteur {
  readonly gl: WebGL2RenderingContext
  private progs: Record<string, Prog> = {}
  private anisoMax = 1
  /** la cape du chef et l'endroit où il se tient ; sans lui, rien */
  traine: { v: number; roulis: number; phase: number; x: number; z: number } | null = null
  private enCours: { nom: string; p: WebGLProgram; sh: WebGLShader[] }[] = []
  private objets = new Map<string, Objet>()
  private groupes = new Map<string, Groupe>()
  /** ce que montre l'image en cours, par genre : une quinzaine de passes y puisent, sans relire à chacune les trois cents groupes du monde */
  private etals = new Map<Genre, [string, Objet][]>()
  private foules = new Map<Genre, [string, Groupe][]>()
  private recenser(): void {
    for (const l of this.etals.values()) l.length = 0
    for (const l of this.foules.values()) l.length = 0
    const mettre = <T>(m: Map<Genre, T[]>, genre: Genre, q: T) => {
      const l = m.get(genre)
      if (l) l.push(q)
      else m.set(genre, [q])
    }
    for (const q of this.objets) mettre(this.etals, q[1].genre, q)
    for (const q of this.groupes) if (q[1].nb) mettre(this.foules, q[1].genre, q)
  }
  private eaux = new Map<string, { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; n: number }>()
  private vide: WebGLVertexArrayObject
  /** la posture de chacun, écrite une fois par image */
  private postures: Postures
  private partVao: WebGLVertexArrayObject
  private partBuf: WebGLBuffer
  private eclairVao: WebGLVertexArrayObject
  private eclairBuf: WebGLBuffer
  /** les cartes d'ombre : une couche chacune, et une de rechange où l'on peint la suivante */
  private ombreFbs: WebGLFramebuffer[] = []
  private ombreTex: WebGLTexture | null = null
  private ombreCote = 0
  /** pour lire une carte telle quelle, sans la comparer à rien */
  private brute: WebGLSampler | null = null
  /** où l'on met de côté ce que cache l'ombre des gens dans la carte proche ; et pour quelle carte, ce qu'on y a gardé, ce qui est à rendre : voir carreaux.ts */
  private reserve: { tex: WebGLTexture; fb: WebGLFramebuffer } | null = null
  private lignes = new Int32Array(COTE)
  private dessous: { v: Cascade; gardes: Uint8Array; foules: Uint8Array } | null = null
  private ombreLibre = 0
  private cascades: Cascade[] = []
  private ouvrage: Ouvrage | null = null
  /** ce que pèse chaque carte, peinte d'un trait ; et en combien d'images on la peint */
  private poids = [1, 1, 1]
  private durees = { cle: '', l: [1, 1, 1] }
  /** où l'on regardait à l'image d'avant, et vers où cela va : une carte se commence là où l'on sera */
  private elan: { oeil: V3; avant: V3; vo: V3; va: V3 } | null = null
  /** ce qui reste de large à chaque carte, de 1 à 0, et ce qu'elle en perd par image */
  private visees: { v?: Cascade; reste: number; use: number }[] = []
  /** ce dont l'ombre se verra, quand on dessine une carte : voir champ.ts */
  private utile: ((b: Boite) => boolean) | null = null
  /** les dessins d'ombre, quand on les note au lieu de les faire */
  private carnet: Trait[] | null = null
  /** combien de fois a changé ce qui porte ombre sans bouger */
  private cite = 0
  /** ce que dure une image, en ms */
  private rythme = 16.7
  private image = 0
  /** la tranche d'ombre que l'on peint : la plus proche est la seule où une fleur compte */
  private tranche = 0
  private yeux: V3 = [0, 0, 0]
  /** ce que couvre un pixel à un mètre de l'œil, et ce que couvre un point de la carte d'ombre en cours */
  private parMetre = 0
  private maille = 0
  /** les modèles dont la version de loin reste à tailler, un peu à chaque image */
  private aTailler: ATailler[] = []
  private enTaille: { q: ATailler; g: Generator<void, void> } | null = null
  private imageA = 0
  /** où l'herbe peut pousser, les carreaux de cette image, et de quoi les dessiner : voir gazon.ts */
  private terres: Uint8Array | null = null
  private semis = new Int32Array(8192)
  /** les carreaux d'herbe de cette image, par tapis : où ils commencent dans `semis`, combien ils sont */
  private pousses: { tapis: G.Tapis; de: number; nb: number; r: Rouleau }[] = []
  private rouleaux = new Map<string, Rouleau>()
  private foyers: { tex: WebGLTexture; vus: Float32Array; aire: number[]; portee: number } | null = null
  private echantillonsMax = 0
  private rbMax = 0
  private matA: WebGLTexture | null = null
  private matN: WebGLTexture | null = null
  private guide: WebGLTexture | null = null
  private toits: Cible
  private voute: Cible
  private toitsVieux = true
  /** où le soleil tape, au sol et sur les murs ; et pour quel soleil on l'a calculé */
  private rebond: Cible[]
  private rebondPour: V3 = [0, 0, 0]
  /** le sol, peint une fois pour toutes : voir peau.ts */
  private peau: { registre: Peau.Registre; cartes: WebGLTexture[]; table: WebGLTexture; fb: WebGLFramebuffer; prof: WebGLRenderbuffer; etabli: WebGLTexture[] } | null = null
  private releve: Peau.Hauteurs | null = null
  /** d'où l'on a peint, et combien de fois le sol a changé de couleur ; combien de fois la cité a changé autour de lui */
  private vueDuSol = { haut: 0, recul: 0, cle: '', fois: 0, voute: 0, plan: 0, large: 1 }
  /** peindre tout le sol visible d'un trait, sans ménager l'image, et refaire les ombres à chacune : derrière le rideau, avant de mesurer */
  hate = false
  /** la caméra survole-t-elle la cité ? */
  private deHaut = false
  private sol: WebGLTexture
  /** la campagne lointaine : voir lointains.ts */
  private pays: WebGLTexture
  private hasard: WebGLTexture
  private ms: { fb: WebGLFramebuffer; c: WebGLRenderbuffer; d: WebGLRenderbuffer } | null = null
  private hdr: (Cible & { prof: WebGLTexture }) | null = null
  private ao: Cible[] = []
  private halo: Cible[] = []
  /** les nuages, à demi-définition */
  private nuees: Cible | null = null
  private W = 0
  private H = 0
  get taille(): [number, number] {
    return [this.W, this.H]
  }
  /** palier de qualité en cours, 0 à 3 */
  qualite = 2
  /** poser la profondeur des murs avant de les peindre ; les puces de téléphone trient déjà d'elles-mêmes, tuile par tuile */
  readonly devancer: boolean
  /** le nom de la carte graphique, tel que le navigateur le donne */
  readonly puce: string
  /** les pieds du chef, qui couchent l'herbe */
  pied: V3 = [0, -99, 0]
  /** vrai si le palier est imposé : le réglage automatique n'y touche plus */
  force = false
  /** temps passé par la carte graphique sur une image, en ms ; null tant qu'on n'a pas pu le mesurer */
  gpu: number | null = null
  private chrono: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }; file: WebGLQuery[]; ms: number[]; actif: boolean } | null = null
  feux: Feu[] = []
  /** les coques à flot, où l'eau se brise et se mire : x, z, lacet, demi-longueur, demi-largeur, hauteur du bord, 1 si elle fait route (voir FS_EAU) */
  coques: readonly (readonly number[])[] = []
  /** 1 si un quai de pierre plonge dans l'eau, 0 si ce n'est qu'un ponton sur ses pieux : la houle passe dessous */
  quai = 0
  particules: Particule[] = []
  /** rubans d'éclair : segments [a, b, largeur, intensité] */
  eclairs: [V3, V3, number, number][] = []
  /** les édifices à cerner de leur couleur, et avec quelle force, 0..1 : voir FS_REPERE */
  reperes: { cle: string; c: readonly number[]; force: number }[] = []
  /** la largeur du liseré, en pixels du canvas */
  trait = 2
  private silhouettes: (Cible & { d: WebGLRenderbuffer }) | null = null
  /** la main des dieux ; null quand ils se taisent */
  divin: Manifeste | null = null
  private corps: (Cible & { prof: WebGLTexture }) | null = null
  private apres: Cible | null = null
  /** l'écran veut l'image plus grande qu'on ne la peint : voir agrandir.ts */
  private agrandit = false
  private petite: Cible | null = null
  /** l'image se cumule d'une fois sur l'autre : voir accumuler.ts. Seul un écran dense s'en sert : un ordinateur calcule tous ses points */
  get accumule(): boolean {
    return this.cumuler
  }
  set accumule(v: boolean) {
    // les cibles ne sont pas les mêmes : elles se referont au prochain `dimensionner`
    if (v !== this.cumuler) this.perimees = true
    this.cumuler = v
  }
  private cumuler = true
  /** le tour de l'image dans son cycle, zéro quand elle ne s'accumule pas ; la finesse où se lisent les matières */
  private fuse = 0
  private fin = 1
  /** la même, que la passe nette ne remplace pas : les deux doivent choisir le même modèle */
  private finEcran = 1
  /** le sol se contente de moins : un cran de finesse demande quatre fois plus de carreaux à peindre */
  private get finDuSol(): number {
    return Math.sqrt(this.fin)
  }
  /** ce qu'on a gardé, à la taille de l'écran : deux toiles qui se relaient, d'où l'on regardait, si elles valent encore, et combien d'images s'y sont suivies */
  private garde: { c: [Cible, Cible]; vp: M4; bon: boolean; n: number; gigue: readonly [number, number] } | null = null
  /** ce qu'on a sondé de l'image du moment et de la précédente, et le chemin de chaque homme : à la taille de l'image peinte */
  private sondes: [Sonde, Sonde] | null = null
  private chemins: Cible | null = null
  /** la dernière image sondée, qui peut être d'une autre taille que celle du moment */
  private sondee: Sonde | null = null
  /** les toiles des dernières finesses, prêtes à resservir : voir `dimensionner` */
  private jeux = new Map<string, Jeu>()
  /** ces toiles-là ne conviennent plus : au prochain `dimensionner`, on les jette au lieu de les ranger */
  private perimees = false
  /** d'où vient chaque homme, un rectangle par personne ; et de quoi les tracer */
  private mouvements = new Mouvements()
  private elans: { vao: WebGLVertexArrayObject; buf: WebGLBuffer } | null = null
  /** ce que l'on suit des yeux et le rayon à dégager devant lui : voir `Regard.sujet` */
  sujet: [number, number, number, number] = [0, 0, 0, 0]
  /** plus près de l'œil que cela, un passant s'efface ; par les yeux du chef, on tolère les visages */
  frole = 2
  /** profondeur de champ, 0..1 : le lointain se fond et le tout premier plan s'adoucit */
  champ = 0
  /** embrasement du ciel par la foudre, 0..1 */
  flash = 0
  /** les couches dont on se passe, le temps de peser les autres : voir `Dosage.peser` */
  sans: ReadonlySet<string> = new Set()
  /** ce que les murs cachent à l'œil : voir masque.ts */
  readonly masque = new Masque()
  /** les jauges de vie, posées en dernier sur l'écran lui-même : voir barres.ts */
  barres: Barres | null = null
  private derriere = (b: Boite): boolean => this.masque.cache(b)
  readonly sondeur = new Sondeur()
  vp: M4 = new Float32Array(16)
  inv: M4 = new Float32Array(16)

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 indisponible')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
      throw new Error('rendu HDR indisponible')
    this.gl = gl
    taire(gl)
    this.multi = gl.getExtension('WEBGL_multi_draw')
    // à demander avant toute compilation : voir la fin de ce constructeur
    const e = gl.getExtension('WEBGL_debug_renderer_info')
    this.puce = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    this.devancer = !/adreno|mali|immortalis|powervr|videocore|tegra|apple|swiftshader|llvmpipe|basic render/i.test(this.puce)
    this.vide = gl.createVertexArray()!
    this.postures = new Postures(gl, !!gl.getExtension('EXT_color_buffer_float'))
    this.partVao = gl.createVertexArray()!
    this.partBuf = gl.createBuffer()!
    gl.bindVertexArray(this.partVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf)
    for (const [i, n, o] of [[0, 4, 0], [1, 4, 16], [2, 1, 32]] as const) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o)
      gl.vertexAttribDivisor(i, 1)
    }
    this.eclairVao = gl.createVertexArray()!
    this.eclairBuf = gl.createBuffer()!
    gl.bindVertexArray(this.eclairVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.eclairBuf)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0)
    gl.bindVertexArray(null)

    this.toits = this.cible(TOITS_PX, TOITS_PX)
    this.voute = this.cible(TOITS_PX / 4, TOITS_PX / 4, gl.R8)
    this.rebond = [0, 1].map(() => this.cible(REBOND_PX, REBOND_PX, gl.RGBA8))
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
    if (ext) this.chrono = { ext, file: [], ms: [], actif: false }
    this.qualite = this.pressentir()
    // demandés une fois pour toutes : en pleine partie, la réponse n'arrive qu'après toutes les images en attente,
    // et chaque changement de finesse figeait un téléphone deux dixièmes de seconde
    this.echantillonsMax = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0
    this.rbMax = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
    const an = gl.getExtension('EXT_texture_filter_anisotropic')
    if (an) this.anisoMax = gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number

    this.sol = gl.createTexture()!
    // tant que personne n'a peint la campagne, elle est en friche
    this.pays = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.pays)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    // la table de hasard où puisent tous les shaders : 256 × 256 octets tirés ici
    this.hasard = gl.createTexture()!
    const R = alea(9)
    gl.bindTexture(gl.TEXTURE_2D, this.hasard)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({ length: 65536 }, () => R() * 256))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    // valeurs constantes des attributs d'instance pour les objets uniques
    gl.vertexAttrib4f(5, 0, 0, 0, 0)
    gl.vertexAttrib4f(6, 1, 1, 1, 1)
    gl.vertexAttrib4f(7, 0, 0, 0, 0)

    // tout ce qui se demande à la carte l'a été : dès qu'une compilation court, la moindre question attend la fin de toutes,
    // et la page avec elle — cinq secondes sur les douze du lancement. Rien d'autre ne doit suivre.
    gl.getExtension('KHR_parallel_shader_compile')
    const P = (nom: string, vs: string, fs: string) => this.lancer(nom, vs, fs)
    // les plus longs d'abord : c'est eux que l'on attend
    P('postures', VS_POSTURES, FS_POSTURES)
    P('scene', S.VS_SCENE, S.FS_SCENE)
    P('solide', S.VS_SCENE, S.FS_SOLIDE)
    P('arbre', S.VS_SCENE, S.FS_ARBRE)
    P('gens', S.VS_GENS, S.FS_GENS)
    P('pave', S.VS_SCENE, S.FS_PAVE)
    P('peindre', S.VS_SCENE, S.FS_PEINDRE)
    P('solideLoin', S.VS_SCENE, S.FS_SOLIDE_LOIN)
    P('sol', S.VS_SCENE, S.FS_SOL)
    P('herbe', S.VS_HERBE, S.FS_VERDURE)
    P('gazon', G.VS_GAZON, S.FS_VERDURE)
    P('semis', G.VS_SEMIS, G.FS_SEMIS)
    P('prairie', S.VS_PLEIN, S.FS_PRAIRIE)
    P('fleur', S.VS_FLEUR, S.FS_VERDURE)
    P('toits', S.VS_OMBRE, S.FS_TOITS)
    P('enfler', S.VS_PLEIN, S.FS_ENFLER)
    P('voute', S.VS_PLEIN, S.FS_VOUTE)
    P('rebond', S.VS_PLEIN, S.FS_REBOND)
    for (const c of COUCHES) P(`c-${c}`, S.VS_PLEIN, FS_CUISSON[c])
    P('c-guide', S.VS_PLEIN, FS_GUIDE)
    P('c-pente', S.VS_PLEIN, FS_PENTE)
    P('ombre', S.VS_OMBRE, S.FS_OMBRE)
    P('ombreSolide', S.VS_OMBRE, S.FS_RIEN)
    P('ombreFine', S.VS_OMBRE_FINE, S.FS_OMBRE)
    P('ombreSolideFine', S.VS_OMBRE_FINE, S.FS_RIEN)
    if (this.devancer) P('fond', S.VS_OMBRE, S.FS_FOND)
    P('ombreGens', S.VS_OMBRE_GENS, S.FS_OMBRE)
    P('remettre', S.VS_CARREAUX, S.FS_REMETTRE)
    P('garder', S.VS_CARREAUX, S.FS_GARDER)
    P('e-poser', S.VS_CARREAUX, S.FS_RIEN)
    P('e-relever', S.VS_PLEIN, S.FS_RELEVER)
    P('nuages', S.VS_PLEIN, S.FS_NUAGES)
    P('ciel', S.VS_PLEIN, S.FS_CIEL)
    P('eau', S.VS_EAU, S.FS_EAU)
    P('douve', S.VS_EAU, S.FS_DOUVE)
    P('fleuve', S.VS_EAU, S.FS_FLEUVE)
    P('part', S.VS_PART, S.FS_PART)
    P('meteo', S.VS_METEO, S.FS_METEO)
    P('eclair', S.VS_ECLAIR, S.FS_ECLAIR)
    P('dieu', D.VS_DIEU, D.FS_DIEU)
    P('poser', S.VS_PLEIN, D.FS_POSER)
    P('divin', D.VS_DIVIN, D.FS_DIVIN)
    P('empreinte', S.VS_PLEIN, D.FS_EMPREINTE)
    P('ssao', S.VS_PLEIN, S.FS_SSAO)
    P('flou', S.VS_PLEIN, S.FS_FLOU)
    P('seuil', S.VS_PLEIN, S.FS_SEUIL)
    for (const n of [1, 2, 3]) P(`flouG${n}`, S.VS_PLEIN, S.fsFlouG(n))
    P('champ', S.VS_PLEIN, S.FS_CHAMP)
    P('rais', S.VS_PLEIN, S.FS_RAIS)
    P('repere', S.VS_OMBRE, S.FS_REPERE)
    P('barres', VS_BARRES, FS_BARRES)
    P('final', S.VS_PLEIN, S.FS_FINAL)
    P('finalCerne', S.VS_PLEIN, S.FS_FINAL_CERNE)
    if (typeof devicePixelRatio === 'number' && devicePixelRatio > DENSE) {
      P('agrandir', S.VS_PLEIN, FS_AGRANDIR)
      // ils se compilent en un dixième de seconde ; demandés après coup, ils en coûtaient une au lever du rideau
      for (const q of CUMUL) P(...q)
    }
  }

  /** premier palier, d'après le nom de la puce : la mesure corrigera */
  private pressentir(): number {
    const nom = this.puce
    if (/swiftshader|llvmpipe|basic render|software/i.test(nom)) return 0
    // les puces de téléphone récentes valent un portable de bureau : Snapdragon 8 Gen 2 et suivants, Immortalis
    if (/adreno \(tm\) (7[4-9]|8)\d|immortalis/i.test(nom)) return 2
    if (/intel(?!.*arc)|mali|adreno|powervr|videocore|tegra|vega \d|radeon\(tm\) graphics/i.test(nom)) return 1
    return /rtx|radeon rx|apple m\d|arc/i.test(nom) ? 3 : 2
  }

  /** impose un palier (0 à 3), ou rend la main au réglage automatique avec null */
  forcer(q: number | null): void {
    this.force = q !== null
    if (q !== null) this.regler(q)
  }

  regler(q: number): void {
    q = borne(Math.round(q), 0, PALIERS.length - 1)
    if (q === this.qualite) return
    const avant = PALIERS[this.qualite]
    this.qualite = q
    const p = PALIERS[q]
    this.oublierOmbres()
    // les matières déjà cuites restent : seules la définition des cibles et l'anisotropie changent
    if (p.echantillons !== avant.echantillons && !this.cumule) this.perimees = true
    if (this.matA) this.affiner()
  }

  /** lance la compilation sans l'attendre : le pilote travaille sur ses propres fils */
  private lancer(nom: string, vs: string, fs: string): void {
    const gl = this.gl
    const p = gl.createProgram()!
    const sh = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([t, src]) => {
      const s = gl.createShader(t)!
      gl.shaderSource(s, enEntiers(src))
      gl.compileShader(s)
      gl.attachShader(p, s)
      return s
    })
    gl.linkProgram(p)
    this.enCours.push({ nom, p, sh })
  }

  /**
   * Vrai quand tous les programmes sont liés et les matières cuites. Les matières
   * n'attendent que leurs propres programmes : elles cuisent pendant que les gros
   * compilent encore, et le lancement y gagne trois secondes.
   */
  pret(): boolean {
    // les modèles de loin se préparent pendant que l'on bâtit
    if (!this.sansTailleur) this.tailler(6)
    const lies = this.relier()
    if (!this.cuit && !this.enCours.some((e) => e.nom.startsWith('c-'))) {
      this.cuit = true
      this.four = this.cuire()
    }
    // tant que l'épreuve attend sa réponse, rien d'autre ne part à la carte : la lire obligerait le pilote à finir d'abord tout le reste
    const four = !this.releveur?.fini && this.enfourner()
    return this.eprouverOmbres() && four && lies && this.cuit
  }

  /** fait avancer la cuisson d'une matière ; vrai quand le four est vide */
  private enfourner(): boolean {
    const gl = this.gl
    if (this.four) {
      // la carte rend sa copie avant de recevoir la matière suivante : la file resterait
      // pleine, et la première question posée au pilote attendrait qu'elle se vide
      if (this.borne) {
        if (gl.isContextLost() || gl.getSyncParameter(this.borne, gl.SYNC_STATUS) !== gl.SIGNALED) return false
        gl.deleteSync(this.borne)
        this.borne = null
      }
      if (this.four.next().done) this.four = undefined
      else {
        this.borne = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        gl.flush()
      }
    }
    return !this.four
  }

  /**
   * Recueille les programmes à mesure qu'ils sont liés ; vrai quand il n'en manque
   * plus. Interroger un programme trop tôt bloquerait la page jusqu'à la fin de sa
   * compilation : on demande d'abord s'il est prêt.
   */
  private relier(): boolean {
    const gl = this.gl
    if (!this.enCours.length) return true
    if (gl.isContextLost()) return false
    const par = gl.getExtension('KHR_parallel_shader_compile')
    const finis = this.enCours.filter((e) => !par || gl.getProgramParameter(e.p, par.COMPLETION_STATUS_KHR))
    for (const { nom, p, sh } of finis) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(`programme ${nom} : ${sh.map((s) => gl.getShaderInfoLog(s) ?? '').join('')} ${gl.getProgramInfoLog(p)}`)
      sh.forEach((s) => gl.deleteShader(s))
      const u: Prog['u'] = {}
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(p, i)!
        u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name)!
      }
      if (u.uBruit) {
        gl.useProgram(p)
        gl.uniform1i(u.uBruit, 7)
      }
      this.progs[nom] = { p, u }
    }
    this.enCours = this.enCours.filter((e) => !finis.includes(e))
    return !this.enCours.length
  }

  /**
   * Peint les matières une fois pour toutes, puis se défait des programmes qui ont
   * servi. Une par image : d'un trait, la page ne répondait plus pendant trois secondes.
   */
  private four?: Generator<void, void>
  private cuit = false
  private borne: WebGLSync | null = null
  private *cuire(): Generator<void, void> {
    const gl = this.gl
    const n = PALIERS[this.qualite].matiere
    const crue = [0, 1].map(() => {
      const c = this.cible(n, n)
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.REPEAT)
      return c
    })
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    crue.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0))
    const deux = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]
    gl.drawBuffers(deux)
    const niveaux = Math.log2(n) + 1
    const tableau = (f: number) => {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, niveaux, f, n, n, COUCHES.length)
      return t
    }
    gl.activeTexture(gl.TEXTURE0)
    this.matA = tableau(gl.SRGB8_ALPHA8)
    this.matN = tableau(gl.RGBA8)
    const range = gl.createFramebuffer()!
    const poser = (cote: number) => {
      gl.bindVertexArray(this.vide)
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)
      gl.viewport(0, 0, cote, cote)
    }
    const pente = this.progs['c-pente']
    // les feuilles de l'herbier, tirées ici : le shader qui les peint n'a plus qu'à les lire
    const feuilles = gl.createTexture()!
    const table = herbier()
    gl.bindTexture(gl.TEXTURE_2D, feuilles)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, table.length / RAMEAUX.length / 4, RAMEAUX.length, 0, gl.RGBA, gl.FLOAT, table)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
    for (const [i, c] of COUCHES.entries() as IterableIterator<[number, Couche]>) {
      poser(n)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      const cuit = this.progs[`c-${c}`]
      gl.useProgram(cuit.p)
      if (cuit.u.uHerbier) this.lier(0, feuilles, cuit.u.uHerbier)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, range)
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.matA, 0, i)
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, this.matN, 0, i)
      gl.drawBuffers(deux)
      gl.useProgram(pente.p)
      this.lier(0, crue[0].tex, pente.u.uA)
      this.lier(1, crue[1].tex, pente.u.uB)
      gl.uniform2f(pente.u.uEtendue, ...ETENDUE[c])
      gl.uniform1f(pente.u.uBrut, c === 'RAMEAU' ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      yield
    }
    // le guide se lit au plus proche : entre deux dalles, une moyenne ne voudrait rien dire
    const g = this.cible(1024, 1024, gl.RGBA8)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.REPEAT)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
    poser(1024)
    gl.useProgram(this.progs['c-guide'].p)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.guide = g.tex
    yield
    gl.activeTexture(gl.TEXTURE0)
    for (const t of [this.matA, this.matN]) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    }
    this.affiner()
    yield
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    for (const f of [fb, range, g.fb, ...crue.map((c) => c.fb)]) gl.deleteFramebuffer(f)
    for (const c of [...crue.map((q) => q.tex), feuilles]) gl.deleteTexture(c)
    for (const nom of Object.keys(this.progs))
      if (nom.startsWith('c-')) {
        gl.deleteProgram(this.progs[nom].p)
        delete this.progs[nom]
      }
  }

  private affiner(): void {
    const gl = this.gl
    const e = gl.getExtension('EXT_texture_filter_anisotropic')
    if (!e) return
    const max = Math.min(PALIERS[this.qualite].aniso, this.anisoMax)
    gl.activeTexture(gl.TEXTURE0)
    for (const t of [this.matA, this.matN]) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, max)
    }
  }

  /**
   * Les cartes d'ombre, une par couche d'une même texture de profondeur. Côte à côte sur une seule image, il fallait en effacer
   * une tranche : la puce Intel y passait 1,3 ms par carte (4,5 à 2048 points de côté), contre un vingtième pour une couche
   * entière ; et une puce de téléphone relisait ce que l'on ne touchait pas.
   * Une couche se peint et se lit ; on n'y recopie jamais rien (voir epreuve.ts). La réserve est donc une texture à part.
   */
  private dresserOmbres(cote: number): void {
    const gl = this.gl
    if (cote === this.ombreCote) return
    this.ombreCote = cote
    if (this.ombreTex) gl.deleteTexture(this.ombreTex)
    if (this.reserve) gl.deleteTexture(this.reserve.tex)
    if (!this.brute) {
      this.brute = gl.createSampler()!
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(this.brute, f, gl.NEAREST)
    }
    this.ombreTex = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.ombreTex)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, cote, cote, CARTES)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, f, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, w, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.depthMask(true)
    // une carte que rien n'a encore peinte ne fait d'ombre à personne
    const brancher = (fb: WebGLFramebuffer, attacher: () => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      attacher()
      gl.drawBuffers([gl.NONE])
      gl.clear(gl.DEPTH_BUFFER_BIT)
      return fb
    }
    this.ombreFbs = Array.from({ length: CARTES }, (_, k) => brancher(this.ombreFbs[k] ?? gl.createFramebuffer()!, () => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.ombreTex, 0, k)))
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, cote, cote)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    this.reserve = { tex, fb: brancher(this.reserve?.fb ?? gl.createFramebuffer()!, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0)) }
    this.oublierOmbres()
  }
  /** toutes les cartes sont à refaire, et chacune retrouve sa couche */
  private oublierOmbres(): void {
    this.cascades = []
    this.visees = []
    this.elan = null
    this.ouvrage = this.dessous = null
    this.ombreLibre = CARTES - 1
  }

  /** ce que l'épreuve a dit des cartes d'ombre de cette puce : voir epreuve.ts ; `null` tant qu'elle court */
  verdict: Verdict | null = null
  get ombres(): Ombres {
    return this.verdict?.ombres ?? 'saines'
  }
  private epreuve: Generator<void, Verdict> | null = null
  private releveur: (Cible & { pbo: WebGLBuffer; fini: WebGLSync | null }) | null = null
  /** un geste de l'épreuve ; vrai quand elle est passée. Elle court pendant que les gros programmes compilent, et ne fait attendre personne */
  private eprouverOmbres(): boolean {
    if (this.verdict) return true
    const gl = this.gl
    if (gl.isContextLost() || ['e-poser', 'e-relever', 'garder', 'remettre'].some((n) => !this.progs[n])) return false
    // à la taille des téléphones : à ce moment le palier n'est qu'un pressentiment, et le double prendrait quatre-vingts mégaoctets pour rien
    this.dresserOmbres(PALIERS[0].ombre)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    this.epreuve ??= eprouver(this.banc())
    const { value, done } = this.epreuve.next()
    if (!done) return false
    this.verdict = value
    this.epreuve = null
    this.oublierOmbres()
    const { tex, fb, pbo } = this.releveur!
    gl.deleteTexture(tex)
    gl.deleteFramebuffer(fb)
    gl.deleteBuffer(pbo)
    this.releveur = null
    for (const n of ['e-poser', 'e-relever']) {
      gl.deleteProgram(this.progs[n].p)
      delete this.progs[n]
    }
    return true
  }
  /** les gestes de l'épreuve sont ceux de la partie, sur les mêmes textures */
  private banc(): Banc {
    const gl = this.gl
    const brancher = (k: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ombreFbs[k])
      gl.viewport(0, 0, this.ombreCote, this.ombreCote)
    }
    return {
      cartes: CARTES,
      effacer: (k) => {
        brancher(k)
        gl.clear(gl.DEPTH_BUFFER_BIT)
      },
      peindre: (k, l, z) => {
        brancher(k)
        const p = this.progs['e-poser']
        gl.useProgram(p.p)
        gl.uniform1f(p.u.uZ, z)
        aligner(l, this.lignes)
        this.poserCarreaux(p)
      },
      garder: (k, l) => this.garder(k, l),
      remettre: (k, l) => {
        brancher(k)
        this.remettre(l)
      },
      recopier: (k, c) => {
        const t = this.ombreCote / COTE
        const [x, y] = [(c % COTE) * t, Math.floor(c / COTE) * t]
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.reserve!.fb)
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.ombreFbs[k])
        gl.blitFramebuffer(x, y, x + t, y + t, x, y, x + t, y + t, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      },
      relever: () => {
        const r = (this.releveur ??= { ...this.cible(CARTES * COTE, COTE, gl.RGBA8), pbo: gl.createBuffer()!, fini: null })
        const p = this.progs['e-relever']
        gl.disable(gl.DEPTH_TEST)
        this.plein(p, r)
        this.lireCouche(p, 0)
        gl.uniform1i(p.u.uPas, this.ombreCote / COTE)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindSampler(0, null)
        // la réponse se range chez la carte : on ne l'attend pas, elle viendra dans une image ou deux
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.pbo)
        gl.bufferData(gl.PIXEL_PACK_BUFFER, r.w * r.h * 4, gl.STREAM_READ)
        gl.readPixels(0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, 0)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        r.fini = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        gl.flush()
      },
      lire: () => {
        const r = this.releveur!
        if (r.fini && gl.getSyncParameter(r.fini, gl.SYNC_STATUS) !== gl.SIGNALED) return null
        gl.deleteSync(r.fini)
        r.fini = null
        const lu = new Uint8Array(r.w * r.h * 4)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.pbo)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, lu)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        return Float32Array.from({ length: CARTES * COTE * COTE }, (_, i) => {
          const [k, y, x] = [Math.floor(i / COTE / COTE), Math.floor(i / COTE) % COTE, i % COTE]
          return lu[(y * r.w + k * COTE + x) * 4] / 255
        })
      },
    }
  }

  /** le plan du sol, dessiné au canvas 2D : chemins, dallages, usure, labours */
  poserSol(px: Uint8Array, cote: number): void {
    const gl = this.gl
    this.terres = G.terresNues(px, cote)
    this.vueDuSol.plan++
    gl.bindTexture(gl.TEXTURE_2D, this.sol)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cote, cote, 0, gl.RGBA, gl.UNSIGNED_BYTE, px)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  /** le plan des cultures, autour de la plaine ; vu de biais presque toujours, il lui faut l'anisotropie */
  poserPays(c: TexImageSource): void {
    const gl = this.gl
    this.vueDuSol.plan++
    gl.bindTexture(gl.TEXTURE_2D, this.pays)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    const e = gl.getExtension('EXT_texture_filter_anisotropic')
    if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, this.anisoMax))
  }

  private sommets(vbo: WebGLBuffer): void {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, PAS, 0)
    gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, PAS, 12) // voir OCTETS
    gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_INT, PAS, 16)
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, PAS, 20)
    gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, PAS, 28)
  }

  /** `repete` : le modèle d'un groupe, dont on dessine beaucoup d'exemplaires d'un coup */
  private televerser(m: Maillage, repete = false) {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const vbo = gl.createBuffer()!
    const ibo = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    orienterBois(m)
    gl.bufferData(gl.ARRAY_BUFFER, m.tampon(), gl.STATIC_DRAW)
    this.sommets(vbo)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bindVertexArray(null)
    const idx = m.appret?.idx ?? m.idx
    // une liste retaillée depuis, par un chantier, n'a plus ni loin ni près
    const bornes = !repete && m.bornes?.[2] === idx.length ? m.bornes : undefined
    const finir = (boite: Boite, genre: Genre) => {
      // l'apprenti l'a peut-être déjà rangé (voir relais.ts) ; ce tri-là ne sert qu'une fois, et ne se garde pas
      const pret = repete ? undefined : m.appret?.d
      if (m.appret) m.appret.d = undefined
      const d = pret ?? decouper(m.tampon(), idx, idx.length, boite, bornes, repete ? 'un' : maniere(boite, idx.length, genre), genre === 'bati')
      gl.bindVertexArray(vao)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.idx, gl.STATIC_DRAW)
      gl.bindVertexArray(null)
      return { vao, vbo, ibo, n: idx.length, boite, genre, d }
    }
    if (m.appret) return finir(m.appret.boite, 'bati')
    const boite: Boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
    const o = m.tampon()
    const f = new Float32Array(o.buffer, o.byteOffset, m.n * (PAS / 4))
    let herbe = m.n > 0
    let sol = m.n > 0
    let os = false
    let arbre = m.n > 0
    let pave = m.n > 0
    for (let i = 0; i < m.n; i++) {
      for (let k = 0; k < 3; k++) {
        const v = f[(i * PAS) / 4 + k]
        if (v < boite[k]) boite[k] = v
        if (v > boite[k + 3]) boite[k + 3] = v
      }
      const mat = o[i * PAS + 28]
      if (mat !== MAT.HERBE) herbe = false
      if (mat !== MAT.SOL) sol = false
      if (mat !== MAT.BOIS && mat !== MAT.FEUILLE) arbre = false
      if (mat !== MAT.PAVE) pave = false
      if (o[i * PAS + 29]) os = true
    }
    const genre: Genre = herbe ? 'herbe' : sol ? 'sol' : os ? 'gens' : 'bati'
    return { ...finir(boite, genre), arbre, pave }
  }

  poser(cle: string, m: Maillage | null): Objet | null {
    const a = this.objets.get(cle)
    if (a) this.jeter(a)
    this.objets.delete(cle)
    this.toitsVieux = true
    if (a?.genre === 'sol') this.releve = null
    if (!m || !m.idx.length) return null
    const o: Objet = { ...this.televerser(m), montee: 1, coupe: 1e4, chute: 0, survol: 0 }
    if (o.genre === 'sol') {
      const u = m.tampon()
      o.releve = new Peau.Hauteurs().relever(new Float32Array(u.buffer, u.byteOffset, u.byteLength >> 2), PAS / 4, m.idx)
      this.releve = null
    }
    this.objets.set(cle, o)
    if (o.genre === 'bati') this.cite++
    this.promettre(o, m)
    if (cle === 'terrain' || (o.genre === 'bati' && o.n > 1500)) this.sondeur.demander(cle, o, m)
    return o
  }
  /** un modèle assez lourd aura sa version de loin ; elle se taille plus tard, sans retarder l'ouverture */
  private promettre(o: Objet | Groupe, m: Maillage): void {
    if (o.n > ('nb' in o ? 90 : 1500) && (o.genre === 'bati' || o.genre === 'gens' || o.genre === 'sol')) this.aTailler.push({ o, m, idx: m.appret?.idx ?? m.idx })
    else {
      // les petits n'auront pas de version de loin : leur ombre s'allège tout de suite
      dUnTrait(this.alleger(o, [m.tampon()], o.d.idx, []))
      this.oublier(o)
    }
  }
  /** donne à un modèle le flux que son ombre lira : voir flux.ts. Tant qu'il ne l'a pas, elle lit ses sommets d'origine */
  private *alleger(o: Objet | Groupe, octets: readonly Uint8Array[], idx: ArrayLike<number>, legers: readonly Leger[]): Generator<void, void> {
    if (o.genre !== 'bati' || ('nb' in o && !o.ombre) || !idx.length) return
    const x = yield* fondre({ octets, idx, base: o.d.base, legers: legers.map((l) => l.rangs), pare: o.d.pare && !('nb' in o) })
    if (!x || o.mort || o.flux) return
    const gl = this.gl
    const tampons = [x.pleins, x.troues, x.idx].map((d, k) => {
      const cible = k < 2 ? gl.ARRAY_BUFFER : gl.ELEMENT_ARRAY_BUFFER
      const t = gl.createBuffer()!
      gl.bindVertexArray(null)
      gl.bindBuffer(cible, t)
      gl.bufferData(cible, d, gl.STATIC_DRAW)
      return t
    })
    const vaos = [8, 16].map((pas, k) => {
      const vao = gl.createVertexArray()!
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, tampons[k])
      gl.enableVertexAttribArray(0)
      gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, pas, 0)
      if (k) {
        gl.enableVertexAttribArray(3)
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, pas, 8)
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tampons[2])
      if ('nb' in o) this.exemplaires(o.inst)
      return vao
    }) as FluxPose['vaos']
    gl.bindVertexArray(null)
    legers.forEach((l, i) => (l.fins = x.legers[i]))
    o.flux = { vaos, tampons, coupure: x.coupure, mot: x.idx.BYTES_PER_ELEMENT as 2 | 4, coin: x.coin, grain: x.grain, base: x.base, de: [0, 0] }
  }
  /** les douze nombres de chaque exemplaire, lus depuis le `de`-ième */
  private exemplaires(inst: WebGLBuffer): void {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, inst)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(5 + i)
      gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16)
      gl.vertexAttribDivisor(5 + i, 1)
    }
  }
  /** sa liste est chez la carte : on n'en garde pas une seconde ici */
  private oublier(o: Objet | Groupe): void {
    o.d.idx = new Uint32Array(0)
    o.d.ou = () => 0
  }
  /** taille les versions de loin en attente, `ms` millisecondes par image au plus */
  private tailler(ms: number): void {
    if (!this.aTailler.length && !this.enTaille) return this.sondeur.avancer()
    this.confier()
    const fin = performance.now() + ms
    while (performance.now() < fin) {
      if (!this.enTaille) {
        // ce que le tailleur a rendu d'abord ; sans lui, on taille soi-même
        const i = this.aTailler.findIndex((q) => q.loins || !this.tailleurs.length)
        if (i < 0) return
        const [q] = this.aTailler.splice(i, 1)
        this.enTaille = { q, g: this.degrossir(q) }
      }
      if (!this.enTaille.g.next().done) continue
      this.oublier(this.enTaille.q.o)
      this.enTaille = null
    }
  }
  /** ce qu'il faut réduire d'un modèle, et jusqu'où ; null si un chantier l'a changé depuis : sa liste ne dirait plus la vérité */
  private mesurer({ o, m, idx }: ATailler): { erreurs: readonly number[]; esq: number; porte: number; fin: number } | null {
    if (o.mort || idx !== (m.appret?.idx ?? m.idx) || idx.length < o.n) return null
    const b = 'nb' in o || m.bornes?.[2] !== idx.length ? undefined : m.bornes
    return { erreurs: o.genre === 'sol' ? MAILLES_SOL : o.genre === 'gens' ? MAILLES_GENS : 'nb' in o ? MAILLES : [...MAILLES, MAILLE_OMBRE], esq: b?.[0] ?? 0, porte: b?.[3] || b?.[1] || o.n, fin: b?.[1] || o.n }
  }
  /** le fil à part qui réduit les modèles ; il ne reste que tant qu'on lui doit de l'ouvrage */
  private tailleurs: { w: Worker; charge: number }[] = []
  private sansTailleur = typeof Worker === 'undefined'
  private cles = 0
  private confier(): void {
    if (this.sansTailleur) return
    const congedier = () => {
      for (const { w } of this.tailleurs) w.terminate()
      this.tailleurs = []
    }
    if (this.tailleurs.length && !this.enTaille && !this.aTailler.length) return congedier()
    const attente = this.enMain
    // huit cœurs dans un téléphone, quatre dans un vieil ordinateur : l'image et le navigateur gardent les leurs
    const bras = (navigator.hardwareConcurrency ?? 4) >= 8 ? 3 : 1
    // quelques-uns d'avance, pas tous : chacun emporte une copie de son modèle
    for (const q of this.aTailler) {
      if (attente.size >= bras + 2) return
      if (q.parti) continue
      q.parti = true
      const t = this.mesurer(q)
      if (!t) {
        q.loins = []
        continue
      }
      try {
        let t0 = this.tailleurs.reduce<(typeof this.tailleurs)[number] | null>((m, t) => (m && m.charge <= t.charge ? m : t), null)
        if (!t0 || (t0.charge > 0 && this.tailleurs.length < bras)) {
          const w = new Worker(new URL('./tailleur.ts', import.meta.url), { type: 'module' })
          const lui = (t0 = { w, charge: 0 })
          this.tailleurs.push(t0)
          w.onmessage = ({ data: [cle, l] }: MessageEvent<[number, (Loin | null)[]]>) => {
            lui.charge--
            const r = attente.get(cle)
            attente.delete(cle)
            if (r) r.loins = l
            if (!attente.size && this.aTailler.every((a) => a.parti)) congedier()
            else this.confier()
          }
          // pas de fil à part ici : on taillera sur celui de l'image, comme avant
          w.onerror = () => {
            this.sansTailleur = true
            attente.clear()
            congedier()
          }
        }
        const cle = ++this.cles
        const tampon = q.m.tampon().slice()
        const idx = Uint32Array.from(q.idx)
        attente.set(cle, q)
        t0.charge++
        t0.w.postMessage({ cle, tampon, n: q.m.n, idx, ...t }, [tampon.buffer, idx.buffer])
      } catch {
        this.sansTailleur = true
        attente.clear()
        return congedier()
      }
    }
  }
  private enMain = new Map<number, ATailler>()
  /** reste-t-il des modèles à réduire ? Tant que oui, la cadence ne dit rien de vrai */
  /** combien de modèles attendent leur version de loin */
  get aPolir(): number {
    return this.aTailler.length + (this.enTaille ? 1 : 0)
  }
  get enTravaux(): boolean {
    return this.aTailler.length > 0 || !!this.enTaille
  }
  private *degrossir(q: ATailler): Generator<void, void> {
    const { o, m, idx } = q
    const gl = this.gl
    const t = this.mesurer(q)
    if (!t) return
    const { erreurs: mailles, esq, porte: a, fin: z } = t
    const perime = () => !this.mesurer(q)
    const nb = m.n
    let base = nb
    const listes: (Loin | null)[] = []
    for (const [i, c] of mailles.entries()) {
      const l = q.loins ? (q.loins[i] ?? null) : yield* allegerPeuAPeu(m, idx, c * (o.genre === 'sol' ? 12 : CASE_PAR_ERREUR), a, z, base, esq)
      base += (l?.sommets.length ?? 0) / PAS
      listes.push(l)
    }
    const total = listes.reduce((s, l) => s + (l?.idx.length ?? 0), o.n)
    if (perime() || m.n !== nb) return
    if (total === o.n) return yield* this.alleger(o, [m.tampon()], o.d.idx, [])
    const v = new Uint32Array(total)
    v.set(o.d.idx)
    let de = o.n
    const legers: Leger[] = []
    const u = m.tampon()
    const f = new Float32Array(u.buffer, u.byteOffset, u.byteLength >> 2)
    // un panneau élargi, un coin refait ne sont pas dans le modèle : leurs sommets se rangent à sa suite
    const plus = new Uint8Array((base - nb) * PAS)
    let bout = 0
    for (const l of listes) {
      if (l) plus.set(l.sommets, bout)
      bout += l?.sommets.length ?? 0
    }
    const s = new Float32Array(plus.buffer)
    for (const [i, l] of listes.entries()) {
      if (!l) continue
      yield
      const mat = (k: number) => (k < nb ? u[k * PAS + 28] : plus[(k - nb) * PAS + 28])
      const ici = (k: number) => (k < nb ? o.d.ou(f[k * 8], f[k * 8 + 2]) : o.d.ou(s[(k - nb) * 8], s[(k - nb) * 8 + 2]))
      const r = ranger(l.idx, l.idx.length, o.d.boites.length, 3, o.genre === 'bati', mat, (q) => (q * 3 < l.esquisse ? 0 : q * 3 < l.ombre ? 1 : 2), ici, de)
      v.set(r.idx, de)
      // un pré tout plat tient en deux triangles, qui débordent de leur carré : sa boîte doit les contenir, sans quoi on verrait le vide
      if (o.genre === 'sol' && o.d.boites.length > 1)
        for (let k = 0; k < l.idx.length; k += 3) {
          const b = o.d.boites[ici(l.idx[k])]
          for (let c = 0; c < 9; c++) {
            const w = f[l.idx[k + ((c / 3) | 0)] * 8 + (c % 3)]
            if (w < b[c % 3]) b[c % 3] = w
            if (w > b[(c % 3) + 3]) b[(c % 3) + 3] = w
          }
        }
      legers.push({ maille: mailles[i], rangs: r.rangs })
      de += l.idx.length
    }
    yield
    gl.bindVertexArray(o.vao)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, v, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    if (base > nb) {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.vbo)
      gl.bufferData(gl.ARRAY_BUFFER, base * PAS, gl.STATIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.tampon())
      gl.bufferSubData(gl.ARRAY_BUFFER, nb * PAS, plus)
    }
    o.legers = legers
    yield* this.alleger(o, [m.tampon(), ...listes.flatMap((l) => (l?.sommets.length ? [l.sommets] : []))], v, legers)
  }
  /** la version de loin qui suffit quand un pixel, ou un point d'ombre, couvre `px` mètres */
  private leger(o: Objet | Groupe, px: number, ombre = false): Leger | undefined {
    let choix: Leger | undefined
    const large = Math.min(px * CASE_PX[this.qualite] * (ombre && this.qualite < 2 ? 1.25 : 1), o.genre === 'bati' && !ombre ? MAILLE_OMBRE * 0.99 : 1e9)
    // de près, l'œil compte les pixels : le plus fin des modèles de loin ne sert que là où rien n'en dépasse un
    for (const l of o.legers ?? []) if (l.maille <= large && l.maille <= Math.max(px, large - MAILLES[0])) choix = l
    // le sol n'a pas besoin de cent mille triangles, même sous les pieds du chef : au centimètre près, vingt mille font le même
    return choix ?? (o.genre === 'sol' ? o.legers?.[0] : undefined)
  }
  /**
   * Ce qu'on dessine d'un objet, en plages de sa liste : chaque maison qui se voit, au modèle que sa
   * distance demande. `franche(b)` : rien n'y est à effacer entre l'œil et le chef.
   */
  private plages(o: Objet, passe: Passe, vu: (b: Boite) => boolean, masque: Masque | null, ecart: (b: Boite) => number, detail: number, ombre: boolean, pare: boolean, franche: (b: Boite) => boolean, zone: Zone): number[] {
    const l: number[] = []
    const { boites, base } = o.d
    // le sol se recoud d'un carré à l'autre : tous au même modèle, sans quoi une fente s'ouvrirait
    const uni = o.genre === 'sol' ? ecart(o.boite) : -1
    for (let k = 0; k < Math.min(boites.length, o.leves ?? boites.length); k++) {
      const b = boites[k]
      if (boites.length > 1 && !o.chute && !vu(b)) continue
      const libre = passe !== 'tout' && franche(b)
      if (passe === 'solide' && !libre) continue
      const e = uni < 0 ? ecart(b) : uni
      if (zone && e > LOIN_BATI[this.qualite] !== (zone === 'loin')) continue
      const q = this.leger(o, ombre ? this.maille : e * this.parMetre, ombre)
      // une ombre lit son propre flux, bien plus léger
      const plein = ombre && o.flux ? o.flux.base : base
      const rangs = q ? (ombre && o.flux ? q.fins! : q.rangs) : plein
      // de loin, l'esquisse remplace ce qui ne se lit que de près ; ce menu détail-là n'a pas de version de loin
      const [de, fin] = e > detail ? [0, pare ? 1 : 2] : [1, pare ? 1 : 3]
      // un mur le cache-t-il ? On ne le demande que s'il y a quelque chose à dessiner
      let su = !masque || boites.length < 2 || !!o.chute
      morceau: for (let g = passe === 'reste' && libre ? 1 : 0; g < (passe === 'solide' ? 1 : 2); g++)
        for (let c = de; c <= fin; c++) {
          const r = (c < 3 ? rangs : plein)[g][c]
          if (r[k] >= r[k + 1]) continue
          if (!su && masque!.cache(b)) break morceau
          su = true
          l.push(r[k], r[k + 1])
        }
    }
    return recoller(l)
  }
  /** plusieurs morceaux d'un même modèle d'un seul ordre, quand la carte le permet ; `l` : le début et la fin de chacun, en indices de `mot` octets */
  private tirer(l: readonly number[], type: number, mot: number): void {
    const { gl, multi } = this
    const n = l.length >> 1
    if (!multi || n < 2) {
      for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, l[i * 2 + 1] - l[i * 2], type, l[i * 2] * mot)
      return
    }
    if (this.combien.length < n) [this.combien, this.debuts] = [new Int32Array(n * 2), new Int32Array(n * 2)]
    const { combien, debuts } = this
    for (let i = 0; i < n; i++) {
      combien[i] = l[i * 2 + 1] - l[i * 2]
      debuts[i] = l[i * 2] * mot
    }
    multi.multiDrawElementsWEBGL(gl.TRIANGLES, combien, 0, type, debuts, 0, n)
  }
  private multi: WEBGL_multi_draw | null = null
  private combien = new Int32Array(64)
  private debuts = new Int32Array(64)
  /** autour de quoi tombe ce qui tombe : voir POSER_FIXE */
  private pietiner(u: WebGLUniformLocation | undefined, b: Boite): void {
    if (u) this.gl.uniform4f(u, (b[0] + b[3]) / 2, Math.max(0, b[1]), (b[2] + b[5]) / 2, Math.max(b[3] - b[0], b[5] - b[2]) / 2)
  }
  objet(cle: string): Objet | undefined {
    return this.objets.get(cle)
  }
  /** le même objet sous un autre nom : rien ne repart vers la carte graphique */
  renommer(de: string, vers: string): Objet | undefined {
    const o = this.objets.get(de)
    if (!o) return undefined
    this.poser(vers, null)
    this.objets.delete(de)
    this.objets.set(vers, o)
    return o
  }

  /** un modèle répété : `inst` = 12 flottants par exemplaire (voir le shader) */
  grouper(cle: string, m: Maillage, ombre = true, genre?: Genre, bande?: Bande): void {
    const gl = this.gl
    // la saison change le modèle, pas la place des arbres : ils gardent la leur jusqu'au prochain semis
    const ancien = this.groupes.get(cle)
    if (ancien) this.jeter(ancien)
    const o = this.televerser(m, true)
    const inst = ancien?.inst ?? gl.createBuffer()!
    gl.bindVertexArray(o.vao)
    this.exemplaires(inst)
    gl.bindVertexArray(null)
    const g: Groupe = { ...o, arbre: 'arbre' in o && o.arbre === true, pave: 'pave' in o && o.pave === true, genre: genre ?? o.genre, inst, nb: ancien?.nb ?? 0, rang: 0, hommes: ancien?.hommes, ombre, bande, carres: ancien?.carres ?? [], ou: ancien?.ou, fixe: ancien?.fixe, places: ancien?.places, menu: Math.max(...[0, 1, 2].map((c) => o.boite[c + 3] - o.boite[c])) < 5,
      // l'ombre d'un pavé ou d'une herbe haute ne se lit qu'aux pieds du chef : ailleurs, elle coûtait autant que celle des maisons
      traits: { haute: /^haute~?$/.test(cle), touffe: cle.startsWith('touffe'), menue: /^(haute|pave|dalles|galets)/.test(cle), de: cle.endsWith('~') ? cle.slice(0, -1) : null } }
    this.groupes.set(cle, g)
    this.promettre(g, m)
  }
  repartir(cle: string, d: Float32Array, nb: number, fixe = false): void {
    const g = this.groupes.get(cle)
    if (!g) return
    g.nb = nb
    g.carres = []
    g.fixe = fixe
    if (fixe && g.ombre) this.cite++
    if (!fixe && g.genre === 'bati') g.genre = 'gens'
    if (!nb) return
    const v = this.ranger(g, d, nb)
    if (g.genre === 'gens') g.hommes = v
    if (g.bande?.[2]) g.ou = v
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, g.inst)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, v, fixe ? this.gl.STATIC_DRAW : this.gl.DYNAMIC_DRAW)
  }

  /** trie les exemplaires par carré de terrain ; l'ordre au sein d'un carré reste celui du semis */
  private ranger(g: Groupe, d: Float32Array, nb: number): Float32Array {
    const cases = new Map<number, number[]>()
    const cote = g.fixe ? CARRE : CARRE_GENS
    for (let i = 0; i < nb; i++) {
      // le sud d'abord : la vue du ciel s'ouvre de ce côté, et l'arbre de devant épargne alors de peindre ceux qu'il cache
      const k = -Math.floor(d[i * 12 + 2] / cote) * 1000 + Math.floor(d[i * 12] / cote)
      const l = cases.get(k)
      if (l) l.push(i)
      else cases.set(k, [i])
    }
    const v = new Float32Array(nb * 12)
    // un corps se penche, un bras se tend : on prend large autour du modèle
    const R = Math.max(...g.boite.map(Math.abs)) * 1.5 + 0.3
    g.places = g.fixe ? undefined : { v, large: R }
    let n = 0
    for (const k of [...cases.keys()].sort((a, b) => a - b)) {
      const b: Boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
      const de = n
      for (const i of cases.get(k)!) {
        for (let c = 0, de = i * 12, a = n++ * 12; c < 12; c++) v[a + c] = d[de + c]
        const e = R * Math.max(0.2, d[i * 12 + 7])
        for (let c = 0; c < 3; c++) {
          b[c] = Math.min(b[c], d[i * 12 + c] - e)
          b[c + 3] = Math.max(b[c + 3], d[i * 12 + c] + e)
        }
      }
      g.carres.push({ de, nb: n - de, boite: b })
    }
    return v
  }

  poserEau(cle: string, v: Float32Array | null, idx?: Uint32Array): void {
    const gl = this.gl
    const a = this.eaux.get(cle)
    if (a) this.jeter(a)
    this.eaux.delete(cle)
    if (!v || !idx) return
    const vao = gl.createVertexArray()!
    const vbo = gl.createBuffer()!
    const ibo = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.eaux.set(cle, { vao, vbo, ibo, n: idx.length })
  }

  private jeter(o: { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; mort?: boolean; genre?: Genre; flux?: FluxPose }): void {
    o.mort = true
    if (o.genre === 'bati') this.cite++
    for (const v of o.flux?.vaos ?? []) this.gl.deleteVertexArray(v)
    for (const b of o.flux?.tampons ?? []) this.gl.deleteBuffer(b)
    o.flux = undefined
    this.aTailler = this.aTailler.filter((q) => q.o !== o)
    if (this.enTaille?.q.o === o) this.enTaille = null
    this.gl.deleteVertexArray(o.vao)
    this.gl.deleteBuffer(o.vbo)
    this.gl.deleteBuffer(o.ibo)
  }

  private cible(w: number, h: number, f: number = this.gl.RGBA16F): Cible {
    const gl = this.gl
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return { fb, tex, w, h }
  }

  /** les toiles du moment, telles qu'on les range */
  private jeu(): Jeu {
    const { hdr, corps, apres, nuees, petite, ao, halo, ms, silhouettes, sondes, chemins } = this
    return { hdr, corps, apres, nuees, petite, ao, halo, ms, silhouettes, sondes, chemins }
  }
  private jeterJeu(j: Jeu): void {
    const gl = this.gl
    if (j.ms) {
      gl.deleteFramebuffer(j.ms.fb)
      gl.deleteRenderbuffer(j.ms.c)
      gl.deleteRenderbuffer(j.ms.d)
    }
    if (j.hdr) gl.deleteTexture(j.hdr.prof)
    if (j.corps) gl.deleteTexture(j.corps.prof)
    for (const c of [j.hdr, j.corps, j.apres, j.nuees, j.petite, j.chemins, ...j.ao, ...j.halo, ...(j.sondes ?? []).flatMap((s) => [s, { ...s, tex: s.bas }, { ...s, tex: s.haut }])])
      if (c) {
        gl.deleteTexture(c.tex)
        gl.deleteFramebuffer(c.fb)
      }
    if (j.silhouettes) {
      gl.deleteTexture(j.silhouettes.tex)
      gl.deleteRenderbuffer(j.silhouettes.d)
      gl.deleteFramebuffer(j.silhouettes.fb)
    }
    if (this.sondee && j.sondes?.includes(this.sondee)) this.sondee = null
  }
  /** toutes les toiles, celles qu'on a rangées et l'image gardée comprises */
  private jeterCibles(): void {
    for (const j of [this.jeu(), ...this.jeux.values()]) this.jeterJeu(j)
    this.jeux.clear()
    Object.assign(this, RIEN)
    for (const c of this.garde?.c ?? []) {
      this.gl.deleteTexture(c.tex)
      this.gl.deleteFramebuffer(c.fb)
    }
    this.garde = null
  }

  /** ajoute à une cible une profondeur qu'on pourra relire */
  private creuser(c: Cible): Cible & { prof: WebGLTexture } {
    const gl = this.gl
    const prof = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, prof)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, c.w, c.h)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, prof, 0)
    return { ...c, prof }
  }

  /**
   * `w` x `h` : pixels du canvas ; `k` : pixels calculés pour chacun d'eux, dans un sens ; `agrandit` : s'il en manque, on suit les arêtes.
   *
   * Au téléphone, la finesse suit ce que la puce peut tenir. Refaire les toiles à chaque fois arrêtait l'image d'un quart de
   * seconde sur un Galaxy S25 Ultra : cent cinquante mégaoctets à rendre et à redemander, et le passé perdu avec. On garde donc
   * celles des dernières finesses, et l'image accumulée, qui est à la taille de l'écran, ne se refait jamais pour cela.
   */
  dimensionner(w: number, h: number, k = 1, agrandit = false): void {
    if (agrandit !== this.agrandit) this.perimees = true
    this.agrandit = agrandit
    const lw = Math.max(2, Math.round(w))
    const lh = Math.max(2, Math.round(h))
    if (this.canvas.width !== lw || this.canvas.height !== lh) this.perimees = true
    if (this.canvas.width !== lw) this.canvas.width = lw
    if (this.canvas.height !== lh) this.canvas.height = lh
    const gl = this.gl
    k = Math.min(k, this.rbMax / Math.max(w, h))
    w = Math.max(2, Math.round(w * k))
    h = Math.max(2, Math.round(h * k))
    if (w === this.W && h === this.H && !this.perimees) return
    if (this.perimees || !this.cumule) this.jeterCibles()
    else if (this.hdr) this.jeux.set(`${this.W} ${this.H}`, this.jeu())
    this.perimees = false
    this.W = w
    this.H = h
    const cle = `${w} ${h}`
    const pret = this.jeux.get(cle)
    Object.assign(this, pret ?? RIEN)
    this.jeux.delete(cle)
    // la plus anciennement servie s'en va la première
    for (const [k, j] of this.jeux)
      if (this.jeux.size >= JEUX) {
        this.jeterJeu(j)
        this.jeux.delete(k)
      }
    if (pret) return
    const hdr = this.cible(w, h)
    this.hdr = this.creuser(hdr)
    const m = (v: number, k: number) => Math.max(1, v >> k)
    this.ao = [0, 1].map(() => this.cible(m(w, 1), m(h, 1), gl.RG16F))
    this.halo = [2, 2, 4, 4, 2, 2, 2, 2].map((k) => this.cible(m(w, k), m(h, k)))
    this.nuees = this.cible(m(w, 1), m(h, 1))
    if (this.cumule) return
    const n = Math.min(PALIERS[this.qualite].echantillons, this.echantillonsMax)
    const c = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, c)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h)
    const d = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, d)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
    this.ms = { fb, c, d }
  }
  private get cumule(): boolean {
    return this.accumule && this.agrandit
  }

  /** où tirer l'image avant de l'agrandir ; null quand elle va droit à l'écran */
  private reduite(): Cible | null {
    if (this.cumule && this.garde) return (this.petite ??= this.cible(this.W, this.H, this.gl.RGB10_A2))
    if (!this.agrandit || this.W >= this.canvas.width) return null
    if (!this.progs.agrandir) {
      // une fenêtre passée en cours de route sur un écran dense : le temps que le programme arrive, le tirage étire lui-même
      if (!this.enCours.some((e) => e.nom === 'agrandir')) this.lancer('agrandir', S.VS_PLEIN, FS_AGRANDIR)
      this.relier()
      if (!this.progs.agrandir) return null
    }
    // dix bits par couleur : sur huit, un ciel agrandi se découpe en bandes
    return (this.petite ??= this.cible(this.W, this.H, this.gl.RGB10_A2))
  }

  private lier(unite: number, tex: WebGLTexture, u?: WebGLUniformLocation): void {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0 + unite)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    if (u) gl.uniform1i(u, unite)
  }

  private communs(p: Prog, a: Ambiance, cam: Camera, t: number): void {
    const gl = this.gl
    const { u } = p
    const f3 = (n: string, v: V3) => u[n] && gl.uniform3f(u[n], v[0], v[1], v[2])
    const f1 = (n: string, v: number) => u[n] && gl.uniform1f(u[n], v)
    f3('uSoleil', a.astre)
    f3('uAstre', a.astre)
    f3('uSoleilCol', a.lumiere)
    f3('uZenith', a.zenith)
    f3('uHorizon', a.horizon)
    f3('uAmbHaut', a.ambHaut)
    f3('uAmbBas', a.ambBas)
    f3('uHerbeA', a.herbeA)
    f3('uHerbeB', a.herbeB)
    f3('uOeil', cam.oeil)
    f1('uNuit', a.nuit)
    f1('uCouvert', a.couvert)
    f1('uBrume', a.brume)
    f1('uNeige', a.neige)
    f1('uMouille', a.mouille)
    f1('uSec', a.sec)
    f1('uTapis', G.lisiere(this.qualite))
    f1('uPlage', a.plage ?? 0)
    f1('uT', t)
    if (u.uFuse) gl.uniform2f(u.uFuse, this.fuse, 1)
    f1('uFin', u.uTable ? this.finDuSol : this.fin)
    this.lierTraine(p)
    if (u.uPostures) this.postures.lier(u)
    f1('uEclair', this.flash)
    // les mêmes nuages qu'au-dessus : voir FS_CIEL
    f3('uNues', [t * 0.006, mix(0.56, 0.2, a.couvert), this.qualite > 1 ? 0.6 * (1 - a.nuit) * (1 - a.couvert) : 0])
    if (u.uBeni) gl.uniform2f(u.uBeni, ...(this.divin?.beni ?? [0, 0] as const))
    if (u.uOmbre) {
      const n = this.cascades.length
      const m = new Float32Array(48)
      const c = new Float32Array(12)
      this.cascades.forEach((q, i) => {
        const px = (2 * q.r) / this.ombreCote
        m.set(q.vp, i * 16)
        c.set([px * 1.6 + 0.012, 0.00006 + px * 0.0011, 1 / this.ombreCote, q.couche], i * 4)
      })
      gl.uniformMatrix4fv(u.uVPO, false, m)
      gl.uniform4fv(u.uCasc, c)
      gl.uniform1i(u.uNbCasc, n)
      // un brin d'herbe n'a que faire d'une pénombre : elle coûterait trois fois les lectures
      const brin = p === this.progs.gazon || p === this.progs.herbe || p === this.progs.fleur
      // du ciel, un point d'ombre est plus petit qu'un pixel : fondre deux cartes l'une dans l'autre n'y change rien
      gl.uniform1i(u.uQualite, Math.min(brin || (this.deHaut && this.qualite < 3) ? 1 : 3, PALIERS[this.qualite].finesse))
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.ombreTex)
      gl.uniform1i(u.uOmbre, 0)
    }
    if (u.uMatA) this.lierMatieres(p)
    if (u.uToits) this.lier(4, this.toits.tex, u.uToits)
    if (u.uVoute) this.lier(5, this.voute.tex, u.uVoute)
    // les touffes et les fleurs ne lisent pas les toits : l'unité est libre
    if (u.uPrairie) this.lier(4, this.prairie!.tex, u.uPrairie)
    if (u.uRebond) this.lier(8, this.rebond[0].tex, u.uRebond)
    if (u.uSol) this.lier(1, this.sol, u.uSol)
    if (u.uGuide) this.lier(6, this.guide!, u.uGuide)
    // le sol lit à la fois le rebond (8) et la carte du pays : chacun son unité
    if (u.uPays) this.lier(9, this.pays, u.uPays)
    if (u.uTable) this.lierPeau(p)
    f1('uPortee', PALIERS[this.qualite].portee)
    if (u.uFeux) {
      const n = Math.min(FEUX_MAX, this.feux.length)
      const d = new Float32Array(FEUX_MAX * 4)
      for (let i = 0; i < n; i++) d.set([this.feux[i].x, this.feux[i].y, this.feux[i].z, this.feux[i].r], i * 4)
      if (u.uNbFeux) gl.uniform1i(u.uNbFeux, n)
      gl.uniform4fv(u.uFeux, d)
      if (u.uFoyers) this.lierFoyers(u, d, n, a.nuit)
    }
  }

  /** la carte des feux, refaite quand l'un d'eux s'allume, s'éteint ou se déplace */
  private lierFoyers(u: Prog['u'], d: Float32Array, n: number, nuit: number): void {
    const gl = this.gl
    if (!this.foyers) {
      this.foyers = { tex: gl.createTexture()!, vus: new Float32Array(0), aire: [0, 0, 0, 0], portee: 0 }
      this.lier(10, this.foyers.tex)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32UI, CASES, CASES)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
    }
    const f = this.foyers
    this.lier(10, f.tex, u.uFoyers)
    gl.uniform1f(u.uPorteeFeu, porteeFeu(nuit) ** 2)
    // la carte voit un peu large : au crépuscule, elle ne se refait que huit fois
    const portee = porteeFeu(Math.ceil(nuit * 20) / 20)
    if (f.portee !== portee || f.vus.length !== d.length || d.some((v, i) => v !== f.vus[i])) {
      f.portee = portee
      const c = reperer(this.feux, n, portee)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CASES, CASES, gl.RED_INTEGER, gl.UNSIGNED_INT, c.cases)
      f.vus = d
      f.aire = c.aire
    }
    gl.uniform4fv(u.uAire, f.aire)
  }

  private lierMatieres({ u }: Prog): void {
    const gl = this.gl
    for (const [i, t, n] of [[2, this.matA, 'uMatA'], [3, this.matN, 'uMatN']] as const) {
      if (!u[n]) continue
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.uniform1i(u[n], i)
    }
  }

  /** les cartes de la peau, sur des unités que personne d'autre ne prend */
  private lierPeau({ u }: Prog): void {
    const gl = this.gl
    const { registre, cartes, table } = this.peau!
    gl.activeTexture(gl.TEXTURE11)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, table)
    gl.uniform1i(u.uTable, 11)
    for (const [i, n] of ['uPeauA', 'uPeauB', 'uPeauC'].entries()) this.lier(12 + i, cartes[i], u[n])
    const q = PEAUX[this.qualite]
    gl.uniform4f(u.uPeau, q.grain * this.vueDuSol.large, q.lectures, Peau.COLONNES, registre.places / Peau.COLONNES)
  }

  /**
   * De quoi ranger la peau : la couleur, le relief, et ce que la pluie ou la neige y trouve. Les trois
   * d'emblée : créer la dernière à la première goutte faisait repeindre tout le sol sous les yeux du joueur.
   */
  private dresserPeau(places: number): void {
    const gl = this.gl
    const p = this.peau
    if (p && p.registre.places >= places) return
    gl.activeTexture(gl.TEXTURE0)
    const carte = (w: number, h: number) => {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
      for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, e, gl.CLAMP_TO_EDGE)
      return t
    }
    p?.cartes.forEach((t) => gl.deleteTexture(t))
    const trois = (w: number, h: number) => [0, 1, 2].map(() => carte(w, h))
    const cartes = trois(Peau.COLONNES * Peau.CARREAU, (places / Peau.COLONNES) * Peau.CARREAU)
    const cote = ETABLI * Peau.CARREAU
    const etabli = p?.etabli ?? trois(cote, cote)
    let table = p?.table
    if (!table) {
      table = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, table)
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R32UI, Peau.TABLE, Peau.TABLE, Peau.NIVEAUX)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, f, gl.NEAREST)
    }
    const fb = p?.fb ?? gl.createFramebuffer()!
    const prof = p?.prof ?? gl.createRenderbuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    if (!p) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, prof)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, cote, cote)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, prof)
    }
    etabli.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
    gl.drawBuffers(etabli.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    this.peau = { registre: new Peau.Registre(places), cartes, table, fb, prof, etabli }
  }

  /** une averse derrière le rideau : ce que la carte prépare au premier emploi l'est avant la première vraie goutte */
  repeter(cam: Camera, a: Ambiance, t: number): void {
    this.rendre(cam, { ...a, mouille: 1, chute: 1 }, t)
  }

  /** peint les carreaux de sol que cette vue demande et qui manquent, ou que la saison a changés : quelques-uns par image */
  private peindreSol(a: Ambiance, cam: Camera): void {
    const sols = [...this.objets.values()].filter((o) => o.genre === 'sol')
    if (!sols.length) return
    const v = this.vueDuSol
    if (!this.releve) {
      this.releve = sols.reduce((r, o) => r.joindre(o.releve!), new Peau.Hauteurs())
      v.plan++
    }
    const q = PEAUX[this.qualite]
    this.dresserPeau(q.places)
    const { registre } = this.peau!

    // ── ce que l'on voit, un peu plus large que l'image : en tournant la tête, le bord est déjà peint
    const avant = norm(sub(cam.cible, cam.oeil))
    const vu = voit(produit(perspective(cam.fov * 1.12, this.W / this.H, PRES, LOIN), regarder(cam.oeil, cam.cible)))
    const viser = () => Peau.viser(this.releve!, { oeil: cam.oeil, avant, finesse: this.parMetre * q.grain * v.large * this.finDuSol, lectures: q.lectures }, vu)
    let voulus = viser()
    // s'il en faut plus qu'on n'en peut garder, tous un peu plus larges ; et l'on y revient quand la place se libère
    while (voulus.length > registre.places && v.large < 8) {
      v.large *= 1.15
      voulus = viser()
    }
    if (v.large > 1 && voulus.length < registre.places * 0.7) v.large = Math.max(1, v.large / 1.03)

    // ── ce dont dépend leur couleur : la saison, le rivage, d'où on les regarde
    const haut = cam.oeil[1] - a.plage!
    if (Math.abs(haut - v.haut) > 4) v.haut = haut
    if (!v.recul || Math.abs(Math.log2(this.parMetre / v.recul)) > 0.4) v.recul = this.parMetre
    const cle = [...a.herbeA, ...a.herbeB].map((c) => Math.round(c * 200)).join() + [Math.round(a.sec * 40), Math.round((a.plage ?? 0) * 50), G.lisiere(this.qualite), borne(Math.round(v.haut / 3), 2, 9), v.recul, v.plan].join('|')
    if (cle !== v.cle) {
      v.cle = cle
      v.fois++
    }
    const soleil = Math.round(Math.atan2(a.astre[2], a.astre[0]) / 0.12) + 60
    const version = (c: Peau.Carreau) => {
      const t = Peau.coteDe(c.n)
      const loin = Math.max(Math.abs(c.i * t + t / 2), Math.abs(c.j * t + t / 2)) + t / 2
      return v.fois * 1e6 + (loin - t < TOITS_U / 2 ? (v.voute % 1000) * 1000 : 0) + (loin > 90 ? soleil : 0)
    }
    // une image un peu longue à l'ouverture se remarque moins qu'un sol flou sous les pieds du chef pendant une seconde
    const l = this.hate ? registre.choisir(voulus, version, 1e4) : registre.choisir(voulus, version, registre.coupe(voulus) ? 1e4 : borne(Math.ceil(registre.manque / 10), q.main, 48), q.main)
    if (l.length) this.peindreCarreaux(l, sols, a, borne(v.haut, 4, 30))
    if (registre.change.size) {
      const gl = this.gl
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.peau!.table)
      const T = Peau.TABLE
      for (const n of registre.change) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, n, T, T, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, registre.table, n * T * T)
      registre.change.clear()
    }
  }

  private peindreCarreaux(l: Peau.Carreau[], sols: Objet[], a: Ambiance, haut: number): void {
    const gl = this.gl
    const { fb, cartes } = this.peau!
    const p = this.progs.peindre
    const { u } = p
    const C = Peau.CARREAU
    gl.useProgram(p.p)
    gl.uniform3f(u.uHerbeA, ...a.herbeA)
    gl.uniform3f(u.uHerbeB, ...a.herbeB)
    gl.uniform3f(u.uSoleil, ...a.astre)
    gl.uniform1f(u.uSec, a.sec)
    gl.uniform1f(u.uPlage, a.plage ?? 0)
    gl.uniform1f(u.uTapis, G.lisiere(this.qualite))
    gl.uniform1f(u.uHaut, haut)
    gl.uniform4f(u.uMod, 1, 1e4, 0, 0)
    this.lierMatieres(p)
    this.lier(1, this.sol, u.uSol)
    this.lier(5, this.voute.tex, u.uVoute)
    this.lier(6, this.guide!, u.uGuide)
    this.lier(9, this.pays, u.uPays)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    const lot = ETABLI * ETABLI
    for (let d = 0; d < l.length; d += lot) {
      const ici = l.slice(d, d + lot)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.enable(gl.DEPTH_TEST)
      gl.viewport(0, 0, ETABLI * C, ETABLI * C)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      for (const [k, c] of ici.entries()) {
        const pt = Peau.pointDe(c.n)
        const t = Peau.coteDe(c.n)
        const [x0, z0, large] = [c.i * t - Peau.BORD * pt, c.j * t - Peau.BORD * pt, C * pt]
        const e = 2 / large
        // x vers x, z vers y, la hauteur vers la profondeur : le plus haut gagne
        gl.uniformMatrix4fv(u.uVP, false, new Float32Array([e, 0, 0, 0, 0, 0, -0.004, 0, 0, e, 0, 0, -1 - x0 * e, -1 - z0 * e, 0, 1]))
        gl.uniform1f(u.uRecul, (1.4 * pt) / (this.vueDuSol.recul * PEAUX[this.qualite].grain))
        gl.viewport((k % ETABLI) * C, Math.floor(k / ETABLI) * C, C, C)
        for (const o of sols) {
          const { boites, base } = o.d
          const q = this.leger(o, pt)
          const plages: number[] = []
          boites.forEach((b, m) => {
            if (b[0] > x0 + large || b[3] < x0 || b[2] > z0 + large || b[5] < z0) return
            const rangs = q ? q.rangs : base
            for (let g = 0; g < 2; g++) for (let r = q ? 0 : 1; r <= (q ? 2 : 3); r++) plages.push(rangs[g][r][m], rangs[g][r][m + 1])
          })
          const s = recoller(plages)
          if (!s.length) continue
          gl.bindVertexArray(o.vao)
          for (let i = 0; i < s.length; i += 2) gl.drawElements(gl.TRIANGLES, s[i + 1] - s[i], gl.UNSIGNED_INT, s[i] * 4)
        }
      }
      gl.bindVertexArray(null)
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])
      gl.activeTexture(gl.TEXTURE0)
      for (const [i, t] of cartes.entries()) {
        gl.readBuffer(gl.COLOR_ATTACHMENT0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        for (const [k, c] of ici.entries())
          gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, (c.place % Peau.COLONNES) * C, Math.floor(c.place / Peau.COLONNES) * C, (k % ETABLI) * C, Math.floor(k / ETABLI) * C, C, C)
      }
      gl.readBuffer(gl.COLOR_ATTACHMENT0)
    }
  }

  /** le corps du dieu, à demi-définition, avec sa propre profondeur : voir shaders-divins.ts */
  private incarner(q: NonNullable<Manifeste['dieu']>, a: Ambiance, cam: Camera, t: number): boolean {
    const gl = this.gl
    const g = this.groupes.get(q.cle)
    if (!g) return false
    gl.activeTexture(gl.TEXTURE0)
    this.corps ??= this.creuser(this.qualite > 1 ? this.cible(this.W, this.H) : this.cible(Math.max(1, this.W >> 1), Math.max(1, this.H >> 1)))
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.corps.fb)
    gl.viewport(0, 0, this.corps.w, this.corps.h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const p = this.progs.dieu
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
    this.communs(p, a, cam, t)
    gl.uniform4f(p.u.uLieu, ...q.lieu)
    gl.uniform3f(p.u.uGeste, ...q.geste)
    gl.uniform3f(p.u.uAura, ...q.aura)
    gl.uniform2f(p.u.uVie, ...q.vie)
    gl.uniform1f(p.u.uPied, q.sol)
    gl.bindVertexArray(g.vao)
    gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0)
    return true
  }

  /** ce que leur lumière fait au monde déjà peint ; rend la cible à lire ensuite */
  private empreindre(d: Manifeste, a: Ambiance, cam: Camera, t: number): Cible {
    const hdr = this.hdr!
    if (!d.lumieres.p.length && !d.ondes.p.length && !d.brulures.p.length && !d.dome && !d.eau) return hdr
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0)
    this.apres ??= this.cible(this.W, this.H)
    const p = this.progs.empreinte
    this.plein(p, this.apres)
    this.communs(p, a, cam, t)
    this.lier(0, hdr.tex, p.u.uA)
    this.lier(1, hdr.prof, p.u.uProf)
    gl.uniformMatrix4fv(p.u.uInv, false, this.inv)
    const liste = (l: { p: number[]; c: number[] }, max: number, n: string, a: string, b: string) => {
      const nb = Math.min(max, l.p.length / 4)
      gl.uniform1i(p.u[n], nb)
      if (!nb) return
      gl.uniform4fv(p.u[a], new Float32Array(l.p.slice(0, nb * 4)))
      gl.uniform4fv(p.u[b], new Float32Array(l.c.slice(0, nb * 4)))
    }
    liste(d.lumieres, D.NB.LUM, 'uNbL', 'uLum', 'uLumC')
    liste(d.ondes, D.NB.ONDE, 'uNbO', 'uOnde', 'uOndeC')
    liste(d.brulures, D.NB.BRULE, 'uNbB', 'uBrule', 'uBruleC')
    gl.uniform4fv(p.u.uDome, d.dome?.p ?? [0, 0, 0, 1])
    gl.uniform2fv(p.u.uDomeC, d.dome?.c ?? [1, 0])
    gl.uniform4fv(p.u.uEauMur, d.eau?.mur ?? [0, 0, 1, 0])
    gl.uniform4fv(p.u.uEauC, d.eau?.c ?? [0, 0, 0, 0])
    gl.uniform1f(p.u.uEauL, d.eau?.l ?? 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return this.apres
  }

  private panser(p: Prog): void {
    const d = new Float32Array(16)
    d.set((this.divin?.pans ?? []).slice(0, 16))
    this.gl.uniform4fv(p.u.uPans, d)
  }

  /** dessine ce qui est d'un genre donné et que `vp` peut voir ; `ombre` : seulement ce qui en porte */
  private dessiner(p: Prog, a: Ambiance, genre: Genre, vp: M4, ombre: boolean, tranche = 0, fond = false, passe: Passe = 'tout', zone?: Zone): void {
    const gl = this.gl
    const dans = voit(vp)
    // de loin, une ombre ne sert que là où elle se verra ; et ce qu'un mur cache à l'œil ne part pas à la carte
    const utile = ombre ? this.utile : null
    const masque = ombre || !this.masque.actif || genre === 'voile' || genre === 'dieu' ? null : this.masque
    const vu = utile ? (b: Boite) => dans(b) && utile(b) : masque ? (b: Boite) => dans(b) && !masque.cache(b) : dans
    if (p.u.uPans) this.panser(p)
    if (p.u.uFondu) gl.uniform3f(p.u.uFondu, 0, 1, 0)
    const { herbe, portee } = PALIERS[this.qualite]
    const net = [0.5, 0.75, 1, 1.3][this.qualite]
    const { yeux } = this
    // au-delà, clous et joints passent sous le pixel ; leur ombre, bien avant ; un téléphone s'en lasse plus tôt
    const detail = [13, 18, 34, 44][this.qualite] * (ombre ? 0.35 : 1)
    const ecart = (b: Boite) => auBord(b, yeux)
    // ce qui se dresse entre l'œil et le chef s'efface en fondu : seul le programme qui troue sait le faire
    const { sujet } = this
    const nette = ombre || !(sujet[3] > 0) || genre !== 'bati' ? () => true : (b: Boite) => !frole(b, yeux, sujet, sujet[3] + 0.05)
    const etal: [string, Objet][] = []
    if (passe !== 'arbre' && passe !== 'pave' && passe !== 'chef' && passe !== 'net')
      for (const g of ombre && genre === 'bati' ? (['bati', 'herbe'] as const) : [genre]) for (const q of this.etals.get(g) ?? []) if ((q[1].chute ? dans : vu)(q[1].boite)) etal.push(q)
    // du plus proche au plus lointain : ce que l'on peint d'abord cache le reste ; à égalité, le plus petit, qui est devant
    if (!ombre && etal.length > 1) {
      const rang = new Map(etal.map(([, o]) => [o, ecart(o.boite) + (o.boite[3] - o.boite[0]) * 1e-3]))
      etal.sort((x, y) => rang.get(x[1])! - rang.get(y[1])!)
    }
    for (const [cle, o] of etal) {
      // en chantier, ou en train de tomber, il se coupe à une hauteur : aucun morceau n'est tout à fait plein
      const entier = o.genre === 'bati' && o.coupe > 9e3 && !o.chute
      if (passe === 'solide' && !entier) continue
      // ce qui double un volume n'a pas besoin d'ombre à soi
      const l = this.plages(o, passe, ombre ? vu : dans, masque, ecart, detail, ombre, (ombre || fond) && o.d.pare, entier ? nette : () => false, zone)
      if (!l.length) continue
      if (this.carnet) {
        this.carnet.push({ plein: passe === 'solide', o, flux: o.flux, l, de: 0, nb: 0 })
        continue
      }
      gl.uniform4f(p.u.uMod, o.montee, o.coupe, a.vent, o.chute)
      if (p.u.uRang) gl.uniform1i(p.u.uRang, 0)
      if (o.chute > 0) this.pietiner(p.u.uSocle, o.boite)
      if (p.u.uSurvol) gl.uniform1f(p.u.uSurvol, o.survol)
      if (p.u.uGraine) gl.uniform1f(p.u.uGraine, (cle.charCodeAt(0) * 7 + cle.length * 13) % 11)
      gl.bindVertexArray(o.vao)
      this.tirer(l, gl.UNSIGNED_INT, 4)
    }
    gl.uniform4f(p.u.uMod, 1, 1e4, a.vent, 0)
    if (fond) return
    if (p.u.uSurvol) gl.uniform1f(p.u.uSurvol, 0)
    // leurs taches à eux : ils héritaient de celles du dernier édifice dessiné, et en changeaient quand la caméra tournait
    if (p.u.uGraine) gl.uniform1f(p.u.uGraine, 4)
    if (p.u.uFondu) gl.uniform3f(p.u.uFondu, 0, 1, 0)
    for (const rayon of ombre && genre === 'bati' ? (this.tranche ? (['bati', 'herbe'] as const) : (['bati', 'herbe', 'fleur'] as const)) : [genre]) for (const [cle, g] of this.foules.get(rayon) ?? []) {
      if (ombre && !g.ombre) continue
      // 0 et 1 : ses pleins seulement, ou ce qui troue ; 2 : le groupe entier
      let part = 2
      if (genre === 'gens') {
        if (passe === 'net' ? !g.menu : passe !== 'tout' && (passe === 'chef') !== (cle === 'chef')) continue
      } else if (passe !== 'tout' && !(ombre && g.flux)) {
        const [pleins, l] = g.d.base
        const troue = l[0][0] < l[3][1]
        const bati = g.genre === 'bati'
        const net = bati && (ombre || g.carres.every((c) => nette(c.boite)))
        // un pavé est au sol : il ne cache le chef à personne, et n'a jamais à s'effacer
        if (g.pave && bati) {
          if (passe !== (ombre ? 'solide' : 'pave')) continue
        } else if (g.arbre && !ombre && (troue || !net)) {
          if (passe !== 'arbre') continue
        } else if (net && troue && !ombre && pleins[0][0] < pleins[3][1]) {
          // une porte et son rameau de laurier : le bois se peint avec les murs, le programme qui troue ne garde que les feuilles
          if (passe !== 'solide' && passe !== 'reste') continue
          part = passe === 'solide' ? 0 : 1
        } else if ((net && !troue ? 'solide' : 'reste') !== passe) continue
      }
      const { haute, menue, de: aine } = g.traits
      if (ombre && menue && !(this.qualite > 2 && !this.tranche)) continue
      // quand le modèle détaillé n'a pas d'ombre à lui, le léger lui prête la sienne : une fleur n'en porte qu'à deux pas
      const prete = ombre && aine !== null && !this.groupes.get(aine)?.ombre
      const touffe = g.traits.touffe || g.genre === 'fleur'
      // passé la portée, le shader enfonce ces plantes dans le sol : les envoyer ne servait qu'à occuper la carte
      const courte = touffe || haute
      if (p.u.uSujet && genre === 'gens') gl.uniform4f(p.u.uSujet, 0, 0, 0, cle === 'chef' ? 0 : -this.frole)
      let lie = false
      let modele: Leger | undefined
      const jeter = (de: number, nb: number) => {
        if (this.carnet) {
          // une charrette qui roule a gardé le flux d'un mur, que le programme des gens ne sait pas lire
          const fx = genre === 'gens' ? undefined : g.flux
          const r = fx ? (modele ? modele.fins! : fx.base) : modele ? modele.rangs : null
          const fin = r?.[1][r[1].length - 1][1]
          // le tronc et les feuilles se séparent : seul ce qui se troue demande le programme qui troue
          const l = !fx ? [r ? r[0][0][0] : 0, r ? fin! : g.n] : passe === 'solide' ? [r![0][0][0], r![0][r![0].length - 1][1]] : [r![1][0][0], fin!]
          if (l[1] > l[0]) this.carnet.push({ plein: passe === 'solide', o: g, flux: fx, l, de, nb })
          return
        }
        if (!lie) gl.bindVertexArray(g.vao)
        lie = true
        if (g.de !== de) {
          gl.bindBuffer(gl.ARRAY_BUFFER, g.inst)
          for (let i = 0; i < 3; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16 + de * 48)
          g.de = de
        }
        if (p.u.uRang) gl.uniform1i(p.u.uRang, g.rang + de)
        const r = modele ? modele.rangs : g.d.base
        const debut = r[part & 1][0][0]
        const fin = r[part && 1][r[1].length - 1][1]
        if (fin > debut) gl.drawElementsInstanced(gl.TRIANGLES, fin - debut, gl.UNSIGNED_INT, debut * 4, nb)
      }
      // une ombre se dessine au point de sa carte ; le reste, à la distance de chaque carré
      if (ombre && g.legers) modele = this.leger(g, this.maille * (g.genre === 'gens' ? OMBRE_GENS : 1), true)
      let de = 0
      let nb = 0
      const w = (g.bande?.[2] ?? 0) * net
      // celui qui vient s'installe avant que l'autre ne parte : à moitié présents tous deux, ils laisseraient voir le ciel au travers
      // l'ombre, elle, n'a pas à se fondre : un seul des deux modèles la porte, et le léger suffit dès la deuxième tranche
      const [b0, b1] = !g.bande ? [0, 0] : [g.bande[0] * net + (ombre && g.bande[0] ? w / 2 : 0), g.bande[1] * net - (ombre && !g.bande[0] ? w / 2 : 0)]
      if (p.u.uFondu) gl.uniform3f(p.u.uFondu, ...((w ? (g.bande![0] ? [b0, b0 + w / 2, -1] : [b1 - w / 2, b1, 1]) : [0, 1, 0]) as V3))
      // un carré hors du cadre entre deux autres : quelques exemplaires de trop coûtent moins qu'un second dessin
      let trou = 0
      /** le modèle que demande la distance de ce carré */
      const accorder = (b: Boite) => {
        if (ombre || !g.legers) return
        // celui qui est seul de son espèce, le chef surtout, sait où il est : le carré, lui, commence à trois mètres de ses pieds.
        // Repeint à la finesse de l'écran et suivi de près, il montre son vrai modèle ; toute une foule en ferait autant pour 7 ms sur 55 (puce Intel)
        const l = this.leger(g, (g.nb === 1 ? Math.max(0, auMilieu(b, yeux) - 1) : ecart(b)) * this.parMetre * (cle === 'chef' ? Math.sqrt(this.finEcran) : 1))
        if (l === modele) return
        if (nb) jeter(de, nb)
        nb = 0
        modele = l
      }
      for (const c of g.carres) {
        if ((zone && ecart(c.boite) > LOIN_BATI[this.qualite] !== (zone === 'loin')) || !vu(c.boite) || (passe === 'net' && cle !== 'chef' && auMilieu(c.boite, yeux) < this.netDes)) {
          trou += zone || passe === 'net' ? 1e9 : c.nb
          continue
        }
        let n = c.nb
        if (w) {
          if (ombre && tranche > 0) {
            if (!b0) continue
          } else {
            // un carré de terrain est trop large pour changer d'un bloc : on compte arbre par arbre
            const d = auMilieu(c.boite, yeux)
            const r = long(c.boite[3] - c.boite[0], c.boite[4] - c.boite[1], c.boite[5] - c.boite[2]) / 2
            if (d + r < b0 || d - r >= b1) continue
            if (d - r < b0 || d + r >= b1) {
              // sinon il prendrait le modèle du carré d'avant, et en changerait dès que celui-là n'est plus dessiné
              accorder(c.boite)
              trou = 0
              for (let i = c.de; i < c.de + c.nb; i++) {
                const q = long(g.ou![i * 12] - yeux[0], g.ou![i * 12 + 1] - yeux[1], g.ou![i * 12 + 2] - yeux[2])
                if (q < b0 || q >= b1) continue
                if (nb && de + nb === i) nb++
                else {
                  if (nb) jeter(de, nb)
                  de = i
                  nb = 1
                }
              }
              continue
            }
          }
        } else if (g.bande && !prete) {
          const d = auMilieu(c.boite, yeux)
          if (d < g.bande[0] * net || d >= g.bande[1] * net) continue
        }
        if (courte) {
          const d = Math.hypot((c.boite[0] + c.boite[3]) / 2 - yeux[0], (c.boite[2] + c.boite[5]) / 2 - yeux[2]) - CARRE * 0.7
          if (d > portee) continue
        }
        if (touffe) n = Math.ceil(n * herbe)
        // les herbes hautes se clairsèment en s'éloignant : à trente mètres, une sur deux fait la même frange
        if (haute) n = Math.ceil(n * (1 - 0.65 * borne((ecart(c.boite) - 10) / 32, 0, 1)))
        accorder(c.boite)
        if (nb && de + nb + trou === c.de && trou * g.n < 9000) nb += trou + n
        else {
          if (nb) jeter(de, nb)
          de = c.de
          nb = n
        }
        trou = 0
        if (n < c.nb) {
          jeter(de, nb)
          nb = 0
        }
      }
      if (nb) jeter(de, nb)
    }
  }

  /** les silhouettes des édifices à nommer, au modèle le plus simple ; vrai s'il y en a */
  private silhouetter(a: Ambiance, cam: Camera, t: number): boolean {
    const l = this.reperes.slice(0, S.REPERES_MAX).filter((r) => r.force > 0.01 && this.objets.has(r.cle))
    if (!l.length) return false
    const gl = this.gl
    if (!this.silhouettes) {
      const c = this.cible(this.W, this.H, gl.RGBA8)
      gl.bindTexture(gl.TEXTURE_2D, c.tex)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
      const d = gl.createRenderbuffer()!
      gl.bindRenderbuffer(gl.RENDERBUFFER, d)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, c.w, c.h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
      this.silhouettes = { ...c, d }
    }
    const q = this.silhouettes
    gl.bindFramebuffer(gl.FRAMEBUFFER, q.fb)
    gl.viewport(0, 0, q.w, q.h)
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const p = this.progs.repere
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
    if (p.u.uT) gl.uniform1f(p.u.uT, t)
    gl.uniform3f(p.u.uOeil, ...cam.oeil)
    gl.uniform3f(p.u.uAxe, ...norm(sub(cam.cible, cam.oeil)))
    const vu = voit(this.vp)
    for (const [i, r] of l.entries()) {
      const o = this.objets.get(r.cle)!
      if (!vu(o.boite)) continue
      gl.uniform4f(p.u.uMod, o.montee, o.coupe, a.vent, o.chute)
      if (o.chute > 0) this.pietiner(p.u.uSocle, o.boite)
      if (p.u.uGraine) gl.uniform1f(p.u.uGraine, (r.cle.charCodeAt(0) * 7 + r.cle.length * 13) % 11)
      gl.uniform1f(p.u.uRang, i + 1)
      gl.bindVertexArray(o.vao)
      const g = o.legers?.filter((q) => q.maille < MAILLE_OMBRE).pop()
      const k = o.d.boites.length
      // son corps suffit : ni clous, ni étoffes, ni feuillage
      const c = (g?.rangs ?? o.d.base)[0]
      const [de, fin] = o.leves !== undefined ? [c[1][0], c[1][o.leves]] : [c[0][0], c[1][k]]
      gl.drawElements(gl.TRIANGLES, fin - de, gl.UNSIGNED_INT, de * 4)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])
    const v = new Float32Array(S.REPERES_MAX * 4)
    l.forEach((r, i) => v.set([r.c[0], r.c[1], r.c[2], r.force], i * 4))
    this.teintes = v
    return true
  }
  private teintes = new Float32Array(0)

  /** la teinte du pré, pour les touffes et les fleurs. Quand elle change, elle se repeint par bandes : la saison tourne sans qu'une image le paie */
  private prairie: (Cible & { cle: string; bande: number; reste: number }) | null = null
  private verdir(a: Ambiance): void {
    const gl = this.gl
    const q = (this.prairie ??= { ...this.cible(PRAIRIE, PRAIRIE, gl.RGBA8), cle: '', bande: 0, reste: 0 })
    const cle = [...a.herbeA, ...a.herbeB, a.sec].map((c) => Math.round(c * 200)).join()
    const neuve = !q.cle
    if (q.cle !== cle) {
      q.cle = cle
      q.reste = BANDES
    }
    if (!q.reste) return
    const { p, u } = this.progs.prairie
    gl.useProgram(p)
    gl.uniform3f(u.uHerbeA, ...a.herbeA)
    gl.uniform3f(u.uHerbeB, ...a.herbeB)
    gl.uniform1f(u.uSec, a.sec)
    gl.bindFramebuffer(gl.FRAMEBUFFER, q.fb)
    gl.viewport(0, 0, PRAIRIE, PRAIRIE)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.bindVertexArray(this.vide)
    const h = PRAIRIE / BANDES
    gl.enable(gl.SCISSOR_TEST)
    // chacune à son tour, même si la teinte change encore avant la dernière
    gl.scissor(0, neuve ? 0 : q.bande * h, PRAIRIE, neuve ? PRAIRIE : h)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.SCISSOR_TEST)
    q.bande = (q.bande + 1) % BANDES
    q.reste = neuve ? 0 : q.reste - 1
  }

  /**
   * L'herbe qui pousse autour de l'œil : quels carreaux sont en vue, et le semis de ceux qui viennent d'y entrer
   * (voir gazon.ts). Avant les ombres et la scène : une carte de téléphone paie cher chaque changement de toile.
   */
  private semer(a: Ambiance, cam: Camera): void {
    this.pousses = []
    const tapis = G.TAPIS[this.qualite]
    if (!tapis.length || !this.terres || cam.oeil[1] > G.PLAFOND_GAZON + 8) return
    const gl = this.gl
    const vu = voit(this.vp)
    const [x, , z] = cam.oeil
    // la saison, le rivage, le plan, les murs : quand l'un change, tout se ressème
    const version = [...a.herbeA, ...a.herbeB].map((c) => Math.round(c * 200)).join() + [Math.round(a.sec * 40), Math.round((a.plage ?? 0) * 50), Math.round(a.neige * 40), this.vueDuSol.plan, this.vueDuSol.voute].join('|')
    let de = 0
    for (const q of tapis) {
      const r = this.rouleau(q)
      if (r.version !== version) {
        r.version = version
        r.cles.fill(-1)
      }
      const c = G.carreau(q)
      const cote = c * q.pas
      const portee = q.n * q.pas * 0.55
      const l = this.semis.subarray(de)
      const neufs: number[] = []
      let n = 0
      const borde = TOITS_U * 0.49
      for (let j = Math.floor((z - portee) / cote); j * cote < z + portee; j++)
        for (let i = Math.floor((x - portee) / cote); i * cote < x + portee; i++) {
          const [a0, b0] = [i * cote, j * cote]
          if (Math.hypot(Math.max(a0 - x, 0, x - a0 - cote), Math.max(b0 - z, 0, z - b0 - cote)) > portee || Math.max(Math.abs(a0 + cote / 2), Math.abs(b0 + cote / 2)) > borde + cote || n * 2 + 2 > l.length) continue
          if (!vu([a0 - 0.6, -8, b0 - 0.6, a0 + cote + 0.6, 24, b0 + cote + 0.6]) || !G.pousse(this.terres, a0, b0, cote)) continue
          l[n * 2] = i * c
          l[n++ * 2 + 1] = j * c
          const k = G.place(j, r.cote) * r.cote + G.place(i, r.cote)
          const cle = (i + 2048) * 4096 + j + 2048
          if (r.cles[k] === cle) continue
          r.cles[k] = cle
          neufs.push(i * c, j * c)
        }
      if (!n) continue
      this.pousses.push({ tapis: q, de, nb: n, r })
      de += n * 2
      if (!neufs.length) continue
      const p = this.progs.semis
      const { u } = p
      gl.useProgram(p.p)
      gl.uniform3f(u.uHerbeA, ...a.herbeA)
      gl.uniform3f(u.uHerbeB, ...a.herbeB)
      gl.uniform1f(u.uSec, a.sec)
      gl.uniform1f(u.uNeige, a.neige)
      gl.uniform1f(u.uPlage, a.plage ?? 0)
      this.lier(1, this.sol, u.uSol)
      this.lier(4, this.toits.tex, u.uToits)
      this.lier(5, this.voute.tex, u.uVoute)
      this.etaler(p, q, r)
      gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb)
      gl.viewport(0, 0, r.cote * c, r.cote * c)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.disable(gl.CULL_FACE)
      gl.bindVertexArray(r.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, r.inst)
      gl.bufferData(gl.ARRAY_BUFFER, Int32Array.from(neufs), gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, neufs.length / 2)
      gl.bindVertexArray(null)
    }
  }
  private etaler({ u }: Prog, q: G.Tapis, r: Rouleau): void {
    const gl = this.gl
    const c = G.carreau(q)
    gl.uniform1i(u.uCote, c)
    gl.uniform1i(u.uAnneau, r.cote * c)
    gl.uniform4f(u.uBrin, q.pas, q.large, q.seg, q.n * q.pas * 0.55)
    gl.uniform1f(u.uSouche, q.pied)
  }
  private tondre(a: Ambiance, cam: Camera, t: number): void {
    if (!this.pousses.length || this.sans.has('gazon')) return
    const gl = this.gl
    const p = this.progs.gazon
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
    this.communs(p, a, cam, t)
    gl.uniform3f(p.u.uPied, ...this.pied)
    gl.uniform1f(p.u.uVent, a.vent)
    for (const { tapis, de, nb, r } of this.pousses) {
      gl.bindVertexArray(r.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, r.inst)
      gl.bufferData(gl.ARRAY_BUFFER, this.semis.subarray(de, de + nb * 2), gl.DYNAMIC_DRAW)
      this.lier(1, r.cartes[0], p.u.uSemisA)
      this.lier(5, r.cartes[1], p.u.uSemisB)
      this.etaler(p, tapis, r)
      gl.drawElementsInstanced(gl.TRIANGLES, r.n, gl.UNSIGNED_SHORT, 0, nb)
    }
  }
  /** de quoi dessiner les carreaux d'un tapis : ses brins numérotés, la liste des carreaux, et la réserve où l'on a semé */
  private rouleau(t: G.Tapis): Rouleau {
    const cle = `${G.carreau(t)}/${t.seg}/${t.n}`
    let r = this.rouleaux.get(cle)
    if (r) return r
    const gl = this.gl
    const idx = G.brins(t)
    const m = G.anneau(t)
    const cartes = [0, 1].map(() => {
      const { tex, fb } = this.cible(m * G.carreau(t), m * G.carreau(t))
      gl.deleteFramebuffer(fb)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
      return tex
    })
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    cartes.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c, 0))
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    r = { vao: gl.createVertexArray()!, inst: gl.createBuffer()!, n: idx.length, cote: m, cles: new Int32Array(m * m).fill(-1), version: '', cartes, fb }
    gl.bindVertexArray(r.vao)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()!)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, r.inst)
    gl.enableVertexAttribArray(5)
    gl.vertexAttribIPointer(5, 2, gl.INT, 8, 0)
    gl.vertexAttribDivisor(5, 1)
    this.rouleaux.set(cle, r)
    return r
  }

  /** vu d'aplomb, une fois par changement de la cité : ce qui abrite, et la part de ciel qui reste */
  private relever(a: Ambiance): void {
    const gl = this.gl
    this.toitsVieux = false
    this.vueDuSol.voute++
    const k = 2 / TOITS_U
    // x vers x, z vers y, la hauteur vers la profondeur : le plus haut gagne
    const vp = new Float32Array([k, 0, 0, 0, 0, 0, -0.01, 0, 0, k, 0, 0, 0, 0, 0, 1])
    const prof = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, prof)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, TOITS_PX, TOITS_PX)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.toits.fb)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, prof)
    gl.viewport(0, 0, TOITS_PX, TOITS_PX)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.clearColor(-9, 0, -9, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.clearColor(0, 0, 0, 0)
    const p = this.progs.toits
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, vp)
    gl.uniform1f(p.u.uT, 0)
    gl.uniform4f(p.u.uMod, 1, 1e4, a.vent, 0)
    for (const passe of ['sol', 'bati'] as const) {
      gl.colorMask(passe === 'bati', false, passe === 'sol', false)
      for (const [cle, o] of this.objets) {
        if (o.genre !== passe || cle.startsWith('echafaud') || cle.startsWith('futur')) continue
        gl.bindVertexArray(o.vao)
        gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0)
      }
    }
    gl.colorMask(true, true, true, true)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null)
    gl.deleteRenderbuffer(prof)
    gl.disable(gl.DEPTH_TEST)
    // le plus haut des alentours, dans le vert du même relevé : voir FS_ENFLER
    const e = this.progs.enfler
    gl.activeTexture(gl.TEXTURE0)
    const tmp = this.cible(TOITS_PX, TOITS_PX, gl.R16F)
    this.plein(e, tmp)
    this.lier(0, this.toits.tex, e.u.uA)
    gl.uniform2i(e.u.uDir, 1, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.toits.fb)
    gl.colorMask(false, true, false, false)
    this.lier(0, tmp.tex, e.u.uA)
    gl.uniform2i(e.u.uDir, 0, 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.colorMask(true, true, true, true)
    gl.deleteFramebuffer(tmp.fb)
    gl.deleteTexture(tmp.tex)
    const v = this.progs.voute
    this.plein(v, this.voute)
    this.lier(0, this.toits.tex, v.u.uA)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.rebondPour = [0, 0, 0]
  }

  /** ce que le sol et les murs renvoient : refait quand le soleil a tourné d'un demi-degré */
  private rebondir(a: Ambiance): void {
    const { astre } = a
    const vu = this.rebondPour
    if (astre[0] * vu[0] + astre[1] * vu[1] + astre[2] * vu[2] > 0.99996) return
    this.rebondPour = astre
    const gl = this.gl
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    const p = this.progs.rebond
    this.plein(p, this.rebond[0])
    this.lier(0, this.toits.tex, p.u.uA)
    gl.uniform3f(p.u.uSoleil, ...astre)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const q = this.progs.flouG1
    for (const [de, vers2, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1]] as const) {
      this.plein(q, this.rebond[vers2])
      this.lier(0, this.rebond[de].tex, q.u.uA)
      gl.uniform2f(q.u.uDir, dx / REBOND_PX, dy / REBOND_PX)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }

  /**
   * Trois tranches du champ de vision, chacune dans sa sphère : une sphère ne
   * change pas de taille quand on tourne la tête, l'ombre ne grouille donc pas.
   * Une carte se peint d'un trait si l'ancienne ne vaut plus rien, sinon à son tour : voir tour.ts.
   */
  private cadrer(cam: Camera, a: Ambiance, heure: number): void {
    const nb = PALIERS[this.qualite].cascades
    const dist = Math.hypot(...sub(cam.oeil, cam.cible))
    const avant = norm(sub(cam.cible, cam.oeil))
    const z0 = dist < 9 ? 0.3 : dist * 0.42
    const bornes = [z0, z0 + 9 + dist * 0.55, z0 + 34 + dist * 1.1, z0 + 120 + dist * 1.5]
    if (nb === 2) bornes.splice(1, 2, z0 + 20 + dist * 0.9)
    const t = Math.tan(cam.fov / 2)
    const k = Math.hypot(t, (t * this.W) / this.H)
    const enHaut = (this.deHaut = dist > D_EN_HAUT)
    const lum = regarder(mul(a.astre, 160), [0, 0, 0])
    // au-delà de soixante images par seconde, une image dure moins : la carte en sert un peu plus
    // pendant la mesure, les images s'enchaînent sans attendre l'écran : ce n'est pas une cadence
    const lent = this.hate || !this.sondable ? 1 : borne(16.7 / this.rythme, 1, 1.5)
    const repos = (this.cumule && this.qualite > 2 ? REPOS_TEL : REPOS[this.qualite])[enHaut ? 1 : 0].slice(0, nb).map((n) => (n > 2 ? Math.round(n * lent) : n))
    // une puce qui perd ce qu'on lui confie : chaque carte se peint d'un trait, et la proche, avec ses gens, une image sur deux
    const prudent = this.ombres === 'prudentes'
    if (prudent && !enHaut) repos[0] = Math.min(2, repos[0])
    // la carte proche, à pied : les gens y bougent à chaque image, les murs non
    const reserve = !prudent && !enHaut && repos[0] > 1
    const cle = `${this.qualite}/${enHaut}/${repos}/${this.poids.map((p) => Math.round(Math.log2(p + 1) * 3))}`
    if (this.durees.cle !== cle) this.durees = { cle, l: doser(this.poids.slice(0, nb), repos, enHaut ? 1.04 : undefined) }
    const durees = prudent ? repos.map(() => 1) : this.durees.l
    const vu = champ(cam.oeil, avant, (t * this.W) / this.H, t)

    const vues = Array.from({ length: nb }, (_, i) => {
      const n = bornes[i]
      const f = bornes[i + 1]
      const c = Math.min(f, ((n + f) * (1 + k * k)) / 2)
      const r = Math.ceil(Math.max(Math.hypot(f - c, f * k), Math.hypot(c - n, n * k)) * 1.03)
      return { c, r, m: projeter(lum, add(cam.oeil, mul(avant, c))), fixe: !i && reserve, large: i > 0 || enHaut || repos[0] > 1 }
    })
    // où va le regard, d'une image à l'autre
    let { elan } = this
    // la vue a sauté d'un lieu à l'autre : ce n'est pas un élan
    if (elan && (Math.hypot(...sub(cam.oeil, elan.oeil)) > 6 || dot(avant, elan.avant) < 0.8)) elan = null
    if (elan) {
      elan.vo = mix3(elan.vo, sub(cam.oeil, elan.oeil), 0.4)
      elan.va = mix3(elan.va, sub(avant, elan.avant), 0.4)
    }
    this.elan = { oeil: cam.oeil, avant, vo: elan?.vo ?? [0, 0, 0], va: elan?.va ?? [0, 0, 0] }
    /** une carte neuve ; `devant` : de combien d'images on prend les devants */
    const tracer = (i: number, devant: number): Cascade => {
      const { c, r, fixe, large } = vues[i]
      const R = large ? r * AISANCE : r
      const [jeu, recul] = [JEU, RECUL[i]]
      const { vo, va } = this.elan!
      // pas plus loin que la carte ne le permet : elle doit aussi couvrir ce que l'on voit à présent
      const pousse = Math.max((Math.hypot(...add(vo, mul(va, c))) * devant) / ((R - r) * 0.6 || 1), (Math.hypot(...va) * devant) / (jeu * 0.6), (Math.hypot(...vo) * devant) / (recul * 0.6), 1)
      const oeil = add(cam.oeil, mul(vo, devant / pousse))
      const vers = norm(add(avant, mul(va, devant / pousse)))
      const m = projeter(lum, add(oeil, mul(vers, c)))
      const pas = (2 * R) / this.ombreCote
      const x = Math.round(m[0] / pas) * pas
      const y = Math.round(m[1] / pas) * pas
      return { vp: produit(ortho(x - R, x + R, y - R, y + R, -m[2] - 190, -m[2] + 190), lum), r: R, x, y, z: m[2], quand: this.image, fixe, couche: -1, champ: champ(oeil, vers, (t * this.W) / this.H, t, jeu, recul), lum }
    }
    /** d'un trait, et à sa place : personne n'a encore lu cette carte à cette image */
    const dUnCoup = (i: number) => {
      if (this.ouvrage?.i === i) this.ouvrage = null
      const v = tracer(i, 0)
      v.couche = this.cascades[i]?.couche ?? i
      this.cascades[i] = v
      this.avancer(this.ouvrir(i, v, a, heure), a, heure, v.couche)
    }

    let lointaine = false
    for (let i = nb - 1; i >= 0; i--) {
      const { r, m, fixe, large } = vues[i]
      const v = this.cascades[i]
      // ce qui lui reste de large, et à quelle vitesse il fond
      const reste = v ? Math.min(aisance(v.champ, vu), marge(v, r, m) / (v.r - v.r / AISANCE)) : 0
      const q = (this.visees[i] ??= { reste, use: 0 })
      q.use = !elan ? 0 : q.v === v ? mix(q.use, Math.max(0, q.reste - reste), 0.5) : q.use * 0.9
      q.v = v
      q.reste = reste
      if (!v || !large) {
        dUnCoup(i)
        lointaine ||= i > 0
        continue
      }
      const age = this.image - v.quand
      const garde = enHaut ? nb : 2 * i
      // elle ne vaut plus rien, et son tour ne viendrait pas à temps ; jamais deux cartes lointaines à la fois
      const perdue = this.hate || !((couvre(v, r, m, fixe) && reste > 0) || (reste > -TOLERANCE && v.r < r * AISANCE * 1.6 && (!fixe || v.fixe)))
      if (!perdue || age < garde || (!fixe && lointaine && age < 30)) continue
      dUnCoup(i)
      lointaine ||= i > 0 || enHaut
    }

    // celle que l'on peint, un peu plus ; ou la suivante
    if (!this.hate) {
      let o = this.ouvrage
      // on a tourné la tête entre-temps : celle-ci ne servirait plus
      if (o?.faites && !(couvre(o.v, vues[o.i].r, vues[o.i].m, vues[o.i].fixe) && aisance(o.v.champ, vu) > 0)) o = null
      if (!o) {
        const i = choisir(vues.map(({ r, m, fixe, large }, i): Etat | null => {
          const v = this.cascades[i]
          if (!large || v.quand === this.image) return null
          const q = this.visees[i]
          return { age: this.image - v.quand, repos: repos[i], duree: durees[i], reste: couvre(v, r, m, fixe) ? Math.max(0, q.reste) / Math.max(1e-5, q.use) : 0 }
        }))
        if (i >= 0) o = this.ouvrir(i, tracer(i, durees[i] + 3), a, heure, durees[i])
      } else if (o.cite !== this.cite) {
        // la cité a changé sous nos pinceaux : on reprend tout. Quand des arbres s'abattent, elle change à chaque image, et
        // cette carte ne finirait jamais : passé un délai, on la peint d'un trait
        const { debut } = o
        o = { ...this.ouvrir(o.i, o.v, a, heure, this.image - debut < 2 * repos[o.i] ? durees[o.i] : 1), debut }
      }
      this.ouvrage = o
      if (o && this.avancer(o, a, heure, this.ombreLibre)) {
        this.ouvrage = null
        // la neuve prend la place de l'ancienne, dont la couche servira à la suivante
        o.v.couche = this.ombreLibre
        this.ombreLibre = this.cascades[o.i].couche
        this.cascades[o.i] = o.v
      }
    }
    if (this.cascades[0].fixe && vues[0].fixe) this.reprendreOmbre(a, heure, vu)
  }

  private lierTraine(p: Prog): void {
    const c = this.traine
    if (p.u.uTraine) this.gl.uniform4f(p.u.uTraine, c?.v ?? 0, c?.roulis ?? 0, c?.phase ?? 0, c ? 1 : 0)
    if (p.u.uChef) this.gl.uniform2f(p.u.uChef, c?.x ?? 0, c?.z ?? 0)
  }
  /** l'ombre proche : on rend aux murs les carreaux foulés à l'image d'avant, et l'on y remet les gens d'aujourd'hui */
  private reprendreOmbre(a: Ambiance, t: number, vu: Champ): void {
    const gl = this.gl
    const v = this.cascades[0]
    this.tranche = 0
    this.maille = (2 * v.r) / this.ombreCote
    this.utile = porter(vu, v.lum, ...COTES)
    const traits: Trait[] = (this.carnet = [])
    this.dessiner(SANS_PROGRAMME, a, 'gens', v.vp, true)
    this.carnet = this.utile = null
    const foules = new Uint8Array(COTE * COTE)
    for (const { o, de, nb } of traits) {
      if (!('nb' in o)) fouler(foules, v.vp, o.boite)
      else if (!o.places) for (const c of o.carres) fouler(foules, v.vp, c.boite)
      else
        for (let k = de * 12; k < (de + nb) * 12; k += 12) {
          const { v: p, large } = o.places
          const e = large * Math.max(0.2, p[k + 7])
          fouler(foules, v.vp, [p[k] - e, p[k + 1] - e, p[k + 2] - e, p[k] + e, p[k + 1] + e, p[k + 2] + e])
        }
    }
    const d = this.dessous?.v === v ? this.dessous : null
    // d'abord, mettre de côté ce que personne n'a encore foulé ; cela le reste tant que la carte sert : ses murs ne bougent pas
    const gardes = d?.gardes ?? new Uint8Array(COTE * COTE)
    this.garder(v.couche, foules, gardes)
    foules.forEach((f, i) => f && (gardes[i] = 1))
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ombreFbs[v.couche])
    gl.viewport(0, 0, this.ombreCote, this.ombreCote)
    // une carte toute neuve n'a encore personne à effacer
    if (d) this.remettre(d.foules)
    this.dessous = { v, gardes, foules }
    if (traits.length) this.tracer(traits, v, a, t, 'ombreGens')
  }
  /** les carreaux que notent `lignes`, avec le programme branché */
  private poserCarreaux(p: Prog): void {
    const gl = this.gl
    gl.uniform1iv(p.u.uLignes, this.lignes)
    gl.bindVertexArray(this.vide)
    gl.drawArrays(gl.TRIANGLES, 0, COTE * COTE * 6)
  }
  /** donne à lire une couche des ombres, profondeurs nues, sur l'unité 0 ; à qui l'appelle d'en ôter le lecteur ensuite */
  private lireCouche(p: Prog, k: number): void {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.ombreTex)
    gl.bindSampler(0, this.brute)
    gl.uniform1i(p.u.uCartes, 0)
    if (p.u.uCouche) gl.uniform1i(p.u.uCouche, k)
  }
  /** met de côté, dans la réserve, ces carreaux d'une carte, sauf ceux de `sauf` */
  private garder(couche: number, l: Uint8Array, sauf?: Uint8Array): void {
    if (!aligner(l, this.lignes, sauf)) return
    const gl = this.gl
    const p = this.progs.garder
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reserve!.fb)
    gl.viewport(0, 0, this.ombreCote, this.ombreCote)
    gl.useProgram(p.p)
    this.lireCouche(p, couche)
    gl.depthFunc(gl.ALWAYS)
    this.poserCarreaux(p)
    gl.depthFunc(gl.LEQUAL)
    gl.bindSampler(0, null)
  }
  /** remet ces carreaux dans la carte déjà branchée */
  private remettre(l: Uint8Array): void {
    if (!aligner(l, this.lignes)) return
    const gl = this.gl
    const p = this.progs.remettre
    gl.useProgram(p.p)
    this.lier(0, this.reserve!.tex, p.u.uReserve)
    gl.depthFunc(gl.ALWAYS)
    this.poserCarreaux(p)
    gl.depthFunc(gl.LEQUAL)
  }
  /** les gens, dans la carte déjà branchée */
  private peupler(i: number, v: Cascade, a: Ambiance, t: number, vu: Champ): void {
    const n = this.ombreCote
    this.gl.viewport(0, 0, n, n)
    this.tranche = i
    this.maille = (2 * v.r) / n
    this.utile = porter(vu, v.lum, ...COTES)
    this.dessiner(this.ombrer('ombreGens', v, a, t), a, 'gens', v.vp, true, i)
    this.utile = null
  }
  /** branche un programme d'ombre et ce qu'il lui faut */
  private ombrer(nom: string, v: Cascade, a: Ambiance, t: number): Prog {
    const gl = this.gl
    const p = this.progs[nom]
    gl.useProgram(p.p)
    gl.uniform1f(p.u.uT, t)
    this.lierTraine(p)
    if (p.u.uPostures) this.postures.lier(p.u)
    this.lierMatieres(p)
    gl.uniformMatrix4fv(p.u.uVP, false, v.vp)
    if (p.u.uPans) this.panser(p)
    gl.uniform4f(p.u.uMod, 1, 1e4, a.vent, 0)
    return p
  }
  /** note tout ce que cette carte aura à dessiner, et le partage en `parts` tranches de même poids */
  private ouvrir(i: number, v: Cascade, a: Ambiance, t: number, parts = 1): Ouvrage {
    this.tranche = i
    this.maille = (2 * v.r) / this.ombreCote
    this.utile = porter(v.champ, v.lum, ...COTES)
    const notes: Trait[] = (this.carnet = [])
    for (const passe of ['solide', 'reste'] as const) this.dessiner(SANS_PROGRAMME, a, 'bati', v.vp, true, i, false, passe)
    this.carnet = this.utile = null
    // un même programme peint d'affilée tout ce qui lui revient
    const rang = (c: Trait) => (c.plein ? 0 : 2) + (c.flux ? 0 : 1)
    notes.sort((x, y) => rang(x) - rang(y))
    const peser = (c: Trait) => {
      let n = 0
      for (let k = 0; k < c.l.length; k += 2) n += c.l[k + 1] - c.l[k]
      // un triangle qui se troue lit une texture à chaque point, et ce qui n'a pas de flux coûte le double
      return (n / 3) * Math.max(1, c.nb) * (c.plein ? 1 : 3) * (c.flux ? 1 : 2)
    }
    const total = notes.reduce((s, c) => s + peser(c), 0)
    this.poids[i] = total
    if (parts < 2) return { i, v, t, traits: notes, fins: [notes.length], faites: 0, cite: this.cite, debut: this.image }
    // la rue entière tient dans un seul modèle : on la peint en plusieurs fois
    const part = total / parts / 3
    const traits = notes.flatMap((c) => {
      if (c.nb || peser(c) < part * 1.5) return [c]
      const l: Trait[] = []
      const pas = Math.max(300, Math.round(part / (peser(c) / c.l.reduce((s, x, k) => s + (k % 2 ? x : -x), 0)) / 3) * 3)
      for (let k = 0; k < c.l.length; k += 2) for (let d = c.l[k]; d < c.l[k + 1]; d += pas) l.push({ ...c, l: [d, Math.min(c.l[k + 1], d + pas)] })
      return l
    })
    return { i, v, t, traits, fins: couper(traits.map(peser), parts), faites: 0, cite: this.cite, debut: this.image }
  }
  /** peint la tranche suivante d'une carte, dans cette couche ; vrai quand elle est finie */
  private avancer(o: Ouvrage, a: Ambiance, t: number, couche: number): boolean {
    const gl = this.gl
    const n = this.ombreCote
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ombreFbs[couche])
    gl.viewport(0, 0, n, n)
    if (!o.faites) gl.clear(gl.DEPTH_BUFFER_BIT)
    this.tracer(o.traits.slice(o.faites ? o.fins[o.faites - 1] : 0, o.fins[o.faites]), o.v, a, o.t)
    if (++o.faites < o.fins.length) return false
    // les gens en dernier, là où ils sont à présent ; la carte proche d'un chef à pied les reçoit à chaque image
    if (!o.v.fixe) this.peupler(o.i, o.v, a, t, o.v.champ)
    return true
  }
  /** dessine ce qu'on avait noté dans la carte déjà branchée ; `gens` : avec ce programme-là, et non celui que chaque dessin demande */
  private tracer(traits: Trait[], v: Cascade, a: Ambiance, t: number, gens?: string): void {
    const gl = this.gl
    let nom = ''
    let p = SANS_PROGRAMME
    for (const { o: q, flux, plein, l, de, nb } of traits) {
      const m = gens ?? `${plein ? 'ombreSolide' : 'ombre'}${flux ? 'Fine' : ''}`
      if (m !== nom) p = this.ombrer((nom = m), v, a, t)
      if ('nb' in q) gl.uniform4f(p.u.uMod, 1, 1e4, a.vent, 0)
      else gl.uniform4f(p.u.uMod, q.montee, q.coupe, a.vent, q.chute)
      if (!('nb' in q) && q.chute > 0) this.pietiner(p.u.uSocle, q.boite)
      if (flux) {
        gl.uniform3f(p.u.uCoin, ...flux.coin)
        gl.uniform3f(p.u.uGrain, ...flux.grain)
      }
      const mot = flux?.mot ?? 4
      const type = mot === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT
      for (const [k, s] of (flux ? partager(l, flux.coupure) : [l]).entries()) {
        if (!s.length) continue
        gl.bindVertexArray(flux ? flux.vaos[k] : q.vao)
        if ('nb' in q && (flux ? flux.de[k] : (q.de ?? 0)) !== de) {
          gl.bindBuffer(gl.ARRAY_BUFFER, q.inst)
          for (let i = 0; i < 3; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16 + de * 48)
          if (flux) flux.de[k] = de
          else q.de = de
        }
        if (p.u.uRang) gl.uniform1i(p.u.uRang, 'nb' in q ? q.rang + de : 0)
        if (!nb) this.tirer(s, type, mot)
        else for (let i = 0; i < s.length; i += 2)
          gl.drawElementsInstanced(gl.TRIANGLES, s[i + 1] - s[i], type, s[i] * mot, nb)
      }
    }
  }

  /** lit les chronomètres rendus par la carte, plusieurs images après les avoir lancés */
  private relire(): void {
    const c = this.chrono
    if (!c) return
    const gl = this.gl
    if (gl.getParameter(c.ext.GPU_DISJOINT_EXT)) {
      c.file.forEach((q) => gl.deleteQuery(q))
      c.file = []
      return
    }
    while (c.file.length && gl.getQueryParameter(c.file[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = c.file.shift()!
      const ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6
      gl.deleteQuery(q)
      if (ms <= 0 || ms > 500) continue
      c.ms.push(ms)
      if (c.ms.length > 24) c.ms.shift()
      if (c.ms.length >= 8) this.gpu = [...c.ms].sort((x, y) => x - y)[c.ms.length >> 1]
    }
  }

  /** la carte dit-elle d'elle-même le temps qu'elle met ? */
  get chronometree(): boolean {
    return this.chrono !== null
  }
  /** attend que la carte ait tout rendu : lire un pixel l'y oblige */
  finir(): void {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.temoin)
  }
  private temoin = new Uint8Array(4)

  /**
   * Bien des téléphones ne donnent pas le temps de leur carte. On leur demande au moins de lever la main quand une
   * image est finie, et l'on regarde l'heure : tant de ms après qu'on a commencé à la commander. C'est un peu plus que
   * son vrai temps, jamais moins. Une image sur huit, la médiane des neuf dernières ; `null` tant qu'on n'en sait rien.
   */
  retour: number | null = null
  private retours: number[] = []
  private sonde: WebGLSync | null = null
  private sonder(debut: number): void {
    const { gl } = this
    const passe = performance.now() - debut
    // une image si longue à commander n'apprend rien sur la carte ; et plus aucun réveil ne viendrait lever la sonde
    if (this.chrono || this.sonde || this.image % 8 || !this.sondable || passe > 30) return
    const s = (this.sonde = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0))
    if (!s) return
    gl.flush()
    const lire = (dernier: boolean) => () => {
      if (this.sonde !== s) return
      const fini = !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED
      if (!fini && !dernier) return
      gl.deleteSync(s)
      this.sonde = null
      this.retours.push(performance.now() - debut)
      if (this.retours.length > 9) this.retours.shift()
      if (this.retours.length > 4) this.retour = [...this.retours].sort((a, b) => a - b)[this.retours.length >> 1]
    }
    // des réveils posés d'avance : enchaînés, le navigateur les espacerait de quatre millisecondes
    for (const t of REVEILS) if (t > passe) setTimeout(lire(t === REVEILS[REVEILS.length - 1]), t - passe)
  }
  /** faux pendant qu'on mesure à la chaîne, derrière le rideau : rien n'y attend l'écran */
  sondable = true

  /** après un changement de réglage, les anciennes mesures ne valent plus rien */
  oublierMesures(): void {
    if (this.chrono) this.chrono.ms = []
    this.gpu = this.retour = null
    this.retours = []
  }

  private plein(p: Prog, c: Cible | null): void {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, c ? c.fb : null)
    // on va tout repeindre : une puce de téléphone n'a pas à relire ce qui s'y trouvait
    if (c) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0])
    gl.viewport(0, 0, c ? c.w : this.canvas.width, c ? c.h : this.canvas.height)
    gl.useProgram(p.p)
    gl.bindVertexArray(this.vide)
  }

  rendre(cam: Camera, a: Ambiance, t: number): void {
    const gl = this.gl
    if (gl.isContextLost() || !this.hdr) return
    const proj = perspective(cam.fov, this.W / this.H, PRES, LOIN)
    const regard = regarder(cam.oeil, cam.cible)
    const cumule = this.cumule && this.accumuler()
    const droit = produit(proj, regard)
    const grossit = this.canvas.width / this.W
    const decale = cumule ? gigue(this.garde!.n, grossit) : ([0, 0] as const)
    this.vp = cumule ? produit(decaler(proj, decale[0], decale[1], this.W, this.H), regard) : droit
    this.fuse = cumule ? 1 + (this.garde!.n % cycle(grossit)) : 0
    this.fin = this.finEcran = cumule ? 1 / grossit : 1
    this.inv = inverse(this.vp)

    this.lier(7, this.hasard)

    this.relire()
    this.image++
    this.yeux = cam.oeil
    this.parMetre = (2 * Math.tan(cam.fov / 2)) / this.H
    // une image déjà longue peut en porter un peu plus : plus tôt les modèles sont prêts, plus tôt elle raccourcit
    const instant = performance.now()
    this.tailler(borne((instant - this.imageA) * 0.12, 2.5, 8))
    if (this.imageA) this.rythme = mix(this.rythme, borne(instant - this.imageA, 4, 40), 0.1)
    this.imageA = instant
    const q = PALIERS[this.qualite]
    const c = this.chrono
    if (c && !c.actif && c.file.length < 6) {
      const r = gl.createQuery()!
      gl.beginQuery(c.ext.TIME_ELAPSED_EXT, r)
      c.file.push(r)
      c.actif = true
    }
    this.recenser()
    if (this.toitsVieux) this.relever(a)
    this.rebondir(a)
    this.peindreSol(a, cam)
    this.verdir(a)
    this.semer(a, cam)

    // ── 1. L'ombre, en trois tranches de plus en plus larges
    this.dresserOmbres(q.ombre)
    this.postures.ecrire(this.progs.postures, (this.foules.get('gens') ?? []).map(([, g]) => g), t)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.4, 2)
    if (!this.sans.has('ombres')) this.cadrer(cam, a, t)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    const montre = !!this.divin?.dieu && this.incarner(this.divin.dieu, a, cam, t)
    const pas = [0, 16, 32, 44][this.qualite]
    if (pas && !this.sans.has('nuages')) {
      const n = this.progs.nuages
      gl.disable(gl.DEPTH_TEST)
      gl.depthMask(false)
      this.plein(n, this.nuees)
      gl.uniformMatrix4fv(n.u.uInv, false, this.inv)
      gl.uniform1i(n.u.uPas, pas)
      this.communs(n, a, cam, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.depthMask(true)
      gl.enable(gl.DEPTH_TEST)
    }

    // ── 2. La scène : le bâti d'abord, il cache beaucoup de sol
    this.masque.lever(cam.oeil, cam.cible, cam.fov, this.W / this.H, this.sujet, this.etals.get('bati'), this.objets)
    gl.bindFramebuffer(gl.FRAMEBUFFER, (this.ms ?? this.hdr).fb)
    gl.viewport(0, 0, this.W, this.H)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    let p = this.progs.scene
    if (this.devancer) {
      p = this.progs.fond
      gl.useProgram(p.p)
      gl.uniform1f(p.u.uT, t)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.uniform3f(p.u.uOeil, ...cam.oeil)
      gl.uniform4fv(p.u.uSujet, this.sujet)
      gl.colorMask(false, false, false, false)
      // un rien en retrait : la peinture, calculée par un autre programme, passe toujours
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1, 1)
      this.dessiner(p, a, 'bati', this.vp, false, 0, true)
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.colorMask(true, true, true, true)
    }
    // le chef que l'on suit passe le premier : de dos, il couvre un dixième de l'image, et ce qu'il cache ne se peint plus
    const suivi = this.sujet[3] > 0
    for (const [nom, genre, passe, zone] of [...(suivi ? [['gens', 'gens', 'chef']] : []), ['solide', 'bati', 'solide', 'pres'], ['solideLoin', 'bati', 'solide', 'loin'], ['pave', 'bati', 'pave'], ['scene', 'bati', 'reste'], ['arbre', 'bati', 'arbre'], ['gens', 'gens', suivi ? 'foule' : 'tout'], ['herbe', 'herbe', 'tout'], ['fleur', 'fleur', 'tout'], ['sol', 'sol', 'tout']] as [string, Genre, Passe, Zone][]) {
      if (this.sans.has(nom)) continue
      p = this.progs[nom]
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      this.communs(p, a, cam, t)
      if (p.u.uPied) gl.uniform3f(p.u.uPied, ...this.pied)
      if (p.u.uSujet) gl.uniform4fv(p.u.uSujet, genre === 'bati' ? this.sujet : [0, 0, 0, 0])
      if (p.u.uFuse) gl.uniform2f(p.u.uFuse, this.fuse, genre === 'gens' ? VIF.gens : VIF.pierre)
      if (!cumule && (passe === 'reste' || passe === 'arbre' || genre === 'gens')) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      this.dessiner(p, a, genre, this.vp, false, 0, false, passe, zone)
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    }

    this.tondre(a, cam, t)

    // le ciel derrière tout, à la profondeur maximale
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(false)
    p = this.progs.ciel
    gl.useProgram(p.p)
    gl.bindVertexArray(this.vide)
    gl.uniformMatrix4fv(p.u.uInv, false, this.inv)
    gl.uniform1i(p.u.uPas, pas)
    this.communs(p, a, cam, t)
    this.lier(4, this.nuees!.tex, p.u.uNuees)
    if (!this.sans.has('ciel')) gl.drawArrays(gl.TRIANGLES, 0, 3)

    // ── 3. L'eau, puis ce qui flotte dans l'air
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    gl.depthMask(true)
    const coques = this.coques.slice(0, S.COQUES_MAX)
    if (!this.sans.has('eau')) for (const [cle, e] of this.eaux) {
      const dort = cle === 'douve' ? 1 : cle === 'fleuve' ? 2 : 0
      p = this.progs[dort ? cle : 'eau']
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      this.communs(p, a, cam, t)
      gl.uniform1f(p.u.uDort, dort)
      if (!dort) {
        gl.uniform1i(p.u.uNbCoques, coques.length)
        gl.uniform1f(p.u.uQuai, this.quai)
        if (coques.length) {
          gl.uniform4fv(p.u.uCoques, coques.flatMap((c) => c.slice(0, 4)))
          gl.uniform3fv(p.u.uBaux, coques.flatMap((c) => c.slice(4, 7)))
        }
      }
      gl.bindVertexArray(e.vao)
      gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_INT, 0)
    }
    gl.depthMask(false)
    if (montre) {
      // il se tient dans la scène, derrière ce qui est plus près que lui
      p = this.progs.poser
      gl.useProgram(p.p)
      this.lier(0, this.corps!.tex, p.u.uA)
      this.lier(1, this.corps!.prof, p.u.uProf)
      gl.bindVertexArray(this.vide)
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    }
    if (this.divin) {
      p = this.progs.divin
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      this.communs(p, a, cam, t)
      this.dessiner(p, a, 'voile', this.vp, false)
    }
    const avant = norm(sub(cam.cible, cam.oeil))
    const droite = norm(cross(avant, [0, 1, 0]))
    const haut = cross(droite, avant)
    const lumi: V3 = add(mul(a.lumiere, 0.32), mul(a.ambHaut, 0.9))
    // ce qui vole devant le décor le rend remuant d'autant : l'image qui s'accumule ne l'effacera pas. Voir VIF
    if (cumule) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
    if (this.particules.length) {
      const d = this.particules
        .map((q) => ({ q, z: (q.x - cam.oeil[0]) * avant[0] + (q.y - cam.oeil[1]) * avant[1] + (q.z - cam.oeil[2]) * avant[2] }))
        .sort((x, y) => y.z - x.z)
      const v = new Float32Array(d.length * 9)
      d.forEach(({ q }, i) => v.set([q.x, q.y, q.z, q.taille, q.r, q.v, q.b, q.a, q.graine], i * 9))
      p = this.progs.part
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.uniform3f(p.u.uDroite, ...droite)
      gl.uniform3f(p.u.uHautCam, ...haut)
      gl.uniform3f(p.u.uLum, ...mul(a.ambHaut, 1.05))
      gl.uniform3f(p.u.uSol, ...mul(a.lumiere, 0.3))
      const cx = droite[0] * a.astre[0] + droite[1] * a.astre[1] + droite[2] * a.astre[2]
      const cy = haut[0] * a.astre[0] + haut[1] * a.astre[1] + haut[2] * a.astre[2]
      gl.uniform2f(p.u.uCote, cx, cy)
      gl.uniform1f(p.u.uT, t)
      this.lier(7, this.hasard, p.u.uBruit)
      gl.bindVertexArray(this.partVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf)
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.length)
    }
    if (this.eclairs.length) {
      const v: number[] = []
      for (const [x, y, l, f] of this.eclairs) {
        const n = mul(norm(cross(sub(y, x), avant)), l)
        for (const [q, s] of [[x, 1], [x, -1], [y, 1], [y, 1], [x, -1], [y, -1]] as const)
          v.push(q[0] + n[0] * s, q[1] + n[1] * s, q[2] + n[2] * s, f)
      }
      p = this.progs.eclair
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.bindVertexArray(this.eclairVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.eclairBuf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, v.length / 4)
    }
    // ce qui tombe du ciel, puis ce que l'air tient en suspens : la poussière quand on regarde vers un soleil bas, les feuilles en automne
    const face = avant[0] * a.astre[0] + avant[2] * a.astre[2]
    const airs: [number, number, V3][] = []
    if (a.chute) airs.push([a.chute - 1, a.chute === 1 ? 16000 : 9000, lumi])
    if ((a.dor ?? 0) > 0.1 && face > 0.05 && this.qualite > 0) airs.push([2, 420, mul(a.lumiere, (a.dor ?? 0) * borne(face * 2, 0, 1))])
    if (a.feuilles && cam.oeil[1] < 20) airs.push([3, Math.round(260 * a.feuilles), add(mul(a.lumiere, 0.34), a.ambHaut)])
    const pleuvoir = (p: Prog) => {
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      this.communs(p, a, cam, t)
      gl.uniform3f(p.u.uDroite, ...droite)
      gl.uniform1f(p.u.uT, t % 1000)
      gl.bindVertexArray(this.vide)
      for (const [type, nb, lum] of airs) {
        gl.uniform1f(p.u.uType, type)
        gl.uniform3f(p.u.uLum, ...lum)
        gl.drawArrays(gl.TRIANGLES, 0, nb * 6)
      }
    }
    if (airs.length && !cumule) {
      gl.useProgram(this.progs.meteo.p)
      pleuvoir(this.progs.meteo)
    }
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(true)

    // les rais, seulement quand le soleil est dans le cadre ou tout près
    const as = projeter(this.vp, add(cam.oeil, mul(a.astre, 500)))
    const vu = q.halo && as[3] > 0 ? borne(1.5 - Math.max(Math.abs(as[0]), Math.abs(as[1])), 0, 1) * (1 - a.couvert) * (1 - a.nuit * 0.8) : 0

    // ── 4. On résout le suréchantillonnage, couleur puis profondeur
    if (this.ms) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.fb)
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    // la profondeur ne se copie que si quelqu'un la relit : du ciel, sans occlusion, sans nom à cerner ni dieu, personne
    if (q.occlusion || (q.halo && this.champ > 0) || vu > 0.01 || this.divin || this.reperes.length)
      gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    // les quatre échantillons ont servi : inutile de les ranger en mémoire, cinquante mégaoctets par image
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT])
    }

    const peinte = this.divin ? this.empreindre(this.divin, a, cam, t) : this.hdr

    // ── 5. Occlusion ambiante et halo
    const trois = () => gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (q.occlusion && !this.sans.has('occlusion')) {
    p = this.progs.ssao
    this.plein(p, this.ao[0])
    this.lier(0, this.hdr.prof, p.u.uProf)
    gl.uniformMatrix4fv(p.u.uInvP, false, inverse(proj))
    gl.uniformMatrix4fv(p.u.uP, false, proj)
    trois()
    p = this.progs.flou
    for (const [de, vers2, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1]] as const) {
      this.plein(p, this.ao[vers2])
      this.lier(0, this.ao[de].tex, p.u.uA)
      gl.uniform2f(p.u.uDir, dx / this.ao[0].w, dy / this.ao[0].h)
      trois()
    }
    }
    const flouter = (i: number, j: number, k: number) => {
      const q = this.progs[`flouG${k}`]
      for (const [de, a2, dx, dy] of [[i, j, 1, 0], [j, i, 0, 1]] as const) {
        this.plein(q, this.halo[a2])
        this.lier(0, this.halo[de].tex, q.u.uA)
        gl.uniform2f(q.u.uDir, dx / this.halo[i].w, dy / this.halo[i].h)
        trois()
      }
    }
    if (q.halo && !this.sans.has('halo')) {
    p = this.progs.seuil
    // d'abord l'image entière, réduite : elle sert au flou du lointain, et le halo s'en tire
    this.plein(p, this.halo[4])
    this.lier(0, peinte.tex, p.u.uA)
    gl.uniform1f(p.u.uSeuil, -1)
    trois()
    this.plein(p, this.halo[0])
    this.lier(0, this.halo[4].tex, p.u.uA)
    gl.uniform1f(p.u.uSeuil, 1)
    trois()
    flouter(0, 1, 2)
    this.plein(p, this.halo[2])
    this.lier(0, this.halo[4].tex, p.u.uA)
    gl.uniform1f(p.u.uSeuil, 0)
    trois()
    flouter(2, 3, 3)
    if (this.champ > 0) {
      p = this.progs.champ
      this.plein(p, this.halo[5])
      this.lier(0, this.halo[4].tex, p.u.uA)
      this.lier(1, this.hdr.prof, p.u.uProf)
      gl.uniform2f(p.u.uPlans, PRES, LOIN)
      trois()
      flouter(5, 4, 1)
    }
    }
    if (vu > 0.01) {
      p = this.progs.rais
      this.plein(p, this.halo[6])
      this.lier(0, this.hdr.prof, p.u.uProf)
      this.lier(1, this.nuees!.tex, p.u.uNuees)
      gl.uniform3f(p.u.uAstreEcran, as[0] * 0.5 + 0.5, as[1] * 0.5 + 0.5, this.W / this.H)
      trois()
      flouter(6, 7, 1)
    }

    const cerne = this.silhouetter(a, cam, t)

    // on arrête le chrono avant de toucher au canvas : l'attente de l'écran s'y compterait comme du travail
    if (c?.actif) {
      gl.endQuery(c.ext.TIME_ELAPSED_EXT)
      c.actif = false
    }

    // ── 6. Le tirage
    const petite = this.reduite()
    p = this.progs[cerne ? 'finalCerne' : 'final']
    this.plein(p, petite)
    this.lier(0, peinte.tex, p.u.uA)
    this.lier(1, this.ao[0].tex, p.u.uAO)
    this.lier(2, this.halo[0].tex, p.u.uB1)
    this.lier(3, this.halo[2].tex, p.u.uB2)
    this.lier(4, this.hdr.prof, p.u.uProf)
    gl.uniform1f(p.u.uForceAO, q.occlusion ? 1 : 0)
    gl.uniform1f(p.u.uHalo, q.halo ? 1 : 0)
    this.lier(5, this.halo[5].tex, p.u.uFlou)
    this.lier(6, this.halo[6].tex, p.u.uRais)
    gl.uniform2f(p.u.uChamp, q.halo ? this.champ : 0, a.dor ?? 0)
    gl.uniform2f(p.u.uPlans, PRES, LOIN)
    if (cerne) {
      this.lier(8, this.silhouettes!.tex, p.u.uSilhouettes)
      gl.uniform4fv(p.u.uReperes, this.teintes)
      gl.uniform2f(p.u.uTrait, this.trait / this.canvas.width, this.trait / this.canvas.height)
    }
    gl.uniform1f(p.u.uPique, petite ? PIQUE : borne(1.1 - (0.55 * this.W) / this.canvas.width, 0.25, 0.7))
    gl.uniform1f(p.u.uGrain, petite ? 0 : 1)
    gl.uniform1f(p.u.uRayons, vu * 0.55)
    gl.uniform3f(p.u.uTeinte, ...a.lumiere)
    gl.uniform1f(p.u.uExpo, a.expo)
    gl.uniform1f(p.u.uNuit, a.nuit)
    gl.uniform1f(p.u.uT, t)
    trois()
    if (petite && cumule) {
      this.fondre(petite, droit, decale, t)
      this.detailler(droit, a, cam, t)
    }
    else if (petite) {
      p = this.progs.agrandir
      this.plein(p, null)
      this.lier(0, petite.tex, p.u.uA)
      gl.uniform1f(p.u.uT, t)
      trois()
    }
    // ce qu'on accroche au monde, un nom, un doigt, ne tremble pas avec la grille
    this.vp = droit
    // l'averse tombe sur l'image finie : une goutte n'est qu'une fois au même endroit, le cumul l'effacerait
    if (cumule && airs.length) {
      p = this.progs.averse
      this.plein(p, null)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      this.lier(1, this.hdr.prof, p.u.uProf)
      gl.uniform4f(p.u.uTirage, this.canvas.width, this.canvas.height, a.expo * 2.6, a.dor ?? 0)
      pleuvoir(p)
      gl.disable(gl.BLEND)
    }
    // ── 7. Les jauges de vie, dans l'écran déjà branché et à sa définition
    if (this.barres?.composer(this.vp, cam.fov, this.derriere)) this.barres.dessiner(this.progs.barres, this.canvas.width)
    gl.bindVertexArray(null)
    this.sonder(instant)
  }

  /** ce qu'on sonde de chaque image avant de la joindre aux autres : trois toiles pour un seul passage */
  private creuset(): Sonde {
    const gl = this.gl
    const [bas, haut, fond] = [this.cible(this.W, this.H, gl.RGB10_A2), this.cible(this.W, this.H, gl.RGB10_A2), this.cible(this.W, this.H)]
    gl.bindFramebuffer(gl.FRAMEBUFFER, bas.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, haut.tex, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, fond.tex, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    for (const c of [haut, fond]) gl.deleteFramebuffer(c.fb)
    return { ...fond, fb: bas.fb, bas: bas.tex, haut: haut.tex }
  }

  /** de quoi garder l'image d'avant ; faux tant que les programmes ne sont pas arrivés */
  private accumuler(): boolean {
    const absent = (nom: string) => !this.progs[nom] && !this.enCours.some((e) => e.nom === nom)
    for (const q of CUMUL) if (absent(q[0])) this.lancer(...q)
    // le plus long, et le seul dont on puisse se passer un moment : il part après les autres, et l'on n'attend pas après lui
    if (absent('gensNet')) this.lancer('gensNet', S.VS_GENS, S.FS_GENS_NET)
    this.relier()
    if (CUMUL.some(([nom]) => !this.progs[nom])) return false
    const { width: w, height: h } = this.canvas
    this.garde ??= { c: [this.cible(w, h), this.cible(w, h)], vp: this.vp, bon: false, n: 0, gigue: [0, 0] }
    this.sondes ??= [this.creuset(), this.creuset()]
    this.chemins ??= this.cible(this.W, this.H)
    return true
  }

  /** de près, un homme couvre trop de points pour être peint deux fois : au-delà de cette distance seulement, en mètres. Voir NETS */
  private netDes = 8
  /**
   * Les gens, une seconde fois, à la finesse de l'écran. L'image qui s'accumule ne sait garder que ce qui tient en place ;
   * un homme qui court y reste flou, et dans une bataille c'est lui que l'on regarde. Une troupe entière couvre deux ou
   * trois centièmes de l'écran : la peindre net coûte moins que d'affiner toute l'image pour elle.
   */
  private detailler(droit: M4, a: Ambiance, cam: Camera, t: number): void {
    const p = this.progs.gensNet
    if (!p || this.sans.has('gens')) return
    const gl = this.gl
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(p.p)
    const { fin } = this
    this.fin = 1
    this.communs(p, a, cam, t)
    gl.uniformMatrix4fv(p.u.uVP, false, droit)
    this.lier(11, this.hdr!.prof, p.u.uLoin)
    this.lier(12, this.hdr!.tex, p.u.uVoile)
    gl.uniform2f(p.u.uPlans, PRES, LOIN)
    gl.uniform4f(p.u.uTirage, this.canvas.width, this.canvas.height, a.expo * 2.6, a.dor ?? 0)
    // le modèle que la petite image a choisi : un plus léger mêle au bouclier ce qu'il a derrière
    this.dessiner(p, a, 'gens', droit, false, 0, false, 'net')
    this.fin = fin
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
  }

  /** où était chacun une image plus tôt : un rectangle par personne ; faux s'il n'y a personne à l'écran */
  private elancer(sonde: Cible, droit: M4): boolean {
    const gl = this.gl
    const g = this.garde!
    const troupes = [...this.groupes].flatMap(([k, o]): [string, Troupe][] => (o.genre === 'gens' && o.places && o.nb ? [[k, { v: o.places.v, nb: o.nb, boite: o.boite, menu: o.menu }]] : []))
    const d = this.mouvements.suivre(troupes, droit, g.vp)
    // la foule arrive : on y renonce aussitôt pour les plus proches ; elle s'éloigne : on y revient peu à peu, sans clignoter
    this.netDes = Math.max(NET_PRES, this.mouvements.des(NETS), this.netDes - 0.08)
    if (!g.bon || !d.length) return false
    if (!this.elans) {
      const [vao, buf] = [gl.createVertexArray()!, gl.createBuffer()!]
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, PAR_HOMME * 4, i * 16)
        gl.vertexAttribDivisor(i, 1)
      }
      this.elans = { vao, buf }
    }
    const p = this.progs.elan
    this.plein(p, this.chemins)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.lier(0, sonde.tex, p.u.uFond)
    gl.bindVertexArray(this.elans.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.elans.buf)
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.length / PAR_HOMME)
    return true
  }

  /** l'image du moment rejoint celles d'avant, puis on montre le tout */
  private fondre(petite: Cible, droit: M4, [x, y]: readonly [number, number], t: number): void {
    const gl = this.gl
    const g = this.garde!
    const [avant, apres] = g.n & 1 ? [g.c[1], g.c[0]] : g.c
    const pose = g.bon && droit.every((v, i) => Math.abs(v - g.vp[i]) < 1e-6 * (1 + Math.abs(v)))
    const sonde = this.sondes![g.n & 1]
    // la finesse vient de changer : l'image d'avant a été sondée à une autre taille, et vaut toujours
    const dAvant = this.sondee && this.sondee !== sonde ? this.sondee : this.sondes![1 - (g.n & 1)]
    if (dAvant !== this.sondee) g.bon = false
    let p = this.progs.sonder
    this.plein(p, sonde)
    this.lier(0, petite.tex, p.u.uA)
    this.lier(1, this.hdr!.prof, p.u.uProf)
    gl.uniform2f(p.u.uPlans, PRES, LOIN)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const hommes = this.elancer(sonde, droit)
    p = this.progs.accumuler
    this.plein(p, apres)
    this.lier(0, petite.tex, p.u.uA)
    this.lier(1, sonde.bas, p.u.uBas)
    this.lier(2, sonde.haut, p.u.uHaut)
    this.lier(3, sonde.tex, p.u.uFond)
    this.lier(4, avant.tex, p.u.uAvant)
    this.lier(5, dAvant.tex, p.u.uFondAvant)
    this.lier(6, this.chemins!.tex, p.u.uElan)
    gl.uniform2f(p.u.uPlans, PRES, LOIN)
    gl.uniformMatrix4fv(p.u.uPasse, false, produit(g.vp, inverse(droit)))
    gl.uniform4f(p.u.uGigue, x, y, ...g.gigue)
    gl.uniform3f(p.u.uPose, pose ? 1 : 0, g.bon ? 1 : 0, hommes ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    p = this.progs.montrer
    this.plein(p, null)
    this.lier(0, apres.tex, p.u.uA)
    gl.uniform1f(p.u.uT, t)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    g.vp = droit
    g.gigue = [x, y]
    g.bon = true
    this.sondee = sonde
    g.n++
  }

  detruire(): void {
    if (this.sonde) this.gl.deleteSync(this.sonde)
    this.sonde = null
    for (const { w } of this.tailleurs) w.terminate()
    this.tailleurs = []
    this.sondeur.fermer()
    this.aTailler = []
    this.jeterCibles()
    this.barres?.detruire()
    for (const o of this.objets.values()) this.jeter(o)
    for (const g of this.groupes.values()) this.jeter(g)
    for (const e of this.eaux.values()) this.jeter(e)
    for (const p of [...Object.values(this.progs), ...this.enCours]) this.gl.deleteProgram(p.p)
    for (const g of this.groupes.values()) this.gl.deleteBuffer(g.inst)
    for (const f of [...this.ombreFbs, this.reserve?.fb ?? null]) this.gl.deleteFramebuffer(f)
    this.postures.detruire()
    this.gl.deleteSampler(this.brute)
    for (const c of [this.toits, this.voute, ...this.rebond]) this.gl.deleteFramebuffer(c.fb)
    for (const t of [this.ombreTex, this.reserve?.tex ?? null, this.matA, this.matN, this.guide, this.toits.tex, this.voute.tex, ...this.rebond.map((c) => c.tex)]) this.gl.deleteTexture(t)
    this.chrono?.file.forEach((q) => this.gl.deleteQuery(q))
    const { peau } = this
    if (peau) {
      for (const t of [...peau.cartes, ...peau.etabli, peau.table]) this.gl.deleteTexture(t)
      this.gl.deleteFramebuffer(peau.fb)
      this.gl.deleteRenderbuffer(peau.prof)
    }
    this.gl.deleteTexture(this.sol)
    this.gl.deleteTexture(this.pays)
    this.gl.deleteTexture(this.hasard)
    this.gl.deleteTexture(this.foyers?.tex ?? null)
    // on ne force PAS la perte du contexte : React rejoue ses effets en
    // développement, et le même canvas doit pouvoir resservir
  }
}
