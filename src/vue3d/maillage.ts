import { alea } from '../components/map/alea'
import { bouquet, cloche, lits, rampant, selle } from './chaume'
import { cross, dot, norm, sub, type V3 } from './maths'
import type { Decoupe } from './morceaux'
import { MAT, PAS } from './codes'
export { MAT, PAS } from './codes'

/*
 * ═════════════════════════ LE TAILLEUR DE VOLUMES ═════════════════════════
 *
 * Pas un modèle importé : chaque édifice est composé de volumes simples posés
 * par code, comme l'art SVG l'est de tracés. Un sommet emporte sa position, sa
 * normale, sa couleur, des coordonnées de MATIÈRE en unités du monde (une pierre
 * a la même taille sur un muret et sur un donjon) et le numéro de la matière,
 * que le shader sait peindre : joints, tuiles, veines, chaume.
 */

/** membres articulés, lus par le shader de sommets */
export const OS = { AUCUN: 0, JAMBE_G: 1, JAMBE_D: 2, BRAS_G: 3, BRAS_D: 4, AILE_G: 5, AILE_D: 6, PAS_G: 7, PAS_D: 8,
  // le corps humain, voir animation.ts. ETOFFE suit la taille et les jambes ; MAIN est rigide au poing,
  // OUTIL a sa propre course à l'ouvrage, CHARGE tient à deux bras, TRAINE reste au sol devant soi
  CAPE: 14, TRONC: 20, CUISSE_G: 21, CUISSE_D: 22, HUMERUS_G: 23, HUMERUS_D: 24, OUTIL_G: 25, ETOFFE: 27, OUTIL: 28, CHARGE: 29, TRAINE: 30, TETE: 31, PIED_G: 32, PIED_D: 33 } as const

/** couleur sRVB 0-255 */
export type Teinte = readonly [number, number, number]
export function hex(c: string): Teinte {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const C = {
  stuc: hex('#d8cbb0'),
  stucOcre: hex('#dcc394'),
  stucRose: hex('#dcb39a'),
  pierre: hex('#ab9f85'),
  pierreClaire: hex('#c4b899'),
  pierreSombre: hex('#948a72'),
  marbre: hex('#ddd5c4'),
  toit: hex('#a95a3c'),
  toitSombre: hex('#9a4c2e'),
  chaume: hex('#c4a463'),
  bois: hex('#8a6844'),
  boisClair: hex('#ab875d'),
  boisSombre: hex('#5a4129'),
  or: hex('#d9b25a'),
  bronze: hex('#b0793a'),
  bleu: hex('#2f5f8f'),
  rouge: hex('#a63a2a'),
  creme: hex('#efe3c4'),
  terre: hex('#a98d62'),
  argile: hex('#b8683f'),
  peau: hex('#c99568'),
  noir: hex('#2a211a'),
  vert: hex('#5d7440'),
  cypres: hex('#33502f'),
  olivier: hex('#7f8f5e'),
} as const

/** l'usure de l'enduit par niveau : le hameau s'écaille, la capitale vient d'être repeinte */
export const USURE = [1, 1, 0.92, 0.4, 0.06] as const
/** au-delà de cette usure, un mur enduit n'est encore que du torchis : le shader y met la paille et les claies (code 7, voir calibrer) */
export const SEUIL_TORCHIS = 0.9


/**
 * Les rives d'une face : ses côtés qui sont de VRAIES arêtes. Le shader y émousse
 * la pierre, y use la peinture, y ouvre l'enduit, sans un sommet de plus. Zéro,
 * la valeur par défaut, dit que la surface continue ailleurs.
 */
export const RIVE = { GAUCHE: 1, DROITE: 2, BAS: 4, HAUT: 8, TOUTES: 15 } as const
/** un lot à part : la face est sous un appui de fenêtre, et l'eau y a coulé */
export const LOT_COULURE = 15

/** un hasard qui ne tire rien : les semis d'à côté dépendent de l'ordre des tirages, celui-ci n'y touche pas */
export const hasard = (i: number, k = 0): number => {
  const v = Math.sin(i * 91.7 + k * 47.3 + 2.1) * 43758.5453
  return v - Math.floor(v)
}

export class Maillage {
  private data = new ArrayBuffer(PAS * 4096)
  private f = new Float32Array(this.data)
  private b = new Uint8Array(this.data)
  private s = new Int8Array(this.data)
  private w = new Uint32Array(this.data)
  n = 0
  idx: number[] = []
  /** os et teinte en cours, valables pour tout ce qui suit */
  os = 0
  usure = 0.88
  /** ce qui porte la même marque bouge d'un bloc : un volet est fait de dix planches */
  marque = 0
  /** le fil du bois, quand on le connaît : 131, une écorce dont u suit la branche ; 0, moteur.ts le devine */
  fil = 0
  /** quel morceau : de 0 à 14, il nuance un bloc de son voisin (voir RIVE) */
  lot = 0
  /** les rives du sommet en cours, posées par `quad` : octet 15 */
  private rive = 0
  /** déjà prêt pour la carte graphique : le téléversement n'a plus rien à calculer */
  appret?: { boite: [number, number, number, number, number, number]; idx: Uint32Array; d?: Decoupe }
  /** le fil du bois est déjà écrit dans les sommets */
  oriente = false
  /** la liste va de ce qui ne sert que de loin à ce qui ne sert que de près : [début du commun, sa fin, longueur totale, fin de ce qui porte ombre] */
  bornes?: [number, number, number, number?]
  /** l'ouvrage finira par `ranger` : `parure` peut mettre à part ce qui n'a pas besoin d'ombre */
  soigne = false
  private menus: number[] = []
  private parures: number[] = []
  private esquisses: number[] = []
  private px = 0
  private py = 0
  private pz = 0
  private cos = 1
  private sin = 0
  private k = 1
  private pile: number[][] = []
  readonly rnd: () => number

  constructor(graine = 1) {
    this.rnd = alea(graine)
  }

  /** l'échelle du repère en cours : qui pose des coordonnées de dessin brutes doit la défaire */
  get echelle(): number {
    return this.k
  }

  /** exécute `f` dans un repère local déplacé, tourné autour de Y et mis à l'échelle */
  dans(x: number, y: number, z: number, lacet: number, f: () => void, k = 1): void {
    this.pile.push([this.px, this.py, this.pz, this.cos, this.sin, this.k])
    const [mx, my, mz] = this.monde([x, y, z])
    const c = Math.cos(lacet)
    const s = Math.sin(lacet)
    const cos = this.cos * c - this.sin * s
    const sin = this.sin * c + this.cos * s
    this.px = mx
    this.py = my
    this.pz = mz
    this.cos = cos
    this.sin = sin
    this.k *= k
    f()
    ;[this.px, this.py, this.pz, this.cos, this.sin, this.k] = this.pile.pop()!
  }

  monde(p: V3): V3 {
    const x = p[0] * this.k
    const z = p[2] * this.k
    return [this.px + x * this.cos + z * this.sin, this.py + p[1] * this.k, this.pz - x * this.sin + z * this.cos]
  }

  sommet(p: V3, n: V3, c: Teinte, u: number, v: number, mat: number, extra = 0): number {
    this.agrandir()
    const i = this.n * 8
    const o = this.n * PAS
    // `monde`, déplié : un tableau par sommet, sur un demi-million de sommets, se paie au lancement
    const x = p[0] * this.k
    const z = p[2] * this.k
    this.f[i] = this.px + x * this.cos + z * this.sin
    this.f[i + 1] = this.py + p[1] * this.k
    this.f[i + 2] = this.pz - x * this.sin + z * this.cos
    this.s[o + 12] = Math.round((n[0] * this.cos + n[2] * this.sin) * 127)
    this.s[o + 13] = Math.round(n[1] * 127)
    this.s[o + 14] = Math.round((-n[0] * this.sin + n[2] * this.cos) * 127)
    this.b[o + 15] = this.rive
    this.b[o + 16] = c[0]
    this.b[o + 17] = c[1]
    this.b[o + 18] = c[2]
    this.b[o + 19] = mat === MAT.ENDUIT ? this.usure * 255 : extra
    this.f[i + 5] = u * this.k
    this.f[i + 6] = v * this.k
    this.b[o + 28] = mat
    this.b[o + 29] = this.os
    this.b[o + 30] = this.fil
    this.b[o + 31] = this.marque
    return this.n++
  }
  private agrandir(): void {
    if ((this.n + 1) * PAS <= this.data.byteLength) return
    const d = new ArrayBuffer(this.data.byteLength * 2)
    new Uint8Array(d).set(this.b)
    this.data = d
    this.f = new Float32Array(d)
    this.b = new Uint8Array(d)
    this.s = new Int8Array(d)
    this.w = new Uint32Array(d)
  }
  /** reprend tel quel le sommet `i` d'un autre maillage, dont `w` est la mémoire */
  reprendre(w: Uint32Array, i: number): number {
    this.agrandir()
    for (let k = 0, a = i * 8, b = this.n * 8; k < 8; k++) this.w[b + k] = w[a + k]
    return this.n++
  }
  /** déplace et reteinte un sommet déjà posé, dans le repère du monde */
  retoucher(i: number, x: number, y: number, z: number, r: number, v: number, b: number, usure = -1): void {
    this.f[i * 8] = x
    this.f[i * 8 + 1] = y
    this.f[i * 8 + 2] = z
    const o = i * PAS
    this.b[o + 16] = r
    this.b[o + 17] = v
    this.b[o + 18] = b
    if (usure >= 0) this.b[o + 19] = usure
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c)
  }

  /** quadrilatère a→b→c→d (sens direct vu de face), matière déroulée à l'échelle 1 ; `rives` : voir RIVE, a→b est le BAS */
  quad(a: V3, b: V3, c: V3, d: V3, mat: number, t: Teinte, u0 = 0, v0 = 0, extra = 0, rives = 0): void {
    const ab = sub(b, a)
    const ad = sub(d, a)
    const n = norm(cross(ab, Math.hypot(...ad) > 1e-6 ? ad : sub(c, a)))
    const lu = Math.hypot(...ab)
    const e = norm(ab)
    const uv = (p: V3): [number, number] => {
      const q = sub(p, a)
      const u = q[0] * e[0] + q[1] * e[1] + q[2] * e[2]
      return [u0 + u, v0 + Math.sqrt(Math.max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - u * u))]
    }
    // au coin : 1 sur la rive de gauche ou du bas, 2 sur celle d'en face, 0 où rien ne finit
    const [g, dr, bas, haut] = [rives & 1, rives & 2, rives & 4, rives & 8]
    const lot = rives ? this.lot << 4 : 0
    this.rive = lot | g | bas
    const i = this.sommet(a, n, t, u0, v0, mat, extra)
    this.rive = lot | dr | bas
    this.sommet(b, n, t, u0 + lu, v0, mat, extra)
    this.rive = lot | dr | haut
    this.sommet(c, n, t, ...uv(c), mat, extra)
    this.rive = lot | g | haut
    this.sommet(d, n, t, ...uv(d), mat, extra)
    this.rive = 0
    if (rives && this.lot !== LOT_COULURE) this.calibrer(mat, a, b, d, rives) // sous un appui, le mur continue
    if (mat === MAT.ENDUIT && this.usure > SEUIL_TORCHIS && !this.fil && Math.max(lu, Math.hypot(...ad)) > 0.3) for (let k = this.n - 4; k < this.n; k++) this.b[k * PAS + 30] = 7
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** pavé posé sur (x, y, z), centré en x et z ; `y` est sa base */
  boite(x: number, y: number, z: number, w: number, h: number, d: number, mat: number, t: Teinte, dessous = false): void {
    const a = x - w / 2
    const b = x + w / 2
    const c = z - d / 2
    const e = z + d / 2
    const f = y + h
    const r = RIVE.TOUTES
    this.lot = (this.lot + 4) % 15
    if (mat === MAT.BOIS) return this.debit(a, b, y, f, c, e, t, dessous)
    this.quad([a, y, e], [b, y, e], [b, f, e], [a, f, e], mat, t, a, y, 0, r)
    this.quad([b, y, c], [a, y, c], [a, f, c], [b, f, c], mat, t, a + 3.1, y, 0, r)
    this.quad([b, y, e], [b, y, c], [b, f, c], [b, f, e], mat, t, c + 5.3, y, 0, r)
    this.quad([a, y, c], [a, y, e], [a, f, e], [a, f, c], mat, t, c + 7.7, y, 0, r)
    this.quad([a, f, e], [b, f, e], [b, f, c], [a, f, c], mat, t, a, c, 0, r)
    if (dessous) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], mat, t, a, c, 0, r)
  }

  /** une pièce de bois : le fil suit sa longueur, et ce qui est plus étroit qu'une planche est d'un seul tenant */
  private debit(a: number, b: number, y: number, f: number, c: number, e: number, t: Teinte, dessous: boolean): void {
    const [w, h, d] = [b - a, f - y, e - c]
    const face = (q: [V3, V3, V3, V3], l: number, debout: boolean, u: number, v: number) => {
      const i = this.n
      if (debout) this.quad(q[1], q[2], q[3], q[0], MAT.BOIS, t, v, u, 0, RIVE.TOUTES)
      else this.quad(...q, MAT.BOIS, t, u, v, 0, RIVE.TOUTES)
      if (l < 0.3) for (let k = i; k < this.n; k++) this.b[k * PAS + 30] = 1 // voir orienterBois
    }
    const o = this.lot * 0.71 // deux pièces voisines ne sortent pas du même endroit de l'arbre
    const [dx, dz] = [h > w, h > d]
    face([[a, y, e], [b, y, e], [b, f, e], [a, f, e]], Math.min(w, h), dx, a + o, y)
    face([[b, y, c], [a, y, c], [a, f, c], [b, f, c]], Math.min(w, h), dx, a + o + 3.1, y)
    face([[b, y, e], [b, y, c], [b, f, c], [b, f, e]], Math.min(d, h), dz, c + o + 5.3, y)
    face([[a, y, c], [a, y, e], [a, f, e], [a, f, c]], Math.min(d, h), dz, c + o + 7.7, y)
    face([[a, f, e], [b, f, e], [b, f, c], [a, f, c]], Math.min(w, d), d > w, a + o, c)
    if (dessous) face([[a, y, c], [b, y, c], [b, y, e], [a, y, e]], Math.min(w, d), d > w, a + o, c)
  }

  /** solide de révolution : profil [rayon, hauteur] de bas en haut */
  tour(x: number, y: number, z: number, profil: [number, number][], seg: number, mat: number, t: Teinte, plat = false, ez = 1): void {
    for (let i = 0; i < profil.length - 1; i++) {
      const [r0, h0] = profil[i]
      const [r1, h1] = profil[i + 1]
      const l = Math.hypot(r1 - r0, h1 - h0) || 1
      const ny = (r0 - r1) / l
      const nr = (h1 - h0) / l
      const base = this.n
      const rm = Math.max(r0, r1)
      for (let s = 0; s <= seg; s++) {
        for (const demi of plat ? [-0.5, 0.5] : [0]) {
          const a = (s / seg) * Math.PI * 2
          const an = a + (demi * Math.PI * 2) / seg
          const n: V3 = norm([Math.sin(an) * nr, ny, (Math.cos(an) * nr) / ez])
          const u = a * rm
          this.sommet([x + Math.sin(a) * r0, y + h0, z + Math.cos(a) * r0 * ez], n, t, u, y + h0, mat)
          this.sommet([x + Math.sin(a) * r1, y + h1, z + Math.cos(a) * r1 * ez], n, t, u, y + h0 + l, mat)
        }
      }
      for (let s = 0; s < seg; s++) {
        const j = plat ? base + s * 4 + 2 : base + s * 2
        this.idx.push(j, j + 2, j + 3, j, j + 3, j + 1)
      }
    }
  }

  /** corps tourné sur une courbe douce passant par `profil` ; `ez` l'aplatit d'avant en arrière */
  galbe(x: number, y: number, z: number, profil: [number, number][], seg: number, mat: number, t: Teinte, ez = 1, fin = 4): void {
    const q = (i: number) => profil[Math.max(0, Math.min(profil.length - 1, i))]
    const p: [number, number][] = [profil[0]]
    for (let i = 0; i < profil.length - 1; i++)
      for (let k = 1; k <= fin; k++) {
        const u = k / fin
        const c = [0, 1].map((d) => {
          const [a, b, e, f] = [q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d]]
          return 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - f) * u * u + (3 * b - a - 3 * e + f) * u * u * u)
        })
        p.push([Math.max(0, c[0]), c[1]])
      }
    this.tour(x, y, z, p, seg, mat, t, false, ez)
  }

  /**
   * Des quatre sommets qu'on vient de poser, dit au shader comment la pierre s'y taille : un
   * linteau, un appui, une marche sont d'un seul bloc (5) ; une assise basse se monte en petites
   * pierres (6). Un pan de mur enduit du hameau ou du bourg est en torchis (7). L'octet 30, qui
   * porte ailleurs le fil du bois, ne sert à rien d'autre sur la pierre ni sur l'enduit.
   */
  calibrer(mat: number, a: V3, b: V3, d: V3, rives: number): void {
    if (mat !== MAT.PIERRE && mat !== MAT.MOELLON) return
    const w = (rives & 3) === 3 ? Math.hypot(...sub(b, a)) : 9
    const h = (rives & 12) === 12 ? Math.hypot(...sub(d, a)) : 9
    const code = mat === MAT.MOELLON ? (Math.min(w, h) < 0.52 ? 6 : 0) : Math.min(w, h) < 0.39 && Math.max(w, h) < 1.7 ? 5 : 0
    if (code) for (let k = this.n - 4; k < this.n; k++) this.b[k * PAS + 30] = code
  }

  /** qui pose ses sommets lui-même annonce ici le coin suivant (0 à 3, dans l'ordre de `quad`) et les vraies arêtes de sa face ; sans argument, c'est fini */
  coin(i = 0, rives = 0): void {
    this.rive = rives ? (this.lot << 4) | (i % 3 ? rives & 2 : rives & 1) | (i < 2 ? rives & 4 : rives & 8) : 0
  }

  /**
   * Une moulure filée de `p` à `q` : son profil est une suite de points (saillie vers
   * `sort`, hauteur vers `haut`), parcourue du bas vers le haut ; chaque facette garde son arête.
   */
  moulure(p: V3, q: V3, sort: V3, haut: V3, profil: [number, number][], mat: number, teintes: Teinte[]): void {
    const pt = (o: V3, [d, k]: [number, number]): V3 => [o[0] + sort[0] * d + haut[0] * k, o[1] + sort[1] * d + haut[1] * k, o[2] + sort[2] * d + haut[2] * k]
    const inverse = dot(cross(haut, sort), sub(q, p)) < 0
    const [a, b] = inverse ? [q, p] : [p, q]
    let v = 0
    for (let i = 0; i < profil.length - 1; i++) {
      this.quad(pt(a, profil[i]), pt(b, profil[i]), pt(b, profil[i + 1]), pt(a, profil[i + 1]), mat, teintes[Math.min(i, teintes.length - 1)], 0, v, 0, RIVE.BAS | RIVE.HAUT)
      v += Math.hypot(profil[i + 1][0] - profil[i][0], profil[i + 1][1] - profil[i][1])
    }
  }

  /** une tête de clou forgée sur une face tournée vers +Z : sept sommets, quand une sphère en veut trente */
  clou(x: number, y: number, z: number, r: number, mat: number, t: Teinte): void {
    const c = this.sommet([x, y, z + r * 0.75], [0, 0, 1], t, x, y, mat)
    for (let i = 0; i < 6; i++) {
      const [a, b] = [Math.cos(i * 1.0472) * r, Math.sin(i * 1.0472) * r]
      this.sommet([x + a, y + b, z], norm([a, b, r * 0.5]), t, x + a, y + b, mat)
      this.idx.push(c, c + 1 + i, c + 1 + ((i + 1) % 6))
    }
  }

  cylindre(x: number, y: number, z: number, r: number, h: number, seg: number, mat: number, t: Teinte, r2 = r): void {
    this.tour(x, y, z, r2 > 0 ? [[r, 0], [r2, h], [0, h]] : [[r, 0], [0, h]], seg, mat, t)
  }

  sphere(x: number, y: number, z: number, r: number, mat: number, t: Teinte, seg = 10, ry = r): void {
    const base = this.n
    const la = Math.max(4, Math.round(seg * 0.7))
    for (let i = 0; i <= la; i++) {
      const p = (i / la) * Math.PI
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2
        const n: V3 = [Math.sin(p) * Math.sin(a), -Math.cos(p), Math.sin(p) * Math.cos(a)]
        this.sommet([x + n[0] * r, y + n[1] * ry, z + n[2] * r], n, t, a * r, p * r, mat)
      }
    }
    for (let i = 0; i < la; i++)
      for (let j = 0; j < seg; j++) {
        const k = base + i * (seg + 1) + j
        this.idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1)
      }
  }

  /** poutre ronde d'un point à un autre */
  poutre(a: V3, b: V3, r: number, mat: number, t: Teinte, seg = 6, r2 = r): void {
    const d = norm(sub(b, a))
    const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(d, u)
    const l = Math.hypot(...sub(b, a))
    const base = this.n
    for (let s = 0; s <= seg; s++) {
      const an = (s / seg) * Math.PI * 2
      const n: V3 = [
        u[0] * Math.cos(an) + v[0] * Math.sin(an),
        u[1] * Math.cos(an) + v[1] * Math.sin(an),
        u[2] * Math.cos(an) + v[2] * Math.sin(an),
      ]
      this.sommet([a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], n, t, 0, an * r, mat)
      this.sommet([b[0] + n[0] * r2, b[1] + n[1] * r2, b[2] + n[2] * r2], n, t, l, an * r, mat)
    }
    const m: V3 = [-d[0], -d[1], -d[2]]
    const ca = this.sommet(a, m, t, 0, 0, mat)
    const cb = this.sommet(b, d, t, 0, 0, mat)
    for (let s = 0; s < seg; s++) {
      const j = base + s * 2
      this.idx.push(j, j + 3, j + 1, j, j + 2, j + 3)
    }
    // les bouts sont PLATS : ils ont leurs propres sommets, sinon la lumière les bombe
    for (const [c, o, n, k] of [[ca, a, m, r], [cb, b, d, r2]] as const) {
      const b0 = this.n
      for (let s = 0; s <= seg; s++) {
        const an = (s / seg) * Math.PI * 2
        const q: V3 = [u[0] * Math.cos(an) + v[0] * Math.sin(an), u[1] * Math.cos(an) + v[1] * Math.sin(an), u[2] * Math.cos(an) + v[2] * Math.sin(an)]
        this.sommet([o[0] + q[0] * k, o[1] + q[1] * k, o[2] + q[2] * k], n, t, Math.cos(an) * k, Math.sin(an) * k, mat)
      }
      for (let s = 0; s < seg; s++) {
        if (c === ca) this.idx.push(c, b0 + s + 1, b0 + s)
        else this.idx.push(c, b0 + s, b0 + s + 1)
      }
    }
  }

  /**
   * Une tuile canal couchée sur `o`, longue de `L` vers `h`, bombée vers `n` ; `l` est
   * son travers (l × h = n). `v` cale sa matière ; `levre` donne l'épaisseur de son bout.
   */
  tuile(o: V3, h: V3, l: V3, n: V3, L: number, r0: number, r1: number, v: number, t: Teinte, levre = true, ouvre = 0): void {
    const K = 4
    const pt = (q: number, k: number, r: number): V3 => {
      const [x, y] = [-Math.cos(q) * r, Math.sin(q) * r]
      return [o[0] + h[0] * k + l[0] * x + n[0] * y, o[1] + h[1] * k + l[1] * x + n[1] * y, o[2] + h[2] * k + l[2] * x + n[2] * y]
    }
    const an = (k: number) => -ouvre + (k / K) * (Math.PI + 2 * ouvre)
    const i = this.n
    for (let k = 0; k <= K; k++) {
      const [x, y] = [-Math.cos(an(k)), Math.sin(an(k))]
      const m: V3 = [l[0] * x + n[0] * y, l[1] * x + n[1] * y, l[2] * x + n[2] * y]
      this.sommet(pt(an(k), 0, r0), m, t, 0.15, v, MAT.TUILE)
      this.sommet(pt(an(k), L, r1), m, t, 0.15, v + L, MAT.TUILE)
      if (k) this.idx.push(i + k * 2 - 2, i + k * 2, i + k * 2 + 1, i + k * 2 - 2, i + k * 2 + 1, i + k * 2 - 1)
    }
    if (!levre) return
    const j = this.n
    const m: V3 = [-h[0], -h[1], -h[2]]
    const c: Teinte = [t[0] * 0.82, t[1] * 0.76, t[2] * 0.72]
    for (let k = 0; k <= K; k++) {
      this.sommet(pt(an(k), 0, r0), m, t, 0.15, v + 0.1, MAT.TUILE)
      this.sommet(pt(an(k), 0.004, r0 * 0.74), m, c, 0.15, v + 0.12, MAT.TUILE)
      if (k) this.idx.push(j + k * 2 - 2, j + k * 2 - 1, j + k * 2 + 1, j + k * 2 - 2, j + k * 2 + 1, j + k * 2)
    }
  }
  /** la file des faîtières, de `a` à `b` : chacune chausse la suivante, aucune n'est tout à fait dans l'axe */
  faitage(a: V3, b: V3, r: number, t: Teinte, bouts = true): void {
    const d = sub(b, a)
    const lg = Math.hypot(...d)
    const h = norm(d)
    const l = norm(cross(h, [0, 1, 0]))
    const n = cross(l, h)
    const nb = Math.max(1, Math.round(lg / 0.44))
    for (let i = 0; i < nb; i++) {
      const g = a[0] * 3.1 + a[2] * 1.7 + i
      const k = (i * lg) / nb
      const e = (hasard(g, 1) - 0.5) * 0.018
      this.tuile([a[0] + h[0] * k + l[0] * e, a[1] + h[1] * k, a[2] + h[2] * k + l[2] * e], h, l, n, (lg / nb) * 1.08, r * (1.04 + hasard(g, 2) * 0.08), r * 0.9, i * 0.42 + 0.02, [t[0] * (0.84 + hasard(g, 3) * 0.3), t[1] * (0.84 + hasard(g, 3) * 0.3), t[2] * (0.84 + hasard(g, 3) * 0.3)], true, 0.32)
    }
    if (bouts)
      for (const [p, s] of [[a, -1], [b, 1]] as const) {
        // un disque d'argile ferme chaque bout
        const c = this.sommet([p[0] + h[0] * s * 0.01, p[1], p[2] + h[2] * s * 0.01], [h[0] * s, h[1] * s, h[2] * s], t, 0.15, 0.2, MAT.TUILE)
        for (let k = 0; k <= 5; k++) {
          const q = -0.32 + (k / 5) * (Math.PI + 0.64)
          const [x, y] = [-Math.cos(q) * r * 0.98, Math.sin(q) * r * 0.98]
          this.sommet([p[0] + h[0] * s * 0.01 + l[0] * x + n[0] * y, p[1] + l[1] * x + n[1] * y, p[2] + h[2] * s * 0.01 + l[2] * x + n[2] * y], [h[0] * s, h[1] * s, h[2] * s], t, 0.15 + x * 0.3, 0.2 + y * 0.3, MAT.TUILE)
          if (k) this.idx.push(c, c + k, c + k + 1)
        }
      }
  }

  /**
   * Toit à deux pans, faîtage selon X. `w` × `d` est l'emprise des MURS ; les
   * pans débordent de `deb`. Les pignons sont fermés dans la matière du mur.
   */
  toit(x: number, y: number, z: number, w: number, d: number, h: number, mat: number, t: Teinte, pignon: Teinte, matPignon: number, deb = 0.35): void {
    const ep = 0.16
    const p = h / (d / 2)
    const a = x - w / 2 - deb
    const b = x + w / 2 + deb
    const zb = d / 2 + deb
    const yb = y - deb * p
    const yh = y + h
    // sous les tuiles, l'égout et la rive sont des planches
    const [mr, tr]: [number, Teinte] = mat === MAT.TUILE ? [MAT.BOIS, C.bois] : mat === MAT.CHAUME ? [mat, [t[0] * 0.5, t[1] * 0.48, t[2] * 0.46]] : [MAT.UNI, t]
    const e0 = mat === MAT.TUILE ? 0.045 : 0
    for (const s of [1, -1]) {
      const g = s > 0 ? a : b
      const dr = s > 0 ? b : a
      this.quad([g, yb + ep, z + s * zb], [dr, yb + ep, z + s * zb], [dr, yh + ep, z], [g, yh + ep, z], mat, t, g, 0)
      this.quad([dr, yb, z + s * zb], [g, yb, z + s * zb], [g, yh, z], [dr, yh, z], MAT.BOIS, C.boisSombre)
      this.quad([g, yb, z + s * zb], [dr, yb, z + s * zb], [dr, yb + ep - e0, z + s * zb], [g, yb + ep - e0, z + s * zb], mr, tr, 0, 0.03, 0, RIVE.TOUTES)
      for (const [c, o] of [[a, -1], [b, 1]] as const) {
        const q: [V3, V3, V3, V3] = [
          [c, yb, z + s * zb], [c, yh, z], [c, yh + ep, z], [c, yb + ep, z + s * zb],
        ]
        if (s * o > 0) this.quad(q[0], q[1], q[2], q[3], mr, tr, 0, 0.03, 0, RIVE.BAS | RIVE.HAUT)
        else this.quad(q[1], q[0], q[3], q[2], mr, tr, 0, 0.03, 0, RIVE.BAS | RIVE.HAUT)
      }
    }
    if (mat === MAT.TUILE) this.faitage([a - 0.03, yh + ep + 0.01, z], [b + 0.03, yh + ep + 0.01, z], 0.135, t)
    if (mat === MAT.CHAUME) {
      // la paille se pose sur ces pans-là, en rangs, et déborde de l'égout comme de la rive
      const la = Math.hypot(zb, zb * p)
      const k = Math.min(1, 0.42 + la * 0.3)
      const g = x * 3.7 + z * 5.1 + w * 2.3 + h
      const y0 = yb + ep
      for (const s of [1, -1])
        lits(this, rampant([s > 0 ? a : b, y0, z + s * zb], [s > 0 ? b : a, y0, z + s * zb], [s > 0 ? b : a, yh + ep, z], [s > 0 ? a : b, yh + ep, z]), { lg: b - a, la, t, graine: g + s, k, haut: 1 - 0.2 / la, dessous: ep + 0.02 })
      selle(this, [a, yh + ep, z], [b, yh + ep, z], p, t, { k, graine: g })
    }
    // les pignons
    const e = w / 2
    this.quad([x + e, y, z + d / 2], [x + e, y, z - d / 2], [x + e, yh, z], [x + e, yh, z], matPignon, pignon, 0, y)
    this.quad([x - e, y, z - d / 2], [x - e, y, z + d / 2], [x - e, yh, z], [x - e, yh, z], matPignon, pignon, 0, y)
  }

  /** toit en pavillon : quatre pans vers un point ; ses tuiles sont en volume, et des faîtières couvrent ses arêtiers */
  pavillon(x: number, y: number, z: number, w: number, d: number, h: number, mat: number, t: Teinte, deb = 0.35): void {
    const a = w / 2 + deb
    const b = d / 2 + deb
    const s: V3 = [x, y + h, z]
    // sous la paille, le lattis rentre : elle arrondit les angles
    const f = mat === MAT.CHAUME ? 0.92 : 1
    const c: V3[] = [[x - a * f, y, z + b * f], [x + a * f, y, z + b * f], [x + a * f, y, z - b * f], [x - a * f, y, z - b * f]]
    if (mat === MAT.CHAUME) {
      const la = Math.hypot(a, h)
      const g = x * 3.7 + z * 5.1 + w
      lits(this, cloche(x, z, a, 0.06, y + 0.04, y + h + 0.02, { carre: true, ez: b / a }), { lg: 7.6 * a, la, t, graine: g, ferme: true, part: (v) => 1 - v * 0.96, k: Math.min(1, 0.45 + la * 0.28), dessous: 0.14, haut: 1 - 0.12 / la, pas: 0.15 })
      bouquet(this, x, y + h + 0.06, z, 0.17, t, g)
    }
    for (let i = 0; i < 4; i++) {
      const [p, q] = [c[i], c[(i + 1) % 4]]
      this.quad(p, q, s, s, mat, t)
      if (mat === MAT.CHAUME) continue
      if (mat !== MAT.TUILE || a < 0.5) {
        this.poutre(p, s, 0.09, MAT.UNI, t, 5)
        continue
      }
      this.faitage([p[0] + (p[0] - x) * 0.012, p[1] + 0.03, p[2] + (p[2] - z) * 0.012], [s[0], s[1] + 0.03, s[2]], 0.105, t, false)
      const lg = Math.hypot(q[0] - p[0], q[2] - p[2])
      const l: V3 = [(q[0] - p[0]) / lg, 0, (q[2] - p[2]) / lg]
      const mi: V3 = [(p[0] + q[0]) / 2, y, (p[2] + q[2]) / 2]
      const haut = sub(s, mi)
      const ha = Math.hypot(...haut)
      const up = norm(haut)
      const n = cross(l, up)
      for (let u = 0.15; u < lg - 0.06; u += 0.3) {
        // la file s'arrête contre l'arêtier
        const fin = ha * (1 - Math.abs(u - lg / 2) / (lg / 2))
        for (let v = -0.05, k = 0; v < fin - 0.05; v += 0.42, k++) {
          const g = u * 7.3 + k * 3.1 + i * 19.7 + x + z
          const f = 0.8 + hasard(g, 4) * 0.4
          this.tuile([p[0] + l[0] * u + up[0] * v + n[0] * 0.012, p[1] + up[1] * v + n[1] * 0.012, p[2] + l[2] * u + up[2] * v + n[2] * 0.012], up, l, n, Math.min(0.46, fin - v), 0.08, 0.062, k * 0.42, [t[0] * f, t[1] * f, t[2] * f], k < 5)
        }
      }
    }
    if (mat === MAT.TUILE && a >= 0.5) this.tour(x, y + h - 0.02, z, [[0.17, 0], [0.13, 0.1], [0, 0.14]], 8, MAT.TUILE, t)
    this.quad(c[3], c[2], c[1], c[0], MAT.BOIS, C.boisSombre)
  }

  /** panneau à coordonnées de dessin BRUTES (feuillage, flammes, brins) : `extra` par sommet */
  panneau(q: [V3, V3, V3, V3], uv: [number, number][], n: V3, mat: number, t: Teinte, extra: [number, number, number, number] = [0, 0, 0, 0]): void {
    const i = this.n
    for (let j = 0; j < 4; j++) this.sommet(q[j], n, t, uv[j][0] / this.k, uv[j][1] / this.k, mat, extra[j])
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** ce que pose `f` ne se dessinera que vu de près */
  dePres(f: () => void): void {
    const g = this.idx
    this.idx = this.menus
    f()
    this.idx = g
  }
  /** ce que pose `f` tient lieu, de loin, d'un détail posé par `dePres` */
  deLoin(f: () => void): void {
    const g = this.idx
    this.idx = this.esquisses
    f()
    this.idx = g
  }
  /**
   * Ce que pose `f` double un volume qui porte déjà son ombre : la paille sur son lattis, la
   * poutre à demi noyée dans le mur. On le peint partout, mais la carte des ombres s'en passe,
   * elle qui redessine tout plusieurs fois. Si l'ouvrage n'est pas `soigne`, rien n'est mis à part.
   */
  parure(f: () => void): void {
    if (!this.soigne || this.idx === this.menus || this.idx === this.esquisses) return f()
    const g = this.idx
    this.idx = this.parures
    f()
    this.idx = g
  }
  /** l'ouvrage est fini : l'esquisse d'abord, le corps, sa parure, puis le menu détail */
  ranger(): void {
    const [a, b, c] = [this.esquisses.length, this.idx.length, this.parures.length]
    this.idx = this.esquisses.concat(this.idx, this.parures, this.menus)
    this.esquisses = []
    this.menus = []
    this.parures = []
    this.bornes = [a, a + b + c, this.idx.length]
    if (this.soigne) this.bornes.push(a + b)
    this.soigne = false
  }

  tampon(): Uint8Array {
    return this.b.subarray(0, this.n * PAS)
  }
  indices(): Uint32Array {
    return new Uint32Array(this.idx)
  }
}

/**
 * Le bois rond n'est pas bordé de planches : son fil court d'un bout à l'autre.
 * Rien ne le dit dans le maillage, mais une surface ronde se reconnaît à ses
 * normales qui tournent ; le fil suit celle des deux coordonnées où elles ne
 * tournent pas. Le code va dans l'octet 30, que personne n'écrit.
 */
export function orienterBois(m: Maillage): void {
  if (m.oriente) return
  m.oriente = true
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, m.n * (PAS / 4))
  const s = new Int8Array(o.buffer, o.byteOffset, m.n * PAS)
  let feuilles = 0
  for (let i = 0; i < m.n; i++) if (o[i * PAS + 28] === MAT.FEUILLE) feuilles++
  const arbre = feuilles > m.n * 0.3
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = m.idx[i]
    if (o[a * PAS + 28] !== MAT.BOIS || o[a * PAS + 30] & 128) continue // l'écorce d'un arbre sait déjà son fil, fût-il planté dans une cour
    const b = m.idx[i + 1]
    const c = m.idx[i + 2]
    const d = (k: number, j: number) => f[k * 8 + j] - f[a * 8 + j]
    const [u1, v1, u2, v2] = [d(b, 5), d(b, 6), d(c, 5), d(c, 6)]
    const det = u1 * v2 - u2 * v1
    let du = 0
    let dv = 0
    if (Math.abs(det) > 1e-9)
      for (let k = 12; k < 15; k++) {
        const n1 = (s[b * PAS + k] - s[a * PAS + k]) / 127
        const n2 = (s[c * PAS + k] - s[a * PAS + k]) / 127
        du += ((n1 * v2 - n2 * v1) / det) ** 2
        dv += ((n2 * u1 - n1 * u2) / det) ** 2
      }
    const tour = Math.sqrt(Math.max(du, dv)) // l'inverse du rayon
    let code = 0
    if (tour > 0.5) {
      const v = du > dv
      // l'axe : le long du fil, de combien monte-t-on ?
      const monte = Math.abs(v ? (d(c, 1) * u1 - d(b, 1) * u2) / det : (d(b, 1) * v2 - d(c, 1) * v1) / det)
      const ecorce = arbre ? tour < 25 : tour < 7.5 && monte < 0.35
      code = (v ? 2 : 1) + (ecorce ? 2 : 0)
    } else if (Math.max(Math.abs(u1), Math.abs(u2), Math.abs(u2 - u1), Math.abs(v1), Math.abs(v2), Math.abs(v2 - v1)) < 0.45) code = 1 // un bout, trop petit pour deux planches
    for (const k of [a, b, c]) if (code || !o[k * PAS + 30]) o[k * PAS + 30] = code
  }
  for (let i = 0; i < m.n; i++) o[i * PAS + 30] &= 127
}
