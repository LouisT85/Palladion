import type { Feu } from './moteur'

/*
 * ═══════════════════════════ QUI ÉCLAIRE QUOI ═══════════════════════════
 *
 * Le village compte jusqu'à vingt-quatre feux, mais un point n'en voit jamais que deux
 * ou trois. Chaque pixel les interrogeait pourtant tous : à midi, vue du ciel, c'était
 * un septième du travail d'un téléphone, pour rien.
 *
 * Cette petite carte, vue d'aplomb, dit pour chaque case quels feux l'atteignent. Le
 * pinceau n'interroge plus que ceux-là (voir FEUX dans shaders.ts) ; l'image est la même.
 */

/** cases par côté */
export const CASES = 96
/** la nuit, un feu de force `r` éteint sa dernière lueur à r × √90 : c'est la coupure du shader */
export const PORTEE_FEU = Math.sqrt(90)
/**
 * Au grand jour, le soleil couvre ce qu'un feu ajoute à trois pas : le chercher là coûtait un sixième
 * de chaque mur, pour rien. `nuit` : 0 en plein jour, 1 la nuit ; la portée grandit avec le crépuscule.
 */
export const porteeFeu = (nuit: number): number => PORTEE_FEU * (0.45 + 0.55 * Math.min(1, Math.max(0, nuit) * 2.5))
/** six numéros de cinq bits tiennent dans un mot ; au-delà, les plus faibles se perdent parmi les autres */
const PAR_CASE = 6

export interface CarteFeux {
  /** x et z du coin, puis cases par mètre */
  aire: [number, number, number, number]
  /** par case, les numéros (à partir de 1) des feux qui l'atteignent, du plus vif au plus faible, cinq bits chacun */
  cases: Uint32Array
}

export function reperer(feux: readonly Feu[], nb: number, portee = PORTEE_FEU): CarteFeux {
  const cases = new Uint32Array(CASES * CASES)
  let [x0, z0, x1, z1] = [1e9, 1e9, -1e9, -1e9]
  for (let i = 0; i < nb; i++) {
    const { x, z, r } = feux[i]
    const p = Math.max(r, 0) * portee
    x0 = Math.min(x0, x - p)
    z0 = Math.min(z0, z - p)
    x1 = Math.max(x1, x + p)
    z1 = Math.max(z1, z + p)
  }
  // sans feu, une aire vide : aucun point n'y tombe
  if (!nb || x1 <= x0 || z1 <= z0) return { aire: [1e6, 1e6, 1, 1], cases }
  const [lx, lz] = [(x1 - x0) / CASES, (z1 - z0) / CASES]
  /** la force de chaque feu retenu, case par case */
  const forces = new Float32Array(CASES * CASES * PAR_CASE)
  const nums = new Uint8Array(CASES * CASES * PAR_CASE)
  const borner = (v: number) => Math.min(CASES - 1, Math.max(0, Math.floor(v)))
  for (let i = 0; i < nb; i++) {
    const { x, z, r } = feux[i]
    const p = Math.max(r, 0) * portee
    for (let c = borner((z - p - z0) / lz); c <= borner((z + p - z0) / lz); c++)
      for (let a = borner((x - p - x0) / lx); a <= borner((x + p - x0) / lx); a++) {
        // au point de la case le plus proche du feu : une case n'oublie jamais un feu qui l'effleure
        const dx = Math.max(x0 + a * lx - x, 0, x - x0 - (a + 1) * lx)
        const dz = Math.max(z0 + c * lz - z, 0, z - z0 - (c + 1) * lz)
        const q = dx * dx + dz * dz
        if (q >= p * p) continue
        let [f, n] = [((r * r) / (q + 0.6)) * (1 - q / (p * p)), i + 1]
        const de = (c * CASES + a) * PAR_CASE
        for (let k = de; k < de + PAR_CASE; k++) {
          if (forces[k] >= f) continue
          ;[forces[k], f] = [f, forces[k]]
          ;[nums[k], n] = [n, nums[k]]
        }
      }
  }
  for (let k = 0; k < cases.length; k++) {
    let mot = 0
    for (let j = PAR_CASE - 1; j >= 0; j--) mot = (mot << 5) | nums[k * PAR_CASE + j]
    cases[k] = mot
  }
  return { aire: [x0, z0, 1 / lx, 1 / lz], cases }
}
