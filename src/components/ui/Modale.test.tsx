import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { monter, reinitialiser, type Montage } from '../test-utils'
import { Modale } from './Modale'

/** jsdom ne connaît pas l'horloge des dessins animés : on la lui donne */
function horloge(svg: SVGSVGElement, arretee: boolean) {
  let a = arretee
  Object.assign(svg, { pauseAnimations: () => { a = true }, unpauseAnimations: () => { a = false }, animationsPaused: () => a })
  return () => a
}

let m: Montage | null = null
beforeEach(() => {
  reinitialiser()
  vi.useFakeTimers()
})
afterEach(() => {
  m?.demonter()
  m = null
  vi.useRealTimers()
})

describe('les dessins animés d’une fenêtre qui défile', () => {
  it('s’arrêtent le temps du geste ; ceux qu’on avait figés exprès le restent', () => {
    m = monter(<Modale titre="Essai" onFermer={() => {}}><svg data-q="vif" /><svg data-q="fige" /></Modale>)
    const corps = document.querySelector('.modale-corps')!
    const vif = horloge(corps.querySelector('[data-q=vif]')!, false)
    const fige = horloge(corps.querySelector('[data-q=fige]')!, true)
    corps.dispatchEvent(new Event('scroll'))
    corps.dispatchEvent(new Event('scroll'))
    expect([vif(), fige()]).toEqual([true, true])
    vi.advanceTimersByTime(400)
    expect([vif(), fige()]).toEqual([false, true])
    // et au geste suivant, on recommence
    corps.dispatchEvent(new Event('scroll'))
    expect(vif()).toBe(true)
    vi.advanceTimersByTime(400)
    expect([vif(), fige()]).toEqual([false, true])
  })
})
