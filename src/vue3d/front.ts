/*
 * LA LIGNE. Le moteur laisse les combattants s'agglutiner à portée de lance d'un
 * même point. À l'œil, on leur rend un front : un croissant autour de la brèche,
 * des files, et dans chaque file un homme face à un homme. Quand le premier
 * tombe, le suivant monte. Qui n'a pas sa place dedans attend devant l'ouverture.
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
export interface Place {
  x: number
  z: number
  /** 0 au contact, puis un de plus par homme devant soi */
  rang: number
  /** celui d'en face, si l'on est au contact */
  face: string | null
}

const LARGE = 1.3
const RANG = 1.05
/** la moitié de ce qui sépare deux hommes au contact */
const GARDE = 0.78
const AUTRE = { attaque: 'defense', defense: 'attaque' } as const

export class Front {
  private files: File[] = []
  private ou = new Map<string, { f: File; camp: Camp }>()
  private places = new Map<string, Place>()
  private tireurs = new Set<string>()
  private fait = false
  /** profondeur du croissant, et rangs d'assaillants qui y tiennent */
  private rho = 0
  private fond = 0
  /** un mur de boucliers serre ses files et ses rangs : 1 au large, moins au coude à coude */
  private serre = 1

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
      if (files.length > this.files.length + 2) {
        this.files = files
        this.rho = rho
        this.fond = Math.max(1, Math.floor((rho - GARDE - 1.6) / RANG) + 1)
      }
    }
  }
  get large(): number {
    return this.files.length
  }
  serrerLesRangs(k: number): void {
    if (Math.abs(k - this.serre) < 0.01) return
    this.serre = k
    this.fait = false
  }
  /** ceux qui portent un bouclier ou une lame, dans cette file */
  private fermes(q: string[]): number {
    let n = 0
    for (const id of q) if (!this.tireurs.has(id)) n++
    return n
  }
  private entrer(id: string, camp: Camp, x: number, z: number, chef: boolean): void {
    const tireur = this.tireurs.has(id)
    let mieux = this.files[0]
    let c = Infinity
    for (const f of this.files) {
      const mien = tireur ? f[camp].length : this.fermes(f[camp])
      const autre = f[AUTRE[camp]].length
      // un héros prend le milieu, quitte à passer devant
      const v = (chef ? 0 : mien * 3) + Math.abs(f.e) * (chef ? 1 : 0.25) + Math.hypot(f.x - x, f.z - z) * 0.12 - (autre > 0 && mien === 0 ? 4 : 0)
      if (v < c) {
        c = v
        mieux = f
      }
    }
    if (chef) mieux[camp].unshift(id)
    else if (tireur) mieux[camp].push(id)
    // les archers cèdent le premier rang à qui sait le tenir
    else mieux[camp].splice(this.fermes(mieux[camp]), 0, id)
    this.ou.set(id, { f: mieux, camp })
    this.fait = false
  }
  /** où il se tient ; `null` si le terrain n'offre aucune ligne */
  place(id: string, camp: Camp, x: number, z: number, chef = false, tireur = false): Place | null {
    if (!this.files.length) return null
    if (!this.ou.has(id)) {
      if (tireur) this.tireurs.add(id)
      this.entrer(id, camp, x, z, chef)
    }
    if (!this.fait) this.arranger()
    return this.places.get(id) ?? null
  }
  private poser(id: string, x: number, z: number, rang: number, face: string | null): void {
    const p = this.places.get(id)
    if (!p) return void this.places.set(id, { x, z, rang, face })
    p.x = x
    p.z = z
    p.rang = rang
    p.face = face
  }
  private arranger(): void {
    this.fait = true
    const { serre, bx, bz, dedans, rho } = this
    const attente: string[] = []
    for (const f of this.files) {
      const a = dedans + (f.e * serre) / rho
      const [c, s] = [Math.cos(a), Math.sin(a)]
      for (const camp of ['attaque', 'defense'] as const) {
        const sens = camp === 'attaque' ? -1 : 1
        f[camp].forEach((id, rang) => {
          if (camp === 'attaque' && rang >= this.fond) return void attente.push(id)
          const r = rho + sens * (GARDE + rang * RANG * serre)
          this.poser(id, bx + c * r, bz + s * r, rang, rang === 0 ? (f[AUTRE[camp]][0] ?? null) : null)
        })
      }
    }
    const [c, s] = [Math.cos(dedans), Math.sin(dedans)]
    attente.forEach((id, i) => {
      const l = ((i % 4) - 1.5) * 0.95
      const r = -2.4 - Math.floor(i / 4) * 1.1
      this.poser(id, bx + c * r - s * l, bz + s * r + c * l, this.fond, null)
    })
  }
  quitter(id: string): void {
    const o = this.ou.get(id)
    if (!o) return
    o.f[o.camp].splice(o.f[o.camp].indexOf(id), 1)
    this.ou.delete(id)
    this.places.delete(id)
    this.fait = false
  }
  /** celui qui n'a plus personne devant lui va prêter main-forte */
  serrer(): void {
    for (const camp of ['attaque', 'defense'] as const) {
      const autre = AUTRE[camp]
      const seul = this.files.find((f) => f[autre].length > 0 && this.fermes(f[camp]) === 0)
      if (!seul) continue
      let d: File | undefined
      for (const f of this.files) if (this.fermes(f[camp]) > (f[autre].length ? 1 : 0) && (!d || Math.abs(f.e - seul.e) < Math.abs(d.e - seul.e))) d = f
      let id: string
      if (d) id = d[camp].splice(this.fermes(d[camp]) - 1, 1)[0]
      else {
        // faute d'hommes de ligne, un archer
        if (seul[camp].length) continue
        for (const f of this.files) if (f[camp].length > (f[autre].length ? 1 : 0) && (!d || Math.abs(f.e - seul.e) < Math.abs(d.e - seul.e))) d = f
        if (!d) continue
        id = d[camp].pop()!
      }
      seul[camp].unshift(id)
      this.ou.set(id, { f: seul, camp })
      this.fait = false
    }
  }
  membres(): IterableIterator<string> {
    return this.ou.keys()
  }
}
