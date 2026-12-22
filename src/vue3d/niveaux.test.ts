import { describe, expect, it } from 'vitest'
import { BUILDING_IDS } from '../game/data'
import type { File12 } from './file'
import { animerAtelier, MODELES_ATELIER } from './cite/metiers'
import { arpenter, inachever } from './cite/chantier'
import { animerRivage, FLOTTE, PIECES, TOUR_DE_GRUE } from './cite/navires'
import { batir, batirRemparts, echafauder } from './cite'
import { vivre } from './cite/vie'
import { Maillage, MAT, PAS, USURE } from './maillage'
import { orienterBois } from './moteur'
import { ESSENCES, FLEURIS, plante, planteLoin } from './plantes'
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

  it('garde des plantes légères en toute saison', () => {
    for (const e of ESSENCES)
      for (const s of ['printemps', 'ete', 'automne', 'hiver'] as const) {
        const { n } = plante(e, s)
        expect(n, `${e} ${s}`).toBeGreaterThan(0)
        // l'arbre en fleurs est ciselé, mais on ne le voit que de près : à l'horizon, un modèle léger le remplace
        const fleuri = FLEURIS.find((f) => f === e)
        expect(n, `${e} ${s}`).toBeLessThan(fleuri ? 26000 : 4000)
        if (fleuri) expect(planteLoin(fleuri, s).n, `${e} ${s}, au loin`).toBeLessThan(4000)
      }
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
