import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApres } from './relief'

const vus: boolean[] = []
function Temoin({ depuis, ms }: { depuis: unknown; ms: number }) {
  vus.push(useApres(depuis, ms))
  return null
}

describe('ce qu’on laisse voir avant de le compter', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const dernier = () => vus[vus.length - 1]
  it('attend son tour, une fois par événement, et pas du tout si rien ne le demande', () => {
    const racine = createRoot(document.createElement('div'))
    const montrer = (depuis: unknown, ms: number) => act(() => racine.render(<Temoin depuis={depuis} ms={ms} />))
    const [a, b] = [{}, {}]
    montrer(null, 0)
    expect(dernier()).toBe(false)
    montrer(a, 1000)
    act(() => void vi.advanceTimersByTime(900))
    expect(dernier()).toBe(false)
    act(() => void vi.advanceTimersByTime(200))
    expect(dernier()).toBe(true)
    // l'expédition suivante attend à son tour ; un échec se dit tout de suite
    montrer(b, 1000)
    expect(dernier()).toBe(false)
    montrer(b, 0)
    expect(dernier()).toBe(true)
    act(() => racine.unmount())
  })
})
