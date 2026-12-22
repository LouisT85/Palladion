/*
 * CE QUI JONCHE LE SOL : blocs rompus, tessons, éclats, poutres calcinées. Rien
 * n'y est un cube : une pierre tombée a perdu ses angles. La cité ravagée et les
 * places que l'on assiège y puisent toutes deux.
 */
import { hex, MAT, type Maillage, type Teinte } from '../maillage'
import { cross, norm, sub, type V3 } from '../maths'
import { cos, nuancer, PI, sin } from './commun'
import { de } from './macon'

export const SUIE = hex('#2c241d')

/** une facette, sa normale vers le dehors du bloc */
function facette(m: Maillage, p: V3[], o: V3, mat: number, t: Teinte): void {
  let n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])))
  const q = p[0]
  if ((q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1] + (q[2] - o[2]) * n[2] < 0) {
    p = [...p].reverse()
    n = [-n[0], -n[1], -n[2]]
  }
  const u = norm(sub(p[1], p[0]))
  const v = cross(n, u)
  const i0 = m.n
  for (const s of p) {
    const d = sub(s, p[0])
    m.sommet(s, n, t, d[0] * u[0] + d[1] * u[1] + d[2] * u[2] + p[0][0], d[0] * v[0] + d[1] * v[1] + d[2] * v[2] + p[0][2], mat)
  }
  for (let i = 1; i < p.length - 1; i++) m.idx.push(i0, i0 + i, i0 + i + 1)
}

/** un bloc rompu : deux lits inégaux, cinq ou six pans, le dessus plus étroit que la base, couché de travers */
export function caillou(m: Maillage, x: number, y: number, z: number, s: number, mat: number, t: Teinte, cle: number): void {
  const nb = s < 0.1 ? 4 : 5 + (de(cle, 30) < 0.5 ? 1 : 0)
  const [ex, ez, eh] = [0.8 + de(cle, 31) * 0.6, 0.7 + de(cle, 32) * 0.4, 0.75 + de(cle, 33) * 0.55]
  const [b, c, a0] = [(de(cle, 34) - 0.5) * 0.9, (de(cle, 35) - 0.5) * 0.9, de(cle, 36) * 6.28]
  const tourner = ([px, py, pz]: V3): V3 => {
    ;[py, pz] = [py * cos(b) - pz * sin(b), py * sin(b) + pz * cos(b)]
    ;[px, py] = [px * cos(c) - py * sin(c), px * sin(c) + py * cos(c)]
    return [x + px * cos(a0) + pz * sin(a0), y + s * 0.42 + py, z - px * sin(a0) + pz * cos(a0)]
  }
  const lit = (h: number, k: number, g: number): V3[] =>
    Array.from({ length: nb }, (_, i) => {
      const a = ((i + (de(cle + i, g) - 0.5) * 0.5) / nb) * 2 * PI
      const r = s * k * (0.8 + de(cle + i, g + 1) * 0.35)
      return tourner([cos(a) * r * ex, s * eh * (h + (de(cle + i, g + 2) - 0.5) * 0.22), sin(a) * r * ez])
    })
  const [bas, haut] = [lit(-0.5, 0.95, 40), lit(0.42, 0.76, 44)]
  const o = tourner([0, 0, 0])
  m.usure = 0
  for (let i = 0; i < nb; i++) {
    const j = (i + 1) % nb
    const q = nuancer(t, 0.86 + de(cle + i, 50) * 0.24)
    facette(m, [bas[i], bas[j], haut[j]], o, mat, q)
    facette(m, [bas[i], haut[j], haut[i]], o, mat, q)
  }
  facette(m, haut, o, mat, nuancer(t, 1.06))
}

/** une tuile brisée : un creux d'argile, à l'endroit ou sur le dos */
export function tesson(m: Maillage, x: number, y: number, z: number, l: number, t: Teinte, cle: number): void {
  const [a, b, dos] = [de(cle, 60) * 6.28, (de(cle, 61) - 0.5) * 0.8, de(cle, 62) < 0.4 ? -1 : 1]
  const r = 0.075
  const i0 = m.n
  for (let k = 0; k <= 4; k++) {
    const q = (k / 4) * PI
    // la cassure mord inégalement
    for (const v of [-0.5, 0.5 - de(cle + k, 63) * 0.4]) {
      const [px, py, pz] = [cos(q) * r, sin(q) * r * dos + (dos < 0 ? r : 0), v * l]
      const h = py + pz * sin(b) * 0.5
      m.sommet([x + px * cos(a) + pz * sin(a), y + 0.03 + Math.max(0, h + l * 0.12), z - px * sin(a) + pz * cos(a)], norm([cos(q) * cos(a), sin(q) * dos + 0.2, -cos(q) * sin(a)]), t, k * 0.05, v * l, MAT.UNI)
    }
    if (k) m.idx.push(i0 + k * 2 - 2, i0 + k * 2, i0 + k * 2 + 1, i0 + k * 2 - 2, i0 + k * 2 + 1, i0 + k * 2 - 1)
  }
}

/** une planche fendue, une poignée de chaume : cela gît à plat */
export function eclat(m: Maillage, x: number, y: number, z: number, l: number, mat: number, t: Teinte, cle: number): void {
  const a = de(cle, 70) * 6.28
  const r = mat === MAT.CHAUME ? 0.05 : 0.032
  const e = l * 0.5
  m.poutre([x - cos(a) * e, y + r * 0.7, z - sin(a) * e], [x + cos(a) * e, y + r * 0.7 + de(cle, 71) * l * 0.35, z + sin(a) * e], r, mat, t, mat === MAT.CHAUME ? 5 : 4, r * 0.45)
}

/** une pièce de charpente fichée dans les gravats : équarrie, rongée au bout */
export function chevron(m: Maillage, x: number, y: number, z: number, a: number, l: number, h: number, t: Teinte): void {
  const [bas, haut]: V3[] = [[x - cos(a) * l * 0.5, y - 0.08, z - sin(a) * l * 0.5], [x + cos(a) * l * 0.5, y + h, z + sin(a) * l * 0.5]]
  const u = 0.78
  const mi: V3 = [bas[0] + (haut[0] - bas[0]) * u, bas[1] + (haut[1] - bas[1]) * u, bas[2] + (haut[2] - bas[2]) * u]
  m.poutre(bas, mi, 0.085, MAT.BOIS, t, 5, 0.075)
  m.poutre(mi, haut, 0.075, MAT.BOIS, nuancer(t, 0.7), 5, 0.022)
}

/** un tronçon de colonne ou de poteau, couché */
export function tambour(m: Maillage, x: number, y: number, z: number, a: number, r: number, l: number, mat: number, t: Teinte, g: number): void {
  const nb = l > 1 && g < 0.6 ? 2 : 1
  for (let i = 0; i < nb; i++) {
    const [d, e] = [(i - (nb - 1) / 2) * (l / nb + 0.08), (l / nb) * 0.47]
    const b = a + (i ? (g - 0.3) * 0.7 : 0)
    const [cx, cz] = [x + sin(a) * d, z + cos(a) * d]
    m.poutre([cx - sin(b) * e, y + r * 0.9, cz - cos(b) * e], [cx + sin(b) * e, y + r * 0.9, cz + cos(b) * e], r, mat, nuancer(t, 0.85 + g * 0.15), mat === MAT.BOIS ? 7 : 12)
  }
}
