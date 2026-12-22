import { C, hex, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, mix, norm, sub, type V3 } from '../maths'
import { houppier } from '../plantes'
import { meler, nuancer, P, PI, cos, sin, type Atelier } from './commun'

/*
 * L'ARMEMENT : tout ce qui traîne sur un quai et pend à un navire. Cordages,
 * filets, amphores, lingots, ancres. Les volumes de `Maillage` ferment leurs
 * bouts et cassent leurs arêtes : bon pour une poutre, ruineux pour mille
 * brins. Ici la surface est d'un seul tenant et partage ses sommets, si bien
 * qu'un port encombré ne pèse guère plus qu'un port vide.
 */

export const CHANVRE = hex('#b59a68')
export const PIN = hex('#9a7449')
export const POIX = hex('#2e2620')
export const LIN = hex('#d9cba6')
export const GARANCE = hex('#9b4231')
export const OSIER = hex('#8d6d45')
/** l'eau dormante : un bronze si sombre qu'il ne montre plus que le ciel */
export const EAU = hex('#2f5560')
const CUIVRE = hex('#9c6a48')
const CEDRE = hex('#b57a50')
/** sur du bois : ses planches suivent la courbe, elles ne sont pas taillées dans un rondin (voir `orienterBois`) */
export const BORDE = 1

type Nuance<A extends number[]> = Teinte | ((...a: A) => Teinte)
const teindre = <A extends number[]>(t: Nuance<A>, ...a: A): Teinte => (typeof t === 'function' ? t(...a) : t)

// ── Les surfaces souples ─────────────────────────────────────────────────────

/** ces matières-là n'ont pas de dessin à raccorder : refermée sur elle-même, la surface n'a pas besoin de couture */
const sansCouture = (mat: number): boolean => mat === MAT.UNI || mat === MAT.BRONZE

/** une surface courbe passant par une grille de points : `p[j][i]`, i vers la droite et j vers le haut, vus de face */
export function nappe(m: Maillage, p: V3[][], mat: number, t: Nuance<[number, number]>, o: { uv?: (i: number, j: number) => [number, number]; ferme?: boolean; extra?: (i: number, j: number) => number } = {}): void {
  const M = p.length - 1
  const N = p[0].length - 1
  const base = m.n
  const W = o.ferme && sansCouture(mat) ? N : N + 1
  const lu = Math.hypot(...sub(p[M >> 1][N >> 1], p[M >> 1][0])) * 2
  const lv = Math.hypot(...sub(p[M][N >> 1], p[0][N >> 1]))
  for (let j = 0; j <= M; j++)
    for (let i = 0; i < W; i++) {
      const [g, d] = o.ferme ? [(i + N - 1) % N, (i % N) + 1] : [Math.max(0, i - 1), Math.min(N, i + 1)]
      const n = norm(cross(sub(p[j][d], p[j][g]), sub(p[Math.min(M, j + 1)][i], p[Math.max(0, j - 1)][i])))
      const [u, v] = o.uv ? o.uv(i, j) : [(i / N) * lu, (j / M) * lv]
      m.sommet(p[j][i], n, teindre(t, i, j), u, v, mat, o.extra?.(i, j) ?? 0)
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const [k, d] = [base + j * W, (i + 1) % W]
      m.idx.push(k + i, k + d, k + W + d, k + i, k + W + d, k + W + i)
    }
}

/** un boyau le long d'une ligne : corde, espar, branche. Ses bouts restent ouverts, on ne les voit pas */
export function tube(m: Maillage, l: V3[], r: number | ((u: number) => number), mat: number, t: Nuance<[number]>, seg = 4, plat = 1): void {
  const N = l.length - 1
  const base = m.n
  const W = sansCouture(mat) ? seg : seg + 1
  let u: V3 | null = null
  let long = 0
  for (let i = 0; i <= N; i++) {
    const d = norm(sub(l[Math.min(N, i + 1)], l[Math.max(0, i - 1)]))
    // le repère se transporte d'un point au suivant : la corde ne vrille pas
    const k: number = u ? u[0] * d[0] + u[1] * d[1] + u[2] * d[2] : 0
    u = u ? norm([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]) : norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(d, u)
    const q = typeof r === 'number' ? r : r(i / N)
    const c = teindre(t, i / N)
    if (i) long += Math.hypot(...sub(l[i], l[i - 1]))
    for (let s = 0; s < W; s++) {
      const a = (s / seg) * PI * 2
      const [ca, sa] = [cos(a), sin(a) * plat]
      const n = norm([u[0] * ca + v[0] * sin(a) / plat, u[1] * ca + v[1] * sin(a) / plat, u[2] * ca + v[2] * sin(a) / plat])
      m.sommet([l[i][0] + (u[0] * ca + v[0] * sa) * q, l[i][1] + (u[1] * ca + v[1] * sa) * q, l[i][2] + (u[2] * ca + v[2] * sa) * q], n, c, long, a * q, mat)
    }
  }
  for (let i = 0; i < N; i++)
    for (let s = 0; s < seg; s++) {
      const [j, d] = [base + i * W, (s + 1) % W]
      m.idx.push(j + s, j + W + d, j + W + s, j + s, j + d, j + W + d)
    }
}

/** un corps tourné d'une seule peau, l'arrondi compris ; la teinte peut changer d'un anneau à l'autre */
export function tourne(m: Maillage, x: number, y: number, z: number, profil: [number, number][], seg: number, mat: number, t: Nuance<[number]>, ez = 1): void {
  let v = 0
  const V = profil.map(([r, h], j) => (j ? (v += Math.hypot(r - profil[j - 1][0], h - profil[j - 1][1])) : 0))
  const R = Math.max(...profil.map(([r]) => r))
  nappe(m, profil.map(([r, h]) => Array.from({ length: seg + 1 }, (_, i): V3 => [x + sin((i / seg) * 2 * PI) * r, y + h, z + cos((i / seg) * 2 * PI) * r * ez])), mat, (_, j) => teindre(t, j), { ferme: true, uv: (i, j) => [(i / seg) * 2 * PI * R, y + V[j]] })
}

/** un disque, face à la normale `n` */
export function disque(m: Maillage, c: V3, n: V3, r: number, mat: number, t: Teinte, seg = 10, ry = r): void {
  const u = norm(cross(Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], n))
  const v = cross(n, u)
  const o = m.sommet(c, n, t, 0, 0, mat)
  for (let i = 0; i <= seg; i++) {
    const [a, b] = [cos((i / seg) * 2 * PI) * r, sin((i / seg) * 2 * PI) * ry]
    m.sommet([c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, c[2] + u[2] * a + v[2] * b], n, t, a, b, mat)
    if (i) m.idx.push(o, o + i, o + i + 1)
  }
}
/** un aplat peint ou découpé : un contour convexe, face à +Z */
export function aplat(m: Maillage, l: [number, number][], z: number, mat: number, t: Teinte): void {
  const o = m.n
  for (const [x, y] of l) m.sommet([x, y, z], [0, 0, 1], t, x, y, mat)
  for (let i = 2; i < l.length; i++) m.idx.push(o, o + i - 1, o + i)
}

/** la ligne d'une corde qui pend de `a` à `b` : elle fléchit de `f` en son milieu */
export const pendre = (a: V3, b: V3, f: number, n = 6): V3[] =>
  Array.from({ length: n + 1 }, (_, i): V3 => {
    const u = i / n
    return [mix(a[0], b[0], u), mix(a[1], b[1], u) - f * 4 * u * (1 - u), mix(a[2], b[2], u)]
  })
/** une corde tendue, ou presque */
export const corde = (m: Maillage, a: V3, b: V3, r = 0.011, f = 0, n = f ? 5 : 1): void => tube(m, pendre(a, b, f, n), r, MAT.UNI, CHANVRE, 3)

// ── Cordages, bollards, avirons ──────────────────────────────────────────────

/** une corde lovée au sol, d'une seule longueur : elle s'enroule, remonte et redescend vers le centre */
export function glene(m: Maillage, x: number, y: number, z: number, r = 0.24, bout = 0): void {
  const l: V3[] = []
  // le bout qui traîne, puis deux tours larges et un et demi par-dessus
  if (bout) for (let i = 0; i < 4; i++) l.push([x + r + bout * (1 - i / 4), y + 0.022, z + 0.12 * sin(i * 1.4) * (1 - i / 4)])
  const tours = 3.6
  const N = Math.round(tours * 9)
  for (let i = 0; i <= N; i++) {
    const a = (i / 9) * 2 * PI
    const k = i / 9
    const q = r - (k < 2 ? k * 0.045 : 0.03 + (k - 2) * 0.05)
    l.push([x + cos(a) * q, y + 0.024 + (k < 1.9 ? 0 : Math.min(1, (k - 1.9) * 5) * 0.04), z + sin(a) * q])
  }
  tube(m, l, 0.024, MAT.UNI, (u) => nuancer(CHANVRE, 0.78 + 0.24 * Math.abs(sin(u * 61))), 4)
}

/** la bitte de pierre : mille amarres y ont creusé leur gorge */
export function bollard(m: Maillage, x: number, y: number, z: number, corde = true): void {
  const c = (j: number): Teinte => nuancer(C.pierre, [0.72, 0.84, 1.08, 1.18, 1.1, 0.98, 1.06, 1.12, 1.1][j] ?? 1)
  tourne(m, x, y, z, [[0.2, 0], [0.185, 0.05], [0.118, 0.12], [0.108, 0.22], [0.15, 0.32], [0.205, 0.38], [0.21, 0.43], [0.16, 0.485], [0, 0.505]], 12, MAT.PIERRE, c)
  if (!corde) return
  // trois tours morts et le bout qui retombe sur la dalle
  const l: V3[] = Array.from({ length: 23 }, (_, i): V3 => [x + cos(i * 0.845) * 0.136, y + 0.13 + i * 0.0057, z + sin(i * 0.845) * 0.136])
  const a = l[22]
  l.push([a[0] * 1.02 - x * 0.02 + 0.05, y + 0.2, a[2] + 0.05], [a[0] + 0.14, y + 0.05, a[2] + 0.1], [a[0] + 0.26, y + 0.02, a[2] + 0.04], [a[0] + 0.42, y + 0.02, a[2] + 0.12])
  tube(m, l, 0.019, MAT.UNI, (u) => nuancer(CHANVRE, 0.76 + 0.2 * Math.abs(sin(u * 47))), 4)
}

/** un anneau de bronze scellé dans la pierre, face à +Z */
export function anneau(m: Maillage, r = 0.11): void {
  tourne(m, 0, 0.1, 0.012, [[0.05, -0.05], [0.05, 0.05]], 6, MAT.BRONZE, nuancer(C.bronze, 0.7), 0.4)
  tube(m, Array.from({ length: 11 }, (_, i): V3 => [sin(i * 0.6283) * r, 0.1 - r + cos(i * 0.6283) * r, 0.05 + 0.02 * (1 - cos(i * 0.6283))]), 0.017, MAT.BRONZE, C.bronze, 4)
}

/** un aviron, de la poignée `a` au bout de la pelle `b` ; sa pelle porte la couleur du bord */
export function aviron(m: Maillage, a: V3, b: V3, t: Teinte = P.bleu, k = 1, cote: V3 = [1, 0, 0]): void {
  const d = sub(b, a)
  const q = (u: number): V3 => [a[0] + d[0] * u, a[1] + d[1] * u, a[2] + d[2] * u]
  tube(m, [q(0), q(0.12), q(0.78)], (u) => (u < 0.2 ? 0.014 : 0.019) * k, MAT.BOIS, nuancer(PIN, 1.1), 5)
  const w = norm(sub(cote, ((e: V3) => [e[0] * dotte(cote, e), e[1] * dotte(cote, e), e[2] * dotte(cote, e)] as V3)(norm(d))))
  const L = [[0.7, 0.02], [0.78, 0.05], [0.88, 0.082], [0.97, 0.078], [1, 0.045]]
  nappe(m, L.map(([u, e]) => [-1, 0, 1].map((s): V3 => { const c = q(u); return [c[0] + w[0] * s * e * k, c[1] + w[1] * s * e * k, c[2] + w[2] * s * e * k] })), MAT.BOIS, (_, j) => (j < 3 ? nuancer(PIN, 0.98) : nuancer(t, 0.95)))
}
const dotte = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** des avirons debout contre un mur, la pelle en l'air */
export function avirons(m: Maillage, x: number, y: number, z: number, nb: number, l = 1.9, t: Teinte = P.bleu): void {
  for (let i = 0; i < nb; i++) {
    const e = (m.rnd() - 0.5) * 0.14
    aviron(m, [x + i * 0.17, y, z], [x + i * 0.15 + e, y + l * (0.94 + m.rnd() * 0.1), z - l * 0.2], i % 3 === 1 ? GARANCE : t, 1.15)
  }
}

// ── Terre cuite, osier, métal ────────────────────────────────────────────────

const ARGILES: Teinte[] = [C.argile, P.terre, P.rose, [150, 92, 58], [178, 128, 88]]
/** l'amphore de cargaison : pointue du pied pour s'arrimer, bouchée de poix, deux anses droites */
export function vase(m: Maillage, x: number, y: number, z: number, k = 1, a = m.rnd() * 3, seg = 9): void {
  const t = nuancer(ARGILES[Math.floor(m.rnd() * 5)], 0.8 + m.rnd() * 0.32)
  const s = nuancer(t, 0.62)
  tourne(m, x, y, z, [[0.02, 0], [0.066, 0.07], [0.125, 0.2], [0.135, 0.31], [0.056, 0.43], [0.045, 0.5], [0.061, 0.525], [0, 0.55]].map(([r, h]): [number, number] => [r * k, h * k]), seg, MAT.UNI, (j) => (j > 6 ? POIX : j === 0 ? s : j === 3 ? nuancer(t, 1.06) : j < 3 ? nuancer(t, 0.86) : t))
  for (const e of [-1, 1]) tube(m, ([[0.048, 0.5], [0.105, 0.485], [0.108, 0.37]] as const).map(([r, h]): V3 => [x + cos(a) * e * r * k, y + h * k, z + sin(a) * e * r * k]), 0.013 * k, MAT.UNI, nuancer(t, 0.92), 3)
}
/** le râtelier où les amphores se tiennent debout, chacune dans son trou */
export function ratelier(m: Maillage, x: number, y: number, z: number, nx: number, nz: number, k = 1.2): void {
  const [pas, l, d] = [0.3, nx * 0.3 + 0.08, nz * 0.3 + 0.06]
  for (const s of [-1, 1]) m.boite(x, y + 0.2, z + (s * d) / 2, l, 0.07, 0.05, MAT.BOIS, nuancer(C.bois, 0.85))
  for (let i = 0; i <= nx; i++) m.boite(x - l / 2 + 0.04 + i * pas, y + 0.21, z, 0.035, 0.04, d, MAT.BOIS, C.boisSombre)
  for (const s of [-1, 1]) for (const e of [-1, 1]) m.boite(x + s * (l / 2 - 0.04), y, z + e * (d / 2), 0.07, 0.22, 0.07, MAT.BOIS, C.boisSombre)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (m.rnd() > 0.08) vase(m, x - l / 2 + 0.19 + i * pas, y + 0.02, z - d / 2 + 0.18 + j * pas, k * (0.96 + m.rnd() * 0.1))
}
/** un pithos ventru, couvert de sa dalle, où dort l'huile */
export function pithos(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const t = nuancer(ARGILES[Math.floor(m.rnd() * 5)], 0.86 + m.rnd() * 0.2)
  tourne(m, x, y, z, [[0.12, 0], [0.24, 0.16], [0.33, 0.4], [0.335, 0.5], [0.27, 0.66], [0.17, 0.74], [0.16, 0.79], [0.21, 0.82], [0.2, 0.86], [0.13, 0.85], [0, 0.8]].map(([r, h]): [number, number] => [r * k, h * k]), 14, MAT.UNI, (j) => (j === 3 || j === 5 ? nuancer(t, 0.7) : j > 8 ? C.noir : t))
  // les cordons d'argile, imprimés au doigt
  for (const [h, r] of [[0.3, 0.302], [0.58, 0.31]]) tube(m, Array.from({ length: 17 }, (_, i): V3 => [x + cos(i * 0.3927) * r * k, y + h * k, z + sin(i * 0.3927) * r * k]), (u) => (0.014 + 0.005 * sin(u * 100)) * k, MAT.UNI, nuancer(t, 0.88), 4)
}
/** un lingot de cuivre en peau de bœuf : quatre pattes pour quatre porteurs */
export function lingot(m: Maillage, x: number, y: number, z: number, a: number, k = 1): void {
  const t = nuancer(CUIVRE, 0.78 + m.rnd() * 0.4)
  m.dans(x, y, z, a, () => {
    const l: [number, number][] = [[-0.25, -0.14], [-0.2, -0.165], [0, -0.115], [0.2, -0.165], [0.25, -0.14], [0.205, 0], [0.25, 0.14], [0.2, 0.165], [0, 0.115], [-0.2, 0.165], [-0.25, 0.14], [-0.205, 0]]
    const o = m.sommet([0, 0.06, 0], [0, 1, 0], t, 0, 0, MAT.BRONZE)
    l.forEach(([u, v]) => m.sommet([u, 0.052, v], norm([u * 0.6, 1, v * 0.6]), t, u, v, MAT.BRONZE))
    for (const h of [0.052, 0]) l.forEach(([u, v]) => m.sommet([u, h, v], norm([u * 0.6, 0.02, v]), nuancer(t, h ? 0.8 : 0.66), u + v, h, MAT.BRONZE))
    for (let i = 0; i < 12; i++) {
      const n = (i + 1) % 12
      m.idx.push(o, o + 1 + n, o + 1 + i, o + 13 + i, o + 13 + n, o + 25 + n, o + 13 + i, o + 25 + n, o + 25 + i)
    }
  }, k)
}
/** les lingots s'empilent tête-bêche, comme les bûches */
export function lingots(m: Maillage, x: number, y: number, z: number, a: number, rangs = 4): void {
  m.dans(x, y, z, a, () => {
    for (const s of [-0.24, 0.24]) m.boite(s * 0.7, 0, 0, 0.08, 0.07, 0.64, MAT.BOIS, C.boisSombre)
    for (let j = 0; j < rangs; j++) for (let i = 0; i < (j === rangs - 1 ? 1 : 2); i++) lingot(m, (m.rnd() - 0.5) * 0.06 + (j % 2 ? 0.03 : 0), 0.07 + j * 0.056, (i - 0.5) * 0.34 + (j === rangs - 1 ? 0.14 : 0), (m.rnd() - 0.5) * 0.1)
  })
}
/** un ballot de laine, serré dans sa toile par quatre tours de corde */
export function ballot(m: Maillage, x: number, y: number, z: number, w: number, h: number, d: number, a: number, t: Teinte = P.sable): void {
  const e = (v: number, p = 0.42) => Math.sign(v) * Math.pow(Math.abs(v), p)
  m.dans(x, y, z, a, () => {
    const [N, M] = [12, 5]
    const g = m.rnd() * 9
    const pt = (i: number, j: number, k = 1): V3 => {
      const [b, f] = [(i / N) * 2 * PI, (j / M - 0.5) * PI]
      const q = Math.pow(cos(f), 0.35)
      const pli = 1 + 0.035 * sin(i * 2.4 + j * 1.7 + g)
      return [(e(sin(b)) * q * w * pli * k) / 2, h / 2 + (e(sin(f)) * h * k) / 2, (e(cos(b)) * q * d * pli * k) / 2]
    }
    nappe(m, Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N + 1 }, (_, i) => pt(i % N, j, 1))), MAT.TISSU, (i, j) => nuancer(t, 0.84 + 0.14 * sin(i * 2.4 + j * 1.7 + g) + j * 0.02), { ferme: true })
    for (const u of [-0.24, 0.24]) tube(m, Array.from({ length: 13 }, (_, i): V3 => [u * w, h / 2 + (e(cos(i * 0.5236)) * h * 1.04) / 2, (e(sin(i * 0.5236)) * d * 1.06) / 2]), 0.011, MAT.UNI, CHANVRE, 3)
    tube(m, Array.from({ length: 13 }, (_, i): V3 => [(e(sin(i * 0.5236)) * w * 1.05) / 2, h / 2 + (e(cos(i * 0.5236)) * h * 1.03) / 2, 0]), 0.011, MAT.UNI, CHANVRE, 3)
  })
}
/** des billes de cèdre du Liban, équarries à la hache et calées */
export function cedres(m: Maillage, x: number, y: number, z: number, a: number, l: number, n = 3, r = 0.128): void {
  m.dans(x, y, z, a, () => {
    for (const s of [-0.32, 0.32]) m.boite(s * l, 0, 0, 0.12, 0.08, n * r * 2.3, MAT.BOIS, C.boisSombre)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n - j; i++) {
        const [cy, cz, e, q] = [0.08 + r * (1 + j * 1.76), (i - (n - j - 1) / 2) * r * 2.04, (m.rnd() - 0.5) * 0.2, r * (0.9 + m.rnd() * 0.12)]
        const t = nuancer(CEDRE, 0.78 + m.rnd() * 0.3)
        tube(m, [[-l / 2 + e, cy, cz], [e, cy + 0.01, cz], [l / 2 + e, cy, cz]], (u) => q * (1.02 - u * 0.12), MAT.BOIS, t, 8)
        // le bout scié : l'aubier clair, le cœur rouge
        for (const s of [-1, 1]) {
          const k = q * (s < 0 ? 1.02 : 0.9)
          disque(m, [(s * l) / 2 + e, cy, cz], [s, 0, 0], k, MAT.UNI, nuancer(C.boisClair, 1.18), 9)
          disque(m, [(s * l) / 2 + e + s * 0.004, cy, cz], [s, 0, 0], k * 0.66, MAT.UNI, nuancer(CEDRE, 1.05), 8)
        }
      }
  })
}
/** l'ancre de pierre, percée d'un trou pour le câble et de deux pour les pieux */
export function ancre(m: Maillage, x: number, y: number, z: number, a: number, k = 1, couchee = false): void {
  const t = nuancer(C.pierre, 0.8 + m.rnd() * 0.3)
  m.dans(x, y, z, a, () => {
    const e = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.5)
    // debout : trapèze épais, coins rognés
    const p = (i: number, j: number): V3 => {
      const [b, f] = [((i + 0.5) / 12) * 2 * PI, (j / 5 - 0.5) * PI]
      const v = e(sin(f)) * 0.5 + 0.5
      const [u, d] = [e(sin(b)) * Math.pow(cos(f), 0.3) * mix(0.25, 0.15, v), e(cos(b)) * Math.pow(cos(f), 0.4) * 0.07]
      return couchee ? [u, 0.07 + d, v * 0.62 - 0.31] : [u, v * 0.62, d]
    }
    nappe(m, Array.from({ length: 6 }, (_, j) => Array.from({ length: 13 }, (_, i) => p(i % 12, j))), MAT.PIERRE, t, { ferme: true })
    const trou = (u: number, v: number, r: number) => {
      for (const s of couchee ? [1] : [-1, 1]) disque(m, couchee ? [u, 0.143, v - 0.31] : [u, v, s * 0.073], couchee ? [0, 1, 0] : [0, 0, s], r, MAT.UNI, C.noir, 6)
    }
    trou(0, 0.5, 0.042)
    for (const s of [-1, 1]) trou(s * 0.12, 0.13, 0.034)
    const l: V3[] = couchee ? [[0, 0.1, 0.1], [0, 0.19, 0.22], [0.05, 0.1, 0.36], [0.16, 0.025, 0.5], [0.34, 0.02, 0.44]] : [[0, 0.5, -0.09], [0, 0.6, -0.05], [0, 0.63, 0.04], [0.02, 0.5, 0.1], [0.06, 0.2, 0.12], [0.12, 0.02, 0.2], [0.3, 0.02, 0.26]]
    tube(m, l, 0.02, MAT.UNI, CHANVRE, 4)
  }, k)
}

/** une nasse d'osier : un ventre à claire-voie et sa gueule en entonnoir */
export function nasse(m: Maillage, x: number, y: number, z: number, a: number, k = 1): void {
  m.dans(x, y + 0.2 * k, z, a, () => {
    const r = (u: number) => 0.2 * Math.pow(sin(0.35 + u * 2.3), 0.7)
    const t = nuancer(OSIER, 0.85 + m.rnd() * 0.3)
    for (let i = 0; i < 4; i++) tube(m, Array.from({ length: 10 }, (_, j): V3 => [cos(j * 0.698) * r(i / 3), sin(j * 0.698) * r(i / 3), -0.35 + i * 0.233]), i % 3 ? 0.009 : 0.014, MAT.UNI, t, 3)
    for (let j = 0; j < 10; j++) tube(m, Array.from({ length: 4 }, (_, i): V3 => [cos(j * 0.6283) * r(i / 3), sin(j * 0.6283) * r(i / 3), -0.35 + i * 0.233]), 0.008, MAT.UNI, nuancer(t, 0.9), 3)
    // l'entonnoir : le poisson entre, il ne ressort pas
    for (let j = 0; j < 7; j++) tube(m, [[cos(j * 0.898) * r(1), sin(j * 0.898) * r(1), 0.35], [cos(j * 0.898 + 0.3) * 0.05, sin(j * 0.898 + 0.3) * 0.05, 0.1]], 0.007, MAT.UNI, nuancer(t, 0.7), 3)
  }, k)
}

// ── Les filets ───────────────────────────────────────────────────────────────

/**
 * Un filet jeté sur la surface `p(u, v)`, mailles en losange. Chaque brin est un
 * ruban couché sur la surface : de près on voit le nœud, de loin le voile.
 */
export function filet(m: Maillage, p: (u: number, v: number) => V3, nx: number, ny: number, t: Teinte = OSIER, o: { lest?: boolean; flotteurs?: boolean; r?: number } = {}): void {
  const g = (i: number, j: number) => p(i / nx, j / ny)
  const normale = (i: number, j: number) => norm(cross(sub(g(Math.min(nx, i + 0.5), j), g(Math.max(0, i - 0.5), j)), sub(g(i, Math.min(ny, j + 0.5)), g(i, Math.max(0, j - 0.5)))))
  const w = o.r ?? 0.0065
  const ruban = (i: number, j: number, s: number) => {
    let k = -1
    for (let q = 0; i + q * s >= 0 && i + q * s <= nx && j + q <= ny; q++) {
      const [a, b] = [i + q * s, j + q]
      const c = g(a, b)
      const n = normale(a, b)
      const d = sub(g(Math.max(0, Math.min(nx, a + s * 0.5)), Math.min(ny, b + 0.5)), g(Math.max(0, Math.min(nx, a - s * 0.5)), Math.max(0, b - 0.5)))
      const l = norm(cross(n, d))
      const c2 = nuancer(t, 0.84 + ((a * 5 + b * 3) % 4) * 0.09)
      for (const e of [-1, 1]) m.sommet([c[0] + l[0] * w * e, c[1] + l[1] * w * e, c[2] + l[2] * w * e], n, c2, 0, 0, MAT.UNI)
      if (k >= 0) m.idx.push(k, k + 1, k + 3, k, k + 3, k + 2)
      k = m.n - 2
    }
  }
  for (let i = 0; i <= nx; i += 2) {
    ruban(i, 0, 1)
    ruban(i, 0, -1)
  }
  for (let j = 2; j < ny; j += 2) {
    ruban(0, j, 1)
    ruban(nx - (nx % 2), j, -1)
  }
  if (o.lest) {
    tube(m, Array.from({ length: nx + 1 }, (_, i) => g(i, ny)), 0.011, MAT.UNI, CHANVRE, 3)
    for (let i = 1; i < nx; i += 2) tourne(m, ...g(i, ny), [[0.012, -0.035], [0.028, 0], [0.012, 0.035]], 4, MAT.UNI, C.argile)
  }
  if (o.flotteurs) {
    tube(m, Array.from({ length: nx + 1 }, (_, i) => g(i, 0)), 0.013, MAT.UNI, CHANVRE, 3)
    for (let i = 1; i < nx; i += 3) tourne(m, ...g(i, 0), [[0.024, -0.045], [0.05, 0], [0.024, 0.045]], 6, MAT.UNI, nuancer(C.boisClair, 1.02))
  }
}
/** un filet en tas, comme on le laisse en débarquant, ses flotteurs dessus */
export function tasDeFilet(m: Maillage, x: number, y: number, z: number, r = 0.4, t: Teinte = OSIER): void {
  const g = m.rnd() * 9
  const q = (u: number, v: number): V3 => {
    const a = u * 2 * PI
    const b = 1 - v
    const h = 0.42 * r * Math.pow(1 - b * b, 0.7) * (1 + 0.3 * sin(a * 3 + g) * b)
    const l = r * b * (1 + 0.16 * sin(a * 2 + g) + 0.09 * sin(a * 5 - g))
    return [x + sin(a) * l, y + h + 0.02 * sin(a * 9 + b * 22), z + cos(a) * l]
  }
  nappe(m, Array.from({ length: 5 }, (_, j) => Array.from({ length: 15 }, (_, i) => q((i % 14) / 14, j / 4))), MAT.CHAUME, (i, j) => nuancer(t, 0.62 + ((i * 7 + j * 5) % 5) * 0.09), { ferme: true })
  filet(m, (u, v) => { const p = q(u, v * 0.9); return [p[0], p[1] + 0.014, p[2]] }, 14, 5, nuancer(t, 1.25), { r: 0.005 })
  for (let i = 0; i < 5; i++) {
    const p = q((i * 0.27) % 1, 0.25 + (i % 3) * 0.2)
    m.dans(p[0], p[1] + 0.03, p[2], i * 1.3, () => tube(m, [[-0.05, 0, 0], [0, 0.005, 0], [0.05, 0, 0]], (u) => 0.022 + 0.018 * sin(u * PI), MAT.UNI, i % 2 ? nuancer(C.boisClair, 1.02) : C.argile, 5))
  }
}
/** deux chevalets, une traverse, et le filet qu'on y ravaude */
export function claieAFilet(m: Maillage, L = 2.3, H = 1.5, t: Teinte = OSIER): void {
  for (const s of [-1, 1]) {
    for (const d of [-0.35, 0.18]) tube(m, [[(s * L) / 2, 0, d], [(s * L) / 2, H + 0.1, -d * 0.08]], (u) => 0.044 - u * 0.012, MAT.BOIS, C.bois, 6)
    corde(m, [(s * L) / 2 - 0.05, H - 0.03, 0.04], [(s * L) / 2 + 0.05, H - 0.09, -0.04], 0.012)
  }
  tube(m, pendre([-L / 2 - 0.18, H - 0.04, 0], [L / 2 + 0.18, H - 0.04, 0], 0.03, 4), 0.034, MAT.BOIS, C.boisClair, 6)
  // il bouillonne entre ses attaches et fait un pli en touchant terre
  filet(m, (u, v) => [-L / 2 + 0.1 + u * (L - 0.2), H - 0.06 - v * (H - 0.24 + 0.1 * sin(u * 9)) - 0.05 * Math.abs(sin(u * PI * 4)) * (1 - v), 0.05 + 0.13 * sin(v * PI) * (1 + 0.4 * sin(u * 12)) + v * v * 0.12], 20, 11, t, { lest: true, flotteurs: true })
}

// ── Ce qui habille un mur, face à +Z ─────────────────────────────────────────

/** un contrefort : il s'épaissit vers le sol, sa tête en glacis rejette la pluie */
export function contrefort(m: Maillage, x: number, y: number, z: number, h: number, w = 0.42, d = 0.42, t: Teinte = C.pierreClaire): void {
  const [a, b, e] = [x - w / 2, x + w / 2, d * 0.42]
  const [t0, t1] = [y + h * 0.88, y + h]
  m.quad([a, y, z + d], [b, y, z + d], [b, t0, z + e], [a, t0, z + e], MAT.PIERRE, t, a, y)
  m.quad([a, t0, z + e], [b, t0, z + e], [b, t1, z], [a, t1, z], MAT.PIERRE, nuancer(t, 1.05), a, 0)
  m.quad([b, y, z + d], [b, y, z], [b, t1, z], [b, t0, z + e], MAT.PIERRE, t, 0, y)
  m.quad([a, y, z], [a, y, z + d], [a, t0, z + e], [a, t1, z], MAT.PIERRE, t, 0, y)
  // le ressaut du pied, et la dalle qui coiffe
  m.boite(x, y, z + d * 0.55, w + 0.12, h * 0.13, d * 1.18, MAT.PIERRE, nuancer(t, 0.86))
  m.boite(x, t0 - 0.05, z + e * 0.55, w + 0.08, 0.055, e * 1.2, MAT.PIERRE, nuancer(t, 1.04), true)
}
/** une baie grillagée : appui et linteau de pierre, croisillons de bronze */
export function grille(m: Maillage, x: number, y: number, z: number, w: number, h: number, creux = 0): void {
  m.boite(x, y - 0.09, z + 0.045, w + 0.24, 0.09, 0.19, MAT.PIERRE, nuancer(C.pierreClaire, 1.05), true)
  m.boite(x, y + h, z + 0.035, w + 0.34, 0.15, 0.13, MAT.PIERRE, C.pierreClaire, true)
  for (const s of [-1, 1]) m.boite(x + s * (w / 2 + 0.05), y, z + 0.02, 0.1, h, 0.09, MAT.PIERRE, nuancer(C.pierreClaire, 0.94))
  if (!creux) m.quad([x - w / 2, y, z + 0.008], [x + w / 2, y, z + 0.008], [x + w / 2, y + h, z + 0.008], [x - w / 2, y + h, z + 0.008], MAT.FENETRE, C.noir)
  const [nx, ny] = [Math.round(w / 0.13), Math.round(h / 0.16)]
  const f = z + (creux ? -creux : 0.035)
  for (let i = 1; i < nx; i++) tube(m, [[x - w / 2 + (i * w) / nx, y, f], [x - w / 2 + (i * w) / nx, y + h, f]], 0.012, MAT.BRONZE, nuancer(C.bronze, 0.72), 4)
  for (let j = 1; j < ny; j++) tube(m, [[x - w / 2, y + (j * h) / ny, f + 0.012], [x + w / 2, y + (j * h) / ny, f + 0.012]], 0.011, MAT.BRONZE, nuancer(C.bronze, 0.66), 4)
}
/** un auvent de toile rayée, tendu du mur à deux perches et qui s'affaisse entre elles */
export function auventToile(m: Maillage, x: number, y: number, z: number, w: number, d: number, t: Teinte, chute = 0.45, pied = -y): void {
  const nb = Math.max(4, Math.round(w / 0.28))
  const q = (u: number, v: number): V3 => [x - w / 2 + u * w, y - v * chute - (0.1 * sin(v * PI) + 0.05 * v) * Math.pow(sin(((u * 2) % 1.0001) * PI), 0.8), z + v * d]
  for (let i = 0; i < nb; i++) {
    const c = nuancer(i % 2 ? C.creme : t, 0.9 + ((i * 7) % 5) * 0.03)
    const [a, b] = [i / nb, (i + 1) / nb]
    // du bas vers le haut : la toile se lit de devant
    nappe(m, [1, 0.72, 0.42, 0.16, 0].map((v) => [q(a, v), q(b, v)]), MAT.TISSU, c)
    const [e, f] = [q(a, 1), q(b, 1)]
    const l = 0.14 + 0.03 * sin(i * 2.7)
    m.panneau([[e[0], e[1] - l, e[2] + 0.02], [f[0], f[1] - l - 0.02, f[2] + 0.02], f, e], [[0, 0], [0.24, 0], [0.24, l], [0, l]], [0, 0.1, 1], MAT.TISSU, nuancer(c, 0.93), [60, 60, 0, 0])
  }
  for (const u of [0, 0.5, 1]) {
    const h = q(u, 1)
    tube(m, [[h[0] + (u - 0.5) * 0.12, y + pied, h[2] + 0.04], [h[0], h[1] + 0.08, h[2]]], 0.03, MAT.BOIS, nuancer(C.bois, 0.9), 6)
    tube(m, [q(u, 0), q(u, 0.42), q(u, 1)].map(([a, b, c]): V3 => [a, b - 0.03, c]), 0.02, MAT.BOIS, C.boisSombre, 5)
  }
  tube(m, [q(0, 1), q(0.5, 1), q(1, 1)].map(([a, b, c], i): V3 => [a + (i - 1) * 0.12, b, c]), 0.024, MAT.BOIS, C.bois, 5)
  // les tirants qu'on a noués où l'on a pu
  for (const s of [0, 1]) { const h = q(s, 1); corde(m, h, [h[0] + (s - 0.5) * 0.5, y + pied, h[2] + 0.45], 0.009) }
}
/** le lierre, vert en toute saison : il part du pied, s'étale et retombe. `l` : les touffes [x, y, demi-largeur, demi-hauteur] */
export function lierre(m: Maillage, z: number, l: [number, number, number, number][], pieds: [number, number][] = []): void {
  for (const [x, y] of pieds)
    for (const e of [-0.09, 0.05]) tube(m, [[x + e, -0.1, z + 0.06], [x - e * 0.6, y * 0.35, z + 0.035], [x + e * 1.8, y * 0.7, z + 0.05], [x - e, y, z + 0.04]], (u) => 0.03 - u * 0.016, MAT.BOIS, [112, 92, 72], 5)
  for (const [x, y, rx, ry] of l) houppier(m, [x, y, z + 0.09], [rx, ry, 0.13], Math.round(300 * rx * ry + 32), 0.118, [84, 108, 56], { bouquets: 5, large: 0.95, long: 1, monte: -0.05, clair: 1.15 })
}
/** le dauphin des enseignes : un arc bondissant, tourné vers `s` */
export function dauphin(m: Maillage, x: number, y: number, z: number, k: number, s: number, t: Teinte, mat: number = MAT.BRONZE): void {
  const p = (u: number): V3 => [x + s * k * (u - 0.5), y + k * (0.34 * sin(Math.pow(u, 0.85) * PI) - 0.08), z]
  const r = (u: number) => k * (u > 0.9 ? 0.028 * (1.1 - u) * 6 : 0.012 + 0.1 * Math.pow(sin(Math.pow(u, 1.5) * PI * 0.96), 0.8))
  tube(m, Array.from({ length: 10 }, (_, i) => p(i / 9)), r, mat, (u) => nuancer(t, 0.85 + u * 0.25), 7)
  // la queue, l'aileron, la nageoire : des lames
  const lame = (a: V3, b: V3, c: V3) => { const n = m.n; for (const q of [a, b, c]) m.sommet(q, [0, 0.2, 0.98], t, q[0], q[1], mat); m.idx.push(n, n + 1, n + 2) }
  const [q0, d, v] = [p(0.02), p(0.52), p(0.66)]
  lame(q0, [q0[0] - s * k * 0.16, q0[1] + k * 0.08, z + k * 0.03], [q0[0] - s * k * 0.06, q0[1] + k * 0.01, z + k * 0.02])
  lame(q0, [q0[0] - s * k * 0.1, q0[1] - k * 0.15, z + k * 0.03], [q0[0] - s * k * 0.02, q0[1] - k * 0.05, z + k * 0.02])
  lame([d[0] + s * k * 0.06, d[1] + k * 0.08, z], [d[0] - s * k * 0.12, d[1] + k * 0.21, z + k * 0.01], [d[0] - s * k * 0.1, d[1] + k * 0.08, z])
  lame([v[0] + s * k * 0.04, v[1] - k * 0.05, z + k * 0.07], [v[0] - s * k * 0.12, v[1] - k * 0.2, z + k * 0.1], [v[0] - s * k * 0.08, v[1] - k * 0.05, z + k * 0.08])
}
/** le trident du maître des lieux, debout sur (x, y) */
export function trident(m: Maillage, x: number, y: number, z: number, h: number, t: Teinte = C.or): void {
  tube(m, [[x, y, z], [x, y + h * 0.7, z]], h * 0.02, MAT.BRONZE, t, 6)
  for (const s of [-1, 0, 1]) tube(m, [[x, y + h * 0.62, z], [x + s * h * 0.16, y + h * 0.68, z], [x + s * h * 0.17, y + h * 0.84, z], [x + s * h * 0.15, y + h * (s ? 0.97 : 1.04), z]], (u) => h * 0.024 * (1 - u * u * 0.85), MAT.BRONZE, t, 5)
}
/** un bandeau de vagues qui s'enroulent, peintes ou taillées, de `x0` à `x1` */
export function vagues(m: Maillage, x0: number, x1: number, y: number, z: number, h: number, t: Teinte, mat: number = MAT.ENDUIT): void {
  const nb = Math.max(1, Math.round((x1 - x0) / (h * 1.5)))
  const l = (x1 - x0) / nb
  for (let i = 0; i < nb; i++) {
    const o = m.n
    const c: [number, number][] = [[0, 0], [0.98, 0], [0.98, 0.1], [0.72, 0.34], [0.66, 0.62], [0.74, 0.84], [0.9, 0.8], [0.86, 0.98], [0.62, 1], [0.4, 0.78], [0.24, 0.42]]
    for (const [u, v] of c) m.sommet([x0 + (i + u) * l, y + v * h, z], [0, 0, 1], t, x0 + (i + u) * l, y + v * h, mat)
    for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [0, 3, 10], [10, 3, 4], [10, 4, 9], [9, 4, 5], [9, 5, 8], [8, 5, 6], [8, 6, 7]]) m.idx.push(o + a, o + b, o + d)
  }
}
/** un triglyphe peint : ses trois montants et la rainure d'ombre entre eux, vus de face et de biais */
export function glyphes(m: Maillage, x: number, y: number, z: number, w: number, h: number): void {
  const face = (a: number, b: number, d: number, t: Teinte) => m.quad([a, y, z + d], [b, y, z + d], [b, y + h, z + d], [a, y + h, z + d], MAT.ENDUIT, t)
  face(x - w / 2, x + w / 2, 0.014, nuancer(P.bleu, 0.6))
  for (const k of [-0.34, 0, 0.34]) {
    const [a, b] = [x + (k - 0.11) * w, x + (k + 0.11) * w]
    face(a, b, 0.034, P.bleu)
    for (const [u, f, g] of [[a, 0, 0.034], [b, 0.034, 0]]) m.quad([u, y, z + f], [u, y, z + g], [u, y + h, z + g], [u, y + h, z + f], MAT.ENDUIT, nuancer(P.bleu, 0.85))
  }
}
/** une lampe à huile pendue à sa console */
export function lanterne(a: Atelier, x: number, y: number, z: number, lum = 1.5): void {
  const { m } = a
  tube(m, [[x, y + 0.2, z], [x, y + 0.3, z + 0.14], [x, y + 0.27, z + 0.28]], 0.016, MAT.BRONZE, C.bronze, 5)
  corde(m, [x, y + 0.27, z + 0.28], [x, y + 0.06, z + 0.28], 0.006)
  tourne(m, x, y - 0.05, z + 0.28, [[0.03, 0], [0.09, 0.03], [0.1, 0.07], [0.05, 0.075]], 9, MAT.BRONZE, C.bronze)
  a.flamme(x, y + 0.02, z + 0.28, 0.17, lum)
}

// ── Les quais ────────────────────────────────────────────────────────────────

/** un dallage de grandes pierres usées, aucune tout à fait au niveau de sa voisine. `non` : là où l'on n'en pose pas */
export function dallage(m: Maillage, x0: number, z0: number, x1: number, z1: number, y: number, o: { rang?: number; large?: number; t?: Teinte; non?: (x: number, z: number) => boolean } = {}): void {
  const rangs = Math.max(1, Math.round((z1 - z0) / (o.rang ?? 0.62)))
  const d = (z1 - z0) / rangs
  for (let j = 0; j < rangs; j++) {
    let x = x0 - (j % 2 ? 0 : (o.large ?? 0.9) * 0.45)
    while (x < x1 - 0.12) {
      const w = (o.large ?? 0.9) * (0.7 + m.rnd() * 0.65)
      const [a, b] = [Math.max(x0, x), x1 - (x + w) < 0.3 ? x1 : x + w]
      x = b
      if (b - a < 0.12 || o.non?.((a + b) / 2, z0 + (j + 0.5) * d)) continue
      const [c, e] = [z0 + j * d, z0 + (j + 1) * d]
      const h = y + 0.012 + m.rnd() * 0.016
      const [px, pz] = [(m.rnd() - 0.5) * 0.012, (m.rnd() - 0.5) * 0.012]
      const t = nuancer(o.t ?? C.pierreClaire, 0.8 + m.rnd() * 0.3)
      const [g, k] = [0.012, 0.035 + m.rnd() * 0.02]
      const haut: V3[] = [[a + k, h - px + pz, e - k], [b - k, h + px + pz, e - k], [b - k, h + px - pz, c + k], [a + k, h - px - pz, c + k]]
      const bas: V3[] = [[a + g, y - 0.03, e - g], [b - g, y - 0.03, e - g], [b - g, y - 0.03, c + g], [a + g, y - 0.03, c + g]]
      const o0 = m.n
      // l'arête est émoussée : la normale penche au bord, le dessus reste plat
      haut.forEach((p, i) => m.sommet(p, norm([(i === 0 || i === 3 ? -1 : 1) * 0.12, 1, (i < 2 ? 1 : -1) * 0.12]), t, p[0], p[2], MAT.PAVE))
      m.idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3)
      bas.forEach((p, i) => m.sommet(p, norm([(i === 0 || i === 3 ? -1 : 1) * 0.8, 0.5, (i < 2 ? 1 : -1) * 0.8]), nuancer(t, 0.72), p[0], p[2], MAT.PAVE))
      for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; m.idx.push(o0 + 4 + i, o0 + 4 + n, o0 + n, o0 + 4 + i, o0 + n, o0 + i) }
    }
  }
}
/** une flaque laissée par les seaux et les embruns : la pierre boit autour, le ciel se pose au milieu */
export function flaque(m: Maillage, x: number, y: number, z: number, rx: number, rz: number): void {
  const g = m.rnd() * 9
  const N = 18
  const rond = (k: number, h: number, t: Teinte, mat: number) => {
    const o = m.sommet([x, h, z], [0, 1, 0], t, x, z, mat)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 2 * PI
      const q = (0.76 + 0.2 * sin(a * 2 + g) + 0.13 * sin(a * 3 - g * 2) + 0.08 * sin(a * 5 + g)) * k
      m.sommet([x + cos(a) * rx * q, h, z - sin(a) * rz * q], [0, 1, 0], t, x + cos(a) * rx * q, z - sin(a) * rz * q, mat)
      m.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % N))
    }
  }
  rond(1.28, y - 0.002, nuancer(C.pierreSombre, 0.62), MAT.PAVE)
  rond(0.86, y + 0.002, nuancer(EAU, 0.66), MAT.BRONZE)
}
/** la ligne d'eau d'un mur de quai, face à +Z : la frange d'algues que la houle peigne, et les moules en grappes */
export function algues(m: Maillage, x0: number, x1: number, y: number, z: number): void {
  const nb = Math.round((x1 - x0) / 0.19)
  const base = m.n
  for (let i = 0; i <= nb; i++) {
    const x = mix(x0, x1, i / nb)
    const q = m.rnd()
    const c = meler([62, 78, 34], [96, 92, 40], m.rnd())
    const h = [y + 0.06 + m.rnd() * 0.09, y - 0.05, y - 0.16 - q * 0.3]
    h.forEach((v, j) => m.sommet([x + (j === 2 ? (m.rnd() - 0.5) * 0.08 : 0), v, z + [0.004, 0.035 + q * 0.02, 0.05][j]], norm([(m.rnd() - 0.5) * 0.7, 0.35, 1]), nuancer(c, [0.75, 1.15, 0.55][j]), x, v, MAT.CHAUME))
    if (i) for (let j = 0; j < 2; j++) { const k = base + (i - 1) * 3 + j; m.idx.push(k + 1, k + 4, k + 3, k + 1, k + 3, k) }
  }
  for (let i = 0; i < (x1 - x0) * 1.2; i++) {
    const [cx, cy] = [mix(x0 + 0.1, x1 - 0.1, m.rnd()), y + 0.04 + m.rnd() * 0.12]
    for (let j = 0; j < 4; j++) {
      const [u, v, k] = [cx + (m.rnd() - 0.5) * 0.2, cy + (m.rnd() - 0.5) * 0.12, 0.022 + m.rnd() * 0.016]
      const t: Teinte = [30 + m.rnd() * 24, 32 + m.rnd() * 20, 38 + m.rnd() * 20]
      const o = m.sommet([u, v, z + k * 1.3], [0, 0.3, 0.95], nuancer(t, 1.3), 0, 0, MAT.UNI)
      const w = m.rnd() * 6
      for (let s = 0; s < 5; s++) m.sommet([u + cos(w + s * 1.2566) * k * (s % 2 ? 0.7 : 1.1), v + sin(w + s * 1.2566) * k * 1.5, z], [cos(w + s * 1.2566) * 0.8, sin(w + s * 1.2566) * 0.8, 0.5], t, 0, 0, MAT.UNI)
      for (let s = 0; s < 5; s++) m.idx.push(o, o + 1 + s, o + 1 + ((s + 1) % 5))
    }
  }
}
/** une pièce de toile cousue sur l'accroc, ses points de fil autour ; `c` est son centre sur la surface `p` */
export function rapiecer(m: Maillage, p: (u: number, v: number) => V3, [u, v]: [number, number], [du, dv]: [number, number], t: Teinte): void {
  const q = (a: number, b: number): V3 => p(u + a * du, v + b * dv)
  const n = norm(cross(sub(q(0.5, 0), q(-0.5, 0)), sub(q(0, 0.5), q(0, -0.5))))
  const e = (a: number, b: number, h: number): V3 => { const c = q(a, b); return [c[0] + n[0] * h, c[1] + n[1] * h, c[2] + n[2] * h] }
  nappe(m, [-0.5, 0, 0.5].map((b) => [-0.5, 0, 0.5].map((a) => e(a, b, 0.012))), MAT.TISSU, t)
  for (let i = 0; i < 12; i++) {
    const s = (i % 3) / 2 - 0.5
    const [a, b] = i < 3 ? [s, -0.5] : i < 6 ? [s, 0.5] : i < 9 ? [-0.5, s] : [0.5, s]
    const [ca, cb] = i < 6 ? [0, 0.12] : [0.12, 0]
    corde(m, e(a - ca, b - cb, 0.018), e(a + ca, b + cb, 0.018), 0.005)
  }
}
