import type { File12 } from '../file'
import { C, MAT, Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { hauteur } from '../terrain'
import { braise, GESTE } from '../travail'
import { fronton, nuancer, P, PI, cos, sin, drape, type Atelier, type Batir, type Decor } from './commun'

const { REPOS, FRAPPER, ABATTRE, TIRER, PORTER } = GESTE
/** gestes retenus du bras droit : remuer dans les braises, tremper */
const REMUER = 0.25
const TREMPER = 0.12
/** regards d'un ouvrier, dans le repère du bâtiment */
const SUD = 0
const NORD = PI
const EST = PI / 2
const OUEST = -PI / 2

type E = Parameters<Atelier['tache']>[0]

/** hors la ville le terrain ondule : de combien le sol s'écarte ici du pied du bâtiment */
const sol = (a: Atelier, x: number, z: number): number => {
  const p = a.m.monde([x, 0, z])
  return Math.max(0, hauteur(p[0], p[2])) - p[1]
}

/* ─────────────────────────── CE QUI TOURNE ─────────────────────────── */

/*
 * Treuils, soufflets et charges ne tiennent pas dans le maillage du bâtiment :
 * ce sont des exemplaires, reposés à chaque image d'après l'heure. L'os 18
 * tourne une pièce autour de son axe X, de l'angle passé en `marche`.
 */
const OS_AXE = 18
type Files = Record<string, File12>
type Mouvement = (t: number, F: Files, actif: boolean) => void
const MOUVEMENTS = new WeakMap<object, Mouvement[]>()

/** les pièces mobiles d'un atelier ; personne à l'ouvrage, tout s'arrête */
export function animerAtelier(d: Decor, t: number, F: Files, actif: boolean): void {
  for (const f of MOUVEMENTS.get(d) ?? []) f(actif ? t : 0, F, actif)
}
const BLANC = [1, 1, 1]
/** enregistre un mouvement ; `ici` rend un point du monde et le lacet du repère courant */
function mouvoir(a: Atelier, f: (ici: (x: number, y: number, z: number) => V3, lacet: number) => Mouvement): void {
  const o = a.m.monde([0, 0, 0])
  const [ux, uy, uz] = [a.m.monde([1, 0, 0]), a.m.monde([0, 1, 0]), a.m.monde([0, 0, 1])].map((p) => sub(p, o))
  const ici = (x: number, y: number, z: number): V3 => [0, 1, 2].map((i) => o[i] + ux[i] * x + uy[i] * y + uz[i] * z) as unknown as V3
  MOUVEMENTS.set(a, [...(MOUVEMENTS.get(a) ?? []), f(ici, Math.atan2(uz[0], uz[2]))])
}
/** hisser, tenir, redescendre, attendre : 0 en bas, 1 en haut */
const levee = (t: number, T = 30): number => {
  const u = (((t / T) % 1) + 1) % 1
  const s = (x: number) => x * x * (3 - 2 * x)
  return u < 0.4 ? s(u / 0.4) : u < 0.5 ? 1 : u < 0.85 ? 1 - s((u - 0.5) / 0.35) : 0
}
const enCharge = (t: number, T = 30): boolean => Math.abs(levee(t + 0.05, T) - levee(t - 0.05, T)) > 1e-4
const TUNIQUE_COMPAGNON = [0.62, 0.5, 0.36]
/** l'aide qui sert une machine : il n'est pas compté parmi les postes */
function compagnon(F: Files, p: V3, lacet: number, geste: number, marche = 0, phase = 0): void {
  F.civil.mettre(p[0], p[1], p[2], lacet, TUNIQUE_COMPAGNON, 0.97, phase, marche, geste)
}
const BRIN = 0.3
function cordeVive(F: Files, haut: V3, bas: number): void {
  let y = haut[1] - BRIN
  for (; y > bas; y -= BRIN) F['m-corde'].mettre(haut[0], y, haut[2], 0, BLANC)
  F['m-corde'].mettre(haut[0], bas, haut[2], 0, BLANC)
}

const modeler = (f: (m: Maillage) => void) => () => {
  const m = new Maillage(5)
  f(m)
  return m
}
export const MODELES_ATELIER: [string, () => Maillage][] = [
  ['m-corde', modeler((m) => {
    m.poutre([0, 0, 0], [0, BRIN + 0.01, 0], 0.02, MAT.CHAUME, C.creme, 5)
    for (let i = 0; i < 4; i++) m.poutre([0.012, i * 0.075, -0.01], [-0.012, i * 0.075 + 0.05, 0.012], 0.014, MAT.UNI, C.chaume, 4)
  })],
  // les charges pendent sous leur crochet, qui est à l'origine
  ['m-bloc', modeler((m) => {
    m.boite(0, -1.12, 0, 0.92, 0.52, 0.68, MAT.MARBRE, C.pierreClaire, true)
    for (const s of [-1, 1]) {
      m.boite(s * 0.28, -1.135, 0, 0.05, 0.55, 0.71, MAT.CHAUME, C.creme, true)
      for (const u of [-1, 1]) m.poutre([0, 0, 0], [s * 0.28, -0.59, u * 0.34], 0.015, MAT.CHAUME, C.creme, 4)
    }
    m.sphere(0, 0, 0, 0.045, MAT.BRONZE, C.bronze, 7)
  })],
  ['m-bille', modeler((m) => {
    m.poutre([-1, -0.82, 0], [1, -0.82, 0], 0.17, MAT.BOIS, C.bois, 11)
    for (const s of [-1, 1]) {
      m.poutre([s, -0.82, 0], [s * 1.012, -0.82, 0], 0.145, MAT.UNI, C.boisClair, 11)
      m.poutre([0, 0, 0], [s * 0.55, -0.64, 0], 0.015, MAT.CHAUME, C.creme, 4)
      m.poutre([s * 0.55 - 0.03, -0.82, 0], [s * 0.55 + 0.03, -0.82, 0], 0.185, MAT.CHAUME, C.creme, 10)
    }
    m.sphere(0, 0, 0, 0.045, MAT.BRONZE, C.bronze, 7)
  })],
  ['m-tambour', modeler((m) => {
    m.os = OS_AXE
    m.poutre([-0.9, 0, 0], [0.9, 0, 0], 0.09, MAT.BOIS, C.boisClair, 12)
    for (let i = 0; i < 9; i++) m.poutre([-0.18 + i * 0.04, 0, 0], [-0.142 + i * 0.04, 0, 0], 0.115, MAT.CHAUME, C.creme, 10)
    for (const x of [-0.55, 0.55]) for (let i = 0; i < 2; i++) {
      const r = i * 1.571
      m.poutre([x, sin(r) * -0.42, cos(r) * -0.42], [x, sin(r) * 0.42, cos(r) * 0.42], 0.022, MAT.BOIS, C.bois, 6)
    }
  })],
  ['m-cage', modeler((m) => {
    // la roue de carrier : on marche dedans, et le treuil tourne
    m.os = OS_AXE
    const R = 1.05
    const N = 20
    m.poutre([-0.75, 0, 0], [1.15, 0, 0], 0.075, MAT.BOIS, C.boisClair, 9)
    for (let i = 0; i < N; i++) {
      const [b, c] = [(i / N) * 2 * PI, ((i + 1) / N) * 2 * PI]
      const p = (x: number, r: number, q: number): V3 => [x, cos(q) * r, sin(q) * r]
      m.quad(p(-0.34, R, b), p(0.34, R, b), p(0.34, R, c), p(-0.34, R, c), MAT.BOIS, nuancer(C.boisClair, 0.8 + (i % 3) * 0.12))
      m.quad(p(0.34, R * 0.985, b), p(-0.34, R * 0.985, b), p(-0.34, R * 0.985, c), p(0.34, R * 0.985, c), MAT.BOIS, nuancer(C.bois, 0.8 + (i % 2) * 0.2))
      for (const x of [-0.34, 0.34]) m.poutre(p(x, R, b), p(x, R, c), 0.045, MAT.BOIS, C.boisSombre, 5)
      if (i % 5 === 0) for (const x of [-0.34, 0.34]) m.poutre([x, 0, 0], p(x, R, b), 0.032, MAT.BOIS, C.bois, 6)
    }
    for (let i = 0; i < 9; i++) m.poutre([0.7 + i * 0.04, 0, 0], [0.738 + i * 0.04, 0, 0], 0.11, MAT.CHAUME, C.creme, 10)
  })],
  ['m-volet', modeler((m) => {
    // le plateau du grand soufflet, sa charnière à l'origine, son cuir dessous
    m.os = OS_AXE
    m.boite(0, 0, 0.36, 0.56, 0.035, 0.76, MAT.BOIS, C.boisClair, true)
    for (const s of [-1, 1]) m.poutre([s * 0.2, 0.045, 0.02], [s * 0.2, 0.045, 0.74], 0.025, MAT.BOIS, C.bois, 6)
    m.poutre([-0.27, 0.05, 0.74], [0.27, 0.05, 0.74], 0.024, MAT.BOIS, C.boisClair, 7)
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const e = -0.05 - i * 0.05
      m.quad([s * 0.25, e, 0.04], [s * (0.25 - (i % 2) * 0.03), e - 0.05 - i * 0.03, 0.7], [s * 0.25, e + 0.05, 0.7], [s * 0.25, e + 0.05, 0.04], MAT.TISSU, C.boisSombre)
      m.quad([-0.25, e - 0.05, 0.7], [0.25, e - 0.05, 0.7], [0.25, e + 0.05, 0.7], [-0.25, e + 0.05, 0.7], MAT.TISSU, nuancer(C.boisSombre, 0.8 + i * 0.15))
    }
  })],
  ['m-meule', modeler((m) => {
    m.os = OS_AXE
    m.poutre([-0.055, 0, 0], [0.055, 0, 0], 0.33, MAT.ROCHE, C.pierreClaire, 24)
    m.poutre([-0.34, 0, 0], [0.26, 0, 0], 0.024, MAT.BRONZE, C.bronze, 7)
    m.poutre([-0.33, 0, 0], [-0.33, 0.19, 0], 0.018, MAT.BRONZE, C.bronze, 6)
    m.poutre([-0.33, 0.19, 0], [-0.45, 0.19, 0], 0.022, MAT.BOIS, C.bois, 6)
  })],
]

/** un treuil à barres et la charge qu'il hisse, entre `bas` et `haut` ; un aide aux leviers */
function treuil(a: Atelier, tambour: V3, poulie: V3, charge: string, bas: number, haut: number, aide: [number, number, number, number], dec = 0): void {
  mouvoir(a, (ici, l) => (t, F, actif) => {
    const u = levee(t + dec)
    const p = ici(poulie[0], bas + (haut - bas) * u, poulie[2])
    F[charge].mettre(p[0], p[1], p[2], l + sin(t * 0.7 + dec) * 0.05 * (actif ? 1 : 0), BLANC)
    cordeVive(F, ici(...poulie), p[1])
    const d = ici(...tambour)
    F['m-tambour'].mettre(d[0], d[1], d[2], l, BLANC, 1, 0, -u * (haut - bas) * 7)
    if (actif) compagnon(F, ici(aide[0], aide[1], aide[2]), l + aide[3], enCharge(t + dec) ? TIRER : REPOS, 0, dec)
  })
}

/* ─────────────────────────── LES CHOSES DU JOUR ─────────────────────────── */

/** un vêtement qui sèche, pendu par les épaules à une corde */
function tunique(a: Atelier, x: number, y: number, z: number, t: Teinte, k = 1): void {
  const { m } = a
  const w = 0.2 * k
  const h = 0.62 * k
  const n = 4
  for (let i = 0; i < n; i++) {
    const [u, v] = [i / n, (i + 1) / n]
    const l = (q: number) => w * (1 + q * 0.3) + sin(q * 9) * 0.01
    const e = (q: number) => sin(q * 7 + x * 5) * 0.03
    const [e0, e1] = [Math.round(u * 110), Math.round(v * 110)]
    m.panneau([[x - l(v), y - h * v, z + e(v)], [x + l(v), y - h * v, z - e(v)], [x + l(u), y - h * u, z - e(u)], [x - l(u), y - h * u, z + e(u)]], [[0, v], [0.4, v], [0.4, u], [0, u]], [0, 0.1, 1], MAT.TISSU, nuancer(t, 1 - (i % 2) * 0.08), [e1, e1, e0, e0])
  }
  for (const s of [-1, 1]) m.panneau([[x + s * w, y - 0.2 * k, z], [x + s * w * 1.75, y - 0.17 * k, z], [x + s * w * 1.75, y - 0.01, z], [x + s * w, y, z]], [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], [0, 0.1, 1], MAT.TISSU, nuancer(t, 0.9), [30, 40, 10, 0])
}
function linge(a: Atelier, x0: number, z0: number, x1: number, z1: number, h: number, t: Teinte[], piquets = true): void {
  const { m } = a
  const l = Math.hypot(x1 - x0, z1 - z0)
  a.dans(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
    if (piquets) for (const x of [0, l]) m.poutre([x, -0.2, 0], [x + (x ? 0.05 : -0.05), h + 0.1, 0], 0.035, MAT.BOIS, C.boisSombre, 6)
    const creux = (u: number) => h - sin(u * PI) * 0.09
    for (let i = 0; i < 6; i++) m.poutre([(i / 6) * l, creux(i / 6), 0], [((i + 1) / 6) * l, creux((i + 1) / 6), 0], 0.011, MAT.CHAUME, C.creme, 4)
    t.forEach((c, i) => {
      const u = (i + 0.7) / (t.length + 0.4)
      tunique(a, u * l, creux(u), 0.01, c, 0.9 + (i % 2) * 0.15)
    })
  })
}
/** la pause : du pain, un bol, une cruche, sur ce qui sert de table */
function repas(a: Atelier, x: number, y: number, z: number): void {
  const { m } = a
  m.sphere(x, y + 0.05, z, 0.12, MAT.ENDUIT, [176, 124, 66], 10, 0.06)
  for (const s of [-1, 1]) m.boite(x + s * 0.03, y + 0.1, z, 0.012, 0.012, 0.13, MAT.UNI, [120, 78, 40])
  m.tour(x + 0.24, y, z + 0.06, [[0.04, 0], [0.09, 0.05], [0.1, 0.07], [0.085, 0.065], [0, 0.03]], 12, MAT.UNI, C.argile)
  m.sphere(x + 0.24, y + 0.05, z + 0.06, 0.06, MAT.UNI, [92, 84, 44], 7, 0.025)
  a.amphore(x - 0.24, z + 0.02, 0.42, y)
  for (let i = 0; i < 4; i++) m.sphere(x + 0.08 + i * 0.045, y + 0.02, z - 0.13 + (i % 2) * 0.04, 0.02, MAT.UNI, i % 2 ? C.vert : [70, 50, 62], 5)
}
function tabouret(a: Atelier, x: number, z: number, h = 0.32, r = 0.17): void {
  const { m } = a
  m.cylindre(x, h - 0.05, z, r, 0.05, 11, MAT.BOIS, C.boisClair)
  for (let i = 0; i < 3; i++) m.poutre([x + cos(i * 2.09) * r * 1.05, 0, z + sin(i * 2.09) * r * 1.05], [x + cos(i * 2.09) * r * 0.6, h - 0.04, z + sin(i * 2.09) * r * 0.6], 0.022, MAT.BOIS, C.boisSombre, 5)
}
function seau(a: Atelier, x: number, z: number, y = 0): void {
  const { m } = a
  m.tour(x, y, z, [[0.1, 0], [0.135, 0.24], [0.12, 0.24], [0.11, 0.17]], 11, MAT.BOIS, C.bois)
  m.tour(x, y + 0.17, z, [[0.112, 0], [0, 0.003]], 11, MAT.BRONZE, [64, 92, 100])
  for (const h of [0.05, 0.18]) m.tour(x, y + h, z, [[0.108 + h * 0.12, 0], [0.112 + h * 0.13, 0.025]], 11, MAT.BRONZE, C.boisSombre)
  for (let i = 0; i < 6; i++) {
    const [u, v] = [(i / 6) * PI, ((i + 1) / 6) * PI]
    m.poutre([x + cos(u) * 0.13, y + 0.24 + sin(u) * 0.14, z], [x + cos(v) * 0.13, y + 0.24 + sin(v) * 0.14, z], 0.009, MAT.CHAUME, C.creme, 4)
  }
}
/** un tas de menues choses : charbon, scories, éclats */
function monceau(a: Atelier, x: number, z: number, r: number, h: number, nb: number, t: Teinte, taille = 0.07, mat: number = MAT.ROCHE): void {
  const { m } = a
  m.sphere(x, 0, z, r * 0.8, mat, nuancer(t, 0.8), 10, h * 0.85)
  for (let i = 0; i < nb; i++) {
    const q = Math.sqrt((i + 0.5) / nb)
    const b = i * 2.39996
    m.sphere(x + cos(b) * q * r, Math.max(0, h * (1 - q * q)) + 0.01, z + sin(b) * q * r, taille * (0.6 + m.rnd() * 0.7), mat, nuancer(t, 0.7 + m.rnd() * 0.6), 5, taille * (0.4 + m.rnd() * 0.4))
  }
}
/** une cour dallée, joints ouverts et pierres inégales : `trou` écarte ce que l'on contourne */
function dallage(a: Atelier, x0: number, x1: number, z0: number, z1: number, t: Teinte, trou: (x: number, z: number) => boolean = () => false): void {
  const { m } = a
  for (let z = z0; z < z1 - 0.2; ) {
    const d = Math.min(z1 - z, 0.45 + m.rnd() * 0.25)
    for (let x = x0 - m.rnd() * 0.5; x < x1; ) {
      const l = 0.5 + m.rnd() * 0.6
      const [cx, cz] = [x + l / 2, z + d / 2]
      // un lit de mortier clair ferme les joints : à vide, ils se lisent comme des traits noirs
      if (!trou(cx, cz)) m.boite(cx, -0.03, cz, l + 0.02, 0.035, d + 0.02, MAT.ROCHE, nuancer(t, 1.05))
      if (!trou(cx, cz)) a.dans(cx, -0.03, cz, (m.rnd() - 0.5) * 0.03, () => m.boite(0, 0, 0, l - 0.04, 0.05 + m.rnd() * 0.012, d - 0.04, MAT.ROCHE, nuancer(t, 0.95 + m.rnd() * 0.3)))
      x += l
    }
    z += d
  }
}
/** un toit à une seule pente, haut devant (`h1`, en +Z) et bas derrière */
function appentis(a: Atelier, w: number, d: number, h0: number, h1: number, mat: number, t: Teinte): void {
  const { m } = a
  const [x0, x1, z0, z1] = [-w / 2 - 0.2, w / 2 + 0.2, -d / 2 - 0.25, d / 2 + 0.3]
  const y = (z: number) => h0 + ((h1 - h0) * (z + d / 2)) / d
  const e = 0.13
  m.quad([x1, y(z0) + e, z0], [x0, y(z0) + e, z0], [x0, y(z1) + e, z1], [x1, y(z1) + e, z1], mat, t)
  m.quad([x0, y(z0), z0], [x1, y(z0), z0], [x1, y(z1), z1], [x0, y(z1), z1], MAT.BOIS, C.boisSombre)
  m.quad([x0, y(z1), z1], [x1, y(z1), z1], [x1, y(z1) + e, z1], [x0, y(z1) + e, z1], mat, nuancer(t, 0.8))
  m.quad([x1, y(z0), z0], [x0, y(z0), z0], [x0, y(z0) + e, z0], [x1, y(z0) + e, z0], mat, nuancer(t, 0.8))
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
    const q: [V3, V3, V3, V3] = [[x, y(z1), z1], [x, y(z0), z0], [x, y(z0) + e, z0], [x, y(z1) + e, z1]]
    if (s > 0) m.quad(q[0], q[1], q[2], q[3], mat, nuancer(t, 0.75))
    else m.quad(q[1], q[0], q[3], q[2], mat, nuancer(t, 0.75))
  }
  for (let x = x0 + 0.12; x < x1; x += 0.42) m.poutre([x, y(z0) - 0.04, z0 - 0.04], [x, y(z1) - 0.04, z1 + 0.05], 0.035, MAT.BOIS, C.bois, 5)
  if (mat === MAT.CHAUME)
    for (let x = x0; x < x1 - 0.1; x += 0.12) {
      const c = nuancer(t, 0.7 + m.rnd() * 0.4)
      const q = 0.08 + m.rnd() * 0.13
      m.quad([x, y(z1) - q, z1 + 0.05], [x + 0.13, y(z1) - q * 0.7, z1 + 0.05], [x + 0.15, y(z1) + e + 0.02, z1 - 0.02], [x, y(z1) + e + 0.02, z1 - 0.02], mat, c)
      m.quad([x + 0.13, y(z0) - q, z0 - 0.05], [x, y(z0) - q * 0.7, z0 - 0.05], [x, y(z0) + e + 0.02, z0 + 0.02], [x + 0.15, y(z0) + e + 0.02, z0 + 0.02], mat, c)
    }
  else for (let x = x0 + 0.15; x < x1; x += 0.3) m.poutre([x, y(z0) + e, z0 - 0.02], [x, y(z1) + e, z1 + 0.02], 0.07, mat, nuancer(t, 0.85 + m.rnd() * 0.3), 6)
}
/** un pan de bois : solin de moellon, colombes et torchis, vu des deux faces */
function colombage(a: Atelier, x0: number, x1: number, h: number, t: Teinte, solin = 0.7): void {
  const { m } = a
  const [c, w] = [(x0 + x1) / 2, x1 - x0]
  m.boite(c, 0, 0, w + 0.04, solin, 0.3, MAT.MOELLON, C.pierre)
  m.boite(c, solin, 0, w, h - solin, 0.14, MAT.ENDUIT, t)
  for (const y of [solin, (h + solin) / 2, h - 0.12]) m.boite(c, y, 0, w, 0.12, 0.2, MAT.BOIS, C.boisSombre, true)
  const nb = Math.max(1, Math.round(w / 0.95))
  for (let i = 0; i <= nb; i++) m.boite(x0 + (i * w) / nb, solin, 0, 0.13, h - solin, 0.21, MAT.BOIS, nuancer(C.boisSombre, 0.9 + m.rnd() * 0.3))
  for (const z of [-0.09, 0.09]) m.poutre([x0 + 0.1, solin + 0.1, z], [x0 + w / nb - 0.08, (h + solin) / 2, z], 0.045, MAT.BOIS, C.boisSombre, 5)
}
function bouclier(a: Atelier, x: number, y: number, z: number, r: number, t: Teinte = C.bronze): void {
  const { m } = a
  m.poutre([x, y, z], [x, y, z + 0.035], r, MAT.BRONZE, C.bronze, 22, r * 0.96)
  m.poutre([x, y, z + 0.03], [x, y, z + 0.085], r * 0.82, t === C.bronze ? MAT.BRONZE : MAT.ENDUIT, t, 22, r * 0.3)
  for (let i = 0; i < 8; i++) m.poutre([x, y, z + 0.09], [x + cos(i * 0.785) * r * 0.62, y + sin(i * 0.785) * r * 0.62, z + 0.055], 0.012, MAT.BRONZE, C.or, 4, 0.004)
  m.sphere(x, y, z + 0.08, r * 0.16, MAT.BRONZE, C.or, 8)
}
function casque(a: Atelier, x: number, y: number, z: number, t: Teinte = P.rouge): void {
  const { m } = a
  m.galbe(x, y, z, [[0.09, 0], [0.105, 0.05], [0.115, 0.13], [0.095, 0.2], [0, 0.235]], 14, MAT.BRONZE, C.bronze, 1.15, 3)
  m.boite(x, y + 0.045, z + 0.118, 0.13, 0.028, 0.03, MAT.UNI, C.noir)
  m.boite(x, y - 0.01, z + 0.12, 0.022, 0.07, 0.03, MAT.UNI, C.noir)
  for (let i = 0; i < 8; i++) {
    const b = 1.1 - i * 0.36
    m.boite(x, y + 0.12 + cos(b) * 0.11, z + sin(b) * 0.14, 0.03, 0.09, 0.055, MAT.ENDUIT, t)
  }
}
function cuirasse(a: Atelier, x: number, y: number, z: number): void {
  const { m } = a
  m.galbe(x, y, z, [[0.13, 0], [0.12, 0.08], [0.15, 0.22], [0.165, 0.31], [0.13, 0.39], [0.06, 0.42]], 16, MAT.BRONZE, C.bronze, 0.68, 3)
  for (const s of [-1, 1]) {
    m.sphere(x + s * 0.06, y + 0.29, z + 0.09, 0.05, MAT.BRONZE, C.bronze, 8, 0.045)
    m.poutre([x + s * 0.1, y + 0.4, z - 0.06], [x + s * 0.09, y + 0.38, z + 0.09], 0.03, MAT.BRONZE, C.or, 6)
  }
  for (let i = -3; i <= 3; i++) m.boite(x + i * 0.038, y - 0.13, z + 0.085 - Math.abs(i) * 0.012, 0.034, 0.14, 0.012, MAT.ENDUIT, i % 2 ? P.rouge : C.creme)
}
function lance(a: Atelier, p: V3, q: V3): void {
  const { m } = a
  const d = norm(sub(q, p))
  m.poutre(p, q, 0.017, MAT.BOIS, C.boisClair, 6)
  m.poutre(q, [q[0] + d[0] * 0.26, q[1] + d[1] * 0.26, q[2] + d[2] * 0.26], 0.036, MAT.BRONZE, C.bronze, 6, 0.003)
}
function epee(a: Atelier, x: number, y: number, z: number): void {
  const { m } = a
  m.poutre([x, y, z], [x, y - 0.5, z], 0.03, MAT.BRONZE, C.bronze, 5, 0.012)
  m.boite(x, y, z, 0.13, 0.025, 0.04, MAT.BRONZE, C.or, true)
  m.poutre([x, y + 0.02, z], [x, y + 0.14, z], 0.018, MAT.BOIS, C.boisSombre, 6)
}
/** le trépied que l'on voue aux dieux, ou que l'on donne au vainqueur */
function trepied(a: Atelier, x: number, z: number, k = 1, y = 0): void {
  const { m } = a
  for (let i = 0; i < 3; i++) {
    const b = i * 2.094 + 0.5
    const [c, s] = [cos(b), sin(b)]
    m.poutre([x + c * 0.27 * k, y, z + s * 0.27 * k], [x + c * 0.2 * k, y + 0.78 * k, z + s * 0.2 * k], 0.022 * k, MAT.BRONZE, C.bronze, 6)
    m.sphere(x + c * 0.27 * k, y + 0.03 * k, z + s * 0.27 * k, 0.045 * k, MAT.BRONZE, C.bronze, 6, 0.03 * k)
    const [d, e] = [cos(b + 2.094), sin(b + 2.094)]
    m.poutre([x + c * 0.24 * k, y + 0.34 * k, z + s * 0.24 * k], [x + d * 0.24 * k, y + 0.34 * k, z + e * 0.24 * k], 0.012 * k, MAT.BRONZE, C.bronze, 5)
    for (let j = 0; j < 8; j++) {
      const [u, v] = [(j / 8) * 2 * PI, ((j + 1) / 8) * 2 * PI]
      const q = (w: number): V3 => [x + (c * 0.25 - s * cos(w) * 0.085) * k, y + (1.02 + sin(w) * 0.085) * k, z + (s * 0.25 + c * cos(w) * 0.085) * k]
      m.poutre(q(u), q(v), 0.011 * k, MAT.BRONZE, C.or, 4)
    }
  }
  m.galbe(x, y + 0.66 * k, z, [[0.03 * k, 0], [0.18 * k, 0.05 * k], [0.25 * k, 0.17 * k], [0.24 * k, 0.26 * k], [0.28 * k, 0.29 * k], [0.24 * k, 0.28 * k], [0.18 * k, 0.12 * k]], 18, MAT.BRONZE, C.bronze, 1, 2)
}
function echelle(a: Atelier, x: number, y0: number, z0: number, y1: number, z1: number): void {
  const { m } = a
  for (const s of [-0.22, 0.22]) m.poutre([x + s, y0, z0], [x + s * 0.9, y1, z1], 0.034, MAT.BOIS, C.bois, 6)
  const nb = Math.round((y1 - y0) / 0.27)
  for (let i = 1; i < nb; i++) {
    const u = i / nb
    m.poutre([x - 0.23, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u], [x + 0.23, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u], 0.021, MAT.BOIS, C.boisClair, 5)
  }
}

/* ───────────────────────────── LA SCIERIE ───────────────────────────── */

/** un tronc couché que la hache a entaillé en `coupes` */
function tronc(a: Atelier, x: number, z: number, l: number, r: number, coupes: number[]): void {
  const { m } = a
  const y = r + 0.07
  let u = -l / 2
  for (const c of [...coupes, l / 2 + 1]) {
    const fin = Math.min(l / 2, c - 0.17)
    m.poutre([x + u, y, z], [x + fin, y, z], r, MAT.BOIS, C.bois, 11)
    if (c > l / 2) break
    // l'entaille : deux cônes de bois frais qui se touchent
    m.poutre([x + c - 0.17, y, z], [x + c, y - 0.04, z], r * 0.96, MAT.UNI, C.boisClair, 11, r * 0.5)
    m.poutre([x + c + 0.17, y, z], [x + c, y - 0.04, z], r * 0.96, MAT.UNI, C.boisClair, 11, r * 0.5)
    u = c + 0.17
  }
  for (const s of [-1, 1]) {
    m.poutre([x + (s * l) / 2, y, z], [x + s * (l / 2 + 0.012), y, z], r * 0.86, MAT.UNI, C.boisClair, 11)
    m.poutre([x + s * l * 0.36, 0.05, z - 0.42], [x + s * l * 0.36, 0.05, z + 0.42], 0.06, MAT.BOIS, C.boisSombre, 6)
  }
  // les moignons des branches abattues
  for (const [d, h, s] of [[-0.42, 0.7, -1], [0.05, 0.8, 1], [0.44, 0.6, -1]]) m.poutre([x + d * l, y, z], [x + d * l + 0.12, y + r * h + 0.12, z + s * (r + 0.1)], 0.045, MAT.BOIS, C.bois, 6, 0.035)
}

function copeaux(a: Atelier, x: number, z: number, r: number, nb: number): void {
  const { m } = a
  for (let i = 0; i < nb; i++) {
    const t = m.rnd() * 6.28
    const d = Math.sqrt(m.rnd()) * r
    a.dans(x + cos(t) * d, 0.012, z + sin(t) * d, m.rnd() * 3, () => m.boite(0, 0, 0, 0.07 + m.rnd() * 0.07, 0.015, 0.04, MAT.UNI, i % 3 ? C.boisClair : [222, 190, 138]))
  }
}

function souche(a: Atelier, x: number, z: number, r: number, h: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, 0, () => {
    m.tour(0, -0.1, 0, [[r * 1.45, 0], [r * 1.08, 0.16], [r, h + 0.1]], 11, MAT.BOIS, C.bois)
    m.cylindre(0, h - 0.01, 0, r * 0.97, 0.015, 11, MAT.UNI, C.boisClair)
    for (const k of [0.66, 0.33]) m.cylindre(0, h + 0.004, 0, r * k, 0.006 + (1 - k) * 0.006, 11, MAT.UNI, k > 0.5 ? C.boisClair : [150, 116, 76])
  })
}

/** des planches empilées sur leurs lattes, qui sèchent */
function planches(a: Atelier, x: number, y: number, z: number, l: number, rangs: number): void {
  const { m } = a
  for (let r = 0; r < rangs; r++) {
    for (const s of [-0.38, 0.38]) m.boite(x + s * l, y + r * 0.11, z, 0.07, 0.045, 0.9, MAT.UNI, C.boisSombre)
    for (let i = 0; i < 3; i++) m.boite(x + (m.rnd() - 0.5) * 0.08, y + 0.045 + r * 0.11, z - 0.3 + i * 0.3, l, 0.06, 0.27, MAT.BOIS, (r + i) % 3 ? C.boisClair : [200, 164, 112])
  }
}

/** des planches debout contre un chevalet, écartées pour que l'air passe */
function sechoir(a: Atelier, x: number, z: number, l: number, lac = 0): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, lac, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) m.poutre([s * l * 0.5, -0.1, q * 0.5], [s * l * 0.5, 1.75, -q * 0.06], 0.045, MAT.BOIS, C.boisSombre, 6)
    m.poutre([-l * 0.56, 1.68, 0], [l * 0.56, 1.68, 0], 0.05, MAT.BOIS, C.bois, 7)
    for (const q of [-1, 1])
      for (let u = -l / 2 + 0.16; u < l / 2 - 0.1; u += 0.25) {
        const h = 1.85 + m.rnd() * 0.35
        const c = nuancer(C.boisClair, 0.85 + m.rnd() * 0.35)
        const [z0, z1] = [q * 0.62, q * (0.07 - (h - 1.7) * 0.2)]
        const g: [V3, V3, V3, V3] = [[u, 0.02, z0], [u + 0.2, 0.02, z0], [u + 0.2, h, z1], [u, h, z1]]
        m.quad(q > 0 ? g[0] : g[1], q > 0 ? g[1] : g[0], q > 0 ? g[2] : g[3], q > 0 ? g[3] : g[2], MAT.BOIS, c, m.rnd() * 5, 0.03)
        const e = q * -0.03
        m.quad(...(g.map(([a, b, d]) => [a, b, d + e]) as [V3, V3, V3, V3]), MAT.BOIS, nuancer(c, 0.7), 1, 0.03)
      }
  })
}
/** les membrures d'un navire sur leurs tins : quille le long de Z, l'étrave au sud */
function carene(a: Atelier, x: number, z: number, l: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, 0, () => {
    const Q = 0.42
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) m.boite(0, k * 0.2 - 0.08, -l * 0.42 + i * l * 0.21, 0.62 - k * 0.2, 0.2, 0.2, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.3))
    m.boite(0, Q - 0.1, 0, 0.13, 0.2, l, MAT.BOIS, C.boisClair, true)
    const courbe = (p: V3[], r: number, t: Teinte) => p.slice(1).forEach((q, i) => m.poutre(p[i], q, r, MAT.BOIS, t, 7))
    courbe([[0, Q, l / 2 - 0.05], [0, Q + 0.35, l / 2 + 0.24], [0, Q + 0.8, l / 2 + 0.36], [0, Q + 1.35, l / 2 + 0.3], [0, Q + 1.7, l / 2 + 0.12]], 0.075, C.boisClair)
    courbe([[0, Q, -l / 2 + 0.05], [0, Q + 0.4, -l / 2 - 0.28], [0, Q + 1, -l / 2 - 0.5], [0, Q + 1.7, -l / 2 - 0.42], [0, Q + 2.15, -l / 2 - 0.05], [0, Q + 2.2, -l / 2 + 0.25]], 0.07, C.boisClair)
    // largeur et relevé des fonds à l'abscisse `u` (de -1 à 1)
    const rib = (u: number, v: number): V3 => {
      const w = 0.98 * Math.pow(1 - Math.pow(Math.abs(u), 2.6), 0.7)
      const f = Math.pow(Math.abs(u), 3) * 0.42
      return [w * sin((v * PI) / 2) ** 0.8, Q + 0.06 + f + (0.98 + u * u * 0.22 - f) * (1 - cos((v * PI) / 2)), (u * l) / 2]
    }
    const nb = Math.round(l / 0.42)
    for (let i = 1; i < nb; i++) {
      const u = -1 + (2 * i) / nb
      for (const s of [-1, 1]) courbe([0, 0.25, 0.5, 0.75, 1].map((v) => { const p = rib(u, v); return [p[0] * s, p[1], p[2]] }), 0.038, i % 2 ? C.bois : C.boisClair)
    }
    // les virures déjà posées, plus haut d'un bord que de l'autre
    const virure = (s: number, v0: number, v1: number, u0: number, u1: number) => {
      for (let i = 0; i < 12; i++) {
        const [a0, a1] = [u0 + ((u1 - u0) * i) / 12, u0 + ((u1 - u0) * (i + 1)) / 12]
        const p = [rib(a0, v0), rib(a1, v0), rib(a1, v1), rib(a0, v1)].map((q): V3 => [(q[0] + 0.045) * s, q[1] - 0.02, q[2]])
        const c = nuancer([186, 146, 96], 0.86 + ((v0 * 40) % 3) * 0.09)
        if (s > 0) m.quad(p[1], p[0], p[3], p[2], MAT.BOIS, c, 0, 0.03)
        else m.quad(p[0], p[1], p[2], p[3], MAT.BOIS, c, 0, 0.03)
      }
    }
    for (let k = 0; k < 5; k++) virure(-1, k * 0.14, k * 0.14 + 0.13, -0.94, 0.94 - k * 0.1)
    for (let k = 0; k < 3; k++) virure(1, k * 0.14, k * 0.14 + 0.13, -0.94, 0.9 - k * 0.35)
    for (const s of [-1, 1]) courbe([-0.93, -0.6, -0.2, 0.2, 0.6, 0.93].map((u) => { const p = rib(u, 1); return [p[0] * s, p[1], p[2]] }), 0.045, C.boisClair)
    // les accores qui la tiennent droite
    for (const s of [-1, 1]) for (const u of [-0.55, 0, 0.55]) m.poutre([s * 1.5, -0.1, (u * l) / 2], [s * rib(u, 0.86)[0], rib(u, 0.86)[1], (u * l) / 2], 0.042, MAT.BOIS, C.boisSombre, 6)
  })
}

export const scierie: Batir = (a, n) => {
  const { m } = a
  const g = (x: number, z: number) => sol(a, x, z)

  // la coupe : un tronc couché, ses entailles, ses copeaux
  const TX = -3.6
  const TZ = 3.1
  const YT = g(TX, TZ)
  const coupes = [-0.75, 0.55]
  a.dans(0, YT, 0, 0, () => {
    tronc(a, TX, TZ, 3.7, 0.2, coupes)
    for (const c of coupes) copeaux(a, TX + c, TZ - 0.1, 0.8, 34)
  })
  for (const [x, z, r, h] of [[-6.2, 4.6, 0.3, 0.32], [-1.2, 6.2, 0.26, 0.26], [-6.7, 2, 0.24, 0.4], [3.4, 6, 0.28, 0.3]]) souche(a, x, z, r, h)
  // la hache de rechange, plantée dans sa souche
  a.dans(-6.2, g(-6.2, 4.6) + 0.32, 4.6, 0.5, () => {
    m.poutre([0, 0.06, 0], [-0.34, 0.42, 0.06], 0.017, MAT.BOIS, C.boisClair, 6)
    m.boite(0.02, -0.05, 0, 0.14, 0.17, 0.025, MAT.BRONZE, C.bronze)
  })

  // le tas de grumes, où l'on apporte les bûches
  a.dans(-5.4, g(-5.2, -0.4), -0.6, 0, () => {
    a.grumes(0, 0, [0, 2, 3, 4, 5][n], 3, PI / 2 + 0.06)
    for (const s of [-1, 1]) m.poutre([s * (0.35 + n * 0.21), -0.2, 1.2], [s * (0.38 + n * 0.21), 0.7, 1.2], 0.05, MAT.BOIS, C.boisSombre, 6)
  })

  // le chevalet : la bille est à hauteur de poitrine, un scieur de chaque côté
  const SX = 1.4
  const SZ = 1.7
  const YS = g(SX, SZ)
  a.dans(SX, YS, SZ, 0, () => {
    for (const x of [-1, 1.05]) {
      for (const s of [-1, 1]) m.poutre([x, 0, s * 0.42], [x, 1.02, -s * 0.3], 0.05, MAT.BOIS, C.boisSombre, 6)
      m.poutre([x, 0.24, -0.34], [x, 0.24, 0.34], 0.035, MAT.BOIS, C.bois, 5)
    }
    for (const s of [-1, 1]) {
      m.poutre([s < 0 ? -1.6 : 0.012, 0.79, 0], [s < 0 ? -0.012 : 1.7, 0.79, 0], 0.27, MAT.BOIS, C.bois, 14)
      m.poutre([s < 0 ? -1.612 : 1.7, 0.79, 0], [s < 0 ? -1.6 : 1.712, 0.79, 0], 0.235, MAT.UNI, C.boisClair, 14)
      m.poutre([s * 0.012, 0.79, 0], [s * 0.02, 0.79, 0], 0.272, MAT.UNI, [216, 180, 124], 14)
    }
    m.sphere(0, 0, 0.02, 0.5, MAT.ENDUIT, [206, 170, 112], 12, 0.11)
    for (let i = 0; i < 2 + n; i++) m.cylindre(1.9 + (i % 2) * 0.46, Math.floor(i / 2) * 0.2, 0.62 + (i % 2) * 0.1, 0.2, 0.19, 12, MAT.UNI, nuancer(C.boisClair, 0.9 + (i % 3) * 0.08))
  })
  copeaux(a, SX, SZ, 0.9, 20)
  // les planches fraîches, prêtes à rentrer
  const PX = -0.95
  const PZ = 1.75
  planches(a, PX, g(PX, PZ), PZ, 1.5, 1 + n)

  const FZ = -2.9 // axe du hangar
  const RX = n === 1 ? -0.4 : -1.6 // la pile qui sèche
  let plancher = 0.1
  if (n === 1) {
    // LE CAMP : une hutte de branches et de fougères, un feu, la marmite
    a.dans(1.9, g(1.9, -2.7), -2.7, 0.1, () => {
      const H = 1.95
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const z = -1.25 + i * 0.42
          m.poutre([s * 1.2, -0.1, z], [-s * 0.1, H + 0.12 + m.rnd() * 0.12, z], 0.045, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.4), 6, 0.03)
        }
        for (let r = 0; r < 6; r++)
          for (let i = 0; i < 9; i++) {
            const [u0, u1] = [r / 6 - 0.03, (r + 1.35) / 6]
            const z = -1.42 + i * 0.32 + m.rnd() * 0.05
            const c = nuancer(r % 3 === 1 ? [128, 122, 62] : C.chaume, 0.62 + m.rnd() * 0.5)
            const p = (u: number, z: number): V3 => [s * (1.24 - u * 1.2), u * H + 0.03, z]
            if (s > 0) m.quad(p(u0, z + 0.34), p(u0, z), p(u1, z + 0.03), p(u1, z + 0.31), MAT.CHAUME, c)
            else m.quad(p(u0, z), p(u0, z + 0.34), p(u1, z + 0.31), p(u1, z + 0.03), MAT.CHAUME, c)
          }
      }
      m.poutre([0, H, -1.45], [0, H, 1.6], 0.055, MAT.BOIS, C.boisSombre, 7)
      m.quad([-1.1, 0, -1.3], [1.1, 0, -1.3], [0, H, -1.3], [0, H, -1.3], MAT.CHAUME, nuancer(C.chaume, 0.6))
      // la paillasse et sa peau
      m.sphere(-0.3, 0.05, -0.2, 0.5, MAT.CHAUME, C.chaume, 10, 0.13)
      m.boite(-0.3, 0.13, -0.1, 0.62, 0.05, 1, MAT.TISSU, [118, 88, 62])
    })
    planches(a, RX, g(RX, -2.4), -2.7, 1.7, 3)
    plancher = g(RX, -1.8)
    a.dans(4.3, g(4.3, 0.2), 0.2, 0, () => {
      a.feuDeCamp(0, 0, 0.8)
      for (let i = 0; i < 3; i++) m.poutre([cos(i * 2.09) * 0.55, 0, sin(i * 2.09) * 0.55], [0, 1.15, 0], 0.028, MAT.BOIS, C.boisSombre, 5)
      m.poutre([0, 1.12, 0], [0, 0.72, 0], 0.01, MAT.UNI, C.noir, 4)
      m.galbe(0, 0.48, 0, [[0.05, 0], [0.16, 0.06], [0.18, 0.16], [0.14, 0.24], [0.16, 0.26]], 12, MAT.BRONZE, [96, 74, 52], 1, 2)
      m.poutre([-0.9, 0.16, 0.8], [0.5, 0.16, 1.15], 0.16, MAT.BOIS, C.bois, 9)
      repas(a, -0.95, 0.31, 0.79)
    })
    a.dans(0, g(4.6, 3), 0, 0, () => linge(a, 3.9, 3.4, 5.9, 2.9, 1.35, [[150, 120, 84], P.sable]))
  } else {
    const w = [0, 0, 4.4, 5, 5.6][n]
    const d = n === 4 ? 3.3 : 3
    const h = [0, 0, 2.2, 2.75, 3.3][n]
    a.dans(-0.3, 0, FZ, 0, () => {
      plancher = 0.2
      const base: [number, Teinte] = n === 2 ? [MAT.MOELLON, C.pierre] : [MAT.PIERRE, C.pierreClaire]
      m.boite(0, -0.5, 0, w + 0.3, 0.7, d + 0.2, base[0], base[1])
      m.boite(-1.3, -0.5, 1.74, 1.4, 0.6, 0.44, MAT.PIERRE, C.pierreClaire) // la marche
      for (let i = 0; i < Math.round(w / 0.3); i++) m.boite(-w / 2 + 0.15 + i * 0.3, 0.19, 0, 0.285, 0.028, d, MAT.BOIS, nuancer(C.boisClair, 0.75 + m.rnd() * 0.35))
      const travees = [-w / 2, 0, w / 2]
      for (const x of travees)
        for (const z of [-d / 2, d / 2]) {
          if (n >= 3) m.boite(x, 0.15, z, 0.4, 0.4, 0.4, MAT.PIERRE, C.pierreClaire)
          if (n === 4 && z > 0) a.colonne(x, z, 0.5, h - 0.5, 0.15, MAT.BOIS, P.rouge)
          else m.poutre([x, 0, z], [x, h, z], 0.1, MAT.BOIS, C.bois, 8)
          for (const s of x < -0.1 ? [1] : x > 0.1 ? [-1] : [-1, 1]) m.poutre([x, h - 0.6, z], [x + s * 0.55, h - 0.05, z], 0.05, MAT.BOIS, C.boisSombre, 6)
        }
      for (const z of [-d / 2, d / 2]) m.boite(0, h - 0.12, z, w + 0.3, 0.16, 0.18, MAT.BOIS, C.bois, true)
      // les fermes, que l'on voit d'en dessous
      const pente = [0, 0, 1.45, 1.2, 1.15][n]
      for (const x of travees) {
        m.boite(x, h - 0.1, 0, 0.14, 0.14, d, MAT.BOIS, C.bois, true)
        m.poutre([x, h, 0], [x, h + pente, 0], 0.055, MAT.BOIS, C.boisSombre, 6)
        for (const s of [-1, 1]) m.poutre([x, h + 0.1, 0], [x, h + pente * 0.55, s * d * 0.22], 0.04, MAT.BOIS, C.boisSombre, 5)
      }
      const fond = n === 2 ? h - 0.1 : 1.75 // au-dessus, le jour traverse la halle
      a.dans(0, 0, -d / 2 - 0.02, 0, () => a.planches(-w / 2, w / 2, 0.2, fond, 0, C.boisClair, 0.2))
      a.dans(0, 0, -d / 2 - 0.04, PI, () => a.planches(-w / 2, w / 2, 0.1, fond, 0, P.boisGris, 0.2))
      if (n >= 3) m.boite(0, fond, -d / 2 - 0.03, w, 0.08, 0.14, MAT.BOIS, C.bois, true)
      for (const s of [-1, 1]) {
        m.boite((s * w) / 2, 0.15, -0.2, 0.09, n === 4 ? h - 0.4 : 1.15, d - 0.5, MAT.BOIS, n === 4 ? P.boisGris : C.boisClair)
        if (n === 4) a.dans((s * w) / 2 + s * 0.05, 0, -0.2, (s * PI) / 2, () => a.fenetre(0, 1.3, 0, 0.7, 0.8, P.bleu))
      }
      a.toiture(0, h, 0, w + 0.2, d, pente, n >= 3 ? MAT.TUILE : MAT.CHAUME, n >= 3 ? C.toit : C.chaume, P.boisGris, MAT.BOIS)
      if (n === 4) {
        // le grenier : un comble en travers de la halle, et la poulie qui monte les bois
        const [L, H] = [2.5, 1.35]
        const zf = d / 2 + 0.28
        a.dans(0, h, 0, PI / 2, () => a.toiture(0, H, 0, 2 * zf - 0.1, L, 0.95, MAT.TUILE, C.toit, C.creme, MAT.BOIS, 0.22, true))
        for (const q of [0, PI]) a.dans(0, h, 0, q, () => {
          for (const s of [-1, 1]) {
            a.dans(s * 0.92, 0, zf, 0, () => a.planches(-0.3, 0.3, 0, H, 0, C.creme, 0.15))
            m.boite(s * 1.22, 0, zf, 0.12, H, 0.14, MAT.BOIS, P.rouge)
            m.boite(s * 0.62, 0, zf, 0.1, H, 0.14, MAT.BOIS, P.rouge)
            // les vantaux, rabattus de part et d'autre
            m.boite(s * 0.86, 0.12, zf + 0.09, 0.4, 0.98, 0.04, MAT.BOIS, P.bleu, true)
            for (const y of [0.3, 0.88]) m.boite(s * 0.86, y, zf + 0.115, 0.4, 0.06, 0.02, MAT.BRONZE, C.bronze)
          }
          m.boite(0, H - 0.14, zf, L + 0.1, 0.16, 0.18, MAT.BOIS, C.bois, true)
          m.boite(0, -0.06, zf, L + 0.1, 0.12, 0.24, MAT.BOIS, C.bois, true)
          for (let i = 0; i < 9; i++) m.boite(-1.1 + i * 0.275, H - 0.12, zf + 0.1, 0.12, 0.12, 0.03, MAT.ENDUIT, i % 2 ? P.bleu : P.ocre)
          m.cylindre(0, H + 0.36, zf - 0.05, 0.2, 0.02, 4, MAT.BRONZE, C.bronze)
        })
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) m.boite(s * 1.27, h, -1 + k, 0.08, H, 0.9, MAT.BOIS, nuancer(C.boisClair, 0.8 + k * 0.1))
        // les planches rangées là-haut, que l'on voit par la baie
        m.boite(0, h, 0, L, 0.05, d, MAT.BOIS, C.boisClair)
        for (let i = 0; i < 9; i++) m.boite(-0.4 + (i % 3) * 0.4, h + 0.06 + Math.floor(i / 3) * 0.09, 0.3, 0.34, 0.07, 2.2, MAT.BOIS, nuancer([206, 170, 118], 0.8 + m.rnd() * 0.3))
        m.poutre([0, h + H + 0.12, 0.6], [0, h + H + 0.12, zf + 0.95], 0.07, MAT.BOIS, C.boisSombre, 7)
        m.poutre([-0.05, h + H - 0.06, zf + 0.82], [0.05, h + H - 0.06, zf + 0.82], 0.12, MAT.BOIS, C.bois, 12)
        m.poutre([0, h + H - 0.1, zf + 0.94], [0, h - 0.7, zf + 0.94], 0.016, MAT.CHAUME, C.creme, 5)
        m.sphere(0, h - 0.74, zf + 0.94, 0.06, MAT.BRONZE, C.bronze, 7)
        for (const s of [-1, 1]) m.boite((s * (w + 0.2)) / 2 + s * 0.35, h + pente + 0.1, 0, 0.1, 0.42, 0.42, MAT.ENDUIT, P.bleu, true)
        for (let i = 0; i < 9; i++) m.sphere(-w / 2 + (i * w) / 8, h - 0.02, d / 2 + 0.11, 0.055, MAT.BRONZE, C.bronze, 6)
      }
      planches(a, -1.3, 0.22, -0.75, 1.9, 4 + n * 2)
      // l'établi, son étau de bois, ses outils pendus
      m.boite(1.25, 0.62, -0.95, 1.5, 0.09, 0.6, MAT.BOIS, C.boisClair, true)
      for (const x of [0.6, 1.9]) for (const z of [-1.15, -0.75]) m.poutre([x, 0.2, z], [x, 0.64, z], 0.045, MAT.BOIS, C.bois, 6)
      m.boite(1.2, 0.71, -0.88, 0.9, 0.05, 0.2, MAT.BOIS, [206, 170, 118])
      m.boite(1.86, 0.66, -0.62, 0.2, 0.16, 0.1, MAT.BOIS, C.boisSombre, true)
      m.poutre([-0.1 + 0.7, 1.72, -1.42], [2.1, 1.72, -1.42], 0.03, MAT.BOIS, C.boisSombre, 5)
      for (let i = 0; i < 4; i++) {
        const x = 0.75 + i * 0.36
        m.poutre([x, 1.1, -1.4], [x, 1.68, -1.4], 0.018, MAT.BOIS, C.bois, 5)
        if (i % 2) m.boite(x + 0.05, 1.5, -1.4, 0.17, 0.11, 0.03, MAT.BRONZE, C.bronze, true)
        else m.boite(x, 1.02, -1.4, 0.09, 0.34, 0.012, MAT.BRONZE, C.pierreClaire, true)
      }
      // à la cheville du poteau : le manteau du menuisier
      tunique(a, w / 2 - 0.35, 1.75, d / 2 - 0.05, P.sable, 0.85)
      a.amphore(w / 2 - 0.3, -1, 0.8, 0.22)
    })
    copeaux(a, 1, -0.9, 0.7, 14)
  }
  if (n >= 2 && n < 4) a.dans(6, g(6, 2), 1.9, 0, () => a.grumes(0, 0, n, 2.8, -0.2))
  if (n >= 2) sechoir(a, n === 4 ? -5.2 : 4.6, n === 4 ? -4 : -1.9, 2.2, n === 4 ? 0.35 : -0.3)
  if (n >= 3) sechoir(a, -4.4, -2.7, 2, 0.5)

  if (n >= 3) {
    // la grue : un mât, sa volée, et l'aide au treuil
    const [KX, KZ] = n === 4 ? [3.7, -1.1] : [5.2, 4.6]
    const vol = n === 4 ? 0 : -2.5
    a.dans(KX, g(KX, KZ), KZ, vol, () => {
      const H = n === 4 ? 5.4 : 4.4
      const B = 2.1
      m.poutre([0, -0.2, 0], [0, H, 0], 0.15, MAT.BOIS, C.bois, 10, 0.11)
      m.poutre([-0.55, H - 0.35, 0], [B + 0.15, H + 0.2, 0], 0.095, MAT.BOIS, C.bois, 8)
      m.poutre([0, H - 1.7, 0], [B * 0.62, H, 0], 0.06, MAT.BOIS, C.boisSombre, 7)
      for (const t of [0.6, 2.2, 4.8]) m.poutre([cos(t) * 1.05, -0.2, sin(t) * 1.05], [0, 1.9, 0], 0.07, MAT.BOIS, C.boisSombre, 7)
      m.poutre([B, H + 0.1, -0.06], [B, H + 0.1, 0.06], 0.16, MAT.BOIS, C.boisSombre, 14)
      m.poutre([B - 0.05, H + 0.24, 0], [0.02, H - 0.1, 0.1], 0.015, MAT.CHAUME, C.creme, 4)
      m.poutre([0.02, H - 0.1, 0.13], [0, 0.9, 0.6], 0.015, MAT.CHAUME, C.creme, 4)
      // les joues du treuil
      for (const s of [-1, 1]) m.poutre([s * 0.75, -0.1, 0.62], [s * 0.7, 0.9, 0.62], 0.055, MAT.BOIS, C.boisSombre, 6)
      treuil(a, [0, 0.8, 0.62], [B, H + 0.1, 0], 'm-bille', n === 4 ? 2.75 : 1.25, H - 0.5, [0, 0, 1.22, NORD], 4)
    })
  }
  if (n === 3) a.dans(0, g(1, 5), 0, 0, () => a.charrette(0.3, 5.1, 1.45))
  if (n >= 4) {
    carene(a, 5.9, 1.6, 4.6)
    // les gabarits du charpentier, l'herminette, le chaudron de poix
    a.dans(3.5, g(3.5, 4.6), 4.6, 0.3, () => {
      a.feuDeCamp(0, 0, 0.55)
      m.galbe(0, 0.32, 0, [[0.08, 0], [0.22, 0.08], [0.24, 0.24], [0.2, 0.32], [0.23, 0.35]], 14, MAT.BRONZE, [88, 66, 48], 1, 2)
      m.tour(0, 0.56, 0, [[0.2, 0], [0, 0.005]], 12, MAT.BRONZE, C.noir)
      m.poutre([0.05, 0.5, 0], [0.3, 0.95, 0.1], 0.016, MAT.BOIS, C.bois, 5)
    })
    // la meule à aiguiser, et qui l'use
    a.dans(-1.2, g(-1.2, 4.7), 4.7, 0.4, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) m.poutre([s * 0.17, 0, q * 0.36], [s * 0.17, 0.6, 0], 0.034, MAT.BOIS, C.bois, 6)
      m.boite(0, 0.02, 0, 0.3, 0.16, 0.62, MAT.BOIS, C.boisSombre)
      mouvoir(a, (ici, l) => {
        const p = ici(0, 0.6, 0)
        return (t, F) => F['m-meule'].mettre(p[0], p[1], p[2], l, BLANC, 1, 0, t * 2.4)
      })
      mouvoir(a, (ici, l) => (_, F, actif) => {
        if (actif) compagnon(F, ici(0, 0, 0.72), l + NORD, PORTER, 0, 1)
      })
    })
    a.dans(0, g(-2.6, 5), 0, 0, () => a.drapeau(3.1, g(3.1, 2.7), -4.9, 5.2, P.bleu))
  }
  if (n >= 2) {
    // le coin de la pause : un banc de rondin, l'eau, le pain, le linge
    const [x, z] = n === 4 ? [-3.2, 5.9] : [2.9, 4.1]
    a.dans(x, g(x, z), z, 0.15, () => {
      m.poutre([-0.7, 0.2, 0.5], [0.7, 0.2, 0.5], 0.17, MAT.BOIS, C.bois, 10)
      m.cylindre(0, 0, -0.15, 0.27, 0.36, 12, MAT.BOIS, C.bois)
      repas(a, 0, 0.36, -0.15)
      seau(a, 0.75, -0.1)
      a.panier(-0.7, -0.1, 1, [150, 60, 44])
    })
  }
  if (n >= 2) linge(a, -6.9, -2.6, -6.6, -0.4, 1.4 + g(-6.8, -1.5), [P.sable, P.rouge, C.creme].slice(0, n - 1))
  for (let i = 0; i < 3 + n; i++) copeaux(a, -4 + m.rnd() * 7, 0.5 + m.rnd() * 4, 0.8, 7)

  // ceux qui travaillent : la hache tombe à 0.21 du flanc et à 0.5 devant
  const hache = (c: number, d: number, charge: 'buche' | 'hache' = 'hache'): E => [TX + c - 0.21, TZ - 0.52, SUD, d, ABATTRE, 'hache', charge, YT]
  const tas: E = [-3.75, 0.25, OUEST, 1.4, REPOS, 'buche', null, g(-3.75, 0.25)]
  const scieN: E = [SX, SZ - 0.74, SUD, 11, TIRER, 'scie', null, YS]
  const prendre: E = [PX + 0.1, PZ - 0.85, SUD, 1.6, REPOS, null, 'planches', g(PX, PZ - 0.85)]
  const ranger: E = [RX, n === 1 ? -1.75 : FZ + 0.25, NORD, 1.5, PORTER, 'planches', null, plancher]
  const seuil: E = [RX, -1.15, NORD, 0, REPOS, null, null, 0.1]
  const seuilP: E = [RX, -1.15, NORD, 0, REPOS, null, 'planches', 0.1]
  if (n === 1) a.tache(hache(coupes[1], 9), hache(coupes[0], 8, 'buche'), tas, scieN, prendre, ranger)
  else a.tache(hache(coupes[1], 9), hache(coupes[0], 8, 'buche'), tas)
  if (n === 2) a.tache(scieN, prendre, seuilP, ranger, seuil)
  if (n >= 3) {
    a.tache([SX, SZ - 0.74, SUD, 1, TIRER, 'scie', null, YS])
    a.tache([SX, SZ + 0.74, NORD, 1, TIRER, 'scie', null, YS])
  }
  if (n >= 4) a.tache(prendre, seuilP, ranger, [0.75, FZ - 0.35, NORD, 9, FRAPPER, 'marteau', null, plancher], [-1.1, FZ + 0.5, NORD, 0, REPOS, null, null, plancher], seuil)
}

/* ───────────────────────────── LA CARRIÈRE ───────────────────────────── */

const GRADIN = 1.15 // hauteur d'un gradin
const RECUL = 1.55 // profondeur d'un gradin
const BAIE = 1.4 // on extrait par baies : chacune a son avancement
const AVANCE = [0, 0.4, 0.12, 0.55, 0.28, 0.06, 0.48, 0.2, 0.36, 0, 0.5]

const baie = (x: number) => Math.floor((x + 8.4) / BAIE)
/** où se dresse la paroi du gradin `e`, à l'aplomb de `x` */
const paroi = (e: number, x: number) => -2.2 - e * RECUL - AVANCE[(baie(x) * 4 + e * 7 + 22) % AVANCE.length] + 0.012 * x * x
const grain = (i: number, j: number) => {
  const s = sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s) - 0.5
}

/** un buisson de garrigue : des rameaux en boule, dressés, pas une sphère */
function buisson(a: Atelier, x: number, y: number, z: number, r: number): void {
  const { m } = a
  const c = m.rnd() < 0.5 ? C.olivier : C.vert
  m.sphere(x, y + r * 0.28, z, r * 0.4, MAT.UNI, nuancer(c, 0.42), 7, r * 0.36)
  for (let i = 0; i < 64; i++) {
    const [q, e] = [m.rnd() * 6.28, m.rnd() * 1.5]
    const d: V3 = [sin(q) * cos(e), sin(e), cos(q) * cos(e)]
    // chaque rameau file vers le dehors, à plat ou de chant
    const w = m.rnd() * PI
    const u: V3 = [cos(q) * cos(w) - d[1] * sin(q) * sin(w), cos(e) * sin(w), -sin(q) * cos(w) - d[1] * cos(q) * sin(w)]
    const [l, o] = [r * (0.13 + m.rnd() * 0.08), r * (0.25 + m.rnd() * 0.12)]
    const p = (s: number, t: number): V3 => [x + d[0] * t + u[0] * s * l, y + 0.04 + d[1] * t * 0.95 + u[1] * s * l, z + d[2] * t + u[2] * s * l]
    const f = o + r * (0.45 + m.rnd() * 0.35)
    const g = nuancer(c, 0.55 + d[1] * 0.4 + m.rnd() * 0.35)
    m.quad(p(-0.5, o), p(0.5, o), p(0.9, (o + f) / 2), p(-0.9, (o + f) / 2), MAT.UNI, nuancer(g, 0.8))
    m.quad(p(-0.9, (o + f) / 2), p(0.9, (o + f) / 2), p(0.1, f), p(-0.1, f), MAT.UNI, g)
  }
}
/** la butte naturelle, et la taille en gradins qu'on y a ouverte : une seule nappe */
function frontDeTaille(a: Atelier, gradins: number): void {
  const { m } = a
  const H = gradins * GRADIN + 0.7
  const butte = (x: number, z: number) => {
    const d = Math.hypot(x / 9.5, (z + 6.2) / 6.9)
    const u = Math.max(0, Math.min(1, (1 - d) / 0.5))
    return u * u * (3 - 2 * u) * (H + sin(x * 0.9 + z * 0.4) * 0.35 + sin(z * 1.3 - x * 0.5) * 0.25) - 0.25 * (1 - u)
  }
  const xs: number[] = [-9.7, -9]
  for (let b = 0; b < 12; b++) for (const u of [0.015, 0.36, 0.7, 1.04, 1.385]) xs.push(-8.4 + b * BAIE + u)
  xs.push(9, 9.7)
  interface Rang { z: (x: number) => number; y: number; mur: boolean }
  const rangs: Rang[] = []
  for (let e = 0; e < gradins; e++) {
    for (let k = 0; k <= 4; k++) rangs.push({ z: (x) => paroi(e, x) - k * 0.02, y: e * GRADIN + (e || k ? (k / 4) * GRADIN : -0.4), mur: true })
    if (e < gradins - 1) for (const u of [0.35, 0.7]) rangs.push({ z: (x) => (paroi(e, x) - 0.08) * (1 - u) + paroi(e + 1, x) * u, y: (e + 1) * GRADIN, mur: false })
  }
  const zh = (x: number) => paroi(gradins - 1, x) - 0.08
  for (let k = 1; k <= 8; k++) rangs.push({ z: (x) => zh(x) + ((-13.2 - zh(x)) * k) / 8, y: 99, mur: false })

  // chaque point garde l'écart entre la butte et la taille : là où il change de
  // signe passe la lisière, que l'on découpe net au lieu de la laisser en dents
  interface Point { p: V3; f: number }
  const P: Point[][] = rangs.map((r, j) =>
    xs.map((x, i) => {
      const net = i > 1 && i < xs.length - 2
      const z = r.z(x) + (r.mur && net ? grain(i, j) * 0.13 : 0)
      const px = x + (net && (i - 2) % 5 > 0 && (i - 2) % 5 < 4 ? grain(j, i) * 0.16 : 0)
      const b = butte(px, z)
      const y = r.y > 90 ? b + 0.4 : r.y + (r.mur ? 0 : grain(i + 9, j) * 0.05)
      return { p: [px, Math.min(y, b), z], f: b - y }
    }),
  )
  const pente = (p: V3): V3 => norm([butte(p[0] - 0.3, p[2]) - butte(p[0] + 0.3, p[2]), 0.6, butte(p[0], p[2] - 0.3) - butte(p[0], p[2] + 0.3)])
  const eventail = (q: Point[], sommet: (p: V3) => number) => {
    const s = q.map((o) => sommet(o.p))
    for (let i = 2; i < s.length; i++) m.tri(s[0], s[i - 1], s[i])
  }
  const garder = (q: Point[], signe: number): Point[] =>
    q.flatMap((u, i) => {
      const v = q[(i + 1) % q.length]
      const l: Point[] = u.f * signe >= 0 ? [u] : []
      if (u.f * v.f < 0) {
        const t = u.f / (u.f - v.f)
        l.push({ p: [u.p[0] + (v.p[0] - u.p[0]) * t, u.p[1] + (v.p[1] - u.p[1]) * t, u.p[2] + (v.p[2] - u.p[2]) * t], f: 0 })
      }
      return l
    })
  // l'herbe tient sur le dos de la butte et cède près de la taille
  const verdure = (p: V3): Teinte => {
    const u = Math.max(0, Math.min(1, 0.55 + sin(p[0] * 1.7 + p[2]) * 0.25 + sin(p[2] * 2.3 - p[0] * 0.8) * 0.25))
    return [164 - 50 * u, 140 - 26 * u, 96 - 34 * u]
  }
  for (let j = 0; j < rangs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const q = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]]
      if (q.every((o) => o.p[1] < -0.2)) continue
      const roche = garder(q, 1)
      if (roche.length > 2) {
        const v = 1 + grain(i, j + 40) * 0.04 + grain(baie(xs[i] + 0.1), Math.floor(j / 7)) * 0.1
        const t: Teinte = rangs[j].mur && rangs[j + 1].mur ? [232 * v, 216 * v, 182 * v] : [222 * v, 202 * v, 160 * v]
        const n = norm(cross(sub(q[2].p, q[0].p), sub(q[3].p, q[1].p)))
        eventail(roche, (p) => m.sommet(p, n, t, p[0], p[1], MAT.ROCHE))
      }
      // la pente intacte est du même sol que la plaine : elle s'y fond
      const terre = garder(q, -1)
      if (terre.length > 2) eventail(terre, (p) => m.sommet(p, pente(p), verdure(p), p[0], p[2], MAT.SOL))
    }
  // ce qui pousse et ce qui affleure, partout où la taille n'est pas passée
  const taille = (x: number, z: number) => {
    let e = 0
    while (e < gradins && z < paroi(e, x) + 0.25) e++
    return e === gradins ? 99 : e * GRADIN
  }
  const rocher = (x: number, y: number, z: number, r: number) => a.dans(x, y, z, m.rnd() * 3, () => m.sphere(0, r * 0.1, 0, r, MAT.ROCHE, nuancer([214, 198, 164], 0.8 + m.rnd() * 0.3), 6, r * 0.62))
  for (let i = 0; i < 260; i++) {
    const [x, z] = [(m.rnd() - 0.5) * 18, -13 + m.rnd() * 12.5]
    const b = butte(x, z)
    if (b < 0.25 || b > taille(x, z) + (z < zh(x) - 0.3 ? 0 : -0.25)) continue
    const y = b - 0.05
    if (i % 9 === 0) buisson(a, x, y, z, 0.28 + m.rnd() * 0.35)
    else if (i % 4 === 0) rocher(x, y, z, 0.1 + m.rnd() * 0.28)
    else
      for (let k = 0; k < 7; k++) {
        const [q, l] = [m.rnd() * 6.28, 0.16 + m.rnd() * 0.2]
        const [u, v] = [x + sin(q) * 0.09, z + cos(q) * 0.09]
        m.quad([u - cos(q) * 0.02, y - 0.03, v + sin(q) * 0.02], [u + cos(q) * 0.02, y - 0.03, v - sin(q) * 0.02], [u + sin(q) * l * 0.5, y + l, v + cos(q) * l * 0.5], [u + sin(q) * l * 0.5, y + l, v + cos(q) * l * 0.5], MAT.UNI, nuancer(m.rnd() < 0.6 ? [150, 150, 78] : [186, 164, 96], 0.8 + m.rnd() * 0.3))
      }
  }
  // des blocs détachés masquent la couture entre la roche et la terre
  for (let e = 0; e < gradins; e++)
    for (const s of [-1, 1])
      for (let u = 3; u < 9.2; u += 0.08) {
        const d = butte(s * u, paroi(e, s * u)) - e * GRADIN
        if (d < 0.1 || d > GRADIN * 0.95) continue
        if (m.rnd() < 0.5) rocher(s * u + (m.rnd() - 0.5) * 0.2, e * GRADIN + d * m.rnd(), paroi(e, s * u) + 0.02 + (e ? 0 : m.rnd() * 0.5), 0.1 + m.rnd() * (e ? 0.22 : 0.34))
      }
  // les emboîtures : la ligne de coins qui détachera le prochain bloc
  for (let e = 0; e < gradins; e++)
    for (let b = 1; b < 11; b++) {
      const x = -8.4 + (b + 0.5) * BAIE
      if ((b * 2 + e) % 5 > 1 || butte(x, paroi(e, x)) < (e + 1) * GRADIN + 0.1) continue
      const y = e * GRADIN + 0.62
      for (let i = -2; i <= 2; i++) m.boite(x + i * 0.22, y, paroi(e, x) - 0.06, 0.09, 0.07, 0.17, MAT.UNI, [70, 60, 46], true)
    }
}

function bloc(a: Atelier, x: number, y: number, z: number, w: number, h: number, d: number, l = 0): void {
  const { m } = a
  const v = 0.95 + m.rnd() * 0.1
  a.dans(x, y, z, l, () => m.boite(0, 0, 0, w, h, d, MAT.MARBRE, [C.pierreClaire[0] * v, C.pierreClaire[1] * v, C.pierreClaire[2] * v]))
}

/** un colosse que l'on dégage de la roche : la tête et le torse sont nés, le bas dort encore dans sa gangue */
function colosse(a: Atelier, x: number, y: number, z: number, h: number): void {
  const { m } = a
  const t: Teinte = [230, 216, 186]
  const brut = (x: number, y: number, z: number, w: number, h: number, d: number) => a.dans(x, y, z, (m.rnd() - 0.5) * 0.1, () => m.boite(0, 0, 0, w, h, d, MAT.ROCHE, nuancer([228, 212, 178], 0.9 + m.rnd() * 0.16)))
  a.dans(x, y, z, 0, () => {
    const k = h / 3
    for (let i = 0; i < 6; i++) brut((m.rnd() - 0.5) * 0.1, i * 0.44 * k - 0.05, -0.62, (2.1 - i * 0.16) * k, 0.48 * k, 1.05 + (5 - i) * 0.1)
    for (let i = 0; i < 9; i++) brut(((i % 3) - 1) * 0.5 * k, Math.floor(i / 3) * 0.24 * k - 0.04, 0.3 - Math.floor(i / 3) * 0.05, 0.54 * k, (0.27 - (i % 3 === 1 && i > 5 ? 0.12 : 0)) * k, 0.62 - Math.floor(i / 3) * 0.1)
    // la figure est celle du sculpteur de la cité, tirée du roc : une seule
    // pierre, sans socle, et la main attend encore sa lance de bronze
    const poser = m.sommet
    const sol = m.monde([0, 0, 0])[1]
    m.sommet = (p, n, _c, u, v) => {
      const socle = m.monde([0, 0, 0])[1] < sol + 0.01
      const hampe = Math.hypot(p[0] - 0.268, p[2] - 0.142) < 0.0245 && (p[1] < 0.01 || p[1] > 1.3)
      return poser.call(m, socle ? [0, 0, 0] : hampe ? [0.268, 0.745, 0.142] : p, n, t, u, v, MAT.MARBRE)
    }
    const H = (h * 0.98) / 0.65
    a.statue(0, 0, 0.02 - H * 0.22, H)
    m.sommet = poser
  })
}
function echafaud(a: Atelier, xs: number[], z0: number, z1: number, y: number, etages: number[]): void {
  const { m } = a
  const H = Math.max(...etages) + 0.9
  for (const x of xs) for (const z of [z0, z1]) m.poutre([x, y - 0.1, z], [x + (m.rnd() - 0.5) * 0.05, y + H, z], 0.045, MAT.BOIS, C.bois, 6)
  const [x0, x1] = [xs[0], xs[xs.length - 1]]
  for (const e of etages) {
    for (const z of [z0, z1]) m.poutre([x0 - 0.2, y + e - 0.05, z], [x1 + 0.2, y + e - 0.05, z], 0.035, MAT.BOIS, C.boisSombre, 5)
    for (let i = 0; i < 3; i++) m.boite((x0 + x1) / 2, y + e, z0 + ((z1 - z0) * (i + 0.5)) / 3, x1 - x0 + 0.4, 0.045, (z1 - z0) / 3 - 0.03, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3), true)
    m.poutre([x0 - 0.1, y + e + 0.6, z1], [x1 + 0.1, y + e + 0.6, z1], 0.028, MAT.BOIS, C.bois, 5)
  }
  m.poutre([x0, y, z1], [x1, y + etages[0], z1], 0.03, MAT.BOIS, C.boisSombre, 5)
}

export const carriere: Batir = (a, n) => {
  const { m } = a
  const R = m.rnd
  const g = (x: number, z: number) => sol(a, x, z)
  frontDeTaille(a, n + 1)

  // les éboulis au pied de la paroi, hors des places où l'on pioche
  for (let i = 0; i < 34 + n * 8; i++) {
    const x = -7.4 + R() * 14.8
    const r = 0.05 + R() * R() * 0.26
    const z = paroi(0, x) + 0.2 + R() * 0.55
    if ([-3.5, -2.1, 0.7, 3.5].some((p) => Math.abs(x - p) < 0.65)) continue
    a.dans(x, g(x, z) + r * 0.2, z, R() * 3, () => m.boite(0, -r * 0.3, 0, r * 1.7, r * 1.2, r * 1.4, MAT.ROCHE, nuancer([222, 206, 172], 0.85 + R() * 0.25)))
  }
  const eclats = (x: number, z: number, r: number, nb: number) => {
    for (let i = 0; i < nb; i++) {
      const t = R() * 6.28
      const d = Math.sqrt(R()) * r
      const u = x + cos(t) * d
      const v = z + sin(t) * d
      a.dans(u, g(u, v) - 0.01, v, R() * 3, () => m.boite(0, 0, 0, 0.04 + R() * 0.09, 0.02 + R() * 0.03, 0.04 + R() * 0.05, MAT.ROCHE, nuancer([232, 218, 186], 0.85 + R() * 0.2)))
    }
  }

  // le tas de blocs équarris, rangé en quinconce, chacun à sa marque
  const DX = -5.9
  const DZ = 2.4
  for (let e = 0; e < Math.min(3, 1 + Math.ceil(n / 2)); e++)
    for (let i = 0; i < 3 - e; i++)
      for (let k = 0; k < (n >= 3 ? 2 : 1); k++) {
        const [x, y, z] = [DX - k * 1.02, g(DX, DZ) - 0.03 + e * 0.5, DZ - 1.05 + e * 0.52 + i * 1.04]
        bloc(a, x, y, z, 0.9 + R() * 0.05, 0.48, 0.94, (R() - 0.5) * 0.05)
        if (!k) for (const s of [-1, 1]) m.boite(x + 0.475, y + 0.2, z + s * 0.05, 0.012, 0.16, 0.03, MAT.UNI, P.rouge)
      }

  // le chantier du tailleur : un bloc calé, dont une face est déjà dressée
  const BX = -0.6
  const BZ = 2.9
  const YB = g(BX, BZ)
  a.dans(BX, YB, BZ, 0, () => {
    for (const s of [-0.42, 0.42]) m.boite(s, 0, 0, 0.14, 0.08, 0.8, MAT.BOIS, C.bois)
    m.boite(0, 0.08, 0, 1.3, 0.42, 0.74, MAT.MARBRE, C.pierreClaire, true)
    m.boite(0.3, 0.5, 0.06, 0.66, 0.05, 0.6, MAT.ROCHE, [240, 226, 194])
    // l'équerre et le ciseau de rechange
    m.boite(-0.42, 0.5, 0.22, 0.34, 0.02, 0.035, MAT.BRONZE, C.bronze)
    m.boite(-0.57, 0.5, 0.12, 0.035, 0.02, 0.22, MAT.BRONZE, C.bronze)
  })
  eclats(BX, BZ - 0.2, 1.4, 70)

  // boire, manger, se changer
  const pause = n >= 3 ? [6.9, 4.9] : [2.6, 4.2]
  a.dans(pause[0], g(pause[0], pause[1]), pause[1], -0.2, () => {
    bloc(a, 0, 0, 0, 0.7, 0.36, 0.5)
    repas(a, 0, 0.36, 0)
    for (const x of [-0.75, 0.75]) bloc(a, x, -0.03, 0.15, 0.4, 0.3, 0.4, 0.3)
    seau(a, 0.5, -0.5)
    a.amphore(-0.45, -0.45, 1)
    if (n >= 2) a.amphore(-0.75, -0.3, 0.85)
  })
  if (n < 3) linge(a, 3.9, 4.9, 5.7, 4.5, 1.35 + g(5, 4.7), [P.sable, [140, 112, 80]])

  if (n === 1) {
    // LE CAMP : une peau tendue sur des perches, un feu, la civière
    a.dans(5.3, g(5.3, 1.4), 1.4, -0.35, () => {
      for (const [x, z, h] of [[-1.1, 0.9, 1.7], [1.1, 0.9, 1.6], [-1.2, -0.9, 0.85], [1.2, -0.9, 0.8]]) m.poutre([x * 1.06, -0.1, z * 1.05], [x, h, z], 0.045, MAT.BOIS, C.boisSombre, 6)
      const p = (i: number, j: number): V3 => {
        const [u, v] = [i / 6, j / 6]
        return [-1.25 + u * 2.5, 0.85 + v * 0.85 - sin(u * PI) * 0.12 * (1.2 - v * 0.5) - (i % 6 ? 0 : 0.05), -1.05 + v * 2.1]
      }
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) m.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), MAT.TISSU, nuancer((i + j * 2) % 5 < 2 ? [150, 112, 76] : [128, 94, 64], 0.9 + R() * 0.2))
      m.boite(0.3, 0, -0.2, 1.5, 0.09, 0.7, MAT.CHAUME, C.chaume)
      m.boite(0.3, 0.09, -0.2, 1.3, 0.04, 0.62, MAT.TISSU, P.terre)
      for (let i = 0; i < 3; i++) m.poutre([-1 + i * 0.12, 0, 0.75], [-1.05 + i * 0.05, 1.05, 0.88], 0.018, MAT.BOIS, C.boisClair, 5)
    })
    a.dans(0, g(4.4, 3.2), 0, 0, () => a.feuDeCamp(4.4, 3.1, 0.75))
    a.dans(2.4, g(2.4, 1.2), 1.2, 0.5, () => {
      for (const s of [-1, 1]) m.poutre([-1.1, 0.12, s * 0.28], [1.1, 0.12, s * 0.28], 0.035, MAT.BOIS, C.bois, 6)
      for (let i = 0; i < 5; i++) m.boite(-0.55 + i * 0.27, 0.13, 0, 0.2, 0.04, 0.66, MAT.BOIS, C.boisClair, true)
      bloc(a, 0, 0.17, 0, 0.6, 0.34, 0.45, 0.2)
    })
  }
  if (n === 2 || n === 3) {
    // la chèvre : deux jambes et un étai, le treuil entre les jambes, le bloc au bout
    const KX = 5.9
    const KZ = 2.2
    a.dans(KX, g(KX, KZ), KZ, 0, () => {
      const H = 4.4
      for (const s of [-1, 1]) m.poutre([s * 1.2, -0.1, 0.95], [s * 0.06, H, 0], 0.1, MAT.BOIS, C.bois, 9, 0.08)
      m.poutre([0, -0.1, -1.7], [0, H, 0], 0.085, MAT.BOIS, C.boisSombre, 8)
      m.poutre([-0.75, 1.75, 0.57], [0.75, 1.75, 0.57], 0.05, MAT.BOIS, C.boisSombre, 6)
      m.poutre([-0.06, H - 0.22, 0], [0.06, H - 0.22, 0], 0.18, MAT.BOIS, C.boisSombre, 14)
      m.poutre([0, H - 0.22, 0.17], [0, 0.85, 0.7], 0.018, MAT.CHAUME, C.creme, 5)
      treuil(a, [0, 0.74, 0.77], [0, H - 0.3, -0.16], 'm-bloc', 1.42, 2.75, [0, 0, 1.34, NORD])
      for (let i = 0; i < 3; i++) m.poutre([-0.5, 0.08, -0.45 + i * 0.3], [0.5, 0.08, -0.45 + i * 0.3], 0.08, MAT.BOIS, C.bois, 8)
    })
  }
  if (n >= 2) {
    // la cabane aux outils
    const [x, z] = [-7, -0.6]
    a.dans(x, g(x, z) - 0.05, z, 0.5, () => {
      if (n === 2) {
        colombage(a, -0.9, 0.9, 1.5, P.sable, 0.5)
        for (const s of [-1, 1]) m.poutre([s * 0.85, 0, 1.3], [s * 0.85, 1.95, 1.3], 0.055, MAT.BOIS, C.bois, 6)
        a.dans(0, 0, 0.65, 0, () => appentis(a, 1.9, 1.3, 1.5, 1.95, MAT.CHAUME, C.chaume))
      } else {
        m.boite(0, 0, 0, 1.9, 1.9, 0.2, MAT.MOELLON, C.pierre)
        for (const s of [-1, 1]) m.boite(s * 0.95, 0, 0.6, 0.18, 1.9, 1.35, MAT.MOELLON, C.pierre)
        a.dans(0, 0, 0.65, 0, () => appentis(a, 2, 1.4, 1.9, 2.2, MAT.TUILE, C.toit))
      }
      for (let i = 0; i < 4; i++) {
        m.poutre([-0.6 + i * 0.35, 0, 0.4], [-0.6 + i * 0.35, 1.1, 0.14], 0.018, MAT.BOIS, C.boisClair, 5)
        m.poutre([-0.76 + i * 0.35, 1.02, 0.16], [-0.44 + i * 0.35, 1.02, 0.16], 0.022, MAT.BRONZE, C.bronze, 5, 0.006)
      }
      a.panier(0.55, 0.9, 1, [200, 188, 160])
    })
  }
  const RX = 3.5 // la rampe
  const Z1 = paroi(0, RX) - 0.1
  const Z0 = 1.3
  if (n >= 3) {
    const y0 = g(RX, Z0)
    const y1 = GRADIN + 0.04
    for (const s of [-0.62, 0.62]) {
      m.poutre([RX + s, y0 - 0.04, Z0 + 0.1], [RX + s, y1 - 0.02, Z1 - 0.1], 0.07, MAT.BOIS, C.bois, 7)
      for (const u of [0.45, 0.85]) m.poutre([RX + s, -0.1, Z0 + (Z1 - Z0) * u], [RX + s, y0 + (y1 - y0) * u, Z0 + (Z1 - Z0) * u], 0.06, MAT.BOIS, C.boisSombre, 6)
    }
    m.quad([RX - 0.6, y0, Z0], [RX + 0.6, y0, Z0], [RX + 0.6, y1, Z1], [RX - 0.6, y1, Z1], MAT.BOIS, C.boisClair)
    for (let i = 1; i < 11; i++) {
      const u = i / 11
      m.boite(RX, y0 + (y1 - y0) * u - 0.02, Z0 + (Z1 - Z0) * u, 1.16, 0.045, 0.06, MAT.BOIS, C.boisSombre)
    }
    // les gradins se rejoignent par des échelles
    const ex = -0.7
    for (let e = 1; e < n; e++) {
      const x = e % 2 ? ex : ex + 2.8
      echelle(a, x, GRADIN * e, paroi(e, x) + 0.5, GRADIN * (e + 1) + 0.5, paroi(e, x) + 0.02)
    }
    bloc(a, -2.1, GRADIN, paroi(1, -2.1) + 0.55, 0.9, 0.5, 0.6, 0.12)
    for (const [e, x] of [[1, 5], [2, 0.7], [2, 4.9]].slice(0, n - 1)) {
      bloc(a, x, GRADIN * e, paroi(e, x) + 0.6, 0.8, 0.45, 0.55, R() * 0.4)
      m.poutre([x + 0.6, GRADIN * e, paroi(e, x) + 0.8], [x + 0.5, GRADIN * e + 1.1, paroi(e, x) + 0.05], 0.022, MAT.BRONZE, C.pierreSombre, 5)
    }
  }
  // la voie du traîneau : des madriers à demi enterrés, du front au tas
  const [ax, az, bx, bz] = [0.9, -0.5, -3.3, 1.55]
  const voie = Math.atan2(bx - ax, bz - az)
  if (n >= 3)
    for (let i = 0; i <= 11; i++) {
      const u = -0.1 + i * 0.105
      const x = ax + (bx - ax) * u
      const z = az + (bz - az) * u
      a.dans(x, g(x, z) - 0.06, z, voie + (R() - 0.5) * 0.06, () => m.boite(0, 0, 0, 1.15, 0.085, 0.16, MAT.BOIS, nuancer(C.bois, 0.75 + R() * 0.4)))
    }
  const SX = -4.3 // l'atelier du sculpteur
  const SZ = 5.8
  const YA = g(SX, SZ)
  if (n >= 3) {
    a.dans(SX, YA, SZ, 0, () => {
      if (n === 3) {
        // un vélum rayé sur quatre mâts
        for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) m.poutre([x, -0.1, z], [x, z < 0 ? 2.35 : 2, z], 0.05, MAT.BOIS, C.bois, 7)
        const p = (i: number, j: number): V3 => [-1.75 + i * 0.35, 2.4 - (j / 5) * 0.36 - sin((i / 10) * PI) * 0.12 - sin((j / 5) * PI) * 0.1, -1.15 + (j / 5) * 2.3]
        for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) m.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), MAT.TISSU, i % 2 ? C.creme : P.ocre)
      } else {
        m.boite(0, -0.3, 0, 3.7, 0.36, 2.7, MAT.PIERRE, C.pierreClaire)
        for (const x of [-0.8, 0.8]) a.colonne(x, -1.1, 0.06, 2.6, 0.13)
        for (const x of [-0.8, 0.8]) a.colonne(x, 1.1, 0.06, 2.6, 0.13)
        // deux murs seulement : du chemin, on voit la statue à contre-jour des gradins
        for (const s of [-1, 1]) {
          m.boite(s * 1.74, 1.55, 0, 0.22, 0.12, 2.3, MAT.ENDUIT, P.bleu, true)
          m.boite(s * 1.74, 1.67, 0, 0.23, 0.05, 2.3, MAT.ENDUIT, P.ocre, true)
          m.boite(s * 1.7, 0.06, 0, 0.18, 2.6, 2.2, MAT.PIERRE, C.pierreClaire)
        }
        for (const q of [0, PI]) for (let i = 0; i < 9; i++) a.dans(0, 0, 0, q, () => m.boite(-1.6 + i * 0.4, 2.7, 1.31, 0.13, 0.15, 0.03, MAT.ENDUIT, i % 2 ? P.bleu : P.rouge))
        m.boite(0, 2.66, 0, 3.7, 0.24, 2.6, MAT.MARBRE, P.marbre, true)
        a.toiture(0, 2.9, 0, 3.6, 2.6, 0.75, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT, 0.3, true)
      }
      const y = n === 3 ? 0 : 0.06
      // la figure debout sort de son bloc ; à côté, une tête sur sa selle
      bloc(a, 0, y, 0.25, 0.8, 0.3, 0.7)
      drape(m, 0, y + 0.3, 0.25, [[0.3, 0, 0.06], [0.27, 0.4, 0.08], [0.22, 0.75, 0.07], [0.19, 0.95, 0.04], [0.24, 1.2, 0.04], [0.22, 1.33, 0.02], [0.07, 1.42, 0], [0.065, 1.5, 0]], 0.75, 9, MAT.MARBRE, P.marbre, 32)
      m.sphere(0, y + 1.88, 0.23, 0.1, MAT.MARBRE, P.marbre, 13, 0.125)
      m.sphere(0, y + 1.92, 0.27, 0.115, MAT.MARBRE, nuancer(P.marbre, 0.9), 11, 0.12)
      m.boite(-0.32, y + 0.3, 0.36, 0.34, 0.95, 0.42, MAT.ROCHE, [236, 222, 190])
      m.cylindre(1.05, y, -0.2, 0.17, 0.75, 10, MAT.BOIS, C.bois)
      m.sphere(1.05, y + 0.93, -0.2, 0.12, MAT.MARBRE, P.marbre, 13, 0.16)
      m.poutre([1.05, y + 0.95, -0.32], [1.05, y + 0.9, -0.345], 0.014, MAT.MARBRE, P.marbre, 5, 0.02)
      m.boite(-1.1, y + 0.5, 0.45, 0.8, 0.06, 0.5, MAT.BOIS, C.boisClair, true)
      for (const u of [-0.32, 0.32]) m.boite(-1.1 + u, y, 0.45, 0.07, 0.5, 0.42, MAT.BOIS, C.bois)
      for (let i = 0; i < 5; i++) m.poutre([-1.4 + i * 0.12, y + 0.57, 0.3], [-1.38 + i * 0.12, y + 0.57, 0.52], 0.014, MAT.BRONZE, C.pierreSombre, 5, 0.007)
      a.panier(-0.75, -0.4, 0.8, [226, 214, 184], y)
      if (n === 4) a.dans(1.58, 0, 0.45, -PI / 2, () => tunique(a, 0, 1.9, 0, P.bleu, 0.85))
    })
    eclats(SX, SZ - 1.2, 1.2, 46)
  }
  if (n >= 4) {
    // LA GRANDE GRUE : deux mâts haubanés, et l'homme dans la roue pour moteur
    const KX = 6
    const KZ = 2.1
    a.dans(KX, g(KX, KZ), KZ, 0, () => {
      const H = 7
      const tete: V3 = [0, H, -1.15]
      for (const s of [-1, 1]) m.poutre([s * 1.05, -0.2, 0.7], [s * 0.12, H, -1.15], 0.13, MAT.BOIS, C.bois, 10, 0.09)
      for (const u of [0.32, 0.55, 0.78]) m.poutre([-1.05 + 0.93 * u, H * u, 0.7 - 1.85 * u], [1.05 - 0.93 * u, H * u, 0.7 - 1.85 * u], 0.055, MAT.BOIS, C.boisSombre, 6)
      for (const [x, z] of [[-2.2, 3.4], [1.6, 3.9]]) {
        m.poutre(tete, [x, 0.12, z], 0.016, MAT.CHAUME, C.creme, 4)
        m.poutre([x - 0.05, -0.2, z - 0.1], [x + 0.06, 0.35, z + 0.14], 0.05, MAT.BOIS, C.boisSombre, 6)
      }
      m.boite(0, H - 0.08, -1.15, 0.5, 0.18, 0.3, MAT.BOIS, C.boisSombre, true)
      m.poutre([-0.07, H - 0.3, -1.3], [0.07, H - 0.3, -1.3], 0.2, MAT.BOIS, C.boisSombre, 16)
      m.poutre([-0.2, H - 0.4, -1.1], [-0.15, 1.3, 0.62], 0.018, MAT.CHAUME, C.creme, 5)
      // les chaises qui portent l'arbre de la roue
      const [WX, WY, WZ] = [-1.55, 1.25, 0.62]
      for (const x of [-2.2, -1]) for (const s of [-1, 1]) m.poutre([x, -0.1, WZ + s * 0.75], [x, WY + 0.05, WZ + s * 0.05], 0.06, MAT.BOIS, C.boisSombre, 6)
      mouvoir(a, (ici, l) => (t, F, actif) => {
        const u = levee(t, 44)
        const c = ici(WX, WY, WZ)
        F['m-cage'].mettre(c[0], c[1], c[2], l, BLANC, 1, 0, -u * 22)
        const h = ici(0, H - 0.45, -1.38)
        const p = ici(0, 1.5 + u * 4.2, -1.38)
        F['m-bloc'].mettre(p[0], p[1], p[2], l + sin(t * 0.5) * 0.06, BLANC)
        cordeVive(F, h, p[1])
        if (actif) compagnon(F, ici(WX, WY - 1, WZ), l + (levee(t + 0.1, 44) < u ? SUD : NORD), REPOS, enCharge(t, 44) ? 0.35 : 0)
      })
    })
    // les fûts de colonnes ébauchés pour le temple, l'un déjà cannelé
    for (let i = 0; i < 2; i++) {
      const z = 5 + i * 0.95
      a.dans(1.6, g(1.6, z) + 0.36, z, 0.03 * i, () => {
        m.poutre([-1.5, 0.06, 0], [1.5, 0.06, 0], i ? 0.36 : 0.33, MAT.MARBRE, P.marbre, 20)
        if (!i) for (let k = 0; k < 16; k++) m.poutre([-1.5, 0.06 + sin(k * 0.3927) * 0.325, cos(k * 0.3927) * 0.325], [1.5, 0.06 + sin(k * 0.3927) * 0.325, cos(k * 0.3927) * 0.325], 0.035, MAT.MARBRE, P.marbre, 6)
        for (const s of [-1, 1]) m.boite(s, -0.36, 0, 0.18, 0.14, 0.8, MAT.BOIS, C.bois)
      })
    }
    // un chapiteau dorique terminé, posé à l'envers comme on les transporte
    a.dans(3.9, g(3.9, 5.2), 5.2, 0.3, () => {
      m.boite(0, 0, 0, 0.85, 0.16, 0.85, MAT.MARBRE, P.marbre)
      m.galbe(0, 0.16, 0, [[0.4, 0], [0.36, 0.08], [0.26, 0.17], [0.25, 0.26], [0, 0.26]], 20, MAT.MARBRE, P.marbre, 1, 2)
    })
    // le colosse dans la paroi, son échafaud et ses étendards
    const cz = paroi(2, -3.5)
    colosse(a, -3.5, GRADIN * 2, cz + 0.42, 3.8)
    // d'un seul côté : la figure se voit de la plaine
    echafaud(a, [-3.05, -1.85], cz + 0.95, cz + 1.42, GRADIN * 2, [1.2, 2.3])
    a.dans(0, 0, 0, 0, () => {
      a.drapeau(-6.2, 2.6, -4.6, 2.6, P.bleu)
      a.drapeau(6, 2.6, -4.6, 2.6, P.bleu)
    })
  } else if (n === 3) {
    a.dans(1.6, g(1.6, 5.2) + 0.3, 5.2, 0.05, () => {
      m.poutre([-1, 0.06, 0], [1, 0.06, 0], 0.34, MAT.MARBRE, P.marbre, 14)
      for (const s of [-0.7, 0.7]) m.boite(s, -0.34, 0, 0.18, 0.14, 0.8, MAT.BOIS, C.bois)
    })
  }

  // la pioche mord à 0.6 devant l'épaule
  const piocher = (x: number, d: number, e = 0, charge: 'bloc' | 'pioche' = 'pioche'): E => [x + 0.21, paroi(e, x) + 0.6, NORD, d, ABATTRE, 'pioche', charge, e ? e * GRADIN : g(x, paroi(0, x) + 0.6)]
  const tasDe = (z: number): E => [DX + 0.98, z, OUEST, 1.5, PORTER, 'bloc', null, g(DX + 1, z)]
  const tailler: E[] = [
    [BX - 0.35, BZ - 0.66, SUD, 9, FRAPPER, 'taille', null, YB],
    [BX - 0.99, BZ - 0.72, SUD, 0, REPOS, null, null, YB],
    [BX - 0.96, BZ + 0.1, EST, 8, FRAPPER, 'taille', null, YB],
    [BX - 0.99, BZ - 0.72, SUD, 0, REPOS, null, null, YB],
  ]
  if (n === 1) a.tache(piocher(-2.1, 9), piocher(-3.5, 7, 0, 'bloc'), tasDe(1.7), ...tailler.slice(0, 1))
  else a.tache(piocher(-2.1, 9), piocher(-3.5, 8, 0, 'bloc'), tasDe(1.7))
  // au niveau 4 le tailleur partage son temps avec la statue
  const YS = YA + (n >= 4 ? 0.06 : 0)
  if (n === 2) a.tache(...tailler)
  if (n >= 3) a.tache(...tailler.slice(0, 3), [SX, SZ - 1.9, OUEST, 0, REPOS, null, null, g(SX, SZ - 1.9)], [SX - 0.12, SZ - 0.52, SUD, 12, FRAPPER, 'taille', null, YS], [SX, SZ - 1.9, OUEST, 0, REPOS, null, null, g(SX, SZ - 1.9)], tailler[3])
  if (n === 3) a.tache(piocher(0.7, 6, 0, 'bloc'), tasDe(2.7))
  if (n >= 4) {
    a.tache([ax, az, voie, 3.5, PORTER, 'traineau', 'traineau', g(ax, az)], [bx, bz, voie, 2.5, PORTER, 'traineau', 'traineauVide', g(bx, bz)])
    const haut: E = [RX, Z1 - 0.35, NORD, 0, REPOS, null, null, GRADIN]
    const pied: E = [RX, Z0, NORD, 0, REPOS, null, null, g(RX, Z0)]
    const avec = (e: E): E => [e[0], e[1], e[2], e[3], e[4], e[5], 'bloc', e[7]]
    a.tache(piocher(2.1, 9, 1, 'bloc'), avec(haut), avec(pied), [3.2, 3.6, SUD, 1.6, PORTER, 'bloc', null, g(3.2, 3.6)], pied, haut)
    bloc(a, 3.2, g(3.2, 4.2), 4.15, 0.8, 0.42, 0.5, 0.1)
  }
}

/* ────────────────────────────── LA FORGE ────────────────────────────── */

const riche = (n: number) => n >= 3

/** un lit de braises : la matière du feu, à plat */
function brasier(a: Atelier, x: number, y: number, z: number, w: number, d: number): void {
  const { m } = a
  m.panneau([[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]], [[-0.7, 0], [0.7, 0], [0.7, 0.2], [-0.7, 0.2]], [0, 1, 0], MAT.FEU, C.or)
  for (let i = 0; i < 70; i++) m.sphere(x + (m.rnd() - 0.5) * w, y + 0.005, z + (m.rnd() - 0.5) * d, 0.025 + m.rnd() * 0.04, MAT.ROCHE, nuancer([64, 52, 46], 0.7 + m.rnd() * 0.6), 5, 0.03)
}

/** la hotte : un tronc de pyramide adossé au mur */
function hotte(a: Atelier, x: number, z: number, y0: number, w0: number, d0: number, y1: number, w1: number, d1: number, mat: number, t: Teinte): void {
  const { m } = a
  const c = (y: number, w: number, d: number): V3[] => [[x - w / 2, y, z + d], [x + w / 2, y, z + d], [x + w / 2, y, z], [x - w / 2, y, z]]
  const [b, h] = [c(y0, w0, d0), c(y1, w1, d1)]
  for (const i of [0, 1, 3]) {
    const j = (i + 1) % 4
    m.quad(b[i], b[j], h[j], h[i], mat, t)
  }
  m.boite(x, y0 - 0.14, z + d0 / 2, w0 + 0.08, 0.15, d0 + 0.06, MAT.BOIS, C.boisSombre, true)
}

/** un four à bronze en argile, cerclé, sa gueule vers +Z */
function four(a: Atelier, x: number, z: number, r: number, H: number, gueule = true): void {
  const { m } = a
  const t = nuancer(P.terre, 0.96)
  m.tour(x, 0, z, [[r * 1.1, 0], [r * 1.1, 0.22], [r * 1.02, 0.26]], 20, MAT.MOELLON, C.pierre)
  m.galbe(x, 0.24, z, [[r, 0], [r * 1.03, H * 0.25], [r * 0.84, H * 0.52], [r * 0.5, H * 0.8], [r * 0.4, H]], 22, MAT.ENDUIT, t, 1, 3)
  m.tour(x, 0.24 + H, z, [[r * 0.4, 0], [r * 0.48, 0.04], [r * 0.48, 0.12], [r * 0.34, 0.12], [r * 0.3, -0.4]], 18, MAT.ENDUIT, nuancer(t, 0.62))
  // la suie sous le col, les cercles de corde et d'argile
  for (const [u, k] of [[0.3, 1.035], [0.55, 0.83]]) m.tour(x, 0.24 + H * u, z, [[r * k - 0.02, 0], [r * k + 0.025, 0.03], [r * k - 0.02, 0.07]], 22, MAT.ENDUIT, nuancer(t, 0.75))
  a.fumee(x, H + 0.5, z, 0.9)
  if (!gueule) return
  a.dans(x, 0, z + r * 0.94, 0, () => {
    for (const s of [-1, 1]) m.boite(s * 0.4, 0, 0, 0.2, 0.75, 0.4, MAT.PIERRE, C.pierreClaire)
    m.boite(0, 0.75, 0, 1.06, 0.18, 0.42, MAT.PIERRE, C.pierreClaire, true)
    m.boite(0, 0, 0.04, 0.6, 0.34, 0.4, MAT.PIERRE, C.pierreSombre)
    m.boite(0, 0.3, -0.06, 0.6, 0.45, 0.1, MAT.UNI, [44, 30, 24])
    brasier(a, 0, 0.36, 0.1, 0.56, 0.26)
    a.flamme(0, 0.34, 0.06, 0.42, 1.3)
  })
}

/** la statue qui sort de terre : le moule ouvert, le creuset au-dessus, le bronze qui coule */
function coulee(a: Atelier, x: number, z: number): void {
  const { m } = a
  const argile = nuancer(P.rose, 0.92)
  a.dans(x, 0, z, 0, () => {
    // la fosse, cernée de briques
    for (let i = 0; i < 18; i++) a.dans(sin(i * 0.349) * 0.92, 0, cos(i * 0.349) * 0.92, i * 0.349, () => m.boite(0, -0.05, 0, 0.3, 0.17, 0.2, MAT.ENDUIT, nuancer(C.argile, 0.75 + m.rnd() * 0.35)))
    m.cylindre(0, 0, 0, 0.84, 0.02, 20, MAT.ENDUIT, [84, 66, 50])
    // la déesse sort du moule ; le socle reste sous terre, elle n'est pas encore dressée
    a.statue(0, 0, -0.56, 2.45, true)
    for (const [x, z] of [[-0.3, -0.2], [0.05, -0.32]]) m.poutre([x, 0.1, z], [x * 0.8, 1.45, z * 0.9], 0.022, MAT.BRONZE, C.pierreSombre, 5)
    // les deux chapes d'argile : l'une encore en place derrière, l'autre déposée
    const chape = (r: number, h: number, a0: number, a1: number, ep: number) => {
      const p = (q: number, y: number, e: number): V3 => [sin(q) * (r + e), y, cos(q) * (r + e)]
      for (let i = 0; i < 9; i++) {
        const [b, c] = [a0 + ((a1 - a0) * i) / 9, a0 + ((a1 - a0) * (i + 1)) / 9]
        for (let j = 0; j < 4; j++) {
          const [y0, y1] = [(j * h) / 4, ((j + 1) * h) / 4]
          m.quad(p(b, y0, ep), p(c, y0, ep), p(c, y1, ep), p(b, y1, ep), MAT.ENDUIT, nuancer(argile, 0.86 + ((i * 3 + j) % 4) * 0.06))
          m.quad(p(c, y0, 0), p(b, y0, 0), p(b, y1, 0), p(c, y1, 0), MAT.ENDUIT, nuancer(argile, 0.55))
        }
        m.quad(p(b, h, ep), p(c, h, ep), p(c, h, 0), p(b, h, 0), MAT.ENDUIT, argile)
      }
      for (const q of [a0, a1]) m.quad(p(q, 0, 0), p(q, 0, ep), p(q, h, ep), p(q, h, 0), MAT.ENDUIT, nuancer(argile, 0.8))
      for (const u of [0.25, 0.7]) for (let i = 0; i < 9; i++) m.poutre(p(a0 + ((a1 - a0) * i) / 9, h * u, ep + 0.01), p(a0 + ((a1 - a0) * (i + 1)) / 9, h * u, ep + 0.01), 0.018, MAT.CHAUME, C.creme, 4)
    }
    chape(0.52, 1.25, 1.75, 4.55, 0.1)
    // le portique et le creuset suspendu
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) m.poutre([s * 1.12, -0.05, q * 0.5], [s * 1.04, 2.75, 0], 0.06, MAT.BOIS, C.bois, 7)
      m.poutre([s * 1.12, 1.1, -0.32], [s * 1.12, 1.1, 0.32], 0.035, MAT.BOIS, C.boisSombre, 5)
    }
    m.poutre([-1.25, 2.72, 0], [1.25, 2.72, 0], 0.075, MAT.BOIS, C.bois, 8)
    for (const s of [-1, 1]) m.poutre([0.62, 2.7, 0], [0.62 + s * 0.16, 2.28, 0], 0.012, MAT.BRONZE, C.pierreSombre, 4)
    m.galbe(0.62, 2, 0, [[0.05, 0], [0.15, 0.04], [0.19, 0.18], [0.17, 0.3], [0.2, 0.33]], 14, MAT.ENDUIT, [92, 74, 62], 1, 2)
    braise(m, 0.62, 2.31, 0, 0.26, 0.02, 0.26, 0.42)
    m.poutre([0.44, 2.29, 0], [0.33, 2.24, 0], 0.03, MAT.ENDUIT, [92, 74, 62], 7)
  })
  a.feux.push([...m.monde([x + 0.6, 2.4, z + 0.2]), 1.3])
}

/** l'étalage des armes : râtelier, panoplie dressée, boucliers au mur de bois */
function panoplie(a: Atelier, x: number, z: number, lac: number, large: boolean): void {
  const { m } = a
  a.dans(x, 0, z, lac, () => {
    const l = large ? 1.25 : 0.95
    for (const s of [-1, 1]) {
      m.poutre([s * l, 0, 0], [s * l, 1.6, -0.05], 0.05, MAT.BOIS, C.bois, 7)
      m.boite(s * l, 0, 0, 0.12, 0.07, 0.62, MAT.BOIS, C.boisSombre)
    }
    for (const y of [0.4, 1.35]) m.boite(0, y, -0.02, l * 2.05, 0.07, 0.08, MAT.BOIS, C.boisSombre, true)
    const nb = large ? 6 : 4
    for (let i = 0; i < nb; i++) {
      const u = -l + 0.2 + (i * (2 * l - 0.4)) / (nb - 1)
      lance(a, [u, 0.02, 0.24], [u + 0.02, 1.95, -0.06])
    }
    bouclier(a, -l * 0.5, 0.82, 0.13, 0.33, P.bleu)
    bouclier(a, l * 0.5, 0.82, 0.13, 0.33, large ? P.rouge : C.bronze)
    epee(a, 0, 1.3, 0.05)
    if (large) {
      // le mannequin de bois, armé de pied en cap
      m.cylindre(-l - 0.62, 0, 0.1, 0.24, 0.1, 12, MAT.BOIS, C.boisSombre)
      m.poutre([-l - 0.62, 0.1, 0.1], [-l - 0.62, 1.35, 0.1], 0.04, MAT.BOIS, C.bois, 7)
      cuirasse(a, -l - 0.62, 0.72, 0.1)
      casque(a, -l - 0.62, 1.22, 0.1)
      for (const s of [-1, 1]) m.galbe(-l - 0.62 + s * 0.09, 0.1, 0.3, [[0.045, 0], [0.06, 0.14], [0.05, 0.3], [0, 0.36]], 9, MAT.BRONZE, C.bronze, 0.7, 2)
    }
  })
}

export const forge: Batir = (a, n) => {
  const { m } = a
  const w = [0, 4, 4.6, 5.1, 5.6][n]
  const d = 3.4
  const h = [0, 2.2, 2.45, 2.85, 3.15][n]
  const fz = -d / 2
  a.dans(-0.7, 0, -1, 0, () => {
    const FX = 0.75
    const F0 = fz + 0.12
    const OX = w / 2 + 1.25
    const OZ = -0.2
    const LX = -1.7
    const LZ = 2.9

    // LE BÂTI : l'atelier s'ouvre tout entier au sud, le foyer se voit de la rue
    if (n === 1) {
      // un appentis de perches sur le soufflet ; le feu, lui, est à ciel ouvert
      a.dans(-1.8, 0, -0.6, 0, () => {
        for (const [x, z, y] of [[-1, -1.3, 1.5], [0.9, -1.3, 1.5], [-1, 1.3, 2.15], [0.92, 1.3, 2.15]]) {
          m.poutre([x, -0.1, z], [x * 0.98, y, z], 0.07, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.3), 7, 0.055)
          m.poutre([x, y - 0.12, z], [x, y - 0.02, z], 0.085, MAT.CHAUME, C.creme, 7)
        }
        appentis(a, 2.1, 2.6, 1.5, 2.15, MAT.CHAUME, C.chaume)
        // une claie d'osier contre le vent
        for (let i = 0; i < 12; i++) m.poutre([-1.12, 0, -0.9 + i * 0.15], [-1.12, 1.45, -0.9 + i * 0.15], 0.016, MAT.BOIS, C.boisSombre, 4)
        for (let j = 0; j < 14; j++) for (let i = 0; i < 6; i++) m.poutre([-1.12 + ((i + j) % 2 ? 0.03 : -0.03), 0.06 + j * 0.1, -0.92 + i * 0.29], [-1.12 + ((i + j) % 2 ? -0.03 : 0.03), 0.06 + j * 0.1, -0.63 + i * 0.29], 0.022, MAT.BOIS, nuancer(C.boisClair, 0.7 + m.rnd() * 0.4), 4)
      })
    } else if (n === 2) {
      m.boite(0, 0.005, 0, w, 0.03, d, MAT.ENDUIT, [112, 92, 68])
      a.dans(0, 0, fz, 0, () => colombage(a, -w / 2, w / 2, h, P.creme))
      for (const s of [-1, 1]) a.dans((s * w) / 2, 0, 0, PI / 2, () => colombage(a, -d / 2, d / 2, h, P.creme))
      for (const s of [-1, 1]) {
        m.boite((s * w) / 2, 0, d / 2, 0.24, h, 0.24, MAT.BOIS, C.bois)
        m.poutre([(s * w) / 2, h - 0.75, d / 2], [s * (w / 2 - 0.7), h - 0.1, d / 2], 0.06, MAT.BOIS, C.boisSombre, 6)
      }
      m.boite(0, h - 0.18, d / 2, w + 0.3, 0.2, 0.24, MAT.BOIS, C.bois, true)
      a.toiture(0, h, 0, w + 0.2, d, 1.75, MAT.CHAUME, C.chaume, P.creme, MAT.ENDUIT, 0.45)
      // le bûcher et sa réserve, sous un auvent bas
      a.dans(-w / 2 - 0.62, 0, -0.35, OUEST, () => {
        for (const x of [-1, 1]) m.poutre([x, 0, 0.42], [x, 1.45, 0.42], 0.05, MAT.BOIS, C.bois, 6)
        a.dans(0, 0, 0, 0, () => appentis(a, 2.1, 0.8, 1.85, 1.5, MAT.CHAUME, C.chaume))
        for (let r = 0; r < 6; r++) for (let i = 0; i < 11; i++) m.poutre([-0.9 + i * 0.17 + (r % 2) * 0.08, 0.08 + r * 0.14, -0.3], [-0.9 + i * 0.17 + (r % 2) * 0.08, 0.08 + r * 0.14, 0.24 + m.rnd() * 0.07], 0.074, MAT.BOIS, nuancer(C.boisClair, 0.7 + m.rnd() * 0.5), 7)
      })
    } else {
      const t = C.pierreClaire
      m.boite(0, -0.02, 0, w + 0.5, 0.045, d + 0.6, MAT.PIERRE, C.pierre)
      // l'ancien mur de moellon sert de pied au grand appareil
      for (const [x, z, l, p] of [[0, fz, w + 0.24, 0.24], [-w / 2, 0, 0.24, d], [w / 2, 0, 0.24, d]]) {
        m.boite(x, 0, z, l + 0.06, 0.55, p + 0.06, MAT.MOELLON, C.pierre)
        m.boite(x, 0.55, z, l, h - 0.55, p, MAT.PIERRE, t)
        m.boite(x, h - 0.5, z, l + 0.03, 0.14, p + 0.03, MAT.ENDUIT, P.bleu, true)
        m.boite(x, h - 0.35, z, l + 0.05, 0.05, p + 0.05, MAT.ENDUIT, P.ocre, true)
      }
      for (const s of [-1, 1]) a.dans((s * w) / 2 + s * 0.12, 0, 0.1, (s * PI) / 2, () => a.fenetre(0, 1.35, 0, 0.6, 0.6, null))
      if (n === 3) {
        for (const x of [-w / 2 + 0.05, -1.65, w / 2 - 0.05]) a.colonne(x, d / 2, 0, h - 0.16, 0.13, MAT.BOIS, x === -1.65 ? P.rouge : C.bois)
        m.boite(0, h - 0.18, d / 2, w + 0.3, 0.22, 0.28, MAT.BOIS, C.bois, true)
        for (let i = 0; i < 12; i++) m.boite(-w / 2 + 0.2 + (i * (w - 0.4)) / 11, h - 0.13, d / 2 + 0.15, 0.13, 0.12, 0.03, MAT.ENDUIT, i % 2 ? P.bleu : P.rouge)
        a.toiture(0, h, 0, w + 0.24, d + 0.1, 1.15, MAT.TUILE, C.toit, P.ocre, MAT.ENDUIT)
        for (const u of [-0.32, 0, 0.32]) {
          m.boite(u * w, h - 0.12, 0, 0.13, 0.15, d, MAT.BOIS, C.bois, true)
          m.poutre([u * w, h, 0], [u * w, h + 1.1, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
        }
        // l'aile basse, à l'ouest, où sont rangées les armes finies
        a.dans(-w / 2 - 0.85, 0, -0.1, 0, () => {
          for (const z of [-1.2, 1.3]) m.poutre([-0.62, 0, z], [-0.62, 1.85, z], 0.065, MAT.BOIS, C.bois, 7)
          a.dans(0, 0, 0, OUEST, () => appentis(a, 2.7, 1.3, 2.3, 1.85, MAT.TUILE, C.toit))
        })
      } else {
        // LA FONDERIE : une façade de temple pour Héphaïstos
        for (const x of [-w / 2 + 0.02, -1.6, 1.62, w / 2 - 0.02]) a.colonne(x, d / 2 + 0.05, 0.02, h - 0.02, 0.17)
        fronton(a, 0, h, 0.1, w + 0.1, d + 0.25, 1.25)
        for (const s of [-1, 1]) m.boite((s * w) / 2, 0, d / 2 - 0.2, 0.34, h, 0.34, MAT.PIERRE, nuancer(t, 1.05))
        m.boite(-1.75, 1.9, fz + 0.14, 1.5, 0.9, 0.04, MAT.ENDUIT, P.rouge)
        for (let i = 0; i < 7; i++) {
          // les flammes peintes au-dessus des outils
          const x = -2.35 + i * 0.2
          m.quad([x - 0.08, 1.98, fz + 0.165], [x + 0.08, 1.98, fz + 0.165], [x + 0.02, 2.38 + (i % 2) * 0.16, fz + 0.165], [x - 0.02, 2.38 + (i % 2) * 0.16, fz + 0.165], MAT.ENDUIT, P.ocre)
        }
      }
      // la cour, pavée autour de ce qui y travaille
      dallage(a, -w / 2 - 1.2, OX + 0.9, d / 2 + 0.35, n === 4 ? 4.9 : 4.1, C.pierre)
    }

    // LE FOYER
    if (n === 1) {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 13; i++) {
          const b = (i + r * 0.5) * 0.4833
          m.sphere(FX + sin(b) * (0.68 - r * 0.02), 0.08 + r * 0.155, F0 + 0.5 + cos(b) * (0.52 - r * 0.02), 0.155 + m.rnd() * 0.03, MAT.ROCHE, nuancer(C.pierre, 0.75 + m.rnd() * 0.4), 7, 0.105)
        }
      m.tour(FX, 0, F0 + 0.5, [[0.6, 0], [0.58, 0.46]], 14, MAT.ENDUIT, [88, 68, 52], false, 0.74)
      // un pare-feu d'argile, dressé contre le vent
      for (let i = 0; i < 9; i++) {
        const b = PI - 1.15 + (i * 2.3) / 8
        m.poutre([FX + sin(b) * 0.72, 0.35, F0 + 0.5 + cos(b) * 0.56], [FX + sin(b) * 0.6, 1.12 + sin((i / 8) * PI) * 0.28, F0 + 0.5 + cos(b) * 0.46], 0.14, MAT.ENDUIT, nuancer([122, 92, 66], 0.85 + m.rnd() * 0.2), 8, 0.1)
      }
      brasier(a, FX, 0.49, F0 + 0.48, 1, 0.68)
      a.fumee(FX, 1.7, F0 + 0.4, 1.4)
    } else {
      m.boite(FX, 0, F0 + 0.5, 1.5, 0.44, 1, MAT.MOELLON, C.pierreSombre)
      for (const s of [-1, 1]) m.boite(FX + s * 0.68, 0.44, F0 + 0.5, 0.14, 0.1, 1, MAT.PIERRE, C.pierre)
      m.boite(FX, 0.44, F0 + 0.95, 1.5, 0.05, 0.1, MAT.PIERRE, C.pierre)
      m.boite(FX, 0.44, F0 + 0.05, 1.5, 1.1, 0.1, MAT.ENDUIT, [70, 54, 44])
      brasier(a, FX, 0.5, F0 + 0.48, 1.2, 0.8)
      const mh = n === 2 ? MAT.MOELLON : MAT.ENDUIT
      const th = n === 2 ? C.pierre : nuancer(P.terre, 0.95)
      hotte(a, FX, F0, 1.6, 1.6, 1.05, h, 0.66, 0.66, mh, th)
      const top = [0, 0, h + 2.05, h + 1.9, h + 2.7][n]
      m.boite(FX, h, F0 + 0.31, 0.62, top - h, 0.62, mh, th)
      m.boite(FX, top, F0 + 0.31, 0.8, 0.1, 0.8, MAT.PIERRE, C.pierreClaire, true)
      for (const s of [-1, 1]) m.boite(FX + s * 0.27, top + 0.1, F0 + 0.31, 0.1, 0.2, 0.62, mh, nuancer(th, 0.55))
      m.boite(FX, top + 0.3, F0 + 0.31, 0.82, 0.07, 0.82, MAT.UNI, C.toitSombre, true)
      a.fumee(FX, top + 0.45, F0 + 0.31, 1.3 + n * 0.2)
      // sur le manteau : une lampe, un pot d'huile, l'idole du dieu boiteux
      m.sphere(FX - 0.5, 1.64, F0 + 1, 0.05, MAT.UNI, C.argile, 8, 0.03)
      a.amphore(FX + 0.5, F0 + 0.98, 0.3, 1.61)
      if (riche(n)) m.galbe(FX, 1.61, F0 + 0.98, [[0.05, 0], [0.04, 0.08], [0.05, 0.16], [0.02, 0.19], [0.035, 0.23], [0, 0.27]], 9, MAT.BRONZE, C.or, 1, 2)
    }
    for (const [x, z, f] of [[-0.32, 0.35, 0.36], [0.08, 0.3, 0.55], [0.36, 0.42, 0.32]]) a.flamme(FX + x, 0.48, F0 + z, f, 0)
    a.feux.push([...m.monde([FX, 0.95, F0 + 0.6]), 2.4])

    // la caisse du soufflet et sa tuyère : le plateau est dans les mains du souffleur
    const SZ = F0 + 0.52
    a.dans(-0.72, 0, SZ, 0, () => {
      for (const x of [-0.36, 0.36]) for (const z of [-0.26, 0.26]) m.poutre([x, 0, z], [x, 0.3, z], 0.035, MAT.BOIS, C.bois, 6)
      m.boite(0, 0.2, 0, 0.94, 0.06, 0.66, MAT.BOIS, C.boisClair, true)
      for (const s of [-1, 1]) {
        m.boite(0, 0.26, s * 0.31, 0.94, 0.2, 0.04, MAT.BOIS, C.bois)
        m.boite(s * 0.45, 0.26, 0, 0.04, 0.2, 0.6, MAT.BOIS, C.bois)
        for (const x of [-0.36, 0, 0.36]) m.sphere(x, 0.36, s * 0.333, 0.018, MAT.BRONZE, C.bronze, 5)
      }
      m.boite(0, 0.27, 0, 0.84, 0.14, 0.56, MAT.TISSU, C.boisSombre)
      m.poutre([0.45, 0.36, 0], [0.92, 0.47, 0], 0.075, n === 1 ? MAT.ENDUIT : MAT.BRONZE, n === 1 ? C.argile : C.bronze, 10, 0.045)
    })

    // l'enclume : une pierre dure d'abord, puis le bronze et sa bigorne
    const EX = -0.25
    const EZ = 0.35
    m.cylindre(EX, 0, EZ, 0.25, 0.3, 14, MAT.BOIS, C.bois)
    if (n === 1) {
      m.boite(EX, 0.28, EZ, 0.48, 0.255, 0.32, MAT.ROCHE, C.pierreSombre)
      m.boite(EX, 0.5, EZ, 0.4, 0.036, 0.25, MAT.ROCHE, nuancer(C.pierreSombre, 1.15))
    } else {
      m.tour(EX, 0.18, EZ, [[0.25, 0], [0.265, 0.01], [0.265, 0.05], [0.25, 0.06]], 14, MAT.BRONZE, C.bronze)
      m.boite(EX, 0.3, EZ, 0.3, 0.09, 0.2, MAT.BRONZE, C.pierreSombre)
      m.boite(EX, 0.38, EZ, 0.46, 0.155, 0.22, MAT.BRONZE, C.pierreSombre, true)
      m.poutre([EX + 0.22, 0.475, EZ], [EX + 0.46, 0.505, EZ], 0.055, MAT.BRONZE, C.pierreSombre, 9, 0.012)
    }
    // les battitures : ce qui saute du métal et noircit le sol alentour
    for (let i = 0; i < 40; i++) {
      const b = m.rnd() * 6.28
      const q = 0.3 + m.rnd() * 0.6
      m.boite(EX + sin(b) * q, 0.03, EZ + cos(b) * q, 0.03 + m.rnd() * 0.03, 0.008, 0.03, MAT.UNI, i % 3 ? [58, 50, 46] : C.bronze)
    }

    // l'auge de trempe
    const QX = 1.45
    const QZ = 0.75
    if (n === 1) {
      m.poutre([QX - 0.45, 0.2, QZ], [QX + 0.45, 0.2, QZ], 0.21, MAT.BOIS, C.bois, 12)
      m.boite(QX, 0.24, QZ, 0.82, 0.18, 0.44, MAT.BOIS, C.bois)
    } else {
      m.boite(QX, 0, QZ, 0.8, 0.08, 0.5, MAT.PIERRE, C.pierre)
      for (const s of [-1, 1]) {
        m.boite(QX, 0, QZ + s * 0.22, 0.8, 0.42, 0.07, MAT.PIERRE, C.pierreClaire)
        m.boite(QX + s * 0.37, 0, QZ, 0.07, 0.42, 0.44, MAT.PIERRE, C.pierreClaire)
      }
    }
    m.boite(QX, n === 1 ? 0.4 : 0.33, QZ, 0.66, 0.025, 0.34, MAT.BRONZE, [58, 82, 90])

    // les outils
    const zo = n === 1 ? -1.75 : fz + 0.17
    const xo = n === 1 ? -2.7 : -w / 2 + 0.3
    m.boite(xo + 0.65, 1.42, zo, 1.4, 0.06, 0.06, MAT.BOIS, C.boisSombre, true)
    for (let i = 0; i < 6; i++) {
      const x = xo + 0.08 + i * 0.23
      if (i % 3 === 1) for (const s of [-1, 1]) m.poutre([x + s * 0.045, 0.82, zo + 0.04], [x - s * 0.02, 1.44, zo + 0.04], 0.012, MAT.BRONZE, C.pierreSombre, 5)
      else {
        m.poutre([x, 0.92, zo + 0.04], [x, 1.5, zo + 0.04], 0.015, MAT.BOIS, C.boisClair, 5)
        m.boite(x, 0.87 + (i % 2) * 0.03, zo + 0.05, 0.13 + (i % 2) * 0.05, 0.09, 0.07, MAT.BRONZE, C.pierreSombre, true)
      }
    }
    // le charbon, les scories, le tablier pendu, l'eau, le repas
    monceau(a, n === 1 ? 2.25 : w / 2 - 0.5, n === 1 ? -1.1 : fz + 0.5, 0.42, 0.34, 40, [52, 46, 42], 0.075)
    const sc: [number, number] = n === 1 ? [2.6, 0.9] : [OX + 0.1, -1.75]
    monceau(a, sc[0], sc[1], 0.5, 0.26, 46, [92, 70, 58], 0.085)
    a.panier(n === 1 ? 2 : w / 2 - 0.42, n === 1 ? -0.55 : fz + 1.15, 1.1, [48, 42, 38])
    if (n > 1) tunique(a, -w / 2 + 0.32, 1.72, d / 2 - 0.3, [104, 74, 50], 0.95)
    seau(a, QX + 0.62, QZ + 0.05, n > 1 ? 0.03 : 0)
    if (n === 1) {
      a.dans(-2.1, 0, 1.9, 0.5, () => {
        m.poutre([-0.6, 0.18, 0.45], [0.6, 0.18, 0.45], 0.17, MAT.BOIS, C.bois, 10)
        m.cylindre(0, 0, -0.15, 0.25, 0.34, 12, MAT.BOIS, C.bois)
        repas(a, 0, 0.34, -0.15)
      })
      a.amphore(-2.55, 0.35, 1)
      a.amphore(-2.8, 0.1, 0.8)
      linge(a, 2.9, -0.4, 3.4, 1.7, 1.45, [[112, 80, 54], P.sable])
      // les premiers bronzes, sur une peau : deux haches, une pointe
      m.boite(1.3, 0, 2.6, 1.1, 0.03, 0.7, MAT.TISSU, [138, 104, 72])
      for (let i = 0; i < 3; i++) m.boite(0.95 + i * 0.3, 0.03, 2.6, 0.09, 0.025, 0.2, MAT.BRONZE, C.bronze)
      m.poutre([1.75, 0.05, 2.4], [1.75, 0.05, 2.8], 0.03, MAT.BRONZE, C.bronze, 5, 0.004)
    } else {
      // dehors, à l'est de l'entrée : la table de la pause
      const [x, z] = n === 4 ? [3.3, 4.75] : n === 3 ? [2.8, 4.1] : [1.5, 3.2]
      a.dans(x, 0, z, 0.2, () => {
        m.boite(0, 0.4, 0, 0.9, 0.05, 0.5, MAT.BOIS, C.boisClair, true)
        for (const u of [-0.36, 0.36]) for (const v of [-0.17, 0.17]) m.poutre([u * 1.08, 0, v * 1.1], [u, 0.42, v], 0.026, MAT.BOIS, C.boisSombre, 5)
        repas(a, 0, 0.45, 0)
        tabouret(a, -0.2, 0.5)
        tabouret(a, 0.45, -0.52, 0.3)
      })
    }

    if (n >= 2) four(a, OX, OZ, 0.92, 1.75 + n * 0.22)
    if (n >= 2) {
      // les lingots en peau de bœuf, sur leur palette
      m.boite(LX, 0, LZ, 1.1, 0.08, 0.8, MAT.BOIS, C.bois)
      for (let i = 0; i < n * 4; i++) {
        const e = Math.floor(i / 6)
        a.dans(LX - 0.34 + (i % 3) * 0.34, 0.08 + e * 0.065, LZ - 0.19 + (Math.floor(i / 3) % 2) * 0.38, (m.rnd() - 0.5) * 0.12, () => {
          const c = nuancer([164, 104, 62], 0.85 + m.rnd() * 0.3)
          m.boite(0, 0, 0, 0.22, 0.05, 0.26, MAT.BRONZE, c)
          for (const s of [-1, 1]) for (const q of [-1, 1]) m.boite(s * 0.11, 0, q * 0.14, 0.09, 0.045, 0.08, MAT.BRONZE, c)
        })
      }
    }
    if (n === 2) panoplie(a, -3.3, 1.75, 0.5, false)
    if (n === 3) {
      panoplie(a, -w / 2 - 0.45, -0.1, OUEST, false)
      trepied(a, -3.4, 2.1, 0.95)
      trepied(a, -3.05, 3.0, 0.75)
      bouclier(a, w / 2, 1.75, d / 2 + 0.16, 0.3, P.bleu)
    }
    // les moules où l'on coule
    const VX = OX + 0.1
    const VZ = 2.7
    if (riche(n)) {
      m.boite(VX, 0, VZ, 1.1, 0.34, 0.5, MAT.PIERRE, C.pierre)
      for (let i = 0; i < 3; i++) {
        m.boite(VX - 0.33 + i * 0.33, 0.335, VZ, 0.27, 0.02, 0.4, MAT.ENDUIT, [112, 80, 60])
        if (n === 4 || i) braise(m, VX - 0.33 + i * 0.33, 0.352, VZ, 0.2, 0.015, 0.32, 0.5 + i * 0.09)
      }
    }
    // le bassin que l'on martèle
    if (riche(n)) m.galbe(LX + 3.1, 0, LZ + 0.55, [[0.12, 0], [0.32, 0.1], [0.4, 0.36], [0.38, 0.46], [0.42, 0.49], [0.36, 0.47], [0.28, 0.16], [0, 0.1]], 20, MAT.BRONZE, C.bronze, 1, 2)
    if (n >= 4) {
      // le grand four de l'ouest, son soufflet à deux mains et son souffleur
      const GX = -w / 2 - 1.05
      four(a, GX, -0.75, 0.82, 2.5, false)
      a.dans(GX, 0, 0.12, 0, () => {
        m.poutre([0, 0.3, 0.3], [0, 0.3, -0.12], 0.07, MAT.BRONZE, C.bronze, 9, 0.05)
        m.boite(0, 0.12, 0.7, 0.62, 0.16, 0.84, MAT.BOIS, C.bois, true)
        for (const s of [-1, 1]) m.boite(s * 0.24, 0, 0.7, 0.07, 0.12, 0.7, MAT.BOIS, C.boisSombre)
        m.boite(0, 0.27, 0.7, 0.5, 0.04, 0.7, MAT.TISSU, C.boisSombre)
        mouvoir(a, (ici, l) => (t, F, actif) => {
          const p = ici(0, 0.33, 0.32)
          F['m-volet'].mettre(p[0], p[1], p[2], l, BLANC, 1, 0, actif ? 0.5 - 0.2 * sin(t * 3.6 + 2) : 0.12)
          if (actif) compagnon(F, ici(0, 0, 1.36), l + NORD, TIRER, 0, 2)
        })
      })
      m.boite(GX + 0.84, 0.3, -0.45, 0.2, 0.07, 0.2, MAT.ENDUIT, P.terre, true)
      coulee(a, -3.35, 3.55)
      panoplie(a, OX + 0.15, 3.65, -0.12, true)
      trepied(a, -2.2, d / 2 - 0.2, 0.9)
      trepied(a, 2.25, d / 2 - 0.35, 0.9)
      for (const s of [-1, 1]) bouclier(a, (s * w) / 2, 1.9, d / 2 + 0.02, 0.32, s > 0 ? P.rouge : P.bleu)
    }

    // le forgeron se tient dos au feu : l'enclume, le brasier et l'auge à un pas
    const y0 = n === 1 ? 0 : 0.03
    const battre = (s: number): E => [EX - 0.1, EZ - 0.38, SUD, s, FRAPPER, 'forgeage', null, y0]
    const chauffer = (s: number): E => [FX + 0.05, F0 + 1.3, NORD, s, REMUER, 'pinces', 'pinces', y0]
    const tremper: E = [QX - 0.2, QZ - 0.45, SUD, 3, TREMPER, 'pinces', null, y0]
    const souffler = (s: number): E => [-1.5, SZ, EST, s, TIRER, 'soufflet', null, y0]
    const allee: E = [-1.2, -0.1, SUD, 0, REPOS, null, null, y0]
    if (riche(n)) a.tache(battre(10), chauffer(3.5), battre(7), chauffer(2.5), tremper)
    else a.tache(battre(9), allee, souffler(6), allee, chauffer(3.5), battre(6), tremper)
    // on contourne l'angle du mur, puis les moules
    const coin = (charge: 'lingots' | 'pinces' | null): E => [w / 2 + (n >= 4 ? 0.52 : 0.3), d / 2 + 0.55, EST, 0, REPOS, null, charge]
    const aller: E = [-0.8, 2.15, SUD, 0, REPOS, null, null]
    const nourrir = [n >= 4 ? OX - 0.5 : OX, OZ + 1.6, NORD] as const
    if (riche(n)) a.tache(souffler(11), allee, aller, [LX + 0.3, LZ - 0.7, SUD, 1.4, REPOS, null, 'lingots'], coin('lingots'), [...nourrir, 1.6, PORTER, 'lingots', null], coin(null), aller, allee)
    if (n >= 4) {
      const couler = (s: number): E => [VX - 0.95, VZ + 0.1, EST, s, REMUER, 'pinces', 'lingots']
      const ranger: E = [LX + 0.95, LZ + 0.05, OUEST, 1.4, PORTER, 'lingots', null]
      // entre le bassin et les colonnes
      const passe = (charge: 'lingots' | null): E => [1.4, 2.3, OUEST, 0, REPOS, null, charge]
      a.tache([OX + 0.42, OZ + 1.65, NORD, 6, REMUER, 'pinces', 'pinces'], coin('pinces'), couler(3), passe('lingots'), ranger, [LX + 2.86, LZ - 0.05, SUD, 7, FRAPPER, 'marteau', null], coin(null))
      a.tache(couler(4), passe('lingots'), ranger, passe(null))
    }
  })
}
