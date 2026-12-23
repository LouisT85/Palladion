/*
 * ═════════════════════════ LA REDOUTE, VUE DE PRÈS ═════════════════════════
 *
 * Le massif, sa rampe et ses tours sont posés par ville.ts, et rien ici n'en
 * déborde : la foule contourne ce qu'elle voit. On y met ce que l'œil cherche à
 * trois pas : des pierres qui ont chacune leur volume, des meurtrières taillées
 * dans un bloc, des merlons que les ans ont touchés, la garde qui vit là-haut.
 */

import { C, hex, MAT, type Teinte } from '../maillage'
import { meler, nuancer, P, PI, type Atelier } from './commun'
import { de, Macon } from './macon'
import { tracer } from './murs'
import { assises, bloc, lits, marque, plan, taille, veine, volets, type Nappe } from './parement'
import { bossage, pot } from './sculpture'

/** le fruit : en bas le massif s'épaissit d'une demi-coudée */
const FRUIT = 0.28
const pente = (y: number) => Math.max(0, 1 - y / 0.95) ** 1.35 * FRUIT

/** des pierres de taille sur un carré plein ; `q` : son demi-côté selon le regard */
function parer(a: Atelier, demi: number, large: number, y0: number, y1: number, haut: number, t: Teinte, g: number, fruit: boolean, faces = [0, 1, 2, 3], creux = 2): void {
  const { m } = a
  const ys = lits(y0, y1, haut, g)
  for (const i of faces) {
    const [q, l] = i % 2 ? [large, demi] : [demi, large]
    const f: Nappe = (u, y, e) => {
      const p = fruit ? pente(y) : 0
      return [u * (1 + p / l), y, q + p + e]
    }
    a.dans(0, 0, 0, (i * PI) / 2, () => m.dePres(() =>
      assises(m, f, -l, l, ys, {
        mat: creux > 2 ? MAT.ROCHE : MAT.ENDUIT,
        t: (_, y, b) => nuancer(veine(t, b), 0.86 + Math.min(1, Math.max(0, y) / 1.2) * 0.14),
        s: creux > 2 ? 0.075 : 0.045,
        large: creux > 2 ? [0.3, 0.72] : [0.42, 1.05],
        g: g + i * 211,
        double: 0.14,
      })))
  }
}

/** une meurtrière : un seul bloc debout, ébrasé, et le noir au fond */
function archere(a: Atelier, x: number, y: number, z: number, h: number, t: Teinte, g: number): void {
  const { m } = a
  const w = 0.085
  taille(m, x, y - 0.16, z - 0.02, 0.56, h + 0.34, 0.2, MAT.ENDUIT, nuancer(t, 1.03), g, 0.03, [0])
  const z1 = z + 0.115
  m.boite(x, y, z1 - 0.012, w * 2, h, 0.02, MAT.UNI, C.noir)
  for (const s of [-1, 1]) {
    const p: [number, number, number][] = [[x + s * w, y - 0.04, z1], [x + s * (w + 0.055), y - 0.08, z1 + 0.012], [x + s * (w + 0.055), y + h + 0.05, z1 + 0.012], [x + s * w, y + h, z1]]
    m.quad(...((s > 0 ? p : [p[1], p[0], p[3], p[2]]) as [typeof p[0], typeof p[0], typeof p[0], typeof p[0]]), MAT.ENDUIT, nuancer(t, 0.62))
  }
}

export function habillerRedoute(a: Atelier, n: number, w: number, h: number, t: Teinte): void {
  const { m } = a
  const k = new Macon(a, n, tracer(n, 0, []), [], [])
  const pierre = n >= 4 ? meler(P.marbre, hex('#d8c49c'), 0.5) : n === 3 ? C.pierreClaire : hex('#b3a07c')
  const l = w / 2
  if (n === 1) {
    // au hameau, tout tient par la corde ; la garde pend au garde-corps ce qu'elle ne porte pas
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const [y, r] of [[h - 0.24, 0.112], [h + 1.72, 0.1], [0.34, 0.125]]) {
      const u = (y + 0.2) / (h + 2.2)
      pot(m, x * (1.6 - 0.2 * u), y, z * (1.4 - 0.2 * u), [[r - 0.01, 0], [r + 0.022, 0.03], [r + 0.008, 0.07], [r + 0.022, 0.11], [r - 0.01, 0.15]], 9, MAT.CHAUME, C.chaume, 1)
    }
    for (let i = 0; i < 3; i++) k.bouclier(-0.95 + i * 0.95, h + 0.3, 1.58, 0.27, 1, [P.rouge, P.ocre, P.bleu][i], i + 3)
    for (const s of [-1, 1]) k.perche([-1.66, h + 0.5, s * 1.36], [1.66, h + 0.52, s * 1.36], 0.035, C.boisSombre, 5)
    pot(m, 1.05, h, -1.05, [[0.09, 0], [0.15, 0.1], [0.22, 0.32], [0.21, 0.46], [0.12, 0.6], [0.11, 0.63], [0.16, 0.67]], 11, MAT.ENDUIT, hex('#b0683f'))
    k.javelots(-1.1, h, -0.95)
    k.pierres(0.9, 0, 0.2, 1.1)
    k.pierres(0.35, 0, 0.55, 0.9)
    return
  }
  // de loin, deux ressauts suffisent à dire le fruit
  m.deLoin(() => {
    m.boite(0, 0, 0, w + 0.4, 0.22, 4.4, MAT.MOELLON, nuancer(pierre, 0.7))
    m.boite(0, 0.22, 0, w + 0.2, 0.5, 4.2, n >= 3 ? MAT.PIERRE : MAT.MOELLON, nuancer(pierre, 0.85))
  })
  if (n === 2) {
    // le moellon garde sa face ; le pied et les angles sont de gros blocs roulés
    parer(a, 2, l, -0.05, 0.82, 0.42, pierre, 41, true, [0, 1, 2, 3], 3)
    for (const i of [0, 1, 2, 3])
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        const [q, d] = i % 2 ? [l, 2] : [2, l]
        const ys = lits(0.82, h - 0.18, 0.3, 51 + i)
        for (const s of [-1, 1]) for (let j = 0; j < ys.length - 1; j++) {
          // une longue, une courte, comme on lie un angle
          const c = (j + i + (s > 0 ? 1 : 0)) % 2 ? 0.62 : 0.34
          bloc(m, plan(q), s > 0 ? d - c : -d - 0.03, s > 0 ? d + 0.03 : -d + c, ys[j], ys[j + 1], 0.06, MAT.ROCHE, veine(pierre, 61 + i * 17 + j * 3 + s), 71 + i * 29 + j * 5 + s, 1.2)
        }
      })
    for (let i = 0; i < 4; i++) k.touffe(-l + 0.8 + i * 1.9, 0.02, 2.3, 0.22 + de(i, 5) * 0.12, 31 + i)
    m.ranger()
    return
  }
  // le bandeau peint et le cordon restent nus : les pierres s'arrêtent dessous
  parer(a, 2, l, -0.05, h - 0.58, 0.42, pierre, 43 + n, true)
  // les flancs n'ont pas de bandeau, leurs pierres montent jusqu'au cordon
  parer(a, 2, l, h - 0.58, h - 0.16, 0.42, pierre, 47 + n, false, [1, 3])
  for (let i = 0; i < 4; i++) archere(a, -l + (w * (i + 0.5)) / 4, h * 0.42, 2, 0.7, pierre, 91 + i)
  for (let i = 0; i < 3; i++) {
    const u = -l + (w * (i + 1)) / 4
    if (n >= 4) {
      bossage(m, u, h * 0.6, 2.05, 0.4, 1, C.bronze, 26)
      bossage(m, u, h * 0.6, 2.16, 0.13, 1, C.or, 16)
    } else k.bouclier(u, h * 0.52, 2.06, 0.3, 1, [P.rouge, C.bronze, P.bleu][i], i + 2)
    marque(m, plan(2.062), u + 0.62, 1.02 + de(i, 7) * 0.12, 0.15, i * 3 + n, nuancer(t, 0.5))
  }
  // les merlons, sur les deux rives : à chacun son accident
  const nc = Math.round(w / 1.05)
  for (const [i, s] of Array.from({ length: nc * 2 }, (_, j) => [j >> 1, j % 2 ? 1 : -1] as const)) {
    const x = -l + (w * (i + 0.5)) / nc
    const g = i * 13 + s * 5 + n
    const sort = de(g, 11)
    a.dans(x, 0, s * 1.86, s > 0 ? 0 : PI, () => {
      const c = nuancer(veine(pierre, g), 1.02)
      if (sort < 0.14) {
        // la tête a sauté au dernier siège
        taille(m, -0.08, h, 0, 0.5, 0.42, 0.34, MAT.ENDUIT, c, g, 0.03)
        taille(m, 0.24, h, 0.02, 0.18, 0.2, 0.3, MAT.ENDUIT, nuancer(c, 0.88), g + 1, 0.03)
        return
      }
      if (sort < 0.3)
        // refaite à la hâte, en brique crue
        for (let j = 0; j < 4; j++) for (let q = 0; q < 2; q++) m.boite((q - 0.5) * 0.33 + (j % 2 ? 0.04 : -0.04), h + 0.3 + j * 0.082, 0, 0.3, 0.072, 0.31 - (j % 2) * 0.02, MAT.ENDUIT, nuancer(hex('#a0764a'), 0.86 + de(g * 5 + j, q) * 0.3), true)
      taille(m, 0, h, 0, 0.66, sort < 0.3 ? 0.3 : 0.62, 0.34, MAT.ENDUIT, c, g, 0.03)
      taille(m, 0, h + 0.62, 0, 0.76, 0.1, 0.44, MAT.ENDUIT, nuancer(c, 1.06), g + 2, 0.025)
    })
  }
  for (const s of n >= 4 ? [-1, 1] : [-1]) a.dans(s * (l - 0.55), 0, -0.95, 0, () => tour(a, k, n, h, pierre, s))
  // la rampe : un nez de marche usé, des pierres sur sa joue
  const np = Math.ceil(h / 0.24)
  for (let i = 0; i < np; i++) {
    const y = h * (1 - (i + 1) / (np + 1))
    const x = l + 0.12 + (i + 0.5) * 0.24
    taille(m, x + 0.01, y - 0.09, 0.9, 0.27, 0.1, 1.2, MAT.ENDUIT, nuancer(veine(pierre, i + 300), 1.04), i + 310, 0.02, [0, 1, 4])
  }
  const ys = lits(0, h, 0.42, 77)
  for (let j = 0; j < ys.length - 1; j++) {
    // chaque lit s'arrête où la rampe le coupe
    const fin = ((h - ys[j + 1]) / h) * (np + 1) * 0.24 - 0.26
    let u = 0.14
    for (let q = 0; u < fin - 0.1; q++) {
      const b = Math.min(fin, u + 0.44 + de(j * 9 + q, 3) * 0.5)
      m.dePres(() => bloc(m, plan(1.5), l + u, l + (fin - b < 0.24 ? fin : b), ys[j], ys[j + 1], 0.045, MAT.ENDUIT, veine(pierre, j * 9 + q), j * 31 + q + 400))
      u = fin - b < 0.24 ? fin : b
    }
  }
  // la garde vit là-haut : une jarre d'eau, des traits en réserve, une corde lovée
  pot(m, -0.95, h, -1.32, [[0.1, 0], [0.17, 0.12], [0.25, 0.36], [0.24, 0.52], [0.14, 0.68], [0.13, 0.72], [0.18, 0.76]], 12, MAT.ENDUIT, hex('#b0683f'))
  k.javelots(1.15, h, -1.4)
  k.touffe(-l + 1.3, 0.02, 2.3, 0.26, 7)
  k.touffe(l - 0.9, 0.02, 2.3, 0.2, 9)
  // le lierre a pris le nord, où personne ne tire
  k.lierre(-l + 0.75, 0.1, h * 0.62, (y) => 2.05 + pente(y), 23 + n)
  m.ranger()
}

/** une tour d'angle : la pierre jusqu'à la chambre, puis l'enduit entre deux chaînes */
function tour(a: Atelier, k: Macon, n: number, h: number, t: Teinte, s: number): void {
  const { m } = a
  const [w, H] = [1.9, h + 2.3]
  const q = w / 2
  const haut = n >= 4 ? H - 1.32 : H - 0.12
  parer(a, q, q, 0, haut, 0.42, t, 143 + s * 3 + n, false)
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      archere(a, 0, H * 0.5, q, 0.75, t, 151 + i)
      if (n < 4) return
      m.boite(0, haut - 0.02, q, w + 0.12, 0.1, 0.16, MAT.ENDUIT, nuancer(t, 1.05))
      const ys = lits(haut + 0.08, H, 0.28, 161 + i)
      for (const c of [-1, 1]) for (let j = 0; j < ys.length - 1; j++) {
        const l = (j + i + (c > 0 ? 1 : 0)) % 2 ? 0.42 : 0.26
        bloc(m, plan(q), c > 0 ? q - l : -q - 0.02, c > 0 ? q + 0.02 : -q + l, ys[j], ys[j + 1], 0.04, MAT.ENDUIT, veine(t, 171 + i * 7 + j + c), 173 + i * 11 + j * 3 + c)
      }
      volets(m, 0, H - 1.15, q + 0.03, 0.56, 0.72, s > 0 ? P.bleu : P.rouge, 181 + i + s)
    })
  if (n >= 4) return
  // la plate-forme en ruine soignée : un chaperon à chaque merlon
  for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
    for (const u of [-1, 0]) taille(m, (u * w) / 2.25, H + 0.66, q, w * 0.24 + 0.08, 0.09, 0.34, MAT.ENDUIT, nuancer(veine(t, i * 3 + u + 190), 1.05), 191 + i * 3 + u, 0.022)
  })
  k.bouclier(0, H - 0.72, q + 0.05, 0.27, 1, P.rouge, 4)
}
