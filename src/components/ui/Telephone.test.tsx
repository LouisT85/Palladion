import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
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

it('les ordres tiennent en une rangée, sans rien quand on ne se bat pas', () => {
  m = monter(<OrdresTelephone />)
  expect(m.q('.moral-ligne')).toBeNull()
  expect(m.qq('.tel-rang')).toHaveLength(1)
})
