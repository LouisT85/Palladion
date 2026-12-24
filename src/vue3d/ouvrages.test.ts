import { describe, expect, it } from 'vitest'
import { creerBataille, GEO_VILLAGE, tickBataille } from '../game/combat'
import { BUILDING_IDS, REDOUTE_CADENCE_MS, TOUR_CADENCE_MS } from '../game/data'
import type { BattleState, OrdreLigne } from '../game/types'
import { batir } from './cite'
import { batirRemparts, maconner } from './cite/enceintes'
import { appreter } from './cite/degats'
import { ecart, POTERNE, SAILLANT, tracer, TRANCHES, type Enceinte, type Payes } from './cite/murs'
import { batirOuvrages, CITERNE, degager, engins, marcheCiterne, PASSAGE, paysCreuse, PIECES_DEFENSE, tronconsAcropole, vantauxDe } from './cite/ouvrages'
import { Pans } from './cite/pans'
import { vivre } from './cite/vie'
import { Bataille } from './bataille'
import { Defense } from './defense'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import type { Maillage } from './maillage'
import type { V3 } from './maths'
import type { Objet } from './moteur'
import { Obstacles } from './obstacles'
import { Regard } from './regard'
import { destinations } from './suivi'
import { R_MUR, versRoute } from './terrain'

const TOUT: Payes = { acropole: 2, bastion: true, galeries: true, poterne: true, citerne: true }
const NIVEAUX = [1, 2, 3, 4]
const lieux = (n: number) => Object.fromEntries(BUILDING_IDS.map((b) => [b, n])) as Parameters<typeof vivre>[0]

const nus = new Map<number, Obstacles>()
const ville = (n: number): Obstacles => {
  let o = nus.get(n)
  if (!o) nus.set(n, (o = new Obstacles([...BUILDING_IDS.filter((b) => b !== 'remparts').map((b) => batir(b, n).m), vivre(lieux(n), 'ete').dur.m])))
  return o
}
function sain(m: Maillage): void {
  expect(m.n).toBeGreaterThan(0)
  const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * 8)
  let faux = 0
  for (let i = 0; i < m.n; i++) for (let j = 0; j < 3; j++) if (!Number.isFinite(f[i * 8 + j]) || Math.abs(f[i * 8 + j]) > 60) faux++
  let hors = 0
  for (const i of m.idx) if (i < 0 || i >= m.n) hors++
  expect([faux, hors]).toEqual([0, 0])
}

describe('les ouvrages', () => {
  it.each(NIVEAUX)('rempart %i : chaque ouvrage seul puis tous ensemble, maillage sain et budget tenu', (n) => {
    const seuls: Payes[] = [{ acropole: 1 }, { acropole: 2 }, { bastion: true }, { galeries: true }, { poterne: true }, { citerne: true }, TOUT]
    for (const p of seuls) {
      sain(batirRemparts(n, 4, [], false, [], { payes: p, vifs: true }).m)
      const l = batirOuvrages(n, p, ville(n))
      l.forEach((d) => sain(d.m))
      expect(l.length).toBe(n < 2 ? 0 : (p.acropole ? 1 : 0) + (p.citerne ? 1 : 0))
      for (const d of l) expect(d.m.n).toBeLessThan(60000)
    }
    const e = tracer(n, 4, [], TOUT)
    expect([e.poterne !== null, e.saillant !== null, e.galeries.length > 0]).toEqual([n >= 2, n >= 3, n >= 3])
    // l'ouvrage tombe avec son pan
    expect(tracer(n, 4, [SAILLANT.a], TOUT).saillant).toBeNull()
    expect(tracer(n, 4, [POTERNE], TOUT).poterne).toBeNull()
  }, 120_000)

  it('les pièces mobiles sont saines', () => {
    for (const [, f] of PIECES_DEFENSE) sain(f())
    for (const n of NIVEAUX) for (const [, m] of vantauxDe(n)) sain(m)
  })

  it.each([2, 3, 4])('rempart %i : la muraille du cœur laisse toutes les rues, et assez de large', (n) => {
    for (const niveau of [1, 2]) {
      const { murs } = tronconsAcropole(ville(n), niveau)
      expect(murs.length).toBeGreaterThanOrEqual(3)
      for (const l of murs) for (const [x, , z] of l) expect(versRoute(x, z)).toBeGreaterThan(PASSAGE)
      const o = ville(n).avec(batirOuvrages(n, { ...TOUT, acropole: niveau }, ville(n)).map((d) => d.m))
      // une rue de 1,2 de large, ouverte partout où elle l'était avant
      const bouche: string[] = []
      for (let x = -28; x <= 28; x += 0.4)
        for (let z = -28; z <= 28; z += 0.4) {
          if (Math.hypot(x, z) > 28 || versRoute(x, z) > 0.6) continue
          if (ville(n).libre(x, z, 0) && !o.libre(x, z, 0)) bouche.push(`${x.toFixed(1)},${z.toFixed(1)}`)
        }
      expect(bouche).toEqual([])
    }
  }, 60_000)

  it('rien ne pousse sur la citerne ni devant elle, et nulle maison ne la touche', () => {
    const en = (v: number) => [Math.cos(CITERNE.a) * (CITERNE.r + v), Math.sin(CITERNE.a) * (CITERNE.r + v)]
    const semis: number[] = []
    for (const v of [-2, 0, 3, 6, -9]) semis.push(en(v)[0], 0, en(v)[1], ...Array(9).fill(1))
    expect(degager({ cypres: new Float32Array(semis) }).cypres).toHaveLength(12)
    for (const n of [2, 3, 4]) for (let v = -2; v < 5; v += 0.3) expect(ville(n).libre(en(v)[0], en(v)[1], 0)).toBe(true)
  })
})

/** un chef à pied dans la ville, avec tous ses ouvrages */
function chef(n: number, x: number, z: number): Regard {
  const r = new Regard()
  r.mode = 'pied'
  r.mur = true
  r.douve = n >= 3
  r.ronde = tracer(n, n, [], TOUT)
  r.pays = paysCreuse(r)
  r.obstacles = ville(n).avec(batirOuvrages(n, TOUT, ville(n)).map((d) => d.m))
  r.placer(x, z)
  r.arpenter()
  return r
}
function voyager(r: Regard, max = 120): number {
  for (let t = 0; t < max; t += 1 / 30) {
    r.itineraire!.avancer(4)
    r.camera(1 / 30, 1.7)
    if (!r.dest && !r.trajet) return t
  }
  return -1
}

describe('le chef visite', () => {
  it.each([2, 3, 4])('rempart %i : la muraille du cœur ne ferme aucun édifice', (n) => {
    const r = chef(n, 3, 2)
    const perdus: string[] = []
    r.fondre = (d) => perdus.push(`sans chemin vers ${d.x}, ${d.z}`)
    const s = { buildings: Object.fromEntries(BUILDING_IDS.map((b) => [b, { level: n }])) } as never
    for (const d of destinations(s)) {
      r.aller(d, true)
      if (voyager(r) < 0 || Math.hypot(r.px - d.x, r.pz - d.z) > (d.ronde ? 7 : 5) || !!d.ronde !== r.perche) perdus.push(d.nom)
    }
    expect(perdus).toEqual([])
  }, 60_000)

  it.each([2, 3, 4])('rempart %i : de la plaine à l’agora et de l’agora à chaque quartier', (n) => {
    const r = chef(n, 46, 0)
    r.fondre = (d) => {
      throw new Error(`sans chemin vers ${d.x}, ${d.z}`)
    }
    for (const [x, z] of [[2, 3], [-11, -7], [-15, 5], [10, -9], [9, 9], [2, 16], [2, 3], [30, 0]]) {
      r.aller({ x, z }, true)
      expect(voyager(r)).toBeGreaterThanOrEqual(0)
      expect(Math.hypot(r.px - x, r.pz - z)).toBeLessThan(2.5)
    }
  }, 60_000)

  it.each([2, 3, 4])('rempart %i : il descend à la citerne et en remonte', (n) => {
    const en = (v: number): [number, number] => [Math.cos(CITERNE.a) * (CITERNE.r + v), Math.sin(CITERNE.a) * (CITERNE.r + v)]
    const r = chef(n, ...en(-1.5))
    const pas = (v: number) => {
      const [x, z] = en(v)
      const p = r as unknown as { permis(x: number, z: number): [number, number]; px: number; pz: number; py: number; sol(): number }
      for (let i = 0; i < 400; i++) {
        const d = Math.hypot(x - p.px, z - p.pz)
        if (d < 0.05) break
        const q = Math.min(0.05, d)
        ;[p.px, p.pz] = p.permis(p.px + ((x - p.px) / d) * q, p.pz + ((z - p.pz) / d) * q)
        p.py = p.sol()
      }
      return [Math.hypot(x - p.px, z - p.pz), p.py]
    }
    const [e0, y0] = pas(4.1)
    expect(e0).toBeLessThan(0.1)
    expect(y0).toBeCloseTo(marcheCiterne(...en(4.1))!, 1)
    expect(y0).toBeLessThan(-1.8)
    const [e1, y1] = pas(-1.5)
    expect(e1).toBeLessThan(0.1)
    expect(Math.abs(y1)).toBeLessThan(0.15)
  })

  it.each([3, 4])('rempart %i : il entre dans chaque galerie par une baie et la parcourt', (n) => {
    const r = chef(n, 3, 3)
    const p = r as unknown as { permis(x: number, z: number): [number, number]; px: number; pz: number }
    const e = r.ronde as Enceinte
    for (const [a0, a1] of e.galeries) {
      const vers = (a: number, q: number) => {
        const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
        for (let i = 0; i < 900; i++) {
          const d = Math.hypot(x - p.px, z - p.pz)
          if (d < 0.05) return 0
          const k = Math.min(0.04, d)
          const avant = [p.px, p.pz]
          ;[p.px, p.pz] = p.permis(p.px + ((x - p.px) / d) * k, p.pz + ((z - p.pz) / d) * k)
          // jamais de saut, à l'entrée comme à la sortie
          expect(Math.hypot(p.px - avant[0], p.pz - avant[1])).toBeLessThan(0.3)
        }
        return Math.hypot(x - p.px, z - p.pz)
      }
      const baie = a0 + Math.PI / 90
      const fin = a1 - Math.PI / 90
      const fond = R_MUR - e.e + 0.55
      r.placer(Math.cos(baie) * (R_MUR - 3.2), Math.sin(baie) * (R_MUR - 3.2))
      expect(vers(baie, fond)).toBeLessThan(0.1)
      for (let a = baie; a < fin; a += 0.02) vers(a, fond)
      expect(vers(fin, fond)).toBeLessThan(0.1)
      expect(vers(fin, R_MUR - 3.2)).toBeLessThan(0.1)
    }
  })

  it.each([3, 4])('rempart %i : dans la galerie, le chef reste dans le cadre, écran large ou étroit', (n) => {
    for (const ratio of [1.78, 0.5]) {
      const r = chef(n, 3, 3)
      const e = r.ronde as Enceinte
      const pire = [9, 0]
      const lampes = batirRemparts(n, n, [], false, [], { payes: TOUT, vifs: true }).feux.filter(([x, y, z]) => y < 2.2 && Math.abs(Math.hypot(x, z) - R_MUR + 0.25) < 0.5 && e.creux!(x, z))
      expect(lampes.length).toBeGreaterThan(2)
      let flambe = 9
      for (const [a0, a1] of e.galeries)
        for (let a = a0 + 0.1; a < a1 - 0.1; a += 0.03) {
          const q = R_MUR - e.e + 0.55
          // le regard file le long du couloir
          r.placer(Math.cos(a) * q, Math.sin(a) * q, Math.PI - Math.atan2(-Math.sin(a), -Math.cos(a)))
          r.plac = Math.atan2(-Math.sin(a), -Math.cos(a))
          let c = r.camera(1 / 30, ratio)
          for (let i = 0; i < 90; i++) c = r.camera(1 / 30, ratio)
          const vise = Math.atan2(c.cible[2] - c.oeil[2], c.cible[0] - c.oeil[0])
          const vu = Math.atan2(r.pz - c.oeil[2], r.px - c.oeil[0])
          // la flamme passe toujours au-dessus de sa tête, jamais dedans
          const tete = Math.atan2(r.py + 1.28 - c.oeil[1], Math.hypot(r.px - c.oeil[0], r.pz - c.oeil[2]))
          for (const [x, y, z] of lampes) {
            const d = Math.hypot(x - c.oeil[0], z - c.oeil[2])
            if (d < 12 && Math.cos(Math.atan2(z - c.oeil[2], x - c.oeil[0]) - vu) > 0.9) flambe = Math.min(flambe, Math.atan2(y - 0.18 - c.oeil[1], d) - tete)
          }
          // l'œil reste sous le départ de la voûte (1,25) : elle ne masque pas sa tête
          expect(c.oeil[1] - r.py).toBeLessThan(1.25)
          pire[0] = Math.min(pire[0], Math.hypot(r.px - c.oeil[0], r.pz - c.oeil[2]))
          pire[1] = Math.max(pire[1], Math.abs(Math.atan2(Math.sin(vu - vise), Math.cos(vu - vise))) / Math.atan(Math.tan(0.475) * ratio))
        }
      expect(pire[0]).toBeGreaterThan(1.2)
      expect(pire[1]).toBeLessThan(0.8)
      expect(flambe).toBeGreaterThan(0)
    }
  })
})

describe('l’enceinte par tranches', () => {
  it.each(NIVEAUX)('rempart %i : aucune image ne paie plus que sa part', (n) => {
    const poses = new Map<string, Objet>()
    const pans = new Pans((k, m) => (m ? (poses.set(k, { coupe: 1e4 } as Objet), poses.get(k)!) : null), (k) => poses.get(k))
    pans.vouloir({ n, tours: 4, breches: [], usure: [], payes: TOUT }, true)
    expect(poses.size).toBe(TRANCHES)
    const etapes: number[] = []
    const finir = () => {
      for (let i = 0; i < 5000; i++) {
        const t0 = performance.now()
        const reste = pans.avancer(1 / 60)
        etapes.push(performance.now() - t0)
        if (!reste) return
      }
    }
    // la brèche ne refait que ce qu'elle touche
    pans.vouloir({ n, tours: 4, breches: [1.15], usure: [], payes: TOUT }, false)
    poses.clear()
    finir()
    expect(poses.size).toBeGreaterThan(0)
    expect(poses.size).toBeLessThanOrEqual(3)
    expect(pans.remonte).toBe(false)
    // réparé, le pan remonte d'en bas
    pans.vouloir({ n, tours: 4, breches: [], usure: [], payes: TOUT }, false)
    finir()
    expect(pans.remonte).toBe(true)
    expect(Math.min(...[...poses.values()].map((o) => o.coupe))).toBeLessThan(2)
    for (let i = 0; i < 600; i++) pans.avancer(1 / 60)
    expect(pans.remonte).toBe(false)
    expect(Math.min(...[...poses.values()].map((o) => o.coupe))).toBeGreaterThan(100)
    etapes.sort((a, b) => a - b)
    const q = etapes[Math.floor(etapes.length * 0.8)]
    if ((globalThis as { process?: { env: Record<string, string> } }).process?.env.MESURE) console.log(n, etapes.length, 'images', 'p80', q.toFixed(1), 'pire', etapes[etapes.length - 1].toFixed(1))
    // la machine de test peut être chargée : on juge l'ordinaire des images, pas la pire
    expect(q).toBeLessThan(12)
    expect(etapes.length).toBeGreaterThan(4)
  }, 30_000)

  it('les tranches réunies font l’enceinte entière', () => {
    for (const n of NIVEAUX) {
      let s = 0
      for (let t = 0; t < TRANCHES; t++) s += batirRemparts(n, 4, [0.5], false, [], { payes: TOUT, vifs: true, tranche: t }).m.n
      expect(s).toBe(batirRemparts(n, 4, [0.5], false, [], { payes: TOUT, vifs: true }).m.n)
    }
    expect([typeof maconner, typeof appreter]).toEqual(['function', 'function'])
  }, 30_000)
})

// ── les tirs ──

const armee = (n: number, ligne?: OrdreLigne): BattleState => {
  const b = creerBataille({
    attaquants: [{ enemy: 'pillard', count: 20 }, { enemy: 'guerrier', count: 20 }],
    defenseurs: { lancier: 6, hoplite: 6, archer: 4 } as never,
    wallLevel: n, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 900, tours: 4, redoute: n, fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }, { nom: 'sud', angle: 1.5, spawn: { x: 700, y: 790 } }],
  } as never)
  b.ordres = { ligne: ligne ?? 'tenir', tir: 'tendu', secteurs: {}, prochainAt: 0 }
  return b
}
interface Tir { now: number; p: V3; piece: string }
function assaut(n: number, percer: number, ligne?: OrdreLigne) {
  const b = armee(n, ligne)
  const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
  for (const k of ['femme', 'civil', 'o-amphore', ...PIECES_DEFENSE.map((p) => p[0])]) files[k] = new File12()
  for (const [k] of vantauxDe(n)) files[k] = new File12()
  const d = new Defense({ files, gerbe: () => {}, oeil: () => null })
  const ronde = tracer(n, 4, [], TOUT)
  const tirs: Tir[] = []
  let muets = 0
  let jets = { avant: 0, apres: 0 }
  let poterne = 0
  const vus = new Set<string>()
  for (let now = 250; now < 60000; now += 50) {
    if (now % 250 === 0) {
      if (now >= percer) for (const q of b.secteurs) q.hp = Math.min(q.hp, 0.01)
      else for (const q of b.secteurs) q.hp = q.max
      if (tickBataille(b, { now, dt: 0.25, wallHp: 0, wallLevel: n, redouteHp: 100, defenses: TOUT } as never).finie) break
    }
    for (const f of Object.values(files)) f.vider()
    const s = { battle: b, warned: false, defenses: TOUT, brechesMur: [], buildings: { remparts: { level: n }, redoute: { level: n } } } as never
    d.image({ s, dt: 0.05, t: now / 1000, now, nuit: false, ronde: b.breche ? tracer(n, 4, [0], TOUT) : ronde, redoute: n, ou: () => null })
    for (const p of b.projectiles) {
      if (vus.has(p.id)) continue
      vus.add(p.id)
      const q = d.depart(b, p)
      if (q) tirs.push({ now, p: q.p, piece: q.piece })
    }
    const vol = files['d-pierre'].n
    if (b.breche) jets.apres += now > percer + 3000 ? vol : 0
    else jets.avant += vol
    poterne = Math.max(poterne, d.passage === null ? 0 : 1)
    if (b.breche) muets++
  }
  return { b, tirs, jets, muets, poterne, ronde }
}

describe('qui tire, et d’où', () => {
  it.each([2, 3, 4])('rempart %i : la flèche part de la main de l’archer, le trait de la bouche du scorpion', (n) => {
    const { tirs, jets, muets, ronde } = assaut(n, 14000)
    const fleches = tirs.filter((q) => q.piece === 'fleche')
    const traits = tirs.filter((q) => q.piece === 'd-trait')
    expect(muets).toBeGreaterThan(0)
    expect(fleches.length).toBeGreaterThan(2)
    expect(traits.length).toBeGreaterThan(0)
    const tours = ronde.guets.filter((g) => g.sorte === 'tour')
    for (const f of fleches) {
      expect(Math.min(...tours.map((g) => Math.hypot(Math.cos(g.a) * (R_MUR + g.vc) - f.p[0], Math.sin(g.a) * (R_MUR + g.vc) - f.p[2])))).toBeLessThan(g0(tours))
      expect(Math.min(...tours.map((g) => Math.abs(g.y + 0.95 - f.p[1])))).toBeLessThan(0.01)
    }
    for (const q of traits) {
      const l = engins(n).map((g) => Math.hypot(g.p[0] - q.p[0], g.p[1] + 0.95 - q.p[1], g.p[2] - q.p[2]))
      expect(Math.min(...l)).toBeLessThan(1.4)
    }
    // les tours tant que l'enceinte tient, la redoute ensuite, chacune à sa cadence
    const chute = Math.min(...traits.map((q) => q.now))
    expect(Math.max(...fleches.map((q) => q.now))).toBeLessThanOrEqual(chute + 1000)
    expect(chute).toBeGreaterThanOrEqual(14000)
    expect([TOUR_CADENCE_MS, REDOUTE_CADENCE_MS]).toEqual([2800, 3600])
    if (n >= 3) {
      expect(jets.avant).toBeGreaterThan(0)
      expect(jets.apres).toBe(0)
    } else expect(jets.avant).toBe(0)
  }, 60_000)

  it('la poterne ne s’ouvre que pour la charge', () => {
    expect(assaut(2, 1e9, 'charge').poterne).toBe(1)
    expect(assaut(2, 1e9).poterne).toBe(0)
    expect(SAILLANT.d).toBeGreaterThan(0)
  }, 60_000)
})

describe('la charge', () => {
  it.each([2, 3, 4])('rempart %i : la troupe sort par la poterne si on l’a creusée, sinon par la porte', (n) => {
    for (const payes of [{ poterne: true }, {}] as Payes[]) {
      const b = armee(n, 'tenir')
      const files = Object.fromEntries([...FILES, 'femme', 'civil', 'o-amphore', ...PIECES_DEFENSE.map((q) => q[0]), ...[...vantauxDe(n)].map((q) => q[0])].map((k) => [k, new File12()]))
      const d = new Defense({ files, gerbe: () => {}, oeil: () => null })
      let t = 0
      const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, defense: d })
      const ronde = tracer(n, 4, [], payes)
      const avant = new Map<string, number>()
      const angles: number[] = []
      for (let now = 250; now < 22000; now += 33) {
        if (now > 9000) b.ordres!.ligne = 'charge'
        for (const q of b.secteurs) q.hp = q.max
        if (Math.floor(now / 250) !== Math.floor((now - 33) / 250) && tickBataille(b, { now, dt: 0.25, wallHp: 0, wallLevel: n }).finie) break
        t += 0.033
        for (const f of Object.values(files)) f.vider()
        const s = { battle: b, warned: false, defenses: payes, brechesMur: [], buildings: { remparts: { level: n }, redoute: { level: 1 } }, stats: {}, lastSeen: now } as never
        d.image({ s, dt: 0.033, t, now, nuit: false, ronde, redoute: 1, ou: (id) => bat.ou(id) })
        bat.image(s, 0.033, now, { b, n, tours: 4 })
        for (const f of b.fighters) {
          const q = f.camp === 'defense' && f.etat !== 'mort' ? bat.ou(f.id) : null
          if (!q || q[1] > 1.5) continue
          const r = Math.hypot(q[0], q[2])
          if ((avant.get(f.id) ?? 99) < R_MUR && r >= R_MUR) angles.push(Math.atan2(q[2], q[0]))
          avant.set(f.id, r)
        }
      }
      expect(angles.length).toBeGreaterThan(6)
      const par = payes.poterne ? POTERNE : 0
      expect(Math.max(...angles.map((a) => ecart(a, par))) * R_MUR).toBeLessThan(payes.poterne ? 0.9 : 2.2)
    }
  }, 60_000)
})
const g0 = (l: Enceinte['guets']) => Math.max(...l.map((g) => g.demi)) + 0.5
