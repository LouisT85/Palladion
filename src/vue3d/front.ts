/*
 * LA LIGNE. Le moteur laisse les combattants s'agglutiner à portée de lance d'un
 * même point. À l'œil, on leur rend un front : un croissant autour de la brèche,
 * des files, et dans chaque file un homme face à un homme. Quand le premier
 * tombe, le suivant monte.
 */
type Camp = 'attaque' | 'defense'
interface File {
  x: number
  z: number
  /** vers l'assaillant */
  nx: number
  nz: number
  /** écart au milieu du front */
  e: number
  attaque: string[]
  defense: string[]
}

const LARGE = 1.2
const RANG = 1
const GARDE = 0.8

export class Front {
  private files: File[] = []
  private ou = new Map<string, { f: File; camp: Camp }>()

  /** (bx, bz) est l'ouverture ; `dedans` la direction de la ville ; `rayons` les profondeurs à essayer */
  constructor(private bx: number, private bz: number, private dedans: number, rayons: number[], demi: number, libre: (x: number, z: number) => boolean) {
    for (const rho of rayons) {
      const files: File[] = []
      const n = Math.min(9, Math.floor((demi * rho) / LARGE))
      for (let i = 0; i <= n * 2; i++) {
        const e = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * LARGE
        const a = dedans + e / rho
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const p = (r: number) => libre(bx + c * r, bz + s * r)
        if (p(rho) && p(rho - GARDE) && p(rho + GARDE)) files.push({ x: bx + c * rho, z: bz + s * rho, nx: -c, nz: -s, e, attaque: [], defense: [] })
      }
      if (files.length > this.files.length + 2) this.files = files
    }
  }
  get large(): number {
    return this.files.length
  }
  private entrer(id: string, camp: Camp, x: number, z: number): File {
    let mieux = this.files[0]
    let c = Infinity
    for (const f of this.files) {
      const mien = f[camp].length
      const autre = f[camp === 'attaque' ? 'defense' : 'attaque'].length
      const v = mien * 3 + Math.abs(f.e) * 0.25 + Math.hypot(f.x - x, f.z - z) * 0.12 - (autre > 0 && mien === 0 ? 4 : 0)
      if (v < c) {
        c = v
        mieux = f
      }
    }
    mieux[camp].push(id)
    this.ou.set(id, { f: mieux, camp })
    return mieux
  }
  /** où il se tient : [x, z, rang] */
  place(id: string, camp: Camp, x: number, z: number): [number, number, number] | null {
    if (!this.files.length) return null
    const f = this.ou.get(id)?.f ?? this.entrer(id, camp, x, z)
    const rang = f[camp].indexOf(id)
    const d = (GARDE + rang * RANG) * (camp === 'attaque' ? 1 : -1)
    const px = f.x + f.nx * d
    const pz = f.z + f.nz * d
    // les derniers assaillants attendent leur tour hors de l'ouverture
    const c = Math.cos(this.dedans)
    const s = Math.sin(this.dedans)
    if (camp === 'attaque' && (px - this.bx) * c + (pz - this.bz) * s < 1.6) {
      const k = this.files.indexOf(f)
      const l = ((k % 4) - 1.5) * 0.95
      const r = -2.4 - Math.floor(k / 4) * 1.05 - rang * 0.4
      return [this.bx + c * r - s * l, this.bz + s * r + c * l, rang]
    }
    return [px, pz, rang]
  }
  quitter(id: string): void {
    const o = this.ou.get(id)
    if (!o) return
    o.f[o.camp].splice(o.f[o.camp].indexOf(id), 1)
    this.ou.delete(id)
  }
  /** celui qui n'a plus personne devant lui va prêter main-forte */
  serrer(): void {
    for (const [camp, autre] of [['attaque', 'defense'], ['defense', 'attaque']] as [Camp, Camp][]) {
      const seul = this.files.find((f) => f[autre].length > 0 && f[camp].length === 0)
      if (!seul) continue
      let d: File | undefined
      for (const f of this.files) if (f[camp].length > (f[autre].length ? 1 : 0) && (!d || Math.abs(f.e - seul.e) < Math.abs(d.e - seul.e))) d = f
      if (!d) continue
      const id = d[camp].pop()!
      seul[camp].push(id)
      this.ou.set(id, { f: seul, camp })
    }
  }
  membres(): IterableIterator<string> {
    return this.ou.keys()
  }
}
