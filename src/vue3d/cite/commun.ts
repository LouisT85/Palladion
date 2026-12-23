/*
 * ═══════════════════════════ LES ONZE DOMAINES ═══════════════════════════
 *
 * Même progression que l'art SVG, matière puis couronnement : toile et pieux au
 * niveau 1, bois et chaume au 2, pierre et tuile au 3, marbre et bronze au 4.
 * La façade regarde +Z (le sud, donc le joueur).
 */

import { alea } from '../../components/map/art'
import { C, hasard, hex, LOT_COULURE, MAT, Maillage, RIVE, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { GESTE, type Outil, type Tache } from '../travail'
import { bucrane, croisillon, etalage, glyphes, gouttes, graver, ionique, moulure, nappage, oves, palmette, rampant, rosace } from './ornements'
import { ALLIAGES, couler, degrossir, ecu, masque, moulage, type Modele } from './statuaire'

/** le petit mobilier d'un coin de quartier, autour de (x, z) : on ne le dessine que de près */
export interface Finition {
  m: Maillage
  x: number
  z: number
}

export interface Decor {
  m: Maillage
  /** foyers : x, y, z, rayon de lumière */
  feux: [number, number, number, number][]
  /** panaches : x, y, z, débit */
  fumees: [number, number, number, number][]
  /** postes de travail : x, y, z, lacet, geste */
  postes: [number, number, number, number, number][]
  /** navires à quai : x, z, lacet, échelle */
  navires: [number, number, number, number][]
  /** ce que font les travailleurs, dans le repère du monde ; à défaut, ils tiennent leur poste */
  taches: Tache[]
  /** le pas des portes : x, y, z, lacet, largeur ; on y pose une marche, voir rues.ts */
  seuils?: [number, number, number, number, number][]
  /** ce qui ne se voit que de près, bâti à la demande ; voir `Atelier.fin` */
  fins?: () => Generator<void, Finition[]>
}

export const { PI, cos, sin } = Math

/** les teintes patinées de la ville : rien n'y est blanc pur, ni tout à fait vif */
export const P = {
  creme: hex('#cbb68e'),
  sable: hex('#c2a677'),
  ocre: hex('#c4965a'),
  rose: hex('#bb8465'),
  terre: hex('#a67a52'),
  bleu: hex('#3f6a86'),
  rouge: hex('#8e3f2b'),
  vert: hex('#667349'),
  marbre: hex('#d2c3a3'),
  boisGris: hex('#83705a'),
  feuille: hex('#74834a'),
  chaume: hex('#b39461'),
} as const
export const nuancer = (t: Teinte, k: number): Teinte => [Math.min(255, t[0] * k), Math.min(255, t[1] * k), Math.min(255, t[2] * k)]
export const meler = (a: Teinte, b: Teinte, k: number): Teinte => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** une baie dans un mur : centre, appui, largeur, hauteur */
export type Baie = [x: number, y: number, w: number, h: number]

/**
 * Une étoffe qui tombe autour d'un corps. Chaque anneau : rayon, hauteur,
 * profondeur des plis, décalage en x et en z. Les normales suivent les plis.
 */
export function drape(m: Maillage, x: number, y: number, z: number, anneaux: [number, number, number, number?, number?][], ez: number, plis: number, mat: number, t: Teinte, seg = 36): void {
  const p = anneaux.map(([r, h, creux, dx = 0, dz = 0]) =>
    Array.from({ length: seg }, (_, i): V3 => {
      const a = (i / seg) * 2 * PI
      const q = r * (1 + creux * (sin(a * plis) * 0.6 + sin(a * (plis * 0.5 + 1) + 1.3) * 0.4))
      return [x + sin(a) * q + dx, y + h, z + cos(a) * q * ez + dz]
    }),
  )
  const base = m.n
  p.forEach((an, i) => {
    for (let s = 0; s <= seg; s++) {
      const k = s % seg
      const du = sub(an[(k + 1) % seg], an[(k + seg - 1) % seg])
      const dv = sub(p[Math.min(p.length - 1, i + 1)][k], p[Math.max(0, i - 1)][k])
      m.sommet(an[k], norm(cross(du, dv)), t, (s / seg) * anneaux[i][0] * 6.28, anneaux[i][1], mat)
    }
  })
  for (let i = 0; i < p.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const j = base + i * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}

export class Atelier implements Decor {
  feux: Decor['feux'] = []
  fumees: Decor['fumees'] = []
  postes: Decor['postes'] = []
  navires: Decor['navires'] = []
  taches: Decor['taches'] = []
  seuils: NonNullable<Decor['seuils']> = []
  private lacets: number[] = [0]
  private volet = 0
  /** de quoi est fait le dernier mur percé : ses baies s'encadrent en conséquence */
  private parement: number = MAT.ENDUIT
  private fines: { p: V3; lacet: number; k: number; usure: number; f: (a: Atelier) => void }[] = []
  /** `meuble` : quelqu'un viendra chercher le petit mobilier (voir finitions.ts) ; ailleurs, une statue doit se suffire */
  constructor(readonly m: Maillage, readonly meuble = false) {}

  /**
   * Le petit mobilier : lampes, coupes, gouttes sous la corniche, tapis au parapet. `f`
   * travaille ici, mais plus tard et sur un maillage à part, qui ne se dessine que de
   * près. Rien de cela n'arrête un passant, ne tombe avec le mur ni ne dérange un tirage.
   */
  fin(f: (a: Atelier) => void): void {
    if (!this.meuble) return
    const p = this.m.monde([0, 0, 0])
    const d = sub(this.m.monde([1, 0, 0]), p)
    this.fines.push({ p, lacet: Math.atan2(-d[2], d[0]), k: Math.hypot(...d), usure: this.m.usure, f })
  }
  /** `f` tire dans une graine à elle : on ajoute à un édifice sans déplacer ce qui le suit */
  apart(graine: number, f: (R: () => number) => void): void {
    const m = this.m as { rnd: () => number }
    const garde = m.rnd
    m.rnd = alea(graine)
    f(m.rnd)
    m.rnd = garde
  }
  /** rend la main entre deux objets : on meuble la ville sans que l'image s'arrête */
  *fins(): Generator<void, Finition[]> {
    const CASE = 8
    const cases = new Map<string, Finition & { a: Atelier }>()
    for (const { p, lacet, k, usure, f } of this.fines) {
      const [i, j] = [Math.floor(p[0] / CASE), Math.floor(p[2] / CASE)]
      let c = cases.get(`${i},${j}`)
      if (!c) {
        const m = new Maillage(i * 71 + j * 13 + 997)
        cases.set(`${i},${j}`, (c = { m, x: (i + 0.5) * CASE, z: (j + 0.5) * CASE, a: new Atelier(m) }))
      }
      const { a } = c
      a.m.usure = usure
      a.dans(p[0] - c.x, p[1], p[2] - c.z, lacet, () => f(a), k)
      yield
    }
    return [...cases.values()].filter((c) => c.m.n).map(({ m, x, z }) => ({ m, x, z }))
  }

  dans(x: number, y: number, z: number, a: number, f: () => void, k = 1): void {
    this.lacets.push(this.lacets[this.lacets.length - 1] + a)
    this.m.dans(x, y, z, a, f, k)
    this.lacets.pop()
  }
  poste(x: number, z: number, a = 0, geste = 1, y = 0): void {
    this.postes.push([...this.m.monde([x, y, z]), a + this.lacets[this.lacets.length - 1], geste])
  }
  /**
   * Une tâche en boucle : l'ouvrier va d'étape en étape. Chacune est
   * [x, z, lacet, durée en s, geste, outil, charge portée jusqu'à la suivante, y].
   * Une durée nulle n'est qu'un point de passage, pour contourner un obstacle.
   */
  tache(...etapes: [x: number, z: number, a: number, duree: number, geste?: number, outil?: Outil | null, charge?: Outil | null, y?: number][]): void {
    const l = this.lacets[this.lacets.length - 1]
    this.taches.push(etapes.map(([x, z, a, duree, geste = GESTE.REPOS, outil = null, charge = null, y = 0]) => ({ p: this.m.monde([x, y, z]), lacet: a + l, duree, geste, outil, charge })))
  }
  fumee(x: number, y: number, z: number, d = 1): void {
    this.fumees.push([...this.m.monde([x, y, z]), d])
  }
  flamme(x: number, y: number, z: number, h: number, lum = h * 2.2): void {
    for (let i = 0; i < 3; i++) {
      const a = (i * PI) / 3
      const c = cos(a) * h * 0.42
      const s = sin(a) * h * 0.42
      this.m.panneau([[x - c, y, z - s], [x + c, y, z + s], [x + c, y + h, z + s], [x - c, y + h, z - s]], [[-1, 0], [1, 0], [1, 1], [-1, 1]], [0, 1, 0], MAT.FEU, C.or)
    }
    if (lum > 0) this.feux.push([...this.m.monde([x, y + h * 0.6, z]), lum])
  }
  brasero(x: number, z: number, y = 0, k = 1): void {
    const { m } = this
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094
      m.poutre([x + cos(a) * 0.24 * k, y, z + sin(a) * 0.24 * k], [x + cos(a) * 0.1 * k, y + 0.85 * k, z + sin(a) * 0.1 * k], 0.025 * k, MAT.BRONZE, C.bronze, 5)
    }
    m.tour(x, y + 0.75 * k, z, [[0.06 * k, 0], [0.26 * k, 0.12 * k], [0.3 * k, 0.24 * k], [0.2 * k, 0.2 * k]], 10, MAT.BRONZE, C.bronze)
    this.flamme(x, y + 0.92 * k, z, 0.65 * k, 1.5 * k)
  }
  feuDeCamp(x: number, z: number, k = 1): void {
    const { m } = this
    for (let i = 0; i < 8; i++) m.sphere(x + cos(i * 0.785) * 0.42 * k, 0.05, z + sin(i * 0.785) * 0.42 * k, 0.13 * k, MAT.ROCHE, C.pierreSombre, 6)
    for (let i = 0; i < 4; i++) m.poutre([x + cos(i * 1.57) * 0.34 * k, 0.05, z + sin(i * 1.57) * 0.34 * k], [x, 0.35 * k, z], 0.05 * k, MAT.BOIS, C.noir, 5)
    this.flamme(x, 0.1, z, 0.8 * k, 1.7 * k)
    this.fumee(x, 1, z, 0.6)
  }

  /** un pan de mur percé, face à +Z ; ses baies ont l'épaisseur du mur. `bandes` : [hauteur, teinte] de bas en haut. */
  mur(x0: number, x1: number, y0: number, y1: number, z: number, baies: Baie[], mat: number, t: Teinte, bandes: [number, Teinte][] = [], ep = 0.14): void {
    const { m } = this
    const trie = (l: number[], a: number, b: number) => [...new Set([a, ...l, b])].filter((v) => v >= a && v <= b).sort((p, q) => p - q)
    const xs = trie(baies.flatMap(([x, , w]) => [x - w / 2, x + w / 2]), x0, x1)
    const ys = trie([...baies.flatMap(([, y, , h]) => [y, y + h]), ...bandes.map(([h]) => h)], y0, y1)
    for (let j = 0; j < ys.length - 1; j++) {
      const cy = (ys[j] + ys[j + 1]) / 2
      const c = bandes.find(([h]) => cy < h)?.[1] ?? t
      for (let i = 0; i < xs.length - 1; i++) {
        const cx = (xs[i] + xs[i + 1]) / 2
        if (baies.some(([x, y, w, h]) => Math.abs(cx - x) < w / 2 && cy > y && cy < y + h)) continue
        // le mur finit à ses deux bouts ; sous un appui, l'eau a coulé
        const pleure = baies.some(([x, y, w]) => y > y0 + 0.3 && Math.abs(cx - x) < w / 2 && Math.abs(ys[j + 1] - y) < 0.01)
        m.lot = pleure ? LOT_COULURE : 0
        m.quad([xs[i], ys[j], z], [xs[i + 1], ys[j], z], [xs[i + 1], ys[j + 1], z], [xs[i], ys[j + 1], z], mat, c, xs[i], ys[j], 0, pleure ? RIVE.TOUTES - RIVE.BAS : (i === 0 ? RIVE.GAUCHE : 0) | (i === xs.length - 2 ? RIVE.DROITE : 0))
      }
    }
    const f = z - ep
    m.lot = 0
    this.parement = mat
    for (const [x, y, w, h] of baies) {
      const [g, d, b] = [x - w / 2, x + w / 2, y + h]
      const c = nuancer(t, 0.86)
      m.quad([g, y, z], [g, y, f], [g, b, f], [g, b, z], mat, c, 0, 0, 0, RIVE.GAUCHE)
      m.quad([d, y, f], [d, y, z], [d, b, z], [d, b, f], mat, c, 0, 0, 0, RIVE.DROITE)
      m.quad([g, y, z], [d, y, z], [d, y, f], [g, y, f], mat, c)
      m.quad([g, b, f], [d, b, f], [d, b, z], [g, b, z], mat, c)
    }
  }
  /** un panneau de planches debout, face à +Z, chacune de sa nuance */
  planches(x0: number, x1: number, y0: number, y1: number, z: number, t: Teinte, larg = 0.15): void {
    const nb = Math.max(2, Math.round((x1 - x0) / larg))
    const l = (x1 - x0) / nb
    for (let i = 0; i < nb; i++) {
      const [a, b] = [x0 + i * l + 0.006, x0 + (i + 1) * l - 0.006]
      const q = z + (i % 2) * 0.008
      this.m.quad([b, y0, q], [b, y1, q], [a, y1, q], [a, y0, q], MAT.BOIS, nuancer(t, 0.84 + this.m.rnd() * 0.3), i * 1.7, 0.03, 0, RIVE.TOUTES)
    }
  }
  /** `creux` : l'embrasure est déjà taillée dans le mur, le vantail s'y enfonce */
  porte(x: number, y: number, z: number, w = 0.8, h = 1.65, t: Teinte = C.bois, creux = false): void {
    const { m } = this
    const f = creux ? z - 0.1 : z + 0.03
    this.seuils.push([...m.monde([x, y, z]), this.lacets[this.lacets.length - 1], w])
    m.quad([x - w / 2, y, f - 0.01], [x + w / 2, y, f - 0.01], [x + w / 2, y + h, f - 0.01], [x - w / 2, y + h, f - 0.01], MAT.UNI, C.noir)
    this.planches(x - w / 2, x + w / 2, y, y + h, f, t)
    // montants, linteau débordant, seuil usé
    for (const s of [-1, 1]) m.boite(x + s * (w / 2 + 0.06), y, z + 0.03, 0.12, h, 0.09, MAT.BOIS, C.boisSombre)
    m.boite(x, y + h, z + 0.04, w + 0.46, 0.15, 0.13, MAT.BOIS, P.boisGris)
    m.boite(x, y - 0.02, z + 0.12, w + 0.36, 0.09, 0.34, MAT.PIERRE, nuancer(C.pierreClaire, 0.92))
    for (const k of [0.16, 0.8]) {
      m.boite(x, y + h * k, f + 0.02, w * 0.96, 0.1, 0.035, MAT.BOIS, nuancer(t, 0.78))
      // pentures de bronze et leurs clous
      m.boite(x - w * 0.16, y + h * k + 0.035, f + 0.04, w * 0.62, 0.032, 0.014, MAT.BRONZE, C.bronze)
      for (let i = 0; i < 4; i++) m.clou(x - w * 0.42 + i * w * 0.18, y + h * k + 0.05, f + 0.047, 0.017, MAT.BRONZE, C.bronze)
    }
    // les clous de la traverse, à grosse tête, et la plaque où l'on heurte
    for (const k of [0.32, 0.64]) for (let i = 0; i < 5; i++) m.clou(x + ((i - 2) * w) / 5.4, y + h * k, f + 0.008, 0.021, MAT.BRONZE, nuancer(C.bronze, 0.75))
    m.boite(x + w * 0.32, y + h * 0.44, f + 0.012, 0.1, 0.17, 0.012, MAT.BRONZE, nuancer(C.bronze, 0.82))
    for (let i = 0; i < 8; i++) {
      const [a, b] = [i * 0.785, (i + 1) * 0.785]
      m.poutre([x + w * 0.32 + sin(a) * 0.045, y + h * 0.48 + cos(a) * 0.045, f + 0.045], [x + w * 0.32 + sin(b) * 0.045, y + h * 0.48 + cos(b) * 0.045, f + 0.045], 0.009, MAT.BRONZE, C.bronze, 4)
    }
  }
  fenetre(x: number, y: number, z: number, w = 0.46, h = 0.58, volet: Teinte | null = C.bleu, creux = false): void {
    const { m } = this
    const f = creux ? z - 0.13 : z + 0.012
    m.quad([x - w / 2, y, f], [x + w / 2, y, f], [x + w / 2, y + h, f], [x - w / 2, y + h, f], MAT.FENETRE, C.noir)
    // la grille de bois, l'appui et le linteau
    const g = creux ? z - 0.05 : z + 0.03
    for (const k of [-0.25, 0, 0.25]) m.boite(x + k * w, y, g, 0.028, h, 0.028, MAT.BOIS, C.boisSombre)
    for (const k of [0.33, 0.67]) m.boite(x, y + h * k, g, w, 0.028, 0.032, MAT.BOIS, C.boisSombre)
    // l'appui goutte loin du mur, le linteau y porte de part et d'autre
    m.boite(x, y - 0.06, z + 0.06, w + 0.3, 0.06, 0.2, MAT.PIERRE, C.pierreClaire, true)
    m.boite(x, y - 0.1, z + 0.02, w + 0.18, 0.04, 0.14, MAT.PIERRE, nuancer(C.pierreClaire, 0.86), true)
    m.boite(x, y + h, z + 0.03, w + 0.36, 0.11, 0.15, MAT.BOIS, P.boisGris, true)
    if (creux && w > 0.3) {
      // le tour de la baie : chaux épaisse sur un mur enduit, pierre dressée sur un mur de pierre
      const [mt, ct]: [number, Teinte] = this.parement === MAT.ENDUIT ? [MAT.ENDUIT, nuancer(P.creme, 1.12)] : [MAT.PIERRE, C.pierreClaire]
      for (const s of [-1, 1]) m.boite(x + s * (w / 2 + 0.042), y, z, 0.084, h, 0.05, mt, ct)
    } else if (!creux) for (const s of [-1, 1]) m.boite(x + s * (w / 2 + 0.035), y, z + 0.02, 0.07, h, 0.07, MAT.BOIS, P.boisGris)
    if (volet)
      for (const s of [-1, 1]) {
        // les battants bâillent : aucun n'est plaqué au mur
        const lv = w * 0.52
        this.volet = (this.volet % 255) + 1
        m.marque = this.volet
        this.dans(x + s * (w / 2 + 0.05), y, z + 0.05, -s * (0.22 + m.rnd() * 0.5), () => {
          const [a, b] = s > 0 ? [0, lv] : [-lv, 0]
          const [mi, li] = [(a + b) / 2, lv - 0.07]
          // une nuance par lame ; le reste du décor compte sur ces tirages, un par planche d'autrefois
          const tir = Array.from({ length: Math.max(2, Math.round(lv / 0.11)) }, () => 0.84 + m.rnd() * 0.3)
          for (const u of [a + s * 0.018, b - s * 0.018]) m.boite(u, 0, 0.02, 0.036, h, 0.036, MAT.BOIS, nuancer(volet, tir[0]), true)
          for (const k of [0, h * 0.5 - 0.02, h - 0.045]) m.boite(mi, k, 0.02, li + 0.01, 0.045, 0.03, MAT.BOIS, nuancer(volet, tir[1]), true)
          // les lames inclinées laissent l'air et refusent le soleil
          const pas = 0.052
          for (const [d, f] of [[0.05, h * 0.5 - 0.03], [h * 0.5 + 0.035, h - 0.055]])
            for (let v = d, i = 0; v < f - 0.02; v += pas, i++) m.quad([mi - li / 2, v, 0.036], [mi + li / 2, v, 0.036], [mi + li / 2, v + pas * 1.05, 0.006], [mi - li / 2, v + pas * 1.05, 0.006], MAT.BOIS, nuancer(volet, tir[i % tir.length] * (0.94 + hasard(i + x * 9, 3) * 0.14)), v * 3, i * 0.031, 0, RIVE.BAS | RIVE.HAUT)
          // les pentures
          for (const k of [0.13, 0.8]) m.boite(mi - s * lv * 0.12, h * k, 0.041, lv * 0.7, 0.024, 0.008, MAT.BRONZE, nuancer(C.bronze, 0.6))
        })
        m.marque = 0
      }
  }

  /**
   * Un toit de `Maillage.toit`, habillé : tuiles couvre-joints en relief et leurs
   * abouts, ou franges de chaume, et les chevrons qui portent l'avant-toit.
   */
  toiture(x: number, y: number, z: number, w: number, d: number, h: number, mat: number, t: Teinte, pignon: Teinte, matPignon: number, deb = 0.35, riche = false): void {
    const { m } = this
    // pas deux toits du même four ni de la même moisson
    if (mat === MAT.TUILE) t = nuancer(meler(t, [176, 132, 92], m.rnd() * 0.42), 0.88 + m.rnd() * 0.16)
    else if (mat === MAT.CHAUME) t = nuancer(meler(P.chaume, [150, 142, 122], m.rnd() * 0.5), 0.92 + m.rnd() * 0.14)
    m.toit(x, y, z, w, d, h, mat, t, pignon, matPignon, deb)
    const p = h / (d / 2)
    const [a, b] = [x - w / 2 - deb, x + w / 2 + deb]
    const zb = d / 2 + deb
    const l = Math.hypot(zb, zb * p)
    const [cz, cy] = [zb / l, (zb * p) / l]
    // les pannes percent les pignons et portent la rive
    if (deb > 0.2 && matPignon !== MAT.UNI)
      for (const k of [-1, 1]) {
        const [xi, xe] = [x + k * (w / 2 - 0.06), x + k * (w / 2 + deb - 0.07)]
        for (const [q, c] of [[0, 0.085], [-0.62, 0.065], [0.62, 0.065]]) m.boite((xi + xe) / 2, y + h * (1 - Math.abs(q)) - c * 1.7 + 0.02, z + (q * d) / 2, Math.abs(xe - xi), c * 1.6, c * 1.5, MAT.BOIS, C.bois, true)
      }
    for (const s of [1, -1]) {
      // un point du pan : `v` depuis l'égout, `e` au-dessus des tuiles
      const en = (u: number, v: number, e: number): V3 => [u, y - deb * p + 0.16 + v * cy + e * cz, z + s * (zb - v * cz + e * cy)]
      for (let u = a + 0.2; u < b - 0.1; u += 0.46) m.poutre([u, y - 0.05, z + s * (d / 2 - 0.05)], [u, y - deb * p - 0.05, z + s * (zb + 0.03)], 0.042, MAT.BOIS, C.boisSombre, 4)
      if (mat === MAT.TUILE) {
        const rangs = Math.ceil(l / 0.42)
        const [haut, trav, nor]: V3[] = [[0, cy, -s * cz], [s, 0, 0], [0, cz, s * cy]]
        // la matière dessine ses dos de tuile à 0,15 modulo 0,30 : le relief se pose dessus
        const u0 = s > 0 ? Math.ceil((a - 0.1) / 0.3) * 0.3 + 0.15 : 2 * b - Math.floor((2 * b - a - 0.2) / 0.3) * 0.3 - 0.15
        for (let u = u0; u < b - 0.04; u += 0.3) {
          for (let r = 0; r < rangs; r++) {
            const c = nuancer(t, 0.78 + m.rnd() * 0.44)
            // le vent en a déplacé quelques-unes, une ou deux ont glissé, d'autres manquent
            const g = u * 13.7 + r * 5.3 + s * 71 + x * 3 + z
            const q = hasard(g, 5)
            if (r && q < 0.022) continue
            const v0 = r * 0.42 - 0.03 - (r && q > 0.955 ? 0.05 + hasard(g, 6) * 0.1 : 0)
            const L = Math.min(l, v0 + 0.46) - v0
            const dev = (hasard(g, 7) - 0.5) * (q > 0.9 ? 0.16 : 0.05)
            const h2: V3 = [trav[0] * dev, haut[1], haut[2]]
            m.tuile(en(u + (hasard(g, 8) - 0.5) * 0.016, v0, 0.012), h2, trav, nor, L, 0.08, 0.063, r * 0.42 - 0.03, c, r > 0 && r < 7)
            if (r === 0) {
              // l'about : un disque d'argile, une palmette sur les toits nobles
              const o = m.sommet(en(u, v0, 0), [0, -0.2, s * 0.98], c, 0.15, 0.2, MAT.TUILE)
              const hp = riche ? 0.24 : 0.09
              for (let k = 0; k <= 6; k++) m.sommet(en(u - cos((k / 6) * PI) * 0.085 * s, v0, sin((k / 6) * PI) * (k === 3 ? hp * 1.15 : hp)), [0, -0.2, s * 0.98], c, 0.15 + k * 0.01, 0.2 + sin((k / 6) * PI) * 0.05, MAT.TUILE)
              for (let k = 1; k <= 6; k++) m.idx.push(o, o + k + 1, o + k)
            }
          }
          // entre deux couvrantes, la courante avance et goutte : l'égout ondule
          if (u + 0.24 > b) continue
          const i = m.n
          const c = nuancer(t, 0.72 + hasard(u * 9.1 + s, 9) * 0.34)
          const e = 0.045 + hasard(u * 5.3 + s, 10) * 0.03
          for (const [k, up] of [[-0.09, 0.045], [-0.04, 0.008], [0.04, 0.008], [0.09, 0.045]]) {
            m.sommet(en(u + 0.15 + k * s, -e, up), [-k * 5 * s, cz, s * cy], c, 0.28, 0.05, mat)
            m.sommet(en(u + 0.15 + k * s, 0.1, up - 0.004), [-k * 5 * s, cz, s * cy], c, 0.28, 0.2, mat)
            m.sommet(en(u + 0.15 + k * s, -e + 0.004, up - 0.022), [0, -0.3, s * 0.95], nuancer(c, 0.8), 0.28, 0.2, mat)
          }
          for (let k = 0; k < 9; k += 3) m.idx.push(i + k, i + k + 3, i + k + 4, i + k, i + k + 4, i + k + 1, i + k + 2, i + k + 5, i + k + 3, i + k + 2, i + k + 3, i + k)
        }
        // les tuiles de rive coiffent la planche, au bord des pignons
        for (const [k, u] of [[-1, a + 0.02], [1, b - 0.02]] as const)
          for (let r = 0; r < rangs; r++) {
            const g = r * 7.7 + k * 31 + s * 17 + x + z * 3
            const v0 = r * 0.42 - 0.05
            m.tuile(en(u + (hasard(g, 1) - 0.5) * 0.014, v0, 0.0), haut, trav, nor, Math.min(l, v0 + 0.47) - v0, 0.098, 0.08, r * 0.42 - 0.05, nuancer(t, 0.8 + hasard(g, 2) * 0.36), r < 7, 0.25)
          }
      } else if (mat === MAT.CHAUME) {
        // les rangs, la frange et le faîte sont dans `toit` (voir chaume.ts) ; la frange d'autrefois tirait
        // deux nombres par touffe, et ce qui suit dans l'édifice est semé d'après eux
        for (let u = a; u < b; u += 0.13) void (m.rnd() + m.rnd())
      }
    }
  }

  /** maison à pignons : murs percés, toit, porte au sud, fenêtres, cheminée au besoin */
  maison(w: number, d: number, h: number, o: { mur?: number; t?: Teinte; toit?: number; tt?: Teinte; pente?: number; porte?: number | null; fen?: number[]; volet?: Teinte | null; soub?: boolean; cheminee?: number; haut?: boolean; bande?: Teinte | null } = {}): void {
    const { m } = this
    const mur = o.mur ?? MAT.ENDUIT
    const t = o.t ?? P.creme
    const toit = o.toit ?? MAT.TUILE
    const pente = o.pente ?? d * 0.3
    if (o.soub ?? mur === MAT.ENDUIT) m.boite(0, 0, 0, w + 0.12, 0.24, d + 0.12, MAT.MOELLON, C.pierre)
    const bande = o.bande === undefined ? (mur === MAT.ENDUIT && toit === MAT.TUILE ? [P.bleu, P.rouge, P.terre][Math.floor(m.rnd() * 3)] : null) : o.bande
    this.murs(w, d, 0, h, { mur, t, bande, porte: o.porte === null ? null : (o.porte ?? 0), fen: o.fen ?? [], volet: o.volet === undefined ? P.bleu : o.volet, haut: o.haut })
    this.toiture(0, h, 0, w, d, pente, toit, o.tt ?? (toit === MAT.TUILE ? C.toit : C.chaume), t, mur)
    if (o.cheminee !== undefined) this.cheminee(o.cheminee, h, -d * 0.22, pente + 0.55)
  }
  /** les quatre murs d'un étage : `fen` en façade, une baie sur chaque côté et au dos si `haut` */
  murs(w: number, d: number, y: number, h: number, o: { mur: number; t: Teinte; bande: Teinte | null; porte: number | null; fen: number[]; volet: Teinte | null; haut?: boolean; percer?: (x: number, y: number, z: number, w: number, h: number) => void }): void {
    const bandes: [number, Teinte][] = o.bande ? [[y + 0.86, o.bande], [y + 0.92, nuancer(o.bande, 0.6)]] : []
    const hp = Math.min(1.65, h * 0.75)
    const hf = Math.min(0.62, h * 0.3)
    const yf = y + h * 0.42
    for (let i = 0; i < 4; i++) {
      const [l, p] = i % 2 ? [d, w] : [w, d]
      const portes: Baie[] = i === 0 && o.porte !== null ? [[o.porte, y, 0.8, hp]] : []
      const fens: Baie[] = i === 0 ? o.fen.filter((f) => o.porte === null || Math.abs(f - o.porte) > 0.66).map((f) => [f, yf, 0.46, hf]) : o.haut ? (i === 2 && w > 2.6 ? [-w * 0.24, w * 0.24] : [0]).map((f) => [f, yf + 0.06, 0.4, hf * 0.9]) : []
      this.dans(0, 0, 0, (i * PI) / 2, () => {
        this.mur(-l / 2, l / 2, y, y + h, p / 2, [...portes, ...fens], o.mur, o.t, bandes)
        for (const [x, b, u, v] of portes) if (o.percer) o.percer(x, b, p / 2, u, v)
          else this.porte(x, b, p / 2, u, v, nuancer(C.bois, 0.9), true)
        for (const [x, b, u, v] of fens) this.fenetre(x, b, p / 2, u, v, i === 0 ? o.volet : null, true)
      })
    }
  }
  cheminee(x: number, y: number, z: number, h: number): void {
    const { m } = this
    m.boite(x, y - 0.3, z, 0.46, h + 0.3, 0.46, MAT.ENDUIT, P.sable)
    m.boite(x, y + h, z, 0.58, 0.07, 0.58, MAT.PIERRE, C.pierre, true)
    for (const s of [-1, 1]) m.boite(x + s * 0.2, y + h + 0.07, z, 0.09, 0.16, 0.46, MAT.ENDUIT, nuancer(P.sable, 0.7))
    // deux tuiles plates en chevron, noircies au bord
    for (const g of [-1, 1]) {
      const [e, f]: V3[] = [[x + g * 0.36, y + h + 0.19, z], [x, y + h + 0.4, z]]
      for (const q of [-0.2, 0, 0.2]) {
        const c = nuancer(C.toitSombre, 0.72 + m.rnd() * 0.3)
        const [a, b] = [z + q - 0.094, z + q + 0.094]
        for (const [k, k2] of [[0, 1], [-0.045, -1]] as const) {
          const l: [V3, V3, V3, V3] = [[e[0], e[1] + k, b], [e[0], e[1] + k, a], [f[0], f[1] + k, a], [f[0], f[1] + k, b]]
          if (g * k2 > 0) m.quad(...l, MAT.UNI, c)
          else m.quad(l[1], l[0], l[3], l[2], MAT.UNI, c)
        }
      }
    }
    m.poutre([x, y + h + 0.4, z - 0.31], [x, y + h + 0.4, z + 0.31], 0.045, MAT.UNI, C.toitSombre, 6)
    this.fumee(x, y + h + 0.4, z, 1)
  }

  colonne(x: number, z: number, y: number, h: number, r: number, mat: number = MAT.MARBRE, t: Teinte = P.marbre): void {
    const { m } = this
    if (mat === MAT.BOIS) {
      if (r < 0.09) {
        m.poutre([x, y, z], [x, y + h * 0.93, z], r, mat, t, 10, r * 0.86)
        m.boite(x, y - 0.02, z, r * 3, 0.1, r * 3, MAT.PIERRE, C.pierre)
      } else {
        // un vrai poteau : renflé, tourné en coussin sous la planche qui porte la poutre, sur une pierre ronde
        const f = h * 0.93
        m.tour(x, y - 0.02, z, [[r * 1.75, 0], [r * 1.8, 0.05], [r * 1.5, 0.1], [0, 0.1]], 12, MAT.PIERRE, C.pierre)
        m.tour(x, y, z, [[r * 0.94, 0.06], [r, f * 0.35], [r * 0.92, f * 0.78]], 12, mat, t)
        m.tour(x, y, z, [[r * 0.92, f * 0.78], [r * 1.06, f * 0.79], [r * 1.06, f * 0.82], [r * 0.9, f * 0.83]], 12, mat, nuancer(t, 0.72))
        m.tour(x, y, z, [[r * 0.9, f * 0.83], [r * 0.9, f * 0.9], [r * 1.4, f * 0.95], [r * 1.44, f * 0.975], [r * 1.2, f]], 12, mat, nuancer(t, 0.95))
      }
      m.boite(x, y + h * 0.93, z, r * 2.9, h * 0.07, r * 2.4, mat, nuancer(t, 0.86), true)
      return
    }
    // fût dorique : vingt cannelures à arêtes vives, renflé puis aminci, sans base
    const nc = r < 0.14 ? 12 : r < 0.24 ? 16 : 20
    const u = [0, 0.3, 0.62, 0.9]
    // le pied garde la poussière et l'eau des dalles, le haut l'ombre du toit
    const c = [0.8, 0.99, 1.01, 0.91].map((k) => nuancer(t, k))
    const base = m.n
    for (const [l, v] of u.entries()) {
      const q = r * (1 - 0.21 * Math.pow(v / 0.9, 1.8))
      for (let i = 0; i < nc; i++)
        for (let j = 0; j < 3; j++) {
          const a = ((i + j / 2) / nc) * 2 * PI
          const n = a + (1 - j) * 0.62
          const e = j === 1 ? q * (nc < 16 ? 0.9 : 0.93) : q
          m.sommet([x + sin(a) * e, y + h * v, z + cos(a) * e], norm([sin(n), 0.04, cos(n)]), j === 1 ? nuancer(c[l], 0.86) : c[l], a * r, y + h * v, mat)
        }
    }
    for (let k = 0; k < u.length - 1; k++)
      for (let i = 0; i < nc; i++)
        for (let j = 0; j < 2; j++) {
          const b = base + (k * nc + i) * 3 + j
          m.idx.push(b, b + 1, b + nc * 3 + 1, b, b + nc * 3 + 1, b + nc * 3)
        }
    // gorgerin, annelets, échine en coussin, tailloir
    const q = r * 0.79
    const [g, e] = [y + h * 0.9, h * 0.0045]
    // deux annelets, rougis comme on le voit encore au fond des creux
    m.tour(x, g, z, [[q * 0.99, -e], [q * 1.07, -e * 0.2], [q * 1.12, e * 1]], 14, MAT.ENDUIT, P.rouge)
    m.galbe(x, g, z, [[q * 1.12, e], [q * 1.38, h * 0.021], [q * 1.6, h * 0.037], [q * 1.64, h * 0.045], [q * 1.54, h * 0.05]], 16, mat, t, 1, 1)
    m.boite(x, y + h * 0.95, z, r * 2.72, h * 0.05, r * 2.72, mat, nuancer(t, 1.03), true)
    this.fin((a) => a.m.boite(x, y + h * 0.988, z, r * 2.84, h * 0.0115, r * 2.84, mat, nuancer(t, 1.06), true))
  }

  /** la colonne ionique, plus fine : base à deux tores, fût à filets, crosses. Pour les étages */
  colonnette(x: number, z: number, y: number, h: number, r: number, t: Teinte = P.marbre): void {
    const { m } = this
    m.boite(x, y, z, r * 2.9, r * 0.36, r * 2.9, MAT.MARBRE, t)
    m.galbe(x, y + r * 0.36, z, [[r * 1.42, 0], [r * 1.46, r * 0.2], [r * 1.18, r * 0.36], [r * 1.12, r * 0.5], [r * 1.3, r * 0.64], [r * 1.05, r * 0.82]], 12, MAT.MARBRE, t, 1, 1)
    const [y0, y1] = [y + r * 1.15, y + h - r * 1.02]
    const nc = 12
    const base = m.n
    for (const [v, k] of [[0, 1], [0.45, 0.97], [1, 0.84]]) for (let i = 0; i < nc; i++) for (let j = 0; j < 4; j++) {
      // le filet, puis le creux
      const a = ((i + [0, 0.26, 0.63, 1][j]) / nc) * 2 * PI
      const e = r * k * (j === 2 ? 0.88 : 1)
      const n = a + [0, 0.3, 0, -0.3][j]
      m.sommet([x + sin(a) * e, y0 + (y1 - y0) * v, z + cos(a) * e], [sin(n), 0, cos(n)], j === 2 ? nuancer(t, 0.8) : t, a * r, y0 + (y1 - y0) * v, MAT.MARBRE)
    }
    for (let k = 0; k < 2; k++) for (let i = 0; i < nc; i++) for (let j = 0; j < 3; j++) {
      const b = base + (k * nc + i) * 4 + j
      m.idx.push(b, b + 1, b + nc * 4 + 1, b, b + nc * 4 + 1, b + nc * 4)
    }
    ionique(m, x, y1, z, r * 0.95, MAT.MARBRE, t)
    this.fin((a) => oves(a.m, x, y1, z, r * 0.95, MAT.MARBRE, t))
  }

  /** portique : colonnes alignées, entablement, toit ; `passage` ouvre le mur du fond en son milieu */
  portique(w: number, d: number, h: number, nb: number, bois = false, passage = 0, couvert = true, axe = 0, fin = false): void {
    const { m } = this
    const mat = bois ? MAT.BOIS : MAT.MARBRE
    const t = bois ? C.bois : P.marbre
    const mur = bois ? P.sable : P.ocre
    m.boite(0, 0, 0, w + 0.5, 0.12, d + 0.9, MAT.PIERRE, C.pierre)
    m.boite(0, 0.12, 0, w + 0.3, 0.1, d + 0.6, MAT.PIERRE, C.pierreClaire)
    const bandes: [number, Teinte][] = [[1.02, P.rouge], [1.1, C.creme], [1.16, P.bleu]]
    const baie: Baie[] = passage ? [[axe, 0.22, passage, 1.95]] : []
    this.mur(-w / 2, w / 2, 0.22, h, -d / 2 + 0.24, baie, MAT.ENDUIT, mur, bandes, 0.24)
    this.dans(0, 0, -d / 2, PI, () => this.mur(-w / 2, w / 2, 0.22, h, 0, baie.map(([x, ...q]) => [-x, ...q]), MAT.ENDUIT, P.sable, [[0.75, C.pierre]], 0.01))
    if (passage) {
      for (const s of [-1, 1]) m.boite(axe + s * (passage / 2 + 0.09), 0.22, -d / 2 + 0.12, 0.18, 1.95, 0.34, MAT.PIERRE, C.pierreClaire)
      m.boite(axe, 2.17, -d / 2 + 0.12, passage + 0.6, 0.2, 0.36, MAT.PIERRE, C.pierreClaire, true)
    }
    for (const s of [-1, 1]) {
      m.boite((s * (w - 0.24)) / 2, 0.22, -d * 0.12, 0.24, h - 0.22, d * 0.7, MAT.ENDUIT, mur)
      // l'ante, qui répond aux colonnes
      m.boite((s * (w - 0.26)) / 2, 0.22, d * 0.24, 0.32, h - 0.22, 0.3, bois ? MAT.BOIS : MAT.PIERRE, bois ? C.bois : C.pierreClaire)
    }
    for (let i = 0; i < nb; i++) {
      const x = -w / 2 + 0.25 + ((w - 0.5) * i) / (nb - 1)
      if (bois) this.colonne(x, d / 2 - 0.15, 0.22, h - 0.22, 0.1, MAT.BOIS, C.bois)
      else if (fin) this.colonnette(x, d / 2 - 0.2, 0.22, h - 0.22, 0.13)
      else this.colonne(x, d / 2 - 0.2, 0.22, h - 0.22, 0.17)
    }
    // les bancs où l'on discute à l'ombre
    for (const s of passage ? [-1, 1] : [0]) {
      const lb = passage ? (w - passage) / 2 - 0.9 - s * axe : w - 1.2
      const x = s ? axe + s * (passage / 2 + 0.3 + lb / 2) : 0
      m.boite(x, 0.56, -d / 2 + 0.46, lb, 0.08, 0.4, bois ? MAT.BOIS : MAT.PIERRE, bois ? C.boisClair : C.pierreClaire, true)
      for (const q of [-1, 0, 1]) {
        m.boite(x + q * (lb / 2 - 0.15), 0.22, -d / 2 + 0.44, 0.14, 0.34, 0.3, MAT.PIERRE, C.pierre)
        // le pied se tourne en patte de lion
        if (!bois) for (const g of [-1, 1]) m.sphere(x + q * (lb / 2 - 0.15) + g * 0.035, 0.26, -d / 2 + 0.6, 0.045, MAT.PIERRE, C.pierreClaire, 6)
      }
    }
    // le plafond se voit d'en bas : des solives, et entre elles des caissons peints
    const ns = Math.round(w / 0.62)
    for (let i = 0; i <= ns; i++) m.boite(-w / 2 + 0.2 + (i * (w - 0.4)) / ns, h - 0.1, 0.05, 0.11, 0.12, d - 0.35, MAT.BOIS, i % 2 ? C.bois : C.boisSombre, true)
    m.boite(0, h - 0.17, -d / 2 + 0.3, w - 0.5, 0.09, 0.12, MAT.BOIS, C.boisSombre, true)
    m.boite(0, h, 0, w + 0.1, 0.3, d + 0.1, mat, t, true)
    if (!bois) {
      const nt = Math.round(w / 0.42)
      for (let i = 0; i <= nt; i++) this.triglyphe(-w / 2 + (i * w) / nt, h + 0.1, d / 2 + 0.05, 0.17, 0.2)
      m.boite(0, h + 0.075, d / 2 + 0.06, w + 0.14, 0.025, 0.05, MAT.MARBRE, t)
      // les triglyphes tournent l'angle ; une corniche les abrite
      for (const s of [-1, 1]) this.dans((s * (w + 0.1)) / 2, 0, 0, (s * PI) / 2, () => {
        const nc = Math.round(d / 0.42)
        for (let i = 0; i <= nc; i++) this.triglyphe(-d / 2 + (i * d) / nc, h + 0.1, 0, 0.17, 0.2)
      })
      moulure(m, 0, h + 0.27, 0, w + 0.1, d + 0.1, [[0, 0], [0.02, 0.018], [0.081, 0.057], [0.13, 0.09], [0.13, 0.11], [0, 0.11]], MAT.MARBRE, t)
      this.fin((a) => {
        for (let i = 0; i <= nt; i++) gouttes(a.m, -w / 2 + (i * w) / nt, h + 0.078, d / 2 + 0.075, 0.16, 5, 0.012, t)
        for (let i = 0; i < nt; i++) if (i % 2) rosace(a.m, -w / 2 + ((i + 0.5) * w) / nt, h + 0.19, d / 2 + 0.055, 0.075, 8, MAT.MARBRE, nuancer(P.rouge, 1.15))
          else a.m.dans(-w / 2 + ((i + 0.5) * w) / nt, h + 0.19, d / 2 + 0.052, 0, () => ecu(a.m, 0.075, 'nu', i % 4 ? P.bleu : null, 14))
      })
    }
    if (!bois) this.pilastres(w, d, h, passage, axe)
    if (couvert) this.toiture(0, h + 0.3, 0, w, d, d * 0.26, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT)
  }
  /** le dos et les côtés d'un portique regardent d'autres rues : des pilastres, et des jours hauts entre eux */
  private pilastres(w: number, d: number, h: number, passage: number, axe: number): void {
    const { m } = this
    const [y, l] = [0.22, h - 0.22]
    const pil = (x: number, z: number) => {
      m.boite(x, y, z, 0.3, l, 0.09, MAT.PIERRE, C.pierreClaire)
      m.boite(x, y, z, 0.38, 0.16, 0.15, MAT.PIERRE, C.pierreClaire)
      this.fin((a) => moulure(a.m, x, y + l - 0.17, z, 0.3, 0.09, [[0, 0], [0.02, 0.02], [0.02, 0.05], [0.05, 0.1], [0.05, 0.17]], MAT.PIERRE, C.pierreClaire, 11))
    }
    const jour = (x: number, z: number) => {
      const b = y + l * 0.56
      m.boite(x, b, z, 0.36, 0.5, 0.02, MAT.UNI, C.noir)
      this.fin((a) => croisillon(a.m, x - 0.18, x + 0.18, b, b + 0.5, z + 0.02, C.bronze, 3))
      m.boite(x, b - 0.07, z + 0.02, 0.56, 0.07, 0.12, MAT.PIERRE, C.pierreClaire, true)
      m.boite(x, b + 0.5, z + 0.02, 0.56, 0.1, 0.1, MAT.PIERRE, C.pierreClaire, true)
    }
    this.dans(0, 0, 0, PI, () => {
      // des travées égales de part et d'autre du passage, ou d'un bout à l'autre
      for (const [a, b] of passage ? [[-w / 2 + 0.3, -axe - passage / 2 - 0.37], [-axe + passage / 2 + 0.37, w / 2 - 0.3]] : [[-w / 2 + 0.3, w / 2 - 0.3]]) {
        const nb = Math.max(1, Math.round((b - a) / 2.1))
        for (let i = 0; i <= nb; i++) {
          pil(a + ((b - a) * i) / nb, d / 2 + 0.04)
          if (i < nb) jour(a + ((b - a) * (i + 0.5)) / nb, d / 2 + 0.015)
        }
      }
    })
    for (const s of [-1, 1]) this.dans(0, 0, 0, (s * PI) / 2, () => {
      pil(s * d * 0.36, w / 2 + 0.03)
      pil(-s * d * 0.1, w / 2 + 0.03)
      jour(s * d * 0.13, w / 2 + 0.012)
    })
  }
  /** trois montants peints, taillés à arêtes vives, face à +Z */
  triglyphe(x: number, y: number, z: number, w: number, h: number): void {
    glyphes(this.m, x, y, z, w, h, P.bleu, w * 0.19)
  }

  amphore(x: number, z: number, k = 1, y = 0): void {
    const { m } = this
    const t = nuancer([C.argile, P.terre, P.rose, [150, 92, 58] as Teinte][Math.floor(m.rnd() * 4)], 0.85 + m.rnd() * 0.25)
    m.galbe(x, y, z, [[0.06 * k, 0], [0.1 * k, 0.05 * k], [0.19 * k, 0.24 * k], [0.2 * k, 0.36 * k], [0.12 * k, 0.48 * k], [0.07 * k, 0.55 * k], [0.075 * k, 0.61 * k], [0.11 * k, 0.65 * k], [0.06 * k, 0.64 * k]], 10, MAT.UNI, t, 1, k < 0.6 ? 1 : 2)
    m.tour(x, y + 0.6 * k, z, [[0.065 * k, 0], [0, 0.002]], 9, MAT.UNI, C.noir)
    // une bande peinte, et deux anses
    m.tour(x, y + 0.29 * k, z, [[0.2 * k, 0], [0.206 * k, 0.03 * k], [0.203 * k, 0.06 * k]], 11, MAT.UNI, nuancer(t, 0.5))
    const a = m.rnd() * 3
    for (const s of [-1, 1]) {
      const p = ([[0.07, 0.6], [0.17, 0.55], [0.14, 0.42]] as const).map(([r, h]): V3 => [x + s * cos(a) * r * k, y + h * k, z + s * sin(a) * r * k])
      for (let i = 0; i < 2; i++) m.poutre(p[i], p[i + 1], 0.018 * k, MAT.UNI, t, 4)
    }
  }
  caisse(x: number, z: number, k = 0.55, a = 0.2, y = 0): void {
    const { m } = this
    this.dans(x, y, z, a, () => {
      m.boite(0, 0, 0, k * 0.94, k * 0.94, k * 0.94, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3))
      for (const u of [-1, 1]) for (const v of [-1, 1]) m.boite((u * k) / 2.1, 0, (v * k) / 2.1, k * 0.13, k, k * 0.13, MAT.BOIS, C.boisSombre)
      for (const h of [0, 0.87]) for (const s of [-1, 1]) {
        m.boite(0, k * h, (s * k) / 2.05, k, k * 0.13, k * 0.07, MAT.BOIS, C.bois)
        m.boite((s * k) / 2.05, k * h, 0, k * 0.07, k * 0.13, k, MAT.BOIS, C.bois)
      }
    })
  }
  sacs(x: number, z: number, n = 3): void {
    for (let i = 0; i < n; i++) this.m.sphere(x + (i % 2) * 0.36, 0.2 + Math.floor(i / 2) * 0.26, z + (i % 3) * 0.12, 0.23, MAT.ENDUIT, C.stucOcre, 7, 0.2)
  }
  tonneau(x: number, z: number): void {
    const { m } = this
    m.galbe(x, 0, z, [[0.21, 0], [0.265, 0.2], [0.27, 0.42], [0.22, 0.64], [0.2, 0.64], [0.19, 0.58]], 12, MAT.BOIS, C.bois, 1, 2)
    m.tour(x, 0.58, z, [[0.2, 0], [0, 0.005]], 12, MAT.BOIS, C.boisClair)
    for (const [h, r] of [[0.1, 0.247], [0.48, 0.264]]) m.tour(x, h, z, [[r, 0], [r + 0.012, 0.02], [r, 0.045]], 12, MAT.BRONZE, C.boisSombre)
  }
  /** un panier tressé, plein à ras bord si `t` est donné */
  panier(x: number, z: number, k = 1, t: Teinte | null = null, y = 0): void {
    const { m } = this
    m.tour(x, y, z, [[0.13 * k, 0], [0.19 * k, 0.12 * k], [0.2 * k, 0.22 * k], [0.18 * k, 0.22 * k], [0.15 * k, 0.1 * k]], 10, MAT.CHAUME, nuancer(C.chaume, 0.85))
    m.tour(x, y + 0.2 * k, z, [[0.2 * k, 0], [0.215 * k, 0.02 * k], [0.2 * k, 0.04 * k]], 10, MAT.CHAUME, C.boisSombre)
    if (!t) return void m.tour(x, y + 0.06 * k, z, [[0.17 * k, 0], [0, 0.01]], 10, MAT.UNI, C.boisSombre)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4
      const r = 0.05 * Math.sqrt(i) * k
      m.sphere(x + cos(a) * r, y + (0.22 + (i < 3 ? 0.04 : 0)) * k, z + sin(a) * r, 0.058 * k, MAT.UNI, nuancer(t, 0.8 + m.rnd() * 0.35), 5)
    }
  }
  grumes(x: number, z: number, n: number, l: number, a = 0): void {
    this.dans(x, 0, z, a, () => {
      let y = 0.2
      for (let r = n; r > 0; r--, y += 0.35)
        for (let i = 0; i < r; i++) {
          const q = (i - (r - 1) / 2) * 0.41
          const e = this.m.rnd() * 0.2
          this.m.poutre([-l / 2 + e, y, q], [l / 2 + e, y, q], 0.2, MAT.BOIS, C.bois, 9)
          this.m.poutre([l / 2 + e, y, q], [l / 2 + e + 0.01, y, q], 0.17, MAT.UNI, C.boisClair, 9)
        }
    })
  }
  etal(x: number, z: number, a: number, t: Teinte): void {
    const { m } = this
    const vif = meler(t, P.sable, 0.3)
    this.dans(x, 0, z, a, () => {
      // le plateau sur ses tréteaux, un tissu qui pend devant
      for (let i = 0; i < 4; i++) m.boite(0, 0.66, -0.27 + i * 0.18, 1.62 + m.rnd() * 0.06, 0.055, 0.17, MAT.BOIS, nuancer(C.bois, 0.85 + m.rnd() * 0.3), true)
      for (const u of [-0.6, 0.6]) {
        for (const s of [-1, 1]) m.poutre([u, 0, s * 0.3], [u, 0.66, s * 0.12], 0.032, MAT.BOIS, C.boisSombre, 5)
        m.poutre([u, 0.3, -0.24], [u, 0.3, 0.24], 0.022, MAT.BOIS, C.boisSombre, 4)
      }
      nappage(m, 1.5, 0.725, 0.352, 0.37, P.sable, vif)
      for (const u of [-0.82, 0.82]) {
        m.poutre([u, 0, 0.62], [u * 0.99, 1.62, 0.62], 0.032, MAT.BOIS, C.boisSombre, 6)
        m.poutre([u, 0, -0.5], [u * 1.01, 2.06, -0.5], 0.034, MAT.BOIS, C.boisSombre, 6)
        m.poutre([u, 1.58, 0.66], [u, 2.02, -0.54], 0.024, MAT.BOIS, C.bois, 5)
      }
      m.poutre([-0.95, 1.58, 0.62], [0.95, 1.58, 0.62], 0.024, MAT.BOIS, C.bois, 5)
      m.poutre([-0.95, 2.02, -0.5], [0.95, 2.02, -0.5], 0.024, MAT.BOIS, C.bois, 5)
      // la toile s'affaisse entre ses perches et retombe en lambrequin ; chaque marchand a la sienne
      const ou = m.monde([0, 0, 0])
      const genre = Math.floor(Math.abs(ou[0] * 3.7 + ou[2] * 5.3)) % 4
      const lame = (i: number, j: number): Teinte => (genre === 0 ? (i % 2 ? C.creme : vif) : genre === 1 ? (i === 0 || i === 5 || j < 0 ? C.creme : nuancer(vif, 0.94 + ((i * 3 + j) % 3) * 0.05)) : genre === 2 ? ([vif, C.creme, vif, nuancer(vif, 0.8)][j < 0 ? 3 : j] ?? vif) : i === 4 && j === 1 ? vif : j < 0 ? vif : nuancer(P.sable, 0.96 + ((i * 5 + j * 3) % 4) * 0.05))
      const en = (i: number, j: number): V3 => {
        const [u, v] = [i / 6, j / 4]
        return [-0.95 + u * 1.9, 1.62 + v * 0.45 - sin(v * PI) * 0.09 - sin(u * PI) * 0.05 * sin(v * PI), 0.74 - v * 1.32]
      }
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) m.quad(en(i, j), en(i + 1, j), en(i + 1, j + 1), en(i, j + 1), MAT.TISSU, lame(i, j))
        const [p, q] = [en(i, 0), en(i + 1, 0)]
        // festonné : chaque lé finit en langue arrondie
        for (let k = 0; k < 5; k++) {
          const b = (u: number, bas: boolean): V3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - (bas ? 0.11 + 0.085 * Math.sqrt(sin(u * PI) + 1e-6) : 0), bas ? 0.762 : p[2]]
          m.quad(b(k / 5, true), b((k + 1) / 5, true), b((k + 1) / 5, false), b(k / 5, false), MAT.TISSU, lame(i, -1), p[0] + k * 0.06)
        }
      }
      // les denrées, en paniers et en jarres
      const D: Teinte[] = [[146, 52, 40], [186, 140, 62], [104, 116, 56], [168, 96, 58], [92, 54, 70]]
      for (let i = 0; i < 4; i++) this.panier(-0.58 + i * 0.38, 0.1 + (i % 2) * 0.05, 0.78, D[Math.floor(m.rnd() * 5)], 0.71)
      for (let i = 0; i < 3; i++) this.amphore(-0.5 + i * 0.28, -0.2, 0.42 + m.rnd() * 0.14, 0.71)
      m.poutre([0.35, 0.76, -0.2], [0.72, 0.76, -0.16], 0.06, MAT.TISSU, vif, 7)
      this.panier(-1.06, 0.1, 1.15, D[Math.floor(m.rnd() * 5)])
      this.caisse(1.08, -0.1, 0.42, 0.3)
      this.fin((a) => etalage(a.m, genre, vif))
    })
  }
  drapeau(x: number, y: number, z: number, h: number, t: Teinte): void {
    const { m } = this
    m.poutre([x, y, z], [x, y + h, z], 0.035, MAT.BOIS, C.boisSombre, 5)
    m.sphere(x, y + h, z, 0.07, MAT.BRONZE, C.or, 6)
    const N = 6
    for (let i = 0; i < N; i++) {
      const a = x + (i / N) * 1.15
      const b = x + ((i + 1) / N) * 1.15
      const e = (k: number) => Math.round((k / N) * 255)
      const l = (k: number) => 0.3 - (k / N) * 0.14
      m.panneau(
        [[a, y + h - 0.35 - l(i), z], [b, y + h - 0.35 - l(i + 1), z], [b, y + h - 0.35 + l(i + 1), z], [a, y + h - 0.35 + l(i), z]],
        [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, t, [e(i), e(i + 1), e(i + 1), e(i)],
      )
    }
  }
  /** une roue à rayons dans le plan YZ */
  roue(x: number, y: number, z: number, r: number): void {
    const { m } = this
    m.poutre([x - 0.08, y, z], [x + 0.08, y, z], 0.07, MAT.BOIS, C.boisSombre, 8)
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785
      m.poutre([x, y, z], [x, y + sin(a) * r * 0.94, z + cos(a) * r * 0.94], 0.022, MAT.BOIS, C.bois, 5)
    }
    const N = 18
    const pt = (i: number, q: number, e: number): V3 => [x + e, y + sin((i / N) * 2 * PI) * q, z + cos((i / N) * 2 * PI) * q]
    for (let i = 0; i < N; i++) {
      for (const e of [-0.035, 0.035]) {
        const f: [V3, V3, V3, V3] = [pt(i, r * 0.84, e), pt(i, r, e), pt(i + 1, r, e), pt(i + 1, r * 0.84, e)]
        if (e < 0) f.reverse()
        m.quad(f[0], f[3], f[2], f[1], MAT.BOIS, C.boisSombre)
      }
      m.quad(pt(i, r, -0.035), pt(i, r, 0.035), pt(i + 1, r, 0.035), pt(i + 1, r, -0.035), MAT.BOIS, C.noir)
      m.quad(pt(i, r * 0.84, 0.035), pt(i, r * 0.84, -0.035), pt(i + 1, r * 0.84, -0.035), pt(i + 1, r * 0.84, 0.035), MAT.BOIS, C.boisSombre)
    }
  }
  charrette(x: number, z: number, a: number, charge = true): void {
    const { m } = this
    this.dans(x, 0, z, a, () => {
      for (let i = 0; i < 5; i++) m.boite(-0.36 + i * 0.18, 0.5, 0, 0.17, 0.06, 1.64, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.35), true)
      m.poutre([-0.62, 0.42, 0], [0.62, 0.42, 0], 0.045, MAT.BOIS, C.boisSombre, 6)
      for (const s of [-1, 1]) {
        // les ridelles : montants et lisses
        for (let i = 0; i < 5; i++) m.poutre([s * 0.43, 0.52, -0.76 + i * 0.38], [s * 0.5, 0.96, -0.76 + i * 0.38], 0.022, MAT.BOIS, C.boisSombre, 5)
        for (const [h, e] of [[0.7, 0.46], [0.92, 0.495]]) m.poutre([s * e, h, -0.82], [s * e, h, 0.82], 0.026, MAT.BOIS, C.boisClair, 5)
        this.roue(s * 0.58, 0.42, 0, 0.42)
        m.poutre([s * 0.3, 0.5, 0.6], [s * 0.24, 0.3, 2], 0.04, MAT.BOIS, C.bois, 6, 0.03)
      }
      m.poutre([-0.34, 0.36, 1.85], [0.34, 0.36, 1.85], 0.035, MAT.BOIS, C.boisSombre, 6)
      if (charge) for (let i = 0; i < 7; i++) m.poutre([-0.28 + (i % 4) * 0.18 + (i > 3 ? 0.09 : 0), 0.65 + (i > 3 ? 0.15 : 0), -0.95 + m.rnd() * 0.1], [-0.28 + (i % 4) * 0.18 + (i > 3 ? 0.09 : 0), 0.65 + (i > 3 ? 0.15 : 0), 0.8 + m.rnd() * 0.12], 0.085, MAT.BOIS, nuancer(C.boisClair, 0.75 + m.rnd() * 0.3), 7)
    })
  }
  /** Athéna Promachos sur son socle, `h` du sol au cimier ; `brut` : dans la roche ou le moule, sans lance ni dédicace */
  statue(x: number, z: number, y: number, h: number, or = false, brut = false): void {
    const { m } = this
    const t = P.marbre
    const b = h * 0.42
    m.boite(x, y, z, b * 1.24, h * 0.04, b * 1.24, MAT.PIERRE, C.pierre)
    m.boite(x, y + h * 0.04, z, b, h * 0.15, b, MAT.MARBRE, nuancer(t, 0.94))
    m.boite(x, y + h * 0.19, z, b * 1.12, h * 0.03, b * 1.12, MAT.MARBRE, t, true)
    if (!brut) {
      const p = (l: [number, number][]) => l.map(([o, e]): [number, number] => [o * h, e * h])
      moulure(m, x, y, z, b, b, p([[0.05, 0.04], [0.05, 0.052], [0.04, 0.06], [0.018, 0.064], [0.014, 0.072], [0, 0.078]]), MAT.MARBRE, t)
      moulure(m, x, y, z, b, b, p([[0, 0.165], [0.008, 0.168], [0.01, 0.176], [0.021, 0.186], [0.023, 0.191]]), MAT.MARBRE, t)
      this.fin((a) => {
        const e = h * 0.012
        graver(a.m, x, y + h * 0.1515, z + b / 2 + 0.004, h * 0.0128, ['ΑΘΗΝΑΙΗΙ', 'ΟΙ ΤΡΩΕΣ', 'ΑΝΕΘΗΚΑΝ'], P.rouge)
        for (let k = 0; k < 4; k++) a.dans(x, y, z, (k * PI) / 2, () => {
          // le dé est encadré d'un filet
          for (const s of [-1, 1]) {
            a.m.boite(0, h * (s < 0 ? 0.084 : 0.156), b / 2, b * 0.9, e * 0.5, e, MAT.MARBRE, nuancer(t, 1.04), true)
            a.m.boite(s * b * 0.45, h * 0.084, b / 2, e * 0.5, h * 0.076, e, MAT.MARBRE, nuancer(t, 1.04))
          }
          if (k) rosace(a.m, 0, h * 0.121, b / 2 + 0.002, h * 0.028, 10, MAT.BRONZE, C.bronze)
        })
      })
    }
    // la déesse tombe d'un bloc : ses mains, son casque et son écu portent la même marque
    this.volet = (this.volet % 255) + 1
    m.marque = this.volet
    // de loin une ébauche suffit ; de près, la figure finie l'habille, et l'ébauche tient dedans
    const al = or ? ALLIAGES.or : ALLIAGES.marbre
    couler(m, moulage('promachos', 0, !this.meuble), x, y + h * 0.22, z, 0, h * 0.55, al, 1, undefined, brut, this.meuble ? 0.011 : 0)
    m.marque = 0
    this.fin(() => degrossir('femme', 1))
    this.fin(() => degrossir('femme2', 1))
    this.fin((a) => couler(a.m, moulage('promachos', 1), x, y + h * 0.22, z, 0, h * 0.55, al, 1, undefined, brut))
  }
  tente(x: number, z: number, a: number, w = 1.5, h = 1.9, t: Teinte = C.creme): void {
    const { m } = this
    this.dans(x, 0, z, a, () => {
      const l = w * 1.3
      // des peaux cousues : la toile creuse entre le faîte et les piquets, chaque lé a sa nuance
      const [NU, NV] = [8, 5]
      const p = (g: number, i: number, j: number): V3 => {
        const [u, v] = [(i / NU) * 2 - 1, j / NV]
        const tendu = 0.5 - 0.5 * cos(i * PI) // un piquet sur deux tire l'ourlet au sol
        return [g * w * 0.7 * (1 - v) * (1 - 0.2 * sin(PI * v)), v * h - 0.05 * h * (1 - u * u) * v + (1 - v) ** 4 * 0.09 * tendu, (u * l) / 2]
      }
      for (const g of [-1, 1]) {
        for (let i = 0; i < NU; i++) {
          const c = nuancer(t, 0.88 + ((i >> 1) % 2) * 0.12 + m.rnd() * 0.08)
          for (let j = 0; j < NV; j++) {
            const q: [V3, V3, V3, V3] = g > 0 ? [p(g, i + 1, j), p(g, i, j), p(g, i, j + 1), p(g, i + 1, j + 1)] : [p(g, i, j), p(g, i + 1, j), p(g, i + 1, j + 1), p(g, i, j + 1)]
            m.quad(...q, MAT.TISSU, c, i * 0.4, j * 0.4)
          }
          // la couture
          if (i && i % 2 === 0) for (let j = 0; j < NV; j++) {
            const [c0, c1] = [p(g, i, j), p(g, i, j + 1)]
            m.poutre([c0[0] + g * 0.008, c0[1] + 0.008, c0[2]], [c1[0] + g * 0.008, c1[1] + 0.008, c1[2]], 0.011, MAT.UNI, nuancer(t, 0.55), 3)
          }
        }
        // cordes et piquets
        for (const z of [-l / 2, 0, l / 2]) {
          m.poutre([g * w * 0.42, h * 0.34, z], [g * w * 0.98, 0.05, z * 1.12], 0.01, MAT.UNI, P.creme, 3)
          m.poutre([g * w * 0.96, 0.13, z * 1.12], [g * w * 1.02, -0.05, z * 1.12], 0.022, MAT.BOIS, C.bois, 4)
        }
      }
      // les pignons : clos derrière, deux pans relevés devant sur le noir de la tente
      m.quad([w * 0.7, 0, -l / 2], [-w * 0.7, 0, -l / 2], [0, h, -l / 2], [0, h, -l / 2], MAT.TISSU, nuancer(t, 0.86))
      for (const g of [-1, 1]) {
        const [e0, e1, e2, e3]: V3[] = [[g * w * 0.7, 0, l / 2], [g * w * 0.3, 0.02, l / 2 + 0.16], [g * w * 0.13, h * 0.5, l / 2 + 0.03], [0, h, l / 2]]
        if (g > 0) m.quad(e1, e0, e3, e2, MAT.TISSU, nuancer(t, 0.92))
        else m.quad(e0, e1, e2, e3, MAT.TISSU, nuancer(t, 0.92))
        for (const z of [-1, 1]) m.poutre([g * 0.28, -0.05, z * (l / 2 + 0.05)], [-g * 0.09, h + 0.3, z * (l / 2 + 0.05)], 0.035, MAT.BOIS, C.boisSombre, 5)
      }
      m.poutre([0, h + 0.01, -l / 2 - 0.12], [0, h + 0.01, l / 2 + 0.16], 0.035, MAT.BOIS, C.boisSombre, 5)
      // une natte, un ballot au fond
      m.boite(0, 0, 0.1, w * 0.6, 0.03, l * 0.8, MAT.CHAUME, P.chaume)
      m.sphere(0.1, 0.12, -l * 0.3, 0.2, MAT.TISSU, P.terre, 8, 0.15)
    })
  }
  cloture(p: [number, number][]): void {
    const { m } = this
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]]
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1))
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n
        const z = a[1] + ((b[1] - a[1]) * k) / n
        m.poutre([x, -0.1, z], [x, 0.75, z], 0.05, MAT.BOIS, C.bois, 5)
      }
      for (const y of [0.35, 0.62]) m.poutre([a[0], y, a[1]], [b[0], y, b[1]], 0.035, MAT.BOIS, C.boisClair, 5)
    }
  }
}

export type Batir = (a: Atelier, n: number) => void

/**
 * Le combat du fronton : la déesse au milieu, sans lance ni bouclier de trop ; autour
 * d'elle ceux qui chargent, ceux qui ploient, et les blessés couchés dans les angles.
 * [modèle, place dans la demi-largeur, part de la hauteur libre, lacet]
 */
const COMBAT: [Modele, number, number, number][] = [
  ['charge', 0.2, 0.96, 1.05],
  ['estoc', 0.36, 0.98, -0.95],
  ['genou', 0.53, 1.16, -1.1],
  ['blesse', 0.71, 1.36, 1.35],
]

/** entablement et fronton : architrave, triglyphes et métopes, larmier, tympan sculpté, toit de tuiles ; façade à +Z */
export function fronton(a: Atelier, x: number, y: number, z: number, w: number, d: number, h: number, scul = true): void {
  const { m } = a
  const t = P.marbre
  m.boite(x, y, z, w + 0.06, 0.3, d + 0.06, MAT.MARBRE, t, true)
  m.boite(x, y + 0.29, z, w + 0.16, 0.045, d + 0.16, MAT.MARBRE, nuancer(t, 1.03), true)
  m.boite(x, y + 0.32, z, w, 0.38, d, MAT.ENDUIT, P.rouge)
  a.dans(x, 0, z, 0, () => {
    for (let k = 0; k < 4; k++) {
      const [l, p] = k % 2 ? [d, w] : [w, d]
      const nt = Math.max(4, Math.round(l / 0.62))
      const pas = (l - 0.26) / nt
      a.dans(0, 0, 0, (k * PI) / 2, () => {
        // l'architrave est faite de blocs, pas d'une poutre : un joint au droit de chaque appui
        const nb = Math.max(2, Math.round(l / 1.25))
        const [lb, zb] = [(l + 0.06) / nb, p / 2 + 0.036]
        for (let i = 0; i < nb; i++) {
          const g = -(l + 0.06) / 2 + i * lb
          m.lot = (m.lot + 4) % 15
          m.quad([g, y, zb], [g + lb, y, zb], [g + lb, y + 0.29, zb], [g, y + 0.29, zb], MAT.MARBRE, nuancer(t, 0.97 + hasard(i, k) * 0.06), g, y, 0, RIVE.TOUTES)
        }
        for (let i = 0; i <= nt; i++) {
          const u = -l / 2 + 0.13 + i * pas
          a.triglyphe(u, y + 0.34, p / 2 + 0.01, 0.24, 0.34)
          m.boite(u, y + 0.27, p / 2 + 0.06, 0.24, 0.03, 0.05, MAT.MARBRE, t, true)
          // mutules sous le larmier
          m.boite(u, y + 0.665, p / 2 + 0.15, 0.25, 0.035, 0.2, MAT.ENDUIT, P.bleu, true)
        }
        // la façade garde ses médaillons de loin, quand le relief ne se dessine pas encore, et là où rien ne viendra les couvrir
        if (k === 0) for (let i = 0; i < nt; i++) {
          if (a.meuble && i % 3 === 2) continue
          const [c, v, R] = [-l / 2 + 0.13 + (i + 0.5) * pas, y + 0.505, a.meuble ? 0.09 : 0.12]
          const q = i % 3 ? t : C.bronze
          const [mat, o] = [i % 3 ? MAT.MARBRE : MAT.BRONZE, m.sommet([c, v, p / 2 + (a.meuble ? 0.006 : 0.05)], [0, 0, 1], q, 0, 0, i % 3 ? MAT.MARBRE : MAT.BRONZE)]
          for (let j = 0; j <= 10; j++) {
            const [e, g] = [sin((j / 10) * 2 * PI), cos((j / 10) * 2 * PI)]
            m.sommet([c + e * R, v + g * R, p / 2 + 0.004], norm([e * 0.4, g * 0.4, 1]), q, e * R, g * R, mat)
            if (j) m.idx.push(o, o + j, o + j + 1)
          }
        }
        const metopes = (a: Atelier) => {
          for (let i = 0; i < nt; i++) {
            const c = -l / 2 + 0.13 + (i + 0.5) * pas
            const r = Math.min(0.145, pas * 0.27)
            if ((i + k) % 3 === 0) a.m.dans(c, y + 0.505, p / 2 + 0.002, 0, () => ecu(a.m, r, 'nu', null, 18))
            else if ((i + k) % 3 === 1) rosace(a.m, c, y + 0.505, p / 2 + 0.012, r, 8, MAT.MARBRE, t)
            else bucrane(a.m, c, y + 0.5, p / 2 - 0.01, r * 1.9, nuancer(t, 1.02))
          }
        }
        a.fin((a) => {
          metopes(a)
          for (let i = 0; i <= nt; i++) {
            const u = -l / 2 + 0.13 + i * pas
            gouttes(a.m, u, y + 0.272, p / 2 + 0.066, 0.23, 6, 0.013, t)
            gouttes(a.m, u, y + 0.666, p / 2 + 0.215, 0.22, 6, 0.011, t, 3, 0.062)
          }
        })
        // la gueule de lion crache la pluie de la gouttière
        if (k % 2) a.fin((a) => {
          for (let i = 0; i < nt; i += 2) masque(a.m, 'lion', [-l / 2 + 0.13 + (i + 0.5) * pas, y + 0.775, p / 2 + 0.3], 0.052, 0, 1, MAT.MARBRE, t)
        })
      })
    }
  })
  // le larmier, creusé dessous, et sa cimaise
  m.boite(x, y + 0.7, z, w + 0.5, 0.1, d + 0.5, MAT.MARBRE, t, true)
  moulure(m, x, y + 0.7, z, w + 0.5, d + 0.5, [[0, 0.02], [0.016, 0.03], [0.006, 0.06], [0.036, 0.11], [0.05, 0.12], [0.05, 0.135]], MAT.MARBRE, (i) => (i === 2 ? P.rouge : nuancer(t, 1.03)))
  a.dans(x, y + 0.83, z, PI / 2, () => a.toiture(0, 0, 0, d + 0.1, w + 0.1, h, MAT.TUILE, C.toit, nuancer(P.bleu, 0.85), MAT.ENDUIT, 0.22, true))
  const zf = z + d / 2 + 0.13
  if (scul) {
    const pente = h / (w / 2 + 0.05)
    /** ce qu'il y a de place sous le rampant à cette distance de l'axe */
    const libre = (u: number) => h - 0.03 - Math.abs(u) * pente
    const dresser = (q: Modele, u: number, k: number, lacet: number) => {
      m.marque = 0
      // adossées au tympan : ce qu'elles tournent au mur ne se taille pas
      couler(m, moulage(q, 0), x + u, y + 0.835, zf - 0.02, lacet, k, ALLIAGES.marbre, 0.94)
    }
    dresser('egide', 0, libre(0) / 1.33, 0.08)
    for (const s of [-1, 1]) for (const [q, u, k, l] of COMBAT) dresser(q, (s * u * w) / 2, (libre((u * w) / 2) * k) / 1.3, l * s)
  }
  // rampants moulurés devant et derrière, acrotères en palmette
  const R: [number, number][] = [[-0.02, 0.1], [0.05, 0.12], [0.06, 0.2], [0.1, 0.205], [0.105, 0.17], [0.18, 0.235], [0.2, 0.235], [0.2, 0.05]]
  // celui du dos, qu'on ne longe que de loin, se contente d'un profil plus court
  const D = R.filter((_, i) => i !== 1 && i !== 4 && i !== 5)
  for (const f of [1, -1]) {
    rampant(m, x, w / 2 + 0.27, y + 0.83 - 0.02 - (0.22 * h) / (w / 2 + 0.05) + 0.02, h + (0.22 * h) / (w / 2 + 0.05) + 0.02, z + f * (d / 2 + 0.07), f > 0 ? R : D, MAT.MARBRE, (i) => (f < 0 ? (i === 2 ? P.rouge : t) : i === 3 || i === 4 ? P.rouge : i === 2 ? nuancer(t, 0.9) : t), f)
    const za = z + f * (d / 2 + 0.16)
    m.boite(x, y + 1 + h, za, 0.3, 0.12, 0.24, MAT.MARBRE, t)
    palmette(m, x, y + 1.12 + h, za, scul ? 0.62 : 0.5, MAT.BRONZE, [176, 130, 62], C.bronze)
    for (const s of [-1, 1]) {
      m.boite(x + s * (w / 2 + 0.17), y + 0.82, za, 0.26, 0.14, 0.24, MAT.MARBRE, t)
      palmette(m, x + s * (w / 2 + 0.17), y + 0.96, za, scul ? 0.44 : 0.36, MAT.BRONZE, [176, 130, 62], C.bronze, 7)
    }
  }
  // au dos, un grand bouclier dans le tympan nu
  m.dans(x, y + 0.83 + h * 0.4, z - d / 2 - 0.02, PI, () => ecu(m, h * 0.25, 'soleil', P.rouge, 20))
}

export function tourCarree(a: Atelier, w: number, h: number, tete: 'bois' | 'creneau' | 'tuile', t: Teinte, mat: number = MAT.PIERRE, tp: Teinte = C.pierreClaire): void {
  const { m } = a
  m.boite(0, 0, 0, w + 0.35, 0.8, w + 0.35, mat, tp)
  m.boite(0, 0, 0, w, h, w, mat, tp)
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      // l'archère : un jour noir entre deux piédroits, sous son linteau
      m.quad([-0.07, h * 0.5, w / 2 + 0.004], [0.07, h * 0.5, w / 2 + 0.004], [0.07, h * 0.5 + 0.75, w / 2 + 0.004], [-0.07, h * 0.5 + 0.75, w / 2 + 0.004], MAT.FENETRE, C.noir)
      for (const s of [-1, 1]) m.boite(s * 0.13, h * 0.5 - 0.02, w / 2, 0.12, 0.79, 0.08, MAT.PIERRE, nuancer(tp, 1.05))
      m.boite(0, h * 0.5 + 0.75, w / 2, 0.46, 0.16, 0.12, MAT.PIERRE, nuancer(tp, 1.08), true)
      m.boite(0, h * 0.5 - 0.1, w / 2, 0.42, 0.1, 0.12, MAT.PIERRE, nuancer(tp, 1.02), true)
      if (tete !== 'bois') for (let k = 0; k < 5; k++) m.boite(((k - 2) * (w - 0.1)) / 4.6, h - (tete === 'tuile' ? 0.17 : 0.28), w / 2 + 0.05, 0.13, 0.17, tete === 'tuile' ? 0.18 : 0.24, MAT.PIERRE, nuancer(tp, 1.04), true)
      if (tete === 'tuile') a.fenetre(0, h - 1.15, w / 2, 0.5, 0.68, null)
    })
  if (tete === 'tuile') {
    m.boite(0, h, 0, w + 0.3, 0.2, w + 0.3, mat, tp)
    m.pavillon(0, h + 0.2, 0, w, w, w * 0.42, MAT.TUILE, C.toit, 0.38)
    a.drapeau(0, h + 0.1 + w * 0.42, 0, 1.6, t)
  } else if (tete === 'creneau') {
    m.boite(0, h - 0.1, 0, w + 0.4, 0.22, w + 0.4, mat, tp)
    for (const s of [-1, 1])
      for (const u of [-1, 0, 1]) {
        m.boite((u * w) / 2.25, h + 0.12, (s * w) / 2, w * 0.24, 0.55, 0.26, mat, tp)
        m.boite((s * w) / 2, h + 0.12, (u * w) / 2.25, 0.26, 0.55, w * 0.24, mat, tp)
      }
  } else {
    m.boite(0, h, 0, w + 0.5, 0.14, w + 0.5, MAT.BOIS, C.bois, true)
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.poutre([(x * w) / 2, h, (z * w) / 2], [(x * w) / 2, h + 1.7, (z * w) / 2], 0.08, MAT.BOIS, C.bois)
    for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => m.boite(0, h + 0.1, w / 2 + 0.05, w, 0.6, 0.08, MAT.BOIS, C.boisClair))
    m.pavillon(0, h + 1.7, 0, w, w, w * 0.45, MAT.CHAUME, P.chaume, 0.4)
  }
}

