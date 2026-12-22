import { COMBAT } from './engins'
import { borne } from './maths'

/*
 * LES DUELS. Le moteur sait qui saigne et qui meurt, pas comment. Ici, deux
 * hommes qui se font face échangent leurs coups à tour de rôle : l'un frappe,
 * l'autre pare, s'efface ou encaisse au moment précis où le fer arrive, puis rend.
 * Quand le moteur tue, c'est le coup suivant qui abat : nul ne tombe tout seul.
 */
export interface Duelliste {
  f: { id: string; camp: string; hp: number; maxHp: number; heros?: string; type: string }
  modele: string
  x: number
  y: number
  z: number
  /** vitesse, où l'on ajoute l'élan des chocs */
  vx: number
  vz: number
  lacet: number
  mort: number
  haut: number
  rayon: number
  /** celui qu'il a en face */
  rival: Duelliste | null
  /** avancement du coup porté, ou -1 ; son geste, sa durée, son issue, sa victime */
  coup: number
  sorte: number
  duree: number
  issue: 'pare' | 'touche' | 'esquive' | 'tue'
  sur: Duelliste | null
  /** ce qu'il fait du coup qu'il reçoit : geste, avancement ou -1, durée, côté */
  reac: number
  reacU: number
  reacDur: number
  cote: number
  /** secondes avant de pouvoir frapper */
  pause: number
  /** part de vie perdue que l'on n'a pas encore montrée */
  du: number
  /** condamné par le moteur : il tombera au prochain coup, au plus tard dans */
  sursis: number
  /** rang dans la file ; seuls les premiers se battent */
  rang: number
  occupe: boolean
}
export const IMPACT = 0.52
/** secondes, au plus, entre la mort d'un chef pour le moteur et sa chute sous nos yeux */
export const AGONIE = 2.8
/** ce que chaque arme sait faire, sa durée, et son allonge d'un homme à l'autre */
const LANCE = { gestes: [COMBAT.ESTOC, COMBAT.ESTOC, COMBAT.HAUT, COMBAT.BAS], duree: 0.86, portee: 1.6 }
const EPEE = { gestes: [COMBAT.TAILLE, COMBAT.REVERS, COMBAT.REVERS], duree: 0.8, portee: 1.3 }
const HACHE = { gestes: [COMBAT.TAILLE, COMBAT.TAILLE, COMBAT.REVERS], duree: 0.92, portee: 1.3 }
const CHAR = { gestes: [COMBAT.HAUT], duree: 0.9, portee: 2.3 }
export const armeDe = (modele: string) => (modele === 'mercenaire' ? EPEE : modele === 'pillard' ? HACHE : modele === 'char' ? CHAR : LANCE)
export const allonge = (a: Duelliste, b: Duelliste): number => (armeDe(a.modele).portee + armeDe(b.modele).portee) / 2 + (a.f.heros && b.f.heros ? 0.15 : 0)

/** ce que le choc fait voir et entendre */
export interface Choc {
  (genre: 'pare' | 'touche' | 'tue', x: number, y: number, z: number, dx: number, dz: number): void
}
const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
/** un combattant dont on attend qu'il se batte */
export const vaillant = (l: Duelliste): boolean => l.mort < 0 && l.sursis < 0

/**
 * Le chef ennemi contre le héros de la cité. Ils se cherchent des yeux, on leur
 * laisse la place, et le combat a sa forme : ils se rejoignent, se jaugent, se jettent l'un sur l'autre pour une passe
 * de trois à cinq coups, rompent, tournent, recommencent, jusqu'à la mise à mort.
 */
export class Affrontement {
  age = 0
  phase: 'approche' | 'jauge' | 'passe' = 'approche'
  reste = 1.5
  coups = 0
  passes = 0
  /** à qui de frapper */
  tour: Duelliste
  /** celui que le moteur a condamné, et les coups qu'il lui reste à recevoir */
  perdu: Duelliste | null = null
  fatals = 2
  /** secondes depuis que l'un des deux est tombé */
  fini = 0
  constructor(readonly a: Duelliste, readonly b: Duelliste, public x: number, public z: number, public angle: number) {
    this.tour = a
  }
  a_(l: Duelliste): boolean {
    return l === this.a || l === this.b
  }
  autre(l: Duelliste): Duelliste {
    return l === this.a ? this.b : this.a
  }
  /** le moteur a tranché, et l'annonce est déjà à l'écran : ce qui suit doit aller vite */
  get achever(): boolean {
    return !!this.perdu
  }
  /** à portée de voix l'un de l'autre */
  get joints(): boolean {
    return Math.hypot(this.a.x - this.b.x, this.a.z - this.b.z) < 3.6
  }
  /** condamné : son adversaire se jette sur lui sans plus tourner */
  conclure(l: Duelliste): void {
    const v = this.autre(l)
    this.perdu = l
    l.sursis = AGONIE
    this.phase = 'passe'
    this.tour = v
    v.pause = 0
    if (l.coup >= 0 && l.coup < 0.35) {
      l.coup = -1
      l.sur = null
    }
    // un coup déjà parti compte pour le premier des deux
    if (v.sur === l && v.coup >= 0 && v.coup < IMPACT - 0.05) {
      v.issue = 'touche'
      this.fatals--
    }
  }
  /** ce qui les sépare : hors de portée tant qu'ils se jaugent */
  get distance(): number {
    return this.phase === 'passe' ? allonge(this.a, this.b) : 2.75
  }
  /** où se tient chacun : face à face, de part et d'autre du milieu */
  place(l: Duelliste): [number, number] {
    const s = ((l === this.a ? 1 : -1) * this.distance) / 2
    return [this.x + Math.cos(this.angle) * s, this.z + Math.sin(this.angle) * s]
  }
  avancer(dt: number, R: () => number): void {
    this.age += dt
    this.reste -= dt
    if (this.a.mort >= 0 || this.b.mort >= 0) return void (this.fini += dt)
    const calme = this.a.coup < 0 && this.b.coup < 0
    if (this.phase === 'approche') {
      if (!this.joints) return
      this.phase = 'jauge'
      this.reste = 1.1
    }
    if (this.phase === 'jauge') {
      this.angle += dt * 0.42 * (this.passes % 2 ? -1 : 1)
      if (this.reste > 0) return
      this.phase = 'passe'
      this.passes++
      this.coups = 3 + Math.floor(R() * 3)
      this.reste = 7
      this.tour = this.passes % 2 ? this.a : this.b
      this.a.pause = this.b.pause = 0
    } else if (!this.achever && calme && (this.coups <= 0 || this.reste < 0)) {
      this.phase = 'jauge'
      this.reste = 1.3 + R() * 1.1
    }
  }
}

export class Duels {
  champions: Affrontement | null = null
  constructor(private R: () => number, private choc: Choc, private tomber: (l: Duelliste, dx: number, dz: number) => void) {}

  private porter(a: Duelliste, b: Duelliste, issue?: Duelliste['issue'], depart = 0): void {
    const arme = armeDe(a.modele)
    const deja = a.sorte
    a.sorte = arme.gestes[Math.floor(this.R() * arme.gestes.length)]
    // sous tous les yeux, on ne porte pas deux fois le même coup
    if (this.champions?.a_(a) && a.sorte === deja) a.sorte = arme.gestes.find((g) => g !== deja) ?? deja
    a.duree = arme.duree * (0.92 + this.R() * 0.16) * (a.f.heros ? 1.08 : 1)
    a.coup = depart
    a.sur = b
    a.reacU = -1
    if (issue) return void (a.issue = issue)
    // on montre les blessures que le moteur a déjà comptées ; le reste, le bouclier l'arrête
    const u = this.R()
    a.issue = u < borne(b.du * 2.2, 0.08, 0.62) * (b.f.heros ? 0.6 : 1) ? 'touche' : u > 0.86 && b.rang === 0 ? 'esquive' : 'pare'
  }
  /** `l` vient de mourir pour le moteur : qui l'abat ? Faux si personne n'est là pour le faire. */
  condamner(l: Duelliste, tous: Iterable<Duelliste>): boolean {
    const c = this.champions
    if (c?.a_(l) && !c.perdu && vaillant(c.autre(l))) {
      if (c.joints) {
        c.conclure(l)
        return true
      }
      // ils ne se sont pas rejoints : la troupe l'emporte
      this.champions = null
    }
    let r: Duelliste | null = null
    let d = 2.7
    for (const q of tous) {
      if (q.f.camp === l.f.camp || !vaillant(q) || q.haut > 0.05 || q.occupe || q.f.type === 'archer' || q.f.type === 'frondeur' || q.f.type === 'belier') continue
      const e = Math.hypot(q.x - l.x, q.z - l.z) - (q.rival === l ? 0.6 : 0)
      if (e < d && (q.rival === l || q.coup < 0) && Math.abs(ecart(Math.atan2(l.x - q.x, l.z - q.z), q.lacet)) < 0.9) {
        d = e
        r = q
      }
    }
    if (!r) return false
    l.sursis = 0.6
    r.rival = l
    if (r.coup >= 0 && r.coup < IMPACT - 0.05 && r.sur === l) r.issue = 'tue'
    else this.porter(r, l, 'tue', 0.14)
    return true
  }

  battre(tous: Iterable<Duelliste>, dt: number, ardeur: (l: Duelliste) => number): void {
    const c = this.champions
    c?.avancer(dt, this.R)
    for (const a of tous) {
      if (a.reacU >= 0) {
        a.reacU += dt / a.reacDur
        if (a.reacU >= 1) a.reacU = -1
      }
      if (a.sursis >= 0 && a.mort < 0) {
        a.sursis -= dt
        if (a.sursis < 0) this.tomber(a, Math.sin(a.lacet + Math.PI), Math.cos(a.lacet + Math.PI))
        if (a.mort >= 0 || !c?.a_(a)) continue
      }
      if (a.mort >= 0) continue
      a.pause -= dt * ardeur(a)
      if (a.sur) this.suivre(a, a.sur, dt)
      if (c?.a_(a)) {
        this.passer(c, a)
        continue
      }
      const b = a.rival
      if (!b || a.coup >= 0 || a.pause > 0 || a.haut > 0.05 || a.occupe || (a.reacU >= 0 && a.reacU < 0.7) || !vaillant(b)) continue
      // l'autre est déjà parti : on ne se transperce pas l'un l'autre
      if (b.sur === a && b.coup >= 0 && b.coup < 0.75) continue
      const dx = b.x - a.x
      const dz = b.z - a.z
      if (Math.hypot(dx, dz) > allonge(a, b) + 0.32 || Math.hypot(a.vx, a.vz) > 1.6 || Math.abs(ecart(Math.atan2(dx, dz), a.lacet)) > 0.35) continue
      this.porter(a, b)
    }
  }

  /** un coup de la passe, si c'est son tour et s'il est à portée */
  private passer(c: Affrontement, a: Duelliste): void {
    const b = c.autre(a)
    if (c.phase !== 'passe' || a.coup >= 0 || b.coup >= 0 || a.pause > 0 || a.occupe || a.haut > 0.05 || (a.reacU >= 0 && a.reacU < 0.8) || b.mort >= 0) return
    const [dx, dz] = [b.x - a.x, b.z - a.z]
    if (Math.hypot(dx, dz) > allonge(a, b) + 0.34 || Math.abs(ecart(Math.atan2(dx, dz), a.lacet)) > 0.35) return
    if (c.achever) {
      if (c.perdu !== b || (b.reacU >= 0 && b.reacU < 0.75)) return
      // un premier coup le fait plier, le second l'achève
      this.porter(a, b, --c.fatals > 0 ? 'touche' : 'tue')
      return
    }
    if (c.tour !== a || c.coups <= 0) return
    c.coups--
    c.tour = b
    const u = this.R()
    this.porter(a, b, c.coups === 0 && (b.du > 0.03 || u < 0.4) ? 'touche' : u > 0.74 ? 'esquive' : 'pare')
  }

  private suivre(a: Duelliste, b: Duelliste, dt: number): void {
    if (a.coup < 0) return void (a.sur = null)
    const avant = a.coup
    a.coup += dt / a.duree
    const reste = (IMPACT - a.coup) * a.duree
    const dx = b.x - a.x
    const dz = b.z - a.z
    const d = Math.hypot(dx, dz) || 1
    const joint = d < allonge(a, b) + 0.75 && b.mort < 0
    const ferme = b.f.type === 'belier' || b.haut > 0.05
    if (joint && !ferme && a.issue !== 'touche' && a.issue !== 'tue' && avant < IMPACT && reste < 0.2 && b.reacU < 0 && (b.sursis < 0 || this.champions?.a_(b))) {
      // qui se défend lâche son propre geste, sauf s'il est déjà au bout
      if (b.coup > 0.35) a.issue = 'touche'
      else {
        b.coup = -1
        b.sur = null
        b.reac = a.issue === 'pare' ? COMBAT.PARADE : COMBAT.ESQUIVE
        b.reacDur = a.issue === 'pare' ? 0.58 : 0.62
        b.reacU = 0
        b.cote = this.R() < 0.5 ? 1 : 2
      }
    }
    if (avant < IMPACT && a.coup >= IMPACT) {
      const [ux, uz] = [dx / d, dz / d]
      if (a.issue === 'tue') {
        if (b.mort < 0) {
          this.choc('tue', b.x - ux * 0.16, b.y + 0.82, b.z - uz * 0.16, ux, uz)
          this.tomber(b, ux, uz)
        }
      } else if (joint && !ferme) this.recevoir(a, b, ux, uz)
      a.pause = 0.55 + this.R() * 0.9
      if (this.champions?.a_(a)) {
        a.pause = 0.12
        b.pause = 0.05 + this.R() * 0.2
      }
    }
    if (a.coup >= 1) {
      a.coup = -1
      a.sur = null
    }
  }
  private recevoir(a: Duelliste, b: Duelliste, ux: number, uz: number): void {
    const force = a.f.heros ? 1.7 : 1
    const droit = b.rayon > 0 && b.f.type !== 'char' ? 1 : 0
    if (a.issue === 'touche') {
      b.du = 0
      b.coup = -1
      b.sur = null
      b.reac = COMBAT.TOUCHE
      b.reacU = 0
      b.reacDur = 0.55
      const c = ecart(Math.atan2(-ux, -uz), b.lacet)
      b.cote = Math.abs(c) > 2.2 ? 3 : Math.abs(c) < 0.6 ? (a.sorte === COMBAT.REVERS ? 2 : 0) : c > 0 ? 1 : 2
      b.vx += ux * 1.5 * force * droit
      b.vz += uz * 1.5 * force * droit
      b.pause = 0.55 + this.R() * 0.5
      this.choc('touche', b.x - ux * 0.17, b.y + 0.8, b.z - uz * 0.17, ux, uz)
    } else if (a.issue === 'pare') {
      b.vx += ux * 0.7 * force * droit
      b.vz += uz * 0.7 * force * droit
      // la riposte part dans la foulée
      b.pause = this.R() < 0.65 ? 0.16 + this.R() * 0.22 : 0.6 + this.R() * 0.7
      this.choc('pare', b.x - ux * 0.36, b.y + 0.82, b.z - uz * 0.36, ux, uz)
    } else {
      b.vx += (ux * 0.9 + uz * 0.7) * droit
      b.vz += (uz * 0.9 - ux * 0.7) * droit
      b.pause = 0.2 + this.R() * 0.3
    }
  }
}
