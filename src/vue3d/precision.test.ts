import { describe, expect, it } from 'vitest'
import { Registre, TABLE, type Carreau } from './peau'
import moteur from './moteur.ts?raw'
import { enEntiers } from './precision'
import * as SHADERS from './shaders'

describe('les entiers des shaders', () => {
  it('sont déclarés sur 32 bits, juste après la version : avant elle, le programme ne compile pas', () => {
    const src = enEntiers(SHADERS.FS_SOL)
    expect(src.startsWith('#version 300 es\nprecision highp int;\n')).toBe(true)
    expect(src.length).toBe(SHADERS.FS_SOL.length + 'precision highp int;\n'.length)
  })

  it('tous les programmes passent par là', () => {
    expect([...moteur.matchAll(/gl\.shaderSource\((.*)\)/g)].map((m) => m[1])).toEqual(['s, enEntiers(src)'])
  })

  it('chaque programme commence par sa version : rien ne passe entre les mailles', () => {
    for (const [nom, src] of Object.entries(SHADERS)) if (typeof src === 'string' && src.includes('void main(')) expect(enEntiers(src), nom).not.toBe(src)
  })

  // pourquoi cela compte : sur 16 bits, un carreau aux coordonnées négatives ne se reconnaît plus
  it('un carreau négatif demande plus de 16 bits', () => {
    const r = new Registre(64)
    const lu = (i: number, j: number, bits: number) => {
      const c: Carreau = { n: 6, i, j, d: 1, place: -1 }
      r.choisir([c], () => 1, 9)
      const e = r.table[6 * TABLE * TABLE + (j & (TABLE - 1)) * TABLE + (i & (TABLE - 1))] % 2 ** bits
      return Math.floor(e / 1024) === ((i & 2047) + (j & 2047) * 2048) % 2 ** bits
    }
    expect([lu(3, 0, 32), lu(-1, 0, 32), lu(0, -1, 32), lu(-1, -1, 32)]).toEqual([true, true, true, true])
    expect([lu(3, 0, 16), lu(-1, 0, 16), lu(0, -1, 16), lu(-1, -1, 16)]).toEqual([true, false, false, false])
  })
})
