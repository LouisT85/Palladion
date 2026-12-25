import { describe, expect, it } from 'vitest'
import { File12 } from './file'
import { perspective, produit, projeter, regarder, type V3 } from './maths'
import { FS_ELAN, Mouvements, PAR_HOMME, type Troupe } from './mouvement'

const vue = (oeil: V3, cible: V3) => produit(perspective(0.95, 2, 0.1, 900), regarder(oeil, cible))
const troupe = (...l: V3[]): Troupe => {
  const f = new File12()
  for (const [x, y, z] of l) f.mettre(x, y, z, 0, [1, 1, 1])
  return { v: f.d.slice(0, f.n * 12), nb: f.n, boite: [-0.4, 0, -0.4, 0.4, 1.9, 0.9] }
}
const lire = (d: Float32Array) => Array.from({ length: d.length / PAR_HOMME }, (_, i) => [...d.subarray(i * PAR_HOMME, (i + 1) * PAR_HOMME)])

describe('d’où vient chaque homme', () => {
  const ici = vue([0, 6, 20], [0, 1, 0])
  it('dit à la carte le chemin fait à l’écran, dans le sens du passé', () => {
    const m = new Mouvements()
    m.suivre([['a', troupe([0, 0, 0])]], ici, ici)
    const [h] = lire(m.suivre([['a', troupe([0.1, 0, 0])]], ici, ici))
    const [avant, apres] = [projeter(ici, [0, 0.95, 0]), projeter(ici, [0.1, 0.95, 0])]
    expect(h[4]).toBeCloseTo((avant[0] - apres[0]) / 2, 5)
    expect(h[4]).toBeLessThan(0)
    expect(h[6]).toBeCloseTo(apres[3], 4)
    expect(h[7]).toBe(1)
    // le rectangle couvre l'homme, des pieds à la tête
    for (const y of [0, 1.9]) {
      const p = projeter(ici, [0.1, y, 0])
      expect(Math.abs(p[0] - h[0])).toBeLessThan(h[2])
      expect(Math.abs(p[1] - h[1])).toBeLessThan(h[3])
    }
  })
  it('un regard qui tourne n’est pas un homme qui marche', () => {
    const m = new Mouvements()
    m.suivre([['a', troupe([0, 0, 0])]], ici, ici)
    const [h] = lire(m.suivre([['a', troupe([0, 0, 0])]], vue([1, 6, 20], [0, 1, 0]), ici))
    expect([h[4], h[5], h[7]]).toEqual([0, 0, 0.5])
    expect(m.bouge).toBe(false)
  })
  it('retrouve chacun quand les rangs se mêlent, et n’invente pas de passé à qui vient d’arriver', () => {
    const m = new Mouvements()
    m.suivre([['a', troupe([0, 0, 0], [3, 0, 0], [6, 0, 0])]], ici, ici)
    const l = lire(m.suivre([['a', troupe([6.1, 0, 0], [0.1, 0, 0], [3.1, 0, 0], [-5, 0, 0])]], ici, ici))
    expect(l).toHaveLength(3)
    for (const h of l) expect(h[4]).toBeCloseTo(l[0][4], 3)
  })
  it('range du plus loin au plus près : celui de devant a le dernier mot', () => {
    const m = new Mouvements()
    const t = troupe([0, 0, 5], [0, 0, -8], [0, 0, 0])
    m.suivre([['a', t]], ici, ici)
    const l = lire(m.suivre([['a', t]], ici, ici)).map((h) => h[6])
    expect(l).toEqual([...l].sort((a, b) => b - a))
  })
  it('laisse de côté les flèches, et qui est hors du champ ou contre l’œil', () => {
    const m = new Mouvements()
    const t: [string, Troupe][] = [['fleche', troupe([0, 1, 0])], ['a', troupe([0, 0, 60], [200, 0, 0], [0, 5, 20])]]
    m.suivre(t, ici, ici)
    expect(m.suivre(t, ici, ici)).toHaveLength(0)
  })
  it('dit à partir de quelle distance les gens tiennent dans la part d’écran qu’on leur donne', () => {
    const m = new Mouvements()
    const t = { ...troupe([0, 0, 12], [0, 0, 0], [0, 0, -20]), menu: true }
    m.suivre([['a', t], ['bateau', troupe([0, 0, -40])]], ici, ici)
    // tout tient : aucun n'est trop près ; rien ne tient : pas même le plus lointain
    expect(m.des(1)).toBe(0)
    expect(m.des(0)).toBeCloseTo(projeter(ici, [0, 0.95, -20])[3], 3)
    const [pres, loin] = [m.des(0.04), m.des(0.004)]
    expect(pres).toBeLessThan(loin)
    expect(pres).toBeGreaterThan(0)
  })
  it('ne marque que ce qui montre quelqu’un, à sa distance', () => {
    expect(FS_ELAN).toMatch(/f\.w>\.5.*abs\(f\.x-vElan\.z\)>.*discard/)
    expect(FS_ELAN).not.toMatch(/\btexture\(/)
  })
})
