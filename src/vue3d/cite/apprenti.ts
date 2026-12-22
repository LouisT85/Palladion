/*
 * L'APPRENTI. Dresser le plan d'un édifice prend d'un trait 2 à 12 ms, relever ses
 * corps jusqu'à dix fois plus la première fois : on le fait hors du fil de l'image.
 */
import type { Saison3D } from '../plantes'
import type { Edifice, Rendu } from './relais'
import { livrer } from './relais'

const fil = self as unknown as { onmessage: (e: MessageEvent<[number, Edifice, number, Saison3D]>) => void; postMessage: (m: [number, Rendu], t: Transferable[]) => void }
fil.onmessage = ({ data: [cle, b, n, saison] }) => {
  const r = livrer(b, n, saison)
  fil.postMessage([cle, r], [r.decor.m.data, r.decor.m.idx.buffer, r.bois.data, r.bois.idx.buffer])
}
