import { describe, expect, it } from 'vitest'
import { Regard } from './regard'
import { pousser } from './Tactile'

describe('le stick à l’écran', () => {
  it('un pouce posé au centre ne fait rien, un pouce poussé dose le pas', () => {
    expect(pousser(3, -2)).toEqual([0, 0, false])
    const [, y, court] = pousser(0, -30)
    expect(y).toBeLessThan(-0.3)
    expect(y).toBeGreaterThan(-0.8)
    expect(court).toBe(false)
  })
  it('au bord on marche à plein pas, au-delà on court, sans jamais dépasser l’unité', () => {
    expect(pousser(0, -52)).toEqual([0, -1, false])
    const [x, y, court] = pousser(90, -90)
    expect(Math.hypot(x, y)).toBeCloseTo(1)
    expect(court).toBe(true)
  })
  it('le chef avance du côté où l’on pousse, et plus vite s’il court', () => {
    const va = (p: [number, number, boolean]) => {
      const r = new Regard()
      r.changer('pied')
      const [x, z] = [r.px, r.pz]
      r.pouce = p
      for (let i = 0; i < 60; i++) r.camera(1 / 60, 1)
      return [r.px - x, r.pz - z, Math.sin(r.plac), -Math.cos(r.plac)]
    }
    const [x, z, fx, fz] = va([0, -1, false])
    expect(x * fx + z * fz).toBeGreaterThan(1)
    const [cx, cz] = va([0, -1, true])
    expect(Math.hypot(cx, cz)).toBeGreaterThan(Math.hypot(x, z) * 1.5)
  })
})
