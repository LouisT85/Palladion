import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { creerBataille, GEO_EXPEDITION, GEO_VILLAGE, tickBataille, type CibleBatiment } from '../game/combat'
import type { BattleState, Coup, Fighter } from '../game/types'
import { Bataille, PALLADION, type Lieu, type Outillage } from './bataille'
import { RONDE } from './cite'
import { tracer } from './cite/murs'
import { Carnet, planter, salve, souffrance } from './coups'
import { hauteur as hauteurSite, versMonde as versSite } from './expedition/site'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import { R_MUR } from './terrain'

/*
 * LE FER ET LA JAUGE. Le vrai moteur tourne à quatre temps par seconde ; ses coups sont nommés, et l'on vérifie ce
 * que l'œil voit : chacun montré une fois par le bon homme, la vie vue qui n'attend que le contact, nul bras trop court.
 */
interface Vu { f: Fighter; x: number; z: number; mort: number; coup: number; sorte: number; modele: string; ordres: { n: number }[]; ordre: { n: number } | null }
interface Montre { n: number; de: string | null; sur: string; d: number; t: number }

/** tant que le moteur ne nomme pas ses coups, on les déduit de ce qu'il a changé pendant un battement */
function battre(b: BattleState, now: number, n: number, cibles?: CibleBatiment[]): void {
  const deja = b.nCoups ?? 0
  const avant = new Map(b.fighters.map((f) => [f.id, { hp: f.hp, nh: f.nextHit, etat: f.etat }]))
  const traits = new Map(b.projectiles.map((p) => [p.id, p]))
  const pans = b.secteurs.map((q) => q.hp)
  const murs = cibles?.map((c) => c.hp)
  tickBataille(b, { now, dt: 0.25, wallHp: 0, wallLevel: n, cibles })
  if ((b.nCoups ?? 0) > deja) return
  let k = deja
  const l: Coup[] = []
  const dire = (de: string, sur: string, dmg: number, sorte: Coup['sorte'], tue: boolean) => l.push({ n: k++, at: now, de, sur, dmg, sorte, tue })
  const partis = [...traits.values()].filter((p) => !b.projectiles.includes(p))
  for (const v of b.fighters) {
    const a = avant.get(v.id)
    if (!a || v.hp >= a.hp) continue
    const mains = b.fighters.filter((f) => f.cibleId === v.id && f.camp !== v.camp && avant.get(f.id)?.nh !== f.nextHit && f.type !== 'belier')
    const fleches = partis.filter((p) => p.targetId === v.id)
    const nb = mains.length + fleches.length
    mains.forEach((f, i) => dire(f.id, v.id, (a.hp - v.hp) / nb, f.type === 'archer' || f.type === 'frondeur' ? 'trait' : 'pointe', v.etat === 'mort' && i === nb - 1))
    fleches.forEach((_, i) => dire('tour:0', v.id, (a.hp - v.hp) / nb, 'trait', v.etat === 'mort' && mains.length + i === nb - 1))
  }
  const cogneurs = b.fighters.filter((f) => f.camp === 'attaque' && f.hp > 0 && avant.get(f.id)?.nh !== f.nextHit && !(f.cibleId && f.etat === 'melee'))
  b.secteurs.forEach((q, i) => {
    const m = cogneurs.filter((f) => avant.get(f.id)?.etat === 'siege' && (f.secteur ?? 0) === i)
    if (q.hp < pans[i]) for (const f of m) dire(f.id, `pan:${i}`, (pans[i] - q.hp) / m.length, f.type === 'belier' ? 'belier' : 'lame', false)
  })
  cibles?.forEach((c, i) => {
    const m = cogneurs.filter((f) => f.etat === 'melee' && f.tx === c.x && f.ty === c.y)
    if (c.hp < murs![i]) m.forEach((f, j) => dire(f.id, `bat:${c.id}`, (murs![i] - c.hp) / m.length, j % 3 ? 'lame' : 'torche', false))
  })
  b.coups = l
  b.nCoups = k
}

const mesure = !!(globalThis as { process?: { env: Record<string, string> } }).process?.env.MESURE
const SITE: Lieu = { cx: 0, cz: 0, rayon: R_MUR, versMonde: versSite, hauteur: (x, z, n) => hauteurSite('plaine', x, z, n >= 3), gue: -0.85, plan: (n, t) => tracer(n, t, []), ronde: (n) => RONDE[n], porte: 0 }

function jouer(b: BattleState, n: number, L: Lieu, secondes = 60, cibles?: CibleBatiment[]) {
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  const impacts: { sur: string; x: number; z: number; t: number; pres: number }[] = []
  let t = 0
  const o: Outillage = { files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, oeil: () => [0, 30, 0], impact: (sur, x, _, z) => void impacts.push({ sur, x, z, t, pres: Math.min(...[...bat.vivants()].filter((v) => v.camp === 'attaque' && !v.mort).map((v) => Math.hypot(v.x - x, v.z - z))) }) }
  const bat = new Bataille(o, L)
  const interne = bat as unknown as { suivis: Map<string, Vu>; duels: { blesser: (a: Vu, b: Vu, o: { n: number } | null) => number }; atteindre: (l: Vu, o: { n: number }, ...q: unknown[]) => void }
  const montres: Montre[] = []
  const dits = new Map<number, Coup>()
  // quand chacun est tombé à l'écran : on ne frappe pas un mort, ses autres coups sont soldés
  const tombes = new Map<string, number>()
  const touche = interne.duels.blesser
  interne.duels.blesser = (a, v, q) => {
    if (q) montres.push({ n: q.n, de: a.f.id, sur: v.f.id, d: Math.hypot(a.x - v.x, a.z - v.z), t })
    return touche(a, v, q)
  }
  const atteindre = interne.atteindre.bind(bat)
  interne.atteindre = (l, q, ...r) => {
    if (l.mort < 0) montres.push({ n: q.n, de: null, sur: l.f.id, d: 0, t })
    atteindre(l, q, ...r)
  }
  let pire = 0
  let dettes = 0
  let images = 0
  let contacts = montres.length
  let glisse = 0
  let perdu = 0
  const vue = new Map<string, number>()
  const du = new Map<string, number>()
  const ms: number[] = []
  let tic = 0
  let fini = 0
  for (let now = 0; now < secondes * 1000 && fini < 2; now += 1000 / 60) {
    if (now >= tic + 250) {
      tic = Math.floor(now / 250) * 250
      battre(b, tic, n, cibles)
      for (const c of b.coups ?? []) dits.set(c.n, c)
      if (!b.fighters.some((f) => f.camp === 'attaque' && f.etat !== 'mort') || (!cibles?.some((c) => c.hp > 0) && !b.fighters.some((f) => f.camp === 'defense' && f.etat !== 'mort'))) fini += 0.25
    }
    t += 1 / 60
    for (const f of Object.values(files)) f.vider()
    const t0 = performance.now()
    bat.image({ lastSeen: tic, battle: null, stats: {} } as never, 1 / 60, now, { b, n, tours: n })
    ms.push(performance.now() - t0)
    images++
    // la vie vue ne descend que si un coup vient de porter sur cet homme, ou si la patience est à bout
    const recus = new Set(montres.slice(contacts).map((m) => m.sur))
    contacts = montres.length
    for (const v of bat.vivants()) {
      const w = bat.vies.vue(v.id)
      const p = vue.get(v.id) ?? w
      perdu += Math.max(0, p - w)
      if (v.mort && !tombes.has(v.id)) tombes.set(v.id, now)
      if (w < p - 1e-6 && !recus.has(v.id) && !v.mort) {
        glisse += p - w
        if ((du.get(v.id) ?? 0) < 2.1) pire = Math.max(pire, p - w)
      }
      vue.set(v.id, w)
      du.set(v.id, bat.vies.doit(v.id) > 1e-4 ? (du.get(v.id) ?? 0) + 1 / 60 : 0)
      dettes += bat.vies.doit(v.id) > 0.02 ? 1 : 0
    }
  }
  let soldes = 0
  const vus = new Set(montres.map((m) => m.n))
  for (const c of dits.values()) if (!vus.has(c.n) && (tombes.get(c.sur) ?? 1e9) - c.at < 3900) soldes++
  ms.sort((a, c) => a - c)
  return { montres, dits, pire, soldes, glisse: glisse / perdu, dettes: dettes / images, impacts, files, bat, ms: ms.reduce((a, c) => a + c, 0) / ms.length, ms99: ms[Math.floor(ms.length * 0.99)] }
}
const raid = (mur = 0) => creerBataille({ attaquants: [{ enemy: 'hoplite', count: 14 }, { enemy: 'lancier', count: 12 }, { enemy: 'archer', count: 6 }, { enemy: 'peltaste', count: 4 }], defenseurs: { lancier: 16, hoplite: 10, archer: 6 } as never, wallLevel: mur, wallHpTotal: mur ? 150 : 0, now: 0, geo: GEO_EXPEDITION, campJoueur: 'attaque' })
const cite = () => creerBataille({ attaquants: [{ enemy: 'pillard', count: 14 }, { enemy: 'guerrier', count: 18 }, { enemy: 'mercenaire', count: 6 }], defenseurs: { lancier: 14, hoplite: 12, archer: 8 } as never, wallLevel: 2, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 160, tours: 2, fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }] })

describe('les coups du moteur, à l’écran', () => {
  const semer = (g: number) => void vi.spyOn(Math, 'random').mockImplementation(() => (g = (g * 16807) % 2147483647) / 2147483647)
  beforeEach(() => semer(7))
  afterEach(() => void vi.restoreAllMocks())
  it.each([['bourg ouvert', () => raid(), 0, SITE], ['cité', cite, 2, PALLADION]] as [string, () => BattleState, number, Lieu][])('%s : une fois, une seule, par le bon homme, à portée', (nom, f, n, L) => {
    const q = jouer(f(), n, L)
    const vus = q.montres.map((m) => m.n)
    const dits = [...q.dits.values()].filter((c) => !c.sur.includes(':')).length
    if (mesure) {
      const d = q.montres.filter((m) => m.de).map((m) => m.d).sort((a, b) => a - b)
      console.log(nom, 'dits', dits, 'montrés', vus.length, 'soldés', q.soldes, 'glissé', q.glisse.toFixed(3), 'dettes', q.dettes.toFixed(2), 'portée', d[Math.floor(d.length / 2)]?.toFixed(2), d[d.length - 1]?.toFixed(2), 'ms', q.ms.toFixed(2), q.ms99.toFixed(2))
    }
    expect(dits).toBeGreaterThan(40)
    expect(new Set(vus).size).toBe(vus.length)
    for (const m of q.montres) {
      const c = q.dits.get(m.n)!
      expect(m.sur).toBe(c.sur)
      if (m.de) expect(m.de).toBe(c.de)
      // personne ne frappe hors de portée
      if (m.de) expect(m.d).toBeLessThan(2.75)
    }
    // la plupart se voient ; les autres visaient un homme qui vient de tomber ; ce qui reste se paie en glissant
    expect(vus.length / dits).toBeGreaterThan(0.7)
    expect((vus.length + q.soldes) / dits).toBeGreaterThan(0.85)
    // jamais de vie perdue avant le fer
    expect(q.pire).toBe(0)
  }, 60_000)

  it('un ouvrage ne perd rien avant qu’un homme soit dessus', () => {
    const b = creerBataille({ attaquants: [{ enemy: 'hoplite', count: 8 }, { enemy: 'pillard', count: 8 }, { enemy: 'mercenaire', count: 4 }], defenseurs: { lancier: 2 } as never, wallLevel: 0, wallHpTotal: 0, now: 0, geo: GEO_EXPEDITION, campJoueur: 'attaque' })
    const cibles: CibleBatiment[] = [{ id: 'tente-chef', x: GEO_EXPEDITION.place.x - 60, y: GEO_EXPEDITION.place.y + 30, hp: 500 }, { id: 'donjon', x: GEO_EXPEDITION.place.x, y: GEO_EXPEDITION.place.y, hp: 900, coeur: true }]
    const q = jouer(b, 0, SITE, 45, cibles)
    const dits = [...q.dits.values()].filter((c) => c.sur.startsWith('bat:'))
    const [x, z] = versSite(cibles[0].x, cibles[0].y)
    const d = q.impacts.map((i) => (i.sur === 'bat:donjon' ? 0 : Math.hypot(i.x - x, i.z - z)))
    if (mesure) console.log('ouvrages : dits', dits.length, 'portés', q.impacts.length, 'du cœur', Math.max(...d).toFixed(2), 'de l’homme', Math.max(...q.impacts.map((i) => i.pres)).toFixed(2))
    expect(dits.length).toBeGreaterThan(20)
    expect(q.impacts.length).toBeLessThanOrEqual(dits.length)
    expect(q.impacts.length / dits.length).toBeGreaterThan(0.85)
    // le fer porte devant l'homme, et sur l'ouvrage
    for (const i of q.impacts) expect(i.pres).toBeLessThan(3.6)
    expect(Math.max(...d)).toBeLessThan(5)
    for (const sur of ['bat:tente-chef', 'bat:donjon']) expect(q.impacts.filter((i) => i.sur === sur).length).toBeLessThanOrEqual(dits.filter((c) => c.sur === sur).length)
  }, 60_000)

  it('un pan se fait cogner par ceux qui sont au pied', () => {
    const q = jouer(cite(), 2, PALLADION, 40)
    const dits = [...q.dits.values()].filter((c) => c.sur.startsWith('pan:'))
    const pans = q.impacts.filter((i) => i.sur.startsWith('pan:'))
    if (mesure) console.log('pans : dits', dits.length, 'portés', pans.length, 'de l’homme', Math.max(...pans.map((i) => i.pres)).toFixed(2))
    expect(dits.length).toBeGreaterThan(5)
    expect(pans.length / dits.length).toBeGreaterThan(0.6)
    for (const i of pans) expect(i.pres).toBeLessThan(3.2)
  }, 60_000)
})

describe('le carnet', () => {
  const c = (n: number, at = 0): Coup => ({ n, at, de: 'a', sur: 'b', dmg: 1, sorte: 'lame' })
  it('rend chaque coup une fois, et ne rejoue pas les vieux', () => {
    const k = new Carnet()
    const lus: number[] = []
    const b = { coups: [c(3, 0), c(4, 4900)] } as unknown as BattleState
    k.lire(b, 5000, (q) => lus.push(q.n))
    k.lire(b, 5010, (q) => lus.push(q.n))
    b.coups = [c(4, 4900), c(5, 5000)]
    k.lire(b, 5020, (q) => lus.push(q.n))
    expect(lus).toEqual([4, 5])
    expect(k.actif).toBe(true)
    k.lire({} as BattleState, 5030, (q) => lus.push(q.n))
    expect(k.actif).toBe(false)
  })
  it('les archers lâchent ensemble, jamais en avance', () => {
    for (const t of [0, 10, 449, 450, 451, 98765]) {
      expect(salve(t)).toBeGreaterThanOrEqual(t)
      expect(salve(t) - t).toBeLessThan(450)
    }
    expect(salve(460)).toBe(salve(880))
  })
  it('les flèches se plantent sans se perdre, et la douleur monte', () => {
    let m = 0
    for (let i = 0; i < 6; i++) m = planter(m, 0, true, i / 6)
    expect(m).toBe(7)
    for (let k = 0; k < 4; k++) m = planter(m, k, false, 0)
    expect(m).toBe(127)
    expect([1, 0.4, 0.2, 0.05].map(souffrance)).toEqual([0, 1, 2, 3])
  })
})
