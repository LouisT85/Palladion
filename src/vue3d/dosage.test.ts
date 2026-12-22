import { describe, expect, it } from 'vitest'
import { Dosage, ECHELONS } from './dosage'

/** une carte d'une puissance donnée : son temps suit le palier et le nombre de pixels */
function carte(force: number, chrono = true) {
  const m = { qualite: 3, force: false, gpu: null as number | null, regler: (q: number) => void (m.qualite = q), oublierMesures: () => void (m.gpu = null) }
  const d = new Dosage(m)
  const e = { force, d, m, changements: 0 }
  const jouer = (s: number) => {
    for (let t = 0; t < s; ) {
      const [q, k] = ECHELONS[Math.max(0, d.echelon)]
      const ms = ((2 + q * 1.3) * k * k * 2) / e.force
      const avant = d.echelon
      if (chrono) m.gpu = ms
      const image = Math.ceil(ms / 16.67) * 16.67
      d.doser(image)
      if (avant >= 0 && avant !== d.echelon) e.changements++
      t += image / 1000
    }
  }
  return { ...e, jouer, poser: (f: number) => (e.force = f), bouge: () => e.changements }
}

describe('le réglage automatique', () => {
  it('une carte puissante monte au plus beau et n’en bouge plus', () => {
    const c = carte(3)
    c.jouer(60)
    expect(c.d.echelon).toBe(0)
  })
  it('une gêne passagère ne condamne pas la partie', () => {
    const c = carte(3)
    c.jouer(30)
    c.poser(0.25)
    c.jouer(20)
    expect(c.d.echelon).toBeGreaterThan(2)
    c.poser(3)
    c.jouer(120)
    expect(c.d.echelon).toBe(0)
  })
  it('une carte trop juste ne fait pas la navette : elle retente de moins en moins', () => {
    const c = carte(0.62)
    c.jouer(300)
    const a = c.bouge()
    c.jouer(600)
    expect(c.bouge() - a).toBeLessThanOrEqual(6)
  })
  it('sans chronomètre de carte, on descend sans jamais remonter', () => {
    const c = carte(0.4, false)
    c.jouer(30)
    const bas = c.d.echelon
    expect(bas).toBeGreaterThan(2)
    c.poser(5)
    c.jouer(200)
    expect(c.d.echelon).toBe(bas)
  })
  it('un palier imposé ne bouge pas', () => {
    const c = carte(0.2)
    c.m.force = true
    c.jouer(20)
    expect(c.bouge()).toBe(0)
  })
})
