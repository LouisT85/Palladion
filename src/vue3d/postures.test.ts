import { describe, expect, it } from 'vitest'
import { DEPLACEMENT, DEPLACEMENT_LU, ECRIT, enArmes, enChute, enPaix, LIGNE, POSTURES } from './animation'
import { COMBAT } from './engins'
import { traduire, type Programme } from './glsl'
import { OCTETS } from './octets'
import { UNITE_POSTURES } from './postures'
import moteur from './moteur.ts?raw'

/*
 * La posture s'écrit dans une texture, puis se relit : un nombre rangé d'un côté et repris de l'autre à la mauvaise
 * place ne ferait aucune erreur, seulement un bras de travers. On joue donc les deux versions, et l'on compare où
 * tombe chaque sommet.
 */
const sommet = (s: string) => s.replace(OCTETS, 'vec4 aNor, aCol, aMat;')
const N = Array.from({ length: POSTURES }, (_, i) => i)
/** le traducteur ne connaît pas les colonnes d'une matrice par leur numéro */
const colonnes = (s: string) => s.replace(/(B[DG]\.r\d)\[0\]/g, '($1*vec3(1.,0.,0.))').replace(/(B[DG]\.r\d)\[1\]/g, '($1*vec3(0.,1.,0.))')
const refait = traduire(`${sommet(DEPLACEMENT)}
vec4 ${N.map((i) => `w${i}`).join()};
void ranger(){ animer(phase()); BD=lesBras(1.); BG=lesBras(-1.); ${ECRIT.map((e, i) => `w${i}=${colonnes(e)};`).join(' ')} }`)
const relu = traduire(sommet(DEPLACEMENT_LU).replace(LIGNE, `
vec4 ${N.map((i) => `w${i}`).join()};
vec4 posture(int i){ return ${N.map((i) => `i==${i}?w${i}:`).join('')}vec4(0.); }
`))

const GESTES: [string, number, number, number][] = [
  ['debout', 0, 0, 0], ['au pas', 0.5, 0, 0], ['en course', 1.3, 0, 0], ['en paix', 0, 14.4 + 6, enPaix(0.7, 0.4)],
  ...N.slice(0, 19).map((k): [string, number, number, number] => [`ouvrage ${k}`, k === 16 ? 0.5 : 0, 20.37 + k, enPaix(0.8, -0.3)]),
  ...Object.entries(COMBAT).flatMap(([n, k]): [string, number, number, number][] => [[n, k === COMBAT.GARDE ? 0.7 : 0, k + 0.31, enArmes(0.5, 2, false, 2)], [`${n}, à la lame`, 0, k + 0.55, enArmes(-0.3, 1, true, 0, true)]]),
  ...N.slice(0, 8).map((v): [string, number, number, number] => [`chute ${v}`, 0.1, 8.3, enChute(v, 0.6, v % 2 === 1)]),
]

describe('la posture écrite puis relue', () => {
  it('tient dans la ligne', () => expect(ECRIT).toHaveLength(POSTURES))

  // un homme sans nom, puis quelqu'un : son identité est au-dessus du vert, voir individus.ts
  it.each([0, 173].flatMap((qui) => GESTES.map((g) => [qui, ...g] as const)))('%i, %s : chaque sommet tombe au même endroit', (qui, _, marche, geste, chute) => {
    const poser = (P: Programme) => {
      P.ecrire('uT', 7.31); P.ecrire('uMod', [1, 9e9, 0.3, 0]); P.ecrire('uTraine', [0, 0, 0, 0]); P.ecrire('uChef', [1e6, 1e6])
      P.ecrire('iPos', [3, 0.2, -4, 0.8]); P.ecrire('iCol', [16.24, 0.32 + 4 * qui, 0.5, 1]); P.ecrire('iAnim', [0.9, marche, geste, chute]); P.ecrire('aNor', [0.6, 0.64, 0.48, 0]); P.ecrire('aCol', [0.5, 0.5, 0.5, 0]); P.ecrire('aUv', [0.2, 0.3])
    }
    poser(refait); poser(relu)
    refait.appeler('ranger')
    for (const i of N) relu.ecrire(`w${i}`, refait.lire(`w${i}`))
    // tous les os d'un corps et de ce qu'il porte : la main, le coude, le genou, l'étoffe, la lance, l'arc, l'outil ; les 16 du rouge font paraître l'emblème et le cimier
    for (let os = 3; os < 38; os++)
      for (const p of [[0.2, 0.6, 0.05], [-0.13, 0.95, -0.04], [0.08, 0.3, 0.02]]) {
        const [a, b] = [refait, relu].map((P) => { P.ecrire('aPos', p); P.ecrire('aMat', [1, os, 0, 0]); return P.appeler('placer', [0, 0, 0], [0, 0, 0]).slice(1).flat() as number[] })
        a.forEach((v, k) => expect(Math.abs(v - b[k]), `os ${os}, nombre ${k}`).toBeLessThan(1e-6))
      }
  })

  it('personne d’autre ne prend son unité de texture', () => {
    expect(moteur).not.toMatch(new RegExp(`lier\\(${UNITE_POSTURES}\\b|TEXTURE${UNITE_POSTURES}\\b`))
  })
})
