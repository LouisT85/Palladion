import { describe, expect, it } from 'vitest'
import { alleger, bords } from './allege'
import { batir } from './cite'
import { MAT, Maillage, PAS } from './maillage'
import { plante } from './plantes'
import { orienterBois } from './maillage'
import { maillerHorizon } from './lointains'
import { maillerTerrain } from './terrain'

const floats = (o: Uint8Array) => new Float32Array(o.buffer, o.byteOffset, o.byteLength / 4)
/** les sommets d'une version de loin, à la suite de ceux du modèle */
function tous(m: Maillage, ajout: Uint8Array): Uint8Array {
  const t = new Uint8Array(m.n * PAS + ajout.length)
  t.set(m.tampon())
  t.set(ajout, m.n * PAS)
  return t
}
function boite(o: Uint8Array, idx: ArrayLike<number>): number[] {
  const f = floats(o)
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < idx.length; i++)
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], f[idx[i] * 8 + k])
      b[k + 3] = Math.max(b[k + 3], f[idx[i] * 8 + k])
    }
  return b
}

describe('les terrains cousus bord à bord', () => {
  /** les arêtes qu'une facette parcourt et qu'aucune autre ne remonte */
  const aretes = (idx: ArrayLike<number>): Set<number> => {
    const l = new Set<number>()
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) l.add(idx[t + k] * 1e6 + idx[t + ((k + 1) % 3)])
    return l
  }
  const lisiere = (idx: ArrayLike<number>): number[] => {
    const l = aretes(idx)
    return [...l].filter((e) => !l.has((e % 1e6) * 1e6 + Math.floor(e / 1e6)))
  }

  // la couture entre la plaine et l'horizon s'ouvrait de deux mètres, et se peignait en noir (24 décembre 2026)
  it('gardent leur bord, arête par arête, à toutes les finesses', () => {
    const nappes = [maillerTerrain(false), ...[...maillerHorizon()].filter((m) => m !== null)]
    expect(nappes.length).toBeGreaterThan(3)
    for (const m of nappes) {
      const bord = lisiere(m.idx)
      expect(bord.length).toBeGreaterThan(100)
      expect(new Set(bord.flatMap((e) => [Math.floor(e / 1e6), e % 1e6])).size).toBe(bords(m.n, m.idx).filter((v) => v).length)
      for (const cote of [0.5, 1, 2]) {
        const l = alleger(m, m.idx, cote)
        if (!l) continue
        const reste = aretes(l.idx)
        expect(bord.filter((e) => !reste.has(e)).length, `case de ${cote} m`).toBe(0)
      }
    }
    // et la simplification sert toujours à quelque chose
    expect(alleger(nappes[0], nappes[0].idx, 2)!.idx.length).toBeLessThan(nappes[0].idx.length * 0.6)
  })
})

describe('les modèles de loin', () => {
  it('un bâtiment perd ses miettes, pas sa silhouette', () => {
    const { m } = batir('forge', 4)
    orienterBois(m)
    const l = alleger(m, m.idx, 0.22)!
    expect(l.idx.length).toBeLessThan(m.idx.length * 0.6)
    expect(l.idx.length % 3).toBe(0)
    const [a, b] = [boite(m.tampon(), m.idx), boite(tous(m, l.sommets), l.idx)]
    a.forEach((v, k) => expect(Math.abs(v - b[k]), `côté ${k}`).toBeLessThan(0.45))
  })

  it('aucun triangle ne mélange deux matières, deux os ni deux marques', () => {
    const { m } = batir('port', 3)
    const l = alleger(m, m.idx, 0.22)!
    const o = tous(m, l.sommets)
    for (let t = 0; t < l.idx.length; t += 3)
      for (const k of [28, 29, 31]) {
        const v = [0, 1, 2].map((j) => o[l.idx[t + j] * PAS + k])
        expect(v[1] === v[0] && v[2] === v[0], `octet ${k}`).toBe(true)
      }
  })

  it('ce qui porte ombre reste devant, et rien d’autre ne s’y mêle', () => {
    const { m } = batir('maisons', 1)
    const [, fin, , ombre] = m.bornes!
    const l = alleger(m, m.idx, 0.22, ombre || fin, fin)!
    expect(l.ombre).toBeGreaterThan(0)
    expect(l.ombre).toBeLessThanOrEqual(l.idx.length)
    expect(ombre).toBeGreaterThan(0)
    expect(l.ombre).toBeLessThan(l.idx.length)
  })

  it('un arbre garde sa carrure avec six fois moins de feuillage', () => {
    for (const e of ['olivier', 'chene', 'pin', 'parasol'] as const) {
      const m = plante(e, 'ete', 0, true)
      orienterBois(m)
      const l = alleger(m, m.idx, 0.22)!
      expect(l.idx.length, e).toBeLessThan(m.idx.length * 0.3)
      const o = tous(m, l.sommets)
      const [a, b] = [boite(m.tampon(), m.idx), boite(o, l.idx)]
      a.forEach((v, k) => expect(Math.abs(v - b[k]), `${e}, côté ${k}`).toBeLessThan(0.9))
      // des panneaux entiers, à la suite des sommets du modèle
      expect(l.sommets.length % (4 * PAS)).toBe(0)
      expect(Math.max(...l.idx)).toBe(m.n + l.sommets.length / PAS - 1)
      for (let i = m.n; i < o.length / PAS; i++) expect(o[i * PAS + 28]).toBe(MAT.FEUILLE)
    }
  })

  it('l’hiver, un arbre nu garde ses branches', () => {
    const m = plante('figuier', 'hiver', 0, true)
    orienterBois(m)
    const l = alleger(m, m.idx, 0.22)
    if (l) expect(boite(tous(m, l.sommets), l.idx)[4]).toBeGreaterThan(boite(m.tampon(), m.idx)[4] - 0.6)
  })

  it('le sol reste d’un seul tenant, à moins d’un pas de sa vraie hauteur', () => {
    const m = maillerTerrain(true)
    const l = alleger(m, m.idx, 1)!
    expect(l.idx.length).toBeLessThan(m.idx.length * 0.6)
    expect(l.sommets.length).toBe(0)
    // ni trou ni fente : où que l'on pose le doigt, un triangle est là, presque à la hauteur du terrain
    const f = floats(m.tampon())
    const sous = (idx: ArrayLike<number>, x: number, z: number): number | null => {
      let h: number | null = null
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t] * 8, idx[t + 1] * 8, idx[t + 2] * 8]
        if (Math.min(f[a], f[b], f[c]) > x || Math.max(f[a], f[b], f[c]) < x || Math.min(f[a + 2], f[b + 2], f[c + 2]) > z || Math.max(f[a + 2], f[b + 2], f[c + 2]) < z) continue
        const d = (f[b + 2] - f[c + 2]) * (f[a] - f[c]) + (f[c] - f[b]) * (f[a + 2] - f[c + 2])
        const u = ((f[b + 2] - f[c + 2]) * (x - f[c]) + (f[c] - f[b]) * (z - f[c + 2])) / d
        const v = ((f[c + 2] - f[a + 2]) * (x - f[c]) + (f[a] - f[c]) * (z - f[c + 2])) / d
        if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) h = Math.max(h ?? -1e9, u * f[a + 1] + v * f[b + 1] + (1 - u - v) * f[c + 1])
      }
      return h
    }
    let pire = 0
    for (let i = 0; i < 400; i++) {
      const [a, r] = [i * 2.399, 0.5 + Math.sqrt(i / 400) * 88]
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      const h = sous(l.idx, x, z)
      expect(h, `trou en ${x.toFixed(1)}, ${z.toFixed(1)}`).not.toBeNull()
      pire = Math.max(pire, Math.abs(h! - sous(m.idx, x, z)!))
    }
    expect(pire).toBeLessThan(1)
  })

  it('un modèle déjà simple n’en a pas besoin', () => {
    const m = new Maillage(1)
    m.quad([0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0], MAT.PIERRE, [200, 200, 200])
    expect(alleger(m, m.idx, 0.22)).toBeNull()
  })
})
