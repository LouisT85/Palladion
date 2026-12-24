import { alea } from '../components/map/alea'
import { nappe, tube } from './cite/armement'
import { nuancer, PI, cos, sin } from './cite/commun'
import { File12 } from './file'
import { MAT, Maillage, type Teinte } from './maillage'
import { bruit, mix, type V3 } from './maths'
import type { Moteur } from './moteur'
import { auLarge, hauteur, LIEUX } from './terrain'

/*
 * LA LAISSE DE MER. Ce que la dernière tempête a rendu : le varech en cordon
 * brun, les galets roulés, les coquilles, un bois blanchi. Rien ne bouge, rien
 * ne dépend du village : on sème une fois, le long du trait de côte.
 */

/** on ne voit plus un galet à trente pas : la bande compte pour les téléphones autant que pour l'œil */
export const PORTEE = { galets: 42, varech: 60, coquilles: 20 }

/** une poignée de galets à demi enfouis */
export function galets(g: number): Maillage {
  const m = new Maillage(g)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4
    const r = 0.06 + 0.085 * Math.sqrt(i) + m.rnd() * 0.05
    const k = 0.05 + m.rnd() * m.rnd() * 0.075
    const [x, z, l, ez] = [cos(a) * r, sin(a) * r, m.rnd() * 3, 0.7 + m.rnd() * 0.25]
    const t: Teinte = nuancer([[196, 190, 176], [168, 160, 148], [186, 150, 118], [128, 126, 124], [206, 196, 170]][Math.floor(m.rnd() * 5)] as unknown as Teinte, 0.86 + m.rnd() * 0.24)
    m.dans(x, k * 0.16, z, l, () => nappe(m, [-0.35, 0.05, 0.5, 0.86, 1].map((v) => Array.from({ length: 8 }, (_, s): V3 => {
      const [c, h] = [Math.sqrt(1 - v * v), v]
      const b = ((s % 7) / 7) * 2 * PI
      return [sin(b) * k * c * (1 + 0.08 * sin(b * 2 + i)), h * k * 0.55, cos(b) * k * c * ez]
    })), MAT.PAVE, t, { ferme: true }))
  }
  return m
}
/** un paquet de posidonie sèche : des rubans emmêlés, plus noirs dessous */
export function varech(g: number): Maillage {
  const m = new Maillage(g)
  for (let i = 0; i < 30; i++) {
    // la mer couche les brins dans le sens du flot, quelques-uns seulement se rebiffent
    const a = (m.rnd() - 0.5) * (i % 4 ? 1.7 : 5)
    const [x, z] = [(m.rnd() - 0.5) * 0.66, (m.rnd() - 0.5) * (m.rnd() < 0.7 ? 0.17 : 0.34)]
    const l = 0.13 + m.rnd() * 0.24
    const h = 0.01 + m.rnd() * 0.055 * (1 - Math.abs(x) * 1.2)
    const t: Teinte = nuancer([[92, 72, 48], [112, 92, 60], [74, 60, 42], [138, 118, 80]][Math.floor(m.rnd() * 4)] as unknown as Teinte, 0.75 + m.rnd() * 0.4)
    const [u, v] = [cos(a), sin(a)]
    const w = 0.005 + m.rnd() * 0.006
    const q = (k: number, s: number): V3 => {
      const e = 0.05 * sin(k * 5 + i)
      return [x + u * (k - 0.5) * l - v * (e + s * w), h * sin(k * PI) + 0.008 + s * 0.003, z + v * (k - 0.5) * l + u * (e + s * w)]
    }
    nappe(m, [-1, 1].map((s) => [0, 0.33, 0.67, 1].map((k) => q(k, s))), MAT.UNI, (k) => nuancer(t, k === 0 || k === 3 ? 0.7 : 1))
  }
  return m
}
/** trois coquilles et un éclat, à peine de quoi accrocher la lumière */
export function coquilles(): Maillage {
  const m = new Maillage(11)
  for (let i = 0; i < 5; i++) {
    const t: Teinte = ([[236, 222, 200], [226, 190, 164], [240, 234, 220], [204, 176, 150], [232, 206, 176]] as Teinte[])[i]
    m.dans(cos(i * 2.2) * 0.13, 0.004, sin(i * 2.2) * 0.1, i * 1.7, () => {
      const [N, k] = [8, 0.022 + 0.012 * m.rnd()]
      const o = m.sommet([0, k * 0.5, 0], [0, 1, 0], t, 0, 0, MAT.UNI)
      for (let s = 0; s <= N; s++) {
        const a = (s / N) * PI * 1.35 - PI * 0.675
        m.sommet([sin(a) * k, s % 2 ? k * 0.18 : 0, cos(a) * k * 1.15 - k * 0.3], [sin(a) * 0.6, 0.7, cos(a) * 0.5], nuancer(t, s % 2 ? 1.05 : 0.8), 0, 0, MAT.UNI)
        if (s) m.idx.push(o, o + s, o + s + 1)
      }
    })
  }
  return m
}
/** une branche que la mer a écorcée et le soleil blanchie */
export function epave(g: number): Maillage {
  const m = new Maillage(g)
  const t: Teinte = [178, 166, 146]
  const l: V3[] = [[-0.85, 0.05, 0], [-0.4, 0.07, 0.06], [0.1, 0.055, -0.03], [0.55, 0.08, 0.05], [0.95, 0.14, 0.16]]
  tube(m, l, (u) => 0.062 * (1.05 - u * 0.75), MAT.BOIS, t, 7)
  tube(m, [l[1], [-0.22, 0.17, 0.2], [-0.12, 0.3, 0.34]], (u) => 0.03 * (1 - u * 0.75), MAT.BOIS, nuancer(t, 0.94), 5)
  tube(m, [l[2], [0.3, 0.1, -0.2], [0.42, 0.06, -0.42]], (u) => 0.026 * (1 - u * 0.8), MAT.BOIS, nuancer(t, 1.05), 5)
  return m
}

/** le point de la côte, à l'abscisse `s` le long du rivage, où le sol passe à la hauteur `y` */
function laisse(s: number, y: number): [number, number] {
  const q = (d: number): [number, number] => [-45 + 0.729 * s - 0.684 * d, 35 + 0.684 * s + 0.729 * d]
  let [a, b] = [-22, 22]
  for (let i = 0; i < 22; i++) {
    const c = (a + b) / 2
    const [x, z] = q(c)
    if (auLarge(x, z) < -9 || hauteur(x, z) > y) a = c
    else b = c
  }
  return q((a + b) / 2)
}
/** là où le port bâtit, on a nettoyé la grève */
function auPort(x: number, z: number): boolean {
  const { x: px, z: pz, lacet } = LIEUX.port
  const [dx, dz, c, i] = [x - px, z - pz, Math.cos(lacet), Math.sin(lacet)]
  const [u, v] = [dx * c - dz * i, dx * i + dz * c]
  return u > -7.9 && u < 10.4 && v > -5
}

/** sème la grève, une fois pour toutes */
export function greve(m: Moteur): void {
  const R = alea(90210)
  const F: Record<string, File12> = {}
  const poser = (cle: string, s: number, y: number, k: number, t: readonly number[] = [1, 1, 1], lacet = R() * 6.28): void => {
    const [x, z] = laisse(s, y)
    if (auPort(x, z)) return
    ;(F[cle] ??= new File12()).mettre(x, hauteur(x, z) - 0.004, z, lacet, t, k)
  }
  const cap = Math.atan2(0.729, 0.684)
  for (let s = -78; s < 78; s += 0.34) {
    // le cordon frais, qui ondule et s'interrompt ; plus haut, celui de la dernière tempête
    if (bruit(s * 0.21, 3) > 0.34) poser(`varech${R() < 0.5 ? 0 : 1}`, s + R() * 0.2, -0.3 + (bruit(s * 0.5, 9) - 0.5) * 0.12, 0.75 + R() * 0.65, undefined, cap - PI / 2 + (R() - 0.5) * 0.9)
    if (bruit(s * 0.13, 17) > 0.6) poser(`varech${R() < 0.5 ? 0 : 1}`, s + R() * 0.3, -0.08 + (R() - 0.5) * 0.06, 0.5 + R() * 0.4, undefined, cap - PI / 2 + (R() - 0.5) * 1.4)
    // les galets vont par bancs, serrés au bord de l'eau
    const banc = bruit(s * 0.09, 31)
    for (let i = 0; i < Math.max(1, (banc - 0.42) * 14); i++) if (R() < 0.35 + banc) {
      const g = 0.82 + R() * 0.3
      poser(`galets${R() < 0.5 ? 0 : 1}`, s + R() * 0.5, mix(-0.62, -0.2, Math.pow(R(), 1.4)), 0.55 + R() * R() * 1.5, [g, g * 0.98, g * 0.94])
    }
    if (R() < 0.42) poser('coquilles', s, -0.18 - R() * 0.24, 0.8 + R() * 0.6)
    if (R() < 0.035) poser(`epave${R() < 0.5 ? 0 : 1}`, s, -0.04 - R() * 0.2, 0.6 + R() * 0.7)
  }
  const modeles: [string, Maillage, number][] = [['galets0', galets(3), PORTEE.galets], ['galets1', galets(5), PORTEE.galets], ['varech0', varech(7), PORTEE.varech], ['varech1', varech(8), PORTEE.varech], ['coquilles', coquilles(), PORTEE.coquilles], ['epave0', epave(12), 110], ['epave1', epave(13), 110]]
  for (const [cle, l, loin] of modeles) {
    const f = F[cle]
    if (!f) continue
    m.grouper(cle, l, cle.startsWith('epave'), undefined, [0, loin])
    m.repartir(cle, f.d.subarray(0, f.n * 12), f.n, true)
  }
}
