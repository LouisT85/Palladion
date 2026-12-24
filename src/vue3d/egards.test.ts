import { describe, expect, it } from 'vitest'
import { Saluts, seRanger } from './egards'

/** le chef à l'origine, la caméra quatre pas derrière lui, au sud */
const CHEF = [0, 0] as const
const OEIL = [0, 4] as const

/** un passant à l'arrêt, ou qui marche vers `but` ; rend sa course, un point tous les vingtièmes de seconde */
function suivre(x: number, z: number, but: readonly [number, number] | null, s: number): [number, number][] {
  const l: [number, number][] = []
  for (let t = 0; t < s; t += 0.05) {
    const d = but ? Math.hypot(but[0] - x, but[1] - z) : 0
    const cap = but && d > 0.1 ? ([(but[0] - x) / d, (but[1] - z) / d] as const) : null
    const [vx, vz] = seRanger([x, z], cap, CHEF, OEIL)
    x += (vx + (cap ? cap[0] * 1.2 : 0)) * 0.05
    z += (vz + (cap ? cap[1] * 1.2 : 0)) * 0.05
    l.push([x, z])
  }
  return l
}

describe('les passants autour du chef', () => {
  it('personne ne reste entre la caméra et lui', () => {
    for (const x of [-0.5, -0.1, 0, 0.3])
      for (const z of [0.4, 1.5, 3, 4.2]) {
        const [fx, fz] = suivre(x, z, null, 2).at(-1)!
        expect(Math.abs(fx) > 0.7 || fz < 0, `parti de ${x}, ${z}, il finit en ${fx.toFixed(2)}, ${fz.toFixed(2)}`).toBe(true)
      }
  })
  it('qui vient droit sur lui le contourne et arrive', () => {
    const l = suivre(0, -6, [0, 9], 20)
    expect(Math.min(...l.map(([x, z]) => Math.hypot(x, z)))).toBeGreaterThan(0.45)
    expect(Math.hypot(l.at(-1)![0], l.at(-1)![1] - 9)).toBeLessThan(0.3)
  })
  it('qui passe à côté ou se tient devant lui n’est pas dérangé', () => {
    expect(seRanger([3, 1], [0, 1], CHEF, OEIL)).toEqual([0, 0])
    expect(seRanger([0.4, -1.8], null, CHEF, OEIL)).toEqual([0, 0])
  })
  it('on salue un instant, on écoute plus longtemps, et l’on finit par repartir', () => {
    const attente = (vise: boolean): number => {
      const s = new Saluts()
      let n = 0
      for (let t = 0; t < 60; t += 0.1) if (s.saluer('a', 1, vise, 0.1)) n += 0.1
      return n
    }
    expect(attente(false)).toBeCloseTo(1.1, 0)
    expect(attente(true)).toBeCloseTo(6, 0)
  })
  it('revenu plus tard, il salue de nouveau', () => {
    const s = new Saluts()
    for (let i = 0; i < 30; i++) s.saluer('a', 1, false, 0.1)
    expect(s.saluer('a', 1, false, 0.1)).toBe(false)
    for (let i = 0; i < 300; i++) s.saluer('a', 9, false, 0.1)
    expect(s.saluer('a', 1, false, 0.1)).toBe(true)
  })
})
