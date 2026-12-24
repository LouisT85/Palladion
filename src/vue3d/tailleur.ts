/*
 * LE TAILLEUR. Réduire les trois cents modèles de la cité prend une seconde sur un
 * ordinateur, trois ou quatre sur un téléphone. Sur le fil de l'image, cela faisait
 * dix secondes de cadence basse à l'ouverture : on taille à part.
 */
import { alleger, type Loin } from './allege'
import { PAS } from './codes'

export interface Ouvrage {
  cle: number
  tampon: Uint8Array
  n: number
  idx: Uint32Array
  mailles: readonly number[]
  porte: number
  fin: number
}
/** les versions de loin d'un modèle, de la plus fine à la plus grosse ; leurs sommets ajoutés se suivent */
export function reduire({ tampon, n, idx, mailles, porte, fin }: Omit<Ouvrage, 'cle'>): (Loin | null)[] {
  const m = { n, tampon: () => tampon }
  let base = n
  return mailles.map((c) => {
    const l = alleger(m, idx, c, porte, fin, base)
    base += (l?.sommets.length ?? 0) / PAS
    return l
  })
}

const fil = self as unknown as { onmessage: ((e: MessageEvent<Ouvrage>) => void) | null; postMessage: (m: [number, (Loin | null)[]], t: Transferable[]) => void }
if (typeof document === 'undefined')
  fil.onmessage = ({ data }) => {
    const l = reduire(data)
    fil.postMessage([data.cle, l], l.flatMap((q) => (q ? [q.idx.buffer, q.sommets.buffer] : [])))
  }
