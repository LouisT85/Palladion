import { describe, expect, it } from 'vitest'
import { VILLAGES_CIBLES } from '../../game/expeditions'
import { bourgDe } from '../expedition/decor'
import { etatsDe } from '../expedition/etats'
import { MAT, Maillage, PAS } from '../maillage'
import { concasser, ETAGES, PREMIER, SECTEURS } from './blocs'
import { aussitot, RUINE } from './degats'

const lire = (m: Maillage) => {
  const o = m.tampon()
  return { o, f: new Float32Array(o.buffer, o.byteOffset, m.n * (PAS / 4)) }
}
const aire = (m: Maillage): number => {
  const { f } = lire(m)
  let s = 0
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.idx[t + k] * 8)
    const [u, v] = [[0, 1, 2].map((k) => f[b + k] - f[a + k]), [0, 1, 2].map((k) => f[c + k] - f[a + k])]
    s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
  }
  return s
}
/** combien de triangles chevauchent deux blocs, combien n'en ont pas */
const fautes = (m: Maillage): [number, number] => {
  const { o } = lire(m)
  let [deux, sans] = [0, 0]
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => o[m.idx[t + k] * PAS + 29])
    if (a !== b || b !== c) deux++
    if (a < PREMIER) sans++
  }
  return [deux, sans]
}

describe('ce qui va tomber est taillé en blocs', () => {
  it('sans rien perdre de sa surface, et sans qu’un triangle tienne à deux blocs', () => {
    expect(PREMIER + SECTEURS * ETAGES * 2).toBe(256)
    const m = new Maillage(3)
    m.boite(0, 0, 0, 6, 10, 6, MAT.PIERRE, [120, 110, 90])
    const avant = aire(m)
    aussitot(concasser(m))
    expect(aire(m)).toBeCloseTo(avant, 2)
    expect(fautes(m)).toEqual([0, 0])
    const { f, o } = lire(m)
    let long = 0
    for (let t = 0; t < m.idx.length; t++) {
      const [a, b] = [m.idx[t] * 8, m.idx[t - (t % 3) + ((t + 1) % 3)] * 8]
      long = Math.max(long, Math.hypot(f[a] - f[b], f[a + 1] - f[b + 1], f[a + 2] - f[b + 2]))
    }
    expect(long).toBeLessThan(1.26)
    // une tour de dix mètres se brise en dizaines de morceaux, pas en deux ni en mille
    const blocs = new Set(m.idx.map((i) => o[i * PAS + 29])).size
    expect(blocs).toBeGreaterThan(60)
  })

  it('chaque ouvrage que l’on abat l’est, au dernier état avant la ruine et à celui-là seul', () => {
    for (const v of VILLAGES_CIBLES.slice(0, 2))
      for (const { id } of bourgDe(v).pieces) {
        const { etats } = etatsDe(v, id)
        expect(fautes(etats.get(3)!.m), id).toEqual([0, 0])
        expect(fautes(etats.get(RUINE)!.m)[1], id).toBe(etats.get(RUINE)!.m.idx.length / 3)
      }
  }, 30_000)
})
