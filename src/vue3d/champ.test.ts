import { describe, expect, it } from 'vitest'
import { aisance, champ, porter } from './champ'
import { add, mul, norm, regarder, type V3 } from './maths'
import type { Boite } from './morceaux'

const soleil: V3 = norm([0.5, 0.6, 0.7])
const lum = regarder(mul(soleil, 160), [0, 0, 0])
const boite = (x: number, y: number, z: number, d = 1): Boite => [x - d, y, z - d, x + d, y + 4, z + d]
const oeil: V3 = [0, 2, 0]
const nord: V3 = [0, 0, -1]

describe('l’ombre qui se verra', () => {
  it('ce qui est devant y entre, ce qui est loin derrière n’y entre pas', () => {
    const vu = porter(champ(oeil, nord, 1, 0.5), lum, -4, 20, 300)
    expect(vu(boite(0, 0, -20))).toBe(true)
    expect(vu(boite(0, 0, 60))).toBe(false)
    expect(vu(boite(90, 0, 0))).toBe(false)
  })
  it('derrière l’œil, ce dont l’ombre arrive sous nos yeux y entre', () => {
    // un mât de dix mètres au soleil bas, dans notre dos : son ombre passe devant nous
    const bas = regarder(mul(norm([0, 0.3, 1]), 160), [0, 0, 0])
    const vu = porter(champ(oeil, nord, 1, 0.5), bas, 0, 20, 300)
    expect(vu([-1, 0, 8, 1, 10, 9])).toBe(true)
    expect(vu([-1, 0, 60, 1, 10, 61])).toBe(false)
  })
  it('ne laisse rien échapper : tout point dont l’ombre tombe dans le champ est gardé', () => {
    const c = champ(oeil, norm([0.3, -0.2, -1]), 1, 0.5)
    const vu = porter(c, lum, 0, 20, 300)
    let n = 0
    for (let i = 0; i < 4000; i++) {
      const h = (k: number) => {
        const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
        return v - Math.floor(v)
      }
      // un point du champ, et ce qui lui cache le soleil
      const p = add(c.o, mul(norm(c.aretes.reduce((s, a, k) => add(s, mul(a, h(k) + 1e-3)), [0, 0, 0] as V3)), h(5) * 299))
      if (p[1] < 0 || p[1] > 20) continue
      n++
      const q = add(p, mul(soleil, h(6) * 40))
      expect(vu([q[0] - 0.01, q[1] - 0.01, q[2] - 0.01, q[0] + 0.01, q[1] + 0.01, q[2] + 0.01])).toBe(true)
    }
    expect(n).toBeGreaterThan(200)
  })
  it('le jeu fond quand on tourne la tête, et s’annule quand le regard en sort', () => {
    const large = champ(oeil, nord, 1, 0.5, 0.2, 3)
    const tourne = (a: number, o = oeil) => aisance(large, champ(o, [Math.sin(a), 0, -Math.cos(a)], 1, 0.5))
    expect(tourne(0)).toBeGreaterThan(0.6)
    expect(tourne(0.1)).toBeGreaterThan(0)
    expect(tourne(0.1)).toBeLessThan(tourne(0.05))
    expect(tourne(0.3)).toBeLessThan(0)
    // reculer mange le recul ; avancer ne coûte rien
    expect(tourne(0, [0, 2, 2])).toBeLessThan(0.5)
    expect(tourne(0, [0, 2, 5])).toBeLessThan(0)
    expect(tourne(0, [0, 2, -9])).toBeCloseTo(tourne(0), 5)
  })
})
