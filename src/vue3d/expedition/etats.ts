import type { VillageCible } from '../../game/expeditions'
import { concasser } from '../cite/blocs'
import { Atelier, cos, PI, sin } from '../cite/commun'
import { abimer, appreter, aussitot, relever, RUINE, type Abime, type Assiette, type Palier, type Releve } from '../cite/degats'
import { SUIE } from '../cite/decombres'
import { de } from '../cite/macon'
import { emballer, type Colis } from '../cite/relais'
import { MAT, Maillage, PAS } from '../maillage'
import type { V3 } from '../maths'
import { bourgDe, type Piece } from './decor'
import * as S from './site'

/*
 * LES ÉTATS D'UN OUVRAGE. On le frappe, il se défait : enduit et tuiles d'abord, puis une
 * brèche et le feu, la charpente à nu, enfin la ruine. C'est la casse de la cité, la même,
 * appliquée à ce que l'on vient abattre. Tout est taillé d'avance, pendant la marche.
 */
export type Etat = Pick<Abime, 'm' | 'feux' | 'fumees' | 'foyers' | 'impacts'>
/** ce qu'on demande à l'ouvrier, et ce qu'il rend, état après état */
export interface Commande {
  village: string
  piece: string
  fronts?: Assiette['fronts']
}
export interface EtatPlie {
  piece: string
  n: Palier
  e: Omit<Etat, 'm'> & { m: Colis }
}
/** rien que ce qui se montre : les décombres seuls, qui servent à tailler la suite, portent un tirage au sort, et une fonction ne passe pas d'un fil à l'autre */
export const plier = (piece: string, n: Palier, { m, feux, fumees, foyers, impacts }: Etat): EtatPlie => ({ piece, n, e: { m: emballer(m, true), feux, fumees, foyers, impacts } })
/** une ruine modelée à la main dit mieux certaines choses qu'un tas : la toile couchée sur ses perches, un mât rompu */
const A_LA_MAIN = /^(tente|butin|enclos|amphores|balance|puits|ratelier|feu|etendard|tour-guet)/
/** ni mur ni toit : des jarres, des sacs, un râtelier, un mât. Cela ne se ronge pas : cela se renverse */
const MENU = /^(butin|enclos|amphores|balance|ratelier|feu|etendard)/
/** 1 : peaux, pieux et chaume, qui laissent de la cendre ; 2 : torchis et bois ; 3 : de la pierre */
const DUR = /^(donjon|temple|corps|tour-[oe]|grande-maison|maison|entrepot|greniers|puits)/
export const solidite = (id: string): number => (/^(tente|baraque|tour-guet|etendard)|hutte/.test(id) || MENU.test(id) ? 1 : DUR.test(id) ? 3 : 2)
/** celui-là brûle bien : il y a de la paille, de la toile ou du bois */
export const brule = (id: string): number => (/^(tente|hutte|grande-hutte|baraque|tour-guet|enclos)/.test(id) ? 1 : MENU.test(id) ? 0.45 : /^(donjon|tour|puits|etendard)/.test(id) ? 0.4 : 0.7)

export function modeler(p: Piece, ruine: boolean): Atelier {
  const a = new Atelier(new Maillage(p.id.length * 7 + p.id.charCodeAt(0) + (ruine ? 50 : 0)))
  ;(ruine ? p.ruine : p.debout)(a)
  return a
}

/** les chevrons d'un toit rond, de l'égout au faîte */
function rayons(p: Piece): [V3, V3][] {
  if (!/hutte$|^hutte/.test(p.id)) return []
  const [r, h] = p.id === 'grande-hutte' ? [3.2, 2.3] : p.id === 'hutte-o' ? [2.1, 1.8] : [2, 1.75]
  return Array.from({ length: 14 }, (_, i): [V3, V3] => {
    const a = (i / 14) * 2 * PI
    return [[p.x + sin(a) * (r + 0.34), h - 0.4, p.z + cos(a) * (r + 0.34)], [p.x + sin(a) * 0.1, h - 0.34 + r * 1.15, p.z + cos(a) * 0.1]]
  })
}
/** à ce palier, combien l'enseigne penche ; elle s'abat au dernier */
const PENCHE = [0, 0.05, 0.16, 0.34]
/**
 * Le menu : chaque objet tient, puis on le bouscule, et il gît. Une jarre et ses anses, une caisse et ses
 * ferrures vont ensemble ; une perche qui n'a plus ses poteaux est à terre.
 */
function renverser(r: Releve<string>, n: Palier): Maillage {
  const { m, corps } = r
  const B = corps.boite
  const [x0, z0] = [r.lieu.x, r.lieu.z]
  const milieu = (c: number, k: number) => (B[c * 6 + k] + B[c * 6 + 3 + k]) / 2
  const taille = (c: number) => Math.hypot(B[c * 6 + 3] - B[c * 6], B[c * 6 + 4] - B[c * 6 + 1], B[c * 6 + 5] - B[c * 6 + 2])
  // à qui tient chaque morceau : au plus petit objet plus gros que lui qui le contient
  const chef = Array.from({ length: corps.n }, (_, c) => {
    let [mieux, t] = [c, 1.7]
    for (let q = 0; q < corps.n; q++) {
      const s = taille(q)
      if (q === c || s >= t || s < taille(c) * 1.25) continue
      if ([0, 1, 2].every((k) => milieu(c, k) > B[q * 6 + k] - 0.08 && milieu(c, k) < B[q * 6 + 3 + k] + 0.08)) [mieux, t] = [q, s]
    }
    return mieux
  })
  const tete = (c: number): number => (chef[c] === c ? c : tete(chef[c]))
  const mat = r.id === 'etendard'
  // quand chacun tombe : à son heure, ou dès que plus rien ne le porte
  const heure = Array.from({ length: corps.n }, (_, c) => {
    const h = B[c * 6 + 4] - B[c * 6 + 1]
    const large = Math.max(B[c * 6 + 3] - B[c * 6], B[c * 6 + 5] - B[c * 6 + 2])
    return large > 2.6 && h < 0.5 && B[c * 6 + 1] < r.base + 0.2 ? 9 : de(c, 21) * 3 + 0.6
  })
  for (const c of heure.map((_, c) => c).sort((a, b) => B[a * 6 + 1] - B[b * 6 + 1])) {
    if (chef[c] !== c || B[c * 6 + 1] < r.base + 0.3) continue
    let [porte, pend] = [0, 0]
    for (let q = 0; q < corps.n; q++) {
      if (q === c || chef[q] !== q || B[q * 6 + 4] < B[c * 6 + 1] - 0.1 || ![0, 2].every((k) => B[q * 6 + k] < B[c * 6 + 3 + k] + 0.1 && B[q * 6 + 3 + k] > B[c * 6 + k] - 0.1)) continue
      if (B[q * 6 + 1] < B[c * 6 + 1]) porte = Math.max(porte, heure[q])
      // un plateau de balance tient par en haut
      else if (B[q * 6 + 1] < B[c * 6 + 4] + 0.1) pend = Math.max(pend, heure[q])
    }
    if (porte || pend) heure[c] = Math.min(heure[c], porte || pend)
  }
  const gestes = Array.from({ length: corps.n }, (_, c) => {
    const h = B[c * 6 + 4] - B[c * 6 + 1]
    const large = Math.max(B[c * 6 + 3] - B[c * 6], B[c * 6 + 5] - B[c * 6 + 2])
    // l'enseigne penche tout entière autour de son pied ; son socle ne bouge pas
    if (mat) return corps.mat[c] === MAT.PIERRE ? null : { a: PENCHE[Math.min(3, n)], dx: 0.8, dz: 0.6, x: x0, y: 0.7, z: z0, bas: 0 }
    if (heure[c] > n) return null
    const a = Math.atan2(milieu(c, 2) - z0, milieu(c, 0) - x0) + (de(c, 22) - 0.5) * 2
    // ce qui est haut bascule ; ce qui est plat s'affaisse d'un coin
    return { a: h > large * 0.8 ? 1.35 + de(c, 23) * 0.3 : 0.08 + de(c, 23) * 0.25, dx: cos(a), dz: sin(a), x: milieu(c, 0) + cos(a) * 0.12, y: B[c * 6 + 1], z: milieu(c, 2) + sin(a) * 0.12, bas: 1 }
  })
  const neuf = new Maillage(r.graine)
  const b = m.tampon()
  const w = new Uint32Array(b.buffer, b.byteOffset, m.n * 8)
  for (let i = 0; i < m.n; i++) neuf.reprendre(w, i)
  const o = neuf.tampon()
  const [f, s] = [new Float32Array(o.buffer, o.byteOffset, neuf.n * 8), new Int8Array(o.buffer, o.byteOffset, neuf.n * PAS)]
  const bas = new Float32Array(corps.n).fill(1e9)
  for (let i = 0; i < m.n; i++) {
    const g = gestes[tete(r.de[i])]
    if (!g) continue
    tourner(f, s, i, g.x, g.y, g.z, cos(g.a), sin(g.a), g.dx, g.dz)
    bas[tete(r.de[i])] = Math.min(bas[tete(r.de[i])], f[i * 8 + 1])
  }
  const noir = [0, 0, 0.25, 0.55, 0.7][n]
  for (let i = 0; i < m.n; i++) {
    const c = tete(r.de[i])
    const g = gestes[c]
    if (g?.bas) f[i * 8 + 1] -= bas[c] - r.base + 0.02
    if (mat && !g) continue
    const q = noir * (0.4 + de(c, 24) * 0.6)
    for (let k = 0; k < 3; k++) o[i * PAS + 16 + k] += (SUIE[k] - o[i * PAS + 16 + k]) * q
  }
  neuf.idx = []
  for (let t = 0; t < m.idx.length; t += 3) {
    const c = r.de[m.idx[t]]
    // l'enseigne brûle par le bas ; un feu renversé s'éteint ; à la fin on emporte ce qui vaut quelque chose
    const y = (f[m.idx[t] * 8 + 1] + f[m.idx[t + 1] * 8 + 1] + f[m.idx[t + 2] * 8 + 1]) / 3
    if (mat && corps.mat[c] === MAT.TISSU ? y < B[c * 6 + 1] + (n * 0.27 + de(t, 25) * 0.12) * (B[c * 6 + 4] - B[c * 6 + 1]) : corps.mat[c] === MAT.FEU ? n > (r.id === 'feu' ? 2 : 0) : n === RUINE && de(tete(c), 26) < 0.45) continue
    neuf.idx.push(m.idx[t], m.idx[t + 1], m.idx[t + 2])
  }
  return neuf
}
/** ce que l'on tire d'une maison avant de la quitter : des jarres couchées, une caisse, des paniers, au bord des gravats */
function repandre(v: VillageCible, pieces: readonly Piece[], p: Piece): Maillage | null {
  if (p.r < 2 || /^(tour|donjon|corps)/.test(p.id)) return null
  const a = new Atelier(new Maillage(p.id.length * 3 + 90))
  const l = assiette(v, pieces, p)
  const porte = Math.atan2(-p.z, 26 - p.x)
  let nb = 0
  for (let i = 0; i < 24 && nb < 6; i++) {
    const [t, d] = [porte + (de(i, 31) - 0.5) * 3.6, p.r + 0.2 + de(i, 32) * 1.1]
    const [x, z] = [p.x + cos(t) * d, p.z + sin(t) * d]
    if (l.gene(x, z, 0.4)) continue
    const y = l.hauteur(x, z)
    const n0 = a.m.n
    if (nb === 2) a.caisse(x, z, 0.5, t, y)
    else if (nb === 5) a.panier(x, z, 1, null, y)
    else a.amphore(x, z, 0.85 + de(i, 33) * 0.4, y)
    basculer(a.m, n0, [x, y + 0.13, z], nb === 2 ? 0.5 : 1.45, cos(t + i), sin(t + i))
    nb++
  }
  return a.m
}
/** couche ce qui vient d'être posé, à partir du sommet `n0`, autour de ce point */
function basculer(m: Maillage, n0: number, [x0, y0, z0]: V3, angle: number, dx: number, dz: number): void {
  const o = m.tampon()
  const [f, s] = [new Float32Array(o.buffer, o.byteOffset, m.n * 8), new Int8Array(o.buffer, o.byteOffset, m.n * PAS)]
  const [c, q] = [cos(angle), sin(angle)]
  for (let i = n0; i < m.n; i++) tourner(f, s, i, x0, y0, z0, c, q, dx, dz)
}
/** fait tourner le sommet `i` et sa normale autour de l'axe couché qui passe par ce point, vers (dx, dz) */
function tourner(f: Float32Array, s: Int8Array, i: number, x0: number, y0: number, z0: number, c: number, q: number, dx: number, dz: number): void {
  const k = i * 8
  const y = f[k + 1] - y0
  const u = (f[k] - x0) * dx + (f[k + 2] - z0) * dz
  const v = u * c + y * q - u
  f[k] += dx * v
  f[k + 1] = y0 + y * c - u * q
  f[k + 2] += dz * v
  const j = i * PAS + 12
  const [nu, ny] = [s[j] * dx + s[j + 2] * dz, s[j + 1]]
  const nv = nu * c + ny * q - nu
  s[j] += dx * nv
  s[j + 1] = ny * c - nu * q
  s[j + 2] += dz * nv
}
/** ajoute à un maillage ce qu'un autre contient */
function joindre(m: Maillage, e: Maillage): void {
  if (!e.n) return
  const b = e.tampon()
  const w = new Uint32Array(b.buffer, b.byteOffset, e.n * 8)
  const d = m.n
  for (let i = 0; i < e.n; i++) m.reprendre(w, i)
  for (const i of e.idx) m.idx.push(i + d)
}

/** le feu gagne la paille, la toile et les chevrons : il court au bord des trous, et monte. Rend tous les foyers, ceux du pied d'abord */
function gagner(e: Abime, p: Piece, n: Palier): Etat['foyers'] {
  const l = e.foyers.slice(0, n === 2 ? 1 : 3)
  const o = e.m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, e.m.n * (PAS / 4))
  const paille: V3[] = []
  const bois: V3[] = []
  // par la liste des triangles : un sommet qui ne sert plus à aucun flamberait dans le vide
  for (let t = 0; t < e.m.idx.length; t += 4) {
    const i = e.m.idx[t]
    const k = i * PAS
    const mat = o[k + 28]
    if (mat !== MAT.CHAUME && mat !== MAT.TISSU && mat !== MAT.BOIS) continue
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    // de la suie, au-dessus de la tête, au bord d'une plaie
    if (y < Math.max(1, p.h * 0.3) || o[k + 16] + o[k + 17] + o[k + 18] > 200) continue
    if (e.impacts.some((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z) < q[3] * 1.25 + 0.2)) (mat === MAT.BOIS ? bois : paille).push([x, y, z])
  }
  // une perche nue ne flambe pas à sa pointe tant qu'il reste de la toile ou du chaume
  const c = paille.length ? paille : bois
  for (let i = 0; i < (n === 2 ? 2 : 4); i++) {
    let [mieux, d]: [V3 | null, number] = [null, 0.8]
    for (const q of c) {
      const u = l.reduce((m, h) => Math.min(m, Math.hypot(h[0] - q[0], h[1] - q[1], h[2] - q[2])), 9)
      if (u > d) [mieux, d] = [q, u]
    }
    if (!mieux) break
    l.push([mieux[0], mieux[1] - 0.12, mieux[2], n === 2 ? 0.7 : 1.05 + de(i, 31) * 0.5])
  }
  return l
}

/** le sol, les voisins et ceux qui vont frapper */
export function assiette(v: VillageCible, pieces: readonly Piece[], p: Piece, fronts?: Assiette['fronts']): Assiette {
  const autres = pieces.filter((q) => q !== p)
  const porte = Math.atan2(-p.z, 26 - p.x)
  return {
    x: p.x,
    z: p.z,
    lacet: p.lacet,
    hauteur: (x, z) => S.hauteur(v.terrain, x, z, v.mur >= 3),
    // la route qui vient de la porte, et le pied des voisins
    gene: (x, z, e) => (x > 6 && Math.abs(z) < 1.3 + e) || autres.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 0.8 + e),
    // à défaut de mieux, on vient de la porte et l'on fait le tour
    fronts: fronts?.length ? fronts : [0, 1.2, -1.2, 2.4, -2.4, 3.1].map((a) => [p.x + cos(porte + a) * (p.r + 0.6), p.z + sin(porte + a) * (p.r + 0.6)]),
    plaies: p.r < 1.7 ? 4 : 7,
    chevrons: rayons(p),
  }
}

/** les quatre états qui suivent « debout », dans l'ordre où on les verra ; on passe par `rendre` pour qu'un état prêt serve sans attendre les autres */
export function* delabrer(v: VillageCible, pieces: readonly Piece[], p: Piece, debout: Atelier, rendre: (n: Palier, e: Etat) => void, fronts?: Assiette['fronts']): Generator<void, void> {
  const main = A_LA_MAIN.test(p.id)
  let depart = debout
  if (p.quitte) p.quitte((depart = new Atelier(new Maillage(5))))
  const r = yield* relever(p.id, depart, solidite(p.id), assiette(v, pieces, p, fronts))
  const menu = MENU.test(p.id)
  /** ce qui gît déjà au pied, que la ruine garde à la même place */
  let tas: Maillage | null = null
  for (const n of [1, 2, 3, ...(main ? [] : [RUINE])] as Palier[]) {
    if (menu) {
      const m = renverser(r, n)
      if (n === 3) yield* concasser(m)
      yield* appreter(m)
      const [x, z] = [p.x, p.z]
      rendre(n, { m, feux: n < 2 ? debout.feux : [], fumees: n < 2 ? debout.fumees : [], foyers: n < 2 ? [] : [[x + 0.3, 0.1, z - 0.2, 0.3 + n * 0.16]], impacts: [[x, Math.min(1, p.h * 0.4), z, 0.5]] })
    } else {
      const e = yield* abimer(r, n)
      tas = e.tas
      if ((n === 2 || n === 3) && brule(p.id) > 0.6) e.foyers = gagner(e, p, n)
      const reste = n === RUINE ? repandre(v, pieces, p) : null
      if (reste) {
        joindre(e.m, reste)
        yield* appreter(e.m)
      }
      rendre(n, e)
    }
    yield
  }
  if (!main) return
  const a = modeler(p, true)
  if (menu && p.id !== 'etendard') joindre(a.m, renverser(r, RUINE))
  else if (tas) joindre(a.m, tas)
  const reste = menu ? null : repandre(v, pieces, p)
  if (reste) joindre(a.m, reste)
  yield
  yield* appreter(a.m)
  rendre(RUINE, { m: a.m, feux: [], fumees: [], foyers: a.feux.map(([x, y, z]) => [x, y - 0.3, z, 0.6]), impacts: [] })
}

/** tous les états d'un ouvrage d'un trait : pour les tests et les planches */
export function etatsDe(v: VillageCible, id: string): { debout: Atelier; etats: Map<Palier, Etat> } {
  const { pieces } = bourgDe(v)
  const p = pieces.find((q) => q.id === id)!
  const debout = modeler(p, false)
  const etats = new Map<Palier, Etat>()
  aussitot(delabrer(v, pieces, p, debout, (n, e) => etats.set(n, e)))
  return { debout, etats }
}
