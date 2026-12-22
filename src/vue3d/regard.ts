import { borne, lisse, mix, type V3 } from './maths'
import { hauteurVolee, type Enceinte, type Guet, type Volee } from './cite/murs'
import type { Camera } from './moteur'
import type { Obstacles } from './obstacles'
import { DOUVE, hauteur, R_MUR, Y_EAU } from './terrain'

/** le rempart tel qu'on l'arpente ; sans plan détaillé, un simple anneau */
export type Ronde = Pick<Enceinte, 'h' | 'r0' | 'r1' | 'coupes'> & Partial<Enceinte>
/** un trajet imposé : on gravit une échelle ou une volée, pas à pas */
export interface Trajet {
  pas: V3[]
  /** ce vers quoi le corps reste tourné sur une échelle, et le regard à l'arrivée */
  face?: number
  vers?: number
  fin: () => void
}
/** le pays qu'on arpente ; par défaut, celui de la cité */
export interface Pays {
  hauteur: (x: number, z: number, douve?: boolean) => number
  /** niveau de la mer, où l'on n'entre pas */
  eau: number
  /** les pieds ne descendent jamais plus bas */
  fond: number
}
const TROADE: Pays = { hauteur, eau: Y_EAU, fond: -0.1 }
const tour = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/*
 * ═══════════════════════════ TROIS FAÇONS DE REGARDER ═══════════════════════════
 *  · SURVOL : on tourne autour du village comme autour d'une maquette ;
 *  · VISITE : la caméra se promène seule, de plan en plan ;
 *  · À PIED : à hauteur d'homme, murs et mer font obstacle.
 */
export type Mode = 'survol' | 'visite' | 'pied' | 'portrait'

export interface Pose {
  x: number
  y: number
  z: number
  lacet: number
  site: number
  dist: number
}

export const DEPART: Pose = { x: -2, y: 8, z: 0, lacet: -0.26, site: 0.31, dist: 95 }

const VISITE: (Pose & { d: number })[] = [
  { x: 0, y: 1, z: 4, lacet: -0.5, site: 0.42, dist: 96, d: 8 },
  { x: 24, y: 3, z: 0, lacet: 0.75, site: 0.2, dist: 38, d: 7 },
  { x: 14, y: 2, z: 0, lacet: 1.35, site: 0.17, dist: 24, d: 7 },
  { x: 0, y: 1.6, z: 0, lacet: 0.55, site: 0.22, dist: 19, d: 8 },
  { x: -11, y: 3.4, z: -14, lacet: 0.35, site: 0.15, dist: 20, d: 7 },
  { x: -11, y: 3, z: -14, lacet: -0.65, site: 0.27, dist: 27, d: 7 },
  { x: -15, y: 1.5, z: 12, lacet: -0.9, site: 0.3, dist: 22, d: 7 },
  { x: -36, y: 1.5, z: 49, lacet: -1.25, site: 0.22, dist: 34, d: 8 },
  { x: -16, y: 1, z: 40, lacet: -0.35, site: 0.27, dist: 62, d: 8 },
]

export class Regard {
  pays: Pays = TROADE
  mode: Mode = 'survol'
  but: Pose = { ...DEPART }
  private p: Pose = { ...DEPART, dist: 150, site: 0.75, lacet: -0.75 }
  private tv = 0
  /** l'habitant qu'on incarne : ses pieds, son corps, et la caméra derrière lui */
  px = 3
  pz = 8
  py = 0
  corps = Math.PI + 0.9
  plac = -0.9
  psite = -0.22
  /** recul de la caméra ; à zéro, on voit par ses yeux */
  recul = 3.6
  private reculVrai = 3.6
  allure = 0
  foulee = 0
  private vy = 0
  private oeilY = 0
  /** sur le chemin de ronde : la ville en contrebas, la plaine de l'autre côté */
  perche = false
  ronde: Ronde | null = null
  /** au sommet d'une tour de guet */
  guet: Guet | null = null
  /** sur les marches, entre la rue et la ronde */
  volee: Volee | null = null
  trajet: Trajet | null = null
  /** là où un clic lui a demandé d'aller */
  but2: [number, number] | null = null
  /** la porte est barrée pendant l'assaut */
  barree = false
  /** l'écran de création : à quelle distance on se regarde */
  cadre = 2.6
  private face = 0
  /** une conversation est ouverte : on ne marche pas en parlant */
  occupe = false
  touches = new Set<string>()
  douve = false
  mur = true
  obstacles: Obstacles | null = null
  /** cadrage à retrouver après l'assaut ; oublié dès que le joueur prend la main */
  private avant: Pose | null = null

  changer(m: Mode): void {
    if (m === 'survol' && this.mode === 'visite') this.but = { ...this.p }
    if (m === 'survol' && this.mode === 'pied') {
      this.p = { x: this.px, y: this.py + 1, z: this.pz, lacet: -this.plac, site: 0.2, dist: 5 }
      this.but = { ...DEPART, x: this.px * 0.4, z: this.pz * 0.4, lacet: -this.plac, dist: 70 }
    }
    if (m === 'portrait') this.face = this.corps
    this.tv = 0
    this.mode = m
    this.touches.clear()
  }
  /** la caméra se penche d'elle-même sur le front attaqué, puis rend le cadrage */
  suivreAssaut(front: [number, number] | null): void {
    if (this.mode !== 'survol') return
    if (front && !this.avant) {
      this.avant = { ...this.but }
      const a = Math.atan2(front[0], front[1]) + 0.55
      const l = a + Math.round((this.but.lacet - a) / (2 * Math.PI)) * 2 * Math.PI
      this.but = { x: front[0] * 1.06, y: 1.5, z: front[1] * 1.06, lacet: l, site: 0.42, dist: 46 }
    } else if (!front && this.avant) {
      this.but = this.avant
      this.avant = null
    }
  }
  /** le corps cache-t-il la vue ? alors on ne le dessine pas */
  get visible(): boolean {
    return this.reculVrai > 0.95
  }
  recentrer(): void {
    this.but = { ...DEPART, lacet: this.but.lacet - Math.round((this.but.lacet - DEPART.lacet) / 6.283) * 6.283 }
    this.but.lacet = DEPART.lacet
  }
  poser(p: Partial<Pose>): void {
    this.but = { ...this.but, ...p }
    this.p = { ...this.but }
  }
  tourner(dx: number, dy: number): void {
    if (this.mode === 'portrait') {
      this.corps += dx * 0.01
      return
    }
    if (this.mode === 'pied') {
      this.plac += dx * 0.0035
      this.psite = borne(this.psite - dy * 0.003, -1.25, 0.7)
      return
    }
    this.avant = null
    this.but.lacet -= dx * 0.0052
    this.but.site = borne(this.but.site + dy * 0.0042, 0.06, 1.45)
  }
  glisser(dx: number, dy: number): void {
    this.avant = null
    const k = this.but.dist * 0.00095
    const c = Math.cos(this.but.lacet)
    const s = Math.sin(this.but.lacet)
    this.but.x = borne(this.but.x - (dx * c + dy * s) * k, -70, 70)
    this.but.z = borne(this.but.z - (-dx * s + dy * c) * k, -70, 72)
  }
  zoomer(f: number): void {
    if (this.mode === 'portrait') {
      this.cadre = borne(this.cadre * f, 0.9, 3.4)
      return
    }
    if (this.mode === 'pied') {
      this.recul = this.recul * f < 1.1 ? (f < 1 ? 0 : 1.3) : Math.min(9, this.recul * f)
      return
    }
    this.but.dist = borne(this.but.dist * f, 9, 190)
  }

  /** déplace l'habitant d'un coup : on prend sa place, ou l'on monte au rempart */
  placer(x: number, z: number, corps = this.corps, perche = false): void {
    this.px = x
    this.pz = z
    this.corps = corps
    this.perche = perche
    this.guet = null
    this.volee = null
    this.trajet = null
    this.but2 = null
    if (perche && this.ronde?.saillies) {
      // jamais dans l'épaisseur d'une tour ni contre un râtelier
      const a = Math.atan2(z, x)
      const q = borne(Math.hypot(x, z), ...this.couloir(a))
      this.px = Math.cos(a) * q
      this.pz = Math.sin(a) * q
    }
    this.py = perche && this.ronde ? this.ronde.h : Math.max(this.pays.fond, this.pays.hauteur(x, z, this.douve))
  }
  sauter(): void {
    if (!this.occupe && !this.trajet && this.vy === 0 && this.py <= this.sol() + 0.01) this.vy = 3.4
  }
  private sol(): number {
    if (this.guet) return this.guet.y
    if (this.perche && this.ronde) return this.ronde.h
    if (this.volee && this.ronde) return hauteurVolee(this.volee, Math.atan2(this.pz, this.px), this.ronde.h)
    return Math.max(this.pays.fond, this.pays.hauteur(this.px, this.pz, this.douve), this.obstacles?.sol(this.px, this.pz, this.py) ?? -9)
  }

  /** avance sur le trajet imposé ; une échelle se monte moins vite qu'on ne marche */
  private suivre(dt: number, j: Trajet): void {
    let reste = dt
    while (reste > 1e-5 && j.pas.length) {
      const [x, y, z] = j.pas[0]
      const dx = x - this.px
      const dy = y - this.py
      const dz = z - this.pz
      const plat = Math.hypot(dx, dz)
      const d = Math.hypot(plat, dy)
      const droit = Math.abs(dy) > plat * 2
      const v = droit ? 1.9 : 2.8
      const k = d < 1e-4 ? 1 : Math.min(1, (v * reste) / d)
      this.px += dx * k
      this.py += dy * k
      this.pz += dz * k
      reste -= (d * k) / v
      if (k === 1) j.pas.shift()
      const a = droit && j.face !== undefined ? j.face : plat > 0.02 ? Math.atan2(dx, dz) : this.corps
      this.corps += tour(a - this.corps) * (1 - Math.exp(-dt * 10))
    }
    if (j.vers !== undefined) this.plac += tour(j.vers - this.plac) * (1 - Math.exp(-dt * 2.2))
    this.allure += (0.85 - this.allure) * (1 - Math.exp(-dt * 12))
    this.foulee += dt * 9
    this.vy = 0
    if (!j.pas.length) {
      this.trajet = null
      j.fin()
    }
  }

  private marcher(dt: number): void {
    if (this.trajet) return this.suivre(dt, this.trajet)
    const t = this.touches
    const ici = (...k: string[]) => (k.some((c) => t.has(c)) ? 1 : 0)
    const av = this.occupe ? 0 : ici('KeyW', 'ArrowUp') - ici('KeyS', 'ArrowDown')
    const lat = this.occupe ? 0 : ici('KeyD') - ici('KeyA')
    this.plac += (ici('ArrowRight') - ici('ArrowLeft')) * dt * 1.9
    const fx = Math.sin(this.plac)
    const fz = -Math.cos(this.plac)
    let dx = fx * av - fz * lat
    let dz = fz * av + fx * lat
    if (av || lat) this.but2 = null
    else if (this.but2 && !this.occupe) {
      dx = this.but2[0] - this.px
      dz = this.but2[1] - this.pz
      if (Math.hypot(dx, dz) < 0.3) {
        this.but2 = null
        dx = dz = 0
      }
    }
    const n = Math.hypot(dx, dz)
    let v = 0
    if (n > 0) {
      const pas = (ici('ShiftLeft', 'ShiftRight') ? 6 : 2.6) * dt
      const [x, z] = this.permis(this.px + (dx / n) * pas, this.pz + (dz / n) * pas)
      v = Math.hypot(x - this.px, z - this.pz) / dt
      if (this.but2 && v < 0.3) this.but2 = null
      this.px = x
      this.pz = z
      const a = Math.atan2(dx, dz)
      this.corps += Math.atan2(Math.sin(a - this.corps), Math.cos(a - this.corps)) * (1 - Math.exp(-dt * 14))
    }
    this.allure += ((v > 0.3 ? (v > 5 ? 1.25 : 0.85) : 0) - this.allure) * (1 - Math.exp(-dt * 12))
    this.foulee += dt * Math.min(v, 9) * 2.9
    const sol = this.sol()
    if (this.vy !== 0 || this.py > sol + 0.4) {
      this.vy -= dt * 11
      this.py += this.vy * dt
      if (this.py <= sol) {
        this.py = sol
        this.vy = 0
      }
    } else this.py = mix(this.py, sol, 1 - Math.exp(-dt * 14))
  }

  /** la pierre arrête-t-elle le regard en ce point ? */
  private masque(x: number, y: number, z: number): boolean {
    if (this.obstacles?.bute(x, z, y - 0.2, y + 0.2)) return true
    const p = this.ronde
    if (!this.mur || !p || y < -0.5) return false
    const v = Math.hypot(x, z) - R_MUR
    if (v < -4 || v > 5) return false
    const a = Math.atan2(z, x)
    const porte = x > 0 && Math.abs(z) < 1.9
    const e = p.e ?? 1.25
    const m = 0.2 // l'épaisseur du plan proche
    // les tours : pleines, sauf le passage de la ronde et l'étage de guet
    for (const g of p.guets ?? []) {
      const d = tour(a - g.a)
      if (Math.abs(d) > 0.13) continue
      const r = v + R_MUR
      const u = Math.abs(Math.sin(d) * r)
      const w = Math.cos(d) * r - R_MUR
      const q = g.w / 2 + m
      if (u > q + 0.5 || Math.abs(w - g.vc) > q + 0.5) continue
      if (g.toit !== null && y > g.toit - m) {
        if (y < g.toit + 1.5 - Math.max(u, Math.abs(w - g.vc)) * 0.6) return true
        continue
      }
      if (u > q || Math.abs(w - g.vc) > q || y > g.y + 0.1) continue
      if (y > g.y - 0.22 - m) return true
      if (p.h < 2.5) continue // au niveau 1, quatre poteaux n'arrêtent rien
      if (y > p.h && w > g.v0 - 0.1 && w < g.v1 - m) {
        // sous les arches latérales, la tête de mur descend plus bas que le plafond
        if (u > g.w / 2 - 0.34 - m && (y > p.h + 1.6 || w < g.v0 + 0.2)) return true
        continue
      }
      if (y > p.h && y < p.h + 1.9 && u < g.w / 2 - 0.8 && w < g.v1) continue
      return true
    }
    if (p.coupes.some(([c, l]) => Math.abs(tour(a - c)) < l)) return y < 0.6 && Math.abs(v) < 2
    if (porte) {
      const h2 = p.h + (p.h < 3 ? 2.1 : 2.5)
      if (y > h2 - m && y < h2 + 1.6 && v > -1.7 && v < 1.8) return true
      if (y > p.h && y < h2 && v > 0.55 && v < 1.5 && p.h > 2.5) return true
      if (y < p.h - 0.6 && Math.abs(z) < 1.15) return this.barree && v > 0.3 && v < 1.1
      return y < p.h + 0.1 && v > -e - 0.3 && v < 1.5
    }
    // sous un hourd ou une galerie, le toit arrête aussi
    for (const c of p.couverts ?? []) if (Math.abs(tour(a - c.a)) < c.d + 0.01 && v > c.v0 - m && v < e + 0.6 && (y > c.y - m ? y < c.y + 1 : p.h < 3 && v > e && y > p.h - 0.4)) return true
    if (Math.abs(v) < e + m && y < p.h + (v > e - 0.4 ? 0.75 : 0.1)) return true
    return (p.volees ?? []).some((q) => !q.echelle && v + R_MUR > q.r0 - m && v < 0 && Math.abs(tour(a - (q.a0 + q.a2) / 2)) < (q.a2 - q.a0) / 2 && y < hauteurVolee(q, a, p.h) + 0.15)
  }

  /** la ronde se resserre au passage des tours, des échelles et des râteliers */
  private couloir(a: number): [number, number] {
    const p = this.ronde!
    let { r0, r1 } = p
    for (const s of p.saillies ?? []) {
      const d = Math.abs(tour(a - s.a)) * R_MUR
      if (d > s.d + 0.5) continue
      const k = lisse(s.d + 0.5, s.d, d)
      if (s.v0 !== undefined) r0 = Math.max(r0, mix(p.r0, R_MUR + s.v0, k))
      if (s.v1 !== undefined) r1 = Math.min(r1, mix(p.r1, R_MUR + s.v1, k))
    }
    return [r0, Math.max(r0, r1)]
  }

  /** sur la plate-forme : ni par-dessus le parapet, ni dans la trappe */
  private surTour(x: number, z: number, g: Guet): [number, number] {
    const c = Math.cos(g.a)
    const s = Math.sin(g.a)
    let u = borne(x * s - z * c, -g.demi, g.demi)
    let w = borne(x * c + z * s - R_MUR - g.vc, -g.demi, g.demi)
    // les angles sont pris par les pierres, les javelots et le feu
    const trop = Math.abs(u) + Math.abs(w) - (g.demi * 2 - 0.62)
    if (trop > 0) {
      u -= (Math.sign(u) * trop) / 2
      w -= (Math.sign(w) * trop) / 2
    }
    const du = u - g.eu
    const dw = w - (g.v1 - 0.38 - g.vc)
    if (Math.abs(du) < 0.55 && Math.abs(dw) < 0.55) {
      // on contourne la trappe par le bord le plus proche
      const gauche = 0.55 + du
      const devant = 0.55 - dw
      const derriere = 0.55 + dw
      if (gauche <= devant && gauche <= derriere) u -= gauche
      else w += devant < derriere ? devant : -derriere
    }
    const r = R_MUR + g.vc + w
    return [c * r + s * u, s * r - c * u]
  }

  /** où l'on a le droit de mettre le pied : on glisse le long des obstacles */
  private permis(x: number, z: number): [number, number] {
    const o = this.obstacles
    if (this.guet) return this.surTour(x, z, this.guet)
    if (this.volee) return this.surMarches(x, z, this.volee)
    if (o && !this.perche && !o.libre(x, z, this.py) && o.libre(this.px, this.pz, this.py)) {
      // on glisse le long de ce qui arrête
      if (o.libre(x, this.pz, this.py)) z = this.pz
      else if (o.libre(this.px, z, this.py)) x = this.px
      else return [this.px, this.pz]
    }
    if (!this.perche)
      for (const [bx, bz, br] of this.ronde?.bornes ?? []) {
        const d = Math.hypot(x - bx, z - bz)
        if (d < br + 0.25 && d > 1e-3) [x, z] = [bx + ((x - bx) / d) * (br + 0.25), bz + ((z - bz) / d) * (br + 0.25)]
      }
    if (this.perche && this.ronde) {
      const { coupes } = this.ronde
      let a = Math.atan2(z, x)
      const r = Math.hypot(x, z)
      const [r0, r1] = this.couloir(a)
      // au palier, on s'engage dans l'escalier
      if (r < r0)
        for (const v of this.ronde.volees ?? [])
          if (!v.echelle && Math.abs(tour(a - (v.a1 + v.a2) / 2)) < (v.a2 - v.a1) / 2 - 0.004) {
            if (r > v.r1) return [x, z]
            this.perche = false
            this.volee = v
            return [x, z]
          }
      const q = borne(r, r0, r1)
      const sens = Math.sign(Math.sin(a - Math.atan2(this.pz, this.px))) || 1
      // une tour se traverse par ses portes ; une brèche ne se saute pas. Deux tours peuvent se toucher.
      for (let i = 0; i < 3; i++)
        for (const [c, l, plein] of coupes) {
          if (Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) >= l) continue
          if (plein) return [this.px, this.pz]
          a = c + sens * (l + 0.002)
        }
      return [Math.cos(a) * q, Math.sin(a) * q]
    }
    const r = Math.hypot(x, z)
    const r0 = Math.hypot(this.px, this.pz)
    if (this.mur) {
      const dedans = R_MUR - 2.5
      const dehors = this.douve ? DOUVE[1] + 0.7 : R_MUR + 2
      if (r > dedans && r < dehors) {
        // l'axe de la porte : étroit sous la voûte, plus large sur le pont
        const l = 1.05 + 0.5 * lisse(R_MUR + 1.7, R_MUR + 3, r)
        const engage = r0 > dedans && r0 < dehors && this.px > 0 && Math.abs(this.pz) < 1.7
        if (x > 0 && (engage || Math.abs(z) < l)) {
          // vantaux clos, on s'arrête devant, de quelque côté qu'on soit
          const v = R_MUR + ((this.ronde?.h ?? 9) < 2.5 ? -0.35 : 0.7) // au niveau 1, ils battent en retrait
          if (this.barree) x = this.px < v ? Math.min(x, v - 0.4) : Math.max(x, v + 0.4)
          return [x, borne(z, -l, l)]
        }
        // le pied d'un escalier : on y monte sans rien demander
        const a = Math.atan2(z, x)
        for (const v of (r0 <= R_MUR && this.ronde?.volees) || [])
          if (!v.echelle && r < v.r1 && tour(a - v.a0) > -1.3 / R_MUR && tour(a - v.a0) < 0.012) {
            this.volee = v
            return [x, z]
          }
        const q = r0 <= R_MUR ? dedans : dehors
        return [(x / r) * q, (z / r) * q]
      }
    }
    if (r > 130) return [this.px, this.pz]
    // un quai porte au-dessus de l'eau : on n'arrête que là où rien ne tient le pied
    const vide = (x: number, z: number) => Math.max(this.pays.hauteur(x, z), this.obstacles?.sol(x, z, this.py) ?? -99) < this.pays.eau + 0.12
    // les deux pieds, pas seulement le milieu du corps
    const noye = (x: number, z: number) => vide(x + 0.16, z) || vide(x - 0.16, z) || vide(x, z + 0.16) || vide(x, z - 0.16)
    if (noye(x, z)) {
      if (!noye(x, this.pz)) return [x, this.pz]
      if (!noye(this.px, z)) return [this.px, z]
      return [this.px, this.pz]
    }
    return [x, z]
  }

  /** entre le pied et le palier : le mur d'un côté, le vide de l'autre */
  private surMarches(x: number, z: number, v: Volee): [number, number] {
    let r = Math.hypot(x, z)
    const p = this.ronde
    const a = Math.min(Math.atan2(z, x) + (v.a2 > Math.PI && z < 0 ? 2 * Math.PI : 0), v.a2 - 0.008)
    const u = tour(a - v.a0)
    if (!p) return [this.px, this.pz]
    const h = hauteurVolee(v, a, p.h)
    if (r > v.r1 - 0.2) {
      if (tour(a - v.a1) > 0.004) {
        // le palier donne de plain-pied sur la ronde
        if (r > v.r1) {
          this.volee = null
          this.perche = true
        }
      } else r = v.r1 - 0.2
    }
    if (h < 0.45 && (r < R_MUR - 2.5 || u < -1.2 / R_MUR)) {
      this.volee = null
      r = Math.min(r, R_MUR - 2.5)
    } else if (h >= 0.45) r = Math.max(r, v.r0 + 0.22)
    return [Math.cos(a) * r, Math.sin(a) * r]
  }

  camera(dt: number, ratio: number): Camera {
    if (this.mode === 'portrait') {
      // de face, légèrement décalé : le panneau de création occupe la droite
      const a = this.face + 0.18
      const c = this.cadre
      const y = this.py + 0.62 + (1 - Math.min(1, (c - 0.9) / 1.7)) * 0.42
      const cote = ratio > 1 ? c * 0.3 : 0
      const cible: V3 = [this.px - Math.cos(a) * -cote, y - (ratio > 1 ? 0 : c * 0.22), this.pz + Math.sin(a) * -cote]
      return { oeil: [cible[0] + Math.sin(a) * c, y + 0.12, cible[2] + Math.cos(a) * c], cible, fov: 0.62 }
    }
    if (this.mode === 'pied') {
      this.marcher(dt)
      // la tête suit de près, mais sans les à-coups du terrain
      const y = this.py + 1.12
      this.oeilY = Math.abs(this.oeilY - y) > 2 ? y : mix(this.oeilY, y, 1 - Math.exp(-dt * 12))
      const c = Math.cos(this.psite)
      const d: V3 = [Math.sin(this.plac) * c, Math.sin(this.psite), -Math.cos(this.plac) * c]
      const cote = this.recul > 0 ? Math.min(0.4, this.recul * 0.12) : 0
      const tete: V3 = [this.px + Math.cos(this.plac) * cote, this.oeilY + cote * 0.4, this.pz + Math.sin(this.plac) * cote]
      let libre = 0
      while (libre < this.recul && !this.masque(tete[0] - d[0] * (libre + 0.25), tete[1] - d[1] * (libre + 0.25), tete[2] - d[2] * (libre + 0.25))) libre += 0.15
      libre = Math.min(libre, this.recul)
      this.reculVrai = libre < this.reculVrai ? mix(this.reculVrai, libre, 1 - Math.exp(-dt * 18)) : mix(this.reculVrai, libre, 1 - Math.exp(-dt * 4))
      const k = this.reculVrai
      const oeil: V3 = [tete[0] - d[0] * k, tete[1] - d[1] * k, tete[2] - d[2] * k]
      oeil[1] = Math.max(oeil[1], this.pays.hauteur(oeil[0], oeil[2], this.douve) + 0.3, this.pays.fond - 0.1)
      return { oeil, cible: [tete[0] + d[0] * 4, tete[1] + d[1] * 4, tete[2] + d[2] * 4], fov: 0.95 }
    }
    if (this.mode === 'visite') {
      this.tv += dt
      let t = this.tv
      let i = 0
      while (t > VISITE[i % VISITE.length].d) t -= VISITE[i++ % VISITE.length].d
      const a = VISITE[i % VISITE.length]
      const b = VISITE[(i + 1) % VISITE.length]
      const u = lisse(0, 1, t / a.d)
      for (const k of ['x', 'y', 'z', 'lacet', 'site', 'dist'] as const) this.but[k] = mix(a[k], b[k], u)
    }
    const f = 1 - Math.exp(-dt * (this.mode === 'visite' ? 1.6 : 6))
    for (const k of ['x', 'y', 'z', 'lacet', 'site', 'dist'] as const) this.p[k] = mix(this.p[k], this.but[k], f)
    const p = this.p
    // écran étroit : on recule pour garder l'enceinte dans le cadre
    const d = p.dist * (ratio < 1.35 ? Math.min(2, 1.35 / ratio) : 1)
    const c = Math.cos(p.site)
    const oeil: V3 = [p.x + Math.sin(p.lacet) * c * d, p.y + Math.sin(p.site) * d, p.z + Math.cos(p.lacet) * c * d]
    oeil[1] = Math.max(oeil[1], this.pays.hauteur(oeil[0], oeil[2], this.douve) + 1.4, 0.9)
    return { oeil, cible: [p.x, p.y, p.z], fov: 0.68 }
  }
}
