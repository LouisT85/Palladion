import { add, borne, cross, dot, mul, norm, sub, type M4, type V3 } from './maths'
import type { Boite } from './morceaux'

/*
 * ═══════════════════════════ L'OMBRE QUI SE VERRA ═══════════════════════════
 *
 * Une carte d'ombre couvre une sphère, pour ne pas grouiller quand on tourne la tête.
 * Mais l'œil n'en regarde qu'un secteur : tout ce qui se dressait derrière la caméra
 * entrait aussi dans la carte, et son ombre ne tombait que dans notre dos.
 *
 * On ne garde que ce dont l'ombre peut toucher le champ de vision, élargi de quelques
 * degrés et pris d'un peu plus loin en arrière : la carte sert plusieurs images, et
 * l'on aura tourné la tête d'ici là. Quand le regard sort de ce champ-là, elle est à refaire.
 */

/** une pyramide sans fond : son sommet, ses quatre arêtes et ses quatre plans, tournés vers le dedans */
export interface Champ {
  o: V3
  aretes: V3[]
  plans: V3[]
  /** de combien on l'a élargi : en radians, et en mètres d'un plan à l'œil */
  jeu: number
  recul: number
}

/** ce que voit un œil ; `tx`, `ty` : les tangentes de ses demi-angles ; `jeu` : de quoi l'élargir, `recul` : de quoi le prendre en arrière */
export function champ(oeil: V3, avant: V3, tx: number, ty: number, jeu = 0, recul = 0): Champ {
  const large = (t: number) => Math.tan(borne(Math.atan(t) + jeu, 0.02, 1.5))
  const cote = norm(cross(avant, [0, 1, 0]))
  const haut = cross(cote, avant)
  const [x, y] = [large(tx), large(ty)]
  // dans l'ordre où l'on fait le tour : deux arêtes voisines font un plan
  const aretes = ([[-x, -y], [x, -y], [x, y], [-x, y]] as const).map(([a, b]) => norm(add(avant, add(mul(cote, a), mul(haut, b)))))
  const plans = aretes.map((a, i) => {
    const n = norm(cross(a, aretes[(i + 1) % 4]))
    return dot(n, avant) < 0 ? mul(n, -1) : n
  })
  const c: Champ = { o: sub(oeil, mul(avant, recul)), aretes, plans, jeu, recul: 0 }
  c.recul = Math.min(...plans.map((n) => dot(n, sub(oeil, c.o))))
  return c
}

/** ce qui reste de jeu à un champ élargi quand on regarde par celui-ci : 1 comme au premier jour, 0 ou moins quand il ne le contient plus */
export function aisance(large: Champ, vu: Champ): number {
  let a = 1
  for (const n of large.plans) {
    a = Math.min(a, dot(n, sub(vu.o, large.o)) / (large.recul || 1))
    for (const d of vu.aretes) a = Math.min(a, Math.asin(borne(dot(n, d), -1, 1)) / (large.jeu || 1))
  }
  return a
}

/** l'enveloppe convexe de points du plan, dans l'ordre */
function enveloppe(p: [number, number][]): [number, number][] {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const moitie = (l: [number, number][]) => {
    const s: [number, number][] = []
    for (const q of l) {
      while (s.length > 1) {
        const [a, b] = [s[s.length - 2], s[s.length - 1]]
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break
        s.pop()
      }
      s.push(q)
    }
    s.pop()
    return s
  }
  return [...moitie(p), ...moitie(p.slice().reverse())]
}

/**
 * L'ombre de cette boîte peut-elle tomber dans ce champ ? `lum` : la vue du soleil, dont l'ombre suit la profondeur.
 * On regarde entre les cotes `bas` et `haut`, jusqu'à `loin` mètres devant. Il vaut mieux se tromper en disant oui.
 */
export function porter(c: Champ, lum: M4, bas: number, haut: number, loin: number): (b: Boite) => boolean {
  const avant = norm(c.aretes.reduce((s, d) => add(s, d)))
  const coins = c.aretes.map((d) => add(c.o, mul(d, loin / dot(d, avant))))
  const aretes: [V3, V3][] = coins.flatMap((p, i): [V3, V3][] => [[c.o, p], [p, coins[(i + 1) % 4]]])
  const points: V3[] = []
  for (const p of [c.o, ...coins]) if (p[1] >= bas && p[1] <= haut) points.push(p)
  for (const [p, q] of aretes)
    for (const y of [bas, haut]) if (p[1] < y !== q[1] < y) points.push(add(p, mul(sub(q, p), (y - p[1]) / (q[1] - p[1]))))
  if (points.length < 3) return () => true
  // les deux axes de la carte, dits en mètres du monde
  const [ax, ay]: V3[] = [[lum[0], lum[4], lum[8]], [lum[1], lum[5], lum[9]]]
  const tour = enveloppe(points.map((p) => [dot(ax, p), dot(ay, p)]))
  if (tour.length < 3) return () => true
  // un côté du tour, vu du soleil, est un plan debout dans la lumière : la boîte est dehors si elle est toute au-delà
  const axes = tour.map((p, i) => {
    const q = tour[(i + 1) % tour.length]
    const [nx, ny] = [p[1] - q[1], q[0] - p[0]]
    const l = Math.hypot(nx, ny) || 1
    const w = add(mul(ax, nx / l), mul(ay, ny / l))
    return { w, d: (nx * p[0] + ny * p[1]) / l }
  })
  const f = Float64Array.from(axes.flatMap(({ w, d }) => [w[0], w[1], w[2], d]))
  return (b) => {
    for (let i = 0; i < f.length; i += 4) {
      const [x, y, z] = [f[i], f[i + 1], f[i + 2]]
      if (x * b[x > 0 ? 3 : 0] + y * b[y > 0 ? 4 : 1] + z * b[z > 0 ? 5 : 2] < f[i + 3]) return false
    }
    return true
  }
}
