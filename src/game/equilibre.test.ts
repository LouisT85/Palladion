import { afterEach, describe, expect, it } from 'vitest'
import { creerBataille, genererVague, GEO_EXPEDITION, GEO_VILLAGE, tickBataille, type CibleBatiment } from './combat'
import { BUILDING_IDS, BUILDINGS, EMPRISES, nbFronts, SECTEURS, structureMax, TICK_MS, WALL_HP } from './data'
import { creerAlea, poserAlea } from './defi'
import { EXPEDITION_TIMEOUT_MS, garnisonEffective, VILLAGES_PAR_ID } from './expeditions'
import { ouvragesDe } from './ouvrages'
import type { UnitId } from './types'

/*
 * L'ÉQUILIBRE EST UN CHIFFRE, PAS UNE IMPRESSION.
 *
 * Le jour où les hommes ont dû marcher jusqu'au mur avant de le frapper, rien ne disait
 * qu'on gagnerait encore les mêmes guerres. Un banc a donc joué huit places contre huit
 * colonnes et cinq garnisons contre des menaces de 10 à 80, cent vingt graines chacune,
 * AVANT d'y toucher ; les constantes de `combat.ts` ont été réglées pour y revenir. Ce
 * fichier garde quelques témoins de ce banc : ce qui se gagnait se gagne, ce qui se
 * perdait se perd, et les parties serrées le restent.
 *
 * `avant` : la part de victoires de l'assaillant (raid) ou de la cité (assaut) relevée
 * sur l'ancien moteur. Qui change ces chiffres exprès les remplace, et le dit.
 */
const GRAINES = 24

function raid(id: string, colonne: Partial<Record<UnitId, number>>, graine: number): { gagne: boolean; duree: number } {
  poserAlea(creerAlea(graine))
  const v = VILLAGES_PAR_ID[id]
  let [now, wallHp] = [1000, WALL_HP[v.mur]]
  const b = creerBataille({ attaquants: Object.entries(colonne).map(([enemy, count]) => ({ enemy: enemy as UnitId, count })), defenseurs: garnisonEffective(v, 0), wallLevel: v.mur, now, geo: GEO_EXPEDITION, campJoueur: 'attaque' })
  const toits = ouvragesDe(v, GEO_EXPEDITION.place)
  for (;;) {
    now += TICK_MS
    const out = tickBataille(b, { now, dt: TICK_MS / 1000, wallHp, wallLevel: v.mur, cibles: b.breche || v.mur === 0 ? toits.filter((o) => o.hp > 0) : undefined })
    wallHp = out.wallHp
    if (out.finie || now > 400_000) return { gagne: out.pillage, duree: now - 1000 }
  }
}

function assaut(mur: number, garnison: Partial<Record<UnitId, number>>, tours: number, redoute: number, menace: number, graine: number): { gagne: boolean; duree: number } {
  poserAlea(creerAlea(graine * 7919 + menace))
  let [now, wallHp] = [1000, WALL_HP[mur]]
  const b = creerBataille({ attaquants: genererVague(menace), defenseurs: { lancier: 0, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0, ...garnison }, wallLevel: mur, now, geo: GEO_VILLAGE, campJoueur: 'defense', tours, redoute, fronts: SECTEURS.slice(0, nbFronts(menace)) })
  const niveau = Math.max(1, mur)
  const toits: CibleBatiment[] = BUILDING_IDS.filter((x) => x !== 'remparts' && (x !== 'redoute' || redoute > 0)).map((x) => ({ id: x, ...BUILDINGS[x].pos, r: EMPRISES[x], coeur: x === 'agora', hp: structureMax(x, x === 'redoute' ? redoute : niveau) }))
  for (;;) {
    now += TICK_MS
    const scorpions = toits.find((t) => t.id === 'redoute')
    const out = tickBataille(b, { now, dt: TICK_MS / 1000, wallHp, wallLevel: mur, cibles: b.breche ? toits.filter((o) => o.hp > 0) : undefined, redouteHp: scorpions?.hp ?? 0 })
    wallHp = out.wallHp
    if (out.finie || now > 600_000) return { gagne: out.victoireDefense, duree: now - 1000 }
  }
}

const part = (jouer: (graine: number) => { gagne: boolean; duree: number }): { v: number; long: number } => {
  const l = Array.from({ length: GRAINES }, (_, g) => jouer(g + 1))
  return { v: (l.filter((r) => r.gagne).length / GRAINES) * 100, long: Math.max(...l.map((r) => r.duree)) }
}
/** ce que vingt-quatre graines laissent de jeu : rien aux deux bouts, un gros quart au milieu */
const jeu = (avant: number): number => (avant >= 95 || avant <= 3 ? 15 : 34)

afterEach(() => poserAlea(null))

describe('les expéditions se gagnent et se perdent comme avant', () => {
  it.each<[string, Partial<Record<UnitId, number>>, number]>([
    ['camp-pillards', { hoplite: 5 }, 100],
    ['hameau-thrace', { lancier: 4 }, 0],
    ['fort-acheen', { hoplite: 8, belier: 2 }, 100],
    ['fort-acheen', { lancier: 8, belier: 1 }, 0],
    ['cite-lesbos', { hoplite: 8, belier: 2 }, 72],
    ['cite-lesbos', { lancier: 6, archer: 8, hoplite: 4, belier: 2 }, 28],
    ['citadelle-tenedos', { hoplite: 12, belier: 3, peltaste: 5 }, 100],
    ['citadelle-tenedos', { hoplite: 8, belier: 2 }, 0],
    ['forteresse-mysienne', { hoplite: 12, belier: 3, peltaste: 5 }, 53],
    ['forteresse-mysienne', { hoplite: 5 }, 0],
  ])('%s, %o : %i %% avant', (id, colonne, avant) => {
    const r = part((g) => raid(id, colonne, g))
    expect(r.v).toBeGreaterThanOrEqual(avant - jeu(avant))
    expect(r.v).toBeLessThanOrEqual(avant + jeu(avant))
    // et la retraite forcée ne vient interrompre personne
    expect(r.long).toBeLessThan(EXPEDITION_TIMEOUT_MS)
  })
})

describe('la cité tient et tombe comme avant', () => {
  it.each<[number, Partial<Record<UnitId, number>>, number, number, number, number]>([
    [0, { lancier: 3 }, 0, 0, 8, 95],
    [0, { lancier: 3 }, 0, 0, 20, 0],
    [1, { lancier: 4, archer: 2 }, 0, 0, 10, 100],
    [1, { lancier: 4, archer: 2 }, 0, 0, 20, 63],
    [1, { lancier: 4, archer: 2 }, 0, 0, 40, 0],
    [2, { lancier: 6, archer: 4, hoplite: 2 }, 1, 1, 50, 100],
    [2, { lancier: 6, archer: 4, hoplite: 2 }, 1, 1, 80, 74],
    [3, { lancier: 8, archer: 6, hoplite: 5, frondeur: 2 }, 2, 2, 80, 100],
  ])('rempart %i, %o, %i tour(s), redoute %i, menace %i : %i %% avant', (mur, garnison, tours, redoute, menace, avant) => {
    const r = part((g) => assaut(mur, garnison, tours, redoute, menace, g))
    expect(r.v).toBeGreaterThanOrEqual(avant - jeu(avant))
    expect(r.v).toBeLessThanOrEqual(avant + jeu(avant))
  })
})
