import { describe, expect, it } from 'vitest'
import { empiler, type Pose } from './etiquettes'

describe('les noms au-dessus des domaines', () => {
  it('une étiquette seule reste où elle est', () => {
    expect(empiler([[300, 100, 40]], 100, 100, 40, 28)).toBe(100)
  })
  it('quand il n’y a plus de place au-dessus, elle se pose dessous au lieu de sortir de l’image', () => {
    const poses: Pose[] = [[100, 60, 40]]
    expect(empiler(poses, 100, 62, 40, 38, 40)).toBe(98)
    expect(empiler(poses, 300, 20, 40, 38, 40)).toBe(40)
  })
  it('tous les domaines au même point s’empilent sans se toucher, quels que soient les arrondis', () => {
    const poses: Pose[] = []
    for (let i = 0; i < 11; i++) {
      const y = 200.1 + Math.sin(i * 7.3) * 13.7
      poses.push([100, empiler(poses, 100, y, 40, 38), 40])
    }
    const h = poses.map((p) => p[1]).sort((a, b) => a - b)
    for (let i = 1; i < h.length; i++) expect(h[i] - h[i - 1]).toBeGreaterThan(37.99)
  })
})
