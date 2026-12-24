import { expect, it, vi } from 'vitest'
import { batir, batirRemparts } from '../cite'
import { Maillage, orienterBois, PAS } from '../maillage'
import { decouper, maniere, PIEUX, pieu } from '../morceaux'
import { echafauder, plantes } from './chantier'
import { colis, echafauderRemparts, entamer, executer, livrer, ouvrir, poursuivre, remparer, retrancher } from './relais'

/** deux listes de nombres, d'où qu'elles viennent : une copie n'a pas le même type que l'original */
const pareil = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => a.length === b.length && Array.prototype.every.call(a, (v, i) => v === b[i])

/** l'apprenti envoie le modèle déjà rangé : il doit l'être comme on l'aurait rangé ici */
it.each([['forge', 3], ['maisons', 2], ['temple', 4], ['port', 3]] as const)('%s au niveau %s arrive rangé, triangle pour triangle', (b, n) => {
  // ce que `postMessage` fait au colis : une copie, sans fonctions
  const g = ouvrir(b, n, structuredClone(livrer(b, n, 'ete')))
  let r = g.next()
  while (!r.done) r = g.next()
  const recu = r.value.decor.m
  const m: Maillage = batir(b, n, 'ete').m
  orienterBois(m)
  const { boite, idx, d } = recu.appret!
  expect(recu.oriente).toBe(true)
  expect(pareil(recu.tampon(), m.tampon())).toBe(true)
  expect(pareil(idx, m.idx)).toBe(true)
  const ici = decouper(m.tampon(), m.idx, m.idx.length, boite, m.bornes?.[2] === m.idx.length ? m.bornes : undefined, maniere(boite, m.idx.length, 'bati'), true)
  expect(d!.boites).toEqual(ici.boites)
  expect(pareil(d!.idx, ici.idx)).toBe(true)
  for (const g of [0, 1]) ici.base[g].forEach((c, k) => expect(pareil(d!.base[g][k], c)).toBe(true))
  const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * (PAS / 4))
  for (let i = 0; i < m.n; i += 97) expect(d!.ou(f[i * 8], f[i * 8 + 2])).toBe(ici.ou(f[i * 8], f[i * 8 + 2]))
})

it('un pan de l’enceinte se bâtit sur l’autre fil, le même qu’ici ; et l’apprenti reste un moment', () => {
  vi.useFakeTimers()
  let [venus, partis] = [0, 0]
  vi.stubGlobal('Worker', class {
    onmessage: (e: { data: unknown }) => void = () => {}
    constructor() { venus++ }
    postMessage([cle, o]: [number, Parameters<typeof executer>[0]]) { this.onmessage({ data: structuredClone([cle, executer(o)]) }) }
    terminate() { partis++ }
  })
  const o = [3, 3, 2, [1.6], [[1.6, 0.75, 0.5]] as [number, number, number][], {}] as const
  const commander = async () => {
    const g = retrancher(false, o[0], o[1], o[2], [...o[3]], [...o[4]], o[5])
    let r = g.next()
    let attentes = 0
    for (; !r.done; r = g.next()) if (r.value === 'attend' && ++attentes) await Promise.resolve()
    expect(attentes).toBeGreaterThan(0)
    return r.value
  }
  const suite = async () => {
    const la = await commander()
    const ici = finir(retrancher(true, o[0], o[1], o[2], [...o[3]], [...o[4]], o[5]))
    orienterBois(ici.m)
    expect(pareil(la.m.tampon(), ici.m.tampon())).toBe(true)
    expect(pareil(la.m.appret!.idx, ici.m.appret!.idx)).toBe(true)
    expect(la.m.appret!.d!.idx.length).toBe(ici.m.appret!.idx.length)
    expect([la.feux, la.fumees]).toEqual([ici.feux, ici.fumees])
    // un second pan dans la foulée : le même apprenti ; douze secondes sans rien, et il s'en va
    await commander()
    expect([venus, partis]).toEqual([1, 0])
    vi.advanceTimersByTime(13000)
    expect(partis).toBe(1)
  }
  return suite().finally(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})

const finir = <T>(g: Generator<unknown, T>): T => {
  let r = g.next()
  while (!r.done) r = g.next()
  return r.value
}
const triangles = (m: Maillage, idx: ArrayLike<number>) => {
  const o = m.tampon()
  const l: string[] = []
  for (let i = 0; i < idx.length; i += 3) l.push([0, 1, 2].map((s) => o.slice(idx[i + s] * PAS, idx[i + s] * PAS + 12).join()).join('|'))
  return l.sort()
}

it('la palissade arrive entière, rangée du premier pieu planté au dernier', () => {
  const { d, idx } = entamer('remparts', 1, 'ete', 0.2)
  const m = batirRemparts(1, 0, []).m
  expect(d!.pieux).toBe(true)
  expect(d!.boites).toHaveLength(PIEUX)
  expect(triangles(m, d!.idx)).toEqual(triangles(m, idx))
  const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * (PAS / 4))
  // au sein d'un même rang de dessin, les étapes se suivent : en montrer un nombre donné, c'est couper la liste
  for (const base of d!.base)
    for (const c of base)
      for (let k = 1; k < c.length; k++) expect(c[k]).toBeGreaterThanOrEqual(c[k - 1])
  // les deux premières étapes encadrent la porte, la dernière est à l'opposé
  expect(pieu(10, 0.1)).toBe(0)
  expect(pieu(10, -0.1)).toBe(0)
  expect(pieu(-10, 0.1)).toBe(PIEUX - 1)
  expect(new Set(Array.from({ length: m.n }, (_, i) => pieu(f[i * 8], f[i * 8 + 2]))).size).toBe(PIEUX)
})
it('le chantier plante un pieu de plus à la fois, et les a tous plantés à la fin', () => {
  let avant = 0
  for (let p = 0; p <= 1; p += 1 / 240) {
    const n = plantes(p)
    expect(n - avant).toBeGreaterThanOrEqual(0)
    expect(n - avant).toBeLessThanOrEqual(1)
    avant = n
  }
  expect(plantes(0)).toBe(1)
  expect(plantes(1)).toBe(PIEUX)
})
it('sans apprenti, on fait soi-même le même ouvrage', () => {
  const place = finir(remparer(3, [1], true, [[0.4, 0.2, 0.6]]))
  const { m, feux } = batirRemparts(3, 0, [1], true, [[0.4, 0.2, 0.6]])
  orienterBois(m)
  expect(pareil(place.m.tampon(), m.tampon())).toBe(true)
  expect(place.feux).toEqual(feux)
  const bois = finir(echafauderRemparts(2))
  const ici = echafauder('remparts', 2)
  expect(bois.idx.length).toBe(ici.idx.length)
  expect(finir(poursuivre('forge', 2, 'ete', 0.3, true)).idx.length).toBeGreaterThan(0)
})
it('chaque réponse donne ses tableaux à passer d’un fil à l’autre', () => {
  expect(colis(executer(['plan', 'forge', 2, 'ete']))).toHaveLength(2)
  expect(colis(executer(['muraille', 2, [], false, []]))).toHaveLength(1)
  const c = colis(executer(['ouvrage', 'forge', 2, 'ete', 0.9]))
  expect(c).toHaveLength(1)
  expect(c[0].data.byteLength).toBe(c[0].n * PAS)
})
