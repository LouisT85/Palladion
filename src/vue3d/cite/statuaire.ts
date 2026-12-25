import { SQUELETTE } from '../animation'
import { FIL } from '../codes'
import { C, MAT, Maillage, OS, PAS, type Teinte } from '../maillage'
import { borne, cross, dot, lisse, mix, norm, sub, type V3 } from '../maths'
import { avecFinesse, casque, courbe, nappe, personnage, tube, type Finesse, type Genre } from '../personnages'

/*
 * ═══════════════════════════════ LE STATUAIRE ═══════════════════════════════
 *
 * Une statue n'est pas une quille à laquelle on ajoute un nez : c'est un corps.
 * On prend donc ceux du tailleur d'hommes (personnages.ts), visage, mains et plis
 * compris, on leur donne une pose une fois pour toutes, puis on les coule dans le
 * marbre ou dans l'or. Le squelette est celui d'animation.ts, résolu ici à la main.
 *
 * Un moulage se garde : la deuxième statue du même modèle ne coûte que sa copie.
 */

const { PI, abs, cos, exp, hypot, max, min, sin, sqrt } = Math
const TAU = PI * 2

/** un pied : hauteur et avancée de la cheville, tangage de la semelle, écart de côté */
type Pied = [y: number, z: number, a: number, x?: number]
export interface Posture {
  corps: Genre
  /** place du bassin par rapport au repos, son lacet et son roulis */
  bassin?: [x: number, y: number, z: number, lacet?: number, roulis?: number]
  /** le buste : penché, tourné, incliné */
  dos?: V3
  /** la tête : lacet, tangage, puis de combien elle s'incline */
  tete?: V3
  pieds?: [gauche: Pied, droit: Pied]
  /** où va chaque main, et l'axe de ce qu'elle tient */
  droite?: [V3, V3]
  gauche?: [V3, V3]
  heaume?: 'ouvert' | 'ferme'
  /** la hampe : de combien elle passe derrière et devant le poing */
  lance?: [number, number]
  glaive?: boolean
  /** centre, lacet, tangage et rayon, puis ce qu'on y a ciselé */
  ecu?: [V3, number, number, number, Blason?]
  egide?: boolean
  /** les cheveux dénoués d'une déesse sur un corps à chignon */
  cheveux?: boolean
}

const DEBOUT: [Pied, Pied] = [[0.055, 0, 0], [0.055, 0, 0]]
export const POSTURES = {
  // le poids sur la jambe droite, le genou gauche pousse l'étoffe ; la lance dans une main, l'écu posé contre l'autre
  promachos: { corps: 'femme', bassin: [0.014, -0.006, 0, -0.06, -0.055], dos: [-0.02, 0.1, 0.05], tete: [-0.26, 0.13, 0.02], pieds: [[0.066, -0.055, 0.32, -0.02], [0.055, 0.012, 0]], droite: [[0.315, 0.975, 0.115], [0.02, 1, 0.03]], gauche: [[-0.306, 0.583, 0.112], [0.95, 0, 0.3]], heaume: 'ouvert', lance: [-0.94, 0.42], ecu: [[-0.315, 0.292, 0.15], -0.3, -0.13, 0.285], egide: true, cheveux: true },
  // la même, au combat : elle marche, la lance haute, l'égide en avant
  egide: { corps: 'femme', bassin: [0, -0.02, 0.02, 0.1, 0], dos: [0.1, 0.24, 0], tete: [-0.12, 0.1, 0], pieds: [[0.055, 0.15, -0.02, -0.01], [0.075, -0.16, 0.5, 0.01]], droite: [[0.26, 1.16, 0.06], [-0.25, -0.12, 0.95]], gauche: [[-0.27, 0.86, 0.24], [0.9, 0.1, 0.3]], heaume: 'ouvert', lance: [-0.55, 0.5], ecu: [[-0.27, 0.85, 0.3], -0.35, 0, 0.23], egide: true },
  // l'offrande : une femme voilée porte la coupe
  orante: { corps: 'drape', bassin: [-0.012, -0.004, 0, 0.05, 0.05], dos: [0.03, -0.05, -0.04], tete: [0.18, 0.2, 0.04], pieds: [[0.055, 0.01, 0], [0.066, -0.05, 0.3, 0.02]], droite: [[0.13, 0.86, 0.25], [0.2, 0.9, 0.2]], gauche: [[-0.13, 0.76, 0.2], [0.9, 0.1, 0.4]] },
  // ceux des frontons : la charge, la garde, le genou en terre, le blessé
  charge: { corps: 'civil', bassin: [0, -0.075, 0.03, 0.1, 0], dos: [0.2, -0.3, 0], tete: [0, -0.05, 0], pieds: [[0.055, 0.3, 0, -0.02], [0.09, -0.3, 0.75, 0.02]], droite: [[0.3, 1.14, -0.02], [-0.2, -0.16, 0.96]], gauche: [[-0.2, 0.86, 0.3], [0.9, 0, 0.3]], heaume: 'ferme', lance: [-0.42, 0.52], ecu: [[-0.2, 0.86, 0.36], -0.15, 0, 0.23, 'soleil'] },
  estoc: { corps: 'civil', bassin: [0, -0.06, 0, -0.15, 0], dos: [0.12, 0.35, 0], tete: [-0.1, 0, 0], pieds: [[0.055, 0.24, 0, -0.03], [0.075, -0.24, 0.5, 0.03]], droite: [[0.36, 0.98, -0.12], [0.1, 0.35, 0.9]], gauche: [[-0.26, 0.9, 0.24], [0.9, 0, 0.3]], heaume: 'ferme', glaive: true, ecu: [[-0.27, 0.88, 0.29], -0.4, 0, 0.22, 'taureau'] },
  genou: { corps: 'civil', bassin: [0, -0.27, 0, 0, 0], dos: [0.18, 0.2, 0], tete: [0, -0.2, 0], pieds: [[0.055, 0.21, 0, -0.03], [0.085, -0.3, 1.2, 0.02]], droite: [[0.24, 0.8, 0.05], [-0.05, 0.05, 1]], gauche: [[-0.17, 0.68, 0.3], [0.9, 0, 0.3]], heaume: 'ferme', lance: [-0.4, 0.62], ecu: [[-0.17, 0.62, 0.35], -0.1, 0.05, 0.23, 'trident'] },
  blesse: { corps: 'civil', bassin: [0, -0.505, 0, 0, 0], dos: [-0.62, 0.25, 0.05], tete: [0.5, 0.1, 0.12], pieds: [[0.075, 0.5, -1.1, -0.03], [0.055, 0.3, 0, 0.03]], droite: [[0.21, 0.05, -0.4], [0.2, 0.1, 0.95]], gauche: [[-0.07, 0.3, 0.02], [0.9, 0.3, 0.1]] },
} satisfies Record<string, Posture>
export type Modele = keyof typeof POSTURES

// ── La pose ──────────────────────────────────────────────────────────────────

type M3 = [V3, V3, V3]
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const fois = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]]
/** la rotation qui mène du repère `b` au repère `a` */
const mener = (a: M3, b: M3): M3 => [0, 1, 2].map((c) => [0, 1, 2].map((l) => a[0][l] * b[0][c] + a[1][l] * b[1][c] + a[2][l] * b[2][c])) as unknown as M3
const repere = (u: V3, n: V3): M3 => [u, n, cross(u, n)]
const mel = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const r2 = (a: number, x: number, y: number): [number, number] => [cos(a) * x - sin(a) * y, sin(a) * x + cos(a) * y]
const { hanche: HANCHE, genou: GENOU, cheville: CHEV, reins: REINS, nuque: NUQUE, ecartHanche: XH } = SQUELETTE

interface Jambe {
  a: number
  e: number
  p: number
  x: number
  h: [number, number]
}
type Os = (p: V3, n: V3) => [V3, V3]

function squelette(pose: Posture) {
  const [bx, by, bz, bl = 0, br = 0] = pose.bassin ?? [0, 0, 0]
  const [cp, ct, cr] = pose.dos ?? [0, 0, 0]
  const [tl, tp, ti] = pose.tete ?? [0, 0, 0]
  const [pg, pd] = pose.pieds ?? DEBOUT
  const H = HANCHE - 0.003 + by
  const jambe = (s: number, c: Pied): Jambe => {
    const h: [number, number] = [H + s * sin(br) * XH, bz - s * sin(bl) * XH]
    const v = [c[0] - h[0], c[1] - h[1]]
    const al = Math.acos(borne(hypot(v[0], v[1]), 0.15, 0.5597) / 0.56)
    const a = -(Math.atan2(v[1], -v[0]) + al)
    return { a, e: 2 * al, p: c[2] - a - 2 * al, x: c[3] ?? 0, h }
  }
  const [jg, jd] = [jambe(-1, pg), jambe(1, pd)]
  /** le dos se courbe des reins aux épaules ; la tête garde son cap */
  const tronc = (p: V3, n: V3, tete: number): [V3, V3] => {
    let [x, y, z] = p
    let [i, j, k] = n
    const w = lisse(0.62, 0.84, y)
    if (tete > 0) {
      y -= 0.031 * tete + NUQUE
      z += 0.008
      const [b, r, l] = [(tp - cp * 0.75) * tete, (ti - cr) * tete, -(tl - ct) * tete]
      ;[y, z] = r2(b, y, z)
      ;[x, y] = r2(r, x, y)
      ;[x, z] = r2(l, x, z)
      ;[j, k] = r2(b, j, k)
      ;[i, j] = r2(r, i, j)
      ;[i, k] = r2(l, i, k)
      y += NUQUE
      z -= 0.008
    }
    const [a, b, c] = [cp * mix(0.25, 1, w), mix(br, cr, w), -mix(bl, ct, w)]
    y -= REINS
    ;[y, z] = r2(a, y, z)
    ;[x, y] = r2(b, x, y)
    ;[x, z] = r2(c, x, z)
    ;[j, k] = r2(a, j, k)
    ;[i, j] = r2(b, i, j)
    ;[i, k] = r2(c, i, k)
    return [[x + bx, y + REINS + by, z + bz], [i, j, k]]
  }
  const membre = (j: Jambe, pied: boolean): Os => ([x, y, z], [nx, ny, nz]) => {
    const t = borne((HANCHE - y) / HANCHE, 0, 1)
    const wk = pied ? 1 : lisse(0.39, 0.28, y)
    const wa = pied ? 1 : lisse(0.095, 0.045, y)
    let v = r2(j.p * wa, y - CHEV, z)
    v = r2(j.e * wk, v[0] + CHEV - GENOU, v[1])
    v = r2(j.a, v[0] + GENOU - HANCHE, v[1])
    const m = r2(j.a + j.e * wk + j.p * wa, ny, nz)
    return [[x + j.x * t + bx * (1 - t), v[0] + j.h[0], v[1] + j.h[1]], [nx, m[0], m[1]]]
  }
  const ecart = (j: Jambe, y: number): [number, number] => {
    const v = r2(j.e * lisse(0.42, 0.25, y), y - GENOU, 0)
    const u = r2(j.a, v[0] + GENOU - HANCHE, v[1])
    return [u[0] + j.h[0] - y, u[1] + j.h[1]]
  }
  /** l'étoffe tombe de la taille, et les jambes la poussent */
  const etoffe: Os = (p, n) => {
    const [t, m] = tronc(p, n, 0)
    const y = p[1]
    const w = lisse(0.67, 0.45, y)
    if (w <= 0) return [t, m]
    const [g, d] = [ecart(jg, y), ecart(jd, y)]
    const f = p[2] / (hypot(p[0], p[2]) + 1e-4)
    const c = lisse(-0.085, 0.085, p[0])
    let ez = mix(g[1], d[1], c)
    ez = mix(ez, f > 0 ? max(g[1], d[1]) : min(g[1], d[1]), 0.62 * abs(f) * lisse(0, 0.1, abs(p[2])))
    const ey = mix(mix(g[0], d[0], c), max(g[0], d[0]), 0.3) * 0.8
    const ac = mix(jg.a, jd.a, c)
    const couche = lisse(0.3, 0.85, -ac) * lisse(-0.25, 0.35, f)
    const q: V3 = [p[0] + bx + mix(jg.x, jd.x, c) * 0.7, y + couche * (sin(-ac) * (max(p[2], 0) + 0.012) + mix(g[0], d[0], c) - ey) + ey + by * 0.12, p[2] + couche * 0.018 + ez]
    const r = r2(mix(jg.a + jg.e * 0.5, jd.a + jd.e * 0.5, c) * w * 0.6, m[1], m[2])
    const s = mel(t, q, w)
    return [[s[0], max(s[1], 0.012), s[2]], [m[0], r[0], r[1]]]
  }
  /** la main va au point `c`, ce qu'elle tient suit `axe` ; le coude se range dehors et en bas */
  const tendre = (s: number, but: [V3, V3] | undefined): ((p: V3, n: V3, rigide: boolean) => [V3, V3]) => {
    const k = (v: readonly number[]): V3 => [v[0] * s, v[1], v[2]]
    const [S0, E0, M0] = [k(SQUELETTE.epaule), k(SQUELETTE.coude), k(SQUELETTE.main)]
    const S = tronc(S0, [0, 1, 0], 0)[0]
    const c = but?.[0] ?? tronc(M0, [0, 1, 0], 0)[0]
    S[1] += 0.035 * lisse(0.95, 1.15, c[1] - by)
    const v = sub(c, S)
    const m = borne(hypot(...v), 0.07, 0.4545)
    const d = norm(v)
    const M = plus(S, d, m)
    const x = (m * m - 0.01035) / (2 * m)
    const h = sqrt(max(0, 0.04696 - x * x))
    const o0: V3 = [s * 0.6, -0.72, -0.42]
    const o = norm(plus(o0, d, -dot(o0, d)))
    const E = plus(plus(S, d, x), o, h)
    const [u, g, u0, g0] = [norm(sub(E, S)), norm(sub(M, E)), norm(sub(E0, S0)), norm(sub(M0, E0))]
    const [nn, n0] = [norm(cross(o, d)), norm(cross(u0, g0))]
    const q1 = mener(repere(u, nn), repere(u0, n0))
    const q2 = mener(repere(g, nn), repere(g0, n0))
    const z = but ? norm(but[1]) : fois(q2, [0, 0, 1])
    const y = norm(plus([-g[0], -g[1], -g[2]], z, dot(g, z)))
    const y0 = norm([-g0[0], -g0[1], 0])
    const q3 = mener([cross(y, z), y, z], [cross(y0, [0, 0, 1]), y0, [0, 0, 1]])
    return (p, n, rigide) => {
      const e = rigide ? 1 : lisse(0.79, 0.675, p[1])
      const w = rigide ? 1 : lisse(0.588, 0.548, p[1])
      const a = mel(plus(S, fois(q1, sub(p, S0))), plus(E, fois(q2, sub(p, E0))), e)
      return [mel(a, plus(M, fois(q3, sub(p, M0))), w), mel(mel(fois(q1, n), fois(q2, n), e), fois(q3, n), w)]
    }
  }
  return { tronc, etoffe, jambes: [membre(jg, false), membre(jd, false), membre(jg, true), membre(jd, true)], bras: [tendre(-1, pose.gauche), tendre(1, pose.droite)] }
}

// ── Ce qu'on ajoute au corps ─────────────────────────────────────────────────

/** de quoi chaque sommet du moulage est fait ; la statue choisit ensuite ses couleurs */
const GRAIN = { CHAIR: 0, ETOFFE: 1, POIL: 2, BRONZE: 3, OR: 4, CRIN: 5, HAMPE: 6 } as const
/** le tour du buste d'une femme, de la gorge aux côtes : demi-largeur, devant, derrière. Voir `buste` dans personnages.ts */
const TORSE = courbe([[0.76, 0.095, 0.073, 0.066], [0.82, 0.104, 0.079, 0.073], [0.87, 0.11, 0.081, 0.079], [0.91, 0.113, 0.074, 0.08], [0.94, 0.11, 0.062, 0.075], [0.962, 0.092, 0.05, 0.066], [0.985, 0.066, 0.043, 0.056]])

/** l'égide : une collerette d'écailles bordée de serpents, la gorgone au milieu */
function collerette(m: Maillage, fin: Finesse): void {
  m.os = OS.TRONC
  const NU = [26, 52, 78, 104][fin]
  const RANGS = [3, 5, 6, 6][fin]
  const bas = (a: number) => 0.838 - 0.02 * cos(a) + 0.026 * abs(sin(a)) ** 3
  // chaque rang d'écailles recouvre le suivant : la nappe fait la marche
  nappe(m, NU, RANGS * 2, (u, v, i, j) => {
    const a = u * TAU
    const r = Math.floor(j / 2)
    const pointe = (i + (r % 2) * 2) % 4
    const bord = j % 2 === 0
    const dy = bord ? [-0.013, -0.004, 0.006, -0.004][pointe] : 0
    const y = mix(bas(a), 0.984, (r + (bord ? 0 : 0.8)) / RANGS) + dy
    const [w, av, ar] = TORSE(y)
    const devant = cos(a) > 0
    const sein = devant ? 0.024 * exp(-(((abs(sin(a)) * 0.12 - 0.046) / 0.032) ** 2) - ((y - 0.866) / 0.032) ** 2) : 0
    const k = 0.027 + sein + (bord ? 0.0085 - abs(pointe - 2) * 0.0012 : 0) + 0.004 * (1 - v)
    return [sin(a) * (w + k), y, cos(a) * ((devant ? av : ar) + k)]
  }, { mat: MAT.BRONZE, boucle: true, t: (u, v) => {
    const j = Math.round(v * RANGS * 2)
    const c = j % 2 ? 0.62 : Math.round(u * NU + (j % 4 ? 2 : 0)) % 4 === 0 ? 1.22 : 0.98
    return [156 * c, 112 * c, 58 * c]
  } })
  if (fin === 0) return
  // les serpents de la frange se tordent
  const nb = fin > 1 ? 18 : 13
  for (let i = 0; i < nb; i++) {
    const a = ((i + 0.5) / nb) * TAU
    const y = bas(a) - 0.004
    const [w, av, ar] = TORSE(y)
    const p = (d: number, dy: number, da: number): V3 => [sin(a + da) * (w + 0.036 + d), y + dy, cos(a + da) * ((cos(a) > 0 ? av : ar) + 0.036 + d)]
    tube(m, [p(-0.004, 0.012, 0), p(0.01, -0.006, 0.09), p(0.006, -0.021, -0.02), p(0.017, -0.026, -0.12)], (q) => 0.0056 * (1 - 0.4 * q), 4, fin > 1 ? 7 : 4, MAT.BRONZE, C.or)
  }
  masque(m, 'gorgone', [0, 0.879, 0.117], 0.033, 0, fin)
}

/** sous l'égide, une cordelière serre le rabat ; on la mesure sur les plis eux-mêmes */
const TAILLE = 0.742
const serrer = (y: number) => 1 - 0.13 * exp(-(((y - TAILLE) / 0.03) ** 2))
function ceinture(m: Maillage, corps: Maillage, fin: Finesse): void {
  const N = 24
  const tour = new Float32Array(N).fill(0.09)
  const f = new Float32Array(corps.tampon().buffer)
  const o = corps.tampon()
  for (let i = 0; i < corps.n; i++) {
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    if (abs(y - TAILLE) > 0.03 || (o[i * PAS + 28] !== MAT.TEINTE && o[i * PAS + 28] !== MAT.TISSU) || hypot(x, z) > 0.2) continue
    const k = Math.round((Math.atan2(x, z) / TAU + 1) * N) % N
    tour[k] = max(tour[k], hypot(x, z))
  }
  const R = (a: number) => {
    const u = ((a / TAU + 2) % 1) * N
    const k = Math.floor(u)
    return mix(tour[k % N], tour[(k + 1) % N], u - k) * serrer(TAILLE) + 0.004
  }
  m.os = OS.TRONC
  const n = [16, 26, 40, 56][fin]
  tube(m, Array.from({ length: n + 1 }, (_, i): V3 => [sin((i / n) * TAU) * R((i / n) * TAU), TAILLE, cos((i / n) * TAU) * R((i / n) * TAU)]), () => 0.0085, fin ? 5 : 4, n, MAT.BRONZE, C.or, 0.6)
  const z = R(0)
  m.sphere(0, TAILLE, z + 0.004, 0.015, MAT.BRONZE, C.or, 7)
  for (const s of [-1, 1]) tube(m, [[0, TAILLE, z + 0.006], [s * 0.016, TAILLE - 0.03, z + 0.012], [s * 0.011, TAILLE - 0.066, z + 0.016]], (u) => 0.0062 - 0.002 * u, 4, 4, MAT.BRONZE, C.or)
}

/** ce qui bosse d'un point : une cloche autour de (a, b) */
const bosse = (x: number, y: number, a: number, b: number, w: number, h: number) => exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)
type Relief = (x: number, y: number) => [z: number, t: Teinte | null]
const NOIR: Teinte = [44, 30, 22]
const RELIEFS: Record<'gorgone' | 'lion', Relief> = {
  // les yeux ronds, le nez épaté, le rire et la langue : elle doit faire peur de loin
  gorgone: (x, y) => {
    const q = abs(x)
    const rire = -0.4 + 0.5 * x * x
    const z = 0.34 * sqrt(max(0, 1 - 0.9 * (x * x + y * y))) + 0.12 * bosse(q, y, 0.3, 0.36 + 0.1 * q, 0.3, 0.08) - 0.12 * bosse(q, y, 0.34, 0.13, 0.2, 0.15) + 0.17 * bosse(q, y, 0.34, 0.13, 0.12, 0.1) + 0.14 * bosse(x, 0, 0, 0, 0.1, 1) * lisse(0.4, 0.05, y) * lisse(-0.24, -0.1, y) + 0.12 * bosse(x, y, 0, -0.1, 0.24, 0.08) + 0.09 * bosse(q, y, 0.55, -0.16, 0.2, 0.2)
    const bouche = lisse(0.13, 0.05, abs(y - rire)) * lisse(0.6, 0.42, q)
    const langue = bosse(x, y, 0, -0.56, 0.16, 0.18)
    return [z - 0.12 * bouche + 0.2 * langue, langue > 0.4 ? [150, 52, 36] : bouche > 0.5 ? NOIR : bosse(q, y, 0.34, 0.13, 0.07, 0.06) > 0.5 ? NOIR : null]
  },
  lion: (x, y) => {
    const q = abs(x)
    const z = 0.3 * sqrt(max(0, 1 - 0.9 * (x * x + y * y))) + 0.42 * bosse(x, y, 0, -0.24, 0.34, 0.26) + 0.2 * bosse(x, 0, 0, 0, 0.17, 1) * lisse(0.6, 0.2, y) * lisse(-0.2, 0, y) + 0.12 * bosse(q, y, 0.3, 0.36, 0.2, 0.1) - 0.14 * bosse(q, y, 0.32, 0.18, 0.13, 0.1) + 0.12 * bosse(q, y, 0.2, -0.2, 0.13, 0.13) + 0.34 * bosse(q, y, 0.58, 0.62, 0.15, 0.17)
    const gueule = bosse(x, y, 0, -0.52, 0.27, 0.13)
    return [z - 0.4 * gueule, gueule > 0.35 ? NOIR : bosse(q, y, 0.32, 0.18, 0.08, 0.06) > 0.5 || bosse(x, y, 0, -0.03, 0.12, 0.05) > 0.6 ? [70, 48, 32] : null]
  },
}
/** un mascaron tourné vers +Z : le visage en ronde-bosse dans sa couronne de serpents ou sa crinière */
export function masque(m: Maillage, quoi: 'gorgone' | 'lion', [x, y, z]: V3, r: number, lacet: number, fin: Finesse = 1, mat: number = MAT.BRONZE, t: Teinte = C.or): void {
  const [NA, NR, NC] = ([[14, 4, 2], [26, 8, 3], [40, 12, 4], [56, 16, 6]] as const)[fin]
  const F = RELIEFS[quoi]
  const meches = quoi === 'lion' ? 13 : 11
  m.dans(x, y, z, lacet, () => {
    nappe(m, NA, NR + NC, (u, _v, _i, j) => {
      const a = u * TAU
      if (j <= NR) {
        const d = (j / NR) * 0.98 + 0.001
        const [px, py] = [sin(a) * d, cos(a) * d]
        return [px * r * 0.94, py * r, F(px, py)[0] * r]
      }
      // les mèches ondulent, et la dernière rangée rentre dans le mur
      const w = (j - NR) / NC
      const o = 0.5 + 0.5 * cos(a * meches + w * 2.6)
      const d = 1 + w * (quoi === 'lion' ? 0.42 : 0.3) + o * 0.14 * w
      return [sin(a) * d * r, cos(a) * d * r, (0.12 + 0.2 * o * sin(min(1, w + 0.25) * PI) - 0.14 * w) * r]
    }, { mat, boucle: true, t: (u, v) => {
      const a = u * TAU
      const j = Math.round(v * (NR + NC))
      if (j > NR) return [t[0] * (0.5 + 0.35 * (0.5 + 0.5 * cos(a * meches + ((j - NR) / NC) * 2.6))), t[1] * (0.46 + 0.32 * (0.5 + 0.5 * cos(a * meches + ((j - NR) / NC) * 2.6))), t[2] * 0.6]
      const d = j / NR
      return F(sin(a) * d, cos(a) * d)[1] ?? t
    } })
  })
}

export type Blason = 'gorgone' | 'soleil' | 'chouette' | 'taureau' | 'lambda' | 'trident' | 'nu'
/**
 * Le bouclier rond, tourné vers +Z, bombé d'un trait : l'orle plat, la gorge, la
 * coupe, et le blason en relief. `t` peint la coupe ; `null` la laisse de bronze.
 */
export function ecu(m: Maillage, r: number, b: Blason, t: Teinte | null = null, seg = 32, orle: Teinte = C.or): void {
  const P: [number, number][] = [[0, 0.3], [0.2, 0.292], [0.42, 0.262], [0.6, 0.212], [0.74, 0.144], [0.82, 0.085], [0.825, 0.055], [0.865, 0.05], [0.87, 0.075], [0.985, 0.06], [1, 0.03], [0.985, 0.0]]
  const de = (i: number, j: number): V3 => [sin((i / seg) * TAU) * P[j][0] * r, cos((i / seg) * TAU) * P[j][0] * r, P[j][1] * r]
  const rang = (j0: number, j1: number, mat: number, c: Teinte) => {
    const b0 = m.n
    for (let j = j0; j <= j1; j++) {
      const [p, q] = [P[max(j0, j - 1)], P[min(j1, j + 1)]]
      const [nr, nz] = norm([p[1] - q[1], q[0] - p[0], 0])
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU
        m.sommet(de(i, j), norm([sin(a) * nr, cos(a) * nr, nz]), c, a * P[j][0] * r, P[j][0] * r, mat)
      }
    }
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < seg; i++) {
      const k = b0 + j * (seg + 1) + i
      m.idx.push(k, k + seg + 2, k + seg + 1, k, k + 1, k + seg + 2)
    }
  }
  rang(0, 5, t ? MAT.UNI : MAT.BRONZE, t ?? C.bronze)
  rang(5, 7, MAT.BRONZE, [120, 78, 40])
  rang(7, 11, MAT.BRONZE, orle)
  // le revers : du bois et du cuir, qu'on ne voit que de côté
  m.poutre([0, 0, r * 0.02], [0, 0, 0], r * 0.97, MAT.BOIS, C.boisSombre, 16)
  if (b === 'nu') return
  const hz = (x: number, y: number) => {
    const d = hypot(x, y)
    let i = 0
    while (i < 5 && d > P[i + 1][0]) i++
    return mix(P[i][1], P[i + 1][1], borne((d - P[i][0]) / (P[i + 1][0] - P[i][0]), 0, 1))
  }
  /** une forme plate posée sur la bosse : des triangles en éventail autour de `c` */
  const forme = (pts: [number, number][], c: [number, number], q: Teinte, mat: number = MAT.BRONZE) => {
    const e = 0.022
    const o = m.sommet([c[0] * r, c[1] * r, (hz(...c) + e * 1.6) * r], [0, 0, 1], q, 0, 0, mat)
    pts.forEach(([x, y]) => m.sommet([x * r, y * r, (hz(x, y) + e) * r], norm([x * 0.5 + (x - c[0]) * 0.6, y * 0.5 + (y - c[1]) * 0.6, 1]), q, x * r, y * r, mat))
    const N = pts.length
    const sens = pts.reduce((a, [x, y], i) => a + x * pts[(i + 1) % N][1] - y * pts[(i + 1) % N][0], 0) > 0
    for (let i = 0; i < N; i++) {
      const [e, f] = [o + 1 + i, o + 1 + ((i + 1) % N)]
      m.idx.push(o, sens ? e : f, sens ? f : e)
    }
  }
  const O: Teinte = t && t[0] + t[1] + t[2] > 480 ? P_ROUGE : C.or
  const M = O === C.or ? MAT.BRONZE : MAT.UNI
  if (b === 'gorgone') {
    masque(m, 'gorgone', [0, 0, 0.225 * r], 0.36 * r, 0, seg > 36 ? 2 : seg > 20 ? 1 : 0)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU
      m.sphere(sin(a) * r * 0.67, cos(a) * r * 0.67, 0.185 * r, r * 0.026, MAT.BRONZE, C.or, 4)
    }
  } else if (b === 'soleil') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const l = i % 2 ? 0.46 : 0.66
      const p = (d: number, w: number): [number, number] => [sin(a + w) * d, cos(a + w) * d]
      forme([p(0.2, -0.24), p(l * 0.7, -0.07), p(l, 0), p(l * 0.7, 0.07), p(0.2, 0.24)], p(0.3, 0), O, M)
    }
    m.sphere(0, 0, 0.29 * r, 0.15 * r, MAT.BRONZE, C.or, 10, 0.15 * r)
  } else if (b === 'chouette') {
    forme([[-0.02, 0.5], [-0.24, 0.52], [-0.3, 0.3], [-0.3, 0], [-0.16, -0.34], [0.02, -0.52], [0.2, -0.32], [0.3, 0], [0.3, 0.3], [0.24, 0.52]], [0, 0.05], O, M)
    for (const s of [-1, 1]) {
      m.sphere(s * 0.12 * r, 0.3 * r, 0.28 * r, 0.085 * r, MAT.UNI, C.creme, 8)
      m.sphere(s * 0.12 * r, 0.3 * r, 0.34 * r, 0.045 * r, MAT.UNI, C.noir, 6)
      m.poutre([s * 0.08 * r, -0.36 * r, 0.24 * r], [s * 0.12 * r, -0.6 * r, 0.21 * r], 0.022 * r, M, O, 4)
      for (let i = 0; i < 3; i++) m.poutre([s * (0.12 + i * 0.05) * r, (0.1 - i * 0.02) * r, 0.31 * r], [s * (0.08 + i * 0.05) * r, (-0.22 - i * 0.01) * r, 0.29 * r], 0.012 * r, MAT.UNI, C.noir, 3)
    }
    m.poutre([0, 0.26 * r, 0.34 * r], [0, 0.17 * r, 0.35 * r], 0.03 * r, MAT.UNI, C.noir, 4, 0.006 * r)
  } else if (b === 'taureau') {
    forme([[0, 0.24], [-0.2, 0.26], [-0.24, 0.06], [-0.15, -0.3], [0, -0.42], [0.15, -0.3], [0.24, 0.06], [0.2, 0.26]], [0, -0.05], O, M)
    for (const s of [-1, 1]) {
      forme([[s * 0.16, 0.2], [s * 0.42, 0.24], [s * 0.52, 0.52], [s * 0.36, 0.36], [s * 0.16, 0.32]], [s * 0.34, 0.28], O, M)
      m.sphere(s * 0.11 * r, 0.05 * r, 0.31 * r, 0.03 * r, MAT.UNI, C.noir, 5)
    }
  } else if (b === 'lambda') {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const p = (u: number): V3 => [s * 0.42 * u * r, (0.5 - 0.92 * u) * r, (hz(s * 0.42 * u, 0.5 - 0.92 * u) + 0.005) * r]
      m.poutre(p(i / 4), p((i + 1) / 4), 0.065 * r, M, O, 6)
    }
  } else {
    for (const x of [-0.3, 0, 0.3]) m.poutre([x * r, 0.02 * r, (hz(x, 0.02) + 0.01) * r], [x * 1.05 * r, (x ? 0.4 : 0.5) * r, (hz(x, 0.4) + 0.01) * r], 0.034 * r, M, O, 5, 0.012 * r)
    m.poutre([-0.3 * r, 0.02 * r, 0.3 * r], [0.3 * r, 0.02 * r, 0.3 * r], 0.034 * r, M, O, 5)
    m.poutre([0, 0.02 * r, 0.32 * r], [0, -0.55 * r, 0.25 * r], 0.034 * r, M, O, 5)
  }
}
const P_ROUGE: Teinte = [142, 63, 43]

// ── Le moulage ───────────────────────────────────────────────────────────────

interface Moulage {
  p: Float32Array
  n: Float32Array
  /** la clarté du modelé : creux des plis, orbites, bouche */
  l: Float32Array
  g: Uint8Array
  idx: Uint32Array
}
const gardes = new Map<string, Moulage>()
/** les corps nus d'attitude, un par taille : trois guerriers sortent du même */
const patrons = new Map<string, Maillage>()
const patron = (g: Genre, fin: Finesse): Maillage => {
  let m = patrons.get(g + fin)
  if (!m) patrons.set(g + fin, (m = personnage(g)))
  return m
}
const clarte = (r: number, v: number, b: number) => 0.3 * r + 0.55 * v + 0.15 * b

/** ce que vaut un sommet du modèle, une fois en pierre */
function lire(mat: number, c: Uint8Array, k: number, os: number, p: V3, peau: number, poil: number): [number, number] {
  const l = clarte(c[k + 16], c[k + 17], c[k + 18])
  if (c[k + 31]) return [GRAIN.HAMPE, l / 128]
  if (mat === MAT.BRONZE) return [c[k + 16] > 200 ? GRAIN.OR : GRAIN.BRONZE, l / 128]
  if (mat === MAT.TEINTE || mat === MAT.TISSU) {
    const r = l / (mat === MAT.TEINTE ? 205 : 214)
    // la pierre ne garde rien de la bande tissée, plus sombre que le plus creux des plis
    return [GRAIN.ETOFFE, r < 0.56 && p[1] < 0.9 ? borne(r / 0.47, 0.7, 1.1) : r]
  }
  if (os === OS.TETE && c[k + 16] > 110 && c[k + 17] < c[k + 16] * 0.2) return [GRAIN.CRIN, c[k + 16] / 220]
  const r = l / peau
  const oeil = os === OS.TETE && p[2] > 0.028 && abs(p[1] - 1.1185) < 0.02 && abs(abs(p[0]) - 0.0225) < 0.02
  // le modèle dit lui-même ce qui est chair et ce qui est poil : une bouche sombre n'est pas une mèche
  const fil = mat === MAT.UNI ? c[k + 30] : 0
  if (fil === FIL.POIL_U || fil === FIL.POIL_V) return [GRAIN.POIL, borne(l / poil, 0.5, 1.4)]
  if (fil !== FIL.CHAIR && !oeil && r < 0.42 && (os === OS.TETE || os === OS.TRONC || p[1] > 0.8)) return [GRAIN.POIL, borne(l / poil, 0.5, 1.4)]
  return [GRAIN.CHAIR, oeil ? mix(r, 1, 0.25) : r]
}

function mouler(q: Posture, fin: Finesse, seule: boolean): Moulage {
  const { cheveux } = q
  const parts: Maillage[] = avecFinesse(fin, () => {
    const l = [patron(q.corps, fin)]
    if (cheveux) l.push(patron('femme2', fin))
    const plus1 = new Maillage(1)
    if (q.heaume) casque(plus1, { mat: MAT.BRONZE, t: C.bronze, crin: { mat: MAT.UNI, t: [220, 30, 30], haut: q.heaume === 'ouvert' ? 0.078 : 0.06 }, ferme: q.heaume === 'ferme' })
    if (q.egide) {
      collerette(plus1, fin)
      ceinture(plus1, l[0], fin)
    }
    if (q.lance || q.glaive) {
      const [X, Y, Z] = SQUELETTE.main
      plus1.os = OS.BRAS_D
      const [a, b] = q.lance ?? [0, 0]
      plus1.marque = q.lance ? 1 : 0
      const s = fin > 1 ? 8 : 5
      if (q.lance) {
        plus1.poutre([X, Y, Z + a], [X, Y, Z + b], 0.0095, MAT.BRONZE, C.bronze, s)
        plus1.poutre([X, Y, Z + b], [X, Y, Z + b + 0.03], 0.012, MAT.BRONZE, C.or, s, 0.024)
        plus1.poutre([X, Y, Z + b + 0.03], [X, Y, Z + b + 0.16], 0.024, MAT.BRONZE, C.or, s, 0.001)
      } else {
        plus1.poutre([X, Y, Z - 0.05], [X, Y, Z + 0.05], 0.012, MAT.BRONZE, C.or, s)
        plus1.boite(X, Y - 0.008, Z + 0.055, 0.085, 0.016, 0.016, MAT.BRONZE, C.or, true)
        plus1.poutre([X, Y, Z + 0.06], [X, Y, Z + 0.3], 0.017, MAT.BRONZE, C.bronze, 4, 0.012)
        plus1.poutre([X, Y, Z + 0.3], [X, Y, Z + 0.37], 0.012, MAT.BRONZE, C.bronze, 4, 0.001)
      }
    }
    l.push(plus1)
    if (q.ecu) {
      const e = new Maillage(1)
      const [, lacet, site, r, blason = 'gorgone'] = q.ecu
      // l'ébauche garde un écu lisse : son relief percerait sous celui de la figure finie
      ecu(e, r, cheveux && !fin && !seule ? 'nu' : blason, null, fin > 1 ? 40 : fin || seule ? 28 : 14)
      const f = new Float32Array(e.tampon().buffer)
      const s = new Int8Array(e.tampon().buffer)
      // incliné, tourné, porté à sa place : il ne suit aucun os
      for (let i = 0; i < e.n; i++) {
        const v: V3 = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
        const n: V3 = [s[i * PAS + 12] / 127, s[i * PAS + 13] / 127, s[i * PAS + 14] / 127]
        for (const w of [v, n]) {
          ;[w[1], w[2]] = r2(site, w[1], w[2])
          ;[w[0], w[2]] = r2(-lacet, w[0], w[2])
        }
        f.set(plus(v, q.ecu[0]), i * 8)
        s.set(n.map((x) => Math.round(x * 127)), i * PAS + 12)
        e.tampon()[i * PAS + 29] = 99
      }
      l.push(e)
    }
    return l
  })
  const S = squelette(q)
  const nt = parts.reduce((a, m) => a + m.n, 0)
  const r = { p: new Float32Array(nt * 3), n: new Float32Array(nt * 3), l: new Float32Array(nt), g: new Uint8Array(nt) }
  const idx: number[] = []
  let k = 0
  parts.forEach((m, part) => {
    const o = m.tampon()
    const f = new Float32Array(o.buffer, o.byteOffset, m.n * (PAS / 4))
    const s = new Int8Array(o.buffer, o.byteOffset, m.n * PAS)
    const [peau, poil] = part === 1 && cheveux ? [141, 24] : [clarteDe(q.corps), POILS[q.corps] ?? 41]
    const vers = new Int32Array(m.n).fill(-1)
    const pris = (i: number): boolean => {
      if (!cheveux || part > 1) return true
      // le corps vient de l'une, la tête et la chevelure de l'autre
      const os = o[i * PAS + 29]
      const c = clarte(o[i * PAS + 16], o[i * PAS + 17], o[i * PAS + 18])
      const tete = os === OS.TETE
      return part === 0 ? !tete : (tete && !(o[i * PAS + 16] > 100 && o[i * PAS + 18] < 70 && f[i * 8 + 1] > 1.12)) || (os === OS.TRONC && c < 45 && f[i * 8 + 1] > 0.8 && o[i * PAS + 28] === MAT.UNI)
    }
    for (let t = 0; t < m.idx.length; t += 3) {
      const T = [m.idx[t], m.idx[t + 1], m.idx[t + 2]]
      if (!pris(T[0]) || !pris(T[1]) || !pris(T[2])) continue
      for (const i of T) {
        if (vers[i] >= 0) continue
        vers[i] = k
        let p: V3 = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
        let n: V3 = [s[i * PAS + 12] / 127, s[i * PAS + 13] / 127, s[i * PAS + 14] / 127]
        const os = o[i * PAS + 29]
        const [g, l] = lire(o[i * PAS + 28], o, i * PAS, os, p, peau, poil)
        if (q.egide && g === GRAIN.ETOFFE) p = [p[0] * serrer(p[1]), p[1], p[2] * serrer(p[1])]
        if (os === OS.TETE) [p, n] = S.tronc(p, n, 1)
        else if (os === OS.CUISSE_G) [p, n] = S.jambes[0](p, n)
        else if (os === OS.CUISSE_D) [p, n] = S.jambes[1](p, n)
        else if (os === OS.PIED_G) [p, n] = S.jambes[2](p, n)
        else if (os === OS.PIED_D) [p, n] = S.jambes[3](p, n)
        else if (os === OS.HUMERUS_G || os === OS.BRAS_G) [p, n] = S.bras[0](p, n, os === OS.BRAS_G)
        else if (os === OS.HUMERUS_D || os === OS.BRAS_D) [p, n] = S.bras[1](p, n, os === OS.BRAS_D)
        else if (os === OS.ETOFFE) [p, n] = S.etoffe(p, n)
        else if (os !== 99) [p, n] = S.tronc(p, n, lisse(0.985, 1.045, p[1]))
        // le tailleur modèle face à lui : sa droite est notre gauche
        r.p.set([-p[0], p[1], p[2]], k * 3)
        r.n.set([-n[0], n[1], n[2]], k * 3)
        if (g === GRAIN.CRIN) r.n.set([n[0], -n[1], -n[2]], k * 3)
        r.l[k] = l
        r.g[k++] = g
      }
      if (r.g[vers[T[0]]] === GRAIN.CRIN) idx.push(vers[T[0]], vers[T[1]], vers[T[2]])
      else idx.push(vers[T[0]], vers[T[2]], vers[T[1]])
    }
  })
  return { p: r.p.slice(0, k * 3), n: r.n.slice(0, k * 3), l: r.l.slice(0, k), g: r.g.slice(0, k), idx: new Uint32Array(idx) }
}
const PEAUX: Partial<Record<Genre, number>> = { femme: 178, femme2: 142, drape: 167, civil: 151, citoyen: 162, civil2: 126 }
const POILS: Partial<Record<Genre, number>> = { femme: 42, femme2: 24, drape: 71, civil: 42, citoyen: 52, civil2: 24 }
const clarteDe = (g: Genre) => PEAUX[g] ?? 150

/** habille d'avance un des corps d'où sort la déesse : le moulage qui suit n'a plus qu'à le poser, et l'image ne s'arrête pas */
export const degrossir = (g: Genre, fin: Finesse): void => void avecFinesse(fin, () => patron(g, fin))
/** `seule` : une ébauche que rien n'habillera, et dont l'écu doit donc être ciselé */
export function moulage(k: Modele, fin: Finesse, seule = false): Moulage {
  const cle = `${k}${fin}${seule}`
  let m = gardes.get(cle)
  if (!m) gardes.set(cle, (m = mouler(POSTURES[k], fin, seule)))
  return m
}

/** de quoi l'on coule : la matière et la couleur de chaque grain */
type Alliage = Record<number, [mat: number, t: Teinte, relief: number]>
const MARBRE: Alliage = {
  [GRAIN.CHAIR]: [MAT.MARBRE, [214, 197, 164], 0.75],
  [GRAIN.ETOFFE]: [MAT.MARBRE, [206, 189, 156], 1],
  [GRAIN.POIL]: [MAT.MARBRE, [186, 156, 104], 0.75], // les sculpteurs doraient les cheveux
  [GRAIN.BRONZE]: [MAT.BRONZE, C.bronze, 0.6],
  [GRAIN.OR]: [MAT.BRONZE, C.or, 0.4],
  [GRAIN.CRIN]: [MAT.ENDUIT, P_ROUGE, 0.8],
  [GRAIN.HAMPE]: [MAT.BRONZE, C.bronze, 0.6],
}
const OR: Alliage = {
  [GRAIN.CHAIR]: [MAT.BRONZE, [204, 158, 88], 0.8],
  [GRAIN.ETOFFE]: [MAT.BRONZE, [176, 128, 60], 1],
  [GRAIN.POIL]: [MAT.BRONZE, [138, 92, 44], 0.7],
  [GRAIN.BRONZE]: [MAT.BRONZE, [150, 102, 52], 0.6],
  [GRAIN.OR]: [MAT.BRONZE, C.or, 0.4],
  [GRAIN.CRIN]: [MAT.BRONZE, C.or, 0.8],
  [GRAIN.HAMPE]: [MAT.BRONZE, [150, 102, 52], 0.6],
}
export const ALLIAGES = { marbre: MARBRE, or: OR }

/** dresse un moulage en (x, y, z), haut de `k` par unité ; `ep` l'écrase en bas-relief contre son mur ; `brut` lui ôte sa lance ; `rentre` l'amaigrit d'autant, pour qu'une autre l'habille */
export function couler(m: Maillage, mo: Moulage, x: number, y: number, z: number, lacet: number, k: number, al: Alliage = MARBRE, ep = 1, teindre?: (t: Teinte, g: number) => Teinte, brut = false, rentre = 0): void {
  const nb = mo.l.length
  const plat = ep !== 1
  // on tourne la figure d'abord, on l'aplatit ensuite : dans l'autre ordre elle se montrerait par la tranche
  const [c, s] = plat ? [Math.cos(lacet), Math.sin(lacet)] : [1, 0]
  const rang = new Int32Array(nb).fill(-1)
  const { idx, g } = mo
  // ce qui regarde le mur ne se verra jamais : autant de sommets de moins
  const face = (i: number) => mo.n[i * 3 + 2] * c - mo.n[i * 3] * s
  const vu = (i: number) => !(plat && face(idx[i]) + face(idx[i + 1]) + face(idx[i + 2]) < 0.4) && !(brut && g[idx[i]] === GRAIN.HAMPE)
  for (let i = 0; i < idx.length; i += 3) if (vu(i)) for (let j = 0; j < 3; j++) rang[idx[i + j]] = 0
  m.dans(x, y, z, plat ? 0 : lacet, () => {
    for (let i = 0; i < nb; i++) {
      if (rang[i] < 0) continue
      const [mat, t, r] = al[g[i]]
      const l = 1 + (mo.l[i] - 1) * r
      const q = teindre ? teindre(t, g[i]) : t
      const [na, ny, nc] = [mo.n[i * 3], mo.n[i * 3 + 1], mo.n[i * 3 + 2]]
      const e = g[i] === GRAIN.HAMPE ? 0 : rentre
      const [a, py, b] = [mo.p[i * 3] - na * e, mo.p[i * 3 + 1] - ny * e, mo.p[i * 3 + 2] - nc * e]
      const [px, pz] = [a * c + b * s, b * c - a * s]
      const n: V3 = [na * c + nc * s, ny, nc * c - na * s]
      // un relief garde le modelé de la ronde-bosse : ses normales restent à mi-chemin
      rang[i] = m.sommet([px, py, pz * ep], plat ? norm([n[0], n[1], n[2] + 0.36 * (1 - ep)]) : n, [min(255, q[0] * l), min(255, q[1] * l), min(255, q[2] * l)], px + pz * 0.6, py, mat)
    }
  }, k)
  for (let i = 0; i < idx.length; i += 3) if (vu(i)) m.idx.push(rang[idx[i]], rang[idx[i + 1]], rang[idx[i + 2]])
}
