import { beforeEach, describe, expect, it } from 'vitest'
import { Doigts } from './doigts'
import { Regard } from './regard'

/*
 * LA CAMÉRA AU DOIGT. Le joueur l'a dit sans détour : au téléphone, bouger la caméra
 * était pénible. Le sol filait deux fois et demie moins vite que le doigt. Ce qui est
 * gardé ici, c'est qu'on TIENT la plaine : ce qu'on touche reste sous le doigt.
 */
const W = 832
const H = 340
const toile = { clientHeight: H, getBoundingClientRect: () => ({ left: 0, top: 44, width: W, height: H }), setPointerCapture: () => {} } as unknown as HTMLElement
const ndc = (x: number, y: number): [number, number, number] => [(x / W) * 2 - 1, 1 - ((y - 44) / H) * 2, W / H]

let r: Regard
let d: Doigts
let t = 0
const ev = (type: string, x: number, y: number, id = 1, souris = false) => ({ type, clientX: x, clientY: y, pointerId: id, pointerType: souris ? 'mouse' : 'touch', timeStamp: t, button: 0, buttons: 1, shiftKey: false }) as unknown as PointerEvent
function glisser(de: [number, number], a: [number, number], n = 12) {
  d.bas(ev('pointerdown', ...de))
  for (let i = 1; i <= n; i++) {
    t += 16
    d.bouge(ev('pointermove', de[0] + ((a[0] - de[0]) * i) / n, de[1] + ((a[1] - de[1]) * i) / n))
  }
}
const ecart = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1])

beforeEach(() => {
  t = 1000
  r = new Regard()
  r.changer('survol')
  d = new Doigts(toile, () => r)
})

describe('un doigt, vu du ciel', () => {
  it('tient la plaine : le point touché reste sous lui', () => {
    const pris = r.solSous(...ndc(400, 260))
    glisser([400, 260], [270, 200])
    expect(ecart(r.solSous(...ndc(270, 200)), pris)).toBeLessThan(0.3)
  })
  it('reste collé après être allé buter au bout du pays', () => {
    glisser([700, 330], [40, 70], 40)
    t += 200
    d.haut(ev('pointerup', 40, 70))
    const pris = r.solSous(...ndc(300, 250))
    glisser([300, 250], [420, 290])
    expect(ecart(r.solSous(...ndc(420, 290)), pris)).toBeLessThan(0.3)
  })
  it('laisse filer la plaine si l’on lâche en mouvement, pas si l’on s’est arrêté', () => {
    const suite = (attente: number) => {
      r.recentrer()
      glisser([300, 220], [460, 220], 6)
      t += attente
      const x = r.but.x
      d.haut(ev('pointerup', 460, 220))
      for (let i = 0; i < 30; i++) r.camera(1 / 60, W / H)
      return Math.abs(r.but.x - x)
    }
    expect(suite(8)).toBeGreaterThan(3)
    expect(suite(300)).toBeLessThan(0.2)
  })
  it('un pouce qui tremble touche, il ne glisse pas', () => {
    const avant = { ...r.but }
    d.bas(ev('pointerdown', 300, 200))
    d.bouge(ev('pointermove', 303, 202))
    expect(d.haut(ev('pointerup', 303, 202))).toBe(true)
    expect(r.but).toEqual(avant)
    glisser([300, 200], [330, 200])
    expect(d.haut(ev('pointerup', 330, 200))).toBe(false)
  })
})

describe('deux doigts', () => {
  it('pincent sans que le lieu visé s’échappe', () => {
    const [dist, centre] = [r.but.dist, r.solSous(...ndc(420, 220))]
    d.bas(ev('pointerdown', 380, 220, 1))
    d.bas(ev('pointerdown', 460, 220, 2))
    for (let i = 1; i <= 10; i++) {
      d.bouge(ev('pointermove', 380 - i * 4, 220, 1))
      d.bouge(ev('pointermove', 460 + i * 4, 220, 2))
    }
    expect(r.but.dist).toBeLessThan(dist * 0.6)
    expect(ecart(r.solSous(...ndc(420, 220)), centre)).toBeLessThan(0.5)
  })
  it('l’un se lève, la vue ne saute pas : l’autre reprend la plaine là où il est', () => {
    d.bas(ev('pointerdown', 300, 200, 1))
    d.bas(ev('pointerdown', 500, 260, 2))
    d.bouge(ev('pointermove', 280, 190, 1))
    d.bouge(ev('pointermove', 520, 270, 2))
    d.haut(ev('pointerup', 280, 190, 1))
    const { x, z } = r.but
    d.bouge(ev('pointermove', 521, 270, 2))
    expect(Math.hypot(r.but.x - x, r.but.z - z)).toBeLessThan(1)
  })
})

it('à la souris, le bouton gauche tourne toujours autour de la cité', () => {
  const { x, z, lacet } = r.but
  d.bas(ev('pointerdown', 300, 200, 1, true))
  d.bouge(ev('pointermove', 360, 200, 1, true))
  expect(r.but.lacet).not.toBeCloseTo(lacet, 2)
  expect([r.but.x, r.but.z]).toEqual([x, z])
})
