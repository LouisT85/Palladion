import { FLEUR_LOIN, FLEURS, fleur } from './fleurs'
import type { Moteur } from './moteur'
import { cloture, fanal, pave, VARIANTES } from './voirie'

/** au-delà, l'arbre en fleurs prend son modèle d'horizon, et le pavé le sien */
export const LISIERE = 34
const PAVE_LOIN = 24

/** les modèles des bords de route, communs à la cité et au pays des autres : voir voirie.ts, fleurs.ts et vergers.ts */
export function border(m: Moteur): void {
  for (let i = 0; i < VARIANTES; i++) {
    m.grouper(`pave${i}`, pave(i), true, undefined, [0, PAVE_LOIN])
    m.grouper(`pave${i}~`, pave(i, false), false, undefined, [PAVE_LOIN, 1e9])
  }
  for (const f of FLEURS) {
    m.grouper(f, fleur(f), false, 'fleur', [0, FLEUR_LOIN])
    m.grouper(`${f}~`, fleur(f, true), true, 'fleur', [FLEUR_LOIN, 1e9])
  }
  for (let i = 0; i < 3; i++) m.grouper(`cloture${i}`, cloture(i))
  m.grouper('fanal', fanal())
}
