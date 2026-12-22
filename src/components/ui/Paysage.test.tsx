import { afterEach, describe, expect, it, vi } from 'vitest'
import { coucher } from './Paysage'

const poser = (plein: () => Promise<void>, lock?: (o: string) => Promise<void>) => {
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: plein })
  Object.defineProperty(screen, 'orientation', { configurable: true, value: lock ? { lock } : {} })
}
afterEach(() => {
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
  Reflect.deleteProperty(screen, 'orientation')
})

describe('coucher le téléphone', () => {
  it('demande le plein écran, puis le paysage', async () => {
    const ordre: string[] = []
    poser(async () => void ordre.push('plein'), async (o) => void ordre.push(o))
    expect(await coucher()).toBe(true)
    expect(ordre).toEqual(['plein', 'landscape'])
  })
  it('dit non quand le navigateur refuse ou ne sait pas, sans rien casser', async () => {
    poser(vi.fn(async () => {}))
    expect(await coucher()).toBe(false)
    poser(() => Promise.reject(new Error('refus')), async () => {})
    expect(await coucher()).toBe(false)
  })
})
