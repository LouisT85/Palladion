import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { maintenant } from './horloge'
import { useGame } from './store'
import { veiller } from './veille'

const PAS = 100
let relever = () => {}
let visible = true

function regarder(v: boolean): void {
  visible = v
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  visible = true
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (visible ? 'visible' : 'hidden'))
  localStorage.clear()
  useGame.getState().reset()
  useGame.setState({ mode: 'bac-a-sable', tutoriel: null, tutorialDone: true, nextAttackAt: maintenant() + 20 * 60_000 })
  relever = veiller(useGame.getState, PAS)
})
afterEach(() => {
  relever()
  regarder(true)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** le tick de test remplit les coffres : on les vide, sinon l'absence n'a rien à rapporter */
const vider = () => useGame.setState({ resources: { bois: 0, pierre: 0, grain: 0, bronze: 0 } })
const restant = () => useGame.getState().nextAttackAt - maintenant()

describe('le jeu ne tourne pas en arrière-plan', () => {
  it('une heure dans une autre application ne rapproche pas l’assaut d’une seconde', () => {
    vi.advanceTimersByTime(5_000)
    const avant = restant()
    const battu = useGame.getState().lastSeen
    vider()
    regarder(false)
    vi.advanceTimersByTime(3_600_000)
    expect(useGame.getState().lastSeen).toBe(battu)
    expect(useGame.getState().battle).toBeNull()

    regarder(true)
    expect(restant()).toBe(avant)
    expect(useGame.getState().offlineSummary!.ms).toBe(3_600_000)
    // et le village repart
    vi.advanceTimersByTime(1_000)
    expect(restant()).toBe(avant - 1_000)
  })

  it('la page fermée depuis l’arrière-plan compte l’absence depuis le départ', () => {
    vi.advanceTimersByTime(5_000)
    const avant = restant()
    vider()
    regarder(false)
    relever()
    vi.advanceTimersByTime(2 * 3_600_000)
    visible = true
    useGame.getState().init()
    expect(useGame.getState().offlineSummary!.ms).toBe(2 * 3_600_000)
    expect(Math.abs(restant() - avant)).toBeLessThanOrEqual(PAS)
  })

  it('un ordinateur rabattu, page restée ouverte, n’est pas du temps joué', () => {
    vi.advanceTimersByTime(5_000)
    const avant = restant()
    vider()
    // l'horloge saute, sans un seul battement ni un seul événement
    vi.setSystemTime(Date.now() + 5 * 3_600_000)
    vi.advanceTimersByTime(PAS)
    expect(Math.abs(restant() - avant)).toBeLessThanOrEqual(2 * PAS)
    expect(useGame.getState().battle).toBeNull()
    expect(useGame.getState().offlineSummary!.ms).toBeGreaterThanOrEqual(5 * 3_600_000)
  })

  it('un onglet ouvert sans être regardé attend qu’on le regarde', () => {
    relever()
    visible = false
    relever = veiller(useGame.getState, PAS)
    const avant = restant()
    vi.advanceTimersByTime(600_000)
    regarder(true)
    expect(restant()).toBe(avant)
  })
})
