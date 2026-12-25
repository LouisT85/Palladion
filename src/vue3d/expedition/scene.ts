import { Traine } from '../traine'
import { alea } from '../../components/map/alea'
import { phaseJour } from '../../components/map/Terrain'
import { assainirAllure } from '../../game/allure'
import { DAY_MS } from '../../game/data'
import { VILLAGES_PAR_ID } from '../../game/expeditions'
import { useGame, type ExpeditionEnCours } from '../../game/store'
import type { Fighter, HeroId, UnitId } from '../../game/types'
import { border } from '../abords'
import { ambianceDe } from '../ambiance'
import { Barres } from '../barres'
import { Bataille, type Lieu } from '../bataille'
import { enMer, navire, RONDE, type Decor } from '../cite'
import { Atelier } from '../cite/commun'
import { Finitions } from '../cite/finitions'
import { tracer } from '../cite/murs'
import { remparer } from '../cite/relais'
import { souches } from '../cite/vie'
import { Divin } from '../divin'
import { MODELES } from '../engins'
import { File12 } from '../file'
import { C, hex, Maillage, PAS } from '../maillage'
import { borne, bruit, inverse, lisse, projeter, type V3 } from '../maths'
import { Moteur, type Ambiance, type Camera } from '../moteur'
import { Obstacles } from '../obstacles'
import * as G from '../personnages'
import * as B from '../plantes'
import { Dosage, tailler } from '../dosage'
import { lireManette } from '../manette'
import { Ouverture, PATIENCE } from '../ouverture'
import { promener, Regard, type Mode, type Pose } from '../regard'
import { Relief } from '../suivi'
import { CARREAUX, daller } from '../rues'
import { maillerDouve, R_MUR, SOL_PX, Y_DOUVE, Y_EAU } from '../terrain'
import { Vies } from '../vies'
import { Haies, pave, VARIANTES } from '../voirie'
import { bourgDe, camper, hauteurPiece, navires, type Bourg, type Piece } from './decor'
import { Demolition } from './demolition'
import { modeler } from './etats'
import { peindrePays } from './campagne'
import { Effets, foyers } from './effets'
import { Escorte, type Homme } from './escorte'
import { bornes, laisse, VIVANTS, vivants } from './parures'
import * as S from './site'
import { orner, voirieDe, type Plan } from './voie'

type Etat = ReturnType<typeof useGame.getState>
type Quad = [number, number, number, number]
type Allie = { id: string; unite: UnitId; heros?: HeroId }

/** d'où l'on regarde l'assaut : la porte au premier plan, la place derrière */
export const CIEL: Pose = { x: 14, y: 2, z: 2, lacet: 0.75, site: 0.42, dist: 78 }
/** le chef arrive avec sa colonne et regarde la porte */
const ARRIVEE = { x: 66, z: 11, plac: -1.25 }
/** toutes les files d'exemplaires : ce que la mêlée réclame, et ce que le site y ajoute */
export const FILES = ['chef', 'navire', 'brasier', 'sac', 'civil', 'civil~', ...MODELES.map(([k]) => k)]
/** aux tours d'une place ennemie, nos fanions bleus n'ont rien à faire */
function pavoiser(m: Maillage): void {
  const b = m.tampon()
  for (let o = 16; o < m.n * PAS; o += PAS) if (b[o] === 0x3d && b[o + 1] === 0x66 && b[o + 2] === 0x88) b.set(C.rouge, o)
}
const abattu = (exp: ExpeditionEnCours, id: string): boolean => (exp.ouvrages?.find((o) => o.id === id)?.hp ?? 1) <= 0
/** jusqu'où l'on distingue l'arête abattue d'un pavé, au palier 2 */
const PRES = 15

/** le bras de fer devant une place étrangère, tel que le moteur de bataille le calcule */
export class SceneExpedition {
  readonly m: Moteur
  readonly regard = new Regard()
  pret = false
  readonly dosage: Dosage
  get duree(): number {
    return this.dosage.duree
  }
  heure: number | null = null
  /** le soldat à portée de voix */
  proche: Allie | null = null
  readonly bourg: Bourg
  private v
  private files: Record<string, File12> = {}
  private bataille: Bataille
  private effets: Effets
  readonly divin: Divin
  /** le chef suit ses hommes de lui-même */
  readonly escorte: Escorte
  private R = alea(5)
  private t = 0
  private dernier = 0
  private horloge = { tic: 0, a: 0 }
  private cles: Record<string, string> = {}
  private amb!: Ambiance
  private teinteChef = [1, 1, 1]
  /** la vie que l'on voit au mur et aux ouvrages : `pan:0`, `bat:donjon`… Tout ce qui se défait la suit, jamais celle du moteur */
  readonly vies = new Vies()
  /** ce qui se défait, tombe et brûle : voir demolition.ts */
  readonly demolition: Demolition
  private fixe = new Atelier(new Maillage(31))
  private camp = new Atelier(new Maillage(32))
  /** ce qui dépend de la saison au pied des maisons, et les troncs de la place, que l'on ne dessine pas */
  private cours = new Atelier(new Maillage(33))
  private troncs = new Maillage(1)
  private flotte: Quad[] = []
  /** le petit mobilier des maisons, que l'on ne voit que de près */
  private finitions: Finitions

  constructor(canvas: HTMLCanvasElement, exp: ExpeditionEnCours) {
    const v = (this.v = VILLAGES_PAR_ID[exp.villageId])
    const t = v.terrain
    const m = (this.m = new Moteur(canvas))
    this.dosage = new Dosage(m)
    this.dosage.regarder('expedition')
    this.finitions = new Finitions(m)
    for (const k of FILES) this.files[k] = new File12()
    const douve = v.mur >= 3
    this.bourg = bourgDe(v)
    this.taches.set('place', this.batir())

    const r = this.regard
    r.pays = { hauteur: (x, z, d) => (this.bute(x, z) ? -9999 : S.hauteur(t, x, z, d)), eau: S.maillerMer(t) ? Y_EAU : -999, fond: -99 }
    r.douve = douve
    r.mur = v.mur > 0
    r.mode = 'pied'
    r.placer(ARRIVEE.x, ARRIVEE.z, Math.PI - ARRIVEE.plac)
    r.plac = ARRIVEE.plac
    r.psite = -0.12
    r.recul = 4.6

    this.effets = new Effets(m, this.R)
    this.divin = new Divin(m)
    this.demolition = new Demolition({ m, vies: this.vies, gerbe: this.effets.gerbe, nuage: this.effets.nuage, ebouler: (...a) => this.bataille.ebouler(...a), tombe: (p) => this.taches.set(`carte-${p.id}`, this.recarter(p)) }, v, this.bourg.pieces)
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
      { files: this.files, divin: this.divin, foudroyer: (x, z) => this.divin.foudroyer(x, z), gerbe: this.effets.gerbe, temps: () => this.t, chef: () => (r.mode === 'pied' ? r : null), parle: () => this.parle, obstacles: () => r.obstacles, oeil: () => this.oeil,
        perils: () => this.demolition.dangers(), impact: (sur, x, y, z, sorte, part) => this.encaisser(sur, x, y, z, sorte, part) },
      lieu,
    )
    this.barres = m.barres = new Barres(m.gl, { vivants: () => this.bataille.vivants(), vies: this.bataille.vies, viesOuvrages: this.vies, qui: (id) => this.bataille.qui(id) })
    this.barres.nous = 'attaque'
    // ce côté-ci du mur, ou l'autre une fois la porte tombée
    const dedans = (x: number, z: number) => v.mur > 0 && Math.hypot(x, z) < R_MUR
    const seuil = v.mur >= 3 ? 41 : R_MUR + 3.5
    this.escorte = new Escorte({
      tient: (x, z) => r.tient(x, z) && (!r.barree || dedans(x, z) === dedans(r.px, r.pz)),
      voit: (x0, z0, x1, z1, y) => r.degage(x0, z0, x1, z1, y),
      chemin: (x0, z0, x1, z1) => {
        const sort = dedans(x0, z0)
        const via: [number, number][] = sort === dedans(x1, z1) ? [] : [[seuil, 0], [R_MUR - 4, 0]]
        if (sort) via.reverse()
        // déjà engagé sur le pont ou sous la voûte : on ne revient pas sur ses pas pour s'aligner
        if (via.length && Math.abs(z0) < 1.8 && x0 > R_MUR - 4 && x0 < seuil) via.shift()
        const l: [number, number][] = []
        let [x, z] = [x0, z0]
        for (const [i, q] of [...via, [x1, z1] as [number, number]].entries()) {
          // sous la porte on va tout droit
          const pas = via.length && i === via.length - 1 ? q : this.bataille.itineraire(x, z, ...q)
          for (let j = 0; j < pas.length; j += 2) l.push([pas[j], pas[j + 1]])
          ;[x, z] = q
        }
        return l
      },
    })
  }
  /**
   * Ce qui ne tient pas dans une image : la place à bâtir, l'enceinte à refaire, les obstacles à relire. Chacun
   * avance un peu à chaque image, dans l'ordre où on l'a demandé ; une demande neuve remplace l'ancienne du même nom.
   */
  private taches = new Map<string, Generator<void | 'attend', void>>()
  /** travaille `ms` millisecondes au plus ; vrai s'il ne reste rien à faire */
  private travailler(ms: number): boolean {
    const fin = performance.now() + ms
    for (const [k, g] of this.taches) {
      for (;;) {
        const q = g.next()
        if (q.done && this.taches.get(k) === g) this.taches.delete(k)
        if (q.done || q.value === 'attend') break
        if (performance.now() >= fin) return false
      }
      if (performance.now() >= fin) break
    }
    return !this.taches.size
  }
  /** ce que toute place demande, quelle que soit la saison ; d'un trait, le rideau restait figé une demi-seconde */
  private *batir(): Generator<void, void> {
    const { m, v, bourg } = this
    const t = v.terrain
    for (const [k, f, ombre] of MODELES) {
      m.grouper(k, f(), ombre)
      yield
    }
    // ceux qui poussent les béliers
    m.grouper('civil', G.incarner(G.personnage('civil')))
    m.grouper('civil~', G.incarner(G.avecFinesse(0, () => G.personnage('civil'))))
    yield
    m.grouper('navire', navire())
    m.grouper('rocher', B.rocher())
    m.grouper('touffe', B.touffe(), false, undefined, [0, 28])
    m.grouper('touffe~', B.touffe(true), false, undefined, [28, 1e9])
    yield
    // les pierres, les fleurs et les clôtures de nos routes, puis ce que ce pays-ci a de plus
    border(m)
    yield
    // ici la troupe est partout dans l'image, et c'est elle qui coûte : la pierre passe plus tôt à son modèle léger
    for (let i = 0; i < VARIANTES; i++) {
      m.grouper(`pave${i}`, pave(i, true), true, undefined, [0, PRES])
      m.grouper(`pave${i}~`, pave(i, false), false, undefined, [PRES, 1e9])
      yield
    }
    for (const [k, a, ombre, bande] of [...bornes(), ...(t === 'cote' || t === 'ile' ? laisse() : [])]) m.grouper(k, a, ombre, undefined, bande)
    yield
    if (t !== 'ile') m.poserPays(peindrePays(t))
    const feu = new Atelier(new Maillage(3))
    feu.flamme(0, 0, 0, 1, 0)
    m.grouper('brasier', feu.m, false)
    yield
    const douve = v.mur >= 3
    const mer = S.maillerMer(t)
    if (mer) m.poserEau('mer', ...mer)
    // sur l'éperon, le fossé est sec : l'eau n'y monterait pas
    if (douve && t !== 'colline') m.poserEau('douve', ...maillerDouve())
    yield
    bourg.fixe(this.fixe)
    yield
    m.poser('bourg', this.fixe.m)
    yield
    this.tentes = camper(this.camp, t)
    this.bati = [...bourg.pieces, ...bourg.bati, ...this.tentes]
    m.poser('camp', this.camp.m)
    yield
    this.plan = voirieDe(v, [...bourg.pieces, ...bourg.bati])
    yield
    const sol = S.maillerTerrain(t, douve, this.plan)
    yield
    m.poser('terrain', sol)
    yield
    yield* this.daller()
    this.flotte = navires(v)
    m.coques = this.flotte.map(([x, z, a, k]) => enMer('navire', x, z, a, k))
    // chaque ouvrage, debout ou déjà en ruine si l'on rouvre la vue en pleine bataille
    const exp = useGame.getState().expedition
    for (const p of bourg.pieces) {
      const tombe = !!exp && abattu(exp, p.id)
      const a = modeler(p, tombe)
      yield
      this.demolition.poser(p, a, tombe)
      yield
    }
    const sac = new Atelier(new Maillage(4))
    sac.sacs(-0.18, 0, 1)
    m.grouper('sac', sac.m)
    this.dressee = true
  }
  private dressee = false
  /** ce qui arrête les pas a changé : on relit la place, sans arrêter l'image */
  private relire(): void {
    this.taches.set('obstacles', this.relever())
  }
  private *relever(): Generator<void, void> {
    this.regard.obstacles = yield* Obstacles.dresser([this.fixe.m, this.camp.m, this.cours.m, this.troncs, ...this.demolition.murs()])
  }
  /** un ouvrage est à terre : on relit la carte autour de lui, et les soldats en apprennent le nouveau chemin */
  private *recarter(p: Piece): Generator<void, void> {
    const o = this.regard.obstacles
    if (!o) return
    const r = p.r + 4
    const poser = yield* o.relire([p.x - r, p.z - r, p.x + r, p.z + r], [this.fixe.m, this.cours.m, this.troncs, ...this.demolition.murs()])
    // toute la place vient d'être relue : c'est elle qui vaut
    if (this.regard.obstacles !== o) return
    poser()
    yield
    this.regard.obstacles = o.copie()
  }
  /** un coup porte à l'écran : c'est maintenant que la vie baisse, et que cela éclate */
  private encaisser(sur: string, x: number, y: number, z: number, sorte: Parameters<Demolition['impact']>[4], part: number): void {
    const id = this.demolition.impact(sur, x, y, z, sorte) ?? sur
    this.vies.porter(id, part || 1)
  }
  /** ce que le moteur a compté ; la vue le paiera coup par coup */
  private compterVies(exp: ExpeditionEnCours, dt: number): void {
    exp.battle.secteurs.forEach((q, i) => this.vies.dire(`pan:${i}`, q.max > 0 ? q.hp / q.max : 0))
    for (const o of exp.ouvrages ?? []) this.vies.dire(`bat:${o.id}`, o.max > 0 ? o.hp / o.max : 0)
    this.vies.avancer(dt, !!exp.result)
  }
  /** d'où l'on frappera un ouvrage : chacun y a déjà sa place, voir Bataille.but */
  private fronts(exp: ExpeditionEnCours, p: Piece): [number, number][] {
    return exp.battle.fighters.filter((f) => f.camp === 'attaque' && f.type !== 'archer' && f.type !== 'frondeur' && f.type !== 'belier').slice(0, 7).map((f) => {
      const a = f.seed * Math.PI * 14
      return [p.x + Math.cos(a) * (p.r + 0.4), p.z + Math.sin(a) * (p.r + 0.4)]
    })
  }
  /** tous ceux qui tiennent debout, là où on les voit */
  private hommes(exp: ExpeditionEnCours): Homme[] {
    return exp.battle.fighters.flatMap((f) => {
      const p = f.etat === 'mort' || f.etat === 'fuite' ? null : this.bataille.ou(f.id)
      return p ? [{ id: f.id, p, nous: f.camp === 'attaque', choc: f.etat === 'melee' || f.etat === 'siege', engin: f.type === 'belier' || f.type === 'char' }] : []
    })
  }
  /** où va la colonne : la porte tant qu'elle tient, puis le cœur de la place */
  private vise: { quand: number; ou: [number, number] } = { quand: -9, ou: [0, 0] }
  private objectif(exp: ExpeditionEnCours): [number, number] {
    // relu trois fois par seconde : un ouvrage ne tombe pas plus vite
    if (this.t - this.vise.quand > 0.35) this.vise = { quand: this.t, ou: this.viserOuvrage(exp) }
    return this.vise.ou
  }
  private viserOuvrage(exp: ExpeditionEnCours): [number, number] {
    if (this.regard.barree && this.v.mur > 0) return [R_MUR, 0]
    const l = (exp.ouvrages ?? []).filter((o) => o.hp > 0).flatMap((o) => this.bourg.pieces.filter((q) => q.id === o.id).map((p) => ({ p, coeur: !!o.coeur })))
    // l'ouvrage que les nôtres frappent en ce moment ; à défaut, le cœur de la place
    const coups = this.hommes(exp).filter((h) => h.nous && h.choc)
    const presde = ({ p }: (typeof l)[number]) => coups.filter((h) => Math.hypot(h.p[0] - p.x, h.p[2] - p.z) < p.r + 2.5).length
    const p = l.map((q) => ({ ...q, n: presde(q) })).sort((a, b) => b.n - a.n || Number(b.coeur) - Number(a.coeur))[0]?.p
    return p ? [p.x, p.z] : [0, 0]
  }
  private bati: S.Emprise[] = []
  private plan!: Plan
  private tentes: S.Emprise[] = []
  private oeil: V3 | null = null
  private cape = new Traine()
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
  }

  /** coques et tentes du camp sont hors de la grille des obstacles : on les arrête comme l'eau arrête */
  private bute(x: number, z: number): boolean {
    if (Math.hypot(x, z) < 45) return false
    return (
      (this.solides.get(Math.floor(x / 2) * 1000 + Math.floor(z / 2)) ?? []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r) ||
      this.tentes.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 0.75) ||
      this.flotte.some(([u, v, a, k]) => {
        const [dx, dz] = [x - u, z - v]
        const [l, w] = [(dx * Math.sin(a) + dz * Math.cos(a)) / (4.7 * k), (dx * Math.cos(a) - dz * Math.sin(a)) / (1.35 * k)]
        return l * l + w * w < 1
      })
    )
  }

  /** troncs et murets, rangés par carré de deux pas : on en interroge un par foulée */
  private solides = new Map<number, S.Emprise[]>()
  private ranger(l: readonly S.Emprise[]): void {
    this.solides.clear()
    for (const p of l)
      for (let i = Math.floor((p.x - p.r) / 2); i <= Math.floor((p.x + p.r) / 2); i++)
        for (let j = Math.floor((p.z - p.r) / 2); j <= Math.floor((p.z + p.r) / 2); j++) {
          const k = i * 1000 + j
          this.solides.set(k, [...(this.solides.get(k) ?? []), p])
        }
  }

  /** la place dallée pierre à pierre : à neuf dans son lit, ou de vieilles dalles que l'herbe a disjointes, posées sur la terre */
  private *daller(): Generator<void, void> {
    const { m, plan, bourg } = this
    const { belle, teinte } = plan.voie
    // sous un temple, un donjon, une maison, nulle dalle ne se voit
    const caches = [...bourg.pieces, ...bourg.bati].filter((p) => p.r > 2.1)
    const l = plan.places.length ? yield* daller(plan, (p) => {
      const [x, z] = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]
      return caches.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 0.6) || (!belle && bruit(x * 0.42 + 9, z * 0.42 + 4) + 0.16 * Math.max(Math.abs((x - plan.places[0].x) / plan.places[0].w), Math.abs((z - plan.places[0].z) / plan.places[0].d)) * 2 > 0.62)
    }, (x, z) => Math.max(lisse(3.4, 0.6, Math.abs(z - 1)), 0.4 * bruit(x * 0.4, z * 0.4))) : []
    for (let i = 0; i < CARREAUX; i++) {
      if (!l[i]) continue
      yield
      const d = new Float32Array([l[i].x, belle ? 0 : 0.028, l[i].z, 0, ...teinte, 1, 1, 1, 0, 0])
      for (const [k, a, bande] of [[`dalles${i}`, l[i].pres, [0, PRES]], [`dalles${i}~`, l[i].loin, [PRES, 1e9]]] as const) {
        m.grouper(k, a, false, undefined, [...bande])
        m.repartir(k, d, 1, true)
      }
    }
  }

  /** ce que la saison change : le sol, ce qui y pousse, le désordre des cours */
  private *semer(saison: Etat['saison']): Generator<void, void> {
    const { v, m, bourg } = this
    const sol = (this.sol ??= yield* S.dessinerSol(v.terrain, v.mur, this.plan, this.bati))
    yield
    m.poserSol(sol.px, SOL_PX)
    yield
    const brut = S.semer(v.terrain, v.id.length * 13 + v.id.charCodeAt(0), v.mur >= 3, saison, sol, bourg.arbres, this.bati)
    yield
    const { semis, solides } = orner(v, saison, sol, this.bati, brut)
    yield
    this.ranger(solides)
    for (const [k, a, ombre, bande] of vivants(saison, (e) => VIVANTS.some((f) => f === e) && Object.keys(semis).some((q) => q.startsWith(e)))) m.grouper(k, a, ombre, undefined, bande)
    yield
    if (semis.ble) {
      m.grouper('ble', B.moisson(saison), false, undefined, [0, 26])
      m.grouper('ble~', B.moisson(saison, true), true, undefined, [26, 1e9])
      yield
    }
    for (const [k, d] of Object.entries(semis)) {
      if ((B.ESSENCES as readonly string[]).includes(k))
        for (const [q, a, bande] of B.modeler(k as B.Essence, saison)) {
          m.grouper(q, a, true, undefined, bande)
          yield
        }
      for (const [q, v] of B.partager(k, d)) m.repartir(q, v, v.length / 12, true)
    }
    yield
    this.regard.haies = new Haies(semis)
    // l'œil de l'escorte évite aussi les branches
    this.regard.relief = new Relief()
    this.regard.relief.planter(semis)
    this.cours = new Atelier(new Maillage(33))
    bourg.parure(this.cours, saison)
    yield
    m.poser('cours', this.cours.m.n ? this.cours.m : null)
    this.pousse = saison
    // les arbres de la place arrêtent le pas comme le reste
    this.troncs = souches(Object.fromEntries(Object.entries(semis).map(([k, d]) => [k, d.filter((_, i) => Math.hypot(d[i - (i % 12)], d[i - (i % 12) + 2]) < 33)])))
    this.relire()
  }
  /** la terre ne change pas avec la saison : on ne la peint qu'une fois */
  private sol: S.PlanSol | null = null
  /** la saison que montrent les cours */
  private pousse = ''

  private *murer(...o: Parameters<typeof remparer>): Generator<void | 'attend', void> {
    const murs = yield* remparer(...o)
    pavoiser(murs.m)
    yield
    this.murs = murs
    this.m.poser('murs', murs.m)
  }

  private accorder(s: Etat, exp: ExpeditionEnCours, dt: number): void {
    const change = (k: string, v: string): boolean => {
      if (this.cles[k] === v) return false
      this.cles[k] = v
      return true
    }
    const { v, m, bourg } = this
    const r = this.regard
    if (change('saison', s.saison)) this.taches.set('saison', this.semer(s.saison))
    const breche = exp.battle.breche && v.mur > 0
    // qui vient délivrer trouve la porte forcée ; qui vient piller la trouve close
    const barree = !breche && !exp.result
    r.barree = barree
    // le mur se dégrade par tiers : le rebâtir à chaque coup coûterait trop cher
    const q = exp.battle.secteurs[0]
    const mal = v.mur > 0 && q && !breche ? Math.min(2, Math.floor((1 - this.vies.vue('pan:0')) * 3)) : 0
    if (change('murs', `${breche}/${barree}/${mal}`) && v.mur > 0) {
      const br = breche ? [0] : []
      this.taches.set('murs', this.murer(v.mur, br, barree, mal ? [[0, 0.5, mal * 0.4]] : []))
      r.ronde = tracer(v.mur, 0, br)
    }
    if (this.pret) {
      if (change('etats', 'demandés')) this.demolition.preparer((p) => this.fronts(exp, p))
      this.demolition.accorder(dt, this.t < 1.2)
    }
    // il vient après les murs, et tombe avec eux
    this.finitions.montrer('bourg', '', true, () => this.fixe)
    if (this.pousse) this.finitions.montrer('cours', this.pousse, true, () => this.cours)
    for (const p of bourg.pieces) this.finitions.montrer(p.id, '', !!this.demolition.intact(p.id), () => this.demolition.intact(p.id))
    const al = assainirAllure(s.dynastie.allure)
    if (change('chef', JSON.stringify(al))) {
      m.grouper('chef', G.incarner(G.avecFinesse(m.qualite > 2 ? 3 : 2, () => G.habiller(al))))
      this.teinteChef = hex(al.tunique).map((c) => c / 255)
    }
  }
  private murs: Pick<Decor, 'feux' | 'fumees'> | null = null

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
      const prets = [this.dresser(s, exp), this.divin.preparer(), this.m.pret()]
      if (prets.includes(false)) return this.ouverture.chantier(ms)
      if (!this.etalonner(ms, w, h, exp)) return
      this.tirer(ms, w, h, exp)
      const { prise } = this
      if (prise) {
        this.m.repeter(prise.cam, this.amb, prise.t)
        this.dosage.devancer(() => this.m.dimensionner(...tailler(w, h, this.dosage.echelle, devicePixelRatio)), () => this.m.rendre(prise.cam, this.amb, prise.t), () => this.m.finir())
      }
      this.pret = true
      this.dernier = 0
    }
    this.tirer(ms, w, h, exp)
  }
  /** bâtit derrière le rideau pendant que la carte compile ; dix millisecondes par image laissent la page répondre, voir Scene3D.dresser */
  private dresser(s: Etat, exp: ExpeditionEnCours): boolean {
    const t = performance.now()
    const budget = Math.min(70, Math.max(10, (t - this.passage) * 0.66))
    this.passage = t
    if (!this.travailler(budget)) return false
    if (!this.dressee) return false
    // la place est là : on la met au goût de la bataille, ce qui peut demander encore de l'ouvrage
    this.compterVies(exp, 0)
    this.accorder(s, exp, 0)
    return !this.taches.size
  }
  private passage = 0
  private essais: Generator<void, void> | null = null
  private prise: { cam: Camera; t: number } | null = null
  ouverture = new Ouverture('La colonne approche…')
  /** comme dans la cité : la première fois, on mesure derrière le rideau ce que cette carte sait faire ici */
  private etalonner(ms: number, w: number, h: number, exp: ExpeditionEnCours): boolean {
    if (!this.essais) {
      const mesurer = this.dosage.ignore(this.m.puce, w * h * devicePixelRatio ** 2, ['expedition'])
      if (!this.ouverture.tailler(ms, this.m.aPolir, mesurer ? PATIENCE.mesure : this.m.chronometree ? PATIENCE.ordinateur : PATIENCE.telephone)) return false
      if (!mesurer) return true
      this.tirer(ms, w, h, exp)
      this.essais = this.dosage.etalonner([{ vue: 'expedition', dessiner: (k) => this.prise && this.m.rendre(promener(this.prise.cam, k), this.amb, this.prise.t + k / 60) }], () => this.m.dimensionner(...tailler(w, h, this.dosage.echelle, devicePixelRatio)), () => this.m.finir())
    }
    this.ouverture.mesurer()
    if (!this.essais.next().done) return false
    this.essais = null
    return true
  }

  private tirer(ms: number, w: number, h: number, exp: ExpeditionEnCours): void {
    const s = useGame.getState()
    const brut = this.dernier ? ms - this.dernier : 16
    this.dernier = ms
    const dt = borne(brut / 1000, 0, 0.06)
    this.t += dt
    // tant qu'on se bat, on ne tente pas plus beau : changer de palier arrête l'image un instant, et c'était au milieu de la mêlée
    if (this.dosage.charge && exp.result) this.dosage.conclure()
    this.dosage.charge = !exp.result
    this.dosage.doser(brut)
    this.m.dimensionner(...tailler(w, h, this.dosage.echelle, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1))
    // le store bat à 4 Hz : on prolonge son horloge entre deux battements
    if (this.horloge.tic !== s.lastSeen) this.horloge = { tic: s.lastSeen, a: ms }
    const now = s.lastSeen + Math.min(400, ms - this.horloge.a)
    this.amb = { ...ambianceDe(this.heure ?? phaseJour(now, s.createdAt, DAY_MS), s.saison, s.meteo), plage: S.plageDe(this.v.terrain) }
    this.compterVies(exp, dt)
    this.accorder(s, exp, dt)
    this.travailler(4)

    if (!this.arrive) this.arriver(exp)
    // le chef marche avant qu'on le dessine : voir Scene3D.image
    lireManette(this.regard, dt, !s.panel && !s.popOuvert)
    this.escorte.image(dt, this.regard, () => this.hommes(exp), this.objectif(exp))
    const cam = this.divin.trembler(this.regard.camera(dt, w / h), w / h)
    this.oeil = cam.oeil
    const F = this.files
    for (const f of Object.values(F)) f.vider()
    this.divin.observer(s, exp.battle, now, null)
    this.bataille.image(s, dt, now, { b: exp.battle, n: this.v.mur, tours: 0, gagne: exp.result ? (exp.result.victoire ? 'attaque' : 'defense') : null })
    const { t } = this
    const r = this.regard
    this.cape.avancer(dt, r.allure, r.corps)
    this.m.traine = { v: this.cape.v, roulis: this.cape.roulis, phase: this.cape.phase, x: r.px, z: r.pz }
    if (r.mode !== 'pied' || r.visible) F.chef.mettre(r.px, r.py, r.pz, r.corps, this.teinteChef, 1.06, (r.foulee - t * 7.5 * (0.4 + r.allure)) % (Math.PI * 2), r.allure, 0)
    this.proche = this.ecouter()
    for (const [x, z, a, k] of this.flotte) {
      // échouée, la coque ne bouge plus ; au mouillage, elle suit la houle
      const fond = S.lit(this.v.terrain, x, z)
      F.navire.mettre(x, Math.max(fond + 0.1, Y_EAU + Math.sin(t * 0.9 + x * 0.3 + z * 0.2) * 0.07), z, a, [1, 1, 1], k)
    }
    const lumieres: Quad[] = []
    const fumees: Quad[] = []
    for (const d of [this.fixe, this.camp, this.murs]) {
      if (!d) continue
      lumieres.push(...d.feux)
      fumees.push(...d.fumees)
    }
    this.demolition.eclairer(lumieres, fumees)
    this.demolition.image(F.brasier)
    this.demolition.piller(F.sac, this.bataille.gens, !!exp.result?.victoire, dt)
    for (const [k, f] of Object.entries(F)) this.m.repartir(k, f.d, f.n)
    this.finitions.avancer(2)
    this.effets.avancer(dt, this.amb.vent, fumees, this.oeil)
    if (s.meteo === 'orage' && this.R() < dt * 0.11) this.divin.foudroyer((this.R() - 0.5) * 160, -70 - this.R() * 60)
    this.divin.image(dt, this.amb.vent)
    this.amb = this.divin.ciel(this.amb)

    this.m.feux = foyers(lumieres, cam.oeil[0] * 0.35 + cam.cible[0] * 0.65, cam.oeil[2] * 0.35 + cam.cible[2] * 0.65)
    this.m.pied = this.regard.mode === 'pied' ? [this.regard.px, this.regard.py, this.regard.pz] : [0, -99, 0]
    this.prise = { cam, t }
    this.jauger(exp, dt, w, h)
    this.m.rendre(cam, this.amb, t)
  }

  /** les jauges de vie : voir barres.ts */
  readonly barres: Barres
  private reperes = new Map<string, { cle: string; p: Piece }>()
  private jauger(exp: ExpeditionEnCours, dt: number, w: number, h: number): void {
    const { barres: b, regard: r, v } = this
    b.dt = dt
    b.l = w
    b.h = h
    b.nuit = this.amb.nuit
    b.pied = r.mode === 'pied'
    b.actif = !exp.result
    b.secteurs = exp.battle.secteurs
    // qui vient délivrer une place trouve son mur debout, et n'y touche pas
    b.ouvrage('pan:0', R_MUR + 1, 9, 0, false, v.mur > 0 && exp.intention !== 'secours' && !exp.battle.breche, 'mur')
    const entre = exp.battle.breche || v.mur === 0 || exp.wallHp <= 0
    for (const o of exp.ouvrages ?? []) {
      let q = this.reperes.get(o.id)
      if (!q) {
        const p = this.bourg.pieces.find((k) => k.id === o.id)
        if (!p) continue
        this.reperes.set(o.id, (q = { cle: `bat:${o.id}`, p }))
      }
      const { p } = q
      b.ouvrage(q.cle, p.x, hauteurPiece(p), p.z, false, entre && (!!o.coeur || this.vies.vue(q.cle) < 0.999), o.coeur ? 'coeur' : '')
    }
  }
  /** la vie que l'on voit aux combattants, et celui à qui on voit l'un d'eux se mesurer */
  get viesHommes(): Vies {
    return this.bataille.vies
  }
  contre(id: string): Fighter | undefined {
    return this.bataille.contre(id)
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
    this.demolition.detruire()
    this.m.detruire()
  }
}
