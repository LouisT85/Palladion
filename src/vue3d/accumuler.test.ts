import { describe, expect, it } from 'vitest'
import { cycle, decaler, FS_ACCUMULER, FS_MONTRER, FS_SONDER, gigue, VIF } from './accumuler'
import { perspective, produit, projeter, regarder, type V3 } from './maths'
import moteur from './moteur.ts?raw'
import { enEntiers } from './precision'
import * as SHADERS from './shaders'

const W = 1092
const H = 504

describe('l’image qui s’accumule', () => {
  it('décale la grille d’une fraction de point, sans jamais pencher d’un côté', () => {
    for (const g of [1, 1.5, 2.14]) {
      const l = Array.from({ length: cycle(g) }, (_, i) => gigue(i, g))
      for (const [x, y] of l) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.5)
      for (const k of [0, 1]) expect(Math.abs(l.reduce((s, v) => s + v[k], 0) / l.length)).toBeLessThan(0.06)
      expect(new Set(l.map(String)).size).toBe(l.length)
    }
  })
  it('passe par chaque point de l’écran que recouvre un point calculé', () => {
    // au téléphone, un point calculé en couvre plus de quatre : chacun reçoit son échantillon dans le cycle
    const g = 2.14
    const vus = new Set(Array.from({ length: cycle(g) }, (_, i) => gigue(i, g).map((v) => Math.floor((v + 0.5) * Math.ceil(g))).join()))
    expect(vus.size).toBe(Math.ceil(g) ** 2)
  })
  it('un point du monde se déplace d’autant de points que la grille, à toute distance', () => {
    const [oeil, cible]: [V3, V3] = [[12, 9, 30], [0, 1, 0]]
    const proj = perspective(0.95, W / H, 0.1, 900)
    const vue = regarder(oeil, cible)
    for (const p of [[0, 1, 0], [8, 3, 22], [-60, 0, -200]] as V3[]) {
      const [a, b] = [projeter(produit(proj, vue), p), projeter(produit(decaler(proj, 0.3, -0.45, W, H), vue), p)]
      expect(((b[0] - a[0]) * W) / 2).toBeCloseTo(0.3, 2)
      expect(((b[1] - a[1]) * H) / 2).toBeCloseTo(-0.45, 2)
    }
  })
  it('ce que l’on écrit dans la transparence tient sur deux bits', () => {
    for (const v of Object.values(VIF)) expect(v * 3).toBeCloseTo(Math.round(v * 3), 6)
    // zéro serait un trou pour ceux que l'on repeint net (voir FS_GENS_NET) : le chef l'écrivait, et restait seul en dents de scie
    for (const v of Object.values(VIF)) expect(v).toBeGreaterThan(0.3)
    expect(new Set(Object.values(VIF)).size).toBe(3)
  })
  it('ne lit que par `texelFetch` et `textureLod` : une lecture implicite dans une branche rend n’importe quoi', () => {
    for (const f of [FS_ACCUMULER, FS_MONTRER, FS_SONDER]) {
      expect(f).not.toMatch(/\btexture\(|\bdFd[xy]\b|\bfwidth\b|\btextureGather\b/)
      expect(enEntiers(f)).not.toBe(f)
    }
  })
  it('à l’ordinateur rien ne change : sans cumul, ni trame ni rejet, et quatre échantillons', () => {
    // ce qui rejette un point selon la trame ne le fait que sous uFuse
    for (const f of [SHADERS.FS_SCENE, SHADERS.FS_GENS, SHADERS.FS_ARBRE]) expect(f).toMatch(/if\(uFuse\.x>0\.\)\{ if\(alpha<=trame\(\)\) discard; alpha=uFuse\.y; \}/)
    expect(moteur).toMatch(/if \(!cumule && \(passe === 'reste'/)
    expect(moteur).toMatch(/return this\.accumule && this\.agrandit/)
  })
  it('les gens peints à la finesse de l’écran se tirent comme le reste, et s’arrêtent où la petite image dit qu’on les cache', () => {
    const f = SHADERS.FS_GENS_NET
    expect(f).not.toContain('alpha=uFuse.y')
    expect(f).not.toMatch(/o=vec4\(serrer\(/)
    for (const [k, n] of [['pellicule(', 2], ['etalonner(', 2]] as const) expect(f.split(k).length - 1, k).toBeGreaterThan(n)
    for (const s of [SHADERS.FS_FINAL, f]) expect(s).toMatch(/vec3 etalonner\(vec3 c, vec2 q\)/)
    // un rejet solitaire priverait son voisin de quoi choisir la finesse d'une texture
    expect(f).toMatch(/cache>\.5&&abs\(dFdx\(cache\)\)\+abs\(dFdy\(cache\)\)<\.5\) discard/)
  })
  it('le peintre du bâti plein n’a toujours pas un seul rejet', () => {
    expect(SHADERS.FS_SOLIDE.replace(/#ifndef SOLIDE[\s\S]*?#endif/g, '')).not.toMatch(/uFuse\.x>0\.\)\{ if/)
  })
})
