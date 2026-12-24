import { MAT, PAS } from './maillage'

/*
 * ═══════════════════════════ UN MODÈLE EN MORCEAUX ═══════════════════════════
 *
 * Toutes les maisons du village tiennent dans un seul modèle. Le chef debout au
 * milieu, la carte les recevait donc toutes, et toutes dans leur dernier détail :
 * celle d'en face, celle du bout de la rue, celles derrière la caméra.
 *
 * On retrouve ici chaque maison : ce qui se touche au sol ne fait qu'un morceau.
 * Chacun a sa boîte, donc sa distance et son modèle de loin ; hors du cadre, il ne
 * coûte plus rien.
 *
 * On sépare aussi le PLEIN du DÉCOUPÉ (feuilles, flammes, poils). Un programme qui
 * peut trouer un pixel interdit à la carte d'écarter d'avance ce qui est caché :
 * les puces de téléphone peignaient alors trois ou quatre fois chaque pixel d'une
 * rue. Le plein se peint avec un programme qui ne troue jamais.
 */

export type Boite = [number, number, number, number, number, number]
/** pour K morceaux, K + 1 bornes dans la liste de triangles */
type Couche = Uint32Array
/** le plein, puis le découpé ; pour chacun, ses couches l'une après l'autre */
export type Rangs = [plein: Couche[], decoupe: Couche[]]
export interface Decoupe {
  idx: Uint32Array
  boites: Boite[]
  /** quatre couches : ce qui ne sert que de loin, le corps, les parures sans ombre, ce qui ne sert que de près */
  base: Rangs
  /** seul le corps porte ombre */
  pare: boolean
  /** dans quel morceau tombe ce point */
  ou: (x: number, z: number) => number
  /** ce que `ou` consulte quand on a retrouvé des maisons : un autre fil peut l'envoyer, et `lieu` en refait la réponse */
  grille?: Grille
  /** rangé dans l'ordre où cela se plante : voir `pieu` */
  pieux?: boolean
}
export interface Grille {
  rang: Int32Array
  nx: number
  nz: number
  cote: number
  x: number
  z: number
}

/**
 * Ce que le programme des pleins ne sait pas peindre. Le pavé non plus, bien qu'il soit plein : il a le sien
 * (FS_PAVE), que prennent les modèles qui ne sont que pavés ; la vasque du port, seule, le mêle à autre chose.
 */
const DECOUPE = new Set<number>([MAT.FEUILLE, MAT.FEU, MAT.TEINTE, MAT.HERBE, MAT.PETALE, MAT.PAVE])
/** le côté d'une case : plus près que cela, deux murs sont de la même maison */
const CASE = 0.6
/** en dessous, un morceau ne vaut pas qu'on le trie : il rejoint ceux de son quartier, de tant de mètres de côté */
const MENU = 1200
const QUARTIER = 14
/** le sol n'a pas de maisons : on le coupe en carrés */
const CARRE_SOL = 28

/** une palissade se plante pieu après pieu, en partant des deux côtés de la porte : en tant d'étapes */
export const PIEUX = 30
/** l'étape où se plante ce qui est là */
export const pieu = (x: number, z: number): number => Math.min(PIEUX - 1, Math.floor((Math.abs(Math.atan2(z, x)) / Math.PI) * PIEUX))
export type Mode = 'maisons' | 'carres' | 'pieux' | 'un'

/** en deçà, un modèle ne vaut pas qu'on le sépare en maisons */
const MORCELER = 9000
/** un modèle assez grand et assez lourd se coupe : `n` est la longueur de sa liste */
export const maniere = (b: Boite, n: number, genre: string): Mode =>
  Math.max(b[3] - b[0], b[5] - b[2]) <= 9 || n < MORCELER ? 'un' : genre === 'sol' ? 'carres' : genre === 'bati' ? 'maisons' : 'un'

/** trie `idx` : par genre, puis par couche, puis par morceau. `couche(t)` dit celle du t-ième triangle */
export function ranger(idx: ArrayLike<number>, n: number, k: number, couches: number, separer: boolean, mat: (i: number) => number, couche: (t: number) => number, morceau: (i: number) => number, base = 0): { idx: Uint32Array; rangs: Rangs } {
  const nt = Math.floor(n / 3)
  const cle = new Uint32Array(nt)
  const compte = new Uint32Array(2 * couches * k + 1)
  for (let t = 0; t < nt; t++) {
    const i = idx[t * 3]
    const c = ((separer && DECOUPE.has(mat(i)) ? couches : 0) + couche(t)) * k + (k > 1 ? morceau(i) : 0)
    cle[t] = c
    compte[c + 1]++
  }
  for (let c = 0; c < 2 * couches * k; c++) compte[c + 1] += compte[c]
  const rangs: Rangs = [[], []]
  for (let g = 0; g < 2; g++)
    for (let c = 0; c < couches; c++) {
      const l = new Uint32Array(k + 1)
      for (let m = 0; m <= k; m++) l[m] = base + compte[(g * couches + c) * k + m] * 3
      rangs[g].push(l)
    }
  const v = new Uint32Array(nt * 3)
  const place = compte.slice()
  for (let t = 0; t < nt; t++) {
    const p = place[cle[t]]++ * 3
    v[p] = idx[t * 3]
    v[p + 1] = idx[t * 3 + 1]
    v[p + 2] = idx[t * 3 + 2]
  }
  return { idx: v, rangs }
}

/** retrouve les morceaux d'un modèle et range ses triangles ; `mode` : une maison par morceau, des carrés de terrain, les étapes d'une palissade, ou rien à séparer */
export function decouper(o: Uint8Array, idx: ArrayLike<number>, n: number, boite: Boite, bornes: readonly [number, number, number, number?] | undefined, mode: Mode, separer: boolean): Decoupe {
  const f = new Float32Array(o.buffer, o.byteOffset, o.byteLength >> 2)
  const mat = (i: number) => o[i * PAS + 28]
  const [e, z, , pare] = bornes ?? [0, n, n, undefined]
  const corps = pare ?? z
  const couche = (t: number) => (t * 3 < e ? 0 : t * 3 < corps ? 1 : t * 3 < z ? 2 : 3)
  let ou: Decoupe['ou'] = () => 0
  let k = 1
  let grille: Grille | undefined
  if (mode === 'carres') {
    // l'horizon s'étend sur un kilomètre : de plus grands carrés, mais des carrés ; d'un seul tenant, ses montagnes se dessinaient jusque dans notre dos
    const [large, long] = [boite[3] - boite[0], boite[5] - boite[2]]
    const c = Math.max(CARRE_SOL, Math.max(large, long) / (large * long > 400 * CARRE_SOL ** 2 ? 10 : 1e9))
    const nx = Math.max(1, Math.ceil(large / c))
    const nz = Math.max(1, Math.ceil(long / c))
    k = nx * nz
    ou = (x, z) => Math.min(nx - 1, Math.max(0, Math.floor((x - boite[0]) / c))) + nx * Math.min(nz - 1, Math.max(0, Math.floor((z - boite[2]) / c)))
  } else if (mode === 'pieux') {
    k = PIEUX
    ou = pieu
  } else if (mode === 'maisons') {
    ;[k, grille] = quartiers(f, idx, n, boite)
    ou = lieu(grille)
  }
  const morceau = (i: number) => ou(f[i * 8], f[i * 8 + 2])
  const r = ranger(idx, n, k, 4, separer, mat, couche, morceau)
  const boites = Array.from({ length: k }, (): Boite => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])
  if (k === 1) boites[0] = boite
  else
    for (let t = 0; t + 2 < n; t += 3) {
      const b = boites[morceau(idx[t])]
      for (let s = 0; s < 3; s++)
        for (let c = 0; c < 3; c++) {
          const v = f[idx[t + s] * 8 + c]
          if (v < b[c]) b[c] = v
          if (v > b[c + 3]) b[c + 3] = v
        }
    }
  return { idx: r.idx, boites, base: r.rangs, pare: pare !== undefined, ou, grille, pieux: mode === 'pieux' }
}

/** ce qui se touche au sol ne fait qu'un : des cases qu'on réunit de proche en proche, triangle par triangle */
function quartiers(f: Float32Array, idx: ArrayLike<number>, n: number, b: Boite): [number, Grille | undefined] {
  const cote = Math.max(CASE, (b[3] - b[0]) / 400, (b[5] - b[2]) / 400)
  const nx = Math.ceil((b[3] - b[0]) / cote) + 1
  const nz = Math.ceil((b[5] - b[2]) / cote) + 1
  const pere = new Int32Array(nx * nz).fill(-1)
  const chef = (c: number): number => {
    while (pere[c] !== c) c = pere[c] = pere[pere[c]]
    return c
  }
  const cx = (x: number) => Math.min(nx - 1, Math.max(0, Math.floor((x - b[0]) / cote)))
  const cz = (z: number) => Math.min(nz - 1, Math.max(0, Math.floor((z - b[2]) / cote)))
  const prendre = (c: number) => (pere[c] < 0 ? (pere[c] = c) : chef(c))
  for (let t = 0; t + 2 < n; t += 3) {
    let [x0, x1, z0, z1] = [nx, 0, nz, 0]
    for (let s = 0; s < 3; s++) {
      const x = cx(f[idx[t + s] * 8])
      const z = cz(f[idx[t + s] * 8 + 2])
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    const p = prendre(x0 + nx * z0)
    if (x0 !== x1 || z0 !== z1) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) pere[prendre(x + nx * z)] = chef(p)
  }
  // combien de triangles dans chacun, et où il se tient
  const poids = new Map<number, [n: number, x: number, z: number]>()
  for (let t = 0; t + 2 < n; t += 3) {
    const i = idx[t] * 8
    const c = chef(cx(f[i]) + nx * cz(f[i + 2]))
    const q = poids.get(c)
    if (q) {
      q[0]++
      q[1] += f[i]
      q[2] += f[i + 2]
    } else poids.set(c, [1, f[i], f[i + 2]])
  }
  // les miettes d'un même coin vont ensemble ; et de proche en proche, pour que deux voisins se suivent dans la liste
  const nom = new Map<string, number[]>()
  for (const [c, [q, x, z]] of poids) {
    const cle = q >= MENU ? `m${c}` : `q${Math.floor(x / q / QUARTIER)}/${Math.floor(z / q / QUARTIER)}`
    nom.set(cle, [...(nom.get(cle) ?? []), c])
  }
  const l = [...nom.values()].map((cs) => ({ cs, a: Math.atan2(poids.get(cs[0])![2] / poids.get(cs[0])![0], poids.get(cs[0])![1] / poids.get(cs[0])![0]) })).sort((p, q) => p.a - q.a)
  if (l.length < 2) return [1, undefined]
  const rang = new Int32Array(nx * nz).fill(-1)
  const deChef = new Map(l.flatMap(({ cs }, i) => cs.map((c): [number, number] => [c, i])))
  for (let c = 0; c < rang.length; c++) if (pere[c] >= 0) rang[c] = deChef.get(chef(c)) ?? -1
  return [l.length, { rang, nx, nz, cote, x: b[0], z: b[2] }]
}
/** dans quelle maison de la grille tombe un point */
export function lieu(g: Grille | undefined): Decoupe['ou'] {
  if (!g) return () => 0
  const { rang, nx, nz, cote } = g
  return (x, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - g.x) / cote)))
    const j = Math.min(nz - 1, Math.max(0, Math.floor((z - g.z) / cote)))
    // un panneau de feuillage élargi peut déborder de la maison qu'il couvre : on prend la plus proche
    for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx += Math.abs(dz) === r ? 1 : 2 * r || 1) {
      const [u, v] = [i + dx, j + dz]
      if (u >= 0 && v >= 0 && u < nx && v < nz && rang[u + nx * v] >= 0) return rang[u + nx * v]
    }
    return 0
  }
}

/** le segment qui va de `a` à `b`, épaissi de `r`, touche-t-il la boîte ? Il vaut mieux se tromper en disant oui */
export function frole(b: Boite, a: readonly number[], c: readonly number[], r: number): boolean {
  let [t0, t1] = [0, 1]
  for (let k = 0; k < 3; k++) {
    const d = c[k] - a[k]
    const [m, M] = [b[k] - r, b[k + 3] + r]
    if (Math.abs(d) < 1e-9) {
      if (a[k] < m || a[k] > M) return false
      continue
    }
    const [u, v] = [(m - a[k]) / d, (M - a[k]) / d]
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  return t0 <= t1
}

/** des plages éparses, remises dans l'ordre et recollées : deux voisines ne font qu'un dessin. Rend [début, fin, début, fin…] */
export function recoller(l: number[]): number[] {
  if (l.length <= 2) return l[0] < l[1] ? l : []
  const p: [number, number][] = []
  for (let i = 0; i < l.length; i += 2) if (l[i] < l[i + 1]) p.push([l[i], l[i + 1]])
  p.sort((a, b) => a[0] - b[0])
  const s: number[] = []
  for (const [a, b] of p) {
    if (s.length && s[s.length - 1] === a) s[s.length - 1] = b
    else s.push(a, b)
  }
  return s
}
