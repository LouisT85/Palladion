import { describe, expect, it } from 'vitest'
import { Masque, type Bati } from './masque'
import type { Boite } from './morceaux'
import { CASE, COTE, DEMI, panDe, type Plein } from './pleins'

/** un pan de mur plein, de `x0` à `x1`, de `z0` à `z1`, haut de `h` mètres */
const mur = (x0: number, z0: number, x1: number, z1: number, h: number): Plein => {
  const [i, j, a, b] = [x0, z0, x1, z1].map((v) => Math.round((v + DEMI) / CASE))
  return { i, j, w: a - i, h: b - j, haut: new Uint8Array((a - i) * (b - j)).fill(h / CASE), cime: h / CASE }
}
const debout = (plein: Plein): Bati => ({ montee: 1, coupe: 1e4, chute: 0, plein })
const ville = (...l: [string, Bati][]) => l
const SANS = [0, 0, 0, 0]
/** un œil à hauteur d'homme au centre, qui regarde vers +x */
const lever = (m: Masque, l: [string, Bati][], { oeil = [0, 1.7, 0], cible = [1, 1.7, 0], sujet = SANS, fov = 0.9 } = {}) => m.lever(oeil, cible, fov, 2.1, sujet, l, new Map(l))
const caisse = (x: number, y: number, z: number, r = 0.5): Boite => [x - r, y - r, z - r, x + r, y + r, z + r]

describe('derrière les murs', () => {
  it("cache ce qui est derrière, et rien de ce qui est devant, à côté ou plus haut", () => {
    const m = new Masque()
    lever(m, ville(['a', debout(mur(10, -8, 12, 8, 5))]))
    expect(m.cache(caisse(20, 1, 0))).toBe(true)
    expect(m.cache(caisse(30, 5, 3))).toBe(true)
    expect(m.cache(caisse(6, 1, 0))).toBe(false)
    expect(m.cache(caisse(20, 9, 0))).toBe(false)
    expect(m.cache(caisse(14, 1, 11))).toBe(false)
    // à moitié caché n'est pas caché
    expect(m.cache([20, 0, 5, 22, 2, 30])).toBe(false)
    // sous l'œil comme au-dessus
    expect(m.cache([13, -3, -2, 16, -2, 2])).toBe(true)
  })
  it("ne dépend pas de l'endroit où l'on tourne la tête", () => {
    const m = new Masque()
    const l = ville(['a', debout(mur(10, -8, 12, 8, 5))], ['b', debout(mur(-14, -9, -11, 2, 6))])
    const vus = [caisse(20, 1, 0), caisse(20, 1, 6), caisse(20, 1, 18), caisse(-30, 1, -8), caisse(-5, 1, 0)]
    for (let a = 0; a < 6.28; a += 0.13) {
      lever(m, l, { cible: [Math.cos(a), 1.6, Math.sin(a)] })
      // hors du cadre, un doute vaut non ; dedans, la réponse est la même quel que soit le cap
      const dans = (x: number, z: number) => Math.cos(Math.atan2(z, x) - a) > 0.85
      if (dans(20, 0)) expect(m.cache(vus[0])).toBe(true)
      if (dans(20, 18)) expect(m.cache(vus[2])).toBe(false)
      if (dans(-30, -8)) expect(m.cache(vus[3])).toBe(true)
      if (dans(-5, 0)) expect(m.cache(vus[4])).toBe(false)
    }
  })
  it('se tait dès que le mur monte, se coupe, tombe ou disparaît, et reprend quand il est entier', () => {
    const m = new Masque()
    const o = debout(mur(10, -8, 12, 8, 5))
    const l = ville(['a', o])
    const cache = () => (lever(m, l), m.cache(caisse(20, 1, 0)))
    expect(cache()).toBe(true)
    for (const mal of [{ montee: 0.98 }, { coupe: 4 }, { chute: 0.01 }, { chute: -53 }, { leves: 3 }, { mort: true }, { plein: undefined }] as Partial<Bati>[]) {
      const avant = { ...o }
      Object.assign(o, mal)
      expect(cache(), JSON.stringify(mal)).toBe(false)
      for (const k of Object.keys(mal)) if (!(k in avant)) delete (o as unknown as Record<string, unknown>)[k]
      Object.assign(o, avant)
      expect(cache()).toBe(true)
    }
    // remplacé par un autre modèle, plus bas : c'est le neuf qui compte
    o.plein = mur(10, -8, 12, 8, 2)
    lever(m, l)
    expect([m.cache(caisse(20, 0.5, 0)), m.cache(caisse(20, 3, 0))]).toEqual([true, false])
    l.length = 0
    o.mort = true
    expect(cache()).toBe(false)
  })
  it("ne compte pas un mur qui s'efface entre l'œil et le chef", () => {
    const m = new Masque()
    const l = ville(['a', debout(mur(3, -8, 4, 8, 5))])
    lever(m, l)
    expect(m.cache(caisse(20, 1, 0))).toBe(true)
    lever(m, l, { sujet: [6, 1.4, 0, 1] })
    expect(m.cache(caisse(20, 1, 0))).toBe(false)
    expect(m.cache(caisse(8, 1, 0))).toBe(false)
    // loin de l'axe, le même mur reste plein
    expect(m.cache([14, 0, 16, 15, 1, 17])).toBe(true)
  })
  it("un mur où l'œil est entré ne cache rien, du ciel on ne cherche pas, sous terre non plus", () => {
    const m = new Masque()
    lever(m, ville(['a', debout(mur(-1, -8, 3, 8, 5))]))
    expect(m.cache(caisse(20, 1, 0))).toBe(false)
    const l = ville(['a', debout(mur(10, -8, 12, 8, 5))])
    lever(m, l, { oeil: [0, 40, 0], cible: [10, 0, 0] })
    expect(m.actif).toBe(false)
    lever(m, l, { oeil: [0, -1, 0], cible: [10, -1, 0] })
    expect(m.actif).toBe(false)
    m.ouvert = false
    lever(m, l)
    expect(m.actif).toBe(false)
  })
  it("un pan de rempart ne compte que fermé par ses deux voisins", () => {
    const m = new Masque()
    const pan = (n: number, bouts: [number, number] = [16, 16]): Bati => {
      const p = mur(10, -8 + (n - 1) * 16, 12, 8 + (n - 1) * 16, 5)
      return debout({ ...p, voisins: panDe(`remparts${n}`)!.voisins, bouts: bouts.map((h) => new Uint8Array(4).fill(h)) as [Uint8Array, Uint8Array] })
    }
    const [a, b, c] = [pan(0), pan(1), pan(2)]
    const l = ville(['remparts0', a], ['remparts1', b], ['remparts2', c])
    const cache = () => (lever(m, l), m.cache(caisse(20, 1, 0)))
    expect(cache()).toBe(true)
    a.chute = 0.1
    expect(cache()).toBe(false)
    a.chute = 0
    expect(cache()).toBe(true)
    // une brèche au bord du voisin ouvre le tube
    c.plein = pan(2, [0, 16]).plein
    expect(cache()).toBe(false)
    l.pop()
    expect(cache()).toBe(false)
  })
  it('jamais ne cache ce qu’une droite atteint : murs, boîtes et yeux au hasard', () => {
    let g = 11
    const R = (a = 0, b = 1) => a + ((g = (g * 16807) % 2147483647) / 2147483647) * (b - a)
    let [caches, droites] = [0, 0]
    for (let essai = 0; essai < 60; essai++) {
      const m = new Masque()
      const haut = new Float32Array(COTE * COTE)
      const l = Array.from({ length: 14 }, (_, k): [string, Bati] => {
        const [x, z] = [R(-50, 50), R(-50, 50)].map((v) => Math.round(v * 4) / 4)
        const p = mur(x, z, x + Math.round(R(1, 9)), z + Math.round(R(1, 9)), Math.round(R(2, 9) * 4) / 4)
        for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) haut[(j + p.j) * COTE + i + p.i] = Math.max(haut[(j + p.j) * COTE + i + p.i], p.cime * CASE)
        return [`m${k}`, debout(p)]
      })
      const oeil = [R(-55, 55), R(0.3, 9), R(-55, 55)]
      const cap = R(0, 6.28)
      const cible = [oeil[0] + Math.cos(cap), oeil[1] + R(-0.6, 0.4), oeil[2] + Math.sin(cap)]
      const fov = R(0.6, 1.2)
      lever(m, l, { oeil, cible, fov })
      for (let k = 0; k < 400; k++) {
        const [x, y, z] = [R(-90, 90), R(-1, 7), R(-90, 90)]
        const b: Boite = [x, y, z, x + R(0.2, 6), y + R(0.2, 3), z + R(0.2, 6)]
        // comme le moteur, on ne le demande que pour ce qui touche le cadre : ici, un point au moins devant l'œil
        if (!m.cache(b)) continue
        caches++
        for (let t = 0; t < 12; t++) {
          const p = [R(b[0], b[3]), R(b[1], b[4]), R(b[2], b[5])]
          const d = Math.hypot(p[0] - oeil[0], p[2] - oeil[2])
          const u = Math.abs(Math.atan2(Math.sin(Math.atan2(p[2] - oeil[2], p[0] - oeil[0]) - cap), Math.cos(Math.atan2(p[2] - oeil[2], p[0] - oeil[0]) - cap)))
          if (u > Math.atan(Math.tan(fov / 2) * 2.1)) continue
          droites++
          let arrete = false
          for (let q = 0; q < d && !arrete; q += 0.05) {
            const [i, j] = [oeil[0] + ((p[0] - oeil[0]) * q) / d, oeil[2] + ((p[2] - oeil[2]) * q) / d].map((v) => Math.floor((v + DEMI) / CASE))
            if (i >= 0 && j >= 0 && i < COTE && j < COTE) arrete = haut[j * COTE + i] > oeil[1] + ((p[1] - oeil[1]) * q) / d
          }
          expect(arrete, `${essai} ${oeil} ${p}`).toBe(true)
        }
      }
    }
    expect(caches).toBeGreaterThan(300)
    expect(droites).toBeGreaterThan(1500)
  })
})
