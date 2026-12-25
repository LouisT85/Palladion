import { describe, expect, it } from 'vitest'
import { PATIENCE, Vies } from './vies'

describe('la vie que l’on voit', () => {
  it('ne baisse que lorsqu’un coup porte à l’écran', () => {
    const v = new Vies()
    v.dire('donjon', 1)
    v.dire('donjon', 0.8)
    v.avancer(0.5)
    expect(v.vue('donjon')).toBe(1)
    expect(v.doit('donjon')).toBeCloseTo(0.2)
    expect(v.porter('donjon', 0.05)).toBeCloseTo(0.05)
    expect(v.vue('donjon')).toBeCloseTo(0.95)
    expect(v.porter('donjon')).toBeCloseTo(0.15)
    expect(v.vue('donjon')).toBeCloseTo(0.8)
    // un coup de plus ne coûte rien que le moteur n'ait compté
    expect(v.porter('donjon')).toBe(0)
  })
  it('finit par rejoindre le moteur si personne ne montre le coup', () => {
    const v = new Vies()
    v.dire('a', 1)
    v.dire('a', 0)
    for (let t = 0; t < PATIENCE - 0.1; t += 0.05) v.avancer(0.05)
    expect(v.vue('a')).toBe(1)
    for (let t = 0; t < 2.5; t += 0.05) v.avancer(0.05)
    expect(v.vue('a')).toBe(0)
  })
  it('montre un soin tout de suite, et laisse fondre la traîne après le coup', () => {
    const v = new Vies()
    v.dire('a', 0.5)
    v.dire('a', 0.9)
    expect(v.vue('a')).toBe(0.9)
    v.dire('a', 0.4)
    v.porter('a')
    expect(v.traine('a')).toBeCloseTo(0.9)
    v.avancer(0.2)
    expect(v.traine('a')).toBeCloseTo(0.9)
    for (let i = 0; i < 60; i++) v.avancer(0.05)
    expect(v.traine('a')).toBeCloseTo(0.4)
    expect(v.touche('a')).toBeCloseTo(3.2)
  })
  it('un compte faux vaut zéro, un inconnu est intact', () => {
    const v = new Vies()
    v.dire('a', NaN)
    expect(v.vue('a')).toBe(0)
    expect(v.vue('b')).toBe(1)
    expect(v.touche('b')).toBe(Infinity)
  })
})
