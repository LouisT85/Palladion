import { describe, expect, it } from 'vitest'
import { BUILDING_IDS, SECTEURS } from '../game/data'
import type { useGame } from '../game/store'
import { batir } from './cite'
import { tracer } from './cite/murs'
import { vivre } from './cite/vie'
import { Obstacles } from './obstacles'
import { Regard } from './regard'
import { auFront, Cadreur, destinations, etatPan, posteDe, Relief } from './suivi'
import type { BattleState } from '../game/types'
import { R_MUR } from './terrain'

type Etat = ReturnType<typeof useGame.getState>
const niv = (n: number) => Object.fromEntries(BUILDING_IDS.map((b) => [b, n])) as Parameters<typeof vivre>[0]
const etat = (n: number) => ({ buildings: Object.fromEntries(BUILDING_IDS.map((b) => [b, { level: n }])) }) as unknown as Etat

const cites = new Map<number, Obstacles>()
function chef(n: number, breches: number[] = []): Regard {
  const r = new Regard()
  r.mode = 'pied'
  r.douve = n >= 3
  r.ronde = tracer(n, [0, 0, 1, 2, 4][n], breches)
  let o = cites.get(n)
  if (!o) cites.set(n, (o = new Obstacles([...BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b, n).m), vivre(niv(n), 'ete').dur.m])))
  r.obstacles = o
  r.placer(3, 8)
  r.arpenter()
  return r
}
/** laisse marcher jusqu'à l'arrivée ; rend la durée, ou -1 */
function voyager(r: Regard, max = 150): number {
  for (let t = 0; t < max; t += 1 / 30) {
    r.itineraire!.avancer(4)
    r.camera(1 / 30, 1.7)
    if (!r.dest && !r.trajet) return t
  }
  return -1
}

describe('se rendre à pied', () => {
  it.each([1, 2, 3, 4])('niveau %i : de lieu en lieu, le chef arrive partout sans se bloquer', (n) => {
    const r = chef(n)
    const perdus: string[] = []
    r.fondre = (d) => perdus.push(`sans chemin vers ${(d as { nom?: string }).nom}`)
    for (const d of destinations(etat(n))) {
      r.aller(d, true)
      const t = voyager(r)
      const e = Math.hypot(r.px - d.x, r.pz - d.z)
      if (t < 0 || e > (d.ronde ? 7 : 5) || !!d.ronde !== r.perche) perdus.push(`${d.nom} : ${t.toFixed(0)} s, à ${e.toFixed(1)} u, en ${r.px.toFixed(1)}, ${r.pz.toFixed(1)}`)
    }
    expect(perdus).toEqual([])
  }, 30000)
  it('porte close, ce qui est dehors ne s’atteint que par un fondu', () => {
    const r = chef(4)
    r.barree = true
    let dit: boolean | null = null
    r.fondre = (_, ferme) => (dit = ferme)
    // le relevé d'abord : sur une machine chargée il prendrait plus que le délai
    while (!r.itineraire!.releve) r.itineraire!.avancer(50)
    r.aller({ x: 48, z: 0 })
    voyager(r, 3)
    expect(dit).toBe(true)
    expect(r.dest).toBeNull()
  })
  it('une brèche se contourne par l’autre côté de la ronde', () => {
    const r = chef(4, [1.5])
    r.placer(Math.cos(1.1) * R_MUR, Math.sin(1.1) * R_MUR, 0, true)
    r.aller({ x: Math.cos(1.95) * R_MUR, z: Math.sin(1.95) * R_MUR, ronde: true }, true)
    expect(voyager(r)).toBeGreaterThan(10)
    expect(Math.atan2(r.pz, r.px)).toBeCloseTo(1.95, 1)
  })
  it.each([1, 2, 3, 4])('niveau %i : au poste d’une brèche, rien ne cache la brèche', (n) => {
    const r = chef(n, SECTEURS.map((s) => s.angle))
    const o = r.obstacles!
    const b = { secteurs: SECTEURS.map((s) => ({ ...s, breche: true, hp: 0, max: 100 })) } as never
    const caches: string[] = []
    for (const i of SECTEURS.keys()) {
      const d = r.enVue(posteDe(b, i, true))
      r.aller(d, true)
      if (voyager(r) < 0) caches.push(`${d.nom} : pas arrivé`)
      const [vx, vz] = d.vers!
      const l = Math.hypot(vx - r.px, vz - r.pz)
      for (let q = 0; q < l - 3.8; q += 0.2) if (o.bute(r.px + ((vx - r.px) * q) / l, r.pz + ((vz - r.pz) * q) / l, 1.2, 2)) {
        caches.push(`${d.nom} : masqué à ${q.toFixed(1)} u de ${r.px.toFixed(1)}, ${r.pz.toFixed(1)}`)
        break
      }
    }
    expect(caches).toEqual([])
  }, 30000)
  it('le relevé et la recherche se font par tranches courtes', () => {
    const r = chef(4)
    let pire = 0
    let n = 0
    r.aller({ x: -17, z: 40 })
    while (n++ < 4000 && !r.itineraire!.releve) {
      const t = performance.now()
      r.itineraire!.avancer(1.5)
      pire = Math.max(pire, performance.now() - t)
    }
    console.log('relevé', n, 'tranches, la pire', pire.toFixed(1), 'ms')
    expect(n).toBeLessThan(600)
  })
})

describe('la caméra', () => {
  const relief = () => {
    const l = new Relief()
    for (const b of BUILDING_IDS) if (b !== 'remparts') l.poser(b, batir(b, 4).m)
    l.mur = tracer(4, 4, [])
    return l
  }
  it('vue du ciel, n’entre jamais dans un toit ni dans l’enceinte', () => {
    const r = new Regard()
    r.relief = relief()
    r.douve = true
    const dedans: string[] = []
    for (let i = 0; i < 4000; i++) {
      if (i % 90 === 0) r.poser({ x: Math.sin(i) * 40, z: Math.cos(i * 1.7) * 40, y: 1, dist: 9 + ((i * 7) % 50), site: 0.06 + ((i * 3) % 90) / 100 })
      r.but.lacet += 0.02
      const { oeil } = r.camera(1 / 60, 1.7)
      if (r.relief.haut(oeil[0], oeil[2]) > oeil[1]) dedans.push(oeil.map((v) => v.toFixed(1)).join())
    }
    expect(dedans).toEqual([])
  })
  it('ne perd pas la ville, et approche sous le pointeur', () => {
    const r = new Regard()
    for (let i = 0; i < 300; i++) r.glisser(400, 300)
    expect(Math.hypot(r.but.x, r.but.z)).toBeLessThan(75)
    const s = new Regard()
    for (let i = 0; i < 8; i++) s.zoomer(0.8, [20, -10])
    expect(Math.hypot(s.but.x - 20, s.but.z + 10)).toBeLessThan(6)
  })
  it('ne crie pas à la brèche devant un mur qui n’existe pas', () => {
    const pan = { nom: 'Porte de l’est', angle: 0, x: 0, y: 0 }
    expect(etatPan({ ...pan, hp: 0, max: 0, breche: true })).toEqual({ part: 0, mot: 'aucun mur', alerte: 0 })
    expect(etatPan({ ...pan, hp: 0, max: 250, breche: true }).mot).toBe('brèche')
  })

  it('chaque front ne compte que ceux qui s’y battent, posés par rapport à son mur', () => {
    const homme = (id: string, camp: string, x: number, z: number, plus = {}) => ({ id, camp, type: 'lancier', etat: 'melee', x, y: z, ...plus })
    const b = {
      secteurs: [{ angle: 0 }, { angle: Math.PI / 2 }],
      fighters: [
        homme('a', 'attaque', R_MUR + 3, 0, { secteur: 0 }),
        homme('b', 'attaque', 0, R_MUR + 5, { secteur: 1, type: 'belier', etat: 'siege' }),
        homme('mort', 'attaque', R_MUR + 1, 0, { secteur: 0, etat: 'mort' }),
        homme('d', 'defense', R_MUR - 4, 2, { etat: 'garde' }),
        homme('reserve', 'defense', 3, 0, { etat: 'garde' }),
      ],
    } as unknown as BattleState
    const ou = (id: string) => {
      const f = b.fighters.find((f) => f.id === id)!
      return [f.x, 0, f.y] as [number, number, number]
    }
    const porte = auFront(b, 0, ou)
    expect([porte.nous, porte.eux]).toEqual([1, 1])
    expect(porte.points[0]).toMatchObject({ eux: true, genre: 'homme', choc: true })
    expect(porte.points[0].d).toBeCloseTo(3)
    expect(porte.points[1].d).toBeCloseTo(-4)
    const sud = auFront(b, 1, ou)
    expect([sud.nous, sud.eux]).toEqual([0, 1])
    expect(sud.points[0].genre).toBe('belier')
    expect(sud.points[0].d).toBeCloseTo(5)
  })
  it('le cadreur montre une brèche dès qu’elle s’ouvre, puis lâche au premier geste', () => {
    const c = new Cadreur(relief())
    const secteurs = [0, 1.5].map((angle, i) => ({ nom: ['Porte de l’est', 'Mur du sud'][i], angle, x: 0, y: 0, hp: 100, max: 100, breche: false }))
    const b = { startedAt: 1, secteurs, effects: [], phase: 'siege', fighters: [0, 1].map((i) => ({ id: `a${i}`, camp: 'attaque', type: 'pillard', etat: 'siege', secteur: 0, x: 900, y: 445 })) }
    const s = { ...etat(4), battle: b } as unknown as Etat
    const pas = (n: number) => { for (let i = 0; i < n; i++) c.image(s, 0.05, () => null) }
    c.suivre()
    pas(60)
    expect(c.vue?.id).toBe('front0')
    s.battle = { ...s.battle!, secteurs: [secteurs[0], { ...secteurs[1], breche: true }] } as Etat['battle']
    pas(10)
    expect(c.vue?.id).toBe('front1')
    expect(c.dit).toContain('Brèche')
    c.lacher()
    expect(c.image(s, 0.05, () => null)).toBeNull()
  })
})
