import type { Obstacles } from './obstacles'
import { hauteur } from './terrain'

/*
 * LES GENS DEVANT LE DÉSASTRE. Dans la rue, chacun suit son tracé sans rien
 * regarder. Quand un édifice brûle ou s'écroule, on détale, on se retourne à
 * bonne distance et l'on reste à regarder ; quand il n'en reste que des gravats
 * en travers du chemin, on en fait le tour.
 */

type Point = [number, number]
export interface Promeneur {
  id: string
  route: Point[]
  i: number
  sens: 1 | -1
  x: number
  z: number
  dec: number
  v: number
  lacet: number
  pause: number
  ex: number
  ez: number
}
/** un édifice abîmé : son emprise ; `vif` tant qu'il brûle ou s'écroule, avec la distance où l'on se croit à l'abri */
export interface Peril {
  id: string
  x: number
  z: number
  r: number
  vif: number
}
interface Trouble {
  but: 'fuite' | 'detour'
  route: Point[]
  /** la rue quittée, et le point qu'on y rejoindra */
  rue: Point[]
  vers: number
  dec: number
  v: number
  peril: Peril | null
  guet: number
}
const PAS = 0.5
const PORTEE = 17
/** ce qu'on enjambe sans y penser ; au-delà, on fait le tour */
const ENJAMBE = 0.25
const FUITE = 2.9
/** le temps qu'on reste à regarder, une fois le danger passé */
const GUET = 3.5

const terre = (x: number, z: number): number => Math.max(0, hauteur(x, z))
/** passe-t-on ici sans grimper sur rien ? */
export function passe(o: Obstacles, x: number, z: number): boolean {
  const y = terre(x, z)
  return hauteur(x, z) > -0.2 && o.libre(x, z, y) && o.sol(x, z, y) - y < ENJAMBE
}
function droit(o: Obstacles, [ax, az]: Point, [bx, bz]: Point, ici: (x: number, z: number) => boolean = () => true): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25))
  for (let i = 1; i <= n; i++) {
    const [x, z] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]
    if (ici(x, z) && !passe(o, x, z)) return false
  }
  return true
}
/** le plus court chemin à pied jusqu'à un point qui convienne ; pris dans les murs, on en sort d'abord */
export function chemin(o: Obstacles, x: number, z: number, bon: (x: number, z: number) => boolean): Point[] | null {
  const R = Math.ceil(PORTEE / PAS)
  const L = R * 2 + 1
  const pere = new Int32Array(L * L).fill(-1)
  const lieu = (k: number): Point => [x + ((k % L) - R) * PAS, z + (Math.floor(k / L) - R) * PAS]
  const file = [R * L + R]
  pere[file[0]] = file[0]
  const libre = new Map<number, boolean>([[file[0], passe(o, x, z)]])
  for (const c of file) {
    const ici = libre.get(c)!
    if (ici && c !== file[0] && bon(...lieu(c))) {
      const l: Point[] = []
      for (let k = c; ; k = pere[k]) {
        l.unshift(lieu(k))
        if (pere[k] === k) break
      }
      // on coupe au plus droit
      const s: Point[] = [l[0]]
      for (let i = 0; i < l.length - 1; ) {
        let j = l.length - 1
        while (j > i + 1 && !droit(o, l[i], l[j])) j--
        s.push(l[j])
        i = j
      }
      return s
    }
    const [i, j] = [c % L, Math.floor(c / L)]
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const [u, v] = [i + a, j + b]
      const k = v * L + u
      if (u < 0 || v < 0 || u >= L || v >= L || pere[k] >= 0) continue
      const p = passe(o, ...lieu(k))
      if (ici && !p) continue
      libre.set(k, p)
      pere[k] = c
      file.push(k)
    }
  }
  return null
}

export class Effroi {
  private troubles = new Map<string, Trouble>()
  private tour = 0
  private sortants = new Set<string>()

  /** il quitte son atelier : il en trouvera la porte au lieu d'en traverser le mur */
  sortir(id: string): void {
    this.sortants.add(id)
  }

  /** à chaque image, avant que chacun ne fasse son pas */
  ecarter(gens: Promeneur[], perils: Peril[], rues: Point[][], o: Obstacles | null, dt: number): void {
    if (!o || (!perils.length && !this.troubles.size && !this.sortants.size)) return
    // un chemin se cherche en une fraction de milliseconde : deux par image suffisent
    let credit = 2
    this.tour++
    const dedans = (x: number, z: number, m = 0) => perils.find((q) => q.vif && Math.hypot(x - q.x, z - q.z) < q.vif + m)
    const vus = new Set<string>()
    gens.forEach((p, rang) => {
      vus.add(p.id)
      let t = this.troubles.get(p.id)
      const feu = dedans(p.x, p.z)
      if (feu && (t?.but !== 'fuite' || t.peril?.id !== feu.id) && credit > 0) {
        credit--
        const l = chemin(o, p.x, p.z, (x, z) => !dedans(x, z, 2))
        if (l) {
          this.prendre(p, t, { but: 'fuite', route: l, peril: feu, guet: 0 })
          p.v = FUITE * (0.85 + (p.dec + 1.1) * 0.12)
          p.pause = 0
          return
        }
      }
      t = this.troubles.get(p.id)
      if (this.sortants.has(p.id)) {
        p.pause = 0.2
        if (t || (credit-- > 0 && (this.regagner(p, t, perils, rues, o) || true))) this.sortants.delete(p.id)
        return
      }
      if (!t) {
        if (credit > 0 && (rang + this.tour) % 9 === 0) credit -= this.contourner(p, perils, rues, o) ? 1 : 0
        return
      }
      if (p.route !== t.route) {
        this.rendre(p, t)
        return
      }
      const fin = t.route.length - 1
      // au bout, on ne s'éparpille pas : ce point-là a été choisi
      if (p.i + p.sens === fin && !p.ex) [p.ex, p.ez] = [0.01, 0]
      if (p.i < fin) return
      if (t.but === 'fuite') {
        const q = perils.find((q) => q.id === t.peril!.id)
        t.guet = q?.vif ? 0 : t.guet + dt
        if (t.guet < GUET + (rang % 5) * 0.8) {
          // à l'abri, on se retourne
          const a = Math.atan2(t.peril!.x - p.x, t.peril!.z - p.z)
          p.lacet += Math.atan2(Math.sin(a - p.lacet), Math.cos(a - p.lacet)) * (1 - Math.exp(-dt * 6))
          p.pause = Math.max(p.pause, 0.3)
          return
        }
        if (credit > 0 && this.regagner(p, t, perils, rues, o)) credit--
        else p.pause = 0.5
        return
      }
      const { rue, vers } = t
      this.rendre(p, t)
      p.route = rue
      p.i = vers
      p.ex = p.ez = 0
      p.pause = 0
    })
    for (const k of this.troubles.keys()) if (!vus.has(k)) this.troubles.delete(k)
  }

  /** des gravats sur sa route ? */
  private contourner(p: Promeneur, perils: Peril[], rues: Point[][], o: Obstacles): boolean {
    const j = p.i + p.sens
    if (j < 0 || j >= p.route.length || !perils.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 9)) return false
    const bout = j === 0 || j === p.route.length - 1
    if (bout && !p.ex) return false
    const but: Point = [p.route[j][0] + (bout ? p.ex : p.dec), p.route[j][1] + (bout ? p.ez : p.dec * 0.6)]
    const pres = (x: number, z: number) => perils.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 2)
    const brule = perils.some((q) => q.vif && Math.hypot(but[0] - q.x, but[1] - q.z) < q.vif)
    if (!brule && droit(o, [p.x, p.z], but, pres)) return false
    const l = brule ? null : chemin(o, p.x, p.z, (x, z) => Math.hypot(x - but[0], z - but[1]) < 1.2)
    if (l) this.prendre(p, undefined, { but: 'detour', route: l, peril: null, guet: 0 }, p.route, j)
    else if (!this.regagner(p, undefined, perils, rues, o)) p.pause = 1.5
    return true
  }
  /** la rue sûre la plus proche */
  private regagner(p: Promeneur, t: Trouble | undefined, perils: Peril[], rues: Point[][], o: Obstacles): boolean {
    const sur = ([x, z]: Point) => passe(o, x, z) && !perils.some((q) => Math.hypot(x - q.x, z - q.z) < (q.vif || q.r))
    let mieux: { d: number; rue: Point[]; j: number } | null = null
    for (const rue of rues)
      rue.forEach((c, j) => {
        const d = Math.hypot(c[0] - p.x, c[1] - p.z)
        if (d > 1 && d < PORTEE - 1 && sur(c) && (!mieux || d < mieux.d)) mieux = { d, rue, j }
      })
    const m = mieux as { d: number; rue: Point[]; j: number } | null
    const l = m && chemin(o, p.x, p.z, (x, z) => Math.hypot(x - m.rue[m.j][0], z - m.rue[m.j][1]) < 1)
    if (!l) return false
    this.prendre(p, t, { but: 'detour', route: l, peril: null, guet: 0 }, m.rue, m.j)
    p.pause = 0
    return true
  }
  private prendre(p: Promeneur, t: Trouble | undefined, n: Pick<Trouble, 'but' | 'route' | 'peril' | 'guet'>, rue = t?.rue ?? p.route, vers = t?.vers ?? p.i): void {
    if (t) this.rendre(p, t)
    this.troubles.set(p.id, { ...n, rue, vers, dec: p.dec, v: p.v })
    p.route = n.route
    p.i = 0
    p.sens = 1
    p.dec = 0
    p.ex = p.ez = 0
  }
  private rendre(p: Promeneur, t: Trouble): void {
    p.dec = t.dec
    p.v = t.v
    this.troubles.delete(p.id)
  }
}
