import { alea } from '../components/map/art'
import { MAT, Maillage, type Teinte } from './maillage'
import { bruit, norm, type V3 } from './maths'

/*
 * ═══════════════════════════ LA VOIE PAVÉE ═══════════════════════════
 *
 * Pas une image de pavés : chaque pierre est un volume, posé à la main et à sa
 * place, avec de la terre entre elles. Le soleil rasant accroche les arêtes, les
 * joints se remplissent d'ombre, et le bord de la route se perd dans l'herbe.
 */

/** douze flottants par exemplaire, comme partout ; ici les quatre derniers étirent (x, z), puis suivent la pente du sol */
export type Liste = number[]
export const VARIANTES = 6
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

/** un galet de voirie : flancs droits, épaule ronde, dessus à peine bombé que les pas ont poli */
export function pave(v: number, fin = true): Maillage {
  const m = new Maillage(700 + v)
  const g = v * 17.3 + 3
  const seg = fin ? 16 : 8
  // une superellipse bosselée : ni carré, ni œuf ; un de ses coins peut être mangé
  const n = 2.5 + (v % 3) * 0.5
  const coin = v * 1.7
  const bord = (a: number): number => {
    const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))]
    const r = Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n)
    return 0.5 * r * (1 + (bruit(g + Math.cos(a) * 1.6 + 5, g + Math.sin(a) * 1.6) - 0.5) * 0.26 - 0.09 * Math.max(0, Math.cos(a - coin)) ** 6)
  }
  const relief = (x: number, z: number) => (bruit(g + x * 4 + 9, g + z * 4) - 0.5) * 0.028 + (bruit(g + x * 9, g + z * 9 + 7) - 0.5) * 0.01
  // du pied au sommet : part du rayon, cote, clarté
  const profil: [number, number, number][] = fin
    ? [[0.97, -0.16, 0.42], [1.02, -0.07, 0.6], [1, -0.035, 0.86], [0.94, -0.012, 1], [0.84, 0.003, 1.05], [0.52, 0.014, 1], [0.2, 0.018, 0.98]]
    : [[0.98, -0.14, 0.45], [1, -0.035, 0.85], [0.86, 0.002, 1.02], [0.3, 0.017, 1]]
  const pt = (i: number, a: number): V3 => {
    const [k, y] = profil[i]
    const r = bord(a) * k
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    return [x, y + relief(x, z) * Math.min(1, i / 2), z]
  }
  const ton: Teinte = [205, 194, 176]
  for (let i = 0; i < profil.length; i++)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const e = Math.PI / seg
      const p = pt(i, a)
      const [q, r] = [pt(i, a + e), pt(i, a - e)]
      const [h, b] = [pt(Math.min(profil.length - 1, i + 1), a), pt(Math.max(0, i - 1), a)]
      const t: V3 = [q[0] - r[0], q[1] - r[1], q[2] - r[2]]
      const u: V3 = [h[0] - b[0], h[1] - b[1], h[2] - b[2]]
      const nn = norm([u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]])
      const c = profil[i][2]
      m.sommet(p, nn, [Math.min(255, ton[0] * c), Math.min(255, ton[1] * c), Math.min(255, ton[2] * c)], p[0], p[2], MAT.PAVE)
    }
  for (let i = 0; i < profil.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const k = i * (seg + 1) + j
      m.idx.push(k, k + seg + 1, k + seg + 2, k, k + seg + 2, k + 1)
    }
  const s = m.sommet([0, 0.02, 0], [0, 1, 0], ton, 0, 0, MAT.PAVE)
  const d = (profil.length - 1) * (seg + 1)
  for (let j = 0; j < seg; j++) m.idx.push(d + j, s, d + j + 1)
  return m
}

/** la pente du sol en ce point, telle que le shader l'attend */
export const penteDe = (y: (x: number, z: number) => number, x: number, z: number, e = 0.35): [number, number] => [(y(x + e, z) - y(x - e, z)) / (2 * e), (y(x, z + e) - y(x, z - e)) / (2 * e)]

export interface Chaussee {
  demi: number
  y: (x: number, z: number) => number
  /** vrai là où l'on ne pose pas de pierre : le tablier du pont, une autre route déjà pavée */
  saute?: (x: number, z: number) => boolean
  /** 1 : chaussée entière ; moins : la vieille voie, dont l'herbe a repris des pierres */
  entier: number
}

/** pose les pierres rang par rang, à joints croisés, chacune un peu de travers */
export function paver(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], o: Chaussee, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const fin = l[l.length - 1].s
  let s = 0.2
  let rang = 0
  while (s < fin - 0.2) {
    const long = 0.31 + R() * 0.1
    const c = l[Math.min(l.length - 1, Math.round((s + long / 2) / 0.05))]
    // le bord avance et recule : les charrettes l'ont mordu, l'herbe le grignote
    const g = o.demi * (0.93 + 0.2 * (bruit(s * 0.7, graine) - 0.35)) + R() * 0.16
    const d = o.demi * (0.93 + 0.2 * (bruit(s * 0.7, graine + 9) - 0.35)) + R() * 0.16
    let t = -g + (rang % 2) * 0.22
    while (t < d - 0.12) {
      const w = Math.min(0.36 + R() * 0.27, d - t + 0.14)
      const m = t + w / 2
      t += w
      if (w < 0.24) continue
      const bord = Math.max(0, Math.abs(m) / o.demi - 0.72) / 0.28
      if (R() < bord * 0.2 + (1 - o.entier) * (0.35 + bord * 0.6)) continue
      const u = (R() - 0.5) * 0.05
      const x = c.x - c.dz * m + c.dx * u
      const z = c.z + c.dx * m + c.dz * u
      if (o.saute?.(x, z)) continue
      const [px, pz] = penteDe(o.y, x, z)
      const lacet = Math.atan2(c.dx, c.dz) + (R() - 0.5) * 0.16 + (R() < 0.5 ? Math.PI : 0)
      // grise le plus souvent, parfois miel ou bleutée ; foncée quand elle vient d'être retournée
      const v = 0.72 + R() * 0.42
      const chaud = R()
      const ton = chaud > 0.8 ? [1.08, 0.97, 0.8] : chaud < 0.22 ? [0.9, 0.96, 1.04] : [1.02, 0.99, 0.93]
      const k = Math.floor(R() * VARIANTES)
      vers[`pave${k}`].push(x, o.y(x, z) + (R() - 0.5) * 0.022, z, lacet, ton[0] * v, ton[1] * v, ton[2] * v, 1, w + 0.012, long + 0.022, px, pz)
    }
    s += long
    rang++
  }
}

// ── La clôture ───────────────────────────────────────────────────────────────

/** une travée : son poteau fendu à la hache et deux perches qui filent jusqu'au suivant, le long de +x */
export const TRAVEE = 2.3
export function cloture(v: number, couchee = false): Maillage {
  const m = new Maillage(720 + v)
  const R = m.rnd
  const gris: Teinte = [168, 140, 106]
  const p = (x: number, y: number, z: number): V3 => (couchee ? [x, 0.07 + z * 0.4, y * 0.9 + 0.2] : [x, y, z])
  const b = (R() - 0.5) * 0.06
  m.poutre(p(b, couchee ? 0 : -0.35, 0), p(0, 1.16 + R() * 0.08, b), 0.082, MAT.BOIS, gris, 7, 0.066)
  for (const h of [0.46, 0.9]) {
    const [y0, y1, q] = [h + (R() - 0.5) * 0.06, h + (R() - 0.5) * 0.06, h + (R() - 0.7) * 0.05]
    const z = 0.075 * (h > 0.6 ? 1 : -1)
    m.poutre(p(-0.16, y0, z), p(TRAVEE / 2, q, z * 1.1), 0.045, MAT.BOIS, gris, 6, 0.05)
    m.poutre(p(TRAVEE / 2, q, z * 1.1), p(TRAVEE + 0.14, y1, z), 0.05, MAT.BOIS, gris, 6, 0.04)
  }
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
/** plante la clôture le long de la route, avec une ouverture toutes les cinq travées pour qui va aux champs */
export function clore(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], o: Bordure, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const bord = (s: number): [number, number] => {
    const p = l[Math.max(0, Math.min(l.length - 1, Math.round(s / 0.05)))]
    return [p.x - p.dz * o.ecart * o.cote, p.z + p.dx * o.ecart * o.cote]
  }
  let n = 0
  for (let s = o.de; s < o.a; s += TRAVEE, n++) {
    const [x, z] = bord(s)
    const [x1, z1] = bord(s + TRAVEE)
    if (!o.libre(x, z) || !o.libre(x1, z1)) continue
    const d = Math.hypot(x1 - x, z1 - z)
    if (n % 6 === 3) vers.fanal.push(x, o.y(x, z), z, Math.atan2(((x1 - x) / d) * o.cote, ((z1 - z) / d) * o.cote), 1, 1, 1, 1, 1, 1, 0, 0)
    if (n % 6 === 5) continue
    const [y0, y1] = [o.y(x, z), o.y(x1, z1)]
    const pente = (y1 - y0) / d
    vers[`cloture${Math.floor(R() * 3)}`].push(x, y0, z, -Math.atan2(z1 - z, x1 - x), 1, 1, 1, 1, d / TRAVEE, 1, ((x1 - x) / d) * pente, ((z1 - z) / d) * pente)
  }
}
