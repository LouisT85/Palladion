import type { BuildingId } from '../../game/types'
import type { File12 } from '../file'
import { auvent } from '../chaume'
import { C, MAT, Maillage, OS, USURE, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import type { Obstacles } from '../obstacles'
import { bloc, houppier, tronc, type Essence, type Saison3D } from '../plantes'
import { Atelier, nuancer, P, PI, cos, sin } from './commun'
import { banniere, hutte, linge, logis, puits, stele, treille, trepied, type Genre } from './ville'

/*
 * ═══════════════════════ CE QUI HABITE ENTRE LES ÉDIFICES ═══════════════════════
 *
 * Une cité n'est pas une pelouse où l'on a posé des monuments. Entre eux il y a
 * des voisins, leurs murets, leurs potagers, leur bois, leurs bêtes. Tout grandit
 * avec la cité : quelques huttes au hameau, un quartier serré à la capitale.
 *
 * Rien ici n'empiète sur un domaine à bâtir, une rue, le terrain d'exercice ni le
 * pied du rempart : les cotes ont été vérifiées sur la grille d'`Obstacles`.
 */

export type EnVille = [e: Essence, x: number, z: number, k: number]
type Genus = 'poule' | 'chien' | 'dormeur' | 'chat' | 'chevre' | 'ane' | 'pigeon' | 'hirondelle'
/** une bête, chez elle : où, à quelle hauteur, et jusqu'où elle s'éloigne */
export type Bete = [g: Genus, x: number, z: number, lacet: number, rayon: number, y?: number]

export interface Vie {
  /** ce qui arrête : murs, meubles, bois */
  dur: Atelier
  /** ce que l'on traverse en froissant : salades, sarments, foin */
  tendre: Maillage
  plantes: EnVille[]
  betes: Bete[]
}

/** 0 à 4 : où en est la cité, tous domaines confondus */
export function rangDe(niv: Record<BuildingId, number>): number {
  const l = Object.values(niv)
  const moyenne = l.reduce((a, b) => a + b, 0) / l.length
  return moyenne < 0.15 ? 0 : Math.max(1, Math.min(4, Math.round(moyenne)))
}

const TERREAU: Teinte = [104, 80, 56]

/** un muret de pierre sèche le long d'une ligne brisée, ses pierres de couvrement de guingois */
function muret(a: Atelier, pts: [number, number][], h = 0.62): void {
  const { m } = a
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    a.dans((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
      m.boite(0, -0.05, 0, l + 0.2, h * 0.5 + 0.05, 0.4, MAT.MOELLON, nuancer(C.pierre, 1.05))
      m.boite(0, h * 0.5, 0, l + 0.12, h * 0.5 - 0.05, 0.33, MAT.MOELLON, nuancer(C.pierre, 1.12))
      for (let u = -l / 2; u < l / 2; ) {
        const w = 0.22 + m.rnd() * 0.24
        m.dans(u + w / 2, h - 0.07 + m.rnd() * 0.02, (m.rnd() - 0.5) * 0.05, (m.rnd() - 0.5) * 0.25, () => m.boite(0, 0, 0, w - 0.02, 0.1 + m.rnd() * 0.08, 0.36 + m.rnd() * 0.06, MAT.ROCHE, nuancer(C.pierreClaire, 0.85 + m.rnd() * 0.3)))
        u += w
      }
    })
  }
}
/** une claie d'osier tressé */
function claie(a: Atelier, pts: [number, number][], h = 0.7): void {
  const { m } = a
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(2, Math.round(l / 0.42))
    a.dans(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      for (let k = 0; k <= n; k++) m.poutre([(k * l) / n, -0.1, 0], [(k * l) / n + (m.rnd() - 0.5) * 0.05, h + m.rnd() * 0.14, 0], 0.032, MAT.BOIS, nuancer(C.bois, 0.85 + m.rnd() * 0.3), 5)
      for (let j = 0; j < 7; j++)
        for (let k = 0; k < n; k++) {
          const s = (j + k) % 2 ? 1 : -1
          const y = 0.08 + j * ((h - 0.1) / 7)
          m.poutre([(k * l) / n, y, s * 0.035], [((k + 1) * l) / n, y + 0.01, -s * 0.035], 0.026, MAT.BOIS, nuancer(C.boisClair, 0.7 + m.rnd() * 0.35), 4)
        }
    })
  }
}
/** un potager : planches de terre bombées, salades, choux, fèves sur leurs rames */
function potager(a: Atelier, v: Maillage, w: number, d: number, saison: Saison3D): void {
  const { m } = a
  m.boite(0, -0.02, 0, w, 0.05, d, MAT.ENDUIT, TERREAU)
  const n = Math.round(w / 0.62)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n
    m.poutre([x, -0.02, -d / 2 + 0.2], [x, -0.02, d / 2 - 0.2], 0.15, MAT.ENDUIT, nuancer(TERREAU, 0.85 + (i % 2) * 0.1), 8)
    const g = i % 4
    for (let z = -d / 2 + 0.32; z < d / 2 - 0.2; z += g === 2 ? 0.42 : 0.32) {
      const k = 0.8 + v.rnd() * 0.4
      if (saison === 'hiver' && g !== 0) continue
      if (g === 0) houppier(v, [x, 0.2, z], [0.13 * k, 0.09 * k, 0.13 * k], 11, 0.1, [118, 142, 96], { bouquets: 1, large: 1.1, long: 0.9, monte: 0.2, clair: 1.2, vent: 0 })
      else if (g === 1) houppier(v, [x, 0.17, z], [0.1 * k, 0.07, 0.1 * k], 8, 0.09, [138, 162, 74], { bouquets: 1, large: 1.1, long: 0.9, monte: 0.4, clair: 1.3, vent: 0 })
      else if (g === 2) {
        for (const s of [-1, 1]) v.poutre([x + s * 0.16, 0.05, z], [x, 1.15, z], 0.013, MAT.BOIS, C.boisClair, 4)
        houppier(v, [x, 0.6, z], [0.14, 0.46, 0.14], 20, 0.1, [104, 134, 66], { bouquets: 1, monte: 0.6, clair: 1.2 })
        for (let j = 0; j < 3; j++) v.sphere(x + (v.rnd() - 0.5) * 0.24, 0.35 + j * 0.24, z + 0.1, 0.022, MAT.UNI, [214, 200, 190], 4)
      } else for (let j = 0; j < 4; j++) v.poutre([x + (v.rnd() - 0.5) * 0.1, 0.1, z], [x + (v.rnd() - 0.5) * 0.2, 0.34 + v.rnd() * 0.12, z + (v.rnd() - 0.5) * 0.16], 0.011, MAT.UNI, [112, 140, 78], 4, 0.003)
    }
  }
}
/** une forme tournée, sans facettes : les crânes et les dômes que l'on voit de tout près */
const dome = (m: Maillage, x: number, y: number, z: number, p: [number, number][], seg: number, mat: number, t: Teinte) =>
  tronc(m, p.map(([r, h]): Noeud => [x, y + h, z, r]), seg, 0, t, 4, 0, mat)

/** le four à pain : dôme de terre, gueule noire, pelle appuyée */
function four(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 1.55, 0.5, 1.5, MAT.MOELLON, C.pierre)
  m.boite(0, 0.5, 0.1, 1.62, 0.07, 1.7, MAT.PIERRE, C.pierreClaire, true)
  dome(m, 0, 0.55, -0.05, [[0.7, 0], [0.69, 0.22], [0.55, 0.48], [0.28, 0.66], [0, 0.72]], 20, MAT.ENDUIT, P.terre)
  for (let i = 0; i < 7; i++) {
    const b = -1.35 + i * 0.45
    m.dans(sin(b) * 0.27, 0.58 + cos(b) * 0.27 + 0.02, 0.62, 0, () => m.boite(0, -0.06, 0, 0.15, 0.14, 0.18, MAT.PIERRE, C.toitSombre, true))
  }
  m.poutre([0, 0.62, 0.55], [0, 0.62, 0.69], 0.21, MAT.UNI, C.noir, 14)
  a.flamme(0, 0.57, 0.62, 0.26, 0.9)
  a.fumee(0, 1.4, -0.2, 0.7)
  m.poutre([0.85, 0, 0.75], [0.72, 1.5, 0.5], 0.022, MAT.BOIS, C.boisClair, 5)
  m.boite(0.86, 0, 0.77, 0.24, 0.32, 0.03, MAT.BOIS, C.boisClair)
  for (let i = 0; i < 4; i++) m.sphere(-0.55 + (i % 2) * 0.2, 0.63, 0.62 + Math.floor(i / 2) * 0.17, 0.095, MAT.ENDUIT, [178, 122, 66], 8, 0.055)
}
/** des bûches fendues, empilées contre deux piquets */
function bucher(a: Atelier, l: number): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([(s * l) / 2, -0.1, 0], [(s * l) / 2, 1.05, 0], 0.05, MAT.BOIS, C.boisSombre, 5)
  const n = Math.floor(l / 0.17)
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < n - (j % 2); i++) {
      const x = -l / 2 + 0.12 + (i + (j % 2) * 0.5) * 0.17
      const y = 0.08 + j * 0.15
      const e = (m.rnd() - 0.5) * 0.08
      const t = nuancer(C.bois, 0.7 + m.rnd() * 0.4)
      const r = 0.064 + m.rnd() * 0.022
      m.poutre([x, y, -0.24 + e], [x, y, 0.24 + e], r, MAT.BOIS, t, 8)
      const coupe = nuancer(C.boisClair, 0.85 + m.rnd() * 0.3)
      m.poutre([x, y, 0.24 + e], [x, y, 0.246 + e], r * 0.84, MAT.UNI, coupe, 8)
      m.poutre([x, y, 0.246 + e], [x, y, 0.249 + e], r * 0.4, MAT.UNI, nuancer(coupe, 0.8), 6)
    }
}
/** une grande jarre à provisions, ventrue, cordée */
function pithos(a: Atelier, x: number, z: number, k = 1): void {
  const { m } = a
  const t = nuancer(P.terre, 0.85 + m.rnd() * 0.3)
  m.galbe(x, 0, z, [[0.16 * k, 0], [0.34 * k, 0.3 * k], [0.4 * k, 0.62 * k], [0.32 * k, 0.92 * k], [0.21 * k, 1.04 * k], [0.27 * k, 1.12 * k], [0.19 * k, 1.1 * k]], 16, MAT.ENDUIT, t, 1, 3)
  m.tour(x, 1.05 * k, z, [[0.2 * k, 0], [0, 0.004]], 12, MAT.UNI, C.noir)
  for (const [y, r] of [[0.42, 0.375], [0.68, 0.4], [0.88, 0.345]]) m.tour(x, y * k, z, [[r * k, -0.015], [(r + 0.022) * k, 0.01], [r * k, 0.035]], 16, MAT.UNI, nuancer(t, 0.78))
}
function banc(a: Atelier, l: number): void {
  a.m.boite(0, 0.36, 0, l, 0.08, 0.42, MAT.PIERRE, C.pierreClaire, true)
  for (const s of [-1, 1]) a.m.boite((s * l) / 2 - s * 0.22, 0, 0, 0.18, 0.36, 0.34, MAT.PIERRE, C.pierre)
}
/** la fontaine de quartier : un mur, deux mufles, une auge */
function fontaine(a: Atelier, belle: boolean): void {
  const { m } = a
  m.boite(0, 0, -0.3, 2, 1.5, 0.34, belle ? MAT.PIERRE : MAT.MOELLON, C.pierreClaire)
  m.boite(0, 1.5, -0.3, 2.2, 0.12, 0.5, MAT.PIERRE, C.pierreClaire, true)
  if (belle) m.dans(0, 1.62, -0.3, 0, () => m.toit(0, 0, 0, 0.42, 2, 0.4, MAT.PIERRE, C.pierreClaire, P.bleu, MAT.ENDUIT, 0.05))
  for (const [x, z, w, d] of [[0, 0.72, 2, 0.14], [-0.93, 0.3, 0.14, 0.9], [0.93, 0.3, 0.14, 0.9]]) m.boite(x, 0, z, w, 0.52, d, MAT.PIERRE, nuancer(C.pierreClaire, 0.95))
  m.quad([-0.88, 0.42, 0.66], [0.88, 0.42, 0.66], [0.88, 0.42, -0.14], [-0.88, 0.42, -0.14], MAT.BRONZE, [52, 84, 92])
  for (const s of [-1, 1]) {
    m.sphere(s * 0.45, 0.98, -0.1, 0.11, MAT.BRONZE, C.bronze, 9)
    for (let k = 0; k < 4; k++) m.poutre([s * 0.45, 0.94 - k * k * 0.035, 0 + k * 0.08], [s * 0.45, 0.94 - (k + 1) ** 2 * 0.035, 0.08 + k * 0.08], 0.014, MAT.BRONZE, [170, 198, 204], 4)
  }
  a.amphore(1.35, 0.5, 0.95)
}
/** une borne d'Hermès au carrefour */
function herme(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 0.5, 0.16, 0.5, MAT.PIERRE, C.pierre)
  m.boite(0, 0.16, 0, 0.27, 1.15, 0.22, MAT.MARBRE, P.marbre)
  for (const s of [-1, 1]) m.boite(s * 0.19, 1.02, 0, 0.13, 0.11, 0.12, MAT.MARBRE, P.marbre, true)
  // les épaules tombent vers le cou ; un visage : arcades, yeux, nez, bouche
  dome(m, 0, 1.28, 0, [[0.13, 0], [0.075, 0.045], [0.07, 0.1], [0.07, 0.16]], 14, MAT.MARBRE, P.marbre)
  m.sphere(0, 1.51, -0.005, 0.102, MAT.MARBRE, P.marbre, 16, 0.128)
  m.sphere(0, 1.43, 0.035, 0.066, MAT.MARBRE, nuancer(P.marbre, 0.9), 12, 0.075)
  m.sphere(0, 1.6, -0.01, 0.092, MAT.MARBRE, nuancer(P.marbre, 0.86), 12, 0.062)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.038, 1.525, 0.088, 0.015, MAT.MARBRE, nuancer(P.marbre, 0.8), 7, 0.01)
    m.poutre([s * 0.014, 1.548, 0.099], [s * 0.066, 1.545, 0.082], 0.009, MAT.MARBRE, P.marbre, 5)
    m.sphere(s * 0.1, 1.505, 0.005, 0.016, MAT.MARBRE, P.marbre, 6, 0.028)
  }
  m.poutre([-0.02, 1.452, 0.092], [0.02, 1.452, 0.092], 0.008, MAT.MARBRE, nuancer(P.marbre, 0.75), 5)
  m.poutre([0, 1.545, 0.094], [0, 1.484, 0.112], 0.011, MAT.MARBRE, P.marbre, 6, 0.017)
  // la barbe en coin et la chevelure en bouclettes
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4
    m.poutre([u * 0.062, 1.445 + u * u * 0.045, 0.082 - u * u * 0.04], [u * 0.036, 1.335 + u * u * 0.035, 0.092 - u * u * 0.025], 0.021, MAT.MARBRE, nuancer(P.marbre, 0.86 + (i % 2) * 0.08), 5, 0.008)
  }
  for (let j = 0; j < 4; j++) for (let i = 0; i < [15, 15, 12, 7][j]; i++) {
    const b = (i * 2 * PI) / [15, 15, 12, 7][j] + j * 0.2
    if (j === 0 && cos(b) > 0.2) continue
    const q = [0.099, 0.098, 0.08, 0.046][j]
    m.sphere(sin(b) * q, [1.55, 1.59, 1.628, 1.654][j], cos(b) * q - 0.008, 0.023, MAT.MARBRE, nuancer(P.marbre, 0.86 + (i % 3) * 0.06), 5, 0.02)
  }
}
/** l'appentis de l'âne : trois murs bas, un toit, sa mangeoire ; ouvert vers +Z */
function etable(a: Atelier, v: Maillage, chaume: boolean): void {
  const { m } = a
  m.boite(0, 0, -0.85, 3.1, 1.5, 0.24, MAT.MOELLON, C.pierre)
  m.boite(-1.45, 0, 0, 0.24, 1.2, 1.6, MAT.MOELLON, C.pierre)
  for (const x of [-1.45, 0.1, 1.45]) {
    m.poutre([x, 0, 0.8], [x, 1.8, 0.8], 0.07, MAT.BOIS, C.bois, 6)
    m.poutre([x, 1.75, 1], [x, 2.3, -1.05], 0.05, MAT.BOIS, C.boisSombre, 5)
  }
  m.poutre([-1.7, 1.76, 0.82], [1.7, 1.76, 0.82], 0.055, MAT.BOIS, C.boisSombre, 6)
  const mat = chaume ? MAT.CHAUME : MAT.TUILE
  m.quad([-1.75, 1.84, 1.15], [1.75, 1.84, 1.15], [1.75, 2.4, -1.15], [-1.75, 2.4, -1.15], mat, chaume ? P.chaume : C.toit)
  if (chaume) auvent(m, [-1.75, 1.84, 1.15], [1.75, 1.84, 1.15], [1.75, 2.4, -1.15], [-1.75, 2.4, -1.15], P.chaume, { dessous: 0.08 })
  m.quad([1.75, 1.79, 1.15], [-1.75, 1.79, 1.15], [-1.75, 2.35, -1.15], [1.75, 2.35, -1.15], MAT.BOIS, C.boisSombre)
  m.boite(0.7, 0.35, -0.5, 1.2, 0.3, 0.4, MAT.BOIS, C.bois, true)
  foin(v, 0.7, 0.62, -0.5, 0.5, 0.16)
  foin(v, -0.7, 0.1, -0.3, 0.62, 0.3)
}
/** une brassée de foin : un tas et ses brins */
function foin(v: Maillage, x: number, y: number, z: number, r: number, h: number): void {
  v.sphere(x, y, z, r, MAT.CHAUME, nuancer(P.chaume, 0.95), 11, h)
  for (let i = 0; i < 26; i++) {
    const [b, q] = [v.rnd() * 6.28, r * (0.5 + v.rnd() * 0.65)]
    const p: V3 = [x + cos(b) * q, y + h * (1 - q / r / 1.3) + 0.02, z + sin(b) * q]
    v.poutre(p, [p[0] + (v.rnd() - 0.5) * 0.3, p[1] + 0.05 + v.rnd() * 0.08, p[2] + (v.rnd() - 0.5) * 0.3], 0.007, MAT.UNI, nuancer(P.chaume, 0.8 + v.rnd() * 0.5), 3)
  }
}
/** des ruches de paille sur leur planche */
function ruches(a: Atelier): void {
  const { m } = a
  m.boite(0, 0.32, 0, 1.9, 0.07, 0.6, MAT.BOIS, C.bois, true)
  for (const s of [-1, 1]) m.boite(s * 0.75, 0, 0, 0.2, 0.32, 0.45, MAT.MOELLON, C.pierre)
  for (let i = 0; i < 3; i++) {
    const x = -0.62 + i * 0.62
    m.galbe(x, 0.39, 0, [[0.23, 0], [0.25, 0.16], [0.19, 0.36], [0.05, 0.47], [0, 0.48]], 12, MAT.CHAUME, nuancer(P.chaume, 0.9 + i * 0.07), 1, 2)
    for (let j = 0; j < 4; j++) m.tour(x, 0.44 + j * 0.1, 0, [[0.246 - j * j * 0.012, 0], [0.258 - j * j * 0.012, 0.018], [0.246 - j * j * 0.013, 0.036]], 12, MAT.CHAUME, C.boisSombre)
    m.poutre([x, 0.46, 0.2], [x, 0.46, 0.26], 0.03, MAT.UNI, C.noir, 6)
  }
}

/** les parcelles bâties : x, z, lacet, genre à la capitale, emprise, premier rang où l'on s'y installe */
const VOISINS: [number, number, number, Genre, number, number, number][] = [
  [2.4, -13.8, 0.06, 'galerie', 3.3, 2.7, 1],
  [-4.3, 13.4, PI / 2, 'retrait', 3, 2.7, 1],
  [13.4, -5.6, 0.04, 'galerie', 3.4, 2.7, 1],
  [-13.2, -3.7, PI / 2 - 0.1, 'terrasse', 2.9, 2.6, 2],
  [4.8, 12.4, -PI / 2, 'tour', 2.9, 2.6, 2],
  [1.4, -20.2, 0.35, 'retrait', 3, 2.7, 2],
  [18.4, -5.4, -0.08, 'terrasse', 2.9, 2.6, 2],
  [-18, -4.1, 0.1, 'galerie', 3.2, 2.6, 3],
  [-9.3, 21.3, 2.75, 'auvent', 3, 2.5, 3],
  [9.6, 21, -2.85, 'simple', 3.1, 2.5, 3],
  [5.4, 16.8, -PI / 2 - 0.15, 'auvent', 2.8, 2.4, 3],
  [23.2, -6.6, -0.5, 'tour', 2.8, 2.6, 4],
  [-20.8, 3.9, PI - 0.15, 'retrait', 3, 2.7, 4],
  [6.3, -23.2, -0.2, 'simple', 2.9, 2.5, 4],
  [21.3, -12.4, -1.25, 'auvent', 3, 2.5, 4],
  [-23.2, -3.4, 0.95, 'terrasse', 2.7, 2.5, 4],
]
const ENDUITS = [P.creme, P.rose, P.ocre, P.sable, P.creme, P.terre]
const BANDES = [P.bleu, P.rouge, null, P.bleu, P.terre]
const VOLETS = [P.bleu, P.vert, P.rouge, P.bleu]

export function vivre(niv: Record<BuildingId, number>, saison: Saison3D): Vie {
  const n = rangDe(niv)
  const a = new Atelier(new Maillage(97), true)
  const { m } = a
  m.usure = USURE[n]
  m.soigne = true
  const v = new Maillage(98)
  const plantes: EnVille[] = []
  const betes: Bete[] = []
  /** dans le même repère pour ce qui arrête et ce qui plie */
  const ici = (x: number, z: number, l: number, f: () => void) => a.dans(x, 0, z, l, () => v.dans(x, 0, z, l, f))

  // ── les voisins ──
  VOISINS.forEach(([x, z, l, g, w, d, rang], i) => {
    if (n < rang) return
    a.dans(x, 0, z, l, () => {
      if (n === 1) hutte(a, 1.35, 1.5, i % 2 ? P.ocre : P.terre)
      // on ne rebâtit pas tout d'un coup : les dernières venues gardent leurs pans de bois
      else if (n === 2 || (n === 3 && rang === 3 && i % 2)) logis(a, 'bourg', w, d, ENDUITS[i % 6], null, VOLETS[i % 4])
      else logis(a, n === 4 ? g : g === 'tour' || g === 'galerie' ? (i % 2 ? 'retrait' : 'auvent') : g, w, d, ENDUITS[i % 6], BANDES[i % 5], VOLETS[i % 4])
    })
  })

  // ── les jardins : la claie d'abord, la pierre sèche ensuite ──
  const clos = (rang: number, x: number, z: number, l: number, w: number, d: number) => {
    if (n < rang) return
    ici(x, z, l, () => {
      potager(a, v, w - 0.5, d - 0.5, saison)
      const [p, q] = [w / 2, d / 2]
      const pts: [number, number][] = [[p, -q], [-p, -q], [-p, q], [p, q], [p, q - (d - 1.1) * 0.5]]
      if (n < 3) claie(a, pts)
      else muret(a, pts)
      if (n >= 3) a.panier(p - 0.5, q - 0.5, 0.9, [104, 116, 56])
    })
  }
  clos(1, 4.7, -18.3, 0.1, 3.4, 2.8)
  clos(1, -15, 2.4, 0.05, 4.2, 2.7)
  clos(2, -4.6, 16.4, 0.02, 3, 2.3)
  clos(2, 18.6, -9.2, -0.1, 3.3, 2.5)
  clos(3, -13.2, 22.1, -0.45, 2.9, 2.2)
  clos(4, -22.3, -8.7, 0.9, 3.4, 2.6)

  if (n >= 1) {
    // ── les abords : ce que chacun laisse devant sa porte ──
    a.dans(15.5, 0, 4.7, PI + 0.05, () => v.dans(15.5, 0, 4.7, PI + 0.05, () => etable(a, v, n < 3)))
    a.charrette(11.8, 4.5, 1.35, n >= 2)
    a.dans(4.9, 0, -12.6, 0.1, () => bucher(a, 1.5))
    a.dans(-6.6, 0, 11.4, PI / 2, () => bucher(a, 1.3))
    pithos(a, 0.1, -13.2, 0.95)
    pithos(a, -0.2, -14.1, 0.8)
    a.panier(-2.2, 11.4, 1.1, [186, 140, 62])
    for (const [x, z, r] of [[-11.4, 4.2, 0.55], [7.3, -19.6, 0.6], [-25.4, 5.2, 0.8], [-24.7, 5.9, 0.5], [-10.6, 21, 0.5], [-7.1, 23.7, 0.4], [-1.3, -24.6, 0.9], [-2.4, -24.9, 0.6], [21.4, -15.4, 0.6], [-7.2, 25.4, 0.6], [11.3, -9, 0.4]] as const) bloc(m, x, 0.02, z, r, r * 0.72, [178, 166, 142])
    // la corde à linge entre deux perches
    for (const z of [13.2, 16]) m.poutre([7.7, -0.1, z], [7.7, 1.95, z], 0.05, MAT.BOIS, C.bois, 6)
    linge(a, [7.7, 1.85, 16], [7.7, 1.85, 13.2], 3 + Math.min(n, 2))
    a.dans(-2.9, 0, 10.2, 0.4, () => (n < 3 ? m.poutre([-0.7, 0.2, 0], [0.7, 0.2, 0], 0.2, MAT.BOIS, C.bois, 9) : banc(a, 1.5)))
    betes.push(['poule', 3.6, -11.4, 0, 2.2], ['poule', 4.4, -10.8, 1, 2.2], ['poule', 3, -10.6, 2, 2.2], ['chevre', 9.2, 17.4, 0, 1.3], ['ane', 14.4, 4.3, 0.15, 0], ['chien', -7.7, 6.4, 0.6, 0], ['dormeur', 4.6, -11.5, -0.6, 0])
    m.poutre([9.2, -0.2, 17.4], [9.2, 0.5, 17.4], 0.045, MAT.BOIS, C.bois, 6)
  }
  if (n >= 2) {
    a.dans(-10.9, 0, 1, PI / 2, () => fontaine(a, n >= 4))
    a.dans(7.4, 0, 10.9, -0.5, () => four(a))
    puits(a, 21.6, -2.9, n >= 3)
    a.dans(20.9, 0, -5.6, -PI / 2, () => bucher(a, 1.4))
    // les étals du marché, au bord de la grand-rue
    a.etal(9.6, -1.3, 0.02, P.ocre)
    a.dans(-15.4, 0, -1.6, 0, () => a.grumes(0, 0, 2, 1.3))
    for (const [x, z, k] of [[-11.4, -5.5, 1], [-11.1, -1.8, 0.85], [16.5, -3.6, 0.9], [15.8, -6.8, 0.95]]) pithos(a, x, z, k)
    betes.push(['poule', -16.4, -0.6, 0, 2.4], ['poule', -17.1, 0.1, 1, 2.4], ['poule', -15.9, 0.2, 2, 2.4], ['chat', -13.4, 1.05, 2.8, 0, n >= 3 ? 0.64 : 0], ['pigeon', -4.8, 5.1, 0, 1.6])
    muret(a, [[-25.9, 8.6], [-25.2, 10.6]])
    a.dans(-24.6, 0, 8.2, 1.35, () => ruches(a))
  }
  if (n >= 3) {
    a.etal(12, -1.6, -0.05, P.rouge)
    a.dans(9.9, 0, -4.3, PI + 0.1, () => a.charrette(0, 0, 0, false))
    for (const [x, z, l] of [[-1.9, 8.4, 0.3], [2.6, 7.6, 0], [18.6, -2.7, 0]]) a.dans(x, 0, z, l, () => herme(a))
    a.dans(18.3, 0, 3.7, PI, () => stele(a, true))
    a.dans(-8.6, 0, -4.8, 0.7, () => stele(a, true))
    // la ruelle du couchant, sous ses treilles
    ici(-18.4, -1.4, 0.1, () => treille(a, 2.8, 1.3, 1.95, 0, saison !== 'hiver'))
    a.dans(-22, 0, 0.6, 0.2, () => banc(a, 1.5))
    a.dans(2.8, 0, 17, PI / 2, () => banc(a, 1.2))
    muret(a, [[20.8, -9.3], [20.4, -10.1]])
    muret(a, [[3.4, -16.5], [-0.8, -16.9], [-1.2, -19.6]])
    a.brasero(-9.3, 4.9, 0, 1.05)
    a.brasero(18, 3.1, 0, 1.05)
    a.brasero(2.7, 9.6, 0, 0.95)
    linge(a, [-15.2, 2.1, -2.9], [-16.5, 2.1, -2.9], 1)
    for (let i = 0; i < 5; i++) a.amphore(6.9 + (i % 3) * 0.3, 19.2 + Math.floor(i / 3) * 0.32, 0.8 + m.rnd() * 0.3)
    a.caisse(12.2, 19.8, 0.55, 0.4)
    a.caisse(12.7, 20.3, 0.45, 1)
    betes.push(['chat', 3, -16.55, 0.4, 0, 0.66], ['dormeur', 19.2, -3.6, 1.8, 0], ['poule', 10.4, 18.6, 0, 1.8], ['poule', 11.1, 18.3, 0, 1.8], ['pigeon', 7.4, 5.2, 0, 1.4])
  }
  if (n >= 4) {
    // la voie d'honneur : bannières et trépieds, de la porte à la place
    for (const x of [13.6, 18.6, 23.4]) banniere(a, x, x > 15 ? -2.1 : -2.6, 4.2, x === 18.6 ? P.bleu : P.rouge)
    trepied(a, 9.9, 4.3, 0.95)
    trepied(a, 19.8, 3.1, 0.95)
    a.dans(24.3, 0, -2.9, 0, () => fontaine(a, true))
    a.dans(-7.6, 0, 18.2, 2.6, () => banc(a, 1.4))
    betes.push(['chat', -21.3, 0.55, 1.2, 0, 0.44], ['pigeon', 9.6, 0.6, 0, 1.2])
    a.statue(-9.8, -5.9, 0, 2.3)
  }
  for (let i = 0; i < 2 + n; i++) betes.push(['hirondelle', -2 + i * 3.1, -4 + i * 2.3, i, 9 + (i % 3) * 3])

  // ── les arbres : peu au hameau, chacun à sa place quand la cité est faite ──
  const planter = (rang: number, l: EnVille[]) => n >= rang && plantes.push(...l)
  planter(0, [
    ['cypres', -20.7, -13.4, 1.05], ['cypres', -20.4, -17.6, 1.1], ['olivier', -0.2, -11.3, 1], ['chene', -24.6, 1.6, 0.95],
    ['olivier', -24.2, 11.2, 1], ['olivier', 23, 12.6, 0.95], ['parasol', 24.6, -10.2, 0.95], ['olivier', 8.4, -26, 1], ['figuier', -7.2, 16.9, 0.95],
    ['buisson', -12.4, -6.3, 0.9], ['buisson', 13.7, 21.9, 1], ['buisson', 25.3, 3.1, 1], ['buisson', -16.6, 22.4, 1.1], ['buisson', 6.9, -9.9, 0.9],
  ])
  planter(1, [['figuier', 6.3, -14.9, 0.85], ['olivier', 12.7, 24.2, 0.9], ['laurier', 24.4, 10.9, 1]])
  planter(2, [
    ['figuier', 15.8, -8.4, 0.9], ['olivier', -26.1, -6.4, 0.9], ['laurier', -11.3, -7.2, 0.9], ['olivier', 9, 9.2, 0.85],
    ['lavande', -2.3, 15.4, 1], ['lavande', -2.2, 16.1, 0.9], ['lavande', 11.6, -7.9, 1], ['buisson', -9.4, 17.8, 0.9], ['laurier', 2.9, 14.7, 0.9],
  ])
  planter(3, [
    ['cypres', -2.1, -25.2, 1], ['cypres', 24.9, 8.6, 0.95], ['cypres', 25.6, 7.1, 0.85], ['cypres', 23.5, -12, 0.95], ['olivier', 17.4, 21.1, 0.85],
    ['laurier', 7.2, 8.9, 0.95], ['laurier', -8.9, 6.6, 0.9], ['laurier', 25.6, -3.2, 1], ['lavande', -19.9, -1.9, 1], ['lavande', -20.6, -1.8, 1.1],
    ['lavande', 2.6, 10.8, 0.9], ['figuier', -19.9, 6.8, 0.7], ['lavande', 21.4, -4.4, 1],
  ])
  planter(4, [
    ['cypres', -8.6, -25.9, 1.05], ['cypres', 15.4, -2.9, 0.75], ['cypres', 21, -2.4, 0.75], ['laurier', 20.8, 3.7, 0.95],
    ['laurier', -3.2, -9.8, 0.9], ['laurier', 11.2, 6.4, 0.8], ['lavande', 13.4, 3.4, 1], ['lavande', 10.4, 3.7, 1], ['olivier', -26.2, 1.8, 0.8],
  ])
  m.ranger()
  return { dur: a, tendre: v, plantes, betes }
}

/** les troncs, réduits à ce qui arrête un passant : des bornes que l'on ne dessine pas */
export function souches(semis: Record<string, Float32Array>): Maillage {
  const m = new Maillage(1)
  for (const [e, r] of [['cypres', 0.3], ['olivier', 0.42], ['chene', 0.4], ['pin', 0.3], ['parasol', 0.34], ['figuier', 0.4], ['laurier', 0.5], ['grenadier', 0.3], ['fanal', 0.2], ['rocher', 1]] as const) {
    const s = semis[e] ?? []
    for (let i = 0; i < s.length; i += 12) {
      if (Math.max(Math.abs(s[i]), Math.abs(s[i + 2])) > 60) continue
      const l = r * s[i + 7]
      m.boite(s[i], s[i + 1] - 0.2, s[i + 2], l, 2.2, l, MAT.UNI, C.bois)
    }
  }
  return m
}

// ── Les bêtes ────────────────────────────────────────────────────────────────

/** quatre pattes articulées ; la hanche est à 0,5, où pivote l'os */
function pattes(m: Maillage, l: number, z0: number, z1: number, r: number, t: Teinte, bout: Teinte): void {
  for (const [x, z, o] of [[-l, z1, OS.JAMBE_G], [l, z1, OS.JAMBE_D], [-l, z0, OS.JAMBE_D], [l, z0, OS.JAMBE_G]] as const) {
    m.os = o
    m.poutre([x, 0.56, z], [x, 0.27, z + (z < 0 ? -0.05 : 0.01)], r * 1.5, MAT.UNI, t, 7, r)
    m.poutre([x, 0.27, z + (z < 0 ? -0.05 : 0.01)], [x, 0.05, z], r, MAT.UNI, t, 6, r * 0.8)
    m.poutre([x, 0.06, z - 0.01], [x, 0, z + 0.03], r * 1.05, MAT.UNI, bout, 6, r * 1.2)
  }
  m.os = 0
}
type Noeud = [number, number, number, number]
/** le pelage : dos plus sombre, ventre clair, et les taches que `robe` y met (1 = la teinte même) */
function corps(m: Maillage, p: Noeud[], t: Teinte, seg = 12, robe: (x: number, y: number, z: number) => number = () => 1): void {
  const pose = m.sommet
  m.sommet = (q, n, c, ...r) => {
    const f = (1 - n[1] * 0.16) * (0.96 + 0.08 * sin(q[2] * 47 + q[1] * 61 + q[0] * 83)) * robe(...q)
    return pose.call(m, q, n, nuancer(c, f), ...r)
  }
  tronc(m, p, seg, 0, t, 3, 0, MAT.UNI)
  m.sommet = pose
}

function chien(): Maillage {
  const m = new Maillage(61)
  const t: Teinte = [150, 108, 68]
  corps(m, [[0, 0.62, -0.46, 0.05], [0, 0.64, -0.38, 0.13], [0, 0.63, -0.1, 0.125], [0, 0.6, 0.18, 0.165], [0, 0.68, 0.36, 0.12], [0, 0.84, 0.5, 0.085], [0, 0.94, 0.58, 0.1], [0, 0.93, 0.68, 0.085], [0, 0.88, 0.8, 0.05], [0, 0.875, 0.88, 0.042], [0, 0.88, 0.9, 0.01]], t, 14, (x, y, z) => (z > 0.76 ? 0.5 : z > 0.26 && z < 0.5 && y < 0.72 && Math.abs(x) < 0.08 ? 1.5 : y > 0.68 && z < 0.3 ? 0.68 : 1))
  // l'épaule et la cuisse, un collier de cuir
  for (const s of [-1, 1]) {
    m.poutre([s * 0.085, 0.66, 0.2], [s * 0.09, 0.42, 0.24], 0.075, MAT.UNI, nuancer(t, 0.94), 8, 0.036)
    m.poutre([s * 0.08, 0.66, -0.33], [s * 0.09, 0.4, -0.37], 0.085, MAT.UNI, nuancer(t, 0.9), 8, 0.036)
  }
  m.poutre([0, 0.765, 0.44], [0, 0.785, 0.465], 0.106, MAT.UNI, [104, 44, 34], 12)
  corps(m, [[0, 0.68, -0.44, 0.045], [0, 0.78, -0.58, 0.035], [0, 0.96, -0.62, 0.03], [0, 1.06, -0.53, 0.012]], nuancer(t, 0.85), 7)
  m.sphere(0, 0.895, 0.9, 0.022, MAT.UNI, C.noir, 6)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.055, 0.965, 0.67, 0.014, MAT.UNI, C.noir, 6)
    m.poutre([s * 0.065, 1.01, 0.56], [s * 0.125, 0.9, 0.56], 0.036, MAT.UNI, nuancer(t, 0.62), 6, 0.02)
  }
  pattes(m, 0.09, -0.34, 0.24, 0.034, t, nuancer(t, 1.45))
  return m
}
function dormeur(): Maillage {
  // couché en rond, le museau sur la queue
  const m = new Maillage(62)
  const t: Teinte = [92, 74, 58]
  const p = Array.from({ length: 9 }, (_, i): Noeud => {
    const b = 0.3 + i * 0.5
    return [sin(b) * 0.24, 0.13 + (i > 5 ? 0.02 : 0), cos(b) * 0.24, [0.05, 0.12, 0.15, 0.15, 0.15, 0.15, 0.12, 0.09, 0.08][i]]
  })
  corps(m, p, t)
  corps(m, [[-0.2, 0.15, -0.08, 0.09], [-0.26, 0.15, 0.08, 0.085], [-0.2, 0.11, 0.2, 0.05], [-0.12, 0.08, 0.27, 0.03]], nuancer(t, 1.12), 9)
  corps(m, [[0.08, 0.1, 0.24, 0.045], [-0.02, 0.06, 0.34, 0.035], [-0.16, 0.05, 0.36, 0.02]], nuancer(t, 0.8), 7)
  for (const s of [-1, 1]) m.poutre([-0.28 + s * 0.07, 0.22, 0.04 + s * 0.02], [-0.3 + s * 0.12, 0.13, 0.08], 0.03, MAT.UNI, nuancer(t, 0.6), 6, 0.018)
  m.poutre([0.1, 0.05, 0.1], [-0.1, 0.03, 0.26], 0.034, MAT.UNI, t, 6, 0.028)
  return m
}
function poule(picore: boolean): Maillage {
  const m = new Maillage(63)
  const t: Teinte = [168, 96, 52]
  corps(m, [[0, 0.62, -0.34, 0.02], [0, 0.54, -0.22, 0.1], [0, 0.45, 0, 0.185], [0, 0.48, 0.14, 0.15], [0, 0.52, 0.22, 0.05]], t, 10)
  for (let i = 0; i < 5; i++) m.poutre([(i - 2) * 0.02, 0.55, -0.24], [(i - 2) * 0.06, 0.78 - Math.abs(i - 2) * 0.05, -0.42], 0.034, MAT.UNI, nuancer(t, 0.5), 5, 0.02)
  for (const s of [-1, 1]) m.sphere(s * 0.14, 0.48, -0.02, 0.12, MAT.UNI, nuancer(t, 0.75), 8, 0.1)
  const [y, z] = picore ? [0.14, 0.42] : [0.78, 0.22]
  corps(m, [[0, 0.5, 0.14, 0.1], [0, (0.5 + y) / 2 + 0.05, picore ? 0.32 : 0.23, 0.062], [0, y, z, 0.055], [0, y - (picore ? 0.05 : 0), z + 0.04, 0.02]], nuancer(t, 1.12), 8)
  const [dy, dz] = picore ? [-0.09, 0.05] : [-0.01, 0.1]
  m.poutre([0, y, z + 0.03], [0, y + dy, z + dz + 0.02], 0.022, MAT.UNI, [214, 160, 62], 5, 0.003)
  for (let i = 0; i < 3; i++) m.sphere(0, y + (picore ? 0.02 : 0.06), z + (picore ? 0.06 - i * 0.03 : 0.03 - i * 0.03), 0.026, MAT.UNI, [176, 42, 32], 5)
  m.os = 0
  for (const s of [-1, 1]) {
    m.os = s < 0 ? OS.JAMBE_G : OS.JAMBE_D
    m.poutre([s * 0.07, 0.36, 0], [s * 0.07, 0.02, 0.02], 0.016, MAT.UNI, [206, 150, 62], 5)
    for (const b of [-0.5, 0, 0.5]) m.poutre([s * 0.07, 0.02, 0.02], [s * 0.07 + sin(b) * 0.09, 0.005, 0.02 + cos(b) * 0.09], 0.011, MAT.UNI, [206, 150, 62], 4)
  }
  return m
}
function chat(): Maillage {
  // assis, la queue enroulée sur les pattes
  const m = new Maillage(64)
  const t: Teinte = [122, 104, 84]
  corps(m, [[0, 0.03, -0.1, 0.09], [0, 0.12, -0.07, 0.115], [0, 0.24, 0, 0.085], [0, 0.33, 0.05, 0.055], [0, 0.4, 0.07, 0.066], [0, 0.44, 0.075, 0.045], [0, 0.465, 0.07, 0.01]], t)
  m.sphere(0, 0.385, 0.125, 0.03, MAT.UNI, nuancer(t, 1.4), 7)
  for (const s of [-1, 1]) {
    m.poutre([s * 0.036, 0.44, 0.06], [s * 0.048, 0.505, 0.06], 0.024, MAT.UNI, t, 5, 0.003)
    m.sphere(s * 0.026, 0.415, 0.128, 0.009, MAT.UNI, [170, 186, 74], 5)
    m.poutre([s * 0.035, 0.2, 0.07], [s * 0.035, 0.01, 0.1], 0.024, MAT.UNI, nuancer(t, 1.1), 6)
  }
  corps(m, [[0.06, 0.03, -0.17, 0.025], [0.15, 0.025, -0.05, 0.024], [0.1, 0.025, 0.12, 0.022], [0, 0.025, 0.16, 0.012]], nuancer(t, 0.7), 6)
  return m
}
function chevre(): Maillage {
  const m = new Maillage(65)
  const t: Teinte = [196, 182, 156]
  corps(m, [[0, 0.7, -0.44, 0.06], [0, 0.7, -0.34, 0.16], [0, 0.66, -0.05, 0.2], [0, 0.67, 0.22, 0.17], [0, 0.8, 0.36, 0.1], [0, 0.96, 0.46, 0.075], [0, 1.03, 0.54, 0.08], [0, 0.97, 0.66, 0.055], [0, 0.93, 0.73, 0.035], [0, 0.93, 0.75, 0.01]], t)
  m.poutre([0, 0.78, -0.46], [0, 0.88, -0.56], 0.035, MAT.UNI, nuancer(t, 0.6), 5, 0.01)
  m.poutre([0, 0.93, 0.66], [0, 0.76, 0.66], 0.022, MAT.UNI, nuancer(t, 0.8), 5, 0.003)
  for (const s of [-1, 1]) {
    corps(m, [[s * 0.035, 1.09, 0.5, 0.024], [s * 0.05, 1.22, 0.42, 0.02], [s * 0.075, 1.27, 0.28, 0.013], [s * 0.09, 1.22, 0.18, 0.004]], C.boisSombre, 6)
    m.poutre([s * 0.06, 1.05, 0.5], [s * 0.18, 1, 0.48], 0.026, MAT.UNI, nuancer(t, 0.75), 5, 0.01)
    m.sphere(s * 0.062, 1.04, 0.58, 0.013, MAT.UNI, C.noir, 5)
  }
  pattes(m, 0.1, -0.32, 0.24, 0.03, nuancer(t, 0.8), C.boisSombre)
  return m
}
function ane(): Maillage {
  const m = new Maillage(66)
  const t: Teinte = [164, 150, 132]
  corps(m, [[0, 0.76, -0.56, 0.06], [0, 0.76, -0.45, 0.19], [0, 0.71, -0.1, 0.22], [0, 0.73, 0.28, 0.2], [0, 0.88, 0.46, 0.13], [0, 1.08, 0.6, 0.1], [0, 1.16, 0.7, 0.105], [0, 1.06, 0.84, 0.08], [0, 0.95, 0.95, 0.065], [0, 0.93, 0.98, 0.02]], t, 14)
  m.poutre([0, 1.0, 0.89], [0, 0.93, 0.99], 0.07, MAT.UNI, [206, 196, 180], 9, 0.05)
  corps(m, [[0, 0.82, -0.6, 0.03], [0, 0.66, -0.68, 0.022], [0, 0.42, -0.69, 0.04], [0, 0.34, -0.69, 0.01]], nuancer(t, 0.6), 6)
  for (let i = 0; i < 9; i++) m.boite(0, 0.96 + i * 0.03, 0.36 + i * 0.036, 0.04, 0.12, 0.05, MAT.UNI, C.noir)
  for (const s of [-1, 1]) {
    corps(m, [[s * 0.05, 1.22, 0.64, 0.028], [s * 0.09, 1.36, 0.6, 0.038], [s * 0.12, 1.5, 0.57, 0.006]], nuancer(t, 0.82), 7)
    m.sphere(s * 0.085, 1.13, 0.77, 0.018, MAT.UNI, C.noir, 6)
    // le bât et ses couffins
    m.galbe(s * 0.31, 0.58, -0.02, [[0.1, 0], [0.14, 0.12], [0.15, 0.3], [0.12, 0.31]], 9, MAT.CHAUME, P.chaume, 1.3, 2)
  }
  m.quad([-0.24, 0.86, 0.18], [-0.24, 0.86, -0.24], [0, 0.955, -0.24], [0, 0.955, 0.18], MAT.TISSU, P.rouge)
  m.quad([0, 0.955, 0.18], [0, 0.955, -0.24], [0.24, 0.86, -0.24], [0.24, 0.86, 0.18], MAT.TISSU, P.rouge)
  pattes(m, 0.12, -0.42, 0.32, 0.042, nuancer(t, 0.9), C.noir)
  return m
}
function pigeon(vole: boolean): Maillage {
  const m = new Maillage(67)
  const t: Teinte = [138, 142, 150]
  corps(m, vole ? [[0, 0.02, -0.18, 0.015], [0, 0, -0.08, 0.05], [0, 0, 0.04, 0.06], [0, 0.03, 0.12, 0.034], [0, 0.03, 0.17, 0.008]] : [[0, 0.07, -0.2, 0.012], [0, 0.09, -0.08, 0.05], [0, 0.11, 0.02, 0.062], [0, 0.18, 0.07, 0.034], [0, 0.22, 0.085, 0.034], [0, 0.215, 0.125, 0.008]], t, 8)
  if (vole)
    for (const s of [1, -1]) {
      m.os = s > 0 ? OS.AILE_D : OS.AILE_G
      m.panneau([[0, 0.02, 0.08], [s * 0.17, 0.05, 0.08], [s * 0.34, 0.02, -0.04], [0, 0.02, -0.06]], [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], [0, 1, 0], MAT.UNI, nuancer(t, 1.15))
    }
  else for (const s of [-1, 1]) {
    m.poutre([s * 0.05, 0.12, 0.03], [s * 0.025, 0.09, -0.17], 0.034, MAT.UNI, nuancer(t, 0.75), 6, 0.012)
    m.poutre([s * 0.02, 0.06, 0.02], [s * 0.02, 0, 0.03], 0.007, MAT.UNI, [190, 90, 70], 4)
  }
  return m
}
function hirondelle(): Maillage {
  const m = new Maillage(68)
  const t: Teinte = [38, 44, 62]
  corps(m, [[0, 0, -0.1, 0.012], [0, 0, 0, 0.032], [0, 0.005, 0.08, 0.022], [0, 0.005, 0.11, 0.004]], t, 6)
  for (const s of [1, -1]) {
    m.poutre([0, 0, -0.08], [s * 0.05, 0, -0.24], 0.011, MAT.UNI, t, 4, 0.002)
    m.os = s > 0 ? OS.AILE_D : OS.AILE_G
    m.panneau([[0, 0, 0.06], [s * 0.13, 0.02, 0.05], [s * 0.28, 0, -0.1], [0, 0, -0.03]], [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]], [0, 1, 0], MAT.UNI, t)
    m.os = 0
  }
  return m
}
export const BETES: [string, () => Maillage, boolean][] = [
  ['chien', chien, true], ['dormeur', dormeur, true], ['poule', () => poule(false), true], ['picore', () => poule(true), true], ['chat', chat, true],
  ['chevre', chevre, true], ['ane', ane, true], ['pigeon', () => pigeon(false), true], ['envol', () => pigeon(true), false], ['hirondelle', hirondelle, false],
]

interface Etat {
  b: Bete
  x: number
  z: number
  lacet: number
  /** où elle va, ou null si elle reste là */
  but: [number, number] | null
  attente: number
  fuite: number
  /** le chien : depuis combien de temps il suit */
  suit: number
}

/** leur petite vie : elles picorent, dorment, s'écartent du chef ; un chien l'adopte un moment */
export class Betail {
  private l: Etat[]
  private g = 1
  constructor(betes: Bete[]) {
    this.l = betes.map((b, i) => ({ b, x: b[1], z: b[2], lacet: b[3], but: null, attente: (i * 0.73) % 3, fuite: 0, suit: 0 }))
  }
  private hasard(): number {
    this.g = (this.g * 16807) % 2147483647
    return this.g / 2147483647
  }
  image(F: Record<string, File12>, t: number, dt: number, nuit: boolean, chef: { px: number; pz: number } | null, sol: Obstacles | null): void {
    const B = [1, 1, 1]
    this.l.forEach((e, i) => {
      const [g, x0, z0, l0, r, y = 0] = e.b
      const dc = chef ? Math.hypot(chef.px - e.x, chef.pz - e.z) : 99
      if (g === 'chat' || g === 'ane' || g === 'dormeur') return F[g].mettre(x0, y, z0, l0 + (g === 'chat' ? Math.sin(t * 0.2 + i) * 0.15 : 0), B, g === 'ane' ? 0.98 : g === 'chat' ? 0.72 : 0.78 + 0.008 * Math.sin(t * 1.6), i)
      if (g === 'hirondelle') {
        if (nuit) return
        const w = t * (0.55 + (i % 4) * 0.06) + i * 1.7
        const [x, z] = [x0 + cos(w) * r + sin(w * 2.3) * 2.5, z0 + sin(w * 0.8) * r]
        const [dx, dz] = [-sin(w) * r + cos(w * 2.3) * 5.7, cos(w * 0.8) * r * 0.8]
        return F.hirondelle.mettre(x, 6.5 + sin(w * 1.4 + i) * 2.4 + (i % 3), z, Math.atan2(dx, dz), B, 1.25, i * 1.3, sin(w * 3) > 0.2 ? 6 : 0.3)
      }
      if (g === 'pigeon') {
        // une volée se pose, picore, et repart d'un coup quand on approche
        if (nuit) return
        if (dc < 2.4 && e.fuite <= 0) e.fuite = 9
        e.fuite -= dt
        const u = e.fuite > 0 ? sin((1 - e.fuite / 9) * PI) : 0
        for (let k = 0; k < 6; k++) {
          const b = k * 1.05 + i
          const q = r * (0.35 + (k % 3) * 0.3)
          const p = Math.floor(t * 0.35 + k * 0.37)
          if (u > 0) {
            const w = b + (9 - e.fuite) * 1.1
            const R = q + u * 6
            F.envol.mettre(e.x + cos(w) * R, 0.1 + u * (4.2 + k * 0.25), e.z + sin(w) * R, -w, B, 1.15, k * 1.7, 5)
          } else F.pigeon.mettre(e.x + cos(b + Math.sin(p * 1.9) * 0.3) * q, 0.015, e.z + sin(b + Math.sin(p * 1.9) * 0.3) * q, p * 1.3 + k, B, 1.05, k)
        }
        return
      }
      // celles qui marchent
      const v = g === 'chien' ? 1.7 : g === 'chevre' ? 0.35 : 0.45
      e.attente -= dt
      if (g === 'chien') {
        if (chef && dc < 3.2 && e.suit === 0) e.suit = 45
        if (e.suit > 0) {
          e.suit = Math.max(0, e.suit - dt)
          e.but = chef && dc > 1.7 && dc < 14 ? [chef.px, chef.pz] : null
          if (e.suit === 0 || dc > 14) {
            e.suit = -20
            e.but = [x0, z0]
          }
        } else if (e.suit < 0) e.suit = Math.min(0, e.suit + dt)
        if (nuit || (e.suit <= 0 && Math.hypot(e.x - x0, e.z - z0) < 0.5)) {
          if (!chef || dc > 3.2 || e.suit < 0) return F.dormeur.mettre(e.x, 0, e.z, e.lacet, B, 0.8, i)
        }
      } else if (dc < 1.5 && g === 'poule') {
        const k = 1.6 / Math.max(0.1, dc)
        e.but = [e.x + (e.x - chef!.px) * k, e.z + (e.z - chef!.pz) * k]
        e.fuite = 0.9
      } else if (!e.but && e.attente < 0) {
        const [b, q] = [this.hasard() * 6.28, r * Math.sqrt(this.hasard())]
        e.but = [x0 + cos(b) * q, z0 + sin(b) * q]
      }
      e.fuite = Math.max(0, e.fuite - dt)
      let marche = 0
      if (e.but && !(nuit && g !== 'chien')) {
        const [dx, dz] = [e.but[0] - e.x, e.but[1] - e.z]
        const d = Math.hypot(dx, dz)
        const w = v * (e.fuite > 0 ? 3.2 : g === 'chien' && dc > 3 ? 1.6 : 1)
        const [nx, nz] = [e.x + (dx / d) * w * dt, e.z + (dz / d) * w * dt]
        // la bête glisse le long de ce qui l'arrête, ou renonce
        const libre = (x: number, z: number) => sol?.libre(x, z, 0) !== false
        if (d < 0.15) e.but = null
        else if (libre(nx, nz)) [e.x, e.z] = [nx, nz]
        else if (libre(nx, e.z)) e.x = nx
        else if (libre(e.x, nz)) e.z = nz
        else if (g !== 'chien') e.but = null
        if (e.but) {
          const c = Math.atan2(dx, dz)
          e.lacet += Math.atan2(Math.sin(c - e.lacet), Math.cos(c - e.lacet)) * (1 - Math.exp(-dt * 7))
          marche = Math.min(1.2, w * (g === 'poule' ? 1.3 : 0.6))
        } else e.attente = 1 + this.hasard() * 4
      }
      const pique = g === 'poule' && !marche && Math.sin(t * 1.3 + i * 2.1) > -0.2 && Math.sin(t * 6.5 + i) > -0.3
      F[pique ? 'picore' : g].mettre(e.x, 0, e.z, e.lacet, B, g === 'chien' ? 0.66 : g === 'poule' ? 0.46 : 0.72, i * 1.3, marche)
    })
  }
}
