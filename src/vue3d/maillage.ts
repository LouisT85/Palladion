import { alea } from '../components/map/art'
import { cross, norm, sub, type V3 } from './maths'

/*
 * ═════════════════════════ LE TAILLEUR DE VOLUMES ═════════════════════════
 *
 * Pas un modèle importé : chaque édifice est composé de volumes simples posés
 * par code, comme l'art SVG l'est de tracés. Un sommet emporte sa position, sa
 * normale, sa couleur, des coordonnées de MATIÈRE en unités du monde (une pierre
 * a la même taille sur un muret et sur un donjon) et le numéro de la matière,
 * que le shader sait peindre : joints, tuiles, veines, chaume.
 */

export const MAT = {
  UNI: 0,
  ENDUIT: 1,
  PIERRE: 2,
  MOELLON: 3,
  TUILE: 4,
  BOIS: 5,
  CHAUME: 6,
  FEUILLE: 7,
  MARBRE: 8,
  TISSU: 9,
  FEU: 10,
  BRONZE: 11,
  SOL: 12,
  ROCHE: 13,
  FENETRE: 14,
  /** prend la teinte de l'instance : tuniques, boucliers, panaches */
  TEINTE: 15,
  HERBE: 16,
  /** la pierre de la chaussée : grain lu dans le monde, teinte par exemplaire */
  PAVE: 17,
  /** pétales : dentelle de corolles sur les arbres, facettes nues dans les talus (voir fleurs.ts) */
  PETALE: 18,
} as const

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
export const USURE = [1, 1, 0.88, 0.4, 0.06] as const

export const PAS = 32 // octets par sommet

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
  /** déjà prêt pour la carte graphique : le téléversement n'a plus rien à calculer */
  appret?: { boite: [number, number, number, number, number, number]; idx: Uint32Array }
  /** le fil du bois est déjà écrit dans les sommets */
  oriente = false
  /** la liste va de ce qui ne sert que de loin à ce qui ne sert que de près : [début du commun, sa fin, longueur totale] */
  bornes?: [number, number, number]
  private menus: number[] = []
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
    const m = this.monde(p)
    this.f[i] = m[0]
    this.f[i + 1] = m[1]
    this.f[i + 2] = m[2]
    this.s[o + 12] = Math.round((n[0] * this.cos + n[2] * this.sin) * 127)
    this.s[o + 13] = Math.round(n[1] * 127)
    this.s[o + 14] = Math.round((-n[0] * this.sin + n[2] * this.cos) * 127)
    this.b[o + 16] = c[0]
    this.b[o + 17] = c[1]
    this.b[o + 18] = c[2]
    this.b[o + 19] = mat === MAT.ENDUIT ? this.usure * 255 : extra
    this.f[i + 5] = u * this.k
    this.f[i + 6] = v * this.k
    this.b[o + 28] = mat
    this.b[o + 29] = this.os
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

  /** quadrilatère a→b→c→d (sens direct vu de face), matière déroulée à l'échelle 1 */
  quad(a: V3, b: V3, c: V3, d: V3, mat: number, t: Teinte, u0 = 0, v0 = 0, extra = 0): void {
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
    const i = this.sommet(a, n, t, u0, v0, mat, extra)
    this.sommet(b, n, t, u0 + lu, v0, mat, extra)
    this.sommet(c, n, t, ...uv(c), mat, extra)
    this.sommet(d, n, t, ...uv(d), mat, extra)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** pavé posé sur (x, y, z), centré en x et z ; `y` est sa base */
  boite(x: number, y: number, z: number, w: number, h: number, d: number, mat: number, t: Teinte, dessous = false): void {
    const a = x - w / 2
    const b = x + w / 2
    const c = z - d / 2
    const e = z + d / 2
    const f = y + h
    this.quad([a, y, e], [b, y, e], [b, f, e], [a, f, e], mat, t, a, y)
    this.quad([b, y, c], [a, y, c], [a, f, c], [b, f, c], mat, t, a + 3.1, y)
    this.quad([b, y, e], [b, y, c], [b, f, c], [b, f, e], mat, t, c + 5.3, y)
    this.quad([a, y, c], [a, y, e], [a, f, e], [a, f, c], mat, t, c + 7.7, y)
    this.quad([a, f, e], [b, f, e], [b, f, c], [a, f, c], mat, t, a, c)
    if (dessous) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], mat, t, a, c)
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
    for (const s of [1, -1]) {
      const g = s > 0 ? a : b
      const dr = s > 0 ? b : a
      this.quad([g, yb + ep, z + s * zb], [dr, yb + ep, z + s * zb], [dr, yh + ep, z], [g, yh + ep, z], mat, t, g, 0)
      this.quad([dr, yb, z + s * zb], [g, yb, z + s * zb], [g, yh, z], [dr, yh, z], MAT.BOIS, C.boisSombre)
      this.quad([g, yb, z + s * zb], [dr, yb, z + s * zb], [dr, yb + ep, z + s * zb], [g, yb + ep, z + s * zb], MAT.UNI, t)
      for (const [c, o] of [[a, -1], [b, 1]] as const) {
        const q: [V3, V3, V3, V3] = [
          [c, yb, z + s * zb], [c, yh, z], [c, yh + ep, z], [c, yb + ep, z + s * zb],
        ]
        if (s * o > 0) this.quad(q[0], q[1], q[2], q[3], MAT.UNI, t)
        else this.quad(q[1], q[0], q[3], q[2], MAT.UNI, t)
      }
    }
    if (mat === MAT.TUILE) this.poutre([a, yh + ep + 0.02, z], [b, yh + ep + 0.02, z], 0.14, MAT.UNI, t, 7)
    if (mat === MAT.CHAUME) this.poutre([a, yh + ep, z], [b, yh + ep, z], 0.22, MAT.CHAUME, t, 7)
    // les pignons
    const e = w / 2
    this.quad([x + e, y, z + d / 2], [x + e, y, z - d / 2], [x + e, yh, z], [x + e, yh, z], matPignon, pignon, 0, y)
    this.quad([x - e, y, z - d / 2], [x - e, y, z + d / 2], [x - e, yh, z], [x - e, yh, z], matPignon, pignon, 0, y)
  }

  /** toit en pavillon : quatre pans vers un point */
  pavillon(x: number, y: number, z: number, w: number, d: number, h: number, mat: number, t: Teinte, deb = 0.35): void {
    const a = w / 2 + deb
    const b = d / 2 + deb
    const s: V3 = [x, y + h, z]
    const c: V3[] = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]]
    for (let i = 0; i < 4; i++) {
      this.quad(c[i], c[(i + 1) % 4], s, s, mat, t)
      this.poutre(c[i], s, 0.09, MAT.UNI, t, 5)
    }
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
  /** l'ouvrage est fini : l'esquisse d'abord, le corps, puis le menu détail */
  ranger(): void {
    const [a, b] = [this.esquisses.length, this.idx.length]
    this.idx = this.esquisses.concat(this.idx, this.menus)
    this.esquisses = []
    this.menus = []
    this.bornes = [a, a + b, this.idx.length]
  }

  tampon(): Uint8Array {
    return this.b.subarray(0, this.n * PAS)
  }
  indices(): Uint32Array {
    return new Uint32Array(this.idx)
  }
}
