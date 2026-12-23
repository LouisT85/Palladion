import { C, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, dot, mix, norm, sub, type V3 } from '../maths'
import { nappe, tube } from '../personnages'

/*
 * ═══════════════════════════════ L'ORNEMANISTE ═══════════════════════════════
 *
 * Ce qui fait qu'une corniche en est une : des profils, pas des boîtes. Une
 * moulure est un trait de quelques points poussé le long d'un mur ; la lumière
 * fait le reste. Rien ici ne tire au sort dans la graine d'un édifice : on peut
 * orner un mur sans déplacer les amphores qui le suivent.
 */

const { PI, abs, cos, hypot, max, min, sin } = Math
const TAU = PI * 2
const nuer = (t: Teinte, k: number): Teinte => [min(255, t[0] * k), min(255, t[1] * k), min(255, t[2] * k)]

/** un profil : débord, hauteur, de bas en haut */
export type Profil = readonly (readonly [number, number])[]
/** un profil poussé autour d'un rectangle `w` × `d`, d'onglet aux quatre angles ; `cotes` en épargne */
export function moulure(m: Maillage, x: number, y: number, z: number, w: number, d: number, p: Profil, mat: number, t: Teinte | ((i: number) => Teinte), cotes = 15): void {
  for (let k = 0; k < 4; k++) {
    if (!(cotes & (1 << k))) continue
    const [l, e] = k % 2 ? [d / 2, w / 2] : [w / 2, d / 2]
    m.dans(x, y, z, (k * PI) / 2, () => {
      for (let i = 0; i < p.length - 1; i++) {
        const [[o0, h0], [o1, h1]] = [p[i], p[i + 1]]
        if (o0 === o1 && h0 === h1) continue
        m.quad([-l - o0, h0, e + o0], [l + o0, h0, e + o0], [l + o1, h1, e + o1], [-l - o1, h1, e + o1], mat, typeof t === 'function' ? t(i) : t, k * 1.7, h0)
      }
    })
  }
}
/** la cimaise d'une corniche, sur une hauteur `h` et un débord `o` : filet, doucine, listel */
export const cimaise = (o: number, h: number, de = 0): Profil => [[de, 0], [de + o * 0.16, h * 0.02], [de + o * 0.16, h * 0.16], [de + o * 0.3, h * 0.34], [de + o * 0.62, h * 0.52], [de + o * 0.86, h * 0.66], [de + o * 0.94, h * 0.8], [de + o, h * 0.82], [de + o, h], [de, h]]

/** un quadrilatère dont la face regarde vers `v`, dans quelque ordre qu'on en donne les coins */
export function face(m: Maillage, a: V3, b: V3, c: V3, d: V3, v: V3, mat: number, t: Teinte): void {
  if (dot(cross(sub(b, a), sub(d, a)), v) >= 0) m.quad(a, b, c, d, mat, t)
  else m.quad(b, a, d, c, mat, t)
}
/**
 * La corniche rampante d'un fronton : `p` donne la hauteur au-dessus du rampant
 * et l'avancée, de dessous en dessus. Les deux pans se coupent d'aplomb au faîte.
 */
export function rampant(m: Maillage, x: number, l: number, y: number, h: number, z: number, p: Profil, mat: number, t: (i: number) => Teinte, devant = 1): void {
  for (const s of [-1, 1]) for (let i = 0; i < p.length - 1; i++) {
    const [a, b] = [p[i], p[i + 1]]
    const en = (u: number, [e, o]: readonly [number, number]): V3 => [x + s * l * (1 - u), y + h * u + e, z + devant * o]
    face(m, en(0, a), en(1, a), en(1, b), en(0, b), [0, a[1] - b[1], devant * (b[0] - a[0])], mat, t(i))
  }
}

/** le triglyphe : trois montants chanfreinés et leur bandeau, taillés d'un trait, face à +Z */
export function glyphes(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, e = 0.045): void {
  const P: [number, number][] = [[-0.5, 0], [-0.42, 1], [-0.25, 1], [-0.17, 0.12], [-0.09, 1], [0.09, 1], [0.17, 0.12], [0.25, 1], [0.42, 1], [0.5, 0]]
  const hb = h * 0.86
  for (let i = 0; i < 9; i++) {
    const [[u0, e0], [u1, e1]] = [P[i], P[i + 1]]
    m.quad([x + u0 * w, y, z + e0 * e], [x + u1 * w, y, z + e1 * e], [x + u1 * w, y + hb, z + e1 * e], [x + u0 * w, y + hb, z + e0 * e], MAT.ENDUIT, e0 === e1 ? t : nuer(t, 0.55))
  }
  m.boite(x, y + hb, z + e * 0.55, w * 1.06, h - hb, e * 1.3, MAT.ENDUIT, nuer(t, 1.08), true)
}
/** les gouttes sous la règle ou sous un mutule : autant de petites chevilles de bois devenues pierre */
export function gouttes(m: Maillage, x: number, y: number, z: number, w: number, nb: number, r: number, t: Teinte, rangs = 1, pas = 0.05): void {
  for (let j = 0; j < rangs; j++) for (let i = 0; i < nb; i++) {
    const [u, v] = [x - w / 2 + (w * (i + 0.5)) / nb, z - j * pas]
    const [a, b, h] = [r * 0.7, r, r * 2]
    m.quad([u - b, y - h, v + b], [u + b, y - h, v + b], [u + a, y, v + a], [u - a, y, v + a], MAT.MARBRE, t)
    m.quad([u + b, y - h, v + b], [u + b, y - h, v - b], [u + a, y, v - a], [u + a, y, v + a], MAT.MARBRE, t)
    m.quad([u - b, y - h, v - b], [u - b, y - h, v + b], [u - a, y, v + a], [u - a, y, v - a], MAT.MARBRE, t)
    m.quad([u - b, y - h, v - b], [u + b, y - h, v - b], [u + b, y - h, v + b], [u - b, y - h, v + b], MAT.MARBRE, nuer(t, 0.7))
  }
}

/** une feuille ou un pétale en relief, nervuré : du talon `a` à la pointe `b`, large de `w`, bombé vers `n` */
export function petale(m: Maillage, a: V3, b: V3, w: number, n: V3, creux: number, mat: number, t: Teinte): void {
  const d = sub(b, a)
  const c = norm(cross(n, d))
  const en = (u: number, v: number, e: number): V3 => [a[0] + d[0] * u + c[0] * v + n[0] * e, a[1] + d[1] * u + c[1] * v + n[1] * e, a[2] + d[2] * u + c[2] * v + n[2] * e]
  // une seule épaisseur : vu de dos, le nuanceur retourne la normale
  const o = m.sommet(en(0.6, 0, creux), n, nuer(t, 1.12), 0, 0, mat)
  const P: [number, number][] = [[0, -0.28], [0.36, -0.86], [0.68, -1], [0.9, -0.55], [1, 0], [0.9, 0.55], [0.68, 1], [0.36, 0.86], [0, 0.28]]
  for (const [u, v] of P) m.sommet(en(u, (v * w) / 2, 0), norm([n[0] + c[0] * v * 0.7, n[1] + c[1] * v * 0.7, n[2] + c[2] * v * 0.7]), nuer(t, 0.8), u, v * w, mat)
  for (let i = 0; i < P.length; i++) m.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % P.length))
}
/** la palmette grecque : deux crosses affrontées, un cœur, un éventail de pétales ; `k` est sa hauteur */
export function palmette(m: Maillage, x: number, y: number, z: number, k: number, mat: number, t: Teinte, t2: Teinte = t, nb = 9): void {
  m.dans(x, y, z, 0, () => {
    for (let i = 0; i < nb; i++) {
      const u = i - (nb - 1) / 2
      const b = (u / ((nb - 1) / 2)) * 1.5
      const l = 0.72 - 0.2 * abs(u / (nb / 2)) ** 1.6
      // les pointes se recourbent vers l'avant, comme une plume
      petale(m, [sin(b) * 0.07, 0.24 + cos(b) * 0.07, 0], [sin(b) * l * 0.92, 0.26 + cos(b) * l, 0.06], 0.15 + (abs(u) < 0.5 ? 0.03 : 0), [0, 0, 1], 0.05, mat, i % 2 ? t2 : t)
    }
    for (const s of [-1, 1]) tube(m, Array.from({ length: 10 }, (_, i): V3 => {
      const q = i / 9
      const a = -0.6 + q * 5.2
      const r = 0.17 * (1 - 0.72 * q)
      return [s * (0.2 + cos(a) * r - 0.02), 0.13 + sin(a) * r, 0.01]
    }), (q) => 0.03 * (1 - 0.35 * q), 4, 11, mat, t)
    m.sphere(0, 0.26, 0.02, 0.075, mat, t2, 8)
    m.boite(0, 0, 0, 0.5, 0.05, 0.14, mat, t)
  }, k)
}
/** une rosace d'`nb` pétales, face à +Z */
export function rosace(m: Maillage, x: number, y: number, z: number, r: number, nb: number, mat: number, t: Teinte, coeur: Teinte = C.or): void {
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * TAU
    petale(m, [x + sin(a) * r * 0.2, y + cos(a) * r * 0.2, z], [x + sin(a) * r, y + cos(a) * r, z + r * 0.05], r * (4.6 / nb), [0, 0, 1], r * 0.12, mat, t)
  }
  m.sphere(x, y, z + r * 0.05, r * 0.22, MAT.BRONZE, coeur, 7)
}
/** le bucrane : un crâne de bœuf sculpté, ses cornes et son ruban */
export function bucrane(m: Maillage, x: number, y: number, z: number, k: number, t: Teinte): void {
  m.dans(x, y, z, 0, () => {
    nappe(m, 10, 6, (u, v) => {
      const a = (u - 0.5) * PI
      const w = mix(0.3, 0.13, v ** 0.8) + 0.05 * Math.exp(-(((v - 0.25) / 0.16) ** 2))
      return [-sin(a) * w, mix(-0.5, 0.42, 1 - v), cos(a) * (0.17 - 0.06 * v) - (abs(abs(a) - 0.75) < 0.4 && abs(v - 0.3) < 0.14 ? 0.07 : 0)]
    }, { mat: MAT.MARBRE, envers: true, t: (u, v) => (abs(abs(u - 0.5) * PI - 0.75) < 0.4 && abs(v - 0.3) < 0.12 ? nuer(t, 0.45) : t) })
    for (const s of [-1, 1]) {
      tube(m, [[s * 0.22, 0.34, 0.06], [s * 0.45, 0.36, 0.08], [s * 0.6, 0.5, 0.06], [s * 0.6, 0.66, 0.04]], (q) => 0.062 * (1 - 0.8 * q), 5, 6, MAT.MARBRE, nuer(t, 0.9))
      tube(m, [[s * 0.5, 0.42, 0.1], [s * 0.54, 0.1, 0.08], [s * 0.44, -0.22, 0.06]], () => 0.03, 4, 4, MAT.UNI, [150, 60, 42])
    }
  }, k)
}
/** une guirlande de feuillage entre deux clous, `f` est sa flèche */
export function guirlande(m: Maillage, a: V3, b: V3, f: number, r: number, t: Teinte, ruban: Teinte | null = C.rouge, nb = 14): void {
  const en = (u: number): V3 => [mix(a[0], b[0], u), mix(a[1], b[1], u) - 4 * f * u * (1 - u), mix(a[2], b[2], u)]
  const lg = hypot(...sub(b, a))
  tube(m, [0, 0.2, 0.4, 0.6, 0.8, 1].map(en), (u) => r * (0.35 + 0.35 * sin(u * PI)), 5, 8, MAT.UNI, nuer(t, 0.6))
  for (let i = 0; i < nb; i++) {
    const p = en((i + 0.4) / nb)
    for (let k = 0; k < 3; k++) {
      const g = k * 2.1 + i * 1.3
      petale(m, p, [p[0] + ((b[0] - a[0]) / lg) * r * 1.8, p[1] + cos(g) * r * 1.5, p[2] + r * 0.4 + sin(g) * r * 0.8], r * 0.9, norm([0, cos(g) * 0.5, 1]), r * 0.12, MAT.UNI, nuer(t, 0.75 + ((i * 7 + k * 5) % 6) * 0.09))
    }
  }
  if (ruban) for (const p of [a, b]) for (const s of [-1, 1]) m.panneau([[p[0] + s * 0.02, p[1] - r * 5, p[2] + 0.02], [p[0] + s * 0.07, p[1] - r * 4.6, p[2] + 0.02], [p[0] + s * 0.02, p[1], p[2] + 0.03], [p[0] - s * 0.02, p[1], p[2] + 0.03]], [[0, 0], [0.1, 0], [0.1, 0.4], [0, 0.4]], [0, 0, 1], MAT.TISSU, ruban, [60, 60, 0, 0])
}
/** la couronne de laurier des dédicaces, face à +Z */
export function laurier(m: Maillage, x: number, y: number, z: number, r: number, mat: number, t: Teinte): void {
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const a = s * (0.25 + i * 0.35) + PI
    const p: V3 = [x + sin(a) * r, y + cos(a) * r, z]
    for (const e of [-0.45, 0.5]) petale(m, p, [p[0] - s * cos(a + e * s) * r * 0.42, p[1] + s * sin(a + e * s) * r * 0.42, z + 0.01], r * 0.17, [0, 0, 1], r * 0.05, mat, t)
  }
}

/** le chapiteau ionique : quatre crosses, l'échine à oves, l'abaque ; posé en (x, y, z) sur un fût de rayon `r` */
export function ionique(m: Maillage, x: number, y: number, z: number, r: number, mat: number, t: Teinte): void {
  m.dans(x, y, z, 0, () => {
    m.tour(0, 0, 0, [[0.98, 0], [1.08, 0.08], [1.0, 0.16], [1.24, 0.42], [1.2, 0.5]], 14, mat, t)
    for (const s of [-1, 1]) {
      // le coussin roule d'une face à l'autre
      m.poutre([s * 1.22, 0.3, -0.92], [s * 1.22, 0.3, 0.92], 0.4, mat, nuer(t, 0.9), 9)
      for (const f of [-1, 1]) {
        tube(m, Array.from({ length: 13 }, (_, i): V3 => {
          const a = PI / 2 - s * (i / 12) * TAU * 1.6
          const q = mix(0.52, 0.1, (i / 12) ** 0.8)
          return [s * 1.22 + cos(a) * q, 0.3 + sin(a) * q, f * 0.98]
        }), (u) => 0.085 * (1 - 0.4 * u), 4, 15, mat, t)
        m.sphere(s * 1.22, 0.3, f * 0.98, 0.1, MAT.BRONZE, C.or, 6)
      }
    }
    for (const f of [-1, 1]) m.boite(0, 0.72, f * 0.98, 2.5, 0.13, 0.15, mat, t, true)
    m.boite(0, 0.84, 0, 2.7, 0.17, 2.3, mat, nuer(t, 1.03), true)
  }, r)
}
/** le rang d'oves entre les deux crosses : du dernier fin, on ne le voit que de près */
export function oves(m: Maillage, x: number, y: number, z: number, r: number, mat: number, t: Teinte): void {
  for (const f of [-1, 1]) for (let i = -2; i <= 2; i++) m.sphere(x + i * 0.33 * r, y + 0.44 * r, z + f * 1.06 * r, 0.15 * r, mat, nuer(t, 1.05), 6, 0.2 * r)
}

/** la grecque : un méandre peint en bande, de `x0` à `x1`, haut de `h`, face à +Z */
export function grecque(m: Maillage, x0: number, x1: number, y: number, z: number, h: number, t: Teinte): void {
  const nb = max(1, Math.round((x1 - x0) / (h * 1.25)))
  const [l, e] = [(x1 - x0) / nb, h * 0.13]
  const trait = (a: number, b: number, c: number, d: number) => m.quad([a, y + c, z], [b, y + c, z], [b, y + d, z], [a, y + d, z], MAT.UNI, t)
  trait(x0, x1, 0, e)
  trait(x0, x1, h - e, h)
  for (let i = 0; i < nb; i++) {
    const g = x0 + i * l
    trait(g + l * 0.06, g + l * 0.06 + e, e, h * 0.78)
    trait(g + l * 0.06, g + l * 0.8, h * 0.78 - e, h * 0.78)
    trait(g + l * 0.8 - e, g + l * 0.8, h * 0.3, h * 0.78 - e)
    trait(g + l * 0.36, g + l * 0.8 - e, h * 0.3, h * 0.3 + e)
    trait(g + l * 0.36, g + l * 0.36 + e, h * 0.3 + e, h * 0.56)
  }
}
/** la frise de vagues qui courent */
export function postes(m: Maillage, x0: number, x1: number, y: number, z: number, h: number, t: Teinte): void {
  const nb = max(1, Math.round((x1 - x0) / (h * 1.5)))
  const l = (x1 - x0) / nb
  m.quad([x0, y, z], [x1, y, z], [x1, y + h * 0.2, z], [x0, y + h * 0.2, z], MAT.UNI, t)
  for (let i = 0; i < nb; i++) {
    const g = x0 + i * l
    const P: [number, number][] = [[0, 0.2], [1, 0.2], [0.86, 0.5], [0.84, 0.72], [0.94, 0.8], [1.04, 0.7], [0.98, 0.92], [0.8, 1], [0.6, 0.9], [0.4, 0.6], [0.2, 0.34]]
    const o = m.sommet([g + l * 0.7, y + h * 0.5, z], [0, 0, 1], t, 0, 0, MAT.UNI)
    for (const [u, v] of P) m.sommet([g + u * l, y + v * h, z], [0, 0, 1], t, 0, 0, MAT.UNI)
    for (let k = 0; k < P.length; k++) m.idx.push(o, o + 1 + k, o + 1 + ((k + 1) % P.length))
  }
}

/** les lettres de la pierre, en traits dans une case de 1 × 1 : l'alphabet des Ioniens, sans rondeurs ou presque */
const LETTRES: Record<string, number[][]> = {
  Α: [[0, 0, 0.4, 1], [0.8, 0, 0.4, 1], [0.16, 0.4, 0.64, 0.4]], Β: [[0, 0, 0, 1], [0, 1, 0.5, 0.75], [0.5, 0.75, 0, 0.5], [0, 0.5, 0.6, 0.25], [0.6, 0.25, 0, 0]],
  Δ: [[0, 0, 0.4, 1], [0.8, 0, 0.4, 1], [0, 0, 0.8, 0]], Ε: [[0, 0, 0, 1], [0, 1, 0.55, 1], [0, 0.5, 0.45, 0.5], [0, 0, 0.55, 0]], Η: [[0, 0, 0, 1], [0.7, 0, 0.7, 1], [0, 0.5, 0.7, 0.5]],
  Θ: [[0.4, 0, 0, 0.5], [0, 0.5, 0.4, 1], [0.4, 1, 0.8, 0.5], [0.8, 0.5, 0.4, 0], [0.3, 0.5, 0.5, 0.5]], Ι: [[0.1, 0, 0.1, 1]], Κ: [[0, 0, 0, 1], [0, 0.5, 0.6, 1], [0, 0.5, 0.6, 0]], Λ: [[0, 0, 0.4, 1], [0.8, 0, 0.4, 1]],
  Μ: [[0, 0, 0.1, 1], [0.1, 1, 0.45, 0.35], [0.45, 0.35, 0.8, 1], [0.8, 1, 0.9, 0]], Ν: [[0, 0, 0, 1], [0, 1, 0.7, 0], [0.7, 0, 0.7, 1]], Ο: [[0.4, 0, 0, 0.5], [0, 0.5, 0.4, 1], [0.4, 1, 0.8, 0.5], [0.8, 0.5, 0.4, 0]],
  Π: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0.7, 1, 0.7, 0.2]], Ρ: [[0, 0, 0, 1], [0, 1, 0.5, 0.75], [0.5, 0.75, 0, 0.5]], Σ: [[0.6, 1, 0, 1], [0, 1, 0.4, 0.5], [0.4, 0.5, 0, 0], [0, 0, 0.6, 0]],
  Τ: [[0.4, 0, 0.4, 1], [0, 1, 0.8, 1]], Υ: [[0.4, 0, 0.4, 0.5], [0.4, 0.5, 0, 1], [0.4, 0.5, 0.8, 1]], Φ: [[0.4, 0, 0.4, 1], [0.4, 0.25, 0.05, 0.5], [0.05, 0.5, 0.4, 0.75], [0.4, 0.75, 0.75, 0.5], [0.75, 0.5, 0.4, 0.25]], Χ: [[0, 0, 0.7, 1], [0, 1, 0.7, 0]], Ω: [[0, 0, 0.25, 0], [0.25, 0, 0, 0.55], [0, 0.55, 0.4, 1], [0.4, 1, 0.8, 0.55], [0.8, 0.55, 0.55, 0], [0.55, 0, 0.8, 0]],
}
/** une dédicace gravée puis rougie : des lignes de lettres hautes de `h`, centrées en x, la première en `y` */
export function graver(m: Maillage, x: number, y: number, z: number, h: number, lignes: string[], t: Teinte = C.rouge): void {
  lignes.forEach((l, j) => {
    const pas = h * 1.12
    let u = x - (l.length * pas) / 2
    const b = y - j * h * 1.75 - h
    for (const c of l) {
      for (const [x0, y0, x1, y1] of LETTRES[c] ?? []) {
        const d = norm([x1 - x0, y1 - y0, 0])
        const [nx, ny] = [-d[1] * h * 0.07, d[0] * h * 0.07]
        const [p, q]: V3[] = [[u + x0 * h, b + y0 * h, z], [u + x1 * h, b + y1 * h, z]]
        m.quad([p[0] - nx, p[1] - ny, z], [q[0] - nx, q[1] - ny, z], [q[0] + nx, q[1] + ny, z], [p[0] + nx, p[1] + ny, z], MAT.UNI, t)
      }
      u += pas
    }
  })
}
/** les mêmes, quand elles sont trop petites pour qu'on les lise : un tiret par mot */
export function lignes(m: Maillage, x: number, y: number, z: number, w: number, nb: number, pas: number, t: Teinte): void {
  for (let i = 0; i < nb; i++) for (let u = 0, k = 0; u < w - 0.03; k++) {
    const l = min(w - u, w * (0.12 + ((i * 5 + k * 7) % 5) * 0.035))
    m.quad([x - w / 2 + u, y - i * pas, z], [x - w / 2 + u + l, y - i * pas, z], [x - w / 2 + u + l, y - i * pas + pas * 0.42, z], [x - w / 2 + u, y - i * pas + pas * 0.42, z], MAT.UNI, t)
    u += l + w * 0.03
  }
}

/** une lampe à huile pendue à trois chaînes : le crochet est en (x, y, z), la coupe `l` plus bas ; la flamme est à qui l'allume */
export function suspension(m: Maillage, x: number, y: number, z: number, l: number, k = 1): V3 {
  const b = y - l
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4
    m.poutre([x + sin(a) * 0.15 * k, b + 0.06 * k, z + cos(a) * 0.15 * k], [x, y - 0.03, z], 0.006, MAT.BRONZE, C.bronze, 3)
    m.sphere(x + sin(a) * 0.155 * k, b + 0.06 * k, z + cos(a) * 0.155 * k, 0.02 * k, MAT.BRONZE, C.or, 5)
  }
  m.tour(x, b - 0.05 * k, z, [[0, -0.035 * k], [0.035 * k, -0.02 * k], [0.05 * k, 0.01 * k], [0.13 * k, 0.05 * k], [0.165 * k, 0.1 * k], [0.15 * k, 0.11 * k], [0.12 * k, 0.07 * k], [0, 0.06 * k]], 12, MAT.BRONZE, C.bronze)
  m.sphere(x, y - 0.03, z, 0.02, MAT.BRONZE, C.bronze, 5)
  return [x, b + 0.02 * k, z]
}
/** un tapis tissé jeté sur un parapet ou pendu : large de `w`, il tombe de `h`, face à +Z */
export function tapis(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, t2: Teinte, selle = 0): void {
  const N = 6
  // [montée, avancée] du bord qui pend derrière à la frange de devant
  const P: [number, number][] = selle ? [[-h * 0.35, -selle], [0.012, -selle], [0.02, 0], [-h * 0.12, 0.012], [-h * 0.3, 0.014], [-h * 0.7, 0.02], [-h * 0.88, 0.018], [-h, 0.024]] : [[0, 0], [-h * 0.12, 0.004], [-h * 0.3, 0.01], [-h * 0.7, 0.016], [-h * 0.88, 0.012], [-h, 0.02]]
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < N; i++) {
    const en = (u: number, [e, o]: [number, number]): V3 => [x - w / 2 + (u * w) / N, y + e, z + o + 0.012 * sin(u * 2.2) * (e < 0 ? 1 : 0)]
    const bord = i === 0 || i === N - 1 || j === P.length - 2 || j === P.length - 6
    m.quad(en(i, P[j + 1]), en(i + 1, P[j + 1]), en(i + 1, P[j]), en(i, P[j]), MAT.TISSU, bord ? t2 : (i + j) % 2 ? t : nuer(t, 0.84))
  }
  // le losange du milieu, et les franges nouées
  const [yc, zc] = [y - h * 0.5, z + 0.03]
  m.quad([x - w * 0.2, yc, zc], [x, yc - h * 0.16, zc], [x + w * 0.2, yc, zc], [x, yc + h * 0.16, zc], MAT.UNI, t2)
  m.quad([x - w * 0.1, yc, zc + 0.003], [x, yc - h * 0.08, zc + 0.003], [x + w * 0.1, yc, zc + 0.003], [x, yc + h * 0.08, zc + 0.003], MAT.UNI, nuer(t, 0.7))
  for (let i = 0; i < 12; i++) {
    const u = x - w / 2 + ((i + 0.5) * w) / 12
    m.quad([u - 0.008, y - h - 0.05, z + 0.024], [u + 0.008, y - h - 0.05, z + 0.024], [u + 0.012, y - h, z + 0.024], [u - 0.012, y - h, z + 0.024], MAT.UNI, t2)
  }
}
/** le drap mis à l'air sur un garde-corps, face à +Z : il plie sur la barre et tombe en tuyaux, l'ourlet de travers */
export function drap(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, t2: Teinte): void {
  // de l'ourlet de derrière à celui de devant, par-dessus la barre
  const P: [number, number, number][] = [[-h * 0.5, -0.07, 1], [-h * 0.2, -0.062, 0.6], [0.012, -0.05, 0.15], [0.026, 0, 0], [0.012, 0.05, 0.15], [-h * 0.22, 0.062, 0.6], [-h * 0.56, 0.072, 1], [-h * 0.84, 0.075, 1.15], [-h * 0.92, 0.075, 1.2], [-h, 0.076, 1.25]]
  for (const [de, a, c] of [[0, 7, t], [7, 8, t2], [8, 9, t]] as [number, number, Teinte][])
    nappe(m, 22, a - de, (u, _v, _i, j) => {
      const [e, p, k] = P[de + j]
      const q = u * TAU * 3.4 + sin(u * 9) * 0.6
      const pli = (0.5 + 0.5 * sin(q)) ** 1.6
      // les plis mangent un peu de largeur, et le coin qu'on a mal tiré pend plus bas
      return [x + (u - 0.5) * w * (1 - k * 0.07) + cos(q) * 0.012 * k, y + e + (e < 0 ? (u - 0.35) * e * 0.13 : 0), z + p + (p < 0 ? -1 : 1) * pli * 0.05 * k]
    }, { mat: MAT.TISSU, t: (u) => nuer(c, 0.84 + 0.2 * (0.5 + 0.5 * sin(u * TAU * 3.4 + sin(u * 9) * 0.6))), uv: [w, h] })
}
/** la nappe d'un étal : elle tombe droit, à peine froncée, un liseré tissé près du bord. Face à +Z, `y` au plateau */
export function nappage(m: Maillage, w: number, y: number, z: number, h: number, t: Teinte, t2: Teinte): void {
  const q = (u: number) => sin(u * 31) * 0.6 + sin(u * 17 + 1) * 0.4
  for (const [v0, v1, c] of [[0, 0.76, t], [0.76, 0.86, t2], [0.86, 1, t]] as [number, number, Teinte][])
    nappe(m, 20, 1, (u, v) => {
      const k = mix(v1, v0, v)
      return [(u - 0.5) * w, y - h * k * (1 + 0.05 * q(u) * k), z + 0.012 + q(u) * 0.016 * k]
    }, { mat: MAT.TISSU, t: (u) => nuer(c, 0.94 + 0.07 * q(u)), uv: [w * 0.4, h * 0.4] })
}
/** ce qui sèche sous l'auvent : une tresse d'ail, des oignons ou un bouquet de thym */
export function botte(m: Maillage, x: number, y: number, z: number, quoi: number): void {
  m.poutre([x, y, z], [x, y - 0.12, z + 0.02], 0.006, MAT.UNI, C.boisSombre, 3)
  if (quoi === 2) return void Array.from({ length: 22 }, (_, i) => petale(m, [x, y - 0.1, z + 0.02], [x + sin(i * 2.4) * (0.05 + (i % 4) * 0.018), y - 0.31 - (i % 5) * 0.022, z + 0.03 + cos(i * 2.4) * 0.05], 0.017, [0, 0, 1], 0.006, MAT.UNI, nuer([112, 118, 74], 0.62 + (i % 4) * 0.13)))
  for (let i = 0; i < 9; i++) m.sphere(x + (i % 2 ? 0.032 : -0.032), y - 0.13 - i * 0.035, z + 0.035 + (i % 3) * 0.008, 0.036 - i * 0.0012, MAT.UNI, quoi ? nuer([150, 84, 52], 0.85 + (i % 3) * 0.12) : nuer([206, 192, 164], 0.84 + (i % 3) * 0.07), 6)
}
/**
 * Ce qui fait qu'un marchand n'est pas son voisin, dans le repère de l'étal : les
 * poissons sur leur lit de feuilles, les pains, les étoffes en rouleaux ou la vaisselle.
 */
export function etalage(m: Maillage, quoi: number, t: Teinte): void {
  const y = 0.72
  if (quoi === 0) {
    // la marée du matin
    for (let i = 0; i < 9; i++) petale(m, [-0.1 + (i % 5) * 0.2, y, -0.14 + (i % 2) * 0.1], [-0.02 + (i % 5) * 0.2, y + 0.012, 0.1], 0.13, [0, 1, 0], 0.01, MAT.UNI, nuer([92, 116, 62], 0.8 + (i % 3) * 0.15))
    for (let i = 0; i < 7; i++) {
      const [x, z] = [-0.12 + i * 0.13, -0.08 + (i % 2) * 0.07]
      m.dans(x, y + 0.03, z, 0.25 + (i % 3) * 0.1, () => {
        m.poutre([0, 0, -0.1], [0, 0.004, 0.02], 0.012, MAT.BRONZE, [150, 160, 164], 7, 0.034)
        m.poutre([0, 0.004, 0.02], [0, 0, 0.11], 0.034, MAT.BRONZE, [168, 176, 178], 7, 0.01)
        for (const s of [-1, 1]) m.quad([0, 0.003, -0.09], [s * 0.035, 0.003, -0.15], [s * 0.012, 0.003, -0.135], [0, 0.003, -0.115], MAT.UNI, [118, 128, 132])
        for (const s of [-1, 1]) m.sphere(s * 0.018, 0.016, 0.075, 0.006, MAT.UNI, C.noir, 4)
      })
    }
  } else if (quoi === 1) {
    // les pains ronds fendus en croix, empilés
    for (let i = 0; i < 9; i++) {
      const [x, z, h] = i < 6 ? [-0.1 + (i % 3) * 0.24, -0.12 + Math.floor(i / 3) * 0.2, 0] : [0.02 + (i - 6) * 0.24, -0.02, 0.085]
      m.sphere(x, y + 0.035 + h, z, 0.105, MAT.UNI, nuer([196, 142, 78], 0.85 + ((i * 5) % 4) * 0.08), 9, 0.055)
      for (const b of [0.4, 1.97]) m.dans(x, y + h + 0.086, z, b, () => m.boite(0, 0, 0, 0.13, 0.008, 0.014, MAT.UNI, [128, 84, 42], true))
    }
  } else if (quoi === 2) {
    // les étoffes : des rouleaux couchés, une pièce dépliée sur le devant
    const T: Teinte[] = [t, [198, 170, 116], [86, 54, 78], [150, 62, 44], [74, 104, 122]]
    for (let i = 0; i < 5; i++) {
      const [x, h] = i < 3 ? [-0.12 + i * 0.26, 0.055] : [0.02 + (i - 3) * 0.26, 0.145]
      m.poutre([x, y + h, -0.26], [x + 0.03, y + h, 0.2], 0.056, MAT.TISSU, T[i], 10)
      m.poutre([x + 0.03, y + h, 0.2], [x + 0.03, y + h, 0.204], 0.05, MAT.TISSU, nuer(T[i], 0.72), 10)
    }
    tapis(m, -0.42, 0.735, 0.385, 0.42, 0.4, T[3], T[1])
  } else {
    // la vaisselle peinte, de la grande à la petite
    for (const [i, g] of (['cratere', 'lecythe', 'coupe', 'cratere', 'lecythe'] as const).entries()) vase(m, -0.12 + i * 0.19, y, -0.1 + (i % 2) * 0.16, 0.32 - (i % 3) * 0.03, g, i % 2 ? C.creme : C.argile, i % 2 ? [142, 63, 43] : C.noir)
    for (let i = 0; i < 6; i++) m.tour(0.98 - (i % 2) * 0.01, 0.03 + i * 0.028, 0.42, [[0.05, 0], [0.12, 0.02], [0.115, 0.026], [0.03, 0.012]], 10, MAT.UNI, nuer(C.argile, 0.86 + (i % 3) * 0.1))
  }
  // à la perche de devant, ce qui se vend au bout d'une ficelle, et la balance
  for (let i = 0; i < 3; i++) botte(m, -0.78 + i * 0.17, 1.6, 0.58, (i + quoi) % 3)
  const x = 0.62
  m.poutre([x, 1.58, 0.58], [x, 1.42, 0.58], 0.006, MAT.UNI, C.boisSombre, 3)
  m.poutre([x - 0.15, 1.43, 0.58], [x + 0.15, 1.41, 0.58], 0.009, MAT.BRONZE, C.bronze, 5)
  for (const s of [-1, 1]) {
    const h = 1.42 - s * 0.01
    for (let k = 0; k < 3; k++) m.poutre([x + s * 0.15, h, 0.58], [x + s * 0.15 + cos(k * 2.09) * 0.06, h - 0.2, 0.58 + sin(k * 2.09) * 0.06], 0.003, MAT.UNI, C.boisSombre, 3)
    m.tour(x + s * 0.15, h - 0.22, 0.58, [[0.02, 0], [0.066, 0.02], [0.06, 0.022], [0, 0.006]], 10, MAT.BRONZE, C.bronze)
  }
}
/** un vase tourné et peint : panse claire à figures noires ou l'inverse */
export function vase(m: Maillage, x: number, y: number, z: number, k: number, genre: 'cratere' | 'lecythe' | 'coupe' | 'pithos', t: Teinte, t2: Teinte): void {
  const P: Record<typeof genre, [number, number][]> = {
    cratere: [[0.16, 0], [0.17, 0.04], [0.08, 0.1], [0.2, 0.22], [0.3, 0.42], [0.3, 0.58], [0.27, 0.7], [0.36, 0.78], [0.33, 0.8], [0.24, 0.72], [0, 0.6]],
    lecythe: [[0.1, 0], [0.11, 0.03], [0.05, 0.08], [0.15, 0.2], [0.17, 0.5], [0.13, 0.6], [0.045, 0.68], [0.045, 0.82], [0.09, 0.94], [0.06, 0.95], [0, 0.85]],
    coupe: [[0.1, 0], [0.11, 0.02], [0.025, 0.05], [0.025, 0.12], [0.16, 0.17], [0.25, 0.26], [0.235, 0.265], [0.13, 0.19], [0, 0.18]],
    pithos: [[0.14, 0], [0.24, 0.1], [0.42, 0.45], [0.44, 0.72], [0.34, 0.98], [0.22, 1.08], [0.22, 1.12], [0.29, 1.16], [0.28, 1.2], [0.2, 1.16], [0.18, 1.05], [0, 0.9]],
  }
  const p = P[genre].map(([r, h]): [number, number] => [r * k, h * k])
  m.tour(x, y, z, p, genre === 'pithos' ? 16 : 13, MAT.UNI, t)
  const [y0, y1, r] = genre === 'cratere' ? [0.44, 0.58, 0.304] : genre === 'lecythe' ? [0.26, 0.48, 0.172] : genre === 'pithos' ? [0.56, 0.68, 0.449] : [0.2, 0.2, 0.2]
  if (y1 > y0) m.tour(x, y, z, [[r * k, y0 * k], [r * k * 1.004, ((y0 + y1) / 2) * k], [r * k, y1 * k]], 14, MAT.UNI, t2)
  if (genre === 'pithos') for (const h of [0.3, 0.84]) m.tour(x, y, z, [[(h < 0.5 ? 0.335 : 0.4) * k, h * k], [(h < 0.5 ? 0.37 : 0.405) * k, (h + 0.03) * k], [(h < 0.5 ? 0.37 : 0.385) * k, (h + 0.06) * k]], 16, MAT.UNI, nuer(t, 0.86))
  if (genre === 'cratere' || genre === 'coupe') for (const s of [-1, 1]) {
    const [a, b, c] = genre === 'cratere' ? [[0.27, 0.36], [0.42, 0.5], [0.33, 0.76]] : [[0.2, 0.2], [0.34, 0.25], [0.24, 0.26]]
    tube(m, [[x + s * a[0] * k, y + a[1] * k, z], [x + s * b[0] * k, y + b[1] * k, z], [x + s * c[0] * k, y + c[1] * k, z]], () => 0.022 * k, 4, 5, MAT.UNI, t2)
  }
}
/** un rouleau de papyrus, cacheté */
export function rouleau(m: Maillage, a: V3, b: V3, r: number, t: Teinte): void {
  m.poutre(a, b, r, MAT.UNI, t, 8)
  const c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  const d = norm(sub(b, a))
  m.poutre([c[0] - d[0] * 0.012, c[1] - d[1] * 0.012, c[2] - d[2] * 0.012], [c[0] + d[0] * 0.012, c[1] + d[1] * 0.012, c[2] + d[2] * 0.012], r * 1.12, MAT.UNI, C.rouge, 8)
}
/** une claire-voie, une claie : `n` lattes croisées dans un cadre, face à +Z */
export const croisillon = (m: Maillage, x0: number, x1: number, y0: number, y1: number, z: number, t: Teinte, n = 5): void => {
  const [w, h] = [x1 - x0, y1 - y0]
  for (let i = 1; i < n * 2; i++) for (const s of [-1, 1]) {
    // la diagonale est coupée au cadre
    const c = (i / n) * h
    const [ya, yb] = [max(0, c - h), min(h, c)]
    const xa = (v: number) => x0 + ((c - v) / h) * w
    const [p, q] = [xa(ya), xa(yb)]
    const g = (v: number) => (s > 0 ? v : x0 + x1 - v)
    m.poutre([g(p), y0 + ya, z + s * 0.006], [g(q), y0 + yb, z + s * 0.006], 0.011, MAT.BOIS, t, 4)
  }
}
