import { describe, expect, it } from 'vitest'
import { EVENTS_BY_ID } from '../../game/events'
import { bouts } from './Colore'

const de = (t: string) => bouts(t).flatMap((b) => (b.k ? [`${b.k}:${b.t}${b.res ? `/${b.res}` : ''}`] : []))

describe('les couleurs des dilemmes', () => {
  it('dit ce qu’on perd et ce qu’on gagne, ressource comprise', () => {
    expect(de('Ouvrir les greniers (−150 grain)')).toEqual(['cle:greniers', 'perte:−150 grain/grain'])
    expect(de('On rit. (+20 bronze, −12 faveur, +2 lanciers)')).toEqual(['gain:+20 bronze/bronze', 'perte:−12 faveur/faveur', 'gain:+2 lanciers'])
    expect(de('(Zeus +5, ambiance −7, Remparts −20 %)')).toEqual(['gain:Zeus +5', 'perte:ambiance −7', 'perte:Remparts −20 %'])
  })
  it('ne félicite pas d’une menace ou de malades en plus', () => {
    expect(de('(menace +4, +3 malades)')).toEqual(['perte:menace +4', 'perte:+3 malades'])
  })
  it('laisse un tiret, un mot plus long et une étiquette sans signe tranquilles', () => {
    expect(de('Réprimer - 3 hommes requis')).toEqual([])
    expect(de('Le portail, les bronzes, un Arèsien')).toEqual([])
    expect(de('Offrir 40 de grain')).toEqual(['cle:40 de grain/grain'])
  })
  it('ne perd pas une lettre, sur tous les dilemmes du jeu', () => {
    for (const e of Object.values(EVENTS_BY_ID)) for (const t of [e.texte, ...e.choices.map((c) => c.label)]) expect(bouts(t).map((b) => b.t).join('')).toBe(t)
  })
  it('relève chaque prix annoncé par un choix', () => {
    for (const e of Object.values(EVENTS_BY_ID))
      for (const c of e.choices) {
        const prix = c.label.match(/−\d+/g)?.length ?? 0
        expect(de(c.label).filter((x) => x.startsWith('perte:')), c.label).toHaveLength(prix)
      }
  })
})
