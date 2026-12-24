import { describe, expect, it } from 'vitest'
import { BUILDING_IDS } from '../game/data'
import { cerneVoulu, empiler, LEGENDE, type Cerne, type Pose } from './etiquettes'

describe('les noms au-dessus des domaines', () => {
  it('une étiquette seule reste où elle est', () => {
    expect(empiler([[300, 100, 40]], 100, 100, 40, 28)).toBe(100)
  })
  it('quand il n’y a plus de place au-dessus, elle se pose dessous au lieu de sortir de l’image', () => {
    const poses: Pose[] = [[100, 60, 40]]
    expect(empiler(poses, 100, 62, 40, 38, 40)).toBe(98)
    expect(empiler(poses, 300, 20, 40, 38, 40)).toBe(40)
  })
  it('tous les domaines au même point s’empilent sans se toucher, quels que soient les arrondis', () => {
    const poses: Pose[] = []
    for (let i = 0; i < 11; i++) {
      const y = 200.1 + Math.sin(i * 7.3) * 13.7
      poses.push([100, empiler(poses, 100, y, 40, 38), 40])
    }
    const h = poses.map((p) => p[1]).sort((a, b) => a - b)
    for (let i = 1; i < h.length; i++) expect(h[i] - h[i - 1]).toBeGreaterThan(37.99)
  })
})

describe('les contours de couleur', () => {
  const lieu: Cerne = { mode: 'survol', id: 'forge', niveau: 2, ruine: false, distance: 20, rayon: 9, designe: false }
  it('vu du ciel, chaque édifice bâti est cerné, sauf le rempart qui ferait le tour de tout', () => {
    for (const id of BUILDING_IDS) expect(cerneVoulu({ ...lieu, id }) > 0, id).toBe(id !== 'remparts')
  })
  it('ni un terrain nu, ni une ruine', () => {
    expect(cerneVoulu({ ...lieu, niveau: 0, designe: true })).toBe(0)
    expect(cerneVoulu({ ...lieu, ruine: true, designe: true })).toBe(0)
  })
  it('à pied, il s’efface sous le nez et au bout de la plaine', () => {
    const a = (distance: number) => cerneVoulu({ ...lieu, mode: 'pied', distance })
    expect(a(2)).toBe(0)
    expect(a(25)).toBeCloseTo(0.72)
    expect(a(70)).toBe(0)
  })
  it('l’édifice désigné ressort plus que les autres', () => {
    expect(cerneVoulu({ ...lieu, designe: true })).toBeGreaterThan(cerneVoulu(lieu))
  })
  it('deux édifices n’ont jamais la même couleur', () => {
    expect(new Set(BUILDING_IDS.map((b) => LEGENDE[b].couleur)).size).toBe(BUILDING_IDS.length)
  })
})
