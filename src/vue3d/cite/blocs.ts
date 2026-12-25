import { PAS } from '../codes'
import type { Maillage } from '../maillage'

/*
 * LES BLOCS. Un mur qui s'écroule se brise, il ne s'étire pas comme une bâche. L'état d'avant la ruine est
 * donc taillé d'avance en blocs : chaque sommet sait le sien, et le shader (POSER_FIXE) fait tomber,
 * basculer et tourner chaque bloc d'une seule pièce. L'octet des os porte ce numéro : un mur n'a pas d'os,
 * et un maillage apprêté reste un bâtiment pour le moteur.
 *
 * 64 + secteur × 12 + étage × 2 + (1 s'il est au cœur de l'ouvrage)
 */
export const PREMIER = 64
export const SECTEURS = 16
export const ETAGES = 6
export const ETAGE = 1.6
/** au cœur : en deçà de cette part de la demi-largeur */
export const COEUR = 0.55
/** une arête plus longue se coupe en deux : c'est ce qui fait des cassures, et non des tranches */
const ARETE = 1.25

const hasard = (x: number, y: number, z: number): number => {
  const h = Math.sin(Math.floor(x) * 12.9898 + Math.floor(y) * 78.233 + Math.floor(z) * 37.719) * 43758.5453
  return h - Math.floor(h)
}

const etendre = (o: Uint8Array, n: number): [Uint32Array, Float32Array, Uint8Array, Int8Array] => {
  const d = new ArrayBuffer(n * PAS)
  new Uint8Array(d).set(o)
  return [new Uint32Array(d), new Float32Array(d), new Uint8Array(d), new Int8Array(d)]
}

/** taille `m` en blocs, sur place ; il doit l'être avant `appreter` */
export function* concasser(m: Maillage): Generator<void, void> {
  // on travaille sur une copie qui grandit, et l'on rend les sommets neufs à la fin
  let n = m.n
  let [w, f, b, s] = etendre(m.tampon(), n * 2)
  const copier = (i: number): number => {
    if ((n + 1) * 8 > w.length) [w, f, b, s] = etendre(b, n * 2)
    w.copyWithin(n * 8, i * 8, i * 8 + 8)
    return n++
  }
  const boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) {
    const v = f[i * 8 + k]
    boite[k] = Math.min(boite[k], v)
    boite[k + 3] = Math.max(boite[k + 3], v)
  }
  yield
  // les mêmes repères que `pietiner`, dans le moteur
  const [cx, bas, cz, large] = [(boite[0] + boite[3]) / 2, Math.max(0, boite[1]), (boite[2] + boite[5]) / 2, Math.max(boite[3] - boite[0], boite[5] - boite[2]) / 2]
  const long = (a: number, b: number) => Math.hypot(f[a * 8] - f[b * 8], f[a * 8 + 1] - f[b * 8 + 1], f[a * 8 + 2] - f[b * 8 + 2])
  const milieux = new Map<number, number>()
  const milieu = (i: number, j: number): number => {
    const cle = Math.min(i, j) * 0x4000000 + Math.max(i, j)
    let c = milieux.get(cle)
    if (c !== undefined) return c
    c = copier(i)
    for (const k of [0, 1, 2, 5, 6]) f[c * 8 + k] = (f[i * 8 + k] + f[j * 8 + k]) / 2
    for (let k = 12; k < 15; k++) s[c * PAS + k] = Math.round((s[i * PAS + k] + s[j * PAS + k]) / 2)
    // ni bord ni coin : le milieu d'une face
    b[c * PAS + 15] &= 0xf0
    for (let k = 16; k < 20; k++) b[c * PAS + k] = (b[i * PAS + k] + b[j * PAS + k]) >> 1
    milieux.set(cle, c)
    return c
  }
  // chaque arête trop longue se coupe en son milieu, des deux côtés pareillement : pas de fente entre voisins
  const idx: number[] = []
  const pile: number[] = []
  for (let t = 0; t < m.idx.length; t += 3) {
    if (t % 4500 === 0) yield
    pile.push(m.idx[t], m.idx[t + 1], m.idx[t + 2])
    while (pile.length) {
      const [k, j, i] = [pile.pop()!, pile.pop()!, pile.pop()!]
      const [ij, jk, ki] = [long(i, j), long(j, k), long(k, i)]
      const max = Math.max(ij, jk, ki)
      // écrit ainsi, une cote qui ne serait pas un nombre s'arrête là au lieu de se couper sans fin
      if (!(max > ARETE)) idx.push(i, j, k)
      else if (max === ij) {
        const d = milieu(i, j)
        pile.push(i, d, k, d, j, k)
      } else if (max === jk) {
        const d = milieu(j, k)
        pile.push(j, d, i, d, k, i)
      } else {
        const d = milieu(k, i)
        pile.push(k, d, j, d, i, j)
      }
    }
  }
  // à chaque triangle son bloc ; un sommet que deux blocs se partagent se dédouble
  const pris = new Uint8Array(n)
  const jumeaux = new Map<number, number>()
  for (let t = 0; t < idx.length; t += 3) {
    const g = [0, 1, 2].map((k) => (f[idx[t] * 8 + k] + f[idx[t + 1] * 8 + k] + f[idx[t + 2] * 8 + k]) / 3)
    const [x, y, z] = [g[0] - cx, g[1] - bas, g[2] - cz]
    // des cassures de travers, pas des parts de gâteau
    const [e1, e2] = [hasard(g[0] * 1.7, g[1] * 1.7, g[2] * 1.7) - 0.5, hasard(g[2] * 1.3 + 9, g[0] * 1.3, g[1] * 1.3) - 0.5]
    const q = Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * SECTEURS + e1 * 0.7) % SECTEURS
    const h = Math.min(ETAGES - 1, Math.max(0, Math.floor(y / ETAGE + e2 * 0.7)))
    const bloc = PREMIER + q * ETAGES * 2 + h * 2 + (Math.hypot(x, z) < large * COEUR ? 1 : 0)
    for (let k = t; k < t + 3; k++) {
      const i = idx[k]
      if (!pris[i]) {
        pris[i] = bloc
        b[i * PAS + 29] = bloc
      } else if (pris[i] !== bloc) {
        const cle = i * 256 + bloc
        let j = jumeaux.get(cle)
        if (j === undefined) {
          j = copier(i)
          b[j * PAS + 29] = bloc
          jumeaux.set(cle, j)
        }
        idx[k] = j
      }
    }
    if (t % 4500 === 0) yield
  }
  const o = m.tampon()
  for (let i = 0; i < m.n; i++) o[i * PAS + 29] = pris[i]
  for (let i = m.n; i < n; i++) m.reprendre(w, i)
  m.idx = idx
}
