import type { VillageCible } from '../../game/expeditions'
import { palierDe, RUINE, type Palier } from '../cite/degats'
import { deballer } from '../cite/relais'
import type { Atelier } from '../cite/commun'
import type { File12 } from '../file'
import { embraser, type Foyer } from '../flammes'
import type { Maillage } from '../maillage'
import { borne, lisse, type V3 } from '../maths'
import type { Moteur } from '../moteur'
import type { Vies } from '../vies'
import type { Piece } from './decor'
import { brule, delabrer, modeler, solidite, type Commande, type Etat, type EtatPlie } from './etats'

/*
 * ABATTRE. Un ouvrage ne passe pas de « debout » à « ruine » : il se défait par étapes, à mesure
 * que l'ŒIL le voit perdre sa vie (voir vies.ts), jamais en avance sur le fer. Puis il craque,
 * on s'en écarte, il tombe, et la poussière cache l'échange.
 */
type Quad = [number, number, number, number]
type Sorte = 'lame' | 'pointe' | 'trait' | 'pierre' | 'belier' | 'torche' | 'divin'

/** entre deux étapes, le temps de voir la précédente */
const PAS = 0.38
/** il craque et tremble avant de céder : c'est le temps de s'en écarter */
export const CRAQUE = 0.7
/** la chute elle-même, et l'instant où la poussière cache l'échange */
export const CHUTE = 2.1
const VOILE = 0.5
/** la ruine sort de la poussière : elle s'élève pendant que le reste descend */
const LEVE = 0.8
/** passé ce délai, on n'attend plus l'ouvrier : une ruine modelée à la main fera l'affaire */
const LASSE = 1.2
/** au-delà, personne n'aide : on taille soi-même, à raison de `CREDIT` ms par image */
const SEUL = 9
const CREDIT = 2.4

const PLATRE = [0.62, 0.56, 0.46]
const POUSSIERE = [0.66, 0.6, 0.5]
const CENDRE = [0.42, 0.38, 0.33]
const SCIURE = [0.5, 0.38, 0.23]
const BRAISE = [2.6, 1.1, 0.25]
const BLANC = [1, 1, 1]

export interface Prises {
  m: Moteur
  vies: Vies
  gerbe: (x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number) => void
  nuage: (x: number, y: number, z: number, r: number, h: number, n: number, c: number[]) => void
  /** des morceaux qui volent : du bois, ou de la pierre */
  ebouler: (x: number, z: number, r: number, h: number, bois: boolean, n?: number) => void
  /** un ouvrage est à terre : la carte de ce qui arrête les pas n'est plus la même autour de lui */
  tombe: (p: Piece) => void
}
interface Suivi {
  p: Piece
  /** l'ouvrage intact */
  a: Atelier
  plies: Map<Palier, EtatPlie['e']>
  prets: Map<Palier, Etat>
  montre: Palier
  /** l'état que l'on voit, null s'il est intact */
  etat: Etat | null
  /** depuis la dernière étape, et depuis qu'on attend la suivante */
  depuis: number
  attend: number
  /** secondes depuis qu'il craque, ou -1 */
  chute: number
  feu: number
  /** là où les torches sont tombées : x, y, z, âge */
  torches: Quad[]
  secousse: number
  /** depuis qu'il est à terre */
  age: number
  leve: number
}
interface Sac {
  x: number
  y: number
  z: number
  a: number
  /** qui l'emporte ; vide, il est encore à terre */
  par: string
}

export class Demolition {
  private suivis = new Map<string, Suivi>()
  private t = 0
  private ouvrier: Worker | null = null
  private attente = new Set<string>()
  private delai = 0
  /** ce que l'on taille ou déplie soi-même, un peu à chaque image */
  private etabli: [string, Generator<void, void>][] = []
  private sacs: Sac[] = []
  private zones: { x: number; z: number; r: number }[] = []

  constructor(private o: Prises, private v: VillageCible, private pieces: readonly Piece[]) {}

  /** l'ouvrage est dressé ; `tombe` : on rouvre la vue, il est déjà à terre */
  poser(p: Piece, a: Atelier, tombe: boolean): void {
    const q: Suivi = { p, a, plies: new Map(), prets: new Map(), montre: tombe ? RUINE : 0, etat: tombe ? { m: a.m, feux: [], fumees: [], foyers: [], impacts: [] } : null, depuis: 9, attend: 0, chute: -1, feu: 0, torches: [], secousse: 0, age: tombe ? 60 : 0, leve: 1 }
    this.suivis.set(p.id, q)
    this.o.m.poser(tombe ? `r-${p.id}` : `p-${p.id}`, a.m)
  }
  /** on taille d'avance tout ce qui peut tomber, à commencer par ce qui est près de la porte ; `fronts` : d'où l'on frappera chacun */
  preparer(fronts?: (p: Piece) => Commande['fronts']): void {
    const l = [...this.suivis.values()].filter((q) => q.montre !== RUINE).sort((a, b) => Math.hypot(a.p.x - 26, a.p.z) - Math.hypot(b.p.x - 26, b.p.z))
    if (!l.length || this.attente.size) return
    for (const q of l) this.attente.add(q.p.id)
    this.delai = 0
    const seul = () => {
      this.congedier()
      for (const q of l) if (this.attente.has(q.p.id)) this.etabli.push([q.p.id, this.tailler(q, fronts?.(q.p))])
      this.attente.clear()
    }
    if (typeof Worker === 'undefined') return seul()
    try {
      const w = (this.ouvrier = new Worker(new URL('./ouvrier.ts', import.meta.url), { type: 'module' }))
      this.relayer = seul
      w.onerror = seul
      w.onmessage = ({ data: { piece, n, e } }: MessageEvent<EtatPlie>) => {
        this.delai = 0
        this.suivis.get(piece)?.plies.set(n, e)
        if (n === RUINE) this.attente.delete(piece)
        if (!this.attente.size) this.congedier()
      }
      for (const q of l) w.postMessage({ village: this.v.id, piece: q.p.id, fronts: fronts?.(q.p) } satisfies Commande)
    } catch {
      seul()
    }
  }
  private relayer: (() => void) | null = null
  private congedier(): void {
    this.ouvrier?.terminate()
    this.ouvrier = null
    this.relayer = null
  }
  private *tailler(q: Suivi, fronts?: Commande['fronts']): Generator<void, void> {
    yield* delabrer(this.v, this.pieces, q.p, q.a, (n, e) => q.prets.set(n, e), fronts)
  }
  private *deplier(q: Suivi, n: Palier): Generator<void, void> {
    const e = q.plies.get(n)
    if (!e) return
    const m = yield* deballer(e.m)
    q.plies.delete(n)
    q.prets.set(n, { ...e, m })
  }
  private travailler(ms: number): void {
    const fin = performance.now() + ms
    while (this.etabli.length) {
      if (this.etabli[0][1].next().done) this.etabli.shift()
      if (performance.now() >= fin) return
    }
  }

  /** l'état montré : 0 intact, 4 à terre */
  palier(id: string): Palier {
    return this.suivis.get(id)?.montre ?? 0
  }
  /** il tient, et rien ne l'a encore touché */
  intact(id: string): Atelier | null {
    const q = this.suivis.get(id)
    return q && !q.montre && q.chute < 0 ? q.a : null
  }
  /** tout ce qui arrête un corps, chaque ouvrage tel qu'on le voit ; debout et abîmé, il arrête comme intact */
  murs(): Maillage[] {
    return [...this.suivis.values()].map((q) => (q.montre === RUINE && q.etat ? q.etat.m : q.a.m))
  }
  /** les abords à fuir : ce qui craque et ce qui tombe */
  dangers(): readonly { x: number; z: number; r: number }[] {
    return this.zones
  }

  /** un coup porte sous nos yeux, au point (x, y, z) ; rend l'ouvrage qui l'a reçu, sous le nom que lui donne sa vie */
  impact(sur: string, x: number, y: number, z: number, sorte: Sorte): string | null {
    const q = this.suivis.get(sur.replace(/^bat:/, '')) ?? this.proche(x, z)
    if (sur.startsWith('pan:') || !q) return null
    const id = `bat:${q.p.id}`
    if (q.montre === RUINE) return id
    const { gerbe, ebouler } = this.o
    const dur = solidite(q.p.id) === 3
    if (sorte === 'torche') {
      gerbe(x, y, z, 7, BRAISE, -1, 0.05, 1.6)
      // la même torche au même endroit nourrit le feu, elle n'en allume pas un second
      const d = q.torches.find((e) => Math.hypot(e[0] - x, e[1] - y, e[2] - z) < 0.9)
      if (d) d[3] += 2
      else if (q.torches.length < 4) q.torches.push([x, y, z, 0])
      return id
    }
    const fort = sorte === 'belier' || sorte === 'pierre' || sorte === 'divin'
    // la matière saute, sa poussière reste un instant dans l'air
    gerbe(x, y, z, fort ? 6 : 2, dur ? PLATRE : SCIURE, 1, fort ? 0.5 : 0.16, fort ? 1.6 : 0.7)
    ebouler(x, z, 0.12, Math.max(0.15, y - 0.4), !dur, fort ? 7 : 2)
    q.secousse = Math.max(q.secousse, fort ? 1 : 0.35)
    return id
  }
  private proche(x: number, z: number): Suivi | undefined {
    let [mieux, d]: [Suivi | undefined, number] = [undefined, 3]
    for (const q of this.suivis.values()) {
      const e = Math.hypot(q.p.x - x, q.p.z - z) - q.p.r
      if (e < d && q.montre !== RUINE) [mieux, d] = [q, e]
    }
    return mieux
  }

  /** met chaque ouvrage au point où l'œil en est ; `muet` : on ouvre la vue, rien ne vole */
  accorder(dt: number, muet = false): void {
    this.t += dt
    if (this.attente.size && (this.delai += dt) > SEUL) this.relayer?.()
    this.zones.length = 0
    for (const q of this.suivis.values()) {
      const { p } = q
      q.depuis += dt
      if (q.montre === RUINE && q.chute < 0) {
        q.age += dt
        this.bruler(q, dt)
        continue
      }
      const vue = this.o.vies.vue(`bat:${p.id}`)
      const vise: Palier = vue < 1e-3 ? RUINE : palierDe(vue)
      if (q.chute >= 0) {
        this.zones.push({ x: p.x, z: p.z, r: p.r + 2.2 })
        this.tomber(q, dt)
      } else if (vise > q.montre) {
        const n = (q.montre + 1) as Palier
        q.attend += dt
        const las = vise === RUINE && q.attend > LASSE
        if (n === RUINE || las) {
          if (q.prets.has(RUINE) || las) this.craquer(q)
        } else if (q.prets.has(n) && (muet || q.depuis > PAS)) this.montrer(q, n, muet)
      }
      this.bruler(q, dt)
      this.trembler(q, dt)
      // l'état suivant se déplie dès qu'on touche au précédent ; ce qui a servi s'oublie
      if (q.plies.size && !this.etabli.length)
        for (const n of [q.montre + 1, ...(q.montre >= 2 || vise === RUINE ? [RUINE] : [])] as Palier[]) if (q.plies.has(n) && (vue < 1 || n === 1)) this.etabli.push([p.id, this.deplier(q, n)])
    }
    this.travailler(muet ? 6 : CREDIT)
  }

  private montrer(q: Suivi, n: Palier, muet: boolean): void {
    const { m, gerbe, ebouler, nuage } = this.o
    const { p } = q
    const e = q.prets.get(n)!
    q.montre = n
    q.etat = e
    q.depuis = q.attend = 0
    q.prets.delete(n)
    m.poser(`p-${p.id}`, e.m)
    if (muet) return
    q.secousse = 0.8
    const dur = solidite(p.id) === 3
    // seules les plaies neuves, ou qui s'élargissent, crachent
    for (const [x, y, z, r] of e.impacts.slice(0, 6)) {
      gerbe(x, y, z, 3 + n, dur ? PLATRE : SCIURE, 1, 0.4 + r * 0.35, 1.2)
      ebouler(x, z, 0.3 + r * 0.4, Math.max(0.6, y), !dur, 4 + n * 2)
      if (n >= 2) gerbe(x, y, z, 6, BRAISE, -1, 0.05, 2.2)
    }
    nuage(p.x, 0, p.z, p.r * 0.8, p.h * 0.5, 3 + n * 2, dur ? POUSSIERE : CENDRE)
  }
  /** un coup, un craquement : l'ouvrage entier tressaille, de quelques centimètres */
  private trembler(q: Suivi, dt: number): void {
    const o = this.o.m.objet(`p-${q.p.id}`)
    if (!o) return
    q.secousse = Math.max(0, q.secousse - dt * 3.2)
    o.montee = q.secousse > 0.01 ? 1 - Math.abs(Math.sin(this.t * 46)) * q.secousse * Math.min(0.012, 0.05 / q.p.h) : 1
  }
  /** plus rien ne le tient : il craque, la poussière coule des plaies, et l'on recule */
  private craquer(q: Suivi): void {
    q.chute = 0
    q.secousse = 1
    for (const n of [1, 2, 3] as Palier[]) q.prets.delete(n), q.plies.delete(n)
  }
  private tomber(q: Suivi, dt: number): void {
    const { m, gerbe, nuage, ebouler } = this.o
    const { p } = q
    const avant = q.chute - CRAQUE
    q.chute += dt
    const u = q.chute - CRAQUE
    const dur = solidite(p.id) === 3
    const passe = (s: number) => avant < s && u >= s
    if (u < 0) {
      q.secousse = 0.5 + (q.chute / CRAQUE) * 0.7
      if (Math.floor((avant + 9) * 9) !== Math.floor((u + 9) * 9)) {
        const [x, y, z] = q.etat?.impacts[Math.floor(this.t * 9) % Math.max(1, q.etat.impacts.length)] ?? [p.x, p.h * 0.5, p.z]
        gerbe(x, y, z, 3, dur ? PLATRE : SCIURE, 1, 0.5, 0.6)
        ebouler(x, z, 0.4, Math.max(0.6, y), !dur, 2)
      }
      return
    }
    const o = m.objet(`p-${p.id}`)
    if (o) o.chute = u + 0.001
    const c = dur ? POUSSIERE : CENDRE
    if (passe(0)) {
      ebouler(p.x, p.z, p.r * 0.8, p.h, !dur)
      nuage(p.x, 0, p.z, p.r * 0.7, p.h * 0.8, 10, c)
    }
    // le gros de la poussière part quand la masse touche terre
    if (passe(0.3)) nuage(p.x, 0, p.z, p.r * 0.9, p.h * 0.5, Math.round(12 + p.r * 3), c)
    if (passe(0.75)) nuage(p.x, 0, p.z, p.r * 1.1, p.h * 0.25, Math.round(8 + p.r * 2), c)
    if (passe(0.4) && brule(p.id) > 0.5) gerbe(p.x, 0.8, p.z, 22, BRAISE, -1, 0.06, 3.4)
    if (passe(VOILE)) {
      let e = q.prets.get(RUINE)
      if (!e) {
        const a = modeler(p, true)
        e = { m: a.m, feux: [], fumees: [], foyers: a.feux.map(([x, y, z]): Quad => [x, y - 0.3, z, 0.6]), impacts: [] }
      }
      q.etat = e
      q.montre = RUINE
      q.leve = 0
      q.age = 0
      q.torches = []
      q.plies.clear()
      q.prets.clear()
      m.poser(`r-${p.id}`, e.m)
      if (p.r >= 1.5) this.deposer(p)
    }
    if (q.leve < 1) {
      q.leve = Math.min(1, q.leve + dt / LEVE)
      const r = m.objet(`r-${p.id}`)
      if (r) r.montee = 0.12 + 0.88 * lisse(0, 1, q.leve)
    }
    // on n'y marche qu'une fois la masse à terre
    if (passe(VOILE + LEVE)) this.o.tombe(p)
    if (u >= CHUTE) {
      m.poser(`p-${p.id}`, null)
      q.chute = -1
    }
  }

  /** le feu naît sous la torche, gagne avec les plaies, dévore la paille plus vite que la pierre, puis meurt sur les ruines */
  private bruler(q: Suivi, dt: number): void {
    const b = brule(q.p.id)
    const mise = Math.min(1, q.torches.length * 0.4)
    const veut = q.montre === RUINE ? b * 0.8 * lisse(45, 8, q.age) : q.montre === 3 ? Math.max(b, mise) : q.montre === 2 ? Math.max(b * 0.6, mise * 0.8) : q.montre ? mise * 0.4 : 0
    q.feu += (veut - q.feu) * (1 - Math.exp(-dt / (veut > q.feu ? 1.8 : 6)))
    for (const e of q.torches) e[3] += dt
  }

  private *foyers(): Generator<[Suivi, readonly Foyer[], number]> {
    for (const q of this.suivis.values()) {
      if (q.torches.length) yield [q, q.torches.map(([x, y, z, a]): Quad => [x, y, z, 0.28 + 0.5 * borne(a / 7, 0, 1)]), 1]
      if (q.etat && q.feu > 0.04 && (q.chute < CRAQUE || q.leve > 0.7)) yield [q, q.etat.foyers, q.feu]
    }
  }
  /** les flammes, une par foyer */
  image(brasier: File12): void {
    for (const [, l, feu] of this.foyers()) embraser(brasier, l, feu, this.t)
  }
  /** foyers qui éclairent et panaches qui montent, dans l'état où on les voit */
  eclairer(lumieres: Quad[], fumees: Quad[]): void {
    for (const q of this.suivis.values()) {
      const d = q.etat ?? q.a
      lumieres.push(...d.feux)
      fumees.push(...d.fumees)
    }
    for (const [, l, feu] of this.foyers()) for (const [x, y, z, h] of l) lumieres.push([x, y + h * 0.5, z, (1.4 + h * 1.5) * feu])
    // les trois plus grands feux se voient de toute la plaine ; les autres fument à leur mesure
    const grands = [...this.suivis.values()].filter((q) => q.feu > 0.45 && q.montre >= 2).sort((a, b) => b.feu * b.p.r - a.feu * a.p.r).slice(0, 3)
    for (const q of this.suivis.values()) {
      const f = q.etat?.foyers[0]
      if (f && q.feu > 0.12) fumees.push([f[0], f[1] + f[3] * 0.7, f[2], grands.includes(q) ? 4.5 : 2.01 + q.feu * 0.6])
      else if (q.torches.length) fumees.push([q.torches[0][0], q.torches[0][1] + 0.5, q.torches[0][2], 1.2])
      // une ruine fume encore longtemps après les flammes
      else if (f && q.montre === RUINE && q.age < 240) fumees.push([f[0], f[1] + 0.4, f[2], 0.7])
    }
  }

  // ── ce que l'on emporte ──
  private deposer(p: Piece): void {
    const nb = p.r > 3 ? 3 : 2
    for (let i = 0; i < nb && this.sacs.length < 12; i++) {
      const a = Math.atan2(-p.z, 26 - p.x) + (i - (nb - 1) / 2) * 0.75
      this.sacs.push({ x: p.x + Math.cos(a) * (p.r + 0.7), y: 0, z: p.z + Math.sin(a) * (p.r + 0.7), a: a * 3, par: '' })
    }
  }
  /** les sacs : à terre, puis, la place prise, sur l'épaule de qui passe à côté */
  piller(sac: File12, gens: ReadonlyMap<string, { p: V3 }>, prise: boolean, dt: number): void {
    for (const s of this.sacs) {
      if (prise && !s.par) {
        let d = 1.7
        for (const [id, g] of gens) {
          const e = Math.hypot(g.p[0] - s.x, g.p[2] - s.z)
          if (e < d && !this.sacs.some((q) => q.par === id)) [s.par, d] = [id, e]
        }
      }
      const g = s.par ? gens.get(s.par) : undefined
      if (s.par && !g) continue
      if (g) {
        // il le hisse, puis le porte
        s.x = g.p[0]
        s.z = g.p[2]
        s.y = Math.min(g.p[1] + 1.3, s.y + dt * 2.2)
      }
      sac.mettre(s.x, s.y, s.z, s.a, BLANC, 1)
    }
  }
  detruire(): void {
    this.congedier()
  }
}
