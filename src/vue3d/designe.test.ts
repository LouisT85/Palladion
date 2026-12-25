import { describe, expect, it } from 'vitest'
import type { BattleState, Fighter } from '../game/types'
import type { Barres } from './barres'
import { decrire, type Champ } from './designe'
import { Vies } from './vies'

/* L'ÉTIQUETTE DE CELUI QUE L'ON TOUCHE : des mots courts, et les mêmes chiffres que sa barre. */
const f = (id: string, plus: Partial<Fighter>): Fighter => ({ id, camp: 'attaque', type: 'guerrier', hp: 40, maxHp: 40, atk: 1, x: 0, y: 0, tx: 0, ty: 0, speed: 1, etat: 'marche', nextHit: 0, seed: 0, ...plus })

function champ(l: Fighter[], contre?: Fighter) {
  const vies = new Vies()
  const viesOuvrages = new Vies()
  for (const q of l) vies.dire(q.id, q.hp / q.maxHp)
  const barres = { nous: 'defense', source: { qui: (id: string) => l.find((q) => q.id === id), viesOuvrages }, troupe: () => ({ nb: 7, type: 'guerrier', part: 0.62, prises: true, cle: 'attaque/guerrier/0', camp: 'attaque' }) } as unknown as Barres
  const sc: Champ = { barres, contre: () => contre }
  return { vies, viesOuvrages, dire: (id: string, b: Partial<BattleState> = {}) => decrire(id, sc, vies, b as BattleState, (q) => (q === 'pan:0' ? { nom: 'Porte du Nord', max: 400 } : null)) }
}

describe('l’étiquette d’un combattant', () => {
  it('son métier, sa vie en chiffres, et contre qui il se bat', () => {
    const nous = f('b', { camp: 'defense', type: 'hoplite', etat: 'melee' })
    const { dire } = champ([f('a', { hp: 10, etat: 'melee' }), nous], nous)
    expect(dire('a')).toMatchObject({ vie: '10 / 40', suite: 'contre un hoplite', ton: 'eux' })
    expect(dire('b')).toMatchObject({ nom: 'Hoplite', ton: 'nous' })
  })
  it('la vie est celle que l’on voit : le coup que le moteur a compté mais que l’on n’a pas vu n’y est pas', () => {
    const { dire, vies } = champ([f('a', {})])
    vies.dire('a', 0.5)
    expect(dire('a')!.vie).toBe('40 / 40')
    vies.porter('a')
    expect(dire('a')!.vie).toBe('20 / 40')
  })
  it('le champion a son nom et sa couleur ; le mort est à terre', () => {
    const { dire, vies } = champ([f('a', { type: 'mercenaire' })])
    expect(dire('a', { champion: { fighterId: 'a', nom: 'Xanthos' } } as Partial<BattleState>)).toMatchObject({ nom: 'Xanthos', ton: 'or' })
    vies.dire('a', 0)
    vies.porter('a')
    expect(dire('a')).toMatchObject({ vie: '0', suite: 'à terre' })
  })
  it('une troupe se compte, un mur se nomme, et l’inconnu ne dit rien', () => {
    const { dire, viesOuvrages } = champ([])
    expect(dire('troupe:attaque/guerrier/0')).toMatchObject({ vie: '62 %', suite: 'dans la mêlée', ton: 'eux' })
    expect(dire('troupe:attaque/guerrier/0')!.nom).toMatch(/^7 /)
    viesOuvrages.dire('pan:0', 0.25)
    expect(dire('pan:0')).toMatchObject({ nom: 'Porte du Nord', vie: '100 / 400', ton: 'nous' })
    expect(dire('bat:rien')).toBeNull()
  })
})
