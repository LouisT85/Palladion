import { describe, expect, it } from 'vitest'
import { aligner, COTE, fouler } from './carreaux'
import { ortho, produit, regarder } from './maths'
import type { Boite } from './morceaux'

const vierge = () => new Uint8Array(COTE * COTE)
const compte = (l: Uint8Array) => l.reduce((s, x) => s + x, 0)

describe('les carreaux que les gens foulent', () => {
  it('aucun coin d’une boîte ne tombe hors des carreaux notés', () => {
    const vp = produit(ortho(-20, 20, -20, 20, -190, 190), regarder([70, 90, 40], [0, 0, 0]))
    for (let e = 0; e < 200; e++) {
      const p = [Math.random() * 60 - 30, Math.random() * 6, Math.random() * 60 - 30]
      const t = 0.3 + Math.random() * 4
      const b: Boite = [p[0] - t, p[1] - t, p[2] - t, p[0] + t, p[1] + t, p[2] + t]
      const l = vierge()
      fouler(l, vp, b)
      for (let c = 0; c < 8; c++) {
        const q = [b[c & 1 ? 3 : 0], b[c & 2 ? 4 : 1], b[c & 4 ? 5 : 2]]
        const [x, y] = [0, 1].map((k) => Math.floor(((vp[k] * q[0] + vp[4 + k] * q[1] + vp[8 + k] * q[2] + vp[12 + k] + 1) / 2) * COTE))
        if (x >= 0 && y >= 0 && x < COTE && y < COTE) expect(l[y * COTE + x]).toBe(1)
      }
    }
  })

  it('une boîte loin de la carte n’en foule aucun', () => {
    const l = vierge()
    fouler(l, ortho(-20, 20, -20, 20, -190, 190), [50, 0, 0, 52, 2, 2])
    expect(compte(l)).toBe(0)
  })

  it('les rangées disent ce qui est noté, sauf ce que l’on excepte, et rien d’autre', () => {
    const r = new Int32Array(COTE)
    for (let e = 0; e < 60; e++) {
      const [l, sauf] = [vierge(), vierge()]
      for (let i = 0; i < l.length; i++) {
        l[i] = Math.random() < 0.4 ? 1 : 0
        sauf[i] = Math.random() < 0.3 ? 1 : 0
      }
      const du = [...l].map((v, i) => (v && !sauf[i] ? 1 : 0))
      expect(aligner(l, r, sauf)).toBe(du.filter(Boolean).length)
      // comme les lit VS_CARREAUX
      expect(du.map((_, i) => (r[Math.floor(i / COTE)] >> i % COTE) & 1)).toEqual(du)
    }
  })

  it('une carte où personne ne marche ne demande rien', () => {
    expect(aligner(vierge(), new Int32Array(COTE).fill(9))).toBe(0)
  })
})
