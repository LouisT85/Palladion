import { DOUVE, PONT, Y_DOUVE } from '../terrain'
import { C, hex, MAT, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import { cos, nuancer, P, sin, PI, type Atelier } from './commun'
import { de, PIERRES } from './macon'
import { assises, bloc, veine, type Nappe } from './parement'
import { tronc } from './rondins'
import { bossage } from './sculpture'

const FOND = -2.1
/** nus intérieurs des culées : l'eau passe entre les deux */
const A = DOUVE[0] + 0.35
const B = DOUVE[1] - 0.3
const MI = (A + B) / 2

/**
 * Tant que nul n'a creusé de douve, c'est la boue qu'il faut franchir : au
 * hameau, des rondins couchés dans l'ornière ; au bourg, un pavé de grosses
 * dalles entre deux bordures. Rien n'y dépasse la semelle.
 */
function seuil(a: Atelier, n: number): void {
  const { m } = a
  if (n < 1) return
  if (n === 1) {
    for (let i = 0; i < 15; i++) {
      const x = 33.75 + i * 0.235
      const r = 0.1 + de(i, 501) * 0.02
      tronc(m, [x + (de(i, 502) - 0.5) * 0.09, 0.035 - r + de(i, 503) * 0.012, -1.45 - de(i, 504) * 0.34], [x, 0.035 - r + de(i, 505) * 0.012, 1.45 + de(i, 506) * 0.34], r, 5100 + i, { S: 8, J: 3, tors: 0.02, r2: r, ecorce: de(i, 507) < 0.3 ? 1 : 0, bouts: 3, k: 0.86 })
    }
    for (const s of [-1, 1]) {
      // deux longrines les tiennent, calées de piquets
      tronc(m, [33.7, 0.06, s * 1.66], [37.2, 0.05, s * 1.7], 0.09, 5120 + s, { S: 8, J: 5, tors: 0.08, ecorce: 1, bouts: 3 })
      for (let i = 0; i < 4; i++) tronc(m, [34.1 + i * 0.95, -0.1, s * 1.83], [34.1 + i * 0.95 + 0.03, 0.3 + de(i, 508) * 0.12, s * 1.84], 0.04, 5130 + i * 2 + s, { S: 5, J: 1, ecorce: 1, bouts: 2 })
    }
    return
  }
  const f: Nappe = (u, y, e) => [y, e, -u]
  const rangs = [34.38, 34.86, 35.4, 35.86, 36.4, 36.9, 37.4]
  for (let i = 0; i < rangs.length - 1; i++) assises(m, f, -1.62, 1.62, [rangs[i], rangs[i + 1]], { mat: MAT.PIERRE, t: (_u, _y, g) => nuancer(veine(PIERRES[2].t, g), 0.9), s: 0.035, large: [0.42, 0.95], g: 5200 + i * 31 })
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bloc(m, (u, y, e) => [34.4 + u, y, s * (1.86 + e) * 1], i * 0.5, i * 0.5 + 0.48, -0.08, 0.14 + de(i, s + 509) * 0.07, 0.05, MAT.PIERRE, veine(PIERRES[2].t, 5300 + i + s * 9), 5300 + i + s * 9, 1.2)
}

/** le pont de la porte, en repère du monde : poutres sur pile au niveau 3, arche au niveau 4 */
export function pont(a: Atelier, n: number): void {
  if (n < 3) return seuil(a, n)
  const { m } = a
  const t = PIERRES[n].t
  const pave = (x0: number, x1: number, y0: number, y1: number, d: number, z = 0, c: Teinte = t, mat: number = MAT.PIERRE) => m.boite((x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, d, mat, c)
  // les culées et leurs ailes, assez larges côté ville pour porter un brasero
  const dessous = n >= 4 ? -0.02 : -0.12
  pave(34.5, A, FOND, dessous, 3.9)
  pave(B, PONT.x1 - 0.15, FOND, dessous, 3.9)
  for (const s of [-1, 1]) {
    pave(34.7, A + 0.15, FOND, -0.1, 0.95, s * 2.42)
    pave(34.65, A + 0.2, -0.1, 0.01, 1.02, s * 2.44, C.pierre)
    pave(B - 0.1, PONT.x1 - 0.3, FOND, -0.14, 0.5, s * 2.15)
    pave(B - 0.15, PONT.x1 - 0.25, -0.14, -0.02, 0.6, s * 2.17, C.pierre)
  }
  // les seuils : le tablier rejoint le dallage de la porte et celui de la route
  pave(34.3, PONT.x0, -0.2, 0.03, 3.1, 0, C.pierre)
  pave(PONT.x1 - 0.12, PONT.x1 + 0.3, -0.3, 0.02, 3.9, 0, C.pierre)
  if (n >= 4) arche(a, t)
  else travee(a)
  // des roseaux et de la vase contre les culées
  for (let i = 0; i < 10; i++) {
    const [x, z] = [i % 2 ? A + 0.12 : B - 0.12, (de(i, 1) - 0.5) * 3.6]
    m.poutre([x, Y_DOUVE - 0.1, z], [x + (de(i, 2) - 0.5) * 0.2, Y_DOUVE + 0.35 + de(i, 3) * 0.35, z], 0.012, MAT.UNI, [98, 112, 58], 3, 0.004)
  }
}

function travee(a: Atelier): void {
  const { m } = a
  // la pile et ses becs, qui fendent l'eau
  m.boite(MI, FOND, 0, 0.62, 1.55, 3.5, MAT.PIERRE, PIERRES[3].t)
  for (const s of [-1, 1]) a.dans(MI, FOND, s * 1.75, PI / 4, () => m.boite(0, 0, 0, 0.44, 1.45, 0.44, MAT.PIERRE, PIERRES[3].t))
  m.boite(MI, FOND + 1.55, 0, 0.78, 0.13, 3.8, MAT.PIERRE, C.pierre, true)
  for (const z of [-1.7, -0.85, 0, 0.85, 1.7]) {
    m.poutre([A - 0.35, -0.21, z], [B + 0.35, -0.21, z], 0.13, MAT.BOIS, C.bois, 8)
    // les contrefiches, de la pile aux longerons
    for (const s of [-1, 1]) m.poutre([MI + s * 0.3, -0.75, z], [MI + s * 0.95, -0.25, z], 0.06, MAT.BOIS, C.boisSombre, 5)
  }
  for (const s of [-1, 1]) m.poutre([MI + s * 0.18, -0.36, -1.95], [MI + s * 0.18, -0.36, 1.95], 0.08, MAT.BOIS, C.boisSombre, 6)
  const nb = 19
  const l = (PONT.x1 - PONT.x0) / nb
  for (let i = 0; i < nb; i++) {
    const d = 0.02 * m.rnd()
    m.boite(PONT.x0 + (i + 0.5) * l, PONT.y - 0.12, (m.rnd() - 0.5) * 0.08, l - 0.025, 0.12 - d * 0.6, 4.1, MAT.BOIS, [C.bois, C.boisClair, hex('#987650')][Math.floor(m.rnd() * 3)], true)
  }
  // à l'entrée, un portique peint : ses deux mâts, sa traverse, les boucliers de la garde
  for (const s of [-1, 1]) {
    const [x, z] = [PONT.x1 + 0.12, s * 2.3]
    m.boite(x, -0.3, z, 0.5, 0.75, 0.5, MAT.ENDUIT, PIERRES[3].clair)
    m.boite(x, 0.45, z, 0.6, 0.09, 0.6, MAT.ENDUIT, PIERRES[3].clair, true)
    m.poutre([x, 0.5, z], [x, 3.25, z], 0.13, MAT.BOIS, P.rouge, 10, 0.105)
    m.boite(x, 3.05, z, 0.36, 0.16, 0.36, MAT.BOIS, P.bleu, true)
    m.poutre([x, 2.45, z], [x, 3.12, z - s * 0.6], 0.05, MAT.BOIS, C.boisSombre, 5)
    a.dans(x + 0.13, 1.75, z, PI / 2, () => {
      bossage(m, 0, 0, 0, 0.31, 1, C.bronze, 24)
      bossage(m, 0, 0, 0.06, 0.16, 1, P.bleu, 16, MAT.ENDUIT)
    })
  }
  m.boite(PONT.x1 + 0.12, 3.2, 0, 0.22, 0.24, 5.5, MAT.BOIS, C.bois, true)
  m.boite(PONT.x1 + 0.12, 3.44, 0, 0.42, 0.07, 5.8, MAT.BOIS, nuancer(C.toit, 0.9), true)
  for (let i = -4; i <= 4; i++) a.dans(PONT.x1 + 0.225, 3.32, i * 0.55, PI / 2, () => bossage(m, 0, 0, 0, 0.08, 1, i % 2 ? C.or : C.bronze, 14))
  // le garde-corps : poteaux, lisses et croix de Saint-André
  const X = [PONT.x0 + 0.12, 36.05, MI, 38.2, PONT.x1 - 0.22]
  for (const s of [-1, 1]) {
    const z = s * 1.86
    for (const x of X) {
      m.boite(x, -0.3, z, 0.15, 1.27, 0.15, MAT.BOIS, C.boisSombre)
      m.boite(x, 0.97, z, 0.2, 0.05, 0.2, MAT.BOIS, C.bois)
    }
    for (let i = 0; i < X.length - 1; i++) {
      m.poutre([X[i], 0.88, z], [X[i + 1], 0.88, z], 0.05, MAT.BOIS, C.boisClair, 7)
      m.poutre([X[i], 0.18, z], [X[i + 1], 0.18, z], 0.04, MAT.BOIS, C.bois, 6)
      m.poutre([X[i], 0.2, z + 0.02], [X[i + 1], 0.86, z + 0.02], 0.03, MAT.BOIS, C.bois, 5)
      m.poutre([X[i], 0.86, z - 0.02], [X[i + 1], 0.2, z - 0.02], 0.03, MAT.BOIS, C.bois, 5)
    }
  }
}

function arche(a: Atelier, t: Teinte): void {
  const { m } = a
  const L = 1.95
  const NAISSANCE = Y_DOUVE - 0.1
  const CLE = -0.22
  const d = (B - A) / 2
  const f = CLE - NAISSANCE
  const r = (d * d + f * f) / (2 * f)
  const yc = CLE - r
  const w = Math.asin(d / r)
  /** face latérale, vue du dehors, points donnés vers les x croissants */
  const face = (s: number, p: V3, q: V3, u: V3, v: V3, c: Teinte, mat: number = MAT.PIERRE) => (s > 0 ? m.quad(p, q, u, v, mat, c) : m.quad(q, p, v, u, mat, c))
  const K = 13
  const E = 0.2
  for (let i = 0; i < K; i++) {
    const u0 = -w + (2 * w * i) / K
    const u1 = -w + (2 * w * (i + 1)) / K
    const p = (u: number, q: number, z: number): V3 => [MI + sin(u) * q, yc + cos(u) * q, z]
    m.quad(p(u0, r, -L), p(u1, r, -L), p(u1, r, L), p(u0, r, L), MAT.PIERRE, i % 2 ? t : nuancer(t, 1.06))
    for (const s of [-1, 1]) {
      const cle = i === (K - 1) / 2
      const z = s * (L + (cle ? 0.09 : 0.05))
      const e = r + E + (cle ? 0.06 : 0)
      face(s, p(u0, r, z), p(u1, r, z), p(u1, e, z), p(u0, e, z), cle ? P.marbre : i % 2 ? t : C.pierre)
      // le chant des claveaux, puis le tympan jusqu'au bandeau
      m.quad(...(s > 0 ? [p(u0, r, s * L), p(u1, r, s * L), p(u1, r, z), p(u0, r, z)] : [p(u0, r, z), p(u1, r, z), p(u1, r, s * L), p(u0, r, s * L)]) as [V3, V3, V3, V3], MAT.PIERRE, C.pierre)
      const h = (v: V3): V3 => [v[0], 0, s * L]
      const b0 = p(u0, r, s * L)
      const b1 = p(u1, r, s * L)
      face(s, b0, b1, h(b1), h(b0), t)
    }
  }
  // le tablier : des dalles dépareillées, usées au milieu
  const NX = 9
  const NZ = 5
  const lx = (PONT.x1 - PONT.x0) / NX
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ; j++) {
      const dec = j % 2 ? 0.5 : 0
      const x0 = Math.max(PONT.x0, PONT.x0 + (i - dec) * lx)
      const x1 = i === NX - 1 ? PONT.x1 : PONT.x0 + (i + 1 - dec) * lx
      const o = 0.88 + m.rnd() * 0.16
      const c: Teinte = [t[0] * o, t[1] * o, t[2] * o]
      m.boite((x0 + x1) / 2, -0.05, -1.75 + (j + 0.5) * 0.7, x1 - x0 - 0.025, 0.05 + PONT.y - m.rnd() * 0.012, 0.675, MAT.UNI, c)
    }
  m.boite((PONT.x0 + PONT.x1) / 2, -0.06, 0, PONT.x1 - PONT.x0, 0.075, 3.6, MAT.UNI, C.pierreSombre)
  // les parapets, qui montent doucement vers le milieu
  const N = 16
  const x0 = PONT.x0 + 0.05
  const x1 = PONT.x1 - 0.2
  const haut = (u: number) => 0.56 + 0.26 * sin(u * PI)
  for (const s of [-1, 1]) {
    m.boite((x0 + x1) / 2, -0.06, s * 1.93, x1 - x0, 0.12, 0.42, MAT.MARBRE, P.marbre, true)
    for (let i = 0; i < N; i++) {
      const [u, v] = [i / N, (i + 1) / N]
      const [xa, xb] = [x0 + (x1 - x0) * u, x0 + (x1 - x0) * v]
      const bande = (e: number, y0: (u: number) => number, y1: (u: number) => number, mat: number, c: Teinte) => {
        for (const c2 of [-1, 1]) {
          const z = s * 1.92 + c2 * e
          const q: [V3, V3, V3, V3] = [[xa, y0(u), z], [xb, y0(v), z], [xb, y1(v), z], [xa, y1(u), z]]
          if (c2 > 0) m.quad(...q, mat, c, xa, 0)
          else m.quad(q[1], q[0], q[3], q[2], mat, c, -xb, 0)
        }
        m.quad([xa, y1(u), s * 1.92 + e], [xb, y1(v), s * 1.92 + e], [xb, y1(v), s * 1.92 - e], [xa, y1(u), s * 1.92 - e], mat, c)
      }
      bande(0.12, () => 0.05, haut, MAT.PIERRE, t)
      // des boucliers de bronze scellés au parapet, un pan sur deux
      if (i % 2) {
        const [x, y] = [(xa + xb) / 2, 0.08 + haut((u + v) / 2) * 0.5]
        for (const c2 of [-1, 1] as const) bossage(m, x, y, s * 1.92 + c2 * 0.16, 0.165, c2, i % 4 === 1 ? C.bronze : C.or, 24)
      }
      bande(0.17, haut, (k) => haut(k) + 0.09, MAT.MARBRE, P.marbre)
    }
    m.dePres(() => {
      // le parapet est bâti de dalles debout, la rive de l'arche de claveaux qu'on peut compter
      for (const c2 of [-1, 1]) {
        const p: Nappe = (u, y, e) => [x0 + u, 0.05 + y * (haut(u / (x1 - x0)) - 0.05), s * 1.92 + c2 * (0.12 + e)]
        assises(m, p, 0.28, x1 - x0 - 0.2, [0, 1], { mat: MAT.ENDUIT, t: (_, __, g) => veine(t, g), s: 0.03, large: [0.5, 0.75], g: 900 + s * 7 + c2 })
      }
      const f: Nappe = (u, q, e) => [MI + sin(u / r) * q, yc + cos(u / r) * q, s * (L + 0.052 + e)]
      const l = (2 * w * r) / K
      for (let i = 0; i < K; i++) if (i !== (K - 1) / 2) bloc(m, f, -w * r + i * l, -w * r + (i + 1) * l, r, r + E + (i % 2 ? 0.05 : 0), 0.04, MAT.ENDUIT, veine(t, i * 3 + s), i * 7 + s, 0.6)
    })
    // les dés d'about et leurs pommes de bronze
    for (const x of [x0 + 0.12, x1 - 0.02]) {
      m.boite(x, -0.1, s * 1.92, 0.42, 0.95, 0.42, MAT.PIERRE, t)
      m.boite(x, 0.85, s * 1.92, 0.52, 0.09, 0.52, MAT.MARBRE, P.marbre, true)
      m.tour(x, 0.94, s * 1.92, [[0.13, 0], [0.06, 0.06], [0.06, 0.09]], 14, MAT.BRONZE, C.bronze)
      m.sphere(x, 1.14, s * 1.92, 0.13, MAT.BRONZE, C.bronze, 14)
    }
  }
}
