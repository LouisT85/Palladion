import { BUILDING_IDS, BUILDINGS, SECTEURS } from '../game/data'
import { HEROS } from '../game/heros'
import type { useGame } from '../game/store'
import type { BattleState, BuildingId, HeroId } from '../game/types'
import type { Enceinte } from './cite/murs'
import { PAS, type Maillage } from './maillage'
import { borne, lisse, mix, type V3 } from './maths'
import { LIEUX, R_MUR, versMonde } from './terrain'

type Etat = ReturnType<typeof useGame.getState>

/*
 * ═══════════════════════════ CE QUI DÉPASSE ═══════════════════════════
 * Le dessus de chaque édifice, relevé au carreau d'une unité. Il sert à tenir la
 * caméra hors des toits et à choisir le côté d'où l'on voit. Un domaine qui
 * change ne fait relire que lui.
 */
interface Toits {
  x0: number
  z0: number
  nx: number
  nz: number
  h: Float32Array
}
export class Relief {
  private toits = new Map<string, Toits>()
  /** x, z, pied de la ramure, faîte, rayon */
  private arbres: number[] = []
  mur: Pick<Enceinte, 'h' | 'guets'> | null = null

  poser(cle: string, m: Maillage | null): void {
    if (!m?.n) return void this.toits.delete(cle)
    const o = m.tampon()
    const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
    const p = PAS / 4
    let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9]
    for (let i = 0; i < m.n; i++) {
      x0 = Math.min(x0, f[i * p])
      x1 = Math.max(x1, f[i * p])
      z0 = Math.min(z0, f[i * p + 2])
      z1 = Math.max(z1, f[i * p + 2])
    }
    x0 = Math.floor(x0)
    z0 = Math.floor(z0)
    const nx = Math.ceil(x1) - x0 + 1
    const nz = Math.ceil(z1) - z0 + 1
    const h = new Float32Array(nx * nz).fill(-9)
    for (let t = 0; t < m.idx.length; t += 3) {
      const [a, b, c] = [m.idx[t] * p, m.idx[t + 1] * p, m.idx[t + 2] * p]
      const y = Math.max(f[a + 1], f[b + 1], f[c + 1])
      const i1 = Math.floor(Math.max(f[a], f[b], f[c]) - x0)
      const j1 = Math.floor(Math.max(f[a + 2], f[b + 2], f[c + 2]) - z0)
      for (let j = Math.floor(Math.min(f[a + 2], f[b + 2], f[c + 2]) - z0); j <= j1; j++)
        for (let i = Math.floor(Math.min(f[a], f[b], f[c]) - x0); i <= i1; i++) if (h[j * nx + i] < y) h[j * nx + i] = y
    }
    this.toits.set(cle, { x0, z0, nx, nz, h })
  }
  /** les plantes, telles que `semer` les a rangées : douze nombres chacune */
  planter(semis: Record<string, ArrayLike<number>>): void {
    const TAILLE: Record<string, [number, number, number]> = { cypres: [0.4, 6.4, 0.9], olivier: [1, 3.6, 1.8], chene: [1.2, 5, 2.3], pin: [1.4, 6.4, 1.7], parasol: [3, 6, 2.6], figuier: [0.8, 3.2, 1.7], grenadier: [0.8, 3, 1.5] }
    this.arbres = []
    for (const [e, [bas, haut, r]] of Object.entries(TAILLE)) {
      const v = semis[e] ?? []
      for (let i = 0; i < v.length; i += 12) if (Math.hypot(v[i], v[i + 2]) < 100) this.arbres.push(v[i], v[i + 2], v[i + 1] + bas * v[i + 7], v[i + 1] + haut * v[i + 7], r * v[i + 7])
    }
  }
  /** le point le plus haut de ce qui est bâti ici, ou -9 */
  haut(x: number, z: number): number {
    let y = -9
    for (const t of this.toits.values()) {
      const i = Math.floor(x - t.x0)
      const j = Math.floor(z - t.z0)
      if (i >= 0 && j >= 0 && i < t.nx && j < t.nz) y = Math.max(y, t.h[j * t.nx + i])
    }
    if (this.mur) {
      const r = Math.hypot(x, z)
      const v = r - R_MUR
      if (Math.abs(v) < 4) {
        const a = Math.atan2(z, x)
        if (Math.abs(v) < 2) y = Math.max(y, this.mur.h + 1.2)
        for (const g of this.mur.guets) if (Math.abs(Math.sin(a - g.a) * r) < g.w / 2 + 0.5 && Math.cos(a - g.a) > 0 && Math.abs(v - g.vc) < g.w / 2 + 0.5) y = Math.max(y, (g.toit ?? g.y) + 2.2)
      }
    }
    return y
  }
  /** le même, avec ce qui se trouve tout autour */
  autour(x: number, z: number, r: number): number {
    let y = this.haut(x, z)
    for (let i = 0; i < 8; i++) y = Math.max(y, this.haut(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r))
    return y
  }
  /** faîte de l'arbre dans lequel se trouve ce point, ou -9 */
  ramure(x: number, y: number, z: number, marge = 0.6): number {
    const A = this.arbres
    let h = -9
    for (let i = 0; i < A.length; i += 5) {
      const dx = A[i] - x
      const dz = A[i + 1] - z
      const r = A[i + 4] + marge
      if (dx * dx + dz * dz < r * r && y > A[i + 2] - marge && y < A[i + 3] + marge) h = Math.max(h, A[i + 3])
    }
    return h
  }
  /** part du regard arrêtée entre le sujet et l'œil : 0, la vue est franche */
  gene(c: V3, o: V3): number {
    const l = Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2])
    const n = Math.max(6, Math.min(26, Math.ceil(l / 1.3)))
    let g = 0
    for (let i = 2; i <= n; i++) {
      const u = i / n
      const [x, y, z] = [mix(c[0], o[0], u), mix(c[1], o[1], u), mix(c[2], o[2], u)]
      if (this.haut(x, z) > y) g += 1
      else if (this.ramure(x, y, z, 0.2) > -9) g += 0.9
    }
    return g / n
  }
  /** ce qui, tout près de l'œil, mangerait un côté de l'image */
  bords(c: V3, o: V3): number {
    const a = Math.atan2(c[0] - o[0], c[2] - o[2])
    const p = (c[1] - o[1]) / (Math.hypot(c[0] - o[0], c[2] - o[2]) || 1)
    let g = 0
    for (const e of [-0.42, -0.2, 0.2, 0.42])
      for (const d of [2.5, 5, 8]) {
        const [x, y, z] = [o[0] + Math.sin(a + e) * d, o[1] + p * d, o[2] + Math.cos(a + e) * d]
        if (this.haut(x, z) > y || this.ramure(x, y, z, 0.3) > -9) g++
      }
    return g / 12
  }
  /** parmi plusieurs directions, celle d'où l'on voit le mieux sans trop tourner */
  degager(c: V3, p: Prise, fond?: V3, bas = false): Prise {
    let mieux = p
    let note = Infinity
    for (const site of [p.site, p.site + 0.22, p.site + 0.45])
      for (let k = 0; k < 12; k++) {
        const e = ((k + 1) >> 1) * (k % 2 ? 1 : -1) * (fond ? 0.2 : 0.5236)
        const q = { ...p, site, lacet: p.lacet + e }
        const o = oeilDe(c, q)
        let v = this.gene(c, o) * 6 + (fond ? this.gene(fond, o) * 6 : 0) + Math.abs(e) * (bas ? 0.25 : 0.5) + (site - p.site) * (bas ? 5 : 1.6)
        if (v < note) v += this.bords(c, o) * (fond ? 5 : 3)
        if (v < note - 1e-6) {
          note = v
          mieux = q
        }
      }
    return mieux
  }
}
export interface Prise {
  lacet: number
  site: number
  dist: number
}
export const oeilDe = (c: V3, p: Prise): V3 => [c[0] + Math.sin(p.lacet) * Math.cos(p.site) * p.dist, c[1] + Math.sin(p.site) * p.dist, c[2] + Math.cos(p.lacet) * Math.cos(p.site) * p.dist]

/*
 * ═══════════════════════════ TROUVER SON CHEMIN ═══════════════════════════
 * On se répand depuis la place comme le ferait un promeneur, marche après
 * marche : ce qu'on atteint est ouvert, à la hauteur où l'on y est arrivé. Le
 * relevé et la recherche se font par tranches, l'image n'attend jamais.
 */
const C = 0.5
const DEMI = 62
const N = Math.round((DEMI * 2) / C)
const VOISINS = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]

/** où poser le pied en venant de cette hauteur, ou null ; `large` : on y tient à l'aise ; `marge` : sans compter sur ce qu'on vient de gravir */
export type Pied = (x: number, z: number, depuis: number, marge?: number) => { y: number; large: boolean } | null
export type Trace = [number, number][]

export class Itineraire {
  private etat = new Uint8Array(N * N) // 0 inconnu, 1 plein, 2 étroit, 3 large
  private haut = new Float32Array(N * N)
  private file = new Int32Array(N * N)
  private tete = 0
  private queue = 0
  private g = new Float32Array(N * N)
  private f = new Float32Array(N * N)
  private de = new Int32Array(N * N)
  private marque = new Int32Array(N * N)
  private clos = new Int32Array(N * N)
  private tours = 0
  private tas: number[] = []
  private quete: { a: number; b: number; bx: number; bz: number; ferme: boolean; suite: (t: Trace | null) => void } | null = null
  private attente: (() => void) | null = null

  constructor(private pied: Pied, depart: [number, number] = [22, 0]) {
    for (let r = 0; r < 14 && !this.queue; r++)
      for (let i = 0; i < 12 && !this.queue; i++) this.ouvrir(Itineraire.case(depart[0] + Math.cos(i * 0.52) * r, depart[1] + Math.sin(i * 0.52) * r), 0)
  }
  static case(x: number, z: number): number {
    const i = Math.floor((x + DEMI) / C)
    const j = Math.floor((z + DEMI) / C)
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
  }
  private static xDe = (k: number) => ((k % N) + 0.5) * C - DEMI
  private static zDe = (k: number) => (Math.floor(k / N) + 0.5) * C - DEMI
  private ouvrir(k: number, depuis: number): void {
    if (k < 0 || this.etat[k] > 1) return
    const p = this.pied(Itineraire.xDe(k), Itineraire.zDe(k), depuis)
    // on ne descend pas là d'où l'on ne saurait remonter
    if (!p || Math.abs(p.y - depuis) > 0.62) return void (this.etat[k] = 1)
    this.etat[k] = p.large ? 3 : 2
    this.haut[k] = p.y
    this.file[this.queue++] = k
  }
  get releve(): boolean {
    return this.tete >= this.queue
  }
  /** avance le relevé puis la recherche en cours, sans dépasser ce temps */
  avancer(ms: number): void {
    const fin = performance.now() + ms
    while (this.tete < this.queue) {
      for (let q = 0; q < 24 && this.tete < this.queue; q++) {
        const k = this.file[this.tete++]
        const i = k % N
        if (i < N - 1) this.ouvrir(k + 1, this.haut[k])
        if (i > 0) this.ouvrir(k - 1, this.haut[k])
        if (k + N < N * N) this.ouvrir(k + N, this.haut[k])
        if (k >= N) this.ouvrir(k - N, this.haut[k])
      }
      if (performance.now() > fin) return
    }
    if (this.attente) {
      this.attente()
      this.attente = null
    }
    while (this.quete) {
      if (this.fouiller(300)) return
      if (performance.now() > fin) return
    }
  }
  /** porte close : ce qui passe sous la voûte ne compte plus */
  private ouverte(k: number, ferme: boolean): boolean {
    if (this.etat[k] < 2) return false
    if (!ferme) return true
    const x = Itineraire.xDe(k)
    return x < R_MUR - 1 || x > R_MUR + 2 || Math.abs(Itineraire.zDe(k)) > 1.6
  }
  /** la case praticable la plus proche */
  private pres(x: number, z: number, ferme: boolean, max = 30): number {
    x = borne(x, 0.3 - DEMI, DEMI - 0.3)
    z = borne(z, 0.3 - DEMI, DEMI - 0.3)
    const k0 = Itineraire.case(x, z)
    if (this.ouverte(k0, ferme)) return k0
    let mieux = -1
    let d = Infinity
    for (let r = 1; r <= max && mieux < 0; r++)
      for (let u = -r; u <= r; u++)
        for (const [i, j] of [[u, -r], [u, r], [-r, u], [r, u]]) {
          const k = Itineraire.case(x + i * C, z + j * C)
          const e = i * i + j * j
          if (k >= 0 && e < d && this.ouverte(k, ferme)) {
            d = e
            mieux = k
          }
        }
    return mieux
  }
  /** cherche par où passer ; `suite` reçoit les angles à tourner, ou null s'il n'y a pas de chemin */
  chercher(ax: number, az: number, bx: number, bz: number, ferme: boolean, suite: (t: Trace | null) => void): void {
    this.quete = null
    this.attente = () => {
      const a = this.pres(ax, az, ferme)
      const b = this.pres(bx, bz, ferme)
      if (a < 0 || b < 0) return suite(null)
      this.tours++
      this.tas.length = 0
      this.g[a] = 0
      this.f[a] = 0
      this.de[a] = -1
      this.marque[a] = this.tours
      this.pousser(a)
      this.quete = { a, b, bx, bz, ferme, suite }
    }
  }
  /** le point lui-même si l'on y tient, sinon le bord praticable le plus proche */
  sortie(x: number, z: number): [number, number] {
    const k = Itineraire.case(x, z)
    if (k < 0 || !this.releve || this.etat[k] === 3) return [x, z]
    const p = this.pres(x, z, false)
    return p < 0 ? [x, z] : [Itineraire.xDe(p), Itineraire.zDe(p)]
  }
  oublier(): void {
    this.quete = this.attente = null
  }
  /** rend vrai quand la recherche est finie */
  private fouiller(pas: number): boolean {
    const { b, ferme, suite } = this.quete!
    const bi = b % N
    const bj = Math.floor(b / N)
    while (pas-- > 0) {
      if (!this.tas.length) {
        this.quete = null
        suite(null)
        return true
      }
      const k = this.tirer()
      if (this.clos[k] === this.tours) continue
      this.clos[k] = this.tours
      if (k === b) {
        const t = this.tendre(this.quete!)
        this.quete = null
        suite(t)
        return true
      }
      const i = k % N
      for (let v = 0; v < 8; v++) {
        const q = k + VOISINS[v]
        if (q < 0 || q >= N * N || Math.abs((q % N) - i) > 1 || !this.ouverte(q, ferme) || Math.abs(this.haut[q] - this.haut[k]) > 0.62) continue
        // pas de diagonale entre deux coins
        if (v > 3) {
          const di = (q % N) - i
          if (!this.ouverte(k + di, ferme) || !this.ouverte(q - di, ferme)) continue
        }
        // entre deux cases étroites, rien ne dit que l'on passe : on regarde en chemin
        if (this.etat[q] === 2 || this.etat[k] === 2) {
          const [x0, z0, x1, z1] = [Itineraire.xDe(k), Itineraire.zDe(k), Itineraire.xDe(q), Itineraire.zDe(q)]
          let y: number | undefined = this.haut[k]
          for (const u of [0.25, 0.5, 0.75, 1]) if (y !== undefined) y = this.pied(mix(x0, x1, u), mix(z0, z1, u), y, 0.04)?.y
          if (y === undefined) continue
        }
        const g = this.g[k] + (v > 3 ? 1.414 : 1) * (this.etat[q] === 2 ? 3 : 1)
        if (this.marque[q] === this.tours && this.g[q] <= g) continue
        this.marque[q] = this.tours
        this.g[q] = g
        this.de[q] = k
        const [dx, dz] = [Math.abs((q % N) - bi), Math.abs(Math.floor(q / N) - bj)]
        this.f[q] = g + 1.12 * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz))
        this.pousser(q)
      }
    }
    return false
  }
  /** va-t-on tout droit, à l'aise, de l'un à l'autre ? */
  private voit(x0: number, z0: number, x1: number, z1: number, ferme: boolean): boolean {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2)
    let y = NaN
    for (let i = 1; i <= n; i++) {
      const k = Itineraire.case(mix(x0, x1, i / n), mix(z0, z1, i / n))
      if (k < 0 || this.etat[k] !== 3 || !this.ouverte(k, ferme) || Math.abs(this.haut[k] - y) > 0.62) return false
      y = this.haut[k]
    }
    return true
  }
  /** la corde tendue : on ne garde que les angles */
  private tendre({ b, bx, bz, ferme }: NonNullable<Itineraire['quete']>): Trace {
    const c: Trace = []
    for (let k = b; k >= 0; k = this.de[k]) c.push([Itineraire.xDe(k), Itineraire.zDe(k)])
    c.reverse()
    if (Itineraire.case(bx, bz) === b) c[c.length - 1] = [bx, bz]
    const r: Trace = []
    let [x, z] = c[0]
    for (let i = 1; i < c.length; ) {
      let j = i
      while (j + 1 < c.length && this.voit(x, z, ...c[j + 1], ferme)) j++
      ;[x, z] = c[j]
      r.push(c[j])
      i = j + 1
    }
    return r.length ? r : [c[c.length - 1]]
  }
  private pousser(k: number): void {
    const T = this.tas
    let i = T.push(k) - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.f[T[p]] <= this.f[T[i]]) break
      ;[T[p], T[i]] = [T[i], T[p]]
      i = p
    }
  }
  private tirer(): number {
    const T = this.tas
    const r = T[0]
    const d = T.pop()!
    if (T.length) {
      T[0] = d
      for (let i = 0; ; ) {
        let m = i
        for (let e = 2 * i + 1; e < 2 * i + 3; e++) if (e < T.length && this.f[T[e]] < this.f[T[m]]) m = e
        if (m === i) break
        ;[T[m], T[i]] = [T[i], T[m]]
        i = m
      }
    }
    return r
  }
}

/*
 * ═══════════════════════════ SE RENDRE À ═══════════════════════════
 */
export interface Destination {
  id: string
  nom: string
  x: number
  z: number
  /** sur le chemin de ronde */
  ronde?: boolean
  /** vers quoi l'on se tourne en arrivant */
  vers?: [number, number]
}
const SEUIL: Partial<Record<BuildingId, string>> = { agora: 'L’agora', temple: 'Le temple', forge: 'La forge', caserne: 'La caserne', maisons: 'Les habitations', redoute: 'La redoute', ferme: 'La ferme', scierie: 'Les bûcherons', carriere: 'La carrière', port: 'Le port' }

/** devant un domaine, bâti ou non, tourné vers lui ; `recul` laisse voir l'ouvrage entier */
export function devant(b: BuildingId, recul = 0): Destination {
  const q = LIEUX[b]
  if (b === 'remparts') return { id: 'porte', nom: 'La porte', x: R_MUR - 5 - recul, z: 0, vers: [R_MUR, 0] }
  const r = (b === 'agora' ? 7 : q.r * 0.9 + 1) + recul
  // la ferme et le port se prennent par la route, pas à travers champs ni par la mer
  const [x, z] = b === 'ferme' ? [-15.5, 42] : b === 'port' ? [-29, 43] : [q.x + Math.sin(q.lacet) * r, q.z + Math.cos(q.lacet) * r]
  return { id: b, nom: SEUIL[b]!, x, z, vers: [q.x, q.z] }
}

export function destinations(s: Etat): Destination[] {
  const l: Destination[] = []
  for (const b of Object.keys(SEUIL) as BuildingId[]) {
    if (s.buildings[b].level === 0) continue
    l.push(devant(b))
  }
  if (s.buildings.remparts.level > 0) {
    l.push(devant('remparts'))
    l.push({ id: 'ronde', nom: 'Le rempart', x: Math.cos(0.42) * R_MUR, z: Math.sin(0.42) * R_MUR, ronde: true, vers: [Math.cos(0.42) * 60, Math.sin(0.42) * 60] })
  }
  return l
}
/** le poste d'où le chef voit un front : le rempart tant qu'il tient, la cour ensuite */
export function posteDe(b: BattleState, i: number, mure: boolean): Destination {
  const q = b.secteurs[i]
  const a = q.angle
  if (!mure || q.breche) return { id: `front${i}`, nom: q.nom, x: Math.cos(a) * (R_MUR - 13), z: Math.sin(a) * (R_MUR - 13), vers: [Math.cos(a) * R_MUR, Math.sin(a) * R_MUR] }
  // pas au droit des coups : si le pan tombe, le chef est à côté
  const c = a + (Math.sin(a) > 0.5 ? -1 : 1) * 0.3
  return { id: `front${i}`, nom: q.nom, x: Math.cos(c) * R_MUR, z: Math.sin(c) * R_MUR, ronde: true, vers: [Math.cos(a) * (R_MUR + 9), Math.sin(a) * (R_MUR + 9)] }
}

/*
 * ═══════════════════════════ LES POINTS DE VUE ═══════════════════════════
 */
export interface Vue {
  id: string
  nom: string
  genre: 'ensemble' | 'front' | 'belier' | 'champion' | 'heros' | 'soldat'
  /** rang du front, ou identifiant du combattant */
  cle?: string
}
const court = (nom: string) => nom.replace(/^Mur du /, '').replace(/^Porte de l’est$/, 'porte').replace(/^./, (c) => c.toUpperCase())

export function vuesDe(b: BattleState): Vue[] {
  const l: Vue[] = [{ id: 'ensemble', nom: 'Ensemble', genre: 'ensemble' }]
  b.secteurs.forEach((q, i) => l.push({ id: `front${i}`, nom: court(q.nom), genre: 'front', cle: `${i}` }))
  const debout = (f: BattleState['fighters'][number]) => f.etat !== 'mort' && f.etat !== 'fuite'
  const belier = b.fighters.find((f) => f.type === 'belier' && debout(f))
  if (belier) l.push({ id: 'belier', nom: 'Bélier', genre: 'belier', cle: belier.id })
  const ch = b.champion && !b.champion.abattu ? b.fighters.find((f) => f.id === b.champion!.fighterId && debout(f)) : undefined
  if (ch) l.push({ id: 'champion', nom: b.champion!.nom, genre: 'champion', cle: ch.id })
  for (const f of b.fighters) if (f.heros && f.camp === 'defense' && debout(f)) l.push({ id: `h-${f.heros}`, nom: HEROS[f.heros].nom, genre: 'heros', cle: f.id })
  if (b.fighters.some((f) => f.camp === 'defense' && !f.heros && debout(f))) l.push({ id: 'soldat', nom: 'Un soldat', genre: 'soldat' })
  return l
}

/** ce que la bataille dessine vraiment, plus juste que la position du moteur */
export type Ou = (id: string) => V3 | null

interface Moment {
  vue: Vue
  p?: V3
  dist?: number
  dit: string
  rang: number
  duree: number
}

/**
 * LE CADREUR. Il tient un sujet, ou, laissé à lui-même, va de moment fort en
 * moment fort. Il ne pousse jamais la main du joueur : au premier geste, il lâche.
 */
export class Cadreur {
  /** le sujet choisi ; null : la caméra est au joueur */
  vue: Vue | null = null
  /** passe-t-il seul d'un sujet à l'autre ? */
  seul = false
  /** ce qu'il est en train de montrer, en toutes lettres */
  dit = ''
  private prise: Prise = { lacet: 0, site: 0.4, dist: 40 }
  private c: V3 = [0, 1, 0]
  private neuf = true
  private depuis = 0
  private cache = 0
  private examen = 0
  private moment: Moment | null = null
  private file: Moment[] = []
  private vus = new Set<string>()
  private avant: { breches: boolean[]; lancee: boolean; abattu: boolean; ruines: string; belier: boolean; debut: number } | null = null
  private soldat = ''
  /** le combattant autour duquel on se bat le plus */
  private foyer = ''
  private tri = 0
  private tours = 0

  constructor(private relief: Relief) {}

  choisir(v: Vue): void {
    this.vue = v
    this.seul = false
    this.moment = null
    this.dit = ''
    this.neuf = true
    this.soldat = ''
  }
  suivre(): void {
    this.seul = true
    this.moment = null
    this.depuis = 99
    this.vue ??= { id: 'ensemble', nom: 'Ensemble', genre: 'ensemble' }
  }
  lacher(): void {
    this.vue = this.moment = null
    this.seul = false
    this.dit = ''
  }

  /** note ce qui vient d'arriver, même quand on ne filme pas */
  veiller(s: Etat): void {
    const b = s.battle
    if (!b) {
      this.avant = null
      this.file.length = 0
      this.vus.clear()
      return
    }
    const ruines = BUILDING_IDS.filter((k) => s.buildings[k].ruine)
    const belier = b.fighters.some((f) => f.type === 'belier' && f.etat === 'siege')
    const n = { breches: b.secteurs.map((q) => q.breche), lancee: !!b.champion?.lancee, abattu: !!b.champion?.abattu, ruines: ruines.join(), belier, debut: b.startedAt }
    const a = this.avant?.debut === b.startedAt ? this.avant : null
    this.avant = n
    if (!a) {
      this.file.length = 0
      this.vus = new Set(b.effects.map((e) => e.id))
      return
    }
    const vues = vuesDe(b)
    // un dieu frappe en plusieurs points : c'est un seul moment
    const noter = (m: Moment) => m.dit !== this.moment?.dit && !this.file.some((q) => q.dit === m.dit) && this.file.push(m)
    b.secteurs.forEach((q, i) => {
      const vue = vues[1 + i]
      if (q.breche && !a.breches[i]) noter({ vue, dit: `Brèche : ${q.nom.toLowerCase()} !`, rang: 5, duree: 9 })
      if (!q.breche && a.breches[i]) noter({ vue, dit: `${q.nom} : le mur est relevé`, rang: 4, duree: 6 })
    })
    for (const k of ruines) if (!a.ruines.split(',').includes(k)) noter({ vue: { id: k, nom: BUILDINGS[k].nom, genre: 'ensemble' }, p: [LIEUX[k].x, 2, LIEUX[k].z], dist: 30, dit: `${BUILDINGS[k].nom} : l’édifice est tombé`, rang: 5, duree: 7 })
    const ch = b.champion
    if (ch) {
      const vue = vues.find((v) => v.genre === 'champion')
      if (vue && !this.vus.has('champion')) {
        this.vus.add('champion')
        noter({ vue, dit: `${ch.nom} mène l’assaut`, rang: 3, duree: 6 })
      }
      if (vue && ch.lancee && !a.lancee) noter({ vue, dit: `${ch.nom} lance sa manœuvre`, rang: 4, duree: 6 })
      const f = ch.abattu && !a.abattu ? b.fighters.find((f) => f.id === ch.fighterId) : undefined
      if (f) {
        const [x, z] = versMonde(f.x, f.y)
        noter({ vue: { id: 'chute', nom: ch.nom, genre: 'ensemble' }, p: [x, 1, z], dist: 16, dit: `${ch.nom} est abattu`, rang: 4, duree: 6 })
      }
    }
    if (belier && !a.belier) {
      const vue = vues.find((v) => v.genre === 'belier')
      if (vue) noter({ vue, dit: 'Le bélier est au contact', rang: 2, duree: 7 })
    }
    for (const e of b.effects) {
      if (this.vus.has(e.id)) continue
      this.vus.add(e.id)
      if (e.type !== 'divin' && e.type !== 'heros') continue
      const [x, z] = versMonde(e.x, e.y)
      const dieu = e.dieu && { zeus: 'Zeus', poseidon: 'Poséidon', athena: 'Athéna', ares: 'Arès' }[e.dieu]
      noter({ vue: { id: e.id, nom: 'Intervention', genre: 'ensemble' }, p: [x, 2, z], dist: dieu ? 42 : 24, dit: dieu ? `${dieu} intervient` : `${e.heros && e.heros in HEROS ? HEROS[e.heros as HeroId].nom : 'Un héros'} entre en action`, rang: dieu ? 6 : 3, duree: dieu ? 7 : 5 })
    }
    if (this.file.length > 8) this.file.splice(0, this.file.length - 8)
  }

  /** le plan suivant : ce qui presse d'abord, sinon les fronts l'un après l'autre */
  private enchainer(b: BattleState): void {
    this.file = this.file.filter((m) => m.p || vuesDe(b).some((v) => v.id === m.vue.id))
    const m = this.file.sort((x, y) => y.rang - x.rang)[0]
    const tenu = this.moment?.duree ?? 9
    if (m && (this.depuis >= tenu || (m.rang > (this.moment?.rang ?? 0) && this.depuis > (m.rang > 5 ? 0.2 : 2.2)))) {
      this.file.splice(this.file.indexOf(m), 1)
      this.moment = m
    } else if (this.depuis >= tenu) {
      const actifs = b.secteurs.map((_, i) => ({ i, n: b.fighters.filter((f) => f.camp === 'attaque' && f.secteur === i && f.etat !== 'mort').length })).filter((x) => x.n > 0)
      const vues = vuesDe(b)
      const choix = [...actifs.sort((x, y) => y.n - x.n).map((x) => vues[1 + x.i]), ...vues.filter((v) => v.genre === 'heros' || v.genre === 'champion' || v.genre === 'ensemble')]
      let vue = choix[this.tours++ % choix.length]
      if (vue.id === this.vue?.id) vue = choix[this.tours++ % choix.length]
      const q = vue.genre === 'front' ? b.secteurs[+vue.cle!] : null
      this.moment = { vue, dit: q ? (q.breche ? `Mêlée : ${q.nom.toLowerCase()}` : `Assaut : ${q.nom.toLowerCase()}`) : vue.genre === 'ensemble' ? 'La cité assiégée' : vue.nom, rang: 0, duree: vue.genre === 'front' ? 10 : 7 }
    } else return
    this.vue = this.moment.vue
    this.dit = this.moment.dit
    this.depuis = 0
    this.neuf = true
  }

  /** au cœur de ce qui se passe sur ce front : la mêlée la plus dense, à défaut les assaillants les plus serrés */
  private melee(b: BattleState, ou: Ou, mur: V3, front: number): V3 | null {
    if (this.tri <= 0 || !ou(this.foyer)) {
      this.tri = 1.2
      const l = b.fighters.flatMap((f) => {
        const p = f.etat === 'mort' || f.etat === 'fuite' ? null : ou(f.id)
        return p && (f.camp === 'attaque' ? f.secteur === front : Math.hypot(p[0] - mur[0], p[2] - mur[2]) < 22) ? [{ f, p }] : []
      })
      let mieux = 0
      let id = ''
      for (const { f, p } of l) {
        let [eux, nous] = [0, 0]
        for (const q of l) if (Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < 4) q.f.camp === 'attaque' ? eux++ : nous++
        // l'on ne quitte pas un corps à corps pour un autre à peine plus gros
        if (!eux) continue
        const n = Math.min(eux, nous) * 2 + (eux + nous) * 0.2 + (f.id === this.foyer ? 1.5 : 0) + (f.etat === 'siege' || f.etat === 'melee' ? 2 : 0)
        if (n > mieux) [mieux, id] = [n, f.id]
      }
      this.foyer = id
    }
    return this.foyer ? ou(this.foyer) : null
  }
  /** le sujet de la vue : son point, le recul et l'azimut souhaités */
  private sujet(b: BattleState, ou: Ou): { c: V3; dist: number; site: number; lacet?: number; fond?: V3; bas?: boolean } | null {
    const v = this.vue!
    if (this.moment?.p) return { c: this.moment.p, dist: this.moment.dist ?? 30, site: 0.5, lacet: Math.atan2(this.moment.p[0], this.moment.p[2]) + 0.4 }
    if (v.genre === 'ensemble') {
      const n = b.secteurs.map((_, i) => b.fighters.filter((f) => f.camp === 'attaque' && f.secteur === i && f.etat !== 'mort').length)
      const q = b.secteurs[n.indexOf(Math.max(...n))]
      return { c: [Math.cos(q.angle) * 12, 4, Math.sin(q.angle) * 12], dist: 88, site: 0.52, lacet: Math.PI / 2 - q.angle + 0.35 }
    }
    if (v.genre === 'front') {
      const q = b.secteurs[+v.cle!]
      if (!q) return null
      const mur: V3 = [Math.cos(q.angle) * R_MUR, 1.5, Math.sin(q.angle) * R_MUR]
      // au plus près de l'action, à hauteur d'homme : au pied du mur on garde la pierre dans l'image, dans la brèche on y entre
      const m = this.melee(b, ou, mur, +v.cle!)
      const dehors = Math.PI / 2 - q.angle
      if (m && q.breche) {
        // vu de la cour, par-dessus l'épaule des nôtres : sous la porte ou dans les gravats, la pierre cacherait tout
        const r = Math.hypot(m[0], m[2])
        const k = Math.min(1, (R_MUR - 3.4) / (r || 1))
        return { c: [m[0] * k, m[1] + 1.1, m[2] * k], dist: 10.5, site: 0.36, lacet: dehors + Math.PI + 0.45, bas: true }
      }
      if (m) return { c: [m[0], m[1] + 1.5, m[2]], dist: 11.5, site: 0.3, lacet: dehors + 0.85, bas: true }
      return { c: [mur[0], 2.4, mur[2]], dist: this.moment?.dist ?? 24, site: 0.4, lacet: dehors + 0.6 }
    }
    let id = v.cle
    if (v.genre === 'belier') id = b.fighters.find((f) => f.id === id && f.etat !== 'mort')?.id ?? b.fighters.find((f) => f.type === 'belier' && f.etat !== 'mort')?.id
    if (v.genre === 'soldat') {
      const vit = (f: BattleState['fighters'][number]) => f.etat !== 'mort' && f.etat !== 'fuite'
      let f = b.fighters.find((f) => f.id === this.soldat && vit(f))
      // il tombe : on s'attache à un autre, au plus fort de la mêlée
      f ??= b.fighters.filter((f) => f.camp === 'defense' && !f.heros && vit(f)).sort((x, y) => Number(y.etat === 'melee') - Number(x.etat === 'melee') || Number(!!y.cibleId) - Number(!!x.cibleId))[0]
      this.soldat = f?.id ?? ''
      id = this.soldat
    }
    const p = id ? ou(id) : null
    if (!p) return null
    if (v.genre === 'belier') {
      // par-dessus l'engin, la porte ou le pan qu'il vise : les deux dans l'image
      const q = b.secteurs[b.fighters.find((f) => f.id === id)?.secteur ?? 0] ?? b.secteurs[0]
      const mur: V3 = [Math.cos(q.angle) * R_MUR, 2.4, Math.sin(q.angle) * R_MUR]
      const [dx, dz] = [mur[0] - p[0], mur[2] - p[2]]
      const n = Math.hypot(dx, dz)
      const k = Math.min(3, n * 0.35) / (n || 1)
      return { c: [p[0] + dx * k, p[1] + 1.3, p[2] + dz * k], dist: 11.5, site: 0.3, lacet: (n > 2 ? Math.atan2(-dx, -dz) : Math.PI / 2 - q.angle) + 0.25, fond: mur }
    }
    return { c: [p[0], p[1] + 1, p[2]], dist: v.genre === 'soldat' ? 9 : 12, site: 0.38 }
  }

  /** le cadrage de cette image, ou null si l'on ne filme pas */
  image(s: Etat, dt: number, ou: Ou): (Prise & { x: number; y: number; z: number }) | null {
    this.veiller(s)
    const b = s.battle
    if (!b || !this.vue) return null
    this.depuis += dt
    this.tri -= dt
    if (this.seul) this.enchainer(b)
    let q = this.sujet(b, ou)
    if (!q) {
      // le sujet n'est plus : on prend du champ au lieu de fixer le vide
      const { seul } = this
      this.choisir({ id: 'ensemble', nom: 'Ensemble', genre: 'ensemble' })
      if (seul) this.suivre()
      q = this.sujet(b, ou)!
    }
    const suit = q.lacet === undefined || !!q.fond
    if (this.neuf) {
      this.c = [...q.c]
      this.prise = this.relief.degager(q.c, { lacet: q.lacet ?? this.prise.lacet, site: q.site, dist: q.dist }, q.fond, q.bas)
      this.neuf = false
      this.cache = 0
    }
    const k = 1 - Math.exp(-dt * (suit ? 5 : 1.6))
    for (let i = 0; i < 3; i++) this.c[i] = mix(this.c[i], q.c[i], k)
    this.prise.dist = mix(this.prise.dist, q.dist, 1 - Math.exp(-dt))
    // un lent mouvement tournant : l'image vit, le sujet reste
    this.prise.lacet += dt * 0.022
    this.examen += dt
    if (this.examen > 0.4) {
      this.examen = 0
      const o = oeilDe(this.c, this.prise)
      this.cache = this.relief.gene(this.c, o) + this.relief.bords(this.c, o) * 0.35 + (q.fond ? this.relief.gene(q.fond, o) * 0.5 : 0) > 0.13 ? this.cache + 0.4 : 0
      if (this.cache > 0.7) {
        this.prise = this.relief.degager(this.c, { ...this.prise, lacet: q.fond ? q.lacet! : this.prise.lacet, site: q.site }, q.fond, q.bas)
        this.cache = 0
      }
    }
    return { x: this.c[0], y: this.c[1], z: this.c[2], ...this.prise }
  }
}

export interface PointFront {
  /** pas au-delà du mur : négatif dans la cour */
  d: number
  /** pas de côté, le long du mur */
  l: number
  eux: boolean
  genre: 'homme' | 'heros' | 'belier'
  /** il frappe, ou on le frappe */
  choc: boolean
}
/** ceux qui se battent sur ce front, posés par rapport au mur, et combien ils sont de chaque côté */
export function auFront(b: BattleState, rang: number, ou: Ou): { points: PointFront[]; nous: number; eux: number } {
  const points: PointFront[] = []
  let [nous, eux] = [0, 0]
  const ecart = (x: number, z: number, a: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(z, x) - a), Math.cos(Math.atan2(z, x) - a)))
  for (const f of b.fighters) {
    if (f.etat === 'mort' || f.etat === 'fuite') continue
    const p = ou(f.id)
    if (!p) continue
    const attaque = f.camp === 'attaque'
    // un assaillant a son front ; un défenseur est de celui dont il est le plus près
    const proche = b.secteurs.reduce((m, q, i) => (ecart(p[0], p[2], q.angle) < ecart(p[0], p[2], b.secteurs[m].angle) ? i : m), 0)
    if ((attaque ? (f.secteur ?? proche) : proche) !== rang) continue
    const r = Math.hypot(p[0], p[2])
    // au cœur de la cité, il attend encore qu'on l'appelle quelque part
    if (!attaque && r < R_MUR - 16) continue
    if (attaque) eux++
    else nous++
    const a = b.secteurs[rang].angle
    points.push({ d: Math.cos(a) * p[0] + Math.sin(a) * p[2] - R_MUR, l: Math.cos(a) * p[2] - Math.sin(a) * p[0], eux: attaque, genre: f.type === 'belier' ? 'belier' : f.heros || f.id === b.champion?.fighterId ? 'heros' : 'homme', choc: f.etat === 'melee' || f.etat === 'siege' })
  }
  return { points, nous, eux }
}

/** ce que l'on dit d'un pan : jamais la couleur seule */
export function etatPan(q: BattleState['secteurs'][number]): { part: number; mot: string; alerte: 0 | 1 | 2 } {
  // rien n'a encore été bâti : une brèche dans un mur absent se lirait comme un désastre
  if (q.max <= 0) return { part: 0, mot: 'aucun mur', alerte: 0 }
  const part = borne(q.hp / q.max, 0, 1)
  if (q.breche) return { part: 0, mot: 'brèche', alerte: 2 }
  return { part, mot: part < 0.35 ? `va céder, ${Math.ceil(part * 100)} %` : `${Math.ceil(part * 100)} %`, alerte: part < 0.35 ? 1 : 0 }
}
export const NB_FRONTS = SECTEURS.length
/** le recul au-delà duquel on ne perce plus rien : de loin, une ville entière se regarde */
export const percee = (dist: number) => lisse(46, 30, dist)
