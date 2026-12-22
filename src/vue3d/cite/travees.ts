/*
 * ═════════════════════════ LE REVERS DES MURS ═════════════════════════
 *
 * Côté ville, une muraille n'est pas un mur nu : c'est le fond de cour de toute
 * la garnison. On y adosse des auvents, des jarres, un autel, une treille ; un
 * pan sur huit est en réfection. Chaque travée va d'un pilastre à l'autre et
 * tient dans une main de profondeur : au-delà passent les gens.
 */

import { C, hex, MAT, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import { R_MUR } from '../terrain'
import { cos, meler, nuancer, P, PI, sin } from './commun'
import { de, type Macon } from './macon'
import { DEDANS, ecart, LEVRE, PASU, POTERNE, presDe } from './murs'
import { ecaille, type Nappe } from './parement'
import { brin, feuilleFiguier, pot, rosace } from './sculpture'

const R = R_MUR
/** la demi-largeur utile d'une travée */
const L = 1.85
const OCRE = hex('#cda468')

/** quatre pans pleins de suite, loin des tours, des marches et des baies */
export function libre(k: Macon, i: number): boolean {
  const { plan } = k
  const x = (i + 2) * PASU
  const d = 2 * PASU
  return (
    ecart(x, 0) > d + 0.19 &&
    presDe(k.breches, x) - d > LEVRE &&
    plan.guets.every((g) => ecart(g.a, x) * R > d * R + g.w / 2 - 0.05) &&
    plan.volees.every((v) => ecart(x, (v.a0 + v.a2) / 2) > d + (v.a2 - v.a0) / 2 + 0.004) &&
    plan.galeries.every(([a, b]) => ecart(x, (a + b) / 2) > d + (b - a) / 2) &&
    (plan.poterne === null || ecart(x, POTERNE) > d + PASU)
  )
}

type Sorte = 'auvent' | 'jarres' | 'chantier' | 'armes' | 'treille' | 'bois' | 'lingerie' | 'autel'
/** ce que chaque travée abrite, dans l'ordre du tour : deux voisines ne se ressemblent jamais */
const SUITE: Sorte[] = ['auvent', 'treille', 'jarres', 'armes', 'lingerie', 'chantier', 'autel', 'bois']
export const sorteDe = (i: number): Sorte => SUITE[Math.floor(((i / 4) * 5) % 8)]

/** habille la travée qui part du pan `i` ; à n'appeler qu'en dernier, ses objets tirent au sort */
export function travee(k: Macon, i: number): void {
  const { a, n } = k
  const x = (i + 2) * PASU
  const socle = [0, 0, 0, 0.09, 0.12][n]
  // le repère de la cour : le mur derrière soi, +z vers la ville
  k.auMur(x, 0, () => a.dans(0, 0, -k.plan.e - socle, PI, () => GESTES[sorteDe(i)](k, i)))
}

/**
 * Au hameau, le dessous du chemin de ronde sert de grange : on y pend, on y
 * adosse ce qui craint la pluie. Le mur est derrière soi, les poteaux à une
 * brasse et demie devant.
 */
export function sousRonde(k: Macon, i: number): void {
  const { m, a } = k
  const h = k.plan.h
  const z = 1.6
  const pend = (x: number, y: number) => k.perche([x, h - 0.1, z + 0.05], [x, y, z + 0.1], 0.008, C.chaume, 3, MAT.CHAUME)
  k.auMur((i + 2) * PASU, 0, () => a.dans(0, 0, 0, PI, () => {
    const s = Math.floor(((i / 4) * 3) % 5)
    if (s === 0) {
      // des pieux de rechange, appointés d'avance, et le billot où on les taille
      for (let j = 0; j < 7; j++) k.pieu(-1.3 + j * 0.17, -0.05, z + 0.44 + de(i, j) * 0.1, 0.055, 1.7 + de(i, j + 9) * 0.35, 0.22, 0.008, nuancer(j % 3 ? C.boisClair : P.boisGris, 0.8 + de(i, j + 20) * 0.35), (de(i, j + 30) - 0.5) * 0.2, -0.36, 6)
      m.tour(0.6, 0, z + 0.15, [[0.25, 0], [0.23, 0.08], [0.22, 0.42], [0, 0.42]], 11, MAT.BOIS, C.bois)
      m.poutre([0.62, 0.4, z + 0.16], [0.86, 0.86, z + 0.3], 0.02, MAT.BOIS, C.boisClair, 5)
      m.boite(0.6, 0.4, z + 0.13, 0.05, 0.1, 0.2, MAT.BRONZE, C.bronze)
      m.dePres(() => { for (let j = 0; j < 14; j++) m.boite(0.3 + de(i, j + 40) * 1, 0, z + de(i, j + 60) * 0.5, 0.05 + de(i, j + 80) * 0.06, 0.012, 0.03, MAT.BOIS, nuancer(C.boisClair, 1.1)) })
    } else if (s === 1) {
      // des peaux qui sèchent, tendues à la corde
      for (let j = 0; j < 3; j++) {
        const [x, l, y] = [-1.1 + j * 0.95, 0.62 + de(i, j) * 0.16, 0.95 + de(i, j + 5) * 0.2]
        const t = [hex('#8a6240'), hex('#a88a62'), hex('#6b5038')][(j + i) % 3]
        const c = m.sommet([x, h - 0.2 - y * 0.45, z + 0.17], [0, 0, 1], t, 0, 0, MAT.TISSU)
        const bord: [number, number][] = [[-0.5, 0], [-0.4, -0.3], [-0.56, -0.7], [-0.3, -0.74], [-0.1, -1], [0.12, -0.97], [0.3, -0.76], [0.55, -0.68], [0.41, -0.3], [0.5, 0], [0.16, -0.05], [-0.15, -0.04]]
        bord.forEach(([u, v]) => m.sommet([x + u * l, h - 0.2 + v * y, z + 0.12], [u * 0.6, 0, 0.85], nuancer(t, 0.8), u, v, MAT.TISSU))
        for (let q = 0; q < 12; q++) m.idx.push(c, c + 1 + q, c + 1 + ((q + 1) % 12))
        for (const q of [-1, 1]) pend(x + q * l * 0.48, h - 0.22)
      }
    } else if (s === 2) {
      // les vivres : jarres au frais, tresses d'oignons à la poutre
      jarre(k, -1.2, z - 0.1, 0.95, ARGILES[i % 4], i)
      jarre(k, -0.55, z + 0.02, 0.72, ARGILES[(i + 1) % 4], i + 1, false)
      a.panier(0.15, z + 0.1, 1.1, hex('#c08a3a'))
      a.sacs(0.95, z, 3)
      for (let j = 0; j < 4; j++) {
        const x = -0.2 + j * 0.42
        const l = 0.45 + de(i, j) * 0.3
        pend(x, h - 0.2 - l)
        for (let q = 0; q < 6; q++) m.sphere(x + (q % 2 ? 0.03 : -0.03), h - 0.24 - (q * l) / 6, z + 0.12, 0.042, MAT.ENDUIT, nuancer(j % 2 ? hex('#b9764a') : P.creme, 0.85 + de(i * 3 + j, q) * 0.25), 6)
      }
    } else if (s === 3) {
      // le poste de garde : boucliers à la poutre, lances en faisceau, un banc
      for (let j = 0; j < 3; j++) k.bouclier(-1.1 + j * 0.72, h - 0.62, z + 0.1, 0.27, 1, [P.rouge, P.ocre, P.bleu][(j + i) % 3], i + j)
      for (let j = 0; j < 4; j++) {
        const x = 0.95 + j * 0.13
        m.poutre([x, 0, z + 0.4], [x + 0.03, 1.9, z + 0.04], 0.017, MAT.BOIS, C.boisClair, 5)
        m.poutre([x + 0.03, 1.9, z + 0.04], [x + 0.034, 2.12, z], 0.036, MAT.BRONZE, C.bronze, 4, 0.004)
      }
      m.boite(-0.4, 0.36, z + 0.25, 1.3, 0.07, 0.28, MAT.BOIS, C.bois, true)
      for (const q of [-1, 1]) m.boite(-0.4 + q * 0.5, 0, z + 0.25, 0.09, 0.36, 0.24, MAT.BOIS, C.boisSombre)
      pot(m, 0.1, 0.43, z + 0.25, [[0.05, 0], [0.09, 0.06], [0.06, 0.14], [0.075, 0.17]], 9, MAT.ENDUIT, hex('#b0683f'))
    } else {
      // des claies d'osier pour boucher la prochaine brèche, une corde lovée au poteau
      for (const [x, p] of [[-0.9, 0.42], [-0.35, 0.3]]) a.dans(x, 0, z + p, 0, () => {
        const f = (u: number, y: number, e: number): V3 => [u, y, e - y * 0.2]
        for (let q = 0; q < 6; q++) k.perche(f(-0.55 + q * 0.22, -0.02, 0), f(-0.55 + q * 0.22, 1.42, 0), 0.02, C.bois, 4)
        for (let q = 0; q < 10; q++) for (let v = 0; v < 5; v++) {
          const o = (q + v) % 2 ? 0.026 : -0.026
          k.perche(f(-0.58 + v * 0.232, 0.1 + q * 0.13, o), f(-0.33 + v * 0.232, 0.1 + q * 0.13, -o), 0.03, nuancer(hex('#a08250'), 0.75 + de(q, v + i) * 0.4), 3, MAT.CHAUME)
        }
      })
      for (let q = 0; q < 5; q++) m.dePres(() => brin(m, Array.from({ length: 9 }, (_, v): V3 => [0.75 + cos((v / 8) * 2 * PI) * (0.17 + q * 0.012), h - 0.55 + sin((v / 8) * 2 * PI) * (0.24 + q * 0.012), z + 0.1 + q * 0.02]), () => 0.016, 5, MAT.CHAUME, nuancer(C.chaume, 0.85 + (q % 2) * 0.15), 2))
      a.panier(1.25, z + 0.1, 0.9)
    }
  }))
}

/** la face du mur dans ce repère, qui se creuse avec le tour de la ville */
const mur = (k: Macon): Nappe => {
  const socle = [0, 0, 0, 0.09, 0.12][k.n]
  const r = R - k.plan.e
  return (u, y, e) => [u, y, -socle + (u * u) / (2 * r) + e]
}
/** la teinte du mur, là où l'enduit se soulève */
const enduit = (k: Macon): Teinte => (k.n >= 4 ? OCRE : k.p.clair)

// ── ce qu'on y pose ─────────────────────────────────────────────────────────

/** une toile tendue du mur à deux perches : elle creuse, ses lés alternent, son bord pend en festons */
export function toile(k: Macon, x0: number, x1: number, y0: number, y1: number, z1: number, t: Teinte, t2: Teinte, g: number, z0 = -0.05): void {
  const { m } = k
  const [NU, NV] = [Math.max(4, Math.round((x1 - x0) / 0.3)), 4]
  const p = (i: number, j: number): V3 => {
    const [u, v] = [i / NU, j / NV]
    const creux = sin(PI * v) * 0.13 + sin(PI * u) * 0.1 * v + (i % 2) * 0.012
    return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v - creux, z0 + (z1 - z0) * v]
  }
  const pose = (q: [V3, V3, V3, V3], c: Teinte, e: [number, number, number, number]) => m.panneau(q, [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], [0, 0.93, 0.35], MAT.TISSU, c, e)
  for (let i = 0; i < NU; i++) {
    const c = nuancer(i % 2 ? t : t2, 0.88 + de(g, i) * 0.14)
    for (let j = 0; j < NV; j++) pose([p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)], c, [0, 0, 0, 0])
    // le feston
    const [a, b] = [p(i, NV), p(i + 1, NV)]
    const s = (x0 - x1) / NU / 2
    m.panneau([[a[0], a[1] - 0.16, a[2] + 0.01], [b[0], b[1] - 0.16, b[2] + 0.01], b, a], [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]], [0, 0.2, 1], MAT.TISSU, nuancer(c, 0.95), [30, 30, 0, 0])
    const o = m.sommet([a[0], a[1] - 0.16, a[2] + 0.01], [0, 0.2, 1], c, 0, 0, MAT.TISSU, 30)
    m.sommet([a[0] - s, a[1] - 0.25, a[2] + 0.01], [0, 0.2, 1], nuancer(c, 0.8), 0.1, 0.1, MAT.TISSU, 45)
    m.sommet([b[0], b[1] - 0.16, b[2] + 0.01], [0, 0.2, 1], c, 0.2, 0, MAT.TISSU, 30)
    m.idx.push(o, o + 1, o + 2)
  }
  k.perche(p(0, 0), p(NU, 0), 0.03, C.boisSombre, 5)
  k.perche([x0 - 0.12, y1 + 0.005, z1], [x1 + 0.12, y1 + 0.005, z1], 0.03, C.bois, 5)
}
const perches = (k: Macon, xs: number[], y: number, z: number, t: Teinte = C.bois) => {
  for (const x of xs) {
    k.pieu(x, -0.1, z, 0.045, y + 0.12, 0.04, 0.03, t, 0, 0, 7)
    // la ligature
    k.m.tour(x, y - 0.06, z, [[0.045, 0], [0.062, 0.03], [0.062, 0.09], [0.045, 0.12]], 7, MAT.CHAUME, C.chaume)
  }
}

/** une grande jarre : pied étroit, épaule ronde, bandes et lignes ondées */
function jarre(k: Macon, x: number, z: number, h: number, t: Teinte, g: number, couverte = true): void {
  const { m } = k
  const q = h / 1.05
  pot(m, x, 0, z, [[0.13 * q, 0], [0.2 * q, 0.16 * q], [0.31 * q, 0.48 * q], [0.31 * q, 0.7 * q], [0.2 * q, 0.9 * q], [0.17 * q, 0.95 * q], [0.23 * q, 1.0 * q], [0.22 * q, 1.03 * q]], 13, MAT.ENDUIT, t)
  if (couverte) m.tour(x, 1.01 * q, z, [[0.23 * q, 0], [0.22 * q, 0.03], [0.05 * q, 0.06], [0.05 * q, 0.1], [0, 0.11]], 11, MAT.BOIS, C.boisClair)
  else m.tour(x, 0.98 * q, z, [[0.19 * q, 0], [0, 0.005]], 9, MAT.UNI, C.noir)
  m.dePres(() => {
    for (const y of [0.36, 0.62, 0.8]) {
      const r = (y < 0.5 ? 0.268 : y < 0.7 ? 0.322 : 0.265) * q
      pot(m, x, y * q, z, [[r - 0.006, 0], [r + 0.012, 0.022], [r - 0.006, 0.045]], 13, MAT.ENDUIT, nuancer(t, 0.78), 1)
    }
    for (let i = 0; i < 3; i++) {
      const w = i * 2.094 + de(g, 3)
      const [c, s] = [cos(w), sin(w)]
      brin(m, [[x + c * 0.19 * q, 0.93 * q, z + s * 0.19 * q], [x + c * 0.33 * q, 0.93 * q, z + s * 0.33 * q], [x + c * 0.31 * q, 0.74 * q, z + s * 0.31 * q]], () => 0.022, 5, MAT.ENDUIT, nuancer(t, 0.92), 2)
    }
  })
}
const ARGILES: Teinte[] = [hex('#b0683f'), hex('#a8764c'), hex('#96583a'), hex('#b98a5e')]

/** trois boucliers et leurs lances contre le mur */
function pan(k: Macon, x: number, y: number, r: number, g: number): void {
  k.a.dans(x, y, 0, 0, () => k.bouclier(0, 0, mur(k)(x, y, 0)[2] + 0.02, r, 1, [P.rouge, P.bleu, P.ocre, P.creme][Math.floor(de(g, 1) * 4)], g))
}
/** le râtelier du chemin de ronde, retourné vers la cour */
const ratelier = (k: Macon, x: number, z: number) => k.a.dans(x, 0, z, PI, () => k.ratelier(0, 0, 0))

const GESTES: Record<Sorte, (k: Macon, i: number) => void> = {
  auvent: (k, i) => {
    const { m, a } = k
    const [t, t2] = [[P.rouge, P.creme], [P.bleu, P.creme], [P.ocre, hex('#b9a27a')]][Math.floor(de(i, 5) * 3)]
    const [x0, x1] = [-1.65, 1.2 + de(i, 6) * 0.4]
    // au bourg la ronde est basse : la toile s'accroche sous ses consoles
    const y0 = Math.min(2.45, k.plan.h - 0.72)
    toile(k, x0, x1, y0, 1.92, 1.02, t, t2, i)
    perches(k, [x0, (x0 + x1) / 2, x1], 1.92, 1.02)
    for (const x of [x0, x1]) k.perche([x, 1.92, 1.02], [x, y0 - 0.05, -0.06], 0.026, C.bois, 5)
    // dessous, on dort, on boit, on fourbit
    m.boite(-0.95, 0, 0.42, 1.25, 0.05, 0.62, MAT.CHAUME, P.chaume)
    m.dePres(() => {
      m.boite(-0.95, 0.05, 0.42, 1.12, 0.05, 0.54, MAT.TISSU, nuancer(P.terre, 0.8))
      m.sphere(-1.42, 0.15, 0.42, 0.13, MAT.TISSU, P.creme, 8, 0.08)
      m.sphere(-0.7, 0.1, 0.42, 0.3, MAT.TISSU, nuancer(t, 0.75), 9, 0.07)
    })
    k.banc(0.55, 0, 0.32)
    a.panier(0.1, 0.72, 0.9, [150, 128, 70])
    jarre(k, 1.42, 0.38, 0.86, ARGILES[i % 4], i, false)
    pan(k, -0.2, 1.42, 0.27, i)
    pan(k, 0.6, 1.5, 0.27, i + 1)
    m.dePres(() => {
      // des outres et des oignons pendus à la perche
      for (const [x, c] of [[-0.55, hex('#6b4a30')], [0.85, hex('#7d5a3a')]] as const) {
        m.poutre([x, 1.92, 1.02], [x, 1.68, 1.02], 0.008, MAT.CHAUME, C.chaume, 3)
        m.sphere(x, 1.52, 1.02, 0.1, MAT.TISSU, c, 8, 0.17)
      }
      for (let j = 0; j < 7; j++) m.sphere(0.32 + (j % 2) * 0.05, 1.8 - j * 0.045, 1.02, 0.035, MAT.UNI, nuancer(hex('#b98448'), 0.8 + de(j, i) * 0.4), 5)
    })
  },
  jarres: (k, i) => {
    const { m, a } = k
    // les jarres du siège : l'huile, le grain, l'eau contre le feu
    for (let j = 0; j < 5; j++) {
      const x = -1.5 + j * 0.74 + (de(i, j) - 0.5) * 0.08
      jarre(k, x, 0.36 + de(i, j + 8) * 0.08, 0.92 + de(i, j + 12) * 0.32, ARGILES[Math.floor(de(i, j + 4) * 4)], i * 7 + j, de(i, j + 20) < 0.6)
    }
    for (let j = 0; j < 4; j++) a.amphore(-1.2 + j * 0.62 + de(i, j + 30) * 0.12, 0.82 + de(i, j + 34) * 0.08, 0.62 + de(i, j + 38) * 0.2)
    // une planche sur corbeaux, et la vaisselle dessus
    m.boite(0, 1.5, 0.12, 3.1, 0.05, 0.3, MAT.BOIS, C.bois, true)
    for (const x of [-1.3, 0, 1.3]) m.poutre([x, 1.2, -0.08], [x, 1.5, 0.2], 0.03, MAT.BOIS, C.boisSombre, 5)
    m.dePres(() => {
      for (let j = 0; j < 9; j++) {
        const [x, r] = [-1.35 + j * 0.33, 0.055 + de(i, j + 50) * 0.04]
        const h = 0.12 + de(i, j + 60) * 0.18
        pot(m, x, 1.55, 0.12, [[r * 0.6, 0], [r * 1.2, h * 0.35], [r, h * 0.7], [r * 0.5, h * 0.86], [r * 0.75, h]], 8, MAT.ENDUIT, ARGILES[Math.floor(de(i, j + 70) * 4)], 1)
      }
    })
    if (de(i, 90) < 0.6) a.panier(1.62, 0.85, 1.1, C.chaume)
  },
  chantier: (k, i) => {
    const { m, a } = k
    const f = mur(k)
    const h = k.plan.h
    // la réfection : l'enduit est piqué, la brique neuve attend au pied
    if (k.n >= 4) m.dePres(() => ecaille(m, f, 0.1, 2.75, 1.5, 1.05, i, enduit(k)))
    const [y1, y2] = [h * 0.36, h * 0.66]
    for (const x of [-1.6, 0, 1.6]) for (const z of [0.28, 0.98]) k.pieu(x + (de(i, x + z) - 0.5) * 0.08, -0.1, z, 0.05, h - 0.35 + de(i, x * 3 + z) * 0.4, 0.05, 0.035, nuancer(C.boisClair, 0.85 + de(i, x + 9) * 0.2), (de(i, x - z) - 0.5) * 0.12, 0, 7)
    for (const y of [y1, y2]) {
      for (const z of [0.28, 0.98]) k.perche([-1.85, y - 0.05, z], [1.85, y - 0.03, z], 0.04, C.bois, 6)
      for (const x of [-1.6, 0, 1.6]) k.perche([x, y - 0.01, -0.1], [x, y, 1.1], 0.035, C.boisSombre, 5)
      for (let j = 0; j < 4; j++) m.boite(-0.1 + (de(i, j + y) - 0.5) * 0.3, y + 0.03, 0.32 + j * 0.2, 3.3, 0.04, 0.185, MAT.BOIS, nuancer(de(i, j + y * 3) < 0.4 ? P.boisGris : C.boisClair, 0.82 + de(i, j + 5) * 0.25), true)
    }
    k.perche([-1.6, 0.1, 1.0], [0, y1, 1.0], 0.032, C.boisSombre, 5)
    k.perche([1.6, y1, 1.0], [0, y2, 1.0], 0.032, C.boisSombre, 5)
    a.dans(1.25, 0, 0.85, 0, () => k.echelle(0, 0, 0, y1 + 0.55, 0.22))
    // la brique crue qui sèche, l'auge à mortier, la poulie et son seau
    const brique = hex('#a67c50')
    for (let j = 0; j < 4; j++) for (let q = 0; q < 5; q++) for (let r = 0; r < 2; r++) if (j < 3 || q < 3) m.boite(-1.45 + q * 0.27 + (j % 2) * 0.05, j * 0.12, 0.34 + r * 0.2, 0.25, 0.11, 0.18, MAT.ENDUIT, nuancer(brique, 0.8 + de(j * 9 + q, r + i) * 0.35))
    m.boite(0.25, 0, 0.6, 0.72, 0.2, 0.44, MAT.BOIS, P.boisGris)
    m.boite(0.25, 0.2, 0.6, 0.6, 0.012, 0.34, MAT.ENDUIT, nuancer(brique, 0.8))
    m.poutre([0.4, 0.2, 0.55], [0.78, 0.95, 0.12], 0.02, MAT.BOIS, C.boisClair, 5)
    for (let q = 0; q < 6; q++) m.boite(-0.9 + (q % 3) * 0.28, y1 + 0.07 + Math.floor(q / 3) * 0.11, 0.5, 0.25, 0.1, 0.17, MAT.ENDUIT, nuancer(brique, 0.85 + de(q, i) * 0.25))
    m.poutre([-1.6, h - 0.35, 0.3], [-1.6, h - 0.3, 1.22], 0.04, MAT.BOIS, C.bois, 6)
    m.poutre([-1.64, h - 0.42, 1.12], [-1.56, h - 0.42, 1.12], 0.09, MAT.BOIS, C.boisSombre, 9)
    m.poutre([-1.6, h - 0.45, 1.2], [-1.6, 1.32, 1.2], 0.012, MAT.CHAUME, C.chaume, 3)
    m.tour(-1.6, 1.0, 1.2, [[0.1, 0], [0.13, 0.24], [0.11, 0.24], [0.09, 0.05], [0, 0.05]], 9, MAT.BOIS, C.bois)
    m.dePres(() => brin(m, [[-1.72, 1.24, 1.2], [-1.6, 1.36, 1.2], [-1.48, 1.24, 1.2]], () => 0.01, 4, MAT.CHAUME, C.chaume, 3))
  },
  armes: (k, i) => {
    const { m, a } = k
    // un appentis de tuiles : le râtelier de la garde
    const [x0, x1, y0, y1, z1] = [-1.75, 1.75, Math.min(2.62, k.plan.h - 0.6), 2.05, 1.08]
    m.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, -0.1], [x0, y0, -0.1], MAT.TUILE, nuancer(C.toit, 0.88 + de(i, 1) * 0.16))
    m.quad([x1, y1 - 0.07, z1], [x0, y1 - 0.07, z1], [x0, y0 - 0.07, -0.1], [x1, y0 - 0.07, -0.1], MAT.BOIS, C.boisSombre)
    m.quad([x0, y1 - 0.07, z1], [x1, y1 - 0.07, z1], [x1, y1, z1], [x0, y1, z1], MAT.UNI, nuancer(C.toitSombre, 0.8))
    for (const s of [-1, 1]) {
      const x = s > 0 ? x1 : x0
      const q: V3[] = [[x, y1 - 0.07, z1], [x, y0 - 0.07, -0.1], [x, y0, -0.1], [x, y1, z1]]
      if (s > 0) m.quad(q[0], q[1], q[2], q[3], MAT.UNI, C.toitSombre)
      else m.quad(q[1], q[0], q[3], q[2], MAT.UNI, C.toitSombre)
    }
    m.dePres(() => {
      const nb = 14
      for (let j = 0; j <= nb; j++) {
        const x = x0 + ((x1 - x0) * j) / nb
        k.perche([x, y1 + 0.015, z1 + 0.02], [x, y0 + 0.01, -0.1], 0.048, nuancer(C.toit, 0.8 + de(i, j + 5) * 0.3), 6, MAT.UNI)
        m.sphere(x, y1 + 0.012, z1 + 0.02, 0.05, MAT.UNI, nuancer(C.argile, 0.85), 6)
      }
      for (let j = 0; j < 7; j++) k.perche([x0 + 0.1 + j * 0.55, y1 - 0.11, z1 + 0.06], [x0 + 0.1 + j * 0.55, y0 - 0.12, -0.1], 0.032, C.boisSombre, 5)
    })
    for (const x of [x0 + 0.12, 0, x1 - 0.12]) {
      m.boite(x, 0, z1 - 0.1, 0.24, 0.16, 0.24, MAT.ENDUIT, k.p.clair)
      m.poutre([x, 0.14, z1 - 0.1], [x, y1 - 0.12, z1 - 0.1], 0.06, MAT.BOIS, k.n >= 4 ? P.rouge : C.bois, 8, 0.07)
      if (x) for (const s of [-1, 1]) m.poutre([x, y1 - 0.5, z1 - 0.1], [x + s * 0.32, y1 - 0.13, z1 - 0.1], 0.03, MAT.BOIS, C.boisSombre, 5)
    }
    m.poutre([x0 - 0.05, y1 - 0.12, z1 - 0.1], [x1 + 0.05, y1 - 0.12, z1 - 0.1], 0.055, MAT.BOIS, C.bois, 7)
    ratelier(k, -1.05, 0.05)
    ratelier(k, 0.95, 0.05)
    // l'établi du fourbisseur : un casque, une cnémide, la pierre et l'huile
    m.boite(-0.05, 0.62, 0.5, 0.86, 0.06, 0.42, MAT.BOIS, C.bois, true)
    for (const s of [-1, 1]) for (const z of [0.36, 0.64]) m.poutre([-0.05 + s * 0.36, 0, z], [-0.05 + s * 0.34, 0.62, z], 0.03, MAT.BOIS, C.boisSombre, 5)
    m.sphere(-0.24, 0.78, 0.5, 0.11, MAT.BRONZE, C.bronze, 10, 0.12)
    m.dePres(() => {
      for (let j = 0; j < 7; j++) m.poutre([-0.24, 0.86 + sin((j / 6) * PI) * 0.04, 0.4 + j * 0.033], [-0.24, 0.94 + sin((j / 6) * PI) * 0.06, 0.38 + j * 0.04], 0.012, MAT.TISSU, P.rouge, 4)
      m.poutre([0.05, 0.71, 0.4], [0.12, 0.71, 0.64], 0.05, MAT.BRONZE, C.bronze, 7, 0.035)
      m.tour(0.28, 0.68, 0.45, [[0.03, 0], [0.05, 0.05], [0.025, 0.11], [0.035, 0.13]], 7, MAT.ENDUIT, C.argile)
      m.boite(0.28, 0.68, 0.6, 0.14, 0.04, 0.08, MAT.ROCHE, C.pierre)
    })
    for (let j = 0; j < 5; j++) pan(k, -1.3 + j * 0.65, 1.72, 0.25, i * 3 + j)
    k.cordes(-0.3, 0, 0.85)
    a.caisse(0.35, 0.86, 0.4, 0.3)
  },
  treille: (k, i) => {
    const { m } = k
    const f = mur(k)
    const h = k.plan.h
    // un figuier sauvage palissé contre le mur chaud, dans son carré de pierres
    for (let j = 0; j < 7; j++) m.sphere(-0.62 + j * 0.2, 0.05, 0.6 - Math.abs(j - 3) * 0.05, 0.12 + de(i, j) * 0.05, MAT.ROCHE, nuancer(C.pierre, 0.8 + de(i, j + 9) * 0.3), 7, 0.1)
    m.sphere(0, 0, 0.25, 0.55, MAT.ENDUIT, hex('#6b5236'), 9, 0.1)
    const ecorce = hex('#9a8c78')
    const bouts: V3[] = []
    for (let b = 0; b < 7; b++) {
      const v = (b / 6) * 2 - 1
      const [x1, y1] = [v * 1.55, h * (0.82 - v * v * 0.28) + (de(i, b + 20) - 0.5) * 0.4]
      const pts: V3[] = [[v * 0.08, 0.05, 0.22], [v * 0.24, 0.6, 0.13], [v * 0.8 + (de(i, b + 30) - 0.5) * 0.2, y1 * 0.6, f(v * 0.8, 1.6, 0.09)[2]], [x1, y1, f(x1, 2, 0.08)[2]]]
      brin(m, pts, (t) => 0.055 * (1 - t * 0.75), 5, MAT.BOIS, ecorce, 3)
      for (let q = 1; q < 6; q++) {
        const t = 0.35 + (q / 6) * 0.75
        const s = q % 2 ? 1 : -1
        const [bx, by] = [pts[1][0] + (x1 - pts[1][0]) * t, pts[1][1] + (y1 - pts[1][1]) * t]
        bouts.push([bx + s * 0.2, by + 0.12, 0])
        m.dePres(() => brin(m, [[bx, by, f(bx, by, 0.08)[2]], [bx + s * 0.13, by + 0.1, f(bx, by, 0.12)[2]], [bx + s * 0.28, by + 0.14, f(bx, by, 0.14)[2]]], () => 0.013, 4, MAT.BOIS, ecorce, 1))
      }
    }
    bouts.forEach(([x, y], j) => {
      for (let q = 0; q < 2; q++) {
        const [u, w] = [x + (de(i + j * 5, q) - 0.5) * 0.42, y + (de(i + j * 5, q + 3) - 0.5) * 0.4]
        const z = f(u, w, 0.1 + de(j, q) * 0.12)[2]
        const c = meler(hex('#5f7a35'), hex('#84934a'), de(j * 3, q + 7))
        const r = 0.17 + de(j, q + 11) * 0.09
        const b = -PI / 2 + (de(j, q + 15) - 0.5) * 2.4
        feuilleFiguier(m, [u, w, z], [cos(b), sin(b), 0.25], [(de(j, q + 20) - 0.5) * 0.6, 0.5, 1], r, c)
      }
      if (j % 3 === 0) m.dePres(() => m.sphere(x, y - 0.12, f(x, y, 0.13)[2], 0.032, MAT.UNI, j % 2 ? hex('#5d3a4a') : hex('#7b8b3f'), 6, 0.04))
    })
    // au pied, un banc, une ombre
    k.a.dans(1.15, 0, 0.5, 0, () => k.banc(0, 0, 0))
    k.touffe(-1.2, 0, 0.3, 0.3, i)
    k.touffe(-0.9, 0, 0.45, 0.24, i + 3)
  },
  bois: (k, i) => {
    const { m, a } = k
    // les bois de réserve : rondins pour l'étai, échelles, claies, tout ce qui bouche une brèche
    for (const x of [-1.7, 0.42]) m.poutre([x, -0.1, 0.62], [x, 1.35, 0.6], 0.06, MAT.BOIS, C.boisSombre, 7)
    for (let j = 0; j < 17; j++) {
      const r = j < 6 ? 0 : j < 11 ? 1 : j < 15 ? 2 : 3
      const c = j - [0, 6, 11, 15][r]
      const [z, y] = [0.06 + (c + (r % 2) * 0.5) * 0.1 + r * 0.01, 0.1 + r * 0.2]
      const e = de(i, j) * 0.18
      m.poutre([-1.85 + e, y, z * 1.0], [0.55 + e, y, z], 0.095, MAT.BOIS, nuancer(C.bois, 0.75 + de(j, i) * 0.4), 8)
      m.dePres(() => m.poutre([0.55 + e, y, z], [0.556 + e, y, z], 0.078, MAT.UNI, nuancer(C.boisClair, 1.12), 8))
    }
    for (const [x, d] of [[1.05, 0.5], [1.5, 0.62]]) k.a.dans(x, 0, 0.62, 0, () => k.echelle(0, -d * 0.9, 0.02, 3 + d, -d * 0.7))
    // le billot, la hache, les copeaux
    m.tour(1.15, 0, 0.92, [[0.22, 0], [0.2, 0.34], [0, 0.345]], 10, MAT.BOIS, C.bois)
    m.poutre([1.12, 0.36, 0.92], [1.45, 0.72, 0.86], 0.018, MAT.BOIS, C.boisClair, 5)
    m.boite(1.13, 0.33, 0.92, 0.16, 0.12, 0.03, MAT.BRONZE, C.bronze, true)
    m.dePres(() => {
      for (let j = 0; j < 14; j++) m.boite(0.85 + de(i, j + 40) * 0.8, 0, 0.7 + de(i, j + 60) * 0.42, 0.09, 0.02, 0.04, MAT.UNI, nuancer(C.boisClair, 0.9 + de(j, 2) * 0.3))
    })
    // des fagots liés
    for (const [x, y] of [[-1.35, 0.98], [-0.75, 1.0], [-1.05, 1.24]]) {
      for (let j = 0; j < 7; j++) k.perche([x - 0.3, y + sin(j * 0.9) * 0.08, 0.3 + cos(j * 0.9) * 0.09], [x + 0.32, y + sin(j * 0.9 + 0.5) * 0.1, 0.3 + cos(j * 0.9 + 0.5) * 0.11], 0.025, nuancer(C.boisSombre, 0.9 + de(j, x) * 0.5), 4)
      m.poutre([x - 0.03, y, 0.3], [x + 0.03, y, 0.3], 0.12, MAT.CHAUME, C.chaume, 8)
    }
    a.tonneau(1.65, 0.3)
  },
  autel: (k, i) => {
    const { m, a } = k
    const f = mur(k)
    const z = f(0, 2, 0)[2]
    const t = k.n >= 4 ? P.marbre : k.p.clair
    const mt = k.n >= 4 ? MAT.MARBRE : MAT.ENDUIT
    // la chapelle du rempart : une niche peinte, son fronton, la déesse des portes
    m.boite(0, 0, 0.16, 1.5, 0.3, 0.52, mt, t)
    m.boite(0, 0.3, 0.12, 1.24, 0.22, 0.4, mt, nuancer(t, 0.96))
    m.quad([-0.46, 0.52, z + 0.02], [0.46, 0.52, z + 0.02], [0.46, 1.9, z + 0.02], [-0.46, 1.9, z + 0.02], MAT.ENDUIT, nuancer(P.bleu, 0.85))
    for (const s of [-1, 1]) {
      m.boite(s * 0.55, 0.52, z + 0.11, 0.2, 1.4, 0.24, mt, t)
      m.boite(s * 0.55, 0.52, z + 0.13, 0.27, 0.1, 0.3, mt, t)
      m.boite(s * 0.55, 1.84, z + 0.13, 0.28, 0.1, 0.3, mt, t, true)
    }
    m.boite(0, 1.94, z + 0.14, 1.42, 0.13, 0.32, mt, t, true)
    const [y0, y1, z1] = [2.07, 2.42, z + 0.26]
    m.quad([-0.76, y0, z1], [0.76, y0, z1], [0, y1, z1], [0, y1, z1], MAT.ENDUIT, nuancer(P.rouge, 0.95))
    for (const s of [-1, 1]) m.poutre([s * 0.8, y0 + 0.02, z1 + 0.02], [0, y1 + 0.03, z1 + 0.02], 0.045, mt, t, 6)
    m.quad([0.8, y0, z1 + 0.04], [0.8, y0, z], [0, y1 + 0.05, z], [0, y1 + 0.05, z1 + 0.04], MAT.TUILE, C.toit)
    m.quad([-0.8, y0, z], [-0.8, y0, z1 + 0.04], [0, y1 + 0.05, z1 + 0.04], [0, y1 + 0.05, z], MAT.TUILE, C.toit)
    // l'idole est de bois vêtu, à l'ancienne : une gaine, deux avant-bras, un haut diadème
    pot(m, 0, 0.52, z + 0.17, [[0.2, 0], [0.19, 0.05], [0.13, 0.3], [0.12, 0.52], [0.15, 0.72], [0.13, 0.8], [0.05, 0.86], [0.045, 0.9]], 12, MAT.TISSU, P.rouge)
    m.sphere(0, 1.49, z + 0.18, 0.075, MAT.BOIS, hex('#a9835a'), 9, 0.095)
    pot(m, 0, 1.55, z + 0.17, [[0.075, 0], [0.085, 0.04], [0.1, 0.13], [0, 0.13]], 10, MAT.BRONZE, C.or, 1)
    for (const s of [-1, 1]) {
      m.poutre([s * 0.13, 1.24, z + 0.18], [s * 0.2, 1.1, z + 0.3], 0.03, MAT.BOIS, hex('#a9835a'), 6, 0.022)
      m.poutre([s * 0.05, 1.5, z + 0.13], [s * 0.1, 1.26, z + 0.24], 0.024, MAT.BOIS, C.noir, 5, 0.012)
    }
    m.poutre([0.21, 0.6, z + 0.32], [0.21, 1.72, z + 0.32], 0.012, MAT.BRONZE, C.bronze, 5)
    m.dePres(() => {
      for (let j = 0; j < 4; j++) pot(m, 0, 0.62 + j * 0.13, z + 0.17, [[0.19 - j * 0.017, 0], [0.198 - j * 0.017, 0.015], [0.186 - j * 0.017, 0.03]], 12, MAT.BRONZE, C.or, 1)
      rosace(m, 0, 2.18, z1 + 0.01, 0.1, C.or)
      // la guirlande et ses feuilles
      const p: V3[] = [[-0.55, 1.9, z + 0.3], [-0.3, 1.7, z + 0.33], [0, 1.64, z + 0.34], [0.3, 1.7, z + 0.33], [0.55, 1.9, z + 0.3]]
      brin(m, p, () => 0.025, 5, MAT.UNI, hex('#55662f'), 3)
      for (let j = 0; j < 26; j++) {
        const u = j / 25
        const [x, y] = [-0.55 + u * 1.1, 1.9 - sin(u * PI) * 0.26]
        const w = de(i, j) * 6.28
        const [c, s] = [cos(w) * 0.06, sin(w) * 0.06]
        const o = m.sommet([x, y, z + 0.33], [0, 0.3, 1], hex('#6d7d3c'), 0, 0, MAT.UNI)
        m.sommet([x + c - s * 0.4, y + s + c * 0.4, z + 0.36], [0, 0.3, 1], hex('#88984e'), 0, 0, MAT.UNI)
        m.sommet([x + c * 1.6, y + s * 1.6, z + 0.35], [0, 0.3, 1], hex('#76863f'), 0, 0, MAT.UNI)
        m.idx.push(o, o + 1, o + 2)
        if (j % 6 === 3) m.sphere(x, y - 0.02, z + 0.36, 0.026, MAT.UNI, P.rouge, 5)
      }
    })
    // l'autel, ses cornes, sa cendre encore chaude ; les offrandes
    m.boite(0, 0, 0.78, 0.62, 0.1, 0.46, mt, t)
    m.boite(0, 0.1, 0.78, 0.5, 0.46, 0.36, mt, nuancer(t, 0.95))
    m.boite(0, 0.56, 0.78, 0.6, 0.08, 0.44, mt, t, true)
    m.boite(0, 0.24, 0.965, 0.34, 0.2, 0.012, MAT.ENDUIT, P.rouge)
    for (const s of [-1, 1]) m.poutre([s * 0.25, 0.64, 0.78], [s * 0.29, 0.75, 0.78], 0.035, mt, t, 6, 0.01)
    a.flamme(0, 0.64, 0.78, 0.26, 0.9)
    a.amphore(-1.05, 0.5, 0.75)
    a.amphore(-1.4, 0.42, 0.95)
    a.panier(0.98, 0.55, 1, P.rouge)
    a.panier(1.36, 0.42, 1.2, hex('#8f8a45'))
    for (const s of [-1, 1]) {
      m.poutre([s * 1.0, 1.6, z], [s * 1.0, 1.75, z + 0.2], 0.022, MAT.BRONZE, C.bronze, 5)
      m.tour(s * 1.0, 1.72, z + 0.22, [[0.03, 0], [0.08, 0.1], [0.06, 0.1]], 8, MAT.BRONZE, C.bronze)
      a.flamme(s * 1.0, 1.8, z + 0.22, 0.24, 0.9)
    }
  },
  lingerie: (k, i) => {
    const { m, a } = k
    const f = mur(k)
    // les teinturiers pendent la laine au rempart, le seul mur assez long
    const y = 2.55
    for (const s of [-1, 1]) m.poutre([s * L, y + 0.05, f(s * L, y, 0)[2] - 0.05], [s * L, y + 0.1, 0.62], 0.04, MAT.BOIS, C.bois, 6)
    const ys = (u: number) => y - 0.14 * (1 - (u / L) ** 2)
    brin(m, [[-L, y + 0.06, 0.58], [-0.9, ys(-0.9), 0.58], [0, ys(0), 0.58], [0.9, ys(0.9), 0.58], [L, y + 0.06, 0.58]], () => 0.013, 4, MAT.CHAUME, C.chaume, 3)
    const teintes: Teinte[] = [P.rouge, P.creme, hex('#c08a3a'), P.bleu, hex('#7a3b4d'), P.creme, hex('#6f7f4a')]
    let x = -L + 0.22
    for (let j = 0; x < L - 0.3; j++) {
      const w = 0.34 + de(i, j) * 0.34
      const h = 0.75 + de(i, j + 9) * 0.62
      const c = teintes[(j + i) % teintes.length]
      const NX = 4
      for (let q = 0; q < NX; q++) {
        const [u0, u1] = [x + (w * q) / NX, x + (w * (q + 1)) / NX]
        const z = (u: number, v: number) => 0.58 + 0.035 * v * sin((u - x) * 17 + j)
        for (let v = 0; v < 2; v++) {
          const [ya, yb] = [ys(u0) - (h * v) / 2, ys(u0) - (h * (v + 1)) / 2]
          m.panneau([[u0, yb, z(u0, v + 1)], [u1, yb, z(u1, v + 1)], [u1, ya, z(u1, v)], [u0, ya, z(u0, v)]], [[u0, 0], [u1, 0], [u1, h / 2], [u0, h / 2]], [sin((u0 - x) * 17 + j) * 0.4, 0, 1], MAT.TISSU, nuancer(c, 0.88 + (q % 2) * 0.12), [(v + 1) * 32, (v + 1) * 32, v * 32, v * 32])
        }
      }
      x += w + 0.1
    }
    // les cuves : pourpre, garance, indigo
    for (const [q, z, c] of [[-1.25, 0.55, hex('#6a2f3c')], [-0.45, 0.62, P.rouge], [0.4, 0.58, P.bleu]] as const) {
      m.tour(q, 0, z, [[0.24, 0], [0.32, 0.12], [0.34, 0.4], [0.37, 0.44], [0.31, 0.44], [0.3, 0.34]], 14, MAT.ENDUIT, ARGILES[Math.floor(de(i, q * 9) * 4)])
      m.tour(q, 0.35, z, [[0.305, 0], [0, 0.004]], 12, MAT.UNI, nuancer(c, 0.62))
    }
    m.poutre([-0.4, 0.3, 0.6], [-0.12, 1.15, 0.2], 0.02, MAT.BOIS, C.boisClair, 5)
    a.panier(1.05, 0.5, 1.3, P.creme)
    a.panier(1.5, 0.62, 1.1, hex('#c08a3a'))
  },
}

/** sous la ronde, le bois du mur ressort : bouts de poutres, trous de boulins, enduit tombé, galon peint */
export function revers(k: Macon, i: number): void {
  const { m, n } = k
  const h = k.plan.h
  const x = (i + 0.5) * PASU
  const r = R - k.plan.e
  const f: Nappe = (u, y, e) => k.point(x + u / r, r - e, y)
  k.auMur(x, 0, () => k.a.dans(0, 0, -k.plan.e, PI, () => {
    // les solives traversent la brique : une sur trois a fendu, une autre a été sciée
    for (let j = 0; j < 3; j++) {
      const g = i * 3 + j
      const u = -0.36 + j * 0.37
      const s = 0.1 + de(g, 1) * 0.12
      m.boite(u, h - 0.62 + (de(g, 2) - 0.5) * 0.02, s / 2, 0.13, 0.14, s, MAT.BOIS, nuancer(de(g, 3) < 0.3 ? P.boisGris : C.bois, 0.75 + de(g, 4) * 0.4), true)
    }
  }))
  if (n < 4) return
  m.dePres(() => {
    if (i % 2) for (const y of [2.05, 3.35]) boucheTrou(k, f, y, i)
    if (de(i, 21) < 0.34) {
      const petit = de(i, 22)
      ecaille(m, f, (de(i, 23) - 0.5) * 0.5, 1.75 + de(i, 24) * 1.9, 0.28 + petit * 0.42, 0.2 + petit * 0.28, i * 5, OCRE)
    }
    // le galon du soubassement : des postes qui courent, usées par endroits
    const b: Nappe = (u, y, e) => k.point(x + u / r, r - 0.07 - e, y)
    const q = PASU * r
    for (let j = 0; j < 4; j++) {
      if (de(i * 4 + j, 25) < 0.16) continue
      const u0 = -q / 2 + (j * q) / 4
      vague(m, b, u0, q / 4, 1.0, 0.17, nuancer(P.creme, 0.86 + de(i * 4 + j, 26) * 0.16))
    }
    for (const [y, c, l] of [[0.94, P.creme, 0.022], [1.215, P.creme, 0.022], [0.62, BLEU, 0.05]] as const) bandeau(m, b, -q / 2, q / 2, y, l, c)
  })
}
const BLEU = hex('#3d6688')
function boucheTrou(k: Macon, f: Nappe, y: number, i: number): void {
  const { m } = k
  const u = (de(i, y) - 0.5) * 0.3
  const o = f(u, y, 0.006)
  const c = 0.052
  const n: V3 = (() => { const p = f(u, y, 1); return [p[0] - o[0], 0, p[2] - o[2]] })()
  const l = Math.hypot(n[0], n[2])
  const [nx, nz] = [n[0] / l, n[2] / l]
  const pt = (a: number, b: number, e: number): V3 => f(u + a, y + b, e)
  const v = (a: number, b: number, e: number, t: Teinte) => m.sommet(pt(a, b, e), [nx, 0, nz], t, 0, 0, MAT.UNI)
  const s = v(-c, -c, 0.006, [62, 47, 32])
  v(c, -c, 0.006, [62, 47, 32])
  v(c, c, 0.006, [26, 20, 15])
  v(-c, c, 0.006, [26, 20, 15])
  m.idx.push(s, s + 1, s + 2, s, s + 2, s + 3)
}
function bandeau(m: Macon['m'], f: Nappe, u0: number, u1: number, y: number, l: number, t: Teinte): void {
  const n = norme(f, (u0 + u1) / 2, y)
  const o = m.sommet(f(u0, y, 0.006), n, t, u0, y, MAT.ENDUIT)
  m.sommet(f(u1, y, 0.006), n, t, u1, y, MAT.ENDUIT)
  m.sommet(f(u1, y + l, 0.006), n, t, u1, y + l, MAT.ENDUIT)
  m.sommet(f(u0, y + l, 0.006), n, t, u0, y + l, MAT.ENDUIT)
  m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
}
const norme = (f: Nappe, u: number, y: number): V3 => {
  const [a, b] = [f(u, y, 0), f(u, y, 1)]
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
}
/** une poste : la vague qui s'enroule, d'un seul trait */
export function vague(m: Macon['m'], f: Nappe, u0: number, w: number, y0: number, h: number, t: Teinte): void {
  const n = norme(f, u0 + w / 2, y0)
  const pts: [number, number][] = []
  for (let i = 0; i <= 5; i++) pts.push([-0.42 + (i / 5) * 1.04, 0.04 + 0.88 * (0.5 - 0.5 * cos((i / 5) * PI))])
  for (let i = 1; i <= 7; i++) {
    const a = PI / 2 - i * 0.85
    const r = 0.36 * (1 - i * 0.1)
    pts.push([0.64 + cos(a) * r * (h / w) * 1.05, 0.56 + sin(a) * r])
  }
  // un seul ruban : il y en a six cents sur le tour, chaque sommet se partage
  const o = m.n
  pts.forEach((p, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
    const [dx, dy] = [(b[0] - a[0]) * w, (b[1] - a[1]) * h]
    const l = Math.hypot(dx, dy) || 1
    const e = h * (i < 5 ? 0.075 : 0.065)
    for (const s of [-1, 1]) m.sommet(f(u0 + p[0] * w - (dy / l) * e * s, y0 + p[1] * h + (dx / l) * e * s, 0.007), n, t, i * 0.1, s * 0.05, MAT.ENDUIT)
    if (i) m.idx.push(o + i * 2 - 2, o + i * 2, o + i * 2 + 1, o + i * 2 - 2, o + i * 2 + 1, o + i * 2 - 1)
  })
}

/** au-dessus d'un banc de la ronde, un carré de toile contre le soleil */
export function ombrelle(k: Macon, x: number, g: number): void {
  const { m } = k
  const v0 = -DEDANS[k.n] + 0.07
  const v1 = [0, 0, 0.6, 0.85, 1.05][k.n]
  const [t, t2] = g % 2 ? [P.bleu, P.creme] : [P.rouge, P.creme]
  k.auMur(x, k.plan.h, () => {
    k.a.dans(0, 0, v1, PI, () => {
      const z = v1 - v0
      toile(k, -0.95, 0.95, 2.25, 2.05, z, t, t2, g, 0)
      for (const s of [-1, 1]) {
        k.pieu(s * 0.95, 0.3, 0, 0.04, 2.0, 0.04, 0.03, C.bois, 0, 0, 6)
        k.pieu(s * 0.95, 0, z, 0.04, 2.08, 0.04, 0.03, C.bois, 0, 0, 6)
        m.poutre([s * 0.95, 2.05, z], [s * 0.95, 2.25, 0], 0.022, MAT.BOIS, C.bois, 5)
      }
    })
  })
}
