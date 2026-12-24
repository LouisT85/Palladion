import { describe, expect, it } from 'vitest'
import { couvre, type Cascade } from './cascade'
import moteur from './moteur.ts?raw'

const carte = (o: Partial<Cascade> = {}): Cascade => ({ vp: new Float32Array(16), r: 23, x: 0, y: 0, z: 0, quand: 0, fixe: true, ...o })

describe('une carte d’ombre qui ressert', () => {
  it('ressert tant qu’elle couvre ce que l’on regarde', () => {
    expect(couvre(carte(), 20, [2, 1, 0], true)).toBe(true)
    expect(couvre(carte(), 20, [9, 0, 0], true)).toBe(false)
    expect(couvre(carte(), 20, [0, 0, 120], true)).toBe(false)
    expect(couvre(carte({ r: 60 }), 20, [0, 0, 0], true)).toBe(false)
  })

  // le défaut du 24 décembre 2026 : une partie rouverte vue du ciel, puis le chef ; la réserve était vide
  it('peinte du ciel, elle ne ressert pas au chef : sa réserve est vide', () => {
    expect(couvre(carte({ fixe: false }), 20, [0, 0, 0], true)).toBe(false)
    expect(couvre(carte({ fixe: false }), 20, [0, 0, 0], false)).toBe(true)
    expect(couvre(undefined, 20, [0, 0, 0], true)).toBe(false)
  })

  it('le moteur ne reprend la réserve qu’après s’en être assuré', () => {
    expect(moteur).toMatch(/couvre\(v, r, m, fixe\) \? repos\[i\] : enHaut \? nb : 2 \* i/)
    expect(moteur).toMatch(/this\.cascades\[i\] = \{[^}]*\bfixe \}/)
  })
})
