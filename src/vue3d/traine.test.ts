import { describe, expect, it } from 'vitest'
import { DEPLACEMENT } from './animation'
import { Traine } from './traine'

describe('la cape du chef', () => {
  it('ondule sans à-coup quand l’allure change, même après des heures de jeu', () => {
    const c = new Traine()
    for (let i = 0; i < 60 * 600; i++) c.avancer(1 / 60, 0.8, 0)
    let pire = 0
    for (let i = 0; i < 600; i++) {
      const avant = c.phase
      // on part, on s'arrête, on sprinte
      c.avancer(1 / 60, [0, 1.1, 1.5][Math.floor(i / 40) % 3], 0)
      const d = c.phase - avant
      pire = Math.max(pire, Math.abs(Math.sin(d / 2) * 2))
    }
    expect(pire).toBeLessThan(0.15)
  })
  it('suit le corps avec retard et retombe au repos', () => {
    const c = new Traine()
    c.avancer(1 / 60, 1.2, 0)
    expect(c.v).toBeLessThan(0.1)
    for (let i = 0; i < 90; i++) c.avancer(1 / 60, 1.2, 0)
    expect(c.v).toBeGreaterThan(1.1)
    for (let i = 0; i < 240; i++) c.avancer(1 / 60, 0, 0)
    expect(c.v).toBeLessThan(0.01)
  })
  it('se déporte dans les virages, sans sauter au passage de pi à -pi', () => {
    const c = new Traine()
    c.avancer(1 / 60, 1, Math.PI - 0.01)
    c.avancer(1 / 60, 1, -Math.PI + 0.01)
    expect(c.roulis).toBeGreaterThan(0)
    expect(c.roulis).toBeLessThan(0.02)
  })
  it('aucune étoffe ne multiplie le temps par l’allure dans le shader', () => {
    expect(DEPLACEMENT).not.toMatch(/uT\*\([^)]*\bv\b/)
  })
})
