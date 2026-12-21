import { C, MAT, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { hauteur } from '../terrain'
import { braise, GESTE } from '../travail'
import { PI, cos, sin, type Atelier, type Batir } from './commun'

const { REPOS, FRAPPER, ABATTRE, TIRER, PORTER } = GESTE
/** gestes retenus du bras droit : remuer dans les braises, tremper */
const REMUER = 0.25
const TREMPER = 0.12
/** regards d'un ouvrier, dans le repère du bâtiment */
const SUD = 0
const NORD = PI
const EST = PI / 2
const OUEST = -PI / 2

/** hors la ville le terrain ondule : de combien le sol s'écarte ici du pied du bâtiment */
const sol = (a: Atelier, x: number, z: number): number => {
  const p = a.m.monde([x, 0, z])
  return Math.max(0, hauteur(p[0], p[2])) - p[1]
}

/* ───────────────────────────── LA SCIERIE ───────────────────────────── */

/** un tronc couché que la hache a entaillé en `coupes` */
function tronc(a: Atelier, x: number, z: number, l: number, r: number, coupes: number[]): void {
  const { m } = a
  const y = r + 0.07
  let u = -l / 2
  for (const c of [...coupes, l / 2 + 1]) {
    const fin = Math.min(l / 2, c - 0.17)
    m.poutre([x + u, y, z], [x + fin, y, z], r, MAT.BOIS, C.bois, 11)
    if (c > l / 2) break
    // l'entaille : deux cônes de bois frais qui se touchent
    m.poutre([x + c - 0.17, y, z], [x + c, y - 0.04, z], r * 0.96, MAT.UNI, C.boisClair, 11, r * 0.5)
    m.poutre([x + c + 0.17, y, z], [x + c, y - 0.04, z], r * 0.96, MAT.UNI, C.boisClair, 11, r * 0.5)
    u = c + 0.17
  }
  for (const s of [-1, 1]) {
    m.poutre([x + (s * l) / 2, y, z], [x + s * (l / 2 + 0.012), y, z], r * 0.86, MAT.UNI, C.boisClair, 11)
    m.poutre([x + s * l * 0.36, 0.05, z - 0.42], [x + s * l * 0.36, 0.05, z + 0.42], 0.06, MAT.BOIS, C.boisSombre, 6)
  }
  // les moignons des branches abattues
  for (const [d, h, s] of [[-0.42, 0.7, -1], [0.05, 0.8, 1], [0.44, 0.6, -1]]) m.poutre([x + d * l, y, z], [x + d * l + 0.12, y + r * h + 0.12, z + s * (r + 0.1)], 0.045, MAT.BOIS, C.bois, 6, 0.035)
}

function copeaux(a: Atelier, x: number, z: number, r: number, nb: number): void {
  const { m } = a
  for (let i = 0; i < nb; i++) {
    const t = m.rnd() * 6.28
    const d = Math.sqrt(m.rnd()) * r
    a.dans(x + cos(t) * d, 0.012, z + sin(t) * d, m.rnd() * 3, () => m.boite(0, 0, 0, 0.07 + m.rnd() * 0.07, 0.015, 0.04, MAT.UNI, i % 3 ? C.boisClair : [222, 190, 138]))
  }
}

function souche(a: Atelier, x: number, z: number, r: number, h: number): void {
  const { m } = a
  a.dans(x, sol(a, x, z), z, 0, () => {
    m.tour(0, -0.1, 0, [[r * 1.45, 0], [r * 1.08, 0.16], [r, h + 0.1]], 11, MAT.BOIS, C.bois)
    m.cylindre(0, h - 0.01, 0, r * 0.97, 0.015, 11, MAT.UNI, C.boisClair)
    for (const k of [0.66, 0.33]) m.cylindre(0, h + 0.004, 0, r * k, 0.006 + (1 - k) * 0.006, 11, MAT.UNI, k > 0.5 ? C.boisClair : [150, 116, 76])
  })
}

/** des planches empilées sur leurs lattes, qui sèchent */
function planches(a: Atelier, x: number, y: number, z: number, l: number, rangs: number): void {
  const { m } = a
  for (let r = 0; r < rangs; r++) {
    for (const s of [-0.38, 0.38]) m.boite(x + s * l, y + r * 0.11, z, 0.07, 0.045, 0.9, MAT.UNI, C.boisSombre)
    for (let i = 0; i < 3; i++) m.boite(x + (m.rnd() - 0.5) * 0.08, y + 0.045 + r * 0.11, z - 0.3 + i * 0.3, l, 0.06, 0.27, MAT.BOIS, (r + i) % 3 ? C.boisClair : [200, 164, 112])
  }
}

export const scierie: Batir = (a, n) => {
  const { m } = a
  const g = (x: number, z: number) => sol(a, x, z)

  // la coupe : un tronc couché, ses entailles, ses copeaux
  const TX = -3.6
  const TZ = 3.1
  const YT = g(TX, TZ)
  const coupes = [-0.75, 0.55]
  a.dans(0, YT, 0, 0, () => {
    tronc(a, TX, TZ, 3.7, 0.2, coupes)
    for (const c of coupes) copeaux(a, TX + c, TZ - 0.1, 0.75, 22)
  })
  for (const [x, z, r, h] of [[-6.2, 4.6, 0.3, 0.32], [-1.2, 6, 0.26, 0.26], [6.6, 4.4, 0.28, 0.3], [-6.7, 2, 0.24, 0.4]].slice(0, 1 + n)) souche(a, x, z, r, h)

  // le tas de grumes, où l'on apporte les bûches
  a.dans(-5.4, g(-5.2, -0.4), -0.6, 0, () => a.grumes(0, 0, 2 + Math.min(n, 3), 3, PI / 2 + 0.06))
  if (n >= 2) a.dans(6, g(6, 2), 1.9, 0, () => a.grumes(0, 0, Math.min(n, 3), 2.8, -0.2))

  // le chevalet : la bille est à hauteur de poitrine, un scieur de chaque côté
  const SX = 1.4
  const SZ = 1.7
  const YS = g(SX, SZ)
  a.dans(SX, YS, SZ, 0, () => {
    for (const x of [-1, 1.05]) {
      for (const s of [-1, 1]) m.poutre([x, 0, s * 0.42], [x, 1.02, -s * 0.3], 0.05, MAT.BOIS, C.boisSombre, 6)
      m.poutre([x, 0.24, -0.34], [x, 0.24, 0.34], 0.035, MAT.BOIS, C.bois, 5)
    }
    for (const s of [-1, 1]) m.poutre([s < 0 ? -1.6 : 0.012, 0.79, 0], [s < 0 ? -0.012 : 1.7, 0.79, 0], 0.27, MAT.BOIS, C.bois, 14)
    for (const s of [-1, 1]) m.poutre([s < 0 ? -1.612 : 1.7, 0.79, 0], [s < 0 ? -1.6 : 1.712, 0.79, 0], 0.235, MAT.UNI, C.boisClair, 14)
    m.sphere(0, 0, 0.02, 0.46, MAT.UNI, [216, 184, 130], 10, 0.1)
    // les rondelles déjà tombées
    for (let i = 0; i < 1 + n; i++) m.cylindre(1.9 + (i % 2) * 0.46, Math.floor(i / 2) * 0.2, 0.55 + (i % 2) * 0.1, 0.2, 0.19, 10, MAT.UNI, C.boisClair)
  })
  // les planches fraîches, prêtes à rentrer
  const PX = -0.95
  const PZ = 1.75
  const YP = g(PX, PZ)
  planches(a, PX, YP, PZ, 1.5, 1 + n)

  const FZ = -2.9 // axe du hangar
  const RX = n === 1 ? -0.4 : -1.6 // la pile qui sèche
  let plancher = 0.1
  if (n === 1) {
    a.dans(0, g(1.6, -2.6), 0, 0, () => a.tente(1.7, -2.7, 0.1, 1.5, 1.9, C.stucOcre))
    planches(a, RX, g(RX, -2.4), -2.7, 1.7, 3)
    plancher = g(RX, -1.8)
  } else
    a.dans(-0.3, 0, FZ, 0, () => {
      const w = 3.9 + n * 0.4
      const d = 3
      const h = 2.35
      plancher = 0.2
      if (n >= 3) m.boite(0, -0.5, 0, w + 0.3, 0.7, d + 0.2, MAT.MOELLON, C.pierre)
      else m.boite(0, -0.5, 0, w + 0.2, 0.7, d + 0.1, MAT.UNI, C.terre)
      m.boite(-1.3, -0.5, d / 2 + 0.24, 1.4, 0.6, 0.42, MAT.PIERRE, C.pierreClaire) // la marche
      if (n >= 3) m.boite(0, 0.19, 0, w + 0.1, 0.025, d, MAT.BOIS, C.boisClair)
      for (const x of [-w / 2, 0, w / 2])
        for (const z of [-d / 2, d / 2]) {
          if (n >= 4) m.boite(x, 0, z, 0.42, 0.42, 0.42, MAT.PIERRE, C.pierreClaire)
          m.poutre([x, 0, z], [x, h, z], 0.1, MAT.BOIS, C.bois, 8)
          for (const s of x < -0.1 ? [1] : x > 0.1 ? [-1] : [-1, 1]) m.poutre([x, h - 0.6, z], [x + s * 0.55, h - 0.05, z], 0.05, MAT.BOIS, C.boisSombre, 5)
        }
      for (const z of [-d / 2, d / 2]) m.boite(0, h - 0.12, z, w + 0.3, 0.16, 0.16, MAT.BOIS, C.bois, true)
      m.boite(0, 0.1, -d / 2 - 0.02, w, h - 0.2, 0.08, MAT.BOIS, C.boisClair)
      if (n >= 3) for (const s of [-1, 1]) m.boite((s * w) / 2, 0.1, -0.2, 0.08, 1.1, d - 0.4, MAT.BOIS, C.boisClair)
      m.toit(0, h, 0, w + 0.2, d, 1.05, n >= 4 ? MAT.TUILE : MAT.CHAUME, n >= 4 ? C.toit : C.chaume, C.boisClair, MAT.BOIS)
      planches(a, -1.3, 0.2, -0.75, 1.9, 4 + n * 2)
      // l'établi et ses outils pendus
      m.boite(1.25, 0.62, -0.95, 1.5, 0.09, 0.6, MAT.BOIS, C.boisClair, true)
      for (const x of [0.6, 1.9]) for (const z of [-1.15, -0.75]) m.poutre([x, 0.1, z], [x, 0.64, z], 0.045, MAT.BOIS, C.bois, 6)
      m.boite(1.2, 0.71, -0.88, 0.9, 0.05, 0.2, MAT.BOIS, [206, 170, 118])
      for (let i = 0; i < 4; i++) {
        const x = 0.65 + i * 0.4
        m.poutre([x, 1.1, -1.42], [x, 1.62, -1.42], 0.018, MAT.BOIS, C.boisSombre, 5)
        m.boite(x + 0.05, 1.5, -1.42, 0.17, 0.11, 0.03, MAT.BRONZE, C.bronze, true)
      }
    })
  if (n >= 3) {
    // la grue de levage, sa bille au-dessus de la charrette
    const GY = g(4.7, -2.4)
    a.dans(4.7, GY, -2.4, -0.5, () => {
      m.poutre([0, -0.2, 0], [0, 4.5, 0], 0.15, MAT.BOIS, C.bois, 9)
      m.poutre([-0.5, 4.25, 0], [2.4, 4.8, 0], 0.1, MAT.BOIS, C.bois, 8)
      m.poutre([0, 3, 0], [1.4, 4.58, 0], 0.065, MAT.BOIS, C.boisSombre)
      for (const t of [0.6, 2.7, 4.8]) m.poutre([cos(t) * 1.15, -0.1, sin(t) * 1.15], [0, 1.9, 0], 0.075, MAT.BOIS, C.boisSombre)
      m.poutre([2.3, 4.72, -0.05], [2.3, 4.72, 0.05], 0.15, MAT.BOIS, C.boisSombre, 12)
      m.poutre([2.3, 4.75, 0], [2.3, 2.75, 0], 0.02, MAT.UNI, C.creme, 5)
      for (const s of [-1, 1]) m.poutre([2.3, 2.76, 0], [2.3 + s * 0.5, 2.22, 0], 0.016, MAT.UNI, C.creme, 5)
      m.poutre([1.4, 2.05, 0], [3.2, 2.05, 0], 0.19, MAT.BOIS, C.bois, 10)
      for (const s of [1.8, 2.8]) m.poutre([s - 0.03, 2.05, 0], [s + 0.03, 2.05, 0], 0.205, MAT.UNI, C.creme, 10)
      m.poutre([0, 4.3, 0.12], [0.1, 1, 0.16], 0.016, MAT.UNI, C.creme, 5)
      m.poutre([0, 1, -0.34], [0, 1, 0.34], 0.13, MAT.BOIS, C.boisClair, 10)
    })
    a.dans(1, g(1, 5), 0, 0, () => a.charrette(0.9, 5.1, 1.45))
  }
  if (n >= 4) {
    // la meule à aiguiser
    a.dans(3.7, g(3.7, 3.7), 3.7, 0.4, () => {
      for (const s of [-1, 1]) m.poutre([-0.4, 0, s * 0.16], [0, 0.6, s * 0.16], 0.035, MAT.BOIS, C.bois, 6)
      for (const s of [-1, 1]) m.poutre([0.4, 0, s * 0.16], [0, 0.6, s * 0.16], 0.035, MAT.BOIS, C.bois, 6)
      m.poutre([0, 0.56, -0.06], [0, 0.56, 0.06], 0.32, MAT.UNI, C.pierre, 20)
      m.poutre([0, 0.56, -0.3], [0, 0.56, 0.24], 0.025, MAT.BRONZE, C.bronze, 6)
    })
  }

  // ceux qui travaillent : la hache tombe à 0.21 du flanc et à 0.5 devant
  const hache = (c: number, d: number, charge: 'buche' | 'hache' = 'hache') => [TX + c - 0.21, TZ - 0.52, SUD, d, ABATTRE, 'hache', charge, YT] as [number, number, number, number, number, 'hache', 'buche' | 'hache', number]
  const tas = [-3.9, 0.2, OUEST, 1.4, REPOS, 'buche', null, g(-3.9, 0.2)] as [number, number, number, number, number, 'buche', null, number]
  const scieN = [SX, SZ - 0.74, SUD, 11, TIRER, 'scie', null, YS] as [number, number, number, number, number, 'scie', null, number]
  const prendre = [PX + 0.1, PZ - 0.85, SUD, 1.6, REPOS, null, 'planches', g(PX, PZ - 0.85)] as [number, number, number, number, number, null, 'planches', number]
  const ranger = [RX, n === 1 ? -1.75 : FZ + 0.25, NORD, 1.5, PORTER, 'planches', null, plancher] as [number, number, number, number, number, 'planches', null, number]
  const seuil = [RX, -1.15, NORD, 0, REPOS, null, null, 0.1] as [number, number, number, number, number, null, null, number]
  const seuilP = [RX, -1.15, NORD, 0, REPOS, null, 'planches', 0.1] as [number, number, number, number, number, null, 'planches', number]
  if (n === 1) a.tache(hache(coupes[1], 9), hache(coupes[0], 8, 'buche'), tas, scieN, prendre, ranger)
  else a.tache(hache(coupes[1], 9), hache(coupes[0], 8, 'buche'), tas)
  if (n === 2) a.tache(scieN, prendre, seuilP, ranger, seuil)
  if (n >= 3) {
    a.tache([SX, SZ - 0.74, SUD, 1, TIRER, 'scie', null, YS])
    a.tache([SX, SZ + 0.74, NORD, 1, TIRER, 'scie', null, YS])
  }
  if (n >= 4) a.tache(prendre, seuilP, ranger, [0.75, FZ - 0.35, NORD, 9, FRAPPER, 'marteau', null, plancher], [-1.1, FZ + 0.5, NORD, 0, REPOS, null, null, plancher], seuil)
}

/* ───────────────────────────── LA CARRIÈRE ───────────────────────────── */

const GRADIN = 1.15 // hauteur d'un gradin
const RECUL = 1.55 // profondeur d'un gradin
const BAIE = 1.4 // on extrait par baies : chacune a son avancement
const AVANCE = [0, 0.4, 0.12, 0.55, 0.28, 0.06, 0.48, 0.2, 0.36, 0, 0.5]

const baie = (x: number) => Math.floor((x + 8.4) / BAIE)
/** où se dresse la paroi du gradin `e`, à l'aplomb de `x` */
const paroi = (e: number, x: number) => -2.2 - e * RECUL - AVANCE[(baie(x) * 4 + e * 7 + 22) % AVANCE.length] + 0.012 * x * x
const grain = (i: number, j: number) => {
  const s = sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s) - 0.5
}

/** la butte naturelle, et la taille en gradins qu'on y a ouverte : une seule nappe */
function frontDeTaille(a: Atelier, gradins: number): void {
  const { m } = a
  const H = gradins * GRADIN + 0.7
  const butte = (x: number, z: number) => {
    const d = Math.hypot(x / 9.5, (z + 6.2) / 6.9)
    const u = Math.max(0, Math.min(1, (1 - d) / 0.5))
    return u * u * (3 - 2 * u) * (H + sin(x * 0.9 + z * 0.4) * 0.35 + sin(z * 1.3 - x * 0.5) * 0.25) - 0.25 * (1 - u)
  }
  const xs: number[] = [-9.7, -9]
  for (let b = 0; b < 12; b++) for (const u of [0.015, 0.36, 0.7, 1.04, 1.385]) xs.push(-8.4 + b * BAIE + u)
  xs.push(9, 9.7)
  interface Rang { z: (x: number) => number; y: number; mur: boolean }
  const rangs: Rang[] = []
  for (let e = 0; e < gradins; e++) {
    for (let k = 0; k <= 4; k++) rangs.push({ z: (x) => paroi(e, x) - k * 0.02, y: e * GRADIN + (e || k ? (k / 4) * GRADIN : -0.4), mur: true })
    if (e < gradins - 1) for (const u of [0.35, 0.7]) rangs.push({ z: (x) => (paroi(e, x) - 0.08) * (1 - u) + paroi(e + 1, x) * u, y: (e + 1) * GRADIN, mur: false })
  }
  const zh = (x: number) => paroi(gradins - 1, x) - 0.08
  for (let k = 1; k <= 8; k++) rangs.push({ z: (x) => zh(x) + ((-13.2 - zh(x)) * k) / 8, y: 99, mur: false })

  // chaque point garde l'écart entre la butte et la taille : là où il change de
  // signe passe la lisière, que l'on découpe net au lieu de la laisser en dents
  interface Point { p: V3; f: number }
  const P: Point[][] = rangs.map((r, j) =>
    xs.map((x, i) => {
      const net = i > 1 && i < xs.length - 2
      const z = r.z(x) + (r.mur && net ? grain(i, j) * 0.13 : 0)
      const px = x + (net && (i - 2) % 5 > 0 && (i - 2) % 5 < 4 ? grain(j, i) * 0.16 : 0)
      const b = butte(px, z)
      const y = r.y > 90 ? b + 0.4 : r.y + (r.mur ? 0 : grain(i + 9, j) * 0.05)
      return { p: [px, Math.min(y, b), z], f: b - y }
    }),
  )
  const pente = (p: V3): V3 => norm([butte(p[0] - 0.3, p[2]) - butte(p[0] + 0.3, p[2]), 0.6, butte(p[0], p[2] - 0.3) - butte(p[0], p[2] + 0.3)])
  const eventail = (q: Point[], sommet: (p: V3) => number) => {
    const s = q.map((o) => sommet(o.p))
    for (let i = 2; i < s.length; i++) m.tri(s[0], s[i - 1], s[i])
  }
  const garder = (q: Point[], signe: number): Point[] =>
    q.flatMap((u, i) => {
      const v = q[(i + 1) % q.length]
      const l: Point[] = u.f * signe >= 0 ? [u] : []
      if (u.f * v.f < 0) {
        const t = u.f / (u.f - v.f)
        l.push({ p: [u.p[0] + (v.p[0] - u.p[0]) * t, u.p[1] + (v.p[1] - u.p[1]) * t, u.p[2] + (v.p[2] - u.p[2]) * t], f: 0 })
      }
      return l
    })
  for (let j = 0; j < rangs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const q = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]]
      if (q.every((o) => o.p[1] < -0.2)) continue
      const roche = garder(q, 1)
      if (roche.length > 2) {
        const v = 1 + grain(i, j + 40) * 0.04 + grain(baie(xs[i] + 0.1), Math.floor(j / 7)) * 0.1
        const t: Teinte = rangs[j].mur && rangs[j + 1].mur ? [232 * v, 216 * v, 182 * v] : [222 * v, 202 * v, 160 * v]
        const n = norm(cross(sub(q[2].p, q[0].p), sub(q[3].p, q[1].p)))
        eventail(roche, (p) => m.sommet(p, n, t, p[0], p[1], MAT.ROCHE))
      }
      // la pente intacte est du même sol que la plaine : elle s'y fond
      const terre = garder(q, -1)
      if (terre.length > 2) eventail(terre, (p) => m.sommet(p, pente(p), C.terre, p[0], p[2], MAT.SOL))
    }
  // les emboîtures : la ligne de coins qui détachera le prochain bloc
  for (let e = 0; e < gradins; e++)
    for (let b = 1; b < 11; b++) {
      const x = -8.4 + (b + 0.5) * BAIE
      if ((b * 2 + e) % 5 > 1 || butte(x, paroi(e, x)) < (e + 1) * GRADIN + 0.1) continue
      const y = e * GRADIN + 0.62
      for (let i = -2; i <= 2; i++) m.boite(x + i * 0.22, y, paroi(e, x) - 0.06, 0.09, 0.07, 0.17, MAT.UNI, [70, 60, 46], true)
    }
}

function bloc(a: Atelier, x: number, y: number, z: number, w: number, h: number, d: number, l = 0): void {
  const { m } = a
  const v = 0.95 + m.rnd() * 0.1
  a.dans(x, y, z, l, () => m.boite(0, 0, 0, w, h, d, MAT.MARBRE, [C.pierreClaire[0] * v, C.pierreClaire[1] * v, C.pierreClaire[2] * v]))
}

export const carriere: Batir = (a, n) => {
  const { m } = a
  const R = m.rnd
  const g = (x: number, z: number) => sol(a, x, z)
  frontDeTaille(a, n + 1)

  // les éboulis au pied de la paroi, hors des places où l'on pioche
  for (let i = 0; i < 16 + n * 4; i++) {
    const x = -7 + R() * 14
    const r = 0.08 + R() * 0.16
    const z = paroi(0, x) + 0.25 + R() * 0.5
    if ([-3.5, -2.1, 0.7, 3.5].some((p) => Math.abs(x - p) < 0.65)) continue
    m.sphere(x, g(x, z) + r * 0.3, z, r, MAT.ROCHE, [214, 198, 164], 5, r * 0.7)
  }
  // éclats de taille
  const eclats = (x: number, z: number, r: number, nb: number) => {
    for (let i = 0; i < nb; i++) {
      const t = R() * 6.28
      const d = Math.sqrt(R()) * r
      const u = x + cos(t) * d
      const v = z + sin(t) * d
      a.dans(u, g(u, v) - 0.01, v, R() * 3, () => m.boite(0, 0, 0, 0.05 + R() * 0.09, 0.02 + R() * 0.03, 0.05 + R() * 0.05, MAT.UNI, C.pierreClaire))
    }
  }

  // le tas de blocs équarris, rangé en quinconce
  const DX = -5.9
  const DZ = 2.4
  for (let e = 0; e < Math.min(3, 1 + Math.ceil(n / 2)); e++)
    for (let i = 0; i < 3 - e; i++)
      for (let k = 0; k < (n >= 3 ? 2 : 1); k++) bloc(a, DX - k * 1.02, g(DX, DZ) - 0.03 + e * 0.5, DZ - 1.05 + e * 0.52 + i * 1.04, 0.94, 0.5, 0.98)

  // le chantier du tailleur : un bloc calé, dont une face est déjà dressée
  const BX = -0.6
  const BZ = 2.9
  const YB = g(BX, BZ)
  a.dans(BX, YB, BZ, 0, () => {
    for (const s of [-0.42, 0.42]) m.boite(s, 0, 0, 0.14, 0.08, 0.8, MAT.BOIS, C.bois)
    m.boite(0, 0.08, 0, 1.3, 0.42, 0.74, MAT.MARBRE, C.pierreClaire, true)
    m.boite(0.3, 0.5, 0.06, 0.66, 0.05, 0.6, MAT.ROCHE, [240, 226, 194])
    m.boite(-0.42, 0.5, 0.2, 0.34, 0.03, 0.035, MAT.BRONZE, C.bronze)
  })
  eclats(BX, BZ - 0.2, 1.3, 40)
  a.amphore(1.5, 3.7, 0.9, g(1.5, 3.7))

  if (n >= 2) {
    // la chèvre : deux jambes et un étai, le treuil entre les jambes, le bloc au bout
    const KX = 5.9
    const KZ = 2.2
    a.dans(KX, g(KX, KZ), KZ, 0, () => {
      for (const s of [-1, 1]) m.poutre([s * 1.15, -0.1, 0.95], [s * 0.06, 4.1, 0], 0.1, MAT.BOIS, C.bois, 8)
      m.poutre([0, -0.1, -1.5], [0, 4.1, 0], 0.085, MAT.BOIS, C.boisSombre, 8)
      m.poutre([-0.95, 0.74, 0.77], [0.95, 0.74, 0.77], 0.11, MAT.BOIS, C.boisClair, 12)
      for (let i = 0; i < 6; i++) m.poutre([-0.14 + i * 0.045, 0.74, 0.77], [-0.1 + i * 0.045, 0.74, 0.77], 0.135, MAT.UNI, C.creme, 12)
      m.poutre([-0.05, 3.85, 0], [0.05, 3.85, 0], 0.17, MAT.BOIS, C.boisSombre, 14)
      m.poutre([0, 3.85, 0.16], [0, 0.86, 0.74], 0.018, MAT.UNI, C.creme, 5)
      m.poutre([0, 3.85, -0.16], [0, 2.1, -0.16], 0.018, MAT.UNI, C.creme, 5)
      // l'élingue fait le tour du bloc
      for (const s of [-1, 1]) m.poutre([0, 2.12, -0.16], [s * 0.3, 1.52, -0.16], 0.016, MAT.UNI, C.creme, 5)
      for (const s of [-1, 1]) m.boite(s * 0.3, 0.99, -0.16, 0.045, 0.54, 0.7, MAT.UNI, C.creme, true)
      m.boite(0, 1, -0.16, 0.9, 0.52, 0.68, MAT.MARBRE, C.pierreClaire, true)
      // dessous, les rondins qui l'emporteront
      for (let i = 0; i < 3; i++) m.poutre([-0.5, 0.08, -0.45 + i * 0.3], [0.5, 0.08, -0.45 + i * 0.3], 0.08, MAT.BOIS, C.bois, 8)
    })
  }
  const RX = 3.5 // la rampe
  const Z1 = paroi(0, RX) - 0.1
  const Z0 = 1.3
  if (n >= 3) {
    const y0 = g(RX, Z0)
    const y1 = GRADIN + 0.04
    for (const s of [-0.62, 0.62]) {
      m.poutre([RX + s, y0 - 0.04, Z0 + 0.1], [RX + s, y1 - 0.02, Z1 - 0.1], 0.07, MAT.BOIS, C.bois, 7)
      for (const u of [0.45, 0.85]) m.poutre([RX + s, -0.1, Z0 + (Z1 - Z0) * u], [RX + s, y0 + (y1 - y0) * u, Z0 + (Z1 - Z0) * u], 0.06, MAT.BOIS, C.boisSombre, 6)
    }
    m.quad([RX - 0.6, y0, Z0], [RX + 0.6, y0, Z0], [RX + 0.6, y1, Z1], [RX - 0.6, y1, Z1], MAT.BOIS, C.boisClair)
    for (let i = 1; i < 11; i++) {
      const u = i / 11
      m.boite(RX, y0 + (y1 - y0) * u - 0.02, Z0 + (Z1 - Z0) * u, 1.16, 0.045, 0.06, MAT.BOIS, C.boisSombre)
    }
    // l'échelle du deuxième gradin, et le bloc qu'on y détache
    const ex = -0.7
    const ez = paroi(1, ex)
    for (const s of [-0.22, 0.22]) m.poutre([ex + s, GRADIN, ez + 0.5], [ex + s, GRADIN * 2 + 0.5, ez + 0.02], 0.035, MAT.BOIS, C.bois, 6)
    for (let i = 1; i < 6; i++) m.poutre([ex - 0.22, GRADIN + i * 0.27, ez + 0.5 - i * 0.079], [ex + 0.22, GRADIN + i * 0.27, ez + 0.5 - i * 0.079], 0.022, MAT.BOIS, C.boisClair, 5)
    bloc(a, -2.1, GRADIN, paroi(1, -2.1) + 0.55, 0.9, 0.5, 0.6, 0.12)
  }
  // la voie du traîneau : des madriers à demi enterrés, du front au tas
  const [ax, az, bx, bz] = [0.9, -0.5, -3.3, 1.55]
  const voie = Math.atan2(bx - ax, bz - az)
  if (n >= 3)
    for (let i = 0; i <= 11; i++) {
      const u = -0.1 + i * 0.105
      const x = ax + (bx - ax) * u
      const z = az + (bz - az) * u
      a.dans(x, g(x, z) - 0.06, z, voie, () => m.boite(0, 0, 0, 1.15, 0.085, 0.16, MAT.BOIS, C.bois))
    }
  if (n >= 4) {
    // les fûts de colonnes ébauchés pour le temple, l'un déjà cannelé
    for (let i = 0; i < 2; i++) {
      const z = 5 + i * 0.95
      a.dans(1.6, g(1.6, z) + 0.36, z, 0.03 * i, () => {
        m.poutre([-1.5, 0.06, 0], [1.5, 0.06, 0], i ? 0.36 : 0.33, MAT.MARBRE, C.marbre, 18)
        if (!i) for (let k = 0; k < 16; k++) m.poutre([-1.5, 0.06 + sin(k * 0.3927) * 0.325, cos(k * 0.3927) * 0.325], [1.5, 0.06 + sin(k * 0.3927) * 0.325, cos(k * 0.3927) * 0.325], 0.035, MAT.MARBRE, C.marbre, 6)
        for (const s of [-1, 1]) m.boite(s, -0.36, 0, 0.18, 0.14, 0.8, MAT.BOIS, C.bois)
      })
    }
    a.dans(0, g(-4, 5.4), 0, 0, () => a.charrette(-4, 5.4, 1.35, false))
    bloc(a, -4.1, g(-4, 5.4) + 0.6, 5.4, 0.7, 0.45, 0.8, 1.35)
  }

  // la pioche mord à 0.6 devant l'épaule
  type E = Parameters<typeof a.tache>[0]
  const piocher = (x: number, d: number, e = 0, charge: 'bloc' | 'pioche' = 'pioche'): E => [x + 0.21, paroi(e, x) + 0.6, NORD, d, ABATTRE, 'pioche', charge, e ? e * GRADIN : g(x, paroi(0, x) + 0.6)]
  const tasDe = (z: number): E => [DX + 0.98, z, OUEST, 1.5, PORTER, 'bloc', null, g(DX + 1, z)]
  const tailler: E[] = [
    [BX - 0.35, BZ - 0.66, SUD, 9, FRAPPER, 'taille', null, YB],
    [BX - 0.99, BZ - 0.72, SUD, 0, REPOS, null, null, YB],
    [BX - 0.96, BZ + 0.1, EST, 8, FRAPPER, 'taille', null, YB],
    [BX - 0.99, BZ - 0.72, SUD, 0, REPOS, null, null, YB],
  ]
  if (n === 1) a.tache(piocher(-2.1, 9), piocher(-3.5, 7, 0, 'bloc'), tasDe(1.7), ...tailler.slice(0, 1))
  else a.tache(piocher(-2.1, 9), piocher(-3.5, 8, 0, 'bloc'), tasDe(1.7))
  if (n >= 2) a.tache(...tailler)
  if (n === 3) a.tache(piocher(0.7, 6, 0, 'bloc'), tasDe(2.7))
  if (n >= 4)
    a.tache(
      [ax, az, voie, 3.5, PORTER, 'traineau', 'traineau', g(ax, az)],
      [bx, bz, voie, 2.5, PORTER, 'traineau', 'traineauVide', g(bx, bz)],
    )
  if (n >= 4) {
    const haut: E = [RX, Z1 - 0.35, NORD, 0, REPOS, null, null, GRADIN]
    const pied: E = [RX, Z0, NORD, 0, REPOS, null, null, g(RX, Z0)]
    const avec = (e: E): E => [e[0], e[1], e[2], e[3], e[4], e[5], 'bloc', e[7]]
    a.tache(piocher(2.1, 8, 1, 'bloc'), avec(haut), avec(pied), [4.3, 3.6, EST, 1.4, PORTER, 'bloc', null, g(4.3, 3.6)], [5.9, 3.54, NORD, 14, TIRER, 'levier', null, g(5.9, 2.2)], [4.3, 3.6, EST, 0, REPOS, null, null, g(4.3, 3.6)], pied, haut)
    bloc(a, 5.1, g(5.1, 4.4), 4.5, 0.8, 0.45, 0.7, 0.2)
  }
}

/* ────────────────────────────── LA FORGE ────────────────────────────── */

/** un lit de braises : la matière du feu, à plat */
function brasier(a: Atelier, x: number, y: number, z: number, w: number, d: number): void {
  const { m } = a
  m.panneau([[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]], [[-0.6, 0], [0.6, 0], [0.6, 0.25], [-0.6, 0.25]], [0, 1, 0], MAT.FEU, C.or)
  for (let i = 0; i < 26; i++) m.sphere(x + (m.rnd() - 0.5) * w, y + 0.01, z + (m.rnd() - 0.5) * d, 0.03 + m.rnd() * 0.035, MAT.UNI, C.noir, 5)
}

/** la hotte : un tronc de pyramide entre deux rectangles */
function hotte(a: Atelier, x: number, z: number, y0: number, w0: number, d0: number, y1: number, w1: number, d1: number, mat: number, t: Teinte): void {
  const { m } = a
  // le dos reste contre le mur
  const c = (y: number, w: number, d: number): V3[] => [[x - w / 2, y, z + d], [x + w / 2, y, z + d], [x + w / 2, y, z], [x - w / 2, y, z]]
  const [b, h] = [c(y0, w0, d0), c(y1, w1, d1)]
  for (const i of [0, 1, 3]) {
    const j = (i + 1) % 4
    m.quad(b[i], b[j], h[j], h[i], mat, t)
  }
  m.boite(x, y0 - 0.14, z + d0 / 2, w0 + 0.08, 0.15, d0 + 0.06, MAT.BOIS, C.boisSombre)
}

export const forge: Batir = (a, n) => {
  const { m } = a
  const w = [0, 4, 4.6, 5.1, 5.6][n]
  const d = 3.4
  const h = 2.55
  const riche = n >= 3
  const mur = riche ? MAT.PIERRE : MAT.MOELLON
  const tm = riche ? C.pierreClaire : C.pierre
  a.dans(-0.7, 0, -1, 0, () => {
    // l'atelier s'ouvre tout entier au sud : on y entre, et le foyer se voit de la rue
    const fz = -d / 2
    m.boite(0, 0.005, 0, w, 0.03, d, riche ? MAT.PIERRE : MAT.UNI, riche ? C.pierre : [124, 104, 78])
    if (n === 1) {
      m.boite(0.7, 0, fz, 2.2, 1.5, 0.24, MAT.MOELLON, C.pierre)
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) m.poutre([x, 0, z], [x, h, z], 0.1, MAT.BOIS, C.bois, 8)
    } else {
      m.boite(0, 0, fz, w + 0.24, h, 0.24, mur, tm)
      for (const s of [-1, 1]) m.boite((s * w) / 2, 0, 0, 0.24, h, d, mur, tm)
    }
    for (const s of n >= 4 ? [-1, 1] : []) a.colonne(s * 1.75 - 0.15, d / 2 - 0.02, 0, h - 0.18, 0.14)
    if (n === 2 || n === 3) for (const s of [-1, 1]) m.poutre([(s * w) / 2, h - 0.75, d / 2], [s * (w / 2 - 0.7), h - 0.1, d / 2], 0.055, MAT.BOIS, C.boisSombre, 6)
    m.boite(0, h - 0.18, d / 2, w + 0.3, 0.2, 0.24, n >= 4 ? MAT.MARBRE : MAT.BOIS, n >= 4 ? C.marbre : C.bois, true)
    m.toit(0, h, 0, w + 0.24, d + 0.1, 1.2, riche ? MAT.TUILE : MAT.CHAUME, riche ? C.toit : C.chaume, tm, n === 1 ? MAT.BOIS : mur)
    for (const u of [-0.32, 0, 0.32]) {
      m.boite(u * w, h - 0.12, 0, 0.13, 0.15, d, MAT.BOIS, C.bois, true)
      m.poutre([u * w, h, 0], [u * w, h + 1.15, 0], 0.05, MAT.BOIS, C.boisSombre, 6)
    }

    // le foyer sous sa hotte
    const FX = 0.75
    const F0 = fz + 0.12
    m.boite(FX, 0, F0 + 0.5, 1.5, 0.44, 1, MAT.MOELLON, C.pierreSombre)
    for (const s of [-1, 1]) m.boite(FX + s * 0.68, 0.44, F0 + 0.5, 0.14, 0.1, 1, MAT.PIERRE, C.pierre)
    m.boite(FX, 0.44, F0 + 0.95, 1.5, 0.05, 0.1, MAT.PIERRE, C.pierre)
    m.boite(FX, 0.44, F0 + 0.05, 1.5, 1.1, 0.1, MAT.UNI, [58, 46, 38])
    brasier(a, FX, 0.5, F0 + 0.48, 1.2, 0.8)
    for (const [x, z, f] of [[-0.32, 0.35, 0.42], [0.08, 0.3, 0.6], [0.36, 0.42, 0.38]]) a.flamme(FX + x, 0.48, F0 + z, f, 0)
    a.feux.push([...m.monde([FX, 0.95, F0 + 0.6]), 2.4])
    hotte(a, FX, F0, 1.6, 1.6, 1.05, 2.6, 0.62, 0.62, MAT.MOELLON, riche ? C.argile : C.pierre)
    m.boite(FX, 2.6, F0 + 0.31, 0.62, 1.5 + n * 0.2, 0.62, MAT.MOELLON, riche ? C.argile : C.pierre)
    m.boite(FX, 4.1 + n * 0.2, F0 + 0.31, 0.78, 0.12, 0.78, MAT.PIERRE, C.pierreClaire)
    a.fumee(FX, 4.4 + n * 0.2, F0 + 0.31, 1.3 + n * 0.2)

    // la caisse du soufflet et sa tuyère : le plateau est dans les mains du souffleur
    const SZ = F0 + 0.52
    a.dans(-0.72, 0, SZ, 0, () => {
      for (const x of [-0.36, 0.36]) for (const z of [-0.26, 0.26]) m.poutre([x, 0, z], [x, 0.3, z], 0.035, MAT.BOIS, C.bois, 6)
      m.boite(0, 0.2, 0, 0.94, 0.06, 0.66, MAT.BOIS, C.boisClair, true)
      for (const s of [-1, 1]) {
        m.boite(0, 0.26, s * 0.31, 0.94, 0.2, 0.04, MAT.BOIS, C.bois)
        m.boite(s * 0.45, 0.26, 0, 0.04, 0.2, 0.6, MAT.BOIS, C.bois)
      }
      m.boite(0, 0.27, 0, 0.84, 0.14, 0.56, MAT.TISSU, C.boisSombre)
      m.poutre([0.45, 0.36, 0], [0.92, 0.47, 0], 0.075, MAT.BRONZE, C.bronze, 10, 0.045)
    })

    // l'enclume sur son billot, la bigorne vers l'est
    const EX = -0.25
    const EZ = 0.35
    m.cylindre(EX, 0, EZ, 0.25, 0.3, 12, MAT.BOIS, C.bois)
    m.poutre([EX - 0.001, 0.22, EZ], [EX, 0.26, EZ], 0.262, MAT.BRONZE, C.bronze, 12)
    m.boite(EX, 0.3, EZ, 0.3, 0.09, 0.2, MAT.BRONZE, C.pierreSombre)
    m.boite(EX, 0.38, EZ, 0.46, 0.155, 0.22, MAT.BRONZE, C.pierreSombre, true)
    m.poutre([EX + 0.22, 0.475, EZ], [EX + 0.46, 0.505, EZ], 0.055, MAT.BRONZE, C.pierreSombre, 9, 0.012)

    // l'auge de trempe
    const QX = 1.45
    const QZ = 0.75
    m.boite(QX, 0, QZ, 0.8, 0.08, 0.5, MAT.PIERRE, C.pierre)
    for (const s of [-1, 1]) {
      m.boite(QX, 0, QZ + s * 0.22, 0.8, 0.42, 0.07, MAT.PIERRE, C.pierreClaire)
      m.boite(QX + s * 0.37, 0, QZ, 0.07, 0.42, 0.44, MAT.PIERRE, C.pierreClaire)
    }
    m.boite(QX, 0.3, QZ, 0.68, 0.06, 0.38, MAT.BRONZE, [58, 88, 98])

    // les outils au mur du fond, le charbon dans son coin
    if (n >= 2) {
      const zo = fz + 0.17
      m.boite(-w / 2 + 0.95, 1.62, zo, 1.3, 0.07, 0.06, MAT.BOIS, C.boisSombre, true)
      for (let i = 0; i < 4; i++) {
        const x = -w / 2 + 0.5 + i * 0.3
        m.poutre([x, 1.1, zo + 0.03], [x, 1.68, zo + 0.03], 0.015, i % 2 ? MAT.BRONZE : MAT.BOIS, i % 2 ? C.pierreSombre : C.boisClair, 5)
        if (i % 2) m.poutre([x + 0.05, 1.1, zo + 0.03], [x - 0.02, 1.5, zo + 0.03], 0.013, MAT.BRONZE, C.pierreSombre, 5)
        else m.boite(x, 1.08, zo + 0.04, 0.17, 0.1, 0.08, MAT.BRONZE, C.pierreSombre, true)
      }
      for (let i = 0; i < 22; i++) m.sphere(w / 2 - 0.5 + (m.rnd() - 0.5) * 0.5, 0.05 + m.rnd() * 0.2, fz + 0.45 + (m.rnd() - 0.5) * 0.45, 0.1, MAT.UNI, C.noir, 5, 0.08)
    }
    if (riche)
      // le râtelier d'armes, contre le mur de l'ouest, au-dehors
      a.dans(-w / 2 - 0.35, 0, -0.1, OUEST, () => {
        for (const s of [-1, 1]) m.poutre([s * 1.1, 0, 0], [s * 1.1, 1.35, -0.05], 0.05, MAT.BOIS, C.bois, 6)
        for (const y of [0.35, 1.2]) m.boite(0, y, -0.02, 2.3, 0.07, 0.08, MAT.BOIS, C.boisSombre, true)
        for (let i = 0; i < 6; i++) {
          const x = -0.95 + i * 0.38
          m.poutre([x, 0, 0.2], [x, 1.95, -0.02], 0.018, MAT.BOIS, C.boisClair, 5)
          m.poutre([x, 1.93, -0.018], [x, 2.2, -0.05], 0.035, MAT.BRONZE, C.bronze, 5, 0.002)
        }
        for (const s of [-0.55, 0.55]) m.poutre([s, 0.7, 0.16], [s, 0.72, 0.24], 0.34, MAT.BRONZE, C.bronze, 20, 0.25)
      })
    if (n >= 4) for (const s of [-1, 1]) m.tour(s * (w / 2 + 0.35), h + 1.2 + 0.12, 0, [[0.12, 0], [0.2, 0.2], [0.02, 0.55]], 8, MAT.BRONZE, C.or)

    // le four à bronze, dehors : sa gueule rougeoie au sud
    const OX = w / 2 + 1.25
    const OZ = -0.2
    if (n >= 2) {
      const H = 1.7 + n * 0.25
      m.tour(OX, 0, OZ, [[0.95, 0], [0.98, 0.7], [0.72, 1.35], [0.42, H], [0.44, H + 0.12], [0.3, H + 0.12], [0.26, H - 0.5]], 18, MAT.MOELLON, riche ? C.argile : C.pierre)
      a.dans(OX, 0, OZ + 0.93, 0, () => {
        for (const s of [-1, 1]) m.boite(s * 0.4, 0, 0, 0.2, 0.75, 0.36, MAT.PIERRE, C.pierreClaire)
        m.boite(0, 0.75, 0, 1.04, 0.18, 0.38, MAT.PIERRE, C.pierreClaire, true)
        m.boite(0, 0, 0.04, 0.6, 0.34, 0.36, MAT.PIERRE, C.pierreSombre)
        m.boite(0, 0.3, -0.04, 0.6, 0.45, 0.1, MAT.UNI, C.noir)
        brasier(a, 0, 0.36, 0.1, 0.56, 0.24)
        a.flamme(0, 0.34, 0.06, 0.42, 1.3)
      })
      a.fumee(OX, H + 0.3, OZ, 0.9)
    }

    // les lingots, sur leur palette
    const LX = -1.7
    const LZ = 2.9
    if (n >= 2) {
      m.boite(LX, 0, LZ, 1, 0.08, 0.7, MAT.BOIS, C.bois)
      for (let i = 0; i < n * 5; i++) {
        const e = Math.floor(i / 6)
        a.dans(LX - 0.32 + (i % 3) * 0.32, 0.08 + e * 0.1, LZ - 0.17 + (Math.floor(i / 3) % 2) * 0.33, 0, () => m.boite(0, 0, 0, 0.27, 0.09, 0.3, MAT.BRONZE, C.bronze))
      }
    }
    // les moules où l'on coule, l'établi où l'on dresse les boucliers
    const VX = OX - 0.1
    const VZ = 2.5
    if (n >= 4) {
      m.boite(VX, 0, VZ, 1.1, 0.34, 0.5, MAT.PIERRE, C.pierre)
      for (let i = 0; i < 3; i++) braise(m, VX - 0.33 + i * 0.33, 0.342, VZ, 0.22, 0.02, 0.34, 0.5 + i * 0.09)
      m.tour(LX + 3.1, 0, LZ + 0.2, [[0.3, 0], [0.42, 0.4], [0.4, 0.46], [0, 0.4]], 14, MAT.BRONZE, C.bronze)
    }

    // le forgeron se tient dos au feu : l'enclume, le brasier et l'auge à un pas
    const battre = (s: number): Parameters<typeof a.tache>[0] => [EX - 0.1, EZ - 0.38, SUD, s, FRAPPER, 'forgeage', null, 0.03]
    const chauffer: Parameters<typeof a.tache>[0] = [FX + 0.05, F0 + 1.3, NORD, 3.5, REMUER, 'pinces', 'pinces', 0.03]
    const tremper: Parameters<typeof a.tache>[0] = [QX - 0.2, QZ - 0.45, SUD, 3, TREMPER, 'pinces', null, 0.03]
    const souffler = (s: number): Parameters<typeof a.tache>[0] => [-1.5, SZ, EST, s, TIRER, 'soufflet', null, 0.03]
    const allee: Parameters<typeof a.tache>[0] = [-1.2, -0.1, SUD, 0, REPOS, null, null, 0.03]
    if (riche) a.tache(battre(10), chauffer, battre(7), [FX + 0.05, F0 + 1.3, NORD, 2.5, REMUER, 'pinces', 'pinces', 0.03], tremper)
    else a.tache(battre(9), allee, souffler(6), allee, chauffer, battre(6), tremper)
    const aller: Parameters<typeof a.tache>[0] = [-1.2, 2.15, SUD, 0, REPOS, null, null]
    // on contourne l'angle du mur, puis les moules
    const coin = (charge: 'lingots' | 'pinces' | null): Parameters<typeof a.tache>[0] => [w / 2 + 0.26, d / 2 + 0.45, EST, 0, REPOS, null, charge]
    const nourrir = [n >= 4 ? OX - 0.55 : OX, OZ + 1.6, NORD] as const
    if (riche) a.tache(souffler(11), allee, aller, [LX + 0.3, LZ - 0.65, SUD, 1.4, REPOS, null, 'lingots'], coin('lingots'), [...nourrir, 1.6, PORTER, 'lingots', null], coin(null), aller, allee)
    if (n >= 4) {
      a.tache([OX + 0.42, OZ + 1.65, NORD, 6, REMUER, 'pinces', 'pinces'], coin('pinces'), [VX - 0.95, VZ + 0.1, EST, 3, REMUER, 'pinces', 'lingots'], [LX + 0.9, LZ + 0.05, OUEST, 1.4, PORTER, 'lingots', null], [LX + 2.86, LZ - 0.35, SUD, 7, FRAPPER, 'marteau', null], coin(null))
      a.tache([VX - 0.95, VZ + 0.1, EST, 4, REMUER, 'pinces', 'lingots'], [LX + 0.9, LZ + 0.05, OUEST, 1.4, PORTER, 'lingots', null])
    }
  })
}
