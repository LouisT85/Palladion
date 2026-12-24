import { describe, expect, it } from 'vitest'
import { champ } from './champ'
import { couvre, marge, type Cascade } from './cascade'
import moteur from './moteur.ts?raw'

const carte = (o: Partial<Cascade> = {}): Cascade => ({ vp: new Float32Array(16), r: 23, x: 0, y: 0, z: 0, quand: 0, fixe: true, couche: 0, champ: champ([0, 0, 0], [0, 0, -1], 1, 1), lum: new Float32Array(16), ...o })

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
    // à pied, une carte peinte du ciel n'a rien laissé en réserve : elle ne passe pas pour une carte « encore bonne »
    expect(moteur).toMatch(/!\(\(couvre\(v, r, m, fixe\) && reste > 0\) \|\| \([^\n]*\(!fixe \|\| v\.fixe\)\)\)/)
    expect(moteur).toMatch(/if \(this\.cascades\[0\]\.fixe && vues\[0\]\.fixe\) this\.reprendreOmbre/)
    expect(moteur).toMatch(/quand: this\.image, fixe, couche/)
  })

  it('on sait combien elle déborde encore', () => {
    expect(marge(carte({ r: 23 }), 20, [0, 0, 0])).toBe(3)
    expect(marge(carte({ r: 23 }), 20, [3, 4, 0])).toBe(-2)
  })
})
