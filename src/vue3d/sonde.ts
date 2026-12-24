/*
 * LA SONDE. Savoir où un édifice est plein (voir pleins.ts) prend de vingt à deux cents
 * millisecondes : cela se fait sur un fil à part, un modèle à la fois.
 */
import { creux, sonder, type Pan, type Plein } from './pleins'

export interface ASonder {
  tampon: Uint8Array
  idx: Uint32Array
  /** les triangles que l'on dessine de près comme de loin */
  de: number
  fin: number
  /** c'est le terrain : on en rend le relevé, qui servira aux édifices */
  terrain?: boolean
  pan?: Pan
  /** le relevé du terrain, pour un fil qui commence */
  sol?: Float32Array
}
export type Sonde = [plein: Plein | null, sol: Float32Array | null]

let sol: Float32Array | null = null
const fil = self as unknown as { onmessage: ((e: MessageEvent<ASonder>) => void) | null; postMessage: (m: Sonde) => void }
if (typeof document === 'undefined')
  fil.onmessage = ({ data: d }) => {
    sol = d.terrain ? creux(d.tampon, d.idx) : (d.sol ?? sol)
    fil.postMessage([d.terrain || !sol ? null : sonder(d.tampon, d.idx, d.de, d.fin, sol, d.pan), d.terrain ? sol : null])
  }
