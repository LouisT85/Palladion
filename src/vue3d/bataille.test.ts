import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAMPION_PAR_ID } from '../game/champions'
import { creerBataille, GEO_EXPEDITION, GEO_VILLAGE, tickBataille } from '../game/combat'
import { BUILDING_IDS } from '../game/data'
import type { BattleState } from '../game/types'
import { PAR_RADIAN } from './animation'
import { Bataille, PALLADION, type Lieu } from './bataille'
import { batir, RONDE } from './cite'
import { tracer } from './cite/murs'
import { hauteur as hauteurSite, versMonde as versSite } from './expedition/site'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import { Obstacles } from './obstacles'
import { R_MUR } from './terrain'

/*
 * LA MÊLÉE MESURÉE. On fait tourner le vrai moteur à quatre temps par seconde et
 * l'on regarde ce que l'œil verrait : nul ne saute, nul ne patine, nul ne frappe
 * dans le vide, deux hommes ne tiennent pas dans le même corps.
 */
interface Vu {
  f: { id: string; camp: string; type: string; etat: string; hp: number; x: number; y: number; heros?: string }
  x: number
  y: number
  z: number
  lacet: number
  mort: number
  coup: number
  foulee: number
  marche: number
  taille: number
  haut: number
  rayon: number
  perche: boolean
  descente: unknown
  culbute: number
  echelle: number | null
}
interface Bilan {
  /** la plus grande vitesse vue, en unités par seconde, et le plus grand virage, en radians par seconde */
  vite: number
  virage: number
  /** écart entre l'homme et sa place dans le moteur, tireurs des murs à part */
  ecart: number
  ecartMax: number
  ecartTireur: number
  /** paires trop serrées, en moyenne par image */
  serres: number
  coups: number
  vide: number
  duel: number
  /** part du chemin que les pieds n'expliquent pas */
  glisse: number
  /** millisecondes : moyenne, 99e centile, pire */
  ms: number
  ms99: number
  pire: number
  hommes: number
  duree: number
  /** part des vivants debout sur un corps */
  corps: number
  /** duels de chefs : combien, et leur durée */
  chefs: number
}

const SITE: Lieu = { cx: 0, cz: 0, rayon: R_MUR, versMonde: versSite, hauteur: (x, z, n) => hauteurSite('plaine', x, z, n >= 3), gue: -0.85, plan: (n, t) => tracer(n, t, []), ronde: (n) => RONDE[n], porte: 0 }
let ville: Obstacles

function jouer(b: BattleState, n: number, L: Lieu, ips: number, o: Obstacles | null, secondes = 75): Bilan {
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  let t = 0
  const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, obstacles: () => o }, L)
  for (let i = 0; i < 400; i++) bat.reconnaitre(n, n)
  const interne = bat as unknown as { suivis: Map<string, Vu>; corps: number[][]; ecartDuCorps: (g: number[], x: number, z: number) => number[]; duels: { champions: unknown } }
  const { suivis } = interne
  let pas = 0
  const avant = new Map<string, { x: number; y: number; z: number; lacet: number; coup: number; foulee: number; mort: number }>()
  const B: Bilan = { vite: 0, virage: 0, ecart: 0, ecartMax: 0, ecartTireur: 0, serres: 0, coups: 0, vide: 0, duel: 0, glisse: 0, ms: 0, ms99: 0, pire: 0, hommes: 0, duree: 0, corps: 0, chefs: 0 }
  const temps: number[] = []
  let images = 0
  let ne = 0
  let chemin = 0
  let faux = 0
  let tic = 0
  const vrai = 1 / ips
  for (let now = 0; now < secondes * 1000; now += vrai * 1000) {
    if (now >= tic + 250) {
      tic = Math.floor(now / 250) * 250
      const r = tickBataille(b, { now: tic, dt: 0.25, wallHp: 0, wallLevel: n })
      if (r.finie) break
    }
    // la scène plafonne son pas de temps ; l'horloge du moteur, elle, court toujours
    const dt = Math.min(0.06, vrai)
    t += dt
    for (const f of Object.values(files)) f.vider()
    const t0 = performance.now()
    bat.image({ lastSeen: tic, battle: null, stats: {} } as never, dt, now, { b, n, tours: n })
    temps.push(performance.now() - t0)
    images++
    const vifs: Vu[] = []
    if (interne.duels.champions) B.chefs += vrai
    for (const l of suivis.values()) {
      const p = avant.get(l.f.id)
      const debout = l.mort < 0
      if (debout) vifs.push(l)
      if (p && debout && p.mort < 0 && now > 500) {
        const d = Math.hypot(l.x - p.x, l.z - p.z)
        const v = d / vrai
        if (v > B.vite) B.vite = v
        const w = Math.abs(Math.atan2(Math.sin(l.lacet - p.lacet), Math.cos(l.lacet - p.lacet))) / vrai
        if (w > B.virage) B.virage = w
        if (l.f.type !== 'belier' && l.f.type !== 'char' && l.haut < 0.05 && !l.perche && v > 0.35) {
          chemin += d
          faux += Math.abs(d - Math.abs(l.foulee - p.foulee) * PAR_RADIAN * l.marche * l.taille)
        }
        const tireur = l.f.type === 'archer' || l.f.type === 'frondeur'
        if (p.coup >= 0 && p.coup < 0.52 && l.coup >= 0.52 && l.coup < 0.9 && !tireur && l.f.type !== 'belier' && l.f.etat === 'melee') {
          let mieux = 9
          for (const q of suivis.values()) {
            if (q.f.camp === l.f.camp || (q.mort > 0.6)) continue
            const e = Math.hypot(q.x - l.x, q.z - l.z)
            const a = Math.atan2(q.x - l.x, q.z - l.z) - l.lacet
            if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6 && e < mieux) mieux = e
          }
          B.coups++
          if (mieux > 2.4) B.vide++
          else B.duel += mieux
        }
      }
      avant.set(l.f.id, { x: l.x, y: l.y, z: l.z, lacet: l.lacet, coup: l.coup, foulee: l.foulee, mort: l.mort })
      if (debout && now > 500) {
        const [mx, mz] = L.versMonde(l.f.x, l.f.y)
        const e = Math.hypot(l.x - mx, l.z - mz)
        const tireur = l.f.camp === 'defense' && (l.f.type === 'archer' || l.f.type === 'frondeur')
        if (tireur) B.ecartTireur = Math.max(B.ecartTireur, l.perche ? 0 : e)
        else if (l.f.type !== 'belier') {
          B.ecart += e
          ne++
          B.ecartMax = Math.max(B.ecartMax, e)
        }
      }
    }
    B.hommes = Math.max(B.hommes, vifs.length)
    for (let i = 0; i < vifs.length; i++)
      for (let j = i + 1; j < vifs.length; j++) {
        const [p, q] = [vifs[i], vifs[j]]
        if (!p.rayon || !q.rayon || p.perche || q.perche || Math.abs(p.y - q.y) > 0.8) continue
        if (Math.hypot(p.x - q.x, p.z - q.z) < 0.45) B.serres++
      }
    for (const l of vifs) {
      if (l.perche || !l.rayon) continue
      pas++
      if (interne.corps.some((g) => Math.abs(g[4] - l.y) < 0.6 && interne.ecartDuCorps(g, l.x, l.z)[0] < 0.25)) B.corps++
    }
    B.duree = now / 1000
  }
  temps.sort((a, c) => a - c)
  B.ms = temps.reduce((a, c) => a + c, 0) / temps.length
  B.ms99 = temps[Math.floor(temps.length * 0.99)]
  B.pire = temps[temps.length - 1]
  B.ecart /= Math.max(1, ne)
  B.serres /= images
  B.corps /= Math.max(1, pas)
  B.duel /= Math.max(1, B.coups - B.vide)
  B.glisse = faux / Math.max(1, chemin)
  return B
}
const dire = (nom: string, B: Bilan) => (globalThis as { process?: { env: Record<string, string> } }).process?.env.MESURE && console.log(nom, JSON.stringify(Object.fromEntries(Object.entries(B).map(([k, v]) => [k, +v.toFixed(2)]))))

const cite = (n: number, hp: number, fronts = 1) =>
  creerBataille({
    attaquants: [{ enemy: 'pillard', count: 20 }, { enemy: 'guerrier', count: 26 }, { enemy: 'mercenaire', count: 10 }, { enemy: 'belier', count: 2 }],
    defenseurs: { lancier: 16, hoplite: 16, peltaste: 12, char: 2, archer: 8, frondeur: 6 } as never,
    wallLevel: n, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: hp, tours: n, champion: CHAMPION_PAR_ID.agamemnon, herosPresents: [{ id: 'enee', niveau: 4 }],
    fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }, { nom: 'sud', angle: 1.15, spawn: { x: 640, y: 560 } }].slice(0, fronts),
  })
const raid = (mur: number) =>
  creerBataille({ attaquants: [{ enemy: 'hoplite', count: 14 }, { enemy: 'lancier', count: 12 }, { enemy: 'archer', count: 6 }, { enemy: 'char', count: 2 }], defenseurs: { lancier: 14, hoplite: 10, archer: 6 } as never, wallLevel: mur, wallHpTotal: mur ? 150 : 0, now: 0, geo: GEO_EXPEDITION, campJoueur: 'attaque' })

describe('la mêlée, image par image', () => {
  beforeAll(() => {
    ville = new Obstacles(BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b as never, 4).m))
  }, 60_000)
  // le moteur tire au sort : on lui donne toujours les mêmes dés
  beforeEach(() => {
    semer(Number((globalThis as { process?: { env: Record<string, string> } }).process?.env.GRAINE ?? 7))
  })
  const semer = (g: number) => void vi.spyOn(Math, 'random').mockImplementation(() => (g = (g * 16807) % 2147483647) / 2147483647)
  afterEach(() => void vi.restoreAllMocks())
  const cas: [string, () => BattleState, number, Lieu, number, boolean][] = [
    ['cité 60 i/s', () => cite(4, 300), 4, PALLADION, 60, true],
    ['cité 2 fronts 30 i/s', () => cite(3, 400, 2), 3, PALLADION, 30, true],
    ['cité 9 i/s', () => cite(4, 300), 4, PALLADION, 9, true],
    ['bourg ouvert 60 i/s', () => raid(0), 0, SITE, 60, false],
    ['bourg muré 60 i/s', () => raid(2), 2, SITE, 60, false],
  ]
  it.each(cas)('%s', (nom, f, n, L, ips, bati) => {
    const B = jouer(f(), n, L, ips, bati ? ville : null)
    dire(nom, B)
    expect(B.duree).toBeGreaterThan(10)
    // un char au galop fait douze unités par seconde ; avant refonte, on tournait à 23 rad/s et les pieds patinaient d'un quart
    expect(B.vite).toBeLessThan(13.5)
    expect(B.virage).toBeLessThan(7.5)
    expect(B.glisse).toBeLessThan(0.03)
    expect(B.serres).toBeLessThan(2)
    expect(B.coups).toBeGreaterThan(20)
    expect(B.vide / B.coups).toBeLessThan(0.2)
    expect(B.duel).toBeLessThan(1.8)
    // ce que l'on montre ne s'éloigne pas de ce que le moteur calcule
    expect(B.ecart).toBeLessThan(9)
    expect(B.ecartMax).toBeLessThan(40)
    expect(B.ecartTireur).toBeLessThan(40)
    // on contourne les morts : sans cela, un vivant sur douze leur marchait dessus en rase campagne
    expect(B.corps).toBeLessThan(0.05)
  }, 120_000)
  // la réserve courait tout entière au même point : quarante hommes dans une ruelle
  it.each([5, 11, 21])('deux fronts, graine %i : on ne s’entasse pas', (g) => {
    semer(g)
    expect(jouer(cite(3, 400, 2), 3, PALLADION, 30, ville).serres).toBeLessThan(2)
  }, 60_000)
})
