import { describe, expect, it } from 'vitest'
import { FS_AGRANDIR, PIQUE } from './agrandir'
import moteur from './moteur.ts?raw'
import { enEntiers } from './precision'
import { FS_FINAL, FS_FINAL_CERNE } from './shaders'

describe('l’agrandisseur', () => {
  it('ne lit que par `textureLod` : une lecture implicite dans une branche rend n’importe quoi', () => {
    expect(FS_AGRANDIR).not.toMatch(/\btexture\(|\bdFd[xy]\b|\bfwidth\b|\btextureGather\b/)
    expect(enEntiers(FS_AGRANDIR)).not.toBe(FS_AGRANDIR)
  })
  it('une plage unie ressort telle quelle : ce qu’on ajoute et ce qu’on retranche se compensent', () => {
    const [, lisse, somme] = FS_AGRANDIR.match(/\(m\+k\*([\d.]+)-\(w\+z\)\*net\)\/\(([\d.]+)-2\.\*net\)/)!.map(Number)
    const net = Number(FS_AGRANDIR.match(/net=([\d.]+)\*/)![1])
    expect(somme).toBeCloseTo(1 + 2 * lisse, 3)
    expect(net).toBeGreaterThan(0)
    // au-delà, le pavé et les tuiles fourmillent plus que dans l'image native
    expect(net).toBeLessThan(0.4)
    expect(PIQUE).toBeLessThan(0.55)
  })
  it('la netteté reste entre les quatre voisins : aucun toit ne prend de liseré clair', () => {
    expect(FS_AGRANDIR).toMatch(/m=clamp\(.*,mi,ma\)/)
  })
  it('un seul grain par image, posé à la taille de l’écran', () => {
    for (const f of [FS_FINAL, FS_FINAL_CERNE]) expect(f).toMatch(/if\(uGrain>0\.\) c\+=/)
    // qui ne cerne rien n'a pas à en payer les lectures
    expect(FS_FINAL).not.toMatch(/cerne\(|uSilhouettes/)
    expect(FS_FINAL_CERNE).toMatch(/c=cerne\(c,zl\)/)
    expect(moteur).toContain('gl.uniform1f(p.u.uGrain, petite ? 0 : 1)')
    expect(FS_AGRANDIR.match(/gl_FragCoord/g)).toHaveLength(1)
  })
})
