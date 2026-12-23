import { afterEach, describe, expect, it, vi } from 'vitest'
import { charger } from './charger'

const w = window as { recharger?: () => boolean }
const absent = () => Promise.reject(new Error('Failed to fetch dynamically imported module'))

describe('charger un morceau du jeu', () => {
  afterEach(() => delete w.recharger)

  it('rend le morceau, sans rien recharger', async () => {
    w.recharger = vi.fn(() => true)
    expect(await charger(() => Promise.resolve(7))).toBe(7)
    expect(w.recharger).not.toHaveBeenCalled()
  })

  it('attend le rechargement quand le fichier manque, au lieu d’annoncer une panne', async () => {
    w.recharger = vi.fn(() => true)
    const issue = await Promise.race([charger(absent).then(() => 'rendu', () => 'panne'), new Promise((r) => setTimeout(() => r('attente'), 20))])
    expect(issue).toBe('attente')
    expect(w.recharger).toHaveBeenCalledOnce()
  })

  it('dit la panne si l’on vient déjà de recharger : jamais de boucle', async () => {
    w.recharger = () => false
    await expect(charger(absent)).rejects.toThrow('Failed to fetch')
  })
})
