import { describe, expect, it } from 'vitest'
import { ALLURE_DEFAUT } from '../game/allure'
import { mouette, mouton } from './cite/betes'
import { MODELES_ATELIER } from './cite/metiers'
import { PIECES_DEFENSE, vantauxDe } from './cite/ouvrages'
import { PIECES } from './cite'
import { BETES } from './cite/vie'
import { MODELES } from './engins'
import { MAT, PAS, type Maillage } from './maillage'
import { avecFinesse, GENRES, habiller, personnage } from './personnages'
import * as B from './plantes'
import { taillerSeuil } from './seuils'
import * as SHADERS from './shaders'
import { modelerOutil, OUTILS } from './travail'

/** tout ce que scene.ts range dans ses files : ce qui bouge se peint avec FS_GENS, quoi qu'il soit */
const modeles = (): [string, Maillage][] => [
  ...GENRES.flatMap((g) => ([0, 1] as const).map((f) => [`${g} ${f}`, avecFinesse(f, () => personnage(g))] as [string, Maillage])),
  ...(['tunique', 'drape', 'armure'] as const).flatMap((silhouette) => (['casque', 'laurier'] as const).map((parure) => [`chef ${silhouette} ${parure}`, habiller({ ...ALLURE_DEFAUT, silhouette, parure })] as [string, Maillage])),
  ...[...MODELES, ...MODELES_ATELIER, ...BETES, ...PIECES, ...PIECES_DEFENSE].map(([k, f]) => [k, f()] as [string, Maillage]),
  ...OUTILS.map((o) => [`o-${o}`, modelerOutil(o)] as [string, Maillage]),
  ...[1, 2, 3, 4].flatMap((n) => [...vantauxDe(n)]),
  ...taillerSeuil({ x: 0, z: 0, w: 1.2, h: 2, t: 0 } as never),
  ['mouton', mouton()],
  ['mouette', mouette()],
  ['rocher', B.rocher()],
]

describe('ce qui bouge', () => {
  it('ne porte que des matières que son programme sait peindre', () => {
    const l = modeles()
    expect(l.length).toBeGreaterThan(70)
    for (const [k, m] of l) {
      const o = m.tampon()
      for (let i = 0; i < m.n; i++) if (!SHADERS.MATS_GENS.includes(o[i * PAS + 28])) expect.fail(`${k} : matière ${o[i * PAS + 28]}`)
    }
  }, 60000)

  it('n’a ni feuille, ni brin, ni pavé, et garde la peau, l’étoffe et le bronze', () => {
    for (const n of [MAT.FEUILLE, MAT.HERBE, MAT.PETALE, MAT.PAVE, MAT.SOL]) expect(SHADERS.MATS_GENS).not.toContain(n)
    for (const n of [MAT.UNI, MAT.TISSU, MAT.BRONZE, MAT.TEINTE, MAT.FEU]) expect(SHADERS.MATS_GENS).toContain(n)
    expect(SHADERS.FS_GENS).not.toMatch(/vMat[=!]=(7|12|16|17|18)\b/)
  })
})
