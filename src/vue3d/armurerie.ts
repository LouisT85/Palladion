import { C, hex, MAT, Maillage, OS, PAS, type Teinte } from './maillage'
import { borne, cross, lisse, mix, norm, sub, type V3 } from './maths'
import * as G from './personnages'

/*
 * L'ARMURERIE. Casques, cimiers, boucliers et armes, que engins.ts distribue aux troupes.
 *
 * Chacun est venu avec ses armes, mais un modèle par homme coûterait trop de dessins. Un modèle porte donc plusieurs
 * cimiers et plusieurs emblèmes à la fois, et la teinte de l'homme dit lesquels paraissent : voir `tenue`, plus bas, et
 * `absente` dans animation.ts. Pas un dessin de plus : seulement quelques sommets qui se replient.
 */
export const OS_G = { ARC: 9, CORDE: 10, TRAIT: 11, BOUCLIER: 12, LANCE: 13, CAPE: 14, ROUE: 15, TETE: 16, FRONDE: 17, VOL: 18, JAMBE_G: 1, JAMBE_D: 2, BRAS_G: 3, BRAS_D: 4,
  // au-delà de 33, la pièce ne paraît que si le bit que dit sa `marque` est mis : au bouclier, au buste, à la tête, ou sur ce qui gît à terre
  FICHE_B: 34, FICHE_C: 35, CIMIER: 36, LACHE: 37 } as const

export const B: Teinte = [230, 230, 230]
export const CUIR = hex('#6b4a30')
export const SOMBRE = hex('#7d5a34')
export const NOIR = hex('#2b221c')
export const DEFENSES = hex('#c9bb98')
export const ROUGE = hex('#8e2a1e')
export const AZUR = hex('#2c5688')
const ACIER = C.pierreClaire
const TAU = Math.PI * 2

/** la main droite, la gauche : les mêmes que dans `corps` et dans le shader */
export const MD: V3 = [0.212, 0.516, 0.085]
export const MG: V3 = [-0.212, 0.516, 0.085]
/** le milieu du bouclier au repos, tourné vers la gauche */
export const BOUC: V3 = [-0.27, 0.62, 0.06]

export const assombrir = (t: Teinte, k: number): Teinte => [Math.min(255, t[0] * k), Math.min(255, t[1] * k), Math.min(255, t[2] * k)]
const terni = (t: Teinte, k = 0.16) => (v: number, a: number): Teinte => assombrir(t, 1 - k * Math.abs(Math.sin(a * 3 + v * 9)) - (v > 0.8 ? 0.12 : 0))

// ── Peindre un bouclier ─────────────────────────────────────────────────────
/** du disque unité à la peau du bouclier ; x va vers la droite de qui le regarde, `e` empile les couches */
type Surface = (x: number, y: number, e?: number) => V3
/** un point du trait, et la demi-largeur du pinceau à cet endroit */
type Touche = [x: number, y: number, demi: number]
class Pinceau {
  private q: [number, number][] = []
  private de: number
  constructor(
    private m: Maillage,
    private s: Surface,
  ) {
    this.de = m.n
  }
  private point(x: number, y: number, e: number, t: Teinte, mat: number): number {
    const p = this.s(x, y, e)
    const n = norm(cross(sub(this.s(x, y + 0.02, e), p), sub(this.s(x + 0.02, y, e), p)))
    this.q.push([x, y])
    // la peinture a vu la pluie et les coups : elle n'est jamais unie
    if (mat === MAT.UNI) t = assombrir(t, 0.86 + 0.1 * Math.sin(x * 9 + y * 13) * Math.sin(y * 11 - x * 7) - 0.1 * (x * x + y * y))
    return this.m.sommet(p, n, t, x * 0.25, y * 0.25, mat)
  }
  /** la face peinte regarde toujours dehors, dans quelque sens qu'on l'ait tracée */
  private tri(a: number, b: number, c: number): void {
    const [p, q, r] = [a, b, c].map((i) => this.q[i - this.de])
    if ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0) this.m.tri(a, c, b)
    else this.m.tri(a, b, c)
  }
  /** un coup de pinceau le long de quelques touches */
  ruban(l: Touche[], t: Teinte | ((u: number) => Teinte), n = 8, e = 0, mat: number = MAT.UNI): void {
    const c = G.courbe(l.map((q, i) => [i / (l.length - 1), ...q]))
    const k = G.nb(Math.max(2, Math.ceil(n * 0.5)), n, n, n * 2)
    // un trait large a une arête au milieu : tendu d'un bord à l'autre, il passerait sous la bosse
    const cotes = l.some((q) => q[2] > 0.15) ? [1, 0, -1] : [1, -1]
    let avant: number[] | null = null
    for (let i = 0; i <= k; i++) {
      const u = i / k
      const [x, y, w] = c(u)
      const [a, b] = [c(Math.max(0, u - 0.03)), c(Math.min(1, u + 0.03))]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [((a[1] - b[1]) / d) * w, ((b[0] - a[0]) / d) * w]
      const g = typeof t === 'function' ? t(u) : t
      const ici = cotes.map((s) => this.point(x + nx * s, y + ny * s, e, g, mat))
      if (avant) for (let s = 1; s < ici.length; s++) {
        this.tri(avant[s - 1], avant[s], ici[s])
        this.tri(avant[s - 1], ici[s], ici[s - 1])
      }
      avant = ici
    }
  }
  /** une tache pleine : son milieu, et son contour */
  tache(cx: number, cy: number, l: [number, number][], t: Teinte, e = 0, mat: number = MAT.UNI): void {
    const o = this.point(cx, cy, e, t, mat)
    const p = l.map(([x, y]) => this.point(x, y, e, t, mat))
    // une grande tache a un rang de plus, pour suivre la bosse
    const h = l.some(([x, y]) => Math.hypot(x - cx, y - cy) > 0.4) ? l.map(([x, y]) => this.point(mix(cx, x, 0.55), mix(cy, y, 0.55), e, t, mat)) : null
    p.forEach((q, i) => {
      const j = (i + 1) % p.length
      this.tri(o, (h ?? p)[i], (h ?? p)[j])
      if (!h) return
      this.tri(h[i], q, p[j])
      this.tri(h[i], p[j], h[j])
    })
  }
  rond(cx: number, cy: number, r: number, t: Teinte, o: { ry?: number; seg?: number; e?: number; mat?: number } = {}): void {
    const n = G.nb(5, o.seg ?? 8, o.seg ?? 8, 16)
    this.tache(cx, cy, Array.from({ length: n }, (_, i): [number, number] => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * (o.ry ?? r)]), t, o.e ?? 0, o.mat)
  }
}

const CREME = C.creme
const DORE = hex('#d3a54c')
const ENCRE = hex('#2a1d18')
/** les emblèmes des boucliers ronds, dans l'ordre de leurs bits. Peints à grands traits : on doit les lire à dix pas */
export const BLASONS: Record<string, [number, (d: Pinceau) => void]> = {
  /** le soleil de Troie */
  astre: [0, (d) => {
    for (let i = 0; i < 12; i++) {
      const [c, s] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)]
      const l = i % 2 ? 0.6 : 0.78
      d.ruban([[c * 0.27, s * 0.27, 0.07], [c * l * 0.72, s * l * 0.72, 0.042], [c * l, s * l, 0.002]], CREME, 2)
    }
    d.rond(0, 0, 0.21, DORE, { seg: 12, mat: MAT.BRONZE, e: 1 })
  }],
  dauphin: [1, (d) => {
    d.ruban([[-0.6, -0.1, 0.03], [-0.42, 0.18, 0.1], [-0.1, 0.33, 0.17], [0.22, 0.24, 0.19], [0.46, 0, 0.13], [0.6, -0.18, 0.055], [0.73, -0.32, 0.022]], (u) => assombrir(CREME, 1 - 0.14 * Math.sin(u * 9)), 13)
    d.ruban([[-0.57, -0.06, 0.03], [-0.72, -0.14, 0.075], [-0.86, -0.06, 0.006]], CREME, 3)
    d.ruban([[-0.58, -0.08, 0.03], [-0.6, -0.27, 0.075], [-0.52, -0.42, 0.006]], CREME, 3)
    d.ruban([[0.06, 0.4, 0.12], [-0.05, 0.56, 0.07], [-0.2, 0.66, 0.006]], CREME, 3)
    d.ruban([[0.2, 0.1, 0.08], [0.1, -0.08, 0.055], [-0.02, -0.18, 0.006]], CREME, 3)
    d.rond(0.5, 0.06, 0.035, ENCRE, { seg: 5, e: 1 })
    // la mer sous lui, en deux vagues
    for (const [y, l] of [[-0.55, 0.5], [-0.7, 0.32]]) d.ruban(Array.from({ length: 9 }, (_, i): Touche => [(i / 4 - 1) * l, y + (i % 2 ? 0.05 : -0.03), 0.03]), DORE, 10)
  }],
  /** la tête de taureau, de face */
  taureau: [2, (d) => {
    for (const s of [-1, 1]) {
      d.ruban([[s * 0.12, 0.32, 0.085], [s * 0.4, 0.3, 0.085], [s * 0.62, 0.46, 0.055], [s * 0.6, 0.72, 0.006]], DORE, 7)
      d.ruban([[s * 0.17, 0.16, 0.05], [s * 0.38, 0.1, 0.075], [s * 0.54, -0.04, 0.006]], assombrir(CREME, 0.86), 3)
    }
    d.ruban([[0, 0.42, 0.2], [0, 0.18, 0.25], [0, -0.16, 0.17], [0, -0.42, 0.125], [0, -0.6, 0.14], [0, -0.68, 0.06]], (u) => assombrir(CREME, 1.02 - 0.22 * u), 8, 1)
    for (const s of [-1, 1]) {
      d.rond(s * 0.13, 0.12, 0.045, ENCRE, { seg: 5, e: 2 })
      d.rond(s * 0.06, -0.56, 0.032, ENCRE, { seg: 4, e: 2 })
    }
    d.ruban([[-0.11, 0.42, 0.04], [0, 0.34, 0.07], [0.11, 0.42, 0.04]], assombrir(CREME, 0.62), 4, 2)
  }],
  /** l'oiseau d'Athéna, celui du Palladion */
  chouette: [3, (d) => {
    d.ruban([[0, 0.3, 0.24], [0, 0.02, 0.29], [0, -0.32, 0.22], [0, -0.74, 0.075]], (u) => assombrir(CREME, 1 - 0.12 * Math.sin(u * 26)), 8)
    for (const s of [-1, 1]) d.ruban([[s * 0.25, 0.2, 0.05], [s * 0.35, -0.12, 0.085], [s * 0.2, -0.56, 0.01]], hex('#8d6d46'), 5, 1)
    d.tache(0, 0.42, [[0.34, 0.72], [0.36, 0.44], [0.24, 0.2], [0, 0.12], [-0.24, 0.2], [-0.36, 0.44], [-0.34, 0.72], [-0.14, 0.64], [0.14, 0.64]], CREME, 1)
    for (const s of [-1, 1]) {
      d.rond(s * 0.16, 0.44, 0.125, DORE, { e: 2 })
      d.rond(s * 0.15, 0.44, 0.06, ENCRE, { seg: 6, e: 3 })
      d.ruban([[s * 0.09, -0.66, 0.03], [s * 0.17, -0.82, 0.045]], DORE, 2, 1)
    }
    d.tache(0, 0.28, [[0.055, 0.36], [0, 0.16], [-0.055, 0.36]], ENCRE, 2)
  }],
  /** la gorgone, qui change en pierre celui d'en face */
  gorgone: [4, (d) => {
    // en terre cuite et en noir, comme au fond des coupes : une crinière de boucles d'où sortent les serpents, une barbe, un rictus
    const TERRE = hex('#a86c42')
    for (let i = 0; i < 10; i++) {
      const a = mix(-0.62, Math.PI + 0.62, i / 9)
      const [c, s, k] = [Math.cos(a), Math.sin(a), i % 2 ? 0.07 : -0.07]
      d.ruban([[c * 0.5, s * 0.5, 0.05], [c * 0.63 - s * k, s * 0.63 + c * k, 0.042], [c * 0.74 + s * k, s * 0.74 - c * k, 0.04], [c * 0.82 + s * k * 0.4, s * 0.82 - c * k * 0.4, 0.008]], assombrir(DORE, i % 2 ? 0.6 : 0.74), 5)
    }
    const boucles = Array.from({ length: 36 }, (_, i): [number, number] => {
      const a = (i / 36) * TAU
      const r = (Math.sin(a) < -0.3 ? 0.6 : 0.56) + (i % 2 ? 0.05 : -0.02)
      return [Math.cos(a) * r, Math.sin(a) * r * 0.96]
    })
    d.tache(0, 0, G.nb(0, 1, 1, 1) ? boucles : boucles.filter((_, i) => i % 3 === 1), ENCRE, 1)
    d.tache(0, 0.04, [[0.44, 0.1], [0.36, 0.3], [0.18, 0.27], [0, 0.33], [-0.18, 0.27], [-0.36, 0.3], [-0.44, 0.1], [-0.4, -0.16], [-0.24, -0.34], [0, -0.38], [0.24, -0.34], [0.4, -0.16]], TERRE, 2)
    d.ruban([[-0.33, -0.09, 0.02], [-0.16, -0.2, 0.075], [0.16, -0.2, 0.075], [0.33, -0.09, 0.02]], ENCRE, 8, 3)
    d.ruban([[-0.27, -0.11, 0.012], [-0.14, -0.17, 0.028], [0.14, -0.17, 0.028], [0.27, -0.11, 0.012]], CREME, 6, 4)
    d.ruban([[0, -0.2, 0.07], [0, -0.3, 0.065], [0, -0.37, 0.03]], hex('#6e1f17'), 2, 5)
    for (const s of [-1, 1]) {
      // l'œil en amande sous un sourcil d'un seul trait
      d.tache(s * 0.19, 0.1, [[s * 0.07, 0.08], [s * 0.18, 0.16], [s * 0.33, 0.11], [s * 0.2, 0.05]], CREME, 3)
      d.rond(s * 0.18, 0.105, 0.045, ENCRE, { seg: 6, e: 4 })
      d.ruban([[s * 0.01, 0.14, 0.018], [s * 0.18, 0.225, 0.026], [s * 0.37, 0.15, 0.008]], ENCRE, 4, 3)
      d.tache(s * 0.21, -0.19, [[s * 0.17, -0.13], [s * 0.25, -0.13], [s * 0.215, -0.3]], CREME, 5)
    }
    d.tache(0, 0, [[0.03, 0.12], [0.09, -0.06], [-0.09, -0.06], [-0.03, 0.12]], assombrir(TERRE, 0.72), 3)
  }],
  /** le serpent qui se dresse sur ses anneaux */
  serpent: [5, (d) => {
    const ecaille = (u: number) => assombrir(DORE, 0.78 + 0.26 * Math.abs(Math.sin(u * 34)))
    d.ruban([[0.62, -0.36, 0.006], [0.42, -0.6, 0.05], [0, -0.68, 0.085], [-0.44, -0.55, 0.1], [-0.42, -0.3, 0.1], [0.02, -0.28, 0.1], [0.4, -0.14, 0.1], [0.34, 0.12, 0.1], [-0.04, 0.16, 0.095], [-0.36, 0.3, 0.09], [-0.32, 0.56, 0.08], [-0.06, 0.62, 0.07]], ecaille, 30)
    d.tache(0.08, 0.6, [[-0.08, 0.7], [0.08, 0.73], [0.26, 0.6], [0.3, 0.52], [0.1, 0.49], [-0.08, 0.54]], DORE, 1)
    d.rond(0.1, 0.635, 0.028, ENCRE, { seg: 5, e: 2 })
    for (const s of [-1, 1]) d.ruban([[0.28, 0.55, 0.013], [0.38, 0.53, 0.013], [0.48, 0.53 + s * 0.05, 0.004]], hex('#7d2219'), 2)
  }],
  /** des pales qui tournent, comme sur les vases */
  tourbillon: [6, (d) => {
    for (let i = 0; i < 7; i++) {
      const p = (r: number, t: number, w: number): Touche => [Math.cos((i / 7) * TAU + t) * r, Math.sin((i / 7) * TAU + t) * r, w]
      d.ruban([p(0.12, 0, 0.03), p(0.36, 0.22, 0.09), p(0.6, 0.55, 0.13), p(0.8, 0.95, 0.09)], CREME, 5)
    }
    d.rond(0, 0, 0.2, DORE, { seg: 12, mat: MAT.BRONZE, e: 1 })
  }],
  /** la lettre des Lacédémoniens */
  lambda: [7, (d) => {
    for (const s of [-1, 1]) d.ruban([[s * 0.03, 0.7, 0.1], [s * 0.27, 0.02, 0.105], [s * 0.5, -0.62, 0.115]], CREME, 5, s > 0 ? 0 : 1)
  }],
  /** trois jambes qui courent */
  triskele: [8, (d) => {
    for (let i = 0; i < 3; i++) {
      const [c, s] = [Math.cos((i / 3) * TAU + 0.5), Math.sin((i / 3) * TAU + 0.5)]
      const p = (x: number, y: number, w: number): Touche => [c * x - s * y, s * x + c * y, w]
      d.ruban([p(0, 0, 0.09), p(0.2, 0.2, 0.125), p(0.42, 0.34, 0.085)], CREME, 4)
      d.ruban([p(0.39, 0.38, 0.07), p(0.56, 0.16, 0.075), p(0.7, -0.08, 0.042)], CREME, 4)
      d.ruban([p(0.665, -0.05, 0.03), p(0.76, -0.12, 0.045), p(0.78, 0.04, 0.012)], CREME, 3)
    }
    d.rond(0, 0, 0.13, DORE, { seg: 9, mat: MAT.BRONZE, e: 1 })
  }],
}
export type Blason = keyof typeof BLASONS
/** ce qui se peint sur la peau d'un bouclier long */
const ROBES: ((d: Pinceau) => void)[] = [
  // une robe tachetée, à grandes plaques irrégulières
  (d) => {
    for (const [x, y, r] of [[0.3, 0.55, 0.3], [-0.42, 0.3, 0.2], [0.42, -0.42, 0.24], [-0.36, -0.55, 0.26], [0.02, 0.02, 0.15]])
      d.tache(x, y, Array.from({ length: 11 }, (_, i): [number, number] => {
        const a = (i / 11) * TAU
        const q = r * (1 + 0.2 * Math.sin(a * 3 + x * 40) + 0.1 * Math.sin(a * 5 + y * 30))
        return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72]
      }), DEFENSES)
  },
  // trois rangs de dents de loup
  (d) => {
    for (const y of [0.5, 0, -0.5]) d.ruban(Array.from({ length: 9 }, (_, i): Touche => [(i / 4 - 1) * (y ? 0.72 : 0.56), y + (i % 2 ? 0.1 : -0.06), 0.045]), DEFENSES, 16)
  },
  // l'arête bordée de deux bandes, et des clous
  (d) => {
    for (const s of [-1, 1]) {
      d.ruban([[s * 0.3, 0.78, 0.07], [s * 0.2, 0, 0.07], [s * 0.3, -0.78, 0.07]], DEFENSES, 8)
      for (const y of [-0.6, -0.3, 0.3, 0.6]) d.rond(s * 0.58, y, 0.07, C.bronze, { ry: 0.045, seg: 6, mat: MAT.BRONZE })
    }
  },
]
/** pose ce qui se choisit : chaque dessin a son bit, que l'homme porte dans sa teinte */
function auChoix(m: Maillage, os: number, l: readonly [number, () => void][]): void {
  const avant = m.os
  m.os = os
  for (const [bit, f] of l) {
    m.marque = bit
    f()
  }
  m.marque = 0
  m.os = avant
}

// ── Les boucliers ───────────────────────────────────────────────────────────
/** l'envers, que le joueur voit chez les siens : le cuir, et sous l'orle un peu de la couleur du camp. `p` : (angle, rayon, retrait) → point */
function envers(m: Maillage, seg: number, p: (u: number, v: number, d: number) => V3, champ: number): void {
  G.nappe(m, seg, 2, (u, v) => p(u, v, 0.012), { mat: MAT.UNI, boucle: true, t: (u, v) => assombrir(CUIR, (v > 0.9 ? 0.5 : 0.8) + 0.1 * Math.sin(u * 50)) })
  if (champ === MAT.TEINTE) G.nappe(m, seg, 1, (u, v) => p(u, 0.8 + 0.18 * v, 0.018), { mat: champ, boucle: true, t: assombrir(B, 0.8) })
}
/** par où on le tient : le brassard de bronze au milieu, la poignée de corde au bord, et le cordon qui court d'un piton à l'autre */
function prise(m: Maillage, r: number, h: number): void {
  if (!G.nb(0, 1, 1, 1)) return
  const [x, y, z] = BOUC
  const fond = (v: number) => x - h * (1 - v * v) + 0.016
  G.nappe(m, 10, 1, (u, w) => {
    const q = u * 2 - 1
    const pont = Math.max(0, 1 - (q / 0.36) ** 2)
    return [fond(Math.abs(q) * 0.78) + 0.05 * Math.sqrt(pont), y + (w - 0.5) * (0.026 + 0.03 * Math.exp(-((q / 0.4) ** 2)) + 0.03 * lisse(0.8, 1, Math.abs(q))), z + q * r * 0.78]
  }, { mat: MAT.BRONZE, envers: true, t: (u) => assombrir(C.bronze, 0.9 + 0.3 * Math.abs(u - 0.5)) })
  G.tube(m, [[fond(0.6), y - r * 0.6, z - 0.052], [fond(0.6) + 0.036, y - r * 0.62, z - 0.03], [fond(0.6) + 0.036, y - r * 0.62, z + 0.03], [fond(0.6), y - r * 0.6, z + 0.052]], () => 0.007, 4, 4, MAT.UNI, hex('#8a6238'))
  const n = 9
  G.nappe(m, n * 3, 1, (u, w) => {
    const a = u * TAU
    const v = 0.76 - 0.13 * Math.abs(Math.sin((u * n * Math.PI))) + 0.035 * w
    return [fond(v) + 0.004, y + Math.sin(a) * r * v, z + Math.cos(a) * r * v]
  }, { mat: MAT.UNI, boucle: true, t: (u) => (Math.abs(Math.sin(u * n * Math.PI)) < 0.2 ? assombrir(DORE, 0.8) : hex('#9a8156')) })
}
/** le grand bouclier rond : bombé, cerclé de bronze. `blasons` : ceux qui s'y peuvent peindre ; `fixe`, le seul, et pour toujours */
export function rondache(m: Maillage, r: number, champ: number, t: Teinte, blasons: readonly Blason[], fixe = false): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  const h = 0.075
  const seg = G.nb(14, 26, 32, 44)
  const ton = terni(t)
  const p = (u: number, v: number, d = 0): V3 => [x - h * (1 - v * v) + d, y + Math.sin(u * TAU) * r * v, z + Math.cos(u * TAU) * r * v]
  G.nappe(m, seg, G.nb(3, 6, 7, 10), (u, v) => p(u, v), { mat: champ, boucle: true, envers: true, uv: [r * 6, r], t: (u, v) => ton(v, u * TAU) })
  envers(m, seg, p, champ)
  prise(m, r, h)
  // l'orle : un bandeau de bronze plat, relevé d'un jonc
  G.nappe(m, seg, G.nb(1, 3, 3, 5), (u, w) => p(u, 0.86 + 0.16 * w, -0.005 - 0.011 * Math.sin(w * Math.PI)), { mat: MAT.BRONZE, boucle: true, envers: true, t: (_, w) => assombrir(C.bronze, w < 0.2 || w > 0.8 ? 0.8 : 1.12) })
  const s: Surface = (a, b, e = 0) => [x - h * (1 - a * a - b * b) - 0.0045 - e * 0.0013, y + b * r, z - a * r]
  auChoix(m, fixe ? OS_G.BOUCLIER : OS_G.FICHE_B, blasons.map((k) => [BLASONS[k][0], () => BLASONS[k][1](new Pinceau(m, s))]))
  m.os = 0
}
/** le bouclier en huit des Achéens : une peau de bœuf tendue sur deux lobes, échancrée à la taille */
export function huit(m: Maillage, k: number, champ: number, t: Teinte, fixe = false): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  const taille = (a: number) => (0.236 - 0.108 * Math.cos(a) ** 8) * k
  const H = 0.35 * k
  const creux = (v: number, dy: number) => 0.1 * k * (1 - v * v) * (0.72 + 0.28 * Math.min(1, Math.abs(dy) / (0.14 * k)))
  const p = (u: number, v: number, d = 0): V3 => {
    const a = u * TAU
    const dy = Math.sin(a) * H * v
    return [x - creux(v, dy) + d, y + dy, z + Math.cos(a) * taille(a) * v]
  }
  const seg = G.nb(20, 32, 36, 44)
  G.nappe(m, seg, G.nb(4, 7, 8, 10), (u, v) => p(u, v), { mat: champ, boucle: true, envers: true, uv: [1.2, 0.3], t: (u, v) => assombrir(t, v > 0.86 ? 0.42 : 1 - 0.16 * Math.abs(Math.sin(u * 19 + v * 7))) })
  envers(m, seg, p, champ)
  const s: Surface = (a, b, e = 0) => {
    // le dessin se serre avec la taille du bouclier
    const dy = b * H * 0.92
    const t = Math.asin(b * 0.92)
    const dz = -a * Math.cos(t) * taille(t) * (1.1 + 0.25 * b * b)
    let r = Math.atan2(dy / H, dz / (0.17 * k))
    for (let i = 0; i < 4; i++) r = Math.atan2(dy / H, dz / taille(r))
    const v = Math.min(0.96, Math.hypot(dy / H, dz / taille(r)))
    return [x - creux(v, dy) - 0.0055 - e * 0.0013, y + dy, z + dz]
  }
  if (fixe) ROBES[2](new Pinceau(m, s))
  else auChoix(m, OS_G.FICHE_B, ROBES.map((f, i) => [i, () => f(new Pinceau(m, s))]))
  // l'arête de bois, cloutée de bronze
  const bord = (v: number) => p(v > 0 ? 0.25 : 0.75, Math.abs(v))
  G.tube(m, [-0.8, -0.4, 0, 0.4, 0.8].map((v): V3 => [bord(v)[0] - 0.006, bord(v)[1], z]), () => 0.013, G.nb(4, 6, 6, 8), G.nb(4, 8, 8, 12), MAT.UNI, SOMBRE)
  if (G.nb(0, 1, 1, 1)) for (const v of [-0.45, 0, 0.45]) m.sphere(bord(v)[0] - 0.016, y + v * H, z, 0.02, MAT.BRONZE, C.bronze, 6)
  m.os = 0
}
/** la tour d'Ajax : un pan de cuir haut comme un homme assis, cintré, au sommet arrondi */
export function pavois(m: Maillage, champ: number, t: Teinte): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  const [L, H] = [0.17, 0.33]
  // a : d'un bord à l'autre ; b : du pied au sommet, qui se bombe au milieu
  const p = (a: number, b: number, d = 0): V3 => [x - 0.085 * (1 - a * a) + 0.02 + d, y - 0.01 + b * H + (b > 0 ? b * b * 0.06 * Math.cos(a * 1.4) : 0), z - a * L]
  const [nu, nv] = [G.nb(6, 10, 12, 18), G.nb(4, 9, 10, 16)]
  const pan = (d: number, mat: number, dehors: boolean, t: (u: number, v: number) => Teinte, a = 1, b = 1) => G.nappe(m, nu, dehors ? nv : 2, (u, v) => p((u * 2 - 1) * a, (v * 2 - 1) * b, d), { mat, envers: !dehors, uv: [0.5, 0.8], t })
  pan(0, champ, true, (u, v) => assombrir(t, (Math.abs(u - 0.5) > 0.46 || v < 0.03 || v > 0.97 ? 0.5 : 1) - 0.12 * Math.abs(Math.sin(u * 17 + v * 9))))
  pan(0.013, MAT.UNI, false, (u) => assombrir(CUIR, 0.75 + 0.1 * Math.sin(u * 30)))
  if (champ === MAT.TEINTE) for (const [v0, v1] of [[0.84, 0.97], [0.03, 0.12]]) G.nappe(m, nu, 1, (u, v) => p((u * 2 - 1) * 0.94, mix(v0, v1, v) * 2 - 1, 0.018), { mat: champ, envers: true, t: assombrir(B, 0.8) })
  auChoix(m, OS_G.FICHE_B, ROBES.map((f, i) => [i, () => f(new Pinceau(m, (a, b, e = 0) => { const q = p(a, b * 0.92); return [q[0] - 0.0055 - e * 0.0013, q[1], q[2]] }))]))
  // le jonc de bronze qui le borde
  const tour = Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * TAU; const [c, s] = [Math.cos(a), Math.sin(a)]; const k = 1 / Math.max(Math.abs(c), Math.abs(s)); return p(borne(c * k, -1, 1), borne(s * k, -1, 1)) })
  G.tube(m, tour, () => 0.009, G.nb(3, 4, 5, 7), G.nb(12, 24, 28, 44), MAT.BRONZE, C.bronze)
  m.os = 0
}
/** la peltè : un croissant d'osier et de peau, les cornes en l'air */
export function pelte(m: Maillage): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  const r = 0.235
  const c = G.courbe([[0, -0.86, 0.62, 0.015], [0.14, -0.84, 0.2, 0.17], [0.32, -0.52, -0.22, 0.38], [0.5, 0, -0.38, 0.46], [0.68, 0.52, -0.22, 0.38], [0.86, 0.84, 0.2, 0.17], [1, 0.86, 0.62, 0.015]])
  const p = (u: number, w: number, d: number): V3 => {
    const [a, b, e] = c(u)
    const [q, s] = [c(Math.max(0, u - 0.03)), c(Math.min(1, u + 0.03))]
    const l = Math.hypot(s[0] - q[0], s[1] - q[1])
    const [i, j] = [a - ((s[1] - q[1]) / l) * e * w, b + ((s[0] - q[0]) / l) * e * w]
    return [x - 0.055 * (1 - i * i - j * j) + d, y + j * r, z - i * r]
  }
  const n = G.nb(12, 22, 26, 40)
  const rangs = G.nb(3, 6, 6, 8)
  const bord = (w: number) => Math.abs(w - 0.5) > 0.44
  G.nappe(m, rangs, n, (w, u) => p(u, w * 2 - 1, 0), { mat: MAT.TEINTE, uv: [0.3, 0.6], t: (w, u) => assombrir(B, (bord(w) ? 0.45 : 1) - 0.22 * Math.abs(Math.sin(u * 60 + w * 14))) })
  G.nappe(m, 2, n, (w, u) => p(u, w * 2 - 1, 0.01), { mat: MAT.UNI, envers: true, t: (w, u) => assombrir(CUIR, 0.75 + 0.3 * Math.abs(Math.sin(u * 40 + w * 9))) })
  const s: Surface = (a, b, e = 0) => [x - 0.055 * (1 - a * a - b * b) - 0.0045 - e * 0.0013, y + b * r, z - a * r]
  auChoix(m, OS_G.FICHE_B, [
    // deux yeux, qui veillent quand l'homme regarde ailleurs
    [0, () => { const d = new Pinceau(m, s); for (const k of [-1, 1]) { d.tache(k * 0.4, -0.22, [[k * 0.12, -0.26], [k * 0.3, -0.06], [k * 0.52, -0.06], [k * 0.68, -0.2], [k * 0.46, -0.4], [k * 0.26, -0.4]], CREME); d.rond(k * 0.4, -0.22, 0.1, ENCRE, { e: 1 }) } }],
    // une rosace, et des clous de bronze vers les cornes
    [1, () => { const d = new Pinceau(m, s); for (let i = 0; i < 8; i++) { const [c, q] = [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU)]; d.ruban([[c * 0.08, q * 0.08 - 0.38, 0.02], [c * 0.22, q * 0.22 - 0.38, 0.07], [c * 0.33, q * 0.33 - 0.38, 0.01]], CREME, 3) } for (const k of [-1, 1]) for (const [a, b, r] of [[0.6, -0.12, 0.07], [0.73, 0.12, 0.05]]) d.rond(k * a, b, r, DORE, { mat: MAT.BRONZE }) }],
  ])
  m.os = 0
}
/** la petite targe des pillards */
export function targe(m: Maillage): void {
  m.os = OS_G.BOUCLIER
  const [x, y, z] = BOUC
  const [r, h] = [0.19, 0.045]
  const seg = G.nb(12, 20, 20, 30)
  const ton = terni(B, 0.3)
  const p = (u: number, v: number, d = 0): V3 => [x - h * (1 - v * v) + d, y + Math.sin(u * TAU) * r * v, z + Math.cos(u * TAU) * r * v]
  G.nappe(m, seg, G.nb(3, 5, 6, 8), (u, v) => p(u, v), { mat: MAT.TEINTE, boucle: true, envers: true, uv: [r * 6, r], t: (u, v) => ton(v, u * TAU) })
  envers(m, seg, p, MAT.TEINTE)
  G.nappe(m, seg, 2, (u, w) => p(u, 0.93 + 0.1 * w, -0.012 + 0.006 * w), { mat: MAT.UNI, boucle: true, envers: true, t: NOIR })
  const s: Surface = (a, b, e = 0) => [x - h * (1 - a * a - b * b) - 0.0045 - e * 0.0013, y + b * r, z - a * r]
  auChoix(m, OS_G.FICHE_B, [
    [0, () => { const d = new Pinceau(m, s); for (const a of [0.4, 0.4 + Math.PI / 2]) d.ruban([[-Math.cos(a) * 0.84, -Math.sin(a) * 0.84, 0.09], [0, 0, 0.09], [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0.09]], CUIR, 6, a > 1 ? 1 : 0) }],
    [1, () => { const d = new Pinceau(m, s); for (let i = 0; i < 9; i++) d.rond(Math.cos(i * 0.7) * 0.62, Math.sin(i * 0.7) * 0.62, 0.075, C.bronze, { seg: 6, mat: MAT.BRONZE }) }],
  ])
  m.sphere(x - 0.045, y, z, 0.035, MAT.BRONZE, SOMBRE, G.nb(6, 9, 9, 12))
  m.os = 0
}

// ── Les armes ───────────────────────────────────────────────────────────────
/** un fer forgé d'une pièce : quatre pans le long d'un axe. `profil` : [distance, demi-largeur, demi-épaisseur] ; `l` est le sens de la largeur */
function fer(m: Maillage, o: V3, axe: V3, l: V3, profil: [number, number, number][], t: Teinte, mat: number = MAT.BRONZE): void {
  const h = cross(axe, l)
  const c = (u: number) => [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]][Math.round(u * 4)]
  G.nappe(m, 4, profil.length - 1, (u, _, __, j) => {
    const [d, a, b] = profil[j]
    const [x, y] = c(u)
    return [0, 1, 2].map((k) => o[k] + axe[k] * d + l[k] * x * a + h[k] * y * b) as V3
  }, { mat, boucle: true, t: (u, v) => assombrir(t, (Math.round(u * 4) % 2 ? 0.8 : 1.15) * (v > 0.9 ? 1.1 : 1)) })
}
export function lance(m: Maillage, long = 1.62): void {
  m.os = OS_G.LANCE
  const [x, y, z] = MD
  m.poutre([x, 0.05, z], [x, long, z], 0.0125, MAT.BOIS, C.boisClair, 6)
  // la douille, la feuille à nervure, puis le talon carré qui se fiche en terre
  fer(m, [x, long - 0.05, z], [0, 1, 0], [1, 0, 0], [[0, 0.018, 0.018], [0.09, 0.013, 0.013], [0.105, 0.017, 0.01], [0.15, 0.032, 0.009], [0.2, 0.025, 0.0075], [0.29, 0.001, 0.001]], ACIER)
  fer(m, [x, 0.12, z], [0, -1, 0], [1, 0, 0], [[0, 0.017, 0.017], [0.035, 0.02, 0.02], [0.05, 0.014, 0.014], [0.17, 0.001, 0.001]], SOMBRE)
  if (G.nb(0, 1, 1, 1)) G.nappe(m, 6, 1, (u, v) => [x + Math.sin(u * TAU) * 0.0148, y + 0.2 + 0.2 * v, z + Math.cos(u * TAU) * 0.0148], { mat: MAT.UNI, boucle: true, t: CUIR })
  m.os = 0
}
/** la lame prolonge le poing, un peu vers le bas : au bout du coup, elle est à plat */
export function lame(m: Maillage, hache = false): void {
  m.os = OS_G.BRAS_D
  const [x, y, z] = MD
  const p = (l: number, h = 0): V3 => [x, y - l * 0.45 + h * 0.9, z + l * 0.89 + h * 0.45]
  m.poutre(p(hache ? -0.22 : -0.07), p(hache ? 0.5 : 0.07), hache ? 0.016 : 0.014, MAT.BOIS, hache ? C.bois : C.boisSombre, 6)
  if (hache) {
    // un fer en éventail, et son talon de l'autre côté du manche
    for (const e of [-0.012, 0.012]) {
      const q = (l: number, h: number): V3 => { const c = p(l, h); return [c[0] + e * Math.max(0, 1 + h / 0.17), c[1], c[2]] }
      m.quad(q(0.4, 0.01), q(0.48, 0.01), q(0.54, -0.17), q(0.33, -0.17), MAT.BRONZE, e > 0 ? C.bronze : ACIER)
      m.quad(q(0.41, 0.0), q(0.47, 0.0), q(0.46, 0.07), q(0.42, 0.07), MAT.BRONZE, SOMBRE)
    }
  } else {
    // le xiphos : pommeau, garde en croix, et la feuille qui s'élargit avant la pointe
    const [axe, plat] = [norm(sub(p(1), p(0))), norm(sub(p(0, 1), p(0)))]
    m.sphere(...p(-0.082), 0.019, MAT.BRONZE, SOMBRE, 6)
    fer(m, p(0.055), axe, plat, [[0, 0.03, 0.013], [0.012, 0.052, 0.015], [0.026, 0.02, 0.01]], SOMBRE)
    fer(m, p(0.07), axe, plat, [[0, 0.019, 0.006], [0.14, 0.016, 0.0055], [0.3, 0.027, 0.005], [0.38, 0.021, 0.004], [0.48, 0.001, 0.001]], ACIER)
  }
  m.os = 0
}
/** la courroie qui passe d'une épaule à la hanche opposée ; `e` l'écarte d'une cuirasse */
export function baudrier(m: Maillage, t: Teinte = CUIR, e = 0): void {
  m.os = OS.TRONC
  G.tube(m, Array.from({ length: 13 }, (_, i): V3 => {
    const a = (i / 12) * TAU
    return [Math.sin(a) * (0.143 + e) - 0.004, 0.83 + Math.sin(a) * 0.125, Math.cos(a) * (0.118 + e) - 0.002]
  }), () => 0.011, G.nb(3, 4, 4, 4), G.nb(10, 20, 22, 36), MAT.TEINTE, t, 0.45, [0, 0, 1], () => [G.TRAME.CUIR], [0.02, 0.6])
  m.os = 0
}
/** l'épée au côté, dans son fourreau ; `vide` quand elle est au poing */
export function fourreau(m: Maillage, vide = false, e = 0): void {
  m.os = OS.TRONC
  const [haut, bas]: V3[] = [[-0.142 - e, 0.7, 0.05], [-0.187 - e * 0.6, 0.405, -0.105]]
  const axe = norm(sub(bas, haut))
  const plat = norm(cross(axe, [1, 0, 0]))
  fer(m, haut, axe, plat, [[0, 0.024, 0.011], [0.03, 0.021, 0.01], [0.27, 0.027, 0.01], [0.3, 0.024, 0.01]], hex('#4a3122'), MAT.UNI)
  fer(m, haut, axe, plat, [[0.295, 0.028, 0.013], [0.33, 0.024, 0.012], [0.345, 0.004, 0.004]], C.bronze)
  if (!vide) {
    const q = (l: number): V3 => [haut[0] - axe[0] * l, haut[1] - axe[1] * l, haut[2] - axe[2] * l]
    fer(m, q(0.005), [-axe[0], -axe[1], -axe[2]], plat, [[0, 0.046, 0.014], [0.014, 0.05, 0.014], [0.024, 0.013, 0.01], [0.085, 0.014, 0.01], [0.092, 0.024, 0.016], [0.112, 0.012, 0.01]], SOMBRE)
  }
  m.os = 0
}

// ── Coiffer ─────────────────────────────────────────────────────────────────
/** une brosse de crin le long d'une course : pied, sens et hauteur du crin, et l'axe de son épaisseur */
function brosse(m: Maillage, course: (w: number) => [V3, V3, number], ep: V3, mat: number, t: (w: number) => Teinte, n: number): void {
  G.nappe(m, G.nb(4, 6, 8, 10), n, (u, w) => {
    const [p, d, h] = course(w)
    const b = u * TAU
    const [q, e] = [0.5 - 0.5 * Math.cos(b), Math.sin(b)]
    return [0, 1, 2].map((k) => p[k] + d[k] * h * q + ep[k] * e * (0.72 + 0.5 * q)) as V3
  }, { mat, boucle: true, t: (u, w) => assombrir(t(w), 0.62 + 0.3 * Math.abs(Math.sin(w * n * 0.9)) + 0.18 * (0.5 - 0.5 * Math.cos(u * TAU))) })
}
/** les premiers bits vont au bouclier, ceux-ci au casque : ce qui gît à terre relit la même teinte */
export const CIMIERS = { haut: 9, bas: 10, travers: 11 } as const
export type Cimier = keyof typeof CIMIERS
/** le crin sur le casque : perché et tombant jusqu'aux reins, en brosse courte, ou d'une oreille à l'autre */
function crin(m: Maillage, k: Cimier): void {
  const n = G.nb(7, 13, 22, 40)
  const arc = (a: number, r: number): V3 => [0, 1.118 + Math.cos(a) * (0.1 + r), -0.012 + Math.sin(a) * (0.097 + r)]
  if (k === 'travers')
    return brosse(m, (w) => {
      const a = mix(-1.25, 1.25, w)
      return [[Math.sin(a) * 0.083, 1.122 + Math.cos(a) * 0.1, -0.014], [Math.sin(a), Math.cos(a), 0], 0.066 * (0.8 + 0.35 * Math.cos(a)) * lisse(0, 0.05, Math.min(w, 1 - w))]
    }, [0, 0, 0.0135], MAT.TEINTE, () => B, n)
  if (k === 'bas')
    return brosse(m, (w) => {
      const a = mix(1.15, -1.95, w)
      return [arc(a, 0), [0, Math.cos(a), Math.sin(a)], 0.042 * (0.75 + 0.4 * Math.sin(w * Math.PI)) * lisse(0, 0.06, Math.min(w, 1 - w))]
    }, [0.0115, 0, 0], MAT.UNI, (w) => (Math.floor(w * 13) % 3 ? hex('#3a2a22') : hex('#d8cdb2')), n)
  // le porte-cimier l'élève d'une main au-dessus du casque
  G.nappe(m, 1, G.nb(4, 8, 12, 20), (u, w) => arc(mix(0.9, -1.35, w), u * 0.034 - 0.004), { mat: MAT.BRONZE, t: C.bronze })
  const queue = G.courbe([[0, 1.118, -0.142, -1.57, 0.066], [0.4, 1.03, -0.158, -1.5, 0.05], [0.75, 0.93, -0.166, -1.4, 0.036], [1, 0.845, -0.16, -1.3, 0.004]])
  brosse(m, (w) => {
    if (w < 0.62) {
      const a = mix(1.02, -1.45, w / 0.62)
      return [arc(a, 0.03), [0, Math.cos(a), Math.sin(a)], 0.06 * (0.72 + 0.4 * Math.sin((w / 0.62) * 2.4)) * lisse(0, 0.05, w)]
    }
    const [y, z, a, h] = queue((w - 0.62) / 0.38)
    return [[0, y, z], [0, Math.cos(a), Math.sin(a)], h]
  }, [0.0125, 0, 0], MAT.TEINTE, () => B, n + 3)
}
export function cimier(m: Maillage, l: readonly Cimier[]): void {
  auChoix(m, OS_G.CIMIER, l.map((k) => [CIMIERS[k], () => crin(m, k)]))
}
/** fait pivoter et grandir ce que pose `f` autour des tempes : un casque que l'on relève sur le front, ou qui coiffe une chevelure */
export function relever(m: Maillage, f: () => void, angle = 0.62, k = 1.04): void {
  const de = m.n
  f()
  const b = m.tampon()
  const v = new Float32Array(b.buffer, b.byteOffset, m.n * 8)
  const n = new Int8Array(b.buffer, b.byteOffset)
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const [Y, Z] = [1.125, -0.015]
  for (let i = de; i < m.n; i++) {
    const [y, z] = [(v[i * 8 + 1] - Y) * k, (v[i * 8 + 2] - Z) * k]
    v[i * 8] *= k
    v[i * 8 + 1] = Y + 0.079 * s + y * c + z * s
    v[i * 8 + 2] = Z - 0.031 * s + z * c - y * s
    const o = i * PAS + 12
    const [p, q] = [n[o + 1], n[o + 2]]
    n[o + 1] = Math.round(p * c + q * s)
    n[o + 2] = Math.round(q * c - p * s)
  }
}
/** une coiffe tournée autour du crâne : [largeur, hauteur, recul] du bord au sommet */
function coiffe(m: Maillage, profil: number[][], seg: number, rangs: number, mat: number, t: (u: number, w: number) => Teinte, nuque = 0): void {
  const c = G.courbe(profil.map((q, i) => [i / (profil.length - 1), ...q]))
  m.os = OS.TETE
  G.nappe(m, seg, rangs, (u, w) => {
    const a = u * TAU
    const [r, y, z] = c(w)
    return [Math.sin(a) * r, y - nuque * (1 - w) ** 3 * (0.5 - 0.5 * Math.cos(a)), -0.009 + Math.cos(a) * r * 1.12 + z]
  }, { mat, boucle: true, uv: [0.4, 0.2], t })
}
/** le pilos : un cône, de feutre ou du bronze qui l'imite */
export function pilos(m: Maillage, mat: number, t: Teinte): void {
  coiffe(m, [[0.09, 1.127, 0], [0.082, 1.142, 0], [0.075, 1.182, -0.002], [0.055, 1.228, -0.006], [0.022, 1.262, -0.01], [0, 1.27, -0.011]], G.nb(9, 18, 26, 44), G.nb(5, 8, 12, 20), mat, (u, w) => assombrir(t, (w < 0.12 ? 1.2 : 0.95) + 0.06 * Math.sin(u * 25 + w * 9)), 0.03)
  m.os = 0
}
/** le pétase : la coiffe basse et le large bord de qui passe ses journées au soleil */
export function petase(m: Maillage, t: Teinte): void {
  const bord = (u: number) => 0.004 * Math.sin(u * TAU * 2 + 1)
  coiffe(m, [[0.182, 1.143, 0], [0.135, 1.153, 0], [0.089, 1.156, 0], [0.081, 1.172, 0], [0.069, 1.207, 0], [0.032, 1.222, 0], [0, 1.223, 0]], G.nb(10, 20, 28, 44), G.nb(6, 10, 14, 22), MAT.UNI, (u, w) => assombrir(t, (w < 0.05 ? 0.7 : w > 0.36 && w < 0.5 ? 0.55 : 0.95) + 0.1 * Math.sin(u * 19 + w * 23) + bord(u)), 0.012)
  // la jugulaire, sous le menton
  if (G.nb(0, 1, 1, 1)) G.tube(m, [[-0.076, 1.15, 0.01], [-0.066, 1.08, 0.028], [-0.03, 1.03, 0.05], [0, 1.021, 0.056], [0.03, 1.03, 0.05], [0.066, 1.08, 0.028], [0.076, 1.15, 0.01]], () => 0.0026, 3, 12, MAT.UNI, CUIR)
  m.os = 0
}
/** la dépouille d'un loup : le mufle sur le front, la gueule ouverte, la peau qui tombe dans le dos */
export function loup(m: Maillage): void {
  const gris = hex('#6e6253')
  const poil = (u: number, w: number) => assombrir(gris, 0.72 + 0.34 * Math.abs(Math.sin(u * 27 + w * 11)) + 0.14 * Math.sin(w * 40 + u * 9))
  m.os = OS.TETE
  G.nappe(m, G.nb(6, 12, 16, 28), G.nb(5, 9, 14, 24), (u, w) => {
    const [b, a] = [(u * 2 - 1) * 1.42, mix(1.02, -2.0, w)]
    const e = 0.005 * Math.sin(u * 33 + w * 21)
    return [Math.sin(b) * (0.088 + e), 1.118 + Math.cos(b) * Math.cos(a) * (0.108 + e), -0.012 + Math.cos(b) * Math.sin(a) * (0.108 + e)]
  }, { mat: MAT.CHAUME, uv: [0.5, 0.4], envers: true, t: poil })
  m.poutre([0, 1.196, 0.05], [0, 1.19, 0.142], 0.043, MAT.CHAUME, gris, G.nb(5, 8, 10, 14), 0.02)
  m.sphere(0, 1.196, 0.144, 0.0125, MAT.UNI, NOIR, 5)
  for (const s of [-1, 1]) {
    m.poutre([s * 0.05, 1.212, -0.012], [s * 0.066, 1.284, -0.022], 0.023, MAT.CHAUME, assombrir(gris, 0.7), 5, 0.002)
    if (!G.nb(0, 1, 1, 1)) continue
    m.sphere(s * 0.03, 1.222, 0.075, 0.008, MAT.UNI, NOIR, 5)
    for (const z of [0.07, 0.095, 0.12]) m.poutre([s * (0.036 - (z - 0.07) * 0.32), 1.172, z], [s * (0.034 - (z - 0.07) * 0.32), 1.15, z + 0.003], 0.0048, MAT.UNI, C.creme, 3, 0.0008)
  }
  m.os = OS.TRONC
  G.nappe(m, G.nb(6, 12, 16, 28), G.nb(5, 9, 12, 20), (u, w) => {
    const q = u * 2 - 1
    const l = mix(0.074, 0.145, lisse(0, 0.3, w)) * (1 - 0.34 * lisse(0.45, 1, w)) * (1 + 0.1 * Math.sin(w * 26 + (q > 0 ? 2 : 0)) * Math.abs(q))
    return [Math.sin(q * 1.45) * l, 1.05 - 0.42 * w - 0.09 * w * w * Math.cos(q * TAU), -0.028 - Math.cos(q * 1.45) * mix(0.062, 0.112, lisse(0, 0.35, w)) - 0.008 * Math.abs(Math.sin(u * 13))]
  }, { mat: MAT.CHAUME, uv: [0.5, 0.7], t: poil })
  // les pattes de devant, nouées sur la poitrine
  for (const s of [-1, 1]) G.tube(m, [[s * 0.1, 0.985, 0.0], [s * 0.085, 0.95, 0.07], [s * 0.03, 0.895, 0.118], [-s * 0.028, 0.845, 0.125]], (u) => 0.021 - 0.01 * u, 5, G.nb(3, 6, 8, 12), MAT.CHAUME, assombrir(gris, 0.85))
  m.os = 0
}
/** casque achéen : rangs de défenses de sanglier cousues sur le cuir, queue de crin noir */
export function casqueAcheen(m: Maillage, roi = false): void {
  m.os = OS.TETE
  const loin = !G.nb(0, 1, 1, 1)
  m.dans(0, 0.208, -0.004, 0, () => {
    if (loin) coiffe(m, [[0.116, 1.1, -0.001], [0.114, 1.13, -0.001], [0.106, 1.165, -0.001], [0.084, 1.2, -0.001], [0.045, 1.228, -0.001], [0, 1.236, -0.001]], 16, 8, MAT.UNI, (u, w) => assombrir(roi ? C.or : DEFENSES, Math.floor(w * 8 + 0.5) % 2 ? 0.62 : 0.86 + 0.16 * Math.sin(u * 100)))
    else m.sphere(0, 1.125, -0.01, 0.1, MAT.UNI, CUIR, 14, 0.112)
    for (let l = 0; l < (loin ? 0 : 4); l++) {
      // un rang de défenses fendues, cousues bord à bord ; elles se courbent, et changent de sens d'un rang à l'autre
      const n = [17, 16, 13, 9][l]
      const [r0, r1] = [[0.114, 0.115], [0.114, 0.104], [0.103, 0.081], [0.08, 0.036]][l]
      const [y0, y1] = [[1.098, 1.132], [1.133, 1.168], [1.169, 1.2], [1.201, 1.227]][l]
      const s = l % 2 ? 1 : -1
      const or = roi && l % 2 === 0
      G.nappe(m, n * 4, 3, (u, w) => {
        const f = (u * n) % 1
        const a = ((Math.floor(u * n) + Math.min(f, 0.999)) / n) * TAU + s * 0.16 * (w * w - w * 0.35)
        const r = mix(r0, r1, w) - 0.008 * Math.abs(f * 2 - 1) ** 2.5 - 0.004 * w * w
        return [Math.sin(a) * r, mix(y0, y1, w), -0.01 + Math.cos(a) * r * 1.06]
      }, { mat: or ? MAT.BRONZE : MAT.UNI, boucle: true, t: (u, w) => assombrir(or ? C.bronze : DEFENSES, (Math.abs(((u * n) % 1) * 2 - 1) > 0.8 ? 0.42 : 1) * (0.8 + 0.2 * w)) })
    }
    // les couvre-joues de cuir, lacés sous le menton
    for (const s of [-1, 1]) G.nappe(m, 4, 4, (u, w) => [s * (0.098 - 0.03 * w * w - 0.012 * Math.abs(u - 0.5)), 1.11 - w * 0.115, 0.055 - u * 0.075 + w * 0.02], { mat: MAT.UNI, envers: s > 0, t: (_, w) => assombrir(CUIR, w > 0.9 ? 0.7 : 1) })
    m.poutre([0, 1.225, -0.01], [0, 1.28, -0.01], 0.012, MAT.BRONZE, SOMBRE, 6, 0.02)
    G.tube(m, [[0, 1.275, -0.01], [0, 1.31, -0.06], [0, 1.26, -0.14], [0, 1.13, -0.175], [0, 0.97, -0.165]], (u) => 0.014 + 0.028 * Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 0.7, G.nb(5, 7, 7, 9), G.nb(6, 10, 10, 16), roi ? MAT.UNI : MAT.TEINTE, (u, w) => assombrir(roi ? ROUGE : B, (roi ? 0.75 : 0.6) + 0.5 * Math.abs(Math.sin(u * 14 + w * 5))))
    if (roi) for (const s of [-1, 1]) G.tube(m, [[s * 0.09, 1.17, 0.02], [s * 0.15, 1.2, 0.03], [s * 0.18, 1.29, 0.03]], (u) => 0.016 * (1 - u * 0.85), 6, 6, MAT.UNI, DEFENSES)
  }, 0.815)
  m.os = 0
}

// ── Qui porte quoi ──────────────────────────────────────────────────────────
/** pour chaque sorte d'homme : ses allures, et dans chacune les emblèmes et les cimiers entre lesquels choisir */
export interface Tenue {
  /** le modèle, donc la file : c'est aussi lui qui dit ce que l'homme laisse à terre */
  k: string
  /** les bits de ce qui paraît, au-dessus de la teinte */
  bits: number
}
interface Allures {
  /** les bits du bouclier, un seul paraît */
  ecu?: readonly number[]
  /** ceux du casque ; `null`, tête nue de crin */
  crin?: readonly (Cimier | null)[]
}
const ecus = (...l: Blason[]) => l.map((k) => BLASONS[k][0])
export const GARDE_ROBE: Record<string, Record<string, Allures>> = {
  soldat: { soldat: { ecu: ecus('astre', 'dauphin', 'taureau'), crin: ['bas', 'haut', null] }, soldat2: { ecu: ecus('serpent', 'tourbillon', 'dauphin') } },
  veteran: { veteran: { ecu: ecus('gorgone', 'chouette', 'astre'), crin: ['haut', 'travers', 'haut'] }, veteran2: { ecu: ecus('chouette', 'taureau', 'tourbillon'), crin: ['bas', null, 'travers'] } },
  archer: { archer: {}, archer2: {} },
  frondeur: { frondeur: {}, frondeur2: {} },
  peltaste: { peltaste: { ecu: [0, 1] }, peltaste2: { ecu: [0, 1] } },
  acheen: { acheen: { ecu: [0, 1, 2] }, acheen2: { ecu: [0, 1, 2] } },
  mercenaire: { mercenaire: { ecu: ecus('lambda', 'triskele', 'gorgone'), crin: ['haut', 'travers', 'haut'] }, mercenaire2: { ecu: ecus('triskele', 'serpent', 'lambda'), crin: ['bas', null, 'travers'] } },
  pillard: { pillard: { ecu: [0, 1] }, pillard2: { ecu: [0, 1] } },
}
/** un nombre de 0 à 1 par homme et par question ; deux questions n'ont pas la même réponse */
const sort = (seed: number, q: number): number => {
  const s = Math.sin(seed * 127.1 + q * 311.7 + 1.3) * 43758.5453
  return s - Math.floor(s)
}
/** l'armure d'un homme, tirée une fois pour toutes de son hasard à lui */
export function tenue(sorte: string, seed: number): Tenue {
  const l = GARDE_ROBE[sorte]
  if (!l) return { k: sorte, bits: 0 }
  const un = <T>(l: readonly T[], q: number): T => l[Math.floor(sort(seed, q) * l.length)]
  const k = un(Object.keys(l), 1)
  const { ecu, crin } = l[k]
  const c = crin ? un(crin, 3) : null
  return { k, bits: (ecu ? 1 << un(ecu, 2) : 0) | (c ? 1 << CIMIERS[c] : 0) }
}
/**
 * La teinte d'un homme, qui dit en plus ce qu'il porte : au-delà de 16, le rouge est une suite de bits (de 4 à 16, il est
 * aux dieux : voir `benir`). Il s'arrondit au 256e, pour que rien ne s'en perde dans les 24 bits d'un flottant.
 */
export const vetir = (t: readonly number[], bits: number): number[] => [Math.round((t[0] % 4) * 256) / 256 + 16 * bits, t[1], t[2]]
/** ceux qui n'ont pas de nom, au créneau, à l'exercice, dans les tours : chacun par son rang, toujours le même */
const rangs = new Map<string, { k: string; t: number[] }>()
export function garde(sorte: string, i: number, t: readonly number[]): { k: string; t: number[] } {
  const cle = `${sorte}/${i}/${t.join()}`
  let g = rangs.get(cle)
  if (!g) {
    const q = tenue(sorte, (i * 0.618 + 0.21) % 1)
    if (rangs.size > 400) rangs.clear()
    // la bénédiction d'un dieu est dans la teinte : elle y reste
    rangs.set(cle, (g = { k: q.k, t: vetir(t, q.bits) }))
    g.t[0] += Math.floor((t[0] % 16) / 4) * 4
  }
  return g
}
