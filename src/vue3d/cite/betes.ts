import type { File12 } from '../file'
import { C, MAT, Maillage, OS, type Teinte } from '../maillage'
import { borne, cross, lisse, mix, norm, sub, type V3 } from '../maths'
import type { Obstacles } from '../obstacles'
import { courbe, nappe, TRAME, tube, type Tissage } from '../personnages'
import { nuancer, meler, P, PI, cos, sin } from './commun'

/*
 * ═══════════════════════════════ LES BÊTES ═══════════════════════════════
 *
 * Une bête se reconnaît à dix pas à sa ligne de dos, et à deux pas à son poil.
 * Le corps est donc une seule peau tendue du museau à la croupe, gonflée où le
 * muscle travaille ; le poil, la plume et la laine sont l'affaire du shader
 * (TRAME.POIL, PLUME, LAINE), qui le couche le long de cette peau.
 *
 * La robe se multiplie par la teinte de l'instance : deux chèvres ne sont
 * jamais de la même portée. L'os PAS_G est l'échine : elle respire, la tête
 * tourne, la queue bat. L'alpha d'une aile dit quelle part d'envergure on y voit.
 */

type Genus = 'poule' | 'coq' | 'poussin' | 'chien' | 'dormeur' | 'chat' | 'chatte' | 'chevre' | 'chevreau' | 'ane' | 'pigeon' | 'hirondelle'
/** une bête, chez elle : où, à quelle hauteur, et jusqu'où elle s'éloigne */
export type Bete = [g: Genus, x: number, z: number, lacet: number, rayon: number, y?: number]

const { abs, exp, floor, hypot, max, min, sqrt } = Math
const TAU = PI * 2
const ECHINE = OS.PAS_G
const bosse = (x: number, l: number): number => exp(-((x / l) ** 2))
const grain = (n: number): number => {
  const s = sin(n * 91.7 + 3.1) * 43758.5453
  return s - floor(s)
}
/** un bruit doux, pour des taches qui ne se répètent pas d'un flanc à l'autre */
const flou = (x: number, y: number, z: number): number => sin(x * 9 + y * 4 + 1) * sin(z * 7.3 - y * 5) * 0.55 + sin(x * 17 - z * 13 + y * 11) * 0.3 + sin(z * 29 + x * 23) * 0.15

/** la finesse de la bête qu'on modèle : une mouette ne se voit jamais de près, un mouton jamais seul */
let maille = 1
const serrer = (n: number): number => max(4, Math.round(n * maille))
const alleger = (k: number, f: () => Maillage) => (): Maillage => {
  maille = k
  const m = f()
  maille = 1
  return m
}

type Coupe = [x: number, y: number, z: number, large: number, haut: number, bas: number]
interface Robe {
  /** la couleur en un point de la peau ; `a` tourne autour de l'échine, 0 sur le dos */
  t: Teinte | ((p: V3, a: number) => Teinte)
  code: number
  /** ce que le muscle ajoute, selon le point */
  relief?: (p: V3) => number
  /** les coupes restent d'aplomb d'un flanc à l'autre ; sinon elles suivent la courbe au sol */
  roule?: boolean
}
/** une seule peau le long d'une échine : des coupes ovales, le ventre plus lourd que le dos */
function peau(m: Maillage, l: Coupe[], seg0: number, pas0: number, o: Robe): void {
  const [seg, pas] = [serrer(seg0), serrer(pas0)]
  // les nœuds se comptent en longueur, non en rang : le poil garde partout la même échelle
  let s = 0
  const c = courbe(l.map((q, i) => [i ? (s += max(0.004, hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1], q[2] - l[i - 1][2]))) : 0, ...q]))
  const k = Array.from({ length: pas + 1 }, (_, j) => {
    const u = (j / pas) * s
    const q = c(u)
    const d = norm(sub(c(min(s, u + 0.012)).slice(0, 3) as V3, c(max(0, u - 0.012)).slice(0, 3) as V3))
    const x: V3 = o.roule ? norm(cross([0, 1, 0], d)) : [1, 0, 0]
    return { q, x, y: norm(cross(d, x)) }
  })
  const large = max(...l.map((q) => q[3]))
  nappe(m, seg, pas, (u, _, __, j) => {
    const { q, x, y } = k[j]
    const a = u * TAU
    const [sa, ca] = [sin(a), cos(a)]
    const h = ca > 0 ? q[4] : q[5]
    const p = (e: number): V3 => [0, 1, 2].map((i) => q[i] + x[i] * sa * (q[3] + e) + y[i] * ca * (h + e)) as V3
    const p0 = p(0)
    return o.relief ? p(o.relief(p0)) : p0
  }, {
    mat: MAT.TEINTE, boucle: true, envers: true, uv: [(large * 5) / 9, s / 9],
    trame: () => [o.code],
    t: typeof o.t === 'function' ? (u, _, p) => (o.t as (p: V3, a: number) => Teinte)(p, u * TAU) : o.t,
  })
}
/** un membre, une oreille, une queue : le même poil sur un tube */
const poil = (m: Maillage, p: V3[], r: (u: number) => number, seg: number, pas: number, t: Tissage['t'], code: number = TRAME.POIL, plat = 1, haut: V3 = [0, 0, 1]): void =>
  tube(m, p, r, serrer(seg), serrer(pas), MAT.TEINTE, t, plat, haut, () => [code], [0.02, hypot(...sub(p[p.length - 1], p[0])) / 9])

/** l'œil : une bille sombre et mouillée, une paupière, un éclat */
function oeil(m: Maillage, x: number, y: number, z: number, r: number, iris: Teinte, cil: Teinte): void {
  const s = Math.sign(x)
  m.sphere(x, y, z, r, MAT.UNI, iris, 8)
  m.sphere(x + s * r * 0.38, y + r * 0.02, z + r * 0.42, r * 0.7, MAT.UNI, [12, 9, 8], 7)
  m.panneau([[x + s * r * 0.95, y + r * 0.3, z + r * 0.62], [x + s * r * 0.8, y + r * 0.3, z + r * 0.98], [x + s * r * 0.72, y + r * 0.66, z + r * 0.86], [x + s * r * 0.86, y + r * 0.66, z + r * 0.55]], [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]], norm([s, 0.6, 0.6]), MAT.UNI, [250, 246, 236])
  tube(m, [[x - s * r * 0.2, y + r * 0.62, z - r * 1.15], [x + s * r * 0.42, y + r * 1.02, z + r * 0.1], [x - s * r * 0.1, y + r * 0.7, z + r * 1.25]], () => r * 0.34, 5, 4, MAT.UNI, cil)
}

interface Patte {
  /** l'écart au milieu, l'avant et l'arrière */
  x: number
  z: [arriere: number, avant: number]
  /** les rayons : épaule ou cuisse, coude, canon, boulet */
  r: [number, number, number, number]
  t: (y: number) => Teinte
  code?: number
  bout: (x: number, z: number) => void
  haut?: number
}
/** quatre pattes : le grasset devant, le jarret derrière, et le canon qui se plie (voir `machine`) */
function pattes(m: Maillage, o: Patte): void {
  const H = o.haut ?? 0.62
  const [r0, r1, r2, r3] = o.r
  for (const [s, i, os] of [[-1, 1, OS.JAMBE_G], [1, 1, OS.JAMBE_D], [-1, 0, OS.JAMBE_D], [1, 0, OS.JAMBE_G]] as const) {
    m.os = os
    const z = o.z[i]
    const x = s * o.x
    const teinte = (_: number, __: number, p: V3) => o.t(p[1])
    if (i) poil(m, [[x * 0.72, H, z - 0.02], [x * 0.95, 0.5, z + 0.01], [x, 0.4, z - 0.01], [x, 0.3, z + 0.002], [x, 0.2, z + 0.012], [x, 0.12, z + 0.004], [x, 0.035, z + 0.012]], (u) => courbe([[0, r0 * 0.6], [0.16, r0 * 0.92], [0.33, r1], [0.5, r1 * 0.82], [0.62, r2 * 1.2], [0.8, r2], [0.92, r3 * 1.12], [1, r3]])(u)[0], 9, 13, teinte, o.code)
    else poil(m, [[x * 0.6, H + 0.02, z - 0.01], [x * 0.95, 0.53, z + 0.035], [x * 1.05, 0.42, z + 0.05], [x, 0.31, z - 0.03], [x * 0.98, 0.235, z - 0.082], [x, 0.13, z - 0.045], [x, 0.035, z - 0.012]], (u) => courbe([[0, r0 * 0.9], [0.17, r0 * 1.3], [0.34, r0 * 1.04], [0.52, r1 * 0.95], [0.66, r2 * 1.35], [0.8, r2], [0.92, r3 * 1.12], [1, r3]])(u)[0], 9, 14, teinte, o.code)
    o.bout(x, z + (i ? 0.012 : -0.012))
  }
  m.os = ECHINE
}
/** une patte à coussinets : la main ronde et ses doigts */
const griffue = (m: Maillage, r: number, t: Teinte) => (x: number, z: number): void => {
  m.sphere(x, r * 0.8, z + r * 0.35, r * 1.12, MAT.UNI, t, 8, r * 0.82)
  for (const d of [-1, 0, 1]) {
    m.sphere(x + d * r * 0.62, r * 0.55, z + r * (1.3 - abs(d) * 0.22), r * 0.46, MAT.UNI, nuancer(t, 1.05), 6, r * 0.5)
    m.poutre([x + d * r * 0.66, r * 0.5, z + r * (1.62 - abs(d) * 0.22)], [x + d * r * 0.7, r * 0.2, z + r * (1.95 - abs(d) * 0.22)], r * 0.13, MAT.UNI, [42, 34, 28], 4, r * 0.04)
  }
}
/** un sabot, fendu ou d'une pièce */
const sabot = (m: Maillage, r: number, fendu: boolean) => (x: number, z: number): void => {
  const t: Teinte = [58, 46, 38]
  for (const s of fendu ? [-1, 1] : [0]) m.galbe(x + s * r * 0.46, 0, z + r * 0.35, [[r * (fendu ? 0.58 : 1.12), 0], [r * (fendu ? 0.52 : 0.94), r * 0.9], [r * 0.4, r * 1.35]], 8, MAT.UNI, t, 1.25, 1)
}

function chien(): Maillage {
  // un chien de Laconie : haut sur pattes, la poitrine profonde, le flanc levretté
  const m = new Maillage(61)
  m.os = ECHINE
  const fauve: Teinte = [172, 116, 68]
  const [noir, creme]: Teinte[] = [[70, 48, 34], [226, 196, 150]]
  const robe = (p: V3, a: number): Teinte => {
    const [x, y, z] = p
    const dos = lisse(-0.25, 0.75, cos(a) + flou(x, y, z) * 0.28) * lisse(0.62, 0.42, z) * lisse(-0.52, -0.36, z)
    let t = meler(fauve, noir, 0.72 * dos)
    t = meler(t, creme, 0.85 * lisse(-0.55, -0.92, cos(a)) * lisse(0.62, 0.3, z) + 0.8 * bosse(z - 0.4, 0.09) * lisse(0.72, 0.62, y))
    t = meler(t, noir, 0.7 * lisse(0.76, 0.86, z + flou(x, y, z) * 0.02))
    // une liste claire du front au museau, un sourcil de feu
    return meler(t, creme, 0.75 * bosse(x, 0.011) * lisse(0.6, 0.66, z) * lisse(0.86, 0.8, z) + 0.7 * bosse(abs(x) - 0.03, 0.01) * bosse(y - 0.99, 0.012) * bosse(z - 0.66, 0.03))
  }
  peau(m, [[0, 0.65, -0.485, 0.012, 0.012, 0.012], [0, 0.655, -0.46, 0.07, 0.055, 0.075], [0, 0.66, -0.38, 0.1, 0.076, 0.125], [0, 0.665, -0.26, 0.1, 0.072, 0.13], [0, 0.66, -0.12, 0.088, 0.07, 0.092], [0, 0.645, 0.02, 0.112, 0.082, 0.135], [0, 0.635, 0.15, 0.124, 0.096, 0.178], [0, 0.645, 0.27, 0.112, 0.105, 0.172], [0, 0.7, 0.37, 0.088, 0.09, 0.12], [0, 0.785, 0.445, 0.069, 0.074, 0.084], [0, 0.875, 0.515, 0.062, 0.064, 0.064], [0, 0.942, 0.58, 0.069, 0.058, 0.06], [0, 0.952, 0.645, 0.066, 0.052, 0.058], [0, 0.93, 0.705, 0.049, 0.043, 0.047], [0, 0.913, 0.77, 0.036, 0.033, 0.036], [0, 0.906, 0.835, 0.03, 0.027, 0.028], [0, 0.903, 0.87, 0.022, 0.02, 0.018], [0, 0.903, 0.885, 0.004, 0.005, 0.005]], 18, 40, {
    t: robe, code: TRAME.POIL,
    relief: ([x, y, z]) => 0.02 * bosse(z - 0.2, 0.075) * bosse(y - 0.62, 0.11) * lisse(0.05, 0.1, abs(x)) + 0.026 * bosse(z + 0.33, 0.09) * bosse(y - 0.62, 0.1) * lisse(0.04, 0.09, abs(x)) - 0.007 * bosse(z - 0.09, 0.04) * bosse(y - 0.6, 0.1) - 0.006 * bosse(abs(x) - 0.03, 0.015) * bosse(z - 0.7, 0.02),
  })
  // la truffe, la gueule, une langue qui dépasse
  m.sphere(0, 0.908, 0.882, 0.0195, MAT.UNI, [24, 19, 18], 9, 0.016)
  for (const s of [-1, 1]) {
    tube(m, [[s * 0.024, 0.888, 0.868], [s * 0.034, 0.884, 0.82], [s * 0.044, 0.892, 0.752]], () => 0.0032, 4, 5, MAT.UNI, [34, 24, 22])
    oeil(m, s * 0.05, 0.962, 0.683, 0.0125, [104, 66, 30], noir)
    // l'oreille : attachée haut, elle casse et retombe
    const e: V3[] = [[s * 0.05, 1.0, 0.575], [s * 0.078, 1.022, 0.572], [s * 0.104, 0.985, 0.58], [s * 0.11, 0.93, 0.59], [s * 0.1, 0.885, 0.6]]
    poil(m, e, (u) => 0.034 * sin(PI * min(1, 0.16 + u * 0.86)) ** 0.7, 8, 8, (_, w) => meler(fauve, noir, 0.45 + 0.4 * w), TRAME.POIL, 0.24, [s, 0.3, 0])
  }
  m.poutre([0, 0.872, 0.79], [0, 0.862, 0.858], 0.017, MAT.UNI, [176, 84, 78], 7, 0.012)
  // un collier de cuir et son anneau
  tube(m, Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * TAU; return [sin(a) * 0.073, 0.825 + cos(a) * 0.052, 0.475 - cos(a) * 0.055] }), () => 0.013, 6, 24, MAT.UNI, [118, 46, 34], 0.55)
  m.sphere(0, 0.755, 0.53, 0.013, MAT.BRONZE, C.or, 7)
  // le fouet, relevé en faucille
  poil(m, [[0, 0.68, -0.46], [0, 0.7, -0.54], [0, 0.78, -0.62], [0, 0.89, -0.645], [0, 0.98, -0.6]], (u) => 0.026 * (1 - 0.72 * u) + 0.012 * sin(u * PI), 8, 12, (_, w) => meler(noir, creme, lisse(0.82, 0.95, w)), TRAME.POIL + 12)
  pattes(m, { x: 0.085, z: [-0.33, 0.2], r: [0.066, 0.036, 0.0215, 0.0215], t: (y) => meler(meler(fauve, noir, 0.2 * lisse(0.4, 0.6, y)), creme, lisse(0.2, 0.06, y)), bout: griffue(m, 0.027, creme) })
  return m
}
function dormeur(): Maillage {
  // couché en rond, le museau sur la queue
  const m = new Maillage(62)
  m.os = ECHINE
  const t: Teinte = [126, 96, 68]
  const robe = (p: V3, a: number): Teinte => meler(meler(t, [58, 42, 32], 0.65 * lisse(-0.1, 0.8, cos(a) + flou(...p) * 0.3)), [204, 178, 142], 0.7 * lisse(-0.5, -0.9, cos(a)))
  peau(m, Array.from({ length: 11 }, (_, i): Coupe => {
    const b = 0.1 + i * 0.44
    const w = [0.01, 0.075, 0.12, 0.13, 0.115, 0.108, 0.118, 0.135, 0.125, 0.095, 0.075][i]
    return [sin(b) * 0.235, 0.115 + (i > 7 ? (i - 7) * 0.012 : 0), cos(b) * 0.235, w, w * 1.02, 0.1]
  }), 14, 28, { t: robe, code: TRAME.POIL + 4, roule: true, relief: (p) => 0.02 * bosse(p[0] - 0.24, 0.1) * bosse(p[2] - 0.05, 0.12) + 0.018 * bosse(p[0] + 0.2, 0.09) * bosse(p[2] + 0.12, 0.1) })
  // la tête posée, l'œil clos
  peau(m, [[-0.225, 0.15, -0.08, 0.07, 0.065, 0.07], [-0.27, 0.165, 0.0, 0.072, 0.062, 0.07], [-0.268, 0.152, 0.075, 0.06, 0.05, 0.06], [-0.225, 0.125, 0.14, 0.04, 0.034, 0.045], [-0.165, 0.11, 0.195, 0.03, 0.026, 0.035], [-0.135, 0.105, 0.215, 0.006, 0.006, 0.006]], 12, 16, { t: (p, a) => meler(robe(p, a), [50, 36, 30], 0.8 * lisse(0.12, 0.2, p[2])), code: TRAME.POIL, roule: true })
  m.sphere(-0.13, 0.115, 0.218, 0.017, MAT.UNI, [24, 19, 18], 7)
  for (const s of [-1, 1]) {
    poil(m, [[-0.27 + s * 0.045, 0.21, -0.02 + s * 0.03], [-0.29 + s * 0.09, 0.2, 0.0 + s * 0.05], [-0.28 + s * 0.11, 0.14, 0.03 + s * 0.05]], (u) => 0.032 * sin(PI * min(1, 0.2 + u * 0.8)), 7, 6, [74, 54, 42], TRAME.POIL, 0.3)
    tube(m, [[-0.262 + s * 0.05, 0.182, 0.07 + s * 0.028], [-0.24 + s * 0.05, 0.176, 0.095 + s * 0.028]], () => 0.004, 4, 3, MAT.UNI, [34, 24, 20])
  }
  poil(m, [[0.03, 0.1, 0.24], [0.02, 0.06, 0.33], [-0.09, 0.05, 0.37], [-0.2, 0.05, 0.3]], (u) => 0.036 * (1 - 0.65 * u), 7, 10, [96, 72, 52], TRAME.POIL + 12)
  for (const [a, b] of [[[0.12, 0.05, 0.08], [-0.1, 0.03, 0.24]], [[-0.02, 0.05, -0.02], [-0.16, 0.03, 0.12]]] as V3[][]) {
    poil(m, [a, [(a[0] + b[0]) / 2 + 0.03, 0.05, (a[2] + b[2]) / 2 + 0.03], b], (u) => 0.036 - 0.012 * u, 7, 6, [150, 118, 86])
    m.sphere(b[0], 0.028, b[2], 0.03, MAT.UNI, [196, 168, 132], 7, 0.024)
  }
  return m
}

/** une plume : un long pétale bombé, plus clair sur sa nervure */
function plume(m: Maillage, a: V3, b: V3, w: number, n: V3, t: Teinte, courbure = 0): void {
  const d = sub(b, a)
  const l = norm(cross(n, d))
  nappe(m, 2, 4, (u, v) => {
    const e = w * sin(PI * min(1, 0.12 + v * 0.9)) ** 0.6 * (u * 2 - 1)
    const h = courbure * 4 * v * (1 - v) + (u === 0.5 ? w * 0.22 : 0)
    return [0, 1, 2].map((i) => a[i] + d[i] * v + l[i] * e + n[i] * h) as V3
  }, { mat: MAT.UNI, t: (u, v) => nuancer(t, (u === 0.5 ? 1.18 : 0.86) * (0.8 + 0.3 * v)) })
}
interface Volaille { dos: Teinte; col: Teinte; queue: Teinte; ventre: Teinte; crete: number; tete: V3 }
/** poule ou coq : le corps en barque, le camail, l'aile fermée, la queue en éventail */
function volaille(graine: number, picore: boolean, o: Volaille, coq = false): Maillage {
  const m = new Maillage(graine)
  const [, y, z] = o.tete
  const robe = (p: V3, a: number): Teinte => {
    const t = meler(meler(o.dos, o.ventre, lisse(0.1, -0.8, cos(a))), o.queue, 0.8 * lisse(-0.2, -0.34, p[2]))
    return nuancer(meler(t, o.col, lisse(0.1, 0.2, p[2] + (p[1] - 0.45) * 0.35)), 0.9 + 0.22 * flou(p[0] * 2, p[1] * 2, p[2] * 2))
  }
  peau(m, [[0, 0.6, -0.36, 0.01, 0.01, 0.01], [0, 0.575, -0.3, 0.05, 0.05, 0.05], [0, 0.53, -0.2, 0.115, 0.09, 0.12], [0, 0.49, -0.06, 0.158, 0.115, 0.165], [0, 0.485, 0.08, 0.15, 0.125, 0.165], [0, 0.53, 0.17, 0.108, 0.115, 0.12], ...(picore ? [[0, 0.5, 0.27, 0.074, 0.08, 0.07], [0, 0.36, 0.36, 0.055, 0.055, 0.052], [0, 0.22, 0.405, 0.043, 0.042, 0.04], [0, y + 0.02, z - 0.012, 0.044, 0.044, 0.042], [0, y - 0.02, z + 0.03, 0.03, 0.03, 0.028], [0, y - 0.035, z + 0.045, 0.006, 0.006, 0.006]] : [[0, 0.61, 0.21, 0.08, 0.085, 0.08], [0, 0.7, 0.225, 0.058, 0.06, 0.056], [0, y - 0.045, z + 0.0, 0.044, 0.044, 0.042], [0, y, z + 0.012, 0.045, 0.042, 0.042], [0, y + 0.02, z + 0.05, 0.03, 0.028, 0.03], [0, y + 0.015, z + 0.068, 0.006, 0.006, 0.006]]) as Coupe[]], 14, 26, { t: robe, code: TRAME.PLUME, relief: (p) => 0.016 * bosse(abs(p[0]) - 0.13, 0.05) * bosse(p[2] + 0.02, 0.13) })
  // l'aile repliée : trois rangs de tuiles, les rémiges dépassent
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
    const [u, v] = [0.1 - i * 0.055 - r * 0.045, 0.56 - r * 0.045 - i * 0.006]
    plume(m, [s * 0.15, v, u], [s * (0.142 - r * 0.004), v - 0.03 - r * 0.012, u - 0.15 - r * 0.045], 0.036, [s, 0.25, 0], nuancer(r === 2 ? o.queue : o.dos, 0.8 + 0.14 * grain(i + r * 5)), 0.012)
  }
  if (coq) for (let i = 0; i < 9; i++) {
    // les faucilles
    const s = i - 4
    const t = nuancer(o.queue, 0.8 + 0.5 * grain(i))
    tube(m, [[s * 0.014, 0.56, -0.27], [s * 0.03, 0.8, -0.42], [s * 0.045, 0.86 - abs(s) * 0.03, -0.56], [s * 0.055, 0.7 - abs(s) * 0.035, -0.68], [s * 0.06, 0.52 - abs(s) * 0.02, -0.7]], (u) => 0.026 * sin(PI * min(1, 0.2 + u * 0.8)) ** 0.7, 5, 9, MAT.UNI, (u) => nuancer(t, 0.8 + 0.5 * abs(sin(u * PI))), 0.25, [1, 0, 0])
  }
  else for (let i = 0; i < 7; i++) {
    const s = i - 3
    plume(m, [s * 0.016, 0.57, -0.26], [s * 0.055, 0.79 - abs(s) * 0.045, -0.44 + abs(s) * 0.012], 0.044, norm([s * 0.3, 0.55, 0.75]), nuancer(o.queue, 0.8 + 0.3 * grain(i)), -0.012)
  }
  // le bec, l'œil, la crête et les barbillons
  const av: V3 = picore ? [0, -0.75, 0.66] : [0, -0.12, 0.99]
  const ht: V3 = picore ? [0, 0.66, 0.75] : [0, 0.99, 0.12]
  const T: V3 = picore ? [0, y, z + 0.01] : [0, y + 0.008, z + 0.024]
  const en = (x: number, h: number, a: number): V3 => [x, T[1] + ht[1] * h + av[1] * a, T[2] + ht[2] * h + av[2] * a]
  m.poutre(en(0, 0.002, 0.034), en(0, -0.014, 0.094), 0.0165, MAT.UNI, [212, 164, 78], 7, 0.002)
  const rouge: Teinte = [178, 40, 30]
  const K = o.crete
  nappe(m, 14, 3, (u, w) => {
    const p = en((w > 0.4 && w < 0.8 ? 1 : 0.2) * 0.004, 0, 0)
    const h = 0.03 + w * K * (0.55 + 0.45 * abs(sin(u * PI * 4.5))) * sin(PI * min(1, 0.12 + u * 0.88)) ** 0.5
    const q = en(p[0], h, 0.05 - u * 0.1)
    return q
  }, { mat: MAT.UNI, t: (_, w) => nuancer(rouge, 0.85 + 0.3 * w) })
  for (const s of [-1, 1]) {
    m.sphere(...en(s * 0.033, 0.008, 0.024), 0.0095, MAT.UNI, [206, 120, 34], 6)
    m.sphere(...en(s * 0.038, 0.009, 0.026), 0.0066, MAT.UNI, [14, 10, 8], 6)
    m.sphere(...en(s * 0.03, -0.012, 0.03), 0.019, MAT.UNI, nuancer(rouge, 1.05), 6)
    m.sphere(...en(s * 0.014, -0.048 - K * 0.2, 0.04), 0.013, MAT.UNI, rouge, 6, 0.024 + K * 0.2)
  }
  const jaune: Teinte = [204, 152, 66]
  for (const s of [-1, 1]) {
    m.os = s < 0 ? OS.JAMBE_G : OS.JAMBE_D
    poil(m, [[s * 0.062, 0.42, -0.02], [s * 0.07, 0.3, 0.0], [s * 0.07, 0.22, -0.012]], (u) => 0.058 - 0.04 * u, 7, 5, nuancer(o.ventre, 0.85), TRAME.PLUME)
    tube(m, [[s * 0.07, 0.24, -0.012], [s * 0.07, 0.12, 0.004], [s * 0.07, 0.02, 0.0]], (u) => 0.013 - 0.002 * sin(u * PI), 6, 6, MAT.UNI, (_, w) => nuancer(jaune, 0.85 + 0.2 * abs(sin(w * 22))))
    for (const b of [-0.55, 0, 0.55, PI]) tube(m, [[s * 0.07, 0.018, 0], [s * 0.07 + sin(b) * 0.05, 0.02, cos(b) * 0.05], [s * 0.07 + sin(b) * (b > 3 ? 0.06 : 0.1), 0.006, cos(b) * (b > 3 ? 0.06 : 0.1)]], (u) => 0.0105 - 0.006 * u, 5, 4, MAT.UNI, jaune)
    if (coq) m.poutre([s * 0.07, 0.09, -0.008], [s * 0.066, 0.105, -0.05], 0.006, MAT.UNI, [226, 212, 180], 5, 0.001)
  }
  m.os = 0
  return m
}
const ROUSSE: Volaille = { dos: [168, 88, 42], col: [206, 128, 58], queue: [58, 34, 26], ventre: [196, 132, 78], crete: 0.034, tete: [0, 0.775, 0.235] }
const poule = (picore: boolean) => (): Maillage => volaille(63, picore, picore ? { ...ROUSSE, tete: [0, 0.13, 0.425] } : ROUSSE)
const coq = (): Maillage => volaille(69, false, { dos: [142, 46, 26], col: [222, 150, 52], queue: [24, 52, 46], ventre: [38, 32, 30], crete: 0.075, tete: [0, 0.8, 0.235] }, true)
function poussin(): Maillage {
  const m = new Maillage(70)
  const t: Teinte = [232, 192, 88]
  peau(m, [[0, 0.17, -0.12, 0.01, 0.01, 0.01], [0, 0.16, -0.08, 0.06, 0.055, 0.06], [0, 0.16, 0, 0.082, 0.075, 0.085], [0, 0.2, 0.06, 0.06, 0.06, 0.06], [0, 0.255, 0.075, 0.053, 0.05, 0.048], [0, 0.265, 0.115, 0.034, 0.034, 0.034], [0, 0.262, 0.135, 0.006, 0.006, 0.006]], 9, 12, { t: (p, a) => nuancer(t, 0.86 + 0.22 * cos(a) * 0.5 + 0.12 * flou(...p)), code: TRAME.HIRSUTE })
  m.poutre([0, 0.26, 0.13], [0, 0.252, 0.165], 0.012, MAT.UNI, [212, 140, 70], 5, 0.002)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.036, 0.272, 0.112, 0.008, MAT.UNI, [16, 12, 10], 5)
    m.os = s < 0 ? OS.JAMBE_G : OS.JAMBE_D
    m.poutre([s * 0.032, 0.1, 0], [s * 0.034, 0.006, 0.004], 0.007, MAT.UNI, [214, 146, 76], 4)
    m.poutre([s * 0.034, 0.006, -0.012], [s * 0.034, 0.006, 0.035], 0.008, MAT.UNI, [214, 146, 76], 4)
    m.os = 0
  }
  return m
}

/** la robe d'un chat : tigrée, le ventre et le menton clairs */
const tigre = (t: Teinte, raie: Teinte, clair: Teinte) => (p: V3, a: number): Teinte => {
  const r = lisse(0.1, 0.6, sin(p[2] * 62 + p[1] * 40 + 2.2 * sin(a * 2 + p[2] * 9))) * lisse(-0.55, 0.2, cos(a))
  return meler(meler(t, raie, 0.7 * r + 0.3 * lisse(0.7, 1, cos(a))), clair, 0.85 * lisse(-0.35, -0.85, cos(a)))
}
function tetedeChat(m: Maillage, x: number, y: number, z: number, robe: (p: V3, a: number) => Teinte, clair: Teinte): void {
  peau(m, [[x, y - 0.006, z - 0.06, 0.01, 0.01, 0.01], [x, y, z - 0.045, 0.048, 0.044, 0.044], [x, y + 0.004, z - 0.008, 0.062, 0.052, 0.05], [x, y - 0.002, z + 0.03, 0.052, 0.044, 0.044], [x, y - 0.012, z + 0.052, 0.034, 0.026, 0.028], [x, y - 0.017, z + 0.068, 0.02, 0.015, 0.018], [x, y - 0.017, z + 0.075, 0.004, 0.004, 0.004]], 14, 14, { t: (p, a) => meler(robe(p, a), clair, 0.8 * lisse(0.045, 0.062, p[2] - z)), code: TRAME.POIL + 5 })
  m.sphere(x, y - 0.008, z + 0.074, 0.0058, MAT.UNI, [168, 96, 88], 6, 0.0045)
  for (const s of [-1, 1]) {
    // l'oreille en cornet, rose au fond
    const o: V3 = [x + s * 0.036, y + 0.034, z - 0.012]
    nappe(m, 8, 3, (u, w) => {
      const b = u * TAU
      return [o[0] + s * 0.012 * w + sin(b) * 0.023 * (1 - w), o[1] + 0.046 * w, o[2] + cos(b) * 0.012 * (1 - w) + 0.004 * w]
    }, { mat: MAT.TEINTE, boucle: true, uv: [0.01, 0.005], trame: () => [TRAME.POIL], t: (u) => (cos(u * TAU) > 0.4 ? [196, 140, 122] : robe([o[0], o[1], o[2]], 0)) })
    m.sphere(x + s * 0.027, y + 0.006, z + 0.036, 0.0118, MAT.UNI, [176, 186, 78], 8, 0.01)
    m.sphere(x + s * 0.0285, y + 0.006, z + 0.0425, 0.0068, MAT.UNI, [12, 12, 10], 6, 0.0088)
    m.panneau([[x + s * 0.03 - 0.0025, y + 0.0085, z + 0.0495], [x + s * 0.03 + 0.0015, y + 0.0085, z + 0.0495], [x + s * 0.03 + 0.0015, y + 0.0125, z + 0.0485], [x + s * 0.03 - 0.0025, y + 0.0125, z + 0.0485]], [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]], [0, 0.3, 0.95], MAT.UNI, [255, 252, 244])
    for (const h of [-0.004, 0.001, 0.006]) m.quad([x + s * 0.014, y - 0.016 + h * 0.4, z + 0.068], [x + s * 0.075, y - 0.016 + h * 2.4, z + 0.055], [x + s * 0.075, y - 0.0148 + h * 2.4, z + 0.055], [x + s * 0.014, y - 0.0142 + h * 0.4, z + 0.068], MAT.UNI, [236, 230, 218])
  }
}
function chat(): Maillage {
  // assis, la queue enroulée sur les pattes
  const m = new Maillage(64)
  const clair: Teinte = [226, 206, 176]
  const robe = tigre([176, 128, 82], [92, 58, 36], clair)
  peau(m, [[0, 0.02, -0.12, 0.05, 0.05, 0.02], [0, 0.075, -0.115, 0.096, 0.082, 0.1], [0, 0.15, -0.075, 0.092, 0.078, 0.088], [0, 0.23, -0.025, 0.074, 0.062, 0.07], [0, 0.3, 0.018, 0.057, 0.05, 0.056], [0, 0.36, 0.04, 0.044, 0.042, 0.042], [0, 0.4, 0.05, 0.03, 0.03, 0.03]], 14, 18, { t: robe, code: TRAME.POIL + 5, relief: (p) => 0.018 * bosse(p[1] - 0.09, 0.06) * bosse(p[2] + 0.03, 0.06) * lisse(0.05, 0.08, abs(p[0])) })
  tetedeChat(m, 0, 0.405, 0.075, robe, clair)
  for (const s of [-1, 1]) {
    poil(m, [[s * 0.034, 0.24, 0.02], [s * 0.034, 0.13, 0.062], [s * 0.032, 0.02, 0.075]], (u) => 0.029 - 0.011 * u, 7, 8, (_, w) => meler([170, 124, 80], clair, lisse(0.6, 0.95, w)))
    m.sphere(s * 0.032, 0.013, 0.088, 0.02, MAT.UNI, clair, 7, 0.014)
    m.sphere(s * 0.07, 0.016, 0.03, 0.026, MAT.UNI, nuancer(clair, 0.9), 7, 0.016)
  }
  poil(m, [[0.05, 0.028, -0.19], [0.13, 0.024, -0.13], [0.145, 0.024, -0.01], [0.09, 0.024, 0.1], [0.0, 0.03, 0.125], [-0.04, 0.036, 0.12]], (u) => 0.022 - 0.004 * u, 7, 18, (_, w) => (sin(w * 48) > 0.2 || w > 0.9 ? [92, 58, 36] : [176, 128, 82]), TRAME.POIL + 12)
  return m
}
function chatte(): Maillage {
  // couchée en miche au soleil, les pattes rentrées ; la robe est un gris que la teinte réchauffe
  const m = new Maillage(71)
  const clair: Teinte = [238, 228, 212]
  const base = tigre([142, 134, 124], [74, 68, 64], clair)
  const robe = (p: V3, a: number): Teinte => (flou(p[0] * 0.8, p[1], p[2] * 0.8 + 2) > 0.24 ? clair : base(p, a))
  peau(m, [[0, 0.06, -0.19, 0.03, 0.03, 0.03], [0, 0.075, -0.17, 0.078, 0.068, 0.07], [0, 0.085, -0.09, 0.1, 0.075, 0.085], [0, 0.085, 0.01, 0.09, 0.07, 0.085], [0, 0.092, 0.09, 0.078, 0.066, 0.088], [0, 0.125, 0.14, 0.054, 0.05, 0.07], [0, 0.155, 0.165, 0.03, 0.03, 0.03]], 14, 18, { t: robe, code: TRAME.POIL + 8 })
  tetedeChat(m, 0, 0.175, 0.185, robe, clair)
  for (const s of [-1, 1]) m.sphere(s * 0.036, 0.02, 0.185, 0.024, MAT.UNI, clair, 7, 0.018)
  poil(m, [[0.06, 0.03, -0.19], [0.13, 0.024, -0.12], [0.14, 0.024, 0.0], [0.11, 0.026, 0.09]], (u) => 0.022 - 0.006 * u, 7, 12, (_, w) => (w > 0.8 ? [64, 58, 54] : [142, 134, 124]), TRAME.POIL + 12)
  return m
}

/** la chèvre : le dos droit, le ventre lourd, la barbiche ; `petit` pour un chevreau, sans cornes */
function chevre(petit = false): Maillage {
  const m = new Maillage(petit ? 72 : 65)
  m.os = ECHINE
  const base: Teinte = petit ? [198, 168, 130] : [184, 156, 120]
  const brun: Teinte = petit ? [150, 104, 68] : [104, 72, 48]
  const creme: Teinte = [240, 226, 200]
  const robe = (p: V3, a: number): Teinte => {
    const [x, y, z] = p
    // une selle sombre, la raie du dos, le masque
    let t = meler(base, brun, 0.8 * lisse(0.12, 0.2, flou(x * 0.55, y * 0.6, z * 0.62 + 0.9) + (petit ? 0.12 : 0)) * lisse(0.5, 0.34, z))
    t = meler(t, brun, 0.75 * lisse(0.965, 0.995, cos(a)) * lisse(0.6, 0.4, z) + 0.6 * bosse(abs(x) - 0.03, 0.013) * lisse(0.58, 0.66, z) * lisse(0.8, 0.74, z))
    return meler(t, creme, 0.7 * lisse(-0.5, -0.95, cos(a)) + 0.6 * lisse(0.68, 0.74, z))
  }
  peau(m, [[0, 0.71, -0.475, 0.012, 0.012, 0.012], [0, 0.71, -0.45, 0.085, 0.06, 0.09], [0, 0.71, -0.36, 0.13, 0.085, 0.15], [0, 0.7, -0.22, 0.142, 0.092, 0.19], [0, 0.69, -0.05, 0.168, 0.1, 0.222], [0, 0.69, 0.11, 0.152, 0.105, 0.21], [0, 0.71, 0.23, 0.124, 0.108, 0.186], [0, 0.78, 0.33, 0.086, 0.09, 0.13], [0, 0.88, 0.4, 0.06, 0.066, 0.086], [0, 0.98, 0.46, 0.052, 0.054, 0.062], [0, 1.03, 0.52, 0.056, 0.05, 0.058], [0, 1.02, 0.585, 0.053, 0.046, 0.054], [0, 0.985, 0.65, 0.04, 0.038, 0.042], [0, 0.95, 0.705, 0.032, 0.029, 0.034], [0, 0.932, 0.735, 0.026, 0.022, 0.024], [0, 0.926, 0.75, 0.005, 0.005, 0.005]], 16, 34, {
    t: robe, code: TRAME.POIL + 13,
    relief: ([x, y, z]) => 0.02 * bosse(z - 0.2, 0.08) * bosse(y - 0.66, 0.11) * lisse(0.06, 0.11, abs(x)) + 0.02 * bosse(z + 0.35, 0.09) * bosse(y - 0.64, 0.11) * lisse(0.05, 0.1, abs(x)) - 0.012 * bosse(z + 0.2, 0.05) * bosse(y - 0.74, 0.05) * lisse(0.05, 0.1, abs(x)),
  })
  for (const s of [-1, 1]) {
    oeil(m, s * 0.049, 1.035, 0.585, 0.0125, [196, 150, 60], brun)
    m.sphere(s * 0.014, 0.935, 0.744, 0.0055, MAT.UNI, [70, 48, 42], 5)
    tube(m, [[s * 0.012, 0.918, 0.742], [s * 0.026, 0.917, 0.715], [s * 0.03, 0.925, 0.685]], () => 0.0028, 4, 4, MAT.UNI, [92, 64, 54])
    poil(m, [[s * 0.046, 1.045, 0.505], [s * 0.1, 1.05, 0.495], [s * 0.15, 1.02, 0.505], [s * 0.178, 0.985, 0.52]], (u) => 0.026 * sin(PI * min(1, 0.22 + u * 0.8)) ** 0.8, 8, 8, (u) => (sin(u * TAU) > 0.3 ? [214, 168, 142] : meler(base, brun, 0.5)), TRAME.POIL, 0.34, [0, 0.4, 1])
    // les cornes en sabre, cerclées par les années
    if (petit) m.sphere(s * 0.024, 1.08, 0.495, 0.011, MAT.UNI, brun, 6)
    else tube(m, [[s * 0.026, 1.06, 0.5], [s * 0.038, 1.15, 0.475], [s * 0.056, 1.235, 0.4], [s * 0.078, 1.27, 0.29], [s * 0.096, 1.245, 0.185]], (u) => 0.0225 * (1 - 0.86 * u) * (1 + 0.1 * sin(u * 74)), 8, 34, MAT.UNI, (_, w) => nuancer([112, 92, 70], 0.8 + 0.3 * abs(sin(w * 37)) - 0.2 * w), 0.8)
  }
  if (!petit) {
    for (let i = 0; i < 5; i++) poil(m, [[(i - 2) * 0.007, 0.925, 0.7 - (i % 2) * 0.012], [(i - 2) * 0.009, 0.86, 0.7 - (i % 2) * 0.01], [(i - 2) * 0.004, 0.785 + (i % 3) * 0.014, 0.685]], (u) => 0.012 * (1 - 0.85 * u), 5, 5, meler(base, brun, 0.35 + (i % 2) * 0.2), TRAME.HIRSUTE)
    // le pis
    m.sphere(0, 0.5, -0.27, 0.066, MAT.UNI, [212, 160, 138], 9, 0.06)
    for (const s of [-1, 1]) m.poutre([s * 0.03, 0.46, -0.26], [s * 0.036, 0.41, -0.255], 0.013, MAT.UNI, [198, 140, 120], 6, 0.007)
    // la clochette à son cou
    tube(m, Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * TAU; return [sin(a) * 0.076, 0.845 + cos(a) * 0.062, 0.385 - cos(a) * 0.072] }), () => 0.0085, 5, 20, MAT.UNI, [102, 66, 40])
    m.galbe(0, 0.71, 0.462, [[0.03, 0], [0.024, 0.03], [0.012, 0.046], [0.004, 0.05]], 8, MAT.BRONZE, C.bronze, 1, 1)
  }
  poil(m, [[0, 0.755, -0.46], [0, 0.83, -0.51], [0, 0.875, -0.555]], (u) => 0.03 * (1 - 0.7 * u), 7, 6, meler(base, brun, 0.6), TRAME.HIRSUTE, 0.6)
  pattes(m, { x: 0.098, z: [-0.35, 0.2], r: [0.07, 0.034, 0.0205, 0.0205], t: (y) => meler(meler(base, brun, 0.45 * bosse(y - 0.3, 0.09)), brun, 0.75 * lisse(0.2, 0.08, y)), code: TRAME.POIL + 5, bout: sabot(m, 0.028, true) })
  return m
}
function ane(): Maillage {
  const m = new Maillage(66)
  m.os = ECHINE
  const gris: Teinte = [106, 92, 80]
  const [noir, farine]: Teinte[] = [[46, 38, 34], [214, 198, 172]]
  const robe = (p: V3, a: number): Teinte => {
    const [x, y, z] = p
    // la raie de mulet et la croix de Saint-Jean avant l'heure ; le nez, le tour de l'œil et le ventre farinés
    let t = meler(gris, noir, 0.8 * lisse(0.975, 0.995, cos(a)) * lisse(0.5, 0.36, z) + 0.6 * bosse(z - 0.24, 0.022) * lisse(0.1, 0.7, cos(a)))
    t = nuancer(t, 0.92 + 0.14 * flou(x * 0.7, y * 0.7, z * 0.7))
    return meler(t, farine, max(0.85 * lisse(-0.45, -0.9, cos(a)) * lisse(0.6, 0.4, z), 0.9 * lisse(0.9, 0.95, z), 0.8 * bosse(z - 0.76, 0.035) * bosse(y - 1.12, 0.03) * lisse(0.05, 0.07, abs(x))))
  }
  peau(m, [[0, 0.77, -0.6, 0.012, 0.012, 0.012], [0, 0.775, -0.57, 0.11, 0.08, 0.12], [0, 0.78, -0.47, 0.17, 0.115, 0.19], [0, 0.76, -0.3, 0.178, 0.115, 0.2], [0, 0.735, -0.08, 0.2, 0.12, 0.235], [0, 0.74, 0.14, 0.19, 0.13, 0.225], [0, 0.765, 0.31, 0.158, 0.135, 0.2], [0, 0.85, 0.43, 0.108, 0.125, 0.15], [0, 0.97, 0.53, 0.08, 0.1, 0.11], [0, 1.08, 0.615, 0.074, 0.084, 0.088], [0, 1.135, 0.69, 0.084, 0.074, 0.088], [0, 1.115, 0.77, 0.079, 0.066, 0.082], [0, 1.05, 0.86, 0.06, 0.054, 0.062], [0, 0.985, 0.94, 0.054, 0.05, 0.052], [0, 0.955, 0.985, 0.05, 0.044, 0.046], [0, 0.945, 1.012, 0.028, 0.026, 0.026], [0, 0.944, 1.02, 0.005, 0.005, 0.005]], 18, 38, {
    t: robe, code: TRAME.POIL + 6,
    relief: ([x, y, z]) => 0.024 * bosse(z - 0.27, 0.1) * bosse(y - 0.7, 0.14) * lisse(0.07, 0.13, abs(x)) + 0.028 * bosse(z + 0.42, 0.12) * bosse(y - 0.68, 0.13) * lisse(0.06, 0.12, abs(x)) - 0.012 * bosse(z + 0.22, 0.06) * bosse(y - 0.82, 0.05) * lisse(0.06, 0.12, abs(x)),
  })
  // la crinière en brosse et le toupet
  nappe(m, 4, 34, (u, w) => {
    const q = courbe([[0, 0.955, 0.33], [0.35, 1.05, 0.45], [0.7, 1.16, 0.57], [0.9, 1.205, 0.655], [1, 1.19, 0.72]])(w)
    const h = 0.062 * sin(PI * min(1, 0.1 + w * 0.88)) ** 0.5 * (0.82 + 0.3 * grain(Math.round(w * 34)))
    const [b, e] = [[-1, 0], [-0.6, 1], [0, 1.08], [0.6, 1], [1, 0]][Math.round(u * 4)]
    return [b * 0.02, q[0] + e * h * 0.86 - 0.02, q[1] - e * h * 0.5]
  }, { mat: MAT.TEINTE, uv: [0.01, 0.06], trame: () => [TRAME.HIRSUTE], t: (_, w) => nuancer(noir, 0.8 + 0.4 * grain(Math.round(w * 34) + 9)) })
  for (const s of [-1, 1]) {
    oeil(m, s * 0.074, 1.13, 0.775, 0.0175, [62, 40, 26], noir)
    m.sphere(s * 0.028, 0.965, 1.004, 0.0105, MAT.UNI, [62, 46, 42], 6, 0.013)
    tube(m, [[s * 0.012, 0.922, 1.004], [s * 0.036, 0.918, 0.98], [s * 0.048, 0.93, 0.945]], () => 0.0035, 4, 4, MAT.UNI, [96, 76, 66])
    // les longues oreilles, sombres au bout, claires dedans
    poil(m, [[s * 0.045, 1.185, 0.66], [s * 0.066, 1.26, 0.635], [s * 0.094, 1.36, 0.615], [s * 0.112, 1.46, 0.615]], (u) => 0.041 * sin(PI * min(1, 0.2 + u * 0.79)) ** 0.75, 9, 12, (u, w) => meler(cos(u * TAU + s * 0.6) > 0.35 ? farine : gris, noir, lisse(0.72, 0.95, w)), TRAME.POIL + 6, 0.5, [0, 0, 1])
  }
  // le licol, le bât, et ce qu'il porte
  for (const [y, z, r, r2] of [[1.02, 0.895, 0.061, 0.066], [1.115, 0.72, 0.087, 0.095]] as const) tube(m, Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * TAU; return [sin(a) * r, y + cos(a) * r2 * 0.75, z + cos(a) * r2 * 0.7] }), () => 0.0075, 5, 24, MAT.UNI, [112, 62, 38])
  poil(m, [[0, 0.83, -0.59], [0, 0.72, -0.665], [0, 0.55, -0.685], [0, 0.42, -0.68]], (u) => 0.026 - 0.012 * u, 7, 10, gris)
  for (let i = 0; i < 6; i++) poil(m, [[0, 0.45, -0.68], [sin(i) * 0.02, 0.37, -0.685 + cos(i) * 0.02], [sin(i) * 0.024, 0.27 + (i % 3) * 0.02, -0.68 + cos(i) * 0.024]], (u) => 0.016 * (1 - 0.8 * u), 5, 5, noir, TRAME.HIRSUTE)
  const T = P.rouge
  for (const [k, l, e] of [[0, 0.3, 0.012], [1, 0.2, 0.026]] as const) nappe(m, 20, 6, (u, w) => {
    // la couverture épouse le dos ; dessous, un feutre clair
    const a = (u * 2 - 1) * (1.75 - k * 0.35)
    const z = -0.03 + (w * 2 - 1) * l
    const q = courbe([[-0.35, 0.765, 0.178, 0.115], [-0.08, 0.735, 0.2, 0.12], [0.14, 0.74, 0.19, 0.13], [0.35, 0.79, 0.15, 0.135]])(z)
    return [sin(a) * (q[1] + e + 0.006 * abs(sin(a * 5))), q[0] + cos(a) * ((cos(a) > 0 ? q[2] : 0.23) + e), z]
  }, { mat: MAT.TEINTE, envers: true, uv: [0.12, 0.08], trame: () => [TRAME.SEULE], t: (u, w) => (k ? (abs(w - 0.5) > 0.4 ? C.or : (Math.round(u * 20) % 4 ? T : nuancer(T, 0.62))) : [214, 196, 160]) })
  for (const z of [-0.17, 0.12]) {
    for (const s of [-1, 1]) m.poutre([s * 0.17, 0.86, z], [s * -0.06, 1.03, z], 0.018, MAT.BOIS, C.bois, 6)
    tube(m, [[-0.2, 0.7, z], [-0.17, 0.5, z], [0, 0.487, z], [0.17, 0.5, z], [0.2, 0.7, z]], () => 0.009, 5, 12, MAT.UNI, [118, 78, 48])
  }
  m.poutre([0, 0.985, -0.24], [0, 0.985, 0.19], 0.018, MAT.BOIS, C.boisSombre, 6)
  for (const s of [-1, 1]) {
    // le couffin de sparte, plein à ras bord
    const [X, Z] = [s * 0.315, -0.03]
    nappe(m, 16, 10, (u, w) => {
      const a = u * TAU
      const [r, h] = courbe([[0, 0.05, 0.5], [0.12, 0.11, 0.49], [0.5, 0.135, 0.62], [0.86, 0.14, 0.8], [0.93, 0.148, 0.83], [1, 0.125, 0.82]])(w)
      return [X + sin(a) * r, h, Z + cos(a) * r * 1.4]
    }, { mat: MAT.CHAUME, boucle: true, uv: [0.9, 0.35], t: (u, w) => nuancer(P.chaume, (w > 0.84 ? 0.72 : 0.92) + 0.14 * sin(w * 40) * sin(u * 50)) })
    for (let i = 0; i < 15; i++) {
      const [b, q] = [i * 2.4, sqrt(i / 15)]
      m.sphere(X + sin(b) * q * 0.1, 0.83 + 0.03 * (1 - q), Z + cos(b) * q * 0.145, 0.036, MAT.UNI, nuancer(s > 0 ? [196, 92, 48] : [122, 134, 66], 0.8 + 0.35 * grain(i + s * 20)), 6)
    }
  }
  pattes(m, { x: 0.125, z: [-0.46, 0.28], r: [0.1, 0.05, 0.028, 0.029], t: (y) => meler(meler(gris, farine, 0.3 * lisse(0.6, 0.45, y)), noir, 0.3 * max(0, sin(y * 90)) * lisse(0.42, 0.3, y) * lisse(0.12, 0.2, y) + 0.6 * lisse(0.12, 0.05, y)), bout: sabot(m, 0.036, false), haut: 0.7 })
  return m
}

// ── Les oiseaux ──────────────────────────────────────────────────────────────
interface Aile { l: number; large: number; pointe: number; t: Teinte; bout: Teinte; barre?: Teinte; n: number; y: number; z: number }
/**
 * L'aile ouverte : l'avant-bras avance, la main recule, les rémiges s'écartent au
 * bout. L'alpha donne la part d'envergure : `machine` y plie le poignet.
 */
export function ailes(m: Maillage, o: Aile): void {
  const bord = courbe([[0, 0.5, -0.5], [0.22, 0.62, -0.54], [0.46, 0.7, -0.44], [0.62, 0.56, -0.34], [0.82, 0.12, -0.42 - o.pointe * 0.5], [1, -0.42 - o.pointe, -0.52 - o.pointe]])
  const N = serrer(o.n) * 2
  for (const s of [1, -1]) {
    m.os = s > 0 ? OS.AILE_D : OS.AILE_G
    for (const face of [1, -1]) nappe(m, N, 5, (u, w, i) => {
      const [av, ar] = bord(u)
      // les plumes festonnent le bord de fuite, de plus en plus déliées vers le bout
      const f = (i % 2 ? 0 : 0.05 + 0.13 * lisse(0.45, 1, u)) * (w > 0.9 ? 1 : 0)
      const z = mix(av, ar + f, w)
      const e = (1 - w) ** 0.6 * lisse(-0.02, 0.1, w) * 0.09 * (1 - 0.7 * u)
      return [s * u * o.l, o.y + (e * (face > 0 ? 1 : 0.25) + 0.05 * sin(u * PI) * (1 - w * 0.6)) * o.large, o.z + z * o.large]
    }, {
      mat: MAT.UNI, envers: s * face < 0, trame: (u) => [Math.round(u * 255)],
      t: (u, w) => {
        const i = Math.round(u * N)
        let t = meler(o.t, o.bout, lisse(0.6, 0.86, u + w * 0.12))
        if (o.barre && w > 0.3 && w < 0.7 && u < 0.72) t = meler(t, o.barre, 0.75)
        return nuancer(t, (face > 0 ? 1 : 0.84) * (0.9 + 0.12 * (i % 2)) * (w < 0.1 ? 0.88 : 1))
      },
    })
  }
  m.os = 0
}
function pigeon(vole: boolean): Maillage {
  const m = new Maillage(67)
  const bleu: Teinte = [138, 144, 156]
  const robe = (p: V3): Teinte => {
    // la gorge chatoie du vert au pourpre
    const col = vole ? lisse(0.05, 0.1, p[2]) * lisse(0.15, 0.11, p[2]) : lisse(0.11, 0.145, p[1]) * lisse(0.21, 0.175, p[1]) * lisse(-0.02, 0.03, p[2])
    return meler(meler(bleu, [58, 62, 72], vole ? lisse(-0.12, -0.16, p[2]) : lisse(-0.13, -0.17, p[2])), sin(p[1] * 130 + p[0] * 60) > 0 ? [70, 128, 104] : [128, 78, 124], 0.7 * col)
  }
  peau(m, vole ? [[0, 0.016, -0.215, 0.02, 0.005, 0.005], [0, 0.014, -0.16, 0.034, 0.012, 0.012], [0, 0.008, -0.09, 0.044, 0.034, 0.034], [0, 0, 0.0, 0.056, 0.044, 0.052], [0, 0.008, 0.07, 0.044, 0.038, 0.046], [0, 0.026, 0.115, 0.029, 0.028, 0.029], [0, 0.034, 0.15, 0.027, 0.026, 0.025], [0, 0.028, 0.178, 0.012, 0.012, 0.012], [0, 0.026, 0.184, 0.002, 0.002, 0.002]] : [[0, 0.07, -0.225, 0.018, 0.005, 0.005], [0, 0.082, -0.16, 0.032, 0.014, 0.014], [0, 0.1, -0.08, 0.049, 0.036, 0.036], [0, 0.112, 0.0, 0.06, 0.05, 0.054], [0, 0.135, 0.055, 0.05, 0.048, 0.05], [0, 0.18, 0.08, 0.032, 0.033, 0.034], [0, 0.216, 0.09, 0.028, 0.027, 0.026], [0, 0.22, 0.114, 0.018, 0.018, 0.018], [0, 0.216, 0.128, 0.002, 0.002, 0.002]], 10, 18, { t: robe, code: TRAME.PLUME })
  const [ty, tz] = vole ? [0.034, 0.165] : [0.219, 0.108]
  m.poutre([0, ty - 0.004, tz + 0.012], [0, ty - 0.012, tz + 0.044], 0.0075, MAT.UNI, [92, 84, 80], 5, 0.0015)
  m.sphere(0, ty + 0.002, tz + 0.018, 0.0065, MAT.UNI, [226, 220, 212], 5)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.021, ty + 0.006, tz - 0.002, 0.0068, MAT.UNI, [214, 104, 44], 6)
    m.sphere(s * 0.0245, ty + 0.006, tz - 0.001, 0.0042, MAT.UNI, [14, 10, 10], 5)
  }
  if (vole) {
    ailes(m, { l: 0.36, large: 0.15, pointe: 0.12, t: [150, 156, 168], bout: [62, 66, 78], barre: [66, 68, 78], n: 9, y: 0.022, z: 0.03 })
    for (let i = -2; i <= 2; i++) plume(m, [i * 0.007, 0.016, -0.13], [i * 0.028, 0.012, -0.255 + abs(i) * 0.008], 0.014, [0, 1, 0], [92, 98, 112])
  } else for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) plume(m, [s * 0.054, 0.142 - i * 0.022, 0.045 - i * 0.018], [s * (0.03 - i * 0.006), 0.104 - i * 0.006, -0.165 - i * 0.022], 0.026, [s, 0.45, 0], i === 1 ? [70, 72, 84] : [156, 162, 174], 0.008)
    m.poutre([s * 0.022, 0.07, 0.01], [s * 0.024, 0.006, 0.012], 0.0062, MAT.UNI, [196, 88, 72], 5)
    for (const b of [-0.5, 0, 0.5, PI]) m.poutre([s * 0.024, 0.006, 0.012], [s * 0.024 + sin(b) * 0.026, 0.003, 0.012 + cos(b) * 0.028], 0.0042, MAT.UNI, [196, 88, 72], 4, 0.002)
  }
  return m
}
function hirondelle(): Maillage {
  const m = new Maillage(68)
  const nuit: Teinte = [34, 42, 68]
  peau(m, [[0, 0.004, -0.13, 0.006, 0.004, 0.004], [0, 0.003, -0.08, 0.017, 0.012, 0.012], [0, 0, -0.01, 0.027, 0.021, 0.024], [0, 0.003, 0.05, 0.022, 0.019, 0.021], [0, 0.008, 0.085, 0.019, 0.017, 0.017], [0, 0.006, 0.108, 0.009, 0.008, 0.008], [0, 0.005, 0.114, 0.002, 0.002, 0.002]], 9, 14, { t: (p, a) => (p[2] > 0.07 && cos(a) < 0.1 ? [148, 60, 40] : cos(a) < -0.2 ? [232, 220, 198] : nuit), code: TRAME.PLUME })
  m.poutre([0, 0.004, 0.108], [0, 0.001, 0.126], 0.005, MAT.UNI, [20, 18, 20], 4, 0.001)
  // les deux filets de la queue
  for (const s of [-1, 1]) {
    plume(m, [s * 0.006, 0.003, -0.1], [s * 0.052, 0.004, -0.275], 0.009, [0, 1, 0], nuit)
    plume(m, [s * 0.003, 0.003, -0.1], [s * 0.02, 0.003, -0.175], 0.011, [0, 1, 0], nuancer(nuit, 0.8))
  }
  ailes(m, { l: 0.29, large: 0.088, pointe: 1.5, t: nuit, bout: [40, 36, 40], n: 8, y: 0.01, z: 0.03 })
  return m
}

/** le mouton : une toison qui frise, la tête et les pattes nues */
export const mouton = alleger(0.7, () => {
  const m = new Maillage(8)
  m.os = ECHINE
  const laine: Teinte = [226, 212, 184]
  const face: Teinte = [92, 74, 60]
  const motte = (p: V3): number => 0.012 * sin(p[0] * 34 + p[1] * 21) * sin(p[2] * 31 + p[1] * 13) + 0.008 * sin(p[2] * 53 + p[0] * 47)
  peau(m, [[0, 0.47, -0.4, 0.02, 0.02, 0.02], [0, 0.47, -0.37, 0.12, 0.1, 0.11], [0, 0.48, -0.27, 0.185, 0.145, 0.165], [0, 0.475, -0.1, 0.212, 0.155, 0.19], [0, 0.47, 0.08, 0.205, 0.155, 0.185], [0, 0.49, 0.21, 0.165, 0.145, 0.16], [0, 0.54, 0.29, 0.115, 0.115, 0.12], [0, 0.59, 0.33, 0.085, 0.085, 0.085], [0, 0.61, 0.345, 0.05, 0.05, 0.05]], 18, 24, { t: (p, a) => nuancer(laine, 0.93 + 0.12 * cos(a) + 3 * motte(p) - 0.2 * lisse(-0.6, -1, cos(a))), code: TRAME.LAINE, relief: motte })
  peau(m, [[0, 0.625, 0.29, 0.05, 0.05, 0.05], [0, 0.625, 0.33, 0.06, 0.056, 0.058], [0, 0.6, 0.39, 0.054, 0.05, 0.054], [0, 0.565, 0.445, 0.041, 0.039, 0.042], [0, 0.535, 0.485, 0.034, 0.031, 0.034], [0, 0.524, 0.503, 0.02, 0.018, 0.02], [0, 0.522, 0.508, 0.004, 0.004, 0.004]], 13, 16, { t: (p) => nuancer(face, 0.9 + 0.25 * lisse(0.42, 0.5, p[2])), code: TRAME.POIL })
  // le toupet de laine entre les oreilles
  peau(m, [[0, 0.68, 0.265, 0.01, 0.01, 0.01], [0, 0.682, 0.29, 0.05, 0.032, 0.03], [0, 0.668, 0.33, 0.052, 0.03, 0.03], [0, 0.65, 0.362, 0.03, 0.018, 0.02], [0, 0.644, 0.372, 0.004, 0.004, 0.004]], 10, 8, { t: laine, code: TRAME.LAINE, relief: motte })
  for (const s of [-1, 1]) {
    oeil(m, s * 0.049, 0.615, 0.392, 0.0115, [168, 128, 60], [54, 42, 34])
    poil(m, [[s * 0.05, 0.64, 0.325], [s * 0.1, 0.63, 0.32], [s * 0.15, 0.595, 0.33]], (u) => 0.026 * sin(PI * min(1, 0.22 + u * 0.8)) ** 0.8, 8, 7, (u) => (sin(u * TAU) > 0.3 ? [176, 126, 104] : face), TRAME.POIL, 0.36, [0, 0.4, 1])
  }
  peau(m, [[0, 0.52, -0.37, 0.03, 0.03, 0.03], [0, 0.47, -0.42, 0.034, 0.026, 0.03], [0, 0.38, -0.435, 0.03, 0.022, 0.026], [0, 0.32, -0.425, 0.006, 0.006, 0.006]], 8, 8, { t: nuancer(laine, 0.9), code: TRAME.LAINE })
  // les pattes sont courtes : le même os qu'aux autres, sous une toison qui descend au genou
  for (const [s, z, os] of [[-1, 0.18, OS.JAMBE_G], [1, 0.18, OS.JAMBE_D], [-1, -0.25, OS.JAMBE_D], [1, -0.25, OS.JAMBE_G]] as const) {
    m.os = os
    poil(m, [[s * 0.085, 0.46, z], [s * 0.1, 0.34, z + (z < 0 ? 0.015 : 0)], [s * 0.1, 0.25, z]], (u) => 0.066 - 0.026 * u, 9, 6, nuancer(laine, 0.86), TRAME.LAINE)
    poil(m, [[s * 0.1, 0.28, z], [s * 0.1, 0.16, z + (z < 0 ? -0.022 : 0.004)], [s * 0.1, 0.03, z]], (u) => 0.026 - 0.006 * sin(u * PI), 7, 7, face)
    sabot(m, 0.023, true)(s * 0.1, z - 0.004)
  }
  m.os = 0
  return m
})
/** la mouette : le manteau gris, le bout des ailes trempé dans l'encre */
export const mouette = alleger(0.6, () => {
  const m = new Maillage(9)
  const blanc: Teinte = [240, 238, 230]
  peau(m, [[0, 0.012, -0.34, 0.05, 0.008, 0.008], [0, 0.01, -0.26, 0.056, 0.016, 0.016], [0, 0.004, -0.15, 0.06, 0.05, 0.05], [0, 0, 0, 0.084, 0.068, 0.078], [0, 0.008, 0.11, 0.066, 0.058, 0.068], [0, 0.026, 0.185, 0.044, 0.043, 0.044], [0, 0.034, 0.24, 0.041, 0.039, 0.038], [0, 0.028, 0.28, 0.022, 0.021, 0.021], [0, 0.026, 0.292, 0.004, 0.004, 0.004]], 11, 18, { t: (p, a) => meler(blanc, [172, 180, 188], 0.85 * lisse(0.2, 0.6, cos(a)) * lisse(0.13, 0.06, p[2]) * lisse(-0.24, -0.18, p[2])), code: TRAME.PLUME })
  m.poutre([0, 0.026, 0.282], [0, 0.014, 0.345], 0.0125, MAT.UNI, [222, 172, 62], 6, 0.003)
  for (const s of [-1, 1]) m.sphere(s * 0.034, 0.04, 0.252, 0.007, MAT.UNI, [20, 18, 18], 5)
  ailes(m, { l: 0.86, large: 0.27, pointe: 0.75, t: [178, 186, 194], bout: [44, 46, 52], n: 12, y: 0.03, z: 0.04 })
  return m
})

/** ce que la scène charge : nom, modèle, et si la bête porte une ombre */
export const BETES: [string, () => Maillage, boolean][] = [
  ['chien', alleger(0.86, chien), true], ['dormeur', dormeur, true], ['poule', alleger(0.8, poule(false)), true], ['picore', alleger(0.8, poule(true)), true], ['coq', alleger(0.86, coq), true], ['poussin', poussin, true], ['chat', chat, true], ['chatte', chatte, true],
  ['chevre', alleger(0.84, () => chevre()), true], ['chevreau', alleger(0.84, () => chevre(true)), true], ['ane', alleger(0.82, ane), true], ['pigeon', alleger(0.8, () => pigeon(false)), true], ['envol', alleger(0.62, () => pigeon(true)), false], ['hirondelle', alleger(0.7, hirondelle), false],
]
/** les portées : la robe du modèle, réchauffée, noircie ou blanchie */
const ROBES: Partial<Record<Genus, [number, number, number][]>> = {
  poule: [[1, 1, 1], [1.16, 1.32, 1.5], [0.42, 0.44, 0.5], [1.1, 1.1, 0.95], [0.78, 0.66, 0.6]],
  chevre: [[1, 1, 1], [0.6, 0.52, 0.46], [1.12, 1.14, 1.18]],
  chevreau: [[1, 1, 1], [1.12, 1.18, 1.24], [0.62, 0.56, 0.52]],
  chat: [[1, 1, 1], [0.72, 0.8, 0.92], [1.12, 0.96, 0.78]],
  chatte: [[1.18, 1.0, 0.8], [0.95, 0.95, 1], [0.5, 0.48, 0.48]],
  dormeur: [[1, 1, 1], [1.4, 1.24, 1.02], [0.6, 0.58, 0.58]],
  ane: [[1, 1, 1], [0.72, 0.62, 0.55]],
}
const B: [number, number, number] = [1, 1, 1]

interface Etat {
  b: Bete
  x: number
  z: number
  lacet: number
  /** où elle va, ou null si elle reste là */
  but: [number, number] | null
  attente: number
  fuite: number
  /** le chien : depuis combien de temps il suit */
  suit: number
  robe: [number, number, number]
}

/** leur petite vie : elles picorent, dorment, s'écartent du chef ; un chien l'adopte un moment */
export class Betail {
  private l: Etat[]
  private g = 1
  constructor(betes: Bete[]) {
    this.l = betes.map((b, i) => ({ b, x: b[1], z: b[2], lacet: b[3], but: null, attente: (i * 0.73) % 3, fuite: 0, suit: 0, robe: ROBES[b[0]]?.[i % ROBES[b[0]]!.length] ?? B }))
  }
  private hasard(): number {
    this.g = (this.g * 16807) % 2147483647
    return this.g / 2147483647
  }
  image(F: Record<string, File12>, t: number, dt: number, nuit: boolean, chef: { px: number; pz: number } | null, sol: Obstacles | null, oeil: readonly number[] | null = null): void {
    /** un oiseau contourne l'œil d'au moins cinq mètres : une aile en gros plan barre toute l'image */
    const vole = (F1: File12, x: number, y: number, z: number, lacet: number, k: number, ph: number, bat: number, plane: number) => {
      if (oeil) {
        const [dx, dy, dz] = [x - oeil[0], y - oeil[1], z - oeil[2]]
        const d = hypot(dx, dy, dz)
        if (d < 7) {
          const r = (5 + (d * 2) / 7) / max(d, 0.2)
          ;[x, y, z] = [oeil[0] + dx * r, max(y, oeil[1] + dy * r), oeil[2] + dz * r]
        }
      }
      F1.mettre(x, y, z, lacet, B, k, ph, bat, plane)
    }
    this.l.forEach((e, i) => {
      const [g, x0, z0, l0, r, y = 0] = e.b
      const dc = chef ? hypot(chef.px - e.x, chef.pz - e.z) : 99
      if (g === 'chat' || g === 'chatte' || g === 'ane' || g === 'dormeur') return F[g].mettre(x0, y, z0, l0 + (g === 'chat' ? sin(t * 0.2 + i) * 0.15 : 0), e.robe, g === 'ane' ? 0.98 : g === 'chat' || g === 'chatte' ? 0.72 : 0.78, i)
      if (g === 'hirondelle') {
        if (nuit) return
        const w = t * (0.55 + (i % 4) * 0.06) + i * 1.7
        const [x, z] = [x0 + cos(w) * r + sin(w * 2.3) * 2.5, z0 + sin(w * 0.8) * r]
        const [dx, dz] = [-sin(w) * r + cos(w * 2.3) * 5.7, cos(w * 0.8) * r * 0.8]
        // quelques coups d'aile, une longue glissade
        return vole(F.hirondelle, x, 6.8 + sin(w * 1.4 + i) * 2.2 + (i % 3), z, Math.atan2(dx, dz), 1.25, i * 1.3, 11, lisse(0.1, 0.5, sin(w * 3)))
      }
      if (g === 'pigeon') {
        // une volée se pose, picore, et repart d'un coup quand on approche
        if (nuit) return
        if (dc < 2.4 && e.fuite <= 0) e.fuite = 9
        e.fuite -= dt
        const u = e.fuite > 0 ? sin((1 - e.fuite / 9) * PI) : 0
        for (let k = 0; k < 6; k++) {
          const b = k * 1.05 + i
          const q = r * (0.35 + (k % 3) * 0.3)
          const p = floor(t * 0.35 + k * 0.37)
          if (u > 0) {
            const w = b + (9 - e.fuite) * 1.1
            const R = q + u * 6
            vole(F.envol, e.x + cos(w) * R, 0.1 + u * (4.2 + k * 0.25), e.z + sin(w) * R, -w, 1.15, k * 1.7, 9, 0.75 * lisse(0.8, 0.95, u))
          } else F.pigeon.mettre(e.x + cos(b + sin(p * 1.9) * 0.3) * q, 0.015, e.z + sin(b + sin(p * 1.9) * 0.3) * q, p * 1.3 + k, k % 4 === 1 ? [1.5, 1.42, 1.34] : k % 4 === 3 ? [0.66, 0.62, 0.62] : B, 1.05, k)
        }
        return
      }
      // celles qui marchent
      const basse = g === 'poule' || g === 'coq' || g === 'poussin'
      const v = g === 'chien' ? 1.7 : g === 'chevre' ? 0.35 : g === 'chevreau' ? 0.6 : 0.45
      e.attente -= dt
      if (g === 'chien') {
        if (chef && dc < 3.2 && e.suit === 0) e.suit = 45
        if (e.suit > 0) {
          e.suit = max(0, e.suit - dt)
          e.but = chef && dc > 1.7 && dc < 14 ? [chef.px, chef.pz] : null
          if (e.suit === 0 || dc > 14) {
            e.suit = -20
            e.but = [x0, z0]
          }
        } else if (e.suit < 0) e.suit = min(0, e.suit + dt)
        if (nuit || (e.suit <= 0 && hypot(e.x - x0, e.z - z0) < 0.5)) {
          if (!chef || dc > 3.2 || e.suit < 0) return F.dormeur.mettre(e.x, 0, e.z, e.lacet, e.robe, 0.8, i)
        }
      } else if (dc < 1.5 && basse) {
        const k = 1.6 / max(0.1, dc)
        e.but = [e.x + (e.x - chef!.px) * k, e.z + (e.z - chef!.pz) * k]
        e.fuite = 0.9
      } else if (!e.but && e.attente < 0) {
        const [b, q] = [this.hasard() * 6.28, r * sqrt(this.hasard())]
        e.but = [x0 + cos(b) * q, z0 + sin(b) * q]
      }
      e.fuite = max(0, e.fuite - dt)
      let marche = 0
      if (e.but && !(nuit && g !== 'chien')) {
        const [dx, dz] = [e.but[0] - e.x, e.but[1] - e.z]
        const d = hypot(dx, dz)
        const w = v * (e.fuite > 0 ? 3.2 : g === 'chien' && dc > 3 ? 1.6 : 1)
        const [nx, nz] = [e.x + (dx / d) * w * dt, e.z + (dz / d) * w * dt]
        // la bête glisse le long de ce qui l'arrête, ou renonce
        const libre = (x: number, z: number) => sol?.libre(x, z, 0) !== false
        if (d < 0.15) e.but = null
        else if (libre(nx, nz)) [e.x, e.z] = [nx, nz]
        else if (libre(nx, e.z)) e.x = nx
        else if (libre(e.x, nz)) e.z = nz
        else if (g !== 'chien') e.but = null
        if (e.but) {
          const c = Math.atan2(dx, dz)
          e.lacet += Math.atan2(sin(c - e.lacet), cos(c - e.lacet)) * (1 - exp(-dt * 7))
          marche = min(1.2, w * (basse ? 1.3 : 0.6))
        } else e.attente = 1 + this.hasard() * 4
      }
      const pique = g === 'poule' && !marche && sin(t * 1.3 + i * 2.1) > -0.2 && sin(t * 6.5 + i) > -0.3
      const k = { chien: 0.66, poule: 0.46, coq: 0.52, poussin: 0.44, chevreau: 0.46 }[g as string] ?? 0.72
      F[pique ? 'picore' : g].mettre(e.x, 0, e.z, e.lacet, e.robe, borne(k * (0.95 + 0.1 * grain(i)), 0.1, 2), i * 1.3, marche)
    })
  }
}
