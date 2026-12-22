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
  private clos: Int32Array
  private tour = 0
  private tas: number[] = []
  private clef: Float32Array
  private brut: Uint8Array
  private file: Int32Array
  private bout = 0
  private curseur = 0
  /** où en est le relevé : les cases, ce qu'on atteint du départ, puis le plein ; 3 quand la carte est prête */
  private phase = 0

  /**
   * `depart` est un point que l'on sait dégagé : ce qui n'y mène pas est tenu pour
   * fermé. Le relevé se fait par tranches (`avancer`) : une image ne peut pas l'attendre.
   */
  constructor(private cx: number, private cz: number, private demi: number, private permis: (x: number, z: number) => boolean, private depart: [number, number]) {
    const n = (this.n = Math.ceil((demi * 2) / C))
    const N = n * n
    this.brut = new Uint8Array(N)
    this.ouvert = new Uint8Array(N)
    this.proche = new Int32Array(N).fill(-1)
    this.cout = new Float32Array(N)
    this.clef = new Float32Array(N)
    this.vient = new Int32Array(N)
    this.marque = new Int32Array(N)
    this.clos = new Int32Array(N)
    this.file = new Int32Array(N)
  }
  get pret(): boolean {
    return this.phase === 3
  }
  /** poursuit le relevé pendant `ms` millisecondes ; vrai quand il est achevé */
  avancer(ms = Infinity): boolean {
    const n = this.n
    const N = n * n
    const fin = performance.now() + ms
    const { brut, ouvert, proche, file } = this
    while (this.phase < 3) {
      if (performance.now() >= fin) return false
      if (this.phase === 0) {
        for (let q = 0; q < 64 && this.curseur < N; q++, this.curseur++) {
          const k = this.curseur
          if (this.permis(this.xDe(k % n), this.zDe(Math.floor(k / n)))) brut[k] = 1
        }
        if (this.curseur < N) continue
        // on se répand depuis le départ : une cour fermée ne compte pas
        const k0 = this.chercher(brut, this.depart)
        this.curseur = this.bout = 0
        this.phase = k0 < 0 ? 3 : 1
        if (k0 >= 0) ouvert[(file[this.bout++] = k0)] = 1
        continue
      }
      // d'abord ce que l'on atteint, puis de là vers le plein
      const plein = this.phase === 2
      for (let q = 0; q < 256 && this.curseur < this.bout; q++) {
        const k = file[this.curseur++]
        const i = k % n
        for (let d = 0; d < 4; d++) {
          if (d === 0 ? i === 0 : d === 1 ? i === n - 1 : d === 2 ? k < n : k >= N - n) continue
          const v = d === 0 ? k - 1 : d === 1 ? k + 1 : d === 2 ? k - n : k + n
          if (plein) {
            if (proche[v] >= 0) continue
            proche[v] = proche[k]
          } else {
            if (!brut[v] || ouvert[v]) continue
            ouvert[v] = 1
          }
          file[this.bout++] = v
        }
      }
      if (this.curseur < this.bout) continue
      this.curseur = 0
      if (++this.phase === 2) for (let q = 0; q < this.bout; q++) proche[file[q]] = file[q]
    }
    return true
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
    return k < 0 || this.phase < 3 || this.ouvert[k] === 1
  }
  /** le point lui-même s'il est dégagé, sinon le bord le plus proche */
  sortie(x: number, z: number): [number, number] {
    const k = this.case(x, z)
    if (k < 0 || this.phase < 3 || this.ouvert[k]) return [x, z]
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
    // un but hors de la carte : on vise le bord, de son côté
    const loin = Math.max(Math.abs(x1 - this.cx), Math.abs(z1 - this.cz)) / (this.demi - C)
    if (loin > 1) [x1, z1] = [this.cx + (x1 - this.cx) / loin, this.cz + (z1 - this.cz) / loin]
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
      return 1.7 * (Math.max(di, dj) + 0.414 * Math.min(di, dj))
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
      // déjà refermée à meilleur prix : une vieille entrée du tas
      if (this.clos[k] === t) continue
      this.clos[k] = t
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
      const q = T[p]
      T[p] = T[i]
      T[i] = q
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
        const g = 2 * i + 1
        if (g < T.length && this.clef[T[g]] < this.clef[T[m]]) m = g
        if (g + 1 < T.length && this.clef[T[g + 1]] < this.clef[T[m]]) m = g + 1
        if (m === i) break
        const q = T[m]
        T[m] = T[i]
        T[i] = q
        i = m
      }
    }
    return r
  }
}
