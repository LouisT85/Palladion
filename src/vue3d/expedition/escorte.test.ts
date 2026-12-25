import { describe, expect, it, vi } from 'vitest'
import { Regard } from '../regard'
import { Escorte, foyer, poste, type Homme, type Sol } from './escorte'

const h = (id: string, x: number, z: number, nous = true, choc = false): Homme => ({ id, p: [x, 0, z], nous, choc })
const plaine: Sol = { tient: () => true, voit: () => true, chemin: (_x, _z, x, z) => [[x, z]] }
/** dix pas au large, trois paires aux prises ; plus loin, un duel */
const melee = [h('a', 0, 0, true, true), h('b', 0, 1.5, true, true), h('c', 0, 3, true, true), h('x', 1.4, 0, false, true), h('y', 1.4, 1.5, false, true), h('z', 1.4, 3, false, true), h('d', 20, 0, true, true), h('w', 21, 0, false, true)]

describe('le cœur du combat', () => {
  it('est la mêlée la plus dense, vue du côté des nôtres', () => {
    const f = foyer(melee, '', [0, 0])!
    expect(['a', 'b', 'c']).toContain(f.id)
    expect(f.melee).toBe(true)
    expect(f.c[0]).toBeCloseTo(0.7)
    expect(f.c[2]).toBeCloseTo(1.5)
    expect(f.face[0]).toBeCloseTo(1)
  })
  it('ne saute pas d’un corps à corps à un autre à peine plus gros', () => {
    const l = [h('a', 0, 0, true, true), h('x', 1, 0, false), h('b', 20, 0, true, true), h('c', 20, 1, true), h('y', 21, 0, false)]
    expect(foyer(l, '', [10, 0])!.id).not.toBe('a')
    expect(foyer(l, 'a', [10, 0])!.id).toBe('a')
  })
  it('en marche, est la tête de la colonne, tournée vers la porte', () => {
    const f = foyer([h('a', 40, 0), h('b', 50, 0), h('c', 60, 0), h('x', 0, 0, false)], '', [29, 0])!
    expect(f).toMatchObject({ id: 'a', melee: false })
    expect(f.face[0]).toBeCloseTo(-1)
  })
  it('n’est nulle part quand plus personne ne tient debout', () => {
    expect(foyer([h('x', 0, 0, false)], '', [0, 0])).toBeNull()
  })
})

describe('le poste du chef', () => {
  const f = foyer(melee, '', [0, 0])!
  it('est derrière les siens, de trois quarts et tout près', () => {
    const [x, z] = poste(f, [-10, 1.5], melee, plaine)!
    expect(x).toBeLessThan(0)
    expect(Math.abs(z - f.c[2])).toBeGreaterThan(1)
    expect(Math.hypot(x - f.c[0], z - f.c[2])).toBeLessThan(6)
  })
  it('évite ce qui cache la vue, et les endroits où l’on ne se tient pas', () => {
    // une maison barre tout ce qui vient du sud
    const [, z] = poste(f, [-10, 1.5], melee, { ...plaine, voit: (_x, z0) => z0 < 1.5 })!
    expect(z).toBeLessThan(1.5)
    expect(poste(f, [-10, 0], melee, { ...plaine, tient: () => false })).toBeNull()
  })
})

describe('l’escorte', () => {
  const jouer = (e: Escorte, r: Regard, n: number) => {
    for (let i = 0; i < n; i++) {
      e.image(0.05, r, () => melee, [0, 0])
      r.camera(0.05, 2)
    }
  }
  const chef = () => {
    const r = new Regard()
    r.mur = false
    r.mode = 'pied'
    r.pays = { hauteur: () => 0, eau: -99, fond: -99 }
    r.placer(-30, 10)
    return r
  }
  it('mène le chef au combat et garde les yeux dessus', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    jouer(e, r, 240)
    expect(Math.hypot(r.px - 0.7, r.pz - 1.5)).toBeLessThan(8)
    const vers = Math.atan2(0.7 - r.px, r.pz - 1.5)
    expect(Math.cos(vers - r.plac)).toBeGreaterThan(0.97)
    // bien placé, il ne court plus d'un bout à l'autre
    const [x, z] = [r.px, r.pz]
    jouer(e, r, 80)
    expect(Math.hypot(r.px - x, r.pz - z)).toBeLessThan(0.5)
  })
  it('rend la main dès que le pouce pousse, et la reprend sur demande', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    e.lache = vi.fn()
    jouer(e, r, 10)
    expect(r.veille).not.toBeNull()
    r.pouce = [0, -1, false]
    jouer(e, r, 1)
    expect(e.lache).toHaveBeenCalledTimes(1)
    expect(e.active).toBe(false)
    expect(r.veille).toBeNull()
    r.pouce = [0, 0, false]
    e.suivre()
    jouer(e, r, 10)
    expect(r.veille).not.toBeNull()
  })
  it('du ciel, descend au ras de la mêlée', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    r.changer('survol')
    jouer(e, r, 60)
    expect(r.suivi!.dist).toBeLessThan(20)
    expect(r.suivi!.x).toBeCloseTo(0.7, 0)
  })
  it('l’œil est derrière lui et plus haut que les casques, la mêlée au milieu de l’image, sans qu’on ait à approcher', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    jouer(e, r, 240)
    const { oeil, cible } = r.plan!
    expect(oeil[1]).toBeGreaterThan(3)
    // à portée de vue d'un geste d'homme, et le chef entre l'œil et la mêlée
    const [mx, mz] = [0.7, 1.5]
    expect(Math.hypot(oeil[0] - mx, oeil[2] - mz)).toBeLessThan(12)
    expect(Math.hypot(oeil[0] - mx, oeil[2] - mz)).toBeGreaterThan(Math.hypot(r.px - mx, r.pz - mz))
    const l = Math.hypot(cible[0] - oeil[0], cible[2] - oeil[2])
    expect(((mx - oeil[0]) * (cible[0] - oeil[0]) + (mz - oeil[2]) * (cible[2] - oeil[2])) / l / Math.hypot(mx - oeil[0], mz - oeil[2])).toBeGreaterThan(0.95)
  })
  it('un toit devant l’œil : il monte ou tourne, il n’y reste pas', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    jouer(e, r, 240)
    const [x, y, z] = r.plan!.oeil
    r.arrete = (a, b, c) => Math.hypot(a - x, c - z) < 1.5 && b < y + 0.8
    jouer(e, r, 80)
    const [a, b, c] = r.plan!.oeil
    expect(Math.hypot(a - x, c - z) > 1.5 || b > y + 0.8).toBe(true)
  })
  it('le toit d’un bélier ne reste pas devant la mêlée', () => {
    const [e, r] = [new Escorte(plaine), chef()]
    jouer(e, r, 240)
    const [x, , z] = r.plan!.oeil
    const belier: Homme = { ...h('b1', (x + 0.7) / 2, (z + 1.5) / 2), engin: true }
    for (let i = 0; i < 80; i++) {
      e.image(0.05, r, () => [...melee, belier], [0, 0])
      r.camera(0.05, 2)
    }
    const o = r.plan!.oeil
    expect(o[1] > 5 || Math.hypot(o[0] - x, o[2] - z) > 2).toBe(true)
  })
  it('tourner la tête laisse l’œil où il est ; un pas ramène la caméra dans le dos du chef', () => {
    const suivre = () => {
      const [e, r] = [new Escorte(plaine), chef()]
      r.prise = () => e.lacher(r)
      jouer(e, r, 240)
      return { e, r }
    }
    const { e, r } = suivre()
    const avant = r.camera(0.02, 2).oeil
    r.tourner(200, 0)
    jouer(e, r, 20)
    expect(e.active).toBe(false)
    const c = r.camera(0.02, 2).oeil
    expect(Math.hypot(c[0] - avant[0], c[1] - avant[1], c[2] - avant[2])).toBeLessThan(0.1)

    const q = suivre()
    q.r.pouce = [0, -1, false]
    jouer(q.e, q.r, 2)
    expect(q.e.active).toBe(false)
    expect(q.r.plan).toBeNull()
  })
})
