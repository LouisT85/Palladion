/*
 * Le strict nécessaire d'algèbre pour la vue 3D. Matrices en colonnes, comme
 * WebGL les attend ; repère main droite, Y vers le haut, Z vers le sud (donc
 * vers le joueur, qui regarde le village depuis la mer comme sur la carte).
 */
/** mène à son terme, d'un trait, un ouvrage qui sait s'étaler sur plusieurs images */
export function dUnTrait<T>(g: Generator<unknown, T>): T {
  for (;;) {
    const e = g.next()
    if (e.done) return e.value
  }
}

export type V3 = [number, number, number]
export type M4 = Float32Array

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1))
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const borne = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
/** interpolation lissée ; accepte a > b, comme son homonyme GLSL ne le garantit pas */
export function lisse(a: number, b: number, v: number): number {
  const t = borne((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export function perspective(fovy: number, ratio: number, n: number, f: number): M4 {
  const k = 1 / Math.tan(fovy / 2)
  const m = new Float32Array(16)
  m[0] = k / ratio
  m[5] = k
  m[10] = (f + n) / (n - f)
  m[11] = -1
  m[14] = (2 * f * n) / (n - f)
  return m
}

export function ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
  const m = new Float32Array(16)
  m[0] = 2 / (r - l)
  m[5] = 2 / (t - b)
  m[10] = -2 / (f - n)
  m[12] = -(r + l) / (r - l)
  m[13] = -(t + b) / (t - b)
  m[14] = -(f + n) / (f - n)
  m[15] = 1
  return m
}

export function regarder(oeil: V3, cible: V3, haut: V3 = [0, 1, 0]): M4 {
  const z = norm(sub(oeil, cible))
  const x = norm(cross(haut, z))
  const y = cross(z, x)
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, oeil), -dot(y, oeil), -dot(z, oeil), 1,
  ])
}

export function produit(a: M4, b: M4): M4 {
  const m = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let l = 0; l < 4; l++) {
      let s = 0
      for (let k = 0; k < 4; k++) s += a[k * 4 + l] * b[c * 4 + k]
      m[c * 4 + l] = s
    }
  return m
}

export function inverse(a: M4): M4 {
  // élimination de Gauss-Jordan : appelée deux fois par image, la clarté suffit
  const m = Array.from(a)
  const r = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  for (let i = 0; i < 4; i++) {
    let p = i
    for (let j = i + 1; j < 4; j++) if (Math.abs(m[i * 4 + j]) > Math.abs(m[i * 4 + p])) p = j
    if (p !== i)
      for (let k = 0; k < 4; k++) {
        ;[m[k * 4 + i], m[k * 4 + p]] = [m[k * 4 + p], m[k * 4 + i]]
        ;[r[k * 4 + i], r[k * 4 + p]] = [r[k * 4 + p], r[k * 4 + i]]
      }
    const d = m[i * 4 + i] || 1e-12
    for (let k = 0; k < 4; k++) {
      m[k * 4 + i] /= d
      r[k * 4 + i] /= d
    }
    for (let j = 0; j < 4; j++) {
      if (j === i) continue
      const f = m[i * 4 + j]
      for (let k = 0; k < 4; k++) {
        m[k * 4 + j] -= f * m[k * 4 + i]
        r[k * 4 + j] -= f * r[k * 4 + i]
      }
    }
  }
  return new Float32Array(r)
}

/** applique une matrice à un point, division perspective comprise ; w rendu à part */
export function projeter(m: M4, p: V3): [number, number, number, number] {
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]
  const k = 1 / (w || 1e-9)
  return [
    (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) * k,
    (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) * k,
    (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) * k,
    w,
  ]
}

// ── Bruit de valeur, sans dépendance et reproductible ────────────────────────
function hacher(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function bruit(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = lisse(0, 1, x - xi)
  const v = lisse(0, 1, y - yi)
  return mix(
    mix(hacher(xi, yi), hacher(xi + 1, yi), u),
    mix(hacher(xi, yi + 1), hacher(xi + 1, yi + 1), u),
    v,
  )
}
export function fbm(x: number, y: number, octaves = 4): number {
  let s = 0
  let a = 0.5
  for (let i = 0; i < octaves; i++) {
    s += a * bruit(x, y)
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.7
    a *= 0.5
  }
  return s
}
