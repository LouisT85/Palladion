import { PAS, type Maillage } from './maillage'

/*
 * OÙ L'ON BUTE, OÙ L'ON POSE LE PIED. Plutôt que de décrire chaque étal à la
 * main, on échantillonne les édifices tels qu'ils sont dessinés : ce qui se voit
 * arrête, ce qui est plat et bas se monte. Les marches du temple se gravissent
 * donc sans qu'aucune règle ne parle de marches.
 */
const DEMI = 62
const C = 0.2
const N = Math.round((DEMI * 2) / C)
const H = 0.25
const NY = 28
const Y0 = -1
const ETAGES = 4
/** ce qu'un pas franchit */
const MARCHE = 0.5

export class Obstacles {
  private plein = new Uint32Array(N * N) // un bit par tranche de hauteur
  private sols = new Float32Array(N * N * ETAGES).fill(-9)

  constructor(murs: Maillage[]) {
    for (const m of murs) this.lire(m)
  }
  private case(x: number, z: number): number {
    const i = Math.floor((x + DEMI) / C)
    const j = Math.floor((z + DEMI) / C)
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
  }
  private lire(m: Maillage): void {
    const o = m.tampon()
    const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t] * 8
      const b = m.idx[t + 1] * 8
      const c = m.idx[t + 2] * 8
      const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2]
      const vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const aire = Math.hypot(nx, ny, nz)
      if (aire < 1e-7) continue
      const plat = ny / aire > 0.75
      const lu = Math.hypot(ux, uy, uz)
      const lv = Math.hypot(vx, vy, vz)
      const nu = Math.max(1, Math.ceil(lu / 0.14))
      const nv = Math.max(1, Math.ceil(lv / 0.14))
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv * (1 - i / nu) + 1e-6; j++) {
          const u = i / nu
          const v = j / nv
          const y = f[a + 1] + uy * u + vy * v
          const k = this.case(f[a] + ux * u + vx * v, f[a + 2] + uz * u + vz * v)
          if (k < 0) continue
          const e = Math.floor((y - Y0) / H)
          if (e >= 0 && e < NY) this.plein[k] |= 1 << e
          if (plat) this.poserSol(k, y)
        }
    }
  }
  private poserSol(k: number, y: number): void {
    for (let e = 0; e < ETAGES; e++) {
      const s = this.sols[k * ETAGES + e]
      if (s < -8) return void (this.sols[k * ETAGES + e] = y)
      if (Math.abs(s - y) < 0.1) return void (this.sols[k * ETAGES + e] = Math.max(s, y))
    }
  }
  /** ce qui porte les pieds ici, sans lever la jambe plus haut qu'une marche */
  sol(x: number, z: number, pieds: number): number {
    const k = this.case(x, z)
    let h = -9
    if (k >= 0)
      for (let e = 0; e < ETAGES; e++) {
        const s = this.sols[k * ETAGES + e]
        if (s > h && s <= pieds + MARCHE) h = s
      }
    return h
  }
  /** y a-t-il de la matière entre deux hauteurs ? */
  bute(x: number, z: number, y0: number, y1: number): boolean {
    const k = this.case(x, z)
    if (k < 0) return false
    const a = Math.max(0, Math.ceil((y0 - Y0) / H))
    const b = Math.min(NY - 1, Math.floor((y1 - Y0) / H))
    return b >= a && ((this.plein[k] >>> a) & ((1 << (b - a + 1)) - 1)) !== 0
  }
  /** un corps tient-il debout ici ? */
  libre(x: number, z: number, pieds: number): boolean {
    const r = 0.17
    const b = pieds + MARCHE + 0.02
    return ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, c]) => this.bute(x + a, z + c, b, pieds + 1.15))
  }
}
