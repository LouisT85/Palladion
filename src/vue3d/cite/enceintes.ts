/*
 * ═════════════════════════ LES QUATRE ENCEINTES ═════════════════════════
 *
 * 1, la palissade d'un hameau : troncs inégaux sur une levée de terre, guérites
 *    de bric et de broc. 2, le mur d'un bourg : moellon, pans de bois, hourds.
 * 3, la courtine d'une cité : glacis, contreforts, galeries de tuile, douve
 *    parementée. 4, Troie : grand appareil incliné et ses redans, superstructure
 *    d'enduit ocre et de frises, porte aux chevaux de bronze.
 *
 * Le plan vient de murs.ts, que la marche et la bataille lisent aussi : ici, on
 * ne fait que l'habiller.
 */

import { TOUR_ANGLES } from '../../game/data'
import { C, hex, MAT, Maillage, USURE, type Teinte } from '../maillage'
import { DOUVE, R_MUR, Y_DOUVE } from '../terrain'
import { norm, type V3 } from '../maths'
import { Atelier, cos, fronton, meler, nuancer, P, PI, sin, type Decor } from './commun'
import { de, Macon, SERRE, type Point, type Usure } from './macon'
import { bastionsDe, COULOIR, DEDANS, DEMI_PORTE, ecart, EPAIS, LEVRE, PAN, PASU, POTERNE, presDe, RONDE, tracer, type Guet, type Payes } from './murs'
import { assises, bloc, boulin, caillasse, champ, ecaille, lits, marque, plan as face2, taille, veine, volets, type Nappe } from './parement'
import { pont } from './pont'
import { tube } from './armement'
import { bucrane } from './ornements'
import { aubier, casque, claie, cordage, corne, croix, cuir, cuirTendu, fascine, huit, lien, rameau, tronc, volute } from './rondins'
import { bas, bossage, brin, chevalDeBronze, feuilleFiguier, inscrire, palmette, rosace, STELE } from './sculpture'
import { libre, ombrelle, revers, sousRonde, travee, vague } from './travees'

const R = R_MUR
const N = 180
const OCRE = hex('#cda468')
const TORCHIS = hex('#c3ab7e')
const TERRE = hex('#8d7550')
const BLEU = hex('#3d6688')

export interface Commande {
  payes?: Payes
  /** les vantaux sont des pièces mobiles : on laisse la baie vide */
  vifs?: boolean
  /** ne bâtir que ce douzième de l'enceinte */
  tranche?: number
}

/** `barree` : pendant un assaut, on ferme les vantaux. `usure` : ce que le mur a déjà encaissé. */
export function batirRemparts(...o: Parameters<typeof maconner>): Decor {
  const g = maconner(...o)
  for (;;) {
    const q = g.next()
    if (q.done) return q.value
  }
}
/** la même enceinte, par petits morceaux : l'image qui passe ne peut pas l'attendre */
export function* maconner(n: number, tours: number, breches: number[], barree = false, usure: Usure = [], { payes, vifs = false, tranche = -1 }: Commande = {}): Generator<void, Atelier> {
  const a = new Atelier(new Maillage(90 + n + Math.max(0, tranche) * 7))
  a.m.usure = USURE[n] ?? 1
  if (n <= 0) return a
  const k = new Macon(a, n, tracer(n, tours, breches, payes), breches, usure, tranche)
  // le pont survit à la porte : il se bâtit avant tout ce qu'une brèche peut emporter
  if (k.ici(0)) pont(a, n)
  yield
  if (n >= 3) yield* douve(k)
  if (n === 1) yield* palissade(k)
  else yield* courtine(k)
  if (k.plan.poterne !== null && k.ici(POTERNE)) poterne(k)
  if (k.plan.saillant && k.ici(k.plan.saillant.a)) saillant(k)
  yield
  garnir(k)
  yield
  for (const g of k.plan.guets) {
    if (!k.ici(g.a)) continue
    a.dans(cos(g.a) * (R + g.vc), 0, sin(g.a) * (R + g.vc), PI / 2 - g.a, () => (n === 1 ? guerite(k, g) : dresser(k, g)))
    yield
  }
  // un pan tombé à la porte l'emporte avec lui
  if (k.ici(0)) {
    if (breches.some((b) => ecart(b, 0) < PAN)) vantauxArraches(k)
    else if (n === 1) k.auMur(0, 0, () => porteDeRondins(k, vifs, barree))
    else for (const f of porte(k, vifs, barree)) {
      k.auMur(0, 0, f)
      yield
    }
  }
  yield
  // en dernier : l'éboulis tire au sort, le reste de la tranche ne doit pas en changer
  yield* ebouler(k, tours)
  // la cour adossée au mur ; ses objets tirent au sort eux aussi, mais rien ne les suit
  for (let i = 0; i < N; i += 4) {
    if (!k.ici((i + 2) * PASU) || !libre(k, i)) continue
    yield
    if (n >= 2) travee(k, i)
    else sousRonde(k, i)
  }
  yield
  a.m.ranger()
  return a
}

const dansTour = (k: Macon, x: number, marge = 0) => k.plan.guets.some((g) => ecart(g.a, x) * R < g.w / 2 + marge)
const surVolee = (k: Macon, x: number) => k.n >= 2 && k.plan.volees.some((v) => ecart(x, (v.a0 + v.a2) / 2) < (v.a2 - v.a0) / 2)
/** ce pan est-il creusé d'une galerie ? on rend le rang du pan dans la sienne */
const enGalerie = (k: Macon, x: number): number => {
  const a = (x + 2 * PI) % (2 * PI)
  const g = k.plan.galeries.find(([a0, a1]) => a > a0 && a < a1)
  return g ? Math.floor((a - g[0]) / PASU) : -1
}
const enSaillant = (k: Macon, x: number) => !!k.plan.saillant && ecart(x, k.plan.saillant.a) < k.plan.saillant.d
const enPoterne = (k: Macon, x: number) => k.plan.poterne !== null && ecart(x, POTERNE) < PASU
const abrite = (k: Macon, x: number) => k.plan.couverts.some((c) => ecart(c.a, x) < c.d)

// ── 1. la palissade ─────────────────────────────────────────────────────────

function* palissade(k: Macon): Generator<void> {
  const { m, a, plan, breches } = k
  const h = plan.h
  const nb = 470
  for (let i = 0; i < nb; i++) {
    const x = (i / nb) * 2 * PI
    const g = presDe(breches, x)
    if (ecart(x, 0) < 1.62 / R || g < 0 || !k.ici(x)) continue
    if (i % 8 === 0) yield
    // au bord d'une brèche, les pieux sont rompus ; ailleurs, le bélier en a fendu quelques-uns
    const casse = (g < LEVRE && de(i) < 0.7) || de(i, 1) < k.mal(x) * 0.3
    // un maître pieu tous les huit ou dix : plus gros, plus haut, c'est lui qui tient les autres
    const maitre = de(i, 2) < 0.13
    const haut = casse ? 0.7 + Math.min(1, g / LEVRE) * 1.2 + de(i, 3) * 0.6 : h + 0.18 + de(i, 3) ** 1.4 * 0.62 + (maitre ? 0.42 : 0)
    const d = (de(i, 4) - 0.5) * 0.16
    const r = (maitre ? 0.235 : 0.172) + de(i, 5) * 0.072
    const peau = de(i, 6)
    const penche = (de(i, 8) - 0.5) * 0.2
    const [c, s] = [cos(x), sin(x)]
    tronc(m, [c * (R + d), -0.2, s * (R + d)], [c * (R + d) - s * penche, haut, s * (R + d) + c * penche], r, i, {
      J: de(i, 21) < 0.3 ? 3 : 2, tors: de(i, 21) < 0.3 ? 0.13 : 0.055, r2: r * (0.8 + de(i, 12) * 0.14), ecorce: peau < 0.3 ? 1 : peau < 0.66 ? 0.3 + de(i, 13) * 0.45 : 0, pointe: casse ? 0 : 0.22 + de(i, 9) ** 1.6 * 0.42, casse, k: k.patine(x, 1),
    })
    // un baliveau comble le jour entre deux troncs, quand on a pris la peine d'en couper un
    if (!casse && de(i, 14) < 0.26) {
      const q = x + PI / nb
      const o = de(i, 15) < 0.5 ? 0.19 : -0.17
      const l = h - 0.35 + de(i, 16) * 0.9
      tronc(m, k.point(q, R + o, -0.1), k.point(q + 0.0015, R + o * 0.8, l), 0.062 + de(i, 17) * 0.03, i + 900, { S: 5, J: 2, tors: 0.06, ecorce: de(i, 18) < 0.6 ? 1 : 0, pointe: 0.16, k: k.patine(x, 1) })
    }
    // chicots de branches, qu'on n'a pas pris la peine de raser
    if (!casse && de(i, 10) < 0.2) m.dePres(() => k.auMur(x, 0, () => tronc(m, [0, 0.8 + de(i, 11) * 1.2, d + r * 0.7], [0.12, 1.02 + de(i, 11) * 1.2, d + r + 0.14], 0.036, i + 1400, { S: 5, J: 1, ecorce: 1, r2: 0.022, bouts: 2 })))
    // la corde passe deux fois : devant la moise, derrière le pieu
    if (!casse) m.dePres(() => k.auMur(x, 0, () => {
      const v = Math.floor(x / PASU)
      if (de(i, 19) < 0.62) croix(m, 0, COURS[1] + cotePerche(v, 1), 0.27, 0.11, 0.115, de(i, 19) < 0.2 ? 2 : 1)
      if (de(i, 20) < 0.5) croix(m, 0, COURS[0] + cotePerche(v, 0), 0.27, 0.11, 0.115, 1)
    }))
  }
  // une rampe de corde court d'un poteau à l'autre, sauf où l'on monte et où l'on passe
  const rampe = (x: number) => ecart(x, 0) > 3.4 / R && presDe(breches, x) > LEVRE + 0.02 && !dansTour(k, x, 0.4) && plan.volees.every((v) => ecart(v.a, x) * R > 1)
  for (let i = 0; i < N; i++) {
    const x = i * PASU
    const xm = x + PASU / 2
    if (presDe(breches, xm) < LEVRE || !k.ici(xm)) continue
    yield
    const passage = ecart(xm, 0) < 1.6 / R
    /** une perche de trois pans, qui chevauche la suivante d'une main ; près d'un vide, elle ne va que d'un pan */
    const cours = (o: number, y: number, r: number, g: number, sur = false) => {
      const mi = (i - (i % 3) + 1.5) * PASU
      if (presDe(breches, mi) < LEVRE + 1.5 * PASU || (!sur && ecart(mi, 0) < 1.62 / R + 1.5 * PASU)) k.perche(k.point(x - 0.003, R + o, y), k.point(x + PASU + 0.003, R + o, y), r, aubier(i + g), 6)
      else if (i % 3 === 0) tronc(m, k.point(x - 0.005, R + o, y + (de(i, g) - 0.5) * 0.08), k.point(x + 3 * PASU + 0.005, R + o, y + (de(i, g + 1) - 0.5) * 0.08), r, i * 7 + g, { S: 5, J: 3, tors: 0.07, ecorce: de(i, g + 2) < 0.45 ? 1 : de(i, g + 3) * 0.7, bouts: 3, k: k.patine(x, y) })
    }
    if (!passage) {
      // la levée de terre, tassée contre les troncs, et l'herbe qui l'a prise ; elle meurt en pente à la porte
      const pres = (q: number) => Math.min(1, Math.max(0, (ecart(q, 0) * R - 1.7) / 1.6))
      const b = (q: number) => (0.5 + sin(q * 31) * 0.1 + sin(q * 77) * 0.07) * pres(q)
      const coupe = (q: number): Point[] => [[1.3 + sin(q * 43) * 0.12, -0.08, MAT.ENDUIT, nuancer(TERRE, 0.72)], [0.96 + sin(q * 57) * 0.08, b(q) * 0.36, MAT.ENDUIT, nuancer(TERRE, 0.8)], [0.52, b(q) * 0.86, MAT.ENDUIT, nuancer(TERRE, 0.9)], [0.05, b(q) + 0.04]]
      k.pan(x, x + PASU, coupe(x), coupe(x + PASU))
      m.quad(k.point(x, R - 1.15, -0.05), k.point(x + PASU, R - 1.15, -0.05), k.point(x + PASU, R - 0.1, 0.5), k.point(x, R - 0.1, 0.5), MAT.ENDUIT, nuancer(TERRE, 0.85))
      const large = ecart(xm, 0) * R > 3.2
      k.auMur(xm, 0, () => {
        // deux lits de fascines arment la levée : sans elles, la première pluie l'emporte
        if (large) {
          const j = (q: number) => (de(i, q) - 0.5) * 0.08
          fascine(m, [-0.6, 0.11 + j(31), 1.13 + j(32)], [0.58, 0.12 + j(33), 1.11 + j(34)], 0.125 + de(i, 35) * 0.03, i * 11)
          if (de(i, 36) < 0.86) fascine(m, [-0.95, 0.35 + j(37), 0.8 + j(38)], [0.24, 0.36 + j(39), 0.8 + j(30)], 0.115 + de(i, 29) * 0.025, i * 11 + 5)
          for (const [u, y, z] of [[-0.4 + j(28) * 3, 0.36, 1.3], [0.32 + j(27) * 3, 0.32, 1.29], [-0.1 + j(26) * 4, 0.62, 0.98]]) tronc(m, [u, -0.12, z - 0.05], [u + j(25), y + j(24), z + 0.02], 0.036, i * 3 + Math.round(u * 40), { S: 5, J: 1, ecorce: 1, bouts: 2 })
        }
        for (let j = 0; j < 3; j++) if (de(i, j) < 0.8) k.touffe((de(i, j + 3) - 0.5) * 1.1, [0.03, 0.42, 0.52][j], [1.36, 0.62, 0.4][j], 0.18 + de(i, j + 6) * 0.2, i * 3 + j, j ? hex('#7f8248') : hex('#7d7a45'))
        // des pierres de champ tiennent le pied de la levée, sans ordre
        m.dePres(() => {
          for (let j = 0; j < 4; j++) {
            const g = i * 4 + j
            if (de(g, 41) < 0.7) continue
            const r = 0.1 + de(g, 42) * 0.1
            m.sphere(-0.42 + j * 0.27 + de(g, 43) * 0.1, 0.02, 1.38 + de(g, 44) * 0.2, r, MAT.ROCHE, nuancer(C.pierre, 0.8 + de(g, 45) * 0.4), 5, r * (0.6 + de(g, 46) * 0.3))
          }
          k.touffe((de(i, 47) - 0.5) * 1, 0.2, 1, 0.16 + de(i, 48) * 0.12, i + 700, hex('#8d8a4c'))
        })
      })
      // les moises : deux cours dehors, deux dedans
      cours(0.32, COURS[1] + cotePerche(i, 1), 0.064, 60)
      cours(0.32, COURS[0] + cotePerche(i, 0), 0.068, 64)
      cours(-0.28, 1.05, 0.062, 68)
      cours(-0.28, h + 0.1, 0.066, 72)
      // des pieux en hérisson, croisés deux à deux, loin des points d'assaut
      if (i % 3 !== 1 && Math.min(ecart(xm, 0), ecart(xm, 1.55), ecart(xm, -1.55)) > 0.3)
        k.auMur(xm, 0, () => {
          const v = (de(i, 21) - 0.5) * 0.7
          tronc(m, [(de(i, 18) - 0.5) * 0.4, 0.05, 0.6], [(de(i, 18) - 0.5) * 0.4 + v, 1.02 + de(i, 19) * 0.32, 1.6 + de(i, 20) * 0.2], 0.082, i + 2100, { S: 6, J: 2, tors: 0.05, r2: 0.062, ecorce: 0.3 + de(i, 22) * 0.3, pointe: 0.34 })
        })
      // ce que les guerriers accrochent dehors, pour qui voudrait s'en prendre au village
      if (i % 5 === 2 && ecart(xm, 0) > 0.17 && !dansTour(k, xm, 0.7)) k.auMur(xm, 0, () => pendreDehors(k, ((i - 2) / 5) % 6, i))
    }
    // le chemin de ronde : des rondins en travers, serrés, d'inégale longueur
    for (let j = 0; j < 5; j++) {
      const q = x + (PASU * (j + 0.5)) / 5
      const r = 0.106 + de(i, 80 + j) * 0.012
      const g = i * 5 + j
      tronc(m, k.point(q + (de(g, 85) - 0.5) * 0.0016, R - DEDANS[1] - de(g, 86) ** 2 * 0.24, h - r), k.point(q, R - 0.26, h - r), r, g + 3000, { S: 8, J: 1, tors: 0, r2: r, ecorce: de(g, 87) < 0.42 ? 1 : 0, bouts: 1 })
    }
    cours(-1.6, h - 0.29, 0.085, 76, true)
    if (i % 3 === 0 && ecart(x, 0) > 2 / R) {
      // le poteau, sa fourche, ses jambes de force : un arbre coupé à hauteur de branche
      const p = rampe(x)
      tronc(m, k.point(x, R - 1.62, -0.15), k.point(x, R - 1.7, p ? h + 0.92 : h - 0.2), 0.105, i + 4000, { S: 7, J: 4, tors: 0.05, r2: p ? 0.058 : 0.09, ecorce: 0.3 + de(i, 90) * 0.5, bouts: 2 })
      tronc(m, k.point(x, R - 1.58, h - 0.95), k.point(x, R - 0.75, h - 0.24), 0.055, i + 4100, { S: 5, J: 2, ecorce: 1 })
      for (const s of [-1, 1]) if (presDe(breches, x + s * 0.02) > LEVRE) tronc(m, k.point(x, R - 1.62, h - 0.92 + s * 0.06), k.point(x + (s * 0.72) / R, R - 1.6, h - 0.33), 0.05, i + 4200 + s, { S: 5, J: 2, ecorce: de(i, 91 + s) })
      tronc(m, k.point(x, R - 1.95, h - 0.42), k.point(x, R - 0.2, h - 0.42), 0.062, i + 4300, { S: 6, J: 1, ecorce: 1, bouts: 1 })
      m.dePres(() => {
        lien(m, k.point(x, R - 1.64, h - 0.36), [0, 1, 0], 0.115, 4, 0.024, 8)
        lien(m, k.point(x, R - 1.66, h - 0.92), [0, 1, 0], 0.125, 2, 0.02, 7)
      })
      if (p && rampe(x + 3 * PASU) && rampe(x + 1.5 * PASU)) for (const [y, f] of [[h + 0.8, 0.13], [h + 0.44, 0.09]]) cordage(m, k.point(x, R - 1.7, y), k.point(x + 3 * PASU, R - 1.7, y), f, 0.02)
      // aux poteaux que nulle remise n'occupe, un bouclier, un crâne, une corne
      if (!libre(k, i - (i % 4))) k.auMur(x, 0, () => a.dans(0, 0, -1.74, PI, () => pendreDedans(k, (i / 3) % 4, i)))
    }
  }
  for (const v of plan.volees) if (k.ici(v.a)) k.auMur(v.a, 0, () => echelleDePerches(k, 0, -1.92, 0, h + 0.8, 0.5))
}

/** les deux cours de moises du dehors, et leur dérive d'une perche à l'autre */
const COURS = [0.98, 1.74] as const
const cotePerche = (i: number, j: number) => (de(Math.floor(((i % N) + N) % N / 3), 95 + j) - 0.5) * 0.12

/** une échelle de branches : les montants sont tors, les barreaux dépassent et sont liés */
function echelleDePerches(k: Macon, x: number, z: number, y0: number, y1: number, incline: number): void {
  const { m } = k
  const nb = Math.round((y1 - y0) / 0.29)
  const g = Math.round(x * 17 + z * 31 + y1 * 13)
  for (const s of [-1, 1]) tronc(m, [x + s * 0.26, y0 - 0.05, z - incline], [x + s * 0.23, y1, z], 0.052, g + s, { S: 6, J: 3, tors: 0.03, ecorce: 0.4, r2: 0.04, bouts: 2 })
  for (let i = 1; i < nb; i++) {
    const q = i / nb
    const [y, v] = [y0 + (y1 - y0) * q, z - incline * (1 - q) - 0.03]
    tronc(m, [x - 0.33 - de(g, i) * 0.05, y + (de(g, i + 20) - 0.5) * 0.03, v], [x + 0.32 + de(g, i + 40) * 0.06, y, v], 0.028, g + i * 3, { S: 5, J: 1, tors: 0, ecorce: 1, bouts: 3 })
    m.dePres(() => { for (const s of [-1, 1]) croix(m, x + s * 0.245, y, v - 0.045, 0.055, -0.035, 1) })
  }
}

/** contre la palissade, face à la plaine : des boucliers, des peaux, les crânes des sacrifices, les armes des vaincus */
function pendreDehors(k: Macon, quoi: number, g: number): void {
  const { m } = k
  if (quoi === 0) {
    huit(m, -0.34, 1.42, 0.42, 0.62, g)
    huit(m, 0.44, 1.34, 0.43, 0.56, g + 3)
    for (const s of [-1, 1]) lance(k, [s * 0.95, 0.5, 0.5], [s * 0.72, 2.75, 0.36], g + s)
  } else if (quoi === 1) cuirTendu(m, 0.05, 2.12, 0.46, 1.06, 1.3, g)
  else if (quoi === 2) {
    bucrane(m, 0, 1.78, 0.42, 0.72, hex('#d6cbb2'))
    for (const s of [-1, 1]) rameau(m, s * 0.16, 1.5, 0.42, s * 0.62, 0.3, g + s)
    cordage(m, [-0.8, 1.9, 0.4], [0.8, 1.88, 0.4], 0.34, 0.016)
  } else if (quoi === 3) claie(m, 0, 0.85, 0.45, 1.6, 1.15, g)
  else if (quoi === 4) {
    k.bouclier(-0.42, 1.4, 0.42, 0.4, 1, P.rouge, g)
    k.bouclier(0.48, 1.52, 0.42, 0.36, 1, P.ocre, g + 1)
  } else trophee(k, 0, 1.45, 0.44, g)
}

/** les armes prises à l'ennemi : deux lances croisées, son bouclier, son casque dessus */
function trophee(k: Macon, x: number, y: number, z: number, g: number): void {
  const { m } = k
  for (const s of [-1, 1]) lance(k, [x - s * 0.62, y - 0.95, z + s * 0.02], [x + s * 0.52, y + 1.12, z - 0.02], g + s)
  huit(m, x, y - 0.12, z + 0.06, 0.58, g)
  casque(m, x, y + 0.56, z + 0.12, 1.25, g)
}

function lance(k: Macon, a: V3, b: V3, g: number): void {
  const { m } = k
  tronc(m, a, b, 0.021, g + 5000, { S: 4, J: 1, tors: 0.02, t: C.boisClair })
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l = 0.3 / Math.hypot(...d)
  m.poutre(b, [b[0] + d[0] * l, b[1] + d[1] * l, b[2] + d[2] * l], 0.042, MAT.BRONZE, C.bronze, 4, 0.004)
  m.dePres(() => lien(m, b, d, 0.024, 2, 0.012, 5))
}

/** aux poteaux de la ronde, vers les maisons (ici +z) */
function pendreDedans(k: Macon, quoi: number, g: number): void {
  const { m } = k
  if (quoi === 0) k.bouclier(0, 1.42, 0.1, 0.34, 1, [P.rouge, P.ocre, P.bleu][g % 3], g)
  else if (quoi === 1) huit(m, 0, 1.24, 0.12, 0.5, g)
  else if (quoi === 2) {
    bucrane(m, 0, 1.5, 0.1, 0.5, hex('#d6cbb2'))
    for (const s of [-1, 1]) rameau(m, s * 0.06, 1.28, 0.1, s * 0.34, -0.16, g + s)
  } else {
    corne(m, 0, 1.36, 0.16, 0.9)
    casque(m, 0, 1.68, 0.1, 1.1, g)
  }
}

function guerite(k: Macon, g: Guet): void {
  const { m, a } = k
  const w = g.w
  const h = k.plan.h
  const q = w / 2 - 0.03
  const s0 = Math.round(Math.abs(g.a) * 90) + (g.a < 0 ? 400 : 0)
  // quatre arbres, à peine ébranchés ; ils se resserrent vers le haut
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const c = s0 + x * 3 + z * 7
    tronc(m, [x * (q + 0.12), -0.25, z * (q + 0.1)], [x * (q - 0.02), g.y - 0.06, z * (q - 0.02)], 0.18, c, { S: 9, J: 6, tors: 0.09, r2: 0.14, ecorce: 0.35 + de(c, 1) * 0.35 })
    m.sphere(x * (q + 0.36), 0.02, z * (q + 0.3), 0.24, MAT.ROCHE, nuancer(C.pierre, 0.9 + de(c, 2) * 0.2), 7, 0.18)
    m.sphere(x * (q + 0.02), 0, z * (q + 0.42), 0.2, MAT.ROCHE, nuancer(C.pierre, 0.8 + de(c, 3) * 0.2), 7, 0.14)
    lien(m, [x * (q + 0.01), g.y - 0.38, z * (q + 0.01)], [0, 1, 0], 0.155, 4, 0.03, 9)
    lien(m, [x * (q + 0.06), h - 0.32, z * (q + 0.05)], [0, 1, 0], 0.17, 4, 0.03, 9)
  }
  for (const s of [-1, 1]) {
    tronc(m, [-q - 0.42, g.y - 0.36, s * (q + 0.12)], [q + 0.4, g.y - 0.33, s * (q + 0.12)], 0.105, s0 + 21 + s, { S: 8, J: 3, ecorce: 0.5, bouts: 3 })
    tronc(m, [s * (q + 0.12), g.y - 0.3, -q - 0.4], [s * (q + 0.12), g.y - 0.3, q + 0.42], 0.1, s0 + 25 + s, { S: 8, J: 3, ecorce: 0.6, bouts: 3 })
    tronc(m, [-q - 0.36, h - 0.3, s * (q + 0.18)], [q + 0.34, h - 0.27, s * (q + 0.18)], 0.09, s0 + 29 + s, { S: 7, J: 3, ecorce: 1, bouts: 3 })
    // les écharpes : en croix au-dessus et au-dessous de la ronde, liées où elles se croisent
    const z = q + 0.17
    for (const o of [-1, 1]) {
      tronc(m, [o * (q + 0.08), 0.28, s * (z + o * 0.05)], [-o * (q + 0.04), h - 0.42, s * (z + o * 0.05)], 0.066, s0 + 33 + s * 2 + o, { S: 6, J: 4, tors: 0.08, ecorce: de(s0, 5 + s + o) })
      // aux flancs, l'aisselle seule : la ronde passe dessous
      tronc(m, [s * (q + 0.1), g.y - 1.3, o * (q - 0.02)], [s * (q + 0.1), g.y - 0.34, o * (q - 0.86)], 0.06, s0 + 41 + s * 2 + o, { S: 6, J: 2, tors: 0.05, ecorce: 1 })
      tronc(m, [s * (q + 0.16), 0.3, o * q], [s * (q + 0.14), h - 0.4, -o * (q - 0.3)], 0.058, s0 + 47 + s * 2 + o, { S: 6, J: 3, tors: 0.08, ecorce: 0.4 })
    }
    lien(m, [0, (h - 0.14) / 2, s * z], [1, 1, 0], 0.11, 3, 0.026, 8)
  }
  // le front, entre la ronde et le plancher : une claie, une grande peau contre les flèches
  tronc(m, [-q - 0.1, h + 1.18, q + 0.13], [q + 0.1, h + 1.2, q + 0.13], 0.06, s0 + 55, { J: 3, ecorce: 0.4 })
  claie(m, 0.62, h - 0.12, q + 0.16, w * 0.52, 1.5, s0 + 57)
  cuirTendu(m, -0.62, g.y - 0.62, q + 0.3, 1.02, 1.26, s0 + 61)
  // au flanc de la ville : la corne d'appel, un seau qui monte la pierre, un crâne
  corne(m, 0.62, g.y - 0.78, -q - 0.24, 1.15)
  bucrane(m, 0, h + 0.98, q + 0.36, 0.62, hex('#d6cbb2'))
  const seau = 0.55 + de(s0, 9) * 0.8
  tronc(m, [-0.7, g.y - 0.14, -q + 0.2], [-0.72, g.y - 0.04, -q - 0.82], 0.055, s0 + 67, { S: 6, J: 1, ecorce: 1, bouts: 2 })
  cordage(m, [-0.72, g.y - 0.06, -q - 0.72], [-0.72, seau + 0.42, -q - 0.72], 0, 0.016, 1)
  lien(m, [-0.72, g.y - 0.05, -q - 0.72], [0, 0.1, 1], 0.058, 3, 0.018, 7)
  m.tour(-0.72, seau, -q - 0.72, [[0.12, 0], [0.165, 0.28], [0.145, 0.28], [0.11, 0.05], [0, 0.05]], 9, MAT.BOIS, C.bois)
  for (const s of [-1, 1]) m.poutre([-0.72 + s * 0.15, seau + 0.27, -q - 0.72], [-0.72, seau + 0.44, -q - 0.72], 0.012, MAT.UNI, C.chaume, 3)
  m.sphere(-0.72, seau + 0.26, -q - 0.72, 0.12, MAT.ROCHE, C.pierreClaire, 6, 0.08)
  plateforme(k, g)
  a.dans(0, 0, 0, 0, () => k.nid(-w * 0.28, g.toit! + 0.78, w * 0.28, 0.8))
}

/** le linteau de la porte : une poutre équarrie, gravée de spirales et peinte ; ses bouts sont des têtes de bélier. Face à +z */
function linteauGrave(k: Macon, y: number, z: number, L = 2.12): void {
  const { m } = k
  const H = 0.36
  const ocre = hex('#a5432c')
  m.boite(0, y, z, 2 * L, H, 0.3, MAT.BOIS, hex('#93714a'), true)
  for (const v of [y + 0.028, y + H - 0.028]) m.boite(0, v - 0.016, z + 0.152, 2 * L - 0.04, 0.032, 0.02, MAT.UNI, ocre)
  for (let i = -4; i <= 4; i++) {
    if (!i) continue
    const s = i > 0 ? 1 : -1
    volute(m, (i * 0.42 * L) / 2.12, y + H / 2, z + 0.156, 0.115, s as 1 | -1, i % 2 ? P.creme : hex('#d0a052'), 0.02)
  }
  // au milieu, le soleil
  bossage(m, 0, y + H / 2, z + 0.15, 0.13, 1, C.bronze, 18)
  for (let i = 0; i < 12; i++) {
    const b = (i / 12) * 2 * PI
    m.poutre([cos(b) * 0.145, y + H / 2 + sin(b) * 0.145, z + 0.155], [cos(b) * 0.2, y + H / 2 + sin(b) * 0.2, z + 0.155], 0.014, MAT.UNI, ocre, 3)
  }
  for (const s of [-1, 1]) {
    const x = s * (L + 0.1)
    m.sphere(x, y + H * 0.52, z + 0.02, 0.17, MAT.BOIS, hex('#a07d52'), 10, 0.2)
    m.poutre([x, y + H * 0.5, z + 0.1], [x + s * 0.03, y + H * 0.2, z + 0.32], 0.12, MAT.BOIS, hex('#a07d52'), 8, 0.075)
    for (const o of [-1, 1]) {
      const l: V3[] = Array.from({ length: 11 }, (_, i): V3 => {
        const [b, r] = [0.9 + i * 0.62, 0.15 * (1 - i * 0.062)]
        return [x + o * (0.13 + i * 0.012), y + H * 0.5 + sin(b) * r, z + 0.04 - cos(b) * r]
      })
      tube(m, l, (u) => 0.05 * (1 - u * 0.72), MAT.UNI, (u) => nuancer(hex('#cdbd98'), 0.9 - 0.2 * Math.abs(sin(u * 20))), 5)
      m.sphere(x + o * 0.085, y + H * 0.62, z + 0.17, 0.024, MAT.UNI, C.noir, 5)
    }
  }
}

function porteDeRondins(k: Macon, vifs: boolean, barree: boolean): void {
  const { m, a } = k
  const h = k.plan.h
  const y = h + 2.45
  const [av, ar] = [0.12, -1.75]
  // quatre fûts de chêne, plantés profond et calés de pierres
  for (const s of [-1, 1]) for (const z of [ar, av]) {
    const g = 6000 + s * 3 + (z > 0 ? 1 : 0)
    tronc(m, [s * 1.64, -0.25, z], [s * 1.58, y + 0.42, z], 0.25, g, { S: 11, J: 7, tors: 0.03, r2: 0.2, pointe: 0.42, t: hex('#8f6e48') })
    for (const [v, r] of [[h - 0.02, 0.235], [y - 0.16, 0.215]]) lien(m, [s * 1.6, v, z], [0, 1, 0], r, 5, 0.034, 11)
    // des bandes peintes au doigt, comme sur les mâts des navires
    for (const [v, c] of [[1.12, hex('#a5432c')], [1.26, P.creme], [1.4, hex('#a5432c')]] as const) m.tour(s * 1.62, v, z, [[0.25, 0], [0.272, 0.015], [0.27, 0.085], [0.25, 0.1]], 11, MAT.ENDUIT, c)
    for (let i = 0; i < 4; i++) {
      const b = i * 0.9 - 0.5
      const r = 0.15 + de(g, i) * 0.09
      m.sphere(s * (1.7 + cos(b) * 0.28), 0.02, z + sin(b) * 0.36 * (z > 0 ? 1 : -1), r, MAT.ROCHE, nuancer(C.pierre, 0.82 + de(g, i + 5) * 0.3), 7, r * 0.75)
    }
  }
  // chaque face a son linteau gravé ; celui de la ville se lit en sortant
  for (const [z, l] of [[av, 0], [ar, PI]] as const) a.dans(0, 0, z, l, () => {
    linteauGrave(k, h - 0.33, 0.38)
    for (const s of [-1, 1]) {
      tronc(m, [s * 1.52, y - 0.95, 0.12], [s * 0.72, y - 0.04, 0.12], 0.07, 6020 + s + (l ? 5 : 0), { J: 2, tors: 0.06, ecorce: 1 })
      // l'attache du linteau au fût
      lien(m, [s * 1.6, h - 0.15, 0.26], [1, 0, 0], 0.24, 4, 0.03, 9)
    }
    tronc(m, [-2.35, y - 0.02, 0.06], [2.3, y + 0.03, 0.06], 0.15, 6030 + (l ? 1 : 0), { S: 9, J: 4, tors: 0.05, ecorce: 0.35, bouts: 3 })
    // un grand massacre, des rameaux coupés de la semaine, des boucliers : la porte est aussi un autel
    bucrane(m, 0, h + 0.62, 0.34, 0.95, hex('#dccfb2'))
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) rameau(m, s * (0.1 + i * 0.05), h + 0.26 + i * 0.06, 0.3 + i * 0.02, s * (0.62 - i * 0.1), -0.06 + i * 0.26, 6040 + i * 3 + s + (l ? 9 : 0), i === 1 ? hex('#6f8350') : C.olivier)
      huit(m, s * 1.02, h + 0.66, 0.3, 0.56, 6050 + s + (l ? 3 : 0))
      // les torches, fichées de biais dans la ligature
      tronc(m, [s * 1.88, 1.28, 0.24], [s * 2, 1.98, 0.5], 0.045, 6060 + s, { J: 1, ecorce: 1 })
      lien(m, [s * 1.985, 1.92, 0.47], [s * 0.16, 1, 0.36], 0.05, 4, 0.03, 8, hex('#4a3b2c'))
      a.flamme(s * 2.01, 2.04, 0.52, 0.42, 1.3)
    }
  })
  // au-dessus du passage, un garde-corps de rondins inégaux ; vers la ville, une claie suffit
  for (let i = 0; i < 9; i++) tronc(m, [-1.28 + i * 0.32, h - 0.2, 0.04], [-1.28 + i * 0.32 + (de(i, 62) - 0.5) * 0.05, h + 0.62 + de(i, 60) * 0.3, 0.02], 0.14 + de(i, 63) * 0.03, 6070 + i, { J: 2, ecorce: de(i, 61) < 0.4 ? 1 : 0, pointe: 0.3 })
  claie(m, 0, h + 0.06, ar - 0.08, 2.7, 0.66, 6080)
  tronc(m, [-1.6, h + 0.82, ar - 0.1], [1.6, h + 0.84, ar - 0.1], 0.06, 6082, { J: 3, ecorce: 0.5 })
  a.apart(611, () => a.toiture(0, y + 0.12, -0.81, 3.7, 2.2, 1.12, MAT.CHAUME, P.chaume, C.bois, MAT.BOIS, 0.45))
  // les perches croisées du faîte, liées deux à deux
  for (const [i, x] of [-1.75, -0.62, 0.55, 1.7].entries()) {
    for (const s of [-1, 1]) tronc(m, [x + s * 0.03, y + 0.72, -0.81 - s * 0.72], [x + 0.05 + s * 0.03, y + 1.74 + de(i, 64 + s) * 0.14, -0.81 + s * 0.3], 0.048, 6090 + i * 2 + s, { S: 5, J: 1, ecorce: de(i, 66) < 0.5 ? 1 : 0, bouts: 2 })
    lien(m, [x + 0.04, y + 1.44, -0.81], [1, 0, 0], 0.075, 3, 0.024, 7)
  }
  // les abords : l'eau et le banc des veilleurs, les pierres de jet, hors du passage
  a.dans(2.62, 0, -0.95, 0.15, () => k.banc(0, 0, 0))
  k.pierres(-2.4, 0, -0.75, 1.3)
  k.pierres(-2.75, 0, -1.0, 1.1)
  k.javelots(-3.1, 0, -0.7)
  if (!vifs) vantaux(k, barree)
  a.drapeau(0, y + 1.2, -0.81, 1.5, C.rouge)
}

// ── 2, 3, 4. le mur maçonné ─────────────────────────────────────────────────

/** le redan : le parement avance de la moitié d'une main tous les six pans, puis s'efface */
const redan = (i: number) => 0.24 * (1 - (((i % 6) + 6) % 6) / 6)

/** de combien les blocs avancent sur le nu du mur : le talus de Troie, puis le grand appareil de la cité */
const RELIEF = [0, 0, 0, 0.045, 0.085]
/** la face extérieure à la hauteur y, au milieu d'un pan : ce qu'on y accroche ne flotte pas */
const face = (n: number, y: number, i = 0): number => nu(n, y, i) + (n === 4 && y >= 3.2 ? 0 : RELIEF[n])
/** la même, sous les blocs */
function nu(n: number, y: number, i = 0): number {
  const e = EPAIS[n]
  const entre = (y0: number, v0: number, y1: number, v1: number) => v0 + ((v1 - v0) * (y - y0)) / (y1 - y0)
  if (n === 2) return y < 1.5 ? entre(-0.5, e + 0.35, 1.5, e + 0.06) : e - 0.04
  if (n === 3) return y < 0.95 ? entre(-0.9, e + 0.55, 0.95, e + 0.1) : e
  const o = redan(i) - 0.02
  return y < 3.2 ? entre(-0.9, e + 0.62, 3.2, e + 0.02) + o : e - 0.1
}

/** les longrines de chêne prises dans le mur du bourg, qui le tiennent quand la terre tremble : une au-dehors, deux vers la ville */
const LONGRINE = 0.8
const LONGRINES_VILLE = [1.04, 2.02] as const
/** la coupe du front, du pied au parapet compris */
function coupe(k: Macon, off: number): Point[] {
  const { t, clair, sombre, mat } = k.p
  const { h, e } = k.plan
  if (k.n === 2) return [[e + 0.35, -0.5, mat, nuancer(t, 0.78), SERRE], [e + 0.18, 0.7, mat, nuancer(t, 0.9), SERRE], [e + 0.06, 1.5, mat, sombre], [e - 0.04, 1.55, MAT.ENDUIT, TORCHIS], [e - 0.04, h - 0.2]]
  if (k.n === 3)
    return [
      [e + 0.55, -0.9, MAT.MOELLON, sombre], [e + 0.32, 0.02, MAT.MOELLON, nuancer(t, 0.9)], [e + 0.1, 0.95, MAT.ENDUIT, clair], [e + 0.1, 1.06, MAT.ENDUIT, clair], [e, 1.12, mat, t], [e, 2.3, mat, t],
      [e, h - 0.52, MAT.ENDUIT, clair], [e + 0.11, h - 0.42, MAT.ENDUIT, clair], [e + 0.11, h - 0.28, MAT.ENDUIT, clair], [e, h - 0.2, mat, t], [e, h + 0.42, MAT.ENDUIT, clair], [e - 0.32, h + 0.42, mat, t], [e - 0.32, h - 0.01],
    ]
  return [
    // le grand appareil de Troie, nettement incliné
    [e + 0.62 + off, -0.9, mat, nuancer(sombre, 1.08), 0.75], [e + 0.49 + off, 0.02, mat, t, 0.75], [e + 0.33 + off, 1.1, mat, t, 0.75], [e + 0.17 + off, 2.2, mat, meler(t, clair, 0.4), 0.75], [e + 0.02 + off, 3.2, MAT.ENDUIT, clair],
    // la superstructure : enduit ocre, filet rouge, frise bleue
    [e - 0.1, 3.3, MAT.ENDUIT, nuancer(OCRE, 0.96)], [e - 0.1, 3.95, MAT.ENDUIT, P.rouge], [e - 0.1, 4.01, MAT.ENDUIT, BLEU], [e - 0.1, 4.33, MAT.ENDUIT, P.rouge], [e - 0.1, 4.39, MAT.ENDUIT, clair],
    [e + 0.16, 4.62, MAT.ENDUIT, clair], [e + 0.16, 4.74, MAT.ENDUIT, OCRE], [e + 0.13, h + 0.42, MAT.ENDUIT, clair], [e - 0.24, h + 0.42, MAT.ENDUIT, OCRE], [e - 0.24, h - 0.01],
  ]
}

// ── le relief du parement ───────────────────────────────────────────────────

/** ce pan montre-t-il son parement, sans tour, ni baie, ni brèche ? */
const pare = (k: Macon, i: number): boolean => {
  const x = (i + 0.5) * PASU
  return ecart(x, 0) >= DEMI_PORTE && presDe(k.breches, x) >= LEVRE && !dansTour(k, x) && !enPoterne(k, x) && !enSaillant(k, x)
}
/** les assises se coupent aux redans, et aux coutures des tranches */
const coupure = (i: number) => i % 6 === 0 || i % 15 === 8
const LITS = { 3: [-0.3, 0.32, 0.94], 4: [-0.35, 3.2] } as const

/** la teinte d'un bloc posé là : sa veine, la suie, l'âge ; près d'une brèche, il en manque */
const pierreDe = (k: Macon, base: Teinte, x0: number, sens = 1) => (u: number, y: number, g: number): Teinte | null => {
  const x = x0 + (sens * u) / R
  const mal = k.mal(x)
  return de(g, 88) < mal * 0.34 ? null : nuancer(k.n === 2 ? champ(base, g, y) : veine(base, g), k.patine(x, y) * (0.9 + Math.min(1, Math.max(0, y) / 1.6) * 0.1))
}

/** les gros blocs, d'un redan au suivant */
function* parer(k: Macon, i: number): Generator<void> {
  if (!pare(k, i) || (!coupure(i) && pare(k, i - 1))) return
  const { m, n } = k
  let j = i + 1
  while (!coupure(j) && pare(k, j)) j++
  const x0 = i * PASU
  // contre une tour, le dernier bloc se perd sous son fruit
  const bout = (q: number) => (dansTour(k, (q + 0.5) * PASU) ? 0.66 : 0)
  const [u0, u1] = [-bout(i - 1) - (n >= 4 && i % 6 === 0 ? 0.06 : 0), (j - i) * PASU * R + bout(j)]
  const { t, clair } = k.p
  if (n >= 4) {
    const f: Nappe = (u, y, e) => k.point(x0 + u / R, R + nu(4, y) - redan(0) + 0.02 + redan(i % 6) - (0.04 * u) / (PASU * R) + e, y + sin(u * 0.83 + i) * 0.035 * Math.min(1, Math.max(0, 3.2 - y) * 2))
    const ys = lits(LITS[4][0], LITS[4][1], 0.5, i)
    yield
    m.dePres(() => assises(m, f, u0, u1, ys, { mat: MAT.ENDUIT, t: pierreDe(k, meler(t, clair, 0.25), x0), s: RELIEF[4], large: [0.5, 1.5], g: i * 97, double: 0.13 }))
    // la tranche du redan : les mêmes pierres, vues de côté
    if (i % 6 === 0 && !bout(i - 1) && pare(k, i - 1)) {
      const g: Nappe = (u, y, e) => k.point(x0 - 0.0018 - e / R, R + nu(4, y) - redan(0) + 0.02 + u, y)
      m.dePres(() => ys.slice(0, -1).forEach((y, q) => bloc(m, g, 0, redan(0) + 0.07, y, ys[q + 1], 0.05, MAT.ENDUIT, nuancer(veine(t, i * 3 + q), 0.92), i * 31 + q)))
    }
    // les tâcherons signent, un bloc par-ci par-là
    if (de(i, 97) < 0.75) m.dePres(() => marque(m, (u, y, e) => f(u, y, e + 0.1), u0 + (u1 - u0) * (0.2 + de(i, 98) * 0.6), 0.7 + de(i, 99) * 1.7, 0.2, i, nuancer(k.p.sombre, 0.62)))
    return
  }
  if (n === 2) {
    // la pierre sèche : des lits qui ondulent, de gros blocs au pied, de la caillasse où il en manquait
    const f = caillasse((u, y, e) => k.point(x0 + u / R, R + nu(2, y) + e, y), x0 * R)
    const ton = pierreDe(k, t, x0)
    yield
    m.dePres(() => assises(m, f, u0, u1, lits(-0.12, LONGRINE - 0.05, 0.3, i), { mat: MAT.PIERRE, t: ton, s: 0.085, large: [0.3, 0.82], g: i * 97, double: 0.2 }))
    yield
    m.dePres(() => assises(m, f, u0, u1, lits(LONGRINE + 0.1, 1.5, 0.23, i + 50), { mat: MAT.PIERRE, t: ton, s: 0.07, large: [0.22, 0.6], g: i * 101, double: 0.12 }))
    return
  }
  const f: Nappe = (u, y, e) => k.point(x0 + u / R, R + nu(3, y) + e, y)
  yield
  m.dePres(() => assises(m, f, u0, u1, [...LITS[3]], { mat: MAT.ENDUIT, t: pierreDe(k, nuancer(t, 0.92), x0), s: 0.1, large: [0.7, 1.5], g: i * 97 }))
  yield
  m.dePres(() => assises(m, f, u0, u1, lits(1.12, k.plan.h - 0.52, 0.47, i), { mat: MAT.ENDUIT, t: pierreDe(k, t, x0), s: RELIEF[3], large: [0.5, 1.15], g: i * 101 }))
}

/** le même mur, vu des maisons : ses pierres jusqu'à la ronde, coupées de deux longrines et de leurs abouts */
function* parerVille(k: Macon, i: number): Generator<void> {
  const { m } = k
  const { h, e } = k.plan
  const { t } = k.p
  const nue = (j: number) => {
    const x = (j + 0.5) * PASU
    return ecart(x, 0) >= DEMI_PORTE && presDe(k.breches, x) >= LEVRE && !dansTour(k, x) && !surVolee(k, x) && !enPoterne(k, x) && enGalerie(k, x) < 0
  }
  if (!nue(i)) return
  const x = (i + 0.5) * PASU
  k.auMur(x, 0, () => k.a.dans(0, 0, -e, PI, () => {
    for (const [j, y] of LONGRINES_VILLE.entries()) {
      const c = nuancer(aubier(Math.floor(i / 3) * 3 + j * 11), k.patine(x, y) * 0.8)
      m.boite(0, y, -0.01, PASU * R + 0.02, 0.15, 0.15, MAT.BOIS, c, true)
      // l'about d'une traverse, sciée au ras puis blanchie par la pluie
      if ((i + j) % 2 === 0) tronc(m, [(de(i, j + 4) - 0.5) * 0.3, y + 0.07, -0.1], [(de(i, j + 4) - 0.5) * 0.3, y + 0.075, 0.2 + de(i, j + 6) * 0.1], 0.09, i * 3 + j + 8000, { S: 10, J: 1, tors: 0, ecorce: 1, bouts: 2 })
    }
  }))
  if (!coupure(i) && nue(i - 1)) return
  let j = i + 1
  while (!coupure(j) && nue(j)) j++
  const x1 = j * PASU
  const l = (j - i) * PASU * R
  const f = caillasse((u, y, v) => k.point(x1 - u / R, R - e - v, y), -x1 * R)
  const ton = pierreDe(k, nuancer(t, 1.02), x1, -1)
  const bandes: [number, number, number][] = [[-0.1, LONGRINES_VILLE[0] - 0.01, 0.38], [LONGRINES_VILLE[0] + 0.16, LONGRINES_VILLE[1] - 0.01, 0.3], [LONGRINES_VILLE[1] + 0.16, h - 0.12, 0.3]]
  for (const [q, [y0, y1, p]] of bandes.entries()) {
    yield
    m.dePres(() => assises(m, f, 0, l, lits(y0, y1, p, i + q * 31), { mat: MAT.PIERRE, t: ton, s: 0.07, large: [p * 0.95, p * 2.7], g: i * 103 + q * 19, double: 0.16 }))
  }
}

/** ce qui pend, dépasse ou s'effrite sur un pan du dehors */
function menus(k: Macon, i: number, x: number): void {
  const { m, n } = k
  const { h, e } = k.plan
  if (n === 2) {
    // on a rebouché à la terre là où le parement avait lâché ; ailleurs le mur a poussé des herbes
    k.auMur(x, 0, () => {
      m.dePres(() => {
        for (let j = 0; j < 3; j++) if (de(i, j + 181) < 0.5) k.touffe((de(i, j + 184) - 0.5) * 1, 0.24 + de(i, j + 187) * 1.1, nu(2, 0.8) + 0.07, 0.1 + de(i, j + 190) * 0.09, i * 3 + j + 60, hex('#84864c'))
        for (let j = 0; j < 3; j++) if (de(i, j + 193) < 0.3) {
          const r = 0.08 + de(i, j + 196) * 0.12
          m.sphere(-0.4 + j * 0.4 + de(i, j + 199) * 0.2, 0.02, e + 0.5 + de(i, j + 202) * 0.3, r, MAT.ROCHE, nuancer(k.p.t, 0.8 + de(i, j + 205) * 0.3), 6, r * 0.7)
        }
      })
      if (i % 13 === 5) for (const s of [-1, 1]) tronc(m, [s * 0.34, -0.1, e + 1.05], [s * 0.3, 1.5, e + 0.12], 0.075, i + s + 8200, { S: 7, J: 3, tors: 0.05, ecorce: 0.5, bouts: 2 })
      if (i % 13 === 5) tronc(m, [-0.62, 1.42, e + 0.2], [0.6, 1.46, e + 0.2], 0.075, i + 8203, { S: 7, J: 2, ecorce: 1, bouts: 3 })
    })
    return
  }
  if (n < 4) return
  const f: Nappe = (u, y, v) => k.point(x + u / R, R + e - 0.1 + v, y)
  m.dePres(() => {
    // la brique crue, sous l'enduit des années ; les poutres couchées dans le mur ressortent
    if (i % 6 !== 2 && de(i, 151) < 0.26) ecaille(m, f, (de(i, 152) - 0.5) * 0.4, 3.62 + de(i, 153) * 0.1, 0.26 + de(i, 154) * 0.24, 0.2 + de(i, 155) * 0.07, i * 7 + 3, OCRE)
    else if (i % 3 === 0) boulin(m, f, 0.1, 3.56)
  })
  if (i % 2 === 0) k.auMur(x, 0, () => {
    const s = 0.08 + de(i, 156) * 0.08
    m.boite((de(i, 157) - 0.5) * 0.5, 3.76, e - 0.1 + s / 2, 0.13, 0.13, s, MAT.BOIS, nuancer(C.bois, 0.7 + de(i, 158) * 0.4), true)
  })
  // un mantelet de planches bouche un créneau sur sept
  if (de(i, 160) < 0.16 && !k.plan.garnitures.some((g) => ecart(g.a, x) * R < 0.7)) k.auMur(x, 0, () => {
    for (let j = 0; j < 4; j++) m.boite(-0.21 + j * 0.14, h + 0.4 - de(i, j + 161) * 0.05, e + 0.17 + (de(i, j + 165) - 0.5) * 0.02, 0.13, 0.52 + de(i, j + 169) * 0.07, 0.04, MAT.BOIS, nuancer(de(i, j + 173) < 0.3 ? P.boisGris : C.bois, 0.8 + de(i, j + 177) * 0.3), true)
    m.boite(0, h + 0.78, e + 0.2, 0.6, 0.06, 0.03, MAT.BOIS, C.boisSombre, true)
  })
}

function* courtine(k: Macon): Generator<void> {
  const { m, plan, breches, n } = k
  const { h, e } = plan
  const { mat, t, clair } = k.p
  for (let i = 0; i < N; i++) {
    const t0 = i * PASU
    const t1 = t0 + PASU
    const tm = t0 + PASU / 2
    const g = presDe(breches, tm)
    if (ecart(tm, 0) < DEMI_PORTE || g < 0 || !k.ici(tm)) continue
    yield
    if (g < LEVRE) {
      levre(k, t0)
      continue
    }
    const tour = dansTour(k, tm)
    const mal = k.mal(tm)
    const baie = enGalerie(k, tm)
    const perce = baie >= 0 || enPoterne(k, tm)
    const avance = enSaillant(k, tm)
    const [pa, pb] = n >= 4 ? [coupe(k, redan(i)), coupe(k, redan(i + 1) || 0)] : [coupe(k, 0), coupe(k, 0)]
    if (avance) k.pan(t0, t1, pa.slice(0, pa.findIndex((p) => p[1] > h)))
    else if (enPoterne(k, tm)) k.pan(t0, t1, auDessus(pa, LINTEAU))
    else if (n >= 4) {
      const fin = redan(i) - 0.04
      k.pan(t0, t1, pa, coupe(k, fin))
      if (i % 6 === 5) k.ressaut(t1, coupe(k, 0.24), coupe(k, fin))
    } else k.pan(t0, t1, pa, pb)
    if (n >= 2) yield* parer(k, i)
    if (n === 2) yield* parerVille(k, i)
    // le parement vers la ville : un soubassement, puis le mur
    const envers: Point[] = n === 2 ? [[-e, h - 0.01, mat, nuancer(t, 0.94), SERRE], [-e, 1.2, mat, nuancer(t, 0.86), SERRE], [-e, -0.4]] : n === 3 ? [[-e, h - 0.01, mat, t], [-e, 1, MAT.ENDUIT, clair], [-e - 0.09, 0.94, MAT.MOELLON, t], [-e - 0.09, -0.4]] : [[-e, h - 0.01, MAT.ENDUIT, OCRE], [-e, 1.34, MAT.ENDUIT, clair], [-e - 0.07, 1.28, MAT.ENDUIT, P.rouge], [-e - 0.07, 0.5, mat, clair], [-e - 0.12, 0.46, mat, t], [-e - 0.12, -0.4]]
    k.pan(t0, t1, perce ? auDessus(envers, LINTEAU) : envers)
    if (baie >= 0) casemate(k, t0, baie)
    if (g < LEVRE + PASU) k.anneau(t0, t1, R - e, R + e - 0.2, -0.4, h - 0.02, mat, t, true)
    // le dallage : deux rangs de dalles posés à la main
    for (let q = 0; q < 2; q++)
      for (let j = 0; j < 2; j++) {
        const [x0, r0] = [t0 + (PASU * j) / 2, R - e + q * e]
        m.quad(k.point(x0 + PASU / 2, r0, h), k.point(x0, r0, h), k.point(x0, r0 + e, h), k.point(x0 + PASU / 2, r0 + e, h), n === 2 ? MAT.MOELLON : MAT.PIERRE, nuancer(clair, 0.86 + de(i * 4 + j, q) * 0.12), x0 * R, q * 0.52)
      }
    if (!surVolee(k, tm) && !tour) debord(k, i, t0, perce)
    if (!tour) {
      if (!avance && !enPoterne(k, tm)) {
        blesser(k, i, tm, mal)
        menus(k, i, tm)
      }
      if (n === 2) pansDeBois(k, i, t0)
      else if (!avance) creneler(k, i, t0)
    }
    if (!tour && !perce && !surVolee(k, tm)) {
      if (n >= 3) revers(k, i)
      if (n >= 4) k.m.dePres(() => {
        // le socle de la cour, en blocs lui aussi
        const g: Nappe = (u, y, v) => k.point(t0 + u / R, R - e - 0.12 - v, y)
        assises(m, g, 0, PASU * R, [-0.1, 0.46], { mat: MAT.ENDUIT, t: pierreDe(k, clair, t0), s: 0.05, large: [0.5, 0.8], g: i * 53 + 11 })
      })
      if (!libre(k, i - (i % 4))) piedDeVille(k, i, tm)
    }
    // l'herbe des joints, la mousse au nord, un peu de lierre
    if (!tour && !avance && !enPoterne(k, tm)) k.auMur(tm, 0, () => {
      if (de(i, 40) < 0.6) k.touffe((de(i, 41) - 0.5) * 0.9, 0.02, face(n, 0, i) + 0.06, 0.16 + de(i, 42) * 0.18, i)
      if (de(i, 43) < 0.3) { const y = 0.6 + de(i, 44) * (h - 1.4); k.touffe((de(i, 45) - 0.5) * 0.9, y, face(n, y, i) + 0.02, 0.12 + de(i, 46) * 0.1, i + 500) }
      if (de(i, 47) < [0, 0, 0.14, 0.1, 0.05][n]) k.lierre(0, 0, h * (0.5 + de(i, 48) * 0.4), (y) => face(n, y, i), i)
    })
  }
  // les volées, avec leur limon et leur palier
  for (const v of plan.volees) {
    if (!k.ici(v.a)) continue
    yield
    const nm = Math.round(h / 0.3)
    const mm = n === 2 ? MAT.MOELLON : MAT.ENDUIT
    for (let i = 0; i < nm; i++) {
      const [x0, x1] = [v.a0 + ((v.a1 - v.a0) * i) / nm, v.a0 + ((v.a1 - v.a0) * (i + 1)) / nm]
      const y = (h * (i + 1)) / nm
      k.anneau(x0, x1, v.r0 + 0.05, v.r1, -0.2, y - 0.07, mat, t, true)
      k.anneau(x0 - 0.0014, x1, v.r0, v.r1, y - 0.07, y, mm, nuancer(clair, 0.9 + de(i, v.a) * 0.12), true, true)
    }
    k.anneau(v.a1, v.a2, v.r0 + 0.05, v.r1, -0.2, h - 0.09, mat, t, true)
    k.anneau(v.a1, v.a2 + 0.002, v.r0, v.r1, h - 0.09, h, mm, clair, true, true)
    // au pied des marches, une borne et sa vasque ; une corde sert de rampe
    k.m.dePres(() => {
      const [mb, sb] = n === 2 ? [MAT.PIERRE, 0.06] : [MAT.ENDUIT, 0.04]
      // le limon : des blocs qui montent avec les marches
      const f: Nappe = (u, y, q) => k.point(v.a0 + u / R, v.r0 + 0.05 - q, y)
      const lg = (v.a1 - v.a0) * R
      const pas = 0.44
      for (let y = -0.1, j = 0; y < h - 0.3; y += pas, j++) {
        const u = Math.max(0, ((y + pas + 0.1) / h) * lg)
        if (lg - u > 0.25) assises(m, f, u, lg, [y, y + pas], { mat: mb, t: pierreDe(k, clair, v.a0), s: sb, large: [0.45, 1], g: j * 71 + Math.round(v.a * 50) })
        assises(m, f, lg, (v.a2 - v.a0) * R, [y, Math.min(h - 0.1, y + pas)], { mat: mb, t: pierreDe(k, clair, v.a0), s: sb, large: [0.5, 1], g: j * 73 + Math.round(v.a * 60) })
      }
    })
    k.auMur(v.a0 - 0.012, 0, () => {
      m.boite(0, -0.1, v.r0 - R + 0.12, 0.3, 0.8, 0.3, n === 2 ? MAT.BOIS : mat, n === 2 ? C.bois : clair)
      m.sphere(0, 0.76, v.r0 - R + 0.12, 0.13, n >= 4 ? MAT.BRONZE : MAT.ENDUIT, n >= 4 ? C.bronze : clair, 9)
    })
  }
  for (const c of plan.couverts) {
    if (!k.ici(c.a)) continue
    yield
    if (n === 2) hourd(k, c.a, c.d)
    else galerie(k, c.a, c.d)
  }
}

/** vers la ville, la ronde déborde sur des consoles */
function debord(k: Macon, i: number, t0: number, perce: boolean): void {
  const { m, n } = k
  const { h, e } = k.plan
  const { mat, t, clair } = k.p
  const r0 = R - DEDANS[n]
  if (n === 2) {
    for (let j = 0; j < 3; j++) k.anneau(t0 + (PASU * j) / 3 + 0.0004, t0 + (PASU * (j + 1)) / 3 - 0.0004, r0 - de(i, 50 + j) ** 2 * 0.16, R - e, h - 0.08, h - de(i, 54 + j) * 0.012, MAT.BOIS, nuancer(de(i, 58 + j) < 0.3 ? P.boisGris : C.boisClair, 0.76 + de(i, 62 + j) * 0.32), true, true)
    if (i % 2 === 0) {
      tronc(m, k.point(t0, R - e, h - 0.17), k.point(t0, r0 - 0.12 - de(i, 66) * 0.1, h - 0.165), 0.078, i + 8300, { S: 9, J: 1, tors: 0.02, ecorce: 0.7, bouts: 2 })
      tronc(m, k.point(t0, R - e, h - 0.74), k.point(t0, r0 + 0.08, h - 0.22), 0.058, i + 8400, { S: 6, J: 2, tors: 0.04, ecorce: 1 })
    }
    k.perche(k.point(t0 - 0.002, r0 + 0.1, h - 0.24), k.point(t0 + PASU + 0.002, r0 + 0.1, h - 0.24), 0.045, aubier(i + 8500), 5)
    return
  }
  k.anneau(t0, t0 + PASU, r0, R - e, h - 0.16, h, n === 3 ? mat : MAT.ENDUIT, clair, false, true)
  k.anneau(t0, t0 + PASU, r0, r0 + 0.14, h, h + 0.13, n === 3 ? mat : MAT.ENDUIT, t)
  k.auMur(t0, 0, () => {
    k.corbeau(0, h - 0.42, -e, 0.22, 0.26, 0.2, -1)
    if (i % 4 === 0 && !perce) {
      m.boite(0, 0, -e - 0.07, 0.5, h - 0.5, 0.16, n === 3 ? mat : MAT.ENDUIT, n === 3 ? clair : nuancer(OCRE, 1.05))
      m.boite(0, h - 0.5, -e - 0.09, 0.62, 0.09, 0.22, MAT.ENDUIT, clair, true)
    }
  })
}

/** ce qu'on range et ce qui traîne au pied du mur, côté ville */
function piedDeVille(k: Macon, i: number, x: number): void {
  const { a, m, n } = k
  if (ecart(x, 0) < 0.2 || de(i, 60) > 0.42) return
  k.auMur(x, 0, () => {
    const z = -k.plan.e - 0.42
    const q = Math.floor(de(i, 61) * 7)
    if (q === 0) a.tonneau(0, z)
    else if (q === 1) a.sacs(0, z, 2)
    else if (q === 2) a.caisse(0, z, 0.5, de(i, 62) * 0.4)
    else if (q === 3) {
      // des échelles de rechange, couchées le long du mur
      for (const y of [0.35, 0.62]) m.poutre([-0.9, y, z + 0.2], [0.95, y + 0.03, z + 0.2], 0.035, MAT.BOIS, C.bois, 5)
      for (let j = 0; j < 6; j++) m.poutre([-0.75 + j * 0.3, 0.35, z + 0.2], [-0.75 + j * 0.3, 0.64, z + 0.2], 0.02, MAT.BOIS, C.boisClair, 4)
      for (const s of [-0.6, 0.6]) m.poutre([s, 0.3, z + 0.36], [s, 0.3, z + 0.1], 0.03, MAT.BOIS, C.boisSombre, 4)
    } else if (q === 4 && n >= 3) for (const s of [-0.3, 0, 0.32]) m.tour(s, 0, z + 0.1, [[0.05, 0], [0.17, 0.2], [0.16, 0.36], [0.06, 0.5], [0.08, 0.6]], 9, MAT.ENDUIT, nuancer(C.argile, 0.85 + de(i, s) * 0.2))
    else if (q === 5) k.pierres(0, 0, z, 1.3)
    else for (let j = 0; j < 9; j++) m.poutre([-0.5, 0.1 + Math.floor(j / 3) * 0.17, z + (j % 3) * 0.17 - 0.1], [0.5, 0.1 + Math.floor(j / 3) * 0.17, z + (j % 3) * 0.17 - 0.1], 0.08, MAT.BOIS, nuancer(C.bois, 0.75 + de(j, i) * 0.4), 6)
    k.touffe(0.55, 0, z + 0.2, 0.2, i + 900)
  })
}

/** le haut du mur du bourg : une ossature hourdée de torchis, un parapet de planches */
function pansDeBois(k: Macon, i: number, t0: number): void {
  const { m } = k
  const { h, e } = k.plan
  const v = e - 0.04
  const [b, s] = [nuancer(C.bois, k.patine(t0, 2)), nuancer(C.boisSombre, 1.15)]
  k.anneau(t0 - 0.001, t0 + PASU + 0.001, R + v - 0.1, R + e + 0.1, 1.48, 1.66, MAT.BOIS, b, false, true)
  k.anneau(t0 - 0.001, t0 + PASU + 0.001, R + v - 0.1, R + e + 0.08, h - 0.24, h - 0.06, MAT.BOIS, s, false, true)
  k.auMur(t0, 0, () => {
    // le poteau : une demi-grume, l'aubier dehors
    tronc(m, [0, 1.56, v - 0.02], [(de(i, 70) - 0.5) * 0.04, h - 0.14, v - 0.02], 0.115, i + 8600, { S: 8, J: 3, tors: 0.03, r2: 0.1, ecorce: de(i, 71) < 0.3 ? 0.6 : 0, k: k.patine(t0, 2) })
    // les traverses ressortent du moellon : le bois ceinture la pierre
    if (i % 2) tronc(m, [0, LONGRINE + 0.03, e - 0.1], [0, LONGRINE + 0.02, e + 0.38 + de(i, 76) * 0.12], 0.095, i + 8700, { S: 10, J: 1, tors: 0, ecorce: 1, bouts: 2 })
    tronc(m, [0, 1.57, e - 0.1], [0, 1.57, e + 0.25 + de(i, 77) * 0.08], 0.085, i + 8800, { S: 10, J: 1, tors: 0, bouts: 2 })
  })
  k.auMur(t0 + PASU / 2, 0, () => {
    m.boite(0, LONGRINE - 0.04, e + 0.2, PASU * R + 0.06, 0.14, 0.16, MAT.BOIS, nuancer(aubier(Math.floor(i / 3) + 40), 0.9 * k.patine(t0, 1)), true)
    // le torchis bombe entre ses bois ; la pluie en a lavé le bas, la main du maçon s'y voit
    m.dePres(() => {
      const [NU, NV] = [5, 4]
      const y0 = 1.66
      const base = m.n
      for (let j = 0; j <= NV; j++) for (let q = 0; q <= NU; q++) {
        const [U, V] = [q / NU, j / NV]
        const e = (q === 0 || q === NU || j === 0 || j === NV ? 0.004 : 0.03 + de(i * 6 + q, j + 210) * 0.034)
        m.sommet([(U - 0.5) * 0.98, y0 + V * (h - 0.24 - y0), v + e], norm([(de(i * 7 + q, j + 220) - 0.5) * 0.5 + (U - 0.5) * 0.7, (de(i * 5 + q, j + 230) - 0.5) * 0.4 + (V - 0.5) * 0.5, 1]), nuancer(TORCHIS, k.patine(t0 + PASU * U, y0 + V) * (0.8 + V * 0.18 + de(i * 3 + q, j + 240) * 0.14)), t0 * R + U, V, MAT.ENDUIT)
      }
      for (let j = 0; j < NV; j++) for (let q = 0; q < NU; q++) {
        const o = base + j * (NU + 1) + q
        m.idx.push(o, o + 1, o + NU + 2, o, o + NU + 2, o + NU + 1)
      }
      // le clayonnage apparaît où l'enduit a fini par tomber
      if (de(i, 78) < 0.2) claie(m, (de(i, 79) - 0.5) * 0.3, 1.8 + de(i, 67) * 0.2, v + 0.045, 0.42, 0.4, i + 8900, 0.012, 0.055)
    })
    const d = i % 2 ? 1 : -1
    tronc(m, [-d * 0.5, 1.68, v + 0.03], [d * 0.5, h - 0.26, v + 0.03], 0.07, i + 9000, { S: 6, J: 3, tors: 0.05, ecorce: de(i, 68) < 0.4 ? 1 : 0 })
    if (abrite(k, t0 + PASU / 2)) return
    if (i % 7 === 3) k.bouclier(0, 2.15, v + 0.09, 0.4, 1, [P.rouge, P.ocre, P.bleu][i % 3])
    else if (i % 7 === 6) huit(m, 0, 2.1, v + 0.1, 0.54, i)
    // une peau mouillée pend au parapet, contre les traits enflammés
    if (i % 9 === 1) cuir(m, 0, h + 0.72, e + 0.03, 1, 1.15, i + 9100, 0.05)
  })
  if (abrite(k, t0 + PASU / 2)) return
  const coup = k.mal(t0)
  for (let j = 0; j < 4; j++) {
    if (de(i * 4 + j, 72) < coup * 0.6) continue
    const [x0, x1] = [t0 + (PASU * j) / 4 + 0.0006, t0 + (PASU * (j + 1)) / 4 - 0.0006]
    // des planches inégales ; une sur six laisse une meurtrière
    const y1 = h + 0.7 + de(i * 4 + j, 73) * 0.36 - ((i * 4 + j) % 6 === 2 ? 0.34 : 0)
    k.auMur((x0 + x1) / 2, 0, () => m.boite(0, h - 0.2 - de(i * 4 + j, 65) * 0.1, e - 0.135 + (de(i * 4 + j, 64) - 0.5) * 0.03, (x1 - x0) * R, y1 - h + 0.2, 0.06, MAT.BOIS, nuancer(de(i * 4 + j, 74) < 0.35 ? P.boisGris : C.boisClair, (0.78 + de(i * 4 + j, 75) * 0.3) * k.patine(x0, h)), true))
  }
  k.perche(k.point(t0, R + e - 0.24, h + 0.55), k.point(t0 + PASU, R + e - 0.24, h + 0.55), 0.052, aubier(i + 9200), 6)
  tronc(m, k.point(t0, R + e - 0.25, h - 0.05), k.point(t0, R + e - 0.25, h + 1.04 + de(i, 69) * 0.16), 0.07, i + 9300, { S: 7, J: 2, tors: 0.03, ecorce: 0.4, pointe: de(i, 66) < 0.4 ? 0.16 : 0, bouts: 2 })
}

/** le hourd : la ronde s'avance au-dessus du vide, sous un toit de chaume */
function hourd(k: Macon, a0: number, d: number): void {
  const { m } = k
  const { h, e } = k.plan
  const nb = Math.round((2 * d) / PASU)
  const p = (2 * d) / nb
  const [vf, yb] = [1.2, h + 1.75]
  const g0 = Math.round(Math.abs(a0) * 100) + (a0 < 0 ? 500 : 0)
  for (let i = 0; i <= nb; i++) {
    const x = a0 - d + i * p
    const g = g0 + i * 9
    tronc(m, k.point(x, R + e - 0.05, h - 1.12), k.point(x, R + vf - 0.02, h - 0.2), 0.085, g + 1, { S: 7, J: 3, tors: 0.05, ecorce: 0.6 })
    tronc(m, k.point(x, R + e - 0.35, h - 0.13), k.point(x, R + vf + 0.26 + de(i, a0) * 0.12, h - 0.13), 0.09, g + 2, { S: 8, J: 1, tors: 0.02, ecorce: 0.5, bouts: 2 })
    tronc(m, k.point(x, R + vf - 0.05, h - 0.1), k.point(x, R + vf - 0.05, yb), 0.08, g + 3, { S: 7, J: 3, tors: 0.04, ecorce: 0.2 })
    tronc(m, k.point(x, R + e - 0.1, h), k.point(x, R + e - 0.1, yb + 0.35), 0.085, g + 4, { S: 7, J: 3, tors: 0.05, ecorce: 0.5 })
    m.poutre(k.point(x, R + e - 0.1, h + 1.4), k.point(x, R + 0.05, yb + 0.62), 0.045, MAT.BOIS, C.boisSombre, 5)
    m.dePres(() => lien(m, k.point(x, R + vf - 0.05, yb - 0.12), [0, 1, 0], 0.08, 4, 0.022, 7))
    // une peau crue sur les planches, un bouclier au poteau : on se garde du feu comme on peut
    if (i < nb && i % 3 === 1) k.auMur(x + p / 2, 0, () => cuir(m, 0, h + 0.98, vf + 0.08, 0.98, 1.24, g + 5, 0.05))
    else if (i > 0 && i < nb && i % 3 === 0) k.auMur(x, 0, () => k.bouclier(0, h + 0.44, vf + 0.08, 0.36, 1, [P.rouge, P.ocre, P.bleu][i % 3], g))
    if (i === nb) break
    for (let j = 0; j < 5; j++) {
      const [x0, x1] = [x + (p * j) / 5 + 0.0005, x + (p * (j + 1)) / 5 - 0.0005]
      const c = nuancer(de(i * 5 + j, a0) < 0.3 ? P.boisGris : C.bois, 0.85 + de(i * 5 + j, a0 + 1) * 0.35)
      const fente = (i * 5 + j) % 5 === 2
      k.anneau(x0, x1, R + vf, R + vf + 0.05, h - 0.32 - de(i * 5 + j, 3) * 0.1, h + (fente ? 0.75 : 1.02), MAT.BOIS, c, true)
      k.anneau(x0, x1, R + vf, R + vf + 0.05, h + 1.32, yb + 0.06, MAT.BOIS, nuancer(c, 0.92), true)
      // le plancher du hourd, à claire-voie : on y verse la poix
      if (j % 5 !== 3) k.anneau(x0, x1, R + e - 0.15, R + vf, h - 0.07, h - 0.01, MAT.BOIS, nuancer(c, 1.1), true, true)
    }
    // le chaume, en quatre lits qui se recouvrent, l'égout épais et mal peigné
    const J = 4
    const V = (q: number) => vf + 0.42 - q * 1.79
    const Y = (q: number) => yb - 0.1 + q * 0.86
    for (let j = 0; j < J; j++) {
      const [q0, q1] = [j / J, (j + 1) / J]
      const c = nuancer(C.chaume, 0.7 + (j / J) * 0.1 + de(i * 3 + j, a0 + 2) * 0.16)
      const S = 5
      const base = m.n
      const n: V3 = [cos(x + p / 2) * 0.42, 0.9, sin(x + p / 2) * 0.42]
      const f: V3 = [cos(x + p / 2), 0.1, sin(x + p / 2)]
      const ep = j ? 0.09 : 0.22
      for (let s = 0; s <= S; s++) {
        const u = x + (p * s) / S
        // au joint de deux travées, la dent est la même des deux côtés
        const dent = (de(i * S + s + g0, j + 310) - 0.3) * (j ? 0.07 : 0.14)
        const l = nuancer(c, 0.86 + de(i * S + s + g0, j + 320) * 0.26)
        const pts: [number, number, number, V3][] = [[V(q0) - 0.03, Y(q0) - ep - dent, 0.5, f], [V(q0) + 0.05, Y(q0) + 0.04 - dent * 0.5, 0.94, f], [V(q0) + 0.01, Y(q0) + 0.11, 1.1, n], [V(q1), Y(q1) + 0.07, 0.92, n]]
        pts.forEach(([v, y, o, nn], z) => m.sommet(k.point(u, R + v, y), nn, nuancer(l, o), u * R, z * 0.16, MAT.CHAUME))
      }
      for (let s = 0; s < S; s++) for (let q = 0; q < 3; q++) {
        const o = base + s * 4 + q
        m.idx.push(o, o + 5, o + 4, o, o + 1, o + 5)
      }
      m.dePres(() => {
        for (let s = 0; s < (j ? 5 : 13); s++) {
          const u = x + p * de(i * 17 + s + g0, j + 330)
          const y = Y(q0) - ep * 0.75
          const l = 0.1 + de(i * 17 + s + g0, j + 340) * 0.14
          const t = nuancer(c, 0.7 + de(i * 17 + s, j + 350) * 0.5)
          const o = m.sommet(k.point(u - 0.0007, R + V(q0) + 0.03, y), f, t, 0, 0, MAT.UNI)
          m.sommet(k.point(u + 0.0007, R + V(q0) + 0.03, y), f, t, 0, 0, MAT.UNI)
          m.sommet(k.point(u + (de(s, i + 360) - 0.5) * 0.003, R + V(q0) + 0.05, y - l), f, nuancer(t, 0.8), 0, 0, MAT.UNI)
          m.idx.push(o, o + 1, o + 2, o, o + 2, o + 1)
        }
      })
    }
    m.quad(k.point(x, R + vf + 0.38, yb - 0.08), k.point(x + p, R + vf + 0.38, yb - 0.08), k.point(x + p, R - 0.17, yb + 0.74), k.point(x, R - 0.17, yb + 0.74), MAT.BOIS, C.boisSombre)
    m.quad(k.point(x, R - 0.17, yb + 0.7), k.point(x + p, R - 0.17, yb + 0.7), k.point(x + p, R - 0.17, yb + 0.86), k.point(x, R - 0.17, yb + 0.86), MAT.CHAUME, C.chaume)
    k.perche(k.point(x, R - 0.17, yb + 0.88), k.point(x + p, R - 0.17, yb + 0.88), 0.15, nuancer(C.chaume, 0.82), 7, MAT.CHAUME)
    // le faîte est tenu par des baguettes croisées
    k.auMur(x + p / 2, 0, () => { for (const s of [-1, 1]) for (const u of [-0.28, 0.28]) m.poutre([u - s * 0.16, yb + 0.72, 0.12], [u + s * 0.16, yb + 1.1, -0.3], 0.02, MAT.UNI, nuancer(C.bois, 0.9), 4) })
  }
  for (const s of [-1, 1]) {
    // les joues de planches qui ferment les bouts
    const x = a0 + s * d
    k.auMur(x, 0, () => {
      for (let j = 0; j < 3; j++) m.boite(0, h - 0.1, e - 0.02 + j * 0.16, 0.05, 1.1 + j * 0.02, 0.145, MAT.BOIS, nuancer(C.bois, 0.85 + de(j, x) * 0.3))
    })
  }
}

/** la galerie couverte : piliers, architrave et tuiles au-dessus du chemin de ronde */
function galerie(k: Macon, a0: number, d: number): void {
  const { m } = k
  const { h, e } = k.plan
  const { clair, t } = k.p
  const nb = Math.round((2 * d) / PASU / 2) * 2
  const p = (2 * d) / nb
  const y = h + 2.05
  for (let i = 0; i <= nb; i++) {
    const x = a0 - d + i * p
    if (i % 2 === 0)
      k.auMur(x, 0, () => {
        // devant, un pilier de pierre sur le parapet ; derrière, un poteau peint
        m.boite(0, h + 0.42, e - 0.16, 0.34, y - h - 0.6, 0.32, MAT.ENDUIT, clair)
        m.boite(0, y - 0.18, e - 0.16, 0.48, 0.18, 0.42, MAT.ENDUIT, clair, true)
        m.boite(0, h, -1.17, 0.3, 0.16, 0.24, MAT.ENDUIT, clair)
        m.poutre([0, h + 0.14, -1.17], [0, y - 0.16, -1.17], 0.085, MAT.BOIS, P.rouge, 9, 0.105)
        m.boite(0, y - 0.18, -1.17, 0.42, 0.18, 0.24, MAT.BOIS, P.bleu, true)
        for (const s of [-1, 1]) m.poutre([s * 0.1, y - 0.42, -1.17], [s * 0.42, y - 0.02, -1.17], 0.04, MAT.BOIS, C.boisSombre, 5)
        m.poutre([0, y + 0.02, -1.5], [0, y + 0.02, e + 0.2], 0.08, MAT.BOIS, C.bois, 6)
      })
    if (i === nb) break
    for (const v of [-1.17, e - 0.16]) k.anneau(x, x + p, R + v - 0.12, R + v + 0.12, y - 0.01, y + 0.16, v < 0 ? MAT.BOIS : MAT.ENDUIT, v < 0 ? C.bois : clair, false, true)
    // deux pans de tuiles, leurs rives, la faîtière
    const [vi, vf, vm] = [-1.62, e + 0.38, -0.17]
    k.pan(x, x + p, [[vf, y - 0.02, MAT.UNI, nuancer(C.toitSombre, 0.8)], [vf, y + 0.08, MAT.TUILE, nuancer(C.toit, 0.9 + de(i, a0) * 0.14)], [vm, y + 0.86, MAT.UNI, C.toitSombre], [vm - 0.02, y + 0.86, MAT.TUILE, nuancer(C.toit, 0.86 + de(i, a0 + 1) * 0.14)]].slice(0, 3) as Point[])
    m.quad(k.point(x, R + vi, y + 0.08), k.point(x + p, R + vi, y + 0.08), k.point(x + p, R + vm, y + 0.86), k.point(x, R + vm, y + 0.86), MAT.TUILE, nuancer(C.toit, 0.86 + de(i, a0 + 1) * 0.14), x * R, 0)
    m.quad(k.point(x, R + vi, y - 0.02), k.point(x + p, R + vi, y - 0.02), k.point(x + p, R + vi, y + 0.08), k.point(x, R + vi, y + 0.08), MAT.UNI, nuancer(C.toitSombre, 0.8))
    m.quad(k.point(x + p, R + vi, y - 0.02), k.point(x, R + vi, y - 0.02), k.point(x, R + vm, y + 0.76), k.point(x + p, R + vm, y + 0.76), MAT.BOIS, C.boisSombre)
    m.quad(k.point(x, R + vf, y - 0.02), k.point(x + p, R + vf, y - 0.02), k.point(x + p, R + vm, y + 0.76), k.point(x, R + vm, y + 0.76), MAT.BOIS, C.boisSombre)
    m.poutre(k.point(x, R + vm, y + 0.88), k.point(x + p, R + vm, y + 0.88), 0.1, MAT.UNI, C.toitSombre, 7)
    // des antéfixes à la rive
    for (const f of [0.25, 0.75]) k.auMur(x + p * f, 0, () => m.sphere(0, y + 0.1, vf + 0.01, 0.075, MAT.ENDUIT, C.argile, 6, 0.1))
  }
  for (const s of [-1, 1])
    k.auMur(a0 + s * d, 0, () => {
      const q: [V3, V3, V3] = [[0, y + 0.06, e + 0.2], [0, y + 0.06, -1.45], [0, y + 0.76, -0.17]]
      m.quad(q[0], q[1], q[2], q[2], MAT.ENDUIT, t)
      m.quad(q[1], q[0], q[2], q[2], MAT.ENDUIT, t)
    })
}

/** parapet et merlons : le chef passe la tête par-dessus */
function creneler(k: Macon, i: number, t0: number): void {
  const { m, n } = k
  const { h, e } = k.plan
  const { clair, mat, t } = k.p
  const x = t0 + PASU / 2
  const couvert = abrite(k, x)
  if (n === 3) {
    if (!couvert) k.merlon(t0 + PASU * 0.4, 0.62, e - 0.3, e, h + 0.42, 0.42, 'chaperon', i)
    if (i % 5 === 2) k.auMur(x, 0, () => archere(k, 0, 1.75, e + 0.05))
    // les contreforts, talutés, un pan sur cinq ; une gargouille entre deux
    if (i % 5 === 0)
      k.auMur(x, 0, () => {
        m.boite(0, -0.9, e + 0.12, 0.72, h - 0.05, 0.5, mat, nuancer(t, 0.97))
        m.quad([-0.36, h - 0.95, e + 0.37], [0.36, h - 0.95, e + 0.37], [0.36, h - 0.55, e], [-0.36, h - 0.55, e], MAT.ENDUIT, clair)
        for (const s of [-1, 1]) m.quad(...((s > 0 ? [[0.36, h - 0.95, e + 0.37], [0.36, h - 0.95, e], [0.36, h - 0.55, e], [0.36, h - 0.55, e]] : [[-0.36, h - 0.95, e], [-0.36, h - 0.95, e + 0.37], [-0.36, h - 0.55, e], [-0.36, h - 0.55, e]]) as [V3, V3, V3, V3]), MAT.ENDUIT, clair)
        m.quad([-0.5, -0.9, e + 0.8], [0.5, -0.9, e + 0.8], [0.36, 1.1, e + 0.37], [-0.36, 1.1, e + 0.37], MAT.MOELLON, t)
        m.dePres(() => {
          const pente = (y: number) => (1.1 - y) / 2
          const f: Nappe = (u, y, v) => (y < 1.1 ? [u * (1 + pente(y) * 0.39), y, e + 0.37 + pente(y) * 0.43 + v] : [u, y, e + 0.37 + v])
          const c = pierreDe(k, t, x, -1)
          assises(m, f, -0.4, 0.4, [-0.2, 0.45, 1.1], { mat: MAT.ENDUIT, t: c, s: 0.07, large: [0.4, 0.9], g: i * 211 })
          const ys = lits(1.1, h - 0.95, 0.48, i)
          for (let j = 0; j < ys.length - 1; j++) {
            assises(m, f, -0.4, 0.4, [ys[j], ys[j + 1]], { mat: MAT.ENDUIT, t: c, s: 0.05, large: j % 2 ? [0.8, 0.9] : [0.36, 0.5], g: i * 213 + j * 7 })
            for (const s of [-1, 1]) bloc(m, (u, y, v) => [s * (0.36 + v), y, e + u], 0, 0.37, ys[j], ys[j + 1], 0.045, MAT.ENDUIT, c(0, ys[j], i * 215 + j + s) ?? t, i * 217 + j + s)
          }
        })
      })
    if (i % 5 === 3) k.auMur(x, 0, () => {
      m.poutre([0, h - 0.08, e - 0.05], [0, h - 0.14, e + 0.42], 0.07, MAT.ENDUIT, clair, 7, 0.055)
      m.poutre([0, h - 0.14, e + 0.38], [0, h - 0.14, e + 0.425], 0.035, MAT.UNI, C.noir, 6)
    })
    return
  }
  for (const f of [0.25, 0.75]) {
    k.merlon(t0 + PASU * f, 0.44, e - 0.24, e + 0.13, h + 0.42, 0.52, 'gradins', i * 2 + (f > 0.5 ? 1 : 0))
    k.auMur(t0 + PASU * f, 0, () => k.corbeau(0, 4.4, e - 0.1, 0.2, 0.2, 0.2, 1, nuancer(clair, 0.95)))
  }
  k.auMur(x, 0, () => {
    // la frise : un disque de bronze entre deux palmettes peintes
    const v = e - 0.1
    if (i % 2) k.disque(0, 4.17, v + 0.01, 0.12, i % 4 === 1 ? C.bronze : C.or)
    else for (let j = -2; j <= 2; j++) m.quad([-0.02 + j * 0.02, 4.06, v + 0.01], [0.02 + j * 0.02, 4.06, v + 0.01], [0.03 + j * 0.085, 4.3 - Math.abs(j) * 0.04, v + 0.01], [-0.03 + j * 0.085, 4.3 - Math.abs(j) * 0.04, v + 0.01], MAT.UNI, C.creme)
    m.dePres(() => friser(k, i, v))
    if (i % 6 === 2) archere(k, 0, 3.32, v, 0.55)
  })
  if (i % 12 === 4) k.auMur(x, 0, () => k.tenture(0, h + 0.36, e + 0.22, 0.72, 1.9, [P.rouge, BLEU][(i / 12) & 1], true))
}

/** la frise de près : chaque motif a sa main, sa pâleur, et quelques-uns sont tombés */
function friser(k: Macon, i: number, v: number): void {
  const { m } = k
  const c = nuancer(P.creme, 0.92 + de(i, 170) * 0.2)
  const fane = de(i, 171) < 0.14
  if (i % 2 === 0 && !fane) {
    if (i % 4) rosace(m, 0, 4.17, v + 0.012, 0.145, c, C.or, 8)
    else palmette(m, 0, 4.035, v + 0.012, 0.27, c)
  }
  // entre deux, un bouton de lotus ou une feuille, jamais au même pas
  for (const s of [-1, 1]) {
    const u = s * 0.31
    if (de(i * 2 + s, 172) < 0.12) continue
    if (i % 3) {
      bossage(m, u, 4.17, v + 0.006, 0.045, 1, i % 2 ? c : nuancer(C.or, 0.95), 8, i % 2 ? MAT.ENDUIT : MAT.BRONZE)
      for (const q of [-1, 1]) for (const w of [-0.5, 0.5]) m.quad([u + q * 0.05, 4.17 + w * 0.05, v + 0.008], [u + q * 0.14, 4.17 + w * 0.12, v + 0.008], [u + q * 0.15, 4.17 + w * 0.2, v + 0.008], [u + q * 0.05, 4.17 + w * 0.16, v + 0.008], MAT.ENDUIT, c)
    } else for (let j = 0; j < 3; j++) m.quad([u + (j - 1) * 0.055 - 0.022, 4.07, v + 0.008], [u + (j - 1) * 0.055 + 0.022, 4.07, v + 0.008], [u + (j - 1) * 0.055 + 0.022, 4.27 - Math.abs(j - 1) * 0.05, v + 0.008], [u + (j - 1) * 0.055 - 0.022, 4.27 - Math.abs(j - 1) * 0.05, v + 0.008], MAT.ENDUIT, j === 1 ? P.rouge : c)
  }
  // la peinture s'en va par plaques
  if (fane) k.tache(0.1, 4.16, 0.3, 0.13, () => v + 0.004, MAT.ENDUIT, nuancer(OCRE, 0.94), i + 900, 0.008)
  // un rang de perles sous la corniche
  for (let j = 0; j < 7; j++) {
    if (de(i * 7 + j, 173) < 0.07) continue
    // quatre facettes suffisent à une perle grosse comme le pouce
    const [u, y, z, r] = [-0.48 + j * 0.16, 4.45, v + 0.03, 0.042]
    const o = m.sommet([u, y, z + r], [0, 0, 1], P.creme, 0, 0, MAT.ENDUIT)
    for (const [a, b] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) m.sommet([u + a * r, y + b * r, z], [a * 0.8, b * 0.8, 0.5], nuancer(P.creme, 0.88), a, b, MAT.ENDUIT)
    for (let q = 0; q < 4; q++) m.idx.push(o, o + 1 + q, o + 1 + ((q + 1) % 4))
  }
}

function archere(k: Macon, x: number, y: number, z: number, haut = 1): void {
  const { m } = k
  if (k.n === 2) {
    // deux pierres debout, un linteau de chêne, un appui : on n'a pas de tailleur au bourg
    const f: Nappe = (u, v, e) => [x + u, y + v, z - 0.03 + e]
    for (const s of [-1, 1]) for (const [i, v] of [0, 0.42].entries()) m.dePres(() => bloc(m, f, s > 0 ? 0.06 : -0.25, s > 0 ? 0.25 : -0.06, v * haut * 1.15, (v + 0.42 + i * 0.1) * haut * 1.05, 0.085, MAT.PIERRE, champ(k.p.clair, Math.round(x * 9) + i * 3 + s), Math.round(y * 30) + i * 7 + s, 1.1))
    m.boite(x, y, z + 0.02, 0.13, haut, 0.03, MAT.UNI, C.noir)
    tronc(m, [x - 0.4, y + haut + 0.05, z + 0.02], [x + 0.39, y + haut + 0.07, z + 0.02], 0.085, Math.round(x * 9 + y * 20), { S: 8, J: 2, ecorce: Math.round(x * 9 + y * 20) % 2 ? 1 : 0, bouts: 3 })
    m.dePres(() => bloc(m, f, -0.34, 0.34, -0.17, 0, 0.12, MAT.PIERRE, champ(k.p.clair, 5), Math.round(y * 31), 1.1))
    return
  }
  m.boite(x, y - 0.06, z, 0.42, haut + 0.14, 0.05, MAT.ENDUIT, k.p.clair)
  m.boite(x, y, z + 0.02, 0.1, haut, 0.035, MAT.UNI, C.noir)
  m.boite(x, y - 0.12, z + 0.02, 0.54, 0.08, 0.12, MAT.ENDUIT, k.p.clair, true)
}

/** ce que les pierriers et les années ont laissé : lézardes, parements arrachés, reprises, étais */
function blesser(k: Macon, i: number, x: number, mal: number): void {
  const { m, n } = k
  const h = k.plan.h
  const { mat, t, clair, sombre } = k.p
  const v = (y: number) => face(n, y, i)
  k.auMur(x, 0, () => {
    const u = (de(i, 80) - 0.5) * 0.7
    if (de(i, 81) < 0.05 + mal * 0.75) k.fissure(u, 0.2 + de(i, 82) * h * 0.35, h * (0.35 + mal * 0.35), v, 0.012 + mal * 0.026, i)
    // le parement a sauté : on voit le blocage, et les pierres sont au pied
    if (de(i, 83) < mal * 0.55) {
      const y = 0.8 + de(i, 84) * (h - 1.7)
      const r = 0.28 + de(i, 85) * 0.4
      const fond = (y: number) => nu(n, y, i)
      k.tache(u, y, r * 1.25, r * 0.92, fond, mat, nuancer(t, 0.82), i, 0.012)
      k.tache(u, y, r * 1.1, r * 0.8, fond, MAT.ROCHE, nuancer(sombre, 0.62), i, 0.024)
      for (let j = 0; j < 7; j++) k.bloc(u + (de(i, 100 + j) - 0.5) * 1.3, 0.06 + de(i, 110 + j) * 0.12, v(0) + 0.1 + de(i, 120 + j) * 0.32, 0.09 + de(i, 130 + j) * 0.13, nuancer(t, 0.8 + de(i, 140 + j) * 0.25))
    } else if (de(i, 86) < 0.05 + mal * 0.2 && n !== 2) {
      // une reprise : la pierre neuve n'a pas la couleur de l'ancienne ; au niveau 4, c'est le vieux moellon qui sert
      const y = 0.7 + de(i, 87) * 1.3
      k.tache(u, y, 0.5, 0.36, (y) => nu(n, y, i), n >= 4 ? MAT.MOELLON : mat, nuancer(clair, 1.08), i + 40)
    }
    // un étai de bois où le mur menace
    if (mal > 0.3 && de(i, 88) < mal * 0.22) {
      const o = v(0) + 0.42
      for (const s of [-0.3, 0.3]) m.poutre([u + s, -0.05, o], [u + s, h * 0.62, v(h * 0.62) + 0.03], 0.075, MAT.BOIS, nuancer(C.boisClair, 0.95), 6)
      m.boite(u, h * 0.56, v(h * 0.6) + 0.04, 0.95, 0.24, 0.07, MAT.BOIS, C.boisClair, true)
      m.poutre([u - 0.42, h * 0.26, o - 0.15], [u + 0.42, h * 0.26, o - 0.15], 0.05, MAT.BOIS, C.bois, 5)
    }
  })
}

/** les lèvres d'une brèche : trois épaisseurs de mur, rompues à des hauteurs différentes */
function levre(k: Macon, t0: number): void {
  const { h, e } = k.plan
  const { mat, t, sombre } = k.p
  const nb = 5
  for (let j = 0; j < nb; j++) {
    const x0 = t0 + (PASU * j) / nb
    const gj = Math.max(0, presDe(k.breches, x0 + PASU / nb / 2))
    for (let q = 0; q < 4; q++) {
      const r0 = R - e + (2 * e * q) / 4
      const y = Math.min(h, h * (0.14 + (gj / LEVRE) * 0.8) + (de(t0 * 90 + j, q) - 0.5) * 1.1)
      const coeur = q === 1 || q === 2
      k.anneau(x0, x0 + PASU / nb, r0, r0 + (2 * e) / 4, -0.4, Math.max(0.3, y), coeur ? MAT.MOELLON : mat, nuancer(coeur ? nuancer(sombre, 0.75) : t, (0.72 + de(t0 * 50 + j, q + 9) * 0.25)), true)
      if (de(t0 * 70 + j, q) < 0.4) k.auMur(x0, 0, () => k.bloc(0, Math.max(0.3, y) + 0.08, r0 - R + e / 4, 0.16 + de(j, q) * 0.14, nuancer(t, 0.85)))
    }
  }
}

/** l'éboulis d'une brèche s'amasse contre les lèvres et laisse un passage au milieu */
function* ebouler(k: Macon, tours: number): Generator<void> {
  const { m, a, n, breches } = k
  const { mat, t } = k.p
  for (const b of breches) {
    if (!k.ici(b)) continue
    // le cône de terre et de plâtras qui porte les blocs
    const D = PAN + LEVRE
    const K = 22
    const L = 12
    // au pied des lèvres, le tas s'arrondit au lieu de finir en marche
    const portee = (u: number) => Math.max(0.35, Math.sqrt(Math.max(0, 1 - (u * 0.99) ** 2))) * 3.1
    const y = (u: number, v: number) => (0.06 + Math.max(0, Math.abs(u) - 0.3) * (n === 1 ? 0.5 : 1.35)) * Math.max(0, 1 - (Math.abs(v) / portee(u)) ** 1.6) + (de(Math.round(u * 40), Math.round(v * 9)) - 0.5) * 0.07 * (Math.abs(u) > 0.25 ? 1 : 0.3)
    const pt = (i: number, j: number): V3 => {
      const u = (i / K) * 2 - 1
      const v = ((j / L) * 2 - 1) * portee(u) * (0.94 + de(i, j ? 71 : 72) * 0.12)
      return k.point(b + u * D * 1.04, R + v * (n >= 3 && v > 0 ? 0.72 : 1), j === 0 || j === L || i === 0 || i === K ? -0.08 : y(u, v))
    }
    const c = n === 1 ? TERRE : nuancer(hex('#a08d6c'), 0.85)
    for (let i = 0; i < K; i++) for (let j = 0; j < L; j++) m.quad(pt(i + 1, j + 1), pt(i, j + 1), pt(i, j), pt(i + 1, j), n === 1 ? MAT.ENDUIT : MAT.ROCHE, nuancer(c, 0.94 + de(i, j) * 0.1))
    yield
    for (let i = 0; i < 130; i++) {
      if (i % 45 === 44) yield
      const u = (m.rnd() + m.rnd() - 1) * 1.05
      const loin = (m.rnd() + m.rnd() - 1) * (n >= 3 ? 2.2 : 3.4)
      const s = 0.12 + m.rnd() ** 2 * (n >= 4 ? 0.52 : 0.42)
      const [x, , z] = k.point(b + u * PAN * 1.25, R + loin, 0)
      const sol = Math.max(0, y(u, loin))
      if (n === 1) {
        if (i % 3 === 0) a.dans(x, 0.06 + sol, z, m.rnd() * 6, () => tronc(m, [-0.9, 0.06, 0], [0.75 + de(i, 73) * 0.4, 0.06 + m.rnd() * 0.35 * Math.abs(u), 0], 0.15, 9600 + i, { S: 7, J: 3, tors: 0.08, ecorce: de(i, 74) < 0.5 ? 1 : 0.4, casse: i % 2 === 0, pointe: i % 2 ? 0.3 : 0, bouts: 1, k: 0.7 + m.rnd() * 0.35 }))
      } else k.bloc(x, sol + m.rnd() * 0.3 * Math.abs(u) + s * 0.15, z, s, nuancer(n === 2 ? champ(t, i * 7 + 3) : t, (0.72 + m.rnd() * 0.32)))
    }
    for (const s of [-1, 1]) k.auMur(b + s * PAN * 0.72, 0, () => {
      // des poutres du chemin de ronde, à demi brûlées
      if (n > 2) m.poutre([0, 0.12, -1.7], [s * 0.5, 0.75, 0.7], 0.1, MAT.BOIS, C.noir, 6)
      else tronc(m, [0, 0.12, -1.7], [s * 0.5, 0.75, 0.7], 0.11, 9750 + s, { S: 7, J: 3, tors: 0.05, casse: true, t: hex('#4a3b2f') })
      if (n >= 2) m.poutre([s * 0.3, 0.2, -1.1], [-s * 0.5, 0.95, -0.2], 0.085, MAT.BOIS, nuancer(C.boisSombre, 0.8), 6)
    })
    k.auMur(b, 0, () => a.fumee(0.9, 0.8, -0.8, 0.5))
  }
  // d'une tour emportée avec le pan, il reste un chicot
  for (const x of [...TOUR_ANGLES.slice(0, tours), ...bastionsDe(n)]) {
    if (presDe(breches, x) >= 0.05 || n < 2 || !k.ici(x)) continue
    const b = breches.find((q) => ecart(q, x) - PAN < 0.05)!
    const s = Math.sign(sin(b - x)) || 1
    k.auMur(x, 0, () => {
      for (let i = 0; i < 5; i++) for (const z of [-1, 1.5]) m.boite(s * (0.7 + i * 0.36), -0.4, z, 0.36, 0.7 + i * 0.42 + de(i, x + z) * 0.5, 0.5, mat, nuancer(t, 0.75 + de(i, z) * 0.2))
      for (let i = 0; i < 5; i++) m.boite(s * 2.3, -0.4, -0.7 + i * 0.5, 0.45, 1.6 + de(i, x) * 1.1, 0.5, mat, nuancer(t, 0.75 + de(i, 5) * 0.2))
    })
  }
}

function vantauxArraches(k: Macon): void {
  k.auMur(0, 0, () => {
    for (const s of [-1, 1]) k.a.dans(s * 1.1, 0.25, -1.7 - s * 0.5, s * 0.6, () => {
      k.m.boite(0, 0, 0, 1.2, 0.12, 2.1, MAT.BOIS, C.boisSombre, true)
      for (const z of [-0.6, 0.6]) k.m.boite(0, 0.12, z, 1.2, 0.03, 0.12, MAT.BRONZE, C.bronze)
    })
  })
}

/** ce que la garnison garde sous la main, contre le parapet */
function garnir(k: Macon): void {
  const { plan, a, n } = k
  const z = [0, -0.37, 0.48, 0.63, 0.88][n]
  for (const g of plan.garnitures)
    if (k.ici(g.a)) k.auMur(g.a, plan.h, () => {
      if (g.quoi === 'brasero') a.brasero(0, z - 0.25, 0, 0.75)
      else if (g.quoi === 'pierres') k.pierres(0, 0, z - 0.24)
      else if (g.quoi === 'javelots') k.javelots(0, 0, z - 0.22)
      else if (g.quoi === 'marmite') k.marmite(0, 0, z - 0.34)
      else if (g.quoi === 'banc') k.banc(0, 0, z - 0.2)
      else if (g.quoi === 'cordes') k.cordes(-0.12, 0, z - 0.26)
      else if (g.quoi === 'cible') k.cible(0, 0, z - 0.08)
      else k.ratelier(0, 0, z)
    })
  if (n >= 3) for (const [i, g] of plan.garnitures.entries()) if (g.quoi === 'banc' && k.ici(g.a) && !abrite(k, g.a) && !enSaillant(k, g.a)) ombrelle(k, g.a, i)
  // entre deux postes, des boucliers pendus au parapet
  if (n >= 3)
    for (let i = 0; i < N; i += 3) {
      const x = i * PASU + PASU * 0.4
      if (!k.ici(x) || enSaillant(k, x) || dansTour(k, x, 0.5) || presDe(k.breches, x) < LEVRE + 0.03 || ecart(x, 0) < 0.2 || de(i, 90) > 0.4 || plan.garnitures.some((g) => ecart(g.a, x) * R < 0.9)) continue
      k.auMur(x, plan.h, () => k.bouclier(0, 0.34, (n === 3 ? 0.68 : 1.01) - 0.01, 0.28, -1, [P.rouge, P.bleu, P.ocre, P.creme][i % 4]))
    }
}

// ── les tours ───────────────────────────────────────────────────────────────

/** les chaînes d'angle, longues et courtes tour à tour ; vers la ville, elles s'arrêtent aux baies */
function chaine(k: Macon, w: number, y0: number, y1: number, ajoure: boolean): void {
  const q = w / 2 + 0.022
  for (let i = 0; i < 4; i++)
    k.a.dans(0, 0, 0, (i * PI) / 2, () => {
      for (const s of [-1, 1]) {
        // i = 0 : le front ; 2 : la ville ; à côté, seul l'angle du front est plein
        const pile = !ajoure || i === 0 ? 0.62 : i === 2 ? 0.52 : (i === 1) === s < 0 ? 0.62 : 0.33
        for (let y = y0, j = i % 2; y + 0.5 < y1; y += 0.52, j++) {
          const l = j % 2 ? pile : Math.min(pile, 0.36)
          const [x0, x1] = s > 0 ? [q - l, q] : [-q, -q + l]
          const c = nuancer(k.p.clair, 0.93 + de(i * 9 + j, s + w) * 0.12)
          k.m.quad([x0, y, q], [x1, y, q], [x1, y + 0.49, q], [x0, y + 0.49, q], MAT.ENDUIT, c)
          k.m.dePres(() => bloc(k.m, face2(q), s > 0 ? x0 : x0 - 0.05, s > 0 ? x1 + 0.05 : x1, y, y + 0.52, 0.055, MAT.ENDUIT, c, i * 41 + j * 5 + s))
        }
      }
    })
}

/** la plate-forme, sa trappe, son parapet et ce qui la couvre */
function plateforme(k: Macon, g: Guet): void {
  const { a, m, n } = k
  const { mat, t, clair } = k.p
  const h = k.plan.h
  const H = g.w / 2 + 0.15
  const bois = n <= 2
  const mp = bois ? MAT.BOIS : n === 3 ? mat : MAT.ENDUIT
  const tp = bois ? C.boisClair : clair
  // le plancher, moins la trappe où passe l'échelle
  const [x0, x1] = [g.eu - 0.36, g.eu + 0.36]
  const [z0, z1] = [g.v1 - 0.74 - g.vc, g.v1 - 0.02 - g.vc]
  const ep = n === 1 ? 0.1 : 0.22
  m.boite((x0 - H) / 2, g.y - ep, 0, x0 + H, ep, 2 * H, mp, tp, true)
  m.boite((x1 + H) / 2, g.y - ep, 0, H - x1, ep, 2 * H, mp, tp, true)
  m.boite(g.eu, g.y - ep, (z0 - H) / 2, 0.72, ep, z0 + H, mp, tp, true)
  m.boite(g.eu, g.y - ep, (z1 + H) / 2, 0.72, ep, H - z1, mp, tp, true)
  // le battant relevé contre le parapet
  a.dans(x1 + 0.04, g.y, (z0 + z1) / 2, 0, () => m.boite(0.03, 0, 0, 0.06, 0.62, 0.68, MAT.BOIS, C.bois))
  if (n === 1) {
    echelleDePerches(k, g.eu, z1 - 0.1, h, g.y + 0.66, 0)
    // les solives débordent, comme elles sont tombées de l'arbre
    for (let i = 0; i < 6; i++) {
      const x = -H + 0.2 + (i * (2 * H - 0.4)) / 5
      if (Math.abs(x - g.eu) > 0.42) tronc(m, [x, g.y - 0.19, -H - 0.16 - de(i, g.a) * 0.2], [x, g.y - 0.19, H + 0.16 + de(i, g.a + 1) * 0.2], 0.085, 7100 + i + Math.round(g.a * 40), { S: 7, J: 1, ecorce: 1, bouts: 3 })
    }
  } else k.echelle(g.eu, z1 - 0.1, h, g.y + 0.62)
  const jumelle = g.sorte === 'porte'
  const mm = n >= 4 ? MAT.ENDUIT : mat
  for (let i = 0; i < 4; i++)
    a.dans(0, g.y, 0, (i * PI) / 2, () => {
      if (n === 1) {
        // un garde-corps de rondins empilés, entrecroisés aux angles
        for (let j = 0; j < 4; j++) {
          const y = 0.09 + j * 0.165 + (i % 2) * 0.082
          const e = H + 0.12
          tronc(m, [-e - de(j, i + g.a) * 0.14, y, H - 0.04], [e + de(j, i + g.a + 3) * 0.14, y + (de(j, i) - 0.5) * 0.03, H - 0.04], 0.082, 7200 + j * 5 + i + Math.round(g.a * 60), { S: 7, J: 3, tors: 0.035, r2: 0.074, ecorce: de(j, i + g.a + 7) < 0.5 ? 1 : de(j, i + 2) * 0.6, bouts: 3 })
        }
        if (i === 0) for (const s of [-1, 1]) huit(m, s * 0.62, 0.3, H + 0.1, 0.5, 7300 + s + Math.round(g.a * 30))
        else if (i !== 2) k.bouclier(0.2, 0.34, H + 0.06, 0.32, 1, [P.rouge, P.ocre, P.bleu][i % 3], i + Math.round(g.a * 20))
        return
      }
      if (bois) {
        // des planches debout, inégales, qui descendent sous le plancher comme un hourd
        const nb = Math.round((2 * H) / 0.24)
        for (let j = 0; j < nb; j++) {
          const x = -H + ((j + 0.5) * 2 * H) / nb
          const q = de(j + i * 20, g.a * 5)
          const meurtriere = j % 5 === 2
          m.boite(x, -0.5 - q * 0.16, H - 0.05 + (de(j + i * 20, g.a + 2) - 0.5) * 0.03, (2 * H) / nb - 0.02, 1.24 + de(j + i * 20, g.a) * 0.18 - (meurtriere ? 0.22 : 0), 0.055, MAT.BOIS, nuancer(q < 0.3 ? P.boisGris : C.bois, 0.78 + de(j, i + g.a) * 0.36), true)
        }
        m.poutre([-H, 0.6, H - 0.12], [H, 0.6, H - 0.12], 0.05, MAT.BOIS, C.bois, 5)
        for (const [j, x] of [-g.w / 2 + 0.1, -0.5, 0.5, g.w / 2 - 0.1].entries()) {
          tronc(m, [x, -1.05, g.w / 2 - 0.05], [x, -0.26, H + 0.02], 0.068, 7400 + j + i * 7 + Math.round(g.a * 50), { S: 6, J: 2, tors: 0.04, ecorce: 0.4 })
          tronc(m, [x, -0.28, g.w / 2 - 0.3], [x, -0.26, H + 0.2 + de(j, i + g.a) * 0.12], 0.075, 7440 + j + i * 7, { S: 7, J: 1, ecorce: 0.6, bouts: 2 })
        }
        // une peau mouillée sur les planches : la poix brûlante y meurt
        if (i !== 2 && g.sorte !== 'porte') cuir(m, (de(i, g.a + 6) - 0.5) * 0.7, 0.72, H + 0.02, 0.92, 1.02, 7460 + i + Math.round(g.a * 30), 0.05)
        return
      }
      m.boite(0, 0, H - 0.13, 2 * H - 0.52, 0.4, 0.26, mm, n >= 4 ? OCRE : t)
      m.boite(H - 0.13, 0, H - 0.13, 0.26, 0.86, 0.26, mm, n >= 4 ? OCRE : t)
      if (n === 3) {
        for (const [x, w] of [[0, 0.62], [-(H - 0.44), 0.38], [H - 0.44, 0.38]]) {
          m.boite(x, 0.4, H - 0.13, w, 0.4, 0.26, mat, t)
          m.boite(x, 0.8, H - 0.13, w + 0.06, 0.07, 0.32, MAT.ENDUIT, clair, true)
        }
      } else {
        // merlons à gradins, coiffés de bleu
        for (const u of [-0.5, 0, 0.5]) {
          const x = u * (2 * H - 0.9)
          m.boite(x, 0.4, H - 0.13, 0.68, 0.27, 0.26, MAT.ENDUIT, OCRE)
          m.boite(x, 0.67, H - 0.13, 0.38, 0.27, 0.26, MAT.ENDUIT, nuancer(OCRE, 1.05))
          m.dePres(() => {
            m.boite(x, 0.655, H - 0.13, 0.74, 0.045, 0.31, MAT.ENDUIT, clair, true)
            m.boite(x, 0.925, H - 0.13, 0.44, 0.045, 0.31, MAT.ENDUIT, clair, true)
          })
        }
        // la corniche et sa frise de disques, juste sous le parapet
        m.boite(0, -0.06, H + 0.03, 2 * H + 0.14, 0.1, 0.12, MAT.ENDUIT, clair, true)
        m.boite(0, -0.78, g.w / 2 + 0.01, g.w + 0.03, 0.36, 0.04, MAT.ENDUIT, BLEU, true)
        for (const y of [-0.82, -0.42]) m.boite(0, y, g.w / 2 + 0.02, g.w + 0.05, 0.05, 0.06, MAT.ENDUIT, P.rouge, true)
        for (let j = -2; j <= 2; j++) k.disque((j * g.w) / 5.2, -0.6, g.w / 2 + 0.03, 0.125, j % 2 ? C.or : C.bronze)
        m.dePres(() => { for (let j = -2; j < 2; j++) rosace(m, ((j + 0.5) * g.w) / 5.2, -0.6, g.w / 2 + 0.034, 0.12, P.creme, C.or, 8) })
      }
      // des corbeaux portent le débord
      if (n === 3) for (let j = -2; j <= 2; j++) k.corbeau((j * g.w) / 4.6, -ep - 0.3, g.w / 2, 0.22, 0.3, 0.14, 1)
    })
  // aux quatre angles des tours de porte de Troie, des cornes de bronze
  if (n >= 4 && jumelle)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, z] = [sx * (H - 0.13), sz * (H - 0.13)]
      m.boite(x, g.y + 0.86, z, 0.36, 0.08, 0.36, MAT.ENDUIT, clair, true)
      m.poutre([x, g.y + 0.94, z], [x + sx * 0.1, g.y + 1.3, z + sz * 0.1], 0.12, MAT.BRONZE, C.bronze, 9, 0.07)
      m.poutre([x + sx * 0.1, g.y + 1.3, z + sz * 0.1], [x + sx * 0.04, g.y + 1.72, z + sz * 0.04], 0.07, MAT.BRONZE, C.or, 9, 0.008)
    }
  const c = g.sorte === 'bastion' ? BLEU : P.rouge
  if (g.toit !== null) {
    const q = g.toit
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, z] = [sx * (H - 0.13), sz * (H - 0.13)]
      if (bois) {
        tronc(m, [x, g.y - 0.5, z], [x * 0.98, q + 0.1, z * 0.98], 0.1, 7500 + sx * 2 + sz + Math.round(g.a * 70), { S: 7, J: 4, tors: 0.05, r2: 0.085, ecorce: 0.3 })
        lien(m, [x * 0.985, q - 0.02, z * 0.985], [0, 1, 0], 0.1, 4, 0.026, 8)
      }
      else {
        m.boite(x, g.y + 0.86, z, 0.36, 0.1, 0.36, MAT.ENDUIT, clair, true)
        if (n >= 4) m.poutre([x, g.y + 0.96, z], [x, q - 0.14, z], 0.14, MAT.MARBRE, P.marbre, 12, 0.115)
        else m.boite(x, g.y + 0.96, z, 0.26, q - g.y - 1.12, 0.26, MAT.ENDUIT, clair)
        m.boite(x, q - 0.16, z, 0.38, 0.16, 0.38, MAT.ENDUIT, n >= 4 ? clair : P.bleu, true)
      }
    }
    for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
      if (bois) tronc(m, [-H - 0.26, q + 0.09 + (i % 2) * 0.05, H - 0.13], [H + 0.24, q + 0.1 + (i % 2) * 0.05, H - 0.13], 0.095, 7520 + i + Math.round(g.a * 70), { S: 8, J: 3, ecorce: 0.4, bouts: 3 })
      else m.boite(0, q, H - 0.13, 2 * H + 0.1, 0.18, 0.24, n >= 4 ? MAT.ENDUIT : MAT.BOIS, n >= 4 ? clair : C.bois, true)
      for (const s of [-1, 1]) m.poutre([s * (H - 0.13), q - 0.5, H - 0.13], [s * (H - 0.62), q + 0.02, H - 0.13], 0.05, MAT.BOIS, C.boisSombre, 5)
      if (n >= 3) for (let j = -3; j <= 3; j++) m.boite((j * H) / 3.4, q + 0.1, H + 0.12, 0.1, 0.09, 0.42, MAT.BOIS, C.boisSombre, true)
    })
    if (bois) chaume(k, q + 0.14, 2 * H, n === 1 ? 1.2 : 1.7, n === 1 ? 0.4 : 0.55, g.a)
    else m.pavillon(0, q + 0.19, 0, 2 * H, 2 * H, n >= 4 ? 1.7 : 1.35, MAT.TUILE, nuancer(C.toit, 0.95), 0.4)
    const faite = q + (n === 1 ? 1.2 : n === 2 ? 1.7 : n === 3 ? 1.4 : 1.8)
    if (n >= 4) {
      m.tour(0, faite - 0.02, 0, [[0.16, 0], [0.09, 0.1], [0.2, 0.26], [0.2, 0.36], [0.06, 0.52], [0.02, 0.86]], 12, MAT.BRONZE, C.or)
      a.drapeau(0.02, faite + 0.4, 0, 1.6, c)
    } else a.drapeau(0, faite, 0, 1.6, c)
  } else a.drapeau(-(H - 0.13), g.y + 0.8, -(H - 0.13), jumelle && n >= 4 ? 3.1 : 2.3, c)
  // aux angles : pierres, javelots, feu
  const q = g.demi - 0.12
  k.pierres(-q, g.y, q, 0.95)
  k.javelots(-q, g.y, -q)
  if (n >= 3) a.brasero(q, -q, g.y, 0.7)
  else k.pierres(q, g.y, -q, 0.8)
}

/**
 * Un toit de chaume épais : quatre pans en cinq lits décalés, l'égout tranché à
 * la faucille mais jamais droit, des arêtiers roulés et tenus par des baguettes,
 * un bouchon de paille au sommet.
 */
function chaume(k: Macon, y: number, w: number, haut: number, deb: number, graine: number): void {
  const { m } = k
  const L = 5
  const S = 9
  const A = w / 2 + deb
  const r = (j: number) => A * (1 - (j / L) * 0.94)
  // la pente se creuse un peu en montant
  const Y = (j: number) => y - 0.12 + haut * (j / L) ** 1.12
  const ton = nuancer(meler(C.chaume, hex('#97917c'), 0.16 + de(graine * 3, 1) * 0.24), 1)
  for (let i = 0; i < 4; i++)
    k.a.dans(0, 0, 0, (i * PI) / 2, () => {
      const g = Math.round(graine * 50) + i * 90
      for (let j = 0; j < L; j++) {
        const [r0, r1] = [r(j) + 0.075, r(j + 1)]
        const n0: V3 = [0, 0.62, 0.78]
        const ep = j ? 0.1 : 0.24
        const base = m.n
        for (let s = 0; s <= S; s++) {
          const u = (s / S) * 2 - 1
          const bord = s === 0 || s === S
          const dent = bord ? 0.03 : (de(g + j * 13, s) - 0.3) * (j ? 0.1 : 0.16)
          const c = nuancer(ton, (0.74 + (j / L) * 0.16) * (0.86 + de(g + j * 7, s + 30) * 0.26))
          const x = u * r0
          const z = r0 + (bord ? 0 : (de(g + j * 3, s + 60) - 0.5) * 0.05)
          m.sommet([x * 0.985, Y(j) - ep - dent, z - 0.06], [0, -0.1, 1], nuancer(c, 0.5), x, 0, MAT.CHAUME)
          m.sommet([x, Y(j) + 0.05 - dent * 0.5, z], [0, 0.3, 0.95], nuancer(c, 0.92), x, ep, MAT.CHAUME)
          m.sommet([x * 0.99, Y(j) + 0.11, z - 0.05], n0, nuancer(c, 1.1), x, ep + 0.08, MAT.CHAUME)
          m.sommet([u * r1, Y(j + 1) + 0.07, r1], n0, nuancer(c, 0.9), u * r1, ep + Math.hypot(r0 - r1, Y(j + 1) - Y(j)), MAT.CHAUME)
        }
        for (let s = 0; s < S; s++) for (let q = 0; q < 3; q++) {
          const o = base + s * 4 + q
          m.idx.push(o, o + 4, o + 5, o, o + 5, o + 1)
        }
        // des brins échappent à chaque lit ; à l'égout, ils font la silhouette
        m.dePres(() => {
          const nb = j ? 9 : 26
          for (let s = 0; s < nb; s++) {
            const x = ((s + de(g + j, s + 90)) / nb * 2 - 1) * r0 * 0.97
            const l = (j ? 0.09 : 0.13) + de(g + j, s + 120) * 0.13
            const o = m.sommet([x - 0.022, Y(j) - ep * 0.7, r0 + 0.005], [0, 0.2, 1], nuancer(ton, 0.8), 0, 0, MAT.UNI)
            m.sommet([x + 0.022, Y(j) - ep * 0.7, r0 + 0.005], [0, 0.2, 1], nuancer(ton, 0.8), 0, 0, MAT.UNI)
            m.sommet([x + (de(g + j, s + 150) - 0.5) * 0.09, Y(j) - ep * 0.7 - l, r0 + 0.03], [0, 0.1, 1], nuancer(ton, 0.62 + de(g + j, s + 180) * 0.5), 0, 0, MAT.UNI)
            m.idx.push(o, o + 2, o + 1, o, o + 1, o + 2)
          }
        })
      }
      m.quad([A, y - 0.16, A], [-A, y - 0.16, A], [0, y + haut * 0.8, 0], [0, y + haut * 0.8, 0], MAT.BOIS, C.boisSombre)
      // l'arêtier : un boudin de paille, serré de baguettes en croix
      const ar = Array.from({ length: L + 1 }, (_, j): V3 => [r(j) + 0.02, Y(j) + 0.1, r(j) + 0.02])
      tube(m, ar, (u) => 0.115 - u * 0.03, MAT.CHAUME, nuancer(ton, 0.82), 6)
      for (let j = 1; j < L; j++) for (const s of [-1, 1]) {
        const [p, c] = [ar[j], 0.2]
        m.poutre([p[0] + s * c * 0.8, p[1] - s * 0.02 + 0.03, p[2] - s * c * 0.4], [p[0] - s * c * 0.4, p[1] + 0.06, p[2] + s * c * 0.8], 0.016, MAT.UNI, nuancer(C.bois, 0.9), 3)
      }
    })
  const f = y + haut - 0.14
  m.tour(0, f - 0.1, 0, [[0.27, 0], [0.22, 0.2], [0.13, 0.26], [0.21, 0.52], [0, 0.44]], 10, MAT.CHAUME, nuancer(ton, 0.92))
  lien(m, [0, f + 0.17, 0], [0, 1, 0], 0.135, 3, 0.024, 9)
  for (let i = 0; i < 9; i++) {
    const b = i * 0.698 + graine
    m.poutre([cos(b) * 0.06, f + 0.3, sin(b) * 0.06], [cos(b) * (0.2 + de(i, graine) * 0.12), f + 0.58 + de(i, graine + 1) * 0.16, sin(b) * (0.2 + de(i, graine) * 0.12)], 0.018, MAT.UNI, nuancer(ton, 0.8 + de(i, graine + 2) * 0.4), 3, 0.004)
  }
}

function dresser(k: Macon, g: Guet): void {
  const { a, m, n } = k
  const { mat, t, clair, sombre } = k.p
  const h = k.plan.h
  const w = g.w
  const [f0, f1] = [-w / 2, w / 2]
  const [z0, z1] = [g.v0 - g.vc, g.v1 - g.vc]
  const plafond = g.y - 0.22
  const mal = k.mal(g.a)
  const sale = 1 - mal * 0.22
  // au niveau 4, la pierre s'arrête à mi-hauteur : au-dessus, c'est l'enduit ocre
  const [mh, th] = n >= 4 ? [MAT.ENDUIT, nuancer(OCRE, sale)] : n === 2 ? [MAT.MOELLON, nuancer(t, sale)] : [mat, nuancer(t, sale)]
  const bas = n >= 3 ? -2.6 : -0.5
  const yp = n >= 4 ? 3.2 : h - 0.03
  if (n === 2) k.masse(0, bas, 0, w, h - 0.03 - bas, w, mat, nuancer(t, sale))
  else m.boite(0, bas, 0, w, h - 0.03 - bas, w, mat, nuancer(t, sale))
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      const q = w / 2
      // la porte laisse la place aux culées du pont, et rien ne déborde sur le passage
      const s = g.sorte === 'porte' ? (n >= 4 ? 0.2 : 0.14) : n >= 4 ? 0.55 : 0.3
      const yt = n >= 4 ? yp : 0.9
      // le fruit, en deux ou trois hauteurs pour que la patine y joue
      const J = n >= 4 ? 3 : 1
      for (let j = 0; j < J; j++) {
        const [ya, yb] = [j === 0 ? 0 : (yt * j) / J, (yt * (j + 1)) / J]
        const [da, db] = [s * (1 - ya / yt), s * (1 - yb / yt)]
        k.facette([[-q - da, ya, q + da], [q + da, ya, q + da], [q + db, yb, q + db], [-q - db, yb, q + db]], nuancer(n === 3 ? sombre : t, sale * (0.92 + j * 0.05)), n === 3 ? MAT.MOELLON : mat, n >= 4 ? 0.75 : 1)
      }
      m.quad([-q - s, bas, q + s], [q + s, bas, q + s], [q + s, 0, q + s], [-q - s, 0, q + s], mat, sombre, 0, bas)
      if (n >= 2) {
        // le fruit en vrais blocs ; aux flancs, seul l'angle du front sort de la muraille
        const g0: Nappe = (u, y, v) => { const c = s * (1 - y / yt); return [u * (1 + c / q), y, q + c + v] }
        const [r0, r1] = i % 2 === 0 ? [-q - 0.06, q + 0.06] : [q - Math.max(0.25, f1 - (k.plan.e - g.vc) - 0.3), q]
        const [ua, ub] = i === 1 ? [-r1, -r0] : [r0, r1]
        const c = pierreDe(k, n >= 4 ? meler(t, clair, 0.25) : nuancer(t, 0.92), g.a)
        const l = n >= 4 ? lits(-0.12, 3.18, 0.5, i + Math.round(g.a * 40)) : n === 2 ? lits(-0.12, 0.9, 0.36, i) : [-0.12, 0.42, 0.88]
        m.dePres(() => assises(m, g0, ua, ub, l, { mat: n === 2 ? MAT.PIERRE : MAT.ENDUIT, t: c, s: 0.08, large: n === 2 ? [0.36, 0.95] : [0.5, 1.25], g: i * 401 + Math.round(g.a * 97) * 13, double: n >= 4 ? 0.18 : 0 }))
      }
      if (n >= 4) m.boite(0, 3.18, q + 0.01, w + 0.16, 0.13, 0.16, MAT.ENDUIT, clair, true)
      if (n === 3) m.boite(0, 0.88, q + 0.01, w + 0.14, 0.13, 0.12, MAT.ENDUIT, clair, true)
    })
  if (n >= 4) m.boite(0, 3.25, 0, w + 0.012, h - 0.03 - 3.25, w + 0.012, MAT.ENDUIT, th)
  if (n === 2) k.masse(0, h - 0.03, (z1 + f1) / 2, w, plafond - h + 0.03, f1 - z1, mh, th)
  else m.boite(0, h - 0.03, (z1 + f1) / 2, w, plafond - h + 0.03, f1 - z1, mh, th)
  // vers la ville : une arche ouverte ; sur les côtés, les portes de la ronde
  const ri = Math.min(w / 2 - 0.55, 1.15)
  const ni = Math.min(h + 1.2, plafond - ri - 0.1)
  k.arche(ri, f0, f1, h - 0.03, ni, plafond, f0, z0, mh, th)
  m.boite(0, h, f0 + 0.1, 2 * ri, 0.42, 0.16, n === 2 ? MAT.BOIS : mh, n === 2 ? C.bois : clair)
  const rp = (z1 - z0) / 2 - 0.02
  for (const s of [-1, 1])
    a.dans(s * (w / 2 - 0.17), 0, (z0 + z1) / 2, (s * PI) / 2, () => k.arche(rp, -rp - 0.02, rp + 0.02, h - 0.03, Math.min(h + 1.2, plafond - rp - 0.08), plafond, -0.17, 0.17, mh, th, n < 4))
  if (n === 2) {
    appareiller(k, g, plafond)
  }
  if (n === 3) {
    chaine(k, w, 1.1, h - 0.1, false)
    chaine(k, w, h + 0.1, plafond - 0.3, true)
    m.boite(0, h - 0.05, f1 + 0.02, w + 0.1, 0.14, 0.1, MAT.ENDUIT, clair, true)
    // sous la plate-forme, une frise peinte
    if (g.y - h > 2.9) m.boite(0, plafond - 0.62, f1, w - 1.35, 0.24, 0.03, MAT.ENDUIT, P.bleu, true)
  }
  // le front : une archère, une fenêtre haute, une étoffe
  if (n < 4) archere(k, 0, h * 0.42, n === 2 ? f1 + 0.07 : f1, 0.9)
  else {
    for (const x of [-0.95, 0.95]) archere(k, x, h + 0.15, f1, 0.9)
    // des pilastres sur la superstructure, et une grande étoffe entre eux
    for (const x of [-1, 1]) m.boite(x * (w / 2 - 0.2), 3.3, f1, 0.4, plafond - 3.95, 0.1, MAT.ENDUIT, nuancer(OCRE, 1.06))
    if (g.y - h > 4) for (const x of [-0.75, 0.75]) a.fenetre(x, h + 2.1, f1 + 0.02, 0.44, 0.75, null)
  }
  if (n === 3 && g.y - h > 2.9) archere(k, 0, h + 1.2, f1, 0.9)
  if (n >= 3 && g.sorte !== 'bastion') k.tenture(0, g.y - (n >= 4 ? 0.95 : 0.98), f1 + 0.24, n >= 4 ? 0.95 : 0.85, n >= 4 ? 3.3 : 2.1, g.sorte === 'porte' ? P.rouge : BLEU, true)
  if (n >= 3) k.bouclier(-0.35, h + 1.35, z1, 0.32, -1, P.rouge)
  if (n >= 3) parerTour(k, g, plafond)
  // les blessures de la tour
  if (mal > 0) {
    for (let i = 0; i < 3; i++) if (de(i, g.a * 3) < mal) k.fissure((de(i, g.a) - 0.5) * w * 0.7, 0.9 + i * 0.9, 1.4, () => f1 + (n >= 4 ? 0.3 - i * 0.12 : 0.03), 0.016 + mal * 0.02, i + g.a * 10)
    if (mal > 0.4) k.tache((de(4, g.a) - 0.5) * w * 0.5, h + 0.4, 0.5, 0.4, () => f1 + 0.02, MAT.ROCHE, nuancer(sombre, 0.6), g.a * 10)
  }
  for (let i = 0; i < 4; i++) k.touffe((de(i, g.a + 2) - 0.5) * w, 0, f1 + (g.sorte === 'porte' ? 0.2 : 0.36), 0.2 + de(i, g.a) * 0.15, i + g.a * 100)
  plateforme(k, g)
  if (g.sorte === 'tour') k.nid(w * 0.34, g.y + 0.86, -w / 2 - 0.02, 0.75)
}

/**
 * La tour du bourg : des lits de pierre sèche entre des ceintures de chêne, de
 * gros blocs aux angles, une longue, une courte. Vers la ville et aux flancs, les
 * lits s'arrêtent aux baies de la ronde.
 */
function appareiller(k: Macon, g: Guet, plafond: number): void {
  const { a, m } = k
  const { h, e } = k.plan
  const { t, clair } = k.p
  const w = g.w
  const q = w / 2
  const s0 = Math.round(Math.abs(g.a) * 90) + (g.a < 0 ? 400 : 0)
  const ri = Math.min(q - 0.55, 1.15)
  // les ceintures : [hauteur], du pied au plancher
  const bois = [0.94, 1.92, h - 0.13, ...(plafond - h > 2 ? [h + 1.34] : []), plafond - 0.24]
  const ton = pierreDe(k, t, g.a)
  for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
    const f = caillasse((u, y, v) => [u, y, q + v], s0 + i * 5, 0.85)
    // aux flancs, en bas, seul ce qui sort de la muraille ; en haut, le front plein et deux trumeaux ailleurs
    const sort = q - Math.max(0.3, q - (e - g.vc))
    const bas: [number, number][] = i % 2 === 0 ? [[-q, q]] : i === 1 ? [[-q, -sort]] : [[sort, q]]
    const haut: [number, number][] = i === 0 ? [[-q, q]] : i === 2 ? [[-q, -ri - 0.42], [ri + 0.42, q]] : i === 1 ? [[-q, -q + 0.62]] : [[q - 0.62, q]]
    const large = (y: number) => (y < h ? bas : haut)
    let y = 0.86
    for (const [j, v] of bois.entries()) {
      const c = nuancer(aubier(s0 + i * 7 + j * 3), 0.78)
      // rien ne barre la baie de la ronde
      const plein = i === 0 || v < h
      if (v - y > 0.2) for (const [ua, ub] of large((y + v) / 2)) {
        const [la, lb] = [ua <= -q + 0.01, ub >= q - 0.01]
        const ys = lits(y + 0.01, v, 0.27, s0 + i * 13 + j)
        m.dePres(() => {
          for (let r = 0; r < ys.length - 1; r++) {
            // l'angle d'abord : de gros blocs, longs et courts tour à tour, qui mordent sur les deux faces
            const c = (r + i + j) % 2 ? 0.66 : 0.38
            const g0 = s0 * 3 + i * 211 + j * 37 + r * 5
            const l = Math.min(c, (ub - ua) * 0.6)
            if (la) bloc(m, f, ua - 0.05, ua + l, ys[r], ys[r + 1], 0.085, MAT.PIERRE, champ(clair, g0, ys[r]), g0, 1.25)
            if (lb) bloc(m, f, ub - l, ub + 0.05, ys[r], ys[r + 1], 0.085, MAT.PIERRE, champ(clair, g0 + 2, ys[r]), g0 + 2, 1.25)
            const [x0, x1] = [ua + (la ? l : 0), ub - (lb ? l : 0)]
            if (x1 - x0 > 0.12) assises(m, f, x0, x1, [ys[r], ys[r + 1]], { mat: MAT.PIERRE, t: ton, s: 0.065, large: [0.24, 0.62], g: g0 + 9 })
          }
        })
      }
      // la ceinture : une pièce par face, ses bouts croisent ceux des voisines
      if (plein) {
        m.boite(0, v, q - 0.012, w + 0.06, 0.15, 0.17, MAT.BOIS, c, true)
        if (v < plafond - 0.3) for (const o of [-1, 1]) if (i % 2 === 0) tronc(m, [o * (q + 0.02), v + 0.075, q - 0.3], [o * (q + 0.02), v + 0.075, q + 0.3 + de(s0 + j, i + o) * 0.12], 0.092, s0 * 3 + i * 5 + j * 11 + o, { S: 8, J: 1, tors: 0, ecorce: 1, bouts: 2 })
      }
      y = v + 0.15
    }
  })
  if (g.sorte === 'bastion') k.bouclier(0, h + 0.8, q + 0.1, 0.44, 1, P.bleu, s0)
  else huit(m, 0, h + 0.86, q + 0.12, 0.72, s0)
  // les tours de la porte montrent leurs couleurs ; les autres gardent un seul bouclier
  if (g.sorte === 'porte') for (const s of [-1, 1]) k.bouclier(s * 0.92, h + 0.72, q + 0.09, 0.36, 1, P.rouge, s0 + s)
  // vers les maisons : un linteau de chêne sur la baie, des rameaux, la corne d'appel
  a.dans(0, 0, 0, PI, () => {
    tronc(m, [-ri - 0.3, h + 0.46, q + 0.02], [ri + 0.32, h + 0.5, q + 0.02], 0.085, s0 + 71, { S: 8, J: 3, ecorce: 0.4, bouts: 3 })
    if (g.sorte === 'bastion') corne(m, ri + 0.06, h - 0.55, q + 0.14, 0.95)
    else if (g.sorte === 'tour') bucrane(m, 0, h - 0.62, q + 0.1, 0.56, hex('#d6cbb2'))
    for (let i = 0; i < 3; i++) m.dePres(() => k.touffe((de(i, s0) - 0.5) * w * 0.8, 0.5 + de(i, s0 + 1) * 1.6, q + 0.06, 0.13, i + s0 * 7, hex('#84864c')))
  })
}

/** ce que des générations de guetteurs ont ajouté à leur tour : bretèches, volets, poutres, reprises */
function parerTour(k: Macon, g: Guet, plafond: number): void {
  const { a, m, n } = k
  const h = k.plan.h
  const w = g.w
  const q = w / 2
  const gr = Math.round(g.a * 57)
  const vif = g.sorte === 'bastion' ? BLEU : P.rouge
  const libreHaut = g.y - h
  // la bretèche : une loge de planches au-dessus de la porte de ronde, qui bat le pied du mur voisin
  if (libreHaut > 3.8)
    for (const s of [-1, 1]) {
      // vers la porte, le passage est déjà couvert par sa chambre
      if (g.sorte === 'porte' && s === Math.sign(g.a)) continue
      a.dans(0, 0, 0, (s * PI) / 2, () => breteche(k, (s * (g.v0 + g.v1 - 2 * g.vc)) / -2, n >= 4 ? h + 2.28 : h + 2.16, q, gr + s))
    }
  if (n < 4) return
  const f = face2(q + 0.006)
  if (libreHaut > 4) for (const x of [-0.75, 0.75]) volets(m, x, h + 2.1, q + 0.04, 0.44, 0.75, vif, gr + x)
  for (let i = 0; i < 4; i++)
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      // un rang d'abouts de poutres sous la frise : le plancher de la plate-forme
      for (let j = 0; j < 6; j++) {
        const u = -q + 0.32 + (j * (w - 0.64)) / 5
        const c = de(gr + i * 7 + j, 3)
        m.boite(u, g.y - 1.02, q + 0.06 + c * 0.03, 0.12, 0.12, 0.12 + c * 0.06, MAT.BOIS, nuancer(C.bois, 0.7 + c * 0.4), true)
      }
      if (i % 2) return
      m.dePres(() => {
        for (let j = 0; j < 3; j++) {
          const d = gr + i * 11 + j
          const cote = j % 2 ? 1 : -1
          // l'enduit tient mieux au centre qu'aux arêtes
          const haut = 3.85 + j * 1.35 + de(d, 6) * 0.6
          const y = haut > plafond - 1.2 ? 4.1 : haut
          // le front a ses archères : on n'écaille pas la pierre
          if (de(d, 4) < 0.5 && (i > 0 || y < h - 0.42 || y > h + 1.5)) ecaille(m, f, cote * (q - 0.62 - de(d, 5) * 0.35), y, 0.3 + de(d, 7) * 0.26, 0.22 + de(d, 8) * 0.22, d, OCRE)
        }
        for (const y of [4.4, 6.2]) for (const x of [-q + 0.3, q - 0.3]) if (y < plafond - 1) boulin(m, f, x, y)
      })
    })
}

/** une loge de bois en saillie, son plancher percé, son auvent de tuiles, une fente par où tirer */
function breteche(k: Macon, x: number, y: number, z: number, g: number): void {
  const { m, a } = k
  const [W, H, D] = [1.36, 0.98, 0.52]
  a.dans(x, y, z, 0, () => {
    for (const s of [-1, 1]) {
      m.poutre([s * 0.54, -0.52, 0], [s * 0.54, -0.04, D - 0.06], 0.045, MAT.BOIS, C.boisSombre, 6)
      m.boite(s * 0.54, -0.09, D / 2, 0.11, 0.11, D + 0.16, MAT.BOIS, C.bois, true)
    }
    for (let j = 0; j < 4; j++) if (j !== 2) m.boite(0, 0.02, 0.07 + j * 0.14, W, 0.035, 0.125, MAT.BOIS, C.boisClair, true)
    const nb = 9
    for (let j = 0; j < nb; j++) {
      const c = nuancer(de(g, j) < 0.35 ? P.boisGris : C.bois, 0.78 + de(g, j + 20) * 0.36)
      const u = -W / 2 + ((j + 0.5) * W) / nb
      const fente = j === 2 || j === 6
      const bas = -0.1 - de(g, j + 40) * 0.08
      m.boite(u, bas, D, W / nb - 0.012, (fente ? 0.36 : H) - bas, 0.04, MAT.BOIS, c, true)
      if (fente) m.boite(u, 0.72, D, W / nb - 0.012, H - 0.72, 0.04, MAT.BOIS, c, true)
    }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) m.boite((s * W) / 2, -0.06 - de(g, j + 60) * 0.05, 0.09 + j * 0.17, 0.04, H + 0.08, 0.16, MAT.BOIS, nuancer(C.bois, 0.75 + de(g, j + 63 + s) * 0.35), true)
    for (const v of [0.24, 0.82]) m.boite(0, v, D + 0.03, W + 0.05, 0.06, 0.03, MAT.BOIS, C.boisSombre, true)
    // l'auvent : trois bardeaux de large, ou des tuiles en cité
    const [y0, y1] = [H - 0.02, H + 0.34]
    m.quad([-W / 2 - 0.14, y0, D + 0.2], [W / 2 + 0.14, y0, D + 0.2], [W / 2 + 0.14, y1, 0], [-W / 2 - 0.14, y1, 0], MAT.TUILE, nuancer(C.toit, 0.9 + de(g, 70) * 0.15))
    m.quad([W / 2 + 0.14, y0 - 0.06, D + 0.2], [-W / 2 - 0.14, y0 - 0.06, D + 0.2], [-W / 2 - 0.14, y1 - 0.06, 0], [W / 2 + 0.14, y1 - 0.06, 0], MAT.BOIS, C.boisSombre)
    m.quad([-W / 2 - 0.14, y0 - 0.06, D + 0.2], [W / 2 + 0.14, y0 - 0.06, D + 0.2], [W / 2 + 0.14, y0, D + 0.2], [-W / 2 - 0.14, y0, D + 0.2], MAT.UNI, C.toitSombre)
    for (const s of [-1, 1]) m.poutre([s * (W / 2 + 0.13), y0 - 0.02, D + 0.2], [s * (W / 2 + 0.13), y1 - 0.01, 0], 0.035, MAT.BOIS, C.bois, 5)
  })
}

// ── la douve maçonnée ───────────────────────────────────────────────────────

const HALAGE = hex('#8f8159')
/** l'escarpe et la contrescarpe : deux murs qui tiennent les berges, coiffés d'une margelle */
function* douve(k: Macon): Generator<void> {
  const { m, n } = k
  const { t, clair, sombre } = k.p
  const [A, B] = [DOUVE[0] + 0.3 - R, DOUVE[1] - 0.35 - R]
  for (let i = 0; i < N; i++) {
    const [t0, t1] = [i * PASU, (i + 1) * PASU]
    // le pont a ses propres culées
    if (ecart((t0 + t1) / 2, 0) < 2.1 / R || !k.ici((t0 + t1) / 2)) continue
    if (i % 4 === 0) yield
    const vase = nuancer(sombre, 0.62)
    const c = nuancer(clair, 0.86 + de(i, 95) * 0.14)
    k.pan(t0, t1, [[A + 0.12, -2.3, MAT.MOELLON, vase], [A + 0.05, -0.72, n >= 4 ? MAT.PIERRE : MAT.MOELLON, t], [A, -0.16, MAT.ENDUIT, c], [A + 0.07, -0.13, MAT.ENDUIT, c], [A + 0.07, 0.03, MAT.ENDUIT, c], [A - 0.42, 0.03, MAT.ENDUIT, c], [A - 0.42, -0.2]])
    k.pan(t0, t1, [[B + 0.44, -0.3, MAT.ENDUIT, c], [B + 0.44, 0.04, MAT.ENDUIT, c], [B - 0.07, 0.04, MAT.ENDUIT, c], [B - 0.07, -0.12, MAT.ENDUIT, c], [B, -0.15, n >= 4 ? MAT.PIERRE : MAT.MOELLON, t], [B - 0.05, -0.72, MAT.MOELLON, vase], [B - 0.12, -2.3]])
    // le chemin de halage : sans lui on verrait l'eau entre l'herbe et la margelle
    k.pan(t0, t1, [[B + 1.12, -0.06, MAT.ROCHE, HALAGE], [B + 0.98, 0.012, MAT.ROCHE, nuancer(HALAGE, 0.94 + de(i, 102) * 0.1)], [B + 0.42, 0.004]])
    k.auMur((t0 + t1) / 2, 0, () => {
      // joints de margelle, herbes du bord, roseaux au ras de l'eau
      if (de(i, 96) < 0.5) k.touffe((de(i, 97) - 0.5) * 0.9, 0.02, A - 0.42, 0.2, i + 40)
      if (de(i, 98) < 0.45) k.touffe((de(i, 99) - 0.5) * 0.9, 0.02, B + 0.46, 0.22 + de(i, 100) * 0.15, i + 70)
      if (de(i, 101) < 0.3) k.touffe(0, -0.88, B - 0.2, 0.5, i + 170, hex('#6b7440'))
      berge(k, i, A, B)
      if (n >= 4 && i % 6 === 3) {
        // une borne : on y attache la barque et l'âne
        taille(m, 0, 0.03, B + 0.2, 0.3, 0.4, 0.3, MAT.ENDUIT, nuancer(clair, 0.96), i, 0.03, [0, 1, 2, 3])
        taille(m, 0, 0.41, B + 0.2, 0.38, 0.08, 0.38, MAT.ENDUIT, clair, i + 1, 0.022, [0, 1, 2, 3])
        for (let q = 0; q < 4; q++) k.a.dans(0, 0, B + 0.2, (q * PI) / 2, () => m.quad([-0.18, 0.48, 0.18], [0.18, 0.48, 0.18], [0, 0.6, 0], [0, 0.6, 0], MAT.ENDUIT, clair))
      }
      // un déversoir de la ville
      if (i % 30 === 11) {
        m.poutre([0, -0.45, A - 0.1], [0, -0.45, A + 0.09], 0.24, MAT.ENDUIT, clair, 12)
        m.poutre([0, -0.45, A + 0.085], [0, -0.45, A + 0.1], 0.17, MAT.UNI, C.noir, 12)
      }
    })
  }
}

/** le bord de l'eau : des dalles dépareillées, une vase où poussent joncs et massettes, un figuier dans un joint */
function berge(k: Macon, i: number, A: number, B: number): void {
  const { m } = k
  const { clair } = k.p
  const q = PASU * (R + 4)
  m.dePres(() => {
    for (const [v0, v1, y, s] of [[A - 0.46, A + 0.1, 0.022, 0], [B - 0.1, B + 0.48, 0.034, 5]]) {
      const f: Nappe = (u, v, e) => [u, y + e - (de(i, 180 + s) < 0.16 ? 0.02 : 0), v]
      const c = -q / 2 + q * (0.36 + de(i, 181 + s) * 0.3)
      for (const [u0, u1] of [[-q / 2 - 0.01, c], [c, q / 2 + 0.01]]) if (de(i + u0 * 3, 182 + s) > 0.05) bloc(m, f, u0, u1, v0 - de(i + u0, 183) * 0.05, v1 + de(i + u0, 184) * 0.05, 0.045 + de(i + u0, 185) * 0.02, MAT.ENDUIT, veine(clair, i * 9 + s + Math.round(u0 * 5)), i * 9 + s + Math.round(u0 * 5), 1)
    }
  })
  // la vase s'est déposée en langues au pied des murs
  for (const [z, s] of [[A + 0.05, 1], [B - 0.05, -1]] as const) {
    const l = (j: number) => Math.max(0, 0.16 + sin((i + j) * 0.83 + s) * 0.2 + sin((i + j) * 2.1 + s * 2) * 0.12)
    const [l0, l1] = [l(1), l(0)]
    if (l0 + l1 < 0.02) continue
    // là où la langue s'amincit, elle passe sous l'eau au lieu de finir en marche
    const cote = (v: number, q: number) => Y_DOUVE - 0.14 + Math.min(1, v / 0.22) * [0.3, 0.21, 0][q]
    const rang = (u: number, v: number, k: number): V3 => [u, cote(v, k), z + s * [0, v * 0.55 + 0.04, v + 0.22][k]]
    const vase = nuancer(hex('#5f5236'), 0.85 + de(i, 186) * 0.15)
    for (let k = 0; k < 2; k++) {
      const p: [V3, V3, V3, V3] = [rang(-q / 2, l0, k + 1), rang(q / 2, l1, k + 1), rang(q / 2, l1, k), rang(-q / 2, l0, k)]
      m.quad(...(s > 0 ? p : ([p[1], p[0], p[3], p[2]] as typeof p)), MAT.ROCHE, nuancer(vase, k ? 0.72 : 1))
    }
    if (l0 + l1 > 0.34 && de(i, 187 + s) < 0.46) roseaux(k, (de(i, 188) - 0.5) * 0.5, z + s * (l0 + l1) * 0.3, i * 5 + s)
  }
  if (de(i, 189) < 0.075) figuier(k, 0.1, -0.25, A + 0.02, i)
}
/** joncs et massettes, les pieds dans l'eau */
export function roseaux(k: Macon, x: number, z: number, g: number): void {
  const { m } = k
  const y = Y_DOUVE - 0.08
  const feuille = (i: number) => {
    const b = de(g, i) * 6.28
    const h = 0.62 + de(g, i + 20) * 0.6
    const [ox, oz] = [x + cos(b) * 0.13, z + sin(b) * 0.1]
    const pli = 0.1 + de(g, i + 40) * 0.26
    const c = nuancer(meler(hex('#66783a'), hex('#a39a55'), de(g, i + 60) ** 2), 0.7 + de(g, i + 80) * 0.45)
    const [dx, dz] = [-sin(b) * 0.018, cos(b) * 0.018]
    const n: V3 = [cos(b) * 0.4, 0.55, sin(b) * 0.4 + 0.3]
    const s = m.sommet([ox - dx, y, oz - dz], n, nuancer(c, 0.5), 0, 0, MAT.UNI)
    m.sommet([ox + dx, y, oz + dz], n, nuancer(c, 0.5), 0, 0, MAT.UNI)
    m.sommet([ox + cos(b) * pli * 0.35 - dx, y + h * 0.62, oz + sin(b) * pli * 0.35 - dz], n, c, 0, 0, MAT.UNI)
    m.sommet([ox + cos(b) * pli * 0.35 + dx, y + h * 0.62, oz + sin(b) * pli * 0.35 + dz], n, c, 0, 0, MAT.UNI)
    m.sommet([ox + cos(b) * pli, y + h, oz + sin(b) * pli], n, nuancer(c, 1.2), 0, 0, MAT.UNI)
    m.idx.push(s, s + 1, s + 3, s, s + 3, s + 2, s + 2, s + 3, s + 4)
  }
  for (let i = 0; i < 6; i++) feuille(i)
  m.dePres(() => {
    for (let i = 6; i < 13; i++) feuille(i)
    for (let i = 0; i < 2 + (g % 2); i++) {
      const [ox, oz] = [x + (de(g, i + 100) - 0.5) * 0.24, z + (de(g, i + 103) - 0.5) * 0.18]
      const h = 0.85 + de(g, i + 106) * 0.4
      const d = (de(g, i + 109) - 0.5) * 0.14
      k.perche([ox, y, oz], [ox + d, y + h, oz], 0.009, hex('#8b8c4c'), 3, MAT.UNI)
      m.poutre([ox + d, y + h - 0.02, oz], [ox + d * 1.12, y + h + 0.17, oz], 0.028, MAT.UNI, hex('#5c3d24'), 6, 0.024)
      k.perche([ox + d * 1.12, y + h + 0.16, oz], [ox + d * 1.2, y + h + 0.26, oz], 0.006, hex('#a8a062'), 3, MAT.UNI)
    }
  })
}
/** un figuier sauvage : la graine a pris dans un joint, la racine a poussé la pierre */
export function figuier(k: Macon, x: number, y: number, z: number, g: number, grand = 1): void {
  const { m } = k
  const ecorce = hex('#948672')
  for (let b = 0; b < 4; b++) {
    const v = b / 1.5 - 1
    const p: V3[] = [[x, y, z - 0.04], [x + v * 0.18 * grand, y + (0.08 + de(g, b) * 0.1) * grand, z + 0.2 * grand], [x + v * 0.42 * grand, y + (0.34 + de(g, b + 4) * 0.24) * grand, z + (0.26 + de(g, b + 8) * 0.12) * grand]]
    m.dePres(() => brin(m, p, (t) => 0.034 * grand * (1 - t * 0.7), 5, MAT.BOIS, ecorce, 3))
    for (let i = 0; i < 8; i++) {
      const t = 0.35 + (i / 8) * 0.75
      const q = [0, 1, 2].map((j) => p[1][j] + (p[2][j] - p[1][j]) * t + (de(g * 3 + b, i * 3 + j + 30) - 0.5) * 0.3 * grand) as unknown as V3
      const w = de(g + b, i + 90) * 6.28
      feuilleFiguier(m, q, [cos(w), 0.15 - de(g, i) * 0.5, sin(w) * 0.6 + 0.2], [0, 1, 0.5], (0.11 + de(g, i + b * 9) * 0.06) * grand, meler(hex('#587233'), hex('#86974a'), de(g + b, i + 70)))
    }
  }
}

// ── la porte ────────────────────────────────────────────────────────────────

/** les gonds de la grande porte : demi-baie, naissance de l'arc, retrait depuis l'axe du mur */
export const baieDe = (n: number): { r: number; ys: number; z: number; voute: boolean } =>
  n === 1 ? { r: 1.36, ys: RONDE[1] - 0.42, z: -0.35, voute: false } : { r: 1.4, ys: RONDE[n] - 1.75, z: (n === 2 ? 1.1 : 1.25) - 0.5, voute: true }
/** ouverts, les vantaux se rangent contre les murs du passage */
export const OUVERT = 1.52

function vantaux(k: Macon, barree: boolean): void {
  const { r, ys, z } = baieDe(k.n)
  // un vantail a deux faces pareilles : retourné, il sert de l'autre côté
  for (const s of [-1, 1]) k.a.dans(s * (r + 0.04), 0.04, z, (s < 0 ? PI : 0) + (barree ? 0 : -s * OUVERT), () => vantail(k.m, k.n))
  if (barree) k.m.boite(0, ys * 0.5 + 0.04, z - 0.17, r * 1.9, 0.16, 0.14, MAT.BOIS, C.boisSombre, true)
}

/**
 * Un vantail de planches ferrées, le gond à l'origine et les planches vers -x ;
 * sa tête suit la voûte. `mal` : de 0 à 1, ce que le bélier en a déjà fendu.
 */
export function vantail(m: Maillage, n: number, mal = 0, baie = baieDe(n), autre = false): void {
  const tire = (i: number, g: number) => de(i + (autre ? 37 : 0), g)
  const { r, ys, voute } = baie
  const NB = 5
  const l = r / NB
  const haut = (x: number) => ys + (voute ? Math.sqrt(Math.max(0, r * r - x * x)) : 0)
  for (let i = 0; i < NB; i++) {
    const x = r - (i + 0.5) * l
    const [ya, yb] = [haut(x + l / 2), haut(x - l / 2)]
    const [p, q] = [-(i * l + 0.04), -((i + 1) * l + 0.04)]
    const c = nuancer(n >= 4 ? hex('#7a5836') : C.bois, 0.86 + de(i, 4) * 0.24)
    // le bélier frappe au joint, à hauteur de ceinture : les planches y éclatent d'abord
    const pres = mal * 1.2 - (NB - 1 - i) * 0.24 + (tire(i, 41) - 0.5) * 0.3
    const rompu = mal > 0.3 && pres > 0.28
    const planche = (g: number, d: number, bg: number, bd: number, hg: number, hd: number) => {
      for (const z of [0.06, -0.06]) {
        const f: [V3, V3, V3, V3] = [[g, bg, z], [d, bd, z], [d, hd, z], [g, hg, z]]
        m.quad(...(z < 0 ? f : ([f[1], f[0], f[3], f[2]] as typeof f)), MAT.BOIS, c, i, 0)
      }
      m.quad([g, hg, 0.06], [g, hg, -0.06], [d, hd, -0.06], [d, hd, 0.06], MAT.BOIS, C.boisSombre)
      m.quad([g, bg, -0.06], [g, bg, 0.06], [d, bd, 0.06], [d, bd, -0.06], MAT.BOIS, C.boisSombre)
      for (const [e, b, h] of [[g, bg, hg], [d, bd, hd]]) {
        m.quad([e, b, 0.06], [e, b, -0.06], [e, h, -0.06], [e, h, 0.06], MAT.BOIS, C.boisSombre)
        m.quad([e, b, -0.06], [e, b, 0.06], [e, h, 0.06], [e, h, -0.06], MAT.BOIS, C.boisSombre)
      }
    }
    if (!rompu) {
      if (n === 1) {
        // au hameau, un vantail est une palissade couchée sur ses gonds : des perches entières, appointées
        const x = (p + q) / 2
        m.dans(x, 0, 0, 0, () => {
          tronc(m, [0, 0, 0], [(de(i, 47) - 0.5) * 0.03, ya - 0.02 + de(i, 48) * 0.12, 0], l * 0.5, 9500 + i, { S: 8, J: 3, tors: 0.012, ecorce: de(i, 49) < 0.5 ? 0.35 + de(i, 50) * 0.4 : 0, pointe: 0.2 })
        })
      } else planche(p, q, 0, 0, ya, yb)
      if (mal > 0 && tire(i, 44) < mal * 1.4) {
        // une fente noire court le long du fil
        const u = (p + q) / 2 + (de(i, 45) - 0.5) * l * 0.5
        for (const z of [0.064, -0.064]) m.boite(u, 0.3 + de(i, 46) * 0.4, z, 0.022 + mal * 0.02, 0.8 + mal * 0.5, 0.006, MAT.UNI, C.noir, true)
      }
      continue
    }
    // chaque planche se fend en lattes debout, rompues chacune à sa hauteur et finies en écharde
    const NL = 3
    const centre = 1.12 + (tire(i, 42) - 0.5) * 0.5
    for (let w = 0; w < NL; w++) {
      const g = i * 5 + w
      const [a, b] = [p + ((q - p) * w) / NL, p + ((q - p) * (w + 1)) / NL]
      const [ha, hb] = [ya + ((yb - ya) * w) / NL, ya + ((yb - ya) * (w + 1)) / NL]
      // une latte sur six a tenu, une autre est partie jusqu'à la traverse
      const sort = tire(g, 43)
      if (sort < 0.16 && mal < 0.9) {
        planche(a, b, 0, 0, ha, hb)
        continue
      }
      const bas = Math.max(0.12, sort > 0.86 ? 0.2 : centre - pres * (0.15 + tire(g, 44) * 0.75))
      const top = Math.min(ha - 0.3, centre + 0.08 + pres * (0.12 + tire(g, 45) * 1.05))
      const pointe = (y: number, sens: number, l: number) => {
        // l'écharde : elle s'effile d'un seul côté de la latte
        const [u, v] = tire(g, 46 + sens) < 0.5 ? [a, a + (b - a) * 0.55] : [b, b + (a - b) * 0.55]
        for (const z of [0.05, -0.05]) for (const f of [[[u, y, z], [v, y, z], [u, y + sens * l, z * 0.3], [u, y + sens * l, z * 0.3]], [[v, y, z], [u, y, z], [u, y + sens * l, z * 0.3], [u, y + sens * l, z * 0.3]]] as [V3, V3, V3, V3][]) m.quad(...f, MAT.BOIS, nuancer(C.boisClair, 0.95), g, 0)
      }
      planche(a, b, 0, 0, bas, bas)
      pointe(bas, 1, 0.08 + tire(g, 48) ** 2 * 0.42)
      planche(a, b, top, top, ha, hb)
      pointe(top, -1, 0.06 + tire(g, 49) ** 2 * 0.36)
    }
  }
  // pentures, clous et anneau, des deux côtés
  const fer = n >= 4 ? C.or : n === 3 ? C.bronze : n === 2 ? hex('#4a4038') : C.chaume
  const mf = n >= 3 ? MAT.BRONZE : n === 2 ? MAT.UNI : MAT.CHAUME
  for (const z of [0.075, -0.075]) {
    const f = Math.sign(z) * 0.02
    for (const y of n >= 4 ? [0.3, ys * 0.42, ys * 0.76, ys + 0.1] : [0.35, ys * 0.62, ys - 0.1]) {
      // une ferrure arrachée ne tient plus que par le gond
      const tient = y > 0.5 && y < 1.6 && mal > 0.6 ? 0.55 : 1
      if (n === 1) {
        // deux traverses, liées à chaque perche
        const s = Math.sign(z) as 1 | -1
        if (z > 0) m.dans(0, 0, 0, 0, () => tronc(m, [0.02, y + 0.05, 0.15], [-r * (0.1 + 0.88 * tient), y + 0.05 + (de(Math.round(y * 9), 51) - 0.5) * 0.08, 0.15], 0.048, 9520 + Math.round(y * 10), { S: 6, J: 2, tors: 0.02, ecorce: 1, bouts: 3 }))
        if (tient === 1) for (let i = 0; i < NB; i++) m.dans(-((i + 0.5) * l + 0.04), y + 0.05, 0, s > 0 ? 0 : PI, () => croix(m, 0, 0, 0.13, 0.085, s > 0 ? 0.09 : 0.02))
        continue
      }
      m.boite(-r * (0.02 + 0.44 * tient), y, z, r * 0.88 * tient, 0.1, 0.035, mf, fer, true)
      const s = z > 0 ? 1 : -1
      for (let i = 0; i < 4 * tient; i++) bossage(m, -(0.18 + (i * r) / 4.6), y + 0.05, z + f * 0.8, 0.042, s, fer, 8, mf)
      // la penture finit en deux volutes, forgées dans la même barre
      if (n >= 2 && tient === 1) for (const o of [-1, 1]) {
        const p: V3[] = [[-r * 0.86, y + 0.05, z + f * 0.7], [-r * 0.93, y + 0.05 + o * 0.05, z + f * 0.7], [-r * 0.9, y + 0.05 + o * 0.13, z + f * 0.7], [-r * 0.82, y + 0.05 + o * 0.12, z + f * 0.7], [-r * 0.84, y + 0.05 + o * 0.08, z + f * 0.7]]
        brin(m, p, (t) => 0.02 * (1 - t * 0.4), 5, mf, fer, 3)
      }
    }
    const s = z > 0 ? 1 : -1
    // de gros clous rivent les planches entre les pentures, en quinconce
    if (n >= 2) for (let i = 0; i < NB; i++) for (let j = 0; j < 3; j++) {
      const y = ys * (0.2 + j * 0.31) + (i % 2) * 0.12
      if (mal > 0.3 && y > 0.5 && y < 1.7) continue
      bossage(m, -((i + 0.5) * l + 0.04), y, z - s * 0.013, 0.026, s, nuancer(fer, 0.85), 6, mf)
    }
    // au niveau 4, chaque vantail porte un grand disque de bronze
    if (n >= 4 && mal < 0.6) {
      bossage(m, -r * 0.5, ys * 0.6 + 0.1, z, 0.31, s, C.bronze, 26)
      for (let i = 0; i < 8; i++) bossage(m, -r * 0.5 + cos(i * 0.785) * 0.2, ys * 0.6 + 0.1 + sin(i * 0.785) * 0.2, z + s * 0.028, 0.028, s, C.or, 6)
    }
    if (mal < 0.6) {
      // le heurtoir : une platine, un anneau
      bossage(m, -(r - 0.2), ys * 0.42 + 0.1, z, 0.06, s, fer, 10, mf)
      const p: V3[] = Array.from({ length: 9 }, (_, i): V3 => [-(r - 0.2) + sin((i / 8) * 2 * PI) * 0.085, ys * 0.42 + 0.1 - 0.085 + cos((i / 8) * 2 * PI) * 0.085, z + f * 1.6])
      brin(m, p, () => 0.014, 5, mf, fer, 2)
    }
  }
}

// ── les ouvrages pris dans le mur ───────────────────────────────────────────

/** au-dessus des baies du dedans et de la poterne, le mur reprend son plein */
const LINTEAU = 2.35
/** ce qui reste d'une coupe au-dessus d'une hauteur, dans un sens ou dans l'autre */
function auDessus(p: Point[], y: number): Point[] {
  const l: Point[] = []
  p.forEach((a, i) => {
    const b = p[i + 1]
    if (a[1] >= y) l.push(a)
    if (b && a[1] < y !== b[1] < y) l.push([a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y, a[2], a[3], a[4]])
  })
  return l
}

/** Tirynthe : un couloir en encorbellement dans l'épaisseur du mur, ouvert sur la ville par des baies en ogive */
function casemate(k: Macon, t0: number, rang: number): void {
  const { m, a, n } = k
  const { e } = k.plan
  const { mat, t, clair, sombre } = k.p
  const [d0, d1] = [R - e - 0.1, R - e + 0.3]
  const f = COULOIR[n]
  const fin = (x: number) => enGalerie(k, x) < 0
  // les assises montent en se rapprochant : [bas, haut, demi-ouverture]
  const lits: [number, number, number][] = [[-0.3, 1.2, 0.72], [1.2, 1.48, 0.62], [1.48, 1.74, 0.46], [1.74, 1.98, 0.27], [1.98, LINTEAU, 0]]
  // la baie est à cheval sur deux pans : son axe est à la couture
  const axe = rang % 2 ? t0 : t0 + PASU
  lits.forEach(([y0, y1, w], j) => {
    const c = nuancer(j % 2 ? sombre : t, 0.94 + de(axe * 90, j + rang) * 0.12)
    const u = w / R
    if (rang % 2) k.anneau(axe + u, t0 + PASU, d0, d1 + j * 0.012, y0, y1, mat, c, true, true)
    else k.anneau(t0, axe - u, d0, d1 + j * 0.012, y0, y1, mat, c, true, true)
  })
  // la voûte du couloir : deux flancs qui se rejoignent ; le noir de fumée en tapisse le haut
  const [g, d] = [-e + 0.3, f]
  const l = d - g
  for (let j = 0; j < 4; j++) {
    const [y0, y1, q] = [1.25 + j * 0.24, 1.25 + (j + 1) * 0.24, (l / 2) * ((j + 1) / 4)]
    const c = nuancer(sombre, 0.95 - j * 0.12)
    k.anneau(t0, t0 + PASU, R + g - 0.02, R + g + q, y0, y1, mat, c, false, true)
    k.anneau(t0, t0 + PASU, R + d - q, R + d + 0.02, y0, y1, mat, c, false, true)
  }
  k.anneau(t0, t0 + PASU, R + d, R + d + 0.08, -0.2, LINTEAU, mat, nuancer(t, 0.86))
  k.anneau(t0, t0 + PASU, d0 - 0.55, R + d, -0.2, 0.03, MAT.PIERRE, nuancer(clair, 0.8))
  if (fin(t0 - PASU / 2)) k.anneau(t0, t0 + 0.006, d1, R + d, -0.2, LINTEAU, mat, t, true)
  if (fin(t0 + PASU * 1.5)) k.anneau(t0 + PASU - 0.006, t0 + PASU, d1, R + d, -0.2, LINTEAU, mat, t, true)
  k.auMur(t0 + PASU / 2, 0, () => {
    // une archère : le jour de la plaine au fond du couloir
    if (rang % 2) {
      m.boite(0, 0.75, f - 0.012, 0.3, 0.86, 0.02, MAT.ENDUIT, clair, true)
      m.boite(0, 0.8, f - 0.02, 0.07, 0.74, 0.02, MAT.UNI, [236, 232, 214], true)
    } else {
      k.bouclier(0.1, 0.95, f - 0.02, 0.26, -1, [P.rouge, P.bleu, P.ocre][rang % 3])
      for (const s of [-0.3, -0.22]) m.poutre([s, 0.02, f - 0.24], [s - 0.03, 1.5, f - 0.05], 0.014, MAT.BOIS, C.boisClair, 4)
    }
    if (rang % 4 === 0) {
      // une lampe pendue à la clef : au-dessus des têtes, sa flamme ne passe derrière aucune
      const c = (g + d) / 2
      for (const s of [-1, 1]) m.poutre([0.42 + s * 0.09, 1.7, c], [0.42 + s * 0.03, 2, c], 0.008, MAT.BRONZE, C.bronze, 4)
      m.tour(0.42, 1.62, c, [[0.03, 0], [0.09, 0.04], [0.1, 0.09], [0.07, 0.09]], 10, MAT.BRONZE, C.bronze)
      a.flamme(0.42, 1.7, c, 0.17, 1.5)
    }
  })
}

/** la poterne : une baie basse au pied de la tour, sans un ornement qui la dénonce */
function poterne(k: Macon): void {
  const { m, a, n } = k
  const { e } = k.plan
  const { mat, t, sombre } = k.p
  const [z0, z1] = [-e - 0.14, e + [0, 0, 0.45, 0.6, 0.72][n]]
  const X = PASU * R
  k.auMur(POTERNE, 0, () => {
    k.arche(BAIE_POTERNE.r, -X, X, -0.5, BAIE_POTERNE.ys, LINTEAU, z0, z1, mat, nuancer(t, 0.96), false)
    m.boite(0, LINTEAU - 0.02, (z0 + z1) / 2, 2 * X, 0.08, z1 - z0, mat, sombre)
    for (const s of [-1, 1]) {
      const q: [V3, V3, V3, V3] = [[s * X, -0.5, z1], [s * X, -0.5, e - 0.2], [s * X, LINTEAU + 0.06, e - 0.2], [s * X, LINTEAU + 0.06, z1]]
      k.facette(s > 0 ? q : [q[1], q[0], q[3], q[2]], t)
      const b: [V3, V3, V3, V3] = [[s * X, -0.5, -e + 0.1], [s * X, -0.5, z0], [s * X, LINTEAU + 0.06, z0], [s * X, LINTEAU + 0.06, -e + 0.1]]
      k.facette(s > 0 ? b : [b[1], b[0], b[3], b[2]], t)
    }
    m.boite(0, -0.2, (z0 + z1) / 2, 2 * BAIE_POTERNE.r, 0.22, z1 - z0 + 0.3, MAT.PIERRE, sombre)
    // le lierre et les blocs roulés au pied la cachent à la plaine
    for (let i = 0; i < 4; i++) k.lierre(-0.95 + i * 0.62 + (i > 1 ? 0.1 : -0.1), i === 1 || i === 2 ? 1.9 : 0.1, i === 1 || i === 2 ? 0.6 : 2.1, () => z1 + 0.01, 700 + i)
    for (let i = 0; i < 5; i++) k.touffe(-1.05 + (i % 2) * 2.05 + de(i, 71) * 0.2, 0, z1 + 0.05 + de(i, 72) * 0.2, 0.3 + de(i, 73) * 0.2, 730 + i)
    for (const s of [-1, 1]) k.bloc(s * 1.02, 0.16, z1 + 0.16, 0.3, nuancer(t, 0.85))
    // vers la ville, une torche à portée de main
    m.poutre([0.95, 1.25, z0], [0.95, 1.42, z0 - 0.2], 0.03, MAT.BOIS, C.boisSombre, 5)
    a.flamme(0.95, 1.42, z0 - 0.21, 0.3, 1.2)
  })
}
export const BAIE_POTERNE = { r: 0.66, ys: 1.3, z: 0, voute: true }

/** le bastion : la ronde s'avance au-dessus de l'assaillant qui cogne la porte, et le prend de flanc */
function saillant(k: Macon): void {
  const { m, n, plan } = k
  const { mat, t, clair, sombre } = k.p
  const { h, e } = plan
  const { a, d, v1 } = plan.saillant!
  const w = d * R
  k.auMur(a, 0, () => {
    const mal = k.mal(a)
    const sale = 1 - mal * 0.2
    const z0 = e - 0.5
    m.boite(0, -2.6, (z0 + v1) / 2, 2 * w, h - 0.02 + 2.6, v1 - z0, mat, nuancer(t, sale))
    // le fruit : les gros blocs du pied débordent, on ne le sape pas
    const [yt, s] = [n >= 4 ? 3.2 : 2.2, 0.42]
    const faces: [V3, V3, V3, V3][] = [
      [[-w - s, -1.2, v1 + s], [w + s, -1.2, v1 + s], [w, yt, v1 + 0.02], [-w, yt, v1 + 0.02]],
      [[w + s, -1.2, v1 + s], [w + s, -1.2, z0], [w, yt, z0], [w, yt, v1 + 0.02]],
      [[-w - s, -1.2, z0], [-w - s, -1.2, v1 + s], [-w, yt, v1 + 0.02], [-w, yt, z0]],
    ]
    for (const f of faces) k.facette(f, nuancer(sombre, 1.05 * sale), mat, 0.62)
    m.dePres(() => {
      const o = (y: number) => 0.02 + (s * (yt - y)) / (yt + 1.2)
      const ys = lits(-0.3, yt - 0.02, 0.52, 700)
      const c = pierreDe(k, n >= 4 ? meler(t, clair, 0.2) : t, a, -1)
      const T = (g: number) => ({ mat: MAT.ENDUIT, t: c, s: 0.085, large: [0.55, 1.5] as [number, number], g, double: 0.2 })
      assises(m, (u, y, v) => [u * (1 + o(y) / w), y, v1 + o(y) + v], -w - 0.06, w + 0.06, ys, T(7100))
      const p = v1 - e
      assises(m, (u, y, v) => [w + o(y) + v, y, v1 + o(y) - u], 0.02, p, ys, T(7300))
      assises(m, (u, y, v) => [-w - o(y) - v, y, v1 + o(y) - u], 0.02, p, ys, T(7500))
    })
    // un cordon, puis la terrasse portée par des corbeaux
    for (const [x, z, l, q] of [[0, v1, 2 * w + 0.3, 0.3], [w, (z0 + v1) / 2, 0.3, v1 - z0], [-w, (z0 + v1) / 2, 0.3, v1 - z0]]) m.boite(x, h - 0.2, z, l, 0.2, q, MAT.ENDUIT, clair, true)
    for (let i = -3; i <= 3; i++) k.corbeau((i * w) / 3.4, h - 0.55, v1, 0.24, 0.36, 0.16, 1)
    m.boite(0, h - 0.03, (e + v1) / 2 - 0.1, 2 * w, 0.035, v1 - e + 0.2, MAT.PIERRE, nuancer(clair, 0.9))
    // le parapet et ses merlons, sur le front et les deux flancs
    const ep = 0.3
    const mm = n >= 4 ? MAT.ENDUIT : mat
    const tm = n >= 4 ? OCRE : t
    const merlon = (x: number, z: number, g: number, lx: number, lz: number) => {
      if (de(g, 91) < mal * 0.7) return
      m.boite(x, h + 0.42, z, lx, 0.42, lz, mm, nuancer(tm, 0.96 + de(g, 92) * 0.1))
      m.boite(x, h + 0.84, z, lx + 0.06, 0.08, lz + 0.06, MAT.ENDUIT, clair, true)
    }
    m.boite(0, h, v1 - ep / 2 + 0.1, 2 * w + 0.2, 0.42, ep, mm, tm)
    for (let i = 0; i < 4; i++) merlon(-w + 0.32 + (i * (2 * w - 0.64)) / 3, v1 - ep / 2 + 0.1, i, 0.62, ep)
    for (const s of [-1, 1]) {
      m.boite(s * (w - ep / 2 + 0.1), h, (e - 0.3 + v1) / 2, ep, 0.42, v1 - e + 0.3, mm, tm)
      merlon(s * (w - ep / 2 + 0.1), e + 0.02, 10 + s, ep, 0.62)
      // les flancs tirent en enfilade le long du mur
      k.a.dans(s * w, 0, (e + v1) / 2 + 0.1, (s * PI) / 2, () => archere(k, 0, h * 0.42, 0.06, 0.95))
    }
    for (const x of [-1.05, 1.05]) archere(k, x, h * 0.42, v1 + 0.12, 0.95)
    // la marque du bastion : un grand bouclier de bronze, et sa réserve de pierres
    k.bouclier(0, h * 0.62 + (n >= 4 ? 0.35 : 0), v1 + 0.08, 0.62, 1, P.rouge, 1)
    k.pierres(-w + 0.6, h, e + 0.55, 1.2)
    k.pierres(w - 0.6, h, e + 0.55, 1.2)
    k.javelots(0, h, e + 0.1)
    k.a.drapeau(-w + 0.25, h + 0.42, v1 - 0.06, 2.4, P.rouge)
  })
}

/** en plusieurs temps, chacun posé d'un bloc : au niveau 4, le portail à lui seul prendrait une demi-image */
function* porte(k: Macon, vifs: boolean, barree: boolean): Generator<() => void> {
  for (let i = 0; i < (k.n >= 4 ? 3 : 1); i++) yield () => corpsDePorte(k, vifs, barree, i)
  if (k.n >= 4) for (const f of portail(k, 1.32, 1.25)) yield f
}
function corpsDePorte(k: Macon, vifs: boolean, barree: boolean, temps: number): void {
  const { m, a, n } = k
  const { h, e } = k.plan
  const { mat, t, clair } = k.p
  const X = 2.05
  const [ar, av] = [-(e + 0.08), n === 2 ? 1.1 : 1.25]
  const r = 1.32
  const hv = h - 1.75
  if (temps === 0) {
  // le passage : une arche au-dehors, une autre au-dedans, un plafond de poutres entre les deux
  k.arche(r, -X, X, -0.3, hv, h - 0.02, av - 0.4, av)
  k.arche(r, -X, X, -0.3, hv, h - 0.02, ar, ar + 0.42)
  for (const s of [-1, 1]) m.boite(s * 1.775, -0.3, (ar + av - 0.4) / 2, 0.55, h + 0.28, av - 0.4 - ar, mat, t)
  m.boite(0, h - 0.24, (ar + av) / 2, 2 * X, 0.25, av - ar, mat, clair, true)
  for (let z = ar + 0.6; z < av - 0.45; z += 0.42) m.boite(0, h - 0.38, z, 3.02, 0.16, 0.16, MAT.BOIS, C.boisSombre, true)
  if (!vifs) vantaux(k, barree)
  // le seuil, usé par les chars : deux ornières claires, puis celui du pont
  m.boite(0, -0.2, (ar - 0.35 + 1.32) / 2, 2.62, 0.22, 1.67 - ar, n === 2 ? MAT.MOELLON : MAT.PIERRE, C.pierre)
  for (const s of [-1, 1]) m.quad([s * 0.62 - 0.11, 0.026, 1.3], [s * 0.62 + 0.11, 0.026, 1.3], [s * 0.62 + 0.11, 0.026, ar - 0.3], [s * 0.62 - 0.11, 0.026, ar - 0.3], MAT.ENDUIT, nuancer(clair, 0.82))
  // chasse-roues et torchères de part et d'autre de la baie
  for (const s of [-1, 1]) {
    m.tour(s * 1.5, -0.1, av + 0.14, [[0.2, 0], [0.17, 0.4], [0.05, 0.55]], 9, MAT.ENDUIT, clair)
    for (const z of [av, ar]) {
      const o = z > 0 ? 1 : -1
      m.poutre([s * 1.72, hv + 0.25, z], [s * 1.72, hv + 0.5, z + o * 0.24], 0.035, MAT.BRONZE, C.bronze, 6)
      m.tour(s * 1.72, hv + 0.46, z + o * 0.26, [[0.04, 0], [0.11, 0.16], [0.08, 0.16]], 8, MAT.BRONZE, C.bronze)
      a.flamme(s * 1.72, hv + 0.58, z + o * 0.26, 0.42, 1.1)
    }
  }
  }
  if (n >= 4 && temps === 0) return
  // la chambre au-dessus : front percé de baies, ouverte sur la ville ; la ronde la traverse
  const yc = h + (n === 2 ? 2.1 : 2.5)
  const [f0, f1] = [av - 0.34, av]
  const [mc, tc] = n === 2 ? [MAT.ENDUIT, TORCHIS] : n === 3 ? [mat, t] : [MAT.ENDUIT, OCRE]
  const nb = 3
  const pasB = (2 * X) / nb
  const zc = ar + 0.2
  const zm = (ar + av) / 2
  if (n < 4 || temps === 1) {
  for (let i = 0; i < nb; i++)
    a.dans(-X + pasB * (i + 0.5), 0, 0, 0, () => {
      k.arche(0.42, -pasB / 2, pasB / 2, h + 0.55, h + 1.3, yc, f0, f1, mc, tc)
      m.boite(0, h, (f0 + f1) / 2, pasB, 0.55, f1 - f0, mc, tc)
      m.boite(0, h + 0.51, (f0 + f1) / 2, 0.98, 0.08, f1 - f0 + 0.14, MAT.ENDUIT, clair, true)
    })
  for (const x of [-1.85, -0.62, 0.62, 1.85]) {
    if (n >= 4) a.colonne(x, zc, h, yc - h, 0.15)
    else if (n === 3) m.boite(x, h, zc, 0.3, yc - h, 0.3, MAT.ENDUIT, clair)
    else m.poutre([x, h, zc], [x, yc, zc], 0.1, MAT.BOIS, C.bois, 7)
  }
  m.boite(0, h + 0.5, zc, 3.7, 0.08, 0.14, n === 2 ? MAT.BOIS : MAT.ENDUIT, n === 2 ? C.bois : clair, true)
  for (let i = 0; i < 9; i++) m.poutre([-1.5 + i * 0.375, h, zc], [-1.5 + i * 0.375, h + 0.5, zc], 0.04, MAT.BOIS, C.bois, 5)
  }
  if (n >= 4 && temps < 2) return
  if (n === 2) {
    // le colombage de la chambre : des bois tors, un torchis qui bombe entre eux
    m.boite(0, h - 0.06, av + 0.03, 2 * X + 0.1, 0.18, 0.16, MAT.BOIS, C.bois, true)
    for (const [i, x] of [-X + 0.08, -X / 3, X / 3, X - 0.08].entries()) tronc(m, [x, h + 0.06, av], [x, yc + 0.06, av], 0.11, 9400 + i, { S: 8, J: 3, tors: 0.04, ecorce: i % 2 ? 0.5 : 0 })
    for (const s of [-1, 1]) tronc(m, [s * (X - 0.1), h + 0.12, av + 0.04], [s * (X / 3 + 0.1), h + 0.56, av + 0.04], 0.06, 9410 + s, { S: 6, J: 2, ecorce: 1 })
    m.boite(0, yc, zm, 2 * X, 0.14, av - ar, MAT.BOIS, C.bois, true)
    for (let i = 0; i < 6; i++) tronc(m, [-X + 0.2 + i * 0.74, yc + 0.05, ar - 0.28 - de(i, 311) * 0.12], [-X + 0.2 + i * 0.74, yc + 0.05, av + 0.3 + de(i, 312) * 0.14], 0.08, 9420 + i, { S: 7, J: 1, tors: 0.02, ecorce: 0.6, bouts: 3 })
    a.apart(612, () => a.toiture(0, yc + 0.14, zm, 2 * X - 0.7, av - ar, 1.2, MAT.CHAUME, P.chaume, TORCHIS, MAT.ENDUIT, 0.48))
    // l'arche se pare de blocs ; un linteau gravé la coiffe, et la ville y pend ses offrandes
    for (const [z, l] of [[av, 0], [ar, PI]] as const) a.dans(0, 0, z, l, () => {
      const f = caillasse((u, y, v) => [u, y, v], l, 0.7)
      const ton = pierreDe(k, t, 0)
      const dehors = l === 0
      m.dePres(() => {
        for (const s of [-1, 1]) {
          const [u0, u1] = s > 0 ? [r + 0.02, X] : [-X, -r - 0.02]
          assises(m, f, u0, u1, lits(-0.1, hv, 0.33, 9430 + s + (l ? 7 : 0)), { mat: MAT.PIERRE, t: ton, s: 0.075, large: [0.3, 0.74], g: 9440 + s * 50 + (l ? 300 : 0) })
          const [b0, b1] = s > 0 ? [1.62, X] : [-X, -1.62]
          assises(m, f, b0, b1, lits(hv, h - 0.12, 0.3, 9450 + s), { mat: MAT.PIERRE, t: ton, s: 0.07, large: [0.24, 0.5], g: 9460 + s * 50 + (l ? 300 : 0) })
        }
      })
      linteauGrave(k, h - 0.2, dehors ? 0.22 : 0.2, 1.9)
      bucrane(m, 0, h + (dehors ? 0.42 : 0.46), dehors ? 0.36 : 0.32, 0.8, hex('#dccfb2'))
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i++) rameau(m, s * 0.14, h + 0.2 + i * 0.06, 0.26, s * 0.56, 0.02 + i * 0.24, 9480 + i * 3 + s + (l ? 9 : 0), i ? hex('#6f8350') : C.olivier)
        k.bouclier(s * 1.3, h + 0.5, dehors ? 0.14 : 0.3, 0.34, 1, s > 0 ? P.rouge : P.bleu, 9490 + s)
      }
    })
  } else if (n === 3) {
    m.boite(0, yc, zm, 2 * X, 0.26, av - ar + 0.24, mat, clair, true)
    m.boite(0, yc - 0.32, av + 0.01, 2 * X, 0.3, 0.03, MAT.ENDUIT, P.bleu)
    for (let i = -4; i <= 4; i++) m.poutre([i * 0.44, yc - 0.17, av + 0.02], [i * 0.44, yc - 0.17, av + 0.05], 0.09, MAT.ENDUIT, C.creme, 10, 0.06)
    a.toiture(0, yc + 0.26, zm, 2 * X - 0.5, av - ar, 0.95, MAT.TUILE, C.toit, t, MAT.ENDUIT)
  } else {
    fronton(a, 0, yc, zm, 2 * X - 0.42, av - ar, 0.95)
  }
  if (n >= 3) for (const s of [-1, 1]) k.tenture(s * 1.02, h + 0.42, av + 0.12, 0.6, 0.72, P.rouge)
}

/** le portail de Troie : pilastres, linteau à rosaces, statues, stèles, chevaux de bronze */
function* portail(k: Macon, r: number, av: number): Generator<() => void> {
  const { m, a } = k
  const { h } = k.plan
  const { clair } = k.p
  yield () => {
  for (const s of [-1, 1]) {
    const x = s * (r + 0.24)
    m.boite(x, 0.02, av + 0.08, 0.42, 0.22, 0.3, MAT.MARBRE, P.marbre)
    m.boite(x, 0.24, av + 0.06, 0.3, h - 0.72, 0.2, MAT.MARBRE, P.marbre)
    m.boite(x, h - 0.48, av + 0.08, 0.42, 0.14, 0.3, MAT.MARBRE, P.marbre, true)
  }
  m.boite(0, h - 0.34, av + 0.09, 2 * r + 1.1, 0.3, 0.26, MAT.ENDUIT, BLEU, true)
  m.boite(0, h - 0.05, av + 0.11, 2 * r + 1.24, 0.09, 0.32, MAT.MARBRE, P.marbre, true)
  for (let i = -5; i <= 5; i++) k.disque(i * 0.31, h - 0.19, av + 0.22, 0.1, i % 2 ? C.bronze : C.or)
  m.dePres(() => {
    // entre les disques, des palmettes ; les pilastres sont cannelés, leur chapiteau feuillu
    for (let i = -5; i < 5; i++) palmette(m, (i + 0.5) * 0.31, h - 0.325, av + 0.222, 0.2, P.creme, MAT.ENDUIT, 5)
    for (const s of [-1, 1]) {
      const x = s * (r + 0.24)
      for (let i = -1; i <= 1; i++) m.boite(x + i * 0.085, 0.5, av + 0.163, 0.035, h - 1.12, 0.012, MAT.MARBRE, nuancer(P.marbre, 0.62), true)
      palmette(m, x, h - 0.72, av + 0.165, 0.26, nuancer(P.marbre, 1.04), MAT.MARBRE, 5)
    }
    // la clef de l'arc porte la chouette : deux yeux ronds, un bec, des ailes closes
    m.dans(0, h - 1.75 + r + 0.02, av + 0.1, 0, () => {
      m.sphere(0, 0.13, 0.02, 0.1, MAT.MARBRE, P.marbre, 10, 0.15)
      m.sphere(0, 0.28, 0.04, 0.085, MAT.MARBRE, P.marbre, 10, 0.075)
      for (const s of [-1, 1]) {
        bossage(m, s * 0.036, 0.29, 0.105, 0.034, 1, C.or, 10)
        m.sphere(s * 0.036, 0.29, 0.122, 0.012, MAT.UNI, C.noir, 5)
        m.sphere(s * 0.085, 0.12, 0.02, 0.05, MAT.MARBRE, nuancer(P.marbre, 0.86), 8, 0.14)
      }
      m.poutre([0, 0.275, 0.12], [0, 0.245, 0.145], 0.014, MAT.BRONZE, C.or, 5, 0.003)
    })
  })
  }
  // deux gardiennes de bronze sur les ailes du pont
  for (const s of [-1, 1]) yield () => a.dans(s * 2.5, 0.01, 2.32, 0, () => a.statue(0, 0, 0, 1.95, true))
  // au débouché du pont, les chevaux de Troade, puis les stèles des ancêtres
  for (const [z, x] of k.plan.bornes.map(([q, w]) => [q - R, -w] as const)) {
    const s = Math.sign(x)
    if (z >= DOUVE[1] - R + 3) {
      yield () => stele(k, x, z, s as 1 | -1)
      continue
    }
    yield () => {
      piedestal(k, x, z)
      a.brasero(x + s * 1.05, z - 0.1, 0, 1.15)
    }
    yield () => a.dans(x, 1.07, z + 0.05, -s * 0.12, () => chevalDeBronze(m), 1.16)
  }
  // d'autres stèles au pied des tours, face à qui arrive
  yield () => { for (const s of [-1, 1]) for (const [u, q] of [[3.55, 1.65], [4.5, 1.3]]) a.dans(s * u, 0, 2.08, s * 0.06, () => {
    const c = nuancer(meler(clair, STELE, 0.4), 0.86 + de(u, s) * 0.14)
    m.boite(0, -0.1, 0, 0.8, 0.22, 0.34, MAT.ENDUIT, nuancer(C.pierre, 0.95))
    m.boite(0, 0.1, 0, 0.62, q - 0.1, 0.17, MAT.ENDUIT, c)
    // le sommet s'arrondit ; une rosace, un nom, la place usée des onctions
    m.poutre([0, q, -0.085], [0, q, 0.085], 0.31, MAT.ENDUIT, c, 28)
    m.dePres(() => {
      const bord = Array.from({ length: 11 }, (_, i): V3 => [-cos((i / 10) * PI) * 0.265, q + sin((i / 10) * PI) * 0.265, 0.09])
      brin(m, [[-0.265, q * 0.3, 0.09], [-0.265, q * 0.7, 0.09], ...bord, [0.265, q * 0.7, 0.09], [0.265, q * 0.3, 0.09]], () => 0.014, 5, MAT.ENDUIT, nuancer(c, 1.05), 2)
      const encre = nuancer(P.rouge, 0.62)
      inscrire(m, u > 4 ? ['ΧΑΙΡΕ', s > 0 ? 'ΔΑΡΔΑΝΕ' : 'ΤΕΥΚΡΕ'] : [s > 0 ? 'ΙΛΟΣ' : 'ΤΡΩΣ', s > 0 ? 'ΤΡΩΟΣ' : 'ΕΡΙΧΘΟ', s > 0 ? 'ΗΡΩΣ' : 'ΝΙΟΥ'], 0, q * 0.62, 0.0875, u > 4 ? 0.062 : 0.075, encre)
    })
    m.quad([-0.2, q * 0.7, 0.088], [0.2, q * 0.7, 0.088], [0.2, q * 0.7 + 0.035, 0.088], [-0.2, q * 0.7 + 0.035, 0.088], MAT.ENDUIT, nuancer(BLEU, 0.95))
    rosace(m, 0, q + 0.02, 0.088, 0.13, nuancer(c, 1.06), nuancer(C.bronze, 0.9), 8)
    a.amphore(s * 0.42, 0.2, 0.42)
  }) }
}

/** le socle du cheval : trois degrés, un dé mouluré, la dédicace au dieu des chevaux et de la mer */
function piedestal(k: Macon, x: number, z: number): void {
  const { m, a } = k
  m.boite(x, -0.1, z, 1.3, 0.16, 1.46, MAT.ENDUIT, nuancer(C.pierre, 0.95))
  m.boite(x, 0.06, z, 1.14, 0.11, 1.3, MAT.ENDUIT, C.pierreClaire)
  m.boite(x, 0.17, z, 0.94, 0.78, 1.1, MAT.MARBRE, P.marbre)
  // les moulures du pied et du couronnement : un tore, une gorge, un bandeau
  const cadre = (y: number, h: number, d: number, c: Teinte = P.marbre) => m.boite(x, y, z, 0.94 + d, h, 1.1 + d, MAT.MARBRE, c, true)
  cadre(0.17, 0.07, 0.14)
  cadre(0.24, 0.045, 0.07, nuancer(P.marbre, 0.94))
  cadre(0.86, 0.04, 0.05, nuancer(P.marbre, 0.92))
  cadre(0.9, 0.05, 0.12)
  cadre(0.95, 0.12, 0.2, nuancer(P.marbre, 1.04))
  for (const [w, d, l] of [[0, 0.55, 0.94], [PI / 2, 0.47, 1.1], [-PI / 2, 0.47, 1.1], [PI, 0.55, 0.94]]) a.dans(x, 0, z, w, () => {
    const q = l / 2 - 0.1
    m.boite(0, 0.36, d, 2 * q, 0.42, 0.012, MAT.ENDUIT, w ? nuancer(BLEU, 1.05) : nuancer(P.marbre, 1.03))
    m.dePres(() => {
      // l'encadrement, et les oves sous la corniche
      const o = d + 0.012
      for (const y of [0.345, 0.77]) m.boite(0, y, o, 2 * q + 0.05, 0.028, 0.03, MAT.MARBRE, P.marbre, true)
      for (const e of [-1, 1]) m.boite(e * (q + 0.01), 0.36, o, 0.03, 0.42, 0.03, MAT.MARBRE, P.marbre)
      const nb = Math.round(l / 0.085)
      for (let i = 0; i < nb; i++) m.sphere(-l / 2 + ((i + 0.5) * l) / nb, 0.925, d + 0.062, 0.028, MAT.MARBRE, P.marbre, 6, 0.032)
      if (w === 0) inscrire(m, ['ΠΟΣΕΙΔΩΝΙ', 'ΙΠΠΙΩΙ', 'ΤΡΩΕΣ', 'ΑΝΕΘΗΚΑΝ'], 0, 0.67, o + 0.004, 0.064, nuancer(P.rouge, 0.72), 1.42)
      else if (w === PI) { palmette(m, 0, 0.4, o, 0.34, C.or, MAT.BRONZE, 7) }
      else {
        // la houle de Poséidon court sur les flancs
        for (let i = 0; i < 4; i++) vague(m, face2(o), -q + 0.04 + (i * (2 * q - 0.08)) / 4, (2 * q - 0.08) / 4, 0.4, 0.2, P.creme)
        for (let i = 0; i < 4; i++) bossage(m, -q + 0.04 + ((i + 0.5) * (2 * q - 0.08)) / 4, 0.69, o, 0.05, 1, C.bronze, 12)
      }
    })
  })
}

function stele(k: Macon, x: number, z: number, s: 1 | -1): void {
  const { m, a } = k
  a.dans(x, 0, z, -s * 0.25, () => {
    const t = STELE
    m.boite(0, -0.1, 0, 0.98, 0.2, 0.58, MAT.ENDUIT, nuancer(C.pierre, 0.95))
    m.boite(0, 0.1, 0, 0.84, 0.12, 0.44, MAT.ENDUIT, C.pierreClaire)
    // la dalle s'amincit en montant ; la scène est creusée dedans
    const [xb, xh, zb, zh, y0, y1] = [0.35, 0.3, 0.13, 0.1, 0.22, 1.72]
    const X = (y: number) => xb + ((xh - xb) * (y - y0)) / (y1 - y0)
    const Z = (y: number) => zb + ((zh - zb) * (y - y0)) / (y1 - y0)
    const [ya, yb, w] = [0.92, 1.66, 0.045]
    const f = (x0: number, x1: number, u0: number, u1: number) => m.quad([x0 * X(u0), u0, Z(u0)], [x1 * X(u0), u0, Z(u0)], [x1 * X(u1), u1, Z(u1)], [x0 * X(u1), u1, Z(u1)], MAT.MARBRE, t, x0 * X(u0), u0)
    f(-1, 1, y0, ya)
    f(-1, 1, yb, y1)
    const b = 0.84
    f(-1, -b, ya, yb)
    f(b, 1, ya, yb)
    const c: V3[] = [[-b * X(ya), ya, 0], [b * X(ya), ya, 0], [b * X(yb), yb, 0], [-b * X(yb), yb, 0]]
    for (let i = 0; i < 4; i++) {
      const [p, q] = [c[i], c[(i + 1) % 4]]
      m.quad([p[0], p[1], Z(p[1])], [q[0], q[1], Z(q[1])], [q[0], q[1], Z(q[1]) - w], [p[0], p[1], Z(p[1]) - w], MAT.MARBRE, nuancer(t, i === 2 ? 0.55 : 0.8))
    }
    m.quad([c[0][0], ya, Z(ya) - w], [c[1][0], ya, Z(ya) - w], [c[2][0], yb, Z(yb) - w], [c[3][0], yb, Z(yb) - w], MAT.ENDUIT, nuancer(P.rouge, 0.8))
    m.quad([X(y0), y0, -Z(y0)], [-X(y0), y0, -Z(y0)], [-X(y1), y1, -Z(y1)], [X(y1), y1, -Z(y1)], MAT.MARBRE, t)
    m.quad([X(y0), y0, Z(y0)], [X(y0), y0, -Z(y0)], [X(y1), y1, -Z(y1)], [X(y1), y1, Z(y1)], MAT.MARBRE, t)
    m.quad([-X(y0), y0, -Z(y0)], [-X(y0), y0, Z(y0)], [-X(y1), y1, Z(y1)], [-X(y1), y1, -Z(y1)], MAT.MARBRE, t)
    // la corniche, puis la palmette sur ses volutes
    m.boite(0, y1, 0, 0.66, 0.045, 0.27, MAT.MARBRE, nuancer(t, 0.95), true)
    m.boite(0, y1 + 0.045, 0, 0.75, 0.07, 0.34, MAT.MARBRE, t, true)
    m.boite(0, y1 + 0.115, 0, 0.5, 0.05, 0.14, MAT.MARBRE, nuancer(t, 0.95))
    for (const v of [0, PI]) a.dans(0, 0, 0, v, () => palmette(m, 0, y1 + 0.12, 0.012, 0.56, nuancer(t, 1.03), MAT.MARBRE, 9))
    for (const q of [-1, 1]) m.dans(q * 0.3, y1 + 0.115, 0, 0, () => palmette(m, 0, -0.02, 0.1, 0.16, t, MAT.MARBRE, 5))
    // l'ancêtre en armes
    a.dans(s * -0.02, ya + 0.004, Z(1.3) - w, 0, () => bas(m, s === 1 ? -1 : 1, nuancer(P.marbre, 1.02), nuancer(P.rouge, 0.5)), 0.655)
    m.dePres(() => {
      const encre = nuancer(P.rouge, 0.6)
      a.dans(0, 0, Z(0.6) + 0.004, 0, () => {
        inscrire(m, s > 0 ? ['ΙΛΟΣ', 'ΤΡΩΟΣ ΥΙΟΣ', 'ΤΗΝ ΠΟΛΙΝ', 'ΕΚΤΙΣΕ'] : ['ΔΑΡΔΑΝΟΣ', 'ΔΙΟΣ ΥΙΟΣ', 'ΤΡΩΩΝ', 'ΠΑΤΗΡ'], 0, 0.76, 0, 0.058, encre, 1.75)
        for (const [u, y] of [[-0.24, 0.865], [0.24, 0.865]]) rosace(m, u, y, 0, 0.035, nuancer(t, 0.9), C.or, 6)
      })
      // des bandelettes nouées par les passants, une couronne
      brin(m, [[-0.375, 1.79, 0.12], [-0.2, 1.72, 0.185], [0, 1.69, 0.19], [0.2, 1.72, 0.185], [0.375, 1.79, 0.12]], () => 0.005, 6, MAT.TISSU, nuancer(P.rouge, 1.1), 3, 4.5)
      for (const q of [-1, 1]) brin(m, [[q * 0.375, 1.8, 0.12], [q * 0.385, 1.62, 0.16], [q * 0.37, 1.46, 0.135], [q * 0.39, 1.31, 0.17], [q * 0.38, 1.22, 0.15]], () => 0.004, 6, MAT.TISSU, nuancer(P.rouge, 1.0), 3, 6)
    })
    // des offrandes au pied
    m.tour(0.3, 0.1, 0.3, [[0.05, 0], [0.09, 0.08], [0.05, 0.2], [0.07, 0.24]], 10, MAT.ENDUIT, C.argile)
    a.amphore(-0.34, 0.36, 0.5)
    m.sphere(0.12, 0.13, 0.31, 0.045, MAT.UNI, hex('#8d3b34'), 7)
    m.sphere(0.03, 0.13, 0.34, 0.04, MAT.UNI, hex('#a5672f'), 7)
    k.touffe(-0.4, 0, 0.3, 0.2, x * 7)
  })
}
