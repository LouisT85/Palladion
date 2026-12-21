import { alea } from '../components/map/art'
import { HEROS } from '../game/heros'
import type { useGame } from '../game/store'
import type { BattleState, Fighter, HeroId, UnitId } from '../game/types'
import { RONDE } from './cite'
import { tracer, type Enceinte } from './cite/murs'
import { CAISSE, COMBAT, ECHELLE } from './engins'
import type { File12 } from './file'
import { hex } from './maillage'
import { borne, lisse, mix, type V3 } from './maths'
import * as T from './terrain'

type Etat = ReturnType<typeof useGame.getState>
export const BLEU = [0.32, 0.5, 0.76]
const ROUGE = [0.72, 0.17, 0.12]
const BRUN = [0.6, 0.27, 0.16]
const SANG = [0.5, 0.1, 0.13]
const OLIVE = [0.5, 0.56, 0.28]
const NEUTRE = [1, 1, 1]
const TERRE = [0.62, 0.52, 0.38]
const PLATRE = [0.72, 0.68, 0.58]
const ETINCELLE = [2.2, 1.5, 0.6]

/** une dépouille reste étendue, puis la terre la reprend */
const GISANT = 16
const ENFOUI = 4
const TAU = Math.PI * 2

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
}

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
  constructor(private o: Outillage) {}

  image(s: Etat, dt: number, now: number): void {
    const b = s.battle!
    const n = s.buildings.remparts.level
    this.image_++
    this.gens.clear()
    if (this.debut !== b.startedAt) {
      this.debut = b.startedAt
      this.suivis.clear()
      this.traits.clear()
      this.vus.clear()
      this.fichees.fill(1e6)
      this.eclats.length = this.ruines.length = this.echelles.length = 0
    }
    const cle = `${n}/${s.tours}`
    if (cle !== this.clePlan) {
      this.clePlan = cle
      this.plan = tracer(n, s.tours, [])
    }
    // le moteur bat à quatre temps par seconde : on mesure son pas pour glisser d'un battement à l'autre
    this.depuis += dt
    if (this.tic !== s.lastSeen) {
      this.pas = mix(this.pas, borne(this.depuis, 0.08, 0.6), 0.3)
      this.depuis = 0
      this.tic = s.lastSeen
    }
    this.placer(b, n, dt, now)
    this.serrer(dt)
    this.agir(b, n, dt, now)
    this.dessiner(b, n, dt)
    this.tirer(b, n, dt, now)
    this.effets(b, n, dt)
    for (const [id, l] of this.suivis) if (l.vu !== this.image_) this.suivis.delete(id)
  }

  /** face extérieure du mur, là où l'on cogne */
  private face(a: number): number {
    for (const g of this.plan.guets) if (Math.abs(ecart(a, g.a)) * T.R_MUR < g.w / 2 + 0.25) return T.R_MUR + g.vc + g.w / 2
    return T.R_MUR + this.plan.e + (this.plan.e > 0.5 ? 0.22 : 0)
  }

  private naitre(f: Fighter, x: number, z: number, now: number): Suivi {
    const att = f.camp === 'attaque'
    const modele =
      f.type === 'belier' ? 'belier'
      : f.type === 'char' ? 'char'
      : f.heros ? (att ? 'champion' : 'heros')
      : att ? (f.type === 'mercenaire' ? 'mercenaire' : f.type === 'pillard' ? 'pillard' : 'acheen')
      : f.type === 'archer' ? 'archer'
      : f.type === 'frondeur' ? 'frondeur'
      : 'soldat'
    // deux hommes n'ont ni tout à fait la même taille, ni la même étoffe
    const nuance = 0.88 + ((f.seed * 7.3) % 1) * 0.24
    const t = f.heros ? hex(HEROS[f.heros].couleur).map((v) => (v / 255) * 1.12) : (att ? (f.type === 'pillard' ? BRUN : f.type === 'mercenaire' ? SANG : ROUGE) : f.allie ? OLIVE : BLEU).map((v) => v * nuance)
    const lacet = att ? Math.atan2(-x, -z) : Math.atan2(x, z)
    return {
      f, vu: 0, modele, teinte: t, taille: f.heros ? 1.3 : (f.type === 'mercenaire' ? 1.14 : 1.05) + (((f.seed * 13.7) % 1) - 0.5) * 0.08,
      rayon: f.type === 'belier' ? 0 : f.type === 'char' ? 0.8 : f.heros ? 0.5 : 0.41,
      ax: x, az: z, bx: x, bz: z, u: 1, fx: f.x, fy: f.y, mx: x, mz: z, ox: 0, oz: 0, sx: 0, sz: 0, x, y: 0, z, px: x, pz: z, sol: 0, solX: 1e9, solZ: 0, vy: 0,
      lacet, but: lacet, v: 0, marche: 0, foulee: f.seed * TAU, garde: 0, abri: 0, coup: -1, arme: false, nh: f.nextHit, hp: f.hp, touche: -1,
      mort: f.etat === 'mort' ? Math.max(0, now - (f.mortAt ?? now - 60000)) / 1000 : -1, chute: Math.floor(f.seed * 97) % 4,
      echelle: null, cycle: f.seed * 3, haut: 0, creneau: -1, perche: false, neuf: true, mire: null,
      g: { p: [x, 0, z], unite: f.type as UnitId, heros: f.heros },
    }
  }

  /** suit les positions du moteur, et règle ce qu'il ignore : le créneau, la brèche */
  private placer(b: BattleState, n: number, dt: number, now: number): void {
    this.rangs.length = 0
    let creneaux = 0
    let beliers = 0
    let nbBeliers = 0
    for (const f of b.fighters) if (f.type === 'belier') nbBeliers++
    for (const f of b.fighters) {
      let l = this.suivis.get(f.id)
      if (!l) {
        const [x, z] = T.versMonde(f.x, f.y)
        this.suivis.set(f.id, (l = this.naitre(f, x, z, now)))
      }
      l.f = f
      l.vu = this.image_
      if (f.x !== l.fx || f.y !== l.fy) {
        const [x, z] = T.versMonde(f.x, f.y)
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
      if (f.etat === 'mort') {
        if (l.mort < 0) {
          l.mort = 0
          l.coup = l.touche = -1
          if (l.perche) l.chute = 2 + (l.chute % 2) // le long du chemin de ronde, pas dans le vide
        } else l.mort += dt
      }
      const tireur = f.camp === 'defense' && (f.type === 'archer' || f.type === 'frondeur')
      if (tireur && l.creneau < 0) l.creneau = creneaux
      if (tireur) creneaux++
      l.perche = tireur && n > 0 && (f.etat === 'siege' || (f.etat === 'mort' && l.perche))
      let dx = 0
      let dz = 0
      if (f.type === 'belier') {
        // deux béliers visent le même vantail : ils s'y présentent côte à côte
        const c = nbBeliers > 1 ? (beliers++ % 2 ? 0.76 : -0.76) : 0.45
        const a = b.secteurs[f.secteur ?? 0]?.angle ?? 0
        dx = -Math.sin(a) * c
        dz = Math.cos(a) * c
      } else if (f.etat === 'mort' && !l.perche) {
        dx = l.ox
        dz = l.oz
      } else if (l.perche) [dx, dz] = this.creneau(l, n)
      else if (f.camp === 'attaque' && n > 0) {
        const r = Math.hypot(l.mx, l.mz)
        const a = Math.atan2(l.mz, l.mx)
        if (f.etat === 'siege' && l.echelle === null && l.u >= 1) this.dresser(l, r, a)
        if (f.etat !== 'siege') l.echelle = null
        if (l.echelle !== null) {
          const q = this.pied(n, l.haut)
          dx = Math.cos(l.echelle) * q - l.mx
          dz = Math.sin(l.echelle) * q - l.mz
        } else if (f.etat !== 'siege' && r > 28 && r < 41) {
          // le mur ouvert, tous convergent par la brèche : on ne traverse pas la pierre
          let e = 9
          for (const q of b.secteurs) if (q.breche && Math.abs(ecart(a, q.angle)) < Math.abs(e)) e = ecart(a, q.angle)
          if (Math.abs(e) < 0.7 && Math.abs(e) > 0.075) {
            const w = lisse(41, 35.5, r) * lisse(28, 31.5, r)
            const c = a - e + mix(e, Math.sign(e) * 0.075, w)
            dx = Math.cos(c) * r - l.mx
            dz = Math.sin(c) * r - l.mz
          }
        } else if (f.etat === 'siege') {
          // au pied du mur, les corps restent hors de la pierre
          const q = Math.min(0.5, this.face(a) + 0.55 - r)
          if (q > 0) {
            dx = (l.mx / r) * q
            dz = (l.mz / r) * q
          }
        }
      }
      // un détour se prend en courant, jamais d'un bond
      const ex = dx - l.ox
      const ez = dz - l.oz
      const k = l.neuf || l.perche ? 1 : Math.min(1, (dt * 7) / Math.max(0.001, Math.hypot(ex, ez)))
      l.ox += ex * k
      l.oz += ez * k
      l.x = l.mx + l.ox + l.sx
      l.z = l.mz + l.oz + l.sz
      if (l.neuf) {
        l.px = l.x
        l.pz = l.z
      }
      if (l.rayon > 0 && f.etat !== 'mort' && !l.perche && l.echelle === null) this.rangs.push(l)
    }
  }

  /**
   * Le moteur entasse les tireurs en deux ou quatre points, dont certains tombent
   * dans la maçonnerie d'une tour. On les aligne sur le chemin de ronde, au plus
   * près de leur poste, à côté de la tour.
   */
  private creneau(l: Suivi, n: number): [number, number] {
    const a0 = Math.atan2(l.mz, l.mx)
    // le poste vrai, débarrassé du flottement du moteur
    const poste = n >= 3 && Math.abs(a0) > 0.95 ? Math.sign(a0) * 1.5 : Math.sign(a0) * 0.45
    const nb = n >= 3 ? 4 : 2
    const k = Math.floor(l.creneau / nb)
    const front = n >= 3 ? 2 : 4
    let a = poste + ((k % front) - (front - 1) / 2) * 0.02
    for (const g of this.plan.guets) {
      const demi = (g.w / 2 + 0.45) / T.R_MUR
      if (Math.abs(ecart(poste, g.a)) > demi) continue
      a = g.a + (Math.sign(ecart(poste, g.a)) || 1) * (demi + (k % front) * 0.02)
    }
    let r = this.plan.r1 - Math.floor(k / front) * 0.55
    // un râtelier ou un brasero l'écarte du parapet
    for (const q of this.plan.saillies) if (q.v1 !== undefined && Math.abs(ecart(a, q.a)) * T.R_MUR < q.d + 0.15) r = Math.min(r, T.R_MUR + q.v1 - 0.2)
    r = Math.max(r, this.plan.r0)
    return [Math.cos(a) * r - l.mx, Math.sin(a) * r - l.mz]
  }

  /** où se tient un homme sur son échelle, à la hauteur h */
  private pied(n: number, h: number): number {
    return T.R_MUR + this.plan.e + 0.46 + (RONDE[n] + 1.15 - h) * ECHELLE.pente
  }
  /** un assaillant du premier rang sur deux dresse une échelle, là où le mur est nu */
  private dresser(l: Suivi, r: number, a: number): void {
    if (l.f.heros || l.f.type === 'belier' || l.f.type === 'mercenaire' || l.f.seed < 0.35 || r > 36.3) return
    if (Math.abs(ecart(a, 0)) < 0.09 || this.plan.guets.some((g) => Math.abs(ecart(a, g.a)) * T.R_MUR < g.w / 2 + 0.35)) return
    let e = this.echelles.find((q) => Math.abs(ecart(q.a, a)) < 0.05)
    if (e && [...this.suivis.values()].some((q) => q.echelle === e!.a && q.mort < 0)) return
    if (!e) this.echelles.push((e = { a, age: 0, chute: 0 }))
    l.echelle = e.a
  }

  /** chacun sa place : on s'écarte du voisin et du chef, d'une demi-unité au plus */
  private serrer(dt: number): void {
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
      if (h > 0.5) {
        p.sx *= 0.5 / h
        p.sz *= 0.5 / h
      }
      p.x = p.mx + p.ox + p.sx
      p.z = p.mz + p.oz + p.sz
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
      const r = Math.hypot(l.x, l.z)
      const tireur = l.creneau >= 0
      // ── le sol sous ses pieds
      if (Math.abs(l.x - l.solX) + Math.abs(l.z - l.solZ) > 0.04) {
        l.solX = l.x
        l.solZ = l.z
        l.sol = r < 33 ? 0 : Math.max(T.Y_DOUVE - 0.45, T.hauteur(l.x, l.z, n >= 3))
      }
      let sol = l.sol
      if (l.perche) sol = RONDE[n]
      else if (tireur && n > 0 && l.mort < 0) sol = Math.max(sol, RONDE[n] * lisse(29.9, 31.6, r))
      else if (sol < T.Y_DOUVE && f.etat === 'siege') sol = T.Y_DOUVE + 0.16 // il se tient sur ses fascines
      if (l.echelle !== null && l.mort < 0) {
        l.cycle = (l.cycle + dt) % 10
        const c = l.cycle
        const h = RONDE[n] * 0.62 * lisse(1.5, 6, c) * lisse(9.6, 8, c)
        l.foulee += Math.abs(h - l.haut) * 9
        l.haut = h
        sol = Math.max(sol, h)
      } else l.haut = 0
      if (l.neuf) l.y = sol
      else if (l.y > sol + (l.vy < 0 || l.mort >= 0 ? 0.03 : 0.9) && l.haut === 0 && !(tireur && l.mort < 0)) {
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
      l.marche = mix(l.marche, l.mort >= 0 || l.haut > 0.05 || l.v < 0.45 ? 0 : Math.min(1.2, 0.5 + l.v * 0.17), lent)
      l.neuf = false
      if (l.mort >= 0) {
        l.garde = Math.max(0, l.garde - dt * 3)
        continue
      }
      // ── l'adversaire
      const c = f.cibleId ? this.suivis.get(f.cibleId) : undefined
      const cible = c && c.mort < 0 && f.etat === 'melee' ? c : undefined
      const loin = cible ? Math.hypot(cible.f.x - f.x, cible.f.y - f.y) : 1e9
      const assiege = att && f.etat === 'siege'
      const pille = att && f.etat === 'melee' && !cible && b.breche && Math.hypot(f.tx - f.x, f.ty - f.y) < 27
      const contact = assiege || loin < 17 || pille
      if (parle === f.id && chef) l.but = Math.atan2(chef.px - l.x, chef.pz - l.z)
      else if (f.type === 'belier') l.but = Math.atan2(-l.mx, -l.mz)
      else if (assiege) l.but = Math.atan2(-l.x, -l.z)
      else if (tireur && l.mire !== null && f.etat === 'siege') l.but = l.mire
      else if (cible && loin < 45) l.but = Math.atan2(cible.x - l.x, cible.z - l.z)
      else if (l.v > 0.7) l.but = Math.atan2(dx, dz)
      else if (pille) {
        const [x, z] = T.versMonde(f.tx, f.ty)
        if (Math.hypot(x - l.x, z - l.z) > 0.3) l.but = Math.atan2(x - l.x, z - l.z)
      } else if (l.perche) l.but = Math.atan2(l.x, l.z)
      else if (!att) {
        // en ligne, face au pan le plus menacé
        const q = b.secteurs.find((e) => e.breche) ?? b.secteurs[f.secteur ?? 0] ?? b.secteurs[0]
        if (q) l.but = Math.atan2(Math.cos(q.angle) * 36 - l.x, Math.sin(q.angle) * 36 - l.z)
      }
      l.lacet += ecart(l.but, l.lacet) * lent
      // ── le coup : armé un peu avant l'heure du moteur, pour toucher quand il touche
      const duree = f.type === 'belier' ? 1.15 : tireur ? 1.35 : 0.82
      const impact = tireur ? 0.72 : 0.52
      if (f.nextHit !== l.nh) {
        l.nh = f.nextHit
        l.arme = false
        if (tireur) l.coup = impact
        else if (l.coup < 0 && contact) l.coup = 0.3
      }
      if (!l.arme && f.nextHit > 0 && now > f.nextHit - (duree * impact - 0.12) * 1000 && l.haut < 0.05 && (tireur ? ennemis > 0 && b.phase !== 'fini' : contact)) {
        l.arme = true
        l.coup = 0
      }
      if (l.coup >= 0) {
        const avant = l.coup
        l.coup += dt / duree
        // corde tendue, l'archer attend que sa cible soit à portée, puis renonce
        if (tireur && avant < impact && l.coup >= impact - 0.02) l.coup = now < f.nextHit + 900 ? impact - 0.02 : 0.87
        if (!tireur && avant < 0.52 && l.coup >= 0.52 && assiege) this.cogner(l, n)
        if (l.coup >= 1) l.coup = -1
      }
      if (f.hp < l.hp - f.maxHp * 0.03 && l.coup < 0 && f.type !== 'belier') l.touche = 0
      l.hp = f.hp
      if (l.touche >= 0) {
        l.touche += dt / 0.42
        if (l.touche >= 1) l.touche = -1
      }
      const veille = b.phase !== 'approche' && f.seed > 0.4
      const garde = tireur ? 0 : contact || (att ? r < 52 : loin < 120 || b.ordres?.ligne === 'mur' || veille) ? 1 : 0
      l.garde = borne(l.garde + Math.sign(garde - l.garde) * dt * 3, 0, 1)
      if (Math.abs(garde - l.garde) < dt * 3) l.garde = garde
      l.abri = borne(l.abri + (assiege && n > 0 && l.v < 1 ? 1 : -1) * dt * 2.6, 0, 1)
      if (l.v > 2.4 && r > 39 && this.R() < dt * 0.9) this.o.gerbe(l.x, l.y + 0.05, l.z, 1, TERRE, 1, 0.3, 0.4)
    }
  }

  /** le coup porte sur le mur : poussière, éclats de bois ou de pierre */
  private cogner(l: Suivi, n: number): void {
    if (n === 0) return
    const a = Math.atan2(l.z, l.x)
    if (l.f.type === 'belier') {
      const x = T.R_MUR + 0.75
      this.o.gerbe(x, 0.9, l.z, 9, PLATRE, 1, 0.42, 1.3)
      this.o.gerbe(x, 0.9, l.z, 14, n === 4 ? ETINCELLE : [0.3, 0.19, 0.09], -1, 0.05, 2.6)
      // de l'autre côté, la porte rend sa poussière
      this.o.gerbe(T.R_MUR - 0.7, 1.4, l.z * 0.5, 7, PLATRE, 1, 0.36, 0.7)
    } else if (this.R() < 0.55) {
      const r = this.face(a) + 0.05
      this.o.gerbe(Math.cos(a) * r, l.y + 0.8, Math.sin(a) * r, 2, PLATRE, 1, 0.16, 0.6)
      this.o.gerbe(Math.cos(a) * r, l.y + 0.8, Math.sin(a) * r, 3, ETINCELLE, -1, 0.03, 1.6)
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
      const lame = l.modele === 'pillard' || l.modele === 'mercenaire'
      return (lame ? COMBAT.TAILLE : f.etat === 'siege' ? COMBAT.HAUT : COMBAT.ESTOC) + u
    }
    if (l.touche >= 0) return COMBAT.TOUCHE + Math.min(0.995, l.touche)
    if (l.abri > 0.01) return COMBAT.ABRI + l.abri * 0.99
    if (vainqueur && f.camp === 'defense') return COMBAT.ACCLAMER
    return l.garde > 0.01 ? COMBAT.GARDE + l.garde * 0.99 : 0
  }

  private dessiner(b: BattleState, n: number, dt: number): void {
    const F = this.o.files
    const t = this.o.temps()
    const vainqueur = b.phase !== 'approche' && !b.fighters.some((f) => f.camp === 'attaque' && f.etat !== 'mort' && f.etat !== 'fuite')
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
      const phase = (l.foulee - t * 7.5 * (0.4 + l.marche)) % TAU
      if (l.modele === 'belier') {
        this.montrerBelier(l, y, t)
        continue
      }
      const g = this.geste(l, vainqueur)
      let { x, z } = l
      if (l.modele === 'char') {
        F.char.mettre(x, y, z, l.lacet, l.teinte, 1, phase, l.marche, 0, chute)
        x += Math.sin(l.lacet) * CAISSE
        z += Math.cos(l.lacet) * CAISSE
        if (chute === 0) y += 0.42
        F.soldat.mettre(x, y, z, l.lacet, l.teinte, 1, phase, 0, g, chute)
      } else F[l.modele].mettre(x, y, z, l.lacet, l.teinte, k, phase, l.marche, g, chute)
      if (l.mort < 0) {
        if (f.camp === 'defense') {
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
      if (n >= 3 && f.etat === 'siege' && f.camp === 'attaque' && l.sol < T.Y_DOUVE) F.fascine.mettre(x, T.Y_DOUVE + 0.16, z, l.lacet, NEUTRE)
    }
    for (const e of this.echelles) {
      e.age += dt
      // le pan tombe, l'échelle qui s'y appuyait part à la renverse
      if (b.secteurs.some((q) => q.breche && Math.abs(ecart(q.angle, e.a)) < 0.2)) e.chute += dt
      if (e.chute > 14) continue
      const r = this.pied(n, 0) - 0.18
      const h = RONDE[n] + 1.15 - ECHELLE.haut
      const leve = e.chute > 0 ? Math.min(1, (e.chute / 1.2) ** 2) : Math.max(0, 1 - e.age / 1.1) ** 2
      F.echelle.mettre(Math.cos(e.a) * (r - h * ECHELLE.pente), mix(h, Math.max(h, 0) + 0.05, leve) - lisse(10, 14, e.chute) * 0.6, Math.sin(e.a) * (r - h * ECHELLE.pente), Math.atan2(-Math.cos(e.a), -Math.sin(e.a)), NEUTRE, 1, 0, 0, 0, leve)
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
    F.belier.mettre(l.x, y - casse * 0.2, l.z, l.lacet, NEUTRE, 1, (l.foulee * 1.09 - t * 3) % TAU, 0, -2 - Math.max(0, l.coup), casse * 0.06)
    for (let i = 0; i < 6; i++) {
      const x = i % 2 ? 0.34 : -0.34
      const z = -0.8 - (i >> 1) * 0.75
      const u = mort ? borne((l.mort - i * 0.09) / 0.55, 0, 1) : 0
      const ph = (l.foulee + i * 1.9 - t * 7.5 * (0.4 + l.marche)) % TAU
      F.civil.mettre(l.x + c * x + s * z, y, l.z - s * x + c * z, l.lacet, i % 3 ? BRUN : ROUGE, 0.98 + (i % 3) * 0.03, ph, l.marche, u > 0 ? 0 : COMBAT.POUSSER, u > 0 ? (i % 4) * 2 + u * u : 0)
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
        const [x, z] = T.versMonde(p.x1, p.y1 + 6)
        l.mire = Math.atan2(x - l.x, z - l.z)
        break
      }
    if (!p0) {
      const tour = b.toursDef.some((e) => Math.abs(e.x - p.x0) < 0.5 && Math.abs(e.y - 12 - p.y0) < 0.5)
      const [x, z] = T.versMonde(p.x0, p.y0 + (tour ? 44 : 8))
      p0 = [x, tour ? (this.plan.guets.find((g) => g.sorte === 'tour')?.y ?? 4) + 1 : 3.4, z]
      if (!tour) k = 1.9 // le trait d'un scorpion
    }
    const c = this.suivis.get(p.targetId)
    const [x, z] = c ? [c.x, c.z] : T.versMonde(p.x1, p.y1 + 6)
    const a = this.R() * TAU
    const e = 0.22 + this.R() * 0.45
    const x1 = x + Math.cos(a) * e
    const z1 = z + Math.sin(a) * e
    const y1 = Math.max(T.hauteur(x1, z1, n >= 3), T.Y_DOUVE - 0.45)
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
      const [x, z] = T.versMonde(e.x, e.y + (e.type === 'impact' ? 8 : e.type === 'poussiere' ? 5 : 0))
      if (e.type === 'foudre' || (e.type === 'divin' && e.dieu === 'zeus')) foudroyer(x, z)
      else if (e.type === 'divin' || e.type === 'benediction' || e.type === 'heros') gerbe(x, 0.4, z, 34, [2.6, 1.8, 0.6], -1, 0.22, 2.2)
      else if (e.type === 'breche') this.crouler(Math.atan2(z, x), n)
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
        const r = T.R_MUR + (this.R() - 0.4) * 5
        gerbe(Math.cos(a) * r, 0.3 + this.R() * 1.6, Math.sin(a) * r, 2, PLATRE, 1, 1 + this.R(), 1.2)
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
      this.o.files.gravat.mettre(q.x, q.y - lisse(12, 15, q.age) * 0.9, q.z, q.lacet, n === 1 ? [0.55, 0.42, 0.28] : [0.8, 0.75, 0.64], q.k, 0, 0, 0, q.roule)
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
  /** un pan s'écroule : les blocs partent de toute la hauteur du mur */
  private crouler(a: number, n: number): void {
    if (n === 0) return
    this.ruines.push({ a, reste: 3.2 })
    for (let i = 0; i < 54; i++) {
      const c = a + (this.R() - 0.5) * 0.2
      const r = T.R_MUR + (this.R() - 0.5) * 1.8
      const v = (this.R() - 0.35) * 3.4
      this.eclats.push({ x: Math.cos(c) * r, y: 0.4 + this.R() * RONDE[n], z: Math.sin(c) * r, vx: Math.cos(c) * v + (this.R() - 0.5), vy: this.R() * 1.6, vz: Math.sin(c) * v + (this.R() - 0.5), lacet: this.R() * TAU, roule: this.R() * 0.4, k: 0.3 + this.R() * 0.5, age: this.R() * 2 })
    }
    for (let i = 0; i < 9; i++) {
      const c = a + (i / 8 - 0.5) * 0.2
      this.o.gerbe(Math.cos(c) * T.R_MUR, 0.4 + this.R() * RONDE[n], Math.sin(c) * T.R_MUR, 7, PLATRE, 1, 1.4, 1.9)
    }
  }
}
