import { C, MAT, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import { bloc, dresser, houppier, tronc } from '../plantes'
import { Atelier, fronton, meler, nuancer, P, tourCarree, PI, cos, sin, type Baie, type Batir } from './commun'

/*
 * LA VILLE, DU HAMEAU À LA CAPITALE. D'un niveau à l'autre la silhouette change,
 * pas seulement la matière : cônes de chaume, puis pignons à colombage, puis
 * toits de tuiles autour des cours, puis étages, galeries et portiques.
 */

// ── Ce dont on fait les maisons ──────────────────────────────────────────────

/** hutte ronde : torchis sur clayonnage, cône de chaume en trois épaisseurs, peau à l'entrée (+Z) */
export function hutte(a: Atelier, r: number, h = 1.55, t: Teinte = P.terre): void {
  const { m } = a
  const N = 18
  // sous le torchis il n'y a que des claies : rien à écailler
  const usure = m.usure
  m.usure = 0.15
  const P0 = (i: number, q: number, y: number): V3 => [sin((i / N) * 2 * PI + PI / N) * q, y, cos((i / N) * 2 * PI + PI / N) * q]
  for (let i = 0; i < N - 1; i++) {
    const [u, v] = [(i / N) * 2 * PI * r, ((i + 1) / N) * 2 * PI * r]
    m.quad(P0(i, r, 0), P0(i + 1, r, 0), P0(i + 1, r, h), P0(i, r, h), MAT.ENDUIT, nuancer(t, 0.9 + (i % 3) * 0.06), u)
    m.quad(P0(i + 1, r - 0.12, 0), P0(i, r - 0.12, 0), P0(i, r - 0.12, h), P0(i + 1, r - 0.12, h), MAT.ENDUIT, nuancer(t, 0.6), v)
    if (i % 2 === 0) m.poutre(P0(i, r + 0.02, -0.1), P0(i, r + 0.02, h + 0.1), 0.05, MAT.BOIS, C.bois, 5)
    if (i % 3 === 1) m.sphere(P0(i, r + 0.06, 0)[0], 0.02, P0(i, r + 0.06, 0)[2], 0.16, MAT.ROCHE, C.pierre, 6, 0.12)
  }
  m.usure = usure
  for (const s of [-1, 1]) m.poutre([s * 0.36, -0.1, r + 0.03], [s * 0.34, h + 0.06, r + 0.03], 0.06, MAT.BOIS, C.boisSombre, 6)
  m.poutre([-0.52, h, r + 0.05], [0.52, h + 0.03, r + 0.05], 0.06, MAT.BOIS, C.boisSombre, 6)
  // la peau, relevée d'un côté
  m.quad([-0.33, 0.1, r + 0.05], [0.02, 0.22, r + 0.12], [0.28, h, r + 0.02], [-0.33, h, r + 0.02], MAT.TISSU, [128, 92, 62])
  const hc = r * 1.05
  for (let k = 0; k < 3; k++) {
    const q = (r + 0.45) * (1 - k * 0.3)
    const y = h - 0.08 + (hc + 0.08) * k * 0.3
    m.tour(0, y, 0, [[q, 0], [(r + 0.45) * (k === 2 ? 0.05 : 0.62 - k * 0.3), (hc + 0.18) * (k === 2 ? 0.4 : 0.36)]], 20, MAT.CHAUME, nuancer(P.chaume, 0.8 + k * 0.1))
    if (k) continue
    // l'égout, en mèches qui s'effilent sur deux rangs
    const nb = Math.round(q * 46)
    for (let i = 0; i < nb; i++) {
      const b = (i / nb) * 2 * PI
      const l = 0.1 + m.rnd() * 0.17
      const o = (i % 2) * 0.03
      const [c, s, e, f] = [cos(b), sin(b), 0.085, 0.022]
      m.quad([s * (q + 0.05 - o) - c * f, y - l, c * (q + 0.05 - o) + s * f], [s * (q + 0.05 - o) + c * f, y - l * 0.92, c * (q + 0.05 - o) - s * f], [s * (q - 0.1 - o) + c * e, y + 0.12, c * (q - 0.1 - o) - s * e], [s * (q - 0.1 - o) - c * e, y + 0.12, c * (q - 0.1 - o) + s * e], MAT.CHAUME, nuancer(P.chaume, 0.66 + m.rnd() * 0.3))
    }
  }
  for (let i = 0; i < 4; i++) m.poutre([cos(i * 1.57) * 0.1, h + hc - 0.16, sin(i * 1.57) * 0.1], [cos(i * 1.57 + 3) * 0.16, h + hc + 0.34, sin(i * 1.57 + 3) * 0.16], 0.028, MAT.BOIS, C.boisSombre, 4)
  m.tour(0, h + hc - 0.02, 0, [[0.12, 0], [0.13, 0.05], [0.12, 0.1]], 8, MAT.CHAUME, C.boisSombre)
  a.fumee(0, h + hc + 0.2, 0, 0.5)
}

/** les pans de bois d'une maison de bourg, posés sur ses murs `w` × `d` × `h` ; `vides` : baies de façade à épargner */
function colombage(a: Atelier, w: number, d: number, h: number, vides: number[]): void {
  const { m } = a
  for (let i = 0; i < 4; i++) {
    const [l, p] = i % 2 ? [d, w] : [w, d]
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      const z = p / 2
      const t = () => nuancer(C.boisSombre, 0.95 + m.rnd() * 0.35)
      m.boite(0, h - 0.13, z + 0.02, l + 0.1, 0.13, 0.08, MAT.BOIS, t(), true)
      if (i) m.boite(0, 0.45, z + 0.02, l + 0.06, 0.11, 0.08, MAT.BOIS, t(), true)
      for (const s of [-1, 1]) {
        m.boite(s * (l / 2 - 0.03), 0.3, z - 0.02, 0.13, h - 0.36, 0.13, MAT.BOIS, t())
        const x = s * (l / 2 - 0.1)
        if (i || vides.every((v) => Math.abs(v - x) > 0.75)) m.poutre([x, 0.5, z + 0.02], [x - s * 0.62, h - 0.16, z + 0.02], 0.045, MAT.BOIS, t(), 4)
      }
      if (i) m.boite(0, 0.5, z + 0.02, 0.11, h - 0.6, 0.08, MAT.BOIS, t())
    })
  }
}

/** une treille : quatre poteaux, des lattes, une vigne qui grimpe d'un coin et ses grappes */
export function treille(a: Atelier, w: number, d: number, h: number, y = 0, feuilles = true): void {
  const { m } = a
  for (const s of [-1, 1]) {
    for (const u of [-1, 1]) m.poutre([(s * w) / 2, y - 0.05, (u * d) / 2], [(s * w) / 2, y + h, (u * d) / 2], 0.05, MAT.BOIS, C.bois, 6, 0.042)
    m.poutre([(s * w) / 2, y + h, -d / 2 - 0.2], [(s * w) / 2, y + h, d / 2 + 0.25], 0.045, MAT.BOIS, C.boisSombre, 6)
  }
  const n = Math.round(d / 0.38)
  for (let i = 0; i <= n; i++) m.poutre([-w / 2 - 0.22, y + h + 0.06, -d / 2 + (i * d) / n], [w / 2 + 0.22, y + h + 0.06 + m.rnd() * 0.03, -d / 2 + (i * d) / n + (m.rnd() - 0.5) * 0.08], 0.024, MAT.BOIS, C.boisClair, 5)
  if (!feuilles) return
  const [x, z] = [-w / 2 + 0.12, d / 2 - 0.08]
  tronc(m, [[x, y - 0.1, z, 0.07], [x - 0.05, y + h * 0.4, z + 0.05, 0.05], [x + 0.04, y + h * 0.8, z - 0.03, 0.045], [x + 0.3, y + h + 0.1, z - 0.3, 0.035], [w * 0.2, y + h + 0.12, -d * 0.2, 0.02]], 6, 0.2, [112, 90, 68])
  const k = Math.round(w * d * 1.5)
  for (let i = 0; i < k; i++) {
    const [u, v] = [(m.rnd() - 0.5) * (w + 0.3), (m.rnd() - 0.5) * (d + 0.3)]
    houppier(m, [u, y + h + 0.14, v], [0.42, 0.13, 0.42], 18, 0.17, [122, 136, 66], { bouquets: 1, large: 1.05, long: 1.05, monte: 0.1, clair: 1.15 })
    if (i % 3 === 0) for (let j = 0; j < 6; j++) m.sphere(u + (m.rnd() - 0.5) * 0.08, y + h - 0.04 - j * 0.035, v + (m.rnd() - 0.5) * 0.08 * (1 - j / 7), 0.032, MAT.UNI, [86, 48, 74], 5)
  }
}

/** des marches pleines le long d'un mur, montant vers `sens` en z */
function volee(a: Atelier, x: number, z: number, sens: number, nb: number, larg: number): void {
  for (let i = 0; i < nb; i++) a.m.boite(x, 0, z + sens * (i + 0.5) * 0.21, larg, (i + 1) * 0.2, 0.215, MAT.PIERRE, nuancer(C.pierreClaire, 0.88 + (i % 3) * 0.05))
}
/** le toit plat : poutres qui dépassent, sol de terre, parapet interrompu du côté `trou` */
function terrasse(a: Atelier, w: number, d: number, y: number, z: number, t: Teinte, trou: 'droite' | 'aucun' = 'aucun', dos = true): void {
  const { m } = a
  for (let x = -w / 2 + 0.3; x < w / 2; x += 0.46) m.poutre([x, y - 0.13, z + d / 2 - 0.1], [x, y - 0.13, z + d / 2 + 0.2], 0.055, MAT.BOIS, C.boisSombre, 6)
  m.boite(0, y - 0.06, z, w + 0.06, 0.08, d + 0.06, MAT.ENDUIT, P.sable)
  m.boite(0, y, z + d / 2 - 0.05, w + 0.08, 0.36, 0.16, MAT.ENDUIT, t)
  m.boite(0, y + 0.36, z + d / 2 - 0.05, w + 0.12, 0.05, 0.21, MAT.UNI, C.toitSombre, true)
  if (dos) m.boite(0, y, z - d / 2 + 0.05, w + 0.08, 0.36, 0.16, MAT.ENDUIT, t)
  for (const s of [-1, 1]) {
    const l = s > 0 && trou === 'droite' ? d - 0.95 : d
    m.boite((s * w) / 2 - s * 0.04, y, z - (d - l) / 2, 0.16, 0.36, l, MAT.ENDUIT, t)
  }
}
/** un balcon de bois sur consoles : plancher, garde-corps, et poteaux jusqu'à l'avant-toit si `h` */
function galerie(a: Atelier, w: number, y: number, z: number, p: number, h = 0): void {
  const { m } = a
  for (let i = 0; i < Math.round(p / 0.17); i++) m.boite(0, y, z + 0.08 + i * 0.17, w, 0.06, 0.162, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.35), true)
  m.boite(0, y + 0.6, z + p, w, 0.07, 0.08, MAT.BOIS, C.boisSombre, true)
  m.boite(0, y + 0.16, z + p, w, 0.045, 0.05, MAT.BOIS, C.boisSombre, true)
  const nb = Math.round(w / 0.22)
  for (let k = 0; k <= nb; k++) m.boite(-w / 2 + (k * w) / nb, y + 0.05, z + p, 0.04, 0.56, 0.035, MAT.BOIS, C.bois)
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) m.boite(s * (w / 2 - 0.02), y + 0.05, z + (k + 0.6) * (p / 3), 0.035, 0.56, 0.04, MAT.BOIS, C.bois)
    m.boite(s * (w / 2 - 0.02), y + 0.6, z + p / 2, 0.06, 0.06, p, MAT.BOIS, C.boisSombre, true)
  }
  const np = h ? Math.max(2, Math.round(w / 1.3)) : 2
  for (let i = 0; i < np; i++) {
    const x = -w / 2 + 0.05 + (i * (w - 0.1)) / (np - 1)
    m.poutre([x, y - 0.62, z], [x, y - 0.02, z + p * 0.85], 0.05, MAT.BOIS, C.boisSombre, 5)
    m.poutre([x, y - 0.03, z - 0.05], [x, y - 0.03, z + p + 0.06], 0.05, MAT.BOIS, C.boisSombre, 5)
    if (h) m.poutre([x, y, z + p], [x, y + h, z + p], 0.05, MAT.BOIS, C.boisSombre, 6)
  }
}
/** un auvent au-dessus d'une porte : toile tendue ou petites tuiles sur consoles */
export function auvent(a: Atelier, x: number, y: number, z: number, w: number, t: Teinte | null): void {
  const { m } = a
  for (const s of [-1, 1]) {
    m.poutre([x + (s * w) / 2, y - 0.42, z], [x + (s * w) / 2, y - 0.1, z + 0.62], 0.028, MAT.BOIS, C.boisSombre, 5)
    m.poutre([x + (s * w) / 2, y + 0.12, z], [x + (s * w) / 2, y - 0.12, z + 0.72], 0.028, MAT.BOIS, C.boisSombre, 5)
  }
  if (!t) {
    m.quad([x - w / 2 - 0.1, y - 0.08, z + 0.75], [x + w / 2 + 0.1, y - 0.08, z + 0.75], [x + w / 2 + 0.1, y + 0.2, z], [x - w / 2 - 0.1, y + 0.2, z], MAT.TUILE, C.toit, -w / 2)
    m.boite(x, y - 0.14, z + 0.73, w + 0.2, 0.07, 0.05, MAT.BOIS, C.boisSombre, true)
    return
  }
  const en = (i: number, j: number): V3 => [x - w / 2 - 0.05 + (i / 4) * (w + 0.1), y + 0.14 - j * 0.09 - sin((i / 4) * PI) * 0.05 * (j / 3), z + 0.02 + j * 0.25]
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) m.quad(en(i, j + 1), en(i + 1, j + 1), en(i + 1, j), en(i, j), MAT.TISSU, i % 2 ? P.creme : t)
    const [p, q] = [en(i, 3), en(i + 1, 3)]
    m.quad([p[0], p[1] - 0.14, p[2]], [q[0], q[1] - 0.14, q[2]], q, p, MAT.TISSU, i % 2 ? P.creme : t)
  }
}

export type Genre = 'simple' | 'auvent' | 'terrasse' | 'retrait' | 'galerie' | 'tour' | 'bourg'
/** une maison de ville, façade à +Z ; chaque genre a sa silhouette */
export function logis(a: Atelier, genre: Genre, w: number, d: number, t: Teinte, bande: Teinte | null, volet: Teinte): void {
  const { m } = a
  const g = m.rnd() < 0.5 ? -1 : 1
  if (genre === 'bourg') {
    a.maison(w, d, 1.95, { t, toit: MAT.CHAUME, pente: d * 0.56, porte: -w * 0.12, fen: [w * 0.27], volet, haut: true, bande: null })
    m.boite(0, 0, 0, w + 0.2, 0.42, d + 0.2, MAT.MOELLON, C.pierre)
    colombage(a, w, d, 1.95, [-w * 0.12, w * 0.27])
    m.boite(-w * 0.12, 0.0, d / 2 + 0.1, 0.8, 0.46, 0.24, MAT.UNI, C.noir)
    a.porte(-w * 0.12, 0, d / 2 + 0.2, 0.76, 1.44, C.bois)
    a.fumee(w * 0.2, 2.1 + d * 0.56, 0, 0.6)
    return
  }
  const murs = (l: number, p: number, y: number, h: number, porte: number | null, fen: number[], haut = true, b: Teinte | null = bande) => a.murs(l, p, y, h, { mur: MAT.ENDUIT, t, bande: b, porte, fen, volet, haut })
  const socle = () => m.boite(0, 0, 0, w + 0.12, 0.22, d + 0.12, MAT.MOELLON, C.pierre)
  if (genre === 'simple' || genre === 'auvent') {
    socle()
    murs(w, d, 0, 2.35, -g * w * 0.16, [g * w * 0.28])
    a.toiture(0, 2.35, 0, w, d, d * 0.36, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.38)
    a.cheminee(g * w * 0.28, 2.35, -d * 0.2, d * 0.36 + 0.42)
    // l'œil-de-pignon
    for (const s of [-1, 1]) a.dans((s * w) / 2, 0, 0, (s * PI) / 2, () => m.poutre([0, 2.62, 0], [0, 2.62, 0.05], 0.12, MAT.UNI, C.noir, 8))
    if (genre === 'auvent') auvent(a, -g * w * 0.16, 2.02, d / 2, 1.3, meler(volet, P.sable, 0.2))
  } else if (genre === 'terrasse') {
    socle()
    murs(w, d, 0, 2.2, -w * 0.2, [w * 0.2], false)
    terrasse(a, w, d, 2.2, 0, t, 'droite')
    volee(a, w / 2 + 0.4, d / 2 - 0.55 - 2.31, 1, 11, 0.7)
    a.dans(-w * 0.12, 0, -d * 0.06, 0, () => treille(a, w * 0.62, d * 0.62, 1.55, 2.2))
    a.amphore(w * 0.36, -d * 0.36, 0.9, 2.2)
    m.boite(-w * 0.12, 2.2, -d * 0.2, w * 0.4, 0.28, 0.4, MAT.BOIS, C.bois)
  } else if (genre === 'retrait') {
    const p = d * 0.56
    const zu = -(d - p) / 2
    socle()
    murs(w, d, 0, 2.2, -w * 0.18, [w * 0.22], false)
    terrasse(a, w, d - p, 2.2, p / 2, t, 'droite', false)
    volee(a, w / 2 + 0.4, d / 2 - 0.55 - 2.31, 1, 11, 0.7)
    a.dans(0, 0, zu, 0, () => {
      murs(w, p, 2.2, 1.85, -w * 0.05, [w * 0.3, -w * 0.32], true, null)
      a.toiture(0, 4.05, 0, w, p, p * 0.4, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.36)
    })
    a.amphore(-w * 0.4, d / 2 - 0.35, 0.8, 2.2)
    auvent(a, -w * 0.18, 1.98, d / 2, 1.2, null)
  } else {
    // à étages : la galerie de bois, ou la maison-tour à trois niveaux
    const tour = genre === 'tour'
    socle()
    murs(w, d, 0, 2.15, -g * w * 0.18, [g * w * 0.24])
    m.boite(0, 2.15, 0, w + 0.1, 0.12, d + 0.1, MAT.BOIS, C.boisSombre, true)
    murs(w, d, 2.27, 1.85, 0, [-w * 0.33, w * 0.33], true, null)
    galerie(a, w * 0.96, 2.25, d / 2, 0.72, tour ? 0 : 1.86)
    if (tour) {
      m.boite(0, 4.12, 0, w + 0.24, 0.1, d + 0.24, MAT.BOIS, C.boisSombre, true)
      // le dernier étage, en encorbellement et à claire-voie
      a.murs(w + 0.16, d + 0.16, 4.22, 1.35, { mur: MAT.ENDUIT, t: nuancer(t, 0.9), bande: null, porte: null, fen: [-w * 0.3, 0, w * 0.3], volet: null, haut: true })
      a.toiture(0, 5.57, 0, w + 0.16, d + 0.16, d * 0.34, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.42)
    } else {
      // le toit descend en appentis jusqu'aux poteaux de la galerie
      a.toiture(0, 4.12, 0, w, d, d * 0.36, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.3)
      m.quad([-w / 2 - 0.2, 3.98, d / 2 + 0.95], [w / 2 + 0.2, 3.98, d / 2 + 0.95], [w / 2 + 0.2, 4.24, d / 2 + 0.05], [-w / 2 - 0.2, 4.24, d / 2 + 0.05], MAT.TUILE, C.toit, -w / 2)
      m.quad([w / 2 + 0.2, 3.94, d / 2 + 0.95], [-w / 2 - 0.2, 3.94, d / 2 + 0.95], [-w / 2 - 0.2, 4.2, d / 2 + 0.05], [w / 2 + 0.2, 4.2, d / 2 + 0.05], MAT.BOIS, C.boisSombre)
      a.cheminee(-g * w * 0.28, 4.12, -d * 0.2, d * 0.36 + 0.4)
    }
    // du linge et un pot sur le balcon
    m.panneau([[g * w * 0.1, 2.42, d / 2 + 0.77], [g * w * 0.1 + 0.55, 2.42, d / 2 + 0.77], [g * w * 0.1 + 0.55, 2.93, d / 2 + 0.77], [g * w * 0.1, 2.93, d / 2 + 0.77]], [[0, 0], [0.55, 0], [0.55, 0.5], [0, 0.5]], [0, 0, 1], MAT.TISSU, meler(volet, P.creme, 0.4), [60, 60, 0, 0])
    a.amphore(-g * w * 0.36, d / 2 + 0.4, 0.6, 2.31)
  }
}

/** le puits : margelle, potence, seau */
export function puits(a: Atelier, x: number, z: number, toit = false): void {
  const { m } = a
  a.dans(x, 0, z, 0, () => {
    m.tour(0, 0, 0, [[0.72, -0.05], [0.7, 0.55], [0.76, 0.56], [0.76, 0.68], [0.5, 0.68], [0.48, 0.1]], 16, MAT.MOELLON, C.pierreClaire)
    m.tour(0, 0.2, 0, [[0.49, 0], [0, 0.004]], 14, MAT.BRONZE, [34, 52, 56])
    for (const s of [-1, 1]) m.poutre([s * 0.64, 0, 0], [s * 0.58, 1.9, 0], 0.055, MAT.BOIS, C.bois, 6)
    m.poutre([-0.78, 1.72, 0], [0.78, 1.72, 0], 0.075, MAT.BOIS, C.boisSombre, 7)
    m.poutre([0.72, 1.72, 0], [0.72, 1.5, 0.12], 0.025, MAT.BOIS, C.bois, 5)
    for (let i = 0; i < 5; i++) m.tour(-0.12 + i * 0.045, 1.72, 0, [[0.09, -0.02], [0.09, 0.02]], 7, MAT.CHAUME, P.chaume)
    m.poutre([0, 1.66, 0.08], [0.02, 1.02, 0.08], 0.012, MAT.CHAUME, P.chaume, 4)
    m.tour(0.02, 0.76, 0.08, [[0.1, 0], [0.13, 0.22], [0.115, 0.22], [0.09, 0.04]], 9, MAT.BOIS, C.boisClair)
    if (toit) a.dans(0, 0, 0, PI / 2, () => a.toiture(0, 1.86, 0, 1.1, 1.5, 0.5, MAT.TUILE, C.toit, C.bois, MAT.BOIS, 0.16))
  })
}

// ── L'agora ──────────────────────────────────────────────────────────────────

/** un mât à bannière, planté dans un dé de pierre */
export function banniere(a: Atelier, x: number, z: number, h: number, t: Teinte): void {
  const { m } = a
  m.boite(x, 0, z, 0.42, 0.34, 0.42, MAT.PIERRE, C.pierreClaire)
  m.poutre([x, 0.3, z], [x, h, z], 0.045, MAT.BOIS, C.boisSombre, 7, 0.032)
  m.sphere(x, h + 0.05, z, 0.08, MAT.BRONZE, C.or, 8)
  m.poutre([x - 0.42, h - 0.18, z + 0.05], [x + 0.42, h - 0.18, z + 0.05], 0.022, MAT.BOIS, C.boisSombre, 5)
  for (let i = 0; i < 5; i++) {
    const [y0, y1] = [h - 0.2 - i * 0.32, h - 0.52 - i * 0.32]
    const q = i === 4 ? 0.1 : 0.36
    const e = i * 45
    m.panneau([[x - q, y1, z + 0.06], [x + q, y1, z + 0.06], [x + 0.36, y0, z + 0.06], [x - 0.36, y0, z + 0.06]], [[0, 0], [0.7, 0], [0.7, 0.3], [0, 0.3]], [0, 0, 1], MAT.TISSU, i === 1 ? C.or : t, [e + 45, e + 45, e, e])
  }
}
/** la chaîne de bronze d'un trépied votif */
export function trepied(a: Atelier, x: number, z: number, k = 1): void {
  const { m } = a
  m.boite(x, 0, z, 0.8 * k, 0.24 * k, 0.8 * k, MAT.PIERRE, C.pierreClaire)
  m.boite(x, 0.24 * k, z, 0.62 * k, 0.16 * k, 0.62 * k, MAT.MARBRE, P.marbre)
  for (let i = 0; i < 3; i++) {
    const [c, s] = [cos(i * 2.094) * 0.24 * k, sin(i * 2.094) * 0.24 * k]
    m.poutre([x + c * 1.1, 0.4 * k, z + s * 1.1], [x + c * 0.85, 1.35 * k, z + s * 0.85], 0.025 * k, MAT.BRONZE, C.bronze, 6)
    for (let j = 0; j < 7; j++) {
      const [p, q] = [j * 0.898, (j + 1) * 0.898]
      m.poutre([x + c * 0.9 + sin(p) * 0.09 * k * (s / 0.24 / k), (1.62 + cos(p) * 0.09) * k, z + s * 0.9 + sin(p) * 0.09 * k * (-c / 0.24 / k)], [x + c * 0.9 + sin(q) * 0.09 * k * (s / 0.24 / k), (1.62 + cos(q) * 0.09) * k, z + s * 0.9 + sin(q) * 0.09 * k * (-c / 0.24 / k)], 0.014 * k, MAT.BRONZE, C.or, 4)
    }
  }
  m.galbe(x, 1.1 * k, z, [[0.02 * k, 0], [0.2 * k, 0.08 * k], [0.29 * k, 0.26 * k], [0.27 * k, 0.4 * k], [0.31 * k, 0.43 * k], [0.24 * k, 0.4 * k]], 14, MAT.BRONZE, C.bronze, 1, 2)
}

export const agora: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    // le feu du hameau, ses troncs couchés, et la grande hutte où l'on tient conseil
    a.feuDeCamp(0, 0.8, 1.25)
    for (let i = 0; i < 6; i++) {
      const t = i * 1.05 + 0.4
      a.dans(cos(t) * 2.1, 0, 0.8 + sin(t) * 2.1, -t, () => {
        m.poutre([0, 0.2, -0.65], [0, 0.18, 0.6], 0.2, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.3), 9)
        m.poutre([0, 0.2, -0.655], [0, 0.2, -0.65], 0.15, MAT.UNI, C.boisClair, 9)
      })
    }
    a.dans(2.7, 0, -5.8, -0.2, () => hutte(a, 1.8, 1.65))
    // le mât aux bucranes, et la marmite sur sa potence
    m.poutre([-2.6, -0.2, -2.6], [-2.55, 2.9, -2.6], 0.09, MAT.BOIS, C.bois, 8, 0.07)
    for (const y of [1.5, 2.35]) {
      m.sphere(-2.56, y, -2.44, 0.12, MAT.UNI, C.creme, 8, 0.15)
      for (const s of [-1, 1]) m.poutre([-2.56 + s * 0.08, y + 0.1, -2.46], [-2.56 + s * 0.34, y + 0.32, -2.42], 0.035, MAT.UNI, P.sable, 6, 0.006)
    }
    for (const t of [P.rouge, P.creme, P.ocre]) {
      const x = -2.5 + m.rnd() * 0.1
      m.panneau([[x, 1.05 + m.rnd() * 0.3, -2.5], [x + 0.12, 1.02, -2.46], [x + 0.1, 2.05, -2.5], [x, 2.05, -2.5]], [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, t, [200, 200, 0, 0])
    }
    for (const s of [-1, 1]) m.poutre([s * 0.62, 0, 0.8 - s * 0.1], [s * 0.05, 1.45, 0.8], 0.04, MAT.BOIS, C.bois, 6)
    m.poutre([0, 1.4, 0.8], [0, 0.98, 0.8], 0.012, MAT.UNI, C.noir, 4)
    m.galbe(0, 0.62, 0.8, [[0.05, 0], [0.2, 0.08], [0.22, 0.22], [0.17, 0.32], [0.2, 0.35]], 10, MAT.BRONZE, C.boisSombre, 1, 2)
    a.etal(-5.4, 0.4, 1.1, P.rouge)
    a.etal(-7.3, -3.2, 0.7, P.bleu)
    // le séchoir : des peaux tendues entre des perches
    a.dans(-7.2, 0, 4.3, 0.9, () => {
      for (const s of [-1, 1]) for (const u of [-1, 1]) m.poutre([s * 0.9, 0, u * 0.35], [s * 0.86, 1.7, 0], 0.035, MAT.BOIS, C.bois, 5)
      m.poutre([-1.1, 1.62, 0], [1.1, 1.66, 0], 0.03, MAT.BOIS, C.boisClair, 5)
      for (const [x, t] of [[-0.5, [150, 112, 78]], [0.32, [188, 160, 122]]] as [number, Teinte][]) m.quad([x - 0.26, 0.55, 0.06], [x + 0.3, 0.6, 0.06], [x + 0.36, 1.62, 0], [x - 0.34, 1.6, 0], MAT.TISSU, t)
    })
  } else {
    // la stoa : son mur du fond s'ouvre sur la rue du temple
    a.dans(-3.2, 0, -3.1, 0, () => {
      if (n === 2) a.portique(6.6, 2.3, 2.3, 6, true, 2.4)
      else a.portique(8, 2.7, 2.7, 6, false, 2.5, n === 3)
      if (n >= 4) {
        // l'étage : une galerie légère, ses balustres et ses masques
        m.boite(0, 3, 0, 8.3, 0.1, 3, MAT.MARBRE, P.marbre, true)
        a.dans(0, 2.95, 0, 0, () => a.portique(7.7, 2.4, 2.15, 6))
        for (let i = 0; i < 5; i++) {
          const x = -3.6 + 0.72 + i * 1.44
          m.boite(x, 3.75, 1.02, 1.12, 0.08, 0.14, MAT.MARBRE, P.marbre, true)
          for (let k = 0; k < 5; k++) m.galbe(x - 0.42 + k * 0.21, 3.17, 1.02, [[0.05, 0], [0.03, 0.12], [0.055, 0.3], [0.03, 0.5], [0.05, 0.58]], 7, MAT.MARBRE, P.marbre, 1, 2)
        }
        for (const s of [-1, 1]) for (const u of [0.95, 2.35, 3.5]) m.poutre([s * u, 2.35, 1.35], [s * u, 2.35, 1.42], 0.19, MAT.BRONZE, C.or, 16, 0.14)
      }
    })
    if (n >= 3)
      // le bouleutérion, à l'écart de la rue de la forge
      a.dans(2.75, 0, -6.05, 0, () => {
        m.boite(0, 0, 0, 4.5, 0.26, 4.4, MAT.PIERRE, C.pierre)
        m.boite(0, 0.26, -0.1, 4.2, 0.26, 4, MAT.PIERRE, C.pierreClaire)
        const baie: Baie[] = [[0, 0.52, 1, 2.05]]
        a.mur(-1.8, 1.8, 0.52, 3.3, 0.62, baie, MAT.PIERRE, C.pierreClaire, [[1.35, P.rouge]], 0.2)
        for (const [x, l, r] of [[1.8, 2.5, PI / 2], [-1.8, 2.5, -PI / 2]] as const) a.dans(x, 0, -0.63, r, () => a.mur(-l / 2, l / 2, 0.52, 3.3, 0, [[0, 2.1, 0.5, 0.7]], MAT.PIERRE, C.pierreClaire, [[1.35, P.rouge]], 0.2))
        a.dans(0, 0, -1.88, PI, () => a.mur(-1.8, 1.8, 0.52, 3.3, 0, [], MAT.PIERRE, C.pierreClaire))
        a.porte(0, 0.52, 0.62, 1, 2.05, C.bronze, true)
        for (const s of [-1, 1]) a.dans(s * 1.8, 0, -0.63, (s * PI) / 2, () => a.fenetre(0, 2.1, 0, 0.5, 0.7, null, true))
        for (const x of [-1.75, -0.72, 0.72, 1.75]) a.colonne(x, 1.5, 0.52, 2.78, 0.19)
        fronton(a, 0, 3.3, -0.12, 4, 3.7, 1.05, n >= 4)
        for (const s of [-1, 1]) m.boite(s * 1.25, 0.52, 0.95, 0.7, 0.36, 0.34, MAT.PIERRE, C.pierreClaire)
      })
    a.etal(-5.4, 2.4, 0.35, P.rouge)
    a.etal(-3.1, 3.1, 0.05, P.bleu)
    if (n >= 3) {
      a.etal(-7.5, 4.1, 0.75, P.ocre)
      a.etal(-7.9, 0.9, 1.35, P.vert)
    } else {
      // le bourg s'organise : une pierre pour les annonces, une barre d'attache, un étal en charrette
      m.boite(-0.4, 0, -0.7, 1.2, 0.42, 0.9, MAT.MOELLON, C.pierre)
      m.boite(-0.4, 0.42, -0.7, 1.3, 0.1, 1, MAT.PIERRE, C.pierreClaire)
      for (const s of [-1, 1]) m.poutre([-7.4, 0, 0.4 + s * 0.8], [-7.4, 0.95, 0.4 + s * 0.8], 0.06, MAT.BOIS, C.bois, 6)
      m.poutre([-7.4, 0.86, -0.6], [-7.4, 0.86, 1.4], 0.05, MAT.BOIS, C.boisClair, 6)
      a.dans(2.6, 0, -6.4, -0.1, () => logis(a, 'bourg', 3, 2.5, P.creme, null, P.rouge))
    }
    if (n >= 4) {
      // trois degrés, une couronne de mosaïque, le bassin et la déesse
      m.tour(0, -0.02, 1.6, [[2.35, 0], [2.35, 0.1], [2.1, 0.1], [2.1, 0.2], [1.75, 0.2]], 36, MAT.PIERRE, C.pierreClaire)
      for (let i = 0; i < 48; i++) {
        const b = (i / 48) * 2 * PI
        m.dans(sin(b) * 1.93, 0.196, 1.6 + cos(b) * 1.93, b, () => m.boite(0, 0, 0, 0.15, 0.01, 0.2, MAT.UNI, [P.bleu, P.creme, P.rouge, P.creme][i % 4]))
      }
      m.tour(0, 0.18, 1.6, [[1.72, 0], [1.72, 0.1], [1.62, 0.16], [1.64, 0.4], [1.76, 0.44], [1.76, 0.52], [1.45, 0.52], [1.42, 0.2], [0, 0.18]], 36, MAT.MARBRE, P.marbre)
      m.tour(0, 0.56, 1.6, [[1.44, 0], [0, 0.005]], 28, MAT.BRONZE, [58, 92, 104])
      for (let i = 0; i < 6; i++) {
        // des mufles de lion crachent l'eau dans la vasque
        const b = i * 1.047 + 0.52
        m.dans(sin(b) * 0.62, 0.95, 1.6 + cos(b) * 0.62, b, () => {
          m.sphere(0, 0, 0.08, 0.085, MAT.BRONZE, C.bronze, 8)
          for (let k = 0; k < 4; k++) m.poutre([0, -0.02 - k * k * 0.027, 0.15 + k * 0.1], [0, -0.02 - (k + 1) ** 2 * 0.027, 0.25 + k * 0.1], 0.012, MAT.BRONZE, [176, 204, 210], 4)
        })
      }
      m.boite(0, 0.3, 1.6, 1.3, 0.5, 1.3, MAT.MARBRE, P.marbre)
      a.statue(0, 1.6, 0.8, 3.1)
      for (const s of [-1, 1]) a.brasero(s * 2.95, 0.9, 0, 1.1)
      banniere(a, -7.9, -1.6, 4.4, P.bleu)
      banniere(a, 0.5, -3.3, 4.4, P.rouge)
      trepied(a, -8.2, 2.4, 0.95)
      // les orangers de la place, en jarres
      for (const [x, z] of [[-5.3, -0.9], [-1.1, -0.9]]) {
        m.galbe(x, 0, z, [[0.16, 0], [0.3, 0.2], [0.3, 0.42], [0.25, 0.5], [0.3, 0.55], [0.22, 0.5]], 12, MAT.UNI, C.argile, 1, 2)
        m.poutre([x, 0.4, z], [x, 1.05, z], 0.035, MAT.BOIS, C.boisSombre, 6)
        houppier(m, [x, 1.4, z], [0.42, 0.42, 0.42], 90, 0.13, [96, 122, 60], { bouquets: 6 })
        for (let i = 0; i < 8; i++) m.sphere(x + cos(i * 2.4) * 0.36, 1.22 + (i % 4) * 0.12, z + sin(i * 2.4) * 0.36, 0.045, MAT.UNI, [214, 128, 48], 6)
      }
    } else {
      puits(a, 0, 1.8, n === 3)
      a.brasero(2.1, 0.6)
    }
    // la stèle des lois
    a.dans(1.35, 0, -2.95, 0.3, () => stele(a, n >= 3))
  }
  for (let i = 0; i < 4 + n * 2; i++) a.amphore(-8.1 + m.rnd() * 0.9, -2.9 + m.rnd() * 1, 0.8 + m.rnd() * 0.5)
}

/** une dalle dressée, gravée de lignes, à fronton si la cité a ses tailleurs */
export function stele(a: Atelier, belle: boolean): void {
  const { m } = a
  if (!belle) {
    bloc(m, 0, 0, 0, 0.34, 0.22, [150, 140, 120])
    m.boite(0, 0, 0, 0.55, 1.15, 0.18, MAT.ROCHE, C.pierre)
  } else {
    m.boite(0, 0, 0, 0.9, 0.2, 0.5, MAT.PIERRE, C.pierre)
    m.boite(0, 0.2, 0, 0.62, 1.2, 0.17, MAT.MARBRE, P.marbre)
    m.boite(0, 1.4, 0, 0.72, 0.07, 0.23, MAT.MARBRE, P.marbre, true)
    m.poutre([0, 1.44, -0.1], [0, 1.44, 0.1], 0.34, MAT.MARBRE, P.marbre, 3)
  }
  for (let i = 0; i < 7; i++) m.boite(-0.02 + (i % 3) * 0.02, 1.02 - i * 0.1, 0.092, 0.42 - (i % 4) * 0.05, 0.02, 0.012, MAT.UNI, belle ? P.rouge : C.boisSombre)
}

// ── Le temple ────────────────────────────────────────────────────────────────

export const temple: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    // un vieil olivier où l'on noue des rubans, un cercle de pierres dressées, un autel brut
    m.dans(0, 0.12, -1.5, 0.6, () => dresser(m, 'olivier', 'ete'), 1.6)
    for (let i = 0; i < 14; i++) {
      const b = i * 0.449
      bloc(m, sin(b) * 1.15, 0.05, -1.5 + cos(b) * 1.15, 0.24, 0.17, [172, 160, 136])
    }
    for (let i = 0; i < 9; i++) {
      const b = i * 0.7 + 0.35
      if (Math.abs(b - 2 * PI) < 0.45 || b < 0.45) continue
      m.dans(sin(b) * 4.3, 0, -0.4 + cos(b) * 3.8, b, () => {
        const h = 0.9 + m.rnd() * 0.8
        m.boite(0, -0.1, 0, 0.5 + m.rnd() * 0.2, h, 0.28, MAT.ROCHE, nuancer(C.pierreClaire, 0.9))
        bloc(m, 0, h - 0.08, 0, 0.3, 0.16, [180, 170, 146])
      })
    }
    for (let i = 0; i < 13; i++) bloc(m, -0.75 + (i % 5) * 0.36, 0.12 + Math.floor(i / 5) * 0.26, 1.65 + ((i * 7) % 3) * 0.2, 0.27, 0.19, [168, 156, 132])
    m.boite(0, 0.72, 1.85, 1.9, 0.16, 0.95, MAT.ROCHE, C.pierreClaire, true)
    a.flamme(0, 0.88, 1.85, 0.8, 2)
    a.fumee(0, 1.9, 1.85, 0.8)
    // l'idole de bois sous son abri de chaume
    a.dans(-2.6, 0, 1, 0.55, () => {
      m.boite(0, 0, 0, 0.9, 0.35, 0.8, MAT.MOELLON, C.pierre)
      m.galbe(0, 0.35, 0, [[0.2, 0], [0.17, 0.5], [0.13, 0.62], [0.2, 0.9], [0.1, 1.05], [0.12, 1.2], [0.1, 1.35], [0, 1.42]], 9, MAT.BOIS, C.boisClair, 0.7, 2)
      for (const s of [-1, 1]) {
        m.poutre([s * 0.17, 1.2, 0], [s * 0.1, 0.92, 0.15], 0.04, MAT.BOIS, C.boisClair, 6)
        m.sphere(s * 0.04, 1.6, 0.085, 0.016, MAT.UNI, C.noir, 5)
        for (const z of [-0.4, 0.45]) m.poutre([s * 0.55, 0, z], [s * 0.52, 2, z], 0.05, MAT.BOIS, C.bois, 6)
      }
      a.dans(0, 0, 0, PI / 2, () => a.toiture(0, 2, 0, 1.1, 1.2, 0.6, MAT.CHAUME, P.chaume, C.boisClair, MAT.BOIS, 0.25))
    })
    for (let i = 0; i < 12; i++) {
      const b = i * 0.9
      const [x, z, y] = [sin(b) * (0.9 + (i % 3) * 0.35), -1.5 + cos(b) * (0.9 + (i % 3) * 0.35), 2.35 + (i % 4) * 0.18]
      m.panneau([[x, y - 0.75, z], [x + 0.07, y - 0.72, z], [x + 0.07, y, z], [x, y, z]], [[0, 0], [0.1, 0], [0.1, 0.7], [0, 0.7]], [0, 0, 1], MAT.TISSU, [P.rouge, P.creme, P.ocre, P.bleu][i % 4], [230, 230, 0, 0])
    }
    for (let i = 0; i < 6; i++) a.amphore(1.5 + (i % 3) * 0.42, 1.3 + Math.floor(i / 3) * 0.45, 0.6 + m.rnd() * 0.3)
    a.panier(-1.35, 2.2, 1, [186, 140, 62])
    a.panier(1.3, 2.4, 0.9, [146, 52, 40])
  } else {
    const L = [0, 0, 7, 9.4, 11.2][n]
    const W = [0, 0, 5, 6.4, 7.4][n]
    const H = [0, 0, 2.7, 3.7, 4.6][n]
    // la façade à fronton s'ouvre au sud, le long côté file vers le nord
    const y0 = 0.32 * 3
    const mat = n === 2 ? MAT.MOELLON : n === 3 ? MAT.PIERRE : MAT.MARBRE
    for (let i = 0; i < 3; i++) m.boite(0, i * 0.32, 0, W + 2.2 - i * 0.6, 0.32, L + 2.2 - i * 0.6, mat, nuancer(n === 4 ? P.marbre : C.pierreClaire, 0.9 + i * 0.05))
    m.boite(0, 0, L / 2 + 1.35, 2.4, 0.64, 0.9, MAT.PIERRE, C.pierreClaire)
    m.boite(0, 0, L / 2 + 1.8, 2.4, 0.32, 0.9, MAT.PIERRE, C.pierreClaire)
    // le sol du parvis, en dalles alternées
    if (n >= 3)
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) m.boite(s * (W / 2 + 0.18), y0, -L / 2 + ((i + 0.5) * L) / 9, 0.5, 0.012, L / 9 - 0.06, MAT.PIERRE, i % 2 ? P.sable : C.pierreClaire)
    // la cella est creuse : on y entre voir la statue
    const cw = [0, 0, 4.2, 3.4, 4.2][n]
    const cl = [0, 0, 4.9, 6.4, 7.7][n]
    const cz = n === 4 ? 0 : -(L - cl) / 2 + (n === 3 ? 0.55 : 0.15)
    const [pw, ph] = [n === 2 ? 1.1 : 1.5, H * 0.74]
    const t = n === 2 ? P.creme : n === 3 ? C.pierreClaire : P.marbre
    const mt = n === 2 ? MAT.ENDUIT : MAT.PIERRE
    const ep = 0.24
    const bas: [number, Teinte][] = n === 2 ? [[y0 + 0.8, P.rouge], [y0 + 0.88, P.bleu]] : [[y0 + 0.7, nuancer(t, 0.86)]]
    a.dans(0, 0, cz, 0, () => {
      for (let i = 0; i < 4; i++) {
        const [l, p] = i % 2 ? [cl, cw] : [cw, cl]
        const baie: Baie[] = i ? [] : [[0, y0, pw, ph]]
        a.dans(0, 0, 0, (i * PI) / 2, () => a.mur(-l / 2, l / 2, y0, y0 + H, p / 2, baie, mt, t, bas, ep))
        // l'envers du même mur, peint de rouge et de bleu
        a.dans(0, 0, 0, (i * PI) / 2 + PI, () => a.mur(-l / 2 + ep, l / 2 - ep, y0, y0 + H, -p / 2 + ep, baie, MAT.ENDUIT, P.ocre, [[y0 + 1, P.rouge], [y0 + 1.1, P.creme], [y0 + 1.2, P.bleu]], 0.01))
      }
      m.boite(0, y0 + H - 0.12, 0, cw - 0.05, 0.1, cl - 0.05, MAT.BOIS, C.boisSombre, true)
      m.boite(0, y0, 0, cw - 0.4, 0.015, cl - 0.4, MAT.PIERRE, P.sable)
      // les vantaux de bronze restent ouverts sur la pénombre
      for (const s of [-1, 1]) {
        a.dans((s * pw) / 2, y0, cl / 2 - ep, s * 1.85, () => {
          const x = (-s * pw) / 4
          m.boite(x, 0, 0, pw / 2, ph, 0.07, n === 2 ? MAT.BOIS : MAT.BRONZE, n === 2 ? C.bois : [128, 88, 46])
          for (let i = 0; i < 4; i++) for (const e of [-1, 1]) m.boite(x, 0.14 + i * ph * 0.24, e * 0.04, pw * 0.36, ph * 0.19, 0.02, n === 2 ? MAT.BOIS : MAT.BRONZE, n === 2 ? C.boisClair : C.bronze, true)
        })
        m.boite(s * (pw / 2 + 0.1), y0, cl / 2 + 0.03, 0.2, ph, 0.12, n === 2 ? MAT.BOIS : MAT.MARBRE, n === 2 ? P.rouge : P.marbre)
      }
      m.boite(0, y0 + ph, cl / 2 + 0.05, pw + 0.62, 0.24, 0.2, n === 2 ? MAT.BOIS : MAT.MARBRE, n === 2 ? P.rouge : P.marbre, true)
      a.statue(0, -cl / 2 + 1.05, y0, n === 2 ? 1.7 : H * 0.62, n >= 3)
      for (const s of [-1, 1]) a.brasero(s * (cw / 2 - 0.62), -cl / 2 + 2, y0, 0.8)
      if (n === 2) for (const s of [-1, 1]) a.dans((s * cw) / 2, 0, 0, (s * PI) / 2, () => { for (const x of [-1.6, 0, 1.6]) m.boite(x, y0, 0.05, 0.16, H, 0.14, MAT.BOIS, C.boisSombre) })
    })
    if (n === 2) {
      // un porche de bois peint, le premier toit de tuiles du bourg
      for (const x of [-1.9, -0.75, 0.75, 1.9]) a.colonne(x, L / 2 - 0.3, y0, H, 0.15, MAT.BOIS, P.rouge)
      m.boite(0, y0 + H, 0, W, 0.22, L, MAT.BOIS, C.boisSombre, true)
      for (let i = 0; i < 9; i++) m.poutre([-W / 2 + 0.25 + (i * (W - 0.5)) / 8, y0 + H + 0.11, L / 2 - 0.05], [-W / 2 + 0.25 + (i * (W - 0.5)) / 8, y0 + H + 0.11, L / 2 + 0.1], 0.075, MAT.UNI, i % 2 ? P.bleu : P.ocre, 10)
      a.dans(0, y0 + H + 0.22, 0, PI / 2, () => a.toiture(0, 0, 0, L, W, 1.45, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT, 0.42, true))
      m.poutre([0, y0 + H + 0.75, L / 2], [0, y0 + H + 0.75, L / 2 + 0.06], 0.34, MAT.BRONZE, C.bronze, 20, 0.28)
      for (let i = 0; i < 12; i++) m.poutre([cos(i * 0.5236) * 0.36, y0 + H + 0.75 + sin(i * 0.5236) * 0.36, L / 2 + 0.03], [cos(i * 0.5236) * 0.56, y0 + H + 0.75 + sin(i * 0.5236) * 0.56, L / 2 + 0.03], 0.03, MAT.BRONZE, C.or, 4, 0.006)
    } else {
      const r = H * 0.072
      const [xc, zc] = [W / 2 - (n === 4 ? 0.05 : 0.2), L / 2 - (n === 4 ? 0.05 : 0.2)]
      const nf = n === 4 ? 6 : 4
      for (let i = 0; i < nf; i++) {
        const x = -xc + (2 * xc * i) / (nf - 1)
        a.colonne(x, zc, y0, H, r)
        if (n === 4) a.colonne(x, -zc, y0, H, r)
      }
      // le péristyle, ou des piliers engagés tant que la cité n'est pas si riche
      if (n === 4) for (let i = 1; i < 8; i++) for (const s of [-1, 1]) a.colonne(s * xc, -zc + (2 * zc * i) / 8, y0, H, r)
      else {
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) m.boite(s * xc, y0, -zc + i * 1.55, 0.44, H, 0.44, MAT.PIERRE, C.pierreClaire)
        for (const s of [-1, 1]) a.colonne(s * xc, zc - 1.5, y0, H, r)
      }
      fronton(a, 0, y0 + H, 0, 2 * (xc + r), 2 * (zc + r), W * (n === 4 ? 0.23 : 0.19), true)
    }
    // l'autel du sacrifice
    const za = L / 2 + 4
    m.boite(0, 0, za, 2.3, 0.16, 1.4, MAT.PIERRE, C.pierre)
    m.boite(0, 0.16, za, 1.9, 0.74, 1, n === 2 ? MAT.MOELLON : MAT.MARBRE, n === 2 ? C.pierreClaire : P.marbre)
    m.boite(0, 0.9, za, 2.15, 0.16, 1.22, n === 2 ? MAT.PIERRE : MAT.MARBRE, n === 2 ? C.pierreClaire : P.marbre, true)
    if (n >= 3)
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) m.poutre([s * 0.95 + cos(i * 0.9) * (0.13 - i * 0.012), 1.16 + sin(i * 0.9) * (0.13 - i * 0.012), za - 0.6], [s * 0.95 + cos(i * 0.9) * (0.13 - i * 0.012), 1.16 + sin(i * 0.9) * (0.13 - i * 0.012), za + 0.6], 0.03, MAT.MARBRE, P.marbre, 5)
        // trois festons de laurier noués à des rubans
        for (let j = 0; j < 3; j++) {
          const p = (u: number): V3 => [-0.72 + (j + u) * 0.48, 0.7 - 0.6 * u * (1 - u), za + s * 0.525]
          for (let i = 0; i < 9; i++) {
            const [a0, b0] = [p(i / 9), p((i + 1.6) / 9)]
            for (const k of [-1, 1]) m.poutre(a0, [b0[0], b0[1] + k * 0.035, b0[2] + s * 0.012], 0.02, MAT.UNI, nuancer(P.feuille, 0.62 + m.rnd() * 0.4), 4, 0.005)
          }
          if (j) m.poutre(p(0), [p(0)[0], 0.5, za + s * 0.53], 0.016, MAT.TISSU, P.rouge, 4, 0.028)
        }
      }
    a.flamme(0, 1.08, za, 0.95, 2.2)
    a.fumee(0, 2, za, 0.8)
    for (const s of [-1, 1]) a.brasero(s * (W / 2 + 0.6), L / 2 + 2.6, 0, 1.25)
    // l'olivier du premier autel est resté : on a bâti à côté de lui
    a.dans(-W / 2 - 2.5, 0, -1.2, 0, () => {
      m.dans(0, 0, 0, 1, () => dresser(m, 'olivier', 'ete'), 1.15)
      for (let i = 0; i < 11; i++) bloc(m, sin(i * 0.571) * 0.85, 0.04, cos(i * 0.571) * 0.85, 0.2, 0.15, [172, 160, 136])
    })
    if (n >= 3) {
      trepied(a, -W / 2 - 1.7, L / 2 + 3.2, 1.1)
      trepied(a, W / 2 + 1.7, L / 2 + 1.1, 1)
      a.dans(-2.6, 0, L / 2 + 3.6, 0.2, () => stele(a, true))
    } else {
      m.tour(2.3, 0, L / 2 + 3.4, [[0.22, 0], [0.14, 0.12], [0.12, 0.7], [0.4, 0.8], [0.44, 0.92], [0.36, 0.9], [0, 0.82]], 14, MAT.PIERRE, C.pierreClaire)
      for (let i = 0; i < 5; i++) a.amphore(-2.5 + i * 0.36, L / 2 + 3.7 + (i % 2) * 0.3, 0.6 + m.rnd() * 0.3)
    }
    if (n >= 4) {
      a.statue(-W / 2 - 1.5, L / 2 + 1, 0, 3.4, true)
      a.statue(W / 2 + 1.5, L / 2 + 2.6, 0, 3.4, true)
      for (const s of [-1, 1]) {
        a.brasero(s * 1.5, L / 2 + 4.6, 0, 1.1)
        banniere(a, s * (W / 2 + 1.2), L / 2 + 4.4, 4.2, s > 0 ? P.bleu : P.rouge)
      }
    }
  }
  const zf = n === 1 ? 3.4 : [0, 0, 7, 9.4, 11.2][n] / 2 + 5.4
  a.poste(-1, zf, PI, 0.35)
  a.poste(1.1, zf + 0.2, PI + 0.3, 0.35)
}

// ── Les maisons ──────────────────────────────────────────────────────────────

/** une corde à linge entre deux points du mur */
export function linge(a: Atelier, p: V3, q: V3, nb: number): void {
  const { m } = a
  const en = (u: number): V3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - sin(u * PI) * 0.22, p[2] + (q[2] - p[2]) * u]
  for (let i = 0; i < 8; i++) m.poutre(en(i / 8), en((i + 1) / 8), 0.01, MAT.UNI, C.creme, 3)
  const l = Math.hypot(q[0] - p[0], q[2] - p[2])
  for (let i = 0; i < nb; i++) {
    const u0 = (i + 0.7) / (nb + 1)
    const w = (0.34 + m.rnd() * 0.24) / l
    const h = 0.5 + m.rnd() * 0.4
    const t = [P.creme, P.rouge, P.creme, P.bleu, P.ocre, P.sable][Math.floor(m.rnd() * 6)]
    const N = 3
    for (let k = 0; k < N; k++) {
      const [b, c] = [en(u0 + (w * k) / N), en(u0 + (w * (k + 1)) / N)]
      m.panneau([[b[0], b[1] - h, b[2]], [c[0], c[1] - h, c[2]], c, b], [[k * 0.15, 0], [(k + 1) * 0.15, 0], [(k + 1) * 0.15, h], [k * 0.15, h]], [(k - 1) * 0.35, 0, 0.93], MAT.TISSU, nuancer(t, 1 - Math.abs(k - 1) * 0.08), [190, 190, 0, 0])
    }
  }
}
/** un feu de cuisine : marmite, trépied, bois sec */
const foyer = (a: Atelier, x: number, z: number) => {
  a.feuDeCamp(x, z, 0.8)
  for (let i = 0; i < 3; i++) a.m.poutre([x + cos(i * 2.1) * 0.55, 0, z + sin(i * 2.1) * 0.55], [x, 1.2, z], 0.03, MAT.BOIS, C.bois, 5)
  a.m.galbe(x, 0.5, z, [[0.04, 0], [0.16, 0.07], [0.18, 0.18], [0.14, 0.26], [0.17, 0.29]], 9, MAT.BRONZE, C.boisSombre, 1, 2)
}

export const maisons: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    a.dans(-3.6, 0, -2.2, 0.75, () => hutte(a, 1.5))
    a.dans(0.5, 0, -4, 0.05, () => hutte(a, 1.75, 1.6, P.ocre))
    a.dans(-3.2, 0, 2.9, 2.2, () => hutte(a, 1.3, 1.5))
    a.tente(4, 2.9, -2.2, 1.6, 1.9, [150, 116, 82])
    foyer(a, -0.7, 0.9)
    a.cloture([[-5.4, 1], [-5.9, -0.8]])
    a.cloture([[-0.6, 4.6], [1.4, 5.2], [3.1, 4.9]])
    // le métier à tisser, la meule, le bois
    a.dans(-0.9, 0, -1.9, 0.4, () => {
      for (const s of [-1, 1]) m.poutre([s * 0.55, 0, 0.1], [s * 0.5, 1.5, -0.12], 0.04, MAT.BOIS, C.bois, 5)
      m.poutre([-0.66, 1.46, -0.1], [0.66, 1.46, -0.1], 0.04, MAT.BOIS, C.boisClair, 5)
      m.quad([-0.42, 0.7, 0], [0.42, 0.7, 0], [0.42, 1.44, -0.08], [-0.42, 1.44, -0.08], MAT.TISSU, P.rouge)
      for (let i = 0; i < 9; i++) {
        m.poutre([-0.42 + i * 0.105, 0.24, 0.05], [-0.42 + i * 0.105, 0.7, 0], 0.006, MAT.UNI, C.creme, 3)
        m.sphere(-0.42 + i * 0.105, 0.22, 0.05, 0.035, MAT.UNI, C.argile, 5)
      }
    })
    bloc(m, 1.4, 0.08, 1.9, 0.36, 0.22, [160, 150, 130])
    a.dans(-5.2, 0, -3.3, 0.7, () => a.grumes(0, 0, 3, 1))
    a.panier(0.3, -1.6, 1.1, [186, 140, 62])
    a.panier(-1.7, 1.9, 0.9, [104, 116, 56])
  } else if (n === 2) {
    const M: [number, number, number, number, number, Teinte][] = [[-3.9, -2.7, 0.55, 3.2, 2.6, P.creme], [0.3, -4.9, 0.05, 3.7, 2.7, P.sable], [4.8, 2.6, -PI / 2, 3, 2.4, P.creme], [-3.3, 3.4, 2.5, 3.1, 2.5, P.ocre]]
    M.forEach(([x, z, r, w, d, t], i) => a.dans(x, 0, z, r, () => logis(a, 'bourg', w, d, t, null, [P.rouge, P.bleu, P.vert, P.rouge][i])))
    // une hutte d'autrefois sert de grange
    a.dans(0.9, 0, 4.9, 2.9, () => hutte(a, 1.15, 1.5))
    foyer(a, -0.9, 0.7)
    puits(a, -2.3, 0.9)
    a.dans(2.9, 0, 5, 0.5, () => a.grumes(0, 0, 3, 1.1))
    linge(a, [-1.4, 1.7, -3.2], [1.9, 1.75, -2.6], 4)
    a.cloture([[-5.6, 0.6], [-5.9, 2.4]])
  } else {
    const M: [Genre, number, number, number, number, number, Teinte, Teinte | null, Teinte][] =
      n === 3
        ? [
            ['simple', -4.6, -3.1, 0.5, 3, 2.6, P.creme, P.bleu, P.bleu],
            ['retrait', -0.4, -5, 0.04, 3.1, 2.8, P.rose, P.rouge, P.vert],
            ['auvent', 3.9, -5, -0.06, 2.9, 2.5, P.sable, P.rouge, P.bleu],
            ['terrasse', -4.5, 2.1, 1.35, 2.9, 2.6, P.ocre, null, P.vert],
            ['auvent', 5.2, 2.7, -PI / 2, 2.9, 2.5, P.creme, P.bleu, P.rouge],
          ]
        : [
            ['tour', -4.6, -3.1, 0.5, 3, 2.7, P.creme, P.bleu, P.bleu],
            ['galerie', -0.4, -5, 0.04, 3.4, 2.7, P.rose, P.rouge, P.vert],
            ['retrait', 3.7, -5.1, -0.06, 2.8, 2.7, P.sable, P.rouge, P.bleu],
            ['retrait', -4.5, 2.1, 1.35, 3, 2.8, P.ocre, P.terre, P.vert],
            ['galerie', 5.3, 2.7, -PI / 2, 3.1, 2.5, P.creme, P.bleu, P.rouge],
            ['auvent', 0.5, 5.2, PI, 3.2, 2.5, P.rose, P.rouge, P.bleu],
          ]
    for (const [g, x, z, r, w, d, t, b, v] of M) a.dans(x, 0, z, r, () => logis(a, g, w, d, t, b, v))
    linge(a, [-3.1, 2.15, -1.5], [-0.5, 2.2, -3.4], 4)
    puits(a, -2.2, 1.6, n >= 4)
    if (n === 3) {
      // le vieux mur de moellon d'une maison du bourg, resté debout au fond de la cour
      m.boite(0.6, 0, 5.3, 2.6, 0.7, 0.4, MAT.MOELLON, C.pierre)
      m.boite(-0.2, 0.7, 5.3, 1, 0.5, 0.38, MAT.MOELLON, C.pierre)
      a.dans(0.7, 0, 4.3, 0, () => treille(a, 2.4, 1.5, 1.75))
    } else {
      // la cour pavée de galets : une rosace noire et blanche
      m.dans(1.2, 0, 1.2, 0, () => {
        m.tour(0, 0, 0, [[1.74, -0.05], [1.72, 0.035], [0, 0.035]], 36, MAT.PIERRE, C.pierreClaire)
        for (let j = 0; j < 6; j++) for (let i = 0; i < 32; i++) {
          const [q0, q1] = [0.18 + j * 0.245, 0.41 + j * 0.245]
          const p = (u: number, q: number): V3 => [sin(((i + u) * PI) / 16) * q, 0.04, cos(((i + u) * PI) / 16) * q]
          // des rayons qui tournent, cernés d'un filet sombre
          const noir = j === 5 || ((i + j) >> 1) % 2 === 1
          m.quad(p(0.05, q1), p(0.95, q1), p(0.95, q0), p(0.05, q0), MAT.UNI, nuancer(noir ? [112, 100, 86] : P.creme, 0.88 + m.rnd() * 0.2))
        }
      })
      a.dans(1.8, 0, 3.2, 0, () => treille(a, 2.2, 1.1, 1.75))
      a.brasero(-1.1, 2.9)
      a.statue(-1.9, -1.9, 0, 1.5)
    }
    // un banc de pierre, des pots de basilic aux seuils
    m.boite(2.9, 0.36, 1.35, 0.45, 0.08, 1.3, MAT.PIERRE, C.pierreClaire, true)
    for (const s of [-1, 1]) m.boite(2.9, 0, 1.35 + s * 0.45, 0.36, 0.36, 0.16, MAT.PIERRE, C.pierre)
    for (const [x, z] of [[-1.6, -3.2], [1.3, -3.3], [2.7, 0.3], [-2.6, 3]]) {
      m.galbe(x, 0, z, [[0.1, 0], [0.17, 0.16], [0.15, 0.28], [0.19, 0.31], [0.14, 0.28]], 10, MAT.UNI, C.argile, 1, 2)
      houppier(m, [x, 0.42, z], [0.2, 0.17, 0.2], 26, 0.1, [104, 130, 62], { bouquets: 2, monte: 0.4 })
    }
  }
  for (let i = 0; i < 3 + n * 2; i++) a.amphore(-3.4 + m.rnd() * 1.4, -1.2 + m.rnd() * 0.9, 0.7 + m.rnd() * 0.5)
}

// ── La caserne ───────────────────────────────────────────────────────────────

/** le râtelier : lances debout, boucliers pendus au front */
function ratelier(a: Atelier, nb: number, boucliers: number): void {
  const { m } = a
  const l = 0.3 * nb + 0.4
  for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) m.poutre([(s * l) / 2, 0, z], [(s * l) / 2, 1.35, 0], 0.045, MAT.BOIS, C.boisSombre, 5)
  for (const y of [0.35, 1.28]) m.poutre([-l / 2 - 0.1, y, 0], [l / 2 + 0.1, y, 0], 0.04, MAT.BOIS, C.bois, 6)
  for (let i = 0; i < nb; i++) {
    const x = -l / 2 + 0.35 + i * 0.3
    const h = 2.05 + m.rnd() * 0.2
    m.poutre([x, 0, 0.2], [x + 0.03, h, -0.1], 0.018, MAT.BOIS, C.boisClair, 6)
    m.poutre([x + 0.03, h, -0.1], [x + 0.034, h + 0.24, -0.135], 0.036, MAT.BRONZE, C.bronze, 6, 0.004)
  }
  for (let i = 0; i < boucliers; i++) {
    const x = -l / 2 + ((i + 0.5) * l) / boucliers
    const t = [P.rouge, C.bronze, P.bleu][i % 3]
    m.poutre([x, 0.72, 0.26], [x, 0.74, 0.31], 0.33, MAT.BRONZE, C.bronze, 20, 0.31)
    m.poutre([x, 0.74, 0.31], [x, 0.75, 0.37], 0.29, t === C.bronze ? MAT.BRONZE : MAT.UNI, t, 20, 0.15)
    m.sphere(x, 0.75, 0.36, 0.07, MAT.BRONZE, C.or, 8)
  }
}
/** le mannequin d'exercice : pieu, sac de paille, casque cabossé */
function mannequin(a: Atelier, x: number, z: number, i: number): void {
  const { m } = a
  a.dans(x, 0, z, (i % 3) * 0.4 - 0.4, () => {
    m.poutre([0, -0.1, 0], [0.02, 1.35, 0], 0.06, MAT.BOIS, C.bois, 7)
    m.poutre([-0.48, 1.02, 0], [0.48, 1.06, 0], 0.045, MAT.BOIS, C.bois, 6)
    m.galbe(0, 0.55, 0, [[0.12, 0], [0.22, 0.12], [0.24, 0.38], [0.15, 0.56], [0.06, 0.6]], 9, MAT.CHAUME, P.chaume, 0.8, 2)
    for (const y of [0.72, 0.96]) m.tour(0, y, 0, [[0.23, 0], [0.238, 0.03]], 9, MAT.CHAUME, C.boisSombre, false, 0.8)
    m.sphere(0, 1.32, 0, 0.13, MAT.TISSU, P.sable, 8, 0.15)
    if (i % 2) m.sphere(0, 1.37, -0.01, 0.145, MAT.BRONZE, C.bronze, 10, 0.12)
    m.poutre([-0.4, 0.95, 0.09], [-0.4, 0.95, 0.13], 0.27, MAT.BRONZE, C.bronze, 22, 0.255)
    m.poutre([-0.4, 0.95, 0.12], [-0.4, 0.95, 0.165], 0.235, MAT.UNI, i % 2 ? P.rouge : P.bleu, 22, 0.17)
    m.sphere(-0.4, 0.95, 0.165, 0.05, MAT.BRONZE, C.or, 8)
  })
}
/** le trophée : l'armure d'un vaincu sur un tronc */
function trophee(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 1.2, 0.3, 1.2, MAT.PIERRE, C.pierreClaire)
  m.boite(0, 0.3, 0, 0.9, 0.7, 0.9, MAT.MARBRE, P.marbre)
  m.boite(0, 1, 0, 1.04, 0.12, 1.04, MAT.MARBRE, P.marbre, true)
  m.poutre([0, 1.1, 0], [0, 3.1, 0], 0.09, MAT.BOIS, C.boisSombre, 8)
  m.poutre([-0.7, 2.45, 0], [0.7, 2.45, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.galbe(0, 1.72, 0, [[0.24, 0], [0.22, 0.12], [0.3, 0.5], [0.27, 0.72], [0.12, 0.84]], 14, MAT.BRONZE, C.bronze, 0.7, 2)
  m.sphere(0, 2.78, 0, 0.2, MAT.BRONZE, C.bronze, 12, 0.21)
  for (let i = 0; i < 8; i++) m.boite(0, 2.9 + sin(0.4 + i * 0.36) * 0.09, 0.2 - i * 0.06, 0.05, 0.15, 0.065, MAT.ENDUIT, P.rouge)
  for (const s of [-1, 1]) {
    m.poutre([s * 0.62, 2.1, 0.02], [s * 0.66, 2.1, 0.12], 0.4, MAT.BRONZE, s > 0 ? C.or : C.bronze, 20, 0.33)
    m.poutre([s * 0.75, 1.1, 0.1], [s * -0.35, 3.3, -0.1], 0.02, MAT.BOIS, C.boisClair, 5)
    m.poutre([s * -0.35, 3.3, -0.1], [s * -0.47, 3.55, -0.12], 0.045, MAT.BRONZE, C.bronze, 5, 0.004)
  }
}

export const caserne: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    // un râtelier sous son appentis, deux tentes de peau, un pan de palissade
    a.dans(0.9, 0, -3.6, 0, () => {
      for (const s of [-1, 1]) {
        m.poutre([s * 1.7, -0.1, 0.8], [s * 1.7, 1.75, 0.8], 0.07, MAT.BOIS, C.bois, 6)
        m.poutre([s * 1.7, -0.1, -0.8], [s * 1.7, 2.35, -0.8], 0.08, MAT.BOIS, C.bois, 6)
        m.poutre([s * 1.7, 1.7, 1], [s * 1.7, 2.35, -1], 0.05, MAT.BOIS, C.boisSombre, 5)
      }
      for (let i = 0; i < 9; i++) {
        const x = -2 + i * 0.5
        m.quad([x - 0.27, 1.76, 1.15], [x + 0.27, 1.76, 1.15], [x + 0.25, 2.46, -1.05], [x - 0.25, 2.46, -1.05], MAT.CHAUME, nuancer(P.chaume, 0.75 + m.rnd() * 0.35))
        m.quad([x - 0.25, 1.5 + m.rnd() * 0.12, 1.2], [x + 0.25, 1.52, 1.2], [x + 0.27, 1.8, 1.1], [x - 0.27, 1.8, 1.1], MAT.CHAUME, nuancer(P.chaume, 0.6 + m.rnd() * 0.3))
      }
      for (let i = 0; i < 12; i++) m.poutre([-1.7 + i * 0.31, -0.1, -0.85], [-1.7 + i * 0.31, 1.9 + m.rnd() * 0.2, -0.85], 0.1, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.35), 6, 0.07)
      ratelier(a, 7, 3)
    })
    a.tente(4.4, -0.6, -1.4, 1.8, 2, [150, 108, 76])
    a.tente(4, 3.1, -1.9, 1.7, 1.9, [168, 132, 96])
    a.feuDeCamp(-3.6, 2.7)
    a.dans(-4.9, 0, 3.3, 0.9, () => m.poutre([-0.7, 0.2, 0], [0.7, 0.2, 0], 0.2, MAT.BOIS, C.bois, 9))
    for (let i = 0; i < 7; i++) m.poutre([-2 + i * 0.42, -0.2, 5.3 - i * 0.06], [-2 + i * 0.42, 1.6 + m.rnd() * 0.3, 5.3 - i * 0.06], 0.13, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.3), 7, 0.03)
    a.drapeau(2.9, 0, -1.7, 3.4, P.rouge)
  } else {
    if (n === 2)
      a.dans(0.8, 0, -4.05, 0, () => {
        // la grande halle : longue, basse, ses pignons croisés
        a.maison(5, 2.9, 2, { t: P.sable, toit: MAT.CHAUME, pente: 1.75, porte: -0.3, fen: [1.55], volet: P.rouge, haut: true })
        m.boite(0, 0, 0, 5.2, 0.42, 3.1, MAT.MOELLON, C.pierre)
        colombage(a, 5, 2.9, 2, [-0.3, 1.55])
        a.porte(-0.3, 0, 1.62, 0.9, 1.5, P.rouge)
        for (const s of [-1, 1]) for (const u of [-1, 1]) m.poutre([s * 2.85, 2.9, u * 0.75], [s * 2.85, 4.4, -u * 0.4], 0.06, MAT.BOIS, C.boisSombre, 5)
      })
    else
      a.dans(0.8, 0, -4.05, 0, () => {
        const mur = MAT.PIERRE
        m.boite(0, 0, 0, 5.14, 0.3, 3.24, MAT.MOELLON, C.pierre)
        a.murs(5, 3.1, 0, 2.6, { mur, t: C.pierreClaire, bande: P.rouge, porte: 0, fen: [-1.7, 1.7], volet: P.rouge, haut: true })
        if (n >= 4) {
          m.boite(0, 2.6, 0, 5.2, 0.16, 3.3, MAT.MARBRE, P.marbre, true)
          a.murs(5, 3.1, 2.76, 2, { mur, t: C.pierreClaire, bande: null, porte: 0, fen: [-1.8, 1.8], volet: P.rouge, haut: true })
          galerie(a, 4.4, 2.72, 1.55, 0.75, 1.95)
          m.quad([-2.6, 4.58, 2.55], [2.6, 4.58, 2.55], [2.6, 4.86, 1.55], [-2.6, 4.86, 1.55], MAT.TUILE, C.toit, -2.6)
          m.quad([2.6, 4.54, 2.55], [-2.6, 4.54, 2.55], [-2.6, 4.82, 1.55], [2.6, 4.82, 1.55], MAT.BOIS, C.boisSombre)
        }
        const h = n >= 4 ? 4.76 : 2.6
        a.toiture(0, h, 0, 5, 3.1, 1.15, MAT.TUILE, C.toit, C.pierreClaire, mur, 0.4, n >= 4)
        for (const s of [-1, 1]) {
          m.poutre([s * 0.85, 1.9, 1.56], [s * 0.85, 1.92, 1.66], 0.3, MAT.BRONZE, s > 0 ? C.or : C.bronze, 20, 0.22)
          m.poutre([s * 0.85, 1.92, 1.66], [s * 0.85, 1.92, 1.7], 0.1, MAT.BRONZE, C.bronze, 10, 0.03)
        }
      })
    if (n === 2) {
      // la vigie de rondins
      a.dans(-4.4, 0, 2.7, 0.3, () => tourCarree(a, 1.7, 2.4, 'bois', P.rouge, MAT.BOIS, C.bois))
      a.cloture([[5.6, -2.2], [5.6, 4.4], [3.4, 5.4], [0, 5.6]])
    } else {
      a.dans(-4.5, 0, 2.8, 0, () => tourCarree(a, 1.9, n >= 4 ? 6 : 4.4, n >= 4 ? 'tuile' : 'creneau', P.rouge))
      // la palestre : une aile à portique borde la cour de sable
      a.dans(4.65, 0, 0.9, -PI / 2, () => a.portique(n >= 4 ? 5 : 4, 1.8, 2.25, n >= 4 ? 5 : 4, n === 3))
      m.boite(0.9, 0, 5.5, 5, 0.75, 0.32, n >= 4 ? MAT.PIERRE : MAT.MOELLON, C.pierreClaire)
      m.boite(0.9, 0.75, 5.5, 5.1, 0.09, 0.42, MAT.PIERRE, C.pierreClaire, true)
    }
    a.dans(-2.1, 0, n >= 4 ? 5.1 : 4.4, 0.1, () => ratelier(a, 4 + n, 1 + n))
    a.drapeau(-2.4, 0, -4.4, 3.6 + n * 0.5, P.rouge)
  }
  for (let i = 0; i < 1 + n; i++) mannequin(a, 0.2 + (i % 3) * 1.25, 2.5 + Math.floor(i / 3) * 1.5, i)
  if (n >= 3) {
    a.brasero(-2, 1.9)
    // haltères de pierre, disque, strigiles : la palestre au repos
    for (let i = 0; i < 4; i++) m.poutre([2.9, 0.07, 0.4 + i * 0.22], [3.15, 0.07, 0.42 + i * 0.22], 0.07, MAT.PIERRE, C.pierre, 8)
    m.poutre([3, 0.02, -0.1], [3.02, 0.05, -0.1], 0.16, MAT.BRONZE, C.bronze, 14)
  }
  if (n >= 4) {
    a.dans(-2.6, 0, 3.3, 0.9, () => trophee(a))
    a.dans(-5.9, 0, 0.7, 0.45, () => {
      // le char de guerre
      m.boite(0, 0.52, 0, 0.95, 0.08, 0.8, MAT.BOIS, C.bois, true)
      for (let i = 0; i < 9; i++) {
        const [b, c] = [-1.5 + i * 0.333, -1.5 + (i + 1) * 0.333]
        const y = (q: number) => 1.22 - Math.abs(q) * 0.2
        m.quad([sin(b) * 0.46, 0.58, cos(b) * 0.42], [sin(c) * 0.46, 0.58, cos(c) * 0.42], [sin(c) * 0.5, y(c), cos(c) * 0.46], [sin(b) * 0.5, y(b), cos(b) * 0.46], MAT.BRONZE, i % 2 ? [146, 66, 42] : C.bronze)
        m.poutre([sin(b) * 0.5, y(b), cos(b) * 0.46], [sin(c) * 0.5, y(c), cos(c) * 0.46], 0.028, MAT.BRONZE, C.or, 6)
      }
      m.poutre([-0.7, 0.45, -0.05], [0.7, 0.45, -0.05], 0.045, MAT.BRONZE, C.bronze, 7)
      for (const s of [-1, 1]) a.roue(s * 0.64, 0.45, -0.05, 0.45)
      m.poutre([0, 0.5, 0.35], [0, 0.72, 2.3], 0.045, MAT.BOIS, C.boisSombre, 6)
      m.poutre([-0.5, 0.76, 2.2], [0.5, 0.76, 2.2], 0.035, MAT.BOIS, C.boisSombre, 6)
      m.poutre([0, 0, 2.05], [0, 0.72, 2.1], 0.03, MAT.BOIS, C.bois, 5)
    })
  }
}

// ── La redoute ───────────────────────────────────────────────────────────────

/** un scorpion sur son trépied, l'arc bandé, un trait dans la glissière ; il bat vers +Z */
function scorpion(a: Atelier): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([s * 0.42, 0, -0.45], [0, 0.75, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.poutre([0, 0, 0.7], [0, 0.75, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  a.dans(0, 0.72, 0, 0, () => {
    m.poutre([0, 0.06, -1], [0, 0.24, 0.95], 0.075, MAT.BOIS, C.bois, 4)
    m.poutre([0, 0.2, -0.6], [0, 0.35, 1.15], 0.018, MAT.BOIS, C.boisClair, 5)
    m.poutre([0, 0.35, 1.15], [0, 0.375, 1.42], 0.04, MAT.BRONZE, C.bronze, 5, 0.004)
    for (const s of [-1, 1]) {
      // le barillet de crins tordus, puis le bras
      m.boite(s * 0.2, 0.02, 0.72, 0.2, 0.5, 0.2, MAT.BOIS, C.boisSombre, true)
      m.cylindre(s * 0.2, -0.05, 0.72, 0.075, 0.64, 10, MAT.BRONZE, C.bronze)
      m.poutre([s * 0.2, 0.27, 0.74], [s * 0.95, 0.29, 0.38], 0.05, MAT.BOIS, C.boisClair, 6, 0.028)
      m.poutre([s * 0.95, 0.29, 0.38], [0, 0.24, -0.55], 0.01, MAT.UNI, C.creme, 3)
    }
    for (let i = 0; i < 4; i++) m.poutre([-0.02, 0.06, -0.95], [-0.02 + cos(i * 1.57) * 0.02, 0.06 + sin(i * 1.57) * 0.22, -0.95 + cos(i * 1.57) * 0.22], 0.016, MAT.BOIS, C.boisSombre, 4)
  })
  // la réserve de traits
  m.boite(0.62, 0, -0.6, 0.3, 0.3, 0.7, MAT.BOIS, C.bois)
  for (let i = 0; i < 4; i++) m.poutre([0.54 + (i % 2) * 0.14, 0.33, -1], [0.54 + (i % 2) * 0.14, 0.34, -0.1], 0.016, MAT.BOIS, C.boisClair, 4)
}

export const redoute: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    // le poste de guet : quatre fûts, un plancher, un toit de peaux, des gabions
    const h = 2.1
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.poutre([x * 1.6, -0.2, z * 1.4], [x * 1.4, h + 2, z * 1.2], 0.12, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.3), 8, 0.09)
    for (const s of [-1, 1]) {
      m.poutre([s * 1.58, 0.3, -1.38], [s * 1.46, h - 0.1, 1.26], 0.06, MAT.BOIS, C.boisSombre, 6)
      m.poutre([-1.55, 0.3, s * 1.36], [1.45, h - 0.1, s * 1.27], 0.06, MAT.BOIS, C.boisSombre, 6)
    }
    for (let i = 0; i < 14; i++) m.boite(-1.72 + i * 0.265, h - 0.1, 0, 0.25, 0.1, 3.1, MAT.BOIS, nuancer(C.boisClair, 0.75 + m.rnd() * 0.35), true)
    for (const [x, z, l, r] of [[0, 1.5, 3.4, 0], [-1.65, 0, 3, PI / 2], [1.65, 0, 3, PI / 2]] as const)
      a.dans(x, 0, z, r, () => { for (let i = 0; i < 11; i++) m.poutre([-l / 2 + (i * l) / 10, h - 0.05, 0], [-l / 2 + (i * l) / 10, h + 0.62 + m.rnd() * 0.1, 0], 0.07, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.35), 6, 0.05) })
    for (const s of [-1, 1]) m.quad(s > 0 ? [-1.9, h + 1.75, 1.75] : [1.9, h + 1.75, -1.75], s > 0 ? [1.9, h + 1.8, 1.7] : [-1.9, h + 1.8, -1.7], [s * 1.7, h + 2.5, 0], [-s * 1.7, h + 2.5, 0], MAT.TISSU, [146, 110, 78])
    a.dans(0, h, 0.2, 0, () => scorpion(a))
    // l'échelle
    for (const s of [-1, 1]) m.poutre([s * 0.26, 0, -2.5], [s * 0.24, h + 0.5, -1.5], 0.04, MAT.BOIS, C.bois, 6)
    for (let i = 0; i < 7; i++) m.poutre([-0.3, 0.3 + i * 0.3, -2.4 + i * 0.12], [0.3, 0.3 + i * 0.3, -2.4 + i * 0.12], 0.028, MAT.BOIS, C.boisClair, 5)
    for (let i = 0; i < 5; i++) {
      // des gabions d'osier pleins de terre
      m.tour(-2.6 + i * 1.3, 0, 2.7, [[0.46, 0], [0.5, 0.5], [0.46, 0.95], [0.4, 0.95], [0.36, 0.86], [0, 0.98]], 12, MAT.CHAUME, nuancer(C.bois, 1.1))
    }
    for (let i = 0; i < 9; i++) m.poutre([-3.4 + i * 0.85, -0.1, 3.3], [-3.4 + i * 0.85, 1, 4.1], 0.08, MAT.BOIS, C.bois, 6, 0.012)
    a.drapeau(-1.4, h + 1.9, -1.2, 1.3, P.rouge)
    a.brasero(2.5, -0.9)
    return
  }
  const h = [0, 0, 2.1, 2.9, 3.4][n]
  const w = 6 + n * 0.7
  const mat = n >= 3 ? MAT.PIERRE : MAT.MOELLON
  const t = n >= 4 ? P.marbre : n === 3 ? C.pierreClaire : C.pierre
  // le massif : fruit à la base, cordon, puis le parapet
  m.boite(0, 0, 0, w + 0.7, 0.4, 4.7, MAT.MOELLON, C.pierreSombre)
  m.boite(0, 0.4, 0, w + 0.34, 0.5, 4.34, mat, nuancer(t, 0.92))
  m.boite(0, 0, 0, w, h, 4, mat, t)
  m.boite(0, h - 0.16, 0, w + 0.24, 0.16, 4.24, mat, nuancer(t, 1.04), true)
  if (n === 2) {
    // hourds de bois sur le moellon : la vieille façon, gardée pour les archers
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) m.poutre([-w / 2 + 0.1 + i * 0.315, h - 0.1, s * 1.95], [-w / 2 + 0.1 + i * 0.315, h + 0.68 + m.rnd() * 0.12, s * 1.95], 0.09, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.35), 6, 0.05)
    for (const s of [-1, 1]) m.poutre([-w / 2, h + 0.4, s * 1.86], [w / 2, h + 0.4, s * 1.86], 0.05, MAT.BOIS, C.boisSombre, 5)
    for (const x of [-w / 2 + 0.4, 0.2]) for (const z of [-1.3, 1.3]) m.poutre([x, h, z], [x, h + 1.9, z], 0.08, MAT.BOIS, C.bois, 6)
    a.dans(-w / 4 + 0.3, h + 1.9, 0, 0, () => a.toiture(0, 0, 0, w / 2 - 0.2, 2.6, 0.8, MAT.CHAUME, P.chaume, C.boisClair, MAT.BOIS, 0.3))
  } else {
    const nc = Math.round(w / 1.05)
    for (let i = 0; i < nc; i++)
      for (const s of [-1, 1]) {
        const x = -w / 2 + (w * (i + 0.5)) / nc
        m.boite(x, h, s * 1.86, 0.66, 0.62, 0.34, mat, t)
        m.boite(x, h + 0.62, s * 1.86, 0.74, 0.08, 0.42, mat, nuancer(t, 1.05), true)
      }
    m.boite(0, h, 1.86, w, 0.24, 0.3, mat, t)
    // les tours d'angle : une à la cité, deux à la capitale
    for (const s of n >= 4 ? [-1, 1] : [-1]) a.dans((s * w) / 2 - s * 0.55, 0, -0.95, 0, () => tourCarree(a, 1.9, h + 2.3, n >= 4 ? 'tuile' : 'creneau', P.rouge, mat, t))
    // les bouches de tir et les boucliers votifs
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / 4
      m.boite(x, h * 0.42, 2, 0.13, 0.7, 0.03, MAT.UNI, C.noir)
      if (n >= 4 && i < 3) {
        const u = x + w / 8
        m.poutre([u, h * 0.6, 2], [u, h * 0.6, 2.09], 0.4, MAT.BRONZE, C.bronze, 22, 0.32)
        m.poutre([u, h * 0.6, 2.09], [u, h * 0.6, 2.14], 0.14, MAT.BRONZE, C.or, 12, 0.03)
      }
    }
    // la porte du corps de garde, côté ville
    a.dans(0.4, 0, -2.37, PI, () => {
      // un avant-corps : sans lui le fruit du massif mangerait le seuil
      m.boite(0, 0, -0.19, 1.68, 2.1, 0.38, mat, t)
      a.porte(0, 0, 0.02, 1, 1.7, P.rouge)
      for (const s of [-1, 1]) m.boite(s * 0.72, 0, 0.1, 0.24, 2, 0.26, mat, nuancer(t, 1.03))
      m.boite(0, 1.98, 0.1, 1.9, 0.26, 0.3, mat, nuancer(t, 1.05), true)
      if (n >= 4) {
        // un porche de temple : la garde veille sous la protection de la déesse
        m.boite(0, 0, 0.27, 2.7, 0.1, 0.54, MAT.PIERRE, C.pierreClaire, true)
        for (const s of [-1, 1]) a.colonne(s * 1.12, 0.38, 0.1, 2.14, 0.13)
        fronton(a, 0, 2.24, 0.12, 2.5, 0.9, 0.5, true)
      }
    })
    // sous le cordon, une bande peinte cloutée de bronze, sur les deux faces
    for (const s of [0, PI]) a.dans(0, 0, 0, s, () => {
      m.boite(0, h - 0.52, 2.005, w - 0.04, 0.34, 0.05, MAT.ENDUIT, n >= 4 ? P.bleu : P.rouge)
      for (const y of [h - 0.55, h - 0.2]) m.boite(0, y, 2.01, w, 0.05, 0.08, mat, nuancer(t, 1.05))
      const nb = Math.round(w / 0.62)
      for (let i = 0; i < nb; i++) m.sphere(-w / 2 + (w * (i + 0.5)) / nb, h - 0.35, 2.03, n >= 4 ? 0.095 : 0.06, MAT.BRONZE, i % 2 && n >= 4 ? C.or : C.bronze, 9)
    })
    // la déesse d'or, dressée face à la plaine : on la voit du large
    if (n >= 4) a.statue(0, -1.15, h, 2.7, true)
  }
  // la rampe d'accès, à degrés
  const np = Math.ceil(h / 0.24)
  for (let i = 0; i < np; i++) m.boite(w / 2 + 0.12 + (i + 0.5) * 0.24, 0, 0.9, 0.245, h * (1 - (i + 1) / (np + 1)), 1.2, mat, nuancer(t, 0.92 + (i % 2) * 0.05))
  for (let i = 0; i < n; i++) a.dans(-w / 2 + (w * (i + 0.5)) / n, h, 0.55, (i - (n - 1) / 2) * 0.35, () => scorpion(a))
  // le tas de boulets, l'eau contre le feu
  for (let i = 0; i < 10; i++) m.sphere(-w / 2 - 0.9 + (i % 3) * 0.3, i < 6 ? 0.15 : 0.4, -0.4 + Math.floor((i % 6) / 3) * 0.3, 0.16, MAT.ROCHE, C.pierreClaire, 7)
  a.tonneau(-w / 2 - 0.7, 1)
  a.tonneau(-w / 2 - 1.1, 1.5)
  if (n >= 3) a.drapeau(w / 2 - 0.3, h, 1.5, 2.6, P.rouge)
  if (n >= 4) for (const s of [-1, 1]) {
    a.brasero(s * 1.5, 1.4, h)
    a.dans(s * 2.4, 0, -2.75, PI, () => banniere(a, 0, 0, 3.6, s > 0 ? P.rouge : P.bleu))
  }
}
