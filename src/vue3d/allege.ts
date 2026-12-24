import { MAT, PAS } from './codes'
import type { Maillage } from './maillage'

/*
 * ═══════════════════════════ LE MODÈLE DE LOIN ═══════════════════════════
 *
 * Vu du ciel sur un téléphone, un pixel couvre vingt centimètres : une planche,
 * une pierre, un pli de tunique y sont plus petits que lui. La carte graphique les
 * dessinait pourtant tous, plusieurs fois par image avec les ombres ; et comme elle
 * peint toujours quatre pixels d'un coup, chaque miette relançait tout le pinceau.
 *
 * On range les sommets dans des cases ; ceux d'une même case, tournés du même côté
 * et de même matière, n'en font plus qu'un. Une facette qui perd un côté disparaît.
 * Les grandes faces, elles, gardent leurs sommets : leur matière ne glisse pas.
 *
 * Le feuillage se traite autrement : ses panneaux découpent leur feuille dans un
 * dessin. On en garde un sur quelques-uns, élargi, du ton moyen de ceux qu'il remplace.
 *
 * Cette version ne sert que là où une case est plus petite que deux pixels (voir
 * `Moteur.leger`), donc jamais de près.
 */

export interface Loin {
  /** la liste de triangles, qui puise dans les sommets du modèle puis, à partir de `base`, dans `sommets` */
  idx: Uint32Array
  /** combien, au début de cette liste, viennent de l'esquisse, qui ne se montre que de loin */
  esquisse: number
  /** combien, esquisse comprise, viennent de ce qui porte ombre */
  ombre: number
  /** les panneaux élargis, à ranger à la suite des sommets du modèle */
  sommets: Uint8Array
}

/** le côté d'une case, pour une erreur permise (voir simplifie.ts) : un sommet y glisse d'une demi-diagonale au plus */
export const CASE_PAR_ERREUR = 2.4
/** une facette dont un côté dépasse tant de cases garde ses propres sommets */
const GRANDE = 5
/** et, si elle est plus étroite que cette part d'une case, elle disparaît */
const TRANCHE = 0.4
/** le zéro est plein de monde (la couture du terrain, l'axe d'un temple) : une frontière de case n'y passe pas, un arrondi y ouvrirait une fente */
const BIAIS = 0.37
/** ce qui se découpe dans un dessin : on n'y déplace rien */
const ENTIERES = new Set<number>([MAT.FEUILLE, MAT.PETALE, MAT.HERBE, MAT.FEU])
/** combien de facettes d'un trait : une demi-milliseconde sur un ordinateur, une ou deux sur un téléphone */
const SOUFFLE = 1500
/** le feuillage : à partir de cette maille, un panneau pour tant d'autres, élargi d'autant */
const ECLAIRCIE: readonly [maille: number, un: number, large: number][] = [[0.2, 6, 2.05], [0, 3, 1.5]]
/** en dessous, le feuillage est déjà clair : un arbre des coteaux n'a que soixante panneaux */
export const PEU = 90
/** l'écorce (voir orienterBois), et la part d'une case sous laquelle une branche se perd dans son feuillage */
const ECORCE = 3
const BRINDILLE = 0.6

/** les bottes de chaume se couchent en rangs de dix centimètres : dans des cases plus larges, le toit se froisse et se tache */
const BOTTE = 0.11

/** la face d'un cube vers laquelle pointe une normale : 0 à 5 */
function face(x: number, y: number, z: number): number {
  const [a, b, c] = [Math.abs(x), Math.abs(y), Math.abs(z)]
  return b >= a && b >= c ? (y < 0 ? 0 : 1) : a >= c ? (x < 0 ? 2 : 3) : z < 0 ? 4 : 5
}

/**
 * Les sommets du bord d'une nappe : ceux dont une arête ne sert qu'à une facette. Autour des autres, chaque voisin
 * est quitté une fois et rejoint une fois ; en notant ces passages en plus et en moins, il ne reste rien.
 */
export function bords(n: number, idx: ArrayLike<number>, fin = idx.length): Int32Array {
  const s = new Int32Array(n)
  for (let t = 0; t < fin; t += 3)
    for (let k = 0; k < 3; k++) {
      const [i, j] = [idx[t + k], idx[t + ((k + 1) % 3)]]
      s[i] = (s[i] + Math.imul(j + 1, 0x9e3779b1)) | 0
      s[j] = (s[j] - Math.imul(i + 1, 0x9e3779b1)) | 0
    }
  return s
}

/** où commencent, dans la liste, les panneaux de feuillage : deux triangles sur quatre sommets de suite */
export function panneaux(o: Uint8Array, idx: ArrayLike<number>, de: number, fin: number): number[] {
  const l: number[] = []
  for (let t = de; t + 5 < fin; t += 3) {
    const i = idx[t]
    if (o[i * PAS + 28] !== MAT.FEUILLE || idx[t + 1] !== i + 1 || idx[t + 2] !== i + 2 || idx[t + 3] !== i || idx[t + 4] !== i + 2 || idx[t + 5] !== i + 3) continue
    l.push(t)
    t += 3
  }
  return l
}

/** de `un` panneaux qui se suivent sur leur branche, celui du milieu reste, élargi, au ton moyen des siens ; `base` : le numéro du premier sommet créé */
export function clairsemer(o: Uint8Array, idx: ArrayLike<number>, l: number[], un: number, large: number, base: number): { sommets: Uint8Array[]; idx: number[] } {
  const sommets: Uint8Array[] = []
  const r: number[] = []
  for (let k = 0; k < l.length; k += un) {
    const lot = l.slice(k, k + un)
    const i = idx[lot[lot.length >> 1]]
    const q = o.slice(i * PAS, (i + 4) * PAS)
    const v = new Float32Array(q.buffer)
    const e = Math.sqrt(1 + ((large * large - 1) * (lot.length - 1)) / (un - 1))
    for (let c = 0; c < 3; c++) {
      const mil = (v[c] + v[8 + c] + v[16 + c] + v[24 + c]) / 4
      const ton = Math.round(lot.reduce((s, t) => s + o[idx[t] * PAS + 16 + c], 0) / lot.length)
      for (let j = 0; j < 4; j++) {
        v[j * 8 + c] = mil + (v[j * 8 + c] - mil) * e
        q[j * PAS + 16 + c] = ton
      }
    }
    const b = base + sommets.length * 4
    sommets.push(q)
    r.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  return { sommets, idx: r }
}

/**
 * Le modèle de loin des `fin` premiers numéros de `idx`, ou `null` s'il n'y gagne presque
 * rien. Seuls les `porte` premiers portent ombre. `base` : le numéro que prendra le premier
 * sommet ajouté. Le sol, lui, n'a ni planche ni pli : tout s'y range dans les cases, sans quoi
 * une fente s'ouvrirait entre deux carrés, et ses cases sont plus basses
 * que larges : un talus y garde son pied et sa crête. Son bord ne bouge pas : une autre nappe y est cousue, qui
 * se simplifie de son côté.
 */
export function alleger(...a: Parameters<typeof allegerPeuAPeu>): Loin | null {
  const g = allegerPeuAPeu(...a)
  for (;;) {
    const q = g.next()
    if (q.done) return q.value
  }
}

/** la même, qui rend la main tous les quelques milliers de facettes : les plus gros modèles prendraient cent millisecondes d'un trait */
export function* allegerPeuAPeu(m: Pick<Maillage, 'n' | 'tampon'>, idx: ArrayLike<number>, cote: number, porte = idx.length, fin = idx.length, base = m.n, esq = 0): Generator<void, Loin | null> {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
  const s = new Int8Array(o.buffer, o.byteOffset, m.n * PAS)
  const sol = fin > 0 && o[idx[0] * PAS + 28] === MAT.SOL
  // une table à adresses ouvertes : quatre fois plus rapide qu'une Map sur cent mille sommets
  let taille = 1024
  while (taille < m.n * 2) taille *= 2
  const table = new Int32Array(taille).fill(-1)
  const cle = new Int32Array(m.n * 4)
  const chef = new Int32Array(m.n).fill(-1)
  const u = 1 / cote
  const uy = sol ? 3 * u : u
  const bord = sol ? bords(m.n, idx, fin) : null
  // l'ombre, elle, n'a que faire des rangs
  const serre = cote > BOTTE && cote < 0.5 ? BOTTE / cote : 1
  /** le sommet qui parle pour toute sa case */
  const mene = (i: number): number => {
    if (chef[i] >= 0) return chef[i]
    const q = i * PAS
    if (bord?.[i] || ENTIERES.has(o[q + 28])) return (chef[i] = i)
    const w = o[q + 28] === MAT.CHAUME ? serre : 1
    const [a, b, c] = [Math.floor((f[i * 8] * u) / w + BIAIS), Math.floor((f[i * 8 + 1] * uy) / w + BIAIS), Math.floor((f[i * 8 + 2] * u) / w + BIAIS)]
    // matière, os, fil et marque se lisent d'un bloc sur la facette : on ne les mélange pas
    const d = o[q + 28] | (o[q + 29] << 5) | (o[q + 30] << 11) | (face(s[q + 12], s[q + 13], s[q + 14]) << 19) | (o[q + 31] << 22)
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(d, 2654435)) & (taille - 1)
    for (;;) {
      const k = table[h]
      if (k < 0) {
        table[h] = i
        cle[i * 4] = a
        cle[i * 4 + 1] = b
        cle[i * 4 + 2] = c
        cle[i * 4 + 3] = d
        return (chef[i] = i)
      }
      if (cle[k * 4] === a && cle[k * 4 + 1] === b && cle[k * 4 + 2] === c && cle[k * 4 + 3] === d) return (chef[i] = k)
      h = (h + 1) & (taille - 1)
    }
  }
  const long = (i: number, j: number) => Math.max(Math.abs(f[i * 8] - f[j * 8]), Math.abs(f[i * 8 + 1] - f[j * 8 + 1]), Math.abs(f[i * 8 + 2] - f[j * 8 + 2]))
  /** la plus petite hauteur d'une facette */
  const largeur = (i: number, j: number, k: number): number => {
    const [ux, uy, uz] = [f[j * 8] - f[i * 8], f[j * 8 + 1] - f[i * 8 + 1], f[j * 8 + 2] - f[i * 8 + 2]]
    const [vx, vy, vz] = [f[k * 8] - f[i * 8], f[k * 8 + 1] - f[i * 8 + 1], f[k * 8 + 2] - f[i * 8 + 2]]
    const aire = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    return aire / Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz), 1e-6)
  }
  const r = new Uint32Array(fin)
  const vus = new Set<number>()
  const g = GRANDE * cote
  let n = 0
  let arbre = false
  const tasser = function* (de: number, a: number, feuilles: Set<number>): Generator<void, void> {
    for (let t = de; t < a; t += 3) {
      if ((t - de) % (3 * SOUFFLE) === 3 * SOUFFLE - 3) yield
      if (feuilles.has(t)) {
        t += 3
        continue
      }
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
      if (arbre && (o[a * PAS + 30] & 127) === ECORCE && largeur(a, b, c) < cote * BRINDILLE) continue
      const [x, y, z] = [mene(a), mene(b), mene(c)]
      const w = o[a * PAS + 28] === MAT.CHAUME ? serre : 1
      const l = sol ? 0 : Math.max(long(a, b), long(b, c), long(c, a))
      const nulle = x === y || y === z || z === x
      if (nulle || l >= g * w) {
        // une planche longue ne tient que deux cases : ses faces restent, ses tranches, plus fines qu'un pixel, s'en vont
        if (nulle && (l < g * w || largeur(a, b, c) < cote * w * TRANCHE)) continue
        r[n++] = a
        r[n++] = b
        r[n++] = c
        continue
      }
      // deux feuillets rabattus l'un sur l'autre n'en font plus qu'un
      const [p, q] = [Math.min(x, y, z), Math.max(x, y, z)]
      const e = (p * 131071 + (x + y + z - p - q)) * 131071 + q
      if (vus.has(e)) continue
      vus.add(e)
      r[n++] = x
      r[n++] = y
      r[n++] = z
    }
  }
  const [, un, large] = ECLAIRCIE.find(([c]) => cote >= c)!
  const neufs: Uint8Array[] = []
  let [esquisse, ombre] = [0, 0]
  for (const [de, a] of [[0, esq], [esq, porte], [porte, fin]]) {
    const l = sol ? [] : panneaux(o, idx, de, a)
    const trop = l.length > PEU
    // l'arbre d'une cour garde ses branches : à côté de lui, la même écorce est un rondin de la charpente
    arbre = trop && l.length * 4 > m.n * 0.3
    yield* tasser(de, a, new Set(trop ? l : []))
    if (trop) {
      const e = clairsemer(o, idx, l, un, large, base + neufs.length * 4)
      neufs.push(...e.sommets)
      for (const i of e.idx) r[n++] = i
    }
    if (a === esq) esquisse = n
    if (a === porte) ombre = n
  }
  if (n >= fin * 0.8) return null
  const sommets = new Uint8Array(neufs.length * 4 * PAS)
  neufs.forEach((q, i) => sommets.set(q, i * 4 * PAS))
  return { idx: r.slice(0, n), esquisse, ombre, sommets }
}
