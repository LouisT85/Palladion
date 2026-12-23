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
import { assises, bloc, caillasse, champ, lits, marque, plan, taille, veine, volets, type Nappe } from './parement'
import { bucrane } from './ornements'
import { casque, claie, corne, cuir, deSuite, gabion, huit, lien, rameau, toitDePeaux, tronc } from './rondins'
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
      assises(m, creux > 2 ? caillasse(f, g + i * 4) : f, -l, l, ys, {
        mat: creux > 2 ? MAT.PIERRE : MAT.ENDUIT,
        t: (_, y, b) => nuancer(creux > 2 ? champ(t, b, y) : veine(t, b), 0.86 + Math.min(1, Math.max(0, y) / 1.2) * 0.14),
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

/**
 * La redoute du hameau : un fortin de rondins. En bas, une chambre aveugle percée
 * de meurtrières ; dessus, la terrasse du scorpion derrière ses mantelets ; par
 * devant, des gabions, un glacis et des pieux. Les cotes de la terrasse et la place
 * de chaque obstacle sont celles que la bataille et la marche connaissent.
 */
export function fortin(a: Atelier, engin: () => void): void {
  const { m } = a
  const h = 2.1
  const k = new Macon(a, 1, tracer(1, 0, []), [], [])
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const g = 7600 + x * 3 + z
    tronc(m, [x * 1.62, -0.25, z * 1.42], [x * 1.42, h + 2.02, z * 1.22], 0.175, g, { S: 10, J: 7, tors: 0.09, r2: 0.12, ecorce: 0.3 + de(g, 1) * 0.3 })
    for (const y of [h - 0.12, h + 1.72]) {
      const u = (y + 0.25) / (h + 2.27)
      lien(m, [x * (1.62 - 0.2 * u), y, z * (1.42 - 0.2 * u)], [0, 1, 0], 0.16 - 0.05 * u, 4, 0.03, 9)
    }
  }
  // la chambre basse : des rondins couchés, entrecroisés aux angles comme les doigts des deux mains
  const nb = 8
  for (const [i, [l, q, r]] of ([[1.62, 1.4, 0], [1.42, 1.6, PI / 2], [1.42, 1.6, -PI / 2]] as const).entries()) a.dans(0, 0, 0, r, () => {
    for (let j = 0; j < nb; j++) {
      const y = 0.12 + j * 0.24 + (i ? 0.12 : 0)
      const g = 7620 + i * 20 + j
      const p = q - 0.01 * j
      const [x0, x1] = [-l - 0.2 - de(g, 1) * 0.16, l + 0.2 + de(g, 2) * 0.16]
      // le jour des meurtrières est pris entre deux coupes
      const o = { S: 8, J: 3, tors: 0.03, r2: 0.118, ecorce: de(g, 3) < 0.45 ? 1 : de(g, 4) * 0.6, bouts: 3 }
      if (j === 5) {
        for (const [b0, b1] of [[x0, -0.62], [-0.38, 0.38], [0.62, x1]]) tronc(m, [b0, y, p], [b1, y, p], 0.124, g + (b0 > 0 ? 1 : 0), { ...o, J: 1, tors: 0 })
      } else tronc(m, [x0, y, p], [x1, y + (de(g, 5) - 0.5) * 0.03, p], 0.126, g, o)
    }
    m.boite(0, 0, q - 0.14, 2 * l - 0.1, h - 0.1, 0.06, MAT.ENDUIT, nuancer(C.noir, 1.1))
  })
  // le plancher et ses solives
  for (let i = 0; i < 14; i++) m.boite(-1.72 + i * 0.265, h - 0.09, (de(i, 7) - 0.5) * 0.08, 0.255, 0.09, 3.16 + de(i, 8) * 0.24, MAT.BOIS, nuancer(de(i, 9) < 0.3 ? P.boisGris : C.boisClair, 0.76 + de(i, 10) * 0.34), true)
  for (let i = 0; i < 5; i++) tronc(m, [-2.02 - de(i, 11) * 0.12, h - 0.19, -1.3 + i * 0.65], [2.02 + de(i, 12) * 0.12, h - 0.19, -1.3 + i * 0.65], 0.1, 7690 + i, { S: 8, J: 2, tors: 0.03, ecorce: 0.8, bouts: 3 })
  // le parapet : bas devant le scorpion, des mantelets de peau crue aux angles et aux flancs
  for (const [x, z, l, r, i] of [[0, 1.55, 1.75, 0, 0], [-1.72, 0, 1.6, -PI / 2, 1], [1.72, 0, 1.6, PI / 2, 2]] as const) a.dans(x, h, z, r, () => {
    for (let j = 0; j < 3; j++) tronc(m, [-l - 0.18 - de(j, i) * 0.12, 0.1 + j * 0.2 + (i ? 0.1 : 0), 0], [l + 0.18 + de(j, i + 3) * 0.12, 0.1 + j * 0.2 + (i ? 0.1 : 0), 0], 0.1, 7710 + i * 5 + j, { S: 8, J: 3, tors: 0.03, ecorce: de(j, i + 6) < 0.5 ? 1 : 0.3, bouts: 3 })
    for (const s of i ? [-0.72, 0.72] : [-1.12, 1.12]) a.dans(s, -0.12, 0.16, 0, () => {
      claie(m, 0, 0, 0.02, i ? 1.2 : 0.95, i ? 1.35 : 1.12, 7730 + i * 5 + Math.round(s * 3))
      cuir(m, 0, i ? 1.26 : 1.04, 0.09, i ? 0.98 : 0.8, i ? 1.2 : 1, 7740 + i * 7 + Math.round(s * 4), 0.05)
    })
  })
  // un toit de peaux de bœuf sur des chevrons ; le bouclier de celui qui commande pend au pignon
  tronc(m, [-2.25, h + 2.46, 0], [2.2, h + 2.5, 0], 0.085, 7760, { S: 8, J: 4, tors: 0.05, ecorce: 0.4, bouts: 3 })
  for (const z of [-1, 1]) tronc(m, [-2.05, h + 1.86, z * 1.24], [2.02, h + 1.88, z * 1.24], 0.08, 7764 + z, { S: 7, J: 4, tors: 0.05, ecorce: 0.5, bouts: 3 })
  for (let i = 0; i < 5; i++) for (const z of [-1, 1]) tronc(m, [-1.84 + i * 0.92, h + 1.6, z * 1.82], [-1.84 + i * 0.92 + 0.03 * z, h + 2.66 + de(i, 13 + z) * 0.12, -z * 0.12], 0.045, 7770 + i * 2 + z, { S: 5, J: 2, tors: 0.03, ecorce: 1, bouts: 3 })
  toitDePeaux(m, 3.9, 1.78, h + 1.74, h + 2.62, 7780)
  for (const s of [-1, 1]) a.dans(s * 1.55, h + 2.02, 0, (s * PI) / 2, () => {
    tronc(m, [-1.3, -0.12, 0], [1.3, -0.1, 0], 0.06, 7785 + s, { S: 6, J: 2, ecorce: 1 })
    if (s < 0) bucrane(m, 0, 0.12, 0.1, 0.6, hex('#d6cbb2'))
    else k.bouclier(0, 0.1, 0.1, 0.28, 1, P.rouge, 7)
  })
  a.dans(0, h, 0.2, 0, engin)
  // l'échelle, liée au plancher
  for (const s of [-1, 1]) tronc(m, [s * 0.29, -0.02, -2.5], [s * 0.25, h + 0.62, -1.46], 0.052, 7790 + s, { S: 7, J: 3, tors: 0.03, r2: 0.04, ecorce: 0.4, bouts: 2 })
  for (let i = 0; i < 7; i++) {
    const [y, z] = [0.3 + i * 0.3, -2.41 + i * 0.12]
    tronc(m, [-0.38 - de(i, 14) * 0.05, y, z], [0.37 + de(i, 15) * 0.05, y + (de(i, 16) - 0.5) * 0.03, z], 0.03, 7794 + i, { S: 5, J: 1, tors: 0, ecorce: 1, bouts: 3 })
  }
  // la ligne des gabions, un glacis de terre derrière, les pieux devant
  for (let i = 0; i < 5; i++) gabion(m, -2.6 + i * 1.3, -0.02, 2.7, 0.48, 0.92 + de(i, 17) * 0.12, 7810 + i)
  for (let i = 0; i < 9; i++) {
    const [x, g] = [-3.4 + i * 0.85, 7820 + i]
    tronc(m, [x, -0.12, 3.3], [x + (de(g, 1) - 0.5) * 0.24, 0.84 + de(g, 2) * 0.14, 3.98], 0.095, g, { S: 7, J: 2, tors: 0.05, r2: 0.078, ecorce: 0.35 + de(g, 3) * 0.3, pointe: 0.36 })
  }
  for (const [x0, x1] of [[-3.75, -0.1], [-0.35, 3.72]]) tronc(m, [x0, 0.42, 3.52], [x1, 0.46, 3.52], 0.07, 7830 + Math.round(x0 * 3), { S: 7, J: 5, tors: 0.09, ecorce: 1, bouts: 3 })
  a.drapeau(-1.4, h + 1.9, -1.2, 1.3, P.rouge)
  a.brasero(2.5, -0.9)
  k.pierres(0.9, 0, 0.2, 1.1)
  // de face, on doit lire à qui l'on a affaire : deux grands boucliers, un massacre, les lances
  huit(m, -0.98, 1.06, 1.66, 0.74, 7840)
  huit(m, 0.98, 1.06, 1.66, 0.74, 7843)
  bucrane(m, 0, 1.36, 1.6, 0.78, hex('#dccfb2'))
  for (const s of [-1, 1]) rameau(m, s * 0.1, 1.0, 1.58, s * 0.4, 0.26, 7846 + s)
  // les liens, les brins et les abouts ne se dessinent que de près
  m.ranger()
  // ce qu'on ne voit que de près, et qui ne gêne le pas de personne
  a.fin((b) => deSuite(b.m, () => {
    const q = new Macon(b, 1, tracer(1, 0, []), [], [])
    for (let i = 0; i < 9; i++) lien(b.m, [-3.4 + i * 0.85 + 0.02, 0.44, 3.55], [0.1, 0.7, 0.7], 0.1, 2, 0.022, 7)
    pot(b.m, 1.12, h, -1.05, [[0.09, 0], [0.15, 0.1], [0.22, 0.32], [0.21, 0.46], [0.12, 0.6], [0.11, 0.63], [0.16, 0.67]], 11, MAT.ENDUIT, hex('#b0683f'))
    q.javelots(-1.15, h, -0.95)
    q.pierres(-1.1, h, 1.05, 0.8)
    q.pierres(1.1, h, 1.05, 0.8)
    corne(b.m, -0.7, h - 0.34, -1.72, 0.9)
    casque(b.m, 1.42, h + 0.72, 1.62, 1.1, 7850)
    for (let i = 0; i < 12; i++) q.touffe(-3.2 + i * 0.58, 0.01, 2.15 + (i % 3) * 0.6, 0.18 + de(i, 18) * 0.14, 7860 + i, hex('#7f8248'))
    for (let i = 0; i < 10; i++) b.m.sphere(-3 + de(i, 19) * 6, 0.02, 2.05 + de(i, 20) * 1.1, 0.07 + de(i, 21) * 0.08, MAT.ROCHE, nuancer(C.pierre, 0.8 + de(i, 22) * 0.4), 6, 0.07)
  }))
}

/** la redoute du bourg : sur le massif, des hourds, des mantelets, les prises de guerre */
function hourder(a: Atelier, k: Macon, w: number, h: number): void {
  const { m } = a
  const l = w / 2
  for (const i of [0, 1, 2, 3]) a.dans(0, 0, 0, (i * PI) / 2, () => {
    const [q, d] = i % 2 ? [l, 2] : [2, l]
    // la longrine et ses abouts : sans elle, le premier bélier ouvrirait le massif
    m.boite(0, 1.24, q + 0.02, 2 * d + 0.14, 0.16, 0.16, MAT.BOIS, nuancer(C.bois, 0.86 + de(i, 23) * 0.2), true)
    const nb = i % 2 ? 2 : 5
    for (let j = 0; j < nb; j++) {
      const x = -d + (2 * d * (j + 0.5)) / nb
      if (i === 1 && x < 0) continue
      tronc(m, [x, 1.32, q - 0.1], [x, 1.32, q + 0.26 + de(j, i + 24) * 0.12], 0.1, 7900 + i * 9 + j, { S: 8, J: 1, tors: 0, ecorce: 1, bouts: 2 })
    }
  })
  // le cordon de pierre porte des solives ; les pieux du parapet y sont liés
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) tronc(m, [-l + 0.3 + i * 0.62, h - 0.02, s * 1.5], [-l + 0.3 + i * 0.62, h - 0.02, s * (2.2 + de(i, s + 25) * 0.14)], 0.075, 7930 + i + s * 20, { S: 7, J: 1, tors: 0, ecorce: 1, bouts: 2 })
    tronc(m, [-l - 0.2, h + 0.44, s * 2.04], [l + 0.18, h + 0.46, s * 2.04], 0.065, 7960 + s, { S: 7, J: 6, tors: 0.06, ecorce: 0.4, bouts: 3 })
  }
  for (let i = 0; i < 4; i++) {
    const x = -l + 0.95 + i * 1.85
    if (i % 2) {
      claie(m, x, h - 0.1, 2.1, 1.1, 0.98, 7970 + i)
      cuir(m, x, h + 0.84, 2.2, 0.84, 0.86, 7974 + i, 0.05)
    } else huit(m, x, h + 0.36, 2.16, 0.62, 7978 + i)
  }
  bucrane(m, 0.02, 1.72, 2.12, 0.74, hex('#dccfb2'))
  for (const s of [-1, 1]) {
    rameau(m, s * 0.1, 1.5, 2.14, s * 0.52, 0.14, 7982 + s)
    k.bouclier(s * 1.95, 1.68, 2.1, 0.36, 1, s > 0 ? P.rouge : P.bleu, 7985 + s)
  }
}

export function habillerRedoute(a: Atelier, n: number, w: number, h: number, t: Teinte): void {
  const { m } = a
  const k = new Macon(a, n, tracer(n, 0, []), [], [])
  const pierre = n >= 4 ? meler(P.marbre, hex('#d8c49c'), 0.5) : n === 3 ? C.pierreClaire : hex('#b3a07c')
  const l = w / 2
  // de loin, deux ressauts suffisent à dire le fruit
  m.deLoin(() => {
    m.boite(0, 0, 0, w + 0.4, 0.22, 4.4, MAT.MOELLON, nuancer(pierre, 0.7))
    m.boite(0, 0.22, 0, w + 0.2, 0.5, 4.2, n >= 3 ? MAT.PIERRE : MAT.MOELLON, nuancer(pierre, 0.85))
  })
  if (n === 2) {
    // le moellon garde sa face ; le pied et les angles sont de gros blocs roulés
    parer(a, 2, l, -0.05, 0.82, 0.42, pierre, 41, true, [0, 1, 2, 3], 3)
    // au-dessus, des lits de pierre sèche de part et d'autre d'une longrine de chêne
    parer(a, 2, l, 0.82, 1.24, 0.28, pierre, 45, false, [0, 1, 2, 3], 3)
    parer(a, 2, l, 1.4, h - 0.17, 0.27, pierre, 49, false, [0, 1, 2, 3], 3)
    for (const i of [0, 1, 2, 3])
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        const [q, d] = i % 2 ? [l, 2] : [2, l]
        const ys = lits(0.82, h - 0.18, 0.3, 51 + i)
        for (const s of [-1, 1]) for (let j = 0; j < ys.length - 1; j++) {
          // une longue, une courte, comme on lie un angle
          const c = (j + i + (s > 0 ? 1 : 0)) % 2 ? 0.62 : 0.34
          m.dePres(() => bloc(m, plan(q), s > 0 ? d - c : -d - 0.03, s > 0 ? d + 0.03 : -d + c, ys[j], ys[j + 1], 0.06, MAT.PIERRE, veine(pierre, 61 + i * 17 + j * 3 + s), 71 + i * 29 + j * 5 + s, 1.2))
        }
      })
    for (let i = 0; i < 4; i++) k.touffe(-l + 0.8 + i * 1.9, 0.02, 2.3, 0.22 + de(i, 5) * 0.12, 31 + i)
    parerRampe(a, l, h, pierre, true)
    hourder(a, k, w, h)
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
  parerRampe(a, l, h, pierre)
  // la garde vit là-haut : une jarre d'eau, des traits en réserve, une corde lovée
  pot(m, -0.95, h, -1.32, [[0.1, 0], [0.17, 0.12], [0.25, 0.36], [0.24, 0.52], [0.14, 0.68], [0.13, 0.72], [0.18, 0.76]], 12, MAT.ENDUIT, hex('#b0683f'))
  k.javelots(1.15, h, -1.4)
  k.touffe(-l + 1.3, 0.02, 2.3, 0.26, 7)
  k.touffe(l - 0.9, 0.02, 2.3, 0.2, 9)
  // le lierre a pris le nord, où personne ne tire
  k.lierre(-l + 0.75, 0.1, h * 0.62, (y) => 2.05 + pente(y), 23 + n)
  m.ranger()
}

/** la rampe du massif ; au bourg, elle est de pierre sèche comme le reste */
function parerRampe(a: Atelier, l: number, h: number, pierre: Teinte, sec = false): void {
  const { m } = a
  const [mat, ton, f] = sec ? ([MAT.PIERRE, champ, caillasse(plan(1.5), 3, 0.7)] as const) : ([MAT.ENDUIT, veine, plan(1.5)] as const)
  // la rampe : un nez de marche usé, des pierres sur sa joue
  const np = Math.ceil(h / 0.24)
  for (let i = 0; i < np; i++) {
    const y = h * (1 - (i + 1) / (np + 1))
    const x = l + 0.12 + (i + 0.5) * 0.24
    taille(m, x + 0.01, y - 0.09, 0.9, 0.27, 0.1, 1.2, mat, nuancer(ton(pierre, i + 300), 1.04), i + 310, 0.02, [0, 1, 4])
  }
  const ys = lits(0, h, 0.42, 77)
  for (let j = 0; j < ys.length - 1; j++) {
    // chaque lit s'arrête où la rampe le coupe
    const fin = ((h - ys[j + 1]) / h) * (np + 1) * 0.24 - 0.26
    let u = 0.14
    for (let q = 0; u < fin - 0.1; q++) {
      const b = Math.min(fin, u + 0.44 + de(j * 9 + q, 3) * 0.5)
      m.dePres(() => bloc(m, f, l + u, l + (fin - b < 0.24 ? fin : b), ys[j], ys[j + 1], 0.045, mat, ton(pierre, j * 9 + q), j * 31 + q + 400))
      u = fin - b < 0.24 ? fin : b
    }
  }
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
