/*
 * CONTOURNER. Le moteur marche en ligne droite, à travers les maisons s'il le
 * faut. Ici on cherche par où un homme passerait : une grille d'une demi-unité,
 * un plus court chemin, puis la corde tendue d'un angle à l'autre.
 */
const C = 0.5
/** le pas de la grille, pour qui veut la préparer */
export const PAS = C

export class Chemins {
  readonly n: number
  private ouvert: Uint8Array
  /** la case ouverte la plus proche, pour qui vise l'intérieur d'un mur */
  private proche: Int32Array
  private cout: Float32Array
  private vient: Int32Array
  private marque: Int32Array
  private tour = 0
  private tas: number[] = []
  /** les quatre voisines, dans un tableau que l'on réemploie */
  private autour: number[] = []
  private clef: Float32Array

  /** `depart` est un point que l'on sait dégagé : ce qui n'y mène pas est tenu pour fermé */
  constructor(private cx: number, private cz: number, private demi: number, libre: (x: number, z: number) => boolean, depart: [number, number]) {
    const n = (this.n = Math.ceil((demi * 2) / C))
    const N = n * n
    const brut = new Uint8Array(N)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (libre(this.xDe(i), this.zDe(j))) brut[j * n + i] = 1
    this.ouvert = new Uint8Array(N)
    this.proche = new Int32Array(N).fill(-1)
    this.cout = new Float32Array(N)
    this.clef = new Float32Array(N)
    this.vient = new Int32Array(N)
    this.marque = new Int32Array(N)
    // on se répand depuis le départ : une cour fermée ne compte pas
    const k0 = this.chercher(brut, depart)
    if (k0 < 0) return
    const file = [k0]
    this.ouvert[k0] = 1
    for (let q = 0; q < file.length; q++)
      for (const v of this.voisins(file[q]))
        if (brut[v] && !this.ouvert[v]) {
          this.ouvert[v] = 1
          file.push(v)
        }
    // puis depuis tout ce qui est ouvert, vers le plein
    for (const k of file) this.proche[k] = k
    for (let q = 0; q < file.length; q++)
      for (const v of this.voisins(file[q]))
        if (this.proche[v] < 0) {
          this.proche[v] = this.proche[file[q]]
          file.push(v)
        }
  }
  private xDe(i: number): number {
    return this.cx - this.demi + (i + 0.5) * C
  }
  private zDe(j: number): number {
    return this.cz - this.demi + (j + 0.5) * C
  }
  private case(x: number, z: number): number {
    const i = Math.floor((x - this.cx + this.demi) / C)
    const j = Math.floor((z - this.cz + this.demi) / C)
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i
  }
  private voisins(k: number): number[] {
    const n = this.n
    const i = k % n
    const r = this.autour
    r.length = 0
    if (i > 0) r.push(k - 1)
    if (i < n - 1) r.push(k + 1)
    if (k >= n) r.push(k - n)
    if (k < n * (n - 1)) r.push(k + n)
    return r
  }
  private chercher(brut: Uint8Array, [x, z]: [number, number]): number {
    let mieux = -1
    let d = Infinity
    for (let k = 0; k < brut.length; k++) {
      if (!brut[k]) continue
      const e = (this.xDe(k % this.n) - x) ** 2 + (this.zDe(Math.floor(k / this.n)) - z) ** 2
      if (e < d) {
        d = e
        mieux = k
      }
    }
    return mieux
  }
  /** hors de la grille, tout est ouvert : ce n'est plus notre affaire */
  libre(x: number, z: number): boolean {
    const k = this.case(x, z)
    return k < 0 || this.ouvert[k] === 1
  }
  /** le point lui-même s'il est dégagé, sinon le bord le plus proche */
  sortie(x: number, z: number): [number, number] {
    const k = this.case(x, z)
    if (k < 0 || this.ouvert[k]) return [x, z]
    const p = this.proche[k]
    return p < 0 ? [x, z] : [this.xDe(p % this.n), this.zDe(Math.floor(p / this.n))]
  }
  /** va-t-on tout droit de l'un à l'autre ? */
  voit(x0: number, z0: number, x1: number, z1: number): boolean {
    const l = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.ceil(l / (C * 0.5))
    for (let i = 1; i <= n; i++) if (!this.libre(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false
    return true
  }
  /** les angles à tourner pour aller d'un point à l'autre, arrivée comprise */
  route(x0: number, z0: number, x1: number, z1: number): number[] {
    ;[x1, z1] = this.sortie(x1, z1)
    const a = this.case(...this.sortie(x0, z0))
    const b = this.case(x1, z1)
    if (a < 0 || b < 0 || a === b) return [x1, z1]
    const n = this.n
    const bi = b % n
    const bj = Math.floor(b / n)
    const vol = (k: number) => {
      const di = Math.abs((k % n) - bi)
      const dj = Math.abs(Math.floor(k / n) - bj)
      // on surestime un peu : le chemin y perd à peine, la recherche y gagne beaucoup
      return 1.4 * (Math.max(di, dj) + 0.414 * Math.min(di, dj))
    }
    const t = ++this.tour
    this.tas.length = 0
    this.cout[a] = 0
    this.marque[a] = t
    this.vient[a] = -1
    this.clef[a] = vol(a)
    this.pousser(a)
    let garde = 0
    while (this.tas.length && garde++ < 9000) {
      const k = this.tirer()
      if (k === b) break
      const i = k % n
      const j = Math.floor(k / n)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if ((!di && !dj) || i + di < 0 || i + di >= n || j + dj < 0 || j + dj >= n) continue
          const v = k + dj * n + di
          if (!this.ouvert[v]) continue
          // pas de diagonale entre deux coins
          if (di && dj && (!this.ouvert[k + di] || !this.ouvert[k + dj * n])) continue
          const c = this.cout[k] + (di && dj ? 1.414 : 1)
          if (this.marque[v] === t && this.cout[v] <= c) continue
          this.marque[v] = t
          this.cout[v] = c
          this.vient[v] = k
          this.clef[v] = c + vol(v)
          this.pousser(v)
        }
    }
    if (this.marque[b] !== t) return [x1, z1]
    const pas: number[] = []
    for (let k = b; k >= 0; k = this.vient[k]) pas.push(k)
    pas.reverse()
    // la corde tendue : on ne garde que les angles
    const r: number[] = []
    let x = x0
    let z = z0
    for (let i = 1; i < pas.length; ) {
      let j = i
      while (j + 1 < pas.length && this.voit(x, z, this.xDe(pas[j + 1] % n), this.zDe(Math.floor(pas[j + 1] / n)))) j++
      x = this.xDe(pas[j] % n)
      z = this.zDe(Math.floor(pas[j] / n))
      r.push(x, z)
      i = j + 1
    }
    r.splice(-2, 2, x1, z1)
    return r
  }
  private pousser(k: number): void {
    const T = this.tas
    let i = T.push(k) - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.clef[T[p]] <= this.clef[T[i]]) break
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
        for (const e of [2 * i + 1, 2 * i + 2]) if (e < T.length && this.clef[T[e]] < this.clef[T[m]]) m = e
        if (m === i) break
        ;[T[m], T[i]] = [T[i], T[m]]
        i = m
      }
    }
    return r
  }
}
