import { MAT, PAS } from './codes'
import type { V3 } from './maths'
import type { Rangs } from './morceaux'

/*
 * ═══════════════════════════ CE QUE LIT L'OMBRE ═══════════════════════════
 *
 * Un sommet pèse 32 octets : sa place, sa normale, sa couleur, sa matière déroulée.
 * L'ombre n'en lit que la place, et de quoi remuer au vent. La carte chargeait donc
 * quatre fois trop de mémoire, et une boîte de bois y comptait vingt-quatre coins,
 * trois par arête vive, quand son ombre n'en a que huit.
 *
 * Chaque modèle a donc, pour son ombre seule, une seconde liste : huit octets par
 * sommet, et les coins qui se confondent n'en font plus qu'un. La place tient sur
 * 16 bits dans la boîte du modèle : au pire un millimètre et demi pour un quartier
 * entier, quand le point le plus fin d'une carte d'ombre en couvre trente.
 *
 * Rien ici ne choisit un modèle : on reprend tels quels ceux qu'on nous donne.
 */

/** au-delà de cette étendue, 16 bits ne suffisent plus : le modèle garde ses sommets d'origine */
export const ETENDUE_MAX = 260
/** ce que le vent remue ; le reste ne bouge pas, sa souplesse ne compte pas */
const SOUPLES = new Set<number>([MAT.FEUILLE, MAT.HERBE, MAT.PETALE, MAT.TISSU])

/** l'en-tête du shader qui lit ce flux ; il remplace les attributs de PLACER_FIXE, dont la suite ne change pas */
export const ENTREES_FINES = /* glsl */ `
layout(location=0) in uvec4 oPlace;   // place sur 16 bits, puis matière et souplesse
layout(location=3) in vec2 aUv;
uniform vec3 uCoin, uGrain;
vec3 aPos; vec4 aNor, aCol, aMat;
void deballer(){ aPos=uCoin+vec3(oPlace.xyz)*uGrain; aNor=vec4(0.,1.,0.,0.); aCol=vec4(0.,0.,0.,float(oPlace.w&255u)/255.); aMat=vec4(float(oPlace.w>>8u),0.,0.,0.); }`

export interface Flux {
  /** les pleins : 4 x 16 bits par sommet */
  pleins: Uint16Array
  /** ce qui se troue : les mêmes 8 octets, puis u et v en flottants */
  troues: Uint32Array
  idx: Uint16Array | Uint32Array
  /** où commencent les troués dans la liste ; ils comptent leurs sommets à part, depuis zéro */
  coupure: number
  /** place = coin + grain x (0..65535) */
  coin: V3
  grain: V3
  /** les mêmes rangs que le modèle d'origine, dans cette liste-ci */
  base: Rangs
  legers: Rangs[]
}
export interface Source {
  /** les sommets du modèle, puis ceux que ses versions de loin lui ajoutent : bout à bout, ils se comptent d'un trait */
  octets: readonly Uint8Array[]
  idx: ArrayLike<number>
  base: Rangs
  legers: readonly Rangs[]
  /** seules les premières couches portent ombre : l'esquisse et le corps, ou le corps seul pour une version de loin qui n'a que deux couches */
  pare: boolean
}

/** une table de hachage à clés de 32 bits : une Map y passait dix fois plus de temps */
class Table {
  private cases: Int32Array
  private masque: number
  constructor(max: number, private readonly mots: Uint32Array, private readonly large: number) {
    let n = 1024
    while (n < max * 1.6) n *= 2
    this.cases = new Int32Array(n).fill(-1)
    this.masque = n - 1
  }
  /** le rang du sommet écrit en `n`-ième place : lui-même s'il est nouveau, son jumeau sinon */
  ranger(n: number): number {
    const { mots, large, cases, masque } = this
    const a = n * large
    let h = 0
    for (let k = 0; k < large; k++) h = Math.imul(h ^ mots[a + k], 0x9e3779b1) ^ (h >>> 15)
    for (let c = (h ^ (h >>> 13)) & masque; ; c = (c + 1) & masque) {
      const q = cases[c]
      if (q < 0) return (cases[c] = n)
      let k = 0
      while (k < large && mots[q * large + k] === mots[a + k]) k++
      if (k === large) return q
    }
  }
}

/**
 * Tire d'un modèle ce que son ombre lit ; un peu à la fois, il y en a de lourds.
 * Null : rien à en tirer, l'ombre se dessine avec les sommets d'origine.
 */
export function* fondre({ octets, idx, base, legers, pare }: Source): Generator<void, Flux | null> {
  // les couches qui servent, et combien il en faut pour que les rangs gardent leur forme
  const niveaux = [base, ...legers].map((rangs) => ({ rangs, sert: pare ? (rangs[0].length > 2 ? 2 : 1) : rangs[0].length }))
  const K = base[0][0].length - 1
  const f = octets.map((o) => new Float32Array(o.buffer, o.byteOffset, o.byteLength >> 2))
  const w = octets.map((o) => new Uint32Array(o.buffer, o.byteOffset, o.byteLength >> 2))
  const debuts = [0]
  for (const o of octets) debuts.push(debuts[debuts.length - 1] + o.byteLength / PAS)
  const nv = debuts[octets.length]
  /** dans quel morceau de mémoire se trouve ce sommet */
  const ou = (i: number) => {
    let s = 0
    while (i >= debuts[s + 1]) s++
    return s
  }
  let max = 0
  const coin: V3 = [1e9, 1e9, 1e9]
  const bout: V3 = [-1e9, -1e9, -1e9]
  let peu = 0
  for (const { rangs, sert } of niveaux)
    for (let g = 0; g < 2; g++)
      for (let c = 0; c < sert; c++)
        for (let j = rangs[g][c][0]; j < rangs[g][c][K]; j++) {
          const i = idx[j]
          const s = ou(i)
          const a = (i - debuts[s]) * 8
          for (let k = 0; k < 3; k++) {
            const v = f[s][a + k]
            if (v < coin[k]) coin[k] = v
            if (v > bout[k]) bout[k] = v
          }
          max++
          if (++peu % 24000 === 0) yield
        }
  if (!max || Math.max(bout[0] - coin[0], bout[1] - coin[1], bout[2] - coin[2]) > ETENDUE_MAX) return null
  const grain = coin.map((v, k) => (bout[k] - v) / 65535) as V3
  const inv = grain.map((v) => (v > 0 ? 1 / v : 0))

  const liste = new Uint32Array(max)
  const rendus = niveaux.map(({ rangs }): Rangs => [rangs[0].map(() => new Uint32Array(K + 1)), rangs[1].map(() => new Uint32Array(K + 1))])
  const sommets: Uint32Array[] = []
  let n = 0
  let coupure = 0
  let gros = 0
  for (let g = 0; g < 2; g++) {
    coupure = g ? n : 0
    let combien = 0
    for (const { rangs, sert } of niveaux) for (let c = 0; c < sert; c++) combien += rangs[g][c][K] - rangs[g][c][0]
    combien = Math.min(combien, nv)
    const large = g ? 4 : 2
    const mots = new Uint32Array((combien + 1) * large)
    const table = new Table(combien, mots, large)
    const vers = new Int32Array(combien ? nv : 0).fill(-1)
    let nb = 0
    const neuf = (i: number): number => {
      const s = ou(i)
      const a = (i - debuts[s]) * 8
      const mat = w[s][a + 7] & 255
      const q = [0, 1, 2].map((k) => Math.min(65535, Math.max(0, Math.round((f[s][a + k] - coin[k]) * inv[k]))))
      const mou = w[s][a + 4] >>> 24
      const code = mat === MAT.FEUILLE || (SOUPLES.has(mat) && mou) ? (mat << 8) | mou : 0
      const m = nb * large
      mots[m] = q[0] | (q[1] << 16)
      mots[m + 1] = q[2] | (code << 16)
      if (g) {
        // seule la feuille se découpe : les autres n'ont que faire de u et v
        mots[m + 2] = mat === MAT.FEUILLE ? w[s][a + 5] : 0
        mots[m + 3] = mat === MAT.FEUILLE ? w[s][a + 6] : 0
      }
      const r = table.ranger(nb)
      if (r === nb) nb++
      return (vers[i] = r)
    }
    for (const [l, { rangs, sert }] of niveaux.entries())
      for (let c = 0; c < rangs[g].length; c++) {
        const r = rendus[l][g][c]
        for (let k = 0; k < K; k++) {
          r[k] = n
          if (c >= sert) continue
          for (let j = rangs[g][c][k]; j < rangs[g][c][k + 1]; j += 3) {
            if (++peu % 6000 === 0) yield
            const i = idx[j]
            // une flamme n'a pas d'ombre : son shader l'écartait point par point
            const s = ou(i)
            if (g && (w[s][(i - debuts[s]) * 8 + 7] & 255) === MAT.FEU) continue
            const x = vers[i] < 0 ? neuf(i) : vers[i]
            const y = vers[idx[j + 1]] < 0 ? neuf(idx[j + 1]) : vers[idx[j + 1]]
            const z = vers[idx[j + 2]] < 0 ? neuf(idx[j + 2]) : vers[idx[j + 2]]
            // un triangle qui s'est refermé ne couvre plus rien
            if (x === y || y === z || x === z) continue
            liste[n] = x
            liste[n + 1] = y
            liste[n + 2] = z
            n += 3
          }
        }
        r[K] = n
      }
    sommets.push(mots.slice(0, nb * large))
    gros = Math.max(gros, nb)
  }
  yield
  // 65535 est réservé : il coupe une bande de triangles
  const court = gros < 65535
  return {
    pleins: new Uint16Array(sommets[0].buffer),
    troues: sommets[1],
    idx: court ? Uint16Array.from(liste.subarray(0, n)) : liste.slice(0, n),
    coupure,
    coin,
    grain,
    base: rendus[0],
    legers: rendus.slice(1),
  }
}

/** coupe des plages [début, fin, début, fin…] à `coupure` : ce qui la précède, ce qui la suit */
export function partager(l: readonly number[], coupure: number): [number[], number[]] {
  const avant: number[] = []
  const apres: number[] = []
  for (let i = 0; i < l.length; i += 2) {
    if (l[i] < coupure) avant.push(l[i], Math.min(l[i + 1], coupure))
    if (l[i + 1] > coupure) apres.push(Math.max(l[i], coupure), l[i + 1])
  }
  return [avant, apres]
}
