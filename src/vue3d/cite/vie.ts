import type { BuildingId } from '../../game/types'
import { auvent } from '../chaume'
import { C, MAT, Maillage, USURE, type Teinte } from '../maillage'
import { dUnTrait, mix, norm, type V3 } from '../maths'
import { bloc, houppier, tronc, type Essence, type Saison3D } from '../plantes'
import type { Bete } from './betes'
import { avecFinesse, nappe, sculpter, tube } from '../personnages'
import { Atelier, nuancer, P, PI, cos, sin } from './commun'
import { jarres, metier, teinturier, vannier } from './echoppes'
import { autel, banc, bille, ceramique, enseigne, jouets, outre, pendue, pot, ruban } from './mobilier'
import { guirlande, petale } from './ornements'
import { banniere, hutte, linge, logis, puits, stele, treille, trepied, type Genre } from './ville'

/*
 * ═══════════════════════ CE QUI HABITE ENTRE LES ÉDIFICES ═══════════════════════
 *
 * Une cité n'est pas une pelouse où l'on a posé des monuments. Entre eux il y a
 * des voisins, leurs murets, leurs potagers, leur bois, leurs bêtes. Tout grandit
 * avec la cité : quelques huttes au hameau, un quartier serré à la capitale.
 *
 * Rien ici n'empiète sur un domaine à bâtir, une rue, le terrain d'exercice ni le
 * pied du rempart : les cotes ont été vérifiées sur la grille d'`Obstacles`.
 */

export { BETES, Betail } from './betes'
export type EnVille = [e: Essence, x: number, z: number, k: number]
export interface Vie {
  /** ce qui arrête : murs, meubles, bois */
  dur: Atelier
  /** ce que l'on traverse en froissant : salades, sarments, foin */
  tendre: Maillage
  plantes: EnVille[]
  betes: Bete[]
}

/** 0 à 4 : où en est la cité, tous domaines confondus */
export function rangDe(niv: Record<BuildingId, number>): number {
  const l = Object.values(niv)
  const moyenne = l.reduce((a, b) => a + b, 0) / l.length
  return moyenne < 0.15 ? 0 : Math.max(1, Math.min(4, Math.round(moyenne)))
}

const TERREAU: Teinte = [104, 80, 56]

/** un muret de pierre sèche le long d'une ligne brisée, ses pierres de couvrement de guingois */
function muret(a: Atelier, pts: [number, number][], h = 0.62): void {
  const { m } = a
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    a.dans((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
      m.boite(0, -0.05, 0, l + 0.2, h * 0.5 + 0.05, 0.4, MAT.MOELLON, nuancer(C.pierre, 1.05))
      m.boite(0, h * 0.5, 0, l + 0.12, h * 0.5 - 0.05, 0.33, MAT.MOELLON, nuancer(C.pierre, 1.12))
      for (let u = -l / 2; u < l / 2; ) {
        const w = 0.22 + m.rnd() * 0.24
        m.dans(u + w / 2, h - 0.07 + m.rnd() * 0.02, (m.rnd() - 0.5) * 0.05, (m.rnd() - 0.5) * 0.25, () => m.boite(0, 0, 0, w - 0.02, 0.1 + m.rnd() * 0.08, 0.36 + m.rnd() * 0.06, MAT.ROCHE, nuancer(C.pierreClaire, 0.85 + m.rnd() * 0.3)))
        u += w
      }
    })
  }
}
/** une claie d'osier tressé */
function claie(a: Atelier, pts: [number, number][], h = 0.7): void {
  const { m } = a
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(2, Math.round(l / 0.42))
    a.dans(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      for (let k = 0; k <= n; k++) m.poutre([(k * l) / n, -0.1, 0], [(k * l) / n + (m.rnd() - 0.5) * 0.05, h + m.rnd() * 0.14, 0], 0.032, MAT.BOIS, nuancer(C.bois, 0.85 + m.rnd() * 0.3), 5)
      for (let j = 0; j < 7; j++)
        for (let k = 0; k < n; k++) {
          const s = (j + k) % 2 ? 1 : -1
          const y = 0.08 + j * ((h - 0.1) / 7)
          m.poutre([(k * l) / n, y, s * 0.035], [((k + 1) * l) / n, y + 0.01, -s * 0.035], 0.026, MAT.BOIS, nuancer(C.boisClair, 0.7 + m.rnd() * 0.35), 4)
        }
    })
  }
}
/** l'épouvantail : deux perches, une vieille tunique, un sac de paille pour tête ; les moineaux le connaissent */
function epouvantail(m: Maillage, x: number, z: number): void {
  m.dans(x, 0, z, 0.5, () => {
    m.poutre([0, -0.1, 0], [0.03, 1.62, 0], 0.024, MAT.BOIS, C.boisClair, 6)
    m.poutre([-0.52, 1.24, 0], [0.54, 1.31, 0], 0.018, MAT.BOIS, C.boisClair, 6)
    const t: Teinte = [98, 112, 124]
    nappe(m, 26, 9, (u, w) => {
      const b = u * PI * 2
      const p = 0.5 + 0.5 * sin(b * 7 + w * 2)
      const [r, e] = [0.17 + 0.09 * w + 0.022 * p * w, 0.09 + 0.09 * w + 0.022 * p * w]
      return [0.02 + sin(b) * r, 1.36 - w * (0.68 + 0.07 * sin(b * 5) + 0.04 * sin(b * 13)) - 0.05 * Math.abs(sin(b)) * (1 - w), cos(b) * e]
    }, { mat: MAT.TEINTE, boucle: true, uv: [0.36, 0.22], trame: () => [2], t: (u, w) => nuancer(t, 0.74 + 0.3 * (0.5 + 0.5 * sin(u * PI * 14 + w * 2))) })
    for (const s of [-1, 1]) tube(m, [[s * 0.12, 1.29, 0], [s * 0.27, 1.27, 0], [s * 0.42, 1.245 + s * 0.02, 0.01]], (u) => 0.085 + 0.02 * u + 0.006 * sin(u * 30), 10, 7, MAT.TEINTE, (u) => nuancer(t, 0.8 + 0.2 * sin(u * 25)), 0.8, [0, 1, 0], () => [2], [0.1, 0.1])
    // une pièce rouge, les poignets de paille, la tête et son chapeau
    m.quad([-0.02, 1.0, 0.142], [0.11, 0.98, 0.142], [0.12, 1.12, 0.128], [-0.01, 1.13, 0.128], MAT.UNI, [150, 72, 54])
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.poutre([s * 0.42, 1.25 + s * 0.02, 0], [s * (0.56 + (i % 3) * 0.03), 1.25 + s * 0.02 + sin(i * 2.4) * 0.07, cos(i * 2.4) * 0.07], 0.005, MAT.UNI, nuancer(P.chaume, 0.8 + (i % 4) * 0.1), 3)
    m.sphere(0.03, 1.5, 0.01, 0.098, MAT.ENDUIT, [206, 180, 132], 12, 0.115)
    m.poutre([0.03, 1.4, 0.01], [0.03, 1.415, 0.01], 0.062, MAT.CHAUME, C.boisClair, 9)
    for (const s of [-1, 1]) m.sphere(0.03 + s * 0.034, 1.52, 0.098, 0.011, MAT.UNI, [44, 34, 30], 6)
    m.galbe(0.03, 1.55, 0.005, [[0.26, 0], [0.2, 0.028], [0.108, 0.052], [0.098, 0.1], [0.05, 0.145], [0, 0.15]], 18, MAT.CHAUME, P.chaume, 1, 2)
    // et la corneille à qui il ne fait plus peur
    m.sphere(-0.36, 1.325, 0, 0.034, MAT.UNI, [40, 40, 50], 8, 0.032)
  })
}
/** le fenouil monté : des tiges plus hautes que l'homme du mur, des ombelles jaunes */
function fenouil(m: Maillage, x: number, z: number, k: number): void {
  const R = m.rnd
  for (let i = 0; i < 5; i++) {
    const [b, h] = [i * 2.4 + R(), (0.92 + R() * 0.45) * k]
    const q: V3 = [x + sin(b) * 0.17 * k, h, z + cos(b) * 0.17 * k]
    m.poutre([x + sin(b) * 0.03, 0, z + cos(b) * 0.03], q, 0.0095, MAT.UNI, [122, 142, 74], 5, 0.005)
    for (let j = 0; j < 7; j++) {
      const [g, r] = [j * 2.4, 0.078 * Math.sqrt(j / 7) * k]
      const o: V3 = [q[0] + sin(g) * r, h + 0.05 - r * 0.25, q[2] + cos(g) * r]
      if (j % 2) m.poutre(q, o, 0.0024, MAT.UNI, [138, 148, 70], 3)
      bille(m, o[0], o[1] - 0.004, o[2], 0.021 * k, 0.014, nuancer([222, 186, 62], 0.84 + R() * 0.3))
    }
    // le feuillage, en plumeaux
    for (let j = 0; j < 7; j++) {
      const [y, g] = [h * (0.12 + j * 0.085), b + j * 2.1]
      const p: V3 = [mix(x, q[0], y / h), y, mix(z, q[2], y / h)]
      petale(m, p, [p[0] + sin(g) * 0.17 * k, y + 0.12 * k, p[2] + cos(g) * 0.17 * k], 0.035, norm([-sin(g), 1.2, -cos(g)]), 0.01, MAT.UNI, nuancer([112, 142, 78], 0.75 + R() * 0.4))
    }
  }
}
/** le cardon : une gerbe d'argent, trois têtes d'épines */
function cardon(m: Maillage, x: number, z: number, k: number): void {
  const R = m.rnd
  for (let i = 0; i < 17; i++) {
    const [b, l] = [i * 2.4, (0.5 + R() * 0.22) * k * (1 - 0.25 * (i / 17))]
    const [c, s, h] = [cos(b), sin(b), 0.62 + 0.5 * (i / 17)]
    const p: V3 = [x + s * l * 0.42, l * h, z + c * l * 0.42]
    petale(m, [x, 0.03, z], p, 0.09 * k, norm([-s, 0.9, -c]), 0.02, MAT.UNI, nuancer([146, 160, 132], 0.72 + R() * 0.24))
    petale(m, [mix(x, p[0], 0.8), p[1] * 0.9, mix(z, p[2], 0.8)], [x + s * l * 0.86, l * h * 0.93, z + c * l * 0.86], 0.12 * k, norm([s * 0.4, 1, c * 0.4]), 0.016, MAT.UNI, nuancer([156, 170, 142], 0.84 + R() * 0.24))
  }
  for (let i = 0; i < 3; i++) {
    const p: V3 = [x + sin(i * 2.1) * 0.1, (0.72 + i * 0.1) * k, z + cos(i * 2.1) * 0.1]
    m.poutre([x, 0.1, z], p, 0.012, MAT.UNI, [136, 150, 118], 5)
    m.sphere(p[0], p[1] + 0.03, p[2], 0.044, MAT.UNI, [118, 134, 92], 9, 0.05)
    for (let j = 0; j < 9; j++) m.poutre([p[0], p[1] + 0.065, p[2]], [p[0] + sin(j * 2.4) * 0.03, p[1] + 0.112, p[2] + cos(j * 2.4) * 0.03], 0.008, MAT.UNI, nuancer([124, 92, 158], 0.85 + (j % 3) * 0.14), 4, 0.004)
  }
}
/** la coureuse : la courge monte sur le muret et retombe côté rue, ses gourdes avec elle */
function coureuse(m: Maillage, x: number, z: number, s: number): void {
  const R = m.rnd
  const T: V3[] = [[x, 0.05, z - 0.2], [x + s * 0.06, 0.45, z - 0.04], [x + s * 0.16, 0.74, z + 0.14], [x + s * 0.34, 0.74, z + 0.34], [x + s * 0.46, 0.55, z + 0.5], [x + s * 0.5, 0.34, z + 0.54]]
  const en = (u: number): V3 => { const q = u * (T.length - 1); const i = Math.min(T.length - 2, Math.floor(q)); return [0, 1, 2].map((j) => mix(T[i][j], T[i + 1][j], q - i)) as V3 }
  tube(m, T, (u) => 0.013 - 0.006 * u, 5, 16, MAT.UNI, [126, 142, 78])
  for (let i = 0; i < 17; i++) {
    const [p, g] = [en((i + 0.5) / 17), i * 2.4 + R()]
    const l = 0.12 + R() * 0.07
    petale(m, [p[0] + sin(g) * 0.03, p[1] + 0.035, p[2] + cos(g) * 0.03], [p[0] + sin(g) * (0.03 + l), p[1] + 0.05 + R() * 0.05, p[2] + cos(g) * (0.03 + l) * 0.8], l * 1.15, norm([sin(g) * 0.3, 1, 0.5]), 0.022, MAT.UNI, nuancer([108, 140, 66], 0.78 + R() * 0.4))
  }
  for (const [u, c] of [[0.52, [214, 176, 84]], [0.86, [176, 178, 98]]] as [number, Teinte][]) {
    const p = en(u)
    m.galbe(p[0] + 0.05, p[1] - (u > 0.6 ? 0.2 : -0.01), p[2] + (u > 0.6 ? 0.06 : -0.03), [[0, 0], [0.05, 0.012], [0.078, 0.06], [0.06, 0.11], [0.03, 0.145], [0.026, 0.18], [0.008, 0.2]], 12, MAT.UNI, c, 1, 2)
  }
  for (let i = 0; i < 3; i++) { const p = en(0.3 + i * 0.22); for (let j = 0; j < 5; j++) petale(m, [p[0], p[1] + 0.07, p[2] + 0.04], [p[0] + sin(j * 1.257) * 0.05, p[1] + 0.1, p[2] + 0.04 + cos(j * 1.257) * 0.05], 0.036, [0, 1, 0.3], -0.006, MAT.UNI, [230, 178, 54]) }
}
/** un potager : planches de terre bombées, salades, choux, fèves sur leurs rames */
function potager(a: Atelier, v: Maillage, w: number, d: number, saison: Saison3D): void {
  const { m } = a
  m.boite(0, -0.02, 0, w, 0.05, d, MAT.ENDUIT, TERREAU)
  const n = Math.round(w / 0.62)
  a.apart(Math.round(w * 100 + d * 10), (R) => {
    // des carrés bordés de planches, calées par des piquets ; entre eux, on marche sur de la paille
    for (let i = 0; i < n; i += 2) {
      const [x0, x1] = [-w / 2 + (i * w) / n + 0.03, -w / 2 + (Math.min(n, i + 2) * w) / n - 0.03]
      for (const s of [-1, 1]) {
        const h = 0.13 + R() * 0.03
        m.boite((x0 + x1) / 2, -0.02, s * (d / 2 - 0.1), x1 - x0, h, 0.035, MAT.BOIS, nuancer(C.bois, 0.75 + R() * 0.3), true)
        m.boite(s < 0 ? x0 : x1, -0.02, 0, 0.035, h, d - 0.2, MAT.BOIS, nuancer(C.bois, 0.75 + R() * 0.3), true)
        for (const x of [x0, x1]) m.poutre([x, -0.05, s * (d / 2 - 0.1)], [x + (R() - 0.5) * 0.02, 0.2 + R() * 0.05, s * (d / 2 - 0.1)], 0.022, MAT.BOIS, C.boisSombre, 5)
      }
    }
  })
  a.fin(({ m: f }) => {
    const R = f.rnd
    // la paille des allées, des courges qui mûrissent, celle qui passe le mur
    for (let i = 0; i < 40; i++) { const [x, z, l] = [(R() - 0.5) * w, (R() < 0.5 ? -1 : 1) * (d / 2 - 0.02 - R() * 0.06), R() * 6]; f.poutre([x, 0.035, z], [x + cos(l) * 0.13, 0.04 + R() * 0.02, z + sin(l) * 0.06], 0.005, MAT.UNI, nuancer(P.chaume, 0.8 + R() * 0.5), 3) }
    if (saison === 'hiver') return
    for (const s of [-1, 1]) coureuse(f, s * (w / 2 - 0.55), d / 2, s)
    for (let i = 0; i < 4; i++) { const [x, z] = [(R() - 0.5) * (w - 0.8), (R() - 0.5) * (d - 0.7)]; tube(f, [[x, 0.15, z], [x + 0.06, 0.17, z + 0.03], [x + 0.13, 0.16, z + 0.02]], (u) => 0.05 + 0.028 * sin(u * PI), 10, 6, MAT.UNI, (u) => nuancer([204, 170, 82], 0.72 + 0.36 * Math.abs(sin(u * PI * 5)))) }
  }, true)
  a.fin(({ m: f }) => {
    // un arrosoir de terre, une bêche plantée, et ce qui monte plus haut que le mur
    const R = f.rnd
    ceramique(f, w / 2 - 0.12, 0.02, d / 2 - 0.1, 0.36, 'hydrie', 205, 6, R() * 6, 16)
    const [bx, bz] = [-w / 2 + 0.16, d / 2 - 0.14]
    f.poutre([bx, 0.16, bz], [bx + 0.06, 1.0, bz + 0.03], 0.016, MAT.BOIS, C.boisClair, 6)
    f.boite(bx - 0.004, 0.0, bz, 0.15, 0.2, 0.014, MAT.BRONZE, nuancer(C.bronze, 0.75))
    if (saison !== 'hiver') {
      fenouil(f, -w * 0.36, -d / 2 + 0.24, 1)
      fenouil(f, w / 2 - 0.3, -d / 2 + 0.3, 0.86)
      cardon(f, -w / 2 + 0.42, d * 0.12, 1)
    }
  })
  // il se voit par-dessus le mur, et son ombre passe la rue
  if (Math.round(w * 100 + d * 10) % 3 === 1) epouvantail(m, w * 0.2, -d * 0.08)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n
    m.poutre([x, -0.02, -d / 2 + 0.2], [x, -0.02, d / 2 - 0.2], 0.15, MAT.ENDUIT, nuancer(TERREAU, 0.85 + (i % 2) * 0.1), 8)
    const g = i % 4
    for (let z = -d / 2 + 0.32; z < d / 2 - 0.2; z += g === 2 ? 0.42 : 0.32) {
      const k = 0.8 + v.rnd() * 0.4
      if (saison === 'hiver' && g !== 0) continue
      if (g === 0) houppier(v, [x, 0.21, z], [0.155 * k, 0.11 * k, 0.155 * k], 13, 0.12, [118, 142, 96], { bouquets: 1, large: 1.1, long: 0.9, monte: 0.2, clair: 1.2, vent: 0 })
      else if (g === 1) houppier(v, [x, 0.17, z], [0.1 * k, 0.07, 0.1 * k], 8, 0.09, [138, 162, 74], { bouquets: 1, large: 1.1, long: 0.9, monte: 0.4, clair: 1.3, vent: 0 })
      else if (g === 2) {
        for (const s of [-1, 1]) v.poutre([x + s * 0.16, 0.05, z], [x, 1.15, z], 0.013, MAT.BOIS, C.boisClair, 4)
        houppier(v, [x, 0.6, z], [0.14, 0.46, 0.14], 20, 0.1, [104, 134, 66], { bouquets: 1, monte: 0.6, clair: 1.2 })
        for (let j = 0; j < 3; j++) v.sphere(x + (v.rnd() - 0.5) * 0.24, 0.35 + j * 0.24, z + 0.1, 0.022, MAT.UNI, [214, 200, 190], 4)
      } else for (let j = 0; j < 4; j++) v.poutre([x + (v.rnd() - 0.5) * 0.1, 0.1, z], [x + (v.rnd() - 0.5) * 0.2, 0.34 + v.rnd() * 0.12, z + (v.rnd() - 0.5) * 0.16], 0.011, MAT.UNI, [112, 140, 78], 4, 0.003)
    }
  }
}
/** une forme tournée, sans facettes : les crânes et les dômes que l'on voit de tout près */
const dome = (m: Maillage, x: number, y: number, z: number, p: [number, number][], seg: number, mat: number, t: Teinte) =>
  tronc(m, p.map(([r, h]): [number, number, number, number] => [x, y + h, z, r]), seg, 0, t, 4, 0, mat)

/** le four à pain : dôme de terre, gueule noire, pelle appuyée */
function four(a: Atelier): void {
  const { m } = a
  m.boite(0, 0, 0, 1.55, 0.5, 1.5, MAT.MOELLON, C.pierre)
  m.boite(0, 0.5, 0.1, 1.62, 0.07, 1.7, MAT.PIERRE, C.pierreClaire, true)
  dome(m, 0, 0.55, -0.05, [[0.7, 0], [0.69, 0.22], [0.55, 0.48], [0.28, 0.66], [0, 0.72]], 20, MAT.ENDUIT, P.terre)
  for (let i = 0; i < 7; i++) {
    const b = -1.35 + i * 0.45
    m.dans(sin(b) * 0.27, 0.58 + cos(b) * 0.27 + 0.02, 0.62, 0, () => m.boite(0, -0.06, 0, 0.15, 0.14, 0.18, MAT.PIERRE, C.toitSombre, true))
  }
  m.poutre([0, 0.62, 0.55], [0, 0.62, 0.69], 0.21, MAT.UNI, C.noir, 14)
  a.flamme(0, 0.57, 0.62, 0.26, 0.9)
  a.fumee(0, 1.4, -0.2, 0.7)
  m.poutre([0.85, 0, 0.75], [0.72, 1.5, 0.5], 0.022, MAT.BOIS, C.boisClair, 5)
  m.boite(0.86, 0, 0.77, 0.24, 0.32, 0.03, MAT.BOIS, C.boisClair)
  for (let i = 0; i < 4; i++) m.sphere(-0.55 + (i % 2) * 0.2, 0.63, 0.62 + Math.floor(i / 2) * 0.17, 0.095, MAT.ENDUIT, [178, 122, 66], 8, 0.055)
}
/** des bûches fendues, empilées contre deux piquets */
function bucher(a: Atelier, l: number): void {
  const { m } = a
  for (const s of [-1, 1]) m.poutre([(s * l) / 2, -0.1, 0], [(s * l) / 2, 1.05, 0], 0.05, MAT.BOIS, C.boisSombre, 5)
  const n = Math.floor(l / 0.17)
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < n - (j % 2); i++) {
      const x = -l / 2 + 0.12 + (i + (j % 2) * 0.5) * 0.17
      const y = 0.08 + j * 0.15
      const e = (m.rnd() - 0.5) * 0.08
      const t = nuancer(C.bois, 0.7 + m.rnd() * 0.4)
      const r = 0.064 + m.rnd() * 0.022
      m.poutre([x, y, -0.24 + e], [x, y, 0.24 + e], r, MAT.BOIS, t, 8)
      const coupe = nuancer(C.boisClair, 0.85 + m.rnd() * 0.3)
      m.poutre([x, y, 0.24 + e], [x, y, 0.246 + e], r * 0.84, MAT.UNI, coupe, 8)
      m.poutre([x, y, 0.246 + e], [x, y, 0.249 + e], r * 0.4, MAT.UNI, nuancer(coupe, 0.8), 6)
    }
}
/** une grande jarre à provisions, ventrue, cordée */
function pithos(a: Atelier, x: number, z: number, k = 1): void {
  const { m } = a
  const t = nuancer(P.terre, 0.85 + m.rnd() * 0.3)
  m.galbe(x, 0, z, [[0.16 * k, 0], [0.34 * k, 0.3 * k], [0.4 * k, 0.62 * k], [0.32 * k, 0.92 * k], [0.21 * k, 1.04 * k], [0.27 * k, 1.12 * k], [0.19 * k, 1.1 * k]], 16, MAT.ENDUIT, t, 1, 3)
  m.tour(x, 1.05 * k, z, [[0.2 * k, 0], [0, 0.004]], 12, MAT.UNI, C.noir)
  for (const [y, r] of [[0.42, 0.375], [0.68, 0.4], [0.88, 0.345]]) m.tour(x, y * k, z, [[r * k, -0.015], [(r + 0.022) * k, 0.01], [r * k, 0.035]], 16, MAT.UNI, nuancer(t, 0.78))
}
/** la fontaine de quartier : un mur, deux mufles, une auge */
function fontaine(a: Atelier, belle: boolean): void {
  const { m } = a
  m.boite(0, 0, -0.3, 2, 1.5, 0.34, belle ? MAT.PIERRE : MAT.MOELLON, C.pierreClaire)
  m.boite(0, 1.5, -0.3, 2.2, 0.12, 0.5, MAT.PIERRE, C.pierreClaire, true)
  if (belle) m.dans(0, 1.62, -0.3, 0, () => m.toit(0, 0, 0, 0.42, 2, 0.4, MAT.PIERRE, C.pierreClaire, P.bleu, MAT.ENDUIT, 0.05))
  for (const [x, z, w, d] of [[0, 0.72, 2, 0.14], [-0.93, 0.3, 0.14, 0.9], [0.93, 0.3, 0.14, 0.9]]) m.boite(x, 0, z, w, 0.52, d, MAT.PIERRE, nuancer(C.pierreClaire, 0.95))
  m.quad([-0.88, 0.42, 0.66], [0.88, 0.42, 0.66], [0.88, 0.42, -0.14], [-0.88, 0.42, -0.14], MAT.BRONZE, [52, 84, 92])
  for (const s of [-1, 1]) {
    m.sphere(s * 0.45, 0.98, -0.1, 0.11, MAT.BRONZE, C.bronze, 9)
    for (let k = 0; k < 4; k++) m.poutre([s * 0.45, 0.94 - k * k * 0.035, 0 + k * 0.08], [s * 0.45, 0.94 - (k + 1) ** 2 * 0.035, 0.08 + k * 0.08], 0.014, MAT.BRONZE, [170, 198, 204], 4)
  }
  a.amphore(1.35, 0.5, 0.95)
}
/** une borne d'Hermès au carrefour : la gaine équarrie, les tenons où l'on accroche des couronnes, la tête du dieu */
function herme(a: Atelier): void {
  const { m } = a
  const t = P.marbre
  m.boite(0, 0, 0, 0.56, 0.1, 0.52, MAT.PIERRE, C.pierre)
  m.boite(0, 0.1, 0, 0.44, 0.08, 0.4, MAT.PIERRE, nuancer(C.pierreClaire, 1.02))
  // la gaine s'évase à peine vers les épaules
  const [b0, h0] = [[0.118, 0.1], [0.142, 0.115]]
  for (let i = 0; i < 4; i++) {
    const p = (j: number, [w, d]: number[], y: number): V3 => [[-w, y, d], [w, y, d], [w, y, -d], [-w, y, -d]][j % 4] as V3
    m.quad(p(i, b0, 0.18), p(i + 1, b0, 0.18), p(i + 1, h0, 1.24), p(i, h0, 1.24), MAT.MARBRE, nuancer(t, 0.98))
  }
  // les épaules arrondies, puis le cou
  dome(m, 0, 1.235, 0, [[0.166, 0], [0.16, 0.02], [0.12, 0.055], [0.078, 0.075]], 18, MAT.MARBRE, t)
  for (const s of [-1, 1]) { m.boite(s * 0.19, 1.03, 0, 0.13, 0.1, 0.1, MAT.MARBRE, t, true); m.boite(s * 0.256, 1.02, 0, 0.012, 0.12, 0.12, MAT.MARBRE, nuancer(t, 1.04), true) }
  // de loin, une tête ébauchée suffit ; celle qui sourit se pose par-dessus, et la recouvre
  m.poutre([0, 1.24, 0], [0, 1.46, 0.004], 0.07, MAT.MARBRE, t, 8)
  m.sphere(0, 1.51, 0.008, 0.115, MAT.MARBRE, nuancer(t, 0.94), 9, 0.165)
  m.sphere(0, 1.4, 0.075, 0.06, MAT.MARBRE, nuancer(t, 0.86), 6, 0.08)
  a.fin(({ m: f }) => avecFinesse(1, () => sculpter(f, 0, 1.255, 0.004, 1.78, MAT.MARBRE, nuancer(t, 0.94), { coiffure: 'court', barbe: 'courte', archaique: true, traits: { nez: 0.2, age: 0.3, machoire: 0.3 } })), true)
  a.fin(({ m: f }) => {
    // la couronne d'hier, les rubans, l'huile qu'on verse en passant
    guirlande(f, [-0.24, 1.1, 0.12], [0.24, 1.1, 0.12], 0.13, 0.034, [116, 136, 72], null, 22)
    for (const s of [-1, 1]) for (const k of [0, 1]) ruban(f, s * (0.235 + k * 0.02), 1.09, 0.13 + k * 0.012, 0.3 - k * 0.07, 0.024, P.rouge, s + k * 2)
    ceramique(f, 0.2, 0.1, 0.24, 0.17, 'lecythe', 200, 5, 0.6, 14)
    ceramique(f, -0.17, 0.18, 0.16, 0.1, 'coupe', 202, 8, 0, 14)
  })
  // la dédicace, que l'on suit du doigt
  a.fin(({ m: f }) => {
    f.quad([-0.09, 0.62, 0.114], [0.09, 0.62, 0.114], [0.09, 0.84, 0.116], [-0.09, 0.84, 0.116], MAT.MARBRE, nuancer(t, 0.86))
    for (let i = 0; i < 5; i++) for (let k = 0; k < 7; k++) if ((i * 5 + k * 3) % 11) f.quad([-0.08 + k * 0.023, 0.64 + i * 0.038, 0.1165], [-0.066 + k * 0.023, 0.64 + i * 0.038, 0.1165], [-0.066 + k * 0.023, 0.644 + i * 0.038 + (k % 3) * 0.006, 0.1165], [-0.08 + k * 0.023, 0.656 + i * 0.038, 0.1165], MAT.UNI, [134, 62, 44])
  }, true)
}
/** l'appentis de l'âne : trois murs bas, un toit, sa mangeoire ; ouvert vers +Z */
function etable(a: Atelier, v: Maillage, chaume: boolean): void {
  const { m } = a
  m.boite(0, 0, -0.85, 3.1, 1.5, 0.24, MAT.MOELLON, C.pierre)
  m.boite(-1.45, 0, 0, 0.24, 1.2, 1.6, MAT.MOELLON, C.pierre)
  for (const x of [-1.45, 0.1, 1.45]) {
    m.poutre([x, 0, 0.8], [x, 1.8, 0.8], 0.07, MAT.BOIS, C.bois, 6)
    m.poutre([x, 1.75, 1], [x, 2.3, -1.05], 0.05, MAT.BOIS, C.boisSombre, 5)
  }
  m.poutre([-1.7, 1.76, 0.82], [1.7, 1.76, 0.82], 0.055, MAT.BOIS, C.boisSombre, 6)
  const mat = chaume ? MAT.CHAUME : MAT.TUILE
  m.quad([-1.75, 1.84, 1.15], [1.75, 1.84, 1.15], [1.75, 2.4, -1.15], [-1.75, 2.4, -1.15], mat, chaume ? P.chaume : C.toit)
  if (chaume) auvent(m, [-1.75, 1.84, 1.15], [1.75, 1.84, 1.15], [1.75, 2.4, -1.15], [-1.75, 2.4, -1.15], P.chaume, { dessous: 0.08 })
  m.quad([1.75, 1.79, 1.15], [-1.75, 1.79, 1.15], [-1.75, 2.35, -1.15], [1.75, 2.35, -1.15], MAT.BOIS, C.boisSombre)
  m.boite(0.7, 0.35, -0.5, 1.2, 0.3, 0.4, MAT.BOIS, C.bois, true)
  foin(v, 0.7, 0.62, -0.5, 0.5, 0.16)
  foin(v, -0.7, 0.1, -0.3, 0.62, 0.3)
}
/** une brassée de foin : un tas et ses brins */
function foin(v: Maillage, x: number, y: number, z: number, r: number, h: number): void {
  v.sphere(x, y, z, r, MAT.CHAUME, nuancer(P.chaume, 0.95), 11, h)
  for (let i = 0; i < 26; i++) {
    const [b, q] = [v.rnd() * 6.28, r * (0.5 + v.rnd() * 0.65)]
    const p: V3 = [x + cos(b) * q, y + h * (1 - q / r / 1.3) + 0.02, z + sin(b) * q]
    v.poutre(p, [p[0] + (v.rnd() - 0.5) * 0.3, p[1] + 0.05 + v.rnd() * 0.08, p[2] + (v.rnd() - 0.5) * 0.3], 0.007, MAT.UNI, nuancer(P.chaume, 0.8 + v.rnd() * 0.5), 3)
  }
}
/** des ruches de paille sur leur planche */
function ruches(a: Atelier): void {
  const { m } = a
  m.boite(0, 0.32, 0, 1.9, 0.07, 0.6, MAT.BOIS, C.bois, true)
  for (const s of [-1, 1]) m.boite(s * 0.75, 0, 0, 0.2, 0.32, 0.45, MAT.MOELLON, C.pierre)
  for (let i = 0; i < 3; i++) {
    const x = -0.62 + i * 0.62
    m.galbe(x, 0.39, 0, [[0.23, 0], [0.25, 0.16], [0.19, 0.36], [0.05, 0.47], [0, 0.48]], 12, MAT.CHAUME, nuancer(P.chaume, 0.9 + i * 0.07), 1, 2)
    for (let j = 0; j < 4; j++) m.tour(x, 0.44 + j * 0.1, 0, [[0.246 - j * j * 0.012, 0], [0.258 - j * j * 0.012, 0.018], [0.246 - j * j * 0.013, 0.036]], 12, MAT.CHAUME, C.boisSombre)
    m.poutre([x, 0.46, 0.2], [x, 0.46, 0.26], 0.03, MAT.UNI, C.noir, 6)
  }
}

/** les parcelles bâties : x, z, lacet, genre à la capitale, emprise, premier rang où l'on s'y installe */
const VOISINS: [number, number, number, Genre, number, number, number][] = [
  [2.4, -13.8, 0.06, 'galerie', 3.3, 2.7, 1],
  [-4.3, 13.4, PI / 2, 'retrait', 3, 2.7, 1],
  [13.4, -5.6, 0.04, 'galerie', 3.4, 2.7, 1],
  [-13.2, -3.7, PI / 2 - 0.1, 'terrasse', 2.9, 2.6, 2],
  [4.8, 12.4, -PI / 2, 'tour', 2.9, 2.6, 2],
  [1.4, -20.2, 0.35, 'retrait', 3, 2.7, 2],
  [18.4, -5.4, -0.08, 'terrasse', 2.9, 2.6, 2],
  [-18, -4.1, 0.1, 'galerie', 3.2, 2.6, 3],
  [-9.3, 21.3, 2.75, 'auvent', 3, 2.5, 3],
  [9.6, 21, -2.85, 'simple', 3.1, 2.5, 3],
  [5.4, 16.8, -PI / 2 - 0.15, 'auvent', 2.8, 2.4, 3],
  [23.2, -6.6, -0.5, 'tour', 2.8, 2.6, 4],
  [-20.8, 3.9, PI - 0.15, 'retrait', 3, 2.7, 4],
  [6.3, -23.2, -0.2, 'simple', 2.9, 2.5, 4],
  [21.3, -12.4, -1.25, 'auvent', 3, 2.5, 4],
  [-23.2, -3.4, 0.95, 'terrasse', 2.7, 2.5, 4],
]
const ENDUITS = [P.creme, P.rose, P.ocre, P.sable, P.creme, P.terre]
const BANDES = [P.bleu, P.rouge, null, P.bleu, P.terre]
const VOLETS = [P.bleu, P.vert, P.rouge, P.bleu]

export const vivre = (niv: Record<BuildingId, number>, saison: Saison3D): Vie => dUnTrait(vivrePeuAPeu(niv, saison))
/** la même, qui rend la main entre deux maisons : d'un trait, elle figeait l'image cent cinquante millisecondes */
export function* vivrePeuAPeu(niv: Record<BuildingId, number>, saison: Saison3D): Generator<void, Vie> {
  const n = rangDe(niv)
  const a = new Atelier(new Maillage(97), true)
  const { m } = a
  m.usure = USURE[n]
  m.soigne = true
  const v = new Maillage(98)
  const plantes: EnVille[] = []
  const betes: Bete[] = []
  /** dans le même repère pour ce qui arrête et ce qui plie */
  const ici = (x: number, z: number, l: number, f: () => void) => a.dans(x, 0, z, l, () => v.dans(x, 0, z, l, f))

  // ── les voisins ──
  for (const [i, [x, z, l, g, w, d, rang]] of VOISINS.entries()) {
    if (n < rang) continue
    yield
    a.dans(x, 0, z, l, () => {
      if (n === 1) hutte(a, 1.35, 1.5, i % 2 ? P.ocre : P.terre)
      // on ne rebâtit pas tout d'un coup : les dernières venues gardent leurs pans de bois
      else if (n === 2 || (n === 3 && rang === 3 && i % 2)) logis(a, 'bourg', w, d, ENDUITS[i % 6], null, VOLETS[i % 4])
      else logis(a, n === 4 ? g : g === 'tour' || g === 'galerie' ? (i % 2 ? 'retrait' : 'auvent') : g, w, d, ENDUITS[i % 6], BANDES[i % 5], VOLETS[i % 4])
    })
  }
  yield

  // ── le pas des portes : ce que chaque maison montre d'elle à la rue ──
  if (n >= 2) a.seuils.filter((q) => q[1] < 0.3).forEach(([x, , z, l, w], i) => a.dans(x, 0, z, l, () => {
    const s = i % 2 ? 1 : -1
    if (i % 3 !== 2) ceramique(m, s * (w / 2 + 0.3), 0, 0.21, 0.62 + (i % 4) * 0.05, i % 2 ? 'amphore' : 'hydrie', [200, 205, 202][i % 3], 6, i, 14)
    a.fin(({ m: f }) => {
      const R = f.rnd
      pot(f, R, -s * (w / 2 + 0.27), 0.2, 1.05)
      pot(f, R, -s * (w / 2 + 0.6), 0.17, 0.78)
      if (i % 3 === 2) pot(f, R, s * (w / 2 + 0.28), 0.2, 1.2)
      if (i % 2 === 0 && n >= 3) enseigne(f, 0, 2.02, 0.06, (i / 2) % 5, [P.bleu, P.rouge, P.vert, [118, 46, 38], P.bleu][(i / 2) % 5] as Teinte, 0.9)
      if (i % 4 === 1) pendue(f, s * (w / 2 + 0.32), 1.72, 0.09, 0.42, 0.72, [P.rouge, P.bleu, P.ocre][i % 3], i)
    })
    if (i % 3 === 0) a.fin(({ m: f }) => jouets(f, f.rnd, -s * (w / 2 + 0.55), 0.62, i), true)
  }))

  // ── les jardins : la claie d'abord, la pierre sèche ensuite ──
  yield
  const clos = (rang: number, x: number, z: number, l: number, w: number, d: number) => {
    if (n < rang) return
    ici(x, z, l, () => {
      potager(a, v, w - 0.5, d - 0.5, saison)
      const [p, q] = [w / 2, d / 2]
      const pts: [number, number][] = [[p, -q], [-p, -q], [-p, q], [p, q], [p, q - (d - 1.1) * 0.5]]
      if (n < 3) claie(a, pts)
      else muret(a, pts)
      if (n >= 3) a.panier(p - 0.5, q - 0.5, 0.9, [104, 116, 56])
    })
  }
  clos(1, 4.7, -18.3, 0.1, 3.4, 2.8)
  clos(1, -15, 2.4, 0.05, 4.2, 2.7)
  yield
  clos(2, -4.6, 16.4, 0.02, 3, 2.3)
  clos(2, 18.6, -9.2, -0.1, 3.3, 2.5)
  clos(3, -13.2, 22.1, -0.45, 2.9, 2.2)
  clos(4, -22.3, -8.7, 0.9, 3.4, 2.6)

  yield
  if (n >= 1) {
    // ── les abords : ce que chacun laisse devant sa porte ──
    a.dans(15.5, 0, 4.7, PI + 0.05, () => v.dans(15.5, 0, 4.7, PI + 0.05, () => etable(a, v, n < 3)))
    a.charrette(11.8, 4.5, 1.35, n >= 2)
    a.dans(4.9, 0, -12.6, 0.1, () => bucher(a, 1.5))
    a.dans(-6.6, 0, 11.4, PI / 2, () => bucher(a, 1.3))
    pithos(a, 0.1, -13.2, 0.95)
    pithos(a, -0.2, -14.1, 0.8)
    a.panier(-2.2, 11.4, 1.1, [186, 140, 62])
    for (const [x, z, r] of [[-11.4, 4.2, 0.55], [7.3, -19.6, 0.6], [-25.4, 5.2, 0.8], [-24.7, 5.9, 0.5], [-10.6, 21, 0.5], [-7.1, 23.7, 0.4], [-1.3, -24.6, 0.9], [-2.4, -24.9, 0.6], [21.4, -15.4, 0.6], [-7.2, 25.4, 0.6], [11.3, -9, 0.4]] as const) bloc(m, x, 0.02, z, r, r * 0.72, [178, 166, 142])
    // la corde à linge entre deux perches
    for (const z of [13.2, 16]) m.poutre([7.7, -0.1, z], [7.7, 1.95, z], 0.05, MAT.BOIS, C.bois, 6)
    linge(a, [7.7, 1.85, 16], [7.7, 1.85, 13.2], 3 + Math.min(n, 2))
    a.dans(-2.9, 0, 10.2, 0.4, () => (n < 3 ? m.poutre([-0.7, 0.2, 0], [0.7, 0.2, 0], 0.2, MAT.BOIS, C.bois, 9) : banc(a, 1.5)))
    betes.push(['poule', 3.6, -11.4, 0, 2.2], ['poule', 4.4, -10.8, 1, 2.2], ['poule', 3, -10.6, 2, 2.2], ['chevre', 9.2, 17.4, 0, 1.3], ['ane', 14.4, 4.3, 0.15, 0], ['chien', -7.7, 6.4, 0.6, 0], ['dormeur', 4.6, -11.5, -0.6, 0], ['coq', 3.9, -10.9, 0, 2], ['chevreau', 9.5, 16.9, 0, 1.6])
    for (let i = 0; i < 3; i++) betes.push(['poussin', 3.4 + i * 0.2, -11 + (i % 2) * 0.25, i, 1])
    m.poutre([9.2, -0.2, 17.4], [9.2, 0.5, 17.4], 0.045, MAT.BOIS, C.bois, 6)
  }
  yield
  if (n >= 2) {
    a.dans(-10.9, 0, 1, PI / 2, () => fontaine(a, n >= 4))
    a.dans(7.4, 0, 10.9, -0.5, () => four(a))
    puits(a, 21.6, -2.9, n >= 3)
    a.dans(21.6, 0, -2.9, 0, () => a.fin(({ m: f }) => { outre(f, -0.4, 1.62, 0.09, 0.9); outre(f, 0.36, 1.6, 0.1, 0.8); ceramique(f, 1.0, 0, 0.3, 0.6, 'hydrie', 200, 6, 0.4); ceramique(f, 0.92, 0, -0.35, 0.52, 'hydrie', 205, 6, 2) }))
    a.dans(20.9, 0, -5.6, -PI / 2, () => bucher(a, 1.4))
    yield
    // les étals du marché, au bord de la grand-rue
    a.etal(9.6, -1.3, 0.02, P.ocre)
    a.dans(-15.4, 0, -1.6, 0, () => a.grumes(0, 0, 2, 1.3))
    for (const [x, z, k] of [[-11.4, -5.5, 1], [-11.1, -1.8, 0.85], [16.5, -3.6, 0.9], [15.8, -6.8, 0.95]]) pithos(a, x, z, k)
    betes.push(['poule', -16.4, -0.6, 0, 2.4], ['poule', -17.1, 0.1, 1, 2.4], ['poule', -15.9, 0.2, 2, 2.4], ['chat', -13.4, 1.05, 2.8, 0, n >= 3 ? 0.64 : 0], ['pigeon', -4.8, 5.1, 0, 1.6], ['coq', -16.8, 0.2, 0, 2.2])
    for (let i = 0; i < 4; i++) betes.push(['poussin', -16.2 + (i % 2) * 0.3, -0.2 + i * 0.13, i, 1.2])
    muret(a, [[-25.9, 8.6], [-25.2, 10.6]])
    a.dans(-24.6, 0, 8.2, 1.35, () => ruches(a))
  }
  yield
  if (n >= 3) {
    a.etal(12, -1.6, -0.05, P.rouge)
    a.dans(9.9, 0, -4.3, PI + 0.1, () => a.charrette(0, 0, 0, false))
    for (const [x, z, l] of [[-1.9, 8.4, 0.3], [2.6, 7.6, 0], [18.6, -2.7, 0]]) a.dans(x, 0, z, l, () => herme(a))
    for (const [x, z, l] of [[3.45, 7.75, 0.1], [19.5, -2.85, 0]]) a.dans(x, 0, z, l, () => autel(a, 0.9, x > 9 ? 1 : 0))
    a.dans(18.3, 0, 3.7, PI, () => stele(a, true))
    a.dans(-8.6, 0, -4.8, 0.7, () => stele(a, true))
    yield
    // les gens de métier travaillent dehors, sur la terre des bords, face à la rue
    a.dans(4.95, 0, 9.3, PI + 0.2, () => teinturier(a))
    a.dans(-5, 0, 10.1, PI - 0.35, () => vannier(a))
    a.dans(5.1, 0, -7.6, PI / 2, () => jarres(a))
    a.dans(-9.5, 0, 12.2, PI, () => metier(a))
    // d'une maison à l'autre, par-dessus la rue du sud
    a.apart(815, () => linge(a, [-2.95, 2.62, 12.7], [2.74, 3.1, 12.7], 7))
    yield
    // la ruelle du couchant, sous ses treilles
    ici(-18.4, -1.4, 0.1, () => treille(a, 2.8, 1.3, 1.95, 0, saison !== 'hiver'))
    a.dans(-22, 0, 0.6, 0.2, () => banc(a, 1.5))
    a.dans(2.8, 0, 17, PI / 2, () => banc(a, 1.2))
    muret(a, [[20.8, -9.3], [20.4, -10.1]])
    muret(a, [[3.4, -16.5], [-0.8, -16.9], [-1.2, -19.6]])
    a.brasero(-9.3, 4.9, 0, 1.05)
    a.brasero(18, 3.1, 0, 1.05)
    a.brasero(2.7, 9.6, 0, 0.95)
    linge(a, [-15.2, 2.1, -2.9], [-16.5, 2.1, -2.9], 1)
    for (let i = 0; i < 5; i++) a.amphore(6.9 + (i % 3) * 0.3, 19.2 + Math.floor(i / 3) * 0.32, 0.8 + m.rnd() * 0.3)
    a.caisse(12.2, 19.8, 0.55, 0.4)
    a.caisse(12.7, 20.3, 0.45, 1)
    betes.push(['chat', 3, -16.55, 0.4, 0, 0.66], ['dormeur', 19.2, -3.6, 1.8, 0], ['poule', 10.4, 18.6, 0, 1.8], ['poule', 11.1, 18.3, 0, 1.8], ['pigeon', 7.4, 5.2, 0, 1.4], ['chatte', 17.4, -10.6, 2.6, 0, 0.66])
  }
  yield
  if (n >= 4) {
    // la voie d'honneur : bannières et trépieds, de la porte à la place
    for (const x of [13.6, 18.6, 23.4]) banniere(a, x, x > 15 ? -2.1 : -2.6, 4.2, x === 18.6 ? P.bleu : P.rouge)
    trepied(a, 9.9, 4.3, 0.95)
    trepied(a, 19.8, 3.1, 0.95)
    a.dans(24.3, 0, -2.9, 0, () => fontaine(a, true))
    a.dans(-7.6, 0, 18.2, 2.6, () => banc(a, 1.4))
    betes.push(['chat', -21.3, 0.55, 1.2, 0, 0.44], ['pigeon', 9.6, 0.6, 0, 1.2])
    a.statue(-9.8, -5.9, 0, 2.3)
  }
  for (let i = 0; i < 2 + n; i++) betes.push(['hirondelle', -2 + i * 3.1, -4 + i * 2.3, i, 9 + (i % 3) * 3])

  // ── les arbres : peu au hameau, chacun à sa place quand la cité est faite ──
  const planter = (rang: number, l: EnVille[]) => n >= rang && plantes.push(...l)
  planter(0, [
    ['cypres', -20.7, -13.4, 1.05], ['cypres', -20.4, -17.6, 1.1], ['olivier', -0.2, -11.3, 1], ['chene', -24.6, 1.6, 0.95],
    ['olivier', -24.2, 11.2, 1], ['olivier', 23, 12.6, 0.95], ['parasol', 24.6, -10.2, 0.95], ['olivier', 8.4, -26, 1], ['figuier', -7.2, 16.9, 0.95],
    ['buisson', -12.4, -6.3, 0.9], ['buisson', 13.7, 21.9, 1], ['buisson', 25.3, 3.1, 1], ['buisson', -16.6, 22.4, 1.1], ['buisson', 6.9, -9.9, 0.9],
  ])
  planter(1, [['figuier', 6.3, -14.9, 0.85], ['olivier', 12.7, 24.2, 0.9], ['laurier', 24.4, 10.9, 1]])
  planter(2, [
    ['figuier', 15.8, -8.4, 0.9], ['olivier', -26.1, -6.4, 0.9], ['laurier', -11.3, -7.2, 0.9], ['olivier', 9, 9.2, 0.85],
    ['lavande', -2.3, 15.4, 1], ['lavande', -2.2, 16.1, 0.9], ['lavande', 11.6, -7.9, 1], ['buisson', -9.4, 17.8, 0.9], ['laurier', 2.9, 14.7, 0.9],
  ])
  planter(3, [
    ['cypres', -2.1, -25.2, 1], ['cypres', 24.9, 8.6, 0.95], ['cypres', 25.6, 7.1, 0.85], ['cypres', 23.5, -12, 0.95], ['olivier', 17.4, 21.1, 0.85],
    ['laurier', 7.2, 8.9, 0.95], ['laurier', -8.9, 6.6, 0.9], ['laurier', 25.6, -3.2, 1], ['lavande', -19.9, -1.9, 1], ['lavande', -20.6, -1.8, 1.1],
    ['lavande', 2.6, 10.8, 0.9], ['figuier', -19.9, 6.8, 0.7], ['lavande', 21.4, -4.4, 1],
  ])
  planter(4, [
    ['cypres', -8.6, -25.9, 1.05], ['cypres', 15.4, -2.9, 0.75], ['cypres', 21, -2.4, 0.75], ['laurier', 20.8, 3.7, 0.95],
    ['laurier', -3.2, -9.8, 0.9], ['laurier', 11.2, 6.4, 0.8], ['lavande', 13.4, 3.4, 1], ['lavande', 10.4, 3.7, 1], ['olivier', -26.2, 1.8, 0.8],
  ])
  yield
  m.ranger()
  return { dur: a, tendre: v, plantes, betes }
}

/** les troncs, réduits à ce qui arrête un passant : des bornes que l'on ne dessine pas */
export function souches(semis: Record<string, Float32Array>): Maillage {
  const m = new Maillage(1)
  for (const [e, r] of [['cypres', 0.3], ['olivier', 0.42], ['chene', 0.4], ['pin', 0.3], ['parasol', 0.34], ['figuier', 0.4], ['laurier', 0.5], ['grenadier', 0.3], ['fanal', 0.2], ['rocher', 1]] as const) {
    const s = semis[e] ?? []
    for (let i = 0; i < s.length; i += 12) {
      if (Math.max(Math.abs(s[i]), Math.abs(s[i + 2])) > 60) continue
      const l = r * s[i + 7]
      m.boite(s[i], s[i + 1] - 0.2, s[i + 2], l, 2.2, l, MAT.UNI, C.bois)
    }
  }
  return m
}
