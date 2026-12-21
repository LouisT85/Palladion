import { alea } from '../components/map/art'
import { BUILDING_IDS, BUILDINGS, DAY_MS } from '../game/data'
import { assainirAllure, type Allure } from '../game/allure'
import { AGE_ADULTE, AGE_ANCIEN, ageDe } from '../game/lignees'
import { HERO_IDS, HEROS } from '../game/heros'
import { jourDe, useGame } from '../game/store'
import type { BuildingId, UnitId } from '../game/types'
import { phaseJour } from '../components/map/Terrain'
import { ambianceDe } from './ambiance'
import { batir, batirRemparts, echafauder, navire, ouvriers, piqueter, RONDE, type Decor } from './cite'
import { tracer } from './cite/murs'
import { hex } from './maillage'
import { borne, inverse, lisse, projeter, type V3 } from './maths'
import { Bataille, BLEU } from './bataille'
import { MODELES } from './engins'
import { File12 } from './file'
import { Moteur, type Ambiance, type Camera, type Particule } from './moteur'
import type { Cible } from './paroles'
import { foulee, modelerOutil, OUTILS, poseDe, type Tache } from './travail'
import { Obstacles } from './obstacles'
import { Regard } from './regard'
import * as B from './plantes'
import * as G from './personnages'
import * as T from './terrain'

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
// la rue de la forge s'arrête avant l'atelier : les badauds n'en bouchent pas l'entrée
const VILLE = T.ROUTES.slice(1, 6).map((r, i) => (i === 2 ? [...r.slice(0, -1), [11.4, -10] as [number, number]] : r)).concat([T.ROUTES[0].slice(3)])

/** un point du rempart : `u` le long du mur, `v` depuis son axe vers la plaine */
const auMur = (a: number, u: number, v: number): [number, number] => {
  const r = T.R_MUR + v
  return [Math.cos(a) * r + Math.sin(a) * u, Math.sin(a) * r - Math.cos(a) * u]
}

export class Scene3D {
  readonly m: Moteur
  readonly regard = new Regard()
  /** heure imposée par le joueur, ou null pour suivre celle du jeu */
  heure: number | null = null
  /** durée moyenne d'une image, en millisecondes */
  duree = 16
  private decors: Decors = {}
  private cles: Record<string, string> = {}
  private files: Record<string, File12> = {}
  private passants: Passant[] = []
  private volants: (Particule & { vx: number; vy: number; vz: number; vie: number; max: number; a0: number; grossit: number })[] = []
  private pousse: Record<string, number> = {}
  private R = alea(5)
  private t = 0
  private dernier = 0
  private horloge = { tic: 0, a: 0 }
  private echelle = Math.min(1.5, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)
  private mesures: number[] = []
  private debit: Record<string, number> = {}
  private foudre = 0
  private enBataille = false
  private amb!: Ambiance
  private cam!: Camera
  survol: BuildingId | null = null
  /** l'apparence qu'on essaie dans l'écran de création, avant de la garder */
  essai: Allure | null = null
  private teinteChef = [1, 1, 1]
  private bataille!: Bataille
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
    for (const g of ['civil', 'drape', 'ancien'] as const) this.m.grouper(g, G.personnage(g))
    for (const [k, f, ombre] of MODELES) this.m.grouper(k, f(), ombre)
    this.m.grouper('mouton', G.mouton())
    this.m.grouper('mouette', G.mouette(), false)
    this.m.grouper('navire', navire())
    this.m.grouper('rocher', B.rocher())
    this.m.grouper('touffe', B.touffe(false), false)
    this.m.grouper('ble', B.touffe(true))
    for (const o of OUTILS) this.m.grouper(`o-${o}`, modelerOutil(o))
    for (const k of ['chef', ...OUTILS.map((o) => `o-${o}`), 'civil', 'drape', 'ancien', ...MODELES.map(([k]) => k), 'mouton', 'mouette', 'navire']) this.files[k] = new File12()
    this.m.poserEau('mer', ...T.maillerMer())
    this.bataille = new Bataille({ files: this.files, foudroyer: (x, z) => this.foudroyer(x, z), gerbe: (...a) => this.gerbe(...a), temps: () => this.t, chef: () => (this.regard.mode === 'pied' ? this.regard : null), parle: () => this.parle })
  }

  /** ne refait que ce qui a changé : un domaine, l'enceinte, le sol ou les plantes */
  private accorder(s: Etat): void {
    const change = (k: string, v: string): boolean => {
      if (this.cles[k] === v) return false
      this.cles[k] = v
      return true
    }
    const premier = this.cles.sol === undefined
    const niv = Object.fromEntries(BUILDING_IDS.map((b) => [b, s.buildings[b].level])) as Record<BuildingId, number>
    const douve = niv.remparts >= 3
    this.regard.douve = douve
    this.regard.mur = niv.remparts > 0
    if (change('douve', `${douve}`)) {
      this.m.poser('terrain', T.maillerTerrain(douve))
      if (douve) this.m.poserEau('douve', ...T.maillerDouve())
      else this.m.poserEau('douve', null)
    }
    if (change('sol', JSON.stringify([niv, s.saison]))) {
      const sol = T.dessinerSol(niv)
      this.m.poserSol(sol.px, T.SOL_PX)
      if (change('saison', s.saison)) for (const e of B.ESSENCES) this.m.grouper(e, B.plante(e, s.saison))
      for (const [k, v] of Object.entries(B.semer(niv, s.saison, sol))) this.m.repartir(k, v, v.length / 12, true)
    }
    for (const b of BUILDING_IDS) {
      const e = s.buildings[b]
      const chantier = e.targetLevel !== undefined && e.busyUntil !== undefined
      if (b === 'remparts') {
        const br = s.battle ? s.battle.secteurs.filter((q) => q.breche).map((q) => q.angle) : s.brechesMur
        if (change(b, `${e.level}/${chantier}/${s.tours}/${br.join()}/${!!s.battle}`)) {
          const d = batirRemparts(e.level, s.tours, br, !!s.battle)
          this.decors[b] = d
          this.m.poser(b, e.level > 0 ? d.m : e.targetLevel !== undefined ? null : piqueter(b))
        }
      } else if (change(b, `${e.level}/${chantier}`)) {
        // en chantier d'un premier niveau, il n'y a encore rien à montrer que l'échafaud
        const d = batir(b, e.level)
        this.decors[b] = d
        this.m.poser(b, e.level > 0 ? d.m : chantier ? null : piqueter(b))
        if (!premier) this.pousse[b] = 0
      }
      if (change(`ch-${b}`, `${chantier ? e.targetLevel : 0}`)) {
        this.m.poser(`echafaud-${b}`, chantier ? echafauder(b) : null)
        this.m.poser(`futur-${b}`, chantier && b !== 'remparts' && e.level === 0 ? batir(b, e.targetLevel!).m : null)
      }
      if (chantier) {
        const f = this.m.objet(`futur-${b}`)
        const p = borne(1 - (e.busyUntil! - s.lastSeen) / (BUILDINGS[b].times[e.targetLevel! - 1] * 1000), 0, 1)
        const l = T.LIEUX[b]
        if (f) f.coupe = T.hauteur(l.x, l.z) + p * (l.h + 1.5)
      }
    }
    if (change('obstacles', BUILDING_IDS.map((b) => this.cles[b]).join())) this.regard.obstacles = new Obstacles(BUILDING_IDS.flatMap((b) => (b !== 'remparts' && niv[b] > 0 && this.decors[b] ? [this.decors[b].m] : [])))
    const n = niv.remparts
    this.regard.barree = !!s.battle
    // pendant l'assaut, un pan qui tombe coupe aussi la ronde
    const br = s.battle ? s.battle.secteurs.filter((q) => q.breche).map((q) => q.angle) : s.brechesMur
    if (change('ronde', `${n}/${s.tours}/${br.join()}`)) {
      const r = this.regard
      const guet = r.guet
      r.ronde = n === 0 ? null : tracer(n, s.tours, br)
      if (r.perche || r.volee || r.trajet) {
        // le chef garde sa tour si elle est encore debout ; si le mur lui manque, il se retrouve au pied
        const a = Math.atan2(r.pz, r.px)
        const vide = n === 0 || br.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.18)
        const q = T.R_MUR - 3.4
        if (vide || !r.perche) r.placer(Math.cos(a) * q, Math.sin(a) * q, r.corps)
        else r.placer(r.px, r.pz, r.corps, true)
        const g = !vide && guet ? r.ronde?.guets?.find((g) => g.a === guet.a) : undefined
        if (g) {
          r.guet = g
          r.py = g.y
        }
      }
    }
    const al = this.essai ?? assainirAllure(s.dynastie.allure)
    if (change('chef', JSON.stringify(al))) {
      this.m.grouper('chef', G.habiller(al))
      this.teinteChef = hex(al.tunique).map((v) => v / 255)
    }
    // dehors : les sans-emploi, et ceux pour qui l'atelier n'a pas de place dessinée
    const rang: Partial<Record<BuildingId, number>> = {}
    const dehors = new Set<string>()
    this.auPoste.clear()
    const jour = jourDe(s)
    for (const v of s.villageois) {
      const age = ageDe(v, jour)
      const h = this.graine(v.id)
      this.traits.set(v.id, { modele: age >= AGE_ANCIEN ? 'ancien' : age >= AGE_ADULTE && h % 5 < 2 ? 'drape' : 'civil', k: age >= AGE_ADULTE ? 0.94 + (h % 7) * 0.02 : 0.52 + (age / AGE_ADULTE) * 0.36 })
      if (v.poste) {
        const i = (rang[v.poste] = (rang[v.poste] ?? -1) + 1)
        const d = this.decors[v.poste]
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
      if (s.buildings[b].targetLevel === undefined) continue
      const bras = [...dehors].filter((id) => (this.traits.get(id)?.k ?? 0) > 0.9 && this.traits.get(id)?.modele === 'civil')
      ouvriers(b).forEach((t, i) => {
        if (!bras[i]) return
        dehors.delete(bras[i])
        this.auPoste.set(bras[i], t)
      })
    }
    this.passants = this.passants.filter((p) => dehors.delete(p.id))
    for (const id of dehors) this.passants.push(this.naitre(id))
  }
  /** ce que l'âge et le hasard donnent d'allure à chacun */
  private traits = new Map<string, { modele: 'civil' | 'drape' | 'ancien'; k: number }>()
  private graine(id: string): number {
    let h = 7
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
    return h
  }
  private habitant(id: string, x: number, y: number, z: number, lacet: number, phase: number, marche = 0, geste = 0): void {
    const t = this.traits.get(id)
    this.files[t?.modele ?? 'civil'].mettre(x, y, z, lacet, this.tunique(id), t?.k ?? 1, phase, marche, geste)
  }
  private auPoste = new Map<string, Tache>()

  private naitre(id: string, x?: number, z?: number): Passant {
    const route = VILLE[Math.floor(this.R() * VILLE.length)]
    const i = Math.floor(this.R() * route.length)
    return { id, route, i, sens: 1, x: x ?? route[i][0], z: z ?? route[i][1], dec: (this.R() - 0.5) * 2.2, v: 0.9 + this.R() * 0.7, lacet: 0, pause: this.R() * 3, ex: 0, ez: 0 }
  }
  /** la même tunique toute sa vie, au poste comme dans la rue */
  private tunique(id: string): number[] {
    return TUNIQUES[this.graine(id) % TUNIQUES.length]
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
    for (const b of BUILDING_IDS) {
      const l = T.LIEUX[b]
      if (Math.hypot(px - l.x, pz - l.z) < (b === 'remparts' ? 4 : l.r * (b === 'agora' ? 0.4 : 0.6) + 1.7)) return { genre: 'lieu', id: b }
    }
    return null
  }

  /** monter et descendre se voient : le chef suit les marches ou les barreaux */
  gravir(c: Cible): void {
    const r = this.regard
    const p = r.ronde
    if (!p || r.trajet || (c.genre !== 'escalier' && c.genre !== 'descente')) return
    const a = c.genre === 'escalier' ? c.a : (r.guet?.a ?? Math.atan2(r.pz, r.px))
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
      r.trajet = {
        pas: haut ? pas : pas.reverse().slice(2),
        face: Math.PI / 2 - g.a,
        vers: haut ? Math.PI / 2 + g.a : undefined,
        fin: () => {
          r.guet = haut ? g : null
          r.perche = true
        },
      }
      return
    }
    const v = p.volees && [...p.volees].sort((v, w) => loin(v.a) - loin(w.a))[0]
    if (!v || loin(v.a) * T.R_MUR > 5) return
    const en = (b: number, q: number, y: number): V3 => [Math.cos(b) * q, y, Math.sin(b) * q]
    const m = (v.r0 + v.r1) / 2
    const q = (p.r0 + p.r1) / 2
    const pas = v.echelle
      ? [en(v.a, T.R_MUR - 2.75, 0), en(v.a, T.R_MUR - 2.2, p.h), en(v.a, q, p.h)]
      : [en(v.a0 - 0.025, T.R_MUR - 2.9, 0), en(v.a0 - 0.012, m, 0), en(v.a1, m, p.h), en((v.a1 + v.a2) / 2, m, p.h), en((v.a1 + v.a2) / 2, q, p.h)]
    const haut = c.genre === 'escalier'
    r.volee = null
    r.trajet = {
      pas: haut ? pas : pas.reverse(),
      face: v.echelle ? Math.PI / 2 - v.a : undefined,
      vers: haut ? Math.PI / 2 + v.a : undefined,
      fin: () => {
        r.perche = haut
      },
    }
  }

  private flaner(dt: number): void {
    const { px, pz, mode } = this.regard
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
      // on lui parle, ou on lui barre le chemin : il s'arrête et nous regarde
      if (this.parle === p.id || (mode === 'pied' && !this.regard.perche && Math.hypot(p.x - px, p.z - pz) < 1.1)) {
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
          p.route = VILLE[Math.floor(this.R() * VILLE.length)]
          p.i = 0
          p.sens = 1
        }
        continue
      }
      const bout = j === 0 || j === p.route.length - 1
      if (bout && !p.ex)
        for (let i = 0; i < 6; i++) {
          p.ex = (this.R() - 0.5) * 8
          p.ez = (this.R() - 0.5) * 6
          if (this.regard.obstacles?.libre(p.route[j][0] + p.ex, p.route[j][1] + p.ez, 0) !== false) break
        }
      if (!bout) p.ex = 0
      const bx = p.route[j][0] + (bout ? p.ex : p.dec)
      const bz = p.route[j][1] + (bout ? p.ez : p.dec * 0.6)
      const dx = bx - p.x
      // le pont est étroit : on s'y range au lieu de marcher sur l'eau
      const dz = (Math.max(p.x, bx) > 31 ? borne(bz, -1.3, 1.3) : bz) - p.z
      const d = Math.hypot(dx, dz)
      if (d < 0.2) p.i = j
      else {
        p.x += (dx / d) * p.v * dt
        p.z += (dz / d) * p.v * dt
        const a = Math.atan2(dx, dz)
        p.lacet += Math.atan2(Math.sin(a - p.lacet), Math.cos(a - p.lacet)) * (1 - Math.exp(-dt * 6))
      }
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
        if ((nuit && i % 4) || cache(p.x, p.z)) return // la nuit, on rentre
        this.gens.set(p.id, [p.x, 0, p.z])
        this.habitant(p.id, p.x, 0, p.z, p.lacet, i * 1.7, p.pause > 0 ? 0 : foulee(p.v))
      })
      HERO_IDS.filter((h) => s.heros[h]?.recrute && !s.heros[h].mort).forEach((h, i) => {
        const a = i * 0.9 + 0.6 + Math.sin(t * 0.05 + i) * 0.3
        const c = hex(HEROS[h].couleur).map((v) => (v / 255) * 1.1)
        this.preux.set(h, [Math.cos(a) * 11 - 1, 0, Math.sin(a) * 6.5 + 1])
        F.soldat.mettre(Math.cos(a) * 11 - 1, 0, Math.sin(a) * 6.5 + 1, a + 1.4 + Math.sin(t * 0.3 + i), c, 1.18, i)
      })
      let i = 0
      for (const [id, tache] of this.auPoste) {
        const e = poseDe(nuit ? tache.slice(0, 1) : tache, t + i * 5.3)
        const [x, , z] = e.p
        const y = Math.max(e.p[1], T.hauteur(x, z), 0)
        const parle = this.parle === id
        const phase = i++ * 2.1
        const l = parle ? Math.atan2(r.px - x, r.pz - z) : e.lacet
        const repos = nuit || parle
        this.gens.set(id, [x, y, z])
        this.habitant(id, x, y, z, l, phase, repos ? 0 : e.marche, repos ? 0 : e.geste)
        if (e.outil && !nuit) this.files[`o-${e.outil}`].mettre(x, y, z, l, [1, 1, 1], this.traits.get(id)?.k ?? 1, phase, repos ? 0 : e.marche, repos ? 0 : e.geste)
      }
      // la garnison : archers et sentinelles sur le rempart, le reste à l'exercice
      const n = s.buildings.remparts.level
      const arch = s.army.archer + s.army.frondeur
      const pied = s.army.lancier + s.army.hoplite + s.army.peltaste
      const guet = n > 0 ? Math.min(14, Math.ceil(pied / 3)) : 0
      const surMur = n > 0 ? Math.min(26, arch) + guet : 0
      // une sentinelle par tour, tant qu'il reste de quoi garnir la ronde
      const tours = this.regard.ronde?.guets ?? []
      const enTour = Math.min(tours.length, Math.floor(surMur / 2))
      for (let i = 0; i < enTour; i++) {
        const g = tours[Math.floor((i * tours.length) / enTour)]
        const [x, z] = auMur(g.a, -g.demi * 0.55, g.vc + g.demi * 0.4)
        const id = `t${i}`
        this.soldats.set(id, { p: [x, g.y, z], unite: 'archer' })
        F.archer.mettre(x, g.y, z, this.parle === id ? Math.atan2(r.px - x, r.pz - z) : Math.PI / 2 - g.a + Math.sin(t * 0.25 + i * 2) * 0.7, BLEU, 1, i * 1.7)
      }
      for (let i = 0; i < surMur - enTour; i++) {
        const a = 0.22 + ((i + 0.5) / (surMur - enTour)) * 5.84
        // ni dans l'échelle, ni dans le passage voûté
        if (tours.some((g) => Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) * T.R_MUR < g.w / 2 + 0.3)) continue
        if (s.brechesMur.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.17)) continue
        const r = T.R_MUR + (n >= 3 ? 0.1 : n === 1 ? -0.85 : 0)
        const lance = i % 3 === 2 && i / 3 < guet
        this.soldats.set(`g${i}`, { p: [Math.cos(a) * r, RONDE[n], Math.sin(a) * r], unite: lance ? 'lancier' : 'archer' })
        F[lance ? 'soldat' : 'archer'].mettre(Math.cos(a) * r, RONDE[n], Math.sin(a) * r, this.parle === `g${i}` ? Math.atan2(this.regard.px - Math.cos(a) * r, this.regard.pz - Math.sin(a) * r) : Math.PI / 2 - a, BLEU, 1, i)
      }
      for (let i = 0; i < Math.min(24, pied - guet); i++) {
        const c = i % 6
        this.soldats.set(`e${i}`, { p: [20.5 + c * 0.95, 0, 5.5 + Math.floor(i / 6) * 1.1], unite: 'hoplite' })
        F.soldat.mettre(20.5 + c * 0.95, 0, 5.5 + Math.floor(i / 6) * 1.1, Math.PI, BLEU, 1, i, 0, 0.12)
      }
    } else {
      this.bataille.image(s, dt, now)
      for (const [id, g] of this.bataille.gens) this.soldats.set(id, g)
    }
    // la foulée suit le sol parcouru : on retranche ce que le shader ajoute seul
    if (r.mode !== 'pied' || r.visible) F.chef.mettre(r.px, r.py, r.pz, r.corps, this.teinteChef, 1.06, (r.foulee - t * 7.5 * (0.4 + r.allure)) % (Math.PI * 2), r.allure, 0)
    this.proche = this.guetter(s)
    // les bêtes
    if (s.buildings.ferme.level >= 2)
      for (let i = 0; i < 4 + s.buildings.ferme.level; i++) {
        const w = t * 0.05 + i * 2.4
        F.mouton.mettre(T.ENCLOS.x + Math.sin(w) * 2.2, T.hauteur(T.ENCLOS.x, T.ENCLOS.z) + 0.02, T.ENCLOS.z + Math.cos(w * 1.3 + i) * 1.6, w * 1.7, [1, 1, 1], 0.95 + (i % 3) * 0.12, i, 0.12)
      }
    if (!nuit && this.amb.chute !== 1)
      for (let i = 0; i < 9; i++) {
        const a = t * (0.13 + (i % 4) * 0.022) + i * 1.9
        const r = 7 + (i % 5) * 3.2
        F.mouette.mettre(-42 + Math.cos(a) * r, 9 + (i % 4) * 1.7 + Math.sin(t * 0.5 + i), 52 + Math.sin(a) * r, -a, [1, 1, 1], 1, i * 1.3, 1)
      }
    const houle = (x: number, z: number) => T.Y_EAU + Math.sin(t * 0.9 + x * 0.3 + z * 0.2) * 0.07
    for (const [x, z, a, k] of this.decors.port?.navires ?? []) F.navire.mettre(x, houle(x, z), z, a, [1, 1, 1], k)
    // deux voiles au large ; l'hiver ferme la mer
    if (s.saison !== 'hiver')
      for (let i = 0; i < 2; i++) {
        const u = ((t * 0.006 + i * 0.5) % 1) * 2 - 1
        const x = -88 - i * 30 + u * 40
        const z = 66 + i * 26 + u * 62
        if (T.auLarge(x, z) > 12) F.navire.mettre(x, houle(x, z), z, Math.atan2(40, 62), [1, 1, 1], 1.15)
      }
    for (const [k, f] of Object.entries(F)) this.m.repartir(k, f.d, f.n)
  }

  /** l'éclair de Zeus : un tronc brisé et ses rameaux, qui embrase le ciel */
  foudroyer(x: number, z: number): void {
    const segs: [V3, V3, number, number][] = []
    const tracer = (a: V3, b: V3, l: number, n: number, f: number) => {
      let p = a
      for (let i = 1; i <= n; i++) {
        const u = i / n
        const e = i === n ? 0 : 2.1 * (l / 0.16)
        const q: V3 = [a[0] + (b[0] - a[0]) * u + (this.R() - 0.5) * e, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + (this.R() - 0.5) * e]
        segs.push([p, q, l, f])
        if (l > 0.1 && this.R() < 0.3) tracer(q, [q[0] + (this.R() - 0.5) * 12, q[1] - 5 - this.R() * 6, q[2] + (this.R() - 0.5) * 12], l * 0.4, 5, f * 0.5)
        p = q
      }
    }
    tracer([x + (this.R() - 0.5) * 14, 62, z + (this.R() - 0.5) * 14], [x, 0, z], 0.16, 18, 1)
    this.m.eclairs = segs
    this.foudre = 1
    this.gerbe(x, 0.3, z, 30, [2.4, 2.2, 3], -1, 0.2, 5)
    this.gerbe(x, 0.3, z, 14, [0.4, 0.36, 0.3], 1, 1.1, 1.4)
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
    for (const b of BUILDING_IDS) {
      const d = this.decors[b]
      if (!d || !s.buildings[b].level) continue
      d.fumees.forEach(([x, y, z, q], i) => {
        const k = `${b}${i}`
        this.debit[k] = (this.debit[k] ?? this.R()) + dt * 3.2 * Math.min(1.6, q)
        while (this.debit[k] > 1) {
          this.debit[k]--
          if (this.volants.length > 600) continue
          const g = 0.5 + this.R() * 0.2 - (b === 'forge' ? 0.2 : 0)
          this.volants.push({ x, y, z, taille: 0.22 * q, r: g, v: g * 0.97, b: g * 0.93, a: 0, a0: 0.3, graine: this.R() + 0.01, vx: 0.25 + this.R() * 0.2, vy: 1.1 + this.R() * 0.4, vz: (this.R() - 0.5) * 0.25, vie: 0, max: 4 + this.R() * 2, grossit: 0.34 * q })
        }
      })
    }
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

  /** dessine une image ; rend la caméra pour que l'interface pose ses étiquettes */
  image(ms: number, w: number, h: number): void {
    if (!this.pret) {
      if (!this.m.pret()) return
      this.pret = true
      this.dernier = 0
    }
    const brut = this.dernier ? ms - this.dernier : 16
    this.dernier = ms
    const dt = Math.min(0.06, brut / 1000)
    this.t += dt
    this.doser(brut)
    this.m.dimensionner(w * this.echelle, h * this.echelle)
    const s = useGame.getState()
    // le store bat à 4 Hz : on prolonge son horloge entre deux battements
    if (this.horloge.tic !== s.lastSeen) this.horloge = { tic: s.lastSeen, a: ms }
    const now = s.lastSeen + Math.min(400, ms - this.horloge.a)
    this.amb = ambianceDe(this.heure ?? phaseJour(now, s.createdAt, DAY_MS), s.saison, s.meteo)
    this.accorder(s)
    if (!!s.battle !== this.enBataille) {
      this.enBataille = !!s.battle
      // le front le plus chargé, au moment où la colonne débouche
      const f = s.battle?.secteurs
        .map((q, i) => ({ q, n: s.battle!.fighters.filter((h) => h.camp === 'attaque' && h.secteur === i).length }))
        .sort((a, b) => b.n - a.n)[0]
      this.regard.suivreAssaut(f ? [Math.cos(f.q.angle) * T.R_MUR, Math.sin(f.q.angle) * T.R_MUR] : null)
    }
    // un domaine neuf sort de terre
    for (const b of BUILDING_IDS) {
      const o = this.m.objet(b)
      if (!o) continue
      if (this.pousse[b] !== undefined && this.pousse[b] < 1) this.pousse[b] = Math.min(1, this.pousse[b] + dt / 0.9)
      const u = this.pousse[b] ?? 1
      o.montee = u < 1 && T.hauteur(T.LIEUX[b].x, T.LIEUX[b].z) < 0.5 ? 0.02 + 0.98 * (1 - (1 - u) ** 3) : 1
      const but = this.survol === b ? 0.55 : s.selected === b ? 0.4 : 0
      o.survol += (but - o.survol) * (1 - Math.exp(-dt * 12))
    }
    this.peupler(s, dt, now)
    this.souffler(s, dt)
    if (s.meteo === 'orage' && this.R() < dt * 0.11) this.foudroyer((this.R() - 0.5) * 160, -60 - this.R() * 60)
    this.foudre = Math.max(0, this.foudre - dt * 2.4)
    this.m.flash = this.foudre ** 2 * (0.7 + 0.3 * Math.sin(this.t * 60)) * 0.6
    if (this.foudre < 0.12) this.m.eclairs = []
    this.cam = this.regard.camera(dt, w / h)
    // les vingt-quatre foyers les plus proches éclairent ; les autres se contentent de brûler
    const c = this.cam
    const cx = c.oeil[0] * 0.35 + c.cible[0] * 0.65
    const cz = c.oeil[2] * 0.35 + c.cible[2] * 0.65
    this.m.feux = BUILDING_IDS.flatMap((b) => (s.buildings[b].level > 0 ? (this.decors[b]?.feux ?? []) : []))
      .map(([x, y, z, r]) => ({ x, y, z, r, d: (x - cx) ** 2 + (z - cz) ** 2 }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 24)
    this.m.rendre(c, this.amb, this.t)
  }

  /** la netteté cède avant la fluidité : on réduit la définition si l'image traîne */
  private doser(ms: number): void {
    if (ms > 250) return
    this.mesures.push(ms)
    if (this.mesures.length < 50) return
    const tri = this.mesures.sort((a, b) => a - b)
    this.duree = tri[25]
    this.mesures = []
    if (this.duree > 23 && this.echelle > 0.55) this.echelle = Math.max(0.55, this.echelle * 0.84)
  }

  projeter(p: V3): [number, number, number, number] {
    return projeter(this.m.vp, p)
  }

  /** le point du sol sous le pointeur, à hauteur des pieds de l'habitant */
  viserSol(nx: number, ny: number): [number, number] | null {
    const inv = inverse(this.m.vp)
    const a = projeter(inv, [nx, ny, -1])
    const b = projeter(inv, [nx, ny, 1])
    const u = (this.regard.py - a[1]) / (b[1] - a[1])
    if (!(u > 0 && u < 1)) return null
    const x = a[0] + (b[0] - a[0]) * u
    const z = a[2] + (b[2] - a[2]) * u
    return Math.hypot(x - this.regard.px, z - this.regard.pz) < 45 ? [x, z] : null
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

  /** opacité d'une étiquette selon l'éloignement */
  static fondu(w: number): number {
    return lisse(210, 150, w)
  }
}
