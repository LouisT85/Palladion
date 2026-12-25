import { describe, expect, it } from 'vitest'
import { DEPLACEMENT } from './animation'
import { BLASONS, CIMIERS, garde, GARDE_ROBE, OS_G, tenue, vetir } from './armurerie'
import { DEPOUILLES, MODELES } from './engins'
import { traduire } from './glsl'
import { PAS, type Maillage } from './maillage'
import { OCTETS } from './octets'

const taille = new Map<string, Maillage>()
const modele = (k: string) => taille.get(k) ?? (taille.set(k, MODELES.find((q) => q[0] === k)![1]()), taille.get(k)!)
/** les pièces au choix que porte un os d'un modèle : le numéro de leur bit */
const choix = (k: string, os: number) => {
  const m = modele(k)
  const b = m.tampon()
  return new Set(m.idx.filter((i) => b[i * PAS + 29] === os).map((i) => b[i * PAS + 31]))
}
const bits = (n: number) => Array.from({ length: 12 }, (_, i) => i).filter((i) => (n >> i) & 1)
const HOMMES = Array.from({ length: 600 }, (_, i) => (i * 0.61803) % 1)
const crete = (i: number) => Object.values(CIMIERS).includes(i as never)

describe('l’armure de chacun', () => {
  it('est toujours la même pour un homme, et toute la garde-robe sert', () => {
    for (const [sorte, l] of Object.entries(GARDE_ROBE)) {
      const vus = HOMMES.map((s) => tenue(sorte, s))
      expect(HOMMES.map((s) => tenue(sorte, s))).toEqual(vus)
      for (const [k, { ecu }] of Object.entries(l)) {
        const siens = vus.filter((q) => q.k === k)
        // nulle allure n'écrase l'autre
        expect(siens.length, k).toBeGreaterThan(HOMMES.length / Object.keys(l).length / 1.5)
        if (ecu) expect(new Set(siens.flatMap((q) => bits(q.bits).filter((i) => !crete(i)))), k).toEqual(new Set(ecu))
      }
    }
    expect(tenue('champion', 0.4)).toEqual({ k: 'champion', bits: 0 })
    expect(garde('archer', 3, [0.2, 0.3, 0.5])).toBe(garde('archer', 3, [0.2, 0.3, 0.5]))
  })

  it('n’a que des emblèmes et des cimiers que son modèle porte, de près, de loin et par terre', () => {
    for (const [sorte, l] of Object.entries(GARDE_ROBE))
      for (const k of Object.keys(l)) {
        const portes = new Set(HOMMES.map((s) => tenue(sorte, s)).filter((q) => q.k === k).flatMap((q) => bits(q.bits)))
        for (const m of [k, `${k}~`]) {
          const siens = new Set([...choix(m, OS_G.FICHE_B), ...choix(m, OS_G.CIMIER)])
          for (const i of portes) expect(siens, `${m} : pièce ${i}`).toContain(i)
        }
        const [arme, ecu] = DEPOUILLES[k] ?? []
        if (!ecu) continue
        expect(MODELES.map((q) => q[0])).toContain(arme)
        for (const i of portes) if (!crete(i)) expect(choix(ecu, OS_G.LACHE), `${ecu} : emblème ${i}`).toContain(i)
      }
    expect(choix('rondT', OS_G.LACHE).size).toBe(Object.keys(BLASONS).length)
  })

  it('tient dans la teinte sans la troubler, une fois rangée en simple précision', () => {
    for (const r of [0.15, 0.17 * 1.12, 0.66, 1.06]) for (const n of [0, 1, 1 << 8, (1 << 11) | 1, (1 << 9) | (1 << 7), 4095]) {
      const [q, , v] = vetir([r, 0.3, 0.6], n)
      expect(Math.fround(q)).toBe(q)
      expect(Math.floor(q / 16)).toBe(n)
      expect(Math.abs((q % 4) - r)).toBeLessThan(0.002)
      expect(v).toBe(0.6)
      // un dieu bénit par-dessus : le rouge et l'armure restent
      expect(Math.floor((q + 12) / 16)).toBe(n)
    }
  })

  it('ne montre que les pièces choisies, sur l’homme debout comme sur son bouclier tombé', () => {
    const P = traduire(DEPLACEMENT.replace(OCTETS, 'vec4 aNor, aCol, aMat;'))
    const haut = (n: number, os: number, bit: number) => {
      P.ecrire('uT', 3); P.ecrire('uMod', [1, 9e9, 0.3, 0]); P.ecrire('uTraine', [0, 0, 0, 0]); P.ecrire('uChef', [1e6, 1e6])
      P.ecrire('iPos', [0, 0, 0, 0]); P.ecrire('iCol', [...vetir([0.2, 0.3, 0.5], n), 1]); P.ecrire('iAnim', [0, 0, 0, 0])
      P.ecrire('aNor', [0, 0, 1, 0]); P.ecrire('aCol', [0.5, 0.5, 0.5, 0]); P.ecrire('aUv', [0, 0]); P.ecrire('aPos', [-0.2, 0.7, 0.1]); P.ecrire('aMat', [1, os, 0, bit])
      return (P.appeler('placer', [0, 0, 0], [0, 0, 0])[1] as number[])[1]
    }
    for (const os of [OS_G.FICHE_B, OS_G.FICHE_C, OS_G.CIMIER, OS_G.LACHE])
      for (const n of [1 << 0, 1 << 8, (1 << 3) | (1 << 9), (1 << 11) | 1])
        for (let bit = 0; bit < 12; bit++) {
          const y = haut(n, os, bit)
          if ((n >> bit) & 1) expect(y, `os ${os}, bit ${bit} de ${n}`).toBeGreaterThan(0)
          else expect(y, `os ${os}, bit ${bit} de ${n}`).toBeLessThan(-5)
        }
  })

  it('ne pèse pas plus lourd au loin qu’avant, et à peine plus de près', () => {
    // les sommets du modèle unique que chaque métier avait auparavant : de près, puis de loin
    const AVANT: Record<string, [number, number]> = {
      soldat: [7711, 2309], veteran: [8809, 2802], archer: [7022, 2274], frondeur: [6586, 1547], peltaste: [7156, 2141], acheen: [10664, 5006], mercenaire: [9356, 2865], pillard: [7118, 2224],
    }
    let [total, avant] = [0, 0]
    for (const [sorte, l] of Object.entries(GARDE_ROBE)) {
      const moyenne = (q: string) => Object.keys(l).reduce((s, k) => s + modele(k + q).n, 0) / Object.keys(l).length
      // les visages et les étoffes comptent aussi : un métier peut prendre un peu, la troupe entière presque rien
      expect(moyenne(''), sorte).toBeLessThanOrEqual(AVANT[sorte][0] * 1.15)
      total += moyenne('')
      avant += AVANT[sorte][0]
      expect(moyenne('~'), `${sorte}~`).toBeLessThanOrEqual(AVANT[sorte][1])
    }
    expect(total).toBeLessThanOrEqual(avant * 1.03)
  })
})
