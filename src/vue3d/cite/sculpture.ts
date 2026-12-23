/*
 * ═════════════════════════ L'ATELIER DU SCULPTEUR ═════════════════════════
 *
 * Un corps vivant ne se compose pas de poutres et de boules : les muscles s'y
 * fondent les uns dans les autres. Ici, on modèle comme à la glaise. Des masses
 * qui se soudent, puis une peau que l'on tire dessus, une fois pour toutes au
 * lancement ; les deux chevaux de la porte sortent du même moule.
 *
 * On y trouve aussi ce qu'un ciseau pose sur une pierre : lettres, bossages,
 * palmettes.
 */

import { C, hex, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { cos, meler, nuancer, P, PI, sin } from './commun'

// ── la glaise ───────────────────────────────────────────────────────────────

/**
 * Une masse tient en seize nombres : genre, fondu (négatif, elle creuse), la
 * sphère qui la contient, puis ses deux bouts et ses rayons, ou son centre, ses
 * demi-axes et son inclinaison. À plat dans un tableau : on les relit cent mille
 * fois par corps.
 */
const M = 16
const enum K { OEUF, FONDU, CX, CY, CZ, R, AX, AY, AZ, BX, BY, BZ, RA, RB, FX }

export class Glaise {
  private l: number[] = []
  private f = new Float64Array(0)
  private sol = -1e9

  /** un fuseau d'un point à un autre ; `fx` au-delà de 1 l'aplatit de profil */
  fuseau(a: V3, b: V3, ra: number, rb: number, k = 0.05, fx = 1): this {
    this.l.push(0, k, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(...sub(b, a)) / 2 + Math.max(ra, rb), ...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], ra, rb, fx, 0)
    return this
  }
  /** un œuf, incliné de `i` autour de l'axe x ; `k` négatif le retire au lieu de l'ajouter */
  oeuf(a: V3, b: V3, k = 0.05, i = 0): this {
    this.l.push(1, k, ...a, Math.max(...b), ...a, ...b, cos(i), sin(i), 0, 0)
    return this
  }
  /** tranche tout ce qui passe sous cette cote */
  poser(y: number): this {
    this.sol = y
    this.f = Float64Array.from(this.l)
    return this
  }
  /** les mêmes masses des deux côtés de l'axe */
  paire(f: (s: 1 | -1) => void): this {
    f(1)
    f(-1)
    return this
  }
  /** les masses qui comptent à moins de `r` d'un point : les autres, on ne les interroge pas */
  proches(x: number, y: number, z: number, r: number): number[] {
    const { f } = this
    const l: number[] = []
    for (let o = 0; o < f.length; o += M) {
      const [a, b, c, d] = [x - f[o + K.CX], y - f[o + K.CY], z - f[o + K.CZ], f[o + K.R] + r + Math.abs(f[o + K.FONDU])]
      if (a * a + b * b + c * c < d * d) l.push(o)
    }
    return l
  }

  /** à quelle distance est la peau : négatif dedans, positif dehors */
  distance(x: number, y: number, z: number, l: number[] = this.proches(x, y, z, 9)): number {
    const { f } = this
    let d = 1
    for (let i = 0; i < l.length; i++) {
      const o = l[i]
      const px = x - f[o + K.AX]
      const py = y - f[o + K.AY]
      const pz = z - f[o + K.AZ]
      let e: number
      if (f[o]) {
        const c = f[o + K.RA]
        const s = f[o + K.RB]
        const [ra, rb, rc] = [f[o + K.BX], f[o + K.BY], f[o + K.BZ]]
        const u = px / ra
        const v = (py * c - pz * s) / rb
        const w = (py * s + pz * c) / rc
        const k0 = Math.sqrt(u * u + v * v + w * w)
        const k1 = Math.sqrt((u * u) / (ra * ra) + (v * v) / (rb * rb) + (w * w) / (rc * rc))
        e = k0 < 1e-5 ? -Math.min(ra, rb, rc) : (k0 * (k0 - 1)) / k1
      } else {
        const fx = f[o + K.FX]
        const qx = px * fx
        const bx = f[o + K.BX] * fx
        const by = f[o + K.BY]
        const bz = f[o + K.BZ]
        let t = (qx * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const ux = qx - bx * t
        const uy = py - by * t
        const uz = pz - bz * t
        e = Math.sqrt(ux * ux + uy * uy + uz * uz) - (f[o + K.RA] + (f[o + K.RB] - f[o + K.RA]) * t)
      }
      const k = f[o + 1]
      if (k >= 0) {
        const q = k - Math.abs(d - e)
        d = e < d ? e : d
        if (q > 0) d -= (q * q) / (4 * k)
      } else {
        const q = -k - Math.abs(d + e)
        d = d > -e ? d : -e
        if (q > 0) d -= (q * q) / (4 * k)
      }
    }
    return d > this.sol - y ? d : this.sol - y
  }
  pente(x: number, y: number, z: number, e: number, l: number[]): V3 {
    // quatre mesures suffisent, aux sommets d'un tétraèdre
    const a = this.distance(x + e, y - e, z - e, l)
    const b = this.distance(x - e, y - e, z + e, l)
    const c = this.distance(x - e, y + e, z - e, l)
    const d = this.distance(x + e, y + e, z + e, l)
    return norm([a - b - c + d, -a - b + c + d, -a + b - c + d])
  }
}

/** une peau tirée sur la glaise : positions, normales, creux de 0 (à l'abri) à 1, triangles */
export interface Moulage {
  p: number[]
  n: number[]
  ao: number[]
  t: number[]
}
/**
 * La peau passe par les cases que la surface traverse, un sommet par case. On ne
 * mesure que les blocs proches d'elle : le reste n'est que du vide ou du plein.
 */
export function mouler(g: Glaise, [x0, y0, z0, x1, y1, z1]: [number, number, number, number, number, number], pas: number): Moulage {
  const B = 4
  const [bx, by, bz] = [x1 - x0, y1 - y0, z1 - z0].map((d) => Math.ceil(d / pas / B))
  const [nx, ny, nz] = [bx * B + 1, by * B + 1, bz * B + 1]
  const v = new Float32Array(nx * ny * nz).fill(NaN)
  const voisins: (number[] | null)[] = []
  const rayon = pas * B * 0.88
  for (let k = 0; k < bz; k++)
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++) {
        const [cx, cy, cz] = [x0 + (i + 0.5) * B * pas, y0 + (j + 0.5) * B * pas, z0 + (k + 0.5) * B * pas]
        const l = g.proches(cx, cy, cz, rayon)
        const c = l.length ? g.distance(cx, cy, cz, l) : 1
        const proche = Math.abs(c) < rayon * 1.6
        voisins.push(proche ? l : null)
        // loin de la peau, personne ne relira ces cotes
        if (!proche) continue
        for (let e = 0; e <= B; e++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) {
          const q = i * B + a + nx * (j * B + b + ny * (k * B + e))
          // un bord commun à deux blocs ne se mesure qu'une fois
          if (v[q] !== v[q]) v[q] = g.distance(x0 + (i * B + a) * pas, y0 + (j * B + b) * pas, z0 + (k * B + e) * pas, l)
        }
      }
  const m: Moulage = { p: [], n: [], ao: [], t: [] }
  const rang = new Int32Array(nx * ny * nz).fill(-1)
  // les huit coins d'une case, et ses douze arêtes
  const pas8 = Array.from({ length: 8 }, (_, i) => (i & 1) + nx * (((i >> 1) & 1) + ny * (i >> 2)))
  const aretes = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [1, 2, 4].filter((b) => !(i & b)).flatMap((b) => [i, i | b]))
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const l = voisins[((k / B) | 0) * bx * by + ((j / B) | 0) * bx + ((i / B) | 0)]
        if (!l) continue
        const e = i + nx * (j + ny * k)
        const plein = v[e] < 0
        let mixte = false
        for (let c = 1; c < 8 && !mixte; c++) mixte = v[e + pas8[c]] < 0 !== plein
        if (!mixte) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let nb = 0
        for (let q = 0; q < 24; q += 2) {
          const a = aretes[q]
          const b = aretes[q + 1]
          const va = v[e + pas8[a]]
          const vb = v[e + pas8[b]]
          if (va < 0 === vb < 0) continue
          const u = va / (va - vb)
          sx += (a & 1) + ((b & 1) - (a & 1)) * u
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * u
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * u
          nb++
        }
        let [x, y, z] = [x0 + (i + sx / nb) * pas, y0 + (j + sy / nb) * pas, z0 + (k + sz / nb) * pas]
        const n = g.pente(x, y, z, pas * 0.4, l)
        // la moyenne des arêtes rabote les reliefs : on ramène le sommet sur la peau
        const d = Math.max(-pas, Math.min(pas, g.distance(x, y, z, l)))
        ;[x, y, z] = [x - n[0] * d, y - n[1] * d, z - n[2] * d]
        rang[e] = m.p.length / 3
        m.p.push(x, y, z)
        m.n.push(...n)
        m.ao.push(Math.max(0, Math.min(1, g.distance(x + n[0] * 0.07, y + n[1] * 0.07, z + n[2] * 0.07, l) / 0.07)))
      }
  const TRIS = [[1, nx, nx * ny], [nx, nx * ny, 1], [nx * ny, 1, nx]]
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const e = i + nx * (j + ny * k)
        if (rang[e] < 0) continue
        for (const [dq, du, dv] of TRIS) {
          if (v[e] < 0 === v[e + dq] < 0) continue
          const [a, b, c, d] = [rang[e], rang[e - du], rang[e - du - dv], rang[e - dv]]
          if (a < 0 || b < 0 || c < 0 || d < 0) continue
          if (v[e] < 0) m.t.push(a, b, c, a, c, d)
          else m.t.push(a, c, b, a, d, c)
        }
      }
  return m
}

/** pose un moulage dans le repère en cours ; `teinte` lit la place, la normale et le creux */
export function couler(m: Maillage, q: Moulage, mat: number, teinte: (p: V3, n: V3, ao: number) => Teinte, [sx, sz]: [number, number] = [1, 1]): void {
  const base = m.n
  for (let i = 0; i < q.ao.length; i++) {
    const p: V3 = [q.p[i * 3] * sx, q.p[i * 3 + 1], q.p[i * 3 + 2] * sz]
    const n = norm([q.n[i * 3] / sx, q.n[i * 3 + 1], q.n[i * 3 + 2] / sz])
    m.sommet(p, n, teinte(p, n, q.ao[i]), p[2] + p[0], p[1], mat)
  }
  // retourné comme un gant, il garde sa face dehors
  for (let i = 0; i < q.t.length; i += 3) m.idx.push(base + q.t[i], base + q.t[i + (sx < 0 ? 2 : 1)], base + q.t[i + (sx < 0 ? 1 : 2)])
}

// ── ce qui se tire en longueur : mèches, rênes, racines, tiges ──────────────

/** un brin le long d'une ligne brisée adoucie ; `r(t)` : son rayon, `plat` : son écrasement vers `haut` */
export function brin(m: Maillage, pts: V3[], r: (t: number) => number, seg: number, mat: number, t: Teinte | ((k: number) => Teinte), pas = 3, plat = 1, haut: V3 = [0, 1, 0]): void {
  const q = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]
  const l: V3[] = []
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = i ? 1 : 0; k <= pas; k++) {
      const u = k / pas
      const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]
      l.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)) as unknown as V3)
    }
  const base = m.n
  let long = 0
  let ref = haut
  l.forEach((p, i) => {
    const d = norm(sub(l[Math.min(l.length - 1, i + 1)], l[Math.max(0, i - 1)]))
    let a = cross(d, ref)
    if (Math.hypot(...a) < 0.05) a = cross(d, [1, 0.2, 0])
    a = norm(a)
    const b = cross(a, d)
    ref = b
    const u = i / (l.length - 1)
    const e = r(u)
    const c = typeof t === 'function' ? t(u) : t
    if (i) long += Math.hypot(...sub(p, l[i - 1]))
    for (let s = 0; s <= seg; s++) {
      const w = (s / seg) * 2 * PI
      const [ca, sa] = [cos(w), sin(w)]
      const n = norm([a[0] * ca * plat + b[0] * sa, a[1] * ca * plat + b[1] * sa, a[2] * ca * plat + b[2] * sa])
      m.sommet([p[0] + (a[0] * ca + b[0] * sa * plat) * e, p[1] + (a[1] * ca + b[1] * sa * plat) * e, p[2] + (a[2] * ca + b[2] * sa * plat) * e], n, c, long, w * e, mat)
    }
  })
  for (let i = 0; i < l.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const j = base + i * (seg + 1) + s
      m.idx.push(j, j + seg + 2, j + 1, j, j + seg + 1, j + seg + 2)
    }
}

/** une sangle bouclée autour de la glaise : elle en suit la peau, dans le plan des axes `a` et `b`, sur tout ou partie du tour */
function sangle(m: Maillage, g: Glaise, c: V3, a: V3, b: V3, large: number, ep: number, mat: number, t: Teinte, seg = 28, [de0, a0] = [0, 2 * PI]): void {
  const n = norm(cross(a, b))
  const peau = (w: number, d: number): [V3, V3] => {
    const dir: V3 = [a[0] * cos(w) + b[0] * sin(w), a[1] * cos(w) + b[1] * sin(w), a[2] * cos(w) + b[2] * sin(w)]
    const o: V3 = [c[0] + n[0] * d, c[1] + n[1] * d, c[2] + n[2] * d]
    let r = 0.02
    for (let i = 0; i < 40; i++) {
      const v = g.distance(o[0] + dir[0] * r, o[1] + dir[1] * r, o[2] + dir[2] * r)
      if (v > -0.001) break
      r += Math.max(0.004, -v * 0.8)
    }
    return [[o[0] + dir[0] * r, o[1] + dir[1] * r, o[2] + dir[2] * r], dir]
  }
  const base = m.n
  for (let i = 0; i <= seg; i++) {
    const w = de0 + (i / seg) * (a0 - de0)
    for (const [d, e, k] of [[-1, 0, -0.8], [-0.7, 1, -0.3], [0.7, 1, 0.3], [1, 0, 0.8]]) {
      const [p, dir] = peau(w, (d * large) / 2)
      m.sommet([p[0] + dir[0] * ep * e, p[1] + dir[1] * ep * e, p[2] + dir[2] * ep * e], norm([dir[0] + n[0] * k, dir[1] + n[1] * k, dir[2] + n[2] * k]), t, i * 0.05, d * 0.05, mat)
    }
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < 3; j++) {
      const q = base + i * 4 + j
      m.idx.push(q, q + 5, q + 1, q, q + 4, q + 5)
    }
}

// ── le cheval ───────────────────────────────────────────────────────────────

const HANCHE: V3 = [0, 0.64, -0.2]
const LEVE = 0.7
/** le tronc cabré : de combien vers l'épaule, de combien vers le dos */
export const T = (s: number, v: number, x = 0): V3 => [x, HANCHE[1] + s * sin(LEVE) + v * cos(LEVE), HANCHE[2] + s * cos(LEVE) - v * sin(LEVE)]
/** ce qui penche un œuf dans l'axe du tronc */
const AXE = LEVE

/** la ligne de la crinière, du garrot au toupet */
const CRETE: V3[] = [[0, 1.2, 0.085], [0, 1.31, 0.15], [0, 1.45, 0.235], [0, 1.59, 0.335], [0, 1.695, 0.445], [0, 1.71, 0.535]]

/** un étalon cabré, regard vers +Z, sabots à y = 0 ; hauteur au garrot, debout : 1 */
export function modelerCheval(): Glaise {
  const g = new Glaise()
  // le tronc : bassin, tonneau, cage, garrot
  g.oeuf(T(0.02, 0), [0.15, 0.175, 0.2], 0.05, AXE)
  g.oeuf(T(0.34, -0.035), [0.165, 0.17, 0.3], 0.05, AXE)
  g.oeuf(T(0.57, -0.015), [0.148, 0.2, 0.22], 0.12, AXE)
  g.fuseau(T(0.5, 0.115), T(0.76, 0.165), 0.05, 0.055, 0.12, 1.3)
  // la ligne du dos, d'un trait du garrot à la croupe
  g.fuseau(T(-0.02, 0.105), T(0.58, 0.112), 0.075, 0.07, 0.08)
  // le rein et le ventre relient la croupe aux côtes : sans eux, le cheval a une taille de guêpe
  g.fuseau(T(-0.02, 0.035), T(0.46, 0.03), 0.132, 0.126, 0.08)
  g.fuseau(T(0.06, -0.04), T(0.5, -0.05), 0.122, 0.142, 0.09)
  g.paire((s) => {
    // croupe et fesse
    g.oeuf(T(-0.02, 0.03, s * 0.075), [0.1, 0.15, 0.17], 0.07, AXE)
    // épaule, bras, pectoral
    g.oeuf(T(0.68, -0.01, s * 0.088), [0.066, 0.2, 0.105], 0.05, AXE + 0.35)
    g.oeuf(T(0.8, -0.1, s * 0.055), [0.07, 0.1, 0.075], 0.05, AXE)
    g.oeuf(T(0.66, -0.14, s * 0.1), [0.052, 0.09, 0.085], 0.045, AXE)
    // le flanc se creuse entre les côtes et la hanche
    g.oeuf(T(0.2, -0.03, s * 0.192), [0.028, 0.07, 0.05], -0.05, AXE)
    g.oeuf(T(0.5, -0.03, s * 0.2), [0.05, 0.13, 0.035], -0.06, AXE + 0.3)
    // et derrière l'épaule
    g.oeuf(T(0.56, 0.07, s * 0.185), [0.04, 0.1, 0.04], -0.05, AXE + 0.35)
  })
  // l'encolure en arc, écrasée de profil ; la gorge ; le muscle qui va du poitrail à la mâchoire
  const N: V3[] = [T(0.76, 0.07), [0, 1.36, 0.4], [0, 1.52, 0.46], [0, 1.625, 0.53]]
  g.fuseau(N[0], N[1], 0.17, 0.128, 0.1, 1.42)
  g.fuseau(N[1], N[2], 0.128, 0.1, 0.05, 1.42)
  g.fuseau(N[2], N[3], 0.1, 0.075, 0.05, 1.4)
  g.paire((s) => {
    g.fuseau([s * 0.035, 1.2, 0.47], [s * 0.032, 1.5, 0.55], 0.055, 0.036, 0.05)
    g.fuseau([s * 0.062, 1.2, 0.33], [s * 0.048, 1.5, 0.45], 0.045, 0.034, 0.05)
  })
  // la tête : crâne, chanfrein, ganache, mâchoire, mufle
  g.fuseau([0, 1.605, 0.565], [0, 1.41, 0.745], 0.06, 0.036, 0.03, 1.05)
  g.paire((s) => {
    g.oeuf([s * 0.026, 1.518, 0.58], [0.036, 0.074, 0.074], 0.02)
    g.fuseau([s * 0.016, 1.49, 0.6], [s * 0.012, 1.36, 0.735], 0.036, 0.022, 0.03)
    g.fuseau([s * 0.044, 1.54, 0.622], [s * 0.026, 1.43, 0.722], 0.012, 0.008, 0.02)
    g.oeuf([s * 0.047, 1.578, 0.61], [0.017, 0.022, 0.024], 0.025)
    g.oeuf([s * 0.024, 1.392, 0.79], [0.017, 0.02, 0.022], 0.02)
    g.oeuf([s * 0.03, 1.396, 0.806], [0.009, 0.01, 0.012], -0.01)
    // les oreilles, pointées
    g.fuseau([s * 0.036, 1.655, 0.525], [s * 0.044, 1.765, 0.54], 0.024, 0.007, 0.02, 1.2)
    g.oeuf([s * 0.044, 1.7, 0.556], [0.01, 0.035, 0.012], -0.01)
  })
  g.oeuf([0, 1.375, 0.775], [0.036, 0.036, 0.04], 0.03)
  g.oeuf([0, 1.336, 0.752], [0.024, 0.02, 0.026], 0.02)
  g.paire((s) => {
    // les postérieurs, plantés et fléchis : cuisse, jambe, jarret, canon, boulet, sabot
    const z = s * 0.045
    const [x1, x2] = [s * 0.115, s * 0.115]
    g.fuseau([s * 0.082, 0.62, -0.21], [x1, 0.5, 0.01 + z], 0.122, 0.074, 0.08)
    g.fuseau([s * 0.082, 0.58, -0.34], [x1, 0.36, -0.14 + z], 0.082, 0.045, 0.07)
    g.fuseau([x1, 0.5, 0.01 + z], [x2, 0.29, -0.2 + z], 0.074, 0.038, 0.05)
    g.oeuf([x1 + s * 0.012, 0.42, -0.06 + z], [0.042, 0.075, 0.05], 0.05, -0.75)
    g.fuseau([x2, 0.33, -0.23 + z], [x2, 0.275, -0.225 + z], 0.02, 0.03, 0.03)
    g.fuseau([x2, 0.285, -0.2 + z], [x2, 0.1, -0.15 + z], 0.036, 0.027, 0.025)
    g.fuseau([x2, 0.27, -0.228 + z], [x2, 0.11, -0.176 + z], 0.013, 0.012, 0.012)
    g.oeuf([x2, 0.095, -0.15 + z], [0.034, 0.034, 0.038], 0.02)
    g.fuseau([x2, 0.09, -0.145 + z], [x2, 0.045, -0.105 + z], 0.026, 0.03, 0.015)
    g.fuseau([x2, 0.046, -0.1 + z], [x2, -0.01, -0.085 + z], 0.038, 0.056, 0.008)
    // les antérieurs, repliés, l'un plus haut que l'autre
    const u = s > 0 ? 0.05 : -0.05
    const C: V3 = [s * 0.1, 0.89 + u, 0.63 - u * 0.4]
    const F: V3 = [s * 0.1, 0.675 + u, 0.585 - u]
    g.fuseau([s * 0.1, 0.9, 0.36], C, 0.074, 0.04, 0.055)
    g.oeuf([s * 0.106, 0.9 + u * 0.3, 0.45], [0.044, 0.05, 0.085], 0.04, 0.1)
    g.oeuf(C, [0.04, 0.044, 0.042], 0.02)
    g.fuseau(C, F, 0.034, 0.025, 0.015)
    g.fuseau([C[0], C[1] - 0.04, C[2] - 0.03], [F[0], F[1], F[2] - 0.022], 0.012, 0.011, 0.012)
    g.oeuf(F, [0.031, 0.032, 0.034], 0.015)
    g.fuseau(F, [F[0], F[1] - 0.045, F[2] - 0.055], 0.024, 0.028, 0.012)
    g.fuseau([F[0], F[1] - 0.047, F[2] - 0.058], [F[0], F[1] - 0.062, F[2] - 0.115], 0.036, 0.05, 0.008)
  })
  // la crinière en brosse : une crête pleine, que les mèches viendront strier
  for (let i = 0; i < CRETE.length - 1; i++) {
    const [a, b] = [CRETE[i], CRETE[i + 1]]
    g.fuseau(a, b, i ? 0.05 : 0.03, i === CRETE.length - 2 ? 0.03 : 0.052, 0.012, 2.6)
  }
  // la queue : elle se dresse, retombe et touche le socle ; c'est elle qui porte le cabré, comme aux grands bronzes
  g.fuseau([0, 0.62, -0.39], [0, 0.645, -0.49], 0.05, 0.05, 0.05)
  g.fuseau([0, 0.645, -0.49], [0, 0.55, -0.575], 0.05, 0.062, 0.04)
  g.fuseau([0, 0.55, -0.575], [0, 0.3, -0.585], 0.062, 0.072, 0.04)
  g.fuseau([0, 0.3, -0.585], [0, 0.06, -0.52], 0.072, 0.045, 0.04)
  g.fuseau([0, 0.06, -0.52], [0, 0, -0.47], 0.045, 0.05, 0.03)
  return g.poser(0)
}

const PEAU: [number, number, number, number, number, number] = [-0.31, -0.05, -0.74, 0.31, 1.84, 0.9]
const moules = new Map<number, { g: Glaise; q: Moulage }>()
const moule = (pas: number) => {
  let r = moules.get(pas)
  if (!r) {
    const g = modelerCheval()
    moules.set(pas, (r = { g, q: mouler(g, PEAU, pas) }))
  }
  return r
}

const BRUN: Teinte = [166, 112, 54]
const VERTDEGRIS: Teinte = [74, 94, 74]

/** le cheval de loin : le même, tiré plus gros, sans harnais */
export function chevalLoin(m: Maillage): void {
  couler(m, moule(0.072).q, MAT.BRONZE, (_, n, ao) => nuancer(BRUN, 0.66 + 0.3 * ao + n[1] * 0.06))
}

/** les deux ensemble : de loin l'un, de près l'autre */
export function chevalDeBronze(m: Maillage): void {
  m.deLoin(() => chevalLoin(m))
  m.dePres(() => cheval(m))
}
/** le grand cheval de bronze, son harnais d'or, sa crinière taillée en brosse */
export function cheval(m: Maillage): void {
  const { g, q } = moule(0.034)
  // le bronze poli brille sur les muscles ; dans les plis, le vert-de-gris s'installe
  couler(m, q, MAT.BRONZE, (p, n, ao) => {
    const creux = Math.min(1, Math.max(0, (0.93 - ao) * 1.5))
    const coule = Math.max(0, sin(p[0] * 41 + p[2] * 23) * sin(p[2] * 37 - p[0] * 11)) * Math.max(0, 0.6 - n[1]) * 0.25
    return meler(nuancer(BRUN, 0.92 + n[1] * 0.12), VERTDEGRIS, Math.min(0.85, creux + coule))
  })
  const or: Teinte = [206, 158, 72]
  const X: V3 = [1, 0, 0]
  // les yeux, d'ivoire et de pierre noire
  for (const s of [-1, 1]) {
    m.sphere(s * 0.0545, 1.573, 0.622, 0.0125, MAT.MARBRE, nuancer(C.creme, 0.85), 8)
    m.sphere(s * 0.0615, 1.573, 0.626, 0.0082, MAT.UNI, C.noir, 6)
  }
  // la bride : muserolle, frontal, montants ; la sangle, le collier de poitrail et sa phalère
  sangle(m, g, [0, 1.435, 0.705], X, norm([0, 0.67, 0.74]), 0.022, 0.009, MAT.BRONZE, or, 20)
  // le frontal ne passe que devant : dessous, c'est la gorge
  sangle(m, g, [0, 1.585, 0.555], X, norm([0, 0.6, 0.8]), 0.02, 0.009, MAT.BRONZE, or, 12, [-0.1, PI + 0.1])
  sangle(m, g, T(0.47, 0), X, [0, cos(LEVE), -sin(LEVE)], 0.045, 0.011, MAT.BRONZE, or, 30)
  sangle(m, g, T(0.82, 0.02), X, norm([0, 0.42, -0.9]), 0.04, 0.011, MAT.BRONZE, or, 30)
  for (const s of [-1, 1]) {
    brin(m, [[s * 0.058, 1.6, 0.555], [s * 0.066, 1.52, 0.625], [s * 0.046, 1.43, 0.7]], () => 0.007, 5, MAT.BRONZE, or, 2)
    m.sphere(s * 0.05, 1.425, 0.695, 0.015, MAT.BRONZE, or, 8)
    // les rênes reviennent au collier
    brin(m, [[s * 0.052, 1.42, 0.69], [s * 0.1, 1.28, 0.6], [s * 0.125, 1.2, 0.42], [s * 0.1, 1.27, 0.24]], () => 0.007, 5, MAT.BRONZE, nuancer(or, 0.8), 3)
  }
  m.dans(0, 0.955, 0.535, 0, () => {
    bossage(m, 0, 0, 0, 0.055, 1, or, 16)
    for (const s of [-1, 1]) for (let i = 1; i < 3; i++) m.dans(s * i * 0.062, i * 0.028, -i * 0.02 - (i > 1 ? 0.012 : 0), s * i * 0.45, () => bossage(m, 0, 0, 0, 0.026, 1, or, 9))
  })
  // la crinière : des mèches serrées, coupées net, un peu couchées vers la nuque ; le toupet entre les oreilles
  const NB = 34
  for (let i = 0; i <= NB; i++) {
    const u = (i / NB) * (CRETE.length - 1.001)
    const [a, b] = [CRETE[Math.floor(u)], CRETE[Math.floor(u) + 1]]
    const f = u - Math.floor(u)
    const p: V3 = [0, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
    const d = norm([0, b[2] - a[2], -(b[1] - a[1])] as V3)
    const [oy, oz] = [Math.abs(d[1]), -Math.abs(d[2])]
    const l = 0.058 + 0.008 * sin(i * 2.3)
    for (const s of [-1, 1]) {
      const c = nuancer([200, 150, 70], 0.78 + ((i * 7 + s) % 4) * 0.1)
      brin(m, [[s * 0.021, p[1] - oy * 0.06, p[2] - oz * 0.06 + 0.012], [s * 0.02, p[1], p[2]], [s * 0.007, p[1] + oy * l, p[2] + oz * l - 0.012]], (t) => 0.0165 * (1 - t * 0.3), 5, MAT.BRONZE, c, 2)
    }
  }
  for (const w of [-0.014, 0, 0.015]) brin(m, [[w, 1.69, 0.545], [w * 1.4, 1.68, 0.61], [w * 2, 1.6, 0.645]], (t) => 0.014 * (1 - t * 0.8), 5, MAT.BRONZE, [198, 148, 66], 2)
  // les mèches de la queue, en vrilles, par-dessus la masse
  for (let i = 0; i < 13; i++) {
    const w = (i / 13) * 2 * PI
    const a = (y: number, r: number, z: number, k: number): V3 => [cos(w + k) * r, y, z + sin(w + k) * r]
    const [long, tors] = [0.03 + ((i * 5) % 7) * 0.02, 1 + ((i * 3) % 5) * 0.14]
    brin(m, [a(0.65, 0.034, -0.47, 0), a(0.56, 0.054, -0.575, 0.3 * tors), a(0.36, 0.066 + (i % 3) * 0.006, -0.59, 0.75 * tors), a(0.17, 0.06 + (i % 2) * 0.012, -0.555, 1.25 * tors), a(long, 0.05 + (i % 3) * 0.014, -0.49, 1.7 * tors)], (t) => 0.022 * (0.42 + sin(Math.min(1, t * 1.1) * PI) * 0.75), 5, MAT.BRONZE, nuancer([186, 134, 60], 0.7 + (i % 4) * 0.14), 3)
  }
}

// ── le héros des stèles ─────────────────────────────────────────────────────

/** un guerrier debout, en bas-relief : la lance au poing, le bouclier au bras, la tête de profil ; haut de 1 */
function modelerHeros(): Glaise {
  const g = new Glaise()
  // les jambes : l'une porte, l'autre fléchit ; les cnémides en renflent le mollet
  g.fuseau([-0.055, 0.5, 0], [-0.07, 0.28, 0.01], 0.068, 0.046, 0.03)
  g.fuseau([-0.07, 0.28, 0.01], [-0.075, 0.05, -0.01], 0.05, 0.026, 0.02)
  g.oeuf([-0.082, 0.2, 0], [0.036, 0.075, 0.045], 0.03)
  g.fuseau([-0.075, 0.03, 0], [-0.015, 0.018, 0.02], 0.026, 0.018, 0.015)
  g.fuseau([0.05, 0.5, 0.01], [0.1, 0.29, 0.05], 0.066, 0.044, 0.03)
  g.fuseau([0.1, 0.29, 0.05], [0.08, 0.05, -0.01], 0.047, 0.025, 0.02)
  g.oeuf([0.082, 0.2, 0.01], [0.034, 0.07, 0.043], 0.03)
  g.fuseau([0.08, 0.03, 0], [0.145, 0.018, 0.02], 0.025, 0.017, 0.015)
  // le torse cuirassé, la jupe à lambrequins
  g.oeuf([0, 0.66, 0], [0.095, 0.13, 0.07], 0.04)
  g.oeuf([0.005, 0.72, 0.02], [0.105, 0.075, 0.07], 0.04)
  g.fuseau([-0.06, 0.55, 0.01], [0.065, 0.55, 0.01], 0.055, 0.055, 0.03)
  for (let i = 0; i < 7; i++) g.fuseau([-0.085 + i * 0.028, 0.55, 0.03], [-0.11 + i * 0.037, 0.44, 0.045], 0.016, 0.02, 0.006)
  g.fuseau([-0.09, 0.575, 0.035], [0.09, 0.575, 0.035], 0.018, 0.018, 0.006)
  // le manteau, qui tombe derrière en longs plis
  for (let i = 0; i < 5; i++) g.fuseau([-0.12 - i * 0.012, 0.77 - i * 0.02, -0.03], [-0.13 - i * 0.03, 0.27 + i * 0.05, -0.03], 0.018, 0.026, 0.01)
  // le cou, la tête, la joue, le nez
  g.fuseau([0.005, 0.77, 0], [0.015, 0.85, 0], 0.036, 0.034, 0.02)
  g.oeuf([0.02, 0.895, 0], [0.05, 0.056, 0.05], 0.02)
  g.fuseau([0.062, 0.9, 0], [0.076, 0.882, 0], 0.01, 0.009, 0.01)
  g.fuseau([0.05, 0.855, 0], [0.058, 0.852, 0], 0.014, 0.011, 0.015)
  // le casque relevé et son cimier, dont le crin retombe sur la nuque
  g.oeuf([0.006, 0.925, 0], [0.066, 0.048, 0.06], 0.008)
  const cr: V3[] = [[0.072, 0.968, 0], [0.03, 1.0, 0], [-0.03, 0.995, 0], [-0.075, 0.95, 0], [-0.095, 0.88, 0], [-0.1, 0.8, 0]]
  for (let i = 0; i < cr.length - 1; i++) g.fuseau(cr[i], cr[i + 1], 0.02 + i * 0.002, 0.022 + i * 0.002, 0.008)
  // le bras de la lance ; la lance
  g.oeuf([0.115, 0.745, 0.01], [0.044, 0.048, 0.05], 0.03)
  g.fuseau([0.12, 0.74, 0.01], [0.205, 0.64, 0.03], 0.036, 0.028, 0.02)
  g.fuseau([0.205, 0.64, 0.03], [0.23, 0.75, 0.05], 0.028, 0.02, 0.015)
  g.oeuf([0.234, 0.765, 0.055], [0.026, 0.028, 0.03], 0.012)
  g.fuseau([0.236, 0.01, 0.05], [0.236, 1.02, 0.05], 0.0145, 0.0145, 0.004)
  g.fuseau([0.236, 1.0, 0.05], [0.236, 1.1, 0.05], 0.024, 0.008, 0.004)
  // le grand bouclier rond, vu de trois quarts
  g.oeuf([-0.135, 0.6, 0.075], [0.155, 0.165, 0.045], 0.006)
  g.oeuf([-0.135, 0.6, 0.135], [0.13, 0.14, 0.035], -0.01)
  g.oeuf([-0.135, 0.6, 0.095], [0.05, 0.053, 0.035], 0.03)
  return g.poser(-0.01)
}
let heros: Moulage | undefined
/** `sx` : -1 le tourne vers la gauche */
export function bas(m: Maillage, sx: 1 | -1, t: Teinte, fond: Teinte): void {
  heros ??= mouler(modelerHeros(), [-0.34, -0.04, -0.1, 0.3, 1.14, 0.18], 0.019)
  couler(m, heros, MAT.MARBRE, (_, n, ao) => meler(fond, nuancer(t, 0.98 + n[1] * 0.08), Math.min(1, 0.25 + ao * 0.85)), [sx, 0.55])
}

// ── le ciseau ───────────────────────────────────────────────────────────────

/** une poterie tournée : comme `Maillage.galbe`, mais ses anneaux se partagent, si bien qu'elle pèse moitié moins */
export function pot(m: Maillage, x: number, y: number, z: number, profil: [number, number][], seg: number, mat: number, t: Teinte, fin = 2): void {
  const q = (i: number) => profil[Math.max(0, Math.min(profil.length - 1, i))]
  const p: [number, number][] = [profil[0]]
  for (let i = 0; i < profil.length - 1; i++)
    for (let k = 1; k <= fin; k++) {
      const u = k / fin
      const c = (d: 0 | 1) => {
        const [a, b, e, f] = [q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d]]
        return 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - f) * u * u + (3 * b - a - 3 * e + f) * u * u * u)
      }
      p.push([Math.max(0, c(0)), c(1)])
    }
  const base = m.n
  p.forEach(([r, h], i) => {
    const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    for (let s = 0; s <= seg; s++) {
      const w = (s / seg) * 2 * PI
      m.sommet([x + sin(w) * r, y + h, z + cos(w) * r], [(sin(w) * (b[1] - a[1])) / l, (a[0] - b[0]) / l, (cos(w) * (b[1] - a[1])) / l], t, w * r, y + h, mat)
    }
  })
  for (let i = 0; i < p.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const j = base + i * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}
/** une pièce tournée autour de z, face à `s` : [rayon, avancée, teinte, matière] du bord vers le centre */
export function tournure(m: Maillage, x: number, y: number, z: number, r: number, s: 1 | -1, profil: [number, number, Teinte, number][], seg: number): void {
  const base = m.n
  profil.forEach(([q, h, c, mat], i) => {
    const [a, b] = [profil[Math.max(0, i - 1)], profil[Math.min(profil.length - 1, i + 1)]]
    const [dr, dh] = [b[0] - a[0], b[1] - a[1]]
    const l = Math.hypot(dr, dh) || 1
    const nr = q < 0.001 ? 0 : dh / l
    for (let j = 0; j <= seg; j++) {
      const w = (j / seg) * 2 * PI
      m.sommet([x + cos(w) * q * r * s, y + sin(w) * q * r, z + s * h * r], norm([cos(w) * nr * s, sin(w) * nr, s * Math.max(0.08, -dr / l)]), c, w * r, q * r, mat)
    }
  })
  for (let i = 0; i < profil.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const q = base + i * (seg + 1) + j
      m.idx.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1)
    }
}
/** un bossage de bronze tourné vers `s` × z : un orle, une gorge, un dôme ; rond de près comme de loin */
export function bossage(m: Maillage, x: number, y: number, z: number, r: number, s: 1 | -1 = 1, t: Teinte = C.bronze, seg = 18, mat: number = MAT.BRONZE): void {
  const profil: [number, number, number][] = r < 0.13 && seg < 14 ? [[1, 0, 0.82], [0.74, 0.19, 0.95], [0, 0.33, 1.1]] : seg > 13 ? [[1, 0, 1], [1, 0.07, 0.9], [0.9, 0.11, 0.95], [0.8, 0.05, 0.62], [0.6, 0.16, 0.95], [0.3, 0.3, 1.05], [0, 0.35, 1.12]] : [[1, 0, 0.9], [0.86, 0.1, 0.8], [0.5, 0.24, 1], [0, 0.33, 1.1]]
  tournure(m, x, y, z, r, s, profil.map(([q, h, c]) => [q, h, nuancer(t, c), mat]), seg)
}

/** les capitales grecques, en traits dans une case de 1 sur 1 */
const LETTRES: Record<string, number[][]> = {
  Α: [[0, 0, 0.45, 1], [0.9, 0, 0.45, 1], [0.18, 0.35, 0.72, 0.35]],
  Β: [[0, 0, 0, 1], [0, 1, 0.55, 0.78], [0.55, 0.78, 0, 0.53], [0, 0.53, 0.62, 0.27], [0.62, 0.27, 0, 0]],
  Γ: [[0, 0, 0, 1], [0, 1, 0.65, 1]],
  Δ: [[0, 0, 0.45, 1], [0.9, 0, 0.45, 1], [0, 0, 0.9, 0]],
  Ε: [[0, 0, 0, 1], [0, 1, 0.6, 1], [0, 0.5, 0.5, 0.5], [0, 0, 0.6, 0]],
  Ζ: [[0, 1, 0.7, 1], [0.7, 1, 0, 0], [0, 0, 0.7, 0]],
  Η: [[0, 0, 0, 1], [0.7, 0, 0.7, 1], [0, 0.5, 0.7, 0.5]],
  Θ: [[0.45, 1, 0.03, 0.7], [0.03, 0.7, 0.03, 0.3], [0.03, 0.3, 0.45, 0], [0.45, 0, 0.87, 0.3], [0.87, 0.3, 0.87, 0.7], [0.87, 0.7, 0.45, 1], [0.32, 0.5, 0.58, 0.5]],
  Ι: [[0.06, 0, 0.06, 1]],
  Κ: [[0, 0, 0, 1], [0.65, 1, 0, 0.45], [0.2, 0.6, 0.68, 0]],
  Λ: [[0, 0, 0.42, 1], [0.84, 0, 0.42, 1]],
  Μ: [[0, 0, 0.12, 1], [0.12, 1, 0.48, 0.3], [0.48, 0.3, 0.84, 1], [0.84, 1, 0.96, 0]],
  Ν: [[0, 0, 0, 1], [0, 1, 0.72, 0], [0.72, 0, 0.72, 1]],
  Ο: [[0.42, 0.9, 0.05, 0.65], [0.05, 0.65, 0.05, 0.25], [0.05, 0.25, 0.42, 0.02], [0.42, 0.02, 0.8, 0.25], [0.8, 0.25, 0.8, 0.65], [0.8, 0.65, 0.42, 0.9]],
  Π: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0.7, 1, 0.7, 0.2]],
  Ρ: [[0, 0, 0, 1], [0, 1, 0.55, 0.76], [0.55, 0.76, 0, 0.5]],
  Σ: [[0.7, 1, 0, 1], [0, 1, 0.42, 0.52], [0.42, 0.52, 0, 0], [0, 0, 0.7, 0]],
  Τ: [[0.4, 0, 0.4, 1], [0, 1, 0.8, 1]],
  Υ: [[0.4, 0, 0.4, 0.48], [0.4, 0.48, 0, 1], [0.4, 0.48, 0.8, 1]],
  Χ: [[0, 0, 0.75, 1], [0.75, 0, 0, 1]],
  Ω: [[0, 0, 0.25, 0.05], [0.25, 0.05, 0.05, 0.6], [0.05, 0.6, 0.45, 1], [0.45, 1, 0.85, 0.6], [0.85, 0.6, 0.65, 0.05], [0.65, 0.05, 0.9, 0]],
}

/** des lignes gravées, face à +Z, centrées en x ; `y` : la base de la première. Un filet de couleur reste au fond des lettres. */
export function inscrire(m: Maillage, lignes: string[], x: number, y: number, z: number, haut: number, t: Teinte, pas = 1.75): void {
  const chasse = (c: string) => haut * (0.24 + 0.8 * Math.max(0.12, ...(LETTRES[c] ?? [[0, 0, 0.35, 0]]).flatMap((t) => [t[0], t[2]])))
  lignes.forEach((l, i) => {
    let g = x - ([...l].reduce((s, c) => s + chasse(c), 0) - haut * 0.24) / 2
    ;[...l].forEach((c) => {
      const ici = g
      g += chasse(c)
      for (const [a, b, d, e] of LETTRES[c] ?? []) {
        const [x0, y0] = [ici + a * haut * 0.8, y - i * haut * pas + b * haut]
        const [x1, y1] = [ici + d * haut * 0.8, y - i * haut * pas + e * haut]
        const lg = Math.hypot(x1 - x0, y1 - y0)
        // le trait s'élargit au bout, comme sous le ciseau
        const [ux, uy] = [((x1 - x0) / lg) * haut * 0.05, ((y1 - y0) / lg) * haut * 0.05]
        const k = haut * 0.075
        const [vx, vy] = [(-(y1 - y0) / lg) * k, ((x1 - x0) / lg) * k]
        const o = m.sommet([x0 - ux - vx, y0 - uy - vy, z], [0, 0, 1], t, 0, 0, MAT.UNI)
        m.sommet([x1 + ux - vx * 0.7, y1 + uy - vy * 0.7, z], [0, 0, 1], t, 0.1, 0, MAT.UNI)
        m.sommet([x1 + ux + vx * 0.7, y1 + uy + vy * 0.7, z], [0, 0, 1], t, 0.1, 0.1, MAT.UNI)
        m.sommet([x0 - ux + vx, y0 - uy + vy, z], [0, 0, 1], t, 0, 0.1, MAT.UNI)
        m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    })
  })
}

/** un pétale bombé, dans le plan de face : du pied (x, y) vers l'angle `w` depuis la verticale */
function petale(m: Maillage, x: number, y: number, z: number, w: number, l: number, large: number, ep: number, mat: number, t: Teinte): void {
  const [c, s] = [cos(w), sin(w)]
  const en = (u: number, v: number, e: number): V3 => [x + s * v + c * u, y + c * v - s * u, z + e]
  const o = m.sommet(en(0, 0, ep * 0.4), [0, 0, 1], nuancer(t, 0.75), 0, 0, mat)
  const bord: [number, number][] = [[-0.55, 0.45], [-1, 0.75], [-0.55, 0.95], [0, 1], [0.55, 0.95], [1, 0.75], [0.55, 0.45]]
  const k = m.sommet(en(0, l * 0.72, ep), [0, 0, 1], nuancer(t, 1.08), 0, l, mat)
  bord.forEach(([u, v]) => m.sommet(en((u * large) / 2, v * l, 0), norm([(u * c + s * (v - 0.6)) * 0.8, (c * (v - 0.6) - u * s) * 0.8, 0.6]), nuancer(t, 0.85), u * large, v * l, mat))
  for (let i = 0; i < bord.length - 1; i++) m.idx.push(k, k + 2 + i, k + 1 + i)
  m.idx.push(o, k, k + 1, o, k + bord.length, k)
}

/** une palmette et ses volutes, haute de `h` ; en relief, elle accroche la lumière rasante */
export function palmette(m: Maillage, x: number, y: number, z: number, h: number, t: Teinte, mat: number = MAT.ENDUIT, nb = 7): void {
  const q = (nb - 1) / 2
  for (let i = -q; i <= q; i++) petale(m, x + i * h * 0.03, y + h * 0.2, z, (i / q) * 1.35, h * (0.8 - Math.abs(i / q) * 0.26), h * 0.17, h * 0.07, mat, t)
  for (const s of [-1, 1]) {
    let [px, py] = [x, y + h * 0.1]
    for (let i = 1; i <= 7; i++) {
      const w = i * 0.75
      const r = h * 0.15 * (1 - i * 0.1)
      const [qx, qy] = [x + s * (h * 0.22 - cos(w) * r), y + h * 0.12 + sin(w) * r * -1 + h * 0.02]
      trait(m, px, py, qx, qy, z + 0.006, h * 0.045, mat, t)
      ;[px, py] = [qx, qy]
    }
  }
  bossage(m, x, y + h * 0.17, z, h * 0.08, 1, nuancer(t, 1.05), 8, mat)
}
/** une rosace : huit pétales autour d'un bouton */
export function rosace(m: Maillage, x: number, y: number, z: number, r: number, t: Teinte, coeur: Teinte = C.or, nb = 8, mat: number = MAT.ENDUIT): void {
  if (r > 0.2) for (let i = 0; i < nb; i++) petale(m, x, y, z, (i / nb) * 2 * PI, r, r * 0.6, r * 0.14, mat, nuancer(t, i % 2 ? 1 : 0.9))
  else
    // petite, elle se peint d'une pièce : quatre points par pétale, l'arête au milieu
    for (let i = 0; i < nb; i++) {
      const w = (i / nb) * 2 * PI
      const d = PI / nb
      const pt = (a: number, q: number, e: number): V3 => [x + sin(w + a) * r * q, y + cos(w + a) * r * q, z + e * r]
      const o = m.sommet(pt(0, 0.12, 0.03), [0, 0, 1], nuancer(t, 0.7), 0, 0, mat)
      m.sommet(pt(-d * 0.92, 0.72, 0), norm([sin(w - 1.4), cos(w - 1.4), 1.1]), nuancer(t, 0.86), 0, 0.1, mat)
      m.sommet(pt(-d * 0.42, 1, 0), norm([sin(w - 0.5), cos(w - 0.5), 1.2]), nuancer(t, 0.95), 0, 0.1, mat)
      m.sommet(pt(d * 0.42, 1, 0), norm([sin(w + 0.5), cos(w + 0.5), 1.2]), nuancer(t, 0.95), 0.1, 0.1, mat)
      m.sommet(pt(d * 0.92, 0.72, 0), norm([sin(w + 1.4), cos(w + 1.4), 1.1]), nuancer(t, 0.86), 0.1, 0, mat)
      m.sommet(pt(0, 0.7, 0.13), [0, 0, 1], nuancer(t, 1.08), 0.05, 0.05, mat)
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]) m.idx.push(o + 5, o + b, o + a)
    }
  bossage(m, x, y, z + 0.004, r * 0.3, 1, coeur, 8)
}
/** un trait peint ou gravé, plat, face à +Z */
export function trait(m: Maillage, x0: number, y0: number, x1: number, y1: number, z: number, large: number, mat: number, t: Teinte): void {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1
  const [vx, vy] = [((y1 - y0) / l) * large * 0.5, (-(x1 - x0) / l) * large * 0.5]
  m.quad([x0 + vx, y0 + vy, z], [x1 + vx, y1 + vy, z], [x1 - vx, y1 - vy, z], [x0 - vx, y0 - vy, z], mat, t)
}

/** une feuille de figuier : cinq lobes autour du pétiole, un peu en coupe */
export function feuilleFiguier(m: Maillage, p: V3, vers: V3, face: V3, r: number, t: Teinte): void {
  const a = norm(vers)
  const b = norm(cross(face, a))
  const n = norm(cross(a, b))
  const lobes: [number, number][] = [[-2.5, 0.42], [-1.9, 0.75], [-1.45, 0.45], [-0.95, 0.95], [-0.5, 0.52], [0, 1.15], [0.5, 0.52], [0.95, 0.95], [1.45, 0.45], [1.9, 0.75], [2.5, 0.42]]
  const o = m.sommet([p[0], p[1], p[2]], n, nuancer(t, 1.12), 0, 0, MAT.UNI)
  for (const [w, l] of lobes) {
    const [c, s] = [cos(w) * l * r, sin(w) * l * r]
    const e = -0.16 * l * l * r
    m.sommet([p[0] + a[0] * c + b[0] * s + n[0] * e, p[1] + a[1] * c + b[1] * s + n[1] * e, p[2] + a[2] * c + b[2] * s + n[2] * e], norm([n[0] + b[0] * sin(w) * 0.35, n[1] + b[1] * sin(w) * 0.35, n[2] + b[2] * sin(w) * 0.35]), nuancer(t, l > 0.6 ? 0.92 : 0.8), 0, 0, MAT.UNI)
  }
  for (let i = 1; i < lobes.length; i++) m.idx.push(o, o + i, o + i + 1)
}

/** la pierre des stèles, un peu rosée, qui ne se confond pas avec le socle */
export const STELE: Teinte = meler(P.marbre, hex('#d9b79a'), 0.3)
