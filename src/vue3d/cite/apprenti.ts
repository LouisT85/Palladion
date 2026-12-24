/*
 * L'APPRENTI. Dresser le plan d'un édifice prend d'un trait 2 à 12 ms, relever ses
 * corps jusqu'à dix fois plus la première fois : on le fait hors du fil de l'image.
 */
import { colis, executer, type Fait, type Ordre } from './relais'

const fil = self as unknown as { onmessage: (e: MessageEvent<[number, Ordre]>) => void; postMessage: (m: [number, Fait], t: Transferable[]) => void }
fil.onmessage = ({ data: [cle, o] }) => {
  const r = executer(o)
  fil.postMessage([cle, r], colis(r).flatMap((c) => [c.data, c.idx.buffer, ...(c.d ? [c.d.idx.buffer] : [])]))
}
