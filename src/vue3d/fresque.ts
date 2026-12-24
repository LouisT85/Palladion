import type { BuildingId } from '../game/types'
import { calquesPerimes, dessinerSol, garderCalques, type PlanSol } from './terrain'

/*
 * LE SOL SE PEINT AILLEURS. Chemins usés, cours, places : les bords en sont flous, et
 * chaque flou repasse sur un million de points. À la fin de chaque chantier, le jeu
 * s'arrêtait donc deux dixièmes de seconde, le temps d'un trait de pinceau. Un autre
 * fil peint maintenant pendant que l'image continue, et rend ses calques tout faits.
 */
type Niveaux = Record<BuildingId, number>
export type Peinture = [niv: Niveaux, rangs: number[]]

interface Commande {
  cle: string
  faite: boolean
  fil: Worker
}
let commande: Commande | null = null

/** met le peintre à l'ouvrage si un calque a changé ; null s'il n'y a rien à peindre, ou personne pour le faire */
function commander(niv: Niveaux): Commande | null {
  const rangs = calquesPerimes(niv)
  if (!rangs.length || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null
  const cle = JSON.stringify([niv, rangs])
  if (commande?.cle === cle) return commande
  // la cité a changé pendant qu'il peignait : ce qu'il a commencé ne sert plus
  commande?.fil.terminate()
  commande = null
  try {
    const fil = new Worker(new URL('./peintre.ts', import.meta.url), { type: 'module' })
    const c: Commande = { cle, faite: false, fil }
    const finir = () => {
      c.faite = true
      fil.terminate()
      if (commande === c) commande = null
    }
    fil.onmessage = ({ data }: MessageEvent<Uint8Array[] | null>) => {
      if (data) garderCalques(niv, rangs, data)
      finir()
    }
    fil.onerror = finir
    fil.postMessage([niv, rangs] satisfies Peinture)
    return (commande = c)
  } catch {
    return null
  }
}

/** le plan du sol, sans arrêter l'image ; rend « attend » tant que le peintre n'a pas fini, et peint soi-même s'il manque */
export function* dessinerSolPeuAPeu(niv: Niveaux): Generator<void | 'attend', PlanSol> {
  const c = commander(niv)
  const tard = performance.now() + 6000
  while (c && !c.faite && performance.now() < tard) yield 'attend'
  return dessinerSol(niv)
}
