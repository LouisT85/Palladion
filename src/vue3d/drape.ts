import { borne, mix, type V3 } from './maths'

/*
 * ═══════════════════════════ LA CAPE DU CHEF ═══════════════════════════
 * On la voit de dos à chaque pas : elle mérite mieux qu'un balancement calculé.
 * Trois colonnes de nœuds pendent des épaules, dans le monde et non dans le corps :
 * un départ la laisse derrière, un virage l'enroule, un arrêt la rabat, un saut la
 * gonfle. Le shader (voir `cape` dans animation.ts) n'en reçoit que l'écart au repos.
 */
export const RANGS = 6
export const COLS = 3
/** au repos, dans le corps : demi-largeur et recul de l'étoffe, du col à l'ourlet */
const LARGE = [0.12, 0.19, 0.2, 0.205, 0.215, 0.222]
const RECUL = [0.068, 0.102, 0.124, 0.137, 0.151, 0.166]
const HAUT = 0.955
const LONG = 0.76
const PAS = 1 / 120
/** le poids, à l'échelle du corps ; la prise de l'air ; ce que l'étoffe dissipe en se froissant */
const G = 6.1
const AIR = 0.5
const MOU = 1.5
/** le chef part et s'arrête bien plus sec qu'un homme : l'étoffe n'en ressent qu'une part, et jamais plus que ceci */
const INERTIE = 0.4
const SECOUSSE = 4.5
/** la part d'un virage qu'elle suit d'elle-même */
const SUIT = 0.45

export class Drape {
  /** par nœud : écart au repos dans le corps (x, y, z), - */
  readonly ecarts = new Float32Array(RANGS * COLS * 4)
  private p = new Float64Array(RANGS * COLS * 3)
  private v = new Float64Array(RANGS * COLS * 3)
  private ancre: V3 | null = null
  private lacet = 0
  private vit: V3 = [0, 0, 0]
  private t = 0

  private repos(i: number, j: number): V3 {
    return [(j - 1) * LARGE[i], HAUT - (LONG * i) / (RANGS - 1), -RECUL[i] * (j === 1 ? 1 : 0.72)]
  }
  /** du corps au monde : le chef regarde (sin, cos) de son lacet */
  private monde(q: V3, o: V3, a: number, k: number): V3 {
    const [s, c] = [Math.sin(a), Math.cos(a)]
    return [o[0] + (q[0] * c + q[2] * s) * k, o[1] + q[1] * k, o[2] + (q[2] * c - q[0] * s) * k]
  }
  /** jusqu'où l'étoffe vient contre le dos : un doigt derrière la tunique, qui sinon la percerait */
  private dos(i: number, j: number): number {
    return this.repos(i, j)[2] - 0.022 * Math.min(1, i / 2)
  }
  private poser(o: V3, a: number, k: number): void {
    for (let i = 0; i < RANGS; i++)
      for (let j = 0; j < COLS; j++) {
        const [x, y] = this.repos(i, j)
        this.p.set(this.monde([x, y, this.dos(i, j)], o, a, k), (i * COLS + j) * 3)
      }
    this.v.fill(0)
    this.vit = [0, 0, 0]
    this.ancre = o
    this.lacet = a
  }

  /** o : les pieds ; a : le lacet ; k : la taille ; vent : 0 à 1 */
  avancer(o: V3, a: number, k: number, vent: number, dt: number): void {
    const u = this.ancre
    // un fondu, un changement de scène : l'étoffe suit sans claquer
    if (!u || Math.hypot(o[0] - u[0], o[1] - u[1], o[2] - u[2]) > 1.5 || dt > 0.25) this.poser(o, a, k)
    else {
      // les sous-pas tombent juste sur l'image : un reste reporté fouetterait l'étoffe
      const n = Math.max(1, Math.ceil(dt / PAS - 0.01))
      const h = Math.max(dt, 1e-3) / n
      const tour = Math.atan2(Math.sin(a - this.lacet), Math.cos(a - this.lacet))
      const vit: V3 = [(o[0] - u[0]) / (n * h), (o[1] - u[1]) / (n * h), (o[2] - u[2]) / (n * h)]
      let sec: V3 = [0, 1, 2].map((q) => -INERTIE * (vit[q] - this.vit[q]) / (n * h)) as V3
      const fort = Math.hypot(...sec)
      if (fort > SECOUSSE) sec = sec.map((x) => (x * SECOUSSE) / fort) as V3
      // elle ressent la secousse en un dixième de seconde
      const f0 = 1 - Math.exp(-dt / 0.1)
      this.vit = [0, 1, 2].map((q) => mix(this.vit[q], vit[q], f0)) as V3
      const [cs, sn] = [Math.cos((tour / n) * SUIT), Math.sin((tour / n) * SUIT)]
      for (let q = 1; q <= n; q++) {
        const f = q / n
        // le repère va avec le corps
        for (let e = 0; e < this.p.length; e += 3) {
          const [x, z] = [this.p[e] - mix(u[0], o[0], f - 1 / n), this.p[e + 2] - mix(u[2], o[2], f - 1 / n)]
          this.p[e] = mix(u[0], o[0], f) + x * cs + z * sn
          this.p[e + 1] += (o[1] - u[1]) / n
          this.p[e + 2] = mix(u[2], o[2], f) + z * cs - x * sn
        }
        this.pas(h, [mix(u[0], o[0], f), mix(u[1], o[1], f), mix(u[2], o[2], f)], this.lacet + tour * f, k, vit, sec, vent)
      }
      this.ancre = [...o]
      this.lacet = a
    }
    const [oo, aa] = [this.ancre!, this.lacet]
    const [s, c] = [Math.sin(aa), Math.cos(aa)]
    for (let i = 0; i < RANGS; i++)
      for (let j = 0; j < COLS; j++) {
        const e = (i * COLS + j) * 3
        const [x, y, z] = [(this.p[e] - oo[0]) / k, (this.p[e + 1] - oo[1]) / k, (this.p[e + 2] - oo[2]) / k]
        const r = this.repos(i, j)
        this.ecarts.set([x * c - z * s - r[0], y - r[1], x * s + z * c - r[2]], (i * COLS + j) * 4)
      }
  }

  private pas(h: number, o: V3, a: number, k: number, vit: V3, sec: V3, vent: number): void {
    const { p, v } = this
    this.t += h
    const t = this.t
    const avant = p.slice()
    const rafale = vent * (0.9 + 0.7 * Math.sin(t * 0.9) + 0.5 * Math.sin(t * 2.3 + 1))
    for (let i = 1; i < RANGS; i++)
      for (let j = 0; j < COLS; j++) {
        const e = (i * COLS + j) * 3
        // de petits tourbillons passent d'un bord à l'autre : elle ne pend jamais comme une planche
        const w = (0.25 + Math.hypot(vit[0], vit[2]) * 0.5) * Math.sin(t * 5.2 + j * 1.9 - i * 0.8)
        const air: V3 = [rafale * 0.93 + w * Math.cos(a) * 0.5, 0, rafale * 0.36 - w * Math.sin(a) * 0.5]
        for (let q = 0; q < 3; q++) {
          v[e + q] += ((air[q] - vit[q] - v[e + q]) * AIR - v[e + q] * MOU + sec[q] - (q === 1 ? G : 0)) * h
          p[e + q] += v[e + q] * h
        }
      }
    for (let j = 0; j < COLS; j++) p.set(this.monde(this.repos(0, j), o, a, k), j * 3)
    const lier = (m: number, n: number, l: number, dur: number) => {
      const [d, e] = [m * 3, n * 3]
      const [x, y, z] = [p[e] - p[d], p[e + 1] - p[d + 1], p[e + 2] - p[d + 2]]
      const r = Math.hypot(x, y, z) || 1e-6
      const c = ((r - l) / r) * dur
      const [wm, wn] = m < COLS ? [0, 1] : [0.5, 0.5]
      p[d] += x * c * wm
      p[d + 1] += y * c * wm
      p[d + 2] += z * c * wm
      p[e] -= x * c * wn
      p[e + 1] -= y * c * wn
      p[e + 2] -= z * c * wn
    }
    const ecart = (i: number, j: number, i2: number, j2: number) => {
      const [m, n] = [this.repos(i, j), this.repos(i2, j2)]
      return Math.hypot(m[0] - n[0], m[1] - n[1], m[2] - n[2]) * k
    }
    const [s, c] = [Math.sin(a), Math.cos(a)]
    for (let tour = 0; tour < 5; tour++) {
      for (let i = 1; i < RANGS; i++)
        for (let j = 0; j < COLS; j++) {
          lier((i - 1) * COLS + j, i * COLS + j, ecart(i - 1, j, i, j), 1)
          if (j) lier(i * COLS + j - 1, i * COLS + j, ecart(i, j - 1, i, j), 0.35)
        }
      // le dos, les jambes et le sol l'arrêtent
      for (let i = 1; i < RANGS; i++)
        for (let j = 0; j < COLS; j++) {
          const e = (i * COLS + j) * 3
          const r = this.repos(i, j)
          const [dx, dz] = [(p[e] - o[0]) / k, (p[e + 2] - o[2]) / k]
          const lx = dx * c - dz * s
          const lz = Math.min(dx * s + dz * c, this.dos(i, j))
          const bx = borne(lx, r[0] - 0.05 - 0.05 * i, r[0] + 0.05 + 0.05 * i)
          const ly = Math.max((p[e + 1] - o[1]) / k, 0.05)
          p.set(this.monde([bx, ly, lz], o, a, k), e)
        }
    }
    for (let e = COLS * 3; e < p.length; e++) v[e] = borne((p[e] - avant[e]) / h, -4, 4)
  }
}
