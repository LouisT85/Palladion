import { describe, expect, it } from 'vitest'
import { creerBataille, GEO_EXPEDITION } from '../../game/combat'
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
import { auLarge, CHEMIN, hauteur, lit, versMonde, type Terrain } from './site'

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
