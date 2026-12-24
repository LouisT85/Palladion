import { describe, expect, it } from 'vitest'
import { Ouverture, PATIENCE } from './ouverture'

describe('le rideau', () => {
  it('attend les modèles de loin, mais pas indéfiniment', () => {
    const o = new Ouverture('On bâtit…')
    expect(o.tailler(1000, 40, 12000)).toBe(false)
    expect(o.tailler(6000, 10, 12000)).toBe(false)
    expect(o.tailler(6100, 0, 12000)).toBe(true)
    const lent = new Ouverture('On bâtit…')
    expect(lent.tailler(1000, 40, 12000)).toBe(false)
    expect(lent.tailler(13000, 39, 12000)).toBe(true)
    expect(new Ouverture('').tailler(5, 40, PATIENCE.ordinateur)).toBe(true)
  })
  it('la jauge ne recule jamais, et dit chaque étape', () => {
    const o = new Ouverture('On bâtit…')
    const vues: number[] = []
    const mots = new Set<string>()
    const noter = () => {
      vues.push(o.part)
      mots.add(o.mot)
    }
    for (let t = 0; t < 9000; t += 500) (o.chantier(t), noter())
    for (const [i, r] of [30, 60, 40, 12, 3].entries()) (o.tailler(9000 + i * 100, r, 25000), noter())
    for (let i = 0; i < 25; i++) (o.mesurer(), noter())
    expect(vues.every((v, i) => !i || v >= vues[i - 1])).toBe(true)
    expect(vues.at(-1)).toBeGreaterThan(0.9)
    expect(vues.at(-1)).toBeLessThanOrEqual(1)
    expect(mots.size).toBe(3)
  })
})
