import { describe, expect, it } from 'vitest'
import { choisir, couper, doser, type Etat } from './tour'

const etat = (o: Partial<Etat> = {}): Etat => ({ age: 0, repos: 6, duree: 2, reste: 1e9, ...o })

describe('le tour des ombres', () => {
  it('les cartes lourdes prennent plus d’images, et toutes tiennent leur rythme', () => {
    const poids = [360, 500, 450]
    const repos = [5, 6, 14]
    const l = doser(poids, repos)
    expect(l.reduce((s, n, i) => s + n / repos[i], 0)).toBeLessThanOrEqual(0.95)
    // aucune autre répartition possible n'a de tranche la plus lourde plus légère
    const pire = Math.max(...poids.map((p, i) => p / l[i]))
    for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) for (let c = 1; c < 6; c++) if (a / 5 + b / 6 + c / 14 <= 0.95) expect(Math.max(360 / a, 500 / b, 450 / c)).toBeGreaterThanOrEqual(pire - 1e-6)
  })
  it('quand le rythme est trop serré, chacune se peint d’un trait', () => {
    expect(doser([1, 1], [2, 2])).toEqual([1, 1])
    expect(doser([1, 1, 1], [1, 2, 4])).toEqual([1, 1, 1])
  })
  it('du ciel, un rythme à peine plus lent partage la carte la plus lourde', () => {
    expect(Math.max(...[290, 300, 170].map((p, i) => p / doser([290, 300, 170], [3, 7, 15])[i]))).toBeGreaterThan(250)
    expect(doser([290, 300, 170], [3, 7, 15], 1.04)).toEqual([2, 2, 1])
    expect(doser([660, 440, 170], [3, 5, 10], 1.04)).toEqual([2, 1, 1])
  })

  it('rien n’est dû : on se repose, sauf en marche forcée', () => {
    const l = [etat({ age: 2 }), etat({ age: 5 }), etat({ age: 3, repos: 14 })]
    expect(choisir(l)).toBe(-1)
    expect(choisir(l, true)).toBe(1)
    expect(choisir([null, null])).toBe(-1)
  })
  it('la plus en retard d’abord, mais celle qui va manquer passe devant', () => {
    expect(choisir([etat({ age: 6 }), etat({ age: 11 })])).toBe(1)
    expect(choisir([etat({ age: 1, reste: 3 }), etat({ age: 11 })])).toBe(0)
    expect(choisir([etat({ age: 1, reste: 3 }), etat({ age: 1, reste: 1 })])).toBe(1)
  })

  it('les tranches se suivent, sans rien oublier, et pèsent à peu près autant', () => {
    const poids = Array.from({ length: 60 }, (_, i) => 1 + ((i * 7) % 5))
    const fins = couper(poids, 4)
    expect(fins).toHaveLength(4)
    expect(fins[3]).toBe(60)
    const parts = fins.map((f, i) => poids.slice(i ? fins[i - 1] : 0, f).reduce((s, p) => s + p, 0))
    const juste = parts.reduce((s, p) => s + p, 0) / 4
    for (const p of parts) expect(Math.abs(p - juste)).toBeLessThan(6)
    expect(couper([], 3)).toEqual([0, 0, 0])
    expect(couper([5], 3)[2]).toBe(1)
  })
})
