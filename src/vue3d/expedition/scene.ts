import { alea } from '../../components/map/art'
import { phaseJour } from '../../components/map/Terrain'
import { assainirAllure } from '../../game/allure'
import { DAY_MS } from '../../game/data'
import { VILLAGES_PAR_ID } from '../../game/expeditions'
import { useGame, type ExpeditionEnCours } from '../../game/store'
import type { HeroId, UnitId } from '../../game/types'
import { ambianceDe } from '../ambiance'
import { Bataille, type Lieu } from '../bataille'
import { batirRemparts, navire, RONDE, type Decor } from '../cite'
import { Atelier } from '../cite/commun'
import { tracer } from '../cite/murs'
import { Divin } from '../divin'
import { MODELES } from '../engins'
import { File12 } from '../file'
import { C, hex, Maillage, PAS } from '../maillage'
import { inverse, projeter, type V3 } from '../maths'
import { Moteur, type Ambiance } from '../moteur'
import { Obstacles } from '../obstacles'
import * as G from '../personnages'
import * as B from '../plantes'
import { Drape } from '../drape'
import { lireManette } from '../manette'
import { Regard, type Mode, type Pose } from '../regard'
import { maillerDouve, R_MUR, SOL_PX, Y_DOUVE, Y_EAU } from '../terrain'
import { bourgDe, camper, navires, type Bourg, type Piece } from './decor'
import { Effets, foyers } from './effets'
import * as S from './site'

type Etat = ReturnType<typeof useGame.getState>
type Quad = [number, number, number, number]
type Allie = { id: string; unite: UnitId; heros?: HeroId }

/** d'où l'on regarde l'assaut : la porte au premier plan, la place derrière */
export const CIEL: Pose = { x: 14, y: 2, z: 2, lacet: 0.75, site: 0.42, dist: 78 }
/** le chef arrive avec sa colonne et regarde la porte */
const ARRIVEE = { x: 66, z: 11, plac: -1.25 }
const ECHELONS: readonly [palier: number, echelle: number][] = [[3, 1.5], [3, 1.25], [3, 1], [2, 1], [1, 1], [1, 0.85], [0, 0.85], [0, 0.7], [0, 0.55]]
/** toutes les files d'exemplaires : ce que la mêlée réclame, et ce que le site y ajoute */
export const FILES = ['chef', 'navire', 'brasier', 'civil', 'civil~', ...MODELES.map(([k]) => k)]
/** aux tours d'une place ennemie, nos fanions bleus n'ont rien à faire */
function pavoiser(m: Maillage): void {
  const b = m.tampon()
  for (let o = 16; o < m.n * PAS; o += PAS) if (b[o] === 0x3d && b[o + 1] === 0x66 && b[o + 2] === 0x88) b.set(C.rouge, o)
}
/** le temps qu'un édifice met à s'abattre */
const CHUTE = 1.7
/** de ceux-là volent des pierres ; des autres, du bois */
const MACONNES = /maison|entrepot|puits|temple|donjon|corps|tour-[oe]|greniers/

/** le bras de fer devant une place étrangère, tel que le moteur de bataille le calcule */
export class SceneExpedition {
  readonly m: Moteur
  private drape = new Drape()
  readonly regard = new Regard()
  pret = false
  duree = 16
  heure: number | null = null
  /** le soldat à portée de voix */
  proche: Allie | null = null
  readonly bourg: Bourg
  private v
  private files: Record<string, File12> = {}
  private bataille: Bataille
  private effets: Effets
  readonly divin: Divin
  private R = alea(5)
  private t = 0
  private dernier = 0
  private horloge = { tic: 0, a: 0 }
  private cles: Record<string, string> = {}
  private amb!: Ambiance
  private teinteChef = [1, 1, 1]
  /** ce qui tient debout, ce qui n'est plus que ruine, et depuis quand cela tombe */
  private debout = new Map<string, Decor & { m: Maillage }>()
  private ruines = new Map<string, Decor & { m: Maillage }>()
  private chutes = new Map<string, number>()
  private fixe: Atelier
  private camp: Atelier
  private flotte: Quad[]
  private echelle = 1
  private echelon = -1
  private plafond = 0
  private mesures: number[] = []
  /** la meilleure cadence tenue depuis l'ouverture : celle de l'écran */
  private rythme = 99

  constructor(canvas: HTMLCanvasElement, exp: ExpeditionEnCours) {
    const v = (this.v = VILLAGES_PAR_ID[exp.villageId])
    const t = v.terrain
    const m = (this.m = new Moteur(canvas))
    for (const [k, f, ombre] of MODELES) m.grouper(k, f(), ombre)
    // ceux qui poussent les béliers
    m.grouper('civil', G.incarner(G.personnage('civil')))
    m.grouper('civil~', G.incarner(G.avecFinesse(0, () => G.personnage('civil'))))
    m.grouper('navire', navire())
    m.grouper('rocher', B.rocher())
    m.grouper('touffe', B.touffe(false), false)
    m.grouper('ble', B.touffe(true))
    const feu = new Atelier(new Maillage(3))
    feu.flamme(0, 0, 0, 1, 0)
    m.grouper('brasier', feu.m, false)
    for (const k of FILES) this.files[k] = new File12()

    const douve = v.mur >= 3
    m.poser('terrain', S.maillerTerrain(t, douve))
    const mer = S.maillerMer(t)
    if (mer) m.poserEau('mer', ...mer)
    // sur l'éperon, le fossé est sec : l'eau n'y monterait pas
    if (douve && t !== 'colline') m.poserEau('douve', ...maillerDouve())

    this.bourg = bourgDe(v)
    this.fixe = new Atelier(new Maillage(31))
    this.bourg.fixe(this.fixe)
    m.poser('bourg', this.fixe.m)
    this.camp = new Atelier(new Maillage(32))
    this.tentes = camper(this.camp, t)
    this.bati = [...this.bourg.pieces, ...this.bourg.bati, ...this.tentes]
    m.poser('camp', this.camp.m)
    this.flotte = navires(v)

    const r = this.regard
    r.pays = { hauteur: (x, z, d) => (this.bute(x, z) ? -9999 : S.hauteur(t, x, z, d)), eau: mer ? Y_EAU : -999, fond: -99 }
    r.douve = douve
    r.mur = v.mur > 0
    r.mode = 'pied'
    r.placer(ARRIVEE.x, ARRIVEE.z, Math.PI - ARRIVEE.plac)
    r.plac = ARRIVEE.plac
    r.psite = -0.12
    r.recul = 4.6

    this.effets = new Effets(m, this.R)
    this.divin = new Divin(m)
    const lieu: Lieu = {
      cx: 0,
      cz: 0,
      rayon: R_MUR,
      versMonde: S.versMonde,
      hauteur: (x, z, n) => Math.max(t === 'colline' ? -99 : Y_DOUVE - 0.45, S.hauteur(t, x, z, n >= 3)),
      gue: t === 'colline' ? -1.6 : Y_DOUVE,
      plan: (n, tours) => tracer(n, tours, []),
      ronde: (n) => RONDE[n],
      porte: 0,
      brigands: this.bourg.brigands,
    }
    this.divin.installer({ rayon: R_MUR, hauteur: (x, z) => lieu.hauteur(x, z, v.mur), versMonde: S.versMonde })
    this.bataille = new Bataille(
      { files: this.files, divin: this.divin, foudroyer: (x, z) => this.divin.foudroyer(x, z), gerbe: this.effets.gerbe, temps: () => this.t, chef: () => (r.mode === 'pied' ? r : null), parle: () => this.parle, obstacles: () => r.obstacles, oeil: () => this.oeil },
      lieu,
    )
  }
  private bati: S.Emprise[]
  private tentes: S.Emprise[]
  private oeil: V3 | null = null
  /** à qui le chef parle */
  parle: string | null = null

  changer(m: Mode): void {
    this.regard.changer(m)
    if (m === 'survol') this.recentrer()
  }
  recentrer(): void {
    const r = this.regard
    r.but = { ...CIEL, lacet: CIEL.lacet + Math.round((r.but.lacet - CIEL.lacet) / 6.283) * 6.283 }
  }

  private arrive = false
  /** la colonne a marché pendant qu'on taillait la pierre : le chef paraît juste derrière elle, face à l'ennemi */
  private arriver(exp: ExpeditionEnCours): void {
    this.arrive = true
    const l = exp.battle.fighters.filter((f) => f.camp === 'attaque' && f.type !== 'belier' && f.type !== 'char' && f.etat !== 'mort' && f.etat !== 'fuite').map((f) => S.versMonde(f.x, f.y))
    if (!l.length) return
    const mx = l.reduce((a, p) => a + p[0], 0) / l.length
    const mz = (l.reduce((a, p) => a + p[1], 0) / l.length) * (mx > R_MUR + 4 ? 1 : 0.4)
    const r = this.regard
    // rouvrir la vue en pleine mêlée ramène au milieu d'elle, pas au pied du mur
    if ((exp.battle.breche || this.v.mur === 0 || exp.intention === 'secours') && Math.hypot(mx, mz) < 29) {
      const [x, z] = [Math.max(9, Math.min(22, mx + 7)), Math.max(-1.5, Math.min(1.5, mz))]
      r.plac = Math.atan2(mx - x, z - mz)
      r.placer(x, z, Math.PI - r.plac)
      return
    }
    // derrière les siens, face à la porte, et toujours hors du fossé
    const dos = mx > R_MUR + 4 ? Math.atan2(mz, mx - R_MUR) : 0.1
    const [c, q] = [Math.cos(dos), Math.sin(dos)]
    const seuil = this.v.mur >= 3 ? 41 : R_MUR + 3.5
    let d = Math.max(1, ...l.map(([x, z]) => (x - mx) * c + (z - mz) * q)) + 2.2
    while (Math.hypot(mx + c * d, mz + q * d) < seuil && d < 60) d += 0.5
    // sans pour autant reculer dans la mer, ni contre une coque qui boucherait la vue
    const gene = (d: number) => S.auLarge(this.v.terrain, mx + c * d, mz + q * d) > -3 || this.flotte.some(([x, z]) => Math.hypot(mx + c * d - x, mz + q * d - z) < 10)
    while (d > 0 && gene(d)) d -= 0.5
    const [x, z] = [mx + c * d, mz + q * d]
    r.plac = Math.atan2(R_MUR - x, z)
    r.placer(x, z, Math.PI - r.plac)
    // il monte avec sa troupe jusqu'en vue de la porte ; la première touche lui rend la main
    r.but2 = [seuil + 2, z * 0.15]
  }

  /** coques et tentes du camp sont hors de la grille des obstacles : on les arrête comme l'eau arrête */
  private bute(x: number, z: number): boolean {
    if (Math.hypot(x, z) < 45) return false
    return (
      this.tentes.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 0.75) ||
      this.flotte.some(([u, v, a, k]) => {
        const [dx, dz] = [x - u, z - v]
        const [l, w] = [(dx * Math.sin(a) + dz * Math.cos(a)) / (4.7 * k), (dx * Math.cos(a) - dz * Math.sin(a)) / (1.35 * k)]
        return l * l + w * w < 1
      })
    )
  }

  private modeler(p: Piece, ruine: boolean): Atelier {
    const a = new Atelier(new Maillage(p.id.length * 7 + p.id.charCodeAt(0) + (ruine ? 50 : 0)))
    ;(ruine ? p.ruine : p.debout)(a)
    return a
  }

  private accorder(s: Etat, exp: ExpeditionEnCours, dt: number): void {
    const change = (k: string, v: string): boolean => {
      if (this.cles[k] === v) return false
      this.cles[k] = v
      return true
    }
    const { v, m, bourg } = this
    const r = this.regard
    if (change('saison', s.saison)) {
      const douve = v.mur >= 3
      const sol = S.dessinerSol(v.terrain, v.mur, bourg.dalle, this.bati)
      m.poserSol(sol.px, SOL_PX)
      const semis = S.semer(v.terrain, v.id.length * 13 + v.id.charCodeAt(0), douve, s.saison, sol, bourg.arbres, this.bati)
      for (const [k, d] of Object.entries(semis)) {
        if ((B.ESSENCES as readonly string[]).includes(k)) m.grouper(k, B.plante(k as B.Essence, s.saison))
        m.repartir(k, d, d.length / 12, true)
      }
    }
    const breche = exp.battle.breche && v.mur > 0
    // qui vient délivrer trouve la porte forcée ; qui vient piller la trouve close
    const barree = !breche && !exp.result
    r.barree = barree
    // le mur se dégrade par tiers : le rebâtir à chaque coup coûterait trop cher
    const q = exp.battle.secteurs[0]
    const mal = v.mur > 0 && q && !breche ? Math.min(2, Math.floor((1 - q.hp / q.max) * 3)) : 0
    if (change('murs', `${breche}/${barree}/${mal}`) && v.mur > 0) {
      const br = breche ? [0] : []
      const murs = batirRemparts(v.mur, 0, br, barree, mal ? [[0, 0.5, mal * 0.4]] : [])
      pavoiser(murs.m)
      this.murs = murs
      m.poser('murs', murs.m)
      r.ronde = tracer(v.mur, 0, br)
    }
    let neuf = false
    const premier = !this.debout.size && !this.ruines.size
    for (const p of bourg.pieces) {
      const o = exp.ouvrages?.find((q) => q.id === p.id)
      const tombe = !!o && o.hp <= 0
      if (!tombe && !this.debout.has(p.id)) {
        const a = this.modeler(p, false)
        this.debout.set(p.id, a)
        m.poser(`p-${p.id}`, a.m)
        neuf = true
      }
      if (tombe && !this.ruines.has(p.id) && !this.chutes.has(p.id)) {
        this.chutes.set(p.id, premier ? CHUTE : 0)
        if (!premier) this.bataille.ebouler(p.x, p.z, p.r * 0.8, p.h, !MACONNES.test(p.id))
      }
      const c = this.chutes.get(p.id)
      if (c === undefined) continue
      const u = Math.min(1, (c + dt) / CHUTE)
      const obj = m.objet(`p-${p.id}`)
      if (obj) obj.chute = c + dt
      // la ruine paraît quand la poussière cache l'échange
      if (u > 0.32 && !this.ruines.has(p.id)) {
        const a = this.modeler(p, true)
        this.ruines.set(p.id, a)
        this.debout.delete(p.id)
        m.poser(`r-${p.id}`, a.m)
        neuf = true
      }
      if (u >= 1) {
        m.poser(`p-${p.id}`, null)
        this.chutes.delete(p.id)
      } else this.chutes.set(p.id, c + dt)
    }
    if (neuf) r.obstacles = new Obstacles([this.fixe.m, this.camp.m, ...[...this.debout.values(), ...this.ruines.values()].map((d) => d.m)])
    const al = assainirAllure(s.dynastie.allure)
    if (change('chef', JSON.stringify(al))) {
      m.grouper('chef', G.incarner(G.avecFinesse(3, () => G.habiller(al))))
      this.teinteChef = hex(al.tunique).map((c) => c / 255)
    }
  }
  private murs: Decor | null = null

  private ecouter(): Allie | null {
    const r = this.regard
    if (r.mode !== 'pied') return null
    let mieux: Allie | null = null
    let dm = 2.1
    for (const [id, g] of this.bataille.gens) {
      if (Math.abs(g.p[1] - r.py) > 1.5) continue
      const dx = g.p[0] - r.px
      const dz = g.p[2] - r.pz
      const d = Math.hypot(dx, dz)
      const face = (dx * Math.sin(r.corps) + dz * Math.cos(r.corps)) / Math.max(0.01, d)
      const k = d * (1.25 - face * 0.25)
      if ((face > 0.15 || d < 0.8) && k < dm) {
        dm = k
        mieux = { id, unite: g.unite, heros: g.heros }
      }
    }
    return mieux
  }
  /** où se tient la tête d'un des nôtres */
  tete(id: string): V3 | null {
    const p = this.bataille.gens.get(id)?.p
    return p ? [p[0], p[1] + 1.5, p[2]] : null
  }

  image(ms: number, w: number, h: number): void {
    const s = useGame.getState()
    const exp = s.expedition
    if (!exp || exp.villageId !== this.v.id) return
    if (!this.pret) {
      if (!this.divin.preparer() || !this.m.pret()) return
      this.pret = true
      this.dernier = 0
    }
    const brut = this.dernier ? ms - this.dernier : 16
    this.dernier = ms
    const dt = Math.min(0.06, brut / 1000)
    this.t += dt
    this.doser(brut)
    const dpr = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)
    this.m.dimensionner(w * dpr, h * dpr, Math.min(this.echelle, Math.sqrt(4.6e6 / (w * h * dpr * dpr))))
    // le store bat à 4 Hz : on prolonge son horloge entre deux battements
    if (this.horloge.tic !== s.lastSeen) this.horloge = { tic: s.lastSeen, a: ms }
    const now = s.lastSeen + Math.min(400, ms - this.horloge.a)
    this.amb = { ...ambianceDe(this.heure ?? phaseJour(now, s.createdAt, DAY_MS), s.saison, s.meteo), plage: S.plageDe(this.v.terrain) }
    this.accorder(s, exp, dt)

    if (!this.arrive) this.arriver(exp)
    const F = this.files
    for (const f of Object.values(F)) f.vider()
    this.divin.observer(s, exp.battle, now, null)
    this.bataille.image(s, dt, now, { b: exp.battle, n: this.v.mur, tours: 0, gagne: exp.result ? (exp.result.victoire ? 'attaque' : 'defense') : null })
    const { t } = this
    const r = this.regard
    this.drape.avancer([r.px, r.py, r.pz], r.corps, 1.06, this.amb.vent, dt)
    this.m.cape = this.drape.ecarts
    if (r.mode !== 'pied' || r.visible) F.chef.mettre(r.px, r.py, r.pz, r.corps, this.teinteChef, 1.06, (r.foulee - t * 7.5 * (0.4 + r.allure)) % (Math.PI * 2), r.allure, 0)
    this.proche = this.ecouter()
    for (const [x, z, a, k] of this.flotte) {
      // échouée, la coque ne bouge plus ; au mouillage, elle suit la houle
      const fond = S.lit(this.v.terrain, x, z)
      F.navire.mettre(x, Math.max(fond + 0.1, Y_EAU + Math.sin(t * 0.9 + x * 0.3 + z * 0.2) * 0.07), z, a, [1, 1, 1], k)
    }
    const lumieres: Quad[] = []
    const fumees: Quad[] = []
    for (const d of [this.fixe, this.camp, this.murs, ...this.debout.values(), ...this.ruines.values()]) {
      if (!d) continue
      lumieres.push(...d.feux)
      fumees.push(...d.fumees)
    }
    // à demi rasé, un ouvrage brûle avant de tomber
    for (const o of exp.ouvrages ?? []) {
      const p = this.bourg.pieces.find((q) => q.id === o.id)
      const part = o.hp / o.max
      if (!p || part <= 0 || part > 0.55) continue
      const k = 0.5 + (0.55 - part) * 1.6
      for (let i = 0; i < 3; i++) {
        const a = i * 2.3 + p.x
        const [x, z] = [p.x + Math.cos(a) * p.r * 0.45, p.z + Math.sin(a) * p.r * 0.45]
        const y = p.h * (0.28 + i * 0.16)
        F.brasier.mettre(x, y, z, a, [1, 1, 1], k * Math.min(1.5, 0.6 + p.r * 0.25), i)
        if (!i) lumieres.push([x, y + 0.5, z, 3.2 * k])
      }
      fumees.push([p.x, p.h * 0.7, p.z, 2.1])
    }
    for (const [k, f] of Object.entries(F)) this.m.repartir(k, f.d, f.n)
    this.effets.avancer(dt, this.amb.vent, fumees, this.oeil)
    if (s.meteo === 'orage' && this.R() < dt * 0.11) this.divin.foudroyer((this.R() - 0.5) * 160, -70 - this.R() * 60)
    this.divin.image(dt, this.amb.vent)
    this.amb = this.divin.ciel(this.amb)

    lireManette(r, dt, !s.panel && !s.popOuvert)
    const cam = this.divin.trembler(r.camera(dt, w / h), w / h)
    this.oeil = cam.oeil
    this.m.feux = foyers(lumieres, cam.oeil[0] * 0.35 + cam.cible[0] * 0.65, cam.oeil[2] * 0.35 + cam.cible[2] * 0.65)
    this.m.pied = this.regard.mode === 'pied' ? [this.regard.px, this.regard.py, this.regard.pz] : [0, -99, 0]
    this.m.rendre(cam, this.amb, t)
  }

  /** même réglage que la cité : le temps de la carte graphique d'abord, la cadence à défaut */
  private doser(ms: number): void {
    if (this.echelon < 0) this.graduer(ECHELONS.findIndex(([q]) => q === this.m.qualite) + (this.m.qualite === 3 ? 2 : 0))
    if (ms > 250) return
    this.mesures.push(ms)
    if (this.mesures.length < 50) return
    const tri = this.mesures.sort((a, b) => a - b)
    this.duree = tri[25]
    this.mesures = []
    if (this.m.force) return
    const { gpu } = this.m
    // une carte au repos baisse sa fréquence, et son chrono compte l'attente de l'écran : tant que la cadence tient, rien ne presse
    // au-dessus de x1, une image qui déborde du balayage de l'écran coûte la moitié de la cadence : la finesse ne le vaut pas
    this.rythme = Math.min(this.rythme, this.duree)
    const saute = this.echelle > 1 && this.duree > Math.max(this.rythme, 6) * 1.5
    const lent = gpu === null ? this.duree > 23 : gpu > 9 && (this.duree > 19.5 || saute)
    if (lent && this.echelon < ECHELONS.length - 1) {
      this.plafond = this.echelon + 1
      this.graduer(this.echelon + 1)
    } else if (gpu !== null && this.duree < 19.5 && this.echelon > this.plafond) {
      const surface = (ECHELONS[this.echelon - 1][1] / ECHELONS[this.echelon][1]) ** 2
      if (Math.min(gpu, this.duree) * surface < 11) this.graduer(this.echelon - 1)
    }
  }
  private graduer(i: number): void {
    this.echelon = i
    this.echelle = ECHELONS[i][1]
    this.m.regler(ECHELONS[i][0])
    this.m.oublierMesures()
  }

  projeter(p: V3): [number, number, number, number] {
    return projeter(this.m.vp, p)
  }
  /** le point du sol sous le pointeur, à hauteur des pieds du chef */
  viserSol(nx: number, ny: number): [number, number] | null {
    const inv = inverse(this.m.vp)
    const a = projeter(inv, [nx, ny, -1])
    const b = projeter(inv, [nx, ny, 1])
    const r = this.regard
    const u = (r.py - a[1]) / (b[1] - a[1])
    if (!(u > 0 && u < 1)) return null
    const x = a[0] + (b[0] - a[0]) * u
    const z = a[2] + (b[2] - a[2]) * u
    return Math.hypot(x - r.px, z - r.pz) < 45 ? [x, z] : null
  }
  detruire(): void {
    this.m.detruire()
  }
}
