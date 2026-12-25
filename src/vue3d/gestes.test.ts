import { describe, expect, it } from 'vitest'
import { DEPLACEMENT, enArmes } from './animation'
import { COMBAT } from './engins'
import { traduire } from './glsl'
import { OCTETS } from './octets'

/*
 * L'ANATOMIE DES COUPS, mesurée sur le vrai shader, traduit pour l'occasion : un coude ne se verrouille pas, un
 * bras ne monte pas derrière la tête, et le fer est au plus loin quand le coup porte.
 */
const P = traduire(DEPLACEMENT.replace(OCTETS, 'vec4 aNor, aCol, aMat;'))
const d = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
const l = (a: number[]) => Math.hypot(...a)
const angle = (a: number[], b: number[]) => (Math.acos(Math.max(-1, Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0) / l(a) / l(b)))) * 180) / Math.PI
interface Bras { s: number[]; e: number[]; m: number[]; r3: { c?: number[][] } }
/** les deux bras d'un homme à cet instant de son geste */
function poser(geste: number, chute: number, graine = 0.3, phase = 0, marche = 0): { D: Bras; G: Bras } {
  P.ecrire('uT', 3 + graine); P.ecrire('uMod', [1, 9e9, 0.3, 0]); P.ecrire('uTraine', [0, 0, 0, 0]); P.ecrire('uChef', [1e6, 1e6])
  P.ecrire('iPos', [0, 0, 0, 0]); P.ecrire('iCol', [0.2 + graine * 0.02, 0.32, 0.5, 1]); P.ecrire('iAnim', [phase, marche, geste, chute])
  P.appeler('animer', 0)
  return { D: (P.appeler('lesBras', 1) as unknown as [Bras])[0], G: (P.appeler('lesBras', -1) as unknown as [Bras])[0] }
}
const flexion = (b: Bras) => angle(d(b.e, b.s), d(b.m, b.e))
/** de combien le bras s'écarte de la verticale, pendant le long du corps à zéro */
const levee = (b: Bras) => angle(d(b.e, b.s), [0, -1, 0])
const COUPS: [string, number, boolean][] = [
  ['estoc', COMBAT.ESTOC, false], ['par-dessus', COMBAT.HAUT, false], ['bas', COMBAT.BAS, false], ['taille', COMBAT.TAILLE, true], ['revers', COMBAT.REVERS, true],
  ['hache', COMBAT.HACHE, true], ['jet', COMBAT.JET, false], ['torche', COMBAT.JET, true], ['arc', COMBAT.ARC, false], ['fronde', COMBAT.FRONDE, false],
  ['garde', COMBAT.GARDE, false], ['garde haute', COMBAT.GARDE, true], ['touché', COMBAT.TOUCHE, false], ['à genoux', COMBAT.GENOU, false], ['abri', COMBAT.ABRI, false], ['échelle', COMBAT.GRIMPER, false], ['cri', COMBAT.ACCLAMER, false], ['parade', COMBAT.PARADE, false], ['esquive', COMBAT.ESQUIVE, true],
]
describe('les gestes de guerre', () => {
  it.each(COUPS)('%s : ni coude verrouillé ni bras démis', (_, k, lame) => {
    for (const graine of [0.1, 0.5, 0.9, 1.7, 2.3])
      for (let u = 0.01; u < 1; u += 0.045) {
        const { D, G } = poser(k + u, enArmes(0, k === COMBAT.ARC ? 3 : 0, false, 0, lame), graine, u * 6)
        for (const b of [D, G]) {
          expect(flexion(b)).toBeGreaterThan(5)
          expect(flexion(b)).toBeLessThan(153)
          expect(levee(b)).toBeLessThan(112)
        }
      }
  })
  // de profil, on doit lire l'élan, le contact et le retour
  it.each(COUPS.slice(0, 5))('%s : la main part de loin, et n’est jamais plus loin devant qu’au contact', (_, k, lame) => {
    for (const graine of [0.1, 0.5, 0.9, 1.7]) {
      const z = (u: number) => poser(k + u, enArmes(0, 0, false, 0, lame), graine).D.m[2]
      const contact = z(0.525)
      const L = Array.from({ length: 48 }, (_, i) => z(0.01 + i * 0.0205))
      expect(contact).toBeGreaterThan(Math.max(...L) - 0.04)
      expect(contact - Math.min(...L)).toBeGreaterThan(k === COMBAT.REVERS ? 0.3 : 0.5)
    }
  })
  it('la corde se bande jusqu’à la mâchoire, l’arc au bout du bras', () => {
    const { D, G } = poser(COMBAT.ARC + 0.65, enArmes(0))
    expect(G.m[2] - D.m[2]).toBeGreaterThan(0.42)
    expect(D.m[1]).toBeGreaterThan(0.95)
    expect(D.m[1]).toBeLessThan(1.06)
    // le coude de la corde reste sous la flèche, tout près d'elle
    expect(D.e[1]).toBeLessThan(D.m[1] + 0.03)
  })
  it('à deux mains, la hache est tenue par les deux', () => {
    for (const u of [0.3, 0.45, 0.52, 0.65]) {
      const { D, G } = poser(COMBAT.HACHE + u, enArmes(0, 0, false, 0, true))
      expect(l(d(D.m, G.m))).toBeGreaterThan(0.08)
      expect(l(d(D.m, G.m))).toBeLessThan(0.2)
    }
  })
  it('la blessure voûte et baisse la garde sans changer le reste', () => {
    const tete = (mal: number) => { poser(COMBAT.GARDE + 0.99, enArmes(0, 0, false, mal)); return (P.lire('REINS') as unknown as number[])[1] + (P.lire('bp') as unknown as number[])[1] - (P.lire('cp') as unknown as number) }
    expect(tete(3)).toBeLessThan(tete(0) - 0.1)
  })
})
