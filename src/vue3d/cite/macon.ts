import { C, hex, MAT, RIVE, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { R_MUR } from '../terrain'
import { cos, nuancer, P, PI, sin, type Atelier } from './commun'
import { ecart, presDe, trancheDe, type Enceinte } from './murs'
import { arc, bloc } from './parement'
import { bossage, brin, tournure } from './sculpture'

const R = R_MUR

/** part du mur déjà tombée autour d'un angle, sur une portée : [angle, portée, part de 0 à 1] */
export type Usure = [a: number, portee: number, part: number][]

/** un point d'une coupe de mur : distance à l'axe, hauteur, et ce dont est faite la face qui suit */
export type Point = [v: number, y: number, mat?: number, t?: Teinte, ech?: number]

/** la matière et les teintes d'un niveau */
export interface Pierre {
  mat: number
  t: Teinte
  clair: Teinte
  sombre: Teinte
}
export const PIERRES: Pierre[] = [
  { mat: MAT.BOIS, t: C.bois, clair: C.boisClair, sombre: C.boisSombre },
  { mat: MAT.BOIS, t: C.bois, clair: C.boisClair, sombre: C.boisSombre },
  { mat: MAT.MOELLON, t: hex('#b3a07c'), clair: hex('#c2b08a'), sombre: hex('#8c7b5e') },
  { mat: MAT.PIERRE, t: hex('#bfae89'), clair: hex('#cfc09a'), sombre: hex('#978769') },
  { mat: MAT.PIERRE, t: hex('#c9b283'), clair: hex('#dac79c'), sombre: hex('#a58f68') },
]

/**
 * Le hasard d'un LIEU, pas d'un tirage : un mur abîmé puis relevé garde ses
 * pierres, ses taches et ses râteliers à la même place.
 */
export const de = (i: number, k = 0): number => {
  const v = sin(i * 127.1 + k * 311.7 + 1.3) * 43758.5453
  return v - Math.floor(v)
}
const lisse = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** de combien la maille du moellon se resserre au bourg, là où le mur n'a pas ses blocs */
export const SERRE = 1.7

/** les gestes communs aux quatre enceintes */
export class Macon {
  readonly m
  readonly p: Pierre
  constructor(readonly a: Atelier, readonly n: number, readonly plan: Enceinte, readonly breches: number[], readonly usure: Usure, private tranche = -1) {
    this.m = a.m
    this.p = PIERRES[n]
  }
  /** ce qui se dresse à cet angle appartient-il à la tranche qu'on bâtit ? */
  ici(x: number): boolean {
    return this.tranche < 0 || trancheDe(x) === this.tranche
  }
  point(x: number, r: number, y: number): V3 {
    return [cos(x) * r, y, sin(x) * r]
  }
  /** dans le repère du mur : x le long, z vers la plaine, origine sur l'axe */
  auMur(x: number, y: number, f: () => void): void {
    this.a.dans(cos(x) * R, y, sin(x) * R, PI / 2 - x, f)
  }
  /** combien le mur a souffert ici, de 0 à 1 */
  mal(x: number): number {
    let u = 0
    for (const [a, l, p] of this.usure) u = Math.max(u, p * (1 - lisse(l * 0.55, l, ecart(x, a))))
    // la pierre a souffert autour d'une brèche, quoi que dise le reste
    return Math.max(u, 0.7 * (1 - lisse(0, 0.16, presDe(this.breches, x))))
  }
  nuance(c: Teinte, k = 0.12): Teinte {
    return nuancer(c, 1 + (this.m.rnd() - 0.5) * 2 * k)
  }
  /** la suie des feux et l'âge de la pierre, continues d'un pan à l'autre */
  patine(x: number, y: number): number {
    const v = sin(x * 9 + 1.7) * 0.5 + sin(x * 23.3 + y * 0.9) * 0.3 + sin(x * 51 - y * 1.7) * 0.2
    const u = this.mal(x)
    return 1 + v * 0.055 - (u > 0 ? u * 0.62 * lisse(-0.25, 0.75, v + u - 0.35 + sin(x * 71 + y * 2.3) * 0.25) : 0)
  }
  /**
   * Un pan de mur extrudé d'une coupe : on la suit du pied extérieur jusqu'au
   * sommet, puis vers la ville. `pb` : la coupe à l'autre bout.
   */
  pan(t0: number, t1: number, pa: Point[], pb: Point[] = pa): void {
    let s = pa[0][1]
    for (let i = 0; i < pa.length - 1; i++) {
      const [a0, a1, b0, b1] = [pa[i], pa[i + 1], pb[i], pb[i + 1]]
      const mat = a0[2] ?? this.p.mat
      const t = a0[3] ?? this.p.t
      const e = a0[4] ?? 1
      const l = Math.hypot(a1[0] - a0[0], a1[1] - a0[1])
      const q: V3[] = [this.point(t1, R + b0[0], b0[1]), this.point(t0, R + a0[0], a0[1]), this.point(t0, R + a1[0], a1[1]), this.point(t1, R + b1[0], b1[1])]
      const n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0])))
      const uv = [[t1, s], [t0, s], [t0, s + l], [t1, s + l]]
      const base = this.m.n
      q.forEach((v, j) => this.m.sommet(v, n, nuancer(t, this.patine(uv[j][0], v[1])), -uv[j][0] * R * e, uv[j][1] * e, mat))
      this.m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      s += l
    }
  }
  /** la face d'un redan : ce qui dépasse quand une coupe succède à une autre */
  ressaut(x: number, dehors: Point[], dedans: Point[]): void {
    for (let i = 0; i < dehors.length - 1; i++) {
      const [a, b, c, d] = [dehors[i], dehors[i + 1], dedans[i], dedans[i + 1]]
      if (Math.abs(a[0] - c[0]) + Math.abs(b[0] - d[0]) < 0.01) continue
      const e = a[4] ?? 1
      const t = nuancer(a[3] ?? this.p.t, 0.9)
      const q: V3[] = [this.point(x, R + c[0], c[1]), this.point(x, R + a[0], a[1]), this.point(x, R + b[0], b[1]), this.point(x, R + d[0], d[1])]
      const n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0])))
      const base = this.m.n
      for (const [v, u] of [[q[0], c[0]], [q[1], a[0]], [q[2], b[0]], [q[3], d[0]]] as const) this.m.sommet(v, n, t, u * e, v[1] * e, a[2] ?? this.p.mat)
      this.m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2)
    }
  }
  /** facette dont la matière suit x et y, quelle que soit la coupe du bord */
  facette(p: [V3, V3, V3, V3], teinte: Teinte, mt: number = this.p.mat, ech = 1, rives = 0): void {
    const { m } = this
    const nn = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])))
    const lat = Math.abs(nn[0]) > 0.7
    // les moellons du bourg se ramassent au champ : leur maille est plus menue que celle de la matière
    if (this.n === 2 && mt === MAT.MOELLON) ech = SERRE
    const i = m.n
    if (rives) m.lot = (m.lot + 4) % 15
    p.forEach((q, k) => {
      m.coin(k, rives)
      m.sommet(q, nn, teinte, (lat ? q[2] : q[0]) * ech, q[1] * ech, mt)
    })
    m.coin()
    if (rives) m.calibrer(mt, p[0], p[1], p[3], rives)
    m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** un pavé de maçonnerie dont la maille suit celle des murs voisins */
  masse(x: number, y: number, z: number, w: number, h: number, d: number, mt: number, t: Teinte): void {
    const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2]
    this.facette([[a, y, e], [b, y, e], [b, y + h, e], [a, y + h, e]], t, mt)
    this.facette([[b, y, c], [a, y, c], [a, y + h, c], [b, y + h, c]], t, mt)
    this.facette([[b, y, e], [b, y, c], [b, y + h, c], [b, y + h, e]], t, mt)
    this.facette([[a, y, c], [a, y, e], [a, y + h, e], [a, y + h, c]], t, mt)
  }
  /** tronçon d'anneau : parement extérieur, intérieur, dessus et abouts */
  anneau(t0: number, t1: number, r0: number, r1: number, y0: number, y1: number, mt: number, c: Teinte, bouts = false, dessous = false): void {
    const { m } = this
    const pt = this.point
    const u = t0 * R
    // l'arête haute est toujours libre ; les autres le sont quand le tronçon finit là
    const cotes = bouts ? RIVE.GAUCHE | RIVE.DROITE : 0
    const f = RIVE.HAUT | cotes | (dessous ? RIVE.BAS : 0)
    if (bouts) m.lot = (m.lot + 4) % 15
    m.quad(pt(t1, r1, y0), pt(t0, r1, y0), pt(t0, r1, y1), pt(t1, r1, y1), mt, c, -t1 * R, y0, 0, f)
    m.quad(pt(t0, r0, y0), pt(t1, r0, y0), pt(t1, r0, y1), pt(t0, r0, y1), mt, c, u, y0, 0, f)
    m.quad(pt(t1, r0, y1), pt(t0, r0, y1), pt(t0, r1, y1), pt(t1, r1, y1), mt, c, u, 0, 0, RIVE.BAS | RIVE.HAUT | cotes)
    if (dessous) m.quad(pt(t0, r0, y0), pt(t0, r1, y0), pt(t1, r1, y0), pt(t1, r0, y0), mt, c, u, 0, 0, RIVE.GAUCHE | RIVE.DROITE | (bouts ? RIVE.BAS | RIVE.HAUT : 0))
    if (bouts) {
      m.quad(pt(t0, r1, y0), pt(t0, r0, y0), pt(t0, r0, y1), pt(t0, r1, y1), mt, c, 0, 0, 0, f)
      m.quad(pt(t1, r0, y0), pt(t1, r1, y0), pt(t1, r1, y1), pt(t1, r0, y1), mt, c, 0, 0, 0, f)
    }
  }
  /**
   * Un merlon et son couronnement : chaperon à deux pentes, ou gradins. Le coup
   * qui l'a touché l'écrête.
   */
  merlon(x: number, w: number, v0: number, v1: number, y: number, h: number, forme: 'chaperon' | 'gradins', graine: number): void {
    const { t, clair, mat } = this.p
    const d = w / 2 / R
    const k = this.patine(x, y + h)
    const c = nuancer(t, k * (0.95 + de(graine, 3) * 0.1))
    const coup = this.mal(x) * 1.1 - de(graine, 7)
    if (coup > 0) {
      if (coup > 0.45) return
      this.anneau(x - d, x + d * 0.1, R + v0, R + v1, y, y + h * (0.35 + de(graine, 8) * 0.4), mat, c, true)
      this.anneau(x + d * 0.1, x + d, R + v0 + 0.05, R + v1, y, y + h * (0.1 + de(graine, 9) * 0.35), mat, nuancer(c, 0.85), true)
      return
    }
    // le gel et les sièges d'avant : l'un a perdu sa tête, l'autre l'a refaite en brique
    const sort = de(graine, 11)
    if (forme === 'gradins') {
      const ym = y + h * 0.45
      this.anneau(x - d, x + d, R + v0, R + v1, y, ym, mat === MAT.PIERRE ? MAT.ENDUIT : mat, c, true)
      this.m.dePres(() => this.anneau(x - d * 1.1, x + d * 1.1, R + v0 - 0.025, R + v1 + 0.025, ym - 0.02, ym + 0.035, MAT.ENDUIT, nuancer(clair, k * 1.03), true, true))
      if (sort < 0.09) {
        this.anneau(x - d * 0.5, x - d * 0.05, R + v0 + 0.03, R + v1, ym, ym + h * 0.3, MAT.ENDUIT, nuancer(c, 0.86), true)
        this.anneau(x - d * 0.05, x + d * 0.42, R + v0, R + v1 - 0.05, ym, ym + h * 0.13, MAT.ENDUIT, nuancer(c, 0.8), true)
      } else if (sort < 0.2) {
        for (let j = 0; j < 3; j++) for (const [a, b] of j % 2 ? [[-0.5, 0], [0.02, 0.5]] : [[-0.5, -0.27], [-0.25, 0.25], [0.27, 0.5]])
          this.anneau(x + d * a * 1.04, x + d * b * 1.04, R + v0 + 0.015 * (j % 2), R + v1, ym + 0.035 + j * 0.082, ym + 0.11 + j * 0.082, MAT.ENDUIT, nuancer(hex('#a8794e'), 0.82 + de(graine * 5 + j, a * 9) * 0.3), true)
      } else {
        this.anneau(x - d * 0.52, x + d * 0.52, R + v0, R + v1, ym, y + h, MAT.ENDUIT, nuancer(c, 1.05), true)
        this.m.dePres(() => this.anneau(x - d * 0.64, x + d * 0.64, R + v0 - 0.025, R + v1 + 0.025, y + h - 0.02, y + h + 0.035, MAT.ENDUIT, nuancer(clair, k * 1.05), true, true))
      }
      return
    }
    if (sort < 0.09) {
      this.anneau(x - d, x + d * 0.2, R + v0, R + v1, y, y + h * 0.8, mat, c, true)
      this.anneau(x + d * 0.2, x + d, R + v0 + 0.04, R + v1, y, y + h * 0.35, mat, nuancer(c, 0.85), true)
      return
    }
    if (sort < 0.2) {
      // la reprise n'est ni de la même carrière, ni de la même main
      this.anneau(x - d, x + d, R + v0, R + v1, y, y + h * 0.5, mat, c, true)
      this.anneau(x - d * 0.96, x + d * 0.96, R + v0 + 0.02, R + v1 - 0.02, y + h * 0.5, y + h, MAT.MOELLON, nuancer(clair, k), true)
    } else this.anneau(x - d, x + d, R + v0, R + v1, y, y + h, mat, c, true)
    const [x0, x1, vm] = [x - d * 1.08, x + d * 1.08, (v0 + v1) / 2]
    const pc: Point[] = [[v1 + 0.04, y + h - 0.02, MAT.ENDUIT, clair], [v1 + 0.04, y + h + 0.04, MAT.ENDUIT, clair], [vm, y + h + 0.17, MAT.ENDUIT, clair], [v0 - 0.04, y + h + 0.04, MAT.ENDUIT, clair], [v0 - 0.04, y + h - 0.02]]
    this.pan(x0, x1, pc)
    for (const [xx, s] of [[x0, -1], [x1, 1]] as const) {
      const q: [V3, V3, V3] = [this.point(xx, R + v1 + 0.04, y + h), this.point(xx, R + v0 - 0.04, y + h), this.point(xx, R + vm, y + h + 0.17)]
      if (s < 0) this.m.quad(q[0], q[1], q[2], q[2], MAT.ENDUIT, clair)
      else this.m.quad(q[1], q[0], q[2], q[2], MAT.ENDUIT, clair)
    }
  }
  /** un mur percé d'une arche centrée en x = 0, de rayon r, naissance en ys */
  arche(r: number, xg: number, xd: number, yb: number, ys: number, yt: number, z0: number, z1: number, mat = this.p.mat, t = this.p.t, claveaux = true): void {
    const { m } = this
    const { clair, sombre } = this.p
    const K = 22
    const X = (i: number) => -cos((i / K) * PI) * r
    const Y = (i: number) => ys + sin((i / K) * PI) * r
    for (const [z, s] of [[z1, 1], [z0, -1]] as const) {
      const f = (x0: number, x1: number, y0: number, y1: number) => {
        const q: [V3, V3, V3, V3] = [[x0, y0, z], [x1, y1, z], [x1, yt, z], [x0, yt, z]]
        this.facette(s > 0 ? q : [q[1], q[0], q[3], q[2]], t, mat)
      }
      if (xg < -r - 0.01) f(xg, -r, yb, yb)
      if (xd > r + 0.01) f(r, xd, yb, yb)
      for (let i = 0; i < K; i++) f(X(i), X(i + 1), Y(i), Y(i + 1))
      if (!claveaux) continue
      const nb = 11
      const sur = arc(r, ys, z, s)
      for (let i = 0; i < nb; i++) {
        // taillés un par un, longs et courts tour à tour, la clef plus forte que les autres
        const cle = i === (nb - 1) / 2
        const g = Math.min(cle ? 0.5 : i % 2 ? 0.38 : 0.3, r * (cle ? 0.46 : 0.4))
        const l = (PI * r) / nb
        bloc(m, sur, i * l, (i + 1) * l, r, r + g, cle ? 0.1 : 0.045, MAT.ENDUIT, cle ? clair : this.nuance(i % 2 ? nuancer(sombre, 1.12) : clair, 0.05), Math.round(r * 50) + i * 3 + s, 0.55)
      }
    }
    for (let i = 0; i < K; i++) m.quad([X(i + 1), Y(i + 1), z0], [X(i), Y(i), z0], [X(i), Y(i), z1], [X(i + 1), Y(i + 1), z1], mat, t)
    for (const s of [-1, 1]) m.quad(...((s < 0 ? [[-r, yb, z1], [-r, yb, z0], [-r, ys, z0], [-r, ys, z1]] : [[r, yb, z0], [r, yb, z1], [r, ys, z1], [r, ys, z0]]) as [V3, V3, V3, V3]), mat, t)
  }
  /** corbeau : les seules faces qu'on voie, le reste est dans le mur ; `s` dit de quel côté il avance */
  corbeau(x: number, y: number, z: number, w: number, haut: number, d: number, s: 1 | -1, c: Teinte = this.p.clair): void {
    const { m } = this
    const [g, k] = [x - (s * w) / 2, x + (s * w) / 2]
    const z1 = z + s * d
    // un quart de rond : le dessous s'enfuit vers le mur
    const [ym, zm] = [y + haut * 0.45, z + s * d * 0.45]
    const [p, r] = [MAT.PIERRE, RIVE.TOUTES]
    m.lot = (m.lot + 4) % 15
    m.quad([g, ym, z1], [k, ym, z1], [k, y + haut, z1], [g, y + haut, z1], p, c, g, y, 0, r)
    m.quad([g, y, zm], [k, y, zm], [k, ym, z1], [g, ym, z1], p, nuancer(c, 0.8), g, y, 0, r)
    m.quad([k, y, zm], [k, y, z], [k, y + haut, z], [k, y + haut, z1], p, c, z, y, 0, r)
    m.quad([g, y, z], [g, y, zm], [g, y + haut, z1], [g, y + haut, z], p, c, z, y, 0, r)
  }
  /** étoffe pendue : elle bat du bas, le haut est tenu ; deux bandes et un emblème */
  tenture(x: number, y: number, z: number, w: number, haut: number, c: Teinte, embleme = false): void {
    const { m } = this
    m.poutre([x - w / 2 - 0.14, y, z], [x + w / 2 + 0.14, y, z], 0.04, MAT.BOIS, C.boisSombre, 6)
    for (const s of [-1, 1]) m.sphere(x + s * (w / 2 + 0.16), y, z, 0.06, MAT.BRONZE, C.or, 6)
    const L = 7
    const larg = (j: number) => (w / 2) * (1 - 0.05 * j / L)
    const k = (j: number) => Math.round((j / L) * 90)
    for (let i = 0; i < L; i++) {
      const [y0, y1] = [y - (haut * i) / L, y - (haut * (i + 1)) / L]
      m.panneau([[x - larg(i + 1), y1, z], [x + larg(i + 1), y1, z], [x + larg(i), y0, z], [x - larg(i), y0, z]], [[0, i], [1, i], [1, i + 1], [0, i + 1]], [0, 0, 1], MAT.TISSU, i === L - 1 ? hex('#b08d48') : nuancer(c, 0.92 + de(i, x * 7) * 0.12), [k(i + 1), k(i + 1), k(i), k(i)])
    }
    if (embleme) for (const [r, t] of [[0.3, hex('#b08d48')], [0.23, nuancer(c, 0.8)], [0.12, hex('#c9a55c')]] as const) m.poutre([x, y - haut * 0.45, z - 0.02], [x, y - haut * 0.45, z + 0.05 - r * 0.09], w * r, MAT.TISSU, t, 14)
  }
  /** rondin dressé, taillé en pointe ; le fil du bois monte, contrairement à celui de `tour` */
  pieu(x: number, y: number, z: number, r: number, haut: number, pointe: number, bout: number, c: Teinte, dx = 0, dz = 0, S = 6): void {
    const { m } = this
    const H = haut + pointe
    for (const [r0, y0, r1, y1, f] of [[r, 0, r * 0.95, haut, 1], [r * 0.95, haut, bout, H, 1.22]]) {
      const base = m.n
      const ny = (r0 - r1) / Math.hypot(r0 - r1, y1 - y0)
      const t = nuancer(c, f)
      for (let i = 0; i <= S; i++) {
        const b = (i / S) * 2 * PI
        const nn = norm([sin(b), ny / Math.sqrt(1 - ny * ny + 1e-6), cos(b)])
        m.sommet([x + sin(b) * r0 + (dx * y0) / H, y + y0, z + cos(b) * r0 + (dz * y0) / H], nn, t, y0, b * r, MAT.BOIS)
        m.sommet([x + sin(b) * r1 + (dx * y1) / H, y + y1, z + cos(b) * r1 + (dz * y1) / H], nn, t, y1, b * r, MAT.BOIS)
      }
      for (let i = 0; i < S; i++) m.idx.push(base + i * 2, base + i * 2 + 2, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 1)
    }
  }
  /** une perche dont les bouts sont pris ailleurs : pas de chapeau à dessiner */
  perche(p: V3, q: V3, r: number, t: Teinte, S = 5, mat: number = MAT.BOIS): void {
    const { m } = this
    const d = norm(sub(q, p))
    const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const w = cross(d, u)
    const l = Math.hypot(...sub(q, p))
    const base = m.n
    for (let i = 0; i <= S; i++) {
      const b = (i / S) * 2 * PI
      const n: V3 = [u[0] * cos(b) + w[0] * sin(b), u[1] * cos(b) + w[1] * sin(b), u[2] * cos(b) + w[2] * sin(b)]
      m.sommet([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, t, 0, b * r, mat)
      m.sommet([q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], n, t, l, b * r, mat)
    }
    for (let i = 0; i < S; i++) m.idx.push(base + i * 2, base + i * 2 + 3, base + i * 2 + 1, base + i * 2, base + i * 2 + 2, base + i * 2 + 3)
  }
  /** un disque bombé plaqué sur une face tournée vers +Z */
  disque(x: number, y: number, z: number, r: number, t: Teinte = C.bronze, S = 12): void {
    bossage(this.m, x, y, z, r, 1, t, S)
  }
  /** bloc équarri tombé n'importe comment */
  bloc(x: number, y: number, z: number, s: number, c: Teinte, mt: number = this.n === 2 ? MAT.PIERRE : MAT.ENDUIT): void {
    const { m } = this
    // au bourg ce sont des cailloux : aucun coin n'est d'équerre, et le grain court d'une seule pièce
    const rude = this.n === 2 && mt === MAT.PIERRE
    const g = Math.round(x * 31 + z * 57)
    const fil = m.fil
    if (rude) m.fil = 5
    const [ra, rb, rc] = [m.rnd() * 6.28, (m.rnd() - 0.5) * 1.1, (m.rnd() - 0.5) * 0.9]
    const [dx, dy, dz] = [s * (0.6 + m.rnd() * 0.4), s * 0.42, s * 0.45]
    const q = (i: number, j: number, k: number): V3 => {
      const o = rude ? 0.66 + de(g, 31 + i + j * 3 + k * 9) * 0.44 : 1
      let [px, py, pz] = [i * dx * o, j * dy * (rude ? 0.75 + de(g, 51 + i + j * 3 + k * 9) * 0.4 : 1), k * dz * o]
      ;[py, pz] = [py * cos(rb) - pz * sin(rb), py * sin(rb) + pz * cos(rb)]
      ;[px, py] = [px * cos(rc) - py * sin(rc), px * sin(rc) + py * cos(rc)]
      return [x + px * cos(ra) + pz * sin(ra), y + py, z - px * sin(ra) + pz * cos(ra)]
    }
    const [bords, u0, v0] = rude ? [RIVE.TOUTES, x, y] : [0, 0, 0]
    m.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), mt, c, u0, v0, 0, bords)
    m.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), mt, c, u0, v0, 0, bords)
    m.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), mt, c, u0, v0, 0, bords)
    m.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), mt, c, u0, v0, 0, bords)
    m.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), mt, c, u0, v0, 0, bords)
    m.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), mt, c, u0, v0, 0, bords)
    m.fil = fil
  }

  // ── ce qui pousse, ce qui se fend ─────────────────────────────────────────

  /** une touffe au pied du mur ou dans un joint : des brins, chacun de sa longueur ; `z` regarde le dehors */
  touffe(x: number, y: number, z: number, k: number, graine: number, t: Teinte = hex('#7d7a45')): void {
    const { m } = this
    for (let i = 0; i < 6; i++) {
      const b = de(graine, i) * 6.28
      const h = k * (0.55 + de(graine, i + 10) * 0.75)
      const [ox, oz] = [x + cos(b) * k * 0.28, z + Math.abs(sin(b)) * k * 0.22]
      const pli = k * (0.25 + de(graine, i + 20) * 0.5)
      const [px, pz] = [cos(b) * pli, Math.abs(sin(b)) * pli + 0.03]
      const l = 0.012 + k * 0.035
      const c = nuancer(de(graine, i + 30) < 0.3 ? hex('#a59459') : t, 0.65 + de(graine, i + 40) * 0.5)
      const n: V3 = [0.2 * cos(b), 0.75, 0.6]
      const o = m.sommet([ox - sin(b) * l, y - 0.03, oz + cos(b) * l], n, nuancer(c, 0.6), 0, 0, MAT.UNI)
      m.sommet([ox + sin(b) * l, y - 0.03, oz - cos(b) * l], n, nuancer(c, 0.6), 0, 0, MAT.UNI)
      m.sommet([ox + px, y + h, oz + pz], n, nuancer(c, 1.25), 0, 0, MAT.UNI)
      m.idx.push(o, o + 1, o + 2)
    }
  }
  /** du lierre qui grimpe en s'élargissant puis s'épuise ; `v(y)` : où est la face */
  lierre(x: number, y0: number, haut: number, v: (y: number) => number, graine: number): void {
    // les tiges d'abord, puis la feuille : de près chacune est découpée, de loin ce n'est qu'une masse
    this.m.dePres(() => {
      for (let t = 0; t < 3; t++) {
        const p: V3[] = [0, 0.3, 0.6, 0.95].map((q) => { const y = y0 + q * haut; return [x + (t - 1) * 0.42 * q + sin(q * 5 + graine + t) * 0.12, y, v(y) + 0.015] })
        brin(this.m, p, (q) => 0.022 * (1 - q * 0.75), 4, MAT.BOIS, C.boisSombre, 3)
      }
      const nf = Math.round(haut * 34)
      for (let i = 0; i < nf; i++) {
        const q = (i + de(graine, i)) / nf
        const y = y0 + q * haut
        const u = x + (de(graine, i + 250) - 0.5) * (0.4 + 1.15 * sin(q * PI)) + sin(q * 5 + graine) * 0.16
        const s = 0.058 + de(graine, i + 390) * 0.05
        const b = -PI / 2 + (de(graine, i + 170) - 0.5) * 2
        const z = v(y) + 0.045 + de(graine, i + 120) * 0.05
        const c = nuancer(de(graine, i + 60) < 0.12 ? hex('#7c8a45') : hex('#3f5a2c'), 0.72 + de(graine, i + 333) * 0.6)
        const nn = norm([(de(graine, i + 5) - 0.5) * 0.9, 0.5, 1])
        const o = this.m.sommet([u, y, z + 0.02], nn, nuancer(c, 1.15), 0, 0, MAT.UNI)
        for (const [a, d] of [[0, 1.2], [0.62, 0.62], [1.25, 1.0], [2.3, 0.72], [-2.3, 0.72], [-1.25, 1.0], [-0.62, 0.62]]) this.m.sommet([u + cos(b + a) * d * s, y + sin(b + a) * d * s, z], nn, nuancer(c, 0.85), 0, 0, MAT.UNI)
        for (let j = 0; j < 7; j++) this.m.idx.push(o, o + 1 + j, o + 1 + ((j + 1) % 7))
      }
    })
    const nb = Math.round(haut * 9)
    for (let i = 0; i < nb; i++) {
      const k = (i + de(graine, i)) / nb
      const y = y0 + k * haut
      const u = x + (de(graine, i + 50) - 0.5) * (0.35 + 1.1 * sin(k * PI)) + sin(k * 5 + graine) * 0.2
      const s = 0.13 + de(graine, i + 90) * 0.13
      const z = v(y) + 0.015 + de(graine, i + 20) * 0.025
      const b = de(graine, i + 70) * 6.28
      const [c, d] = [cos(b) * s, sin(b) * s]
      this.m.panneau([[u - c + d, y - d - c, z], [u + c + d, y + d - c, z + 0.03], [u + c - d, y + d + c, z + 0.05], [u - c - d, y - d + c, z + 0.02]], [[-1, -1], [1, -1], [1, 1], [-1, 1]], norm([(de(graine, i + 5) - 0.5) * 0.7, 0.45, 1]), MAT.FEUILLE, nuancer(hex('#435a2a'), 0.6 + de(graine, i + 33) * 0.4), [20, 20, 45, 45])
    }
  }
  /** une lézarde : une ligne brisée qui s'amincit en montant, avec une branche */
  fissure(x: number, y0: number, haut: number, v: (y: number) => number, large: number, graine: number): void {
    const court = (x0: number, yb: number, h: number, l: number, g: number, pente: number) => {
      const K = 9
      let px = x0
      for (let i = 0; i < K; i++) {
        const [ya, yh] = [yb + (h * i) / K, yb + (h * (i + 1)) / K]
        const nx = px + (i % 2 ? 1 : -1) * (0.03 + de(g, i) * 0.13) + (pente * h) / K
        const [la, lb] = [l * (1 - i / K) + 0.006, l * (1 - (i + 1) / K) + 0.003]
        const [za, zb] = [v(ya) + 0.012, v(yh) + 0.012]
        this.m.quad([px - la, ya, za], [px + la, ya, za], [nx + lb, yh, zb], [nx - lb, yh, zb], MAT.UNI, hex('#33291e'))
        px = nx
      }
      return px
    }
    court(x, y0, haut, large, graine, 0)
    court(x + (de(graine, 2) - 0.5) * 0.2, y0 + haut * 0.35, haut * 0.22, large * 0.5, graine + 9, de(graine, 4) < 0.5 ? 0.8 : -0.8)
  }
  /** une tache au contour irrégulier plaquée sur le mur : parement arraché, ou reprise de maçon */
  tache(x: number, y: number, rx: number, ry: number, v: (y: number) => number, mat: number, t: Teinte, graine: number, saillie = 0.012): void {
    const K = 11
    const { m } = this
    const n: V3 = [0, 0, 1]
    const c = m.sommet([x, y, v(y) + saillie], n, t, x, y, mat)
    for (let i = 0; i <= K; i++) {
      const b = ((i % K) / K) * 2 * PI
      const q = 0.72 + de(graine, i % K) * 0.38
      const [px, py] = [x + cos(b) * rx * q, y + sin(b) * ry * q]
      m.sommet([px, py, v(py) + saillie], n, nuancer(t, 0.88), px, py, mat)
    }
    for (let i = 0; i < K; i++) m.idx.push(c, c + 1 + i, c + 2 + i)
  }

  // ── ce que la garnison garde sous la main ─────────────────────────────────

  pierres(x: number, y: number, z: number, k = 1): void {
    for (const [u, v, w] of [[-0.17, 0, -0.09], [0.17, 0, -0.09], [0, 0, 0.12], [0.02, 0.2, -0.02]]) this.m.sphere(x + u * k, y + (v + 0.12) * k, z + w * k, 0.14 * k, MAT.ROCHE, nuancer(C.pierreClaire, 0.85 + de(x * 9 + u, z) * 0.25), 6)
  }
  javelots(x: number, y: number, z: number): void {
    const { m } = this
    m.tour(x, y, z, [[0.13, 0], [0.18, 0.25], [0.16, 0.5], [0.12, 0.5]], 9, MAT.CHAUME, C.chaume)
    for (let i = 0; i < 5; i++) {
      const [c, s] = [cos(i * 1.257) * 0.1, sin(i * 1.257) * 0.1]
      m.poutre([x + c * 0.6, y + 0.1, z + s * 0.6], [x + c * 1.7, y + 1.15, z + s * 1.7], 0.016, MAT.BOIS, C.boisClair, 3)
      m.poutre([x + c * 1.7, y + 1.15, z + s * 1.7], [x + c * 1.95, y + 1.36, z + s * 1.95], 0.034, MAT.BRONZE, C.bronze, 4, 0.004)
    }
  }
  echelle(x: number, z: number, y0: number, y1: number, incline = 0): void {
    const { m } = this
    const nb = Math.round((y1 - y0) / 0.3)
    for (const s of [-0.23, 0.23]) m.poutre([x + s, y0, z - incline], [x + s, y1, z], 0.042, MAT.BOIS, C.bois, 6)
    for (let i = 1; i < nb; i++) {
      const k = i / nb
      const c: V3 = [x, y0 + (y1 - y0) * k, z - incline * (1 - k)]
      this.perche([x - 0.25, c[1], c[2]], [x + 0.25, c[1], c[2]], 0.026, C.boisClair, 4)
      // une ligature sur trois
      if (this.n < 3 && i % 3 === 0) for (const s of [-1, 1]) m.boite(x + s * 0.23, c[1] - 0.035, c[2], 0.11, 0.07, 0.11, MAT.CHAUME, C.chaume)
    }
  }
  /** un bouclier d'aspis pendu à plat, face à `s` (1 : la plaine, -1 : la ville) */
  bouclier(x: number, y: number, z: number, r: number, s: 1 | -1, c: Teinte, g = Math.round(x * 7 + y * 11 + r * 40)): void {
    const { m } = this
    const [b, e] = [MAT.BRONZE, MAT.ENDUIT]
    const c2 = nuancer(c, 0.8)
    tournure(m, x, y, z, r, s, [[1, 0, C.bronze, b], [1, 0.07, C.bronze, b], [0.93, 0.13, C.or, b], [0.85, 0.1, nuancer(C.bronze, 0.6), b], [0.84, 0.11, c2, e], [0.62, 0.22, c, e], [0.32, 0.29, c, e], [0.24, 0.3, nuancer(C.bronze, 0.7), b], [0.2, 0.37, C.bronze, b], [0, 0.42, C.or, b]], r > 0.4 ? 24 : 16)
    // l'emblème : à chacun le sien, on se reconnaît dans la mêlée
    m.dePres(() => {
      const clair = c[0] + c[1] + c[2] > 440 ? P.rouge : P.creme
      const q = Math.floor(de(g, 77) * 3)
      const nb = [8, 5, 3][q]
      for (let i = 0; i < nb; i++) {
        const w = (i / nb) * 2 * PI + 0.3
        const pt = (a: number, d: number, h: number): V3 => [x + cos(w + a) * d * r * s, y + sin(w + a) * d * r, z + s * (h * r + 0.008)]
        const l = [[0.13, 0.36, 0.76], [0.3, 0.34, 0.8], [0.7, 0.36, 0.7]][q]
        const o = m.sommet(pt(-l[0], l[1], 0.29), [0, 0, s], clair, 0, 0, MAT.ENDUIT)
        m.sommet(pt(l[0], l[1], 0.29), [0, 0, s], clair, 0.1, 0, MAT.ENDUIT)
        m.sommet(pt(q === 2 ? l[0] * 0.5 : 0, l[2], 0.19), [0, 0, s], clair, 0, 0.1, MAT.ENDUIT)
        m.idx.push(o, o + 1, o + 2)
      }
    })
  }
  /** le chaudron de poix, sur son feu, avec son bâton et sa louche */
  marmite(x: number, y: number, z: number): void {
    const { m } = this
    for (let i = 0; i < 3; i++) m.poutre([x + cos(i * 2.094) * 0.3, y, z + sin(i * 2.094) * 0.3], [x, y + 0.95, z], 0.024, MAT.BRONZE, C.noir, 4)
    m.poutre([x, y + 0.92, z], [x, y + 0.62, z], 0.012, MAT.BRONZE, C.noir, 3)
    m.tour(x, y + 0.24, z, [[0.05, 0], [0.19, 0.07], [0.23, 0.2], [0.19, 0.33], [0.22, 0.36], [0.18, 0.36], [0.17, 0.3], [0, 0.3]], 11, MAT.BRONZE, hex('#6d5238'))
    for (let i = 0; i < 5; i++) m.poutre([x + cos(i * 1.26) * 0.24, y + 0.03, z + sin(i * 1.26) * 0.24], [x, y + 0.09, z], 0.03, MAT.BOIS, C.noir, 4)
    m.poutre([x + 0.05, y + 0.45, z], [x + 0.3, y + 0.9, z - 0.12], 0.016, MAT.BOIS, C.boisClair, 4)
    this.a.flamme(x, y + 0.06, z, 0.3, 0.9)
  }
  /** un rouleau de cordage et son seau */
  cordes(x: number, y: number, z: number): void {
    const { m } = this
    for (let k = 0; k < 3; k++) {
      const r = 0.2 - k * 0.012
      for (let i = 0; i < 9; i++) {
        const [b, c] = [(i / 9) * 6.283, ((i + 1) / 9) * 6.283]
        this.perche([x + cos(b) * r, y + 0.04 + k * 0.065, z + sin(b) * r], [x + cos(c) * r, y + 0.04 + k * 0.065, z + sin(c) * r], 0.036, nuancer(C.chaume, 0.9 + (k % 2) * 0.12), 4, MAT.CHAUME)
      }
    }
    m.tour(x + 0.4, y, z, [[0.11, 0], [0.15, 0.27], [0.13, 0.27], [0.1, 0.05], [0, 0.05]], 9, MAT.BOIS, C.bois)
    m.poutre([x + 0.26, y + 0.27, z], [x + 0.4, y + 0.42, z], 0.012, MAT.CHAUME, C.chaume, 3)
    m.poutre([x + 0.54, y + 0.27, z], [x + 0.4, y + 0.42, z], 0.012, MAT.CHAUME, C.chaume, 3)
  }
  banc(x: number, y: number, z: number): void {
    const { m } = this
    m.boite(x, y + 0.3, z, 0.95, 0.06, 0.26, MAT.BOIS, P.boisGris, true)
    for (const s of [-1, 1]) m.boite(x + s * 0.36, y, z, 0.08, 0.3, 0.22, MAT.BOIS, C.bois)
    // ce qu'on y laisse : un pain, une cruche, un manteau plié
    m.sphere(x - 0.18, y + 0.39, z, 0.07, MAT.CHAUME, hex('#b98a4e'), 7, 0.045)
    m.tour(x + 0.02, y + 0.36, z, [[0.035, 0], [0.065, 0.06], [0.05, 0.13], [0.025, 0.16], [0.035, 0.19]], 8, MAT.ENDUIT, C.argile)
    m.boite(x + 0.3, y + 0.36, z, 0.26, 0.07, 0.2, MAT.TISSU, P.rouge)
  }
  /** la botte de paille où l'on règle les arcs, criblée de traits */
  cible(x: number, y: number, z: number): void {
    const { m } = this
    m.poutre([x, y + 0.5, z - 0.02], [x, y + 0.5, z - 0.2], 0.36, MAT.CHAUME, C.chaume, 14)
    for (const [r, c, d] of [[0.27, P.rouge, 0.004], [0.17, P.creme, 0.008], [0.08, P.bleu, 0.012]] as const) m.poutre([x, y + 0.5, z - 0.2], [x, y + 0.5, z - 0.2 - d], r, MAT.ENDUIT, c, 12)
    for (const s of [-1, 1]) m.poutre([x + s * 0.32, y, z - 0.24], [x + s * 0.1, y + 0.85, z], 0.028, MAT.BOIS, C.boisSombre, 5)
    for (let i = 0; i < 4; i++) {
      const [u, w] = [(de(x * 3, i) - 0.5) * 0.36, (de(x * 5, i) - 0.5) * 0.36]
      m.poutre([x + u, y + 0.5 + w, z - 0.18], [x + u * 1.2, y + 0.54 + w, z - 0.62], 0.009, MAT.BOIS, C.boisClair, 3)
      m.poutre([x + u * 1.15, y + 0.53 + w, z - 0.52], [x + u * 1.2, y + 0.54 + w, z - 0.62], 0.024, MAT.TISSU, P.creme, 3)
    }
  }
  ratelier(x: number, y: number, z: number): void {
    const { m } = this
    for (const s of [-0.5, 0.5]) m.poutre([x + s, y, z - 0.1], [x + s, y + 0.82, z - 0.1], 0.035, MAT.BOIS, C.boisSombre, 5)
    m.poutre([x - 0.58, y + 0.74, z - 0.14], [x + 0.58, y + 0.74, z - 0.14], 0.03, MAT.BOIS, C.bois, 5)
    for (let i = 0; i < 4; i++) {
      const u = x - 0.36 + i * 0.24
      m.poutre([u, y, z - 0.36], [u, y + 1.35, z - 0.03], 0.018, MAT.BOIS, C.boisClair, 5)
      m.poutre([u, y + 1.35, z - 0.03], [u, y + 1.56, z + 0.02], 0.04, MAT.BRONZE, C.bronze, 4, 0.005)
    }
    this.bouclier(x + 0.2, y + 0.3, z - 0.36, 0.27, -1, P.bleu)
  }
  /** un nid d'hirondelle, un nid de cigogne au sommet */
  nid(x: number, y: number, z: number, k = 1): void {
    this.m.tour(x, y, z, [[0.1 * k, 0], [0.3 * k, 0.12 * k], [0.34 * k, 0.24 * k], [0.24 * k, 0.24 * k], [0, 0.14 * k]], 10, MAT.CHAUME, hex('#8f7547'))
    for (let i = 0; i < 9; i++) {
      const b = i * 0.7
      this.m.poutre([x + cos(b) * 0.2 * k, y + 0.1 * k, z + sin(b) * 0.2 * k], [x + cos(b + 0.9) * 0.44 * k, y + (0.16 + de(i, 4) * 0.12) * k, z + sin(b + 0.9) * 0.44 * k], 0.012, MAT.BOIS, P.boisGris, 3)
    }
  }
}
