import { alea } from '../components/map/art'
import { postesArchers } from '../game/combat'
import { HEROS } from '../game/heros'
import type { useGame } from '../game/store'
import type { BattleState, Fighter, HeroId, UnitId } from '../game/types'
import { RONDE } from './cite'
import { hauteurVolee, tracer, type Enceinte } from './cite/murs'
import { Chemins, PAS } from './chemins'
import { CAISSE, COMBAT, ECHELLE, selonDistance } from './engins'
import type { File12 } from './file'
import { Front } from './front'
import { hex } from './maillage'
import { borne, lisse, mix, type V3 } from './maths'
import * as T from './terrain'

type Etat = ReturnType<typeof useGame.getState>
export const BLEU = [0.22, 0.32, 0.46]
const ROUGE = [0.56, 0.16, 0.12]
const BRUN = [0.46, 0.27, 0.17]
const SANG = [0.38, 0.1, 0.11]
const OLIVE = [0.38, 0.42, 0.22]
const NEUTRE = [1, 1, 1]
const TERRE = [0.62, 0.52, 0.38]
const PLATRE = [0.72, 0.68, 0.58]
const ETINCELLE = [2.2, 1.5, 0.6]

/** une dépouille reste étendue, puis la terre la reprend */
const GISANT = 16
/** qui tombe avec son mur se relève au bout de */
const RELEVE = 3.4
/** nul ne court plus vite, quoi qu'en dise le moteur */
const COURSE = 8
const ENFOUI = 4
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
  plan: (n: number, tours: number) => Enceinte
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
  hauteur: (x, z, n) => Math.max(T.Y_DOUVE - 0.45, T.hauteur(x, z, n >= 3)),
  gue: T.Y_DOUVE,
  plan: (n, tours) => tracer(n, tours, []),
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
}

/** ce que l'œil retient d'un combattant entre deux battements du moteur */
interface Suivi {
  f: Fighter
  vu: number
  modele: string
  teinte: number[]
  taille: number
  rayon: number
  /** trajet en cours entre deux positions du moteur */
  ax: number
  az: number
  bx: number
  bz: number
  u: number
  fx: number
  fy: number
  /** place vraie, puis détour (créneau, brèche, échelle) et écart de rang */
  mx: number
  mz: number
  ox: number
  oz: number
  sx: number
  sz: number
  x: number
  y: number
  z: number
  /** place précédente, pour mesurer l'allure */
  px: number
  pz: number
  sol: number
  solX: number
  solZ: number
  vy: number
  lacet: number
  but: number
  v: number
  marche: number
  foulee: number
  garde: number
  abri: number
  /** avancement du coup, ou -1 */
  coup: number
  arme: boolean
  nh: number
  hp: number
  touche: number
  mort: number
  chute: number
  /** l'angle de son échelle, son cycle et la hauteur où il en est */
  echelle: number | null
  cycle: number
  haut: number
  /** rang au créneau, pour les tireurs du rempart */
  creneau: number
  perche: boolean
  neuf: boolean
  /** ce qu'il vise, pour un tireur */
  mire: number | null
  g: { p: V3; unite: UnitId; heros?: HeroId }
  /** le front où il tient son rang, et ce rang */
  front: string | null
  rang: number
  /** le détour en cours, et le but pour lequel on l'a tracé */
  route: number[]
  rx: number
  rz: number
  /** du chemin de ronde à la cour : points à suivre, et celui qu'il vise */
  descente: Pas[] | null
  /** temps depuis qu'il est tombé avec son pan de mur, ou -1 */
  culbute: number
  brise?: boolean
}
/** un point de la descente ; `volee` : on y va par les marches ; `echelle` : barreau par barreau */
interface Pas {
  p: V3
  volee?: number
  echelle?: boolean
}
interface Trait {
  vu: number
  age: number
  dur: number
  p0: V3
  p1: V3
  fleche: number
  k: number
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
/** secondes pendant lesquelles les vainqueurs restent sur place */
const EPILOGUE = 10
const COINS = [[0, 0], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]
const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** l'assaut, tel que le moteur de bataille le calcule : ici, on ne fait que le montrer */
export class Bataille {
  private suivis = new Map<string, Suivi>()
  private rangs: Suivi[] = []
  private traits = new Map<string, Trait>()
  private vus = new Set<string>()
  /** flèches fichées : x, y, z, lacet, pente, âge ; les plus vieilles cèdent la place */
  private fichees = new Float32Array(90 * 6).fill(1e6)
  private suivante = 0
  private eclats: Eclat[] = []
  private ruines: { a: number; reste: number }[] = []
  private echelles: { a: number; age: number; chute: number }[] = []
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
  /** ce que l'on sait déjà des édifices : une brèche n'oblige pas à tout relire */
  private maisons = new Uint8Array(1 << 18)
  private maisonsDe: Arrets | null = null
  private reperage = 0
  /** tracés de route encore permis dans cette image */
  private credit = 0
  private releve = 0
  /** le camp du joueur : ses couleurs, sa bannière, ceux à qui il parle */
  private nous: 'attaque' | 'defense' = 'defense'
  private gagne: Assaut['gagne']
  /** la bataille telle qu'on l'a vue pour la dernière fois, et le compte des assauts d'alors */
  private derniere: { b: BattleState; n: number; tours: number; repousses: number; perdus: number; age: number; gagne?: 'attaque' | 'defense' } | null = null
  constructor(private o: Outillage, private L: Lieu = PALLADION) {}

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
    if (d.age > EPILOGUE) {
      this.derniere = null
      return false
    }
    this.image(s, dt, now, { b: d.b, n: d.n, tours: d.tours, gagne: d.gagne })
    return true
  }

  image(s: Etat, dt: number, now: number, assaut: Assaut = { b: s.battle!, n: s.buildings.remparts.level, tours: s.tours }): void {
    const { b, n, tours } = assaut
    this.nous = b.campJoueur ?? 'defense'
    this.gagne = assaut.gagne
    if (b === s.battle) this.derniere = { b, n, tours, repousses: s.stats.repousses, perdus: s.stats.perdus, age: 0 }
    this.image_++
    this.gens.clear()
    if (this.debut !== b.startedAt) {
      this.debut = b.startedAt
      this.suivis.clear()
      this.fronts.clear()
      this.traits.clear()
      this.vus.clear()
      this.fichees.fill(1e6)
      this.eclats.length = this.ruines.length = this.echelles.length = 0
    }
    const cle = `${n}/${tours}`
    if (cle !== this.clePlan) {
      this.clePlan = cle
      this.plan = this.L.plan(n, tours)
    }
    this.arpenter(b, n)
    // le moteur bat à quatre temps par seconde : on mesure son pas pour glisser d'un battement à l'autre
    this.depuis += dt
    if (this.tic !== s.lastSeen) {
      this.pas = mix(this.pas, borne(this.depuis, 0.08, 0.6), 0.3)
      this.depuis = 0
      this.tic = s.lastSeen
    }
    this.placer(b, n, dt, now)
    this.serrer(n, dt)
    this.agir(b, n, dt, now)
    this.dessiner(b, n, dt)
    this.tirer(b, n, dt, now)
    this.effets(b, n, dt)
    for (const [id, l] of this.suivis) if (l.vu !== this.image_) this.suivis.delete(id)
  }

  /** en temps de paix, on relève les édifices par petits morceaux : l'alarme ne doit pas saccader */
  reconnaitre(): void {
    const o = this.o.obstacles?.() ?? null
    if (!o) return
    const demi = this.L.rayon + 2
    const cote = Math.ceil((demi * 2) / PAS)
    this.degage(o, this.L.cx, this.L.cz)
    for (let q = 0; q < 250 && this.reperage < cote * cote; q++, this.reperage++)
      this.degage(o, this.L.cx - demi + ((this.reperage % cote) + 0.5) * PAS, this.L.cz - demi + (Math.floor(this.reperage / cote) + 0.5) * PAS)
  }
  /** une case n'est ouverte que si un homme et son bouclier y tiennent où qu'ils se posent */
  private degage(o: Arrets, x: number, z: number): boolean {
    if (o !== this.maisonsDe) {
      this.maisonsDe = o
      this.reperage = 0
      this.maisons.fill(0)
    }
    const k = ((Math.round((x - this.L.cx) * 4) + 256) & 511) * 512 + ((Math.round((z - this.L.cz) * 4) + 256) & 511)
    if (!this.maisons[k]) this.maisons[k] = COINS.every(([i, j]) => o.libre(x + i, z + j, 0)) ? 1 : 2
    return this.maisons[k] === 1
  }
  /** la carte des détours, refaite quand un édifice, une tour ou une brèche change */
  private arpenter(b: BattleState, n: number): void {
    const o = this.o.obstacles?.() ?? null
    const breches = b.secteurs.filter((q) => q.breche).map((q) => q.angle)
    const cle = [o, this.clePlan, breches.join()]
    if (this.chemins && cle.every((c, i) => c === this.cleChemins[i])) return
    this.cleChemins = cle
    const { L, plan } = this
    const passages = [...breches, L.porte]
    const mur = L.rayon - plan.e - 0.45
    const libre = (x: number, z: number): boolean => {
      const r = this.rayonDe(x, z)
      if (n > 0 && r > mur) {
        if (r > L.rayon + 1.5) return true
        const a = this.angleDe(x, z)
        return passages.some((p) => Math.abs(ecart(a, p)) * L.rayon < 1.9)
      }
      if (n > 0 && r > mur - 1.5) {
        const a = this.angleDe(x, z)
        if (plan.volees.some((v) => r > v.r0 - 0.3 && (v.echelle ? Math.abs(ecart(a, v.a)) < 0.02 : ecart(a, v.a0) > -0.012 && ecart(a, v.a2) < 0.012))) return false
      }
      return !o || this.degage(o, x, z)
    }
    this.chemins = new Chemins(L.cx, L.cz, L.rayon + 2, libre, this.polaire(L.porte, L.rayon - 4))
    // un mur ouvert ailleurs, une maison de moins : les lignes se reforment
    this.fronts.clear()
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
      : tir ?? (!eux ? (f.seed < 0.35 ? 'veteran' : 'soldat') : f.type === 'mercenaire' || f.type === 'hoplite' ? 'mercenaire' : f.type === 'pillard' || this.L.brigands ? 'pillard' : 'acheen')
    // deux hommes n'ont ni tout à fait la même taille, ni la même étoffe
    const nuance = 0.88 + ((f.seed * 7.3) % 1) * 0.24
    const t = f.heros ? hex(HEROS[f.heros].couleur).map((v) => (v / 255) * 1.12) : (eux ? (f.type === 'pillard' || this.L.brigands ? BRUN : f.type === 'mercenaire' ? SANG : ROUGE) : f.allie ? OLIVE : BLEU).map((v) => v * nuance)
    const [lx, lz] = [x - this.L.cx, z - this.L.cz]
    const lacet = att ? Math.atan2(-lx, -lz) : Math.atan2(lx, lz)
    return {
      f, vu: 0, modele, teinte: t, taille: f.heros ? 1.3 : (f.type === 'mercenaire' ? 1.14 : 1.05) + (((f.seed * 13.7) % 1) - 0.5) * 0.08,
      rayon: f.type === 'belier' ? 0 : f.type === 'char' ? 0.8 : f.heros ? 0.5 : 0.41,
      ax: x, az: z, bx: x, bz: z, u: 1, fx: f.x, fy: f.y, mx: x, mz: z, ox: 0, oz: 0, sx: 0, sz: 0, x, y: 0, z, px: x, pz: z, sol: 0, solX: 1e9, solZ: 0, vy: 0,
      lacet, but: lacet, v: 0, marche: 0, foulee: f.seed * TAU, garde: 0, abri: 0, coup: -1, arme: false, nh: f.nextHit, hp: f.hp, touche: -1,
      mort: f.etat === 'mort' ? Math.max(0, now - (f.mortAt ?? now - 60000)) / 1000 : -1, chute: Math.floor(f.seed * 97) % 4,
      echelle: null, cycle: f.seed * 3, haut: 0, creneau: -1, perche: false, neuf: true, mire: null,
      g: { p: [x, 0, z], unite: f.type as UnitId, heros: f.heros },
      front: null, rang: 0, route: [], rx: 1e9, rz: 0, descente: null, culbute: -1,
    }
  }

  /** suit les positions du moteur, et règle ce qu'il ignore : les maisons, le créneau, la brèche, le rang */
  private placer(b: BattleState, n: number, dt: number, now: number): void {
    this.rangs.length = 0
    this.credit = 2
    this.releve += dt
    if (this.releve > 0.6) {
      this.releve = 0
      for (const f of this.fronts.values()) f.serrer()
    }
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
        const [x, z] = [mix(l.ax, l.bx, l.u), mix(l.az, l.bz, l.u)]
        // le détour se mesure depuis la place du moteur : quand elle avance, il recule d'autant
        if (l.creneau < 0 || n === 0 || f.etat !== 'siege') {
          l.ox += l.mx - x
          l.oz += l.mz - z
        }
        l.mx = x
        l.mz = z
      }
      if (f.etat === 'mort') {
        if (l.mort < 0) {
          l.mort = 0
          l.coup = l.touche = -1
          // le long du chemin de ronde ou de la berge, pas à moitié dans le vide
          const berge = n > 0 && f.camp === 'attaque' && this.rayonDe(l.x, l.z) < this.L.rayon + 6
          if (l.perche || l.descente || berge) l.chute = 2 + (l.chute % 2)
        } else l.mort += dt
      }
      const tireur = f.camp === 'defense' && (f.type === 'archer' || f.type === 'frondeur')
      if (tireur && l.creneau < 0) l.creneau = creneaux
      if (tireur) creneaux++
      const perche = tireur && n > 0 && (f.etat === 'siege' || (f.etat === 'mort' && l.perche))
      if (l.perche && !perche && !l.neuf) this.quitterLeMur(b, l, n)
      l.perche = perche
      this.enligner(b, l)
      if (f.type === 'belier') {
        // deux béliers visent le même vantail : ils s'y présentent côte à côte
        const c = nbBeliers > 1 ? (beliers++ % 2 ? VOIE : -VOIE) : 0.45
        const a = b.secteurs[f.secteur ?? 0]?.angle ?? 0
        // chacun tient sa voie bien avant le pont : l'un peut dépasser l'épave de l'autre
        const ecartVoie = (l.mz - this.L.cz) * Math.cos(a) - (l.mx - this.L.cx) * Math.sin(a)
        const v = c - ecartVoie * lisse(this.L.rayon + 34, this.L.rayon + 16, this.rayonDe(l.mx, l.mz))
        l.ox = -Math.sin(a) * v
        l.oz = Math.cos(a) * v
      } else if (l.perche) [l.ox, l.oz] = this.creneau(b, l, n)
      else if (f.etat === 'mort' || l.culbute >= 0) {
        // il reste où il est tombé
      } else if (l.descente) this.descendre(l, n, dt)
      else {
        const [gx, gz] = this.but(b, l, n)
        if (l.neuf) {
          const [x, z] = this.chemins!.sortie(gx, gz)
          l.ox = x - l.mx
          l.oz = z - l.mz
        } else this.marcher(b, l, n, gx, gz, dt)
      }
      l.x = l.mx + l.ox + l.sx
      l.z = l.mz + l.oz + l.sz
      if (l.neuf) {
        l.px = l.x
        l.pz = l.z
      }
      if (l.rayon > 0 && f.etat !== 'mort' && !l.perche && !l.descente && l.echelle === null) this.rangs.push(l)
    }
  }

  /** prend, garde ou rend sa place dans une ligne */
  private enligner(b: BattleState, l: Suivi): void {
    const f = l.f
    let cle: string | null = null
    if (f.etat === 'melee' && f.type !== 'char' && f.type !== 'belier' && l.creneau < 0 && !l.descente && (f.camp === 'defense' || f.cibleId)) {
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

  /** où l'œil voudrait le voir : à son rang, au pied du mur, autour de ce qu'il pille */
  private but(b: BattleState, l: Suivi, n: number): [number, number] {
    const f = l.f
    if (f.etat !== 'siege') l.echelle = null
    if (l.front !== null) {
      const p = this.ligne(b, +l.front).place(f.id, f.camp, l.x, l.z)
      if (p) {
        l.rang = p[2]
        // personne ne tient un alignement parfait
        return [p[0] + (((f.seed * 31.7) % 1) - 0.5) * 0.3, p[1] + (((f.seed * 57.3) % 1) - 0.5) * 0.3]
      }
    }
    l.rang = 0
    if (f.camp === 'attaque' && n > 0 && f.etat === 'siege') {
      const r = this.rayonDe(l.mx, l.mz)
      const a = this.angleDe(l.mx, l.mz)
      if (l.echelle === null && l.u >= 1) this.dresser(l, r, a)
      if (l.echelle !== null) return this.polaire(l.echelle, this.pied(n, l.haut))
      return this.polaire(a, Math.max(r, this.face(a) + 0.6))
    }
    if (f.camp === 'attaque' && f.etat === 'melee' && !f.cibleId && Math.hypot(f.tx - f.x, f.ty - f.y) < 40) {
      // le moteur vise le cœur de l'édifice : on l'entoure, chacun devant son mur
      const [x, z] = this.L.versMonde(f.tx, f.ty)
      const a = f.seed * TAU * 7
      for (let r = 1.5; r < 13; r += 0.4) if (this.chemins!.libre(x + Math.cos(a) * r, z + Math.sin(a) * r)) return [x + Math.cos(a) * (r + 0.15), z + Math.sin(a) * (r + 0.15)]
    }
    return [l.mx, l.mz]
  }

  /** un pas vers le but, en contournant ce qui barre la route */
  private marcher(b: BattleState, l: Suivi, n: number, gx: number, gz: number, dt: number): void {
    const { L } = this
    const x = l.mx + l.ox
    const z = l.mz + l.oz
    let vx = gx
    let vz = gz
    const r = this.rayonDe(x, z)
    const rg = this.rayonDe(gx, gz)
    const dedans = L.rayon - 1.9
    const dehors = L.rayon + 1.9
    if (n > 0 && ((r > dedans && rg < dedans) || (r < dehors && rg > dehors))) {
      // d'un côté du mur à l'autre : par la brèche la plus proche, sinon par la porte
      const a = this.angleDe(x, z)
      let p = L.porte
      let e = 9
      for (const q of b.secteurs)
        if (q.breche && Math.abs(ecart(a, q.angle)) < e) {
          e = Math.abs(ecart(a, q.angle))
          p = q.angle
        }
      const c = p + (l.f.seed - 0.5) * 0.085
      const entre = rg < dedans
      const seuil = entre ? dehors : dedans
      const devant = Math.abs(ecart(a, p)) * L.rayon < 1.75
      ;[vx, vz] = this.polaire(c, (entre ? r > seuil + 0.3 : r < seuil - 0.3) || !devant ? seuil : entre ? dedans - 0.2 : dehors + 0.2)
    }
    const ch = this.chemins!
    if (r < L.rayon) {
      if (ch.voit(x, z, vx, vz)) l.route.length = 0
      else {
        if ((l.route.length === 0 || Math.hypot(vx - l.rx, vz - l.rz) > Math.max(1.5, Math.hypot(vx - x, vz - z) * 0.3)) && this.credit > 0) {
          this.credit--
          l.route = ch.route(x, z, vx, vz)
          l.rx = vx
          l.rz = vz
        }
        while (l.route.length > 2 && Math.hypot(l.route[0] - x, l.route[1] - z) < 0.25) l.route.splice(0, 2)
        if (l.route.length) [vx, vz] = l.route
        else return void ([l.ox, l.oz] = [x - l.mx, z - l.mz])
      }
    }
    const d = Math.hypot(vx - x, vz - z)
    if (d < 1e-4) return
    const moteur = Math.hypot(l.bx - l.ax, l.bz - l.az) / this.pas
    // il presse le pas pour regagner sa place, il ne s'y téléporte pas ; en ligne, on se range sans courir
    const loin = Math.hypot(gx - x, gz - z)
    const v = Math.max(l.u < 1 ? (r < L.rayon + 3 ? Math.min(5.5, moteur * 1.25) : Math.min(COURSE, moteur * 1.25)) : 0, 1.1 + Math.min(3.9, loin * 1.5))
    const k = Math.min(1, (v * dt) / d)
    l.ox += (vx - x) * k
    l.oz += (vz - z) * k
  }

  /** son pan est tombé : il tombe avec, ou gagne l'escalier du bon côté de la brèche */
  private quitterLeMur(b: BattleState, l: Suivi, n: number): void {
    const { L, plan } = this
    const x = l.mx + l.ox
    const z = l.mz + l.oz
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
    const droite = mieux && !mieux.echelle ? mieux : undefined
    const but = droite ? (droite.a1 + droite.a2) / 2 : mieux ? mieux.a : a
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
      const q = mieux ? mieux.r0 - 0.1 : plan.r0 - 0.35
      pose(but, plan.r0, h)
      pose(but, q, h, undefined, true)
      pose(but, q, 0, undefined, true)
      pose(but, q - 0.5, 0)
    }
    l.descente = pas
  }
  private descendre(l: Suivi, n: number, dt: number): void {
    const D = l.descente!
    const x = l.mx + l.ox
    const z = l.mz + l.oz
    const { p, volee, echelle } = D[0]
    const dy = echelle ? p[1] - l.y : 0
    const d = Math.hypot(p[0] - x, dy, p[2] - z)
    // l'escalier se prend à la file : on laisse passer celui qui est devant
    let gene = 1
    for (const q of this.suivis.values()) {
      if (q === l || !q.descente || Math.abs(q.y - l.y) > 0.7) continue
      const [qx, qz] = [q.mx + q.ox, q.mz + q.oz]
      if (Math.hypot(qx - x, qz - z) > 0.75) continue
      const avance = D.length - q.descente.length || d - Math.hypot(q.descente[0].p[0] - qx, q.descente[0].p[2] - qz) || (q.f.id < l.f.id ? 1 : -1)
      if (avance > 0) gene = 0.25
    }
    const v = (echelle ? 1.7 : volee !== undefined ? 2.4 : 3.8) * gene
    const k = Math.min(1, (v * dt) / Math.max(1e-4, d))
    l.ox += (p[0] - x) * k
    l.oz += (p[2] - z) * k
    const h = this.L.ronde(n)
    const marches = volee === undefined ? undefined : this.plan.volees[volee]
    if (echelle) {
      l.y += dy * k
      l.haut = Math.max(0.06, l.y)
      l.foulee += Math.abs(dy * k) * 9
    } else {
      l.haut = 0
      l.y = mix(l.y, marches ? hauteurVolee(marches, this.angleDe(l.mx + l.ox, l.mz + l.oz), h) : p[1], 1 - Math.exp(-dt * 14))
    }
    if (k >= 1 || d < 0.12) D.shift()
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
    const [x, z] = this.polaire(a, r)
    return [x - l.mx, z - l.mz]
  }

  /** où se tient un homme sur son échelle, à la hauteur h */
  private pied(n: number, h: number): number {
    return this.L.rayon + this.plan.e + 0.46 + (this.L.ronde(n) + 1.15 - h) * ECHELLE.pente
  }
  /** un assaillant du premier rang sur deux dresse une échelle, là où le mur est nu */
  private dresser(l: Suivi, r: number, a: number): void {
    if (l.f.heros || l.f.type === 'belier' || l.f.type === 'mercenaire' || l.f.seed < 0.35 || r > this.L.rayon + 3.3) return
    if (Math.abs(ecart(a, this.L.porte)) < 0.09 || this.plan.guets.some((g) => Math.abs(ecart(a, g.a)) * this.L.rayon < g.w / 2 + 0.35)) return
    let e = this.echelles.find((q) => Math.abs(ecart(q.a, a)) < 0.05)
    if (e && [...this.suivis.values()].some((q) => q.echelle === e!.a && q.mort < 0)) return
    if (!e) this.echelles.push((e = { a, age: 0, chute: 0 }))
    l.echelle = e.a
  }

  /** chacun sa place : on s'écarte du voisin et du chef, jamais dans un mur */
  private serrer(n: number, dt: number): void {
    const R = this.rangs
    const c = this.o.chef()
    const vite = Math.min(1, dt * 9)
    const oubli = Math.exp(-dt * 0.8)
    for (let i = 0; i < R.length; i++) {
      const p = R[i]
      let ex = 0
      let ez = 0
      for (let j = 0; j < R.length; j++) {
        if (i === j) continue
        const q = R[j]
        const dx = p.x - q.x
        const dz = p.z - q.z
        const m = p.rayon + q.rayon + (p.f.camp !== q.f.camp ? 0.25 : 0)
        const d = dx * dx + dz * dz
        if (d >= m * m) continue
        const e = Math.sqrt(d)
        if (e < 0.02) {
          // deux hommes exactement confondus se départagent par leur rang
          ex += Math.cos(i * 2.4) * 0.2
          ez += Math.sin(i * 2.4) * 0.2
        } else {
          ex += (dx / e) * (m - e) * 0.5
          ez += (dz / e) * (m - e) * 0.5
        }
      }
      if (c && Math.abs(c.py - p.y) < 1.5) {
        const dx = p.x - c.px
        const dz = p.z - c.pz
        const e = Math.hypot(dx, dz)
        if (e < 0.95 && e > 0.01) {
          ex += (dx / e) * (0.95 - e)
          ez += (dz / e) * (0.95 - e)
        }
      }
      p.sx = p.sx * oubli + ex * vite
      p.sz = p.sz * oubli + ez * vite
      const h = Math.hypot(p.sx, p.sz)
      const max = p.front !== null ? 0.6 : 2.4
      if (h > max) {
        p.sx *= max / h
        p.sz *= max / h
      }
      const [gx, gz] = [p.mx + p.ox, p.mz + p.oz]
      p.x = gx + p.sx
      p.z = gz + p.sz
      const r = this.rayonDe(p.x, p.z)
      if (r < this.L.rayon) {
        // contre un mur, on glisse le long de celui des deux axes qui reste ouvert
        const ch = this.chemins!
        if (!ch.libre(p.x, p.z)) {
          if (ch.libre(gx + p.sx, gz)) p.sz = 0
          else if (ch.libre(gx, gz + p.sz)) p.sx = 0
          else p.sx = p.sz = 0
          p.x = gx + p.sx
          p.z = gz + p.sz
        }
      } else if (n > 0 && p.f.camp === 'attaque' && p.f.etat === 'siege') {
        // la poussée d'un voisin n'enfonce personne dans la maçonnerie
        const a = this.angleDe(p.x, p.z)
        const m = this.face(a) + 0.5
        if (r < m) {
          ;[p.x, p.z] = this.polaire(a, m)
          p.sx = p.x - gx
          p.sz = p.z - gz
        }
      }
      // ni bousculade ni regroupement ne déplace un homme plus vite qu'il ne court
      const d = Math.hypot(p.x - p.px, p.z - p.pz)
      const pas = (COURSE + 1) * dt
      if (d > pas && !p.neuf) {
        p.x = p.px + ((p.x - p.px) / d) * pas
        p.z = p.pz + ((p.z - p.pz) / d) * pas
        p.sx = p.x - gx
        p.sz = p.z - gz
      }
    }
  }

  /** ce que fait chacun : où il regarde, quand le coup part, ce qu'il encaisse */
  private agir(b: BattleState, n: number, dt: number, now: number): void {
    const parle = this.o.parle()
    const chef = this.o.chef()
    const lent = 1 - Math.exp(-dt * 8)
    let ennemis = 0
    for (const l of this.suivis.values()) if (l.f.camp === 'attaque' && l.mort < 0 && l.f.etat !== 'fuite') ennemis++
    for (const l of this.suivis.values()) {
      if (l.vu !== this.image_) continue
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
      const dx = l.x - l.px
      const dz = l.z - l.pz
      l.px = l.x
      l.pz = l.z
      const v = Math.min(9, Math.hypot(dx, dz) / Math.max(0.004, dt))
      l.v = mix(l.v, v, 1 - Math.exp(-dt * 10))
      l.foulee += dt * l.v * 2.7
      l.marche = mix(l.marche, l.mort >= 0 || l.haut > 0.05 || l.v < 0.4 ? 0 : Math.min(1.2, 0.5 + l.v * 0.17), lent)
      l.neuf = false
      if (l.mort >= 0) {
        l.garde = Math.max(0, l.garde - dt * 3)
        continue
      }
      // ── l'adversaire : celui qu'on a devant soi, pas celui que le moteur a désigné à l'autre bout
      const c = f.cibleId ? this.suivis.get(f.cibleId) : undefined
      let cible = c && c.mort < 0 && f.etat === 'melee' ? c : undefined
      let loin = cible ? Math.hypot(cible.x - l.x, cible.z - l.z) : 1e9
      if (f.etat === 'melee' && !tireur)
        for (const q of this.suivis.values()) {
          if (q.f.camp === f.camp || q.mort >= 0 || q.creneau >= 0 || q.f.etat !== 'melee') continue
          const d = Math.hypot(q.x - l.x, q.z - l.z)
          if (d < loin - 0.35) {
            loin = d
            cible = q
          }
        }
      const assiege = att && f.etat === 'siege'
      const premier = assiege && r < this.face(this.angleDe(l.x, l.z)) + 1.35
      const pille = att && f.etat === 'melee' && !f.cibleId && l.v < 0.8 && Math.hypot(f.tx - f.x, f.ty - f.y) < 27
      const contact = f.type === 'belier' ? assiege : premier || loin < 2.35 || pille
      if (parle === f.id && chef) l.but = Math.atan2(chef.px - l.x, chef.pz - l.z)
      else if (f.type === 'belier') l.but = Math.atan2(this.L.cx - l.mx, this.L.cz - l.mz)
      else if (l.descente && l.haut > 0.05) l.but = Math.atan2(l.x - this.L.cx, l.z - this.L.cz)
      else if (assiege) l.but = Math.atan2(this.L.cx - l.x, this.L.cz - l.z)
      else if (l.v > (loin < 5 ? 2.2 : 0.7)) l.but = Math.atan2(dx, dz)
      else if (tireur && l.mire !== null && !l.descente) l.but = l.mire
      else if (cible && loin < 7) l.but = Math.atan2(cible.x - l.x, cible.z - l.z)
      else if (pille) {
        const [x, z] = this.L.versMonde(f.tx, f.ty)
        if (Math.hypot(x - l.x, z - l.z) > 0.3) l.but = Math.atan2(x - l.x, z - l.z)
      } else if (l.perche) l.but = Math.atan2(l.x - this.L.cx, l.z - this.L.cz)
      else if (!att) {
        // en ligne, face au pan le plus menacé
        const q = b.secteurs.find((e) => e.breche) ?? b.secteurs[f.secteur ?? 0] ?? b.secteurs[0]
        if (q) {
          const [x, z] = this.polaire(q.angle, this.L.rayon + 3)
          l.but = Math.atan2(x - l.x, z - l.z)
        }
      }
      l.lacet += ecart(l.but, l.lacet) * lent
      // ── le coup : armé un peu avant l'heure du moteur, pour toucher quand il touche
      const duree = f.type === 'belier' ? 1.15 : tireur ? 1.35 : 0.82
      const impact = tireur ? 0.72 : 0.52
      if (f.nextHit !== l.nh) {
        l.nh = f.nextHit
        l.arme = false
        if (tireur) l.coup = l.descente || l.culbute >= 0 ? -1 : impact
        else if (l.coup < 0 && contact) l.coup = 0.3
      }
      if (!l.arme && f.nextHit > 0 && now > f.nextHit - (duree * impact - 0.12) * 1000 && l.haut < 0.05 && l.culbute < 0 && !l.descente && (tireur ? ennemis > 0 && b.phase !== 'fini' : contact)) {
        l.arme = true
        l.coup = 0
      }
      if (l.coup >= 0) {
        const avant = l.coup
        l.coup += dt / duree
        // corde tendue, l'archer attend que sa cible soit à portée, puis renonce
        if (tireur && avant < impact && l.coup >= impact - 0.02) l.coup = now < f.nextHit + 900 ? impact - 0.02 : 0.87
        const arc = !tireur && (f.type === 'archer' || f.type === 'frondeur')
        if (arc && avant < 0.72 && l.coup >= 0.72) this.lacher(l, cible, n)
        else if (!tireur && !arc && avant < 0.52 && l.coup >= 0.52 && assiege) this.cogner(l, n)
        if (l.coup >= 1) l.coup = -1
      }
      if (f.hp < l.hp - f.maxHp * 0.03 && l.coup < 0 && f.type !== 'belier') l.touche = 0
      l.hp = f.hp
      if (l.touche >= 0) {
        l.touche += dt / 0.42
        if (l.touche >= 1) l.touche = -1
      }
      const veille = b.phase !== 'approche' && f.seed > 0.4
      const garde = tireur ? 0 : contact || (att ? r < this.L.rayon + 19 : loin < 14 || b.ordres?.ligne === 'mur' || veille) ? 1 : 0
      l.garde = borne(l.garde + Math.sign(garde - l.garde) * dt * 3, 0, 1)
      if (Math.abs(garde - l.garde) < dt * 3) l.garde = garde
      l.abri = borne(l.abri + (assiege && n > 0 && l.v < 1 ? 1 : -1) * dt * 2.6, 0, 1)
      if (l.v > 2.4 && l.mort < 0 && this.R() < dt * 0.9) this.o.gerbe(l.x, l.y + 0.05, l.z, 1, TERRE, 1, 0.3, 0.4)
    }
  }

  /** un tireur en rase campagne : le moteur le compte dans la mêlée, l'œil veut voir partir son trait */
  private lacher(l: Suivi, cible: Suivi | undefined, n: number): void {
    const p0: V3 = [l.x, l.y + 0.9, l.z]
    let p1: V3 = [l.x + Math.sin(l.lacet) * 3, l.y + 0.7, l.z + Math.cos(l.lacet) * 3]
    if (cible) p1 = [cible.x, cible.y + 0.5, cible.z]
    else if (l.f.etat === 'siege' && n > 0) {
      const [x, z] = this.polaire(this.angleDe(l.x, l.z) + (this.R() - 0.5) * 0.06, this.L.rayon - 1.5 - this.R() * 4)
      p1 = [x, this.L.ronde(n) + 0.2, z]
    }
    const d = Math.hypot(p1[0] - p0[0], p1[2] - p0[2])
    this.traits.set(`v${l.f.id}/${this.image_}`, { vu: 0, age: 0, dur: 0.25 + d * 0.035, p0, p1, fleche: Math.min(3, 0.25 + d * 0.2), k: 1.25 })
  }

  /** le coup porte sur le mur : poussière, éclats de bois ou de pierre */
  private cogner(l: Suivi, n: number): void {
    if (n === 0) return
    const a = this.angleDe(l.x, l.z)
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

  private geste(l: Suivi, vainqueur: boolean): number {
    const f = l.f
    const u = Math.min(0.995, Math.max(0, l.coup))
    if (l.mort >= 0) return l.garde > 0.01 ? COMBAT.GARDE + l.garde * 0.99 : 0
    if (l.haut > 0.05) return COMBAT.GRIMPER
    if (l.creneau >= 0) {
      if (l.coup >= 0) return (f.type === 'archer' ? COMBAT.ARC : COMBAT.FRONDE) + u
      return vainqueur ? COMBAT.ACCLAMER : 0
    }
    if (l.coup >= 0) {
      if (f.type === 'archer') return COMBAT.ARC + u
      if (f.type === 'frondeur') return COMBAT.FRONDE + u
      const lame = l.modele === 'pillard' || l.modele === 'mercenaire'
      return (lame ? COMBAT.TAILLE : f.etat === 'siege' ? COMBAT.HAUT : COMBAT.ESTOC) + u
    }
    if (l.touche >= 0) return COMBAT.TOUCHE + Math.min(0.995, l.touche)
    if (l.abri > 0.01) return COMBAT.ABRI + l.abri * 0.99
    if (vainqueur) return COMBAT.ACCLAMER
    return l.garde > 0.01 ? COMBAT.GARDE + l.garde * 0.99 : 0
  }

  private dessiner(b: BattleState, n: number, dt: number): void {
    const F = this.o.files
    const oeil = this.o.oeil?.() ?? null
    const t = this.o.temps()
    const debout = (camp: string) => b.fighters.some((f) => f.camp === camp && f.etat !== 'mort' && f.etat !== 'fuite')
    const gagne = this.gagne !== undefined ? this.gagne : b.phase !== 'approche' && !debout('attaque') ? 'defense' : null
    this.porteurs.length = 0
    let enseigne: string | undefined
    for (const f of b.fighters) {
      const l = this.suivis.get(f.id)!
      let k = l.taille
      let y = l.y
      let chute = 0
      if (l.mort >= 0) {
        if (f.hp > 0) {
          // il a fui hors du combat : il s'éclipse, il ne tombe pas
          if (l.mort > 0.4) continue
          k *= 1 - l.mort / 0.4
        } else {
          if (l.mort > GISANT + ENFOUI) continue
          const u = Math.min(1, l.mort / (0.5 + (l.chute % 2) * 0.18))
          // le corps touche, rebondit à peine, se pose
          chute = l.chute * 2 + Math.min(1, u * u + (u > 0.92 ? 0 : 0.02))
          y -= lisse(GISANT, GISANT + ENFOUI, l.mort) * 0.75
        }
      }
      if (l.culbute >= 0) chute = l.chute * 2 + 0.97 * lisse(0, 0.5, l.culbute) * lisse(RELEVE, RELEVE - 1.1, l.culbute)
      const phase = (l.foulee - t * 7.5 * (0.4 + l.marche)) % TAU
      if (l.modele === 'belier') {
        this.montrerBelier(l, y, t)
        continue
      }
      const g = this.geste(l, f.camp === gagne)
      let { x, z } = l
      if (l.modele === 'char') {
        F.char.mettre(x, y, z, l.lacet, l.teinte, 1, phase, l.marche, 0, chute)
        x += Math.sin(l.lacet) * CAISSE
        z += Math.cos(l.lacet) * CAISSE
        if (chute === 0) y += 0.42
        F[selonDistance('soldat', oeil, x, y, z)].mettre(x, y, z, l.lacet, l.teinte, 1, phase, 0, g, chute)
      } else F[selonDistance(l.modele, oeil, x, y, z)].mettre(x, y, z, l.lacet, l.teinte, k, phase, l.marche, g, chute)
      if (l.mort < 0) {
        if (f.camp === this.nous) {
          l.g.p[0] = x
          l.g.p[1] = y
          l.g.p[2] = z
          this.gens.set(f.id, l.g)
          if (!enseigne && l.creneau < 0 && !f.heros) {
            enseigne = f.id
            F.etendardT.mettre(x, y, z, l.lacet, NEUTRE, k, phase, l.marche, g)
          }
        } else if (!f.heros && l.haut === 0 && !this.porteurs[f.secteur ?? 0]) {
          this.porteurs[f.secteur ?? 0] = f.id
          F.etendardA.mettre(x, y, z, l.lacet, NEUTRE, k, phase, l.marche, g)
        }
      }
      if (n >= 3 && f.etat === 'siege' && f.camp === 'attaque' && l.sol < this.L.gue) F.fascine.mettre(x, this.L.gue + 0.16, z, l.lacet, NEUTRE)
    }
    for (const e of this.echelles) {
      e.age += dt
      // le pan tombe, l'échelle qui s'y appuyait part à la renverse
      if (b.secteurs.some((q) => q.breche && Math.abs(ecart(q.angle, e.a)) < 0.2)) e.chute += dt
      if (e.chute > 14) continue
      const r = this.pied(n, 0) - 0.18
      const h = this.L.ronde(n) + 1.15 - ECHELLE.haut
      const leve = e.chute > 0 ? Math.min(1, (e.chute / 1.2) ** 2) : Math.max(0, 1 - e.age / 1.1) ** 2
      const [x, z] = this.polaire(e.a, r - h * ECHELLE.pente)
      F.echelle.mettre(x, mix(h, Math.max(h, 0) + 0.05, leve) - lisse(10, 14, e.chute) * 0.6, z, Math.atan2(-Math.cos(e.a), -Math.sin(e.a)), NEUTRE, 1, 0, 0, 0, leve)
    }
  }

  /** l'affût, et les six hommes qui le poussent */
  private montrerBelier(l: Suivi, y: number, t: number): void {
    const F = this.o.files
    const mort = l.mort >= 0
    const c = Math.cos(l.lacet)
    const s = Math.sin(l.lacet)
    // l'affût brisé s'affaisse sur ses essieux
    const casse = mort ? Math.min(1, l.mort / 0.6) : 0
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
    F.belier.mettre(l.x, y - casse * 0.2, l.z, l.lacet, NEUTRE, 1, (l.foulee * 1.09 - t * 3) % TAU, 0, -2 - Math.max(0, l.coup), casse * 0.06)
    for (let i = 0; i < 6; i++) {
      const x = i % 2 ? 0.34 : -0.34
      const z = -0.8 - (i >> 1) * 0.75
      const u = mort ? borne((l.mort - i * 0.09) / 0.55, 0, 1) : 0
      const ph = (l.foulee + i * 1.9 - t * 7.5 * (0.4 + l.marche)) % TAU
      F.civil.mettre(l.x + c * x + s * z, y, l.z - s * x + c * z, l.lacet, l.f.camp === this.nous ? (i % 3 ? BLEU : OLIVE) : i % 3 ? BRUN : ROUGE, 0.98 + (i % 3) * 0.03, ph, l.marche, u > 0 ? 0 : COMBAT.POUSSER, u > 0 ? (i % 4) * 2 + u * u : 0)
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
      if (u >= 1) {
        if (q.vu === this.image_) continue // elle a touché ; on attend que le moteur l'oublie
        this.traits.delete(id)
        continue
      }
      this.poserFleche(fleche, q, u)
      if (q.age + dt >= q.dur) this.ficher(q)
    }
    const f = this.fichees
    for (let i = 0; i < f.length; i += 6) {
      if (f[i + 5] > 12) continue
      f[i + 5] += dt
      fleche.mettre(f[i], f[i + 1] - lisse(9, 12, f[i + 5]) * 0.7, f[i + 2], f[i + 3], NEUTRE, 1.25, 0, f[i + 4])
    }
  }
  /** d'où part le trait, et où il tombera : une flèche se plante près de l'homme, un peu au hasard */
  private decocher(b: BattleState, n: number, p: BattleState['projectiles'][number], now: number): Trait {
    let p0: V3 | null = null
    let k = 1.25
    for (const l of this.suivis.values())
      if (l.creneau >= 0 && Math.abs(l.f.x - p.x0) < 0.5 && Math.abs(l.f.y - 9 - p.y0) < 0.5 && l.mort < 0) {
        p0 = [l.x, l.y + 0.9, l.z]
        const [x, z] = this.L.versMonde(p.x1, p.y1 + 6)
        l.mire = Math.atan2(x - l.x, z - l.z)
        break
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
    const x1 = x + Math.cos(a) * e
    const z1 = z + Math.sin(a) * e
    const y1 = this.L.hauteur(x1, z1, n)
    const l = Math.hypot(x1 - p0[0], z1 - p0[2])
    return { vu: 0, age: Math.max(0, now - p.start) / 1000, dur: p.dur / 1000, p0, p1: [x1, y1, z1], fleche: Math.min(4.5, l * 0.11), k }
  }
  private poserFleche(F: File12, q: Trait, u: number): void {
    const { p0, p1 } = q
    const dx = p1[0] - p0[0]
    const dz = p1[2] - p0[2]
    const pente = p1[1] - p0[1] + q.fleche * 4 * (1 - 2 * u)
    F.mettre(p0[0] + dx * u, p0[1] + (p1[1] - p0[1]) * u + q.fleche * 4 * u * (1 - u), p0[2] + dz * u, Math.atan2(dx, dz), NEUTRE, q.k, 0, Math.atan2(pente, Math.hypot(dx, dz)))
  }
  private ficher(q: Trait): void {
    const dx = q.p1[0] - q.p0[0]
    const dz = q.p1[2] - q.p0[2]
    const pente = Math.atan2(q.p1[1] - q.p0[1] - q.fleche * 4, Math.hypot(dx, dz))
    this.fichees.set([q.p1[0], q.p1[1] - 0.09, q.p1[2], Math.atan2(dx, dz), borne(pente, -1.25, -0.45), 0], this.suivante * 6)
    this.suivante = (this.suivante + 1) % 90
  }

  private effets(b: BattleState, n: number, dt: number): void {
    const { gerbe, foudroyer } = this.o
    for (const e of b.effects) {
      if (this.vus.has(e.id)) continue
      this.vus.add(e.id)
      // le moteur écrit la hauteur de l'effet dans le « nord » de la carte : on la lui rend
      const [x, z] = this.L.versMonde(e.x, e.y + (e.type === 'impact' ? 8 : e.type === 'poussiere' ? 5 : 0))
      if (e.type === 'foudre' || (e.type === 'divin' && e.dieu === 'zeus')) foudroyer(x, z)
      else if (e.type === 'divin' || e.type === 'benediction' || e.type === 'heros') gerbe(x, 0.4, z, 34, [2.6, 1.8, 0.6], -1, 0.22, 2.2)
      // un ouvrage abattu au cœur du bourg porte le même nom qu'une brèche : le mur, lui, n'a rien
      else if (e.type === 'breche') this.rayonDe(x, z) > this.L.rayon * 0.9 && this.crouler(this.angleDe(x, z), n)
      else if (e.type === 'impact') {
        gerbe(x, 0.85, z, 4, ETINCELLE, -1, 0.035, 1.8)
        gerbe(x, 0.3, z, 1, TERRE, 1, 0.3, 0.6)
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
  ebouler(x: number, z: number, r: number, h: number): void {
    for (let i = 0; i < 26; i++) {
      const a = this.R() * TAU
      const d = Math.sqrt(this.R()) * r
      const v = 0.6 + this.R() * 1.8
      this.eclats.push({ x: x + Math.cos(a) * d, y: 0.4 + this.R() * h, z: z + Math.sin(a) * d, vx: Math.cos(a) * v, vy: this.R() * 1.8, vz: Math.sin(a) * v, lacet: this.R() * TAU, roule: this.R() * 0.4, k: (0.12 + this.R() * 0.3) * Math.min(1, 0.3 + h / 6), age: this.R() * 2 })
    }
    for (let i = 0; i < 12; i++) {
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
