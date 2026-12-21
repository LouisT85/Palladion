import { type Allure } from '../game/allure'
import { C, hex, MAT, Maillage, OS } from './maillage'
import { type V3 } from './maths'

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
