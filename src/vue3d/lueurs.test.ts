import { describe, expect, it } from 'vitest'
import { alea } from '../components/map/alea'
import { CASES, PORTEE_FEU, reperer } from './lueurs'

const lire = (c: ReturnType<typeof reperer>, x: number, z: number): number[] => {
  const [a, b] = [Math.floor((x - c.aire[0]) * c.aire[2]), Math.floor((z - c.aire[1]) * c.aire[3])]
  if (Math.min(a, b) < 0 || Math.max(a, b) >= CASES) return []
  const l: number[] = []
  for (let k = c.cases[b * CASES + a]; k; k >>>= 5) l.push((k & 31) - 1)
  return l
}

describe('la carte des feux', () => {
  const R = alea(5)
  const feux = Array.from({ length: 24 }, () => ({ x: (R() - 0.5) * 90, y: 1, z: (R() - 0.5) * 90, r: 0.5 + R() * 0.6 }))

  it('nulle part elle n’oublie un feu qui éclaire, tant qu’il n’y en a pas plus de six', () => {
    const c = reperer(feux, 24)
    for (let i = 0; i < 4000; i++) {
      const [x, z] = [(R() - 0.5) * 120, (R() - 0.5) * 120]
      const vrais = feux.flatMap((f, n) => (Math.hypot(f.x - x, f.z - z) < f.r * PORTEE_FEU ? [n] : []))
      const lus = lire(c, x, z)
      if (lus.length < 6) for (const n of vrais) expect(lus).toContain(n)
      expect(new Set(lus).size).toBe(lus.length)
    }
  })

  it('quand ils sont trop nombreux, elle garde les plus vifs', () => {
    const l = Array.from({ length: 12 }, (_, i) => ({ x: i * 0.01, y: 1, z: 0, r: 0.4 + i * 0.1 }))
    expect(lire(reperer(l, 12), 0.05, 0.05)).toEqual([11, 10, 9, 8, 7, 6])
  })

  it('sans feu, ou au loin, elle ne dit rien', () => {
    expect(lire(reperer([], 0), 0, 0)).toEqual([])
    expect(lire(reperer(feux, 24), 500, 0)).toEqual([])
    expect(lire(reperer([{ x: 0, y: 0, z: 0, r: 0 }], 1), 0, 0)).toEqual([])
  })
})
