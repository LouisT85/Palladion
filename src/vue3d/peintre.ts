/*
 * LE PEINTRE. Il peint les calques du sol hors du fil de l'image : voir fresque.ts.
 */
import type { Peinture } from './fresque'
import { peindreCalques } from './terrain'

const fil = self as unknown as { onmessage: (e: MessageEvent<Peinture>) => void; postMessage: (m: Uint8Array[] | null, t: Transferable[]) => void }
fil.onmessage = ({ data: [niv, rangs] }) => {
  // tous les navigateurs ne savent pas flouter sur un fil à part ; sans flou, les chemins auraient des bords de carton
  const v = 'filter' in OffscreenCanvasRenderingContext2D.prototype ? peindreCalques(niv, rangs) : null
  fil.postMessage(v, v ? v.map((c) => c.buffer as ArrayBuffer) : [])
}
