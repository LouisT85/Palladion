import { C, hex, MAT, Maillage, type Teinte } from '../maillage'
import { cross, lisse, norm, sub, type V3 } from '../maths'
import { LIEUX, Y_EAU } from '../terrain'
import { nuancer, P, PI, cos, sin } from './commun'

/*
 * CE QUI FLOTTE, CE QUI PEND, CE QUI TOURNE. Un édifice est un bloc figé ; ces
 * pièces-ci sont des exemplaires, reposés à chaque image par `animerRivage`.
 */

const PIN = hex('#9a7449')
const POIX = hex('#2e2620')
const CHANVRE = hex('#b59a68')
const LIN = hex('#d9cba6')
const GARANCE = hex('#9b4231')

// ── Les coques ───────────────────────────────────────────────────────────────

interface Gabarit {
  /** demi-longueur, demi-largeur, quille */
  l: number
  w: number
  quille: number
  /** hauteur du plat-bord, de la poupe (-1) à la proue (1) */
  bord: (q: number) => number
  /** 0,3 : flancs ronds d'un marchand ; 0,6 : lame de guerre */
  galbe: number
  virures: number
  teinte: (j: number) => Teinte
}
/** un point de la coque : `q` de la poupe à la proue, `v` de la quille au plat-bord */
const flanc = (g: Gabarit, q: number, v: number, s: number, k = 1): V3 => {
  const w = g.w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(q), 2.6)), 0.7) + 0.025
  const fuite = 1 - 0.1 * (1 - v) * Math.abs(q)
  return [s * w * Math.pow(v, g.galbe) * k, g.quille * (1 - 0.35 * Math.pow(Math.abs(q), 4)) * (1 - v) + g.bord(q) * v, q * g.l * fuite]
}

/** une coque bordée à clins : chaque virure recouvre un peu la suivante */
function coque(m: Maillage, g: Gabarit, sections = 20): void {
  for (let j = 0; j < g.virures; j++) {
    const [v0, v1] = [j / g.virures, (j + 1) / g.virures]
    for (let i = 0; i < sections; i++) {
      const [q0, q1] = [(i / sections) * 2 - 1, ((i + 1) / sections) * 2 - 1]
      // les abouts des planches tombent rarement ensemble
      const t = nuancer(g.teinte(j), 0.86 + (((i + j * 3) >> 2) * 37 % 10) * 0.028)
      for (const s of [-1, 1]) {
        const e = 0.014 * s
        const p: V3[] = [flanc(g, q0, v0, s), flanc(g, q1, v0, s), flanc(g, q1, v1, s), flanc(g, q0, v1, s)]
        p[2][0] += e
        p[3][0] += e
        const d: V3[] = [flanc(g, q0, v0, s, 0.93), flanc(g, q1, v0, s, 0.93), flanc(g, q1, v1, s, 0.93), flanc(g, q0, v1, s, 0.93)]
        if (s < 0) {
          m.quad(p[0], p[1], p[2], p[3], MAT.BOIS, t)
          m.quad(d[1], d[0], d[3], d[2], MAT.BOIS, nuancer(PIN, 0.62))
        } else {
          m.quad(p[1], p[0], p[3], p[2], MAT.BOIS, t)
          m.quad(d[0], d[1], d[2], d[3], MAT.BOIS, nuancer(PIN, 0.62))
        }
      }
    }
  }
  // le plat-bord, et la quille qui remonte en étrave
  for (let i = 0; i < sections; i++) {
    const [q0, q1] = [(i / sections) * 2 - 1, ((i + 1) / sections) * 2 - 1]
    for (const s of [-1, 1]) m.poutre(flanc(g, q0, 1, s, 0.98), flanc(g, q1, 1, s, 0.98), 0.038, MAT.BOIS, nuancer(PIN, 1.05), 5)
    m.poutre(flanc(g, q0, 0, 1), flanc(g, q1, 0, 1), 0.05, MAT.BOIS, POIX, 5)
  }
  for (const q of [-1, 1]) for (let j = 0; j < 5; j++) m.poutre(flanc(g, q, j / 5, 1, 0), flanc(g, q, (j + 1) / 5, 1, 0), 0.06, MAT.BOIS, nuancer(PIN, 0.8), 6)
}
/** un pont de planches en travers, de `q0` à `q1` */
function ponter(m: Maillage, g: Gabarit, y: number, q0: number, q1: number, pas = 0.16): void {
  for (let q = q0; q < q1; q += pas / g.l) {
    const v = (y - g.quille) / (g.bord(q) - g.quille)
    const w = flanc(g, q, Math.min(1, v), 1, 0.95)[0]
    m.boite(0, y - 0.03, q * g.l, w * 2, 0.03, pas - 0.012, MAT.BOIS, nuancer(PIN, 0.9 + m.rnd() * 0.3))
  }
}
/** l'œil de proue : le navire doit voir où il va */
function oeil(m: Maillage, g: Gabarit, q: number, v: number, r: number): void {
  for (const s of [-1, 1]) {
    const p = flanc(g, q, v, s)
    const n = norm(cross(sub(flanc(g, q + 0.02, v, s), p), sub(flanc(g, q, v + 0.05, s), p)))
    const k = Math.sign(n[0]) === s ? 1 : -1
    const a = (e: number): V3 => [p[0] + n[0] * k * e, p[1] + n[1] * k * e, p[2] + n[2] * k * e]
    m.poutre(a(-0.01), a(0.035), r * 1.18, MAT.UNI, C.noir, 16)
    m.poutre(a(-0.01), a(0.042), r, MAT.UNI, [226, 214, 186], 16)
    m.poutre(a(-0.01), a(0.05), r * 0.55, MAT.UNI, P.bleu, 14)
    m.poutre(a(-0.01), a(0.057), r * 0.27, MAT.UNI, C.noir, 10)
    const b = flanc(g, q - 0.05, v + 0.13, s)
    const c = flanc(g, q + 0.05, v + 0.1, s)
    m.poutre([b[0] + s * 0.03, b[1], b[2]], [c[0] + s * 0.03, c[1], c[2]], 0.02, MAT.UNI, C.noir, 5)
  }
}
/** la poupe en éventail, l'aphlaston */
function eventail(m: Maillage, y: number, z: number, k: number, t: Teinte): void {
  for (let i = 0; i < 4; i++) {
    const p = (u: number): V3 => [0, y + sin(u * (1.5 + i * 0.12)) * (0.95 - i * 0.13) * k, z - 0.12 * k + (1 - cos(u * (2.1 - i * 0.1))) * (0.52 + i * 0.05) * k]
    for (let j = 0; j < 7; j++) m.poutre(p(j / 7), p((j + 1) / 7), 0.05 * k * (1 - j * 0.08), MAT.BOIS, i % 2 ? t : C.or, 5, 0.05 * k * (1 - (j + 1) * 0.08))
  }
}
/** les deux rames de gouverne */
function gouverne(m: Maillage, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    m.poutre([s * x * 0.86, y + 0.5, z + 0.35], [s * (x + 0.16), y - 0.75, z - 0.25], 0.03, MAT.BOIS, PIN, 6)
    m.poutre([s * (x + 0.11), y - 0.4, z - 0.09], [s * (x + 0.18), y - 0.95, z - 0.34], 0.05, MAT.BOIS, nuancer(PIN, 0.85), 4, 0.12)
    m.poutre([s * x * 0.86, y + 0.48, z + 0.34], [s * x * 0.5, y + 0.5, z + 0.36], 0.018, MAT.BOIS, C.boisSombre, 4)
  }
}
/** une corde droite */
const brin = (m: Maillage, a: V3, b: V3, r = 0.011) => m.poutre(a, b, r, MAT.UNI, CHANVRE, 3)

/** la voile carrée, que le vent creuse ; ses cargues la quadrillent */
function voile(m: Maillage, l: number, haut: number, bas: number, z: number, creux: number): void {
  const [N, M] = [14, 9]
  const p = (i: number, j: number): V3 => {
    const [u, v] = [i / N, j / M]
    const b = Math.pow(sin(u * PI), 0.7) * sin(Math.pow(v, 0.8) * PI * 0.86 + 0.12)
    return [(u - 0.5) * l * (1 - 0.1 * v * sin(u * PI)) * (1 + 0.06 * v), haut - (haut - bas) * v + 0.18 * v * Math.pow(Math.abs(u * 2 - 1), 2) * -1 + 0.14 * v, z + b * creux]
  }
  const base = m.n
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const n = norm(cross(sub(p(i + 1, j), p(i - 1, j)), sub(p(i, j - 0.5), p(i, j + 0.5))))
      const lisiere = j >= M - 0.5 || i === 0 || i === N
      const c = lisiere ? GARANCE : j === 3 || j === 4 ? nuancer(GARANCE, 1.05) : nuancer(LIN, 0.94 + ((i * 7 + j * 3) % 5) * 0.025)
      m.sommet(p(i, j), n, c, (i / N) * l, (j / M) * (haut - bas), MAT.TISSU)
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const k = base + j * (N + 1) + i
      m.idx.push(k, k + N + 1, k + N + 2, k, k + N + 2, k + 1)
    }
  for (let i = 1; i < N; i += 2) for (let j = 0; j < M; j++) {
    const [a, b] = [p(i, j), p(i, j + 1)]
    brin(m, [a[0], a[1], a[2] + 0.012], [b[0], b[1], b[2] + 0.012], 0.007)
  }
}
/** la même, serrée sur sa vergue */
function carguee(m: Maillage, l: number, y: number, z: number): void {
  const N = 14
  const r = (i: number) => 0.075 + 0.045 * Math.abs(sin(i * 1.9)) + (i === 0 || i === N ? -0.03 : 0)
  for (let i = 0; i < N; i++) {
    const [a, b] = [(i / N - 0.5) * l, ((i + 1) / N - 0.5) * l]
    m.poutre([a, y - r(i) * 1.05, z + 0.02], [b, y - r(i + 1) * 1.05, z + 0.02], r(i), MAT.TISSU, i % 5 === 2 ? GARANCE : nuancer(LIN, 0.88 + (i % 3) * 0.06), 9, r(i + 1))
    if (i % 2) m.poutre([a - 0.015, y - r(i), z + 0.02], [a + 0.015, y - r(i), z + 0.02], r(i) + 0.025, MAT.UNI, CHANVRE, 9)
  }
}
/** le mât, sa vergue et tout ce qui les tient */
function greer(m: Maillage, o: { h: number; z: number; y0: number; l: number; bau: number; av: V3; ar: V3; bas: number; tendue: boolean }): void {
  const { h, z, l } = o
  m.poutre([0, o.y0, z], [0, h, z], 0.085, MAT.BOIS, PIN, 9, 0.055)
  m.sphere(0, h + 0.03, z, 0.07, MAT.BRONZE, C.or, 8)
  const yv = h - 0.45
  for (const s of [-1, 1]) m.poutre([0, yv, z + 0.1], [(s * l) / 2 + s * 0.12, yv + 0.05, z + 0.1], 0.055, MAT.BOIS, nuancer(PIN, 0.8), 7, 0.03)
  for (let i = 0; i < 3; i++) m.poutre([-0.09, yv - 0.05 + i * 0.045, z + 0.05], [0.09, yv - 0.05 + i * 0.045, z + 0.05], 0.09, MAT.UNI, CHANVRE, 8)
  if (o.tendue) voile(m, l, yv - 0.03, o.bas, z + 0.16, 0.95)
  else carguee(m, l, yv - 0.03, z + 0.1)
  brin(m, [0, h - 0.05, z], o.av, 0.014)
  brin(m, [0, h - 0.05, z], o.ar, 0.014)
  for (const s of [-1, 1]) {
    for (const d of [-0.55, 0, 0.45]) brin(m, [s * o.bau, o.y0 + 0.26, z - 0.25 + d], [0, h - 0.25, z], 0.012)
    brin(m, [(s * l) / 2, yv + 0.05, z + 0.1], [0, h, z], 0.009)
    brin(m, [(s * l) / 2, yv, z + 0.1], [s * o.bau * 0.9, o.y0 + 0.2, z - 1.6], 0.009)
  }
}

export const MARCHAND: Gabarit = {
  l: 4.6, w: 1.05, quille: -0.55, galbe: 0.36, virures: 8,
  bord: (q) => 0.64 + Math.pow(Math.abs(q), 3) * (q < 0 ? 1.25 : 1),
  teinte: (j) => (j < 4 ? POIX : j === 6 ? P.bleu : j === 7 ? GARANCE : PIN),
}
/** le navire rond, qui porte l'huile et le grain ; à quai, sa voile est carguée */
export function navire(tendue = true): Maillage {
  const m = new Maillage(6)
  const g = MARCHAND
  coque(m, g)
  ponter(m, g, 0.47, -0.82, 0.82)
  oeil(m, g, 0.78, 0.8, 0.12)
  eventail(m, g.bord(-1) - 0.1, -g.l + 0.05, 0.9, GARANCE)
  m.poutre([0, g.bord(1) - 0.1, g.l], [0, g.bord(1) + 0.5, g.l + 0.12], 0.075, MAT.BOIS, nuancer(PIN, 0.8), 7, 0.05)
  gouverne(m, 0.62, 0.95, -3.7)
  greer(m, { h: 5.1, z: 0.2, y0: 0.45, l: 3.7, bau: 0.98, av: [0, 1.75, 4.55], ar: [0, 1.85, -4.4], bas: 1.65, tendue })
  // l'écoutille, sa claie, et la cargaison calée derrière le mât
  m.boite(0, 0.47, 1.25, 0.95, 0.1, 0.95, MAT.BOIS, nuancer(PIN, 0.7))
  for (let i = 0; i < 6; i++) m.boite(-0.38 + i * 0.152, 0.57, 1.25, 0.07, 0.03, 0.85, MAT.BOIS, PIN)
  for (const [x, z, k] of [[-0.32, -1.45, 0.42], [0.26, -1.42, 0.46], [-0.05, -0.92, 0.44]]) {
    m.boite(x, 0.47, z, k * 0.94, k * 0.86, k * 0.94, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3))
    for (const h of [0.05, 0.75]) m.boite(x, 0.47 + k * h, z, k, k * 0.13, k, MAT.BOIS, C.boisSombre)
  }
  for (let i = 0; i < 8; i++) jarre(m, -0.5 + (i % 4) * 0.33, 0.47, -0.45 + Math.floor(i / 4) * 0.28, 0.85)
  for (const [x, z] of [[0.5, 2.2], [0.2, 2.35], [0.36, 2.02]]) sac(m, x, 0.47, z)
  // une glène au pied du mât, et l'ancre de pierre à la proue
  m.tour(-0.35, 0.47, 0.5, [[0.17, 0], [0.18, 0.05], [0.16, 0.1], [0.08, 0.1], [0.07, 0]], 12, MAT.CHAUME, CHANVRE)
  m.boite(0.18, 0.5, 3.1, 0.34, 0.14, 0.42, MAT.PIERRE, C.pierreSombre)
  m.poutre([-0.35, 0.62, 3.1], [0.6, 0.62, 3.1], 0.035, MAT.BOIS, PIN, 5)
  return m
}

const TRIERE: Gabarit = {
  l: 5.9, w: 0.74, quille: -0.45, galbe: 0.42, virures: 8,
  bord: (q) => 0.62 + Math.pow(Math.abs(q), 5) * (q < 0 ? 1.5 : 0.75),
  teinte: (j) => (j < 4 ? POIX : j === 5 ? C.or : j > 5 ? P.bleu : GARANCE),
}
/** la trière : longue, basse, un bec de bronze et trois rangs de rames. `nue`, elle est au sec sous sa loge */
export function triere(m = new Maillage(7), nue = false): Maillage {
  const g = TRIERE
  coque(m, g, nue ? 13 : 24)
  oeil(m, g, 0.83, 0.72, 0.13)
  eventail(m, g.bord(-1) - 0.15, -g.l + 0.05, 1.15, GARANCE)
  // l'éperon à trois lames, et l'étrave en volute
  m.poutre([0, -0.02, g.l * 0.9], [0, -0.05, g.l + 0.5], 0.17, MAT.BRONZE, C.bronze, 9, 0.12)
  for (const y of [-0.15, -0.03, 0.09]) m.boite(0, y - 0.025, g.l + 0.68, 0.3, 0.05, 0.5, MAT.BRONZE, nuancer(C.bronze, 1.15), true)
  m.boite(0, -0.2, g.l + 0.68, 0.055, 0.36, 0.5, MAT.BRONZE, C.bronze)
  for (let i = 0; i < 9; i++) {
    const p = (u: number): V3 => [0, g.bord(1) - 0.1 + sin(u * 2.6) * 0.55, g.l + 0.08 - (1 - cos(u * 2.6)) * 0.17]
    m.poutre(p(i / 9), p((i + 1) / 9), 0.06 - i * 0.003, MAT.BOIS, C.or, 6, 0.057 - i * 0.003)
  }
  // la caisse de rames, que portent des consoles
  const [z0, z1] = [-3.6, 3.6]
  for (const s of [-1, 1]) {
    m.boite(s * 0.84, 0.5, 0, 0.16, 0.2, z1 - z0, MAT.BOIS, GARANCE, true)
    m.boite(s * 0.85, 0.7, 0, 0.2, 0.035, z1 - z0 + 0.1, MAT.BOIS, C.or, true)
    for (let i = 0; i < 17; i++) {
      const z = z0 + 0.25 + i * 0.44
      m.poutre([s * 0.6, 0.12, z], [s * 0.84, 0.5, z], 0.022, MAT.BOIS, C.boisSombre, 4)
      // au mouillage, les rames traînent le long du bord
      if (!nue) for (let r = 0; r < 3; r++) {
        const y = [0.58, 0.32, 0.1][r]
        const x = [0.92, 0.75, 0.7][r]
        const l = 1.2 - r * 0.12
        const b: V3 = [s * (x + 0.34), -0.12 + (2 - r) * 0.05, z + r * 0.13 - l]
        m.sphere(s * x, y, z + r * 0.13, 0.045, MAT.UNI, C.noir, 6)
        m.poutre([s * x, y, z + r * 0.13], b, 0.014, MAT.BOIS, PIN, 4)
        m.poutre(b, [b[0] + s * 0.05, b[1] - 0.05, b[2] - 0.26], 0.018, MAT.BOIS, LIN, 4, 0.045)
      }
    }
    // les boucliers de l'équipage
    for (let i = 0; i < (nue ? 0 : 9); i++) {
      const z = -3 + i * 0.75
      m.poutre([s * 0.9, 0.92, z], [s * 0.95, 0.93, z], 0.2, MAT.BRONZE, C.bronze, 16, 0.18)
      m.poutre([s * 0.94, 0.93, z], [s * 0.965, 0.93, z], 0.135, MAT.UNI, [P.bleu, GARANCE, C.creme][i % 3], 14, 0.125)
      m.sphere(s * 0.965, 0.93, z, 0.035, MAT.BRONZE, C.or, 6)
    }
  }
  // la pavesade où l'on accroche les boucliers
  if (!nue) for (const s of [-1, 1]) {
    m.boite(s * 0.88, 0.73, -0.1, 0.035, 0.3, z1 - z0 - 0.5, MAT.BOIS, nuancer(PIN, 0.75), true)
    m.boite(s * 0.88, 1.03, -0.1, 0.07, 0.04, z1 - z0 - 0.4, MAT.BOIS, C.or, true)
  }
  // les bancs entre les deux passavants
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) m.boite(s * 0.52, 0.7, z0 + 0.15 + i * 0.3, 0.46, 0.035, 0.27, MAT.BOIS, nuancer(PIN, 0.9 + m.rnd() * 0.25), true)
  for (let i = 0; i < 14; i++) m.boite(0, 0.42, z0 + 0.4 + i * 0.5, 0.7, 0.04, 0.16, MAT.BOIS, nuancer(PIN, 0.8), true)
  ponter(m, g, 0.72, 0.62, 0.9)
  ponter(m, g, 0.72, -0.9, -0.62)
  if (nue) return m
  gouverne(m, 0.5, 0.95, -4.7)
  greer(m, { h: 4.3, z: 0.4, y0: 0.4, l: 2.9, bau: 0.8, av: [0, 1.4, 5.7], ar: [0, 2, -5.6], bas: 1.4, tendue: false })
  // la tente du triérarque
  for (const s of [-1, 1]) for (const z of [-4.6, -3.8]) m.poutre([s * 0.36, 0.7, z], [s * 0.36, 1.45, z], 0.022, MAT.BOIS, PIN, 5)
  for (const s of [-1, 1]) m.quad([0, 1.66, -4.7], [0, 1.66, -3.7], [s * 0.44, 1.4, -3.7], [s * 0.44, 1.4, -4.7], MAT.TISSU, GARANCE)
  return m
}

const BARQUE: Gabarit = {
  l: 1.75, w: 0.5, quille: -0.22, galbe: 0.38, virures: 6,
  bord: (q) => 0.28 + Math.pow(Math.abs(q), 2.4) * 0.3,
  teinte: (j) => (j === 5 ? P.bleu : j < 2 ? POIX : nuancer(PIN, 0.95)),
}
/** la barque du pêcheur, ses bancs, sa ligne et ses paniers */
export function barque(m = new Maillage(8)): Maillage {
  const g = BARQUE
  coque(m, g, 14)
  oeil(m, g, 0.66, 0.72, 0.055)
  for (const q of [-0.5, 0, 0.45]) m.boite(0, 0.17, q * g.l, flanc(g, q, 0.9, 1)[0] * 1.9, 0.04, 0.2, MAT.BOIS, PIN, true)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) m.poutre(flanc(g, -0.7 + i * 0.28, j / 3 + 0.05, s, 0.9), flanc(g, -0.7 + i * 0.28, (j + 1) / 3, s, 0.9), 0.016, MAT.BOIS, nuancer(PIN, 0.7), 4)
  for (const s of [-1, 1]) {
    m.poutre([s * 0.16, 0.24, -1.35], [s * 0.3, 0.26, 1.05], 0.018, MAT.BOIS, PIN, 5)
    m.poutre([s * 0.3, 0.26, 1.05], [s * 0.32, 0.26, 1.45], 0.02, MAT.BOIS, PIN, 5, 0.06)
  }
  // le filet en tas, le panier et sa prise
  m.galbe(0.04, -0.06, -0.42, [[0.26, 0], [0.24, 0.12], [0.12, 0.2], [0, 0.21]], 9, MAT.CHAUME, hex('#8d7a58'))
  for (let i = 0; i < 5; i++) m.sphere(0.04 + cos(i * 1.3) * 0.2, 0.06 + (i % 2) * 0.05, -0.42 + sin(i * 1.3) * 0.2, 0.045, MAT.UNI, C.argile, 6)
  paniers(m, 0, -0.08, 0.42, 0.8)
  return m
}

// ── Les petites choses du rivage ─────────────────────────────────────────────

/** une amphore de cargaison, plus sobre que celles de l'étal */
export function jarre(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const t = nuancer([C.argile, P.terre, P.rose][Math.floor(m.rnd() * 3)], 0.8 + m.rnd() * 0.3)
  m.tour(x, y, z, [[0.04 * k, 0], [0.12 * k, 0.17 * k], [0.13 * k, 0.29 * k], [0.05 * k, 0.4 * k], [0.05 * k, 0.48 * k], [0.075 * k, 0.5 * k], [0, 0.49 * k]], 8, MAT.UNI, t)
  for (const s of [-1, 1]) m.poutre([x + s * 0.05 * k, y + 0.47 * k, z], [x + s * 0.11 * k, y + 0.33 * k, z], 0.013 * k, MAT.UNI, t, 4)
}
export function sac(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const t = nuancer(C.stucOcre, 0.75 + m.rnd() * 0.2)
  m.galbe(x, y, z, [[0.15 * k, 0], [0.19 * k, 0.09 * k], [0.16 * k, 0.24 * k], [0.05 * k, 0.32 * k], [0.09 * k, 0.4 * k]], 9, MAT.TISSU, t, 0.85, 2)
  m.tour(x, y + 0.31 * k, z, [[0.06 * k, 0], [0.065 * k, 0.015], [0.06 * k, 0.03]], 8, MAT.UNI, CHANVRE)
}
/** un panier de poissons, têtes et queues mêlées */
export function paniers(m: Maillage, x: number, y: number, z: number, k = 1): void {
  m.tour(x, y, z, [[0.14 * k, 0], [0.22 * k, 0.2 * k], [0.24 * k, 0.21 * k], [0.21 * k, 0.21 * k], [0.18 * k, 0.12 * k]], 12, MAT.CHAUME, nuancer(C.chaume, 0.8))
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const r = 0.05 * Math.sqrt(i) * k
    poisson(m, [x + cos(a) * r, y + (0.18 + (i % 3) * 0.025) * k, z + sin(a) * r], a * 1.7, 0.16 * k)
  }
}
export function poisson(m: Maillage, p: V3, a: number, l: number, debout = false): void {
  const d: V3 = debout ? [0, -1, 0] : [cos(a), 0.12, sin(a)]
  const q = (u: number): V3 => [p[0] + d[0] * u * l, p[1] + d[1] * u * l, p[2] + d[2] * u * l]
  const t = nuancer([126, 142, 150], 0.8 + m.rnd() * 0.4)
  m.poutre(q(-0.5), q(-0.1), l * 0.06, MAT.BRONZE, t, 5, l * 0.15)
  m.poutre(q(-0.1), q(0.4), l * 0.15, MAT.BRONZE, t, 5, l * 0.03)
  m.poutre(q(0.38), q(0.58), l * 0.02, MAT.BRONZE, t, 3, l * 0.12)
}
/** une mouette au repos */
export function posee(m: Maillage, x: number, y: number, z: number, a: number): void {
  m.dans(x, y, z, a, () => {
    const b: Teinte = [226, 224, 214]
    for (const s of [-1, 1]) m.poutre([s * 0.025, 0, 0], [s * 0.025, 0.07, 0], 0.006, MAT.UNI, [190, 130, 60], 4)
    m.sphere(0, 0.115, 0, 0.062, MAT.UNI, b, 8, 0.05)
    m.poutre([0, 0.12, 0.02], [0, 0.11, -0.17], 0.052, MAT.UNI, [150, 156, 160], 7, 0.012)
    m.sphere(0, 0.185, 0.055, 0.036, MAT.UNI, b, 7)
    m.poutre([0, 0.182, 0.085], [0, 0.172, 0.135], 0.011, MAT.UNI, [206, 150, 60], 4, 0.003)
  })
}

// ── Les pièces mobiles ───────────────────────────────────────────────────────

/** l'os des pièces qui s'inclinent autour de X, de l'angle rangé dans la case de la marche (voir `machine`) */
const CHARNIERE = 18

/** la planche, articulée sur le quai : longue de 1, elle part vers +Z */
function planche(): Maillage {
  const m = new Maillage(1)
  m.os = CHARNIERE
  for (const x of [-0.2, 0, 0.2]) m.boite(x, 0, 0.5, 0.19, 0.03, 1, MAT.BOIS, nuancer(PIN, x ? 1 : 0.85), true)
  for (let i = 1; i < 7; i++) m.boite(0, 0.03, i / 7, 0.58, 0.018, 0.03, MAT.BOIS, C.boisSombre)
  for (const x of [-0.24, 0.24]) m.boite(x, -0.035, 0.5, 0.04, 0.035, 0.98, MAT.BOIS, C.boisSombre, true)
  return m
}
/** une amarre qui pend, longue de 1 elle aussi */
function amarre(): Maillage {
  const m = new Maillage(1)
  m.os = CHARNIERE
  const p = (u: number): V3 => [0, -0.28 * u * (1 - u), u]
  for (let i = 0; i < 9; i++) m.poutre(p(i / 9), p((i + 1) / 9), 0.009, MAT.UNI, CHANVRE, 5)
  m.tour(0, -0.03, 0, [[0.055, 0], [0.066, 0.015], [0.055, 0.03]], 8, MAT.UNI, CHANVRE)
  return m
}
const GRUE = { x: 2.6, z: 7.65, y: 0.35, h: 3.9, portee: 2.95 }
/** ce qui pivote : le mât, la flèche, les haubans et le contrepoids */
function fleche(): Maillage {
  const m = new Maillage(1)
  const { h, portee } = GRUE
  m.poutre([0, 0.12, 0], [0, h, 0], 0.13, MAT.BOIS, C.bois, 10, 0.1)
  for (const y of [0.5, 1.65, h - 0.7]) m.tour(0, y, 0, [[0.135, 0], [0.15, 0.03], [0.135, 0.07]], 10, MAT.BRONZE, C.bronze)
  const [ar, bout]: V3[] = [[0, h - 0.85, -1], [0, h + 0.35, portee]]
  for (const s of [-1, 1]) m.poutre([s * 0.13, ar[1], ar[2]], [s * 0.05, bout[1], bout[2] + 0.12], 0.06, MAT.BOIS, C.boisClair, 7, 0.045)
  for (let i = 0; i < 6; i++) {
    const u = 0.1 + i * 0.16
    m.poutre([-0.14, ar[1] + (bout[1] - ar[1]) * u, ar[2] + (bout[2] - ar[2]) * u], [0.14, ar[1] + (bout[1] - ar[1]) * u, ar[2] + (bout[2] - ar[2]) * u], 0.03, MAT.BOIS, C.boisSombre, 5)
  }
  // la contrefiche et les haubans
  m.poutre([0, 1.9, 0], [0, h - 0.05, 1.45], 0.055, MAT.BOIS, C.bois, 6)
  m.poutre([0, h, 0], [0, h + 0.8, 0], 0.07, MAT.BOIS, C.bois, 7)
  brin(m, [0, h + 0.75, 0], bout, 0.016)
  brin(m, [0, h + 0.75, 0], ar, 0.016)
  m.boite(0, h - 1.55, -1, 0.5, 0.6, 0.42, MAT.PIERRE, C.pierreSombre, true)
  for (const s of [-1, 1]) brin(m, [s * 0.15, h - 0.95, -1], [s * 0.2, ar[1], -1], 0.014)
  const poulie = (y: number, z: number) => {
    m.poutre([-0.05, y, z], [0.05, y, z], 0.13, MAT.BOIS, C.boisSombre, 14)
    m.poutre([-0.08, y, z], [0.08, y, z], 0.03, MAT.BRONZE, C.bronze, 7)
  }
  poulie(bout[1] - 0.05, portee)
  poulie(h - 0.25, 0.22)
  brin(m, [0, bout[1] + 0.08, portee], [0, h - 0.12, 0.22], 0.014)
  brin(m, [0, h - 0.3, 0.33], [0, 0.4, 0.16], 0.014)
  return m
}
/** le palan : une corde longue de 1 qu'on étire, et la caisse dans son élingue */
function filin(): Maillage {
  const m = new Maillage(1)
  m.poutre([0, 0, 0], [0, -1, 0], 0.006, MAT.UNI, CHANVRE, 4)
  return m
}
function elingue(pleine: boolean): Maillage {
  const m = new Maillage(1)
  m.sphere(0, 0, 0, 0.05, MAT.BRONZE, C.bronze, 7)
  if (!pleine) {
    for (let i = 0; i < 4; i++) brin(m, [0, 0, 0], [cos(i * 1.57) * 0.06, -0.42, sin(i * 1.57) * 0.06], 0.012)
    return m
  }
  m.boite(0, -0.98, 0, 0.53, 0.52, 0.53, MAT.BOIS, C.boisClair, true)
  for (const y of [-0.98, -0.53]) m.boite(0, y, 0, 0.58, 0.08, 0.58, MAT.BOIS, C.boisSombre, true)
  for (const u of [-0.27, 0.27]) for (const v of [-0.27, 0.27]) {
    m.boite(u, -0.98, v, 0.07, 0.52, 0.07, MAT.BOIS, C.bois)
    brin(m, [u, -0.46, v], [0, 0, 0], 0.013)
  }
  return m
}
/** les ailes du moulin, modelées dans le plan YZ : elles tournent autour de X */
function ailes(): Maillage {
  const m = new Maillage(1)
  m.os = CHARNIERE
  m.poutre([-1.1, 0, 0], [0.16, 0, 0], 0.1, MAT.BOIS, C.boisSombre, 8)
  m.sphere(0.16, 0, 0, 0.13, MAT.BRONZE, C.bronze, 9)
  for (let i = 0; i < 6; i++) {
    const t = (i * PI) / 3
    const [u, v]: [V3, V3] = [[0, cos(t), sin(t)], [0, -sin(t), cos(t)]]
    const p = (l: number, k: number, e = 0): V3 => [e, u[1] * l + v[1] * k, u[2] * l + v[2] * k]
    m.poutre(p(0, 0), p(2.35, 0), 0.045, MAT.BOIS, C.boisSombre, 6, 0.028)
    for (let j = 0; j < 5; j++) m.poutre(p(0.55 + j * 0.42, 0), p(0.55 + j * 0.42, 0.24 + j * 0.09), 0.013, MAT.BOIS, C.bois, 4)
    // la toile, gonflée, amarrée au bras suivant
    const q = (a: number, b: number) => p(0.45 + a * 1.75, b * (0.22 + a * 0.42), 0.02 + sin(b * PI) * 0.1 + a * b * 0.06)
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) m.quad(q(a / 4, b / 3), q((a + 1) / 4, b / 3), q((a + 1) / 4, (b + 1) / 3), q(a / 4, (b + 1) / 3), MAT.TISSU, nuancer(LIN, i % 2 ? 0.95 : 1.03))
    brin(m, p(2.3, 0), [0, cos(t + PI / 3) * 2.3, sin(t + PI / 3) * 2.3], 0.01)
    brin(m, p(2.3, 0), [0.9, 0, 0], 0.008)
  }
  m.poutre([0, 0, 0], [0.9, 0, 0], 0.03, MAT.BOIS, C.bois, 6)
  return m
}

/** les modèles à enregistrer auprès du moteur */
export const PIECES: [string, () => Maillage][] = [
  ['navire', () => navire()], ['navireQuai', () => navire(false)], ['triere', () => triere()], ['barque', () => barque()], ['planche', planche], ['amarre', amarre],
  ['fleche-grue', fleche], ['filin', filin], ['elingue', () => elingue(true)], ['crochet', () => elingue(false)], ['ailes', ailes],
]

// ── La mise en place ─────────────────────────────────────────────────────────

type Coque = 'navireQuai' | 'triere' | 'barque'
interface Mouillage {
  k: Coque
  x: number
  z: number
  a: number
  e: number
}
/** ce qui flotte au port, par niveau, dans le repère du port */
export const FLOTTE: Mouillage[][] = [
  [],
  [{ k: 'barque', x: -1.45, z: 3.1, a: 0, e: 1.1 }, { k: 'barque', x: 1.6, z: 5.2, a: 0.25, e: 1 }],
  [{ k: 'navireQuai', x: -2.45, z: 6.7, a: 0, e: 0.85 }, { k: 'barque', x: 1.75, z: 3.6, a: 0.1, e: 1.05 }, { k: 'barque', x: 5.2, z: 4.4, a: 2.2, e: 1 }],
  [{ k: 'navireQuai', x: -0.98, z: 8.9, a: 0, e: 1 }, { k: 'navireQuai', x: 6.05, z: 8.9, a: 0.1, e: 0.92 }, { k: 'barque', x: -3.6, z: 5.4, a: 0.15, e: 1.05 }],
  [{ k: 'navireQuai', x: -0.98, z: 8.9, a: 0, e: 1 }, { k: 'triere', x: 5.45, z: 10.9, a: 0, e: 1 }, { k: 'barque', x: -3.5, z: 5.4, a: 0.15, e: 1.05 }],
]
/** où la planche touche le navire marchand du niveau `n` : bord en x, z, dessus du bastingage */
export function embarquement(n: number): { bord: number; z: number; y: number } {
  const f = FLOTTE[n][0]
  const p = flanc(MARCHAND, -0.5, 1, 1)
  return { bord: f.x + p[0] * f.e, z: f.z + p[2] * f.e, y: Y_EAU + p[1] * f.e }
}
/** les amarres : du bollard au navire `i` (point de sa coque) */
const AMARRES: [bollard: V3, i: number, q: number, s: number][][] = [
  [],
  [[[-0.62, 0.72, 3.6], 0, 0.8, 1], [[0.62, 0.72, 4.4], 1, -0.8, -1]],
  [[[-0.72, 0.72, 2.6], 0, -0.93, 1], [[-0.72, 0.72, 8.3], 0, 0.5, 1], [[0.95, 0.72, 2.2], 1, -0.85, -1]],
  [[[-1.9, 0.72, 3.4], 0, -0.95, -1], [[5.5, 0.72, 3.4], 1, -0.95, -1], [[1.75, 0.72, 9.3], 0, 0.5, 1], [[3.45, 0.72, 9.3], 1, 0.5, -1], [[-4, 0.72, 3.4], 2, -0.85, -1]],
  [[[-1.9, 0.72, 3.4], 0, -0.95, -1], [[1.75, 0.72, 9.3], 0, 0.5, 1], [[3.45, 0.72, 9.3], 1, 0.3, -1], [[3.5, 0.72, 3.7], 1, -0.95, -1], [[-4, 0.72, 3.4], 2, -0.85, -1]],
]
const GABARITS = { navireQuai: MARCHAND, triere: TRIERE, barque: BARQUE }

/** durée d'un tour de grue ; le grutier hale aussi longtemps */
export const TOUR_DE_GRUE = 26

type Poser = (cle: string, x: number, y: number, z: number, lacet: number, teinte: readonly number[], k: number, phase?: number, marche?: number) => void
const BLANC = [1, 1, 1]
const local = (l: { x: number; z: number; lacet: number }) => {
  const [c, s] = [cos(l.lacet), sin(l.lacet)]
  return (x: number, z: number): [number, number] => [l.x + x * c + z * s, l.z - x * s + z * c]
}

/** `grue` : temps de travail cumulé du grutier, en secondes ; elle s'arrête quand il part */
export function animerRivage(port: number, ferme: number, t: number, grue: number, poser: Poser): void {
  const houle = (x: number, z: number) => Y_EAU + Math.sin(t * 0.9 + x * 0.3 + z * 0.2) * 0.07
  if (port > 0) {
    const l = LIEUX.port
    const M = local(l)
    const flotte = FLOTTE[port]
    for (const f of flotte) {
      const [x, z] = M(f.x, f.z)
      poser(f.k, x, houle(x, z), z, f.a + l.lacet, BLANC, f.e)
    }
    // une pièce tendue de `a` (fixe) à `b` (qui monte et descend)
    const tendre = (cle: string, a: V3, b: V3) => {
      const [x0, z0] = M(a[0], a[2])
      const [x1, z1] = M(b[0], b[2])
      const d = Math.hypot(x1 - x0, b[1] - a[1], z1 - z0)
      poser(cle, x0, a[1], z0, Math.atan2(x1 - x0, z1 - z0), BLANC, d, 0, Math.asin((b[1] - a[1]) / d))
    }
    const surCoque = (i: number, q: number, s: number): V3 => {
      const f = flotte[i]
      const p = flanc(GABARITS[f.k], q, 0.97, s)
      const [wx, wz] = M(f.x, f.z)
      return [f.x + (p[0] * cos(f.a) + p[2] * sin(f.a)) * f.e, houle(wx, wz) + p[1] * f.e, f.z + (-p[0] * sin(f.a) + p[2] * cos(f.a)) * f.e]
    }
    for (const [b, i, q, s] of AMARRES[port]) tendre('amarre', b, surCoque(i, q, s))
    if (port >= 2) {
      const e = embarquement(port)
      const [x, z] = M(flotte[0].x, flotte[0].z)
      tendre('planche', [port >= 3 ? 1.62 : -0.86, 0.35, e.z], [e.bord - 0.16, e.y + houle(x, z) - Y_EAU + 0.05, e.z])
    }
    if (port >= 3) {
      const p = surCoque(1, port >= 4 ? -0.74 : -0.6, -1)
      tendre('planche', [3.6, 0.35, p[2]], [p[0] + 0.12, p[1] + 0.06, p[2]])
      // descendre au navire, hisser, pivoter, poser sur le quai, revenir à vide
      const u = grue % TOUR_DE_GRUE
      const tourne = lisse(9, 14.5, u) - lisse(20.5, 25.5, u)
      const a = l.lacet - 1.55 - tourne * 1.82
      const [gx, gz] = M(GRUE.x, GRUE.z)
      poser('fleche-grue', gx, GRUE.y, gz, a, BLANC, 1)
      const [hx, hz] = [gx + sin(a) * GRUE.portee, gz + cos(a) * GRUE.portee]
      const haut = GRUE.y + GRUE.h + 0.22
      const repos = 2.75
      const surPont = 1.05
      const surQuai = GRUE.y + 0.99
      const y = repos - (repos - surPont) * (lisse(0, 3, u) - lisse(4.5, 9, u)) - (repos - surQuai) * (lisse(14.5, 18, u) - lisse(19.3, 21, u))
      const pleine = u > 3.8 && u < 19
      poser('filin', hx, haut, hz, a, BLANC, haut - y)
      poser(pleine ? 'elingue' : 'crochet', hx, y, hz, a, BLANC, 1)
      // la caisse reste à quai jusqu'au tour suivant
      if (!pleine && (u >= 19 || (u < 2 && grue > TOUR_DE_GRUE))) {
        const b = l.lacet - 1.55 - 1.82
        poser('elingue', gx + sin(b) * GRUE.portee, surQuai, gz + cos(b) * GRUE.portee, b, BLANC, 1)
      }
    }
  }
  if (ferme >= 3) {
    const l = LIEUX.ferme
    const [x, z] = local(l)(MOULIN.x + sin(MOULIN.a) * 1.62, MOULIN.z + cos(MOULIN.a) * 1.62)
    poser('ailes', x, MOULIN.y[ferme], z, l.lacet + MOULIN.a - PI / 2, BLANC, ferme >= 4 ? 1.12 : 1, 0, (t * 0.5) % (2 * PI))
  }
}
/** le moulin de la ferme : pied, orientation, hauteur de l'arbre selon le niveau */
export const MOULIN = { x: -1.6, z: 4.2, a: 0.35, y: [0, 0, 0, 3.6, 4.7] }
/** où se tient le grutier, dans le repère du monde */
export const TREUIL = local(LIEUX.port)(2.8, 8.75)
