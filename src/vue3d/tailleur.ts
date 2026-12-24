/*
 * LE TAILLEUR. Réduire les trois cents modèles de la cité prend une seconde sur un
 * ordinateur, trois ou quatre sur un téléphone. Sur le fil de l'image, cela faisait
 * dix secondes de cadence basse à l'ouverture : on taille à part.
 */
import { alleger, CASE_PAR_ERREUR, type Loin } from './allege'
import { PAS } from './codes'
import { possible, pret, Reducteur } from './simplifie'

export interface Ouvrage {
  cle: number
  tampon: Uint8Array
  n: number
  idx: Uint32Array
  /** de combien de mètres chaque version peut s'écarter du modèle */
  erreurs: readonly number[]
  /** où finit, dans la liste, l'esquisse, puis ce qui porte ombre, puis ce qui se voit de loin */
  esq: number
  porte: number
  fin: number
}
/** les versions de loin d'un modèle, de la plus fine à la plus grosse ; leurs sommets ajoutés se suivent */
export function reduire({ tampon, n, idx, erreurs, esq, porte, fin }: Omit<Ouvrage, 'cle'>, juste = possible()): (Loin | null)[] {
  const m = { n, tampon: () => tampon }
  const r = juste ? new Reducteur(tampon, n, idx, porte, fin, esq) : null
  let base = n
  return erreurs.map((e) => {
    const l = r ? r.reduire(e, base) : alleger(m, idx, e * CASE_PAR_ERREUR, porte, fin, base, esq)
    base += (l?.sommets.length ?? 0) / PAS
    return l
  })
}

const fil = self as unknown as { onmessage: ((e: MessageEvent<Ouvrage>) => void) | null; postMessage: (m: [number, (Loin | null)[]], t: Transferable[]) => void }
if (typeof document === 'undefined')
  fil.onmessage = async ({ data }) => {
    // sans WebAssembly, ou s'il échoue, les cases d'allege.ts font l'affaire
    const juste = possible() && (await pret().then(() => true, () => false))
    const l = reduire(data, juste)
    fil.postMessage([data.cle, l], l.flatMap((q) => (q ? [q.idx.buffer, q.sommets.buffer] : [])))
  }
