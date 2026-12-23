import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOMS_FEMININS, NOMS_VILLAGEOIS } from './data'
import { stockageMax, useGame } from './store'

/*
 * Ce qui entre à l'entrepôt, et ce qu'on en dit. Le compte rendu d'une expédition annonçait
 * « +200 bois » à qui n'avait plus une place : les réserves ne bougeaient pas d'une bûche.
 */
describe('le butin d’une expédition', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useGame.getState().reset()
  })
  afterEach(() => {
    vi.useRealTimers()
    useGame.getState().reset()
  })

  it('dit ce qui n’a pas trouvé de place', () => {
    const n = stockageMax(useGame.getState())
    useGame.setState({
      tutoriel: null,
      tutorialDone: true,
      resources: { bois: n, pierre: n, grain: n, bronze: n },
      army: { ...useGame.getState().army, hoplite: 20 },
      nextAttackAt: Date.now() + 3_600_000,
    })
    useGame.getState().lancerExpedition('camp-pillards', { ...useGame.getState().army, hoplite: 20 })
    for (let i = 0; i < 2400 && !useGame.getState().expedition?.result; i++) {
      vi.advanceTimersByTime(250)
      useGame.getState().tick()
    }
    const r = useGame.getState().expedition!.result!
    const lignes = r.lignes.join('\n')
    expect(r.victoire).toBe(true)
    expect(lignes).toContain('Butin : +')
    expect(lignes).toMatch(/Entrepôt plein : \d+ bois/)
  })
})

describe('les prénoms', () => {
  it('chaque prénom féminin est bien de ceux que l’on donne au village', () => {
    expect([...NOMS_FEMININS].filter((n) => !(NOMS_VILLAGEOIS as readonly string[]).includes(n))).toEqual([])
  })
})
