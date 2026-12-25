import { afterEach, describe, expect, it } from 'vitest'
import { ARMEMENT, creerBataille, estTireur, GEO_EXPEDITION, GEO_VILLAGE, MAX_COUPS, tickBataille, type CibleBatiment, type OptionsBataille } from './combat'
import { BUILDING_IDS, BUILDINGS, EMPRISES, structureMax, TICK_MS, WALL_HP } from './data'
import { creerAlea, poserAlea } from './defi'
import { garnisonEffective, VILLAGES_PAR_ID } from './expeditions'
import { auCentre, metres, RAYON_METRES } from './mesures'
import { ouvragesDe } from './ouvrages'
import { DEVANT, JET } from './places'
import type { BattleState, Coup, EnemyId, UnitId } from './types'

/*
 * ON NE BLESSE QUE CE QUE L'ON TOUCHE, ET CHAQUE COUP EST ÉCRIT.
 *
 * La jauge d'un donjon descendait avant qu'un seul homme ne l'eût atteint : tous visaient
 * son centre, frappaient à vingt-six unités de carte, et le moteur courait plus vite que
 * l'image. Ce fichier rejoue de vraies batailles, battement par battement, et vérifie sur
 * chacun des coups que celui qui le porte était bien là, arme levée.
 */

interface Vu {
  b: BattleState
  avant: Map<string, { x: number; y: number; etat: string }>
  coups: Coup[]
  now: number
  cibles: CibleBatiment[]
}

/** mène une bataille jusqu'au bout et montre chaque battement ; rend tout ce qui a été noté */
function mener(b: BattleState, mur: number, toits: CibleBatiment[], voir: (v: Vu) => void, defenses?: Parameters<typeof tickBataille>[1]['defenses']): Coup[] {
  let [now, wallHp, vus] = [b.startedAt, WALL_HP[mur], 0]
  const tout: Coup[] = []
  for (let k = 0; k < 1600; k++) {
    now += TICK_MS
    const avant = new Map(b.fighters.map((f) => [f.id, { x: f.x, y: f.y, etat: f.etat }]))
    const cibles = b.breche || mur === 0 ? toits.filter((o) => o.hp > 0) : undefined
    const out = tickBataille(b, { now, dt: TICK_MS / 1000, wallHp, wallLevel: mur, cibles, defenses })
    wallHp = out.wallHp
    const coups = b.coups!.filter((c) => c.n > vus)
    vus = b.nCoups!
    tout.push(...coups)
    voir({ b, avant, coups, now, cibles: toits })
    if (out.finie) break
  }
  return tout
}

const raid = (id: string, colonne: Partial<Record<UnitId, number>>, o: Partial<OptionsBataille> = {}): [BattleState, number, CibleBatiment[]] => {
  const v = VILLAGES_PAR_ID[id]
  const b = creerBataille({ attaquants: Object.entries(colonne).map(([enemy, count]) => ({ enemy: enemy as UnitId, count })), defenseurs: garnisonEffective(v, 0), wallLevel: v.mur, wallHpTotal: WALL_HP[v.mur], now: 1000, geo: GEO_EXPEDITION, campJoueur: 'attaque', ...o })
  return [b, v.mur, ouvragesDe(v, GEO_EXPEDITION.place)]
}
const assaut = (vague: Partial<Record<EnemyId | UnitId, number>>, mur: number): [BattleState, number, CibleBatiment[]] => {
  const b = creerBataille({ attaquants: Object.entries(vague).map(([enemy, count]) => ({ enemy: enemy as EnemyId | UnitId, count })), defenseurs: { lancier: 4, archer: 3, hoplite: 0, frondeur: 1, peltaste: 0, belier: 0, char: 0 }, wallLevel: mur, wallHpTotal: WALL_HP[mur], now: 1000, geo: GEO_VILLAGE, campJoueur: 'defense', tours: mur > 1 ? 1 : 0 })
  const toits = BUILDING_IDS.filter((x) => x !== 'remparts' && x !== 'redoute').map((x) => ({ id: x, ...BUILDINGS[x].pos, hp: structureMax(x, 2), r: EMPRISES[x], coeur: x === 'agora' }))
  return [b, mur, toits]
}

const SCENES: [string, () => [BattleState, number, CibleBatiment[]]][] = [
  ['un camp sans mur', () => raid('camp-pillards', { hoplite: 5 })],
  ['un fort, au bélier', () => raid('fort-acheen', { hoplite: 8, archer: 4, belier: 2 })],
  ['une forteresse, avec chars et javelots', () => raid('forteresse-mysienne', { hoplite: 14, archer: 3, belier: 3, peltaste: 4, char: 3 })],
  ['la cité, enfoncée', () => assaut({ pillard: 12, guerrier: 8, archer: 4, belier: 2 }, 2)],
]

afterEach(() => poserAlea(null))

describe.each(SCENES)('chaque dégât a son coup : %s', (_nom, scene) => {
  const menerSous = (graine: number, voir: (v: Vu) => void = () => {}): [BattleState, Coup[], CibleBatiment[], Map<string, number>] => {
    poserAlea(creerAlea(graine))
    const [b, mur, toits] = scene()
    const pleins = new Map(toits.map((t) => [t.id, t.hp]))
    return [b, mener(b, mur, toits, voir), toits, pleins]
  }

  it('la somme des coups notés fait le compte des blessures, au point près', () => {
    const [b, coups, toits, pleins] = menerSous(7)
    const sur = new Map<string, number>()
    for (const c of coups) sur.set(c.sur, (sur.get(c.sur) ?? 0) + c.dmg)
    expect(coups.length).toBeGreaterThan(20)
    for (const f of b.fighters) expect(sur.get(f.id) ?? 0, f.id).toBeCloseTo(f.maxHp - f.hp, 6)
    for (const t of toits) {
      const n = sur.get(`bat:${t.id}`) ?? 0
      // le dernier coup peut dépasser ce qu'il restait
      if (t.hp > 0) expect(n, t.id).toBeCloseTo(pleins.get(t.id)! - t.hp, 6)
      else expect(n, t.id).toBeGreaterThanOrEqual(pleins.get(t.id)! - 1e-6)
    }
  })

  it('les coups se suivent sans trou, la liste reste courte, la mort n’est dite qu’une fois', () => {
    let long = 0
    const [b, coups] = menerSous(11, ({ b }) => (long = Math.max(long, b.coups!.length)))
    expect(coups.map((c) => c.n)).toEqual(coups.map((_, i) => i + 1))
    expect(b.nCoups).toBe(coups.length)
    expect(long).toBeLessThanOrEqual(MAX_COUPS)
    const morts = coups.filter((c) => c.tue).map((c) => c.sur)
    expect(new Set(morts).size).toBe(morts.length)
    for (const f of b.fighters) if (f.hp <= 0) expect(morts, f.id).toContain(f.id)
  })

  it('qui frappe est au contact, arme levée ; qui tire ne cogne pas', () => {
    let vus = 0
    menerSous(23, ({ b, avant, coups, now, cibles }) => {
      for (const c of coups) {
        const f = b.fighters.find((x) => x.id === c.de)
        if (!f) continue
        if (c.sorte === 'trait' || c.sorte === 'torche' || c.sorte === 'pierre') {
          // le peltaste lance ses deux javelots en courant, puis finit à la lance
          expect(estTireur(f.type) || (f.type === 'peltaste' && f.lances! <= 2), f.type).toBe(true)
          continue
        }
        vus++
        // arrivé à sa place, il a levé le bras avant de frapper
        if (f.etat !== 'mort') expect(now - f.enPlace!, `${f.type} ${c.sorte} ${c.sur}`).toBeGreaterThanOrEqual(ARMEMENT)
        if (c.sur.startsWith('bat:')) {
          const t = cibles.find((x) => `bat:${x.id}` === c.sur)!
          expect(metres(b.geo, f, t) - t.r!, c.sur).toBeLessThan(DEVANT + 0.6)
          expect(estTireur(f.type)).toBe(false)
        } else if (c.sur.startsWith('pan:')) {
          expect(estTireur(f.type)).toBe(false)
          expect(auCentre(b.geo, f) - RAYON_METRES).toBeLessThan(5)
        } else {
          // la victime a pu bouger dans le même battement : on la prend où elle était
          expect(metres(b.geo, avant.get(f.id)!, avant.get(c.sur)!), `${f.type} → ${c.sur}`).toBeLessThan(2.1 + 0.5 + 1.6)
        }
      }
    })
    expect(vus).toBeGreaterThan(10)
  })

  it('autour d’un toit, chacun a sa place, et l’on n’est jamais plus que n’en tient le mur', () => {
    menerSous(5, ({ b, cibles }) => {
      const prises = new Set<string>()
      const poses = b.fighters.filter((f) => f.vise && f.etat === 'melee' && !estTireur(f.type))
      for (const f of poses) {
        const cle = `${f.vise!.id} ${f.place}`
        expect(prises.has(cle), cle).toBe(false)
        prises.add(cle)
        const t = cibles.find((x) => `bat:${x.id}` === f.vise!.id)!
        // `tx, ty` est SA place, `vise` le centre de l'édifice : la vue l'y tourne
        expect(metres(b.geo, { x: f.tx, y: f.ty }, t)).toBeCloseTo(t.r! + DEVANT, 5)
        expect([f.vise!.x, f.vise!.y]).toEqual([t.x, t.y])
      }
    })
  })

  it('le mur ne se traverse que par ses trous, et personne ne court plus vite que la vue', () => {
    menerSous(31, ({ b, avant }) => {
      const trous = b.secteurs.filter((s) => s.breche)
      const murs = b.secteurs.length > 0 && b.secteurs[0].max > 0
      for (const f of b.fighters) {
        const p = avant.get(f.id)
        if (!p || p.etat === 'mort') continue
        const v = metres(b.geo, f, p) / (TICK_MS / 1000)
        expect(v, f.type).toBeLessThan(f.type === 'char' ? 12 : 6.21)
        if (!murs || f.camp !== 'attaque') continue
        const [r0, r1] = [auCentre(b.geo, p), auCentre(b.geo, f)]
        if (r0 > RAYON_METRES && r1 <= RAYON_METRES) expect(Math.min(...trous.map((s) => metres(b.geo, f, s))), f.id).toBeLessThan(5)
      }
    })
  })
})

describe('ce que chacun a en main', () => {
  it('un archer descendu du créneau file le long du mur, il ne saute pas dehors', () => {
    let descendus = 0
    for (const [id, mur] of [['village-dardanien', 2], ['cite-lesbos', 3], ['forteresse-mysienne', 4]] as const) {
      poserAlea(creerAlea(17 + mur))
      const [b, m, toits] = raid(id, { hoplite: 28, lancier: 12, archer: 12, belier: 2, char: 2 })
      mener(b, m, toits, () => {
        for (const f of b.fighters) {
          if (f.camp !== 'defense' || !estTireur(f.type) || f.etat === 'mort' || f.etat === 'fuite') continue
          if (f.etat === 'melee') descendus++
          expect(auCentre(b.geo, f), `${id} : ${f.id}`).toBeLessThan(RAYON_METRES + 1)
        }
      })
    }
    expect(descendus).toBeGreaterThan(0)
  })

  it('un bélier cogne, une lance pique, un arc enflamme, une fronde lapide', () => {
    poserAlea(creerAlea(3))
    const [b, mur, toits] = assaut({ pillard: 10, guerrier: 6, archer: 5, belier: 3 }, 2)
    const coups = mener(b, mur, toits, () => {})
    const type = new Map(b.fighters.map((f) => [f.id, f.type]))
    const de = (t: string) => new Set(coups.filter((c) => type.get(c.de) === t).map((c) => c.sorte))
    expect([...de('belier')]).toEqual(['belier'])
    expect([...de('lancier')]).toEqual(['pointe'])
    expect([...de('frondeur')].every((s) => s === 'pierre' || s === 'lame')).toBe(true)
    expect([...de('archer')].every((s) => s === 'trait' || s === 'torche' || s === 'lame')).toBe(true)
    // et la tour de la porte signe ses flèches
    expect(coups.some((c) => c.de === 'tour:0' && c.sorte === 'trait')).toBe(true)
  })

  it('l’archer met le feu au toit de loin, sans jamais venir y toucher', () => {
    poserAlea(creerAlea(9))
    const [b, mur, toits] = raid('camp-pillards', { archer: 9 })
    const torches: number[] = []
    mener(b, mur, toits, ({ b, coups, cibles }) => {
      for (const c of coups) {
        if (!c.sur.startsWith('bat:')) continue
        expect(c.sorte).toBe('torche')
        const [f, t] = [b.fighters.find((x) => x.id === c.de)!, cibles.find((x) => `bat:${x.id}` === c.sur)!]
        torches.push(metres(b.geo, f, t) - t.r!)
      }
    })
    expect(torches.length).toBeGreaterThan(5)
    // au moins la première volée part de la distance de jet
    expect(Math.max(...torches)).toBeGreaterThan(JET - 1.5)
  })

  it('le bastion jette des pierres une à une, et chacune se compte', () => {
    poserAlea(creerAlea(4))
    const [b, mur, toits] = assaut({ guerrier: 6 }, 3)
    const coups = mener(b, mur, toits, () => {}, { acropole: 0, bastion: true, galeries: false, poterne: false, citerne: false })
    const pierres = coups.filter((c) => c.de === 'bastion')
    expect(pierres.length).toBeGreaterThan(3)
    expect(new Set(pierres.map((c) => `${c.sorte} ${c.dmg}`))).toEqual(new Set(['pierre 9']))
  })
})

describe('la foule se partage le travail', () => {
  it('une colonne nombreuse s’en prend à plusieurs toits à la fois, par équipes', () => {
    poserAlea(creerAlea(2))
    const [b, mur, toits] = raid('fort-acheen', { hoplite: 16, belier: 2 })
    let [large, serre] = [0, 0]
    mener(b, mur, toits, ({ b, cibles }) => {
      const n = new Map<string, number>()
      for (const f of b.fighters) if (f.vise && f.etat === 'melee') n.set(f.vise.id, (n.get(f.vise.id) ?? 0) + 1)
      large = Math.max(large, n.size)
      // tant qu'il reste le choix : à la fin, tout le monde finit au pied du cœur
      if (cibles.filter((c) => c.hp > 0).length > 3) serre = Math.max(serre, ...n.values())
    })
    expect(large).toBeGreaterThanOrEqual(3)
    expect(serre).toBeLessThanOrEqual(9)
  })
})
