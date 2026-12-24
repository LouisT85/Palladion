import { MAT, PAS } from './codes'

/*
 * ═══════════════════════════ CE QUI BOUCHE LA VUE ═══════════════════════════
 *
 * Derrière un mur, rien ne se voit : encore faut-il savoir où est le mur, sans
 * jamais se tromper en disant oui. Une boîte englobante mentirait ; un toit en
 * pente, un porche, une fenêtre la débordent ou la percent.
 *
 * On remplit donc chaque édifice de petits cubes. Ceux que traverse une surface
 * opaque arrêtent l'air ; l'air entre du dehors et gagne de proche en proche tout
 * ce qui lui est ouvert. Ce qu'il n'atteint pas est ENFERMÉ : aucun regard n'y va
 * sans traverser une paroi. On n'en garde que le cœur, à un cube de tout air
 * libre, et l'on note jusqu'où il monte d'un seul tenant depuis le sol. Voir
 * masque.ts, qui s'en sert.
 *
 * Une fente plus mince qu'un cube lui échappe. L'épreuve : des droites tirées au
 * hasard à travers tous les cœurs, contre les vrais triangles. Dans la ville il en
 * passe au plus une sur trente mille ; à la ferme du niveau 4, une sur vingt mille,
 * presque à plat, à quatre mètres de haut.
 */

/** le côté d'une case au sol, et la hauteur d'un cube */
export const CASE = 0.25
/** la carte couvre tant de mètres de part et d'autre du centre de la cité */
export const DEMI = 64
/** cases de la carte, dans un sens */
export const COTE = (DEMI * 2) / CASE

/** jusqu'où un édifice est plein, case par case : un rectangle de la carte, en quarts de mètre. Zéro, rien */
export interface Plein {
  i: number
  j: number
  w: number
  h: number
  haut: Uint8Array
  /** le plus haut de tous */
  cime: number
  /** pour un pan de rempart : ses voisins, et jusqu'où il est plein contre chacun d'eux, du dehors au dedans */
  voisins?: readonly [string, string]
  bouts?: readonly [Uint8Array, Uint8Array]
}

/** un pan de rempart est un mur creux, ouvert aux deux bouts : ce sont ses voisins qui le ferment. Entre quels angles va-t-il ? */
export interface Pan {
  a0: number
  a1: number
  voisins: readonly [string, string]
}
const PANS = 12
/** le mur tient entre ces deux rayons ; au dernier niveau, un couloir le perce, et il ne cache plus que par ses tours */
const DEDANS = 31.4
const DEHORS = 34.9
/** le pan que porte ce nom ; ses bornes sont celles de trancheDe (voir enceintes.ts) */
export function panDe(cle: string): Pan | undefined {
  const t = /^remparts(\d+)$/.exec(cle)
  if (!t) return undefined
  const n = +t[1]
  return { a0: ((n * 15 - 7) * Math.PI) / 90, a1: ((n * 15 + 8) * Math.PI) / 90, voisins: [`remparts${(n + PANS - 1) % PANS}`, `remparts${(n + 1) % PANS}`] }
}

/** ce qui se troue, ce que le vent agite : le regard y passe */
const PERCE = new Set<number>([MAT.FEUILLE, MAT.FEU, MAT.TEINTE, MAT.HERBE, MAT.PETALE, MAT.TISSU])
/** moins haut, ou moins large en mètres carrés, un volume ne cache rien qui vaille */
const BAS = 1.5
const MENU = 6

/** l'établi où l'on découpe un triangle au bord d'une case : trois nombres par sommet */
let [A, B] = [new Float64Array(30), new Float64Array(30)]
/** ce que garde le polygone de `m` sommets d'un côté d'un plan d'axe `a` */
function couper(m: number, a: number, v: number, s: number): number {
  let r = 0
  for (let p = 0; p < m; p++) {
    const u = p * 3
    const q = ((p + 1) % m) * 3
    const du = (A[u + a] - v) * s
    const dq = (A[q + a] - v) * s
    if (du >= 0) {
      for (let k = 0; k < 3; k++) B[r * 3 + k] = A[u + k]
      r++
    }
    if (du >= 0 !== dq >= 0) {
      const t = du / (du - dq)
      for (let k = 0; k < 3; k++) B[r * 3 + k] = A[u + k] + (A[q + k] - A[u + k]) * t
      r++
    }
  }
  ;[A, B] = [B, A]
  return r
}
/** passe par toutes les cases que touche un triangle, vu le long de l'axe `a` ; `f(u, v, bas, haut)` : la case, et entre quelles cotes il y est */
function parcourir(P: Float64Array, a: number, U: number, V: number, f: (u: number, v: number, bas: number, haut: number) => void): void {
  const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]
  const u0 = Math.max(0, Math.floor(Math.min(P[u], P[3 + u], P[6 + u])))
  const u1 = Math.min(U - 1, Math.floor(Math.max(P[u], P[3 + u], P[6 + u])))
  const v0 = Math.max(0, Math.floor(Math.min(P[v], P[3 + v], P[6 + v])))
  const v1 = Math.min(V - 1, Math.floor(Math.max(P[v], P[3 + v], P[6 + v])))
  const seul = u0 === u1 && v0 === v1
  for (let q = u0; q <= u1; q++)
    for (let r = v0; r <= v1; r++) {
      A.set(P)
      let m = 3
      if (!seul) {
        m = couper(m, u, q, 1)
        if (m) m = couper(m, u, q + 1, -1)
        if (m) m = couper(m, v, r, 1)
        if (m) m = couper(m, v, r + 1, -1)
      }
      if (!m) continue
      let bas = 1e9
      let haut = -1e9
      for (let p = 0; p < m; p++) {
        bas = Math.min(bas, A[p * 3 + a])
        haut = Math.max(haut, A[p * 3 + a])
      }
      f(q, r, bas, haut)
    }
}

/** le plus bas du terrain dans chaque case de la carte ; 1e9 là où il est percé */
export function creux(tampon: Uint8Array, idx: ArrayLike<number>): Float32Array {
  const f = new Float32Array(tampon.buffer, tampon.byteOffset, tampon.byteLength >> 2)
  const sol = new Float32Array(COTE * COTE).fill(1e9)
  const P = new Float64Array(9)
  const noter = (i: number, j: number, bas: number) => {
    if (bas < sol[j * COTE + i]) sol[j * COTE + i] = bas
  }
  for (let t = 0; t + 2 < idx.length; t += 3) {
    for (let s = 0; s < 3; s++) {
      const q = idx[t + s] * 8
      P[s * 3] = (f[q] + DEMI) / CASE
      P[s * 3 + 1] = f[q + 1]
      P[s * 3 + 2] = (f[q + 2] + DEMI) / CASE
    }
    parcourir(P, 1, COTE, COTE, noter)
  }
  return sol
}

/**
 * Les cœurs pleins d'un modèle. `de` et `fin` bornent les triangles que l'on dessine de près
 * comme de loin : ceux-là seuls ferment vraiment.
 */
export function sonder(tampon: Uint8Array, idx: ArrayLike<number>, de: number, fin: number, sol: Float32Array, pan?: Pan): Plein | null {
  const f = new Float32Array(tampon.buffer, tampon.byteOffset, tampon.byteLength >> 2)
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
  const opaque = (i: number) => !PERCE.has(tampon[i * PAS + 28]) && tampon[i * PAS + 30] !== 3 && tampon[i * PAS + 30] !== 4
  for (let t = de; t + 2 < fin; t += 3) {
    if (!opaque(idx[t])) continue
    for (let s = 0; s < 3; s++)
      for (let c = 0; c < 3; c++) {
        const v = f[idx[t + s] * 8 + c]
        if (v < b[c]) b[c] = v
        if (v > b[c + 3]) b[c + 3] = v
      }
  }
  // deux cases d'air tout autour, dans les limites de la carte
  const [i0, j0] = [b[0], b[2]].map((v) => Math.max(-COTE / 2, Math.floor(v / CASE) - 2))
  const [i1, j1] = [b[3], b[5]].map((v) => Math.min(COTE / 2 - 1, Math.floor(v / CASE) + 2))
  const [w, h] = [i1 - i0 + 1, j1 - j0 + 1]
  if (w < 5 || h < 5) return null
  // le sol de chaque colonne, en cubes ; sous lui, l'air ne passe pas
  let k0 = Math.floor(b[1] / CASE)
  const fond = new Float32Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = sol[(j + j0 + COTE / 2) * COTE + i + i0 + COTE / 2]
      fond[j * w + i] = y > 1e8 ? -1e9 : y
      if (y < 1e8) k0 = Math.min(k0, Math.floor(y / CASE))
    }
  k0 -= 1
  const n = Math.floor(b[4] / CASE) + 2 - k0 + 1
  const c = w * h
  const g = new Uint8Array(c * n)
  for (let q = 0; q < c; q++) for (let k = 0; k < n && (k + k0 + 1) * CASE <= fond[q] + 0.12; k++) g[k * c + q] = 1

  // ── les surfaces : tout cube que touche un triangle, au plus juste
  const P = new Float64Array(9)
  const [ox, oy, oz] = [i0, k0, j0]
  const pas = [1, c, w]
  const max = [w, n, h]
  for (let t = de; t + 2 < fin; t += 3) {
    if (!opaque(idx[t])) continue
    for (let s = 0; s < 3; s++) {
      const q = idx[t + s] * 8
      P[s * 3] = f[q] / CASE - ox
      P[s * 3 + 1] = f[q + 1] / CASE - oy
      P[s * 3 + 2] = f[q + 2] / CASE - oz
    }
    const nx = Math.abs((P[4] - P[1]) * (P[8] - P[2]) - (P[5] - P[2]) * (P[7] - P[1]))
    const ny = Math.abs((P[5] - P[2]) * (P[6] - P[0]) - (P[3] - P[0]) * (P[8] - P[2]))
    const nz = Math.abs((P[3] - P[0]) * (P[7] - P[1]) - (P[4] - P[1]) * (P[6] - P[0]))
    // on le regarde par sa face la plus large, et l'on suit les deux autres axes
    const a = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2
    const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]
    parcourir(P, a, max[u], max[v], (q, r, bas, haut) => {
      const base = q * pas[u] + r * pas[v]
      for (let k = Math.max(0, Math.floor(bas)); k <= Math.min(max[a] - 1, Math.floor(haut)); k++) g[base + k * pas[a]] = 1
    })
  }

  // un pan de rempart : ce qui dépasse de ses angles est au voisin
  const ailleurs = new Uint8Array(c)
  const rayon = new Float32Array(pan ? c : 0)
  if (pan) {
    const [mi, demi] = [(pan.a0 + pan.a1) / 2, (pan.a1 - pan.a0) / 2]
    for (let q = 0; q < c; q++) {
      const [x, z] = [((q % w) + i0 + 0.5) * CASE, (Math.floor(q / w) + j0 + 0.5) * CASE]
      const e = Math.atan2(z, x) - mi
      rayon[q] = Math.hypot(x, z)
      if (Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) > demi) ailleurs[q] = 1
    }
  }
  const pile = new Int32Array(c * n)
  /** laisse entrer l'air et rend ce qui reste plein ; pour un pan, ses voisins bouchent ses bouts à partir du rayon `r0` */
  const emplir = (g: Uint8Array, r0: number): Uint8Array => {
    if (pan) for (let q = 0; q < c; q++) if (ailleurs[q] && rayon[q] > r0 && rayon[q] < DEHORS) for (let k = 0; k < n; k++) g[k * c + q] = 1
    // ── l'air entre par les côtés et par le haut
    let s = 0
    const ouvrir = (q: number) => {
      if (g[q]) return
      g[q] = 2
      pile[s++] = q
    }
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < w; i++) {
        ouvrir(k * c + i)
        ouvrir(k * c + (h - 1) * w + i)
      }
      for (let j = 0; j < h; j++) {
        ouvrir(k * c + j * w)
        ouvrir(k * c + j * w + w - 1)
      }
    }
    for (let q = 0; q < c; q++) ouvrir((n - 1) * c + q)
    while (s) {
      const q = pile[--s]
      const k = (q / c) | 0
      const j = ((q - k * c) / w) | 0
      const i = q - k * c - j * w
      if (i) ouvrir(q - 1)
      if (i < w - 1) ouvrir(q + 1)
      if (j) ouvrir(q - w)
      if (j < h - 1) ouvrir(q + w)
      if (k) ouvrir(q - c)
      if (k < n - 1) ouvrir(q + c)
    }
    // ── le cœur : ni air, ni paroi que l'air touche ; et d'un seul tenant depuis le sol
    const libre = (q: number): boolean => {
      for (let k = -c; k <= c; k += c) for (let j = -w; j <= w; j += w) if (g[q + k + j - 1] === 2 || g[q + k + j] === 2 || g[q + k + j + 1] === 2) return true
      return false
    }
    const haut = new Uint8Array(c)
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const q = j * w + i
        if (fond[q] < -1e8 || ailleurs[q]) continue
        let k = Math.max(1, Math.floor(fond[q] / CASE) - k0)
        while (k < n - 1 && (!g[k * c + q] || !libre(k * c + q))) k++
        const y = k + k0
        if (y * CASE >= Math.max(0, fond[q]) + BAS) haut[q] = Math.min(255, y)
      }
    return haut
  }
  /** ce qu'un pan a de plein à un pas de ce bout-là, du dedans au dehors */
  const bout = (haut: Uint8Array, a: number, vers: number, r0: number) =>
    Uint8Array.from({ length: Math.round((DEHORS - r0) / CASE) }, (_, q) => {
      const r = r0 + (q + 0.5) * CASE
      const [i, j] = [Math.cos(a + (vers * 0.3) / r), Math.sin(a + (vers * 0.3) / r)].map((v) => Math.floor((v * r) / CASE))
      return i < i0 || i > i1 || j < j0 || j > j1 ? 0 : haut[(j - j0) * w + i - i0]
    })
  let dedans = DEDANS
  if (pan) {
    // un escalier se ferme tout seul, le voisin n'a rien en face : on ne compte sur lui que pour l'épaisseur du mur
    const essai = emplir(g.slice(), dedans)
    dedans += Math.max(0, ...[bout(essai, pan.a0, 1, dedans), bout(essai, pan.a1, -1, dedans)].map((l) => l.findIndex((v) => v > 0) - 1)) * CASE
  }
  const haut = emplir(g, dedans)
  // ── un tas de bois, une pile de pierres : trop petit pour cacher, et l'on y voit au travers
  let cime = 0
  const vus = new Uint8Array(c)
  for (let d = 0; d < c; d++) {
    if (!haut[d] || vus[d]) continue
    vus[d] = 1
    pile[0] = d
    let s = 1
    let m = 0
    for (let q = 0; q < s; q++) {
      const p = pile[q]
      m = Math.max(m, haut[p])
      // le bord du rectangle est toujours vide : aucun voisin n'en sort
      for (let e = 0; e < 4; e++) {
        const v = e === 0 ? p - 1 : e === 1 ? p + 1 : e === 2 ? p - w : p + w
        if (!haut[v] || vus[v]) continue
        vus[v] = 1
        pile[s++] = v
      }
    }
    if (s * CASE * CASE >= MENU) cime = Math.max(cime, m)
    else for (let q = 0; q < s; q++) haut[pile[q]] = 0
  }
  if (!cime) return null
  const plein: Plein = { i: i0 + COTE / 2, j: j0 + COTE / 2, w, h, haut, cime }
  if (!pan) return plein
  // les cases se comptent depuis le dehors : deux voisins n'ont pas toujours le même dedans
  return { ...plein, voisins: pan.voisins, bouts: [bout(haut, pan.a0, 1, dedans).reverse(), bout(haut, pan.a1, -1, dedans).reverse()] }
}
