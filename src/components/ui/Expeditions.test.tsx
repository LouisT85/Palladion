import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { troupes } from '../../game/data'
import { useGame } from '../../game/store'
import { monter, reinitialiser, type Montage } from '../test-utils'
import { ExpeditionScene } from './Expeditions'

vi.mock('../../vue3d/expedition/VueExpedition', () => ({ default: ({ quitter }: { quitter: () => void }) => <button id="relief" onClick={quitter} /> }))

let m: Montage | null = null
const cliquer = (e: Element | null | undefined) => act(() => (e as HTMLElement).click())
const enRelief = () => {
  vi.stubEnv('MODE', 'development')
  vi.stubGlobal('WebGL2RenderingContext', class {})
}

describe('la scène d’expédition', () => {
  beforeEach(() => {
    reinitialiser()
    useGame.setState({ battle: null, expedition: null, expeditions: {}, army: troupes({ hoplite: 10 }) })
    useGame.getState().lancerExpedition('village-dardanien', troupes({ hoplite: 10 }))
  })
  afterEach(() => {
    m?.demonter()
    m = null
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    localStorage.removeItem('palladion-vue')
    reinitialiser()
  })

  it('reste sur la carte peinte sans WebGL 2, avec l’état des troupes et la retraite', () => {
    m = monter(<ExpeditionScene />)
    expect(m.q('.scene-exp svg.carte-exp')).not.toBeNull()
    expect(m.q('.statut-exp')?.textContent).toContain('Vos troupes : 10')
    expect(m.texte()).toContain('Sonner la retraite')
  })
  it('passe en relief quand la machine le peut, garde les mêmes commandes, et revient à la carte sur demande', async () => {
    enRelief()
    m = monter(<ExpeditionScene />)
    expect(m.q('.exp3d')).not.toBeNull()
    expect(m.q('svg.carte-exp')).toBeNull()
    expect(m.q('.statut-exp')?.textContent).toContain('Vos troupes : 10')
    expect(m.texte()).toContain('Sonner la retraite')
    await act(async () => void (await vi.dynamicImportSettled()))
    cliquer(m.q('#relief'))
    expect(m.q('svg.carte-exp')).not.toBeNull()
    cliquer(m.qq('button').find((b) => b.textContent === 'Voir l’assaut en 3D'))
    expect(m.q('.exp3d')).not.toBeNull()
  })
  it('respecte le joueur qui a choisi la carte', () => {
    enRelief()
    localStorage.setItem('palladion-vue', 'carte')
    m = monter(<ExpeditionScene />)
    expect(m.q('svg.carte-exp')).not.toBeNull()
  })
  it('montre le bilan et rend la main', () => {
    useGame.setState((s) => ({ expedition: { ...s.expedition!, result: { victoire: false, etoiles: 0, lignes: ['L’assaut a échoué.'] } } }))
    m = monter(<ExpeditionScene />)
    expect(m.texte()).toContain('L’assaut a échoué.')
    cliquer(m.qq('button').find((b) => b.textContent === 'Rentrer au village'))
    expect(useGame.getState().expedition).toBeNull()
  })
})
