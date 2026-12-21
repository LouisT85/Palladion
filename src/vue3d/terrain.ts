import type { Allure } from '../game/allure'
import { MAP } from '../game/data'
import type { BuildingId } from '../game/types'
import { alea } from '../components/map/art'
import { hex, C, MAT, Maillage, OS } from './maillage'
import { borne, bruit, fbm, lisse, mix, norm, type V3 } from './maths'

/*
 * ═══════════════════════════ LA TROADE EN RELIEF ═══════════════════════════
 *
 * La carte SVG est une vue OBLIQUE : son ellipse de rempart est un cercle vu de
 * biais. On la redresse donc - l'écart nord-sud est rendu à sa vraie longueur -
 * et l'enceinte redevient ronde. La table de conversion est unique, pour que les
 * combattants du store marchent ici exactement où ils marchent sur la carte.
 */
export const R_MUR = 33
const KX = R_MUR / MAP.mur.rx
const KZ = R_MUR / MAP.mur.ry
export function versMonde(x: number, y: number): [number, number] {
  return [(x - MAP.mur.cx) * KX, (y - MAP.mur.cy) * KZ]
}

/** niveau de la mer */
export const Y_EAU = -0.55
/** celui de la douve, plus bas : on doit voir l'eau sous l'arche du pont */
export const Y_DOUVE = -0.85
export const DOUVE: [number, number] = [35.4, 38.8]
/** le tablier du pont, dans l'axe de la porte : emprise, demi-largeur, dessus */
export const PONT = { x0: 34.85, x1: 39.9, demi: 2, y: 0.04 }
const surPont = (x: number, z: number, marge = 0) => x > PONT.x0 - marge && x < PONT.x1 + marge && Math.abs(z) < PONT.demi + marge

/** où s'élève chaque édifice : le plan de la carte, desserré là où le volume l'exige */
export const LIEUX: Record<BuildingId, { x: number; z: number; lacet: number; r: number; h: number }> = {
  agora: { x: -1, z: 0, lacet: 0, r: 8, h: 5 },
  remparts: { x: 33, z: 0, lacet: Math.PI / 2, r: 6, h: 8 },
  maisons: { x: -15, z: 12.5, lacet: 0.12, r: 7.2, h: 5 },
  ferme: { x: -17, z: 47, lacet: 0.1, r: 8, h: 6 },
  scierie: { x: 41, z: -35, lacet: -0.35, r: 7.5, h: 5 },
  carriere: { x: -45, z: -33, lacet: 0.5, r: 9, h: 8 },
  forge: { x: 12.5, z: -15, lacet: -0.35, r: 5.6, h: 5 },
  caserne: { x: 15, z: 12.5, lacet: -0.3, r: 6.4, h: 5 },
  temple: { x: -11, z: -16.5, lacet: 0.16, r: 9, h: 9 },
  port: { x: -35.5, z: 45, lacet: -0.753, r: 9, h: 6 },
  redoute: { x: 0, z: 23, lacet: 0, r: 5.8, h: 6 },
}

/** distance signée au rivage : négative sur terre, positive au large (sud-ouest) */
export function auLarge(x: number, z: number): number {
  const dx = x + 45
  const dz = z - 35
  const s = dx * 0.729 + dz * 0.684
  const d = dx * -0.684 + dz * 0.729
  return d + Math.sin(s * 0.055 + 1) * 3.2 + (bruit(s * 0.11 + 40, 2) - 0.5) * 5 - 2.2 + Math.max(0, Math.abs(s) - 70) * 0.05
}

/** là où l'on pose le pied : le sol, ou le tablier du pont quand une douve passe dessous */
export function hauteur(x: number, z: number, douve = false): number {
  return douve && surPont(x, z) ? PONT.y : lit(x, z, douve)
}

/** le terrain tel qu'il est creusé, fond de douve compris */
export function lit(x: number, z: number, douve = false): number {
  const r = Math.hypot(x, z)
  let h = 0
  // des ondulations, nulles sous la ville
  const hors = lisse(40, 78, r)
  // jamais sous le niveau de la plaine : une cuvette passerait pour une grève
  h += hors * (Math.log(1 + Math.exp((fbm(x * 0.028 + 5, z * 0.028, 4) - 0.44) * 12)) * 1.5 - 0.35 + (fbm(x * 0.11, z * 0.11 + 7, 2) - 0.3) * 0.9)
  h = Math.max(h, -0.05)
  // la chaîne de l'Ida au nord, des collines ailleurs
  const nord = lisse(-0.05, 0.62, -z / (r || 1) + (bruit(x * 0.01, z * 0.01) - 0.5) * 0.3)
  if (r > 90) {
    let cr = 0
    let a = 0.55
    let px = x * 0.0088 + 3.3
    let pz = z * 0.0088
    for (let i = 0; i < 5; i++) {
      const n = 1 - Math.abs(bruit(px, pz) * 2 - 1)
      cr += n * n * a
      a *= 0.47
      px = px * 2.05 + 7
      pz = pz * 2.05 + 3
    }
    h += lisse(100, 310, r) * (nord * cr * 46 + (1 - nord) * cr * 19)
    const ida = Math.exp(-((x + 30) ** 2 + (z + 330) ** 2) / 6200)
    h += ida * (30 + cr * 34) * lisse(120, 220, r)
  }
  const m = auLarge(x, z)
  const mer = lisse(-6, 15, m)
  // les reliefs s'effacent en approchant de la côte
  h = mix(h * lisse(2, -38, m), -5.5 - Math.min(9, Math.max(0, m) * 0.05), mer)
  if (douve && r > DOUVE[0] - 0.8 && r < DOUVE[1] + 0.8) {
    const c = lisse(DOUVE[0] - 0.4, DOUVE[0] + 0.5, r) * lisse(DOUVE[1] + 0.4, DOUVE[1] - 0.5, r)
    h -= c * 1.9
  }
  return h
}

const ANG = 384
function rayons(): number[] {
  const l: number[] = [0.01]
  for (let r = 2; r < 34; r += 2) l.push(r)
  for (let r = 34; r < 40.2; r += 0.28) l.push(r)
  for (let r = 41; r < 72; r += 0.9) l.push(r)
  for (let r = 72, p = 1; r < 760; r += p, p *= 1.036) l.push(r)
  return l
}

export function maillerTerrain(douve: boolean): Maillage {
  const m = new Maillage(1)
  const R = rayons()
  const e = 0.35
  for (const r of R)
    for (let i = 0; i <= ANG; i++) {
      const a = (i / ANG) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const y = lit(x, z, douve)
      const d = e + r * 0.004
      const n = norm([lit(x - d, z, douve) - lit(x + d, z, douve), 2 * d, lit(x, z - d, douve) - lit(x, z + d, douve)])
      m.sommet([x, y, z], n, [255, 255, 255], x, z, MAT.SOL)
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < ANG; i++) {
      const k = j * (ANG + 1) + i
      m.idx.push(k, k + 1, k + ANG + 2, k, k + ANG + 2, k + ANG + 1)
    }
  return m
}

/** la mer Égée : une nappe polaire centrée sur la baie, fine au bord, large au loin */
export function maillerMer(): [Float32Array, Uint32Array] {
  const v: number[] = []
  const id: number[] = []
  const cx = -45
  const cz = 45
  const R: number[] = [0]
  for (let r = 1.2, p = 1.2; r < 760; r += p, p *= 1.03) R.push(r)
  const N = 220
  for (const r of R)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      const rc = Math.hypot(x, z)
      // jamais d'eau de mer sous la ville ni dans les creux de l'arrière-pays
      const f = rc < 40 || auLarge(x, z) < -8 ? -1 : Y_EAU - hauteur(x, z)
      v.push(x, Y_EAU, z, f)
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i
      const t = [k, k + 1, k + N + 2, k + N + 1]
      if (t.every((q) => v[q * 4 + 3] < -0.6)) continue
      id.push(t[0], t[1], t[2], t[0], t[2], t[3])
    }
  return [new Float32Array(v), new Uint32Array(id)]
}

export function maillerDouve(): [Float32Array, Uint32Array] {
  const v: number[] = []
  const id: number[] = []
  const N = 360
  const L = 9
  for (let j = 0; j <= L; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const r = mix(DOUVE[0] - 0.6, DOUVE[1] + 0.6, j / L)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      v.push(x, Y_DOUVE, z, Y_DOUVE - lit(x, z, true))
    }
  for (let j = 0; j < L; j++)
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i
      id.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1)
    }
  return [new Float32Array(v), new Uint32Array(id)]
}

// ── Le plan du sol ───────────────────────────────────────────────────────────

export const SOL_PX = 640
export const SOL_U = 170

/** parcelles de la ferme, en repère du monde : centre, dimensions, lacet */
export function parcelles(niveau: number): { x: number; z: number; w: number; d: number; a: number }[] {
  const t = [
    { x: -5.5, z: 47.5, w: 8, d: 7, a: 0.1 },
    { x: 4.5, z: 49, w: 9, d: 8, a: 0.04 },
    { x: -6, z: 56.5, w: 9, d: 7, a: 0.12 },
    { x: 5, z: 58.5, w: 9, d: 7.5, a: 0.06 },
  ]
  return t.slice(0, niveau)
}

/** l'enclos des moutons, à l'est des champs */
export const ENCLOS = { x: 14.5, z: 45.85 }

export const ROUTES: [number, number][][] = [
  [[86, 9], [66, 5], [50, 0.5], [38, 0], [28, 0], [16, 1.5], [6, 2.5]],
  [[6, 2.5], [-2, 6], [-9, 9.5], [-15, 12.5]],
  [[4, 2], [9, 7], [15, 12.5]],
  [[4, -1], [8, -8], [12.5, -14]],
  [[-3, -3], [-7, -8], [-10, -12]],
  [[1, 5], [0.5, 12], [0, 20]],
  [[43, 1], [44, 12], [38, 25], [24, 37], [8, 42.5], [-8, 43], [-19, 43.5], [-29, 43], [-35, 44.5]],
  [[43, -1], [46, -14], [44, -26], [41, -33]],
  [[44, -25], [30, -39], [8, -45], [-18, -44], [-34, -38], [-44, -32]],
]

export function versRoute(x: number, z: number): number {
  let d = 1e9
  for (const r of ROUTES)
    for (let i = 0; i < r.length - 1; i++) {
      const [ax, az] = r[i]
      const bx = r[i + 1][0] - ax
      const bz = r[i + 1][1] - az
      const t = borne(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1)
      d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t))
    }
  return d
}

export interface PlanSol {
  px: Uint8Array
  /** vrai si l'herbe peut pousser là */
  herbe: (x: number, z: number) => boolean
}

export function dessinerSol(niv: Record<BuildingId, number>): PlanSol {
  const calque = (f: (g: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
    const c = document.createElement('canvas')
    c.width = c.height = SOL_PX
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.fillStyle = '#000'
    g.fillRect(0, 0, SOL_PX, SOL_PX)
    const k = SOL_PX / SOL_U
    g.setTransform(k, 0, 0, k, SOL_PX / 2, SOL_PX / 2)
    g.lineCap = g.lineJoin = 'round'
    f(g)
    return g.getImageData(0, 0, SOL_PX, SOL_PX).data
  }
  const tracer = (g: CanvasRenderingContext2D, r: [number, number][]) => {
    g.beginPath()
    g.moveTo(...r[0])
    for (let i = 1; i < r.length - 1; i++) g.quadraticCurveTo(...r[i], (r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2)
    g.lineTo(...r[r.length - 1])
    g.stroke()
  }
  const rond = (g: CanvasRenderingContext2D, x: number, z: number, rx: number, rz = rx, a = 0) => {
    g.beginPath()
    g.ellipse(x, z, rx, rz, a, 0, 7)
    g.fill()
  }
  const rect = (g: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, a: number) => {
    g.save()
    g.translate(x, z)
    g.rotate(-a)
    g.fillRect(-w / 2, -d / 2, w, d)
    g.restore()
  }
  const ids = (Object.keys(LIEUX) as BuildingId[]).filter((b) => b !== 'remparts')
  const chemins = calque((g) => {
    g.filter = 'blur(4px)'
    g.strokeStyle = '#fff'
    g.lineWidth = 2
    ROUTES.forEach((r, i) => {
      g.lineWidth = i === 0 ? 3 : 1.7
      tracer(g, r)
    })
    g.fillStyle = '#c8c8c8'
    for (const b of ids) if (niv[b] > 0 && b !== 'port') rond(g, LIEUX[b].x, LIEUX[b].z, LIEUX[b].r * 0.95)
    g.filter = 'blur(9px)'
    g.fillStyle = '#6a6a6a'
    rond(g, 0, 3, 13, 9)
    // la terre battue au pied du rempart
    g.strokeStyle = '#777'
    g.lineWidth = 2.4
    if (niv.remparts > 0) {
      g.beginPath()
      g.arc(0, 0, 30.5, 0, 7)
      g.stroke()
    }
  })
  const dalles = calque((g) => {
    g.filter = 'blur(1.5px)'
    g.fillStyle = '#fff'
    g.strokeStyle = '#fff'
    if (niv.agora >= 3) rect(g, -1, 1.2, 17.5, 12.5, 0)
    else if (niv.agora === 2) rect(g, -1, 1.5, 11, 8, 0)
    if (niv.temple >= 3) rect(g, -11, -15, 17.5, 15.5, LIEUX.temple.lacet)
    if (niv.remparts >= 4) {
      g.lineWidth = 2.6
      tracer(g, ROUTES[0].slice(2))
      g.lineWidth = 1.6
      for (const i of [1, 2, 3, 4, 5]) tracer(g, ROUTES[i])
    }
  })
  const usure = calque((g) => {
    g.filter = 'blur(5px)'
    g.fillStyle = '#fff'
    for (const b of ids) if (niv[b] > 0 && b !== 'port') rond(g, LIEUX[b].x, LIEUX[b].z, LIEUX[b].r * 0.55)
    g.strokeStyle = '#fff'
    g.lineWidth = 1.8
    if (niv.remparts > 0) {
      g.beginPath()
      g.arc(0, 0, 33, 0.1, 6.18)
      g.stroke()
    }
  })
  const labours = calque((g) => {
    g.filter = 'blur(1px)'
    g.fillStyle = '#fff'
    for (const p of parcelles(niv.ferme)) rect(g, p.x, p.z, p.w, p.d, p.a)
  })
  const px = new Uint8Array(SOL_PX * SOL_PX * 4)
  for (let i = 0; i < px.length; i += 4) {
    px[i] = chemins[i]
    px[i + 1] = dalles[i]
    px[i + 2] = usure[i]
    px[i + 3] = labours[i]
  }
  return {
    px,
    herbe: (x, z) => {
      const u = Math.floor((x / SOL_U + 0.5) * SOL_PX)
      const v = Math.floor((z / SOL_U + 0.5) * SOL_PX)
      if (u < 0 || v < 0 || u >= SOL_PX || v >= SOL_PX) return true
      const i = (v * SOL_PX + u) * 4
      return px[i] < 90 && px[i + 1] < 60 && px[i + 3] < 60
    },
  }
}

// ── Les plantes ──────────────────────────────────────────────────────────────

/** une masse de feuillage : des touffes orientées au hasard, éclairées comme un volume */
function houppier(m: Maillage, x: number, y: number, z: number, rx: number, ry: number, nb: number, taille: number, t: readonly [number, number, number], pointu = 0): void {
  const R = m.rnd
  for (let i = 0; i < nb; i++) {
    const v = R() * 2 - 1
    const a = R() * Math.PI * 2
    const s = Math.sqrt(1 - v * v)
    const k = 0.62 + 0.38 * Math.sqrt(R())
    const eff = pointu ? mix(1, 1 - (v * 0.5 + 0.5), pointu) + 0.06 : 1
    const n: V3 = norm([Math.cos(a) * s, v * 0.85 + 0.12, Math.sin(a) * s])
    const c: V3 = [x + Math.cos(a) * s * rx * k * eff, y + v * ry * k, z + Math.sin(a) * s * rx * k * eff]
    const d: V3 = norm([R() - 0.5, R() - 0.5, R() - 0.5])
    const u: V3 = norm([d[1] * n[2] - d[2] * n[1] + 0.01, d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]])
    const w: V3 = norm([
      n[1] * u[2] - n[2] * u[1] + (R() - 0.5) * 0.9,
      n[2] * u[0] - n[0] * u[2] + (R() - 0.5) * 0.9,
      n[0] * u[1] - n[1] * u[0] + (R() - 0.5) * 0.9,
    ])
    const T = taille * (0.7 + R() * 0.6)
    const pt = (p: number, q: number): V3 => [c[0] + (u[0] * p + w[0] * q) * T, c[1] + (u[1] * p + w[1] * q) * T, c[2] + (u[2] * p + w[2] * q) * T]
    // le bas et le cœur du houppier restent dans l'ombre
    const o = (0.62 + 0.38 * (v * 0.5 + 0.5)) * (0.55 + 0.45 * k) * (0.86 + R() * 0.28)
    const col: [number, number, number] = [Math.min(255, t[0] * o), Math.min(255, t[1] * o), Math.min(255, t[2] * o)]
    m.panneau([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], [[-1, -1], [1, -1], [1, 1], [-1, 1]], n, MAT.FEUILLE, col, [130, 190, 255, 190])
  }
}

function branches(m: Maillage, h: number, r: number, nb: number, l: number): void {
  const R = m.rnd
  m.poutre([0, -0.3, 0], [0.1, h, 0.05], r, MAT.BOIS, C.boisSombre, 7, r * 0.6)
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * 6.28 + R()
    const y = h * (0.6 + 0.4 * R())
    const b: V3 = [Math.cos(a) * l, y + l * (0.6 + R() * 0.5), Math.sin(a) * l]
    m.poutre([0.06, y, 0.03], b, r * 0.45, MAT.BOIS, C.boisSombre, 5, r * 0.16)
    for (let j = 0; j < 3; j++) {
      const a2 = a + (R() - 0.5) * 2.2
      m.poutre(b, [b[0] + Math.cos(a2) * l * 0.6, b[1] + l * (0.2 + R() * 0.5), b[2] + Math.sin(a2) * l * 0.6], r * 0.16, MAT.BOIS, C.boisSombre, 4, r * 0.04)
    }
  }
}

export type Saison3D = 'printemps' | 'ete' | 'automne' | 'hiver'
export const ESSENCES = ['cypres', 'olivier', 'chene', 'pin', 'buisson'] as const
export type Essence = (typeof ESSENCES)[number]

export function plante(e: Essence, saison: Saison3D): Maillage {
  const m = new Maillage(11 + ESSENCES.indexOf(e))
  const R = m.rnd
  if (e === 'cypres') {
    m.poutre([0, -0.3, 0], [0, 1, 0], 0.13, MAT.BOIS, C.boisSombre, 6)
    houppier(m, 0, 3.1, 0, 0.74, 2.7, 420, 0.24, [62, 92, 54], 0.75)
  } else if (e === 'olivier') {
    m.poutre([0, -0.3, 0], [0.22, 0.8, 0.05], 0.24, MAT.BOIS, C.boisSombre, 7, 0.16)
    m.poutre([0.22, 0.8, 0.05], [-0.35, 1.7, 0.1], 0.14, MAT.BOIS, C.boisSombre, 5, 0.07)
    m.poutre([0.22, 0.8, 0.05], [0.7, 1.7, -0.2], 0.13, MAT.BOIS, C.boisSombre, 5, 0.06)
    const t: V3 = saison === 'hiver' ? [122, 134, 108] : [140, 155, 104]
    houppier(m, -0.35, 2.05, 0.1, 0.95, 0.68, 190, 0.21, t)
    houppier(m, 0.7, 2.1, -0.2, 0.85, 0.62, 170, 0.21, t)
    houppier(m, 0.1, 2.5, 0.15, 0.8, 0.5, 120, 0.2, t)
  } else if (e === 'chene') {
    branches(m, 1.9, 0.24, 6, 1.15)
    if (saison !== 'hiver') {
      const t: V3 = saison === 'automne' ? [196, 122, 48] : saison === 'printemps' ? [120, 156, 66] : [96, 130, 58]
      const t2: V3 = saison === 'automne' ? [172, 88, 40] : [t[0] * 0.92, t[1] * 0.96, t[2] * 0.9]
      houppier(m, 0, 3.5, 0, 1.5, 1.1, 330, 0.29, t)
      for (let i = 0; i < 5; i++) houppier(m, Math.cos(i * 1.26) * 1.15, 2.85 + R() * 0.6, Math.sin(i * 1.26) * 1.15, 0.95, 0.72, 130, 0.27, i % 2 ? t : t2)
    }
  } else if (e === 'pin') {
    m.poutre([0, -0.3, 0], [0.25, 3.7, 0], 0.17, MAT.BOIS, C.bois, 6, 0.08)
    const t: V3 = [70, 102, 58]
    for (let i = 0; i < 5; i++) houppier(m, 0.1 + i * 0.03, 1.55 + i * 0.72, 0, 1.35 - i * 0.24, 0.34, 130, 0.26, t)
  } else {
    houppier(m, 0, 0.35, 0, 0.6, 0.45, 110, 0.18, saison === 'automne' ? [150, 112, 58] : [104, 124, 66])
  }
  return m
}

export function touffe(ble: boolean): Maillage {
  const m = new Maillage(ble ? 31 : 30)
  const R = m.rnd
  for (let i = 0; i < (ble ? 7 : 5); i++) {
    const a = R() * 6.28
    const x = (R() - 0.5) * (ble ? 0.42 : 0.34)
    const z = (R() - 0.5) * (ble ? 0.42 : 0.34)
    const h = ble ? 0.75 + R() * 0.2 : 0.16 + R() * 0.2
    const w = ble ? 0.03 : 0.022
    const dx = Math.cos(a) * w
    const dz = Math.sin(a) * w
    const px = (R() - 0.5) * 0.22
    const pz = (R() - 0.5) * 0.22
    const hx = ble ? 1.5 : 0.12
    m.panneau(
      [[x - dx, -0.03, z - dz], [x + dx, -0.03, z + dz], [x + px + dx * hx, h, z + pz + dz * hx], [x + px - dx * hx, h, z + pz - dz * hx]],
      [[0, 0], [1, 0], [1, 1], [0, 1]],
      [0, 1, 0], MAT.HERBE, [255, 255, 255], [0, 0, 255, 255],
    )
  }
  return m
}

export interface Semis {
  [cle: string]: Float32Array
}

/** répartit arbres, herbe et blés ; tout est tiré d'une graine fixe */
export function semer(niv: Record<BuildingId, number>, saison: Saison3D, sol: PlanSol): Semis {
  const R = alea(77)
  const l: Record<string, number[]> = { cypres: [], olivier: [], chene: [], pin: [], buisson: [], touffe: [], ble: [], rocher: [] }
  const douve = niv.remparts >= 3
  const planter = (e: string, x: number, z: number, k: number, y = lit(x, z, douve)) => {
    const t = 0.86 + R() * 0.28
    l[e].push(x, y, z, R() * 6.28, t, t, t * (0.9 + R() * 0.2), k, R() * 6.28, 0, 0, 0)
  }
  const batis = Object.entries(LIEUX).filter(([b]) => b !== 'remparts').map(([, v]) => v)
  const champ = (x: number, z: number) =>
    (Math.abs(x - ENCLOS.x) < 4.5 && Math.abs(z - ENCLOS.z) < 4) || parcelles(4).some((p) => Math.abs(x - p.x) < p.w / 2 + 1.4 && Math.abs(z - p.z) < p.d / 2 + 1.4)
  // une clairière s'ouvre devant la scierie, sinon sa propre forêt la cache
  const clairiere = (x: number, z: number) => Math.abs(x - LIEUX.scierie.x + 2) < 11 && z > LIEUX.scierie.z - 5 && z < LIEUX.scierie.z + 17
  const libre = (x: number, z: number, marge: number) =>
    !clairiere(x, z) &&
    auLarge(x, z) < -7 && !champ(x, z) && versRoute(x, z) > 1.8 + marge * 0.4 && batis.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + marge)
  // la plaine : bosquets clairsemés
  for (let i = 0; i < 900; i++) {
    const a = R() * 6.28
    const r = 43 + Math.pow(R(), 0.8) * 105
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const f = bruit(x * 0.045 + 3, z * 0.045)
    if (f < 0.5 && R() > 0.14) continue
    if (!libre(x, z, 2)) continue
    const nord = z < -30
    const q = R()
    planter(nord ? (q < 0.55 ? 'pin' : q < 0.8 ? 'chene' : 'cypres') : q < 0.42 ? 'olivier' : q < 0.68 ? 'cypres' : q < 0.88 ? 'chene' : 'buisson', x, z, 0.8 + R() * 0.55)
  }
  // la forêt du bûcheron, qu'il éclaircit à mesure qu'il s'agrandit
  for (let i = 0; i < 190; i++) {
    const a = R() * 6.28
    const r = 7 + R() * 24 + niv.scierie * 0.7
    const x = LIEUX.scierie.x + 5 + Math.cos(a) * r
    const z = LIEUX.scierie.z - 6 + Math.sin(a) * r
    if (Math.hypot(x, z) > 44 && libre(x, z, 0.4)) planter(R() < 0.72 ? 'pin' : 'chene', x, z, 0.85 + R() * 0.6)
  }
  for (let i = 0; i < 260; i++) {
    const a = R() * 6.28
    const r = 41 + R() * 48
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (libre(x, z, 1)) planter(R() < 0.62 ? 'buisson' : 'rocher', x, z, 0.5 + R() * 0.8)
  }
  // en ville : de l'ombre aux places, jamais sur un chantier
  for (const [e, x, z, k] of [
    ['cypres', -20.5, -14, 1.15], ['cypres', -19.3, -18.4, 1.25], ['cypres', -2.2, -19.5, 1.2], ['cypres', -1.6, -15.5, 1.05],
    ['olivier', -21, -9.5, 1.15], ['chene', -11.5, -2, 1.05], ['chene', 7, -22.5, 0.95], ['olivier', 11.4, 5.4, 0.9],
    ['cypres', 8.7, -4.5, 1], ['olivier', -23.5, 6.5, 1.05], ['olivier', -7.5, 18.2, 0.95], ['chene', -24.2, -1.5, 1],
    ['olivier', 22.5, -7.5, 1.05], ['cypres', 27.4, 8, 0.95], ['cypres', 28, 6.2, 0.85], ['olivier', 8, 19, 0.85],
    ['olivier', 20.5, -13.8, 1], ['buisson', -9.6, 4.4, 1], ['buisson', 12.8, 4.3, 0.9], ['buisson', -4.4, -10.4, 0.9], ['buisson', -18.5, -10, 1],
  ] as [string, number, number, number][])
    planter(e, x, z, k, 0)
  // l'herbe : dense près des murs, là où l'on regarde
  const nbH = 46000
  for (let i = 0; i < nbH; i++) {
    const a = R() * 6.28
    const r = Math.sqrt(R()) * 84
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(r - 33) < 2.3 || auLarge(x, z) > -5.5 || !sol.herbe(x, z)) continue
    const f = fbm(x * 0.13, z * 0.13 + 4, 3)
    if (f < 0.34 + R() * 0.16) continue
    const y = lit(x, z, douve)
    if (y < -0.2 || (douve && surPont(x, z, 0.5))) continue
    l.touffe.push(x, y, z, R() * 6.28, 1, 1, 1, (0.65 + f * 1.15) * (saison === 'hiver' ? 0.65 : 1), R() * 6.28, 0, 0, 0)
  }
  // les blés : verts au printemps, d'or en été, chaumes en automne, rien l'hiver
  if (saison !== 'hiver')
    for (const p of parcelles(niv.ferme)) {
      const c = Math.cos(p.a)
      const s = Math.sin(p.a)
      for (let u = -p.w / 2 + 0.3; u < p.w / 2; u += 0.3)
        for (let v = -p.d / 2 + 0.3; v < p.d / 2; v += 0.36) {
          if (saison === 'automne' && u > 0) continue
          const du = u + (R() - 0.5) * 0.16
          const x = p.x + du * c + v * s
          const z = p.z - du * s + v * c
          const g = saison === 'printemps' ? 1 : 2
          l.ble.push(x, hauteur(x, z), z, R() * 6.28, g, 1, 1, (saison === 'printemps' ? 0.55 : 0.95) * (0.9 + R() * 0.25), R() * 6.28, 0, 0, 0)
        }
    }
  return Object.fromEntries(Object.entries(l).map(([k, v]) => [k, new Float32Array(v)]))
}

export function rocher(): Maillage {
  const m = new Maillage(5)
  m.sphere(0, 0.1, 0, 0.7, MAT.ROCHE, [170, 162, 142], 7, 0.5)
  m.sphere(0.6, 0, 0.25, 0.4, MAT.ROCHE, [158, 150, 130], 6, 0.32)
  return m
}

// ── Ceux qui bougent ─────────────────────────────────────────────────────────

/** un homme haut de 1,2 unité, face à +Z ; la tunique prend la teinte de l'instance */
export interface Habit {
  arme: 'aucune' | 'soldat' | 'archer'
  long: boolean
  drape: boolean
  coiffure: Allure['coiffure']
  barbe: Allure['barbe']
  parure: Allure['parure']
  baton?: boolean
  peau: V3
  poil: V3
  cape: V3 | null
  cuirasse: boolean
}
const HABITS: Record<'civil' | 'drape' | 'ancien' | 'soldat' | 'archer', Habit> = {
  civil: { arme: 'aucune', long: false, drape: false, coiffure: 'court', barbe: 'aucune', parure: 'aucune', peau: [...C.peau], poil: [84, 54, 34], cape: null, cuirasse: false },
  drape: { arme: 'aucune', long: true, drape: true, coiffure: 'chignon', barbe: 'aucune', parure: 'aucune', peau: [...C.peau], poil: [48, 32, 24], cape: null, cuirasse: false },
  ancien: { arme: 'aucune', long: true, drape: true, coiffure: 'court', barbe: 'longue', parure: 'aucune', baton: true, peau: [...C.peau], poil: [214, 208, 196], cape: null, cuirasse: false },
  soldat: { arme: 'soldat', long: false, drape: false, coiffure: 'rase', barbe: 'aucune', parure: 'casque', peau: [...C.peau], poil: [84, 54, 34], cape: null, cuirasse: true },
  archer: { arme: 'archer', long: false, drape: false, coiffure: 'rase', barbe: 'aucune', parure: 'casque', peau: [...C.peau], poil: [84, 54, 34], cape: null, cuirasse: false },
}
/** le chef, tel que le joueur l'a voulu */
export function habiller(al: Allure): Maillage {
  const v = (h: string): V3 => [...hex(h)]
  return corps({ arme: 'aucune', long: al.silhouette === 'drape', drape: al.silhouette === 'drape', coiffure: al.coiffure, barbe: al.barbe, parure: al.parure, peau: v(al.peau), poil: v(al.poil), cape: al.cape ? v(al.cape) : null, cuirasse: al.silhouette === 'armure' }, { fine: 0.9, moyenne: 1, forte: 1.14 }[al.carrure])
}
export const personnage = (genre: keyof typeof HABITS): Maillage => corps(HABITS[genre])

/** un corps d'environ 1,2 de haut, face à +Z ; `K` élargit la carrure */
function corps(h: Habit, K = 1): Maillage {
  const m = new Maillage(3)
  const B: [number, number, number] = [230, 230, 230]
  const { long, peau, poil } = h
  const arme = h.arme !== 'aucune' || h.cuirasse
  const casque = h.parure === 'casque'
  for (const [o, s] of (long ? [[OS.PAS_G, -1], [OS.PAS_D, 1]] : [[OS.JAMBE_G, -1], [OS.JAMBE_D, 1]]) as [number, number][]) {
    m.os = o
    if (!long) m.poutre([s * 0.068, 0.52, 0], [s * 0.072, 0.28, 0.008], 0.058, MAT.UNI, peau, 9, 0.041)
    m.sphere(s * 0.072, 0.28, 0.01, 0.042, MAT.UNI, peau, 8)
    m.poutre([s * 0.072, 0.28, 0.004], [s * 0.072, 0.17, -0.008], 0.04, arme ? MAT.BRONZE : MAT.UNI, arme ? C.bronze : peau, 9, 0.043)
    m.poutre([s * 0.072, 0.17, -0.008], [s * 0.072, 0.045, 0], 0.043, arme ? MAT.BRONZE : MAT.UNI, arme ? C.bronze : peau, 9, 0.026)
    m.poutre([s * 0.072, 0.036, -0.03], [s * 0.078, 0.03, 0.105], 0.032, MAT.UNI, peau, 8, 0.026)
    m.boite(s * 0.076, 0, 0.035, 0.078, 0.014, 0.185, MAT.UNI, C.boisSombre)
    m.poutre([s * 0.045, 0.045, 0.045], [s * 0.106, 0.045, 0.045], 0.014, MAT.UNI, C.boisSombre, 5)
  }
  m.os = 0
  // la tunique : ourlet, taille serrée, poitrine, épaules
  const bas: [number, number][] = long ? [[0.205, 0.08], [0.2, 0.1], [0.176, 0.4]] : [[0.196, 0.35], [0.192, 0.37], [0.172, 0.5]]
  m.galbe(0, 0, 0, [...bas, [0.124 * K, 0.655], [0.15 * K, 0.82], [0.142 * K, 0.91], [0.075, 0.965], [0.04, 0.975]], 18, MAT.TEINTE, B, 0.7)
  m.tour(0, bas[0][1], 0, [[0, 0.02], [bas[0][0] * 0.98, 0]], 18, MAT.UNI, C.noir, false, 0.7)
  m.tour(0, 0.636, 0, [[0.13 * K, 0], [0.133 * K, 0.02], [0.13 * K, 0.04]], 16, MAT.UNI, C.boisSombre, false, 0.74)
  // tête : crâne, mâchoire, visage
  m.poutre([0, 0.94, -0.005], [0, 1.04, 0.005], 0.042, MAT.UNI, peau, 10, 0.038)
  m.sphere(0, 1.1, 0, 0.088, MAT.UNI, peau, 14, 0.1)
  m.sphere(0, 1.052, 0.022, 0.062, MAT.UNI, peau, 12, 0.056)
  m.poutre([0, 1.115, 0.084], [0, 1.078, 0.108], 0.009, MAT.UNI, peau, 6, 0.016)
  for (const s of [-1, 1]) {
    m.sphere(s * 0.034, 1.108, 0.076, 0.0155, MAT.UNI, [238, 232, 220], 8, 0.011)
    m.sphere(s * 0.034, 1.108, 0.0865, 0.0085, MAT.UNI, C.noir, 6)
    m.poutre([s * 0.015, 1.131, 0.085], [s * 0.054, 1.13, 0.072], 0.0065, MAT.UNI, poil, 5, 0.004)
    m.sphere(s * 0.088, 1.092, -0.004, 0.017, MAT.UNI, peau, 7, 0.025)
  }
  m.poutre([-0.02, 1.047, 0.082], [0.02, 1.047, 0.082], 0.006, MAT.UNI, [140, 78, 62], 5)
  if (!casque && h.coiffure !== 'rase') {
    m.sphere(0, 1.128, -0.02, 0.094, MAT.UNI, poil, 14, 0.09)
    m.sphere(0, 1.085, -0.04, 0.074, MAT.UNI, poil, 12, 0.082)
    const gros = h.coiffure === 'boucles'
    for (let i = 0; i < 7; i++) m.sphere(Math.sin((i - 3) * 0.42) * 0.078, 1.172 - Math.abs(i - 3) * 0.009, Math.cos((i - 3) * 0.42) * 0.066 - 0.004, gros ? 0.027 : 0.021, MAT.UNI, poil, 6)
    if (gros)
      for (let i = 0; i < 40; i++) {
        const u = i * 2.39996
        const y = 1 - (i / 40) * 1.25
        const q = Math.sqrt(1 - y * y)
        const z = Math.cos(u) * q
        if (z > 0.35 && y < 0.55) continue
        m.sphere(Math.sin(u) * q * 0.096, 1.112 + y * 0.092, -0.018 + z * 0.094, 0.027, MAT.UNI, poil, 6)
      }
    if (h.coiffure === 'long') {
      m.poutre([0, 1.12, -0.055], [0, 0.9, -0.09], 0.075, MAT.UNI, poil, 12, 0.055)
      for (const s of [-1, 1]) m.poutre([s * 0.075, 1.1, -0.02], [s * 0.088, 0.93, -0.03], 0.032, MAT.UNI, poil, 8, 0.02)
    }
  }
  if (h.coiffure === 'chignon' && !casque) m.sphere(0, 1.12, -0.112, 0.04, MAT.UNI, poil, 9)
  if (casque) {
    m.sphere(0, 1.125, -0.01, 0.104, MAT.BRONZE, C.bronze, 14, 0.102)
    m.tour(0, 1.1, -0.008, [[0.108, 0], [0.108, 0.02]], 14, MAT.BRONZE, C.or)
    for (const s of [-1, 1]) m.boite(s * 0.083, 1.03, 0.035, 0.012, 0.08, 0.05, MAT.BRONZE, C.bronze)
    if (h.arme !== 'archer') for (let i = 0; i < 9; i++) m.boite(0, 1.185 + Math.sin(0.35 + i * 0.34) * 0.03 - Math.max(0, i - 5) * 0.024, 0.09 - i * 0.032, 0.028, 0.085, 0.036, h.arme === 'soldat' ? MAT.TEINTE : MAT.UNI, h.arme === 'soldat' ? B : C.rouge)
  }
  if (h.parure === 'bandeau') m.tour(0, 1.125, -0.006, [[0.1, 0], [0.103, 0.011], [0.1, 0.022]], 18, MAT.BRONZE, C.or)
  if (h.parure === 'laurier')
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const u = s * (0.25 + i * 0.3)
        // les feuilles se couchent le long du crâne et montent vers le front
        const v = u - s * 0.3
        const l = 0.02 + (i % 2) * 0.011
        const q = 0.108
        const a: V3 = [Math.sin(u) * q, 1.135, Math.cos(u) * q - 0.008]
        const c: V3 = [Math.sin(v) * q, 1.135 + l, Math.cos(v) * q - 0.008]
        const w: V3 = [(a[0] + c[0]) / 2 * 1.05, 1.135 + l / 2, (a[2] + c[2]) / 2 * 1.05]
        m.poutre(a, w, 0.004, MAT.BRONZE, C.or, 5, 0.013)
        m.poutre(w, c, 0.013, MAT.BRONZE, C.or, 5, 0.002)
      }
  if (h.drape) {
    // le manteau : un pan jeté sur l'épaule gauche, qui passe sous le bras droit
    const p = Array.from({ length: 19 }, (_, i): V3 => {
      const a = (i / 18) * Math.PI * 2
      return [Math.cos(a) * 0.142, 0.79 - Math.cos(a) * 0.125, Math.sin(a) * 0.108]
    })
    for (let i = 0; i < 18; i++) m.poutre(p[i], p[i + 1], 0.03, MAT.UNI, C.creme, 7)
    m.poutre([-0.13, 0.92, -0.075], [-0.12, 0.42, -0.145], 0.04, MAT.UNI, C.creme, 8, 0.055)
  }
  if (h.barbe !== 'aucune') {
    m.sphere(0, 1.026, 0.04, 0.054, MAT.UNI, poil, 11, 0.036)
    for (const s of [-1, 1]) m.sphere(s * 0.055, 1.055, 0.018, 0.024, MAT.UNI, poil, 7, 0.04)
    for (const s of [-1, 1]) m.poutre([0, 1.064, 0.084], [s * 0.034, 1.052, 0.07], 0.009, MAT.UNI, poil, 6, 0.004)
  }
  if (h.barbe === 'longue')
    // des mèches, plus longues au milieu
    for (let i = -2; i <= 2; i++) m.poutre([i * 0.017, 1.025, 0.06 - Math.abs(i) * 0.008], [i * 0.013, 0.925 + Math.abs(i) * 0.017, 0.084 - Math.abs(i) * 0.006], 0.021, MAT.UNI, poil, 7, 0.008)
  if (h.cape) {
    // la chlamyde : agrafée aux épaules, elle bat derrière
    const N = 7
    const q = (i: number, j: number): V3 => {
      const u = (i / N) * 2 - 1
      const v = j / N
      const l = (0.135 + v * 0.07) * K
      return [Math.sin(u * 1.35) * l, 0.94 - v * 0.7 - Math.abs(u) * 0.015, -Math.cos(u * 1.35) * (0.1 + v * 0.1) - 0.012 + Math.sin(i * 2.4) * 0.012 * v]
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) m.quad(q(i + 1, j + 1), q(i, j + 1), q(i, j), q(i + 1, j), MAT.UNI, h.cape)
    // la doublure, un cheveu en dedans
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p = [q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j)].map(([x, y, z]): V3 => [x * 0.97, y, z * 0.97])
      m.quad(p[0], p[1], p[2], p[3], MAT.UNI, [h.cape[0] * 0.72, h.cape[1] * 0.72, h.cape[2] * 0.72])
    }
    for (const s of [-1, 1]) m.sphere(s * 0.105 * K, 0.93, 0.05, 0.017, MAT.BRONZE, C.or, 7)
    m.poutre([-0.105 * K, 0.93, 0.05], [0.105 * K, 0.93, 0.05], 0.007, MAT.BRONZE, C.or, 5)
  }
  if (h.cuirasse) {
    m.galbe(0, 0, 0, [[0.138 * K, 0.66], [0.142 * K, 0.7], [0.164 * K, 0.83], [0.15 * K, 0.91], [0.085, 0.96]], 16, MAT.BRONZE, C.bronze, 0.72)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      m.dans(Math.sin(a) * 0.15, 0.5, Math.cos(a) * 0.115, a, () => m.boite(0, 0, 0, 0.055, 0.15, 0.012, MAT.UNI, C.boisClair))
    }
  }
  for (const [o, s] of [[OS.BRAS_G, -1], [OS.BRAS_D, 1]] as const) {
    m.os = o
    m.sphere(s * 0.148 * K, 0.885, 0, 0.052, MAT.TEINTE, B, 10)
    m.poutre([s * 0.15, 0.885, 0], [s * 0.19, 0.755, 0.004], 0.05, MAT.TEINTE, B, 9, 0.052)
    m.poutre([s * 0.186, 0.77, 0.004], [s * 0.205, 0.69, 0.012], 0.036, MAT.UNI, peau, 8, 0.032)
    m.sphere(s * 0.205, 0.69, 0.012, 0.033, MAT.UNI, peau, 8)
    m.poutre([s * 0.205, 0.69, 0.012], [s * 0.212, 0.54, 0.075], 0.034, MAT.UNI, peau, 8, 0.023)
    m.sphere(s * 0.212, 0.516, 0.085, 0.024, MAT.UNI, peau, 8, 0.034)
    m.poutre([s * 0.206, 0.525, 0.1], [s * 0.196, 0.497, 0.116], 0.011, MAT.UNI, peau, 5, 0.008)
    if (h.arme === 'soldat' && s < 0) {
      m.poutre([-0.27, 0.68, 0.1], [-0.32, 0.68, 0.13], 0.25, MAT.TEINTE, B, 20, 0.22)
      m.poutre([-0.318, 0.68, 0.129], [-0.345, 0.68, 0.145], 0.07, MAT.BRONZE, C.bronze, 10)
    }
    if (h.arme === 'soldat' && s > 0) {
      m.poutre([0.215, 0.02, 0.1], [0.215, 1.62, 0.1], 0.013, MAT.BOIS, C.bois, 6)
      m.poutre([0.215, 1.6, 0.1], [0.215, 1.78, 0.1], 0.032, MAT.BRONZE, C.bronze, 6, 0.003)
    }
    if (h.baton && s > 0) m.poutre([0.225, 0.02, 0.1], [0.225, 1, 0.1], 0.013, MAT.BOIS, C.boisClair, 6)
    if (h.arme === 'archer' && s < 0) {
      const p: V3[] = [0, 1, 2, 3, 4].map((i) => [-0.225, 0.2 + i * 0.16, 0.1 + Math.sin((i / 4) * Math.PI) * 0.16])
      for (let i = 0; i < 4; i++) m.poutre(p[i], p[i + 1], 0.012, MAT.BOIS, C.bois, 5)
      m.poutre(p[0], p[4], 0.004, MAT.UNI, C.creme, 3)
    }
  }
  m.os = 0
  if (h.arme === 'archer') m.poutre([0.08, 0.6, -0.15], [-0.06, 1, -0.15], 0.045, MAT.BOIS, C.bois, 9)
  return m
}

export function mouton(): Maillage {
  const m = new Maillage(8)
  for (const [x, z, o] of [[-0.12, 0.2, 1], [0.12, 0.2, 2], [-0.12, -0.2, 2], [0.12, -0.2, 1]]) {
    m.os = o
    m.poutre([x, 0.35, z], [x, 0, z], 0.03, MAT.UNI, C.boisSombre, 5)
  }
  m.os = 0
  m.sphere(0, 0.45, 0, 0.23, MAT.ENDUIT, [240, 232, 214], 9, 0.21)
  m.sphere(0, 0.45, -0.18, 0.2, MAT.ENDUIT, [232, 224, 206], 8)
  m.sphere(0, 0.47, 0.17, 0.2, MAT.ENDUIT, [240, 232, 214], 8)
  m.sphere(0, 0.52, 0.4, 0.09, MAT.UNI, [70, 56, 44], 7, 0.11)
  return m
}

export function mouette(): Maillage {
  const m = new Maillage(9)
  const b: [number, number, number] = [245, 245, 240]
  m.sphere(0, 0, 0, 0.09, MAT.UNI, b, 6, 0.08)
  m.poutre([0, 0, 0.22], [0, 0, -0.3], 0.06, MAT.UNI, b, 5, 0.02)
  for (const s of [1, -1]) {
    m.os = s > 0 ? OS.AILE_D : OS.AILE_G
    m.panneau([[0, 0, 0.12], [s * 0.45, 0.06, 0.06], [s * 0.8, 0, -0.12], [0, 0, -0.12]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0], MAT.UNI, b)
  }
  return m
}

export function belier(): Maillage {
  const m = new Maillage(6)
  for (const x of [-0.6, 0.6])
    for (const z of [-1.1, 1.1]) {
      m.poutre([x, 0.3, z], [x, 1.5, z], 0.07, MAT.BOIS, C.bois)
      m.poutre([x * 1.05, 0.3, z], [x * 1.3, 0.3, z], 0.3, MAT.BOIS, C.boisSombre, 12)
    }
  m.poutre([0, 0.85, -1.7], [0, 0.85, 1.9], 0.17, MAT.BOIS, C.boisClair, 8)
  m.poutre([0, 0.85, 1.8], [0, 0.85, 2.3], 0.22, MAT.BRONZE, C.bronze, 8, 0.12)
  m.dans(0, 1.45, 0, Math.PI / 2, () => m.toit(0, 0, 0, 3, 1.4, 0.55, MAT.BOIS, C.bois, C.boisSombre, MAT.BOIS, 0.15))
  return m
}

export function fleche(): Maillage {
  const m = new Maillage(4)
  m.poutre([0, 0, -0.4], [0, 0, 0.35], 0.02, MAT.BOIS, C.boisClair, 4)
  m.poutre([0, 0, 0.35], [0, 0, 0.5], 0.04, MAT.BRONZE, C.bronze, 4, 0.002)
  return m
}
