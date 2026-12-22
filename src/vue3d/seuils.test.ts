import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUILDING_IDS } from '../game/data'
import { batir } from './cite'
import { Atelier } from './cite/commun'
import { rangsDExercice } from './exercice'
import { Obstacles } from './obstacles'
import { Allees, Battant, porteCaserne, portesMaisons, RECUL, taillerSeuil } from './seuils'

/** les portes que `batir` perce vraiment, au ras du sol, dans le repère du monde */
function percees(b: 'caserne' | 'maisons', n: number): [number, number, number, number][] {
  const l: [number, number, number, number][] = []
  const vraie = Atelier.prototype.porte
  vi.spyOn(Atelier.prototype, 'porte').mockImplementation(function (this: Atelier, x, y, z, w = 0.8, h = 1.65, t, creux = false) {
    const p = this.m.monde([x, y, creux ? z - 0.1 : z + 0.03])
    if (p[1] < 0.1) l.push([p[0], p[2], w, h])
    return vraie.call(this, x, y, z, w, h, t, creux)
  })
  batir(b, n)
  vi.restoreAllMocks()
  return l
}

describe('les seuils', () => {
  afterEach(() => void vi.restoreAllMocks())
  it.each([2, 3, 4])('le battant couvre exactement une porte bâtie, niveau %i', (n) => {
    for (const [b, portes] of [['caserne', [porteCaserne(n)!]], ['maisons', portesMaisons(n)]] as const) {
      const vues = percees(b, n)
      for (const { bois } of portes) {
        const q = vues.find((v) => Math.hypot(v[0] - bois!.x, v[1] - bois!.z) < 0.02)
        expect(q, `${b} ${n}`).toBeDefined()
        expect([q![2], q![3]]).toEqual([bois!.w, bois!.h])
      }
    }
  })
  it('chaque seuil est dégagé', () => {
    for (const n of [1, 2, 3, 4]) {
      const o = new Obstacles(BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b as never, n).m))
      for (const [i, p] of [porteCaserne(n)!, ...portesMaisons(n)].entries()) {
        expect(o.libre(p.x, p.z, 0), `niveau ${n}, porte ${i}`).toBe(true)
        expect(Math.hypot(p.dx, p.dz)).toBeCloseTo(1)
        if (p.bois) expect(Math.hypot(p.x - p.bois.x, p.z - p.bois.z)).toBeCloseTo(RECUL)
      }
    }
  })
  it('la recrue sort de la caserne, le partant y rentre, et la porte suit', () => {
    const porte = porteCaserne(4)!
    const a = new Allees()
    const b = new Battant()
    const droit = (_x: number, _z: number, x: number, z: number) => [x, z]
    a.accorder(rangsDExercice(null, 10, false), 0, porte, droit)
    for (let i = 0; i < 10; i++) expect(a.ou(i, 0)).toBeNull()
    let avant: { x: number; z: number } | null = null
    let ferme = 0
    for (let t = 1; t < 40; t += 0.05) {
      const n = t < 20 ? 12 : 10
      a.accorder(rangsDExercice(null, n, false), t, porte, droit)
      b.avancer(0.05, a.passe(t, porte))
      for (const q of [a.ou(11, t), ...a.sortants(t)]) {
        if (!q) continue
        // nul ne passe le plan du vantail, porte close
        const d = (q.x - porte.bois!.x) * porte.dx + (q.z - porte.bois!.z) * porte.dz
        if (q.marche > 0 && Math.abs(d) < 0.15 && b.ouvert < 0.8) ferme++
      }
      const p = a.ou(11, t)
      if (p && avant) expect(Math.hypot(p.x - avant.x, p.z - avant.z)).toBeLessThan(0.1)
      avant = p
    }
    expect(ferme).toBe(0)
    expect(a.sortants(40)).toEqual([])
    expect(b.ouvert).toBe(0)
  })
  it('le battant a des planches des deux côtés', () => {
    for (const [, m] of taillerSeuil(porteCaserne(4)!.bois!)) expect(m.n).toBeGreaterThan(0)
  })
})
