import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { CHAMPIONS } from '../game/champions'
import { creerBataille, genererVague, GEO_VILLAGE, tickBataille } from '../game/combat'
import { BUILDING_IDS } from '../game/data'
import type { WaveUnit } from '../game/types'
import { Bataille } from './bataille'
import { batir } from './cite'
import { AGONIE, type Affrontement } from './duels'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import { Obstacles } from './obstacles'

/*
 * LE COMBAT DES CHEFS. Des assauts ordinaires, sans un point de vie de plus que
 * ceux du jeu : dès que le champion et un héros sont ensemble dans la mêlée assez
 * longtemps pour se rejoindre, on doit voir leur duel, et la chute doit suivre de
 * près l'annonce de la mort.
 */
const HEROS = [['enee'], ['hector', 'enee'], ['ajax'], ['hector']]
let ville: Obstacles

function assaut(n: number, menace: number, part: number, graine: number, vague?: WaveUnit[]) {
  let g = graine * 7919
  vi.spyOn(Math, 'random').mockImplementation(() => (g = (g * 16807) % 2147483647) / 2147483647)
  const hs = HEROS[graine % 4]
  const pool = CHAMPIONS.filter((c) => c.menaceMin <= menace && !hs.includes(c.id))
  const champion = pool[graine % pool.length]
  const b = creerBataille({ attaquants: vague ?? genererVague(menace), defenseurs: (vague ? { lancier: 3, hoplite: 3 } : { lancier: 4 + n * 2, hoplite: 2 + n * 2, peltaste: 4, archer: 3 + n, frondeur: 2 }) as never, wallLevel: n, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: [0, 250, 600, 1250, 2200][n] * part, tours: [0, 0, 1, 2, 4][n], champion, herosPresents: hs.map((id) => ({ id, niveau: 3 })) as never, fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }] })
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  let t = 0
  const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, obstacles: () => ville })
  for (let i = 0; i < 300; i++) bat.reconnaitre(n, n)
  const I = bat as unknown as { suivis: Map<string, { mort: number }>; duels: { champions: Affrontement | null } }
  const cibles = [{ id: 'agora', x: 640, y: 445, hp: 400, max: 400, coeur: true }]
  const stats = { repousses: 0, perdus: 0 }
  const chefs = b.fighters.filter((f) => f.heros)
  const champ = chefs.find((f) => f.camp === 'attaque')!
  const annonce = new Map<string, number>()
  const chute = new Map<string, number>()
  let [ensemble, mene, fin, tic] = [0, false, -1, 0]
  const pas = 100 / 3
  for (let now = 0; now < 200_000; now += pas) {
    if (fin < 0 && now >= tic + 250) {
      tic += 250
      const r = tickBataille(b, { now: tic, dt: 0.25, wallHp: 0, wallLevel: n, cibles } as never)
      if (champ.etat === 'melee' && chefs.some((h) => h !== champ && h.etat === 'melee')) ensemble += 0.25
      for (const f of chefs) if (f.hp <= 0 && !annonce.has(f.id)) annonce.set(f.id, now)
      if (r.finie) {
        fin = now
        if (r.victoireDefense) stats.repousses++
        else stats.perdus++
      }
    }
    t += pas / 1000
    for (const q of Object.values(files)) q.vider()
    const s = { lastSeen: tic, battle: fin < 0 ? b : null, stats: { ...stats }, buildings: { remparts: { level: n } }, tours: n } as never
    if (fin < 0) bat.image(s, pas / 1000, now)
    else if (!bat.epilogue(s, pas / 1000, now) || now > fin + 6000) break
    if (I.duels.champions && I.duels.champions.passes > 0 && I.duels.champions.fini > 0) mene = true
    for (const f of chefs) if (!chute.has(f.id) && (I.suivis.get(f.id)?.mort ?? -1) >= 0) chute.set(f.id, now)
  }
  return { ensemble, mene, retards: [...annonce].map(([id, a]) => ((chute.get(id) ?? 1e9) - a) / 1000), heros: [...annonce.keys()].filter((id) => id !== champ.id).length }
}

describe('le combat des chefs', () => {
  beforeAll(() => {
    ville = new Obstacles(BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b as never, 4).m))
  }, 60_000)
  afterEach(() => void vi.restoreAllMocks())

  it('se voit dans presque tous les assauts ordinaires, et la chute suit l’annonce', () => {
    const L = [[2, 65, 0.5], [3, 80, 0.5], [4, 100, 0.3]].flatMap(([n, m, p]) => [1, 2, 3, 4, 5, 6, 7, 8].map((g) => assaut(n, m, p, g)))
    for (const r of L) {
      if (r.ensemble > 5) expect(r.mene).toBe(true)
      for (const d of r.retards) expect(d).toBeLessThan(AGONIE + 0.3)
    }
    expect(L.filter((r) => r.mene).length).toBeGreaterThanOrEqual(18)
  }, 240_000)

  it('quand c’est le héros qui tombe, on le voit tomber aussi vite', () => {
    const L = [1, 2, 3, 4].map((g) => assaut(3, 100, 0.2, g, [{ enemy: 'guerrier', count: 30 }, { enemy: 'mercenaire', count: 14 }] as WaveUnit[]))
    expect(L.reduce((s, r) => s + r.heros, 0)).toBeGreaterThan(0)
    for (const r of L) for (const d of r.retards) expect(d).toBeLessThan(AGONIE + 0.3)
  }, 120_000)
})
