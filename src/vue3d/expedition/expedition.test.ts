import { describe, expect, it, vi } from 'vitest'
import { creerBataille, GEO_EXPEDITION, tickBataille } from '../../game/combat'
import { VILLAGES_CIBLES, VILLAGES_PAR_ID } from '../../game/expeditions'
import { ouvragesDe } from '../../game/ouvrages'
import { Bataille, type Lieu } from '../bataille'
import { RONDE } from '../cite'
import { Atelier } from '../cite/commun'
import { tracer } from '../cite/murs'
import { File12 } from '../file'
import { Maillage } from '../maillage'
import { Obstacles } from '../obstacles'
import { R_MUR } from '../terrain'
import { bourgDe, camper, navires, type Bourg } from './decor'
import { FILES } from './scene'
import { auLarge, CHEMIN, hauteur, lit, semer, versMonde, type Terrain } from './site'
import { horsPassage, orner } from './voie'

const TERRAINS: Terrain[] = ['plaine', 'colline', 'cote', 'ile']
const atelier = (f: (a: Atelier) => void) => {
  const a = new Atelier(new Maillage(1))
  f(a)
  return a.m
}
const tenir = (b: Bourg, ruine = false) => new Obstacles([atelier(b.fixe), ...b.pieces.map((p) => atelier(ruine ? p.ruine : p.debout))])

describe('la mêlée', () => {
  it('trouve toutes ses files, des béliers aux chars, et se joue jusqu’au bout sans rien d’indéfini', () => {
    for (const mur of [0, 1, 3]) {
      const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
      const b = creerBataille({ attaquants: [{ enemy: 'hoplite', count: 8 }, { enemy: 'archer', count: 3 }, { enemy: 'belier', count: 1 }, { enemy: 'char', count: 1 }], defenseurs: VILLAGES_PAR_ID['fort-acheen'].garnison, wallLevel: mur, now: 0, geo: GEO_EXPEDITION, campJoueur: 'attaque' })
      const lieu: Lieu = { cx: 0, cz: 0, rayon: R_MUR, versMonde, hauteur: (x, z, n) => hauteur('plaine', x, z, n >= 3), gue: -0.85, plan: (n, t) => tracer(n, t, []), ronde: (n) => RONDE[n], porte: 0 }
      const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => 0, chef: () => null, parle: () => null }, lieu)
      let nous = 0
      for (let i = 0; i < 240; i++) {
        for (const f of Object.values(files)) f.vider()
        if (i === 120) for (const f of b.fighters) if (f.camp === 'defense' || f.type === 'belier' || f.type === 'char') Object.assign(f, { etat: 'mort', hp: 0, mortAt: i * 50 })
        bat.image({ lastSeen: Math.floor(i / 5) * 250 } as never, 0.05, i * 50, { b, n: mur, tours: 0 })
        nous = Math.max(nous, bat.gens.size)
        for (const [k, f] of Object.entries(files)) expect(f.d.subarray(0, f.n * 12).every(Number.isFinite), k).toBe(true)
      }
      expect(nous).toBeGreaterThan(8)
    }
  })
})

describe('le site', () => {
  it('rend à l’ellipse de la carte sa forme de cercle, porte à l’est', () => {
    const [x, z] = versMonde(GEO_EXPEDITION.porte.x, GEO_EXPEDITION.porte.y)
    expect(x).toBeCloseTo(R_MUR)
    expect(z).toBeCloseTo(0)
    for (let a = 0; a < 6.28; a += 0.4) expect(Math.hypot(...versMonde(GEO_EXPEDITION.cx + GEO_EXPEDITION.rx * Math.cos(a), GEO_EXPEDITION.cy + GEO_EXPEDITION.ry * Math.sin(a)))).toBeCloseTo(R_MUR)
  })
  it('est plat dans l’enceinte, et la colonne débarque au sec', () => {
    for (const t of TERRAINS) {
      for (let a = 0; a < 6.28; a += 0.5) expect(lit(t, Math.cos(a) * 30, Math.sin(a) * 30)).toBe(0)
      const [x, z] = versMonde(GEO_EXPEDITION.spawn.x, GEO_EXPEDITION.spawn.y)
      expect(auLarge(t, x, z), t).toBeLessThan(-4)
    }
  })
  it('n’oppose ni marche ni trou sur le chemin de la porte', () => {
    for (const t of TERRAINS)
      for (let u = 40; u < 74; u += 0.5) {
        const i = CHEMIN.findIndex(([x]) => x <= u)
        const [ax, az] = CHEMIN[i - 1]
        const [bx, bz] = CHEMIN[i]
        const z = az + ((bz - az) * (u - ax)) / (bx - ax)
        expect(Math.abs(hauteur(t, u + 0.5, z) - hauteur(t, u, z)), `${t} ${u}`).toBeLessThan(0.45)
      }
  })
})

describe('le bourg à prendre', () => {
  for (const v of VILLAGES_CIBLES) {
    const b = bourgDe(v)
    it(`${v.nom} : chaque ouvrage du moteur a sa bâtisse et sa ruine, sans excès de sommets`, () => {
      const ids = ouvragesDe(v, GEO_EXPEDITION.place).map((o) => o.id)
      expect(b.pieces.map((p) => p.id)).toEqual(ids)
      for (const p of b.pieces) {
        for (const m of [atelier(p.debout), atelier(p.ruine)]) {
          expect(m.n, p.id).toBeGreaterThan(20)
          expect(m.n, p.id).toBeLessThan(60_000)
        }
        expect(Math.hypot(p.x, p.z) + p.r, p.id).toBeLessThan(R_MUR - 2.5)
      }
      expect(atelier(b.fixe).n).toBeLessThan(200_000)
    })
    it(`${v.nom} : rien ne se chevauche`, () => {
      const l = [...b.pieces.map((p) => ({ ...p, n: p.id })), ...b.bati.map((p, i) => ({ ...p, n: `voisin ${i}` }))]
      l.forEach((p, i) => l.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.z - q.z) - (p.r + q.r) * 0.8, `${p.n} / ${q.n}`).toBeGreaterThan(0)))
      for (const p of l) expect(Math.hypot(p.x, p.z) + p.r, p.n).toBeLessThan(R_MUR - 2.4)
    })
    it(`${v.nom} : on marche de la porte jusqu’à la place, avant comme après la ruine`, () => {
      for (const ruine of [false, true]) {
        const o = tenir(b, ruine)
        for (let x = 31; x > 16; x -= 0.25) expect([-0.6, 0, 0.6, 1.2].some((z) => o.libre(x, z, 0)), `x ${x}`).toBe(true)
      }
    })
    it(`${v.nom} : camp et navires sont à leur place`, () => {
      for (const e of camper(new Atelier(new Maillage(1)), v.terrain)) expect(auLarge(v.terrain, e.x, e.z)).toBeLessThan(-1.5)
      const l = navires(v)
      expect(l.length > 0).toBe(v.terrain === 'ile' || v.terrain === 'cote')
      for (const [x, z] of l) expect(auLarge(v.terrain, x, z)).toBeGreaterThan(1)
    })
  }
})

/** où passent soixante hommes, leurs béliers et leurs chars, du débarquement au pied d'un mur de ce rang */
const passages = new Map<number, [number, number][]>()
function passage(mur: number): [number, number][] {
  const deja = passages.get(mur)
  if (deja) return deja
  // la bataille tire au sort : à graine fixe, le même verdict à chaque passage
  let g = mur * 7919 + 17
  const hasard = vi.spyOn(Math, 'random').mockImplementation(() => ((g = (g * 16807) % 2147483647) - 1) / 2147483646)
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  const v = VILLAGES_CIBLES.find((q) => q.mur === mur)!
  const b = creerBataille({ attaquants: [{ enemy: 'hoplite', count: 28 }, { enemy: 'lancier', count: 12 }, { enemy: 'archer', count: 12 }, { enemy: 'belier', count: 2 }, { enemy: 'char', count: 2 }], defenseurs: v.garnison, wallLevel: mur, now: 0, geo: GEO_EXPEDITION, campJoueur: 'attaque' })
  const lieu: Lieu = { cx: 0, cz: 0, rayon: R_MUR, versMonde, hauteur: (x, z, n) => hauteur('plaine', x, z, n >= 3), gue: -0.85, plan: (n, t) => tracer(n, t, []), ronde: (n) => RONDE[n], porte: 0 }
  const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => 0, chef: () => null, parle: () => null }, lieu)
  const l = new Map<string, [number, number]>()
  let hp = b.secteurs.reduce((a, q) => a + q.hp, 0)
  for (let i = 0, fini = false; i < 1500 && !fini; i++) {
    for (const f of Object.values(files)) f.vider()
    if (i % 5 === 0) {
      const o = tickBataille(b, { now: i * 50, dt: 0.25, wallLevel: mur, wallHp: hp } as never)
      hp = o.wallHp
      fini = o.finie
    }
    bat.image({ lastSeen: Math.floor(i / 5) * 250 } as never, 0.05, i * 50, { b, n: mur, tours: 0 })
    if (i % 4 === 0) for (const { p: [x, , z] } of bat.gens.values()) if (Math.hypot(x, z) > 35) l.set(`${Math.round(x * 3)}/${Math.round(z * 3)}`, [x, z])
  }
  hasard.mockRestore()
  const q = [...l.values()]
  passages.set(mur, q)
  return q
}

describe('le passage de la colonne', () => {
  for (const v of VILLAGES_CIBLES)
    it(`${v.nom} : ni tronc, ni muret, ni clôture debout, ni barque là où marchent les hommes`, () => {
      const b = bourgDe(v)
      const tentes = camper(new Atelier(new Maillage(1)), v.terrain)
      const bati = [...b.pieces, ...b.bati, ...tentes]
      const sol = { px: new Uint8Array(0), herbe: () => true }
      const l = passage(v.mur)
      expect(l.length).toBeGreaterThan(400)
      // ils tiennent dans le passage que voie.ts dégage : les premiers obstacles sont à 1,3 de son bord
      for (const [x, z] of l) expect(horsPassage(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.7)
      const { semis, solides } = orner(v, 'printemps', sol, bati, semer(v.terrain, v.id.length * 13 + v.id.charCodeAt(0), v.mur >= 3, 'printemps', sol, b.arbres, bati))
      expect(solides.length).toBeGreaterThan(20)
      const pres = (x: number, z: number, r: number) => l.find(([u, w]) => Math.hypot(u - x, w - z) < r)
      for (const p of [...solides, ...tentes.map((p) => ({ ...p, r: p.r * 0.75 }))]) expect(pres(p.x, p.z, p.r + 0.3), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeUndefined()
      for (const [k, d] of Object.entries(semis))
        if (/^(cloture\d+$|muret|about$|rocher)/.test(k))
          for (let i = 0; i < d.length; i += 12) {
            const n = k.startsWith('cloture') || k.startsWith('muret') ? 4 : 0
            for (let q = 0; q <= n; q++) {
              const e = n ? (q / n) * 2.2 * d[i + 8] : 0
              const [x, z] = [d[i] + Math.cos(d[i + 3]) * e, d[i + 2] - Math.sin(d[i + 3]) * e]
              expect(pres(x, z, 0.6), `${k} ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeUndefined()
            }
          }
    })
  for (const v of VILLAGES_CIBLES)
    it(`${v.nom} : dans les murs, les arbres laissent libre l’axe de la porte`, () => {
      const b = bourgDe(v)
      const bati = [...b.pieces, ...b.bati]
      const { semis } = orner(v, 'ete', { px: new Uint8Array(0), herbe: () => true }, bati, {})
      for (const k of ['olivier', 'figuier', 'grenadier', 'cypres', 'chene', 'parasol', 'laurier'])
        for (let i = 0; i < (semis[k] ?? []).length; i += 12) {
          const [x, z] = [semis[k][i], semis[k][i + 2]]
          if (Math.hypot(x, z) < 31) expect(x > 6 && Math.abs(z - 1) < 4.5, `${k} ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false)
        }
    })
})
