import { describe, expect, it } from 'vitest'
import { VILLAGES_CIBLES } from '../../game/expeditions'
import { palierDe, RUINE, type Palier } from '../cite/degats'
import { File12 } from '../file'
import type { Moteur } from '../moteur'
import { Vies } from '../vies'
import { bourgDe } from './decor'
import { CHUTE, CRAQUE, Demolition } from './demolition'
import { etatsDe, modeler, plier } from './etats'

const PALIERS = [1, 2, 3, 4] as Palier[]

/** une carte graphique de théâtre : elle retient ce qu'on pose */
function scene(village: string, ids: string[]) {
  const v = VILLAGES_CIBLES.find((e) => e.id === village)!
  const { pieces } = bourgDe(v)
  const objets = new Map<string, { montee: number; chute: number }>()
  const m = {
    poser(k: string, q: unknown) {
      if (q) objets.set(k, { montee: 1, chute: 0 })
      else objets.delete(k)
    },
    objet: (k: string) => objets.get(k),
  } as unknown as Moteur
  const vies = new Vies()
  const tombes: string[] = []
  const d = new Demolition({ m, vies, gerbe: () => {}, nuage: () => {}, ebouler: () => {}, tombe: (p) => tombes.push(p.id) }, v, pieces)
  const l = pieces.filter((p) => ids.includes(p.id))
  for (const p of l) {
    d.poser(p, modeler(p, false), false)
    vies.dire(`bat:${p.id}`, 1)
  }
  const image = (dt = 1 / 30) => {
    vies.avancer(dt)
    d.accorder(dt)
  }
  return { d, vies, objets, tombes, image, pieces: l }
}

describe('ce que l’ouvrier rend au fil de l’image', () => {
  // une fonction dans le colis, et le navigateur le refuse en entier : le jeu retaillait alors tout lui-même, en pleine bataille
  it.each(VILLAGES_CIBLES.map((v) => v.id))('%s : chaque état de chaque sorte d’ouvrage passe d’un fil à l’autre', (id) => {
    const v = VILLAGES_CIBLES.find((e) => e.id === id)!
    const vues = new Set<string>()
    for (const p of bourgDe(v).pieces) {
      const sorte = p.id.replace(/-.*/, '')
      if (vues.has(sorte)) continue
      vues.add(sorte)
      for (const [n, e] of etatsDe(v, p.id).etats) {
        const o = structuredClone(plier(p.id, n, e))
        expect(o.n).toBe(n)
        expect(o.e.m.n, `${p.id} ${n}`).toBe(e.m.n)
        expect(o.e.foyers).toEqual(e.foyers)
      }
    }
  }, 60000)
})

describe('les états d’un ouvrage que l’on vient abattre', () => {
  for (const v of VILLAGES_CIBLES)
    it(`${v.nom} : chacun se défait en quatre temps, et sa ruine reste au pied`, { timeout: 120_000 }, () => {
      for (const p of bourgDe(v).pieces) {
        const { debout, etats } = etatsDe(v, p.id)
        const haut = (m: typeof debout.m) => {
          const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * 8)
          let [y, loin, der] = [-9, 0, 0]
          for (const i of m.idx) {
            der = Math.max(der, i)
            y = Math.max(y, f[i * 8 + 1])
            loin = Math.max(loin, Math.hypot(f[i * 8] - p.x, f[i * 8 + 2] - p.z))
          }
          expect(der).toBeLessThan(m.n)
          expect(Number.isFinite(y + loin)).toBe(true)
          return [y, loin]
        }
        const [y0, r0] = haut(debout.m)
        let avant = y0 + 0.01
        for (const n of PALIERS) {
          const e = etats.get(n)
          expect(e, `${p.id}/${n}`).toBeDefined()
          expect(e!.m.idx.length, `${p.id}/${n}`).toBeGreaterThan(30)
          const [y, r] = haut(e!.m)
          // rien ne pousse en tombant, rien ne vole au loin
          expect(y, `${p.id}/${n}`).toBeLessThan(avant + 0.75)
          expect(r, `${p.id}/${n}`).toBeLessThan(Math.max(r0, p.r) + 4.5)
          avant = Math.max(y, 1)
        }
        if (p.h > 2.5) expect(haut(etats.get(RUINE)!.m)[0], p.id).toBeLessThan(y0 * 0.8)
      }
    })
})

describe('la démolition suit ce que l’œil a vu', () => {
  it('le moteur a beau tout décompter, rien ne bouge tant qu’aucun coup n’a porté', () => {
    const { d, vies, image, objets } = scene('camp-pillards', ['tente-o'])
    d.preparer()
    vies.dire('bat:tente-o', 0)
    for (let i = 0; i < 50; i++) image()
    expect(vies.vue('bat:tente-o')).toBe(1)
    expect(d.palier('tente-o')).toBe(0)
    expect(objets.has('p-tente-o')).toBe(true)
    expect(d.dangers()).toHaveLength(0)
  })
  it('étape après étape, jamais en avance, puis il craque, on s’écarte, il tombe', { timeout: 60_000 }, () => {
    const { d, vies, image, objets, tombes } = scene('hameau-thrace', ['hutte-e'])
    d.preparer()
    for (let i = 0; i < 400; i++) image()
    let [vraie, avant, alerte, chute] = [1, 0, 0, 0]
    const vus = new Set<number>()
    for (let i = 0; i < 1200 && !tombes.length; i++) {
      if (i % 24 === 0) vies.dire('bat:hutte-e', (vraie = Math.max(0, vraie - 0.05)))
      if (i % 30 === 12) vies.porter(d.impact('bat:hutte-e', 0, 1, 0, 'lame')!)
      image()
      const n = d.palier('hutte-e')
      const vue = vies.vue('bat:hutte-e')
      expect(n).toBeLessThanOrEqual(vue < 1e-3 ? RUINE : palierDe(vue))
      expect(n - avant === 0 || n - avant === 1).toBe(true)
      avant = n
      vus.add(n)
      if (d.dangers().length && !objets.has('r-hutte-e') && !objets.get('p-hutte-e')!.chute) alerte += 1 / 30
      if (objets.get('p-hutte-e')?.chute) chute += 1 / 30
    }
    expect([...vus]).toEqual([0, 1, 2, 3, 4])
    // on a eu le temps de reculer
    expect(alerte).toBeGreaterThan(CRAQUE - 0.1)
    expect(d.dangers()[0].r).toBeGreaterThan(2.5 + 2)
    for (let i = 0; i < 40; i++) image()
    expect(chute).toBeLessThanOrEqual(CHUTE)
    expect(objets.has('p-hutte-e')).toBe(false)
    expect(objets.has('r-hutte-e')).toBe(true)
    expect(objets.get('r-hutte-e')!.montee).toBe(1)
    expect(d.dangers()).toHaveLength(0)
  })
  it('sans ses états, l’ouvrage tombe quand même : une ruine de fortune, à l’heure', () => {
    const { d, vies, image, objets } = scene('camp-pillards', ['tente-o'])
    vies.dire('bat:tente-o', 0)
    vies.porter('bat:tente-o')
    for (let i = 0; i < 30 * 5; i++) image()
    expect(d.palier('tente-o')).toBe(RUINE)
    expect(objets.has('r-tente-o')).toBe(true)
  })
  it('le feu naît où la torche tombe ; un coup au mur ne touche aucun ouvrage', () => {
    const { d, image } = scene('hameau-thrace', ['hutte-e', 'hutte-o'])
    const feux = () => {
      const f = new File12()
      d.image(f)
      return f
    }
    image()
    expect(feux().n).toBe(0)
    expect(d.impact('pan:0', 26, 1, 0, 'belier')).toBeNull()
    const p = bourgDe(VILLAGES_CIBLES.find((v) => v.id === 'hameau-thrace')!).pieces.find((q) => q.id === 'hutte-o')!
    expect(d.impact('bat:', p.x + p.r, 1.2, p.z, 'torche')).toBe('bat:hutte-o')
    image()
    const f = feux()
    expect(f.n).toBeGreaterThan(0)
    expect(Math.hypot(f.d[0] - p.x - p.r, f.d[1] - 1.2, f.d[2] - p.z)).toBeLessThan(0.01)
    // il grandit
    const k = f.d[7]
    for (let i = 0; i < 90; i++) image()
    expect(feux().d[7]).toBeGreaterThan(k * 1.3)
  })
})
