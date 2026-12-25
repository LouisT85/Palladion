import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAMPION_PAR_ID } from '../game/champions'
import { creerBataille, GEO_VILLAGE, tickBataille } from '../game/combat'
import { BUILDING_IDS, SECTEURS } from '../game/data'
import type { BattleState } from '../game/types'
import { Bataille } from './bataille'
import { batir } from './cite'
import { tracer } from './cite/murs'
import { rangsDExercice } from './exercice'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import { Obstacles } from './obstacles'
import { monter } from './releve'
import { porteCaserne, portesMaisons, type Porte } from './seuils'
import { R_MUR } from './terrain'

/*
 * LE SOIR DE L'ASSAUT. La bataille va jusqu'à son terme, gagnée ou perdue, sans
 * que personne ne détourne les yeux : nul survivant ne doit s'évanouir ailleurs
 * que derrière une porte, dans une tour, ou au loin dans la plaine.
 */
interface Vu {
  f: { id: string; camp: string; type: string; heros?: string }
  x: number
  y: number
  z: number
  mort: number
  numero: number
  taille: number
  rendu: boolean
  parti: boolean
  perche: boolean
}
let ville: Obstacles

function finir(b: BattleState, n: number, coeur?: number, portes: Porte[] = [porteCaserne(n)!], caserne = true, affuts?: [number, number]) {
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  let t = 0
  const vivants = (type: string) => b.fighters.filter((f) => f.camp === 'defense' && f.type === type && !f.heros && f.etat !== 'mort').length
  const pied = () => vivants('lancier') + vivants('hoplite') + vivants('peltaste')
  const places = () => rangsDExercice(ville, pied() - Math.min(14, Math.ceil(pied() / 3)), false)
  const bat = new Bataille({
    files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, obstacles: () => ville,
    // pire cas : le joueur regarde tout le monde, tout le temps
    cadre: () => true,
    logis: () => ({ places: caserne ? places() : [], portes, heros: () => [4, 5, 1] }),
  })
  for (let i = 0; i < 400; i++) bat.reconnaitre(n, n)
  const suivis = (bat as unknown as { suivis: Map<string, Vu> }).suivis
  const stats = { repousses: 0, perdus: 0 }
  const cibles = coeur === undefined ? undefined : [{ id: 'agora', x: 640, y: 445, hp: coeur, max: coeur, coeur: true }]
  let now = 0
  let gagne = false
  const pas = 1000 / 30
  const image = (guerre: boolean) => {
    now += pas
    t += pas / 1000
    for (const f of Object.values(files)) f.vider()
    const s = { lastSeen: Math.floor(now / 250) * 250, battle: guerre ? b : null, stats: { ...stats }, buildings: { remparts: { level: n } }, tours: n } as never
    if (guerre) bat.image(s, pas / 1000, now)
    return guerre || bat.epilogue(s, pas / 1000, now)
  }
  let tic = 0
  for (let fini = false; !fini && now < 240_000; ) {
    if (now >= tic + 250) {
      tic += 250
      const r = tickBataille(b, { now: tic, dt: 0.25, wallHp: 0, wallLevel: n, cibles } as never)
      fini = r.finie
      gagne = r.victoireDefense
    }
    if (!fini) image(true)
  }
  if (gagne) stats.repousses++
  else stats.perdus++
  const avant = new Map<string, { x: number; z: number; parti: boolean }>()
  const fautes: string[] = []
  let bond = 0
  // les béliers ont fini leur pillage ailleurs que près de la porte
  if (affuts) [...suivis.values()].filter((l) => l.f.type === 'belier' && l.mort < 0).forEach((l, i) => ([l.x, l.z] = [affuts[0] + i * 3, affuts[1]]))
  const debut = now
  let survivants = 0
  // vainqueurs au pied d'un mur qui n'a pas cédé, à l'instant où la place tombe
  const dehors = [...suivis.values()].filter((l) => l.f.camp === 'attaque' && l.mort < 0 && Math.abs(Math.hypot(l.x, l.z) - R_MUR) < 4 && b.secteurs.every((q) => !q.breche || Math.abs(Math.atan2(l.z, l.x) - q.angle) > 0.3)).length
  while (image(false) && now - debut < 200_000) {
    survivants = 0
    for (const l of suivis.values()) {
      const p = avant.get(l.f.id)
      if (l.mort < 0) {
        survivants++
        if (p && !l.parti) bond = Math.max(bond, Math.hypot(l.x - p.x, l.z - p.z) / (pas / 1000))
        if (p && !p.parti && l.parti) {
          const r = Math.hypot(l.x, l.z)
          const entre = portes.some((q) => Math.hypot(l.x - q.x, l.z - q.z) < 2.6)
          const tour = l.perche && tracer(n, n, []).guets.some((g) => Math.hypot(Math.cos(g.a) * r - l.x, Math.sin(g.a) * r - l.z) < 0.4)
          if (!entre && !tour && r < R_MUR + 26) fautes.push(`${l.f.type} ${l.f.camp} en ${l.x.toFixed(1)},${l.z.toFixed(1)} à ${((now - debut) / 1000).toFixed(0)} s`)
        }
      } else if (p === undefined) avant.delete(l.f.id)
      avant.set(l.f.id, { x: l.x, z: l.z, parti: l.parti })
    }
  }
  return { gagne, fautes, bond, duree: (now - debut) / 1000, bataille: debut / 1000, survivants, dehors, bat, suivis, places: places() }
}

describe("le soir de l'assaut", () => {
  beforeAll(() => {
    ville = new Obstacles(BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b as never, 4).m))
  }, 60_000)
  beforeEach(() => {
    let g = 7
    vi.spyOn(Math, 'random').mockImplementation(() => (g = (g * 16807) % 2147483647) / 2147483647)
  })
  afterEach(() => void vi.restoreAllMocks())

  const lever = (attaquants: { enemy: string; count: number }[], defenseurs: Record<string, number>, champion = true) =>
    creerBataille({ attaquants: attaquants as never, defenseurs: defenseurs as never, wallLevel: 4, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 300, tours: 4, champion: champion ? CHAMPION_PAR_ID.agamemnon : undefined, herosPresents: [{ id: 'enee', niveau: 4 }], fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }] })

  it('vainqueurs : chacun reprend sa place, nul ne disparaît sous les yeux', () => {
    const r = finir(lever([{ enemy: 'pillard', count: 14 }, { enemy: 'guerrier', count: 10 }], { lancier: 20, hoplite: 20, peltaste: 8, char: 2, archer: 8, frondeur: 4 }), 4)
    expect(r.gagne).toBe(true)
    expect(r.survivants).toBeGreaterThan(20)
    expect(r.fautes).toEqual([])
    expect(r.bond).toBeLessThan(13.5)
    expect(r.duree).toBeLessThan(90)
    // la vie en paix les reprend là où ils sont, avec leur taille et leur étoffe
    const { relais } = r.bat
    expect(relais).not.toBeNull()
    for (const l of r.suivis.values()) {
      if (l.mort >= 0 || !l.rendu || l.f.heros) continue
      const p = r.places[l.numero]
      expect(Math.hypot(p[0] - l.x, p[1] - l.z)).toBeLessThan(0.03)
      expect(relais!.hommes[l.numero].taille).toBe(l.taille)
    }
    expect(Object.keys(relais!.hommes).length).toBe(r.places.length)
  }, 120_000)

  it('vaincus : la place tombe, les vainqueurs repartent par la plaine', () => {
    const r = finir(lever([{ enemy: 'guerrier', count: 40 }, { enemy: 'mercenaire', count: 16 }, { enemy: 'belier', count: 2 }], { lancier: 4, hoplite: 4, archer: 4 }), 4, 400)
    expect(r.gagne).toBe(false)
    expect(r.survivants).toBeGreaterThan(10)
    expect(r.fautes).toEqual([])
    expect(r.bond).toBeLessThan(13.5)
    expect(r.duree).toBeLessThan(90)
  }, 120_000)

  it.each([['chez soi', () => portesMaisons(4)], ['aux champs, faute de toit', () => []]] as [string, () => Porte[]][])('sans caserne, on rentre %s', (_, portes) => {
    const r = finir(lever([{ enemy: 'pillard', count: 14 }, { enemy: 'guerrier', count: 10 }], { lancier: 20, hoplite: 20, peltaste: 8, char: 2, archer: 8, frondeur: 4 }), 4, undefined, portes(), false)
    expect(r.gagne).toBe(true)
    expect(r.fautes).toEqual([])
    expect(r.bond).toBeLessThan(13.5)
    expect(r.duree).toBeLessThan(90)
  }, 120_000)

  // trois fronts : tous ouverts, ou la porte seule. Les hommes restés au pied d'un mur entier
  // sont déjà dehors ; ceux du dedans sortent avec leurs béliers, sans boucher la porte
  const lieux: [string, () => Porte[], boolean][] = [['avec caserne', () => [porteCaserne(4)!], true], ['sans caserne', () => portesMaisons(4), false]]
  const cas = [0, 1, 2, 3, 4].flatMap((n) => (n ? ['trois brèches', 'une brèche'] : ['trois brèches']).flatMap((m) => lieux.map((l) => [n, m, ...l] as const)))
  it.each(cas)('vaincus sur trois fronts, remparts %i, %s, %s : tous repartent', (n, murs, _, portes, caserne) => {
    const b = creerBataille({ attaquants: [{ enemy: 'guerrier', count: n === 4 && murs === 'une brèche' ? 54 : 36 }, { enemy: 'pillard', count: 18 }, { enemy: 'belier', count: 2 }] as never, defenseurs: { lancier: 6, hoplite: 4, archer: 4 } as never, wallLevel: n, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 6000, tours: n, fronts: SECTEURS })
    if (murs === 'une brèche') b.secteurs[1].hp = b.secteurs[2].hp = 1e6
    const r = finir(b, n, 400, portes(), caserne)
    expect(r.gagne).toBe(false)
    if (murs === 'une brèche') expect(r.dehors).toBeGreaterThan(0)
    expect(r.fautes).toEqual([])
    expect(r.bond).toBeLessThan(13.5)
    expect(r.duree).toBeLessThan(45)
  }, 120_000)

  it.each([1, 2, 4])('vaincus, remparts %i : des béliers restés près de la brèche nord repartent aussi', (n) => {
    const b = creerBataille({ attaquants: [{ enemy: 'guerrier', count: 30 }, { enemy: 'belier', count: 2 }] as never, defenseurs: { lancier: 4, archer: 2 } as never, wallLevel: n, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 600, tours: 0, fronts: SECTEURS })
    const r = finir(b, n, 400, portesMaisons(4), false, [-1, -25])
    expect(r.gagne).toBe(false)
    expect([...r.suivis.values()].some((l) => l.f.type === 'belier' && l.mort < 0)).toBe(true)
    expect(r.fautes).toEqual([])
    expect(r.duree).toBeLessThan(45)
  }, 120_000)

  it('la garde montante sort des tours et ne traverse pas une brèche', () => {
    const { guets } = tracer(4, 4, [])
    for (let i = 0; i < 20; i++) {
      const a = 0.22 + ((i + 0.5) / 20) * 5.84
      expect(monter(guets, [0], a, R_MUR, 0.1, i)).toBeNull()
      expect(monter(guets, [0], a, R_MUR, 89, i)!.marche).toBe(false)
      for (let t = 0; t < 40; t += 0.5) {
        const m = monter(guets, [1.2], 1.6, R_MUR, t, i)
        if (m) expect(m.a).toBeGreaterThan(1.2)
      }
    }
  })
})
