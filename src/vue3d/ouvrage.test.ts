import { beforeEach, describe, expect, it } from 'vitest'
import { useGame } from '../game/store'
import { embaucher, ouvrage } from './ouvrage'

describe('les ordres du chef', () => {
  beforeEach(() => {
    localStorage.clear()
    useGame.getState().init()
    useGame.getState().reset()
    useGame.setState((s) => ({ resources: { ...s.resources, bois: 340, pierre: 340, grain: 300, bronze: 300 } }))
  })
  const de = (b: Parameters<typeof ouvrage>[1]) => ouvrage(useGame.getState(), b)

  it('dit ce qui bloque, et ne propose que ce que le store acceptera', () => {
    expect(de('ferme').etat).toBe('pret')
    useGame.getState().upgrade('ferme')
    expect(de('ferme').etat).toBe('chantier')
    useGame.getState().upgrade('scierie')
    expect(de('carriere')).toMatchObject({ etat: 'refus', mot: 'Deux chantiers déjà en cours' })
  })
  it('nomme l’Agora quand elle est trop basse', () => {
    useGame.setState((s) => ({ buildings: { ...s.buildings, ferme: { ...s.buildings.ferme, level: 1 } } }))
    expect(de('ferme').mot).toBe('Agora niveau 2 requise')
  })
  it('embauche dans la limite des postes', () => {
    useGame.setState({ villageois: ['a', 'b', 'c'].map((id) => ({ id, nom: id, poste: null, metier: id === 'c' ? 'ferme' : 'forge', neLe: -15 })) as never })
    useGame.setState((s) => ({ buildings: { ...s.buildings, ferme: { ...s.buildings.ferme, level: 1 } } }))
    const n = de('ferme').embauche
    expect(n).toBeGreaterThan(0)
    const noms = embaucher('ferme')
    expect(noms).toHaveLength(n)
    // les gens du métier passent devant
    expect(noms[0]).toBe('c')
    expect(de('ferme').embauche).toBe(0)
  })
})
