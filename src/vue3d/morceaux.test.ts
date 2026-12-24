import { describe, expect, it } from 'vitest'
import { batir } from './cite'
import { PAS, type Maillage } from './maillage'
import { orienterBois } from './maillage'
import { type Boite, type Decoupe, decouper, frole, recoller } from './morceaux'
import moteur from './moteur.ts?raw'
import * as SHADERS from './shaders'

function etendue(m: Maillage): Boite {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, m.n * 8)
  const b: Boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < m.n; i++)
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], f[i * 8 + k])
      b[k + 3] = Math.max(b[k + 3], f[i * 8 + k])
    }
  return b
}
/** les triangles d'une liste, sans ordre, chacun réduit à un nombre */
const signer = (l: ArrayLike<number>) => {
  const s: string[] = []
  for (let i = 0; i < l.length; i += 3) s.push(`${l[i]}/${l[i + 1]}/${l[i + 2]}`)
  return s.sort()
}
const plage = (d: Decoupe, g: number, c: number, k: number) => [d.base[g][c][k], d.base[g][c][k + 1]]

describe('un modèle en morceaux', () => {
  const { m } = batir('agora', 1)
  orienterBois(m)
  const boite = etendue(m)
  const d = decouper(m.tampon(), m.idx, m.idx.length, boite, m.bornes?.[2] === m.idx.length ? m.bornes : undefined, 'maisons', true)

  it('ne perd ni ne double aucun triangle', () => {
    expect(d.idx.length).toBe(m.idx.length)
    expect(signer(d.idx)).toEqual(signer(m.idx))
  })
  it('retrouve plusieurs corps, et leurs plages se partagent toute la liste', () => {
    expect(d.boites.length).toBeGreaterThan(3)
    const l: number[] = []
    for (let g = 0; g < 2; g++) for (let c = 0; c < 4; c++) for (let k = 0; k < d.boites.length; k++) l.push(...plage(d, g, c, k))
    expect(recoller(l)).toEqual([0, m.idx.length])
  })
  it('chaque morceau tient dans sa boîte', () => {
    const o = m.tampon()
    const f = new Float32Array(o.buffer, o.byteOffset, m.n * 8)
    let dehors = 0
    for (let g = 0; g < 2; g++) for (let c = 0; c < 4; c++) for (let k = 0; k < d.boites.length; k++) {
      const [a, z] = plage(d, g, c, k)
      for (let i = a; i < z; i++) for (let q = 0; q < 3; q++) {
        const v = f[d.idx[i] * 8 + q]
        if (v < d.boites[k][q] - 1e-4 || v > d.boites[k][q + 3] + 1e-4) dehors++
      }
    }
    expect(dehors).toBe(0)
  })
  it('le plein ne contient rien de ce que son programme ne sait pas peindre', () => {
    const o = m.tampon()
    const [de, fin] = [d.base[0][0][0], d.base[0][3][d.boites.length]]
    const vues = new Set<number>()
    for (let i = de; i < fin; i++) vues.add(o[d.idx[i] * PAS + 28])
    // ce que FS_SOLIDE laisse de côté : tout ce qui peut trouer un pixel, et le pavé, qui a son programme
    for (const mat of [7, 10, 15, 16, 17, 18]) expect(vues.has(mat), `matière ${mat}`).toBe(false)
    for (const mat of vues) expect(SHADERS.MATS_SOLIDE, `matière ${mat}`).toContain(mat)
  })

  it('le programme des pleins ne troue jamais un pixel : une seule fois suffirait à tout ralentir', () => {
    const actif = (src: string) => {
      // on déroule les « #ifdef SOLIDE » comme le ferait le pilote
      const pile: boolean[] = []
      const l: string[] = []
      for (const r of src.split('\n')) {
        const t = r.trim()
        if (/^#ifdef SOLIDE/.test(t)) pile.push(true)
        else if (/^#ifndef SOLIDE/.test(t)) pile.push(false)
        else if (/^#if/.test(t)) pile.push(true)
        else if (/^#else/.test(t)) pile.push(!pile.pop())
        else if (/^#endif/.test(t)) pile.pop()
        else if (pile.every(Boolean)) l.push(r.replace(/\/\/.*/, ''))
      }
      return l.join('\n')
    }
    expect(actif(SHADERS.FS_SOLIDE)).not.toMatch(/\bdiscard\b|gl_FragDepth/)
    expect(SHADERS.FS_RIEN).not.toMatch(/\bdiscard\b/)
    expect(moteur).toContain("P('solide', S.VS_SCENE, S.FS_SOLIDE)")
  })
})

describe('un programme ne garde que les questions qui se posent à lui', () => {
  const questions = (src: string, nom: string) => new Set([...src.matchAll(new RegExp(`${nom}[=!]=(\\d+)`, 'g'))].map((m) => +m[1]))
  it('les murs ne savent rien des feuilles ni des pavés, l’arbre rien de la pierre', () => {
    for (const n of questions(SHADERS.FS_SOLIDE, 'vMat')) expect(SHADERS.MATS_SOLIDE).toContain(n)
    expect([...questions(SHADERS.FS_ARBRE, 'vMat')].filter((n) => n !== 7 && n !== 5)).toEqual([])
  })
  it('le pavé n’en a plus aucune : sa matière est écrite dans le texte', () => {
    expect(SHADERS.FS_PAVE).toContain('const int vMat=17;')
    expect(SHADERS.FS_PAVE).toContain('const int vFil=0;')
    expect(SHADERS.FS_PAVE).not.toMatch(/flat in int v(Mat|Fil);/)
  })
  it('le programme général, lui, les garde toutes', () => {
    for (const n of [1, 5, 7, 10, 15, 17]) expect(questions(SHADERS.FS_SCENE, 'vMat').has(n), `matière ${n}`).toBe(true)
  })
})

describe('la cloche des halos', () => {
  it('garde la lumière, et deux petites en valent une grande', () => {
    const plein = (n: number) => SHADERS.cloche(n).reduce((s, [e, p]) => s + (e ? 2 * p : p), 0)
    for (const n of [1, 2, 3]) expect(plein(n)).toBeCloseTo(0.9996 ** n, 3)
    // l'étalement d'une cloche : il s'ajoute d'un passage au suivant ; lue entre deux points, elle en perd un rien
    const large = (n: number) => SHADERS.cloche(n).reduce((s, [e, p]) => s + 2 * p * e * e, 0)
    expect(large(3) / large(1)).toBeGreaterThan(2.9)
    expect(large(3) / large(1)).toBeLessThan(3.1)
  })
})

describe('les plages et les boîtes', () => {
  it('deux plages voisines ne font qu’un dessin, les vides disparaissent', () => {
    expect(recoller([30, 60, 0, 30, 90, 90, 120, 150])).toEqual([0, 60, 120, 150])
    expect(recoller([5, 5])).toEqual([])
    expect(recoller([])).toEqual([])
  })
  it('on sait ce qui se dresse entre l’œil et le chef', () => {
    const b: Boite = [-1, 0, -1, 1, 3, 1]
    expect(frole(b, [-5, 1, 0], [5, 1, 0], 0.2)).toBe(true)
    expect(frole(b, [-5, 1, 0], [-2, 1, 0], 0.2)).toBe(false)
    expect(frole(b, [-5, 1, 1.3], [5, 1, 1.3], 0.2)).toBe(false)
    expect(frole(b, [-5, 1, 1.3], [5, 1, 1.3], 0.5)).toBe(true)
  })
})
