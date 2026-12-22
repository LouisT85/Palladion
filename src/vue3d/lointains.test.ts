import { describe, expect, it } from 'vitest'
import { creuser, DE, evaser, JONCTION, lointain, scamandre, versFleuve } from './horizon'
import { FOYERS, batirCampagne, maillerHorizon, parcellaire, reboiser } from './lointains'
import { type Maillage } from './maillage'
import { auLarge, lit, Y_EAU } from './terrain'

describe('la campagne et l’horizon', () => {
  it('le relief où l’on joue n’en sait rien', () => {
    for (let a = 0; a < 6.28; a += 0.13)
      for (const r of [0, 30, 60, 84, DE]) {
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
        expect(lointain(x, z, r)).toBe(0)
        expect(creuser(evaser(1.23, x, z, r), x, z, r)).toBe(1.23)
      }
  })

  it('l’Ida domine tout, au nord, et la mer reste ouverte au couchant', () => {
    let haut = 0
    let ou = [0, 0]
    for (let x = -500; x <= 500; x += 8)
      for (let z = -440; z <= 440; z += 8) {
        const h = lit(x, z)
        expect(Number.isFinite(h)).toBe(true)
        if (h > haut) [haut, ou] = [h, [x, z]]
        if (auLarge(x, z) > 15) expect(h).toBeLessThan(Y_EAU)
      }
    expect(haut).toBeGreaterThan(85)
    expect(ou[1]).toBeLessThan(-240)
    expect(Math.abs(ou[0])).toBeLessThan(110)
  })

  it('le Scamandre descend jusqu’à la mer, et son lit est creusé partout', () => {
    const l = scamandre()
    l.forEach((p, i) => {
      if (i) expect(p.y).toBeLessThanOrEqual(l[i - 1].y + 0.02)
      if (Math.hypot(p.x, p.z) > DE + 12) expect(lit(p.x, p.z)).toBeLessThan(p.y - 0.5)
    })
    const f = l[l.length - 1]
    expect(auLarge(f.x, f.z)).toBeGreaterThan(-8)
  })

  it('le maillage de l’horizon épouse celui de la plaine à leur jonction', () => {
    const l = [...maillerHorizon()].filter((m): m is Maillage => !!m)
    expect(l.reduce((s, m) => s + m.n, 0)).toBeLessThan(90_000)
    let bord = 0
    for (const m of l) {
      const o = m.tampon()
      const s = new Float32Array(o.buffer, o.byteOffset, m.n * 8)
      for (let i = 0; i < m.n; i++) {
        const [x, y, z] = s.subarray(i * 8, i * 8 + 3)
        const r = Math.hypot(x, z)
        if (r > JONCTION + 0.01) continue
        bord++
        // sur la corde entre deux rayons, le sol peut s'écarter un peu de sa formule, jamais d'un pas
        expect(Math.abs(y - lit(x, z))).toBeLessThan(0.35)
      }
    }
    expect(bord).toBeGreaterThan(400)
  })

  it('on ne sème ni dans l’eau ni dans la plaine, et les arbres d’en deçà ne bougent pas', () => {
    for (const q of parcellaire()) for (const [x, z] of q.p) expect(Math.hypot(x, z) > DE && auLarge(x, z) < 0 && versFleuve(x, z).d > 6).toBe(true)
    const un = (x: number, z: number) => [x, lit(x, z), z, 0, 1, 1, 1, 1, 0, 0, 0, 0]
    const venus = { pin: new Float32Array([...un(50, -40), ...un(30, 60), ...un(178, -40)]) }
    const v = reboiser(venus)
    expect([...v.semis.pin.subarray(0, 24)]).toEqual([...venus.pin.subarray(0, 24)])
    for (const t of [...Object.values(v.semis), ...Object.values(v.loin)])
      for (let i = 0; i < t.length; i += 12) {
        const [x, y, z] = t.subarray(i, i + 3)
        if (Math.hypot(x, z) <= DE) continue
        expect(y).toBeGreaterThan(Y_EAU)
        expect(Math.abs(y - lit(x, z))).toBeLessThan(0.1)
        const f = versFleuve(x, z)
        expect(f.d).toBeGreaterThan(f.l)
      }
  })

  it('les deux hameaux fument, le temple et la tour sont debout', () => {
    const c = batirCampagne()
    expect(Object.values(c).reduce((s, m) => s + m.n, 0)).toBeGreaterThan(8000)
    expect(FOYERS.length).toBeGreaterThan(2)
    for (const [x, y, z] of FOYERS) expect(y).toBeGreaterThan(lit(x, z) + 3)
  })
})
