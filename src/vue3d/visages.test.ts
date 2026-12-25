import { describe, expect, it } from 'vitest'
import { ALLURE_DEFAUT, type Allure } from '../game/allure'
import { dieu } from './dieux'
import { MAT, OS, PAS, type Maillage } from './maillage'
import { FIL } from './codes'
import { avecFinesse, GENRES, habiller, personnage, visageDe } from './personnages'
import * as SHADERS from './shaders'

const [FILET, ALPHA] = [30, 19]
const poilu = (o: Uint8Array, k: number) => o[k + 28] === MAT.UNI && (o[k + FILET] === FIL.POIL_U || o[k + FILET] === FIL.POIL_V)
/** les sommets de poil et de chair d'un modèle, et combien de poils ne se voient plus du tout */
const compter = (m: Maillage) => {
  const o = m.tampon()
  const r = { poil: 0, perdu: 0, chair: 0 }
  for (let i = 0; i < m.n; i++) {
    const k = i * PAS
    if (o[k + 28] === MAT.UNI && o[k + FILET] === FIL.CHAIR) r.chair++
    if (!poilu(o, k)) continue
    r.poil++
    if (o[k + ALPHA] >> 4 > 13) r.perdu++
  }
  return r
}

describe('la chair et le poil', () => {
  // la queue de cheval lointaine avait gardé l'ancien code des étoffes : pleine alors, elle devenait invisible (25 décembre 2026)
  it('se disent au shader sur chaque modèle, et un poil éclairci reste une lisière', () => {
    for (const g of GENRES) for (const f of [0, 1, 2] as const) {
      const r = compter(avecFinesse(f, () => personnage(g)))
      expect(r.chair, `${g} ${f}`).toBeGreaterThan(200)
      expect(r.poil, `${g} ${f}`).toBeGreaterThan(40)
      expect(r.perdu / r.poil, `${g} ${f}`).toBeLessThan(0.2)
    }
  })

  it('le programme des gens connaît la chair, sans lire une image de plus', () => {
    expect(SHADERS.FS_GENS).toMatch(/vFil==8/)
    expect(SHADERS.FS_GENS.replace(/[^]*else if\(vFil==8\)\{([^}]*)\}[^]*/, '$1')).not.toMatch(/texture|fbm|dFd|fwidth/)
  })

  it('un dieu ne les garde pas : son programme lit autre chose dans l’alpha', () => {
    const m = dieu('zeus', 2)
    const r = compter(m)
    expect([r.poil, r.chair]).toEqual([0, 0])
  }, 20000)
})

describe('un visage chacun', () => {
  /** la tête seule, en positions : ce qui distingue deux hommes de même habit */
  const tete = (al: Allure) => {
    const m = avecFinesse(1, () => habiller(al, visageDe(al)))
    const f = new Float32Array(m.tampon().buffer, 0, m.n * 8)
    const o = m.tampon()
    const l: number[] = []
    for (let i = 0; i < m.n; i++) if (o[i * PAS + 29] === OS.TETE && o[i * PAS + FILET] === FIL.CHAIR && f[i * 8 + 5] < 30) l.push(f[i * 8], f[i * 8 + 1], f[i * 8 + 2])
    return l
  }

  it('la même allure rend toujours le même, une autre un autre', () => {
    const a = { ...ALLURE_DEFAUT, coiffure: 'court', barbe: 'aucune', parure: 'aucune' } as const
    const b = { ...a, tunique: '#123456' } as const
    expect(visageDe(a)).toEqual(visageDe({ ...a }))
    const [x, y] = [tete(a), tete(b)]
    expect(x.length).toBe(y.length)
    expect(Math.max(...x.map((v, i) => Math.abs(v - y[i])))).toBeGreaterThan(0.001)
  })

  it('tient dans son budget : le téléphone en peint soixante', () => {
    for (const g of GENRES) {
      expect(avecFinesse(0, () => personnage(g)).n, g).toBeLessThanOrEqual(1600)
      expect(avecFinesse(1, () => personnage(g)).n, g).toBeLessThanOrEqual(8400)
    }
  })
})
