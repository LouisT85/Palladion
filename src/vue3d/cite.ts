import type { BuildingId } from '../game/types'
import { Atelier, type Batir, type Decor } from './cite/commun'
import { carriere, forge, scierie } from './cite/metiers'
import { ferme, port } from './cite/rivage'
import type { Saison3D } from './plantes'
import { agora, caserne, maisons, redoute, temple } from './cite/ville'
import { Maillage, USURE } from './maillage'
import { hauteur, LIEUX } from './terrain'

export type { Decor }
export { arpenter, assise, echafauder, inachever, ouvriers, palier, piqueter, planter, RELAIS } from './cite/chantier'
export { batirRemparts } from './cite/enceintes'
export { coupures, ESCALIERS, RONDE } from './cite/murs'
export { aFlot, animerRivage, enMer, navire, PIECES, TREUIL } from './cite/navires'

const PLANS: Record<Exclude<BuildingId, 'remparts'>, Batir> = { agora, temple, maisons, ferme, scierie, carriere, forge, caserne, port, redoute }

/** `saison` ne change que la ferme : ses cultures et ses ouvrages */
export function batir(id: Exclude<BuildingId, 'remparts'>, n: number, saison: Saison3D = 'ete'): Decor {
  const m = new Maillage(n * 17 + id.length * 5 + id.charCodeAt(0))
  m.usure = USURE[n] ?? 1
  m.soigne = true
  const a = new Atelier(m, true)
  const l = LIEUX[id]
  const y = id === 'scierie' || id === 'carriere' ? hauteur(l.x, l.z) : 0
  if (n > 0) a.dans(l.x, y, l.z, l.lacet, () => (id === 'ferme' ? ferme(a, n, saison) : PLANS[id](a, n)))
  m.ranger()
  return a
}
