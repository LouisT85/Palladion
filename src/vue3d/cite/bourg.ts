import { C, hasard, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { type Atelier, meler, nuancer, P, PI, cos, sin } from './commun'
import { bandelette, jarre, lien, OSIER, peau, pieu, TERRE, tors, troncAssis } from './hameau'
import { botte, bucrane, guirlande, palmette, postes, rosace, vase } from './ornements'
import { AUBIER, brelage, bribes, cheville, CORDE, doux, eclat, ECORCE, fil, flou, madrier, nappe, SUIE, talus, tourner } from './traces'
import { ecu } from './statuaire'

/*
 * ═════════════════════════════════ LE BOURG ═════════════════════════════════
 *
 * Le deuxième âge : on équarrit, on assemble, on commence à peindre. Le bois est
 * taillé à l'herminette, donc jamais tout à fait droit ; entre les bois, la terre
 * gonfle en séchant. C'est ce relief-là, poutre en avant et torchis bombé, qui
 * fait qu'un pan de mur prend la lumière au lieu de la renvoyer d'un bloc.
 *
 * Comme au hameau, chaque ouvrage tire dans sa propre graine.
 */

const GRIS: Teinte = [128, 112, 90]
const BOUE: Teinte = [112, 88, 62]

/**
 * Une pièce équarrie à demi noyée dans le mur : cinq faces, celle du dos ne se voit
 * pas. `n` : vers où elle sort, de `e` ; `courbe` : la flèche du bois, en travers.
 */
export function equarri(m: Maillage, a: V3, b: V3, l: number, e: number, t: Teinte, n: V3, o: { g?: number; courbe?: number; pas?: number; bouts?: boolean } = {}): void {
  const g = o.g ?? a[0] * 5.3 + a[1] * 3.1 + b[0] * 7.9 + b[1] * 1.7 + a[2] * 2.3
  const d = norm(sub(b, a))
  const lat = norm(cross(n, d))
  const long = Math.hypot(...sub(b, a))
  const N = Math.max(1, Math.min(5, Math.round(long / (o.pas ?? 0.85))))
  const f = o.courbe ?? 0.014
  const ch = Math.min(0.022, l * 0.18)
  const P5: [number, number][] = [[-l / 2, -0.05], [-l / 2, e - ch], [-l / 2 + ch, e], [l / 2 - ch, e], [l / 2, e - ch], [l / 2, -0.05]]
  const F: [V3, number][] = [[[-1, 0, 0], 0.86], [[-0.7, 0.7, 0], 1.12], [[0, 1, 0], 1], [[0.7, 0.7, 0], 1.08], [[1, 0, 0], 0.86]]
  const en = (i: number, k: number): V3 => {
    const u = i / N
    const w = f * sin(u * PI) + (i && i < N ? (hasard(i, g) - 0.5) * 0.02 : 0)
    const larg = 1 + (hasard(i * 3 + 1, g) - 0.5) * 0.16
    const [x, y] = [P5[k][0] * larg + w, P5[k][1] + (k && k < 5 ? (hasard(i, g + 4) - 0.5) * 0.012 : 0)]
    return [a[0] + d[0] * long * u + lat[0] * x + n[0] * y, a[1] + d[1] * long * u + lat[1] * x + n[1] * y, a[2] + d[2] * long * u + lat[2] * x + n[2] * y]
  }
  let v = 0
  for (let k = 0; k < 5; k++) {
    const [q, c] = F[k]
    const nn: V3 = [lat[0] * q[0] + n[0] * q[1], lat[1] * q[0] + n[1] * q[1], lat[2] * q[0] + n[2] * q[1]]
    const h = Math.hypot(P5[k + 1][0] - P5[k][0], P5[k + 1][1] - P5[k][1])
    const base = m.n
    for (let i = 0; i <= N; i++) for (const s of [0, 1]) m.sommet(en(i, k + s), nn, nuancer(t, c * (0.9 + hasard(i, g + 7) * 0.2)), (i / N) * long + g, v + s * h, MAT.BOIS)
    for (let i = 0; i < N; i++) m.idx.push(base + i * 2, base + i * 2 + 2, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 1)
    v += h
  }
  // les bouts d'un poteau sont pris dans les sablières : on ne les taille que s'ils dépassent
  if (o.bouts ?? true) for (const [i, s] of [[0, -1], [N, 1]] as const) {
    const base = m.n
    for (const k of [0, 2, 3, 5]) m.sommet(en(i, k), [d[0] * s, d[1] * s, d[2] * s], nuancer(AUBIER, 0.8), P5[k][0], P5[k][1], MAT.BOIS)
    s > 0 ? m.idx.push(base, base + 2, base + 1, base, base + 3, base + 2) : m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
}

/** un panneau de torchis entre deux bois : il bombe, il se fend, il a été repris à la main */
function panneau(m: Maillage, x0: number, x1: number, y0: number, y1: number, z: number, t: Teinte, g: number, trou?: [u: number, v: number, r: number]): void {
  const [w, h] = [x1 - x0, y1 - y0]
  if (w < 0.08 || h < 0.08) return
  const [nu, nv] = [Math.max(2, Math.min(7, Math.round(w / 0.25))), Math.max(2, Math.min(5, Math.round(h / 0.27)))]
  // ce panneau-ci a été refait l'an dernier, celui d'à côté non
  const age = hasard(g, 3)
  const c0 = meler(nuancer(t, 1 + hasard(g, 1) * 0.1), TERRE, age > 0.7 ? 0.4 : age > 0.4 ? 0.16 : 0)
  const creux = (u: number, v: number) => (trou ? doux(0.98, 0.86, Math.hypot(((u - trou[0]) * w) / trou[2], ((v - trou[1]) * h) / trou[2] / 0.8) + 0.24 * flou(u * 6, v * 6, g)) : 0)
  const f0 = m.fil
  m.fil = 7
  nappe(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], trou ? nu * 2 : nu, trou ? nv * 2 : nv, MAT.ENDUIT, (u, v) => {
    const y = y0 + v * h
    let c = meler(c0, TERRE, doux(0.2, 0.42, flou(u * w * 2.1, v * h * 2.1, g)) * 0.34)
    c = meler(c, BOUE, doux(0.95 + 0.14 * flou(u * w * 5, 1, g), 0.45, y) * 0.62)
    c = nuancer(c, (1 - 0.24 * doux(1.6, 1.92, y)) * (0.88 + 0.12 * doux(0, 0.12, Math.min(u, 1 - u) * w)))
    c = nuancer(c, 1.12)
    return trou ? meler(c, [66, 48, 34], creux(u, v)) : c
  }, { u0: x0, v0: y0, relief: (u, v) => {
    const b = Math.min(1, Math.min(u, 1 - u) * w * 7) * Math.min(1, Math.min(v, 1 - v) * h * 7)
    return (0.014 + 0.03 * b + 0.016 * flou(u * w * 3, v * h * 3, g + 1)) * (1 - creux(u, v)) + 0.006
  } })
  m.fil = f0
}
/** ce que la croûte tombée laisse voir : des baguettes tressées sur leurs montants */
function clayonnage(m: Maillage, x: number, y: number, z: number, r: number, g: number): void {
  for (let i = -2; i <= 2; i++) fil(m, [[x + i * r * 0.42, y - r * 0.72, z, 0.014], [x + i * r * 0.42, y + r * 0.72, z, 0.013]], MAT.BOIS, nuancer(ECORCE, 1 + hasard(i + 3, g) * 0.4), 4)
  const n = Math.round((r * 1.5) / 0.05)
  for (let j = 0; j < n; j++) {
    const v = y - r * 0.74 + j * 0.05
    const l = r * (0.72 + hasard(j, g) * 0.35)
    fil(m, Array.from({ length: 9 }, (_, i) => [x - l + (i / 8) * 2 * l, v + (hasard(j, g + 1) - 0.5) * 0.02, z + (((i >> 1) + j) % 2 ? 0.014 : -0.008), 0.016]), MAT.BOIS, nuancer(OSIER, 0.75 + hasard(j, g + 2) * 0.45), 4)
  }
}

export interface PansDeBois {
  t: Teinte
  porte: number
  fen: number
  /** largeur de la porte */
  lp?: number
  pente: number
  graine: number
  /** le linteau : la couleur dont on l'a rechampi */
  vif: Teinte
}
/**
 * Les pans de bois d'une maison de bourg, posés sur les murs que `Atelier.maison` a
 * percés : sablières, poteaux, écharpes cintrées, torchis bombé dans chaque case, et
 * les pignons, l'un de planches, l'autre de terre.
 */
export function pansDeBois(a: Atelier, w: number, d: number, h: number, o: PansDeBois): void {
  const { m } = a
  // tout est plaqué sur des murs pleins : leur ombre suffit
  m.parure(() => ossature(a, w, d, h, o))
  // la fumée sort par une jarre sans fond, fichée dans la paille
  const [fx, fy] = [w * 0.2, h + o.pente]
  m.galbe(fx, fy - 0.12, 0, [[0.21, 0], [0.23, 0.12], [0.2, 0.3], [0.13, 0.42], [0.16, 0.5]], 11, MAT.UNI, nuancer(C.argile, 0.86), 1, 2)
  m.tour(fx, fy + 0.3, 0, [[0.15, 0.08], [0.11, 0.06], [0, 0.03]], 11, MAT.UNI, [38, 30, 26])
}
function ossature(a: Atelier, w: number, d: number, h: number, o: PansDeBois): void {
  const { m } = a
  const G = o.graine
  const H = (i: number, k = 0) => hasard(i, G + k)
  const BZ: V3 = [0, 0, 1]
  // du chêne fendu : brun où il est à l'abri, gris où il prend la pluie
  const bois = (i: number) => nuancer(meler(meler(C.boisSombre, C.bois, 0.7), GRIS, H(i, 5) * 0.55), 0.98 + H(i, 2) * 0.3)
  const lp = (o.lp ?? 0.8) / 2
  const yf = h * 0.42
  // le mur où la croûte est tombée : jamais la façade, on a sa fierté
  const malade = 1 + (G % 3)
  for (let i = 0; i < 4; i++) {
    const [l, p] = i % 2 ? [d, w] : [w, d]
    a.dans(0, 0, 0, (i * PI) / 2, () => {
      const z = p / 2
      const k = i * 40
      const coin = l / 2 - 0.05
      const [y0, y1] = [0.52, h - 0.15]
      // les baies : celles d'`Atelier.murs`, et les poteaux qui les serrent
      const baies: [number, number, number, number][] = i === 0 ? [[o.porte, lp + 0.02, 0, Math.min(1.65, h * 0.75)], [o.fen, 0.3, yf - 0.06, yf + Math.min(0.62, h * 0.3) + 0.1]] : (i === 2 && w > 2.6 ? [-w * 0.24, w * 0.24] : [0]).map((x) => [x, 0.28, yf, yf + 0.06 + Math.min(0.62, h * 0.3) * 0.9 + 0.1])
      const X = [-coin, coin]
      for (const [x, e] of baies) X.push(x - e - 0.06, x + e + 0.06)
      if (i === 2 && w > 2.6) X.push(0)
      X.sort((q, r) => q - r)
      // deux poteaux qui se touchent n'en font qu'un
      const xs = X.filter((x, j) => !j || x - X[j - 1] > 0.17 || Math.abs(x) === coin)
      for (let j = 0; j < xs.length - 1; j++) {
        const [g, r] = [xs[j] + 0.04, xs[j + 1] - 0.04]
        const cx = (g + r) / 2
        const b = baies.find(([x]) => Math.abs(x - cx) < 0.12)
        const n = G + k + j * 3
        if (!b) {
          const troue = i === malade && j === 0 && r - g > 0.45
          panneau(m, g, r, y0, y1, z, o.t, n, troue ? [0.52, 0.42, Math.min(0.27, (r - g) * 0.36)] : undefined)
          if (troue) a.fin((a) => clayonnage(a.m, g + (r - g) * 0.52, y0 + (y1 - y0) * 0.42, z + 0.022, Math.min(0.27, (r - g) * 0.36), n))
        } else {
          if (b[2] > y0 + 0.1) panneau(m, g, r, y0, b[2] - 0.05, z, o.t, n)
          if (y1 - b[3] > 0.12) panneau(m, g, r, b[3] + 0.02, y1, z, o.t, n + 1)
        }
      }
      // les bois : la sablière basse, les poteaux, la lisse, la sablière haute qui déborde
      const t = bois(k)
      if (i) equarri(m, [-l / 2 - 0.12, 0.47, z], [l / 2 + 0.12, 0.47, z], 0.13, 0.085, t, BZ, { courbe: 0.006 })
      else for (const [q, r] of [[-l / 2 - 0.12, o.porte - lp - 0.1], [o.porte + lp + 0.1, l / 2 + 0.12]]) equarri(m, [q, 0.47, z], [r, 0.47, z], 0.13, 0.085, t, BZ, { courbe: 0.004 })
      for (const [j, x] of xs.entries()) {
        const bord = Math.abs(x) >= coin - 0.01
        equarri(m, [x, bord || i || Math.abs(Math.abs(x - o.porte) - lp - 0.08) > 0.03 ? 0.42 : 0.1, z], [x + (bord ? 0 : (H(k + j, 8) - 0.5) * 0.05), h - 0.06, z], bord ? 0.17 : 0.13, bord ? 0.085 : 0.08, bois(k + j + 1), BZ, { g: G + k + j, courbe: bord ? 0.004 : (H(k + j, 9) - 0.5) * 0.05, bouts: false })
      }
      const lisse = (q: number, r: number, y: number) => r - q > 0.3 && equarri(m, [q, y, z], [r, y + (H(k + 30, 1) - 0.5) * 0.03, z], 0.1, 0.085, bois(k + 21), BZ, { bouts: false })
      // sur un grand pan la lisse casse la hauteur ; elle s'arrête aux baies
      for (let j = 0; j < xs.length - 1; j++) {
        const cx = (xs[j] + xs[j + 1]) / 2
        if (!baies.some(([x]) => Math.abs(x - cx) < 0.12)) {
          if (xs[j + 1] - xs[j] > 0.52) {
            // l'écharpe : un bois courbe, choisi pour l'être, du pied du poteau à la tête du mur
            const s = cx < 0 ? 1 : -1
            const [q, r] = s > 0 ? [xs[j] + 0.08, xs[j + 1] - 0.1] : [xs[j + 1] - 0.08, xs[j] + 0.1]
            equarri(m, [q, 0.56, z], [q + (r - q) * 0.94, h - 0.2, z], 0.115, 0.088, bois(k + j + 11), BZ, { courbe: s * 0.1, pas: 0.4, bouts: false })
          } else lisse(xs[j], xs[j + 1], 1.02)
        }
      }
      equarri(m, [-l / 2 - 0.17, h - 0.07, z], [l / 2 + 0.17, h - 0.07, z], 0.15, 0.1, bois(k + 31), BZ, { courbe: 0.012 })
      a.fin(({ m }) => {
        for (const x of xs) for (const y of [0.49, h - 0.09]) cheville(m, [x + 0.02, y, z + 0.086], BZ, 0.017, 0.02)
      })
    })
  }
  // les pierres du solin, posées comme elles venaient, la terre qui remonte contre elles
  a.apart(G + 7, (R) => {
    for (let i = 0; i < 4; i++) {
      const [l, p] = i % 2 ? [d, w] : [w, d]
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        const n = Math.round(l / 0.4)
        for (let j = 0; j <= n; j++) {
          const x = -l / 2 + (j / n) * l
          if (i === 0 && Math.abs(x - o.porte) < lp + 0.18) continue
          eclat(m, R, x + (R() - 0.5) * 0.08, R() < 0.35 ? 0.2 : 0.02, p / 2 + 0.07 + R() * 0.05, 0.17 + R() * 0.09, MAT.ROCHE, nuancer(meler(C.pierre, C.pierreClaire, R()), 0.74 + R() * 0.26), 0.19 + R() * 0.06, 0.68)
        }
      })
    }
  })
  pignons(a, w, d, h, o)
  // le linteau, plus lourd que le mur ne le demande, et le motif qu'on y a rechampi
  const yl = Math.min(1.65, h * 0.75)
  const z = d / 2
  equarri(m, [o.porte - lp - 0.3, yl + 0.06, z + 0.03], [o.porte + lp + 0.3, yl + 0.09, z + 0.03], 0.19, 0.11, bois(77), BZ, { courbe: 0.02 })
  const nb = 7
  for (let i = 0; i < nb; i++) {
    const x = o.porte - lp - 0.08 + ((i + 0.5) * (lp * 2 + 0.16)) / nb
    const q = m.sommet([x - 0.05, yl + 0.03, z + 0.152], BZ, o.vif, 0, 0, MAT.UNI)
    m.sommet([x + 0.05, yl + 0.03, z + 0.152], BZ, o.vif, 0, 0, MAT.UNI)
    m.sommet([x, yl + 0.12, z + 0.152], BZ, i % 2 ? P.creme : o.vif, 0, 0, MAT.UNI)
    m.idx.push(q, q + 1, q + 2)
  }
}

/** les deux pignons : l'un bardé de planches grises, l'autre de torchis entre poinçon et contrefiches */
function pignons(a: Atelier, w: number, d: number, h: number, o: PansDeBois): void {
  const { m } = a
  const G = o.graine
  const BZ: V3 = [0, 0, 1]
  for (const s of [-1, 1]) a.dans(0, 0, 0, (s * PI) / 2, () => {
    const z = w / 2
    const toit = (x: number) => h + o.pente * (1 - Math.abs(x) / (d / 2)) - 0.07
    if ((s > 0) === (G % 2 > 0)) {
      const n = Math.round(d / 0.19)
      const l = d / n
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [-d / 2 + i * l + 0.012, -d / 2 + (i + 1) * l - 0.012]
        const b = h - 0.02 - hasard(i, G + 3) * 0.07
        const e = z + 0.05 + hasard(i, G + 4) * 0.022
        const c = nuancer(meler(meler(P.boisGris, C.boisClair, 0.35), C.bois, hasard(i, G + 5) * 0.6), 0.92 + hasard(i, G + 6) * 0.42)
        const [q0, q1] = [Math.max(b + 0.02, toit(x0)), Math.max(b + 0.02, toit(x1))]
        m.quad([x1, b, e], [x1, q1, e], [x0, q0, e], [x0, b, e], MAT.BOIS, c, i * 1.3, 0)
        for (const [x, u, q] of [[x0, -1, q0], [x1, 1, q1]] as const) u < 0 ? m.quad([x, b, z], [x, b, e], [x, q, e], [x, q, z], MAT.BOIS, nuancer(c, 0.45)) : m.quad([x, b, e], [x, b, z], [x, q, z], [x, q, e], MAT.BOIS, nuancer(c, 0.45))
      }
      equarri(m, [-d * 0.29, h + o.pente * 0.36, z + 0.05], [d * 0.29, h + o.pente * 0.37, z + 0.05], 0.11, 0.06, nuancer(C.boisSombre, 1.1), BZ)
    } else {
      // la terre du pignon : un éventail de panneaux, plus abrités donc plus clairs
      const n = 8
      const f0 = m.fil
      m.fil = 7
      const base = m.n
      for (let i = 0; i <= n; i++) for (let j = 0; j <= 3; j++) {
        const x = (-d / 2 + 0.05) + (i / n) * (d - 0.1)
        const y = h + (toit(x) - h) * (j / 3)
        const e = 0.02 + 0.03 * sin((j / 3) * PI) * Math.min(1, (toit(x) - h) * 2) + 0.018 * flou(x * 3, y * 3, G)
        m.sommet([x, y, z + e], norm([0.25 * flou(x * 4, y * 4, G + 1), 0.25 * flou(x * 4, y * 4, G + 2), 1]), nuancer(meler(o.t, TERRE, 0.12 + 0.3 * doux(0, 0.5, flou(x * 2, y * 2, G))), 1.05 - 0.22 * (j / 3)), x, y, MAT.ENDUIT)
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
        const k = base + i * 4 + j
        m.idx.push(k, k + 4, k + 5, k, k + 5, k + 1)
      }
      m.fil = f0
      const c = (i: number) => nuancer(meler(C.boisSombre, C.bois, 0.7), 0.98 + hasard(i, G + 8) * 0.3)
      equarri(m, [0, h, z], [0.02, h + o.pente - 0.1, z], 0.13, 0.075, c(1), BZ)
      for (const u of [-1, 1]) equarri(m, [u * 0.07, h + 0.08, z], [u * d * 0.27, h + o.pente * 0.42, z], 0.11, 0.085, c(2 + u), BZ, { courbe: u * 0.05 })
    }
    // le jour du grenier, son petit volet
    const y = h + o.pente * 0.47
    m.quad([-0.13, y, z + 0.082], [0.13, y, z + 0.082], [0.13, y + 0.26, z + 0.082], [-0.13, y + 0.26, z + 0.082], MAT.FENETRE, C.noir)
    for (const [q, r, v, u] of [[-0.19, 0.19, y - 0.03, 0], [-0.19, 0.19, y + 0.29, 0], [y - 0.03, y + 0.3, -0.155, 1], [y - 0.03, y + 0.3, 0.155, 1]]) equarri(m, u ? [v, q, z + 0.06] : [q, v, z + 0.06], u ? [v, r, z + 0.06] : [r, v, z + 0.06], 0.065, 0.05, GRIS, BZ)
  })
}
/** la vie contre les murs du bourg : le banc, la réserve, ce qui sèche sous l'égout */
export function auPiedDuMur(a: Atelier, w: number, d: number, h: number, o: PansDeBois): void {
  a.fin((a) => {
    const { m } = a
    const z = d / 2
    const G = o.graine
    a.dans(o.fen, 0, z + 0.36, 0, () => a.apart(G + 21, (R) => troncAssis(m, R, 0.95, 0.13, C.bois, G % 2 > 0)))
    jarre(m, w / 2 - 0.1, 0, z + 0.34, 0.95, G)
    jarre(m, w / 2 + 0.2, 0, z + 0.08, 0.7, G + 1)
    for (let i = 0; i < 5; i++) botte(m, o.fen - 0.5 + i * 0.24, h - 0.16, z + 0.28, (i + G) % 3)
    tors(m, [o.fen - 0.62, h - 0.13, z + 0.28], [o.fen + 0.62, h - 0.12, z + 0.28], 0.016, C.boisClair, { seg: 4, jeu: 0.01 })
    if (G % 3 === 0) bucrane(m, o.porte, Math.min(1.65, h * 0.75) + 0.28, z + 0.1, 0.3, [222, 210, 184])
    else guirlande(m, [o.porte - 0.34, h * 0.75 + 0.2, z + 0.17], [o.porte + 0.34, h * 0.75 + 0.2, z + 0.17], 0.09, 0.035, P.feuille, o.vif, 9)
    a.dans(0, 0, 0, PI / 2, () => {
      // une peau à sécher sur le pignon, le van et la corde
      if (G % 2) peau(m, [[-d * 0.36, 0.74, w / 2 + 0.1], [-d * 0.36 + 0.55, 0.7, w / 2 + 0.1], [-d * 0.36 + 0.52, 1.46, w / 2 + 0.1], [-d * 0.36 + 0.02, 1.44, w / 2 + 0.1]], [184, 150, 110], { g: G, pli: 0.014 })
      a.panier(d * 0.34, w / 2 + 0.3, 1.1)
    })
    bribes(m, m.rnd, o.porte, 0.012, z + 0.5, 0.9, 26, [0.13, 0.011], [P.chaume, OSIER, [120, 96, 60]], { ez: 0.6 })
  })
}

/** le puits du bourg : des pierres ramassées, une margelle usée par les cordes, deux fourches et leur treuil */
export function puitsDuBourg(a: Atelier, x: number, z: number): void {
  const { m } = a
  a.dans(x, 0, z, 0, () => a.apart(631, (R) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 15; i++) {
      const b = ((i + (j % 2) * 0.5) / 15) * 2 * PI
      m.dans(sin(b) * 0.61, j * 0.15 - 0.04, cos(b) * 0.61, b, () => m.boite((R() - 0.5) * 0.02, 0, R() * 0.03, 0.25 + R() * 0.02, 0.145 + R() * 0.012, 0.2, MAT.ROCHE, nuancer(meler(C.pierre, C.pierreClaire, R()), 0.76 + R() * 0.32)))
    }
    for (let i = 0; i < 9; i++) {
      const b = (i / 9) * 2 * PI + 0.2
      m.dans(sin(b) * 0.62, 0.56, cos(b) * 0.62, b, () => {
        const [l, h] = [0.43 + R() * 0.02, 0.1 + R() * 0.03]
        madrier(m, [-l / 2, h / 2, 0], [l / 2, h / 2, 0], 0.32 + R() * 0.03, h, nuancer(C.pierreClaire, 0.88 + R() * 0.2), { mat: MAT.ROCHE, ch: 0.03 })
      })
    }
    m.tour(0, 0.1, 0, [[0.5, 0.5], [0.5, 0]].reverse() as [number, number][], 14, MAT.UNI, [46, 42, 36])
    m.tour(0, 0.2, 0, [[0.52, 0], [0, 0.004]], 14, MAT.BRONZE, [34, 52, 56])
    for (const s of [-1, 1]) {
      tors(m, [s * 0.84, -0.1, 0], [s * 0.72, 1.62, 0], 0.066, C.bois, { g: s + 5, seg: 7 })
      // la fourche porte le treuil
      for (const e of [-1, 1]) tors(m, [s * 0.725, 1.54, 0], [s * 0.7, 1.86, e * 0.15], 0.042, C.bois, { seg: 6, jeu: 0.01 })
      tors(m, [s * 0.95, -0.05, 0.42], [s * 0.77, 0.98, 0.03], 0.034, C.boisSombre, { seg: 5, jeu: 0.01 })
    }
    fil(m, [[-0.94, 1.71, 0, 0.05], [-0.3, 1.705, 0, 0.062], [0.3, 1.705, 0, 0.06], [0.94, 1.71, 0, 0.05]], MAT.BOIS, (k) => nuancer(C.boisClair, k % 3 ? 0.98 : 0.8), 8, { bouts: true })
    fil(m, [[0.9, 1.71, 0, 0.026], [0.9, 1.44, 0.16, 0.022], [1.08, 1.42, 0.17, 0.02]], MAT.BOIS, C.bois, 5, { bouts: true })
    brelage(m, [-0.02, 1.705, 0], [1, 0, 0], 0.078, 7, 0.032, CORDE)
    fil(m, [[0.08, 1.7, 0.09, 0.012], [0.085, 1.3, 0.09, 0.012], [0.08, 0.98, 0.09, 0.012]], MAT.UNI, CORDE, 4)
    // le seau : des douves et deux cercles d'osier
    m.tour(0.08, 0.68, 0.09, [[0.105, 0], [0.14, 0.24], [0.12, 0.24], [0.09, 0.05]], 10, MAT.BOIS, C.boisClair, true)
    for (const y of [0.74, 0.86]) m.tour(0.08, y, 0.09, [[0.12 + (y - 0.74) * 0.16, 0], [0.13 + (y - 0.74) * 0.16, 0.012], [0.122 + (y - 0.74) * 0.16, 0.025]], 10, MAT.UNI, OSIER)
    a.fin((a) => {
      const { m } = a
      jarre(m, -0.95, 0, -0.35, 0.62, 3)
      jarre(m, 0.92, 0, -0.42, 0.5, 5)
      m.tour(0.6, 0, 0.94, [[0.16, 0], [0.2, 0.17], [0.175, 0.17], [0.14, 0.04]], 10, MAT.BOIS, C.bois, true)
      // l'eau renversée a noirci la terre
      m.tour(0.28, 0.012, 0.86, [[0.4, 0], [0, 0.003]], 13, MAT.UNI, [96, 78, 58], false, 0.6)
    })
  }))
}
/** une pile de troncs, l'écorce dessus, la coupe claire au bout */
export function pileDeTroncs(a: Atelier, n: number, l: number): void {
  const { m } = a
  const r = 0.17
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n - j; i++, k++) {
    const [q, y] = [(i - (n - j - 1) / 2) * r * 2.04, r * 0.95 + j * r * 1.76]
    const e = (hasard(k, 41) - 0.5) * 0.22
    const c = meler(ECORCE, C.bois, hasard(k, 42) * 0.55)
    fil(m, [0, 0.35, 0.7, 1].map((u) => [-l / 2 + e + u * l, y, q + flou(u * 3, k, 4) * 0.012, r * (0.94 + hasard(k + u, 43) * 0.12)]), MAT.BOIS, (p, s) => nuancer(c, 0.78 + hasard(p * 11 + s, k) * 0.36), 9, { rug: (p, s) => flou(s * 2, p * 3, k) * 0.07 })
    for (const s of [-1, 1]) {
      const x = e + (s * l) / 2
      const o = m.sommet([x, y, q], [s, 0, 0], nuancer(AUBIER, 0.68), 0, 0, MAT.BOIS)
      for (let b = 0; b <= 9; b++) m.sommet([x + s * 0.004, y + cos(b * 0.698) * r * 0.97, q + sin(b * 0.698) * r * 0.97 * s], [s, 0, 0], nuancer(AUBIER, 0.92 + hasard(b, k) * 0.14), cos(b * 0.698) * r, sin(b * 0.698) * r, MAT.BOIS)
      for (let b = 0; b < 9; b++) m.idx.push(o, o + 1 + b, o + 2 + b)
    }
  }
  for (const s of [-1, 1]) pieu(m, 0, s * (n * r + 0.06), r * 2.6, 0.04, C.bois, s + 2)
}
/** la barre où l'on attache les bêtes, son auge creusée dans un tronc ; le long de z */
export function barreDAttache(a: Atelier, x: number, z: number, l: number): void {
  const { m } = a
  a.dans(x, 0, z, PI / 2, () => {
    for (const s of [-1, 1]) {
      tors(m, [(s * l) / 2, -0.1, 0], [(s * l) / 2, 1.06, 0], 0.07, C.bois, { g: s + 8 })
      brelage(m, [(s * l) / 2, 0.87, 0.02], [0.6, 0.7, 0], 0.1, 3, 0.034)
    }
    tors(m, [-l / 2 - 0.25, 0.86, 0.08], [l / 2 + 0.25, 0.88, 0.08], 0.05, C.boisClair, { g: 4 })
    madrier(m, [-l * 0.36, 0.2, 0.42], [l * 0.36, 0.2, 0.42], 0.4, 0.3, nuancer(C.bois, 0.8), { ch: 0.05 })
    m.boite(0, 0.352, 0.42, l * 0.62, 0.004, 0.27, MAT.BRONZE, [52, 66, 66])
    a.fin(({ m }) => {
      for (const u of [-0.3, 0.42]) fil(m, [[u, 0.9, 0.14, 0.012], [u + 0.03, 0.6, 0.2, 0.012], [u + 0.1, 0.46, 0.26, 0.012]], MAT.UNI, CORDE, 4, { bouts: true })
      bribes(m, m.rnd, 0, 0.012, 0.5, 1, 34, [0.17, 0.012], [P.chaume, OSIER], { ez: 0.5 })
    })
  })
}

// ── La stoa de bois ──────────────────────────────────────────────────────────

/** ce que le bourg ajoute à son portique : des bras sous la poutre, une frise peinte, des écus, de quoi s'asseoir */
export const parerLaStoa = (a: Atelier, w: number, d: number, h: number, nb: number, passage: number): void => a.m.parure(() => stoa(a, w, d, h, nb, passage))
function stoa(a: Atelier, w: number, d: number, h: number, nb: number, passage: number): void {
  const { m } = a
  const z = d / 2 - 0.15
  for (let i = 0; i < nb; i++) {
    const x = -w / 2 + 0.25 + ((w - 0.5) * i) / (nb - 1)
    for (const s of [-1, 1]) {
      if (Math.abs(x + s * 0.3) > w / 2 - 0.1) continue
      // le bras cintré qui soulage la portée ; l'enfant du charpentier y a peint des yeux
      madrier(m, [x + s * 0.09, h - 0.52, z], [x + s * 0.3, h - 0.2, z], 0.1, 0.1, nuancer(C.bois, 0.86), { haut: [0, 0, 1], ch: 0.02 })
      madrier(m, [x + s * 0.27, h - 0.24, z], [x + s * 0.44, h - 0.06, z], 0.1, 0.1, nuancer(C.bois, 0.92), { haut: [0, 0, 1], ch: 0.02 })
    }
  }
  // la frise : des vagues rouges sur un lait de chaux, entre deux baguettes
  const zf = d / 2 + 0.056
  m.quad([-w / 2, h + 0.03, zf], [w / 2, h + 0.03, zf], [w / 2, h + 0.27, zf], [-w / 2, h + 0.27, zf], MAT.BOIS, nuancer(P.creme, 0.94))
  postes(m, -w / 2 + 0.04, w / 2 - 0.04, h + 0.07, zf + 0.006, 0.15, P.rouge)
  for (const [y, t] of [[h + 0.02, P.bleu], [h + 0.265, P.bleu]] as const) m.boite(0, y, zf, w + 0.12, 0.03, 0.03, MAT.BOIS, t, true)
  for (const s of [-1, 1]) {
    m.boite((s * (w + 0.1)) / 2, h + 0.03, 0, 0.012, 0.24, d, MAT.BOIS, nuancer(P.creme, 0.86))
    m.dans((s * (w - 0.26)) / 2, h * 0.62, d * 0.24 + 0.17, 0, () => ecu(m, 0.27, s < 0 ? 'taureau' : 'soleil', s < 0 ? P.creme : P.rouge, 22))
  }
  a.fin((a) => {
    const { m } = a
    const f = -d / 2 + 0.26
    for (const s of [-1, 1]) {
      const x = s * (passage / 2 + (w / 2 - passage / 2) * 0.5)
      // des étoffes au mur du fond, les jarres des marchands dessous
      for (const [u, t] of [[-0.36, P.rouge], [0.36, P.bleu]] as const) {
        m.quad([x + u - 0.26, 1.2, f + 0.02], [x + u + 0.26, 1.2, f + 0.02], [x + u + 0.26, h - 0.28, f + 0.02], [x + u - 0.26, h - 0.28, f + 0.02], MAT.TISSU, t)
        for (const y of [1.26, 1.36, h - 0.42]) m.quad([x + u - 0.26, y, f + 0.026], [x + u + 0.26, y, f + 0.026], [x + u + 0.26, y + 0.035, f + 0.026], [x + u - 0.26, y + 0.035, f + 0.026], MAT.TISSU, P.creme)
      }
      tors(m, [x - 0.8, h - 0.27, f + 0.03], [x + 0.8, h - 0.27, f + 0.03], 0.018, C.boisClair, { seg: 5, jeu: 0.01 })
      vase(m, x - 0.62, 0.64, f + 0.22, 0.34, 'cratere', C.argile, C.noir)
      vase(m, x + 0.1, 0.64, f + 0.24, 0.3, 'lecythe', P.creme, P.rouge)
      a.panier(x + 0.55, f + 0.24, 0.8, undefined, 0.64)
      jarre(m, s * (w / 2 - 0.42), 0.22, 0.3, 0.8, s + 4)
      guirlande(m, [x - 0.62, h - 0.03, zf + 0.03], [x + 0.62, h - 0.03, zf + 0.03], 0.13, 0.045, P.feuille, P.rouge, 14)
    }
  })
}
/** la pierre où le crieur monte : trois assises bossuées, un coin poli par les pieds */
export function pierreDuCrieur(a: Atelier, x: number, z: number): void {
  const { m } = a
  a.dans(x, 0, z, 0, () => a.apart(97, (R) => {
    m.boite(0, 0, 0, 1.16, 0.4, 0.86, MAT.MOELLON, C.pierreClaire)
    for (let i = 0; i < 11; i++) {
      const b = (i / 11) * 2 * PI
      const q = 1 / Math.max(Math.abs(sin(b)) / 0.62, Math.abs(cos(b)) / 0.47)
      eclat(m, R, sin(b) * q, -0.02, cos(b) * q, 0.12 + R() * 0.05, MAT.ROCHE, nuancer(C.pierre, 0.8 + R() * 0.3), 0.1, 0.6)
    }
    madrier(m, [-0.68, 0.46, 0], [0.66, 0.46, 0.01], 1.02, 0.12, nuancer(C.pierreClaire, 0.98), { mat: MAT.ROCHE, ch: 0.035 })
    // la marche
    madrier(m, [-0.34, 0.1, 0.72], [0.34, 0.1, 0.72], 0.4, 0.2, nuancer(C.pierre, 1.05), { mat: MAT.ROCHE, ch: 0.04 })
  }))
}

// ── Le temple de bois peint ──────────────────────────────────────────────────

/** la colonne des palais d'outre-mer : rouge, plus forte en haut qu'en bas, un coussin noir sous le tailloir */
export function colonneRouge(a: Atelier, x: number, z: number, y: number, h: number, r: number): void {
  const { m } = a
  tourner(m, x, y - 0.02, z, [[r * 1.7, 0], [r * 1.75, 0.05], [r * 1.5, 0.1], [0, 0.105]], 14, MAT.PIERRE, C.pierre)
  const f = h * 0.86
  tourner(m, x, y, z, [[r * 0.8, 0.07], [r * 0.84, f * 0.3], [r * 0.97, f * 0.86], [r, f]], 14, MAT.BOIS, (b, v) => nuancer(P.rouge, (0.84 + 0.2 * doux(0, 0.6, v)) * (0.94 + 0.12 * flou(b * 3, v * 3, x))))
  // trois bagues, le coussin et sa ceinture d'or, le tailloir
  m.parure(() => {
    tourner(m, x, y + f, z, [[r * 1.02, -0.1], [r * 1.1, -0.085], [r * 1.1, -0.05], [r * 1.02, -0.035]], 14, MAT.UNI, P.creme)
    tourner(m, x, y + f, z, [[r * 1.02, -0.035], [r * 1.12, -0.02], [r * 1.12, 0.01], [r * 1.02, 0.02]], 14, MAT.UNI, P.bleu)
    tourner(m, x, y + f, z, [[r * 1.72, h * 0.043], [r * 1.79, h * 0.05], [r * 1.72, h * 0.057]], 16, MAT.BRONZE, C.or)
  })
  tourner(m, x, y + f, z, [[r * 1.04, 0.02], [r * 1.5, 0.06], [r * 1.72, h * 0.05], [r * 1.62, h * 0.08], [r * 1.2, h * 0.095]], 16, MAT.UNI, [52, 42, 44], { fin: 2 })
  m.boite(x, y + f + h * 0.09, z, r * 3.9, h * 0.05, r * 3.5, MAT.BOIS, P.rouge, true)
}
/** les cornes de consécration : deux par bout, taillées dans la pierre de la table */
export function cornes(m: Maillage, x: number, y: number, z: number, k: number, t: Teinte): void {
  for (const s of [-1, 1]) fil(m, [[x + s * 0.02 * k, y + 0.05 * k, z, 0.1 * k], [x + s * 0.2 * k, y + 0.08 * k, z, 0.105 * k], [x + s * 0.32 * k, y + 0.22 * k, z, 0.09 * k], [x + s * 0.35 * k, y + 0.42 * k, z, 0.06 * k], [x + s * 0.4 * k, y + 0.6 * k, z, 0.022 * k]], MAT.PIERRE, (i) => nuancer(t, 0.86 + i * 0.04), 7, { bouts: true })
}
/**
 * La parure du premier temple : `W` × `L` au sol, `y0` le haut des degrés, `H` les murs ;
 * la cella fait `cw` × `cl`, centrée en `cz`.
 */
export const parerLeTemple = (a: Atelier, W: number, L: number, y0: number, H: number, cw: number, cl: number, cz: number, pw: number): void => a.m.parure(() => peindreLeTemple(a, W, L, y0, H, cw, cl, cz, pw))
function peindreLeTemple(a: Atelier, W: number, L: number, y0: number, H: number, cw: number, cl: number, cz: number, pw: number): void {
  const { m } = a
  const BZ: V3 = [0, 0, 1]
  const bois = (i: number) => nuancer(C.boisSombre, 0.95 + hasard(i, 71) * 0.4)
  // les degrés : des blocs qu'on lit un à un, le nez usé au milieu
  a.apart(733, (R) => {
    for (let i = 0; i < 3; i++) {
      const [w, l] = [W + 2.2 - i * 0.6, L + 2.2 - i * 0.6]
      for (let c = 0; c < 4; c++) a.dans(0, 0, 0, (c * PI) / 2, () => {
        const [u, p] = c % 2 ? [l, w] : [w, l]
        for (let x = -u / 2; x < u / 2 - 0.05;) {
          const g = Math.min(u / 2 - x, 0.62 + R() * 0.5)
          const f = g < 0.3 ? u / 2 - x : g
          madrier(m, [x + 0.008, i * 0.32 + 0.24 + R() * 0.012, p / 2 - 0.12], [x + f - 0.008, i * 0.32 + 0.24 + R() * 0.012, p / 2 - 0.12], 0.3 + R() * 0.03, 0.17, nuancer(meler(C.pierreClaire, C.pierre, R() * 0.6), 0.88 + R() * 0.22), { mat: MAT.ROCHE, ch: 0.022 })
          x += f
        }
      })
    }
  })
  // les murs de la cella : une ossature de bois peint, des vagues au-dessus de la plinthe
  a.dans(0, 0, cz, 0, () => {
    for (let i = 0; i < 4; i++) {
      const [l, p] = i % 2 ? [cl, cw] : [cw, cl]
      a.dans(0, 0, 0, (i * PI) / 2, () => {
        const z = p / 2
        for (const s of [-1, 1]) equarri(m, [s * (l / 2 - 0.05), y0, z], [s * (l / 2 - 0.05), y0 + H, z], 0.2, 0.075, i ? bois(i * 3 + s) : nuancer(P.rouge, 0.9), BZ, { courbe: 0.004 })
        equarri(m, [-l / 2 - 0.1, y0 + H - 0.09, z], [l / 2 + 0.1, y0 + H - 0.09, z], 0.19, 0.1, bois(i + 9), BZ, { courbe: 0.004 })
        if (i % 2) {
          for (const x of [-1.6, 0, 1.6]) equarri(m, [x, y0, z], [x + 0.01, y0 + H, z], 0.16, 0.085, bois(i * 5 + x), BZ)
          equarri(m, [-l / 2, y0 + 1.62, z], [l / 2, y0 + 1.63, z], 0.11, 0.06, bois(i + 13), BZ)
          for (const x of [-0.8, 0.8]) m.dans(x, y0 + 1.98, z + 0.05, 0, () => ecu(m, 0.27, (['gorgone', 'trident', 'taureau', 'chouette'] as const)[(i >> 1) * 2 + (x > 0 ? 1 : 0)], x > 0 ? P.bleu : null, 22))
        }
        const zp = z + 0.012
        if (i) postes(m, -l / 2 + 0.16, l / 2 - 0.16, y0 + 0.92, zp, 0.15, P.bleu)
        else for (const [q, r] of [[-l / 2 + 0.16, -pw / 2 - 0.24], [pw / 2 + 0.24, l / 2 - 0.16]]) postes(m, q, r, y0 + 0.92, zp, 0.15, P.bleu)
      })
    }
    // de part et d'autre de la porte, les cornes et la rosace du dieu
    for (const s of [-1, 1]) rosace(m, s * (pw / 2 + (cw / 2 - pw / 2) * 0.56), y0 + 1.62, cl / 2 + 0.02, 0.27, 10, MAT.UNI, P.rouge, P.ocre)
  })
  // la poutre du porche : un bandeau de chaux, et les abouts des solives tout autour
  const yA = y0 + H
  for (const s of [-1, 1]) a.dans(0, 0, 0, (s * PI) / 2, () => {
    for (let i = 0; i < 12; i++) {
      const x = -L / 2 + 0.3 + (i * (L - 0.6)) / 11
      m.poutre([x, yA + 0.11, W / 2 - 0.05], [x, yA + 0.11, W / 2 + 0.1], 0.075, MAT.UNI, i % 2 ? P.bleu : P.ocre, 9)
    }
  })
  // le fronton : rampants rouges ponctués d'or, deux palmes sous le soleil de bronze
  const [yf, hf, z] = [yA + 0.22, 1.45, L / 2]
  for (const s of [-1, 1]) {
    equarri(m, [s * (W / 2 - 0.05), yf + 0.03, z], [s * 0.02, yf + hf - 0.12, z], 0.17, 0.06, P.rouge, BZ, { courbe: 0 })
    for (let i = 1; i < 9; i++) {
      const u = i / 9
      m.sphere(s * (W / 2 - 0.05) * (1 - u), yf + 0.03 + (hf - 0.15) * u, z + 0.062, 0.032, MAT.UNI, i % 2 ? P.creme : P.ocre, 6)
    }
    m.dans(s * 1.32, yf + 0.1, z + 0.02, 0, () => palmette(m, 0, 0, 0, 0.42, MAT.UNI, P.bleu, P.rouge, 7))
  }
  equarri(m, [-W / 2, yf + 0.06, z], [W / 2, yf + 0.06, z], 0.13, 0.07, P.rouge, BZ, { courbe: 0 })
  // les acrotères : la palme au faîte, deux jeunes pousses aux coins de l'égout
  const deb = 0.42
  for (const b of [0, PI]) a.dans(0, 0, 0, b, () => {
    palmette(m, 0, yf + hf + 0.06, L / 2 + deb - 0.1, 0.56, MAT.UNI, P.rouge, P.creme, 7)
    a.dans(0, 0, L / 2 + deb - 0.1, PI, () => palmette(m, 0, yf + hf + 0.06, 0.03, 0.56, MAT.UNI, nuancer(P.rouge, 0.8), nuancer(P.creme, 0.85), 7))
    for (const s of [-1, 1]) palmette(m, s * (W / 2 + deb - 0.12), yf - (deb * hf) / (W / 2) + 0.14, L / 2 + deb - 0.08, 0.4, MAT.UNI, P.rouge, P.creme, 5)
  })
  a.fin((a) => {
    const { m } = a
    const X = [-1.9, -0.75, 0.75, 1.9]
    for (let i = 0; i < 3; i++) guirlande(m, [X[i] + 0.16, y0 + H - 0.1, L / 2 - 0.16], [X[i + 1] - 0.16, y0 + H - 0.1, L / 2 - 0.16], 0.22, 0.055, P.feuille, P.rouge, 16)
    // ce que chacun a laissé sous le porche et au long des murs
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1
      const [x, zz] = [s * (cw / 2 + 0.17), L / 2 - 1.6 - (i >> 1) * 0.95]
      if (i % 3 === 0) jarre(m, x, y0, zz, 0.5 + (i % 4) * 0.06, i)
      else if (i % 3 === 1) vase(m, x, y0, zz, 0.44, 'lecythe', P.creme, P.rouge)
      else vase(m, x, y0, zz, 0.36, 'cratere', C.argile, C.noir)
    }
    for (const s of [-1, 1]) {
      jarre(m, s * (W / 2 - 0.18), y0, L / 2 - 0.62, 0.72, s + 5)
      a.panier(s * 1.32, L / 2 - 0.1, 0.8, s > 0 ? [186, 140, 62] : [146, 52, 40], y0)
    }
  })
}
/** l'autel du premier temple : pierres taillées, table lourde et cornes ; la cendre, l'huile, les dons du matin */
export function autelACornes(a: Atelier, z: number): void {
  const { m } = a
  a.dans(0, 0, z, 0, () => a.apart(541, (R) => {
    for (let j = 0; j < 3; j++) for (let c = 0; c < 4; c++) a.dans(0, 0, 0, (c * PI) / 2, () => {
      const [u, p] = c % 2 ? [1, 1.9] : [1.9, 1]
      const n = c % 2 ? 2 : 4
      for (let i = 0; i < n; i++) {
        const l = u / n
        const x = -u / 2 + i * l + (j % 2 && !(c % 2) ? 0.02 : 0)
        madrier(m, [x + 0.008, 0.29 + j * 0.24, p / 2 - 0.08], [x + l - 0.008, 0.29 + j * 0.24, p / 2 - 0.08], 0.24 + R() * 0.03, 0.235, nuancer(meler(C.pierreClaire, C.pierre, R() * 0.7), 0.86 + R() * 0.22), { mat: MAT.ROCHE, ch: 0.022 })
      }
    })
    // la table porte la suie de mille matins
    nappe(m, [[-1.08, 1.064, 0.61], [1.08, 1.064, 0.61], [1.08, 1.064, -0.61], [-1.08, 1.064, -0.61]], 10, 6, MAT.PIERRE, (u, v) => meler(nuancer(C.pierreClaire, 0.94 + 0.12 * flou(u * 8, v * 5)), SUIE, 0.8 * Math.exp(-(((u - 0.5) / 0.17) ** 2 + ((v - 0.5) / 0.3) ** 2))), { relief: (u, v) => 0.006 + 0.008 * flou(u * 8, v * 6, 2) })
    for (const s of [-1, 1]) a.dans(s * 0.92, 0, 0, PI / 2, () => cornes(m, 0, 1.05, 0, 0.95, P.creme))
    for (let i = 0; i < 6; i++) {
      const b = i * 1.047
      fil(m, [[cos(b) * 0.3, 1.1, sin(b) * 0.2, 0.038], [cos(b) * 0.05, 1.22, sin(b) * 0.04, 0.024]], MAT.BOIS, i % 2 ? [48, 36, 30] : [84, 62, 46], 5, { bouts: true })
    }
    talus(m, R, 0, 1.06, 0, 0.36, 0.05, MAT.UNI, [112, 104, 96], { seg: 11, rangs: 2, ez: 0.7 })
    postes(m, -0.86, 0.86, 0.96 - 0.2, 0.545, 0.13, P.rouge)
    a.fin((a) => {
      const { m } = a
      for (const x of [-0.62, 0.62]) bucrane(m, x, 0.52, 0.53, 0.36, [222, 210, 184])
      guirlande(m, [-0.5, 0.72, 0.56], [0.5, 0.72, 0.56], 0.16, 0.055, P.feuille, P.rouge, 15)
      vase(m, -0.6, 1.07, 0.36, 0.3, 'coupe', C.argile, C.noir)
      vase(m, 0.58, 1.07, 0.32, 0.36, 'lecythe', C.creme, P.rouge)
      for (let i = 0; i < 5; i++) m.sphere(-0.5 + (i % 3) * 0.085, 1.11 + (i > 2 ? 0.05 : 0), -0.38 + (i % 2) * 0.05, 0.045, MAT.UNI, i % 2 ? [186, 130, 54] : [146, 46, 38], 7)
    })
  }))
}
/** les rubans noués à l'olivier sacré, ceux de l'année et ceux d'avant */
export function rubans(m: Maillage, x: number, y: number, z: number, r: number, nb: number): void {
  for (let i = 0; i < nb; i++) {
    const b = i * 2.399
    const q = r * (0.55 + hasard(i, 81) * 0.5)
    bandelette(m, x + sin(b) * q, y + hasard(i, 82) * 0.4, z + cos(b) * q, 0.4 + hasard(i, 83) * 0.4, [P.rouge, P.creme, P.ocre, P.bleu][i % 4], b)
  }
}

// ── La caserne ───────────────────────────────────────────────────────────────

/** la parure de la halle des hommes d'armes : longueur `w`, profondeur `d`, murs `h`, faîte à `h + pente` */
export const parerLaHalle = (a: Atelier, w: number, d: number, h: number, pente: number): void => a.m.parure(() => halle(a, w, d, h, pente))
function halle(a: Atelier, w: number, d: number, h: number, pente: number): void {
  const { m } = a
  const z = d / 2
  for (const s of [-1, 1]) {
    // les rives se croisent au faîte, taillées en sifflet ; un bucrane garde le pignon
    const x = s * (w / 2 + 0.4)
    for (const u of [-1, 1]) {
      const n = Math.hypot(d / 2 + 0.45, pente * (1 + 0.9 / d))
      const [dz, dy] = [(-u * (d / 2 + 0.45)) / n, (pente * (1 + 0.9 / d)) / n]
      const A: V3 = [x + u * 0.03, h - (0.45 * pente) / (d / 2) + 0.12, u * (d / 2 + 0.45)]
      madrier(m, A, [A[0], A[1] + dy * (n + 0.42), A[2] + dz * (n + 0.42)], 0.16, 0.055, nuancer(C.bois, 0.95), { haut: [s, 0, 0], ch: 0.014 })
    }
    a.dans(0, 0, 0, (s * PI) / 2, () => {
      bucrane(m, 0, h + pente + 0.02, w / 2 + 0.5, 0.42, [222, 210, 184])
      brelage(m, [0, h + pente + 0.12, w / 2 + 0.41], [0, 0.3, 1], 0.12, 3, 0.036)
    })
  }
  // les écus de la garde sous l'égout
  for (const [i, x] of [-2.12, -1.5, -0.92 - 0.02, 0.62].entries()) m.dans(x, 1.24 + (i % 2) * 0.03, z + 0.1, 0, () => ecu(m, 0.265, (['soleil', 'taureau', 'chouette', 'trident'] as const)[i], [P.rouge, P.creme, P.bleu, null][i], 24))
  a.fin((a) => {
    const { m } = a
    // les lances au repos contre le mur, le banc des hommes, l'eau et le pain
    for (let i = 0; i < 5; i++) {
      const x = 2.02 + i * 0.1
      m.poutre([x, 0, z + 0.42 - i * 0.02], [x + 0.03, 1.9, z + 0.1], 0.017, MAT.BOIS, nuancer(C.boisClair, 0.9 + (i % 3) * 0.08), 5)
      m.tour(x + 0.031, 1.88, z + 0.1, [[0.018, 0], [0.034, 0.07], [0, 0.26]], 5, MAT.BRONZE, C.bronze)
    }
    a.dans(-1.6, 0, z + 0.42, 0, () => a.apart(17, (R) => troncAssis(m, R, 1.5, 0.15, C.bois, true)))
    jarre(m, -2.62, 0, z + 0.36, 0.9, 3)
    jarre(m, 0.62, 0, z + 0.3, 0.62, 4)
    a.panier(0.98, z + 0.36, 0.95, [186, 140, 62])
    for (let i = 0; i < 6; i++) botte(m, 1.0 + i * 0.22, h - 0.15, z + 0.3, i % 3)
    a.dans(0, 0, 0, -PI / 2, () => peau(m, [[-0.95, 0.7, w / 2 + 0.11], [-0.32, 0.66, w / 2 + 0.11], [-0.36, 1.5, w / 2 + 0.11], [-0.9, 1.48, w / 2 + 0.11]], [176, 142, 102], { g: 5, pli: 0.015 }))
  })
}
/** la vigie : des rondins empilés, croisés aux angles, calfatés de mousse ; le tour `w`, haute de `h` */
export function rondinsDeVigie(a: Atelier, w: number, h: number): void {
  const { m } = a
  const r = 0.115
  const n = Math.round(h / (r * 1.86))
  // derrière eux, la tour pleine porte l'ombre
  for (let c = 0; c < 4; c++) a.dans(0, 0, 0, (c * PI) / 2, () => m.parure(() => {
    for (let j = 0; j < n; j++) {
      const y = r + j * r * 1.86 + (c % 2) * r * 0.93 - 0.04
      if (y + r > h + 0.06) continue
      // le soubassement de la tour est plus large : ses rondins aussi
      const ez = w / 2 + (y < 0.84 ? 0.2 : 0.03)
      const l = ez + 0.17 + hasard(j, c + 7) * 0.12
      const t = meler(nuancer(C.bois, 0.76 + hasard(j, c) * 0.4), hasard(j, c + 3) > 0.7 ? P.boisGris : ECORCE, 0.32)
      const fente = y > h * 0.5 - 0.12 && y < h * 0.5 + 0.86
      // la meurtrière coupe les rondins du milieu
      for (const [q, k] of fente ? [[-l, -0.17], [0.17, l]] : [[-l, l]])
        fil(m, (fente ? [0, 1] : [0, 0.5, 1]).map((u) => [q + (k - q) * u, y + flou(u * 2, j, c) * 0.008, ez, r * (0.94 + hasard(j * 3 + u, c) * 0.12)]), MAT.BOIS, (p, s) => nuancer(t, 0.84 + hasard(p * 9 + s, j + c * 20) * 0.28), 8, { bouts: true })
    }
  }))
  // les jambes de force, la poutre où l'on hisse, l'échelle
  for (const s of [-1, 1]) for (const u of [-1, 1]) {
    tors(m, [s * (w / 2 + 0.12), h - 0.5, u * (w / 2 - 0.15)], [s * (w / 2 + 0.27), h + 0.02, u * (w / 2 - 0.15)], 0.045, C.boisSombre, { seg: 6, jeu: 0.008 })
    brelage(m, [(s * w) / 2, h + 0.82, (u * w) / 2], [0, 1, 0], 0.092, 4, 0.034)
    brelage(m, [(s * w) / 2, h + 1.6, (u * w) / 2], [0, 1, 0], 0.092, 4, 0.034)
  }
  for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
    // le parapet : des planches debout, jamais de la même longueur, et la lisse où l'on s'appuie
    for (let k = 0; k < 9; k++) {
      const x = -w / 2 + 0.1 + (k * (w - 0.2)) / 8
      madrier(m, [x, h + 0.06, w / 2 + 0.11], [x, h + 0.7 + hasard(k, i) * 0.09, w / 2 + 0.11], 0.17, 0.035, nuancer(meler(C.bois, P.boisGris, hasard(k, i + 5) * 0.7), 0.82 + hasard(k, i + 9) * 0.3), { haut: [0, 0, 1], ch: 0.01 })
    }
    tors(m, [-w / 2 - 0.12, h + 0.6, w / 2 + 0.17], [w / 2 + 0.12, h + 0.61, w / 2 + 0.17], 0.04, C.boisSombre, { seg: 6, jeu: 0.012 })
  })
  a.dans(0, 0, 0, PI / 2, () => {
    for (const s of [-1, 1]) tors(m, [s * 0.2 + 0.42, -0.05, w / 2 + 0.62], [s * 0.18 + 0.42, h + 0.5, w / 2 + 0.24], 0.034, C.boisClair, { seg: 6, jeu: 0.015, g: s + 3 })
    for (let i = 1; i < 9; i++) {
      const u = i / 9
      m.poutre([0.19, u * (h + 0.4), w / 2 + 0.62 - 0.37 * u], [0.65, u * (h + 0.4) + 0.015, w / 2 + 0.62 - 0.37 * u], 0.02, MAT.BOIS, C.bois, 5)
      if (i % 2) for (const s of [-1, 1]) a.fin(({ m }) => lien(m, [s * 0.19 + 0.42, u * (h + 0.4), w / 2 + 0.62 - 0.37 * u], [0.3, 1, 0], 0.042))
    }
  })
}
