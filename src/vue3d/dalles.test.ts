import { describe, expect, it } from 'vitest'
import { daller, passages, type Carreau } from './rues'
import { ROUTES, voirie } from './terrain'
import type { Point } from './voirie'

const niveaux = (n: number) => ({ agora: n, maisons: n, temple: n, ferme: n, scierie: n, mine: n, caserne: n, forge: n, port: n, remparts: n }) as never

function empreinte(l: Carreau[]): string {
  let h = 5381
  const poids = l.reduce((s, c) => s + c.pres.idx.length + c.loin.idx.length, 0)
  for (const c of l) for (const m of [c.pres, c.loin]) for (const o of m.tampon()) h = (Math.imul(h, 33) ^ o) >>> 0
  return `${l.length}/${poids}/${h}`
}

/*
 * Poser d'un trait les dalles d'une agora qui s'achève arrêtait l'image soixante-dix
 * millisecondes sur un téléphone. On les pose par poignées ; pas une ne doit avoir bougé.
 */
describe('le dallage des places', () => {
  it.each([[1, '0/0/5381'], [2, '9/80424/2868533724'], [3, '18/458526/547599112'], [4, '18/408126/2449933356']])('au rang %i : les mêmes pierres, par poignées', (n, attendu) => {
    const v = voirie(niveaux(n))
    const g = daller(v, (p) => n >= 4 && p.every(([x, z]) => Math.hypot(x + 1, z - 1.6) < 2.1), passages(v, ROUTES as Point[][]))
    let pauses = 0
    let q = g.next()
    for (; !q.done; q = g.next()) pauses++
    expect(empreinte(q.value)).toBe(attendu)
    expect(pauses).toBeGreaterThanOrEqual(n < 2 ? 0 : 15)
  })
})
