import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * Un Galaxy S25 Ultra, tel que son journal du 25 décembre 2026 le montre : la puce tient en pointe, quarante images, à peu près
 * tout ; en régime, avec le jeu à côté, une image lui coûte le double, et la bataille s'y ajoute. Les nombres viennent de là.
 */
type D = typeof import('./dosage')
const TOUR = 1000 / 60
let L: D
beforeAll(async () => {
  vi.stubGlobal('devicePixelRatio', 3)
  vi.resetModules()
  L = await import('./dosage')
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => localStorage.clear())

/** `pointe` : ce que dure en pointe, en ms, une image au prix de un ; `depart` : l'échelon d'où partir, au lieu de celui que l'épreuve a trouvé */
function telephone(pointe: number, depart?: number) {
  const vues = ['expedition']
  const m = { qualite: 2, force: false, gpu: null as number | null, retour: null as number | null, sondable: true, hate: false, chronometree: false, regler: (q: number) => void (m.qualite = q), oublierMesures: () => void (m.retour = null) }
  const d = new L.Dosage(m)
  let t = 0
  const horloge = vi.spyOn(performance, 'now').mockImplementation(() => t)
  const nom = () => L.ECHELONS.findIndex(([q, e]) => q === m.qualite && e === d.echelle)
  if (d.ignore('adreno', 2.13e6, vues))
    for (const _ of d.etalonner(vues.map((vue) => ({ vue, dessiner: () => void (t += pointe * L.prix(nom())) })), () => {}, () => {})) t = Math.max(1, Math.ceil(t / TOUR - 1e-6)) * TOUR + 1e-3
  horloge.mockRestore()
  if (depart !== undefined) d.etalon.expedition.echelon = depart
  d.regarder(vues[0])
  d.doser(16.7)
  return { d, m }
}
/** joue `s` secondes ; une image dure `cout(t, prix)` à la carte, et s'affiche au tour d'écran qui suit. Rend les images par seconde, cinq secondes par cinq secondes */
function jouer({ d, m }: ReturnType<typeof telephone>, s: number, cout: (t: number, prix: number) => number): number[] {
  const ips: number[] = []
  let [prete, vue, n, depuis, i] = [0, 0, 0, 0, 0]
  while (vue < s * 1000) {
    const ms = cout(vue / 1000, L.prix(d.echelon))
    // deux images d'avance au plus : la carte les enchaîne, l'écran les prend à son rythme
    prete = Math.max(prete, vue - TOUR) + ms
    const la = Math.max(vue + TOUR, Math.ceil(prete / TOUR - 1e-6) * TOUR)
    if (++i % 45 === 0) m.retour = ms < 14 ? ms + 12 : ms < TOUR ? 32 : 60
    d.doser(la - vue)
    vue = la
    n++
    if (vue - depuis >= 5000) {
      ips.push((n * 1000) / (vue - depuis))
      ;[n, depuis] = [0, vue]
    }
  }
  return ips
}
const nom = (i: number) => L.ECHELONS[i].join(' x')

describe('au téléphone, la puce tient en pointe ce qu’elle ne tient pas en régime', () => {
  it('elle part avec de la réserve, et non au plus beau que tiennent quarante images', () => {
    const t = telephone(15)
    expect(t.d.etalon.expedition.pointe).toBe('3 x1')
    expect(nom(t.d.echelon)).toBe('2 x0.7')
  })
  it('l’expédition du journal ne rame plus : ni au départ, ni quand la bataille s’alourdit', () => {
    const t = telephone(12)
    // vingt-cinq millisecondes au prix de un en arrivant, trente-deux au cœur de la mêlée
    const ips = jouer(t, 60, (s, p) => p * (25 + Math.min(7, s / 4)))
    expect(Math.min(...ips.slice(1))).toBeGreaterThan(50)
    expect(ips.reduce((a, b) => a + b) / ips.length).toBeGreaterThan(56)
  })
  it('même partie du plus beau, elle est à soixante images par seconde en dix secondes, et n’y remonte pas', () => {
    const t = telephone(12, 0)
    t.d.charge = true
    expect(t.d.echelon).toBe(0)
    const ips = jouer(t, 60, (s, p) => p * (25 + Math.min(7, s / 4)))
    expect(Math.min(...ips.slice(2))).toBeGreaterThan(50)
    // et la prochaine expédition partira d'où celle-ci s'est tenue
    expect(t.d.etalon.expedition.echelon).toBe(t.d.echelon)
    expect(t.d.etalon.expedition.butoir).toBe(t.d.echelon - 1)
  })
  it('la bataille s’alourdit plus vite qu’on n’allège : on ne conclut pas que l’image n’y est pour rien', () => {
    const t = telephone(12, 0)
    t.d.charge = true
    let remonte = 0
    let avant = 0
    jouer(t, 90, (s, p) => {
      if (t.d.echelon < avant) remonte++
      avant = t.d.echelon
      return p * (20 + Math.min(16, s))
    })
    expect(remonte).toBe(0)
    expect(t.d.echelon).toBeGreaterThan(3)
  })
  it('un écran bridé à trente images par seconde : on descend pour voir, on remonte, et l’on n’y revient guère', () => {
    const t = telephone(12)
    const la = t.d.echelon
    let bas = 0
    for (let i = 0; i < 30 * 300; i++) {
      if (i % 45 === 0) t.m.retour = 45
      t.d.doser(33.3)
      if (t.d.echelon > la) bas++
    }
    expect(bas / 9000).toBeLessThan(0.15)
    expect(t.d.echelon).toBe(la)
  })
  it('une image sur six en retard, la carte à bout : cela grince, et l’on s’allège', () => {
    const t = telephone(12)
    const la = t.d.echelon
    let i = 0
    for (let s = 0; s < 40; ) {
      if (++i % 45 === 0) t.m.retour = t.d.echelon > la ? 20 : 60
      const ms = t.d.echelon === la && i % 6 === 0 ? 33.3 : 16.7
      t.d.doser(ms)
      s += ms / 1000
      if (s < 7) expect(t.d.echelon).toBe(la)
    }
    expect(t.d.etalon.expedition.echelon).toBeGreaterThan(la)
  })
  it('une bataille restée calme promet un cran de plus à la suivante ; un cran qui a manqué se fait attendre', () => {
    const t = telephone(12)
    const la = t.d.echelon
    const bataille = (cout: number) => {
      const u = telephone(12)
      const de = u.d.echelon
      u.d.charge = true
      jouer(u, 40, (_, p) => p * cout)
      u.d.conclure()
      return de
    }
    expect(bataille(15)).toBe(la)
    // il tient à un cran de plus, à deux ; puis non
    expect(bataille(15)).toBe(la - 1)
    const haut = bataille(30)
    expect(haut).toBe(la - 2)
    const suite = [bataille(15), bataille(15), bataille(15), bataille(15), bataille(15)]
    expect(suite[0]).toBeGreaterThan(haut)
    expect(suite[1]).toBeLessThanOrEqual(suite[0])
    expect(Math.min(...suite.slice(0, 3))).toBeGreaterThan(haut)
  })
  it('les toiles du dessus et du dessous sont prêtes avant qu’on en ait besoin', () => {
    const t = telephone(12)
    const vues: number[] = []
    const la = t.d.echelon
    t.d.devancer(() => {}, () => void vues.push(t.d.echelon), () => {})
    expect(vues).toEqual([la + 1, la - 1, la])
  })
})
