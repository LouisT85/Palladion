import { PAS, type Maillage } from './maillage'

/*
 * OÙ L'ON BUTE, OÙ L'ON POSE LE PIED. Plutôt que de décrire chaque étal à la
 * main, on échantillonne les édifices tels qu'ils sont dessinés : ce qui se voit
 * arrête, ce qui est plat et bas se monte. Les marches du temple se gravissent
 * donc sans qu'aucune règle ne parle de marches.
 */
const DEMI = 62
const C = 0.2
const N = Math.round((DEMI * 2) / C)
const H = 0.25
const NY = 28
const Y0 = -1
const ETAGES = 4
/** ce qu'un pas franchit */
const MARCHE = 0.5
/** jusqu'où un corps sent la matière autour de lui */
const CLOCHE = 0.45

/** un carré de cases, ou une fenêtre découpée dedans */
interface Fenetre {
  i0: number
  j0: number
  w: number
  h: number
  /** un bit par tranche de hauteur */
  plein: Uint32Array
  sols: Float32Array
}
const fenetre = (i0: number, j0: number, w: number, h: number): Fenetre => ({ i0, j0, w, h, plein: new Uint32Array(w * h), sols: new Float32Array(w * h * ETAGES).fill(-9) })
const caser = (v: number): number => Math.floor((v + DEMI) / C)

export class Obstacles {
  private g = fenetre(0, 0, N, N)
  private get plein() {
    return this.g.plein
  }
  private get sols() {
    return this.g.sols
  }

  constructor(murs: Maillage[]) {
    for (const m of murs) for (const _ of lire(m, this.g)) void _
  }
  /** la même lecture, en plusieurs images */
  static *dresser(murs: Maillage[]): Generator<void, Obstacles> {
    const o = new Obstacles([])
    for (const m of murs) yield* lire(m, o.g)
    return o
  }
  /** la même carte, pour qui doit savoir qu'elle a changé */
  copie(): Obstacles {
    const o = new Obstacles([])
    o.g = { ...this.g, plein: this.g.plein.slice(), sols: this.g.sols.slice() }
    return o
  }
  /**
   * Relit un carré du monde, et lui seul, sans rien changer avant d'avoir fini :
   * un édifice s'ouvre ou s'effondre en pleine bataille, l'image n'attend pas.
   */
  *relire([x0, z0, x1, z1]: readonly [number, number, number, number], murs: Maillage[]): Generator<void, () => void> {
    const [i0, j0] = [Math.max(0, caser(x0)), Math.max(0, caser(z0))]
    const f = fenetre(i0, j0, Math.max(0, Math.min(N - 1, caser(x1)) - i0 + 1), Math.max(0, Math.min(N - 1, caser(z1)) - j0 + 1))
    for (const m of murs) yield* lire(m, f)
    return () => {
      for (let j = 0; j < f.h; j++) {
        const [de, vers] = [j * f.w, (j0 + j) * N + i0]
        this.g.plein.set(f.plein.subarray(de, de + f.w), vers)
        this.g.sols.set(f.sols.subarray(de * ETAGES, (de + f.w) * ETAGES), vers * ETAGES)
      }
    }
  }
  /** les mêmes, avec ceci en plus : relire toute la ville pour un muret coûterait une saccade */
  avec(murs: Maillage[]): Obstacles {
    const g = this.etendre(murs)
    for (;;) {
      const q = g.next()
      if (q.done) return q.value
    }
  }
  /** de même, en plusieurs images : la carte pèse sept mégaoctets, on la recopie par bandes */
  *etendre(murs: Maillage[]): Generator<void, Obstacles> {
    const o = new Obstacles([])
    yield
    for (let j = 0; j < N; j += 60) {
      const [de, vers] = [j * N, Math.min(N, j + 60) * N]
      o.g.plein.set(this.g.plein.subarray(de, vers), de)
      o.g.sols.set(this.g.sols.subarray(de * ETAGES, vers * ETAGES), de * ETAGES)
      yield
    }
    for (const m of murs) yield* lire(m, o.g)
    return o
  }
  private case(x: number, z: number): number {
    const i = caser(x)
    const j = caser(z)
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
  }
  /** ce qui porte les pieds ici, sans lever la jambe plus haut qu'une marche */
  sol(x: number, z: number, pieds: number): number {
    const k = this.case(x, z)
    let h = -9
    if (k >= 0)
      for (let e = 0; e < ETAGES; e++) {
        const s = this.sols[k * ETAGES + e]
        if (s > h && s <= pieds + MARCHE) h = s
      }
    return h
  }
  /** y a-t-il de la matière entre deux hauteurs ? */
  bute(x: number, z: number, y0: number, y1: number): boolean {
    const k = this.case(x, z)
    if (k < 0) return false
    const a = Math.max(0, Math.ceil((y0 - Y0) / H))
    const b = Math.min(NY - 1, Math.floor((y1 - Y0) / H))
    return b >= a && ((this.plein[k] >>> a) & ((1 << (b - a + 1)) - 1)) !== 0
  }
  /**
   * De combien la matière serre un corps, de 0 à 1, et de quel côté s'en écarter. La carte est
   * en cases de vingt centimètres : flouée par une cloche, elle rend aux huttes leur rondeur et
   * aux murs de biais leur fil, et l'on glisse le long sans sentir les cases. Pris entre deux
   * murs, il n'y a plus de côté qui vaille : le dernier nombre dit de 0 à 1 s'il y en a un.
   */
  serre(x: number, z: number, pieds: number, rayon = CLOCHE): [number, number, number, number] {
    const [a, b] = [pieds + MARCHE + 0.02, pieds + 1.15]
    let [d, nx, nz] = [0, 0, 0]
    for (let j = caser(z - rayon); j <= caser(z + rayon); j++)
      for (let i = caser(x - rayon); i <= caser(x + rayon); i++) {
        const [cx, cz] = [(i + 0.5) * C - DEMI, (j + 0.5) * C - DEMI]
        const q = 1 - ((cx - x) ** 2 + (cz - z) ** 2) / (rayon * rayon)
        if (q <= 0 || !this.bute(cx, cz, a, b)) continue
        d += q * q
        nx += (x - cx) * q
        nz += (z - cz) * q
      }
    const n = Math.hypot(nx, nz)
    return n < 0.03 ? [0, 0, 0, 0] : [(d * 3 * C * C) / (Math.PI * rayon * rayon), nx / n, nz / n, Math.min(1, n / 0.4)]
  }
  /** un corps tient-il debout ici ? */
  libre(x: number, z: number, pieds: number): boolean {
    const r = 0.17
    const b = pieds + MARCHE + 0.02
    return ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, c]) => this.bute(x + a, z + c, b, pieds + 1.15))
  }
}

/** porte un maillage dans la fenêtre ; rend la main de temps en temps */
function* lire(m: Maillage, g: Fenetre): Generator<void> {
  const o = m.tampon()
  const f = new Float32Array(o.buffer, o.byteOffset, (m.n * PAS) / 4)
  const { plein, sols } = g
  // la fenêtre en unités du monde
  const [wx0, wz0, wx1, wz1] = [g.i0 * C - DEMI, g.j0 * C - DEMI, (g.i0 + g.w) * C - DEMI, (g.j0 + g.h) * C - DEMI]
  let travail = 0
  for (let t = 0; t < m.idx.length; t += 3) {
    if (++travail > 1500) {
      travail = 0
      yield
    }
    const a = m.idx[t] * 8
    const b = m.idx[t + 1] * 8
    const c = m.idx[t + 2] * 8
    if (Math.max(f[a], f[b], f[c]) < wx0 || Math.min(f[a], f[b], f[c]) > wx1 || Math.max(f[a + 2], f[b + 2], f[c + 2]) < wz0 || Math.min(f[a + 2], f[b + 2], f[c + 2]) > wz1) continue
    const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2]
    const vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const aire = Math.hypot(nx, ny, nz)
    if (aire < 1e-7) continue
    const plat = ny / aire > 0.75
    const nu = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) / 0.14))
    const nv = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) / 0.14))
    travail += (nu * nv) >> 4
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv * (1 - i / nu) + 1e-6; j++) {
        const u = i / nu
        const v = j / nv
        const y = f[a + 1] + uy * u + vy * v
        const ci = caser(f[a] + ux * u + vx * v) - g.i0
        const cj = caser(f[a + 2] + uz * u + vz * v) - g.j0
        if (ci < 0 || cj < 0 || ci >= g.w || cj >= g.h) continue
        const k = cj * g.w + ci
        const e = Math.floor((y - Y0) / H)
        if (e >= 0 && e < NY) plein[k] |= 1 << e
        if (!plat) continue
        for (let q = k * ETAGES; q < (k + 1) * ETAGES; q++) {
          if (sols[q] < -8) {
            sols[q] = y
            break
          }
          if (Math.abs(sols[q] - y) < 0.1) {
            sols[q] = Math.max(sols[q], y)
            break
          }
        }
      }
  }
}
