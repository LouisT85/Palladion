import { lisse, type V3 } from '../maths'
import type { Feu, Moteur, Particule } from '../moteur'

type Volant = Particule & { vx: number; vy: number; vz: number; vie: number; max: number; a0: number; grossit: number }

/** fumées et étincelles : ce qui vole au-dessus de la mêlée */
export class Effets {
  private volants: Volant[] = []
  private debit: number[] = []
  constructor(private m: Moteur, private R: () => number) {}

  gerbe = (x: number, y: number, z: number, n: number, c: number[], g: number, taille: number, v: number): void => {
    const { R } = this
    for (let i = 0; i < n && this.volants.length < 700; i++) {
      const a = R() * 6.28
      const u = R() * v
      const vif = g < 0
      this.volants.push({ x, y, z, taille: taille * (0.6 + R() * 0.6), r: c[0], v: c[1], b: c[2], a: 0, a0: vif ? 0.9 : 0.42, graine: vif ? -1 : R() + 0.01, vx: Math.cos(a) * u, vy: 0.6 + R() * v, vz: Math.sin(a) * u, vie: 0, max: 0.7 + R() * 1.3, grossit: vif ? -0.05 : taille * 0.9 })
    }
  }

  /** `fumees` : x, y, z, débit ; au-delà de 2, la fumée d'un incendie, noire et haute */
  avancer(dt: number, vent: number, fumees: [number, number, number, number][], oeil: V3 | null = null): void {
    const { R } = this
    fumees.forEach(([x, y, z, q], i) => {
      this.debit[i] = (this.debit[i] ?? R()) + dt * 3.4 * Math.max(1, Math.min(2.2, q))
      while (this.debit[i] > 1) {
        this.debit[i]--
        if (this.volants.length > 600) continue
        const feu = q > 2
        const g = feu ? 0.1 + R() * 0.12 : 0.5 + R() * 0.2
        const e = feu ? 0.9 : 0
        this.volants.push({ x: x + (R() - 0.5) * e, y, z: z + (R() - 0.5) * e, taille: feu ? 0.45 : 0.22 * q, r: g, v: g * 0.96, b: g * 0.92, a: 0, a0: feu ? 0.5 : 0.22, graine: R() + 0.01, vx: 0.25 + R() * 0.25, vy: (feu ? 1.7 : 1.1) + R() * 0.5, vz: (R() - 0.5) * 0.3, vie: 0, max: 4 + R() * 2, grossit: feu ? 0.62 : 0.4 * Math.max(0.7, q) })
      }
    })
    this.volants = this.volants.filter((p) => (p.vie += dt) < p.max)
    for (const p of this.volants) {
      p.x += p.vx * dt * (p.graine < 0 ? 1 : vent)
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.graine < 0) p.vy -= dt * 3
      else p.vy *= 1 - dt * 0.16
      p.taille = Math.max(0.02, p.taille + p.grossit * dt)
      const u = p.vie / p.max
      p.a = p.a0 * Math.min(1, u * 8) * (1 - u) * (1 - u * 0.4)
      // une bouffée collée à l'œil voilerait tout l'écran : elle s'éclaircit en approchant
      if (oeil && p.graine >= 0) p.a *= lisse(p.taille * 0.6 + 0.5, p.taille * 2 + 5, Math.hypot(p.x - oeil[0], p.y - oeil[1], p.z - oeil[2]))
    }
    this.m.particules = this.volants
  }
}

/** les vingt-quatre foyers les plus proches éclairent ; les autres se contentent de brûler */
export function foyers(l: [number, number, number, number][], x0: number, z0: number): Feu[] {
  return l
    .map(([x, y, z, r]) => ({ x, y, z, r, d: (x - x0) ** 2 + (z - z0) ** 2 }))
    .sort((p, q) => p.d - q.d)
    .slice(0, 24)
}
