import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Relance } from './relance'

describe('la vue 3D qui s’arrête', () => {
  let cachee = false
  beforeEach(() => {
    vi.useFakeTimers()
    cachee = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => cachee)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('se rouvre deux fois, puis laisse le joueur décider', () => {
    const rouvrir = vi.fn()
    const r = new Relance(rouvrir)
    expect([r.tenter(0), r.tenter(5000), r.tenter(9000)]).toEqual([true, true, false])
    vi.runAllTimers()
    expect(rouvrir).toHaveBeenCalledTimes(2)
    r.forcer()
    expect(rouvrir).toHaveBeenCalledTimes(3)
    expect(r.tenter(10_000)).toBe(true)
  })

  it('un arrêt de temps en temps ne compte pas contre elle', () => {
    const r = new Relance(vi.fn())
    expect([0, 70_000, 140_000, 210_000].map((t) => r.tenter(t))).toEqual([true, true, true, true])
  })

  it('page cachée, elle attend le retour', () => {
    const rouvrir = vi.fn()
    cachee = true
    new Relance(rouvrir).tenter(0)
    vi.runAllTimers()
    expect(rouvrir).not.toHaveBeenCalled()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(rouvrir).toHaveBeenCalledTimes(1)
  })
})
