import { alea } from '../../components/map/alea'
import { nuancer } from '../cite/commun'
import { coquilles, epave, galets, PORTEE, varech } from '../greve'
import { MAT, Maillage, PAS, type Teinte } from '../maillage'
import { bruit, norm, type V3 } from '../maths'
import { houppier, plante, tronc, type Saison3D } from '../plantes'
import { rameau } from '../vergers'
import { rogner, tailler, type Point, type Rang } from '../voirie'

/*
 * CE QUE LE PAYS DES AUTRES A DE PLUS QUE LE NÔTRE. Une colline se tient par ses
 * murets et se couvre de genêts ; une grève a ses tamaris ; sur une île, l'olivier
 * a poussé couché. Chaque modèle existe de près et de loin : voir `modeler`.
 */

/** une grande pierre plate, prise au lit du torrent : on la pose comme elle vient, l'herbe comble le reste */
export const LAUZES = 5
export function lauze(v: number, fin = true): Maillage {
  const m = new Maillage(790 + v)
  const R = alea(7900 + v * 7)
  const g = 80 + v * 13.7
  // un carré dont on rogne les coins de biais : cinq à huit côtés, jamais deux égaux
  let p: Point[] = [[0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]]
  for (let i = 0; i < 4 + (v % 2); i++) {
    const a = 0.785 + i * 1.571 + (R() - 0.5) * 0.7
    p = rogner(p, Math.cos(a), Math.sin(a), 0.5 + R() * 0.12)
  }
  const bord: Point[] = []
  if (fin)
    for (let i = 0; i < p.length; i++) {
      const [a, b, c] = [p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]]
      for (const q of [a, c]) {
        const d = Math.hypot(q[0] - b[0], q[1] - b[1])
        const e = Math.min(0.05 + R() * 0.05, d * 0.36)
        bord.push([b[0] + ((q[0] - b[0]) / d) * e, b[1] + ((q[1] - b[1]) / d) * e])
      }
      if (Math.hypot(c[0] - b[0], c[1] - b[1]) > 0.4) {
        const [u, k] = [0.35 + R() * 0.3, 1 - R() * 0.05]
        bord.push([(b[0] + (c[0] - b[0]) * u) * k, (b[1] + (c[1] - b[1]) * u) * k])
      }
    }
  const relief = (x: number, z: number) => (bruit(g + x * 3.4, g + z * 3.4) - 0.5) * 0.03 + (bruit(g + x * 9, g + z * 9) - 0.5) * 0.008
  const profil: Rang[] = fin
    ? [[0, -0.15, 0.2, 0], [-0.006, -0.055, 0.46, 0], [0.004, -0.022, 0.82, 0.1], [0.026, -0.004, 1.03, 0.4], [0.09, 0.003, 1.04, 0.75], [0.24, 0.002, 1, 1]]
    : [[0, -0.1, 0.36, 0], [0.03, 0, 1.01, 0.7]]
  tailler(m, fin ? bord : p, profil, [[204, 195, 178], [192, 187, 176], [210, 194, 164], [186, 178, 164], [202, 186, 168]][v] as unknown as Teinte, { relief: fin ? relief : undefined, dalle: 0.15 + v * 0.17 })
  return m
}

/**
 * Une pierre de mur : un pan irrégulier dans le plan (`U`, `V`), qui avance de `l[2]`
 * vers `W`, arêtes abattues. Personne ne l'a taillée : on l'a tournée dans sa main
 * jusqu'à trouver la face qui va, et le gel a fait le reste.
 */
function moellon(m: Maillage, c: V3, U: V3, V: V3, W: V3, l: readonly [number, number, number], t: Teinte, R: () => number): void {
  const N = 8
  const g = R() * 60
  const o = Array.from({ length: N }, (_, i) => {
    const a = ((i + 0.5 + (R() - 0.5) * 0.42) / N) * 6.2832
    const [x, y] = [Math.cos(a), Math.sin(a)]
    const k = 0.5 * (0.93 + R() * 0.13)
    return [Math.sign(x) * Math.abs(x) ** 0.62 * l[0] * k, Math.sign(y) * Math.abs(y) ** 0.62 * l[1] * k, x, y] as const
  })
  const en = (u: number, v: number, w: number): V3 => [0, 1, 2].map((i) => c[i] + U[i] * u + V[i] * v + W[i] * w) as V3
  const vers = (u: number, v: number, w: number): V3 => norm([0, 1, 2].map((i) => U[i] * u + V[i] * v + W[i] * w) as V3)
  const e = Math.min(0.035, l[1] * 0.2, l[0] * 0.2)
  const i0 = m.n
  // les flancs, l'arête abattue, puis la face, un rien bombée
  for (const [k, w, n, f, us] of [[0, -l[2], 0, 0.62, 0], [0, -e, 0.12, 0.8, 30], [0.55, -e * 0.28, 0.8, 0.98, 120], [1.6, 0, 1.8, 1.02, 170]] as const)
    for (const [u, v, x, y] of o) {
      const q = 1 - (k * e * 2) / Math.max(l[0], l[1])
      const b = (bruit(g + u * 9, g + v * 9) - 0.5) * (k ? 0.022 : 0)
      m.sommet(en(u * q, v * q, w + b), n ? vers(x * (1.1 - n * 0.5), y * (1.1 - n * 0.5), n) : vers(x, y, 0), nuancer(t, f), g / 60, 0, MAT.PAVE, us)
    }
  const z = m.sommet(en(0, 0, 0.012), vers(0, 0, 1), nuancer(t, 1.04), g / 60, 0, MAT.PAVE, 170)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < N; i++) {
      const [p, q] = [i0 + j * N + i, i0 + j * N + ((i + 1) % N)]
      m.idx.push(p, q, q + N, p, q + N, p + N)
    }
  for (let i = 0; i < N; i++) m.idx.push(i0 + 3 * N + i, i0 + 3 * N + ((i + 1) % N), z)
}

/** une travée de pierre sèche, le long de +x : trois assises dont nul joint ne tombe sur un autre, des dalles pour les coiffer, et du vide entre les deux où le vent passe */
export const MURET = 2.2
export const MURETS = 3
const CALCAIRE: Teinte = [188, 178, 158]
export function muret(v: number, loin = false): Maillage {
  const m = new Maillage(810 + v)
  const R = alea(8100 + v)
  if (loin) {
    // de loin, une échine grise et bosselée suffit
    const N = 6
    const p = (i: number, s: number): V3[] => {
      const h = 0.52 + (bruit(v * 5 + i * 1.7, 3) - 0.5) * 0.3
      const z = (bruit(v * 3 + i, 9) - 0.5) * 0.08
      return [[(i / N) * MURET, -0.25, z + s * 0.3], [(i / N) * MURET, h * 0.8, z + s * 0.23], [(i / N) * MURET, h, z + s * 0.1]]
    }
    for (let i = 0; i < N; i++) {
      const t = nuancer(CALCAIRE, 0.72 + bruit(v + i * 2.3, 5) * 0.3)
      const [a, b, c, d] = [p(i, 1), p(i + 1, 1), p(i, -1), p(i + 1, -1)]
      m.quad(a[0], b[0], b[1], a[1], MAT.MOELLON, nuancer(t, 0.86), i * 0.37)
      m.quad(d[0], c[0], c[1], d[1], MAT.MOELLON, nuancer(t, 0.86), i * 0.37)
      m.quad(a[1], b[1], b[2], a[2], MAT.MOELLON, t, i * 0.37)
      m.quad(d[1], c[1], c[2], d[2], MAT.MOELLON, t, i * 0.37)
      m.quad(a[2], b[2], d[2], c[2], MAT.MOELLON, nuancer(t, 1.1), i * 0.37)
    }
    return m
  }
  const teinte = () => nuancer(([[188, 178, 158], [176, 162, 138], [198, 192, 178], [168, 164, 152], [190, 170, 138]] as Teinte[])[Math.floor(R() * 5)], 0.86 + R() * 0.26)
  m.boite(MURET / 2, -0.2, 0, MURET - 0.1, 0.62, 0.36, MAT.UNI, [58, 50, 40])
  for (const s of [-1, 1]) {
    let y = -0.08
    for (const [j, h] of [0.23, 0.19, 0.16].entries()) {
      // le mur a du fruit : chaque assise rentre un peu sur celle du dessous
      const z = 0.31 - j * 0.028
      for (let x = -0.05 - R() * 0.16; x < MURET - 0.05; ) {
        const w = Math.min(0.2 + R() * 0.3, MURET + 0.09 - x)
        if (w > 0.1) moellon(m, [x + w / 2, y + h / 2 + (R() - 0.5) * 0.014, s * (z + (R() - 0.5) * 0.03)], [s, (R() - 0.5) * 0.12, 0], [0, 1, 0], norm([(R() - 0.5) * 0.12, 0.04, s]), [w - 0.008, h + 0.012, 0.13], teinte(), R)
        x += w
      }
      y += h - 0.004
    }
  }
  // les abouts, pour la travée qui s'arrête là
  for (const s of [-1, 1]) for (const [y, h] of [[0.02, 0.24], [0.24, 0.2], [0.42, 0.17]]) for (const k of [-1, 1]) moellon(m, [MURET / 2 + s * (MURET / 2 + 0.02 + R() * 0.03), y, k * 0.13], [0, 0, -s], [0, 1, 0], [s, 0, 0], [0.25, h, 0.12], teinte(), R)
  // le couronnement : de longues pierres plates en travers, c'est leur poids qui tient le reste
  for (let x = -0.04; x < MURET - 0.05; ) {
    const w = Math.min(0.26 + R() * 0.26, MURET + 0.06 - x)
    if (w > 0.12 && R() > 0.07) moellon(m, [x + w / 2, 0.6 + R() * 0.035, (R() - 0.5) * 0.05], norm([1, (R() - 0.5) * 0.14, (R() - 0.5) * 0.1]), [0, 0, -1], norm([(R() - 0.5) * 0.12, 1, (R() - 0.5) * 0.1]), [w - 0.01, 0.56 + R() * 0.08, 0.1], nuancer(teinte(), 1.05), R)
    x += w
  }
  // et ce qui en est tombé
  for (let i = 0; i < 4; i++) moellon(m, [R() * MURET, 0.05 + R() * 0.03, (R() < 0.5 ? -1 : 1) * (0.46 + R() * 0.34)], norm([1, (R() - 0.5) * 0.4, R() - 0.5]), [0, 0, -1], norm([(R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5]), [0.14 + R() * 0.14, 0.12 + R() * 0.1, 0.1], nuancer(teinte(), 0.9), R)
  return m
}

/** le genêt : des joncs verts dressés en gerbe ; d'avril à juin, on n'en voit plus que l'or */
export function genet(saison: Saison3D, loin = false): Maillage {
  const m = new Maillage(820)
  const R = alea(8201)
  const fleuri = saison === 'printemps' || saison === 'ete'
  const n = loin ? 16 : 74
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996
    const e = Math.sqrt((i + 0.5) / n)
    const [c, q] = [Math.cos(a), Math.sin(a)]
    const L = (loin ? 0.95 : 0.82) * (0.7 + R() * 0.5) * (1.1 - e * 0.3)
    const d = norm([c * e * 0.95 + (R() - 0.5) * 0.35, 1, q * e * 0.95 + (R() - 0.5) * 0.35])
    const w = R() * 3.14
    const f: V3 = [Math.cos(w), 0.1, Math.sin(w)]
    const nor = (p: V3): V3 => norm([p[0] * 1.3, 0.5 + p[1] * 0.4, p[2] * 1.3])
    const k = (0.78 + R() * 0.3) * (0.74 + 0.3 * e)
    // la tige, puis, à sa pointe, la grappe : deux rameaux dans le même fil
    rameau(m, [c * e * 0.14, -0.03, q * e * 0.14], d, f, L * 0.78, L * (loin ? 0.42 : 0.3), loin ? 'massepin' : 'aiguilles', [102 * k, 128 * k, 62 * k], nor, 0.75 - e * 0.5, [10, 150])
    if (!fleuri || (saison === 'ete' && i % 3 === 0)) continue
    const o = [0, 1, 2].map((x) => [c * e * 0.14, 0, q * e * 0.14][x] + d[x] * L * 0.34) as V3
    // au-delà de 255 un octet repart de zéro, et l'or tourne au vert
    const t: Teinte = saison === 'ete' ? [196 * k, 164 * k, 58] : [222 * k, 194 * k, 50]
    rameau(m, o, d, f, L * 0.72, L * (loin ? 0.44 : 0.3), loin ? 'massefine' : 'menu', t, nor, 0.1, [90, 230])
  }
  return m
}

/** le tamaris du rivage : trois troncs qui rampent, et par-dessus une brume gris-vert que le moindre souffle peigne */
export function tamaris(saison: Saison3D, loin = false): Maillage {
  const m = new Maillage(830)
  const hiver = saison === 'hiver'
  const t: Teinte = saison === 'automne' ? [150, 132, 82] : [104, 126, 88]
  const T: V3[] = [[0.75, 1.5, 0.2], [-0.62, 1.7, 0.42], [-0.1, 1.95, -0.66], [0.2, 1.3, 0.85]]
  T.forEach(([x, y, z], i) => {
    tronc(m, [[x * 0.08, -0.2, z * 0.08, 0.12 - i * 0.015], [x * 0.4 + 0.06, y * 0.32, z * 0.36, 0.085], [x * 0.72, y * 0.66, z * 0.76, 0.055], [x, y, z, 0.022]], loin ? 4 : 7, loin ? 0 : 0.2, [120, 98, 78], loin ? 1 : 2, i)
    if (hiver) return
    // des plumes qui retombent du bout de chaque branche
    houppier(m, [x, y + 0.12, z], [0.82, 0.52, 0.78], loin ? 26 : 150, loin ? 0.4 : 0.24, t, { bouquets: loin ? 3 : 6, port: loin ? 'massefine' : 'ecailles', large: loin ? 1.1 : 0.62, long: loin ? 1 : 1.5, monte: -0.12, clair: 1.08 })
  })
  if (hiver) return m
  houppier(m, [0.05, 2.05, 0], [0.9, 0.42, 0.85], loin ? 22 : 120, loin ? 0.42 : 0.24, nuancer(t, 1.06), { bouquets: loin ? 3 : 5, port: loin ? 'massefine' : 'ecailles', large: loin ? 1.1 : 0.62, long: loin ? 1 : 1.5, monte: 0.02, clair: 1.1 })
  return m
}

/** couche un modèle vers +x, d'autant plus qu'on s'élève : cent ans du même vent */
export function pencher(m: Maillage, k: number): Maillage {
  const b = m.tampon()
  const f = new Float32Array(b.buffer, b.byteOffset, m.n * (PAS / 4))
  for (let i = 0; i < m.n; i++) {
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    const h = Math.max(0, y)
    const o = i * PAS
    // la cime file sous le vent, et tout l'arbre s'écrase un peu
    m.retoucher(i, x + k * h ** 1.35 + (x > 0 ? x * h * 0.05 : 0), y * (1 - 0.1 * k * h) - Math.max(0, x) * h * 0.05, z, b[o + 16], b[o + 17], b[o + 18])
  }
  return m
}
export const VENT = 0.36
/** l'olivier de l'île ; `forme` choisit sa silhouette, comme dans vergers.ts */
export const couche = (saison: Saison3D, forme: number, loin: boolean): Maillage => pencher(plante('olivier', saison, forme, loin), VENT)

/** les modèles de ce fichier : la clé, le maillage, s'il porte ombre, et sa bande de distance */
export type Modele = [cle: string, m: Maillage, ombre: boolean, bande: [number, number] | [number, number, number]]
const LOIN = 16
/** ceux qu'une saison ne change pas */
export function* bornes(): Generator<Modele> {
  for (let i = 0; i < LAUZES; i++) {
    yield [`lauze${i}`, lauze(i), true, [0, LOIN]]
    yield [`lauze${i}~`, lauze(i, false), false, [LOIN, 1e9]]
  }
  for (let i = 0; i < MURETS; i++) {
    yield [`muret${i}`, muret(i), true, [0, 22]]
    yield [`muret${i}~`, muret(i, true), true, [22, 1e9]]
  }
}
/** ce que la mer laisse sur les grèves, avec les modèles de la nôtre */
export function* laisse(): Generator<Modele> {
  for (const v of [0, 1]) {
    yield [`galets${v}`, galets(3 + v * 2), false, [0, PORTEE.galets]]
    yield [`varech${v}`, varech(7 + v), false, [0, PORTEE.varech]]
    yield [`epave${v}`, epave(12 + v), true, [0, 110]]
  }
  yield ['coquilles', coquilles(), false, [0, PORTEE.coquilles]]
}
/** ceux qu'elle change */
export const VIVANTS = ['genet', 'tamaris', 'couche'] as const
export function* vivants(saison: Saison3D, veut: (cle: string) => boolean): Generator<Modele> {
  for (const [k, f, d] of [['genet', genet, 24], ['tamaris', tamaris, 32]] as const) {
    if (!veut(k)) continue
    yield [k, f(saison), true, [0, d + 3, 6]]
    yield [`${k}~`, f(saison, true), true, [d - 3, 1e9, 6]]
  }
  if (!veut('couche')) return
  for (const f of [0, 1]) {
    yield [`couche${f}`, couche(saison, f, false), true, [0, 33, 6]]
    yield [`couche${f}~`, couche(saison, f, true), true, [27, 1e9, 6]]
  }
}
