/*
 * L'OUVRIER. Tailler les quatre états d'un ouvrage prend un quart de seconde à un ordinateur,
 * une bonne seconde à un téléphone : cela se fait hors du fil de l'image, pendant la marche.
 */
import { VILLAGES_PAR_ID } from '../../game/expeditions'
import { aussitot } from '../cite/degats'
import { bourgDe } from './decor'
import { delabrer, modeler, plier, type Commande, type EtatPlie } from './etats'

const fil = self as unknown as { onmessage: (e: MessageEvent<Commande>) => void; postMessage: (m: EtatPlie, t: Transferable[]) => void }
fil.onmessage = ({ data: { village, piece, fronts } }) => {
  const v = VILLAGES_PAR_ID[village]
  const { pieces } = bourgDe(v)
  const p = pieces.find((q) => q.id === piece)!
  aussitot(delabrer(v, pieces, p, modeler(p, false), (n, e) => {
    const o = plier(piece, n, e)
    const { m } = o.e
    fil.postMessage(o, [m.data, m.idx.buffer, ...(m.d ? [m.d.idx.buffer] : [])])
  }, fronts))
}
