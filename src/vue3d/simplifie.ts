import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { clairsemer, panneaux, PEU, type Loin } from './allege'
import { MAT, PAS } from './codes'

/*
 * ═══════════════════════════ LE MODÈLE DE LOIN, AU PLUS JUSTE ═══════════════════════════
 *
 * `allege.ts` range les sommets dans des cases : c'est rapide, mais aveugle. Un mur plat y
 * garde autant de triangles qu'un chapiteau. Ici on demande à meshoptimizer (Arseny
 * Kapoulkine, licence MIT) d'ôter les sommets un à un, en commençant par ceux dont l'absence
 * se voit le moins, et de s'arrêter quand la surface s'écarterait de plus de `erreur` mètres
 * de la vraie. À l'œil, c'est mieux tenu ; à la carte graphique, deux fois moins lourd.
 *
 * Il ne connaît que des positions et des nombres. Trois choses lui échappent, qu'on surveille :
 *  — un triangle ne mélange jamais deux matières, deux os ni deux marques : le shader les lit d'un bloc ;
 *  — nos arêtes sont vives : chaque face a ses propres sommets, tournés comme elle. Quand un
 *    triangle finit accroché au sommet d'une autre face, on lui en retrouve un, ou on lui en fait un ;
 *  — le feuillage est découpé dans un dessin : on n'y touche pas ici, on l'éclaircit (voir allege.ts).
 */

/** ce qui se découpe dans un dessin : on n'y déplace rien */
const ENTIERES = new Set<number>([MAT.FEUILLE, MAT.PETALE, MAT.HERBE, MAT.FEU])
/** une face tournée d'un tiers de tour, une teinte changée d'un quart : autant que toute l'erreur permise */
const POIDS = { normale: 1.6, teinte: 3 }
/** le feuillage : à partir de cette erreur, un panneau pour tant d'autres, élargi d'autant */
const ECLAIRCIE: readonly [erreur: number, un: number, large: number][] = [[0.07, 6, 2.05], [0.015, 3, 1.5]]
/** en deçà, un sommet emprunté est trop de travers pour sa facette : le cosinus de l'angle */
const DE_TRAVERS = 0.6
/** l'écart de teinte, sur trois fois 255, à partir duquel une couture se garde */
const CONTRASTE = 40
/** ce qu'on ne prend pas la peine de garder : une version qui n'épargne presque rien */
const VAIN = 0.85

export const pret = (): Promise<void> => MeshoptSimplifier.ready
export const possible = (): boolean => MeshoptSimplifier.supported

/** une face compte pour grande au-delà de tant d'erreurs de long, et de large */
const GRANDE = 4
const LARGE = 1.2
/** ce qu'une pièce mince peut perdre de son épaisseur ; et la taille, en erreurs, sous laquelle une pièce entière s'en va */
const MINCE = 0.3
const MIETTE = 2
/**
 * Il compte en simple précision, sur un modèle ramené à un mètre : dans soixante mètres de maisons, un centimètre
 * se perdait dans l'arrondi et rien ne se réduisait. On lui donne la cité par carrés de tant de mètres.
 */
const COIN = 4

/** une pièce d'un seul tenant : ses triangles, son axe le plus mince, son épaisseur et sa longueur */
interface Piece {
  t: Int32Array
  axe: number[]
  mince: number
  long: number
  /** le carré de terrain où elle se tient */
  coin: number
}
/** des triangles à réduire ensemble ; `double` : l'endroit d'une toile, dont l'envers suivra */
interface Lot {
  idx: Uint32Array
  double: boolean
  pieces: Piece[]
  /** par triangle : sa normale, sa plus petite hauteur, son plus grand côté, le double de son aire */
  N: Float32Array
  etroit: Float32Array
  long: Float32Array
  aire: Float32Array
}
interface Tranche {
  de: number
  z: number
  /** ce qui se découpe dans un dessin, gardé tel quel */
  entiers: number[]
  lots: Lot[]
}

/**
 * Un modèle prêt à se réduire : ce qui ne dépend pas de l'erreur se calcule une fois. `esq`, `porte`, `fin` : où finissent,
 * dans la liste, l'esquisse, ce qui porte ombre, ce qui se voit de loin.
 */
export class Reducteur {
  private f: Float32Array
  private s: Int8Array
  private u: Uint32Array
  private sol: boolean
  private chef: Int32Array
  private suivant: Int32Array
  private garde: Uint8Array
  private tranches: Tranche[] | null = null
  private local: Int32Array
  private tete: Int32Array
  /** les sommets que nos facettes ont demandés : d'une version à l'autre, ce sont souvent les mêmes */
  private ajoutes = new Map<number, number[]>()
  constructor(private o: Uint8Array, private n: number, private idx: ArrayLike<number>, private porte = idx.length, private fin = idx.length, private esq = 0) {
    this.f = new Float32Array(o.buffer, o.byteOffset, (n * PAS) / 4)
    this.s = new Int8Array(o.buffer, o.byteOffset, n * PAS)
    this.u = new Uint32Array(o.buffer, o.byteOffset, (n * PAS) / 4)
    this.sol = fin > 0 && o[idx[0] * PAS + 28] === MAT.SOL
    const { u } = this
    const j = jumeaux(u, n)
    this.chef = j.chef
    this.suivant = j.suivant
    this.garde = new Uint8Array(n)
    this.local = new Int32Array(n).fill(-1)
    this.tete = new Int32Array(n).fill(-1)
    // là où deux matières ou deux teintes se touchent, on ne franchit pas la couture : on peut seulement glisser le long
    for (let i = 0; i < n; i++) if (u[i * 8 + 7] !== u[this.chef[i] * 8 + 7] || this.tranchees(i, this.chef[i])) this.marquer(this.garde, i, 2)
  }

  /** deux teintes que l'œil sépare : la plinthe rouge d'un mur clair */
  private tranchees(i: number, k: number): boolean {
    const { o, u } = this
    return u[i * 8 + 4] !== u[k * 8 + 4] && Math.abs(o[i * PAS + 16] - o[k * PAS + 16]) + Math.abs(o[i * PAS + 17] - o[k * PAS + 17]) + Math.abs(o[i * PAS + 18] - o[k * PAS + 18]) >= CONTRASTE
  }
  private marquer(g: Uint8Array, i: number, v: number): void {
    let k = i
    do {
      g[k] = v
      k = this.suivant[k]
    } while (k !== i)
  }

  private preparer(): Tranche[] {
    const { o, idx, chef, sol } = this
    return [[0, this.esq], [this.esq, this.porte], [this.porte, this.fin]].map(([de, z]) => {
      const entiers: number[] = []
      const plein: number[] = []
      for (let t = de; t + 2 < z; t += 3) {
        // un triangle s'écrit parfois comme un carré dont deux coins se touchent : sa moitié plate égarerait le calcul
        const [a, b, c] = [chef[idx[t]], chef[idx[t + 1]], chef[idx[t + 2]]]
        if (a !== b && b !== c && c !== a) (ENTIERES.has(o[idx[t] * PAS + 28]) ? entiers : plein).push(idx[t], idx[t + 1], idx[t + 2])
      }
      const [simples, doubles] = sol ? [plein, []] : dedoubler(chef, plein)
      return { de, z, entiers, lots: [this.lotir(simples, false), this.lotir(doubles, true)].filter((l) => l.idx.length) }
    })
  }

  private lotir(l: number[], double: boolean): Lot {
    const { f } = this
    const idx = Uint32Array.from(l)
    const nt = idx.length / 3
    const [N, etroit, long, aire] = [new Float32Array(nt * 3), new Float32Array(nt), new Float32Array(nt), new Float32Array(nt)]
    if (this.sol) return { idx, double, pieces: [], N, etroit, long, aire }
    for (let t = 0; t < nt; t++) {
      const i = idx[t * 3] * 8
      const j = idx[t * 3 + 1] * 8
      const k = idx[t * 3 + 2] * 8
      const ax = f[j] - f[i], ay = f[j + 1] - f[i + 1], az = f[j + 2] - f[i + 2]
      const bx = f[k] - f[i], by = f[k + 1] - f[i + 1], bz = f[k + 2] - f[i + 2]
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx
      const h = Math.sqrt(x * x + y * y + z * z)
      const c = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2))
      aire[t] = h
      long[t] = c
      if (h < 1e-10) continue
      N[t * 3] = x / h
      N[t * 3 + 1] = y / h
      N[t * 3 + 2] = z / h
      etroit[t] = h / c
    }
    return { idx, double, pieces: this.separer(idx), N, etroit, long, aire }
  }

  /** ce qui se tient par ses sommets ne fait qu'une pièce */
  private separer(idx: Uint32Array): Piece[] {
    const { chef } = this
    const pere = new Int32Array(this.n).fill(-1)
    const racine = (i: number): number => {
      while (pere[i] !== i) i = pere[i] = pere[pere[i]]
      return i
    }
    for (let k = 0; k < idx.length; k++) pere[chef[idx[k]]] = chef[idx[k]]
    for (let t = 0; t < idx.length; t += 3) {
      const a = racine(chef[idx[t]])
      pere[racine(chef[idx[t + 1]])] = a
      pere[racine(chef[idx[t + 2]])] = a
    }
    const rang = new Map<number, number[]>()
    for (let t = 0; t < idx.length; t += 3) {
      const r = racine(chef[idx[t]])
      const l = rang.get(r)
      if (l) l.push(t / 3)
      else rang.set(r, [t / 3])
    }
    return [...rang.values()].map((l) => {
      const t = Int32Array.from(l)
      return { t, ...carrure(this.f, idx, t) }
    })
  }

  /**
   * Les pierres d'un mur saillent de deux centimètres sur leur mortier. Les enfoncer d'autant ne coûte rien au
   * calcul, mais le mortier passerait devant. On cloue donc les coins de toute grande face qui en domine une autre
   * de moins que l'erreur ; et ses tranches, plus fines qu'un pixel, s'en vont. Rend, par triangle, 1 s'il s'en va.
   */
  private encorbeller(l: Lot, garde: Uint8Array, erreur: number): Uint8Array {
    const { f, o, chef, tete } = this
    const { idx, N, etroit, long, aire } = l
    const nt = idx.length / 3
    /** les grandes faces d'un point, chaînées */
    const suite = new Int32Array(nt * 3).fill(-1)
    for (let t = 0; t < nt; t++) if (long[t] >= erreur * GRANDE && etroit[t] >= erreur * LARGE) for (let s = 0; s < 3; s++) {
      const p = chef[idx[t * 3 + s]]
      suite[t * 3 + s] = tete[p]
      tete[p] = t * 3 + s
    }
    /** la plus grande face de ce point tournée comme `q` */
    const pareille = (p: number, q: number): number => {
      let mieux = 0
      for (let m = tete[p]; m >= 0; m = suite[m]) {
        const w = (m / 3) | 0
        if (aire[w] > mieux && Math.abs(N[q * 3] * N[w * 3] + N[q * 3 + 1] * N[w * 3 + 1] + N[q * 3 + 2] * N[w * 3 + 2]) > 0.9) mieux = aire[w]
      }
      return mieux
    }
    const part = new Uint8Array(nt)
    for (let t = 0; t < nt; t++) {
      // le joint sombre entre deux dalles, c'est leur tranche qui le dessine
      const joint = o[idx[t * 3] * PAS + 28] === MAT.PAVE
      for (let s = 0; s < 6; s++) {
        const a = idx[t * 3 + (s % 3)]
        let m = tete[chef[a]]
        if (m < 0) continue
        const b = idx[t * 3 + ((s < 3 ? s + 1 : s + 2) % 3)]
        const dx = f[b * 8] - f[a * 8], dy = f[b * 8 + 1] - f[a * 8 + 1], dz = f[b * 8 + 2] - f[a * 8 + 2]
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
        // `h` ne dépasse ni l'arête, ni ne tombe sous sa moitié : une longue arête ne franchit pas de marche
        if (d > erreur * 3) continue
        for (; m >= 0; m = suite[m]) {
          const q = (m / 3) | 0
          const h = Math.abs(dx * N[q * 3] + dy * N[q * 3 + 1] + dz * N[q * 3 + 2])
          if (h < 5e-4 || h > erreur * 1.5 || h < d * 0.5) continue
          if (garde[a] !== 1 && aire[q] * 1.02 >= pareille(chef[b], q)) this.marquer(garde, a, 1)
          if (joint) this.marquer(garde, b, 1)
          else if (h < erreur * 0.8 && etroit[t] < erreur && h > d * 0.8 && Math.abs(N[t * 3] * N[q * 3] + N[t * 3 + 1] * N[q * 3 + 1] + N[t * 3 + 2] * N[q * 3 + 2]) < 0.4) part[t] = 1
        }
      }
    }
    for (let k = 0; k < idx.length; k++) tete[chef[idx[k]]] = -1
    return part
  }

  /**
   * Un panneau de deux centimètres devant un mur, un pied de trépied, une dalle : plus minces que l'erreur permise,
   * ils passeraient derrière ce qu'ils habillent, ou se videraient. Chaque pièce d'un seul tenant reçoit donc une erreur
   * à sa mesure. Rend les triangles, réunis par erreur ; une pièce plus petite que l'erreur n'y est plus.
   */
  private assortir(l: Lot, part: Uint8Array, erreur: number): [e: number, lot: number[]][] {
    const lots = new Map<number, [e: number, lot: number[]]>()
    for (const { t, axe, mince, long, coin } of l.pieces) {
      if (long < erreur * MIETTE) continue
      const cran = Math.max(0, Math.min(7, Math.ceil(Math.log2(erreur / Math.max(1e-6, mince * MINCE)))))
      const e = Math.max(1e-3, erreur / 2 ** cran)
      const cle = coin * 8 + cran
      let lot = lots.get(cle)?.[1]
      if (!lot) lots.set(cle, [e, (lot = [])])
      // la tranche d'un panneau tient dans un pixel : ses deux faces suffisent
      const plate = mince < erreur && t.length > 2
      const avant = lot.length
      for (const q of t) {
        if (part[q] || (plate && Math.abs(l.N[q * 3] * axe[0] + l.N[q * 3 + 1] * axe[1] + l.N[q * 3 + 2] * axe[2]) < 0.35)) continue
        lot.push(l.idx[q * 3], l.idx[q * 3 + 1], l.idx[q * 3 + 2])
      }
      if (lot.length === avant) for (const q of t) lot.push(l.idx[q * 3], l.idx[q * 3 + 1], l.idx[q * 3 + 2])
    }
    return [...lots.values()]
  }

  /** confie un lot à meshoptimizer, avec ses seuls sommets : lui donner chaque fois tout le modèle prenait dix fois plus de temps */
  private ronger(lot: ArrayLike<number>, garde: Uint8Array, e: number): Uint32Array {
    const { f, s, o, local } = this
    const ici = new Uint32Array(lot.length)
    const noms: number[] = []
    for (let k = 0; k < lot.length; k++) {
      const i = lot[k]
      if (local[i] < 0) {
        local[i] = noms.length
        noms.push(i)
      }
      ici[k] = local[i]
    }
    const [p, t, g] = [new Float32Array(noms.length * 3), new Float32Array(noms.length * 6), new Uint8Array(noms.length)]
    noms.forEach((i, k) => {
      local[i] = -1
      g[k] = garde[i]
      for (let c = 0; c < 3; c++) {
        p[k * 3 + c] = f[i * 8 + c]
        t[k * 6 + c] = s[i * PAS + 12 + c] / 127
        t[k * 6 + 3 + c] = o[i * PAS + 16 + c] / 255
      }
    })
    // il ramène le lot à un mètre de côté avant de compter : nos poids suivent
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
    for (let k = 0; k < p.length; k++) {
      b[k % 3] = Math.min(b[k % 3], p[k])
      b[(k % 3) + 3] = Math.max(b[(k % 3) + 3], p[k])
    }
    const cote = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2], 1e-6)
    const [pn, pt] = [(POIDS.normale * e) / cote, (POIDS.teinte * e) / cote]
    const [r] = MeshoptSimplifier.simplifyWithAttributes(ici, p, 3, t, 6, [pn, pn, pn, pt, pt, pt], g, 0, e, this.sol ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune', 'Permissive'])
    for (let k = 0; k < r.length; k++) r[k] = noms[r[k]]
    return r
  }

  /**
   * Le modèle à `erreur` mètres près ; `null` s'il n'y gagne presque rien. `base` : le numéro que prendra le premier
   * sommet ajouté ; une version peut puiser dans ceux des précédentes : on les range toutes à la suite.
   */
  reduire(erreur: number, base = this.n): Loin | null {
    const { o, f, s, u, chef, suivant, idx, sol } = this
    this.tranches ??= this.preparer()
    const r: number[] = []
    let neufs = new Uint8Array(4096 * PAS)
    let nb = base
    /** la place de `k` sommets de plus, à la suite */
    const loger = (k: number): number => {
      const p = (nb - base) * PAS
      if (p + k * PAS > neufs.length) {
        const g = new Uint8Array(neufs.length * 2)
        g.set(neufs)
        neufs = g
      }
      nb += k
      return p
    }
    /** ce sommet-là, vu de cette facette : un jumeau tourné comme elle, de même matière et de même teinte ; à défaut, on le crée */
    const convenir = (i: number, code: number, x: number, y: number, z: number, w: number): number => {
      const juste = (k: number) => (s[k * PAS + 12] * x + s[k * PAS + 13] * y + s[k * PAS + 14] * z) / 127
      const va = u[i * 8 + 7] === code && juste(i) >= DE_TRAVERS
      // `w` : le sommet dont ce triangle a la teinte ; -1 si elle passe d'un sommet à l'autre
      const teint = w < 0 || !this.tranchees(i, w)
      if (va && teint) return i
      let [mieux, a] = [-1, -1]
      for (let k = suivant[i]; k !== i; k = suivant[k]) if (u[k * 8 + 7] === code) {
        const j = juste(k)
        // la teinte d'abord ; faute de mieux, une facette peut foncer vers son pied
        const v = j < DE_TRAVERS ? -1 : j + (w < 0 || !this.tranchees(k, w) ? 2 : 0)
        if (v > a) [mieux, a] = [k, v]
      }
      if (va && a < 2) return i
      if (mieux >= 0) return mieux
      const [nx, ny, nz] = [Math.round(x * 127), Math.round(y * 127), Math.round(z * 127)]
      const teinte = u[(w < 0 ? i : w) * 8 + 4]
      const l = this.ajoutes.get(chef[i])
      if (l) for (let k = 0; k < l.length; k += 4) if (l[k + 1] === code && l[k + 2] === teinte && ((l[k + 3] & 255) - 128) * nx + (((l[k + 3] >> 8) & 255) - 128) * ny + (((l[k + 3] >> 16) & 255) - 128) * nz > 15000) return l[k]
      const p = loger(1)
      const v = nb - 1
      neufs.set(o.subarray(i * PAS, (i + 1) * PAS), p)
      neufs[p + 12] = nx
      neufs[p + 13] = ny
      neufs[p + 14] = nz
      new Uint32Array(neufs.buffer, p, 8)[7] = code
      new Uint32Array(neufs.buffer, p, 8)[4] = teinte
      const n = [v, code, teinte, (nx + 128) | ((ny + 128) << 8) | ((nz + 128) << 16)]
      if (l) l.push(...n)
      else this.ajoutes.set(chef[i], n)
      return v
    }
    let [esquisse, ombre] = [0, 0]
    const feuillage = sol ? undefined : ECLAIRCIE.find(([c]) => erreur >= c)
    const garde = this.garde.slice()
    for (const { de, z, entiers, lots } of this.tranches) {
      const l = feuillage ? panneaux(o, idx, de, z) : []
      const trop = l.length > PEU ? new Set(l.map((t) => idx[t])) : null
      // un panneau tient en deux triangles qui partent du même sommet
      for (let t = 0; t < entiers.length; t += 3) if (!trop?.has(entiers[t])) r.push(entiers[t], entiers[t + 1], entiers[t + 2])
      const pris = sol ? lots.map((q) => [erreur, q.idx, false] as const) : lots.flatMap((q) => this.assortir(q, this.encorbeller(q, garde, erreur), erreur).map(([e, x]) => [e, x, q.double] as const))
      for (const [e, lot, double] of pris) {
        if (!lot.length) continue
        const g = this.ronger(lot, garde, e)
        if (sol) {
          for (const i of g) r.push(i)
          continue
        }
        for (let t = 0; t < g.length; t += 3) {
          const [i, j, k] = [g[t], g[t + 1], g[t + 2]]
          const ax = f[j * 8] - f[i * 8], ay = f[j * 8 + 1] - f[i * 8 + 1], az = f[j * 8 + 2] - f[i * 8 + 2]
          const bx = f[k * 8] - f[i * 8], by = f[k * 8 + 1] - f[i * 8 + 1], bz = f[k * 8 + 2] - f[i * 8 + 2]
          let [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
          const h = Math.hypot(x, y, z)
          if (h < 1e-9) continue
          // les nôtres ne sont pas toutes enroulées du même côté : c'est la normale de ses sommets qui dit l'endroit
          const m = [i, j, k].reduce((q, w) => q + s[w * PAS + 12] * x + s[w * PAS + 13] * y + s[w * PAS + 14] * z, 0) < 0 ? -h : h
          x /= m
          y /= m
          z /= m
          const [ci, cj, ck] = [u[i * 8 + 7], u[j * 8 + 7], u[k * 8 + 7]]
          const code = cj === ck ? cj : ci
          const [ti, tj, tk] = [u[i * 8 + 4], u[j * 8 + 4], u[k * 8 + 4]]
          const w = ti === tj || ti === tk ? i : tj === tk ? j : -1
          if (double) r.push(convenir(i, code, -x, -y, -z, w), convenir(k, code, -x, -y, -z, w), convenir(j, code, -x, -y, -z, w))
          r.push(convenir(i, code, x, y, z, w), convenir(j, code, x, y, z, w), convenir(k, code, x, y, z, w))
        }
      }
      if (trop && feuillage) {
        const e = clairsemer(o, idx, l, feuillage[1], feuillage[2], nb)
        for (const q of e.sommets) {
          const p = loger(4)
          neufs.set(q, p)
        }
        for (const i of e.idx) r.push(i)
      }
      if (z === this.esq) esquisse = r.length
      if (z === this.porte) ombre = r.length
    }
    if (r.length >= this.fin * VAIN) {
      this.ajoutes.clear()
      return null
    }
    return { idx: Uint32Array.from(r), esquisse, ombre, sommets: neufs.slice(0, (nb - base) * PAS) }
  }
}

/** le même en un appel : pour les essais */
export const simplifier = (o: Uint8Array, n: number, idx: ArrayLike<number>, erreur: number, porte = idx.length, fin = idx.length, base = n, esq = 0): Loin | null => new Reducteur(o, n, idx, porte, fin, esq).reduire(erreur, base)

/**
 * Une toile, un tympan : deux faces dos à dos sur les mêmes points. Pour le calcul, c'est un volume vide, qu'il
 * supprimerait. On n'en réduit que l'endroit ; l'envers suit.
 */
function dedoubler(chef: Int32Array, idx: number[]): [simples: number[], doubles: number[]] {
  const vus = new Map<number, number>()
  const paire = new Uint8Array(idx.length / 3)
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [chef[idx[t]], chef[idx[t + 1]], chef[idx[t + 2]]]
    const [p, q] = [Math.min(a, b, c), Math.max(a, b, c)]
    const cle = (p * 2e5 + (a + b + c - p - q)) * 2e5 + q
    const d = vus.get(cle)
    if (d === undefined) vus.set(cle, t)
    else if (!paire[d / 3]) {
      paire[d / 3] = 1
      paire[t / 3] = 2
    }
  }
  const [simples, doubles]: [number[], number[]] = [[], []]
  for (let t = 0; t < idx.length; t += 3) if (paire[t / 3] < 2) (paire[t / 3] ? doubles : simples).push(idx[t], idx[t + 1], idx[t + 2])
  return [simples, doubles]
}

/** l'axe le plus mince d'une pièce, puis ses trois dimensions, de la plus petite à la plus grande */
function carrure(f: Float32Array, idx: Uint32Array, t: Int32Array): { axe: number[]; mince: number; long: number; coin: number } {
  let x = 0, y = 0, z = 0
  const n = t.length * 3
  for (let q = 0; q < n; q++) {
    const i = idx[t[(q / 3) | 0] * 3 + (q % 3)] * 8
    x += f[i]
    y += f[i + 1]
    z += f[i + 2]
  }
  x /= n
  y /= n
  z /= n
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0
  for (let q = 0; q < n; q++) {
    const i = idx[t[(q / 3) | 0] * 3 + (q % 3)] * 8
    const a = f[i] - x, b = f[i + 1] - y, c = f[i + 2] - z
    xx += a * a
    xy += a * b
    xz += a * c
    yy += b * b
    yz += b * c
    zz += c * c
  }
  // les axes propres du nuage de sommets, par rotations de Jacobi : `a` la matrice, `v` les axes, en colonnes
  const a = [xx, xy, xz, xy, yy, yz, xz, yz, zz]
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  for (let tour = 0; tour < 12; tour++) {
    const [p, q] = tour % 3 === 0 ? [0, 1] : tour % 3 === 1 ? [0, 2] : [1, 2]
    const pq = a[p * 3 + q]
    if (Math.abs(pq) < 1e-12) continue
    const th = (a[q * 4] - a[p * 4]) / (2 * pq)
    const g = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1))
    const c = 1 / Math.sqrt(g * g + 1)
    const s = g * c
    for (let k = 0; k < 3; k++) {
      const [m, w] = [a[k * 3 + p], a[k * 3 + q]]
      a[k * 3 + p] = c * m - s * w
      a[k * 3 + q] = s * m + c * w
    }
    for (let k = 0; k < 3; k++) {
      const [m, w] = [a[p * 3 + k], a[q * 3 + k]]
      a[p * 3 + k] = c * m - s * w
      a[q * 3 + k] = s * m + c * w
      const [e, h] = [v[k * 3 + p], v[k * 3 + q]]
      v[k * 3 + p] = c * e - s * h
      v[k * 3 + q] = s * e + c * h
    }
  }
  let [mince, long, axe] = [1e9, 0, 0]
  for (let k = 0; k < 3; k++) {
    let bas = 1e9, haut = -1e9
    for (let q = 0; q < n; q++) {
      const i = idx[t[(q / 3) | 0] * 3 + (q % 3)] * 8
      const h = f[i] * v[k] + f[i + 1] * v[3 + k] + f[i + 2] * v[6 + k]
      if (h < bas) bas = h
      if (h > haut) haut = h
    }
    if (haut - bas < mince) [mince, axe] = [haut - bas, k]
    long = Math.max(long, haut - bas)
  }
  return { axe: [v[axe], v[3 + axe], v[6 + axe]], mince, long, coin: (Math.floor(x / COIN) + 500) * 1000 + Math.floor(z / COIN) + 500 }
}

/** les sommets posés au même point : le premier d'entre eux, et une ronde qui les parcourt */
function jumeaux(u: Uint32Array, n: number): { chef: Int32Array; suivant: Int32Array } {
  let taille = 1024
  while (taille < n * 2) taille *= 2
  const table = new Int32Array(taille).fill(-1)
  const chef = new Int32Array(n)
  const suivant = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const a = u[i * 8], b = u[i * 8 + 1], c = u[i * 8 + 2]
    let h = (Math.imul(a ^ (a >>> 15), 73856093) ^ Math.imul(b ^ (b >>> 14), 19349663) ^ Math.imul(c ^ (c >>> 13), 83492791)) >>> 0
    h = (h ^ (h >>> 13)) & (taille - 1)
    for (;;) {
      const k = table[h]
      if (k < 0) {
        table[h] = chef[i] = suivant[i] = i
        break
      }
      if (u[k * 8] === a && u[k * 8 + 1] === b && u[k * 8 + 2] === c) {
        chef[i] = k
        suivant[i] = suivant[k]
        suivant[k] = i
        break
      }
      h = (h + 1) & (taille - 1)
    }
  }
  return { chef, suivant }
}
