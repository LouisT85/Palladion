import { alea } from '../components/map/alea'
import { type BuildingId } from '../game/types'
import { Maillage, type Teinte } from './maillage'
import { bruit, lisse } from './maths'
import { courbe, DEMI_VOIE, ecart, margelle, paver, rogner, tailler, tonDe, VARIANTES, type Liste, type Pas, type Point, type Rang } from './voirie'

/*
 * ═══════════════════════════ LES RUES ET LES PLACES ═══════════════════════════
 *
 * Ce sur quoi la ville marche. Le hameau n'a que de la terre ; le bourg y jette
 * des pierres ; la cité pave ses rues et dalle ses places ; la capitale les borde
 * de margelles et y creuse son caniveau. Ici se décide qui est pavé et jusqu'où :
 * le relief (terrain.ts), le plan du sol et les pierres lisent la même réponse.
 */

export interface Place {
  x: number
  z: number
  w: number
  d: number
  a: number
}
interface Rue {
  axe: Pas[]
  demi: number
}
export interface Voirie {
  /** ce dont elle dépend : tant que cela ne bouge pas, rien n'est à refaire */
  cle: string
  /** 0 terre, 1 terre et quelques pierres, 2 pierres éparses, 3 pavé, 4 pavé bordé */
  rang: number
  /** la porte est maçonnée : sous sa voûte, c'est elle qui fait le sol */
  voute: boolean
  places: Place[]
  /** les rues pavées en creux ; la première est la grand-route */
  rues: Rue[]
  /** distance signée au bord de la place la plus proche : négative dessus */
  place: (x: number, z: number) => number
  /** de 0 à 1 : ce point est-il le lit d'une chaussée ou d'une place ? */
  lit: (x: number, z: number) => number
}

/** au-delà, ce n'est plus la ville : la grand-route y a son propre âge */
export const PORTE = 31.3
/** demi-largeur des rues de la ville */
export const DEMI_RUE = 1
/** l'emprise du passage de la porte, qui a son propre seuil : voir cite/enceintes.ts */
export const SEUIL_PORTE: Point = [PORTE, 34.95]

const signee = (p: Place, x: number, z: number): number => {
  const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
  const u = Math.abs((x - p.x) * c - (z - p.z) * s) - p.w / 2
  const v = Math.abs((x - p.x) * s + (z - p.z) * c) - p.d / 2
  return Math.max(u, v) > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v)
}
export const auMonde = (p: Place, u: number, v: number): Point => {
  const [c, s] = [Math.cos(p.a), Math.sin(p.a)]
  return [p.x + u * c + v * s, p.z - u * s + v * c]
}

/** l'âge de la cité tout entière, comme dans cite/vie.ts */
export const rangDe = (niv: Record<BuildingId, number>): number => {
  const l = Object.values(niv)
  const m = l.reduce((a, b) => a + b, 0) / l.length
  return m < 0.15 ? 0 : Math.max(1, Math.min(4, Math.round(m)))
}

let derniere: Voirie | null = null
export function voirie(niv: Record<BuildingId, number>, routes: readonly Point[][], temple: number): Voirie {
  const rang = rangDe(niv)
  const agora = Math.min(3, niv.agora)
  const voute = niv.remparts >= 2
  const cle = `${rang}/${agora}/${niv.temple >= 3}/${voute}`
  if (derniere?.cle === cle) return derniere
  const places: Place[] = []
  if (agora === 3) places.push({ x: -1, z: 1.2, w: 17.5, d: 12.5, a: 0 })
  else if (agora === 2) places.push({ x: -1, z: 1.5, w: 11, d: 8, a: 0 })
  if (niv.temple >= 3) places.push({ x: -11, z: -15, w: 17.5, d: 15.5, a: temple })
  const rues: Rue[] = (rang >= 3 ? routes.slice(0, 6) : routes.slice(0, 1)).map((r, i) => ({ axe: courbe(r, 0.3), demi: i ? DEMI_RUE : DEMI_VOIE }))
  const place = (x: number, z: number) => places.reduce((m, p) => Math.min(m, signee(p, x, z)), 9)
  const boites = rues.map(({ axe }) => [Math.min(...axe.map((p) => p.x)) - 3, Math.min(...axe.map((p) => p.z)) - 3, Math.max(...axe.map((p) => p.x)) + 3, Math.max(...axe.map((p) => p.z)) + 3])
  const lit = (x: number, z: number): number => {
    let k = places.length ? lisse(0.5, 0.05, place(x, z)) : 0
    for (let i = 0; i < rues.length && k < 1; i++) {
      const b = boites[i]
      if (x < b[0] || z < b[1] || x > b[2] || z > b[3] || (i === 0 && ((rang < 1 && x < 18) || (voute && x > SEUIL_PORTE[0] && x < SEUIL_PORTE[1])))) continue
      const { axe, demi } = rues[i]
      k = Math.max(k, lisse(demi + (i ? 0.55 : 0.9), demi - 0.1, ecart(axe, x, z).d))
    }
    return k
  }
  return (derniere = { cle, rang, voute, places, rues, place, lit })
}

/** les pierres des rues de la ville, et ce qui les borde ; la grand-route hors les murs garde l'âge du rempart */
export function* pierrer(l: Record<string, Liste>, v: Voirie, routes: readonly Point[][], y: (x: number, z: number) => number, rempart: number, pont: (x: number, z: number) => boolean): Generator<void, void> {
  const { rang } = v
  const dehors = [0.72, 0.84, 0.94, 1, 1][rempart]
  const dedans = [0, 0.08, 0.42, 0.93, 1][rang]
  // la grand-route ne s'arrête pas à la porte : elle entre, entière, et se perd en allant vers la place tant que la cité est jeune
  const auCoeur = [0, 0.5, 0.8, dedans, dedans][rang]
  const grandRue = (x: number) => (x > PORTE ? dehors : auCoeur + (Math.max(dehors, auCoeur) - auCoeur) * lisse(rang ? 9 : 17, 29, x))
  const passage = (x: number, z: number) => v.voute && x > SEUIL_PORTE[0] && x < SEUIL_PORTE[1] && Math.abs(z) < 2.2
  const rues = routes.slice(0, 6).map((r) => courbe(r, 0.3))
  const demi = (i: number) => (i ? DEMI_RUE : DEMI_VOIE)
  /** déjà pavé par une place, ou par une rue tracée avant celle-ci */
  const pris = (i: number, x: number, z: number, e = 0.12) => v.place(x, z) < e + 0.12 || rues.slice(0, i).some((c, k) => ecart(c, x, z).d < demi(k) + e)
  for (let i = 0; i < 6; i++) {
    if (i && rang < 1) continue
    if (i) yield
    // jetées dans la terre, elles dépassent ; dans un lit creusé, leur dessus est au ras de la rue
    paver(l, routes[i], { demi: demi(i), y, haut: rang < 3 && i ? 0.012 : 0, talus: i === 0, entier: i ? dedans : grandRue, saute: (x, z) => pont(x, z) || passage(x, z) || pris(i, x, z) || (i === 0 && rang < 3 && x < PORTE && bruit(x * 0.8, z * 0.8) < 0.42 * (1 - grandRue(x))) }, 31 + i * 7)
  }
  if (rang < 3) return
  yield
  // ── là où deux rues se joignent, où une rue bute en biais sur une place, il reste des coins : on les cale de petites pierres
  const C = alea(673)
  const cases = new Map<string, number[][]>()
  for (let k = 0; k < VARIANTES; k++) {
    const p = l[`pave${k}`]
    for (let j = 0; j < p.length; j += 12) {
      if (p[j] > PORTE) continue
      const cle = `${Math.floor(p[j])}/${Math.floor(p[j + 2])}`
      cases.set(cle, [...(cases.get(cle) ?? []), [p[j], p[j + 2], Math.cos(p[j + 3]), Math.sin(p[j + 3]), p[j + 8] / 2, p[j + 9] / 2]])
    }
  }
  const occupe = (x: number, z: number, e: number) => {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const [px, pz, c, s, w, d] of cases.get(`${Math.floor(x) + a}/${Math.floor(z) + b}`) ?? []) {
          const [dx, dz] = [x - px, z - pz]
          if (Math.abs(dx * c - dz * s) < w + e && Math.abs(dx * s + dz * c) < d + e) return true
        }
    return false
  }
  for (let i = 0; i < 6; i++) {
    yield
    for (const p of courbe(routes[i], 0.13))
      for (let e = -demi(i) + 0.06; e < demi(i); e += 0.13) {
        const [x, z] = [p.x - p.dz * e + (C() - 0.5) * 0.05, p.z + p.dx * e + (C() - 0.5) * 0.05]
        const t = 0.15 + C() * 0.07
        if (x > PORTE - 0.4 || v.place(x, z) < 0.16 + t / 2 || (v.place(x, z) > 0.8 && !pris(i, x, z, 0.7)) || occupe(x, z, t * 0.36)) continue
        const lacet = C() * 6.28
        l[`pave${Math.floor(C() * 6)}`].push(x, y(x, z) - 0.008 - C() * 0.012, z, lacet, ...tonDe(C), 1, t, t * (0.8 + C() * 0.3), 0, 0)
        const cle = `${Math.floor(x)}/${Math.floor(z)}`
        cases.set(cle, [...(cases.get(cle) ?? []), [x, z, Math.cos(lacet), Math.sin(lacet), t / 2, t / 2]])
      }
  }
  if (rang < 4) return
  // ── la capitale borde ses rues : une file de pierres longues, et le long de la grand-rue un caniveau
  const R = alea(811)
  const file = (i: number, cote: number, e: number, f: (x: number, z: number, lacet: number, long: number) => void, pas: () => number) => {
    const c = courbe(routes[i], 0.05)
    for (let s = 0.1; s < c[c.length - 1].s - 0.2; ) {
      const long = pas()
      const p = c[Math.min(c.length - 1, Math.round((s + long / 2) / 0.05))]
      const [x, z] = [p.x - p.dz * e * cote, p.z + p.dx * e * cote]
      s += long
      if (x > PORTE - 0.6 || pris(i, x, z, 0.02) || rues.some((q, k) => k > i && ecart(q, x, z).d < demi(k) + 0.1)) continue
      f(x, z, -Math.atan2(p.dz, p.dx), long)
    }
  }
  const bordure = (x: number, z: number, lacet: number, long: number, large: number, haut: number) => {
    const t = 0.82 + R() * 0.26
    const q = R()
    l[`margelle${Math.floor(R() * MARGELLES)}`].push(x, y(x, z) + haut + (R() - 0.5) * 0.01, z, lacet + (R() - 0.5) * 0.035, t * (q > 0.8 ? 1.05 : 1), t * 0.99, t * (q > 0.8 ? 0.86 : 0.97), 1, long - 0.018, large, 0, 0)
  }
  for (let i = 0; i < 6; i++) {
    yield
    for (const cote of [-1, 1]) {
      if (i === 0 && cote < 0) {
        file(i, cote, DEMI_VOIE + 0.2, (x, z, a, long) => l.caniveau.push(x, y(x, z), z, a, ...([0.9 + R() * 0.16, 0.9 + R() * 0.14, 0.9 + R() * 0.12] as const), 1, long - 0.01, 1, 0, 0), () => 0.9 + R() * 0.2)
        file(i, cote, DEMI_VOIE + 0.5, (x, z, a, long) => bordure(x, z, a, long, 0.17, 0.03), () => 0.5 + R() * 0.45)
      } else file(i, cote, demi(i) + 0.12, (x, z, a, long) => bordure(x, z, a, long, 0.18, 0.024), () => 0.42 + R() * 0.5)
    }
  }
}
export const MARGELLES = 3

/** la margelle des places : elle s'élève d'un pouce, et s'efface au ras du sol là où une rue débouche */
export function border(l: Record<string, Liste>, v: Voirie, y: (x: number, z: number) => number): void {
  if (v.rang < 2) return
  const R = alea(977)
  for (const p of v.places)
    for (let k = 0; k < 4; k++) {
      const [long, e] = k % 2 ? [p.d, p.w] : [p.w, p.d]
      for (let u = -long / 2 - 0.13; u < long / 2 - 0.05; ) {
        const w = Math.min(0.62 + R() * 0.55, long / 2 + 0.15 - u)
        const [a, b] = [u + w / 2, e / 2 + 0.02]
        const [lu, lv] = k === 0 ? [a, b] : k === 1 ? [b, -a] : k === 2 ? [-a, -b] : [-b, a]
        const [x, z] = auMonde(p, lu, lv)
        u += w
        const rue = v.rang > 2 && v.rues.some((r) => ecart(r.axe, x, z).d < r.demi + 0.05)
        const t = 0.86 + R() * 0.22
        l[`margelle${Math.floor(R() * MARGELLES)}`].push(x, y(x, z) + (rue ? 0.002 : 0.034) + (R() - 0.5) * 0.008, z, p.a - (k * Math.PI) / 2 + (R() - 0.5) * 0.02, t, t * 0.98, t * 0.94, 1, w - 0.016, 0.27 + R() * 0.02, 0, 0)
      }
    }
}

/** la marche posée devant une porte : une pierre longue, creusée au milieu par ceux qui entrent */
export function marche(v: number): Maillage {
  const m = new Maillage(772 + v)
  const g = 60 + v * 7
  const bord: Point[] = [[0.5, -0.4], [0.5, 0.3], [0.455, 0.47], [0.2, 0.5], [-0.12, 0.49], [-0.45, 0.48], [-0.5, 0.34], [-0.5, -0.4], [-0.45, -0.5], [0.45, -0.5]]
  const relief = (x: number, z: number) => (bruit(g + x * 9, g + z * 3) - 0.5) * 0.012 - 0.016 * Math.exp(-((x / 0.22) ** 2)) * (0.6 + z)
  tailler(m, bord, [[0, -0.16, 0.4, 0], [0, -0.03, 0.72, 0], [0.012, -0.006, 1, 0.4], [0.05, 0, 1.06, 0.8], [0.22, 0, 1, 1]], v ? [206, 190, 162] : [212, 203, 186], { relief, dalle: 0.35 + v * 0.3 })
  return m
}
/** les marches de toutes les portes de plain-pied, une fois que la ville a de quoi se les tailler */
export function seuils(v: Voirie, portes: readonly (readonly [number, number, number, number, number])[]): [Float32Array, Float32Array] {
  const l: [number[], number[]] = [[], []]
  const R = alea(1733)
  for (const [x, y, z, a, w] of v.rang < 2 ? [] : portes) {
    const [k, t, large] = [R() < 0.5 ? 0 : 1, 0.86 + R() * 0.2, w + 0.62 + R() * 0.34]
    if (Math.abs(y) > 0.12 || v.place(x + Math.sin(a) * 0.7, z + Math.cos(a) * 0.7) < 0.3) continue
    const e = 0.55 + R() * 0.03
    l[k].push(x + Math.sin(a) * e, 0.03, z + Math.cos(a) * e, a + (R() - 0.5) * 0.05, t, t * 0.98, t * 0.94, 1, large, 0.56 + R() * 0.12, 0, 0)
  }
  return [new Float32Array(l[0]), new Float32Array(l[1])]
}

/** où l'on passe, de 0 à 1 : dans le prolongement des rues, en coupant par la place, et tout autour de son milieu */
export function passages(v: Voirie, routes: readonly Point[][]): (x: number, z: number) => number {
  const milieu: Point = [-1, 1.4]
  const l = routes.slice(0, 6).flatMap((r, i) => [courbe(r, 0.5), courbe([r[i ? 0 : r.length - 1], milieu], 0.5)])
  return (x, z) => {
    const d = l.reduce((m, c) => Math.min(m, ecart(c, x, z).d), 9)
    const tour = v.places[0] ? Math.abs(Math.hypot(x - milieu[0], z - milieu[1]) - 3.2) : 9
    return Math.max(lisse(1.7, 0.2, d), 0.8 * lisse(1.3, 0.1, tour)) * (0.72 + 0.28 * bruit(x * 0.9 + 4, z * 0.9))
  }
}

// ── Les dalles ───────────────────────────────────────────────────────────────

/** un carré de place : de près chaque dalle est un volume, de loin il n'en reste que le dessus et l'ombre du joint */
export interface Carreau {
  x: number
  z: number
  pres: Maillage
  loin: Maillage
}
/** une place se découpe en trois sur trois : le moteur passe d'un modèle à l'autre carreau par carreau */
const PARTS = 3
/** au plus tant de carreaux, pour deux places */
export const CARREAUX = PARTS * PARTS * 2

/** au-delà, deux germes ne se touchent plus */
const PORTEE = 2.3
const DESSUS: Rang[] = [[0, -0.11, 0.3, 0], [0.002, -0.022, 0.58, 0], [0.014, -0.004, 1.02, 0.5], [0.06, 0, 1, 1]]
const LOIN: Rang[] = [[0, -0.05, 0.38, 0.1], [0.028, 0, 1, 0.8]]
/** les calcaires du pays : gris clair, blond, un peu de rose, parfois une pierre brune remployée */
const TONS: Teinte[] = [[208, 198, 180], [198, 191, 178], [214, 197, 164], [188, 180, 164], [206, 184, 164], [182, 162, 134]]

/** arrondit les angles d'un contour, plus ou moins loin selon le coup de ciseau, et ébrèche ses longs côtés */
function emousser(p: readonly Point[], R: () => number): Point[] {
  const l: Point[] = []
  const n = p.length
  const [mx, mz] = [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n]
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n]]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.34) {
      const [u, k] = [0.35 + R() * 0.3, 1 - (0.004 + R() * R() * 0.05)]
      l.push([mx + (a[0] + (b[0] - a[0]) * u - mx) * k, mz + (a[1] + (b[1] - a[1]) * u - mz) * k])
    }
    for (const q of [a, c]) {
      const d = Math.hypot(q[0] - b[0], q[1] - b[1])
      const e = Math.min(0.03 + R() * 0.045, d * 0.32)
      l.push([b[0] + ((q[0] - b[0]) / d) * e, b[1] + ((q[1] - b[1]) / d) * e])
    }
  }
  return l
}

/**
 * Dalle une place. Chaque pierre prend ce qui est plus près d'elle que de ses
 * voisines, un joint en moins : le dallage est jointif, et jamais deux pareilles.
 * `vide` : là où un socle, un escalier ou un bassin remplacent la dalle.
 * Quelques pierres à la fois : d'un trait, l'agora qui s'achève arrêtait l'image.
 */
export function* daller(v: Voirie, vide: (p: readonly Point[]) => boolean, usee: (x: number, z: number) => number): Generator<void, Carreau[]> {
  const carreaux = new Map<string, Carreau>()
  for (const [np, p] of v.places.entries()) {
    const R = alea(4201 + np * 13)
    const cadre: Point[] = [[p.w / 2 - 0.13, -p.d / 2 + 0.13], [p.w / 2 - 0.13, p.d / 2 - 0.13], [-p.w / 2 + 0.13, p.d / 2 - 0.13], [-p.w / 2 + 0.13, -p.d / 2 + 0.13]]
    // les germes : des rangs croisés, bousculés, dont on retire un sur sept pour que ses voisines grandissent
    const [pu, pv] = v.rang >= 4 ? [0.78, 0.62] : [0.72, 0.6]
    const g: Point[] = []
    let rang = 0
    for (let b = -p.d / 2 + pv * 0.45; b < p.d / 2; b += pv, rang++)
      for (let a = -p.w / 2 + (rang % 2 ? 0.2 : 0.62) * pu; a < p.w / 2; a += pu) {
        const [q, u, w] = [R(), a + (R() - 0.5) * pu * 0.62, b + (R() - 0.5) * pv * 0.62]
        if (q < 0.15) continue
        g.push([u, w])
        // et par endroits deux petites pierres pour une grande, là où l'on a réparé
        if (q > 0.84) g.push([u + 0.18 + R() * 0.2, w + (R() - 0.5) * 0.5])
      }
    for (const [i, [a, b]] of g.entries()) {
      if (i % 8 === 7) yield
      const [x, z] = auMonde(p, a, b)
      const usure = usee(x, z)
      const joint = 0.016 + R() * 0.014 + (1 - usure) * 0.01
      let c = cadre
      for (const q of g) {
        const dx = q[0] - a
        const dz = q[1] - b
        const d = dx * dx + dz * dz
        if (d < 1e-9 || d > PORTEE * PORTEE) continue
        const e = Math.sqrt(d)
        c = rogner(c, dx / e, dz / e, (((a + q[0]) / 2) * dx + ((b + q[1]) / 2) * dz) / e - joint / 2)
      }
      const w = c.map(([q, r]) => auMonde(p, q, r))
      const bord = signee(p, x, z)
      const [h0, h1, h2, h3, h4] = [R(), R(), R(), R(), R()]
      if (w.length < 3 || vide(w)) continue
      // au bord des quartiers modestes, il en manque : l'herbe a pris la place
      if (h0 < (v.rang >= 4 ? 0.006 : 0.035) && usure < 0.5) continue
      const [ca, cb] = [a / p.w, b / p.d].map((q) => Math.max(0, Math.min(PARTS - 1, Math.floor((q + 0.5) * PARTS))))
      const cle = `${np}/${ca}/${cb}`
      let q = carreaux.get(cle)
      if (!q) {
        const [cx, cz] = auMonde(p, ((ca + 0.5) / PARTS - 0.5) * p.w, ((cb + 0.5) / PARTS - 0.5) * p.d)
        carreaux.set(cle, (q = { x: cx, z: cz, pres: new Maillage(1), loin: new Maillage(1) }))
      }
      const [ox, oz] = [q.x, q.z]
      const ici = w.map(([s, t]): Point => [s - ox, t - oz])
      // la rosée du matin, cent ans de sandales : le passage est plus clair, plus lisse et d'un doigt plus bas
      const t = TONS[h1 > 0.95 ? 5 : Math.floor(h1 * 5.2)]
      const k = (0.84 + h2 * 0.24) * (1 + usure * 0.1) * (1 - Math.max(0, 1 + bord / 0.8) * 0.06)
      const ton: Teinte = [t[0] * k, t[1] * k, t[2] * k]
      const y = (h3 - 0.5) * 0.013 - usure * 0.004
      const pente: Point = [(h4 - 0.5) * 0.022, (R() - 0.5) * 0.022]
      const gr = h4 * 40
      const relief = (px: number, pz: number) => (bruit(gr + px * 2.6, gr + pz * 2.6) - 0.5) * 0.016
      const profil = DESSUS.map(([r, py, cl, po]): Rang => [r, py, cl, po * (0.45 + 0.55 * usure)])
      const fend = R()
      if (fend < 0.11 + usure * 0.05 ) {
        // fendue : les deux morceaux ont joué, un peu
        const an = R() * 3.14
        const [nx, nz] = [Math.cos(an), Math.sin(an)]
        const m = ici.reduce((s, e) => s + e[0] * nx + e[1] * nz, 0) / ici.length + (R() - 0.5) * 0.14
        for (const s of [1, -1]) {
          const r = rogner(ici, nx * s, nz * s, m * s - 0.005)
          if (r.length > 2) tailler(q.pres, emousser(r, () => R() * 0.4), profil, ton, { relief, y: y + s * 0.004, pente: [pente[0] + s * nx * 0.014, pente[1] + s * nz * 0.014], dalle: 0.1 + h2 * 0.9 })
        }
      } else tailler(q.pres, emousser(ici, R), profil, ton, { relief, y, pente, dalle: 0.1 + h2 * 0.9 })
      tailler(q.loin, ici, LOIN, ton, { y, dalle: 0.1 + h2 * 0.9 })
    }
  }
  return [...carreaux.values()]
}

/** les modèles de ce fichier, de près et de loin */
export const MODELES_RUE: [string, (fin: boolean) => Maillage][] = Array.from({ length: MARGELLES }, (_, i) => [`margelle${i}`, (fin) => margelle(i, fin)])
