import { describe, expect, it } from 'vitest'
import { batir } from './cite'
import { maconner } from './cite/enceintes'
import { trancheDe } from './cite/murs'
import { dansCiterne } from './cite/ouvrages'
import { Maillage, MAT, orienterBois, type Teinte } from './maillage'
import { CASE, COTE, creux, DEMI, panDe, sonder, type Pan, type Plein } from './pleins'
import { lit, maillerTerrain } from './terrain'

const GRIS: Teinte = [128, 128, 128]
const flot = (m: Maillage) => {
  const o = m.tampon()
  return new Float32Array(o.buffer, o.byteOffset, o.byteLength >> 2)
}
const PLAT = new Float32Array(COTE * COTE)
const bornes = (m: Maillage): [number, number] => (m.bornes?.[2] === m.idx.length ? [m.bornes[0], m.bornes[1]] : [0, m.idx.length])
const sonde = (m: Maillage, sol = PLAT, pan?: Pan) => sonder(m.tampon(), m.idx, ...bornes(m), sol, pan)
const surface = (p: Plein | null) => (p ? p.haut.filter((h) => h).length * CASE * CASE : 0)
/** quatre murs et un toit plat, 6 m sur 5, hauts de 4 ; une porte si l'on veut */
const maison = (porte: number, mat: number = MAT.PIERRE) => {
  const m = new Maillage()
  for (const s of [-1, 1]) {
    m.boite(s * 2.9, 0, 0, 0.2, 4, 5, mat, GRIS)
    if (s < 0 || !porte) m.boite(0, 0, s * 2.4, 6, 4, 0.2, mat, GRIS)
  }
  if (porte) for (const s of [-1, 1]) m.boite((s * (6 + porte)) / 4, 0, 2.4, 3 - porte / 2, 4, 0.2, mat, GRIS)
  m.boite(0, 3.9, 0, 6, 0.2, 5, mat, GRIS, true)
  return m
}

describe('ce qui est plein', () => {
  it('remplit une maison close, sans jamais la déborder', () => {
    const p = sonde(maison(0))!
    expect(surface(p)).toBeGreaterThan(20)
    expect(surface(p)).toBeLessThan(30)
    expect(p.cime * CASE).toBeLessThanOrEqual(4.1)
    expect(p.cime * CASE).toBeGreaterThan(3.4)
    p.haut.forEach((h, q) => {
      if (!h) return
      const [x, z] = [(p.i + (q % p.w)) * CASE - DEMI, (p.j + Math.floor(q / p.w)) * CASE - DEMI]
      expect(x).toBeGreaterThanOrEqual(-3)
      expect(x + CASE).toBeLessThanOrEqual(3)
      expect(z).toBeGreaterThanOrEqual(-2.5)
      expect(z + CASE).toBeLessThanOrEqual(2.5)
    })
  })
  it("l'air entre par une porte ouverte ; une étoffe ou un feuillage n'arrêtent pas le regard", () => {
    expect(sonde(maison(1.2))).toBeNull()
    for (const mat of [MAT.TISSU, MAT.FEUILLE]) expect(sonde(maison(0, mat))).toBeNull()
  })
  it('ne se fie qu’à ce qui se dessine de près comme de loin', () => {
    const m = maison(0)
    expect(sonder(m.tampon(), m.idx, 36, m.idx.length, PLAT)).toBeNull()
    expect(sonder(m.tampon(), m.idx, 0, m.idx.length - 36, PLAT)).toBeNull()
  })
  it('un pan de rempart va entre les mêmes angles que ses pierres', () => {
    for (let n = 0; n < 12; n++) {
      const p = panDe(`remparts${n}`)!
      for (const k of [0.001, 0.5, 0.999]) expect(trancheDe(p.a0 + (p.a1 - p.a0) * k)).toBe(n)
      expect(panDe(p.voisins[1])!.voisins[0]).toBe(`remparts${n}`)
    }
    expect(panDe('remparts')).toBeUndefined()
    expect(panDe('panse-remparts3')).toBeUndefined()
  })
})

/** une droite rencontre-t-elle un triangle opaque ? Par une grille de deux mètres */
function tireur(m: Maillage, de: number, fin: number) {
  const f = flot(m)
  const o = m.tampon()
  const PERCE = new Set<number>([MAT.FEUILLE, MAT.FEU, MAT.TEINTE, MAT.HERBE, MAT.PETALE, MAT.TISSU])
  const G = new Map<number, number[]>()
  const cle = (i: number, j: number, k: number) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512
  for (let t = de; t + 2 < fin; t += 3) {
    if (PERCE.has(o[m.idx[t] * 32 + 28])) continue
    const s = [0, 1, 2].map((k) => m.idx[t + k] * 8)
    const [lo, hi] = [Math.min, Math.max].map((g) => [0, 1, 2].map((q) => Math.floor(g(...s.map((v) => f[v + q])) / 2)))
    for (let i = lo[0]; i <= hi[0]; i++)
      for (let j = lo[1]; j <= hi[1]; j++)
        for (let k = lo[2]; k <= hi[2]; k++) {
          const l = G.get(cle(i, j, k))
          if (l) l.push(t)
          else G.set(cle(i, j, k), [t])
        }
  }
  return (p: number[], d: number[], loin: number): boolean => {
    const faits = new Set<number>()
    for (let u = 0; u <= loin; u += 0.2) {
      const k = cle(...(p.map((v, q) => Math.floor((v + d[q] * u) / 2)) as [number, number, number]))
      if (faits.has(k)) continue
      faits.add(k)
      for (const t of G.get(k) ?? []) {
        const [a, b, c] = [m.idx[t] * 8, m.idx[t + 1] * 8, m.idx[t + 2] * 8]
        const [e, g, w] = [0, 1, 2].reduce<number[][]>((l, q) => (l[0].push(f[b + q] - f[a + q]), l[1].push(f[c + q] - f[a + q]), l[2].push(p[q] - f[a + q]), l), [[], [], []])
        const croix = (x: number[], y: number[]) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
        const point = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
        const h = croix(d, g)
        const det = point(e, h)
        if (Math.abs(det) < 1e-12) continue
        const r = croix(w, e)
        const [v0, v1, s] = [point(w, h) / det, point(d, r) / det, point(g, r) / det]
        if (v0 >= -1e-6 && v1 >= -1e-6 && v0 + v1 <= 1 + 1e-6 && s > 0 && s <= loin) return true
      }
    }
    return false
  }
}

describe('les vrais édifices', { timeout: 60000 }, () => {
  const terrain = maillerTerrain(true)
  const sol = creux(terrain.tampon(), terrain.idx)
  /** du cœur d'un édifice, on regarde dans tous les sens : une droite qui en sort des deux côtés sans toucher une paroi est une fuite */
  const fuites = (m: Maillage, p: Plein, voisins: Maillage[] = []): number => {
    const tirs = [tireur(m, ...bornes(m)), ...voisins.map((v) => tireur(v, 0, v.idx.length))]
    const cases = [...p.haut.keys()].filter((q) => p.haut[q])
    let g = 5
    const R = () => (g = (g * 16807) % 2147483647) / 2147483647
    let n = 0
    for (let e = 0; e < 1500; e++) {
      const q = cases[Math.floor(R() * cases.length)]
      const [x, z] = [(p.i + (q % p.w) + R()) * CASE - DEMI, (p.j + Math.floor(q / p.w) + R()) * CASE - DEMI]
      const bas = lit(x, z, true) + 0.3
      const o = [x, bas + R() * (p.haut[q] * CASE - bas), z]
      const [a, s] = [R() * 6.2832, R() * 0.5 - 0.2]
      const d = [Math.cos(a) * Math.cos(s), Math.sin(s), Math.sin(a) * Math.cos(s)]
      const bout = (k: number) => {
        for (let u = 0.25; u < 30; u += 0.5) if (o[1] + k * d[1] * u < lit(x + k * d[0] * u, z + k * d[2] * u, true)) return u
        return 30
      }
      const [u, v] = [bout(1), bout(-1)]
      if (u < 1.5 || v < 1.5) continue
      if (!tirs.some((t) => t(o, d, u) || t(o, d.map((k) => -k), v))) n++
    }
    return n
  }
  it.each([['maisons', 3], ['caserne', 4], ['redoute', 4], ['carriere', 2]] as const)("aucun regard ne traverse le cœur : %s, niveau %i", (b, n) => {
    const { m } = batir(b, n, 'printemps')
    orienterBois(m)
    const p = sonde(m, sol)!
    expect(surface(p)).toBeGreaterThan(8)
    expect(fuites(m, p)).toBe(0)
    // la citerne court sous la ville : aucun mur au-dessus, le regard qui y descend ne passe donc sous aucun
    p.haut.forEach((h, q) => h && expect(dansCiterne((p.i + (q % p.w) + 0.5) * CASE - DEMI, (p.j + Math.floor(q / p.w) + 0.5) * CASE - DEMI)).toBe(false))
  })
  it('le temple, dont la porte est ouverte, ne cache rien', () => {
    const { m } = batir('temple', 3, 'printemps')
    orienterBois(m)
    expect(sonde(m, sol)).toBeNull()
  })
  it.each([2, 3, 4])('un pan de rempart est plein jusqu’à ses bouts, et ses voisins le ferment : niveau %i', (n) => {
    const pan = (t: number) => {
      const g = maconner(n, n, [], false, [], { payes: {}, vifs: false, tranche: t })
      let r = g.next()
      while (!r.done) r = g.next()
      orienterBois(r.value.m)
      return r.value.m
    }
    const [a, b, c] = [2, 3, 4].map(pan)
    const p = sonde(b, sol, panDe('remparts3'))!
    expect(surface(p)).toBeGreaterThan(20)
    for (const l of p.bouts!) expect(Math.max(...l) * CASE).toBeGreaterThan(2.5)
    expect(fuites(b, p, [a, c])).toBe(0)
  })
})
