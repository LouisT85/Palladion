import { afterEach, describe, expect, it, vi } from 'vitest'
import { brins, carreau, pousse, TAPIS, terresNues } from './gazon'
import { lireManette } from './manette'
import { Obstacles } from './obstacles'
import { Regard, ressort, ressortMobile, SPRINT, TROT } from './regard'

const DT = 1 / 60
/** l'écart d'un angle à l'autre, ramené au demi-tour */
const ecart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

describe('la marche du chef', () => {
  it.each([1 / 30, 1 / 60, 1 / 144])('le ressort rejoint son but sans jamais le dépasser (pas de %f s)', (dt) => {
    let [x, v] = [0, 0]
    for (let t = 0; t < 1.5; t += dt) {
      ;[x, v] = ressort(x, v, 1, 0.2, dt)
      expect(x).toBeLessThanOrEqual(1.0001)
    }
    expect(x).toBeCloseTo(1, 2)
  })

  it('derrière un but qui avance, la traîne ne dépend pas de la durée des images', () => {
    const courir = (motif: number[]) => {
      let [x, v, but] = [0, 0, 0]
      const l: number[] = []
      for (let i = 0; i < 200; i++) {
        const dt = motif[i % motif.length]
        ;[x, v] = ressortMobile(x, v, but, but + SPRINT * dt, 0.1, dt)
        but += SPRINT * dt
        if (i > 60) l.push(but - x)
      }
      return l
    }
    const l = [courir([1 / 60]), courir([1 / 60, 1 / 30]), courir([1 / 60, 1 / 60, 1 / 20])].flat()
    expect(Math.max(...l) - Math.min(...l)).toBeLessThan(1e-6)
  })

  it('le chef qui court ne tremble pas devant la caméra quand la cadence hésite', () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    r.touches.add('KeyW')
    r.touches.add('ShiftLeft')
    const loin: number[] = []
    for (let i = 0; i < 160; i++) {
      const { oeil } = r.camera(i % 2 ? 1 / 30 : 1 / 60, 1.7)
      if (i > 130) loin.push(Math.hypot(oeil[0] - r.px, oeil[2] - r.pz))
    }
    // avant : le sol parcouru en un soixantième de seconde, douze centimètres, d'une image à l'autre
    for (let i = 1; i < loin.length; i++) expect(Math.abs(loin[i] - loin[i - 1])).toBeLessThan(0.01)
  })

  it('un demi-tour brusque ne fait sauter ni la caméra ni le corps', () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    for (let i = 0; i < 120; i++) r.camera(DT, 1.7)
    let oeil = r.camera(DT, 1.7).oeil
    let corps = r.corps
    let [saut, tour, loin] = [0, 0, 0]
    const depart = [r.px, r.pz]
    for (let i = 0; i < 360; i++) {
      r.touches.clear()
      r.touches.add(i < 120 ? 'KeyW' : i < 240 ? 'KeyS' : 'KeyA')
      const c = r.camera(DT, 1.7).oeil
      saut = Math.max(saut, Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2]) / DT)
      tour = Math.max(tour, ecart(r.corps, corps) / DT)
      loin = Math.max(loin, Math.hypot(r.px - depart[0], r.pz - depart[1]))
      oeil = c
      corps = r.corps
    }
    expect(loin).toBeGreaterThan(3)
    expect(saut).toBeLessThan(20)
    expect(tour).toBeLessThan(14.1)
  })
})

describe('le gazon', () => {
  it('un carreau porte tous ses brins, une fois chacun, et le palier le plus sobre n’en a pas', () => {
    expect(TAPIS[0]).toHaveLength(0)
    for (const t of TAPIS.flat()) {
      const l = brins(t)
      const s = t.seg * 2 + 1
      expect(Math.max(...l)).toBe(carreau(t) ** 2 * s - 1)
      expect(l.length).toBe(carreau(t) ** 2 * (s - 2) * 3)
      // aucun triangle ne relie deux brins
      for (let i = 0; i < l.length; i += 3) expect(Math.floor(l[i] / s)).toBe(Math.floor(l[i + 2] / s))
      // tous les carreaux à portée tiennent dans la liste du moteur
      expect((t.n * 1.1 / carreau(t) + 2) ** 2).toBeLessThan(4096)
    }
  })
  it('on ne sème pas sous les dalles, mais bien à leur bord', () => {
    const cote = 340
    const px = new Uint8Array(cote * cote * 4)
    // tout dallé à l'ouest de zéro
    for (let j = 0; j < cote; j++) for (let i = 0; i < cote / 2; i++) px[(j * cote + i) * 4 + 1] = 200
    const t = terresNues(px, cote)
    expect(pousse(t, 10, 10, 1)).toBe(true)
    expect(pousse(t, -10, 10, 1)).toBe(false)
    expect(pousse(t, -1.2, 10, 1)).toBe(true)
  })
})

describe('la manette', () => {
  const brancher = (axes: number[], ...boutons: number[]) =>
    vi.stubGlobal('navigator', { getGamepads: () => [null, { connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: boutons.includes(i) })) }] })
  afterEach(() => vi.unstubAllGlobals())
  const vitesse = () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    let v = 0
    for (let i = 0; i < 90; i++) {
      const [x, z] = [r.px, r.pz]
      lireManette(r, DT, true)
      r.camera(DT, 1.7)
      v = Math.hypot(r.px - x, r.pz - z) / DT
    }
    return v
  }
  it('le stick dose le pas, la gâchette fait courir, le jeu mécanique ne compte pas', () => {
    brancher([0.05, -0.1, 0, 0])
    expect(vitesse()).toBe(0)
    brancher([0, -0.55, 0, 0])
    expect(vitesse()).toBeCloseTo(TROT * 0.493, 1)
    brancher([0, -1, 0, 0])
    expect(vitesse()).toBeCloseTo(TROT, 1)
    brancher([0, -1, 0, 0], 7)
    expect(vitesse()).toBeCloseTo(SPRINT, 1)
  })
  it('un bouton tenu ne vaut qu’un appui, et rien ne passe sous une fenêtre', () => {
    const vus: string[] = []
    const note = (e: KeyboardEvent) => vus.push(e.code)
    window.addEventListener('keydown', note)
    const r = new Regard()
    r.mode = 'pied'
    brancher([0, -1, 0, 0], 2)
    for (let i = 0; i < 5; i++) lireManette(r, DT, true)
    expect(vus).toEqual(['KeyE'])
    lireManette(r, DT, false)
    expect(r.pousse).toEqual([0, 0])
    window.removeEventListener('keydown', note)
  })
})
