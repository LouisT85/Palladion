import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGame } from '../../game/store'
import { ETAPES } from '../../game/tutoriel'
import { monter, reinitialiser, type Montage } from '../test-utils'
import { useVolet } from './feuille'
import { BarreTelephone, OrdresTelephone, VoletTelephone } from './Telephone'

/*
 * AU TÉLÉPHONE, RIEN NE SE POSE SUR LA CITÉ SANS QU'ON L'AIT DEMANDÉ. Le joueur
 * trouvait l'écran « trop surchargé et pas intuitif » : on garde donc la règle d'un
 * seul volet à la fois, et celle d'une barre où chaque chose tient en un mot.
 */
let m: Montage | null = null
const jouer = () => {
  m = monter(
    <>
      <BarreTelephone />
      <VoletTelephone />
    </>,
  )
}
const volet = () => m!.q('.tel-volet')
const bouton = (dit: RegExp) => m!.qq('button').find((b) => dit.test(b.getAttribute('aria-label') ?? b.textContent ?? '')) as HTMLElement
const toucher = (dit: RegExp) => act(() => bouton(dit).click())

beforeEach(() => {
  reinitialiser()
  act(() => {
    useVolet.setState({ ouverte: null, prise: null })
    useGame.setState({ mode: 'bac-a-sable', tutoriel: null, panel: null, selected: null, battle: null, expedition: null, warned: false, incomingWave: null, appelSecours: null })
  })
})
afterEach(() => {
  m?.demonter()
  m = null
  reinitialiser()
})

/*
 * LE GESTE « RETOUR » D'ANDROID sortait du jeu, menu ouvert ou non. Le navigateur
 * tient la pile des choses à fermer : on lui en remet une par panneau ouvert, et rien
 * quand rien n'est ouvert - là, « retour » doit bien quitter le jeu.
 */
describe('le geste « retour »', () => {
  const pile: { onclose: (() => void) | null; destroy: () => void }[] = []
  const retour = () => act(() => pile.pop()?.onclose?.())
  beforeEach(() => {
    pile.length = 0
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.stubGlobal(
      'CloseWatcher',
      class {
        onclose: (() => void) | null = null
        constructor() {
          pile.push(this)
        }
        destroy() {
          const i = pile.indexOf(this)
          if (i >= 0) pile.splice(i, 1)
        }
      },
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('referme le volet, puis n’a plus rien à refermer', () => {
    jouer()
    expect(pile).toHaveLength(0)
    toucher(/^Menu$/)
    expect(pile).toHaveLength(1)
    retour()
    expect(volet()).toBeNull()
    expect(pile).toHaveLength(0)
  })
  it('referme la fiche du bâtiment', () => {
    jouer()
    act(() => useGame.getState().select('temple'))
    expect(pile).toHaveLength(1)
    retour()
    expect(useGame.getState().selected).toBeNull()
    expect(pile).toHaveLength(0)
  })
})

describe('la barre et ses volets', () => {
  it('n’ouvre rien toute seule, même quand l’ennemi approche', () => {
    jouer()
    act(() => useGame.setState({ warned: true, incomingWave: [{ enemy: 'pillard', count: 3 }] }))
    expect(volet()).toBeNull()
    expect(bouton(/Attaque ennemie dans/)).toBeTruthy()
  })
  it('n’a jamais deux volets ouverts, et le même bouton referme', () => {
    jouer()
    toucher(/^Menu$/)
    expect(volet()?.getAttribute('aria-label')).toBe('Menu')
    toucher(/Le temps/)
    expect(m!.qq('.tel-volet')).toHaveLength(1)
    expect(volet()?.getAttribute('aria-label')).toBe('Le village')
    toucher(/Le temps/)
    expect(volet()).toBeNull()
  })
  it('un volet chasse le bâtiment choisi, et choisir un bâtiment range le volet', () => {
    jouer()
    act(() => useGame.getState().select('ferme'))
    toucher(/^Menu$/)
    expect(useGame.getState().selected).toBeNull()
    act(() => useGame.getState().select('ferme'))
    expect(volet()).toBeNull()
  })
  it('le menu nomme tout ce que la barre de l’ordinateur disait en emblèmes', () => {
    jouer()
    toucher(/^Menu$/)
    for (const n of ['Expéditions', 'Panthéon', 'Héros', 'Défense', 'Journal', 'Annales', 'Aide']) expect(m!.qq('.tel-tuile').map((b) => b.textContent)).toContain(n)
    toucher(/^Panthéon$/)
    expect(useGame.getState().panel).toBe('pantheon')
    expect(volet()).toBeNull()
  })
  it('quand Zeus montre un bouton rangé dans un volet, ce volet s’ouvre', () => {
    const i = ETAPES.findIndex((e) => e.cibles?.includes('bouton-pantheon'))
    expect(i).toBeGreaterThanOrEqual(0)
    jouer()
    act(() => useGame.setState({ tutoriel: i }))
    expect(m!.q('[data-tuto="bouton-pantheon"]')).toBeTruthy()
  })
})

it('les ordres se rangent dans une pastille, se déplient en une rangée, et le choix se retient', () => {
  const bataille = () => {
    act(() => {
      useGame.getState().reset()
      useGame.setState({ mode: 'bac-a-sable', tutoriel: null, incomingWave: [{ enemy: 'pillard', count: 4 }], nextAttackAt: Date.now() - 1 })
      useGame.getState().tick()
    })
    expect(useGame.getState().battle).toBeTruthy()
  }
  m = monter(<OrdresTelephone />)
  expect(m.q('.tel-ordres')!.textContent).toBe('')
  bataille()
  expect(m.qq('.tel-rang')).toHaveLength(0)
  act(() => (m!.q('.tel-replie') as HTMLElement).click())
  expect(m.qq('.tel-rang')).toHaveLength(1)
  m.demonter()
  m = monter(<OrdresTelephone />)
  expect(m.qq('.tel-rang')).toHaveLength(1)
  act(() => (m!.q('.tel-plier') as HTMLElement).click())
  expect(m.qq('.tel-rang')).toHaveLength(0)
})
