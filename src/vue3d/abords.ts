import { FLEUR_LOIN, FLEURS, fleur } from './fleurs'
import type { Moteur } from './moteur'
import { marche, MODELES_RUE } from './rues'
import { about, caillasse, caniveau, cloture, CLOTURES, fanal, pave, VARIANTES } from './voirie'

/** au-delà, la pierre prend son modèle d'horizon ; les arbres ont le leur, voir `modeler` */
const PAVE_LOIN = 22
/** passé cette distance, un caillou ne fait plus un pixel */
const CAILLOU_LOIN = 24

/** les modèles des bords de route, communs à la cité et au pays des autres : voir voirie.ts, rues.ts, fleurs.ts et vergers.ts */
export function border(m: Moteur): void {
  const deux = (cle: string, f: (fin: boolean) => ReturnType<typeof pave>, ombre: boolean) => {
    m.grouper(cle, f(true), ombre, undefined, [0, PAVE_LOIN])
    m.grouper(`${cle}~`, f(false), false, undefined, [PAVE_LOIN, 1e9])
  }
  for (let i = 0; i < VARIANTES; i++) deux(`pave${i}`, (fin) => pave(i, fin), true)
  for (const [k, f] of MODELES_RUE) deux(k, f, false)
  m.grouper('caniveau', caniveau(), false)
  for (const i of [0, 1]) m.grouper(`seuil${i}`, marche(i), false)
  for (let i = 0; i < 2; i++) m.grouper(`caillasse${i}`, caillasse(i), false, undefined, [0, CAILLOU_LOIN])
  for (const f of FLEURS) {
    m.grouper(f, fleur(f), false, 'fleur', [0, FLEUR_LOIN])
    m.grouper(`${f}~`, fleur(f, true), true, 'fleur', [FLEUR_LOIN, 1e9])
  }
  for (let i = 0; i < CLOTURES; i++) {
    m.grouper(`cloture${i}`, cloture(i))
    m.grouper(`cloture${i}!`, cloture(i, true))
  }
  m.grouper('about', about())
  m.grouper('about!', about(true))
  m.grouper('fanal', fanal())
}
