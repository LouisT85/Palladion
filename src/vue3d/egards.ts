/**
 * LES ÉGARDS DUS AU CHEF. On le voit de dos, d'une caméra qui le suit à quelques pas :
 * un passant qui s'arrête entre elle et lui le cache, et trois font un mur. Chacun
 * le salue donc en passant, le contourne, et ne reste pas dans la vue.
 */
type P2 = readonly [x: number, z: number]
/** la place que l'on se tient, à cette distance du chef */
const PRES = 0.9
/** la demi-largeur du couloir entre la caméra et lui */
const VUE = 0.8
/** à combien de pas on commence à le contourner */
const DEVANT = 2.2
/** on ne se range pas en courant */
const ALLURE = 1.3
/** à cette distance, on le salue */
export const ABORD = 1.7
/** le temps d'un salut, en secondes ; et celui que laisse un passant à qui l'on peut parler */
const SALUT = 1.1
const ECOUTE = 6

/** ce qu'un passant a déjà donné de son temps au chef : tant qu'il en reste, il s'arrête et le regarde. Loin de lui, il oublie peu à peu */
export class Saluts {
  private donne = new Map<string, number>()
  saluer(id: string, d: number, interpelle: boolean, dt: number): boolean {
    const v = this.donne.get(id) ?? 0
    if (d >= ABORD) {
      if (v > dt / 4) this.donne.set(id, v - dt / 4)
      else this.donne.delete(id)
      return false
    }
    this.donne.set(id, Math.min(ECOUTE, v + dt))
    return v < (interpelle ? ECOUTE : SALUT)
  }
}

/** de quel côté, et à quelle vitesse, un passant se range ; nul s'il ne gêne pas. `cap` : là où il marche, s'il marche */
export function seRanger([x, z]: P2, cap: P2 | null, [cx, cz]: P2, [ox, oz]: P2): [vx: number, vz: number] {
  let vx = 0
  let vz = 0
  const rx = x - cx
  const rz = z - cz
  const d = Math.hypot(rx, rz)
  if (d < PRES) {
    const f = (ALLURE * (1 - d / PRES)) / Math.max(d, 1e-3)
    // au même point, il faut bien partir d'un côté
    vx += d < 1e-3 ? ALLURE : rx * f
    vz += rz * f
  }
  /** s'écarte de la droite qui part du chef vers (dx, dz), d'autant plus vite qu'il est dessus */
  const quitter = (dx: number, dz: number, large: number) => {
    const n = rx * -dz + rz * dx
    const f = (n < 0 ? -1 : 1) * ALLURE * Math.min(1, 1.35 - Math.abs(n) / large)
    vx += -dz * f
    vz += dx * f
  }
  const ax = ox - cx
  const az = oz - cz
  const l = Math.hypot(ax, az)
  if (l > 0.5) {
    const u = (rx * ax + rz * az) / l
    const n = Math.abs(rx * -az + rz * ax) / l
    if (u > 0 && u < l + 0.4 && n < VUE) quitter(ax / l, az / l, VUE)
  }
  if (cap && d < DEVANT && d > 1e-3) {
    // il vient droit dessus : il passe à côté, du côté où il est déjà
    const face = -(rx * cap[0] + rz * cap[1])
    const n = Math.abs(rx * -cap[1] + rz * cap[0])
    if (face > 0 && n < PRES) quitter(-cap[0], -cap[1], PRES)
  }
  const v = Math.hypot(vx, vz)
  return v > ALLURE ? [(vx / v) * ALLURE, (vz / v) * ALLURE] : [vx, vz]
}
