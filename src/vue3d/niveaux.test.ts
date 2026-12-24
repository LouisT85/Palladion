import { describe, expect, it } from 'vitest'
import { BUILDING_IDS } from '../game/data'
import type { File12 } from './file'
import { animerAtelier, MODELES_ATELIER } from './cite/metiers'
import { arpenter, inachever } from './cite/chantier'
import { animerRivage, FLOTTE, PIECES, TOUR_DE_GRUE } from './cite/navires'
import { batir, batirRemparts, echafauder } from './cite'
import { vivre } from './cite/vie'
import { Maillage, MAT, PAS, USURE } from './maillage'
import { orienterBois } from './maillage'
import { ESSENCES, modeler, partager } from './plantes'
import { avecFinesse, GENRES, incarner, personnage } from './personnages'
import { Obstacles } from './obstacles'
import { hauteur, LIEUX } from './terrain'
import { poseDe } from './travail'

const NIVEAUX = [1, 2, 3, 4]
const DOMAINES = BUILDING_IDS.filter((b) => b !== 'remparts') as Parameters<typeof batir>[0][]
type Files = Record<string, File12>

/** des files factices : on note ce que la scène y pose, sans carte graphique */
function temoin(): { F: Files; poses: [string, ...number[]][] } {
  const poses: [string, ...number[]][] = []
  const F = new Proxy({} as Files, { get: (_, k) => ({ mettre: (...a: unknown[]) => poses.push([String(k), ...(a.flat().filter((v) => typeof v === 'number') as number[])]) }) })
  return { F, poses }
}

describe('les quatre niveaux', () => {
  // un ouvrier dans un mur se voit au premier coup d'œil : on suit chaque trajet pas à pas
  it.each(['carriere', 'scierie', 'forge'] as const)('%s : on y travaille sans traverser les murs', (b) => {
    for (const n of NIVEAUX) {
      const d = batir(b, n)
      const o = new Obstacles([d.m])
      expect(d.taches.length).toBeGreaterThan(0)
      const fautes = new Set<string>()
      d.taches.forEach((t, i) => {
        for (let q = 0; q < 120; q += 0.1) {
          const [x, y, z] = poseDe(t, q).p
          if (!o.libre(x, z, Math.max(y, hauteur(x, z), 0))) fautes.add(`niveau ${n}, tâche ${i} : ${x.toFixed(1)}, ${z.toFixed(1)}`)
        }
      })
      expect([...fautes]).toEqual([])
    }
  })

  it('un édifice inachevé a moins de matière que le même, fini, et son échafaudage le suit', () => {
    for (const b of DOMAINES) {
      const fini = batir(b, 4).m
      const n = fini.idx.length
      expect(inachever(batir(b, 4).m, 0.7).idx.length).toBeLessThan(n)
      expect(echafauder(b, 4, arpenter(b, 4, () => fini)).n).toBeGreaterThan(0)
    }
  })

  it('l’enceinte abîmée tient debout à tous les niveaux', () => {
    for (const n of NIVEAUX) expect(batirRemparts(n, n, [], false, [[0, 9, 0.75]]).m.n).toBeGreaterThan(1000)
  })

  it('les machines s’arrêtent avec l’ouvrage', () => {
    for (const b of ['carriere', 'scierie', 'forge'] as const)
      for (const n of NIVEAUX) {
        const d = batir(b, n)
        const [un, deux] = [temoin(), temoin()]
        animerAtelier(d, 3, un.F, false)
        animerAtelier(d, 17.5, deux.F, false)
        expect(un.poses).toEqual(deux.poses)
        expect(un.poses.some(([k]) => k === 'civil')).toBe(false)
      }
    expect(new Set(MODELES_ATELIER.map(([k]) => k)).size).toBe(MODELES_ATELIER.length)
  })

  it('le rivage n’emploie que des pièces connues, à des places finies', () => {
    const connues = new Set(PIECES.map(([k]) => k))
    for (const n of NIVEAUX) {
      for (const f of FLOTTE[n]) expect(connues.has(f.k)).toBe(true)
      for (const t of [0, 7.3, TOUR_DE_GRUE + 1, 120])
        animerRivage(n, n, t, t, (k, ...a) => {
          expect(connues.has(k)).toBe(true)
          expect(a.flat().every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true)
        })
    }
  })

  it('la ferme vit en toute saison', () => {
    for (const n of NIVEAUX) for (const s of ['printemps', 'ete', 'automne', 'hiver'] as const) expect(batir('ferme', n, s).taches.length).toBeGreaterThan(0)
  })
})

describe('les habitants', () => {
  it('chaque modèle est sain, de près comme de loin, et s’allège au loin', () => {
    for (const g of GENRES) {
      const [loin, pres] = ([0, 1] as const).map((f) => avecFinesse(f, () => incarner(personnage(g))))
      expect(loin.n).toBeGreaterThan(200)
      expect(pres.n).toBeGreaterThan(loin.n * 2)
      for (const m of [loin, pres]) expect(m.idx.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(m.n)
    }
  })

  it('un ouvrier ne se téléporte ni ne pivote d’un coup', () => {
    for (const b of ['carriere', 'scierie', 'forge', 'ferme', 'port'] as const)
      for (const n of NIVEAUX)
        batir(b, n).taches.forEach((t, i) => {
          let av = poseDe(t, 0)
          for (let q = 0.05; q < 120; q += 0.05) {
            const ap = poseDe(t, q)
            const saut = Math.hypot(ap.p[0] - av.p[0], ap.p[2] - av.p[2])
            const tour = Math.abs(Math.atan2(Math.sin(ap.lacet - av.lacet), Math.cos(ap.lacet - av.lacet)))
            if (saut > 0.25 || tour > 0.7) expect.fail(`${b} ${n}, tâche ${i} à ${q.toFixed(2)} s : saut ${saut.toFixed(2)}, tour ${tour.toFixed(2)}`)
            av = ap
          }
        })
  })
})

describe('la ville', () => {
  // un pâté de maisons trop serré enferme le chef sans qu'aucune image ne le montre
  it('mène le chef de la porte à chaque édifice, à tous les niveaux', () => {
    const [D, G] = [31, 0.25]
    const N = Math.round((2 * D) / G)
    for (const n of NIVEAUX) {
      const niv = Object.fromEntries(BUILDING_IDS.map((b) => [b, n])) as Record<(typeof BUILDING_IDS)[number], number>
      const o = new Obstacles([...DOMAINES.map((b) => batir(b, n).m), vivre(niv, 'ete').dur.m])
      const vu = new Uint8Array(N * N)
      const y = new Float32Array(N * N)
      const file = [Math.round((28 + D) / G) + Math.round(D / G) * N]
      vu[file[0]] = 1
      for (const c of file)
        for (const d of [1, -1, N, -N]) {
          const k = c + d
          const [x, z] = [(k % N) * G - D, Math.floor(k / N) * G - D]
          if (vu[k] || Math.hypot(x, z) > 30.4 || !o.libre(x, z, y[c])) continue
          vu[k] = 1
          y[k] = Math.max(0, o.sol(x, z, y[c]))
          file.push(k)
        }
      for (const b of ['agora', 'temple', 'maisons', 'forge', 'caserne', 'redoute'] as const) {
        const l = LIEUX[b]
        const reste = Math.min(...file.map((k) => Math.hypot((k % N) * G - D - l.x, Math.floor(k / N) * G - D - l.z)))
        expect(reste, `${b} niveau ${n}`).toBeLessThan(l.r)
      }
    }
  }, 40000)

  it('soigne ses enduits à mesure qu’elle monte', () => {
    for (let n = 2; n <= 4; n++) expect(USURE[n]).toBeLessThan(USURE[n - 1])
  })

  it('ne redessine pas ses parures dans la carte des ombres, et n’en perd aucune', () => {
    for (const n of [1, 2])
      for (const b of ['agora', 'maisons', 'temple', 'caserne'] as const) {
        const { m } = batir(b, n)
        const [, corps, tout, ombre] = m.bornes!
        expect(tout, `${b} ${n}`).toBe(m.idx.length)
        // la paille et les pans de bois : de quoi gagner, mais jamais le volume lui-même
        expect(corps - ombre!, `${b} ${n}`).toBeGreaterThan(1000)
        expect(ombre!, `${b} ${n}`).toBeGreaterThan(3000)
      }
  })

  it('garde des plantes légères en toute saison', () => {
    for (const e of ESSENCES)
      for (const s of ['printemps', 'ete', 'automne', 'hiver'] as const)
        for (const [k, { n }, bande] of modeler(e, s)) {
          expect(n, `${k} ${s}`).toBeGreaterThan(0)
          // ciselé, l'arbre ne se voit que de près ; celui de l'horizon se compte par centaines, et reste bien plus léger que l'ancien modèle unique (4000)
          const loin = !!bande && bande[0] > 0
          expect(n, `${k} ${s}`).toBeLessThan(!bande ? 4000 : loin ? 1700 : 13000)
          // et l'on ne le garde pas plus loin que ce que l'oeil en distingue
          if (bande && !loin) expect(bande[1], `${k} ${s}, où il cède la place`).toBeLessThan(40)
        }
  })

  // l'échange se fait sous les yeux du promeneur : si l'un déborde de l'autre, l'arbre saute
  it('donne à l’horizon le même arbre qu’au premier plan', () => {
    // le bout d'une planche est transparent : c'est le poids du feuillage qu'on compare, planche par planche, pas le coin le plus lointain
    const mesurer = (m: Maillage) => {
      const [o, f] = [m.tampon(), new Float32Array(m.tampon().buffer, 0, m.n * (PAS / 4))]
      const p = (i: number, c: number) => f[i * 8 + c]
      let [haut, large, ton, aire] = [0, 0, 0, 0]
      for (let i = 0; i + 3 < m.n; i++) {
        if (o[i * PAS + 28] !== MAT.FEUILLE) continue
        const a = Math.hypot(p(i + 1, 0) - p(i, 0), p(i + 1, 1) - p(i, 1), p(i + 1, 2) - p(i, 2)) * Math.hypot(p(i + 3, 0) - p(i, 0), p(i + 3, 1) - p(i, 1), p(i + 3, 2) - p(i, 2))
        const [x, y, z] = [0, 1, 2].map((c) => (p(i, c) + p(i + 1, c) + p(i + 2, c) + p(i + 3, c)) / 4)
        haut += a * y
        large += a * (x * x + z * z)
        ton += a * o[i * PAS + 17]
        aire += a
        i += 3
      }
      return { haut: haut / aire, large: Math.sqrt(large / aire), ton: ton / aire }
    }
    for (const e of ESSENCES)
      for (const s of ['printemps', 'automne', 'hiver'] as const) {
        const m = new Map([...modeler(e, s)].map(([k, a]) => [k, mesurer(a)]))
        for (const [k, pres] of m) {
          const loin = m.get(`${k}~`)
          if (!loin || e === 'haute') continue
          expect(Math.abs(loin.haut / pres.haut - 1), `${k} ${s}, hauteur`).toBeLessThan(0.1)
          expect(Math.abs(loin.large / pres.large - 1), `${k} ${s}, largeur`).toBeLessThan(0.14)
          expect(Math.abs(loin.ton - pres.ton), `${k} ${s}, teinte`).toBeLessThan(14)
        }
      }
  })

  it('donne à l’herbe folle du lointain la même frange, deux fois plus légère', () => {
    const emprise = (m: Maillage) => {
      const f = new Float32Array(m.tampon().buffer, 0, m.n * (PAS / 4))
      let [haut, large] = [0, 0]
      for (let i = 0; i < m.n; i++) {
        haut = Math.max(haut, f[i * 8 + 1])
        large = Math.max(large, Math.hypot(f[i * 8], f[i * 8 + 2]))
      }
      return [haut, large]
    }
    for (const s of ['printemps', 'ete', 'automne', 'hiver'] as const) {
      const [pres, loin] = [...modeler('haute', s)]
      expect([pres[0], loin[0]]).toEqual(['haute', 'haute~'])
      expect(loin[2]![0], 'l’un commence où l’autre finit').toBe(pres[2]![1])
      expect(loin[1].n * 2, s).toBeLessThan(pres[1].n)
      const [a, b] = [emprise(pres[1]), emprise(loin[1])]
      a.forEach((x, i) => expect(Math.abs(b[i] / x - 1), `${s} ${i ? 'largeur' : 'hauteur'}`).toBeLessThan(0.12))
    }
    // les mêmes pieds dans les deux lots : chacun n'en montre que sa bande
    const v = Float32Array.from({ length: 6 * 40 }, (_, i) => i)
    expect(partager('haute', v).map(([k, d]) => [k, d.length])).toEqual([['haute', v.length], ['haute~', v.length]])
  })

  it('partage chaque essence entre ses silhouettes sans perdre un arbre', () => {
    const v = Float32Array.from({ length: 12 * 60 }, (_, i) => (i * 7.31) % 90)
    const noms = new Set([...modeler('olivier', 'ete')].map(([k]) => k))
    const parts = partager('olivier', v).filter(([k]) => !k.endsWith('~'))
    expect(partager('olivier', v).every(([k]) => noms.has(k))).toBe(true)
    expect(parts.reduce((n, [, d]) => n + d.length, 0)).toBe(v.length)
    for (const [, d] of parts) expect(d.length).toBeGreaterThan(v.length / 5)
  })
})

it('le fil du bois suit les rondins, et les planches restent des planches', () => {
  const codes = (f: (m: Maillage) => void) => {
    const m = new Maillage()
    f(m)
    orienterBois(m)
    const o = m.tampon()
    return new Set(Array.from({ length: m.n }, (_, i) => o[i * PAS + 30]))
  }
  expect([...codes((m) => m.boite(0, 0, 0, 3, 2, 1, MAT.BOIS, [120, 80, 50]))]).toEqual([0])
  const rond = codes((m) => m.cylindre(0, 0, 0, 0.1, 2, 12, MAT.BOIS, [120, 80, 50]))
  expect(rond.has(1) || rond.has(2)).toBe(true)
})
