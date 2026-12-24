/*
 * ═══════════════ LES OUVRAGES QUE LE JOUEUR A PAYÉS EN PLUS DU MUR ═══════════════
 *
 * Trois sont pris dans l'enceinte et se bâtissent avec elle (enceintes.ts) : le
 * bastion de la porte, les galeries, la poterne. Deux se dressent dans la ville :
 * la muraille d'acropole et la citerne. Ce qui bouge, leviers, vantaux et engins,
 * est taillé ici et animé par defense.ts.
 */

import { C, hex, MAT, Maillage, PAS, type Teinte } from '../maillage'
import { type V3 } from '../maths'
import type { Obstacles } from '../obstacles'
import { versRoute, Y_EAU, hauteur, LIEUX } from '../terrain'
import type { Pays } from '../regard'
import { Atelier, cos, nuancer, P, PI, sin, type Decor } from './commun'
import { appreter } from './degats'
import { BAIE_POTERNE, vantail } from './enceintes'
import { de, Macon, PIERRES } from './macon'
import { tracer, type Payes } from './murs'
import { assises, bloc, lits as litsDe, taille, type Nappe } from './parement'

// ── la muraille d'acropole ──────────────────────────────────────────────────

/** la seconde enceinte : une ellipse un peu carrée autour de l'agora */
const ACROPOLE = { x: -2.6, z: -0.9, a: 10.4, b: 8.9 }
/** de part et d'autre d'une rue, la muraille s'arrête à cette distance de son axe */
export const PASSAGE = 1.9

/** le tour du cœur en pas égaux, et les rayons entre lesquels la muraille cherche sa place */
const TOUR = 124
const RAYONS = 16

/** le tracé : à chaque pas le rayon qui trouve le plus de place libre, sans zigzag */
interface Jalon {
  p: V3
  tient: boolean
}
function* cheminAcropole(o: Obstacles | null, niveau: number): Generator<void, Jalon[]> {
  const ep = niveau > 1 ? 0.62 : 0.44
  const cases: Jalon[][] = []
  const total: number[][] = []
  const venu: number[][] = []
  for (let i = 0; i < TOUR; i++) {
    if (i % 6 === 5) yield
    const t = (i / TOUR) * 2 * PI
    const [c, s] = [cos(t), sin(t)]
    const k = (Math.abs(c) ** 2.5 + Math.abs(s) ** 2.5) ** (-1 / 2.5)
    cases.push([])
    total.push([])
    venu.push([])
    for (let j = 0; j < RAYONS; j++) {
      const f = 0.84 + j * 0.031
      const [x, z] = [ACROPOLE.x + c * k * ACROPOLE.a * f, ACROPOLE.z + s * k * ACROPOLE.b * f]
      // il faut la place du mur, et de quoi passer au moins d'un côté
      const libre = (d: number) => !o || o.libre(x + c * d, z + s * d, 0)
      const tient = versRoute(x, z) > PASSAGE && [0, -ep, ep].every(libre) && (libre(ep + 0.55) || libre(-ep - 0.55))
      cases[i].push({ p: [x, 0, z], tient })
      let mieux = 0
      let de = j
      if (i) {
        mieux = Infinity
        for (let q = Math.max(0, j - 1); q <= Math.min(RAYONS - 1, j + 1); q++) {
          const v = total[i - 1][q] + (q === j ? 0 : 0.12)
          if (v < mieux) [mieux, de] = [v, q]
        }
      }
      total[i].push(mieux + (tient ? 0 : 1) + Math.abs(f - 1) * 0.15)
      venu[i].push(de)
    }
  }
  let j = total[TOUR - 1].indexOf(Math.min(...total[TOUR - 1]))
  const l: Jalon[] = []
  for (let i = TOUR - 1; i >= 0; i--) {
    l.unshift(cases[i][j])
    j = venu[i][j]
  }
  return l
}

/** les tronçons debout : la muraille s'ouvre à chaque rue et s'appuie aux maisons */
export const tronconsAcropole = (o: Obstacles | null, niveau: number) => finir(jalonner(o, niveau))
function* jalonner(o: Obstacles | null, niveau: number): Generator<void, { murs: V3[][]; seuils: [V3, V3][] }> {
  const pts = yield* cheminAcropole(o, niveau)
  // on part de la grand-rue, qui reste toujours ouverte
  const murs: V3[][] = []
  let cours: V3[] = []
  for (const q of [...pts, { p: pts[0].p, tient: false }]) {
    if (q.tient) cours.push(q.p)
    else {
      // un moignon ne garde rien
      if (cours.length > 1 && Math.hypot(cours[0][0] - cours[cours.length - 1][0], cours[0][2] - cours[cours.length - 1][2]) > 2) murs.push(cours)
      cours = []
    }
  }
  // d'un pylône à l'autre, le seuil de la rue continue la ligne du mur
  const seuils: [V3, V3][] = []
  murs.forEach((l, i) => {
    const [a, b] = [l[l.length - 1], murs[(i + 1) % murs.length][0]]
    const large = Math.hypot(a[0] - b[0], a[2] - b[2])
    if (large > 1.5 && large < 9 && [0.25, 0.5, 0.75].every((u) => versRoute(a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u) < PASSAGE + 0.4)) seuils.push([a, b])
  })
  return { murs, seuils }
}

/** la pierre du cœur : plus vieille et plus sombre que toute la ville, on ne la confond avec rien */
const CYCLOPE = hex('#7d7467')
const CYCLOPE_CLAIR = hex('#a79c88')
/** la hauteur du mur, sa demi-épaisseur, puis celle des tours de rue */
const GABARIT = { 1: [1.95, 0.44, 3], 2: [3.7, 0.62, 5.7] } as const

/** `niveau` 1 : un mur de gros moellon, crénelé, ses portiques de bois ; 2 : la muraille cyclopéenne, son chemin de ronde, ses tours */
function* acropole(n: number, niveau: number, o: Obstacles | null): Generator<void, Decor> {
  const a = new Atelier(new Maillage(131 + n))
  const { m } = a
  const k = new Macon(a, n, tracer(n, 0, []), [], [])
  const [h, ep, H] = GABARIT[niveau > 1 ? 2 : 1]
  const { murs, seuils } = yield* jalonner(o, niveau)
  yield
  const entre = (p: V3, r: V3, f: (l: number) => void) => a.dans((p[0] + r[0]) / 2, 0, (p[2] + r[2]) / 2, Math.atan2(-(r[2] - p[2]), r[0] - p[0]), () => f(Math.hypot(r[0] - p[0], r[2] - p[2])))
  for (const [q, [p, r]] of seuils.entries()) {
    entre(p, r, (lg) => {
      const nb = Math.round(lg / 0.85)
      for (let i = 0; i < nb; i++) for (const s of [-1, 1]) m.boite((i + 0.5) * (lg / nb) - lg / 2, -0.1, s * 0.32, lg / nb - 0.04, 0.135 + de(i, 40 + s) * 0.02, 0.6, MAT.PIERRE, nuancer(CYCLOPE_CLAIR, 0.82 + de(i, 42 + s) * 0.2), true)
      portique(k, lg, niveau, h, q)
    })
    yield
  }
  for (const [q, l] of murs.entries()) {
    for (let i = 0; i < l.length - 1; i++) {
      // de droite à gauche : +z regarde alors le dehors
      entre(l[i + 1], l[i], (lg) => pan(k, lg, niveau, h, ep, q * 100 + i, i))
      if (i % 3 === 2) yield
    }
    // chaque bout qui donne sur une rue porte une tour ; contre une maison, le mur entre dans le sien
    for (const [b, v] of [[l[0], l[1]], [l[l.length - 1], l[l.length - 2]]]) {
      const rue = versRoute(b[0], b[2]) < PASSAGE + 0.8
      a.dans(b[0], 0, b[2], Math.atan2(-(b[2] - v[2]), b[0] - v[0]), () => {
        if (rue) tourDeRue(k, niveau, H, q)
        else a.dans(0, 0, 0, b === l[0] ? 0 : PI, () => pan(k, 0.8, niveau, h, ep, q * 100 + 90, 0))
      })
      yield
    }
  }
  return a
}

/** un pas de muraille, sa longueur le long de x, le dehors vers +z */
function pan(k: Macon, lg: number, niveau: number, h: number, ep: number, g: number, i: number): void {
  const { m, a } = k
  m.boite(0, -0.2, 0, lg + 0.05, h + 0.1, 2 * ep - 0.16, MAT.ROCHE, nuancer(CYCLOPE, 0.6))
  const rangs = Math.round(h / 0.5)
  const pas = h / rangs
  for (let j = 0; j < rangs; j++) {
    const large = de(g * 5 + j, 1) < 0.35
    if (large && i % 2) continue
    const w = large ? lg * 1.7 : lg
    for (const s of [-1, 1]) {
      const f = ep + 0.05 - j * 0.025 + de(g * 5 + j, 2 + s) * 0.09
      a.dans(large ? lg * 0.4 : 0, j * pas - 0.06, s * (f - 0.18), (de(g * 5 + j, 4 + s) - 0.5) * 0.12, () => pierreRude(m, w - 0.035, pas - 0.01, 0.36, s, MAT.ROCHE, nuancer(CYCLOPE, 0.8 + de(g * 5 + j, 6 + s) * 0.34), g * 5 + j))
    }
  }
  // le dessus clair entre deux rangs de créneaux sombres : du ciel, c'est lui qui dessine l'anneau
  m.boite(0, h - 0.08, 0, lg + 0.04, 0.12, 2 * ep + 0.1, MAT.PIERRE, nuancer(CYCLOPE_CLAIR, 1.05 + de(g, 7) * 0.12), true)
  if (niveau < 2) {
    if (i % 3) taille(m, 0, h + 0.03, 0.06, lg * 0.98, 0.38 + de(g, 9) * 0.12, 0.44, MAT.ROCHE, nuancer(CYCLOPE, 0.8 + de(g, 8) * 0.2), g + 11, 0.06)
  } else {
    m.boite(0, h + 0.03, ep - 0.12, lg + 0.03, 0.34, 0.3, MAT.ROCHE, nuancer(CYCLOPE, 0.85))
    if (i % 3) taille(m, 0, h + 0.36, ep - 0.12, lg * 0.98, 0.36 + de(g, 9) * 0.1, 0.34, MAT.ROCHE, nuancer(CYCLOPE, 0.92 + de(g, 8) * 0.16), g + 11, 0.05)
    m.boite(0, h + 0.03, -ep + 0.1, lg + 0.03, 0.26, 0.2, MAT.ROCHE, nuancer(CYCLOPE, 0.85))
    // les bannières du palais, au dehors comme au dedans
    if (i % 7 === 3) for (const s of [-1, 1]) a.dans(0, 0, 0, s > 0 ? 0 : PI, () => k.tenture(0, h - 0.25, ep + 0.2, 0.62, 1.5, (g + i) % 2 ? P.rouge : P.bleu))
  }
  for (const s of [-1, 1]) if (de(g, 10 + s) < 0.5) k.touffe((de(g, 13) - 0.5) * lg, 0, s * (ep + 0.14), 0.2 + de(g, 14 + s) * 0.16, g * 3 + s)
}

/** la tour qui garde une rue : en retrait du passage, son feu et son étendard se voient de partout */
function tourDeRue(k: Macon, niveau: number, H: number, q: number): void {
  const { m, a } = k
  if (niveau < 2) {
    taille(m, -0.3, -0.1, 0, 1.04, 0.52, 1.24, MAT.ROCHE, nuancer(CYCLOPE, 0.75), q * 9, 0.07)
    for (let j = 0; j < 4; j++) taille(m, -0.3, 0.38 + j * 0.5, 0, 0.92 - (j % 2) * 0.05, 0.52, 1.09 - (j % 2) * 0.05, MAT.ROCHE, nuancer(CYCLOPE, 0.88 + de(q * 9 + j, 15) * 0.22), q * 9 + j * 5, 0.06)
    m.boite(-0.3, H - 0.14, 0, 1.08, 0.14, 1.24, MAT.PIERRE, nuancer(CYCLOPE_CLAIR, 1.1), true)
    a.brasero(-0.3, 0, H, 0.7)
    return
  }
  const [x, w] = [-0.75, 2]
  const nb = 8
  const pas = (H - 0.6) / nb
  // le noyau, puis des blocs hauts comme un homme assis : on dit que des géants les ont mis là
  m.boite(x, 0, 0, w - 0.3, H, w - 0.3, MAT.ROCHE, nuancer(CYCLOPE, 0.5))
  const ys = [...litsDe(-0.1, 0.6, 0.7, q), ...litsDe(0.6, H, pas, q + 3).slice(1)]
  for (let i = 0; i < 4; i++) {
    const f: Nappe = (u, y, e) => {
      // le pied déborde, puis la tour s'amincit
      const c = y < 0.62 ? w / 2 + 0.09 : w / 2 - (y - 0.6) * 0.028
      return [(u / (w / 2)) * c, y, c - 0.07 + e]
    }
    a.dans(x, 0, 0, (i * PI) / 2, () => assises(m, f, -w / 2, w / 2, ys, { mat: MAT.ROCHE, t: (_, y, g) => nuancer(CYCLOPE, (y < 0.6 ? 0.74 : 0.84) + de(g, 15) * 0.28), s: 0.09, large: [0.7, 1.6], g: q * 97 + i * 31, double: 0.2 }))
  }
  m.boite(x, H - 0.02, 0, w + 0.24, 0.16, w + 0.24, MAT.PIERRE, nuancer(CYCLOPE_CLAIR, 1.1), true)
  for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) if (u || v) taille(m, x + u * 0.88, H + 0.12, v * 0.88, 0.48, 0.44 + de(u + q, v + 3) * 0.12, 0.48, MAT.ROCHE, nuancer(CYCLOPE, 0.9 + de(u + q, v + 9) * 0.2), q * 9 + u * 3 + v, 0.05)
  a.brasero(x, 0, H + 0.14, 1)
  a.drapeau(x + 0.55, H + 0.14, 0.5, 2.1, q % 2 ? P.rouge : P.bleu)
  for (const s of [-1, 1]) {
    k.bouclier(x, 3.35, s * (w / 2 + 0.06), 0.36, s as 1 | -1, C.bronze)
    a.dans(x, 0, 0, s > 0 ? 0 : PI, () => k.tenture(0, 2.85, w / 2 + 0.12, 0.8, 1.7, q % 2 ? P.rouge : P.bleu))
  }
}

/** d'une tour à l'autre, par-dessus la rue : l'anneau ne s'interrompt pas, et la rue reste libre dessous */
function portique(k: Macon, lg: number, niveau: number, h: number, q: number): void {
  const { m } = k
  if (niveau < 2) {
    // deux poteaux, un linteau, des fanions : on entre au cœur de la ville
    const y = 2.62
    for (const z of [-0.2, 0.2]) m.poutre([-lg / 2 - 0.3, y, z], [lg / 2 + 0.3, y, z], 0.09, MAT.BOIS, C.bois, 8)
    for (let x = -lg / 2 + 0.3; x < lg / 2; x += 0.5) m.boite(x, y + 0.07, 0, 0.2, 0.07, 0.8, MAT.BOIS, C.boisClair, true)
    for (const s of [-1, 1]) k.tenture((s * lg) / 4, y - 0.08, 0.3, 0.44, 0.5, s * (q % 2 ? 1 : -1) > 0 ? P.rouge : P.bleu)
    return
  }
  const y = h - 0.12
  for (const z of [-0.55, 0, 0.55]) m.poutre([-lg / 2 - 0.2, y - 0.12, z], [lg / 2 + 0.2, y - 0.12, z], 0.12, MAT.BOIS, C.boisSombre, 6)
  const nb = Math.max(4, Math.round(lg / 0.34))
  for (let i = 0; i < nb; i++) m.boite(-lg / 2 + ((i + 0.5) * lg) / nb, y, 0, lg / nb - 0.03, 0.09, 1.6, MAT.BOIS, nuancer(C.boisClair, 0.85 + de(i, q + 60) * 0.25), true)
  for (const s of [-1, 1]) {
    m.boite(0, y + 0.09, s * 0.72, lg, 0.55, 0.12, MAT.BOIS, C.bois, true)
    for (let i = 0; i < nb; i += 3) m.boite(-lg / 2 + ((i + 1) * lg) / nb, y + 0.64, s * 0.72, 0.5, 0.32, 0.12, MAT.BOIS, C.bois, true)
    // des boucliers pendus au parapet, comme au bord d'une nef
    for (let i = 0; i < 3; i++) k.bouclier(((i - 1) * lg) / 3.4, y + 0.38, s * 0.8, 0.27, s as 1 | -1, [P.rouge, C.bronze, P.bleu][i])
    // les contrefiches portent le tablier sans gêner la rue
    m.poutre([s * (lg / 2 + 0.05), 1.75, 0], [s * (lg / 2 - 0.85), y - 0.14, 0], 0.09, MAT.BOIS, C.boisSombre, 6)
  }
}

/** un bloc à peine équarri : ses arêtes sont rabattues, son front bombe */
function pierreRude(m: Maillage, w: number, h: number, d: number, s: number, mat: number, t: Teinte, g: number): void {
  const f: Nappe = (u, y, e) => [u * s, y, (0.1 - d / 2 + e) * s]
  bloc(m, f, -w / 2, w / 2, 0, h, d - 0.1, mat, t, g + (s > 0 ? 0 : 7), 1.25, 0.6)
}

// ── la citerne secrète ──────────────────────────────────────────────────────

/** l'axe de la descente : elle part de la ville et s'enfonce vers le mur, au nord-ouest */
const RAYON = (2 * PI) / 384
export const CITERNE = { a: 228 * RAYON - 2 * PI, r: 23.2, demi: 0.8, z0: 0.9, pas: 0.34, haut: 0.22, marches: 9, z1: 4.72 }

/** dans le repère de la citerne : le long du mur, puis vers lui */
function enCiterne(x: number, z: number): [number, number] {
  const [c, s] = [cos(CITERNE.a), sin(CITERNE.a)]
  return [-x * s + z * c, x * c + z * s - CITERNE.r]
}
export const dansCiterne = (x: number, z: number): boolean => {
  const [u, v] = enCiterne(x, z)
  return Math.abs(u) < 1.2 && v > 0.45 && v < 7
}
/** la marche qui porte ici, ou null hors de l'escalier */
export function marcheCiterne(x: number, z: number): number | null {
  const [u, v] = enCiterne(x, z)
  if (Math.abs(u) > CITERNE.demi || v < CITERNE.z0 || v > 6.8) return null
  return -CITERNE.haut * Math.min(CITERNE.marches, Math.floor((v - CITERNE.z0) / CITERNE.pas) + 1)
}
/** le pays du chef quand la citerne est creusée : sous la terre, ni la mer ni le sol ne l'arrêtent */
export function paysCreuse(chef: { px: number; pz: number }): Pays {
  const dessous = () => dansCiterne(chef.px, chef.pz)
  return {
    hauteur: (x, z, douve) => marcheCiterne(x, z) ?? hauteur(x, z, douve),
    get eau() {
      return dessous() ? -9 : Y_EAU
    },
    get fond() {
      return dessous() ? -4 : -0.1
    },
  }
}
/** on n'a pas creusé sous un arbre : ce qui poussait sur la citerne ou devant elle est arraché */
export function degager(semis: Record<string, Float32Array>): Record<string, Float32Array> {
  return Object.fromEntries(Object.entries(semis).map(([k, v]) => {
    const garde: number[] = []
    for (let i = 0; i < v.length; i += 12) {
      const [u, w] = enCiterne(v[i], v[i + 2])
      if (Math.abs(u) > 2.3 || w < -3.2 || w > 8) for (let j = 0; j < 12; j++) garde.push(v[i + j])
    }
    return [k, garde.length === v.length ? v : new Float32Array(garde)]
  }))
}
/** ouvre le sol de la ville au-dessus de l'escalier */
export function percerTerrain(m: Maillage): Maillage {
  const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset)
  const l: number[] = []
  for (let t = 0; t < m.idx.length; t += 3) {
    let [x, z] = [0, 0]
    for (let j = 0; j < 3; j++) {
      x += f[m.idx[t + j] * 8] / 3
      z += f[m.idx[t + j] * 8 + 2] / 3
    }
    const r = Math.hypot(x, z)
    const d = Math.atan2(sin(Math.atan2(z, x) - CITERNE.a), cos(Math.atan2(z, x) - CITERNE.a))
    if (r > 24 && r < 30 && Math.abs(d) < 4 * RAYON) continue
    l.push(m.idx[t], m.idx[t + 1], m.idx[t + 2])
  }
  m.idx = l
  return m
}

export function citerne(n: number): Decor {
  const a = new Atelier(new Maillage(151 + n))
  const { m } = a
  const k = new Macon(a, n, tracer(n, 0, []), [], [])
  const { t, clair, sombre, mat } = PIERRES[n]
  const { demi, z0, pas, haut, marches, z1 } = CITERNE
  const pierre = mat === MAT.MOELLON ? MAT.ROCHE : MAT.ENDUIT
  a.dans(cos(CITERNE.a) * CITERNE.r, 0, sin(CITERNE.a) * CITERNE.r, PI / 2 - CITERNE.a, () => {
    const fin = 6.7
    // les marches, creusées au milieu par les porteuses d'eau ; les dernières s'enfoncent sous l'eau
    for (let i = 0; i < marches + 5; i++) {
      const y = -haut * (i + 1)
      const c = nuancer(clair, 0.92 - i * 0.03 + de(i, 1) * 0.08)
      const z = z0 + (i < marches ? i * pas : z1 - z0 + (i - marches) * pas)
      const l = i === marches - 1 ? z1 - z : pas + 0.02
      m.boite(0, y - 0.4, z + l / 2, 2 * demi + 0.1, 0.4, l, MAT.PIERRE, i < marches ? c : nuancer(c, 0.6))
    }
    m.quad([-demi, -2.16, fin], [demi, -2.16, fin], [demi, -2.16, z1 - 0.02], [-demi, -2.16, z1 - 0.02], MAT.BRONZE, [44, 92, 96])
    // les parois et leur encorbellement : chaque assise avance sur la précédente
    const lits: [number, number, number][] = [[-3.4, -1.5, 0], [-1.5, -0.7, 0], [-0.7, 0.05, 0], [0.05, 0.62, 0], [0.62, 1.12, 0], [1.12, 1.42, 0.14], [1.42, 1.7, 0.32], [1.7, 1.96, 0.52], [1.96, 2.2, 0.8]]
    lits.forEach(([y0, y1, av], j) => {
      for (const s of [-1, 1]) {
        const nb = 6
        for (let i = 0; i < nb; i++) {
          const [q0, q1] = [0.5 + ((fin - 0.4) * i) / nb, 0.5 + ((fin - 0.4) * (i + 1)) / nb]
          const e = 0.62
          const c = nuancer(j < 3 ? sombre : t, (j < 2 ? 0.72 : 0.9) + de(j * 9 + i, 3 + s) * 0.16)
          m.boite(s * (demi - av + e / 2 + 0.03), y0, (q0 + q1) / 2, e, y1 - y0, q1 - q0, j < 2 ? MAT.ROCHE : mat, nuancer(c, 0.55), true)
          // la face qu'on frôle en descendant : chaque pierre a son bombé, polie à hauteur d'épaule
          const x0 = demi - av + 0.03 + de(j * 9 + i, s) * 0.02
          bloc(m, (u, y, v) => [s * (x0 - v), y, u], q0, q1, y0, y1, 0.05, j < 2 || mat === MAT.MOELLON ? MAT.ROCHE : MAT.ENDUIT, c, j * 9 + i * 3 + s, 1, 0.42)
        }
      }
    })
    m.boite(0, -3.4, fin + 0.3, 2.6, 5.6, 0.5, MAT.ROCHE, nuancer(sombre, 0.8))
    // le tertre : la terre qu'on en a tirée recouvre la voûte, et l'herbe l'a pris
    const dos: [number, number][] = [[2.3, -0.06], [1.95, 0.7], [1.5, 1.55], [0.85, 2.2], [0, 2.42]]
    const S = 9
    const terre = hex('#8d7f52')
    const pt = (i: number, q: number, s: number): V3 => {
      const [x, y] = dos[q]
      const u = i / S
      const g = 1 + (de(i * 5 + q, s) - 0.5) * 0.08
      return [s * x * g, y < 0 ? y : y * (1 - 0.12 * u) * g, 0.72 + u * (fin + 0.5 - 0.72)]
    }
    for (const s of [-1, 1])
      for (let i = 0; i < S; i++)
        for (let q = 0; q < dos.length - 1; q++) {
          const f: [V3, V3, V3, V3] = [pt(i + 1, q, s), pt(i, q, s), pt(i, q + 1, s), pt(i + 1, q + 1, s)]
          m.quad(...(s > 0 ? f : ([f[1], f[0], f[3], f[2]] as typeof f)), q === 0 ? MAT.MOELLON : MAT.ROCHE, nuancer(q === 0 ? t : terre, 0.86 + de(i * 7 + q, s + 5) * 0.2))
          if (q > 0 && de(i * 7 + q, s + 8) < 0.75) k.touffe(...(f[2].map((v, j) => (v + f[0][j]) / 2) as unknown as V3), 0.2 + de(i, q + s) * 0.2, i * 9 + q + s)
        }
    for (let q = 0; q < dos.length - 1; q++) m.quad(pt(S, q, 1), pt(S, q + 1, 1), pt(S, q + 1, -1), pt(S, q, -1), MAT.ROCHE, terre)
    // l'entrée : deux jambages, un linteau énorme et son triangle de décharge
    for (const s of [-1, 1]) {
      // trois tambours par jambage, un mur en gradins de chaque côté, et le linteau d'une seule pièce
      for (const [j, [y0, y1]] of [[-0.1, 0.5], [0.5, 0.96], [0.96, 1.54]].entries()) taille(m, s * (demi + 0.34 + (de(j, s) - 0.5) * 0.03), y0, 0.5, 0.68, y1 - y0, 0.64, pierre, nuancer(clair, 0.88 + de(j, 20 + s) * 0.14), 31 + j * 7 + s, 0.045)
      for (const [j, [y0, y1, l]] of [[-0.1, 0.34, 0.86], [0.34, 0.72, 0.8], [0.72, 1.06, 0.6]].entries()) taille(m, s * (demi + 0.64 + l / 2), y0, 0.62, l, y1 - y0 + 0.03, 0.54, MAT.ROCHE, nuancer(t, 0.84 + de(j, 24 + s) * 0.2), 61 + j * 7 + s, 0.055)
      taille(m, s * 0.9, 1.86, 0.55, 0.92, 0.36, 0.52, pierre, nuancer(t, 0.94), 81 + s, 0.05)
    }
    taille(m, 0, 1.5, 0.46, 3.04, 0.4, 0.76, pierre, clair, 91, 0.05)
    m.quad([-0.45, 1.88, 0.6], [0.45, 1.88, 0.6], [0, 2.42, 0.62], [0, 2.42, 0.62], MAT.ENDUIT, nuancer(P.bleu, 0.9))
    // le treuil barre le palier : on puise d'ici, on ne va pas plus loin
    for (const s of [-1, 1]) m.boite(s * (demi - 0.06), -2, z1, 0.14, 1.3, 0.16, MAT.BOIS, C.boisSombre)
    m.poutre([-demi, -0.88, z1], [demi, -0.88, z1], 0.075, MAT.BOIS, C.bois, 8)
    m.poutre([-demi, -1.42, z1], [demi, -1.42, z1], 0.035, MAT.BOIS, C.boisClair, 6)
    m.poutre([0.1, -0.92, z1 + 0.05], [0.1, -1.98, z1 + 0.18], 0.012, MAT.CHAUME, C.chaume, 4)
    a.dans(0.1, -2.24, z1 + 0.2, 0, () => m.tour(0, 0, 0, [[0.1, 0], [0.14, 0.12], [0.12, 0.26], [0.1, 0.26], [0.09, 0.2]], 9, MAT.BRONZE, C.bronze))
    // deux torches, et des hydries en attente sur le palier et à la porte
    for (const [x, y, z] of [[demi - 0.03, 0.55, 1.7], [-demi + 0.03, -0.55, 3.9]]) {
      m.poutre([x, y, z], [x - Math.sign(x) * 0.13, y + 0.2, z], 0.025, MAT.BRONZE, C.bronze, 5)
      a.flamme(x - Math.sign(x) * 0.14, y + 0.2, z, 0.26, 1.7)
    }
    a.amphore(-0.55, z1 - 0.25, 0.5, -haut * marches)
    for (const [x, z, q] of [[1.5, 0.05, 0.8], [1.95, -0.1, 0.62], [-1.7, 0, 0.75]]) a.amphore(x, z, q)
    // le seuil : cinq dalles, la troisième creusée par les genoux de celles qui se chargent
    for (let i = 0; i < 5; i++) taille(m, -1.29 + i * 0.645, -0.14, -0.05 + (de(i, 31) - 0.5) * 0.05, 0.65, 0.18 - (i === 2 ? 0.02 : 0), 1.16, MAT.ENDUIT, nuancer(clair, 0.78 + de(i, 32) * 0.16), 101 + i, 0.03, [0, 1, 2, 3, 4])
    for (const s of [-1, 1]) k.touffe(s * 1.72, 0, 0.2, 0.22, 9 + s)
    a.fumee(0, 2.3, 1.2, 0.12)
  })
  return a
}

/** ce qui se dresse dans la ville ; `o` : ce qui y est déjà */
export const batirOuvrages = (n: number, p: Payes, o: Obstacles | null): Decor[] => finir(ouvrager(n, p, o))
function* ouvrager(n: number, p: Payes, o: Obstacles | null): Generator<void, Decor[]> {
  const l: Decor[] = []
  if (n < 2) return l
  if (p.acropole) l.push(yield* acropole(n, p.acropole, o))
  yield
  if (p.citerne) l.push(citerne(n))
  return l
}
/** les ouvrages, prêts à poser, et la ville où l'on bute contre eux : le tout sans arrêter l'image */
export function* elever(n: number, p: Payes, nus: Obstacles): Generator<void, { decors: Decor[]; obstacles: Obstacles }> {
  const decors = yield* ouvrager(n, p, nus)
  for (const d of decors) {
    yield
    yield* appreter(d.m)
  }
  yield
  return { decors, obstacles: yield* nus.etendre(decors.map((d) => d.m)) }
}
function finir<T>(g: Generator<void, T>): T {
  for (;;) {
    const q = g.next()
    if (q.done) return q.value
  }
}

// ── les pièces mobiles ──────────────────────────────────────────────────────

/** l'os 18 incline une pièce autour de son axe X, de l'angle passé en `marche` */
const PIVOT = 18
const tailler = (f: (m: Maillage, a: Atelier) => void, os = 0) => () => {
  const m = new Maillage(23)
  m.os = os
  f(m, new Atelier(m))
  return m
}

/** longueur d'un bras de scorpion, du ressort à l'encoche */
export const BRAS = 0.8
/** la corde se dessine à cette longueur, puis se met à l'échelle */
export const PIECES_DEFENSE: [string, () => Maillage, boolean][] = [
  // le fût, son pivot à l'origine : il bat vers +Z
  ['d-fut', tailler((m) => {
    m.poutre([0, 0.06, -1.05], [0, 0.22, 0.95], 0.08, MAT.BOIS, C.bois, 4)
    m.poutre([0, 0.17, -0.9], [0, 0.32, 0.98], 0.03, MAT.BOIS, C.boisClair, 4)
    m.boite(0, -0.06, 0.6, 0.62, 0.09, 0.26, MAT.BOIS, C.boisSombre, true)
    m.boite(0, 0.5, 0.6, 0.62, 0.08, 0.26, MAT.BOIS, C.boisSombre, true)
    for (const s of [-1, 1]) {
      m.cylindre(s * 0.2, -0.1, 0.6, 0.08, 0.72, 10, MAT.CHAUME, hex('#6b4f35'))
      for (const y of [-0.12, 0.56]) m.cylindre(s * 0.2, y, 0.6, 0.11, 0.07, 10, MAT.BRONZE, C.bronze)
      m.boite(s * 0.31, 0.02, 0.6, 0.04, 0.5, 0.22, MAT.BRONZE, C.bronze)
      m.poutre([s * 0.12, 0.05, -0.98], [s * 0.05, 0.06, -0.98], 0.06, MAT.BRONZE, C.bronze, 8)
    }
    m.poutre([-0.17, 0.05, -0.98], [0.17, 0.05, -0.98], 0.035, MAT.BOIS, C.boisSombre, 6)
  }, PIVOT), true],
  // les barres du treuil, qui tournent autour de leur axe
  ['d-treuil', tailler((m) => {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.poutre([s * 0.17, 0, 0], [s * 0.17, cos(i * 1.571) * 0.24, sin(i * 1.571) * 0.24], 0.017, MAT.BOIS, C.boisClair, 5)
  }, PIVOT), false],
  ['d-bras', tailler((m) => {
    m.poutre([0, 0, -0.06], [0, 0, BRAS], 0.055, MAT.BOIS, C.boisClair, 7, 0.03)
    for (const z of [0.12, 0.4]) m.poutre([0, 0, z], [0, 0, z + 0.05], 0.058, MAT.CHAUME, C.chaume, 7)
    m.sphere(0, 0, BRAS - 0.02, 0.045, MAT.BRONZE, C.bronze, 7)
  }, PIVOT), true],
  ['d-corde', tailler((m) => m.poutre([0, 0, 0], [0, 0, 1], 0.014, MAT.UNI, C.creme, 4), PIVOT), false],
  // le chariot et sa griffe, qui tirent la corde
  ['d-griffe', tailler((m) => {
    m.boite(0, 0, 0, 0.1, 0.07, 0.24, MAT.BRONZE, C.bronze, true)
    m.boite(0, 0.05, 0.03, 0.05, 0.08, 0.06, MAT.BRONZE, C.or, true)
  }, PIVOT), false],
  // le trait : un javelot ferré, long comme l'avant-bras d'un homme deux fois
  ['d-trait', tailler((m) => {
    m.poutre([0, 0, -0.62], [0, 0, 0.5], 0.026, MAT.BOIS, C.boisClair, 6)
    m.poutre([0, 0, 0.48], [0, 0, 0.78], 0.052, MAT.BRONZE, C.bronze, 6, 0.004)
    for (let i = 0; i < 3; i++) {
      const w = (i * 2 * PI) / 3 + PI / 2
      m.quad([0, 0, -0.62], [cos(w) * 0.12, sin(w) * 0.12, -0.66], [cos(w) * 0.12, sin(w) * 0.12, -0.42], [0, 0, -0.3], MAT.UNI, P.rouge)
      m.quad([0, 0, -0.3], [cos(w) * 0.12, sin(w) * 0.12, -0.42], [cos(w) * 0.12, sin(w) * 0.12, -0.66], [0, 0, -0.62], MAT.UNI, P.rouge)
    }
  }, PIVOT), false],
  // une demi-barre de porte, l'about au mur : à deux, elles plient sous le bélier
  ['d-barre', tailler((m) => {
    m.boite(0.5, -0.12, -0.03, 1.02, 0.24, 0.21, MAT.BOIS, nuancer(C.boisClair, 1.25), true)
    for (const x of [0.12, 0.9]) m.boite(x, -0.135, -0.03, 0.07, 0.27, 0.24, MAT.BRONZE, C.bronze, true)
  }), true],
  // la corbeille d'alarme, sur sa hampe ; la flamme est une pièce à part
  ['d-fanal', tailler((m) => {
    m.poutre([0, 0, 0], [0, 1.5, 0], 0.045, MAT.BOIS, C.boisSombre, 6)
    m.tour(0, 1.42, 0, [[0.08, 0], [0.24, 0.1], [0.32, 0.36], [0.28, 0.36], [0.2, 0.12]], 10, MAT.BRONZE, C.bronze)
    for (let i = 0; i < 5; i++) m.poutre([cos(i * 1.26) * 0.16, 1.58, sin(i * 1.26) * 0.16], [-cos(i * 1.26) * 0.12, 1.86, -sin(i * 1.26) * 0.12], 0.045, MAT.BOIS, C.noir, 5)
  }), true],
  ['d-flamme', tailler((_, a) => a.flamme(0, 0, 0, 1, 0)), false],
  // la salpinx : un long tube droit, tenu devant la bouche
  ['d-trompe', tailler((m) => {
    m.poutre([0, 0, 0.1], [0, 0.02, 1.02], 0.014, MAT.BRONZE, C.or, 7, 0.02)
    m.poutre([0, 0.02, 1.02], [0, 0.025, 1.16], 0.02, MAT.BRONZE, C.or, 9, 0.085)
  }, PIVOT), false],
  // la passerelle de la poterne : des planches qu'on pousse par-dessus la douve
  ['d-passerelle', tailler((m) => {
    for (const s of [-0.42, 0.42]) m.poutre([s, -0.09, 0], [s, -0.09, 5], 0.075, MAT.BOIS, C.bois, 6)
    for (let i = 0; i < 17; i++) m.boite((de(i, 1) - 0.5) * 0.08, -0.03, 0.15 + i * 0.295, 1.16 + de(i, 2) * 0.12, 0.05, 0.26, MAT.BOIS, nuancer(de(i, 3) < 0.3 ? P.boisGris : C.boisClair, 0.8 + de(i, 4) * 0.3), true)
  }), true],
  ['d-pierre', tailler((m) => m.sphere(0, 0, 0, 0.5, MAT.ROCHE, C.pierreClaire, 7, 0.42)), false],
]
/** ce que le bélier a fait aux vantaux : entiers, fendus, éventrés */
export const ETATS = [0, 0.45, 0.95]
export const VANTAUX = ETATS.flatMap((_, i) => [`d-vantail${i}`, `d-vantail${i}b`])
export function* vantauxDe(n: number): Generator<[string, Maillage], void> {
  for (const [i, nom] of VANTAUX.entries()) {
    const m = new Maillage(29)
    vantail(m, n, ETATS[i >> 1], undefined, i % 2 > 0)
    // des planches debout : le fil court de bas en haut
    const o = m.tampon()
    for (let j = 0; j < m.n; j++) if (o[j * PAS + 28] === MAT.BOIS) o[j * PAS + 30] = 2
    yield [nom, m]
  }
  yield ['d-poterne', poterneDe(n)]
}
/** un seul vantail ferme la poterne : le gond à l'origine, deux rayons de large */
function poterneDe(n: number): Maillage {
  const m = new Maillage(31)
  const { r, ys } = BAIE_POTERNE
  const nb = 6
  for (let i = 0; i < nb; i++) {
    const [p, q] = [(i / nb) * 2 * r, ((i + 1) / nb) * 2 * r]
    const haut = (x: number) => ys + Math.sqrt(Math.max(0, r * r - (x - r) ** 2))
    const c = nuancer(C.boisSombre, 0.9 + de(i, 5) * 0.3)
    m.quad([p, 0, 0.05], [q, 0, 0.05], [q, haut(q), 0.05], [p, haut(p), 0.05], MAT.BOIS, c, i)
    m.quad([q, 0, -0.05], [p, 0, -0.05], [p, haut(p), -0.05], [q, haut(q), -0.05], MAT.BOIS, c, i)
  }
  m.quad([2 * r, 0, 0.05], [2 * r, 0, -0.05], [2 * r, ys, -0.05], [2 * r, ys, 0.05], MAT.BOIS, C.boisSombre)
  for (const y of [0.35, 1.2]) for (const z of [-0.06, 0.06]) m.boite(r, y, z, 2 * r - 0.1, 0.08, 0.025, n >= 3 ? MAT.BRONZE : MAT.UNI, n >= 3 ? C.bronze : hex('#4a4038'), true)
  return m
}

/** où se tiennent les scorpions, dans le repère du monde : x, plancher, z, demi-largeur et demi-profondeur de la terrasse */
export function engins(n: number): { p: V3; w: number; d: number }[] {
  const l = LIEUX.redoute
  if (n <= 1) return n === 1 ? [{ p: [l.x, 2.1, l.z + 0.2], w: 1.35, d: 1.2 }] : []
  const w = 6 + n * 0.7
  return Array.from({ length: n }, (_, i) => ({ p: [l.x - w / 2 + (w * (i + 0.5)) / n, [0, 0, 2.1, 2.9, 3.4][n], l.z + 0.55] as V3, w: w / 2 - 0.35, d: 1.5 }))
}
