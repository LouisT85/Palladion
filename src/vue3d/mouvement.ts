import { projeter, type M4, type V3 } from './maths'

/*
 * D'OÙ VIENT CHAQUE HOMME. L'image qui s'accumule (voir accumuler.ts) retrouve un mur d'une image à l'autre par
 * la profondeur ; un homme qui court, non : son passé est ailleurs, on le jetait, et il restait flou comme une image
 * agrandie. Le moteur sait pourtant où il était : on le dit à la carte, un rectangle par personne, du plus lointain
 * au plus proche. N'en gardent la marque que les points qui montrent quelqu'un, à la distance de cette personne-là.
 */

/** ce qui bouge sous un même nom : douze nombres par exemplaire (voir file.ts), et la boîte de son modèle */
export interface Troupe {
  v: Float32Array
  nb: number
  boite: readonly number[]
  /** à la taille d'un homme : on le peint aussi à la finesse de l'écran, voir `detailler` dans moteur.ts */
  menu?: boolean
}

/** nombres par rectangle : son milieu et ses demi-côtés à l'écran, le chemin parcouru en part d'écran, la distance de l'œil, et 1 s'il a bougé, ½ s'il est resté là */
export const PAR_HOMME = 8
/** au-delà, en mètres d'une image à l'autre, ce n'est plus le même homme */
const FOULEE = 0.5
/** demi-largeur d'un cheval ou d'un homme les bras ouverts */
const LARGE = 1.1
/** une flèche court bien plus vite : elle se voit nette sans cela, voir FS_ACCUMULER */
const VOLE = /^(fleche|trait|javelot|pierre|balle|boulet|carreau)/

export class Mouvements {
  private avant = new Map<string, { v: Float32Array; nb: number }>()
  private d = new Float32Array(PAR_HOMME * 256)
  /** au moins un homme a changé de place */
  bouge = false
  /** du plus lointain au plus proche : à quelle distance il est, et quelle part de l'écran tient son rectangle */
  private menus: [number, number][] = []

  /** `vp` : d'où l'on regarde ; `vpAvant` : d'où l'on regardait. Rend les rectangles, les plus lointains d'abord */
  suivre(troupes: Iterable<readonly [string, Troupe]>, vp: M4, vpAvant: M4): Float32Array {
    const l: number[][] = []
    const vues = new Map<string, { v: Float32Array; nb: number }>()
    this.bouge = false
    this.menus = []
    for (const [cle, { v, nb, boite: b, menu }] of troupes) {
      if (!nb || VOLE.test(cle)) continue
      vues.set(cle, { v, nb })
      const a = this.avant.get(cle)
      // la lance dépasse, mais c'est l'homme que l'on suit : un rectangle à sa taille ne mord pas sur ses voisins
      const r0 = Math.min(Math.max(-b[0], b[3], -b[2], b[5]) + 0.1, LARGE)
      for (let i = 0; i < nb * 12; i += 12) {
        const [x, y, z, k] = [v[i], v[i + 1], v[i + 2], v[i + 7]]
        const [r, bas, haut] = [r0 * k, y + b[1] * k - 0.1, y + b[4] * k + 0.1]
        let [x0, x1, y0, y1, loin] = [9, -9, 9, -9, 0]
        for (let c = 0; c < 8; c++) {
          const px = x + (c & 1 ? r : -r)
          const py = c & 2 ? haut : bas
          const pz = z + (c & 4 ? r : -r)
          const w = vp[3] * px + vp[7] * py + vp[11] * pz + vp[15]
          loin = w > 0.3 ? loin : -1
          const ex = (vp[0] * px + vp[4] * py + vp[8] * pz + vp[12]) / w
          const ey = (vp[1] * px + vp[5] * py + vp[9] * pz + vp[13]) / w
          x0 = Math.min(x0, ex)
          x1 = Math.max(x1, ex)
          y0 = Math.min(y0, ey)
          y1 = Math.max(y1, ey)
        }
        if (loin < 0 || x0 > 1 || x1 < -1 || y0 > 1 || y1 < -1) continue
        const milieu: V3 = [x, (bas + haut) / 2, z]
        const dist = vp[3] * x + vp[7] * milieu[1] + vp[11] * z + vp[15]
        if (menu) this.menus.push([dist, ((Math.min(1, x1) - Math.max(-1, x0)) * (Math.min(1, y1) - Math.max(-1, y0))) / 4])
        const j = a ? plusProche(a, i, x, y, z) : -1
        if (!a || j < 0) continue
        const [dx, dy, dz] = [a.v[j] - x, a.v[j + 1] - y, a.v[j + 2] - z]
        const la = projeter(vpAvant, milieu)
        const etait = projeter(vpAvant, [x + dx, milieu[1] + dy, z + dz])
        // un millième de point ne se voit pas : celui qui ne bouge pas garde exactement ses points
        const [u, w] = [(etait[0] - la[0]) / 2, (etait[1] - la[1]) / 2]
        const vif = Math.abs(u) + Math.abs(w) > 2e-6
        if (vif) this.bouge = true
        l.push([(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, u, w, dist, vif ? 1 : 0.5])
      }
    }
    this.avant = vues
    l.sort((p, q) => q[6] - p[6])
    if (l.length * PAR_HOMME > this.d.length) this.d = new Float32Array(l.length * PAR_HOMME * 2)
    l.forEach((q, i) => this.d.set(q, i * PAR_HOMME))
    return this.d.subarray(0, l.length * PAR_HOMME)
  }

  /** à partir de quelle distance leurs rectangles, tous ensemble, tiennent dans cette part de l'écran */
  des(part: number): number {
    for (const [d, aire] of this.menus.sort((p, q) => q[0] - p[0])) if ((part -= aire) < 0) return d
    return 0
  }
}

/** l'exemplaire d'avant le plus près d'ici ; le même rang d'abord, c'est presque toujours lui */
function plusProche(a: { v: Float32Array; nb: number }, i: number, x: number, y: number, z: number): number {
  const { v, nb } = a
  let [j, d] = [-1, FOULEE * FOULEE]
  const voir = (k: number) => {
    const e = (v[k] - x) ** 2 + (v[k + 1] - y) ** 2 + (v[k + 2] - z) ** 2
    if (e < d) [j, d] = [k, e]
  }
  if (i < nb * 12) voir(i)
  if (d > 1e-8) for (let k = 0; k < nb * 12 && d > 1e-8; k += 12) voir(k)
  return j
}

export const VS_ELAN = /* glsl */ `#version 300 es
precision highp float; layout(location=0) in vec4 aCadre; layout(location=1) in vec4 aElan; flat out vec4 vElan;
void main(){ vElan=aElan; gl_Position=vec4(aCadre.xy+aCadre.zw*(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.),0.,1.); }`
export const FS_ELAN = /* glsl */ `#version 300 es
precision highp float; flat in vec4 vElan; out vec4 o; uniform sampler2D uFond; // le plus proche des neuf voisins, et ce qui bouge : voir FS_SONDER
void main(){ vec4 f=texelFetch(uFond,ivec2(gl_FragCoord.xy),0); if(f.w>.5||f.w<.1||abs(f.x-vElan.z)>${LARGE.toFixed(2)}) discard; o=vElan; }`
