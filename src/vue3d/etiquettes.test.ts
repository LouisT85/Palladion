import { describe, expect, it } from 'vitest'
import { BUILDING_IDS } from '../game/data'
import { LEGENDE } from './etiquettes'

describe('la légende de la cité', () => {
  it('deux édifices n’ont jamais la même couleur : c’est elle qui les cerne et qui les marque sur le plan', () => {
    expect(new Set(BUILDING_IDS.map((b) => LEGENDE[b].couleur)).size).toBe(BUILDING_IDS.length)
  })
})
