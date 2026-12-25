import { beforeAll, describe, expect, it } from 'vitest'
import { alleger, bords } from './allege'
import { batir } from './cite'
import { MAT, Maillage, orienterBois, PAS } from './maillage'
import { pret, Reducteur, simplifier } from './simplifie'
import { chlamyde } from './personnages'
import { reduire } from './tailleur'
import { maillerTerrain } from './terrain'

beforeAll(() => pret())
const tous = (m: Maillage, ajout: Uint8Array): Uint8Array => {
  const t = new Uint8Array(m.n * PAS + ajout.length)
  t.set(m.tampon())
  t.set(ajout, m.n * PAS)
  return t
}
const reel = (o: Uint8Array) => new Float32Array(o.buffer, o.byteOffset, o.byteLength >> 2)
const edifice = (id: 'forge' | 'agora' | 'port', n = 3) => {
  const { m } = batir(id, n)
  orienterBois(m)
  return m
}
type V = [number, number, number]
/** de `p` au triangle `t` : sa distance au plan quand il tombe dedans, sinon au plus proche de ses côtés */
function distance(p: V, a: V, b: V, c: V): number {
  const m = (x: V, y: V): V => [x[0] - y[0], x[1] - y[1], x[2] - y[2]]
  const d = (x: V, y: V) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
  const cote = (x: V, y: V) => {
    const e = m(y, x)
    const u = Math.min(1, Math.max(0, d(m(p, x), e) / Math.max(d(e, e), 1e-12)))
    return Math.hypot(p[0] - x[0] - e[0] * u, p[1] - x[1] - e[1] * u, p[2] - x[2] - e[2] * u)
  }
  const [u, v, w] = [m(b, a), m(c, a), m(p, a)]
  const [uu, uv, vv, wu, wv] = [d(u, u), d(u, v), d(v, v), d(w, u), d(w, v)]
  const q = uv * uv - uu * vv
  const [s, t] = [(uv * wv - vv * wu) / q, (uv * wu - uu * wv) / q]
  if (s >= 0 && t >= 0 && s + t <= 1) return Math.hypot(w[0] - u[0] * s - v[0] * t, w[1] - u[1] * s - v[1] * t, w[2] - u[2] * s - v[2] * t)
  return Math.min(cote(a, b), cote(b, c), cote(c, a))
}

describe('le modèle de loin au plus juste', () => {
  // un fronton, un pignon, le dessus d'un contrefort s'envolaient : un trou noir au milieu de la façade (24 décembre 2026)
  it('ne perd aucune grande face', () => {
    for (const id of ['agora', 'forge'] as const) for (const e of [0.045, 0.11]) {
      const m = edifice(id)
      const [esq, fin, , porte] = m.bornes!
      const l = simplifier(m.tampon(), m.n, m.idx, e, porte || fin, fin, m.n, esq)!
      const o = tous(m, l.sommets)
      const f = reel(o)
      const P = (i: number): V => [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
      let vues = 0
      for (let t = 0; t < fin; t += 3) {
        const [a, b, c] = [P(m.idx[t]), P(m.idx[t + 1]), P(m.idx[t + 2])]
        const aire = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
        if (aire < Math.max(0.3, (8 * e) ** 2) || o[m.idx[t] * PAS + 28] === MAT.FEUILLE) continue
        vues++
        const p: V = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
        let mieux = 9
        for (let q = 0; q < l.idx.length && mieux > 1.6 * e; q += 3) mieux = Math.min(mieux, distance(p, P(l.idx[q]), P(l.idx[q + 1]), P(l.idx[q + 2])))
        expect(mieux, `${id}, ${e} : ${p.map((v) => v.toFixed(1))}`).toBeLessThan(1.6 * e)
      }
      expect(vues).toBeGreaterThan(20)
    }
  })

  it('pèse moins que les cases, pour la même finesse', () => {
    const m = edifice('forge')
    const fin = m.bornes![1]
    const [a, b] = [alleger(m, m.idx, 0.1, fin, fin)!, simplifier(m.tampon(), m.n, m.idx, 0.045, fin, fin)!]
    expect(b.idx.length).toBeLessThan(a.idx.length)
    expect(b.idx.length % 3).toBe(0)
  })

  it('aucun triangle ne mélange deux matières, deux os ni deux marques', () => {
    const m = edifice('port')
    const r = new Reducteur(m.tampon(), m.n, m.idx)
    const a = r.reduire(0.02)!
    const l = r.reduire(0.11, m.n + a.sommets.length / PAS)!
    // les versions se suivent : la seconde puise aussi dans les sommets de la première
    const o = tous(m, new Uint8Array([...a.sommets, ...l.sommets]))
    for (const q of [a, l]) for (let t = 0; t < q.idx.length; t += 3)
      for (const k of [28, 29, 30, 31]) {
        const v = [0, 1, 2].map((j) => o[q.idx[t + j] * PAS + k])
        if (v[1] !== v[0] || v[2] !== v[0]) expect.fail(`octet ${k} : ${v}`)
      }
    expect(Math.max(...l.idx)).toBeLessThan(o.length / PAS)
  })

  it('un panneau mince reste devant son mur, une toile garde ses deux faces', () => {
    const m = new Maillage(1)
    const t = [90, 120, 160] as const
    m.quad([0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0], MAT.ENDUIT, [220, 210, 190])
    // un tableau épais d'un centimètre et demi, accroché au mur, découpé en carreaux
    const n = 12
    const [x, y] = [(i: number) => 1 + i / 6, (j: number) => 0.5 + j / 6]
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++)
      m.quad([x(i), y(j), 0.015], [x(i + 1), y(j), 0.015], [x(i + 1), y(j + 1), 0.015], [x(i), y(j + 1), 0.015], MAT.ENDUIT, t)
    const idx = [...m.idx]
    for (let k = 0; k < m.idx.length; k += 3) if (k < 6) idx.push(m.idx[k], m.idx[k + 2], m.idx[k + 1])
    const l = simplifier(m.tampon(), m.n, idx, 0.1)!
    const f = reel(tous(m, l.sommets))
    const devant = [...l.idx].filter((i) => f[i * 8 + 2] > 0.01).length
    expect(devant).toBeGreaterThanOrEqual(6)
    expect(devant).toBeLessThanOrEqual(24)
    expect(l.idx.length - devant).toBe(12)
  })

  it('l’esquisse, puis ce qui porte ombre, puis le reste', () => {
    const { m } = batir('maisons', 1)
    const [esq, fin, , porte] = m.bornes!
    const l = simplifier(m.tampon(), m.n, m.idx, 0.045, porte || fin, fin, m.n, esq)!
    expect(l.esquisse).toBeLessThanOrEqual(l.ombre)
    expect(l.esquisse > 0).toBe(esq > 0)
    expect(l.ombre).toBeLessThan(l.idx.length)
  })

  // la frise dorée de la cape du chef bavait en flammes orange dès quatre mètres (25 décembre 2026)
  it('une couture entre deux teintes se garde : l’or du galon ne coule pas dans le rouge', () => {
    const m = new Maillage()
    chlamyde(m, { t: [150, 30, 28], galon: [214, 170, 70] })
    for (const e of [0.005, 0.011]) {
      const l = simplifier(m.tampon(), m.n, m.idx, e)!
      const o = tous(m, l.sommets)
      const ecart = (i: number, j: number) => [16, 17, 18].reduce((s, c) => s + Math.abs(o[i * PAS + c] - o[j * PAS + c]), 0)
      const f = reel(o)
      const long = (i: number, j: number) => Math.hypot(f[i * 8] - f[j * 8], f[i * 8 + 1] - f[j * 8 + 1], f[i * 8 + 2] - f[j * 8 + 2])
      let melees = 0
      for (let t = 0; t < l.idx.length; t += 3) for (let k = 0; k < 3; k++) {
        const [i, j] = [l.idx[t + k], l.idx[t + ((k + 1) % 3)]]
        // l'ombre d'un pli peut changer la teinte ; de l'or au rouge, il y a bien plus
        if (long(i, j) > 0.004 && ecart(i, j) > 120) melees++
      }
      expect(melees, `à ${e} m`).toBe(0)
    }
  })

  it('le sol perd quatre triangles sur cinq à un centimètre près, et garde son bord', () => {
    const m = maillerTerrain(true)
    const l = simplifier(m.tampon(), m.n, m.idx, 0.01)!
    expect(l.idx.length).toBeLessThan(m.idx.length * 0.25)
    expect(l.sommets.length).toBe(0)
    const aretes = (idx: ArrayLike<number>) => {
      const s = new Set<number>()
      for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) s.add(idx[t + k] * 1e6 + idx[t + ((k + 1) % 3)])
      return s
    }
    const [a, b] = [aretes(m.idx), aretes(l.idx)]
    const lisiere = [...a].filter((e) => !a.has((e % 1e6) * 1e6 + Math.floor(e / 1e6)))
    expect(lisiere.length).toBeGreaterThan(100)
    expect(bords(m.n, m.idx).filter((v) => v).length).toBeGreaterThan(100)
    expect(lisiere.filter((e) => !b.has(e)).length).toBe(0)
  })

  it('sans WebAssembly, les cases prennent le relais', () => {
    const m = edifice('forge')
    const q = { tampon: m.tampon(), n: m.n, idx: m.indices(), erreurs: [0.045], esq: 0, porte: m.idx.length, fin: m.idx.length }
    const [juste, cases] = [reduire(q, true)[0]!, reduire(q, false)[0]!]
    expect(cases.idx.length).toBeLessThan(m.idx.length)
    expect(juste.idx.length).toBeLessThan(cases.idx.length)
  })
})
