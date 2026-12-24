import { alea } from '../components/map/alea'
import { MAT, Maillage, type Teinte } from './maillage'
import { borne, bruit, cross, norm, type V3 } from './maths'
import type { Saison3D } from './plantes'
import { courbe, type Liste } from './voirie'

/*
 * ═══════════════════════════ LES TALUS EN FLEURS ═══════════════════════════
 *
 * Une touffe de fleurs est un petit maillage : des tiges, des feuilles, et des
 * pétales qui sont de vraies facettes. MAT.HERBE prend la couleur de la prairie
 * à la saison ; MAT.PETALE garde la sienne, que la teinte de l'exemplaire nuance.
 * L'octet libre du sommet dit sa prise au vent : 0 au pied, 255 en haut.
 *
 * Chaque espèce a deux modèles tirés de la même graine : l'un détaillé pétale par
 * pétale pour les premiers pas, l'autre dix fois plus léger pour la perspective.
 * Du second au premier, rien ne bouge : seules les corolles s'ouvrent.
 */

export const FLEURS = ['asphodele', 'sauge', 'marguerite', 'souci', 'coquelicot', 'pre', 'feuillage', 'chardon', 'thym', 'graminee'] as const
export type Fleur = (typeof FLEURS)[number]
/** au-delà, le modèle léger */
export const FLEUR_LOIN = 21

const VERT: Teinte = [255, 255, 255]
const vent = (h: number, haut: number) => Math.round(255 * borne(h / haut, 0, 1) ** 1.4)
const melange = (a: Teinte, b: Teinte, k: number): Teinte => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** un pétale ou une feuille : losange étiré de `a` vers `b`, large de `l` */
function petale(m: Maillage, a: V3, b: V3, l: number, n: V3, t: Teinte, mat: number, va: number, vb: number, ventre = 0.55): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const u = norm(cross(d, n))
  const c = (k: number, s: number): V3 => [a[0] + d[0] * k + u[0] * s * l, a[1] + d[1] * k + u[1] * s * l, a[2] + d[2] * k + u[2] * s * l]
  const vm = Math.round((va + vb) / 2)
  m.panneau([a, c(ventre, -0.5), b, c(ventre, 0.5)], [[0, 0], [0, 0.5], [0, 1], [1, 0.5]], n, mat, t, [va, vm, vb, vm])
}
/** un ruban le long d'une courbe : tige ou lame, `larg` sa demi-largeur à chaque pas ; un seul sommet à la pointe */
function ruban(m: Maillage, p: V3[], larg: number[], a: number, n: V3, haut: number, t: Teinte, mat: number = MAT.HERBE): void {
  const [x, z] = [Math.cos(a), Math.sin(a)]
  let avant = -1
  p.forEach((c, i) => {
    const w = larg[i]
    const v = vent(c[1], haut)
    if (w <= 0) {
      m.idx.push(avant, avant + 1, m.sommet(c, n, t, 0, 0, mat, v))
      return
    }
    // les deux bords s'inclinent chacun de leur côté : la lame a un pli, elle ne brille pas d'un bloc
    const b = m.sommet([c[0] - x * w, c[1], c[2] - z * w], norm([n[0] - x * 0.42, n[1], n[2] - z * 0.42]), t, 0, 0, mat, v)
    m.sommet([c[0] + x * w, c[1], c[2] + z * w], norm([n[0] + x * 0.42, n[1], n[2] + z * 0.42]), t, 1, 0, mat, v)
    if (avant >= 0) m.idx.push(avant, avant + 1, b + 1, avant, b + 1, b)
    avant = b
  })
}
/** une tige qui ploie de `a` vers `b` */
function tige(m: Maillage, a: V3, b: V3, l: number, haut: number, t: Teinte = VERT, seg = 2): void {
  const an = m.rnd() * 3.14
  const p = Array.from({ length: seg + 1 }, (_, i): V3 => {
    const k = i / seg
    return [a[0] + (b[0] - a[0]) * k * (0.45 + 0.55 * k), a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k * (0.45 + 0.55 * k)]
  })
  ruban(m, p, p.map((_, i) => l * (1 - (0.4 * i) / seg)), an, [0, 1, 0], haut, t)
}
/** où en est la tige de `a` à `b`, à la part `k` de sa hauteur */
const sur = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k * (0.45 + 0.55 * k), a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k * (0.45 + 0.55 * k)]
/** une lame d'herbe : elle monte, puis retombe de `l` vers l'azimut `a` */
export function lame(m: Maillage, p: V3, a: number, h: number, l: number, g: number, seg: number, haut: number, t: Teinte = VERT, tombe = 0.1): void {
  const pts = Array.from({ length: seg + 1 }, (_, i): V3 => {
    const k = i / seg
    return [p[0] + Math.cos(a) * l * k ** 1.7, p[1] + h * (1 - (1 - k) ** 1.6) - tombe * h * k ** 4, p[2] + Math.sin(a) * l * k ** 1.7]
  })
  ruban(m, pts, pts.map((_, i) => (i === seg ? 0 : g * (0.72 + (1.1 * i) / seg - 1.6 * (i / seg) ** 2.4))), a + Math.PI / 2, norm([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), haut, t)
}
/** le repère d'une corolle tournée vers `d` : point à l'angle `a`, au rayon `k`, à la hauteur `h` */
function repere(c: V3, d: V3): (a: number, k: number, h: number) => V3 {
  const w = norm(d)
  const u = norm(cross(w, Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const q = cross(w, u)
  return (a, k, h) => [0, 1, 2].map((i) => c[i] + (u[i] * Math.cos(a) + q[i] * Math.sin(a)) * k + w[i] * h) as V3
}
/** une étoile à `n` pointes : le cœur a sa couleur, les pointes la leur ; onze sommets font une petite fleur */
function etoile(m: Maillage, c: V3, d: V3, n: number, r: number, creux: number, bout: Teinte, coeur: Teinte, v: number, entre = 0.42): void {
  const w = norm(d)
  const p = repere(c, d)
  const de = m.rnd() * 6.28
  const o = m.sommet(c, w, coeur, 0, 0, MAT.PETALE, v)
  for (let i = 0; i < n * 2; i++) {
    const a = de + (i / n) * 3.1416
    const k = i % 2 ? r * entre : r * (0.88 + m.rnd() * 0.24)
    const s = p(a, k, i % 2 ? creux * r * 0.3 : creux * r)
    m.sommet(s, norm([w[0] + (s[0] - c[0]) * 6, w[1] + 0.2, w[2] + (s[2] - c[2]) * 6]), i % 2 ? melange(coeur, bout, 0.55) : bout, 0, 0, MAT.PETALE, v)
    m.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % (n * 2)))
  }
}
/** une corolle ouverte : `n` pétales autour d'un cœur, tournée vers `d` */
function corolle(m: Maillage, c: V3, d: V3, n: number, r: number, l: number, creux: number, t: (i: number) => Teinte, coeur: Teinte, rc: number, v: number): void {
  const w = norm(d)
  const p = repere(c, d)
  const de = m.rnd() * 6.28
  for (let i = 0; i < n; i++) {
    const a = de + (i / n) * 6.283
    petale(m, p(a, rc * 0.6, 0), p(a, r * (0.86 + m.rnd() * 0.24), creux * r * (0.6 + m.rnd() * 0.8)), l, norm([w[0] * 0.8 + (p(a, 1, 0)[0] - c[0]) * 0.5, w[1] * 0.8 + 0.3, w[2] * 0.8 + (p(a, 1, 0)[2] - c[2]) * 0.5]), t(i), MAT.PETALE, v, v, 0.66)
  }
  const b = m.n
  for (let i = 0; i < 6; i++) m.sommet(p(i * 1.047, rc, 0.003), w, melange(coeur, [90, 50, 10], 0.3), 0, 0, MAT.PETALE, v)
  const s = m.sommet(p(0, 0, rc * 0.7), w, [Math.min(255, coeur[0] * 1.15), Math.min(255, coeur[1] * 1.12), coeur[2]], 0, 0, MAT.PETALE, v)
  for (let i = 0; i < 6; i++) m.idx.push(b + i, b + ((i + 1) % 6), s)
}
/** un ponceau : quatre pétales de papier de soie, chiffonnés, tachés de noir au fond, dont le bord accroche le jour */
function ponceau(m: Maillage, c: V3, d: V3, r: number, v: number): void {
  const w = norm(d)
  const p = repere(c, d)
  const de = m.rnd() * 6.28
  const ouvre = 0.35 + m.rnd() * 0.5
  for (let i = 0; i < 4; i++) {
    const a = de + i * 1.571
    // deux pétales dessous, larges et plats ; deux dessus, qui se redressent
    const [k, le] = i % 2 ? [r * 0.92, ouvre + 0.22] : [r * 1.05, ouvre]
    const bas = m.sommet(p(a, r * 0.06, 0), w, [34, 10, 14], 0, 0, MAT.PETALE, v)
    for (const [q, e, t, nb] of [[0.42, 0.6, [178, 18, 14], 3], [1, 0.74, [232, 52, 30], 5]] as [number, number, Teinte, number][])
      for (let j = 0; j < nb; j++) {
        const o = (j / (nb - 1)) * 2 - 1
        const f = (m.rnd() - 0.5) * 0.3 * q
        const s = p(a + o * e, k * q * (1 - 0.16 * o * o + (m.rnd() - 0.5) * 0.14 * q), r * (le * q * q + f) + 0.002 * i)
        m.sommet(s, norm([w[0] + (s[0] - c[0]) * 7 + (m.rnd() - 0.5) * 0.7, w[1] * 0.9 + (m.rnd() - 0.5) * 0.4, w[2] + (s[2] - c[2]) * 7 + (m.rnd() - 0.5) * 0.7]), melange(t, [255, 96, 58], q === 1 ? m.rnd() * 0.4 : 0), 0, 0, MAT.PETALE, v)
      }
    const [x, y] = [bas + 1, bas + 4]
    m.idx.push(bas, x, x + 1, bas, x + 1, x + 2, x, y, y + 1, x, y + 1, x + 1, x + 1, y + 1, y + 2, x + 1, y + 2, y + 3, x + 1, y + 3, x + 2, x + 2, y + 3, y + 4)
  }
  etoile(m, p(0, 0, r * 0.1), d, 5, r * 0.24, 0.5, [58, 44, 48], [104, 118, 62], v, 0.6)
}
/** l'épi des herbes folles : des épillets qui pendent d'une tige courbe, ou une brosse serrée ; jamais un grain de blé */
function panicule(m: Maillage, p: V3, a: number, long: number, haut: number, t: Teinte, mat: number, loin: boolean, serre: boolean): void {
  const R = m.rnd
  const [ca, sa] = [Math.cos(a), Math.sin(a)]
  const q = (k: number): V3 => [p[0] + ca * long * 0.5 * k * k, p[1] + long * k * (1 - 0.35 * k), p[2] + sa * long * 0.5 * k * k]
  // un épillet suit le vent de la tige qui le porte, jamais davantage : sa pointe filerait à l'horizontale
  const v = (k: number) => vent(q(k)[1], haut)
  if (serre || loin) {
    const g = long * (serre ? 0.14 : 0.22)
    for (const n of loin ? [[sa, 0.4, -ca]] : [[sa, 0.4, -ca], [ca, 0.5, sa]]) petale(m, q(-0.05), q(1), g, norm(n as V3), t, mat, v(0), v(1), 0.4)
    return
  }
  ruban(m, [q(0), q(0.5), q(1)], [0.0026, 0.0019, 0], a + 1.57, [0, 1, 0], haut, t, mat)
  // serrés contre l'axe et presque de sa couleur : écartés et clairs, ils feraient des arêtes de poisson
  for (let i = 0; i < 11; i++) {
    const k = 0.02 + (i / 11) * 0.96
    const c = q(k)
    const b = a + (i % 2 ? 1 : -1) * (0.5 + R() * 1.3)
    const l = long * 0.17 * (1.2 - k * 0.6)
    petale(m, c, [c[0] + Math.cos(b) * l * 0.42, c[1] + l * (1.05 - R() * 0.45), c[2] + Math.sin(b) * l * 0.42], l * 0.26, norm([Math.cos(b + 1.57), 0.25, Math.sin(b + 1.57)]), melange(t, [226, 208, 158], R() * 0.3), mat, v(k), v(k), 0.6)
  }
}
/** une poignée d'herbes montées en graine : feuilles basses, chaumes fins, panicules légères */
export function herbesFolles(m: Maillage, o: { n: number; r: number; h: number; loin?: boolean; mat?: number; sec?: number; graine?: number }): void {
  const R = alea(o.graine ?? 977)
  const { loin = false, mat = MAT.PETALE, sec = 0.3 } = o
  const haut = o.h * 1.3
  for (let i = 0; i < o.n; i++) {
    const a = R() * 6.28
    const r = o.r * Math.sqrt(R())
    const p: V3 = [Math.cos(a) * r, -0.03, Math.sin(a) * r]
    const b = a + (R() - 0.5) * 1.6
    const h = o.h * (0.62 + R() * 0.5)
    const [l1, l2, k1, k2, t1, t2] = [R(), R(), R(), R(), R(), R()]
    if (!loin || i % 2) lame(m, p, b + 2 + k1, h * (0.45 + 0.3 * l1), 0.08 + 0.12 * l2, 0.0055 * (loin ? 1.8 : 1), loin ? 2 : 3, haut)
    const s: V3 = [p[0] + Math.cos(b) * h * 0.24, h, p[2] + Math.sin(b) * h * 0.24]
    if (!loin || i % 2 === 0) tige(m, p, s, loin ? 0.0045 : 0.0034, haut, VERT, loin ? 1 : 3)
    const t: Teinte = t1 < sec ? [178, 150, 92] : t1 < 0.65 ? [150, 146, 88] : [146, 116, 98]
    if (!loin || i % 2 === 0) panicule(m, s, b, 0.09 + 0.09 * k2, haut, melange(t, [196, 178, 122], t2 * 0.4), mat, loin, t2 < 0.35)
  }
}

export function fleur(f: Fleur, loin = false): Maillage {
  const m = new Maillage(740 + FLEURS.indexOf(f))
  // la graine des places ne sert qu'à elles : le modèle léger tombe pile sur l'autre
  const R = alea(1740 + FLEURS.indexOf(f))
  const pied = (r: number): V3 => {
    const a = R() * 6.28
    const k = Math.sqrt(R()) * r
    return [Math.cos(a) * k, -0.03, Math.sin(a) * k]
  }
  /** une rosette de feuilles au ras du sol : elle cache le pied et lui fait son ombre */
  const rosette = (p: V3, n: number, h: number, l: number, g: number, haut: number, t: Teinte) => {
    for (let j = 0; j < n; j++) {
      const [a, k] = [(j / n) * 6.28 + R(), 0.7 + R() * 0.6]
      if (!loin || j % 2 === 0) lame(m, p, a, h * k, l * k, g * (loin ? 1.7 : 1), loin ? 2 : 3, haut, melange(t, [255, 255, 235], R() * 0.35), 0.35)
      else R()
    }
  }
  if (f === 'asphodele') {
    // l'asphodèle des prairies d'Homère : une hampe grêle qui se ramifie, des étoiles d'un blanc rosé veinées de brun, les boutons au bout
    const haut = 1
    for (let i = 0; i < 2; i++) {
      const p = pied(0.09)
      const h = 0.66 + R() * 0.26
      const s: V3 = [p[0] * 1.5 + (R() - 0.5) * 0.1, h, p[2] * 1.5 + (R() - 0.5) * 0.1]
      rosette(p, 9, 0.24, 0.26, 0.0075, haut, [206, 232, 214])
      tige(m, p, s, 0.0042, haut, [214, 214, 190], 3)
      const grappes: [V3, V3, number, number][] = [[p, s, 0.55, 9]]
      for (let j = 0; j < 4; j++) {
        const k = 0.46 + j * 0.1
        const a = j * 2.4 + R()
        const c = sur(p, s, k)
        const l = (1 - k) * h * (0.5 + R() * 0.25)
        const b: V3 = [c[0] + Math.cos(a) * l * 0.42, c[1] + l, c[2] + Math.sin(a) * l * 0.42]
        tige(m, c, b, 0.0026, haut, [214, 206, 186])
        grappes.push([c, b, 0.3, 5])
      }
      for (const [a, b, de, nb] of grappes)
        for (let e = 0; e < nb; e++) {
          const u = e / (nb - 1)
          const c = sur(a, b, de + (1 - de) * u)
          const w = e * 2.4 + R()
          const [x, z] = [Math.cos(w), Math.sin(w)]
          const v = vent(c[1], haut)
          const q: V3 = [c[0] + x * 0.012, c[1] + 0.004, c[2] + z * 0.012]
          // en haut, ce ne sont encore que des boutons bruns
          if (u > 0.72) petale(m, c, [c[0] + x * 0.012, c[1] + 0.02, c[2] + z * 0.012], 0.009, norm([x, 0.5, z]), [206, 158, 142], MAT.PETALE, v, v)
          else if (loin) petale(m, [q[0] - z * 0.017, q[1] - 0.006, q[2] + x * 0.017], [q[0] + z * 0.017, q[1] + 0.01, q[2] - x * 0.017], 0.03, norm([x, 0.5, z]), [244, 226, 220], MAT.PETALE, v, v, 0.5)
          else etoile(m, q, [x, 0.42, z], 6, 0.0195 * (1 - u * 0.3), 0.32, [252, 240, 236], [214, 158, 142], v, 0.36)
        }
    }
  } else if (f === 'sauge') {
    // la sauge des talus : une gerbe d'épis, chacun fait d'étages de petites fleurs à deux lèvres sur des calices sombres
    const haut = 0.76
    for (let i = 0; i < 10; i++) {
      const p = pied(0.16)
      const h = 0.38 + R() * 0.34
      const s: V3 = [p[0] * 1.8 + (R() - 0.5) * 0.09, h, p[2] * 1.8 + (R() - 0.5) * 0.09]
      const ton = R()
      tige(m, p, s, 0.0032, haut, [196, 206, 190])
      const [bas, som]: [Teinte, Teinte] = [melange([156, 128, 200], [202, 146, 190], ton), melange([226, 210, 246], [250, 220, 232], ton)]
      if (loin) {
        const c = sur(p, s, 0.46)
        for (const n of [[1, 0.4, 0], [0, 0.4, 1]] as V3[]) petale(m, c, [s[0], s[1] + 0.02, s[2]], 0.034, norm(n), melange(bas, som, 0.4), MAT.PETALE, vent(c[1], haut), vent(h, haut), 0.3)
        continue
      }
      // le cœur de l'épi est plein : sans lui, les corolles flottent comme des confettis
      const [q0, q1] = [sur(p, s, 0.42), sur(p, s, 1)]
      for (const n of [[1, 0.3, 0.2], [-0.2, 0.3, 1]] as V3[]) petale(m, q0, [q1[0], q1[1] + 0.012, q1[2]], 0.015, norm(n), melange([112, 104, 118], bas, 0.4), MAT.PETALE, vent(q0[1], haut), vent(q1[1], haut), 0.25)
      for (let e = 0; e < 11; e++) {
        const u = e / 10
        const c = sur(p, s, 0.43 + 0.55 * u)
        const v = vent(c[1], haut)
        const r = 0.027 * (1 - u * 0.66)
        for (let j = 0; j < 4; j++) {
          const a = j * 1.571 + e * 0.9 + ton * 6 + (m.rnd() - 0.5) * 0.5
          const [x, z] = [Math.cos(a), Math.sin(a)]
          // la lèvre s'ouvre vers le bas en bas de l'épi ; en haut, ce ne sont que des boutons dressés
          petale(m, [c[0] + x * r * 0.2, c[1] - 0.007, c[2] + z * r * 0.2], [c[0] + x * r, c[1] + 0.014 + 0.012 * u, c[2] + z * r], 0.0205 * (1 - u * 0.5), norm([x * 0.8, 0.5 - 0.7 * u, z * 0.8]), melange(bas, som, borne(0.15 + 0.35 * (j % 2) + m.rnd() * 0.45 - u * 0.12, 0, 1)), MAT.PETALE, v, v, 0.68)
        }
      }
    }
    rosette([0, -0.03, 0], 16, 0.2, 0.22, 0.012, haut, [196, 222, 206])
  } else if (f === 'marguerite' || f === 'souci' || f === 'coquelicot') {
    const pav = f === 'coquelicot'
    const haut = 0.55
    for (let i = 0; i < (pav ? 6 : 8); i++) {
      const p = pied(0.2)
      const h = (pav ? 0.24 : 0.16) + R() * 0.24
      const s: V3 = [p[0] * 1.3 + (R() - 0.5) * 0.12, h, p[2] * 1.3 + (R() - 0.5) * 0.12]
      const v = vent(h, haut)
      const d: V3 = [(R() - 0.5) * 1.1, 1, (R() - 0.5) * 1.1]
      const [ton, clos] = [R(), R()]
      tige(m, p, s, pav ? 0.0026 : 0.003, haut, pav ? [214, 220, 190] : VERT, loin ? 1 : 2)
      if (pav && i > 3) {
        // le bouton penche la tête tant qu'il n'est pas ouvert
        const c: V3 = [s[0] + d[0] * 0.03, h - 0.006, s[2] + d[2] * 0.03]
        for (const n of [[1, 0.2, 0], [0, 0.2, 1]] as V3[]) petale(m, [c[0], c[1] + 0.012, c[2]], [c[0], c[1] - 0.022, c[2]], 0.018, n, [150, 176, 110], MAT.HERBE, v, v, 0.5)
      } else if (loin) {
        const [bout, coeur, r]: [Teinte, Teinte, number] = pav ? [[226, 46, 28], [120, 14, 12], 0.05] : f === 'marguerite' ? [[250, 246, 238], [240, 196, 90], 0.04] : [ton < 0.6 ? [252, 158, 44] : [255, 204, 76], [206, 104, 28], 0.036]
        etoile(m, s, d, 4, r, pav ? 0.35 : 0.1, bout, coeur, v, 0.74)
      } else if (pav) ponceau(m, s, d, 0.05 + ton * 0.012, v)
      else if (f === 'marguerite') corolle(m, s, d, 13, 0.032 + ton * 0.01, 0.0125, clos < 0.2 ? 0.9 : 0.08, () => (m.rnd() < 0.5 ? [252, 248, 240] : [238, 234, 230]), [240, 180, 40], 0.0115, v)
      else {
        const t: Teinte = ton < 0.55 ? [252, 150, 40] : ton < 0.8 ? [255, 198, 70] : [246, 120, 52]
        corolle(m, s, d, 11, 0.033 + clos * 0.006, 0.0145, 0.16, () => melange(t, [255, 236, 150], m.rnd() * 0.25), [196, 96, 26], 0.01, v)
        corolle(m, [s[0], s[1] + 0.006, s[2]], d, 8, 0.022, 0.012, 0.42, () => melange(t, [255, 224, 130], 0.35), [206, 104, 28], 0.009, v)
      }
      // feuillage découpé, au bas des tiges
      for (let j = 0; j < 4; j++) {
        const a = R() * 6.28
        const y = h * R() * 0.55
        const [x, z] = [Math.cos(a), Math.sin(a)]
        const l = 0.06 + R() * 0.05
        const c = sur(p, s, borne(y / h, 0, 1))
        if (loin && j > 1) continue
        petale(m, c, [c[0] + x * l, c[1] + 0.05, c[2] + z * l], 0.013, [0, 1, 0], [226, 240, 214], MAT.HERBE, vent(y, haut), vent(y + 0.05, haut))
        if (!loin) for (const q of [-1, 1]) petale(m, [c[0] + x * l * 0.45, c[1] + 0.024, c[2] + z * l * 0.45], [c[0] + x * l * 0.75 - z * q * 0.03, c[1] + 0.046, c[2] + z * l * 0.75 + x * q * 0.03], 0.009, [0, 1, 0], [226, 240, 214], MAT.HERBE, vent(y, haut), vent(y + 0.05, haut))
      }
    }
  } else if (f === 'pre') {
    // les petites fleurs du pré : une étoile sur un fil, mais par centaines
    for (let i = 0; i < 10; i++) {
      const p = pied(0.44)
      const h = 0.1 + R() * 0.18
      const s: V3 = [p[0] + (R() - 0.5) * 0.06, h, p[2] + (R() - 0.5) * 0.06]
      const v = vent(h, 0.35)
      const d: V3 = [(R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8]
      const r = 0.0155 + R() * 0.008
      if (loin) petale(m, [s[0] - r, h, s[2]], [s[0] + r, h + 0.006, s[2]], r * 2, norm(d), [250, 244, 226], MAT.PETALE, v, v, 0.5)
      else {
        tige(m, p, s, 0.0022, 0.35)
        etoile(m, s, d, 5, r, 0.18, [252, 250, 244], [238, 186, 60], v, 0.55)
      }
    }
  } else if (f === 'feuillage') {
    // l'herbe grasse du talus : beaucoup de lames fines, les hautes au milieu, les courtes autour qui retombent
    for (let i = 0; i < 26; i++) {
      const p = pied(0.17)
      const k = Math.hypot(p[0], p[2]) / 0.17
      const a = Math.atan2(p[2], p[0]) + (R() - 0.5) * 1.8
      const [h, l, g] = [(0.42 - 0.2 * k) * (0.7 + R() * 0.6), (0.05 + 0.15 * k) * (0.7 + R() * 0.7), 0.0044 + R() * 0.0036]
      const t: Teinte = R() < 0.12 ? [255, 236, 190] : [208 + R() * 46, 224 + R() * 30, 196 + R() * 44]
      if (!loin || i % 3 === 0) lame(m, p, a, h, l, loin ? g * 2 : g, loin ? 2 : 4, 0.5, t, 0.16)
    }
  } else if (f === 'chardon') {
    // le chardon : une hampe ailée d'épines, des têtes rondes d'écailles, et la houppe pourpre
    const haut = 1
    for (let i = 0; i < 2; i++) {
      const p = pied(0.08)
      const h = 0.56 + R() * 0.32
      const s: V3 = [p[0] + (R() - 0.5) * 0.14, h, p[2] + (R() - 0.5) * 0.14]
      tige(m, p, s, 0.0052, haut, [214, 226, 214], 3)
      for (let j = 0; j < 9; j++) {
        const k = 0.04 + j * 0.095
        const a = j * 2.4 + R()
        const c = sur(p, s, k)
        const l = 0.15 * (1.15 - k)
        const [x, z] = [Math.cos(a), Math.sin(a)]
        if (loin && j % 2) continue
        petale(m, c, [c[0] + x * l, c[1] + l * 0.42, c[2] + z * l], 0.022, norm([x * 0.3, 1, z * 0.3]), [196, 222, 208], MAT.HERBE, vent(c[1], haut), vent(c[1] + 0.05, haut), 0.4)
        if (!loin) for (const [u, q] of [[0.3, 1], [0.35, -1], [0.62, 1], [0.66, -1]]) petale(m, [c[0] + x * l * u, c[1] + l * 0.42 * u, c[2] + z * l * u], [c[0] + x * l * (u + 0.16) - z * q * 0.036, c[1] + l * 0.42 * u + 0.022, c[2] + z * l * (u + 0.16) + x * q * 0.036], 0.011, [0, 1, 0], [222, 236, 206], MAT.HERBE, vent(c[1], haut), vent(c[1], haut), 0.3)
      }
      const tetes: [V3, number][] = [[s, 1]]
      for (let j = 0; j < 3; j++) {
        const [a, k] = [j * 2.1 + R(), 0.62 + j * 0.12]
        const c = sur(p, s, k)
        const b: V3 = [c[0] + Math.cos(a) * 0.09, c[1] + 0.13 + R() * 0.05, c[2] + Math.sin(a) * 0.09]
        tige(m, c, b, 0.0034, haut, [214, 226, 214], 1)
        tetes.push([b, 0.8])
      }
      for (const [c, k] of tetes) {
        const v = vent(c[1], haut)
        const n = loin ? 3 : 7
        for (let j = 0; j < n; j++) {
          const a = (j / n) * 6.283
          const [x, z] = [Math.cos(a), Math.sin(a)]
          petale(m, [c[0] + x * 0.004, c[1] - 0.012 * k, c[2] + z * 0.004], [c[0] + x * 0.017 * k, c[1] + 0.022 * k, c[2] + z * 0.017 * k], (loin ? 0.034 : 0.02) * k, norm([x, 0.3, z]), [150, 170, 122], MAT.PETALE, v, v, 0.42)
          petale(m, [c[0] + x * 0.007 * k, c[1] + 0.016 * k, c[2] + z * 0.007 * k], [c[0] + x * 0.026 * k, c[1] + 0.052 * k, c[2] + z * 0.026 * k], (loin ? 0.03 : 0.013) * k, norm([x, 0.5, z]), melange([146, 62, 140], [190, 116, 186], (j % 3) / 2), MAT.PETALE, v, v, 0.75)
        }
      }
    }
  } else if (f === 'thym') {
    // le thym : un coussin serré de feuilles menues, piqué de fleurs roses, que l'on foule sans qu'il s'en aille
    const nb = loin ? 22 : 96
    for (let i = 0; i < nb; i++) {
      const u = (i + 0.5) / nb
      const a = i * 2.39996 + m.rnd() * 0.5
      const c = Math.sqrt(u)
      const [x, z] = [Math.cos(a) * c, Math.sin(a) * c]
      const y = 0.105 * (1 - u * u) * (0.85 + m.rnd() * 0.3)
      const [r, l] = [0.21 * (0.9 + 0.2 * Math.sin(a * 3)), loin ? 0.075 : 0.036]
      const n = norm([x * 0.9, 0.75, z * 0.9])
      const p: V3 = [x * r, y, z * r]
      const v = Math.round(70 + 120 * (1 - u))
      petale(m, [p[0] - z * l * 0.4 - x * l * 0.3, y - l * 0.35, p[2] + x * l * 0.4 - z * l * 0.3], [p[0] + x * l * 0.5 + z * l * 0.3, y + l * 0.45, p[2] + z * l * 0.5 - x * l * 0.3], loin ? 0.07 : 0.02, n, melange([150, 178, 148], [214, 226, 178], m.rnd()), MAT.HERBE, Math.round(v * 0.5), v)
      if (i % 2 === 0) {
        const q = loin ? 0.03 : 0.0105
        petale(m, [p[0] - q, y + 0.014, p[2]], [p[0] + q, y + 0.018, p[2]], q * 1.7, n, melange([206, 128, 190], [236, 186, 222], m.rnd()), MAT.PETALE, v, v, 0.5)
      }
    }
  } else herbesFolles(m, { n: 9, r: 0.15, h: 0.62, loin })
  return m
}

type Teintes = [number, number, number][]
/** ce qui fleurit à chaque saison : son espèce, sa part, sa place dans le talus (0 au bord des pavés, 1 en haut) et ses teintes */
const PALETTE: Record<Saison3D, [Fleur, number, number, Teintes][]> = {
  printemps: [['thym', 0.5, 0.06, [[1, 1, 1]]], ['pre', 0.7, 0.12, [[1, 1, 1], [1, 0.9, 0.4]]], ['marguerite', 1, 0.3, [[1, 1, 1]]], ['souci', 0.7, 0.36, [[1, 1, 1]]], ['coquelicot', 0.7, 0.46, [[1, 1, 1]]], ['sauge', 1.7, 0.7, [[1, 1, 1], [1.16, 1.02, 0.94], [0.94, 0.97, 1.06]]], ['chardon', 0.12, 0.92, [[1, 1, 1]]]],
  ete: [['thym', 1, 0.08, [[1, 1, 1], [1.1, 0.9, 1]]], ['souci', 0.7, 0.3, [[1, 1, 1]]], ['marguerite', 0.6, 0.38, [[1, 0.98, 0.88]]], ['sauge', 1.2, 0.6, [[1, 0.98, 0.96], [1.12, 0.97, 0.94], [0.94, 0.96, 1.02]]], ['coquelicot', 0.3, 0.5, [[1, 1, 1]]], ['chardon', 0.32, 0.85, [[1, 1, 1], [1.1, 0.9, 0.95]]]],
  automne: [['pre', 0.8, 0.12, [[0.72, 0.42, 0.9], [0.86, 0.6, 1]]], ['souci', 0.9, 0.4, [[0.95, 0.8, 0.7]]], ['marguerite', 0.9, 0.5, [[0.86, 0.7, 1.05], [1, 0.95, 0.9]]], ['sauge', 0.5, 0.72, [[0.8, 0.6, 0.46], [0.88, 0.7, 0.6]]], ['chardon', 0.3, 0.88, [[0.95, 0.85, 0.7]]]],
  hiver: [],
}

/** le pré les porterait trop haut : celles-ci restent à leur mesure */
const TAILLE: Partial<Record<Fleur, number>> = { chardon: 0.7, sauge: 0.7, coquelicot: 0.86, marguerite: 0.92 }

export interface Talus {
  y: (x: number, z: number) => number
  libre: (x: number, z: number) => boolean
  /** bord de la chaussée, et largeur du talus */
  demi: number
  large: number
  dense: number
}
/**
 * Sème les deux talus. Ils montent : du thym et des pâquerettes contre les pavés,
 * les coquelicots au milieu, les sauges et les herbes folles derrière, et de l'herbe
 * grasse partout entre elles. Les fleurs viennent par nappes d'une même espèce.
 */
export function fleurir(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], saison: Saison3D, o: Talus, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const fin = l[l.length - 1].s
  const palette = PALETTE[saison]
  const mettre = (k: Fleur, x: number, z: number, t: readonly number[], e: number) => vers[k].push(x, o.y(x, z), z, R() * 6.28, t[0], t[1], t[2], e, R() * 6.28, 0, 0, 0)
  const lieu = (s: number, cote: number, e: number): [number, number] => {
    const p = l[Math.min(l.length - 1, Math.max(0, Math.round(s / 0.05)))]
    return [p.x - p.dz * e * cote, p.z + p.dx * e * cote]
  }
  const n = Math.round(fin * 2 * o.dense)
  const sec = saison === 'hiver' ? 0.62 : saison === 'ete' ? 0.92 : 1
  for (let i = 0; i < n; i++) {
    const s = R() * fin
    const cote = R() < 0.5 ? 1 : -1
    const u = R() ** 1.2
    const [x, z] = lieu(s, cote, o.demi + 0.1 + u * o.large)
    if (!o.libre(x, z)) continue
    // le talus prend de la hauteur à mesure qu'il s'éloigne des pavés, et la reperd là où le pré commence
    const monte = (0.62 + 0.62 * Math.min(1, u * 1.9)) * (1 - 0.3 * Math.max(0, u - 0.75) * 4)
    const q = R()
    if (q < 0.34 || !palette.length) {
      mettre(R() < (saison === 'ete' ? 0.34 : saison === 'hiver' ? 0.3 : 0.2) && u > 0.3 ? 'graminee' : 'feuillage', x, z, [1, 1, 1], (0.8 + R() * 0.5) * monte * sec)
      continue
    }
    const nappe = bruit(x * 0.42 + 3, z * 0.42 + graine)
    if (nappe < 0.22 + u * 0.1) continue
    // une nappe, une espèce : le bruit choisit parmi celles qui se plaisent à cette hauteur, un peu de hasard mêle les voisines
    const poids = palette.map(([, part, c]) => part * Math.max(0.02, 1 - (Math.abs(u - c) / 0.42) ** 2))
    let v = borne(bruit(x * 0.27 + 40, z * 0.27 + 7) * 1.5 - 0.25 + (R() - 0.5) * 0.36, 0, 0.999) * poids.reduce((a, b) => a + b, 0)
    const [f, , , t] = palette[Math.max(0, poids.findIndex((p) => (v -= p) < 0))]
    mettre(f, x, z, t[Math.floor(R() * t.length)], (TAILLE[f] ?? 1) * (0.92 + R() * 0.46) * (0.9 + 0.34 * Math.min(1, u * 1.6)))
  }
  // l'asphodèle vient par petites compagnies, en haut du talus, jamais en rang
  if (saison === 'printemps')
    for (let s = 1 + R() * 3; s < fin; s += 2.4 + R() * 5) {
      const cote = R() < 0.5 ? 1 : -1
      const [cx, cz] = lieu(s, cote, o.demi + o.large * (0.55 + R() * 0.5))
      for (let j = 0; j < 3 + R() * 5; j++) {
        const [x, z] = [cx + (R() - 0.5) * 1.3, cz + (R() - 0.5) * 1.3]
        if (o.libre(x, z)) mettre('asphodele', x, z, R() < 0.5 ? [1, 1, 1] : [1, 0.95, 0.95], 0.82 + R() * 0.36)
      }
    }
}
/** le pré, plus loin : des semis de petites fleurs, blanches, jaunes ou mauves, par îlots, et quelques compagnies de plus hautes */
export function fleurirPre(vers: Record<string, Liste>, saison: Saison3D, nb: number, tirer: (R: () => number) => [number, number], libre: (x: number, z: number) => boolean, y: (x: number, z: number) => number, graine: number): void {
  if (saison === 'hiver') return
  const R = alea(graine)
  const T = saison === 'printemps' ? [[1, 1, 1], [1, 0.9, 0.35], [0.82, 0.7, 1.1], [1, 0.95, 0.85]] : saison === 'ete' ? [[1, 0.88, 0.3], [1, 0.97, 0.86]] : [[0.84, 0.66, 1], [1, 0.8, 0.45]]
  for (let i = 0; i < nb; i++) {
    const [x, z] = tirer(R)
    const f = bruit(x * 0.11 + 21, z * 0.11 + 3)
    if (f < 0.5 + R() * 0.16 || !libre(x, z)) continue
    const t = T[Math.floor(borne(bruit(x * 0.07 + 5, z * 0.07 + 60) * 1.4 - 0.2 + (R() - 0.5) * 0.2, 0, 0.999) * T.length)]
    vers.pre.push(x, y(x, z), z, R() * 6.28, t[0], t[1], t[2], 0.85 + R() * 0.5, R() * 6.28, 0, 0, 0)
  }
  const C: [Fleur, number, number][] = saison === 'printemps' ? [['asphodele', 30, 4], ['coquelicot', 60, 9], ['marguerite', 45, 8]] : saison === 'ete' ? [['chardon', 34, 4], ['thym', 60, 6], ['sauge', 26, 5]] : [['chardon', 20, 3], ['souci', 24, 6]]
  for (const [f, groupes, taille] of C)
    for (let i = 0; i < groupes; i++) {
      const [cx, cz] = tirer(R)
      const e = 0.7 + R() * 1.5
      for (let j = 0; j < taille * (0.6 + R() * 0.8); j++) {
        const [a, k] = [R() * 6.28, Math.sqrt(R()) * e]
        const [x, z] = [cx + Math.cos(a) * k * 1.5, cz + Math.sin(a) * k]
        // un homme fait 1,2 de haut : au milieu du pré, sans talus dessous, la sauge lui viendrait à l'épaule
        if (libre(x, z)) vers[f].push(x, y(x, z), z, R() * 6.28, 1, 1, 1, (0.8 + R() * 0.4) * (f === 'sauge' ? 0.66 : 1), R() * 6.28, 0, 0, 0)
      }
    }
}
