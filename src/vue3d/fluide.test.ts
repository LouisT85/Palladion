import { afterEach, describe, expect, it, vi } from 'vitest'
import { COLS, Drape, RANGS } from './drape'
import { coin, TAPIS } from './gazon'
import { lireManette } from './manette'
import { Obstacles } from './obstacles'
import { Regard, ressort } from './regard'

const DT = 1 / 60
/** l'écart d'un angle à l'autre, ramené au demi-tour */
const ecart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

describe('la marche du chef', () => {
  it.each([1 / 30, 1 / 60, 1 / 144])('le ressort rejoint son but sans jamais le dépasser (pas de %f s)', (dt) => {
    let [x, v] = [0, 0]
    for (let t = 0; t < 1.5; t += dt) {
      ;[x, v] = ressort(x, v, 1, 0.2, dt)
      expect(x).toBeLessThanOrEqual(1.0001)
    }
    expect(x).toBeCloseTo(1, 2)
  })

  it('un demi-tour brusque ne fait sauter ni la caméra ni le corps', () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    for (let i = 0; i < 120; i++) r.camera(DT, 1.7)
    let oeil = r.camera(DT, 1.7).oeil
    let corps = r.corps
    let [saut, tour, loin] = [0, 0, 0]
    const depart = [r.px, r.pz]
    for (let i = 0; i < 360; i++) {
      r.touches.clear()
      r.touches.add(i < 120 ? 'KeyW' : i < 240 ? 'KeyS' : 'KeyA')
      const c = r.camera(DT, 1.7).oeil
      saut = Math.max(saut, Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2]) / DT)
      tour = Math.max(tour, ecart(r.corps, corps) / DT)
      loin = Math.max(loin, Math.hypot(r.px - depart[0], r.pz - depart[1]))
      oeil = c
      corps = r.corps
    }
    expect(loin).toBeGreaterThan(3)
    expect(saut).toBeLessThan(20)
    expect(tour).toBeLessThan(10.5)
  })
})

describe('le gazon', () => {
  it('le tapis avance d’une case à la fois : un brin reste où il a poussé', () => {
    for (const t of TAPIS.flat()) {
      let avant = coin(t, 0, 0, 1, 0)
      for (let x = 0; x < 2; x += t.pas / 3) {
        const c = coin(t, x, 0, 1, 0)
        expect(c[0] - avant[0]).toBeGreaterThanOrEqual(0)
        expect(c[0] - avant[0]).toBeLessThanOrEqual(1)
        expect(c[1]).toBe(avant[1])
        avant = c
      }
    }
  })
  it('l’œil reste toujours sur le tapis, et le palier le plus sobre n’en a pas', () => {
    expect(TAPIS[0]).toHaveLength(0)
    for (const t of TAPIS.flat())
      for (let a = 0; a < 6.28; a += 0.3) {
        const [x, z] = coin(t, 10, -4, Math.cos(a), Math.sin(a))
        for (const [o, c] of [[10, x], [-4, z]]) {
          expect(o).toBeGreaterThan(c * t.pas)
          expect(o).toBeLessThan((c + t.n) * t.pas)
        }
      }
  })
})

describe('la cape', () => {
  const bas = (d: Drape) => [...d.ecarts.slice((RANGS - 1) * COLS * 4)]
  it('au repos elle pend droit, sans trembler', () => {
    const d = new Drape()
    for (let i = 0; i < 300; i++) d.avancer([0, 0, 0], 0.4, 1.06, 0, DT)
    const a = bas(d)
    d.avancer([0, 0, 0], 0.4, 1.06, 0, DT)
    a.forEach((v, i) => {
      expect(Math.abs(v)).toBeLessThan(0.08)
      expect(Math.abs(v - bas(d)[i])).toBeLessThan(0.004)
    })
  })
  it('elle traîne à la course, se rabat à l’arrêt et n’entre jamais dans le dos', () => {
    const d = new Drape()
    let z = 0
    const milieu = () => bas(d)[4 + 2]
    for (let i = 0; i < 120; i++) d.avancer([0, 0, (z += 6 * DT)], 0, 1.06, 0, DT)
    const course = milieu()
    expect(course).toBeLessThan(-0.15)
    for (let i = 0; i < 180; i++) {
      d.avancer([0, 0, z], 0, 1.06, 0, DT)
      for (let k = 2; k < d.ecarts.length; k += 4) expect(d.ecarts[k]).toBeLessThan(0.02)
    }
    expect(milieu()).toBeGreaterThan(course / 3)
  })
  it.each([1 / 30, 1 / 60, 1 / 75, 1 / 144])('au pas elle tombe jusqu’aux mollets, quelle que soit la cadence (%f s)', (dt) => {
    const d = new Drape()
    let haut = 0
    for (let t = 0, i = 0, z = 0; t < 4; t += dt, i++) {
      // une cadence n'est jamais tout à fait régulière
      const e = dt * (1 + 0.25 * Math.sin(i * 2.1))
      d.avancer([0, 0, (z += 2.6 * e)], 0, 1.06, 0, e)
      if (t > 1.6) haut = Math.max(haut, bas(d)[5])
    }
    expect(haut).toBeLessThan(0.12)
  })
  it('un virage la rejette de côté, un saut dans l’espace ne la déchire pas', () => {
    const d = new Drape()
    for (let i = 0; i < 60; i++) d.avancer([0, 0, 0], 0, 1.06, 0, DT)
    const x = bas(d)[4]
    for (let i = 1; i <= 15; i++) d.avancer([0, 0, 0], i * 0.12, 1.06, 0, DT)
    expect(Math.abs(bas(d)[4] - x)).toBeGreaterThan(0.03)
    d.avancer([40, 3, -9], 2, 1.06, 2.8, DT)
    for (const v of d.ecarts) expect(Math.abs(v)).toBeLessThan(0.03)
    // elle retombe en place, sans être rejetée par le dos
    for (let i = 0; i < 90; i++) {
      d.avancer([40, 3, -9], 2, 1.06, 0, DT)
      expect(bas(d)[5]).toBeLessThan(0.06)
    }
  })
})

describe('la manette', () => {
  const brancher = (axes: number[], ...boutons: number[]) =>
    vi.stubGlobal('navigator', { getGamepads: () => [null, { connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: boutons.includes(i) })) }] })
  afterEach(() => vi.unstubAllGlobals())
  const vitesse = () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    let v = 0
    for (let i = 0; i < 90; i++) {
      const [x, z] = [r.px, r.pz]
      lireManette(r, DT, true)
      r.camera(DT, 1.7)
      v = Math.hypot(r.px - x, r.pz - z) / DT
    }
    return v
  }
  it('le stick dose le pas, la gâchette fait courir, le jeu mécanique ne compte pas', () => {
    brancher([0.05, -0.1, 0, 0])
    expect(vitesse()).toBe(0)
    brancher([0, -0.55, 0, 0])
    expect(vitesse()).toBeCloseTo(1.28, 1)
    brancher([0, -1, 0, 0])
    expect(vitesse()).toBeCloseTo(2.6, 1)
    brancher([0, -1, 0, 0], 7)
    expect(vitesse()).toBeCloseTo(6, 1)
  })
  it('un bouton tenu ne vaut qu’un appui, et rien ne passe sous une fenêtre', () => {
    const vus: string[] = []
    const note = (e: KeyboardEvent) => vus.push(e.code)
    window.addEventListener('keydown', note)
    const r = new Regard()
    r.mode = 'pied'
    brancher([0, -1, 0, 0], 2)
    for (let i = 0; i < 5; i++) lireManette(r, DT, true)
    expect(vus).toEqual(['KeyE'])
    lireManette(r, DT, false)
    expect(r.pousse).toEqual([0, 0])
    window.removeEventListener('keydown', note)
  })
})
