import { describe, expect, it } from 'vitest'
import { fondre, partager, type Flux } from './flux'
import { C, MAT, Maillage, PAS } from './maillage'
import { dUnTrait } from './maths'
import { decouper, type Boite, type Decoupe, type Rangs } from './morceaux'
import * as SHADERS from './shaders'

const boite = (m: Maillage): Boite => {
  const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * 8)
  const b: Boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) [b[k], b[k + 3]] = [Math.min(b[k], f[i * 8 + k]), Math.max(b[k + 3], f[i * 8 + k])]
  return b
}
const modele = (m: Maillage, bornes?: [number, number, number, number?]): Decoupe => decouper(m.tampon(), m.idx, m.idx.length, boite(m), bornes, 'un', true)
const tirer = (m: Maillage, d: Decoupe, legers: Rangs[] = [], idx: ArrayLike<number> = d.idx, octets = [m.tampon()]) => dUnTrait(fondre({ octets, idx, base: d.base, legers, pare: d.pare }))!

/** les triangles d'un flux, en mètres ; `g` : 0 les pleins, 1 ce qui se troue */
function triangles(x: Flux, g: number): string[] {
  const mots = g ? new Uint16Array(x.troues.buffer) : x.pleins
  const l: string[] = []
  const [de, fin] = g ? [x.coupure, x.idx.length] : [0, x.coupure]
  for (let i = de; i < fin; i += 3)
    l.push([0, 1, 2].map((s) => [0, 1, 2].map((k) => (x.coin[k] + mots[x.idx[i + s] * (g ? 8 : 4) + k] * x.grain[k]).toFixed(2)).join(',')).join(' '))
  return l
}
const attendus = (m: Maillage, garder: (mat: number) => boolean): string[] => {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, m.n * 8)
  const l: string[] = []
  for (let i = 0; i < m.idx.length; i += 3) if (garder(o[m.idx[i] * PAS + 28])) l.push([0, 1, 2].map((s) => [0, 1, 2].map((k) => f[m.idx[i + s] * 8 + k].toFixed(2)).join(',')).join(' '))
  return l
}

describe('ce que lit l’ombre', () => {
  it('une boîte n’a plus que ses huit coins, et les mêmes triangles', () => {
    const m = new Maillage()
    m.boite(3, 0, -2, 2, 3, 1, MAT.PIERRE, C.pierre, true)
    const x = tirer(m, modele(m))
    expect(m.n).toBe(24)
    expect(x.pleins.length / 4).toBe(8)
    expect(triangles(x, 0).sort()).toEqual(attendus(m, () => true).sort())
    expect(x.coupure).toBe(x.idx.length)
    expect(x.idx).toBeInstanceOf(Uint16Array)
  })

  it('deux matières au même endroit ne font qu’un sommet ; ce que le vent remue garde sa souplesse', () => {
    const m = new Maillage()
    m.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], MAT.PIERRE, C.pierre)
    m.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], MAT.BOIS, C.bois)
    m.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], MAT.TISSU, C.bleu, 0, 0, 200)
    const x = tirer(m, modele(m))
    expect(x.pleins.length / 4).toBe(8)
    const codes = new Set(Array.from({ length: 8 }, (_, i) => x.pleins[i * 4 + 3]))
    expect(codes).toEqual(new Set([0, (MAT.TISSU << 8) | 200]))
  })

  it('les feuilles gardent leur découpe, les flammes n’ont pas d’ombre', () => {
    const m = new Maillage()
    m.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], MAT.FEUILLE, C.vert, 3, 5, 90)
    m.quad([4, 0, 0], [5, 0, 0], [5, 1, 0], [4, 1, 0], MAT.FEU, C.or)
    m.boite(0, 0, 4, 1, 1, 1, MAT.BOIS, C.bois)
    const x = tirer(m, modele(m))
    expect(triangles(x, 1).sort()).toEqual(attendus(m, (k) => k === MAT.FEUILLE).sort())
    expect(triangles(x, 0).sort()).toEqual(attendus(m, (k) => k === MAT.BOIS).sort())
    const uv = new Float32Array(x.troues.buffer)
    expect([uv[2], uv[3]]).toEqual([3, 5])
    expect(new Uint16Array(x.troues.buffer)[3]).toBe((MAT.FEUILLE << 8) | 90)
  })

  it('seul ce qui porte ombre y entre, et les versions de loin suivent, sommets ajoutés compris', () => {
    const m = new Maillage()
    m.boite(0, 0, 0, 1, 1, 1, MAT.BOIS, C.bois)
    const corps = m.idx.length
    m.boite(2, 0, 0, 0.1, 0.1, 0.1, MAT.BRONZE, C.bronze)
    const d = modele(m, [0, m.idx.length, m.idx.length, corps])
    expect(d.pare).toBe(true)
    // une version de loin : un seul triangle, dont les sommets suivent ceux du modèle
    const plus = new Maillage()
    plus.quad([0, 0, 9], [1, 0, 9], [1, 1, 9], [0, 1, 9], MAT.PIERRE, C.pierre)
    const idx = Uint32Array.from([...d.idx, m.n, m.n + 1, m.n + 2, 0, 1, 2])
    const n = d.idx.length
    const loin: Rangs = [[Uint32Array.of(n, n + 3), Uint32Array.of(n + 3, n + 6)], [Uint32Array.of(n + 6, n + 6), Uint32Array.of(n + 6, n + 6)]]
    const x = tirer(m, d, [loin], idx, [m.tampon(), plus.tampon()])
    expect(x.base[0][1][1] - x.base[0][0][0]).toBe(corps)
    expect(x.base[0][2]).toEqual(new Uint32Array(2).fill(x.base[0][1][1]))
    // la seconde couche ne porte pas ombre : elle n'est pas là
    const [l] = x.legers
    expect([l[0][0][0], l[0][0][1], l[0][1][1]]).toEqual([corps, corps + 3, corps + 3])
    expect(triangles(x, 0).slice(-1)).toEqual(['0.00,0.00,9.00 1.00,0.00,9.00 1.00,1.00,9.00'])
    // la même en trois couches, l'esquisse à part : c'est alors la deuxième qui porte ombre, et la troisième qui n'est pas là
    const vide = Uint32Array.of(n + 6, n + 6)
    const trois: Rangs = [[Uint32Array.of(n, n), Uint32Array.of(n, n + 3), Uint32Array.of(n + 3, n + 6)], [vide, vide, vide]]
    const [t] = tirer(m, d, [trois], idx, [m.tampon(), plus.tampon()]).legers
    expect(t[0].map((r) => r[1] - r[0])).toEqual([0, 3, 0])
  })

  it('un quartier entier tient au millimètre et demi ; un pays, non', () => {
    const m = new Maillage()
    m.boite(-60, 0, 0, 1, 1, 1, MAT.BOIS, C.bois)
    m.boite(60, 0, 40, 1, 1, 1, MAT.BOIS, C.bois)
    expect(Math.max(...tirer(m, modele(m)).grain)).toBeLessThan(0.002)
    m.boite(600, 0, 0, 1, 1, 1, MAT.BOIS, C.bois)
    expect(tirer(m, modele(m))).toBeNull()
  })

  it('les plages se coupent où commence ce qui se troue', () => {
    expect(partager([0, 30, 60, 120, 150, 180], 90)).toEqual([[0, 30, 60, 90], [90, 120, 150, 180]])
    expect(partager([0, 30], 90)).toEqual([[0, 30], []])
  })

  it('son shader place les sommets comme l’autre : seuls les attributs changent', () => {
    const corps = (s: string) => s.slice(s.indexOf('layout(location=5)'))
    expect(corps(SHADERS.VS_OMBRE_FINE)).toBe(corps(SHADERS.VS_OMBRE))
    expect(SHADERS.VS_OMBRE_FINE).toContain('in uvec4 oPlace')
  })
})
