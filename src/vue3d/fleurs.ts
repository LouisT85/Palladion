import { alea } from '../components/map/art'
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
 */

export const FLEURS = ['lupin', 'sauge', 'marguerite', 'souci', 'coquelicot', 'pre', 'feuillage', 'jonchee'] as const
export type Fleur = (typeof FLEURS)[number]

const VERT: Teinte = [255, 255, 255]
const vent = (h: number, haut: number) => Math.round(255 * borne(h / haut, 0, 1) ** 1.4)

/** un pétale ou une feuille : losange étiré de `a` vers `b`, large de `l` */
function petale(m: Maillage, a: V3, b: V3, l: number, n: V3, t: Teinte, mat: number, va: number, vb: number, ventre = 0.55): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const u = norm(cross(d, n))
  const c = (k: number, s: number): V3 => [a[0] + d[0] * k + u[0] * s * l, a[1] + d[1] * k + u[1] * s * l, a[2] + d[2] * k + u[2] * s * l]
  const vm = Math.round((va + vb) / 2)
  m.panneau([a, c(ventre, -0.5), b, c(ventre, 0.5)], [[0, 0], [0, 0.5], [0, 1], [1, 0.5]], n, mat, t, [va, vm, vb, vm])
}
function tige(m: Maillage, a: V3, b: V3, l: number, haut: number, t: Teinte = VERT): void {
  const an = m.rnd() * 3.14
  const [x, z] = [Math.cos(an) * l, Math.sin(an) * l]
  m.panneau([[a[0] - x, a[1], a[2] - z], [a[0] + x, a[1], a[2] + z], [b[0] + x * 0.6, b[1], b[2] + z * 0.6], [b[0] - x * 0.6, b[1], b[2] - z * 0.6]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0], MAT.HERBE, t, [vent(a[1], haut), vent(a[1], haut), vent(b[1], haut), vent(b[1], haut)])
}
/** une corolle ouverte : `n` pétales autour d'un cœur, tournée vers `d` */
function corolle(m: Maillage, c: V3, d: V3, n: number, r: number, l: number, creux: number, t: (i: number) => Teinte, coeur: Teinte, rc: number, v: number): void {
  const w = norm(d)
  const u = norm(cross(w, Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const q = cross(w, u)
  const p = (a: number, k: number, h: number): V3 => [0, 1, 2].map((i) => c[i] + (u[i] * Math.cos(a) + q[i] * Math.sin(a)) * k + w[i] * h) as V3
  const de = m.rnd() * 6.28
  for (let i = 0; i < n; i++) {
    const a = de + (i / n) * 6.283
    petale(m, p(a, rc * 0.6, 0), p(a, r * (0.9 + m.rnd() * 0.2), creux * r), l, norm([w[0] * 0.8 + (p(a, 1, 0)[0] - c[0]) * 0.5, w[1] * 0.8 + 0.3, w[2] * 0.8 + (p(a, 1, 0)[2] - c[2]) * 0.5]), t(i), MAT.PETALE, v, v, 0.62)
  }
  const b = m.n
  for (let i = 0; i < 6; i++) m.sommet(p(i * 1.047, rc, 0.004), w, coeur, 0, 0, MAT.PETALE, v)
  const s = m.sommet(p(0, 0, rc * 0.6), w, [Math.min(255, coeur[0] * 1.15), Math.min(255, coeur[1] * 1.12), coeur[2]], 0, 0, MAT.PETALE, v)
  for (let i = 0; i < 6; i++) m.idx.push(b + i, b + ((i + 1) % 6), s)
}
const melange = (a: Teinte, b: Teinte, k: number): Teinte => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

export function fleur(f: Fleur): Maillage {
  const m = new Maillage(740 + FLEURS.indexOf(f))
  const R = m.rnd
  const pied = (r: number): V3 => {
    const a = R() * 6.28
    const k = Math.sqrt(R()) * r
    return [Math.cos(a) * k, -0.03, Math.sin(a) * k]
  }
  if (f === 'lupin') {
    // l'épi : des étages de petites gousses, sombres au pied, presque blanches à la pointe
    for (let i = 0; i < 4; i++) {
      const p = pied(0.2)
      const h = 0.5 + R() * 0.34
      const s: V3 = [p[0] * 1.3 + (R() - 0.5) * 0.08, h, p[2] * 1.3 + (R() - 0.5) * 0.08]
      tige(m, p, s, 0.007, 0.9)
      const bas = 0.42
      const etages = 11
      for (let e = 0; e < etages; e++) {
        const u = e / (etages - 1)
        const k = bas + (1 - bas) * u
        const c: V3 = [p[0] + (s[0] - p[0]) * k, h * k, p[2] + (s[2] - p[2]) * k]
        const r = 0.052 * (1 - u * 0.72)
        const n = 6 - Math.floor(u * 2.4)
        for (let j = 0; j < n; j++) {
          const a = (j / n) * 6.283 + e * 0.6
          const [x, z] = [Math.cos(a), Math.sin(a)]
          const t = melange(melange([104, 74, 176], [170, 128, 214], u), [236, 222, 246], Math.max(0, u - 0.45) * 1.1 + R() * 0.14)
          petale(m, [c[0] + x * 0.008, c[1] - 0.008, c[2] + z * 0.008], [c[0] + x * r, c[1] + 0.024 + 0.012 * u, c[2] + z * r], 0.034 * (1 - u * 0.5), norm([x, 0.6, z]), t, MAT.PETALE, vent(c[1], 0.9), vent(c[1], 0.9))
        }
      }
      // les feuilles en éventail du lupin
      for (let j = 0; j < 3; j++) {
        const a = R() * 6.28
        const y = 0.1 + R() * 0.22
        const c: V3 = [p[0] + Math.cos(a) * 0.13, y + 0.06, p[2] + Math.sin(a) * 0.13]
        for (let q = 0; q < 6; q++) {
          const b = a + (q - 2.5) * 0.62
          petale(m, c, [c[0] + Math.cos(b) * 0.1, c[1] + 0.02 + R() * 0.02, c[2] + Math.sin(b) * 0.1], 0.026, [0, 1, 0], [215, 235, 205], MAT.HERBE, vent(y, 0.9), vent(y, 0.9))
        }
      }
    }
  } else if (f === 'sauge') {
    // sauge et lavande : une gerbe d'épis fins
    for (let i = 0; i < 15; i++) {
      const p = pied(0.13)
      const h = 0.36 + R() * 0.26
      const s: V3 = [p[0] * 2.5, h, p[2] * 2.5]
      tige(m, p, s, 0.0045, 0.65, [205, 225, 215])
      for (let e = 0; e < 7; e++) {
        const u = e / 6
        const k = 0.52 + 0.48 * u
        const c: V3 = [p[0] + (s[0] - p[0]) * k, h * k, p[2] + (s[2] - p[2]) * k]
        for (let j = 0; j < 3; j++) {
          const a = j * 2.094 + e
          petale(m, c, [c[0] + Math.cos(a) * 0.022, c[1] + 0.022, c[2] + Math.sin(a) * 0.022], 0.019, norm([Math.cos(a), 0.5, Math.sin(a)]), melange([128, 96, 190], [198, 172, 232], u * 0.7 + R() * 0.3), MAT.PETALE, vent(c[1], 0.65), vent(c[1], 0.65))
        }
      }
    }
  } else if (f === 'marguerite' || f === 'souci' || f === 'coquelicot') {
    const nb = f === 'coquelicot' ? 5 : 7
    for (let i = 0; i < nb; i++) {
      const p = pied(0.22)
      const h = 0.2 + R() * 0.24
      const s: V3 = [p[0] * 1.25 + (R() - 0.5) * 0.1, h, p[2] * 1.25 + (R() - 0.5) * 0.1]
      const v = vent(h, 0.5)
      tige(m, p, s, 0.005, 0.5)
      const d: V3 = [(R() - 0.5) * 0.9, 1, (R() - 0.5) * 0.9]
      if (f === 'marguerite') corolle(m, s, d, 11, 0.045, 0.019, 0.1, () => (R() < 0.5 ? [252, 248, 240] : [240, 236, 232]), [238, 178, 42], 0.014, v)
      else if (f === 'souci') {
        const t: Teinte = R() < 0.6 ? [252, 150, 40] : R() < 0.5 ? [255, 196, 70] : [246, 118, 52]
        corolle(m, s, d, 9, 0.042, 0.024, 0.18, () => t, [196, 96, 26], 0.013, v)
        corolle(m, [s[0], s[1] + 0.007, s[2]], d, 7, 0.028, 0.02, 0.4, () => melange(t, [255, 220, 120], 0.3), [214, 110, 30], 0.012, v)
      } else corolle(m, s, d, 5, 0.056, 0.068, 0.42, (k) => (k % 2 ? [226, 48, 30] : [206, 36, 26]), [44, 30, 30], 0.013, v)
      for (let j = 0; j < 3; j++) {
        const a = R() * 6.28
        const y = h * R() * 0.6
        petale(m, [p[0], y, p[2]], [p[0] + Math.cos(a) * 0.09, y + 0.07, p[2] + Math.sin(a) * 0.09], 0.02, [0, 1, 0], [225, 240, 215], MAT.HERBE, vent(y, 0.5), vent(y + 0.07, 0.5))
      }
    }
  } else if (f === 'pre') {
    // les petites fleurs du pré : quatre facettes et une tige, mais par centaines
    for (let i = 0; i < 11; i++) {
      const p = pied(0.42)
      const h = 0.13 + R() * 0.17
      const s: V3 = [p[0] + (R() - 0.5) * 0.06, h, p[2] + (R() - 0.5) * 0.06]
      tige(m, p, s, 0.0035, 0.35)
      corolle(m, s, [(R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8], 5, 0.024 + R() * 0.008, 0.021, 0.15, () => [252, 250, 244], [242, 196, 60], 0.007, vent(h, 0.35))
    }
  } else if (f === 'feuillage') {
    // l'herbe grasse du talus : de larges lames qui retombent
    for (let i = 0; i < 13; i++) {
      const p = pied(0.16)
      const a = R() * 6.28
      const h = 0.2 + R() * 0.24
      const l = 0.1 + R() * 0.16
      const g = 0.011 + R() * 0.007
      const q = (k: number): V3 => [p[0] + Math.cos(a) * l * k * k, h * (1 - (1 - k) ** 1.7) - 0.05 * k * k * k, p[2] + Math.sin(a) * l * k * k]
      const [sx, sz] = [-Math.sin(a) * g, Math.cos(a) * g]
      const t: Teinte = [205 + R() * 50, 225 + R() * 30, 190 + R() * 50]
      for (let k = 0; k < 3; k++) {
        const [b, c] = [q(k / 3), q((k + 1) / 3)]
        const [e, f2] = [1 - (k / 3) ** 2 * 0.75, k === 2 ? 0.05 : 1 - ((k + 1) / 3) ** 2 * 0.75]
        m.panneau([[b[0] - sx * e, b[1] - 0.02, b[2] - sz * e], [b[0] + sx * e, b[1] - 0.02, b[2] + sz * e], [c[0] + sx * f2, c[1] - 0.02, c[2] + sz * f2], [c[0] - sx * f2, c[1] - 0.02, c[2] - sz * f2]], [[0, 0], [1, 0], [1, 1], [0, 1]], norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), MAT.HERBE, t, [vent(k, 3), vent(k, 3), vent(k + 1, 3), vent(k + 1, 3)])
      }
    }
  } else {
    // les pétales tombés sous l'arbre
    for (let i = 0; i < 150; i++) {
      const p = pied(2.5)
      const a = R() * 6.28
      const l = 0.018 + R() * 0.014
      petale(m, [p[0], 0.012, p[2]], [p[0] + Math.cos(a) * l * 1.5, 0.018 + R() * 0.02, p[2] + Math.sin(a) * l * 1.5], l, [0, 1, 0], R() < 0.4 ? [255, 214, 224] : [255, 240, 242], MAT.PETALE, 0, 0)
    }
  }
  return m
}

/** ce qui fleurit à chaque saison : part de chacune dans le talus, et sa teinte */
const PALETTE: Record<Saison3D, [Fleur, number, [number, number, number][]][]> = {
  printemps: [['lupin', 0.26, [[1, 1, 1], [1.12, 0.94, 1.04], [1.3, 0.86, 0.9]]], ['marguerite', 0.3, [[1, 1, 1]]], ['souci', 0.22, [[1, 1, 1]]], ['coquelicot', 0.13, [[1, 1, 1]]], ['sauge', 0.09, [[1, 1, 1]]]],
  ete: [['sauge', 0.42, [[1, 1, 1], [1.1, 0.95, 1.05]]], ['marguerite', 0.2, [[1, 0.98, 0.9]]], ['souci', 0.26, [[1, 1, 1]]], ['coquelicot', 0.12, [[1, 1, 1]]]],
  automne: [['souci', 0.38, [[0.95, 0.8, 0.7]]], ['marguerite', 0.34, [[0.86, 0.7, 1.05], [1, 0.95, 0.9]]], ['sauge', 0.28, [[1, 0.86, 0.86]]]],
  hiver: [],
}

export interface Talus {
  y: (x: number, z: number) => number
  libre: (x: number, z: number) => boolean
  /** bord de la chaussée, et largeur du talus */
  demi: number
  large: number
  dense: number
}
/** sème les deux talus : les fleurs viennent par nappes d'une même espèce, l'herbe grasse partout entre elles */
export function fleurir(vers: Record<string, Liste>, r: readonly (readonly [number, number])[], saison: Saison3D, o: Talus, graine: number): void {
  const R = alea(graine)
  const l = courbe(r, 0.05)
  const fin = l[l.length - 1].s
  const palette = PALETTE[saison]
  const mettre = (k: Fleur, x: number, z: number, t: readonly number[], e: number) => vers[k].push(x, o.y(x, z), z, R() * 6.28, t[0], t[1], t[2], e, R() * 6.28, 0, 0, 0)
  const n = Math.round(fin * 2 * o.dense)
  for (let i = 0; i < n; i++) {
    const s = R() * fin
    const p = l[Math.min(l.length - 1, Math.round(s / 0.05))]
    const cote = R() < 0.5 ? 1 : -1
    const u = R() ** 1.35
    const e = o.demi + 0.12 + u * o.large
    const x = p.x - p.dz * e * cote
    const z = p.z + p.dx * e * cote
    if (!o.libre(x, z)) continue
    const nappe = bruit(x * 0.42 + 3, z * 0.42 + graine)
    if (R() < 0.5 || !palette.length) {
      const sec = saison === 'hiver' ? 0.6 : 1
      mettre('feuillage', x, z, [1, 1, 1], (0.75 + R() * 0.55) * (u < 0.12 ? 0.6 : 1) * sec)
      continue
    }
    if (nappe < 0.34 + u * 0.12) continue
    // une nappe, une espèce : le bruit choisit, un peu de hasard mêle les voisines
    let q = borne(bruit(x * 0.23 + 40, z * 0.23 + 7) * 1.5 - 0.25 + (R() - 0.5) * 0.42, 0, 0.999)
    const [f, , t] = palette.find(([, part]) => (q -= part) < 0) ?? palette[0]
    mettre(f, x, z, t[Math.floor(R() * t.length)], (0.78 + R() * 0.45) * (u < 0.1 ? 0.75 : 1))
  }
}
/** le pré, plus loin : des semis de petites fleurs, blanches, jaunes ou mauves, par îlots */
export function fleurirPre(vers: Record<string, Liste>, saison: Saison3D, nb: number, tirer: (R: () => number) => [number, number], libre: (x: number, z: number) => boolean, y: (x: number, z: number) => number, graine: number): void {
  if (saison === 'hiver') return
  const R = alea(graine)
  const T = saison === 'printemps' ? [[1, 1, 1], [1, 0.9, 0.35], [0.82, 0.7, 1.1], [1.1, 0.62, 0.74]] : saison === 'ete' ? [[1, 0.88, 0.3], [1, 0.97, 0.86]] : [[0.84, 0.66, 1], [1, 0.8, 0.45]]
  for (let i = 0; i < nb; i++) {
    const [x, z] = tirer(R)
    const f = bruit(x * 0.11 + 21, z * 0.11 + 3)
    if (f < 0.5 + R() * 0.16 || !libre(x, z)) continue
    const t = T[Math.floor(borne(bruit(x * 0.07 + 5, z * 0.07 + 60) * 1.4 - 0.2 + (R() - 0.5) * 0.2, 0, 0.999) * T.length)]
    vers.pre.push(x, y(x, z), z, R() * 6.28, t[0], t[1], t[2], 0.85 + R() * 0.5, R() * 6.28, 0, 0, 0)
  }
}
