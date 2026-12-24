import { alea } from '../components/map/alea'
import { C, MAT, Maillage, type Teinte } from './maillage'
import { dUnTrait, borne, bruit, lisse, mix, norm, type V3 } from './maths'
import { DE, foret, JONCTION, scamandre, versFleuve } from './horizon'
import { houppier, tronc, type Essence, type Saison3D } from './plantes'
import { ANG, auLarge, lit } from './terrain'

/*
 * ═══════════════════════════ LA CAMPAGNE ET L'HORIZON ═══════════════════════════
 *
 * Une ville ne flotte pas dans un pré : autour de Troie on laboure, on taille la
 * vigne, on relève des murets, et deux hameaux vivent de ses marchés. Tout cela
 * se voit de loin, donc léger : un maillage d'horizon plus fin que celui de la
 * plaine, un plan des cultures peint une fois, des arbres à trente rameaux.
 *
 * Les parcelles servent deux fois, à peindre le sol et à y planter : un rang
 * d'oliviers tombe ainsi toujours sur sa terre.
 */

// ── Le maillage de l'horizon ─────────────────────────────────────────────────

const FIN = 1040
/** deux rayons pour un de la plaine : à trois cents pas, la maille est encore plus fine qu'un sapin */
const FOIS = 2
const NA = ANG * FOIS
/** le pays, vu de la ville, tient dans les trois quarts du tour : le reste est à la mer */
const A0 = Math.round(NA * 0.5)
const COLS = Math.round(NA * 0.76)
/** au-delà de cette distance au rivage, la mer cache son fond : on ne le maille pas */
const FOND = 20
export const SECTEURS = 6

function anneaux(): number[] {
  const l: number[] = []
  let r = JONCTION
  while (r < FIN) {
    l.push(r)
    // serré sur les coteaux et sur la face de l'Ida, large au fond
    r += r < 245 ? 3.2 + (r - 100) * 0.008 : r < 400 ? 4.4 : r < 600 ? 9 : 24
  }
  return l
}

/**
 * Un sommet dit au shader du sol ce qu'une montagne sait d'elle-même : r, creux ou
 * crête ; g, forêt ; b, neige ; a, 1 dès qu'on a quitté la plaine. Ses coordonnées
 * de matière portent la hauteur de l'horizon au levant et au couchant (tangente) :
 * matin et soir, l'Ida met ses propres ravines à l'ombre.
 */
export function* maillerHorizon(): Generator<Maillage | null, void> {
  const R = anneaux()
  const N = COLS + 1
  const C1 = Array.from({ length: N }, (_, i) => Math.cos(((A0 + i) / NA) * Math.PI * 2))
  const S1 = Array.from({ length: N }, (_, i) => Math.sin(((A0 + i) / NA) * Math.PI * 2))
  const H = new Float32Array(R.length * N).fill(-7)
  const la = new Uint8Array(R.length * N)
  for (const [j, r] of R.entries()) {
    for (let i = 0; i < N; i++) {
      const [x, z] = [C1[i] * r, S1[i] * r]
      if (auLarge(x, z) > FOND) continue
      la[j * N + i] = 1
      H[j * N + i] = lit(x, z)
    }
    // la page respire, mais à longues goulées : hachée plus fin, la pose perdrait une demi-image à chaque pause
    if (j % 36 === 35) yield null
  }
  // les deux maillages se touchent : au bord, on suit la corde du plus grossier
  for (let i = 0; i < N; i++) {
    const k = (A0 + i) % FOIS
    if (!k || i < k || i + FOIS - k >= N) continue
    H[i] = mix(H[i - k], H[i - k + FOIS], k / FOIS)
  }
  const h = (j: number, i: number) => H[borne(j, 0, R.length - 1) * N + borne(i, 0, N - 1)]
  // l'anneau de chaque distance entière : ils sont inégaux, on ne le retrouve pas par le calcul
  const rang = new Uint16Array(FIN + 1)
  for (let d = 0, j = 0; d <= FIN; d++) {
    while (j < R.length - 1 && R[j + 1] <= d) j++
    rang[d] = j
  }
  /** jusqu'où monte l'horizon dans cette direction, vu de ce sommet */
  const horizon = (x: number, y: number, z: number, dx: number, dz: number): number => {
    let t = 0
    for (let d = 11; d < 150; d *= 2.3) {
      const px = x + dx * d
      const pz = z + dz * d
      const r = Math.sqrt(px * px + pz * pz)
      if (r <= JONCTION || r > 700) continue
      let a = Math.round((Math.atan2(pz, px) / (Math.PI * 2)) * NA) - A0
      if (a < 0) a += NA
      if (a >= N) continue
      const p = (H[rang[r | 0] * N + a] - y) / d
      if (p > t) t = p
    }
    return t
  }
  const no = new Int32Array(R.length * N)
  for (let s = 0; s < SECTEURS; s++) {
    const m = new Maillage(1)
    const [i0, i1] = [Math.round((COLS * s) / SECTEURS), Math.round((COLS * (s + 1)) / SECTEURS)]
    no.fill(-1)
    const poser = (j: number, i: number): number => {
      const k = j * N + i
      if (no[k] >= 0) return no[k]
      const r = R[j]
      const corde = j === 0 ? (A0 + i) % FOIS : 0
      let [x, z] = [C1[i] * r, S1[i] * r]
      if (corde && i >= corde && i + FOIS - corde < N) {
        x = mix(C1[i - corde], C1[i - corde + FOIS], corde / FOIS) * r
        z = mix(S1[i - corde], S1[i - corde + FOIS], corde / FOIS) * r
      }
      const y = H[k]
      const [j0, j1] = [Math.max(0, j - 1), Math.min(R.length - 1, j + 1)]
      const pr = (h(j1, i) - h(j0, i)) / (R[j1] - R[j0])
      const pt = (h(j, i + 1) - h(j, i - 1)) / ((2 * r * Math.PI * 2) / NA)
      const n = norm([-(pr * C1[i] - pt * S1[i]), 1, -(pr * S1[i] + pt * C1[i])])
      // crête ou ravine : ce qui dépasse de la moyenne de ses voisins, de près puis de loin
      const v = (a: number, b: number) => (h(j + a, i) + h(j - a, i) + h(j, i + b) + h(j, i - b)) / 4
      const cr = borne(0.5 + (y - v(2, 3)) * 0.11 + (y - v(5, 7)) * 0.03, 0, 1)
      const pente = Math.hypot(pr, pt)
      const f = r < 560 && y > 1.5 ? foret(x, z, y, pente) * lisse(0, 1, (r - JONCTION) / 12) : 0
      // la neige tient dans les couloirs, glisse des parois, et descend plus bas à l'ubac
      const nv = y < 26 ? 0 : lisse(54, 96, y + (cr - 0.5) * -34 - Math.max(0, pente - 0.7) * 30 - n[2] * 9 + (bruit(x * 0.031, z * 0.031) - 0.5) * 22)
      const e = y > 9 && r > 170 && r < 560 ? [horizon(x, y, z, 0.94, 0.34), horizon(x, y, z, -0.99, 0.14)] : [0, 0]
      return (no[k] = m.sommet([x, y, z], n, [cr * 255, f * 255, nv * 255], e[0], e[1], MAT.SOL, borne((r - JONCTION) / 14, 0, 1) * 255))
    }
    for (let j = 0; j < R.length - 1; j++)
      for (let i = i0; i < i1; i++) {
        const k = j * N + i
        if (!(la[k] && la[k + 1] && la[k + N] && la[k + N + 1])) continue
        const [a, b, c, d] = [poser(j, i), poser(j, i + 1), poser(j + 1, i + 1), poser(j + 1, i)]
        // la diagonale suit la pente la plus douce : une arête reste une arête
        if (Math.abs(H[k] - H[k + N + 1]) < Math.abs(H[k + 1] - H[k + N])) m.idx.push(a, b, c, a, c, d)
        else m.idx.push(a, b, d, b, c, d)
      }
    yield m
  }
  yield iles()
}

/** Ténédos et ses îlots ; plus loin Imbros, puis Samothrace d'où Poséidon regardait la bataille ; Lesbos au midi */
const ILES: readonly (readonly [x: number, z: number, rx: number, rz: number, a: number, h: number])[] = [
  [-430, 236, 70, 30, 0.7, 15], [-384, 92, 15, 9, 0.4, 5], [-352, 128, 9, 6, 1.2, 3.4], [-400, 330, 13, 8, 0.2, 5],
  [-760, -110, 150, 58, 1.1, 44], [-930, -330, 170, 84, 0.8, 84], [-150, 830, 210, 70, 0.1, 66],
]
function iles(): Maillage {
  const m = new Maillage(1)
  ILES.forEach(([cx, cz, rx, rz, a, haut], q) => {
    const [ca, sa] = [Math.cos(a), Math.sin(a)]
    const [NR, NC] = rx > 100 ? [24, 96] : [14, 64]
    const cote = (t: number) => 0.8 + 0.42 * (bruit(q * 9 + Math.cos(t) * 1.7 + 5, q * 5 + Math.sin(t) * 1.7 + 5) - 0.3)
    const y = (u: number, t: number): number => {
      const [px, pz] = [Math.cos(t) * u, Math.sin(t) * u]
      const cr = 1 - Math.abs(bruit(px * 2.6 + q * 7 + 9, pz * 2.6 + 9) * 2 - 1)
      const cf = 1 - Math.abs(bruit(px * 7 + q * 3 + 30, pz * 7 + 30) * 2 - 1)
      // une échine plutôt qu'un cône, deux ou trois sommets inégaux, des caps abrupts
      const ech = px + 0.25 * Math.sin(pz * 3 + q)
      const flanc = pz + 0.16 * Math.sin(px * 4 + q * 2)
      const dos = Math.max(0, 1 - Math.sqrt(flanc * flanc + 0.02)) * (0.66 + 0.34 * Math.cos((ech - 0.24) * 2) + 0.08 * Math.cos(ech * 5.3 + q * 1.7))
      return haut * lisse(1, 0.3, u) * dos * (rx > 100 ? 0.36 + 0.62 * cr + 0.3 * cf : 0.56 + 0.36 * cr + 0.3 * cf) + Math.min(3, haut * 0.1) * lisse(1, 0.95, u) - 2.4 * lisse(0.95, 1, u) + 0.4
    }
    const p = (i: number, j: number): V3 => {
      const [u, t] = [i / NR, (j / NC) * Math.PI * 2]
      const k = cote(t) * u
      const [ex, ez] = [Math.cos(t) * k * rx, Math.sin(t) * k * rz]
      return [cx + ex * ca + ez * sa, y(u, t), cz - ex * sa + ez * ca]
    }
    const base = m.n
    const g: V3[] = []
    for (let i = 0; i <= NR; i++) for (let j = 0; j < NC; j++) g.push(p(i, j))
    const pt = (i: number, j: number) => g[i * NC + ((j + NC) % NC)]
    for (let i = 0; i <= NR; i++)
      for (let j = 0; j <= NC; j++) {
        const [b, c] = [pt(Math.min(NR, i + 1), j), pt(Math.max(0, i - 1), j)]
        const [d, e] = [pt(Math.max(1, i), j + 1), pt(Math.max(1, i), j - 1)]
        const [u, v] = [[b[0] - c[0], b[1] - c[1], b[2] - c[2]], [d[0] - e[0], d[1] - e[1], d[2] - e[2]]]
        let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]])
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]]
        const o = pt(i, j)
        m.sommet(o, i ? n : [0, 1, 0], [128, bruit(o[0] * 0.05, o[2] * 0.05) * 150, 0], 0, 0, MAT.SOL, 255)
      }
    for (let i = 0; i < NR; i++)
      for (let j = 0; j < NC; j++) {
        const k = base + i * (NC + 1) + j
        m.idx.push(k, k + 1, k + NC + 2, k, k + NC + 2, k + NC + 1)
      }
  })
  return m
}

/** l'eau du Scamandre : un ruban de cinq fils, que la mer reprend à l'embouchure */
export function maillerFleuve(): [Float32Array, Uint32Array] {
  const v: number[] = []
  const id: number[] = []
  const l = scamandre()
  l.forEach((p, i) => {
    for (let k = -2; k <= 2; k++) {
      const e = (k / 2) * (p.l + 1.5)
      const [x, z] = [p.x - p.dz * e, p.z + p.dx * e]
      v.push(x, p.y, z, p.y - lit(x, z))
    }
    if (i) for (let k = 0; k < 4; k++) id.push(i * 5 + k - 5, i * 5 + k - 4, i * 5 + k + 1, i * 5 + k - 5, i * 5 + k + 1, i * 5 + k)
  })
  return [new Float32Array(v), new Uint32Array(id)]
}

// ── Le cadastre ──────────────────────────────────────────────────────────────

type P2 = [number, number]
type Culture = 'ble' | 'olive' | 'vigne' | 'labour' | 'pre' | 'figue'
interface Parcelle {
  /** quatre coins ; les rangs courent du côté 0-1 au côté 3-2 */
  p: [P2, P2, P2, P2]
  c: Culture
  ton: number
}
interface Terroir {
  x: number
  z: number
  w: number
  d: number
  a: number
  /** côté moyen d'une parcelle */
  cote: number
  /** ce qu'on y fait venir, dans l'ordre du tirage */
  c: Culture[]
}
const TERROIRS: Terroir[] = [
  { x: 124, z: 32, w: 54, d: 40, a: 0.16, cote: 15, c: ['ble', 'ble', 'labour', 'ble', 'pre'] },
  { x: 119, z: -26, w: 50, d: 40, a: -0.16, cote: 17, c: ['olive', 'olive', 'ble', 'olive'] },
  { x: 98, z: 78, w: 48, d: 40, a: -0.72, cote: 15, c: ['vigne', 'ble', 'olive', 'vigne', 'labour'] },
  { x: 140, z: 92, w: 50, d: 36, a: -0.6, cote: 16, c: ['ble', 'pre', 'olive', 'ble'] },
  { x: 104, z: -82, w: 50, d: 40, a: 0.62, cote: 16, c: ['ble', 'olive', 'pre', 'labour', 'ble'] },
  { x: 14, z: -111, w: 66, d: 26, a: 0.04, cote: 14, c: ['ble', 'labour', 'vigne', 'ble'] },
  { x: -48, z: -98, w: 34, d: 18, a: -0.3, cote: 13, c: ['olive', 'ble'] },
  { x: -92, z: -68, w: 42, d: 40, a: 0.76, cote: 15, c: ['ble', 'olive', 'ble', 'labour'] },
  { x: -72, z: -166, w: 56, d: 38, a: 0.2, cote: 16, c: ['ble', 'pre', 'olive', 'labour'] },
  { x: 48, z: -186, w: 40, d: 34, a: -0.2, cote: 15, c: ['olive', 'vigne', 'olive'] },
  { x: 214, z: 12, w: 54, d: 48, a: 0.08, cote: 17, c: ['ble', 'olive', 'labour', 'pre', 'ble'] },
  { x: 176, z: 104, w: 44, d: 44, a: -0.5, cote: 17, c: ['olive', 'ble', 'pre'] },
]
/** les pentes en gradins, chacune sous son hameau : centre, demi-côtés, écart entre deux murets */
const TERRASSES: readonly (readonly [number, number, number, number, number])[] = [[186, -44, 40, 34, 2.1], [-6, -190, 32, 17, 2.1], [168, 56, 24, 24, 2.4]]

export const HAMEAUX = { levant: [178, -40, 1.75], fleuve: [-8, -193, 0.1] } as const
export const SANCTUAIRE = [168, 54] as const
export const GUET = [150, -128] as const

/** les pistes : la grand-route continue, on va au temple, à la tour, et le long du fleuve jusqu'à la mer */
const PISTES: P2[][] = [
  [[85, 8.9], [98, 12], [118, 5], [138, -6], [156, -22], [170, -34]],
  [[118, 5], [136, 14], [150, 34], [160, 47]],
  [[172, -46], [172, -70], [162, -98], [152, -120]],
  [[146, -122], [120, -124], [90, -118], [60, -126], [30, -128], [4, -126], [-14, -122], [-36, -110], [-66, -104], [-84, -92], [-112, -82]],
  [[4, -126], [10, -148], [4, -170], [-4, -186]],
  [[98, 12], [104, 44], [112, 66], [122, 92], [140, 116]],
]

function coupe(t: Terroir, R: () => number): Parcelle[] {
  const l: Parcelle[] = []
  const monde = (u: number, v: number): P2 => {
    const [x, z] = [t.x + u * Math.cos(t.a) - v * Math.sin(t.a), t.z + u * Math.sin(t.a) + v * Math.cos(t.a)]
    // on a borné ces champs à l'œil, de père en fils
    return [x + (bruit(x * 0.07 + 4, z * 0.07) - 0.5) * 9, z + (bruit(x * 0.07, z * 0.07 + 9) - 0.5) * 9]
  }
  const fendre = (u0: number, v0: number, u1: number, v1: number): void => {
    const [w, d] = [u1 - u0, v1 - v0]
    if (Math.max(w, d) > t.cote * (1.25 + R() * 0.5)) {
      const k = 0.38 + R() * 0.24
      if (w > d) {
        fendre(u0, v0, u0 + w * k, v1)
        fendre(u0 + w * k, v0, u1, v1)
      } else {
        fendre(u0, v0, u1, v0 + d * k)
        fendre(u0, v0 + d * k, u1, v1)
      }
      return
    }
    const e = 0.55
    const q: Parcelle['p'] = [monde(u0 + e, v0 + e), monde(u1 - e, v0 + e), monde(u1 - e, v1 - e), monde(u0 + e, v1 - e)]
    const c = t.c[Math.floor(R() * t.c.length)]
    const ton = 0.78 + R() * 0.44
    // ni au bord de l'eau, ni dans la plaine où l'on se bat
    if (q.some(([x, z]) => Math.hypot(x, z) < DE + 3 || auLarge(x, z) > -11 || versFleuve(x, z).d < 7)) return
    if (R() < 0.5) q.push(q.shift()!)
    l.push({ p: q, c, ton })
  }
  fendre(-t.w / 2, -t.d / 2, t.w / 2, t.d / 2)
  return l
}
let cadastre: Parcelle[] | null = null
export function parcellaire(): Parcelle[] {
  const R = alea(431)
  return (cadastre ??= TERROIRS.flatMap((t) => coupe(t, R)))
}
/** du repère de la parcelle, 0..1 dans les deux sens, à celui du monde */
const dans = ({ p }: Parcelle, u: number, v: number): P2 => [0, 1].map((k) => mix(mix(p[0][k], p[1][k], u), mix(p[3][k], p[2][k], u), v)) as P2
const cotes = ({ p }: Parcelle): P2 => [Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1])]
const dedans = ({ p }: Parcelle, x: number, z: number, marge = 0): boolean => {
  let s = 0
  for (let i = 0; i < 4; i++) {
    const [a, b] = [p[i], p[(i + 1) % 4]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const c = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / l
    if (i && Math.sign(c + s * marge) !== s) return false
    if (!i) s = Math.sign(c) || 1
  }
  return true
}
const versPiste = (x: number, z: number): number => {
  let d = 99
  for (const l of PISTES)
    for (let i = 0; i < l.length - 1; i++) {
      const [ux, uz] = [l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]]
      const t = borne(((x - l[i][0]) * ux + (z - l[i][1]) * uz) / (ux * ux + uz * uz), 0, 1)
      d = Math.min(d, Math.hypot(x - l[i][0] - ux * t, z - l[i][1] - uz * t))
    }
  return d
}
/** les lieux bâtis, où rien ne pousse au hasard */
const bati = (x: number, z: number, marge = 0) =>
  Math.hypot(x - HAMEAUX.levant[0], z - HAMEAUX.levant[1]) < 15 + marge || Math.hypot(x - HAMEAUX.fleuve[0], z - HAMEAUX.fleuve[1]) < 13 + marge || Math.hypot(x - SANCTUAIRE[0], z - SANCTUAIRE[1]) < 8 + marge || Math.hypot(x - GUET[0], z - GUET[1]) < 6 + marge

/** les courbes de niveau d'une pente en gradins : c'est là que courent les murets, et qu'on plante */
let gradins: { a: P2; b: P2 }[] | null = null
function terrasses(): { a: P2; b: P2 }[] {
  if (gradins) return gradins
  const l: { a: P2; b: P2 }[] = []
  const pas = 2.6
  for (const [cx, cz, rx, rz, saut] of TERRASSES) {
    const [nx, nz] = [Math.ceil((rx * 2) / pas), Math.ceil((rz * 2) / pas)]
    const h = Array.from({ length: (nx + 1) * (nz + 1) }, (_, k) => {
      const [x, z] = [cx - rx + (k % (nx + 1)) * pas, cz - rz + Math.floor(k / (nx + 1)) * pas]
      return lit(x, z)
    })
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const [x, z] = [cx - rx + i * pas, cz - rz + j * pas]
        const q = [h[j * (nx + 1) + i], h[j * (nx + 1) + i + 1], h[(j + 1) * (nx + 1) + i + 1], h[(j + 1) * (nx + 1) + i]]
        const c: P2[] = [[x, z], [x + pas, z], [x + pas, z + pas], [x, z + pas]]
        const d = Math.hypot((x - cx) / rx, (z - cz) / rz)
        if (d > 0.72 + bruit(x * 0.08, z * 0.08) * 0.5 || Math.max(...q) - Math.min(...q) < 0.32) continue
        for (let n = Math.ceil(Math.min(...q) / saut); n * saut < Math.max(...q); n++) {
          const y = n * saut
          const t: P2[] = []
          for (let k = 0; k < 4; k++) {
            const [u, v] = [q[k], q[(k + 1) % 4]]
            if (u < y !== v < y) t.push([mix(c[k][0], c[(k + 1) % 4][0], (y - u) / (v - u)), mix(c[k][1], c[(k + 1) % 4][1], (y - u) / (v - u))])
          }
          if (t.length === 2 && bruit(x * 0.11 + 7, z * 0.11) > 0.36) l.push({ a: t[0], b: t[1] })
        }
      }
  }
  // un muret ne tient pas tout seul au milieu d'un pré : on ne garde que ceux qui en prolongent un autre
  const cle = ([x, z]: P2) => `${Math.round(x * 20)}/${Math.round(z * 20)}`
  const bouts = new Map<string, number>()
  for (const { a, b } of l) for (const p of [a, b]) bouts.set(cle(p), (bouts.get(cle(p)) ?? 0) + 1)
  return (gradins = l.filter(({ a, b }) => bouts.get(cle(a))! + bouts.get(cle(b))! > 2))
}

// ── Le plan des cultures ─────────────────────────────────────────────────────

/** côté du pays peint, en unités ; r les blés, g la terre nue, b l'ombre sous les arbres */
export const PAYS_U = 520
export const PAYS_PX = 1024
export function peindrePays(arbres: readonly P2[]): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = PAYS_PX
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, PAYS_PX, PAYS_PX)
  const k = PAYS_PX / PAYS_U
  g.setTransform(k, 0, 0, k, PAYS_PX / 2, PAYS_PX / 2)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = g.lineJoin = 'round'
  const rvb = (r: number, v: number, b: number) => `rgb(${r | 0},${v | 0},${b | 0})`
  const R = alea(97)
  for (const q of parcellaire()) {
    const [r, v] = ({ ble: [170, 0], olive: [0, 74], vigne: [0, 50], labour: [0, 176], pre: [0, 0], figue: [0, 60] } as const)[q.c]
    if (q.c === 'pre') continue
    g.beginPath()
    q.p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
    g.closePath()
    g.fillStyle = rvb(r * q.ton, v * q.ton, 0)
    g.fill()
    // les rangs, larges assez pour qu'on les lise du ciel
    const n = Math.round(cotes(q)[1] / (q.c === 'vigne' ? 2.1 : q.c === 'olive' ? 5.6 : 1.7))
    g.lineWidth = q.c === 'olive' ? 1.6 : 0.8
    for (let i = 0; i < n; i++) {
      const s = 0.6 + R() * 0.4
      g.strokeStyle = q.c === 'ble' ? rvb(66 * s, 10 * s, 0) : q.c === 'vigne' ? rvb(0, 96 * s, 0) : q.c === 'olive' ? rvb(20 * s, 34 * s, 0) : rvb(0, 62 * s, 22 * s)
      g.beginPath()
      g.moveTo(...dans(q, 0.02, (i + 0.5) / n))
      g.lineTo(...dans(q, 0.98, (i + 0.5) / n))
      g.stroke()
    }
  }
  // les grèves du fleuve, blondes entre l'herbe et l'eau
  g.strokeStyle = rvb(0, 235, 0)
  const cours = scamandre()
  for (let i = 1; i < cours.length; i++) {
    g.lineWidth = 2 * (cours[i].l + 1.2 + 1.6 * bruit(i * 0.37, 4))
    g.beginPath()
    g.moveTo(cours[i - 1].x, cours[i - 1].z)
    g.lineTo(cours[i].x, cours[i].z)
    g.stroke()
  }
  // le pied des murets reste en friche, et chaque gradin a sa bande de terre
  g.strokeStyle = rvb(0, 90, 0)
  g.lineWidth = 1.9
  g.beginPath()
  for (const { a, b } of terrasses()) {
    g.moveTo(...a)
    g.lineTo(...b)
  }
  g.stroke()
  for (const [t, l, v] of [[3.4, 0.34, 0], [1.9, 1, 1]] as const)
    for (const p of PISTES) {
      g.strokeStyle = rvb(0, 210 * l, 0)
      g.lineWidth = t + v * 0.3
      g.beginPath()
      g.moveTo(...p[0])
      for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)
      g.lineTo(...p[p.length - 1])
      g.stroke()
    }
  const rond = (x: number, z: number, r: number, s: string) => {
    const f = g.createRadialGradient(x, z, 0, x, z, r)
    f.addColorStop(0, s)
    f.addColorStop(0.55, s)
    f.addColorStop(1, '#000')
    g.fillStyle = f
    g.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  for (const [x, z] of [HAMEAUX.levant, HAMEAUX.fleuve]) rond(x, z, 15, rvb(0, 150, 0))
  rond(...SANCTUAIRE, 10, rvb(0, 130, 0))
  rond(...GUET, 7, rvb(0, 150, 0))
  // le soleil est au sud : l'ombre d'un arbre glisse au nord de son pied
  g.fillStyle = rvb(0, 0, 150)
  g.beginPath()
  for (const [x, z] of arbres) {
    g.moveTo(x + 1.9, z - 0.5)
    g.ellipse(x, z - 0.5, 1.9, 1.7, 0, 0, 7)
  }
  g.fill()
  return c
}

// ── Les arbres d'horizon ─────────────────────────────────────────────────────

/** ceux dont on taille un second modèle, pour quand on ne compte plus leurs feuilles */
export const LOINTAINS = ['cypres', 'olivier', 'chene', 'pin', 'parasol'] as const
export type Lointain = (typeof LOINTAINS)[number]
/** où l'arbre change de modèle ; au palier sobre, deux fois plus près */
export const RELAIS_ARBRE = 55
/** où la forêt peinte dans le sol suffit */
export const PORTEE_ARBRE = 330

/**
 * Une masse au cœur : quelques rameaux ne cachent pas le ciel, elle le cache pour eux.
 * Elle est de leur matière, lue au milieu de la nervure, là où le rameau est plein :
 * même lumière, même jour au travers, et l'on ne voit pas où elle commence.
 */
function coeur(m: Maillage, [x, y, z]: V3, [rx, ry, rz]: V3, t: Teinte, seg = 6): void {
  const base = m.n
  const la = 4
  for (let i = 0; i <= la; i++)
    for (let j = 0; j <= seg; j++) {
      const [p, a] = [(i / la) * Math.PI, ((j % seg) / seg) * Math.PI * 2]
      const k = 0.8 + 0.4 * bruit(i * 1.7 + 3, (j % seg) * 1.9 + y)
      const n: V3 = [Math.sin(p) * Math.cos(a), -Math.cos(p), Math.sin(p) * Math.sin(a)]
      const l = 0.36 + 0.44 * (i / la)
      m.sommet([x + n[0] * rx * k, y + n[1] * ry * k, z + n[2] * rz * k], n, [t[0] * l, t[1] * l, t[2] * l], 0, 0, MAT.FEUILLE)
    }
  for (let i = 0; i < la; i++)
    for (let j = 0; j < seg; j++) {
      const k = base + i * (seg + 1) + j
      m.idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1)
    }
}

/**
 * Le même arbre que celui de plantes.ts, en dix fois moins de sommets : mêmes masses
 * aux mêmes places, des rameaux moins nombreux et plus larges. `mi` : le modèle qui
 * prend le relais à mi-distance ; sinon celui des coteaux, qu'on ne verra que petit.
 */
export function arbreLoin(e: Lointain, saison: Saison3D, mi = false): Maillage {
  const m = new Maillage(211 + LOINTAINS.indexOf(e))
  const ECORCE: Teinte = [112, 92, 72]
  const fut = (p: [number, number, number, number][], t: Teinte = ECORCE) => tronc(m, p, mi ? 5 : 3, 0, t, 1)
  /** `nb` rameaux à mi-distance, un sixième au loin, élargis d'autant */
  const masse = (c: V3, r: V3, nb: number, taille: number, t: V3, o: Parameters<typeof houppier>[6] = {}) =>
    houppier(m, c, r, mi ? nb : Math.max(2, Math.round(nb * 0.16)), taille * (mi ? 1 : 1.9), t, { bouquets: mi ? 2 : 1, ...o })
  if (e === 'cypres') {
    coeur(m, [0, 2.8, 0], [0.3, 2.3, 0.3], [84, 104, 60], 5)
    for (let i = 0; i < 6; i++) {
      const u = i / 5
      const r = 0.5 * Math.pow(Math.sin(Math.PI * (0.18 + u * 0.76)), 0.75) * (1 - u * 0.38)
      masse([0, 0.8 + u * 4.3, 0], [r, 0.62, r], 24 - i * 2, 0.235, [74, 92, 54], { large: 0.5, long: 1.5, monte: 1 })
    }
    masse([0, 5.55, 0], [0.09, 0.36, 0.09], 8, 0.18, [84, 100, 58], { large: 0.45, long: 1.5, monte: 1.5 })
  } else if (e === 'olivier') {
    fut([[0, -0.3, 0, 0.36], [0.08, 0.6, 0.05, 0.22], [-0.1, 1.1, 0.05, 0.16], [-0.5, 1.8, 0, 0.06]], [138, 126, 106])
    if (mi) fut([[-0.06, 0.9, 0.06, 0.13], [0.36, 1.45, 0.1, 0.08], [0.7, 2, 0.12, 0.03]], [138, 126, 106])
    const t: V3 = saison === 'hiver' ? [138, 144, 118] : [152, 158, 118]
    coeur(m, [0, 2.32, 0.04], [1.05, 0.46, 0.95], t)
    for (const [x, y, z, r, k] of [[-0.88, 2.15, 0, 0.72, 0.92], [0.86, 2.12, 0.14, 0.74, 1], [0.08, 2.46, -0.58, 0.7, 1.05], [0, 2.3, 0.68, 0.68, 0.96], [-0.06, 2.72, 0.02, 0.62, 1.12]])
      masse([x, y, z], [r, r * 0.66, r], 26, 0.25, [t[0] * k, t[1] * k, t[2] * k], { large: 0.62, long: 1.35, monte: 0.15, clair: 1.12 })
  } else if (e === 'chene') {
    fut([[0, -0.3, 0, 0.34], [0.06, 0.9, 0.04, 0.2], [0.05, 2.7, 0, 0.09]])
    const nb = saison === 'hiver' ? 9 : 7
    for (let i = 0; i < nb; i++) {
      const a = i * 0.898 + 0.25
      const y = 1.3 + (i % 3) * 0.42
      const l = 1.2 + (i % 4) * 0.12
      const b: V3 = [Math.cos(a) * l, y + 1.12, Math.sin(a) * l]
      if (saison === 'hiver' || mi) fut([[0.05, y, 0.02, 0.09], [Math.cos(a) * l * 0.5, y + 0.3, Math.sin(a) * l * 0.5, 0.06], [...b, 0.015]])
      if (saison === 'hiver') {
        for (const c of [-0.7, 0.6]) fut([[Math.cos(a) * l * 0.55, y + 0.4, Math.sin(a) * l * 0.55, 0.04], [Math.cos(a + c) * l * 1.1, y + 1.55, Math.sin(a + c) * l * 1.1, 0.008]])
        continue
      }
      const t: V3 = saison === 'automne' ? (i % 3 === 1 ? [152, 78, 44] : [172, 112, 52]) : saison === 'printemps' ? [124, 142, 74] : [108, 122, 66]
      const k = 0.88 + (i % 4) * 0.08
      masse([b[0] * 0.95, b[1] - 0.05, b[2] * 0.95], [0.9, 0.6, 0.9], 24, 0.29, [t[0] * k, t[1] * k, t[2] * k], { large: 0.85, long: 1.1 })
      if (!i) {
        coeur(m, [0.05, 2.75, 0], [1.25, 0.8, 1.25], t)
        masse([0.05, 3.72, 0], [0.88, 0.6, 0.88], 28, 0.29, t, { large: 0.85, long: 1.1 })
      }
    }
  } else if (e === 'pin') {
    fut([[0, -0.3, 0, 0.24], [0.05, 2, 0.03, 0.13], [0.06, 4.7, 0, 0.02]], [122, 88, 64])
    coeur(m, [0.06, 2.5, 0], [0.56, 1.5, 0.56], [84, 102, 62], 5)
    const nb = mi ? 12 : 9
    for (let i = 0; i < nb; i++) {
      const u = i / (nb - 1)
      const a = i * 2.39996
      const l = 1.3 - u * 1.02
      masse([0.06 + Math.cos(a) * l * 0.6, 1.3 + u * 3.2, Math.sin(a) * l * 0.6], [0.34 + l * 0.32, 0.24, 0.34 + l * 0.32], 14, 0.27, [84, 102, 62], { large: 0.46, long: 1.25, monte: 0.32 })
    }
    masse([0.08, 4.75, 0], [0.2, 0.42, 0.2], 10, 0.22, [92, 110, 66], { large: 0.42, long: 1.3, monte: 0.9 })
  } else {
    fut([[0.03, -0.3, 0, 0.26], [0.25, 1.5, 0.04, 0.16], [0.22, 2.9, 0.06, 0.14], [0.31, 3.7, 0, 0.1]], [134, 96, 70])
    coeur(m, [0.32, 4.66, 0], [1.45, 0.17, 1.45], [98, 116, 62])
    for (let i = 0; i < 9; i++) {
      const a = i * 0.898 + 0.15
      const l = i < 7 ? 1.5 : 0.4
      const b: V3 = [0.32 + Math.cos(a) * l, 4.55 + (i > 6 ? 0.3 : 0), Math.sin(a) * l]
      if (i < 7 && (mi || i % 2)) fut([[0.31, 3.6, 0, 0.09], [0.32 + Math.cos(a) * l * 0.5, 4.02, Math.sin(a) * l * 0.5, 0.06], [...b, 0.02]], [122, 88, 64])
      masse([b[0], b[1] + 0.14, b[2]], [0.74, 0.3, 0.74], 20, 0.27, [98, 116, 62], { large: 0.46, long: 1.2, monte: 0.45 })
    }
  }
  return m
}

// ── Les semis ────────────────────────────────────────────────────────────────

export interface Verdure {
  /** les arbres de la plaine et des premiers coteaux : ils ont leurs deux modèles */
  semis: Record<string, Float32Array>
  /** ceux qu'on ne verra jamais de près, sous le nom de leur seul modèle léger */
  loin: Record<Lointain, Float32Array>
  /** leurs pieds, pour l'ombre peinte */
  pieds: P2[]
}
/** au-delà, on ne marche plus : le modèle léger suffit */
const PROMENADE = 158
export const nomLoin = (e: Lointain) => `${e}~~`

/** écarte des champs les arbres venus au hasard, puis plante ceux que des mains ont mis là */
export const reboiser = (venus: Record<string, Float32Array>): Verdure => dUnTrait(reboiserPeuAPeu(venus))
export function* reboiserPeuAPeu(venus: Record<string, Float32Array>): Generator<void, Verdure> {
  const R = alea(2903)
  const champs = parcellaire()
  const cultive = (x: number, z: number, marge: number) => champs.some((q) => dedans(q, x, z, marge))
  const pieds: P2[] = []
  const semis: Record<string, Float32Array> = { ...venus }
  const arbres = [...LOINTAINS, 'figuier', 'grenadier', 'buisson', 'rocher', 'laurier'] as Essence[]
  for (const e of arbres) {
    const v = semis[e]
    if (!v) continue
    const l: number[] = []
    for (let i = 0; i < v.length; i += 12) {
      const [x, z] = [v[i], v[i + 2]]
      if (Math.hypot(x, z) > DE) {
        const f = versFleuve(x, z)
        if (f.d < f.l + 2 || cultive(x, z, 0.6) || versPiste(x, z) < 2.4 || bati(x, z)) continue
        pieds.push([x, z])
      }
      for (let k = 0; k < 12; k++) l.push(v[i + k])
    }
    semis[e] = new Float32Array(l)
    yield
  }
  const plus: Record<string, number[]> = {}
  const loin = Object.fromEntries(LOINTAINS.map((e) => [e, [] as number[]])) as Record<Lointain, number[]>
  const pris = new Set<number>()
  const planter = (e: Essence, x: number, z: number, k: number, serre = 2.6): boolean => {
    const c = Math.floor(x / serre) * 4096 + Math.floor(z / serre)
    if (pris.has(c) || auLarge(x, z) > -5) return false
    pris.add(c)
    const v = [x, lit(x, z) - 0.05, z, R() * 6.28, 1, 1, 1, k, R() * 6.28, 0, 0, 0]
    if (Math.hypot(x, z) > PROMENADE && e in loin) loin[e as Lointain].push(...v)
    else (plus[e] ??= []).push(...v)
    pieds.push([x, z])
    return true
  }
  const libre = (x: number, z: number, marge = 1) => {
    if (Math.hypot(x, z) < DE + 2 || versPiste(x, z) < 1.8 + marge || bati(x, z, marge)) return false
    const f = versFleuve(x, z)
    return f.d > f.l + 1.6 && !cultive(x, z, marge)
  }
  // les vergers, au cordeau
  for (const q of champs) {
    if (q.c !== 'olive' && q.c !== 'figue') continue
    const [w, d] = cotes(q)
    const [nu, nv] = [Math.max(2, Math.round(w / 5)), Math.max(2, Math.round(d / 5.6))]
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        if (R() < 0.07) continue
        const [x, z] = dans(q, (i + 0.5) / nu, (j + 0.5) / nv)
        planter('olivier', x + (R() - 0.5) * 0.7, z + (R() - 0.5) * 0.7, 0.78 + R() * 0.3, 1.5)
      }
  }
  yield
  // sur les gradins, un arbre au-dessus de chaque muret
  for (const { a, b } of terrasses()) {
    if (R() < 0.52) continue
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const g = [lit(x + 1, z) - lit(x - 1, z), lit(x, z + 1) - lit(x, z - 1)]
    const n = Math.hypot(g[0], g[1]) || 1
    const [px, pz] = [x + (g[0] / n) * 2, z + (g[1] / n) * 2]
    if (!bati(px, pz, -2) && versPiste(px, pz) > 2.4) planter(R() < 0.86 ? 'olivier' : 'cypres', px, pz, 0.72 + R() * 0.3, 4.2)
  }
  // les bois : le pin tient le nord et la hauteur, le chêne le reste
  const pas = 4
  for (let x = -260; x < 290; x += pas) {
    if (x % 60 === 0) yield
    for (let z = -290; z < 230; z += pas) {
      const [px, pz] = [x + R() * pas, z + R() * pas]
      const r = Math.hypot(px, pz)
      const q = R()
      const s = R()
      if (r < 104 || r > 262 || auLarge(px, pz) > -9) continue
      const h = lit(px, pz)
      // au bord du regard, la forêt peinte prend le relais
      const dru = q / mix(0.92, 0.5, lisse(180, 262, r))
      // la pente ne peut qu'éclaircir un bois : on ne la mesure que là où il y en a un
      const bois = dru <= foret(px, pz, h, 0) && dru <= foret(px, pz, h, Math.hypot(lit(px + 1.5, pz) - h, lit(px, pz + 1.5) - h) / 1.5)
      if (!bois || !libre(px, pz, 1.4)) {
        // hors des bois, un arbre de loin en loin : un pré nu n'existe pas
        if (q > 0.965 && libre(px, pz, 2)) planter(s < 0.4 ? 'olivier' : s < 0.7 ? 'chene' : s < 0.85 ? 'cypres' : 'parasol', px, pz, 0.85 + R() * 0.4, 3)
        continue
      }
      const nord = lisse(0, 0.7, -pz / r) * 0.55 + lisse(8, 24, h) * 0.4
      planter(s < nord ? 'pin' : s < 0.94 ? 'chene' : 'cypres', px, pz, 0.82 + R() * 0.55, 2.6)
    }
  }
  yield
  // la ripisylve : le fleuve se devine à ses arbres
  for (const p of scamandre())
    for (const c of [-1, 1]) {
      if (bruit(p.x * 0.05 + c * 9, p.z * 0.05) < 0.4 || R() < 0.3) continue
      const e = c * (p.l + 2.2 + R() * 2.6)
      const [x, z] = [p.x - p.dz * e, p.z + p.dx * e]
      if (Math.hypot(x, z) > DE + 4 && versPiste(x, z) > 2) planter(R() < 0.62 ? 'chene' : R() < 0.6 ? 'olivier' : 'cypres', x, z, 0.8 + R() * 0.4, 3)
    }
  // les cyprès jalonnent la route du hameau et montent au temple
  for (const [i, pas2, e] of [[0, 7.5, 3], [1, 6.5, 2.6], [5, 13, 2.8]] as const) {
    const l = PISTES[i]
    for (let k = 0; k < l.length - 1; k++) {
      const [ux, uz] = [l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]]
      const n = Math.hypot(ux, uz)
      for (let s = pas2 / 2; s < n; s += pas2)
        for (const c of [-1, 1]) {
          if (R() < 0.22) continue
          const [x, z] = [l[k][0] + (ux * s) / n - (uz / n) * e * c, l[k][1] + (uz * s) / n + (ux / n) * e * c]
          if (Math.hypot(x, z) > DE + 5 && !bati(x, z, -3)) planter('cypres', x, z, 0.8 + R() * 0.35, 1.6)
        }
    }
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 0.483 + 0.2
    if (Math.abs(Math.atan2(Math.sin(a - 2.6), Math.cos(a - 2.6))) > 0.5) planter('cypres', SANCTUAIRE[0] + Math.cos(a) * 8.6, SANCTUAIRE[1] + Math.sin(a) * 7.8, 0.85 + R() * 0.35, 1.2)
  }
  for (const [x, z, , n] of [[...HAMEAUX.levant, 12], [...HAMEAUX.fleuve, 10]] as const)
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.7
      const r = 9 + R() * 7
      planter(i % 3 ? 'olivier' : 'cypres', x + Math.cos(a) * r, z + Math.sin(a) * r, 0.8 + R() * 0.4, 1.6)
    }
  for (const [e, l] of Object.entries(plus)) {
    const v = semis[e] ?? new Float32Array(0)
    const t = new Float32Array(v.length + l.length)
    t.set(v)
    t.set(l, v.length)
    semis[e] = t
  }
  return { semis, loin: Object.fromEntries(LOINTAINS.map((e) => [e, new Float32Array(loin[e])])) as Record<Lointain, Float32Array>, pieds }
}

// ── Ce que des mains ont bâti ────────────────────────────────────────────────

const PIERRE: Teinte = [152, 150, 138]
/** un tronçon de muret, sans dessous ni bouts ; `cote` : une seule face, celle d'aval, l'autre tient la terre */
function muret(m: Maillage, a: P2, b: P2, h: number, l: number, t: Teinte): void {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (d < 0.2) return
  const [nx, nz] = [(-(b[1] - a[1]) / d) * l, ((b[0] - a[0]) / d) * l]
  const [ya, yb] = [lit(...a), lit(...b)]
  const p = (q: P2, s: number, y: number): V3 => [q[0] + nx * s, y, q[1] + nz * s]
  const [ha, hb] = [ya + h * (0.8 + 0.4 * bruit(a[0] * 0.9, a[1] * 0.9)), yb + h * (0.8 + 0.4 * bruit(b[0] * 0.9, b[1] * 0.9))]
  m.quad(p(a, 1, ya - 0.8), p(b, 1, yb - 0.8), p(b, 0.8, hb), p(a, 0.8, ha), MAT.MOELLON, t)
  m.quad(p(b, -1, yb - 0.8), p(a, -1, ya - 0.8), p(a, -0.8, ha), p(b, -0.8, hb), MAT.MOELLON, t)
  m.quad(p(a, 0.8, ha), p(b, 0.8, hb), p(b, -0.8, hb), p(a, -0.8, ha), MAT.MOELLON, [t[0] * 1.08, t[1] * 1.08, t[2] * 1.06])
}

function maison(m: Maillage, w: number, d: number, h: number, t: Teinte, tt: Teinte, R: () => number): void {
  const pose = (x: number, y: number, larg: number, haut: number, mat: number, c: Teinte) => m.quad([x - larg / 2, y, d / 2 + 0.05], [x + larg / 2, y, d / 2 + 0.05], [x + larg / 2, y + haut, d / 2 + 0.05], [x - larg / 2, y + haut, d / 2 + 0.05], mat, c)
  m.boite(0, -2.5, 0, w, h + 2.5, d, MAT.ENDUIT, t)
  m.toit(0, h, 0, w, d, d * 0.3, MAT.TUILE, tt, t, MAT.ENDUIT, 0.4)
  pose(-w * 0.12, 0, 0.95, 1.8, MAT.BOIS, C.boisSombre)
  for (const x of [-0.36, 0.2, 0.38]) if (R() < 0.8) pose(w * x, h > 3.4 && R() < 0.6 ? h - 1.15 : 1.15, 0.55, 0.65, MAT.FENETRE, [60, 48, 38])
  m.dans(0, 0, 0, Math.PI, () => {
    for (const x of [-0.3, 0.25]) pose(w * x, h - 1.2, 0.5, 0.6, MAT.FENETRE, [60, 48, 38])
  })
  if (h > 4 || R() < 0.6) m.boite(w * 0.3, h + d * 0.1, -d * 0.14, 0.6, 1.5, 0.6, MAT.ENDUIT, t)
}

/** les cheminées des grandes maisons : on y cuit le pain, et cela se voit de la ville */
export const FOYERS: V3[] = []

/** quelques maisons chaulées serrées autour d'une aire, chacune à sa marche sur la pente */
function hameau(m: Maillage, x: number, z: number, lacet: number, plan: readonly (readonly [number, number, number, number, number, number])[], graine: number): void {
  const R = alea(graine)
  for (const [dx, dz, a, w, d, h] of plan) {
    const [c, s] = [Math.cos(lacet), Math.sin(lacet)]
    const [px, pz] = [x + dx * c + dz * s, z - dx * s + dz * c]
    if (h > 4) {
      const [k, q] = [Math.cos(lacet + a), Math.sin(lacet + a)]
      FOYERS.push([px + w * 0.3 * k - d * 0.14 * q, lit(px, pz) + h + d * 0.1 + 1.7, pz - w * 0.3 * q - d * 0.14 * k])
    }
    const chaux = 0.94 + R() * 0.1
    const tuile = 0.9 + R() * 0.25
    m.usure = 0.7 + R() * 0.3
    m.dans(px, lit(px, pz) + 0.1, pz, lacet + a, () => {
      maison(m, w, d, h, [Math.min(255, 236 * chaux), 226 * chaux, 206 * chaux], [C.toit[0] * tuile, C.toit[1] * tuile, C.toit[2] * tuile], R)
      if (w > 5.4) m.dans(w * 0.5 + 1.2, -0.1, -0.3, 0, () => maison(m, 2.6, d * 0.72, h * 0.62, [Math.min(255, 230 * chaux), 218 * chaux, 194 * chaux], C.toitSombre, R))
    })
  }
}

/** le petit temple de la crête : quatre colonnes de face, six de côté, un toit de tuiles pâles */
function sanctuaire(m: Maillage): void {
  const [x, z] = SANCTUAIRE
  const y = lit(x, z) + 0.2
  const B: Teinte = [226, 218, 200]
  m.dans(x, y, z, 1.1, () => {
    for (const [i, q] of [0.9, 0.45, 0].entries()) m.boite(0, i * 0.32 - (i ? 0 : 3), 0, 6.6 + q, i ? 0.32 : 3.32, 9.4 + q, MAT.MARBRE, B)
    const [h, s] = [3.7, 0.96]
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        if (i > 0 && i < 5 && j > 0 && j < 3) continue
        const [cx, cz] = [(j - 1.5) * 1.86, (i - 2.5) * 1.68]
        m.tour(cx, s, cz, [[0.34, 0], [0.27, h - 0.35], [0.42, h - 0.12], [0.42, h]], 8, MAT.MARBRE, B)
      }
    m.boite(0, s, 0, 3.6, h, 5.6, MAT.MARBRE, [206, 196, 176])
    m.boite(0, s + h, 0, 6.3, 0.95, 9.1, MAT.MARBRE, B, true)
    m.boite(0, s + h + 0.42, 0, 6.36, 0.2, 9.16, MAT.UNI, [92, 116, 146])
    m.dans(0, 0, 0, Math.PI / 2, () => m.toit(0, s + h + 0.95, 0, 9.1, 6.3, 1.5, MAT.TUILE, [182, 112, 82], B, MAT.MARBRE, 0.3))
  })
}

/** la tour de guet : un fût de grosses pierres, des créneaux, un feu tout prêt sous son abri */
function guet(m: Maillage): void {
  const [x, z] = GUET
  const t: Teinte = [188, 172, 140]
  m.dans(x, lit(x, z), z, 0.4, () => {
    const p = (k: number, y: number): V3[] => [[-k, y, k], [k, y, k], [k, y, -k], [-k, y, -k]]
    const [b, h] = [p(2.2, -3), p(1.7, 8.2)]
    for (let i = 0; i < 4; i++) m.quad(b[i], b[(i + 1) % 4], h[(i + 1) % 4], h[i], MAT.PIERRE, t, i * 3)
    m.boite(0, 8.2, 0, 4.1, 0.45, 4.1, MAT.PIERRE, [204, 188, 156], true)
    for (let i = 0; i < 4; i++)
      m.dans(0, 8.65, 0, (i * Math.PI) / 2, () => {
        m.boite(0, 0, 1.85, 4, 0.55, 0.36, MAT.PIERRE, t)
        for (const k of [-1.7, -0.57, 0.57, 1.7]) m.boite(k, 0.55, 1.85, 0.62, 0.6, 0.36, MAT.PIERRE, t)
        m.quad([-0.3, -2.4, 1.86], [0.3, -2.4, 1.86], [0.3, -1.2, 1.84], [-0.3, -1.2, 1.84], MAT.FENETRE, [50, 40, 32])
      })
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.poutre([i * 1.3, 8.6, j * 1.3], [i * 1.3, 11, j * 1.3], 0.12, MAT.BOIS, C.boisSombre, 4)
    m.pavillon(0, 11, 0, 3, 3, 1.3, MAT.TUILE, C.toit, 0.45)
    // l'enclos des guetteurs, à son pied
    m.boite(3.6, -2, 0.6, 3.4, 4.3, 2.8, MAT.MOELLON, PIERRE)
    m.toit(3.6, 2.3, 0.6, 3.4, 2.8, 0.8, MAT.TUILE, C.toitSombre, PIERRE, MAT.MOELLON, 0.3)
  })
}

/** tout le bâti de la campagne, en quartiers que la caméra peut écarter d'un bloc */
export function batirCampagne(): Record<string, Maillage> {
  const R = alea(613)
  FOYERS.length = 0
  const l: Record<string, Maillage> = {}
  const chez = (x: number, z: number) => (l[`campagne-${x > 0 ? (z > -8 ? 'sud' : z > -100 && x > 90 ? 'est' : 'nord') : 'nord'}`] ??= new Maillage(77))
  // on bâtit avec les pierres du champ : plus ou moins claires, jamais d'une autre couleur
  const pierre = (): Teinte => {
    const k = 0.86 + R() * 0.22
    return [PIERRE[0] * k, PIERRE[1] * k, PIERRE[2] * k]
  }
  for (const { a, b } of terrasses()) if (!bati((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -4)) muret(chez(...a), a, b, 0.75, 0.24, pierre())
  // autour des champs, un muret sur deux ; ailleurs, le chemin fait la limite
  for (const q of parcellaire())
    for (let i = 0; i < 4; i++) {
      if (R() < (q.c === 'olive' || q.c === 'vigne' ? 0.35 : 0.62)) continue
      const [a, b] = [q.p[i], q.p[(i + 1) % 4]]
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.8)
      const passe = Math.floor(R() * n)
      for (let k = 0; k < n; k++) {
        const [u, v] = [k / n, (k + 1) / n]
        const [c, d]: P2[] = [[mix(a[0], b[0], u), mix(a[1], b[1], u)], [mix(a[0], b[0], v), mix(a[1], b[1], v)]]
        if (k === passe || R() < 0.05 || versPiste(...c) < 2.2) continue
        muret(chez(...c), c, d, 0.6, 0.22, pierre())
      }
    }
  hameau(chez(HAMEAUX.levant[0], HAMEAUX.levant[1]), HAMEAUX.levant[0], HAMEAUX.levant[1], -1.45, [
    [-7, 3, 0.1, 6, 4.4, 4.4], [0.5, 5.5, -0.15, 4.8, 4, 2.9], [7, 2.5, 0.3, 5.6, 4.2, 4.2], [-3, -3.5, 0.25, 5.2, 4.2, 3], [4, -4.5, -0.1, 6.4, 4.6, 4.8], [10.5, -5, 0.5, 4.4, 3.8, 2.8], [-10.5, -4.5, -0.35, 4.6, 4, 2.9], [0, -10, 0.1, 5, 4, 3.2],
  ], 8)
  hameau(chez(HAMEAUX.fleuve[0], HAMEAUX.fleuve[1]), HAMEAUX.fleuve[0], HAMEAUX.fleuve[1], -0.12, [
    [-6, 2, 0.2, 5.6, 4.2, 4.2], [1, 4, -0.1, 4.6, 3.8, 2.8], [7.5, 0.5, -0.4, 5, 4, 3], [-1.5, -4.5, 0.1, 6, 4.4, 4.5], [5.5, -6, 0.3, 4.4, 3.8, 2.9], [-9, -5, 0.45, 4.6, 3.8, 2.8],
  ], 15)
  sanctuaire(chez(...SANCTUAIRE))
  guet(chez(...GUET))
  return l
}
