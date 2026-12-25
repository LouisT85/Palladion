import { Traine } from './traine'
import { alea } from '../components/map/alea'
import { BUILDING_IDS, BUILDINGS, DAY_MS, hpAcropole, structureMax } from '../game/data'
import { assainirAllure, type Allure } from '../game/allure'
import { AGE_ADULTE, AGE_ANCIEN, ageDe } from '../game/lignees'
import { HERO_IDS, HEROS } from '../game/heros'
import { jourDe, murMax, useGame } from '../game/store'
import type { BuildingId, Fighter, UnitId } from '../game/types'
import { phaseJour } from '../components/map/Terrain'
import { ambianceDe } from './ambiance'
import { herbeDeButte } from './cite/metiers'
import { aFlot, animerRivage, arpenter, assise, batir, echafauder, enMer, ouvriers, palier, PIECES, piqueter, plantes, RELAIS, RONDE, TREUIL, type Decor } from './cite'
import { animerAtelier, MODELES_ATELIER } from './cite/metiers'
import { tracer, type Enceinte } from './cite/murs'
import { dansCiterne, degager, elever, VANTAUX, paysCreuse, percerTerrain, PIECES_DEFENSE, vantauxDe } from './cite/ouvrages'
import { Pans } from './cite/pans'
import { border } from './abords'
import { CARREAUX, daller, passages, seuils } from './rues'
import { FLAMME_FANAL, Haies, type Point } from './voirie'
import { Defense } from './defense'
import { mouette, mouton } from './cite/betes'
import { echafauderRemparts, poursuivre, preparer } from './cite/relais'
import { BETES, Betail, rangDe, souches, vivrePeuAPeu, type Vie } from './cite/vie'
import { Atelier } from './cite/commun'
import { Finitions } from './cite/finitions'
import { Maillage } from './maillage'
import { seRanger, Saluts } from './egards'
import { LEGENDE } from './etiquettes'
import { hex, MAT } from './maillage'
import { borne, inverse, projeter, type V3 } from './maths'
import { Barres } from './barres'
import { Bataille, BLEU } from './bataille'
import { apparent, Casse } from './casse'
import { Effroi } from './effroi'
import { garde } from './armurerie'
import { MODELES, selonDistance } from './engins'
import { Dosage, tailler } from './dosage'
import { lireManette } from './manette'
import { Divin } from './divin'
import { exercer, rangsDExercice } from './exercice'
import { dansLeCadre, monter, PAS_DE_RONDE, type Logis } from './releve'
import { Allees, Battant, PIECES_SEUIL, porteCaserne, portesMaisons, taillerSeuil, type Porte } from './seuils'
import { File12 } from './file'
import { habitant, quiPorte, signer, troupe } from './individus'
import { greve } from './greve'
import { Moteur, type Ambiance, type Camera, type Particule } from './moteur'
import type { Cible } from './paroles'
import { enPaix, OEUVRE, PAR_RADIAN } from './animation'
import { cadence, foulee, modelerOutil, OUTILS, poseDe, type Tache } from './travail'
import { Obstacles } from './obstacles'
import { Ouverture, PATIENCE } from './ouverture'
import { assautRetenu } from './doigts'
import { replier, Vigie } from './vigie'
import { auMur, promener, Regard, VUES_TYPES, type But } from './regard'
import { Cadreur, Relief } from './suivi'
import { Vies } from './vies'
import * as B from './plantes'
import * as G from './personnages'
import * as T from './terrain'
import * as L from './lointains'
import { dessinerSolPeuAPeu } from './fresque'

const TAU = Math.PI * 2
const PARLER = 20 + OEUVRE.PARLER
/** une lampe à huile dans sa cage : de quoi voir où l'on met le pied, pas plus */
const ECLAT_FANAL = 1.9
/** passé cette distance, le chant d'une dalle ne se voit plus */
const DALLE_LOIN = 24

type Etat = ReturnType<typeof useGame.getState>
type Decors = Partial<Record<BuildingId, Decor>>

interface Passant {
  /** l'habitant que voici : chaque passant est quelqu'un */
  id: string
  route: [number, number][]
  i: number
  sens: 1 | -1
  x: number
  z: number
  dec: number
  v: number
  lacet: number
  pause: number
  /** où il s'arrête, au bout de la rue : chacun sa place */
  ex: number
  ez: number
}

const TUNIQUES = ['#c2ad86', '#97503c', '#5a7488', '#b08f4a', '#6f7a54', '#cfc4aa', '#7a5a68', '#8f6a4a'].map((c) => hex(c).map((v) => v / 255))
/** la garde des tours, et celle du chemin de ronde : chacun la même mine à chaque image */
const VIGIES = troupe(BLEU, 16, 0.11)
const RONDIERS = troupe(BLEU, 48, 0.31)
// la rue de la forge s'arrête avant l'atelier, celle du temple au pied des marches : les badauds n'en bouchent pas l'entrée
const VILLE = T.ROUTES.slice(1, 6).map((r, i) => (i === 2 ? [...r.slice(0, -1), [11.4, -10] as [number, number]] : i === 3 ? [[-3.3, -3.15] as [number, number], ...r.slice(1, -1)] : i === 4 ? [...r.slice(0, -1), [0.2, 19.2] as [number, number]] : r)).concat([T.ROUTES[0].slice(3)])

/** un anneau et quatre pointes : « c'est ici que l'on va » */
function repere(): Maillage {
  const m = new Maillage(3)
  const or = hex('#d9a93c')
  m.tour(0, 0, 0, [[0.4, 0], [0.4, 0.05], [0.48, 0.05], [0.48, 0]], 28, MAT.BRONZE, or)
  for (let i = 0; i < 4; i++) m.dans(0, 0, 0, (i * Math.PI) / 2, () => m.quad([-0.11, 0.04, 0.78], [0.11, 0.04, 0.78], [0.02, 0.04, 0.55], [-0.02, 0.04, 0.55], MAT.BRONZE, or))
  return m
}

/** les noms des jauges, écrits une fois : on ne les recompose pas à chaque image */
const PAN = ['pan:0', 'pan:1', 'pan:2', 'pan:3']
const BAT = Object.fromEntries(BUILDING_IDS.map((b) => [b, `bat:${b}`])) as Record<BuildingId, string>
const TEINTES = Object.fromEntries(BUILDING_IDS.map((b) => [b, hex(LEGENDE[b].couleur).map((v) => v / 255)])) as Record<BuildingId, number[]>

export class Scene3D {
  readonly m: Moteur
  readonly regard = new Regard()
  /** l'enceinte, refaite tranche par tranche, et ceux qui la défendent */
  private pans = new Pans((k, m) => this.divin.remplacer(k, m), (k) => this.m.objet(k))
  private defense!: Defense
  /** l'acropole et la citerne */
  private ouvrages: Decor[] = []
  /** la ville sans elles : on les y pose sans tout relire */
  private nus: Obstacles | null = null
  private bases: Maillage[] = []
  /** l'acropole et la citerne en train de s'élever, et combien de fois elles l'ont fait */
  private elevation: ReturnType<typeof elever> | null = null
  private eleves = 0
  private descente = false
  /** les plantes telles qu'elles viennent, avant que la citerne n'en arrache */
  private semis: Record<string, Float32Array> = {}
  private plat = this.regard.pays
  private creuse: Regard['pays'] | null = null
  readonly relief = new Relief()
  readonly cadreur = new Cadreur(this.relief)
  /** le chef à son poste pendant l'assaut, et ce que l'on voit de là */
  readonly vigie = new Vigie(this.regard)
  /** heure imposée par le joueur, ou null pour suivre celle du jeu */
  heure: number | null = null
  /** durée moyenne d'une image, en millisecondes */
  readonly dosage: Dosage
  get duree(): number {
    return this.dosage.duree
  }
  private decors: Decors = {}
  private finitions: Finitions
  /** les voisins, leurs jardins et leurs bêtes : voir cite/vie.ts */
  private vie: Vie | null = null
  private betail: Betail | null = null
  private troncs: Maillage | null = null
  /** les flammes des lampes du chemin */
  private fanaux: [number, number, number, number][] = []
  private cles: Record<string, string> = {}
  private files: Record<string, File12> = {}
  private passants: Passant[] = []
  private volants: (Particule & { vx: number; vy: number; vz: number; vie: number; max: number; a0: number; grossit: number })[] = []
  private pousse: Record<string, number> = {}
  private R = alea(5)
  private t = 0
  private dernier = 0
  private horloge = { tic: 0, a: 0 }
  private debit: Record<string, number> = {}
  private enBataille = false
  private amb!: Ambiance
  private cam!: Camera
  survol: BuildingId | null = null
  /** l'apparence qu'on essaie dans l'écran de création, avant de la garder */
  essai: Allure | null = null
  private teinteChef = [1, 1, 1]
  private bataille!: Bataille
  /** ce que les coups font aux édifices */
  private casse!: Casse
  private effroi = new Effroi()
  /** les dieux à l'œuvre : voir divin.ts */
  readonly divin: Divin
  /** à portée de voix ou de main */
  proche: Cible | null = null
  /** avec qui l'on parle : il s'arrête et se tourne vers nous */
  parle: string | null = null
  /** où se tient chacun en ce moment */
  readonly gens = new Map<string, V3>()
  private preux = new Map<string, V3>()
  /** la garnison, ou les combattants pendant l'assaut */
  readonly soldats = new Map<string, { p: V3; unite: UnitId; heros?: (typeof HERO_IDS)[number] }>()
  /** vrai dès que les shaders sont compilés : rien ne se dessine avant */
  pret = false

  constructor(canvas: HTMLCanvasElement) {
    this.m = new Moteur(canvas)
    this.dosage = new Dosage(this.m)
    this.finitions = new Finitions(this.m)
    this.regard.relief = this.relief
    this.regard.prise = () => {
      this.cadreur.lacher()
      this.vigie.lacher()
    }
    this.m.grouper('repere', repere(), false)
    this.files.repere = new File12()
    // chaque habitant est taillé deux fois : de près, et pour la foule au loin
    for (const g of G.GENRES) {
      this.m.grouper(g, G.incarner(G.avecFinesse(1, () => G.personnage(g))))
      this.m.grouper(`${g}~`, G.incarner(G.avecFinesse(0, () => G.personnage(g))))
    }
    for (const [k, f, ombre] of MODELES) this.m.grouper(k, f(), ombre)
    for (const [k, f] of MODELES_ATELIER) this.m.grouper(k, f())
    this.m.grouper('mouton', mouton())
    for (const [k, f, ombre] of BETES) this.m.grouper(k, f(), ombre)
    this.m.grouper('mouette', mouette(), false)
    for (const [k, f] of PIECES) this.m.grouper(k, f())
    const feu = new Atelier(new Maillage(3))
    feu.flamme(0, 0, 0, 1, 0)
    this.m.grouper('brasier', feu.m, false)
    this.files.brasier = new File12()
    this.m.grouper('rocher', B.rocher())
    this.m.grouper('touffe', B.touffe(), false, undefined, [0, 28])
    this.m.grouper('touffe~', B.touffe(true), false, undefined, [28, 1e9])
    border(this.m)
    greve(this.m)
    for (const o of OUTILS) this.m.grouper(`o-${o}`, G.incarner(modelerOutil(o)))
    for (const k of ['chef', ...OUTILS.map((o) => `o-${o}`), ...G.GENRES.flatMap((g) => [g, `${g}~`]), ...MODELES.map(([k]) => k), ...MODELES_ATELIER.map(([k]) => k), ...BETES.map(([k]) => k), 'mouton', 'mouette', ...PIECES.map(([k]) => k)]) this.files[k] = new File12()
    for (const [k, f, ombre] of PIECES_DEFENSE) this.m.grouper(k, f(), ombre)
    for (const k of [...PIECES_DEFENSE.map(([k]) => k), ...VANTAUX, 'd-poterne', ...PIECES_SEUIL]) this.files[k] = new File12()
    this.m.poserEau('mer', ...T.maillerMer())
    this.m.poserEau('fleuve', ...L.maillerFleuve())
    this.defense = new Defense({ files: this.files, gerbe: (...a) => this.gerbe(...a), oeil: () => this.cam?.oeil ?? null })
    this.divin = new Divin(this.m)
    this.divin.installer({ rayon: T.R_MUR, hauteur: (x, z) => T.hauteur(x, z, this.regard.douve), versMonde: T.versMonde })
    this.bataille = new Bataille({ files: this.files, defense: this.defense, divin: this.divin, foudroyer: (x, z) => this.foudroyer(x, z), gerbe: (...a) => this.gerbe(...a), temps: () => this.t, chef: () => (this.regard.mode === 'pied' ? this.regard : null), parle: () => this.parle, obstacles: () => this.regard.obstacles, oeil: () => this.cam?.oeil ?? null, logis: () => this.logis(), cadre: (x, y, z) => dansLeCadre(this.cam ?? null, x, y, z),
      perils: () => this.casse.dangers(), impact: (sur, x, y, z, sorte, part) => this.vies.porter(this.casse.impact(sur, x, y, z, sorte, useGame.getState()) ?? sur, part || 1) })
    this.barres = this.m.barres = new Barres(this.m.gl, { vivants: () => this.bataille.vivants(), vies: this.bataille.vies, viesOuvrages: this.vies, qui: (id) => this.bataille.qui(id) })
    this.casse = new Casse({ m: this.m, regard: this.regard, gerbe: (...a) => this.gerbe(...a), ebouler: (...a) => this.bataille.ebouler(...a), murs: () => this.murs(useGame.getState()), vies: this.vies })
  }

  /** ne refait que ce qui a changé : un domaine, l'enceinte, le sol ou les plantes */
  /**
   * Met la cité au goût de la partie. Rien de neuf : c'est fait dans l'image. Une saison qui tourne, un
   * édifice qui s'achève : quelques millisecondes par image, et la suite à la prochaine, sans quoi tout se figeait.
   */
  private accorder(s: Etat, dt: number, now: number): void {
    this.retard += dt
    if (!this.pose) {
      this.pose = this.poser(s, this.retard, now)
      this.retard = 0
    }
    const fin = performance.now() + 5
    do {
      const q = this.pose.next()
      if (q.done) this.pose = null
      // le plan de l'édifice se dessine sur un autre fil
      else if (q.value === 'attend') return
    } while (this.pose && performance.now() < fin)
  }
  private pose: Generator<void | 'attend', void> | null = null
  private retard = 0
  /** les plans des édifices, chacun pour un niveau : le chantier qui avance n'en redessine pas un à chaque assise */
  private plans = new Map<BuildingId, { cle: string; d: Decor; bois?: Maillage }>()
  private *dresserPlan(b: Exclude<BuildingId, 'remparts'>, n: number, saison: Etat['saison']): Generator<void | 'attend', Decor> {
    const cle = `${n}/${b === 'ferme' ? saison : ''}`
    const p = this.plans.get(b)
    if (p?.cle === cle) return p.d
    const su = this.casse.futur(b, n)
    const { decor: d, bois } = su ? { decor: su, bois: undefined } : this.pret && n > 0 ? yield* preparer(b, n, saison) : { decor: batir(b, n, saison), bois: undefined }
    this.plans.set(b, { cle, d, bois })
    return d
  }

  /** la première pose, une dizaine de millisecondes par image pendant que la carte compile */
  private chantier?: Generator<void | 'attend', void>
  private dresser(): boolean {
    const s = useGame.getState()
    // une pose entamée va toujours à son terme : ses clés disent déjà le travail fait.
    // Une fois finie, on repasse : la partie a pu avancer pendant que la carte compilait
    this.chantier ??= this.poser(s, 0.016, s.lastSeen)
    // dix millisecondes par image laissent la page respirer ; mais quand la carte compile, les images s'espacent,
    // et l'on travaille alors les deux tiers du temps qu'elles laissent, au lieu d'attendre les bras croisés
    const t = performance.now()
    const fin = t + Math.min(70, Math.max(10, (t - this.passage) * 0.66))
    this.passage = t
    while (this.chantier && performance.now() < fin) if (this.chantier.next().done) this.chantier = undefined
    return !this.chantier
  }
  private passage = 0
  private plan: T.PlanSol | null = null
  /** relit la ville, puis y dresse l'acropole et la citerne */
  private *lever(n: number, payes: Parameters<typeof elever>[1]): ReturnType<typeof elever> {
    this.nus ??= yield* Obstacles.dresser(this.bases)
    return yield* elever(n, payes, this.nus)
  }

  private *poser(s: Etat, dt: number, now: number): Generator<void | 'attend', void> {
    const change = (k: string, v: string): boolean => {
      if (this.cles[k] === v) return false
      this.cles[k] = v
      return true
    }
    const premier = !this.pret
    const niv = Object.fromEntries(BUILDING_IDS.map((b) => [b, apparent(s.buildings[b])])) as Record<BuildingId, number>
    const douve = niv.remparts >= 3
    this.regard.douve = douve
    this.regard.mur = niv.remparts > 0
    const creuse = niv.remparts >= 2 && !!s.defenses?.citerne
    this.regard.pays = creuse ? (this.creuse ??= paysCreuse(this.regard)) : this.plat
    // on n'ouvre le sol qu'une fois l'escalier bâti dessous
    const perce = creuse && (premier || this.descente)
    const rues = T.voirie(niv)
    if (change('douve', `${douve}/${perce}/${rues.cle}`)) {
      const sol = yield* T.maillerTerrainPeuAPeu(douve, rues)
      this.m.poser('terrain', perce ? percerTerrain(sol) : sol)
      if (douve) this.m.poserEau('douve', ...T.maillerDouve())
      else this.m.poserEau('douve', null)
    }
    yield
    // l'horizon et sa campagne ne dépendent de rien : on les dresse une fois
    if (change('horizon', '')) {
      let i = 0
      for (const m of L.maillerHorizon()) {
        if (m) this.m.poser(`horizon${i++}`, m)
        if (!m || i % 3 === 0) yield
      }
      for (const [k, m] of Object.entries(L.batirCampagne())) this.m.poser(k, m)
      yield
    }
    // ce qui habite entre les édifices grandit avec la cité tout entière
    if (change('vie', `${rangDe(niv)}/${s.saison}`)) {
      const vie = (this.vie = yield* vivrePeuAPeu(niv, s.saison))
      yield
      this.betail = new Betail(vie.betes)
      this.m.poser('vie', vie.dur.m)
      this.m.poser('jardins', vie.tendre.n ? vie.tendre : null)
    }
    yield
    if (change('sol', JSON.stringify([niv, s.saison]))) {
      const sol = this.pret ? yield* dessinerSolPeuAPeu(niv) : T.dessinerSol(niv)
      yield
      if (sol !== this.plan) this.m.poserSol((this.plan = sol).px, T.SOL_PX)
      if (change('saison', s.saison)) {
        this.m.grouper('ble', B.moisson(s.saison), false, undefined, [0, 26])
        this.m.grouper('ble~', B.moisson(s.saison, true), true, undefined, [26, 1e9])
        for (const e of B.ESSENCES) {
          for (const [k, m, bande] of B.modeler(e, s.saison)) {
            this.m.grouper(k, m, true, undefined, bande)
            yield
          }
          // ceux des coteaux ne portent pas d'ombre : la leur est peinte à leur pied
          const loin = L.LOINTAINS.find((f) => f === e)
          if (loin) this.m.grouper(L.nomLoin(loin), L.arbreLoin(loin, s.saison), false, undefined, [0, L.PORTEE_ARBRE])
        }
      }
      const venus = yield* B.semerPeuAPeu(niv, s.saison, sol, this.vie?.plantes)
      if (niv.carriere > 0) {
        yield
        const [plaine, butte] = [venus.touffe, herbeDeButte(niv.carriere)]
        venus.touffe = new Float32Array(plaine.length + butte.length)
        venus.touffe.set(plaine)
        venus.touffe.set(butte, plaine.length)
      }
      yield
      // au-delà de la plaine, on fait place aux champs et l'on plante ce que des mains ont planté
      const v = yield* L.reboiserPeuAPeu(venus)
      this.semis = v.semis
      for (const e of L.LOINTAINS) {
        this.m.repartir(L.nomLoin(e), v.loin[e], v.loin[e].length / 12, true)
        yield
      }
      this.m.poserPays(L.peindrePays(v.pieds))
    }
    yield
    if (change('semis', `${this.cles.sol}/${creuse}`)) {
      const semis = creuse ? degager(this.semis) : this.semis
      for (const [e, l] of Object.entries(semis)) {
        for (const [k, v] of B.partager(e, l)) this.m.repartir(k, v, v.length / 12, true)
        yield
      }
      this.troncs = souches(semis)
      yield
      this.relief.planter(semis)
      this.regard.haies = new Haies(semis, this.regard.haies?.chute ?? (s.battle ? 1 : 0))
      this.barrer()
      const f = semis.fanal ?? []
      this.fanaux = []
      for (let i = 0; i < f.length; i += 12) this.fanaux.push([f[i] + Math.cos(f[i + 3]) * FLAMME_FANAL[0], f[i + 1] + FLAMME_FANAL[1], f[i + 2] - Math.sin(f[i + 3]) * FLAMME_FANAL[0], ECLAT_FANAL])
    }
    // les places se dallent pierre à pierre, sauf là où un bassin, un temple, un escalier les remplacent
    if (change('dalles', `${rues.cle}/${niv.agora >= 4}/${creuse}`)) {
      const [lt, ct, st] = [T.LIEUX.temple, Math.cos(T.LIEUX.temple.lacet), Math.sin(T.LIEUX.temple.lacet)]
      const auTemple = ([x, z]: Point) => Math.abs((x - lt.x) * ct - (z - lt.z) * st) < 4.4 && Math.abs((x - lt.x) * st + (z - lt.z) * ct) < 6.2
      const l = yield* daller(rues, (p) => (niv.agora >= 4 && p.every(([x, z]) => Math.hypot(x + 1, z - 1.6) < 2.1)) || p.every(auTemple) || (creuse && p.some(([x, z]) => dansCiterne(x, z))), passages(rues, T.ROUTES as Point[][]))
      for (let i = 0; i < CARREAUX; i++) {
        yield
        const d = l[i] && new Float32Array([l[i].x, 0, l[i].z, 0, 1, 1, 1, 1, 1, 1, 0, 0])
        for (const [k, m, bande] of [[`dalles${i}`, l[i]?.pres, [0, DALLE_LOIN]], [`dalles${i}~`, l[i]?.loin, [DALLE_LOIN, 1e9]]] as const) {
          if (m) this.m.grouper(k, m, false, undefined, [...bande])
          this.m.repartir(k, d ?? new Float32Array(0), d ? 1 : 0, true)
        }
      }
    }
    for (const b of BUILDING_IDS) {
      yield
      const e = s.buildings[b]
      // relevé dans les comptes, encore à terre sous nos yeux : l'ennemi n'est pas parti, voir casse.ts
      const ruine = !!e.ruine || this.casse.sursis(b)
      const chantier = e.targetLevel !== undefined && e.busyUntil !== undefined
      if (b === 'remparts') {
        const br = s.battle ? s.battle.secteurs.filter((q) => q.breche).map((q) => q.angle) : s.brechesMur
        // ce que le mur a encaissé se lit sur la pierre, par douzièmes : seule la tranche touchée se refait
        const part = (hp: number, max: number) => (max > 0 ? borne(Math.round((1 - hp / max) * 12) / 12, 0, 1) : 0)
        const usure = s.battle ? s.battle.secteurs.map((q, i): [number, number, number] => [q.angle, 0.75, part(this.vies.vue(`pan:${i}`), 1)]) : [[0, 9, part(s.wallHp, murMax(s))] as [number, number, number]]
        if (change(b, `${e.level}/${chantier}/${s.tours}/${br.join()}/${!!s.battle}/${usure.map((u) => u[2]).join()}/${JSON.stringify(s.defenses ?? {})}`)) {
          this.pans.vouloir({ n: e.level, tours: s.tours, breches: br, usure, payes: s.defenses ?? {} }, premier)
          this.decors[b] = this.pans.decor
          this.m.poser(b, e.level > 0 || e.targetLevel !== undefined ? null : piqueter(b))
        }
        if (e.level > 0 && change('vantaux', `${e.level}`))
          for (const [k, m] of vantauxDe(e.level)) {
            this.m.grouper(k, m)
            yield
          }
        this.pans.avancer(dt, undefined, (a, y) => {
          if (this.R() > dt * 14) return
          const [x, z] = [Math.cos(a + (this.R() - 0.5) * 0.3) * T.R_MUR, Math.sin(a + (this.R() - 0.5) * 0.3) * T.R_MUR]
          this.gerbe(x, y, z, 2, [0.72, 0.68, 0.58], 1, 0.5, 0.7)
        })
        // ouvrir un chantier ne change rien à l'édifice qui est là : on ne le renvoie pas à la carte, on ne relit pas les rues
      } else if (change(b, `${niv[b]}/${niv[b] > 0 ? '' : chantier && !ruine}/${b === 'ferme' ? s.saison : ''}`) || (this.travaux.has(b) && (!chantier || ruine))) {
        // en chantier d'un premier niveau, il n'y a encore rien à montrer que l'échafaud
        const d = yield* this.dresserPlan(b, niv[b], s.saison)
        yield
        this.decors[b] = d
        this.m.poser(b, niv[b] > 0 ? d.m : chantier ? null : piqueter(b))
        // ce qu'on vient de relever pan par pan ne pousse pas une seconde fois
        if (!premier && !this.casse.releve(b)) this.pousse[b] = 0
      }
      const p = chantier ? borne(1 - (e.busyUntil! - s.lastSeen) / (BUILDINGS[b].times[e.targetLevel! - 1] * 1000), 0, 1) : 0
      const neuf = niv[b] === 0
      // on n'échafaude pas une ruine avant qu'elle ait fini de tomber
      const monte = ruine ? this.casse.releve(b) : chantier
      const but = (e.ruine || !ruine ? e.targetLevel : undefined) ?? e.level
      if (change(`ech-${b}`, `${monte ? but : 0}`)) {
        let bois = (monte && ruine && this.casse.echafaud(b)) || null
        // l'échafaud suit les murs à venir : le fil d'à côté le livre avec leur plan
        if (monte && !bois && b !== 'remparts') {
          yield* this.dresserPlan(b, but, s.saison)
          bois = this.plans.get(b)?.bois ?? null
        } else if (monte && !bois && this.pret) bois = yield* echafauderRemparts(but)
        this.m.poser(`echafaud-${b}`, monte ? (bois ?? echafauder(b, but, this.corps(b, but, s.saison))) : null)
      }
      // ce qui est tombé se relève autrement : voir casse.ts
      if (ruine) {
        this.travaux.delete(b)
        continue
      }
      // la palissade se plante pieu à pieu, puis ses tranches définitives la relèvent une à une : elle tient jusqu'à la dernière
      const releve = b === 'remparts' && !chantier && e.level > 0 && this.pans.enTravaux
      // un édifice monte assise par assise, puis on le couvre ; un rempart déjà debout se reprend par tranches, voir pans.ts
      const visible = chantier && (neuf || (b !== 'remparts' && p >= RELAIS))
      if (!releve && change(`ch-${b}`, chantier ? `${e.targetLevel}/${s.saison}/${b === 'remparts' ? '' : palier(p)}` : '')) {
        const ouvrage = visible ? yield* poursuivre(b, e.targetLevel!, s.saison, p, !this.pret) : null
        this.m.poser(`futur-${b}`, neuf ? ouvrage : null)
        if (!neuf && ouvrage) {
          this.m.poser(b, ouvrage)
          this.travaux.add(b)
        }
        if (!chantier) this.travaux.delete(b)
      }
      const f = visible ? this.m.objet(neuf ? `futur-${b}` : b) : undefined
      if (f && b === 'remparts') f.leves = plantes(p)
      else if (f) f.coupe = assise(b, p)
    }
    if (change('seuils', [rues.cle, ...BUILDING_IDS, 'vie'].map((b) => this.cles[b] ?? b).join())) {
      const l = seuils(rues, [...(this.vie?.dur.seuils ?? []), ...BUILDING_IDS.flatMap((b) => (niv[b] > 0 && this.decors[b]?.seuils) || [])])
      l.forEach((d, i) => this.m.repartir(`seuil${i}`, d, d.length / 12, true))
    }
    const refait = change('obstacles', [...BUILDING_IDS.filter((b) => b !== 'remparts'), 'vie', 'semis'].map((b) => this.cles[b]).join())
    if (refait) {
      const garde = this.ouvrages
      this.ouvrages = []
      this.bases = this.murs(s)
      this.nus = null
      this.ouvrages = garde
    }
    yield
    if (change('ouvrages', `${this.cles.obstacles}/${niv.remparts}/${s.defenses?.acropole ?? 0}/${creuse}`)) {
      this.elevation = this.lever(niv.remparts, s.defenses ?? {})
    }
    if (this.elevation) {
      const fin = performance.now() + 2.5
      do {
        if (premier) yield
        const q = this.elevation.next()
        if (!q.done) continue
        this.elevation = null
        this.ouvrages = q.value.decors
        this.descente = creuse
        this.regard.obstacles = q.value.obstacles
        this.cles.eleves = `${++this.eleves}`
        ;['acropole', 'citerne'].forEach((k) => this.m.poser(k, null))
        this.ouvrages.forEach((d, i) => this.m.poser(i || !s.defenses?.acropole ? 'citerne' : 'acropole', d.m))
        break
      } while (premier || performance.now() < fin)
    }
    // chaque édifice n'est relevé que s'il a changé
    for (const b of [...BUILDING_IDS, 'vie'] as const) {
      if (b === 'remparts' || !change(`toit-${b}`, this.cles[b] ?? '')) continue
      yield
      this.relief.poser(b, b === 'vie' ? (this.vie?.dur.m ?? null) : niv[b] > 0 ? (this.decors[b]?.m ?? null) : null)
    }
    // le petit mobilier vient après les murs, et s'en va avec eux
    for (const b of [...BUILDING_IDS, 'vie'] as const) {
      if (b === 'remparts') continue
      const entier = b === 'vie' || (niv[b] > 0 && !this.travaux.has(b) && !s.buildings[b].ruine && this.casse.palier(b) === 0 && (this.pousse[b] ?? 1) >= 1)
      this.finitions.montrer(b, this.cles[b] ?? '', entier, () => (b === 'vie' ? this.vie?.dur : this.decors[b]))
      if (premier) yield
    }
    const n = niv.remparts
    this.regard.barree = !!s.battle && !this.defense.sort
    // pendant l'assaut, un pan qui tombe coupe aussi la ronde
    const br = s.battle ? s.battle.secteurs.filter((q) => q.breche).map((q) => q.angle) : s.brechesMur
    if (change('ronde', `${n}/${s.tours}/${br.join()}/${JSON.stringify(s.defenses ?? {})}`)) {
      const r = this.regard
      const [guet, dest] = [r.guet, r.dest]
      r.ronde = n === 0 ? null : tracer(n, s.tours, br, s.defenses ?? {})
      this.relief.mur = r.ronde ? { h: r.ronde.h, guets: r.ronde.guets ?? [] } : null
      if (r.perche || r.volee || r.trajet) {
        // le chef garde sa tour si elle est encore debout ; si le mur lui manque, il a reculé sur ce qui tient ; sans mur, il est au pied
        const a = Math.atan2(r.pz, r.px)
        const vide = n === 0 || br.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.18)
        const q = T.R_MUR - 3.4
        if (r.ronde && r.perche && vide) {
          const b = replier(r.ronde, a)
          r.placer(Math.cos(b) * T.R_MUR, Math.sin(b) * T.R_MUR, r.corps, true)
          if (!r.plan) r.voler()
        } else if (vide || !r.perche) r.placer(Math.cos(a) * q, Math.sin(a) * q, r.corps)
        else r.placer(r.px, r.pz, r.corps, true)
        const g = !vide && guet ? r.ronde?.guets?.find((g) => g.a === guet.a) : undefined
        if (g) {
          r.guet = g
          r.py = g.y
        }
        // un pan tombé ailleurs ne l'arrête pas en chemin
        if (dest && n) r.aller(dest, r.court)
      }
    }
    this.casse.accorder(s, this.decors, dt, now, this.travaux, this.bataille.occupee)
    const al = this.essai ?? assainirAllure(s.dynastie.allure)
    // devant le miroir, chaque pli compte ; de dos sur la place, quatre-vingt-dix mille facettes tiendraient sous un ongle
    const pli = this.regard.mode === 'portrait' || this.m.qualite > 2 ? 3 : 2
    if (change('chef', JSON.stringify(al) + pli)) {
      this.m.grouper('chef', G.incarner(G.avecFinesse(pli, () => G.habiller(al))))
      this.teinteChef = hex(al.tunique).map((v) => v / 255)
    }
    if (change('passages', `${this.cles.eleves}/${n}/${douve}`)) this.regard.arpenter()
    // dehors : les sans-emploi, et ceux pour qui l'atelier n'a pas de place dessinée
    const rang: Partial<Record<BuildingId, number>> = {}
    const dehors = new Set<string>()
    this.auPoste.clear()
    const jour = jourDe(s)
    for (const v of s.villageois) {
      const age = ageDe(v, jour)
      const h = this.graine(v.id)
      const g = G.genreDe(v.nom, age >= AGE_ANCIEN ? 'ancien' : age >= AGE_ADULTE ? 'adulte' : 'enfant', h)
      // on ne manie pas la pioche en manteau de cérémonie
      const modele = v.poste && g === 'citoyen' ? 'civil2' : v.poste && g === 'drape' ? 'femme' : g
      const teinte = this.tunique(v.id)
      this.traits.set(v.id, { modele, teinte, outil: signer([1, 1, 1], quiPorte(teinte)), k: age >= AGE_ADULTE ? 0.95 + (h % 7) * 0.017 : 0.54 + (age / AGE_ADULTE) * 0.36 })
      if (v.poste) {
        const i = (rang[v.poste] = (rang[v.poste] ?? -1) + 1)
        const d = this.casse.deserte(v.poste) ? undefined : this.decors[v.poste]
        const nb = d ? Math.max(d.taches.length, d.postes.length) : 0
        if (d && i < nb) {
          const p = d.postes[i]
          this.auPoste.set(v.id, d.taches[i] ?? [{ p: [p[0], p[1], p[2]], lacet: p[3], duree: 1, geste: p[4], outil: null, charge: null }])
          continue
        }
      }
      if (dehors.size < 60) dehors.add(v.id)
    }
    // les chantiers embauchent les bras libres : on les voit bâtir
    for (const b of BUILDING_IDS) {
      const e = s.buildings[b]
      const sursis = this.casse.sursis(b)
      if (e.ruine || sursis ? !this.casse.releve(b) : e.targetLevel === undefined) continue
      const but = (sursis && !e.ruine ? undefined : e.targetLevel) ?? e.level
      const bras = [...dehors].filter((id) => (this.traits.get(id)?.k ?? 0) > 0.9 && this.traits.get(id)?.modele.startsWith('civil'))
      ouvriers(b, but, this.corps(b, but, s.saison)).forEach((t, i) => {
        if (!bras[i]) return
        dehors.delete(bras[i])
        this.auPoste.set(bras[i], t)
      })
    }
    this.passants = this.passants.filter((p) => dehors.delete(p.id))
    // qui quitte son poste en part à pied, il n'apparaît pas au coin d'une rue
    for (const id of dehors) {
      const ici = this.gens.get(id)
      this.passants.push(this.naitre(id, ici?.[0], ici?.[2]))
      if (ici) this.effroi.sortir(id)
    }
    if (!s.battle) this.effroi.ecarter(this.passants, this.casse.perils(), VILLE, this.regard.obstacles, dt)
  }
  /** les chantiers où l'ouvrage à venir a déjà pris la place de l'ancien */
  private travaux = new Set<BuildingId>()
  /** ce qui arrête le chef : chaque édifice tel qu'on le voit, la vie entre eux, les troncs */
  private murs(s: Etat): Maillage[] {
    const l = BUILDING_IDS.flatMap((b) => {
      const d = this.decors[b]
      return b !== 'remparts' && d && apparent(s.buildings[b]) > 0 ? [this.casse.maillage(b, d)] : []
    })
    return [...l, ...this.ouvrages.map((d) => d.m), ...(this.vie ? [this.vie.dur.m] : []), ...(this.troncs ? [this.troncs] : [])]
  }
  /** où sont les murs de l'édifice à venir : l'échafaud et les maçons les suivent */
  private corps(b: BuildingId, n: number, saison: Etat['saison']) {
    return arpenter(b, n, () => (b === 'remparts' ? new Maillage() : this.cles[b]?.startsWith(`${n}/`) ? this.decors[b]!.m : (this.casse.futur(b, n) ?? batir(b, n, saison)).m))
  }
  /** ce que l'âge et le hasard donnent d'allure à chacun */
  private traits = new Map<string, { modele: G.Genre; k: number; teinte: number[]; outil: number[] }>()
  private graine(id: string): number {
    let h = 7
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
    return h
  }
  /** `corps` est le geste, `chute` l'engagement et le regard (voir `enPaix`) ; `pas` compte les radians de foulée déjà faits */
  private habitant(id: string, x: number, y: number, z: number, lacet: number, pas: number, marche = 0, corps = 0, chute = 0): void {
    const t = this.traits.get(id)
    this.files[t?.modele ?? 'civil'].mettre(x, y, z, lacet, t?.teinte ?? this.tunique(id), t?.k ?? 1, (pas - this.t * cadence(marche)) % TAU, marche, corps, chute)
  }
  /** les pieds de ceux qui vont librement : la foulée se compte sur le sol vraiment parcouru, rien ne glisse */
  private pieds = new Map<string, { x: number; z: number; v: number; pas: number }>()
  private marcher(id: string, x: number, z: number, k: number, dt: number): { pas: number; marche: number } {
    let p = this.pieds.get(id)
    if (!p) this.pieds.set(id, (p = { x, z, v: 0, pas: this.graine(id) % 6 }))
    const d = Math.hypot(x - p.x, z - p.z)
    p.x = x
    p.z = z
    if (dt > 0 && d < 1.5) p.v += (d / dt - p.v) * (1 - Math.exp(-dt * 11))
    if (p.v < 0.03) p.v = 0
    const marche = foulee(p.v / k)
    if (marche > 0 && d < 1.5) p.pas += Math.min(d / (PAR_RADIAN * marche * k), cadence(marche) * dt * 1.6)
    return { pas: p.pas, marche }
  }
  /** vers où chacun tourne la tête : on suit des yeux le chef qui passe */
  private regards = new Map<string, number>()
  private regarder(id: string, x: number, z: number, lacet: number, dt: number): number {
    const r = this.regard
    const [dx, dz] = [r.px - x, r.pz - z]
    const d = Math.hypot(dx, dz)
    const a = Math.atan2(Math.sin(Math.atan2(dx, dz) - lacet), Math.cos(Math.atan2(dx, dz) - lacet))
    const but = r.mode === 'pied' && !r.perche && d > 0.3 && d < 4.2 && Math.abs(a) < 1.7 ? borne(a, -1.1, 1.1) : 0
    const avant = this.regards.get(id) ?? 0
    const v = avant + (but - avant) * (1 - Math.exp(-dt * 5))
    this.regards.set(id, v)
    return v
  }
  private auPoste = new Map<string, Tache>()
  /** temps de travail du grutier : la grue du port s'arrête quand il s'éloigne */
  private grue = 0

  private naitre(id: string, x?: number, z?: number): Passant {
    const route = VILLE[Math.floor(this.R() * VILLE.length)]
    const i = Math.floor(this.R() * route.length)
    return { id, route, i, sens: 1, x: x ?? route[i][0] + (this.R() - 0.5) * 1.8, z: z ?? route[i][1] + (this.R() - 0.5) * 1.8, dec: (this.R() - 0.5) * 2.2, v: 0.9 + this.R() * 0.7, lacet: 0, pause: this.R() * 3, ex: 0, ez: 0 }
  }
  /** la même tunique, la même carrure et le même teint toute sa vie, au poste comme dans la rue ; l'âge blanchit par le modèle */
  private tunique(id: string): number[] {
    const h = this.graine(id)
    return signer(TUNIQUES[h % TUNIQUES.length], habitant(h))
  }

  /** ce avec quoi l'on peut agir d'ici, le plus proche des gens d'abord */
  private guetter(s: Etat): Cible | null {
    const { px, pz, py, perche, mode } = this.regard
    if (mode !== 'pied' || this.regard.trajet || this.regard.volee) return null
    const ronde = this.regard.ronde
    // l'échelle d'une tour, à portée de main, passe avant le garde qui s'y tient
    if (perche && !this.regard.guet)
      for (const g of ronde?.guets ?? []) {
        const [x, z] = auMur(g.a, g.eu * 0.8, (g.v0 + g.v1) / 2)
        if (Math.hypot(x - px, z - pz) < 1.35) return { genre: 'escalier', a: g.a, tour: true }
      }
    let c: Cible | null = null
    let dm = 1.7
    // devant soi compte double : on parle à qui l'on regarde
    const essayer = (x: number, y: number, z: number, cible: Cible) => {
      if (Math.abs(y - py) > 1.5) return
      const d = Math.hypot(x - px, z - pz)
      const face = ((x - px) * Math.sin(this.regard.corps) + (z - pz) * Math.cos(this.regard.corps)) / Math.max(0.01, d)
      if (face < 0.15 && d > 0.8) return // dans notre dos
      const k = d * (1.25 - face * 0.25)
      if (k < dm) {
        dm = k
        c = cible
      }
    }
    for (const [id, p] of this.gens) essayer(...p, { genre: 'habitant', id })
    for (const [id, p] of this.preux) essayer(...p, { genre: 'heros', id: id as (typeof HERO_IDS)[number] })
    for (const [id, g] of this.soldats) essayer(...g.p, g.heros ? { genre: 'heros', id: g.heros } : { genre: 'soldat', id, unite: g.unite })
    if (c) return c
    if (this.regard.guet) return { genre: 'descente', tour: true }
    if (ronde && Math.hypot(px, pz) < T.R_MUR + 1.5 && Math.hypot(px, pz) > T.R_MUR - 4.5) {
      const a = Math.atan2(pz, px)
      const v = ronde.volees?.find((v) => Math.abs(Math.atan2(Math.sin(a - v.a), Math.cos(a - v.a))) * T.R_MUR < 4)
      if (v) return perche ? { genre: 'descente' } : { genre: 'escalier', a: v.a }
    }
    if (perche) return null
    if (s.buildings.ferme.level >= 2 && Math.hypot(px - T.ENCLOS.x, pz - T.ENCLOS.z) < 4.2) return { genre: 'mouton' }
    // du seuil on doit déjà pouvoir agir ; entre deux voisins, le plus proche l'emporte
    let reste = 0
    for (const b of BUILDING_IDS) {
      const l = T.LIEUX[b]
      const d = Math.hypot(px - l.x, pz - l.z) - (b === 'remparts' ? 4 : b === 'agora' ? l.r * 0.4 + 1.7 : l.r * 0.7 + 2.6)
      if (d < reste) {
        reste = d
        c = { genre: 'lieu', id: b }
      }
    }
    return c
  }

  /** monter et descendre se voient : le chef suit les marches ou les barreaux */
  gravir(c: Cible): void {
    this.regard.gravir(c)
  }

  /** va-t-on tout droit d'ici à là sans rien heurter ? */
  private degage(ax: number, az: number, bx: number, bz: number): boolean {
    const o = this.regard.obstacles
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3)
    for (let i = 0; o && i <= n; i++) if (!o.libre(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0)) return false
    return true
  }
  private saluts = new Saluts()
  private flaner(dt: number): void {
    const { px, pz, mode } = this.regard
    const chef = mode === 'pied' && !this.regard.perche
    const oeil = this.cam?.oeil
    const vise = this.proche?.genre === 'habitant' ? this.proche.id : ''
    for (const p of this.passants) {
      // chacun garde ses distances : personne ne se tient dans un autre
      for (const q of this.passants) {
        const ax = p.x - q.x
        const az = p.z - q.z
        const e = Math.hypot(ax, az)
        if (q === p || e > 0.75 || e < 0.001) continue
        const u = ((0.75 - e) / e) * Math.min(1, dt * 2)
        if (this.regard.obstacles?.libre(p.x + ax * u, p.z + az * u, 0) === false) continue
        p.x += ax * u
        p.z += az * u
      }
      if (p.x > 31) p.z = borne(p.z, -1.4, 1.4)
      const loin = chef ? Math.hypot(p.x - px, p.z - pz) : 99
      // il ne reste ni dans nos jambes ni dans notre dos, où il nous cacherait
      if (loin < 9 && oeil && this.parle !== p.id) {
        const [vx, vz] = seRanger([p.x, p.z], p.pause > 0 ? null : [Math.sin(p.lacet), Math.cos(p.lacet)], [px, pz], [oeil[0], oeil[2]])
        if ((vx || vz) && this.regard.obstacles?.libre(p.x + vx * dt, p.z + vz * dt, 0) !== false) {
          p.x += vx * dt
          p.z += vz * dt
        }
      }
      // on lui parle, ou on le croise : il s'arrête un instant et nous regarde
      if (this.parle === p.id || (chef && this.saluts.saluer(p.id, loin, vise === p.id, dt))) {
        const a = Math.atan2(px - p.x, pz - p.z)
        p.lacet += Math.atan2(Math.sin(a - p.lacet), Math.cos(a - p.lacet)) * (1 - Math.exp(-dt * 8))
        p.pause = Math.max(p.pause, 0.4)
      }
      if (p.pause > 0) {
        p.pause -= dt
        continue
      }
      const j = p.i + p.sens
      if (j < 0 || j >= p.route.length) {
        p.pause = 1.5 + this.R() * 6
        if (p.sens > 0) p.sens = -1
        else {
          // revenu à la place : il choisit une autre rue
          // à défaut de voie libre, il reprend celle par où il est venu
          for (let i = 0; i < 8; i++) {
            const r = VILLE[Math.floor(this.R() * VILLE.length)]
            if (!this.degage(p.x, p.z, r[1][0] + p.dec, r[1][1] + p.dec * 0.6)) continue
            p.route = r
            break
          }
          p.i = 0
          p.sens = 1
        }
        continue
      }
      const bout = j === 0 || j === p.route.length - 1
      if (bout && !p.ex)
        for (let i = 0; i < 12; i++) {
          // de plus en plus près du milieu de la rue, que rien n'encombre
          p.ex = i === 11 ? 0.01 : (this.R() - 0.5) * (8 - i * 0.6)
          p.ez = i === 11 ? 0 : (this.R() - 0.5) * (6 - i * 0.5)
          if (this.degage(p.x, p.z, p.route[j][0] + p.ex, p.route[j][1] + p.ez)) break
        }
      if (!bout) p.ex = 0
      const bx = p.route[j][0] + (bout ? p.ex : p.dec)
      const bz = p.route[j][1] + (bout ? p.ez : p.dec * 0.6)
      const dx = bx - p.x
      // le pont est étroit : on s'y range au lieu de marcher sur l'eau
      const dz = (Math.max(p.x, bx) > 31 ? borne(bz, -1.3, 1.3) : bz) - p.z
      const d = Math.hypot(dx, dz)
      // le chef se tient au coin où il allait : il passe au suivant
      if (d < 0.2 || (d < 1.6 && Math.hypot(bx - px, bz - pz) < 1.2 && chef)) p.i = j
      else {
        p.x += (dx / d) * p.v * dt
        p.z += (dz / d) * p.v * dt
        const a = Math.atan2(dx, dz)
        p.lacet += Math.atan2(Math.sin(a - p.lacet), Math.cos(a - p.lacet)) * (1 - Math.exp(-dt * 6))
      }
    }
  }

  private parus = new Set<number>()
  /** ceux qui sont ressortis de chez eux depuis le dernier assaut */
  private ressortis = new Set<string>()
  /** tant que le vainqueur tient les rues, on reste terré ; ensuite chacun reparaît quand on ne regarde pas, ou à son tour */
  private terre(id: string, x: number, z: number, i: number): boolean {
    if (this.bataille.occupee) {
      this.ressortis.delete(id)
      return true
    }
    if (this.ressortis.has(id)) return false
    const { relais } = this.bataille
    if (relais?.perdu && this.t - relais.t < 1 + i * 0.7 && dansLeCadre(this.cam ?? null, x, 0, z)) return true
    this.ressortis.add(id)
    return false
  }
  /** la ronde d'un héros autour de la place, resserrée là où l'on a bâti */
  private ronder(i: number): [number, number, number] {
    const t = this.t
    const a = i * 0.9 + 0.6 + Math.sin(t * 0.05 + i) * 0.3
    const k = [1, 0.88, 0.76, 0.64, 0.5].find((k) => this.regard.obstacles?.libre(Math.cos(a) * 11 * k - 1, Math.sin(a) * 6.5 * k + 1, 0) !== false) ?? 1
    return [Math.cos(a) * 11 * k - 1, Math.sin(a) * 6.5 * k + 1, a + 1.4 + Math.sin(t * 0.3 + i)]
  }
  private battants = [0, 1, 2].map(() => new Battant())
  private allees = new Allees()
  /** les portes où rentre la garnison : la caserne, ou les maisons si elle n'est pas debout */
  private seuils(s: Etat): Porte[] {
    const debout = (b: 'caserne' | 'maisons') => (s.buildings[b].ruine || this.casse.palier(b) >= 4 ? 0 : s.buildings[b].level)
    const q = porteCaserne(debout('caserne'))
    return q ? [q] : portesMaisons(debout('maisons'))
  }
  /** les places que la paix garde à ceux qui se battent */
  private logis(): Logis {
    const s = useGame.getState()
    const n = s.buildings.caserne.level
    const pied = s.army.lancier + s.army.hoplite + s.army.peltaste
    const guet = s.buildings.remparts.level > 0 ? Math.min(14, Math.ceil(pied / 3)) : 0
    return {
      places: n > 0 ? rangsDExercice(this.regard.obstacles, pied - guet, this.amb.nuit > 0.8) : [],
      portes: this.seuils(s),
      heros: (id) => {
        const i = HERO_IDS.filter((h) => s.heros[h]?.recrute && !s.heros[h].mort).indexOf(id as (typeof HERO_IDS)[number])
        return i < 0 ? null : this.ronder(i)
      },
    }
  }

  private peupler(s: Etat, dt: number, now: number): void {
    const F = this.files
    for (const f of Object.values(F)) f.vider()
    const t = this.t
    const nuit = this.amb.nuit > 0.8
    const paix = s.battle === null
    this.gens.clear()
    this.preux.clear()
    this.soldats.clear()
    const r = this.regard
    // devant le miroir, le chef est seul
    const cache = (x: number, z: number) => r.mode === 'portrait' && Math.hypot(x - r.px, z - r.pz) < 9
    if (paix) {
      this.flaner(dt)
      this.passants.forEach((p, i) => {
        if ((nuit && i % 4) || cache(p.x, p.z) || this.terre(p.id, p.x, p.z, i)) return // la nuit, on rentre
        // le dallage des portiques est plus haut que la rue
        const py = Math.max(0, r.obstacles?.sol(p.x, p.z, -0.15) ?? 0)
        this.gens.set(p.id, [p.x, py, p.z])
        const { pas, marche } = this.marcher(p.id, p.x, p.z, this.traits.get(p.id)?.k ?? 1, dt)
        this.habitant(p.id, p.x, py, p.z, p.lacet, pas, marche, this.parle === p.id ? PARLER : 0, enPaix(0.75, this.regarder(p.id, p.x, p.z, p.lacet, dt)))
      })
      HERO_IDS.filter((h) => s.heros[h]?.recrute && !s.heros[h].mort).forEach((h, i) => {
        // il revient du combat : la bataille le montre encore
        if (this.bataille.tient(h)) return
        const c = hex(HEROS[h].couleur).map((v) => (v / 255) * 1.12)
        const [hx, hz, lacet] = this.ronder(i)
        this.preux.set(h, [hx, 0, hz])
        F.heros.mettre(hx, 0, hz, lacet, c, 1.18, i)
      })
      let i = 0
      for (const [id, tache] of this.auPoste) {
        const e = poseDe(tache, nuit ? 0 : t + i * 5.3, t)
        const [x, , z] = e.p
        if (this.terre(id, x, z, i++)) continue
        const y = Math.max(e.p[1], T.hauteur(x, z), 0)
        const parle = this.parle === id
        const l = parle ? Math.atan2(r.px - x, r.pz - z) : e.lacet
        const repos = nuit || parle
        if (!repos && e.marche === 0 && Math.hypot(x - TREUIL[0], z - TREUIL[1]) < 0.3) this.grue += dt
        this.gens.set(id, [x, y, z])
        const chute = enPaix(parle ? 0.75 : e.engage, this.regarder(id, x, z, l, dt) * (parle || e.corps === 0 ? 1 : 0.55))
        const marche = repos ? 0 : e.marche
        const corps = parle ? PARLER : nuit ? 0 : e.corps
        this.habitant(id, x, y, z, l, e.foulee, marche, corps, chute)
        if (e.outil && !repos) this.files[`o-${e.outil}`].mettre(x, y, z, l, this.traits.get(id)?.outil ?? [1, 1, 1], this.traits.get(id)?.k ?? 1, (e.foulee - t * cadence(marche)) % TAU, marche, corps, chute)
      }
      // la garnison : archers et sentinelles sur le rempart, le reste à l'exercice
      const n = s.buildings.remparts.level
      // au soir de l'assaut elle acclame d'abord là où elle s'est battue
      const suite = this.bataille.epilogue(s, dt, now)
      const arch = suite ? 0 : s.army.archer + s.army.frondeur
      const pied = suite ? 0 : s.army.lancier + s.army.hoplite + s.army.peltaste
      const guet = n > 0 ? Math.min(14, Math.ceil(pied / 3)) : 0
      const surMur = n > 0 ? Math.min(26, arch) + guet : 0
      // une sentinelle par tour, tant qu'il reste de quoi garnir la ronde
      const tours = this.regard.ronde?.guets ?? []
      const enTour = Math.min(tours.length, Math.floor(surMur / 2))
      // après l'assaut, la garde montante sort des tours et gagne son poste
      const releve = this.bataille.relais ? t - this.bataille.relais.t : 1e3
      for (let i = 0; i < enTour; i++) {
        const g = tours[Math.floor((i * tours.length) / enTour)]
        const [x, z] = auMur(g.a, -g.demi * 0.55, g.vc + g.demi * 0.4)
        const id = `t${i}`
        // il monte par la trappe
        const y = g.y - 1.4 * Math.max(0, 1 - Math.max(0, releve - 1 - i * 1.3) / 1.6)
        if (y < g.y - 1.35) continue
        this.soldats.set(id, { p: [x, y, z], unite: 'archer' })
        const h = garde('archer', i, VIGIES[i % VIGIES.length])
        F[selonDistance(h.k, this.cam?.oeil ?? null, x, y, z)].mettre(x, y, z, this.parle === id ? Math.atan2(r.px - x, r.pz - z) : Math.PI / 2 - g.a + Math.sin(t * 0.25 + i * 2) * 0.7, h.t, 1, i * 1.7)
      }
      for (let i = 0; i < surMur - enTour; i++) {
        let a = 0.22 + ((i + 0.5) / (surMur - enTour)) * 5.84
        // ni dans l'échelle, ni dans le passage voûté
        if (tours.some((g) => Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) * T.R_MUR < g.w / 2 + 0.3)) continue
        if (s.brechesMur.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.17)) continue
        const r = T.R_MUR + (n >= 3 ? 0.1 : n === 1 ? -0.85 : 0)
        const lance = i % 3 === 2 && i / 3 < guet
        const m = releve < 90 ? monter(tours, s.brechesMur, a, r, releve, i) : { a, chemin: 0, marche: false, lacet: Math.PI / 2 - a }
        // sans tour d'où sortir, il attend qu'on regarde ailleurs
        if (releve < 0.1) this.parus.clear()
        if (!m || (m.surgit && !this.parus.has(i) && dansLeCadre(this.cam ?? null, Math.cos(a) * r, RONDE[n], Math.sin(a) * r))) continue
        this.parus.add(i)
        a = m.a
        const marche = m.marche ? foulee(PAS_DE_RONDE) : 0
        const phase = m.marche ? (m.chemin / (PAR_RADIAN * marche) - t * cadence(marche)) % TAU : i
        this.soldats.set(`g${i}`, { p: [Math.cos(a) * r, RONDE[n], Math.sin(a) * r], unite: lance ? 'lancier' : 'archer' })
        const h = garde(lance ? 'soldat' : 'archer', i, RONDIERS[i % RONDIERS.length])
        F[selonDistance(h.k, this.cam?.oeil ?? null, Math.cos(a) * r, RONDE[n], Math.sin(a) * r)].mettre(Math.cos(a) * r, RONDE[n], Math.sin(a) * r, this.parle === `g${i}` ? Math.atan2(this.regard.px - Math.cos(a) * r, this.regard.pz - Math.sin(a) * r) : m.lacet, h.t, 1, phase, marche)
      }
      this.bataille.reconnaitre(n, s.tours)
      if (!suite) this.bataille.veiller(dt)
      const seuils = this.seuils(s)
      if (suite || s.buildings.caserne.level === 0) this.allees.oublier()
      else this.allees.accorder(rangsDExercice(r.obstacles, pied - guet, nuit), t, seuils[0] ?? null, (...a) => this.bataille.itineraire(...a))
      const bois = seuils[0]?.bois
      if (bois && this.cles.battant !== `${bois.x}/${bois.w}/${bois.h}`) {
        this.cles.battant = `${bois.x}/${bois.w}/${bois.h}`
        for (const [k, m] of taillerSeuil(bois)) this.m.grouper(k, m)
      }
      seuils.forEach((q, i) => {
        this.battants[i].avancer(dt, this.bataille.auSeuil(i) || (i === 0 && this.allees.passe(t, q)))
        this.battants[i].montrer(F, q.bois)
      })
      if (!suite && s.buildings.caserne.level > 0) exercer(pied - guet, t, nuit, { allees: this.allees, files: F, soldats: this.soldats, teinte: this.divin.benir(BLEU), oeil: this.cam?.oeil ?? null, obstacles: this.regard.obstacles, parle: this.parle, chef: r, hommes: this.bataille.relais?.hommes, origine: this.bataille.relais?.t })
    } else {
      this.bataille.image(s, dt, now)
      this.allees.oublier()
      for (const [id, g] of this.bataille.gens) this.soldats.set(id, g)
    }
    // la foulée suit le sol parcouru : on retranche ce que le shader ajoute seul
    const sol = this.marcher('chef', r.px, r.pz, 1.06, dt)
    // sur l'échelle il ne parcourt aucun sol : c'est le regard qui compte ses pas
    const va = r.trajet ? { pas: r.foulee, marche: Math.max(0.3, sol.marche) } : sol
    this.cape.avancer(dt, va.marche, r.corps)
    this.m.traine = { v: this.cape.v, roulis: this.cape.roulis, phase: this.cape.phase, x: r.px, z: r.pz }
    const [cx, cy, cz, cl] = this.vigie.fantome ?? [r.px, r.py, r.pz, r.corps]
    if (r.mode !== 'pied' || r.visible) F.chef.mettre(cx, cy, cz, cl, this.teinteChef, 1.06, (va.pas - t * cadence(va.marche)) % TAU, va.marche, 0, enPaix(1, this.fixer(r.corps, dt)))
    this.proche = this.guetter(s)
    // treuils, soufflets et charges : ils s'arrêtent avec l'ouvrage
    for (const b of ['carriere', 'scierie', 'forge'] as const) {
      const d = this.decors[b]
      if (d && s.buildings[b].level > 0 && this.casse.palier(b) < 4) animerAtelier(d, t, F, paix && !nuit && !this.casse.deserte(b) && s.villageois.some((v) => v.poste === b))
    }
    // les bêtes
    if (paix) this.betail?.image(F, t, dt, nuit, r.mode === 'pied' && !r.perche ? r : null, r.obstacles, this.cam?.oeil)
    if (s.buildings.ferme.level >= 2)
      for (let i = 0; i < 4 + s.buildings.ferme.level; i++) {
        const w = t * 0.05 + i * 2.4
        F.mouton.mettre(T.ENCLOS.x + Math.sin(w) * 2.2, T.hauteur(T.ENCLOS.x, T.ENCLOS.z) + 0.02, T.ENCLOS.z + Math.cos(w * 1.3 + i) * 1.6, w * 1.7, [1, 1, 1], 0.95 + (i % 3) * 0.12, i, 0.12)
      }
    if (!nuit && this.amb.chute !== 1)
      for (let i = 0; i < 9; i++) {
        const a = t * (0.13 + (i % 4) * 0.022) + i * 1.9
        const r = 7 + (i % 5) * 3.2
        const [x, z, o] = [-42 + Math.cos(a) * r, 52 + Math.sin(a) * r, this.cam?.oeil]
        // elle s'élève à l'approche de l'œil, sans quoi une aile barre toute l'image
        const ecart = o ? Math.max(0, 14 - Math.hypot(x - o[0], z - o[2])) : 0
        F.mouette.mettre(x, 9 + (i % 4) * 1.7 + Math.sin(t * 0.5 + i) + ecart * 1.2, z, -a, [1, 1, 1], 1, i * 1.3, 1, 0.5 + 0.5 * Math.sin(t * 0.55 + i * 2))
      }
    const houle = (x: number, z: number) => T.Y_EAU + Math.sin(t * 0.9 + x * 0.3 + z * 0.2) * 0.07
    const debout = (b: BuildingId) => (this.casse.palier(b) < 4 ? s.buildings[b].level : 0)
    animerRivage(debout('port'), debout('ferme'), t, this.grue, (k, ...a) => F[k].mettre(...a))
    const coques = aFlot(debout('port'))
    // deux voiles au large ; l'hiver ferme la mer
    if (s.saison !== 'hiver')
      for (let i = 0; i < 2; i++) {
        const u = ((t * 0.006 + i * 0.5) % 1) * 2 - 1
        const x = -88 - i * 30 + u * 40
        const z = 66 + i * 26 + u * 62
        if (T.auLarge(x, z) > 12) {
          F.navire.mettre(x, houle(x, z), z, Math.atan2(40, 62), [1, 1, 1], 1.15)
          coques.push(enMer('navire', x, z, Math.atan2(40, 62), 1.15, true))
        }
      }
    this.m.coques = coques
    this.m.quai = debout('port') > 2 ? 1 : 0
    // là où le chef se rend : un anneau de bronze, posé au sol
    const d = r.mode === 'pied' && !r.plan ? r.dest : null
    if (d && Math.hypot(d.x - r.px, d.z - r.pz) > 0.8) {
      const y = d.ronde && r.ronde ? r.ronde.h : Math.max(T.hauteur(d.x, d.z, r.douve), r.obstacles?.sol(d.x, d.z, r.obstacles.sol(d.x, d.z, 0)) ?? -9)
      F.repere.mettre(d.x, y + 0.03, d.z, t * 0.6, [1, 1, 1], 1 + Math.sin(t * 3) * 0.07)
    }
    this.casse.image(F.brasier)
    const red = s.buildings.redoute
    const redoute = red.ruine || this.travaux.has('redoute') ? 0 : apparent(red)
    this.defense.image({ s, dt, t, now, nuit, ronde: this.regard.ronde as Enceinte | null, redoute, ou: (id) => this.bataille.ou(id) })
    for (const g of G.GENRES) this.eloigner(F[g], F[`${g}~`])
    for (const [k, f] of Object.entries(F)) this.m.repartir(k, f.d, f.n)
  }

  private cape = new Traine()
  /** le chef tient des yeux celui à qui il parle */
  private fixer(lacet: number, dt: number): number {
    const p = this.parle ? (this.gens.get(this.parle) ?? this.preux.get(this.parle) ?? this.soldats.get(this.parle)?.p) : undefined
    const a = p ? Math.atan2(p[0] - this.regard.px, p[2] - this.regard.pz) - lacet : 0
    const avant = this.regards.get('chef') ?? 0
    const v = avant + (borne(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1) - avant) * (1 - Math.exp(-dt * 5))
    this.regards.set('chef', v)
    return v
  }
  /** passe dans la file des lointains ceux dont on ne verrait pas le visage */
  private eloigner(pres: File12, loin: File12): void {
    if (!this.cam) return
    const [x, y, z] = this.cam.oeil
    let n = 0
    for (let i = 0; i < pres.n; i++) {
      const d = pres.d.subarray(i * 12, i * 12 + 12)
      if ((d[0] - x) ** 2 + (d[1] - y) ** 2 + (d[2] - z) ** 2 > 26 ** 2) loin.mettre(d[0], d[1], d[2], d[3], [d[4], d[5], d[6]], d[7], d[8], d[9], d[10], d[11])
      else pres.d.copyWithin(n++ * 12, i * 12, i * 12 + 12)
    }
    pres.n = n
  }

  foudroyer(x: number, z: number): void {
    this.divin.foudroyer(x, z)
  }

  /** la clôture telle qu'elle est : debout, à terre, ou en train de tomber */
  private barrer(): void {
    for (const [k, d] of this.regard.haies?.poses() ?? []) this.m.repartir(k, d, d.length / 12, true)
  }

  private gerbe(x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number): void {
    for (let i = 0; i < n && this.volants.length < 700; i++) {
      const a = this.R() * 6.28
      const u = this.R() * v
      const max = 0.7 + this.R() * 1.3
      this.volants.push({ x, y, z, taille: taille * (0.6 + this.R() * 0.6), r: c[0], v: c[1], b: c[2], a: 0, a0: g < 0 ? 0.9 : 0.42, graine: g < 0 ? -1 : this.R() + 0.01, vx: Math.cos(a) * u, vy: 0.6 + this.R() * v, vz: Math.sin(a) * u, vie: 0, max, grossit: g < 0 ? -0.05 : taille * 0.9 })
    }
  }

  private souffler(s: Etat, dt: number): void {
    for (const b of [...BUILDING_IDS, 'vie'] as const) {
      const d = b === 'vie' ? this.vie?.dur : apparent(s.buildings[b]) ? this.decors[b] : null
      if (!d) continue
      const fumees = b === 'vie' ? d.fumees : this.casse.fumees(b, d)
      fumees.forEach(([x, y, z, q], i) => {
        const k = `${b}${i}`
        this.debit[k] = (this.debit[k] ?? this.R()) + dt * 3.2 * Math.min(1.6, q)
        while (this.debit[k] > 1) {
          this.debit[k]--
          if (this.volants.length > 600) continue
          if (q > 2) {
            // l'incendie : noire, haute, et qui s'étale ; le plus grand feu dresse un panache que l'on voit de toute la plaine
            const n = 0.07 + this.R() * 0.1
            const haut = q > 4 ? 1 : 0
            this.volants.push({ x: x + (this.R() - 0.5) * 0.9, y, z: z + (this.R() - 0.5) * 0.9, taille: 0.4, r: n, v: n * 0.95, b: n * 0.9, a: 0, a0: 0.55 + haut * 0.07, graine: this.R() + 0.01, vx: 0.3 + this.R() * 0.25 + haut * 0.2, vy: 1.7 + haut + this.R() * 0.6, vz: (this.R() - 0.5) * 0.35, vie: 0, max: 3.6 + haut * 3 + this.R() * 2, grossit: haut ? 0.6 : 0.3 + q * 0.17 })
            continue
          }
          const g = 0.5 + this.R() * 0.2 - (b === 'forge' ? 0.2 : 0)
          this.volants.push({ x, y, z, taille: 0.22 * q, r: g, v: g * 0.97, b: g * 0.93, a: 0, a0: 0.3, graine: this.R() + 0.01, vx: 0.25 + this.R() * 0.2, vy: 1.1 + this.R() * 0.4, vz: (this.R() - 0.5) * 0.25, vie: 0, max: 4 + this.R() * 2, grossit: 0.34 * q })
        }
      })
    }
    // les foyers des hameaux : un fil de fumée, droit et lent, qui dit de loin qu'on y vit
    L.FOYERS.forEach(([x, y, z], i) => {
      const k = `hameau${i}`
      this.debit[k] = (this.debit[k] ?? this.R()) + dt * 1.7
      if (this.debit[k] < 1) return
      this.debit[k]--
      if (this.volants.length > 480) return
      const g = 0.6 + this.R() * 0.16
      this.volants.push({ x, y, z, taille: 0.4, r: g, v: g * 0.98, b: g * 0.96, a: 0, a0: 0.34, graine: this.R() + 0.01, vx: 0.3 + this.R() * 0.2, vy: 1 + this.R() * 0.35, vz: (this.R() - 0.5) * 0.2, vie: 0, max: 7 + this.R() * 3, grossit: 0.42 })
    })
    const v = this.amb.vent
    this.volants = this.volants.filter((p) => (p.vie += dt) < p.max)
    for (const p of this.volants) {
      p.x += p.vx * dt * (p.graine < 0 ? 1 : v)
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.graine < 0) p.vy -= dt * 3
      else p.vy *= 1 - dt * 0.16
      p.taille = Math.max(0.02, p.taille + p.grossit * dt)
      const u = p.vie / p.max
      p.a = p.a0 * Math.min(1, u * 8) * (1 - u) * (1 - u * 0.4)
    }
    this.m.particules = this.volants
  }

  /** le plus grand feu du temple : là où l'on sacrifie */
  private autel(): V3 | null {
    const f = this.decors.temple?.feux.reduce<[number, number, number, number] | null>((a, q) => (a && a[3] >= q[3] ? a : q), null)
    return f ? [f[0], f[1], f[2]] : null
  }

  /** dessine une image ; rend la caméra pour que l'interface pose ses étiquettes */
  /** la main du joueur, puis le pas du chef et la caméra */
  private conduire(s: Etat, dt: number, ratio: number): void {
    lireManette(this.regard, dt, !s.panel && !s.popOuvert)
    this.cam = this.divin.trembler(this.regard.camera(dt, ratio), ratio)
  }

  image(ms: number, w: number, h: number): void {
    if (!this.pret) {
      // les trois chantiers avancent de front : aucun n'attend l'autre
      const prets = [this.dresser(), this.divin.preparer(), this.m.pret()]
      if (prets.includes(false)) return this.ouverture.chantier(ms)
      if (!this.etalonner(ms, w, h)) return
      this.tirer(ms, w, h)
      this.m.repeter(this.cam, this.amb, this.t)
      this.dosage.devancer(() => this.m.dimensionner(...tailler(w, h, this.dosage.echelle, devicePixelRatio)), () => this.m.rendre(this.cam, this.amb, this.t), () => this.m.finir())
      this.pret = true
      this.dernier = 0
    }
    this.tirer(ms, w, h)
  }
  /** la vie que l'on voit aux pans et aux édifices, pendant un assaut : `pan:0`, `bat:forge` ; tout ce qui se défait la suit */
  readonly vies = new Vies()
  private assaut = false
  private compterVies(s: Etat, dt: number): void {
    const b = s.battle
    // on repart de ce que chacun montre ; après l'assaut les comptes restent : la vue a parfois une image de retard
    if (b && !this.assaut) this.vies.oublier()
    this.assaut = !!b
    if (!b) return
    b.secteurs.forEach((q, i) => {
      this.vies.dire(`pan:${i}`, q.max > 0 ? q.hp / q.max : 0)
      // le mur ouvert se voit à l'instant où l'on y passe
      if (q.breche) this.vies.porter(`pan:${i}`)
    })
    for (const id of BUILDING_IDS) {
      if (id === 'remparts') continue
      const e = s.buildings[id]
      const max = structureMax(id, e.level) + (id === 'agora' ? hpAcropole(s.defenses?.acropole ?? 0) : 0)
      this.vies.dire(`bat:${id}`, e.ruine ? 0 : max > 0 ? (e.hp ?? max) / max : 1)
    }
    this.vies.avancer(dt)
  }
  private essais: Generator<void, void> | null = null
  /** ce qui se passe derrière le rideau : voir ouverture.ts */
  ouverture = new Ouverture('On taille la pierre…')
  /** la première fois, derrière le rideau, on mesure ce que cette carte sait faire ; vrai quand c'est su */
  private etalonner(ms: number, w: number, h: number): boolean {
    if (!this.essais) {
      const mesurer = this.dosage.ignore(this.m.puce, w * h * devicePixelRatio ** 2, ['pied', 'ciel'])
      // les modèles de loin d'abord : sans eux, l'image coûte le double
      if (!this.ouverture.tailler(ms, this.m.aPolir, mesurer ? PATIENCE.mesure : this.m.chronometree ? PATIENCE.ordinateur : PATIENCE.telephone)) return false
      if (!mesurer) return true
      this.tirer(ms, w, h)
      const prise = (vue: 'pied' | 'ciel') => ({ vue, dessiner: (k: number) => this.m.rendre(promener(VUES_TYPES[vue], k), this.amb, this.t + k / 60) })
      this.essais = this.dosage.etalonner([prise('pied'), prise('ciel')], () => this.m.dimensionner(...tailler(w, h, this.dosage.echelle, devicePixelRatio)), () => this.m.finir())
    }
    this.ouverture.mesurer()
    if (!this.essais.next().done) return false
    this.essais = null
    return true
  }

  /** une fenêtre la couvre et l'on ne dessine qu'une image sur deux : cette cadence-là ne dit rien de la carte */
  voilee = false
  private lourd = false
  private tirer(ms: number, w: number, h: number): void {
    const brut = this.dernier ? ms - this.dernier : 16
    this.dernier = ms
    const dt = borne(brut / 1000, 0, 0.06)
    this.t += dt
    this.dosage.regarder(this.regard.mode === 'pied' || this.regard.mode === 'portrait' ? 'pied' : 'ciel')
    const s = useGame.getState()
    // la pluie et la bataille pèsent sur chaque image : quand elles cessent, la finesse revient sans attendre
    const lourd = !!s.battle || s.meteo === 'pluie' || s.meteo === 'orage' || s.meteo === 'neige'
    if (this.lourd && !lourd) this.dosage.soulager()
    this.lourd = this.dosage.charge = lourd
    if (!this.voilee) this.dosage.doser(brut)
    this.m.dimensionner(...tailler(w, h, this.dosage.echelle, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1))
    // jamais plus fin qu'un pixel et demi : sur un écran d'ordinateur il se casserait en pointillés
    this.m.trait = Math.max(1.6, (1.6 * this.m.canvas.width) / w)
    // le store bat à 4 Hz : on prolonge son horloge entre deux battements
    if (this.horloge.tic !== s.lastSeen) this.horloge = { tic: s.lastSeen, a: ms }
    const now = s.lastSeen + Math.min(400, ms - this.horloge.a)
    this.amb = ambianceDe(this.heure ?? phaseJour(now, s.createdAt, DAY_MS), s.saison, s.meteo)
    this.compterVies(s, dt)
    this.accorder(s, dt, now)
    const tombees = this.regard.haies?.basculer(dt, !!s.battle) ?? []
    if (tombees.length) {
      this.barrer()
      for (const h of tombees) for (const u of [0.15, 0.55, 0.95]) this.gerbe(h.x + h.ux * h.l * u, h.d[1] + 0.12, h.z + h.uz * h.l * u, 2, [0.6, 0.5, 0.36], 1, 0.34, 0.55)
    }
    if (!!s.battle !== this.enBataille) {
      this.enBataille = !!s.battle
      const poste = assautRetenu()
      // l'alarme : on monte au poste choisi ; la leçon, elle, garde sa caméra
      if (s.battle && s.tutoriel === null && (poste === 'muraille' || this.regard.mode === 'pied')) this.vigie.sonner(poste)
      else if (this.regard.mode === 'survol') {
        // du ciel, le cadreur prend la caméra le temps de l'assaut, et rend ensuite le cadrage d'avant
        const q = s.battle?.secteurs[0]
        this.regard.suivreAssaut(q ? [Math.cos(q.angle) * T.R_MUR, Math.sin(q.angle) * T.R_MUR] : null)
        if (q) this.cadreur.suivre()
      }
      if (!s.battle) {
        this.cadreur.lacher()
        this.vigie.finir()
      }
    }
    // un domaine neuf sort de terre
    for (const b of BUILDING_IDS) {
      const o = this.m.objet(b)
      if (!o) continue
      if (this.pousse[b] !== undefined && this.pousse[b] < 1) this.pousse[b] = Math.min(1, this.pousse[b] + dt / 0.9)
      const u = this.pousse[b] ?? 1
      o.montee = u < 1 && T.hauteur(T.LIEUX[b].x, T.LIEUX[b].z) < 0.5 ? 0.02 + 0.98 * (1 - (1 - u) ** 3) : this.casse.tremble(b)
      const but = this.survol === b ? 0.55 : s.selected === b ? 0.4 : 0
      o.survol += (but - o.survol) * (1 - Math.exp(-dt * 12))
    }
    this.cerner(s, dt)
    this.pans.eclairer(this.survol === 'remparts' ? 0.55 : s.selected === 'remparts' ? 0.4 : 0, dt)
    this.divin.observer(s, s.battle, now, { caserne: [T.LIEUX.caserne.x + 8, 0, T.LIEUX.caserne.z - 7], autel: this.autel(), breches: s.battle ? s.battle.secteurs.filter((q) => q.breche).map((q) => q.angle) : s.brechesMur })
    // le chef marche AVANT qu'on le dessine : une image de retard sur la caméra, et il tremble dès que la cadence hésite
    const suivi = this.regard.mode === 'pied' || this.regard.mode === 'portrait'
    this.vigie.image(s.battle, dt, (id) => this.bataille.ou(id))
    if (suivi) this.conduire(s, dt, w / h)
    this.peupler(s, dt, now)
    this.souffler(s, dt)
    if (s.meteo === 'orage' && this.R() < dt * 0.11) this.foudroyer((this.R() - 0.5) * 160, -60 - this.R() * 60)
    this.divin.image(dt, this.amb.vent)
    this.amb = this.divin.ciel(this.amb)
    this.regard.itineraire?.avancer(1.2)
    this.finitions.avancer(2)
    // hors du ciel on ne filme pas, mais on retient ce qui arrive
    const vue = this.cadreur.image(s, dt, (id) => this.bataille.ou(id))
    this.regard.suivi = this.regard.mode === 'survol' ? vue : null
    if (!suivi) this.conduire(s, dt, w / h)
    this.m.sujet = this.regard.sujet
    this.m.frole = this.regard.visible ? 2 : 0.6
    this.m.champ = this.regard.mode === 'pied' ? 1 : 0
    this.m.pied = this.regard.mode === 'pied' ? [this.regard.px, this.regard.py, this.regard.pz] : [0, -99, 0]
    // les vingt-quatre foyers les plus proches éclairent ; les autres se contentent de brûler
    const c = this.cam
    const cx = c.oeil[0] * 0.35 + c.cible[0] * 0.65
    const cz = c.oeil[2] * 0.35 + c.cible[2] * 0.65
    this.m.feux = [...this.defense.feux, ...this.fanaux, ...this.ouvrages.flatMap((d) => d.feux), ...(this.vie?.dur.feux ?? []), ...BUILDING_IDS.flatMap((b) => (apparent(s.buildings[b]) > 0 && this.decors[b] ? this.casse.lumieres(b, this.decors[b]) : []))]
      .filter(([x, y, z]) => this.divin.tient(x, y, z))
      .map(([x, y, z, r]) => ({ x, y, z, r, d: (x - cx) ** 2 + (z - cz) ** 2 }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 24)
    this.jauger(s, dt, w, h, c.oeil)
    this.m.rendre(c, this.amb, this.t)
  }

  /** les jauges de vie : voir barres.ts */
  readonly barres: Barres
  private jauger(s: Etat, dt: number, w: number, h: number, oeil: V3): void {
    const { barres: q, regard: r } = this
    const b = s.battle
    q.dt = dt
    q.l = w
    q.h = h
    q.nuit = this.amb.nuit
    // du haut de la muraille, le chef voit tout le front : les jauges de tous, comme du ciel
    q.pied = r.mode === 'pied' && oeil[1] - T.hauteur(oeil[0], oeil[2]) < 4.5
    q.actif = !!b && r.mode !== 'portrait'
    if (!b) return
    q.nous = b.campJoueur ?? 'defense'
    q.secteurs = b.secteurs
    for (let i = 0; i < b.secteurs.length; i++) {
      const p = b.secteurs[i]
      q.ouvrage(PAN[i] ?? `pan:${i}`, Math.cos(p.angle) * T.R_MUR, 9, Math.sin(p.angle) * T.R_MUR, true, p.max > 0 && !p.breche && !(r.plan && this.vigie.tient && this.vigie.front === i) && this.vies.vue(PAN[i] ?? `pan:${i}`) < 0.999, 'mur')
    }
    // les édifices ne craignent rien tant que le mur tient ; l'agora, que l'ennemi vient prendre, se montre dès qu'il est dedans
    for (const id of BUILDING_IDS) {
      const e = s.buildings[id]
      if (id === 'remparts' || e.level <= 0) continue
      const l = T.LIEUX[id]
      q.ouvrage(BAT[id], l.x, T.hauteur(l.x, l.z) + l.h + (id === 'agora' ? 3 : 1), l.z, true, b.breche && (id === 'agora' || this.vies.vue(BAT[id]) < 0.999), id === 'agora' ? 'coeur' : '')
    }
  }

  /** le lieu dont le chef a ouvert le dialogue */
  lieu: BuildingId | null = null
  private forces: Partial<Record<BuildingId, number>> = {}
  /** l'édifice que l'on vient de toucher se cerne de sa couleur, et lui seul ; le rempart, lui, s'éclaire : son trait ferait le tour de tout */
  private cerner(s: Etat, dt: number): void {
    const f = 1 - Math.exp(-dt * 9)
    this.m.reperes = BUILDING_IDS.flatMap((b) => {
      const but = b !== 'remparts' && !this.essai && (s.selected === b || this.lieu === b) ? 1 : 0
      const force = (this.forces[b] = (this.forces[b] ?? 0) + (but - (this.forces[b] ?? 0)) * f)
      // la nuit, le même trait crierait : il baisse avec le jour
      return force > 0.01 ? [{ cle: this.m.objet(`futur-${b}`) ? `futur-${b}` : b, c: TEINTES[b], force: force * (1 - 0.35 * this.amb.nuit) }] : []
    })
  }

  /** où l'on voit un combattant, quel que soit son camp */
  ou(id: string): V3 | null {
    return this.bataille.ou(id)
  }
  /** la vie que l'on voit aux combattants */
  get viesHommes(): Vies {
    return this.bataille.vies
  }
  /** celui à qui on le voit se mesurer */
  contre(id: string): Fighter | undefined {
    return this.bataille.contre(id)
  }
  get camera(): Camera | undefined {
    return this.cam
  }
  projeter(p: V3): [number, number, number, number] {
    return projeter(this.m.vp, p)
  }

  /** la droite du regard qui passe par ce point de l'image */
  private rayon(nx: number, ny: number): [V3, V3] {
    const inv = inverse(this.m.vp)
    const a = projeter(inv, [nx, ny, -1])
    const b = projeter(inv, [nx, ny, 1])
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    return [[a[0], a[1], a[2]], [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]]
  }
  /** ce que l'on désigne à pied : un point du sol, du rempart, ou le pied d'un mur */
  viserSol(nx: number, ny: number): But | null {
    return this.regard.toucher(...this.rayon(nx, ny))
  }
  /** vu du ciel, le point de la plaine sous le pointeur */
  viserPlaine(nx: number, ny: number): [number, number] | null {
    const [o, d] = this.rayon(nx, ny)
    const u = (1 - o[1]) / d[1]
    return d[1] < -0.02 && u > 0 && u < 260 ? [o[0] + d[0] * u, o[2] + d[2] * u] : null
  }

  /** quel domaine se trouve sous le pointeur (coordonnées normalisées -1..1) */
  viser(nx: number, ny: number): BuildingId | null {
    const inv = inverse(this.m.vp)
    const a = projeter(inv, [nx, ny, -1])
    const b = projeter(inv, [nx, ny, 1])
    const o: V3 = [a[0], a[1], a[2]]
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    let mieux: BuildingId | null = null
    let tm = 1e9
    for (const id of BUILDING_IDS) {
      if (id === 'remparts') continue
      const l = T.LIEUX[id]
      const r = l.r * 0.8
      const y = T.hauteur(l.x, l.z)
      let t0 = 0
      let t1 = 1
      for (const [k, lo, hi] of [[0, l.x - r, l.x + r], [1, y - 0.5, y + l.h], [2, l.z - r, l.z + r]] as const) {
        const u = (lo - o[k]) / d[k]
        const v = (hi - o[k]) / d[k]
        t0 = Math.max(t0, Math.min(u, v))
        t1 = Math.min(t1, Math.max(u, v))
      }
      if (t0 <= t1 && t0 < tm) {
        tm = t0
        mieux = id
      }
    }
    // l'enceinte : le premier anneau que le regard traverse à mi-hauteur
    for (const y of [4.5, 2.5, 0.5]) {
      const u = (y - o[1]) / d[1]
      if (u <= 0 || u >= tm) continue
      const r = Math.hypot(o[0] + d[0] * u, o[2] + d[2] * u)
      if (Math.abs(r - T.R_MUR) < 1.8) {
        tm = u
        mieux = 'remparts'
      }
    }
    return mieux
  }
}
