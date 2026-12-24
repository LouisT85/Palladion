import { describe, expect, it } from 'vitest'
import type { Boite } from './morceaux'
import { coteDe, Hauteurs, NIVEAUX, pointDe, Registre, viser, type Carreau, type Regardant } from './peau'

const terre = (...b: [number, number, number, number, number, number][]): Hauteurs => {
  const h = new Hauteurs()
  for (const q of b) h.noter(...q)
  return h
}
const plaine = () => terre([-1040, -2, -1040, 1040, 0, 1040])
/** un regard vers le nord, large de tant : ce qui est derrière l'œil ne se voit pas */
const devant = (oeil: readonly number[], large: number) => (b: Boite) => {
  const loin = oeil[2] - b[2]
  if (loin < 0) return false
  return b[0] < oeil[0] + loin * large && b[3] > oeil[0] - loin * large
}
const tout = () => true
const nord = (oeil: readonly number[], finesse: number, lectures = 4): Regardant => ({ oeil: oeil as [number, number, number], avant: [0, 0, -1], finesse, lectures })
/** le cadre d'un téléphone couché, l'œil penché de tant vers le sol */
const cadre = (oeil: readonly number[], site: number, demi: number, points: number): [Regardant, (b: Boite) => boolean] => {
  const av: [number, number, number] = [0, Math.sin(site), -Math.cos(site)]
  const haut = [0, Math.cos(site), Math.sin(site)]
  const [th, tl] = [Math.tan(demi), Math.tan(demi) * (1560 / 656)]
  const plans = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [a, b * haut[1], b * haut[2]].map((v, k) => av[k] * (a ? tl : th) + v))
  const vu = (b: Boite) => plans.every((p) => p[0] * (b[p[0] > 0 ? 3 : 0] - oeil[0]) + p[1] * (b[p[1] > 0 ? 4 : 1] - oeil[1]) + p[2] * (b[p[2] > 0 ? 5 : 2] - oeil[2]) > 0)
  return [{ oeil: oeil as [number, number, number], avant: av, finesse: ((2 * th) / points) * 1.25, lectures: 2 }, vu]
}

describe('la peau du sol', () => {
  it('on ne vise que ce qui se voit, et chaque point visible finit assez fin', () => {
    const oeil = [3, 2, 8] as const
    const fin = 0.0011
    const l = viser(plaine(), nord(oeil, fin), devant(oeil, 1.3))
    expect(l.length).toBeGreaterThan(80)
    for (const [x, z] of [[3, 5], [0, -10], [-20, -30], [100, -300]]) {
      const ici = l.filter((c) => Math.floor(x / coteDe(c.n)) === c.i && Math.floor(z / coteDe(c.n)) === c.j)
      const plusFin = Math.min(...ici.map((c) => c.n))
      const d = Math.hypot(x - oeil[0], z - oeil[2], 2)
      // aussi fin que l'écran, ou que ce qu'un regard rasant en laisse voir
      expect(plusFin === 0 || pointDe(plusFin) <= d * fin * Math.max(1, d / (4 * 3))).toBe(true)
      // toute la lignée est là : tant que le plus fin manque, un plus large le remplace
      expect(ici.map((c) => c.n).sort((a, b) => a - b)).toEqual(Array.from({ length: NIVEAUX - plusFin }, (_, k) => k + plusFin))
    }
    expect(l.some((c) => c.j * coteDe(c.n) > 8)).toBe(false)
  })

  it('un téléphone tient dans ses six cent quarante carreaux, à pied comme du ciel', () => {
    for (const v of [cadre([3, 2, 8], -0.22, 0.475, 656), cadre([-7, 45, 95], -0.44, 0.34, 656), cadre([-7, 85, 40], -1.1, 0.34, 656)]) expect(viser(plaine(), ...v).length).toBeLessThan(640)
  })

  it('peint du plus large au plus fin, sans dépasser sa part, puis se tait', () => {
    const r = new Registre(512)
    const oeil = [3, 2, 8] as const
    const vue = () => viser(plaine(), nord(oeil, 0.004), devant(oeil, 1.3))
    let avant = NIVEAUX
    let images = 0
    for (;;) {
      const l = r.choisir(vue(), () => 1, 8)
      if (!l.length) break
      expect(l.length).toBeLessThanOrEqual(8)
      for (const c of l) {
        expect(c.n).toBeLessThanOrEqual(avant)
        avant = c.n
        expect(r.lire(c.n, (c.i + 0.5) * coteDe(c.n), (c.j + 0.5) * coteDe(c.n))).toBe(c.place)
      }
      images++
    }
    expect(images).toBeGreaterThan(5)
    expect(r.manque).toBe(0)
    expect(new Set(vue().map((c) => r.lire(c.n, (c.i + 0.5) * coteDe(c.n), (c.j + 0.5) * coteDe(c.n)))).size).toBe(vue().length)
  })

  it('ce qui a vieilli se repeint à sa place, le plus proche d’abord', () => {
    const r = new Registre(512)
    const oeil = [0, 2, 0] as const
    const vue = () => viser(plaine(), nord(oeil, 0.004), devant(oeil, 1))
    while (r.choisir(vue(), () => 1, 50).length);
    const l = r.choisir(vue(), () => 2, 10)
    expect(l).toHaveLength(10)
    for (let i = 1; i < l.length; i++) expect(l[i].d).toBeGreaterThanOrEqual(l[i - 1].d)
    while (r.choisir(vue(), () => 2, 50).length);
    expect(r.choisir(vue(), () => 2, 50)).toHaveLength(0)
  })

  it('à court de place, on reprend celles que plus personne ne regarde, jamais une que l’on voit', () => {
    const r = new Registre(40)
    const c = (n: number, i: number): Carreau => ({ n, i, j: 0, d: i, place: -1 })
    const ici = Array.from({ length: 30 }, (_, i) => c(2, i))
    r.choisir(ici, () => 1, 99)
    const la = [...ici.slice(0, 25), ...Array.from({ length: 30 }, (_, i) => c(3, i))]
    const l = r.choisir(la, () => 1, 99)
    expect(l).toHaveLength(15)
    expect(r.plein).toBe(true)
    // ceux que l'on voyait encore n'ont pas bougé, ceux que l'on ne voyait plus ne se lisent plus
    for (let i = 0; i < 25; i++) expect(r.lire(2, (i + 0.5) * coteDe(2), 1)).toBe(ici[i].place)
    for (let i = 25; i < 30; i++) expect(r.lire(2, (i + 0.5) * coteDe(2), 1)).toBe(-1)
  })

  it('deux carreaux qui tombent sur la même case de la table ne se confondent pas', () => {
    const r = new Registre(8)
    const [a, b]: Carreau[] = [{ n: 0, i: 5, j: -3, d: 0, place: -1 }, { n: 0, i: 69, j: -3, d: 0, place: -1 }]
    r.choisir([a], () => 1, 9)
    expect(r.lire(0, 2.6, -1.2)).toBe(a.place)
    expect(r.lire(0, 34.6, -1.2)).toBe(-1)
    r.choisir([b], () => 1, 9)
    expect(r.lire(0, 34.6, -1.2)).toBe(b.place)
    expect(r.lire(0, 2.6, -1.2)).toBe(-1)
  })

  it('hors des terres, rien à peindre ; au-dessus d’une montagne, son sommet compte', () => {
    const h = terre([0, 0, 0, 60, 3, 60], [300, 10, 300, 340, 173, 340])
    expect(h.entre(0, 10, 10)).toEqual([0, 3])
    expect(h.entre(0, -10, 10)).toBeUndefined()
    expect(h.entre(5, 20, 20)).toEqual([10, 173])
    expect(h.entre(11, 0, 0)).toEqual([0, 173])
    expect(viser(h, nord([0, 2, 0], 0.01), tout).every((c) => c.i >= 0 && c.j >= 0)).toBe(true)
  })

  it('le relevé suit les triangles, et deux terres se joignent', () => {
    // un grand triangle passe par des cases où il n'a aucun sommet
    const f = new Float32Array([0, 1, 0, 100, 5, 0, 0, 2, 100])
    const h = new Hauteurs().joindre(new Hauteurs().relever(f, 3, [0, 1, 2])).joindre(terre([-64, -9, -64, -40, -8, -40]))
    expect(h.entre(5, 3, 1)).toEqual([1, 5])
    expect(h.entre(5, -3, -3)).toEqual([-9, -8])
    expect(h.entre(11, -1, -1)).toEqual([-9, -8])
    expect(h.entre(5, 20, 0)).toBeUndefined()
  })
})
