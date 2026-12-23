import { C, MAT, type Teinte } from '../maillage'
import { norm, type V3 } from '../maths'
import { tube } from '../personnages'
import { bloc, dresser, houppier, tronc } from '../plantes'
import { habillerRedoute } from './redoute'
import { bossage } from './sculpture'
import { Atelier, fronton, meler, nuancer, P, tourCarree, PI, cos, sin, type Baie, type Batir } from './commun'
import { botte, bucrane, cimaise, croisillon, drap, graver, grecque, guirlande, laurier, lignes, moulure, palmette, petale, postes, rosace, rouleau, suspension, tapis, vase } from './ornements'
import { ALLIAGES, couler, ecu, masque, moulage, type Blason, type Modele } from './statuaire'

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
    houppier(m, [u, y + h + 0.14, v], [0.42, 0.13, 0.42], 18, 0.17, [122, 136, 66], { bouquets: 1, large: 1.05, long: 1.05, monte: 0.1, clair: 1.15, port: 'palme' })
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
/** un balcon de bois sur consoles : plancher, garde-corps, et poteaux jusqu'à l'avant-toit si `h` ; `goût` : barreaux, croisillons, planches ajourées ou fuseaux tournés */
function galerie(a: Atelier, w: number, y: number, z: number, p: number, h = 0, gout = 0): void {
  const { m } = a
  for (let i = 0; i < Math.round(p / 0.17); i++) m.boite(0, y, z + 0.08 + i * 0.17, w, 0.06, 0.162, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.35), true)
  m.boite(0, y + 0.6, z + p, w, 0.07, 0.08, MAT.BOIS, C.boisSombre, true)
  m.boite(0, y + 0.16, z + p, w, 0.045, 0.05, MAT.BOIS, C.boisSombre, true)
  const garde = (l: number) => {
    const n = Math.round(l / 0.22)
    if (gout === 1) {
      const c = Math.max(1, Math.round(l / 0.62))
      for (let k = 0; k < c; k++) {
        croisillon(m, -l / 2 + (k * l) / c + 0.03, -l / 2 + ((k + 1) * l) / c - 0.03, y + 0.2, y + 0.6, 0, C.bois, 2)
        m.boite(-l / 2 + (k * l) / c, y + 0.05, 0, 0.055, 0.56, 0.05, MAT.BOIS, C.boisSombre)
      }
    } else if (gout === 2) {
      // des planches jointives, chacune découpée d'un jour
      for (let k = 0; k < n; k++) {
        const [g, d] = [-l / 2 + (k * l) / n + 0.008, -l / 2 + ((k + 1) * l) / n - 0.008]
        const t = nuancer(C.boisClair, 0.78 + ((k * 7) % 5) * 0.07)
        const c = (g + d) / 2
        for (const [x0, x1, y0, y1] of [[g, d, 0.12, 0.28], [g, c - 0.03, 0.28, 0.44], [c + 0.03, d, 0.28, 0.44], [g, d, 0.44, 0.6]]) for (const s of [1, -1]) m.quad([s > 0 ? x0 : x1, y + y0, s * 0.012], [s > 0 ? x1 : x0, y + y0, s * 0.012], [s > 0 ? x1 : x0, y + y1, s * 0.012], [s > 0 ? x0 : x1, y + y1, s * 0.012], MAT.BOIS, t, k * 1.3)
      }
    } else if (gout === 3) for (let k = 0; k <= n; k++) m.tour(-l / 2 + (k * l) / n, y + 0.18, 0, [[0.026, 0], [0.014, 0.06], [0.034, 0.17], [0.014, 0.28], [0.026, 0.42]], 6, MAT.BOIS, k % 2 ? C.bois : C.boisClair)
    else for (let k = 0; k <= n; k++) m.boite(-l / 2 + (k * l) / n, y + 0.05, 0, 0.04, 0.56, 0.035, MAT.BOIS, C.bois)
  }
  a.dans(0, 0, z + p, 0, () => garde(w))
  for (const s of [-1, 1]) {
    a.dans(s * (w / 2 - 0.02), 0, z + p / 2, PI / 2, () => garde(p))
    m.boite(s * (w / 2 - 0.02), y + 0.6, z + p / 2, 0.06, 0.06, p, MAT.BOIS, C.boisSombre, true)
  }
  const np = h ? Math.max(2, Math.round(w / 1.3)) : 2
  for (let i = 0; i < np; i++) {
    const x = -w / 2 + 0.05 + (i * (w - 0.1)) / (np - 1)
    m.poutre([x, y - 0.62, z], [x, y - 0.02, z + p * 0.85], 0.05, MAT.BOIS, C.boisSombre, 5)
    m.poutre([x, y - 0.03, z - 0.05], [x, y - 0.03, z + p + 0.06], 0.05, MAT.BOIS, C.boisSombre, 5)
    if (h) {
      m.poutre([x, y, z + p], [x, y + h, z + p], 0.05, MAT.BOIS, C.boisSombre, 6)
      // le chapeau du poteau, et ses deux liens
      m.boite(x, y + h - 0.13, z + p, 0.16, 0.09, 0.13, MAT.BOIS, C.bois, true)
      for (const s of [-1, 1]) if (Math.abs(x + s * 0.3) < w / 2) m.poutre([x, y + h - 0.5, z + p], [x + s * 0.3, y + h - 0.06, z + p], 0.028, MAT.BOIS, C.boisSombre, 4)
    }
  }
}
/** un auvent au-dessus d'une porte : toile tendue ou petites tuiles sur consoles */
export function auvent(a: Atelier, x: number, y: number, z: number, w: number, t: Teinte | null, gout = 0): void {
  const { m } = a
  for (const s of [-1, 1]) {
    m.poutre([x + (s * w) / 2, y - 0.42, z], [x + (s * w) / 2, y - 0.1, z + 0.62], 0.028, MAT.BOIS, C.boisSombre, 5)
    m.poutre([x + (s * w) / 2, y + 0.12, z], [x + (s * w) / 2, y - 0.12, z + 0.72], 0.028, MAT.BOIS, C.boisSombre, 5)
  }
  if (!t) {
    m.quad([x - w / 2 - 0.1, y - 0.08, z + 0.75], [x + w / 2 + 0.1, y - 0.08, z + 0.75], [x + w / 2 + 0.1, y + 0.2, z], [x - w / 2 - 0.1, y + 0.2, z], MAT.TUILE, C.toit, -w / 2)
    m.boite(x, y - 0.14, z + 0.73, w + 0.2, 0.07, 0.05, MAT.BOIS, C.boisSombre, true)
    // le dos rond des tuiles, sans quoi ce n'est qu'une planche peinte
    const nt = Math.round((w + 0.2) / 0.15)
    for (let i = 0; i < nt; i++) {
      const u = x - w / 2 - 0.1 + ((i + 0.5) * (w + 0.2)) / nt
      for (let j = 0; j < 2; j++) m.poutre([u, y - 0.075 + j * 0.13, z + 0.79 - j * 0.37], [u, y + 0.075 + j * 0.125, z + 0.38 - j * 0.38], 0.052, MAT.TUILE, nuancer(C.toit, 0.8 + ((i * 5 + j * 3) % 6) * 0.07), 6, 0.044)
    }
    return
  }
  if (gout === 1) {
    // une claie de roseaux, liée à ses perches
    for (let i = 0; i < 17; i++) {
      const u = x - w / 2 - 0.08 + (i * (w + 0.16)) / 16
      m.poutre([u, y - 0.13 - ((i * 3) % 4) * 0.012, z + 0.76 + ((i * 7) % 5) * 0.025], [u + 0.01, y + 0.15, z], 0.034, MAT.CHAUME, nuancer(P.chaume, 0.78 + ((i * 5) % 7) * 0.06), 4, 0.03)
    }
    for (const k of [0.2, 0.75]) m.poutre([x - w / 2 - 0.12, y + 0.16 - k * 0.27, z + k * 0.76], [x + w / 2 + 0.12, y + 0.16 - k * 0.27, z + k * 0.76], 0.014, MAT.BOIS, C.boisSombre, 4)
    return
  }
  const en = (i: number, j: number): V3 => [x - w / 2 - 0.05 + (i / 4) * (w + 0.1), y + 0.14 - j * 0.09 - sin((i / 4) * PI) * 0.05 * (j / 3), z + 0.02 + j * 0.25]
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) m.quad(en(i, j + 1), en(i + 1, j + 1), en(i + 1, j), en(i, j), MAT.TISSU, i % 2 && gout !== 2 ? P.creme : t)
    const [p, q] = [en(i, 3), en(i + 1, 3)]
    // le lambrequin, en languettes
    for (const k of [0, 0.5]) {
      const [u0, u1] = [p[0] + (q[0] - p[0]) * k, p[0] + (q[0] - p[0]) * (k + 0.5)]
      m.quad([u0 + 0.02, p[1] - 0.15, p[2] + 0.012], [u1 - 0.02, q[1] - 0.15, q[2] + 0.012], [u1, q[1], q[2]], [u0, p[1], p[2]], MAT.TISSU, (i % 2 === 1) !== (gout === 2 && k > 0) ? P.creme : t)
    }
  }
}

// ── Ce qui distingue une maison de sa voisine ────────────────────────────────

/** les volets d'une fenêtre, face à +Z : `u` de 0,2 (rabattus au mur) à 2,9 (la sieste) */
function volets(a: Atelier, x: number, y: number, z: number, w: number, h: number, t: Teinte, u: [number, number]): void {
  const { m } = a
  for (const [i, s] of [-1, 1].entries()) a.dans(x + s * (w / 2 + 0.03), y, z + 0.035, -s * u[i], () => {
    const l = w * 0.51 * s
    for (let k = 0; k < 3; k++) {
      const [b, c] = [(k * l) / 3 + s * 0.004, ((k + 1) * l) / 3 - s * 0.004]
      const q = nuancer(t, 0.84 + ((k * 5 + i * 3) % 4) * 0.09)
      const [g, d] = s > 0 ? [b, c] : [c, b]
      m.quad([g, 0, 0.012], [d, 0, 0.012], [d, h, 0.012], [g, h, 0.012], MAT.BOIS, q, k * 1.3)
      m.quad([d, 0, -0.012], [g, 0, -0.012], [g, h, -0.012], [d, h, -0.012], MAT.BOIS, nuancer(q, 0.85), k * 1.3)
    }
    // les barres ne se lisent que de près, et pèsent plus que les planches
    a.fin((a) => { for (const k of [0.13, 0.78]) for (const e of [-1, 1]) a.m.boite(l / 2, h * k, e * 0.02, Math.abs(l) * 0.94, 0.055, 0.016, MAT.BOIS, nuancer(t, 0.7), true) })
  })
}
/** les abouts de solives au nu d'un mur, face à +Z */
function abouts(a: Atelier, l: number, y: number, z: number, pas = 0.44): void {
  const nb = Math.round((l - 0.3) / pas)
  for (let i = 0; i <= nb; i++) a.m.boite(-l / 2 + 0.15 + (i * (l - 0.3)) / nb, y, z + 0.06, 0.1, 0.11, 0.14 + ((i * 7) % 3) * 0.02, MAT.BOIS, nuancer(C.boisSombre, 0.9 + ((i * 5) % 4) * 0.1), true)
}
/** les chaînes d'angle : des pierres de taille en besace, là où l'enduit souffre ; `enduit` a déteint sur elles */
function chaines(a: Atelier, w: number, d: number, y: number, h: number, t: Teinte, enduit = t): void {
  const nb = Math.floor(h / 0.27)
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let i = 0; i < nb; i++) {
    const [lx, lz] = (i + (sx * sz > 0 ? 1 : 0)) % 2 ? [0.4, 0.22] : [0.22, 0.4]
    const e = 0.014
    const c = meler(t, enduit, 0.3 + ((i * 11 + sx * 5 + sz * 3 + 8) % 5) * 0.08)
    a.m.boite(sx * (w / 2 + e - lx / 2), y + i * 0.27 + 0.004, sz * (d / 2 + e - lz / 2), lx, 0.262, lz, MAT.PIERRE, nuancer(c, 0.86 + ((i * 7 + sx * 3 + 4) % 5) * 0.045))
  }
}
/** un contrefort de moellon qui épaule un mur, face à +Z, large de `l`, saillant de `p` au pied */
function contrefort(a: Atelier, x: number, z: number, l: number, h: number, p: number): void {
  const { m } = a
  const [g, d, t] = [x - l / 2, x + l / 2, nuancer(C.pierre, 1.02)]
  m.quad([g, 0, z + p], [d, 0, z + p], [d, h * 0.72, z + p * 0.55], [g, h * 0.72, z + p * 0.55], MAT.MOELLON, t)
  m.quad([g, h * 0.72, z + p * 0.55], [d, h * 0.72, z + p * 0.55], [d, h, z], [g, h, z], MAT.PIERRE, C.pierreClaire)
  m.quad([d, 0, z + p], [d, 0, z], [d, h * 0.72, z], [d, h * 0.72, z + p * 0.55], MAT.MOELLON, t)
  m.quad([g, 0, z], [g, 0, z + p], [g, h * 0.72, z + p * 0.55], [g, h * 0.72, z], MAT.MOELLON, t)
  for (const [u, s] of [[d, 1], [g, -1]]) m.quad([u, h * 0.72, z + (s > 0 ? p * 0.55 : 0)], [u, h * 0.72, z + (s > 0 ? 0 : p * 0.55)], [u, h, z], [u, h, z], MAT.MOELLON, t)
}
/** l'enduit tombé, ou refait : une tache aux bords mangés, face à +Z ; `nu` laisse voir la brique crue */
function tache(a: Atelier, x: number, y: number, z: number, rx: number, ry: number, nu: boolean, t: Teinte, R: () => number): void {
  const { m } = a
  const N = 13
  const p = Array.from({ length: N }, (_, i): [number, number] => {
    const b = (i / N) * 2 * PI
    const k = 0.72 + R() * 0.42
    return [cos(b) * rx * k, sin(b) * ry * k]
  })
  const eventail = (k: number, e: number, mat: number, c: Teinte, usure = 0.1) => {
    const g = m.usure
    m.usure = usure
    const o = m.sommet([x, y, z + e], [0, 0, 1], c, x, y, mat)
    for (const [u, v] of p) m.sommet([x + u * k, y + v * k, z + e], [0, 0, 1], c, x + u * k, y + v * k, mat)
    for (let i = 0; i < N; i++) m.idx.push(o, o + 1 + i, o + 1 + ((i + 1) % N))
    m.usure = g
  }
  if (!nu) return eventail(1, 0.012, MAT.ENDUIT, t, 0.05)
  eventail(1.1, 0.01, MAT.ENDUIT, nuancer(t, 0.74))
  eventail(1, 0.013, MAT.UNI, [96, 72, 52])
  // les briques crues, un rang sur deux décalé
  for (let j = Math.ceil(-ry / 0.095); j * 0.095 < ry; j++) for (let i = -5; i <= 5; i++) {
    const [u, v] = [(i + (j % 2 ? 0.5 : 0)) * 0.21, j * 0.095]
    if ((Math.abs(u) / rx) ** 2 + (Math.abs(v) / ry) ** 2 > 0.62) continue
    m.quad([x + u - 0.097, y + v - 0.04, z + 0.018], [x + u + 0.097, y + v - 0.04, z + 0.018], [x + u + 0.097, y + v + 0.04, z + 0.018], [x + u - 0.097, y + v + 0.04, z + 0.018], MAT.ROCHE, nuancer([178, 132, 90], 0.8 + R() * 0.3))
  }
}
/** le colombier du pignon, face à +Z : des boulins de terre cuite sur trois rangs, et leurs locataires */
function boulins(a: Atelier, y: number, z: number, t: Teinte): void {
  const { m } = a
  for (const [j, l] of [[-0.24, 0, 0.24], [-0.12, 0.12], [0]].entries()) {
    const h = y + j * 0.2
    m.boite(0, h - 0.035, z + 0.05, l.length * 0.24 + 0.06, 0.03, 0.12, MAT.PIERRE, C.pierreClaire, true)
    for (const x of l) {
      m.poutre([x, h + 0.065, z], [x, h + 0.065, z + 0.022], 0.082, MAT.UNI, t, 10)
      m.poutre([x, h + 0.065, z + 0.02], [x, h + 0.065, z + 0.026], 0.062, MAT.UNI, C.noir, 10)
    }
  }
  for (const [x, h, s] of [[-0.2, y, 1], [0.15, y + 0.2, -1]]) {
    m.sphere(x, h + 0.035, z + 0.085, 0.045, MAT.UNI, [214, 206, 194], 7, 0.032)
    m.sphere(x + s * 0.034, h + 0.075, z + 0.09, 0.02, MAT.UNI, [204, 196, 188], 6)
    m.poutre([x - s * 0.03, h + 0.035, z + 0.085], [x - s * 0.095, h + 0.02, z + 0.08], 0.02, MAT.UNI, [170, 164, 160], 5, 0.012)
    m.poutre([x + s * 0.052, h + 0.074, z + 0.09], [x + s * 0.07, h + 0.07, z + 0.09], 0.006, MAT.UNI, C.bronze, 4, 0.001)
  }
}
/** la descente des eaux : des tuyaux de terre cuite emboîtés, tenus par des colliers, qui crachent dans une jarre */
function descente(a: Atelier, x: number, h: number, z: number): void {
  const { m } = a
  const nb = Math.round((h - 0.5) / 0.34)
  const l = (h - 0.5) / nb
  const t = meler(P.terre, C.argile, 0.3)
  for (let i = 0; i < nb; i++) {
    const y = 0.5 + i * l
    m.poutre([x, y, z + 0.05], [x, y + l, z + 0.05], 0.03, MAT.ENDUIT, nuancer(t, 0.86 + ((i * 7) % 4) * 0.09), 7)
    m.poutre([x, y + l - 0.05, z + 0.05], [x, y + l, z + 0.05], 0.038, MAT.ENDUIT, nuancer(t, 0.8), 7, 0.042)
    if (i % 3 === 1) m.boite(x, y + 0.1, z + 0.04, 0.12, 0.022, 0.1, MAT.BRONZE, C.boisSombre, true)
  }
  m.poutre([x, 0.52, z + 0.05], [x, 0.44, z + 0.19], 0.03, MAT.ENDUIT, t, 7, 0.036)
  vase(m, x, 0, z + 0.3, 0.42, 'pithos', P.terre, C.boisSombre)
}
/** la vigne qui s'accroche au mur, face à +Z, de `x0` à `x1` et haute de `h` */
function grimpante(a: Atelier, x0: number, x1: number, h: number, z: number, t: Teinte): void {
  const { m } = a
  const R = m.rnd
  const l = x1 - x0
  tronc(m, [[x0, -0.1, z + 0.09, 0.055], [x0 + l * 0.06, h * 0.35, z + 0.05, 0.04], [x0 + l * 0.02, h * 0.7, z + 0.05, 0.032], [x0 + l * 0.3, h * 0.93, z + 0.05, 0.024], [x1, h, z + 0.05, 0.014]], 5, 0.15, [108, 86, 64])
  tronc(m, [[x0 + l * 0.05, h * 0.4, z + 0.05, 0.028], [x0 + l * 0.4, h * 0.6, z + 0.05, 0.02], [x0 + l * 0.75, h * 0.66, z + 0.05, 0.012]], 4, 0.1, [108, 86, 64])
  const nb = Math.round(l * h * 1.9)
  for (let i = 0; i < nb; i++) {
    const u = R()
    const v = 0.3 + R() * 0.7
    if (v < 0.52 && u > 0.35) continue
    houppier(m, [x0 + u * l, h * v + 0.03, z + 0.09], [0.3, 0.24, 0.07], 15, 0.14, t, { bouquets: 1, large: 1, long: 1, monte: 0.05, clair: 1.1 })
  }
}
/** l'échelle appuyée au mur, face à +Z */
function echelle(a: Atelier, x: number, z: number, h: number): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([x + s * 0.2, 0, z + 0.55], [x + s * 0.17, h, z + 0.05], 0.027, MAT.BOIS, C.bois, 5)
  const nb = Math.floor(h / 0.27)
  for (let i = 1; i < nb; i++) m.poutre([x - 0.22, i * 0.27, z + 0.55 - (0.5 * i * 0.27) / h], [x + 0.22, i * 0.27, z + 0.55 - (0.5 * i * 0.27) / h], 0.018, MAT.BOIS, C.boisClair, 4)
}
/** le bois de l'hiver, rangé contre le mur entre deux piquets, face à +Z */
function bucher(a: Atelier, x: number, z: number, l: number, h: number): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([x + (s * l) / 2, 0, z + 0.2], [x + (s * l) / 2, h + 0.12, z + 0.2], 0.03, MAT.BOIS, C.boisSombre, 5)
  const r = 0.066
  for (let j = 0; j * r * 1.75 < h; j++) for (let i = 0; i < Math.floor(l / r / 2) - 1; i++) {
    const [u, v, k] = [x - l / 2 + 0.09 + (i + (j % 2) * 0.5) * r * 2, r + j * r * 1.75, r * (0.75 + m.rnd() * 0.25)]
    const e = z + 0.32 + m.rnd() * 0.07
    m.poutre([u, v, z], [u, v, e], k, MAT.BOIS, nuancer(C.bois, 0.7 + m.rnd() * 0.3), 6)
    m.poutre([u, v, e], [u, v, e + 0.004], k * 0.84, MAT.UNI, nuancer(C.boisClair, 0.85 + m.rnd() * 0.3), 6)
  }
}
/** l'autel du foyer, au mur : un petit temple de bois peint, le dieu dedans, sa lampe devant */
function edicule(a: Atelier, x: number, y: number, z: number, t: Teinte): void {
  const { m } = a
  m.boite(x, y - 0.05, z + 0.11, 0.44, 0.05, 0.22, MAT.PIERRE, C.pierreClaire, true)
  for (const s of [-1, 1]) {
    m.poutre([x + s * 0.13, y - 0.16, z], [x + s * 0.13, y - 0.05, z + 0.17], 0.02, MAT.BOIS, C.boisSombre, 4)
    m.poutre([x + s * 0.165, y, z + 0.17], [x + s * 0.165, y + 0.36, z + 0.17], 0.017, MAT.UNI, P.creme, 6, 0.014)
    m.boite(x + s * 0.165, y + 0.345, z + 0.17, 0.05, 0.02, 0.05, MAT.UNI, t, true)
  }
  m.boite(x, y, z + 0.012, 0.36, 0.38, 0.024, MAT.UNI, t)
  m.boite(x, y + 0.37, z + 0.105, 0.42, 0.035, 0.21, MAT.UNI, P.creme, true)
  m.quad([x - 0.23, y + 0.405, z + 0.2], [x + 0.23, y + 0.405, z + 0.2], [x, y + 0.53, z + 0.2], [x, y + 0.53, z + 0.2], MAT.UNI, t)
  for (const s of [-1, 1]) m.quad(s < 0 ? [x - 0.25, y + 0.4, z] : [x + 0.25, y + 0.4, z + 0.23], s < 0 ? [x - 0.25, y + 0.4, z + 0.23] : [x + 0.25, y + 0.4, z], s < 0 ? [x, y + 0.545, z + 0.23] : [x, y + 0.545, z], s < 0 ? [x, y + 0.545, z] : [x, y + 0.545, z + 0.23], MAT.UNI, C.toit)
  couler(m, moulage('orante', 0), x, y, z + 0.1, 0, 0.27, ALLIAGES.marbre)
  // la lampe à bec, allumée du matin au soir
  m.tour(x + 0.09, y, z + 0.19, [[0.02, 0], [0.036, 0.012], [0.03, 0.026], [0, 0.028]], 7, MAT.UNI, C.argile)
  a.flamme(x + 0.09, y + 0.02, z + 0.2, 0.07, 0)
}
/** des pots au bas d'un mur : lauriers nains, basilic, une jarre ébréchée */
function pots(a: Atelier, l: [x: number, z: number, k: number][]): void {
  const { m } = a
  for (const [i, [x, z, k]] of l.entries()) {
    m.galbe(x, 0, z, [[0.1 * k, 0], [0.17 * k, 0.16 * k], [0.15 * k, 0.27 * k], [0.19 * k, 0.31 * k], [0.14 * k, 0.28 * k]], 10, MAT.UNI, nuancer([C.argile, P.terre, P.rose][i % 3], 0.95), 1, 1)
    houppier(m, [x, 0.42 * k, z], [0.17 * k, 0.17 * k, 0.17 * k], 22, 0.1 * k, i % 2 ? [122, 132, 84] : [96, 124, 60], { bouquets: 2, monte: 0.5 })
  }
}
/** la table basse, ses coussins et ce qu'on y boit, au frais sur la terrasse */
function banquet(a: Atelier, x: number, y: number, z: number, t: Teinte, t2: Teinte): void {
  const { m } = a
  a.dans(x, y, z, 0.14, () => {
    m.boite(0, 0.004, 0, 1.25, 0.012, 0.86, MAT.TISSU, t)
    for (const s of [-1, 1]) {
      m.boite(s * 0.52, 0.016, 0, 0.09, 0.006, 0.86, MAT.TISSU, t2)
      m.boite(0, 0.016, s * 0.35, 1.25, 0.006, 0.07, MAT.TISSU, t2)
      m.sphere(s * 0.45, 0.09, 0.05 * s, 0.17, MAT.TISSU, s > 0 ? t2 : meler(t, P.creme, 0.4), 9, 0.08)
    }
    m.cylindre(0, 0.2, 0, 0.24, 0.025, 12, MAT.BOIS, C.boisClair)
    m.poutre([0, 0.2, 0], [0, 0.198, 0], 0.24, MAT.BOIS, C.bois, 12)
    for (let i = 0; i < 3; i++) m.poutre([cos(i * 2.1) * 0.2, 0, sin(i * 2.1) * 0.2], [cos(i * 2.1) * 0.12, 0.2, sin(i * 2.1) * 0.12], 0.018, MAT.BOIS, C.bois, 5)
    vase(m, -0.08, 0.225, 0.02, 0.24, 'lecythe', C.argile, C.noir)
    vase(m, 0.1, 0.225, 0.08, 0.26, 'coupe', C.argile, C.noir)
    m.sphere(0.06, 0.25, -0.1, 0.05, MAT.UNI, [190, 142, 86], 7, 0.032)
  })
}

/** les planches d'une porte de `w`, comptées comme `Atelier.planches` les tire */
const planchesDe = (w: number) => Math.max(2, Math.round(w / 0.15))
/**
 * La porte coupée : le bas reste clos aux poules et aux enfants, le haut s'ouvre
 * sur la pièce du devant. On ne passe pas, mais on voit chez les gens : le métier,
 * l'étagère, la lampe. `large` borne la pièce aux murs de la maison.
 */
function porteCoupee(a: Atelier, large: number, x: number, y: number, z: number, w: number, h: number, t: Teinte): void {
  const { m } = a
  // le mur a déjà sa baie : montants, linteau et seuil, comme à toutes les portes
  for (const s of [-1, 1]) m.boite(x + s * (w / 2 + 0.06), y, z + 0.03, 0.12, h, 0.09, MAT.BOIS, C.boisSombre)
  m.boite(x, y + h, z + 0.04, w + 0.46, 0.15, 0.13, MAT.BOIS, P.boisGris)
  m.boite(x, y - 0.02, z + 0.12, w + 0.36, 0.09, 0.34, MAT.PIERRE, nuancer(C.pierreClaire, 0.92))
  const [g, d, f] = [Math.max(-large / 2 + 0.18, x - 1), Math.min(large / 2 - 0.18, x + 1), z - 0.14]
  const [b, haut, fond] = [y + 0.03, y + 2.02, f - 1.35]
  const [mur, bas]: Teinte[] = [[128, 100, 66], [92, 44, 32]]
  m.quad([g, b, fond], [d, b, fond], [d, b + 0.7, fond], [g, b + 0.7, fond], MAT.ENDUIT, bas)
  m.quad([g, b + 0.7, fond], [d, b + 0.7, fond], [d, haut, fond], [g, haut, fond], MAT.ENDUIT, mur)
  m.quad([g, b, f], [g, b, fond], [g, haut, fond], [g, haut, f], MAT.ENDUIT, nuancer(mur, 0.85))
  m.quad([d, b, fond], [d, b, f], [d, haut, f], [d, haut, fond], MAT.ENDUIT, nuancer(mur, 0.85))
  m.quad([g, b, f], [d, b, f], [d, b, fond], [g, b, fond], MAT.BOIS, C.bois)
  m.quad([g, haut, fond], [d, haut, fond], [d, haut, f], [g, haut, f], MAT.BOIS, C.boisSombre)
  // le vantail du bas, son couvre-joint, puis celui du haut, rentré contre le mur
  const hb = h * 0.47
  const vantail = (y0: number, l: number, hv: number, zv: number) => {
    a.planches(-l / 2, l / 2, y0, y0 + hv, zv + 0.02, t)
    m.quad([l / 2, y0, zv - 0.02], [-l / 2, y0, zv - 0.02], [-l / 2, y0 + hv, zv - 0.02], [l / 2, y0 + hv, zv - 0.02], MAT.BOIS, nuancer(t, 0.75))
    for (const k of [0.12, 0.76]) {
      m.boite(0, y0 + hv * k, zv + 0.04, l * 0.95, 0.09, 0.03, MAT.BOIS, nuancer(t, 0.78), true)
      for (let i = 0; i < 4; i++) m.sphere(-l * 0.38 + i * l * 0.25, y0 + hv * k + 0.045, zv + 0.058, 0.014, MAT.BRONZE, C.bronze, 5)
    }
  }
  a.dans(x, 0, 0, 0, () => vantail(y, w, hb, z - 0.1))
  m.boite(x, y + hb, z - 0.09, w + 0.02, 0.045, 0.11, MAT.BOIS, C.boisClair, true)
  const s = x > 0 ? 1 : -1
  a.dans(x + s * (w / 2 - 0.02), 0, z - 0.16, s * 1.95, () => a.dans(-s * w * 0.49, 0, 0, 0, () => vantail(y + hb + 0.05, w * 0.98, h - hb - 0.07, 0)))
  a.fin((a) => {
    const { m } = a
    // au fond, l'étagère et ses vases, le manteau à sa patère, le métier ou le coffre
    m.boite(x, y + 1.32, fond + 0.12, 1.1, 0.035, 0.22, MAT.BOIS, C.boisClair, true)
    vase(m, x - 0.36, y + 1.355, fond + 0.13, 0.3, 'cratere', C.argile, C.noir)
    vase(m, x - 0.05, y + 1.355, fond + 0.13, 0.32, 'lecythe', C.creme, P.rouge)
    vase(m, x + 0.2, y + 1.355, fond + 0.13, 0.34, 'coupe', C.argile, C.noir)
    m.sphere(x + 0.42, y + 1.42, fond + 0.13, 0.07, MAT.CHAUME, P.chaume, 7)
    drap(m, g + 0.24, y + 1.5, fond + 0.1, 0.3, 0.84, P.rouge, C.or)
    m.boite(x + 0.1, y + 0.55, f - 0.75, 0.72, 0.04, 0.46, MAT.BOIS, C.boisClair, true)
    for (const [u, v] of [[-0.22, -0.55], [0.42, -0.55], [-0.22, -0.95], [0.42, -0.95]]) m.poutre([x + u, y, f + v], [x + u, y + 0.55, f + v], 0.025, MAT.BOIS, C.bois, 5)
    m.tour(x + 0.24, y + 0.59, f - 0.7, [[0.03, 0], [0.012, 0.02], [0.012, 0.16], [0.05, 0.18], [0.045, 0.2], [0, 0.195]], 8, MAT.BRONZE, C.bronze)
    a.flamme(x + 0.24, y + 0.78, f - 0.7, 0.12, 0)
    m.sphere(x - 0.05, y + 0.62, f - 0.72, 0.08, MAT.UNI, [186, 136, 80], 7, 0.045)
    for (let i = 0; i < 3; i++) m.poutre([d - 0.3, y + 1.96, fond + 0.3 + i * 0.35], [d - 0.3, y + 1.8, fond + 0.3 + i * 0.35], 0.006, MAT.UNI, C.boisSombre, 3)
    for (let i = 0; i < 3; i++) botte(a.m, d - 0.3, y + 1.9, fond + 0.3 + i * 0.35, i)
  })
}

export type Genre = 'simple' | 'auvent' | 'terrasse' | 'retrait' | 'galerie' | 'tour' | 'bourg'
/** une maison de ville, façade à +Z ; chaque genre a sa silhouette, et chaque maison ses manies */
export function logis(a: Atelier, genre: Genre, w: number, d: number, t: Teinte, bande: Teinte | null, volet: Teinte): void {
  const { m } = a
  const g = m.rnd() < 0.5 ? -1 : 1
  // les manies viennent de l'endroit : la même maison, ailleurs, n'aurait pas les mêmes
  const ou = m.monde([0, 0, 0])
  const graine = Math.floor(Math.abs(ou[0] * 131.7 + ou[2] * 71.3 + genre.length * 9)) + 11
  const manie = (k: number, n: number) => Math.floor(Math.abs(Math.sin(graine * 12.9898 + k * 78.233)) * 43758.5453) % n
  if (genre === 'bourg') {
    a.maison(w, d, 1.95, { t, toit: MAT.CHAUME, pente: d * 0.56, porte: -w * 0.12, fen: [w * 0.27], volet, haut: true, bande: null })
    m.boite(0, 0, 0, w + 0.2, 0.42, d + 0.2, MAT.MOELLON, C.pierre)
    colombage(a, w, d, 1.95, [-w * 0.12, w * 0.27])
    m.boite(-w * 0.12, 0.0, d / 2 + 0.1, 0.8, 0.46, 0.24, MAT.UNI, C.noir)
    a.porte(-w * 0.12, 0, d / 2 + 0.2, 0.76, 1.44, C.bois)
    a.fumee(w * 0.2, 2.1 + d * 0.56, 0, 0.6)
    a.fin((a) => {
      const f = d / 2 + 0.06
      if (manie(1, 2)) for (let i = 0; i < 3; i++) botte(a.m, w * 0.27 - 0.42 - i * 0.16, 1.8, f + 0.02, (i + manie(2, 3)) % 3)
      else edicule(a, w * 0.44, 1.12, f - 0.04, P.rouge)
      a.dans(0, 0, 0, PI, () => (manie(3, 2) ? bucher(a, w * 0.16, d / 2 + 0.1, 1.2, 0.9) : echelle(a, -w * 0.2, d / 2 + 0.05, 1.9)))
      a.dans(0, 0, 0, PI / 2, () => tache(a, d * 0.18, 0.85, w / 2 + 0.005, 0.3, 0.24, true, t, a.m.rnd))
      pots(a, [[w * 0.12, f + 0.24, 0.9], [w * 0.42, f + 0.22, 1.05]])
    })
    return
  }
  // qui a poussé sa porte ? celles que l'on franchit pour de bon ne se coupent pas, voir seuils.ts
  const coupee = genre !== 'retrait' && genre !== 'terrasse'
  const bois = nuancer([C.bois, C.boisClair, meler(volet, C.bois, 0.35), P.boisGris][manie(4, 4)], 0.9)
  const percer = coupee
    ? (x: number, y: number, z: number, l: number, h: number) => {
        for (let i = 0; i < planchesDe(l); i++) m.rnd()
        a.apart(graine, () => porteCoupee(a, w, x, y, z, l, h, bois))
      }
    : undefined
  const murs = (l: number, p: number, y: number, h: number, porte: number | null, fen: number[], haut = true, b: Teinte | null = bande) => a.murs(l, p, y, h, { mur: MAT.ENDUIT, t, bande: b, porte, fen, volet, haut, percer: y ? undefined : percer })
  const socle = () => m.boite(0, 0, 0, w + 0.12, 0.22, d + 0.12, MAT.MOELLON, C.pierre)
  /** les fenêtres percées par `Atelier.murs` sur les côtés et au dos d'un étage : on leur rend des volets */
  const garnir = (y: number, h: number, l = w, p = d) => {
    const [yf, hf] = [y + h * 0.42 + 0.06, Math.min(0.62, h * 0.3) * 0.9]
    for (let i = 1; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
      const xs = i === 2 && l > 2.6 ? [-l * 0.24, l * 0.24] : [0]
      xs.forEach((x, j) => {
        const u = manie(10 + i * 3 + j + Math.round(y), 4)
        volets(a, x, yf, (i % 2 ? l : p) / 2, 0.4, hf, nuancer(volet, 0.86), u === 0 ? [2.8, 2.75] : u === 1 ? [0.35, 2.3] : u === 2 ? [0.3, 0.55] : [0.9, 0.4])
      })
    })
  }
  /** à terre : les pierres d'angle, un contrefort au dos, l'enduit fatigué et de quoi vivre le long des murs */
  const terre = (h: number, aveugle: boolean) => {
    const angle = manie(5, 5)
    if (angle < 3) chaines(a, w, d, 0.22, angle ? 1.1 : h - 0.3, C.pierreClaire, t)
    if (manie(6, 2)) a.dans(0, 0, 0, PI, () => { for (const s of [-1, 1]) contrefort(a, s * (w / 2 - 0.2), d / 2, 0.38, h * 0.72, 0.26) })
    const vigne = manie(7, 3)
    a.apart(graine + 3, () => a.dans(0, 0, 0, -PI / 2, () => {
      if (vigne === 0) grimpante(a, -d * 0.36, d * 0.34, genre === 'galerie' || genre === 'tour' ? 3.7 : h * 0.98, w / 2, [112, 132, 66])
      else if (aveugle) {
        // une fausse fenêtre murée : on a gagné sur l'impôt ou sur le froid
        m.boite(-d * 0.1, 0.98, w / 2, 0.46, 0.56, 0.03, MAT.ENDUIT, nuancer(t, 0.84))
        m.boite(-d * 0.1, 0.9, w / 2 + 0.04, 0.66, 0.07, 0.12, MAT.PIERRE, C.pierreClaire, true)
        m.boite(-d * 0.1, 1.54, w / 2 + 0.03, 0.7, 0.1, 0.09, MAT.BOIS, P.boisGris, true)
      }
    }))
    a.fin((a) => {
      const R = a.m.rnd
      const [ga, dr] = [-PI / 2, PI / 2]
      a.dans(0, 0, 0, dr, () => {
        tache(a, -d * 0.24, 1.42, w / 2, 0.34, 0.26, manie(8, 2) > 0, nuancer(t, 1.07), R)
        tache(a, d * 0.3, h - 0.42, w / 2, 0.28, 0.2, manie(8, 2) === 0, nuancer(t, 0.95), R)
      })
      a.dans(0, 0, 0, ga, () => tache(a, d * 0.3, 0.62 + manie(9, 3) * 0.3, w / 2, 0.26, 0.22, true, t, R))
      a.dans(0, 0, 0, PI, () => {
        tache(a, w * 0.05, 1.5, d / 2, 0.42, 0.3, manie(8, 3) > 0, nuancer(t, 1.06), R)
        if (manie(11, 2)) bucher(a, w * 0.02, d / 2 + 0.06, 1.1, 0.85)
        else {
          echelle(a, -w * 0.08, d / 2 + 0.04, h + 0.1)
          vase(a.m, w * 0.2, 0, d / 2 + 0.34, 0.62, 'pithos', P.terre, C.boisSombre)
        }
      })
    })
  }
  /** sous l'égout `h`, large de `l` et profond de `p` : la frise que le peintre a laissée, l'enduit qui a vieilli, la descente des eaux */
  const combles = (h: number, l = w, p = d, bas = h - 1.5) => a.fin((a) => {
    const R = a.m.rnd
    const motif = manie(24, 4)
    const c = nuancer(bande ?? volet, 0.95)
    for (let k = 0; k < 4; k++) {
      const [b, q] = k % 2 ? [p, l] : [l, p]
      a.dans(0, 0, 0, (k * PI) / 2, () => {
        const y = h - 0.36
        // le trait est passé à main levée, à même l'enduit
        for (const e of [0, 0.17]) a.m.boite(0, y + e, q / 2, b, 0.018, 0.008, MAT.ENDUIT, c)
        if (motif === 0) postes(a.m, -b / 2 + 0.03, b / 2 - 0.03, y + 0.03, q / 2 + 0.004, 0.13, c)
        else if (motif === 1) grecque(a.m, -b / 2 + 0.03, b / 2 - 0.03, y + 0.035, q / 2 + 0.004, 0.12, c)
        else if (motif === 2) for (let i = 0; i < Math.round(b / 0.2); i++) {
          const x = -b / 2 + ((i + 0.5) * b) / Math.round(b / 0.2)
          a.m.quad([x - 0.075, y + 0.093, q / 2 + 0.006], [x, y + 0.03, q / 2 + 0.006], [x + 0.075, y + 0.093, q / 2 + 0.006], [x, y + 0.156, q / 2 + 0.006], MAT.ENDUIT, i % 2 ? c : nuancer(P.ocre, 0.85))
        }
        if (k) for (let i = 0; i < 2; i++) {
          const x = (i ? 0.33 : -0.35) * b
          tache(a, x, bas + (((i + k) % 2) * 0.62 + 0.3) * (h - bas - 0.45), q / 2, 0.2 + R() * 0.16, 0.14 + R() * 0.12, (i + k) % 3 === 0, nuancer(t, (i + k) % 2 ? 1.06 : 0.95), R)
        }
      })
    }
    if (manie(26, 2)) a.dans(0, 0, 0, manie(25, 2) ? PI : -PI / 2, () => descente(a, (manie(25, 2) ? w : d) * 0.45, h - 0.2, (manie(25, 2) ? d : w) / 2))
  })
  /** autour de la porte `x` : le dieu du foyer, les bottes qui sèchent, la guirlande des fêtes, les pots */
  const accueil = (x: number, fen: number, h: number) => a.fin((a) => {
    const f = d / 2
    const s = Math.sign(fen - x) || 1
    const c = x + s * 0.78
    if (manie(12, 3) === 0) edicule(a, x - s * 0.84, 1.18, f, volet)
    else for (let i = 0; i < 3; i++) botte(a.m, x - s * (0.62 + i * 0.15), h - 0.28, f + 0.03, (i + manie(13, 3)) % 3)
    if (manie(14, 2)) guirlande(a.m, [x - 0.5, 1.76, f + 0.13], [x + 0.5, 1.76, f + 0.13], 0.09, 0.045, P.feuille, C.rouge, 12)
    else laurier(a.m, x, 1.86, f + 0.13, 0.11, MAT.UNI, P.feuille)
    pots(a, manie(15, 2) ? [[c, f + 0.26, 1], [c + s * 0.36, f + 0.24, 0.8]] : [[x - s * 0.68, f + 0.27, 1.05], [c, f + 0.24, 0.85]])
    // un balai de bruyère contre le montant
    if (manie(16, 2)) {
      a.m.poutre([x + s * 0.62, 0.28, f + 0.2], [x + s * 0.57, 1.35, f + 0.06], 0.014, MAT.BOIS, C.boisClair, 5)
      a.m.poutre([x + s * 0.65, 0, f + 0.24], [x + s * 0.62, 0.32, f + 0.19], 0.085, MAT.CHAUME, P.chaume, 7, 0.025)
    }
  })
  if (genre === 'simple' || genre === 'auvent') {
    socle()
    murs(w, d, 0, 2.35, -g * w * 0.16, [g * w * 0.28])
    a.toiture(0, 2.35, 0, w, d, d * 0.36, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.38)
    a.cheminee(g * w * 0.28, 2.35, -d * 0.2, d * 0.36 + 0.42)
    // l'œil-de-pignon
    for (const s of [-1, 1]) a.dans((s * w) / 2, 0, 0, (s * PI) / 2, () => m.poutre([0, 2.62, 0], [0, 2.62, 0.05], 0.12, MAT.UNI, C.noir, 8))
    if (genre === 'auvent') auvent(a, -g * w * 0.16, 2.02, d / 2, 1.3, meler(volet, P.sable, 0.2), manie(17, 3))
    garnir(0, 2.35)
    combles(2.35)
    terre(2.35, false)
    accueil(-g * w * 0.16, g * w * 0.28, 2.35)
  } else if (genre === 'terrasse') {
    socle()
    murs(w, d, 0, 2.2, -w * 0.2, [w * 0.2], false)
    terrasse(a, w, d, 2.2, 0, t, 'droite')
    volee(a, w / 2 + 0.4, d / 2 - 0.55 - 2.31, 1, 11, 0.7)
    a.dans(-w * 0.12, 0, -d * 0.06, 0, () => treille(a, w * 0.62, d * 0.62, 1.55, 2.2))
    a.amphore(w * 0.36, -d * 0.36, 0.9, 2.2)
    m.boite(-w * 0.12, 2.2, -d * 0.2, w * 0.4, 0.28, 0.4, MAT.BOIS, C.bois)
    terre(2.2, true)
    accueil(-w * 0.2, w * 0.2, 2.2)
    a.fin((a) => {
      tapis(a.m, w * 0.24, 2.61, d / 2 + 0.05, 0.62, 0.72, P.rouge, P.creme, 0.13)
      banquet(a, -w * 0.12, 2.22, d * 0.14, P.rouge, P.creme)
      a.m.boite(-w * 0.12, 2.48, -d * 0.2, w * 0.38, 0.09, 0.38, MAT.TISSU, meler(volet, P.creme, 0.3))
      for (const s of [-1, 1]) a.m.sphere(-w * 0.12 + s * w * 0.15, 2.62, -d * 0.2, 0.12, MAT.TISSU, P.ocre, 8, 0.08)
      suspensionAllumee(a, -w * 0.12, 3.74, 0, 0.4)
    })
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
      garnir(2.2, 1.85, w, p)
      combles(4.05, w, p, 2.3)
      a.fin((a) => a.dans(0, 0, 0, PI / 2, () => boulins(a, 4.18, w / 2, P.terre)))
    })
    a.amphore(-w * 0.4, d / 2 - 0.35, 0.8, 2.2)
    auvent(a, -w * 0.18, 1.98, d / 2, 1.2, null)
    // le plancher de l'étage traverse les murs
    a.dans(0, 0, 0, PI, () => a.fin((a) => abouts(a, w, 2.02, d / 2)))
    a.dans(0, 0, 0, -PI / 2, () => a.fin((a) => abouts(a, d, 2.02, w / 2)))
    terre(2.2, true)
    accueil(-w * 0.18, w * 0.22, 2.2)
    a.fin((a) => {
      tapis(a.m, w * 0.2, 2.61, d / 2 + 0.05, 0.6, 0.66, manie(18, 2) ? P.bleu : P.rouge, P.creme, 0.13)
      banquet(a, w * 0.1, 2.22, d / 2 - (d - p) / 2, manie(18, 2) ? P.rouge : P.ocre, P.creme)
      a.dans(-w * 0.18, 2.2, d / 2 - 0.36, 0, () => pots(a, [[0, 0, 0.85], [0.34, 0.03, 0.7]]))
    })
  } else {
    // à étages : la galerie de bois, ou la maison-tour à trois niveaux
    const tour = genre === 'tour'
    socle()
    murs(w, d, 0, 2.15, -g * w * 0.18, [g * w * 0.24])
    m.boite(0, 2.15, 0, w + 0.1, 0.12, d + 0.1, MAT.BOIS, C.boisSombre, true)
    murs(w, d, 2.27, 1.85, 0, [-w * 0.33, w * 0.33], true, null)
    galerie(a, w * 0.96, 2.25, d / 2, 0.72, tour ? 0 : 1.86, manie(19, 4))
    if (tour) {
      m.boite(0, 4.12, 0, w + 0.24, 0.1, d + 0.24, MAT.BOIS, C.boisSombre, true)
      // le dernier étage, en encorbellement et à claire-voie
      a.murs(w + 0.16, d + 0.16, 4.22, 1.35, { mur: MAT.ENDUIT, t: nuancer(t, 0.9), bande: null, porte: null, fen: [-w * 0.3, 0, w * 0.3], volet: null, haut: true })
      a.toiture(0, 5.57, 0, w + 0.16, d + 0.16, d * 0.34, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.42)
      for (let k = 0; k < 4; k++) a.dans(0, 0, 0, (k * PI) / 2, () => abouts(a, (k % 2 ? d : w) + 0.1, 4, (k % 2 ? w : d) / 2))
    } else {
      // le toit descend en appentis jusqu'aux poteaux de la galerie
      a.toiture(0, 4.12, 0, w, d, d * 0.36, MAT.TUILE, C.toit, t, MAT.ENDUIT, 0.3)
      m.quad([-w / 2 - 0.2, 3.98, d / 2 + 0.95], [w / 2 + 0.2, 3.98, d / 2 + 0.95], [w / 2 + 0.2, 4.24, d / 2 + 0.05], [-w / 2 - 0.2, 4.24, d / 2 + 0.05], MAT.TUILE, C.toit, -w / 2)
      m.quad([w / 2 + 0.2, 3.94, d / 2 + 0.95], [-w / 2 - 0.2, 3.94, d / 2 + 0.95], [-w / 2 - 0.2, 4.2, d / 2 + 0.05], [w / 2 + 0.2, 4.2, d / 2 + 0.05], MAT.BOIS, C.boisSombre)
      a.cheminee(-g * w * 0.28, 4.12, -d * 0.2, d * 0.36 + 0.4)
    }
    // un drap mis à l'air et un pot sur le balcon
    drap(m, g * w * 0.1 + 0.275, 2.92, d / 2 + 0.72, 0.62, 0.56 + manie(22, 3) * 0.07, meler(volet, P.creme, 0.55), manie(21, 2) ? P.rouge : P.creme)
    a.amphore(-g * w * 0.36, d / 2 + 0.4, 0.6, 2.31)
    garnir(0, 2.15)
    garnir(2.27, 1.85)
    if (tour) combles(5.5, w + 0.16, d + 0.16, 4.2)
    combles(4.08, w, d, 2.3)
    a.fin((a) => a.dans(0, 0, 0, (g * PI) / 2, () => boulins(a, tour ? 5.7 : 4.24, w / 2 + (tour ? 0.08 : 0), P.terre)))
    for (const k of [1, 2, 3]) a.dans(0, 0, 0, (k * PI) / 2, () => abouts(a, k === 2 ? w : d, 2.02, (k === 2 ? d : w) / 2))
    terre(2.15, false)
    accueil(-g * w * 0.18, g * w * 0.24, 2.1)
    a.fin((a) => {
      const z = d / 2 + 0.72
      tapis(a.m, -g * w * 0.14, 2.92, z + 0.05, 0.56, 0.6, manie(20, 2) ? P.rouge : P.ocre, manie(20, 2) ? P.creme : P.bleu, 0.1)
      a.dans(g * w * 0.36, 2.31, d / 2 + 0.45, 0, () => pots(a, [[0, 0, 0.8], [-0.3, 0.05, 0.62]]))
      // de la terre cuite pend aux solives : la gargoulette au frais, la cage
      for (const s of [-1, 1]) {
        a.m.poutre([s * w * 0.3, 2.2, d / 2 + 0.5], [s * w * 0.3, 1.98, d / 2 + 0.5], 0.006, MAT.UNI, C.boisSombre, 3)
        vase(a.m, s * w * 0.3, 1.8, d / 2 + 0.5, 0.2, s > 0 ? 'lecythe' : 'cratere', C.argile, C.noir)
      }
      if (tour) a.dans(0, 5.57 - 0.14, 0, 0, () => { for (const s of [-1, 1]) for (let i = 0; i < 2; i++) a.m.sphere(s * (w * 0.2 + i * 0.13), 0.06, d / 2 + 0.12, 0.062, MAT.UNI, [134, 108, 80], 7, 0.05) })
    })
  }
}
/** une lampe pendue, et sa flamme qui n'éclaire qu'elle-même */
function suspensionAllumee(a: Atelier, x: number, y: number, z: number, l: number, k = 1): void {
  const [u, v, w] = suspension(a.m, x, y, z, l, k)
  a.flamme(u, v, w, 0.13 * k, 0)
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
        a.dans(0, 2.95, 0, 0, () => a.portique(7.7, 2.4, 2.15, 6, false, 0, true, 0, true))
        for (let i = 0; i < 5; i++) {
          const x = -3.6 + 0.72 + i * 1.44
          m.boite(x, 3.75, 1.02, 1.12, 0.08, 0.14, MAT.MARBRE, P.marbre, true)
          for (let k = 0; k < 5; k++) m.galbe(x - 0.42 + k * 0.21, 3.17, 1.02, [[0.05, 0], [0.03, 0.12], [0.055, 0.3], [0.03, 0.5], [0.05, 0.58]], 7, MAT.MARBRE, P.marbre, 1, 2)
        }
        // des boucliers pris à l'ennemi, cloués à l'architrave
        for (const [i, u] of [-3.5, -2.35, -0.95, 0.95, 2.35, 3.5].entries()) m.dans(u, 2.42, 1.38, 0, () => ecu(m, 0.2, 'nu', i % 2 ? null : P.rouge, 18))
      }
      if (n >= 3) habiter(a, n)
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
        conseil(a)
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
      // des mufles de lion crachent l'eau dans la vasque, deux par face du dé
      for (let i = 0; i < 8; i++) a.dans(0, 0, 1.6, (Math.floor(i / 2) * PI) / 2, () => {
        const x = i % 2 ? 0.34 : -0.34
        a.fin((a) => masque(a.m, 'lion', [x, 0.71, 0.655], 0.075, 0, 1, MAT.BRONZE, [196, 146, 74]))
        tube(m, Array.from({ length: 6 }, (_, k): V3 => [x, 0.675 - k * k * 0.0044, 0.7 + k * 0.085]), (u) => 0.011 + 0.01 * u, 5, 8, MAT.BRONZE, [176, 204, 210])
      })
      m.boite(0, 0.3, 1.6, 1.3, 0.5, 1.3, MAT.MARBRE, P.marbre)
      moulure(m, 0, 0.3, 1.6, 1.3, 1.3, [[0.1, 0.2], [0.1, 0.27], [0.06, 0.29], [0.02, 0.3], [0, 0.32]], MAT.MARBRE, P.marbre)
      a.dans(0, 0, 1.6, 0, () => a.fin(margelle))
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

/** les couleurs d'un peintre de fresques : à plat, cernées de brun, une par figure */
const peindre = (robe: Teinte): ((t: Teinte, g: number) => Teinte) => (_, g) => [[196, 140, 98] as Teinte, robe, [92, 58, 38] as Teinte, [196, 142, 66] as Teinte, [216, 172, 88] as Teinte, P.rouge, [120, 84, 50] as Teinte][g] ?? robe
/** ce que les figures d'une paroi racontent : modèle, place, lacet, robe */
type Scene = [Modele, number, number, Teinte][]
/** un tableau peint à même l'enduit, face à +Z : le fond, sa grecque, puis les figures écrasées dans la chaux */
function fresque(a: Atelier, x: number, y: number, z: number, w: number, h: number, fond: Teinte, s: Scene): void {
  const { m } = a
  m.boite(x, y, z, w, h, 0.01, MAT.ENDUIT, fond)
  m.boite(x, y + 0.13, z, w, 0.05, 0.016, MAT.ENDUIT, nuancer(P.terre, 0.8))
  grecque(m, x - w / 2 + 0.02, x + w / 2 - 0.02, y + h - 0.115, z + 0.008, 0.095, P.rouge)
  postes(m, x - w / 2 + 0.02, x + w / 2 - 0.02, y + 0.015, z + 0.008, 0.095, P.bleu)
  for (const u of [-1, 1]) m.boite(x + (u * w) / 2, y, z, 0.035, h, 0.03, MAT.ENDUIT, P.rouge)
  const k = (h - 0.36) / 1.24
  for (const [q, u, l, t] of s) couler(m, moulage(q, 0), x + u, y + 0.18, z + 0.016, l, k, PEINTURE, 0.03, peindre(t))
}
/** la chaux ne brille pas, même sur un bouclier */
const PEINTURE = Object.fromEntries(Object.entries(ALLIAGES.marbre).map(([k, [, t, r]]) => [k, [MAT.UNI, t, Math.min(1.3, r * 1.4)]])) as typeof ALLIAGES.marbre

/**
 * La stoa n'est pas un décor : on y plaide, on y lit, on y attend la fraîcheur.
 * Ses murs content la guerre, ses bancs gardent la trace de ceux qui viennent de
 * se lever. Repère du portique : 8 × 2,7, la rue du temple passe en son milieu.
 */
function habiter(a: Atelier, n: number): void {
  const haut = n >= 4
  a.fin((a) => {
    const { m } = a
    const f = -1.1
    const [bleu, ocre]: Teinte[] = [[74, 104, 122], [206, 176, 122]]
    fresque(a, -2.62, 1.26, f, 2.5, 1.18, bleu, [['charge', -0.86, 0.95, P.rouge], ['estoc', -0.2, 1.15, P.creme], ['genou', 0.72, -1, P.ocre]])
    fresque(a, 2.62, 1.26, f, 2.5, 1.18, ocre, [['egide', -0.78, 0.7, P.bleu], ['orante', 0, -0.25, P.creme], ['orante', 0.5, -0.4, P.rouge], ['orante', 0.95, -0.5, P.vert]])
    // au-dessus du passage, trois écus voués ; aux murs de côté, un grand
    for (const [i, x] of [-0.72, 0, 0.72].entries()) m.dans(x, 2.53, f + 0.06, 0, () => ecu(m, 0.17, (['soleil', 'chouette', 'trident'] as Blason[])[i], i === 1 ? P.creme : P.bleu, 20))
    for (const s of [-1, 1]) a.dans(s * 3.76, 1.72, -0.3, (-s * PI) / 2, () => {
      ecu(m, 0.36, s > 0 ? 'gorgone' : 'taureau', s > 0 ? null : P.rouge, 30)
      for (const u of [-1, 1]) m.poutre([u * 0.55, -0.75, 0.02], [-u * 0.4, 0.72, 0.03], 0.013, MAT.BOIS, C.boisClair, 5)
    })
    for (const x of [-2.6, 0, 2.6]) suspensionAllumee(a, x, 2.62, 0.12, x ? 0.62 : 0.5, 1.15)
    // les bancs : un jeu de pions, des rouleaux dans leur corbeille, un coussin, une cruche oubliée
    const b = 0.64
    m.boite(-2.4, b, -0.86, 0.34, 0.03, 0.26, MAT.BOIS, C.boisClair)
    for (let i = 0; i < 8; i++) m.cylindre(-2.51 + (i % 4) * 0.075, b + 0.03, -0.94 + Math.floor(i / 4) * 0.13 + (i % 2) * 0.03, 0.02, 0.014, 7, MAT.UNI, i % 2 ? C.noir : P.creme)
    a.panier(2.1, -0.88, 0.95, null, b)
    for (let i = 0; i < 6; i++) rouleau(m, [2.1 + cos(i * 1.05) * 0.07, b + 0.05, -0.88 + sin(i * 1.05) * 0.07], [2.1 + cos(i * 1.05) * 0.13, b + 0.38 + (i % 3) * 0.05, -0.88 + sin(i * 1.05) * 0.12], 0.026, nuancer(C.creme, 0.86 + (i % 3) * 0.06))
    rouleau(m, [2.5, b + 0.03, -0.95], [2.86, b + 0.03, -0.84], 0.028, C.creme)
    for (const [x, t] of [[-3.3, P.rouge], [3.3, P.ocre], [-1.75, P.bleu]] as [number, Teinte][]) m.sphere(x, b + 0.05, -0.88, 0.18, MAT.TISSU, t, 9, 0.065)
    vase(m, 1.72, b, -0.86, 0.34, 'lecythe', C.argile, C.noir)
    vase(m, -2.02, b, -0.8, 0.3, 'coupe', C.argile, C.noir)
    for (const x of [-3.62, 3.62]) vase(m, x, 0.22, 0.72, 0.72, 'pithos', P.terre, P.rouge)
    // le seuil du passage, en galets de rivière : une étoile dans son cadre
    m.dans(0, 0.224, -0.25, 0, () => {
      m.boite(0, 0, 0, 2.2, 0.006, 1.5, MAT.UNI, nuancer(P.creme, 0.95))
      for (const s of [-1, 1]) {
        m.boite(0, 0.004, s * 0.68, 2.2, 0.006, 0.09, MAT.UNI, [70, 62, 56])
        m.boite(s * 1.03, 0.004, 0, 0.09, 0.006, 1.5, MAT.UNI, [70, 62, 56])
      }
      for (let i = 0; i < 8; i++) petale(m, [0, 0.008, 0], [sin(i * 0.785) * (i % 2 ? 0.4 : 0.56), 0.008, cos(i * 0.785) * (i % 2 ? 0.4 : 0.56)], 0.19, [0, 1, 0], 0.004, MAT.UNI, i % 2 ? P.rouge : P.bleu)
    })
    if (!haut) return
    // l'étage : des tapis au garde-corps, des portes peintes au fond, des lampes
    a.dans(0, 2.95, 0, 0, () => {
      for (const [x, t, u] of [[-2.16, P.rouge, P.creme], [0.72, P.bleu, P.creme], [3.0, P.ocre, P.rouge]] as [number, Teinte, Teinte][]) tapis(m, x, 0.885, 1.105, 0.78, 0.68, t, u, 0.17)
      for (const x of [-2.4, 0, 2.4]) {
        m.boite(x, 0.22, -0.94, 0.86, 1.5, 0.05, MAT.UNI, [58, 38, 26])
        for (const s of [-1, 1]) {
          m.boite(x + s * 0.2, 0.24, -0.91, 0.36, 1.42, 0.04, MAT.BOIS, [118, 62, 40])
          for (const y of [0.34, 0.8, 1.24]) m.boite(x + s * 0.2, y, -0.885, 0.26, 0.34, 0.02, MAT.BOIS, C.bois)
          m.boite(x + s * 0.47, 0.22, -0.91, 0.1, 1.56, 0.08, MAT.MARBRE, P.marbre)
        }
        m.boite(x, 1.76, -0.9, 1.16, 0.11, 0.12, MAT.MARBRE, P.marbre, true)
        suspensionAllumee(a, x + 1.2, 2.05, 0.1, 0.42)
      }
      grecque(m, -3.55, 3.55, 1.86, -0.945, 0.13, P.rouge)
      for (const x of [-1.2, 1.2]) couler(m, moulage('orante', 0), x, 0.72, -0.94, x > 0 ? -0.4 : 0.4, 0.72, PEINTURE, 0.03, peindre(x > 0 ? P.vert : P.rouge))
      a.dans(-3.1, 0.22, 0.75, 0, () => pots(a, [[0, 0, 0.95]]))
      a.dans(2.05, 0.22, 0.78, 0, () => pots(a, [[0, 0, 0.8]]))
    })
  })
  a.dans(0, 0, 0, PI, () => a.fin((a) => {
    const { m } = a
    // côté rue, on affiche : décrets peints, une fontaine à boire pour les ânes, l'enduit rapiécé
    for (const s of [-1, 1]) {
      m.boite(s * 2.05, 1.05, 1.36, 0.42, 0.56, 0.03, MAT.BOIS, C.boisClair)
      m.boite(s * 2.05, 1.09, 1.375, 0.36, 0.48, 0.02, MAT.ENDUIT, P.creme)
      lignes(m, s * 2.05, 1.5, 1.389, 0.3, 7, 0.056, s > 0 ? P.rouge : C.noir)
      tache(a, s * 3.2, 1.1, 1.352, 0.3, 0.22, s > 0, nuancer(P.sable, 1.12), m.rnd)
    }
    vase(m, 3.42, 0, 1.75, 0.7, 'pithos', P.terre, C.boisSombre)
    vase(m, 2.98, 0, 1.68, 0.5, 'pithos', C.argile, C.boisSombre)
  }))
}

/** le bouleutérion : le côté et le dos sont des façades comme les autres, et l'on y dépose les serments */
function conseil(a: Atelier): void {
  const { m } = a
  const y = 0.52
  const h = 2.78
  const t = nuancer(C.pierreClaire, 1.04)
  const ante = (x: number, z: number) => {
    m.boite(x, y, z, 0.34, h, 0.1, MAT.PIERRE, t)
    a.fin(({ m }) => {
      moulure(m, x, y, z, 0.34, 0.1, [[0.05, 0], [0.05, 0.12], [0.02, 0.16], [0, 0.17]], MAT.PIERRE, t, 11)
      moulure(m, x, y + h - 0.22, z, 0.34, 0.1, [[0, 0], [0.025, 0.02], [0.025, 0.06], [0.06, 0.13], [0.06, 0.22]], MAT.PIERRE, t, 11)
    })
  }
  for (const s of [-1, 1]) a.dans(s * 1.8, 0, -0.63, (s * PI) / 2, () => {
    for (const x of [-1.08, 1.08]) ante(x, 0.05)
    m.boite(0, 1.62, 0.02, 1.84, 0.09, 0.09, MAT.PIERRE, t, true)
  })
  // le dos : une fausse porte de marbre où l'on scelle les traités
  a.dans(0, 0, -1.88, PI, () => {
    for (const x of [-1.6, -0.62, 0.62, 1.6]) ante(x, 0.05)
    m.boite(0, 0.52, 0.02, 0.8, 1.9, 0.05, MAT.MARBRE, nuancer(P.marbre, 0.9))
    moulure(m, 0, 2.42, 0.03, 0.86, 0.06, cimaise(0.12, 0.14), MAT.MARBRE, P.marbre, 11)
    for (const s of [-1, 1]) m.dans(s * 1.11, 1.95, 0.01, 0, () => ecu(m, 0.3, s > 0 ? 'chouette' : 'lambda', s > 0 ? P.bleu : P.rouge, 26))
    a.fin((a) => {
      graver(a.m, 0, 2.26, 0.048, 0.06, ['ΟΡΚΟΣ', 'ΤΡΩΩΝ', 'ΚΑΙ ΛΥΚΙΩΝ'], P.rouge)
      lignes(a.m, 0, 1.78, 0.048, 0.62, 12, 0.085, nuancer(P.rouge, 0.85))
      for (const s of [-1, 1]) {
        guirlande(a.m, [s * 1.4, 1.42, 0.05], [s * 0.82, 1.42, 0.05], 0.14, 0.05, P.feuille, C.rouge, 14)
        vase(a.m, s * 1.1, 0.26, 0.16, 0.62, 'cratere', C.argile, C.noir)
      }
    })
  })
  a.fin((a) => {
    const { m } = a
    // les vantaux de bronze : caissons, clous, et deux gueules qui tiennent l'anneau
    for (const s of [-1, 1]) {
      const x = s * 0.25
      m.boite(x, y + 0.03, 0.545, 0.485, 1.99, 0.035, MAT.BRONZE, [138, 92, 46])
      for (const [v, k] of [[0.14, 0.42], [0.66, 0.36], [1.36, 0.5]]) {
        m.boite(x, y + v, 0.57, 0.36, k, 0.02, MAT.BRONZE, [112, 74, 38], true)
        moulure(m, x, y + v, 0.565, 0.34, 0.02, [[0.02, 0], [0.02, 0.02], [0, 0.03]], MAT.BRONZE, C.bronze, 1)
        rosace(m, x, y + v + k / 2, 0.582, Math.min(0.13, k * 0.3), 8, MAT.BRONZE, C.bronze)
      }
      masque(m, 'lion', [x, y + 1.17, 0.58], 0.075, 0, 1)
      tube(m, Array.from({ length: 9 }, (_, i): V3 => [x + sin(i * 0.785) * 0.055, y + 1.1 + cos(i * 0.785) * 0.055, 0.625]), () => 0.008, 4, 12, MAT.BRONZE, C.or)
    }
    guirlande(m, [-0.6, 2.72, 0.7], [0.6, 2.72, 0.7], 0.12, 0.06, P.feuille, C.rouge, 18)
    for (const s of [-1, 1]) {
      suspensionAllumee(a, s * 1.24, 3.24, 1.1, 0.5)
      m.dans(s * 1.25, 2.05, 0.63, 0, () => ecu(m, 0.3, s > 0 ? 'soleil' : 'trident', s > 0 ? P.rouge : P.bleu, 26))
      m.sphere(s * 1.25, 0.93, 0.95, 0.2, MAT.TISSU, s > 0 ? P.rouge : P.ocre, 9, 0.06)
    }
  })
}

/** la vasque de près : les vagues peintes du rebord, les ronds dans l'eau, les pièces au fond */
function margelle(a: Atelier): void {
  const { m } = a
  const nb = 22
  for (let i = 0; i < nb; i++) m.dans(0, 0, 0, (i / nb) * 2 * PI, () => postes(m, -0.234, 0.234, 0.385, 1.652, 0.15, P.bleu))
  for (let i = 0; i < 8; i++) {
    const b = (Math.floor(i / 2) * PI) / 2 + (i % 2 ? 0.292 : -0.292)
    for (const [q, k] of [[0.09, 0.9], [0.17, 0.6]]) for (let j = 0; j < 14; j++) {
      const p = (u: number, r: number): V3 => [sin(b) * 1.18 + sin(u) * r, 0.566, cos(b) * 1.18 + cos(u) * r]
      const [u, v] = [j * 0.4488, (j + 1) * 0.4488]
      m.quad(p(u, q + 0.018), p(v, q + 0.018), p(v, q), p(u, q), MAT.BRONZE, nuancer([150, 190, 200], k))
    }
  }
  // ce que l'on pose sur le bord en puisant : deux hydries, un linge, une couronne oubliée
  vase(m, 1.22, 0.7, 1.06, 0.42, 'cratere', C.argile, C.noir)
  vase(m, -1.5, 0.7, 0.6, 0.44, 'lecythe', C.creme, P.rouge)
  m.dans(-1.13, 0.7, 1.13, -PI / 4, () => tapis(m, 0, 0.004, 0.17, 0.32, 0.3, P.creme, P.bleu, 0.24))
  // aux quatre angles du dé, une palmette de bronze
  for (let k = 0; k < 4; k++) m.dans(0, 0, 0, (k * PI) / 2 + PI / 4, () => palmette(m, 0, 0.72, 0.9, 0.22, MAT.BRONZE, C.or, C.bronze))
}

/** une dalle dressée, gravée de lignes, à fronton si la cité a ses tailleurs */
export function stele(a: Atelier, belle: boolean): void {
  const { m } = a
  if (!belle) {
    bloc(m, 0, 0, 0, 0.34, 0.22, [150, 140, 120])
    m.boite(0, 0, 0, 0.55, 1.15, 0.18, MAT.ROCHE, C.pierre)
    for (let i = 0; i < 7; i++) m.boite(-0.02 + (i % 3) * 0.02, 1.02 - i * 0.1, 0.092, 0.42 - (i % 4) * 0.05, 0.02, 0.012, MAT.UNI, C.boisSombre)
    return
  }
  const t = P.marbre
  m.boite(0, 0, 0, 0.9, 0.2, 0.5, MAT.PIERRE, C.pierre)
  moulure(m, 0, 0.2, 0, 0.62, 0.17, [[0.1, 0], [0.1, 0.05], [0.07, 0.07], [0.02, 0.08], [0.02, 0.1], [0, 0.12]], MAT.MARBRE, t)
  m.boite(0, 0.2, 0, 0.62, 1.2, 0.17, MAT.MARBRE, t)
  moulure(m, 0, 1.36, 0, 0.62, 0.17, [[0, 0], [0.02, 0.01], [0.02, 0.03], [0.05, 0.06], [0.06, 0.1], [0.06, 0.12], [0, 0.12]], MAT.MARBRE, t)
  // le couronnement : une palmette entre deux rampants
  for (const s of [-1, 1]) {
    const [p, q]: [V3, V3] = [[s * 0.37, 1.47, 0], [0, 1.66, 0]]
    m.poutre(p, q, 0.028, MAT.MARBRE, t, 5)
    m.quad(...((s > 0 ? [[0, 1.48, 0.05], [0.33, 1.48, 0.05], [0, 1.65, 0.05], [0, 1.65, 0.05]] : [[-0.33, 1.48, 0.05], [0, 1.48, 0.05], [0, 1.65, 0.05], [0, 1.65, 0.05]]) as [V3, V3, V3, V3]), MAT.MARBRE, nuancer(P.bleu, 1.05))
    m.quad(...((s > 0 ? [[0.33, 1.48, -0.05], [0, 1.48, -0.05], [0, 1.65, -0.05], [0, 1.65, -0.05]] : [[0, 1.48, -0.05], [-0.33, 1.48, -0.05], [0, 1.65, -0.05], [0, 1.65, -0.05]]) as [V3, V3, V3, V3]), MAT.MARBRE, t)
  }
  palmette(m, 0, 1.64, 0, 0.28, MAT.MARBRE, nuancer(t, 1.03), nuancer(P.rouge, 1.2), 7)
  // un relief en tête, le texte dessous
  m.boite(0, 0.98, 0.084, 0.5, 0.36, 0.006, MAT.ENDUIT, nuancer(P.bleu, 0.9))
  lignes(m, 0, 0.72, 0.0885, 0.5, 6, 0.066, P.rouge)
  a.fin((a) => {
    for (const [q, x, l, k] of [['orante', -0.1, 0.9, 0.262], ['egide', 0.12, -0.7, 0.25]] as [Modele, number, number, number][]) couler(a.m, moulage(q, 0), x, 0.99, 0.092, l, k, ALLIAGES.marbre, 0.3)
    graver(a.m, 0, 0.93, 0.0895, 0.058, ['ΝΟΜΟΙ'], P.rouge)
    laurier(a.m, 0, 0.9, -0.09, 0.2, MAT.MARBRE, nuancer(t, 0.95))
  })
}

/**
 * La cella n'est plus une boîte : orthostates, antes et bandeau dehors ; dedans,
 * un plafond à caissons, des écus aux murs et la table des offrandes.
 */
function sanctuaire(a: Atelier, n: number, cw: number, cl: number, y0: number, H: number, pw: number, ph: number, mt: number, t: Teinte): void {
  a.fin((a) => {
    const { m } = a
    moulure(m, 0, y0, 0, cw, cl, [[0.09, 0], [0.09, 0.1], [0.03, 0.17], [0, 0.2]], mt, t, 14)
    for (const s of [-1, 1]) for (const [z, f] of [[cl / 2 + 0.03, 0], [-cl / 2 - 0.03, PI]]) a.dans(s * (cw / 2 - 0.2), 0, z, f, () => {
      // une ante à chaque angle, son chapiteau et sa base
      m.boite(0, y0, 0, 0.42, H - 0.1, 0.1, mt, nuancer(t, 1.03))
      moulure(m, 0, y0, 0, 0.42, 0.1, [[0.06, 0], [0.06, 0.12], [0, 0.2]], mt, t, 11)
      moulure(m, 0, y0 + H - 0.36, 0, 0.42, 0.1, [[0, 0], [0.03, 0.07], [0.08, 0.16], [0.08, 0.26]], mt, t, 11)
    })
    moulure(m, 0, y0 + ph + 0.24, cl / 2 + 0.05, pw + 0.62, 0.2, cimaise(0.13, 0.13), MAT.MARBRE, P.marbre, 11)
    moulure(m, 0, y0, 0, cw, cl, [[0, 0.68], [0.035, 0.7], [0.035, 0.76], [0, 0.78]], mt, t, 14)
    moulure(m, 0, y0 + H - 0.34, 0, cw, cl, [[0, 0], [0.03, 0.01], [0.03, 0.05], [0.02, 0.06]], mt, t)
    moulure(m, 0, y0 + H - 0.1, 0, cw, cl, [[0.02, 0], [0.05, 0.03], [0.1, 0.1]], mt, t)
    // la frise peinte sous le plafond du péristyle
    for (let k = 0; k < 4; k++) {
      const [l, p] = k % 2 ? [cl, cw] : [cw, cl]
      a.dans(0, 0, 0, (k * PI) / 2, () => {
        m.boite(0, y0 + H - 0.29, p / 2, l, 0.19, 0.012, MAT.ENDUIT, P.bleu)
        grecque(m, -l / 2 + 0.05, l / 2 - 0.05, y0 + H - 0.265, p / 2 + 0.009, 0.14, P.creme)
      })
    }
    for (const s of [-1, 1]) {
      a.m.dans(s * (pw / 2 + 0.52), y0 + 2.15, cl / 2 + 0.01, 0, () => ecu(m, 0.3, s > 0 ? 'gorgone' : 'chouette', s > 0 ? null : P.bleu, 28))
      guirlande(m, [s * pw * 0.5, y0 + ph + 0.02, cl / 2 + 0.17], [s * 0.02, y0 + ph + 0.02, cl / 2 + 0.17], 0.12, 0.06, P.feuille, C.rouge, 14)
      // dedans, au long des murs : les dépouilles dans leurs panneaux peints, et des lampes au bout de leurs chaînes
      a.dans(s * (cw / 2 - 0.235), y0, 0, (-s * PI) / 2, () => {
        const l = cl - 0.6
        grecque(m, -l / 2, l / 2, H - 0.5, 0.012, 0.2, P.bleu)
        postes(m, -l / 2, l / 2, 1.24, 0.012, 0.13, P.rouge)
        for (let i = 0; i < 4; i++) for (const [w, h, u, v] of [[0.03, H - 2.14, -1, 0], [0.03, H - 2.14, 1, 0], [cl * 0.2 - 0.14, 0.03, 0, 0], [cl * 0.2 - 0.14, 0.03, 0, H - 2.14]]) m.boite(s * cl * (0.24 - i * 0.2) + (u * (cl * 0.2 - 0.17)) / 2, 1.48 + v, 0.008, w, h, 0.006, MAT.ENDUIT, P.rouge)
      })
      for (let i = 0; i < 3; i++) a.dans(s * (cw / 2 - 0.24), y0 + 2, cl * (0.24 - i * 0.2), (-s * PI) / 2, () => ecu(m, 0.3, (['soleil', 'lambda', 'taureau'] as Blason[])[i], [P.bleu, P.creme, P.rouge][i], 24))
      suspensionAllumee(a, s * 0.85, y0 + H - 0.14, cl * 0.1, H * 0.34, 1.3)
      // les flancs, sous le péristyle : d'un côté la guerre, de l'autre la procession qui rend grâce
      a.dans(0, 0, 0, (s * PI) / 2, () => {
        fresque(a, 0, y0 + 1.12, cw / 2, 3.5, 1.72, s > 0 ? [74, 104, 122] : [206, 176, 122], s > 0
          ? [['charge', -1.25, 0.95, P.rouge], ['estoc', -0.45, 1.15, P.creme], ['genou', 0.5, -1, P.ocre], ['charge', 1.2, -0.9, P.bleu]]
          : [['egide', -1.25, 0.7, P.bleu], ['orante', -0.35, -0.35, P.creme], ['orante', 0.25, -0.5, P.rouge], ['orante', 0.8, -0.4, P.vert], ['orante', 1.35, -0.55, P.creme]])
        for (const u of [-1, 1]) {
          m.dans(u * 2.45, y0 + 2, cw / 2 + 0.01, 0, () => ecu(m, 0.34, u * s > 0 ? 'soleil' : 'trident', u * s > 0 ? P.bleu : P.rouge, 26))
          guirlande(m, [u * 2.05, y0 + 2.6, cw / 2 + 0.03], [u * 2.85, y0 + 2.6, cw / 2 + 0.03], 0.13, 0.05, P.feuille, C.rouge, 14)
        }
      })
    }
    const nx = 5
    const nz = Math.round((cl / cw) * nx)
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const [x, z] = [(-0.5 + (i + 0.5) / nx) * (cw - 0.5), (-0.5 + (j + 0.5) / nz) * (cl - 0.5)]
      m.boite(x, y0 + H - 0.135, z, 0.62, 0.02, 0.62, MAT.UNI, (i + j) % 2 ? nuancer(P.bleu, 0.8) : nuancer(P.rouge, 0.8), true)
      m.sphere(x, y0 + H - 0.14, z, 0.06, MAT.BRONZE, C.or, 6, 0.03)
    }
    // derrière la déesse, le mur se tait : une couronne d'or, un cadre, la grecque qui fait le tour
    m.dans(0, y0, -cl / 2 + 0.24, 0, () => {
      grecque(m, -cw / 2 + 0.28, cw / 2 - 0.28, H - 0.5, 0.008, 0.2, P.bleu)
      postes(m, -cw / 2 + 0.28, cw / 2 - 0.28, 1.24, 0.008, 0.13, P.rouge)
      for (const [w, h, x, y] of [[0.03, H - 2.14, -cw * 0.4, 1.48], [0.03, H - 2.14, cw * 0.4, 1.48], [cw * 0.8, 0.03, 0, 1.48], [cw * 0.8, 0.03, 0, H - 0.66]]) m.boite(x, y, 0.004, w, h, 0.006, MAT.ENDUIT, P.rouge)
      laurier(m, 0, H * 0.72, 0.03, 0.42, MAT.BRONZE, C.or)
    })
    // la table des offrandes, devant la déesse
    const zt = -cl / 2 + 2.35
    m.boite(0, y0 + 0.62, zt, 1.1, 0.07, 0.5, MAT.MARBRE, P.marbre, true)
    for (const s of [-1, 1]) m.boite(s * 0.4, y0, zt, 0.12, 0.62, 0.38, MAT.MARBRE, P.marbre)
    vase(m, -0.36, y0 + 0.69, zt, 0.36, 'cratere', C.or, C.bronze)
    vase(m, 0.34, y0 + 0.69, zt + 0.06, 0.34, 'coupe', C.or, C.bronze)
    vase(m, 0.06, y0 + 0.69, zt - 0.06, 0.36, 'lecythe', C.creme, P.rouge)
    for (const s of [-1, 1]) {
      m.tour(s * 0.52, y0, zt + 0.5, [[0.1, 0], [0.03, 0.05], [0.025, 0.9], [0.12, 0.98], [0.1, 1], [0, 0.99]], 8, MAT.BRONZE, C.bronze)
      a.flamme(s * 0.52, y0 + 0.98, zt + 0.5, 0.2, 0)
    }
    m.boite(0, y0 + 0.018, 0.4, pw * 0.8, 0.008, cl * 0.5, MAT.TISSU, P.rouge)
    for (const s of [-1, 1]) m.boite(s * pw * 0.36, y0 + 0.024, 0.4, 0.07, 0.006, cl * 0.5, MAT.TISSU, C.or)
    if (n < 4) return
    // le sol du pronaos : une bande de postes et une rosace
    for (let i = 0; i < 8; i++) petale(m, [0, y0 + 0.012, cl / 2 + 0.7], [sin(i * 0.785) * 0.36, y0 + 0.012, cl / 2 + 0.7 + cos(i * 0.785) * 0.36], 0.16, [0, 1, 0], 0.004, MAT.UNI, i % 2 ? P.rouge : P.bleu)
  })
}
/** l'opisthodome, au dos du temple : la grille du trésor, et ce que les cités amies ont voué. Repère retourné. */
function offrandes(a: Atelier, W: number, L: number, y0: number): void {
  const { m } = a
  const z = 7.7 / 2 + 0.01
  // une porte de bronze qui ne s'ouvre pas : elle est peinte de face, close, scellée
  m.boite(0, y0, z, 1.3, 2.7, 0.06, MAT.BRONZE, [96, 66, 36])
  for (const s of [-1, 1]) m.boite(s * 0.76, y0, z + 0.02, 0.2, 2.75, 0.14, MAT.MARBRE, P.marbre)
  moulure(m, 0, y0 + 2.75, z + 0.02, 1.72, 0.14, [[0, 0], [0.02, 0], [0.02, 0.16], [0.05, 0.18], [0.1, 0.24], [0.12, 0.3], [0.12, 0.33], [0, 0.33]], MAT.MARBRE, P.marbre, 11)
  a.fin((a) => {
    const { m } = a
    for (let i = 0; i < 9; i++) m.poutre([-0.56 + i * 0.14, y0, z + 0.07], [-0.56 + i * 0.14, y0 + 2.66, z + 0.07], 0.016, MAT.BRONZE, C.bronze, 5)
    for (const y of [0.4, 1.3, 2.2]) m.boite(0, y0 + y, z + 0.07, 1.28, 0.06, 0.05, MAT.BRONZE, C.bronze, true)
    for (const s of [-1, 1]) {
      m.dans(s * 1.45, y0 + 2.2, z + 0.02, 0, () => ecu(m, 0.36, s > 0 ? 'taureau' : 'soleil', s > 0 ? P.creme : P.rouge, 28))
      vase(m, s * 1.3, y0, z + 0.4, 0.85, 'cratere', s > 0 ? C.bronze : C.argile, C.noir)
      vase(m, s * 1.72, y0, z + 0.34, 0.6, 'pithos', P.terre, P.rouge)
      a.dans(s * 1.05, y0, z + 0.14, 0, () => { m.poutre([0, 0, 0.12], [-s * 0.1, 2, 0], 0.016, MAT.BOIS, C.boisClair, 5); m.poutre([-s * 0.1, 2, 0], [-s * 0.112, 2.24, -0.01], 0.034, MAT.BRONZE, C.bronze, 5, 0.003) })
    }
    graver(m, 0, y0 + 2.9, z + 0.115, 0.1, ['ΙΕΡΟΝ ΑΘΗΝΑΣ'], P.rouge)
    void [W, L]
  })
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
      if (n >= 3) sanctuaire(a, n, cw, cl, y0, H, pw, ph, mt, t)
      m.boite(0, y0, 0, cw - 0.4, 0.015, cl - 0.4, MAT.PIERRE, P.sable)
      // les vantaux de bronze restent ouverts sur la pénombre
      for (const s of [-1, 1]) {
        a.dans((s * pw) / 2, y0, cl / 2 - ep, s * 1.85, () => {
          const x = (-s * pw) / 4
          m.boite(x, 0, 0, pw / 2, ph, 0.07, n === 2 ? MAT.BOIS : MAT.BRONZE, n === 2 ? C.bois : [128, 88, 46])
          for (let i = 0; i < 4; i++) for (const e of [-1, 1]) m.boite(x, 0.14 + i * ph * 0.24, e * 0.04, pw * 0.36, ph * 0.19, 0.02, n === 2 ? MAT.BOIS : MAT.BRONZE, n === 2 ? C.boisClair : C.bronze, true)
          // des clous à tête ronde, un mufle qui tient l'anneau
          if (n >= 3) a.fin((a) => {
            for (const e of [-1, 1]) {
              for (let i = 0; i < 5; i++) for (const u of [-0.2, 0, 0.2]) a.m.sphere(x + u * pw, 0.07 + i * ph * 0.24, e * 0.04, 0.022, MAT.BRONZE, C.or, 6)
              masque(a.m, 'lion', [x, ph * 0.47, e * 0.055], 0.075, e > 0 ? 0 : PI, 1)
              tube(a.m, Array.from({ length: 9 }, (_, i): V3 => [x + sin(i * 0.785) * 0.06, ph * 0.47 - 0.075 + cos(i * 0.785) * 0.06, e * 0.1]), () => 0.009, 4, 12, MAT.BRONZE, C.or)
            }
          })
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
    if (n >= 3) {
      moulure(m, 0, 0.16, za, 1.9, 1, [[0.1, 0], [0.1, 0.05], [0.07, 0.07], [0.03, 0.09], [0.02, 0.12], [0, 0.14]], MAT.MARBRE, P.marbre)
      moulure(m, 0, 0.78, za, 1.9, 1, [[0, 0], [0.02, 0.01], [0.03, 0.04], [0.08, 0.08], [0.1, 0.12]], MAT.MARBRE, P.marbre)
      a.dans(0, 0, za, 0, () => a.fin((a) => {
        // les crânes des bœufs offerts regardent entre les festons ; les dons du matin attendent sur la table
        for (const f of [0, PI]) a.dans(0, 0, 0, f, () => { for (const x of [-0.24, 0.24]) bucrane(a.m, x, 0.62, 0.5, 0.17, P.creme) })
        for (const s of [-1, 1]) a.dans(0, 0, 0, (s * PI) / 2, () => laurier(a.m, 0, 0.55, 0.955, 0.2, MAT.BRONZE, C.or))
        vase(a.m, -0.68, 1.06, 0.22, 0.34, 'coupe', C.or, C.bronze)
        vase(a.m, 0.66, 1.06, -0.12, 0.4, 'lecythe', C.creme, P.rouge)
        vase(a.m, 0.76, 1.06, 0.3, 0.3, 'coupe', C.argile, C.noir)
        for (let i = 0; i < 5; i++) a.m.sphere(-0.62 + (i % 3) * 0.085, 1.09 + (i > 2 ? 0.05 : 0), -0.24 + (i % 2) * 0.05, 0.045, MAT.UNI, i % 2 ? [186, 130, 54] : [146, 46, 38], 7)
        for (let i = 0; i < 6; i++) petale(a.m, [0.42 + i * 0.03, 1.07, 0.42], [0.36 + i * 0.05, 1.075, 0.66], 0.05, [0, 1, 0], 0.012, MAT.UNI, nuancer(P.feuille, 0.7 + (i % 3) * 0.2))
      }))
    }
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
      if (n === 4) a.dans(0, 0, 0, PI, () => offrandes(a, W, L, y0))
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
    // un drap plié sur la corde, ou une tunique pendue par les épaules ; chacun ses plis, que le vent reprend
    const tunique = (i + nb) % 3 === 1
    const [N, J] = [9, tunique ? 5 : 4]
    const [fx, fz] = [(q[2] - p[2]) / l, -(q[0] - p[0]) / l]
    const base = m.n
    const pli = (k: number) => sin(k * 1.45 + i * 2.1) * 0.6 + sin(k * 0.8 + i) * 0.4
    for (let j = 0; j <= J; j++) for (let k = 0; k <= N; k++) {
      const v = j / J
      // les manches s'arrêtent tôt, puis le corps s'évase jusqu'à l'ourlet
      const large = tunique ? (j < 2 ? 1.25 : 0.72 + 0.2 * v) : 1 - 0.05 * v
      const c = en(u0 + w * (0.5 + (k / N - 0.5) * large))
      const e = pli(k) * 0.05 * v
      const y = c[1] - h * (v + (v > 0.9 ? 0.05 * sin(k * 0.9 + i * 1.7) : 0))
      const d = (pli(k + 0.5) - pli(k - 0.5)) * 0.85 * v
      m.sommet([c[0] + fx * e, y, c[2] + fz * e], norm([-fx - fz * d, 0.02, -fz + fx * d]), nuancer(j === J && !tunique ? meler(t, P.creme, 0.5) : t, 0.88 + 0.14 * pli(k) * v + (v > 0.12 ? 0.04 : -0.08)), (k * w * l) / N, h * v, MAT.TISSU, Math.round(190 * v))
      if (j && k) { const o = base + j * (N + 1) + k; m.idx.push(o, o - N - 1, o - N - 2, o, o - N - 2, o - 1) }
    }
    for (const k of [0.06, 0.94]) {
      const c = en(u0 + w * k)
      m.boite(c[0], c[1] - 0.035, c[2], 0.016, 0.07, 0.03, MAT.BOIS, C.boisClair, true)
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

/** ce que les compagnies peignent sur leurs écus */
const ECUS: [Blason, Teinte | null][] = [['soleil', P.rouge], ['gorgone', null], ['chouette', P.bleu], ['taureau', P.creme], ['lambda', P.rouge], ['trident', P.bleu]]
/** le râtelier : lances debout, boucliers pendus au front, casques et glaives à leurs chevilles */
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
  for (let i = 0; i < boucliers; i++) m.dans(-l / 2 + ((i + 0.5) * l) / boucliers, 0.74, 0.27, 0, () => ecu(m, 0.33, ...ECUS[i % ECUS.length], 26))
  a.fin((a) => {
    const { m } = a
    for (let i = 0; i < nb; i++) {
      const x = -l / 2 + 0.35 + i * 0.3
      // la douille ligaturée et la poignée de cuir
      m.poutre([x + 0.014, 0.92, 0.062], [x + 0.018, 1.12, 0.032], 0.024, MAT.UNI, C.boisSombre, 6)
      if (i % 2 === 0) m.poutre([x + 0.03, 1.95, -0.088], [x + 0.032, 2.05, -0.1], 0.026, MAT.UNI, C.rouge, 6)
    }
    for (let i = 0; i < boucliers - 1; i++) a.dans(-l / 2 + ((i + 1) * l) / boucliers, 1.3, 0.07, 0, () => (i % 2 ? glaive(a) : heaume(a)))
    // au pied, ce qu'il faut pour fourbir : le seau, le chiffon, les jambières
    m.tour(l / 2 + 0.32, 0, 0.12, [[0.1, 0], [0.13, 0.22], [0.115, 0.22], [0.1, 0.05], [0, 0.05]], 10, MAT.BOIS, C.boisClair)
    for (const s of [-1, 1]) m.galbe(-l / 2 - 0.3 + s * 0.09, 0, 0.1, [[0.05, 0], [0.045, 0.1], [0.062, 0.26], [0.05, 0.38], [0.055, 0.42]], 8, MAT.BRONZE, C.bronze, 1, 1)
  })
}
/** un casque corinthien pendu à sa cheville : calotte, joues, nasal, cimier */
function heaume(a: Atelier, k = 1, t: Teinte = C.bronze, crin: Teinte = P.rouge): void {
  const { m } = a
  m.dans(0, -0.1, 0.02, 0, () => {
    m.sphere(0, 0.05, 0, 0.1, MAT.BRONZE, t, 12, 0.11)
    m.tour(0, -0.02, 0, [[0.106, 0], [0.112, 0.012], [0.106, 0.024]], 14, MAT.BRONZE, nuancer(t, 1.2))
    for (const s of [-1, 1]) m.quad(...((s > 0 ? [[0.03, -0.15, 0.085], [0.098, -0.09, 0.03], [0.102, 0, 0.03], [0.034, 0, 0.1]] : [[-0.098, -0.09, 0.03], [-0.03, -0.15, 0.085], [-0.034, 0, 0.1], [-0.102, 0, 0.03]]) as [V3, V3, V3, V3]), MAT.BRONZE, nuancer(t, 0.92))
    m.poutre([0, 0.03, 0.1], [0, -0.07, 0.112], 0.012, MAT.BRONZE, nuancer(t, 1.15), 5, 0.008)
    for (let i = 0; i < 11; i++) {
      const b = 1.1 - i * 0.3
      petale(m, [0, 0.05 + cos(b) * 0.1, sin(b) * 0.1], [0, 0.05 + cos(b) * 0.19, sin(b) * 0.19], 0.062, [1, 0, 0], 0.012, MAT.UNI, nuancer(crin, 0.85 + (i % 2) * 0.2))
    }
  }, k)
}
/** le glaive dans son fourreau, pendu par le baudrier */
function glaive(a: Atelier): void {
  const { m } = a
  m.poutre([0, -0.02, 0.03], [0, -0.13, 0.03], 0.014, MAT.UNI, C.creme, 6)
  m.sphere(0, 0, 0.03, 0.024, MAT.BRONZE, C.or, 7)
  m.boite(0, -0.155, 0.03, 0.1, 0.022, 0.03, MAT.BRONZE, C.or, true)
  m.poutre([0, -0.155, 0.03], [0, -0.56, 0.03], 0.028, MAT.UNI, [112, 46, 34], 6, 0.018)
  for (const y of [-0.2, -0.36, -0.55]) m.poutre([0, y, 0.03], [0, y - 0.02, 0.03], 0.031, MAT.BRONZE, C.or, 6)
  for (const s of [-1, 1]) m.poutre([s * 0.02, -0.18, 0.02], [s * 0.05, 0.06, 0], 0.008, MAT.UNI, C.boisSombre, 3)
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
    m.dans(-0.4, 0.95, 0.1, 0, () => ecu(m, 0.28, ...ECUS[(i * 2 + 1) % ECUS.length], 22))
    a.fin((a) => {
      const { m } = a
      const R = m.rnd
      // la paille s'échappe des coups, la corde se dénoue, un visage au charbon
      for (let k = 0; k < 22; k++) {
        const [b, y] = [R() * 6.28, 0.6 + R() * 0.48]
        m.poutre([sin(b) * 0.19, y, cos(b) * 0.16], [sin(b + 0.3) * (0.27 + R() * 0.08), y - 0.05 + R() * 0.12, cos(b + 0.3) * (0.24 + R() * 0.06)], 0.006, MAT.CHAUME, nuancer(P.chaume, 0.9 + R() * 0.4), 3, 0.002)
      }
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) m.poutre([s * 0.44, 1.05, 0], [s * (0.52 + R() * 0.06), 1.0 + R() * 0.12, R() * 0.1 - 0.05], 0.007, MAT.CHAUME, P.chaume, 3, 0.002)
      // le sac de la tête : cousu de gros fil sur le devant, froncé au cou par une corde dont les bouts pendent
      const cou = (b: number, r: number, y: number): V3 => [sin(b) * r, y, cos(b) * r]
      for (let k = 0; k < 14; k++) m.quad(cou(k * 0.449, 0.1, 1.13), cou(k * 0.449 + 0.4, 0.1, 1.13), cou(k * 0.449 + 0.36, 0.075, 1.2), cou(k * 0.449 + 0.04, 0.075, 1.2), MAT.TISSU, nuancer(P.sable, 0.72 + (k % 2) * 0.2))
      m.tour(0, 1.185, 0, [[0.08, 0], [0.09, 0.012], [0.08, 0.024]], 12, MAT.CHAUME, C.boisSombre)
      for (const s of [-1, 1]) m.poutre([s * 0.02, 1.19, 0.085], [s * 0.05, 1.05, 0.17], 0.007, MAT.CHAUME, C.boisSombre, 4)
      if (i % 2 === 0) {
        // deux bandes de lin serrent la bourre, le nœud sur la tempe
        for (const [e, y] of [[0.05, 1.27], [-0.06, 1.35]]) for (let k = 0; k < 14; k++) {
          const p = (b: number, u: number): V3 => {
            const q = y + u + e * sin(b) - 1.32
            const r = 0.134 * Math.sqrt(Math.max(0.05, 1 - (q / 0.155) ** 2))
            return [sin(b) * r, 1.32 + q, cos(b) * r]
          }
          m.quad(p(k * 0.449, 0), p(k * 0.449 + 0.46, 0), p(k * 0.449 + 0.46, 0.034), p(k * 0.449, 0.034), MAT.TISSU, nuancer(P.terre, 0.86 + (k % 3) * 0.07))
        }
        for (const s of [-1, 1]) petale(m, [0.115, 1.35, 0.075], [0.16 + s * 0.02, 1.27 - s * 0.03, 0.09], 0.035, [0.6, 0, 0.8], 0.01, MAT.TISSU, P.terre)
      }
      for (let k = 0; k < 3; k++) m.quad([0.03 + k * 0.05, 0.72 + k * 0.06, 0.196], [0.045 + k * 0.05, 0.72 + k * 0.06, 0.196], [0.11 + k * 0.03, 0.9 + k * 0.03, 0.194], [0.1 + k * 0.03, 0.9 + k * 0.03, 0.194], MAT.UNI, [70, 52, 34])
      if (i % 2) for (let k = 0; k < 7; k++) petale(m, [0, 1.36 + cos(1 - k * 0.42) * 0.12, sin(1 - k * 0.42) * 0.13], [0, 1.36 + cos(1 - k * 0.42) * 0.22, sin(1 - k * 0.42) * 0.23], 0.09, [1, 0, 0], 0.014, MAT.UNI, nuancer(P.rouge, 0.85 + (k % 2) * 0.2))
      m.poutre([0.4, 1.06, 0.05], [0.44, 0.56, 0.2], 0.02, MAT.BOIS, C.boisClair, 5)
    })
  })
}
/** le trophée : l'armure d'un vaincu sur un tronc */
function trophee(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 1.2, 0.3, 1.2, MAT.PIERRE, C.pierreClaire)
  m.boite(0, 0.3, 0, 0.9, 0.7, 0.9, MAT.MARBRE, P.marbre)
  moulure(m, 0, 0.3, 0, 0.9, 0.9, [[0.11, 0], [0.11, 0.05], [0.07, 0.08], [0.02, 0.1], [0, 0.13]], MAT.MARBRE, P.marbre)
  moulure(m, 0, 0.88, 0, 0.9, 0.9, [[0, 0], [0.02, 0.01], [0.03, 0.06], [0.07, 0.12]], MAT.MARBRE, P.marbre)
  m.boite(0, 1, 0, 1.04, 0.12, 1.04, MAT.MARBRE, P.marbre, true)
  m.poutre([0, 1.1, 0], [0, 3.1, 0], 0.09, MAT.BOIS, C.boisSombre, 8)
  m.poutre([-0.7, 2.45, 0], [0.7, 2.45, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  // la cuirasse : le torse d'un homme, moulé dans le bronze, et ses lanières
  m.galbe(0, 1.72, 0, [[0.24, 0], [0.22, 0.12], [0.3, 0.5], [0.27, 0.72], [0.12, 0.84]], 18, MAT.BRONZE, C.bronze, 0.7, 3)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.115, 2.26, 0.135, 0.105, MAT.BRONZE, nuancer(C.bronze, 1.05), 10, 0.085)
    for (let i = 0; i < 3; i++) m.sphere(s * 0.05, 2.1 - i * 0.085, 0.155 - i * 0.012, 0.05, MAT.BRONZE, C.bronze, 7, 0.042)
    m.quad(...((s > 0 ? [[0.14, 2.35, 0.12], [0.25, 2.33, 0.06], [0.2, 2.52, 0], [0.12, 2.54, 0]] : [[-0.25, 2.33, 0.06], [-0.14, 2.35, 0.12], [-0.12, 2.54, 0], [-0.2, 2.52, 0]]) as [V3, V3, V3, V3]), MAT.BRONZE, C.or)
  }
  m.tour(0, 1.72, 0, [[0.245, 0], [0.26, 0.02], [0.245, 0.045]], 18, MAT.BRONZE, C.or, false, 0.7)
  for (let i = 0; i < 12; i++) {
    const b = (i / 12) * 2 * PI
    m.quad([sin(b - 0.22) * 0.27, 1.5, cos(b - 0.22) * 0.2], [sin(b + 0.22) * 0.27, 1.5, cos(b + 0.22) * 0.2], [sin(b + 0.2) * 0.235, 1.73, cos(b + 0.2) * 0.165], [sin(b - 0.2) * 0.235, 1.73, cos(b - 0.2) * 0.165], MAT.UNI, i % 2 ? [116, 48, 34] : [138, 62, 42])
  }
  m.dans(0, 2.86, 0.02, 0, () => heaume(a, 1.9))
  for (const s of [-1, 1]) {
    m.dans(s * 0.64, 2.1, 0.08, s * 0.25, () => ecu(m, 0.4, s > 0 ? 'gorgone' : 'taureau', s > 0 ? null : P.rouge, 30))
    m.poutre([s * 0.75, 1.1, 0.1], [s * -0.35, 3.3, -0.1], 0.02, MAT.BOIS, C.boisClair, 5)
    m.poutre([s * -0.35, 3.3, -0.1], [s * -0.47, 3.55, -0.12], 0.045, MAT.BRONZE, C.bronze, 5, 0.004)
  }
  a.fin((a) => {
    graver(a.m, 0, 0.8, 0.452, 0.075, ['ΝΙΚΗ', 'ΤΡΩΩΝ'], P.rouge)
    for (const f of [PI / 2, PI, -PI / 2]) a.dans(0, 0, 0, f, () => laurier(a.m, 0, 0.66, 0.452, 0.17, MAT.BRONZE, C.or))
    // les cnémides posées sur la tablette
    for (const s of [-1, 1]) a.m.galbe(s * 0.34, 1.12, 0.34, [[0.05, 0], [0.045, 0.1], [0.065, 0.26], [0.05, 0.38], [0.058, 0.42]], 8, MAT.BRONZE, C.bronze, 1, 1)
  })
}

/** la caserne de pierre : bossages aux angles, écus au balcon, faisceaux d'armes ; le dos et les côtés en ont leur part */
function quartier(a: Atelier, n: number): void {
  const { m } = a
  const h = n >= 4 ? 4.76 : 2.6
  chaines(a, 5, 3.1, 0.3, h - 0.5, nuancer(C.pierreClaire, 1.03))
  // les volets des côtés et du dos, et le bandeau qui court sous l'étage
  for (const [y, k] of n >= 4 ? [[0, 2.6], [2.76, 2]] : [[0, 2.6]]) {
    const [yf, hf] = [y + k * 0.42 + 0.06, Math.min(0.62, k * 0.3) * 0.9]
    for (let i = 1; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => { for (const x of i === 2 ? [-1.2, 1.2] : [0]) volets(a, x, yf, (i % 2 ? 5 : 3.1) / 2, 0.4, hf, P.rouge, i === 2 ? [0.3, 0.8] : [0.5, 0.35]) })
  }
  a.dans(0, 0, 0, PI, () => {
    for (const x of [0, -2.05, 2.05]) contrefort(a, x, 1.55, 0.44, h * 0.62, 0.3)
    for (const s of [-1, 1]) m.dans(s * 0.62, h * 0.62, 1.56, 0, () => ecu(m, 0.3, s > 0 ? 'lambda' : 'soleil', s > 0 ? P.rouge : P.bleu, 24))
  })
  for (const s of [-1, 1]) a.dans(0, 0, 0, (s * PI) / 2, () => {
    // au pignon, au-dessus des fenêtres : l'écu de la cité sur deux lances croisées
    const y = h + 0.36
    m.dans(0, y, 2.52, 0, () => ecu(m, 0.31, s > 0 ? 'taureau' : 'gorgone', s > 0 ? P.creme : null, 28))
    for (const u of [-1, 1]) {
      m.poutre([u * 0.74, y - 0.42, 2.53], [-u * 0.36, y + 0.32, 2.55], 0.016, MAT.BOIS, C.boisClair, 5)
      m.poutre([-u * 0.36, y + 0.32, 2.55], [-u * 0.5, y + 0.415, 2.555], 0.032, MAT.BRONZE, C.bronze, 5, 0.003)
    }
  })
  // au balcon, chaque escouade pend son écu
  if (n >= 4) for (let i = 0; i < 5; i++) m.dans(-1.72 + i * 0.86, 3.06, 2.35, 0, () => ecu(m, 0.27, ...ECUS[(i + 2) % ECUS.length], 24))
  a.fin((a) => {
    const { m } = a
    const z = 1.55
    // de part et d'autre de la porte : lampes, enseigne, armes au clou, et le banc de garde
    for (const s of [-1, 1]) {
      m.poutre([s * 0.62, 2.2, z], [s * 0.62, 2.24, z + 0.3], 0.014, MAT.BRONZE, C.bronze, 5)
      suspensionAllumee(a, s * 0.62, 2.24, z + 0.3, 0.26, 0.8)
      a.dans(s * 2.28, 1.9, z + 0.02, 0, () => (s > 0 ? glaive(a) : heaume(a)))
      m.boite(s * 1.7, 0.3, z + 0.24, 1.05, 0.06, 0.3, MAT.BOIS, C.boisClair, true)
      for (const u of [-0.4, 0.4]) m.boite(s * 1.7 + u, 0, z + 0.24, 0.09, 0.3, 0.24, MAT.BOIS, C.bois)
    }
    m.sphere(1.5, 0.42, z + 0.24, 0.12, MAT.TISSU, P.rouge, 8, 0.07)
    vase(m, -1.4, 0.36, z + 0.24, 0.26, 'lecythe', C.argile, C.noir)
    graver(m, 0, 2.02, z + 0.115, 0.075, ['ΦΥΛΑΚΗ'], [84, 36, 26])
    a.dans(0, 0, 0, -PI / 2, () => bucher(a, -0.6, 2.56, 1, 0.75))
    if (n >= 4) a.dans(2.05, 2.78, 1.9, 0, () => pots(a, [[0, 0, 0.7]]))
  })
}
/** la cour de sable : un tapis de sable tassé, bordé de rondins, où l'on lit les pas du matin */
function arene(a: Atelier, n: number): void {
  const { m } = a
  const R = m.rnd
  const [rx, rz, N] = [2.35, 1.75, 34]
  const bord = (i: number, k: number): V3 => {
    const b = (i / N) * 2 * PI
    const q = (Math.abs(cos(b)) ** 3 + Math.abs(sin(b)) ** 3) ** (-1 / 3)
    return [cos(b) * rx * q * k * (1 + 0.02 * sin(i * 5.3)), 0, -sin(b) * rz * q * k * (1 + 0.02 * sin(i * 4.1))]
  }
  const sable: Teinte = [206, 178, 128]
  const A = [0.02, 0.35, 0.62, 0.86, 1]
  const base = m.n
  for (const [j, k] of A.entries()) for (let i = 0; i <= N; i++) {
    const p = bord(i % N, k)
    m.sommet([p[0], j === 4 ? -0.01 : 0.022 + 0.006 * sin(i * 2.1 + j * 1.7), p[2]], [0.05 * sin(i * 3.1 + j), 1, 0.05 * cos(i * 2.7 + j)], nuancer(sable, j === 4 ? 0.82 : 0.94 + R() * 0.1), p[0], p[2], MAT.ENDUIT)
  }
  for (let j = 0; j < A.length - 1; j++) for (let i = 0; i < N; i++) {
    const k = base + j * (N + 1) + i
    m.idx.push(k, k + N + 1, k + N + 2, k, k + N + 2, k + 1)
  }
  // les empreintes : deux par deux, en cercles autour des mannequins
  for (let i = 0; i < 64; i++) {
    const [c, b, q] = [i % 3, i * 0.74 + R() * 0.3, 0.5 + R() * 0.42]
    const [x, z] = [-1 + c * 1.25 + cos(b) * q, 0.2 + sin(b) * q * 0.9 + (i % 4 > 2 ? 0.7 : 0)]
    if (Math.abs(x) > rx - 0.2 || Math.abs(z) > rz - 0.2) continue
    m.dans(x, 0.031, z, -b + (i % 2) * 0.35, () => {
      m.tour(0, 0, 0, [[0.052, 0], [0, 0.0006]], 7, MAT.ENDUIT, nuancer(sable, 0.7), false, 1.9)
      m.tour(0, 0, -0.1, [[0.034, 0], [0, 0.0006]], 6, MAT.ENDUIT, nuancer(sable, 0.72), false, 1.2)
    })
  }
  // un coin ratissé de frais, le râteau encore dessus
  for (let i = 0; i < 9; i++) m.boite(1.35 + i * 0.075, 0.026, 1.05, 0.022, 0.006, 0.7, MAT.ENDUIT, nuancer(sable, 0.84))
  m.poutre([1.7, 0.05, 1.42], [1.95, 0.06, 0.2], 0.014, MAT.BOIS, C.boisClair, 5)
  m.poutre([1.4, 0.05, 1.42], [2, 0.05, 1.46], 0.016, MAT.BOIS, C.bois, 5)
  for (let i = 0; i < 8; i++) m.poutre([1.43 + i * 0.076, 0.05, 1.425 + i * 0.005], [1.43 + i * 0.076, 0.012, 1.44 + i * 0.005], 0.006, MAT.BOIS, C.boisSombre, 3)
  if (n >= 3) for (let i = 0; i < N; i++) if (i % 17) {
    const [p, q] = [bord(i, 1.02), bord((i + 1) % N, 1.02)]
    m.poutre([p[0], 0.02, p[2]], [q[0], 0.02, q[2]], 0.045, MAT.BOIS, nuancer(C.bois, 0.8 + (i % 4) * 0.08), 6)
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
        for (const s of [-1, 1]) m.dans(s * 0.85, 1.9, 1.57, 0, () => ecu(m, 0.31, s > 0 ? 'gorgone' : 'soleil', s > 0 ? null : P.rouge, 28))
        quartier(a, n)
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
  if (n >= 2) a.dans(1.2, 0, 2.3, 0, () => a.fin((a) => arene(a, n)))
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

/** le trépied d'un scorpion et sa réserve ; le fût pivote dessus, voir defense.ts */
function scorpion(a: Atelier): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([s * 0.42, 0, -0.45], [0, 0.75, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.poutre([0, 0, 0.7], [0, 0.75, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.cylindre(0, 0.66, 0, 0.09, 0.07, 10, MAT.BRONZE, C.bronze)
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
    habillerRedoute(a, n, 3.4, h, C.bois)
    return
  }
  const h = [0, 0, 2.1, 2.9, 3.4][n]
  const w = 6 + n * 0.7
  const mat = n >= 3 ? MAT.PIERRE : MAT.MOELLON
  const t = n >= 4 ? P.marbre : n === 3 ? C.pierreClaire : C.pierre
  // le massif : fruit à la base, cordon, puis le parapet
  m.boite(0, 0, 0, w, h, 4, mat, nuancer(t, 0.8))
  m.boite(0, h - 0.16, 0, w + 0.24, 0.16, 4.24, mat, nuancer(t, 1.04), true)
  if (n === 2) {
    // hourds de bois sur le moellon : la vieille façon, gardée pour les archers
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) m.poutre([-w / 2 + 0.1 + i * 0.315, h - 0.1, s * 1.95], [-w / 2 + 0.1 + i * 0.315, h + 0.68 + m.rnd() * 0.12, s * 1.95], 0.09, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.35), 6, 0.05)
    for (const s of [-1, 1]) m.poutre([-w / 2, h + 0.4, s * 1.86], [w / 2, h + 0.4, s * 1.86], 0.05, MAT.BOIS, C.boisSombre, 5)
    for (const x of [-w / 2 + 0.4, 0.2]) for (const z of [-1.3, 1.3]) m.poutre([x, h, z], [x, h + 1.9, z], 0.08, MAT.BOIS, C.bois, 6)
    a.dans(-w / 4 + 0.3, h + 1.9, 0, 0, () => a.toiture(0, 0, 0, w / 2 - 0.2, 2.6, 0.8, MAT.CHAUME, P.chaume, C.boisClair, MAT.BOIS, 0.3))
  } else {
    m.boite(0, h, 1.86, w, 0.24, 0.3, mat, t)
    // les tours d'angle : une à la cité, deux à la capitale
    for (const s of n >= 4 ? [-1, 1] : [-1]) a.dans((s * w) / 2 - s * 0.55, 0, -0.95, 0, () => tourCarree(a, 1.9, h + 2.3, n >= 4 ? 'tuile' : 'creneau', P.rouge, mat, t))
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
      for (let i = 0; i < nb; i++) bossage(m, -w / 2 + (w * (i + 0.5)) / nb, h - 0.35, 2.032, n >= 4 ? 0.105 : 0.075, 1, i % 2 && n >= 4 ? C.or : C.bronze, 12)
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
  // ce que l'on voit de près : pierres, meurtrières, merlons, tours ; ses tirages sont les siens
  habillerRedoute(a, n, w, h, t)
}
