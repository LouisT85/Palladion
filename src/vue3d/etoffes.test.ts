import { describe, expect, it } from 'vitest'
import { ALLURE_DEFAUT } from '../game/allure'
import { MODELES } from './engins'
import { MAT, OS, PAS, type Maillage } from './maillage'
import { avecFinesse, habiller, lisser, personnage, TRAME } from './personnages'
import { FS_GENS } from './shaders'

const troupe = (k: string): Maillage => MODELES.find(([n]) => n === k)![1]()
interface Point { x: number; y: number; z: number; r: number; v: number; mat: number; os: number; code: number }
const points = (m: Maillage): Point[] => {
  const o = m.tampon()
  const f = new Float32Array(o.buffer)
  return Array.from({ length: m.n }, (_, i) => ({ x: f[i * 8], y: f[i * 8 + 1], z: f[i * 8 + 2], r: o[i * PAS + 16], v: o[i * PAS + 17], mat: o[i * PAS + 28], os: o[i * PAS + 29], code: o[i * PAS + 19] }))
}
const rayon = (p: Point) => Math.hypot(p.x, p.z)

describe('les étoffes', () => {
  it('à la finesse de la mêlée, la jupe garde ses plis, et leurs creux sont dans l’ombre', () => {
    // un rang au-dessus de l'ourlet, à la teinte de l'instance
    const jupe = points(avecFinesse(1, () => personnage('civil2'))).filter((p) => p.mat === MAT.TEINTE && p.os === OS.ETOFFE && p.code === TRAME.BORDE && p.y > 0.43 && p.y < 0.47)
    expect(jupe.length).toBeGreaterThan(40)
    // le corps est ovale : un pli se mesure à ses voisins
    const tour = jupe.map((p) => ({ ...p, a: Math.atan2(p.x, p.z) })).sort((a, b) => a.a - b.a)
    const n = tour.length
    const relief = tour.map((p, i) => rayon(p) - [-3, -2, -1, 0, 1, 2, 3].reduce((s, d) => s + rayon(tour[(i + d + n) % n]), 0) / 7)
    expect(Math.max(...relief) - Math.min(...relief)).toBeGreaterThan(0.014)
    const moyenne = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
    const crete = moyenne(tour.filter((_, i) => relief[i] > 0.003).map((p) => p.r))
    const creux = moyenne(tour.filter((_, i) => relief[i] < -0.003).map((p) => p.r))
    expect(crete / creux).toBeGreaterThan(1.3)
  })

  it('le modèle de loin ne noircit pas la jupe, et n’étire pas sa frise', () => {
    for (const [k, bas] of [['civil2', 0.4], ['femme2', 0.045]] as const) {
      const jupe = points(avecFinesse(1, () => personnage(k))).filter((p) => p.mat === MAT.TEINTE && p.os === OS.ETOFFE && p.code === TRAME.BORDE && p.y < bas + 0.42)
      expect(jupe.length, k).toBeGreaterThan(100)
      // la distance à l'ourlet croît sans plafonner jusqu'à la taille : un seul triangle suffit alors à la dire
      for (const p of jupe) expect(Math.abs((p.v / 255) * 0.5 - (p.y - bas)), `${k} à ${p.y.toFixed(3)}`).toBeLessThan(0.02)
      // et le rang rentré sous l'ourlet, le plus bas en tête de liste, a la clarté du reste : c'est le shader qui l'assombrit
      const clarte = (l: Point[]) => l.reduce((a, p) => a + p.r, 0) / l.length
      const tour = jupe.findIndex((p, i) => i > 0 && Math.abs(p.x - jupe[0].x) + Math.abs(p.z - jupe[0].z) < 1e-6) + 1
      expect(tour, k).toBeGreaterThan(20)
      expect(clarte(jupe.slice(0, tour)), k).toBeGreaterThan(clarte(jupe.slice(tour, tour * 3)) * 0.9)
    }
  })

  it('les frises tiennent dans les bits d’un entier, et le shader les lit case par case', () => {
    const motifs = /int motif=sien\|\|h>\.55\?(\d+):h>\.3\?(\d+):0;/.exec(FS_GENS)!.slice(1).map(Number)
    expect(new Set(motifs).size).toBe(2)
    for (const n of motifs) {
      expect(n).toBeLessThan(2 ** 30)
      const cases = Array.from({ length: 30 }, (_, i) => Math.floor(n / 2 ** i) % 2).reduce((x, y) => x + y, 0)
      // autant de fil clair que de fond, à peu près : de loin, la bande unie qui remplace le motif en a la valeur
      expect(cases / 30).toBeGreaterThan(0.4)
      expect(cases / 30).toBeLessThan(0.6)
    }
  })

  it('la cuirasse ne perce pas la cape', () => {
    const modeles: [string, Maillage][] = [['heros', troupe('heros')], ['mercenaire', troupe('mercenaire')], ['chef', avecFinesse(2, () => habiller({ ...ALLURE_DEFAUT, silhouette: 'armure', carrure: 'forte' }))]]
    for (const [k, m] of modeles) {
      const l = points(m)
      const cape = l.filter((p) => p.os === OS.CAPE && p.z < 0)
      const dos = l.filter((p) => p.os === OS.TRONC && p.mat === MAT.BRONZE && p.z < -0.05 && Math.abs(p.x) < 0.09 && p.y > 0.76 && p.y < 0.95)
      expect(dos.length, k).toBeGreaterThan(5)
      for (const p of dos) {
        const pres = cape.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a))
        expect(pres.z, `${k} en ${p.x.toFixed(3)}, ${p.y.toFixed(3)}`).toBeLessThan(p.z)
      }
    }
  })

  it('le cuir et le lin encollé ont leur code, que le shader sait lire', () => {
    const codes = (k: string) => new Set(points(troupe(k)).filter((p) => p.mat === MAT.TEINTE).map((p) => p.code))
    expect(codes('soldat')).toContain(TRAME.LIN)
    for (const k of ['veteran', 'acheen', 'heros', 'archer']) expect(codes(k), k).toContain(TRAME.CUIR)
    // de part et d'autre : le vase d'argile, et le poil des bêtes
    expect(FS_GENS).toContain('else if(code<219.5)')
    expect([TRAME.FRUSTE < 215, TRAME.CUIR < 217.5, TRAME.LIN > 217.5, TRAME.LIN < 219.5, TRAME.POIL > 219.5]).not.toContain(false)
  })

  it('sous la lumière des dieux, le cuir redevient une matière unie', () => {
    const m = avecFinesse(2, () => habiller({ ...ALLURE_DEFAUT, silhouette: 'armure' }))
    lisser(m)
    expect(points(m).filter((p) => p.mat === MAT.TEINTE && p.code > 0)).toHaveLength(0)
    expect(points(m).filter((p) => p.mat === MAT.UNI && p.os === OS.ETOFFE).length).toBeGreaterThan(100)
  })
})
