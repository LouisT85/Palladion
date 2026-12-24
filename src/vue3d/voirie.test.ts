import { describe, expect, it } from 'vitest'
import { alea } from '../components/map/alea'
import { ROUTES } from './terrain'
import { abords, courbe, ecart } from './voirie'

describe('le plus proche point d’une route', () => {
  it('elle dit de quel côté l’on se tient', () => {
    const l = courbe([[0, 0], [10, 0], [20, 0]])
    expect(ecart(l, 5, 2)).toMatchObject({ cote: 1 })
    expect(ecart(l, 5, -2)).toMatchObject({ cote: -1 })
    expect(ecart(l, 5, 2).d).toBeCloseTo(2, 1)
  })

  it.each([1.1, 1.6, 2.6, 4])('ranger la route par cases ne change pas la réponse, à moins de %s m', (r) => {
    const R = alea(77)
    const routes = ROUTES.map((q) => courbe(q, 0.4))
    const pres = abords(routes, r)
    let oui = 0
    for (let k = 0; k < 6000; k++) {
      // au loin, puis tout contre la route, où l'erreur se verrait
      const l = routes[Math.floor(R() * routes.length)]
      const p = l[Math.floor(R() * l.length)]
      const [x, z] = k % 3 ? [p.x + (R() - 0.5) * 3 * r, p.z + (R() - 0.5) * 3 * r] : [(R() - 0.5) * 240, (R() - 0.5) * 240]
      const vrai = routes.some((q) => ecart(q, x, z).d <= r)
      oui += +vrai
      expect(pres(x, z)).toBe(vrai)
    }
    expect(oui).toBeGreaterThan(1500)
  })
})
