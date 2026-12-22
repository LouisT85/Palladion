import { describe, expect, it } from 'vitest'
import { useGame } from '../game/store'
import type { BattleEffect, BattleState, GodId } from '../game/types'
import { trancheDe } from './cite/murs'
import { Divin, ENTRE_ECLATS, registreDe } from './divin'
import { dieu, POSES } from './dieux'
import type { Maillage } from './maillage'
import type { Ambiance, Camera, Moteur } from './moteur'

const DIEUX: GodId[] = ['zeus', 'poseidon', 'athena', 'ares']
/** un moteur de papier : il retient ce qu'on lui demande de peindre */
function monter() {
  const poses = new Map<string, number>()
  const objets = new Map<string, { coupe: number }>()
  const m = { qualite: 2, particules: [], eclairs: [], flash: 0, divin: null, grouper: () => {}, repartir: (k: string, _: Float32Array, n: number) => poses.set(k, n),
    objet: (k: string) => objets.get(k),
    poser: (k: string, o: unknown) => (o ? objets.set(k, { coupe: 1e4 }).get(k) : (objets.delete(k), null)),
    renommer: (de: string, vers: string) => (objets.set(vers, objets.get(de)!), objets.delete(de)) }
  const d = new Divin(m as unknown as Moteur)
  d.trembler({ oeil: [60, 20, 0], cible: [0, 2, 0], fov: 0.9 } as unknown as Camera)
  return { m: m as unknown as Moteur, d, poses, objets }
}
const b = { campJoueur: 'defense', fighters: [], secteurs: [] } as unknown as BattleState
const effet = (dieu: GodId, palier: number, id = 'a'): BattleEffect => ({ id, type: 'divin', dieu, palier, x: 0, y: 0, until: 0 })
const ciel = { nuit: 0, couvert: 0.2, vent: 1, lumiere: [3, 3, 3], zenith: [1, 1, 1], horizon: [1, 1, 1], ambHaut: [1, 1, 1], ambBas: [1, 1, 1] } as unknown as Ambiance
/** joue `s` secondes, et regarde à chaque image */
const jouer = (o: ReturnType<typeof monter>, s: number, voir?: (t: number) => void) => {
  for (let t = 0; t < s; t += 1 / 30) {
    o.m.particules = []
    o.d.image(1 / 30)
    voir?.(t)
  }
}

describe('la main des dieux', () => {
  it('cinq registres, comme sur la carte', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(registreDe)).toEqual([0, 0, 1, 1, 2, 3, 4])
  })
  it('chaque dieu a un corps, et une main levée au-dessus de la taille', () => {
    for (const g of DIEUX) {
      expect(dieu(g, 2).idx.length).toBeGreaterThan(500)
      expect(POSES[g].droite[1]).toBeGreaterThan(0.66)
    }
  })
  for (const g of DIEUX)
    it(`${g} : paraît, frappe, puis tout s'éteint`, () => {
      const o = monter()
      o.d.signaler(effet(g, 6), 33, 0, b)
      let vu = 0
      jouer(o, 9, () => (vu = Math.max(vu, o.m.divin?.dieu?.vie[0] ?? 0)))
      expect(vu).toBeGreaterThan(0.95)
      jouer(o, 30)
      expect(o.m.divin).toBeNull()
      expect(o.m.particules).toHaveLength(0)
      expect(o.m.eclairs).toHaveLength(0)
      expect(o.d.ciel(ciel)).toBe(ciel)
    })
  it("l'offensé n'obtient ni loup, ni choc, ni trace au sol", () => {
    for (const g of DIEUX) {
      const o = monter()
      o.d.signaler(effet(g, 0), 33, 0, b)
      jouer(o, 4, () => {
        expect(o.m.divin?.dieu?.vie[0] ?? 0).toBeLessThan(0.7)
        expect(o.m.divin?.ondes.p ?? []).toHaveLength(0)
        expect(o.m.divin?.brulures.p ?? []).toHaveLength(0)
        expect(o.poses.get('d-loup')).toBe(0)
      })
    }
  })
  it('la foudre tombe sur chacun, plusieurs traits se voient ensemble, et le ciel ne clignote pas', () => {
    const o = monter()
    for (let i = 0; i < 6; i++) o.d.signaler(effet('zeus', 6, `z${i}`), 40 + i * 2, i * 3, b)
    const eclats: number[] = []
    let avant = 0
    let ensemble = 0
    let marques = 0
    jouer(o, 6, (t) => {
      if (o.m.flash > avant + 0.05) eclats.push(t)
      avant = o.m.flash
      const pieds = new Set((o.m.eclairs as [number[], number[], number, number][]).filter((e) => e[1][1] < 0.6).map((e) => Math.round(e[1][2] / 3)))
      ensemble = Math.max(ensemble, pieds.size)
      marques = Math.max(marques, (o.m.divin?.brulures.p.length ?? 0) / 4)
    })
    expect(ensemble).toBeGreaterThan(1)
    expect(marques).toBeGreaterThanOrEqual(6)
    expect(eclats.length).toBeGreaterThan(1)
    for (let i = 1; i < eclats.length; i++) expect(eclats[i] - eclats[i - 1]).toBeGreaterThan(ENTRE_ECLATS - 0.05)
  })
  it('la bénédiction se lit sur les hommes, et cesse à l’heure dite', () => {
    const o = monter()
    const s = useGame.getState()
    o.d.observer(s, { ...b, defBuffUntil: 5000, atkBuffUntil: 3000 }, 1000, null)
    expect(o.d.benir([0.5, 1, 1])).toEqual([12.5, 1, 1])
    jouer(o, 0.1)
    expect(o.m.divin?.beni).toEqual([1, 1])
    o.d.observer(s, { ...b, defBuffUntil: 5000, atkBuffUntil: 3000 }, 4000, null)
    expect(o.d.benir([0.5, 1, 1])).toEqual([4.5, 1, 1])
    o.d.observer(s, { ...b, defBuffUntil: 5000, atkBuffUntil: 3000 }, 5001, null)
    expect(o.d.benir([0.5, 1, 1])).toEqual([0.5, 1, 1])
  })
  it('un pan relevé monte devant l’ancien, qui ne s’en va qu’à la fin, et les gardes attendent la pierre', () => {
    const o = monter()
    const pierre = {} as Maillage
    const cle = `remparts${trancheDe(0.4)}`
    const lieux = (breches: number[]) => ({ caserne: [23, 0, 5] as [number, number, number], autel: null, breches })
    const s = useGame.getState()
    const garde = [Math.cos(0.4) * 33, 3.4, Math.sin(0.4) * 33] as const
    o.d.remplacer(cle, pierre)
    o.d.observer(s, null, 1000, lieux([0.4]))
    o.d.observer(s, null, 1000, lieux([]))
    o.d.image(0.03)
    expect(o.d.tient(...garde)).toBe(false)
    o.d.remplacer(cle, pierre)!.coupe = 0.5
    o.d.image(0.03)
    expect(o.objets.has(`reste-${cle}`)).toBe(true)
    o.objets.get(cle)!.coupe = 4
    o.d.image(0.03)
    expect(o.d.tient(...garde)).toBe(true)
    expect(o.d.tient(garde[0], 7, garde[2])).toBe(false)
    o.objets.get(cle)!.coupe = 1e4
    o.d.image(0.03)
    expect(o.objets.has(`reste-${cle}`)).toBe(false)
    expect(o.d.tient(garde[0], 7, garde[2])).toBe(true)
  })
  it('quand la vue change de plan, le dieu s’y replace', () => {
    const o = monter()
    o.d.signaler(effet('zeus', 6), 33, 0, b)
    jouer(o, 0.5)
    const c = { oeil: [-60, 20, 8], cible: [0, 2, 0], fov: 0.9 } as unknown as Camera
    o.d.trembler(c)
    o.d.image(1 / 30)
    const [x, , z] = o.m.divin!.dieu!.lieu
    const e = Math.atan2(z - 8, x + 60) - Math.atan2(-8, 60)
    expect(Math.abs(e)).toBeLessThan(0.5)
  })
  it('hors de tout combat, Poséidon relève les pans et Arès presse les recrues', () => {
    const o = monter()
    const s = useGame.getState()
    const lieux = (breches: number[]) => ({ caserne: [23, 0, 5] as [number, number, number], autel: null, breches })
    const prier = (g: GodId) => ({ ...s, gods: { ...s.gods, [g]: { ...s.gods[g], cooldownUntil: 1e6 } } })
    o.d.observer(s, null, 1000, lieux([0.4, 2]))
    jouer(o, 0.1)
    expect(o.m.divin).toBeNull()
    o.d.observer(prier('poseidon'), null, 1000, lieux([]))
    jouer(o, 0.5)
    expect(o.m.divin?.dieu?.cle).toBe('dieu-poseidon')
    expect(o.m.divin?.pans.filter((_, i) => i % 4 === 0)).toEqual([0.4, 2])
    jouer(o, 4)
    expect(o.m.divin?.pans ?? []).toHaveLength(0)
    const p = monter()
    p.d.observer(s, null, 1000, lieux([]))
    p.d.observer(prier('ares'), null, 1000, lieux([]))
    jouer(p, 0.5)
    expect(p.m.divin?.dieu?.cle).toBe('dieu-ares')
  })
  it('chaque héros laisse son signe, puis s’efface', () => {
    for (const [h, cle] of [['hector', 'd-ecu'], ['ajax', 'd-tour'], ['achille', 'd-lame'], ['diomede', 'd-lame']] as const) {
      const o = monter()
      o.d.signaler({ id: h, type: 'heros', heros: h, x: 0, y: 0, debut: 0, until: 2600 }, 33, 0, b)
      let vu = 0
      jouer(o, 3, () => (vu = Math.max(vu, o.poses.get(cle) ?? 0)))
      expect(vu, h).toBeGreaterThan(0)
      expect(o.poses.get(cle)).toBe(0)
      expect(o.m.divin?.dieu ?? null).toBeNull()
    }
  })
})
