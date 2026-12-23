import { BUILDINGS, RES } from '../game/data'
import { candidatsPour, chantiersMenes, fmtDuree, peutPayer, postesPourvus, postesTotal, useGame } from '../game/store'
import type { BuildingId, ResourceId } from '../game/types'

type Etat = ReturnType<typeof useGame.getState>

export interface Ouvrage {
  niveau: number
  etat: 'pret' | 'chantier' | 'refus' | 'fini' | 'ruine'
  /** ce qui se passe ou ce qui bloque, en quelques mots */
  mot: string
  cout: [ResourceId, number][]
  /** les postes vides qu'on peut pourvoir tout de suite */
  embauche: number
}

/** peut-on bâtir ici, maintenant ? Sinon, pourquoi. Mêmes règles que `upgrade` dans le store. */
export function ouvrage(s: Etat, b: BuildingId): Ouvrage {
  const e = s.buildings[b]
  const vides = e.level > 0 && !e.ruine ? postesTotal(s, b) - postesPourvus(s, b) : 0
  const base = { niveau: e.level, cout: [] as Ouvrage['cout'], embauche: vides > 0 ? Math.min(vides, candidatsPour(s, b).length) : 0 }
  if (e.ruine) return { ...base, etat: 'ruine', mot: 'En ruine' }
  if (e.targetLevel !== undefined) return { ...base, etat: 'chantier', mot: `Niveau ${e.targetLevel} dans ${fmtDuree((e.busyUntil ?? 0) - s.lastSeen).replaceAll(' ', '\u00a0')}` }
  if (e.level >= 4) return { ...base, etat: 'fini', mot: 'Niveau maximal' }
  const prix = BUILDINGS[b].costs[e.level]
  const cout = (Object.entries(prix) as [ResourceId, number][]).filter(([, n]) => n > 0)
  const refus = (mot: string): Ouvrage => ({ ...base, cout, etat: 'refus', mot })
  if (b !== 'agora' && e.level + 1 > s.buildings.agora.level) return refus(`Agora niveau ${e.level + 1} requise`)
  if (chantiersMenes(s) >= 2) return refus('Deux chantiers déjà en cours')
  if (!peutPayer(s.resources, prix)) {
    const manque = cout.filter(([r, n]) => s.resources[r] < n).map(([r, n]) => `${Math.ceil(n - s.resources[r])} ${RES[r].nom.toLowerCase()}`)
    return refus(`Il manque ${manque.join(', ')}`)
  }
  return { ...base, cout, etat: 'pret', mot: '' }
}

/** met les bras libres au travail, les gens du métier d'abord ; rend leurs noms */
export function embaucher(b: BuildingId): string[] {
  const noms: string[] = []
  for (const v of candidatsPour(useGame.getState(), b)) {
    const s = useGame.getState()
    if (postesTotal(s, b) <= postesPourvus(s, b)) break
    s.affecter(v.id, b)
    noms.push(v.nom)
  }
  return noms
}
