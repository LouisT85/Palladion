import { UNITS } from '../../game/data'
import type { VillageCible } from '../../game/expeditions'
import { HEROS } from '../../game/heros'
import type { ExpeditionEnCours } from '../../game/store'
import type { HeroId, UnitId } from '../../game/types'

/** ce qu'un des nôtres répond au chef : toujours l'état réel de l'assaut */
export function crier(exp: ExpeditionEnCours, v: VillageCible, qui: { unite: UnitId; heros?: HeroId }): { nom: string; texte: string } {
  const nom = qui.heros ? HEROS[qui.heros].nom : UNITS[qui.unite].nom
  const b = exp.battle
  const eux = b.fighters.filter((f) => f.camp === 'defense' && f.etat !== 'mort').length
  const nous = b.fighters.filter((f) => f.camp === 'attaque' && f.etat !== 'mort' && f.etat !== 'fuite').length
  const coeur = exp.ouvrages?.find((o) => o.coeur)
  const dire = (): string => {
    if (exp.result) return exp.result.victoire ? (exp.intention === 'secours' ? 'La place respire. On peut rentrer.' : 'C’est fini ici. On charge les chariots et on rentre.') : 'On ne passera pas aujourd’hui. Ramenez-nous.'
    if (exp.intention === 'secours') return eux > 0 ? `Encore ${eux} ${eux > 1 ? 'assiégeants tiennent' : 'assiégeant tient'} la porte. On les pousse dehors !` : 'La voie est libre, jusqu’à la place !'
    if (v.mur > 0 && !b.breche) return `Leur mur tient encore. Il reste ${Math.max(0, Math.round(exp.wallHp))} points à abattre avant de passer.`
    if (eux > nous) return `Ils sont ${eux}, nous sommes ${nous}. Il va falloir que chacun compte double.`
    if (eux > 0) return `Plus que ${eux} en face. Restez derrière nous, chef.`
    if (coeur && coeur.hp > 0) return `La garnison est à terre. Reste à abattre : ${coeur.nom.toLowerCase()}.`
    return 'La place est à nous !'
  }
  return { nom, texte: dire() }
}
