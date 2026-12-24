import { alea } from '../components/map/alea'
import { MAT, type Maillage, type Teinte } from './maillage'
import { RAMEAUX, type Rameau } from './matieres'
import { borne, cross, mix, norm, sub, type V3 } from './maths'
import type { Essence, Saison3D } from './plantes'

/*
 * ═══════════════════════════ LES ARBRES DU PAYS ═══════════════════════════
 *
 * On ne sculpte pas une boule de feuilles : on dit où l'arbre porte ses masses,
 * et le bois va les chercher. Chaque bout de branche part du bois le plus proche,
 * et l'épaisseur remonte vers la souche avec ce qu'elle nourrit. La ramure est
 * donc crédible sous tous les angles, et l'on voit le ciel entre les masses.
 *
 * Le même arbre se taille deux fois sur la même ramure : de près, des centaines
 * de petits rameaux ; de loin, quelques larges masses qui tombent aux mêmes
 * endroits. L'un se fond dans l'autre sans que la silhouette bouge.
 */

type Noeud4 = [number, number, number, number]
/** une masse de feuillage : centre, puis demi-axes */
type Masse = readonly [number, number, number, number, number, number]

interface Feuillage {
  port: Rameau
  /** rameaux par bout de branche, et leur longueur ; `large` : leur largeur pour une longueur de 1 */
  nb: number
  L: number
  large: number
  /** de loin : la planche, combien par bout de branche, leur taille, et ce qu'il faut de clarté pour rejoindre la planche de près */
  loin: readonly [Rameau, number, number, number]
  teintes: readonly Teinte[]
  /** goût pour le haut, élan vers le dehors, désordre */
  monte: number
  elan?: number
  fou?: number
}
interface Port {
  futs: readonly (readonly Noeud4[])[]
  ecorce: Teinte
  /** profondeur des côtes de l'écorce, leur nombre, leur torsion, et combien les racines s'évasent */
  cotes: readonly [number, number, number, number]
  /** cote sous laquelle rien ne part du tronc */
  depart: number
  masses: readonly Masse[]
  /** bouts de branche par masse */
  bouts: number
  /** rayon d'un bout ; montée des branches ; préférence pour le tronc plutôt que pour la branche voisine */
  brin: number
  courbe: number
  attrait: number
  feuilles?: Feuillage
  /** la ramure nue de l'hiver se finit en brindilles */
  nu?: Teinte
  /** ce qui pend ou s'ouvre au bout des branches */
  fruits?: readonly [Teinte, number, number]
  /** les fleurs, posées au bout des rameaux : teinte, taille, part des bouts fleuris */
  fleurs?: readonly [Teinte, number, number]
}

/** la distance, sans rien allouer : la ramure la demande cent mille fois au lancement */
const ecart = (a: V3, b: V3): number => {
  const x = a[0] - b[0]
  const y = a[1] - b[1]
  const z = a[2] - b[2]
  return Math.sqrt(x * x + y * y + z * z)
}
const dehorsDe = (p: V3, [x, y, z, a, b, c]: Masse): V3 => [(p[0] - x) / a, (p[1] - y) / b, (p[2] - z) / c]

/**
 * Un rameau de l'herbier : planté en `o`, tendu vers `d`, tourné vers `f`. `ep` dit
 * ce qu'il a d'arbre derrière lui (0 au bord, 1 au coeur) : le soleil traverse l'un
 * et pas l'autre. `nor` donne la normale à chaque coin : c'est la masse qu'on
 * éclaire, pas la planche.
 */
export function rameau(m: Maillage, o: V3, d: V3, f: V3, L: number, l: number, port: Rameau, t: Teinte, nor: (p: V3) => V3, ep: number, vent: readonly [number, number] = [110, 190]): void {
  const u = norm(cross(d, f))
  const [ru, rv] = [RAMEAUX.indexOf(port) * 4, Math.round(borne(ep, 0, 1) * 7) * 4]
  const i = m.n
  for (const [s, k] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
    const [a, b] = [L * (k - 0.04), s * l * 0.5]
    const p: V3 = [o[0] + d[0] * a + u[0] * b, o[1] + d[1] * a + u[1] * b, o[2] + d[2] * a + u[2] * b]
    m.sommet(p, nor(p), t, (ru + s) / m.echelle, (rv + k * 2 - 1) / m.echelle, MAT.FEUILLE, vent[k])
  }
  m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
}

/** on affine la ligne d'un fût : un tronc tourne, il ne se plie pas */
function adoucir(p: readonly Noeud4[], fin: number): Noeud4[] {
  const q = (i: number) => p[borne(i, 0, p.length - 1)]
  const l: Noeud4[] = [p[0]]
  for (let i = 0; i < p.length - 1; i++)
    for (let k = 1; k <= fin; k++) {
      const u = k / fin
      l.push([0, 1, 2, 3].map((d) => {
        const [a, b, c, e] = [q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d]]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u)
      }) as Noeud4)
    }
  return l
}

/** un fût qui part d'un autre naît dans son bois : on recule son pied au coeur du premier, et la fourche se soude sans moignon */
function souder(futs: Port['futs']): Port['futs'] {
  return futs.map((f, k) => {
    if (!k || f[0][1] < 0) return f
    let [min, a, b] = [1e9, f[0], f[0]]
    for (const g of futs.slice(0, k)) {
      const l = adoucir(g, 3)
      l.forEach((c, i) => {
        const e = Math.hypot(c[0] - f[0][0], c[1] - f[0][1], c[2] - f[0][2])
        if (e < min) [min, a, b] = [e, c, l[Math.max(0, i - 2)]]
      })
    }
    return [[b[0], b[1], b[2], Math.min(f[0][3], b[3]) * 0.7], [mix(f[0][0], a[0], 0.5), mix(f[0][1], a[1], 0.5), mix(f[0][2], a[2], 0.5), Math.min(f[0][3], a[3] * 0.92)], ...f.slice(1)]
  })
}

/** l'échelle de l'écorce : ses plaques ont la taille d'une main, pas celle d'un homme */
const GRAIN = 1.95
/**
 * Habille d'écorce une ligne de noeuds. Les côtes tournent avec le fût, les
 * racines s'évasent au ras du sol ; le tour tombe juste sur un multiple du motif,
 * et la couture disparaît.
 */
function ecorcer(m: Maillage, l: readonly Noeud4[], seg: number, t: Teinte, [creux, nb, torsion, racines]: readonly [number, number, number, number], ph = 0): void {
  const an: V3[][] = []
  const lon: number[] = [0]
  let u: V3 = [1, 0, 0]
  l.forEach((c, i) => {
    const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]]
    if (i) lon.push(lon[i - 1] + Math.hypot(c[0] - l[i - 1][0], c[1] - l[i - 1][1], c[2] - l[i - 1][2]))
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    // le repère suit la branche sans vriller sur lui-même
    const v = norm(cross(d, Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) > 0.98 ? [0, 0, 1] : u))
    u = cross(v, d)
    const pied = racines * Math.exp(-Math.max(0, c[1]) / 0.17)
    an.push(Array.from({ length: seg }, (_, s): V3 => {
      const w = (s / seg) * Math.PI * 2
      const q = w + torsion * lon[i] + ph
      // les côtes, puis les loupes : là où une branche est tombée, le bois a gonflé
      const cote = Math.abs(Math.sin((q * nb) / 2)) ** 0.7 - 0.62 + 0.35 * Math.sin(q * 2 - lon[i] * 1.7) + 0.6 * Math.sin(lon[i] * 7.3 + ph) * Math.sin(q + lon[i] * 2.9)
      const r = Math.max(0.003, c[3]) * (1 + creux * cote + pied * (0.42 + 0.85 * Math.max(0, Math.cos(q * 2 + 1)) ** 1.5 + 0.3 * Math.max(0, Math.cos(q * 3 - 1))))
      return [c[0] + (u[0] * Math.cos(w) + v[0] * Math.sin(w)) * r, c[1] + (u[1] * Math.cos(w) + v[1] * Math.sin(w)) * r, c[2] + (u[2] * Math.cos(w) + v[2] * Math.sin(w)) * r]
    }))
  })
  const tour = seg > 6 ? Math.max(1, Math.round((l[0][3] * 6.283 * GRAIN) / 1.92)) * 1.92 : l[0][3] * 6.283 * GRAIN
  const base = m.n
  m.fil = 131
  an.forEach((r, i) => {
    for (let s = 0; s <= seg; s++) {
      const k = s % seg
      const n = norm(cross(sub(r[(k + 1) % seg], r[(k + seg - 1) % seg]), sub(an[Math.min(an.length - 1, i + 1)][k], an[Math.max(0, i - 1)][k])))
      const e = Math.hypot(r[k][0] - l[i][0], r[k][1] - l[i][1], r[k][2] - l[i][2]) / Math.max(0.003, l[i][3])
      const f = seg < 7 ? 1 : borne(0.96 + (e - 1) * 1.5, 0.5, 1.22)
      m.sommet(r[k], n, [borne(t[0] * f, 0, 255), borne(t[1] * f, 0, 255), borne(t[2] * f, 0, 255)], (lon[i] * GRAIN + ph) / m.echelle, ((s / seg) * tour) / m.echelle, MAT.BOIS)
    }
  })
  m.fil = 0
  for (let i = 0; i < an.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const j = base + i * (seg + 1) + s
      m.idx.push(j, j + 1, j + seg + 2, j, j + seg + 2, j + seg + 1)
    }
}

interface Bois {
  p: V3
  d: V3
  pere: number
  /** longueur de sève depuis le départ, ce qu'il nourrit, rayon ; `fut` : il appartient au tronc */
  s: number
  charge: number
  r: number
  fut: boolean
}
interface Bout {
  i: number
  masse: Masse
  /** rang de la masse, pour la teinte */
  k: number
}

/** la ramure : du tronc vers chaque point à nourrir, par le plus court bois qui y mène */
function ramifier(o: Port, R: () => number): { bois: Bois[]; bouts: Bout[] } {
  const bois: Bois[] = []
  for (const f of o.futs) {
    const l = adoucir(f, 3)
    // un second fût part du premier quand il le touche
    let pere = -1
    if (bois.length) {
      let min = 0.3
      bois.forEach((b, i) => {
        const e = Math.hypot(b.p[0] - l[0][0], b.p[1] - l[0][1], b.p[2] - l[0][2])
        if (e < min) [min, pere] = [e, i]
      })
    }
    l.forEach((c, i) => {
      const q = l[Math.min(l.length - 1, i + 1)]
      const a = l[Math.max(0, i - 1)]
      bois.push({ p: [c[0], c[1], c[2]], d: norm([q[0] - a[0], q[1] - a[1], q[2] - a[2]]), pere: i ? bois.length - 1 : pere, s: Math.max(0, c[1] - o.depart) * 0.3, charge: 0, r: c[3], fut: true })
    })
  }
  const buts: { p: V3; masse: Masse; k: number; e: number }[] = []
  o.masses.forEach((q, k) => {
    for (let i = 0; i < o.bouts; i++) {
      const h = 1 - (1.7 * (i + 0.5)) / o.bouts
      const a = i * 2.39996 + k * 1.7 + R() * 0.8
      const s = Math.sqrt(Math.max(0, 1 - h * h))
      const e = i % 4 === 3 ? 0.4 : 0.62 + R() * 0.26
      const p: V3 = [q[0] + Math.cos(a) * s * q[3] * e, q[1] + h * q[4] * e, q[2] + Math.sin(a) * s * q[5] * e]
      let pres = 1e9
      for (const b of bois) if (b.p[1] >= o.depart) pres = Math.min(pres, ecart(p, b.p))
      buts.push({ p, masse: q, k, e: pres })
    }
  })
  buts.sort((a, b) => a.e - b.e)
  const bouts: Bout[] = []
  for (const { p, masse, k } of buts) {
    let [min, j] = [1e9, 0]
    for (let i = 0; i < bois.length; i++) {
      const b = bois[i]
      if (b.fut && b.p[1] < o.depart) continue
      const e = ecart(p, b.p)
      // une branche ne fait pas demi-tour pour nourrir un bout
      const dos = b.fut ? 0 : Math.max(0, 0.35 - ((p[0] - b.p[0]) * b.d[0] + (p[1] - b.p[1]) * b.d[1] + (p[2] - b.p[2]) * b.d[2]) / Math.max(e, 1e-3))
      const cout = e * (1 + dos * 1.6) + o.attrait * b.s
      if (cout < min) {
        min = cout
        j = i
      }
    }
    const b = bois[j]
    const v = sub(p, b.p)
    const L = Math.hypot(...v)
    const n = L > 0.95 ? 4 : L > 0.45 ? 3 : 2
    const d = norm([mix(b.d[0], v[0] / L, 0.6), mix(b.d[1], v[1] / L, 0.6) + o.courbe, mix(b.d[2], v[2] / L, 0.6)])
    const c: V3 = [b.p[0] + d[0] * L * 0.5, b.p[1] + d[1] * L * 0.5, b.p[2] + d[2] * L * 0.5]
    let pere = j
    for (let i = 1; i <= n; i++) {
      const u = i / n
      const g = i < n ? L * 0.07 : 0
      const q = [0, 1, 2].map((x) => (1 - u) * (1 - u) * b.p[x] + 2 * u * (1 - u) * c[x] + u * u * p[x] + (R() - 0.5) * g) as V3
      const a = bois[pere].p
      bois.push({ p: q, d: norm(sub(q, a)), pere, s: bois[pere].s + Math.hypot(...sub(q, a)), charge: 0, r: 0, fut: false })
      pere = bois.length - 1
    }
    bouts.push({ i: pere, masse, k })
  }
  for (const { i } of bouts) for (let j = i; j >= 0; j = bois[j].pere) bois[j].charge++
  bois.forEach((b) => {
    if (!b.fut) b.r = Math.min(bois[b.pere].r * (bois[b.pere].fut ? 0.72 : 0.95), o.brin * Math.sqrt(b.charge))
  })
  return { bois, bouts }
}

function dresserBois(m: Maillage, o: Port, bois: Bois[], loin: boolean): void {
  for (const [i, f] of o.futs.entries()) ecorcer(m, adoucir(f, loin ? 1 : 3), loin ? 5 : f[0][3] > 0.2 ? 18 : f[0][3] > 0.09 ? 11 : 8, o.ecorce, loin ? [0, 1, 0, o.cotes[3] * 0.6] : [o.cotes[0], o.cotes[1], o.cotes[2], f[0][1] < 0 ? o.cotes[3] : 0], i * 1.9)
  // une branche suit son plus gros enfant ; les autres en partent
  const fils: number[][] = bois.map(() => [])
  bois.forEach((b, i) => {
    if (!b.fut) fils[b.pere].push(i)
  })
  const suivre = (de: number, i: number) => {
    const p = bois[de]
    const l: Noeud4[] = [[...p.p, Math.min(p.r * 0.8, bois[i].r * 1.5)]]
    for (let j = i; ; ) {
      l.push([...bois[j].p, bois[j].r])
      const s = fils[j].sort((a, b) => bois[b].charge - bois[a].charge)
      if (!s.length) break
      j = s[0]
    }
    const r = bois[i].r
    if (loin && r < o.brin * 1.9) return
    l[l.length - 1][3] *= 0.5
    ecorcer(m, loin ? l.filter((_, k) => k % 2 === 0 || k === l.length - 1) : l, loin ? 3 : r > 0.06 ? 8 : r > 0.03 ? 6 : r > 0.016 ? 4 : 3, o.ecorce, [r > 0.03 ? o.cotes[0] * 0.5 : 0, 3, 1, 0], i)
  }
  bois.forEach((b, i) => fils[i].forEach((j, k) => (b.fut || k > 0) && suivre(i, j)))
}

/** la profondeur d'un point dans l'arbre : 0 au bord de sa masse, 1 au plus épais */
const fond = (masses: readonly Masse[], p: V3): number => {
  let f = 0
  for (const q of masses) {
    const x = (p[0] - q[0]) / q[3]
    const y = (p[1] - q[1]) / q[4]
    const z = (p[2] - q[2]) / q[5]
    f = Math.max(f, 1 - Math.sqrt(x * x + y * y + z * z))
  }
  return f
}

function garnir(m: Maillage, o: Port, f: Feuillage, bois: Bois[], bouts: Bout[], loin: boolean, R: () => number): void {
  const ys = o.masses.flatMap((q) => [q[1] - q[4], q[1] + q[4]])
  const [bas, haut] = [Math.min(...ys), Math.max(...ys)]
  const [port, nb, L0] = loin ? f.loin : [f.port, f.nb, f.L]
  let du = 0
  for (const { i, masse, k } of bouts) {
    const b = bois[i]
    const n0 = norm(dehorsDe(b.p, masse))
    const long = Math.hypot(...sub(b.p, bois[b.pere].p))
    const base = f.teintes[k % f.teintes.length]
    const ton = 0.92 + 0.16 * R()
    for (du += nb; du >= 1; du--) {
      const fou = f.fou ?? 0.9
      const h: V3 = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]
      const d = norm([n0[0] * (f.elan ?? 0.7) + b.d[0] * 0.45 + h[0] * fou, n0[1] * (f.elan ?? 0.7) + b.d[1] * 0.45 + h[1] * fou + f.monte, n0[2] * (f.elan ?? 0.7) + b.d[2] * 0.45 + h[2] * fou])
      const q = loin ? R() * 0.4 : R() ** 1.4 * 1.15
      const L = L0 * (0.72 + 0.56 * R())
      const c: V3 = [b.p[0] - b.d[0] * long * q + h[2] * 0.05, b.p[1] - b.d[1] * long * q + h[0] * 0.04, b.p[2] - b.d[2] * long * q + h[1] * 0.05]
      // de loin, la masse se centre sur le bout au lieu d'en jaillir : la silhouette reste la même
      const pied: V3 = loin ? [c[0] - d[0] * L * 0.42, c[1] - d[1] * L * 0.42, c[2] - d[2] * L * 0.42] : c
      const face = norm([n0[0] + (R() - 0.5) * 1.7, n0[1] + (R() - 0.5) * 1.7 + 0.25, n0[2] + (R() - 0.5) * 1.7])
      const mil: V3 = [c[0] + d[0] * L * 0.5, c[1] + d[1] * L * 0.5, c[2] + d[2] * L * 0.5]
      // la lumière se mesure là où le rameau de près aurait eu son milieu : l'arbre ne change pas de ton en changeant de taille
      const vu: V3 = loin ? [b.p[0] + d[0] * f.L * 0.5, b.p[1] + d[1] * f.L * 0.5, b.p[2] + d[2] * f.L * 0.5] : mil
      const ep = borne(fond(o.masses, vu) * 1.7, 0, 1)
      const y = borne((vu[1] - bas) / (haut - bas), 0, 1)
      // l'ombre tire vers le bleu, la cime vers le jaune
      const lum = ton * (0.86 + R() * 0.28) * (0.7 + 0.34 * y) * (1 - 0.3 * ep) * (loin ? f.loin[3] : 1)
      const t: Teinte = [borne(base[0] * lum * (0.9 + 0.16 * y), 0, 255), borne(base[1] * lum * (0.96 + 0.05 * y), 0, 255), borne(base[2] * lum * (1.05 - 0.16 * y), 0, 255)]
      const nor = (p: V3): V3 => {
        const e = norm(dehorsDe(p, masse))
        return norm([e[0] * 0.8 + face[0] * 0.45, e[1] * 0.8 + face[1] * 0.45 + 0.12, e[2] * 0.8 + face[2] * 0.45])
      }
      rameau(m, pied, d, face, L, L * (loin ? 1 : f.large), port, t, nor, ep)
    }
    if (o.fleurs && !loin && R() < o.fleurs[2]) {
      const d = norm([n0[0] + (R() - 0.5) * 0.6, n0[1] + 0.35, n0[2] + (R() - 0.5) * 0.6])
      const L = o.fleurs[1] * (0.8 + R() * 0.5)
      for (const q of [0, 1.57]) rameau(m, [b.p[0] + n0[0] * 0.14, b.p[1] + n0[1] * 0.12, b.p[2] + n0[2] * 0.14], d, [Math.cos(q), 0.2, Math.sin(q)], L, L, 'boutons', o.fleurs[0], () => d, 0)
    }
    if (o.fruits && !loin) {
      const [t, r, part] = o.fruits
      if (R() < part) m.sphere(b.p[0] + (R() - 0.5) * 0.24, b.p[1] - 0.05 - R() * 0.1, b.p[2] + (R() - 0.5) * 0.24, r, MAT.UNI, t, 6)
    }
  }
}

// ── Les essences ─────────────────────────────────────────────────────────────

/** ceux dont la silhouette existe en deux exemplaires : deux voisins ne sont pas jumeaux */
export const FORMES = 2

const nuance = (t: Teinte, ...k: number[]): Teinte[] => k.map((v) => [t[0] * v, t[1] * (v * 0.6 + 0.4), t[2] * v])

function portDe(e: Essence, s: Saison3D, forme: number): Port | null {
  const hiver = s === 'hiver'
  const automne = s === 'automne'
  if (e === 'olivier') {
    const t: Teinte = hiver ? [146, 153, 120] : [156, 166, 114]
    const commun = {
      ecorce: [138, 126, 106] as Teinte, depart: 1.05, bouts: 11, brin: 0.0085, courbe: 0.12, attrait: 0.35,
      feuilles: { port: 'olivier', nb: 13, L: 0.4, large: 0.74, loin: ['massefine', 1.5, 0.78, 1.03], teintes: nuance(t, 1, 0.94, 1.05, 0.97), monte: 0.22 } as Feuillage,
    }
    // deux siècles de vent : une souche large, un fût qui se tord et se dédouble
    if (forme === 0) return {
      ...commun, cotes: [0.17, 7, 1.5, 0.55],
      futs: [
        [[0, -0.25, 0, 0.34], [0.03, 0.08, 0.02, 0.27], [0.12, 0.42, 0.06, 0.22], [0.02, 0.78, 0.13, 0.21], [-0.12, 1.02, 0.06, 0.18]],
        [[-0.1, 0.92, 0.07, 0.16], [-0.34, 1.22, 0.12, 0.115], [-0.46, 1.58, -0.02, 0.08], [-0.72, 1.86, -0.02, 0.05]],
        [[-0.06, 0.86, 0.06, 0.15], [0.24, 1.18, 0.02, 0.115], [0.42, 1.52, 0.18, 0.08], [0.72, 1.82, 0.16, 0.05]],
        [[-0.1, 0.98, 0.04, 0.12], [-0.04, 1.38, -0.22, 0.085], [0.1, 1.8, -0.4, 0.05]],
      ],
      masses: [[-0.98, 2.08, 0.05, 0.6, 0.4, 0.58], [0.95, 2.06, 0.22, 0.6, 0.4, 0.6], [0.12, 2.24, -0.82, 0.6, 0.4, 0.52], [0.04, 2.14, 0.84, 0.6, 0.4, 0.52], [-0.12, 2.74, 0.02, 0.62, 0.4, 0.6], [-0.62, 2.5, -0.5, 0.44, 0.32, 0.42], [0.62, 2.54, -0.36, 0.46, 0.32, 0.44], [-0.56, 2.42, 0.56, 0.42, 0.3, 0.42], [0.56, 2.46, 0.62, 0.4, 0.3, 0.4]],
    }
    // celui-là penche : une souche trapue, puis deux maîtresses branches inégales
    return {
      ...commun, depart: 0.95, cotes: [0.2, 6, -1.7, 0.6],
      futs: [
        [[0.1, -0.25, 0, 0.37], [0.05, 0.08, 0.02, 0.29], [-0.09, 0.4, 0.08, 0.235], [-0.16, 0.7, 0.02, 0.2], [-0.34, 1.06, 0, 0.145], [-0.68, 1.42, 0.06, 0.09], [-0.82, 1.74, 0.1, 0.055]],
        [[-0.14, 0.68, 0.02, 0.15], [0.14, 1, -0.12, 0.125], [0.46, 1.36, -0.14, 0.088], [0.86, 1.7, 0.02, 0.05]],
        [[-0.3, 1, 0, 0.1], [-0.2, 1.34, -0.3, 0.072], [-0.22, 1.7, -0.56, 0.045]],
        [[0.16, 1.02, -0.12, 0.088], [0.14, 1.38, 0.18, 0.066], [0.12, 1.74, 0.46, 0.045]],
      ],
      masses: [[-1.12, 1.94, 0.16, 0.58, 0.38, 0.58], [1.14, 1.96, -0.02, 0.58, 0.38, 0.6], [-0.3, 2.06, -0.8, 0.6, 0.38, 0.5], [0.16, 2.02, 0.8, 0.62, 0.38, 0.5], [-0.42, 2.46, 0.04, 0.58, 0.38, 0.54], [0.5, 2.5, -0.14, 0.56, 0.36, 0.54], [0.72, 2.18, -0.68, 0.42, 0.3, 0.42], [-0.74, 2.2, 0.72, 0.42, 0.3, 0.4], [0.78, 2.2, 0.62, 0.4, 0.28, 0.4]],
    }
  }
  if (e === 'chene') {
    const t: Teinte = automne ? [168, 118, 64] : s === 'printemps' ? [128, 148, 74] : [110, 126, 66]
    const f: Feuillage = { port: 'chene', nb: automne ? 8 : 11, L: 0.42, large: 0.86, loin: ['masse', 2.5, 0.66, 1.02], teintes: automne ? [t, [150, 88, 54], [180, 134, 66], [144, 120, 66], [162, 100, 56]] : nuance(t, 1, 0.9, 1.07, 0.95, 1.02), monte: 0.12 }
    const commun = { ecorce: [118, 98, 76] as Teinte, bouts: 9, brin: 0.0105, courbe: 0.08, attrait: 0.42, feuilles: hiver ? undefined : f, nu: [104, 88, 72] as Teinte }
    if (forme === 0) return {
      ...commun, depart: 1.2, cotes: [0.1, 9, 0.35, 0.6],
      futs: [
        [[0, -0.3, 0, 0.34], [0.02, 0.15, 0, 0.26], [0.08, 0.9, 0.05, 0.21], [0.02, 1.7, 0, 0.165], [0.1, 2.5, -0.05, 0.095], [0.04, 3.1, 0, 0.05]],
        [[0.05, 1.3, 0.02, 0.13], [0.42, 1.72, 0.3, 0.1], [0.98, 2.05, 0.42, 0.06]],
        [[0.05, 1.5, 0.02, 0.125], [-0.42, 1.92, 0.2, 0.095], [-0.96, 2.2, 0.36, 0.055]],
        [[0.03, 1.7, 0, 0.11], [-0.1, 2.08, -0.46, 0.085], [-0.2, 2.36, -0.96, 0.05]],
      ],
      masses: [[1.34, 2.3, 0.5, 0.68, 0.48, 0.66], [0.36, 2.26, 1.26, 0.66, 0.46, 0.64], [-0.8, 2.38, 1.02, 0.66, 0.46, 0.62], [-1.38, 2.44, 0.1, 0.64, 0.48, 0.66], [-0.84, 2.42, -0.98, 0.66, 0.46, 0.64], [0.3, 2.36, -1.3, 0.66, 0.46, 0.6], [1.12, 2.44, -0.7, 0.62, 0.46, 0.64], [0.66, 3.12, 0.46, 0.66, 0.46, 0.64], [-0.56, 3.18, 0.4, 0.64, 0.46, 0.62], [0.08, 3.16, -0.62, 0.68, 0.46, 0.6], [0.06, 3.56, 0, 0.74, 0.42, 0.72]],
    }
    return {
      ...commun, depart: 1, cotes: [0.11, 8, -0.4, 0.65],
      futs: [
        [[0, -0.3, 0, 0.38], [-0.03, 0.15, 0.02, 0.29], [-0.06, 0.7, 0, 0.25], [-0.2, 1.3, 0.06, 0.18], [-0.52, 2, 0.12, 0.12], [-0.7, 2.6, 0, 0.06]],
        [[-0.03, 0.95, 0.02, 0.19], [0.3, 1.5, -0.06, 0.14], [0.56, 2.2, -0.12, 0.1], [0.62, 2.9, 0.02, 0.05]],
        [[-0.18, 1.25, 0.06, 0.12], [-0.3, 1.66, 0.52, 0.09], [-0.36, 1.92, 1.02, 0.055]],
        [[0.24, 1.42, -0.05, 0.12], [0.34, 1.76, -0.55, 0.085], [0.42, 2.02, -1.02, 0.05]],
      ],
      masses: [[1.5, 2.22, 0.16, 0.66, 0.44, 0.66], [0.86, 2.16, 1.02, 0.66, 0.44, 0.62], [-0.38, 2.2, 1.36, 0.68, 0.44, 0.6], [-1.42, 2.22, 0.62, 0.64, 0.46, 0.64], [-1.34, 2.3, -0.56, 0.64, 0.44, 0.62], [-0.36, 2.26, -1.16, 0.66, 0.44, 0.6], [0.78, 2.22, -1.12, 0.66, 0.44, 0.62], [-0.78, 2.96, 0.06, 0.68, 0.46, 0.66], [0.74, 3.14, 0.06, 0.7, 0.46, 0.68], [0, 2.96, 0.7, 0.58, 0.42, 0.52], [0.04, 3.06, -0.6, 0.58, 0.42, 0.54]],
    }
  }
  if (e === 'pin') {
    // le pin de l'Ida : un fût droit, des étages irréguliers et clairsemés
    const R = alea(forme ? 412 : 411)
    const [n, H] = forme ? [13, 5.1] : [15, 4.75]
    const masses: Masse[] = []
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      const a = i * 2.39996 + forme * 1.3 + (R() - 0.5) * 0.5
      const l = (forme ? 1.42 - u * 0.95 : 1.5 - u * 1.2) * (0.78 + R() * 0.36)
      const y = (forme ? 1.75 : 1.3) + u * (H - 1.75 - forme * 0.2)
      masses.push([0.06 + Math.cos(a) * l * 0.66, y, Math.sin(a) * l * 0.66, 0.28 + l * 0.29, 0.18, 0.28 + l * 0.29])
    }
    masses.push([0.07, H - 0.12, 0, 0.3, 0.32, 0.3], [0.07, H - 0.5, 0, 0.36, 0.22, 0.36])
    return {
      ecorce: [128, 92, 66], cotes: [0.07, 11, 0.2, 0.5], depart: forme ? 1.5 : 1, bouts: 6, brin: 0.0085, courbe: 0.02, attrait: 0.75,
      futs: [forme ? [[0, -0.3, 0, 0.24], [-0.02, 0.4, 0.02, 0.17], [-0.1, 1.8, -0.03, 0.135], [0.06, 3.5, 0.02, 0.08], [0.07, H, 0, 0.018]] : [[0, -0.3, 0, 0.24], [0.03, 0.4, 0, 0.165], [0.1, 2, 0.05, 0.13], [0.05, 3.6, 0, 0.07], [0.08, H, 0, 0.018]]],
      masses,
      feuilles: { port: 'aiguilles', nb: 11, L: 0.37, large: 0.86, loin: ['massepin', 2, 0.66, 0.92], teintes: nuance([92, 112, 66], 1, 0.9, 1.06, 0.96), monte: 0.55, elan: 0.8, fou: 0.75 },
    }
  }
  if (e === 'parasol') {
    // le parasol du rivage : tout en haut, un nuage plat sur ses baleines
    const R = alea(forme ? 422 : 421)
    const [cx, cy] = forme ? [0.1, 4.15] : [0.32, 4.4]
    const masses: Masse[] = []
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + forme * 0.4 + (R() - 0.5) * 0.3
      const l = 1.32 + R() * 0.34
      masses.push([cx + Math.cos(a) * l, cy + R() * 0.16, Math.sin(a) * l * (forme ? 0.86 : 1), 0.62, 0.24, 0.62])
    }
    for (let i = 0; i < 5; i++) masses.push([cx + Math.cos(i * 1.257 + 0.6) * 0.72, cy + 0.32 + R() * 0.08, Math.sin(i * 1.257 + 0.6) * 0.72, 0.6, 0.26, 0.6])
    masses.push([cx, cy + 0.5, 0, 0.6, 0.24, 0.6])
    return {
      ecorce: [140, 100, 74], cotes: [0.07, 10, 0.25, 0.55], depart: forme ? 2.6 : 3.2, bouts: 8, brin: 0.0095, courbe: 0.1, attrait: 0.8,
      futs: forme
        ? [[[0, -0.3, 0, 0.27], [-0.05, 0.4, 0.02, 0.2], [-0.2, 1.5, 0, 0.17], [-0.08, 2.4, 0.03, 0.15], [-0.34, 3.3, 0.12, 0.09], [-0.62, 3.8, 0.2, 0.05]], [[-0.09, 2.3, 0.03, 0.13], [0.24, 2.95, -0.1, 0.095], [0.62, 3.65, -0.16, 0.055]]]
        : [[[0, -0.3, 0, 0.27], [0.05, 0.3, 0, 0.195], [0.26, 1.5, 0.04, 0.16], [0.2, 2.9, 0.08, 0.135], [0.32, 3.7, 0, 0.1]]],
      masses,
      feuilles: { port: 'aiguilles', nb: 11, L: 0.36, large: 0.86, loin: ['massepin', 1.5, 0.74, 0.92], teintes: nuance([106, 126, 66], 1, 0.92, 1.06, 0.97), monte: 0.75, elan: 0.6, fou: 0.8 },
    }
  }
  if (e === 'figuier') {
    const n = forme ? 4 : 5
    const R = alea(forme ? 432 : 431)
    const futs: Noeud4[][] = []
    const masses: Masse[] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + 0.4 + (R() - 0.5) * 0.5
      const l = 0.8 + R() * 0.3
      const y = 1.35 + R() * 0.5
      const [c, s] = [Math.cos(a), Math.sin(a)]
      futs.push([[c * 0.07, -0.2, s * 0.07, 0.11], [c * 0.16, 0.3, s * 0.16, 0.088], [c * 0.42 + s * 0.12, 0.72, s * 0.42 - c * 0.12, 0.068], [c * l * 0.82, y - 0.2, s * l * 0.82, 0.045]])
      masses.push([c * l, y + 0.1, s * l, 0.52, 0.38, 0.52])
    }
    masses.push([0.05, 1.95, 0, 0.56, 0.4, 0.56], [-0.2, 1.5, 0.15, 0.5, 0.34, 0.5])
    return {
      ecorce: [156, 148, 132], cotes: [0.06, 5, 0.3, 0.4], depart: 0.55, bouts: 8, brin: 0.0105, courbe: 0.16, attrait: 0.3, futs, masses,
      feuilles: hiver ? undefined : { port: 'palme', nb: 11, L: 0.34, large: 0.94, loin: ['masse', 2.6, 0.5, 1.06], teintes: automne ? nuance([168, 148, 70], 1, 0.88, 1.06) : nuance([112, 134, 70], 1, 0.9, 1.06), monte: 0.05, elan: 0.9 },
      nu: [138, 130, 116],
    }
  }
  if (e === 'grenadier') {
    const R = alea(forme ? 442 : 441)
    const futs: Noeud4[][] = []
    const masses: Masse[] = []
    const n = forme ? 3 : 4
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + forme + (R() - 0.5) * 0.4
      const l = 0.6 + R() * 0.25
      const [c, s] = [Math.cos(a), Math.sin(a)]
      futs.push([[c * 0.05, -0.2, s * 0.05, 0.078], [c * 0.1 + s * 0.03, 0.28, s * 0.1 - c * 0.03, 0.056], [c * 0.2 - s * 0.1, 0.76, s * 0.2 + c * 0.1, 0.044], [c * l * 0.74, 1.35, s * l * 0.74, 0.028]])
      masses.push([c * l * 1.1, 1.62 + R() * 0.2, s * l * 1.1, 0.48, 0.4, 0.48])
    }
    for (let i = 0; i < 3; i++) masses.push([Math.cos(i * 2.1 + 1) * 0.38, 2.08 + R() * 0.16, Math.sin(i * 2.1 + 1) * 0.38, 0.44, 0.36, 0.44])
    const t: Teinte = automne ? [194, 154, 64] : s === 'printemps' ? [120, 144, 68] : [110, 138, 60]
    return {
      ecorce: [122, 98, 78], cotes: [0.08, 5, 0.9, 0.35], depart: 0.7, bouts: 10, brin: 0.0068, courbe: 0.2, attrait: 0.3, futs, masses,
      feuilles: hiver ? undefined : { port: 'menu', nb: 13, L: 0.3, large: 0.72, loin: ['masse', 2.4, 0.42, 0.98], teintes: nuance(t, 1, 0.92, 1.06, 0.97), monte: 0.25, fou: 0.85 },
      nu: [112, 92, 76],
      // les fleurs écarlates, puis les grenades
      fruits: automne ? [[172, 46, 36], 0.05, 0.22] : undefined,
      fleurs: hiver || automne ? undefined : [[186, 54, 36], 0.095, 0.42],
    }
  }
  return null
}

/** les arbustes et le cyprès n'ont pas de ramure visible : on les bâtit rameau par rameau */
function flamme(m: Maillage, s: Saison3D, forme: number, loin: boolean): void {
  // le cyprès : une flamme serrée, un peu dépeignée ; les rameaux montent le long du fût et s'en écartent à peine
  const R = alea(451 + forme)
  const H = forme ? 5.5 : 5.95
  const ecorce: Teinte = [118, 98, 76]
  ecorcer(m, adoucir([[0, -0.3, 0, 0.17], [0.02, 0.35, 0, 0.12], [0, 1.4, 0.02, 0.07], [0, H - 0.9, 0, 0.02]], loin ? 1 : 3), loin ? 4 : 10, ecorce, [0.08, 7, 0.3, loin ? 0.2 : 0.5])
  const rayon = (u: number) => 0.53 * Math.max(0.01, Math.sin(Math.PI * (0.13 + u * 0.865)) ** 0.8 * (1 - u * (forme ? 0.52 : 0.4))) * (forme ? 0.92 : 1)
  const t: Teinte = s === 'hiver' ? [76, 92, 60] : [80, 100, 56]
  const nb = loin ? 110 : 980
  for (let i = 0; i < nb; i++) {
    // la surface d'abord, et un coeur sombre qui bouche les jours
    const coeur = i % 5 === 4
    const u = ((i + R()) / nb) ** 0.86
    const a = i * 2.39996 + R() * 0.7
    const bosse = 1 + 0.13 * Math.sin(a * 2 + u * 9 + forme * 2) + 0.1 * Math.sin(a * 3 - u * 15)
    const r = rayon(u) * bosse * (coeur ? 0.45 : 0.72 + R() * 0.24)
    const L = (loin ? 0.86 : 0.38) * (0.7 + R() * 0.6) * (1 - u * u * 0.42)
    const y = 0.4 + u * (H - 0.62) - L * 0.35
    // un rameau plus long s'écarte davantage : on le replante d'autant plus au coeur, et la flamme garde sa taille
    const recul = loin ? L * 0.3 : 0
    const n: V3 = [Math.cos(a), 0, Math.sin(a)]
    const d = norm([n[0] * (0.3 + R() * 0.18) + (R() - 0.5) * 0.34, 1, n[2] * (0.3 + R() * 0.18) + (R() - 0.5) * 0.34])
    const f = norm([n[0] + (R() - 0.5) * 1.1, 0.15, n[2] + (R() - 0.5) * 1.1])
    const k = (coeur ? 0.55 : 0.78 + R() * 0.36) * (0.8 + 0.26 * u)
    const nor = (p: V3): V3 => {
      const e = Math.hypot(p[0], p[2]) || 1
      return norm([(p[0] / e) * 0.85 + f[0] * 0.35, 0.3 + u * 0.35, (p[2] / e) * 0.85 + f[2] * 0.35])
    }
    rameau(m, [n[0] * r - d[0] * recul, y, n[2] * r - d[2] * recul], d, f, L, L * (loin ? 0.72 : 0.62), 'ecailles', [t[0] * k * (0.94 + 0.12 * u), t[1] * k, t[2] * k], nor, coeur ? 1 : 0.35 + R() * 0.2, [30 + u * 110, 60 + u * 150])
  }
}

function fourre(m: Maillage, s: Saison3D, forme: number, loin: boolean): void {
  // le maquis : lentisque, thym et myrte, en coussins qui se poussent
  const R = alea(461 + forme)
  const masses: Masse[] = forme
    ? [[-0.26, 0.26, 0.1, 0.36, 0.28, 0.34], [0.24, 0.32, -0.08, 0.38, 0.34, 0.36], [0.02, 0.2, 0.36, 0.3, 0.22, 0.28], [0.42, 0.18, 0.26, 0.24, 0.2, 0.24]]
    : [[0, 0.36, 0, 0.42, 0.34, 0.4], [-0.38, 0.22, 0.16, 0.3, 0.24, 0.28], [0.34, 0.24, 0.22, 0.32, 0.24, 0.3], [0.1, 0.2, -0.36, 0.32, 0.22, 0.26]]
  const t: Teinte = s === 'automne' ? [150, 122, 70] : [116, 130, 78]
  const [nb, L0] = loin ? [9, 0.44] : [80, 0.24]
  masses.forEach((q, j) => {
    for (let i = 0; i < nb; i++) {
      const h = 1 - (1.35 * (i + 0.5)) / nb
      const a = i * 2.39996 + j
      const w = Math.sqrt(1 - h * h)
      const n: V3 = [Math.cos(a) * w, h, Math.sin(a) * w]
      const e = 0.45 + R() * 0.45
      const p: V3 = [q[0] + n[0] * q[3] * e, Math.max(0, q[1] + n[1] * q[4] * e), q[2] + n[2] * q[5] * e]
      const d = norm([n[0] + (R() - 0.5) * 0.9, n[1] * 0.7 + 0.45 + (R() - 0.5) * 0.5, n[2] + (R() - 0.5) * 0.9])
      const f = norm([n[0] + (R() - 0.5) * 1.5, n[1] + (R() - 0.5) * 1.2, n[2] + (R() - 0.5) * 1.5])
      const L = L0 * (0.7 + R() * 0.6)
      const y = borne(p[1] / 0.6, 0, 1)
      const k = (0.86 + R() * 0.28) * (0.66 + 0.4 * y) * [1, 0.92, 1.05, 0.97][j]
      const nor = (c: V3): V3 => {
        const v = norm(dehorsDe(c, q))
        return norm([v[0] * 0.8 + f[0] * 0.4, v[1] * 0.8 + 0.25, v[2] * 0.8 + f[2] * 0.4])
      }
      rameau(m, loin ? [p[0] - d[0] * L * 0.3, p[1] - d[1] * L * 0.2, p[2] - d[2] * L * 0.3] : p, d, f, L, L * (loin ? 1 : 0.74), loin ? 'masse' : forme ? 'olivier' : 'menu', [t[0] * k, t[1] * k, t[2] * k], nor, borne((1 - e) * 1.2, 0, 1), [30, 110])
    }
  })
}

const ROSES: readonly Teinte[] = [[198, 92, 116], [184, 76, 102], [206, 116, 130], [198, 104, 120]]
function laurier(m: Maillage, s: Saison3D, forme: number, loin: boolean): void {
  // le laurier-rose : des cannes dressées qui s'ouvrent, de longues feuilles en verticilles, des bouquets à la pointe
  const R = alea(471 + forme)
  const fleuri = s === 'ete' || s === 'printemps'
  const n = loin ? 13 : forme ? 19 : 22
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + forme
    const e = Math.sqrt((i + 0.6) / n)
    // une canne sur trois reste courte et se couche : le pied de l'arbuste est garni jusqu'à terre
    const bas = i % 3 === 2
    const h = ((forme ? 1.5 : 1.36) - e * 0.42 + (R() - 0.5) * 0.24) * (bas ? 0.58 : 1)
    const v = e * (bas ? 1.12 : 1)
    const [c, q] = [Math.cos(a), Math.sin(a)]
    const p = (u: number): V3 => [c * (0.05 + v * (0.3 * u + 0.32 * u * u)), -0.05 + h * (u * 1.12 - 0.12 * u * u), q * (0.05 + v * (0.3 * u + 0.32 * u * u))]
    if (!loin) ecorcer(m, [0, 0.35, 0.7, 1].map((u): Noeud4 => [...p(u), 0.0135 - 0.008 * u]), 4, [142, 144, 104], [0, 1, 0, 0])
    const nf = loin ? 5 : 15
    for (let j = 0; j < nf; j++) {
      const u = (loin ? 0.04 : 0.05) + ((j + R() * 0.6) / nf) * (loin ? 0.82 : 0.9)
      const b = p(u)
      const w = j * 2.39996 + i
      const L = (loin ? 0.56 : 0.34) * (0.8 + R() * 0.4)
      const ou = norm([c * e + Math.cos(w) * 0.75, 0, q * e + Math.sin(w) * 0.75])
      const d = norm([ou[0] * 0.75, 0.75 + R() * 0.35, ou[2] * 0.75])
      const f = norm([ou[0] * 0.6 + (R() - 0.5), -0.7 + R() * 1.4, ou[2] * 0.6 + (R() - 0.5)])
      const k = (0.84 + R() * 0.3) * (0.6 + 0.48 * u)
      const nor = (v: V3): V3 => norm([v[0] * 1.1 + ou[0] * 0.3, 0.35 + v[1] * 0.35, v[2] * 1.1 + ou[2] * 0.3])
      rameau(m, b, d, f, L, L * (loin ? 0.9 : 0.72), 'laurier', [98 * k, 124 * k, 74 * k], nor, borne(1 - e * 0.9 - u * 0.35, 0, 1), [60 + 100 * u, 110 + 110 * u])
    }
    if (!fleuri || bas || i % 5 === 3) continue
    const b = p(0.99)
    const rose = ROSES[i % 4]
    for (let j = 0; j < (loin ? 2 : 5); j++) {
      // le bouquet est un dôme : une corolle vers le ciel, les autres tournées vers qui passe
      const w = j * 1.571 + i
      const g: V3 = j ? norm([Math.cos(w) + c * 0.3, 0.55, Math.sin(w) + q * 0.3]) : norm([c * 0.4, 1, q * 0.4])
      const d = norm([-g[0] * g[1] + (j ? 0 : c * 0.1), 1 - g[1] * g[1] + 0.02, -g[2] * g[1] + (j ? 0 : q * 0.1)])
      const k = 0.92 + R() * 0.16
      const L = loin ? 0.18 : 0.11 + R() * 0.035
      const o = [0, 1, 2].map((x) => b[x] + g[x] * (j ? 0.055 : 0.05) - d[x] * L * 0.5) as V3
      rameau(m, o, d, g, L, L * 1.05, j === 3 ? 'boutons' : 'fleurs', [borne(rose[0] * k, 0, 255), rose[1] * k, rose[2] * k], () => norm([g[0], g[1] + 0.35, g[2]]), 0, [170, 190])
    }
  }
}

function lavande(m: Maillage, s: Saison3D, forme: number, loin: boolean): void {
  // un coussin gris-vert, serré, d'où montent des épis fins comme des aiguilles
  const R = alea(481 + forme)
  const fleuri = s === 'ete' || s === 'printemps'
  const nc = loin ? 12 : 46
  for (let i = 0; i < nc; i++) {
    const a = i * 2.39996
    const e = Math.sqrt((i + 0.5) / nc)
    const [c, q] = [Math.cos(a), Math.sin(a)]
    const L = (loin ? 0.31 : 0.25) * (0.75 + R() * 0.45)
    const d = norm([c * e * 1.1 + (R() - 0.5) * 0.3, 1.05 - e * 0.55, q * e * 1.1 + (R() - 0.5) * 0.3])
    const k = 0.8 + R() * 0.3
    rameau(m, [c * e * 0.13, 0, q * e * 0.13], d, norm([(R() - 0.5) * 2, 0.2, (R() - 0.5) * 2]), L, L * 0.95, 'coussin', [142 * k, 152 * k, 120 * k], (p) => norm([p[0] * 2.4, 0.4 + p[1], p[2] * 2.4]), borne(0.8 - e, 0, 1), [10, 90])
  }
  const ne = loin ? 7 : 26
  for (let i = 0; i < ne; i++) {
    const a = i * 2.39996 + 1
    const e = Math.sqrt((i + 0.5) / ne)
    const [c, q] = [Math.cos(a), Math.sin(a)]
    const L = (0.52 + R() * 0.14) * (1 - e * 0.16) * (loin ? 1.06 : 1)
    const d = norm([c * e * 0.62 + (R() - 0.5) * 0.2, 1, q * e * 0.62 + (R() - 0.5) * 0.2])
    const w = R() * 3.14
    const t: Teinte = fleuri ? [126 + R() * 24, 104 + R() * 18, 168 + R() * 22] : [152, 138, 108]
    rameau(m, [c * e * 0.1, 0.02, q * e * 0.1], d, [Math.cos(w), 0, Math.sin(w)], L, L * (loin ? 0.72 : 0.56), 'epis', t, (p) => norm([p[0] * 1.2, 0.8, p[2] * 1.2]), 0.1, [20, 220])
  }
}

/** la dernière ramure dressée : l'arbre de loin suit celui de près, et c'est la même */
let ramure: ({ cle: string; o: Port } & ReturnType<typeof ramifier>) | undefined

/**
 * L'arbre entier, planté dans `m`. `forme` choisit l'une des silhouettes de
 * l'essence ; `loin`, son modèle d'horizon.
 */
export function arbre(m: Maillage, e: Essence, saison: Saison3D, forme = 0, loin = false): void {
  if (e === 'cypres') return flamme(m, saison, forme, loin)
  if (e === 'buisson') return fourre(m, saison, forme, loin)
  if (e === 'laurier') return laurier(m, saison, forme, loin)
  if (e === 'lavande') return lavande(m, saison, forme, loin)
  const cle = `${e}/${saison}/${forme}`
  if (ramure?.cle !== cle) {
    const p = portDe(e, saison, forme)
    if (!p) return
    const o = { ...p, futs: souder(p.futs) }
    ramure = { cle, o, ...ramifier(o, alea(500 + forme)) }
  }
  const { o, bois, bouts } = ramure
  dresserBois(m, o, bois, loin)
  if (o.feuilles) garnir(m, o, o.feuilles, bois, bouts, loin, alea(520 + forme))
  else if (o.nu) garnir(m, o, { port: 'nu', nb: 3, L: 0.52, large: 0.8, loin: ['nu', 0.8, 0.85, 1], teintes: [o.nu], monte: 0.3, elan: 0.9, fou: 0.6 }, bois, bouts, loin, alea(520 + forme))
}
