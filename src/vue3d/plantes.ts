import { alea } from '../components/map/art'
import { type BuildingId } from '../game/types'
import { C, MAT, Maillage } from './maillage'
import { bruit, fbm, mix, norm, type V3 } from './maths'
import { surPont, LIEUX, auLarge, hauteur, lit, parcelles, ENCLOS, versRoute, type PlanSol } from './terrain'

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
