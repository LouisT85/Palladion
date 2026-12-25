import { describe, expect, it } from 'vitest'
import { AGIT, taire } from './redites'

/** une carte qui note tout ce qui lui parvient */
function carte() {
  const recus: string[] = []
  const dire = (nom: string) => (...a: unknown[]) => void recus.push(`${nom} ${a.map((x) => (ArrayBuffer.isView(x) || Array.isArray(x) ? `[${Array.from(x as number[])}]` : typeof x === 'object' && x ? (x as { nom: string }).nom : String(x))).join(' ')}`)
  const noms = ['uniform1f', 'uniform1i', 'uniform2f', 'uniform3f', 'uniform4f', 'uniform3fv', 'uniform4fv', 'uniformMatrix4fv', 'activeTexture', 'bindTexture', 'deleteTexture', 'texImage2D', 'texParameteri', 'generateMipmap', 'drawArrays']
  const gl = Object.assign(Object.create(Object.fromEntries(noms.map((n) => [n, dire(n)]))), { TEXTURE0: 100 }) as WebGL2RenderingContext
  taire(gl)
  return { gl, recus, pris: () => recus.splice(0) }
}
const place = (nom: string) => ({ nom }) as unknown as WebGLUniformLocation
const image = (nom: string) => ({ nom }) as unknown as WebGLTexture

describe('ce que l’on dit à la carte', () => {
  it('une valeur répétée ne part pas ; une valeur qui change, ou une autre place, si', () => {
    const { gl, pris } = carte()
    const [a, b] = [place('a'), place('b')]
    gl.uniform3f(a, 1, 2, 3)
    gl.uniform3f(a, 1, 2, 3)
    gl.uniform3f(b, 1, 2, 3)
    gl.uniform3f(a, 1, 2, 4)
    gl.uniform1i(b, 0)
    expect(pris()).toEqual(['uniform3f a 1 2 3', 'uniform3f b 1 2 3', 'uniform3f a 1 2 4', 'uniform1i b 0'])
    gl.uniform1f(null, 4)
    expect(pris()).toEqual([])
  })
  it('zéro n’est pas « rien » : la première valeur part toujours', () => {
    const { gl, pris } = carte()
    gl.uniform1f(place('a'), 0)
    gl.uniform4f(place('b'), 0, 0, 0, 0)
    gl.uniform4fv(place('c'), [0, 0, 0, 0])
    expect(pris()).toHaveLength(3)
  })
  it('une liste se compare nombre à nombre, même si c’est le même tableau que l’on a changé', () => {
    const { gl, pris } = carte()
    const [u, l] = [place('a'), new Float32Array([0.1, 2, 3, 4])]
    gl.uniform4fv(u, l)
    gl.uniform4fv(u, [0.1, 2, 3, 4])
    expect(pris()).toHaveLength(1)
    l[2] = 9
    gl.uniform4fv(u, l)
    gl.uniform4fv(u, new Float32Array(8))
    expect(pris()).toHaveLength(2)
  })
  it('la même place remplie par une liste puis par des nombres ne garde pas le souvenir de l’une pour l’autre', () => {
    for (const [f, fv, l] of [['uniform4f', 'uniform4fv', [1, 2, 3, 4]], ['uniform3f', 'uniform3fv', [1, 2, 3]]] as const) {
      const { gl, pris } = carte()
      const g = gl as unknown as Record<string, (...a: unknown[]) => void>
      const u = place('a')
      g[fv](u, l)
      g[f](u, ...l.map((x) => x * 2))
      g[fv](u, l)
      g[f](u, ...l.map((x) => x * 2))
      expect(pris(), f).toHaveLength(4)
    }
  })
  it('une texture déjà branchée à son unité ne se rebranche pas, et l’unité ne change que si l’on s’en sert', () => {
    const { gl, pris } = carte()
    const [t, q] = [image('t'), image('q')]
    gl.activeTexture(103)
    gl.bindTexture(7, t)
    gl.activeTexture(105)
    gl.bindTexture(7, q)
    expect(pris()).toEqual(['activeTexture 103', 'bindTexture 7 t', 'activeTexture 105', 'bindTexture 7 q'])
    gl.activeTexture(103)
    gl.bindTexture(7, t)
    gl.activeTexture(105)
    gl.bindTexture(7, q)
    expect(pris()).toEqual([])
    // à la même unité, une texture plate et une texture à couches ne se gênent pas
    gl.bindTexture(8, t)
    gl.bindTexture(7, q)
    expect(pris()).toEqual(['bindTexture 8 t'])
  })
  it('ce qui agit sur la texture branchée le fait à la bonne unité, même quand son branchement était une redite', () => {
    const { gl, pris } = carte()
    const [t, q] = [image('t'), image('q')]
    gl.activeTexture(101)
    gl.bindTexture(7, t)
    gl.activeTexture(102)
    gl.bindTexture(7, q)
    pris()
    gl.activeTexture(101)
    gl.bindTexture(7, t)
    gl.generateMipmap(7)
    gl.texParameteri(7, 1, 2)
    expect(pris()).toEqual(['activeTexture 101', 'generateMipmap 7', 'texParameteri 7 1 2'])
  })
  it('une texture jetée se débranche de partout : la suivante se branche pour de bon', () => {
    const { gl, pris } = carte()
    const t = image('t')
    gl.bindTexture(7, t)
    gl.deleteTexture(t)
    gl.bindTexture(7, null)
    expect(pris()).toEqual(['activeTexture 100', 'bindTexture 7 t', 'deleteTexture t'])
    gl.bindTexture(7, t)
    expect(pris()).toEqual(['bindTexture 7 t'])
  })
  it('se pose une seule fois : deux moteurs sur la même toile partagent le même souvenir', () => {
    const { gl, pris } = carte()
    taire(gl)
    gl.uniform1f(place('a'), 1)
    expect(pris()).toHaveLength(1)
  })
  it('connaît tous les ordres qui agissent sur la texture branchée', () => {
    for (const n of ['texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'texParameteri', 'texParameterf', 'copyTexImage2D', 'copyTexSubImage2D', 'copyTexSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage3D', 'generateMipmap', 'getTexParameter']) expect(AGIT.test(n), n).toBe(true)
    for (const n of ['bindTexture', 'createTexture', 'framebufferTexture2D', 'framebufferTextureLayer', 'isTexture']) expect(AGIT.test(n), n).toBe(false)
  })
})
