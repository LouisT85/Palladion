import { beforeEach, describe, expect, it } from 'vitest'
import { Dosage, ECHELONS, tailler } from './dosage'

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
  beforeEach(() => localStorage.clear())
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
  it('sans chronomètre de carte, on descend, puis on remonte par essais', () => {
    const c = carte(0.4, false)
    c.jouer(30)
    expect(c.d.echelon).toBeGreaterThan(2)
    c.poser(5)
    c.jouer(400)
    expect(c.d.echelon).toBe(0)
  })
  it('une lenteur qui ne vient pas de la carte ne coûte pas la finesse', () => {
    // un téléphone puissant, mais tenu à trente images par la chaleur ou l'économie d'énergie
    const c = carte(3, false)
    c.jouer(20)
    const avant = c.d.echelon
    let bas = 0
    let total = 0
    for (let t = 0; t < 600; t += 1 / 30) {
      c.d.doser(1000 / 30)
      total++
      if (c.d.echelon > avant + 1) bas++
    }
    expect(c.d.echelon).toBeLessThanOrEqual(avant + 1)
    expect(bas / total).toBeLessThan(0.12)
  })
  it('une carte vraiment faible descend, elle, jusqu’à tenir la cadence', () => {
    const c = carte(0.16, false)
    c.jouer(60)
    expect(c.d.echelon).toBeGreaterThan(5)
    expect(c.d.duree).toBeLessThan(23)
  })
  it('sans chronomètre et trop juste, les essais s’espacent', () => {
    const c = carte(0.62, false)
    c.jouer(300)
    const a = c.bouge()
    c.jouer(600)
    expect(c.bouge() - a).toBeLessThanOrEqual(6)
  })
  it('la qualité choisie tient et se retrouve à la visite suivante', () => {
    const c = carte(3)
    c.jouer(5)
    c.d.choisir('sobre')
    c.jouer(60)
    expect(c.d.echelon).toBe(6)
    const d = carte(3)
    d.jouer(30)
    expect(d.d.echelon).toBe(6)
    d.d.choisir('auto')
    d.jouer(60)
    expect(d.d.echelon).toBe(0)
  })
  it('la toile d’un écran très dense suit la finesse, celle d’un écran courant ne bouge pas', () => {
    expect(tailler(400, 800, 1, 3.5)).toEqual([800, 1600, 1])
    expect(tailler(400, 800, 1.5, 3.5)).toEqual([1200, 2400, 1])
    const [w, , k] = tailler(1600, 900, 1.5, 1)
    expect([w, k]).toEqual([1600, 1.5])
    const [a, b, q] = tailler(1600, 900, 1.5, 2)
    expect(a * b * q * q).toBeLessThan(4.7e6)
  })
  it('chaque vue garde son échelon : le ciel ne dicte pas sa finesse au chef', () => {
    const c = carte(0.16, false)
    c.jouer(60)
    const ciel = c.d.echelon
    expect(ciel).toBeGreaterThan(5)
    // derrière le chef, la même carte a de la marge
    c.d.regarder('pied')
    c.poser(3)
    expect(c.d.echelon).toBeLessThan(3)
    c.jouer(60)
    const chef = c.d.echelon
    c.d.regarder('ciel')
    c.poser(0.16)
    expect(c.d.echelon).toBe(ciel)
    c.d.regarder('pied')
    expect(c.d.echelon).toBe(chef)
  })
  it('à la visite suivante, on repart de l’échelon qui tenait', () => {
    const c = carte(0.16, false)
    c.jouer(90)
    const d = carte(0.16, false)
    d.jouer(0.1)
    expect(d.d.echelon).toBe(c.d.echelon)
    localStorage.setItem('palladion-finesse', '{"ciel":99}')
    const e = carte(3)
    e.jouer(0.1)
    expect(e.d.echelon).toBe(2)
  })
  it('une image qui rame vraiment descend deux fois plus vite', () => {
    const c = carte(3, false)
    c.d.doser(16)
    for (let i = 0; i < 50; i++) c.d.doser(90)
    expect(c.d.echelon).toBe(4)
  })
  it('un palier imposé ne bouge pas', () => {
    const c = carte(0.2)
    c.m.force = true
    c.jouer(20)
    expect(c.bouge()).toBe(0)
  })
})
