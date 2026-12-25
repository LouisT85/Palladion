import { alea } from '../../components/map/alea'
import type { File12 } from '../file'
import { troupe } from '../individus'
import { C, MAT, Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { houppier } from '../plantes'
import { hauteur, LIEUX } from '../terrain'
import { braise, GESTE } from '../travail'
import { fronton, meler, nuancer, P, PI, cos, sin, drape, type Atelier, type Batir, type Decor } from './commun'
import { autel, banc, botte, bucher, chaumer, clayonnage, comble, fagot, faitage, fourche, lanterneau, PAILLE, panDeBois, peauTendue, pignon, porteJarres, rives, surface, torchis, tors } from './humble'
import {
  affiner, AUBIER, bille, bout, brelage, bribes, cheville, copeau, CORDE, CUIR, cuve, doux, echeveau, eclat, ECORCE, fil, flou, FRAIS, glene, madrier, marque, monceau, nappe, NOIR_METAL, outil,
  patine, patineAuSol, quartier, rayon, SUIE, talus, tourner, type Alea,
} from './traces'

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
const COMPAGNONS = troupe([0.62, 0.5, 0.36], 4, 0.61)
/** l'aide qui sert une machine : il n'est pas compté parmi les postes */
function compagnon(F: Files, p: V3, lacet: number, geste: number, marche = 0, phase = 0): void {
  F.civil.mettre(p[0], p[1], p[2], lacet, COMPAGNONS[Math.floor(phase) & 3], 0.97, phase, marche, geste)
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
/** une cour dallée, joints ouverts et pierres inégales : `trou` écarte ce que l'on contourne */
function dallage(a: Atelier, x0: number, x1: number, z0: number, z1: number, t: Teinte, trou: (x: number, z: number) => boolean = () => false, salir: (x: number, z: number, t: Teinte) => Teinte = (_x, _z, t) => t): void {
  const { m } = a
  for (let z = z0; z < z1 - 0.2; ) {
    const d = Math.min(z1 - z, 0.45 + m.rnd() * 0.25)
    for (let x = x0 - m.rnd() * 0.5; x < x1; ) {
      const l = 0.5 + m.rnd() * 0.6
      const [cx, cz] = [x + l / 2, z + d / 2]
      // un lit de mortier clair ferme les joints : à vide, ils se lisent comme des traits noirs
      if (!trou(cx, cz)) m.boite(cx, -0.03, cz, l + 0.02, 0.035, d + 0.02, MAT.ROCHE, salir(cx, cz, nuancer(t, 1.05)))
      if (!trou(cx, cz)) a.dans(cx, -0.03, cz, (m.rnd() - 0.5) * 0.03, () => m.boite(0, 0, 0, l - 0.04, 0.05 + m.rnd() * 0.012, d - 0.04, MAT.ROCHE, salir(cx, cz, nuancer(t, 0.95 + m.rnd() * 0.3))))
      x += l
    }
    z += d
  }
}
/** un toit à une seule pente, haut devant (`h1`, en +Z) et bas derrière */
export function appentis(a: Atelier, w: number, d: number, h0: number, h1: number, mat: number, t: Teinte): void {
  const { m } = a
  const [x0, x1, z0, z1] = [-w / 2 - 0.2, w / 2 + 0.2, -d / 2 - 0.25, d / 2 + 0.3]
  const y = (z: number) => h0 + ((h1 - h0) * (z + d / 2)) / d
  const e = 0.13
  if (mat === MAT.CHAUME) {
    // les tirages de l'ancienne frange : on les rend, pour que l'atelier d'après garde ses cartes
    for (let x = x0; x < x1 - 0.1; x += 0.12) void (m.rnd() + m.rnd())
    const g = m.monde([0, h0, 0])
    const R = alea(Math.round(Math.abs(g[0] * 53 + g[2] * 91 + w * 17)) + 7)
    chaumer(a, R, (u, v) => { const z = z0 + (z1 - z0) * v; return [x1 - (x1 - x0) * u, y(z) - 0.03 * sin(u * PI), z] }, { ep: 0.15, t: nuancer(t, 0.98), libre: true, perches: [0.32, 0.8], mousse: 0.35, rang: 0.19, botte: 0.14 })
    for (let x = x0 + 0.12; x < x1; x += 0.42) tors(m, R, [x, y(z0) - 0.045, z0 - 0.05], [x, y(z1) - 0.045, z1 + 0.06], 0.037, { seg: 5, jeu: 0.014 })
    return
  }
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
  {
    // les couvre-joints, tuile sur tuile, et la faîtière qui les coiffe en haut
    const L = Math.hypot(z1 - z0, y(z1) - y(z0))
    const [s, c] = [(y(z1) - y(z0)) / L, (z1 - z0) / L]
    const nb = Math.ceil(L / 0.42)
    for (let x = x0 + 0.15; x < x1; x += 0.3)
      for (let r = 0; r < nb; r++) {
        const [v0, v1] = [r * (L / nb) - 0.04, (r + 1) * (L / nb)]
        const ton = nuancer(t, 0.8 + m.rnd() * 0.4)
        const i = m.n
        for (let k = 0; k <= 4; k++) {
          const q = (k / 4) * PI
          for (const [v, w] of [[v0, 0.08], [v1, 0.064]]) m.sommet([x - cos(q) * w, y(z0) + e + v * s + sin(q) * w * c, z0 + v * c - sin(q) * w * s], [-cos(q), sin(q) * c, -sin(q) * s], ton, 0.15, v, mat)
          if (k) m.idx.push(i + k * 2 - 2, i + k * 2 + 1, i + k * 2, i + k * 2 - 2, i + k * 2 - 1, i + k * 2 + 1)
        }
      }
    for (let x = x0; x < x1 - 0.1; x += 0.36) m.poutre([x, y(z1) + e + 0.02, z1 - 0.02], [Math.min(x1, x + 0.38), y(z1) + e + 0.035, z1 - 0.02], 0.085, MAT.UNI, nuancer(t, 0.84 + m.rnd() * 0.25), 7)
  }
}
/** un pan de bois : solin de moellon, colombes et torchis, vu des deux faces */
function colombage(a: Atelier, x0: number, x1: number, h: number, t: Teinte, solin = 0.7, suie?: (x: number, y: number) => number): void {
  const { m } = a
  const [c, w] = [(x0 + x1) / 2, x1 - x0]
  const g = m.monde([c, 0, 0])
  const R = alea(Math.round(Math.abs(g[0] * 71 + g[2] * 37)) + 11)
  m.boite(c, 0, 0, w + 0.04, solin, 0.3, MAT.MOELLON, C.pierre)
  m.boite(c, solin, 0, w, h - solin, 0.1, MAT.ENDUIT, nuancer(t, 0.8))
  const nb = Math.max(1, Math.round(w / 0.95))
  const mi = (h + solin) / 2
  for (let i = 0; i <= nb; i++) m.rnd() // les cartes de l'ancien pan : le reste de l'atelier compte dessus
  const poteaux = Array.from({ length: nb - 1 }, (_, i) => -w / 2 + ((i + 1) * w) / nb)
  for (const s of [0, PI]) a.dans(c, 0, 0, s, () => a.dans(0, 0, 0.05, 0, () => panDeBois(a, R, w, solin, h, {
    t: nuancer(t, 0.94), poteaux, traverses: [mi], echarpes: ([[-w / 2 + 0.1, -w / 2 + w / nb - 0.1], [w / 2 - 0.1, w / 2 - w / nb + 0.1]] as [number, number][]).slice(0, nb > 1 ? 2 : 1),
    trous: s && !suie ? [[-w / 2 + (nb > 1 ? 1.5 : 0.5) * (w / nb), mi + 0.3, 0.25, 0.17], [w / 2 - 0.42 * (w / nb), solin + 0.26, 0.2, 0.17]] : undefined, suie: s ? undefined : suie,
  })))
}
function bouclier(a: Atelier, x: number, y: number, z: number, r: number, t: Teinte = C.bronze): void {
  const { m } = a
  m.poutre([x, y, z], [x, y, z + 0.035], r, MAT.BRONZE, C.bronze, 22, r * 0.96)
  m.poutre([x, y, z + 0.03], [x, y, z + 0.085], r * 0.82, t === C.bronze ? MAT.BRONZE : MAT.ENDUIT, t, 22, r * 0.3)
  for (let i = 0; i < 8; i++) m.poutre([x, y, z + 0.09], [x + cos(i * 0.785) * r * 0.62, y + sin(i * 0.785) * r * 0.62, z + 0.055], 0.012, MAT.BRONZE, C.or, 4, 0.004)
  m.sphere(x, y, z + 0.08, r * 0.16, MAT.BRONZE, C.or, 8)
}
/** un bouclier qui revient de la bataille, de face selon `n` : le rebord plat, la bombe, le soleil repoussé, et le coup qui l'a mis au rebut */
function cabosse(m: Maillage, c: V3, n: V3, r: number): void {
  const T = norm(cross([0, 1, 0], n))
  const B = cross(n, T)
  const bombe = (x: number, y: number): number => {
    const q = Math.hypot(x, y)
    const b = Math.atan2(x, y)
    const soleil = q > 0.24 && q < 0.68 ? 0.02 * Math.max(0, cos(b * 8)) ** 2 * (1 - q) : 0
    return (q > 0.86 ? 0.05 : 0.04 + 0.34 * (1 - (q / 0.86) ** 2.4)) + soleil + 0.07 * doux(0.2, 0.08, q) - 0.34 * Math.exp(-((x - 0.34) ** 2 + (y - 0.24) ** 2) / 0.045) + 0.03 * (q > 0.6 ? flou(b * 2, q * 3, 4) : 0)
  }
  const [seg, R] = [32, [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.76, 0.85, 0.88, 1]]
  const i0 = m.n
  for (const q of R)
    for (let i = 0; i <= seg; i++) {
      const b = (i / seg) * 2 * PI
      const [x, y] = [sin(b) * q, cos(b) * q]
      const [dx, dy] = [(bombe(x + 0.03, y) - bombe(x - 0.03, y)) / 0.06, (bombe(x, y + 0.03) - bombe(x, y - 0.03)) / 0.06]
      const h = bombe(x, y)
      const p = [0, 1, 2].map((k) => c[k] + (T[k] * x + B[k] * y + n[k] * (h - 0.18)) * r) as V3
      const rai = q > 0.2 && q < 0.7 ? Math.max(0, cos(b * 8)) : 0
      const gris = doux(0.1, 0.9, flou(x * 3, y * 3, 6) + 0.1) * 0.55
      m.sommet(p, norm([0, 1, 2].map((k) => n[k] - T[k] * dx - B[k] * dy) as V3), nuancer(meler(meler([216, 156, 82], [128, 134, 94], gris), [244, 198, 112], rai * 0.75), (q > 0.86 ? 0.86 : 1) * (0.96 + flou(x * 9, y * 9, 2) * 0.1)), x, y, MAT.UNI) // mat : poli, il ne montrerait que le ciel
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const k = i0 + j * (seg + 1) + i
      m.idx.push(k, k + seg + 1, k + seg + 2, k, k + seg + 2, k + 1)
    }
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

const SCIURE: Teinte[] = [[222, 184, 124], [206, 166, 108], [232, 198, 142], [190, 148, 94]]
const PELURE: Teinte[] = [[112, 82, 56], [92, 66, 46], [134, 100, 68]]

/** un tronc couché que la hache a entaillé en `coupes` : l'écorce rompue, puis le bois frais taillé à grands éclats */
function tronc(a: Atelier, R: Alea, x: number, z: number, l: number, r: number, coupes: number[]): void {
  const { m } = a
  const y = r + 0.07
  let u = -l / 2
  const S = 12
  for (const c of [...coupes, l / 2 + 1]) {
    const fin = Math.min(l / 2, c - 0.19)
    bille(m, R, [x + u, y, z], [x + fin, y, z], r, S, C.bois, { bouts: false })
    if (c > l / 2) break
    // l'entaille : deux talus de bois frais qui se rejoignent, chaque coup de hache y a sa facette
    const g = R() * 9
    fil(m, [[x + c - 0.19, y, z, r], [x + c - 0.18, y, z, r * 0.93], [x + c - 0.1, y - 0.02, z, r * 0.74], [x + c, y - 0.045, z, r * 0.46], [x + c + 0.1, y - 0.02, z, r * 0.74], [x + c + 0.18, y, z, r * 0.93], [x + c + 0.19, y, z, r]], MAT.BOIS, (k, s) => (k === 0 || k === 6 ? ECORCE : nuancer(FRAIS, (k === 3 ? 0.8 : 1) * (0.86 + 0.24 * Math.abs(flou(s * 2.1, k * 1.7, g))))), S, { rug: (k, s) => (k % 6 ? flou(s * 2.6, k * 1.9, g) * 0.13 : 0) })
    u = c + 0.19
  }
  for (const s of [-1, 1]) {
    bout(m, [x + (s * l) / 2, y, z], [s, 0, 0], r * 0.99, S)
    m.poutre([x + s * l * 0.36, 0.05, z - 0.42], [x + s * l * 0.36, 0.05, z + 0.42], 0.06, MAT.BOIS, C.boisSombre, 6)
    // la cale qui l'empêche de rouler
    madrier(m, [x + s * l * 0.36, 0.13, z + 0.17], [x + s * l * 0.36, 0.15, z + 0.31], 0.1, 0.09, nuancer(FRAIS, 0.8))
  }
  // les moignons des branches abattues, coupés net
  for (const [d, h, s] of [[-0.42, 0.7, -1], [0.05, 0.8, 1], [0.44, 0.6, -1]]) {
    const [p, q]: V3[] = [[x + d * l, y + r * h * 0.5, z], [x + d * l + 0.1, y + r * h + 0.1, z + s * (r + 0.07)]]
    m.poutre(p, q, 0.055, MAT.BOIS, C.bois, 7, 0.042)
    bout(m, q, norm(sub(q, p)), 0.043, 7)
  }
  // le coin de bronze resté dans une fente, et le maillet qui l'enfonce
  madrier(m, [x + 1.32, y + r * 0.7, z + 0.02], [x + 1.32, y + r + 0.09, z + 0.02], 0.035, 0.08, [168, 122, 68], { mat: MAT.BRONZE })
  m.quad([x + 1.1, y + r * 0.97, z + 0.035], [x + 1.6, y + r * 0.96, z + 0.01], [x + 1.6, y + r * 0.97, z + 0.025], [x + 1.1, y + r * 0.98, z + 0.05], MAT.UNI, C.noir)
}

/** le parterre d'un poste de coupe : gros éclats de hache dessous, menus copeaux dessus */
function copeaux(a: Atelier, R: Alea, x: number, z: number, r: number, nb: number): void {
  const { m } = a
  const y = (u: number, v: number) => sol(a, u, v)
  bribes(m, R, x, y, z, r, nb * 2, [0.12, 0.055], SCIURE, { haut: 0.035, mat: MAT.BOIS })
  bribes(m, R, x, y, z, r * 1.25, nb * 2, [0.055, 0.035], SCIURE, { serre: 0.55 })
  bribes(m, R, x, y, z, r * 1.1, Math.round(nb * 0.7), [0.13, 0.07], PELURE, { haut: 0.04 })
  for (let i = 0; i < nb / 4; i++) {
    const [b, d] = [R() * 6.28, Math.sqrt(R()) * r]
    const [u, v] = [x + cos(b) * d, z + sin(b) * d]
    eclat(m, R, u, y(u, v), v, 0.05 + R() * 0.03, MAT.UNI, SCIURE[i % 4], 0.03)
  }
}

function souche(a: Atelier, R: Alea, x: number, z: number, r: number, h: number): void {
  const { m } = a
  const g = R() * 9
  a.dans(x, sol(a, x, z), z, 0, () => {
    // les racines s'étalent, le trait de hache monte d'un côté
    tourner(m, 0, -0.1, 0, [[r * 1.7, 0], [r * 1.22, 0.1], [r * 1.04, 0.22], [r, h + 0.1]], 16, MAT.BOIS, (b, q) => nuancer(ECORCE, 0.8 + 0.3 * Math.abs(flou(b * 3, q * 4, g))), { relief: (b, q) => flou(b * 2.5, 1, g) * r * (q < 0.12 ? 0.32 : 0.09) })
    bout(m, [0, h, 0], [0, 1, 0], r * 0.97, 14, nuancer(AUBIER, 0.92))
    m.quad([-r * 0.05, h + 0.004, r * 0.1], [r * 0.03, h + 0.004, r * 0.1], [r * 0.5, h + 0.004, -r * 0.7], [r * 0.44, h + 0.004, -r * 0.74], MAT.UNI, [74, 54, 38])
    for (let i = 0; i < 5; i++) eclat(m, R, cos(i * 1.3 + g) * r * 0.9, h - 0.01, sin(i * 1.3 + g) * r * 0.9, 0.035, MAT.UNI, FRAIS, 0.05)
  })
  copeaux(a, R, x, z, r * 2, 7)
}

/** des planches empilées sur leurs lattes, qui sèchent */
function planches(a: Atelier, x: number, y: number, z: number, l: number, rangs: number): void {
  const { m } = a
  for (let r = 0; r < rangs; r++) {
    for (const s of [-0.38, 0.38]) m.boite(x + s * l, y + r * 0.11, z, 0.07, 0.045, 0.9, MAT.UNI, C.boisSombre)
    for (let i = 0; i < 3; i++) m.boite(x + (m.rnd() - 0.5) * 0.08, y + 0.045 + r * 0.11, z - 0.3 + i * 0.3, l, 0.06, 0.27, MAT.BOIS, (r + i) % 3 ? C.boisClair : [200, 164, 112])
  }
}

/** les dosses : la première tranche de chaque bille, bombée d'écorce, mise de côté pour les toits et le feu */
function dosses(a: Atelier, R: Alea, x: number, z: number, l: number, lac: number, nb: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, lac, () => {
    for (let i = 0; i < nb; i++) {
      const [e, u, k] = [Math.floor(i / 3), ((i % 3) - 1) * 0.27, R()]
      const [y, w, L] = [e * 0.075, 0.12 + k * 0.02, l * (0.9 + k * 0.16)]
      const p = (q: number, s: number): V3 => [u + cos(q) * w + (e % 2) * 0.1, y + sin(q) * 0.07, (s * L) / 2]
      for (let j = 0; j < 4; j++) {
        const [b, c] = [(j / 4) * PI, ((j + 1) / 4) * PI]
        m.quad(p(b, 1), p(b, -1), p(c, -1), p(c, 1), MAT.BOIS, nuancer(ECORCE, 0.8 + R() * 0.35))
      }
      for (const s of [-1, 1]) m.quad(p(0, s), p(PI * 0.33, s), p(PI * 0.67, s), p(PI, s), MAT.BOIS, nuancer(AUBIER, 0.9 + k * 0.2))
    }
  })
}

/** des planches debout contre un chevalet, écartées pour que l'air passe */
function sechoir(a: Atelier, x: number, z: number, l: number, lac = 0): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, lac, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) m.poutre([s * l * 0.5, -0.1, q * 0.5], [s * l * 0.5, 1.75, -q * 0.06], 0.045, MAT.BOIS, C.boisSombre, 6)
    m.poutre([-l * 0.56, 1.68, 0], [l * 0.56, 1.68, 0], 0.05, MAT.BOIS, C.bois, 7)
    for (const s of [-1, 1]) brelage(m, [s * l * 0.5, 1.66, 0], [1, 0, 0], 0.075, 4)
    for (const q of [-1, 1])
      for (let u = -l / 2 + 0.16; u < l / 2 - 0.1; u += 0.25) {
        const h = 1.85 + m.rnd() * 0.35
        const c = nuancer(C.boisClair, 0.85 + m.rnd() * 0.35)
        const [z0, z1] = [q * 0.62, q * (0.07 - (h - 1.7) * 0.2)]
        madrier(m, [u + 0.1, 0.01, z0], [u + 0.1 + (m.rnd() - 0.5) * 0.03, h, z1], 0.2, 0.032, c, { ch: 0.006 })
        m.rnd()
      }
  })
}

/** une pièce de charpente qu'on équarrit : au trait rouge, la hache rabat l'arrondi par entailles puis dresse la face */
function equarrissage(a: Atelier, R: Alea, x: number, z: number, l: number, lac: number): void {
  const { m } = a
  const y0 = sol(a, x, z)
  a.dans(x, y0, z, lac, () => {
    for (const s of [-1, 1]) {
      madrier(m, [s * l * 0.34, 0.055, -0.34], [s * l * 0.34, 0.055, 0.34], 0.13, 0.11, C.boisSombre, { ch: 0.02 })
      for (const q of [-1, 1]) madrier(m, [s * l * 0.34, 0.12, q * 0.24], [s * l * 0.34, 0.16, q * 0.16], 0.07, 0.07, nuancer(FRAIS, 0.8))
    }
    const [y, c] = [0.27, l * 0.08]
    // la part déjà dressée, blonde, et celle qui a encore son écorce
    madrier(m, [-l / 2, y, 0], [c, y, 0], 0.27, 0.27, nuancer(FRAIS, 0.94), { ch: 0.03 })
    bille(m, R, [c, y, 0], [l / 2, y, 0], 0.175, 12, C.bois)
    bout(m, [c, y, 0], [-1, 0, 0], 0.175, 12)
    for (let i = 0; i < 4; i++) {
      const u = c + 0.2 + i * 0.27
      for (const s of [-1, 1]) {
        m.quad([u - 0.07, y + 0.155, s * 0.085], [u - 0.055, y - 0.11, s * 0.142], [u, y - 0.09, s * 0.115], [u, y + 0.13, s * 0.075], MAT.UNI, nuancer(FRAIS, 0.96))
        m.quad([u, y + 0.13, s * 0.075], [u, y - 0.09, s * 0.115], [u + 0.055, y - 0.11, s * 0.142], [u + 0.07, y + 0.155, s * 0.085], MAT.UNI, nuancer(FRAIS, 0.8))
      }
    }
    // le cordeau et son trait à l'ocre
    for (const s of [-1, 1]) m.quad([-l / 2, y + 0.1365, s * 0.1 + 0.006], [c, y + 0.1365, s * 0.1 + 0.006], [c, y + 0.1365, s * 0.1 - 0.006], [-l / 2, y + 0.1365, s * 0.1 - 0.006], MAT.UNI, [166, 56, 38])
    // deux mortaises ouvertes et le tenon qui les attend
    for (const u of [-l * 0.36, -l * 0.17]) m.quad([u - 0.07, y + 0.1368, 0.03], [u + 0.07, y + 0.1368, 0.03], [u + 0.07, y + 0.1368, -0.03], [u - 0.07, y + 0.1368, -0.03], MAT.UNI, [66, 46, 32])
    m.dans(-l * 0.3, 0, 0.66, 0.35, () => {
      madrier(m, [-0.5, 0.05, 0], [0.36, 0.05, 0], 0.1, 0.1, nuancer(FRAIS, 0.88))
      madrier(m, [0.36, 0.05, 0], [0.5, 0.05, 0], 0.045, 0.1, FRAIS)
    })
    m.dans(-l * 0.02, y + 0.137, -0.02, 0.5, () => {
      fil(m, [[-0.3, 0.02, 0, 0.014], [0, 0.03, 0.01, 0.015], [0.1, 0.03, 0, 0.018]], MAT.BOIS, C.boisClair, 5)
      madrier(m, [0.1, 0.03, -0.07], [0.1, 0.03, 0.09], 0.03, 0.05, [164, 118, 66], { mat: MAT.BRONZE })
    })
  })
  copeaux(a, R, x, z, 1.1, 26)
}

/** les membrures d'un navire sur leurs tins : quille le long de Z, l'étrave au sud */
function carene(a: Atelier, R: Alea, x: number, z: number, l: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, 0, () => {
    const Q = 0.42
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) madrier(m, [-0.31 + k * 0.1, k * 0.2 + 0.02, -l * 0.42 + i * l * 0.21], [0.31 - k * 0.1, k * 0.2 + 0.02, -l * 0.42 + i * l * 0.21], 0.2, 0.2, nuancer(C.bois, 0.8 + m.rnd() * 0.3), { ch: 0.018 })
    madrier(m, [0, Q, -l / 2], [0, Q, l / 2], 0.13, 0.2, C.boisClair, { ch: 0.016 })
    // les écarts de la quille : deux pièces en sifflet, clavetées
    for (const s of [-1, 1]) for (const u of [-l * 0.2, l * 0.22]) {
      m.quad([s * 0.067, Q - 0.07, u - 0.16], [s * 0.067, Q - 0.055, u - 0.16], [s * 0.067, Q + 0.085, u + 0.16], [s * 0.067, Q + 0.07, u + 0.16], MAT.UNI, C.noir)
      for (const v of [-0.08, 0.08]) cheville(m, [s * 0.066, Q + v * 0.5, u + v], [s, 0, 0], 0.014, 0.012)
    }
    const courbe = (p: V3[], r: number, t: Teinte) => fil(m, p.map((q) => [...q, r]), MAT.BOIS, t, 6, { bouts: true })
    courbe([[0, Q, l / 2 - 0.05], [0, Q + 0.35, l / 2 + 0.24], [0, Q + 0.8, l / 2 + 0.36], [0, Q + 1.35, l / 2 + 0.3], [0, Q + 1.7, l / 2 + 0.12]], 0.08, C.boisClair)
    courbe([[0, Q, -l / 2 + 0.05], [0, Q + 0.4, -l / 2 - 0.28], [0, Q + 1, -l / 2 - 0.5], [0, Q + 1.7, -l / 2 - 0.42], [0, Q + 2.15, -l / 2 - 0.05], [0, Q + 2.2, -l / 2 + 0.25]], 0.075, C.boisClair)
    // largeur et relevé des fonds à l'abscisse `u` (de -1 à 1)
    const rib = (u: number, v: number): V3 => {
      const w = 0.98 * Math.pow(1 - Math.pow(Math.abs(u), 2.6), 0.7)
      const f = Math.pow(Math.abs(u), 3) * 0.42
      return [w * sin((v * PI) / 2) ** 0.8, Q + 0.06 + f + (0.98 + u * u * 0.22 - f) * (1 - cos((v * PI) / 2)), (u * l) / 2]
    }
    const nb = Math.round(l / 0.42)
    for (let i = 1; i < nb; i++) {
      const u = -1 + (2 * i) / nb
      for (const s of [-1, 1]) courbe([0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => { const p = rib(u, v); return [p[0] * s, p[1], p[2]] }), 0.04, i % 2 ? C.bois : C.boisClair)
    }
    // les virures déjà posées, plus haut d'un bord que de l'autre ; bord à bord, l'étoupe et la poix font un trait noir
    const virure = (s: number, v0: number, v1: number, u0: number, u1: number, k: number) => {
      const c = nuancer([196, 154, 100], 0.86 + ((v0 * 40) % 3) * 0.09)
      const N = 12
      for (let i = 0; i < N; i++) {
        const [a0, a1] = [u0 + ((u1 - u0) * i) / N, u0 + ((u1 - u0) * (i + 1)) / N]
        const p = [rib(a0, v0), rib(a1, v0), rib(a1, v1), rib(a0, v1)].map((q): V3 => [(q[0] + 0.045) * s, q[1] - 0.02, q[2]])
        const t = nuancer(c, 0.94 + ((i * 7 + k * 3) % 5) * 0.03)
        m.quad(...((s > 0 ? [p[1], p[0], p[3], p[2]] : p) as [V3, V3, V3, V3]), MAT.BOIS, t, i * 0.38, 0.03)
        const j = [rib(a0, v1 - 0.004), rib(a1, v1 - 0.004), rib(a1, v1 + 0.014), rib(a0, v1 + 0.014)].map((q): V3 => [(q[0] + 0.047) * s, q[1] - 0.02, q[2]])
        m.quad(...((s > 0 ? [j[1], j[0], j[3], j[2]] : j) as [V3, V3, V3, V3]), MAT.UNI, [48, 36, 30])
        // les clés de mortaise : chacune se trahit par ses deux chevilles
        if (i % 2 === k % 2 && i > 0) for (const v of [0.25, 0.75]) {
          const q = rib((a0 + a1) / 2, v0 + (v1 - v0) * v)
          cheville(m, [(q[0] + 0.043) * s, q[1] - 0.022, q[2]], norm([s, -0.5 * (1 - v0), 0]), 0.013, 0.01, [232, 202, 146])
        }
      }
    }
    for (let k = 0; k < 5; k++) virure(-1, k * 0.14, k * 0.14 + 0.13, -0.94, 0.94 - k * 0.1, k)
    for (let k = 0; k < 3; k++) virure(1, k * 0.14, k * 0.14 + 0.13, -0.94, 0.9 - k * 0.35, k)
    for (const s of [-1, 1]) courbe([-0.93, -0.6, -0.2, 0.2, 0.6, 0.93].map((u) => { const p = rib(u, 1); return [p[0] * s, p[1], p[2]] }), 0.045, C.boisClair)
    // les accores qui la tiennent droite, leur pied calé
    for (const s of [-1, 1]) for (const u of [-0.55, 0, 0.55]) {
      m.poutre([s * 1.5, -0.1, (u * l) / 2], [s * rib(u, 0.86)[0], rib(u, 0.86)[1], (u * l) / 2], 0.042, MAT.BOIS, C.boisSombre, 6)
      madrier(m, [s * 1.62, 0.0, (u * l) / 2 - 0.12], [s * 1.62, 0.0, (u * l) / 2 + 0.12], 0.14, 0.1, C.bois)
    }
    // la virure suivante, qu'on présente : serrée au serre-joint de bois, encore droite
    const g = [rib(-0.7, 0.62), rib(-0.2, 0.6), rib(0.3, 0.6)].map((q): V3 => [-(q[0] + 0.09), q[1], q[2]])
    for (let i = 0; i < 2; i++) madrier(m, g[i], g[i + 1], 0.035, 0.17, [212, 170, 112], { ch: 0.006 })
    for (const u of [-0.55, 0.18]) {
      const q = rib(u, 0.66)
      madrier(m, [-(q[0] + 0.2), q[1] + 0.09, q[2]], [-(q[0] - 0.12), q[1] + 0.13, q[2]], 0.05, 0.05, C.boisSombre)
      madrier(m, [-(q[0] + 0.17), q[1] - 0.12, q[2]], [-(q[0] + 0.15), q[1] + 0.16, q[2]], 0.05, 0.05, C.bois)
    }
  })
  const y = (u: number, v: number) => sol(a, u, v)
  bribes(m, R, x - 1.1, y, z, 1.5, 110, [0.09, 0.03], SCIURE, { ez: 1.5, haut: 0.03, mat: MAT.BOIS })
  for (let i = 0; i < 22; i++) { const [u, v] = [x - 1.7 + R() * 1.1, z + (R() - 0.5) * 3.6]; copeau(m, R, u, y(u, v), v, 1.5) }
}

/** la hutte des bûcherons : des perches croisées au faîte, des fougères et du chaume jusqu'à terre, une peau pour porte */
function hutte(a: Atelier, R: Alea): void {
  const { m } = a
  const [H, E, z0, z1] = [2.35, 1.42, -1.5, 1.35]
  const flanc = (s: number, v: number): [number, number] => [s * (E - (E - 0.04) * v + 0.09 * sin(v * PI)), 0.03 + v * H]
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const z = z0 + 0.12 + (i * (z1 - z0 - 0.2)) / 5
    tors(m, R, [s * (E - 0.03), -0.12, z], [-s * (0.2 + R() * 0.1), H + 0.34 + R() * 0.16, z + s * 0.045], 0.055, { r2: 0.036, seg: 6, ecorce: 0.7 })
  }
  for (const s of [-1, 1]) for (const v of [0.32, 0.66]) tors(m, R, [flanc(s, v)[0] - s * 0.05, flanc(s, v)[1], z0], [flanc(s, v)[0] - s * 0.05, flanc(s, v)[1] + 0.03, z1 + 0.06], 0.03, { seg: 5 })
  const fougere: Teinte = [150, 134, 78]
  for (const s of [-1, 1]) chaumer(a, R, (u, v) => { const [x, y] = flanc(s, v); return [x, y, s > 0 ? z1 + 0.1 - (z1 - z0 + 0.1) * u : z0 + (z1 - z0 + 0.1) * u] }, { ep: 0.17, t: s > 0 ? PAILLE : meler(PAILLE, fougere, 0.6), rang: 0.24, botte: 0.18, perches: [0.28, 0.62], mousse: 0.9 })
  faitage(a, R, [0, H + 0.2, z0 - 0.08], [0, H + 0.2, z1 + 0.18], 0.13, { bois: 0 })
  for (const z of [z0 + 0.12, -0.1, z1 - 0.08]) brelage(m, [0, H + 0.16, z], [0, 0, 1], 0.17, 3)
  // le fond : clayonnage bourré de branches ; le devant : à demi fermé
  const triangle = (z: number, x0: number, x1: number, h: number, sens: number) => {
    const p: V3[] = [[x0, 0, z], [x1, 0, z], [x1 * (1 - h / H), h, z], [x0 * (1 - h / H), h, z]]
    if (sens > 0) m.quad(p[0], p[1], p[2], p[3], MAT.UNI, [44, 34, 26])
    else m.quad(p[1], p[0], p[3], p[2], MAT.CHAUME, nuancer(C.chaume, 0.6))
  }
  triangle(z0 + 0.12, -E + 0.1, E - 0.1, H - 0.05, 1)
  triangle(z0 + 0.1, -E + 0.1, E - 0.1, H - 0.05, -1)
  for (let j = 0; j < 5; j++) { const [y, l] = [j * 0.42, (E - 0.12) * (1 - (j * 0.42 + 0.2) / H)]; a.dans(0, 0, z0 + 0.04, 0, () => clayonnage(m, R, -l, l, y, y + 0.42, 0, { pas: 0.1, pieu: 0.3 })) }
  a.dans(0, 0, z1 - 0.12, 0, () => {
    clayonnage(m, R, -1.2, -0.42, 0, 0.62, 0, { tete: true, pas: 0.085 })
    clayonnage(m, R, 0.5, 1.2, 0, 0.55, 0, { tete: true, pas: 0.085 })
    // la peau de porte, tirée sur la gauche, attachée à la perche d'entrée
    tors(m, R, [-0.72, 1.32, 0.03], [0.72, 1.36, 0.03], 0.035, { seg: 6 })
    nappe(m, [[-0.62, 0.1, 0.1], [-0.12, 0.2, 0.14], [0.08, 1.33, 0.07], [-0.66, 1.32, 0.07]], 8, 7, MAT.TISSU, (u, v) => nuancer(meler([176, 134, 92], [104, 72, 48], 0.6 * doux(0.55, 0.95, Math.abs(u - 0.5) * 2)), 0.84 + 0.2 * sin(u * 16 + v * 2) ** 2), { relief: (u, v) => 0.05 * sin(u * 15 + v) * (1 - v * 0.7) })
  })
  // dedans : la paillasse et sa peau, le quartier de viande que la fumée gagne
  m.sphere(-0.42, 0.05, -0.35, 0.5, MAT.CHAUME, C.chaume, 10, 0.15)
  m.boite(-0.42, 0.15, -0.3, 0.62, 0.05, 1, MAT.TISSU, [148, 112, 78])
  fil(m, [[0.2, H - 0.1, 0.7, 0.008], [0.2, 1.42, 0.7, 0.009]], MAT.CHAUME, CORDE, 4)
  m.galbe(0.2, 1.02, 0.7, [[0.02, 0], [0.09, 0.08], [0.1, 0.22], [0.03, 0.4]], 9, MAT.UNI, [140, 72, 52], 0.7)
  // au poteau d'entrée, les fers : on les rentre avant de se rentrer soi-même
  a.dans(0.98, 0, z1 + 0.16, -0.12, () => {
    tors(m, R, [-0.34, 1.12, 0], [0.42, 1.16, 0], 0.03, { seg: 5 })
    for (const x of [-0.26, 0.36]) tors(m, R, [x, -0.05, 0.02], [x, 1.24, 0], 0.034, { seg: 5 })
    ;(['hache', 'herminette', 'hache'] as const).forEach((o, i) => outil(m, R, o, -0.14 + i * 0.2, 1.14, 0.03, 1))
  })
}
/** un auvent couvert d'écorces : de grandes plaques levées au printemps, aplaties sous des pierres */
function remise(a: Atelier, R: Alea): void {
  const { m } = a
  const [w, d, h0, h1] = [2.3, 1.7, 1.25, 1.95]
  for (const x of [-w / 2, w / 2]) { fourche(m, R, x, 0, -d / 2, h0 - 0.1, 0.06, 0); fourche(m, R, x, 0, d / 2, h1 - 0.1, 0.065, 0) }
  for (const [z, h] of [[-d / 2, h0], [d / 2, h1]]) tors(m, R, [-w / 2 - 0.3, h - 0.02, z], [w / 2 + 0.3, h + 0.02, z], 0.055, { seg: 7 })
  for (let i = 0; i < 6; i++) { const x = -w / 2 - 0.15 + (i * (w + 0.3)) / 5; tors(m, R, [x, h0 - 0.1, -d / 2 - 0.35], [x, h1 + 0.13, d / 2 + 0.33], 0.036, { seg: 5 }) }
  const p = (h1 - h0) / d
  for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
    const [x, l] = [-w / 2 - 0.12 + (i + (r % 2) * 0.35 - 0.1) * 0.375, 0.98]
    const za = -d / 2 - 0.42 + r * 0.7
    const [g, k] = [R() * 9, 0.82 + R() * 0.4]
    const q = (u: number, v: number): V3 => {
      const z = za + v * l
      const bombe = 0.05 * (1 - (u * 2 - 1) ** 2) + 0.018 * flou(u * 5, v * 4, g)
      return [x + (u - 0.5) * 0.44 + 0.02 * flou(v * 5, 1, g), h0 + (z + d / 2) * p + 0.07 + r * 0.012 + bombe + (1 - v) * 0.055, z]
    }
    surface(m, 5, 5, (u, v) => q(1 - u, v), MAT.BOIS, (u, v) => meler(nuancer(ECORCE, k * (0.92 + 0.26 * Math.abs(flou(u * 9, v * 3, g)))), [112, 116, 66], 0.55 * doux(0.2, 0.5, flou(u * 3 + i, v * 2 + r, g))), { du: 0.44, dv: l })
    surface(m, 3, 2, (u, v) => { const o = q(1 - u, v); return [o[0], o[1] - 0.02, o[2]] }, MAT.BOIS, () => [168, 122, 82], { envers: true, du: 0.44, dv: l })
  }
  for (const v of [0.24, 0.74]) { const z = -d / 2 + v * d; tors(m, R, [-w / 2 - 0.34, h0 + v * (h1 - h0) + 0.2, z], [w / 2 + 0.36, h0 + v * (h1 - h0) + 0.21, z], 0.032, { seg: 5 }) }
  for (let i = 0; i < 6; i++) { const [x, v] = [-1 + i * 0.4, i % 2 ? 0.24 : 0.74]; eclat(m, R, x, h0 + v * (h1 - h0) + 0.25, -d / 2 + v * d + 0.05, 0.11, MAT.ROCHE, nuancer(C.pierre, 0.85 + R() * 0.3), 0.1, 0.8) }
}
/** des perches choisies sur pied, dressées contre un chevalet : manches, chevrons, avirons à venir */
function chevaletAPerches(a: Atelier, R: Alea): void {
  const { m } = a
  a.dans(-4.35, sol(a, -4.35, -3.1), -3.1, 0.25, () => {
    for (const s of [-1, 1]) tors(m, R, [s * 0.75, -0.1, -0.1], [s * 0.7, 1.75, -0.25], 0.055, { seg: 6 })
    tors(m, R, [-0.95, 1.62, -0.2], [0.95, 1.66, -0.2], 0.05, { seg: 6 })
    for (let i = 0; i < 9; i++) tors(m, R, [-0.7 + i * 0.17, -0.04, 0.42 + R() * 0.12], [-0.74 + i * 0.18 + (R() - 0.5) * 0.1, 2.45 + R() * 0.55, -0.42 - R() * 0.06], 0.036 + R() * 0.012, { r2: 0.02, seg: 5, ecorce: R() < 0.6 ? 0.85 : 0, t: nuancer(FRAIS, 0.8 + R() * 0.2) })
  })
}
/** le traîneau à grumes : deux patins courbes, la bille liée dessus, le trait de corde lové devant */
function traineau(a: Atelier, R: Alea, x: number, z: number, lac: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, lac, () => {
    for (const s of [-1, 1]) fil(m, [[s * 0.42, 0.42, 1.35, 0.05], [s * 0.42, 0.16, 1.12, 0.056], [s * 0.42, 0.07, 0.75, 0.06], [s * 0.42, 0.06, -1.1, 0.06]], MAT.BOIS, nuancer(C.bois, 0.86 + R() * 0.2), 7, { bouts: true })
    for (const v of [-0.85, 0, 0.8]) tors(m, R, [-0.56, 0.17, v], [0.56, 0.17, v], 0.05, { seg: 6 })
    for (const [q, y, k] of [[-0.24, 0.41, 0.2], [0.2, 0.4, 0.19], [-0.02, 0.74, 0.18]]) bille(m, R, [q, y, -1.35 + R() * 0.2], [q + 0.03, y, 1.05 + R() * 0.2], k, 11, nuancer(C.bois, 0.84 + R() * 0.3))
    for (const v of [-0.6, 0.55]) fil(m, Array.from({ length: 13 }, (_, i) => { const b = (i / 12) * PI; return [cos(b) * 0.5, 0.2 + sin(b) * 0.76, v, 0.018] }), MAT.CHAUME, CORDE, 5)
    glene(m, R, 0, 0.0, 1.75, 0.24)
    fil(m, [[-0.42, 0.4, 1.35, 0.016], [-0.15, 0.1, 1.6, 0.016], [0.15, 0.1, 1.62, 0.016], [0.42, 0.4, 1.35, 0.016]], MAT.CHAUME, CORDE, 5)
  })
}

export const scierie: Batir = (a, n) => {
  const { m } = a
  const R = alea(5200 + n)
  const g = (x: number, z: number) => sol(a, x, z)
  if (n === 2) chevaletAPerches(a, alea(5291))

  // la coupe : un tronc couché, ses entailles, ses copeaux
  const TX = -3.6
  const TZ = 3.1
  const YT = g(TX, TZ)
  const coupes = [-0.75, 0.55]
  a.dans(0, YT, 0, 0, () => tronc(a, R, TX, TZ, 3.7, 0.2, coupes))
  for (const c of coupes) copeaux(a, R, TX + c, TZ - 0.1, 0.85, 34)
  for (const [x, z, r, h] of [[-6.2, 4.6, 0.3, 0.32], [-1.2, 6.2, 0.26, 0.26], [-6.7, 2, 0.24, 0.4], [3.4, 6, 0.28, 0.3]]) souche(a, R, x, z, r, h)
  // la hache de rechange, plantée dans sa souche
  a.dans(-6.2, g(-6.2, 4.6) + 0.32, 4.6, 0.5, () => {
    fil(m, [[0, 0.06, 0, 0.018], [-0.16, 0.21, 0.02, 0.015], [-0.34, 0.42, 0.06, 0.017]], MAT.BOIS, C.boisClair, 6)
    for (const s of [-1, 1]) m.quad([-0.04, 0.12, s * 0.018], [0.08, 0.05, s * 0.018], [0.09, -0.06, 0], [-0.08, 0.0, 0], MAT.BRONZE, C.bronze)
  })

  // le tas de grumes, où l'on apporte les bûches
  a.dans(-5.4, g(-5.2, -0.4), -0.6, 0, () => {
    a.dans(0, 0, 0, PI / 2 + 0.06, () => {
      const nb = [0, 2, 3, 4, 5][n]
      let y = 0.2
      for (let r = nb; r > 0; r--, y += 0.35)
        for (let i = 0; i < r; i++) {
          const q = (i - (r - 1) / 2) * 0.41
          const [e, k] = [m.rnd() * 0.2, 0.185 + R() * 0.025]
          bille(m, R, [-1.5 + e, y, q], [1.5 + e, y + (R() - 0.5) * 0.02, q], k, 10, nuancer(C.bois, 0.86 + R() * 0.26))
        }
      // les longrines sous le tas, qu'il n'ait pas les pieds dans l'eau
      for (const x of [-1, 1]) madrier(m, [x, 0.005, -nb * 0.22], [x, 0.005, nb * 0.22], 0.14, 0.07, C.boisSombre)
    })
    for (const s of [-1, 1]) m.poutre([s * (0.35 + n * 0.21), -0.2, 1.2], [s * (0.38 + n * 0.21), 0.7, 1.2], 0.05, MAT.BOIS, C.boisSombre, 6)
  })
  bribes(m, R, -5.3, g, 0.6, 1.6, 60, [0.16, 0.08], PELURE, { ez: 0.7, haut: 0.03 })

  // le chevalet : la bille est à hauteur de poitrine, un scieur de chaque côté
  const SX = 1.4
  const SZ = 1.7
  const YS = g(SX, SZ)
  a.dans(SX, YS, SZ, 0, () => {
    for (const x of [-1, 1.05]) {
      for (const s of [-1, 1]) madrier(m, [x + s * 0.03, 0, s * 0.42], [x + s * 0.03, 1.02, -s * 0.3], 0.085, 0.085, C.boisSombre)
      madrier(m, [x, 0.26, -0.38], [x, 0.26, 0.38], 0.05, 0.07, C.bois)
      brelage(m, [x, 0.6, 0], [0, 0, 1], 0.085, 3)
      for (const s of [-1, 1]) cheville(m, [x + s * 0.075, 0.26, s * 0.31], [s, 0, 0], 0.016, 0.02)
    }
    madrier(m, [-1, 0.16, -0.05], [1.05, 0.16, -0.05], 0.06, 0.06, C.boisSombre)
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-1.6, -0.012] : [0.012, 1.7]
      bille(m, R, [x0, 0.79, 0], [x1, 0.79, 0], 0.27, 14, C.bois, { bouts: false })
      bout(m, [s < 0 ? x0 : x1, 0.79, 0], [s, 0, 0], 0.266, 14)
      m.poutre([s * 0.012, 0.79, 0], [s * 0.02, 0.79, 0], 0.274, MAT.UNI, [216, 180, 124], 14)
    }
    // la sciure : un cône sous le trait, qui s'étale là où les scieurs piétinent
    talus(m, R, 0, 0, 0.02, 0.5, 0.15, MAT.UNI, [222, 178, 116], { seg: 20, rangs: 6, rug: 0.06 })
    bribes(m, R, 0, (u, v) => 0.012 + 0.15 * (1 - doux(-0.12, 1, Math.hypot(u, v - 0.02) / 0.5)), 0.02, 0.5, 110, [0.03, 0.02], SCIURE, { haut: 0.012 })
    talus(m, R, -0.05, 0.93, 0.02, 0.12, 0.03, MAT.UNI, [226, 190, 132], { seg: 7, rangs: 2 })
    // les coins qui tiennent le trait ouvert
    for (const z of [-0.1, 0.1]) madrier(m, [0, 0.98, z], [0, 1.13, z * 1.1], 0.045, 0.07, FRAIS)
    // les billots débités, et ceux que l'on a déjà fendus
    for (let i = 0; i < Math.min(4, 1 + n); i++) {
      const [bx, bz, bh] = [1.88 + (i % 2) * 0.5, 0.62 + (i % 2) * 0.12 + (i > 1 ? 0.52 : 0), 0.3 + (i % 3) * 0.06]
      tourner(m, bx, 0, bz, [[0.2, 0], [0.205, bh * 0.5], [0.198, bh]], 13, MAT.BOIS, (b, h) => nuancer(ECORCE, 0.82 + 0.35 * Math.abs(flou(b * 3, h * 4, i))), { relief: (b) => flou(b * 2.4, 1, i) * 0.014 })
      bout(m, [bx, bh, bz], [0, 1, 0], 0.198, 13, nuancer(AUBIER, 0.92 + R() * 0.2))
    }
    if (n >= 2) for (let i = 0; i < 4 + n * 2; i++) quartier(m, R, 2.75 + (i % 4) * 0.17 - (i > 3 ? 0.06 : 0), 0.05 + Math.floor(i / 4) * 0.13, 0.75 + R() * 0.06, 0.4, 0.1, PI / 2)
  })
  bribes(m, R, SX, g, SZ, 1.3, 150, [0.034, 0.026], SCIURE, { serre: 0.5, haut: 0.006 })
  copeaux(a, R, SX, SZ, 0.95, 12)
  // les planches fraîches, prêtes à rentrer
  const PX = -0.95
  const PZ = 1.75
  planches(a, PX, g(PX, PZ), PZ, 1.5, 1 + n)
  if (n >= 2) dosses(a, R, -2.45, 4.75, 1.7, 0.25, n * 3)

  const FZ = -2.9 // axe du hangar
  const RX = n === 1 ? -0.4 : -1.6 // la pile qui sèche
  let plancher = 0.1
  if (n === 1) {
    // LE CAMP : une hutte de perches et de fougères, un feu, la marmite
    a.dans(2.1, g(2.1, -2.7), -2.75, 0.1, () => hutte(a, R))
    planches(a, RX, g(RX, -2.4), -2.7, 1.7, 3)
    a.dans(-0.5, g(-0.5, -2.75), -2.78, 0.04, () => remise(a, R))
    bucher(a, R, -2.75, g(-2.75, -2.7), -2.75, 1.7, 7, 0.12, 0.5)
    chevaletAPerches(a, R)
    traineau(a, R, 5.0, -2.5, 0.35)
    banc(a, R, 4.2, g(4.2, 1.5), 1.5, 1.2, -0.25)
    copeaux(a, R, 0.4, -0.9, 0.9, 16)
    plancher = g(RX, -1.8)
    a.dans(4.3, g(4.3, 0.2), 0.2, 0, () => {
      a.feuDeCamp(0, 0, 0.8)
      for (let i = 0; i < 3; i++) m.poutre([cos(i * 2.09) * 0.55, 0, sin(i * 2.09) * 0.55], [0, 1.15, 0], 0.028, MAT.BOIS, C.boisSombre, 5)
      brelage(m, [0, 1.1, 0], [0, 1, 0], 0.045, 3)
      m.poutre([0, 1.12, 0], [0, 0.72, 0], 0.01, MAT.UNI, C.noir, 4)
      m.galbe(0, 0.48, 0, [[0.05, 0], [0.16, 0.06], [0.18, 0.16], [0.14, 0.24], [0.16, 0.26]], 12, MAT.BRONZE, [96, 74, 52], 1, 2)
      bille(m, R, [-0.9, 0.16, 0.8], [0.5, 0.16, 1.15], 0.16, 10)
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
          const av = z > 0 ? 1 : -1
          if (n >= 3) m.boite(x, 0.15, z, 0.4, 0.4, 0.4, MAT.PIERRE, C.pierreClaire)
          if (n === 4 && z > 0) a.colonne(x, z, 0.5, h - 0.5, 0.15, MAT.BOIS, P.rouge)
          else madrier(m, [x, 0, z], [x, h - 0.1, z], 0.18, 0.18, nuancer(C.bois, 0.9 + R() * 0.2), { ch: 0.02 })
          // l'aisselier, embrevé dans le poteau et chevillé aux deux bouts
          for (const s of x < -0.1 ? [1] : x > 0.1 ? [-1] : [-1, 1]) {
            madrier(m, [x + s * 0.07, h - 0.68, z], [x + s * 0.62, h - 0.1, z], 0.09, 0.12, C.bois)
            cheville(m, [x + s * 0.13, h - 0.62, z + av * 0.045], [0, 0, av], 0.017, 0.022)
            cheville(m, [x + s * 0.54, h - 0.19, z + av * 0.045], [0, 0, av], 0.017, 0.022)
          }
          for (const s of [-1, 1]) cheville(m, [x + s * 0.045, h - 0.05, z + av * 0.09], [0, 0, av], 0.018, 0.022)
        }
      for (const z of [-d / 2, d / 2]) m.boite(0, h - 0.12, z, w + 0.3, 0.16, 0.18, MAT.BOIS, C.bois, true)
      // les fermes, que l'on voit d'en dessous : entrait, poinçon, contrefiches
      const pente = [0, 0, 1.45, 1.2, 1.15][n]
      if (n === 2) {
        const Q = alea(5290)
        for (const s of [-1, 1]) a.dans(s * (w / 2 + 0.03), 0, 0, (s * PI) / 2, () => pignon(m, Q, d - 0.06, h + 0.06, h + pente - 0.04, C.boisClair, h + 0.02))
        // au nord, sous l'égout : la réserve de l'hiver et les écorces pour le tanneur
        bucher(a, Q, -1.05, g(-1.35, FZ - 1.95), -d / 2 - 0.4, 1.9, 8, PI, 0.46)
        for (let i = 0; i < 6; i++) fagot(m, Q, 0.55 + (i % 3) * 0.36, g(0.6, FZ - 1.95) + (i > 2 ? 0.27 : 0), -d / 2 - 0.42, 1.0, 0.15, PI / 2)
        // les perches écorcées, dressées contre la sablière
        for (let i = 0; i < 6; i++) tors(m, Q, [-w / 2 - 0.62 - Q() * 0.1, -0.1, -0.9 + i * 0.19], [-w / 2 - 0.06, h + 0.35 + Q() * 0.5, -0.92 + i * 0.2], 0.036, { r2: 0.022, seg: 5, ecorce: i % 3 ? 0 : 0.8, t: nuancer(FRAIS, 0.8 + Q() * 0.2) })
      }
      for (const x of travees) {
        madrier(m, [x, h - 0.03, -d / 2 - 0.12], [x, h - 0.03, d / 2 + 0.12], 0.15, 0.17, C.bois, { ch: 0.016, bout: AUBIER })
        madrier(m, [x, h, 0], [x, h + pente, 0], 0.11, 0.11, C.boisSombre)
        for (const s of [-1, 1]) {
          madrier(m, [x, h + 0.1, s * 0.04], [x, h + pente * 0.55, s * d * 0.22], 0.07, 0.08, C.bois)
          cheville(m, [x + 0.055, h + 0.17, s * 0.09], [1, 0, 0], 0.015, 0.02)
          // les liens en travers, qui empêchent la halle de verser
          madrier(m, [x, h - 0.78, s * (d / 2 - 0.08)], [x, h - 0.1, s * (d / 2 - 0.7)], 0.08, 0.1, C.bois)
        }
      }
      if (n === 2) {
        const Q = alea(5291)
        for (const s of [-1, 1]) rives(m, Q, s * ((w + 0.2) / 2 + 0.39), h + pente + 0.2, d / 2 + 0.35, pente / (d / 2))
        // contre le pignon est, l'appentis d'écorce où sèche le débit de l'an passé
        const [X, Y] = [w / 2 + 1.12, g(w / 2 + 0.8, FZ)]
        a.dans(X, Y, 0.02, OUEST, () => {
          remise(a, Q)
          for (let r = 0; r < 7; r++) {
            for (const s of [-0.8, 0, 0.8]) m.boite(s, 0.02 + r * 0.125, -0.1, 0.07, 0.05, 1.0, MAT.UNI, C.boisSombre)
            for (let i = 0; i < 4; i++) { const e = (Q() - 0.5) * 0.12; madrier(m, [-1.02 + e, 0.1 + r * 0.125, -0.46 + i * 0.25], [1.02 + e, 0.1 + r * 0.125, -0.46 + i * 0.25], 0.23, 0.05, nuancer(meler(FRAIS, C.boisClair, Q() * 0.6), 0.84 + Q() * 0.26), { ch: 0.008 }) }
          }
        })
      }
      const fond = n === 2 ? h - 0.1 : 1.75 // au-dessus, le jour traverse la halle
      a.dans(0, 0, -d / 2 - 0.02, 0, () => a.planches(-w / 2, w / 2, 0.2, fond, 0, C.boisClair, 0.2))
      a.dans(0, 0, -d / 2 - 0.04, PI, () => a.planches(-w / 2, w / 2, 0.1, fond, 0, P.boisGris, 0.2))
      if (n >= 3) m.boite(0, fond, -d / 2 - 0.03, w, 0.08, 0.14, MAT.BOIS, C.bois, true)
      // la croix de Saint-André du fond, dedans comme dehors
      for (const s of [-1, 1]) for (const [q, e] of [[0.03, 1], [-0.09, -1]] as const) {
        madrier(m, [s * 0.14, 0.24, -d / 2 + q], [s * (w / 2 - 0.12), fond - 0.06, -d / 2 + q], 0.05, 0.1, nuancer(C.bois, 0.86))
        for (const u of [0.05, 0.5, 0.95]) cheville(m, [s * (0.14 + (w / 2 - 0.26) * u), 0.24 + (fond - 0.3) * u, -d / 2 + q + e * 0.025], [0, 0, e], 0.015, 0.016)
      }
      for (const s of [-1, 1]) {
        m.boite((s * w) / 2, 0.15, -0.2, 0.09, n === 4 ? h - 0.4 : 1.15, d - 0.5, MAT.BOIS, n === 4 ? P.boisGris : C.boisClair)
        // l'ossature apparente du bardage : lisses et écharpe
        const H = n === 4 ? h - 0.35 : 1.2
        for (const e of [-1, 1]) {
          const x = (s * w) / 2 + e * 0.065
          for (const y of n === 4 ? [0.28, 1.2, H - 0.05] : [0.28, H - 0.06]) madrier(m, [x, y, -d / 2 + 0.1], [x, y, d / 2 - 0.42], 0.05, 0.1, nuancer(C.bois, 0.9))
          if (n < 4 || e * s < 0) madrier(m, [x, 0.33, d / 2 - 0.5], [x, n === 4 ? 1.15 : H - 0.1, -d / 2 + 0.2], 0.045, 0.1, nuancer(C.bois, 0.8))
          if (n === 4) for (const z of [-d / 2 + 0.2, -0.75, 0.35, d / 2 - 0.5]) madrier(m, [x, 0.2, z], [x, H, z], 0.1, 0.05, nuancer(C.bois, 0.85), { haut: [1, 0, 0] })
        }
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
      // l'établi, son étau de bois ; dessus, la pièce qu'on mortaise
      for (let i = 0; i < 3; i++) madrier(m, [0.5 - R() * 0.03, 0.665, -1.15 + i * 0.2], [2 + R() * 0.03, 0.665, -1.15 + i * 0.2], 0.194, 0.09, nuancer(C.boisClair, 0.9 + R() * 0.2), { ch: 0.01 })
      for (const x of [0.62, 1.88]) {
        for (const z of [-1.15, -0.75]) madrier(m, [x, 0.2, z], [x, 0.63, z], 0.09, 0.09, C.bois)
        madrier(m, [x, 0.34, -1.12], [x, 0.34, -0.78], 0.05, 0.08, C.boisSombre)
        cheville(m, [x, 0.66, -0.648], [0, 0, 1], 0.018, 0.02)
      }
      madrier(m, [0.75, 0.75, -0.86], [1.66, 0.75, -0.86], 0.13, 0.08, [214, 176, 120], { ch: 0.008 })
      for (const x of [0.95, 1.2, 1.45]) m.quad([x - 0.045, 0.7905, -0.838], [x + 0.045, 0.7905, -0.838], [x + 0.045, 0.7905, -0.882], [x - 0.045, 0.7905, -0.882], MAT.UNI, [70, 48, 32])
      m.boite(1.86, 0.66, -0.62, 0.2, 0.16, 0.1, MAT.BOIS, C.boisSombre, true)
      m.poutre([1.86, 0.74, -0.55], [1.86, 0.74, -0.46], 0.03, MAT.BOIS, C.bois, 7)
      m.poutre([1.76, 0.74, -0.48], [1.96, 0.74, -0.48], 0.013, MAT.BOIS, C.boisClair, 5)
      for (let i = 0; i < 4; i++) m.dans(0.66 + i * 0.07, 0.71, -1.16 + (i % 2) * 0.05, 0.2 + i * 0.13, () => { fil(m, [[0, 0.018, -0.1, 0.016], [0, 0.018, 0, 0.017]], MAT.BOIS, C.bois, 5); m.quad([-0.012, 0.018, 0], [0.012, 0.018, 0], [0.016, 0.012, 0.13], [-0.016, 0.012, 0.13], MAT.BRONZE, [170, 124, 68]) })
      for (let i = 0; i < 9; i++) copeau(m, R, 0.7 + R() * 1.1, 0.712, -1.1 + R() * 0.3, 1.3)
      // sous l'établi et devant, tout ce que l'herminette a roulé
      const [ez, ex] = [-0.72, 1.2]
      for (let i = 0; i < 34; i++) copeau(m, R, ex + (R() - 0.5) * 1.7, 0.22, ez + (R() - 0.35) * 0.9, 1.6 + R() * 0.8)
      bribes(m, R, ex, 0.222, ez + 0.1, 1.05, 90, [0.06, 0.03], SCIURE, { ez: 0.7, haut: 0.02 })
      talus(m, R, 1.25, 0.21, -1.1, 0.5, 0.09, MAT.UNI, [212, 172, 112], { ez: 0.5 })
      // le mur d'outils : on les reconnaît à leur ombre
      madrier(m, [0.42, 1.72, -1.44], [2.3, 1.72, -1.44], 0.04, 0.08, C.boisSombre, { ch: 0.01 })
      ;(['scie', 'maillet', 'herminette', 'hache', 'tariere', 'scie', 'ciseau', 'maillet'] as const).forEach((o, i) => outil(m, R, o, 0.52 + i * 0.235, 1.73, -1.43, 0.94))
      if (n >= 3) {
        // au pignon est, les gabarits des membrures et les cordages
        a.dans(w / 2 - 0.09, 0, 0, OUEST, () => {
          outil(m, R, 'gabarit', -0.62, 1.75, 0, 1)
          echeveau(m, R, 0.74, 1.66, 0, 0.56)
          echeveau(m, R, 0.92, 1.68, 0, 0.5)
        })
        a.dans(-w / 2 + 0.09, 0, 0, EST, () => {
          outil(m, R, 'gabarit', -0.7, 1.95, 0, 1)
          outil(m, R, 'gabarit', -0.88, 1.9, 0, 0.9)
          echeveau(m, R, 0.86, 1.6, 0, 0.6)
        })
      }
      // à la cheville du poteau : le manteau du menuisier
      tunique(a, w / 2 - 0.35, 1.75, d / 2 - 0.05, P.sable, 0.85)
      a.amphore(w / 2 - 0.3, -1, 0.8, 0.22)
      // la planche qu'on a laissée contre la sablière, et le balai
      madrier(m, [w / 2 - 0.62, 0.2, -1.1], [w / 2 - 0.5, 2.1, -1.36], 0.22, 0.035, FRAIS, { ch: 0.006 })
      fil(m, [[-w / 2 + 0.35, 0.45, 0.9, 0.015], [-w / 2 + 0.18, 1.55, 0.86, 0.014]], MAT.BOIS, C.boisClair, 5)
      for (let i = 0; i < 9; i++) fil(m, [[-w / 2 + 0.34, 0.5, 0.9, 0.012], [-w / 2 + 0.38 + cos(i * 0.7) * 0.07, 0.22, 0.9 + sin(i * 0.7) * 0.07, 0.004]], MAT.CHAUME, nuancer(C.chaume, 0.7 + R() * 0.3), 3)
    })
    bribes(m, R, 0.9, g, -0.9, 1.1, 60, [0.08, 0.03], SCIURE, { ez: 0.5 })
  }
  if (n >= 2 && n < 4) a.dans(6, g(6, 2), 1.9, 0, () => a.grumes(0, 0, n, 2.8, -0.2))
  if (n >= 2) sechoir(a, n === 4 ? -5.2 : 4.6, n === 4 ? -4 : -1.9, 2.2, n === 4 ? 0.35 : -0.3)
  if (n >= 3) sechoir(a, -4.4, -2.7, 2, 0.5)
  if (n >= 2) equarrissage(a, R, n === 2 ? 0.2 : 0.9, n === 3 ? 6.9 : 4.55, 2.7, n === 2 ? 0.1 : -0.12)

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
      for (const t of [0.6, 2.2, 4.8]) {
        m.poutre([cos(t) * 1.05, -0.2, sin(t) * 1.05], [0, 1.9, 0], 0.07, MAT.BOIS, C.boisSombre, 7)
        cheville(m, [cos(t) * 0.5, 0.92, sin(t) * 0.5], norm([cos(t), 0.5, sin(t)]), 0.02, 0.09)
      }
      // tout est lié : la corde se resserre sous la charge, un clou s'arracherait
      brelage(m, [0, 1.84, 0], [0, 1, 0], 0.19, 7, 0.036)
      brelage(m, [0, H - 0.22, 0], [0, 1, 0], 0.17, 6, 0.036)
      brelage(m, [0, H - 1.66, 0], [0, 1, 0], 0.155, 5, 0.036)
      brelage(m, [B * 0.6, H + 0.0, 0], [1, 0.2, 0], 0.13, 5, 0.034)
      m.poutre([B, H + 0.1, -0.06], [B, H + 0.1, 0.06], 0.16, MAT.BOIS, C.boisSombre, 14)
      for (const s of [-1, 1]) cheville(m, [B, H + 0.1, s * 0.06], [0, 0, s], 0.04, 0.03, C.bronze, MAT.BRONZE)
      m.poutre([B - 0.05, H + 0.24, 0], [0.02, H - 0.1, 0.1], 0.015, MAT.CHAUME, C.creme, 4)
      m.poutre([0.02, H - 0.1, 0.13], [0, 0.9, 0.6], 0.015, MAT.CHAUME, C.creme, 4)
      // les joues du treuil
      for (const s of [-1, 1]) {
        madrier(m, [s * 0.75, -0.1, 0.62], [s * 0.7, 0.9, 0.62], 0.1, 0.12, C.boisSombre)
        m.poutre([s * 0.74, 0.02, 0.2], [s * 0.71, 0.6, 0.58], 0.035, MAT.BOIS, C.bois, 5)
      }
      glene(m, R, -0.85, 0, 0.1, 0.24)
      treuil(a, [0, 0.8, 0.62], [B, H + 0.1, 0], 'm-bille', n === 4 ? 2.75 : 1.25, H - 0.5, [0, 0, 1.22, NORD], 4)
    })
  }
  if (n === 3) a.dans(0, g(1, 5), 0, 0, () => a.charrette(0.3, 5.1, 1.45))
  if (n >= 4) {
    carene(a, R, 5.9, 1.6, 4.6)
    // le banc du charpentier de marine : son panier de chevilles, son maillet, les clés de mortaise
    a.dans(3.95, g(3.95, 2.9), 2.9, 0.35, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) m.poutre([s * 0.46, 0, q * 0.17], [s * 0.4, 0.4, q * 0.08], 0.028, MAT.BOIS, C.boisSombre, 5)
      madrier(m, [-0.6, 0.43, 0], [0.6, 0.43, 0], 0.3, 0.06, C.boisClair)
      tourner(m, -0.34, 0.46, 0, [[0.09, 0], [0.13, 0.07], [0.135, 0.13], [0.11, 0.12], [0, 0.09]], 10, MAT.CHAUME, (_, h) => (h > 0.1 ? C.boisSombre : nuancer(C.chaume, 0.8)))
      for (let i = 0; i < 12; i++) fil(m, [[-0.34 + (R() - 0.5) * 0.14, 0.54, (R() - 0.5) * 0.14, 0.011], [-0.34 + (R() - 0.5) * 0.22, 0.63 + R() * 0.03, (R() - 0.5) * 0.2, 0.009]], MAT.UNI, nuancer(FRAIS, 0.85 + R() * 0.3), 4)
      for (let i = 0; i < 5; i++) madrier(m, [0.02 + i * 0.05, 0.475, -0.07 + (i % 2) * 0.03], [0.05 + i * 0.05, 0.475, 0.06 + (i % 2) * 0.03], 0.04, 0.014, FRAIS, { ch: 0.003 })
      m.dans(0.42, 0.46, 0, 0.7, () => {
        fil(m, [[-0.16, 0.04, 0, 0.013], [0.08, 0.05, 0, 0.014]], MAT.BOIS, C.boisClair, 5)
        fil(m, [[0.1, 0.055, -0.08, 0.052], [0.1, 0.055, 0.08, 0.052]], MAT.BOIS, C.bois, 8, { bouts: true })
      })
    })
    // l'herminette, le chaudron de poix
    a.dans(3.5, g(3.5, 4.6), 4.6, 0.3, () => {
      a.feuDeCamp(0, 0, 0.55)
      bribes(m, R, 0, 0.0, 0, 0.62, 50, [0.05, 0.04], [...CENDRE, ...CHARBON])
      tourner(m, 0, 0.32, 0, [[0.08, 0], [0.22, 0.08], [0.24, 0.24], [0.2, 0.32], [0.23, 0.35], [0.2, 0.34], [0.19, 0.27]], 16, MAT.BRONZE, (b, y) => meler([98, 74, 52], [22, 19, 20], doux(0.35, 0.75, flou(b * 3, 1, 2) * 0.5 + 0.5) * doux(0.02, 0.3, y)), { fin: 2 })
      m.tour(0, 0.57, 0, [[0.2, 0], [0, 0.012]], 14, MAT.BRONZE, [20, 18, 19])
      m.poutre([0.05, 0.5, 0], [0.3, 0.95, 0.1], 0.016, MAT.BOIS, C.bois, 5)
      // la poix a coulé ; le pinceau de filasse sèche en travers du seau
      for (const b of [0.6, 2.4, 4.1]) fil(m, [[sin(b) * 0.222, 0.665, cos(b) * 0.222, 0.016], [sin(b) * 0.24, 0.54, cos(b) * 0.24, 0.012], [sin(b) * 0.232, 0.46, cos(b) * 0.232, 0.017]], MAT.BRONZE, [24, 20, 20], 5)
      seau(a, 0.62, 0.34)
      fil(m, [[0.42, 0.26, 0.38, 0.012], [0.74, 0.27, 0.32, 0.012], [0.86, 0.25, 0.3, 0.03]], MAT.CHAUME, (k) => (k > 1 ? [30, 25, 24] : C.boisClair), 5)
    })
    // la meule à aiguiser, et qui l'use
    a.dans(-1.2, g(-1.2, 4.7), 4.7, 0.4, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) madrier(m, [s * 0.17, 0, q * 0.36], [s * 0.17, 0.6, q * 0.02], 0.055, 0.07, C.bois)
      for (const s of [-1, 1]) madrier(m, [s * 0.17, 0.14, -0.32], [s * 0.17, 0.14, 0.32], 0.045, 0.07, C.boisSombre)
      m.boite(0, 0.02, 0, 0.3, 0.16, 0.62, MAT.BOIS, C.boisSombre)
      m.quad([-0.12, 0.185, 0.28], [0.12, 0.185, 0.28], [0.12, 0.185, -0.28], [-0.12, 0.185, -0.28], MAT.BRONZE, [70, 84, 84])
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
      bille(m, R, [-0.7, 0.2, 0.5], [0.7, 0.2, 0.5], 0.17, 11)
      m.cylindre(0, 0, -0.15, 0.27, 0.36, 12, MAT.BOIS, C.bois)
      repas(a, 0, 0.36, -0.15)
      seau(a, 0.75, -0.1)
      a.panier(-0.7, -0.1, 1, [150, 60, 44])
    })
  }
  if (n >= 2) linge(a, -6.9, -2.6, -6.6, -0.4, 1.4 + g(-6.8, -1.5), [P.sable, P.rouge, C.creme].slice(0, n - 1))
  for (let i = 0; i < 3 + n; i++) {
    const [x, z] = [-4 + m.rnd() * 7, 0.5 + m.rnd() * 4]
    bribes(m, R, x, g, z, 0.9, 26, [0.09, 0.045], SCIURE, { haut: 0.02 })
  }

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

const TAU = 2 * PI
const GRADIN = 1.15 // hauteur d'un gradin
const RECUL = 1.55 // profondeur d'un gradin
const BAIE = 1.4 // on extrait par baies : chacune a son avancement
const AVANCE = [0, 0.4, 0.12, 0.55, 0.28, 0.06, 0.48, 0.2, 0.36, 0, 0.5]

/** la pierre fraîche, tout juste cassée : elle est plus blanche que la paroi */
const BLANCHE: Teinte[] = [[244, 234, 206], [232, 218, 186], [250, 242, 218], [222, 206, 172]]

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
  const c: V3 = m.rnd() < 0.5 ? [140, 148, 112] : [104, 126, 66]
  // une touffe du maquis : une boule de vrais rameaux, assise dans la pente
  houppier(m, [x, y + r * 0.42, z], [r * 0.8, r * 0.62, r * 0.8], 26, r * 0.42, c, { bouquets: 5, large: 0.6, long: 1.2, monte: 0.2 })
}
/** les places où l'on pioche, au pied du front : rien n'y déborde */
const PIOCHES = [-3.5, -2.1, 0.7, 3.5, 4.9]
/** le délit : le lit tendre qui sépare deux bancs. Il court d'un bout à l'autre du front, et c'est par lui qu'on décolle la pierre */
const DELIT = (e: number, x: number) => 0.52 + 0.08 * sin(e * 2.3 + 1) + 0.03 * sin(x * 0.8 + e)
/**
 * La roche débitée. Deux bancs par gradin, un lit tendre entre les deux ; chaque pierre
 * que l'on n'a pas encore prise a sa saillie, ses arêtes, ses coups de pic, et là où on
 * l'a levée il reste une marche. De loin on lit des assises, plus une pâte.
 */
function bancs(a: Atelier, gradins: number, butte: (x: number, z: number) => number): void {
  const { m } = a
  const R = alea(6700 + gradins)
  const CIEL: Teinte = [236, 222, 190]
  const VIEUX: Teinte = [198, 182, 150]
  const ROUX: Teinte = [198, 158, 108]
  const bord = (b: number) => -8.4 + b * BAIE
  // deux tailles vidées : de tout le banc du haut il ne reste que la marche
  const VIDES = [[-5.6, 0.95], [1.9, 1.15]]
  const encoches = (b: number, e: number) => b > 0 && b < 11 && (b * 2 + e) % 5 <= 1 // une ligne de coins court ici : la face reste à nu
  const pres = (x: number, k: number) => PIOCHES.some((p) => Math.abs(p - x) < k)
  for (let e = 0; e < gradins; e++)
    for (let l = 0; l < 2; l++) {
      // on débite au hasard des besoins : une borne, un linteau, un tambour ; rien n'est au même pas que son voisin
      for (let x = -7.8; x < 7.8; ) {
        const b0 = baie(x + 0.02)
        let fin = x + 0.5 + R() * R() * 1.15
        const calee = l === 1 && encoches(b0, e) && x > bord(b0) + 0.04 && x < bord(b0) + 0.3
        if (calee) fin = bord(b0 + 1) - 0.06
        else if (l === 1 && encoches(b0, e) && x < bord(b0) + 0.05) fin = bord(b0) + 0.06
        else if (l === 1 && encoches(b0 + 1, e) && fin > bord(b0 + 1) - 0.25) fin = bord(b0 + 1) + 0.06
        // là où l'on pioche, la paroi garde l'aplomb de sa baie
        else if (!e && (pres(x, 1.3) || pres(fin, 1.3)) && fin > bord(b0 + 1)) fin = bord(b0 + 1)
        fin = Math.max(fin, x + 0.12)
        const [u0, u1] = [x + 0.012, fin - 0.012]
        x = fin
        if (u1 - u0 < 0.12) continue
        const cales = calee
        const xm = (u0 + u1) / 2
        const serre = !e && (pres(u0, 1.0) || pres(u1, 1.0) || pres(xm, 1.0))
        const libre = !serre
        const zp = serre || cales ? paroi(e, xm) : Math.max(paroi(e, u0), paroi(e, xm), paroi(e, u1))
        const fraiche = R() < 0.3
        {
          const d = DELIT(e, xm)
          const [y0, y1] = l ? [e * GRADIN + d + 0.075, (e + 1) * GRADIN + 0.012 - R() * 0.02 - (libre && R() < 0.3 ? 0.1 + R() * 0.16 : 0)] : [e * GRADIN - (e ? 0 : 0.35), e * GRADIN + d]
          // hors de la butte, il n'y a pas de pierre à tailler
          if (Math.min(butte(u0, zp - 0.2), butte(u1, zp - 0.2)) < y1 + 0.03) continue
          const levee = !cales && libre && (R() < 0.12 || (l === 1 && VIDES.some(([p, q]) => Math.abs(xm - p) < q - e * 0.25)))
          const s = cales ? 0.045 : levee ? -0.16 : serre ? 0.005 + R() * 0.02 : 0.05 + R() * (l ? 0.26 : 0.36)
          // une pierre levée laisse voir le fond de la baie ; ce qui la portait devient une marche
          const z = levee ? Math.min(paroi(e, u0), paroi(e, u1), paroi(e, xm)) + 0.03 : zp + s
          const g = R() * 50
          const i = Math.floor(g)
          const t = nuancer(levee || (fraiche && R() < 0.7) ? meler(CIEL, [246, 236, 210], 0.6) : meler(CIEL, VIEUX, R() * 0.75), 0.93 + R() * 0.12)
          const [w, h] = [u1 - u0, y1 - y0]
          const bas = (y: number) => doux(0.5, 0, y - e * GRADIN)
          const relief = (u: number, v: number) => {
            const bord = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h)
            const casse = doux(0.35, 0.65, flou(u * 7 + g, v * 6, g)) // un coin a sauté sous la masse
            return -0.045 * doux(0.05, 0, bord) - 0.07 * casse * doux(0.2, 0, bord) + (cales ? 0.006 : 0.024) * (flou(u * w * 3.2, v * h * 3.4, g) - (serre ? 1 : 0))
          }
          const teinte = (u: number, v: number): Teinte => {
            const x = u0 + u * w
            const y = y0 + v * h
            // la pluie descend en filets depuis chaque arête, la terre rousse remonte du délit
            const filet = doux(0.3, 0.85, flou(x * 5.3, y * 0.5, 4) * 0.5 + 0.5) * v
            return meler(meler(meler(t, ROUX, 0.35 * bas(y) + 0.3 * doux(0.12, 0, l ? y - y0 : y1 - y)), [122, 108, 84], filet * (fraiche ? 0.1 : 0.26)), [250, 242, 220], 0.4 * doux(0.07, 0.0, Math.min(u * w, (1 - u) * w, (1 - v) * h)))
          }
          const [nx, ny] = [Math.max(3, Math.round(w / 0.13)), Math.max(3, Math.round(h / 0.15))]
          nappe(m, [[u0, y0, z], [u1, y0, z], [u1, y1, z], [u0, y1, z]], nx, ny, MAT.ROCHE, teinte, { relief, u0, v0: y0 })
          // le dessus et les joues : c'est par eux que la pierre a une épaisseur
          const p = 0.5
          m.quad([u0, y1, z - 0.04], [u1, y1, z - 0.04], [u1, y1 + 0.004, z - p], [u0, y1 + 0.004, z - p], MAT.ROCHE, nuancer(meler(t, [250, 240, 214], 0.35), 1.02), u0, 0)
          m.quad([u1, y0, z - 0.04], [u1, y0, z - p], [u1, y1, z - p], [u1, y1, z - 0.04], MAT.ROCHE, nuancer(t, 0.86), z, y0)
          m.quad([u0, y0, z - p], [u0, y0, z - 0.04], [u0, y1, z - 0.04], [u0, y1, z - p], MAT.ROCHE, nuancer(t, 0.86), z, y0)
          if (l) m.quad([u0, y0, z - p], [u1, y0, z - p], [u1, y0, z - 0.03], [u0, y0, z - 0.03], MAT.ROCHE, nuancer(ROUX, 0.7), u0, 0)
          // les passes du pic : des sillons obliques et parallèles, serrés comme un chevron
          if (!cales && R() < 0.72) {
            const sens = (i + e + l) % 2 ? 1 : -1
            const passes = Math.max(1, Math.round(h / 0.27))
            for (let q = 0; q < passes; q++) for (let x = u0 + 0.06; x < u1 - 0.07; x += 0.075 + R() * 0.03) {
              const [v0, v1] = [y0 + (q + 0.1) * (h / passes), y0 + (q + 0.84 + R() * 0.12) * (h / passes)]
              if (v0 < e * GRADIN - 0.02) continue
              const x1 = Math.max(u0 + 0.03, Math.min(u1 - 0.03, x + sens * 0.1))
              const en = (x: number, y: number, k: number): V3 => [x, y, z + relief((x - u0) / w, (y - y0) / h) + k]
              m.quad(en(x, v0, 0.004), en(x + 0.026, v0, 0.008), en(x1 + 0.02, v1, 0.008), en(x1, v1, 0.004), MAT.ROCHE, nuancer(q % 2 ? [150, 130, 98] : [168, 148, 112], 0.9 + R() * 0.2))
            }
          }
          // sur une marche, l'éclat et la poudre restent là où ils tombent
          if (levee || R() < 0.25) for (let k = 0; k < 3; k++) eclat(m, R, u0 + R() * w, y1 + 0.02, z - 0.06 - R() * 0.1, 0.03 + R() * 0.05, MAT.ROCHE, BLANCHE[k], 0.05, 0.6)
        }
      }
    }
  for (let e = 0; e < gradins; e++)
    for (let b = 1; b < 11; b++) {
      const x0 = bord(b)
      const zp = paroi(e, x0 + BAIE / 2)
      // le délit lui-même, en creux, roux, où s'accroche un peu d'herbe
      if (butte(x0, zp) > e * GRADIN + 0.7 && butte(x0 + BAIE, zp) > e * GRADIN + 0.7) {
        const [ya, yb] = [e * GRADIN + DELIT(e, x0), e * GRADIN + DELIT(e, x0 + BAIE)]
        m.quad([x0, ya - 0.04, zp + 0.035], [x0 + BAIE, yb - 0.04, zp + 0.035], [x0 + BAIE, yb + 0.11, zp + 0.02], [x0, ya + 0.11, zp + 0.02], MAT.ROCHE, [150, 112, 72])
        for (let i = 0; i < 9; i++) {
          const x = x0 + R() * BAIE
          if (pres(x, 1.2) && !e) continue
          const y = e * GRADIN + DELIT(e, x) + 0.02
          const [q, k] = [R() * 6.28, 0.08 + R() * 0.12]
          m.quad([x - 0.012, y, zp + 0.05], [x + 0.012, y, zp + 0.05], [x + sin(q) * 0.05, y + k * 0.5, zp + 0.07 + k], [x + sin(q) * 0.05 - 0.004, y + k * 0.5, zp + 0.07 + k], MAT.UNI, nuancer(i % 3 ? [138, 140, 74] : [184, 162, 98], 0.8 + R() * 0.4))
        }
      }
    }
  // les fractures : elles traversent les bancs sans les regarder, et la terre y descend
  for (const [x, pente] of [[-4.2, 0.12], [-1.3, -0.16], [5.3, -0.14]]) {
    let u = x
    for (let e = 0; e < gradins; e++) for (let k = 0; k < 5; k++) {
      const [y0, y1] = [(e + k / 5) * GRADIN, (e + (k + 1) / 5) * GRADIN]
      const v = u + pente * 0.4 + (R() - 0.5) * 0.14
      const z = paroi(e, x) + 0.16
      const l = 0.008 + 0.012 * R()
      if (butte(u, z) > y1 + 0.1) m.quad([u - l, y0, z], [u + l, y0, z], [v + l, y1, z], [v - l, y1, z], MAT.UNI, [92, 74, 54])
      u = v
    }
  }
  // sur les marches, les pierres levées qui attendent le traîneau
  for (const [e, x, dz, k] of [[0, -5.3, -0.62, 0.56], [0, 1.45, -0.7, 0.62], [0, 2.35, -0.55, 0.46], [1, -2.6, -0.6, 0.5], [1, 1.7, -0.66, 0.55]]) {
    if (e >= gradins - 1 || butte(x, paroi(e, x) + dz) < (e + 1) * GRADIN + 0.1) continue
    a.dans(x, (e + 1) * GRADIN - 0.01, paroi(e, x) + dz, (R() - 0.5) * 0.7, () => {
      m.boite(0, 0, 0, k * 1.35, k * 0.82, k, MAT.ROCHE, meler(CIEL, [246, 236, 210], 0.6 * R()))
      for (let i = 0; i < 6; i++) eclat(m, R, (R() - 0.5) * 1.3, 0.02, k * 0.6 + R() * 0.2, 0.04 + R() * 0.07, MAT.ROCHE, BLANCHE[i % 4], 0.07, 0.6)
    })
  }
  // au-dessus de la taille, la découverte : des dalles qui affleurent dans la terre rousse
  const zh = (x: number) => paroi(gradins - 1, x) - 0.08
  for (let i = 0; i < 46; i++) {
    const x = -5.6 + R() * 11.2
    const z = zh(x) - 0.15 - R() * R() * 2.4
    if (butte(x, z) < gradins * GRADIN + 0.05) continue
    const [z0, pas] = [zh(x), (-13.2 - zh(x)) / 8]
    const u = (z - z0) / pas
    const y = u < 1 ? gradins * GRADIN + (Math.max(gradins * GRADIN, butte(x, z0 + pas)) - gradins * GRADIN) * u : butte(x, z)
    const k = 0.2 + R() * 0.42
    a.dans(x, y - 0.06, z, R() * 3, () => eclat(m, R, 0, 0, 0, k, MAT.ROCHE, nuancer(meler(CIEL, VIEUX, R()), 0.9 + R() * 0.15), k * 0.42, 0.86))
  }
}
/** le bloc à demi tiré : décollé de son lit, il attend sur ses rouleaux que les pinces le fassent venir */
function blocTire(a: Atelier, R: Alea, x: number): void {
  const { m } = a
  const z = paroi(0, x) + 0.42
  a.dans(x, sol(a, x, z), z, 0.05, () => {
    for (const s of [-0.18, 0.16, 0.42]) m.poutre([-0.62, 0.075, s], [0.62, 0.07, s + 0.03], 0.072, MAT.BOIS, nuancer(C.boisClair, 0.8 + R() * 0.3), 9)
    bloc(a, 0, 0.145, 0, 0.98, 0.5, 0.86)
    for (const s of [-1, 1]) {
      fil(m, [[s * 0.66, 0.02, 0.62, 0.022], [s * 0.54, 0.5, 0.1, 0.021], [s * 0.5, 0.84, -0.22, 0.019]], MAT.BRONZE, NOIR_METAL, 6)
      eclat(m, R, s * 0.68, 0.05, 0.42, 0.12, MAT.ROCHE, C.pierreClaire, 0.1, 0.8)
    }
    fil(m, [[-0.3, 0.66, 0.36, 0.02], [-0.32, 0.67, -0.2, 0.02]], MAT.CHAUME, CORDE, 5)
  })
}
/** la forme de la butte : sa hauteur nue, le haut du front, et où se pose ce qui y pousse (rien là où la taille est passée) */
function relief(gradins: number): { butte: (x: number, z: number) => number; zh: (x: number) => number; assise: (x: number, z: number) => number | null } {
  const H = gradins * GRADIN + 0.7
  const butte = (x: number, z: number) => {
    const d = Math.hypot(x / 9.5, (z + 6.2) / 6.9)
    const u = Math.max(0, Math.min(1, (1 - d) / 0.5))
    return u * u * (3 - 2 * u) * (H + sin(x * 0.9 + z * 0.4) * 0.35 + sin(z * 1.3 - x * 0.5) * 0.25) - 0.25 * (1 - u)
  }
  const zh = (x: number) => paroi(gradins - 1, x) - 0.08
  const taille = (x: number, z: number) => {
    let e = 0
    while (e < gradins && z < paroi(e, x) + 0.25) e++
    return e === gradins ? 99 : e * GRADIN
  }
  const assise = (x: number, z: number): number | null => {
    const b = butte(x, z)
    if (b < 0.25 || b > taille(x, z) + (z < zh(x) - 0.3 ? 0 : -0.25)) return null
    // au ras du front, la roche monte moins vite que la butte : ce qui pousse descend s'y poser
    const [z0, pas] = [zh(x), (-13.2 - zh(x)) / 8]
    const u = (z - z0) / pas
    const arete = Math.min(gradins * GRADIN, butte(x, z0))
    return (u >= 0 && u < 1 ? Math.min(b, arete + (butte(x, z0 + pas) - arete) * u) : u < 0 && b > arete ? arete : b) - 0.05
  }
  return { butte, zh, assise }
}

let butteHerbue: { n: number; l: Float32Array } | null = null
/** l'herbe du dos de la butte : les mêmes touffes que la plaine, au même format que `semer` ; tant que la carrière ne change pas, la même herbe */
export function herbeDeButte(n: number): Float32Array {
  if (butteHerbue?.n === n) return butteHerbue.l
  const R = alea(6900 + n)
  const { assise } = relief(n + 1)
  const { x: lx, z: lz, lacet } = LIEUX.carriere
  const [c, s, y0] = [cos(lacet), sin(lacet), hauteur(lx, lz)]
  const l: number[] = []
  for (let i = 0; i < 9000; i++) {
    const [u, v] = [(R() - 0.5) * 18.4, -13.2 + R() * 12.6]
    const y = assise(u, v)
    if (y !== null && y > 0.4) l.push(lx + u * c + v * s, y0 + y, lz - u * s + v * c, R() * TAU, 1, 1, 1, 1.1 + R() * 0.9, R() * TAU, 0, 0, 0)
  }
  butteHerbue = { n, l: new Float32Array(l) }
  return butteHerbue.l
}

/** la butte naturelle, et la taille en gradins qu'on y a ouverte : une seule nappe */
function frontDeTaille(a: Atelier, gradins: number): void {
  const { m } = a
  const { butte, zh, assise } = relief(gradins)
  const xs: number[] = [-9.7, -9]
  for (let b = 0; b < 12; b++) for (const u of [0.015, 0.36, 0.7, 1.04, 1.385]) xs.push(-8.4 + b * BAIE + u)
  xs.push(9, 9.7)
  interface Rang { z: (x: number) => number; y: number; mur: boolean }
  const rangs: Rang[] = []
  for (let e = 0; e < gradins; e++) {
    for (let k = 0; k <= 4; k++) rangs.push({ z: (x) => paroi(e, x) - k * 0.02, y: e * GRADIN + (e || k ? (k / 4) * GRADIN : -0.4), mur: true })
    if (e < gradins - 1) for (const u of [0.35, 0.7]) rangs.push({ z: (x) => (paroi(e, x) - 0.08) * (1 - u) + paroi(e + 1, x) * u, y: (e + 1) * GRADIN, mur: false })
  }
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
        // au-dessus du front, la roche n'est plus que cailloutis et terre rousse
        const haut = Math.min(1, Math.max(0, j - gradins * 7 + 3) / 3)
        const t: Teinte = rangs[j].mur && rangs[j + 1].mur ? [232 * v, 216 * v, 182 * v] : meler([222 * v, 202 * v, 160 * v], nuancer([176, 146, 102], 1 + grain(i, j) * 0.16), haut)
        const n = norm(cross(sub(q[2].p, q[0].p), sub(q[3].p, q[1].p)))
        eventail(roche, (p) => m.sommet(p, n, t, p[0], p[1], MAT.ROCHE))
      }
      // la pente intacte est du même sol que la plaine : elle s'y fond
      const terre = garder(q, -1)
      if (terre.length > 2) eventail(terre, (p) => m.sommet(p, pente(p), verdure(p), p[0], p[2], MAT.SOL))
    }
  // ce qui pousse et ce qui affleure, partout où la taille n'est pas passée
  const rocher = (x: number, y: number, z: number, r: number) => a.dans(x, y, z, m.rnd() * 3, () => m.sphere(0, r * 0.1, 0, r, MAT.ROCHE, nuancer([214, 198, 164], 0.8 + m.rnd() * 0.3), 6, r * 0.62))
  for (let i = 0; i < 150; i++) {
    const [x, z] = [(m.rnd() - 0.5) * 18, -13 + m.rnd() * 12.5]
    const y = assise(x, z)
    if (y === null) continue
    if (i % 5 === 0) buisson(a, x, y, z, 0.28 + m.rnd() * 0.35)
    else if (i % 2 === 0) rocher(x, y, z, 0.1 + m.rnd() * 0.28)
  }
  // des blocs détachés masquent la couture entre la roche et la terre
  for (let e = 0; e < gradins; e++)
    for (const s of [-1, 1])
      for (let u = 3; u < 9.2; u += 0.08) {
        const d = butte(s * u, paroi(e, s * u)) - e * GRADIN
        if (d < 0.1 || d > GRADIN * 0.95) continue
        if (m.rnd() < 0.5) rocher(s * u + (m.rnd() - 0.5) * 0.2, e * GRADIN + d * m.rnd(), paroi(e, s * u) + 0.02 + (e ? 0 : m.rnd() * 0.5), 0.1 + m.rnd() * (e ? 0.22 : 0.34))
      }
  // ce que les coins laissent : une ligne d'emboîtures, et l'olivier sec qu'on y mouille pour qu'il gonfle
  const R = alea(6300 + gradins)
  for (let e = 0; e < gradins; e++)
    for (let b = 1; b < 11; b++) {
      const x = -8.4 + (b + 0.5) * BAIE
      if ((b * 2 + e) % 5 > 1 || butte(x, paroi(e, x)) < (e + 1) * GRADIN + 0.1) continue
      const y = e * GRADIN + 0.62
      const z = paroi(e, x)
      for (let i = -2; i <= 2; i++) {
        const u = x + i * 0.22
        const f = z + 0.05
        m.quad([u - 0.055, y - 0.045, f], [u + 0.055, y - 0.045, f], [u + 0.045, y + 0.045, f], [u - 0.045, y + 0.045, f], MAT.UNI, [58, 47, 36])
        // la lèvre d'en bas, que le coup de ciseau a blanchie
        m.quad([u - 0.07, y - 0.09, f - 0.02], [u + 0.07, y - 0.09, f - 0.02], [u + 0.055, y - 0.045, f + 0.018], [u - 0.055, y - 0.045, f + 0.018], MAT.ROCHE, [248, 236, 206])
        if (R() < 0.78) madrier(m, [u, y, f - 0.06], [u + (R() - 0.5) * 0.02, y + 0.012, f + 0.07 + R() * 0.07], 0.07, 0.055, nuancer(R() < 0.3 ? C.boisSombre : [156, 118, 76], 0.85 + R() * 0.3), { ch: 0.008 })
      }
      // la fente court déjà d'un coin à l'autre
      for (let i = -3; i < 3; i++) {
        const [u, v, w] = [x + i * 0.22, y + flou(i * 2, b, e) * 0.035, y + flou((i + 1) * 2, b, e) * 0.035]
        m.quad([u, v - 0.008, z + 0.052], [u + 0.22, w - 0.008, z + 0.052], [u + 0.22, w + 0.008, z + 0.052], [u, v + 0.008, z + 0.052], MAT.UNI, [96, 80, 60])
      }
    }
  bancs(a, gradins, butte)
}

/** un bloc équarri : la bande dressée au ciseau sur le pourtour, le cœur encore bossu, et les tenons par où la corde l'a pris */
function bloc(a: Atelier, x: number, y: number, z: number, w: number, h: number, d: number, l = 0, soin = true): void {
  const { m } = a
  const v = 0.95 + m.rnd() * 0.1
  const g = x * 7.3 + z * 3.1 + y
  const t = nuancer(C.pierreClaire, v)
  a.dans(x, y, z, l, () => {
    m.boite(0, 0, 0, w, h, d, MAT.MARBRE, t)
    if (!soin || h < 0.32) return
    for (let i = 0; i < 4; i++) {
      const [L, p] = i % 2 ? [d, w] : [w, d]
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        const e = 0.05
        nappe(m, [[-L / 2 + e, e, p / 2 + 0.002], [L / 2 - e, e, p / 2 + 0.002], [L / 2 - e, h - e, p / 2 + 0.002], [-L / 2 + e, h - e, p / 2 + 0.002]], 5, 3, MAT.MARBRE, (u, q) => nuancer(t, 0.9 + flou(u * 6, q * 5, g + i) * 0.08), { relief: (u, q) => (u < 0.01 || u > 0.99 || q < 0.01 || q > 0.99 ? 0 : 0.022 + flou(u * 9, q * 8, g + i) * 0.014) })
        if (i % 2 === 0 && h > 0.4) madrier(m, [0.02, h * 0.55, p / 2 - 0.02], [0.02, h * 0.53, p / 2 + 0.085], 0.13, 0.12, nuancer(t, 1.02), { mat: MAT.MARBRE, ch: 0.025 })
      })
    }
  })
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
      return poser.call(m, socle ? [0, 0, 0] : p, n, t, u, v, MAT.MARBRE)
    }
    const H = (h * 0.98) / 0.65
    a.statue(0, 0, 0.02 - H * 0.22, H, false, true)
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

/** un tronçon de fût, couché le long de X : dégrossi au pic avec ses tenons de bardage, ou déjà cannelé */
function fut(a: Atelier, R: Alea, l: number, r: number, cannele: boolean): void {
  const { m } = a
  const t = P.marbre
  const M = MAT.MARBRE
  if (cannele) {
    const [N, base] = [20, m.n]
    for (const s of [-1, -0.92, 0.92, 1])
      for (let i = 0; i <= N; i++)
        for (let j = 0; j < 3; j++) {
          // les cannelures ne commencent qu'à deux doigts du bout : le lit de pose reste franc
          const b = ((i + j / 2) / N) * 2 * PI
          const q = (Math.abs(s) > 0.95 ? 1 : j === 1 ? 0.9 : 1) * r
          const n = b + (1 - j) * (Math.abs(s) > 0.95 ? 0 : 0.6)
          m.sommet([(s * l) / 2, sin(b) * q, cos(b) * q], [0, sin(n), cos(n)], nuancer(t, j === 1 ? 0.94 : 1.02), (s * l) / 2, b * r, M)
        }
    const L = (N + 1) * 3
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) {
      const p = base + k * L + i * 3 + j
      m.idx.push(p, p + L, p + L + 1, p, p + L + 1, p + 1)
    }
  } else {
    const g = R() * 9
    fil(m, Array.from({ length: 8 }, (_, k) => [-l / 2 + (k * l) / 7, 0, 0, r]), M, (k, s) => nuancer(t, 0.92 + flou(s * 1.9, k * 2.3, g) * 0.1), 18, { rug: (k, s) => (k % 7 ? flou(s * 2.2, k * 1.9, g) * 0.035 : 0) })
    // une bande déjà dressée fait le tour : elle donne le rayon à tout le reste
    for (const s of [-1, 1]) m.poutre([s * l * 0.44, 0, 0], [s * l * 0.5, 0, 0], r * 0.995, M, t, 18)
    for (const s of [-1, 1]) for (const b of [0.35, PI - 0.35]) madrier(m, [s * l * 0.22, sin(b) * r * 0.9, cos(b) * r * 0.9], [s * l * 0.22, sin(b) * r * 1.22, cos(b) * r * 1.22], 0.15, 0.15, nuancer(t, 0.98), { mat: M, ch: 0.03, haut: [1, 0, 0] })
  }
  for (const s of [-1, 1]) {
    bout(m, [(s * l) / 2 + s * 0.003, 0, 0], [s, 0, 0], r * 0.99, 18, nuancer(t, 1.02), nuancer(t, 0.94), M)
    // la mortaise du goujon, et les deux traits rouges qui la centrent
    const x = (s * l) / 2 + s * 0.006
    m.quad([x, -0.035, -0.035], [x, -0.035, 0.035], [x, 0.035, 0.035], [x, 0.035, -0.035], MAT.UNI, [74, 62, 50])
    for (const [u, v] of [[1, 0], [0, 1]]) m.quad([x, -u * r * 0.9 - v * 0.006, -v * r * 0.9 - u * 0.006], [x, u * r * 0.9 - v * 0.006, v * r * 0.9 - u * 0.006], [x, u * r * 0.9 + v * 0.006, v * r * 0.9 + u * 0.006], [x, -u * r * 0.9 + v * 0.006, -v * r * 0.9 + u * 0.006], MAT.UNI, [168, 70, 50])
  }
}

/** la jeune fille au péplos, à demi sortie de sa pierre : le visage et le buste sont nés, un bras et le bas du manteau dorment encore */
function kore(a: Atelier, R: Alea, y: number): void {
  const { m } = a
  const t = P.marbre
  const M = MAT.MARBRE
  // la gangue, derrière et à main gauche, coupée en marches par la gradine
  const brut = (x: number, y0: number, z: number, w: number, h: number, d: number) => {
    const g = R() * 9
    m.dans(x, y0, z, (R() - 0.5) * 0.06, () => {
      for (let i = 0; i < 4; i++) {
        const [L, p] = i % 2 ? [d, w] : [w, d]
        m.dans(0, 0, 0, (i * PI) / 2, () => nappe(m, [[-L / 2, 0, p / 2], [L / 2, 0, p / 2], [L / 2, h, p / 2], [-L / 2, h, p / 2]], 4, 6, M, (u, v) => nuancer(t, 0.88 + flou(u * 8, v * 11, g + i) * 0.1), { relief: (u, v) => flou(u * 8, v * 11, g + i) * 0.02 }))
      }
      m.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], M, t)
    })
  }
  brut(0, y, 0.25, 0.84, 0.3, 0.74)
  brut(-0.27, y + 0.29, 0.36, 0.36, 0.98, 0.5)
  brut(0.03, y + 0.29, 0.52, 0.5, 0.62, 0.22)
  m.dans(0, y + 0.3, 0.25, PI, () => {
    // elle regarde qui la taille : le nord, où il se tient
    drape(m, 0, 0, 0, [[0.165, 0, 0.13], [0.155, 0.05, 0.13], [0.142, 0.25, 0.1, 0.004, 0.008], [0.138, 0.42, 0.06, 0.008, 0.004], [0.11, 0.56, 0.03, 0.004]], 0.78, 11, M, t, 34)
    drape(m, 0, 0, 0, [[0.152, 0.4, 0.12], [0.142, 0.46, 0.1], [0.118, 0.57, 0.05], [0.118, 0.605, 0.04], [0.134, 0.69, 0.04], [0.14, 0.75, 0.02], [0.088, 0.82, 0], [0.043, 0.85, 0]], 0.72, 9, M, nuancer(t, 0.98), 30)
    tourner(m, 0, 0.575, 0, [[0.119, 0], [0.126, 0.012], [0.119, 0.024]], 16, M, nuancer(t, 0.9), { ez: 0.74 })
    m.poutre([0, 0.83, 0], [0, 0.9, 0.008], 0.037, M, t, 9, 0.032)
    m.sphere(0, 0.945, 0.014, 0.056, M, t, 13, 0.071)
    m.sphere(0, 0.913, 0.032, 0.037, M, t, 9, 0.034)
    m.poutre([0, 0.965, 0.066], [0, 0.934, 0.083], 0.007, M, t, 5, 0.011)
    for (const s of [-1, 1]) {
      m.sphere(s * 0.022, 0.957, 0.064, 0.0088, M, nuancer(t, 0.88), 6, 0.006)
      m.poutre([s * 0.009, 0.974, 0.069], [s * 0.038, 0.971, 0.056], 0.005, M, nuancer(t, 0.92), 4)
      // trois tresses perlées tombent sur l'épaule
      for (let k = 0; k < 3; k++) fil(m, Array.from({ length: 6 }, (_, i) => [s * (0.05 + k * 0.013 + i * 0.002), 0.95 - i * 0.042, 0.02 - k * 0.024 + i * 0.012, i % 2 ? 0.0125 : 0.009]), M, nuancer(t, 0.84 + k * 0.05), 5)
      m.sphere(s * 0.128, 0.785, 0, 0.036, M, t, 8)
    }
    m.poutre([-0.014, 0.917, 0.0685], [0.014, 0.917, 0.0685], 0.004, M, nuancer(t, 0.84), 4)
    // la chevelure ondée, et son diadème
    tourner(m, 0, 0.935, -0.004, [[0.066, -0.04], [0.071, 0.02], [0.064, 0.055], [0.038, 0.083], [0, 0.092]], 14, M, nuancer(t, 0.86), { relief: (b) => sin(b * 9) * 0.0022, ez: 1.02 })
    fil(m, Array.from({ length: 9 }, (_, i) => [sin(-1.3 + i * 0.325) * 0.07, 0.985 + cos(-1.3 + i * 0.325) * 0.006, cos(-1.3 + i * 0.325) * 0.066, 0.008]), M, t, 5)
    // l'avant-bras plié, la grenade offerte sur la paume
    m.poutre([-0.13, 0.78, 0], [-0.175, 0.63, 0.02], 0.036, M, t, 8, 0.029)
    m.poutre([-0.175, 0.63, 0.02], [-0.06, 0.665, 0.145], 0.028, M, t, 8, 0.02)
    m.sphere(-0.045, 0.672, 0.155, 0.023, M, t, 7)
    m.sphere(-0.04, 0.7, 0.165, 0.024, M, nuancer(t, 0.95), 8)
    m.poutre([0.13, 0.78, 0], [0.18, 0.6, 0.0], 0.036, M, t, 8, 0.03)
    m.poutre([0.18, 0.6, 0], [0.19, 0.44, 0.03], 0.03, M, nuancer(t, 0.98), 8, 0.026)
  }, 1.72)
  // les traits rouges du modèle, encore visibles sur le bloc
  for (const h of [0.55, 0.9]) m.quad([-0.46, y + h, 0.1], [-0.46, y + h, 0.62], [-0.46, y + h + 0.012, 0.62], [-0.46, y + h + 0.012, 0.1], MAT.UNI, [160, 66, 46])
}

/** une tête de jeune homme sur sa selle de sculpteur : l'ébauche d'un côté, le visage fini de l'autre */
function buste(m: Maillage, x: number, y: number, z: number, lac: number): void {
  const t = P.marbre
  const M = MAT.MARBRE
  m.dans(x, y, z, lac, () => {
    tourner(m, 0, 0, 0, [[0.11, 0], [0.12, 0.03], [0.075, 0.1], [0.05, 0.14], [0.05, 0.2]], 12, M, t, { ez: 0.8 })
    m.sphere(0, 0.29, 0.005, 0.095, M, t, 14, 0.122)
    m.sphere(0, 0.232, 0.035, 0.062, M, t, 10, 0.056)
    m.poutre([0, 0.325, 0.094], [0, 0.272, 0.122], 0.011, M, t, 6, 0.018)
    m.poutre([-0.023, 0.238, 0.094], [0.023, 0.238, 0.094], 0.0075, M, nuancer(t, 0.86), 5)
    for (const s of [-1, 1]) {
      m.sphere(s * 0.037, 0.311, 0.084, 0.0145, M, nuancer(t, 0.88), 7, 0.009)
      m.poutre([s * 0.014, 0.338, 0.093], [s * 0.064, 0.334, 0.072], 0.008, M, nuancer(t, 0.94), 5)
      m.sphere(s * 0.096, 0.29, 0.0, 0.02, M, nuancer(t, 0.92), 6, 0.032)
    }
    // les boucles, coquille après coquille
    for (let j = 0; j < 3; j++) for (let i = 0; i < 11 - j * 2; i++) {
      const b = (i / (10 - j * 2) - 0.5) * (4.4 - j * 0.3) + PI * (j > 1 ? 1 : 0) * 0
      eclat(m, () => 0.5, sin(b) * (0.1 - j * 0.018), 0.345 + j * 0.03, cos(b) * (0.09 - j * 0.018), 0.027, M, nuancer(t, 0.86 + (i % 2) * 0.07), 0.03, 0.5)
    }
  })
}

/** l'abri du camp : cinq peaux cousues bord à bord, tendues par des cordes, qui ventrent entre leurs perches */
function campDePeaux(a: Atelier, R: Alea): void {
  const { m } = a
  const H = [[-1.1, 0.9, 1.75], [1.1, 0.9, 1.66], [-1.2, -0.9, 0.9], [1.2, -0.9, 0.86]]
  for (const [x, z, h] of H) {
    fourche(m, R, x * 1.04, 0, z * 1.05, h, 0.052, z > 0 ? 0.3 : -0.2, [0, 0])
    // le hauban et son piquet
    const [px, pz] = [x * 1.75, z * 1.75]
    fil(m, [[x, h + 0.02, z, 0.011], [(x + px) / 2, h * 0.5 - 0.02, (z + pz) / 2, 0.011], [px, 0.06, pz, 0.011]], MAT.CHAUME, CORDE, 4)
    tors(m, R, [px * 1.03, -0.08, pz * 1.03], [px * 0.98, 0.2, pz * 0.98], 0.022, { seg: 5 })
  }
  const PEAUX: [number, number, Teinte][] = [[0.18, 0.25, [168, 126, 86]], [0.5, 0.2, [132, 98, 68]], [0.82, 0.3, [186, 148, 106]], [0.22, 0.75, [142, 106, 74]], [0.55, 0.68, [198, 168, 126]], [0.86, 0.78, [128, 92, 62]]]
  const P = (u: number, v: number): V3 => {
    // entre deux attaches, le bord rentre ; au milieu, la peau pend
    const [ku, kv] = [sin(u * PI), sin(v * PI)]
    return [(-1.3 + u * 2.6) * (1 - 0.07 * kv), 0.9 + v * 0.84 - 0.17 * ku - 0.05 * kv + 0.012 * sin(u * 26 + v * 9), (-1.12 + v * 2.2) * (1 - 0.1 * ku) + 0.05]
  }
  const teinte = (u: number, v: number): Teinte => {
    let [d0, d1, c]: [number, number, Teinte] = [9, 9, PEAUX[0][2]]
    for (const [x, y, t] of PEAUX) {
      const d = Math.hypot((u - x) * 1.1, v - y) + 0.03 * flou(u * 9, v * 9, x * 9)
      if (d < d0) [d1, d0, c] = [d0, d, t]
      else if (d < d1) d1 = d
    }
    return meler(nuancer(c, 0.94 + 0.14 * flou(u * 8, v * 7, 3)), [70, 48, 34], 0.75 * doux(0.05, 0.012, d1 - d0))
  }
  surface(m, 20, 16, (u, v) => P(u, 1 - v), MAT.TISSU, (u, v) => teinte(u, 1 - v), { envers: true, du: 2.6, dv: 2.3 })
  // des pattes, des franges : une peau n'a pas de bord droit
  for (let i = 0; i < 15; i++) {
    const u = (i + 0.2 + R() * 0.6) / 15
    const [p, q] = [P(u - 0.03, 1), P(u + 0.03, 1)]
    m.panneau([[p[0], p[1] - 0.09 - R() * 0.12, p[2] + 0.04], [q[0] - 0.02, q[1] - 0.09 - R() * 0.12, q[2] + 0.04], q, p], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [0, 0.3, 1], MAT.TISSU, nuancer(teinte(u, 1), 0.85))
  }
}

export const carriere: Batir = (a, n) => {
  const { m } = a
  const R = m.rnd
  const T = alea(6400 + n)
  const g = (x: number, z: number) => sol(a, x, z)
  frontDeTaille(a, n + 1)

  // les éboulis au pied de la paroi, hors des places où l'on pioche
  for (let i = 0; i < 34 + n * 8; i++) {
    const x = -7.4 + R() * 14.8
    const r = 0.05 + R() * R() * 0.26
    const z = paroi(0, x) + 0.2 + R() * 0.55
    if ([-3.5, -2.1, 0.7, 3.5].some((p) => Math.abs(x - p) < 0.65)) continue
    a.dans(x, g(x, z) + r * 0.2, z, R() * 3, () => eclat(m, T, 0, 0, 0, r * 1.05, MAT.ROCHE, nuancer([228, 212, 178], 0.85 + R() * 0.25), r * 0.95, r > 0.11 ? 0.8 : 0))
  }
  // les déblais : deux cônes de rebut au bout du front, du gros en bas, du menu en haut
  for (const [x, dz, r, h] of n === 1 ? [[-6.35, 0.75, 1.15, 0.85], [6.3, 0.8, 1.25, 0.95]] : [[6.5, 0.7, 1.1, 0.9]]) {
    const z = paroi(0, x) + dz
    talus(m, T, x, (u, v) => g(u, v), z, r, h, MAT.ROCHE, [206, 188, 152], { seg: 14, rangs: 4, rug: 0.24 })
    for (let i = 0; i < 46; i++) {
      const q = Math.sqrt((i + 0.5) / 46)
      const b = i * 2.39996
      const [u, v] = [x + cos(b) * q * r * 1.08, z + sin(b) * q * r * 1.08]
      const k = (0.06 + 0.17 * q * q) * (0.7 + T() * 0.7)
      eclat(m, T, u, g(u, v) + h * Math.max(0, 1 - q) ** 1.15, v, k, MAT.ROCHE, nuancer(i % 5 ? [214, 198, 164] : [240, 230, 204], 0.84 + T() * 0.24), k * 0.8, k > 0.12 ? 0.75 : 0)
    }
  }
  const eclats = (x: number, z: number, r: number, nb: number) => {
    // de la poudre, des écailles, et quelques éclats qui roulent sous le pied
    bribes(m, T, x, g, z, r * 1.15, nb * 2, [0.05, 0.036], BLANCHE, { mat: MAT.ROCHE, serre: 0.55, haut: 0.008 })
    bribes(m, T, x, g, z, r, nb, [0.09, 0.06], BLANCHE, { mat: MAT.ROCHE, haut: 0.03 })
    for (let i = 0; i < nb * 0.6; i++) {
      const [t, d] = [T() * 6.28, Math.sqrt(T()) * r]
      const [u, v] = [x + cos(t) * d, z + sin(t) * d]
      eclat(m, T, u, g(u, v), v, 0.03 + T() * T() * 0.07, MAT.ROCHE, BLANCHE[i % 4], 0.05, i % 3 ? 0 : 0.6)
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
        // la marque de l'équipe : c'est au bloc posé qu'on la paie
        if (!k) a.dans(x + 0.505, y + 0.15, z + (e % 2 ? 0.2 : -0.22), EST, () => marque(m, 0, 0, 0, 0.19, e * 2 + i))
      }

  // le chantier du tailleur : un bloc calé, dont une face est déjà dressée
  const BX = -0.6
  const BZ = 2.9
  const YB = g(BX, BZ)
  a.dans(BX, YB, BZ, 0, () => {
    for (const s of [-0.42, 0.42]) madrier(m, [s, 0.03, -0.42], [s, 0.03, 0.42], 0.15, 0.1, C.bois, { ch: 0.02 })
    a.dans(0, 0.08, 0, 0, () => bloc(a, 0, 0, 0, 1.3, 0.42, 0.74))
    // le lit de pose : à l'ouest il est dressé, à l'est la gradine n'a encore tracé que ses sillons
    nappe(m, [[-0.03, 0.5, 0.37], [0.65, 0.5, 0.37], [0.65, 0.5, -0.37], [-0.03, 0.5, -0.37]], 9, 16, MAT.ROCHE, (_, v) => nuancer([242, 230, 200], 0.94 + sin(v * 50) * 0.05), { relief: (u, v) => (u > 0.97 || v < 0.02 || v > 0.98 ? 0.008 : (u < 0.03 ? 0.018 : 0.05) + (Math.round(v * 16) % 2 ? 0.012 : -0.006) + flou(u * 7, v * 7, 3) * 0.01) })
    m.quad([-0.045, 0.5025, 0.36], [-0.03, 0.5025, 0.36], [-0.03, 0.5025, -0.36], [-0.045, 0.5025, -0.36], MAT.UNI, [166, 62, 42])
    talus(m, T, 0.14, 0.51, -0.18, 0.16, 0.05, MAT.ROCHE, [246, 236, 210], { seg: 8, rangs: 2 })
    // l'équerre de bronze, le compas, le ciseau de rechange et sa masse
    madrier(m, [-0.6, 0.51, 0.24], [-0.22, 0.51, 0.24], 0.04, 0.018, C.bronze, { mat: MAT.BRONZE, ch: 0.004 })
    madrier(m, [-0.58, 0.51, 0.24], [-0.58, 0.51, 0.0], 0.04, 0.018, C.bronze, { mat: MAT.BRONZE, ch: 0.004 })
    for (let i = 0; i < 3; i++) fil(m, [[-0.44 + i * 0.07, 0.512, 0.12, 0.011], [-0.42 + i * 0.075, 0.512, -0.09, 0.012], [-0.42 + i * 0.08, 0.508, -0.13, 0.004]], MAT.BRONZE, [150, 108, 62], 5)
    // au pied : la masse, le balai de genêt, l'écuelle d'ocre rouge et son cordeau
    m.dans(0.5, -0.0, 0.72, 0.6, () => {
      fil(m, [[-0.2, 0.05, 0, 0.015], [0.08, 0.06, 0, 0.017]], MAT.BOIS, C.boisClair, 5)
      madrier(m, [0.11, 0.06, -0.1], [0.11, 0.06, 0.1], 0.1, 0.1, C.bois, { ch: 0.02 })
    })
    tourner(m, 0.82, 0, 0.42, [[0.06, 0], [0.11, 0.05], [0.115, 0.08], [0.095, 0.075], [0, 0.05]], 11, MAT.UNI, (_, h) => (h > 0.045 && h < 0.07 ? [150, 48, 34] : C.argile))
    glene(m, T, 0.98, 0, 0.12, 0.11, [178, 92, 66])
  })
  eclats(BX, BZ - 0.2, 1.4, 60)
  talus(m, T, BX + 1.15, g, BZ + 0.35, 0.42, 0.2, MAT.ROCHE, [232, 218, 188], { seg: 11 })
  for (let i = 0; i < 14; i++) { const [u, v] = [BX + 1.15 + (T() - 0.5) * 0.7, BZ + 0.35 + (T() - 0.5) * 0.7]; eclat(m, T, u, g(u, v) + 0.06, v, 0.05 + T() * 0.05, MAT.ROCHE, BLANCHE[i % 4], 0.06, 0.6) }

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

  if (n <= 2) {
    blocTire(a, T, -0.72)
    // les pics au râtelier, que le bronze émousse en une matinée
    a.dans(2.1, g(2.1, -1.05), -1.05, 0.1, () => {
      for (const s of [-1, 1]) tors(m, T, [s * 0.72, -0.1, 0], [s * 0.68, 1.42, 0], 0.045, { seg: 6 })
      tors(m, T, [-0.92, 1.32, 0.05], [0.92, 1.36, 0.05], 0.04, { seg: 6 })
      for (const s of [-1, 1]) brelage(m, [s * 0.69, 1.33, 0.03], [0, 1, 0], 0.062, 3)
      ;(['pic', 'masse', 'pic', 'maillet', 'pic'] as const).forEach((o, i) => outil(m, T, o, -0.52 + i * 0.26, 1.37, 0.09, 1))
      echeveau(m, T, 0.86, 1.3, 0.08, 0.55)
      a.panier(-0.4, 0.42, 1)
      for (let i = 0; i < 8; i++) madrier(m, [-0.4 + (T() - 0.5) * 0.2, 0.16, 0.42 + (T() - 0.5) * 0.2], [-0.4 + (T() - 0.5) * 0.26, 0.31, 0.42 + (T() - 0.5) * 0.24], 0.06, 0.045, [150, 114, 74], { ch: 0.006 })
      a.amphore(0.2, 0.4, 1.05)
    })
  }
  if (n === 1) {
    // LE CAMP : une peau tendue sur des perches, un feu, la civière
    a.dans(5.3, g(5.3, 1.4), 1.4, -0.35, () => {
      campDePeaux(a, T)
      for (let i = 0; i < 36; i++) R() // ces cartes-là servaient à teindre l'ancienne peau : on les défausse
      m.boite(0.3, 0, -0.2, 1.5, 0.09, 0.7, MAT.CHAUME, C.chaume)
      m.boite(0.3, 0.09, -0.2, 1.3, 0.04, 0.62, MAT.TISSU, P.terre)
      for (let i = 0; i < 3; i++) m.poutre([-1 + i * 0.12, 0, 0.75], [-1.05 + i * 0.05, 1.05, 0.88], 0.018, MAT.BOIS, C.boisClair, 5)
      // la natte roulée, l'outre, la jarre à l'ombre
      botte(m, T, 0.3, 0.13, -0.42, 0.62, 0.09, 0.05)
      a.amphore(-0.72, -0.5, 0.95)
      a.panier(-0.62, 0.1, 0.9)
    })
    bucher(a, T, 6.85, g(6.85, 2.3), 2.3, 1.1, 4, 1.35)
    fagot(m, T, 6.5, g(6.5, 3.3), 3.3, 1.0, 0.15, 0.5)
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
      brelage(m, [0, H - 0.08, 0.02], [0, 1, 0], 0.15, 6, 0.038)
      for (const s of [-1, 1]) brelage(m, [s * 0.74, 1.75, 0.57], [-s * 1.14, 4.5, -0.95], 0.125, 5, 0.036)
      glene(m, T, -1.5, 0, 0.6, 0.26)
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
      // au mur, ce qui sert tous les jours ; dessous, les pinces à riper et les rouleaux
      madrier(m, [-0.8, n === 2 ? 1.34 : 1.62, 0.12], [0.8, n === 2 ? 1.34 : 1.62, 0.12], 0.05, 0.08, C.boisSombre)
      ;(['pic', 'masse', 'pic', 'maillet', 'pic', 'masse'] as const).forEach((o, i) => outil(m, T, o, -0.68 + i * 0.27, n === 2 ? 1.35 : 1.63, 0.14, 0.92))
      if (n >= 3) for (const s of [-1, 1]) a.dans(s * 0.86, 0, 0.75, -s * (PI / 2), () => echeveau(m, T, 0, 1.55, 0, 0.6))
      for (let i = 0; i < 3; i++) fil(m, [[-0.82 + i * 0.09, 0, 0.62 + i * 0.05, 0.02], [-0.86 + i * 0.05, 1.25, 0.16, 0.019]], MAT.BRONZE, NOIR_METAL, 6)
      for (let i = 0; i < 4; i++) m.poutre([-0.42 + (i % 3) * 0.16 + (i > 2 ? 0.08 : 0), 0.075 + (i > 2 ? 0.13 : 0), 0.16], [-0.42 + (i % 3) * 0.16 + (i > 2 ? 0.08 : 0), 0.075 + (i > 2 ? 0.13 : 0), 0.74], 0.075, MAT.BOIS, nuancer(C.boisClair, 0.8 + T() * 0.3), 9)
      // les coins d'olivier par panier, et la jarre où ils trempent
      a.panier(0.18, 0.5, 0.9)
      for (let i = 0; i < 9; i++) madrier(m, [0.18 + (T() - 0.5) * 0.2, 0.16, 0.5 + (T() - 0.5) * 0.2], [0.18 + (T() - 0.5) * 0.26, 0.29 + T() * 0.04, 0.5 + (T() - 0.5) * 0.24], 0.06, 0.045, [150, 114, 74], { ch: 0.006 })
      a.amphore(0.62, 0.36, 1)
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
      kore(a, T, y)
      tourner(m, 1.05, y, -0.2, [[0.2, 0], [0.19, 0.05], [0.13, 0.12], [0.12, 0.6], [0.17, 0.68], [0.17, 0.75], [0, 0.75]], 12, MAT.BOIS, C.bois)
      buste(m, 1.05, y + 0.75, -0.2, PI + 0.35)
      m.boite(-1.1, y + 0.5, 0.45, 0.8, 0.06, 0.5, MAT.BOIS, C.boisClair, true)
      for (const u of [-0.32, 0.32]) m.boite(-1.1 + u, y, 0.45, 0.07, 0.5, 0.42, MAT.BOIS, C.bois)
      // la trousse déroulée : pointes, gradines, râpes, chacune dans sa poche de cuir
      m.quad([-1.44, y + 0.563, 0.62], [-0.86, y + 0.563, 0.62], [-0.86, y + 0.563, 0.3], [-1.44, y + 0.563, 0.3], MAT.TISSU, CUIR)
      for (let i = 0; i < 7; i++) fil(m, [[-1.4 + i * 0.08, y + 0.575, 0.58, 0.012], [-1.4 + i * 0.08, y + 0.575, 0.36, 0.012], [-1.4 + i * 0.08, y + 0.57, 0.31, i % 2 ? 0.004 : 0.015]], MAT.BRONZE, i % 3 ? [158, 114, 64] : NOIR_METAL, 5)
      m.dans(-0.8, y + 0.56, 0.42, 0.4, () => { fil(m, [[0, 0.06, -0.14, 0.014], [0, 0.06, 0.05, 0.015]], MAT.BOIS, C.boisClair, 5); fil(m, [[-0.07, 0.06, 0.08, 0.05], [0.07, 0.06, 0.08, 0.05]], MAT.BOIS, C.bois, 8, { bouts: true }) })
      // la poudre de marbre blanchit tout le dallage autour d'elle
      bribes(m, T, 0, y + 0.002, 0.1, 1.25, 80, [0.05, 0.04], BLANCHE, { mat: MAT.ROCHE, serre: 0.55, haut: 0.006 })
      for (let i = 0; i < 16; i++) eclat(m, T, (T() - 0.5) * 1.5, y, -0.15 + T() * 0.9, 0.03 + T() * 0.04, MAT.ROCHE, BLANCHE[i % 4], 0.03, i % 2 ? 0.6 : 0)
      talus(m, T, 0.5, y, 0.62, 0.3, 0.1, MAT.ROCHE, [244, 234, 208], { seg: 9 })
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
      brelage(m, [0, H - 0.28, -1.09], [0, 1, 0], 0.2, 6, 0.04)
      for (const u of [0.32, 0.55, 0.78]) for (const s of [-1, 1]) brelage(m, [s * (1.05 - 0.93 * u), H * u, 0.7 - 1.85 * u], [-s * 0.93, H, -1.85], 0.135, 4, 0.038)
      glene(m, T, 1.75, 0, 0.9, 0.28)
      for (let i = 0; i < 2; i++) fil(m, [[1.35 + i * 0.12, 0.02, 1.7, 0.022], [1.05 + i * 0.05, 1.5, 0.74, 0.02]], MAT.BRONZE, NOIR_METAL, 6)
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
        a.dans(0, 0.06, 0, 0, () => fut(a, T, 3, i ? 0.36 : 0.33, !i))
        for (const s of [-1, 1]) m.boite(s, -0.36, 0, 0.18, 0.14, 0.8, MAT.BOIS, C.bois)
      })
    }
    // un chapiteau dorique terminé, posé à l'envers comme on les transporte
    a.dans(3.9, g(3.9, 5.2), 5.2, 0.3, () => {
      m.boite(0, 0, 0, 0.85, 0.16, 0.85, MAT.MARBRE, P.marbre)
      m.galbe(0, 0.16, 0, [[0.4, 0], [0.36, 0.08], [0.26, 0.17], [0.25, 0.26], [0, 0.26]], 20, MAT.MARBRE, P.marbre, 1, 2)
    })
    eclats(1.6, 5.9, 1.3, 30)
    eclats(3.9, 5.2, 0.8, 16)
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
      a.dans(0, 0.06, 0, 0, () => fut(a, T, 2, 0.34, false))
      for (const s of [-0.7, 0.7]) m.boite(s, -0.34, 0, 0.18, 0.14, 0.8, MAT.BOIS, C.bois)
    })
  }

  // au pied des places où l'on pioche, la poudre du jour ; et l'eau qui fera gonfler les coins
  for (const x of [-2.1, -3.5, 0.7, 4.9].slice(0, n + 1)) {
    const z = paroi(0, x) + 0.5
    bribes(m, T, x, g, z, 0.85, 60, [0.06, 0.045], BLANCHE, { mat: MAT.ROCHE, ez: 0.5, serre: 0.6 })
    bribes(m, T, x, g, z, 0.75, 18, [0.1, 0.07], BLANCHE, { mat: MAT.ROCHE, ez: 0.5, haut: 0.035 })
  }
  a.dans(-0.7, g(-0.7, paroi(0, -0.7) + 0.42), paroi(0, -0.7) + 0.42, 0.3, () => {
    a.amphore(0, 0, 0.95)
    a.panier(0.36, 0.05, 0.9)
    for (let i = 0; i < 7; i++) madrier(m, [0.36 + (T() - 0.5) * 0.18, 0.16, 0.05 + (T() - 0.5) * 0.18], [0.36 + (T() - 0.5) * 0.24, 0.29 + T() * 0.04, 0.05 + (T() - 0.5) * 0.22], 0.06, 0.045, [150, 114, 74], { ch: 0.006 })
  })
  // le bloc qui vient de céder : il a basculé d'un doigt, les pinces sont encore dans la fente
  a.dans(-5.25, g(-5.25, paroi(0, -5.25) + 0.5), paroi(0, -5.25) + 0.42, 0.1, () => {
    bloc(a, 0, 0, 0, 1.1, 0.62, 0.6)
    for (const x of [-0.3, 0.2]) fil(m, [[x, 0.5, -0.36, 0.02], [x + 0.06, 1.1, 0.02, 0.021], [x + 0.1, 1.42, 0.2, 0.02]], MAT.BRONZE, NOIR_METAL, 6)
  })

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

/** le seul étage du dessin des flammes où la braise tient : plus bas elle s'éteint, plus haut elle s'envole */
const TISON = 0.26
const CHARBON: Teinte[] = [[44, 38, 35], [58, 50, 46], [36, 33, 33], [52, 42, 38]]
const CENDRE: Teinte[] = [[168, 158, 144], [140, 130, 118], [186, 176, 160]]
const SCORIE: Teinte[] = [[74, 60, 52], [52, 47, 47], [96, 74, 58], [78, 96, 80]]
const ARGILE_CRUE: Teinte = [92, 74, 62]

/** un lit de braises bombé : le cœur rougeoie, le charbon noircit sur les bords, la cendre le cerne */
function brasier(a: Atelier, R: Alea, x: number, y: number, z: number, w: number, d: number, nb = 64): void {
  const { m } = a
  const [nx, nz] = [7, 4]
  const base = m.n
  const g = R() * 9
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const [u, v] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1]
      const bord = Math.max(Math.abs(u), Math.abs(v))
      m.sommet([x + (u * w) / 2, y + 0.055 * (1 - bord * bord) + flou(u * 5, v * 5, g) * 0.01, z + (v * d) / 2], [0, 1, 0], C.or, 0.27 + 0.2 * bord ** 2 + flou(u * 4, v * 4, g) * 0.13, TISON, MAT.FEU)
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = base + j * (nx + 1) + i
      m.idx.push(k, k + nx + 1, k + nx + 2, k, k + nx + 2, k + 1)
    }
  for (let i = 0; i < nb; i++) {
    // le charbon neuf se pousse vers les bords ; au milieu, il n'en reste que des tisons
    const [u, v] = [R() * 2 - 1, R() * 2 - 1]
    const bord = Math.max(Math.abs(u), Math.abs(v))
    if (bord < 0.45 && R() < 0.5) continue
    const t = R() < 0.14 ? nuancer(CENDRE[i % 3], 0.72) : CHARBON[i % 4]
    eclat(m, R, x + (u * w) / 2, y + 0.05 * (1 - bord * bord) + 0.008, z + (v * d) / 2, 0.03 + R() * 0.036, MAT.ROCHE, t, 0.026 + R() * 0.02, 0.5 + R() * 0.3)
  }
  bribes(m, R, x, y + 0.004, z + d * 0.42, w * 0.5, Math.round(nb * 0.6), [0.035, 0.025], CENDRE, { ez: 0.16, serre: 0.5 })
}

/** la hotte : un tronc de pyramide adossé au mur, que la fumée a noirci par la gueule */
function hotte(a: Atelier, x: number, z: number, y0: number, w0: number, d0: number, y1: number, w1: number, d1: number, mat: number, t: Teinte): void {
  const { m } = a
  const c = (y: number, w: number, d: number): V3[] => [[x - w / 2, y, z + d], [x + w / 2, y, z + d], [x + w / 2, y, z], [x - w / 2, y, z]]
  const [b, h] = [c(y0, w0, d0), c(y1, w1, d1)]
  for (const i of [0, 1, 3]) {
    const j = (i + 1) % 4
    // la suie lèche la lèvre, puis file en langues vers le haut
    const suie = (u: number, v: number): Teinte => meler(t, SUIE, 0.86 * (1 - doux(0, 0.42 + 0.3 * flou(u * 6 + i, 0.4, i), v)) + 0.16 * doux(0.1, 0.8, flou(u * 9, v * 1.4, i + 2)))
    nappe(m, [b[i], b[j], h[j], h[i]], i ? 4 : 8, 6, mat, suie)
  }
  // le linteau : une pièce fendue par la chaleur, tenue par deux corbeaux
  madrier(m, [x - w0 / 2 - 0.05, y0 - 0.065, z + d0 + 0.0], [x + w0 / 2 + 0.05, y0 - 0.065, z + d0 + 0.0], 0.12, 0.15, [66, 46, 32], { ch: 0.02 })
  for (const s of [-1, 1]) {
    madrier(m, [x + s * (w0 / 2), y0 - 0.065, z], [x + s * (w0 / 2), y0 - 0.065, z + d0 + 0.02], 0.1, 0.14, [60, 43, 31], { ch: 0.018 })
    cheville(m, [x + s * (w0 / 2 - 0.06), y0 - 0.065, z + d0 + 0.06], [0, 0, 1], 0.018, 0.018, [138, 104, 70])
    m.poutre([x + s * (w0 / 2), y0 - 0.14, z + d0 * 0.62], [x + s * (w0 / 2), y0 - 0.52, z + 0.02], 0.045, MAT.BOIS, [66, 47, 33], 6)
  }
  m.quad([x - w0 / 2, y0 - 0.02, z], [x + w0 / 2, y0 - 0.02, z], [x + w0 / 2, y0 - 0.02, z + d0], [x - w0 / 2, y0 - 0.02, z + d0], MAT.UNI, [30, 25, 22])
}

/** un parement de briques crues face à +Z, chacune sa nuance, sur un mortier sombre */
function briques(m: Maillage, R: Alea, x0: number, x1: number, y0: number, y1: number, z: number, l: number, h: number, t: (x: number, y: number) => Teinte): void {
  m.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], MAT.ENDUIT, nuancer(t((x0 + x1) / 2, (y0 + y1) / 2), 0.45))
  for (let y = y0, r = 0; y < y1 - 0.02; y += h, r++)
    for (let x = x0 - (r % 2) * l * 0.5; x < x1 - 0.02; x += l) {
      const [g, d, b] = [Math.max(x0, x + 0.007), Math.min(x1, x + l - 0.007), Math.min(y1, y + h - 0.012)]
      if (d - g < 0.03) continue
      const e = z + 0.006 + R() * 0.012
      m.quad([g, y + 0.004, e], [d, y + 0.004, e], [d, b, e - R() * 0.004], [g, b, e - R() * 0.004], MAT.ENDUIT, nuancer(t((g + d) / 2, y + h / 2), 0.84 + R() * 0.32), R() * 3, R() * 3)
    }
}

/** un four à bronze, monté à la main en colombins d'argile : gueule vers +Z, fendu par le feu, rapiécé, noirci où la fumée sort */
function four(a: Atelier, R: Alea, x: number, z: number, r: number, H: number, gueule = true): void {
  const { m } = a
  const t = nuancer(P.terre, 0.98)
  const g = R() * 9
  tourner(m, x, 0, z, [[r * 1.13, -0.03], [r * 1.12, 0.19], [r * 1.06, 0.27], [r * 0.9, 0.28]], 18, MAT.MOELLON, (b) => meler(C.pierre, SUIE, gueule ? 0.5 * doux(1.1, 0.2, Math.abs(b > PI ? b - 2 * PI : b)) : 0.15))
  const l = affiner([[r, 0], [r * 1.03, H * 0.25], [r * 0.84, H * 0.52], [r * 0.5, H * 0.8], [r * 0.4, H]], 4)
  const relief = (b: number, h: number) => sin(h * 23 + sin(b * 2 + g) * 0.8) * 0.007 + flou(cos(b) * 2.2, h * 2.4 + sin(b), g) * 0.022
  const peau = (b: number, h: number): Teinte => {
    const devant = b > PI ? b - 2 * PI : b
    const langue = gueule ? doux(0.62, 0.1, Math.abs(devant + flou(h * 2, 1, g) * 0.16)) * doux(0.45, 0.8, h) * doux(H * 0.86, 0.9, h) : 0
    const col = doux(H * 0.72, H * 1.02, h + flou(cos(b) * 3, sin(b) * 3, g) * 0.22)
    // une reprise d'argile plus claire, là où il a fallu reboucher
    const reprise = doux(0.42, 0.6, flou(cos(b) * 1.6 + 2, h * 1.7 + sin(b) * 1.4, g + 4))
    return meler(meler(nuancer(t, 0.92 + flou(cos(b) * 4, h * 5, g) * 0.1), [196, 152, 108], reprise * 0.55), SUIE, Math.min(0.88, langue * 0.86 + col * 0.8))
  }
  tourner(m, x, 0.24, z, l, 22, MAT.ENDUIT, peau, { relief })
  tourner(m, x, 0.24 + H, z, [[r * 0.41, -0.02], [r * 0.48, 0.03], [r * 0.5, 0.1], [r * 0.45, 0.13], [r * 0.34, 0.11], [r * 0.3, -0.4]], 16, MAT.ENDUIT, [72, 56, 46], { relief: (b) => flou(cos(b) * 3, sin(b) * 3, g) * 0.012 })
  const sur = (b: number, h: number, e: number): V3 => {
    const q = rayon(l, h) + relief(b, h) + e
    return [x + sin(b) * q, 0.24 + h, z + cos(b) * q]
  }
  // les fentes qu'ouvre chaque cuisson : un trait sombre, sa lèvre claire
  for (let i = 0; i < 6; i++) {
    let [b, h] = [0.7 + i * 0.95 + R() * 0.3, H * (0.05 + R() * 0.25)]
    for (let k = 0; k < 4; k++) {
      const [b1, h1] = [b + (R() - 0.5) * 0.24, h + 0.12 + R() * 0.13]
      const w = 0.014 * (1 - k * 0.2)
      m.quad(sur(b - w, h, 0.005), sur(b + w, h, 0.005), sur(b1 + w * 0.8, h1, 0.005), sur(b1 - w * 0.8, h1, 0.005), MAT.UNI, [58, 42, 32])
      ;[b, h] = [b1, h1]
    }
  }
  // deux cerclages de corde trempée d'argile : sans eux, il éclaterait
  for (const u of [0.3, 0.55]) {
    const p: number[][] = []
    for (let i = 0; i <= 20; i++) p.push([...sur((i / 20) * 2 * PI, H * u + (i % 2) * 0.006, 0.014), 0.021])
    fil(m, p, MAT.CHAUME, (k) => nuancer([148, 116, 80], 0.82 + (k % 2) * 0.18), 4)
  }
  a.fumee(x, H + 0.5, z, 0.9)
  if (!gueule) return
  a.dans(x, 0, z + r * 0.94, 0, () => {
    const noire = (k: number): Teinte => meler(C.pierreClaire, SUIE, k)
    for (const s of [-1, 1]) {
      madrier(m, [s * 0.4, -0.02, 0], [s * 0.4, 0.44, 0.01], 0.21, 0.4, noire(0.36), { mat: MAT.PIERRE, ch: 0.03 })
      madrier(m, [s * 0.41, 0.45, 0.01], [s * 0.4, 0.76, 0], 0.2, 0.38, noire(0.5), { mat: MAT.PIERRE, ch: 0.03 })
    }
    madrier(m, [-0.55, 0.85, 0], [0.55, 0.85, 0.01], 0.42, 0.18, noire(0.62), { mat: MAT.PIERRE, ch: 0.03 })
    m.boite(0, 0, 0.04, 0.6, 0.34, 0.4, MAT.PIERRE, noire(0.55))
    m.boite(0, 0.3, -0.06, 0.6, 0.46, 0.1, MAT.UNI, [34, 25, 21])
    brasier(a, R, 0, 0.35, 0.1, 0.56, 0.26, 26)
    a.flamme(-0.14, 0.34, 0.04, 0.3, 0)
    a.flamme(0.16, 0.34, 0.06, 0.26, 0)
    a.flamme(0, 0.34, 0.06, 0.44, 1.3)
    // ce qu'on a tiré du foyer refroidit devant : la cendre, quelques charbons
    talus(m, R, 0.06, 0, 0.34, 0.3, 0.05, MAT.ENDUIT, [138, 126, 112], { ez: 0.55 })
    bribes(m, R, 0, 0.02, 0.4, 0.55, 46, [0.05, 0.035], [...CHARBON, ...CENDRE], { ez: 0.5 })
  })
}

/** la peau de bœuf : le lingot de cuivre qui voyage, quatre cornes pour l'empoigner, vert-de-gris au bord */
function lingot(m: Maillage, R: Alea, x: number, y: number, z: number, lac: number, k = 1): void {
  const [L, W, g] = [0.29 * k, 0.185 * k, R() * 20]
  const O: [number, number][] = [[0.98, -0.95], [1.03, -0.72], [0.85, 0], [1.03, 0.72], [0.98, 0.95], [0.7, 0.98], [0, 0.72], [-0.7, 0.98], [-0.98, 0.95], [-1.03, 0.72], [-0.85, 0], [-1.03, -0.72], [-0.98, -0.95], [-0.7, -0.98], [0, -0.72], [0.7, -0.98]]
  const cuivre = nuancer([150, 92, 60], 0.84 + R() * 0.3)
  const c = (u: number, v: number, b: number): Teinte => meler(meler(cuivre, [84, 66, 54], 0.7 * doux(0.35, 0.8, flou(u * 3 + 5, v * 3, g + 3) * 0.6 + 0.5)), [112, 126, 94], doux(0.2, 0.9, flou(u * 4, v * 4, g) * 0.6 + 0.4) * b)
  m.dans(x, y, z, lac, () => {
    const e = 0.044 * k
    const i = m.sommet([0, e * 0.72, 0], [0, 1, 0], c(0, 0, 0.1), 0, 0, MAT.UNI)
    for (const [u, v] of O) m.sommet([u * L * 0.97, e, v * W * 0.97], norm([u * 0.25, 1, v * 0.25]), c(u, v, 0.6), u * L, v * W, MAT.UNI)
    for (let s = 0; s < 16; s++) m.idx.push(i, i + 1 + ((s + 1) % 16), i + 1 + s)
    const b = m.n
    for (let s = 0; s < 16; s++) {
      const [p, q] = [O[(s + 15) % 16], O[(s + 1) % 16]]
      const n = norm([q[1] * W - p[1] * W, 0.15, -(q[0] * L - p[0] * L)])
      const [u, v] = O[s]
      for (const [h, r] of [[0, 1], [e, 0.98]]) m.sommet([u * L * r, h, v * W * r], n, nuancer(c(u, v, 0.35), h ? 1.12 : 0.8), s * 0.05, h, MAT.UNI)
    }
    for (let s = 0; s < 16; s++) {
      const [p, q] = [b + s * 2, b + ((s + 1) % 16) * 2]
      m.idx.push(p, p + 1, q + 1, p, q + 1, q)
    }
  })
}

/** un moule de pierre ouvert : l'empreinte, que le métal emplit encore rouge ou déjà pris */
function moule(m: Maillage, R: Alea, x: number, y: number, z: number, genre: number, chaud: number | null): void {
  const t = nuancer([128, 112, 98], 0.86 + R() * 0.28)
  const F: [number, number][][] = [
    [[-0.075, -0.13], [0.075, -0.13], [0.02, -0.03], [0.02, 0.03], [0.075, 0.13], [-0.075, 0.13], [-0.02, 0.03], [-0.02, -0.03]],
    [[0, -0.16], [0.045, -0.06], [0.016, 0.02], [0.016, 0.15], [-0.016, 0.15], [-0.016, 0.02], [-0.045, -0.06]],
    [[-0.03, -0.17], [0.03, -0.17], [0.05, 0.12], [0, 0.17], [-0.05, 0.12]],
  ]
  m.dans(x, y, z, (R() - 0.5) * 0.12, () => {
    madrier(m, [0, 0.035, -0.2], [0, 0.035, 0.2], 0.25, 0.07, t, { mat: MAT.ROCHE, ch: 0.014 })
    const f = F[genre % 3]
    const i = m.n
    const [cx, cz] = [f.reduce((s, p) => s + p[0], 0) / f.length, f.reduce((s, p) => s + p[1], 0) / f.length]
    const pose = (u: number, v: number, c: number) => (chaud === null ? m.sommet([u, 0.0725, v], [0, 1, 0], [176, 124, 66], u, v, MAT.BRONZE) : m.sommet([u, 0.0725, v], [0, 1, 0], C.or, c, TISON, MAT.FEU))
    pose(cx, cz, (chaud ?? 0) * 0.5)
    for (const [u, v] of f) pose(u, v, chaud ?? 0)
    for (let s = 0; s < f.length; s++) m.idx.push(i, i + 1 + ((s + 1) % f.length), i + 1 + s)
    // l'entonnoir de coulée, et la bavure qui en déborde
    m.quad([-0.02, 0.072, 0.21], [0.02, 0.072, 0.21], [0.012, 0.073, 0.15], [-0.012, 0.073, 0.15], MAT.BRONZE, [150, 104, 58])
  })
}

/** la statue qui sort de terre : le moule brisé, les jets de coulée encore en place, le bronze brut qu'on n'a pas fini de ciseler */
function coulee(a: Atelier, R: Alea, x: number, z: number): void {
  const { m } = a
  const argile = nuancer(P.rose, 0.92)
  a.dans(x, 0, z, 0, () => {
    // la fosse, cernée de briques que le feu a cuites inégalement
    for (let i = 0; i < 18; i++) a.dans(sin(i * 0.349) * 0.92, 0, cos(i * 0.349) * 0.92, i * 0.349 + (R() - 0.5) * 0.1, () => madrier(m, [-0.15, 0.03 + R() * 0.02, 0], [0.15, 0.035 + R() * 0.02, 0], 0.2, 0.16, meler(nuancer(C.argile, 0.74 + R() * 0.3), SUIE, R() * 0.45), { mat: MAT.ENDUIT, ch: 0.018 }))
    m.cylindre(0, 0, 0, 0.84, 0.02, 20, MAT.ENDUIT, [84, 66, 50])
    talus(m, R, 0.4, 0.02, 0.28, 0.34, 0.1, MAT.ENDUIT, [122, 94, 66])
    // la déesse sort du moule ; le socle reste sous terre, elle n'est pas encore dressée.
    // le ciseleur a commencé par le haut : le buste brille, la robe garde la peau noire du moule
    const poser = m.sommet
    const y0 = m.monde([0, 0, 0])[1]
    m.sommet = (p, n, c, u, v, mat, e) => {
      const q = m.monde(p)
      const brut = 1 - doux(0.5, 1.15, q[1] - y0 + flou(q[0] * 7, q[1] * 5 + q[2] * 7, 3) * 0.22)
      const croute = doux(0.2, 0.7, flou(q[0] * 13, q[1] * 9 - q[2] * 11, 6) * 0.5 + 0.5)
      return poser.call(m, p, n, meler(meler(c, [196, 142, 68], 0.2), meler([92, 70, 50], argile, croute * 0.6), brut * 0.55), u, v, mat, e)
    }
    a.statue(0, 0, -0.56, 2.45, true)
    m.sommet = poser
    // les jets : par eux le bronze est entré, et l'air sorti ; on les sciera un à un
    const jet: Teinte = [116, 84, 54]
    const coupe: V3 = [0.16, 1.94, -0.2]
    for (const [px, pz, bas] of [[-0.31, -0.12, 0.12], [0.3, -0.16, 0.2], [-0.1, -0.34, 0.1], [0.12, -0.34, 0.35]]) {
      fil(m, [[px, bas, pz, 0.02], [px * 1.04, 0.9, pz * 1.04, 0.019], [px * 0.95, 1.55, pz, 0.018], [coupe[0] + px * 0.15, coupe[1] - 0.08, coupe[2] + pz * 0.1, 0.022]], MAT.BRONZE, jet, 5)
      for (const h of [0.42, 0.98]) fil(m, [[px * 1.02, h, pz * 1.02, 0.015], [px * 0.45, h - 0.06, pz * 0.35, 0.012]], MAT.BRONZE, jet, 4)
    }
    tourner(m, coupe[0], coupe[1] - 0.1, coupe[2], [[0.03, 0], [0.1, 0.1], [0.115, 0.13], [0.07, 0.11], [0, 0.1]], 10, MAT.BRONZE, nuancer(jet, 0.85))
    // les chapes d'argile : `cote` donne la hauteur où chacune s'est rompue
    const chape = (r: number, a0: number, a1: number, ep: number, cote: (u: number) => number, nv: number) => {
      const p = (q: number, y: number, e: number): V3 => [sin(q) * (r + e), y, cos(q) * (r + e)]
      const nb = Math.round((a1 - a0) / 0.3)
      for (let i = 0; i < nb; i++) {
        const [b, c] = [a0 + ((a1 - a0) * i) / nb, a0 + ((a1 - a0) * (i + 1)) / nb]
        const [hb, hc] = [cote(i / nb), cote((i + 1) / nb)]
        for (let j = 0; j < nv; j++) {
          const [u, v] = [j / nv, (j + 1) / nv]
          m.quad(p(b, u * hb, ep), p(c, u * hc, ep), p(c, v * hc, ep), p(b, v * hb, ep), MAT.ENDUIT, nuancer(argile, 0.82 + ((i * 3 + j) % 4) * 0.07))
          // dedans, la face que le métal a brûlée
          m.quad(p(c, u * hc, 0), p(b, u * hb, 0), p(b, v * hb, 0), p(c, v * hc, 0), MAT.ENDUIT, meler(argile, SUIE, 0.7))
        }
        m.quad(p(b, hb, ep), p(c, hc, ep), p(c, hc, 0), p(b, hb, 0), MAT.ENDUIT, nuancer(argile, 1.08))
      }
      for (const [q, h] of [[a0, cote(0)], [a1, cote(1)]]) m.quad(p(q, 0, 0), p(q, 0, ep), p(q, h, ep), p(q, h, 0), MAT.ENDUIT, nuancer(argile, 0.8))
      for (const u of [0.25, 0.7]) {
        const l: number[][] = []
        for (let i = 0; i <= nb; i++) l.push([...p(a0 + ((a1 - a0) * i) / nb, u * Math.min(cote(i / nb), 1.25), ep + 0.012), 0.017])
        if (nv > 2) fil(m, l, MAT.CHAUME, CORDE, 4)
      }
    }
    chape(0.52, 1.75, 4.55, 0.1, (u) => 1.25 + flou(u * 9, 1, 2) * 0.1, 4)
    chape(0.5, -0.95, 0.62, 0.09, (u) => 0.3 + Math.abs(flou(u * 7, 2, 5)) * 0.34, 2)
    // les tessons de la chape qu'on vient de casser au maillet
    for (let i = 0; i < 26; i++) {
      const [b, q] = [-0.9 + R() * 2.4, 0.62 + R() * 0.75]
      eclat(m, R, sin(b) * q, q > 0.8 && q < 1.05 ? 0.12 : 0.02, cos(b) * q, 0.04 + R() * 0.07, MAT.ENDUIT, i % 3 ? argile : meler(argile, SUIE, 0.6), 0.05, i % 2 ? 0.6 : 0)
    }
    m.dans(0.72, 0.13, 0.62, 0.8, () => {
      fil(m, [[-0.2, 0.03, 0, 0.014], [0.12, 0.05, 0, 0.015]], MAT.BOIS, C.boisClair, 5)
      fil(m, [[0.14, 0.05, -0.08, 0.05], [0.14, 0.05, 0.08, 0.05]], MAT.BOIS, C.bois, 8, { bouts: true })
    })
    // le portique, chevillé et bridé de corde, et le creuset suspendu
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) madrier(m, [s * 1.12, -0.05, q * 0.5], [s * 1.04, 2.75, q * 0.03], 0.1, 0.1, nuancer(C.bois, 0.92 + R() * 0.2))
      madrier(m, [s * 1.12, 1.1, -0.36], [s * 1.12, 1.1, 0.36], 0.05, 0.09, C.boisSombre)
      for (const q of [-1, 1]) cheville(m, [s * 1.18, 1.1, q * 0.3], [s, 0, 0], 0.018, 0.03)
      brelage(m, [s * 1.04, 2.62, 0], [0, 1, 0], 0.085, 5)
    }
    m.poutre([-1.25, 2.72, 0], [1.25, 2.72, 0], 0.075, MAT.BOIS, C.bois, 8)
    for (const s of [-1, 1]) fil(m, [[0.62, 2.7, 0, 0.011], [0.62 + s * 0.1, 2.5, 0, 0.011], [0.62 + s * 0.17, 2.28, 0, 0.012]], MAT.BRONZE, NOIR_METAL, 4)
    brelage(m, [0.62, 2.72, 0], [1, 0, 0], 0.085, 4)
    tourner(m, 0.62, 2, 0, [[0.05, 0], [0.15, 0.04], [0.19, 0.18], [0.175, 0.3], [0.2, 0.33], [0.17, 0.32], [0.15, 0.24]], 14, MAT.ENDUIT, (_, h) => meler(ARGILE_CRUE, h > 0.24 ? [150, 92, 52] : SUIE, 0.45), { relief: (b, h) => flou(b * 2, h * 9, 1) * 0.006 })
    braise(m, 0.62, 2.31, 0, 0.26, 0.02, 0.26, 0.42)
    m.poutre([0.44, 2.29, 0], [0.33, 2.24, 0], 0.03, MAT.ENDUIT, ARGILE_CRUE, 7)
    // le métal qui a débordé, figé en larmes sur la panse
    for (const [b, l] of [[-1.5, 0.2], [-1.2, 0.12], [0.3, 0.15]]) fil(m, [[0.62 + sin(b) * 0.19, 2.31, cos(b) * 0.19, 0.012], [0.62 + sin(b) * 0.186, 2.31 - l * 0.6, cos(b) * 0.186, 0.009], [0.62 + sin(b) * 0.185, 2.31 - l, cos(b) * 0.185, 0.013]], MAT.BRONZE, [192, 134, 66], 4)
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
      for (const y of [0.435, 1.385]) cheville(m, [s * l, y, 0.05], [0, 0, 1], 0.017, 0.02)
      m.poutre([s * l, 0.06, 0.26], [s * l, 0.42, 0.03], 0.026, MAT.BOIS, C.boisSombre, 5)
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

/** l'établi du ciseleur, contre un mur face à +Z : le bouclier qu'on relève, la poix, les ciselets */
function etabliCiseleur(a: Atelier, R: Alea, l: number, p: number, riche: boolean): void {
  const { m } = a
  const H = 0.72
  for (let i = 0; i < 2; i++) madrier(m, [-l / 2 - R() * 0.03, H - 0.03, p * (0.25 + i * 0.5)], [l / 2 + R() * 0.03, H - 0.03, p * (0.25 + i * 0.5)], p * 0.49, 0.06, nuancer(C.bois, 0.86 + i * 0.2), { ch: 0.012 })
  for (const s of [-1, 1]) {
    for (const z of [p * 0.18, p * 0.82]) madrier(m, [s * (l / 2 - 0.1), 0, z], [s * (l / 2 - 0.12), H - 0.06, z], 0.07, 0.07, C.boisSombre)
    madrier(m, [s * (l / 2 - 0.1), 0.2, p * 0.1], [s * (l / 2 - 0.1), 0.2, p * 0.9], 0.04, 0.07, C.boisSombre)
    cheville(m, [s * (l / 2 - 0.1), H, p * 0.8], [0, 1, 0], 0.017, 0.008)
  }
  // l'umbo repoussé, encore mat du marteau, calé dans sa couronne de paille
  m.dans(-l * 0.22, H, p * 0.5, 0, () => {
    const p: number[][] = []
    for (let i = 0; i <= 14; i++) p.push([sin(i * 0.449) * 0.2, 0.025, cos(i * 0.449) * 0.2, 0.032])
    fil(m, p, MAT.CHAUME, CORDE, 5)
    tourner(m, 0, 0.03, 0, [[0.235, 0.01], [0.23, 0.03], [0.17, 0.07], [0.09, 0.1], [0.04, 0.125], [0, 0.13]], 18, MAT.BRONZE, (b, h) => nuancer([172, 124, 70], 0.72 + 0.3 * Math.abs(flou(cos(b) * h * 90, sin(b) * h * 90, 2)) + (h > 0.09 ? 0.25 : 0)), { relief: (b, h) => flou(b * 6, h * 80, 1) * 0.004 })
  })
  // l'écuelle de poix où l'on repousse la feuille, les ciselets rangés dans leur billot
  tourner(m, l * 0.12, H, p * 0.55, [[0.05, 0], [0.12, 0.05], [0.13, 0.09], [0.11, 0.085], [0, 0.08]], 11, MAT.UNI, (_, h) => (h > 0.075 ? [34, 28, 26] : C.argile))
  m.quad([l * 0.12 - 0.05, H + 0.093, p * 0.55 + 0.05], [l * 0.12 + 0.06, H + 0.09, p * 0.55 + 0.04], [l * 0.12 + 0.05, H + 0.092, p * 0.55 - 0.06], [l * 0.12 - 0.06, H + 0.095, p * 0.55 - 0.05], MAT.BRONZE, C.or)
  madrier(m, [l * 0.3, H + 0.04, p * 0.5], [l * 0.3 + 0.22, H + 0.04, p * 0.5], 0.09, 0.08, nuancer(C.boisClair, 0.9))
  for (let i = 0; i < 6; i++) fil(m, [[l * 0.3 + 0.02 + i * 0.036, H + 0.05, p * 0.5 + (i % 2) * 0.03 - 0.015, 0.007], [l * 0.3 + 0.02 + i * 0.036 + (R() - 0.5) * 0.02, H + 0.16 + R() * 0.05, p * 0.5 + (i % 2) * 0.03 - 0.015, 0.01]], MAT.BRONZE, i % 2 ? NOIR_METAL : [168, 120, 66], 4)
  m.dans(0, H, p * 0.86, 0.5, () => {
    fil(m, [[-0.12, 0.02, 0, 0.011], [0.14, 0.02, 0, 0.012]], MAT.BOIS, C.boisClair, 5)
    madrier(m, [0.13, 0.025, -0.05], [0.13, 0.025, 0.06], 0.04, 0.045, NOIR_METAL, { mat: MAT.BRONZE })
  })
  // dessous : un panier de chutes ; appuyé au mur, le bois d'un grand bouclier qu'on n'a pas encore vêtu de bronze
  a.panier(-l * 0.2, p * 0.5, 0.95, [150, 104, 60])
  if (riche) {
    m.dans(l * 0.24, H + 0.29, 0.07, 0, () => {
      m.poutre([0, 0, 0], [0, 0.0, 0.03], 0.3, MAT.BOIS, nuancer(C.boisClair, 0.85), 18, 0.29)
      for (const v of [-0.13, 0, 0.13]) m.quad([-0.26, v - 0.008, 0.032], [0.26, v - 0.008, 0.032], [0.26, v + 0.008, 0.032], [-0.26, v + 0.008, 0.032], MAT.UNI, C.boisSombre)
      const p: number[][] = []
      for (let i = 0; i <= 11; i++) p.push([sin(i * 0.36 - 1) * 0.292, cos(i * 0.36 - 1) * 0.292, 0.026, 0.017])
      fil(m, p, MAT.BRONZE, [186, 134, 70], 5)
      for (let i = 0; i < 9; i++) cheville(m, [sin(i * 0.7) * 0.24, cos(i * 0.7) * 0.24, 0.032], [0, 0, 1], 0.013, 0.012, C.bronze, MAT.BRONZE)
    })
  }
  bribes(m, R, 0, H, p * 0.5, l * 0.42, 26, [0.04, 0.022], [C.bronze, C.or, NOIR_METAL], { ez: 0.4, mat: MAT.BRONZE, haut: 0.02 })
}

/** l'abri du premier forgeron : des fourches plantées, un toit de paille à deux pentes inégales, un mur de torchis au nord que le feu noircit */
function abriDeForge(a: Atelier, R: Alea, fumee: (x: number, y: number) => number): void {
  const { m } = a
  const [X0, X1, ZN, ZF, ZS] = [-3.0, 0.02, -1.92, -0.72, 1.15]
  const [HN, HF, HS] = [1.62, 2.95, 1.98]
  for (const x of [X0, X1]) {
    fourche(m, R, x, 0, ZF, HF - 0.12, 0.085, PI / 2)
    fourche(m, R, x, 0, ZS, HS - 0.06, 0.08, PI / 2)
    fourche(m, R, x, 0, ZN, HN - 0.06, 0.075, PI / 2)
    // l'entrait et la jambe de force : sans eux, le premier coup de vent la couche
    tors(m, R, [x + 0.07, HS - 0.16, ZS + 0.2], [x + 0.07, HS - 0.02, ZN - 0.15], 0.052)
    tors(m, R, [x + 0.05, 1.2, ZS - 0.04], [x + 0.05, HS + 0.12, ZS - 0.75], 0.038, { seg: 6 })
    for (const [y, z] of [[HS - 0.1, ZS], [HF - 0.1, ZF], [HN - 0.1, ZN]]) brelage(m, [x, y, z], [0, 1, 0], 0.088, 4)
  }
  for (const [y, z, r] of [[HF, ZF, 0.07], [HS, ZS, 0.062], [HN, ZN, 0.06]]) tors(m, R, [X0 - 0.42, y, z], [X1 + 0.42, y + 0.03, z], r, { r2: r * 0.8, seg: 8 })
  const pan = (z0: number, y0: number, sens: number) => (u: number, v: number): V3 => {
    const x = X0 - 0.36 + (X1 - X0 + 0.72) * (sens > 0 ? u : 1 - u)
    // la panne a fléchi au milieu, et le toit avec elle
    const f = 0.06 * sin(((x - X0) / (X1 - X0)) * PI)
    return [x, y0 + (HF + 0.07 - y0) * v - f * v, z0 + (ZF - z0) * v]
  }
  chaumer(a, R, pan(ZS + 0.42, HS - 0.12, 1), { ep: 0.19, perches: [0.3, 0.68], mousse: 0.2 })
  chaumer(a, R, pan(ZN - 0.42, HN - 0.36, -1), { ep: 0.19, perches: [0.45], mousse: 0.7 })
  faitage(a, R, [X0 - 0.45, HF + 0.24, ZF], [X1 + 0.45, HF + 0.24, ZF], 0.14, { bois: 4, pente: 0.62 })
  for (let i = 0; i < 6; i++) {
    const x = X0 - 0.2 + (i * (X1 - X0 + 0.4)) / 5
    tors(m, R, [x, HF - 0.01, ZF], [x, HS - 0.17, ZS + 0.5], 0.034, { seg: 5 })
    tors(m, R, [x, HF - 0.01, ZF], [x, HN - 0.4, ZN - 0.44], 0.032, { seg: 5 })
  }
  // le mur du nord : il dépasse l'abri pour garder le feu du vent, et s'y ruine
  const crete = (x: number) => 1.66 - 0.5 * doux(0.5, 1.55, x) + 0.09 * flou(x * 2.1, 1, 6)
  const trous = [[-2.3, 1.16, 0.4, 0.27], [-0.62, 0.62, 0.3, 0.22]] as const
  a.dans(0, 0, ZN + 0.07, 0, () => torchis(a, R, X0, 1.68, 0, crete, { trous, suie: (x, y) => 0.85 * fumee(x, y) }))
  a.dans(0, 0, ZN - 0.06, PI, () => torchis(a, R, -1.68, -X0, 0, (x) => crete(-x), { trous: [[2.2, 0.98, 0.42, 0.3], [-0.9, 0.55, 0.34, 0.2]] }))
  clayonnage(m, R, 0.45, 1.66, 1.0, 1.42, ZN, { tete: true })
  tors(m, R, [1.7, -0.1, ZN], [1.74, 1.55, ZN + 0.03], 0.062)
  tors(m, R, [0.55, -0.1, ZN - 0.1], [0.5, 1.72, ZN - 0.08], 0.05)
  // une claie contre le vent d'ouest
  a.dans(X0 - 0.02, 0, 0, PI / 2, () => clayonnage(m, R, 0.75, 1.85, 0, 1.25, 0, { tete: true, pas: 0.08 }))
  // sous le toit : des aulx, une outre, un panier que la fumée garde des rats
  for (const [x, z, l] of [[-2.2, 0.2, 0.5], [-1.9, 0.35, 0.35], [-0.6, 0.6, 0.42]]) {
    fil(m, [[x, HS - 0.02, z, 0.008], [x, HS - l, z, 0.009]], MAT.CHAUME, CORDE, 4)
    m.galbe(x, HS - l - 0.2, z, [[0.01, 0], [0.09, 0.05], [0.1, 0.12], [0.03, 0.21]], 8, l > 0.4 ? MAT.TISSU : MAT.CHAUME, l > 0.4 ? CUIR : [206, 190, 150])
  }
}
/** l'écran d'argile qui coiffe le foyer à demi, dressé contre le vent du nord : calciné dedans, fendu, lissé à la paume dehors */
function ecran(m: Maillage, R: Alea, x: number, z: number): void {
  const g = R() * 20
  const A = 1.62
  const h = (u: number) => 0.5 + 0.86 * sin(u * PI) ** 0.7 + 0.05 * flou(u * 9, 1, g)
  const P = (e: number) => (u: number, v: number): V3 => {
    const b = PI + A - u * 2 * A
    const q = (0.74 - 0.2 * v * v + e) * (1 + 0.03 * flou(u * 8, v * 5, g))
    return [x + sin(b) * q, 0.3 + v * h(u), z + cos(b) * q * 0.8]
  }
  const t: Teinte = [158, 118, 84]
  const fente = (u: number, v: number) => Math.max(...[0.22, 0.47, 0.71].map((c) => doux(0.018, 0.006, Math.abs(u - c - 0.03 * flou(v * 9, c * 40, g)))))
  surface(m, 34, 9, (u, v) => P(0.05)(1 - u, v), MAT.ENDUIT, (u, v) => meler(meler(nuancer(t, 0.9 + 0.14 * flou(u * 11, v * 6, g)), [198, 162, 120], 0.6 * doux(0.25, 0.5, flou(u * 7, v * 3, g + 3))), SUIE, 0.8 * doux(0.62, 1, v + 0.1 * flou(u * 12, 1, g)) + 0.7 * fente(1 - u, v)), { envers: true, du: 2.4, dv: 1.2 })
  surface(m, 22, 6, (u, v) => P(-0.05)(1 - u, v), MAT.ENDUIT, (_, v) => meler([176, 92, 52], SUIE, 0.35 + 0.6 * doux(0.15, 0.7, v)), { du: 2, dv: 1.2 })
  for (const [u0, u1, a0] of [[0, 1, 1]] as const) surface(m, 30, 1, (u, v) => { const q = P(0.05 - 0.1 * v)(u0 + (u1 - u0) * u, a0); return [q[0], q[1] + 0.012 * sin(v * PI), q[2]] }, MAT.ENDUIT, () => [88, 68, 54], { du: 2.4, dv: 0.1 })
}
/**
 * Le premier bas fourneau : une cheminée d'argile haute comme un homme, qui rougeoie
 * au bas et fume en haut. C'est elle qui dit « forge » depuis la rue ; deux outres de
 * chèvre la font respirer, et la scorie lui coule du pied.
 */
function premierFourneau(a: Atelier, R: Alea): void {
  const { m } = a
  const [x, z, r, H] = [3.05, -0.85, 0.76, 1.62]
  four(a, R, x, z, r, H)
  // les harts d'osier qui serrent l'argile : elle se fend, on la sangle
  for (const h of [0.86, 1.3]) {
    const p: number[][] = []
    for (let i = 0; i <= 18; i++) {
      const b = (i / 18) * 2 * PI
      const q = r * (h < 1 ? 0.95 : 0.76) + 0.022
      p.push([x + sin(b) * q, 0.24 + h + 0.02 * sin(b * 3), z + cos(b) * q, 0.022])
    }
    fil(m, p, MAT.CHAUME, (k) => nuancer(CORDE, k % 2 ? 0.7 : 0.9), 5)
  }
  // les deux outres et leurs tuyères : un coup l'une, un coup l'autre
  for (const [i, dz] of [[0, 0.18], [1, 0.72]]) {
    const [ox, oz] = [x - 1.32, z - 0.2 + dz]
    a.dans(ox, 0, oz, 0.22 * (i ? 1 : -1), () => {
      tourner(m, 0, 0.02, 0, [[0.12, 0], [0.24, 0.07], [0.27, 0.17], [0.2, i ? 0.27 : 0.33], [0.07, i ? 0.33 : 0.45], [0.05, i ? 0.4 : 0.54], [0, i ? 0.41 : 0.55]], 14, MAT.TISSU, (b, h) => nuancer(meler([150, 104, 68], [86, 58, 40], doux(0.05, 0.4, Math.abs(flou(cos(b) * 3, h * 7 + sin(b) * 2, i * 3)))), 0.9 + 0.1 * sin(b * 9)), { fin: 2, ez: 0.82, relief: (b, h) => 0.014 * sin(b * 9 + h * 6) * doux(0, 0.2, h) })
      fil(m, [[0.2, 0.13, 0, 0.055], [0.44, 0.15, -dz * 0.22 + 0.06, 0.042], [0.64, 0.19, -dz * 0.4 + 0.1, 0.05]], MAT.ENDUIT, [146, 92, 62], 8)
      brelage(m, [0.24, 0.135, 0], [1, 0, 0], 0.06, 3, 0.022)
      for (const s of [-1, 1]) fil(m, [[s * 0.03, i ? 0.4 : 0.54, 0, 0.012], [s * 0.1, i ? 0.46 : 0.6, 0.02, 0.011], [s * 0.16, i ? 0.45 : 0.6, 0.02, 0.012]], MAT.BOIS, C.boisClair, 5)
    })
  }
  // la coulée : elle est sortie rouge, elle a figé en langue
  talus(m, R, x, 0.01, z + 1.12, 0.5, 0.09, MAT.BRONZE, [70, 58, 54], { seg: 14, rangs: 4, rug: 0.3, ez: 1.25 })
  for (let i = 0; i < 5; i++) fil(m, [[x + (i - 2) * 0.1, 0.12, z + 0.85, 0.035], [x + (i - 2) * 0.13 + (R() - 0.5) * 0.1, 0.09, z + 1.15, 0.045], [x + (i - 2) * 0.16 + (R() - 0.5) * 0.16, 0.02, z + 1.4 + R() * 0.25, 0.03]], MAT.BRONZE, nuancer([82, 66, 58], 0.8 + R() * 0.5), 6, { bouts: true })
  // deux marches de pierre pour charger par le haut
  for (let i = 0; i < 2; i++) eclat(m, R, x + 0.95 - i * 0.04, 0.12 + i * 0.26, z - 0.35 - i * 0.24, 0.38 - i * 0.05, MAT.ROCHE, nuancer(C.pierre, 0.85 + i * 0.12), 0.3, 0.85)
}

export const forge: Batir = (a, n) => {
  const { m } = a
  const R = alea(4100 + n)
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
    const [EX, EZ] = [-0.25, 0.35]
    /** ce que la fumée a déposé sur le mur du fond : elle déborde de la hotte et stagne sous le plafond */
    const fumee = (x: number, y: number) => {
      const flanc = doux(1.5, 0.55, Math.abs(x - FX) + flou(x * 2, y * 1.6, 1) * 0.3)
      return Math.min(0.88, flanc * doux(0.5, 1.5, y) * 0.92 + 0.3 * doux(h - 1.1, h - 0.2, y + flou(x * 1.5, 1, 2) * 0.3) * doux(3, 0.8, Math.abs(x - FX)))
    }
    /** et sur le sol : le noir du foyer, du charbon qu'on traîne, de l'enclume */
    const crasse = (x: number, z: number) =>
      Math.min(0.82, 0.8 * doux(1.5, 0.3, Math.hypot((x - FX) * 0.7, z - F0 - 1) + flou(x * 2, z * 2, 3) * 0.25) + 0.7 * doux(1.05, 0.2, Math.hypot(x - w / 2 + 0.5, z - fz - 0.5) + flou(x * 3, z * 3, 5) * 0.2) + 0.5 * doux(0.95, 0.15, Math.hypot(x - EX, z - EZ) + flou(x * 3, z * 2, 7) * 0.2) + 0.36 * doux(0.75, 0.3, Math.hypot((x - 1.4) * 0.8, z - 1.0) + flou(x * 4, z * 4, 9) * 0.16))

    // LE BÂTI : l'atelier s'ouvre tout entier au sud, le foyer se voit de la rue
    if (n === 1) {
      abriDeForge(a, R, (x, y) => fumee(x, y + 0.3))
      // la terre battue de l'ouvrage, noire autour du feu, qui se perd dans l'herbe
      talus(m, R, -0.35, 0, -0.1, 2.5, 0.035, MAT.ENDUIT, [104, 84, 62], { seg: 22, rangs: 5, rug: 0.16, ez: 0.82 })
      talus(m, R, FX, 0.012, F0 + 1.05, 1.15, 0.03, MAT.ENDUIT, [62, 50, 42], { seg: 15, rangs: 3, rug: 0.2, ez: 0.6 })
    } else if (n === 2) {
      m.boite(0, 0.005, 0, w, 0.03, d, MAT.ENDUIT, [112, 92, 68])
      patineAuSol(m, -w / 2 + 0.1, w / 2 - 0.1, fz + 0.12, d / 2, 0.04, 14, 9, MAT.ENDUIT, (x, z) => meler([112, 92, 68], SUIE, crasse(x, z)), [fz, d / 2])
      a.dans(0, 0, fz, 0, () => {
        colombage(a, -w / 2, w / 2, h, P.creme, 0.7, fumee)
      })
      for (const s of [-1, 1]) a.dans((s * w) / 2, 0, 0, PI / 2, () => colombage(a, -d / 2, d / 2, h, P.creme))
      for (const s of [-1, 1]) {
        m.boite((s * w) / 2, 0, d / 2, 0.24, h, 0.24, MAT.BOIS, C.bois)
        madrier(m, [(s * w) / 2, h - 0.8, d / 2], [s * (w / 2 - 0.75), h - 0.1, d / 2], 0.1, 0.12, C.boisSombre)
        cheville(m, [s * (w / 2 - 0.1), h - 0.7, d / 2 + 0.05], [0, 0, 1], 0.02, 0.02)
        cheville(m, [s * (w / 2 - 0.62), h - 0.21, d / 2 + 0.05], [0, 0, 1], 0.02, 0.02)
        cheville(m, [(s * w) / 2, h - 0.08, d / 2 + 0.12], [0, 0, 1], 0.022, 0.022)
      }
      m.boite(0, h - 0.18, d / 2, w + 0.3, 0.2, 0.24, MAT.BOIS, C.bois, true)
      a.toiture(0, h, 0, w + 0.2, d, 1.75, MAT.CHAUME, C.chaume, P.creme, MAT.ENDUIT, 0.45)
      for (const s of [-1, 1]) a.dans((s * (w + 0.2)) / 2, 0, 0, (s * PI) / 2, () => comble(a, R, d, h + 0.04, 1.71, { t: nuancer(P.creme, 0.94) }))
      // la fumée du foyer sort au faîte  ; les rives se croisent aux deux pignons
      lanterneau(a, R, -0.95, h + 1.98, 0, 1.4)
      a.fumee(-0.95, h + 2.75, 0, 0.45)
      for (const s of [-1, 1]) rives(m, R, s * ((w + 0.2) / 2 + 0.49), h + 1.93, d / 2 + 0.45, 1.75 / (d / 2))
      // la vaisselle du bronzier, pendue à la poutre : elle prend le soleil et dit le métier de loin
      for (const [x, r, l] of [[-1.93, 0.19, 0.42], [-1.47, 0.14, 0.3], [-1.05, 0.17, 0.36], [1.52, 0.15, 0.32], [1.93, 0.2, 0.42]] as const) {
        const y = h - 0.24 - l - r * 1.5
        tourner(m, x, y, d / 2 + 0.19, [[0.01, 0], [r * 0.6, 0.02], [r, r * 0.6], [r * 0.96, r * 1.15], [r * 0.8, r * 1.35], [r * 0.95, r * 1.5]], 14, MAT.BRONZE, () => nuancer(C.bronze, 0.86 + r))
        fil(m, [[x - r * 0.9, y + r * 1.4, d / 2 + 0.19, 0.01], [x, y + r * 1.5 + l * 0.75, d / 2 + 0.19, 0.012], [x + r * 0.9, y + r * 1.4, d / 2 + 0.19, 0.01]], MAT.BRONZE, C.bronze, 5)
        fil(m, [[x, y + r * 1.5 + l * 0.7, d / 2 + 0.19, 0.009], [x, h - 0.02, d / 2 + 0.15, 0.009]], MAT.CHAUME, CORDE, 4)
      }
      // la cour : ce qui n'a pas sa place dedans et qu'on ne laisse pas à la pluie longtemps
      peauTendue(a, R, 4.75, 0, 1.75, -0.6, 1)
      banc(a, R, -0.55, 0, 3.55, 1.3, 0.1)
      fagot(m, R, -3.05, 0, -1.75, 1.3, 0.18, 0.4, 1.4)
      autel(a, R, 2.75, 0, 1.95, -0.25)
      porteJarres(a, R, -2.75, 0, 2.1, 0.5, 1.35)
      monceau(m, R, 4.55, 0, 0.35, 0.62, 0.5, 90, CHARBON, 0.095)
      // le mur du nord, contre lequel passe la rue : du bois, des jarres, une roue de rechange
      bucher(a, R, -1.1, 0, fz - 0.42, 1.7, 8, PI, 0.44)
      a.amphore(0.55, fz - 0.42, 1.15)
      a.amphore(0.92, fz - 0.36, 0.95)
      a.panier(1.4, fz - 0.42, 1.2)
      // le bûcher et sa réserve, sous un auvent bas
      a.dans(-w / 2 - 0.62, 0, -0.35, OUEST, () => {
        for (const x of [-1, 1]) m.poutre([x, 0, 0.42], [x, 1.45, 0.42], 0.05, MAT.BOIS, C.bois, 6)
        a.dans(0, 0, 0, 0, () => appentis(a, 2.1, 0.8, 1.85, 1.5, MAT.CHAUME, C.chaume))
        for (let r = 0; r < 6; r++) for (let i = 0; i < 11; i++) quartier(m, R, -0.9 + i * 0.17 + (r % 2) * 0.08, 0.06 + r * 0.14, -0.02 + R() * 0.06, 0.52 + R() * 0.08, 0.1, PI / 2)
      })
    } else {
      const t = C.pierreClaire
      m.boite(0, -0.02, 0, w + 0.5, 0.045, d + 0.6, MAT.PIERRE, C.pierre)
      patineAuSol(m, -w / 2 + 0.15, w / 2 - 0.15, fz + 0.15, d / 2 + 0.2, 0.03, 18, 12, MAT.PIERRE, (x, z) => meler(C.pierre, SUIE, crasse(x, z)), [-(d + 0.6) / 2, (d + 0.6) / 2])
      // l'ancien mur de moellon sert de pied au grand appareil
      for (const [x, z, l, p] of [[0, fz, w + 0.24, 0.24], [-w / 2, 0, 0.24, d], [w / 2, 0, 0.24, d]]) {
        m.boite(x, 0, z, l + 0.06, 0.55, p + 0.06, MAT.MOELLON, C.pierre)
        m.boite(x, 0.55, z, l, h - 0.55, p, MAT.PIERRE, t)
        m.boite(x, h - 0.5, z, l + 0.03, 0.14, p + 0.03, MAT.ENDUIT, P.bleu, true)
        m.boite(x, h - 0.35, z, l + 0.05, 0.05, p + 0.05, MAT.ENDUIT, P.ocre, true)
      }
      patine(m, FX - 1.75, w / 2 - 0.12, 0.56, h - 0.5, fz + 0.125, 16, 9, MAT.PIERRE, (x, y) => meler(t, SUIE, fumee(x, y)))
      for (const s of [-1, 1]) a.dans((s * w) / 2 + s * 0.12, 0, 0.1, (s * PI) / 2, () => a.fenetre(0, 1.35, 0, 0.6, 0.6, null))
      if (n === 3) {
        for (const x of [-w / 2 + 0.05, -1.65, w / 2 - 0.05]) {
          a.colonne(x, d / 2, 0, h - 0.16, 0.13, MAT.BOIS, x === -1.65 ? P.rouge : C.bois)
          for (const s of [-1, 1]) if (Math.abs(x + s * 0.5) < w / 2) madrier(m, [x + s * 0.06, h - 0.72, d / 2], [x + s * 0.55, h - 0.18, d / 2], 0.08, 0.1, C.boisSombre)
          cheville(m, [x, h - 0.27, d / 2 + 0.16], [0, 0, 1], 0.022, 0.02)
        }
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
        // le plafond de la halle : des solives que vingt ans de forge ont tannées
        m.quad([-w / 2, h - 0.012, fz], [w / 2, h - 0.012, fz], [w / 2, h - 0.012, d / 2 - 0.1], [-w / 2, h - 0.012, d / 2 - 0.1], MAT.BOIS, [84, 62, 44])
        for (let i = 0; i < 9; i++) {
          const x = -w / 2 + 0.32 + (i * (w - 0.64)) / 8
          if (Math.abs(x - FX) > 0.42) madrier(m, [x, h - 0.09, fz + 0.1], [x, h - 0.09, d / 2 - 0.1], 0.12, 0.15, meler([112, 82, 56], SUIE, 0.25 + 0.5 * doux(2.4, 0.3, Math.abs(x - FX))), { ch: 0.014 })
        }
        for (const s of [-1, 1]) m.boite((s * w) / 2, 0, d / 2 - 0.2, 0.34, h, 0.34, MAT.PIERRE, nuancer(t, 1.05))
        m.boite(-1.75, 1.9, fz + 0.14, 1.5, 0.9, 0.04, MAT.ENDUIT, P.rouge)
        for (let i = 0; i < 7; i++) {
          // les flammes peintes au-dessus des outils
          const x = -2.35 + i * 0.2
          m.quad([x - 0.08, 1.98, fz + 0.165], [x + 0.08, 1.98, fz + 0.165], [x + 0.02, 2.38 + (i % 2) * 0.16, fz + 0.165], [x - 0.02, 2.38 + (i % 2) * 0.16, fz + 0.165], MAT.ENDUIT, P.ocre)
        }
      }
      // la cour, pavée autour de ce qui y travaille ; elle se salit devant le four et autour de la fosse
      const sale = (x: number, z: number) => Math.min(0.62, 0.62 * doux(1.5, 0.3, Math.hypot(x - OX, z - OZ - 1.2)) + (n === 4 ? 0.26 * doux(1.7, 0.7, Math.hypot(x + 3.35, z - 3.55)) : 0) + 0.32 * doux(0.9, 0.2, Math.hypot(x - LX - 3, z - LZ - 0.4)) + 0.2 * doux(0.1, 0.7, flou(x * 0.9, z * 1.1, 4)))
      dallage(a, -w / 2 - 1.2, OX + 0.9, d / 2 + 0.35, n === 4 ? 4.9 : 4.1, C.pierre, undefined, (x, z, t) => meler(t, [66, 54, 44], sale(x, z)))
    }

    // LE FOYER
    if (n === 1) {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 13; i++) {
          const b = (i + r * 0.5) * 0.4833
          m.sphere(FX + sin(b) * (0.68 - r * 0.02), 0.08 + r * 0.155, F0 + 0.5 + cos(b) * (0.52 - r * 0.02), 0.155 + m.rnd() * 0.03, MAT.ROCHE, meler(nuancer(C.pierre, 0.75 + m.rnd() * 0.4), SUIE, r * 0.22), 7, 0.105)
        }
      m.tour(FX, 0, F0 + 0.5, [[0.6, 0], [0.58, 0.46]], 14, MAT.ENDUIT, [88, 68, 52], false, 0.74)
      ecran(m, R, FX, F0 + 0.5)
      brasier(a, R, FX, 0.46, F0 + 0.48, 1.02, 0.7, 70)
      a.fumee(FX, 1.7, F0 + 0.4, 1.4)
    } else {
      m.boite(FX, 0, F0 + 0.5, 1.5, 0.44, 1, MAT.MOELLON, meler(C.pierreSombre, SUIE, 0.25))
      // la margelle, faite de pierres rapportées et cuites, ébréchées par la pelle
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) madrier(m, [FX + s * 0.68, 0.495 + R() * 0.012, F0 + 0.02 + i * 0.33], [FX + s * 0.68, 0.495 + R() * 0.012, F0 + 0.33 + i * 0.33], 0.17, 0.11, meler(C.pierre, SUIE, 0.3 + R() * 0.35), { mat: MAT.ROCHE, ch: 0.022 })
      for (let i = 0; i < 4; i++) madrier(m, [FX - 0.75 + i * 0.376, 0.47 + R() * 0.01, F0 + 0.96], [FX - 0.75 + i * 0.376 + 0.365, 0.47 + R() * 0.01, F0 + 0.96], 0.15, 0.07, meler(C.pierre, SUIE, 0.35 + R() * 0.35), { mat: MAT.ROCHE, ch: 0.02 })
      m.boite(FX, 0.44, F0 + 0.02, 1.5, 1.14, 0.06, MAT.ENDUIT, [58, 46, 38])
      briques(m, R, FX - 0.75, FX + 0.75, 0.46, 1.56, F0 + 0.055, 0.215, 0.092, (x, y) => meler([150, 84, 52], SUIE, Math.min(0.9, 0.25 + 0.6 * doux(0.1, 0.72, Math.abs(x - FX)) + 0.5 * doux(0.9, 1.5, y))))
      brasier(a, R, FX, 0.47, F0 + 0.48, 1.2, 0.84, 130)
      const mh = n === 2 ? MAT.MOELLON : MAT.ENDUIT
      const th = n === 2 ? C.pierre : nuancer(P.terre, 0.95)
      hotte(a, FX, F0, 1.6, 1.6, 1.05, h, 0.66, 0.66, mh, th)
      const top = [0, 0, h + 2.05, h + 1.9, h + 2.7][n]
      m.boite(FX, h, F0 + 0.31, 0.62, top - h, 0.62, mh, th)
      m.boite(FX, top, F0 + 0.31, 0.8, 0.1, 0.8, MAT.PIERRE, C.pierreClaire, true)
      for (const s of [-1, 1]) m.boite(FX + s * 0.27, top + 0.1, F0 + 0.31, 0.1, 0.2, 0.62, mh, nuancer(th, 0.4))
      m.boite(FX, top + 0.3, F0 + 0.31, 0.82, 0.07, 0.82, MAT.UNI, C.toitSombre, true)
      a.fumee(FX, top + 0.45, F0 + 0.31, 1.3 + n * 0.2)
      // sur le manteau : une lampe, un pot d'huile, l'idole du dieu boiteux
      m.sphere(FX - 0.5, 1.64, F0 + 1.06, 0.05, MAT.UNI, C.argile, 8, 0.03)
      a.amphore(FX + 0.5, F0 + 1.05, 0.3, 1.61)
      if (riche(n)) m.galbe(FX, 1.61, F0 + 1.05, [[0.05, 0], [0.04, 0.08], [0.05, 0.16], [0.02, 0.19], [0.035, 0.23], [0, 0.27]], 9, MAT.BRONZE, C.or, 1, 2)
      // le tisonnier et la pelle, posés contre la margelle
      fil(m, [[FX + 0.98, 0.02, F0 + 0.95, 0.012], [FX + 0.84, 0.85, F0 + 0.52, 0.013], [FX + 0.8, 0.98, F0 + 0.42, 0.016]], MAT.BRONZE, NOIR_METAL, 5)
      fil(m, [[FX + 1.1, 0.12, F0 + 0.75, 0.016], [FX + 0.9, 1.05, F0 + 0.2, 0.017]], MAT.BOIS, C.bois, 5)
      m.quad([FX + 1.04, -0.0, F0 + 0.78], [FX + 1.24, -0.0, F0 + 0.8], [FX + 1.18, 0.22, F0 + 0.7], [FX + 1.0, 0.22, F0 + 0.7], MAT.BRONZE, NOIR_METAL)
    }
    // de grandes langues au cœur, des petites qui courent sur le charbon
    const feu: [number, number, number][] = [[-0.06, 0.36, 0.62], [-0.3, 0.42, 0.4], [0.24, 0.34, 0.48], [0.4, 0.5, 0.26], [-0.12, 0.6, 0.24], [0.1, 0.56, 0.3], [-0.42, 0.62, 0.18]]
    for (const [x, z, f] of n === 1 ? feu.slice(0, 5) : feu) a.flamme(FX + x, 0.49, F0 + z, f, 0)
    a.feux.push([...m.monde([FX, 0.95, F0 + 0.6]), 2.4])

    // la caisse du soufflet et sa tuyère : le plateau est dans les mains du souffleur
    const SZ = F0 + 0.52
    a.dans(-0.72, 0, SZ, 0, () => {
      for (const x of [-0.36, 0.36]) for (const z of [-0.26, 0.26]) madrier(m, [x * 1.06, 0, z * 1.08], [x, 0.3, z], 0.07, 0.07, C.bois)
      m.boite(0, 0.2, 0, 0.94, 0.06, 0.66, MAT.BOIS, C.boisClair, true)
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i++) madrier(m, [-0.47, 0.31 + i * 0.1, s * 0.31], [0.47, 0.31 + i * 0.1, s * 0.31], 0.045, 0.096, nuancer(C.bois, 0.86 + R() * 0.3))
        madrier(m, [s * 0.45, 0.36, -0.29], [s * 0.45, 0.36, 0.29], 0.045, 0.195, nuancer(C.bois, 0.9))
        // des sangles de cuir cloutées : le bois travaille à la chaleur
        for (const x of [-0.32, 0.32]) {
          m.quad([x - 0.03, 0.21, s * 0.337], [x + 0.03, 0.21, s * 0.337], [x + 0.03, 0.462, s * 0.337], [x - 0.03, 0.462, s * 0.337], MAT.TISSU, CUIR)
          for (const y of [0.26, 0.42]) cheville(m, [x, y, s * 0.337], [0, 0, s], 0.012, 0.01, C.bronze, MAT.BRONZE)
        }
      }
      // la peau de chèvre, plissée dans sa caisse
      nappe(m, [[-0.42, 0.42, 0.28], [0.42, 0.42, 0.28], [0.42, 0.42, -0.28], [-0.42, 0.42, -0.28]], 14, 3, MAT.TISSU, (u) => nuancer(CUIR, 0.7 + 0.35 * Math.abs(sin(u * 22))), { relief: (u, v) => sin(u * 22) * 0.02 - 0.03 * sin(v * PI) })
      m.poutre([0.45, 0.36, 0], [0.8, 0.44, 0], 0.075, n === 1 ? MAT.ENDUIT : MAT.BRONZE, n === 1 ? C.argile : C.bronze, 10, 0.05)
      m.poutre([0.76, 0.43, 0], [0.98, 0.49, 0], 0.062, MAT.ENDUIT, [82, 58, 46], 9, 0.05)
      brelage(m, [0.5, 0.375, 0], [1, 0.2, 0], 0.082, 4)
    })

    // l'enclume : une pierre dure d'abord, puis le bronze et sa bigorne
    m.cylindre(EX, 0, EZ, 0.25, 0.3, 14, MAT.BOIS, C.bois)
    if (n === 1) {
      m.boite(EX, 0.28, EZ, 0.48, 0.255, 0.32, MAT.ROCHE, C.pierreSombre)
      m.boite(EX, 0.5, EZ, 0.4, 0.036, 0.25, MAT.ROCHE, nuancer(C.pierreSombre, 1.15))
    } else {
      m.tour(EX, 0.18, EZ, [[0.25, 0], [0.265, 0.01], [0.265, 0.05], [0.25, 0.06]], 14, MAT.BRONZE, C.bronze)
      const nu: Teinte = [104, 88, 72]
      madrier(m, [EX - 0.19, 0.33, EZ], [EX + 0.19, 0.33, EZ], 0.25, 0.07, nuancer(nu, 0.85), { mat: MAT.BRONZE, ch: 0.02 })
      madrier(m, [EX - 0.115, 0.405, EZ], [EX + 0.115, 0.405, EZ], 0.15, 0.11, nuancer(nu, 0.75), { mat: MAT.BRONZE, ch: 0.03 })
      madrier(m, [EX - 0.24, 0.4925, EZ], [EX + 0.23, 0.4925, EZ], 0.21, 0.085, nu, { mat: MAT.BRONZE, ch: 0.014, bout: [148, 118, 80] })
      fil(m, [[EX + 0.2, 0.488, EZ, 0.055], [EX + 0.32, 0.492, EZ, 0.045], [EX + 0.43, 0.504, EZ, 0.026], [EX + 0.5, 0.514, EZ, 0.006]], MAT.BRONZE, (k) => nuancer(nu, 0.95 + k * 0.16), 8)
      // la table, polie par les coups
      nappe(m, [[EX - 0.23, 0.5362, EZ + 0.09], [EX + 0.22, 0.5362, EZ + 0.09], [EX + 0.22, 0.5362, EZ - 0.09], [EX - 0.23, 0.5362, EZ - 0.09]], 5, 3, MAT.BRONZE, (u, v) => meler(nu, [214, 176, 118], doux(0.62, 0.1, Math.hypot(u - 0.48, (v - 0.5) * 0.9))))
      // les pinces au repos contre le billot
      fil(m, [[EX - 0.42, 0.01, EZ + 0.2, 0.012], [EX - 0.3, 0.26, EZ + 0.1, 0.012], [EX - 0.25, 0.4, EZ + 0.07, 0.015]], MAT.BRONZE, NOIR_METAL, 4)
      fil(m, [[EX - 0.4, 0.01, EZ + 0.26, 0.012], [EX - 0.31, 0.26, EZ + 0.13, 0.012], [EX - 0.26, 0.4, EZ + 0.06, 0.015]], MAT.BRONZE, NOIR_METAL, 4)
    }
    // les battitures : ce qui saute du métal et noircit le sol alentour
    bribes(m, R, EX, n === 1 ? 0.002 : 0.034, EZ, 0.8, 90, [0.026, 0.02], [[58, 50, 46], [72, 60, 52], [50, 44, 42], [150, 104, 58]], { serre: 0.7 })
    bribes(m, R, FX + 0.1, n === 1 ? 0.002 : 0.034, F0 + 1.25, 0.95, 60, [0.034, 0.028], [...CHARBON, CENDRE[1]], { ez: 0.42 })

    // l'auge de trempe
    const QX = 1.45
    const QZ = 0.75
    if (n === 1) {
      m.poutre([QX - 0.45, 0.2, QZ], [QX + 0.45, 0.2, QZ], 0.21, MAT.BOIS, C.bois, 12)
      m.boite(QX, 0.24, QZ, 0.82, 0.18, 0.44, MAT.BOIS, C.bois)
      m.boite(QX, 0.4, QZ, 0.66, 0.025, 0.34, MAT.BRONZE, [58, 82, 90])
    } else {
      cuve(m, QX, 0, QZ, 0.84, 0.52, 0.44, 0.075, MAT.PIERRE, C.pierreClaire, 0.36)
      // un chiffon sèche au bord
      m.panneau([[QX + 0.12, 0.2, QZ + 0.275], [QX + 0.33, 0.17, QZ + 0.275], [QX + 0.32, 0.455, QZ + 0.265], [QX + 0.13, 0.455, QZ + 0.265]], [[0, 0], [0.2, 0], [0.2, 0.3], [0, 0.3]], [0, 0.1, 1], MAT.TISSU, [138, 118, 92])
    }

    // les outils, chacun à sa cheville
    const zo = n === 1 ? -1.75 : fz + (n === 2 ? 0.1 : 0.125)
    const xo = n === 1 ? -2.7 : -w / 2 + 0.3
    madrier(m, [xo - 0.08, 1.45, zo + 0.02], [xo + 1.36, 1.45, zo + 0.02], 0.045, 0.085, C.boisSombre, { ch: 0.01 })
    if (n === 1) for (const x of [xo, xo + 1.28]) m.poutre([x, 0, zo], [x, 1.5, zo], 0.035, MAT.BOIS, C.bois, 6)
    ;(['pince', 'masse', 'pince', 'marteau', 'louche', 'pince', 'marteau'] as const).forEach((o, i) => outil(m, R, o, xo + 0.04 + i * 0.205, 1.47, zo + 0.04, 0.96, i % 2 ? [150, 108, 64] : NOIR_METAL))
    if (n > 1) {
      // à main droite du foyer : les longues pinces, la poche à couler
      const x0 = FX + 1.0
      const l = w / 2 - 0.2 - x0
      madrier(m, [x0, 1.62, zo + 0.02], [x0 + l, 1.62, zo + 0.02], 0.045, 0.08, [66, 48, 34], { ch: 0.01 })
      ;(['pince', 'louche', 'pince'] as const).forEach((o, i) => outil(m, R, o, x0 + 0.1 + (i * (l - 0.2)) / 2, 1.64, zo + 0.04, 1.08, NOIR_METAL))
      a.dans(-w / 2 + (n === 2 ? 0.08 : 0.13), 0, n === 2 ? 0.42 : 0.3, EST, () => etabliCiseleur(a, R, n === 2 ? 1.1 : 1.35, n === 2 ? 0.34 : 0.42, riche(n)))
    }
    // le charbon, les scories, le tablier pendu, l'eau, le repas
    if (n === 1) monceau(m, R, 3.75, 0.0, 0.7, 0.72, 0.62, 120, CHARBON, 0.095)
    else monceau(m, R, w / 2 - 0.52, 0.02, fz + 0.55, 0.44, 0.38, 74, CHARBON, 0.075)
    const sc: [number, number] = n === 1 ? [2.35, 1.5] : [OX + 0.1, -1.75]
    monceau(m, R, sc[0], 0, sc[1], 0.52, 0.28, 60, SCORIE, 0.09, MAT.BRONZE)
    bribes(m, R, sc[0], 0.01, sc[1], 0.85, 40, [0.07, 0.05], SCORIE, { serre: 0.4 })
    a.panier(n === 1 ? 3.0 : w / 2 - 0.42, n === 1 ? 1.05 : fz + 1.15, 1.1, [48, 42, 38])
    if (n > 1) tunique(a, -w / 2 + 0.32, 1.72, d / 2 - 0.3, [104, 74, 50], 0.95)
    seau(a, QX + 0.62, QZ + 0.05, n > 1 ? 0.03 : 0)
    if (n === 1) {
      a.dans(-2.1, 0, 1.9, 0.5, () => {
        bille(m, R, [-0.6, 0.18, 0.45], [0.6, 0.18, 0.45], 0.17, 10)
        m.cylindre(0, 0, -0.15, 0.25, 0.34, 12, MAT.BOIS, C.bois)
        repas(a, 0, 0.34, -0.15)
      })
      a.amphore(-2.55, 0.35, 1)
      a.amphore(-2.8, 0.1, 0.8)
      linge(a, -3.05, 1.25, -4.4, 2.5, 1.5, [[112, 80, 54], P.sable])
      premierFourneau(a, R)
      // les premiers bronzes, sur une peau : deux haches, une pointe, et le moule d'où ils sortent
      m.boite(1.3, 0, 2.6, 1.1, 0.03, 0.7, MAT.TISSU, [138, 104, 72])
      for (let i = 0; i < 3; i++) moule(m, R, 0.95 + i * 0.32, 0.03, 2.6, i, i ? null : 0.3)
      lingot(m, R, 1.72, 0.03, 2.32, 0.4, 0.62)
      // le trésor de l'atelier : quatre lingots en peau de bœuf, croisés sur deux rondins
      for (const x of [0.32, 0.84]) tors(m, R, [x, 0.05, 2.35], [x, 0.05, 2.95], 0.05, { seg: 6 })
      for (let i = 0; i < 4; i++) lingot(m, R, 0.58 + (R() - 0.5) * 0.05, 0.1 + i * 0.05, 2.65, (i % 2) * 0.16 + (R() - 0.5) * 0.1, 0.98)
      bucher(a, R, -3.62, 0, 0.1, 1.5, 6, PI / 2)
      peauTendue(a, R, 3.75, 0, 2.35, -0.75, 0.95)
      autel(a, R, 1.95, 0, -1.55, 0.2)
      fagot(m, R, -3.35, 0, -1.55, 1.15, 0.17, 0.2, 1.42)
      fagot(m, R, -3.55, 0, -1.2, 0.95, 0.15, 1.3)
      banc(a, R, -0.75, 0, 3.35, 1.25, 0.12)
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

    if (n >= 2) four(a, R, OX, OZ, 0.92, 1.75 + n * 0.22)
    if (n >= 2) {
      // la corde de bois qui l'attend, contre son flanc
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - (r >> 1); i++) quartier(m, R, OX + 1.18 + (R() - 0.5) * 0.05, 0.05 + r * 0.13, -0.3 + i * 0.19 + (r % 2) * 0.09, 0.42 + R() * 0.08, 0.105, 0)
      // les lingots en peau de bœuf, croisés sur leur palette
      for (let i = 0; i < 4; i++) madrier(m, [LX - 0.55, 0.05, LZ - 0.3 + i * 0.2], [LX + 0.55, 0.05, LZ - 0.3 + i * 0.2], 0.17, 0.045, nuancer(C.bois, 0.85 + R() * 0.3))
      for (const x of [-0.42, 0.42]) madrier(m, [LX + x, 0.014, LZ - 0.38], [LX + x, 0.014, LZ + 0.38], 0.09, 0.03, C.boisSombre)
      for (let e = 0; e < n * 1.5; e++)
        for (const s of e === Math.ceil(n * 1.5) - 1 ? [-1] : [-1, 1]) lingot(m, R, LX + s * 0.255 + (R() - 0.5) * 0.03, 0.075 + e * 0.047, LZ + (R() - 0.5) * 0.05, PI / 2 + (R() - 0.5) * 0.1 + (e % 2) * 0.05, 1.05)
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
      madrier(m, [VX - 0.55, 0.17, VZ], [VX + 0.55, 0.17, VZ], 0.52, 0.33, meler(C.pierre, SUIE, 0.25), { mat: MAT.PIERRE, ch: 0.03 })
      for (let i = 0; i < 3; i++) moule(m, R, VX - 0.33 + i * 0.33, 0.335, VZ, i, n === 4 || i ? 0.16 + i * 0.12 : null)
      // les gouttes perdues, et les moules à deux valves qui refroidissent debout, ficelés
      bribes(m, R, VX, 0.022, VZ + 0.32, 0.6, 30, [0.045, 0.035], [[182, 126, 66], NOIR_METAL, [150, 104, 58]], { mat: MAT.BRONZE, ez: 0.35 })
      for (let i = 0; i < 2; i++) a.dans(VX + 0.62 + i * 0.03, 0.02, VZ - 0.12 + i * 0.24, 0.15, () => {
        for (const s of [-1, 1]) madrier(m, [s * 0.036, 0, 0], [s * 0.036 - 0.05, 0.36, 0], 0.066, 0.17, nuancer([142, 120, 98], 0.9 + s * 0.08), { mat: MAT.ROCHE, haut: [0, 0, 1], ch: 0.012 })
        for (const y of [0.1, 0.27]) fil(m, [[0.09, y, 0.095, 0.011], [-0.1, y, 0.095, 0.011], [-0.1, y, -0.095, 0.011], [0.09, y, -0.095, 0.011], [0.09, y, 0.095, 0.011]], MAT.CHAUME, CORDE, 4)
      })
    }
    // le bassin que l'on martèle : chaque coup y laisse sa facette, et le bord attend encore d'être poli
    if (riche(n)) {
      tourner(m, LX + 3.1, 0, LZ + 0.55, [[0.12, 0], [0.32, 0.1], [0.4, 0.36], [0.38, 0.46], [0.42, 0.49], [0.36, 0.47], [0.28, 0.16], [0, 0.1]], 24, MAT.BRONZE, (b, h) => nuancer(h > 0.4 ? [200, 146, 78] : C.bronze, 0.84 + 0.26 * Math.abs(flou(b * 7, h * 26, 2))), { fin: 2, relief: (b, h) => (h < 0.42 ? flou(b * 7, h * 26, 2) * 0.007 : 0) })
      // la ferraille à refondre : ce qui revient de la guerre et des cuisines
      const [cx, cz] = n === 4 ? [-0.35, 4.05] : [-1.2, 3.75]
      a.panier(cx, cz, 1.5)
      for (let i = 0; i < 16; i++) eclat(m, R, cx + (R() - 0.5) * 0.36, 0.2 + R() * 0.12, cz + (R() - 0.5) * 0.36, 0.06 + R() * 0.05, MAT.BRONZE, nuancer(i % 4 ? C.bronze : [138, 134, 88], 0.8 + R() * 0.4), 0.04, i % 2 ? 0.7 : 0)
      for (let i = 0; i < 9; i++) {
        // des anses, des bords de vase, des fers de lance tordus dépassent du panier
        const b = R() * 6.28
        const [u, v] = [cx + sin(b) * 0.1, cz + cos(b) * 0.1]
        fil(m, [[u, 0.24, v, 0.013], [u + sin(b) * 0.09, 0.36 + R() * 0.08, v + cos(b) * 0.09, 0.014], [u + sin(b + 0.9) * 0.2, 0.34 + R() * 0.12, v + cos(b + 0.9) * 0.2, 0.009]], MAT.BRONZE, i % 3 ? C.bronze : [138, 134, 88], 4)
      }
      // un bouclier enfoncé d'un coup de masse, un casque sans cimier
      cabosse(m, [cx + 0.42, 0.25, cz + 0.12], norm([0.72, 0.36, 0.6]), 0.26)
      a.dans(cx - 0.36, 0.02, cz + 0.12, -0.7, () => m.galbe(0, 0, 0, [[0.1, 0], [0.105, 0.05], [0.115, 0.13], [0.095, 0.2], [0, 0.235]], 12, MAT.BRONZE, nuancer(C.bronze, 0.92), 1.15, 2))
    }
    if (n >= 4) {
      // le grand four de l'ouest, son soufflet à deux mains et son souffleur
      const GX = -w / 2 - 1.05
      four(a, R, GX, -0.75, 0.82, 2.5, false)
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
      coulee(a, R, -3.35, 3.55)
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
