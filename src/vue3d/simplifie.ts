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
/** ce qu'on ne prend pas la peine de garder : une version qui n'épargne presque rien */
const VAIN = 0.85

export const pret = (): Promise<void> => MeshoptSimplifier.ready
export const possible = (): boolean => MeshoptSimplifier.supported

/** le modèle des `fin` premiers numéros de `idx`, à `erreur` mètres près ; `null` s'il n'y gagne presque rien. `base` : le numéro que prendra le premier sommet ajouté */
export function simplifier(o: Uint8Array, n: number, idx: ArrayLike<number>, erreur: number, porte = idx.length, fin = idx.length, base = n): Loin | null {
  const f = new Float32Array(o.buffer, o.byteOffset, (n * PAS) / 4)
  const s = new Int8Array(o.buffer, o.byteOffset, n * PAS)
  const u = new Uint32Array(o.buffer, o.byteOffset, (n * PAS) / 4)
  const sol = fin > 0 && o[idx[0] * PAS + 28] === MAT.SOL
  /** les sommets d'un même point se suivent en rond */
  const { chef, suivant } = jumeaux(u, n)
  const garde = new Uint8Array(n)
  // là où deux matières se touchent, on ne franchit pas la couture : on peut seulement glisser le long
  for (let i = 0; i < n; i++) if (u[i * 8 + 7] !== u[chef[i] * 8 + 7]) for (let k = i, d = 0; d === 0 || k !== i; k = suivant[k], d = 1) garde[k] = 2
  let [bas, haut] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    bas[k] = Math.min(bas[k], f[i * 8 + k])
    haut[k] = Math.max(haut[k], f[i * 8 + k])
  }
  // il ramène le modèle à un mètre de côté avant de compter : nos poids suivent
  const etendue = Math.max(haut[0] - bas[0], haut[1] - bas[1], haut[2] - bas[2], 1e-6)
  const traits = new Float32Array(n * 6)
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    traits[i * 6 + k] = s[i * PAS + 12 + k] / 127
    traits[i * 6 + 3 + k] = o[i * PAS + 16 + k] / 255
  }
  const [pn, pt] = [(POIDS.normale * erreur) / etendue, (POIDS.teinte * erreur) / etendue]
  const poids = [pn, pn, pn, pt, pt, pt]

  const r: number[] = []
  const neufs: Uint8Array[] = []
  let nb = base
  const ajoutes = new Map<string, number>()
  /** ce sommet-là, vu de cette facette : un jumeau tourné comme elle et de la même matière ; à défaut, on le crée */
  const convenir = (i: number, code: number, x: number, y: number, z: number): number => {
    const juste = (k: number) => (s[k * PAS + 12] * x + s[k * PAS + 13] * y + s[k * PAS + 14] * z) / 127
    if (u[i * 8 + 7] === code && juste(i) >= DE_TRAVERS) return i
    let [mieux, a] = [-1, DE_TRAVERS]
    for (let k = suivant[i]; k !== i; k = suivant[k]) if (u[k * 8 + 7] === code && juste(k) > a) [mieux, a] = [k, juste(k)]
    if (mieux >= 0) return mieux
    const nx = Math.round(x * 127), ny = Math.round(y * 127), nz = Math.round(z * 127)
    const cle = `${chef[i]}/${code}/${nx >> 4}/${ny >> 4}/${nz >> 4}`
    const deja = ajoutes.get(cle)
    if (deja !== undefined) return deja
    const q = o.slice(i * PAS, (i + 1) * PAS)
    const v = new Int8Array(q.buffer)
    v[12] = nx
    v[13] = ny
    v[14] = nz
    new Uint32Array(q.buffer)[7] = code
    neufs.push(q)
    ajoutes.set(cle, nb)
    return nb++
  }
  let ombre = 0
  const feuillage = sol ? undefined : ECLAIRCIE.find(([c]) => erreur >= c)
  for (const [de, a] of [[0, porte], [porte, fin]]) {
    const l = feuillage ? panneaux(o, idx, de, a) : []
    const trop = l.length > PEU ? new Set(l) : null
    const plein: number[] = []
    for (let t = de; t + 2 < a; t += 3) {
      if (trop?.has(t)) t += 3
      else (ENTIERES.has(o[idx[t] * PAS + 28]) ? r : plein).push(idx[t], idx[t + 1], idx[t + 2])
    }
    if (plein.length) {
      const [g] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(plein), f, 8, traits, 6, poids, garde, 0, erreur, sol ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune', 'Permissive', 'Sparse'])
      for (let t = 0; t < g.length; t += 3) {
        let [i, j, k] = [g[t], g[t + 1], g[t + 2]]
        if (!sol) {
          const [ax, ay, az] = [f[j * 8] - f[i * 8], f[j * 8 + 1] - f[i * 8 + 1], f[j * 8 + 2] - f[i * 8 + 2]]
          const [bx, by, bz] = [f[k * 8] - f[i * 8], f[k * 8 + 1] - f[i * 8 + 1], f[k * 8 + 2] - f[i * 8 + 2]]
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
          i = convenir(i, code, x, y, z)
          j = convenir(j, code, x, y, z)
          k = convenir(k, code, x, y, z)
        }
        r.push(i, j, k)
      }
    }
    if (trop && feuillage) {
      const e = clairsemer(o, idx, l, feuillage[1], feuillage[2], nb)
      for (const q of e.sommets) neufs.push(q)
      for (const i of e.idx) r.push(i)
      nb += e.sommets.length * 4
    }
    if (!de) ombre = r.length
  }
  if (r.length >= fin * VAIN) return null
  const sommets = new Uint8Array((nb - base) * PAS)
  let p = 0
  for (const q of neufs) {
    sommets.set(q, p)
    p += q.length
  }
  return { idx: Uint32Array.from(r), ombre, sommets }
}

/** les sommets posés au même point : le premier d'entre eux, et une ronde qui les parcourt */
function jumeaux(u: Uint32Array, n: number): { chef: Int32Array; suivant: Int32Array } {
  let taille = 1024
  while (taille < n * 2) taille *= 2
  const table = new Int32Array(taille).fill(-1)
  const chef = new Int32Array(n)
  const suivant = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [u[i * 8], u[i * 8 + 1], u[i * 8 + 2]]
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
