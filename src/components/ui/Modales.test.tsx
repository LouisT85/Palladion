import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GEO_VILLAGE, creerBataille } from '../../game/combat'
import { HEROS } from '../../game/heros'
import { useGame } from '../../game/store'
import { monter, reinitialiser, type Montage } from '../test-utils'
import { ModaleArcHeros } from './Heros'
import { ModaleEvenement, ModaleHorsLigne } from './Modales'

/*
 * UNE DÉCISION NE COUVRE PAS UN COMBAT. Ouverte avant l'assaut, elle s'efface le
 * temps qu'on se batte, puis revient : rien n'est perdu ni tranché d'office.
 */

let m: Montage | null = null
beforeEach(() => reinitialiser())
afterEach(() => {
  m?.demonter()
  m = null
  reinitialiser()
})

const bataille = () =>
  creerBataille({
    attaquants: [{ enemy: 'pillard', count: 2 }],
    defenseurs: { lancier: 2, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0 },
    wallLevel: 1,
    now: Date.now(),
    geo: GEO_VILLAGE,
    campJoueur: 'defense',
    wallHpTotal: 200,
  })

describe('les décisions attendent la fin du combat', () => {
  it('un dilemme s’efface pendant l’assaut et revient ensuite', () => {
    useGame.setState({ battle: bataille(), activeEvent: { defId: 'peste', roll: 0.5, startedAt: Date.now() } })
    m = monter(<ModaleEvenement />)
    expect(m.texte()).not.toContain('LA FIÈVRE')
    m.demonter()
    useGame.setState({ battle: null })
    m = monter(<ModaleEvenement />)
    expect(m.texte()).toContain('LA FIÈVRE')
    m.demonter()
    useGame.setState({ battleReport: { titre: 'Assaut repoussé !' } as never })
    m = monter(<ModaleEvenement />)
    expect(m.texte()).not.toContain('LA FIÈVRE')
  })

  it('la parole d’un héros aussi', () => {
    const noeud = HEROS.hector.arc[0].id
    useGame.setState({ battle: bataille(), arcHeros: { heros: 'hector', noeud } as never })
    m = monter(<ModaleArcHeros />)
    expect(m.qq('.modale')).toHaveLength(0)
    m.demonter()
    useGame.setState({ battle: null })
    m = monter(<ModaleArcHeros />)
    expect(m.qq('.modale')).toHaveLength(1)
  })

  it('la récolte de l’absence aussi, et elle ne parle que de ressources', () => {
    useGame.setState({ battle: bataille(), offlineSummary: { ms: 9 * 3_600_000, gains: [{ quoi: 'bois', n: 120 }] } })
    m = monter(<ModaleHorsLigne />)
    expect(m.texte()).toBe('')
    m.demonter()
    useGame.setState({ battle: null })
    m = monter(<ModaleHorsLigne />)
    expect(m.texte()).toContain('9 h 00')
    expect(m.texte()).toContain('+120')
    expect(m.texte()).toContain('ni assaut')
    // neuf heures dehors, huit de récolte : on le dit
    expect(m.texte()).toContain('8 heures durant')
  })
})
