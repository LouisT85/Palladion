import type { GodId } from '../game/types'
import type { Allure } from '../game/allure'
import { SQUELETTE } from './animation'
import { C, MAT, Maillage, OS, PAS, type Teinte } from './maillage'
import { cross, dot, lisse, norm, sub, type V3 } from './maths'
import { avecFinesse, casque, habiller, lisser, personnage, tube } from './personnages'

/*
 * ═══════════════════════════ LE CORPS DES DIEUX ═══════════════════════════
 *
 * Un dieu qui se montre n'est pas une image collée sur le ciel : c'est un corps
 * taillé comme celui du chef, posé une fois pour toutes, puis dressé à trente
 * mètres dans les nuages. Le shader (FS_DIEU) le pétrit de brume et de lumière.
 * On modèle aussi ici ce que les dieux jettent sur le champ : trident d'eau,
 * loups de feu, écus de lumière, voûte de l'égide.
 */

/** ce que VS_DIVIN lit dans la case de la matière */
export const VOILE = { DOME: 20, EAU: 21, VAGUE: 22, LOUP: 23, FUT: 24, ECU: 25, LAME: 26 } as const

/** du plus bas qu'on garde au sommet du crâne : ce qui dépasse des nuages */
export const BUSTE = { bas: 0.66, haut: 1.22 } as const

type M3 = [V3, V3, V3]
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const fois = (m: M3, v: V3): V3 => [0, 1, 2].map((i) => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]) as V3
/** la rotation qui mène du repère `b` au repère `a` */
const mener = (a: M3, b: M3): M3 => [0, 1, 2].map((c) => [0, 1, 2].map((l) => a[0][l] * b[0][c] + a[1][l] * b[1][c] + a[2][l] * b[2][c])) as unknown as M3
const repere = (u: V3, n: V3): M3 => [u, n, cross(u, n)]
const mel = (a: V3, b: V3, t: number): V3 => plus(a, sub(b, a), t)

type Os = (p: V3, n: V3, rigide: boolean) => [V3, V3]
/** le bras va au point `c`, ce qu'il tient suit `axe` : la version immobile de `tendre` (animation.ts) */
function allonger(s: number, c: V3, axe: V3): Os {
  const cote = (v: readonly number[]): V3 => [v[0] * s, v[1], v[2]]
  const [S0, E0, M0] = [cote(SQUELETTE.epaule), cote(SQUELETTE.coude), cote(SQUELETTE.main)]
  const S: V3 = [S0[0], S0[1] + 0.035 * lisse(0.95, 1.15, c[1]), S0[2]]
  const v = sub(c, S)
  const m = Math.min(0.4545, Math.max(0.07, Math.hypot(...v)))
  const d = norm(v)
  const M = plus(S, d, m)
  const x = (m * m - 0.01035) / (2 * m)
  const h = Math.sqrt(Math.max(0, 0.04696 - x * x))
  const o0: V3 = [s * 0.6, -0.72, -0.42]
  const o = norm(plus(o0, d, -dot(o0, d)))
  const E = plus(plus(S, d, x), o, h)
  const [u, g, u0, g0] = [norm(sub(E, S)), norm(sub(M, E)), norm(sub(E0, S0)), norm(sub(M0, E0))]
  const [n, n0] = [norm(cross(o, d)), norm(cross(u0, g0))]
  const r1 = mener(repere(u, n), repere(u0, n0))
  const r2 = mener(repere(g, n), repere(g0, n0))
  const z = norm(axe)
  const y = norm(plus([-g[0], -g[1], -g[2]], z, dot(g, z)))
  const y0 = norm([-g0[0], -g0[1], 0])
  const r3 = mener([cross(y, z), y, z], [cross(y0, [0, 0, 1]), y0, [0, 0, 1]])
  return (p, q, rigide) => {
    const e = rigide ? 1 : lisse(0.79, 0.675, p[1])
    const w = rigide ? 1 : lisse(0.588, 0.548, p[1])
    const a = mel(plus(S, fois(r1, sub(p, S0))), plus(E, fois(r2, sub(p, E0))), e)
    return [mel(a, plus(M, fois(r3, sub(p, M0))), w), mel(mel(fois(r1, q), fois(r2, q), e), fois(r3, q), w)]
  }
}

interface Pose {
  droite: V3
  axeD: V3
  gauche: V3
  axeG: V3
  /** la tête se penche vers les hommes */
  tete: number
}
export const POSES: Record<GodId, Pose> = {
  zeus: { droite: [0.33, 1.26, -0.06], axeD: [-0.25, -0.3, 0.92], gauche: [-0.3, 0.93, 0.33], axeG: [0.3, 0.2, 0.9], tete: 0.2 },
  poseidon: { droite: [0.34, 1.06, 0.2], axeD: [0.08, 1, 0.06], gauche: [-0.32, 0.86, 0.3], axeG: [0.3, -0.1, 0.9], tete: 0.22 },
  athena: { droite: [0.36, 1.02, 0.12], axeD: [0.12, 1, 0.1], gauche: [-0.21, 0.83, 0.27], axeG: [1, 0.1, 0.1], tete: 0.14 },
  ares: { droite: [0.36, 1.07, 0.16], axeD: [0.08, 1, 0.2], gauche: [-0.23, 0.8, 0.24], axeG: [1, 0.1, 0.1], tete: 0.24 },
}
const DEBOUT = 99 // déjà à sa place : aucun os ne le porte

/** la longueur de manche sous le poing : assez pour toucher terre, le shader coupe ce qui s'enfonce */
const MANCHE = -1.45
/** pose le corps, marque les yeux, l'arme et le bras droit, et ne garde que ce qui sort des nuages */
function dresser(m: Maillage, q: Pose, arme: [number, number] = [0, 0]): Maillage {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, m.n * (PAS / 4))
  const s = new Int8Array(o.buffer, o.byteOffset, m.n * PAS)
  const bras = { [-1]: allonger(-1, q.gauche, q.axeG), 1: allonger(1, q.droite, q.axeD) } as Record<number, Os>
  const [ct, st] = [Math.cos(q.tete), Math.sin(q.tete)]
  for (let i = 0; i < m.n; i++) {
    const [j, b] = [i * 8, i * PAS]
    let p: V3 = [f[j], f[j + 1], f[j + 2]]
    let n: V3 = [s[b + 12] / 127, s[b + 13] / 127, s[b + 14] / 127]
    const os = o[b + 29]
    const y0 = p[1]
    o[b + 31] = 0
    if (i >= arme[0] && i < arme[1]) o[b + 19] = 64
    const cote = os === OS.HUMERUS_D || os === OS.BRAS_D ? 1 : os === OS.HUMERUS_G || os === OS.BRAS_G ? -1 : 0
    if (cote) {
      const rigide = os === OS.BRAS_D || os === OS.BRAS_G
      ;[p, n] = bras[cote](p, n, rigide)
      if (cote > 0) o[b + 31] = Math.round(255 * (rigide ? 1 : lisse(0.965, 0.86, y0)))
    } else if (os === OS.TETE || (os === OS.TRONC && y0 > 0.985)) {
      if (os === OS.TETE && Math.abs(Math.abs(p[0]) - 0.0225) < 0.0098 && Math.abs(y0 - 1.1185) < 0.0045 && p[2] > 0.03) o[b + 19] = 255
      const w = os === OS.TETE ? 1 : lisse(0.985, 1.045, y0)
      const [y, z] = [p[1] - SQUELETTE.nuque, p[2] + 0.008]
      p = mel(p, [p[0], SQUELETTE.nuque - 0.031 + y * ct - z * st, -0.008 + y * st + z * ct], w)
      n = [n[0], n[1] * ct - n[2] * st, n[1] * st + n[2] * ct]
    }
    f.set(p, j)
    s.set(norm(n).map((v) => Math.round(v * 127)), b + 12)
    o[b + 29] = 0
  }
  // rien ne sert d'envoyer à la carte des jambes que la brume avale
  const r = new Maillage()
  const garde = new Map<number, number>()
  const dehors = (i: number) => f[i * 8 + 1] > BUSTE.bas - 0.06 || o[i * PAS + 19] === 64
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]
    if (!t.some(dehors)) continue
    for (const k of t) {
      let g = garde.get(k)
      if (g === undefined) garde.set(k, (g = r.sommet([0, 0, 0], [0, 1, 0], [0, 0, 0], 0, 0, 0)))
      r.idx.push(g)
    }
  }
  const d = r.tampon()
  for (const [de, vers] of garde) d.set(o.subarray(de * PAS, (de + 1) * PAS), vers * PAS)
  return r
}

const [MX, MY, MZ] = SQUELETTE.main
/** un point du manche : `l` le long de l'objet tenu, `x` et `y` en travers */
const auPoing = (s: number, x: number, y: number, l: number): V3 => [s * MX + x, MY + y, MZ + l]

function foudre(m: Maillage): void {
  m.os = OS.BRAS_D
  // trois traits brisés, noués au poing, effilés aux deux bouts
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5
    const pts = Array.from({ length: 11 }, (_, i): V3 => {
      const u = i / 5 - 1
      const e = 0.055 * Math.sin(Math.abs(u) * Math.PI * 0.8) + (i % 2 ? 0.02 : -0.02) * Math.abs(u) ** 0.5
      return auPoing(1, Math.cos(a) * e, Math.sin(a) * e, u * (k ? 0.29 : 0.38))
    })
    tube(m, pts, (u) => 0.013 * (1 - Math.abs(u * 2 - 1) ** 2) + 0.0015, 6, 40, MAT.FEU, [255, 240, 200])
  }
}
function hampe(m: Maillage, de: number, a: number, r = 0.0095): void {
  tube(m, [auPoing(1, 0, 0, de), auPoing(1, 0, 0, (de + a) / 2), auPoing(1, 0, 0, a)], () => r, 8, 12, MAT.UNI, C.boisSombre)
}
/** les trois dents : la même forme sert au trident du dieu et à celui d'eau */
function dents(m: Maillage, p: (x: number, l: number) => V3, k: number, mat: number, t: Teinte, seg: number): void {
  const dent = (l: [number, number][], r: number) => {
    tube(m, l.map(([x, y]) => p(x, y)), (u) => r * (1 - 0.45 * u), seg, 14, mat, t)
    const [x, y] = l[l.length - 1]
    // le fer barbelé
    tube(m, [p(x, y - 0.03 * k), p(x, y + 0.03 * k), p(x, y + 0.13 * k)], (u) => r * 2.1 * Math.sin(Math.min(1, u * 1.5 + 0.12) * Math.PI) ** 0.6 * (1 - u * 0.75) + 0.0004, seg, 10, mat, t, 0.45)
  }
  dent([[0, 0], [0, 0.12 * k], [0, 0.3 * k]], 0.011 * k)
  for (const s of [-1, 1]) dent([[0, 0.02 * k], [s * 0.06 * k, 0.03 * k], [s * 0.112 * k, 0.08 * k], [s * 0.115 * k, 0.16 * k], [s * 0.1 * k, 0.24 * k]], 0.01 * k)
}
function lance(m: Maillage, de: number, a: number): void {
  m.os = OS.BRAS_D
  hampe(m, de, a, 0.0085)
  tube(m, [auPoing(1, 0, 0, a - 0.02), auPoing(1, 0, 0, a + 0.05), auPoing(1, 0, 0, a + 0.17)], (u) => 0.026 * Math.sin(Math.min(1, u * 1.35 + 0.12) * Math.PI) ** 0.7 + 0.001, 8, 16, MAT.BRONZE, C.or, 0.35)
}
/** le grand bouclier rond au bras gauche, face aux hommes ; `ecailles` : l'égide et ses serpents */
function bouclier(m: Maillage, c: V3, r: number, ecailles: boolean, t: Teinte): void {
  m.os = DEBOUT
  const face = (x: number, y: number, z: number): V3 => {
    const a = -0.22
    return [c[0] + x * Math.cos(a) + z * Math.sin(a), c[1] + y, c[2] - x * Math.sin(a) + z * Math.cos(a)]
  }
  const seg = 56
  const rangs = 18
  const de = m.n
  for (let j = 0; j <= rangs; j++)
    for (let i = 0; i <= seg; i++) {
      const u = j / rangs
      const a = (i / seg) * Math.PI * 2
      const lis = u > 0.9 ? 0.012 : 0
      const e = ecailles && u > 0.34 && u < 0.88 ? 0.006 * Math.abs(Math.sin(u * 28)) * Math.abs(Math.sin(a * 14 + Math.floor((u * 28) / Math.PI) * 1.57)) : 0
      const bosse = u < 0.3 ? 0.05 * Math.sqrt(1 - (u / 0.3) ** 2) : 0
      const n = norm(sub(face(Math.cos(a) * u * 0.7, Math.sin(a) * u * 0.7, 1), face(0, 0, 0)))
      m.sommet(face(Math.cos(a) * u * r, Math.sin(a) * u * r, 0.085 * (1 - u * u) + lis + e + bosse), n, u > 0.9 || u < 0.3 ? C.or : t, a, u, MAT.BRONZE)
    }
  for (let j = 0; j < rangs; j++)
    for (let i = 0; i < seg; i++) {
      const k = de + j * (seg + 1) + i
      m.idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1)
    }
  if (!ecailles) return
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const p = (d: number, w: number): V3 => face(Math.cos(a + w) * r * d, Math.sin(a + w) * r * d, 0.02)
    tube(m, [p(0.96, 0), p(1.05, 0.08), p(1.12, -0.05), p(1.2, 0.05)], (u) => 0.011 * (1 - u * 0.6), 6, 10, MAT.BRONZE, C.or)
  }
}

const ALLURES: Record<Exclude<GodId, 'athena'>, Allure> = {
  zeus: { silhouette: 'drape', carrure: 'forte', coiffure: 'long', barbe: 'longue', parure: 'laurier', peau: '#e6c9a4', poil: '#efeae0', tunique: '#f3ead4', cape: null },
  poseidon: { silhouette: 'drape', carrure: 'forte', coiffure: 'long', barbe: 'longue', parure: 'bandeau', peau: '#a9c4bd', poil: '#3f6f72', tunique: '#7fb3b0', cape: null },
  ares: { silhouette: 'armure', carrure: 'forte', coiffure: 'court', barbe: 'courte', parure: 'casque', peau: '#c58a62', poil: '#2a1712', tunique: '#7a1f18', cape: '#8e1f18' },
}
/** `finesse` 3 pour un visage de dix mètres, 2 pour une puce modeste */
export function dieu(g: GodId, finesse: 2 | 3 = 3): Maillage {
  return avecFinesse(finesse, () => {
    const m = g === 'athena' ? personnage('femme2') : habiller(ALLURES[g])
    lisser(m)
    let a0 = m.n
    let n1 = a0
    if (g === 'zeus') foudre(m)
    else if (g === 'poseidon') {
      m.os = OS.BRAS_D
      hampe(m, MANCHE, 0.3, 0.011)
      dents(m, (x, l) => auPoing(1, x, 0, 0.3 + l), 1, MAT.BRONZE, C.or, 8)
      n1 = m.n
    } else if (g === 'athena') {
      casque(m, { mat: MAT.BRONZE, t: C.or, crin: { mat: MAT.UNI, t: [240, 226, 190], haut: 0.085 }, ferme: false })
      a0 = m.n
      lance(m, MANCHE, 0.42)
      n1 = m.n
      bouclier(m, plus(POSES.athena.gauche, [-0.02, 0, 0.03]), 0.225, true, [196, 160, 84])
    } else {
      lance(m, MANCHE, 0.42)
      n1 = m.n
      bouclier(m, plus(POSES.ares.gauche, [-0.03, 0, 0.03]), 0.2, false, [120, 44, 28])
    }
    return dresser(m, POSES[g], [a0, n1])
  })
}

// ── Ce qu'ils jettent sur le champ ──────────────────────────────────────────

/** demi-sphère de rayon 1, assez fine pour que le motif des écailles y tienne */
function dome(): Maillage {
  const m = new Maillage()
  const [N, M] = [64, 20]
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const [a, b] = [(i / N) * Math.PI * 2, (j / M) * Math.PI * 0.5]
      const p: V3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
      m.sommet(p, p, [255, 255, 255], i / N, j / M, VOILE.DOME)
    }
  quadriller(m, N, M)
  return m
}
function quadriller(m: Maillage, N: number, M: number, de = 0): void {
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const k = de + j * (N + 1) + i
      m.idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1)
    }
}
/** pointe en bas, haut d'une unité : il tombe du ciel dents en avant */
function trident(): Maillage {
  const m = new Maillage()
  const p = (x: number, l: number): V3 => [x, 0.46 - l, 0]
  tube(m, [p(0, -0.54), p(0, -0.2), p(0, 0.02)], (u) => 0.021 + 0.008 * Math.sin(u * 9), 14, 26, VOILE.EAU, [255, 255, 255])
  dents(m, p, 1.05, VOILE.EAU, [255, 255, 255], 12)
  return m
}
/** une bande qui suivra l'enceinte : tout se place dans le shader, u le long du mur, v vers la crête */
function vague(): Maillage {
  const m = new Maillage()
  const [N, M] = [160, 14]
  // les positions ne servent qu'à la boîte englobante
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) m.sommet([i % 2 ? 1 : -1, 0.2, j % 2 ? 1 : -1], [0, 1, 0], [255, 255, 255], (i / N) * 2 - 1, j / M, VOILE.VAGUE)
  quadriller(m, N, M)
  return m
}
/** au grand galop, tourné vers +z ; l'opacité des sommets dit de combien la patte balance */
function loup(): Maillage {
  const m = new Maillage()
  const t: Teinte = [255, 255, 255]
  const L = VOILE.LOUP
  tube(m, [[0, 0.62, -0.62], [0, 0.66, -0.3], [0, 0.66, 0.1], [0, 0.72, 0.42], [0, 0.86, 0.66]], (u) => 0.115 + 0.075 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 1.2 + 0.045 * lisse(0.45, 0.72, u) - 0.05 * lisse(0.8, 1, u), 12, 22, L, t, 1.2)
  tube(m, [[0, 0.86, 0.6], [0, 0.95, 0.76], [0, 0.92, 0.92], [0, 0.875, 1.13]], (u) => [0.12, 0.125, 0.085, 0.04][Math.min(3, Math.round(u * 3))] * (1 - 0.1 * u), 10, 12, L, t, 0.95)
  tube(m, [[0, 0.83, 0.82], [0, 0.79, 0.95], [0, 0.78, 1.07]], (u) => 0.042 * (1 - 0.5 * u), 7, 6, L, t, 0.7)
  for (const s of [-1, 1]) tube(m, [[s * 0.06, 1.0, 0.74], [s * 0.075, 1.09, 0.72], [s * 0.08, 1.17, 0.69]], (u) => 0.036 * (1 - 0.85 * u), 6, 5, L, t, 0.5)
  tube(m, [[0, 0.66, -0.6], [0, 0.7, -0.82], [0, 0.68, -1.05], [0, 0.74, -1.3]], (u) => 0.05 + 0.055 * Math.sin(u * Math.PI) - 0.04 * u, 8, 10, L, t)
  for (const [x, z, av, d] of [[0.11, 0.36, 1, 0], [-0.11, 0.4, 1, 0.5], [0.12, -0.46, 0, 0.15], [-0.12, -0.42, 0, 0.6]]) {
    const de = m.n
    tube(m, av ? [[x, 0.62, z], [x, 0.42, z + 0.02], [x, 0.22, z - 0.02], [x, 0.03, z + 0.04]] : [[x, 0.62, z], [x, 0.44, z + 0.06], [x, 0.25, z - 0.14], [x, 0.03, z - 0.04]], (u) => 0.082 * (1 - 0.72 * u ** 0.6) + (u > 0.93 ? 0.012 : 0), 8, 12, L, t)
    // la patte tourne autour de sa hanche : phase dans le vert, avancée de la hanche dans le bleu
    const o = m.tampon()
    for (let i = de; i < m.n; i++) o.set([av ? 255 : 0, Math.round(d * 255), Math.round((z + 1) * 127), 255], i * PAS + 16)
  }
  return m
}
/** un fût de lumière sans fond ni couvercle, évasé vers le bas */
function fut(): Maillage {
  const m = new Maillage()
  const [N, M] = [28, 8]
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const [a, v] = [(i / N) * Math.PI * 2, j / M]
      const r = 1 - 0.45 * v
      m.sommet([Math.cos(a) * r, v, Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], [255, 255, 255], i / N, v, VOILE.FUT)
    }
  quadriller(m, N, M)
  return m
}
/** un écu bombé, tourné vers +z, de rayon 1 ; `haut` l'étire en tour */
function ecu(haut: number): Maillage {
  const m = new Maillage()
  const [N, M] = [36, 9]
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const [a, u] = [(i / N) * Math.PI * 2, j / M]
      // le grand bouclier d'Ajax est une tour aux coins ronds, pas un œuf
      const q = haut > 1 ? 1 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2 : 1
      const [x, y] = [Math.cos(a) * u * q, Math.sin(a) * u * q]
      m.sommet([x, y * haut, 0.32 * (1 - x * x)], norm([x * 0.6, y * 0.35, 1]), [255, 255, 255], x, y, VOILE.ECU)
    }
  quadriller(m, N, M)
  return m
}
/** le sillage d'une lame : un croissant couché, plus ou moins de biais */
function lame(biais: number): Maillage {
  const m = new Maillage()
  const [N, M] = [48, 3]
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const [u, v] = [i / N, j / M]
      const a = (u - 0.5) * 4.4
      const r = 1 - 0.32 * v * Math.sin(u * Math.PI) ** 0.7
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
      m.sommet([x, x * biais, z], norm([-biais, 1, 0]), [255, 255, 255], u, v, VOILE.LAME)
    }
  quadriller(m, N, M)
  return m
}
export const VOILES: [string, () => Maillage][] = [
  ['d-dome', dome], ['d-trident', trident], ['d-vague', vague], ['d-loup', loup], ['d-fut', fut],
  ['d-ecu', () => ecu(1)], ['d-tour', () => ecu(1.55)], ['d-lame', () => lame(0.75)], ['d-lame2', () => lame(-0.6)],
]
