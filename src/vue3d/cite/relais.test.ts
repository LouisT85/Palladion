import { expect, it } from 'vitest'
import { batir } from '../cite'
import { Maillage, orienterBois, PAS } from '../maillage'
import { decouper, maniere } from '../morceaux'
import { livrer, ouvrir } from './relais'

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
