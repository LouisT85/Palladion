import { REDOUTE_CADENCE_MS, TOUR_ANGLES, TOUR_CADENCE_MS } from '../game/data'
import { EFFETS_LIGNE } from '../game/combat'
import type { useGame } from '../game/store'
import type { BattleState } from '../game/types'
import { enPaix, OEUVRE } from './animation'
import { BAIE_POTERNE, baieDe, OUVERT } from './cite/enceintes'
import { BRAS, CITERNE, engins } from './cite/ouvrages'
import { ecart, PASSERELLE, POTERNE, type Enceinte, type Payes } from './cite/murs'
import { garde } from './armurerie'
import { COMBAT, selonDistance } from './engins'
import type { File12 } from './file'
import { anonyme, signer, troupe } from './individus'
import { borne, lisse, mix, type V3 } from './maths'
import * as T from './terrain'

/*
 * LA DÉFENSE À L'ŒUVRE. Le moteur de bataille compte ; ici, on montre qui tire,
 * d'où, et ce que la porte endure. Rien ne bouge qui n'ait son effet dans les
 * règles, et tout s'arrête avec lui : une tour se tait quand son pan tombe, la
 * redoute parle quand l'enceinte est percée, le bastion tant que la porte tient.
 */

type Etat = ReturnType<typeof useGame.getState>
type Projectile = BattleState['projectiles'][number]
const BLEU = [0.22, 0.32, 0.46]
/** ceux qui servent l'enceinte, puis celles qui puisent, chacune avec son hydrie */
const GARDES = troupe(BLEU, 24, 0.17)
const PUISEUSES = troupe([0.66, 0.56, 0.42], 3, 0.43)
const BLANC = [1, 1, 1]
const HYDRIES = troupe(BLANC, 3, 0.43)
const POURVOYEUR = signer([0.38, 0.42, 0.22], anonyme(0, 0.77))
const PLATRE = [0.72, 0.68, 0.58]
const BOIS = [0.34, 0.22, 0.11]
const SUIE = [0.2, 0.18, 0.17]
const TAU = Math.PI * 2
/** la portée des tours et de la redoute, un peu élargie : on bande avant qu'il ne soit trop tard */
const GUET = 260

export interface Vue {
  s: Etat
  dt: number
  /** l'horloge des shaders, et celle du jeu */
  t: number
  now: number
  nuit: boolean
  ronde: Enceinte | null
  /** le niveau de la redoute que l'on voit debout, 0 si elle est en chantier */
  redoute: number
  /** où se tient vraiment un combattant */
  ou: (id: string) => V3 | null
}
interface Outils {
  files: Record<string, File12>
  gerbe: (x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number) => void
  oeil: () => V3 | null
}
interface Engin {
  lacet: number
  site: number
  /** combien la corde est tendue, et le recul du dernier trait */
  tendu: number
  recul: number
  casse: number
}
interface Jet {
  p0: V3
  p1: V3
  age: number
  dur: number
  haut: number
  piece: string
  k: number
}
export interface Depart {
  p: V3
  k: number
  piece: string
}

const tourner = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const point = (a: number, u: number, v: number): [number, number] => {
  const r = T.R_MUR + v
  return [Math.cos(a) * r + Math.sin(a) * u, Math.sin(a) * r - Math.cos(a) * u]
}
const vivant = (f: BattleState['fighters'][number]) => f.camp === 'attaque' && f.etat !== 'mort' && f.etat !== 'fuite' && f.hp > 0

export class Defense {
  /** les feux d'alarme : ils éclairent tant que le danger dure */
  readonly feux: [number, number, number, number][] = []
  payes: Payes = {}
  /** 1 : la porte est grande ouverte */
  private ouvert = 1
  private barre = 0
  private poterne = 0
  /** des hommes sont dehors depuis la dernière charge */
  private sortis = false
  private secousse = 9
  private force = 0
  private tombee = -1
  private alarme = 0
  private sonne = 0
  private danger = false
  private archers = TOUR_ANGLES.map((a) => ({ lacet: Math.PI / 2 - a, coup: -1, prochain: 0 }))
  private engins: Engin[] = []
  private jets: Jet[] = []
  private guetteurs = [0, 1, 2].map((i) => ({ coup: i * 0.31, lance: false }))
  private debut = -1
  private fume = 0

  constructor(private o: Outils) {}

  /** par où la troupe sort quand elle charge : la poterne si on l'a creusée */
  get passage(): number | null {
    return PASSERELLE.ouverte ? POTERNE : null
  }
  /** la porte s'ouvre pour la charge, faute de poterne */
  sort = false

  /** le bélier vient de porter */
  belier(): void {
    this.secousse = 0
    this.force = 1
  }

  /** d'où part ce trait, si c'est une tour ou un scorpion qui le tire */
  depart(b: BattleState, p: Projectile): Depart | null {
    const pres = (e: { x: number; y: number }, dy: number) => Math.abs(e.x - p.x0) < 0.5 && Math.abs(e.y - dy - p.y0) < 0.5
    const i = b.toursDef.findIndex((e) => pres(e, 12))
    if (i >= 0) {
      const q = this.placeArcher(i)
      if (!q) return null
      const [x, z] = T.versMonde(p.x1, p.y1 + 6)
      const l = Math.atan2(x - q[0], z - q[2])
      this.archers[i].lacet = l
      this.archers[i].coup = Math.max(0.72, this.archers[i].coup)
      return { p: [q[0] + Math.sin(l) * 0.35, q[1] + 0.95, q[2] + Math.cos(l) * 0.35], k: 1.35, piece: 'fleche' }
    }
    const j = (b.redouteDef ?? []).findIndex((e) => pres(e, 8))
    const e = j < 0 ? -1 : this.rang(b, j)
    const m = this.engins[e]
    if (!m) return null
    const [x, z] = T.versMonde(p.x1, p.y1 + 6)
    const g = engins(this.engins.length)[e]
    m.lacet = Math.atan2(x - g.p[0], z - g.p[2])
    m.recul = 1
    const bouche = this.monter(g.p, m, 0, 0.32, 1)
    this.o.gerbe(...bouche, 5, PLATRE, 1, 0.16, 0.8)
    return { p: bouche, k: 1.15, piece: 'd-trait' }
  }
  /** les postes du moteur ne sont pas rangés comme les engins : on les apparie de gauche à droite */
  private rang(b: BattleState, j: number): number {
    const l = b.redouteDef ?? []
    return l.filter((e) => e.x < l[j].x).length
  }

  private plan: Enceinte | null = null
  private placeArcher(i: number): V3 | null {
    const g = this.plan?.guets.find((g) => g.sorte === 'tour' && ecart(g.a, TOUR_ANGLES[i]) < 0.01)
    if (!g) return null
    const [x, z] = point(g.a, 0, g.vc + g.demi * 0.62)
    return [x, g.y, z]
  }
  /** un point de l'engin, dans son repère, porté dans celui du monde */
  private monter(p: V3, m: Engin, x: number, y: number, z: number): V3 {
    const [cs, ss, c, s] = [Math.cos(m.site), Math.sin(m.site), Math.cos(m.lacet), Math.sin(m.lacet)]
    const zz = z * cs - y * ss - m.recul * 0.12
    return [p[0] + c * x + s * zz, p[1] + 0.72 + y * cs + z * ss, p[2] - s * x + c * zz]
  }

  image(v: Vue): void {
    const { s, dt } = v
    const b = s.battle
    this.plan = v.ronde
    this.payes = s.defenses ?? {}
    this.feux.length = 0
    if (b && this.debut !== b.startedAt) {
      this.debut = b.startedAt
      this.tombee = -1
      this.jets.length = 0
      for (const a of this.archers) a.coup = -1
    }
    const danger = !!b || s.warned
    if (danger && !this.danger) this.sonne = 5
    this.danger = danger
    this.sonne = Math.max(0, this.sonne - dt)
    this.alarme += ((danger ? 1 : 0) - this.alarme) * (1 - Math.exp(-dt * (danger ? 1.6 : 0.5)))
    const charge = !!b && !!b.ordres && EFFETS_LIGNE[b.ordres.ligne].sortie
    const basse = !!v.ronde && v.ronde.poterne !== null
    // on n'enferme pas dehors ceux qui sont sortis : le passage attend leur retour
    if (charge) this.sortis = true
    else if (this.sortis) this.sortis = !!b && b.fighters.some((f) => {
      const p = f.camp === 'defense' && f.etat !== 'mort' && f.hp > 0 ? v.ou(f.id) : null
      return !!p && p[1] < 1.5 && Math.hypot(p[0], p[2]) > T.R_MUR - 1.5
    })
    const issue = charge || this.sortis
    this.sort = issue && !basse
    this.poterne = borne(this.poterne + (issue && basse ? dt : -dt) * 0.9, 0, 1)
    PASSERELLE.ouverte = issue && basse
    PASSERELLE.sortie = v.ronde && v.ronde.h > 3.5 ? lisse(0.35, 1, this.poterne) : 0
    if (v.ronde) {
      this.garder(v, v.ronde)
      this.veiller(v, v.ronde)
      if (b) this.tours(v, b)
      if (v.ronde.saillant) this.bastion(v, v.ronde)
      if (v.ronde.galeries.length) this.galeries(v, v.ronde)
      if (this.payes.citerne && v.ronde.h > 2.5) this.puiser(v)
    }
    this.scorpions(v)
    this.voler(dt)
  }

  // ── la porte ──

  private garder(v: Vue, p: Enceinte): void {
    const F = this.o.files
    const { s, dt } = v
    const b = s.battle
    const n = s.buildings.remparts.level
    const br = b ? b.secteurs.some((q) => q.breche && ecart(q.angle, 0) < 0.1) : s.brechesMur.some((a) => ecart(a, 0) < 0.1)
    const front = b?.secteurs.find((q) => ecart(q.angle, 0) < 0.1)
    const mal = front ? 1 - borne(front.hp / Math.max(1, front.max), 0, 1) : 0
    // à l'alarme on tire les vantaux à demi ; à l'assaut on barre
    const but = b ? (this.sort ? 0.85 : 0) : s.warned ? 0.42 : 1
    this.ouvert += borne(but - this.ouvert, -dt * 0.75, dt * 0.5)
    this.barre = borne(this.barre + (b && this.ouvert < 0.02 ? dt * 1.6 : -dt * 3), 0, 1)
    this.secousse += dt
    const { r, ys, z } = baieDe(n)
    const etat = mal > 0.68 ? 2 : mal > 0.34 ? 1 : 0
    if (br) {
      if (this.tombee < 0) this.tombee = b ? 0 : 9
      this.tombee += dt
      // les vantaux s'abattent vers la ville ; l'éboulis garde ce qu'il en reste
      if (this.tombee > 1.1) return
    } else this.tombee = -1
    const chute = br ? Math.min(1, (this.tombee / 0.55) ** 2) : 0
    const onde = this.force * Math.exp(-this.secousse * 7) * Math.abs(Math.cos(this.secousse * 34))
    // le bois plie sous le coup, et reste un peu enfoncé quand il est fendu
    const plie = br ? 0.1 : (onde * (0.05 + mal * 0.07) + mal * mal * 0.09) * (this.ouvert < 0.02 ? 1 : 0)
    for (const q of [-1, 1]) {
      const [x, zz] = point(0, q * (r + 0.04), z)
      // éventrée, la porte n'est plus d'aplomb : un gond a lâché, le vantail pend de travers
      const pend = etat === 2 && q < 0 ? 1 : 0
      const l = Math.PI / 2 + (q < 0 ? Math.PI : 0) - q * (this.ouvert * OUVERT + plie + pend * 0.13)
      F[`d-vantail${etat}${q < 0 ? 'b' : ''}`].mettre(x, 0.04 - pend * 0.03, zz, l, BLANC, 1, 0, 0, 0, chute ? (q < 0 ? 2 : 0) + Math.max(chute * 0.99, pend * 0.035) : pend * 2.035)
    }
    if (this.barre > 0 && !br) {
      // deux demi-barres : elles tombent dans leurs crochets, puis ploient au milieu
      const y = ys * 0.5 + 0.12 + (1 - lisse(0, 1, this.barre)) * 0.9
      const l = r * 0.97
      const a = Math.min(0.32, plie * 1.5 + mal * 0.06)
      for (const q of [-1, 1]) {
        const [x, zz] = point(0, q * l, z - 0.17)
        F['d-barre'].mettre(x, y + (q > 0 ? onde * 0.03 : 0), zz, Math.PI / 2 + (q > 0 ? Math.PI - a : a), BLANC, l)
      }
    }
    if (this.secousse < dt * 1.5 && this.force) {
      const [x, zz] = point(0, 0, z - 0.2)
      this.o.gerbe(x, ys * 0.5, zz, 6 + Math.round(mal * 8), BOIS, -1, 0.05, 1.6 + mal)
      this.o.gerbe(x, ys + 0.6, zz, 3, PLATRE, 1, 0.3, 0.5)
    }
    if (p.poterne !== null) {
      const { r: rp, z: zp } = BAIE_POTERNE
      const [x, zz] = point(POTERNE, rp, zp)
      const l = Math.PI / 2 - POTERNE + Math.PI
      F['d-poterne'].mettre(x, 0.03, zz, l - lisse(0, 0.7, this.poterne) * 1.45, BLANC)
      if (PASSERELLE.sortie > 0) {
        const [bx, bz] = point(POTERNE, 0, mix(-3.4, p.e + 0.55, PASSERELLE.sortie))
        F['d-passerelle'].mettre(bx, 0.06, bz, Math.PI / 2 - POTERNE, BLANC)
      }
    }
  }

  // ── l'alarme ──

  /** des feux sur les hauteurs de la porte, et une trompe qui sonne */
  private veiller(v: Vue, p: Enceinte): void {
    if (this.alarme < 0.02) return
    const F = this.o.files
    const cote = (q: number) => p.guets.filter((g) => Math.sign(Math.sin(g.a)) === q).sort((a, b) => ecart(a.a, 0) - ecart(b.a, 0))[0]
    const k = lisse(0, 1, this.alarme)
    this.fume += v.dt * 5 * k
    const bouffee = this.fume > 1
    if (bouffee) this.fume = 0
    for (const q of [-1, 1]) {
      const g = cote(q)
      if (!g) continue
      const [x, z] = point(g.a, -q * g.demi * 0.75, g.vc + g.demi + 0.12)
      const y = g.y + (g.toit === null ? 0.35 : 0)
      F['d-fanal'].mettre(x, y, z, q, BLANC)
      F['d-flamme'].mettre(x, y + 1.72, z, v.t % TAU, BLANC, (0.95 + 0.12 * Math.sin(v.t * 9 + q)) * k)
      this.feux.push([x, y + 2.2, z, 5 * k])
      if (bouffee) this.o.gerbe(x, y + 2.6, z, 1, SUIE, 1, 0.5, 0.35)
    }
    const g = cote(1)
    if (!g || (v.s.battle && !v.s.battle.fighters.some((f) => f.camp === 'defense' && f.etat !== 'mort'))) return
    const [x, z] = point(g.a, g.demi * 0.4, g.vc + g.demi * 0.35)
    const l = Math.PI / 2 - g.a - 0.35 + Math.sin(v.t * 0.5) * 0.2
    const joue = this.sonne > 0 && this.sonne < 4.7
    const h = garde('soldat', 5, GARDES[0])
    F[selonDistance(h.k, this.o.oeil(), x, g.y, z)].mettre(x, g.y, z, l, h.t, 1.05, 2.3, 0, joue ? COMBAT.GRIMPER : 0)
    if (joue) F['d-trompe'].mettre(x + Math.sin(l) * 0.08, g.y + 1.15 * 1.05, z + Math.cos(l) * 0.08, l, BLANC, 1, 0, 0.28 + 0.05 * Math.sin(v.t * 6))
  }

  // ── les tours ──

  private tours(v: Vue, b: BattleState): void {
    b.toursDef.forEach((e, i) => {
      const q = this.placeArcher(i)
      const a = this.archers[i]
      if (!q || !a) return
      // elle se tait avec son pan : le moteur ne regarde que le secteur le plus proche
      const pan = [...b.secteurs].sort((c, d) => (c.x - e.x) ** 2 + (c.y - e.y) ** 2 - (d.x - e.x) ** 2 - (d.y - e.y) ** 2)[0]
      const cible = pan?.breche ? undefined : proche(b, e, GUET)
      const reste = (e.nextHit - v.now) / 1000
      if (a.prochain !== e.nextHit) {
        a.prochain = e.nextHit
        // la flèche vient de partir : la main s'ouvre maintenant
        if (reste > TOUR_CADENCE_MS / 1000 - 0.6) a.coup = Math.max(a.coup, 0.72)
      }
      if (a.coup >= 0.72) {
        a.coup += v.dt * 0.62
        if (a.coup >= 1) a.coup = -1
      } else if (cible && reste < 1.25) a.coup = Math.min(0.7, a.coup < 0 ? 0.02 : a.coup + v.dt * 0.58)
      else if (a.coup >= 0) a.coup = a.coup - v.dt > 0 ? a.coup - v.dt : -1
      const p = cible && (v.ou(cible.id) ?? monde(cible))
      const but = p ? Math.atan2(p[0] - q[0], p[2] - q[2]) : Math.PI / 2 - TOUR_ANGLES[i] + Math.sin(v.t * 0.4 + i * 2) * 0.5
      a.lacet += tourner(a.lacet, but) * (1 - Math.exp(-v.dt * 6))
      const h = garde('archer', i, GARDES[(1 + i) % 24])
      this.o.files[selonDistance(h.k, this.o.oeil(), ...q)].mettre(...q, a.lacet, h.t, 1.05, i * 1.7, 0, a.coup >= 0 ? COMBAT.ARC + Math.min(0.995, a.coup) : 0)
    })
  }

  // ── le bastion ──

  /** du haut du saillant, on accable de flanc ceux qui cognent la porte, tant qu'elle tient */
  private bastion(v: Vue, p: Enceinte): void {
    const b = v.s.battle
    if (!b) return
    const { a, d, v1 } = p.saillant!
    const porte = b.secteurs[0]
    const agit = !!porte && !porte.breche && porte.hp > 0
    const cibles = agit ? b.fighters.filter((f) => vivant(f) && f.etat === 'siege' && Math.min(f.secteur ?? 0, b.secteurs.length - 1) === 0) : []
    this.guetteurs.forEach((g, i) => {
      // le flanc de la porte d'abord : c'est de là qu'on les prend à découvert
      const [x, z] = i === 2 ? point(a, 0.5, v1 - 0.55) : point(a, -d * T.R_MUR + 0.62, p.e + 0.5 + i * 0.85)
      const c = cibles.length ? cibles[(i * 5 + Math.floor(v.t / 2.1 + i * 0.3)) % cibles.length] : undefined
      const q = c && (v.ou(c.id) ?? monde(c))
      if (q || g.coup > 0) g.coup += v.dt / 1.9
      if (g.coup >= 0.72 && !g.lance) {
        g.lance = true
        if (q) {
          const p0: V3 = [x, p.h + 1.15, z]
          const l = Math.hypot(q[0] - x, q[2] - z)
          this.jets.push({ p0, p1: [q[0], q[1] + 0.7, q[2]], age: 0, dur: 0.22 + l * 0.05, haut: i === 1 ? 0.2 : 0.5, piece: i === 1 ? 'fleche' : 'd-pierre', k: i === 1 ? 1.25 : 0.3 })
        }
      }
      if (g.coup >= 1) {
        g.coup = 0
        g.lance = false
      }
      const l = q ? Math.atan2(q[0] - x, q[2] - z) : Math.PI / 2 - a + (i - 1) * 0.5
      const h = garde(i === 1 ? 'archer' : 'soldat', i, GARDES[8 + i])
      this.o.files[selonDistance(h.k, this.o.oeil(), x, p.h, z)].mettre(x, p.h, z, l, h.t, 1.05, i, 0, g.coup > 0 ? (i === 1 ? COMBAT.ARC : COMBAT.HAUT) + Math.min(0.995, g.coup) : 0)
    })
  }

  // ── les galeries ──

  /** tant qu'on se bat sur les murs, on s'y relaie à couvert ; en paix, une sentinelle les parcourt */
  private galeries(v: Vue, p: Enceinte): void {
    const b = v.s.battle
    const file = b ? (b.fighters.some((f) => f.camp === 'defense' && f.etat === 'siege' && f.hp > 0) ? 3 : 0) : v.nuit ? 0 : 1
    const vv = (-p.e + 0.3 + (p.e > 1.1 ? 0.55 : 0.5)) / 2
    for (const [j, [a0, a1]] of p.galeries.entries()) {
      const long = (a1 - a0) * T.R_MUR - 1
      for (let i = 0; i < file; i++) {
        const va = b ? 2.5 : 1.05
        const u = ((v.t * va + i * 4.7 + j * 3) / long) % 2
        const aller = u < 1
        const a = a0 + 0.5 / T.R_MUR + ((aller ? u : 2 - u) * long) / T.R_MUR
        // on se croise, chacun de son côté
        const [x, z] = point(a, 0, vv + (aller ? 0.24 : -0.24))
        const l = aller ? -a : Math.PI - a
        const m = b ? 1.05 : 0.6
        const h = garde(i % 3 === 1 ? 'archer' : 'soldat', i + j * 3, GARDES[(12 + j * 3 + i) % 24])
        this.o.files[selonDistance(h.k, this.o.oeil(), x, 0, z)].mettre(x, 0.03, z, l, h.t, 1.02, i * 2, m)
      }
    }
  }

  // ── la citerne ──

  /** pendant le siège, on y descend chercher l'eau : c'est elle qui empêche la ville de se rendre */
  private puiser(v: Vue): void {
    if (!v.s.battle && v.nuit) return
    const { a, z0, pas, haut, marches } = CITERNE
    const fond = z0 + pas * marches + 0.12
    for (let i = 0; i < (v.s.battle ? 3 : 1); i++) {
      const T0 = 21
      const u = (v.t / T0 + i / 3) % 1
      // descendre, puiser, remonter chargée, vider l'hydrie à la porte
      const [q, geste] = u < 0.36 ? [u / 0.36, 0] : u < 0.5 ? [1, 1] : u < 0.88 ? [1 - (u - 0.5) / 0.38, 2] : [0, 1]
      const w = mix(-2.4, fond, q)
      const y = w < z0 ? 0 : -haut * Math.min(marches, (w - z0) / pas + 0.4)
      const cote = u < 0.43 || u > 0.94 ? 0.33 : -0.33
      const [x, z] = point(a, cote, CITERNE.r - T.R_MUR + w)
      const l = Math.PI / 2 - a + (u < 0.5 ? 0 : Math.PI)
      const marche = geste === 1 ? 0 : 0.55
      const main = geste === 1 ? OEUVRE.PRENDRE + ((u < 0.5 ? (u - 0.36) / 0.14 : (u - 0.88) / 0.12) % 1) * 0.99 : geste === 2 ? OEUVRE.PORTER : 0
      const chute = enPaix(geste ? 1 : 0)
      this.o.files.femme.mettre(x, y, z, l, PUISEUSES[i], 0.98, i * 2, marche, geste ? 20 + main : 0, chute)
      if (geste === 2) this.o.files['o-amphore'].mettre(x, y, z, l, HYDRIES[i], 0.98, i * 2, marche, 20 + main, chute)
    }
  }

  // ── les scorpions ──

  private scorpions(v: Vue): void {
    const n = v.redoute
    const b = v.s.battle
    while (this.engins.length < n) this.engins.push({ lacet: (this.engins.length - (n - 1) / 2) * 0.35, site: 0, tendu: 0, recul: 0, casse: 0 })
    this.engins.length = n
    if (!n) return
    const F = this.o.files
    const chute = v.s.buildings.redoute.hp !== undefined && v.s.buildings.redoute.hp <= 0
    const lieux = engins(n)
    // muets tant que l'enceinte tient, mais on les arme dès l'alarme
    const arme = !!b && !chute
    this.engins.forEach((m, e) => {
      const g = lieux[e]
      const j = b?.redouteDef ? b.redouteDef.findIndex((_, i) => this.rang(b, i) === e) : -1
      const poste = j >= 0 ? b!.redouteDef![j] : undefined
      const cible = b && b.breche && arme && poste ? proche(b, poste, GUET, true) : undefined
      const reste = poste ? (poste.nextHit - v.now) / 1000 : 0
      const depuis = REDOUTE_CADENCE_MS / 1000 - reste
      m.casse = chute ? Math.min(1, m.casse + v.dt * 1.8) : 0
      m.recul *= Math.exp(-v.dt * 7)
      const q = cible && (v.ou(cible.id) ?? monde(cible))
      const bouche = g.p[1] + 0.95
      const butL = q ? Math.atan2(q[0] - g.p[0], q[2] - g.p[2]) : arme ? Math.PI / 2 + (e - (n - 1) / 2) * 0.3 : (e - (n - 1) / 2) * 0.35
      const butS = q ? borne(Math.atan2(q[1] + 0.6 - bouche, Math.hypot(q[0] - g.p[0], q[2] - g.p[2])), -0.35, 0.1) : 0
      const dl = tourner(m.lacet, butL)
      m.lacet += borne(dl * (1 - Math.exp(-v.dt * 5)), -v.dt * 2, v.dt * 2)
      m.site += (butS - m.site) * (1 - Math.exp(-v.dt * 4))
      // le trait parti, la corde claque ; puis deux tours de treuil la ramènent
      const tire = !!poste && reste > 0 && depuis >= 0
      const but = !arme ? 0 : tire ? lisse(0.55, 2.7, depuis) : 1
      m.tendu = tire && depuis < 0.5 ? m.tendu * Math.exp(-v.dt * 40) : m.tendu + borne(but - m.tendu, -v.dt * 3, v.dt * 0.62)
      const tourne = arme && m.tendu < 0.985 && !(tire && depuis < 0.5)
      this.dresser(g.p, m, tourne ? v.t * 3.1 : 0, arme && m.tendu > 0.93)
      if (!arme) return
      const servir = (lx: number, lz: number): V3 => {
        const [c, s] = [Math.cos(m.lacet), Math.sin(m.lacet)]
        return [borne(g.p[0] + c * lx + s * lz, T.LIEUX.redoute.x - g.w, T.LIEUX.redoute.x + g.w), g.p[1], borne(g.p[2] - s * lx + c * lz, T.LIEUX.redoute.z - g.d, T.LIEUX.redoute.z + g.d)]
      }
      const p1 = servir(0.05, -1.5)
      const vers = (p: V3) => Math.atan2(g.p[0] - p[0], g.p[2] - p[2])
      F.civil.mettre(...p1, vers(p1), GARDES[22], 1, 0, 0, tourne ? 20 + OEUVRE.TREUIL + ((v.t * 0.95) % 1) * 0.99 : 0, enPaix(1))
      // le pourvoyeur se baisse à la réserve, puis pose le trait dans la glissière
      const p2 = servir(0.72, -0.3)
      const u = tire && depuis > 1.2 && depuis < 3 ? (depuis - 1.2) / 1.8 : -1
      F.civil.mettre(...p2, u >= 0 && u < 0.5 ? m.lacet + 2.6 : vers(p2), POURVOYEUR, 0.98, 1, 0, u >= 0 ? 20 + OEUVRE.PRENDRE + u * 0.99 : 0, enPaix(1))
    })
  }
  /** pose le fût, les bras, la corde et le trait d'un engin, tendu ou détendu ; brisé, il pend sur son pied */
  private dresser(p: V3, m: Engin, treuil: number, charge: boolean): void {
    const F = this.o.files
    if (m.casse > 0) {
      const u = lisse(0, 1, m.casse)
      F['d-fut'].mettre(p[0] + u * 0.2, p[1] + mix(0.72, 0.4, u), p[2], m.lacet + u * 0.7, [0.62, 0.55, 0.5], 1, 0, m.site - u * 0.5)
      for (const s of [-1, 1]) F['d-bras'].mettre(p[0] + s * 0.5 * u, p[1] + mix(0.8, 0.09, u), p[2] + 0.45 * s * u, m.lacet + s * 1.9, [0.62, 0.55, 0.5], 1, 0, 0)
      return
    }
    const site = m.site + m.recul * 0.09
    const e = { ...m, site }
    F['d-fut'].mettre(...this.monter(p, e, 0, 0, 0), m.lacet, BLANC, 1, 0, site)
    F['d-treuil'].mettre(...this.monter(p, e, 0, 0.05, -0.98), m.lacet, BLANC, 1, 0, site - treuil)
    // le bras tourne autour de son ressort : de presque travers à franchement en arrière
    const zc = mix(0.36, -0.62, m.tendu)
    const griffe = this.monter(p, e, 0, 0.27 + zc * 0.12, zc)
    for (const s of [-1, 1]) {
      const a = mix(1.62, 2.5, m.tendu)
      const [bx, bz] = [s * 0.2 + s * Math.sin(a) * BRAS, 0.6 + Math.cos(a) * BRAS]
      F['d-bras'].mettre(...this.monter(p, e, s * 0.2, 0.24, 0.6), m.lacet + s * a, BLANC, 1, 0, Math.cos(a) * site)
      const bout = this.monter(p, e, bx, 0.24, bz)
      const [dx, dy, dz] = [griffe[0] - bout[0], griffe[1] - bout[1], griffe[2] - bout[2]]
      F['d-corde'].mettre(...bout, Math.atan2(dx, dz), BLANC, Math.hypot(dx, dy, dz), 0, Math.atan2(dy, Math.hypot(dx, dz)))
    }
    F['d-griffe'].mettre(...griffe, m.lacet, BLANC, 1, 0, site + 0.12)
    if (charge) F['d-trait'].mettre(...this.monter(p, e, 0, 0.33 + (zc + 0.62) * 0.12, zc + 0.64), m.lacet, BLANC, 1, 0, site + 0.12)
  }

  /** ce que jettent les hommes du bastion */
  private voler(dt: number): void {
    this.jets = this.jets.filter((j) => {
      j.age += dt
      const u = Math.min(1, j.age / j.dur)
      const [dx, dy, dz] = [j.p1[0] - j.p0[0], j.p1[1] - j.p0[1], j.p1[2] - j.p0[2]]
      const y = j.p0[1] + dy * u + j.haut * 4 * u * (1 - u)
      this.o.files[j.piece].mettre(j.p0[0] + dx * u, y, j.p0[2] + dz * u, Math.atan2(dx, dz), BLANC, j.k, 0, Math.atan2(dy + j.haut * 4 * (1 - 2 * u), Math.hypot(dx, dz)))
      if (u < 1) return true
      this.o.gerbe(...j.p1, 3, PLATRE, 1, 0.14, 0.9)
      return false
    })
  }
}

const monde = (f: { x: number; y: number }): V3 => {
  const [x, z] = T.versMonde(f.x, f.y)
  return [x, 0, z]
}
/** l'assaillant le plus proche d'un poste, tel que le moteur le choisirait ; `dedans` : ceux qui ont passé le mur */
function proche(b: BattleState, e: { x: number; y: number }, portee: number, dedans = false) {
  let m: BattleState['fighters'][number] | undefined
  let d = portee
  for (const f of b.fighters) {
    if (!vivant(f)) continue
    if (dedans && ((f.x - b.geo.cx) / b.geo.rx) ** 2 + ((f.y - b.geo.cy) / b.geo.ry) ** 2 > 1) continue
    const q = Math.hypot(f.x - e.x, f.y - e.y)
    if (q < d) [d, m] = [q, f]
  }
  return m
}
