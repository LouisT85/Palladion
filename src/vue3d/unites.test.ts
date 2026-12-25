import { describe, expect, it } from 'vitest'
import moteur from './moteur.ts?raw'
import * as SHADERS from './shaders'

/** les cartes que le moteur branche d'office à chaque programme du monde : « if (u.uSol) this.lier(1, …) » */
const UNITES = new Map<string, number>([
  ['uMatA', 2],
  ['uMatN', 3],
  ['uBruit', 7],
  ['uOmbre', 0],
  ['uFoyers', 10],
  ...[...moteur.matchAll(/if \(u\.(\w+)\) this\.lier\((\d+), .*, u\.\1\)/g)].map((m) => [m[1], +m[2]] as [string, number]),
])

describe('les cartes du monde', () => {
  const cartes = (src: string): string[] => [...new Set([...src.matchAll(/uniform (?:\w+ )?u?sampler\w+ (\w+)/g)].map((m) => m[1]))]

  it('le moteur branche bien celles que l’on croit', () => {
    for (const k of ['uSol', 'uToits', 'uVoute', 'uRebond', 'uGuide', 'uPays']) expect(UNITES.has(k), k).toBe(true)
  })

  // deux ateliers qui prennent la même unité ne se voient pas l'un l'autre : le dernier branché gagne, et
  // l'autre lit une image qui n'est pas la sienne, sans une erreur. C'est arrivé au sol, à la réunion des branches.
  it.each(['FS_SCENE', 'FS_SOLIDE', 'FS_PAVE', 'FS_SOL', 'FS_EAU', 'FS_DOUVE', 'FS_FLEUVE', 'FS_VERDURE', 'VS_HERBE', 'VS_FLEUR'] as const)('%s ne branche jamais deux cartes sur la même unité', (nom) => {
    const prises = new Map<number, string>()
    for (const c of cartes(SHADERS[nom])) {
      const u = UNITES.get(c)
      if (u === undefined) continue
      expect(prises.get(u), `${c} et ${prises.get(u)} sur l’unité ${u}`).toBeUndefined()
      prises.set(u, c)
    }
  })

  // un morceau partagé et son hôte qui donnent le même nom à deux uniformes : le programme entier ne compile pas, et seul l'écran le dit
  it('aucun programme ne déclare deux fois le même uniforme', () => {
    const programmes = Object.entries(SHADERS).flatMap(([nom, v]): [string, string][] => (typeof v === 'string' && v.includes('void main(') ? [[nom, v]] : []))
    expect(programmes.length).toBeGreaterThan(20)
    for (const [nom, src] of programmes) {
      const noms = [...src.replace(/\/\/.*$/gm, '').matchAll(/uniform\s+(?:(?:low|medium|high)p\s+)?\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((e) => e.trim().replace(/\[.*/, '')))
      expect(noms.filter((e, i) => noms.indexOf(e) !== i), nom).toEqual([])
    }
  })
})
