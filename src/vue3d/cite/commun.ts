/*
 * ═══════════════════════════ LES ONZE DOMAINES ═══════════════════════════
 *
 * Même progression que l'art SVG, matière puis couronnement : toile et pieux au
 * niveau 1, bois et chaume au 2, pierre et tuile au 3, marbre et bronze au 4.
 * La façade regarde +Z (le sud, donc le joueur).
 */

import { C, hex, MAT, Maillage, type Teinte } from '../maillage'
import { GESTE, type Outil, type Tache } from '../travail'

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
}

export const { PI, cos, sin } = Math

export class Atelier implements Decor {
  feux: Decor['feux'] = []
  fumees: Decor['fumees'] = []
  postes: Decor['postes'] = []
  navires: Decor['navires'] = []
  taches: Decor['taches'] = []
  private lacets: number[] = [0]
  constructor(readonly m: Maillage) {}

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

  porte(x: number, y: number, z: number, w = 0.8, h = 1.65, t: Teinte = C.bois): void {
    const { m } = this
    m.boite(x, y, z, w + 0.26, h + 0.16, 0.09, MAT.BOIS, C.boisSombre)
    m.boite(x, y, z + 0.03, w, h, 0.1, MAT.BOIS, t)
    m.boite(x, y - 0.02, z + 0.2, w + 0.4, 0.1, 0.4, MAT.PIERRE, C.pierreClaire)
  }
  fenetre(x: number, y: number, z: number, w = 0.46, h = 0.58, volet: Teinte | null = C.bleu): void {
    const { m } = this
    m.boite(x, y - 0.07, z, w + 0.18, h + 0.14, 0.07, MAT.UNI, C.pierreClaire)
    m.quad([x - w / 2, y, z + 0.045], [x + w / 2, y, z + 0.045], [x + w / 2, y + h, z + 0.045], [x - w / 2, y + h, z + 0.045], MAT.FENETRE, C.noir)
    m.boite(x, y, z + 0.03, 0.05, h, 0.05, MAT.UNI, C.boisSombre)
    if (volet) for (const s of [-1, 1]) m.boite(x + s * (w * 0.75 + 0.1), y - 0.02, z + 0.03, w * 0.5, h + 0.04, 0.05, MAT.BOIS, volet)
  }

  /** maison à pignons : murs, toit, porte au sud, fenêtres, cheminée au besoin */
  maison(w: number, d: number, h: number, o: { mur?: number; t?: Teinte; toit?: number; tt?: Teinte; pente?: number; porte?: number | null; fen?: number[]; volet?: Teinte | null; soub?: boolean; cheminee?: number; haut?: boolean } = {}): void {
    const { m } = this
    const mur = o.mur ?? MAT.ENDUIT
    const t = o.t ?? C.stuc
    const toit = o.toit ?? MAT.TUILE
    if (o.soub ?? mur === MAT.ENDUIT) m.boite(0, 0, 0, w + 0.12, 0.45, d + 0.12, MAT.MOELLON, C.pierre)
    m.boite(0, 0, 0, w, h, d, mur, t)
    m.toit(0, h, 0, w, d, o.pente ?? d * 0.3, toit, o.tt ?? (toit === MAT.TUILE ? C.toit : C.chaume), t, mur)
    if (o.porte !== null) this.porte(o.porte ?? 0, 0, d / 2, 0.8, Math.min(1.65, h * 0.75))
    for (const f of o.fen ?? []) this.fenetre(f, h * 0.45, d / 2, 0.44, 0.52, o.volet === undefined ? C.bleu : o.volet)
    if (o.haut) for (const s of [-1, 1]) this.dans((s * w) / 2, 0, 0, (s * PI) / 2, () => this.fenetre(0, h * 0.5, 0, 0.42, 0.5, null))
    if (o.cheminee !== undefined) {
      m.boite(o.cheminee, h, -d * 0.22, 0.5, (o.pente ?? d * 0.3) + 0.6, 0.5, MAT.MOELLON, C.pierre)
      this.fumee(o.cheminee, h + (o.pente ?? d * 0.3) + 0.8, -d * 0.22, 1)
    }
  }

  colonne(x: number, z: number, y: number, h: number, r: number, mat: number = MAT.MARBRE, t: Teinte = C.marbre): void {
    const { m } = this
    // fût dorique à seize cannelures, galbé, sans base ; échine et tailloir
    m.tour(x, y, z, [[r, 0], [r * 0.98, h * 0.35], [r * 0.8, h * 0.9]], 16, mat, t, true)
    m.tour(x, y + h * 0.9, z, [[r * 0.8, 0], [r * 1.22, h * 0.05]], 14, mat, t)
    m.boite(x, y + h * 0.95, z, r * 2.6, h * 0.05, r * 2.6, mat, t)
  }

  /** portique : colonnes alignées, entablement, toit */
  portique(w: number, d: number, h: number, nb: number, bois = false): void {
    const { m } = this
    const mat = bois ? MAT.BOIS : MAT.MARBRE
    const t = bois ? C.bois : C.marbre
    m.boite(0, 0, 0, w + 0.5, 0.22, d + 0.7, MAT.PIERRE, C.pierreClaire)
    m.boite(0, 0.22, -d / 2 + 0.12, w, h - 0.22, 0.24, MAT.ENDUIT, C.stuc)
    for (const s of [-1, 1]) m.boite((s * (w - 0.24)) / 2, 0.22, -d * 0.12, 0.24, h - 0.22, d * 0.7, MAT.ENDUIT, C.stuc)
    for (let i = 0; i < nb; i++) {
      const x = -w / 2 + 0.25 + ((w - 0.5) * i) / (nb - 1)
      if (bois) m.boite(x, 0.22, d / 2 - 0.15, 0.2, h - 0.22, 0.2, mat, t)
      else this.colonne(x, d / 2 - 0.2, 0.22, h - 0.22, 0.17)
    }
    m.boite(0, h, 0, w + 0.1, 0.3, d + 0.1, bois ? MAT.BOIS : MAT.MARBRE, t)
    if (!bois) m.boite(0, h + 0.1, d / 2 + 0.03, w + 0.02, 0.13, 0.1, MAT.UNI, C.bleu)
    m.toit(0, h + 0.3, 0, w, d, d * 0.26, MAT.TUILE, C.toit, C.stuc, MAT.ENDUIT)
  }

  amphore(x: number, z: number, k = 1, y = 0): void {
    const t = this.m.rnd() < 0.5 ? C.argile : C.stucOcre
    this.m.tour(x, y, z, [[0.07 * k, 0], [0.2 * k, 0.24 * k], [0.21 * k, 0.36 * k], [0.09 * k, 0.52 * k], [0.08 * k, 0.6 * k], [0.12 * k, 0.63 * k], [0, 0.63 * k]], 9, MAT.UNI, t)
  }
  caisse(x: number, z: number, k = 0.55, a = 0.2, y = 0): void {
    this.dans(x, y, z, a, () => {
      this.m.boite(0, 0, 0, k, k, k, MAT.BOIS, C.boisClair)
      this.m.boite(0, k * 0.42, 0, k + 0.04, k * 0.14, k + 0.04, MAT.BOIS, C.boisSombre)
    })
  }
  sacs(x: number, z: number, n = 3): void {
    for (let i = 0; i < n; i++) this.m.sphere(x + (i % 2) * 0.36, 0.2 + Math.floor(i / 2) * 0.26, z + (i % 3) * 0.12, 0.23, MAT.ENDUIT, C.stucOcre, 7, 0.2)
  }
  tonneau(x: number, z: number): void {
    this.m.tour(x, 0, z, [[0.22, 0], [0.28, 0.32], [0.22, 0.64], [0, 0.64]], 10, MAT.BOIS, C.bois)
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
    this.dans(x, 0, z, a, () => {
      m.boite(0, 0, 0, 1.6, 0.72, 0.7, MAT.BOIS, C.bois)
      for (const u of [-0.75, 0.75]) {
        m.poutre([u, 0, 0.55], [u, 1.55, 0.55], 0.035, MAT.BOIS, C.boisSombre, 5)
        m.poutre([u, 0, -0.45], [u, 2, -0.45], 0.035, MAT.BOIS, C.boisSombre, 5)
      }
      // la toile rayée : une bande sur deux
      for (let i = 0; i < 6; i++) {
        const u = -0.9 + i * 0.3
        m.quad([u, 1.5, 0.75], [u + 0.3, 1.5, 0.75], [u + 0.3, 2.05, -0.55], [u, 2.05, -0.55], MAT.TISSU, i % 2 ? C.creme : t)
        m.quad([u, 1.32, 0.76], [u + 0.3, 1.32, 0.76], [u + 0.3, 1.5, 0.75], [u, 1.5, 0.75], MAT.TISSU, i % 2 ? C.creme : t)
      }
      for (let i = 0; i < 8; i++) m.sphere(-0.62 + (i % 4) * 0.4, 0.78, -0.12 + Math.floor(i / 4) * 0.28, 0.1, MAT.UNI, [C.rouge, C.or, C.vert, C.argile][i % 4], 6)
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
  charrette(x: number, z: number, a: number, charge = true): void {
    const { m } = this
    this.dans(x, 0, z, a, () => {
      m.boite(0, 0.5, 0, 0.9, 0.1, 1.6, MAT.BOIS, C.bois)
      for (const s of [-1, 1]) {
        m.boite(s * 0.45, 0.55, 0, 0.06, 0.3, 1.6, MAT.BOIS, C.boisClair)
        m.poutre([s * 0.5, 0.42, 0], [s * 0.6, 0.42, 0], 0.42, MAT.BOIS, C.boisSombre, 14)
        m.poutre([s * 0.3, 0.5, 0.8], [s * 0.2, 0.3, 1.9], 0.04, MAT.BOIS, C.bois, 5)
      }
      if (charge) for (let i = 0; i < 4; i++) m.poutre([-0.25 + i * 0.17, 0.72, -0.9], [-0.25 + i * 0.17, 0.72, 0.8], 0.09, MAT.BOIS, C.boisClair, 7)
    })
  }
  statue(x: number, z: number, y: number, h: number, or = false): void {
    // Athéna Promachos : péplos, lance et bouclier
    const { m } = this
    const mt = or ? MAT.BRONZE : MAT.MARBRE
    const t = or ? C.or : C.marbre
    m.boite(x, y, z, h * 0.42, h * 0.22, h * 0.42, MAT.MARBRE, C.marbre)
    m.dans(x, y + h * 0.22, z, 0, () => {
      m.tour(0, 0, 0, [[0.2, 0], [0.16, 0.35], [0.12, 0.56], [0.155, 0.72], [0.13, 0.8], [0.045, 0.84]], 12, mt, t)
      m.sphere(0, 0.93, 0.01, 0.075, mt, t, 9, 0.09)
      m.sphere(0, 0.97, -0.01, 0.088, MAT.BRONZE, C.bronze, 9, 0.08)
      for (let i = 0; i < 5; i++) m.boite(0, 1.02 + sin(i * 0.8) * 0.04, 0.08 - i * 0.055, 0.025, 0.09, 0.06, MAT.UNI, C.rouge)
      m.poutre([0.14, 0.76, 0], [0.27, 0.86, 0.12], 0.035, mt, t)
      m.poutre([0.27, 0, 0.13], [0.27, 1.4, 0.13], 0.014, MAT.BRONZE, C.bronze, 5)
      m.poutre([-0.14, 0.76, 0], [-0.24, 0.52, 0.1], 0.035, mt, t)
      m.poutre([-0.25, 0.36, 0.1], [-0.28, 0.36, 0.13], 0.24, MAT.BRONZE, C.bronze, 16, 0.2)
    }, h * 0.62)
  }
  tente(x: number, z: number, a: number, w = 1.5, h = 1.9, t: Teinte = C.creme): void {
    const { m } = this
    this.dans(x, 0, z, a, () => {
      const l = w * 1.3
      m.quad([w * 0.7, 0, l / 2], [w * 0.7, 0, -l / 2], [0, h, -l / 2], [0, h, l / 2], MAT.TISSU, t)
      m.quad([-w * 0.7, 0, -l / 2], [-w * 0.7, 0, l / 2], [0, h, l / 2], [0, h, -l / 2], MAT.TISSU, t)
      m.quad([w * 0.7, 0, -l / 2], [-w * 0.7, 0, -l / 2], [0, h, -l / 2], [0, h, -l / 2], MAT.TISSU, t)
      m.quad([-w * 0.7, 0, l / 2], [-w * 0.16, 0, l / 2], [0, h, l / 2], [0, h, l / 2], MAT.TISSU, t)
      m.quad([w * 0.2, 0, l / 2], [w * 0.7, 0, l / 2], [0, h, l / 2], [0, h, l / 2], MAT.TISSU, t)
      m.poutre([0, 0, l / 2 + 0.05], [0, h + 0.3, l / 2 + 0.05], 0.04, MAT.BOIS, C.boisSombre, 5)
      m.poutre([0, h, -l / 2], [0, h, l / 2 + 0.1], 0.04, MAT.BOIS, C.boisSombre, 5)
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

export function fronton(a: Atelier, x: number, y: number, z: number, w: number, d: number, h: number, scul = true): void {
  const { m } = a
  m.boite(x, y, z, w + 0.1, 0.32, d + 0.1, MAT.MARBRE, C.marbre)
  m.boite(x, y + 0.32, z, w, 0.36, d, MAT.MARBRE, C.marbre)
  const nt = Math.max(5, Math.round(w / 0.55))
  const nl = Math.max(5, Math.round(d / 0.55))
  // triglyphes bleus, métopes rouges
  for (const s of [-1, 1]) {
    for (let i = 0; i < nt; i++) {
      const u = x - w / 2 + ((i + 0.5) * w) / nt
      m.boite(u, y + 0.34, z + (s * d) / 2, (w / nt) * 0.45, 0.32, 0.07, MAT.UNI, C.bleu)
      if (i < nt - 1) m.boite(u + w / nt / 2, y + 0.37, z + (s * d) / 2, (w / nt) * 0.42, 0.26, 0.03, MAT.UNI, C.rouge)
    }
    for (let i = 0; i < nl; i++) {
      const u = z - d / 2 + ((i + 0.5) * d) / nl
      m.boite(x + (s * w) / 2, y + 0.34, u, 0.07, 0.32, (d / nl) * 0.45, MAT.UNI, C.bleu)
      if (i < nl - 1) m.boite(x + (s * w) / 2, y + 0.37, u + d / nl / 2, 0.03, 0.26, (d / nl) * 0.42, MAT.UNI, C.rouge)
    }
  }
  m.boite(x, y + 0.68, z, w + 0.5, 0.14, d + 0.5, MAT.MARBRE, C.marbre)
  a.dans(x, y + 0.82, z, PI / 2, () => m.toit(0, 0, 0, d + 0.1, w + 0.1, h, MAT.TUILE, C.toit, hex('#3f6b94'), MAT.UNI, 0.22))
  const zf = z + d / 2 + 0.09
  if (scul)
    for (let i = -3; i <= 3; i++) {
      const hs = h * 0.72 * (1 - Math.abs(i) / 4.2)
      const u = x + (i * w) / 9
      m.tour(u, y + 0.82, zf, [[hs * 0.2, 0], [hs * 0.13, hs * 0.5], [hs * 0.17, hs * 0.72], [0.02, hs * 0.8]], 7, MAT.MARBRE, C.marbre)
      m.sphere(u, y + 0.82 + hs * 0.88, zf, hs * 0.1 + 0.01, MAT.MARBRE, C.marbre, 6)
    }
  // rampants
  for (const s of [-1, 1]) {
    m.poutre([x + s * (w / 2 + 0.25), y + 0.86, zf + 0.12], [x, y + 0.98 + h, zf + 0.12], 0.09, MAT.MARBRE, C.marbre, 6)
    m.tour(x + s * (w / 2 + 0.2), y + 0.9, zf, [[0.12, 0], [0.2, 0.2], [0.02, 0.5]], 7, MAT.BRONZE, C.or)
  }
  m.tour(x, y + 1 + h, zf, [[0.13, 0], [0.26, 0.28], [0.03, 0.75]], 8, MAT.BRONZE, C.or)
}

export function tourCarree(a: Atelier, w: number, h: number, tete: 'bois' | 'creneau' | 'tuile', t: Teinte, mat: number = MAT.PIERRE, tp: Teinte = C.pierreClaire): void {
  const { m } = a
  m.boite(0, 0, 0, w + 0.35, 0.8, w + 0.35, mat, tp)
  m.boite(0, 0, 0, w, h, w, mat, tp)
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      m.boite(0, h * 0.5, w / 2, 0.14, 0.75, 0.04, MAT.UNI, C.noir)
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
    m.pavillon(0, h + 1.7, 0, w, w, w * 0.45, MAT.CHAUME, C.chaume, 0.4)
  }
}

