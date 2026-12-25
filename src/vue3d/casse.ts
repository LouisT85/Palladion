import { BUILDING_IDS, BUILDINGS, hpAcropole, structureMax } from '../game/data'
import { RELEVEMENT_MS, relationEffective, type useGame } from '../game/store'
import type { BuildingId, Coup } from '../game/types'
import type { Decor } from './cite'
import { partager, relevement } from './cite/chantier'
import { abimer, appreter, etayer, palierDe, relever, RUINE, type Abime, type Palier, type Releve } from './cite/degats'
import { preparer, type Commande } from './cite/relais'
import type { Peril } from './effroi'
import { BRAISE, couver, entamer, PLATRE, tressaillir, type Souffle, type Torche } from './eclats'
import type { File12 } from './file'
import { embraser } from './flammes'
import type { Maillage } from './maillage'
import { borne } from './maths'
import type { Moteur } from './moteur'
import { Obstacles } from './obstacles'
import type { Regard } from './regard'
import { hauteur, LIEUX } from './terrain'
import type { Vies } from './vies'

type Etat = ReturnType<typeof useGame.getState>
type Edifice = Exclude<BuildingId, 'remparts'>
type Quad = [number, number, number, number]
type Lots = { murs: Maillage; toits: Maillage; bas: number; haut: number; faite: number }

const EDIFICES = BUILDING_IDS.filter((b): b is Edifice => b !== 'remparts')
/** ce qu'on accorde aux tailleurs dans une image, en millisecondes ; davantage quand une ruine se fait attendre */
const CREDIT = 2.2
const URGENT = 3.6
/** un dieu frappe à une heure que la partie connaît : on taille ses ruines avant qu'il ne lève la main */
const PRESAGE = 75_000
/** la durée d'une réparation, d'un palier au précédent */
const REPRISE = 3.6
/** la part de structure à regagner au-delà du seuil avant de se dire guéri : sans elle, un palier battrait */
const MARGE = 0.05
/** le cœur de la cité, tombé, ne se relève pas au premier point rendu */
const COEUR = 0.15
/** l'effondrement, en secondes, et l'instant où la poussière cache l'échange */
const AFFAISSEMENT = 2.1
const VOILE = 0.55
/** en pleine bataille, il craque et tremble avant de céder : c'est le temps de s'en écarter */
const CRAQUE = 0.7
/** combien de temps un incendie survit au dernier coup */
const BRULE = 16
/** l'ennemi vainqueur dans les rues, rien ne se relève ; il en sort en vingt secondes, puis l'épilogue le suit au loin deux minutes : on n'attend pas jusque-là */
const PATIENCE = 45
/** l'ennemi parti, les chantiers s'ouvrent l'un après l'autre */
const TOUR = 0.35
/** un nouvel assaut presse les bâtisseurs qu'on avait fait attendre */
const HATE = 2.5
type Etale = Generator<void | 'attend', void>

/**
 * Le niveau que l'œil doit reconnaître : celui d'avant l'effondrement, même à terre.
 * Un assaut le garde dans `niveauAvant` ; un dieu, lui, y inscrit le niveau déjà réduit.
 */
export function apparent(e: Etat['buildings'][BuildingId]): number {
  return e.ruine ? (e.niveauAvant !== undefined && e.niveauAvant > e.level ? e.niveauAvant : Math.min(4, e.level + 1)) : e.level
}
/**
 * Le palier où en est un édifice, sachant où il en était : on descend au seuil, on ne remonte qu'après l'avoir franchi pour de bon.
 * `vue` : ce que l'œil a vu perdre pendant l'assaut (voir vies.ts) ; le moteur, lui, a déjà compté la suite.
 */
export function palierVise(s: Pick<Etat, 'buildings' | 'defenses'>, b: Edifice, avant: Palier = 0, vue = 0): Palier {
  const e = s.buildings[b]
  // l'agora n'est jamais dite en ruine : le cœur à zéro, c'est la défaite
  if (e.ruine || (b === 'agora' && e.hp !== undefined && e.hp <= 0)) return vue > 1e-3 && avant !== RUINE ? (Math.max(avant, palierDe(vue)) as Palier) : RUINE
  const max = structureMax(b, e.level) + (b === 'agora' ? hpAcropole(s.defenses?.acropole ?? 0) : 0)
  if (!(max > 0) || e.hp === undefined) return 0
  const part = Math.max(vue, e.hp / max)
  if (avant === RUINE && b === 'agora' && part < COEUR) return RUINE
  const p = palierDe(part)
  const tenu = avant === RUINE ? (b === 'agora' ? 3 : 0) : avant
  return p >= tenu ? p : (Math.min(tenu, palierDe(part - MARGE)) as Palier)
}

interface Suivi {
  decor: Decor
  niveau: number
  releve: Releve | null
  /** les états déjà taillés, prêts à paraître */
  prets: Map<number, Abime>
  lots: Lots | null
  montre: Palier
  /** le palier voulu, dont dépend le suivant : voir `palierVise` */
  vise: Palier
  /** secondes écoulées depuis le début de l'effondrement, ou -1 */
  chute: number
  /** le relèvement est en cours, ses pièces sont en place */
  chantier: 0 | 1 | 2
  /** la part du relèvement déjà passée quand la ruine a fini de tomber */
  debut: number
  /** ce qu'on relève, si ce n'est pas l'ouvrage tombé : un dieu prend un niveau */
  futur: { n: number; d: Decor } | null
  /** l'échafaud, dressé d'avance */
  bois: Maillage | null
  /** le jeu relève aussitôt ; quand l'œil attend que l'ennemi soit parti, la part qu'il a vue, de 0 à 1, ou -1 */
  sursis: number
  /** l'arase d'une réparation, de 0 à 1, ou -1 : l'état neuf monte, l'ancien s'efface devant lui */
  reprise: number
  feu: number
  /** secondes depuis qu'il craque */
  craque: number
  secousse: number
  coup: number
  hp: number
  etais: Palier
}

export interface Prises extends Souffle {
  m: Moteur
  regard: Regard
  /** pendant un assaut, tout ce qui se défait suit la vie que l'on voit : `bat:forge` */
  vies?: Vies
  /** tout ce qui arrête le chef, chaque édifice dans l'état où on le voit */
  murs: () => Maillage[]
}

/**
 * Ce que les coups font aux édifices, tenu d'une image à l'autre : ce qu'on voit,
 * ce qui se prépare, ce qui tombe, ce qui brûle et ce qu'on relève.
 */
export class Casse {
  private suivis = new Map<Edifice, Suivi>()
  /** les ouvrages en train : un état qu'on attend passe devant ceux qu'on prépare, et chacun reprend où il en était */
  private etabli = new Map<string, Etale>()
  private relectures = new Map<Edifice, boolean>()
  private t = 0
  private neuve = 0
  /** secondes depuis le dernier assaut qu'on a vu */
  private paix = Infinity
  /** quand le dernier chantier retardé s'est ouvert */
  private depart = -9
  /** là où les torches sont tombées, et sur quoi */
  private torches = new Map<BuildingId, Torche[]>()
  private zones: { x: number; z: number; r: number }[] = []
  constructor(private o: Prises) {}

  /** un coup porte à l'écran ; rend l'édifice qui l'a reçu, sous le nom que lui donne sa vie */
  impact(sur: string, x: number, y: number, z: number, sorte: Coup['sorte'], s: Pick<Etat, 'buildings'>): string | null {
    if (sur.startsWith('pan:')) return null
    let b = sur.slice(4) as BuildingId
    if (!LIEUX[b]) {
      const loin = (e: BuildingId) => Math.hypot(LIEUX[e].x - x, LIEUX[e].z - z) - LIEUX[e].r
      // ce que le moteur a déjà abattu est encore debout pour l'œil : c'est bien lui que l'on frappe
      b = EDIFICES.filter((e) => apparent(s.buildings[e]) > 0 && this.palier(e) < RUINE).reduce<BuildingId>((a, e) => (loin(e) < loin(a) ? e : a), 'agora')
      if (loin(b) > 4) return null
    }
    const l = this.torches.get(b) ?? []
    if (this.palier(b) === RUINE) return `bat:${b}`
    const choc = entamer(this.o, l, true, x, y, z, sorte)
    const q = this.suivis.get(b as Edifice)
    if (q) q.secousse = Math.max(q.secousse, choc)
    if (l.length) this.torches.set(b, l)
    return `bat:${b}`
  }
  /** ce qu'il reste de sa hauteur pendant qu'il tremble : 1 au repos */
  tremble(b: BuildingId): number {
    const q = this.suivis.get(b as Edifice)
    return q ? tressaillir(q.secousse, this.t, LIEUX[b].h) : 1
  }
  /** ce qui craque et ce qui tombe : les soldats s'en écartent */
  dangers(): readonly { x: number; z: number; r: number }[] {
    return this.zones
  }

  /** l'état montré : 0 intact, 4 en ruine */
  palier(b: BuildingId): Palier {
    return this.suivis.get(b as Edifice)?.montre ?? 0
  }
  /** on n'y travaille plus : cela brûle, ou c'est à terre */
  deserte(b: BuildingId): boolean {
    const q = this.suivis.get(b as Edifice)
    return !!q && (q.vise === RUINE || (q.montre >= 2 && q.feu > 0.25))
  }
  /** la ruine est tombée, on est en train de la relever */
  releve(b: BuildingId): boolean {
    return !!this.suivis.get(b as Edifice)?.chantier
  }
  /** relevée dans les comptes, l'est-elle aussi à l'image ? */
  sursis(b: BuildingId): boolean {
    return (this.suivis.get(b as Edifice)?.sursis ?? -1) >= 0
  }
  /** l'échafaud dressé d'avance pour relever cette ruine */
  echafaud(b: BuildingId): Maillage | null {
    return this.suivis.get(b as Edifice)?.bois ?? null
  }
  /** l'ouvrage du niveau `n`, si on l'a déjà bâti pour le relever */
  futur(b: BuildingId, n: number): Decor | undefined {
    const f = this.suivis.get(b as Edifice)?.futur
    return f?.n === n ? f.d : undefined
  }
  /** les abords à éviter */
  perils(): Peril[] {
    const l: Peril[] = []
    for (const [b, q] of this.suivis) {
      const { x, z, r } = LIEUX[b]
      const tombe = q.vise === RUINE && !q.chantier && (q.montre !== RUINE || q.chute >= 0 || q.feu > 0.25)
      if (q.montre || tombe) l.push({ id: b, x, z, r, vif: tombe ? r + 2.5 : q.montre >= 2 && q.feu > 0.25 ? r * 0.8 + 1.5 : 0 })
    }
    return l
  }
  /** le maillage tel qu'on le voit */
  maillage(b: BuildingId, d: Decor): Maillage {
    const q = this.suivis.get(b as Edifice)
    return (q && q.montre > 0 && q.prets.get(q.montre)?.m) || d.m
  }

  /** un édifice vient d'être rebâti : tout ce qu'on savait de lui est caduc */
  oublier(b: BuildingId): void {
    if (b === 'remparts' || !this.suivis.delete(b)) return
    for (const k of this.etabli.keys()) if (k.startsWith(`${b}/`)) this.etabli.delete(k)
    this.relectures.delete(b)
    for (const k of ['ruine-', 'toit-', 'etais-', 'panse-']) this.o.m.poser(k + b, null)
  }

  accorder(s: Etat, decors: Partial<Record<BuildingId, Decor>>, dt: number, now: number, travaux: ReadonlySet<BuildingId>, occupee = false): void {
    const { m } = this.o
    this.t += dt
    this.neuve += dt
    const muet = this.neuve < 1.5
    const guerre = !!s.battle
    this.zones.length = 0
    for (const [b, l] of this.torches) {
      for (const e of l) e[3] += dt
      // une torche s'éteint avec l'assaut, ou sous les gravats
      if (this.palier(b) === RUINE || this.paix > 6) this.torches.delete(b)
    }
    this.paix = guerre ? 0 : this.paix + dt
    // la bataille ne se dit perdue qu'une image après s'être tue
    const tenu = !guerre && this.paix < (occupee ? PATIENCE : 0.4)
    const presage = (g: 'zeus' | 'poseidon') => !guerre && s.colere?.[g] > 0 && s.colere[g] - now < PRESAGE && relationEffective(s, g) <= -80
    const [zeus, poseidon] = [presage('zeus'), presage('poseidon')]
    let urgent = false
    const file: [cle: string, f: () => Etale][] = []
    const plustard: typeof file = []
    for (const b of EDIFICES) {
      const e = s.buildings[b]
      const d = decors[b]
      const n = apparent(e)
      // un chantier ordinaire a déjà remplacé l'ouvrage par le suivant
      if (!d || n <= 0 || travaux.has(b)) {
        this.oublier(b)
        continue
      }
      let q = this.suivis.get(b)
      const compte = palierVise(s, b, q?.vise, guerre ? this.o.vies?.vue(`bat:${b}`) : 0)
      // une ruine que le jeu a déjà relevée le reste à l'image jusqu'à la fin de son propre relèvement
      const vise = q && (q.sursis >= 0 || tenu) ? (Math.max(compte, q.vise) as Palier) : compte
      const menace = b !== 'agora' && e.level > 1 && !e.ruine && (zeus || (poseidon && b === 'port'))
      if (q && q.decor !== d) {
        this.oublier(b)
        q = undefined
      }
      if (!q) {
        if (!vise && !menace && !(guerre && s.battle!.breche)) continue
        q = { decor: d, niveau: n, releve: null, prets: new Map(), lots: null, montre: 0, vise, chute: -1, chantier: 0, debut: 0, futur: null, bois: null, sursis: -1, reprise: -1, feu: 0, craque: 0, secousse: 0, coup: vise && !muet ? this.t : -99, hp: e.hp ?? 0, etais: 0 }
        this.suivis.set(b, q)
      }
      q.vise = vise
      if (e.hp !== undefined && e.hp < q.hp) q.coup = this.t
      q.hp = e.hp ?? q.hp
      q.secousse = Math.max(0, q.secousse - dt * 3.2)
      // les flammes montent vite et meurent lentement
      const brule = q.montre >= 2 && this.t - q.coup < BRULE
      q.feu += ((brule ? 1 : 0) - q.feu) * (1 - Math.exp(-dt / (brule ? 0.9 : 5)))

      if (q.chute >= 0) this.tomber(b, q, dt)
      const pret = q.montre === RUINE && q.chute < 0
      if (tenu && b !== 'agora' && vise === RUINE && (e.targetLevel === undefined || !e.ruine ? e.level : e.targetLevel) === q.niveau) q.sursis = Math.max(0, q.sursis)
      // abattu une seconde fois : le jeu reprend la main
      if (guerre && e.ruine) q.sursis = -1
      const attendu = q.sursis >= 0
      if (attendu && !tenu && pret && q.lots && (q.sursis || this.t - this.depart > (guerre ? 0.1 : TOUR))) {
        if (!q.sursis) this.depart = this.t
        q.sursis += (dt * 1000 * (guerre ? HATE : 1)) / RELEVEMENT_MS
      }
      // le jeu n'a pas fini ses comptes : on l'attend, sinon l'ouvrage retomberait
      if (q.sursis >= 1) q.sursis = e.ruine ? 0.999 : -1
      const releve = !tenu && pret && (attendu ? q.sursis > 0 : !!e.ruine && e.targetLevel !== undefined && e.busyUntil !== undefined)
      // un nouveau coup interrompt la réparation, et la réparation attend son tour
      if (q.reprise >= 0) this.reprendre(b, q, vise > q.montre || releve ? 9 : dt)
      if (releve) {
        const but = attendu ? q.niveau : e.targetLevel!
        const duree = e.niveauAvant === but ? RELEVEMENT_MS : BUILDINGS[b].times[but - 1] * 1000
        this.redresser(b, q, but, attendu ? q.sursis : borne(1 - (e.busyUntil! - now) / duree, 0, 1), muet)
      } else if (q.chantier) {
        this.rendre(b, q)
        if (attendu) q.vise = palierVise(s, b)
      }
      else if (q.montre !== vise && q.chute < 0 && q.reprise < 0) {
        if (vise > q.montre ? q.prets.has(vise) : !vise || q.prets.has(vise)) {
          if (vise === RUINE && guerre && !muet && q.craque < CRAQUE) this.craquer(b, q, dt)
          else this.montrer(b, q, vise, muet)
        }
      }

      // la paix revenue, on étaie
      const etais = q.reprise >= 0 ? q.etais : !guerre && !tenu && !e.ruine && q.montre < RUINE && q.feu < 0.1 && q.releve ? q.montre : 0
      if (etais !== q.etais) {
        q.etais = etais
        const g = etais ? etayer(q.releve!, etais) : null
        m.poser(`etais-${b}`, g && g.n ? g : null)
      }

      // ce qu'il faut tailler maintenant, puis ce dont on aura besoin
      const tailler = (p: number, l: typeof file) => q.prets.has(p) || l.push([`${b}/${p}`, () => this.tailler(b, q, p as Palier)])
      if (q.vise && q.montre !== q.vise) tailler(q.vise, file)
      // le moteur l'a déjà abattu, l'œil pas encore : sa ruine doit être prête
      if (e.ruine && q.montre !== RUINE && q.vise !== RUINE) tailler(RUINE, file)
      urgent ||= vise === RUINE && !q.prets.has(RUINE)
      if (menace) tailler(RUINE, plustard)
      if (guerre && !e.ruine) {
        const frappe = this.t - q.coup < 20
        if (frappe) tailler(RUINE, plustard)
        for (let p = Math.max(vise, q.montre) + 1; p < RUINE; p++) if (frappe || p === 1) tailler(p, plustard)
      }
      if ((e.ruine || q.sursis >= 0) && !q.lots) (pret && !tenu ? file : plustard).push([`${b}/lots`, () => this.partir(b, q, (e.ruine ? e.targetLevel : undefined) ?? n, s.saison)])
      // on ne garde en mémoire que ce qui peut encore servir
      for (const p of q.prets.keys()) if (p !== q.montre && p !== q.vise && !(menace && p === RUINE) && (!guerre || p < q.montre)) q.prets.delete(p)
      if (!guerre && !menace && !q.vise && !q.montre && q.reprise < 0 && !this.relectures.has(b)) this.oublier(b)
    }
    for (const [b, entier] of this.relectures) file.push([`${b}/carte`, () => this.recarter(b, entier)])
    this.travailler([...file, ...plustard], muet ? 7 : urgent ? URGENT : CREDIT)
  }

  private travailler(file: [string, () => Etale][], ms: number): void {
    const fin = performance.now() + ms
    for (const [cle, f] of file) {
      let g = this.etabli.get(cle)
      if (!g) this.etabli.set(cle, (g = f()))
      let fini = false
      for (;;) {
        if (performance.now() >= fin) return
        const r = g.next()
        fini = !!r.done
        // ce qui attend l'apprenti laisse la place au suivant
        if (fini || r.value === 'attend') break
      }
      if (fini) this.etabli.delete(cle)
    }
  }
  private *tailler(b: Edifice, q: Suivi, p: Palier): Generator<void, void> {
    q.releve ??= yield* relever(b, q.decor, q.niveau)
    q.prets.set(p, yield* abimer(q.releve, p))
  }
  private *partir(b: Edifice, q: Suivi, n: number, saison: Etat['saison']): Etale {
    const c: Commande = yield* preparer(b, n, saison)
    q.bois = c.bois
    if (n !== q.niveau) q.futur = { n, d: c.decor }
    yield
    const { m } = q.futur?.d ?? q.decor
    if (!m.appret) yield* appreter(m)
    q.lots = yield* partager(m)
  }

  /** le chef bute sur ce qu'il voit ; `entier` : les soldats aussi doivent apprendre que la place a changé */
  private *recarter(b: Edifice, entier: boolean): Generator<void, void> {
    const o = this.o.regard.obstacles
    if (!o) return
    const l = LIEUX[b]
    const r = 13
    const poser = yield* o.relire([l.x - r, l.z - r, l.x + r, l.z + r], this.o.murs())
    // la carte a été refaite entre-temps : la nôtre ne vaut plus rien, on recommencera
    if (this.o.regard.obstacles !== o) return
    poser()
    if (entier) {
      this.o.regard.obstacles = o.copie()
      this.o.regard.arpenter()
    }
    if (this.relectures.get(b) === entier) this.relectures.delete(b)
    this.liberer()
  }
  /** les murs ont bougé autour du chef : il ne doit pas se retrouver enfermé */
  private liberer(): void {
    const { regard: r } = this.o
    if (!r.obstacles || r.perche || r.volee || r.trajet || r.guet) return
    const p = issue(r.obstacles, r.px, r.pz, r.py)
    if (p) r.placer(p[0], p[1], r.corps)
  }

  /** plus rien ne le tient : il tressaille, la poussière coule de ses plaies, et l'on recule */
  private craquer(b: Edifice, q: Suivi, dt: number): void {
    const l = LIEUX[b]
    q.craque += dt
    this.zones.push({ x: l.x, z: l.z, r: l.r + 1.8 })
    q.secousse = 0.5 + q.craque
    if (Math.floor(q.craque * 9) === Math.floor((q.craque - dt) * 9)) return
    const c = q.releve?.coups[Math.floor(this.t * 9) % Math.max(1, q.releve.coups.length)]
    if (!c) return
    this.o.gerbe(c.x, c.y, c.z, 3, PLATRE, 1, 0.5, 0.6)
    this.o.ebouler(c.x, c.z, 0.4, Math.max(0.6, c.y - hauteur(c.x, c.z)), false, 2)
  }
  private montrer(b: Edifice, q: Suivi, p: Palier, muet: boolean): void {
    const { m, gerbe, ebouler } = this.o
    const avant = q.montre
    q.montre = p
    q.craque = 0
    if (p < avant) {
      // on répare : ni éclats ni flammes, l'ouvrage remonte assise par assise
      const vieux = avant === RUINE ? `ruine-${b}` : b
      if (muet) m.poser(vieux, null)
      else m.renommer(vieux, `panse-${b}`)
      m.poser(b, p ? q.prets.get(p)!.m : q.decor.m)
      this.relectures.set(b, true)
      if (!muet) this.reprendre(b, q, 0)
      return
    }
    const a = q.prets.get(p)!
    this.relectures.set(b, p === RUINE)
    if (muet) {
      m.poser(p === RUINE ? `ruine-${b}` : b, a.m)
      if (p === RUINE) m.poser(b, null)
      return
    }
    q.coup = this.t
    if (p === RUINE) {
      q.chute = 0
      const l = LIEUX[b]
      ebouler(l.x, l.z, l.r * 0.6, q.releve!.haut)
      for (const [x, y, z, r] of a.impacts) gerbe(x, y * 0.7, z, 5, PLATRE, 1, 1 + r * 0.3, 2)
      return
    }
    m.poser(b, a.m)
    // on n'ouvre pas deux fois la même plaie : seuls les coups neufs, ou qui s'élargissent, crachent
    for (const [x, y, z, r] of a.impacts.slice(0, 6)) {
      gerbe(x, y, z, 3 + p, PLATRE, 1, 0.4 + r * 0.35, 1.2)
      ebouler(x, z, 0.3 + r * 0.4, Math.max(0.6, y - hauteur(x, z)))
      if (p >= 2) gerbe(x, y, z, 7, BRAISE, -1, 0.05, 2.2)
    }
  }

  /** la réparation gagne en hauteur ; au-delà de sa durée, elle est finie */
  private reprendre(b: Edifice, q: Suivi, dt: number): void {
    const { m, gerbe } = this.o
    q.reprise = Math.max(0, q.reprise) + dt / REPRISE
    const [neuf, vieux] = [m.objet(b), m.objet(`panse-${b}`)]
    if (q.reprise >= 1 || !neuf || !vieux) {
      q.reprise = -1
      if (neuf) neuf.coupe = 1e4
      m.poser(`panse-${b}`, null)
      return
    }
    const l = LIEUX[b]
    const bas = Math.max(0, hauteur(l.x, l.z)) - 0.15
    const y = bas + (Math.max(neuf.boite[4], vieux.boite[4]) - bas + 0.1) * q.reprise ** 1.4
    neuf.coupe = y
    vieux.chute = -(50 + y)
    vieux.survol = neuf.survol
    if (Math.floor(this.t * 6) !== Math.floor((this.t - dt) * 6)) {
      const a = this.t * 5
      gerbe(l.x + Math.cos(a) * l.r * 0.45, y, l.z + Math.sin(a) * l.r * 0.45, 1, PLATRE, 1, 0.35, 0.5)
    }
  }

  private tomber(b: Edifice, q: Suivi, dt: number): void {
    const { m, gerbe } = this.o
    const avant = q.chute
    q.chute += dt
    const o = m.objet(b)
    if (o) o.chute = q.chute
    const l = LIEUX[b]
    this.zones.push({ x: l.x, z: l.z, r: l.r + 1.8 })
    // la poussière sort par le pied, de tous les côtés à la fois
    if (Math.floor(avant * 14) !== Math.floor(q.chute * 14) && q.chute < 1.3) {
      const k = Math.floor(q.chute * 14)
      for (let i = 0; i < 3; i++) {
        const a = k * 2.4 + i * 2.1
        const r = l.r * (0.35 + ((k * 0.37 + i * 0.29) % 0.4))
        gerbe(l.x + Math.cos(a) * r, hauteur(l.x, l.z) + 0.4, l.z + Math.sin(a) * r, 4, PLATRE, 1, 1.5, 2.4)
      }
    }
    if (avant < VOILE && q.chute >= VOILE) m.poser(`ruine-${b}`, q.prets.get(RUINE)!.m)
    if (q.chute >= AFFAISSEMENT) {
      m.poser(b, null)
      q.chute = -1
    }
  }

  /** les murs remontent de terre et la ruine s'efface devant eux, puis la couverture se referme de l'égout au faîte */
  private redresser(b: Edifice, q: Suivi, but: number, part: number, muet: boolean): void {
    const { m, gerbe } = this.o
    if (!q.lots || but !== (q.futur?.n ?? q.niveau)) return
    const l = LIEUX[b]
    if (!q.chantier) {
      q.chantier = 1
      // la chute a pris sur le temps du relèvement : il part de zéro quand même, et va plus vite
      q.debut = muet ? 0 : Math.min(0.9, part)
      m.poser(b, q.lots.murs)
      for (let i = 0; i < 7; i++) gerbe(l.x + Math.cos(i * 0.9) * l.r * 0.5, 0.5, l.z + Math.sin(i * 0.9) * l.r * 0.5, 3, PLATRE, 1, 1.1, 1.2)
    }
    const p = (part - q.debut) / (1 - q.debut)
    if (q.chantier === 1 && p > 0.45) {
      q.chantier = 2
      m.poser(`toit-${b}`, q.lots.toits)
    }
    const r = relevement(p, q.lots, Math.max(0, hauteur(l.x, l.z)))
    const [murs, toits, ruine] = [m.objet(b), m.objet(`toit-${b}`), m.objet(`ruine-${b}`)]
    if (murs) murs.coupe = r.murs
    if (toits) toits.coupe = r.toits
    if (ruine) {
      ruine.chute = -(50 + r.murs)
      if (r.murs > ruine.boite[4]) m.poser(`ruine-${b}`, null)
    }
    // l'échafaud se dresse avec les premiers rangs et se démonte sous la dernière tuile
    const bois = m.objet(`echafaud-${b}`)
    if (bois) bois.coupe = bois.boite[1] + (bois.boite[4] - bois.boite[1] + 0.1) * Math.min(1, p / 0.14, (1 - p) / 0.07)
    // un peu de plâtre vole à hauteur de l'assise en cours
    if (r.murs < 1e3 && Math.floor(this.t * 5) !== Math.floor((this.t - 0.016) * 5)) {
      const a = this.t * 7
      gerbe(l.x + Math.cos(a) * l.r * 0.45, r.murs, l.z + Math.sin(a) * l.r * 0.45, 1, PLATRE, 1, 0.35, 0.5)
    }
  }

  /** l'ouvrage est de nouveau intact */
  private rendre(b: Edifice, q: Suivi): void {
    q.montre = 0
    q.chantier = 0
    q.feu = 0
    q.lots = q.futur = q.bois = null
    this.o.m.poser(b, q.decor.m)
    for (const k of ['ruine-', 'toit-']) this.o.m.poser(k + b, null)
    this.relectures.set(b, true)
  }

  /** foyers et panaches de l'édifice, l'incendie compris ; au-delà de 2, une fumée noire */
  lumieres(b: BuildingId, d: Decor): Quad[] {
    const q = this.suivis.get(b as Edifice)
    const a = q?.montre ? q.prets.get(q.montre) : undefined
    if (!q || !a) return d.feux
    return q.feu < 0.05 ? a.feux : [...a.feux, ...a.foyers.map(([x, y, z, h]): Quad => [x, y + h * 0.5, z, (1.4 + h * 1.5) * q.feu])]
  }
  fumees(b: BuildingId, d: Decor): Quad[] {
    const q = this.suivis.get(b as Edifice)
    const a = q?.montre ? q.prets.get(q.montre) : undefined
    if (!q || !a) return d.fumees
    if (q.chantier) return []
    const nb = q.montre === 2 ? 1 : 2
    // une ruine fume encore longtemps après les flammes
    const noire = a.foyers.slice(0, nb).map(([x, y, z, h]): Quad => [x, y + h * 0.7, z, q.feu > 0.15 ? (q.feu > 0.6 && y === a.foyers[0][1] ? 4.5 : 2.01 + q.feu * (0.3 + h * 0.4)) : q.montre === RUINE ? 0.7 : 0])
    return [...a.fumees, ...noire.filter((f) => f[3] > 0)]
  }
  /** les flammes, une par foyer */
  image(brasier: File12): void {
    for (const l of this.torches.values()) embraser(brasier, couver(l), 1, this.t)
    for (const q of this.suivis.values()) {
      const a = q.montre ? q.prets.get(q.montre) : undefined
      if (!a || q.feu < 0.04 || q.chantier || q.reprise >= 0 || (q.chute >= 0 && q.chute < VOILE)) continue
      embraser(brasier, a.foyers, q.feu, this.t)
    }
  }
}

/** le point libre le plus proche d'où l'on peut s'éloigner, ou null si l'on est déjà bien */
export function issue(o: Obstacles, x: number, z: number, y: number): [number, number] | null {
  const P = 0.25
  /** peut-on s'éloigner de sept unités à partir d'ici ? */
  const ouvert = (x0: number, z0: number, y0: number): boolean => {
    const R = 28
    const L = R * 2 + 1
    const vu = new Uint8Array(L * L)
    const h = new Float32Array(L * L)
    const file = [R * L + R]
    vu[file[0]] = 1
    h[file[0]] = y0
    for (const c of file) {
      const [i, j] = [(c % L) - R, Math.floor(c / L) - R]
      if (Math.max(Math.abs(i), Math.abs(j)) >= R - 1) return true
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (j + b + R) * L + i + a + R
        if (vu[k]) continue
        const [u, v] = [x0 + (i + a) * P, z0 + (j + b) * P]
        if (!o.libre(u, v, h[c])) continue
        vu[k] = 1
        h[k] = Math.max(o.sol(u, v, h[c]), Math.max(0, hauteur(u, v)))
        file.push(k)
      }
    }
    return false
  }
  if (o.libre(x, z, y) && ouvert(x, z, y)) return null
  for (let r = 0.5; r < 14; r += 0.5)
    for (let i = 0, n = Math.ceil(r * 5); i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const [u, v] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      const sol = Math.max(0, hauteur(u, v))
      if (o.libre(u, v, sol) && ouvert(u, v, sol)) return [u, v]
    }
  return null
}
