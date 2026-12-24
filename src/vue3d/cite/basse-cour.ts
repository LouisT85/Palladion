/*
 * ═════════════════════════════ LA BASSE-COUR ═════════════════════════════
 *
 * Ce qui distingue une ferme d'un décor de ferme : la paille qui traîne, le
 * crépi qui lâche, l'auge verdie, l'échelle qu'on a laissée contre l'arbre.
 * Les gros œuvres restent dans rivage.ts ; ici, tout ce qui les habite.
 *
 * Comme dans traces.ts, chaque pièce a sa propre suite de hasard : la maison,
 * la clôture et le puits ne bougent pas quand on ajoute une botte de foin.
 */

import { alea } from '../../components/map/alea'
import { C, MAT, type Maillage, type Teinte } from '../maillage'
import { norm, type V3 } from '../maths'
import { dresser, houppier, tronc, type Essence, type Saison3D } from '../plantes'
import { meler, nuancer, P, PI, cos, sin, type Atelier } from './commun'
import { rameau } from '../vergers'
import { appentis } from './metiers'
import { affiner, AUBIER, bribes, brelage, cheville, CORDE, cuve, doux, echeveau, eclat, fil, flou, glene, madrier, nappe, patine, rayon, talus, tourner, type Alea, type Assise } from './traces'

const TAU = 2 * PI
const EST = PI / 2
const PAILLE: Teinte = [199, 159, 85]
const FOIN: Teinte[] = [[208, 170, 96], [188, 148, 76], [222, 188, 116], [170, 136, 74]]
const OSIER: Teinte = [141, 109, 69]
const HUMUS: Teinte = [104, 78, 54]
const CHAUX: Teinte = [226, 214, 186]

/** prête une suite de hasard à ce qui ne connaît que `m.rnd`, puis rend la sienne au bâtiment */
function avec(m: Maillage, R: Alea, f: () => void): void {
  const o = m as { rnd: Alea }
  const r = o.rnd
  o.rnd = R
  f()
  o.rnd = r
}

/** une tige, un fil, une rame : deux facettes croisées. Six fois moins qu'un tube, et personne n'y verra la différence à cette grosseur */
export function brin(m: Maillage, a: V3, b: V3, r: number, t: Teinte, r2 = r, mat: number = MAT.UNI, croix = true): void {
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  const u = norm(Math.abs(d[1]) > 0.9 ? [0.6, 0, 0.8] : [-d[2], 0, d[0]])
  const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
  for (const w of croix ? [u, v] : [v]) m.quad([a[0] - w[0] * r, a[1] - w[1] * r, a[2] - w[2] * r], [a[0] + w[0] * r, a[1] + w[1] * r, a[2] + w[2] * r], [b[0] + w[0] * r2, b[1] + w[1] * r2, b[2] + w[2] * r2], [b[0] - w[0] * r2, b[1] - w[1] * r2, b[2] - w[2] * r2], mat, t)
}

// ── la paille ────────────────────────────────────────────────────────────────

/** des brins à terre : longs, fins, jamais deux du même sens */
export function pailles(m: Maillage, R: Alea, x: number, y: Assise, z: number, r: number, nb: number, ez = 1): void {
  bribes(m, R, x, y, z, r, nb, [0.3, 0.016], FOIN, { ez, haut: 0.035, serre: 0.62 })
}
/** du foin en vrac : le tas, et les mèches qui s'en échappent */
export function foin(m: Maillage, R: Alea, x: number, y: Assise, z: number, r: number, h: number, ez = 1): void {
  const g = R() * 40
  talus(m, R, x, y, z, r, h, MAT.CHAUME, nuancer(PAILLE, 1.04), { seg: 13, rangs: 4, rug: 0.22, ez })
  for (let i = 0; i < r * 64; i++) {
    const [a, q] = [R() * TAU, 0.15 + R() * 0.85]
    const [u, v] = [x + sin(a) * r * q, z + cos(a) * r * q * ez]
    const y0 = (typeof y === 'number' ? y : y(u, v)) + h * (1 - doux(-0.12, 1, q)) + 0.015
    meche(m, R, [u, y0, v], a + (R() - 0.5) * 2.6, 0.15 + R() * 0.15, (-h / r) * (0.15 + q * 0.95) + (R() - 0.3) * 0.25, nuancer(FOIN[i % 4], 1.02 + flou(a, q * 3, g) * 0.16))
  }
}
/** une mèche : un ruban de paille parti de `p` dans la direction `a`, qui monte ou retombe de `pente` */
function meche(m: Maillage, R: Alea, p: V3, a: number, l: number, pente: number, t: Teinte, w = 0.014 + R() * 0.016): void {
  const [s, c] = [sin(a), cos(a)]
  const k = 0.6 + R() * 0.3
  const b: V3 = [p[0] + s * l, p[1] + pente * l + 0.02, p[2] + c * l]
  const n = norm([-s * pente, 1, -c * pente])
  const i = m.n
  m.sommet([p[0] + c * w, p[1], p[2] - s * w], n, nuancer(t, 0.82), 0, 0, MAT.CHAUME)
  m.sommet([p[0] - c * w, p[1], p[2] + s * w], n, nuancer(t, 0.82), w * 2, 0, MAT.CHAUME)
  m.sommet([b[0] - c * w * k, b[1], b[2] + s * w * k], n, nuancer(t, 1.12), w * 2, l, MAT.CHAUME)
  m.sommet([b[0] + c * w * k, b[1], b[2] - s * w * k], n, nuancer(t, 1.12), 0, l, MAT.CHAUME)
  m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
}

/**
 * La meule : montée à la fourche autour de sa perche, donc jamais ronde ; peignée
 * par lits, coiffée, lestée de pierres. `coupe` donne le côté où l'on puise au
 * couteau à foin : la tranche y est droite, plus dorée, et le pied jonché.
 */
export function meule(m: Maillage, x: number, z: number, k: number, coupe: number | null, y: (x: number, z: number) => number): void {
  const R = alea(Math.round(8800 + x * 70 + z * 13))
  const g = R() * 30
  const pied = y(x, z) - 0.06
  const P0: [number, number][] = [[0.8, 0], [0.98, 0.42], [1.0, 0.8], [0.86, 1.2], [0.52, 1.66], [0.2, 1.96], [0.05, 2.1]].map(([r, h]) => [r * k, h * k])
  const L = affiner(P0, 2)
  const galbe = (a: number, h: number) => flou(a * 1.1, (h / k) * 1.3, g) * 0.07 * k + flou(sin(a) * 4, (h / k) * 5, g + 4) * 0.025 * k
  /** ce que le couteau a retiré : au-delà du plan de coupe, plus rien */
  const entame = (a: number, h: number) => {
    if (coupe === null || h > 1.42 * k) return 0
    let d = ((a - coupe) % TAU + TAU * 1.5) % TAU - PI
    d = Math.abs(d)
    return d > 0.95 ? 0 : Math.min(0, (0.56 * k) / cos(d) - rayon(L, h))
  }
  const bord = (a: number, h: number) => rayon(L, h) + galbe(a, h) + entame(a, h)
  tourner(m, x, pied, z, P0, 20, MAT.CHAUME, (a, h) => {
    if (entame(a, h) < -0.02) return nuancer([214, 172, 88], 0.92 + sin((h / k) * 34) * 0.1) // les lits se voient dans la tranche
    return nuancer(meler(PAILLE, [172, 146, 94], doux(1.1, 2, h / k) * 0.5), 0.8 + 0.18 * doux(0, 0.5, h / k) + flou(a * 2, h * 3, g) * 0.08)
  }, { fin: 2, relief: (a, h) => galbe(a, h) + entame(a, h) })
  // les lits, l'un sur l'autre, dont la pluie a fait pendre les franges
  ;[0.4, 0.78, 1.14, 1.46, 1.74].forEach((h0, j) => {
    const h = h0 * k
    const nb = Math.round((bord(0, h) * TAU) / 0.07)
    for (let i = 0; i < nb; i++) {
      const a = ((i + R() * 0.7) / nb) * TAU
      if (entame(a, h - 0.1) < -0.01) continue
      const l = (0.15 + R() * 0.16) * k
      const [w, e] = [0.034 + R() * 0.022, 0.012 + R() * 0.026] // fines et presque d'un ton : larges, on dirait des écailles
      const pt = (b: number, hh: number, s: number, dec: number): V3 => {
        const q = bord(b, Math.max(0, hh)) + dec
        return [x + sin(b) * q + cos(b) * s, pied + hh, z + cos(b) * q - sin(b) * s]
      }
      const b = a + (R() - 0.5) * 0.05
      const t = nuancer(meler(PAILLE, FOIN[(i + j) % 4], 0.35), 0.92 + R() * 0.13 - 0.06 * doux(1.1, 1.9, h0))
      m.quad(pt(b, h - l, -w * 0.35, e), pt(b, h - l * (0.8 + R() * 0.3), w * 0.45, e), pt(a, h + 0.05, w, 0.012), pt(a, h + 0.05, -w, 0.012), MAT.CHAUME, t, i * 0.13, h)
    }
  })
  // les liens : trois tours de grosse corde, que la paille déborde ; sans eux, le premier meltem l'emporte
  for (const h0 of [0.56, 1.02, 1.5]) {
    const l: number[][] = []
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * TAU
      if (coupe !== null && entame(a, h0 * k) < -0.01) { if (l.length > 1) fil(m, l, MAT.CHAUME, (j) => nuancer(CORDE, j % 2 ? 0.66 : 0.86), 5); l.length = 0; continue }
      const q = bord(a, h0 * k) + 0.026
      l.push([x + sin(a) * q, pied + h0 * k + 0.02 * sin(a * 3 + h0 * 9), z + cos(a) * q, 0.027 * Math.sqrt(k)])
    }
    if (l.length > 1) fil(m, l, MAT.CHAUME, (j) => nuancer(CORDE, j % 2 ? 0.66 : 0.86), 5)
  }
  // la perche autour de laquelle on l'a montée, sa coiffe nouée, les cordes et leurs pierres
  fil(m, [[x - 0.03, pied + 1.7 * k, z, 0.045], [x + 0.02, pied + 2.3 * k, z + 0.02, 0.04], [x + 0.1, pied + 2.95 * k, z + 0.03, 0.028]], MAT.BOIS, (j) => nuancer(C.boisSombre, 0.95 + j * 0.15), 6, { bouts: true })
  brelage(m, [x + 0.015, pied + 2.26 * k, z + 0.015], [0, 1, 0], 0.056, 4)
  tourner(m, x, pied + 1.86 * k, z, [[0.24 * k, 0], [0.15 * k, 0.12 * k], [0.07 * k, 0.26 * k], [0.11 * k, 0.36 * k], [0, 0.34 * k]], 11, MAT.CHAUME, (a) => nuancer(PAILLE, 0.78 + 0.2 * Math.abs(sin(a * 5.5))), { relief: (a, h) => flou(a * 3, h * 9, g) * 0.03 })
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + 0.4
    if (entame(a, k) < -0.01) continue
    const h1 = (0.75 + R() * 0.3) * k
    const l = Array.from({ length: 6 }, (_, j) => {
      const h = 1.98 * k + (h1 - 1.98 * k) * (j / 5)
      const q = bord(a, h) + 0.022
      return [x + sin(a) * q, pied + h, z + cos(a) * q, 0.012]
    })
    fil(m, l, MAT.CHAUME, CORDE, 3)
    const f = l[5]
    eclat(m, R, f[0] + sin(a) * 0.03, f[1] - 0.13 * k, f[2] + cos(a) * 0.03, 0.075 * k, MAT.ROCHE, C.pierreSombre, 0.12 * k, 0.6)
  }
  pailles(m, R, x, y, z, 1.55 * k, Math.round(80 * k))
  // la tranche n'est pas un mur : chaque lit y montre le bout de ses tiges, coupées de biais
  if (coupe !== null) for (let i = 0; i < 260 * k; i++) {
    const a = coupe + (R() - 0.5) * 1.8
    const h = (0.06 + R() * 1.3) * k
    if (entame(a, h) > -0.03) continue
    const q = bord(a, h) + 0.004
    meche(m, R, [x + sin(a) * q, pied + Math.round(h / (0.093 * k)) * 0.093 * k, z + cos(a) * q], coupe + (R() - 0.5) * 1.3, 0.05 + R() * 0.09, -0.5 - R() * 0.9, nuancer(FOIN[i % 2], 0.86 + R() * 0.12), 0.008 + R() * 0.012)
  }
  if (coupe !== null) {
    const [s, c] = [sin(coupe), cos(coupe)]
    foin(m, R, x + s * 0.95 * k, y, z + c * 0.95 * k, 0.46 * k, 0.26 * k)
  }
}

/** une gerbe debout : des tiges serrées par un lien, les épis qui s'ouvrent au-dessus */
export function gerbe(m: Maillage, x: number, y: number, z: number, k = 1): void {
  const R = alea(Math.round(9100 + x * 91 + z * 37))
  const t0 = nuancer(PAILLE, 0.92 + R() * 0.16)
  const [px, pz] = [(R() - 0.5) * 0.1, (R() - 0.5) * 0.1]
  m.dans(x, y, z, R() * 6, () => {
    tourner(m, 0, 0, 0, [[0.2, 0], [0.13, 0.22], [0.095, 0.4], [0.13, 0.56], [0.16, 0.7], [0, 0.72]], 9, MAT.CHAUME, (a, h) => nuancer(t0, 0.72 + h * 0.3 + sin(a * 7) * 0.06), { relief: (a, h) => flou(a * 3, h * 4, 2) * 0.02 })
    for (let i = 0; i < 15; i++) {
      const a = i * 2.39996
      const [r0, r1] = [0.2 + R() * 0.05, 0.13 + R() * 0.16]
      const h = 0.74 + R() * 0.16
      const [s, c] = [sin(a), cos(a)]
      const p = [[r0, 0.01], [0.1, 0.4], [r1, h]].map(([r, v]): V3 => [s * r + px * v, v, c * r + pz * v])
      const w = 0.011
      const j = m.n
      p.forEach((q, n) => { for (const e of [-1, 1]) m.sommet([q[0] + c * w * e, q[1], q[2] - s * w * e], norm([s, 0.25, c]), nuancer(FOIN[i % 4], 0.9 + n * 0.1), e * w, q[1], MAT.CHAUME) })
      for (const n of [0, 2]) m.idx.push(j + n, j + n + 1, j + n + 3, j + n, j + n + 3, j + n + 2)
      // l'épi, barbu, déjà lourd
      if (i % 2) fil(m, [[...p[2], 0.006], [p[2][0] + s * 0.03, h + 0.06, p[2][2] + c * 0.03, 0.021], [p[2][0] + s * 0.075, h + 0.1, p[2][2] + c * 0.075, 0.003]], MAT.UNI, nuancer([214, 174, 96], 0.88 + R() * 0.24), 3)
    }
    fil(m, Array.from({ length: 9 }, (_, i) => [sin(i * 0.785) * 0.108, 0.385 + (i % 2) * 0.012, cos(i * 0.785) * 0.108, 0.017]), MAT.CHAUME, nuancer(CORDE, 0.8), 4)
  }, k)
}

// ── les murs ─────────────────────────────────────────────────────────────────

/** un crépi qui lâche : la croûte ne tient que là où `f` est positif, et son bord a une épaisseur. `p` place le mur, `e` devant lui */
function croute(m: Maillage, u: readonly [number, number, number], v: readonly [number, number, number], p: (u: number, v: number, e: number) => V3, n: (u: number, v: number) => V3, f: (u: number, v: number) => number, t: (u: number, v: number) => Teinte, ep = 0.016, mat: number = MAT.ENDUIT): void {
  type S = [number, number, number]
  const s = (i: number, j: number): S => {
    const [a, b] = [u[0] + ((u[1] - u[0]) * i) / u[2], v[0] + ((v[1] - v[0]) * j) / v[2]]
    return [a, b, f(a, b)]
  }
  const coupe = (a: S, b: S): S => {
    const k = a[2] / (a[2] - b[2])
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0]
  }
  const noeuds = new Map<string, number>()
  const fract = (x: number) => x - Math.floor(x)
  // une case du damier n'est pas carrée, et `u` peut être un angle
  const ech = (((u[1] - u[0]) / u[2]) * v[2]) / (v[1] - v[0])
  for (let j = 0; j < v[2]; j++)
    for (let i = 0; i < u[2]; i++) {
      const [a, b, c, d] = [s(i, j), s(i + 1, j), s(i + 1, j + 1), s(i, j + 1)]
      const q = [a, b, c, d]
      const plein = q.map((o) => o[2] > 0)
      if (!plein.includes(true)) continue
      // deux coins opposés tiennent seuls : chacun sa plaque, sans le ruban qui les coudrait l'une à l'autre
      const selle = plein[0] === plein[2] && plein[1] === plein[3] && plein[0] !== plein[1]
      for (const de of selle ? (plein[0] ? [0, 2] : [1, 3]) : [-1]) {
        const poly: S[] = []
        q.forEach((o, k) => {
          const w = q[(k + 1) % 4]
          if (plein[k] && (de < 0 || de === k)) poly.push(o)
          if (plein[k] !== plein[(k + 1) % 4] && (de < 0 || de === k || de === (k + 1) % 4)) poly.push(coupe(o, w))
        })
        // le bord se rompt une fois de plus dans la case : le crépi casse, il ne se découpe pas aux ciseaux
        const i0 = poly.findIndex((o, k) => o[2] === 0 && poly[(k + 1) % poly.length][2] === 0)
        let l: S[] = []
        if (i0 >= 0) {
          const [e, g] = [poly[i0], poly[(i0 + 1) % poly.length]]
          const [k, s0] = [0.3 + 0.4 * fract(e[0] * 7.3 + g[1] * 3.1), (fract(e[1] * 5.7 + g[0] * 9.1) - 0.5) * 0.62]
          const mi: S = [e[0] + (g[0] - e[0]) * k + (g[1] - e[1]) * s0 * ech, e[1] + (g[1] - e[1]) * k - ((g[0] - e[0]) * s0) / ech, 0]
          l = [e, mi, g]
          poly.splice(0, poly.length, mi, ...poly.slice(i0 + 1), ...poly.slice(0, i0 + 1))
        }
        // les nœuds du damier se partagent d'une case à l'autre ; seuls les points du bord sont propres à chacune
        const id = poly.map((o) => {
          const cle = o[2] === 0 ? '' : o[0] + ' ' + o[1]
          const vu = cle ? noeuds.get(cle) : undefined
          if (vu !== undefined) return vu
          const k = m.sommet(p(o[0], o[1], ep), n(o[0], o[1]), nuancer(t(o[0], o[1]), o[2] === 0 ? 0.86 : 1), o[0], o[1], mat)
          if (cle) noeuds.set(cle, k)
          return k
        })
        for (let k = 2; k < id.length; k++) m.idx.push(id[0], id[k - 1], id[k])
        for (let k = 1; k < l.length; k++) m.quad(p(l[k - 1][0], l[k - 1][1], 0), p(l[k][0], l[k][1], 0), p(l[k][0], l[k][1], ep), p(l[k - 1][0], l[k - 1][1], ep), mat, nuancer(t(l[k][0], l[k][1]), 0.66))
      }
    }
}

/** une chaîne d'angle, boutisse et panneresse ; `sx`, `sz` disent de quel côté est le vide */
function chaine(m: Maillage, R: Alea, x: number, z: number, y0: number, y1: number, sx: number, sz: number, e = 0.03, ep = 1): void {
  const nb = Math.round((y1 - y0) / 0.38)
  const h = (y1 - y0) / nb
  for (let i = 0; i < nb; i++) {
    const [w, d] = i % 2 ? [0.52, Math.min(ep, 0.3)] : [0.3, Math.min(ep, 0.52)]
    m.boite(x - sx * (w / 2 - e), y0 + i * h + 0.006, z - sz * (d / 2 - e), w, h - 0.012, d, MAT.PIERRE, nuancer(C.pierreClaire, 0.92 + R() * 0.2))
  }
}

/** une vigne qui grimpe : le cep, ses bras, et le feuillage plaqué au mur (face à +Z) */
function grimpante(m: Maillage, R: Alea, x: number, y0: number, z: number, h: number, w: number, saison: Saison3D): void {
  fil(m, [[x, y0 - 0.1, z + 0.05, 0.04], [x + 0.07, y0 + h * 0.25, z + 0.03, 0.032], [x - 0.05, y0 + h * 0.5, z + 0.035, 0.028], [x + 0.03, y0 + h * 0.78, z + 0.03, 0.022], [x - 0.02, y0 + h, z + 0.03, 0.012]], MAT.BOIS, (k, s) => nuancer(C.boisSombre, 0.9 + ((k + s) % 3) * 0.12), 6, { rug: (k, s) => flou(k * 2, s * 2, x) * 0.2 })
  for (let i = 0; i < 6; i++) {
    const [v, s] = [0.4 + i * 0.11, i % 2 ? 1 : -1]
    fil(m, [[x, y0 + h * v, z + 0.03, 0.015], [x + s * w * 0.16, y0 + h * (v + 0.09), z + 0.025, 0.011], [x + s * w * 0.32, y0 + h * (v + 0.08 + R() * 0.1), z + 0.02, 0.005]], MAT.BOIS, C.boisSombre, 4)
  }
  if (saison === 'hiver') return
  const t: V3 = saison === 'automne' ? [172, 84, 44] : saison === 'printemps' ? [138, 162, 78] : [108, 134, 64]
  avec(m, R, () => {
    houppier(m, [x, y0 + h * 0.8, z + 0.07], [w * 0.5, h * 0.24, 0.08], 80, 0.12, t, { bouquets: 6, large: 0.95, long: 1 })
    houppier(m, [x + 0.05, y0 + h * 0.45, z + 0.07], [w * 0.26, h * 0.25, 0.08], 46, 0.115, t, { bouquets: 4, large: 0.95, long: 1 })
  })
}

/** ce que la pluie et les pigeons laissent couler sous une saillie */
function coulures(m: Maillage, R: Alea, x0: number, x1: number, y: number, z: number, nb: number, l: number, t: Teinte): void {
  for (let i = 0; i < nb; i++) {
    const x = x0 + R() * (x1 - x0)
    const [w, h] = [0.012 + R() * 0.03, l * (0.25 + R() * 0.75)]
    m.quad([x - w * 0.3, y - h, z], [x + w * 0.3, y - h, z], [x + w, y, z], [x - w, y, z], MAT.UNI, nuancer(t, 0.88 + R() * 0.16))
  }
}

/** le mur de la tour-pigeonnier, vu dehors : pied taluté, chaînes, crépi qui tombe, baies, treille. Repère centré sur la tour */
export function pigeonnier(a: Atelier, saison: Saison3D): void {
  const { m } = a
  const R = alea(7710)
  m.boite(0, -0.1, 0, 2.04, 0.66, 2.04, MAT.MOELLON, C.pierre)
  m.boite(0, 0.56, 0, 2.02, 0.07, 2.02, MAT.PIERRE, C.pierreClaire, true)
  m.boite(0, 2.15, 0, 2.02, 0.13, 2.02, MAT.MARBRE, P.marbre, true)
  for (const [x, z] of [[1, -1], [1, 1], [-1, -1]]) {
    chaine(m, R, x * 0.95, z * 0.95, 0.63, 2.15, x, z)
    chaine(m, R, x * 0.95, z * 0.95, 2.28, 4.54, x, z)
  }
  for (const [lac, g] of [[EST, 3], [PI, 11]] as const)
    a.dans(0, 0, 0, lac, () => {
      const z = 0.95
      const est = lac === EST
      // l'ocre de la maison montait jusqu'aux boulins : il en reste la moitié
      croute(m, [-0.95, 0.95, 9], [0.65, 4.5, 14], (u, v, e) => [u, v, z + e], () => [0, 0, 1],
        (u, v) => 0.16 + flou(u * 1.5 + g, v * 1.25, g) * 0.75 + 0.42 * doux(1.6, 4.3, v) - 0.9 * doux(0.52, 0.8, Math.abs(u)) - 0.5 * doux(1.3, 0.7, v) - (Math.abs(v - 2.2) < 0.12 ? 0.3 : 0),
        (u, v) => nuancer(meler(P.ocre, P.sable, 0.35 + flou(u * 3, v * 3, g) * 0.3), 0.98 + flou(u * 5, v * 2, g + 2) * 0.07))
      a.fenetre(est ? -0.12 : 0.1, 2.85, z, 0.42, 0.62, P.bleu)
      // la fente de l'escalier, taillée en biais dans l'épaisseur
      for (const [x, y] of est ? [[0.3, 1.2]] : [[0.38, 1.15], [0.35, 3.75]]) {
        m.quad([x - 0.045, y, z + 0.021], [x + 0.045, y, z + 0.021], [x + 0.045, y + 0.5, z + 0.021], [x - 0.045, y + 0.5, z + 0.021], MAT.UNI, C.noir)
        for (const [dx, dy, w, h] of [[-0.1, 0, 0.1, 0.5], [0.1, 0, 0.1, 0.5], [0, 0.5, 0.36, 0.12], [0, -0.09, 0.36, 0.09]]) m.boite(x + dx, y + dy, z + 0.01, w, h, 0.06, MAT.PIERRE, nuancer(C.pierreClaire, 0.98 + R() * 0.14))
      }
      // le guano sous les perchoirs, et la perche où l'on se dispute la place
      coulures(m, R, -0.75, 0.75, 4.56, z + 0.022, 16, 0.42, [206, 194, 168])
      for (const x of [-0.55, 0.55]) madrier(m, [x, 4.42, z - 0.05], [x, 4.42, z + 0.24], 0.06, 0.06, C.boisSombre)
      m.poutre([-0.75, 4.47, z + 0.2], [0.75, 4.47, z + 0.2], 0.022, MAT.BOIS, C.bois, 6)
      if (est) grimpante(m, R, 0.62, 0.05, z + 0.02, 2.75, 1.05, saison)
      else {
        // au nord, à l'abri du vent : ce qui sert au grain
        madrier(m, [-0.62, 1.72, z + 0.02], [0.02, 1.72, z + 0.02], 0.045, 0.08, C.boisSombre)
        agreste(m, R, 'crible', -0.42, 1.72, z + 0.045)
        agreste(m, R, 'faucille', -0.05, 1.72, z + 0.045)
      }
    })
}

/** la grange de pierre : la charpente qui se montre, le mur du fond qu'on a dû étayer. `h` est la hauteur des piles */
export function habillerGrange(a: Atelier, n: number, h: number, pente: number): void {
  const { m } = a
  const R = alea(7720 + n)
  const pierre = n >= 3
  // les aisseliers et les entraits, chevillés
  for (const x of [-1.8, 0, 1.8]) {
    madrier(m, [x, h + 0.02, -1.36], [x, h + 0.02, 1.42], 0.15, 0.17, C.bois, { ch: 0.016, bout: AUBIER })
    if (pierre)
      for (const s of [-1, 1]) {
        if (Math.abs(x + s * 0.5) > 2) continue
        madrier(m, [x + s * 0.13, h - 0.68, 1.22], [x + s * 0.62, h - 0.05, 1.22], 0.09, 0.11, C.boisSombre)
        for (const [u, v] of [[0.2, 0.6], [0.55, 0.14]]) cheville(m, [x + s * u, h - v, 1.265], [0, 0, 1], 0.017, 0.02)
      }
    cheville(m, [x + 0.045, h + 0.03, 1.42], [0, 0, 1], 0.018, 0.02)
  }
  // les pignons : poinçon, contrefiches, et la lucarne du fenil
  for (const s of [-1, 1]) a.dans(s * 1.955, 0, 0, s * EST, () => {
    const t = nuancer(C.boisSombre, 1.05)
    madrier(m, [-1.22, h + 0.08, 0.03], [1.22, h + 0.08, 0.03], 0.07, 0.13, t)
    madrier(m, [0, h + 0.14, 0.03], [0, h + pente - 0.06, 0.03], 0.11, 0.06, t, { haut: [0, 0, 1] })
    for (const q of [-1, 1]) {
      madrier(m, [q * 0.08, h + 0.2, 0.03], [q * 0.62, h + pente * 0.44, 0.03], 0.05, 0.09, t)
      cheville(m, [q * 0.16, h + 0.27, 0.055], [0, 0, 1], 0.015, 0.018)
      cheville(m, [q * 0.55, h + 0.09, 0.065], [0, 0, 1], 0.015, 0.018)
    }
    cheville(m, [0, h + 0.12, 0.065], [0, 0, 1], 0.018, 0.02)
  })
  if (pierre)
    a.dans(0, 0, -1.33, PI, () => {
      // dehors, plein ouest : contreforts, chaînes, évents, et le crépi que le vent de mer a mangé
      for (const x of [-0.95, 0.95]) contrefort(m, R, x, 0.02, 0.44, 0.46, 0.16, h * 0.78)
      for (const s of [-1, 1]) chaine(m, R, s * 1.95, 0.0, 0.02, h - 0.08, s, 1, 0.035, 0.26)
      croute(m, [-1.7, 1.7, 14], [0.3, h - 0.06, 9], (u, v, e) => [u, v, 0.02 + e], () => [0, 0, 1],
        (u, v) => -0.02 + flou(u * 1.4, v * 1.7, 5) * 0.9 + 0.4 * doux(0.9, h, v) - 0.4 * doux(1.4, 1.65, Math.abs(u)),
        (u, v) => nuancer(meler(P.sable, P.creme, 0.4), 0.94 + flou(u * 4, v * 3, 8) * 0.1), 0.02)
      for (const x of [-0.42, 0.42]) {
        m.quad([x - 0.05, h - 1.05, 0.045], [x + 0.05, h - 1.05, 0.045], [x + 0.05, h - 0.55, 0.045], [x - 0.05, h - 0.55, 0.045], MAT.UNI, C.noir)
        for (const [dx, dy, w, k] of [[-0.11, 0, 0.12, 0.5], [0.11, 0, 0.12, 0.5], [0, 0.5, 0.4, 0.12], [0, -0.09, 0.4, 0.09]]) m.boite(x + dx, h - 1.05 + dy, 0.03, w, k, 0.09, MAT.PIERRE, nuancer(C.pierreClaire, 0.94 + R() * 0.16))
      }
      // l'échelle couchée sur ses pitons, la roue qui attend le charron
      for (const x of [-0.45, 0.45]) cheville(m, [x, 1.0, 0.03], [0, 0, 1], 0.022, 0.13, C.boisSombre, MAT.BOIS)
      echelle(m, [-0.7, 1.05, 0.09], [0.68, 1.05, 0.09], 0.26, 6)
      m.dans(1.5, -0.02, 0.36, 0, () => roue(m, R, 0.4, 0.26))
    })
  // dedans, au mur du fond, ce qui sert chaque jour
  const z = pierre ? -1.12 : -1.14
  madrier(m, [-0.1, 1.62, z + 0.02], [1.66, 1.62, z + 0.02], 0.045, 0.09, C.boisSombre)
  ;(['faucille', 'fourche', 'crible', 'fleau', 'houe'] as const).forEach((o, i) => agreste(m, R, o, 0.05 + i * 0.37, 1.62, z + 0.05))
  a.dans(-1.6, 0, z, 0, () => echeveau(m, R, 0, 1.7, 0, 0.55))
  // le foin : deux tas au sol, un troisième qui déborde du fenil
  foin(m, R, -0.95, 0, -0.3, 0.95, 1.02, 0.86)
  foin(m, R, 0.78, 0, -0.62, 0.66, 0.66, 0.8)
  foin(m, R, -0.95, h + 0.05, 0.1, 0.92, 0.5, 1.1)
  for (let i = 0; i < 26; i++) meche(m, R, [-1.8 + R() * 1.7, h + 0.07, 1.05], (R() - 0.5) * 1.2, 0.2 + R() * 0.2, -1.3 - R() * 1.6, FOIN[i % 4])
  pailles(m, R, 0, 0.012, 0.9, 1.7, 70, 0.6)
  // l'échelle du fenil, contre l'entrait
  echelle(m, [0.28, 0, 0.72], [0.1, h + 0.42, 0.12], 0.32, 8)
}

function contrefort(m: Maillage, R: Alea, x: number, z: number, w: number, d0: number, d1: number, h: number): void {
  // trois assises en retrait l'une sur l'autre : le bas porte, le haut ne fait que toucher
  for (let i = 0; i < 3; i++) {
    const d = d0 + (d1 - d0) * (i / 2)
    m.boite(x, i ? (i * h) / 3 : -0.2, z + d / 2, w - i * 0.02, h / 3 + (i ? 0 : 0.2), d, MAT.PIERRE, nuancer(C.pierreClaire, 0.9 + R() * 0.16))
    if (i < 2) m.quad([x - w / 2, ((i + 1) * h) / 3 + 0.002, z + d], [x + w / 2, ((i + 1) * h) / 3 + 0.002, z + d], [x + w / 2, ((i + 1) * h) / 3 + 0.1, z + d + (d1 - d0) / 2], [x - w / 2, ((i + 1) * h) / 3 + 0.1, z + d + (d1 - d0) / 2], MAT.PIERRE, nuancer(C.pierreClaire, 1.06))
  }
  // le glacis du sommet, qui rejette l'eau
  m.quad([x - w / 2, h - 0.01, z + d1 + 0.05], [x + w / 2, h - 0.01, z + d1 + 0.05], [x + w / 2, h + 0.2, z], [x - w / 2, h + 0.2, z], MAT.PIERRE, nuancer(C.pierreClaire, 1.05))
  for (const s of [-1, 1]) m.quad([x + (s * w) / 2, h - 0.01, z], [x + (s * w) / 2, h - 0.01, z + d1 + 0.05], [x + (s * w) / 2, h + 0.2, z], [x + (s * w) / 2, h + 0.2, z], MAT.PIERRE, C.pierre)
}

/** une échelle de perches, de `p` à `q`, large de `l` */
export function echelle(m: Maillage, p: V3, q: V3, l: number, nb: number): void {
  const d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]])
  // le travers : horizontal, sauf si l'échelle est couchée contre un mur
  const t: V3 = Math.abs(d[1]) < 0.2 ? [0, 1, 0] : norm([d[2] || 1e-4, 0, -d[0]])
  const e: V3 = Math.abs(d[1]) < 0.2 ? t : Math.abs(d[2]) > Math.abs(d[0]) ? [1, 0, 0] : t
  const pt = (u: number, s: number): V3 => [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * u + (e[k] * s * l) / 2 * (1 - u * 0.18)) as unknown as V3
  for (const s of [-1, 1]) fil(m, [[...pt(0, s), 0.026], [...pt(0.5, s * 1.03), 0.023], [...pt(1, s), 0.019]], MAT.BOIS, C.bois, 5)
  for (let i = 0; i < nb; i++) fil(m, [[...pt((i + 0.6) / nb, -1.12), 0.014], [...pt((i + 0.6) / nb, 1.12), 0.014]], MAT.BOIS, C.boisClair, 4)
}

/** une roue de charrette appuyée au mur derrière elle ; `pied` : de combien elle s'en écarte au sol */
function roue(m: Maillage, R: Alea, r: number, pied: number): void {
  const [s, c] = [sin(pied / r / 2), cos(pied / r / 2)]
  const p = (a: number, q: number, e: number): V3 => [cos(a) * q, r * c + sin(a) * q * c + e * s, -sin(a) * q * s + e * c]
  fil(m, Array.from({ length: 19 }, (_, i) => [...p((i / 18) * TAU, r * 0.93, 0), 0.034]), MAT.BOIS, (k) => nuancer(C.bois, 0.85 + (k % 3) * 0.1), 5)
  for (let i = 0; i < 8; i++) if (i !== 2) fil(m, [[...p(i * 0.785, 0.05, 0), 0.02], [...p(i * 0.785, r * 0.92, 0), 0.015]], MAT.BOIS, nuancer(C.boisClair, 0.8 + R() * 0.3), 4)
  fil(m, [[...p(0, 0, -0.08), 0.055], [...p(0, 0, 0), 0.075], [...p(0, 0, 0.1), 0.05]], MAT.BOIS, C.boisSombre, 8, { bouts: true })
}

type Agreste = 'faucille' | 'crible' | 'fourche' | 'fleau' | 'houe'
/** les outils des champs, pendus à leur cheville contre un mur face à +Z */
function agreste(m: Maillage, R: Alea, genre: Agreste, x: number, y: number, z: number): void {
  const bois = nuancer(C.boisClair, 0.75 + R() * 0.35)
  const br: Teinte = [164, 116, 62]
  cheville(m, [x, y, z], [0, 0, 1], 0.014, 0.08, C.boisSombre)
  m.dans(x, y, z + 0.04, 0, () => {
    if (genre === 'faucille') {
      fil(m, [[0, 0.02, 0, 0.017], [0.01, -0.13, 0, 0.02]], MAT.BOIS, bois, 5)
      fil(m, Array.from({ length: 9 }, (_, i) => [0.17 - cos(i * 0.36 - 0.35) * 0.17, -0.2 - sin(i * 0.36 - 0.35) * 0.19, 0, 0.017 * (1 - i / 9) + 0.003]), MAT.BRONZE, br, 4)
    } else if (genre === 'crible') {
      const r = 0.2
      fil(m, Array.from({ length: 17 }, (_, i) => [sin(i * 0.3927) * r, -r - 0.02 + cos(i * 0.3927) * r, 0.02, 0.022]), MAT.BOIS, C.bois, 5)
      m.dans(0, -r - 0.02, 0.012, 0, () => {
        const i = m.sommet([0, 0, 0], [0, 0, 1], OSIER, 0, 0, MAT.CHAUME)
        for (let k = 0; k <= 12; k++) m.sommet([sin(k * 0.5236) * r, cos(k * 0.5236) * r, 0], [0, 0, 1], nuancer(OSIER, 1.15), sin(k * 0.5236) * r, cos(k * 0.5236) * r, MAT.CHAUME)
        for (let k = 0; k < 12; k++) m.idx.push(i, i + 2 + k, i + 1 + k)
      })
      for (let k = -2; k <= 2; k++) {
        const w = Math.sqrt(r * r - (k * 0.066) ** 2)
        m.quad([-w, -r - 0.025 + k * 0.066, 0.02], [w, -r - 0.025 + k * 0.066, 0.02], [w, -r - 0.015 + k * 0.066, 0.02], [-w, -r - 0.015 + k * 0.066, 0.02], MAT.UNI, nuancer(OSIER, 0.6))
        m.quad([k * 0.066 - 0.005, -r - 0.02 - w, 0.021], [k * 0.066 + 0.005, -r - 0.02 - w, 0.021], [k * 0.066 + 0.005, -r - 0.02 + w, 0.021], [k * 0.066 - 0.005, -r - 0.02 + w, 0.021], MAT.UNI, nuancer(OSIER, 0.7))
      }
    } else if (genre === 'fourche') {
      fil(m, [[0, 0.04, 0, 0.016], [0.012, -0.5, 0, 0.014], [0, -1.02, 0, 0.016]], MAT.BOIS, bois, 5)
      for (const s of [-1, 0, 1]) fil(m, [[0, -1, 0, 0.014], [s * 0.08, -1.1, 0.01, 0.012], [s * 0.1, -1.33, 0.03, 0.005]], MAT.BOIS, bois, 4)
    } else if (genre === 'fleau') {
      fil(m, [[0, 0.03, 0, 0.015], [0.01, -0.95, 0, 0.016]], MAT.BOIS, bois, 5)
      fil(m, [[0, 0.03, 0, 0.009], [0.05, 0.05, 0.015, 0.009], [0.08, -0.02, 0.02, 0.009]], MAT.TISSU, [112, 74, 46], 4)
      fil(m, [[0.08, -0.02, 0.02, 0.018], [0.09, -0.3, 0.02, 0.026], [0.085, -0.52, 0.02, 0.02]], MAT.BOIS, C.bois, 6, { bouts: true })
    } else {
      fil(m, [[0, 0.03, 0, 0.015], [-0.01, -0.5, 0, 0.014], [0, -0.92, 0, 0.018]], MAT.BOIS, bois, 5)
      m.quad([-0.09, -1.12, 0.09], [0.09, -1.12, 0.09], [0.055, -0.88, 0.02], [-0.055, -0.88, 0.02], MAT.BRONZE, br)
    }
  })
}

/** la tour du moulin : corniche sur corbeaux, lait de chaux qui s'écaille, lucarnes, farine. `au(y)` est son rayon */
export function habillerMoulin(a: Atelier, n: number, h: number, r: number, au: (y: number) => number, saison: Saison3D): void {
  const { m } = a
  const R = alea(7730 + n)
  const pt = (b: number, y: number, e: number): V3 => [sin(b) * (au(y) + e), y, cos(b) * (au(y) + e)]
  // les corbeaux de bois qui portent la corniche et le chemin de roulement de la calotte
  for (let i = 0; i < 16; i++) a.dans(0, 0, 0, (i + 0.5) * (TAU / 16), () => madrier(m, [0, h - 0.23, r - 0.1], [0, h - 0.23, r + 0.17], 0.09, 0.12, nuancer(C.boisSombre, 0.9 + R() * 0.3), { bout: AUBIER }))
  if (n >= 4)
    // blanchi chaque printemps, pelé chaque hiver : la chaux tient en haut et à l'abri, la pierre ressort ailleurs
    croute(m, [0, TAU, 28], [0.82, h - 0.17, 14], pt, (b) => norm([sin(b), 0.06, cos(b)]),
      (b, y) => 0.12 + flou(cos(b) * 1.7 + 2, y * 1.05 + sin(b) * 1.6, 7) * 0.95 + flou(cos(b) * 5, y * 3 + sin(b) * 4, 2) * 0.1 + 0.42 * doux(1.2, h, y) - 0.45 * doux(1.5, 0.8, y) - (Math.abs(y - 1.81) < 0.1 || Math.abs(y - 3.26) < 0.1 ? 0.2 : 0),
      (b, y) => nuancer(CHAUX, 0.94 + flou(b * 3, y * 4, 1) * 0.07 - 0.1 * doux(1.6, 0.8, y)), 0.014)
  // les lucarnes suivent l'escalier, en vis dans l'épaisseur du mur
  for (const [b, y] of [[1.75, h * 0.36], [-1.3, h * 0.66]]) a.dans(0, 0, 0, b, () => a.fenetre(0, y, au(y + 0.2) + 0.015, 0.3, 0.38, n >= 4 ? P.bleu : P.rouge))
  coulures3(m, R, pt, h - 0.18, 22, n >= 4 ? [150, 132, 104] : [168, 146, 112])
  a.dans(0, 0, 0, 2.55, () => grimpante(m, R, 0, 0, 1.36, 2.1, 1.0, saison))
  // la porte : deux marches usées, le seuil blanc de farine, un banc, le grain qu'on apporte
  m.boite(0, -0.1, 1.72, 1.15, 0.2, 0.34, MAT.PIERRE, nuancer(C.pierreClaire, 0.95))
  bribes(m, R, 0, 0.105, 1.68, 0.5, 20, [0.12, 0.08], [[240, 232, 212], [230, 220, 196]], { ez: 0.3, haut: 0 })
  bribes(m, R, 0.1, 0.03, 2.1, 0.8, 26, [0.12, 0.08], [[236, 228, 206], [222, 210, 184]], { ez: 0.4, haut: 0 })
  a.dans(0, 0, 0, -0.62, () => {
    fil(m, [[-0.1, 0, 1.75, 0.014], [-0.1, 0.9, 1.45, 0.013], [-0.1, 1.15, 1.36, 0.016]], MAT.BOIS, C.boisClair, 5)
    madrier(m, [-0.18, 0.09, 1.79], [-0.02, 0.09, 1.79], 0.03, 0.2, C.bois) // la pelle à grain
  })
  // la meule du dessus : ses rayons, son œillard, et l'éclat qui l'a mise au rebut
  const N: V3 = norm([0.11, 0, 0.12])
  const T: V3 = [N[2], 0, -N[0]]
  const c: V3 = [0.985, 0.42, 1.257]
  for (let i = 0; i < 10; i++) {
    const [b, w] = [i * 0.6283, 0.011]
    const q = (d: number, s: number): V3 => {
      const [x, y] = [cos(b) * d - sin(b) * s, sin(b) * d + cos(b) * s]
      return [c[0] + T[0] * x, c[1] + y, c[2] + T[2] * x]
    }
    m.quad(q(0.1, -w), q(0.38, -w * 1.6), q(0.38, w * 1.6), q(0.1, w), MAT.UNI, [112, 98, 80])
  }
  // la queue s'amarre à sa borne : c'est elle qui tient le moulin au vent
  m.poutre([0.9, -0.15, -1.62], [0.93, 0.46, -1.66], 0.075, MAT.BOIS, C.boisSombre, 8, 0.065)
  fil(m, [[0, 1.0, -1.7, 0.013], [0.35, 0.62, -1.72, 0.013], [0.7, 0.42, -1.68, 0.013], [0.92, 0.36, -1.58, 0.013]], MAT.CHAUME, CORDE, 4)
  brelage(m, [0.92, 0.36, -1.655], [0, 1, 0], 0.08, 3)
  brelage(m, [0, 1.02, -1.69], [0, 1, 0.65], 0.065, 3)
}
function coulures3(m: Maillage, R: Alea, pt: (b: number, y: number, e: number) => V3, y: number, nb: number, t: Teinte): void {
  for (let i = 0; i < nb; i++) {
    const b = R() * TAU
    const [w, l] = [0.012 + R() * 0.022, 0.3 + R() * 0.75]
    m.quad(pt(b - w * 0.3, y - l, 0.02), pt(b + w * 0.3, y - l, 0.02), pt(b + w, y, 0.02), pt(b - w, y, 0.02), MAT.UNI, nuancer(t, 0.9 + R() * 0.2))
  }
}

// ── la cour ──────────────────────────────────────────────────────────────────

/** le poulailler sur pilotis, adossé au nord de la maison : la trappe et son échelle, les pondoirs, la mangeoire. Face à +Z */
export function poulailler(a: Atelier, n: number): void {
  const { m } = a
  const R = alea(7740 + n)
  const [w, d, h, y0] = [1.75, 0.95, 1.22, 0.36]
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    eclat(m, R, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.13, MAT.ROCHE, C.pierre, 0.09, 0.7)
    madrier(m, [x * (w / 2 - 0.05), 0.05, z * (d / 2 - 0.05)], [x * (w / 2 - 0.05), h + (z < 0 ? 0.3 : 0), z * (d / 2 - 0.05)], 0.1, 0.1, C.boisSombre)
  }
  avec(m, R, () => {
    m.boite(0, y0 - 0.05, 0, w + 0.06, 0.06, d + 0.06, MAT.BOIS, C.bois, true)
    const z = d / 2
    m.quad([-w / 2, y0, z - 0.06], [w / 2, y0, z - 0.06], [w / 2, h, z - 0.06], [-w / 2, h, z - 0.06], MAT.UNI, [30, 24, 20])
    // la façade : la trappe à gauche, trois pondoirs à droite
    a.planches(-w / 2, -0.66, y0, h, z, C.boisClair, 0.17)
    a.planches(-0.36, w / 2, y0, 0.74, z, C.boisClair, 0.17)
    a.planches(-0.66, -0.36, 0.72, h, z, C.boisClair, 0.17)
    a.planches(-0.36, w / 2, 1.04, h, z, C.boisClair, 0.17)
    for (const s of [-1, 1]) a.dans((s * w) / 2, 0, 0, s * EST, () => a.planches(-d / 2, d / 2, y0, h + 0.1, 0, nuancer(C.boisClair, 0.92), 0.17))
    a.dans(0, 0, 0, PI, () => appentis(a, w, d, h, h + 0.32, n >= 3 ? MAT.TUILE : MAT.CHAUME, n >= 3 ? C.toit : C.chaume))
    for (let i = 0; i < 4; i++) madrier(m, [-0.34 + i * 0.39, 0.74, z], [-0.34 + i * 0.39, 1.04, z], 0.045, 0.045, C.bois)
    m.boite(0.24, 0.7, z + 0.05, 1.24, 0.05, 0.14, MAT.BOIS, C.bois, true)
    for (let i = 0; i < 3; i++) {
      const x = -0.145 + i * 0.39
      talus(m, R, x, 0.75, z, 0.17, 0.055, MAT.CHAUME, PAILLE, { seg: 9, rangs: 3, ez: 0.62 })
      for (let k = 0; k < 3; k++) meche(m, R, [x + (R() - 0.5) * 0.24, 0.77, z + 0.06], (R() - 0.5) * 2, 0.12, -0.7, FOIN[k])
      if (i !== 1) for (let k = 0; k < 2; k++) m.sphere(x - 0.03 + k * 0.06, 0.803, z + 0.035 + k * 0.012, 0.025, MAT.UNI, k ? [214, 184, 146] : [226, 208, 178], 7, 0.03)
    }
  })
  // la planche à tasseaux
  madrier(m, [-0.51, 0.02, d / 2 + 0.72], [-0.51, y0, d / 2 + 0.02], 0.2, 0.03, C.bois)
  for (let i = 1; i < 6; i++) {
    const u = i / 6
    madrier(m, [-0.6, 0.035 + (y0 - 0.02) * u, d / 2 + 0.72 - 0.7 * u], [-0.42, 0.035 + (y0 - 0.02) * u, d / 2 + 0.72 - 0.7 * u], 0.03, 0.022, C.boisSombre)
  }
  // l'écuelle, le grain jeté, les plumes
  tourner(m, 0.35, 0, d / 2 + 0.42, [[0.1, 0], [0.17, 0.06], [0.18, 0.09], [0.15, 0.08], [0, 0.05]], 11, MAT.UNI, (_, k) => (k < 0.09 && k > 0.045 ? [96, 112, 108] : C.argile))
  bribes(m, R, 0.1, 0.008, d / 2 + 0.6, 0.75, 46, [0.022, 0.016], [[216, 176, 92], [196, 150, 74]], { haut: 0.008 })
  bribes(m, R, 0, 0.012, d / 2 + 0.45, 1, 12, [0.09, 0.03], [[214, 196, 168], [150, 96, 56]], { haut: 0.03 })
  pailles(m, R, -0.1, 0.008, d / 2 + 0.3, 1.1, 46, 0.6)
}

/** l'abreuvoir de la cour, taillé d'un bloc, et le sol que les bêtes ont fait boue */
export function abreuvoir(a: Atelier, x: number, y: number, z: number, lac: number): void {
  const { m } = a
  const R = alea(7750)
  a.dans(x, y, z, lac, () => {
    cuve(m, 0, -0.06, 0, 1.15, 0.46, 0.46, 0.075, MAT.PIERRE, C.pierreClaire, 0.38)
    for (const s of [-1, 1]) m.boite(s * 0.42, -0.08, 0, 0.16, 0.1, 0.6, MAT.PIERRE, C.pierreSombre)
    bribes(m, R, 0.05, 0.004, 0.45, 0.75, 26, [0.2, 0.13], [[112, 88, 62], [124, 98, 70]], { ez: 0.45, haut: 0 })
    tourner(m, -0.75, 0, 0.12, [[0.09, 0], [0.12, 0.09], [0.13, 0.22], [0.115, 0.215], [0.1, 0.05], [0, 0.05]], 11, MAT.BOIS, (_, h) => (h > 0.06 && h < 0.1 ? C.boisSombre : C.bois))
  })
}

/** les ruches : des boudins de paille cousus en dôme, une pierre plate contre la pluie, la planche d'envol */
export function rucher(m: Maillage, x: number, zs: readonly number[], y: number): void {
  const R = alea(7760)
  const [z0, z1] = [zs[0] - 0.4, zs[zs.length - 1] + 0.4]
  for (const s of [-1, 1]) madrier(m, [x + s * 0.14, y + 0.265, z0], [x + s * 0.14, y + 0.265, z1], 0.22, 0.05, nuancer(C.bois, 0.9 + s * 0.08), { haut: [0, 1, 0] })
  for (const z of [z0 + 0.25, (z0 + z1) / 2, z1 - 0.25]) m.boite(x, y - 0.05, z, 0.42, 0.29, 0.16, MAT.PIERRE, nuancer(C.pierre, 0.9 + R() * 0.2))
  for (const z of zs) {
    const [k, g] = [0.94 + R() * 0.14, R() * 9]
    const nb = 7
    const l: [number, number][] = []
    // un profil par boudin : creux à la couture, plein au milieu
    for (let i = 0; i < nb; i++) {
      const u = (i + 0.5) / nb
      const r = 0.255 * k * Math.sqrt(Math.max(0, 1 - (u * 0.97) ** 3.2))
      l.push([r * 0.97, (i / nb) * 0.5 * k], [r + 0.02, ((i + 0.5) / nb) * 0.5 * k])
    }
    l.push([0, 0.52 * k])
    tourner(m, x, y + 0.29, z, l, 13, MAT.CHAUME, (a, h) => nuancer(meler(PAILLE, [168, 146, 104], doux(0.25, 0.5, h) * 0.5), 0.8 + (Math.round((h / k / 0.5) * nb * 2) % 2 ? 0.16 : -0.06) + sin(a * 9 + h * 40) * 0.05), { relief: (a, h) => flou(a * 1.5, h * 5, g) * 0.008 })
    m.dans(x, y + 0.79 * k + 0.005, z, R() * 3, () => madrier(m, [-0.15, 0.02, 0], [0.15, 0.03, 0.01], 0.26, 0.04, C.pierreSombre, { mat: MAT.ROCHE, ch: 0.012 }))
    // le trou de vol, noirci à la cire, et les butineuses qui se posent
    m.poutre([x - 0.24 * k, y + 0.345, z], [x - 0.285 * k, y + 0.345, z], 0.036, MAT.UNI, [34, 26, 20], 8)
    m.boite(x - 0.31, y + 0.29, z, 0.12, 0.016, 0.17, MAT.BOIS, C.boisClair)
    for (let i = 0; i < 6; i++) {
      const c: V3 = [x - 0.28 - R() * 0.22, y + 0.31 + R() * 0.32, z + (R() - 0.5) * 0.35]
      brin(m, c, [c[0] + 0.018, c[1] + 0.004, c[2] + (R() - 0.5) * 0.02], 0.006, i % 2 ? [150, 104, 40] : [70, 50, 28])
    }
  }
}

/** l'aire de battage : des dalles en couronnes, polies au centre par les sabots ; le blé, la paille, et de quoi les séparer */
export function aireBattue(a: Atelier, x: number, z: number, n: number, moisson: boolean, sol: (x: number, z: number) => number): void {
  const { m } = a
  const R = alea(7770 + n)
  const y = (u: number, v: number) => sol(u, v) + 0.012
  const mat = n >= 4 ? MAT.PIERRE : MAT.ROCHE
  const bords = [0.26, 0.62, 1.0, 1.36, 1.64]
  const dalle = (l: V3[], t: Teinte, u: number) => {
    // la dalle, son chanfrein, et le joint de terre qu'on laisse voir autour
    const c = l.reduce((s, p) => [s[0] + p[0] / l.length, 0, s[2] + p[2] / l.length] as V3, [0, 0, 0] as V3)
    const i = m.n
    for (const [k, e] of [[0.93, 0.03], [1, 0.002]]) for (const p of l) {
      const [px, pz] = [c[0] + (p[0] - c[0]) * k, c[2] + (p[2] - c[2]) * k]
      m.sommet([px, y(px, pz) + e, pz], e > 0.01 ? [0, 1, 0] : norm([p[0] - c[0], 0.5, p[2] - c[2]]), nuancer(t, e > 0.01 ? 1 : 0.62), px + u, pz + u * 1.7, mat)
    }
    const nb = l.length
    for (let k = 2; k < nb; k++) m.idx.push(i, i + k - 1, i + k)
    for (let k = 0; k < nb; k++) m.idx.push(i + k, i + ((k + 1) % nb), i + nb + ((k + 1) % nb), i + k, i + nb + ((k + 1) % nb), i + nb + k)
  }
  const at = (b: number, r: number): V3 => [x + sin(b) * r, 0, z + cos(b) * r]
  dalle(Array.from({ length: 9 }, (_, i) => at(i * 0.698, 0.24)), nuancer(C.pierreClaire, 1.05), 0)
  for (let k = 0; k < 4; k++) {
    const [r0, r1] = [bords[k] + 0.012, bords[k + 1] - 0.012]
    const nb = Math.round(((r0 + r1) * PI) / 0.46)
    const dec = R()
    const cuts = Array.from({ length: nb }, (_, i) => ((i + dec + (R() - 0.5) * 0.3) / nb) * TAU)
    for (let i = 0; i < nb; i++) {
      const j = 0.012 / r1
      const [b0, b1] = [cuts[i] + j, (i + 1 < nb ? cuts[i + 1] : cuts[0] + TAU) - j]
      const q = (r: number, b: number) => at(b, r + (R() - 0.5) * 0.02)
      dalle([q(r1, b0), q(r1, (b0 + b1) / 2), q(r1, b1), q(r0, b1), q(r0, b0)], nuancer(meler(C.pierreClaire, C.pierre, R() * 0.8), 0.88 + R() * 0.18 + (k < 2 ? 0.06 : 0)), R() * 5)
    }
  }
  // la bordure, ouverte aux deux bouts : on entre et l'on sort avec les bœufs
  for (let i = 0; i < 26; i++) {
    const b = (i / 26) * TAU
    if (Math.abs(sin(b)) > 0.82) continue
    const [px, , pz] = at(b, 1.76)
    m.dans(px, sol(px, pz), pz, b, () => madrier(m, [-0.19, 0.05 + R() * 0.03, 0], [0.19, 0.05 + R() * 0.03, (R() - 0.5) * 0.04], 0.2, 0.2, nuancer(C.pierre, 0.85 + R() * 0.3), { mat: MAT.ROCHE, ch: 0.03 }))
  }
  // le tribulum : des lames de silex serties sous deux planches relevées du nez
  a.dans(3.35, y(3.35, 3.35) + 0.03, 3.35, 0.3, () => {
    for (const s of [-1, 1]) {
      madrier(m, [s * 0.155, 0.05, -0.5], [s * 0.155, 0.05, 0.32], 0.3, 0.05, nuancer(C.bois, 0.95 + s * 0.08))
      madrier(m, [s * 0.155, 0.05, 0.31], [s * 0.155, 0.17, 0.56], 0.3, 0.05, nuancer(C.bois, 0.95 + s * 0.08))
    }
    for (const v of [-0.3, 0.2]) madrier(m, [-0.32, 0.095, v], [0.32, 0.095, v], 0.09, 0.05, C.boisSombre)
    for (const s of [-1, 1]) for (const v of [-0.3, 0.2]) cheville(m, [s * 0.2, 0.12, v], [0, 1, 0], 0.016, 0.014)
    fil(m, [[0, 0.19, 0.55, 0.014], [0.12, 0.05, 0.75, 0.013], [0.32, 0.015, 0.86, 0.013], [0.2, 0.015, 1.02, 0.012]], MAT.CHAUME, CORDE, 4)
    glene(m, R, 0.02, 0.12, -0.05, 0.13)
  })
  // la fourche plantée dans son reste de paille, le van d'osier
  const [fx, fz] = [4.42, 3.52]
  const f = y(fx, fz)
  m.dans(fx, f, fz, 0.7, () => {
    fil(m, [[0, 1.55, 0.3, 0.016], [0.01, 0.85, 0.16, 0.017], [0, 0.32, 0.06, 0.018]], MAT.BOIS, C.boisClair, 5)
    for (const s of [-1, 0, 1]) fil(m, [[0, 0.34, 0.065, 0.014], [s * 0.09, 0.2, 0.05, 0.012], [s * 0.11, -0.03, -0.02, 0.006]], MAT.BOIS, C.boisClair, 4)
  })
  m.dans(2.05, y(2.05, 3.5), 3.5, 0.5, () => {
    const i = m.n
    // le van : une coquille ouverte d'un côté, qui lance le grain et garde la paille dehors
    for (let j = 0; j <= 4; j++) for (let k = 0; k <= 10; k++) {
      const [b, q] = [-2.2 + k * 0.44, j / 4]
      m.sommet([sin(b) * 0.3 * q, 0.02 + 0.16 * q ** 3, cos(b) * 0.24 * q - 0.04], norm([-sin(b) * q, 1.1, -cos(b) * q]), nuancer(OSIER, 0.95 + ((j + k) % 2) * 0.18), b * 0.3, q * 0.4, MAT.CHAUME)
    }
    for (let j = 0; j < 4; j++) for (let k = 0; k < 10; k++) {
      const p = i + j * 11 + k
      m.idx.push(p, p + 11, p + 12, p, p + 12, p + 1)
    }
    fil(m, Array.from({ length: 11 }, (_, k) => [sin(-2.2 + k * 0.44) * 0.3, 0.18, cos(-2.2 + k * 0.44) * 0.24 - 0.04, 0.016]), MAT.BOIS, C.boisSombre, 4)
    talus(m, R, 0, 0.03, -0.02, 0.17, 0.06, MAT.UNI, [202, 162, 92], { seg: 9, rangs: 2 })
  })
  pailles(m, R, x, (u, v) => y(u, v) + 0.03, z, 1.5, moisson ? 150 : 60)
  if (!moisson) return
  // le blé battu, repoussé au bord ; la jonchée qu'on n'a pas encore foulée
  talus(m, R, 2.42, (u, v) => y(u, v) + 0.02, 3.12, 0.42, 0.25, MAT.UNI, [204, 162, 88], { seg: 14, rangs: 4, rug: 0.12 })
  bribes(m, R, 2.42, (u, v) => y(u, v) + 0.03, 3.12, 0.66, 60, [0.024, 0.017], [[220, 180, 96], [198, 154, 74]], { serre: 0.45, haut: 0.006 })
  for (let i = 0; i < 80; i++) {
    const [b, q] = [R() * TAU, 0.35 + R() * 1.05]
    const [u, v] = [x + sin(b) * q, z - 0.1 + cos(b) * q]
    meche(m, R, [u, y(u, v) + 0.035, v], b + EST + (R() - 0.5) * 0.9, 0.22 + R() * 0.14, 0.02 + R() * 0.12, FOIN[i % 4], 0.018 + R() * 0.02)
  }
}

/** un billon : la terre remontée à la houe, ronde au sommet, plus claire où elle sèche */
export function billon(m: Maillage, R: Alea, x0: number, l: number, z: number, sol: (x: number, z: number) => number): void {
  const g = R() * 30
  const nx = Math.round(l * 3.2)
  const coupe: [number, number][] = [[0.36, -0.03], [0.25, 0.07], [0.12, 0.155], [0, 0.172], [-0.12, 0.155], [-0.25, 0.07], [-0.36, -0.03]]
  const p = (i: number, j: number): V3 => {
    const x = x0 + (i / nx) * l
    const [d, h] = coupe[j]
    const e = i === 0 || i === nx ? 0.3 : 1 // les bouts s'affaissent
    return [x + (e < 1 ? (i ? 0.04 : -0.04) : 0), Math.max(0, sol(x, z)) * 0.5 + h * e * (1 + flou(x * 3.1, j * 0.9, g) * 0.22), z + d * (1 + flou(x * 2.3, j, g + 5) * 0.16)]
  }
  const base = m.n
  for (let j = 0; j < 7; j++)
    for (let i = 0; i <= nx; i++) {
      const [a, b, c, d] = [p(Math.max(0, i - 1), j), p(Math.min(nx, i + 1), j), p(i, Math.max(0, j - 1)), p(i, Math.min(6, j + 1))]
      const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]]
      const n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]])
      const q = p(i, j)
      const sec = doux(0.02, 0.17, coupe[j][1])
      m.sommet(q, n[1] < 0 ? [-n[0], -n[1], -n[2]] : n, nuancer(meler([82, 60, 42], [128, 98, 68], sec * 0.8), 0.95 + flou(q[0] * 5, j * 1.7, g) * 0.16), q[0], q[2], MAT.ENDUIT)
    }
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < nx; i++) {
      const k = base + j * (nx + 1) + i
      m.idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1)
    }
  // les mottes que la houe a laissées au pied
  for (let i = 0; i < 12; i++) {
    const x = x0 + R() * l
    const s = R() < 0.5 ? 1 : -1
    eclat(m, R, x, 0.02, z + s * (0.22 + R() * 0.14), 0.03 + R() * 0.035, MAT.ENDUIT, nuancer(HUMUS, 0.85 + R() * 0.35), 0.04, i % 2 ? 0.6 : 0)
  }
}

/** le grenadier de cour, taillé à hauteur de main : plusieurs brins, le feuillage luisant, les fleurs écarlates puis les fruits */
function grenadier(m: Maillage, R: Alea, saison: Saison3D): void {
  const t: V3 = saison === 'automne' ? [186, 156, 62] : saison === 'printemps' ? [122, 142, 64] : [98, 126, 58]
  for (let i = 0; i < 5; i++) {
    const b = i * 1.2566 + 0.3
    const [s, c] = [sin(b), cos(b)]
    const l = 0.62 + R() * 0.24
    const h = 1.45 + R() * 0.5
    tronc(m, [[s * 0.05, -0.2, c * 0.05, 0.075], [s * 0.16, 0.45, c * 0.12, 0.052], [s * l * 0.6, 1.0, c * l * 0.6, 0.036], [s * l, h, c * l, 0.014]], 6, 0.14, [132, 112, 90], 2, i)
    for (const e of [-1, 1]) fil(m, [[s * l * 0.6, 1.0, c * l * 0.6, 0.02], [s * l * 0.75 + c * e * 0.24, 1.32, c * l * 0.75 - s * e * 0.24, 0.012], [s * l * 0.8 + c * e * 0.4, 1.68, c * l * 0.8 - s * e * 0.4, 0.005]], MAT.BOIS, [126, 106, 84], 4)
    if (saison === 'hiver') continue
    houppier(m, [s * l * 0.95, h - 0.02, c * l * 0.95], [0.5, 0.42, 0.5], 46, 0.155, t, { bouquets: 5, large: 0.56, long: 1.3, monte: 0.12 })
    for (let k = 0; k < 3; k++) {
      const [e, g] = [R() * TAU, R() - 0.4]
      const q: V3 = [s * l * 0.95 + sin(e) * 0.44, h + g * 0.4, c * l * 0.95 + cos(e) * 0.44]
      // la fleur : un calice de cire et ses pétales froissés ; le fruit : la couronne en bas
      if (saison !== 'automne') for (const u of [0, 1.57]) rameau(m, [q[0], q[1] - 0.05, q[2]], [sin(e) * 0.5, 0.86, cos(e) * 0.5], [cos(u + e), 0.2, sin(u + e)], 0.1, 0.1, 'boutons', nuancer([196, 58, 36], 0.85 + R() * 0.3), () => [0, 1, 0], 0)
      else {
        m.sphere(q[0], q[1] - 0.12, q[2], 0.05, MAT.UNI, nuancer(meler([142, 58, 40], [170, 120, 58], R() * 0.45), 0.85 + R() * 0.25), 7)
        fil(m, [[q[0], q[1] - 0.16, q[2], 0.01], [q[0], q[1] - 0.19, q[2], 0.02]], MAT.UNI, [118, 58, 36], 5)
      }
    }
  }
}

/** l'olivier du verger : plus jeune que ceux des collines, déjà tors */
function olivier(m: Maillage, R: Alea, saison: Saison3D): void {
  const gris: Teinte = [138, 126, 106]
  tronc(m, [[0, -0.25, 0, 0.36], [0.03, 0.08, 0.02, 0.26], [0.12, 0.42, 0.06, 0.2], [0.02, 0.78, 0.13, 0.18], [-0.1, 1.0, 0.06, 0.14]], 10, 0.22, [...gris], 2)
  const B: V3[] = [[-0.82, 1.95, 0], [0.8, 1.92, 0.12], [0.1, 2.2, -0.58], [0, 2.1, 0.62]]
  B.forEach((b, i) => tronc(m, [[-0.06, 0.92, 0.06, 0.12], [b[0] * 0.45, 1.3, b[2] * 0.5 + 0.04, 0.085], [...b, 0.025]], 6, 0.15, [...gris], 2, i))
  const t: V3 = saison === 'hiver' ? [138, 144, 118] : [152, 158, 118]
  for (const [x, y, z, k] of [...B.map(([x, y, z], i) => [x, y + 0.14, z, 0.92 + i * 0.05]), [-0.05, 2.5, 0.02, 1.12]])
    avec(m, R, () => houppier(m, [x, y, z], [0.68, 0.46, 0.68], 78, 0.2, [t[0] * k, t[1] * k, t[2] * k], { bouquets: 6, large: 0.55, long: 1.35, monte: 0.15, clair: 1.12 }))
}

/** le verger : ce qui pousse ici depuis toujours, un arbre de chaque, avec ce qu'il faut pour le cueillir */
export function verger(a: Atelier, z: number, saison: Saison3D, sol: (x: number, z: number) => number): void {
  const { m } = a
  const E: [Essence, number, number][] = [['figuier', 0.1, 0.86], ['grenadier', 2.2, 0.92], ['olivier', 4.3, 0.8]]
  E.forEach(([e, x, k], i) => {
    const R = alea(7780 + i)
    a.dans(x, 0, z, 0.6 + i * 1.7, () => avec(m, R, () => (e === 'grenadier' ? grenadier(m, R, saison) : e === 'olivier' ? olivier(m, R, saison) : dresser(m, e, saison))), k)
    // la cuvette d'arrosage : un bourrelet de terre, un paillis, trois pierres
    const g = i * 3
    tourner(m, x, -0.02, z, [[0.66, 0], [0.5, 0.05], [0.36, 0.015], [0, 0.03]], 18, MAT.ENDUIT, (b, h) => nuancer(meler([74, 58, 42], [104, 84, 60], doux(0.02, 0.05, h)), 0.94 + flou(b * 3, h * 30, g) * 0.2), { relief: (b, h) => flou(cos(b) * 2.4, sin(b) * 2.4 + h * 9, g) * 0.13 })
    pailles(m, R, x, 0.03, z, 0.4, 16)
    for (let j = 0; j < 4; j++) eclat(m, R, x + sin(j * 1.7 + g) * 0.6, 0.02, z + cos(j * 1.7 + g) * 0.6, 0.08 + R() * 0.05, MAT.ROCHE, nuancer(C.pierreSombre, 0.9 + R() * 0.2), 0.05, 0.75)
  })
  const cueille = saison === 'automne' || saison === 'ete'
  const R = alea(7790)
  // l'échelle contre le figuier, et le panier au pied, doublé de feuilles
  echelle(m, [-0.52, 0, z + 0.72], [-0.12, 1.55, z + 0.1], 0.34, 6)
  const panier = (x: number, zz: number, t: V3, t2: V3, nb: number, r: number, k: number) => {
    const y = sol(x, zz)
    tourner(m, x, y, zz, [[0.12 * k, 0], [0.18 * k, 0.1 * k], [0.2 * k, 0.21 * k], [0.215 * k, 0.225 * k], [0.18 * k, 0.21 * k], [0.15 * k, 0.12 * k], [0, 0.12 * k]], 13, MAT.CHAUME, (b, h) => nuancer(OSIER, 0.86 + (Math.round(b * 4 + h * 40) % 2) * 0.2), { relief: (b, h) => sin(b * 13 + h * 90) * 0.004 })
    fil(m, Array.from({ length: 7 }, (_, i) => [x + cos((i / 6) * PI) * 0.2 * k, y + (0.2 + sin((i / 6) * PI) * 0.2) * k, zz, 0.011]), MAT.BOIS, C.boisSombre, 4)
    if (cueille) for (let i = 0; i < nb; i++) m.sphere(x + cos(i * 2.4) * (0.15 - r) * Math.sqrt(i / nb) * 1.2 * k, y + (0.2 - i * 0.003) * k, zz + sin(i * 2.4) * (0.15 - r) * Math.sqrt(i / nb) * 1.2 * k, r * k, MAT.UNI, nuancer(meler(t, t2, R() * 0.7), 0.8 + R() * 0.35), 5)
  }
  panier(0.42, z + 0.78, [62, 40, 56], [104, 112, 62], 12, 0.036, 1)
  panier(2.95, z + 0.45, [146, 56, 40], [168, 122, 62], 7, 0.05, 1.05)
  if (saison === 'automne') {
    // la récolte des olives : le drap sous l'arbre, la gaule, les fruits déjà tombés
    nappe(m, [[3.35, sol(3.35, z + 0.95) + 0.03, z + 0.95], [5.3, sol(5.3, z + 0.95) + 0.03, z + 0.95], [5.2, sol(5.2, z - 0.8) + 0.03, z - 0.8], [3.4, sol(3.4, z - 0.8) + 0.03, z - 0.8]], 12, 10, MAT.TISSU, (u, v) => nuancer([206, 188, 150], 0.92 + flou(u * 7, v * 6, 3) * 0.1), { relief: (u, v) => 0.025 + flou(u * 6, v * 6, 2) * 0.03 })
    for (let i = 0; i < 60; i++) {
      const [u, v] = [3.5 + R() * 1.65, z - 0.65 + R() * 1.45]
      m.sphere(u, sol(u, v) + 0.075, v, 0.017, MAT.UNI, i % 3 ? [58, 52, 58] : [96, 104, 58], 4)
    }
    fil(m, [[5.35, 0.02, z + 0.3, 0.014], [4.9, 1.5, z - 0.1, 0.01], [4.6, 2.3, z - 0.3, 0.006]], MAT.BOIS, C.boisClair, 4)
  }
}

/** le fouloir : la cuve où l'on danse, le bec, la jarre à demi enterrée qui reçoit le moût */
export function fouloir(a: Atelier, x: number, z: number, saison: Saison3D): void {
  const { m } = a
  const R = alea(7800)
  const plein = saison === 'automne'
  const mout: Teinte = [92, 36, 52]
  a.dans(x, 0, z, EST, () => {
    m.boite(0, -0.1, -0.05, 1.5, 0.24, 1.05, MAT.MOELLON, C.pierre)
    cuve(m, 0, 0.13, -0.05, 1.3, 0.86, 0.4, 0.09, MAT.PIERRE, C.pierreClaire, plein ? 0.27 : 0.12, plein ? mout : [122, 104, 84], 0.8)
    // la tache qui ne part plus : trois vendanges ont bruni le bec et la pierre dessous
    madrier(m, [0, 0.27, 0.36], [0, 0.24, 0.6], 0.17, 0.1, meler(C.pierreClaire, mout, 0.35), { mat: MAT.PIERRE, ch: 0.02 })
    m.quad([-0.035, 0.293, 0.61], [0.035, 0.293, 0.61], [0.035, 0.322, 0.37], [-0.035, 0.322, 0.37], MAT.UNI, nuancer(mout, 0.7))
    patine(m, -0.3, 0.3, 0.14, 0.5, 0.395, 6, 4, MAT.PIERRE, (u, v) => meler(C.pierreClaire, mout, 0.42 * doux(0.28, 0.04, Math.abs(u) + flou(u * 9, v * 4, 1) * 0.06)))
    if (plein) {
      m.poutre([0, 0.29, 0.6], [0, 0.12, 0.68], 0.014, MAT.UNI, mout, 5)
      for (let i = 0; i < 70; i++) m.sphere((R() - 0.5) * 1.05, 0.405 + R() * 0.02, -0.05 + (R() - 0.5) * 0.6, 0.026, MAT.UNI, nuancer([88, 42, 68], 0.7 + R() * 0.6), 4)
    }
    tourner(m, 0, -0.35, 0.86, [[0.12, 0], [0.24, 0.16], [0.27, 0.34], [0.2, 0.46], [0.17, 0.5], [0.21, 0.54], [0.19, 0.56], [0.13, 0.53], [0, 0.5]], 16, MAT.UNI, (b, h) => (h < 0.52 && h > 0.495 ? (plein ? mout : [44, 34, 30]) : nuancer(C.argile, 0.9 + flou(b * 2, h * 9, 1) * 0.12)), { fin: 1 })
    // les perches où l'on se tient pour fouler, et leurs cordes
    for (const s of [-1, 1]) {
      madrier(m, [s * 0.72, -0.1, -0.38], [s * 0.7, 1.75, -0.38], 0.09, 0.09, C.bois)
      brelage(m, [s * 0.7, 1.66, -0.38], [0, 1, 0], 0.07, 3)
      fil(m, [[s * 0.32, 1.67, -0.38, 0.011], [s * 0.3, 1.15, -0.36, 0.011], [s * 0.31, 1.08, -0.36, 0.017]], MAT.CHAUME, CORDE, 4)
    }
    m.poutre([-0.86, 1.68, -0.38], [0.86, 1.68, -0.38], 0.042, MAT.BOIS, C.boisClair, 7)
    // la hotte du vendangeur
    tourner(m, 0.98, 0, 0.34, [[0.13, 0], [0.18, 0.2], [0.23, 0.44], [0.245, 0.45], [0.21, 0.42], [0, plein ? 0.4 : 0.2]], 13, MAT.CHAUME, (b, h) => nuancer(OSIER, 0.85 + (Math.round(b * 4 + h * 34) % 2) * 0.2), { relief: (b, h) => sin(b * 13 + h * 80) * 0.004 })
    if (plein) for (let i = 0; i < 16; i++) m.sphere(0.98 + cos(i * 2.4) * 0.045 * Math.sqrt(i), 0.43 - i * 0.002, 0.34 + sin(i * 2.4) * 0.045 * Math.sqrt(i), 0.036, MAT.UNI, nuancer([84, 42, 70], 0.7 + R() * 0.6), 5)
  })
}

/** une jarre à provisions : panse cordée, col lissé au doigt, l'huile ou le vin qui a coulé */
export function pithos(m: Maillage, R: Alea, x: number, y: number, z: number, k: number, coule: Teinte = [84, 74, 36]): void {
  const t = nuancer([C.argile, P.terre, P.rose][Math.floor(R() * 3)], 0.85 + R() * 0.2)
  const g = R() * 9
  tourner(m, x, y, z, [[0.07, 0], [0.13, 0.13], [0.165, 0.3], [0.15, 0.44], [0.085, 0.54], [0.08, 0.58], [0.11, 0.61], [0.1, 0.625], [0.06, 0.6], [0, 0.59]].map(([r, h]) => [r * k, h * k]), 12, MAT.UNI, (b, h) => {
    const u = h / k
    if (u > 0.585 && u < 0.605) return [46, 38, 30]
    const bande = (u > 0.27 && u < 0.32) || (u > 0.42 && u < 0.45) ? 0.72 : 1
    return meler(nuancer(t, bande * (0.94 + flou(b * 3, u * 9, g) * 0.08)), coule, 0.6 * doux(0.45, 0.75, flou(b * 2.2, u * 1.2, g + 2) * 0.5 + 0.5) * doux(0.2, 0.55, u))
  }, { fin: 2 })
  for (const s of [0, PI]) fil(m, [[x + cos(s + g) * 0.08 * k, y + 0.57 * k, z + sin(s + g) * 0.08 * k, 0.014 * k], [x + cos(s + g) * 0.15 * k, y + 0.54 * k, z + sin(s + g) * 0.15 * k, 0.015 * k], [x + cos(s + g) * 0.15 * k, y + 0.43 * k, z + sin(s + g) * 0.15 * k, 0.014 * k]], MAT.UNI, nuancer(t, 0.92), 5)
}
