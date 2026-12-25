import { describe, expect, it } from 'vitest'
import { bourgDe } from '../vue3d/expedition/decor'
import { LIEUX, R_MUR } from '../vue3d/terrain'
import { GEO_EXPEDITION, GEO_VILLAGE } from './combat'
import { BUILDING_IDS, EMPRISES } from './data'
import { VILLAGES_CIBLES } from './expeditions'
import { RAYON_METRES, allureDe, etape, marcher, metres } from './mesures'
import { ouvragesDe } from './ouvrages'
import { DEVANT, LARGEUR, nbPlaces, placeAutour, placeLibre } from './places'
import type { BattleGeo, Fighter } from './types'

/*
 * LE MOTEUR ET L'IMAGE MESURENT LE MÊME TERRAIN.
 *
 * Le jeu n'importe rien de la vue 3D (il tourne sans elle, au serveur comme dans un
 * duel) : ses mètres et ses emprises sont donc recopiés, et ce fichier est le seul lien
 * entre les deux. Qui agrandit un grenier dans la vue sans le dire au moteur verrait ses
 * hommes frapper le vide, ou disparaître dans le mur : c'est ici que cela se sait.
 */
const homme = (o: Partial<Fighter> = {}): Fighter => ({ id: 'a', camp: 'attaque', type: 'hoplite', hp: 80, maxHp: 80, atk: 10, x: 0, y: 0, tx: 0, ty: 0, speed: 30, etat: 'melee', nextHit: 0, seed: 0.5, ...o })
const GEOS: [string, BattleGeo][] = [['la cité', GEO_VILLAGE], ['une place', GEO_EXPEDITION]]

describe('les mêmes mètres que la vue', () => {
  it('l’enceinte a le rayon que la vue lui bâtit', () => {
    expect(RAYON_METRES).toBe(R_MUR)
  })

  it('chaque édifice de la cité tient dans l’assiette que la vue lui réserve, sans y flotter', () => {
    for (const id of BUILDING_IDS) {
      if (id === 'remparts') continue
      expect(EMPRISES[id], id).toBeLessThanOrEqual(LIEUX[id].r)
      expect(EMPRISES[id], id).toBeGreaterThan(LIEUX[id].r * 0.55)
    }
  })

  it('chaque ouvrage de chaque place aussi', () => {
    for (const v of VILLAGES_CIBLES) {
      const pieces = bourgDe(v).pieces
      for (const o of ouvragesDe(v, GEO_EXPEDITION.place)) {
        const p = pieces.find((q) => q.id === o.id)!
        expect(o.r, `${v.id} ${o.id}`).toBeLessThanOrEqual(p.r + 0.35)
        expect(o.r, `${v.id} ${o.id}`).toBeGreaterThan(p.r * 0.5)
      }
    }
  })
})

describe('des places autour d’un toit', () => {
  it('sont à un bras du mur, à une largeur d’homme l’une de l’autre, quel que soit l’écrasement de la carte', () => {
    for (const [nom, geo] of GEOS) {
      const c = { id: 'x', x: geo.cx + 20, y: geo.cy, r: 4.3 }
      const n = nbPlaces(c.r)
      const l = Array.from({ length: n }, (_, k) => placeAutour(geo, c, k))
      for (const [k, p] of l.entries()) {
        expect(metres(geo, p, c), nom).toBeCloseTo(c.r + DEVANT, 6)
        expect(metres(geo, p, l[(k + 1) % n]), nom).toBeGreaterThan(LARGEUR * 0.95)
      }
    }
  })

  it('se donnent au plus près, une par homme, et jamais dans la maison d’à côté', () => {
    const geo = GEO_EXPEDITION
    const c = { id: 'grenier', x: geo.cx, y: geo.cy, r: 3 }
    const voisine = { id: 'maison', x: geo.cx + 6.4 / 0.14, y: geo.cy, r: 3 }
    const f = { x: geo.cx + 90, y: geo.cy }
    const prises = new Set<number>()
    for (let i = 0; i < nbPlaces(3); i++) {
      const k = placeLibre(geo, f, c, prises, [c, voisine])
      if (k < 0) break
      expect(prises.has(k)).toBe(false)
      expect(metres(geo, placeAutour(geo, c, k), voisine)).toBeGreaterThan(voisine.r)
      prises.add(k)
    }
    expect(prises.size).toBeGreaterThan(5)
    expect(prises.size).toBeLessThan(nbPlaces(3))
  })
})

describe('des jambes d’homme', () => {
  it('ne courent pas plus vite que la vue ne sait le montrer, ni vers l’est ni vers le nord', () => {
    // `COURSE` 6,2 et `GALOP` 12 dans vue3d/bataille.ts
    for (const [nom, geo] of GEOS)
      for (const [dx, dy] of [[1, 0], [0, 1], [0.6, 0.8]]) {
        for (const [type, max] of [['lancier', 6.2], ['char', 12]] as const) {
          const f = homme({ type, speed: 400, x: geo.cx + 900, y: geo.cy })
          const p = { ...f }
          marcher(geo, f, f.x + dx * 500, f.y + dy * 500, 0.25)
          expect(metres(geo, f, p) / 0.25, `${nom} ${type}`).toBeLessThan(max)
        }
      }
  })

  it('traînent quand elles sont blessées, et retrouvent tout leur souffle pour fuir', () => {
    const f = homme({ x: GEO_VILLAGE.cx + 900, y: GEO_VILLAGE.cy })
    const sain = allureDe(GEO_VILLAGE, f)
    expect(allureDe(GEO_VILLAGE, { ...f, hp: 10 })).toBeLessThan(sain)
    expect(allureDe(GEO_VILLAGE, { ...f, hp: 10, etat: 'fuite' })).toBe(sain)
  })

  it('font le tour de l’enceinte et entrent par la brèche, jamais au travers du mur', () => {
    const geo = GEO_EXPEDITION
    const rayon = (p: { x: number; y: number }) => metres(geo, p, { x: geo.cx, y: geo.cy })
    const breche = { x: geo.cx + geo.rx, y: geo.cy }
    const f = homme({ x: geo.cx - geo.rx * 1.5, y: geo.cy + 10 })
    const but = { x: geo.cx - 60, y: geo.cy }
    let k = 0
    for (; k < 600 && metres(geo, f, but) > 0.6; k++) {
      const avant = rayon(f)
      const p = etape(geo, f, but, [breche])
      marcher(geo, f, p.x, p.y, 0.25)
      if (avant > RAYON_METRES !== rayon(f) > RAYON_METRES) expect(metres(geo, f, breche)).toBeLessThan(4)
    }
    expect(k).toBeLessThan(600)
    expect(k).toBeGreaterThan(80)
  })
})
