import { alea } from '../components/map/art'
import { borne, lisse, mix } from './maths'

/*
 * ═══════════════════════════ LE RELIEF LOINTAIN ═══════════════════════════
 *
 * Au-delà de la plaine que l'on foule, la Troade : coteaux cultivés, piémont
 * boisé, l'Ida et ses contreforts, d'autres chaînes derrière. Un bruit seul ne
 * fait que des bosses molles ; une montagne se reconnaît à ses ARÊTES. On les
 * trace donc une à une, avec leurs éperons, et le relief en descend de part et
 * d'autre : là où deux versants se croisent naît une ravine.
 *
 * Tout s'annule en deçà de `DE` : le relief où l'on joue ne sait rien de ceci.
 */

/** où commence le lointain, et où le maillage de la plaine passe la main à celui de l'horizon */
export const DE = 90
export const JONCTION = 100

/**
 * Le bruit de maths.ts, écrit d'un trait : l'horizon en demande un million au
 * lancement. Il est lu de biais, chaque fois d'un autre : ses mailles sont droites,
 * et une crête qui les suit trahit la machine.
 */
function grain(x: number, z: number, biais = 0.6): number {
  const c = Math.cos(biais)
  const s = Math.sin(biais)
  const px = x * c - z * s + 913.7
  const py = x * s + z * c + 547.3
  const xi = Math.floor(px)
  const yi = Math.floor(py)
  const u0 = px - xi
  const v0 = py - yi
  const u = u0 * u0 * (3 - 2 * u0)
  const v = v0 * v0 * (3 - 2 * v0)
  const a = Math.imul(xi, 374761393)
  const b = Math.imul(yi, 668265263)
  const a1 = (a + 374761393) | 0
  const b1 = (b + 668265263) | 0
  const h = (q: number) => {
    q = Math.imul(q ^ (q >>> 13), 1274126177)
    return ((q ^ (q >>> 16)) >>> 0) / 4294967296
  }
  const h0 = h((a + b) | 0)
  const h1 = h((a + b1) | 0)
  const x0 = h0 + (h((a1 + b) | 0) - h0) * u
  return x0 + (h1 + (h((a1 + b1) | 0) - h1) * u - x0) * v
}
/** trois octaves : assez pour bousculer une ligne ou découper un bois */
const flou = (x: number, z: number) => 0.571 * grain(x, z, 0.5) + 0.286 * grain(x * 2.03, z * 2.03, 1.3) + 0.143 * grain(x * 4.1, z * 4.1, 2.2)
const crete = (x: number, z: number, biais: number) => 1 - Math.abs(grain(x, z, biais) * 2 - 1)

type P3 = readonly [x: number, z: number, h: number]
interface Arete {
  ax: number
  az: number
  ah: number
  bx: number
  bz: number
  bh: number
  /** combien d'unités il faut s'écarter pour en descendre une */
  k: number
}

/** les faîtes : l'Ida et le Gargaros, point culminant ; la chaîne qui passe derrière ; les monts du levant */
const IDA: P3[] = [[-236, -246, 24], [-204, -290, 46], [-158, -312, 66], [-112, -326, 60], [-72, -322, 92], [-32, -330, 117], [-6, -344, 98], [30, -334, 82], [66, -348, 91], [104, -336, 64], [146, -346, 70], [190, -322, 50], [236, -306, 40]]
const DERRIERE: P3[] = [[-330, -470, 60], [-262, -506, 92], [-190, -540, 84], [-120, -556, 104], [-40, -590, 96], [44, -566, 118], [120, -560, 96], [196, -540, 122], [268, -500, 100], [330, -470, 108], [390, -410, 78]]
const LEVANT: P3[] = [[286, -330, 42], [334, -276, 60], [372, -214, 52], [418, -166, 76], [446, -104, 62], [474, -42, 74], [486, 26, 54], [512, 92, 60], [494, 160, 40], [520, 230, 44]]

/** de chaque faîte tombent des éperons, et de chaque éperon des nervures : la montagne prend l'allure d'une feuille */
function ramifier(f: P3[], k: number, versX: number, versZ: number, R: () => number, fin: boolean): Arete[] {
  const l: Arete[] = []
  const poser = (a: P3, b: P3, q: number) => l.push({ ax: a[0], az: a[1], ah: a[2], bx: b[0], bz: b[1], bh: b[2], k: q })
  for (let i = 0; i < f.length - 1; i++) {
    poser(f[i], f[i + 1], k)
    for (const u of fin ? [0.02, 0.5] : [0.25]) {
      const o: P3 = [mix(f[i][0], f[i + 1][0], u), mix(f[i][1], f[i + 1][1], u), mix(f[i][2], f[i + 1][2], u)]
      const h = o[2] * (0.86 + R() * 0.24)
      // l'éperon part vers la plaine, jamais tout droit
      let a = Math.atan2(versX - o[0] * 0.35, versZ - o[1] * 0.35) + (R() - 0.5) * 1.1
      let p = o
      const pas = 3
      for (let j = 1; j <= pas; j++) {
        a += (R() - 0.5) * 0.7
        const d = h * 0.42 * (0.85 + R() * 0.3)
        const q: P3 = [p[0] + Math.sin(a) * d, p[1] + Math.cos(a) * d, h * [1, 0.76, 0.5, 0.2][j]]
        poser(p, q, k * 0.8)
        if (fin && j < pas)
          for (const c of [-1, 1]) {
            if (R() < 0.18) continue
            const b = a + c * (0.7 + R() * 0.5)
            const e = h * (0.24 + R() * 0.16)
            poser(q, [q[0] + Math.sin(b) * e, q[1] + Math.cos(b) * e, q[2] * (0.42 + R() * 0.2)], k * 0.62)
          }
        p = q
      }
    }
  }
  return l
}

/** les arêtes rangées par carré de cent unités : un point n'interroge que celles qui peuvent l'atteindre */
const CASE = 90
let aretes: Map<number, Arete[]> | null = null
const cle = (i: number, j: number) => i * 1000 + j
function ranger(): Map<number, Arete[]> {
  const R = alea(1851)
  const m = new Map<number, Arete[]>()
  for (const e of [...ramifier(IDA, 1.42, 0, 60, R, true), ...ramifier(DERRIERE, 1.5, 60, -200, R, false), ...ramifier(LEVANT, 1.6, 60, -20, R, false)]) {
    const p = Math.max(e.ah, e.bh) * e.k + 16
    for (let i = Math.floor((Math.min(e.ax, e.bx) - p) / CASE); i <= Math.floor((Math.max(e.ax, e.bx) + p) / CASE); i++)
      for (let j = Math.floor((Math.min(e.az, e.bz) - p) / CASE); j <= Math.floor((Math.max(e.az, e.bz) + p) / CASE); j++) {
        const l = m.get(cle(i, j))
        if (l) l.push(e)
        else m.set(cle(i, j), [e])
      }
  }
  return m
}

/** la montagne : hauteur du versant le plus haut au-dessus de ce point */
function versant(x: number, z: number): number {
  const l = (aretes ??= ranger()).get(cle(Math.floor(x / CASE), Math.floor(z / CASE)))
  if (!l) return 0
  let h = 0
  for (const e of l) {
    if (e.ah <= h && e.bh <= h) continue
    const ux = e.bx - e.ax
    const uz = e.bz - e.az
    const px = x - e.ax
    const pz = z - e.az
    const t = borne((px * ux + pz * uz) / (ux * ux + uz * uz), 0, 1)
    const f = e.ah + (e.bh - e.ah) * t
    if (f <= h) continue
    const dx = px - ux * t
    const dz = pz - uz * t
    const p = f * e.k
    const d = dx * dx + dz * dz
    if (d >= p * p) continue
    // une cime en pointe d'aiguille n'existe pas : le faîte est un dos étroit
    const s = Math.sqrt(d / (p * p) + 0.0025) - 0.05
    const v = f * (1 - s) * Math.sqrt(1 - s * 0.75)
    if (v > h) h = v
  }
  return h
}

/** ce que le lointain ajoute au sol ; nul en deçà de `DE` */
export function lointain(x: number, z: number, r: number): number {
  if (r <= DE) return 0
  const nord = lisse(-0.05, 0.62, -z / r + (grain(x * 0.01, z * 0.01) - 0.5) * 0.3)
  // le piémont : des croupes, plus hautes au nord
  let cr = 0
  let a = 0.55
  let [px, pz] = [x * 0.0088 + 3.3, z * 0.0088]
  for (let i = 0; i < 4; i++) {
    const n = crete(px, pz, 0.4 + i * 0.9)
    cr += n * n * a
    a *= 0.45
    px = px * 2.05 + 7
    pz = pz * 2.05 + 3
  }
  let h = lisse(100, 290, r) * (nord * cr * 34 + (1 - nord) * cr * 25)
  // les coteaux que l'on cultive, posés là où l'on veut les voir
  for (const [bx, bz, bh, bl] of BUTTES) {
    const d = ((x - bx) ** 2 + (z - bz) ** 2) / (bl * bl)
    // le dos est large, le pied s'étale en croupes : une cloche parfaite serait un tas de sable
    if (d < 4) h += bh * (1 - d / 4) ** 2 * (0.72 + 0.56 * crete(x * 0.022, z * 0.022, 0.9)) * lisse(DE, DE + 26, r)
  }
  if (r > 190) {
    // les lignes tracées au cordeau ne trompent personne : le terrain les bouscule
    const [wx, wz] = [x + (flou(x * 0.021, z * 0.021 + 40) - 0.5) * 36, z + (flou(x * 0.021 + 70, z * 0.021) - 0.5) * 36]
    const v = versant(wx, wz) * lisse(190, 235, r)
    if (v > 0) {
      const f = Math.min(1, v / 46)
      let m = v + f * ((crete(x * 0.036, z * 0.036, 0.7) - 0.5) * 12 + (crete(x * 0.083, z * 0.083, 1.9) - 0.5) * 8 + (crete(x * 0.19, z * 0.19, 2.7) - 0.5) * 3.4)
      // les bancs de calcaire : une vire, puis une paroi
      const q = m / 12.5 + grain(x * 0.02, z * 0.02, 1.1) * 1.4
      const b = lisse(0.5, 0.66, grain(x * 0.024, z * 0.024, 2.1)) * lisse(18, 34, v)
      m += (Math.floor(q) + lisse(0.52, 0.98, q - Math.floor(q)) - q) * 12.5 * b * 0.55
      h = h * (1 - lisse(8, 44, v) * 0.72) + m
    }
  }
  // tout au fond, des cimes que la brume a déjà presque prises
  if (r > 640) h += lisse(660, 860, r) * (0.45 + 0.55 * nord) * (crete(x * 0.0042, z * 0.0042, 1.1) ** 2 * 120 + crete(x * 0.011, z * 0.011, 2) * 34)
  return h
}

/** buttes et coteaux : centre, hauteur, demi-largeur */
export const BUTTES: readonly (readonly [number, number, number, number])[] = [
  [184, -44, 11, 34], // le hameau du levant
  [168, 54, 12, 25], // la crête du petit temple
  [150, -128, 13, 25], // la tour de guet
  [-6, -206, 10, 30], // le hameau de la rivière
  [110, 122, 7, 26],
  [40, -214, 9, 26],
]

// ── Le Scamandre ─────────────────────────────────────────────────────────────

/** il sort du piémont, hésite dans la plaine et gagne la mer au couchant ; troisième terme, la cote de l'eau */
const COURS: P3[] = [[142, -262, 13], [112, -226, 9.5], [92, -196, 7], [96, -166, 5], [66, -146, 3.8], [32, -160, 3], [2, -138, 2.4], [-26, -148, 2], [-50, -122, 1.5], [-80, -132, 1.1], [-100, -104, 0.6], [-130, -108, 0.1], [-146, -82, -0.4], [-176, -92, -0.62]]
export interface Onde {
  x: number
  z: number
  y: number
  /** direction du courant, normée */
  dx: number
  dz: number
  /** demi-largeur */
  l: number
}
let onde: Onde[] | null = null
export function scamandre(): Onde[] {
  if (onde) return onde
  const l: Onde[] = []
  const q = (i: number) => COURS[borne(i, 0, COURS.length - 1)]
  const N = 9
  for (let i = 0; i < COURS.length - 1; i++)
    for (let k = 0; k < N; k++) {
      const u = k / N
      const v = [0, 1, 2].map((d) => {
        const [a, b, c, e] = [q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d]]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
      })
      l.push({ x: v[0], z: v[1], y: v[2], dx: 0, dz: 0, l: mix(1.5, 4.4, lisse(0, 0.75, (i + u) / COURS.length)) })
    }
  l.forEach((p, i) => {
    const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]]
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
    p.dx = (b.x - a.x) / d
    p.dz = (b.z - a.z) / d
  })
  return (onde = l)
}
/** à quelle distance coule le fleuve, et à quelle cote ; loin de lui, on ne cherche pas */
interface Rive {
  d: number
  y: number
  l: number
}
const SEC: Rive = { d: 99, y: 0, l: 0 }
/** le dernier point demandé : on évase puis on creuse au même endroit */
let vu: { x: number; z: number; r: Rive } | null = null
export function versFleuve(x: number, z: number): Rive {
  if (z > -52 || z < -300 || x < -215 || x > 180) return SEC
  if (vu && vu.x === x && vu.z === z) return vu.r
  const r = chercher(x, z)
  vu = { x, z, r }
  return r
}
function chercher(x: number, z: number): Rive {
  const l = scamandre()
  let m = 1e9
  let i = 0
  const voir = (k: number) => {
    const q = (l[k].x - x) ** 2 + (l[k].z - z) ** 2
    if (q < m) {
      m = q
      i = k
    }
  }
  for (let k = 0; k < l.length; k += 5) voir(k)
  if (m > 64 ** 2) return SEC
  for (let k = Math.max(0, i - 5), n = Math.min(l.length - 1, i + 5); k <= n; k++) voir(k)
  const o = l[i]
  // perpendiculairement au courant : la berge serait sinon festonnée comme les points du cours
  const [ex, ez] = [x - o.x, z - o.z]
  const s = ex * o.dx + ez * o.dz
  return { d: Math.abs(s) < 5 ? Math.abs(-ex * o.dz + ez * o.dx) : Math.sqrt(m), y: o.y, l: o.l }
}

/** le fleuve a aplani sa vallée… */
export function evaser(h: number, x: number, z: number, r: number): number {
  if (r <= DE + 4) return h
  const f = versFleuve(x, z)
  if (f.d > 46) return h
  return mix(h, f.y + 0.75 + Math.max(0, h - f.y) * 0.12, lisse(46, 12, f.d) * lisse(DE + 4, DE + 12, r))
}
/** … puis creusé son lit, jusque dans la grève : la mer ne le lui rebouche pas */
export function creuser(h: number, x: number, z: number, r: number): number {
  if (r <= DE + 4) return h
  const f = versFleuve(x, z)
  if (f.d > f.l + 1.6) return h
  return Math.min(h, mix(h, f.y - 1.1, lisse(f.l + 1.6, f.l - 1.4, f.d) * lisse(DE + 4, DE + 12, r)))
}

// ── Ce qui pousse au loin ────────────────────────────────────────────────────

/** densité de la forêt, 0..1 : elle monte les versants jusqu'à la limite des arbres et laisse des clairières */
export function foret(x: number, z: number, h: number, pente: number): number {
  const f = flou(x * 0.017, z * 0.017) + (grain(x * 0.06, z * 0.06, 1.7) - 0.5) * 0.16
  const haut = 1 - lisse(34, 52, h + (f - 0.5) * 30)
  return lisse(0.47, 0.57, f + lisse(3, 16, h) * 0.13) * lisse(1.5, 7, h) * haut * lisse(1.5, 0.85, pente)
}
