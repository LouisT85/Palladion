import { describe, expect, it } from 'vitest'
import { BUILDING_IDS, MAP, pointMur, POSTES } from '../game/data'
import { METEOS, SAISON_IDS, type MeteoId } from '../game/saisons'
import { ambianceDe } from './ambiance'
import { batir, batirRemparts, coupures, echafauder, piqueter, RONDE, type Decor } from './cite'
import { pont } from './cite/pont'
import { Atelier } from './cite/commun'
import { tracer } from './cite/murs'
import { Maillage, PAS } from './maillage'
import { inverse, perspective, produit, projeter, regarder } from './maths'
import { Obstacles } from './obstacles'
import { aborder, famille, nouvelles, rapport } from './paroles'
import { ALLURE_DEFAUT, assainirAllure } from '../game/allure'
import { GESTE, modelerOutil, OUTILS, poseDe, type Tache } from './travail'
import { Regard } from './regard'
import { useGame } from '../game/store'
import { habiller } from './personnages'
import { semer, plante, ESSENCES } from './plantes'
import { hauteur, lit, LIEUX, PONT, versRoute, Y_DOUVE, maillerDouve, maillerMer, R_MUR, versMonde } from './terrain'

/** un maillage sain : des positions finies, des normales non nulles, des indices valides */
function sain(m: Maillage) {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
  const mauvais: string[] = []
  for (let i = 0; i < m.n; i++) {
    const p = f.subarray(i * 8, i * 8 + 3)
    if (![...p].every((v) => Number.isFinite(v) && Math.abs(v) < 1000)) mauvais.push(`sommet ${i} : ${[...p]}`)
  }
  expect(mauvais).toEqual([])
  expect(m.idx.length).toBeGreaterThan(0)
  expect(m.idx.length % 3).toBe(0)
  expect(m.idx.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(m.n)
}

const finis = (d: Decor) => {
  for (const l of [d.feux, d.fumees, d.postes, d.navires]) for (const q of l as number[][]) expect(q.every(Number.isFinite)).toBe(true)
}

describe('la cité en relief', () => {
  const domaines = BUILDING_IDS.filter((b) => b !== 'remparts') as Parameters<typeof batir>[0][]

  it.each(domaines)('%s : quatre niveaux distincts et sains, un chantier, un emplacement', (b) => {
    const tailles = [1, 2, 3, 4].map((n) => {
      const d = batir(b, n)
      sain(d.m)
      finis(d)
      return d.m.n
    })
    expect(new Set(tailles).size).toBe(4)
    sain(echafauder(b))
    sain(piqueter(b))
  })

  it('les navires sont à quai près du port, pas à l’origine du monde', () => {
    for (const n of [1, 2, 3, 4]) {
      const { navires } = batir('port', n)
      expect(navires.length).toBeGreaterThan(0)
      for (const [x, z, , k] of navires) {
        expect(Math.hypot(x - LIEUX.port.x, z - LIEUX.port.z)).toBeLessThan(14)
        expect(hauteur(x, z)).toBeLessThan(-0.6) // ils flottent
        expect(k).toBeGreaterThan(0.5)
      }
    }
  })

  it('l’enceinte tient à tous les niveaux, avec tours et brèches', () => {
    expect(batirRemparts(0, 0, []).m.idx).toHaveLength(0)
    for (const n of [1, 2, 3, 4]) for (const br of [[], [0], [1.5, -1.5]]) {
      const d = batirRemparts(n, n, br)
      sain(d.m)
      finis(d)
    }
    // douze enceintes pierre à pierre : sur une machine occupée, les 5 s d'office n'y suffisent plus
  }, 60_000)

  it('les plantes et les nappes d’eau sont saines en toute saison', () => {
    for (const s of SAISON_IDS) for (const e of ESSENCES) sain(plante(e, s))
    for (const [v, i] of [maillerMer(), maillerDouve()]) {
      expect(v.every(Number.isFinite)).toBe(true)
      expect(i.length).toBeGreaterThan(0)
    }
  })
})

describe('la carte redressée', () => {
  it('l’ellipse du rempart devient un cercle, la porte reste à l’est', () => {
    for (let a = 0; a < 6.28; a += 0.3) {
      const p = pointMur(a)
      const [x, z] = versMonde(p.x, p.y)
      expect(Math.hypot(x, z)).toBeCloseTo(R_MUR, 5)
      expect(Math.atan2(z, x)).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 5)
    }
    expect(versMonde(MAP.porte.x, MAP.porte.y)).toEqual([R_MUR, 0])
  })
  it('la ville est de plain-pied et la mer au sud-ouest', () => {
    expect(hauteur(0, 0)).toBeCloseTo(0, 1)
    expect(hauteur(20, -15)).toBeCloseTo(0, 1)
    expect(hauteur(-70, 70)).toBeLessThan(-2)
  })
})

describe('la lumière', () => {
  it('reste finie, positive et sans saut brutal, à toute heure et par tout temps', () => {
    // on récolte les écarts, puis une seule assertion : un million d'`expect` coûtait 5 s
    const ecarts: string[] = []
    for (const s of SAISON_IDS)
      for (const m of Object.keys(METEOS) as MeteoId[]) {
        let avant = ambianceDe(0, s, m)
        for (let p = 0; p <= 1; p += 0.002) {
          const a = ambianceDe(Math.min(p, 0.9999), s, m)
          const vs = [...a.lumiere, ...a.zenith, ...a.horizon, ...a.ambHaut, ...a.ambBas, a.expo]
          if (vs.some((v) => !Number.isFinite(v) || v < 0)) ecarts.push(`valeur ${s} ${m} ${p}`)
          if (a.astre[1] <= 0) ecarts.push(`astre ${s} ${m} ${p}`)
          if (Math.abs(a.lumiere[1] - avant.lumiere[1]) > 0.35) ecarts.push(`saut ${s} ${m} ${p}`)
          avant = a
        }
      }
    expect(ecarts).toEqual([])
  })
})

describe('le regard', () => {
  it('projeter puis déprojeter rend le même point', () => {
    const vp = produit(perspective(0.7, 1.6, 0.25, 1400), regarder([10, 20, 60], [0, 0, 0]))
    const e = projeter(vp, [3, 4, 5])
    const r = projeter(inverse(vp), [e[0], e[1], e[2]])
    ;[3, 4, 5].forEach((v, i) => expect(r[i]).toBeCloseTo(v, 1))
  })

  const marcher = (r: Regard, s: number) => {
    r.touches.add('KeyW')
    for (let t = 0; t < s; t += 0.03) r.camera(0.03, 1.6)
  }
  it('à pied, le rempart arrête le promeneur, la porte le laisse passer', () => {
    const r = new Regard()
    r.changer('pied')
    ;[r.px, r.pz, r.plac] = [20, 15, Math.PI / 2 + 0.6]
    marcher(r, 12)
    expect(Math.hypot(r.px, r.pz)).toBeLessThan(R_MUR)

    const s = new Regard()
    s.changer('pied')
    ;[s.px, s.pz, s.plac] = [25, 0, Math.PI / 2]
    marcher(s, 6)
    expect(s.px).toBeGreaterThan(R_MUR + 5)
  })
  it('l’assaut emprunte la caméra et la rend, sauf si le joueur l’a reprise', () => {
    const r = new Regard()
    const depart = { ...r.but }
    r.suivreAssaut([33, 0])
    expect(r.but.dist).toBeLessThan(depart.dist)
    r.suivreAssaut(null)
    expect(r.but).toEqual(depart)
    r.suivreAssaut([33, 0])
    r.tourner(40, 0)
    const choisi = { ...r.but }
    r.suivreAssaut(null)
    expect(r.but).toEqual(choisi)
  })
})

describe('incarner un habitant', () => {
  const marcher = (r: Regard, dir: number, s: number) => {
    r.plac = dir
    r.touches.add('KeyW')
    for (let i = 0; i < s * 60; i++) r.camera(1 / 60, 1.7)
    r.touches.clear()
  }
  const neuf = () => {
    const r = new Regard()
    r.changer('pied')
    r.ronde = { h: RONDE[4], r0: R_MUR - 1, r1: R_MUR + 0.6, coupes: coupures(4, 4, [2.5]) }
    return r
  }
  it('marche, saute et retombe', () => {
    const r = neuf()
    r.placer(6, 3)
    marcher(r, 0, 1.4)
    expect(r.pz).toBeLessThan(0)
    r.sauter()
    r.camera(1 / 60, 1.7)
    r.camera(1 / 60, 1.7)
    expect(r.py).toBeGreaterThan(0.05)
    for (let i = 0; i < 90; i++) r.camera(1 / 60, 1.7)
    expect(r.py).toBeCloseTo(Math.max(-0.1, hauteur(r.px, r.pz)), 1)
  })
  it('ne traverse ni le mur, ni la porte barrée, mais passe la porte ouverte', () => {
    for (const [z, barree, sort] of [[0, false, true], [0, true, false], [9, false, false]] as const) {
      const r = neuf()
      r.barree = barree
      r.placer(26, z)
      marcher(r, Math.PI / 2, 5)
      expect(Math.hypot(r.px, r.pz) > R_MUR + 2, `z=${z} barrée=${barree}`).toBe(sort)
    }
  })
  it('fait la ronde à travers les tours et s’arrête à la brèche', () => {
    const r = neuf()
    r.placer(Math.cos(0.75) * R_MUR, Math.sin(0.75) * R_MUR, 0, true)
    r.touches.add('KeyW')
    for (let i = 0; i < 60 * 60; i++) {
      r.plac = Math.atan2(r.pz, r.px) + Math.PI // tangente, sens des angles croissants
      r.camera(1 / 60, 1.7)
    }
    const a = Math.atan2(r.pz, r.px)
    expect(a).toBeGreaterThan(2.3)
    expect(a).toBeLessThan(2.4)
    expect(r.py).toBeCloseTo(RONDE[4], 3)
  })
  it('bute sur les étals, mais gravit les marches du temple', () => {
    const o = new Obstacles([batir('agora', 4).m, batir('temple', 4).m])
    const l = LIEUX.temple
    let murs = 0
    let haut = -9
    // une croix de part en part : on doit rencontrer des murs et trouver un parvis surélevé
    for (let d = -9; d <= 9; d += 0.1) {
      if (o.bute(l.x + d, l.z, 1.2, 2)) murs++
      haut = Math.max(haut, o.sol(l.x, l.z + d, 1))
    }
    expect(murs).toBeGreaterThan(1)
    expect(haut).toBeGreaterThan(0.2)
    // de face, un pas après l'autre, sans jamais rester bloqué au pied
    const r = neuf()
    r.obstacles = o
    const c = Math.cos(l.lacet)
    const n = Math.sin(l.lacet)
    r.placer(l.x + n * 11 + c * 2.6, l.z + c * 11 - n * 2.6)
    marcher(r, -l.lacet, 2)
    expect(r.py).toBeGreaterThan(0.3)
    expect(o.libre(60, 60, 0)).toBe(true)
  })
  it('entend chacun parler de ce qui lui arrive', () => {
    const s = JSON.parse(JSON.stringify(useGame.getState()))
    const gens = [
      { id: 'a', nom: 'Damon', poste: null, metier: 'forge', neLe: -15, conjoint: 'b', lignee: 'Aias' },
      { id: 'b', nom: 'Théano', poste: 'ferme', metier: 'forge', neLe: -14, conjoint: 'a' },
      { id: 'c', nom: 'Nikias', poste: null, metier: 'ferme', neLe: 0, parents: ['Damon', 'Théano'] },
    ]
    s.villageois = gens
    s.buildings.forge.level = 1
    const dire = (id: string) => aborder(s, { genre: 'habitant', id })!
    expect(dire('b').texte).toContain('forgeron')
    expect(dire('a').choix.map((c) => c.id)).toEqual(['cite', 'famille', 'employer', 'clore'])
    expect(famille(s, gens[0] as never)).toMatch(/Théano.*ferme.*Nikias/)
    s.resources.grain = 3
    expect(nouvelles(s)).toContain('3 mesures pour')
    for (const b of BUILDING_IDS) {
      const e = aborder(s, { genre: 'lieu', id: b })!
      expect(e.texte).not.toMatch(/undefined|NaN/)
      expect(e.choix.at(-1)!.id).toBe('clore')
    }
    expect(aborder(s, { genre: 'lieu', id: 'forge' })!.choix.map((c) => c.id)).toContain('embaucher')
    expect(aborder(s, { genre: 'soldat', id: 'g1', unite: 'archer' })!.nom).toBe('Archer')
    expect(rapport(s)).toMatch(/sous les armes/)
    expect(dire('disparu')).toBeNull()
  })
  it('donne au chef son visage, et résiste à une sauvegarde bricolée', () => {
    expect(assainirAllure({ coiffure: 'constructor', peau: 'red', cape: null } as never)).toEqual({ ...ALLURE_DEFAUT, cape: null })
    for (const silhouette of ['tunique', 'drape', 'armure'] as const) for (const parure of ['casque', 'laurier'] as const) sain(habiller({ ...ALLURE_DEFAUT, silhouette, parure, coiffure: 'boucles', barbe: 'longue' }))
    useGame.getState().faconnerChef('  Mélas   le Grand ', { ...ALLURE_DEFAUT, coiffure: 'long' })
    const d = useGame.getState().dynastie
    expect([d.chef!.nom, d.chef!.faconne, d.allure!.coiffure]).toEqual(['Mélas le Grand', true, 'long'])
  })
  it('travaille en boucle : au poste, puis en chemin avec sa charge', () => {
    const t: Tache = [
      { p: [0, 0, 0], lacet: 1, duree: 4, geste: GESTE.ABATTRE, outil: 'pioche', charge: 'bloc' },
      { p: [5, 0, 0], lacet: 2, duree: 1, geste: GESTE.REPOS, outil: null, charge: null },
    ]
    expect(poseDe(t, 2)).toMatchObject({ outil: 'pioche', geste: 2, marche: 0 })
    expect(poseDe(t, 6)).toMatchObject({ outil: 'bloc', geste: -1, p: [2.5, 0, 0] })
    expect(poseDe(t, 8.5).lacet).toBe(2)
    expect(poseDe(t, 13)).toEqual(poseDe(t, 0))
    for (const o of OUTILS) sain(modelerOutil(o))
  })
})

describe('les murs, le pont, les métiers', () => {
  const chef = (n: number) => {
    const r = new Regard()
    r.changer('pied')
    r.ronde = tracer(n, [0, 0, 1, 2, 4][n], [])
    r.douve = n >= 3
    return r
  }
  const versOuest = (r: Regard) => {
    r.placer(45, 0)
    r.plac = -Math.PI / 2
    r.touches.add('KeyW')
    for (let i = 0; i < 60 * 14; i++) r.camera(1 / 60, 1.7)
    return r.px
  }
  it.each([1, 2, 3, 4])('niveau %i : la ronde fait le tour complet, et nul ne tombe d’une tour', (n) => {
    const r = chef(n)
    r.placer(R_MUR * Math.cos(0.7), R_MUR * Math.sin(0.7), 0, true)
    r.touches.add('KeyW')
    let tour = 0
    for (let i = 0; i < 60 * 120 && tour < 6.3; i++) {
      const a = Math.atan2(r.pz, r.px)
      r.plac = a + Math.PI
      r.camera(1 / 60, 1.7)
      const b = Math.atan2(r.pz, r.px)
      tour += Math.atan2(Math.sin(b - a), Math.cos(b - a))
    }
    expect(tour).toBeGreaterThan(6.28)
    for (const g of tracer(n, 4, []).guets) {
      const q = chef(n)
      q.placer(R_MUR * Math.cos(g.a), R_MUR * Math.sin(g.a), 0, true)
      q.guet = g
      q.py = g.y
      q.touches.add('KeyW')
      for (let i = 0; i < 900; i++) {
        if (i % 40 === 0) q.plac += 1 + Math.sin(i * 7.3) * 2
        q.camera(1 / 60, 1.7)
      }
      expect(Math.abs(q.py - g.y)).toBeLessThan(0.05)
    }
  })
  it('aucun arbre ne pousse au milieu d’une rue', () => {
    const niv = Object.fromEntries(BUILDING_IDS.map((b) => [b, 4])) as Parameters<typeof semer>[0]
    const s = semer(niv, 'ete', { herbe: () => false } as unknown as Parameters<typeof semer>[2])
    for (const e of ['cypres', 'olivier', 'chene', 'pin', 'buisson'])
      for (let i = 0; i < s[e].length; i += 12) expect(versRoute(s[e][i], s[e][i + 2]), `${e} en ${s[e][i].toFixed(1)}, ${s[e][i + 2].toFixed(1)}`).toBeGreaterThan(1.5)
  })
  it('le pont porte, l’eau passe dessous, et la porte close arrête', () => {
    expect(hauteur(37, 0, true)).toBe(PONT.y)
    expect(lit(37, 0, true)).toBeLessThan(Y_DOUVE)
    for (const n of [3, 4]) {
      const a = new Atelier(new Maillage(1))
      pont(a, n)
      sain(a.m)
      expect(versOuest(chef(n))).toBeLessThan(R_MUR - 2)
      const r = chef(n)
      r.barree = true
      expect(versOuest(r)).toBeGreaterThan(R_MUR - 1)
    }
  })
  it.each(['ferme', 'port', 'scierie', 'carriere', 'forge'] as const)('%s : chaque poste a son geste', (b) => {
    for (const n of [1, 2, 3, 4]) {
      const d = batir(b, n)
      expect(d.taches.length).toBeGreaterThanOrEqual(POSTES[b]![n])
      for (const t of d.taches) for (const e of t) expect([...e.p, e.lacet, e.duree].every(Number.isFinite)).toBe(true)
    }
  })
})
