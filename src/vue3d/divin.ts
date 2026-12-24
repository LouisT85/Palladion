import { alea } from '../components/map/alea'
import { palierFerveur } from '../game/data'
import { HEROS } from '../game/heros'
import { relationEffective, type useGame } from '../game/store'
import type { BattleEffect, BattleState, GodId, HeroId } from '../game/types'
import { trancheDe } from './cite/murs'
import { BUSTE, dieu, POSES, VOILES } from './dieux'
import { File12 } from './file'
import { hex, type Maillage } from './maillage'
import { borne, lisse, mix, mix3, type V3 } from './maths'
import type { Ambiance, Camera, Manifeste, Moteur, Objet, Particule } from './moteur'

/*
 * ═══════════════════════════ LA MAIN DES DIEUX ═══════════════════════════
 *
 * Une invocation est une petite pièce en quatre temps : le ciel change, le dieu
 * se dresse dans les nuées, son arme tombe, et le champ de bataille en garde la
 * marque. La ferveur (0 maudit, 6 élu) règle l'ampleur de tout, comme sur la
 * carte (EffetsDivins.tsx) : un dieu offensé donne un signe pâle, qui avorte.
 *
 * Ici, on ne fait que montrer : les règles sont dans src/game/.
 */

type Etat = ReturnType<typeof useGame.getState>
type RVB = [number, number, number]
type Grain = Particule & { vx: number; vy: number; vz: number; vie: number; max: number; a0: number; grossit: number; pese: number }
type Seg = [V3, V3, number, number]

/** avorté, faible, en grâce, chéri, élu */
export type Registre = 0 | 1 | 2 | 3 | 4
export const registreDe = (palier: number): Registre => (palier <= 1 ? 0 : palier <= 3 ? 1 : palier === 4 ? 2 : palier === 5 ? 3 : 4)

/** la durée de la scène, la part de ciel prise, la présence du dieu, la secousse, selon le registre */
const DUREE = [2.6, 3.6, 5, 6, 7]
const CIEL = [0.35, 0.5, 0.8, 0.92, 1]
const PRESENCE = [0.66, 0.5, 0.82, 0.94, 1]
const SECOUSSE = [0, 0.3, 0.65, 0.85, 1]
/** quand l'arme touche terre */
export const FRAPPE: Record<GodId, number> = { zeus: 0.35, poseidon: 1.05, athena: 1.5, ares: 1.15 }
const AURA: Record<GodId, RVB> = { zeus: [0.62, 0.74, 1.25], poseidon: [0.16, 0.85, 0.95], athena: [1.2, 0.86, 0.36], ares: [1.35, 0.26, 0.07] }
const PALE: RVB = [0.4, 0.47, 0.62]
/** pas plus de trois éclats par seconde : l'œil de certains ne le supporte pas */
export const ENTRE_ECLATS = 0.42
/** la foudre tombe par paires, une salve après l'autre */
const SALVE = 0.45
const BRULE = 26
/** demi-largeur d'un pan qui se referme, un peu plus que la brèche */
const LARGE = 0.2

/** les lieux d'une bataille, tels que `Bataille` les connaît */
export interface Champ {
  rayon: number
  hauteur: (x: number, z: number) => number
  versMonde: (x: number, y: number) => [number, number]
}
interface Invocation {
  g: GodId
  reg: Registre
  age: number
  x: number
  z: number
  /** l'angle du front, vu du centre de la place */
  a: number
  cibles: [number, number][]
  /** ceux qu'il protège ou qu'il lance : leur milieu */
  nous: [number, number]
  dehors: boolean
  paix: boolean
  force: number
  faits: Set<string>
  /** où le dieu s'est dressé, décidé une fois pour toutes selon le regard */
  lieu: [number, number, number, number] | null
  k: number
  /** du ciel : de quel côté du regard, et à quelle part de la distance du front */
  cote?: number[]
}
interface Pouvoir {
  h: string
  x: number
  z: number
  a: number
  age: number
  dur: number
  graine: number
}
interface Eclat { p: V3; r: number; c: RVB; f: number; age: number; dur: number }
interface Onde { x: number; z: number; v: number; max: number; l: number; c: RVB; f: number; age: number }
interface Brulure { p: V3; r: number; age: number; braise: number }
interface Arc { segs: Seg[]; age: number; dur: number }

/** taillés une fois pour toutes : la cité et l'expédition se partagent les mêmes corps */
const tailles = new Map<string, ReturnType<typeof dieu>>()
const tailler = (k: string, f: () => ReturnType<typeof dieu>) => {
  const m = tailles.get(k) ?? f()
  tailles.set(k, m)
  return m
}

const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

export class Divin {
  private scenes: Invocation[] = []
  private pouvoirs: Pouvoir[] = []
  private eclats: Eclat[] = []
  private ondes: Onde[] = []
  private brulures: Brulure[] = []
  private arcs: Arc[] = []
  private grains: Grain[] = []
  /** les brèches qui se referment : la cote qu'atteint la pierre ; `eau` : c'est Poséidon qui la porte */
  private pans: { a: number; age: number; y: number; monte: boolean; eau: boolean }[] = []
  /** l'ancien pan, qu'on laisse debout tant que le neuf monte */
  private restes = new Set<string>()
  /** où était l'œil, et où il visait : un changement de plan se voit au saut */
  private vieux: V3[] | null = null
  private coupe = false
  private files: Record<string, File12> = {}
  private R = alea(77)
  private t = 0
  private secousse = 0
  private flash = 0
  private dernierEclat = -9
  private goutte = 0
  private cam: Camera | null = null
  private aspect = 1.78
  /** ce que l'on savait des dieux et des murs à l'image précédente */
  private repos: Partial<Record<GodId, number>> = {}
  private relations: Partial<Record<GodId, number>> = {}
  private rite: unknown = undefined
  /** une prière payée en pleine bataille, dont l'effet n'est pas encore paru */
  private attendu: { g: GodId; reg: Registre; t: number; front: [number, number]; dehors: boolean } | null = null
  private breches: number[] = []
  /** jusqu'à quand chacun est béni, et à quelle heure on est */
  private egide = 0
  private ardeur = 0
  private maintenant = 0
  /** la fumée d'un sacrifice qui plaît monte encore un moment */
  private offrande = 0
  private champ: Champ = { rayon: 33, hauteur: () => 0, versMonde: (x, y) => [x, y] }
  /** le joueur a demandé moins de mouvement : ni secousse, ni ciel qui claque */
  readonly calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private m: Moteur) {
    for (const [k, f] of VOILES) {
      m.grouper(k, tailler(k, f), false, 'voile')
      this.files[k] = new File12()
    }
  }

  private aTailler: GodId[] = ['zeus', 'poseidon', 'athena', 'ares']
  /** un dieu par image, pendant que la carte graphique compile : l'invocation, elle, ne doit pas saccader. Vrai quand tous sont prêts */
  preparer(): boolean {
    const g = this.aTailler.shift()
    if (g) this.m.grouper(`dieu-${g}`, tailler(g, () => dieu(g, 2)), false, 'dieu')
    return !this.aTailler.length
  }

  installer(c: Champ): void {
    this.champ = c
  }

  // ── Ce qui arrive ─────────────────────────────────────────────────────────

  /** un effet neuf de la bataille : un dieu, un héros, ou la foudre toute seule */
  signaler(e: BattleEffect, x: number, z: number, b: BattleState): void {
    if (e.type === 'heros') {
      const debut = e.debut ?? e.until - 1800
      this.pouvoirs.push({ h: e.heros ?? '', x, z, a: Math.atan2(z, x), age: 0, dur: Math.max(1.8, (e.until - debut) / 1000), graine: this.R() })
      this.onde(x, z, 9, 7, 0.45, this.couleur(e.heros), 0.5)
      return
    }
    if (e.type !== 'divin' && e.type !== 'benediction') return this.foudroyer(x, z)
    const g = e.dieu ?? 'zeus'
    if (this.attendu?.g === g) this.attendu = null
    // les six éclairs de Zeus arrivent ensemble : c'est un seul geste
    const meme = this.scenes.find((q) => q.g === g && q.age === 0)
    if (meme) {
      if (meme.cibles.length < 8) meme.cibles.push([x, z])
      return
    }
    let [sx, sz, n] = [0, 0, 0]
    for (const f of b.fighters) {
      if (f.camp !== b.campJoueur || f.etat === 'mort' || f.etat === 'fuite') continue
      const [u, v] = this.champ.versMonde(f.x, f.y)
      sx += u
      sz += v
      n++
    }
    // le signe tombe où l'on regarde, si le pan que le moteur a choisi est hors de vue
    const c = this.cam
    if (c) {
      const regard = Math.atan2(c.cible[2] - c.oeil[2], c.cible[0] - c.oeil[0])
      const cote = (x: number, z: number) => Math.abs(ecart(Math.atan2(z - c.oeil[2], x - c.oeil[0]), regard))
      if (cote(x, z) > 0.24)
        for (const q of b.secteurs) {
          const [u, v] = this.champ.versMonde(q.x, q.y)
          if (cote(u, v) < cote(x, z)) [x, z] = [u, v]
        }
    }
    this.invoquer(g, registreDe(e.palier ?? 3), x, z, { nous: n ? [sx / n, sz / n] : [x, z], dehors: b.campJoueur === 'attaque' })
  }

  invoquer(g: GodId, reg: Registre, x: number, z: number, o: { nous?: [number, number]; dehors?: boolean; paix?: boolean } = {}): void {
    // un dieu chasse l'autre : deux ciels ne se mêlent pas
    for (const q of this.scenes) q.age = Math.max(q.age, DUREE[q.reg] - 1)
    this.scenes.push({ g, reg, age: 0, x, z, a: Math.atan2(z, x), cibles: [[x, z]], nous: o.nous ?? [x, z], dehors: !!o.dehors, paix: !!o.paix, force: [0.25, 0.55, 0.8, 1, 1.25][reg], faits: new Set(), lieu: null, k: 1 })
  }

  /** le village, à chaque image : bénédictions en cours, murs relevés, dieux priés hors de tout combat */
  observer(s: Etat, b: BattleState | null, now: number, lieux: { caserne: V3; autel: V3 | null; breches: number[] } | null): void {
    this.maintenant = now
    this.egide = b?.defBuffUntil ?? 0
    this.ardeur = b ? b.atkBuffUntil : lieux ? s.aresBoostUntil : 0
    const avant = this.breches
    if (lieux) this.breches = lieux.breches
    let releve = false
    for (const g of ['poseidon', 'ares', 'zeus', 'athena'] as const) {
      const { cooldownUntil: c, relation: r } = s.gods[g]
      const [c0, r0] = [this.repos[g], this.relations[g]]
      this.repos[g] = c
      this.relations[g] = r
      if (c0 === undefined || r0 === undefined) continue
      if (c > c0 && c > now) {
        if (g === 'poseidon') releve = true
        const reg = registreDe(palierFerveur(relationEffective(s, g)))
        if (b) this.attendu = { g, reg, t: this.t, front: this.champ.versMonde(b.geo.porte.x, b.geo.porte.y), dehors: b.campJoueur === 'attaque' }
        if (b || !lieux || (g !== 'poseidon' && g !== 'ares')) continue
        const a = g === 'poseidon' ? (avant[0] ?? 0) : 0
        const [x, z] = g === 'poseidon' ? [Math.cos(a) * 33, Math.sin(a) * 33] : [lieux.caserne[0], lieux.caserne[2]]
        this.invoquer(g, reg, x, z, { paix: true })
      } else if (r - r0 >= 5 && lieux?.autel) this.agreer(lieux.autel, AURA[g], 1)
    }
    // le moteur n'écrit rien quand la foudre ne trouve personne : le dieu répond quand même
    if (this.attendu && this.t - this.attendu.t > 0.25) {
      const { g, reg, front, dehors } = this.attendu
      this.attendu = null
      this.invoquer(g, reg, front[0], front[1], { dehors })
    }
    if (!lieux) return
    if (this.rite !== undefined && s.hecatombe && s.hecatombe !== this.rite && lieux.autel) this.agreer(lieux.autel, AURA[s.hecatombe.dieu], 2)
    this.rite = s.hecatombe
    for (const a of avant) if (!lieux.breches.some((q) => Math.abs(ecart(a, q)) < 0.02) && this.pans.length < 4) this.pans.push({ a, age: 0, y: 0.5, monte: false, eau: releve })
    if (this.offrande > 0 && lieux.autel) this.fumer(lieux.autel)
  }

  /** pose la tranche neuve sans ôter l'ancienne, abîmée : l'une monte devant l'autre, le mur ne disparaît jamais */
  remplacer(cle: string, m: Maillage | null): Objet | null {
    const a = this.m.objet(cle)
    const monte = a && a.coupe < 1e3 ? a.coupe : 0
    if (m && a && !monte) {
      this.m.renommer(cle, `reste-${cle}`)
      this.restes.add(cle)
    }
    const o = this.m.poser(cle, m)
    if (o && monte) o.coupe = monte
    return o
  }
  /** la pierre est-elle déjà là, sous ce qui se tient à cette place ? */
  tient(x: number, y: number, z: number): boolean {
    return !this.pans.some((p) => Math.abs(ecart(Math.atan2(z, x), p.a)) < LARGE && Math.abs(Math.hypot(x, z) - this.champ.rayon) < 5 && y > p.y + 0.15)
  }

  /** la fumée d'un sacrifice agréé : le feu de l'autel bondit, la colonne monte droit */
  private agreer(p: V3, c: RVB, k: number): void {
    this.offrande = 5 * k
    this.eclairer(p, 9 * k, [1.6, 0.9, 0.4], 0.9, 3.5)
    this.semer(p[0], p[1], p[2], 26 * k, [2.6, 1.3, 0.4], { vif: true, taille: 0.09, v: 1.6, haut: 3.4, max: 1.8 })
    this.semer(p[0], p[1] + 0.3, p[2], 10 * k, [mix(1, c[0], 0.5) * 1.6, mix(1, c[1], 0.5) * 1.6, mix(1, c[2], 0.5) * 1.6], { vif: true, taille: 0.05, v: 0.7, haut: 4.5, max: 2.8 })
  }
  private fumer(p: V3): void {
    if (this.R() < 0.35) this.semer(p[0], p[1] + 0.8, p[2], 1, [0.9, 0.86, 0.78], { taille: 0.4, v: 0.15, haut: 2.6, max: 4.5, a: 0.3, grossit: 0.45 })
  }

  /** ce que vaut la teinte d'un homme béni : au-delà de 4, le rouge porte le signe du dieu (voir FS_SCENE) */
  benir(t: number[]): number[] {
    const n = (this.egide > this.maintenant ? 4 : 0) + (this.ardeur > this.maintenant ? 8 : 0)
    return n ? [t[0] + n, t[1], t[2]] : t
  }

  // ── La foudre ─────────────────────────────────────────────────────────────

  /** un tronc brisé et ses rameaux ; `arret` : l'éclair d'un dieu offensé meurt en plein ciel */
  private tracer(a: V3, b: V3, l: number, f: number, branches = 0.28): Seg[] {
    const { R } = this
    const segs: Seg[] = []
    const ligne = (a: V3, b: V3, l: number, f: number, prof: number) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      // on casse le trait par le milieu, encore et encore : gros coudes, puis tremblé
      let pts: V3[] = [a, b]
      for (let e = long * 0.13; pts.length < (prof ? 9 : 33); e *= 0.6) {
        const q: V3[] = [pts[0]]
        for (let i = 1; i < pts.length; i++) q.push([0, 1, 2].map((k) => (pts[i - 1][k] + pts[i][k]) / 2 + (R() - 0.5) * e * (k === 1 ? 0.5 : 1)) as V3, pts[i])
        pts = q
      }
      const n = pts.length - 1
      for (let i = 0; i < n; i++) {
        const fin = prof ? 1 - i / n : 1
        segs.push([pts[i], pts[i + 1], l * (0.35 + 0.65 * fin), f * (prof ? fin : 1)])
        if (prof < 2 && i > 2 && i < n - 3 && R() < branches) {
          const d = long * (0.1 + R() * 0.2) * (prof ? 0.6 : 1)
          const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map((q) => q / long)
          ligne(pts[i + 1], [pts[i + 1][0] + (v[0] + (R() - 0.5) * 1.5) * d, pts[i + 1][1] + (v[1] + (R() - 0.5) * 0.5) * d, pts[i + 1][2] + (v[2] + (R() - 0.5) * 1.5) * d], l * 0.42, f * 0.55, prof + 1)
        }
      }
    }
    ligne(a, b, l, f, 0)
    return segs
  }
  /** la foudre d'orage, ou celle d'un dieu : le trait, sa lumière, la terre brûlée */
  foudroyer(x: number, z: number, y = 0, de?: V3, k = 1): void {
    const { R } = this
    const loin = Math.hypot(x, z) > 58
    const p: V3 = [x, loin ? y : Math.max(y, this.champ.hauteur(x, z)), z]
    this.arcs.push({ segs: this.tracer(de ?? [x + (R() - 0.5) * 16, 64, z + (R() - 0.5) * 16], p, ((this.cam?.oeil[1] ?? 20) < 14 && !loin ? 0.4 : 0.62) * (0.6 + 0.4 * k), 1), age: 0, dur: 0.5 })
    this.eclater(0.5 + 0.35 * k)
    this.eclairer([p[0], p[1] + 2.4, p[2]], 26 + 12 * k, [0.72, 0.84, 1.3], 3.4 * k, 0.6)
    if (loin) return
    this.bruler(p, 1.5 + 0.8 * k)
    this.semer(p[0], p[1] + 0.2, p[2], 26 * k, [2.6, 2.4, 3.2], { vif: true, taille: 0.07, v: 5, haut: 5, max: 1 })
    this.semer(p[0], p[1] + 0.3, p[2], 9, [0.3, 0.27, 0.24], { taille: 0.7, v: 1.3, haut: 1.3, max: 2.6, a: 0.4, grossit: 0.9 })
    this.onde(x, z, 5, 11, 0.4, [0.7, 0.85, 1.4], 0.5 * k)
  }
  /** le ciel s'embrase, jamais plus de deux ou trois fois par seconde */
  private eclater(f: number): void {
    if (this.t - this.dernierEclat < ENTRE_ECLATS) return
    this.dernierEclat = this.t
    this.flash = Math.max(this.flash, this.calme ? f * 0.2 : f)
  }

  // ── Les petits gestes ─────────────────────────────────────────────────────

  private couleur(h?: string): RVB {
    const q = HEROS[h as HeroId]
    const c = hex(q?.couleur ?? '#d9b25a').map((v) => (v / 255) ** 1.6)
    const m = Math.max(...c)
    return c.map((v) => (v / m) * 1.25 + 0.06) as RVB
  }
  private eclairer(p: V3, r: number, c: RVB, f: number, dur: number): void {
    this.eclats.push({ p, r, c, f, age: 0, dur })
  }
  private onde(x: number, z: number, max: number, v: number, l: number, c: RVB, f: number): void {
    this.ondes.push({ x, z, v, max, l, c, f, age: 0 })
  }
  private bruler(p: V3, r: number): void {
    this.brulures.push({ p, r, age: 0, braise: 0.7 + this.R() * 0.5 })
    if (this.brulures.length > 10) this.brulures.shift()
  }
  private secouer(f: number): void {
    if (!this.calme) this.secousse = Math.max(this.secousse, f)
  }
  private semer(x: number, y: number, z: number, n: number, c: number[], o: { vif?: boolean; taille: number; v: number; haut?: number; max: number; a?: number; grossit?: number; vers?: V3; pese?: number; large?: number }): void {
    const { R } = this
    for (let i = 0; i < n && this.grains.length < 620; i++) {
      const a = R() * 6.283
      const u = Math.sqrt(R()) * o.v
      const e = (o.large ?? 0) * Math.sqrt(R())
      const w = R() * 6.283
      this.grains.push({
        x: x + Math.cos(w) * e, y, z: z + Math.sin(w) * e, taille: o.taille * (0.6 + R() * 0.8), r: c[0], v: c[1], b: c[2], a: 0, a0: o.a ?? 0.95, graine: o.vif ? -1 : R() + 0.01,
        vx: Math.cos(a) * u + (o.vers?.[0] ?? 0), vy: (0.35 + R() * 0.65) * (o.haut ?? o.v) + (o.vers?.[1] ?? 0), vz: Math.sin(a) * u + (o.vers?.[2] ?? 0),
        vie: 0, max: o.max * (0.55 + R() * 0.6), grossit: o.grossit ?? (o.vif ? -0.02 : o.taille * 0.7), pese: o.pese ?? (o.vif ? 3.2 : 0),
      })
    }
  }

  // ── La mise en scène ──────────────────────────────────────────────────────

  /** où le dieu se dresse : au-dessus du front, mais là où le regard peut le voir en entier */
  private placer(q: Invocation, dt: number): void {
    const c = this.cam
    if (!c) return
    const [dx, dy, dz] = [c.cible[0] - c.oeil[0], c.cible[1] - c.oeil[1], c.cible[2] - c.oeil[2]]
    const regard = Math.atan2(dz, dx)
    const site = Math.atan2(dy, Math.hypot(dx, dz))
    const [fx, fz] = [q.x - c.oeil[0], q.z - c.oeil[2]]
    const pied = c.oeil[1] < 14 && site > -0.45
    // à pied, il est planté là-bas ; vu du ciel, il dérive avec le regard, qui glisse d'un assaut à l'autre
    // mais si l'on change de plan, il se replace aussitôt dans l'image
    if (q.lieu && pied && !this.coupe) return
    const front = ecart(Math.atan2(fz, fx), regard)
    const loin = Math.hypot(fx, fz)
    /** le demi-angle de vue en largeur : sur un écran étroit, il se tient au milieu et se fait plus petit */
    const large = Math.atan(Math.tan(c.fov / 2) * this.aspect)
    const ecarte = Math.min(0.36, large * (this.aspect < 1 ? 0.22 : 0.5))
    // d'en haut, ses nuées touchent terre un peu sous le milieu de l'image : plus loin, il se perdrait derrière les murs
    const bas = site - 0.1 * c.fov
    const sol = bas < -0.05 ? (c.oeil[1] - 1) / Math.tan(-bas) : 999
    const pres = (k: number) => borne(Math.min(loin * k, sol), 10, 110)
    // du ciel, il se tient à côté du combat, vers la campagne : il ne doit ni le cacher, ni se perdre dans les toits
    if (!pied) {
      let mieux = -99
      const avant = q.cote
      for (const [e, k] of [[1, 0.95], [-1, 0.95], [1, 0.8], [-1, 0.8], [1, 0.65], [-1, 0.65]]) {
        const [x, z] = [c.oeil[0] + Math.cos(regard + e * ecarte) * pres(k), c.oeil[2] + Math.sin(regard + e * ecarte) * pres(k)]
        // on ne change de côté que s'il y a vraiment mieux : il ne doit pas sautiller
        const note = Math.min(6, Math.hypot(x, z) - this.champ.rayon - 3) - 8 * Math.abs(k - 0.95) - (this.masque(c.oeil, x, z) ? 7 : 0) + (avant?.[0] === e && avant[1] === k ? 4 : 0)
        if (note > mieux) [mieux, q.cote] = [note, [e, k]]
      }
    }
    const [cote, part] = q.cote ?? [1, 0.95]
    const cap = regard + (pied ? borne(front, -ecarte, ecarte) : cote * ecarte)
    let D = pied ? borne(loin + 16, 62, 95) : pres(part)
    const tete = site + (pied ? 0.6 : 0.64) * c.fov * 0.5
    if (pied) {
      // le mur nous boucherait la vue : il se dresse alors devant lui, d'autant plus petit
      const R = this.champ.rayon
      const u = c.oeil[0] * Math.cos(cap) + c.oeil[2] * Math.sin(cap)
      const w = u * u - c.oeil[0] ** 2 - c.oeil[2] ** 2 + R * R
      const d = w < 0 ? -1 : -u - Math.sqrt(w) > 0 ? -u - Math.sqrt(w) : -u + Math.sqrt(w)
      if (d > 0 && Math.atan2(11 - c.oeil[1], d) > site + 0.05 * c.fov) {
        // les tours de la porte avancent sur le fossé
        const porte = Math.abs(Math.atan2(c.oeil[2] + Math.sin(cap) * d, c.oeil[0] + Math.cos(cap) * d)) < 0.3
        D = Math.max(6, d - (porte ? 9 : 4))
      }
    }
    const cime = c.oeil[1] + D * Math.tan(tete)
    const recul = Math.hypot(D, D * Math.tan(site))
    // vu d'en haut il flotte sur sa nuée, et n'emplit jamais l'écran
    const H = borne(Math.min(cime - (pied ? Math.min(D * 0.1, 6) : 1), recul * 2 * Math.tan(large) * 0.62, pied ? 99 : recul * Math.tan(c.fov * 0.4)), pied ? 2.6 : 4, 52)
    // assez bas pour que son arme touche terre
    const y = borne(cime - H, 1, Math.max(1, H * 1.25))
    // quand la vue saute à un autre assaut, il la rattrape au lieu de rester hors champ
    const perdu = q.lieu ? lisse(large * 0.4, large * 0.85, Math.abs(ecart(Math.atan2(q.lieu[2] - c.oeil[2], q.lieu[0] - c.oeil[0]), regard))) : 0
    const suit = q.lieu && !this.coupe ? 1 - Math.exp(-dt * (1.4 + 5 * perdu)) : 1
    q.k = mix(q.k, H / (BUSTE.haut - BUSTE.bas + 0.06), suit)
    const [x, z] = [c.oeil[0] + Math.cos(cap) * D, c.oeil[2] + Math.sin(cap) * D]
    // il se tourne vers nous, et de trois quarts vers le front
    const l = Math.atan2(c.oeil[0] - x, c.oeil[2] - z) + 0.34 * ((pied ? front : -cote) >= 0 ? 1 : -1)
    q.lieu = q.lieu && !this.coupe ? [mix(q.lieu[0], x, suit), y, mix(q.lieu[2], z, suit), q.lieu[3] + ecart(l, q.lieu[3]) * suit] : [x, y, z, l]
  }
  /** l'enceinte et ses tours cachent-elles ce qui se dresse là ? */
  private masque(o: V3, x: number, z: number): boolean {
    for (let u = 0.2; u < 1; u += 0.06) if (Math.abs(Math.hypot(mix(o[0], x, u), mix(o[2], z, u)) - this.champ.rayon) < 2.2 && mix(o[1], 6, u) < 13) return true
    return false
  }
  /** la main droite du dieu, dans le monde */
  private main(q: Invocation): V3 | null {
    return q.reg < 2 ? null : this.monde(q, POSES[q.g].droite)
  }
  /** là où le bout du manche touche terre */
  private pied(q: Invocation): V3 {
    const { droite: d, axeD: a } = POSES[q.g]
    const l = (d[1] - BUSTE.bas + (q.lieu?.[1] ?? 0) / q.k) / a[1]
    const p = this.monde(q, [d[0] - a[0] * l, BUSTE.bas, d[2] - a[2] * l]) ?? [0, 0, 0]
    return [p[0], this.champ.hauteur(p[0], p[2]), p[2]]
  }
  private monde(q: Invocation, p: V3): V3 | null {
    if (!q.lieu) return null
    const [x, y, z] = [p[0] * q.k, (p[1] - BUSTE.bas) * q.k, p[2] * q.k]
    const [c, s] = [Math.cos(q.lieu[3]), Math.sin(q.lieu[3])]
    return [q.lieu[0] + x * c + z * s, q.lieu[1] + y, q.lieu[2] - x * s + z * c]
  }
  private presence(q: Invocation): number {
    const d = DUREE[q.reg]
    // l'offensé s'esquisse, puis se défait avant d'avoir pris corps
    return q.reg === 0 ? PRESENCE[0] * lisse(0, 0.7, q.age) * lisse(2.2, 1.2, q.age) : PRESENCE[q.reg] * lisse(0, 0.95, q.age) * lisse(d, d - 1.6, q.age)
  }
  /** vrai la première fois que l'on passe l'instant `t` */
  private unefois(q: Invocation, cle: string, t: number): boolean {
    if (q.age < t || q.faits.has(cle)) return false
    q.faits.add(cle)
    return true
  }

  private zeus(q: Invocation): void {
    const main = this.main(q)
    if (q.reg === 0) {
      // le trait pâlit et se perd à mi-hauteur : il ne touche personne
      if (!this.unefois(q, 'rate', 0.5)) return
      const [x, z] = q.cibles[0]
      const y = this.champ.hauteur(x, z) + 13
      this.arcs.push({ segs: this.tracer([x + 5, 46, z - 4], [x, y, z], 0.42, 0.9, 0.16), age: 0, dur: 0.9 })
      this.semer(x, y, z, 16, [0.9, 0.9, 1.1], { vif: true, taille: 0.09, v: 1.4, haut: 0.6, max: 1.4 })
      this.semer(x, y, z, 7, [0.42, 0.42, 0.45], { taille: 1, v: 0.7, haut: 0.3, max: 2.2, a: 0.32 })
      return
    }
    q.cibles.forEach(([x, z], i) => {
      const salve = i >> 1
      if (!this.unefois(q, `t${i}`, FRAPPE.zeus + salve * SALVE + (i % 2) * 0.07)) return
      this.foudroyer(x, z, 0, i % 2 === 0 && main ? main : undefined, q.force)
      if (i === 0) this.secouer(0.8 * SECOUSSE[q.reg])
    })
    // l'élu voit le ciel entier s'ouvrir une dernière fois, au loin
    if (q.reg === 4 && this.unefois(q, 'fin', FRAPPE.zeus + 4 * SALVE)) this.foudroyer(q.x, q.z, 0, main ?? undefined, 1.5)
  }

  private poseidon(q: Invocation, dt: number): void {
    const { rayon } = this.champ
    const [c, s] = [Math.cos(q.a), Math.sin(q.a)]
    const [x, z] = q.dehors ? [q.x, q.z] : [c * (rayon + 3.4), s * (rayon + 3.4)]
    const sol = this.champ.hauteur(x, z)
    const eau = AURA.poseidon
    const T = FRAPPE.poseidon
    const taille = [7, 9, 13, 16, 20][q.reg]
    if (q.reg === 0) {
      // le trident n'est qu'une averse qui retombe
      const u = lisse(0.1, 0.9, q.age)
      if (q.age < 1.5) this.files['d-trident'].mettre(x, sol + 7.5, z, -q.a, [0.4, 0.55, 0.62], taille, lisse(0.8, 1.5, q.age), 0.85 * u, 0, 3)
      if (this.unefois(q, 'pluie', 0.95)) this.semer(x, sol + 8, z, 60, [0.62, 0.72, 0.76], { taille: 0.16, v: 1.4, haut: 0.4, max: 1.6, a: 0.5, pese: 9, grossit: 0, large: 1.6 })
      return
    }
    // il tombe dents en avant, se fiche, puis redevient pluie
    const chute = q.age < T ? 1 - ((q.age - 0.25) / (T - 0.25)) ** 3 : 0
    const use = lisse(T + 1.6, T + 2.8, q.age)
    if (q.age > 0.25 && use < 1) this.files['d-trident'].mettre(x, sol + taille * 0.47 + borne(chute, 0, 1) * 17, z, Math.atan2(this.cam ? this.cam.oeil[0] - x : c, this.cam ? this.cam.oeil[2] - z : s) * 0.999, eau, taille, use, lisse(0.25, 0.6, q.age), 0, 3)
    if (this.unefois(q, 'choc', T)) {
      this.onde(x, z, 26 * q.force, 15, 0.8, [0.35, 1.1, 1.25], 0.85)
      this.onde(x, z, 15, 8, 0.5, [0.7, 1.1, 1.15], 0.6)
      this.eclairer([x + c * 2, sol + 4, z + s * 2], 30, [0.25, 1, 1.15], 1.7, 2.4)
      this.semer(x, sol + 0.4, z, 90, [0.86, 0.95, 0.98], { taille: 0.22, v: 6, haut: 11, max: 1.9, a: 0.75, pese: 11, grossit: 0.12 })
      this.semer(x, sol + 0.6, z, 22, [0.8, 0.88, 0.9], { taille: 1.3, v: 4, haut: 3, max: 2.4, a: 0.32, grossit: 1 })
      this.secouer(SECOUSSE[q.reg])
    }
    if (q.age < T || q.dehors) return
    // la vague part des deux côtés le long du mur, l'écume vole à sa crête
    const l = [0, 0.5, 1.1, 2, Math.PI][q.reg]
    const u = q.age - T
    const demi = Math.max(0.03, l * lisse(-0.4, 2.2, u))
    const H = [0, 1.6, 2.6, 3.4, 4.2][q.reg] * lisse(0, 0.35, u) * lisse(3.4, 1.7, u)
    if (H > 0.05) this.files['d-vague'].mettre(0, Math.min(-0.3, sol), 0, q.a, [0.05, 0.34, 0.38], rayon, H, 1, demi, 0)
    this.goutte += dt * 60
    while (this.goutte > 1) {
      this.goutte--
      if (H < 0.3) continue
      const a = q.a + (this.R() < 0.4 ? (this.R() < 0.5 ? -1 : 1) * demi * 0.86 : (this.R() - 0.5) * demi * 1.6)
      const r = rayon + 1.4 + this.R()
      this.semer(Math.cos(a) * r, sol + H * (0.6 + this.R() * 0.5), Math.sin(a) * r, 1, [0.88, 0.95, 0.97], { taille: 0.16, v: 1.4, haut: 2.6, max: 1, a: 0.6, pese: 8, grossit: 0.1 })
    }
  }

  private athena(q: Invocation): { p: number[]; c: [number, number] } | null {
    const elu = q.reg === 4 && !q.dehors
    const r = elu ? this.champ.rayon + 5.5 : [6, 8, 13, 17, 21][q.reg]
    // devant la porte, l'égide couvre les nôtres et le mur ensemble
    const [x, z] = elu ? [0, 0] : q.dehors ? q.nous : [q.x * 0.86, q.z * 0.86]
    const y = elu ? -0.9 : Math.min(0, this.champ.hauteur(x, z)) - 0.3
    const plat = elu ? 0.56 : 0.8
    const d = DUREE[q.reg]
    const av = q.reg === 0
    // elle se tisse depuis le faîte ; l'offensée la lâche à mi-ouvrage
    const pose = av ? 0.62 * lisse(0.2, 0.9, q.age) * lisse(1.7, 1.0, q.age) : 1.12 * lisse(0.35, 1.6, q.age) * lisse(d + 0.1, d - 1.3, q.age)
    const f = av ? 0.75 : [0, 0.6, 0.85, 1, 1][q.reg]
    if (pose > 0.01) this.files['d-dome'].mettre(x, y, z, 0, av ? [0.8, 0.72, 0.55] : [1.25, 0.86, 0.34], r, pose, f, plat, 2.3)
    if (av) {
      if (this.unefois(q, 'choit', 1.1)) this.semer(x, y + r * 0.62, z, 40, [0.8, 0.78, 0.7], { taille: 0.12, v: 2.4, haut: 0.4, max: 1.6, a: 0.7, pese: 7, grossit: -0.02, large: r * 0.6 })
      return null
    }
    const [nx, nz] = q.dehors ? q.nous : [q.x * 0.86, q.z * 0.86]
    const fut = lisse(0.1, 0.8, q.age) * lisse(3.2, 1.6, q.age)
    // au milieu du faisceau, on ne verrait plus que lui
    const o = this.cam?.oeil
    const pres = o ? lisse(12, 46, Math.hypot(o[0] - nx, o[2] - nz)) : 1
    if (fut * pres > 0.01) this.files['d-fut'].mettre(nx, y, nz, 0, [1.25, 0.9, 0.42], 5.5 + q.reg, 0, 0.55 * fut * pres, 9, 0)
    if (this.unefois(q, 'close', FRAPPE.athena)) {
      this.onde(nx, nz, 20 * q.force, 11, 0.55, [1.3, 0.92, 0.4], 0.6)
      this.eclairer([nx, y + 9, nz], 32, [1.2, 0.9, 0.5], 0.9, 3)
      this.secouer(0.25 * SECOUSSE[q.reg])
      this.semer(nx, y + 1, nz, 40, [2.2, 1.7, 0.8], { vif: true, taille: 0.05, v: 1.2, haut: 2.6, max: 2.6, large: 7, pese: -0.4 })
    }
    return { p: [x, y, z, r], c: [plat, 0.8 * f * lisse(0.9, 1.7, q.age) * lisse(d, d - 1.2, q.age)] }
  }

  private ares(q: Invocation, dt: number): void {
    const { R } = this
    const { rayon } = this.champ
    const [c, s] = [Math.cos(q.a), Math.sin(q.a)]
    // la comète tombe devant les nôtres ; en paix, sur l'aire où l'on s'exerce
    const [x, z] = q.paix || q.dehors ? [q.x, q.z] : [c * (rayon + 6.5), s * (rayon + 6.5)]
    const sol = Math.max(-0.5, this.champ.hauteur(x, z))
    const T = FRAPPE.ares
    const de = this.main(q) ?? ([x + 16 - c * 20, 44, z - 12 - s * 20] as V3)
    const av = q.reg === 0
    const u = borne((q.age - 0.3) / (T - 0.3), 0, 1)
    if (q.age > 0.3 && u < (av ? 0.62 : 1)) {
      const e = u ** 1.5
      const p: V3 = [mix(de[0], x, e), mix(de[1], sol + 0.5, e) + Math.sin(u * Math.PI) * 5, mix(de[2], z, e)]
      const k = av ? 1 - u / 0.62 : 1
      // la tête, la queue de flammes, la suie qui traîne
      this.goutte += dt * 130
      while (this.goutte > 1) {
        this.goutte--
        this.semer(p[0], p[1], p[2], 1, av ? [0.9, 0.5, 0.34] : [3, 1.05, 0.2], { vif: true, taille: (0.75 + R() * 0.5) * (0.4 + 0.6 * k), v: 1.5, haut: 1.2, max: 0.6, grossit: -0.7, pese: -1, large: 0.4 })
        if (R() < 0.3) this.semer(p[0], p[1], p[2], 1, [0.16, 0.11, 0.1], { taille: 0.7, v: 0.6, haut: 0.5, max: 2.4, a: 0.42, grossit: 0.8 })
      }
      this.semer(p[0], p[1], p[2], 2, av ? [1.1, 0.8, 0.6] : [3.6, 2.4, 1.1], { vif: true, taille: 0.95 * k, v: 0.1, max: 0.12, grossit: 0, pese: 0 })
      this.eclairer(p, 24, [1.5, 0.5, 0.14], 0.5 * k, 0)
      return
    }
    if (av) {
      if (this.unefois(q, 'cendre', 0.85)) this.semer(mix(de[0], x, 0.49), mix(de[1], sol, 0.49) + 4.6, mix(de[2], z, 0.49), 34, [0.16, 0.14, 0.14], { taille: 0.8, v: 1.8, haut: 0.4, max: 2.8, a: 0.62, grossit: 0.8 })
      return
    }
    if (this.unefois(q, 'choc', T)) {
      this.onde(x, z, 24 * q.force, 17, 0.75, [1.7, 0.42, 0.1], 1)
      this.eclairer([x, sol + 3.2, z], 22, [1.5, 0.6, 0.24], 1.1, 0.9)
      this.bruler([x, sol, z], q.paix ? 1.8 : 3.6)
      this.semer(x, sol + 0.4, z, 80, [3, 1.2, 0.28], { vif: true, taille: 0.13, v: 8, haut: 9, max: 1.5, pese: 9 })
      this.semer(x, sol + 0.6, z, 34, [2.6, 0.8, 0.14], { vif: true, taille: 0.95, v: 3.6, haut: 4, max: 0.75, grossit: 0.4, pese: -1 })
      this.semer(x, sol + 0.8, z, 20, [0.17, 0.13, 0.12], { taille: 1.3, v: 2.8, haut: 2.8, max: 3.4, a: 0.45, grossit: 1 })
      this.secouer(0.9 * SECOUSSE[q.reg])
    }
    // les loups bondissent de la flamme vers l'ennemi, ou tournent autour des recrues
    const n = [0, 2, 4, 6, 9][q.reg]
    const w = q.age - T
    const vie = lisse(0, 0.25, w) * lisse(2.7, 1.9, w)
    if (vie <= 0) return
    const sens = q.dehors ? -1 : 1
    for (let i = 0; i < n; i++) {
      const g = ((i * 0.618) % 1) - 0.5
      let px: number
      let pz: number
      let cap: number
      if (q.paix) {
        const b = (i / n) * 6.283 + w * 2.6
        const r = 2 + 2.6 * lisse(0, 0.7, w)
        ;[px, pz, cap] = [x + Math.cos(b) * r, z + Math.sin(b) * r, Math.atan2(-Math.sin(b), Math.cos(b))]
      } else {
        const b = q.a + (sens < 0 ? Math.PI : 0) + g * 1.9
        const r = 0.6 + (6.6 + ((i * 7) % 3) * 0.8) * w - 0.25 * (i % 4)
        if (r < 0.3) continue
        ;[px, pz, cap] = [x + Math.cos(b) * r, z + Math.sin(b) * r, Math.atan2(Math.cos(b), Math.sin(b))]
        // face au mur d'une place assiégée, ils s'éteignent au lieu de le traverser
        if (sens < 0 && Math.hypot(px, pz) < rayon + 1.6 && Math.abs(Math.atan2(pz, px)) > 0.05) continue
      }
      this.files['d-loup'].mettre(px, Math.max(-0.55, this.champ.hauteur(px, pz)), pz, cap, [1, 0.4, 0.1], (q.paix ? 1.3 : 1.55) + 0.12 * (i % 3), 0, vie, 0, (i * 0.37) % 1)
      if (R() < dt * 26) this.semer(px, sol + 0.9, pz, 1, [2.8, 0.9, 0.16], { vif: true, taille: 0.16, v: 0.7, haut: 1.5, max: 0.8, pese: -0.6 })
      if (i < 3) this.eclairer([px, sol + 1, pz], 9, [1.4, 0.45, 0.12], 0.5 * vie, 0)
    }
  }

  /** chaque héros a son signe, à hauteur d'homme : ils ne volent pas la vedette aux dieux */
  private heros(q: Pouvoir, dt: number): void {
    const c = this.couleur(q.h)
    const { rayon } = this.champ
    const vie = lisse(0, 0.4, q.age) * lisse(q.dur, q.dur - 0.7, q.age)
    const u = Math.min(1, q.age / 0.7)
    // sur la durée, le signe se fait discret ; il rappelle que l'abri tient encore
    const f = vie * mix(1, 0.55, lisse(1.6, 3.2, q.age))
    const mur = Math.abs(Math.hypot(q.x, q.z) - rayon) < 7
    if (q.h === 'hector' && mur) {
      // le rempart de Troie : une ligne d'écus de lumière au pied du pan menacé
      for (let i = 0; i < 7; i++) {
        const a = q.a + (i - 3) * 0.047
        const r = rayon + 2.3
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
        this.files['d-ecu'].mettre(x, Math.max(0, this.champ.hauteur(x, z)) + 1.35 + 0.05 * Math.sin(this.t * 1.7 + i), z, Math.PI / 2 - a, c, 0.88, borne(u * 1.8 - Math.abs(i - 3) * 0.2, 0, 1), f, 0, i * 0.4)
      }
    } else if (q.h === 'ajax') {
      // le mur de boucliers : cinq tours épaulées bouchent le trou, trois les coiffent
      const [cx, cz] = mur ? [Math.cos(q.a) * (rayon + 2.1), Math.sin(q.a) * (rayon + 2.1)] : [q.x, q.z]
      for (let i = 0; i < 8; i++) {
        const v = i < 5 ? (i - 2) * 1.12 : (i - 6) * 1.12
        const [x, z] = [cx - Math.sin(q.a) * v, cz + Math.cos(q.a) * v]
        this.files['d-tour'].mettre(x, Math.max(0, this.champ.hauteur(x, z)) + (i < 5 ? 1.05 : 2.7), z, Math.PI / 2 - q.a, c, 0.66, borne(u * 2 - (i < 5 ? 0 : 0.7), 0, 1), f, 1, i * 0.3)
      }
    } else if (q.h === 'achille') {
      // la fureur : il fauche en tournant, trois sillages coup sur coup
      const sol = this.champ.hauteur(q.x, q.z)
      for (let i = 0; i < 4; i++) {
        const w = (q.age - i * 0.3) / 0.55
        if (w > 0 && w < 1) this.files[i % 2 ? 'd-lame2' : 'd-lame'].mettre(q.x, sol + 0.95 + (i % 2) * 0.25, q.z, q.graine * 6 + i * 2.2, c, 2.6 + i * 0.6, w, 1.7 - w * 0.7, 0, i)
      }
      if (q.age < 1.4 && this.R() < dt * 50) this.semer(q.x, sol + 0.8, q.z, 2, [2.4, 1.6, 0.9], { vif: true, taille: 0.05, v: 5, haut: 2, max: 0.6, large: 2 })
    } else {
      // l'aristie et les autres : un trait d'or qui cloue l'adversaire
      const sol = this.champ.hauteur(q.x, q.z)
      const w = borne(q.age / 0.22, 0, 1)
      if (q.age < 0.9) this.arcs.push({ segs: [[[q.x + 2.2 * (1 - w * 0.9), sol + 13 - w * 9.6, q.z + 1.4 * (1 - w * 0.9)], [q.x, sol + mix(9, 0.2, w), q.z], 0.34, -lisse(0.9, 0.3, q.age)]], age: 0, dur: 0 })
      const e = (q.age - 0.2) / 0.5
      if (e > 0 && e < 1) this.files['d-lame'].mettre(q.x, sol + 0.9, q.z, q.graine * 6, c, 2, e, 1 - e * 0.5, 0, 1)
    }
    if (q.age === 0) this.eclairer([q.x, this.champ.hauteur(q.x, q.z) + 1.6, q.z], 10, c, 0.8, 0.9)
  }

  // ── Une image ─────────────────────────────────────────────────────────────

  /** le ciel et la lumière, tels que le dieu les veut */
  ciel(a: Ambiance): Ambiance {
    for (const q of this.scenes) {
      const d = DUREE[q.reg]
      // d'abord le ciel, puis le dieu ; et le jour revient sans hâte
      const v = CIEL[q.reg] * lisse(0, 0.55, q.age) * lisse(d + 0.8, d - 1.4, q.age)
      if (v <= 0) continue
      const teinter = (c: V3, t: V3, k: number): V3 => mix3(c, [c[0] * t[0], c[1] * t[1], c[2] * t[2]], k * v)
      const nuit = 1 - a.nuit * 0.65
      if (q.g === 'zeus') {
        a = { ...a, couvert: mix(a.couvert, 1, v), lumiere: teinter(a.lumiere, [0.13, 0.15, 0.2], nuit), zenith: teinter(a.zenith, [0.34, 0.27, 0.23], nuit), horizon: teinter(a.horizon, [0.26, 0.28, 0.34], nuit), ambHaut: teinter(a.ambHaut, [0.36, 0.38, 0.45], nuit), ambBas: teinter(a.ambBas, [0.24, 0.26, 0.32], nuit), vent: mix(a.vent, 2.6, v) }
      } else if (q.g === 'poseidon') {
        a = { ...a, couvert: mix(a.couvert, 0.85, v), lumiere: teinter(a.lumiere, [0.24, 0.42, 0.46], nuit), zenith: teinter(a.zenith, [0.35, 0.62, 0.62], nuit), horizon: teinter(a.horizon, [0.3, 0.58, 0.62], nuit), ambHaut: teinter(a.ambHaut, [0.42, 0.68, 0.72], nuit), ambBas: teinter(a.ambBas, [0.32, 0.54, 0.56], nuit), vent: mix(a.vent, 2.2, v) }
      } else if (q.g === 'athena') {
        a = { ...a, couvert: mix(a.couvert, 0.7, v * 0.8), lumiere: teinter(a.lumiere, [0.6, 0.58, 0.56], nuit), zenith: teinter(a.zenith, [0.5, 0.45, 0.44], nuit), horizon: teinter(a.horizon, [0.58, 0.49, 0.4], nuit), ambHaut: teinter(a.ambHaut, [0.78, 0.76, 0.74], nuit), ambBas: teinter(a.ambBas, [0.74, 0.71, 0.68], nuit) }
      } else {
        a = { ...a, couvert: mix(a.couvert, 0.9, v), brume: mix(a.brume, a.brume * 0.4, v), lumiere: teinter(a.lumiere, [0.52, 0.5, 0.52], nuit), zenith: teinter(a.zenith, [0.85, 0.24, 0.16], nuit), horizon: mix3(teinter(a.horizon, [0.9, 0.3, 0.17], nuit), [0.3, 0.045, 0.02], 0.35 * v), ambHaut: teinter(a.ambHaut, [0.68, 0.65, 0.68], nuit), ambBas: teinter(a.ambBas, [0.62, 0.58, 0.6], nuit), vent: mix(a.vent, 1.9, v) }
      }
    }
    return a
  }

  /** la terre tremble : court, amorti, jamais plus d'une main d'écart */
  trembler(c: Camera, aspect = 1.78): Camera {
    const v: V3 = [c.cible[0] - c.oeil[0], c.cible[1] - c.oeil[1], c.cible[2] - c.oeil[2]]
    const n = Math.hypot(...v)
    const vise: V3 = [v[0] / n, v[1] / n, v[2] / n]
    if (this.vieux) {
      const [o, w] = this.vieux
      this.coupe ||= Math.hypot(c.oeil[0] - o[0], c.oeil[1] - o[1], c.oeil[2] - o[2]) > 6 || vise[0] * w[0] + vise[1] * w[1] + vise[2] * w[2] < 0.9
    }
    this.vieux = [[...c.oeil], vise]
    this.cam = c
    this.aspect = aspect
    const f = this.secousse ** 2
    if (f < 0.002) return c
    const D = Math.hypot(c.cible[0] - c.oeil[0], c.cible[1] - c.oeil[1], c.cible[2] - c.oeil[2])
    const t = this.t
    const o: V3 = [Math.sin(t * 37) * 0.6 + Math.sin(t * 23.3 + 1) * 0.4, Math.sin(t * 41 + 2) * 0.6 + Math.sin(t * 27.1) * 0.4, Math.sin(t * 33 + 4) * 0.5]
    // en angle plutôt qu'en mètres : de près comme du ciel, l'image bouge d'autant
    const k = f * 0.009 * D
    return { ...c, oeil: [c.oeil[0] + o[0] * f * 0.03, c.oeil[1] + o[1] * f * 0.03, c.oeil[2] + o[2] * f * 0.03], cible: [c.cible[0] + o[0] * k, c.cible[1] + o[1] * k, c.cible[2] + o[2] * k] }
  }

  /** à appeler une fois la scène peuplée et ses propres particules posées, juste avant de peindre */
  image(dt: number, vent = 1): void {
    this.t += dt
    const M: Manifeste = { dieu: null, lumieres: { p: [], c: [] }, ondes: { p: [], c: [] }, brulures: { p: [], c: [] }, dome: null, eau: null, pans: [], beni: [0, 0] }
    for (const f of Object.values(this.files)) f.vider()
    this.offrande = Math.max(0, this.offrande - dt)

    for (const q of this.scenes) {
      this.placer(q, dt)
      if (q.g === 'zeus') this.zeus(q)
      else if (q.g === 'poseidon') this.poseidon(q, dt)
      else if (q.g === 'athena') M.dome = this.athena(q) ?? M.dome
      else this.ares(q, dt)
      const vie = this.presence(q)
      if (q.lieu && vie > 0.01) {
        const av = q.reg === 0
        // il arme son bras, puis l'abat au moment où l'arme touche terre
        const F = FRAPPE[q.g]
        const coup = lisse(F - 0.3, F + 0.05, q.age) * lisse(F + 1.5, F + 0.5, q.age)
        // Zeus abat le bras ; les autres lèvent l'arme, puis la fichent en terre et l'y laissent
        const bras = q.g === 'zeus' ? (coup - 0.12) * 0.95 : -(1 - lisse(F - 0.25, F, q.age)) * (q.g === 'ares' ? 0.5 : 0.16)
        const pied = q.g === 'zeus' ? null : this.pied(q)
        if (pied && !av && this.unefois(q, 'plante', F)) this.semer(pied[0], pied[1] + 0.2, pied[2], 14, [0.62, 0.56, 0.46], { taille: 0.02 * q.k, v: 0.07 * q.k, haut: 0.05 * q.k, max: 1.8, a: 0.45, grossit: 0.02 * q.k })
        const [x, y, z, l] = q.lieu
        const eclat = (av ? 0.6 : 0.62 + 0.14 * q.reg) * (1 + 0.9 * this.flash + 0.35 * coup)
        M.dieu = { cle: `dieu-${q.g}`, lieu: [x, y + (1 - lisse(0, 1.3, q.age)) * -0.08 * q.k + Math.sin(this.t * 0.7) * 0.004 * q.k, z, l], geste: [q.k, 0.05 + 0.16 * coup + (av ? -0.1 : 0), av ? 0 : bras], aura: av ? PALE : AURA[q.g], vie: [vie, eclat], sol: pied?.[1] ?? -99 }
        // la nuée d'où il sort
        if (q.reg > 0 && this.unefois(q, 'nuee', 0.05)) {
          const c = q.g === 'ares' ? [0.62, 0.36, 0.3] : q.g === 'athena' ? [1, 0.92, 0.78] : q.g === 'poseidon' ? [0.6, 0.78, 0.8] : [0.62, 0.64, 0.72]
          for (let i = 0; i < 16; i++) {
            const u = (i / 15) * 2 - 1
            const e = q.k * (0.36 * u)
            this.grains.push({ x: x + Math.cos(l) * e, y: y + q.k * (0.05 + 0.05 * this.R() - 0.05 * Math.abs(u)), z: z - Math.sin(l) * e, taille: q.k * (0.075 + 0.05 * this.R()), r: c[0], v: c[1], b: c[2], a: 0, a0: 0.4 * PRESENCE[q.reg], graine: this.R() + 0.01, vx: u * 0.4, vy: 0.12, vz: 0, vie: 0, max: DUREE[q.reg] * (0.85 + this.R() * 0.2), grossit: q.k * 0.006, pese: 0 })
          }
        }
      }
      if (q.g === 'poseidon' && q.reg > 0) {
        const u = q.age - FRAPPE.poseidon
        const f = lisse(0, 0.6, u) * lisse(DUREE[q.reg] + 0.8 - FRAPPE.poseidon, 2, u)
        if (f > 0.01) M.eau = { mur: [0, 0, this.champ.rayon, q.a], c: [0.28, 0.95, 1.05, f * 0.8 * q.force], l: [0, 0.4, 0.9, 1.7, 3.3][q.reg] * lisse(-0.4, 2.2, u) + 0.05 }
      }
      q.age += dt
    }
    this.coupe = false
    this.scenes = this.scenes.filter((q) => q.age < DUREE[q.reg] + 0.8)
    for (const q of this.pouvoirs) {
      this.heros(q, dt)
      q.age += dt
    }
    this.pouvoirs = this.pouvoirs.filter((q) => q.age < q.dur)

    for (const cle of this.restes) {
      if ((this.m.objet(cle)?.coupe ?? 1e4) < 1e3) continue
      this.m.poser(`reste-${cle}`, null)
      this.restes.delete(cle)
    }
    // la pierre remonte devant la brèche (voir Pans) ; sous la main de Poséidon, la terre tremble et l'écume jaillit
    for (const p of this.pans) {
      const h = this.m.objet(`remparts${trancheDe(p.a)}`)?.coupe ?? 1e4
      if (h < 1e3) [p.monte, p.y] = [true, h]
      else if (p.monte || p.age > 4) p.y = 1e4
      if (p.y > 1e3) continue
      M.pans.push(p.a, LARGE, p.y, this.champ.rayon)
      if (p.eau && p.monte && this.R() < dt * 40) {
        const a = p.a + (this.R() - 0.5) * 0.3
        const r = this.champ.rayon + (this.R() - 0.5) * 3.4
        this.semer(Math.cos(a) * r, 0.2, Math.sin(a) * r, 3, [0.78, 0.74, 0.64], { taille: 0.7, v: 1.3, haut: 1.6, max: 1.7, a: 0.42, grossit: 0.8 })
        this.semer(Math.cos(a) * r, p.y, Math.sin(a) * r, 3, [0.88, 0.95, 0.97], { taille: 0.16, v: 1.8, haut: 2, max: 0.9, a: 0.65, pese: 9 })
        this.secouer(0.3)
      }
      p.age += dt
    }
    this.pans = this.pans.filter((p) => p.y < 1e3)

    for (const e of this.eclats) {
      // une durée nulle : la lueur d'une flamme qui court, refaite à chaque image
      const f = e.f * (e.dur ? lisse(e.dur, 0, e.age) : 1) * (e.dur > 0.3 ? Math.min(1, 0.4 + e.age * 12) : 1)
      M.lumieres.p.push(...e.p, e.r)
      M.lumieres.c.push(...e.c, f)
      e.age += dt
    }
    this.eclats = this.eclats.filter((e) => e.age < e.dur)
    for (const o of this.ondes) {
      const r = o.max * (1 - Math.exp((-o.age * o.v) / o.max))
      M.ondes.p.push(o.x, o.z, r, o.l * (1 + r * 0.06))
      M.ondes.c.push(...o.c, o.f * (1 - r / o.max) * Math.min(1, o.age * 9))
      o.age += dt
    }
    this.ondes = this.ondes.filter((o) => o.age * o.v < o.max * 3)
    for (const b of this.brulures) {
      M.brulures.p.push(...b.p, b.r)
      M.brulures.c.push(lisse(BRULE, BRULE - 9, b.age) * Math.min(1, b.age * 8), b.braise * Math.exp(-b.age * 0.35))
      M.brulures.c.push(0, 0)
      if (b.age < 7 && this.R() < dt * 3) this.semer(b.p[0], b.p[1] + 0.1, b.p[2], 1, [0.4, 0.37, 0.35], { taille: 0.3, v: 0.2, haut: 1, max: 2.6, a: 0.26, grossit: 0.4, large: b.r * 0.4 })
      b.age += dt
    }
    this.brulures = this.brulures.filter((b) => b.age < BRULE)

    // la bénédiction brille d'abord, puis veille, et s'éteint à l'heure dite
    const veille = (fin: number, g: GodId) => {
      const reste = (fin - this.maintenant) / 1000
      if (reste <= 0) return 0
      const q = this.scenes.find((q) => q.g === g)
      return Math.min(1, reste / 1.6) * (q ? lisse(FRAPPE[g] - 0.4, FRAPPE[g] + 0.2, q.age) * (1 + 0.9 * lisse(FRAPPE[g] + 2.2, FRAPPE[g], q.age)) : 1)
    }
    M.beni = [veille(this.egide, 'athena'), veille(this.ardeur, 'ares')]

    this.arcs = this.arcs.filter((a) => a.age <= a.dur)
    this.m.eclairs = this.arcs.flatMap((a) => {
      const f = a.dur ? (1 - a.age / a.dur) ** 1.4 : 1
      return a.segs.map(([p, q, l, i]): Seg => [p, q, l * (0.55 + 0.45 * f), i * f])
    })
    for (const a of this.arcs) a.age += Math.max(dt, 1e-4)
    this.m.flash = this.flash
    this.flash *= Math.exp(-dt * 4.2)
    if (this.flash < 0.01) this.flash = 0
    this.secousse = Math.max(0, this.secousse - dt * 1.15)

    this.voler(dt, vent)
    for (const [k, f] of Object.entries(this.files)) this.m.repartir(k, f.d, f.n, true)
    const vide = !M.dieu && !this.scenes.length && !this.pouvoirs.length && !M.lumieres.p.length && !M.ondes.p.length && !M.brulures.p.length && !M.pans.length && !M.beni[0] && !M.beni[1]
    this.m.divin = vide ? null : M
  }

  private voler(dt: number, vent: number): void {
    this.grains = this.grains.filter((p) => (p.vie += dt) < p.max)
    const o = this.cam?.oeil
    for (const p of this.grains) {
      p.x += p.vx * dt * (p.graine < 0 ? 1 : 0.6 + 0.4 * vent)
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vy -= p.pese * dt
      if (!p.pese) p.vy *= 1 - dt * 0.4
      // la fumée s'arrête vite : son élan se perd dans l'air
      if (p.graine > 0 && !p.pese) {
        p.vx *= 1 - dt * 1.1
        p.vz *= 1 - dt * 1.1
      }
      p.taille = Math.max(0.015, p.taille + p.grossit * dt)
      const u = p.vie / p.max
      p.a = p.a0 * Math.min(1, u * 8) * (1 - u) ** 0.8
      // une bouffée collée à l'œil voilerait tout l'écran
      if (o && p.graine >= 0) p.a *= lisse(p.taille * 0.6 + 0.4, p.taille * 2 + 4, Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]))
    }
    if (this.grains.length) this.m.particules = [...this.m.particules, ...this.grains]
  }
}
