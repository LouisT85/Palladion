import { C, hex, MAT, Maillage, type Teinte } from '../maillage'
import { cross, lisse, norm, sub, type V3 } from '../maths'
import { LIEUX, Y_EAU } from '../terrain'
import { ancre, aplat, aviron, ballot, cedres, CHANVRE, corde, disque, GARANCE, glene, LIN, lingots, nappe, pendre, PIN, pithos, POIX, rapiecer, tasDeFilet, tourne, tube, vase } from './armement'
import { meler, nuancer, P, PI, cos, sin } from './commun'

/*
 * CE QUI FLOTTE, CE QUI PEND, CE QUI TOURNE. Un édifice est un bloc figé ; ces
 * pièces-ci sont des exemplaires, reposés à chaque image par `animerRivage`.
 */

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

/** le même point, soulevé de `e` au-dessus du bordé */
const surBord = (g: Gabarit, q: number, v: number, s: number, e: number): V3 => {
  const n = dehors(g, q, v, s)
  const p = flanc(g, q, v, s)
  return [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e]
}
const dehors = (g: Gabarit, q: number, v: number, s: number): V3 => {
  const n = norm(cross(sub(flanc(g, q + 0.02, v, s), flanc(g, q - 0.02, v, s)), sub(flanc(g, q, v + 0.05, s), flanc(g, q, v - 0.05, s))))
  return n[0] * s < 0 ? [-n[0], -n[1], -n[2]] : n
}

/** une coque bordée à clins : chaque virure recouvre un peu la suivante, et court d'un seul fil de la poupe à la proue */
function coque(m: Maillage, g: Gabarit, sections = 20): void {
  const Q = Array.from({ length: sections + 1 }, (_, i) => (i / sections) * 2 - 1)
  for (const s of [-1, 1]) {
    // vu du large, la proue est à droite par bâbord, à gauche par tribord
    const O = s < 0 ? Q : [...Q].reverse()
    const D = [...O].reverse()
    const ligne = (l: number[], v: number, e: number, k = 1): V3[] => l.map((q): V3 => { const p = flanc(g, q, v, s, k); return [p[0] + e * s, p[1], p[2]] })
    for (let j = 0; j < g.virures; j++) {
      const [v0, v1] = [j / g.virures, (j + 1) / g.virures]
      const bas = ligne(O, v0, j ? 0.024 : 0)
      const haut = ligne(O, v1, 0)
      const lame = ((j * 3 + (s > 0 ? 5 : 0)) % 8) * 0.24
      const uv = (i: number, r: number): [number, number] => [O[i] * g.l + j * 1.37, lame + (r ? 0.226 : 0.014)]
      const t = g.teinte(j)
      nappe(m, [bas, haut], MAT.BOIS, (i, r) => {
        // la carène verdit à la flottaison, le sel blanchit juste au-dessus
        const y = (r ? haut : bas)[i][1]
        const c = nuancer(t, (0.86 + (((i * 5 + j * 3) >> 2) * 37 % 10) * 0.03) * (r ? 1.04 : 0.86))
        return y < 0.05 ? meler(c, [52, 62, 40], 0.45) : y < 0.2 ? meler(c, [150, 144, 126], 0.22) : c
      }, { uv })
      if (j) nappe(m, [ligne(O, v0, -0.002), bas], MAT.BOIS, nuancer(t, 0.42))
    }
    nappe(m, [0, 0.34, 0.67, 1].map((v) => ligne(D, v, 0, 0.93)), MAT.BOIS, (i, j) => nuancer(PIN, 0.44 + j * 0.09 + (i % 3) * 0.02), { uv: (i, j) => [D[i] * g.l, j * 0.24 * Math.max(1, Math.round(g.virures / 4))] })
    // le plat-bord : une lisse large, que les mains et les cordages ont arrondie
    const lisse = (e: number, h: number): V3[] => O.map((q): V3 => { const p = flanc(g, q, 1, s); return [s * Math.max(0, Math.abs(p[0]) + e), p[1] + h, p[2]] })
    const tl = nuancer(PIN, 1.12)
    for (const [a, b, k] of [[lisse(0.034, -0.045), lisse(0.044, 0.022), 0.86], [lisse(0.044, 0.022), lisse(-0.062, 0.026), 1.1], [lisse(-0.062, 0.026), lisse(-0.062, -0.04), 0.72]] as [V3[], V3[], number][]) nappe(m, [a, b], MAT.BOIS, (i) => nuancer(tl, k * (0.94 + (i % 4) * 0.035)), { uv: (i, r) => [O[i] * g.l, 0.03 + r * 0.1] })
  }
  // la quille, qui remonte en étrave et en étambot
  tube(m, Q.map((q): V3 => [0, flanc(g, q, 0, 1)[1], flanc(g, q, 0, 1)[2]]), 0.05, MAT.BOIS, POIX, 5)
  for (const q of [-1, 1]) tube(m, [0, 0.25, 0.5, 0.75, 1.03].map((v): V3 => [0, flanc(g, q, v, 1)[1], flanc(g, q, v, 1)[2] + q * 0.02]), 0.062, MAT.BOIS, nuancer(PIN, 0.82), 6)
}
/** les membrures qu'on voit du dedans quand rien ne ponte la coque */
function membrures(m: Maillage, g: Gabarit, q0: number, q1: number, nb: number, v0 = 0.04): void {
  for (let i = 0; i <= nb; i++) for (const s of [-1, 1]) tube(m, [v0, 0.3, 0.62, 0.97].map((v) => flanc(g, q0 + ((q1 - q0) * i) / nb, v, s, 0.9)), 0.019, MAT.BOIS, nuancer(PIN, 0.74), 4)
}
/** une frise de vagues peinte au bordé, entre les hauteurs `v0` et `v1` ; elles courent toutes vers la proue */
function frise(m: Maillage, g: Gabarit, v0: number, v1: number, q0: number, q1: number, nb: number, t: Teinte): void {
  const c: [number, number][] = [[0, 0], [0.98, 0], [0.98, 0.1], [0.72, 0.34], [0.66, 0.62], [0.74, 0.84], [0.9, 0.8], [0.86, 0.98], [0.62, 1], [0.4, 0.78], [0.24, 0.42]]
  for (const s of [-1, 1]) for (let i = 0; i < nb; i++) {
    const o = m.n
    for (const [u, v] of c) {
      const [q, h] = [q0 + ((q1 - q0) * (i + u)) / nb, v0 + (v1 - v0) * v]
      m.sommet(surBord(g, q, h, s, 0.028), dehors(g, q, h, s), t, u, v, MAT.UNI)
    }
    for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [0, 3, 10], [10, 3, 4], [10, 4, 9], [9, 4, 5], [9, 5, 8], [8, 5, 6], [8, 6, 7]]) m.idx.push(o + a, o + (s < 0 ? b : d), o + (s < 0 ? d : b))
  }
}
/** un pont de planches en travers, de `q0` à `q1` : aucune n'est tout à fait à plat, le noir de la cale paraît entre elles */
function ponter(m: Maillage, g: Gabarit, y: number, q0: number, q1: number, pas = 0.16): void {
  const large = (q: number) => flanc(g, q, Math.min(1, (y - g.quille) / (g.bord(q) - g.quille)), 1, 0.95)[0]
  const L = Array.from({ length: 9 }, (_, i) => q0 + ((q1 - q0) * i) / 8)
  nappe(m, [1, -1].map((s) => L.map((q): V3 => [s * large(q), y - 0.028, q * g.l])).reverse().map((r) => [...r].reverse()), MAT.UNI, C.noir)
  for (let q = q0; q < q1; q += pas / g.l) {
    const [a, b] = [q * g.l + 0.007, q * g.l + pas - 0.007]
    const [w0, w1] = [large(q), large(q + pas / g.l)]
    const [h, k] = [y - 0.004 + m.rnd() * 0.01, (m.rnd() - 0.5) * 0.008]
    const t = nuancer(PIN, 0.86 + m.rnd() * 0.36)
    m.quad([-w1, h + k, b], [w1, h - k, b], [w0, h - k, a], [-w0, h + k, a], MAT.BOIS, t, m.rnd() * 3, 0.05)
    m.quad([-w1, h - 0.03, b], [w1, h - 0.03, b], [w1, h - k, b], [-w1, h + k, b], MAT.BOIS, nuancer(t, 0.6))
  }
}
/** l'œil de proue : le navire doit voir où il va */
function oeil(m: Maillage, g: Gabarit, q: number, v: number, r: number): void {
  for (const s of [-1, 1]) {
    const n = dehors(g, q, v, s)
    const o = flanc(g, q, v, s)
    // l'axe de l'œil suit le bordé, vers la proue
    const w = norm(sub(flanc(g, q + 0.03, v, s), flanc(g, q - 0.03, v, s)))
    const h = cross(w, n).map((c) => c * s) as V3
    const en = (a: number, b: number, e: number): V3 => [0, 1, 2].map((d) => o[d] + w[d] * a + h[d] * b + n[d] * e) as V3
    const amande = (k: number, e: number, t: Teinte) => {
      const c = m.sommet(en(0, 0, e + 0.012), n, t, 0, 0, MAT.UNI)
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * 2 * PI
        m.sommet(en(cos(a) * r * 1.75 * k, sin(a) * Math.pow(Math.abs(sin(a)), 0.35) * r * k, e), n, t, 0, 0, MAT.UNI)
        if (i) m.idx.push(c, s < 0 ? c + i + 1 : c + i, s < 0 ? c + i : c + i + 1)
      }
    }
    amande(1.24, 0.03, C.noir)
    amande(1, 0.038, [232, 222, 196])
    disque(m, en(r * 0.1, 0, 0.056), n, r * 0.62, MAT.UNI, P.bleu, 12)
    disque(m, en(r * 0.1, 0, 0.062), n, r * 0.32, MAT.UNI, C.noir, 9)
    disque(m, en(r * 0.24, r * 0.2, 0.067), n, r * 0.09, MAT.UNI, [250, 246, 232], 5)
    // le sourcil, et le fard qui file vers la tempe
    tube(m, [en(-r * 2.1, r * 0.7, 0.03), en(-r, r * 1.45, 0.034), en(r * 0.3, r * 1.62, 0.034), en(r * 1.9, r * 0.95, 0.03)], r * 0.13, MAT.UNI, C.noir, 4)
    tube(m, [en(-r * 1.9, 0, 0.03), en(-r * 3.1, r * 0.2, 0.026)], (u) => r * 0.12 * (1.1 - u), MAT.UNI, C.noir, 4)
  }
}
/** la poupe en éventail, l'aphlaston */
function eventail(m: Maillage, y: number, z: number, k: number, t: Teinte): void {
  for (let i = 0; i < 5; i++) {
    const p = (u: number): V3 => [(i - 2) * 0.012 * u, y + sin(u * (1.5 + i * 0.12)) * (0.95 - i * 0.13) * k, z - 0.12 * k + (1 - cos(u * (2.1 - i * 0.1))) * (0.52 + i * 0.05) * k]
    tube(m, Array.from({ length: 9 }, (_, j) => p(j / 8)), (u) => 0.055 * k * (1 - u * 0.62), MAT.BOIS, (u) => (u > 0.82 ? C.or : i % 2 ? t : meler(C.or, PIN, 0.25)), 5)
  }
  // la ligature de bronze à leur naissance
  tourne(m, 0, y + 0.02 * k, z - 0.11 * k, [[0.085 * k, -0.05 * k], [0.1 * k, 0], [0.085 * k, 0.05 * k]], 9, MAT.BRONZE, C.bronze)
}
/** les deux rames de gouverne */
function gouverne(m: Maillage, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    const [a, b]: V3[] = [[s * x * 0.86, y + 0.55, z + 0.37], [s * (x + 0.2), y - 1.02, z - 0.37]]
    aviron(m, a, b, GARANCE, 1.75, [0, 0.2, 1])
    tube(m, [[s * x * 0.86, y + 0.48, z + 0.34], [s * x * 0.45, y + 0.5, z + 0.36]], 0.018, MAT.BOIS, C.boisSombre, 5)
    // l'estrope qui la tient au bordé
    for (const u of [0.42, 0.47]) tourne(m, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, [[0.034, -0.02], [0.046, 0], [0.034, 0.02]], 6, MAT.UNI, CHANVRE)
  }
}

/** la voile carrée, que le vent creuse : des lés cousus, un ris, et les pièces qu'on y a mises */
function voile(m: Maillage, l: number, haut: number, bas: number, z: number, creux: number): void {
  const [N, M] = [14, 9]
  const q = (u: number, v: number): V3 => {
    const b = Math.pow(Math.max(0, sin(u * PI)), 0.7) * sin(Math.pow(v, 0.8) * PI * 0.86 + 0.12)
    return [(u - 0.5) * l * (1 - 0.1 * v * sin(u * PI)) * (1 + 0.06 * v), haut - (haut - bas) * v - 0.18 * v * Math.pow(Math.abs(u * 2 - 1), 2) + 0.14 * v, z + b * creux]
  }
  for (let i = 0; i < N; i += 2) nappe(m, Array.from({ length: M + 1 }, (_, j) => [0, 1, 2].map((k) => q((i + k) / N, 1 - j / M))), MAT.TISSU, (_, j) => (M - j >= M - 0.5 ? GARANCE : M - j === 3 || M - j === 4 ? nuancer(GARANCE, 1.05) : nuancer(LIN, 0.92 + ((i * 7) % 5) * 0.035)))
  for (let i = 0; i <= N; i += 2) tube(m, Array.from({ length: 7 }, (_, j): V3 => { const p = q(i / N, j / 6); return [p[0], p[1], p[2] + 0.012] }), 0.008, MAT.UNI, CHANVRE, 3)
  rapiecer(m, q, [0.32, 0.66], [0.13, 0.16], hex('#b99f74'))
  rapiecer(m, q, [0.71, 0.2], [0.1, 0.12], hex('#c9ab7c'))
}
/** la même, carguée : ses rabans la serrent à la vergue, elle bouffe entre eux */
function carguee(m: Maillage, l: number, y: number, z: number): void {
  const B = Math.round(l / 0.46)
  const [N, M] = [B * 5, 8]
  const g = m.rnd() * 9
  const p = (i: number, j: number): V3 => {
    const u = i / 5
    const [f, b] = [Math.pow(Math.abs(sin(u * PI)), 0.75), Math.min(B - 1, Math.floor(u))]
    // un seul ventre pend, mal serré ; les autres font un boudin
    const bouffe = b === Math.floor(B * 0.6) ? 1.15 : 0.34 + 0.16 * sin(b * 2.3 + g)
    const [h, r] = [0.075 + 0.11 * f * bouffe, 0.072 + 0.04 * f]
    const a = (j / M) * 2 * PI
    const pli = 1 + 0.13 * sin(u * 13 + a * 2 + g) * f
    return [(i / N - 0.5) * l, y - h * 0.86 - h * cos(a) * (1 + (cos(a) > 0 ? 0.5 * f * bouffe : 0)), z + 0.02 + r * sin(a) * pli]
  }
  nappe(m, Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N + 1 }, (_, i) => p(i, j))), MAT.TISSU, (i) => { const b = Math.floor((i - 0.5) / 5); return b % 4 === 1 ? nuancer(GARANCE, 1.06) : nuancer(LIN, 0.82 + ((b * 7 + 3) % 5) * 0.045) })
  for (let b = 0; b <= B; b++) {
    const [x, k] = [(b / B - 0.5) * l, b === 0 || b === B ? 0.9 : 1]
    tube(m, Array.from({ length: 8 }, (_, i): V3 => [x + 0.008 * sin(i), y - 0.015 - cos(i * 0.898) * 0.095 * k, z + 0.012 + sin(i * 0.898) * 0.082 * k]), 0.011, MAT.UNI, CHANVRE, 3)
    if (b % 2) corde(m, [x, y - 0.1, z + 0.07], [x + 0.03, y - 0.42 - (b % 3) * 0.09, z + 0.08], 0.008)
  }
  // une pièce plus neuve, au milieu d'un ventre
  const s = (u: number, v: number) => p(u * N, (0.14 + v * 0.26) * M)
  rapiecer(m, s, [(Math.floor(B * 0.6) + 0.5) / B, 0.5], [0.5 / B, 0.7], hex('#c08a5a'))
}
/** le mât, sa vergue et tout ce qui les tient */
function greer(m: Maillage, o: { h: number; z: number; y0: number; l: number; bau: number; av: V3; ar: V3; bas: number; tendue: boolean }): void {
  const { h, z, l } = o
  tube(m, [[0, o.y0, z], [0, mi(o.y0, h), z - 0.015], [0, h, z]], (u) => 0.085 - 0.03 * u, MAT.BOIS, PIN, 9)
  // les roustures qui empêchent le bois de fendre
  for (const u of [0.12, 0.42, 0.7]) tourne(m, 0, o.y0 + (h - o.y0) * u, z, [[0.076, -0.05], [0.096 - 0.02 * u, -0.03], [0.096 - 0.02 * u, 0.03], [0.07, 0.05]], 9, MAT.UNI, nuancer(CHANVRE, 0.85))
  tourne(m, 0, h - 0.02, z, [[0.055, -0.03], [0.085, 0], [0.07, 0.07], [0.02, 0.12], [0, 0.17]], 8, MAT.BRONZE, C.or)
  const yv = h - 0.45
  // la vergue : deux espars ligaturés par le gros bout, qui plient sous leur poids
  for (const s of [-1, 1]) {
    tube(m, [[-s * 0.32, yv + 0.02, z + 0.1], [s * l * 0.27, yv + 0.055, z + 0.1], [(s * l) / 2 + s * 0.14, yv + 0.03, z + 0.1]], (u) => 0.052 - 0.024 * u, MAT.BOIS, nuancer(PIN, 0.8), 7)
    for (const x of [0.12, 0.26]) tube(m, Array.from({ length: 7 }, (_, i): V3 => [s * x, yv + 0.03 + cos(i * 1.047) * 0.072, z + 0.1 + sin(i * 1.047) * 0.072]), 0.016, MAT.UNI, CHANVRE, 3)
  }
  // le racage : des boules de bois enfilées, pour que la vergue glisse au mât
  tube(m, Array.from({ length: 10 }, (_, i): V3 => [cos(i * 0.349 + 3.14) * 0.11, yv + 0.02, z - 0.02 + sin(i * 0.349 + 3.14) * 0.11]), (u) => 0.022 + 0.012 * Math.abs(sin(u * PI * 4.5)), MAT.BOIS, nuancer(C.boisSombre, 1.1), 5)
  if (o.tendue) voile(m, l, yv - 0.03, o.bas, z + 0.16, 0.95)
  else carguee(m, l, yv - 0.015, z + 0.1)
  corde(m, [0, h - 0.05, z], o.av, 0.015, 0.07)
  corde(m, [0, h - 0.05, z], o.ar, 0.015, 0.09)
  for (const s of [-1, 1]) {
    for (const d of [-0.55, 0, 0.45]) {
      const b: V3 = [s * o.bau, o.y0 + 0.2, z - 0.25 + d]
      const c: V3 = [b[0] * 0.95, b[1] + 0.3, b[2]]
      corde(m, c, [0, h - 0.25, z], 0.013, 0.03)
      // deux caps-de-mouton et leur ride : on raidit le hauban là
      for (const e of [b, c]) tube(m, [[e[0] - s * 0.028, e[1], e[2]], [e[0] + s * 0.028, e[1], e[2]]], 0.045, MAT.BOIS, C.boisSombre, 6)
      for (const e of [-0.022, 0.022]) corde(m, [b[0], b[1], b[2] + e], [c[0], c[1], c[2] + e], 0.007)
    }
    corde(m, [(s * l) / 2, yv + 0.05, z + 0.1], [0, h, z], 0.01, 0.03)
    corde(m, [(s * l) / 4, yv + 0.07, z + 0.1], [0, h, z], 0.008, 0.02)
    corde(m, [(s * l) / 2, yv, z + 0.1], [s * o.bau * 0.9, o.y0 + 0.2, z - 1.6], 0.01, 0.16)
    if (!o.tendue) corde(m, [s * l * 0.22, yv - 0.1, z + 0.16], [s * o.bau * 0.6, o.y0 + 0.1, z - 0.7], 0.008, 0.12)
  }
  // la flamme en tête de mât
  for (let i = 0; i < 4; i++) {
    const e = (k: number) => Math.round((k / 4) * 220)
    const [a, b, w0, w1] = [i * 0.2, (i + 1) * 0.2, 0.07 - i * 0.017, 0.07 - (i + 1) * 0.017]
    m.panneau([[0, h + 0.04 - w0, z - a], [0, h + 0.04 - w1, z - b], [0, h + 0.04 + w1, z - b], [0, h + 0.04 + w0, z - a]], [[0, 0], [1, 0], [1, 1], [0, 1]], [-1, 0, 0], MAT.TISSU, GARANCE, [e(i), e(i + 1), e(i + 1), e(i)])
  }
}
const mi = (a: number, b: number) => (a + b) / 2
/** un bourrelet de cordage tressé, pendu entre le bord et la pierre */
const defense = (m: Maillage, g: Gabarit, q: number, s: number): void => {
  const p = surBord(g, q, 0.72, s, 0.1)
  corde(m, flanc(g, q, 1, s), [p[0], p[1] + 0.15, p[2]], 0.012)
  tourne(m, p[0], p[1], p[2], [[0.03, 0.16], [0.075, 0.09], [0.09, 0], [0.075, -0.1], [0, -0.16]].reverse() as [number, number][], 7, MAT.UNI, (j) => nuancer(CHANVRE, j % 2 ? 0.66 : 0.86))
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
  coque(m, g, 22)
  frise(m, g, 0.778, 0.848, -0.86, 0.64, 25, nuancer(C.creme, 0.92))
  ponter(m, g, 0.47, -0.82, 0.82)
  oeil(m, g, 0.79, 0.68, 0.092)
  eventail(m, g.bord(-1) - 0.1, -g.l + 0.05, 0.9, GARANCE)
  tube(m, [[0, g.bord(1) - 0.1, g.l], [0, g.bord(1) + 0.25, g.l + 0.04], [0, g.bord(1) + 0.5, g.l + 0.15]], (u) => 0.078 - 0.026 * u, MAT.BOIS, (u) => (u > 0.9 ? C.or : nuancer(PIN, 0.8)), 7)
  gouverne(m, 0.62, 0.95, -3.7)
  greer(m, { h: 5.1, z: 0.2, y0: 0.45, l: 3.7, bau: 0.98, av: [0, 1.75, 4.55], ar: [0, 1.85, -4.4], bas: 1.65, tendue })
  // les baux, dont le bout traverse le bordé
  for (const q of [-0.55, -0.2, 0.12, 0.46]) for (const s of [-1, 1]) {
    const p = surBord(g, q, 0.71, s, 0)
    m.boite(p[0] + s * 0.03, p[1] - 0.05, p[2], 0.11, 0.1, 0.12, MAT.BOIS, nuancer(PIN, 0.92), true)
  }
  // l'écoutille, sa claie, et la cargaison calée derrière le mât
  m.boite(0, 0.47, 1.25, 0.95, 0.1, 0.95, MAT.BOIS, nuancer(PIN, 0.7))
  for (let i = 0; i < 6; i++) m.boite(-0.38 + i * 0.152, 0.57, 1.25, 0.07, 0.03, 0.85, MAT.BOIS, PIN)
  for (const [x, z, k] of [[-0.32, -1.45, 0.42], [0.26, -1.42, 0.46], [-0.05, -0.92, 0.44]]) {
    m.boite(x, 0.47, z, k * 0.94, k * 0.86, k * 0.94, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3))
    for (const h of [0.05, 0.75]) m.boite(x, 0.47 + k * h, z, k, k * 0.13, k, MAT.BOIS, C.boisSombre)
  }
  for (let i = 0; i < 8; i++) vase(m, -0.5 + (i % 4) * 0.31, 0.47, -0.45 + Math.floor(i / 4) * 0.29, 0.95, i * 0.9, 7)
  for (const [x, z] of [[0.5, 2.2], [0.2, 2.35], [0.36, 2.02]]) sac(m, x, 0.47, z)
  if (tendue) return m
  // le reste ne se voit que du quai : le cuivre de Chypre, le cèdre, la laine, l'huile
  lingots(m, -0.42, 0.47, 2.12, 1.45, 3)
  cedres(m, -0.74, 0.44, 0.75, PI / 2, 2.3, 2, 0.075)
  pithos(m, 0.66, 0.47, 0.42, 0.72)
  ballot(m, 0.02, 0.47, 2.86, 0.52, 0.34, 0.4, 0.3, P.rose)
  ballot(m, -0.52, 0.47, -2.12, 0.5, 0.36, 0.42, 1.4)
  glene(m, -0.3, 0.47, 0.52, 0.17)
  glene(m, 0.1, 0.47, -3.05, 0.2, 0.3)
  // les ancres de pierre : deux parées sur l'avant, une troisième pend au bossoir
  ancre(m, 0.2, 0.47, 3.32, 0.5, 0.9, true)
  ancre(m, -0.3, 0.47, 3.12, -0.4, 0.85, true)
  tube(m, [[0.2, 1.12, 3.35], [0.95, 1.26, 3.5]], 0.042, MAT.BOIS, nuancer(PIN, 0.85), 6)
  ancre(m, 0.9, 0.42, 3.49, 1.3, 0.95)
  corde(m, [0.9, 1.02, 3.49], [0.9, 1.25, 3.49], 0.018)
  for (const q of [-0.42, 0.05, 0.42]) defense(m, g, q, 1)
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
  coque(m, g, nue ? 16 : 26)
  oeil(m, g, 0.83, 0.62, 0.1)
  frise(m, g, 0.79, 0.95, 0.63, 0.77, 3, C.or)
  frise(m, g, 0.79, 0.95, -0.9, -0.64, 5, C.or)
  eventail(m, g.bord(-1) - 0.15, -g.l + 0.05, 1.15, GARANCE)
  // l'éperon à trois lames, coulé d'une pièce, et l'étrave en volute
  tube(m, [[0, 0.03, g.l * 0.84], [0, -0.01, g.l * 0.94], [0, -0.045, g.l + 0.45], [0, -0.05, g.l + 0.62]], (u) => 0.19 - u * 0.07, MAT.BRONZE, (u) => nuancer(C.bronze, 0.8 + u * 0.3), 9)
  for (const y of [-0.15, -0.03, 0.09]) m.boite(0, y - 0.025, g.l + 0.68, 0.3, 0.05, 0.5, MAT.BRONZE, nuancer(C.bronze, 1.15), true)
  m.boite(0, -0.2, g.l + 0.68, 0.055, 0.36, 0.5, MAT.BRONZE, C.bronze)
  tube(m, Array.from({ length: 11 }, (_, i): V3 => { const u = (i / 10) * 3.5; return [0, g.bord(1) - 0.1 + sin(u * 0.86) * 0.6, g.l + 0.08 - (1 - cos(u)) * 0.17] }), (u) => 0.062 - 0.032 * u, MAT.BOIS, (u) => (u > 0.5 ? C.or : meler(C.or, GARANCE, 0.6)), 6)
  // la caisse de rames, que portent des consoles
  const [z0, z1] = [-3.6, 3.6]
  const RANGS = [[0.58, 0.92], [0.32, 0.75], [0.1, 0.7]]
  for (const s of [-1, 1]) {
    m.boite(s * 0.84, 0.5, 0, 0.16, 0.2, z1 - z0, MAT.BOIS, GARANCE, true)
    m.boite(s * 0.85, 0.7, 0, 0.2, 0.035, z1 - z0 + 0.1, MAT.BOIS, C.or, true)
    for (let i = 0; i < 17; i++) {
      const z = z0 + 0.25 + i * 0.44
      tube(m, [[s * 0.6, 0.12, z], [s * 0.76, 0.26, z], [s * 0.84, 0.5, z]], 0.024, MAT.BOIS, C.boisSombre, 4)
      // au mouillage, les rames traînent le long du bord ; un manchon de cuir ferme le sabord
      if (!nue) RANGS.forEach(([y, x], r) => {
        const l = 1.2 - r * 0.12
        const o: V3 = [s * x, y, z + r * 0.13]
        const b: V3 = [s * (x + 0.34), -0.12 + (2 - r) * 0.05, o[2] - l]
        disque(m, [o[0] + s * 0.012, o[1], o[2]], [s, 0, 0], 0.052, MAT.UNI, C.noir, 7)
        tube(m, [o, b], 0.013, MAT.BOIS, nuancer(PIN, 1.06), 3)
        const w = (k: number, e: number): V3 => [b[0] + s * 0.05 * k, b[1] - 0.05 * k + e, b[2] - 0.3 * k]
        nappe(m, [[w(0, -0.015), w(0.5, -0.045), w(1, -0.035)], [w(0, 0.015), w(0.5, 0.045), w(1, 0.035)]], MAT.BOIS, (k) => (k ? LIN : PIN))
      })
    }
    // les boucliers de l'équipage
    for (let i = 0; i < (nue ? 0 : 9); i++) {
      const z = -3 + i * 0.75
      const t = [P.bleu, GARANCE, C.creme][i % 3]
      m.dans(s * 0.9, 0.93, z, s * PI / 2, () => {
        nappe(m, [[0.2, 0.012], [0.185, 0.03], [0.13, 0.05], [0, 0.072]].map(([r, e]) => Array.from({ length: 15 }, (_, k): V3 => [cos((k / 14) * 2 * PI) * r, sin((k / 14) * 2 * PI) * r, e])), MAT.BRONZE, (_, j) => (j < 2 ? C.bronze : t), { ferme: true })
        // l'emblème : une étoile, un croissant, une rosace
        for (let k = 0; k < 6; k++) { const a = k * 1.047 + i; aplat(m, [[cos(a - 0.35) * 0.03, sin(a - 0.35) * 0.03], [cos(a) * 0.11, sin(a) * 0.11], [cos(a + 0.35) * 0.03, sin(a + 0.35) * 0.03]], 0.074, MAT.UNI, i % 3 === 2 ? GARANCE : C.or) }
      })
    }
  }
  // la pavesade où l'on accroche les boucliers
  if (!nue) for (const s of [-1, 1]) {
    m.boite(s * 0.88, 0.73, -0.1, 0.035, 0.3, z1 - z0 - 0.5, MAT.BOIS, nuancer(PIN, 0.75), true)
    m.boite(s * 0.88, 1.03, -0.1, 0.07, 0.04, z1 - z0 - 0.4, MAT.BOIS, C.or, true)
  }
  // les bancs entre les deux passavants, et leurs coussins de peau
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) {
    const [z, t] = [z0 + 0.15 + i * 0.3, nuancer(PIN, 0.86 + m.rnd() * 0.32)]
    m.quad([s * 0.52 - 0.23, 0.735, z + 0.135], [s * 0.52 + 0.23, 0.735, z + 0.135], [s * 0.52 + 0.23, 0.735, z - 0.135], [s * 0.52 - 0.23, 0.735, z - 0.135], MAT.BOIS, t, i, 0.03)
    m.quad([s * 0.29, 0.69, z + s * 0.135], [s * 0.29, 0.69, z - s * 0.135], [s * 0.29, 0.735, z - s * 0.135], [s * 0.29, 0.735, z + s * 0.135], MAT.BOIS, nuancer(t, 0.7))
  }
  for (let i = 0; i < 14; i++) {
    m.boite(0, 0.42, z0 + 0.4 + i * 0.5, 0.58, 0.04, 0.16, MAT.BOIS, nuancer(PIN, 0.8), true)
    if (i % 2) tube(m, [[-0.2, 0.475, z0 + 0.4 + i * 0.5], [0, 0.49, z0 + 0.4 + i * 0.5], [0.2, 0.475, z0 + 0.4 + i * 0.5]], 0.07, MAT.TISSU, i % 4 === 1 ? P.rose : hex('#8c7355'), 6, 0.4)
  }
  ponter(m, g, 0.72, 0.62, 0.9)
  ponter(m, g, 0.72, -0.9, -0.62)
  if (nue) return m
  gouverne(m, 0.5, 0.95, -4.7)
  greer(m, { h: 4.3, z: 0.4, y0: 0.4, l: 2.9, bau: 0.8, av: [0, 1.4, 5.7], ar: [0, 2, -5.6], bas: 1.4, tendue: false })
  glene(m, 0.12, 0.72, 4.15, 0.17, 0.2)
  ancre(m, -0.14, 0.72, 4.55, 0.2, 0.75, true)
  // la tente du triérarque, à franges, et l'enseigne de poupe
  for (const s of [-1, 1]) for (const z of [-4.6, -3.8]) tube(m, [[s * 0.38, 0.7, z], [s * 0.38, 1.43, z]], 0.022, MAT.BOIS, PIN, 5)
  const voute = (u: number, v: number): V3 => [(u - 0.5) * 0.98, 1.68 - 0.27 * Math.pow(Math.abs(u * 2 - 1), 1.3) - 0.04 * sin(v * PI), -3.62 - v * 1.12]
  for (let i = 0; i < 5; i++) nappe(m, [0, 0.5, 1].map((v) => [0, 0.34, 0.67, 1].map((u) => voute(u, (i + v) / 5))), MAT.TISSU, i % 2 ? C.creme : GARANCE)
  tube(m, [[0, 1.5, -5.5], [0, 2.75, -5.62]], 0.02, MAT.BOIS, PIN, 5)
  tube(m, [[-0.16, 2.6, -5.61], [0.16, 2.6, -5.61]], 0.015, MAT.BRONZE, C.or, 5)
  return m
}

const BARQUE: Gabarit = {
  l: 1.75, w: 0.5, quille: -0.22, galbe: 0.38, virures: 6,
  bord: (q) => 0.28 + Math.pow(Math.abs(q), 2.4) * 0.3,
  teinte: (j) => (j === 5 ? P.bleu : j < 2 ? POIX : nuancer(PIN, 0.95)),
}
/** la barque du pêcheur, ses bancs, sa ligne et ses paniers */
export function barque(m = new Maillage(8), alegee = false): Maillage {
  const g = BARQUE
  coque(m, g, alegee ? 12 : 14)
  oeil(m, g, 0.68, 0.64, 0.042)
  membrures(m, g, -0.74, 0.74, 7)
  // le vaigrage du fond, où l'on marche
  for (const x of [-0.16, 0, 0.16]) m.quad([x - 0.07, -0.1, 0.95], [x + 0.07, -0.1, 0.95], [x + 0.07, -0.1, -1], [x - 0.07, -0.1, -1], MAT.BOIS, nuancer(PIN, 0.7 + (x + 0.16) * 0.6))
  for (const q of [-0.5, 0, 0.45]) m.boite(0, 0.17, q * g.l, flanc(g, q, 0.9, 1)[0] * 1.9, 0.04, 0.2, MAT.BOIS, PIN, true)
  for (const s of [-1, 1]) {
    aviron(m, [s * 0.14, 0.25, -1.3], [s * 0.3, 0.26, 1.42], P.bleu, 0.85)
    // les tolets, usés par l'estrope
    const p = flanc(g, -0.12, 1, s)
    tube(m, [[p[0], p[1], p[2]], [p[0], p[1] + 0.12, p[2]]], 0.014, MAT.BOIS, C.boisSombre, 5)
    tube(m, Array.from({ length: 7 }, (_, i): V3 => [p[0] + cos(i * 1.047) * 0.03, p[1] + 0.05, p[2] + sin(i * 1.047) * 0.03]), 0.009, MAT.UNI, CHANVRE, 3)
  }
  // le filet en tas, le panier et sa prise, l'écope et la pierre d'ancre
  tasDeFilet(m, 0.02, -0.1, -0.45, 0.27)
  // tirée à terre, on l'a allégée du reste
  if (alegee) return m
  paniers(m, 0, -0.1, 0.42, 0.8)
  ancre(m, 0.02, -0.02, 1.02, 0.3, 0.42, true)
  glene(m, 0, -0.08, -1.05, 0.12)
  return m
}

// ── Les petites choses du rivage ─────────────────────────────────────────────

/** une amphore de cargaison, plus sobre que celles de l'étal */
export const jarre = (m: Maillage, x: number, y: number, z: number, k = 1): void => vase(m, x, y, z, k * 0.95)
export function sac(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const t = nuancer(C.stucOcre, 0.75 + m.rnd() * 0.2)
  m.galbe(x, y, z, [[0.15 * k, 0], [0.19 * k, 0.09 * k], [0.16 * k, 0.24 * k], [0.05 * k, 0.32 * k], [0.09 * k, 0.4 * k]], 9, MAT.TISSU, t, 0.85, 2)
  m.tour(x, y + 0.31 * k, z, [[0.06 * k, 0], [0.065 * k, 0.015], [0.06 * k, 0.03]], 8, MAT.UNI, CHANVRE)
}
/** un panier de poissons, têtes et queues mêlées */
export function paniers(m: Maillage, x: number, y: number, z: number, k = 1): void {
  tourne(m, x, y, z, [[0.13, 0], [0.19, 0.09], [0.222, 0.2], [0.235, 0.235], [0.2, 0.235], [0.17, 0.13]].map(([r, h]): [number, number] => [r * k, h * k]), 11, MAT.CHAUME, (j) => nuancer(C.chaume, [0.6, 0.76, 0.84, 0.95, 0.7, 0.4][j]))
  for (const e of [-1, 1]) tube(m, [[-0.07, 0.22], [-0.05, 0.3], [0.05, 0.3], [0.07, 0.22]].map(([u, h]): V3 => [x + u * k, y + h * k, z + e * 0.215 * k]), 0.014 * k, MAT.CHAUME, nuancer(C.chaume, 0.7), 4)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4
    const r = 0.056 * Math.sqrt(i) * k
    poisson(m, [x + cos(a) * r, y + (0.18 + (i % 3) * 0.025) * k, z + sin(a) * r], a * 1.7, 0.16 * k)
  }
}
export function poisson(m: Maillage, p: V3, a: number, l: number, debout = false): void {
  const d: V3 = debout ? [0, -1, 0] : [cos(a), 0.12, sin(a)]
  const q = (u: number): V3 => [p[0] + d[0] * u * l, p[1] + d[1] * u * l, p[2] + d[2] * u * l]
  const t = nuancer([126, 142, 150], 0.8 + m.rnd() * 0.4)
  tube(m, [-0.5, -0.24, 0.12, 0.42].map(q), (u) => l * (u < 0.1 || u > 0.9 ? 0.03 : 0.15 - Math.abs(u - 0.45) * 0.1), MAT.BRONZE, (u) => nuancer(t, 0.8 + u * 0.3), 5)
  const [o, e] = [q(0.4), q(0.6)]
  const w: V3 = debout ? [0, 0, l * 0.12] : [0, l * 0.12, 0]
  for (const f of [-1, 1]) m.sommet([e[0] + w[0] * f, e[1] + w[1] * f, e[2] + w[2] * f], debout ? [1, 0, 0] : [-sin(a), 0, cos(a)], t, 0, 0, MAT.BRONZE)
  m.sommet(o, debout ? [1, 0, 0] : [-sin(a), 0, cos(a)], t, 0, 0, MAT.BRONZE)
  m.idx.push(m.n - 1, m.n - 3, m.n - 2)
}
/** une mouette au repos */
export function posee(m: Maillage, x: number, y: number, z: number, a: number): void {
  m.dans(x, y, z, a, () => {
    // une seule peau de la queue au bec : le manteau gris, puis le blanc du poitrail et de la tête
    const [b, g]: Teinte[] = [[226, 224, 214], [150, 156, 160]]
    const l: [number, number, number][] = [[0.108, -0.19, 0.01], [0.114, -0.11, 0.036], [0.117, -0.02, 0.06], [0.13, 0.035, 0.05], [0.165, 0.055, 0.027], [0.188, 0.058, 0.035], [0.214, 0.056, 0.01]]
    tube(m, l.map(([y, z]): V3 => [0, y, z]), (u) => l[Math.round(u * 6)][2], MAT.UNI, (u) => (u < 0.4 ? g : b), 7)
    tube(m, [[0, 0.186, 0.085], [0, 0.174, 0.138]], (u) => 0.011 - u * 0.008, MAT.UNI, [206, 150, 60], 4)
    for (const s of [-1, 1]) tube(m, [[s * 0.025, 0, 0], [s * 0.025, 0.08, 0]], 0.006, MAT.UNI, [190, 130, 60], 3)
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
  tube(m, pendre([0, 0, 0], [0, 0, 1], 0.07, 12), 0.011, MAT.UNI, (u) => nuancer(CHANVRE, 0.84 + 0.2 * Math.abs(sin(u * 40))), 5)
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
  corde(m, [0, h + 0.75, 0], bout, 0.016)
  corde(m, [0, h + 0.75, 0], ar, 0.016)
  // le contrepoids : un bloc de rebut, élingué de deux tours de câble
  m.boite(0, h - 1.55, -1, 0.5, 0.6, 0.42, MAT.PIERRE, C.pierreSombre, true)
  for (const x of [-0.14, 0.14]) tube(m, [[x, h - 0.94, -0.78], [x, h - 1.56, -0.78], [x, h - 1.56, -1.22], [x, h - 0.94, -1.22], [x, h - 0.94, -0.78]], 0.02, MAT.UNI, CHANVRE, 4)
  for (const s of [-1, 1]) corde(m, [s * 0.15, h - 0.95, -1], [s * 0.2, ar[1], -1], 0.014)
  const poulie = (y: number, z: number) => {
    m.poutre([-0.05, y, z], [0.05, y, z], 0.13, MAT.BOIS, C.boisSombre, 14)
    m.poutre([-0.08, y, z], [0.08, y, z], 0.03, MAT.BRONZE, C.bronze, 7)
  }
  poulie(bout[1] - 0.05, portee)
  poulie(h - 0.25, 0.22)
  corde(m, [0, bout[1] + 0.08, portee], [0, h - 0.12, 0.22], 0.014)
  corde(m, [0, h - 0.3, 0.33], [0, 0.4, 0.16], 0.014)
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
    for (let i = 0; i < 4; i++) corde(m, [0, 0, 0], [cos(i * 1.57) * 0.06, -0.42, sin(i * 1.57) * 0.06], 0.012)
    return m
  }
  m.boite(0, -0.98, 0, 0.53, 0.52, 0.53, MAT.BOIS, C.boisClair, true)
  for (const y of [-0.98, -0.53]) m.boite(0, y, 0, 0.58, 0.08, 0.58, MAT.BOIS, C.boisSombre, true)
  for (const u of [-0.27, 0.27]) for (const v of [-0.27, 0.27]) {
    m.boite(u, -0.98, v, 0.07, 0.52, 0.07, MAT.BOIS, C.bois)
    corde(m, [u, -0.46, v], [0, 0, 0], 0.013)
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
    corde(m, p(2.3, 0), [0, cos(t + PI / 3) * 2.3, sin(t + PI / 3) * 2.3], 0.01)
    corde(m, p(2.3, 0), [0.9, 0, 0], 0.008)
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
const GABARITS = { navire: MARCHAND, navireQuai: MARCHAND, triere: TRIERE, barque: BARQUE }
/** ce que l'eau sait d'une coque (voir `Moteur.coques`) : l'ovale qu'elle y découpe, la hauteur de son bord, si elle fait route */
export function enMer(k: keyof typeof GABARITS, x: number, z: number, a: number, e: number, route = false): number[] {
  const g = GABARITS[k]
  const p = flanc(g, 0, -g.quille / (g.bord(0) - g.quille), 1)
  return [x, z, a, g.l * e * 0.95, p[0] * e, g.bord(0) * e, route ? 1 : 0]
}
/** la flotte au mouillage, telle que l'eau la voit */
export const aFlot = (port: number): number[][] =>
  FLOTTE[port].map((f) => {
    const [x, z] = local(LIEUX.port)(f.x, f.z)
    return enMer(f.k, x, z, f.a + LIEUX.port.lacet, f.e)
  })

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
