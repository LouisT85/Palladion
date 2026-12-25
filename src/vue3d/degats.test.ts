import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { BUILDING_IDS, hpAcropole, structureMax } from '../game/data'
import { batir } from './cite'
import { partager, relevement } from './cite/chantier'
import { abimer, aussitot, etayer, palierDe, relever, solDe, type Abime, type Palier, type Releve } from './cite/degats'
import { apparent, Casse, issue, palierVise, type Prises } from './casse'
import { chemin, Effroi, passe, type Promeneur } from './effroi'
import { livrer, ouvrir } from './cite/relais'
import { MAT, PAS, type Maillage } from './maillage'
import { Obstacles } from './obstacles'
import { hauteur, LIEUX } from './terrain'
import { poseDe } from './travail'
import { Vies } from './vies'

const EDIFICES = BUILDING_IDS.filter((b) => b !== 'remparts') as Parameters<typeof batir>[0][]
const NIVEAUX = [1, 2, 3, 4]
const PALIERS: Palier[] = [1, 2, 3, 4]
const flottants = (m: Maillage) => {
  const o = m.tampon()
  return new Float32Array(o.buffer, o.byteOffset, m.n * 8)
}
/** positions et coordonnées de matière ; le reste est fait d'octets */
const sain = (m: Maillage): boolean => flottants(m).every((v, i) => i % 8 === 3 || i % 8 === 4 || i % 8 === 7 || Number.isFinite(v))
/** l'aire de ce qui porte cette matière, et le point le plus haut */
function mesure(m: Maillage, mats: number[]): { aire: number; haut: number } {
  const f = flottants(m)
  const o = m.tampon()
  let [aire, haut] = [0, -99]
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t] * 8, m.idx[t + 1] * 8, m.idx[t + 2] * 8]
    haut = Math.max(haut, f[a + 1], f[b + 1], f[c + 1])
    if (!mats.includes(o[m.idx[t] * PAS + 28])) continue
    const [ux, uy, uz, vx, vy, vz] = [f[b] - f[a], f[b + 1] - f[a + 1], f[b + 2] - f[a + 2], f[c] - f[a], f[c + 1] - f[a + 1], f[c + 2] - f[a + 2]]
    aire += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }
  return { aire, haut }
}

/** laisse vitest donner de ses nouvelles : bloqué plus d'une minute, il croit l'ouvrier perdu */
const souffler = () => new Promise((f) => setTimeout(f))

describe('la casse', () => {
  beforeEach(souffler)
  const tous = new Map<string, { r: Releve; a: Abime[] }>()
  beforeAll(async () => {
    for (const b of EDIFICES)
      for (const n of NIVEAUX) {
        await souffler()
        const r = aussitot(relever(b, batir(b, n), n))
        tous.set(`${b} ${n}`, { r, a: PALIERS.map((p) => aussitot(abimer(r, p))) })
      }
  }, 125000)

  it('dix édifices, quatre niveaux, quatre paliers : des maillages sains', async () => {
    for (const [nom, { r, a }] of tous) {
      await souffler()
      const [x, z] = [LIEUX[r.id].x, LIEUX[r.id].z]
      a.forEach(({ m, tas, foyers }, i) => {
        const cle = `${nom}, palier ${i + 1}`
        expect(m.n, cle).toBeGreaterThan(200)
        expect(m.n, cle).toBeLessThan(125000)
        expect(sain(m), cle).toBe(true)
        expect(m.appret!.idx.length, cle).toBe(m.idx.length)
        let max = 0
        for (const j of m.idx) max = Math.max(max, j)
        expect(max, cle).toBeLessThan(m.n)
        expect(tas.n, cle).toBeLessThanOrEqual(m.n)
        for (const f of foyers) {
          expect(f.every(Number.isFinite), cle).toBe(true)
          expect(Math.hypot(f[0] - x, f[2] - z), cle).toBeLessThan(16)
        }
      })
    }
  })

  it('est la même d’une fois sur l’autre', () => {
    for (const [b, n] of [['temple', 4], ['forge', 2], ['port', 3]] as const)
      for (const p of PALIERS) {
        const refait = aussitot(abimer(aussitot(relever(b, batir(b, n), n)), p)).m
        const a = tous.get(`${b} ${n}`)!.a[p - 1].m
        expect(refait.n).toBe(a.n)
        const [u, v] = [refait.tampon(), a.tampon()]
        expect(u.every((o, i) => o === v[i])).toBe(true)
      }
  }, 30_000)

  it('ne rend jamais ce qu’elle a pris : toits et hauteurs ne font que baisser', () => {
    for (const [nom, { r, a }] of tous) {
      const couverts = [MAT.TUILE, MAT.CHAUME]
      const suite = [r.m, ...a.map((q) => q.m)].map((m) => mesure(m, couverts))
      // les brins de chaume des gravats ne sont pas un toit
      a.forEach((q, i) => (suite[i + 1].aire -= mesure(q.tas, couverts).aire))
      const total = suite[0].aire
      for (let i = 1; i < 5; i++) {
        expect(suite[i].haut, `${nom}, palier ${i}`).toBeLessThanOrEqual(suite[i - 1].haut + 0.35)
        if (total > 12) expect(suite[i].aire, `${nom}, palier ${i}`).toBeLessThan(suite[i - 1].aire * 1.02 + 1)
      }
      if (total > 12) expect(suite[3].aire, nom).toBeLessThan(total * 0.85)
      if (total > 12) expect(suite[4].aire, nom).toBeLessThan(total * 0.3 + 1)
    }
  })

  it('ne laisse rien en l’air : de proche en proche, tout ce qui reste mène au sol', () => {
    // recompté à part, sur le maillage rendu, par cases de 0,8
    const envol = (m: Maillage): number => {
      const f = new Float32Array(m.tampon().buffer, m.tampon().byteOffset, m.n * 8)
      const pleines = new Map<string, number>()
      const cle = (x: number, y: number, z: number) => `${x},${y},${z}`
      const file: [number, number, number][] = []
      for (let t = 0; t < m.idx.length; t += 3) {
        const p = [0, 1, 2].map((k) => m.idx[t + k] * 8)
        const cote = Math.max(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((q) => f[p[k] + q] - f[p[(k + 1) % 3] + q]))))
        const s = Math.max(1, Math.ceil(cote / 0.7))
        for (let i = 0; i <= s; i++)
          for (let j = 0; j <= s - i; j++) {
            const v = [0, 1, 2].map((q) => f[p[0] + q] + ((f[p[1] + q] - f[p[0] + q]) * i + (f[p[2] + q] - f[p[0] + q]) * j) / s)
            const c = v.map((e) => Math.floor(e / 0.8)) as [number, number, number]
            const k = cle(...c)
            if (!pleines.has(k)) {
              pleines.set(k, 0)
              if (v[1] < Math.max(0, hauteur(v[0], v[2])) + 1) file.push(c), pleines.set(k, 1)
            }
          }
      }
      for (const [x, y, z] of file)
        for (let q = 0; q < 27; q++) {
          const c: [number, number, number] = [x + (q % 3) - 1, y + (Math.floor(q / 3) % 3) - 1, z + Math.floor(q / 9) - 1]
          if (pleines.get(cle(...c)) === 0) pleines.set(cle(...c), 1), file.push(c)
        }
      return [...pleines.values()].filter((v) => !v).length
    }
    for (const [nom, { r, a }] of tous) {
      const avant = envol(r.m)
      for (const q of a) expect(envol(q.m) - avant, `${nom}, palier ${q.palier}`).toBeLessThanOrEqual(3)
    }
  }, 60_000)

  it('laisse le chemin libre aux ouvriers, à tous les paliers où l’on travaille encore', () => {
    for (const [nom, { r, a }] of tous)
      for (const p of [0, 1, 2]) {
        const [avant, apres] = [new Obstacles([r.m]), new Obstacles([a[p].m])]
        const fautes = new Set<string>()
        r.decor.taches.forEach((t, i) => {
          for (let q = 0; q < 90; q += 0.2) {
            const [x, y, z] = poseDe(t, q).p
            const h = Math.max(y, hauteur(x, z), 0)
            if (avant.libre(x, z, h) && !apres.libre(x, z, h)) fautes.add(`tâche ${i} : ${x.toFixed(1)}, ${z.toFixed(1)}`)
          }
        })
        expect([...fautes], `${nom}, palier ${p + 1}`).toEqual([])
      }
  }, 60000)

  it('n’enferme jamais le chef, où qu’il se tienne quand tout s’effondre', () => {
    for (const [nom, { r, a }] of tous) {
      const o = new Obstacles([a[3].m])
      const l = LIEUX[r.id]
      for (let i = 0; i < 24; i++) {
        const [x, z] = [l.x + Math.cos(i * 2.4) * l.r * Math.sqrt(i / 24), l.z + Math.sin(i * 2.4) * l.r * Math.sqrt(i / 24)]
        if (solDe(r, x, z) < -1) continue
        const y = Math.max(0, hauteur(x, z))
        const p = issue(o, x, z, y)
        if (!p) continue
        expect(o.libre(p[0], p[1], Math.max(0, hauteur(...p))), nom).toBe(true)
        expect(issue(o, p[0], p[1], Math.max(0, hauteur(...p))), nom).toBeNull()
      }
    }
  }, 60000)

  it('relit un carré de la carte comme si on l’avait refaite entière', () => {
    const { r, a } = tous.get('forge 4')!
    const voisin = batir('caserne', 4).m
    const o = new Obstacles([r.m, voisin])
    const l = LIEUX.forge
    aussitot(o.relire([l.x - 13, l.z - 13, l.x + 13, l.z + 13], [a[3].m, voisin]))()
    const neuf = new Obstacles([a[3].m, voisin])
    let ecarts = 0
    for (let x = -30; x < 30; x += 0.31) for (let z = -30; z < 30; z += 0.31) if (o.libre(x, z, 0) !== neuf.libre(x, z, 0) || o.sol(x, z, 0) !== neuf.sol(x, z, 0)) ecarts++
    expect(ecarts).toBe(0)
  })

  it('rompt la pierre sur ses joints : les arêtes neuves suivent les assises', () => {
    for (const b of ['redoute', 'temple'] as const) {
      const d = batir(b, 4)
      const vieux = new Set<string>()
      const lire = (m: Maillage) => {
        const o = (m as unknown as { data: ArrayBuffer }).data
        return { f: new Float32Array(o), b: new Uint8Array(o), s: new Int8Array(o) }
      }
      const cle = (f: Float32Array, i: number) => [0, 1, 2].map((k) => Math.round(f[i * 8 + k] * 200)).join()
      const a = lire(d.m)
      // le bord d'origine d'un mur ne tombe pas forcément sur un joint
      const rives = new Set<number>()
      // un bloc de l'éboulis gît de travers : seuls comptent les parements
      const faces = new Set<string>()
      const face = (s: Int8Array, i: number) => [12, 13, 14].map((k) => s[i * PAS + k]).join()
      for (let i = 0; i < d.m.n; i++) {
        vieux.add(cle(a.f, i))
        if (a.b[i * PAS + 28] !== MAT.PIERRE) continue
        rives.add(Math.round(a.f[i * 8 + 6] * 100))
        faces.add(face(a.s, i))
      }
      const { m } = aussitot(abimer(aussitot(relever(b, d, 4)), 4))
      const q = lire(m)
      let [assise, tous] = [0, 0]
      for (let i = 0; i < m.idx.length; i += 3) {
        const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]
        if (q.b[t[0] * PAS + 28] !== MAT.PIERRE || Math.abs(q.s[t[0] * PAS + 13]) > 12 || !faces.has(face(q.s, t[0]))) continue
        for (const [j, k] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
          if (vieux.has(cle(q.f, j)) || vieux.has(cle(q.f, k))) continue
          const [du, dv] = [Math.abs(q.f[j * 8 + 5] - q.f[k * 8 + 5]), Math.abs(q.f[j * 8 + 6] - q.f[k * 8 + 6])]
          if (du < 0.2 || dv > 0.01) continue
          if (rives.has(Math.round(q.f[j * 8 + 6] * 100))) continue
          tous++
          const v = q.f[j * 8 + 6] / 0.52
          if (Math.abs(v - Math.round(v)) < 0.02) assise++
        }
      }
      expect(tous, b).toBeGreaterThan(20)
      expect(assise / tous, b).toBeGreaterThan(0.95)
    }
  })

  it('se relève par morceaux qui, ensemble, font l’ouvrage entier', () => {
    for (const b of EDIFICES) {
      const d = batir(b, 4)
      const q = aussitot(partager(d.m))
      expect(q.murs.idx.length + q.toits.idx.length, b).toBe(d.m.idx.length)
      let avant = { murs: -1e9, toits: -1e9 }
      for (let p = 0; p <= 1.0001; p += 0.02) {
        const e = relevement(Math.min(1, p), q, 0)
        expect(e.murs).toBeGreaterThanOrEqual(avant.murs)
        expect(e.toits).toBeGreaterThanOrEqual(avant.toits)
        avant = e
      }
      expect(avant).toEqual({ murs: 1e4, toits: 1e4 })
    }
  })

  it('étaie sans barrer la rue', () => {
    for (const { r } of tous.values()) for (const p of [1, 2, 3] as Palier[]) expect(sain(etayer(r, p))).toBe(true)
  })

  it('lit le palier dans la structure, et garde à la ruine son ancien niveau', () => {
    expect([1, 0.89, 0.8, 0.5, 0.2, 0.01].map(palierDe)).toEqual([0, 0, 1, 2, 3, 3])
    const etat = (b: object, acropole = 0) => ({ buildings: { temple: b, agora: b }, defenses: { acropole } }) as never
    expect(palierVise(etat({ level: 4 }), 'temple')).toBe(0)
    expect(palierVise(etat({ level: 4, hp: 30 }), 'temple')).toBe(3)
    expect(palierVise(etat({ level: 2, hp: 130, ruine: true, niveauAvant: 3 }), 'temple')).toBe(4)
    const plein = structureMax('agora', 4) + hpAcropole(2)
    expect(palierVise(etat({ level: 4, hp: plein }, 2), 'agora')).toBe(0)
    expect(palierVise(etat({ level: 4, hp: plein * 0.5 }, 2), 'agora')).toBe(2)
    expect(apparent({ level: 2, ruine: true, niveauAvant: 4 })).toBe(4)
    expect(apparent({ level: 0, ruine: true })).toBe(1)
    expect(apparent({ level: 3 })).toBe(3)
    // la ruine d'un dieu : le store inscrit déjà le niveau réduit, l'œil doit voir tomber celui d'avant
    expect(apparent({ level: 3, ruine: true, niveauAvant: 3 })).toBe(4)
    // le cœur à zéro est à terre, et n'en sort pas au premier point rendu
    expect(palierVise(etat({ level: 4, hp: 0 }), 'agora')).toBe(4)
    expect(palierVise(etat({ level: 4, hp: 1 }), 'agora', 4)).toBe(4)
    expect(palierVise(etat({ level: 4, hp: structureMax('agora', 4) * 0.2 }), 'agora', 4)).toBe(3)
  })
})

describe('la casse, d’une image à l’autre', () => {
  type Pose = { m: Maillage; coupe: number; chute: number; survol: number; montee: number; boite: number[] }
  /** une scène sans carte graphique : on y compte ce qui part vers elle */
  const monter = (b: Parameters<typeof batir>[0], e: Record<string, unknown>, vies?: Vies) => {
    const objets = new Map<string, Pose>()
    let [poses, eclats] = [0, 0]
    const poser = (k: string, m: Maillage | null) => {
      objets.delete(k)
      if (!m || !m.idx.length) return null
      poses++
      const boite = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
      const f = flottants(m)
      for (let i = 0; i < m.n; i++) for (let q = 0; q < 3; q++) (boite[q] = Math.min(boite[q], f[i * 8 + q])), (boite[q + 3] = Math.max(boite[q + 3], f[i * 8 + q]))
      objets.set(k, { m, coupe: 1e4, chute: 0, survol: 0, montee: 1, boite })
      return objets.get(k)
    }
    const m = {
      poser,
      objet: (k: string) => objets.get(k),
      renommer: (de: string, vers: string) => {
        const o = objets.get(de)
        objets.delete(vers)
        objets.delete(de)
        if (o) objets.set(vers, o)
        return o
      },
    }
    const casse = new Casse({ m, regard: { obstacles: null }, gerbe: (_x: number, _y: number, _z: number, n: number) => (eclats += n), ebouler: () => (eclats += 1000), murs: () => [], vies } as unknown as Prises)
    const s = { buildings: Object.fromEntries(BUILDING_IDS.map((k) => [k, { level: 0 }])), defenses: { acropole: 0 }, colere: { zeus: 0, poseidon: 0, athena: 0, ares: 0 }, battle: null, saison: 'ete' } as unknown as Parameters<Casse['accorder']>[0]
    ;(s.buildings as Record<string, unknown>)[b] = e
    const decors = { [b]: batir(b, apparent(e as never)) }
    poser(b, decors[b].m)
    poses = 0
    let now = 1e6
    const image = (dt = 1 / 60, occupee = false) => {
      now += dt * 1000
      casse.accorder(s, decors, dt, now, new Set(), occupee)
    }
    return { casse, s, e, objets, image, decors, heure: () => now, compte: () => ({ poses, eclats }), raz: () => ([poses, eclats] = [0, 0]) }
  }
  /** la cote la plus haute que l'on voie, tous morceaux confondus */
  const cote = (o: Map<string, Pose>, b: string): number => {
    let h = -99
    for (const k of [b, `ruine-${b}`, `toit-${b}`, `panse-${b}`]) {
      const q = o.get(k)
      if (q && Math.min(q.coupe, q.boite[4]) > (q.chute < 0 ? -50 - q.chute : -99)) h = Math.max(h, Math.min(q.coupe, q.boite[4]))
    }
    return h
  }

  it('recule quand la structure remonte : trois reprises, aucun éclat, rien de reconstruit entre-temps', () => {
    const max = structureMax('forge', 4)
    const v = monter('forge', { level: 4, hp: max * 0.1 })
    for (let i = 0; i < 400 && v.casse.palier('forge') !== 3; i++) v.image()
    expect(v.casse.palier('forge')).toBe(3)
    for (let i = 0; i < 200; i++) v.image()
    v.raz()
    const paliers: number[] = [3]
    let saut = 0
    let avant = cote(v.objets, 'forge')
    // deux minutes de paix, vingt images par seconde, un battement tous les dixièmes
    for (let i = 0; i < 2600; i++) {
      if (i % 2 === 0) v.e.hp = Math.min(max, (v.e.hp as number) + max / 1200)
      v.image(0.05)
      const p = v.casse.palier('forge')
      if (p !== paliers[paliers.length - 1]) paliers.push(p)
      const h = cote(v.objets, 'forge')
      saut = Math.max(saut, avant - h)
      avant = h
    }
    expect(paliers).toEqual([3, 2, 1, 0])
    // trois états neufs, et les étais de chacun : pas un envoi de plus
    expect(v.compte().poses).toBeLessThanOrEqual(6)
    // un peu de plâtre au front de taille, jamais l'averse d'un coup porté
    expect(v.compte().eclats).toBeLessThan(90)
    expect(saut).toBeLessThan(0.4)
    expect([...v.objets.keys()]).toEqual(['forge'])
    expect(v.objets.get('forge')!.m).toBe(v.decors.forge.m)
    expect(v.objets.get('forge')!.coupe).toBe(1e4)
  }, 60_000)

  it('ne bat pas quand la structure hésite autour d’un seuil', () => {
    const max = structureMax('forge', 4)
    const v = monter('forge', { level: 4, hp: max * 0.57 })
    for (let i = 0; i < 600; i++) v.image()
    expect(v.casse.palier('forge')).toBe(2)
    v.raz()
    for (let i = 0; i < 600; i++) {
      v.e.hp = max * (0.58 + 0.04 * Math.sin(i * 0.3))
      v.image()
    }
    expect(v.casse.palier('forge')).toBe(2)
    expect(v.compte().poses).toBe(0)
  }, 60_000)

  it('un dieu jette à terre l’édifice d’avant, et c’est le niveau réduit qui se relève, sans rien qui surgisse', () => {
    const v = monter('temple', { level: 4, hp: structureMax('temple', 4) })
    for (let i = 0; i < 120; i++) v.image()
    // l'heure du dieu approche : la ruine se taille d'avance
    ;(v.s as unknown as { colere: object; gods: object }).colere = { zeus: v.heure() + 70_000, poseidon: 0 }
    ;(v.s as unknown as { gods: object }).gods = { zeus: { relation: -99 } }
    ;(v.s as unknown as { heros: object }).heros = {}
    for (let i = 0; i < 2500; i++) v.image()
    v.raz()
    Object.assign(v.e, { level: 3, ruine: true, niveauAvant: 3, targetLevel: 3, busyUntil: v.heure() + 5000, hp: structureMax('temple', 3) })
    ;(v.s as unknown as { colere: object }).colere = { zeus: 0, poseidon: 0 }
    expect(apparent(v.e as never)).toBe(4)
    v.image()
    expect(v.casse.palier('temple')).toBe(4)
    let [avant, saut, debut] = [cote(v.objets, 'temple'), 0, -1]
    for (let i = 0; i < 299; i++) {
      v.image()
      const h = cote(v.objets, 'temple')
      if (v.casse.releve('temple')) {
        if (debut < 0) debut = i
        saut = Math.max(saut, h - avant)
      }
      avant = h
    }
    // la chute dure 2,1 s ; le relèvement a pris tout le reste, et n'a pas sauté d'étage
    expect(debut).toBeGreaterThan(95)
    expect(debut).toBeLessThan(140)
    expect(saut).toBeLessThan(0.6)
    const f = v.casse.futur('temple', 3)!
    expect(f.m.n).toBe(batir('temple', 3).m.n)
    expect(cote(v.objets, 'temple')).toBeCloseTo(Math.max(...['temple', 'toit-temple'].map((k) => v.objets.get(k)!.boite[4])), 1)
  }, 90_000)

  /** une forge abattue pendant l'assaut, puis l'assaut perdu : le jeu la relève en cinq secondes */
  const vaincu = () => {
    const max = structureMax('forge', 4)
    const v = monter('forge', { level: 4, hp: max * 0.1 })
    const combat = (oui: boolean) => ((v.s as unknown as { battle: unknown }).battle = oui ? { breche: true } : null)
    combat(true)
    for (let i = 0; i < 600; i++) v.image()
    Object.assign(v.e, { level: 0, ruine: true, niveauAvant: 4, hp: 0 })
    for (let i = 0; i < 600; i++) v.image()
    expect(v.casse.palier('forge')).toBe(4)
    combat(false)
    Object.assign(v.e, { targetLevel: 4, busyUntil: v.heure() + 5000 })
    const comptes = () => {
      if ((v.e.busyUntil as number) > v.heure()) return
      v.e.level = 4
      v.e.hp = max
      for (const k of ['ruine', 'niveauAvant', 'targetLevel', 'busyUntil']) delete v.e[k]
    }
    // la première image de paix ne sait pas encore qui a gagné
    v.image()
    /** combien d'images avant que le relèvement commence, et combien il dure */
    const suivre = (occupee: (i: number) => boolean, max: number): [number, number] => {
      let [debut, n] = [-1, 0]
      for (let i = 0; i < max; i++) {
        comptes()
        v.image(1 / 60, occupee(i))
        if (v.casse.releve('forge')) {
          if (debut < 0) debut = i
          n++
          expect(v.casse.sursis('forge')).toBe(true)
        } else if (debut < 0) expect(v.casse.palier('forge')).toBe(4)
      }
      return [debut, n]
    }
    return { v, combat, suivre }
  }

  it('pendant l’assaut, l’édifice se défait à la vie que l’œil a vue, jamais à celle du moteur', () => {
    const vies = new Vies()
    const max = structureMax('forge', 4)
    const v = monter('forge', { level: 4, hp: max }, vies)
    ;(v.s as unknown as { battle: unknown }).battle = { breche: true }
    let vraie = 1
    const passer = (n: number) => {
      for (let i = 0; i < n; i++) {
        vies.dire('bat:forge', vraie)
        v.image()
      }
    }
    passer(60)
    // le moteur l'abat d'un coup ; personne ne l'a encore touché
    vraie = 0
    Object.assign(v.e, { level: 0, ruine: true, niveauAvant: 4, hp: 0 })
    passer(500)
    expect(v.casse.palier('forge')).toBe(0)
    const vus: number[] = []
    for (let i = 0; i < 9; i++) {
      expect(v.casse.impact('bat:', LIEUX.forge.x + 3, 1.2, LIEUX.forge.z, 'lame', v.s)).toBe('bat:forge')
      vies.porter('bat:forge', 0.1)
      passer(200)
      const p = v.casse.palier('forge')
      expect(p).toBe(palierDe(vies.vue('bat:forge')))
      if (p !== vus[vus.length - 1]) vus.push(p)
    }
    expect(vus).toEqual([0, 1, 2, 3])
    // le dernier coup : il craque d'abord, le temps que l'on s'écarte, puis il tombe
    vies.porter('bat:forge')
    passer(30)
    expect(v.casse.palier('forge')).toBe(3)
    expect(v.casse.dangers().length).toBe(1)
    expect(v.casse.tremble('forge')).toBeLessThan(1)
    passer(30)
    expect(v.casse.palier('forge')).toBe(4)
    passer(200)
    expect(v.casse.dangers().length).toBe(0)
    expect([...v.objets.keys()]).toEqual(['ruine-forge'])
  }, 60_000)

  it('l’ennemi dans les rues, la ruine fume ; il part, on la relève en entier', () => {
    const { v, suivre } = vaincu()
    const [debut, n] = suivre((i) => i < 1500, 2100)
    expect(debut).toBeGreaterThanOrEqual(1500)
    expect(debut).toBeLessThan(1510)
    expect(n / 60).toBeGreaterThan(4.8)
    expect(n / 60).toBeLessThan(5.2)
    expect(v.casse.palier('forge')).toBe(0)
    expect(v.objets.get('forge')!.m).toBe(v.decors.forge.m)
    expect([...v.objets.keys()]).toEqual(['forge'])
  }, 60_000)

  it('un occupant qui ne part jamais n’empêche pas de relever', () => {
    const { v, suivre } = vaincu()
    const [debut] = suivre(() => true, 50 * 60 + 60)
    expect(debut / 60).toBeGreaterThan(43)
    expect(debut / 60).toBeLessThan(46)
    expect(v.casse.palier('forge')).toBe(0)
  }, 60_000)

  it('un nouvel assaut presse le relèvement, et l’édifice peut retomber', () => {
    const { v, combat, suivre } = vaincu()
    suivre(() => true, 900)
    combat(true)
    const [debut, n] = suivre(() => false, 300)
    expect(debut).toBeLessThan(5)
    expect(n / 60).toBeLessThan(2.2)
    expect(v.casse.palier('forge')).toBe(0)
    Object.assign(v.e, { level: 0, ruine: true, niveauAvant: 4, hp: 0 })
    for (let i = 0; i < 900; i++) v.image()
    expect(v.casse.palier('forge')).toBe(4)
    expect(v.casse.releve('forge')).toBe(false)
  }, 60_000)

  it('ce que rend l’apprenti est l’ouvrage même, et se déballe par pas de moins de 4 ms', () => {
    const d = batir('temple', 3)
    const r = structuredClone(livrer('temple', 3, 'ete'))
    const c = aussitot(ouvrir('temple', 3, r))
    // chaque pas, au mieux de douze passes : la machine a d'autres soucis
    const pas: number[] = []
    for (let i = 0; i < 12; i++) {
      const g = ouvrir('temple', 3, r)
      for (let k = 0, fini = false; !fini; k++) {
        const t = performance.now()
        fini = !!g.next().done
        pas[k] = Math.min(pas[k] ?? 1e9, performance.now() - t)
      }
    }
    expect(Math.max(...pas)).toBeLessThan(4)
    // et le travail est bien partagé, quelle que soit la machine
    expect(pas.length).toBeGreaterThan(r.decor.m.idx.length / 40001)
    expect(c.decor.m.n).toBe(d.m.n)
    expect(c.decor.m.idx).toEqual(d.m.idx)
    expect(c.decor.taches).toEqual(d.taches)
    expect(c.bois.n).toBeGreaterThan(100)
  })

  it('l’agora tombe avec le cœur, reste à terre un moment, puis se relève avec la réparation', () => {
    const max = structureMax('agora', 4)
    const v = monter('agora', { level: 4, hp: max * 0.2 })
    for (let i = 0; i < 600; i++) v.image()
    v.e.hp = 0
    v.image()
    // le store répare dès le battement suivant
    const vus = new Set<number>()
    for (let i = 0; i < 2700; i++) {
      v.e.hp = Math.min(max, (v.e.hp as number) + max / 2400)
      v.image(0.05)
      vus.add(v.casse.palier('agora'))
    }
    expect([...vus]).toEqual([3, 4, 2, 1, 0].filter((p) => vus.has(p)))
    expect(vus.has(4)).toBe(true)
    expect(v.casse.palier('agora')).toBe(0)
    expect([...v.objets.keys()]).toEqual(['agora'])
  }, 90_000)

  it('les passants fuient ce qui brûle, regardent de loin, et contournent les gravats', () => {
    const r = aussitot(relever('caserne', batir('caserne', 4), 4))
    const o = new Obstacles([aussitot(abimer(r, 4)).m])
    const l = LIEUX.caserne
    const rue: [number, number][] = [[l.x - l.r - 6, l.z], [l.x - 3, l.z + l.r + 1], [l.x + l.r + 6, l.z]]
    const gens: Promeneur[] = [0, 1, 2, 3].map((i) => ({ id: `${i}`, route: rue, i: 0, sens: 1, x: l.x - l.r - 1 + i, z: l.z + 2 + i * 0.7, dec: 0, v: 1, lacet: 0, pause: 0, ex: 0, ez: 0 }))
    const marcher = (dt: number) => {
      for (const p of gens) {
        if ((p.pause -= dt) > 0) continue
        const j = p.i + p.sens
        if (j < 0 || j >= p.route.length) continue
        if (!p.ex) p.ex = 0.01
        const [dx, dz] = [p.route[j][0] + p.ex - p.x, p.route[j][1] + p.ez - p.z]
        const d = Math.hypot(dx, dz)
        if (d < 0.2) p.i = j
        else (p.x += (dx / d) * p.v * dt), (p.z += (dz / d) * p.v * dt)
      }
    }
    const f = new Effroi()
    const vif = { id: 'caserne', x: l.x, z: l.z, r: l.r, vif: l.r + 2.5 }
    for (let i = 0; i < 700; i++) f.ecarter(gens, [vif], [rue], o, 1 / 30), marcher(1 / 30)
    for (const p of gens) expect(Math.hypot(p.x - l.x, p.z - l.z), p.id).toBeGreaterThan(vif.vif)
    for (const p of gens) expect(p.route, p.id).not.toBe(rue)
    // le feu éteint, chacun retrouve la rue, sans jamais marcher sur les gravats
    for (let i = 0; i < 1500 && (i < 900 || gens.some((p) => p.route !== rue)); i++) {
      f.ecarter(gens, [{ ...vif, vif: 0 }], [rue], o, 1 / 30)
      marcher(1 / 30)
      for (const p of gens) expect(passe(o, p.x, p.z), `${p.id}, image ${i}`).toBe(true)
    }
    for (const p of gens) expect(p.route, p.id).toBe(rue)
    const c = chemin(o, l.x - l.r - 2, l.z, (x, z) => Math.hypot(x - l.x, z - l.z - l.r - 2) < 1)!
    expect(c.length).toBeGreaterThan(1)
    for (let i = 1; i < c.length; i++) for (let k = 0; k <= 1; k += 0.1) expect(passe(o, c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k)).toBe(true)
  }, 30_000)
})
