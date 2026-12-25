import { alea } from '../../components/map/alea'
import { GEO_EXPEDITION } from '../../game/combat'
import type { VillageCible } from '../../game/expeditions'
import { ouvragesDe } from '../../game/ouvrages'
import { Atelier, cos, nuancer, P, PI, sin, tourCarree } from '../cite/commun'
import { caillou, chevron, eclat, SUIE, tesson } from '../cite/decombres'
import { logis, temple, type Genre } from '../cite/ville'
import { coiffe } from '../chaume'
import { C, hex, MAT, PAS, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import type { Saison3D } from '../plantes'
import { echouer, parer, type Gabarit } from './cours'
import { auLarge, lit, versMonde, type Emprise, type Terrain } from './site'

/*
 * CE QU'ON VIENT ABATTRE. Chaque ouvrage du moteur a ici deux états : debout, et
 * sa ruine, qui garde toujours de quoi le reconnaître. Le reste du bourg ne se
 * rase pas : il remplit l'enceinte et ne gêne jamais l'axe de la porte.
 */
export interface Piece extends Emprise {
  id: string
  h: number
  lacet: number
  debout: (a: Atelier) => void
  ruine: (a: Atelier) => void
  /** les bêtes n'attendent pas le premier coup : ce qu'il reste quand elles ont filé */
  quitte?: (a: Atelier) => void
}
export interface Bourg {
  pieces: Piece[]
  fixe: (a: Atelier) => void
  /** ce que `fixe` occupe, pour que rien n'y pousse */
  bati: Emprise[]
  arbres: [string, number, number, number][]
  /** les cours, les vignes, les pots : ce que la saison change au pied des maisons */
  parure: (a: Atelier, saison: Saison3D) => void
  dalle: Emprise | null
  brigands: boolean
}
type Forme = [r: number, h: number, lacet: number, debout: Batie, ruine: (a: Atelier) => void]

const PEAU = hex('#b08a5c')
const PEAU2 = hex('#94683f')
const BRULE = hex('#46372a')
const POURPRE = hex('#6e2a4a')

// ── de quoi faire une ruine ──────────────────────────────────────────────────

function gravats(a: Atelier, w: number, d: number, nb: number, mat: number, t: Teinte, haut = 0.5): void {
  const { m } = a
  const R = m.rnd
  for (let i = 0; i < nb; i++) {
    const [u, v] = [R() + R() - 1, R() + R() - 1]
    // les gros restent au pied des murs, seuls les petits roulent jusque sur le chemin
    const s = 0.08 + R() * R() * 0.36 * Math.max(0, 1 - Math.hypot(u, v) * 0.9)
    const [x, y, z] = [u * w * 0.62, R() * haut * Math.max(0, 1 - Math.hypot(u, v)), v * d * 0.62]
    const c = R() * 1e5
    if (mat === MAT.BOIS) eclat(m, x, y, z, s * 3.2, mat, nuancer(t, 0.5 + R() * 0.4), c)
    else {
      caillou(m, x, y - s * 0.25, z, s, mat, nuancer(t, 0.62 + R() * 0.4), c)
      // autour des gros blocs, ce qui s'en est détaché
      if (s > 0.2) for (let k = 0; k < 3; k++) caillou(m, x + cos(c + k * 2) * s * 1.8, 0, z + sin(c + k * 2) * s * 1.8, 0.05 + R() * 0.05, mat, nuancer(t, 0.7 + R() * 0.3), c + k + 1)
    }
  }
}
/** charpente carbonisée, appuyée au hasard ; quelques braises y rougeoient encore */
function charpente(a: Atelier, w: number, d: number, h: number, nb: number, feu = 1): void {
  const { m } = a
  const R = m.rnd
  for (let i = 0; i < nb; i++) chevron(m, (R() - 0.5) * w * 0.8, 0.05, (R() - 0.5) * d * 0.8, R() * 6.28, 1.6 + R() * Math.min(w, d) * 0.55, 0.15 + R() * h, R() < 0.6 ? SUIE : BRULE)
  for (let i = 0; i < feu; i++) a.flamme((R() - 0.5) * w * 0.5, 0.12, (R() - 0.5) * d * 0.5, 0.45 + R() * 0.3, 1.2)
  if (feu) a.fumee(0, 0.7, 0, 1.5)
}
/** des murs rompus : l'arase monte et descend d'un trait, les angles tiennent mieux que le milieu, le blocage paraît dans la cassure */
function murs(a: Atelier, w: number, d: number, h: number, mat: number, t: Teinte, ep = 0.3): void {
  const { m } = a
  const R = m.rnd
  const coin = [0, 1, 2, 3].map(() => h * (0.3 + R() * 0.24))
  const ame = mat === MAT.BOIS ? MAT.BOIS : MAT.MOELLON
  const dedans = nuancer(t, 0.5)
  for (let c = 0; c < 4; c++) {
    const l = c % 2 ? d : w
    const p = (c % 2 ? w : d) / 2
    const n = Math.round(l / 0.3)
    let bruit = R()
    const y = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n
      bruit = bruit * 0.6 + R() * 0.4
      const k = Math.max(0, 1 - Math.min(u, 1 - u) * 3.4) ** 1.5
      const bas = h * (0.05 + bruit * 0.24)
      return bas + (coin[u < 0.5 ? c : (c + 1) % 4] - bas) * k
    })
    a.dans(0, 0, 0, (c * PI) / 2, () => {
      const passe = (i: number) => c === 0 && Math.abs((i + 0.5) / n - 0.5) * l < 0.6
      for (let i = 0; i < n; i++) {
        if (passe(i)) continue
        const [x0, x1, y0, y1] = [-l / 2 + (i / n) * l, -l / 2 + ((i + 1) / n) * l, y[i], y[i + 1]]
        const q = p - ep
        // la suie gagne vers le haut, là où le toit a brûlé
        const s = 0.35
        const [e0, e1] = [Math.max(0, y0 - s), Math.max(0, y1 - s)]
        m.quad([x0, -0.1, p], [x1, -0.1, p], [x1, e1, p], [x0, e0, p], mat, nuancer(t, 0.8), x0, 0)
        m.quad([x0, e0, p], [x1, e1, p], [x1, y1, p], [x0, y0, p], mat, nuancer(t, 0.5), x0, e0)
        m.quad([x1, -0.1, q], [x0, -0.1, q], [x0, y0, q], [x1, y1, q], ame, dedans, x0, 0)
        m.quad([x0, y0, p], [x1, y1, p], [x1, y1, q], [x0, y0, q], ame, nuancer(C.pierre, 0.6), x0, 0)
        for (const [bord, x, yy] of [[passe(i - 1), x0, y0], [passe(i + 1), x1, y1]] as [boolean, number, number][]) {
          if (!bord) continue
          const f: [V3, V3, V3, V3] = [[x, -0.1, q], [x, -0.1, p], [x, yy, p], [x, yy, q]]
          if (x === x1) f.reverse()
          m.quad(...f, ame, nuancer(C.pierre, 0.6))
        }
        // quelques pierres descellées tiennent encore sur l'arase
        if (mat !== MAT.BOIS && R() < 0.55) caillou(m, (x0 + x1) / 2, (y0 + y1) / 2 - 0.05, p - ep * (0.3 + R() * 0.4), ep * (0.3 + R() * 0.25), ame, nuancer(C.pierre, 0.55 + R() * 0.2), R() * 1e5)
      }
    })
  }
}
const maisonRuine = (w: number, d: number, h: number, mat: number, t: Teinte) => (a: Atelier) => {
  // un sol de cendre, que les murs bornent
  a.m.boite(0, -0.06, 0, w - 0.3, 0.1, d - 0.3, MAT.ENDUIT, nuancer(BRULE, 1.5))
  murs(a, w, d, h, mat, t)
  gravats(a, w, d, 46, mat === MAT.BOIS ? MAT.BOIS : MAT.MOELLON, mat === MAT.BOIS ? BRULE : C.pierre)
  charpente(a, w, d, h * 0.45, 9)
}
/** la toile s'est couchée sur ses perches rompues */
const toileRuine = (w: number, t: Teinte) => (a: Atelier) => {
  const { m } = a
  const N = 7
  const y: number[][] = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => (i % N && j % N ? 0.1 + m.rnd() ** 2 * 0.62 : 0.02)))
  const p = (i: number, j: number): V3 => [(i / N - 0.5) * w * (1 + 0.12 * sin(j * 2.1)), y[i][j], (j / N - 0.5) * w * 1.15 * (1 + 0.1 * sin(i * 1.7))]
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (m.rnd() > 0.12) m.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), MAT.TISSU, nuancer(t, (i + j) % 5 === 0 ? 0.35 : 0.6 + m.rnd() * 0.2))
  charpente(a, w, w, 1.1, 6)
}
const tasRuine = (r: number, t: Teinte) => (a: Atelier) => {
  const { m } = a
  gravats(a, r * 2, r * 2, 26, MAT.BOIS, C.bois, 0.15)
  for (let i = 0; i < 40; i++) tesson(m, (m.rnd() - 0.5) * r * 2.2, 0, (m.rnd() - 0.5) * r * 2.2, 0.14 + m.rnd() * 0.16, nuancer(t, 0.6 + m.rnd() * 0.4), m.rnd() * 1e5)
  charpente(a, r, r, 0.4, 3)
}

// ── les bâtisses ─────────────────────────────────────────────────────────────

/** des peaux cousues, tendues entre un faîte qui ploie et des piquets : rien n'y est plan */
function tente(a: Atelier, w: number, h: number, t: Teinte): void {
  const { m } = a
  const l = w * 1.3
  const q = w * 0.72
  const [NU, NV] = [9, 6]
  // u le long du faîte, v du faîte au sol ; la toile creuse entre les haubans
  const p = (s: number, u: number, v: number): V3 => {
    const entre = Math.abs(sin(u * PI * 2)) // nul sous chaque hauban
    const creux = sin(v * PI) * (0.12 + entre * 0.07)
    const x = q * v * (1 - creux) - (v > 0.9 ? entre * 0.09 : 0)
    return [s * (x + 0.02), Math.max(0, h * (1 - v) - sin(u * PI) * 0.1 * (1 - v) - creux * h * 0.24 + (v > 0.99 ? entre * 0.12 : 0)), (u - 0.5) * l * (1 + v * 0.06)]
  }
  const teinte = (i: number, j: number): Teinte => nuancer(t, [1, 0.86, 1.1, 0.78, 0.95][(Math.floor(i / 2) * 3 + Math.floor((j + (i >> 1)) / 2) * 2) % 5] * (j === NV - 1 ? 0.82 : 1))
  for (const s of [-1, 1])
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const [u0, u1, v0, v1] = [i / NU, (i + 1) / NU, j / NV, (j + 1) / NV]
        const c: [V3, V3, V3, V3] = [p(s, u1, v1), p(s, u0, v1), p(s, u0, v0), p(s, u1, v0)]
        if (s < 0) c.reverse()
        m.quad(...c, MAT.TISSU, teinte(i, j + (s < 0 ? 3 : 0)))
      }
  // le fond fermé ; devant, un pan retroussé laisse voir le noir de l'intérieur
  for (const [u, f] of [[0, 1], [1, 0]])
    for (const s of [-1, 1])
      for (let j = 0; j < NV; j++) {
        const [b, c] = [p(s, u, (j + 1) / NV), p(s, u, j / NV)]
        const k = f ? 0 : 0.42 + (s > 0 ? 0.2 : 0)
        const z = (f ? -1 : 1) * 0.04
        const o = [[b[0] * k, b[1], b[2] + z], [b[0], b[1], b[2]], [c[0], c[1], c[2]], [c[0] * k, c[1], c[2] + z]] as [V3, V3, V3, V3]
        if ((s > 0) === (f === 1)) o.reverse()
        m.quad(...o, MAT.TISSU, nuancer(t, 0.84 + (j % 2) * 0.08))
      }
  m.boite(0, 0.01, 0, q * 1.7, 0.02, l * 0.96, MAT.TISSU, SUIE)
  for (const z of [-0.5, 0.5]) {
    m.poutre([0, 0, z * l], [0, h + 0.16, z * l], 0.05, MAT.BOIS, C.boisSombre, 6)
    // deux perches croisées dépassent au faîte
    m.poutre([-0.16, h - 0.25, z * l * 1.02], [0.2, h + 0.38, z * l * 1.02], 0.035, MAT.BOIS, C.bois, 5)
  }
  m.poutre([0, h - 0.02, -l * 0.52], [0, h - 0.02, l * 0.52], 0.035, MAT.BOIS, C.boisSombre, 5)
  for (const s of [-1, 1])
    for (const z of [-0.5, 0, 0.5]) {
      m.poutre([s * q * 0.62, h * 0.36, z * l], [s * w * 1.06, 0.05, z * l * 1.12], 0.012, MAT.UNI, C.creme, 3)
      m.poutre([s * w * 1.04, -0.1, z * l * 1.12], [s * w * 1.1, 0.2, z * l * 1.12], 0.035, MAT.BOIS, C.boisClair, 5)
      m.sphere(s * q, 0.03, z * l * 0.9 + 0.2, 0.12, MAT.ROCHE, C.pierre, 6, 0.09)
    }
}
function tenteChef(a: Atelier): void {
  const { m } = a
  tente(a, 3.3, 3.5, PEAU)
  // un auvent sur perches, deux lances croisées, les boucliers pris à l'ennemi
  for (const s of [-1, 1]) {
    m.poutre([s * 1.5, 0, 4], [s * 1.5, 2.05, 4], 0.055, MAT.BOIS, C.bois, 6)
    m.poutre([s * 1.5, 2.05, 4], [s * 2.2, 0.05, 5], 0.012, MAT.UNI, C.creme, 3)
    m.poutre([s * 1.95, 0.55, 2.6], [s * 1.95, 0.6, 2.72], 0.42, MAT.BRONZE, s > 0 ? C.rouge : C.bronze, 18, 0.34)
  }
  m.quad([-1.5, 2.05, 4], [1.5, 2.05, 4], [1.1, 2.4, 2.2], [-1.1, 2.4, 2.2], MAT.TISSU, C.rouge)
  a.drapeau(-2.3, 0, 3.2, 4.4, C.rouge)
  a.brasero(2.6, 4.2, 0, 1.1)
}
function hutte(a: Atelier, r: number, h: number): void {
  const { m } = a
  m.tour(0, -0.1, 0, [[r + 0.1, 0], [r + 0.08, 0.35], [r, 0.4]], 20, MAT.MOELLON, C.pierre)
  m.tour(0, 0.25, 0, [[r, 0], [r * 0.97, h - 0.25]], 22, MAT.ENDUIT, P.ocre)
  for (let i = 0; i < 9; i++) {
    const b = i * 0.7 + 0.35
    m.poutre([sin(b) * (r + 0.02), 0.2, cos(b) * (r + 0.02)], [sin(b) * r, h + 0.1, cos(b) * r], 0.06, MAT.BOIS, C.boisSombre, 5)
  }
  // le chaume en rangs, qui débordent l'un sur l'autre
  const H = r * 1.25
  m.tour(0, h - 0.34, 0, [[r + 0.44, 0], [0.05, H * 0.97]], 18, MAT.CHAUME, nuancer(C.chaume, 0.6))
  coiffe(m, 0, 0, r + 0.52, h - 0.32, h - 0.3 + H, C.chaume, { graine: r * 3 })
  a.porte(0, 0, r, 0.85, 1.4, C.bois)
  a.fumee(0, h + H * 0.95, 0, 0.9)
}
const hutteRuine = (r: number) => (a: Atelier) => {
  const { m } = a
  for (let i = 0; i < 26; i++) {
    const b = (i / 26) * 2 * PI
    if (Math.abs(b) < 0.3) continue
    const y = 0.25 + m.rnd() * 0.7
    a.dans(sin(b) * r, 0, cos(b) * r, b, () => m.boite(0, -0.1, -0.1, (2 * PI * r) / 26 + 0.03, y, 0.24, MAT.ENDUIT, nuancer(P.ocre, 0.55 + m.rnd() * 0.2)))
  }
  for (let i = 0; i < 5; i++) m.sphere((m.rnd() - 0.5) * r, 0.05, (m.rnd() - 0.5) * r, 0.7, MAT.CHAUME, nuancer(C.chaume, 0.42), 9, 0.3)
  charpente(a, r * 2, r * 2, 0.8, 8)
}
function enclos(a: Atelier, betes = true): void {
  a.cloture([[-1.9, -1.6], [1.9, -1.6], [1.9, 1.6], [0.6, 1.6]])
  a.cloture([[-0.6, 1.6], [-1.9, 1.6], [-1.9, -1.6]])
  const { m } = a
  m.boite(-0.9, 0, -1, 1.2, 0.3, 0.45, MAT.BOIS, C.bois)
  m.sphere(1.1, 0.1, -0.9, 0.55, MAT.CHAUME, C.chaume, 9, 0.5)
  // les chèvres
  if (betes) for (const [x, z, l, t] of [[-0.6, 0.3, 0.6, C.creme], [0.7, 0.2, -1.1, C.boisSombre], [0.1, -0.6, 2.4, C.boisClair]] as [number, number, number, Teinte][])
    a.dans(x, 0, z, l, () => {
      m.sphere(0, 0.42, 0, 0.17, MAT.CHAUME, t, 9, 0.16)
      m.sphere(0, 0.43, -0.16, 0.16, MAT.CHAUME, t, 9, 0.15)
      m.poutre([0, 0.48, 0.12], [0, 0.66, 0.26], 0.065, MAT.CHAUME, t, 6)
      m.sphere(0, 0.68, 0.32, 0.075, MAT.CHAUME, t, 8, 0.065)
      for (const s of [-1, 1]) {
        m.poutre([s * 0.03, 0.73, 0.29], [s * 0.07, 0.88, 0.18], 0.016, MAT.UNI, C.stucOcre, 4, 0.005)
        for (const q of [-0.22, 0.08]) m.poutre([s * 0.08, 0, q], [s * 0.08, 0.36, q], 0.026, MAT.UNI, t, 5)
      }
    })
}
function reserves(a: Atelier, t: Teinte = C.chaume): void {
  const { m } = a
  for (const [x, z] of [[-0.9, -0.5], [-0.35, -0.75], [0.25, -0.6]]) m.sphere(x, 0.24, z, 0.34, MAT.TISSU, nuancer(P.ocre, 0.95), 10, 0.3)
  m.sphere(-0.35, 0.66, -0.65, 0.32, MAT.TISSU, P.ocre, 10, 0.26)
  a.tonneau(0.95, -0.4)
  a.tonneau(1.1, 0.25)
  a.caisse(0.3, 0.25, 0.6, 0.3)
  a.caisse(0.36, 0.28, 0.45, 0.8, 0.6)
  a.panier(-0.75, 0.35, 1.1, t)
  a.panier(-0.25, 0.7, 0.9, C.rouge)
  a.amphore(1.5, 0.75, 1.1)
  a.amphore(1.2, 0.95, 0.9)
}
function entrepot(a: Atelier): void {
  const { m } = a
  const [w, d, h] = [8.4, 5.2, 3.3]
  a.murs(w, d, 0, h, { mur: MAT.ENDUIT, t: hex('#d3c3a0'), bande: POURPRE, porte: null, fen: [-3.1, 3.1], volet: null, haut: true })
  // la terrasse et son parapet, l'échelle qui y monte
  m.boite(0, h, 0, w + 0.24, 0.2, d + 0.24, MAT.BOIS, C.bois, true)
  for (const s of [-1, 1]) {
    m.boite(0, h + 0.2, s * (d / 2 - 0.05), w + 0.2, 0.42, 0.26, MAT.ENDUIT, hex('#d3c3a0'))
    m.boite(s * (w / 2 - 0.05), h + 0.2, 0, 0.26, 0.42, d, MAT.ENDUIT, hex('#d3c3a0'))
  }
  for (let i = 0; i < 9; i++) m.poutre([-w / 2 + 0.5 + i * 0.92, h - 0.08, d / 2 - 0.1], [-w / 2 + 0.5 + i * 0.92, h - 0.08, d / 2 + 0.4], 0.075, MAT.BOIS, C.boisSombre, 6)
  a.porte(0, 0, d / 2, 2, 2.1, nuancer(POURPRE, 1.2))
  for (const x of [-2, 2]) m.poutre([x, 0, d / 2 + 2], [x, 2.5, d / 2 + 2], 0.07, MAT.BOIS, C.bois, 6)
  for (let i = 0; i < 8; i++) {
    const x = -2.2 + i * 0.55
    m.quad([x, 2.45, d / 2 + 2.2], [x + 0.55, 2.45, d / 2 + 2.2], [x + 0.55, 2.95, d / 2], [x, 2.95, d / 2], MAT.TISSU, i % 2 ? C.creme : POURPRE)
  }
  for (const s of [-0.24, 0.24]) m.poutre([w / 2 + 0.9, 0, s - 1], [w / 2 + 0.1, h + 0.9, s - 1], 0.045, MAT.BOIS, C.bois, 5)
  for (let i = 1; i < 11; i++) m.poutre([w / 2 + 0.9 - i * 0.075, i * 0.38, -1.24], [w / 2 + 0.9 - i * 0.075, i * 0.38, -0.76], 0.028, MAT.BOIS, C.boisClair, 4)
  for (const [x, z] of [[-3, -1], [-2.3, -1.3], [2.6, -0.8], [3.1, -1.4]]) a.amphore(x, z, 1.3, h + 0.2)
  a.caisse(-3, d / 2 + 0.7, 0.8, 0.1)
  a.caisse(-3.8, d / 2 + 0.9, 0.6, 0.6)
  a.sacs(3.1, d / 2 + 0.7, 4)
}
function amphores(a: Atelier, t: Teinte): void {
  const { m } = a
  m.boite(0, 0, 0, 2.7, 0.22, 1.7, MAT.BOIS, C.bois)
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) a.amphore(-1.05 + i * 0.52 + (j % 2) * 0.12, -0.55 + j * 0.5, 1.15 + m.rnd() * 0.2, 0.2)
  for (const s of [-1, 1]) m.poutre([s * 1.5, 0, -0.95], [s * 1.5, 2.3, -0.95], 0.05, MAT.BOIS, C.boisSombre, 6)
  for (const s of [-1, 1]) m.poutre([s * 1.5, 0, 0.9], [s * 1.5, 1.8, 0.9], 0.05, MAT.BOIS, C.boisSombre, 6)
  for (let i = 0; i < 6; i++) m.quad([-1.65 + i * 0.55, 1.75, 1.1], [-1.1 + i * 0.55, 1.75, 1.1], [-1.1 + i * 0.55, 2.35, -1.1], [-1.65 + i * 0.55, 2.35, -1.1], MAT.TISSU, i % 2 ? C.creme : t)
}
function balance(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 2, 0.75, 0.9, MAT.BOIS, C.bois)
  m.boite(0, 0.75, 0, 2.2, 0.07, 1.05, MAT.BOIS, C.boisClair, true)
  m.poutre([0, 0.8, 0], [0, 2.3, 0], 0.05, MAT.BRONZE, C.bronze, 8)
  m.poutre([-0.85, 2.12, 0], [0.85, 2.24, 0], 0.035, MAT.BRONZE, C.bronze, 6)
  for (const [x, y] of [[-0.8, 2.12], [0.8, 2.23]]) {
    for (let i = 0; i < 3; i++) m.poutre([x, y, 0], [x + cos(i * 2.1) * 0.27, y - 0.95, sin(i * 2.1) * 0.27], 0.008, MAT.BRONZE, C.bronze, 3)
    m.tour(x, y - 1.03, 0, [[0.05, 0], [0.24, 0.03], [0.3, 0.1], [0.27, 0.1], [0, 0.05]], 14, MAT.BRONZE, C.or)
  }
  for (let i = 0; i < 5; i++) m.boite(-0.6 + i * 0.13, 0.82, 0.35, 0.1, 0.06, 0.2, MAT.BRONZE, i % 2 ? C.bronze : C.or)
  m.tour(1.6, 0, 0.7, [[0.2, 0], [0.24, 0.45], [0.18, 0.5], [0, 0.5]], 10, MAT.BOIS, C.bois)
}
function caisses(a: Atelier): void {
  for (const [x, z, k, r, y] of [[-0.8, -0.3, 0.9, 0.1, 0], [0.25, -0.4, 0.85, -0.2, 0], [1.15, 0, 0.7, 0.5, 0], [-0.4, -0.35, 0.7, 0.4, 0.9], [-0.5, 0.75, 0.6, 0.2, 0], [0.5, 0.7, 0.55, 0.9, 0]]) a.caisse(x, z, k, r, y)
  a.amphore(1.5, 0.8, 1.2)
}
function grandeMaison(a: Atelier, w: number, d: number, h: number): void {
  const { m } = a
  a.maison(w, d, h, { t: P.creme, pente: d * 0.27, fen: [-w * 0.34, w * 0.34], haut: true, cheminee: w * 0.3 })
  // l'étage : un balcon sur consoles et ses baies
  for (const u of [-w * 0.32, 0, w * 0.32]) a.fenetre(u, h - 1.35, d / 2 + 0.02, 0.5, 0.75, P.bleu)
  m.boite(0, h - 1.75, d / 2 + 0.5, w * 0.9, 0.12, 1.05, MAT.BOIS, C.bois, true)
  for (let i = 0; i <= 8; i++) m.boite(-w * 0.44 + (i * w * 0.88) / 8, h - 1.63, d / 2 + 0.98, 0.06, 0.62, 0.06, MAT.BOIS, C.boisClair)
  m.boite(0, h - 1.03, d / 2 + 0.98, w * 0.92, 0.07, 0.09, MAT.BOIS, C.boisSombre)
  for (const s of [-1, 1]) m.poutre([s * w * 0.4, 0, d / 2 + 0.95], [s * w * 0.4, h - 1.75, d / 2 + 0.95], 0.08, MAT.BOIS, C.boisSombre, 6)
}
/** ce qu'une bâtisse occupe au sol, pour qui veut meubler ses abords : voir cours.ts */
type Batie = ((a: Atelier) => void) & { gabarit?: Gabarit }
const mesurer = (g: Gabarit, f: (a: Atelier) => void): Batie => Object.assign(f, { gabarit: g })
const rond = (r: number, h: number): Batie => mesurer({ w: 2 * r, d: 2 * r, h, rond: true }, (a) => hutte(a, r, h))
const petite = (w: number, d: number, h: number, t: Teinte, chaume = false): Batie => mesurer({ w, d, h }, (a: Atelier) =>
  a.maison(w, d, h, { t, fen: [w * 0.31, -w * 0.31], porte: 0.1, volet: chaume ? null : P.vert, haut: true, pente: d * (chaume ? 0.46 : 0.32), toit: chaume ? MAT.CHAUME : MAT.TUILE, cheminee: -w * 0.28, mur: chaume ? MAT.MOELLON : MAT.ENDUIT }))
/** la même, telle qu'on la bâtit en ville : ses volets tenus, sa frise sous l'égout, et ses manies (voir `logis`) */
const cossue = (genre: Genre, w: number, d: number, t: Teinte, bande: Teinte | null = null, volet: Teinte = P.vert): Batie => mesurer({ w, d, h: genre === 'galerie' ? 4.1 : 2.35, genre }, (a) => logis(a, genre, w, d, t, bande, volet))
function puits(a: Atelier): void {
  const { m } = a
  m.tour(0, 0, 0, [[0.95, 0], [0.95, 0.75], [0.68, 0.75], [0.66, 0.2], [0, 0.2]], 18, MAT.MOELLON, C.pierre)
  m.tour(0, 0.75, 0, [[1.02, 0], [1.02, 0.09], [0.64, 0.09], [0.64, 0]], 18, MAT.PIERRE, C.pierreClaire)
  for (const s of [-1, 1]) m.poutre([s * 0.86, 0, 0], [s * 0.86, 2.1, 0], 0.075, MAT.BOIS, C.bois, 6)
  m.poutre([-1, 1.75, 0], [1.15, 1.75, 0], 0.09, MAT.BOIS, C.boisSombre, 8)
  m.toit(0, 2.05, 0, 2, 1.3, 0.55, MAT.TUILE, C.toit, C.bois, MAT.BOIS, 0.2)
  m.poutre([0.1, 1.7, 0], [0.1, 1.05, 0], 0.014, MAT.UNI, C.creme, 4)
  m.tour(0.1, 0.8, 0, [[0.11, 0], [0.15, 0.25], [0.13, 0.25]], 9, MAT.BOIS, C.boisClair)
}
function baraque(a: Atelier, w: number, d: number): void {
  const { m } = a
  const h = 2.1
  // des rondins couchés, croisés aux angles
  for (let y = 0.14, k = 0; y < h; y += 0.26, k++) {
    for (const s of [-1, 1]) {
      if (s > 0 && y < 1.65) for (const g of [-1, 1]) m.poutre([g * (w / 2 + 0.22), y, (s * d) / 2], [g * 0.55, y, (s * d) / 2], 0.14, MAT.BOIS, nuancer(C.bois, 0.86 + m.rnd() * 0.24), 7)
      else m.poutre([-w / 2 - 0.22, y, (s * d) / 2], [w / 2 + 0.22, y, (s * d) / 2], 0.14, MAT.BOIS, nuancer(C.bois, 0.86 + m.rnd() * 0.24), 7)
      m.poutre([(s * w) / 2, y + 0.13, -d / 2 - 0.22], [(s * w) / 2, y + 0.13, d / 2 + 0.22], 0.14, MAT.BOIS, nuancer(C.bois, 0.86 + m.rnd() * 0.24), 7)
    }
  }
  m.boite(0, 0, 0, w - 0.2, h, d - 0.2, MAT.UNI, SUIE)
  m.boite(0, 0, d / 2 - 0.02, 1.1, 1.7, 0.08, MAT.BOIS, C.boisSombre)
  a.toiture(0, h + 0.1, 0, w, d, d * 0.42, MAT.CHAUME, C.chaume, C.bois, MAT.BOIS)
  for (const s of [-1, 1]) m.poutre([s * 1.4, 1.1, d / 2 + 0.16], [s * 1.4, 1.12, d / 2 + 0.24], 0.36, MAT.BRONZE, s > 0 ? C.rouge : C.bronze, 16, 0.28)
}
function tourGuet(a: Atelier): void {
  const { m } = a
  const [w, h] = [2.7, 6.4]
  // quatre mâts, des croix de Saint-André, un plancher sous son toit de chaume
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.poutre([x * (w / 2 + 0.3), -0.2, z * (w / 2 + 0.3)], [(x * w) / 2, h + 2, (z * w) / 2], 0.16, MAT.BOIS, C.bois, 8, 0.12)
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      for (const [y0, y1] of [[0.3, 3.1], [3.1, 6]]) {
        const k = (y: number) => w / 2 + 0.3 - (y / (h + 2)) * 0.3
        m.poutre([-k(y0), y0, k(y0)], [k(y1), y1, k(y1)], 0.07, MAT.BOIS, C.boisSombre, 6)
        m.poutre([k(y0), y0, k(y0) + 0.05], [-k(y1), y1, k(y1) + 0.05], 0.07, MAT.BOIS, C.boisSombre, 6)
        m.poutre([-k(y1) - 0.2, y1, k(y1)], [k(y1) + 0.2, y1, k(y1)], 0.1, MAT.BOIS, C.bois, 6)
      }
      for (let u = -w / 2 - 0.3; u < w / 2 + 0.3; u += 0.3) m.boite(u + 0.15, h + 0.1, w / 2 + 0.42, 0.27, 0.85 + m.rnd() * 0.1, 0.08, MAT.BOIS, nuancer(C.boisClair, 0.85 + m.rnd() * 0.2))
    })
  m.boite(0, h, 0, w + 0.9, 0.16, w + 0.9, MAT.BOIS, C.boisClair, true)
  m.pavillon(0, h + 2, 0, w + 0.3, w + 0.3, 1.5, MAT.CHAUME, C.chaume, 0.5)
  a.drapeau(0, h + 3.4, 0, 2, C.rouge)
  for (const s of [-0.24, 0.24]) m.poutre([w / 2 + 0.95, 0, s], [w / 2 + 0.3, h + 0.3, s], 0.045, MAT.BOIS, C.boisClair, 5)
  for (let i = 1; i < 18; i++) m.poutre([w / 2 + 0.95 - i * 0.036, i * 0.36, -0.24], [w / 2 + 0.95 - i * 0.036, i * 0.36, 0.24], 0.026, MAT.BOIS, C.bois, 4)
}
const tourBoisRuine = (a: Atelier) => {
  const { m } = a
  for (const [x, z, y] of [[-1, -1, 2.3], [1, -1, 1.2], [1, 1, 0.8], [-1, 1, 1.7]]) m.poutre([x * 1.6, -0.2, z * 1.6], [x * 1.5, y, z * 1.5], 0.16, MAT.BOIS, SUIE, 8, 0.1)
  // la guérite est tombée d'un bloc à côté de ses mâts
  const n0 = m.n
  m.pavillon(1.1, 0.1, 1.2, 2.2, 2.2, 0.8, MAT.CHAUME, C.chaume, 0.3)
  const b = m.tampon()
  for (let i = n0; i < m.n; i++) for (let k = 16; k < 19; k++) b[i * PAS + k] *= 0.36
  gravats(a, 3.6, 3.6, 34, MAT.BOIS, C.bois, 0.3)
  // la route de la porte passe au pied : la charpente ne s'y couche pas
  charpente(a, 2.8, 2.8, 1.5, 12, 2)
}
function ratelier(a: Atelier): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([s * 1.5, 0, 0], [s * 1.5, 1.5, 0], 0.07, MAT.BOIS, C.boisSombre, 6)
  for (const y of [0.55, 1.35]) m.poutre([-1.65, y, 0], [1.65, y, 0], 0.055, MAT.BOIS, C.bois, 6)
  for (let i = 0; i < 4; i++) {
    const x = -1.12 + i * 0.75
    m.poutre([x, 0.95, 0.08], [x, 0.97, 0.18], 0.35, MAT.BRONZE, i % 2 ? C.bronze : C.rouge, 18, 0.28)
    m.poutre([x, 0.97, 0.17], [x, 0.98, 0.22], 0.1, MAT.BRONZE, C.or, 10, 0.03)
    m.poutre([x + 0.36, 0, -0.35], [x + 0.36, 2.2, -0.05], 0.022, MAT.BOIS, C.boisClair, 5)
    m.poutre([x + 0.36, 2.2, -0.05], [x + 0.36, 2.48, -0.01], 0.045, MAT.BRONZE, C.bronze, 5, 0.005)
  }
}
function grandFeu(a: Atelier): void {
  a.feuDeCamp(0, 0, 1.7)
  for (let i = 0; i < 4; i++) a.dans(cos(i * 1.57 + 0.6) * 1.9, 0, sin(i * 1.57 + 0.6) * 1.9, -(i * 1.57 + 0.6), () => a.m.poutre([0, 0.17, -0.7], [0, 0.17, 0.7], 0.19, MAT.BOIS, C.bois, 9))
  // la marmite sur son trépied
  for (let i = 0; i < 3; i++) a.m.poutre([cos(i * 2.1) * 0.95, 0, sin(i * 2.1) * 0.95], [0, 2, 0], 0.035, MAT.BOIS, C.boisSombre, 5)
  a.m.poutre([0, 2, 0], [0, 1.45, 0], 0.012, MAT.BRONZE, C.bronze, 4)
  a.m.tour(0, 1, 0, [[0.08, 0], [0.3, 0.1], [0.34, 0.3], [0.26, 0.45], [0.23, 0.45]], 14, MAT.BRONZE, nuancer(C.bronze, 0.5))
}
function demeure(a: Atelier): void {
  a.dans(0, 0, -1.4, 0, () => a.maison(6, 3, 3.9, { t: P.creme, fen: [], porte: 0, haut: true, pente: 0.95, soub: true }))
  a.dans(0, 0, 1.2, 0, () => a.portique(6, 2.1, 2.7, 5))
  for (const s of [-1, 1]) a.amphore(s * 3.4, 1.9, 1.4)
}
const demeureRuine = (a: Atelier) => {
  a.dans(0, 0, -1.4, 0, () => maisonRuine(6, 3, 3.9, MAT.ENDUIT, P.creme)(a))
  colonnesRuine(a, [[-2.6, 2.1], [-1.3, 2.1], [0.1, 2.1], [1.4, 2.1], [2.6, 2.1]], 2.6, 0.19)
}
/** des fûts rompus ; ce qui manque gît au pied, tambour par tambour */
function colonnesRuine(a: Atelier, l: [number, number][], h: number, r: number): void {
  const { m } = a
  for (const [x, z] of l) {
    const y = h * (0.08 + m.rnd() * 0.3)
    m.tour(x, 0, z, [[r, 0], [r * 0.95, y], [0, y + 0.03]], 16, MAT.MARBRE, nuancer(P.marbre, 0.8), true)
    const b = m.rnd() * 6.28
    for (let i = 0; i < 3; i++) {
      const [px, pz] = [x + cos(b) * (0.6 + i * 0.62), z + sin(b) * (0.6 + i * 0.62)]
      const c = b + (m.rnd() - 0.5) * 0.5
      m.poutre([px, r, pz], [px + cos(c) * 0.52, r * 0.95, pz + sin(c) * 0.52], r, MAT.MARBRE, nuancer(P.marbre, 0.72 + m.rnd() * 0.15), 14)
    }
  }
}
const templeRuine = (a: Atelier) => {
  const { m } = a
  for (let i = 0; i < 3; i++) m.boite(0, i * 0.3, 0, 8.2 - i * 0.6, 0.3, 11.2 - i * 0.6, MAT.MARBRE, nuancer(P.marbre, 0.85))
  a.dans(0, 0.9, 0, 0, () => {
    murs(a, 3.8, 6.4, 3.4, MAT.MARBRE, P.marbre)
    const l: [number, number][] = []
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) l.push([-2.7 + i * 1.08, s * 4.4])
    for (let i = 1; i < 6; i++) for (const s of [-1, 1]) l.push([s * 2.8, -4.4 + i * 1.46])
    colonnesRuine(a, l, 3.9, 0.29)
    gravats(a, 5.5, 8.5, 70, MAT.MARBRE, P.marbre, 1)
    charpente(a, 4, 6, 1.6, 12, 3)
  })
  // un angle du fronton a gardé son rampant
  m.dans(2.4, 0.95, 5, 0.4, () => m.quad([-1.3, 0, 0], [1.2, 0.05, 0.2], [0.2, 1, 0], [-0.6, 0.7, -0.1], MAT.MARBRE, nuancer(P.marbre, 0.85)))
}
function offrandes(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 3.2, 0.3, 2, MAT.MARBRE, P.marbre)
  for (const s of [-1, 1]) a.brasero(s * 1.9, 0.5, 0, 1.1)
  for (const [x, z, k] of [[-1.1, -0.4, 1.3], [-0.55, 0.2, 1], [1.1, -0.45, 1.35], [0.6, 0.35, 0.9]]) a.amphore(x, z, k, 0.3)
  m.tour(0, 0.3, -0.2, [[0.1, 0], [0.1, 0.35], [0.36, 0.55], [0.46, 0.8], [0.4, 0.8], [0, 0.6]], 16, MAT.BRONZE, C.or)
  for (let i = 0; i < 7; i++) m.sphere(cos(i) * 0.22, 1.02, -0.2 + sin(i) * 0.22, 0.11, MAT.UNI, [C.rouge, C.or, C.vert][i % 3], 6)
}
/** un gros œuvre de moellons à fruit, couronné de merlons ; la porte est au sud */
function donjon(a: Atelier, w: number, h: number): void {
  const { m } = a
  const t = C.pierreClaire
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      const [q, b] = [w / 2, w / 2 + 0.7]
      m.quad([-b, -0.3, b], [b, -0.3, b], [q, 2.4, q], [-q, 2.4, q], MAT.MOELLON, C.pierre)
      m.quad([-q, 2.4, q], [q, 2.4, q], [q, h, q], [-q, h, q], MAT.PIERRE, t)
      m.boite(0, 2.35, q, w + 0.1, 0.16, 0.14, MAT.ENDUIT, C.pierreClaire, true)
      m.boite(0, h - 0.5, q + 0.1, w + 0.5, 0.3, 0.3, MAT.ENDUIT, C.pierreClaire, true)
      for (let k = 0; k < 5; k++) m.boite(-w * 0.44 + k * w * 0.22, h + 0.45, q + 0.05, w * 0.12, 0.62, 0.32, MAT.PIERRE, t)
      m.boite(0, h - 0.2, q + 0.05, w + 0.4, 0.66, 0.32, MAT.PIERRE, t)
      for (const [x, y] of [[-w * 0.26, h * 0.42], [w * 0.26, h * 0.42], [0, h * 0.7]]) {
        m.boite(x, y, q, 0.5, 1.2, 0.07, MAT.ENDUIT, C.pierreClaire)
        m.boite(x, y + 0.14, q + 0.02, 0.17, 0.92, 0.06, MAT.UNI, C.noir)
      }
    })
  m.boite(0, h - 0.3, 0, w, 0.2, w, MAT.PIERRE, t)
  a.porte(0, 0, w / 2 + 0.62, 1.3, 2.1, C.boisSombre)
  m.boite(0, 2.15, w / 2 + 0.7, 2, 0.34, 0.6, MAT.PIERRE, t, true)
  a.drapeau(0, h - 0.1, 0, 3.4, C.rouge)
  for (const s of [-1, 1]) a.brasero(s * w * 0.32, w * 0.32, h - 0.1, 1.1)
}
const donjonRuine = (w: number, h: number) => (a: Atelier) => {
  murs(a, w + 0.6, w + 0.6, h * 0.75, MAT.MOELLON, C.pierreClaire, 0.75)
  gravats(a, w * 1.5, w * 1.5, 110, MAT.PIERRE, C.pierreClaire, 1.5)
  charpente(a, w, w, 1.8, 12, 3)
}
function greniers(a: Atelier): void {
  const { m } = a
  for (let i = -1; i <= 1; i++)
    a.dans(i * 2.1, 0, 0, 0, () => {
      const K = 12
      const p = (k: number, z: number): V3 => [-cos((k / K) * PI) * 1.03, 1.2 + sin((k / K) * PI) * 1.03, z]
      for (let k = 0; k < K; k++) {
        m.quad(p(k, 2), p(k + 1, 2), p(k + 1, -2), p(k, -2), MAT.ENDUIT, P.sable)
        for (const z of [2, -2]) m.quad(p(k, z), [-cos((k / K) * PI) * 1.03, 0, z], [-cos(((k + 1) / K) * PI) * 1.03, 0, z], p(k + 1, z), MAT.ENDUIT, P.creme)
      }
      for (const s of [-1, 1]) m.boite(s * 1, 0, 0, 0.12, 1.22, 4, MAT.MOELLON, C.pierre)
      a.porte(0, 0, 2, 0.8, 1.35, C.bois)
    })
  a.amphore(-3.4, 2.3, 1.5)
  a.sacs(2.9, 2.7, 4)
}
function mat(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 1.8, 0.4, 1.8, MAT.PIERRE, C.pierreClaire)
  m.boite(0, 0.4, 0, 1.2, 0.4, 1.2, MAT.PIERRE, C.pierre)
  m.poutre([0, 0.6, 0], [0, 7.4, 0], 0.11, MAT.BOIS, C.bois, 9, 0.07)
  m.poutre([-0.9, 6.7, 0], [0.9, 6.7, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  // l'enseigne : elle pend, et bat du bas
  for (let i = 0; i < 6; i++) {
    const k = (j: number) => j * 16
    const [y0, y1] = [6.65 - i * 0.55, 6.65 - (i + 1) * 0.55]
    m.panneau([[-0.8, y1, 0.02], [0.8, y1, 0.02], [0.8, y0, 0.02], [-0.8, y0, 0.02]], [[0, i], [1, i], [1, i + 1], [0, i + 1]], [0, 0, 1], MAT.TISSU, i === 1 || i === 5 ? C.or : C.rouge, [k(i + 1), k(i + 1), k(i), k(i)])
  }
  m.sphere(0, 7.5, 0, 0.17, MAT.BRONZE, C.or, 12)
}
const matRuine = (a: Atelier) => {
  const { m } = a
  m.boite(0, 0, 0, 1.8, 0.35, 1.8, MAT.PIERRE, nuancer(C.pierreClaire, 0.75))
  m.poutre([0, 0.3, 0], [0.12, 1.5, 0.05], 0.11, MAT.BOIS, BRULE, 9, 0.05)
  m.poutre([0.5, 0.45, 0.6], [3.4, 0.12, 3.2], 0.1, MAT.BOIS, C.bois, 8, 0.07)
  m.quad([2, 0.09, 1.1], [3.5, 0.06, 2.3], [2.9, 0.22, 3.4], [1.4, 0.3, 2.1], MAT.TISSU, nuancer(C.rouge, 0.6))
  gravats(a, 2.4, 2.4, 20, MAT.PIERRE, C.pierreClaire, 0.3)
}
function tresor(a: Atelier): void {
  const { m } = a
  a.caisse(-0.7, -0.2, 0.85, 0.2)
  a.caisse(0.35, -0.5, 0.75, -0.3)
  // le coffre ouvert, et ce qui en déborde
  a.dans(0.2, 0, 0.6, -0.2, () => {
    m.boite(0, 0, 0, 1.1, 0.5, 0.65, MAT.BOIS, C.boisSombre)
    for (const x of [-0.4, 0.4]) m.boite(x, 0, 0, 0.09, 0.52, 0.69, MAT.BRONZE, C.bronze)
    m.sphere(0, 0.48, 0, 0.4, MAT.BRONZE, C.or, 12, 0.16)
    m.quad([-0.55, 0.5, -0.33], [0.55, 0.5, -0.33], [0.55, 1.02, -0.6], [-0.55, 1.02, -0.6], MAT.BOIS, C.bois)
  })
  for (let i = 0; i < 26; i++) m.poutre([0.2 + (m.rnd() - 0.5) * 1.9, 0.01, 1.2 + (m.rnd() - 0.5) * 0.7], [0.2 + (m.rnd() - 0.5) * 1.9, 0.035, 1.2 + (m.rnd() - 0.5) * 0.7].map((v, k) => (k === 1 ? v : v)) as V3, 0.001, MAT.BRONZE, C.or, 3)
  m.tour(-1.3, 0, 0.6, [[0.16, 0], [0.1, 0.12], [0.34, 0.45], [0.4, 0.75], [0.33, 0.75]], 16, MAT.BRONZE, C.or)
  a.amphore(1.3, 0.1, 1.3)
  a.amphore(1.5, 0.6, 1.1)
}
function corpsDeGarde(a: Atelier): void {
  const { m } = a
  const [w, d, h] = [8.6, 6.2, 6.6]
  const t = hex('#c2b492')
  m.boite(0, -0.2, 0, w + 0.8, 1.3, d + 0.8, MAT.MOELLON, C.pierreSombre)
  m.boite(0, 0, 0, w, h, d, MAT.PIERRE, t)
  for (const s of [-1, 1]) a.dans(s * (w / 2 - 0.4), 0, d / 2 - 0.4, 0, () => tourCarree(a, 2.7, h + 3, 'tuile', C.rouge, MAT.PIERRE, t))
  for (const s of [-1, 1]) {
    m.boite(0, h, s * (d / 2 - 0.1), w, 0.42, 0.34, MAT.PIERRE, t)
    m.boite(s * (w / 2 - 0.1), h, 0, 0.34, 0.42, d, MAT.PIERRE, t)
    for (let i = 0; i < 7; i++) m.boite(-w * 0.42 + i * w * 0.14, h + 0.42, s * (d / 2 - 0.1), 0.62, 0.5, 0.34, MAT.PIERRE, t)
    for (let i = 0; i < 4; i++) m.boite(s * (w / 2 - 0.1), h + 0.42, -d * 0.36 + i * d * 0.24, 0.34, 0.5, 0.62, MAT.PIERRE, t)
  }
  a.porte(0, 0, d / 2 + 0.38, 1.9, 2.6, nuancer(C.boisSombre, 1.1))
  m.boite(0, 2.7, d / 2 + 0.3, 3, 0.5, 0.5, MAT.ENDUIT, C.pierreClaire, true)
  // deux lions affrontés au-dessus du linteau, comme à Mycènes
  m.quad([-1.3, 3.2, d / 2 + 0.12], [1.3, 3.2, d / 2 + 0.12], [0, 5, d / 2 + 0.08], [0, 5, d / 2 + 0.08], MAT.ENDUIT, C.pierreSombre)
  m.poutre([0, 3.2, d / 2 + 0.2], [0, 4.4, d / 2 + 0.16], 0.13, MAT.ENDUIT, C.pierreClaire, 10, 0.1)
  for (const s of [-1, 1]) {
    m.poutre([s * 0.85, 3.4, d / 2 + 0.18], [s * 0.36, 4, d / 2 + 0.18], 0.2, MAT.ENDUIT, C.pierreClaire, 9, 0.16)
    m.sphere(s * 0.3, 4.2, d / 2 + 0.2, 0.17, MAT.ENDUIT, C.pierreClaire, 9)
    m.poutre([s * 0.9, 3.45, d / 2 + 0.18], [s * 1.02, 3.2, d / 2 + 0.2], 0.09, MAT.ENDUIT, C.pierreClaire, 6)
    m.boite(s * 2.6, 3.4, d / 2, 0.5, 1.2, 0.07, MAT.ENDUIT, C.pierreClaire)
    m.boite(s * 2.6, 3.55, d / 2 + 0.03, 0.17, 0.9, 0.06, MAT.UNI, C.noir)
    a.brasero(s * 1.9, d / 2 + 1.3, 0, 1.3)
  }
}
function magasins(a: Atelier): void {
  reserves(a, C.or)
  for (const [x, z] of [[-1.9, -0.3], [-1.75, 0.55]]) a.m.tour(x, 0, z, [[0.2, 0], [0.42, 0.45], [0.46, 0.85], [0.26, 1.2], [0.32, 1.28], [0, 1.2]], 16, MAT.UNI, C.argile)
}
const tourAngle = (a: Atelier) => tourCarree(a, 3.4, 8.4, 'tuile', C.rouge, MAT.PIERRE, hex('#c2b492'))

const toFort = (x: number, z: number) => Math.atan2(24 - x, 2 - z)

/** formes par décor : rayon d'emprise, hauteur, lacet (0 : façade au sud), debout, ruine */
const FORMES: Record<VillageCible['decor'], Record<string, Forme>> = {
  camp: {
    'tente-chef': [3.2, 3.6, 1.1, tenteChef, toileRuine(4.6, PEAU)],
    'tente-o': [2, 2.3, 0.7, (a) => tente(a, 2.1, 2.3, PEAU2), toileRuine(3, PEAU2)],
    'tente-e': [2, 2.2, -0.4, (a) => tente(a, 2, 2.2, PEAU), toileRuine(2.9, PEAU)],
    'tente-ne': [2, 2.3, -0.9, (a) => tente(a, 2.1, 2.3, C.stucOcre), toileRuine(3, C.stucOcre)],
    butin: [1.6, 1.2, 0.3, reserves, tasRuine(1.4, C.argile)],
  },
  hameau: {
    'grande-hutte': [3.7, 5.6, 1, rond(3.2, 2.3), hutteRuine(3.2)],
    'hutte-o': [2.6, 4.2, 0.9, rond(2.1, 1.8), hutteRuine(2.1)],
    'hutte-e': [2.5, 4, 0.2, rond(2, 1.75), hutteRuine(2)],
    enclos: [2.3, 1, 0, (a) => enclos(a), (a) => (a.cloture([[-1.9, -1.6], [0.4, -1.6]]), a.cloture([[1.9, 0.2], [1.9, 1.6]]), tasRuine(1.5, C.chaume)(a))],
    butin: [1.6, 1.2, -0.3, reserves, tasRuine(1.4, C.chaume)],
  },
  comptoir: {
    entrepot: [4.6, 3.9, 0.35, entrepot, maisonRuine(8.4, 5.2, 3.3, MAT.ENDUIT, hex('#d3c3a0'))],
    'amphores-h': [1.8, 2.3, 0.2, (a) => amphores(a, C.or), tasRuine(1.5, C.argile)],
    'amphores-v': [1.8, 2.3, -0.2, (a) => amphores(a, POURPRE), tasRuine(1.5, POURPRE)],
    balance: [1.5, 2.4, 0.4, balance, tasRuine(1.2, C.bronze)],
    butin: [1.7, 1.6, 0.5, caisses, tasRuine(1.5, C.bois)],
  },
  village: {
    'grande-maison': [4, 6, 0.5, (a) => grandeMaison(a, 6.6, 4.4, 4.3), maisonRuine(6.6, 4.4, 4.3, MAT.MOELLON, P.creme)],
    'maison-o': [2.8, 4, 0.7, cossue('simple', 4.2, 3.4, P.ocre, P.terre), maisonRuine(4.2, 3.4, 2.5, MAT.MOELLON, P.ocre)],
    'maison-e': [2.7, 4, -0.1, petite(4, 3.2, 2.5, P.creme), maisonRuine(4, 3.2, 2.5, MAT.MOELLON, P.creme)],
    'maison-ne': [2.5, 3.4, -0.6, petite(3.8, 3, 2.1, P.rose), maisonRuine(3.8, 3, 2.1, MAT.MOELLON, P.rose)],
    puits: [1.2, 2.7, 0.3, puits, (a) => (a.m.tour(0, 0, 0, [[0.95, 0], [0.9, 0.35], [0.7, 0.3], [0.66, 0.05], [0, 0.05]], 14, MAT.MOELLON, nuancer(C.pierre, 0.7)), gravats(a, 2.6, 2.6, 26, MAT.MOELLON, C.pierre, 0.3))],
    butin: [1.6, 1.2, -0.4, reserves, tasRuine(1.4, C.argile)],
  },
  fort: {
    'tour-guet': [2, 9.6, 0, tourGuet, tourBoisRuine],
    'baraque-o': [3.8, 3.6, 0.35, (a) => baraque(a, 6.6, 3.4), maisonRuine(6.6, 3.4, 2.6, MAT.BOIS, C.bois)],
    'baraque-e': [3.4, 3.5, -0.2, (a) => baraque(a, 5.6, 3.2), maisonRuine(5.6, 3.2, 2.6, MAT.BOIS, C.bois)],
    ratelier: [1.6, 2.4, 0.5, ratelier, tasRuine(1.3, C.bronze)],
    feu: [2.1, 2, 0, grandFeu, tasRuine(1.3, SUIE)],
  },
  cite: {
    temple: [6, 7.5, PI / 2, (a) => temple(a, 3), templeRuine],
    'maison-o': [3.6, 5, 0.8, demeure, demeureRuine],
    'maison-e': [3.6, 5, -0.5, demeure, demeureRuine],
    butin: [2, 1.4, 0.4, offrandes, tasRuine(1.6, C.or)],
  },
  citadelle: {
    donjon: [4, 11, PI / 2, (a) => donjon(a, 6.2, 11), donjonRuine(6.2, 11)],
    greniers: [3.7, 2.4, -0.4, greniers, maisonRuine(6.2, 4, 2.4, MAT.MOELLON, P.sable)],
    etendard: [1.2, 7.4, 0.8, mat, matRuine],
    butin: [1.7, 1.2, 0, tresor, tasRuine(1.4, C.or)],
  },
  forteresse: {
    'corps-garde': [5.2, 9, PI / 2, corpsDeGarde, donjonRuine(8, 7.5)],
    'tour-o': [2.5, 10, 0.6, tourAngle, donjonRuine(3.4, 7)],
    'tour-e': [2.5, 10, -0.5, tourAngle, donjonRuine(3.4, 7)],
    etendard: [1.2, 7.4, 0.8, mat, matRuine],
    butin: [2, 1.4, 0.2, magasins, tasRuine(1.6, C.argile)],
  },
}

type Voisin = [x: number, z: number, r: number, f: Batie, lacet?: number]
/** le reste du bourg, hors de l'axe de la porte et des ouvrages */
const VOISINS: Record<VillageCible['decor'], Voisin[]> = {
  camp: [
    [2, -13, 2.2, (a) => tente(a, 2, 2.2, PEAU2)], [-11, -12, 2.2, (a) => tente(a, 2.2, 2.4, PEAU)], [13, -11, 2.2, (a) => tente(a, 1.9, 2.1, C.stucOcre)],
    [-4, -4.5, 1.6, (a) => a.feuDeCamp(0, 0, 1.2)], [11, 15, 1.6, (a) => a.charrette(0, 0, 0.6)], [-13, 13, 2.2, (a) => tente(a, 2, 2.2, PEAU2)], [-20, -3, 1.8, ratelier], [6, -6.5, 1.5, (a) => reserves(a, C.rouge)], [18, -7.5, 1.6, (a) => a.feuDeCamp(0, 0, 1)], [2, 21, 2.2, (a) => tente(a, 2, 2.2, PEAU)], [-19, -9.5, 2.2, (a) => tente(a, 2, 2.2, C.stucOcre)], [13, -4.5, 1.5, sechoir], [-9, 9, 1.4, sechoir],
  ],
  hameau: [
    [8.5, -6, 1.5, sechoir], [22, -7.5, 1.6, charrette], [-5, 13.5, 1.5, meule], [-20, 9.5, 1.5, meule], [-6, -6.5, 1.5, (a) => a.grumes(0, 0, 2.6, 3)], [15.5, 19, 1.5, sechoir],
    [-2, -14, 2.6, rond(2, 1.8)], [-15, -11, 2.6, rond(2.1, 1.8)], [11, -14, 2.5, rond(1.9, 1.7)], [-14, 14, 2.6, rond(2, 1.8)], [1, -5.5, 1.6, (a) => a.feuDeCamp(0, 0, 1.1)],
    [8, 20, 1.8, (a) => a.charrette(0, 0, 0.9)], [-23, 2, 2.4, rond(1.9, 1.7)],
  ],
  comptoir: [
    [9, -6.5, 1.6, charrette], [21, -7, 1.7, caisses], [-14, -4.5, 1.7, caisses], [9.5, 13, 1.5, sechoir], [-3, -14, 3.4, cossue('auvent', 5, 3.6, P.creme, P.bleu, P.bleu)], [-15, -11, 3, cossue('simple', 4.4, 3.4, P.ocre, null, P.rouge)], [11, -13, 3, petite(4.4, 3.4, 2.5, P.rose)], [3, 19, 1.6, (a) => a.etal(0, 0, 0, POURPRE)], [7, 18.5, 1.6, (a) => a.etal(0, 0, 0, C.or)],
    [16, 17, 1.8, (a) => a.charrette(0, 0, 0.4)], [2, -7, 1.6, (a) => a.etal(0, 0, 0, POURPRE)], [-23, 3, 2.8, petite(3.8, 3.2, 2.4, P.creme)],
  ],
  village: [
    [9.5, -6.5, 1.6, charrette], [20, -6.5, 1.5, sechoir], [-19, 8.5, 1.5, meule], [-6, 14.5, 1.5, (a) => a.grumes(0, 0, 2.4, 3)], [22.5, 15, 1.5, meule], [-2, -14.5, 2.9, cossue('auvent', 4.2, 3.4, P.rose, P.rouge)], [-15, -11.5, 2.9, cossue('simple', 4.2, 3.2, P.creme, P.bleu, P.bleu)], [10.5, -14, 2.9, petite(4, 3.2, 2.4, P.ocre)], [19, -14.5, 2.7, cossue('simple', 3.6, 3, P.creme, P.rouge)], [-13, 15, 2.9, cossue('auvent', 4.2, 3.2, P.ocre, null, P.rouge)],
    [-23.5, 0, 2.8, petite(3.8, 3.2, 2.3, P.rose)], [2, 22, 2, (a) => a.charrette(0, 0, 1.2)], [3, -7, 1.6, (a) => a.etal(0, 0, 0, C.rouge)], [-6, -6.5, 1.6, (a) => a.etal(0, 0, 0, C.bleu)],
  ],
  fort: [
    [8.5, -6.5, 1.6, charrette], [20.5, -4.6, 1.4, sechoir], [-7, -5.5, 1.5, reserves], [18, 14, 1.6, (a) => a.feuDeCamp(0, 0, 1.2)], [0, -14, 3.8, (a) => baraque(a, 6.4, 3.4)], [-14, -11, 3.6, (a) => baraque(a, 5.6, 3.2)], [12, -13.5, 2.2, (a) => tente(a, 2, 2.2, C.creme)], [17.5, -10.5, 2.2, (a) => tente(a, 2, 2.2, C.creme)], [1, 22, 2.2, (a) => tente(a, 2.1, 2.3, C.creme)],
    [-10, 16, 2.2, (a) => tente(a, 2.1, 2.3, C.creme)], [1, -6.5, 1.6, (a) => a.grumes(0, 0, 3, 3)], [-23, -2, 1.8, ratelier],
  ],
  cite: [
    [-3, -17, 3.4, cossue('galerie', 5, 3.8, P.creme, P.bleu, P.bleu)], [-15, -12.5, 3.2, cossue('auvent', 4.6, 3.6, P.rose, P.rouge)], [9, -17, 3.2, cossue('simple', 4.6, 3.6, P.ocre, P.terre, P.rouge)], [18.5, -13.5, 3, petite(4.2, 3.4, 2.6, P.creme)], [-24, -1, 3, petite(4, 3.4, 2.7, P.ocre)],
    [-9, 20, 3, cossue('auvent', 4.2, 3.4, P.creme, P.bleu, P.bleu)], [10, 21, 3, cossue('simple', 4.2, 3.4, P.rose, P.rouge)], [15.5, -6.5, 1.3, (a) => a.statue(0, 0, 0, 3.4)], [15.5, 6.5, 1.3, (a) => a.statue(0, 0, 0, 3.4, true)],
  ],
  citadelle: [
    [-3, -16.5, 3.2, cossue('auvent', 4.6, 3.6, P.sable, P.terre, P.rouge)], [10, -15.5, 3.2, cossue('simple', 4.6, 3.4, P.creme, P.bleu, P.bleu)], [-16, -10, 3.2, petite(4.6, 3.6, 2.8, P.terre)], [-15, 13.5, 3, petite(4.2, 3.4, 2.6, P.sable)], [0, 21, 3.4, (a) => baraque(a, 5.6, 3.2)],
    [18, -9.5, 1.8, ratelier], [12, 8, 1.6, (a) => a.brasero(0, 0, 0, 1.6)], [12, -7, 1.6, (a) => a.brasero(0, 0, 0, 1.6)],
  ],
  forteresse: [
    [-3, -16.5, 3.4, cossue('simple', 5, 3.8, P.sable, P.rouge, P.rouge)], [10, -16, 3.2, cossue('auvent', 4.6, 3.6, P.creme, P.terre)], [19.5, -11, 2.7, tourAngle], [-19, -11.5, 2.7, tourAngle], [-8, 21, 3.4, (a) => baraque(a, 5.6, 3.2)], [8, 21.5, 3.2, petite(4.6, 3.4, 2.8, P.terre)],
    [13.5, 7, 1.8, ratelier], [13.5, -7, 1.8, ratelier], [-24, 1.5, 2.8, petite(3.8, 3.2, 2.6, P.sable)],
  ],
}

const ARBRES: Record<VillageCible['decor'], Bourg['arbres']> = {
  camp: [['chene', -7, -20, 1], ['buisson', 7, -20, 1], ['olivier', -20, 8, 1.1], ['buisson', 14, 21, 1]],
  hameau: [['chene', 5, -20, 1.1], ['pin', -9, -19, 0.9], ['olivier', -7, 20, 1], ['buisson', 19, -14, 1], ['buisson', 17, 17, 1]],
  comptoir: [['olivier', 5, -20, 1], ['cypres', -9, -18.5, 1.1], ['olivier', -8, 20, 1.1], ['cypres', 21, -14, 1]],
  village: [['cypres', 4.5, -21, 1.2], ['olivier', -8.5, -20, 1.1], ['chene', -4, 20, 1], ['cypres', 15, 19, 1], ['olivier', 24, -7.5, 0.9]],
  fort: [['pin', 6.5, -20, 0.9], ['pin', -7, -21, 1]],
  cite: [['cypres', 11.5, -9, 1.2], ['cypres', 11.5, 9.5, 1.2], ['cypres', -7, -7.5, 1.25], ['cypres', -7, 7.5, 1.25], ['olivier', 3, -23, 1.1], ['olivier', -17, 18, 1.1], ['cypres', 24.5, -5, 1]],
  citadelle: [['cypres', 3.5, -21, 1.1], ['olivier', -9, 21, 1], ['pin', -22, 5, 0.9]],
  forteresse: [['cypres', 4, -21, 1.2], ['cypres', -10, -19, 1.2], ['chene', 16, 18, 0.9]],
}

/** des peaux ou du poisson à sécher, sur trois rangs */
function sechoir(a: Atelier): void {
  const { m } = a
  for (const s of [-1, 1]) for (const q of [-1, 1]) m.poutre([s * 1.1, 0, q * 0.55], [s * 1.1, 1.75, q * 0.05], 0.045, MAT.BOIS, C.bois, 5)
  for (const [y, z] of [[1.7, 0], [1.15, 0.22], [1.15, -0.22]]) m.poutre([-1.3, y, z], [1.3, y, z], 0.03, MAT.BOIS, C.boisClair, 5)
  for (let i = 0; i < 4; i++) {
    const x = -0.85 + i * 0.56
    m.panneau([[x - 0.23, 0.72, 0], [x + 0.21, 0.66, 0], [x + 0.24, 1.7, 0], [x - 0.24, 1.7, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, nuancer([PEAU, PEAU2, C.stucOcre][i % 3], 0.9), [60, 60, 0, 0])
  }
  for (const z of [-0.22, 0.22]) for (let i = 0; i < 8; i++) m.poutre([-1 + i * 0.28, 1.13, z], [-1 + i * 0.28, 0.85, z], 0.03, MAT.UNI, nuancer(C.boisClair, 0.9 + m.rnd() * 0.3), 5, 0.055)
}
function meule(a: Atelier): void {
  const { m } = a
  m.tour(0, 0, 0, [[1.05, 0], [1.25, 0.5], [1.1, 1.2], [0.55, 1.85], [0.06, 2.3]], 16, MAT.CHAUME, C.chaume)
  m.poutre([0, 1.8, 0], [0, 2.75, 0], 0.045, MAT.BOIS, C.boisSombre, 5)
  m.poutre([1.5, 0, 0.5], [0.85, 1.6, 0.35], 0.025, MAT.BOIS, C.boisClair, 5)
  for (let i = 0; i < 7; i++) m.sphere(cos(i * 0.9) * 1.35, 0, sin(i * 0.9) * 1.35, 0.3, MAT.CHAUME, nuancer(C.chaume, 0.85), 7, 0.09)
}
function charrette(a: Atelier): void {
  a.charrette(0, 0, 0)
}
/** on s'est déjà battu ici : boucliers perdus, hampes brisées, traits fichés, terre noircie */
function lutter(a: Atelier, t: Terrain, pris: (x: number, z: number) => boolean): void {
  const { m } = a
  const R = m.rnd
  for (let i = 0; i < 46; i++) {
    const dedans = i % 2 === 0
    const [x, z] = dedans ? [10 + R() * 18, (R() - 0.5) * 15] : [40.5 + R() * 13, (R() - 0.5) * 24]
    if (pris(x, z)) continue
    a.dans(x, lit(t, x, z), z, R() * 6.28, () => {
      const k = i % 6
      if (k < 1) {
        // un bouclier crevé, à plat ou de guingois sur son bord
        m.poutre([0, 0.02, 0], [0.008, 0.05, 0.005], 0.34, MAT.BRONZE, nuancer(C.bronze, 0.7), 18, 0.33)
        m.poutre([0.008, 0.05, 0.005], [0.018, 0.1, 0.012], 0.3, MAT.TISSU, nuancer(R() < 0.5 ? C.rouge : C.bleu, 0.75), 18, 0.09)
        m.poutre([0.018, 0.1, 0.012], [0.022, 0.13, 0.014], 0.08, MAT.BRONZE, C.bronze, 10, 0.02)
      } else if (k < 3) {
        m.poutre([-0.7, 0.03, 0], [0.35, 0.05, 0.1], 0.02, MAT.BOIS, C.boisClair, 5)
        m.poutre([0.5, 0.03, -0.12], [1.2, 0.03, -0.4], 0.02, MAT.BOIS, C.boisClair, 5)
        m.poutre([1.2, 0.03, -0.4], [1.42, 0.03, -0.49], 0.04, MAT.BRONZE, C.bronze, 5, 0.004)
      } else if (k < 5) for (let j = 0; j < 3; j++) {
        const [u, v] = [(R() - 0.5) * 1.8, (R() - 0.5) * 1.8]
        m.poutre([u, -0.03, v], [u + 0.13, 0.36, v + 0.07], 0.008, MAT.BOIS, C.boisClair, 4)
        m.poutre([u + 0.105, 0.29, v + 0.056], [u + 0.135, 0.37, v + 0.072], 0.017, MAT.UNI, C.creme, 3, 0.012)
      }
      else for (let j = 0; j < 4; j++) {
        const [u, v, b] = [(R() - 0.5) * 0.8, (R() - 0.5) * 0.8, R() * 6.28]
        m.poutre([u, 0.02, v], [u + cos(b) * 0.4, 0.05, v + sin(b) * 0.4], 0.03, MAT.BOIS, j % 2 ? BRULE : C.bois, 5, 0.018)
      }
    })
  }
}

/** le désordre du quotidien : bois de chauffe, jarres, paniers et bottes au pied des murs */
function bazar(a: Atelier, i: number, r: number): void {
  const { m } = a
  const k = i % 5
  if (k === 0) {
    for (let j = 0; j < 9; j++) m.poutre([-0.5 + m.rnd() * 0.06, 0.1 + Math.floor(j / 4) * 0.17, r + (j % 4) * 0.19], [0.5 + m.rnd() * 0.06, 0.1 + Math.floor(j / 4) * 0.17, r + (j % 4) * 0.19], 0.085, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.4), 6)
    m.poutre([0.9, 0, r + 0.2], [0.9, 0.42, r + 0.2], 0.24, MAT.BOIS, C.boisClair, 10)
  } else if (k === 1) {
    a.amphore(-0.3, r, 1.05)
    a.amphore(0.15, r + 0.2, 0.85)
    a.panier(0.7, r, 1, C.chaume)
  } else if (k === 2) {
    a.tonneau(-0.4, r)
    a.caisse(0.35, r + 0.05, 0.6, 0.3)
    a.sacs(1.3, r + 0.1, 3)
  } else if (k === 3) {
    m.sphere(0, 0.1, r + 0.2, 0.6, MAT.CHAUME, C.chaume, 10, 0.5)
    m.poutre([0.35, 0.1, r + 0.5], [-0.1, 1.25, r + 0.1], 0.02, MAT.BOIS, C.boisClair, 5)
  } else {
    // du linge, ou des peaux, à sécher
    for (const s of [-1, 1]) m.poutre([s * 0.9, 0, r + 0.2], [s * 0.9, 1.25, r + 0.2], 0.04, MAT.BOIS, C.bois, 5)
    m.poutre([-1, 1.2, r + 0.2], [1, 1.2, r + 0.2], 0.018, MAT.BOIS, C.creme, 4)
    for (const [x, t] of [[-0.55, C.creme], [0.05, P.ocre], [0.6, C.rouge]] as [number, Teinte][]) m.panneau([[x - 0.24, 0.5, r + 0.2], [x + 0.24, 0.5, r + 0.2], [x + 0.24, 1.2, r + 0.2], [x - 0.24, 1.2, r + 0.2]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, t, [40, 40, 0, 0])
  }
}
/** un carré de légumes derrière sa claie basse */
function potager(a: Atelier): void {
  const { m } = a
  a.cloture([[-1.3, -1.1], [1.3, -1.1], [1.3, 1.1]])
  a.cloture([[-1.3, 0.2], [-1.3, -1.1]])
  for (let i = 0; i < 4; i++) {
    const z = -0.75 + i * 0.5
    m.poutre([-1.05, 0, z], [1.05, 0, z], 0.15, MAT.UNI, nuancer(BRULE, 1.25), 7)
    for (let j = 0; j < 6; j++) m.sphere(-0.9 + j * 0.36 + m.rnd() * 0.08, 0.16, z, 0.11 + m.rnd() * 0.05, MAT.CHAUME, nuancer(hex(i % 2 ? '#6f8a45' : '#8f9a52'), 0.85 + m.rnd() * 0.3), 6, 0.1)
  }
}
/** un billot, sa cognée et les bûches fendues autour */
function billot(a: Atelier): void {
  const { m } = a
  m.poutre([0, 0, 0], [0, 0.48, 0], 0.3, MAT.BOIS, C.bois, 10)
  m.poutre([0.05, 0.46, 0], [0.62, 0.92, 0.12], 0.025, MAT.BOIS, C.boisClair, 5)
  m.boite(0.05, 0.44, 0, 0.2, 0.13, 0.05, MAT.BRONZE, C.bronze)
  for (let i = 0; i < 9; i++) {
    const [b, d, l] = [m.rnd() * 6.28, 0.5 + m.rnd() * 0.6, m.rnd() * 3.14]
    const [x, z] = [cos(b) * d, sin(b) * d]
    m.poutre([x - cos(l) * 0.22, 0.06, z - sin(l) * 0.22], [x + cos(l) * 0.22, 0.07, z + sin(l) * 0.22], 0.07, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.35), 5)
  }
}
/** une auge de bois, son seau, la paille que les bêtes ont tirée */
function auge(a: Atelier): void {
  const { m } = a
  for (const s of [-1, 1]) m.boite(0, 0, s * 0.26, 1.7, 0.42, 0.07, MAT.BOIS, C.bois)
  for (const s of [-1, 1]) m.boite(s * 0.82, 0, 0, 0.07, 0.42, 0.5, MAT.BOIS, C.bois)
  m.boite(0, 0.05, 0, 1.6, 0.24, 0.46, MAT.CHAUME, C.chaume)
  m.poutre([1.2, 0, 0.3], [1.2, 0.34, 0.3], 0.16, MAT.BOIS, C.boisClair, 9, 0.19)
  for (let i = 0; i < 4; i++) m.sphere(-0.7 + i * 0.45, 0, 0.6 + m.rnd() * 0.25, 0.26, MAT.CHAUME, nuancer(C.chaume, 0.8 + m.rnd() * 0.2), 7, 0.05)
}
/** un repas laissé là : table renversée, bancs, vaisselle à terre */
function repas(a: Atelier): void {
  const { m } = a
  a.dans(0, 0, 0, 0.3, () => {
    m.boite(0, 0, 0, 1.5, 0.75, 0.07, MAT.BOIS, C.bois)
    for (const s of [-1, 1]) for (const y of [0.12, 0.62]) m.poutre([s * 0.6, y, 0], [s * 0.6, y, 0.6], 0.035, MAT.BOIS, C.boisSombre, 5)
  })
  m.boite(0.1, 0.3, -0.75, 1.4, 0.07, 0.28, MAT.BOIS, C.boisClair)
  for (const s of [-1, 1]) m.boite(0.1 + s * 0.55, 0, -0.75, 0.08, 0.3, 0.24, MAT.BOIS, C.boisClair)
  a.panier(-0.9, -0.5, 0.8, C.rouge)
  for (let i = 0; i < 4; i++) m.sphere(-0.5 + i * 0.35, 0.02, 1 + m.rnd() * 0.2, 0.1, MAT.UNI, C.argile, 8, 0.05)
}
function provisions(a: Atelier): void {
  a.sacs(-0.6, 0.1, 3)
  a.amphore(0.5, -0.2, 1)
  a.amphore(0.75, 0.2, 0.85)
  a.panier(0.1, 0.55, 0.9, C.chaume)
}
const MENUS: Record<VillageCible['decor'], ((a: Atelier) => void)[]> = {
  camp: [billot, ratelier, provisions, repas, auge],
  hameau: [potager, billot, auge, meule, repas, potager, provisions],
  comptoir: [provisions, caisses, repas, billot, auge],
  village: [potager, auge, billot, repas, provisions, meule],
  fort: [billot, ratelier, auge, repas, provisions],
  cite: [provisions, repas, potager, caisses],
  citadelle: [ratelier, provisions, auge, billot, repas],
  forteresse: [ratelier, provisions, caisses, auge, repas],
}
/** la vie se tient dans les vides : on y sème de petites choses, en laissant partout de quoi passer */
function habiter(decor: VillageCible['decor'], pris: Emprise[]): Voisin[] {
  const R = alea(decor.length * 17 + 5)
  const l: Voisin[] = []
  const r = 1.6
  for (let i = 0; i < 900 && l.length < 13; i++) {
    const a = R() * 6.28
    const d = 6 + Math.sqrt(R()) * 21
    const [x, z] = [cos(a) * d, sin(a) * d]
    if ((x > 4 && Math.abs(z) < 3.6 + r) || pris.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + r + 0.9) || l.some((q) => Math.hypot(x - q[0], z - q[1]) < 2 * r + 1.3)) continue
    const f = MENUS[decor]
    l.push([x, z, r, f[l.length % f.length], R() * 6.28])
  }
  return l
}

/** là où il reste de la terre au soleil, un jardin clos de murs bas : jamais dans l'axe de la porte, ni sur ce qui existe déjà */
function jardiner(decor: VillageCible['decor'], pris: Emprise[]): Emprise[] {
  const nb = { camp: 0, hameau: 2, comptoir: 1, village: 3, fort: 0, cite: 2, citadelle: 1, forteresse: 1 }[decor]
  const R = alea(decor.length * 23 + 11)
  const l: Emprise[] = []
  for (let i = 0; i < 1200 && l.length < nb; i++) {
    const [a, d] = [R() * 6.28, 9 + Math.sqrt(R()) * 18]
    const e = { x: cos(a) * d, z: sin(a) * d, r: 2.1 }
    if ((e.x > 2 && Math.abs(e.z - 1) < 7) || [...pris, ...l].some((q) => Math.hypot(e.x - q.x, e.z - q.z) < q.r + e.r + 0.3)) continue
    l.push(e)
  }
  return l
}

/** des pieux taillés, croisés deux à deux : une bande n'a pas de mur, elle a ses chevaux de frise */
function friser(a: Atelier): void {
  const { m } = a
  for (let i = 0; i < 26; i++) {
    const b = 0.42 + (i / 25) * 5.44
    if (i % 9 === 4) continue // on y passe, on s'y presse
    a.dans(cos(b) * 27.5, 0, sin(b) * 27.5, PI / 2 - b, () => {
      m.poutre([-1.9, 0.62, 0], [1.9, 0.6, 0.1], 0.1, MAT.BOIS, C.bois, 6)
      for (let j = 0; j < 7; j++) {
        const x = -1.7 + j * 0.56 + m.rnd() * 0.14
        const s = j % 2 ? 1 : -1
        m.poutre([x, -0.05, -s * 0.55], [x + 0.06, 1.1, s * 0.5], 0.065, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3), 6)
        m.poutre([x + 0.06, 1.1, s * 0.5], [x + 0.08, 1.4, s * 0.77], 0.065, MAT.BOIS, C.boisClair, 6, 0.004)
      }
    })
  }
}

export function bourgDe(v: VillageCible): Bourg {
  const F = FORMES[v.decor]
  const pieces = ouvragesDe(v, GEO_EXPEDITION.place).map((o): Piece => {
    const [x, z] = versMonde(o.x, o.y)
    const [r, h, lacet, debout, ruine] = F[o.id]
    const poser = (f: (a: Atelier) => void) => (a: Atelier) => a.dans(x, 0, z, lacet, () => f(a))
    return { id: o.id, x, z, r, h, lacet, debout: poser(debout), ruine: poser(ruine), quitte: o.id === 'enclos' ? poser((a) => enclos(a, false)) : undefined }
  })
  const grands = VOISINS[v.decor]
  const voisins = [...grands, ...habiter(v.decor, [...pieces, ...grands.map(([x, z, r]) => ({ x, z, r })), ...ARBRES[v.decor].map(([, x, z]) => ({ x, z, r: 0.6 }))])]
  const pierre = ['cite', 'citadelle', 'forteresse'].includes(v.decor)
  // les façades regardent la place, à quelques degrés près
  const face = ([x, z, , , l]: Voisin) => l ?? toFort(x * 0.8, z) * 0.55 + (z < 0 ? 0 : PI * 0.75)
  const jardins = jardiner(v.decor, [...pieces, ...voisins.map(([x, z, r]) => ({ x, z, r }))])
  return {
    pieces,
    fixe: (a) => {
      voisins.forEach((q, i) => {
        const [x, z, r, f] = q
        const lacet = face(q)
        a.dans(x, 0, z, lacet, () => f(a))
        if (r >= 2.2) a.dans(x, 0, z, lacet + (i % 2 ? 0.75 : -0.75), () => bazar(a, i, r + 0.1))
      })
      if (v.decor === 'camp') friser(a)
      lutter(a, v.terrain, (x, z) => [...pieces, ...voisins.map(([x, z, r]) => ({ x, z, r }))].some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.8))
    },
    bati: [...voisins.map(([x, z, r]) => ({ x, z, r })), ...jardins],
    parure: (a, saison) => parer(a, voisins.flatMap((q) => (q[3].gabarit ? [[q[0], q[1], face(q), q[3].gabarit] as const] : [])), jardins, saison, pierre),
    arbres: ARBRES[v.decor],
    dalle: pierre ? { x: 5, z: 1, r: 11 } : null,
    brigands: v.decor === 'camp',
  }
}

/** en marchant de là vers la mer, où le sable devient mouillé */
const au = (t: Terrain, x: number, z: number, dx: number, dz: number): number => {
  let k = 0
  while (k < 60 && auLarge(t, x + dx * k, z + dz * k) < -2.2) k += 0.25
  return dx ? x + k : z + k
}
/** ce que la colonne laisse derrière elle : un camp de marche, ou ses navires tirés sur la grève */
export function camper(a: Atelier, t: Terrain): Emprise[] {
  const R = alea(12)
  const l: Emprise[] = []
  const pose = (x: number, z: number, r: number, lacet: number, f: () => void) => {
    a.dans(x, lit(t, x, z) - 0.03, z, lacet, f)
    l.push({ x, z, r })
  }
  const [cx, cz] = t === 'ile' ? [63, 24] : [76, 27]
  for (const [dx, dz, b] of [[0, 0, -1.9], [4.6, 3.4, -2.2], [-4.4, 3.8, -1.5]]) pose(cx + dx, cz + dz, 2, b, () => tente(a, 1.9, 2.1, nuancer(C.creme, 0.92 + R() * 0.08)))
  pose(cx - 1.5, cz - 4.2, 1.2, 0, () => a.drapeau(0, 0, 0, 5, C.bleu))
  pose(cx + 4, cz - 2.2, 1.3, 0, () => a.feuDeCamp(0, 0, 1))
  pose(cx - 5.6, cz - 1.6, 1.6, 0.7, () => a.charrette(0, 0, 0))
  pose(cx + 1.2, cz + 5.6, 1.4, 0.2, () => reserves(a))
  // sur la grève, les barques de ceux qui pêchaient là hier encore
  if (t === 'cote') l.push(...echouer(a, t, [[24, au(t, 24, 40, 0, 1), 0.2], [38, au(t, 38, 40, 0, 1), -0.25], [-33, au(t, -33, 40, 0, 1), 0.1]]))
  if (t === 'ile') l.push(...echouer(a, t, [[au(t, 50, -11.5, 1, 0), -11.5, 1.45], [au(t, 50, 23, 1, 0), 23, 1.8]]))
  return l
}

/** les coques : [x, z, lacet, taille], à la limite de l'eau ou au mouillage */
export function navires(v: VillageCible): [number, number, number, number][] {
  const l: [number, number, number, number][] = []
  const bord = (dx: number, dz: number, x0: number, z0: number, m: number): [number, number] => {
    let k = 0
    while (k < 120 && auLarge(v.terrain, x0 + dx * k, z0 + dz * k) < m) k += 0.5
    return [x0 + dx * k, z0 + dz * k]
  }
  if (v.terrain === 'ile')
    for (const [z, m, k] of [[4, 3, 1.1], [11.5, 3.4, 1.15], [33, 3, 1.1], [-8, 14, 1.05]]) {
      const [x, y] = bord(1, 0.12, 50, z, m)
      l.push([x, y, -1.45 - z * 0.006, k])
    }
  if (v.terrain === 'cote')
    for (const [x, m, k] of v.decor === 'fort' ? [[-20, 3, 1.1], [-9, 3.2, 1.15], [3, 2.9, 1.1], [16, 15, 1.1]] : [[-10, 6, 1.2], [6, 17, 1.2]]) {
      const [px, pz] = bord(0, 1, x, 36, m)
      l.push([px, pz, PI + 0.05 + x * 0.004, k])
    }
  return l
}

/** où accrocher la jauge d'un ouvrage : au ras du toit, jamais plus haut qu'on ne voit à pied */
export const hauteurPiece = (p: Piece): number => Math.min(p.h, 8) + 0.9
