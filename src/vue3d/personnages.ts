import { type Allure } from '../game/allure'
import { SQUELETTE } from './animation'
import { reconnaitre } from './individus'
import { FIL } from './codes'
import { C, hex, MAT, Maillage, OS, PAS, type Teinte } from './maillage'
import { borne, cross, lisse, mix, norm, sub, type V3 } from './maths'

/*
 * LE TAILLEUR D'HOMMES. Un corps de 1,2 unité, face à +Z, sept têtes et quart de
 * haut. Rien n'est emboîté : la tête, les membres et les étoffes sont des nappes
 * continues, tendues sur des profils anatomiques, que le squelette d'animation.ts
 * plie en douceur. Les creux des plis et de la peau sont assombris à la taille.
 *
 * On modèle « face à soi » : +X est la droite du personnage, le shader le retourne.
 */

// ── La finesse : le même corps se taille pour le portrait ou pour le lointain ──
/** 0 au loin, 1 dans la mêlée, 2 de près, 3 devant le miroir */
export type Finesse = 0 | 1 | 2 | 3
let fin: Finesse = 2
export function avecFinesse<T>(q: Finesse, f: () => T): T {
  const avant = fin
  fin = q
  try {
    return f()
  } finally {
    fin = avant
  }
}
export const nb = (loin: number, melee: number, pres: number, portrait: number): number => [loin, melee, pres, portrait][fin]

// ── La trame ────────────────────────────────────────────────────────────────
/**
 * Ce que l'alpha d'un sommet en MAT.TEINTE dit au bloc vMat==15 de FS_SCENE ; à 0, une teinte unie.
 * BORDE et UNIE : l'étoffe prend la teinte de l'instance ; son rouge est la clarté du pli, son vert la
 * distance à l'ourlet (sur 0,5), son bleu ce que la ceinture fronce. PROPRE : l'étoffe garde ses
 * couleurs, et la distance à l'ourlet (sur 0,3) s'ajoute au code. VASE : u compte les figures de la
 * frise, v monte du pied à la lèvre. CUIR et LIN (le lin encollé des corselets) gardent leur couleur.
 * POIL, PLUME et LAINE multiplient la leur par la teinte.
 */
export const TRAME = { BORDE: 1, UNIE: 2, PROPRE: 100, SEULE: 199, VASE: 200, ROUGE: 202, FRUSTE: 205, CUIR: 217, LIN: 218, POIL: 220, HIRSUTE: 240, PLUME: 247, LAINE: 253 } as const
/** de la chair ou du poil, à lire le fil d'un sommet : voir FIL */
const estDuCorps = (fil: number): boolean => fil === FIL.CHAIR || fil === FIL.POIL_U || fil === FIL.POIL_V
/** rend au tissu son ancien codage : la lumière des dieux lit autre chose dans l'alpha */
export function lisser(m: Maillage): void {
  const b = m.tampon()
  for (let i = 0; i < m.n; i++) {
    const o = i * PAS
    const k = b[o + 19]
    if (b[o + 28] === MAT.UNI && estDuCorps(b[o + 30])) b[o + 19] = b[o + 30] = 0
    if (b[o + 28] !== MAT.TEINTE || !k) continue
    if (k < TRAME.PROPRE) b[o + 17] = b[o + 18] = b[o + 16]
    else b[o + 28] = k === TRAME.CUIR ? MAT.UNI : MAT.TISSU
    b[o + 19] = 0
  }
}

// ── Les briques ─────────────────────────────────────────────────────────────
const { PI, sin, cos, abs, exp, max, min, floor, round, sqrt } = Math
const TAU = PI * 2
const mel = (a: Teinte, b: Teinte, t: number): Teinte => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const teinter = (t: Teinte, k: number): Teinte => [min(255, t[0] * k), min(255, t[1] * k), min(255, t[2] * k)]
const hasard = (n: number): number => {
  const s = sin(n * 127.1 + 11.7) * 43758.5453
  return s - floor(s)
}
const cloche = (x: number, l: number): number => {
  const q = (x / l) * (x / l)
  // loin du milieu il n'en reste rien : la plupart des appels s'épargnent l'exponentielle
  return q > 16 ? 0 : exp(-q)
}

/** courbe douce passant par des nœuds [x, valeurs…] rangés par x croissant */
export function courbe(n: number[][]): (x: number) => number[] {
  const d = n[0].length - 1
  const pente = n.map((_, i) => {
    const [a, b] = [n[max(0, i - 1)], n[min(n.length - 1, i + 1)]]
    return Array.from({ length: d }, (_, k) => (b[k + 1] - a[k + 1]) / (b[0] - a[0] || 1))
  })
  return (x) => {
    let i = 0
    while (i < n.length - 2 && x > n[i + 1][0]) i++
    const [a, b] = [n[i], n[i + 1]]
    const h = b[0] - a[0]
    const t = borne((x - a[0]) / h, 0, 1)
    const t2 = t * t
    const t3 = t2 * t
    const [c0, c1, c2, c3] = [2 * t3 - 3 * t2 + 1, (t3 - 2 * t2 + t) * h, 3 * t2 - 2 * t3, (t3 - t2) * h]
    // un corps la consulte des dizaines de milliers de fois : une boucle nue, trois fois plus vive qu'Array.from
    const r = new Array<number>(d)
    for (let k = 0; k < d; k++) r[k] = c0 * a[k + 1] + c1 * pente[i][k] + c2 * b[k + 1] + c3 * pente[i + 1][k]
    return r
  }
}

export interface Tissage {
  mat: number
  t: Teinte | ((u: number, v: number, p: V3) => Teinte)
  /** u revient à son point de départ */
  boucle?: boolean
  envers?: boolean
  /** étendue de la matière, en unités */
  uv?: [number, number]
  /** le code de TRAME, et s'il le faut ce que portent le vert et le bleu, de 0 à 1 */
  trame?: (u: number, v: number, p: V3) => number[]
}
/** une surface continue : f(u, v) en grille, normales prises sur la forme elle-même */
export function nappe(m: Maillage, nu: number, nv: number, f: (u: number, v: number, i: number, j: number) => V3, o: Tissage): void {
  const l = nu + 1
  const p: V3[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(f(i / nu, j / nv, i, j))
  const de = m.n
  const n: V3[] = p.map((_, k) => {
    const i = k % l
    const j = floor(k / l)
    const g = o.boucle && i === 0 ? nu - 1 : max(0, i - 1)
    const d = o.boucle && i === nu ? 1 : min(nu, i + 1)
    let c: V3 = [0, 0, 0]
    // au pôle d'un crâne ou au bout d'un doigt la grille se pince : on prend la normale du rang voisin
    for (const jj of [j, j > 0 ? j - 1 : j + 1]) {
      const h = min(nv, jj + 1)
      const b = max(0, jj - 1)
      c = cross(sub(p[jj * l + d], p[jj * l + g]), sub(p[h * l + i], p[b * l + i]))
      if (Math.hypot(...c) > 1e-9) break
    }
    const q = norm(c)
    return o.envers ? [-q[0], -q[1], -q[2]] : q
  })
  // un fil de tunique est bien plus fin que celui d'un vélum
  const fil = o.mat === MAT.TISSU || o.mat === MAT.TEINTE ? 9 : 1
  const [U, V] = (o.uv ?? [0.6, 0.6]).map((x) => x * fil)
  p.forEach((q, k) => {
    const u = (k % l) / nu
    const v = floor(k / l) / nv
    const c = typeof o.t === 'function' ? o.t(u, v, q) : o.t
    const w = o.trame?.(u, v, q)
    m.sommet(q, n[k], w && w.length > 1 ? [c[0], borne(w[1], 0, 1) * 255, borne(w[2], 0, 1) * 255] : c, u * U, v * V, o.mat, w ? w[0] : 0)
  })
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = de + j * l + i
      if (o.envers) m.idx.push(k, k + l + 1, k + 1, k, k + l, k + l + 1)
      else m.idx.push(k, k + 1, k + l + 1, k, k + l + 1, k + l)
    }
}

/** un point le long d'une chute de quelques nœuds [x, y, z, x, y, z…], sans refaire la courbe à chaque sommet */
function chute(n: number[], w: number): V3 {
  const l = n.length / 3 - 1
  const i = min(l - 1, floor(w * l))
  const t = w * l - i
  return [0, 1, 2].map((k) => {
    const g = (j: number) => n[borne(i + j, 0, l) * 3 + k]
    const [a, b, c, d] = [g(-1), g(0), g(1), g(2)]
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  }) as V3
}

/** un boudin souple le long de points, au rayon variable, bouts arrondis ; `plat` l'écrase */
export function tube(m: Maillage, pts: V3[], r: (u: number) => number, seg: number, pas: number, mat: number, t: Tissage['t'], plat = 1, haut: V3 = [0, 1, 0], trame?: Tissage['trame'], uv?: [number, number]): void {
  const c = courbe(pts.map((p, i) => [i / (pts.length - 1), ...p]))
  nappe(
    m, seg, pas + 2,
    (u, _, __, j) => {
      const s = borne((j - 1) / pas, 0, 1)
      const p = c(s)
      const d = norm(sub(c(min(1, s + 0.04)) as V3, c(max(0, s - 0.04)) as V3))
      const x = norm(cross(abs(d[0] * haut[0] + d[1] * haut[1] + d[2] * haut[2]) > 0.95 ? [haut[1], haut[2], haut[0]] : haut, d))
      const y = cross(d, x)
      const k = j === 0 || j === pas + 2 ? 0 : r(s)
      const a = -u * TAU
      return [0, 1, 2].map((q) => p[q] + (x[q] * cos(a) + y[q] * sin(a) * plat) * k) as V3
    },
    { mat, t, boucle: true, envers: true, trame, uv },
  )
}

/** une coupe de membre : hauteur, centre x et z, demi-largeur, épaisseur devant et derrière */
type Coupe = [y: number, cx: number, cz: number, a: number, av: number, ar: number]
const autour = (k: number[], y: number, a: number, d = 0): V3 => {
  const [s, c] = [sin(a), cos(a)]
  return [k[0] + s * (k[2] + d), y, k[1] + c * ((c > 0 ? k[3] : k[4]) + d)]
}
/** un membre ou un buste : des coupes empilées ; `relief` gonfle la peau en (angle, hauteur) */
function colonne(m: Maillage, coupes: Coupe[], seg: number, rangs: number, o: Tissage, relief?: (a: number, y: number) => number): void {
  const k = courbe(coupes)
  const [y0, y1] = [coupes[0][0], coupes[coupes.length - 1][0]]
  nappe(m, seg, rangs, (u, v) => {
    const y = mix(y0, y1, v)
    const a = u * TAU
    return autour(k(y), y, a, relief?.(a, y) ?? 0)
  }, { ...o, boucle: true })
}

/** des plis irréguliers autour du corps : -1 au creux, 1 sur l'arête */
function plis(n: number, g: number): (a: number) => number {
  return (a) => {
    const t = (a / TAU) * n + 0.32 * sin(3 * a + g) + 0.22 * sin(5 * a + g * 2.3)
    const k = floor(t)
    return (2 * sin(PI * (t - k)) ** 0.75 - 1) * (0.5 + 0.5 * hasard((((k % n) + n) % n) + g * 7))
  }
}

// ── Le visage ───────────────────────────────────────────────────────────────
/** ce qui distingue un visage d'un autre ; 0 partout est un homme de trente ans */
export interface Traits {
  /** longueur et busqué du nez, écart des ailes */
  nez: number
  busque: number
  narines: number
  machoire: number
  /** la pointe du menton, en avant et vers le bas */
  menton: number
  /** la face, plus étroite ou plus large */
  large: number
  joues: number
  levres: number
  arcade: number
  /** l'épaisseur des sourcils */
  sourcils: number
  yeux: number
  /** ce que la bouche relève à ses coins */
  sourire: number
  age: number
  femme: boolean
  enfant: boolean
  iris: Teinte
}
const TRAITS: Traits = { nez: 0, busque: 0, narines: 0, machoire: 0, menton: 0, large: 0, joues: 0, levres: 0, arcade: 0, sourcils: 0, yeux: 0, sourire: 0.3, age: 0.3, femme: false, enfant: false, iris: [84, 56, 34] }
const MENTON = 1.036
const HT = 0.164
const YEUX: V3 = [0.0225, 1.1185, 0]

const enFil = <T>(m: Maillage, fil: number, f: () => T): T => {
  const av = m.fil
  m.fil = fil
  try {
    return f()
  } finally {
    m.fil = av
  }
}
/** la peau et ses pores : la matière lisse du shader, resserrée */
const PORES = 5
/** de quoi peindre de la chair ; `sang` de 0 à 1 */
const chair = (o: Omit<Tissage, 'mat' | 'trame'>, sang: number | ((u: number, v: number, p: V3) => number) = 0): Tissage => ({
  ...o, mat: MAT.UNI, uv: [(o.uv?.[0] ?? 0.1) * PORES, (o.uv?.[1] ?? 0.1) * PORES], trame: (u, v, p) => [round(255 * (typeof sang === 'number' ? sang : borne(sang(u, v, p), 0, 1)))],
})
/** de quoi peindre du poil ; `dru` : 1, on n'y voit pas la peau ; vers 0, quelques brins. L'alpha dit le contraire : zéro est plein */
const poils = (o: Omit<Tissage, 'mat' | 'trame'>, dru: (u: number, v: number, p: V3) => number = () => 1): Tissage => ({ ...o, mat: MAT.UNI, trame: (u, v, p) => [round(255 * (1 - borne(dru(u, v, p), 0, 1)))] })

interface Crane {
  /** le point de la peau à l'angle a (0 devant), à la hauteur y ; sous la joue, la mâchoire l'emporte vers l'oreille */
  peau: (a: number, y: number) => V3
  /** le même, à cette hauteur-là, mâchoire ou non */
  sur: (a: number, y: number) => V3
  /** la profondeur du visage en (x, y), sans ses traits */
  masque: (x: number, y: number) => number
  traits: (x: number, y: number) => number
}
/** ce que la mâchoire remonte du menton vers la nuque : presque à plat jusqu'à son angle, puis d'un trait vers l'oreille */
const remonte = (a: number, y: number): number => (0.06 * sin(a / 2) ** 2 - 0.0085 * cloche(abs(a) - 1.25, 0.48)) * (1 - min(1, borne((y - MENTON) / HT, 0, 1) / 0.62)) ** 2
function crane(v: Traits): Crane {
  const homme = !v.femme && !v.enfant
  const j = v.machoire * 0.0036 - (v.femme ? 0.0046 : 0) - (v.enfant ? 0.0012 : 0)
  const L = 1 + v.large * 0.05
  // demi-largeur, avancée du visage, recul de la nuque, selon la hauteur dans la tête
  const prof = courbe([
    [0, 0.0225 + j, 0.0575, 0.012],
    [0.1, 0.0345 + j, 0.0612, 0.026],
    [0.22, 0.0425 + j, 0.0603, 0.041],
    [0.34, 0.0478 + j * 0.6 + v.joues * 0.0018, 0.059, 0.055],
    [0.48, 0.0522, 0.0585, 0.068],
    [0.62, 0.0555, 0.0612, 0.0765],
    [0.8, 0.0575, 0.0622, 0.0785],
    [1, 0.058, 0.0622, 0.0785],
  ])
  const k = (y: number) => {
    const h = borne((y - MENTON) / HT, 0, 1)
    const c = sqrt(max(0, 1 - max(0, (h - 0.6) / 0.4) ** 2.15))
    const [w, f, b] = prof(h)
    return [w * c * (L + (1 - L) * lisse(0.6, 0.85, h)), f * c, b * c, -0.012 * lisse(0.5, 1, h)]
  }
  const N = 2.25
  const masque = (x: number, y: number) => {
    const [w, f, , z] = k(y)
    return z + f * max(0, 1 - min(1, abs(x) / w) ** N) ** (1 / N)
  }
  const doux = homme ? 1 : 0.4
  const maigre = homme ? 1 : 0.25
  const l = 1 + v.nez * 0.22 - (v.enfant ? 0.4 : v.femme ? 0.2 : 0)
  const nez = courbe([[1.0795, 0], [1.0835, 0.0066], [1.087, 0.0134 * l], [1.092, 0.0176 * l], [1.098, 0.0152 * l + v.busque * 0.0012], [1.107, 0.0112 * l + v.busque * 0.0028], [1.118, 0.0074 * l + v.busque * 0.0016], [1.128, 0.0044], [1.14, 0.0012], [1.15, 0]])
  const large = courbe([[1.08, 0.0084], [1.087, 0.0086], [1.093, 0.0076], [1.1, 0.006], [1.11, 0.0054], [1.122, 0.0056], [1.133, 0.008], [1.15, 0.011]])
  const etroit = homme ? 1 : 0.86
  const aile = 0.0092 * (1 + v.narines * 0.16 - (v.femme || v.enfant ? 0.12 : 0))
  const ride = max(0, v.age - 0.2)
  const vieux = max(0, v.age - 0.45)
  const traits = (x: number, y: number) => {
    const s = abs(x)
    let z = 0
    // l'orbite, plus creuse contre le nez, et l'arcade qui la surplombe
    z -= (homme ? 0.0104 : 0.009) * exp(-(((s - YEUX[0]) / 0.0135) ** 2) - ((y - YEUX[1]) / 0.0092) ** 2)
    z -= 0.0026 * cloche(s - 0.0098, 0.0046) * cloche(y - 1.1205, 0.0078)
    z += (0.0044 * doux + v.arcade * 0.002) * exp(-(((s - 0.0188) / 0.0158) ** 2) - ((y - 1.1338) / 0.0058) ** 2)
    // le nez a une arête et deux pans, pas un dos rond
    if (y > 1.0795 && y < 1.15) z += nez(y)[0] * exp(-((s / (large(y)[0] * etroit)) ** 2.7))
    z += 0.0064 * (v.enfant ? 0.55 : v.femme ? 0.64 : 1) * cloche(s - aile, 0.0037) * cloche(y - 1.0872, 0.0045)
    z -= 0.0022 * cloche(s - aile - 0.0055, 0.0026) * cloche(y - 1.0868, 0.007)
    // la bouche : deux lèvres, le sillon, l'ombre dessous
    const b = 0.0158 + v.levres * 0.0012 - (v.enfant ? 0.003 : v.femme ? 0.0024 : 0)
    const e = 1 + v.levres * 0.36 + (v.femme ? 0.3 : 0)
    const l = y - v.sourire * 8 * s * s
    z += 0.0044 * cloche(s, 0.0245) * cloche(y - 1.0665, 0.0145)
    z += 0.0038 * e * cloche(s, b) * cloche(l - 1.0706 + s * 0.05, 0.0031) - 0.0011 * cloche(x, 0.0025) * cloche(y - 1.0757, 0.004)
    z += 0.0046 * e * cloche(s, b * 0.84) * cloche(l - 1.0624 - s * 0.05, 0.0036)
    z -= 0.0046 * cloche(s, b * 1.25) * cloche(l - 1.0667, 0.0014)
    z -= 0.0026 * cloche(s - b * 1.24, 0.0032) * cloche(l - 1.0668, 0.0042)
    z -= 0.0036 * cloche(s, 0.0135) * cloche(y - 1.0552, 0.0036)
    // le menton, plus carré chez l'homme
    z += (0.0054 * (1 + v.machoire * 0.35) + v.menton * 0.003) * cloche(s - (homme ? 0.0055 : 0.003), 0.0112) * cloche(y - 1.0455, 0.0085)
    // la pommette, la joue creusée dessous, le pli qui va de l'aile du nez au coin des lèvres
    z += (0.005 + v.joues * 0.002) * cloche(s - 0.0345, 0.0112) * cloche(y - 1.1035, 0.0092)
    z -= (0.003 * maigre - v.joues * 0.0026) * cloche(s - 0.0345, 0.0105) * cloche(y - 1.0785, 0.0125)
    z -= (0.0009 * maigre + 0.0044 * ride) * (v.enfant ? 0 : 1) * cloche(s - 0.0172 - (1.088 - y) * 0.36, 0.0027) * cloche(y - 1.0785, 0.0105)
    if (vieux > 0) {
      z -= 0.0034 * vieux * cloche(s - 0.024, 0.012) * cloche(y - 1.1045, 0.0028)
      for (const h of [1.147, 1.156, 1.165]) z -= 0.0016 * vieux * cloche(s, 0.03) * cloche(y - h - 0.0015 * cos(x * 160), 0.0017)
      z -= 0.0036 * vieux * cloche(s - 0.036, 0.013) * cloche(y - 1.082, 0.015)
    }
    return z
  }
  /** ce que la face a de bosses et de creux vue de trois quarts : la tempe, l'arcade, la pommette, la joue, l'angle de la mâchoire */
  const galbe = (a: number, y: number) => {
    const d = v.enfant ? 0.3 : v.femme ? 0.55 : 1
    return d * (-0.0044 * cloche(a - 1.05, 0.32) * cloche(y - 1.1465, 0.0155) + 0.0021 * cloche(a - 0.98, 0.36) * cloche(y - 1.1055, 0.0088) + 0.0012 * cloche(a - 0.78, 0.2) * cloche(y - 1.1335, 0.0065))
      - (0.0032 * maigre - v.joues * 0.003) * d * cloche(a - 0.95, 0.34) * cloche(y - 1.0815, 0.0125) + (homme ? 0.0024 + v.machoire * 0.0016 : 0.0004) * cloche(a - 1.3, 0.3) * cloche(y - 1.0655, 0.0105)
  }
  const sur = (a: number, y: number): V3 => {
    const [w, f, b, z] = k(y)
    const [s, c] = [sin(a), cos(a)]
    const x = w * Math.sign(s) * abs(s) ** (2 / N)
    if (c <= 0) return [x, y, z - b * abs(c) ** (2 / N)]
    const g = galbe(abs(a), y)
    return [x + s * g, y, z + f * c ** (2 / N) + traits(x, y) * lisse(0.05, 0.4, c) + c * g]
  }
  return { masque, traits, sur, peau: (a, y) => sur(a, y + remonte(a, y)) }
}

/** les colonnes de la tête, du nez à la nuque, et ses rangs, du menton au sommet : chacun passe où un trait se joue */
const COLONNES = [0, 3.4, 7.2, 11.4, 16.4, 21.6, 27.3, 34.5, 43, 53, 64, 78, 95, 115, 137, 159, 180]
const RANGS = [1.036, 1.0405, 1.046, 1.0515, 1.0555, 1.0595, 1.063, 1.0667, 1.0702, 1.074, 1.0785, 1.0825, 1.087, 1.092, 1.098, 1.1045, 1.1105, 1.1165, 1.1225, 1.1285, 1.134, 1.141, 1.151, 1.164, 1.177, 1.1885, 1.1965, 1.2]
/** au loin il ne reste que les plus parlants : la bouche, le dessous du nez, les yeux, les sourcils */
const COLONNES_LOIN = [0, 10, 21.6, 38, 64, 100, 140, 180]
const RANGS_LOIN = [1.036, 1.051, 1.0667, 1.0815, 1.092, 1.106, 1.1185, 1.132, 1.143, 1.172, 1.2]
const semer = (l: number[]) => {
  const c = courbe(l.map((x, i) => [i / (l.length - 1), x]))
  return (u: number) => c(u)[0]
}

/** ce que porte ce visage : la peau est plus sombre sous le poil, et bleuit là où l'on s'est rasé */
interface Toison {
  rase: boolean
  barbe: Allure['barbe']
}
function tete(m: Maillage, v: Traits, peau: Teinte, poil: Teinte, { rase, barbe }: Toison): Crane {
  const k = crane(v)
  const homme = !v.femme && !v.enfant
  m.os = OS.TETE
  const rouge: Teinte = [min(255, peau[0] * 1.03), peau[1] * 0.78, peau[2] * 0.78]
  const froid: Teinte = [peau[0] * 0.72, peau[1] * 0.78, peau[2] * 0.86]
  const levre: Teinte = mel(peau, v.femme ? [146, 58, 54] : [126, 68, 62], v.enfant ? 0.34 : v.femme ? 0.66 : 0.56)
  const loin = fin === 0
  const colonnes = semer(loin ? COLONNES_LOIN : COLONNES)
  const rangs = semer(loin ? RANGS_LOIN : RANGS)
  const NU = nb(14, 32, 48, 88)
  const NV = nb(10, 27, 42, 74)
  const bas = nb(1, 2, 2, 2)
  /** ce qu'un trait a de plus creux que son voisinage : le ciel y entre moins */
  const D = nb(0.009, 0.0062, 0.005, 0.004)
  const creux = (x: number, y: number) => k.traits(x, y) - 0.25 * (k.traits(x - D, y) + k.traits(x + D, y) + k.traits(x, y - D) + k.traits(x, y + D))
  const teint = (p: V3): Teinte => {
    const [x, y] = p
    const s = abs(x)
    const a = Math.atan2(s, p[2] + 0.012)
    const face = lisse(-0.012, 0.016, p[2])
    let c: Teinte = peau
    // le front est doré, le milieu du visage sanguin, la mâchoire d'un homme plus froide
    c = mel(c, rouge, face * borne((homme ? 0.24 : 0.22) * cloche(s - 0.034, 0.0145) * cloche(y - 1.0955, 0.0125) + (homme ? 0.32 : 0.16) * cloche(s, 0.0115) * cloche(y - 1.09, 0.0085) + 0.12 * cloche(y - 1.095, 0.024), 0, 0.6))
    if (homme) c = mel(c, froid, face * 0.3 * lisse(1.09, 1.072, y))
    // le hâle : le front, les pommettes et le nez ont pris le soleil
    c = mel(c, [peau[0] * 0.93, peau[1] * 0.83, peau[2] * 0.76], face * (v.femme ? 0.12 : 0.26) * (cloche(y - 1.16, 0.016) + cloche(s - 0.038, 0.014) * cloche(y - 1.1, 0.012)))
    if (!v.enfant && homme) c = mel(c, mel(poil, [92, 92, 96], 0.35), (barbe === 'aucune' ? 0.2 : 0.1) * lisse(1.094, 1.074, y) * lisse(0.004, 0.02, s + abs(y - 1.066)) * lisse(1.9, 1.2, a))
    // la joue creuse et la tempe
    c = teinter(c, 1 - (homme ? 0.1 : 0.04) * cloche(a - 0.95, 0.34) * cloche(y - 1.082, 0.013) - 0.08 * cloche(a - 1.05, 0.3) * cloche(y - 1.146, 0.014))
    if (face > 0) {
      const g = borne(creux(x, y) * (homme ? 56 : 27), -0.32, 0.12)
      c = teinter(c, 1 + face * g)
      // l'œil au fond de son orbite, la narine, l'ombre du nez et celle des lèvres
      c = mel(c, teinter(rouge, loin ? 0.36 : 0.62), face * borne((loin ? 0.95 : (homme ? 0.42 : 0.26) + 0.16 * v.age) * exp(-(((s - YEUX[0]) / (loin ? 0.009 : 0.0135)) ** 2) - ((y - YEUX[1] - 0.0022) / (loin ? 0.006 : 0.0085)) ** 2), 0, 1))
      if (loin) c = mel(c, teinter(poil, 0.8), 0.6 * cloche(s - 0.021, 0.0125) * cloche(y - 1.132, 0.0045) + 0.45 * cloche(s - 0.0215, 0.005) * cloche(y - YEUX[1], 0.004))
      c = teinter(c, 1 - (homme ? 0.5 : 0.38) * cloche(s - 0.0056, 0.0032) * cloche(y - 1.0822, 0.0024) - (homme ? 0.14 : 0.08) * cloche(s, 0.0125) * cloche(y - 1.0795, 0.0034) - 0.16 * cloche(s, 0.0165) * cloche(y - 1.0553, 0.004))
      // les flancs du nez
      c = teinter(c, 1 - (homme ? 0.13 : 0.06) * cloche(s - 0.0098, 0.0036) * lisse(1.09, 1.097, y) * lisse(1.13, 1.12, y))
      const b = 0.0165 + v.levres * 0.001 - (v.enfant ? 0.003 : v.femme ? 0.0026 : 0)
      const l = y - v.sourire * 8 * s * s
      c = mel(c, levre, borne(1.4 * cloche(s, b * 0.95) * (cloche(l - 1.0702 + s * 0.05, v.femme ? 0.0038 : 0.0034) + cloche(l - 1.0626 - s * 0.04, v.femme ? 0.0042 : 0.0036)), 0, 1))
      c = mel(c, [58, 26, 24], (loin ? 0.4 : 0.72) * cloche(s, b * 1.04) * cloche(l - 1.0667, loin ? 0.0045 : 0.0015))
    }
    // sous la mâchoire et derrière l'oreille, il fait plus sombre
    if (y < 1.05) c = teinter(c, 0.9 - 0.12 * lisse(0.012, -0.02, p[2]))
    if (barbe !== 'aucune' && homme) c = mel(c, teinter(poil, 1.1), 0.62 * fourrure(a, y))
    if (rase) c = mel(c, poil, 0.5 * lisse(-0.004, 0.006, y - LISIERE(a * (180 / PI))[0]))
    else c = mel(c, teinter(poil, 0.9), 0.6 * lisse(-0.005, 0.004, y - LISIERE(a * (180 / PI))[0]))
    return c
  }
  enFil(m, FIL.CHAIR, () => nappe(m, NU, NV + bas, (u, _, __, j) => {
    const w = u * 2 - 1
    const a = Math.sign(w) * colonnes(abs(w)) * (PI / 180)
    if (j < bas) {
      const p = k.peau(a, MENTON)
      const q = j ? 0.82 : bas > 1 ? 0.2 : 0.5
      return [p[0] * q, mix(1.058, p[1], j ? 0.75 : 0), p[2] * q + (1 - q) * 0.004]
    }
    return k.peau(a, rangs((j - bas) / NV))
  }, chair({ boucle: true, uv: [0.35, 0.25], t: (_, __, p) => teint(p) }, (_, __, p) => 0.3 * cloche(p[0], 0.012) * cloche(p[1] - 1.09, 0.007) * lisse(0.03, 0.06, p[2]))))
  if (loin) return k
  const R = 0.0112 * (1 + v.yeux * 0.06 + (v.femme ? 0.09 : 0) + (v.enfant ? 0.1 : 0))
  for (const s of [-1, 1]) {
    const x0 = s * YEUX[0]
    const z0 = k.masque(x0, YEUX[1]) - 0.0046 - R
    const gris = v.age > 0.7 ? 0.35 : 0
    /** la prunelle et la paupière portent dans leur matière le centre de l'œil : `humain` les anime */
    const vif = (rang: number, f: () => void) => {
      const de = m.n
      f()
      const t = new Float32Array(m.tampon().buffer)
      for (let i = de; i < m.n; i++) { t[i * 8 + 5] = rang + YEUX[1]; t[i * 8 + 6] = z0 }
    }
    // l'œil : un globe, l'iris cerclé de sombre, la pupille ; il converge un peu
    const anneaux = [0, 0.17, 0.18, 0.4, 0.44, 0.72, 1.2]
    vif(40, () => nappe(m, nb(6, 10, 14, 24), anneaux.length - 1, (u, _, __, j) => {
      const a = anneaux[j]
      const b = u * TAU
      const d: V3 = [sin(a) * cos(b), sin(a) * sin(b), cos(a)]
      return [x0 + R * (d[0] - s * 0.07 * d[2]), YEUX[1] + R * (d[1] - 0.03 * d[2]), z0 + R * d[2]]
    }, {
      mat: MAT.UNI, boucle: true, envers: true,
      t: (u, w) => {
        const j = round(w * (anneaux.length - 1))
        // la paupière jette son ombre sur le haut du globe ; les coins sont rosés, et le blanc n'est jamais blanc
        const o = 1 - 0.34 * max(0, sin(u * TAU))
        return teinter(j < 2 ? [16, 12, 11] : j === 2 ? mel(teinter(v.iris, 1.22 - 0.25 * hasard(round(u * 24))), [150, 160, 165], gris) : j === 3 ? teinter(v.iris, 0.42) : j < 6 ? mel([198, 189, 176], [186, 136, 120], j === 5 ? 0.5 * abs(cos(u * TAU)) ** 2 : 0) : [176, 132, 116], o)
      },
    }))
    m.panneau([[x0 - 0.0031, YEUX[1] + 0.0013, z0 + R + 0.0002], [x0 - 0.0015, YEUX[1] + 0.0013, z0 + R + 0.0003], [x0 - 0.0015, YEUX[1] + 0.0027, z0 + R - 0.0001], [x0 - 0.0031, YEUX[1] + 0.0027, z0 + R - 0.0002]], [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]], [0, 0.3, 0.95], MAT.UNI, [255, 255, 255])
    // les paupières : deux coques qui laissent une amande ; le premier rang est la ligne des cils, le deuxième l'épaisseur du bord
    const NW = nb(2, 3, 4, 6)
    for (const h of [1, -1]) {
      const lourd = v.age > 0.6 ? 0.07 : 0
      enFil(m, FIL.CHAIR, () => vif(h > 0 ? 60 : 0, () => nappe(m, nb(6, 8, 12, 20), NW, (u, _, __, j) => {
        const w = j < 2 ? j * 0.1 : mix(0.1, 1, ((j - 1) / (NW - 1)) ** 0.85)
        const b = (u * 2 - 1) * 1.32
        const e0 = h > 0 ? (homme ? 0.3 : 0.385) * cos(b * 1.12) - lourd - 0.03 * s * b : -(homme ? 0.31 : 0.33) * cos(b * 1.12)
        const e = mix(e0, h * 1.35, w)
        const r = R + 0.001 + 0.0009 * sin(min(1, w * 1.4) * PI)
        return [x0 + r * sin(b) * cos(e), YEUX[1] + r * sin(e) - s * b * 0.0002, z0 + r * cos(b) * cos(e)]
      }, { mat: MAT.UNI, envers: h < 0, t: (_, w) => {
        const j = round(w * NW)
        if (j === 0) return h > 0 ? mel(teinter(poil, 0.4), [40, 26, 20], 0.4) : mel(teinter(rouge, 0.62), poil, v.femme ? 0.55 : 0.22)
        return h > 0 ? teinter(mel(peau, rouge, 0.35), j === 1 ? 0.82 : 0.7) : teinter(mel(peau, rouge, 0.4), j === 1 ? 0.94 : 0.8 - 0.1 * v.age)
      } })))
    }
    // le sourcil : une crête de poils couchés, drue au milieu, qui s'éclaircit vers la tempe
    const gros = (homme ? 0.0043 : 0.0029) * (1 + v.sourcils * 0.35)
    enFil(m, FIL.POIL_U, () => nappe(m, nb(4, 6, 10, 18), 3, (u, w) => {
      const x = mix(homme ? 0.0062 : 0.0085, 0.0368, u)
      const e = gros * (1 - u * 0.42) * (0.7 + 0.3 * sin(min(1, u * 4) * (PI / 2)))
      const y = (homme ? 1.1318 : 1.1332) - 0.0014 * (1 - u) ** 2 + (homme ? 0.0036 : 0.005) * sin(u * 2.3) - 0.0036 * u * u + (w * 2 - 1) * e
      return [s * x, y, k.masque(x, y) + k.traits(x, y) + 0.0003 + 0.0013 * sin(w * PI)]
    }, poils({ envers: s < 0, uv: [0.06, 0.012], t: (_, w) => teinter(poil, 0.92 + 0.12 * w) }, (u, w) => (w < 0.1 || w > 0.9 ? 0.18 : 1) * lisse(1.12, 0.62, u) * lisse(-0.12, 0.14, u))))
    // l'oreille : la conque, l'ourlet, le lobe ; le soleil la traverse
    const E = abs(k.peau(1.62, 1.1055)[0]) + 0.0012
    enFil(m, FIL.CHAIR, () => nappe(m, nb(6, 10, 14, 22), 5, (u, w) => {
      const b = u * TAU
      const [q, d] = [[0, -0.004], [0.45, -0.0022], [0.72, 0.0034], [0.92, 0.0058], [1.02, 0.0034], [0.86, -0.006]][round(w * 5)]
      const lob = sin(b) < 0 ? 0.74 : 1.04
      return [s * (E + d + 0.0036 * cos(b + PI) * q), 1.1065 + sin(b) * 0.0205 * q, -0.0065 + cos(b) * 0.0122 * q * lob - sin(b) * 0.0034 * q]
    }, chair({ boucle: true, envers: s > 0, t: (u, w) => {
      const j = round(w * 5)
      return j < 1 ? teinter(rouge, 0.42) : j < 2 ? teinter(rouge, 0.6) : mel(peau, rouge, j === 2 ? 0.7 : 0.45 - 0.2 * sin(u * TAU))
    } }, 0.75)))
  }
  return k
}

// ── Cheveux et barbes ───────────────────────────────────────────────────────
type Coupe2 = Allure['coiffure'] | 'voile'
/** la lisière des cheveux, du front (0) à la nuque (180°) */
const LISIERE = courbe([[0, 1.1745], [22, 1.1755], [42, 1.1675], [56, 1.15], [68, 1.128], [82, 1.107], [96, 1.112], [112, 1.108], [135, 1.09], [180, 1.076]])
const gonfler = (p: V3, d: number): V3 => {
  const q = norm([p[0], (p[1] - 1.115) * 0.85, p[2] + 0.006])
  return [p[0] + q[0] * d, p[1] + q[1] * d, p[2] + q[2] * d]
}
/** des germes de boucles semés sur le crâne */
const GERMES = Array.from({ length: 96 }, (_, i): V3 => {
  const y = 1 - ((i + 0.5) / 96) * 1.55
  const r = sqrt(max(0, 1 - y * y))
  return [sin(i * 2.39996) * r, y, cos(i * 2.39996) * r]
})
function chevelure(m: Maillage, k: Crane, c: Coupe2, poil: Teinte, v: Traits, sousCasque: boolean): void {
  if (c === 'rase' || (sousCasque && c !== 'long')) return
  enFil(m, FIL.POIL_V, () => coiffure(m, k, c, poil, v, sousCasque))
}
function coiffure(m: Maillage, k: Crane, c: Coupe2, poil: Teinte, v: Traits, sousCasque: boolean): void {
  m.os = OS.TETE
  const degarni = v.femme ? 0 : max(0, v.age - 0.55) * 0.05
  const NU = nb(12, 32, 60, 120)
  const NV = nb(5, 12, 20, 40)
  // sous le bronze, la chevelure est tassée
  const tasse = sousCasque ? 0.35 : 1
  const ep = sousCasque ? 0.0062 : c === 'boucles' ? 0.0135 : c === 'chignon' ? 0.0085 : c === 'long' ? 0.011 : 0.0095
  const creux = new Map<number, number>()
  const de = m.n
  nappe(m, NU, NV, (u, w, i, j) => {
    const a = (u * 2 - 1) * PI
    const d = abs(a) * (180 / PI)
    const court = c === 'court' || c === 'boucles'
    // la frange descend en pointes sur le front et les tempes : le premier rang n'a que des brins
    const l = LISIERE(d)[0] - (court ? 0.0075 : 0.0035) + (d < 62 ? degarni * cos((d / 62) * 1.57) : 0) + (court ? 0.0036 * sin(a * 11 + 1.5 * sin(a * 3)) * lisse(0.2, 0, w) : 0)
    const y = mix(l, 1.2, sin((w * PI) / 2) ** 0.92)
    const p = k.sur(a, y)
    let e = ep * lisse(-0.04, 0.2, w)
    let o = 0
    if (c === 'boucles') {
      const q = norm([p[0] / 0.058, (p[1] - 1.12) / 0.08, (p[2] + 0.008) / 0.07])
      let pr = 9
      let g = 0
      GERMES.forEach((h, n) => {
        const t = (h[0] - q[0]) ** 2 + (h[1] - q[1]) ** 2 + (h[2] - q[2]) ** 2
        if (t < pr) { pr = t; g = n }
      })
      const r = sqrt(pr) / 0.23
      const h = GERMES[g]
      const b = Math.atan2(q[1] - h[1], q[0] * h[2] - q[2] * h[0])
      const spire = sin(r * 11 - b)
      o = 0.5 + 0.5 * spire * lisse(1.1, 0.5, r)
      e = ep * lisse(-0.05, 0.18, w) * (0.5 + 0.75 * sqrt(max(0, 1 - min(1, r) ** 2))) + 0.0016 * spire
    } else {
      // des mèches qui partent du sommet, s'enroulent et se chevauchent
      const vrille = c === 'chignon' ? 0 : c === 'long' ? 0.25 : 1.1
      const t = c === 'chignon' ? (p[1] - 1.12) * 170 + abs(a) * 2 : a * (c === 'long' ? 13 : 9) + vrille * w * 5 + 0.6 * sin(a * 5 + w * 4)
      const s1 = sin(t)
      const s2 = sin(t * 2.7 + 1.3 + w * 3)
      o = 0.5 + 0.32 * s1 + 0.18 * s2
      e += tasse * (0.0026 * s1 + 0.0013 * s2) * lisse(0, 0.25, w) * lisse(1.02, 0.8, w) * (c === 'chignon' ? 0.6 : 1.25)
    }
    creux.set(j * 1000 + i, o)
    return gonfler(p, e)
  }, poils({ boucle: true, uv: [c === 'boucles' ? 0.75 : 0.95, 0.25], t: (u, w) => teinter(poil, (0.72 + 0.62 * (creux.get(round(w * NV) * 1000 + round(u * NU)) ?? 0.5)) * (w < 0.06 ? 0.9 : 1)) }, (_, w) => lisse(-0.05, 0.13, w)))
  if (c === 'boucles') {
    // la matière elle-même ondule : les brins serpentent d'un rang à l'autre, sans un sommet de plus
    const f = new Float32Array(m.tampon().buffer)
    for (let i = de; i < m.n; i++) f[i * 8 + 5] += nb(0.006, 0.009, 0.013, 0.014) * sin(f[i * 8 + 1] * 210 + 26 * f[i * 8 + 5])
  }
  if (fin === 0) {
    if (c === 'long') tube(m, [[0, 1.13, -0.07], [0, 1.04, -0.095], [0, 0.92, -0.105]], (u) => 0.05 - 0.02 * u, 7, 3, MAT.UNI, teinter(poil, 0.85), 0.5, [0, 1, 0])
    if (c === 'chignon') m.sphere(0, 1.128, -0.103, 0.03, MAT.UNI, poil, 6)
    return
  }
  /** une mèche qui pend, ondulée, plus fine au bout, où elle se défait */
  const meche = (p: V3[], r: number, g: number, onde = 0.004, plat = 0.62) => {
    const q = p.map((x, i): V3 => [x[0] + onde * sin(i * 2.1 + g) * (i ? 1 : 0), x[1], x[2] + onde * 0.6 * cos(i * 2.1 + g) * (i ? 1 : 0)])
    tube(m, q, (u) => r * (1 - 0.6 * u ** 2.4) * (0.75 + 0.25 * sin(min(1, u * 5) * 1.57)), nb(4, 5, 6, 8), nb(3, 5, 8, 16), MAT.UNI, (u, w) => teinter(poil, 0.8 + 0.36 * abs(sin(u * PI * 2 + w * 7 + g))), plat, [0, 0, 1], (_, w) => [round(255 * lisse(0.62, 1.05, w))], [r * 8, 0.12])
  }
  if (c === 'boucles') {
    // les boucles du bord, en virgule, collées aux tempes et à la nuque
    const n = nb(0, 11, 18, 30)
    for (let i = 0; i < n; i++) {
      const a = PI * (0.33 + (1.34 * (i + 0.5)) / n)
      const p = gonfler(k.peau(a, LISIERE(abs(((a + PI) % TAU) - PI) * (180 / PI))[0] + 0.004), 0.0065)
      const s = i % 2 ? 1 : -1
      const [tx, tz] = [cos(a), -sin(a)]
      const r = 0.0062 + 0.0022 * hasard(i)
      tube(m, [0, 1, 2, 3, 4].map((j): V3 => { const q = j * 1.15 - 0.6; return [p[0] + tx * s * r * sin(q) + sin(a) * 0.0012 * j, p[1] - 0.004 - r * (1 - cos(q)) * 0.8, p[2] + tz * s * r * sin(q) + cos(a) * 0.0012 * j] }), (u) => 0.0054 * (1 - 0.45 * u), nb(4, 4, 5, 6), nb(4, 4, 8, 16), MAT.UNI, (u) => teinter(poil, 0.85 + 0.3 * hasard(i) + 0.18 * sin(u * TAU)), 0.8, [sin(a), 0, cos(a)], undefined, [0.05, 0.05])
    }
  }
  if (c === 'long') {
    // la masse du dos, peignée en longues mèches qui se chevauchent et finissent en pointes ; quelques-unes s'en détachent
    m.os = OS.TRONC
    const brin = (q: number, w: number) => {
      const t = q * 15 + 1.1 * sin(q * 6 + 2) + 0.5 * sin(w * 5 + q * 4)
      return [abs(sin(t)), sin(t * 3.1 + w * 6), floor(t / PI)]
    }
    nappe(m, nb(6, 26, 46, 96), nb(4, 10, 16, 30), (u, w) => {
      const q = u * 2 - 1
      const a = PI + q * 1.72
      const [r, fil, n] = brin(q, w)
      const p = gonfler(k.peau(a, 1.132), 0.004)
      const x = sin(a)
      const c = chute([p[0], p[1], p[2], p[0] * 1.07, 1.075, p[2] * 1.06 - 0.004, x * 0.064, 1.022, -0.074 + 0.046 * q * q, x * 0.083, 0.968, -0.096 + 0.052 * q * q, x * 0.08, 0.905 - 0.022 * r + 0.018 * hasard(n) + 0.034 * q * q, -0.105 + 0.042 * q * q], w)
      const e = lisse(0, 0.12, w) * lisse(1.04, 0.86, w) * (0.0085 * sqrt(r) + 0.0016 * fil + 0.006) + 0.004 * sin(w * 9 + n) * w
      return [c[0] + sin(a) * e, c[1], c[2] + cos(a) * e]
    }, poils({ envers: true, uv: [0.8, 0.3], t: (u, w) => { const [r, fil] = brin(u * 2 - 1, w); return teinter(poil, (0.6 + 0.6 * sqrt(r) + 0.12 * fil) * (1 + 0.12 * cloche(w - 0.35, 0.14))) } }, (_, w) => lisse(1.06, 0.84, w)))
    for (let i = 0; i < nb(0, 0, 3, 7); i++) {
      const a = PI + (hasard(i * 7) * 2 - 1) * 1.4
      const x = sin(a)
      const p = gonfler(k.peau(a, 1.12), 0.012)
      meche([p, [p[0] * 1.1, 1.07, p[2] * 1.08], [x * 0.073, 1.02, -0.086 + 0.04 * x * x], [x * 0.095, 0.965, -0.108 + 0.045 * x * x], [x * 0.09, 0.89 + 0.02 * hasard(i), -0.112 + 0.04 * x * x]], 0.0065, i * 1.7, 0.003)
    }
    // devant l'oreille, une mèche large passe l'épaule et s'arrête sur la clavicule
    if (!sousCasque) for (const s of [-1, 1]) for (let i = 0; i < nb(0, 1, 2, 3); i++) meche([gonfler(k.peau(s * (1.3 + i * 0.12), 1.142), 0.005), [s * (0.0635 + i * 0.002), 1.095, 0.004 - i * 0.012], [s * (0.0655 + i * 0.004), 1.045, 0.004 - i * 0.012], [s * (0.074 - i * 0.008), 0.995, 0.03 - i * 0.01], [s * (0.07 - i * 0.01), 0.952 + i * 0.012, 0.07 - i * 0.006]], 0.0145, i + s * 2, 0.0025, 0.5)
    m.os = OS.TETE
  }
  if (c === 'chignon') {
    // la torsade roulée derrière la tête, tenue d'un ruban
    const K: V3 = [0, 1.133, -0.101]
    for (let i = 0; i < 2; i++) tube(m, Array.from({ length: 13 }, (_, j): V3 => {
      const a = (j / 12) * TAU * 1.3 + i * PI
      const r = 0.0215 * (1 - 0.055 * j)
      return [K[0] + cos(a) * r, K[1] + sin(a) * r, K[2] - 0.0012 * j - 0.004]
    }), () => 0.0125, nb(5, 6, 8, 12), nb(8, 12, 18, 34), MAT.UNI, (u, w) => teinter(poil, 0.78 + 0.42 * abs(sin(u * PI * 3 + w * 24))), 1, [0, 1, 0], undefined, [0.09, 0.2])
    m.sphere(K[0], K[1], K[2] - 0.008, 0.014, MAT.UNI, teinter(poil, 0.8), nb(5, 6, 8, 12))
  }
}

/** où la barbe s'arrête sur la joue, du menton à la tempe */
const JOUE = courbe([[0, 1.0572], [12, 1.0577], [18, 1.0625], [24, 1.0735], [38, 1.0855], [54, 1.0965], [70, 1.114], [84, 1.128]])
/** ce que la barbe couvre de peau : la joue sous sa lisière, et la lèvre du haut */
const fourrure = (a: number, y: number): number => {
  const d = a * (180 / PI)
  return max(lisse(-0.004, 0.005, JOUE(d)[0] - y) * lisse(96, 80, d), cloche(y - 1.0762 + 0.00026 * d, 0.0042) * lisse(27, 18, d))
}
function pilosite(m: Maillage, k: Crane, b: Allure['barbe'], poil: Teinte, age: number): void {
  if (b === 'aucune') return
  enFil(m, FIL.POIL_V, () => barbe(m, k, b === 'longue', poil, age))
}
function barbe(m: Maillage, k: Crane, longue: boolean, poil: Teinte, age: number): void {
  m.os = OS.TETE
  const ecume = longue ? 0.0092 : 0.0062
  const strie = (a: number, y: number) => 0.5 + 0.32 * sin(a * 31 + y * 160 + 2 * sin(y * 210)) + 0.18 * sin(a * 67 - y * 240)
  // la lisière mord sur la joue de quelques brins : c'est le shader qui la défait
  nappe(m, nb(8, 20, 30, 60), nb(4, 8, 11, 20), (u, w) => {
    const a = (u * 2 - 1) * 1.47
    const d = abs(a) * (180 / PI)
    const h = JOUE(d)[0] + 0.0012 + 0.0042 * lisse(16, 34, d)
    const w2 = w / 0.8
    if (w2 > 1) {
      // sous la mâchoire, la barbe rejoint la gorge
      const p = k.peau(a, MENTON)
      const q = (w2 - 1) / 0.25
      return [p[0] * (1 - 0.42 * q), p[1] - 0.004 * sin(min(1, q * 2) * PI) + 0.012 * q, p[2] * (1 - 0.42 * q)]
    }
    const y = mix(h, MENTON + remonte(a, MENTON), w2)
    return gonfler(k.sur(a, y), ecume * lisse(-0.06, 0.4, w2) * lisse(1.55, 1.15, abs(a)) * (0.8 + 0.4 * strie(a, y)))
  }, poils({ uv: [0.48, 0.13], envers: true, t: (_, w, p) => teinter(poil, (0.82 + 0.42 * strie(Math.atan2(p[0], p[2]), p[1])) * (w > 0.78 ? 0.72 : 1)) }, (u, w) => lisse(-0.06, 0.2, w) * lisse(1.1, 0.86, w) * lisse(1.02, 0.86, abs(u * 2 - 1))))
  for (const s of [-1, 1])
    nappe(m, nb(2, 7, 10, 20), 4, (u, w) => {
      const x = -0.0012 + 0.0252 * u
      const y = 1.0762 - 0.0008 * u - 0.0096 * u ** 2.2 + (w * 2 - 1) * 0.005 * (1 - 0.35 * u)
      return [s * x, y, k.masque(x, y) + k.traits(x, y) + 0.0004 + (0.0034 + (longue ? 0.0014 : 0)) * sin(w * PI) * (1 - 0.35 * u) + 0.0004 * sin(u * 45 + w * 5)]
    }, poils({ envers: s < 0, uv: [0.07, 0.03], t: (u, w) => teinter(poil, 0.86 + 0.3 * abs(sin(u * 26 + w * 4))) }, (u, w) => [0.12, 0.8, 1, 0.95, 0.3][round((1 - w) * 4)] * lisse(1.12, 0.8, u)))
  if (!longue) return
  // la masse descend du menton en une seule bêche, aux mèches ondulées qui finissent en pointes ; quelques-unes la débordent
  const meches = (c: number, w: number) => {
    const t = c * 8.5 + 0.55 * sin(w * 6 + c * 5 + age * 9)
    return [abs(sin(t)), floor(t / PI)]
  }
  nappe(m, nb(6, 18, 28, 48), nb(3, 8, 13, 24), (u, w) => {
    const c = u * 2 - 1
    const a = c * 1.2
    const [r, n] = meches(c, w)
    const p = gonfler(k.peau(a, MENTON + 0.012), ecume * 0.8)
    const y = mix(p[1], 0.958 + 0.036 * c * c + 0.01 * hasard(n + 3 + age * 7) + 0.008 * (1 - r), w)
    const e = (0.0052 * sqrt(r) + 0.001) * lisse(0, 0.25, w)
    const x = p[0] * (1 - 0.46 * w ** 1.4) + sin(a) * e
    return [x, y, mix(p[2], 0.066 - 0.036 * c * c, w ** 0.85) + 0.0085 * sin(w * PI) * (1 - c * c) + cos(a) * e]
  }, poils({ envers: true, uv: [0.3, 0.2], t: (u, w) => teinter(poil, (0.62 + 0.62 * sqrt(meches(u * 2 - 1, w)[0])) * (1 - 0.12 * w)) }, (_, w) => lisse(1.06, 0.72, w)))
  for (let i = 0; i < nb(0, 4, 6, 9); i++) {
    const u = nb(0, 4, 6, 9) > 1 ? (i / (nb(0, 4, 6, 9) - 1)) * 2 - 1 : 0
    const p = gonfler(k.peau(u * 0.72, MENTON + 0.006), ecume)
    const y = 0.974 + abs(u) * 0.018 + 0.012 * hasard(i + age)
    tube(m, [p, [p[0] * 0.96, mix(p[1], y, 0.35), mix(p[2], 0.074, 0.5) + 0.005], [p[0] * 0.8 + 0.004 * sin(i * 2), mix(p[1], y, 0.7), 0.077 - abs(u) * 0.014], [p[0] * 0.56 - 0.003 * sin(i * 2), y, 0.073 - abs(u) * 0.014]], (w) => 0.0098 * (1 - 0.55 * w ** 1.6), nb(4, 5, 6, 9), nb(3, 5, 9, 18), MAT.UNI, (w, h) => teinter(poil, 0.78 + 0.44 * abs(sin(w * TAU + h * 9 + i))), 0.62, [0, 0, 1], (_, w) => [round(255 * lisse(0.55, 1.05, w))], [0.08, 0.12])
  }
}

// ── Parures ─────────────────────────────────────────────────────────────────
/** l'anneau où se pose ce qui ceint la tête */
const ceint = (k: Crane, a: number, y: number, d: number): V3 => gonfler(k.peau(a, y), d)
function laurier(m: Maillage, k: Crane, e: number): void {
  m.os = OS.TETE
  const y = (a: number) => 1.156 + 0.013 * cos(a)
  tube(m, Array.from({ length: 25 }, (_, i) => ceint(k, (i / 24) * TAU, y((i / 24) * TAU), e)), () => 0.0016, 4, nb(12, 24, 48, 90), MAT.BRONZE, C.or)
  const n = nb(8, 12, 16, 22)
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++)
      for (const r of fin === 0 ? [0] : [-1, 1]) {
        // deux feuilles par nœud, l'une au-dessus, l'autre dessous, pointées vers le front
        const a = s * (0.16 + ((i + (r > 0 ? 0 : 0.5)) / n) * 2.75)
        const p = ceint(k, a, y(a), e + 0.001)
        const q = ceint(k, a - s * 0.27, y(a) + r * 0.0125 + 0.002, e + 0.0065)
        const d = sub(q, p)
        const h = norm(cross(d, norm([p[0], 0, p[2] + 0.006])))
        nappe(m, 2, nb(2, 3, 4, 7), (u, w) => {
          const l = 0.0044 * sin(PI * min(1, w * 1.02) ** 0.8) * (u * 2 - 1)
          const b = 0.0022 * sin(w * PI) - 0.0009 * (1 - abs(u * 2 - 1))
          const o = norm([p[0], 0, p[2] + 0.006])
          return [0, 1, 2].map((x) => p[x] + d[x] * w + h[x] * l + o[x] * b) as V3
        }, { mat: MAT.BRONZE, t: teinter(C.or, 0.85 + 0.25 * hasard(i * 3 + r)) })
      }
}
function bandeau(m: Maillage, k: Crane, e: number, t: Teinte, mat: number): void {
  m.os = OS.TETE
  nappe(m, nb(12, 24, 40, 72), 4, (u, w) => {
    const a = u * TAU
    return ceint(k, a, 1.157 + 0.011 * cos(a) + (w * 2 - 1) * 0.0068, e + 0.0022 * sin(w * PI) ** 0.5)
  }, { mat, boucle: true, t: (_, w) => teinter(t, abs(w - 0.5) > 0.4 ? 0.7 : 1) })
  if (fin === 0) return
  // le nœud, et ses deux pans qui tombent sur la nuque
  const p = ceint(k, PI, 1.146, e + 0.002)
  m.sphere(p[0], p[1], p[2] - 0.002, 0.0065, mat, t, nb(4, 5, 7, 10))
  for (const s of [-1, 1]) tube(m, [p, [s * 0.008, 1.12, p[2] - 0.008], [s * 0.011, 1.085, p[2] - 0.002], [s * 0.017, 1.05, p[2] - 0.004]], (u) => 0.0055 + 0.0025 * u, nb(4, 4, 6, 8), nb(3, 5, 7, 14), mat, teinter(t, 0.9), 0.25, [1, 0, 0])
}
export interface Heaume {
  mat?: number
  t?: Teinte
  /** la crinière : null pour un casque nu ; TEINTE prend la couleur du camp */
  crin?: { mat: number; t: Teinte; haut?: number } | null
  /** le casque fermé, à nasal et longues paragnathides */
  ferme?: boolean
  /** le corinthien : une face de bronze où ne s'ouvrent que les yeux et une fente */
  corinthien?: boolean
}
/** un casque de bronze martelé, au tour de la tête ; à poser sur un crâne sans cheveux ou à cheveux longs */
export function casque(m: Maillage, h: Heaume = {}, v: Traits = TRAITS): void {
  const { mat = MAT.BRONZE, t = C.bronze, crin = { mat: MAT.UNI, t: C.rouge }, ferme = true, corinthien = false } = h
  const k = crane(v)
  const os = m.os
  m.os = OS.TETE
  const bord = courbe([[0, 1.146], [18, 1.142], [40, 1.139], [75, 1.13], [100, 1.118], [130, 1.09], [180, 1.062]])
  nappe(m, nb(12, 26, 44, 80), nb(5, 9, 15, 26), (u, w) => {
    const a = (u * 2 - 1) * PI
    const y0 = bord(abs(a) * (180 / PI))[0]
    const y = mix(y0, 1.2, sin((w * PI) / 2))
    const p = k.sur(a, y)
    // la carène court du front à la nuque ; le bord s'évase en couvre-nuque
    const evase = 0.011 * (1 - w) ** 5 * lisse(1.6, 2.8, abs(a))
    return gonfler(p, 0.0125 + 0.0025 * (w < 0.07 ? 1 : 0) + evase + 0.004 * cloche(p[0], 0.009) * w)
  }, { mat, boucle: true, t: (_, w) => teinter(t, w < 0.07 ? 1.18 : 0.97) })
  if (corinthien) {
    // du front au menton, le bord de l'ouverture : l'amande de l'œil, puis la fente
    const fente = courbe([[1.024, 0.24], [1.05, 0.16], [1.082, 0.17], [1.096, 0.3], [1.108, 0.74], [1.122, 0.8], [1.133, 0.6], [1.141, 0.14], [1.15, 0.05]])
    for (const s of [-1, 1])
      nappe(m, nb(2, 5, 8, 14), nb(5, 10, 16, 28), (u, w) => {
        const y = mix(1.148, 1.026 + 0.034 * lisse(0.1, 1, u), w)
        const a = s * mix(fente(y)[0], 1.55, u)
        const p = k.peau(a, y)
        const q = k.masque(p[0], p[1])
        return gonfler([p[0], p[1], p[2] > 0 ? max(p[2], q - 0.002) : p[2]], 0.0122 + 0.0025 * sin(u * PI) + 0.006 * lisse(0.7, 1, w) * (1 - u))
      }, { mat, envers: s > 0, t: (u, w) => teinter(t, u < 0.05 || w > 0.95 ? 1.2 : 0.95) })
  } else
  // les paragnathides épousent la joue
  for (const s of [-1, 1])
    nappe(m, nb(2, 5, 8, 14), nb(3, 5, 8, 14), (u, w) => {
      const a = s * mix(ferme ? 0.62 : 0.85, 1.5, u)
      const y = mix(1.142, (ferme ? 1.045 : 1.06) + 0.03 * lisse(0.25, 1, u), w)
      const p = k.peau(a, y)
      const q = k.masque(p[0], p[1])
      return gonfler([p[0], p[1], p[2] > 0 ? max(p[2], q - 0.002) : p[2]], 0.0105 + 0.002 * sin(u * PI) - 0.002 * w)
    }, { mat, envers: s > 0, t: (u, w) => teinter(t, u < 0.08 || w > 0.93 ? 1.18 : 0.94) })
  if (ferme) tube(m, [[0, 1.152, 0.074], [0, 1.125, 0.0785], [0, 1.1, 0.0855]], (u) => 0.0058 - 0.0008 * u, nb(4, 5, 6, 8), nb(2, 3, 5, 10), mat, teinter(t, 1.08), 0.5, [1, 0, 0])
  if (crin) {
    const H = crin.haut ?? 0.062
    const n = nb(7, 14, 24, 44)
    const dos = (u: number): [number, number] => {
      const a = mix(1.15, -2.05, u)
      return [1.118 + cos(a) * 0.1, -0.012 + sin(a) * 0.097]
    }
    // le porte-cimier, puis la brosse de crin, peignée en éventail, qui retombe en queue
    tube(m, Array.from({ length: 9 }, (_, i): V3 => [0, ...dos(i / 8)]), () => 0.0062, nb(4, 5, 6, 8), nb(6, 10, 16, 30), mat, teinter(t, 1.1))
    nappe(m, nb(4, 6, 8, 10), n, (u, w) => {
      const a = mix(1.15, -2.05, w)
      const [y, z] = dos(w)
      const b = u * TAU
      const r = H * (0.72 + 0.5 * sin(min(1, w * 1.25) * PI) ** 0.7) * (w < 0.06 ? w / 0.06 : 1) * (1 + 0.05 * sin(w * 90))
      const h = 0.5 - 0.5 * cos(b)
      const e = 0.0105 * sin(b) * (0.72 + 0.5 * h)
      const queue = lisse(0.72, 1, w)
      return [e, y + cos(a - 0.12) * r * h - queue * 0.055, z + sin(a - 0.12) * r * h * (1 - 0.35 * queue)]
    }, { mat: crin.mat, boucle: true, t: (u, w) => teinter(crin.t, 0.62 + 0.3 * abs(sin(w * n * 0.9)) + 0.18 * (0.5 - 0.5 * cos(u * TAU))) })
  }
  m.os = os
}

// ── Le corps ────────────────────────────────────────────────────────────────
interface Chair {
  femme: boolean
  /** embonpoint et muscle : 1 pour un homme fait */
  K: number
  age: number
}
/** les coupes du buste, du bassin à la gorge ; l'étoffe s'y mesure aussi */
function buste(c: Chair): Coupe[] {
  const f = c.femme
  const K = c.K
  const g = 1 + (K - 1) * 0.6 + (c.age > 0.7 ? 0.05 : 0)
  return [
    [0.56, 0, 0, (f ? 0.127 : 0.12) * g, 0.076 * g, 0.09 * g],
    [0.62, 0, 0, (f ? 0.13 : 0.12) * g, 0.077 * g, 0.088 * g],
    [0.67, 0, 0, (f ? 0.112 : 0.112) * g, 0.075 * g, 0.075 * g],
    [0.71, 0, 0, (f ? 0.093 : 0.104) * g, 0.071 * g, 0.066 * g],
    [0.76, 0, 0, (f ? 0.095 : 0.108) * K, 0.073 * K, 0.066 * K],
    [0.82, 0, 0, (f ? 0.104 : 0.119) * K, 0.079 * K, 0.073 * K],
    [0.87, 0, 0, (f ? 0.11 : 0.127) * K, 0.081 * K, 0.079 * K],
    [0.91, 0, -0.002, (f ? 0.113 : 0.129) * K, 0.074 * K, 0.08 * K],
    [0.94, 0, -0.004, (f ? 0.11 : 0.125) * K, 0.062 * K, 0.075 * K],
    [0.962, 0, -0.007, (f ? 0.092 : 0.11) * K, 0.05, 0.066],
    [0.98, 0, -0.011, (f ? 0.068 : 0.084) * sqrt(K), 0.043, 0.056],
    [1.0, 0, -0.011, (f ? 0.043 : 0.062) * sqrt(K), 0.038, 0.049],
    [1.025, 0, -0.009, (f ? 0.036 : 0.048) * sqrt(K), 0.036, 0.044],
    [1.055, 0, -0.005, (f ? 0.036 : 0.0445) * sqrt(K), 0.036, 0.044],
    [1.085, 0, -0.004, (f ? 0.034 : 0.042) * sqrt(K), 0.03, 0.045],
  ]
}
/** pectoraux, sternum, dos : ce que la peau et la cuirasse montrent */
const galbeBuste = (c: Chair, k = 1) => (a: number, y: number): number => {
  const x = sin(a) * 0.12
  const s = abs(x)
  if (cos(a) > 0) {
    if (c.femme) return 0.028 * cloche(s - 0.046, 0.03) * cloche(y - 0.866, 0.03)
    return k * (0.0085 * cloche(s - 0.05, 0.036) * cloche(y - 0.89, 0.026) - 0.004 * cloche(s, 0.008) * lisse(0.72, 0.8, y) * lisse(0.95, 0.9, y) + (k > 1 ? 0.0034 * cloche(s - 0.024, 0.017) * (cloche(y - 0.826, 0.016) + cloche(y - 0.786, 0.016) + cloche(y - 0.745, 0.018)) : 0.002 * cloche(s - 0.025, 0.02) * cloche(y - 0.8, 0.05))) + 0.003 * cloche(y - 0.958 + s * 0.05, 0.006) * lisse(0.01, 0.03, s)
  }
  return k * (0.005 * cloche(s - 0.055, 0.035) * cloche(y - 0.91, 0.04) - 0.005 * cloche(s, 0.012) * lisse(0.7, 0.78, y) * lisse(0.98, 0.92, y))
}
/** le cou : le muscle qui va de derrière l'oreille au creux de la gorge, la pomme d'Adam, la nuque qui s'évase dans les épaules */
const cou = (c: Chair): Relief => (a0, y) => {
  if (y < 0.955) return 0
  const a = abs(ecartA(a0, 0))
  const N = c.femme ? 0.6 : c.K < 0.9 ? 0.4 : 1
  const h = borne((y - 0.98) / 0.085, 0, 1)
  return N * (0.0034 * cloche(a - mix(0.3, 1.6, h), 0.27) * lisse(0.97, 0.988, y) - 0.0016 * lisse(mix(0.3, 1.6, h), 0, a) * lisse(0.985, 1.0, y) + 0.003 * cloche(a - 2.3, 0.5) * cloche(y - 1.0, 0.02))
    - 0.0052 * cloche(a, 0.24) * cloche(y - 0.979, 0.009) - 0.002 * cloche(a - 0.75, 0.3) * cloche(y - 0.972, 0.008) + (c.femme || c.K < 0.9 ? 0 : 0.0038 * cloche(a, 0.17) * cloche(y - 1.026, 0.0085))
}
/** l'écart d'un angle à un autre, au plus court */
const ecartA = (a: number, b: number): number => a - b - TAU * round((a - b) / TAU)
type Relief = (a: number, y: number) => number
/** la chair d'un membre : hâlée, plus claire en dedans, sombre dans le sillon de deux muscles et vive sur leur dos */
function carnation(peau: Teinte, relief: Relief, dehors: number, vif: number): (a: number, y: number) => Teinte {
  const hale: Teinte = [peau[0] * 0.93, peau[1] * 0.87, peau[2] * 0.82]
  const [da, dy] = [nb(0.7, 0.5, 0.36, 0.22), nb(0.03, 0.016, 0.012, 0.008)]
  return (a, y) => {
    const g = relief(a, y) - 0.25 * (relief(a - da, y) + relief(a + da, y) + relief(a, y - dy) + relief(a, y + dy))
    return teinter(mel(peau, hale, 0.5 + 0.5 * sin(a) * dehors), 1 + borne(g * vif, -0.34, 0.13))
  }
}
/** ce qu'un corps montre de ses muscles : peu chez une femme ou un enfant, beaucoup chez un homme fort */
const nerf = (c: Chair): number => (c.femme ? 0.45 : c.K < 0.9 ? 0.45 : borne(1.3 + (c.K - 1) * 3, 0.9, 1.8)) * (c.age > 0.7 ? 0.7 : 1)
/** `couvert` : jusqu'où monte la peau de chaque bras, sous la manche */
function bras(m: Maillage, c: Chair, peau: Teinte, couvert: (s: number) => number = () => 1): void {
  const K = (c.femme ? 0.84 : 1) * (0.55 + 0.45 * c.K) * (c.age > 0.7 ? 0.9 : 1)
  const d = c.femme ? -0.006 : 0.004 * (c.K - 1) * 10 * 0.4
  const N = nerf(c)
  for (const s of [-1, 1]) {
    m.os = s > 0 ? OS.HUMERUS_D : OS.HUMERUS_G
    const l = (y: number, cx: number, cz: number, a: number, av: number, ar: number): Coupe => [y, s * (cx + d * lisse(0.6, 0.9, y)), cz, a * K, av * K, ar * K]
    /** le deltoïde et sa pointe, le biceps, le triceps, le sillon entre eux ; l'olécrane ; au-dessous, le long supinateur et les fléchisseurs */
    const relief: Relief = (a, y) => {
      const [f, o] = [cos(a), sin(a) * s]
      return N * (0.0042 * max(0, o + 0.25) * cloche(y - 0.907, 0.034) - 0.003 * max(0, o + 0.3) * cloche(y - 0.861 + 0.012 * f, 0.009)
        + 0.0052 * max(0, f) ** 1.6 * cloche(y - 0.814, 0.03) + 0.0042 * max(0, -f) ** 1.4 * cloche(y - 0.838, 0.034) - 0.0018 * max(0, -f) ** 2 * cloche(y - 0.775, 0.016)
        - 0.0027 * cloche(f, 0.34) * lisse(0.752, 0.785, y) * lisse(0.88, 0.85, y)
        + 0.0046 * cloche(ecartA(a, s * 0.95), 0.62) * cloche(y - 0.698, 0.028) + 0.0034 * cloche(ecartA(a, -s * 1.3), 0.7) * cloche(y - 0.684, 0.03) - 0.0022 * cloche(ecartA(a, -s * 0.1), 0.3) * cloche(y - 0.694, 0.028))
        + 0.0034 * cloche(ecartA(a, PI), 0.5) * cloche(y - 0.737, 0.011) - 0.0018 * max(0, f) ** 3 * cloche(y - 0.737, 0.012) + 0.0018 * cloche(ecartA(a, s * 2.3), 0.5) * cloche(y - 0.578, 0.007)
    }
    const teint = carnation(peau, relief, s, 92)
    const rouge: Teinte = [peau[0] * 0.98, peau[1] * 0.8, peau[2] * 0.76]
    enFil(m, FIL.CHAIR, () => colonne(m, [
      l(0.538, 0.2115, 0.0715, 0.0125, 0.021, 0.02),
      l(0.562, 0.2055, 0.0585, 0.0142, 0.0178, 0.0172),
      l(0.585, 0.201, 0.05, 0.0165, 0.0178, 0.0172),
      l(0.625, 0.1925, 0.033, 0.023, 0.024, 0.0225),
      l(0.665, 0.185, 0.0165, 0.0282, 0.0288, 0.0268),
      l(0.7, 0.178, 0.0025, 0.0286, 0.0282, 0.0278),
      l(0.732, 0.172, -0.01, 0.026, 0.0255, 0.0275),
      l(0.765, 0.166, -0.01, 0.027, 0.0292, 0.0302),
      l(0.81, 0.158, -0.009, 0.0322, 0.0355, 0.0345),
      l(0.85, 0.15, -0.009, 0.0345, 0.0368, 0.0365),
      l(0.89, 0.142, -0.009, 0.0392, 0.041, 0.0405),
      l(0.925, 0.135, -0.008, 0.0415, 0.043, 0.043),
      l(0.952, 0.128, -0.008, 0.0375, 0.038, 0.038),
      l(0.97, 0.121, -0.008, 0.024, 0.025, 0.025),
      l(0.977, 0.118, -0.008, 0.002, 0.002, 0.002),
    ].filter((q) => q[0] <= couvert(s)), nb(6, 12, 15, 26), nb(7, 16, 22, 40), chair({ uv: [0.2, 0.45], t: (u, _, p) => {
      const a = u * TAU
      const y = p[1]
      return mel(teinter(teint(a, y), 1 - 0.2 * lisse(0.88, 0.93, y) * (sin(a) * s < -0.2 ? 1 : 0)), rouge, 0.5 * cloche(y - 0.735, 0.014) * max(0, -cos(a)) + 0.3 * lisse(0.6, 0.55, y))
    } }), relief))
    main(m, s, K, peau)
  }
}
function marquer(m: Maillage, u: number, f: () => void): void {
  const de = m.n
  f()
  const b = new Float32Array(m.tampon().buffer)
  for (let i = de; i < m.n; i++) b[i * (PAS / 4) + 5] += u
}
/** la main, à demi fermée sur ce qu'elle tient : quatre doigts, le pouce par-dessus */
export function main(m: Maillage, s: number, K: number, peau: Teinte): void {
  enFil(m, FIL.CHAIR, () => poing(m, s, K, peau))
}
function poing(m: Maillage, s: number, K: number, peau: Teinte): void {
  const k = 0.35 + 0.65 * K
  const [X, Y, Z] = SQUELETTE.main
  const q = (x: number, y: number, z: number): V3 => [s * (X + x), Y + y, Z + z]
  // la paume, plate, du poignet aux jointures
  colonne(m, [
    [Y - 0.024, s * (X + 0.0215), Z + 0.006, 0.0035, 0.026 * k, 0.026 * k],
    [Y - 0.016, s * (X + 0.021), Z + 0.005, 0.0098, 0.032 * k, 0.031 * k],
    [Y + 0.002, s * (X + 0.0165), Z, 0.0115, 0.0325 * k, 0.03 * k],
    [Y + 0.022, s * (X + 0.008), Z - 0.009, 0.0125, 0.028 * k, 0.026 * k],
    [Y + 0.046, s * (X - 0.0065), Z - 0.0265, 0.0145 * k, 0.0185 * k, 0.018 * k],
  ], nb(5, 8, 12, 20), nb(3, 5, 7, 12), chair({ uv: [0.12, 0.1], t: (u, w) => teinter(mel(peau, [peau[0] * 0.93, peau[1] * 0.82, peau[2] * 0.76], 0.5 * (1 - 0.5 * w * w)), sin(u * TAU) * s > 0.2 ? 1 - 0.07 * sin(u * TAU * 4) * (1 - w) : mix(0.94, 1, w * w)) }))
  // les doigts et le pouce se reconnaissent à leur matière : le shader les détend quand la main est vide
  const rouge: Teinte = [peau[0] * 0.98, peau[1] * 0.77, peau[2] * 0.72]
  const ongle: Teinte = [min(255, peau[0] * 1.08), peau[1] * 1.0, peau[2] * 1.02]
  // la jointure est rougie et plissée, l'ongle plus clair ; un doigt laisse un peu passer le soleil
  const doigt = (p: V3[], r: number, marque = 8) => marquer(m, marque, () => tube(m, p, (u) => r * (0.6 + 0.4 * min(1, u * 4) - 0.1 * u - 0.22 * u ** 6 + 0.05 * cos(u * 14)), nb(4, 5, 6, 10), nb(2, 4, 6, 14), MAT.UNI, (_, w) => (w > 0.8 ? ongle : teinter(mel(peau, rouge, (0.3 + 0.3 * cos(w * 14)) * min(1, 0.2 + w * 4)), 0.95 - 0.07 * cos(w * 14) * min(1, w * 4))), 1, [0, 0, 1], () => [70]))
  if (fin === 0) return doigt([q(0.021, -0.014, 0.004), q(0.004, -0.032, 0.004), q(-0.014, -0.012, 0.004)], 0.012)
  const G = 0.0178
  for (let i = 0; i < 4; i++) {
    const z = 0.0265 - i * 0.0162
    const l = [0.92, 1, 0.96, 0.8][i]
    const r = [0.0079, 0.0082, 0.0078, 0.0068][i] * k
    const g = G * (i === 3 ? 0.92 : 1)
    // l'arc des phalanges autour du manche
    doigt([24, -26, -84, -140, -150 - 50 * l].map((d): V3 => {
      const a = (d * PI) / 180
      return q(cos(a) * g, sin(a) * g * 1.06 - 0.001, z * k + 0.002)
    }), r)
  }
  doigt([q(0.006, 0.026, 0.01), q(0.004, 0.02, 0.029), q(-0.006, 0.006, 0.0385), q(-0.011, -0.013, 0.0385)], 0.0092 * k, 16)
}
function jambes(m: Maillage, c: Chair, peau: Teinte, haut: number, jambiere: { mat: number; t: Teinte } | null): void {
  const K = (c.femme ? 0.95 : 1) * (0.6 + 0.4 * c.K) * (c.age > 0.7 ? 0.93 : 1)
  const N = nerf(c)
  for (const s of [-1, 1]) {
    const l = (y: number, cx: number, cz: number, a: number, av: number, ar: number, e = 0): Coupe => [y, s * cx, cz, a * K + e, av * K + e, ar * K + e]
    const coupes = (e = 0): Coupe[] => [
      l(0.036, 0.0695, -0.004, 0.022, 0.026, 0.028, e),
      l(0.062, 0.0695, -0.003, 0.0245, 0.0245, 0.0265, e),
      l(0.09, 0.0695, -0.004, 0.0205, 0.0215, 0.0235, e),
      l(0.14, 0.0705, -0.005, 0.0265, 0.0255, 0.031, e),
      l(0.2, 0.072, -0.005, 0.0362, 0.0295, 0.0415, e),
      l(0.245, 0.0725, -0.004, 0.038, 0.0315, 0.0435, e),
      l(0.295, 0.0715, -0.001, 0.0338, 0.0345, 0.0375, e),
      l(0.335, 0.0705, 0.002, 0.0355, 0.039, 0.0345, e),
      l(0.375, 0.0695, 0.002, 0.039, 0.0405, 0.0395, e),
      l(0.44, 0.0685, 0.001, 0.0465, 0.0475, 0.0465, e),
      l(0.52, 0.068, 0, 0.0545, 0.0565, 0.056, e),
      l(0.6, 0.066, 0, 0.0585, 0.063, 0.07, e),
    ]
    m.os = s > 0 ? OS.CUISSE_D : OS.CUISSE_G
    /** la rotule et ses creux, la crête du tibia, la malléole ; les deux ventres du mollet, le dedans plus bas que le dehors ; au-dessus du genou, le vaste interne en goutte */
    const relief: Relief = (a, y) => {
      const [f, o] = [cos(a), sin(a) * s]
      return 0.0054 * max(0, f) ** 4 * cloche(y - 0.341, 0.0135) - 0.0036 * cloche(abs(o) - 0.75, 0.2) * max(0, f) * cloche(y - 0.338, 0.02) - 0.0016 * max(0, f) ** 3 * cloche(y - 0.314, 0.008) + 0.0045 * abs(o) ** 6 * cloche(y - 0.062, 0.009) + 0.0024 * max(0, f) ** 8 * lisse(0.1, 0.14, y) * lisse(0.31, 0.27, y)
        + N * (0.005 * cloche(ecartA(a, PI + s * 0.62), 0.55) * cloche(y - 0.232, 0.034) + 0.0034 * cloche(ecartA(a, PI - s * 0.68), 0.5) * cloche(y - 0.25, 0.03) - 0.0026 * cloche(ecartA(a, PI), 0.24) * cloche(y - 0.235, 0.034) - 0.0022 * max(0, -f) * cloche(y - 0.168, 0.014) + 0.0016 * cloche(ecartA(a, PI), 0.4) * cloche(y - 0.105, 0.03)
          - 0.0018 * cloche(ecartA(a, s * 1.35), 0.26) * cloche(y - 0.22, 0.05) - 0.0034 * max(0, -f) ** 3 * cloche(y - 0.336, 0.02)
          + 0.005 * cloche(ecartA(a, -s * 0.72), 0.42) * cloche(y - 0.386, 0.022) + 0.003 * cloche(ecartA(a, s * 0.95), 0.5) * cloche(y - 0.43, 0.034) - 0.002 * cloche(ecartA(a, -s * 1.5), 0.3) * cloche(y - 0.42, 0.04))
    }
    const teint = carnation(peau, relief, s, 88)
    const rouge: Teinte = [peau[0] * 0.97, peau[1] * 0.78, peau[2] * 0.74]
    const n = coupes().findIndex((q) => q[0] >= haut)
    enFil(m, FIL.CHAIR, () => colonne(m, coupes().slice(0, n < 0 ? 99 : max(6, n + 1)), nb(6, 12, 15, 26), nb(7, 16, 22, 40), chair({ uv: [0.25, 0.5], t: (u, __, p) => {
      const a = u * TAU
      const y = p[1]
      // le genou est rougi, la poussière de la route monte jusqu'à mi-mollet
      const c = mel(mel(teint(a, y), rouge, 0.5 * max(0, cos(a)) ** 2 * cloche(y - 0.338, 0.02)), [142, 116, 86], 0.3 * lisse(0.17, 0.04, y))
      return teinter(c, 1 - 0.35 * lisse(haut - 0.06, haut + 0.02, y))
    } }), relief))
    if (jambiere) {
      // la cnémide moule le mollet, ouverte derrière ; le genou reste libre
      const k = courbe(coupes(0.0045))
      nappe(m, nb(5, 10, 16, 28), nb(4, 7, 12, 22), (u, w) => {
        const a = (u * 2 - 1) * 2.75
        const y = mix(0.082, 0.318 + 0.035 * max(0, cos(a)) ** 2, w)
        return autour(k(y), y, a, relief(a, y) + (w < 0.05 || w > 0.95 ? 0.0022 : 0) + 0.002 * cloche(abs(a) - 1.1, 0.2) * sin(w * PI))
      }, { mat: jambiere.mat, t: (u, w) => teinter(jambiere.t, w < 0.05 || w > 0.95 || u < 0.03 || u > 0.97 ? 1.2 : 0.95) })
    }
    pied(m, s, K, peau)
  }
}
function pied(m: Maillage, s: number, K: number, peau: Teinte): void {
  m.os = s > 0 ? OS.PIED_D : OS.PIED_G
  const k = 0.5 + 0.5 * K
  // du talon aux orteils : axe, demi-largeur, hauteur
  const f = courbe([[-0.052, 0.0695, 0.006, 0.014], [-0.044, 0.0695, 0.019, 0.032], [-0.02, 0.0695, 0.0245, 0.052], [0.008, 0.07, 0.0255, 0.064], [0.03, 0.071, 0.027, 0.0535], [0.055, 0.073, 0.0315, 0.037], [0.08, 0.0745, 0.0345, 0.0255], [0.1, 0.0745, 0.0325, 0.018], [0.113, 0.0735, 0.026, 0.0115]])
  const S = 0.0095 // l'épaisseur de la semelle
  const NZ = nb(5, 8, 14, 26)
  const NA = nb(6, 9, 13, 22)
  const dessus = (z: number, a: number, e = 0): V3 => {
    const [cx, w, h] = f(z)
    const c = cos(a)
    return [s * cx + sin(a) * (w * k + e), S + max(0, c) ** 0.8 * (h * k + e - S * 0.4) + min(0, c) * 0.002, z]
  }
  const poudre = mel(peau, [142, 116, 86], 0.3)
  enFil(m, FIL.CHAIR, () => nappe(m, NA, NZ, (u, w) => dessus(mix(-0.052, 0.112, w), u * TAU), chair({ boucle: true, envers: true, t: (u, w) => teinter(poudre, abs(sin(u * TAU)) > 0.93 ? 0.72 : w > 0.75 && fin > 0 ? 0.88 : 1) })))
  if (fin > 0)
    for (let i = 0; i < 5; i++) {
      // le gros orteil est en dedans
      const x = s * (0.0745 + (-0.0225 + [0, 0.0165, 0.0275, 0.037, 0.0455][i]) * k)
      const r = [0.0098, 0.0072, 0.0066, 0.006, 0.0056][i] * k
      const z = [0.121, 0.121, 0.115, 0.107, 0.097][i]
      tube(m, [[x - s * 0.001, S + 0.0105, z - 0.03], [x, S + 0.0095, z - 0.012], [x, S + 0.0055, z]], (u) => r * (0.92 + 0.12 * sin(u * PI)), nb(4, 5, 6, 10), nb(2, 2, 4, 8), MAT.UNI, (_, w) => teinter(poudre, w > 0.8 ? 1.12 : 0.94), 0.86)
    }
  // la semelle, au dessin du pied
  const bord = (w: number, u: number, y: number): V3 => {
    const z = mix(-0.058, 0.13, w)
    const [cx, l] = f(borne(z, -0.05, 0.1))
    const b = (l * k + 0.004) * sqrt(max(0, 1 - max(0, (w - 0.82) / 0.18) ** 2.4)) * sqrt(max(0, 1 - max(0, (0.14 - w) / 0.14) ** 2.2))
    return [s * cx + (u * 2 - 1) * b, y, z]
  }
  const cuir: Teinte = [96, 64, 40]
  nappe(m, 4, nb(5, 8, 12, 22), (u, w) => [bord(w, [0, 0, 1, 1, 0][round(u * 4)], 0)[0], [0, S, S, 0, 0][round(u * 4)], bord(w, 0, 0)[2]], { mat: MAT.UNI, envers: true, t: teinter(cuir, 0.8) })
  if (fin === 0) return
  // les lanières : sur les orteils, sur le cou-de-pied, autour de la cheville
  const sangle = (z0: number, z1: number, l: number) =>
    nappe(m, nb(4, 6, 10, 18), 2, (u, w) => {
      const a = (u * 2 - 1) * 1.62
      const z = mix(z0, z1, abs(u * 2 - 1)) + (w - 0.5) * l
      return dessus(z, a, 0.0012 + 0.0018 * sin(w * PI))
    }, { mat: MAT.UNI, t: cuir })
  sangle(0.072, 0.066, 0.011)
  sangle(0.046, 0.022, 0.0085)
  sangle(0.02, -0.012, 0.0085)
  tube(m, [0.078, 0.058, 0.036, 0.016].map((z) => dessus(z, 0, 0.0025)), () => 0.0036, 5, nb(3, 4, 6, 12), MAT.UNI, cuir, 0.5, [1, 0, 0])
  nappe(m, nb(6, 8, 14, 24), 2, (u, w) => {
    const a = u * TAU
    return [s * 0.0695 + sin(a) * (0.0232 * k + 0.0028 * sin(w * PI)), 0.0785 + (w - 0.5) * 0.0085 - 0.007 * cos(a), -0.004 + cos(a) * (0.0238 * k + 0.0028 * sin(w * PI))]
  }, { mat: MAT.UNI, boucle: true, t: cuir })
}

// ── Les étoffes ─────────────────────────────────────────────────────────────
/** une étoffe à couleur propre, ou à la teinte de l'instance (seule sa clarté compte alors) */
interface Drap {
  mat: number
  t: Teinte
  propre?: boolean
}
const TEINT: Drap = { mat: MAT.TEINTE, t: [205, 205, 205] }
/** le cuir, que le shader cire et use : voir TRAME */
const tanne = { mat: MAT.TEINTE, trame: () => [TRAME.CUIR] }
const drap = (t: Teinte): Drap => ({ mat: MAT.TEINTE, t, propre: true })
/**
 * Ce que l'étoffe dit au tisserand du shader : sa distance à l'ourlet, et si elle est froncée. La distance se compte loin au-delà
 * du galon : le modèle de loin n'a plus qu'un triangle de l'ourlet à la taille, et si elle plafonnait en route, la frise s'y étirait.
 */
const tisse = (d: Drap, ourlet: number, serre = 0, borde = true): number[] =>
  d.mat !== MAT.TEINTE ? [0] : d.propre ? [borde ? TRAME.PROPRE + round(borne(ourlet / 0.303, 0, 0.99) * 99) : TRAME.SEULE] : [borde ? TRAME.BORDE : TRAME.UNIE, ourlet / 0.5, serre]
/**
 * Une étoffe froncée : n godets inégaux, que l'on suit de l'ourlet (w = 0) à ce qui les serre (w = 1). Les colonnes du
 * maillage se rangent sur les creux et les crêtes : un pli de quatre sommets reste un pli, au lieu de se perdre entre deux.
 */
interface Fronce {
  nu: number
  /** où passe la colonne u, de 0 à 1 autour du corps */
  ou: (u: number, w: number) => number
  /** -1 au fond du creux, 1 sur la plus haute crête */
  pli: (u: number, w: number) => number
}
function fronce(n: number, parPli: number, g: number, boucle = true): Fronce {
  const h = (k: number, s: number) => hasard((k % n) * 3.7 + g * 7 + s * 13)
  // le pli se déplace un peu en montant : deux creux ne sont jamais parallèles
  const creux = (k: number, w: number) => k + (boucle || (k > 0 && k < n) ? 0.5 * (mix(h(k, 1), h(k, 2), w) - 0.5) : 0)
  const rang = (u: number) => {
    const k = floor(u * n + 1e-6)
    return [k, max(0, u * n - k)]
  }
  return {
    nu: n * parPli,
    ou: (u, w) => {
      const [k, s] = rang(u)
      return mix(creux(k, w), creux(k + 1, w), s) / n
    },
    pli: (u, w) => {
      const [k, s] = rang(u)
      const fond = -0.45 - 0.55 * h(s < 0.5 ? k : k + 1, 3)
      // un godet se couche d'un côté ou de l'autre
      return mix(fond, 0.4 + 0.6 * mix(h(k, 4), h(k, 5), w), sin(PI * s ** (0.75 + 0.6 * h(k, 6))) ** 0.7)
    },
  }
}
interface Patron {
  /** hauteur de l'ourlet */
  bas: number
  /** demi-largeur, avant, arrière à l'ourlet */
  hem: [number, number, number]
  n: number
  /** profondeur des plis à l'ourlet */
  pli: number
  /** où l'étoffe s'arrête en haut, selon l'angle */
  col: (a: number) => number
  aise?: number
  graine?: number
  /** galon tissé à l'ourlet */
  galon?: number
  /** ce que l'étoffe bouffe sur la ceinture ; presque rien sous un manteau */
  bouffe?: number
}
const COL_CHITON = (a: number) => 0.945 + 0.034 * lisse(0.1, 0.95, abs(sin(a))) + (cos(a) < 0 ? 0.022 : 0) * abs(cos(a))
/** l'épaule droite nue : la tunique passe sous le bras et s'agrafe à gauche */
const COL_EXOMIDE = (a: number) => mix(0.98, 0.848, lisse(-0.62, 0.75, sin(a)))

/** l'étoffe que la ceinture serre : elle remonte, bouffe, retombe un peu sur le lien, puis se tend vers les épaules */
const BOURRELET = courbe([[0, 0, 0], [0.09, 0.003, 0.021], [0.18, 0.017, 0.031], [0.27, 0.052, 0.025], [0.36, 0.1, 0.011]])
/** la tunique : jupe plissée, étoffe qui blouse sur la ceinture, encolure qui poche sur la poitrine */
function tunique(m: Maillage, c: Chair, d: Drap, p: Patron): void {
  m.os = OS.ETOFFE
  const { bas, hem, col, aise = 0, galon = 0, bouffe = 1 } = p
  // une étoffe longue est plus fine, ses plis plus serrés
  const F = p.n > 16 ? fronce(nb(6, 16, 17, 17), nb(3, 3, 5, 9), p.graine ?? 1) : fronce(nb(6, 12, 14, 15), nb(3, 4, 6, 10), p.graine ?? 1)
  const b = courbe(buste(c))
  const T = 0.7 // la ceinture
  const h = b(0.62)
  const e = 0.017 + aise
  const jupe = courbe([[bas, ...hem], [mix(bas, 0.62, 0.55), mix(hem[0], h[2] + e, 0.5), mix(hem[1], h[3] + e, 0.5), mix(hem[2], h[4] + e, 0.5)], [0.625, h[2] + e, h[3] + e, h[4] + e], [0.665, b(0.665)[2] + 0.014, b(0.665)[3] + 0.013, b(0.665)[4] + 0.014], [T, b(T)[2] + 0.006, b(T)[3] + 0.006, b(T)[4] + 0.007]])
  const relief = galbeBuste(c, 0.6)
  const NV = nb(8, 18, 30, 52)
  // les plis de la jupe tombent droit : peu de rangs lui suffisent, le buste a besoin des autres
  const J = nb(3, 7, 12, 21)
  // l'encolure poche : trois plis en écharpe d'une épaule à l'autre. De loin, il n'y a pas assez de rangs pour eux
  const poche = (a: number, w: number) => {
    const s = (w - 0.4) / 0.6
    return fin && s > 0 ? max(0, cos(a)) ** 1.2 * sin(TAU * (2.2 * s + 0.05)) * lisse(0, 0.25, s) * lisse(1.02, 0.86, s) : 0
  }
  // la couture passe dans le dos : le fin dessin du shader y saute d'un bord à l'autre
  nappe(m, F.nu, NV + 1, (u, _, __, j0) => {
    const j = max(0, j0 - 1)
    // le premier rang rentre sous l'ourlet : l'étoffe a une épaisseur
    const dedans = j0 === 0 ? 1 : 0
    if (j <= J) {
      const w = j / J
      const a = F.ou(u, w) * TAU + PI
      const y = mix(bas, T, w)
      const [k0, k1, k2] = jupe(y)
      const pl = F.pli(u, w)
      return autour([0, 0, k0, k1, k2], y + dedans * 0.004 - 0.007 * lisse(0.25, 0, w) * pl, a, p.pli * 1.3 * (0.8 * (1 - w) ** 0.7 + 0.2) * pl - dedans * 0.008)
    }
    const w = (j - J) / (NV - J)
    const a = F.ou(u, 1) * TAU + PI
    const pl = F.pli(u, 1)
    const [dy, dr] = BOURRELET(min(w, 0.36))
    const s = borne((w - 0.36) / 0.64, 0, 1)
    const y = mix(T + mix((min(w, 0.36) / 0.36) * 0.1, dy, bouffe), col(a), s) - bouffe * 0.006 * pl * cloche(w - 0.12, 0.1) - 0.018 * max(0, cos(a)) ** 2 * sin(PI * s)
    const r = 0.0065 + aise * 0.5 + bouffe * (dr + 0.0085 * poche(a, w) - 0.0025) + relief(a, y) + (0.0085 * (1 - lisse(0.3, 0.85, w)) + 0.0025) * pl - (w > 0.985 ? 0.005 : 0)
    return autour(b(y), y, a, r)
  }, {
    mat: d.mat, boucle: true, uv: [10 / 9, 0.85],
    trame: (_, w0, q) => tisse(d, w0 * (NV + 1) < 0.5 ? 0.004 : max(0, q[1] - bas), exp(-(((q[1] - T) / 0.05) ** 2)), galon > 0),
    t: (u, w0, q) => {
      // le rang rentré garde la clarté du suivant, et le shader l'assombrit : teint en noir, il coulait sur toute la jupe du modèle de loin
      const j = max(0, round(w0 * (NV + 1)) - 1)
      if (j <= J) return teinter(d.t, (0.75 + 0.36 * F.pli(u, j / J) * (1 - (0.35 * j) / J)) * (1 - 0.34 * exp((j - J) * 1.2)))
      const w = (j - J) / (NV - J)
      const a = F.ou(u, 1) * TAU + PI
      // l'ombre du bourrelet sur son dessous, celle du bras sur le flanc
      const ombre = (1 - 0.4 * bouffe * lisse(0.14, 0.05, w)) * (1 - 0.3 * lisse(0.75, 1, abs(sin(a))) * lisse(0.79, 0.86, q[1]) * lisse(0.98, 0.92, q[1]))
      return teinter(d.t, (0.82 + 0.32 * F.pli(u, 1) * (1 - lisse(0.3, 0.85, w) * 0.8) + 0.2 * bouffe * poche(a, w)) * ombre)
    },
  })
}
function manches(m: Maillage, c: Chair, d: Drap, bas: number, ample: number, cotes: number[] = [-1, 1], borde = true): void {
  const K = 0.55 + 0.45 * c.K
  const e = c.femme ? -0.005 : 0
  const F = fronce(nb(2, 4, 4, 6), nb(4, 4, 7, 8), 4)
  for (const s of cotes) {
    m.os = s > 0 ? OS.HUMERUS_D : OS.HUMERUS_G
    const x = courbe([[0.7, 0.178, 0.0025], [0.732, 0.172, -0.01], [0.81, 0.158, -0.009], [0.89, 0.142, -0.009], [0.93, 0.133, -0.008], [0.985, 0.11, -0.009]])
    const r = courbe([[bas, 0.043 + ample], [mix(bas, 0.93, 0.5), 0.0465 + ample * 0.45], [0.93, 0.0475], [0.958, 0.042], [0.976, 0.027], [0.986, 0.004]])
    const NV = nb(4, 8, 12, 22)
    nappe(m, F.nu, NV + 1, (u, _, __, j0) => {
      const w = max(0, j0 - 1) / NV
      const a = F.ou(u, w) * TAU
      const y = mix(bas, 0.986, w)
      const [cx, cz] = x(y)
      const q = r(y)[0] * K + (0.0085 + ample * 0.3) * (1 - w) ** 0.8 * F.pli(u, w) - (j0 === 0 ? 0.007 : 0)
      return [s * (cx + e) + sin(a) * q, y + (1 - w) * 0.01 * sin(a) * s + (j0 ? 0 : 0.004), cz + cos(a) * q]
    }, { mat: d.mat, boucle: true, uv: [4 / 9, 0.25], t: (u, w) => teinter(d.t, (0.8 + 0.34 * F.pli(u, w) * (1 - w)) * (1 - 0.25 * lisse(0.4, 1, -s * sin(u * TAU)))), trame: (_, w) => tisse(d, w * (0.986 - bas), 0.5 * lisse(0.7, 1, w), borde) })
  }
}
function ceinture(m: Maillage, c: Chair, t: Teinte, pans = true): void {
  m.os = OS.ETOFFE
  const [, , a0, av, ar] = courbe(buste(c))(0.7)
  nappe(m, nb(12, 24, 40, 64), 4, (u, w) => autour([0, 0, a0, av, ar], 0.6885 + 0.023 * w, u * TAU, 0.0115 + 0.0042 * sin(w * PI) ** 0.5), { ...tanne, boucle: true, uv: [0.7, 0.03], t: (_, w) => teinter(t, abs(w - 0.5) > 0.3 ? 0.7 : 1.05) })
  if (!pans || fin === 0) return
  const z = av + 0.02
  m.sphere(-0.012, 0.7, z - 0.002, 0.0105, MAT.UNI, t, nb(4, 6, 8, 12), 0.009)
  for (const s of [-1, 1]) tube(m, [[-0.012, 0.7, z], [-0.012 + s * 0.008, 0.665, z + 0.012], [-0.012 + s * 0.011, 0.61, z + 0.021 + s * 0.002], [-0.012 + s * 0.017, 0.56 + s * 0.012, z + 0.027]], (u) => 0.0062 + 0.002 * u, nb(4, 4, 6, 8), nb(3, 4, 7, 14), tanne.mat, teinter(t, 0.92), 0.3, [1, 0, 0], tanne.trame, [0.02, 0.14])
}
function fibule(m: Maillage, x: number, y: number, z: number, r = 0.0125): void {
  m.dans(x, y, z, Math.atan2(x, z + 0.05) * 0.8, () => {
    m.sphere(0, 0, 0, r, MAT.BRONZE, C.or, nb(5, 7, 10, 18), r)
    if (fin > 1) tube(m, Array.from({ length: 9 }, (_, i): V3 => [cos((i / 8) * TAU) * r * 0.98, sin((i / 8) * TAU) * r * 0.98, r * 0.3]), () => 0.0022, 4, 16, MAT.BRONZE, teinter(C.or, 1.15))
  })
}
/**
 * L'himation : une seule pièce de laine qui couvre les jambes, monte en biais du
 * flanc droit à l'épaule gauche, et dont le pan retombe dans le dos.
 */
function himation(m: Maillage, c: Chair, d: Drap, bas: number, hem: [number, number, number], galon: Teinte | null): void {
  m.os = OS.ETOFFE
  const b = courbe(buste(c))
  const f = plis(fin < 2 ? 9 : 11, 6)
  // le bord du haut : au plus haut sur l'épaule gauche (-X), au plus bas sous le bras droit
  const col = (a: number) => mix(0.984, 0.765, lisse(-0.8, 0.85, sin(a) + 0.12 * cos(a)))
  const h = b(0.62)
  const jupe = courbe([[bas, ...hem], [mix(bas, 0.6, 0.55), mix(hem[0], h[2] + 0.036, 0.55), mix(hem[1], h[3] + 0.034, 0.55), mix(hem[2], h[4] + 0.034, 0.55)], [0.6, h[2] + 0.034, h[3] + 0.034, h[4] + 0.032], [0.7, b(0.7)[2] + 0.034, b(0.7)[3] + 0.033, b(0.7)[4] + 0.032], ...[0.78, 0.86, 0.92, 0.95, 0.968, 0.985].map((y, i) => [y, b(y)[2] + [0.032, 0.027, 0.026, 0.023, 0.017, 0.013][i], b(y)[3] + [0.029, 0.024, 0.022, 0.018, 0.015, 0.012][i], b(y)[4] + [0.026, 0.023, 0.021, 0.018, 0.015, 0.012][i]])])
  const relief = galbeBuste(c, 0.75)
  // les plis naissent à l'épaule et tombent en écharpe vers la cheville droite
  const onde = (a: number, y: number) => {
    const t = lisse(0.3, 0.95, y)
    const biais = (y - 0.2) * 34 + sin(a) * 9.5 + 1.5 * sin(a * 2 + 1)
    const s = sin(biais + 0.8 * sin(biais * 0.37))
    return mix(f(a + (y - bas) * 0.35), Math.sign(s) * abs(s) ** 0.8, t)
  }
  const NV = nb(9, 22, 38, 66)
  nappe(m, nb(18, 44, 78, 140), NV + 1, (u, _, __, j0) => {
    const a = u * TAU
    const w = max(0, j0 - 1) / NV
    const y = mix(bas, col(a), w)
    const [k0, k1, k2] = jupe(y)
    const r = (0.0175 * (1 - w) + 0.0115 * lisse(0, 0.3, w) * lisse(1.02, 0.9, w)) * onde(a, y) + relief(a, y) - (j0 === 0 ? 0.008 : 0) + 0.006 * cloche(w - 0.965, 0.03)
    return autour([0, 0, k0, k1, k2], y + (j0 ? 0 : 0.005) + 0.012 * (1 - w) ** 3 * sin(a + 0.6), a, r)
  }, {
    mat: d.mat, boucle: true, uv: [11 / 9, 0.95],
    trame: (_, w0, q) => tisse(d, w0 < 0.001 ? 0.004 : max(0, q[1] - bas)),
    t: (u, w0, p) => {
      const w = max(0, w0 * (NV + 1) - 1) / NV
      const o = 0.76 + 0.35 * onde(u * TAU, p[1])
      if (w > 0.02 && w < 0.06 && fin > 0 && galon) return teinter(galon, o)
      return teinter(d.t, o)
    },
  })
  // le rouleau du bord : l'étoffe repliée sur elle-même
  tube(m, Array.from({ length: 33 }, (_, i): V3 => {
    const a = (i / 32) * TAU
    const y = col(a) - 0.004
    const [k0, k1, k2] = jupe(y)
    return autour([0, 0, k0, k1, k2], y, a, 0.003 + relief(a, y))
  }), () => 0.0105, nb(5, 6, 8, 12), nb(14, 32, 56, 110), d.mat, (u, w) => teinter(d.t, 0.8 + 0.22 * sin(w * 58 + u * TAU * 2)), 0.8, [0, 1, 0], () => tisse(d, 0.2, 0, false), [0.12, 1.3])
  // le pan rejeté sur l'épaule gauche, qui descend dans le dos en zigzag
  const pan = (dos: number, y1: number) =>
    nappe(m, nb(5, 10, 16, 30), nb(4, 9, 15, 28), (u, w) => {
      const q = u * 2 - 1
      const y = mix(0.985, y1 + 0.05 * u, w)
      const [k0, k1, k2] = jupe(max(0.45, y))
      const x = -0.085 + q * mix(0.03, 0.052, w)
      const e = sqrt(max(0.05, 1 - (x / k0) ** 2)) * (dos < 0 ? k2 : k1)
      return [x, y, dos * (e + 0.0145 + 0.019 * lisse(0.1, 0.7, w) + 0.0095 * sin(q * 7.5 + 0.4) * lisse(0, 0.3, w))]
    }, { mat: d.mat, envers: dos > 0, uv: [0.2, 0.5], trame: (_, w) => tisse(d, (1 - w) * (0.985 - y1)), t: (u, w) => (galon && w > 0.94 && w < 0.985 ? galon : teinter(d.t, 0.84 + 0.25 * sin((u * 2 - 1) * 7.5 + 0.4))) })
  pan(-1, 0.42)
  manches(m, c, d, 0.755, 0.022, [-1], false)
}
export interface Cape {
  mat?: number
  t: Teinte
  long?: number
  galon?: Teinte | null
}
/** la chlamyde : elle couvre les épaules, s'agrafe devant, et tombe en grands plis */
export function chlamyde(m: Maillage, o: Cape, K = 1): void {
  const os = m.os
  m.os = OS.CAPE
  const mat = o.mat ?? MAT.TISSU
  const bas = o.long ?? 0.2
  // du col à l'ourlet : largeur, dos, ouverture angulaire
  const r = courbe([[0, 0.058, 0.066, 1.95], [0.07, 0.104, 0.079, 1.98], [0.14, 0.164, 0.095, 1.92], [0.22, 0.194, 0.108, 1.76], [0.4, 0.2, 0.124, 1.52], [0.7, 0.212, 0.145, 1.4], [1, 0.222, 0.166, 1.34]])
  const hauteur = courbe([[0, 0.994], [0.07, 0.984], [0.14, 0.966], [0.22, 0.918], [0.4, mix(0.9, bas, 0.24)], [0.7, mix(0.9, bas, 0.62)], [1, bas]])
  // des godets inégaux qui rayonnent des agrafes : les uns partent de l'épaule, d'autres ne naissent qu'aux reins ;
  // entre les deux, dans le haut du dos, l'étoffe pend en guirlandes
  const godets = nb(5, 7, 8, 9)
  const F = fronce(godets, nb(2, 4, 6, 10), 40, false)
  const pli = (u: number, w: number) => {
    const n = 0.5 * hasard(floor(u * godets + 1e-6) + 47) - 0.12
    return F.pli(u, w) * lisse(n, n + 0.4, w)
  }
  const guirlande = (q: number, w: number) => sin((w + 0.16 * (1 - q * q)) * 40) * cloche(w - 0.26 + 0.05 * q * q, 0.13) * (1 - q * q)
  // sur une cuirasse, les omoplates de bronze ne percent pas l'étoffe
  const large = 0.17 * max(0, K - 1)
  const propre = mat !== MAT.TEINTE
  const teinte = propre ? o.t : mel(o.t, [205, 205, 205], 0.6)
  const NV = nb(7, 16, 28, 50)
  // le galon a ses propres rangs, et ses deux bords sont cousus au même endroit que le rouge : c'est à cela que le modèle de loin
  // reconnaît une couture qu'il doit garder (voir simplifie.ts) ; à un cheveu près, il mêlait l'or au rouge en longues flammes
  const rangs = o.galon && fin > 0 ? [...Array.from({ length: NV - 1 }, (_, j) => (0.93 * j) / (NV - 2)), 0.9302, 0.96, 0.9898, 0.99, 1] : Array.from({ length: NV + 1 }, (_, j) => j / NV)
  const L = 0.994 - bas + 0.03
  nappe(m, F.nu, rangs.length - 1, (u, _, __, j) => {
    const w = rangs[j] === 0.9302 ? 0.93 : rangs[j] === 0.9898 ? 0.99 : rangs[j]
    const q = F.ou(u, 1 - w) * 2 - 1
    const [a, d, ouv] = r(w)
    const t = q * ouv
    const e = (0.003 + 0.034 * lisse(0.05, 0.8, w)) * pli(u, w) + 0.009 * guirlande(q, w) + large * lisse(0.02, 0.12, w)
    const devant = lisse(1.4, 1.95, abs(t))
    const [s, c] = [sin(t), -cos(t)]
    // l'ourlet ondule : il remonte sous les crêtes et bâille un peu
    const y = hauteur(w)[0] - devant * 0.03 * lisse(0, 0.2, w) - 0.017 * w ** 5 * pli(u, w) + 0.008 * w ** 8 * sin(q * 9 + 2)
    return [s * (a * (0.93 + 0.07 * K) + e), y, c * ((c < 0 ? d * (0.8 + 0.2 * K) : 0.085) + e) - 0.014 * (1 - w)]
  }, {
    mat: MAT.TEINTE, envers: true, uv: [0.9, 1],
    trame: (_, v) => tisse({ mat: MAT.TEINTE, t: teinte, propre }, (1 - rangs[round(v * (rangs.length - 1))]) * L, 0, !!o.galon),
    t: (u, v) => {
      const w = rangs[round(v * (rangs.length - 1))]
      const q = F.ou(u, 1 - w) * 2 - 1
      if (o.galon && w > 0.9301 && w < 0.9899) return teinter(o.galon, 0.86 + 0.16 * pli(u, w))
      return teinter(teinte, (0.77 + 0.36 * pli(u, w) * lisse(0.03, 0.4, w) + 0.2 * guirlande(q, w)) * (o.galon && w >= 0.99 ? 0.7 : 1) * (abs(q) > 0.985 ? 0.72 : 1))
    },
  })
  // le rabat noué sur la gorge, d'une agrafe à l'autre
  m.os = OS.TRONC
  tube(m, [[-0.098 * K, 0.957, 0.05], [-0.05, 0.945, 0.071 * K], [0, 0.937, 0.078 * K], [0.05, 0.945, 0.071 * K], [0.098 * K, 0.957, 0.05]], (u) => 0.0125 - 0.003 * sin(u * PI), nb(5, 6, 8, 12), nb(5, 10, 16, 30), MAT.TEINTE, (u, w) => teinter(teinte, 0.85 + 0.2 * sin(u * TAU * 2 + w * 9)), 0.7, [0, 1, 0], () => (propre ? [TRAME.SEULE] : [TRAME.UNIE, 1, 0]), [0.1, 0.25])
  for (const s of [-1, 1]) fibule(m, s * 0.097 * K, 0.957, 0.058 * K)
  m.os = os
}
/** les rangs d'une lanière : de près elle a son galbe ; à la mêlée il lui reste la couture et la frange */
const LANIERE = (): number[] => [[0, 1], [0, 0.82, 1], [0, 0.35, 0.8, 0.86, 1], [0, 0.2, 0.45, 0.7, 0.82, 0.86, 1]][fin]
/** une lanière de lambrequin : bombée, sombre sur ses bords, une couture puis une frange usée au bout */
const laniere = (m: Maillage, d: Drap, ton: number, f: (q: number, w: number) => V3): void => {
  const r = LANIERE()
  nappe(m, 2, r.length - 1, (u, _, __, j) => f(u * 2 - 1, r[j]), { mat: d.mat, trame: tanne.trame, uv: [0.05, 0.12], t: (u, v) => {
    const w = r[round(v * (r.length - 1))]
    return teinter(d.t, ton * (u === 0.5 ? 0.98 : 0.66) * (w > 0.9 ? 1.35 : w > 0.75 && w < 0.85 ? 0.66 : 1))
  } })
}
/** la cuirasse musclée, ses épaulières et ses lambrequins ; à poser sur une tunique courte */
export function cuirasse(m: Maillage, o: { mat?: number; t?: Teinte; cuir?: Drap; K?: number } = {}): void {
  const { mat = MAT.BRONZE, t = C.bronze, cuir = { mat: tanne.mat, t: [128, 82, 50] as Teinte }, K = 1 } = o
  const os = m.os
  const c: Chair = { femme: false, K, age: 0.3 }
  const b = courbe(buste(c))
  const nu = galbeBuste(c, 1.9)
  // le bronzier force le trait : le bas des pectoraux tranche, l'arc des côtes se creuse
  const g = (a: number, y: number) => {
    const s = abs(sin(a)) * 0.12
    return nu(a, y) + (cos(a) > 0 ? 0.0045 * lisse(0.852, 0.872, y) * lisse(0.93, 0.9, y) * cloche(s - 0.05, 0.05) - 0.004 * cloche(y - 0.815 + 0.7 * s, 0.013) * lisse(0.01, 0.03, s) : 0)
  }
  const col = (a: number) => 0.93 + 0.034 * lisse(0.25, 0.9, abs(sin(a))) - (abs(sin(a)) > 0.9 ? 0.035 * lisse(0.9, 1, abs(sin(a))) : 0) + (cos(a) < 0 ? 0.02 * abs(cos(a)) : 0)
  m.os = OS.TRONC
  nappe(m, nb(12, 26, 46, 84), nb(6, 13, 24, 42), (u, w) => {
    const a = u * TAU + PI
    const bas = 0.672 - 0.016 * max(0, cos(a)) ** 3
    const y = mix(bas, col(a), w)
    const k = b(max(0.69, y))
    const lis = w < 0.045 || w > 0.965 ? 0.0045 : 0
    return autour(k, y, a, 0.0235 + g(a, y) * lisse(0, 0.1, w) + lis + 0.012 * lisse(0.12, 0, w))
  }, { mat, boucle: true, t: (u, w, p) => {
    if (w < 0.045 || w > 0.965) return teinter(t, 1.16)
    // le chiffon polit les reliefs, le vert-de-gris et la crasse gardent les creux ; le bras fait son ombre
    const a = u * TAU + PI
    return teinter(t, (0.78 + 20 * g(a, p[1])) * (1 - 0.35 * lisse(0.8, 1, abs(sin(a))) * lisse(0.8, 0.88, p[1])))
  } })
  for (const s of [-1, 1]) {
    // les épaulières, bouclées sur la poitrine
    nappe(m, 4, nb(4, 7, 12, 20), (u, w) => {
      const y = courbe([[0, 0.908], [0.35, 0.955], [0.55, 0.982], [0.75, 0.97], [1, 0.925]])(w)[0]
      const z = courbe([[0, 0.108 * K], [0.35, 0.073], [0.55, 0], [0.75, -0.07], [1, -0.1 * K]])(w)[0]
      const q = u * 2 - 1
      return [s * (0.078 + q * 0.021), y + 0.005 * (1 - q * q), z]
    }, { mat: cuir.mat, trame: tanne.trame, uv: [0.05, 0.3], envers: s > 0, t: (u, w) => teinter(cuir.t, u < 0.2 || u > 0.8 || w < 0.07 ? 0.62 : u === 0.5 ? 1.2 : 1) })
    if (fin > 0) m.sphere(s * 0.078, 0.913, 0.11 * K, 0.007, MAT.BRONZE, C.or, nb(4, 5, 7, 12))
  }
  // deux rangs de lambrequins ; celui du dessous ne se taille qu'à partir de l'ombre de l'autre
  m.os = OS.ETOFFE
  const n = nb(0, 14, 20, 26)
  const taille = b(0.69)
  for (const [r, y0, y1, e] of [[0, 0.625, 0.532, 0.022], [1, 0.676, 0.584, 0.024]] as const)
    for (let i = 0; i < n; i++) {
      // chacune pend à sa façon : plus ou moins longue, de travers, soulevée par sa voisine
      const [h, l] = [hasard(i * 3 + r) - 0.5, hasard(i * 7 + r + 5) - 0.5]
      const a = ((i + r * 0.5) / n) * TAU
      laniere(m, cuir, r ? 1 : 0.84, (q, w) => autour(taille, mix(y0, y1 + l * 0.016, w), a + 0.07 * h * w + q * (PI / n) * (r ? 1.02 : 0.96), e + (i % 2) * 0.003 + (0.034 + 0.008 * h) * (r ? w : 0.42 + 0.58 * w) - 0.006 * q * q))
    }
  // et deux aux épaules
  for (const s of [-1, 1]) {
    m.os = s > 0 ? OS.HUMERUS_D : OS.HUMERUS_G
    for (let i = 0; i < nb(0, 5, 8, 11); i++) {
      const a = s * mix(-0.35, PI + 0.35, i / (nb(1, 5, 8, 11) - 1))
      laniere(m, cuir, 1, (q, w) => {
        const v = a + q * nb(0.2, 0.34, 0.23, 0.17)
        const d = (mix(0.047, 0.067, lisse(0, 0.5, w)) - 0.003 * q * q) * (0.6 + 0.4 * K)
        return [s * mix(0.128, 0.149, w) + sin(v) * d, mix(0.955, 0.856 + 0.012 * hasard(i + 3), w), -0.008 + cos(v) * d]
      })
    }
  }
  m.os = os
}

// ── Les habitants ───────────────────────────────────────────────────────────
interface Habit {
  /** tunique courte, exomide, chiton long, péplos à rabat, manteau drapé */
  mise: 'tunique' | 'exomide' | 'chiton' | 'peplos' | 'himation' | 'armure'
  coiffure: Coupe2
  barbe: Allure['barbe']
  parure: Allure['parure']
  peau: Teinte
  poil: Teinte
  cape: Teinte | null
  K: number
  traits: Partial<Traits>
  /** la seconde étoffe : ceinture, dessous du manteau */
  second?: Teinte
  /** le bonnet de feutre, le chapeau de voyage pendu dans le dos, le voile */
  coiffe?: 'pilos' | 'petase' | 'voile'
}
/** un visage tiré de ce que l'on sait d'un homme : deux allures différentes n'ont jamais le même nez, la même en a toujours un seul */
export function visageDe(al: Partial<Allure>): Partial<Traits> {
  let g = 7
  for (const c of JSON.stringify(al)) g = (Math.imul(g, 31) + c.charCodeAt(0)) >>> 0
  const h = (de: number, a: number): number => mix(de, a, hasard((g = (Math.imul(g, 1103515245) + 12345) >>> 0) % 9973))
  return {
    nez: h(-0.3, 0.9), busque: h(0, 1.5), narines: h(-0.5, 1), machoire: h(-0.3, 1) + (al.carrure === 'forte' ? 0.3 : 0), menton: h(-0.6, 0.9), large: h(-1, 1), joues: h(-0.8, 0.6), levres: h(-0.4, 0.6),
    arcade: h(0, 1.1), sourcils: h(-0.2, 1.1), yeux: h(-0.8, 0.2), sourire: h(-0.15, 0.4), age: h(0.25, 0.5) + (al.barbe === 'longue' ? 0.14 : 0),
    iris: [[84, 56, 34], [62, 42, 28], [98, 78, 46], [84, 92, 80]][floor(h(0, 3.99))] as unknown as Teinte,
  }
}
/** le chef, tel que le joueur l'a voulu ; un homme de troupe, avec le visage qu'on lui donne */
export function habiller(al: Allure, visage?: Partial<Traits>): Maillage {
  const v = (h: string): V3 => [...hex(h)]
  const K = { fine: 0.93, moyenne: 1.02, forte: 1.13 }[al.carrure]
  return corps({
    mise: al.silhouette === 'drape' ? 'himation' : al.silhouette, coiffure: al.coiffure, barbe: al.barbe, parure: al.parure, peau: v(al.peau), poil: v(al.poil), cape: al.cape ? v(al.cape) : null, K,
    traits: visage ?? { nez: 0.25, busque: 0.5, machoire: al.carrure === 'forte' ? 0.8 : 0.2, menton: 0.3, large: { fine: -0.5, moyenne: 0, forte: 0.6 }[al.carrure], arcade: 0.4, sourcils: 0.3, sourire: 0.5, age: 0.4, joues: al.carrure === 'fine' ? -0.4 : 0 },
  })
}
const BRUN: Teinte = [58, 38, 26]
const NOIRAUD: Teinte = [32, 24, 20]
const HABITS = {
  civil: { mise: 'exomide', coiffure: 'court', barbe: 'aucune', parure: 'aucune', peau: hex('#c28d62'), poil: BRUN, cape: null, K: 1.03, coiffe: 'pilos', traits: { nez: 0.3, narines: 0.6, machoire: 0.6, large: 0.5, sourcils: 0.5, joues: 0.2 } },
  civil2: { mise: 'tunique', coiffure: 'boucles', barbe: 'courte', parure: 'aucune', peau: hex('#a87548'), poil: NOIRAUD, cape: null, K: 1.08, coiffe: 'petase', traits: { nez: 0.7, busque: 1.2, narines: 0.8, joues: 0.5, levres: 0.6, arcade: 0.5, sourcils: 0.9, age: 0.5, iris: [58, 38, 24] } },
  civil3: { mise: 'tunique', coiffure: 'court', barbe: 'courte', parure: 'bandeau', peau: hex('#d3a37a'), poil: [122, 78, 44], cape: null, K: 0.95, traits: { nez: -0.2, narines: -0.3, machoire: -0.4, menton: -0.3, large: -0.8, joues: -0.6, arcade: 0.6, age: 0.45, iris: [96, 108, 92] } },
  citoyen: { mise: 'himation', coiffure: 'court', barbe: 'longue', parure: 'aucune', peau: hex('#c99a70'), poil: [70, 48, 34], cape: null, K: 1.05, second: hex('#e6dabd'), traits: { nez: 0.4, busque: 0.6, narines: 0.4, large: 0.7, joues: 0.6, sourcils: 0.6, sourire: 0.5, age: 0.62 } },
  femme: { mise: 'peplos', coiffure: 'chignon', barbe: 'aucune', parure: 'aucune', peau: hex('#d8aa82'), poil: BRUN, cape: null, K: 0.96, second: hex('#b98a3a'), traits: { femme: true, levres: 0.3, joues: 0.2, sourire: 0.5 } },
  femme2: { mise: 'chiton', coiffure: 'long', barbe: 'aucune', parure: 'bandeau', peau: hex('#b98557'), poil: NOIRAUD, cape: null, K: 0.98, second: hex('#7a3b2c'), traits: { femme: true, levres: 0.8, joues: 0.5, nez: 0.3, large: 0.4, sourcils: 0.5, sourire: 0.4, iris: [62, 42, 26] } },
  drape: { mise: 'himation', coiffure: 'chignon', barbe: 'aucune', parure: 'bandeau', peau: hex('#cf9f77'), poil: [106, 62, 34], cape: null, K: 1, second: hex('#e8ddc4'), traits: { femme: true, machoire: 0.4, menton: 0.3, large: -0.4, joues: -0.1, sourcils: 0.3, age: 0.48, iris: [82, 98, 74] } },
  ancien: { mise: 'himation', coiffure: 'court', barbe: 'longue', parure: 'aucune', peau: hex('#c4946c'), poil: [206, 201, 192], cape: null, K: 0.95, second: hex('#cbbf9f'), traits: { nez: 0.8, busque: 0.8, narines: 0.5, large: -0.3, joues: -0.6, arcade: 0.8, sourcils: 1.3, sourire: 0.2, age: 1, iris: [98, 92, 84] } },
  ancienne: { mise: 'himation', coiffure: 'chignon', barbe: 'aucune', parure: 'aucune', peau: hex('#cda180'), poil: [188, 182, 174], cape: null, K: 0.98, second: hex('#b3a78c'), coiffe: 'voile', traits: { femme: true, nez: 0.6, joues: -0.3, age: 0.95, iris: [92, 84, 70] } },
  garcon: { mise: 'tunique', coiffure: 'court', barbe: 'aucune', parure: 'aucune', peau: hex('#c99669'), poil: BRUN, cape: null, K: 0.86, traits: { enfant: true, joues: 0.8 } },
  fille: { mise: 'peplos', coiffure: 'long', barbe: 'aucune', parure: 'bandeau', peau: hex('#d6a680'), poil: [94, 58, 34], cape: null, K: 0.86, second: hex('#a8553f'), traits: { enfant: true, femme: true, joues: 0.8 } },
} satisfies Record<string, Habit>
export type Genre = keyof typeof HABITS
export const GENRES = Object.keys(HABITS) as Genre[]
export const personnage = (genre: Genre): Maillage => corps(HABITS[genre])

const FEMMES = new Set(['Aglaé', 'Briséis', 'Chryséis', 'Danaé', 'Eurydice', 'Phyllis', 'Hélénè', 'Ismène', 'Kalliopé', 'Lysippé', 'Myrrhine', 'Nausicaa', 'Olympias', 'Penthéa', 'Rhodè', 'Sostraté', 'Théano', 'Xanthippé', 'Andromaque', 'Phrynè'])
/** le modèle qui va à cet habitant : son nom dit son genre, son âge et le hasard font le reste */
export function genreDe(nom: string, age: 'enfant' | 'adulte' | 'ancien', h: number): Genre {
  const f = FEMMES.has(nom.split(' ')[0])
  if (age === 'enfant') return f ? 'fille' : 'garcon'
  if (age === 'ancien') return f ? 'ancienne' : 'ancien'
  return f ? (['femme', 'femme2', 'drape'] as const)[h % 3] : (['civil', 'civil2', 'civil3', 'civil', 'citoyen', 'civil2', 'civil3'] as const)[h % 7]
}

function corps(h: Habit): Maillage {
  const m = new Maillage(3)
  const v: Traits = { ...TRAITS, ...h.traits }
  const c: Chair = { femme: v.femme, K: h.K, age: v.age }
  const { poil, mise } = h
  // au grand soleil, un ocre franc vire à l'orange : la chair a plus de bleu qu'une terre cuite
  const peau: Teinte = [h.peau[0] * 0.965, h.peau[1] * 0.995, min(255, h.peau[2] * 1.1)]
  const long = mise === 'chiton' || mise === 'peplos' || mise === 'himation'
  const casqueMis = h.parure === 'casque'
  const petit = v.enfant ? 0.9 : 1

  // la tête, et ce qui s'y pose
  const de = m.n
  const k = tete(m, v, peau, poil, { rase: h.coiffure === 'rase' || (casqueMis && h.coiffure !== 'long'), barbe: h.barbe })
  chevelure(m, k, h.coiffure, poil, v, casqueMis)
  pilosite(m, k, h.barbe, poil, v.age)
  reconnaitre(m, de, poil)
  const gros = casqueMis || h.coiffure === 'rase' ? 0.0015 : h.coiffure === 'boucles' ? 0.0175 : h.coiffure === 'long' ? 0.013 : h.coiffure === 'chignon' ? 0.01 : 0.0125
  if (h.parure === 'laurier') laurier(m, k, gros)
  if (h.parure === 'bandeau') bandeau(m, k, gros, v.enfant || v.femme ? (h.second ?? C.rouge) : C.or, v.femme || v.enfant ? MAT.UNI : MAT.BRONZE)
  if (casqueMis) casque(m, {}, v)
  if (h.coiffe) coiffer(m, k, h.coiffe, h.second ?? [158, 128, 92])
  if (v.femme && fin > 0) {
    // les boucles d'oreilles, une goutte d'or qui prend le soleil
    m.os = OS.TETE
    for (const s of [-1, 1]) m.galbe(s * 0.061, 1.07, -0.004, [[0.0008, 0.016], [0.0042, 0.009], [0.005, 0.004], [0.001, 0]], nb(4, 5, 7, 10), MAT.BRONZE, C.or)
  }
  // un enfant a la tête grande pour son corps
  if (v.enfant) {
    const f = new Float32Array(m.tampon().buffer)
    for (let i = de; i < m.n; i++) for (let q = 0; q < 3; q++) f[i * 8 + q] = (f[i * 8 + q] - [0, 1.03, -0.004][q]) * 1.27 + [0, 1.028, -0.004][q]
    for (let i = de; i < m.n; i++) {
      const rang = f[i * 8 + 5] > 50 ? 60 : 40
      if (f[i * 8 + 5] < 30) continue
      f[i * 8 + 5] = rang + (f[i * 8 + 5] - rang - 1.03) * 1.27 + 1.028
      f[i * 8 + 6] = (f[i * 8 + 6] + 0.004) * 1.27 - 0.004
    }
  }

  // la peau : ce que l'étoffe couvre n'est pas taillé
  m.os = OS.TRONC
  const bas = mise === 'exomide' ? 0.72 : 0.925
  const S = buste(c)
  const galbe = galbeBuste(c)
  const gorge = cou(c)
  const peauNue: Relief = (a, y) => galbe(a, y) + gorge(a, y)
  const teint = carnation(peau, peauNue, 0, 44)
  const ks = courbe(S)
  enFil(m, FIL.CHAIR, () => colonne(m, [bas, ...S.map((q) => q[0]).filter((y) => y > bas + 0.01)].map((y): Coupe => [y, ...(ks(y) as [number, number, number, number, number])]), nb(8, 20, 26, 44), nb(4, 11, mise === 'exomide' ? 22 : 15, 36), chair({
    boucle: true, uv: [0.5, 0.4],
    t: (u, __, p) => teinter(teint(u * TAU, p[1]), 1 - 0.3 * lisse(1.0, 1.05, p[1]) * mix(0.4, 1, lisse(-0.02, 0.03, p[2]))),
  }), mise === 'exomide' ? (a, y) => peauNue(a, y) + 0.013 * cloche(abs(sin(a)) - 0.86, 0.16) * cloche(y - 0.925, 0.038) - 0.007 * lisse(0, 0.02, COL_EXOMIDE(a) - y) : (a, y) => peauNue(a, y) - 0.012 * lisse(0.004, 0.02, COL_CHITON(a) - y)))
  const manche = mise === 'peplos' ? [1, 1] : mise === 'exomide' ? [0.93, 1] : mise === 'chiton' || (long && v.femme) ? [0.82, 0.82] : [0.87, 0.87]
  bras(m, c, peau, (s) => manche[s > 0 ? 1 : 0])
  jambes(m, c, peau, long ? 0.24 : 0.47, mise === 'armure' ? { mat: MAT.BRONZE, t: C.bronze } : null)

  if (v.femme && fin > 0) {
    // un collier de perles de pâte de verre, et un jonc à chaque poignet
    m.os = OS.TRONC
    const K0 = courbe(S)
    tube(m, Array.from({ length: 17 }, (_, i): V3 => {
      const a = (i / 16) * TAU
      const y = 0.99 - 0.02 * max(0, cos(a)) ** 1.5
      return autour(K0(y), y, a, 0.0045 + 0.004 * max(0, cos(a)))
    }), (u) => 0.0032 * (0.75 + 0.5 * abs(sin(u * PI * nb(1, 14, 26, 40)))), 4, nb(4, 28, 52, 80), MAT.BRONZE, (_, w) => (round(w * nb(1, 14, 26, 40)) % 3 ? C.or : [52, 104, 132]))
    if (!v.enfant) for (const s of [-1, 1]) {
      m.os = s > 0 ? OS.HUMERUS_D : OS.HUMERUS_G
      tube(m, Array.from({ length: 9 }, (_, i): V3 => [s * (0.2058 - 0.005) + sin((i / 8) * TAU) * 0.0165, 0.57 + 0.004 * sin((i / 8) * TAU), 0.056 + cos((i / 8) * TAU) * 0.021]), () => 0.0028, 4, nb(4, 9, 14, 24), MAT.BRONZE, C.or)
    }
  }

  // l'étoffe
  const cuir: Teinte = [92, 60, 38]
  const court: Patron = { bas: 0.4, hem: [0.158 * petit, 0.132 * petit, 0.14 * petit], n: 15, pli: 0.0145, col: mise === 'exomide' ? COL_EXOMIDE : COL_CHITON, graine: h.K * 10, galon: mise === 'exomide' ? 0 : 0.11 }
  const grand: Patron = { bas: 0.045, hem: [0.158 * petit, 0.137 * petit, 0.156 * petit], n: 17, pli: 0.0125, col: COL_CHITON, graine: 5, galon: 0.05 }
  if (mise === 'tunique' || mise === 'exomide') {
    tunique(m, c, TEINT, court)
    ceinture(m, c, cuir)
    if (mise === 'tunique') manches(m, c, TEINT, 0.832, 0.008)
    else manches(m, c, TEINT, 0.905, 0.003, [-1], false)
    fibule(m, -0.082, mise === 'exomide' ? 0.968 : 0.973, 0.036, 0.008)
  } else if (mise === 'armure') {
    tunique(m, c, TEINT, { ...court, aise: -0.005, bouffe: 0, pli: 0.0115 })
    manches(m, c, TEINT, 0.838, 0.004)
    cuirasse(m, { K: h.K })
    ceinture2(m, c)
  } else if (mise === 'chiton') {
    tunique(m, c, TEINT, grand)
    ceinture(m, c, h.second ?? cuir)
    manches(m, c, TEINT, 0.775, 0.02)
    for (const s of [-1, 1]) fibule(m, s * 0.084, 0.972, 0.036, 0.007)
  } else if (mise === 'peplos') {
    tunique(m, c, TEINT, { ...grand, n: 14, pli: 0.0145, bouffe: 0.2 })
    rabat(m, c, TEINT)
    ceinture(m, c, h.second ?? cuir, false)
    for (const s of [-1, 1]) fibule(m, s * 0.082, 0.974, 0.04, 0.0095)
  } else {
    const dessous = drap(h.second ?? C.creme)
    tunique(m, c, dessous, { ...grand, bouffe: 0.15, aise: -0.004, ...(v.femme ? {} : { bas: 0.12, galon: 0 }) })
    manches(m, c, dessous, v.femme ? 0.775 : 0.825, v.femme ? 0.018 : 0.008, [1])
    himation(m, c, TEINT, v.femme ? 0.13 : 0.19, [0.176, 0.155, 0.172], null)
  }
  if (h.cape) chlamyde(m, { t: h.cape, galon: C.or }, (mise === 'armure' ? 0.5 : 0.4) + 0.6 * h.K)
  m.os = 0
  return m
}
/** ce qui couvre la tête : du feutre, de la paille, ou un pan de laine */
function coiffer(m: Maillage, k: Crane, c: NonNullable<Habit['coiffe']>, t: Teinte): void {
  if (c === 'pilos') {
    // le bonnet des gens de métier : un cône de feutre mou, qui a pris la forme du crâne
    m.os = OS.TETE
    const feutre: Teinte = [152, 118, 80]
    nappe(m, nb(8, 18, 30, 52), nb(4, 7, 11, 20), (u, w) => {
      const a = u * TAU
      const y = mix(1.142 + 0.014 * cos(a), 1.2, sin((w * PI) / 2))
      const p = gonfler(k.peau(a, y), 0.0155 + (w < 0.08 ? 0.004 : 0) + 0.0016 * sin(a * 5 + w * 6))
      return [p[0], p[1] + 0.044 * w ** 3, p[2] - 0.014 * w ** 3]
    }, { mat: MAT.TEINTE, boucle: true, uv: [0.4, 0.2], trame: () => [TRAME.SEULE], t: (u, w) => teinter(feutre, (w < 0.1 ? 0.72 : 0.92) + 0.12 * sin(u * TAU * 5 + w * 6)) })
  } else if (c === 'petase') {
    // le chapeau de voyage, rejeté dans le dos par sa jugulaire
    m.os = OS.TRONC
    const paille: Teinte = [203, 170, 108]
    nappe(m, nb(10, 18, 28, 44), nb(4, 6, 8, 14), (u, w) => {
      const a = u * TAU
      const r = 0.118 * (1 - w)
      const h = w > 0.5 ? 0.045 * lisse(0.5, 0.72, w) : 0.006 * sin(a * 2 + 1) - 0.012 * (1 - w)
      return [cos(a) * r, 0.915 + sin(a) * r * 0.97 + h * 0.18, -0.108 - 0.16 * (0.03 + sin(a) * r * -0.6) - h]
    }, { mat: MAT.TEINTE, boucle: true, envers: true, uv: [0.5, 0.2], trame: () => [TRAME.SEULE], t: (u, w) => teinter(paille, (w < 0.12 ? 0.72 : w > 0.5 && w < 0.62 ? 0.5 : 0.9) + 0.1 * sin(w * 60) + 0.05 * sin(u * 40)) })
    if (fin > 0) {
      // la jugulaire fait le tour du cou et se resserre sous un coulant d'os
      tube(m, [[-0.02, 1.0, -0.075], [-0.05, 1.01, -0.03], [-0.049, 0.995, 0.02], [-0.03, 0.968, 0.055], [0, 0.944, 0.07], [0.03, 0.968, 0.055], [0.049, 0.995, 0.02], [0.05, 1.01, -0.03], [0.02, 1.0, -0.075]], () => 0.0017, 4, nb(4, 16, 30, 48), MAT.UNI, [96, 64, 40])
      m.sphere(0, 0.943, 0.0715, 0.0044, MAT.UNI, [222, 204, 170], nb(4, 5, 7, 10), 0.0065)
      for (const s of [-1, 1]) m.poutre([s * 0.001, 0.94, 0.0715], [s * 0.006, 0.915, 0.075], 0.0014, MAT.UNI, [96, 64, 40], 3)
    }
  } else {
    // le voile : posé sur les cheveux, il encadre le visage et tombe sur les épaules
    m.os = OS.TRONC
    nappe(m, nb(10, 22, 36, 60), nb(5, 11, 18, 30), (u, w) => {
      const q = u * 2 - 1
      const a = PI + q * mix(2.25, 2.0, w)
      const h = w / 0.34
      if (h < 1) return gonfler(k.peau(a, mix(1.2, 1.115, sin(h * 1.57))), 0.0165 + 0.004 * cloche(abs(q) - 1, 0.08))
      const v = (w - 0.34) / 0.66
      const p = gonfler(k.peau(a, 1.115), 0.0165)
      const f = 0.007 * sin(q * 17 + 1.3 * sin(q * 5)) * v
      const l = chute([p[0], p[1], p[2], p[0] * 1.08, 1.05, p[2] * 1.05 - 0.004, sin(a) * 0.128, 0.985, cos(a) * 0.088 - 0.012, sin(a) * 0.178, 0.93, cos(a) * 0.108 - 0.014, sin(a) * 0.186, 0.845 + 0.03 * q * q, cos(a) * 0.118 - 0.016], v)
      return [l[0] + sin(a) * f, l[1], l[2] + cos(a) * f]
    }, { mat: MAT.TEINTE, uv: [0.7, 0.5], envers: true, trame: (_, w) => tisse(drap(t), (1 - w) * 0.42), t: (u, w) => teinter(t, 0.88 + 0.2 * sin((u * 2 - 1) * 17 + 1.3 * sin((u * 2 - 1) * 5)) * lisse(0.3, 0.8, w)) })
  }
}
/** le rabat du péplos : une seconde nappe des épaules aux hanches, à l'ourlet en vagues */
function rabat(m: Maillage, c: Chair, d: Drap): void {
  m.os = OS.ETOFFE
  const b = courbe(buste(c))
  const F = fronce(nb(6, 11, 13, 14), nb(3, 4, 6, 10), 8)
  const relief = galbeBuste(c, 0.6)
  const NV = nb(5, 10, 18, 32)
  nappe(m, F.nu, NV + 1, (u, _, __, j0) => {
    const w = max(0, j0 - 1) / NV
    const a = F.ou(u, w) * TAU
    const y = mix(0.705 - 0.014 * F.pli(u, w), COL_CHITON(a) + 0.002, w)
    const e = 0.0175 + 0.022 * (1 - w) + relief(a, y) + (0.015 * (1 - w) + 0.003) * F.pli(u, w) - (j0 ? 0 : 0.007) - 0.006 * lisse(0.85, 1, w)
    return autour(b(y), y, a, e)
  }, { mat: d.mat, boucle: true, uv: [10 / 9, 0.35], trame: (_, w) => tisse(d, w * 0.27), t: (u, w) => teinter(d.t, 0.78 + 0.34 * F.pli(u, w) * (1 - w * 0.6)) })
}
/** le ceinturon de la cuirasse : l'étoffe nouée du chef de guerre */
function ceinture2(m: Maillage, c: Chair): void {
  m.os = OS.TRONC
  const k = courbe(buste(c))(0.73)
  nappe(m, nb(12, 24, 40, 64), 4, (u, w) => autour(k, 0.722 + 0.026 * w, u * TAU, 0.0275 + 0.005 * sin(w * PI) ** 0.5 + 0.0012 * sin(w * 14)), { mat: MAT.TEINTE, boucle: true, uv: [0.7, 0.03], trame: () => [TRAME.UNIE, 1, 0], t: (_, w) => teinter(TEINT.t, 0.72 + 0.25 * sin(w * 14)) })
  if (fin === 0) return
  const z = k[3] + 0.034
  for (const s of [-1, 1]) tube(m, [[0, 0.735, z], [s * 0.022, 0.752, z + 0.004], [s * 0.034, 0.738, z], [s * 0.02, 0.722, z + 0.004], [0, 0.735, z]], () => 0.0055, 5, nb(4, 6, 10, 18), MAT.TEINTE, TEINT.t, 0.6, [0, 1, 0], () => [TRAME.UNIE, 1, 0], [0.02, 0.15])
}

/**
 * La coiffure des vieux dieux de pierre, que les sculpteurs refont encore par respect :
 * des ondes au peigne, trois rangs d'escargots sur le front, des mèches perlées qui
 * tombent devant l'épaule, une barbe en bêche.
 */
function archaique(m: Maillage, k: Crane): void {
  const ton = (v: number): Teinte => [v, v, v]
  const { sur } = k
  const bord = (a: number) => LISIERE(abs(a) * (180 / PI))[0]
  // une pierre de carrefour n'est pas un dieu de temple : les rangs se comptent selon la finesse
  const onde = (a: number, w: number) => sin(w * nb(30, 38, 46, 46) + 0.9 * sin(a * 5))
  nappe(m, nb(18, 30, 44, 60), nb(9, 15, 18, 30), (u, w) => {
    const a = (u * 2 - 1) * PI
    return gonfler(sur(a, mix(bord(a), 1.2, sin((w * PI) / 2) ** 0.92)), 0.011 * lisse(-0.02, 0.2, w) + 0.0024 * onde(a, w))
  }, { mat: MAT.UNI, boucle: true, uv: [0.3, 0.2], t: (u, w) => ton(134 + 38 * onde((u * 2 - 1) * PI, w)) })
  // le bandeau, puis les escargots : une boule, et le trou du trépan au milieu
  tube(m, Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * TAU - PI; return gonfler(sur(a, mix(bord(a), 1.2, 0.46)), 0.0125) }), () => 0.0055, 4, nb(12, 24, 40, 40), MAT.UNI, ton(168))
  for (let r = 0; r < 3; r++) for (let i = 0; i < 15 - r; i++) {
    const a = (((i + 0.5) / (15 - r)) * 2 - 1) * 1.52
    const p = gonfler(sur(a, bord(a) + 0.001 + r * 0.0135), 0.0115 + r * 0.0022)
    const d = norm([p[0], (p[1] - 1.13) * 0.5, p[2] + 0.01])
    if (fin > 1) {
      m.sphere(p[0], p[1], p[2], 0.0089, MAT.UNI, ton(166 + (i % 3) * 8), 7)
      m.sphere(p[0] + d[0] * 0.0062, p[1] + d[1] * 0.0062, p[2] + d[2] * 0.0062, 0.0036, MAT.UNI, ton(84), 4)
    } else {
      // la même boule en dix-huit facettes : le trou du trépan n'est qu'un sommet sombre, au milieu
      const [x, y] = [norm([d[2], 0, -d[0]]), norm(cross(d, [d[2], 0, -d[0]]))]
      const en = (q: number, r1: number, h: number): V3 => [0, 1, 2].map((j) => p[j] + (x[j] * cos(q) + y[j] * sin(q)) * r1 + d[j] * h) as V3
      const o = m.sommet(en(0, 0, 0.0058), d, ton(70), 0, 0, MAT.UNI)
      for (const [r1, h, v] of [[0.0058, 0.0074, 190], [0.0092, -0.001, 128]]) for (let j = 0; j < 7; j++) m.sommet(en((j / 6) * TAU, r1, h), norm(sub(en((j / 6) * TAU, r1, h > 0 ? 0.012 : 0.001), p)), ton(v), 0, 0, MAT.UNI)
      for (let j = 0; j < 6; j++) m.idx.push(o, o + 1 + j, o + 2 + j, o + 1 + j, o + 8 + j, o + 9 + j, o + 1 + j, o + 9 + j, o + 2 + j)
    }
  }
  const meche = (a: number, y: number) => 0.5 + 0.5 * sin(a * 25 + 1.7 * sin(y * 150))
  nappe(m, nb(16, 30, 40, 56), nb(8, 12, 18, 24), (u, w) => {
    const c = u * 2 - 1
    const a = c * 1.5
    const j = min(1, w / 0.42)
    const p = gonfler(k.peau(a, mix(JOUE(abs(a) * (180 / PI))[0], MENTON, j)), 0.0115 * lisse(-0.1, 0.35, w) * lisse(1.62, 1.2, abs(a)))
    const q = max(0, (w - 0.42) / 0.58)
    const y = p[1] - q * (0.082 - 0.034 * c * c)
    const e = 0.0034 * meche(a, y) * lisse(0, 0.2, w)
    return [p[0] * (1 - 0.42 * q ** 1.4) + sin(a) * e, y, mix(p[2], 0.101 - 0.045 * c * c, q ** 0.8) + cos(a) * e + 0.006 * sin(q * PI)]
  }, { mat: MAT.UNI, envers: true, uv: [0.3, 0.2], t: (u, w, p) => ton((96 + 84 * meche((u * 2 - 1) * 1.5, p[1])) * (w > 0.95 ? 0.7 : 1)) })
  // les mèches passent par-dessus l'arrondi de l'épaule : à chaque hauteur, leur distance à l'axe suffit à les en garder
  const tour = (x: number, r: number) => sqrt(max(0, r * r - x * x))
  // taillées court, elles s'arrêtent à l'épaule : trop peu de perles sur la poitrine, et l'on croirait des doigts
  if (fin < 2) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tube(m, [gonfler(sur(s * (1.75 + i * 0.3), 1.1), 0.008), [s * (0.076 - i * 0.004), 1.045, -0.012 - i * 0.02], [s * (0.08 - i * 0.006), 1.0, 0.008 - i * 0.03]], (u) => 0.0125 * (0.7 + 0.42 * abs(sin(u * PI * 4))), nb(4, 6, 6, 7), 12, MAT.UNI, (_, w) => ton(104 + 74 * abs(sin(w * PI * 4))), 0.85, [0, 0, 1])
  else for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tube(m, [gonfler(sur(s * (1.75 + i * 0.22), 1.1), 0.008), [s * (0.074 + i * 0.004), 1.045, -0.01 - i * 0.008], [s * (0.084 - i * 0.004), 1.006, 0.014 + i * 0.006], [s * (0.084 - i * 0.012), 0.982, tour(0.084 - i * 0.012, 0.106)], [s * (0.07 - i * 0.014), 0.956, tour(0.07 - i * 0.014, 0.108)], [s * (0.066 - i * 0.014), 0.905, 0.08]], (u) => 0.0078 * (0.72 + 0.4 * abs(sin(u * PI * 9))) * (1 - 0.3 * u), nb(4, 5, 6, 7), nb(9, 18, 27, 36), MAT.UNI, (_, w) => ton(112 + 66 * abs(sin(w * PI * 9))), 0.85, [0, 0, 1])
}
/** une tête de pierre, posée sur son cou en (x, y, z) : le visage des vivants, sans prunelle ni couleur */
export function sculpter(m: Maillage, x: number, y: number, z: number, k: number, mat: number, t: Teinte, h: { coiffure: Coupe2; barbe: Allure['barbe']; traits?: Partial<Traits>; archaique?: boolean }): void {
  const s = new Maillage(5)
  const v: Traits = { ...TRAITS, sourire: 0.9, ...h.traits }
  const g = tete(s, v, [200, 200, 200], [172, 172, 172], { rase: false, barbe: h.barbe })
  if (h.archaique) archaique(s, g)
  else chevelure(s, g, h.coiffure, [178, 178, 178], v, false)
  pilosite(s, g, h.barbe, [178, 178, 178], v.age)
  const c = courbe(buste({ femme: v.femme, K: 1, age: v.age }))
  colonne(s, [0.975, 0.99, 1.02, 1.05, 1.075].map((q): Coupe => [q, ...(c(q) as [number, number, number, number, number])]), 14, 5, { mat, t: [186, 186, 186] })
  const b = s.tampon()
  const f = new Float32Array(b.buffer)
  const n = new Int8Array(b.buffer)
  const de = m.n
  for (let i = 0; i < s.n; i++) {
    const o = i * PAS
    // le globe et les paupières se reconnaissent à leur matière : dans la pierre, l'œil est lisse
    const l = f[i * 8 + 5] > 30 ? 0.92 : borne((b[o + 16] + b[o + 17] + b[o + 18]) / 580, 0.42, 1.06)
    m.sommet([x + f[i * 8] * k, y + (f[i * 8 + 1] - 0.985) * k, z + f[i * 8 + 2] * k], [n[o + 12] / 127, n[o + 13] / 127, n[o + 14] / 127], teinter(t, l), (f[i * 8] + f[i * 8 + 2]) * k, f[i * 8 + 1] * k, mat)
  }
  for (const i of s.idx) m.idx.push(de + i)
}
/** remet un modèle humain à l'endroit, et rend au corps ce qu'on lui a posé sans dire quel os le porte */
export function incarner(m: Maillage, force = false): Maillage {
  const b = m.tampon()
  let vif = force
  for (let i = 0; i < m.n && !vif; i++) vif = b[i * PAS + 29] >= OS.TRONC
  if (!vif) return m
  for (let i = 0; i < m.n; i++) if (b[i * PAS + 29] === 0) b[i * PAS + 29] = OS.TRONC
  for (let i = 0; i < m.idx.length; i += 3) [m.idx[i + 1], m.idx[i + 2]] = [m.idx[i + 2], m.idx[i + 1]]
  return m
}

export function belier(): Maillage {
  const m = new Maillage(6)
  for (const x of [-0.6, 0.6])
    for (const z of [-1.1, 1.1]) {
      m.poutre([x, 0.3, z], [x, 1.5, z], 0.07, MAT.BOIS, C.bois)
      m.poutre([x * 1.05, 0.3, z], [x * 1.3, 0.3, z], 0.3, MAT.BOIS, C.boisSombre, 12)
    }
  m.poutre([0, 0.85, -1.7], [0, 0.85, 1.9], 0.17, MAT.BOIS, C.boisClair, 8)
  m.poutre([0, 0.85, 1.8], [0, 0.85, 2.3], 0.22, MAT.BRONZE, C.bronze, 8, 0.12)
  m.dans(0, 1.45, 0, Math.PI / 2, () => m.toit(0, 0, 0, 3, 1.4, 0.55, MAT.BOIS, C.bois, C.boisSombre, MAT.BOIS, 0.15))
  return m
}

export function fleche(): Maillage {
  const m = new Maillage(4)
  m.poutre([0, 0, -0.4], [0, 0, 0.35], 0.02, MAT.BOIS, C.boisClair, 4)
  m.poutre([0, 0, 0.35], [0, 0, 0.5], 0.04, MAT.BRONZE, C.bronze, 4, 0.002)
  return m
}
