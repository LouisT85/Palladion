import type { BuildingId } from '../game/types'
import { PAR_RADIAN } from './animation'
import { Atelier, nuancer, P } from './cite/commun'
import type { File12 } from './file'
import { C, MAT, Maillage, type Teinte } from './maillage'
import { borne } from './maths'
import { LIEUX } from './terrain'
import { cadence, foulee } from './travail'

/*
 * LES SEUILS. Qui rentre du combat pousse une porte, et qui sort de la caserne
 * l'ouvre. Le vantail peint sur l'édifice reste où il est : quand quelqu'un vient,
 * un battant mobile prend sa place et découvre l'ombre du dedans.
 */
export interface Porte {
  /** le pas de la porte, et la direction qui mène dedans */
  x: number
  z: number
  dx: number
  dz: number
  /** la face du vantail et ses mesures ; `null` s'il n'y a qu'une toile ou une peau */
  bois: { x: number; z: number; lacet: number; w: number; h: number; t: Teinte; creux: boolean } | null
}
/** ce qu'il faut pour se tenir devant sans toucher le battant */
export const RECUL = 1.05

/** (u, v) : le milieu de la porte sur sa façade, tournée de `a`, dans le repère de l'édifice */
function percer(b: BuildingId, u: number, v: number, a: number, bois: [w: number, h: number, t: Teinte, creux: boolean] | null): Porte {
  const l = LIEUX[b]
  const [c, s] = [Math.cos(l.lacet), Math.sin(l.lacet)]
  const lacet = l.lacet + a
  const [x, z] = [l.x + c * u + s * v, l.z - s * u + c * v]
  const [nx, nz] = [Math.sin(lacet), Math.cos(lacet)]
  return { x: x + nx * RECUL, z: z + nz * RECUL, dx: -nx, dz: -nz, bois: bois && { x, z, lacet, w: bois[0], h: bois[1], t: bois[2], creux: bois[3] } }
}
/** la même, pour une maison posée en (x, z, a) et percée en (u, v) de sa façade */
function logee(x: number, z: number, a: number, u: number, v: number, bois: Parameters<typeof percer>[4]): Porte {
  return percer('maisons', x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v, a, bois)
}

/** la porte de la halle ; tant qu'on campe, l'entrée de la grande tente. Les cotes viennent de ville.ts. */
export function porteCaserne(n: number): Porte | null {
  if (n < 1) return null
  if (n === 1) return percer('caserne', 3.23, -0.4, -1.4, null)
  return n === 2 ? percer('caserne', 0.5, -2.4, 0, [0.9, 1.5, P.rouge, false]) : percer('caserne', 0.8, -2.6, 0, [0.8, 1.65, nuancer(C.bois, 0.9), true])
}
/** sans caserne, chacun rentre chez soi */
export function portesMaisons(n: number): Porte[] {
  if (n < 1) return []
  if (n === 1) return [logee(0.5, -4, 0.05, 0, 1.8, null), logee(-3.6, -2.2, 0.75, 0, 1.55, null), logee(-3.2, 2.9, 2.2, 0, 1.35, null)]
  if (n === 2) return ([[-3.9, -2.7, 0.55, 3.2, 2.6], [0.3, -4.9, 0.05, 3.7, 2.7], [-3.3, 3.4, 2.5, 3.1, 2.5]] as const).map(([x, z, a, w, d]) => logee(x, z, a, -w * 0.12, d / 2 + 0.23, [0.76, 1.44, C.bois, false]))
  const M = n === 3 ? ([[-0.4, -5, 0.04, 3.1, 2.8, 0.18], [-4.5, 2.1, 1.35, 2.9, 2.6, 0.2]] as const) : ([[3.7, -5.1, -0.06, 2.8, 2.7, 0.18], [-4.5, 2.1, 1.35, 3, 2.8, 0.18]] as const)
  return M.map(([x, z, a, w, d, u]) => logee(x, z, a, -w * u, d / 2 - 0.1, [0.8, 1.65, nuancer(C.bois, 0.9), true]))
}

export const PIECES_SEUIL = ['s-ombre', 's-battant']
/** l'ombre du dedans et le battant : le gond à l'origine, les planches vers +x */
export function taillerSeuil({ w, h, t }: NonNullable<Porte['bois']>): [string, Maillage][] {
  const ombre = new Maillage(5)
  ombre.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], MAT.UNI, [7, 6, 5])
  const m = new Maillage(5)
  const a = new Atelier(m)
  a.planches(0, w, 0, h, 0.045, t)
  m.dans(w, 0, 0, Math.PI, () => a.planches(0, w, 0, h, 0, nuancer(t, 0.85)))
  for (const x of [0, w]) m.boite(x, 0, 0.022, 0.014, h, 0.046, MAT.BOIS, nuancer(t, 0.7))
  m.boite(w / 2, h, 0.022, w, 0.012, 0.046, MAT.BOIS, nuancer(t, 0.7))
  for (const k of [0.16, 0.8]) {
    for (const z of [0.062, -0.012]) m.boite(w / 2, h * k, z, w * 0.96, 0.1, 0.03, MAT.BOIS, nuancer(t, 0.78))
    m.boite(w * 0.34, h * k + 0.035, 0.08, w * 0.62, 0.032, 0.014, MAT.BRONZE, C.bronze)
  }
  m.sphere(w * 0.84, h * 0.48, 0.07, 0.035, MAT.BRONZE, C.bronze, 8)
  return [['s-ombre', ombre], ['s-battant', m]]
}

const BLANC = [1, 1, 1]
/** un battant qui s'ouvre quand on vient, et se referme derrière le dernier */
export class Battant {
  ouvert = 0
  private tenue = 0
  avancer(dt: number, passe: boolean): void {
    this.tenue = passe ? 0.8 : this.tenue - dt
    this.ouvert = borne(this.ouvert + (this.tenue > 0 ? dt * 1.9 : -dt * 1.3), 0, 1)
  }
  montrer(F: Record<string, File12>, b: Porte['bois']): void {
    if (!b || this.ouvert <= 0) return
    const [s, c] = [Math.sin(b.lacet), Math.cos(b.lacet)]
    // juste devant les ferrures du vantail peint
    F['s-ombre'].mettre(b.x + s * 0.062, 0, b.z + c * 0.062, b.lacet, BLANC)
    const u = this.ouvert * this.ouvert * (3 - 2 * this.ouvert)
    F['s-battant'].mettre(b.x - (c * b.w) / 2 + s * 0.066, 0.01, b.z + (s * b.w) / 2 + c * 0.066, b.lacet - u * 2.3, BLANC)
  }
}

type Place = [number, number, number]
interface Marche {
  /** départ, points à suivre et longueur */
  t0: number
  r: number[]
  long: number
  lacet: number
  /** le rang de celui qui s'en va */
  rang?: number
}
export interface Pas {
  x: number
  z: number
  lacet: number
  marche: number
  phase: number
}
/** au pas, dans la cour */
const PAS = 1.5
/**
 * LES ALLÉES ET VENUES de la garnison en paix : la recrue sort de la caserne, on y
 * rentre à la nuit, et qui change de place y va à pied.
 */
export class Allees {
  private avant: Place[] | null = null
  private marches = new Map<number, Marche>()
  private partants: Marche[] = []
  /** la bataille a tout déplacé : on repart de ce que l'on voit */
  oublier(): void {
    this.avant = null
    this.marches.clear()
    this.partants.length = 0
  }
  accorder(places: Place[], t: number, porte: Porte | null, route: (x0: number, z0: number, x1: number, z1: number) => number[]): void {
    const { avant } = this
    this.partants = this.partants.filter((m) => t < m.t0 + m.long / PAS)
    if (avant && places.length === avant.length && places.every((p, i) => p[0] === avant[i][0] && p[1] === avant[i][1])) return
    this.avant = places
    if (!avant || !porte) return
    const dedans = [porte.x + porte.dx * 1.9, porte.z + porte.dz * 1.9]
    const tracer = (r: number[], lacet: number, t0: number): Marche => {
      let long = 0
      for (let i = 2; i < r.length; i += 2) long += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1])
      return { t0, r, long, lacet }
    }
    const ici = avant.map((p, i): [number, number] => {
      const e = this.ou(i, t)
      return e ? [e.x, e.z] : [p[0], p[1]]
    })
    let file = 0
    const suite = new Map<number, Marche>()
    places.forEach(([x, z, l], i) => {
      const p = avant[i]
      if (p && p[0] === x && p[1] === z) {
        const m = this.marches.get(i)
        if (m) suite.set(i, m)
      } else if (p) suite.set(i, tracer([...ici[i], ...route(...ici[i], x, z)], l, t))
      else suite.set(i, tracer([...dedans, porte.x, porte.z, ...route(porte.x, porte.z, x, z)], l, t + 0.5 + file++ * 0.95))
    })
    for (let i = places.length; i < avant.length; i++) {
      // celui qui n'était pas encore sorti ne ressort pas
      if (this.ou(i, t)?.marche === 0) continue
      this.partants.push({ ...tracer([...ici[i], ...route(...ici[i], porte.x, porte.z), ...dedans], 0, t), rang: i })
    }
    this.marches = suite
  }
  /** où en est celui qui marche vers sa place `i` ; `null` s'il y est */
  ou(i: number, t: number): Pas | null {
    const m = this.marches.get(i)
    return m && t < this.arrivee(i) ? suivre(m, t) : null
  }
  /** l'heure où il aura pris sa place */
  arrivee(i: number): number {
    const m = this.marches.get(i)
    return m ? m.t0 + m.long / PAS + 0.35 : -1e9
  }
  /** ceux qui rentrent, et le rang qu'ils tenaient : ils gardent leur armure */
  sortants(t: number): (Pas & { rang: number })[] {
    return this.partants.map((m) => ({ ...suivre(m, t), rang: m.rang ?? 0 }))
  }
  /** quelqu'un est-il sur ce seuil, ou sur le point d'y être ? */
  passe(t: number, porte: Porte): boolean {
    for (const m of [...this.marches.values(), ...this.partants]) {
      if (t > m.t0 + m.long / PAS) continue
      const q = suivre(m, t + 0.6)
      if (Math.hypot(q.x - porte.x, q.z - porte.z) < 2.1) return true
    }
    return false
  }
}
function suivre(m: Marche, t: number): Pas {
  const s = borne((t - m.t0) * PAS, 0, m.long)
  const a = (u: number): [number, number] => {
    for (let i = 2; i < m.r.length; i += 2) {
      const [dx, dz] = [m.r[i] - m.r[i - 2], m.r[i + 1] - m.r[i - 1]]
      const l = Math.hypot(dx, dz)
      if (u <= l && l > 0) return [m.r[i - 2] + (dx / l) * u, m.r[i - 1] + (dz / l) * u]
      u -= l
    }
    return [m.r[m.r.length - 2], m.r[m.r.length - 1]]
  }
  const [x, z] = a(s)
  // il regarde un peu devant lui : les coins s'arrondissent
  const [x0, z0] = a(Math.max(0, s - 0.25))
  const [x1, z1] = a(Math.min(m.long, s + 0.45))
  const cap = Math.atan2(x1 - x0, z1 - z0)
  const marche = t >= m.t0 && s < m.long ? foulee(PAS) : 0
  // arrivé, il se tourne vers sa garde
  const u = borne((t - m.t0 - m.long / PAS) / 0.35, 0, 1)
  const lacet = cap + Math.atan2(Math.sin(m.lacet - cap), Math.cos(m.lacet - cap)) * u
  return { x, z, lacet, marche, phase: marche ? (s / (PAR_RADIAN * marche) - t * cadence(marche)) % (Math.PI * 2) : 0 }
}
