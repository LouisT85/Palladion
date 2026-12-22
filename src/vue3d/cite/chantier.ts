/*
 * ═══════════════════════════════ LE CHANTIER ═══════════════════════════════
 *
 * Un édifice ne sort pas de terre tout fait. On trace, on monte les murs, on
 * lève la charpente, on couvre. L'ouvrage en cours est l'ouvrage FUTUR dont on
 * retire ce qui n'est pas encore posé : rien n'est dessiné deux fois, et ce que
 * l'on voit monter est bien ce que l'on aura.
 */

import type { BuildingId } from '../../game/types'
import { C, MAT, Maillage, PAS, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import { hauteur, LIEUX, R_MUR } from '../terrain'
import { GESTE, type Tache } from '../travail'
import { Atelier, cos, nuancer, P, PI, sin } from './commun'
import { de } from './macon'
import { DEDANS, EPAIS, RONDE } from './murs'

/** part de l'ouvrage où chaque étape s'achève : fondations, murs, charpente ; le reste est la couverture */
const ETAPES = [0.12, 0.6, 0.78]
/** la couverture et le mobilier, qu'on ne pose qu'une fois les murs debout */
const COUVERTURE: number[] = [MAT.TUILE, MAT.CHAUME]
const FINITIONS: number[] = [MAT.FENETRE, MAT.TISSU, MAT.BRONZE, MAT.FEU]
/** le niveau suivant prend la place de l'ancien à mi-chantier, murs montés : seule la toiture reste ouverte */
export const RELAIS = 0.55

/** où en est l'ouvrage, par paliers : on ne le refait que lorsqu'il a vraiment changé */
export const palier = (p: number): number => (p >= ETAPES[2] ? Math.floor(Math.min(0.999, p) * 24) : p >= RELAIS ? 1 : 0)

/** retire de l'ouvrage ce qui n'est pas encore posé à la part `p` ; les murs, eux, sont tranchés par `assise` */
export function inachever(m: Maillage, p: number): Maillage {
  const [, , c] = ETAPES
  const { y, mat } = sommets(m)
  const pose = p < c ? -1 : (p - c) / (1 - c)
  // le toit se couvre de l'égout vers le faîte
  let [tb, th] = [Infinity, -Infinity]
  for (let i = 0; i < m.n; i++) if (COUVERTURE.includes(mat(i))) [tb, th] = [Math.min(tb, y(i)), Math.max(th, y(i))]
  const garde: number[] = []
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, d] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]
    if (COUVERTURE.includes(mat(a)) && (pose < 0 || (Math.min(y(a), y(b), y(d)) - tb) / (th - tb + 0.01) + de(a, 2) * 0.12 > pose * 1.1)) continue
    if (FINITIONS.includes(mat(a)) && p < 0.9) continue
    garde.push(a, b, d)
  }
  m.idx = garde
  return m
}
function sommets(m: Maillage) {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
  return { x: (i: number) => f[i * 8], y: (i: number) => f[i * 8 + 1], z: (i: number) => f[i * 8 + 2], mat: (i: number) => o[i * PAS + 28] }
}
/** la hauteur où s'arrête l'assise en cours ; au-delà des murs, plus rien n'est tranché */
export function assise(id: BuildingId, p: number): number {
  const l = LIEUX[id]
  const [f, u] = ETAPES
  return p >= u ? 1e4 : hauteur(l.x, l.z) + (p < f ? 0.12 + (p / f) * 0.3 : 0.42 + ((p - f) / (u - f)) * l.h)
}
/** une palissade se plante pieu après pieu, en partant des deux côtés de la porte */
export function planter(m: Maillage, p: number): Maillage {
  const { x, z } = sommets(m)
  const garde: number[] = []
  for (let i = 0; i < m.idx.length; i += 3) {
    if (Math.abs(Math.atan2(z(m.idx[i]), x(m.idx[i]))) / PI <= 0.03 + p) garde.push(m.idx[i], m.idx[i + 1], m.idx[i + 2])
  }
  m.idx = garde
  return m
}

/** un corps de bâtiment, dans le repère de l'édifice */
export interface Corps {
  x0: number
  x1: number
  z0: number
  z1: number
  h: number
}
const corpsConnus = new Map<string, Corps[]>()

/**
 * Où sont les corps de bâtiment : des taches de matière dure au-dessus de `seuil`.
 * Des maisons que relie un mur de cour ne font qu'une tache : on relève alors le seuil.
 */
function relever(id: BuildingId, m: Maillage | null, seuil = 1.5): Corps[] {
  const l = LIEUX[id]
  const defaut = [{ x0: -l.r * 0.5, x1: l.r * 0.5, z0: -l.r * 0.4, z1: l.r * 0.4, h: l.h * 0.6 }]
  if (!m || !m.idx.length) return defaut
  const v3 = sommets(m)
  const G = 0.5
  const N = 48
  const cases = new Float32Array(N * N)
  const sol = hauteur(l.x, l.z)
  const [c, s] = [cos(l.lacet), sin(l.lacet)]
  const dur: number[] = [MAT.ENDUIT, MAT.PIERRE, MAT.MOELLON, MAT.MARBRE, MAT.TUILE, MAT.CHAUME, MAT.BOIS]
  for (let i = 0; i < m.idx.length; i += 3) {
    if (!dur.includes(v3.mat(m.idx[i]))) continue
    const q = [0, 1, 2].map((k) => {
      const j = m.idx[i + k]
      const [dx, dz] = [v3.x(j) - l.x, v3.z(j) - l.z]
      return [dx * c - dz * s, v3.y(j) - sol, dx * s + dz * c]
    })
    const K = Math.min(14, Math.ceil(Math.max(Math.hypot(q[1][0] - q[0][0], q[1][2] - q[0][2]), Math.hypot(q[2][0] - q[0][0], q[2][2] - q[0][2])) / 0.4) + 1)
    for (let a = 0; a <= K; a++)
      for (let b = 0; b <= K - a; b++) {
        const [u, v] = [a / K, b / K]
        const y = q[0][1] + (q[1][1] - q[0][1]) * u + (q[2][1] - q[0][1]) * v
        if (y < seuil) continue
        const gx = Math.floor((q[0][0] + (q[1][0] - q[0][0]) * u + (q[2][0] - q[0][0]) * v) / G) + N / 2
        const gz = Math.floor((q[0][2] + (q[1][2] - q[0][2]) * u + (q[2][2] - q[0][2]) * v) / G) + N / 2
        if (gx >= 0 && gz >= 0 && gx < N && gz < N) cases[gz * N + gx] = Math.max(cases[gz * N + gx], y)
      }
  }
  const corps: (Corps & { n: number })[] = []
  for (let d = 0; d < N * N; d++) {
    if (!cases[d]) continue
    const file = [d]
    const e = { x0: N, x1: 0, z0: N, z1: 0, h: 0, n: 0 }
    const ys: number[] = []
    ys.push(cases[d])
    cases[d] = 0
    while (file.length) {
      const j = file.pop()!
      const [x, z] = [j % N, Math.floor(j / N)]
      e.x0 = Math.min(e.x0, x)
      e.x1 = Math.max(e.x1, x + 1)
      e.z0 = Math.min(e.z0, z)
      e.z1 = Math.max(e.z1, z + 1)
      e.n++
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [u, v] = [x + a, z + b]
        const w = v * N + u
        if (u < 0 || v < 0 || u >= N || v >= N || !cases[w]) continue
        ys.push(cases[w])
        cases[w] = 0
        file.push(w)
      }
    }
    if (e.n < 10) continue
    ys.sort((a, b) => a - b)
    const k = (v: number) => (v - N / 2) * G
    corps.push({ x0: k(e.x0), x1: k(e.x1), z0: k(e.z0), z1: k(e.z1), h: ys[Math.floor(ys.length * 0.55)], n: e.n })
  }
  corps.sort((a, b) => b.n - a.n)
  const g = corps[0]
  if (!g) return defaut
  const creux = g.n * G * G < 0.7 * (g.x1 - g.x0) * (g.z1 - g.z0) || Math.max(g.x1 - g.x0, g.z1 - g.z0) > 10
  if (creux && seuil < 4) {
    const haut = relever(id, m, seuil + 0.8)
    if (haut !== defaut && haut[0].x1 - haut[0].x0 > 2 && haut.length >= Math.min(2, corps.length)) return haut
  }
  // des maisons mitoyennes : on n'échafaude que le bout le mieux bâti, le reste vit
  if (creux && seuil >= 3.8) {
    const [w, d] = [g.x1 - g.x0, g.z1 - g.z0]
    if (w >= d) w > 7 && (g.x0 + g.x1 > 0 ? (g.x0 = g.x1 - 6) : (g.x1 = g.x0 + 6))
    else if (d > 7) g.z0 = g.z1 - 6
  }
  return corps.slice(0, 3)
}

/** retient les corps d'un édifice, une fois pour toutes par niveau */
export function arpenter(id: BuildingId, niveau: number, bati: () => Maillage): Corps[] {
  const cle = `${id}${niveau}`
  let c = corpsConnus.get(cle)
  if (!c) corpsConnus.set(cle, (c = relever(id, niveau > 0 ? bati() : null)))
  return c
}

/** les corps d'un édifice, relevés ailleurs : voir relais.ts */
export function retenir(id: BuildingId, niveau: number, c: Corps[]): void {
  corpsConnus.set(`${id}${niveau}`, c)
}

// ── le dessin ───────────────────────────────────────────────────────────────

const LEVEE = 1.45
const lien = (a: Atelier, x: number, y: number, z: number) => a.m.boite(x, y - 0.06, z, 0.17, 0.12, 0.17, MAT.CHAUME, C.chaume, true)

/** une face d'échafaudage, de `x0` à `x1`, qui s'éloigne du mur vers +Z ; deux rangs de perches, planchers, garde-corps, échelle */
function travee(a: Atelier, x0: number, x1: number, h: number, g: number): void {
  const { m } = a
  const nb = Math.max(2, Math.round((x1 - x0) / 1.7))
  const pas = (x1 - x0) / nb
  const etages = Math.max(1, Math.min(4, Math.floor((h + 0.3) / LEVEE)))
  for (let i = 0; i <= nb; i++) {
    const x = x0 + i * pas
    for (const z of [0, 0.95]) {
      const haut = etages * LEVEE + 0.75 + de(g + i, z) * 0.5
      const d = (de(g + i, z + 3) - 0.5) * 0.12
      m.poutre([x, -0.25, z], [x + d, haut, z], 0.062, MAT.BOIS, nuancer(C.bois, 0.8 + de(g + i, z + 5) * 0.4), 6, 0.045)
      for (let e = 1; e <= etages; e++) lien(a, x, e * LEVEE - 0.1, z)
    }
    for (let e = 1; e <= etages; e++) m.poutre([x, e * LEVEE - 0.1, -0.32], [x, e * LEVEE - 0.1, 1.2], 0.045, MAT.BOIS, C.boisSombre, 5)
  }
  for (let e = 1; e <= etages; e++) {
    for (const z of [0, 0.95]) m.poutre([x0 - 0.25, e * LEVEE - 0.17, z], [x1 + 0.25, e * LEVEE - 0.14, z], 0.05, MAT.BOIS, C.bois, 5)
    m.poutre([x0 - 0.2, e * LEVEE + 0.62, 0.99], [x1 + 0.2, e * LEVEE + 0.6, 0.99], 0.04, MAT.BOIS, C.boisClair, 5)
    // des planches de longueur inégale, jamais jointives
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < 4; j++) {
        if (de(g + i * 7 + j, e) < 0.12) continue
        const c = nuancer(de(g + i, j) < 0.4 ? P.boisGris : C.boisClair, 0.8 + de(g + i * 3 + j, e + 2) * 0.35)
        m.boite(x0 + (i + 0.5) * pas + (de(g + j, i) - 0.5) * 0.2, e * LEVEE - 0.055, 0.11 + j * 0.235, pas + 0.18, 0.045, 0.2, MAT.BOIS, c, true)
      }
  }
  // les contreventements, puis l'échelle au bout
  for (let i = 0; i < nb; i += 2) {
    const s = (i / 2) % 2
    m.poutre([x0 + (i + s) * pas, 0, 1.03], [x0 + (i + 1 - s) * pas, etages * LEVEE, 1.03], 0.04, MAT.BOIS, C.boisSombre, 5)
  }
  const H = etages * LEVEE + 0.7
  for (const s of [-0.2, 0.2]) m.poutre([x1 - 0.5 + s, 0, 1.75], [x1 - 0.5 + s, H, 1.08], 0.04, MAT.BOIS, C.bois, 5)
  for (let k = 1; k * 0.32 < H; k++) {
    const u = (k * 0.32) / H
    m.poutre([x1 - 0.72, u * H, 1.75 - u * 0.67], [x1 - 0.28, u * H, 1.75 - u * 0.67], 0.024, MAT.BOIS, C.boisClair, 4)
  }
  // ce qu'on a monté : une auge, quelques pierres
  const y = etages * LEVEE - 0.01
  m.boite(x0 + pas * 0.6, y, 0.5, 0.5, 0.16, 0.34, MAT.BOIS, C.bois)
  m.boite(x0 + pas * 0.6, y + 0.13, 0.5, 0.42, 0.04, 0.27, MAT.ENDUIT, C.stuc)
  for (let i = 0; i < 3; i++) m.boite(x0 + pas * 1.25 + i * 0.34, y, 0.4 + (i % 2) * 0.12, 0.3, 0.2, 0.24, MAT.ENDUIT, nuancer(C.pierreClaire, 0.85 + i * 0.07))
}

/** la chèvre et son treuil : deux bigues, une poulie, une pierre au bout de la corde */
function chevre(a: Atelier, x: number, z: number, lacet: number, h: number): void {
  const { m } = a
  a.dans(x, 0, z, lacet, () => {
    const tete: V3 = [0, h, 0.7]
    for (const s of [-1, 1]) {
      m.poutre([s * 0.85, -0.1, 0], [s * 0.06, h, 0.7], 0.09, MAT.BOIS, C.bois, 7, 0.06)
      m.sphere(s * 0.85, 0, 0.12, 0.2, MAT.ROCHE, C.pierre, 7, 0.14)
      // les haubans tiennent l'engin à l'arrière
      m.poutre(tete, [s * 1.3, 0, -h * 0.75], 0.016, MAT.CHAUME, C.chaume, 3)
      m.poutre([s * 1.3, -0.1, -h * 0.75], [s * 1.36, 0.3, -h * 0.75 - 0.08], 0.04, MAT.BOIS, C.boisSombre, 5)
    }
    m.poutre([-0.58, h * 0.32, 0.22], [0.58, h * 0.32, 0.22], 0.05, MAT.BOIS, C.boisSombre, 6)
    // le treuil et ses quatre bras
    m.poutre([-0.8, 0.75, 0.13], [0.8, 0.75, 0.13], 0.1, MAT.BOIS, C.boisClair, 9)
    m.poutre([-0.2, 0.75, 0.13], [0.2, 0.75, 0.13], 0.14, MAT.CHAUME, C.chaume, 9)
    for (const s of [-1, 1]) for (const b of [0.4, 0.4 + PI / 2]) m.poutre([s * 0.6, 0.75 - cos(b) * 0.4, 0.13 - sin(b) * 0.4], [s * 0.6, 0.75 + cos(b) * 0.4, 0.13 + sin(b) * 0.4], 0.026, MAT.BOIS, C.bois, 5)
    m.poutre([-0.05, h - 0.12, 0.72], [0.05, h - 0.12, 0.72], 0.15, MAT.BOIS, C.boisSombre, 10)
    m.poutre([0, 0.88, 0.16], [0, h - 0.02, 0.62], 0.014, MAT.CHAUME, C.chaume, 3)
    const yb = h * 0.5
    m.poutre([0, h - 0.1, 0.86], [0, yb + 0.55, 0.86], 0.014, MAT.CHAUME, C.chaume, 3)
    for (const s of [-1, 1]) m.poutre([0, yb + 0.55, 0.86], [s * 0.27, yb + 0.3, 0.86], 0.012, MAT.CHAUME, C.chaume, 3)
    m.boite(0, yb, 0.86, 0.56, 0.32, 0.36, MAT.ENDUIT, C.pierreClaire, true)
  })
}

/** la fosse à mortier : un cadre de planches, la chaux qui fume, le tas de sable et ses pelles */
function fosse(a: Atelier, x: number, z: number): void {
  const { m } = a
  a.dans(x, 0, z, 0.15, () => {
    for (const [u, v, w, d] of [[0, 0.62, 1.5, 0.08], [0, -0.62, 1.5, 0.08], [0.75, 0, 0.08, 1.32], [-0.75, 0, 0.08, 1.32]]) m.boite(u, -0.05, v, w, 0.27, d, MAT.BOIS, C.bois)
    m.boite(0, 0, 0, 1.42, 0.13, 1.16, MAT.UNI, [203, 194, 172])
    for (let i = 0; i < 6; i++) m.sphere((de(i, 1) - 0.5) * 1.1, 0.12, (de(i, 2) - 0.5) * 0.85, 0.13 + de(i, 3) * 0.1, MAT.ENDUIT, [208, 199, 178], 7, 0.06)
    m.poutre([0.2, 0.12, 0.1], [0.75, 1.15, 0.72], 0.022, MAT.BOIS, C.boisClair, 5)
    m.tour(1.75, -0.03, 0.05, [[0.78, 0], [0.6, 0.2], [0.34, 0.42], [0.1, 0.55], [0, 0.57]], 13, MAT.ENDUIT, C.terre)
    m.poutre([1.6, 0.35, 0.35], [1.95, 1.3, 0.62], 0.02, MAT.BOIS, C.boisClair, 5)
    m.tour(-1.15, 0, 0.35, [[0.17, 0], [0.23, 0.34], [0.2, 0.34], [0.16, 0.24], [0, 0.24]], 10, MAT.BOIS, C.bois)
  })
}

/** les approvisionnements : ce qu'on taille, ce qu'on scie, ce qui couvrira */
function materiaux(a: Atelier, x: number, z: number, niveau: number): void {
  const { m } = a
  const pierre: Teinte = niveau >= 3 ? C.pierreClaire : C.pierre
  if (niveau >= 2)
    for (let e = 0; e < 3; e++)
      for (let i = 0; i < 4 - e; i++) for (const d of [0, 1]) {
        if (e === 2 && d) continue
        m.boite(x + (i - (3 - e) / 2) * 0.62, e * 0.34, z + d * 0.52, 0.56 + de(i, e) * 0.04, 0.32, 0.46, niveau >= 3 ? MAT.ENDUIT : MAT.ROCHE, nuancer(pierre, 0.84 + de(i + e * 4, d) * 0.25))
      }
  a.grumes(x + 2.6, z + 0.2, 5, 2.4, 0.1)
  // des planches débitées, sur leurs cales
  for (let e = 0; e < 4; e++) for (let i = 0; i < 3; i++) m.boite(x - 2.5 + i * 0.24 + (e % 2) * 0.05, 0.12 + e * 0.075, z + 0.2, 0.21, 0.055, 2.1 + de(e, i) * 0.4, MAT.BOIS, nuancer(C.boisClair, 0.82 + de(e, i + 4) * 0.35), true)
  for (const v of [-0.6, 0.9]) m.boite(x - 2.3, 0, z + v, 0.9, 0.12, 0.12, MAT.BOIS, C.boisSombre)
  if (niveau >= 3) for (let i = 0; i < 9; i++) m.boite(x + 0.3 + (i % 3) * 0.32, 0, z - 0.75 + Math.floor(i / 3) * 0.06, 0.28, 0.42, 0.05, MAT.UNI, nuancer(C.toit, 0.8 + de(i, 8) * 0.35))
  else for (let i = 0; i < 4; i++) m.poutre([x - 0.4 + i * 0.32, 0.17 + (i % 2) * 0.12, z - 1.2], [x - 0.4 + i * 0.32, 0.17 + (i % 2) * 0.12, z - 0.35], 0.17, MAT.CHAUME, nuancer(C.chaume, 0.85 + de(i, 9) * 0.2), 9)
}

/** le côté le plus long d'un corps fait la façade du chantier */
const plus = (c: Corps) => ({ cx: (c.x0 + c.x1) / 2, cz: (c.z0 + c.z1) / 2, w: c.x1 - c.x0, d: c.z1 - c.z0 })

/** l'emplacement à bâtir : le tracé au cordeau, les tranchées, de quoi commencer */
export function piqueter(id: BuildingId): Maillage {
  const m = new Maillage(2)
  const a = new Atelier(m)
  const l = LIEUX[id]
  const r = Math.min(3.6, l.r * 0.6)
  const y = id === 'port' ? 0 : hauteur(l.x, l.z)
  a.dans(l.x, y, l.z, l.lacet, () => {
    const c: [number, number][] = [[-r, -r * 0.7], [r, -r * 0.7], [r, r * 0.7], [-r, r * 0.7]]
    c.forEach(([x, z], i) => {
      const [u, v] = c[(i + 1) % 4]
      // des chaises d'implantation : deux piquets, une planche, le cordeau tendu
      const [dx, dz] = [Math.sign(x) * 0.45, Math.sign(z) * 0.45]
      for (const [px, pz] of [[x + dx, z], [x, z + dz]]) m.poutre([px, -0.2, pz], [px + 0.02, 0.62 + de(i, px) * 0.12, pz], 0.05, MAT.BOIS, nuancer(C.boisClair, 0.8 + de(i, pz) * 0.3), 6, 0.035)
      m.poutre([x + dx, 0.48, z], [x, 0.48, z + dz], 0.035, MAT.BOIS, C.bois, 5)
      m.poutre([x, 0.5, z], [u, 0.5, v], 0.012, MAT.UNI, C.creme, 3)
      // le tracé à la chaux et la terre du premier sillon
      const n = 6
      for (let k = 0; k < n; k++) {
        const [p, q] = [k / n, (k + 0.94) / n]
        const [nx, nz] = [z === v ? 0 : 0.09, z === v ? 0.09 : 0]
        const A: V3 = [x + (u - x) * p, 0.035, z + (v - z) * p]
        const B: V3 = [x + (u - x) * q, 0.035, z + (v - z) * q]
        m.quad([A[0] - nx, A[1], A[2] - nz], [B[0] - nx, B[1], B[2] - nz], [B[0] + nx, B[1], B[2] + nz], [A[0] + nx, A[1], A[2] + nz], MAT.UNI, nuancer(C.creme, 0.75 + de(k, i) * 0.2))
        if (de(k, i + 5) < 0.6) m.sphere(A[0] * 0.9, 0, A[2] * 0.88, 0.17 + de(k, i + 6) * 0.12, MAT.ENDUIT, C.terre, 6, 0.1)
      }
    })
    a.grumes(0.4, -0.2, 5, 2, 0.35)
    for (let i = 0; i < 6; i++) m.sphere(-1.3 + (i % 3) * 0.36, 0.13 + Math.floor(i / 3) * 0.2, 0.6 + (i % 2) * 0.2, 0.2, MAT.ROCHE, nuancer(C.pierre, 0.85 + de(i, 1) * 0.3), 7, 0.15)
    a.panier(-0.5, 1.1, 0.8)
    m.poutre([1.35, 0, 0.9], [1.1, 1.05, 0.5], 0.022, MAT.BOIS, C.boisClair, 5)
  })
  return m
}

/** où se dressent les échafauds du rempart : de part et d'autre de la porte, côté ville */
const PANS = [0.27, -0.27]
const surPan = (a: Atelier, x: number, f: () => void) => a.dans(cos(x) * R_MUR, 0, sin(x) * R_MUR, PI / 2 - x, f)

/** l'échafaudage d'un chantier, à la forme de l'édifice, et sa cour de matériaux */
export function echafauder(id: BuildingId, niveau = 1, corps: Corps[] = arpenter(id, 0, () => new Maillage())): Maillage {
  const m = new Maillage(4)
  const a = new Atelier(m)
  const l = LIEUX[id]
  if (id === 'remparts') {
    const h = RONDE[Math.max(1, niveau - 1)]
    const v = -DEDANS[Math.max(1, niveau - 1)] - 0.35
    for (const x of PANS) surPan(a, x, () => a.dans(0, 0, v, PI, () => travee(a, -2.4, 2.4, h, Math.round(x * 100))))
    surPan(a, PANS[0], () => {
      fosse(a, 0.6, -4.2)
      materiaux(a, 0, -6, niveau)
    })
    surPan(a, PANS[1], () => chevre(a, 0.4, -EPAIS[1] - 5.2, 0, h + 1.7))
    return m
  }
  const y = id === 'port' ? 0.2 : hauteur(l.x, l.z)
  a.dans(l.x, y, l.z, l.lacet, () => {
    corps.forEach((c, i) => {
      const { cx, cz, w, d } = plus(c)
      const h = Math.max(1.6, c.h)
      // le corps principal est pris de trois côtés, mais la façade reste à demi dégagée : on voit l'ouvrage
      a.dans(cx, 0, cz, 0, () => a.dans(0, 0, d / 2 + 0.35, 0, () => travee(a, -w / 2, i ? w / 2 : w * 0.08, h, i * 31)))
      if (i > 0) return
      a.dans(cx, 0, cz, -PI / 2, () => a.dans(0, 0, w / 2 + 0.35, 0, () => travee(a, -d / 2, d / 2, h, 7)))
      a.dans(cx, 0, cz, PI, () => a.dans(0, 0, d / 2 + 0.35, 0, () => travee(a, -w / 2, w / 2, h, 13)))
    })
    const c = plus(corps[0])
    chevre(a, c.cx + c.w / 2 + 1.5, c.cz + 0.3, -PI / 2, Math.min(6.4, corps[0].h + 1.9))
    const zc = c.cz + c.d / 2 + 3.4
    fosse(a, c.cx - 2.6, zc)
    materiaux(a, c.cx + 2, zc + 0.6, niveau)
  })
  return m
}

/** ceux qui bâtissent : maçons sur les planches, porteurs, gâcheur de mortier, homme du treuil */
export function ouvriers(id: BuildingId, niveau = 1, corps: Corps[] = arpenter(id, 0, () => new Maillage())): Tache[] {
  const a = new Atelier(new Maillage(1))
  const l = LIEUX[id]
  if (id === 'remparts') {
    const v = -DEDANS[Math.max(1, niveau - 1)] - 0.85
    for (const x of PANS)
      surPan(a, x, () => {
        a.tache([-1.4, v, 0, 5, GESTE.FRAPPER, 'marteau', null, LEVEE], [1.1, v, 0, 6, GESTE.FRAPPER, 'marteau', null, LEVEE])
        a.tache([-0.6, -5.2, PI, 2, GESTE.REPOS, null, 'bloc'], [1.2, v - 1.2, 0, 3, GESTE.REPOS])
      })
    return a.taches
  }
  const y = id === 'port' ? 0.2 : hauteur(l.x, l.z)
  a.dans(l.x, y, l.z, l.lacet, () => {
    const c = plus(corps[0])
    const z = c.cz + c.d / 2
    a.tache([c.cx - c.w * 0.4, z + 0.85, PI, 5, GESTE.FRAPPER, 'marteau', null, LEVEE], [c.cx - c.w * 0.08, z + 0.85, PI, 6, GESTE.FRAPPER, 'marteau', null, LEVEE])
    a.tache([c.cx + 1.2, z + 3.1, 0, 2.5, GESTE.REPOS, null, 'bloc'], [c.cx + c.w * 0.1, z + 1.9, PI, 2.5, GESTE.REPOS])
    a.tache([c.cx - 2.5, z + 2.45, 0, 9, GESTE.TIRER, 'houe'])
    a.tache([c.cx + c.w / 2 + 2.15, c.cz + 0.3, -PI / 2, 9, GESTE.TIRER])
    a.tache([c.cx - c.w * 0.25, c.cz - c.d / 2 - 0.85, 0, 7, GESTE.FRAPPER, 'marteau', null, LEVEE], [c.cx + c.w * 0.25, c.cz - c.d / 2 - 0.85, 0, 5, GESTE.FRAPPER, 'marteau', null, LEVEE])
  })
  return a.taches
}

// ── le relèvement ───────────────────────────────────────────────────────────

/**
 * L'ouvrage en deux lots, qui montent l'un après l'autre : les murs, puis la
 * couverture et les finitions. Les deux partagent les mêmes sommets ; ensemble
 * ils font exactement l'ouvrage fini, si bien que rien ne saute à la livraison.
 */
export function* partager(m: Maillage): Generator<void, { murs: Maillage; toits: Maillage; bas: number; haut: number; faite: number }> {
  const { y, mat } = sommets(m)
  const [murs, toits]: number[][] = [[], []]
  let [bas, haut, faite] = [Infinity, 0, 0]
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]
    const couvre = COUVERTURE.includes(mat(a)) || FINITIONS.includes(mat(a))
    ;(couvre ? toits : murs).push(a, b, c)
    const h = Math.max(y(a), y(b), y(c))
    if (couvre) {
      if (COUVERTURE.includes(mat(a))) bas = Math.min(bas, y(a), y(b), y(c))
      faite = Math.max(faite, h)
    } else haut = Math.max(haut, h)
    if (i % 12000 === 0) yield
  }
  const lot = (idx: number[]): Maillage => Object.assign(Object.create(m) as Maillage, { idx, appret: m.appret && { boite: m.appret.boite, idx: Uint32Array.from(idx) } })
  const l = lot(murs)
  yield
  return { murs: l, toits: lot(toits), bas: Math.min(bas, faite), haut, faite }
}

/**
 * Où en sont les arases à la part `p` du relèvement. Celle des murs part de terre : au-dessus
 * d'elle on voit encore la ruine, au-dessous l'ouvrage neuf, et rien ne surgit d'un coup.
 */
export function relevement(p: number, q: { bas: number; haut: number; faite: number }, sol: number): { murs: number; toits: number } {
  const u = (a: number, b: number) => Math.max(0, Math.min(1, (p - a) / (b - a)))
  // on déblaie d'abord : le premier mètre demande le quart du temps
  const pied = Math.min(1.1, (q.haut - sol) * 0.4)
  return { murs: p > 0.74 ? 1e4 : sol - 0.15 + pied * u(0, 0.24) + (q.haut - sol + 0.25 - pied) * u(0.24, 0.72), toits: p > 0.97 ? 1e4 : p < 0.62 ? -1e4 : q.bas + (q.faite - q.bas) * u(0.62, 0.96) }
}
