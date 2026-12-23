/*
 * ═════════════════════════ PERCHES, TERRE ET PAILLE ═════════════════════════
 *
 * Les premiers murs du village n'ont pas une ligne droite. Un poteau garde le
 * tors de son arbre, le torchis gonfle entre deux perches et tombe là où la
 * pluie l'a pris, le chaume se pose par bottes et non par pans. C'est cette
 * main-là qu'on doit voir de dix pas : le relief est donc taillé, pas peint.
 *
 * Rien ici ne tire dans `m.rnd` : chacun apporte sa suite, et l'atelier voisin
 * garde ses cartes. Les fétus, les liens et les lacets vont à `a.fin`, qui ne
 * se dessine que de près et n'arrête personne.
 */

import { C, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { cos, meler, nuancer, PI, sin, type Atelier } from './commun'
import { AUBIER, bout, brelage, CORDE, doux, ECORCE, eclat, fil, flou, FRAIS, madrier, nappe, quartier, SUIE, tourner, type Alea } from './traces'

const TAU = 2 * PI
/** la terre des murs, sa reprise de l'an passé, la boue du pied, et ce que l'enduit cache */
export const TORCHIS: Teinte = [190, 158, 116]
const REPRISE: Teinte = [218, 194, 154]
const BOUE: Teinte = [112, 86, 58]
const LIT: Teinte = [140, 108, 72]
/** l'osier, et le bois qui a pris dix hivers */
const OSIER: Teinte = [150, 118, 78]
const GRIS: Teinte = [146, 128, 104]
/** la paille : dorée quand elle vient d'être posée, puis grise, puis verte */
export const PAILLE: Teinte = [198, 162, 98]
const VIEILLE: Teinte = [152, 130, 94]
const MOUSSE: Teinte = [104, 112, 56]
/** ce qu'on voit d'une pièce sans lumière */
export const OMBRE: Teinte = [40, 30, 23]

const long = (v: V3): number => Math.hypot(v[0], v[1], v[2])
const plus = (a: V3, n: V3, e: number): V3 => [a[0] + n[0] * e, a[1] + n[1] * e, a[2] + n[2] * e]

/** une surface gauche quelconque, u vers la droite et v vers le haut quand on la regarde ; `envers` en montre le dedans */
export function surface(m: Maillage, nu: number, nv: number, P: (u: number, v: number) => V3, mat: number, t: (u: number, v: number) => Teinte, o: { envers?: boolean; du?: number; dv?: number } = {}): void {
  const b = m.n
  const e = 0.01
  const s = o.envers ? -1 : 1
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [u, v] = [i / nu, j / nv]
      const c = cross(sub(P(u + e, v), P(u - e, v)), sub(P(u, v + e), P(u, v - e)))
      const n = long(c) > 1e-10 ? norm(c) : ([0, 1, 0] as V3)
      m.sommet(P(u, v), [n[0] * s, n[1] * s, n[2] * s], t(u, v), u * (o.du ?? 1), v * (o.dv ?? 1), mat)
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = b + j * (nu + 1) + i
      if (o.envers) m.idx.push(k, k + nu + 2, k + 1, k, k + nu + 1, k + nu + 2)
      else m.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
    }
}

// ── les bois ─────────────────────────────────────────────────────────────────

/** un bois tel qu'il a poussé : il ondule, il a des nœuds, et l'écorce lui reste par places (`ecorce`, de 0 à 1) */
export function tors(m: Maillage, R: Alea, a: V3, b: V3, r: number, o: { r2?: number; seg?: number; jeu?: number; t?: Teinte; ecorce?: number; bouts?: boolean } = {}): void {
  const d = sub(b, a)
  const L = long(d)
  const e1 = norm(cross(d, Math.abs(d[1]) > L * 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const e2 = norm(cross(d, e1))
  const nb = Math.max(3, Math.min(9, Math.round(L / 0.3)))
  const [g, w1, w2] = [R() * 40, R() * TAU, R() * TAU]
  const jeu = o.jeu ?? Math.min(0.075, L * 0.02)
  const t = o.t ?? meler(nuancer(C.bois, 0.82 + R() * 0.3), GRIS, 0.2 + R() * 0.35)
  const seg = o.seg ?? 7
  const part = (o.ecorce ?? 0.4) * 2 - 1
  const p: number[][] = []
  for (let k = 0; k <= nb; k++) {
    const u = k / nb
    const [x, y] = [sin(u * PI) * cos(w1) + sin(u * TAU) * 0.6 * cos(w2), sin(u * PI) * sin(w1) + sin(u * TAU) * 0.6 * sin(w2)]
    p.push([0, 1, 2].map((i) => a[i] + d[i] * u + (e1[i] * x + e2[i] * y) * jeu).concat((r + ((o.r2 ?? r * 0.82) - r) * u) * (1 + 0.1 * flou(k * 1.9, g, 2))))
  }
  fil(m, p, MAT.BOIS, (k, s) => (flou(s * 1.1 + 3, k * 0.8, g) < part ? nuancer(ECORCE, 0.84 + 0.3 * Math.abs(flou(s, k, g))) : nuancer(t, 0.92 + 0.14 * flou(s * 2, k * 1.3, g + 5))), seg, { rug: (k, s) => 0.09 * flou(s * 1.7, k * 1.4, g) + (flou(s * 1.1 + 3, k * 0.8, g) < part ? 0.07 : 0) })
  if (o.bouts === false) return
  bout(m, b, norm(d), (o.r2 ?? r * 0.82) * 0.98, seg, nuancer(AUBIER, 0.8))
  bout(m, a, norm([-d[0], -d[1], -d[2]]), r * 0.98, seg, nuancer(AUBIER, 0.74))
}
/** le poteau qui finit en fourche : la poutre s'y couche, sans cheville ni entaille */
export function fourche(m: Maillage, R: Alea, x: number, y: number, z: number, h: number, r: number, lac = 0, penche: [number, number] = [(R() - 0.5) * 0.12, (R() - 0.5) * 0.12]): void {
  const q: V3 = [x + penche[0], y + h - 0.16, z + penche[1]]
  tors(m, R, [x, y - 0.12, z], q, r, { r2: r * 0.86, ecorce: 0.45, bouts: false, seg: 8 })
  for (const s of [-1, 1]) {
    const [dx, dz] = [cos(lac) * s, -sin(lac) * s]
    const f: V3 = [q[0] + dx * r * 1.7, y + h + 0.1 + R() * 0.07, q[2] + dz * r * 1.7]
    fil(m, [[q[0] + dx * r * 0.2, q[1] - 0.06, q[2] + dz * r * 0.2, r * 0.7], [q[0] + dx * r * 1.3, q[1] + 0.09, q[2] + dz * r * 1.3, r * 0.62], [...f, r * 0.48]], MAT.BOIS, nuancer(ECORCE, 0.95 + R() * 0.2), 6)
    bout(m, f, norm([dx * 0.4, 1, dz * 0.4]), r * 0.47, 6)
  }
}

// ── la terre ─────────────────────────────────────────────────────────────────

/** des gaules tressées sur des pieux, dans le plan z = 0 */
export function clayonnage(m: Maillage, R: Alea, x0: number, x1: number, y0: number, y1: number, z = 0, o: { pas?: number; pieu?: number; tete?: boolean; t?: Teinte } = {}): void {
  const w = x1 - x0
  const nb = Math.max(1, Math.round(w / (o.pieu ?? 0.24)))
  const pas = o.pas ?? 0.072
  const X = (i: number) => x0 + (i / nb) * w
  for (let i = 0; i <= nb; i++) fil(m, [[X(i), y0, z, 0.021], [X(i) + (R() - 0.5) * 0.03, y1 + (o.tete ? 0.08 + R() * 0.16 : 0), z + (R() - 0.5) * 0.02, 0.015]], MAT.BOIS, nuancer(ECORCE, 0.8 + R() * 0.4), 5)
  let j = 0
  for (let y = y0 + pas * 0.5; y < y1; y += pas * (0.86 + R() * 0.28), j++) {
    const p: number[][] = []
    const [e0, e1] = [o.tete ? 0.05 + R() * 0.1 : 0.02, o.tete ? 0.05 + R() * 0.1 : 0.02]
    for (let i = 0; i <= nb; i++) p.push([X(i) - (i ? 0 : e0) + (i === nb ? e1 : 0), y + (R() - 0.5) * 0.018, z + ((i + j) % 2 ? 0.026 : -0.026), 0.017 + R() * 0.006])
    fil(m, p, MAT.BOIS, nuancer(o.t ?? OSIER, 0.72 + R() * 0.5), 4)
  }
}

/** ovale tombé, ou baie ménagée ([x, y, largeur, hauteur] depuis son seuil) */
export interface Pan {
  t?: Teinte
  /** où l'enduit est tombé : [x, y, demi-largeur, demi-hauteur] */
  trous?: readonly (readonly [number, number, number, number])[]
  baies?: readonly (readonly [number, number, number, number])[]
  /** taille d'une maille */
  pas?: number
  ep?: number
  /** ce que la fumée a déposé, de 0 à 1 */
  suie?: (x: number, y: number) => number
  /** badigeon passé autour des baies */
  chaux?: Teinte
  /** pas de lit sombre derrière le clayonnage : on voit le jour au travers */
  jour?: boolean
}
/**
 * Un pan de torchis tourné vers +Z, son nu à z = 0. `haut` peut suivre une rampe, ou
 * une ruine. Il gonfle, s'empâte au pied, garde les reprises de chaque printemps ; où
 * il est tombé, la croûte montre sa tranche, et le clayonnage paraît derrière.
 */
export function torchis(a: Atelier, R: Alea, x0: number, x1: number, y0: number, haut: number | ((x: number) => number), o: Pan = {}): void {
  const { m } = a
  const g = R() * 60
  const t = o.t ?? TORCHIS
  const ep = o.ep ?? 0.055
  const H = typeof haut === 'function' ? haut : () => haut
  let y1 = 0
  for (let i = 0; i <= 24; i++) y1 = Math.max(y1, H(x0 + ((x1 - x0) * i) / 24))
  const trous = o.trous ?? []
  const baies = o.baies ?? []
  // positif dans l'enduit, négatif où il manque : à peu près la distance au bord, en unités du monde
  const vide = (x: number, y: number): number => {
    let f = typeof haut === 'function' ? H(x) - y : 9
    for (const [cx, cy, rx, ry] of trous) {
      const [u, v] = [(x - cx) / rx, (y - cy) / ry]
      f = Math.min(f, (Math.hypot(u, v) - 1 + flou(x * 5, y * 5, g) * 0.22 + flou(x * 13, y * 12, g + 2) * 0.1) * Math.min(rx, ry))
    }
    for (const [bx, by, w, h] of baies) f = Math.min(f, Math.max(Math.abs(x - bx) - w / 2, Math.abs(y - by - h / 2) - h / 2) + flou(x * 4, y * 4, g) * 0.012)
    return f
  }
  const relief = (x: number, y: number) => 0.026 * flou(x * 1.3, y * 1.5, g) + 0.009 * flou(x * 5.1, y * 4.7, g + 3) + 0.05 * doux(0.4, 0, y - y0 + 0.1 * flou(x * 2, 1, g)) - 0.02
  const teinte = (x: number, y: number): Teinte => {
    const h = y - y0
    // les reprises : on rebouche d'une poignée plus claire, à la main
    const q = doux(0.3, 0.46, flou(x * 1.15 + 4, y * 1.35, g + 7))
    let c = meler(nuancer(t, 0.95 + 0.12 * flou(x * 0.9, y * 1.1, g + 1) + 0.06 * flou(x * 6, y * 6, g)), REPRISE, q * 0.62)
    if (o.chaux) for (const [bx, by, w, k] of baies) c = meler(c, o.chaux, 0.9 * doux(0.19, 0.12, Math.max(Math.abs(x - bx) - w / 2, Math.abs(y - by - k / 2) - k / 2) + 0.04 * flou(x * 6, y * 6, g)))
    // le pied boit et reçoit la boue ; sous l'égout, l'ombre et les filets de pluie
    c = meler(c, BOUE, 0.85 * doux(0.42, 0.06, h + 0.16 * flou(x * 2.6, 2, g + 5) + 0.06 * flou(x * 9, y * 8, g)))
    const top = H(x) - y
    c = meler(c, [104, 82, 58], 0.5 * doux(0.34, 0.02, top) + 0.34 * doux(0.35, 0.8, flou(x * 4.6, 1, g + 9) * 0.5 + 0.5) * doux(1.3, 0.2, top))
    // la lèvre d'une plaque tombée est de terre fraîche
    if (trous.length) c = meler(c, REPRISE, 0.4 * doux(0.08, 0, vide(x, y)))
    return o.suie ? meler(c, SUIE, o.suie(x, y)) : c
  }
  const pas = o.pas ?? 0.13
  const [nx, ny] = [Math.max(2, Math.ceil((x1 - x0) / pas)), Math.max(2, Math.ceil((y1 - y0) / pas))]
  const [X, Y] = [(i: number) => x0 + ((x1 - x0) * i) / nx, (j: number) => y0 + ((y1 - y0) * j) / ny]
  const poser = (x: number, y: number): number => {
    const e = 0.03
    return m.sommet([x, y, relief(x, y)], norm([(relief(x - e, y) - relief(x + e, y)) / (2 * e), (relief(x, y - e) - relief(x, y + e)) / (2 * e), 1]), teinte(x, y), x + g, y, MAT.ENDUIT)
  }
  const usure = m.usure
  m.usure = 0.15 // l'écaillure peinte montrerait du moellon : ici, c'est nous qui faisons tomber l'enduit
  const plein = trous.length || baies.length || typeof haut === 'function'
  const n = new Int32Array((nx + 1) * (ny + 1)).fill(-1)
  const F: number[] = []
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F.push(plein ? vide(X(i), Y(j)) : 1)
  const S = (i: number, j: number): number => {
    const k = j * (nx + 1) + i
    if (n[k] < 0) n[k] = poser(X(i), Y(j))
    return n[k]
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const K: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const f = K.map(([p, q]) => F[q * (nx + 1) + p])
      const dedans = f.filter((v) => v > 0).length
      if (dedans === 4) m.idx.push(S(i, j), S(i + 1, j), S(i + 1, j + 1), S(i, j), S(i + 1, j + 1), S(i, j + 1))
      if (dedans === 4 || !dedans) continue
      // la maille du bord se taille : ses coupes donnent la tranche de la croûte
      const poly: number[] = []
      const coupes: [number, number][] = []
      for (let k = 0; k < 4; k++) {
        const q = (k + 1) % 4
        if (f[k] > 0) poly.push(S(...K[k]))
        if (f[k] > 0 !== f[q] > 0) {
          const u = f[k] / (f[k] - f[q])
          const c: [number, number] = [X(K[k][0]) + (X(K[q][0]) - X(K[k][0])) * u, Y(K[k][1]) + (Y(K[q][1]) - Y(K[k][1])) * u]
          coupes.push(c)
          poly.push(poser(...c))
        }
      }
      for (let k = 2; k < poly.length; k++) m.idx.push(poly[0], poly[k - 1], poly[k])
      if (coupes.length === 2) {
        const [c, e] = coupes
        // la tranche regarde le vide
        const v = norm([e[1] - c[1], c[0] - e[0], 0])
        const [mx, my] = [(c[0] + e[0]) / 2, (c[1] + e[1]) / 2]
        const s = vide(mx + v[0] * 0.02, my + v[1] * 0.02) < vide(mx - v[0] * 0.02, my - v[1] * 0.02) ? 1 : -1
        const nn: V3 = [v[0] * s, v[1] * s, 0]
        const tt = nuancer(LIT, 0.95 + 0.2 * flou(mx * 9, my * 9, g))
        const b = m.n
        for (const [q, z] of [[c, 0], [e, 0], [e, -1], [c, -1]] as const) m.sommet([q[0], q[1], z ? -ep : relief(...q)], nn, z ? nuancer(tt, 0.66) : meler(tt, REPRISE, 0.3), q[0] + q[1], z * ep, MAT.ENDUIT)
        if (s < 0) m.idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
        else m.idx.push(b, b + 2, b + 1, b, b + 3, b + 2)
      }
    }
  m.usure = usure
  for (const [cx, cy, rx, ry] of trous) {
    const [p, q, r, s] = [Math.max(x0, cx - rx * 1.3), Math.min(x1, cx + rx * 1.3), Math.max(y0, cy - ry * 1.3), Math.min(H(cx), cy + ry * 1.3)]
    if (!o.jour) m.quad([p, r, -ep - 0.01], [q, r, -ep - 0.01], [q, s, -ep - 0.01], [p, s, -ep - 0.01], MAT.ENDUIT, nuancer(LIT, 0.55))
    clayonnage(m, R, p, q, r, s, -0.018)
  }
  // la paille hachée que la pluie a déchaussée : de près seulement
  const nb = Math.round((x1 - x0) * (y1 - y0) * 26)
  const gr = R()
  a.fin((b) => {
    let s = gr
    const r = () => (s = (s * 9301.7 + 0.4917) % 1)
    for (let i = 0; i < nb; i++) {
      const [x, y, w, l] = [x0 + (x1 - x0) * r(), y0 + (y1 - y0) * r(), r() * PI, 0.025 + r() * 0.04]
      if (vide(x, y) < 0.03) continue
      const [c, e, z] = [cos(w) * l, sin(w) * l, relief(x, y) + 0.004]
      const [px, py] = [-sin(w) * 0.0045, cos(w) * 0.0045]
      b.m.quad([x - c - px, y - e - py, z], [x + c - px, y + e - py, z + 0.006], [x + c + px, y + e + py, z + 0.006], [x - c + px, y - e + py, z], MAT.UNI, nuancer(PAILLE, 0.7 + r() * 0.55))
    }
  })
}

/**
 * Un mur à pans de bois tourné vers +Z, posé sur un nu qui existe déjà à z = 0 : la terre
 * gonfle entre des bois ronds à peine dégrossis, aucun d'aplomb. `poteaux` s'ajoute aux deux
 * cornières ; `echarpes` et `traverses` tiennent le tout.
 */
export function panDeBois(a: Atelier, R: Alea, w: number, y0: number, y1: number, o: Pan & { poteaux?: readonly number[]; echarpes?: readonly (readonly [number, number])[]; traverses?: readonly number[]; r?: number; bois?: Teinte; cornieres?: boolean; comble?: number } = {}): void {
  const { m } = a
  a.dans(0, 0, 0.055, 0, () => torchis(a, R, -w / 2, w / 2, y0, y1, { ep: 0.045, ...o }))
  if (o.comble) comble(a, R, w, y1, o.comble, o)
  const r = o.r ?? 0.062
  const bois = () => nuancer(o.bois ?? meler(C.boisSombre, GRIS, 0.22), 0.9 + R() * 0.3)
  const baies = o.baies ?? []
  const z = 0.055
  // une traverse s'arrête aux baies
  for (const y of [y0 + 0.03, ...(o.traverses ?? []), y1 - 0.05]) {
    let u = -w / 2 - 0.05
    const coupes = baies.filter(([, b, , h]) => y > b - 0.05 && y < b + h + 0.05).map(([x, , l]) => [x - l / 2, x + l / 2]).sort((p, q) => p[0] - q[0])
    for (const [p, q] of [...coupes, [w / 2 + 0.05, 0]]) {
      if (p - u > 0.15) tors(m, R, [u, y + (R() - 0.5) * 0.03, z], [p, y + (R() - 0.5) * 0.04, z], r * 0.95, { r2: r * 0.88, seg: 6, ecorce: 0.12, t: bois(), jeu: 0.018, bouts: false })
      u = q
    }
  }
  const poteaux = [...(o.poteaux ?? []), ...(o.cornieres === false ? [] : [-w / 2, w / 2])]
  for (const x of poteaux) tors(m, R, [x + (R() - 0.5) * 0.04, y0 - 0.05, z + 0.012], [x + (R() - 0.5) * 0.06, y1 + 0.02, z + 0.012], r * 1.12, { r2: r, seg: 7, ecorce: 0.16, t: bois(), jeu: 0.026, bouts: false })
  for (const [p, q] of o.echarpes ?? []) tors(m, R, [p, y0 + 0.06, z - 0.004], [q, y1 - 0.08, z - 0.004], r * 0.82, { r2: r * 0.7, seg: 6, ecorce: 0.12, t: bois(), jeu: 0.03, bouts: false })
  // un lien de corde à chaque croisée : la cheville viendra quand il y aura du bronze à perdre
  a.fin((b) => {
    for (const x of poteaux) for (const y of [y0 + 0.05, y1 - 0.06]) brelage(b.m, [x, y, z + 0.012], [0, 1, 0], r * 1.28, 3, 0.024)
  })
}
/** le pignon d'un mur à pans de bois, de l'égout `y1` au faîte, `c` plus haut : même terre, un poinçon et deux contrefiches */
export function comble(a: Atelier, R: Alea, w: number, y1: number, c: number, o: Pan & { bois?: Teinte } = {}): void {
  const { m } = a
  const k = w / 2
  a.dans(0, 0, 0.03, 0, () => torchis(a, R, -k + 0.04, k - 0.04, y1, (x) => y1 + c * (1 - Math.abs(x) / k) - 0.05, { ep: 0.03, t: o.t, suie: o.suie }))
  const t = nuancer(o.bois ?? meler(C.boisSombre, GRIS, 0.22), 1.05)
  tors(m, R, [0.02, y1, 0.055], [-0.02, y1 + c - 0.08, 0.055], 0.055, { seg: 6, t, ecorce: 0.15, bouts: false })
  for (const s of [-1, 1]) tors(m, R, [s * 0.07, y1 + c * 0.1, 0.05], [s * k * 0.52, y1 + c * 0.42, 0.05], 0.042, { seg: 6, t, ecorce: 0.15, jeu: 0.02, bouts: false })
}
/** un pignon de planches mal jointes, face à +Z : `h0` à l'égout, `h1` au faîte */
export function pignon(m: Maillage, R: Alea, w: number, h0: number, h1: number, t: Teinte, y0 = 0): void {
  const nb = Math.max(4, Math.round(w / 0.17))
  const H = (x: number) => h1 - (h1 - h0) * (Math.abs(x) / (w / 2))
  for (let i = 0; i < nb; i++) {
    const [p, q] = [-w / 2 + (i * w) / nb + 0.006, -w / 2 + ((i + 1) * w) / nb - 0.006]
    const z = R() * 0.018
    m.quad([p, y0 + R() * 0.04, z], [q, y0 + R() * 0.04, z], [q, H(q), z], [p, H(p), z], MAT.BOIS, meler(nuancer(t, 0.78 + R() * 0.38), GRIS, R() * 0.4), i * 1.7)
  }
}

// ── la paille ────────────────────────────────────────────────────────────────

/** un fétu, visible des deux côtés */
function fetu(m: Maillage, p: V3, d: V3, l: number, w: number, t: Teinte): void {
  const n: V3 = norm([d[0] * 0.2, 1, d[2] * 0.2])
  const e = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]))
  const q = plus(p, d, l)
  const i = m.sommet(plus(p, e, -w), n, nuancer(t, 0.8), 0, 0, MAT.UNI)
  m.sommet(plus(p, e, w), n, nuancer(t, 0.8), 0, 0, MAT.UNI)
  m.sommet(plus(q, e, w * 0.4), n, nuancer(t, 1.1), 0, l, MAT.UNI)
  m.sommet(plus(q, e, -w * 0.4), n, nuancer(t, 1.1), 0, l, MAT.UNI)
  m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2)
}

export interface Couverture {
  ep?: number
  t?: Teinte
  /** hauteur d'un rang, largeur d'une botte */
  rang?: number
  botte?: number
  /** la paille se referme sur elle-même : une hutte ronde n'a pas de rive */
  ferme?: boolean
  /** les perches couchées sur la paille, en part de la pente */
  perches?: readonly number[]
  /** part que la mousse a prise, de 0 à 1 */
  mousse?: number
  /** le haut est un bord libre, non un faîte : on en voit la tranche liée */
  libre?: boolean
  /** ni dessous ni tranche basse : la couche en recouvre une autre */
  jupe?: boolean
  /** les pointes qui frangent le bout d'une botte (nombre pair) : plus il y en a, plus la paille est fine */
  dents?: number
}
/**
 * Le chaume, posé botte à botte sur la surface `lattis(u, v)` : u court le long de l'égout, vers
 * la droite quand on regarde le toit de dehors ; v monte de l'égout au faîte. Chaque rang
 * recouvre le précédent et le laisse dans son ombre : c'est elle qu'on lit de loin.
 */
export function chaumer(a: Atelier, R: Alea, lattis: (u: number, v: number) => V3, o: Couverture = {}): void {
  const { m } = a
  // la paille descend plus bas que le lattis : sous l'égout, on file droit dans la pente (une puissance y serait sans valeur)
  const S = (u: number, v: number): V3 => {
    if (v >= 0) return lattis(u, v)
    const [p, q] = [lattis(u, 0), lattis(u, 0.03)]
    return plus(p, sub(q, p), v / 0.03)
  }
  const ep = o.ep ?? 0.2
  const t = o.t ?? PAILLE
  const DENTS = o.dents ?? 8
  const g = R() * 60
  const N = (u: number, v: number): V3 => {
    const e = 0.012
    const n = cross(sub(S(u + e, v), S(u - e, v)), sub(S(u, v + e), S(u, v - e)))
    return long(n) > 1e-9 ? norm(n) : [0, 1, 0]
  }
  const P = (u: number, v: number, e: number): V3 => plus(S(u, v), N(u, v), e)
  const larg = (v: number) => {
    let l = 0
    for (let i = 0; i < 8; i++) l += long(sub(S((i + 1) / 8, v), S(i / 8, v)))
    return l
  }
  const [L0, LV] = [larg(0), long(sub(S(0.5, 1), S(0.5, 0)))]
  const age = (u: number, v: number): Teinte => {
    const [x, y] = [u * L0, v * LV]
    const c = meler(t, VIEILLE, 0.75 * doux(-0.25, 0.45, flou(x * 0.8, y * 0.9, g) + 0.25 * flou(x * 3, y * 2.4, g)))
    return meler(c, MOUSSE, (o.mousse ?? 0.25) * 1.15 * doux(0.2, 0.55, flou(x * 1.25 + 6, y * 0.8, g + 4) + 0.35 * (0.4 - v)))
  }
  const [nu, nv] = [Math.max(o.ferme ? 12 : 3, Math.round(L0 / 0.4)), Math.max(2, Math.round(LV / 0.45))]
  const grille = (e: number, c: (u: number, v: number) => Teinte, envers: boolean) => {
    const b = m.n
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [u, v] = [i / nu, j / nv]
      const n = N(u, v)
      m.sommet(plus(S(u, v), n, e), envers ? [-n[0], -n[1], -n[2]] : n, c(u, v), u * L0, v * LV, MAT.CHAUME)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = b + j * (nu + 1) + i
      if (envers) m.idx.push(k, k + nu + 2, k + 1, k, k + nu + 1, k + nu + 2)
      else m.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
    }
  }
  grille(ep, (u, v) => nuancer(age(u, v), 0.62), false)
  if (!o.jupe) grille(0, () => [96, 74, 48], true)
  /** une tranche : la paille coupée net, claire au milieu, noire en dessous */
  const tranche = (p: (k: number) => [V3, V3], n: (k: number) => V3, nb: number, l: number, rive = false) => {
    const b = m.n
    for (let k = 0; k <= nb; k++) {
      const [bas, top] = p(k / nb)
      const e = (R() - 0.5) * (rive ? 0.014 : 0.05) // une rive trop bosselée passerait pour un bambou
      const q = n(k / nb)
      for (const [w, c] of [[0, 0.5], [0.5, 0.92], [1, 1.04]]) m.sommet([0, 1, 2].map((i) => bas[i] + (top[i] - bas[i]) * w + q[i] * (e + 0.03 * sin(w * PI))) as unknown as V3, q, nuancer(meler(t, VIEILLE, rive ? 0.75 : 0.4), c * (rive ? 0.84 + R() * 0.07 : 0.88 + R() * 0.24)), rive ? w * ep : (k / nb) * l, rive ? (k / nb) * l : w * ep, MAT.CHAUME)
    }
    for (let k = 0; k < nb; k++) for (let w = 0; w < 2; w++) {
      const i = b + k * 3 + w
      m.idx.push(i, i + 3, i + 4, i, i + 4, i + 1)
    }
  }
  const pente = (u: number, v: number): V3 => norm(sub(S(u, v - 0.02), S(u, v + 0.02)))
  if (!o.jupe) tranche((k) => [S(k, 0), P(k, 0, ep + 0.02)], (k) => pente(k, 0.02), Math.round(L0 / 0.16), L0)
  if (o.libre) tranche((k) => [S(1 - k, 1), P(1 - k, 1, ep + 0.02)], (k) => { const d = pente(1 - k, 0.98); return [-d[0], -d[1], -d[2]] }, Math.round(L0 / 0.16), L0)
  if (!o.ferme) for (const s of [0, 1]) {
    const cote = (k: number): V3 => { const d = norm(sub(S(1, k), S(0, k))); return s ? d : [-d[0], -d[1], -d[2]] }
    tranche((k) => [S(s, s ? k : 1 - k), P(s, s ? k : 1 - k, ep + 0.02)], (k) => cote(s ? k : 1 - k), Math.round(LV / 0.2), LV, true)
  }
  // les bottes, de l'égout au faîte
  const rang = o.rang ?? 0.21
  const rangs = Math.max(2, Math.round(LV / rang))
  for (let j = 0; j < rangs; j++) {
    const v0 = j / rangs
    const nb = Math.max(3, Math.round(larg(Math.min(0.97, v0 + 0.5 / rangs)) / (o.botte ?? 0.155)))
    const dec = R()
    for (let i = 0; i < nb; i++) {
      const u = (i + dec * 0.9 + (R() - 0.5) * 0.5 + (o.ferme ? 0 : 0.05)) / nb
      const w = (0.62 + R() * 0.3) / nb
      const onde = 0.3 * flou(u * L0 * 1.6, j * 2, g)
      const vb = v0 + (onde + (R() - 0.5) * 0.4 - (j ? 0.1 : 0.35)) / rangs
      const vh = Math.min(1, v0 + (1.25 + R() * 0.3) / rangs)
      if (vh - vb < 0.02) continue
      const [c0, k] = [age(u + (R() - 0.5) * (1.1 / L0), v0 + (R() - 0.5) * (0.9 / LV)), 0.93 + R() * 0.14]
      const c = R() < 0.06 ? meler(c0, [222, 188, 122], 0.55) : c0 // une botte neuve parmi les vieilles
      const [lev, biais, roule] = [0.034 + R() * 0.03, ((R() - 0.5) * 0.24) / rangs, (R() - 0.5) * 0.3]
      const n = N(u, Math.max(0.01, vb)) // une seule normale par botte : la mesurer à chaque brin doublait le temps de pose
      const dv = pente(u, Math.max(0.02, Math.min(0.98, v0)))
      const e = norm(cross(n, dv))
      const nn = (q: number): V3 => norm([0, 1, 2].map((x) => n[x] + dv[x] * q + e[x] * roule) as unknown as V3)
      const b = m.n
      const lim = (q: number) => (o.ferme ? q : Math.max(-0.012, Math.min(1.012, q)))
      const deb = R() * 3
      // le bout de la botte n'est pas coupé droit : une frange de mèches fines, sans quoi le
      // toit se lit comme des écailles ou des feuilles mortes
      for (let q = 0; q <= DENTS; q++) {
        const s = (q / DENTS) * 2 - 1
        m.sommet(plus(S(lim(u + (s + (R() - 0.5) * 0.12) * w * 1.04), vb + s * biais + ((q % 2 ? 0.17 : -0.05) + (R() - 0.5) * 0.2) / rangs), n, ep + lev * (q % 2 ? 1.1 : 0.85)), nn(0.5), nuancer(c, k * (1.02 + R() * 0.16)), deb + s * w * L0, vb * LV, MAT.CHAUME)
      }
      for (const [q, v, e1, tt, nq] of [[1, vb + (vh - vb) * 0.5, ep + lev * 0.9 + 0.012, 0.94, 0.1], [2, vh, ep - 0.012, 0.56, -0.1]])
        for (const s of [-1, 1]) m.sommet(plus(S(lim(u + s * w * (q === 2 ? 0.8 : 1)), v), n, e1), nn(nq), nuancer(c, k * tt), deb + s * w * L0, v * LV, MAT.CHAUME)
      const h = b + DENTS + 1
      for (let q = 0; q < DENTS; q++) m.idx.push(b + q, b + q + 1, h + (q < DENTS / 2 ? 0 : 1))
      m.idx.push(b + DENTS / 2, h + 1, h, h, h + 1, h + 3, h, h + 3, h + 2)
    }
  }
  // ce qui dépasse : à l'égout, aux rives, et quelques brins relevés par le vent
  const brinBas = (u: number, v: number, l: number, e: number) => {
    const d = pente(u, 0.03 + v * 0.94)
    fetu(m, P(u, v, e), norm([d[0] + (R() - 0.5) * 0.5, d[1] - R() * 0.25 + (v > 0.1 ? 0.3 : 0), d[2] + (R() - 0.5) * 0.5]), l, 0.006 + R() * 0.006, nuancer(t, 0.75 + R() * 0.45))
  }
  if (!o.jupe) for (let i = 0; i < L0 * 15; i++) brinBas(R(), -0.01, 0.08 + R() * 0.17, ep * R())
  for (let i = 0; i < L0 * LV * 5; i++) brinBas(R(), 0.05 + R() * 0.9, 0.09 + R() * 0.13, ep + 0.045)
  for (const v of o.perches ?? []) {
    const p: number[][] = []
    const nb = Math.max(3, Math.round(larg(v) / 0.45))
    const [e0, e1] = [o.ferme ? 0 : -0.03 - R() * 0.03, o.ferme ? 1 : 1.03 + R() * 0.03]
    for (let i = 0; i <= nb; i++) p.push([...P(e0 + (e1 - e0) * (i / nb), v + (o.ferme ? 0.012 : 0.03) * flou(i * 1.3, v * 9, g), ep + 0.062), 0.024])
    fil(m, p, o.ferme ? MAT.CHAUME : MAT.BOIS, o.ferme ? CORDE : (k) => nuancer(meler(C.bois, GRIS, 0.5), 0.9 + 0.2 * flou(k * 2, v * 7, g)), 5, { bouts: !o.ferme })
    if (!o.ferme) for (let i = 1; i < nb; i += 2) {
      const q = p[i]
      const d = norm(sub(p[i + 1] as unknown as V3, p[i - 1] as unknown as V3))
      brelage(m, [q[0], q[1], q[2]], d, 0.034, 3, 0.022)
    }
  }
}

/** le bourrelet du faîte : une longue botte roulée, serrée de liens, et les croisillons qui la tiennent */
export function faitage(a: Atelier, R: Alea, p: V3, q: V3, r = 0.13, o: { bois?: number; t?: Teinte; pente?: number } = {}): void {
  const { m } = a
  const d = sub(q, p)
  const L = long(d)
  const n = norm(d)
  const c = norm(cross([0, 1, 0], n))
  const nb = Math.max(3, Math.round(L / 0.17))
  const t = o.t ?? PAILLE
  const g = R() * 30
  const l: number[][] = []
  for (let i = 0; i <= nb; i++) {
    const u = i / nb
    l.push([p[0] + d[0] * u, p[1] + d[1] * u + 0.025 * flou(i * 1.1, 3, g), p[2] + d[2] * u, r * (i % 3 === 1 ? 0.84 : 1.04) * (0.94 + R() * 0.12)])
  }
  fil(m, l, MAT.CHAUME, (k, s) => nuancer(meler(t, VIEILLE, 0.3 + 0.3 * flou(k * 0.7, s, g)), 0.84 + R() * 0.3), 9, { rug: (k, s) => 0.1 * flou(k * 1.7, s * 2.3, g), bouts: true })
  for (let i = 1; i <= nb; i += 3) brelage(m, [l[i][0], l[i][1], l[i][2]], n, r * 0.9, 2, 0.03)
  for (let i = 0; i < L * 9; i++) {
    const u = R()
    const s = R() < 0.5 ? -1 : 1
    fetu(m, [p[0] + d[0] * u, p[1] + d[1] * u + r * 0.7, p[2] + d[2] * u], norm([c[0] * s + (R() - 0.5) * 0.7, 0.5 + R() * 0.7, c[2] * s + (R() - 0.5) * 0.7]), 0.12 + R() * 0.14, 0.007, nuancer(t, 0.8 + R() * 0.4))
  }
  // les cavaliers : deux branches croisées par-dessus, dont les têtes dépassent dans le ciel
  const k = o.bois ?? Math.round(L / 0.75)
  const pe = o.pente ?? 0.9
  for (let i = 0; i < k; i++) {
    const u = (i + 0.5) / k + (R() - 0.5) * 0.08
    const o0: V3 = [p[0] + d[0] * u, p[1] + d[1] * u + r * 0.9, p[2] + d[2] * u]
    for (const s of [-1, 1]) {
      const h = 0.13 + R() * 0.12
      tors(m, R, [o0[0] + c[0] * s * 0.62 + n[0] * s * 0.03, o0[1] - 0.62 * pe, o0[2] + c[2] * s * 0.62 + n[2] * s * 0.03], [o0[0] - c[0] * s * h + n[0] * s * 0.03, o0[1] + h * 1.25, o0[2] - c[2] * s * h + n[2] * s * 0.03], 0.03, { r2: 0.021, seg: 5, ecorce: 0.6 })
    }
    brelage(m, plus(o0, [0, 1, 0], 0.02), n, 0.045, 3, 0.024)
  }
}

// ── les ouvertures ───────────────────────────────────────────────────────────

/**
 * Une porte qu'on habite, dans un mur tourné vers +Z : deux montants tors, un linteau
 * entaillé, un seuil creusé par les pas, et derrière, une pièce sombre où l'on devine
 * une étagère, des braises. `peau` la ferme à demi ; sinon ce sont des planches entrouvertes.
 */
export function porteHabitee(a: Atelier, R: Alea, x: number, y: number, z: number, w: number, h: number, o: { peau?: Teinte; creux?: number; feu?: boolean; ouvert?: number } = {}): void {
  const { m } = a
  a.dans(x, y, z, 0, () => {
    const p = o.creux ?? 0.7
    // la pièce : sol de terre, murs qu'on devine
    const [l, r] = [-w / 2, w / 2]
    m.quad([l - 0.1, 0.01, 0], [r + 0.1, 0.01, 0], [r + 0.1, 0.01, -p], [l - 0.1, 0.01, -p], MAT.UNI, [70, 54, 40])
    m.quad([l - 0.1, 0, -p], [r + 0.1, 0, -p], [r + 0.1, h, -p], [l - 0.1, h, -p], MAT.UNI, nuancer(OMBRE, 1.15))
    m.quad([l, 0, 0], [l - 0.1, 0, -p], [l - 0.1, h, -p], [l, h, 0], MAT.UNI, OMBRE)
    m.quad([r + 0.1, 0, -p], [r, 0, 0], [r, h, 0], [r + 0.1, h, -p], MAT.UNI, nuancer(OMBRE, 1.3))
    m.quad([l - 0.1, h, -p], [r + 0.1, h, -p], [r, h, 0], [l, h, 0], MAT.UNI, nuancer(OMBRE, 0.7))
    if (o.feu) {
      for (let i = 0; i < 7; i++) eclat(m, R, r * 0.3 + (R() - 0.5) * 0.22, 0.05, -p + 0.2 + R() * 0.1, 0.045, MAT.UNI, i % 2 ? [255, 132, 44] : [92, 48, 32])
      m.quad([r * 0.3 - 0.3, 0.02, -p + 0.012], [r * 0.3 + 0.3, 0.02, -p + 0.012], [r * 0.3 + 0.18, 0.62, -p + 0.012], [r * 0.3 - 0.18, 0.62, -p + 0.012], MAT.UNI, [112, 62, 34])
    }
    madrier(m, [l - 0.08, h * 0.62, -p + 0.09], [r + 0.08, h * 0.62, -p + 0.09], 0.16, 0.03, [84, 62, 42])
    for (let i = 0; i < 3; i++) tourner(m, l + 0.14 + (i * (w - 0.28)) / 2, h * 0.62 + 0.015, -p + 0.1, [[0.035, 0], [0.065, 0.06], [0.05, 0.12], [0.028, 0.14], [0.04, 0.17], [0, 0.165]], 7, MAT.UNI, nuancer(C.argile, 0.5 + R() * 0.2))
    // montants, linteau, seuil
    for (const s of [-1, 1]) tors(m, R, [s * (w / 2 + 0.05), -0.05, 0.03], [s * (w / 2 + 0.045), h + 0.03, 0.03], 0.075, { r2: 0.066, seg: 7, ecorce: 0.2, jeu: 0.022 })
    const bois = meler(nuancer(C.bois, 0.86), GRIS, 0.25)
    madrier(m, [l - 0.24, h + 0.085, 0.045], [r + 0.22, h + 0.07, 0.045], 0.17, 0.17, bois, { ch: 0.03 })
    // les entailles du linteau : des chevrons, et l'œil qui garde la porte
    for (let i = 0; i < 6; i++) {
      const q = l - 0.1 + (i * (w + 0.2)) / 5
      if (Math.abs(i - 2.5) > 0.6) for (const s of [-1, 1]) m.quad([q + s * 0.042 - 0.009, h + 0.03, 0.134], [q + s * 0.042 + 0.009, h + 0.03, 0.134], [q + 0.009, h + 0.125, 0.134], [q - 0.009, h + 0.125, 0.134], MAT.UNI, [66, 46, 32])
    }
    m.sphere(0, h + 0.08, 0.132, 0.045, MAT.UNI, [206, 184, 146], 9, 0.03)
    m.sphere(0, h + 0.08, 0.155, 0.02, MAT.UNI, [54, 66, 84], 7, 0.018)
    nappe(m, [[l - 0.16, 0.055, 0.3], [r + 0.16, 0.055, 0.3], [r + 0.12, 0.06, -0.08], [l - 0.12, 0.06, -0.08]], 8, 2, MAT.ROCHE, (u) => nuancer(C.pierreClaire, 0.8 + 0.24 * doux(0.5, 0.1, Math.abs(u - 0.5))), { relief: (u, v) => -0.032 * doux(0.42, 0.05, Math.abs(u - 0.5)) + 0.01 * flou(u * 8, v * 5, 3) })
    m.quad([l - 0.16, -0.05, 0.3], [r + 0.16, -0.05, 0.3], [r + 0.16, 0.055, 0.3], [l - 0.16, 0.055, 0.3], MAT.ROCHE, nuancer(C.pierre, 0.85))
    if (o.peau) {
      // la peau pend d'une perche et s'écarte d'un côté, là où passe la main
      const peau = o.peau
      const x1 = r - w * 0.36
      nappe(m, [[l + 0.0, 0.1, 0.02], [x1, 0.16, 0.05], [r - w * 0.18, h - 0.04, 0.03], [l, h - 0.02, 0.03]], 8, 7, MAT.TISSU, (u, v) => nuancer(meler(peau, [92, 64, 42], 0.6 * doux(0.5, 0.95, Math.abs(u - 0.5) * 2 + 0.3 * flou(u * 6, v * 5, 2))), 0.86 + 0.22 * sin(u * 17 + v * 2) ** 2), { relief: (u, v) => 0.045 * sin(u * 15 + v) * (1 - v * 0.7) + 0.02 * flou(u * 5, v * 4, 8) })
    } else {
      // le vantail : quatre planches fendues au coin, deux barres, un gond de cuir
      const ang = o.ouvert ?? 0.55
      a.dans(l + 0.04, 0, 0.02, ang, () => {
        const nb = 4
        for (let i = 0; i < nb; i++) {
          const e = (w - 0.1) / nb
          const c = meler(nuancer(C.boisClair, 0.66 + R() * 0.34), GRIS, 0.35)
          const [b, q] = [0.07 + R() * 0.03, h - 0.05 - R() * 0.05]
          for (const s of [1, -1]) {
            const f: [V3, V3, V3, V3] = [[i * e + 0.006, b, s * 0.022], [(i + 1) * e - 0.006, b + (R() - 0.5) * 0.03, s * 0.022], [(i + 1) * e - 0.006, q, s * 0.022], [i * e + 0.006, q + (R() - 0.5) * 0.03, s * 0.022]]
            if (s > 0) m.quad(f[0], f[1], f[2], f[3], MAT.BOIS, c, i * 0.2)
            else m.quad(f[1], f[0], f[3], f[2], MAT.BOIS, nuancer(c, 0.8), i * 0.2)
          }
        }
        m.quad([w - 0.1, 0.08, 0.022], [w - 0.1, 0.08, -0.022], [w - 0.1, h - 0.06, -0.022], [w - 0.1, h - 0.06, 0.022], MAT.BOIS, FRAIS)
        for (const v of [0.24, 0.76]) for (const s of [1, -1]) madrier(m, [0.02, h * v, s * 0.036], [w - 0.13, h * (v + 0.015), s * 0.036], 0.03, 0.09, nuancer(C.bois, 0.82))
        for (const v of [0.24, 0.76]) m.quad([-0.05, h * v - 0.035, 0.056], [0.12, h * v - 0.035, 0.056], [0.12, h * v + 0.045, 0.056], [-0.05, h * v + 0.045, 0.056], MAT.TISSU, [112, 74, 46])
      })
    }
  })
}
/** un jour sous l'égout, et son volet qu'un bâton tient levé */
export function lucarne(a: Atelier, R: Alea, x: number, y: number, z: number, w: number, h: number, leve = 0.75): void {
  const { m } = a
  a.dans(x, y, z, 0, () => {
    m.quad([-w / 2 - 0.04, -0.03, -0.09], [w / 2 + 0.04, -0.03, -0.09], [w / 2 + 0.04, h + 0.03, -0.09], [-w / 2 - 0.04, h + 0.03, -0.09], MAT.UNI, OMBRE)
    for (const s of [-1, 1]) tors(m, R, [s * (w / 2 + 0.02), -0.06, 0.005], [s * (w / 2 + 0.02), h + 0.06, 0.005], 0.04, { seg: 6, jeu: 0.01, ecorce: 0.2 })
    for (const v of [-0.04, h + 0.05]) madrier(m, [-w / 2 - 0.13, v, 0.02], [w / 2 + 0.13, v + (R() - 0.5) * 0.03, 0.02], 0.12, 0.075, meler(C.bois, GRIS, 0.3), { ch: 0.02 })
    // deux barreaux de branche
    for (const s of [-0.17, 0.17]) fil(m, [[s * w, -0.02, -0.03, 0.014], [s * w + 0.01, h / 2, -0.03, 0.016], [s * w, h + 0.02, -0.03, 0.013]], MAT.BOIS, ECORCE, 5)
    const [c, s] = [cos(leve), sin(leve)]
    const q = (u: number, v: number, e: number): V3 => [u, h + 0.05 - v * c - e * s, 0.08 + v * s - e * c]
    for (let i = 0; i < 3; i++) {
      const [u0, u1] = [-w / 2 + (i * w) / 3 + 0.004, -w / 2 + ((i + 1) * w) / 3 - 0.004]
      const k = h * (0.98 + R() * 0.08)
      const t = meler(nuancer(C.boisClair, 0.7 + R() * 0.35), GRIS, 0.35)
      m.quad(q(u0, k, 0), q(u1, k, 0), q(u1, 0, 0), q(u0, 0, 0), MAT.BOIS, t)
      m.quad(q(u1, k, 0.03), q(u0, k, 0.03), q(u0, 0, 0.03), q(u1, 0, 0.03), MAT.BOIS, nuancer(t, 0.7))
      m.quad(q(u0, k, 0.03), q(u1, k, 0.03), q(u1, k, 0), q(u0, k, 0), MAT.BOIS, nuancer(t, 1.15))
    }
    madrier(m, q(-w / 2 + 0.02, h * 0.72, -0.02), q(w / 2 - 0.02, h * 0.72, -0.02), 0.06, 0.03, nuancer(C.bois, 0.8))
    fil(m, [[0.02, -0.01, 0.03, 0.012], [...q(0.04, h * 0.8, 0.03), 0.01]], MAT.BOIS, OSIER, 5)
  })
}

/** le lanterneau : à cheval sur le faîte, un petit toit relevé par où la fumée s'en va ; `y` est le dessus du faîte, qui court en X */
export function lanterneau(a: Atelier, R: Alea, x: number, y: number, z: number, l: number, p = 0.42): void {
  const { m } = a
  a.dans(x, y, z, 0, () => {
    const b = 0.42 // l'écart des poteaux
    m.boite(0, -0.5, 0, l - 0.04, 0.86, b * 1.7, MAT.UNI, OMBRE)
    for (const u of [-l / 2, 0, l / 2]) for (const v of [-b, b]) madrier(m, [u, -0.72, v], [u, 0.38, v * 0.94], 0.085, 0.085, nuancer(C.bois, 0.75 + R() * 0.2))
    for (const v of [-1, 1]) {
      // les lames qui laissent sortir la fumée et pas entrer la pluie
      for (let i = 0; i < 3; i++) {
        const q = -0.2 + i * 0.17
        madrier(m, [-l / 2 - 0.03, q, v * (b + 0.02)], [l / 2 + 0.03, q + (R() - 0.5) * 0.02, v * (b + 0.02)], 0.03, 0.1, nuancer(meler(C.bois, SUIE, 0.35), 0.8 + R() * 0.3), { haut: norm([0, 0.8, -v * 0.6]) })
      }
      madrier(m, [-l / 2 - 0.16, 0.36, v * b * 0.94], [l / 2 + 0.16, 0.36, v * b * 0.94], 0.09, 0.09, C.bois)
    }
    for (const u of [-1, 1]) {
      const q = u * (l / 2 + 0.01)
      const c = nuancer(meler(C.boisClair, SUIE, 0.3), 0.8)
      const [e, f] = [[q, 0.38, b * 0.94], [q, 0.38, -b * 0.94]] as V3[]
      const [i, j] = [[q, 0.38 + p * 0.86, 0.02], [q, 0.38 + p * 0.86, -0.02]] as V3[]
      if (u > 0) m.quad(e, f, j, i, MAT.BOIS, c)
      else m.quad(f, e, i, j, MAT.BOIS, c)
    }
    const K = l / 2 + 0.3
    for (const v of [-1, 1]) chaumer(a, R, (u, k) => [v * (-K + 2 * K * u), 0.24 + (p + 0.16) * k + 0.03 * sin(u * PI) * (1 - k), v * 0.82 * (1 - k)], { ep: 0.11, rang: 0.17, botte: 0.14, mousse: 0.5 })
    faitage(a, R, [-K, 0.42 + p + 0.07, 0], [K, 0.42 + p + 0.07, 0], 0.1, { bois: 2, pente: 0.7 })
  })
}

/** les planches de rive d'un pignon, croisées et liées au faîte ; `x` est leur plan, `p` la pente du toit */
export function rives(m: Maillage, R: Alea, x: number, y: number, b: number, p: number, t: Teinte = C.bois): void {
  // `b` : demi-portée jusqu'à l'égout, `y` : hauteur du faîte
  const d = Math.sign(x)
  for (const s of [-1, 1]) {
    const e = x + d * (s > 0 ? 0 : 0.045)
    const k = nuancer(t, 0.86 + R() * 0.22)
    madrier(m, [e, y - b * p, s * b], [e, y + 0.02, 0], 0.05, 0.2, k, { ch: 0.012 })
    const c = Math.hypot(1, p)
    const [u, v] = [1 / c, p / c]
    // au-delà du faîte, le bout qu'on n'a pas recoupé : le lien s'y prend
    madrier(m, [e, y + 0.02 - v * 0.02, s * u * 0.02], [e, y + 0.02 + v * 0.36, -s * u * 0.36], 0.05, 0.15, nuancer(k, 0.94), { ch: 0.02 })
    for (const q of [0.14, 0.86]) bout(m, [e + d * 0.026, y - b * p * q, s * b * q], [d, 0, 0], 0.022)
  }
  brelage(m, [x + d * 0.03, y - 0.02, 0], [d, 0, 0], 0.13, 4, 0.024)
}

// ── ce qui vit contre les murs ───────────────────────────────────────────────

/** une peau tendue sur son cadre, appuyé en arrière : elle sèche, lacée tout autour */
export function peauTendue(a: Atelier, R: Alea, x: number, y: number, z: number, lac: number, k = 1, t: Teinte = [142, 106, 74]): void {
  const { m } = a
  a.dans(x, y, z, lac, () => {
    const [w, h, pe] = [0.62 * k, 1.5 * k, 0.24]
    const q = (u: number, v: number, e = 0): V3 => [u, v * h, -v * h * pe + e]
    for (const s of [-1, 1]) tors(m, R, q(s * w * 1.06, -0.03), q(s * w * 0.98, 1.09), 0.036 * k, { r2: 0.027 * k, seg: 6 })
    for (const v of [0.12, 0.97]) tors(m, R, q(-w * 1.2, v, 0.04), q(w * 1.2, v + (R() - 0.5) * 0.03, 0.04), 0.029 * k, { seg: 6 })
    tors(m, R, q(0.05, 0.9, -0.05), [0.08, -0.03, -h * pe - 0.5 * k], 0.026 * k, { seg: 5 })
    // la bête, écartée : le cou, les pattes de devant, les flancs, les cuisses, la naissance de la queue
    const g = R() * 9
    const C0: [number, number][] = [[0.13, 1.0], [0.21, 0.9], [0.44, 0.93], [0.74, 1.0], [0.8, 0.88], [0.56, 0.74], [0.54, 0.55], [0.58, 0.38], [0.8, 0.2], [0.76, 0.07], [0.52, 0.1], [0.28, 0.14], [0.1, 0.03]]
    const L = 26
    const bord = (i: number): readonly [number, number] => {
      const k = i % L
      const [s, j] = k < 13 ? [1, k] : [-1, 25 - k]
      const [u, v] = C0[j]
      return [s * (u + 0.035 * flou(j * 1.7, s, g)) * w * 0.98, 0.15 + v * 0.79 + 0.012 * flou(j * 2.3, s * 2, g + 3)]
    }
    for (const s of [1, -1]) {
      const c = m.sommet(q(0, 0.56, 0.02 * s + 0.03), norm([0, 0.22, s]), nuancer(meler(t, [178, 144, 106], 0.6), 1.05), 0, 0, MAT.UNI)
      for (const [f, tt] of [[0.5, 1], [0.86, 0.9], [1, 0.58]]) for (let i = 0; i <= L; i++) {
        const [u, v] = bord(i)
        // sèche, elle gondole un peu entre deux lacets
        const e = (f > 0.9 ? 0.016 : 0.006) * (i % 2 ? 1 : -1)
        m.sommet(q(u * f, 0.56 + (v - 0.56) * f, 0.03 + 0.016 * s * (1 - f) + e), norm([u * 0.12 + e * 3, 0.22 + (v - 0.5) * 0.1, s]), nuancer(meler(meler(t, [178, 144, 106], 0.6 * (1 - f)), [88, 56, 36], 0.75 * doux(0.0, 0.45, flou(u * f * 4, v * 5, g))), tt), u, v * h, MAT.UNI)
      }
      for (let i = 0; i < L; i++) {
        // le contour tourne dans le sens des aiguilles : la face se ferme à rebours
        const o = (p: number, r: number, f: number) => (s < 0 ? m.idx.push(p, r, f) : m.idx.push(p, f, r))
        o(c, c + 1 + i, c + 2 + i)
        for (let r = 0; r < 2; r++) {
          const b = c + 1 + r * (L + 1) + i
          o(b, b + L + 1, b + L + 2)
          o(b, b + L + 2, b + 1)
        }
      }
    }
    a.fin((b) => {
      for (let i = 0; i < L; i += 2) {
        const [u, v] = bord(i)
        const lateral = Math.abs(u) > w * 0.5
        const p: V3 = lateral ? q(Math.sign(u) * w * 1.03, v, 0.02) : q(u * 1.1, v > 0.5 ? 0.97 : 0.12, 0.05)
        b.m.poutre(q(u * 0.97, v, 0.035), p, 0.006, MAT.CHAUME, CORDE, 3)
      }
    })
  })
}
/** un fagot lié de deux harts */
export function fagot(m: Maillage, R: Alea, x: number, y: number, z: number, l: number, r: number, lac: number, debout = 0): void {
  m.dans(x, y, z, lac, () => {
    const [c, s] = [cos(debout), sin(debout)]
    const P = (u: number, v: number, w: number): V3 => [u * c - v * s, u * s + v * c + (debout ? 0 : r), w]
    for (let i = 0; i < 17; i++) {
      const [b, d] = [i * 2.4, r * Math.sqrt((i + 0.4) / 17) * 0.92]
      const [v, w] = [sin(b) * d, cos(b) * d]
      const [e0, e1] = [(R() - 0.3) * 0.16, (R() - 0.3) * 0.2]
      const t = R() < 0.35 ? nuancer(OSIER, 0.8 + R() * 0.4) : nuancer(ECORCE, 0.8 + R() * 0.5)
      fil(m, [[...P(debout ? -e0 * 0.2 : -l / 2 - e0, v * 1.25, w * 1.25), 0.016 + R() * 0.007], [...P(debout ? l * 0.42 : 0, v * 0.86, w * 0.86), 0.017], [...P((debout ? l : l / 2) + e1, v * 1.5 + (R() - 0.5) * 0.07, w * 1.5 + (R() - 0.5) * 0.07), 0.009]], MAT.BOIS, t, 4, { bouts: true })
    }
    for (const u of debout ? [0.3, 0.56] : [-0.2, 0.2]) brelage(m, P(u * l, 0, 0), [c, s, 0], r * 0.98, 2, 0.026)
  })
}
/** une gerbe de paille couchée ou un ballot de roseaux, liés court */
export function botte(m: Maillage, R: Alea, x: number, y: number, z: number, l: number, r: number, lac: number, t: Teinte = PAILLE): void {
  m.dans(x, y + r * 0.92, z, lac, () => {
    const g = R() * 20
    fil(m, [[-l / 2, 0, 0, r * 1.12], [-l * 0.38, 0, 0, r * 1.02], [-l * 0.2, 0, 0, r * 0.82], [0, 0, 0, r * 0.98], [l * 0.2, 0, 0, r * 0.82], [l * 0.38, 0, 0, r * 1.02], [l / 2, 0, 0, r * 1.14]], MAT.CHAUME, (k, s) => nuancer(meler(t, VIEILLE, 0.35 + 0.35 * flou(k, s * 1.3, g)), 0.82 + R() * 0.34), 10, { rug: (k, s) => 0.09 * flou(k * 2, s * 1.9, g), bouts: true })
    for (const s of [-1, 1]) {
      brelage(m, [s * l * 0.2, 0, 0], [1, 0, 0], r * 0.84, 2, 0.028)
      for (let i = 0; i < 16; i++) {
        const [b, d] = [R() * TAU, r * (0.3 + R() * 0.8)]
        fetu(m, [s * l * 0.48, sin(b) * d, cos(b) * d], norm([s, (R() - 0.4) * 0.6, (R() - 0.5) * 0.6]), 0.05 + R() * 0.12, 0.006, nuancer(t, 0.8 + R() * 0.45))
      }
    }
  })
}
/** le bois de chauffe, rangé entre deux piquets, sous sa peau d'écorce */
export function bucher(a: Atelier, R: Alea, x: number, y: number, z: number, l: number, rangs: number, lac: number, p = 0.46): void {
  const { m } = a
  a.dans(x, y, z, lac, () => {
    const nb = Math.round(l / 0.17)
    for (let r = 0; r < rangs; r++) for (let i = 0; i < nb - (r === rangs - 1 ? 2 : 0); i++) quartier(m, R, -l / 2 + 0.09 + (i + (r % 2) * 0.4 + (R() - 0.5) * 0.2) * (l / nb), 0.06 + r * 0.128, (R() - 0.5) * 0.07, p * (0.92 + R() * 0.2), 0.098, PI / 2)
    for (const s of [-1, 1]) tors(m, R, [s * (l / 2 + 0.05), -0.05, 0.05], [s * (l / 2 + 0.09), rangs * 0.128 + 0.2, 0.04], 0.035, { seg: 6, ecorce: 0.7 })
  })
}
/** un tronc fendu sur deux billots : on s'y assoit pour souffler */
export function banc(a: Atelier, R: Alea, x: number, y: number, z: number, l: number, lac: number): void {
  const { m } = a
  a.dans(x, y, z, lac, () => {
    for (const s of [-1, 1]) m.tour(s * l * 0.33, -0.03, 0, [[0.115, 0], [0.1, 0.12], [0.108, 0.27]], 9, MAT.BOIS, nuancer(ECORCE, 0.9 + R() * 0.25))
    const g = R() * 9
    const [r, N] = [0.145, 7]
    const b = m.n
    for (let k = 0; k <= 4; k++) for (let i = 0; i <= N; i++) {
      const w = PI + (i / N) * PI
      const q = r * (1 + 0.07 * flou(k * 1.7, i, g))
      m.sommet([-l / 2 + (k / 4) * l, 0.42 + sin(w) * q * 0.85, -cos(w) * q], [0, sin(w), -cos(w)], nuancer(ECORCE, 0.85 + 0.25 * Math.abs(flou(i, k, g))), i * 0.06, (k / 4) * l, MAT.BOIS)
    }
    for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
      const j = b + k * (N + 1) + i
      m.idx.push(j, j + N + 2, j + N + 1, j, j + 1, j + N + 2)
    }
    nappe(m, [[-l / 2, 0.42, r], [l / 2, 0.42, r], [l / 2, 0.42, -r], [-l / 2, 0.42, -r]], 6, 2, MAT.BOIS, (u) => meler(nuancer(FRAIS, 0.84), [148, 112, 74], doux(0.5, 0.1, Math.abs(u - 0.5))), { relief: (u, v) => 0.008 * flou(u * 9, v * 4, g) - 0.012 * doux(0.4, 0, Math.abs(u - 0.5)) })
    for (const s of [-1, 1]) {
      const i = m.sommet([(s * l) / 2, 0.41, 0], [s, 0, 0], FRAIS, 0, 0, MAT.BOIS)
      for (let k = 0; k <= N; k++) m.sommet([(s * l) / 2, 0.42 + sin(PI + (k / N) * PI) * r * 0.85, -cos(PI + (k / N) * PI) * r], [s, 0, 0], nuancer(AUBIER, 0.92), k * 0.04, 0.1, MAT.BOIS)
      for (let k = 0; k < N; k++) s > 0 ? m.idx.push(i, i + 1 + k, i + 2 + k) : m.idx.push(i, i + 2 + k, i + 1 + k)
    }
  })
}
/** le petit autel du seuil : trois pierres, une figurine d'argile, une coupe de grain, un brin de laurier */
export function autel(a: Atelier, R: Alea, x: number, y: number, z: number, lac: number): void {
  const { m } = a
  a.dans(x, y, z, lac, () => {
    for (let i = 0; i < 6; i++) eclat(m, R, cos(i * 1.05) * 0.2, 0.07, sin(i * 1.05) * 0.13, 0.15, MAT.ROCHE, nuancer(C.pierre, 0.8 + R() * 0.35), 0.16, 0.75)
    eclat(m, R, 0, 0.22, 0, 0.27, MAT.ROCHE, nuancer(C.pierreClaire, 0.98), 0.12, 0.9)
    m.galbe(-0.05, 0.33, -0.04, [[0.055, 0], [0.04, 0.06], [0.034, 0.12], [0.058, 0.17], [0.024, 0.21], [0.034, 0.25], [0, 0.285]], 9, MAT.ENDUIT, nuancer(C.argile, 1.02), 0.75, 2)
    for (const s of [-1, 1]) fil(m, [[-0.05 + s * 0.05, 0.5, -0.04, 0.014], [-0.05 + s * 0.1, 0.55, -0.03, 0.013], [-0.05 + s * 0.09, 0.62, -0.03, 0.01]], MAT.ENDUIT, C.argile, 5)
    tourner(m, 0.12, 0.32, 0.05, [[0.03, 0], [0.07, 0.03], [0.075, 0.045], [0.06, 0.04], [0, 0.03]], 10, MAT.UNI, [176, 100, 66])
    m.sphere(0.12, 0.35, 0.05, 0.05, MAT.UNI, [206, 164, 88], 7, 0.02)
    m.quad([-0.17, 0.325, 0.08], [-0.02, 0.325, 0.13], [-0.03, 0.33, 0.155], [-0.18, 0.33, 0.1], MAT.UNI, [86, 104, 52])
  })
}
/** un poteau de travers, trois pots pendus par le col : ils y égouttent */
export function porteJarres(a: Atelier, R: Alea, x: number, y: number, z: number, lac: number, h = 1.35): void {
  const { m } = a
  a.dans(x, y, z, lac, () => {
    tors(m, R, [0, -0.1, 0], [0.03, h, 0], 0.045, { seg: 6 })
    for (let i = 0; i < 4; i++) {
      const [b, v] = [i * 2.1 + R(), h * (0.62 + i * 0.12)]
      const p: V3 = [cos(b) * 0.2, v + 0.1, sin(b) * 0.2]
      fil(m, [[0, v, 0, 0.018], [...p, 0.011]], MAT.BOIS, ECORCE, 5)
      if (i < 3) tourner(m, p[0], v - 0.13, p[2], [[0, 0.24], [0.055, 0.22], [0.085, 0.13], [0.06, 0.04], [0.038, 0.02], [0.052, 0]], 9, MAT.ENDUIT, nuancer(C.argile, 0.84 + R() * 0.3))
    }
  })
}
