/*
 * ═════════════════════════ LE PAREMENT DES MURS ═════════════════════════
 *
 * Une pierre dessinée sur un plan ne trompe que de loin : au soleil rasant, un
 * vrai mur est fait de coussins et de joints creux. Ici, chaque bloc a son
 * volume, sa taille et sa teinte ; l'enduit s'écaille et montre la brique crue,
 * comme aux remparts de Troie VI dont il ne reste que le talus.
 *
 * Tout se pose sur une NAPPE : une fonction qui dit où tombe le point (u, y) du
 * mur, avancé de `e` vers qui le regarde. Un talus courbe, le flanc d'une tour
 * et l'arc d'une porte se parent alors de la même main.
 */

import { C, hex, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, dot, sub, type V3 } from '../maths'
import { cos, meler, nuancer, PI, sin } from './commun'
import { de } from './macon'

export type Nappe = (u: number, y: number, e: number) => V3

/** comme `norm`, sans son `hypot` : on y passe vingt fois par bloc */
const norm = ([x, y, z]: V3): V3 => {
  const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
  return [x * k, y * k, z * k]
}

/** le repère de la nappe en un point : le long, vers le haut, vers le regard */
function repere(f: Nappe, u: number, y: number): [V3, V3, V3, boolean] {
  const o = f(u, y, 0)
  const [t, b, n] = [norm(sub(f(u + 0.02, y, 0), o)), norm(sub(f(u, y + 0.02, 0), o)), norm(sub(f(u, y, 0.05), o))]
  return [t, b, n, dot(cross(t, b), n) > 0]
}
const pencher = ([t, b, n]: [V3, V3, V3, boolean], u: number, v: number): V3 => norm([n[0] + t[0] * u + b[0] * v, n[1] + t[1] * u + b[1] * v, n[2] + t[2] * u + b[2] * v])

/**
 * Un bloc en coussin. Son bord touche ses voisins au fond du joint, son front
 * avance de `s` : ce sont ses quatre arêtes, jamais deux fois la même, qui font
 * la largeur des joints. `fond` : ce qui reste de lumière au bord.
 */
export function bloc(m: Maillage, f: Nappe, u0: number, u1: number, y0: number, y1: number, s: number, mat: number, t: Teinte, g: number, mou = 1, fond = 0.7): void {
  const [w, h] = [u1 - u0, y1 - y0]
  const r = repere(f, (u0 + u1) / 2, (y0 + y1) / 2)
  const [bx, by] = [Math.min(0.055 * mou, w * 0.3), Math.min(0.048 * mou, h * 0.3)]
  const b = (k: number, l: number) => l * (0.55 + de(g, k) * 0.8)
  const U = w > 0.75 ? [0, 0, 0.5, 1, 1] : [0, 0, 1, 1]
  const nx = U.length
  const usure = m.usure
  // un bloc de carrière ne s'écaille pas comme un enduit
  m.usure = 0
  // une pierre seule n'a pas de joints dans son grain : voir `calibrer`
  const fil = m.fil
  if (mat === MAT.PIERRE) m.fil = 5
  const base = m.n
  const joint = nuancer(t, fond)
  // un coin sauté, une fois sur six
  const saute = de(g, 3) < 0.17 ? Math.floor(de(g, 4) * 4) : -1
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < nx; i++) {
      const bord = i === 0 || i === nx - 1 || j === 0 || j === 3
      const [ga, ha] = [i < nx / 2, j < 2]
      let [u, y] = [i === 0 ? u0 : i === nx - 1 ? u1 : U[i] === 0.5 ? u0 + w * (0.4 + de(g, 5) * 0.2) : ga ? u0 + b(10 + j, bx) : u1 - b(12 + j, bx), j === 0 ? y0 : j === 3 ? y1 : ha ? y0 + b(14 + i, by) : y1 - b(20 + i, by)]
      let e = bord ? 0.008 : s * (0.84 + de(g, 26 + i + j * 5) * 0.32)
      if (!bord && saute === (ga ? 0 : 1) + (ha ? 0 : 2) && U[i] !== 0.5) {
        e *= 0.45
        u += (ga ? 1 : -1) * bx * 0.7
        y += (ha ? 1 : -1) * by * 0.5
      }
      const [pu, pv] = [U[i] === 0.5 ? 0 : ga ? -1 : 1, ha ? -1 : 1]
      const p = bord ? 0.75 : 0.2
      const c = bord ? joint : nuancer(t, 0.95 + de(g, 50 + i + j * 5) * 0.11)
      m.sommet(f(u, y, e), pencher(r, pu * p, pv * p), c, u + g * 1.37, y + g * 0.71, mat)
    }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < nx - 1; i++) {
      const q = base + j * nx + i
      if (r[3]) m.idx.push(q, q + 1, q + nx + 1, q, q + nx + 1, q + nx)
      else m.idx.push(q, q + nx + 1, q + 1, q, q + nx, q + nx + 1)
    }
  m.usure = usure
  m.fil = fil
}

/**
 * Une pierre de taille posée à l'air : ses arêtes sont rabattues au lieu de se
 * couper au rasoir, et le jour s'y accroche. `faces` : 0 devant (+z), puis en
 * tournant vers +x, 4 dessus.
 */
export function taille(m: Maillage, x: number, y: number, z: number, w: number, h: number, d: number, mat: number, t: Teinte, g: number, s = 0.05, faces = [0, 1, 2, 3, 4]): void {
  const mou = s / 0.05
  for (const i of faces) {
    if (i === 4) {
      m.dans(x, 0, z, 0, () => bloc(m, (u, v, e) => [u, y + h - s + e, -v], -w / 2 + s, w / 2 - s, -d / 2 + s, d / 2 - s, s, mat, nuancer(t, 1.04), g + 4, mou, 0.96))
      continue
    }
    const [l, p] = i % 2 ? [d, w] : [w, d]
    m.dans(x, 0, z, (i * PI) / 2, () => bloc(m, plan(p / 2 - s), -l / 2 + s, l / 2 - s, y, y + h - s, s, mat, t, g + i, mou, 0.92))
  }
}

export interface Taille {
  mat: number
  /** la teinte d'un bloc, ou null là où il manque */
  t: (u: number, y: number, g: number) => Teinte | null
  /** de combien les blocs avancent */
  s: number
  /** du plus court au plus long */
  large: [number, number]
  /** la graine du lieu : les mêmes pierres au même endroit, toujours */
  g: number
  /** combien de blocs montent sur deux assises */
  double?: number
}
/** des assises de blocs inégaux, de bas en haut ; `ys` : les lits de pose */
export function assises(m: Maillage, f: Nappe, u0: number, u1: number, ys: number[], o: Taille): void {
  let pris: [number, number][] = []
  const [min, max] = o.large
  for (let j = 0; j < ys.length - 1; j++) {
    const suite: [number, number][] = []
    const libres: [number, number][] = []
    let d = u0
    for (const [a, b] of [...pris].sort((x, y) => x[0] - y[0])) {
      if (a > d + 0.02) libres.push([d, a])
      d = b
    }
    if (u1 > d + 0.02) libres.push([d, u1])
    let n = 0
    for (const [a, b] of libres) {
      let u = a
      while (u < b - 0.01) {
        const g = o.g + j * 61 + n++ * 7
        let w = min + (max - min) * de(g, 1) ** 1.3
        if (b - u - w < min * 0.75) w = b - u
        if (w > max * 1.25) w /= 2
        const deux = !!o.double && j < ys.length - 2 && w > (ys[j + 2] - ys[j]) * 0.72 && de(g, 2) < o.double
        const haut = ys[j + (deux ? 2 : 1)]
        if (deux) suite.push([u, u + w])
        const t = o.t(u + w / 2, (ys[j] + haut) / 2, g)
        bloc(m, f, u, u + w, ys[j], haut, t ? o.s : 0.012, t ? o.mat : MAT.ROCHE, t ?? [84, 72, 54], g)
        u += w
      }
    }
    pris = suite
  }
}
/** des lits de pose d'inégale hauteur entre deux cotes */
export const lits = (y0: number, y1: number, haut: number, g: number): number[] => {
  const nb = Math.max(1, Math.round((y1 - y0) / haut))
  const l = Array.from({ length: nb }, (_, i) => 0.72 + de(g, i + 300) * 0.56)
  const s = l.reduce((a, b) => a + b, 0)
  let y = y0
  return [y0, ...l.map((v) => (y += (v / s) * (y1 - y0)))]
}
/**
 * La pierre sèche : on déforme la nappe, et les blocs avec elle. Les joints
 * penchent, les lits ondulent, nul bloc n'est d'équerre, mais tous se touchent
 * encore. `o` : où commence `u` le long du mur, pour que deux tronçons se suivent.
 */
export const caillasse = (f: Nappe, o = 0, k = 1): Nappe => (u, y, e) => {
  const a = u + o
  return f(u + k * (0.05 * sin(y * 7.3 + a * 2.1) + 0.034 * sin(y * 15.1 - a * 4.3)), y + k * (0.042 * sin(a * 2.7 + y * 1.3) + 0.034 * sin(a * 6.3 - y * 3.1) + 0.017 * sin(a * 13.7 + y * 5)), e)
}
/** le caillou ramassé au champ : gris, blond ou brun d'un voisin à l'autre ; la mousse prend ceux du pied */
export const champ = (t: Teinte, g: number, y = 1): Teinte => {
  const q = de(g, 73)
  const c = veine(q < 0.26 ? meler(t, hex('#8f8776'), 0.7) : q < 0.4 ? meler(t, hex('#8a6f4c'), 0.6) : t, g)
  return de(g, 74) < 0.34 - y * 0.34 ? meler(c, hex('#7b7a54'), 0.22) : c
}
/** la pierre d'une même carrière : grise, dorée, rosée, plus ou moins brûlée de soleil */
export const veine = (t: Teinte, g: number): Teinte => {
  const q = de(g, 71)
  return nuancer(meler(t, q < 0.3 ? hex('#a89c86') : q < 0.5 ? hex('#cba57e') : q < 0.62 ? hex('#8f8163') : t, 0.45), 0.86 + de(g, 72) * 0.26)
}

const BRIQUE = hex('#a0764a')
/**
 * L'enduit est tombé par plaques : un contour déchiré, sa lèvre qui se soulève,
 * et dessous les lits de brique crue.
 */
export function ecaille(m: Maillage, f: Nappe, u: number, y: number, ru: number, ry: number, g: number, enduit: Teinte): void {
  const K = 23
  // deux ou trois plaques parties l'une après l'autre, puis la cassure, anguleuse
  const lobes = Array.from({ length: 3 }, (_, i) => [(i - 1) * 0.42 + (de(g, i + 200) - 0.5) * 0.2, (de(g, i + 203) - 0.5) * 0.75, 0.42 + de(g, i + 206) * 0.24])
  const R = Array.from({ length: K }, (_, i) => {
    const a = (i / K) * 2 * PI
    let r = 0.3
    for (const [x, y, q] of lobes) {
      // où ce rayon sort du lobe
      const b = x * cos(a) + y * sin(a)
      const c = b * b - (x * x + y * y - q * q)
      if (c > 0) r = Math.max(r, b + Math.sqrt(c))
    }
    return r * (0.88 + de(g, i) * 0.24)
  })
  const ray = (a: number) => {
    const q = ((a / (2 * PI)) * K + K * 4) % K
    const i = Math.floor(q)
    return R[i % K] + (R[(i + 1) % K] - R[i % K]) * (q - i)
  }
  const r = repere(f, u, y)
  const usure = m.usure
  m.usure = 0
  const pt = (i: number, q: number, e: number) => {
    const a = ((i % K) / K) * 2 * PI
    return f(u + cos(a) * ru * R[i % K] * q, y + sin(a) * ry * R[i % K] * q, e)
  }
  const tri = (a: number, b: number, c: number) => (r[3] ? m.idx.push(a, b, c) : m.idx.push(a, c, b))
  // le mortier de terre, au fond
  const o = m.sommet(f(u, y, 0.005), r[2], nuancer(BRIQUE, 0.68), 0, 0, MAT.ENDUIT)
  for (let i = 0; i <= K; i++) m.sommet(pt(i, 1, 0.005), r[2], nuancer(BRIQUE, 0.56), cos(i), sin(i), MAT.ENDUIT)
  for (let i = 0; i < K; i++) tri(o, o + 1 + i, o + 2 + i)
  // la lèvre : l'enduit garde son épaisseur, et son ombre tombe dans le creux
  const l = m.n
  for (const [q, e, c, k] of [[1.13, 0.003, 0.97, 0.06], [1.02, 0.027, 1.05, 0.14], [0.97, 0.007, 0.5, -0.8]])
    for (let i = 0; i <= K; i++) {
      const a = (i / K) * 2 * PI
      m.sommet(pt(i, q, e), pencher(r, cos(a) * k, sin(a) * k), nuancer(enduit, c), u + cos(a) * ru * q, y + sin(a) * ry * q, MAT.ENDUIT)
    }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < K; i++) {
      const q = l + j * (K + 1) + i
      tri(q, q + 1, q + K + 1)
      tri(q + 1, q + K + 2, q + K + 1)
    }
  // la brique crue : longue d'une main, un lit sur deux décalé
  const [bl, bh] = [0.235, 0.098]
  const nb = Math.ceil((ry * 1.1) / bh)
  for (let j = -nb; j < nb; j++) {
    const y0 = Math.round(y / bh) * bh + j * bh
    for (let i = Math.floor(-ru / bl) - 1; i <= ru / bl + 1; i++) {
      const u0 = u + (i + (j & 1) * 0.5) * bl
      let dedans = true
      for (const [a, b] of [[0.02, 0.02], [bl - 0.02, 0.02], [bl - 0.02, bh - 0.02], [0.02, bh - 0.02]]) {
        const [du, dy] = [(u0 + a - u) / ru, (y0 + b - y) / ry]
        if (Math.hypot(du, dy) > ray(Math.atan2(dy, du)) * 1.03) dedans = false
      }
      const h = g + i * 13 + j * 101
      if (!dedans || de(h, 1) < 0.06) continue
      const e = 0.014 + de(h, 2) * 0.012
      const c = nuancer(meler(BRIQUE, hex('#b98d60'), de(h, 3)), 0.82 + de(h, 4) * 0.3)
      const n = pencher(r, (de(h, 5) - 0.5) * 0.25, 0.12 + de(h, 6) * 0.15)
      const q = m.sommet(f(u0 + 0.012, y0 + 0.012, e), n, nuancer(c, 0.8), u0, y0, MAT.ENDUIT)
      m.sommet(f(u0 + bl - 0.014, y0 + 0.012, e), n, nuancer(c, 0.84), u0 + bl, y0, MAT.ENDUIT)
      m.sommet(f(u0 + bl - 0.014, y0 + bh - 0.01, e), n, c, u0 + bl, y0 + bh, MAT.ENDUIT)
      m.sommet(f(u0 + 0.012, y0 + bh - 0.01, e), n, c, u0, y0 + bh, MAT.ENDUIT)
      tri(q, q + 1, q + 2)
      tri(q, q + 2, q + 3)
    }
  }
  m.usure = usure
}

/** un carré peint à plat sur la nappe */
export function plaque(m: Maillage, f: Nappe, u0: number, u1: number, y0: number, y1: number, e: number, mat: number, t: Teinte, bas = t): void {
  const r = repere(f, (u0 + u1) / 2, (y0 + y1) / 2)
  const q = m.sommet(f(u0, y0, e), r[2], bas, u0, y0, mat)
  m.sommet(f(u1, y0, e), r[2], bas, u1, y0, mat)
  m.sommet(f(u1, y1, e), r[2], t, u1, y1, mat)
  m.sommet(f(u0, y1, e), r[2], t, u0, y1, mat)
  if (r[3]) m.idx.push(q, q + 1, q + 2, q, q + 2, q + 3)
  else m.idx.push(q, q + 2, q + 1, q, q + 3, q + 2)
}
/** un trou de boulin : l'échafaudage y prenait appui, on l'a laissé pour la prochaine fois */
export function boulin(m: Maillage, f: Nappe, u: number, y: number, k = 0.05): void {
  plaque(m, f, u - k, u + k, y - k, y + k, 0.006, MAT.UNI, [34, 26, 19], [58, 45, 32])
  plaque(m, f, u - k * 1.5, u + k * 1.5, y + k, y + k * 1.7, 0.012, MAT.ENDUIT, nuancer(C.bois, 0.7))
}
/** une marque de tâcheron : l'équipe signe la pierre qu'on lui paiera */
export function marque(m: Maillage, f: Nappe, u: number, y: number, k: number, g: number, t: Teinte): void {
  const signes = [[[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.4, 0.8, 0.4]], [[0, 0, 1, 1], [0, 1, 1, 0]], [[0.5, 0, 0.5, 1], [0, 1, 1, 1]], [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0]], [[0.5, 0, 0.5, 1], [0.5, 0.5, 0, 1], [0.5, 0.5, 1, 1]], [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [1, 0, 0, 0]]]
  const r = repere(f, u, y)
  for (const [a, b, c, d] of signes[Math.floor(de(g, 5) * signes.length)]) {
    const [x0, y0, x1, y1] = [u + (a - 0.5) * k, y + (b - 0.5) * k, u + (c - 0.5) * k, y + (d - 0.5) * k]
    const l = Math.hypot(x1 - x0, y1 - y0)
    const [vx, vy] = [(-(y1 - y0) / l) * k * 0.07, ((x1 - x0) / l) * k * 0.07]
    const o = m.sommet(f(x0 - vx, y0 - vy, 0), r[2], t, 0, 0, MAT.UNI)
    m.sommet(f(x1 - vx, y1 - vy, 0), r[2], t, 0, 0, MAT.UNI)
    m.sommet(f(x1 + vx, y1 + vy, 0), r[2], t, 0, 0, MAT.UNI)
    m.sommet(f(x0 + vx, y0 + vy, 0), r[2], t, 0, 0, MAT.UNI)
    if (r[3]) m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    else m.idx.push(o, o + 2, o + 1, o, o + 3, o + 2)
  }
}

/** le plan d'une face tournée vers +Z, à la profondeur `z(y)` */
export const plan = (z: number | ((y: number) => number)): Nappe => (typeof z === 'number' ? (u, y, e) => [u, y, z + e] : (u, y, e) => [u, y, z(y) + e])
/** le tour d'un arc : `u` court le long de l'arc de rayon `r`, `y` s'éloigne du centre */
export const arc = (r: number, ys: number, z: number, s: number): Nappe => (u, y, e) => {
  const a = u / r
  return [-cos(a) * y, ys + sin(a) * y, z + s * e]
}

/** deux battants de planches, bâillant sur une baie déjà percée ; `ouvre` : de 0, clos, à 1 */
export function volets(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, g: number): void {
  for (const s of [-1, 1]) {
    const ouvre = 0.25 + de(g, 3 + s) * 0.55
    m.dans(x + s * (w / 2 + 0.03), y, z + 0.03, s * -ouvre * 1.6 + (s > 0 ? 0 : 0), () => {
      const l = w * 0.52
      for (let i = 0; i < 3; i++) {
        const [a, b] = [-s * (0.01 + (i * l) / 3), -s * (((i + 1) * l) / 3 - 0.006)]
        m.boite((a + b) / 2, 0, 0.02, Math.abs(a - b), h - de(g, i + 20 + s) * 0.03, 0.03, MAT.BOIS, nuancer(t, 0.78 + de(g, i + 30 + s) * 0.34), true)
      }
      for (const q of [0.16, 0.76]) m.boite((-s * l) / 2, h * q, 0.045, l * 0.94, 0.06, 0.025, MAT.BOIS, nuancer(t, 0.66), true)
      m.sphere(-s * (l - 0.05), h * 0.5, 0.05, 0.016, MAT.BRONZE, C.bronze, 5)
    })
  }
}
