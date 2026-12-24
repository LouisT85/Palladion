import { alea } from '../components/map/alea'
import { MAT, Maillage, type Teinte } from './maillage'
import { bruit, mix, norm, type V3 } from './maths'

/*
 * ═══════════════════════════ LA VOIE PAVÉE ═══════════════════════════
 *
 * Pas une image de pavés : chaque pierre est un volume, posé à la main et à sa
 * place, avec de la terre entre elles. Le soleil rasant accroche les arêtes, les
 * joints se remplissent d'ombre, et le bord de la route se perd dans l'herbe.
 */

/** douze flottants par exemplaire, comme partout ; ici les quatre derniers étirent (x, z), puis suivent la pente du sol */
export type Liste = number[]
export const VARIANTES = 8
/** parmi elles, celle qu'une roue a fendue et celle qui a perdu un coin : on les compte */
const FENDU = 6
const EBRECHE = 7
/** demi-largeur pavée de la grand-route */
export const DEMI_VOIE = 1.8

export interface Pas {
  x: number
  z: number
  /** direction de la route, normée */
  dx: number
  dz: number
  /** distance depuis le départ */
  s: number
}

/** la route telle qu'on la peint (voir `tracer` dans terrain.ts), relevée tous les `pas` */
export function courbe(r: readonly (readonly [number, number])[], pas = 0.1): Pas[] {
  const p: [number, number][] = [[...r[0]] as [number, number]]
  let [ax, az] = r[0]
  const jusque = (n: number, f: (t: number) => [number, number]) => {
    for (let i = 1; i <= n; i++) p.push(f(i / n))
  }
  for (let i = 1; i < r.length - 1; i++) {
    const [cx, cz] = r[i]
    const [bx, bz] = [(cx + r[i + 1][0]) / 2, (cz + r[i + 1][1]) / 2]
    const [x0, z0] = [ax, az]
    jusque(24, (t) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * bx, (1 - t) ** 2 * z0 + 2 * t * (1 - t) * cz + t * t * bz])
    ;[ax, az] = [bx, bz]
  }
  const [x0, z0] = [ax, az]
  const f = r[r.length - 1]
  jusque(24, (t) => [x0 + (f[0] - x0) * t, z0 + (f[1] - z0) * t])
  // de ces points inégaux, des pas égaux
  const l: Pas[] = []
  let s = 0
  let reste = 0
  for (let i = 1; i < p.length; i++) {
    const [ux, uz] = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]]
    const d = Math.hypot(ux, uz)
    if (d < 1e-6) continue
    for (let q = reste; q < d; q += pas) l.push({ x: p[i - 1][0] + (ux * q) / d, z: p[i - 1][1] + (uz * q) / d, dx: ux / d, dz: uz / d, s: s + q })
    reste = (((reste - d) % pas) + pas) % pas
    s += d
  }
  return l
}

/** à quelle distance de la route se trouve ce point, et de quel côté : positif à droite de qui la suit */
export function ecart(l: readonly Pas[], x: number, z: number): { d: number; cote: number; i: number } {
  let i = 0
  let m = 1e9
  for (let k = 0; k < l.length; k++) {
    const q = (l[k].x - x) ** 2 + (l[k].z - z) ** 2
    if (q < m) {
      m = q
      i = k
    }
  }
  const p = l[i]
  return { d: Math.sqrt(m), cote: Math.sign((x - p.x) * -p.dz + (z - p.z) * p.dx) || 1, i }
}

/**
 * « Suis-je à moins de `r` d'une de ces routes ? » : la question de chaque fleur du pré, posée quatre-vingt mille
 * fois quand un chantier s'achève. Chaque pas de route s'inscrit dans les neuf cases qu'il peut atteindre ;
 * on ne lit donc que la sienne, presque toujours vide.
 */
export function abords(routes: readonly (readonly Pas[])[], r: number): (x: number, z: number) => boolean {
  const cases = new Map<number, Pas[]>()
  const cle = (i: number, j: number) => i * 65536 + j
  for (const l of routes)
    for (const p of l) {
      const [i, j] = [Math.floor(p.x / r), Math.floor(p.z / r)]
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const k = cle(i + a, j + b)
          const q = cases.get(k)
          if (q) q.push(p)
          else cases.set(k, [p])
        }
    }
  return (x, z) => {
    const l = cases.get(cle(Math.floor(x / r), Math.floor(z / r)))
    if (l) for (const p of l) if (Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2) <= r) return true
    return false
  }
}

export type Point = [number, number]
/** un rang du profil d'une pierre : retrait depuis le bord, cote, clarté, poli (0 à 1) */
export type Rang = [retrait: number, y: number, clarte: number, poli: number]
interface Taille {
  /** ce que la main du carrier a laissé de bosses, au-dessus du plan */
  relief?: (x: number, z: number) => number
  /** posée de travers : la pente de son lit, en x et en z */
  pente?: Point
  y?: number
  /** 0 pour un galet ; sinon une dalle, et le hasard qui la distingue de ses voisines */
  dalle?: number
}
const milieu = (p: readonly Point[]): Point => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]

/**
 * Une pierre, quel que soit son contour : le bord, puis des rangs qui montent et
 * rentrent, puis le cœur. Pavés, dalles, margelles et cailloux en sortent tous.
 * Le contour tourne de +x vers +z ; l'octet libre du sommet dit son poli.
 */
export function tailler(m: Maillage, bord: readonly Point[], profil: readonly Rang[], ton: Teinte, o: Taille = {}): void {
  const [cx, cz] = milieu(bord)
  const [px, pz] = o.pente ?? [0, 0]
  const n = bord.length
  const base = o.y ?? 0
  const R = profil.length
  // tout le semis de points d'abord : chaque normale en lit quatre, et une place en compte cent mille
  const P: V3[] = []
  for (let i = 0; i < R; i++) {
    const [k, y] = profil[i]
    const bosse = o.relief ? Math.min(1, i / 2) : 0
    for (let j = 0; j < n; j++) {
      const [bx, bz] = bord[j]
      const [dx, dz] = [cx - bx, cz - bz]
      const u = Math.min(0.92, k / (Math.hypot(dx, dz) || 1))
      const [x, z] = [bx + dx * u, bz + dz * u]
      P.push([x, base + y + (x - cx) * px + (z - cz) * pz + (bosse && o.relief!(x, z) * bosse), z])
    }
  }
  const id = o.dalle ?? 0
  const de = m.n
  for (let i = 0; i < R; i++)
    for (let j = 0; j < n; j++) {
      const p = P[i * n + j]
      const q = P[i * n + ((j + 1) % n)]
      const r = P[i * n + ((j + n - 1) % n)]
      const h = P[Math.min(R - 1, i + 1) * n + j]
      const b = P[Math.max(0, i - 1) * n + j]
      const t: V3 = [q[0] - r[0], q[1] - r[1], q[2] - r[2]]
      const u: V3 = [h[0] - b[0], h[1] - b[1], h[2] - b[2]]
      const nn = norm([u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]])
      const c = profil[i][2]
      m.sommet(p, nn, [Math.min(255, ton[0] * c), Math.min(255, ton[1] * c), Math.min(255, ton[2] * c)], id, 0, MAT.PAVE, Math.round(profil[i][3] * 255))
    }
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < n; j++) {
      const [k, l] = [de + i * n + j, de + i * n + ((j + 1) % n)]
      m.idx.push(k, k + n, l + n, k, l + n, l)
    }
  const f = profil[R - 1]
  const s = m.sommet([cx, base + f[1] + 0.002 + (o.relief?.(cx, cz) ?? 0), cz], norm([-px, 1, -pz]), [Math.min(255, ton[0] * f[2]), Math.min(255, ton[1] * f[2]), Math.min(255, ton[2] * f[2])], id, 0, MAT.PAVE, Math.round(f[3] * 255))
  const d = de + (R - 1) * n
  for (let j = 0; j < n; j++) m.idx.push(d + j, s, d + ((j + 1) % n))
}

/** ce qui reste d'un contour convexe du côté où p·n <= c */
export function rogner(p: readonly Point[], nx: number, nz: number, c: number): Point[] {
  const l: Point[] = []
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]]
    const [da, db] = [a[0] * nx + a[1] * nz - c, b[0] * nx + b[1] * nz - c]
    if (da <= 0) l.push(a)
    if (da * db < 0) {
      const t = da / (da - db)
      l.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return l
}

/** un galet de voirie : flancs droits, épaule ronde, dessus à peine bombé que les pas ont poli */
export function pave(v: number, fin = true, infime = false): Maillage {
  const m = new Maillage(700 + v)
  const g = v * 17.3 + 3
  const seg = fin ? 15 : infime ? 6 : 8
  // une superellipse bosselée : ni carré, ni œuf ; un de ses coins peut être mangé
  const n = 2.6 + (v % 3) * 0.7
  const coin = v * 1.7
  const mord = v === EBRECHE ? 0.3 : 0.09
  const bord = Array.from({ length: seg }, (_, j): Point => {
    const a = ((j + (v % 2) * 0.5) / seg) * Math.PI * 2
    const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))]
    const r = 0.5 * Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n) * (1 + (bruit(g + Math.cos(a) * 1.6 + 5, g + Math.sin(a) * 1.6) - 0.5) * 0.3 - mord * Math.max(0, Math.cos(a - coin)) ** 6)
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
  const relief = (x: number, z: number) => (bruit(g + x * 4 + 9, g + z * 4) - 0.5) * 0.026 + (bruit(g + x * 9, g + z * 9 + 7) - 0.5) * 0.009
  const profil: Rang[] = fin
    ? [[0, -0.15, 0.3, 0], [-0.012, -0.066, 0.52, 0], [0.004, -0.03, 0.82, 0.05], [0.03, -0.008, 1, 0.35], [0.085, 0.005, 1.05, 0.8], [0.24, 0.014, 1, 1]]
    : infime
      ? [[0, -0.06, 0.55, 0.05], [0.05, 0.002, 1.02, 0.7]]
      : // le dessus reste plat : sans son dernier rang, l'épaule gagnait toute la pierre et la route s'assombrissait
        [[0.01, -0.12, 0.34, 0], [0, -0.032, 0.82, 0.1], [0.035, -0.004, 1.01, 0.5], [0.12, 0.008, 1.03, 0.85]]
  const ton: Teinte = [205, 194, 176]
  if (v !== FENDU) {
    tailler(m, bord, profil, ton, { relief })
    return m
  }
  // celle-là s'est fendue sous une roue : deux moitiés, dont l'une s'est affaissée
  const [nx, nz] = [Math.cos(0.42), Math.sin(0.42)]
  tailler(m, rogner(bord, nx, nz, 0.03), profil, ton, { relief })
  tailler(m, rogner(bord, -nx, -nz, -0.055), profil, [196, 186, 170], { relief, y: -0.014, pente: [0.03, 0.012] })
  return m
}

/** un bloc équarri, long de 1 selon x et large de 1 : la margelle d'une place, la bordure d'une rue, un seuil. L'exemplaire l'étire. */
export function margelle(v: number, fin = true): Maillage {
  const m = new Maillage(760 + v)
  const g = v * 9.1 + 40
  const c = 0.045
  const mange = (x: number, z: number, k: number): Point => [x * (1 - k * 0.03 * bruit(g + x * 7, g + z * 5)), z * (1 - k * 0.12 * bruit(g + z * 6 + 3, g + x * 9))]
  const l: Point[] = []
  // les longs côtés portent les coups de roues : leur ligne n'est jamais tout à fait droite
  for (const [x, z] of fin
    ? [[0.5, -0.5 + c * 3], [0.5, 0.5 - c * 3], [0.5 - c, 0.5], [0.17, 0.5], [-0.16, 0.5], [-0.5 + c, 0.5], [-0.5, 0.5 - c * 3], [-0.5, -0.5 + c * 3], [-0.5 + c, -0.5], [-0.17, -0.5], [0.16, -0.5], [0.5 - c, -0.5]]
    : [[0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]]) l.push(mange(x, z, 1))
  const relief = (x: number, z: number) => (bruit(g + x * 5, g + z * 3) - 0.5) * 0.016
  tailler(m, l, fin ? [[0, -0.16, 0.36, 0], [-0.004, -0.05, 0.62, 0], [0.012, -0.01, 0.95, 0.3], [0.05, 0, 1.06, 0.6], [0.2, 0.002, 1, 0.9]] : [[0, -0.12, 0.45, 0], [0.03, 0, 1.02, 0.6]], [208, 197, 176], { relief, dalle: 0.3 + v * 0.2 })
  return m
}

/** une pierre du caniveau, longue de 1 selon x : deux lèvres, et entre elles la gorge que l'eau a noircie */
export function caniveau(): Maillage {
  const m = new Maillage(770)
  const P: [z: number, y: number, clarte: number][] = [[-0.21, -0.12, 0.35], [-0.21, -0.005, 0.8], [-0.19, 0.018, 1.05], [-0.13, 0.018, 1], [-0.095, 0, 0.82], [-0.05, -0.052, 0.5], [0, -0.06, 0.42], [0.05, -0.052, 0.5], [0.095, 0, 0.82], [0.13, 0.018, 1], [0.19, 0.018, 1.05], [0.21, -0.005, 0.8], [0.21, -0.12, 0.35]]
  const X = [-0.495, -0.48, -0.16, 0.17, 0.48, 0.495]
  const N = P.length
  X.forEach((x, i) => {
    const bout = i === 0 || i === X.length - 1
    P.forEach(([z, y, c], j) => {
      const [a, b] = [P[Math.max(0, j - 1)], P[Math.min(N - 1, j + 1)]]
      const [dz, dy] = [b[0] - a[0], b[1] - a[1]]
      const use = (bruit(x * 6 + 3, z * 9 + 8) - 0.5) * 0.014
      const t = Math.min(255, 200 * c * (bout ? 0.6 : 1))
      m.sommet([x, y - (bout ? 0.02 : 0) + (y > -0.1 ? use : 0), z + use * 0.7], norm([bout ? Math.sign(x) * 0.8 : 0, dz, -dy]), [t, t * 0.95, t * 0.86], 0.5, 0, MAT.PAVE, Math.round(c > 0.9 ? 150 : 40))
    })
  })
  for (let i = 0; i < X.length - 1; i++)
    for (let j = 0; j < N - 1; j++) {
      const k = i * N + j
      m.idx.push(k, k + 1, k + N + 1, k, k + N + 1, k + N)
    }
  return m
}

/** une poignée de cailloux que les pas ont poussés là : aucun n'a la même taille ni le même enfoncement */
export function caillasse(v: number, fin = true): Maillage {
  const m = new Maillage(780 + v)
  const R = m.rnd
  for (let i = 0; i < 9; i++) {
    const [a, q] = [i * 2.4 + R(), 0.06 + 0.4 * Math.sqrt(R())]
    const r = i < 2 ? 0.032 + R() * 0.022 : 0.012 + R() * 0.02
    const [x, z, e, b] = [Math.cos(a) * q, Math.sin(a) * q, 0.7 + R() * 0.5, R() * 3.14]
    // à cinq pas, il ne tient plus que quelques pixels : un dessus et un tour
    const n = fin ? (i < 2 ? 7 : 5) : i < 2 ? 5 : 4
    const bord = Array.from({ length: n }, (_, j): Point => {
      const [u, w] = [Math.cos((j / n) * 6.2832) * r * (0.85 + R() * 0.3), Math.sin((j / n) * 6.2832) * r * e * (0.85 + R() * 0.3)]
      return [x + u * Math.cos(b) - w * Math.sin(b), z + u * Math.sin(b) + w * Math.cos(b)]
    })
    const t = 0.72 + R() * 0.4
    const ton: Teinte = R() > 0.7 ? [186 * t, 158 * t, 122 * t] : [184 * t, 174 * t, 158 * t]
    const haut = r * (0.62 + R() * 0.22)
    tailler(m, bord, fin ? [[0, -0.02, 0.4, 0], [-r * 0.06, r * 0.3, 0.8, 0], [r * 0.45, haut, 1.08, 0.2]] : [[0, -0.01, 0.62, 0], [r * 0.3, haut, 1.05, 0.15]], ton, { dalle: -1 })
  }
  return m
}

/** la pente du sol en ce point, telle que le shader l'attend */
export const penteDe = (y: (x: number, z: number) => number, x: number, z: number, e = 0.35): [number, number] => [(y(x + e, z) - y(x - e, z)) / (2 * e), (y(x, z + e) - y(x, z - e)) / (2 * e)]

export interface Chaussee {
  demi: number
  y: (x: number, z: number) => number
  /** vrai là où l'on ne pose pas de pierre : le tablier du pont, une place, une autre route déjà pavée */
  saute?: (x: number, z: number, s: number) => boolean
  /** 1 : chaussée entière ; moins : la vieille voie, dont l'herbe a repris des pierres. Peut changer le long de la route. */
  entier: number | ((x: number, z: number) => number)
  /** de combien les pierres dépassent de leur lit : à fleur sur la voie, un peu plus haut quand elles sont jetées dans la terre */
  haut?: number
  /** vrai si la chaussée se perd dans l'herbe : on y sème des brins ras et des pierres échappées */
  talus?: boolean
}

/** le ton d'une pierre : grise le plus souvent, parfois miel ou bleutée ; foncée quand elle vient d'être retournée */
export function tonDe(R: () => number): [number, number, number] {
  const v = 0.74 + R() * 0.4
  const q = R()
  const t = q > 0.8 ? [1.08, 0.97, 0.8] : q < 0.2 ? [0.9, 0.96, 1.04] : q < 0.3 ? [1.02, 0.93, 0.87] : [1.02, 0.99, 0.93]
  return [t[0] * v, t[1] * v, t[2] * v]
}

/** pose les pierres rang par rang, à joints croisés, chacune un peu de travers ; serrées au milieu, plus grosses et plus lâches au bord */
export function paver(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], o: Chaussee, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const fin = l[l.length - 1].s
  const entier = typeof o.entier === 'number' ? () => o.entier as number : o.entier
  const haut = o.haut ?? 0
  const mettre = (x: number, z: number, y: number, lacet: number, w: number, d: number, k: number) => {
    const [px, pz] = penteDe(o.y, x, z)
    vers[`pave${k}`].push(x, o.y(x, z) + y, z, lacet, ...tonDe(R), 1, w, d, px, pz)
  }
  const brin = (x: number, z: number, k: number) => vers.touffe?.push(x, o.y(x, z) - 0.05, z, R() * 6.28, 1, 1, 1, k, R() * 6.28, 0, 0, 0)
  let s = 0.15
  let rang = 0
  while (s < fin - 0.15) {
    const long = 0.24 + R() * 0.085
    const c = l[Math.min(l.length - 1, Math.round((s + long / 2) / 0.05))]
    // le bord avance et recule : les charrettes l'ont mordu, l'herbe le grignote
    const g = o.demi * (0.93 + 0.24 * (bruit(s * 0.7, graine) - 0.38)) + R() * 0.2
    const d = o.demi * (0.93 + 0.24 * (bruit(s * 0.7, graine + 9) - 0.38)) + R() * 0.2
    // d'un rang à l'autre le lit ondule un peu, comme la main qui l'a tiré
    const lacetRang = (bruit(s * 0.9 + 7, graine) - 0.5) * 0.16
    let t = -g + (rang % 2) * 0.17 + R() * 0.06
    while (t < d - 0.1) {
      const loin = Math.min(1, Math.abs(t + 0.18) / o.demi)
      const w = Math.min(0.29 + R() * 0.17 + loin * loin * 0.13, d - t + 0.12)
      const m = t + w / 2
      t += w
      if (w < 0.2) continue
      const bord = Math.max(0, Math.abs(m) / o.demi - 0.72) / 0.28
      const u = (R() - 0.5) * 0.045
      const x = c.x - c.dz * m + c.dx * u
      const z = c.z + c.dx * m + c.dz * u
      const e = entier(x, z)
      const manque = R() < bord * 0.2 + (1 - e) * (0.45 + bord * 0.7) * (0.5 + bruit(x * 0.6 + 3, z * 0.6 + graine) * 1.1) + 0.006
      if (o.saute?.(x, z, c.s)) {
        // au ras d'une place ou d'une autre rue la pierre entière ne tient pas : on cale le vide avec des éclats
        if (e > 0.9)
          for (const [q, r] of [[-0.27, -0.25], [0.25, -0.22], [-0.24, 0.26], [0.27, 0.24]]) {
            const [cx, cz] = [x - c.dz * q * w + c.dx * r * long, z + c.dx * q * w + c.dz * r * long]
            if (!o.saute(cx, cz, c.s)) mettre(cx, cz, -0.006 - R() * 0.012, Math.atan2(c.dx, c.dz) + (R() - 0.5) * 0.7, w * 0.5, long * 0.54, Math.floor(R() * 6))
          }
        continue
      }
      if (manque) {
        if (o.talus && R() < 0.7) brin(x, z, 0.4 + R() * 0.45)
        // en ville, le trou se comble de ce qu'on a sous la main
        else if (e > 0.9 && vers.caillasse0) for (let k = 0; k < 2; k++) vers[`caillasse${k}`].push(x + (R() - 0.5) * 0.16, o.y(x, z) - 0.05, z + (R() - 0.5) * 0.12, R() * 6.28, 0.9, 0.88, 0.82, 0.7 + R() * 0.3, R() * 6.28, 0, 0, 0)
        continue
      }
      // sur dix pierres il y en a une que le gel a soulevée, une qui s'est enfoncée, une posée de travers
      const h = R()
      const y = (R() - 0.5) * 0.016 + (h > 0.93 ? 0.014 : h < 0.09 ? -0.018 : 0) - bord * 0.012
      const tourne = R()
      const lacet = Math.atan2(c.dx, c.dz) + lacetRang + (R() - 0.5) * (tourne > 0.93 ? 0.7 : 0.15) + (R() < 0.5 ? Math.PI : 0)
      const q = R()
      mettre(x, z, y + haut, lacet, w + 0.006, long + 0.014, q > 0.965 ? FENDU : q > 0.9 ? EBRECHE : Math.floor((q / 0.9) * 6))
      if (o.talus && bord > 0.25 && R() < 0.34 * bord) brin(x - c.dz * w * 0.52, z + c.dx * w * 0.52, 0.34 + R() * 0.4)
    }
    // quelques-unes ont roulé hors de la voie, à demi mangées par l'herbe
    if (o.talus && R() < 0.24) {
      const cote = R() < 0.5 ? -1 : 1
      const m = cote * (o.demi + 0.12 + R() * R() * 1.3)
      const [x, z] = [c.x - c.dz * m, c.z + c.dx * m]
      if (!o.saute?.(x, z, c.s)) mettre(x, z, -0.012 - R() * 0.03, R() * 6.28, 0.2 + R() * 0.22, 0.17 + R() * 0.13, Math.floor(R() * 6))
    }
    s += long
    rang++
  }
}

// ── La clôture ───────────────────────────────────────────────────────────────

/** une travée : son poteau fendu à la hache et deux perches qui filent jusqu'au suivant, le long de +x */
export const TRAVEE = 2.3
export const CLOTURES = 4
const GRIS: Teinte = [172, 146, 112]
/** une perche brute : trois tronçons qui ne sont jamais dans le même axe, plus grosse à un bout */
function perche(m: Maillage, a: V3, b: V3, r0: number, r1: number, creux: number, t: Teinte): void {
  const R = m.rnd
  const p = (u: number, w: number): V3 => [mix(a[0], b[0], u), mix(a[1], b[1], u) - creux * w + (R() - 0.5) * 0.026, mix(a[2], b[2], u) + (R() - 0.5) * 0.034]
  const l: V3[] = [a, p(0.31, 0.8), p(0.68, 1), b]
  for (let i = 0; i < 3; i++) m.poutre(l[i], l[i + 1], mix(r0, r1, i / 3) * (0.95 + R() * 0.12), MAT.BOIS, t, 7, mix(r0, r1, (i + 1) / 3) * (0.95 + R() * 0.12))
  // un moignon de branche, que la serpe a laissé
  const u = 0.25 + R() * 0.5
  const k = p(u, 1)
  m.poutre(k, [k[0] + 0.045, k[1] + 0.05 + R() * 0.03, k[2] + (R() - 0.5) * 0.08], r1 * 0.6, MAT.BOIS, t, 5, r1 * 0.35)
}
/** un poteau : le fût un peu tors, sa tête taillée en biseau, noirci au ras du sol */
function poteau(m: Maillage, r: number, h: number, t: Teinte, debout: (x: number, y: number, z: number) => V3): void {
  const R = m.rnd
  const [bx, bz] = [(R() - 0.5) * 0.07, (R() - 0.5) * 0.06]
  m.poutre(debout(bx * 0.4, -0.35, 0), debout(bx * 0.2, 0.12, bz * 0.2), r * 1.12, MAT.BOIS, [t[0] * 0.66, t[1] * 0.62, t[2] * 0.58], 8, r * 1.04)
  m.poutre(debout(bx * 0.2, 0.12, bz * 0.2), debout(bx, h * 0.62, bz), r * 1.04, MAT.BOIS, t, 8, r * 0.93)
  m.poutre(debout(bx, h * 0.62, bz), debout(bx * 1.2, h, bz), r * 0.93, MAT.BOIS, t, 8, r * 0.84)
  m.poutre(debout(bx * 1.2, h, bz), debout(bx * 1.2 + r * 0.3, h + r * 0.75, bz), r * 0.84, MAT.BOIS, [t[0] * 1.12, t[1] * 1.12, t[2] * 1.1], 8, r * 0.3)
}
export function cloture(v: number, couchee = false): Maillage {
  const m = new Maillage(720 + v)
  const R = m.rnd
  const k = 0.88 + R() * 0.24
  const t: Teinte = [GRIS[0] * k, GRIS[1] * k, GRIS[2] * k]
  // couchée, elle s'est rabattue vers les prés : poteaux arrachés, perches dans l'herbe
  const p = (x: number, y: number, z: number): V3 => (couchee ? [x + y * 0.12 * (v - 1.5), 0.05 + Math.max(0, z) * 0.5 + Math.max(0, y) * 0.03, Math.max(-0.12, y) * 0.92 + 0.12] : [x, y, z])
  poteau(m, 0.078 + R() * 0.012, 1.1 + R() * 0.16, t, p)
  for (const h of [0.47, 0.9]) {
    const haut = h > 0.6
    // la perche du bas de la dernière variante a cassé : un bout traîne par terre
    const casse = v === 3 && !haut
    const [y0, y1] = [h + (R() - 0.5) * 0.08, casse ? 0.07 : h + (R() - 0.5) * 0.08]
    const z = 0.082 * (haut ? 1 : -1)
    const g: Teinte = [t[0] * (0.9 + R() * 0.2), t[1] * (0.9 + R() * 0.2), t[2] * (0.88 + R() * 0.2)]
    perche(m, p(-0.16 - R() * 0.08, y0, z), p(casse ? TRAVEE * 0.82 : TRAVEE + 0.13 + R() * 0.1, y1, z), 0.05, 0.036, 0.03, g)
    if (couchee) continue
    // le lien d'osier qui la tient
    m.tour(0, y0 - 0.03, 0.02 * (haut ? 1 : -1), [[0.094, 0], [0.108, 0.018], [0.1, 0.034], [0.107, 0.05], [0.092, 0.066]], 8, MAT.CHAUME, [150, 118, 72])
  }
  return m
}
/** là où la clôture s'arrête, un poteau plus fort, sa jambe de force et une pierre de calage : rien ne pend dans le vide. La jambe part vers -x. */
export function about(couche = false): Maillage {
  const m = new Maillage(728)
  const p = (x: number, y: number, z: number): V3 => (couche ? [x + y * 0.3, 0.06 + Math.max(0, y) * 0.02, z + Math.max(-0.1, y) * 0.9] : [x, y, z])
  poteau(m, 0.1, 1.28, [164, 134, 100], p)
  m.poutre(couche ? [-0.8, 0.04, 0.3] : [-0.74, -0.08, 0.03], couche ? [-0.1, 0.06, 0.86] : [-0.02, 0.8, 0.02], 0.05, MAT.BOIS, [150, 122, 90], 7, 0.042)
  if (!couche) m.tour(0, 0.76, 0, [[0.108, 0], [0.122, 0.02], [0.112, 0.04], [0.12, 0.06], [0.104, 0.08]], 8, MAT.CHAUME, [150, 118, 72])
  const bord = [[0.2, -0.04], [0.23, 0.12], [0.1, 0.2], [-0.03, 0.17], [0.02, 0.02], [0.1, -0.08]] as Point[]
  tailler(m, bord, [[0, -0.05, 0.4, 0], [-0.01, 0.05, 0.8, 0], [0.04, 0.12, 1.05, 0.2]], [186, 174, 154])
  return m
}

/** la lampe du chemin : une potence de bois, une cage de bronze, la flamme dedans. Rend la place de la flamme. */
export const FLAMME_FANAL: V3 = [0.42, 1.93, 0]
export function fanal(): Maillage {
  const m = new Maillage(731)
  const bois: Teinte = [136, 104, 72]
  const bronze: Teinte = [150, 104, 52]
  m.poutre([0, -0.4, 0], [0.02, 2.5, 0], 0.085, MAT.BOIS, bois, 8, 0.062)
  m.poutre([-0.08, 2.36, 0], [0.56, 2.42, 0], 0.045, MAT.BOIS, bois, 6, 0.036)
  m.poutre([0.03, 1.98, 0], [0.32, 2.38, 0], 0.032, MAT.BOIS, bois, 6, 0.03)
  const [x, y] = [FLAMME_FANAL[0], FLAMME_FANAL[1]]
  m.poutre([x, 2.4, 0], [x, y + 0.24, 0], 0.01, MAT.BRONZE, bronze, 4)
  m.tour(x, y - 0.14, 0, [[0.05, 0], [0.11, 0.02], [0.12, 0.05], [0.09, 0.06]], 10, MAT.BRONZE, bronze)
  m.tour(x, y + 0.12, 0, [[0.14, 0], [0.12, 0.03], [0.05, 0.11], [0.015, 0.14]], 10, MAT.BRONZE, bronze)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    m.poutre([x + Math.cos(a) * 0.105, y - 0.1, Math.sin(a) * 0.105], [x + Math.cos(a) * 0.115, y + 0.13, Math.sin(a) * 0.115], 0.008, MAT.BRONZE, bronze, 4)
  }
  m.tour(x, y - 0.08, 0, [[0.02, 0], [0.045, 0.03], [0.03, 0.09], [0, 0.15]], 7, MAT.FENETRE, [255, 220, 150])
  return m
}

export interface Bordure {
  y: (x: number, z: number) => number
  libre: (x: number, z: number) => boolean
  /** de quel côté : 1, à droite de qui suit la route */
  cote: 1 | -1
  ecart: number
  de: number
  a: number
}
/** plante la clôture le long de la route, avec une ouverture toutes les cinq travées pour qui va aux champs ; chaque tronçon finit sur un poteau étayé */
export function clore(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], o: Bordure, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const bord = (s: number): Point => {
    const p = l[Math.max(0, Math.min(l.length - 1, Math.round(s / 0.05)))]
    return [p.x - p.dz * o.ecart * o.cote, p.z + p.dx * o.ecart * o.cote]
  }
  const fermer = (x: number, z: number, dx: number, dz: number) => vers.about.push(x, o.y(x, z), z, -Math.atan2(dz, dx), 1, 1, 1, 1, 1, 1, 0, 0)
  let n = 0
  let ouvert = true
  let bout: [number, number, number, number] | null = null
  for (let s = o.de; s < o.a; s += TRAVEE, n++) {
    const [x, z] = bord(s)
    const [x1, z1] = bord(s + TRAVEE)
    const d = Math.hypot(x1 - x, z1 - z)
    const [ux, uz] = [(x1 - x) / d, (z1 - z) / d]
    const libre = o.libre(x, z) && o.libre(x1, z1)
    if (libre && n % 6 === 3) vers.fanal.push(x, o.y(x, z), z, Math.atan2(ux * o.cote, uz * o.cote), 1, 1, 1, 1, 1, 1, 0, 0)
    if (!libre || n % 6 === 5) {
      if (bout) fermer(...bout)
      bout = null
      ouvert = true
      continue
    }
    // le premier d'un tronçon s'étaie vers l'avant, le dernier vers l'arrière
    if (ouvert) fermer(x, z, -ux, -uz)
    ouvert = false
    bout = [x1, z1, ux, uz]
    const [y0, y1] = [o.y(x, z), o.y(x1, z1)]
    const pente = (y1 - y0) / d
    vers[`cloture${Math.floor(R() * CLOTURES)}`].push(x, y0, z, -Math.atan2(z1 - z, x1 - x), 1, 1, 1, 1, d / TRAVEE, 1, ux * pente, uz * pente)
  }
  if (bout) fermer(...bout)
}

/**
 * LA CLÔTURE ARRÊTE LE MARCHEUR. Elle le fait glisser le long de ses perches ; un
 * saut passe par-dessus, une ouverture laisse passer. À l'approche de l'ennemi on
 * la couche travée par travée, du large vers la porte : personne ne s'y prend plus
 * les pieds. La paix revenue, on la redresse.
 */
interface Travee {
  cle: string
  /** ses douze nombres dans le semis */
  d: Float32Array
  x: number
  z: number
  ux: number
  uz: number
  l: number
  aTerre: boolean
}
export class Haies {
  private readonly l: Travee[] = []
  private readonly boite = [1e9, 1e9, -1e9, -1e9]
  /** `chute` : où en est la bascule, de 0 (debout) à 1 (tout est à terre) */
  constructor(semis: Record<string, Float32Array>, public chute = 0) {
    for (const cle of [...Array.from({ length: CLOTURES }, (_, v) => `cloture${v}`), 'about']) {
      const s = semis[cle] ?? []
      for (let i = 0; i < s.length; i += 12) {
        const d = s.slice(i, i + 12) as Float32Array
        const l = cle === 'about' ? 0 : d[8] * TRAVEE
        const t: Travee = { cle, d, x: d[0], z: d[2], ux: Math.cos(d[3]), uz: -Math.sin(d[3]), l, aTerre: false }
        this.l.push(t)
        this.boite[0] = Math.min(this.boite[0], t.x - 1, t.x + t.ux * l - 1)
        this.boite[1] = Math.min(this.boite[1], t.z - 1, t.z + t.uz * l - 1)
        this.boite[2] = Math.max(this.boite[2], t.x + 1, t.x + t.ux * l + 1)
        this.boite[3] = Math.max(this.boite[3], t.z + 1, t.z + t.uz * l + 1)
      }
    }
    this.l.sort((a, b) => b.x - a.x)
    this.l.forEach((t, i) => (t.aTerre = chute > i / this.l.length))
  }
  /** avance la bascule ; rend les travées qui viennent de tomber ou de se relever */
  basculer(dt: number, assaut: boolean): readonly Travee[] {
    const but = assaut ? 1 : 0
    if (this.chute === but) return []
    this.chute = assaut ? Math.min(1, this.chute + dt / 2.2) : Math.max(0, this.chute - dt / 5)
    return this.l.filter((t, i) => {
      const bas = this.chute > i / this.l.length
      if (bas === t.aTerre) return false
      t.aTerre = bas
      return true
    })
  }
  /** ce qu'il faut poser, debout sous son nom, à terre sous le même suivi d'un « ! » */
  poses(): [cle: string, d: Float32Array][] {
    const r = new Map<string, number[]>()
    for (const { cle } of this.l) for (const k of [cle, `${cle}!`]) r.set(k, [])
    for (const t of this.l) r.get(t.aTerre ? `${t.cle}!` : t.cle)!.push(...t.d)
    return [...r].map(([k, v]) => [k, new Float32Array(v)])
  }
  private loin(x: number, z: number): boolean {
    const b = this.boite
    return x < b[0] || z < b[1] || x > b[2] || z > b[3]
  }
  /** se tient-on dans une perche ? Vaut aussi quand elle est à terre : on n'y fait pas passer un chemin. */
  dedans(x: number, z: number, r = 0.34): boolean {
    if (this.loin(x, z)) return false
    return this.l.some((h) => {
      const t = Math.max(0, Math.min(h.l, (x - h.x) * h.ux + (z - h.z) * h.uz))
      return Math.hypot(x - h.x - h.ux * t, z - h.z - h.uz * t) < r
    })
  }
  /** de (x0, z0) on veut aller en (x, z) : où s'arrête-t-on ? Deux passes, car à l'angle de deux travées l'une renvoie sur l'autre. */
  glisser(x0: number, z0: number, x: number, z: number): Point {
    if (this.loin(x, z)) return [x, z]
    const E = 0.27
    for (let i = 0; i < 2; i++)
      for (const h of this.l) {
        if (h.aTerre) continue
        const t = (x - h.x) * h.ux + (z - h.z) * h.uz
        if (t < -0.12 || t > h.l + 0.12) continue
        const d = (z - h.z) * h.ux - (x - h.x) * h.uz
        const d0 = (z0 - h.z) * h.ux - (x0 - h.x) * h.uz
        const cote = d0 < 0 ? -1 : 1
        // retombé dedans après un saut, on en est repoussé doucement, jamais d'un bond
        const q = Math.min(E, Math.abs(d0) + 0.015)
        if (d * cote >= q) continue
        x -= h.uz * (q * cote - d)
        z += h.ux * (q * cote - d)
      }
    return [x, z]
  }
}
