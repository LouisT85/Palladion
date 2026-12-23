import { cos, nuancer, P, PI, sin, type Atelier } from '../cite/commun'
import { caillou } from '../cite/decombres'
import { ancre, claieAFilet, glene, nasse, tasDeFilet } from '../cite/armement'
import { barque, jarre, paniers } from '../cite/navires'
import { auvent, linge, treille, type Genre } from '../cite/ville'
import { C, MAT, type Teinte } from '../maillage'
import { bruit, type V3 } from '../maths'
import { houppier, tronc, type Saison3D } from '../plantes'
import type { Emprise, Terrain } from './site'
import { auLarge, lit } from './site'

/*
 * CE QU'IL Y A DEVANT LES PORTES. Une maison posée sur l'herbe est une maquette ;
 * on y croit quand elle a son banc, sa vigne, ses pots, le bois rentré sous
 * l'appentis et le mur bas de la cour. Tout cela dépend de la saison et se taille
 * à part : decor.ts garde ses tirages, et ses bâtisses leur silhouette.
 */

/** l'emprise au sol d'une maison d'un coup : façade à +Z, porte près du milieu ; `rond` pour une hutte */
export interface Gabarit {
  w: number
  d: number
  h: number
  rond?: boolean
  /** maison de ville : elle a déjà ses pots, sa vigne et son auvent */
  genre?: Genre
}

const VIGNE: Record<Saison3D, Teinte | null> = { printemps: [136, 160, 78], ete: [114, 140, 68], automne: [172, 92, 48], hiver: null }

/** des simples dans un pot de terre : basilic, menthe, une fleur rouge aux beaux jours */
function pot(a: Atelier, x: number, z: number, k: number, saison: Saison3D, y = 0): void {
  const { m } = a
  m.tour(x, y, z, [[0.1 * k, 0], [0.15 * k, 0.1 * k], [0.16 * k, 0.24 * k], [0.19 * k, 0.26 * k], [0.18 * k, 0.29 * k], [0.13 * k, 0.29 * k], [0, 0.26 * k]], 11, MAT.UNI, nuancer(C.argile, 0.86 + m.rnd() * 0.24))
  if (saison === 'hiver') return
  houppier(m, [x, y + 0.42 * k, z], [0.19 * k, 0.17 * k, 0.19 * k], 26, 0.1 * k, saison === 'automne' ? [146, 142, 76] : [112, 146, 70], { bouquets: 3, clair: 1.2 })
  if (saison === 'automne') return
  for (let i = 0; i < 5; i++) m.sphere(x + (m.rnd() - 0.5) * 0.26 * k, y + (0.46 + m.rnd() * 0.12) * k, z + (m.rnd() - 0.5) * 0.26 * k, 0.022 * k, MAT.UNI, m.rnd() < 0.6 ? [196, 58, 44] : [228, 214, 190], 5)
}
/** un banc : une pierre longue sur deux cales, polie par trois générations */
function banc(a: Atelier, x: number, z: number, l: number, a0 = 0): void {
  a.dans(x, 0, z, a0, () => {
    for (const s of [-1, 1]) a.m.boite(s * l * 0.34, 0, 0, 0.2, 0.33, 0.3, MAT.PIERRE, C.pierre)
    a.m.boite(0, 0.33, 0, l, 0.1, 0.38, MAT.PIERRE, C.pierreClaire, true)
  })
}
/** la vigne sur la façade : un cep au coin, deux bras sous l'avant-toit */
function vigne(a: Atelier, x: number, z: number, l: number, h: number, sens: number, saison: Saison3D): void {
  const { m } = a
  tronc(m, [[x, -0.1, z + 0.12, 0.05], [x + 0.05 * sens, h * 0.4, z + 0.08, 0.036], [x, h * 0.78, z + 0.07, 0.03], [x + sens * l * 0.4, h * 0.93, z + 0.07, 0.022], [x + sens * l, h * 0.9, z + 0.07, 0.012]], 5, 0.2, [112, 90, 68])
  const t = VIGNE[saison]
  if (!t) return
  for (let i = 0; i < 6; i++) {
    const u = i / 5
    houppier(m, [x + sens * l * u, h * (0.88 - 0.12 * u * m.rnd()), z + 0.12], [0.34, 0.2 + 0.1 * (1 - u), 0.1], 20, 0.15, t, { bouquets: 2, large: 1, long: 1, monte: -0.05, clair: 1.15, port: 'palme' })
  }
  for (let i = 0; i < 3; i++) houppier(m, [x + 0.04 * sens, h * (0.3 + i * 0.2), z + 0.13], [0.2, 0.2, 0.09], 12, 0.14, t, { bouquets: 1, large: 1, long: 1, monte: 0, clair: 1.1, port: 'palme' })
}
/** le bois de l'hiver, rentré sous un appentis de tuiles ou de chaume contre le pignon */
function appentis(a: Atelier, w: number, d: number, sens: number, chaume: boolean): void {
  const { m } = a
  const [x, l] = [sens * (w / 2), d * 0.66]
  const [x1, y0, y1] = [x + sens * 1.15, 1.5, 1.98]
  for (const z of [-l / 2, l / 2]) {
    m.poutre([x1 - sens * 0.1, -0.05, z], [x1 - sens * 0.1, y0, z], 0.05, MAT.BOIS, C.bois, 6)
    m.poutre([x1, y0 + 0.02, z], [x, y1, z], 0.036, MAT.BOIS, C.boisSombre, 5)
  }
  m.poutre([x1 - sens * 0.1, y0, -l / 2 - 0.15], [x1 - sens * 0.1, y0, l / 2 + 0.15], 0.045, MAT.BOIS, C.boisSombre, 6)
  const q: [V3, V3, V3, V3] = [[x1 + sens * 0.14, y0 - 0.02, -l / 2 - 0.22], [x1 + sens * 0.14, y0 - 0.02, l / 2 + 0.22], [x, y1 + 0.06, l / 2 + 0.22], [x, y1 + 0.06, -l / 2 - 0.22]]
  if (sens > 0) q.reverse()
  m.quad(q[0], q[1], q[2], q[3], chaume ? MAT.CHAUME : MAT.TUILE, chaume ? C.chaume : C.toit)
  const b = q.map(([u, y, v]): V3 => [u, y - 0.05, v]).reverse() as [V3, V3, V3, V3]
  m.quad(...b, MAT.BOIS, C.boisSombre)
  for (let j = 0; j < 4; j++) for (let i = 0; i < 7 - (j % 2); i++) {
    const z = -l / 2 + 0.16 + (j % 2) * 0.09 + i * ((l - 0.3) / 7)
    if (m.rnd() < 0.06 + j * 0.06) continue
    m.poutre([x + sens * 0.12, 0.09 + j * 0.16, z], [x + sens * (0.82 + m.rnd() * 0.12), 0.09 + j * 0.16, z + (m.rnd() - 0.5) * 0.04], 0.082, MAT.BOIS, nuancer(C.bois, 0.72 + m.rnd() * 0.5), 7)
  }
}
/** le mur bas d'une cour : moellons, chaperon de pierres plates, et l'on passe là où il s'interrompt */
export function murette(a: Atelier, p: readonly [number, number][], h = 0.62): void {
  const { m } = a
  for (let i = 0; i < p.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [p[i], p[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.round(l / 0.52))
    a.dans(x0, 0, z0, -Math.atan2(z1 - z0, x1 - x0), () => {
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) * l) / n
        const y = h * (0.86 + bruit(u * 1.3 + i * 5, x0 + z0) * 0.26)
        m.boite(u, -0.1, 0, l / n + 0.01, y + 0.1, 0.3, MAT.MOELLON, nuancer(C.pierre, 0.92 + m.rnd() * 0.14))
        m.boite(u + (m.rnd() - 0.5) * 0.05, y, (m.rnd() - 0.5) * 0.04, l / n - 0.02 + m.rnd() * 0.03, 0.075 + m.rnd() * 0.03, 0.4, MAT.PIERRE, nuancer(C.pierreClaire, 0.82 + m.rnd() * 0.2))
      }
    })
  }
}
/** des ruches de paille sur leur planche, à l'abri du vent */
function ruches(a: Atelier, x: number, z: number): void {
  const { m } = a
  m.boite(x, 0.26, z, 1.7, 0.07, 0.5, MAT.BOIS, C.bois, true)
  for (const s of [-0.7, 0.7]) m.boite(x + s, 0, z, 0.12, 0.27, 0.4, MAT.MOELLON, C.pierre)
  for (let i = 0; i < 3; i++) {
    const u = x - 0.55 + i * 0.55
    for (let j = 0; j < 5; j++) m.tour(u, 0.33 + j * 0.09, z, [[0.2 - j * j * 0.008, 0], [0.215 - j * j * 0.009, 0.045], [0.2 - (j + 1) * (j + 1) * 0.0082, 0.092]], 11, MAT.CHAUME, nuancer(C.chaume, 0.9 + (j % 2) * 0.12))
    m.boite(u, 0.35, z + 0.19, 0.09, 0.05, 0.03, MAT.UNI, C.noir)
  }
}

/** une maison de ville ou de village, selon son rang dans le bourg */
function devant(a: Atelier, g: Gabarit, i: number, saison: Saison3D, riche: boolean): void {
  const { m } = a
  const { w, d, h } = g
  const s = i % 2 ? 1 : -1
  const k = i % 5
  // le seuil, usé au milieu, et deux pots de chaque côté de la porte
  if (!g.genre) {
    m.boite(0.1, 0, d / 2 + 0.26, 1.15, 0.09, 0.42, MAT.PIERRE, C.pierreClaire)
    pot(a, 0.1 - 0.72, d / 2 + 0.24, 1, saison)
    if (i % 3) pot(a, 0.1 + 0.76, d / 2 + 0.22, 0.84, saison)
    if (k === 1 || k === 4) auvent(a, 0.1, 2.02, d / 2, 1.3, k === 1 ? P.ocre : null)
    if (k === 2 || k === 0) vigne(a, -s * (w / 2 - 0.1), d / 2, w * 0.72, Math.min(h, 2.5), s, saison)
  }
  if (k === 0 || k === 3) {
    a.dans(s * (w / 2 + 0.95), 0, 0.15, 0, () => {
      treille(a, 1.55, d * 0.8, 1.95, 0, saison !== 'hiver')
      banc(a, 0, -d * 0.2, 1.1, PI / 2)
    })
    a.amphore(s * (w / 2 + 0.4), d * 0.26, 0.9)
  } else appentis(a, w, d, s, h < 2.2)
  if (k !== 1) banc(a, -s * w * 0.3, d / 2 + 0.32, 1.05)
  if (k === 1 || k === 3) {
    // du linge entre le coin du toit et une perche plantée dans la cour
    const [x, z] = [-s * (w / 2 + 0.1), d / 2 - 0.1]
    const [x1, z1] = [-s * (w / 2 + 1.5), d / 2 + 1]
    m.poutre([x1, -0.1, z1], [x1, 1.95, z1], 0.04, MAT.BOIS, C.bois, 6)
    linge(a, [x, 1.85, z], [x1, 1.9, z1], 3)
  }
  if (riche && k === 4) for (const q of [-1, 1]) pot(a, q * w * 0.36, d / 2 + 0.3, 1.5, saison)
}
/** autour d'une hutte : des pierres au pied du mur, une claie, des peaux, la réserve de bois */
function alentour(a: Atelier, g: Gabarit, i: number, saison: Saison3D): void {
  const { m } = a
  const r = g.w / 2
  for (let j = 0; j < 26; j++) {
    const b = (j / 26) * 2 * PI + (m.rnd() - 0.5) * 0.1
    if (Math.abs(Math.atan2(sin(b), cos(b))) < 0.36) continue
    caillou(m, sin(b) * (r + 0.16), -0.02, cos(b) * (r + 0.16), 0.13 + m.rnd() * 0.1, MAT.ROCHE, nuancer(C.pierre, 0.8 + m.rnd() * 0.4), m.rnd() * 1e5)
  }
  m.boite(0, 0, r + 0.42, 1.1, 0.07, 0.5, MAT.PIERRE, C.pierre)
  pot(a, 0.8, r + 0.3, 0.95, saison)
  // une claie d'osier abrite le seuil du vent
  a.dans(sin(0.62) * (r + 0.1), 0, cos(0.62) * (r + 0.1), 0.62 + PI / 2 + 0.5, () => {
    for (let j = 0; j < 6; j++) m.poutre([-0.1 - j * 0.24, -0.1, 0], [-0.1 - j * 0.24, 1.08 + m.rnd() * 0.14, 0], 0.024, MAT.BOIS, C.bois, 5)
    for (let y = 0.1; y < 1; y += 0.085) for (let j = 0; j < 5; j++) m.poutre([-0.1 - j * 0.24, y, j % 2 ? 0.035 : -0.035], [-0.34 - j * 0.24, y + (m.rnd() - 0.5) * 0.02, j % 2 ? -0.035 : 0.035], 0.017, MAT.BOIS, nuancer(C.boisClair, 0.76 + m.rnd() * 0.4), 4)
  })
  if (i % 2) {
    // des bûches en tas rond contre le mur
    a.dans(sin(2.1) * (r + 0.55), 0, cos(2.1) * (r + 0.55), 2.1, () => {
      for (let j = 0; j < 14; j++) {
        const [u, v] = [(j % 5) * 0.2 - 0.4 + Math.floor(j / 5) * 0.1, 0.09 + Math.floor(j / 5) * 0.16]
        m.poutre([u, v, -0.32], [u, v, 0.3 + m.rnd() * 0.08], 0.085, MAT.BOIS, nuancer(C.bois, 0.75 + m.rnd() * 0.45), 7)
      }
    })
  } else {
    a.amphore(-0.85, r + 0.2, 0.9)
    paniers(m, -1.25, 0, r - 0.05, 0.9)
  }
}

/** des fèves sur leurs rames et des carrés de légumes, derrière un mur bas */
function jardinet(a: Atelier, saison: Saison3D, miel: boolean): void {
  const { m } = a
  murette(a, [[-1.6, 1.3], [-1.6, -1.3], [1.6, -1.3], [1.6, 1.3], [0.5, 1.3]], 0.46)
  if (miel) ruches(a, -0.2, -0.88)
  for (let i = miel ? 1 : 0; i < 4; i++) {
    const z = -0.85 + i * 0.52
    m.boite(-0.1, -0.02, z, 2.7, 0.1, 0.32, MAT.UNI, [86, 64, 46])
    if (saison === 'hiver') continue
    for (let j = 0; j < 7; j++) {
      const x = -1.3 + j * 0.4 + (m.rnd() - 0.5) * 0.1
      if (i % 2) houppier(m, [x, 0.17, z], [0.13, 0.11, 0.13], 11, 0.13, saison === 'automne' ? [150, 146, 78] : i === 1 ? [126, 156, 84] : [98, 140, 74], { bouquets: 1, clair: 1.25, port: 'palme', large: 1, long: 1 })
      else {
        m.poutre([x, 0, z], [x + 0.03, 1.05, z + 0.02], 0.012, MAT.BOIS, C.boisClair, 4)
        houppier(m, [x, 0.55, z], [0.1, 0.42, 0.1], 15, 0.1, saison === 'automne' ? [156, 140, 76] : [112, 146, 72], { bouquets: 2, clair: 1.2 })
      }
    }
  }
}

/** tout ce qui entoure les bâtisses ; `lieux` : où, de quel gabarit, et vers où elles regardent */
export function parer(a: Atelier, lieux: readonly (readonly [x: number, z: number, lacet: number, g: Gabarit])[], jardins: readonly Emprise[], saison: Saison3D, riche: boolean): void {
  lieux.forEach(([x, z, lacet, g], i) => a.dans(x, 0, z, lacet, () => (g.rond ? alentour : devant)(a, g, i, saison, riche)))
  for (const [i, j] of jardins.entries()) a.dans(j.x, 0, j.z, i * 1.3 + 0.4, () => jardinet(a, saison, i % 2 === 1))
}

/** la grève : des barques tirées au sec, et ce que les pêcheurs ont laissé autour. Rend ce qui arrête le marcheur. */
export function echouer(a: Atelier, t: Terrain, lieux: readonly (readonly [x: number, z: number, lacet: number])[]): Emprise[] {
  const { m } = a
  const l: Emprise[] = []
  for (const [x, z, b] of lieux) {
    const y = lit(t, x, z)
    a.dans(x, y + 0.02, z, b, () => {
      barque(m)
      // deux rondins sous la quille, l'ancre jetée devant, le bout lové
      for (const u of [-0.9, 0.8]) m.poutre([-0.9, 0.02, u], [0.9, 0.02, u], 0.08, MAT.BOIS, nuancer(C.bois, 0.8), 7)
      ancre(m, 0.7, 0.02, 2.6, 0.6, 0.7, true)
      glene(m, 0.2, 0.02, 2.3, 0.2)
    })
    l.push({ x, z, r: 1.5 })
    // plus haut sur le sable : les filets à sécher, les paniers, la pêche du matin
    const [ux, uz] = [sin(b), cos(b)]
    const s = auLarge(t, x + ux * 4, z + uz * 4) < auLarge(t, x, z) ? 1 : -1
    const [px, pz] = [x + ux * s * 4.6 + uz * 1.8, z + uz * s * 4.6 - ux * 1.8]
    a.dans(px, lit(t, px, pz), pz, b + 0.4, () => {
      claieAFilet(m)
      tasDeFilet(m, -0.7, 0, 0.9, 0.42)
      nasse(m, 0.35, 0, 0.85, 0.6)
      nasse(m, 0.8, 0, 0.6, 2.1, 0.85)
      jarre(m, -1.9, 0, 0.5, 1)
      paniers(m, 1.5, 0, 0.35, 1)
    })
    l.push({ x: px, z: pz, r: 1.2 })
  }
  return l
}
