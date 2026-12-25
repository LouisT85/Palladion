import { beforeEach, describe, expect, it } from 'vitest'
import type { Fighter } from '../game/types'
import { Barres, choisirJauges, ENTRE_ECLATS, FS_BARRES, jaugesChoisies, MONTRE_DEFAUT, PRES_DU_CHEF, VS_BARRES, type Source } from './barres'
import { perspective, produit, regarder, type V3 } from './maths'
import moteur from './moteur.ts?raw'
import { enEntiers } from './precision'
import { Vies, type Vivant } from './vies'

/*
 * LES JAUGES DE VIE. Une bataille de papier, vue par la caméra du jeu : on lit dans le tableau
 * que reçoit la carte ce qui sera dessiné, et où.
 */
const FOV = 0.68
const [L, H] = [780, 360]
const PLACES = 12
type Homme = Vivant & { f: Fighter }

const homme = (id: string, camp: Vivant['camp'], x: number, z: number, plus: Partial<Fighter> = {}): Homme => ({
  id, camp, type: String(plus.type ?? 'guerrier'), heros: plus.heros, x, y: 0, z, haut: 1.3, mort: false,
  f: { id, camp, type: 'guerrier', hp: 40, maxHp: 40, atk: 1, x: 0, y: 0, tx: 0, ty: 0, speed: 1, etat: 'marche', nextHit: 0, seed: 0, ...plus },
})

function scene(hommes: Homme[], oeil: V3 = [0, 9, 26], cible: V3 = [0, 0, 0]) {
  const vies = new Vies()
  const viesOuvrages = new Vies()
  const source: Source = { *vivants() { yield* hommes }, vies, viesOuvrages, qui: (id) => hommes.find((h) => h.id === id)?.f }
  const b = new Barres(null, source)
  b.l = L
  b.h = H
  b.dt = 1 / 60
  b.actif = true
  b.nous = 'defense'
  b.secteurs = [{ angle: 0 }]
  for (const h of hommes) vies.dire(h.id, h.f.hp / h.f.maxHp)
  const cam = { oeil, cible }
  const image = (n = 1, cache: (b: readonly number[]) => boolean = () => false) => {
    for (let i = 0; i < n; i++) {
      vies.avancer(b.dt)
      viesOuvrages.avancer(b.dt)
      b.composer(produit(perspective(FOV, L / H, 0.25, 1400), regarder(cam.oeil, cam.cible)), FOV, cache as never)
    }
    return lire(b)
  }
  return { b, vies, viesOuvrages, cam, image }
}
const lire = (b: Barres) =>
  Array.from({ length: b.n }, (_, i) => {
    const q = b.d.subarray(i * PLACES, i * PLACES + PLACES)
    return { x: q[0], y: q[1], l: q[2], h: q[3], part: q[4], traine: q[5], eclat: q[6], a: q[7], forme: q[11] }
  })
const barres = (l: ReturnType<typeof lire>) => l.filter((q) => q.forme < 3 && q.a > 0.5)
const pastilles = (l: ReturnType<typeof lire>) => l.filter((q) => q.forme === 3 && q.a > 0.5)

beforeEach(() => choisirJauges('toutes'))

describe('le réglage', () => {
  it('se retient d’une visite à l’autre', () => {
    choisirJauges('blesses')
    expect(jaugesChoisies()).toBe('blesses')
    expect(localStorage.getItem('palladion-jauges')).toBe('blesses')
    expect(['toutes', 'blesses', 'aucune']).toContain(MONTRE_DEFAUT)
  })
  it('toutes : l’indemne n’a qu’un point, l’homme aux prises une barre', () => {
    const { image } = scene([homme('a', 'attaque', -3, 0), homme('b', 'attaque', 3, 0, { etat: 'melee', cibleId: 'x' })])
    const l = barres(image(60)).sort((p, q) => p.x - q.x)
    expect(l).toHaveLength(2)
    expect(l[0].l).toBeCloseTo(l[0].h, 1)
    expect(l[1].l).toBeGreaterThan(l[1].h * 3)
  })
  it('dans la mêlée mais sans adversaire, l’indemne se tait encore', () => {
    const { image } = scene([homme('a', 'attaque', 0, 0, { etat: 'melee' })])
    const [q] = barres(image(60))
    expect(q.l).toBeCloseTo(q.h, 1)
  })
  it('blessés seulement : l’indemne n’a rien, même aux prises', () => {
    choisirJauges('blesses')
    const { image } = scene([homme('a', 'attaque', -3, 0, { etat: 'melee', cibleId: 'x' }), homme('b', 'attaque', 3, 0, { hp: 20 })])
    const l = barres(image(60))
    expect(l).toHaveLength(1)
    expect(l[0].part).toBeCloseTo(0.5, 2)
  })
  it('aucune : rien, ni homme, ni troupe, ni mur ; et l’on peut encore toucher un homme', () => {
    choisirJauges('aucune')
    const { b, image } = scene([homme('a', 'attaque', 0, 0, { hp: 20 })])
    for (let i = 0; i < 30; i++) {
      b.ouvrage('pan:0', 6, 3, 0, true, true, 'mur')
      image()
    }
    expect(b.n).toBe(0)
    const j = b.jauge('a')!
    expect(b.designer(j.sx, j.sy + 20)).toBe('a')
  })
  it('hors du combat, tout s’efface, et rien ne reste en mémoire', () => {
    const { b, image } = scene([homme('a', 'attaque', 0, 0, { hp: 20 })])
    expect(barres(image(60))).toHaveLength(1)
    b.actif = false
    ;(b.source as { vivants: () => Iterable<Vivant> }).vivants = () => []
    expect(image(120)).toHaveLength(0)
    expect(b.jauge('a')).toBeUndefined()
  })
})

describe('la place des jauges', () => {
  it('au-dessus du casque, au milieu de l’homme', () => {
    const { b, image } = scene([homme('a', 'defense', 2, 1, { hp: 20 })])
    const [q] = barres(image(60))
    const j = b.jauge('a')!
    expect(q.x).toBeCloseTo(j.sx, 1)
    expect(q.y).toBeLessThan(j.sy)
    expect(q.y).toBeGreaterThan(j.sy - 6)
  })
  it('vingt hommes serrés : aucune barre n’en couvre une autre', () => {
    const foule = Array.from({ length: 20 }, (_, i) => homme(`h${i}`, i % 2 ? 'attaque' : 'defense', (i % 10) * 0.5 - 2.5, Math.floor(i / 10) * 0.6, { hp: 30, etat: 'melee', cibleId: 'x' }))
    const { image } = scene(foule, [0, 7, 14])
    const l = barres(image(120))
    expect(l.length).toBeGreaterThan(9)
    for (const [i, p] of l.entries()) for (const q of l.slice(i + 1)) expect(Math.abs(p.x - q.x) < (p.l + q.l) / 2 - 0.5 && Math.abs(p.y - q.y) < (p.h + q.h) / 2 - 0.5, `${p.x},${p.y} et ${q.x},${q.y}`).toBe(false)
  })
  it('serrées ou non, elles ne changent pas d’étage à chaque image', () => {
    const foule = Array.from({ length: 16 }, (_, i) => homme(`h${i}`, 'attaque', (i % 8) * 0.45, Math.floor(i / 8) * 0.5, { hp: 30, etat: 'melee', cibleId: 'x' }))
    const { b, image, cam } = scene(foule, [0, 7, 14])
    image(90)
    const avant = foule.map((h) => b.jauge(h.id)!.etage)
    let changes = 0
    for (let k = 0; k < 30; k++) {
      // la caméra respire à peine
      cam.oeil = [Math.sin(k) * 0.01, 7, 14]
      image()
      foule.forEach((h, i) => {
        if (b.jauge(h.id)!.etage !== avant[i]) changes++
        avant[i] = b.jauge(h.id)!.etage
      })
    }
    expect(changes).toBeLessThan(6)
  })
  it('derrière le chef, seulement les plus proches', () => {
    const foule = Array.from({ length: 40 }, (_, i) => homme(`h${i}`, 'attaque', (i % 10) * 1.6 - 7, -Math.floor(i / 10) * 2, { hp: 20 }))
    const { b, image } = scene(foule, [0, 3, 12], [0, 1, 0])
    b.pied = true
    expect(barres(image(90)).length).toBeLessThanOrEqual(PRES_DU_CHEF)
  })
  it('ce qu’un mur couvre ne se montre pas', () => {
    const { image } = scene([homme('a', 'attaque', -3, 0, { hp: 20 }), homme('b', 'attaque', 3, 0, { hp: 20 })])
    const l = barres(image(60, (b) => b[0] < 0))
    expect(l).toHaveLength(1)
    expect(l[0].x).toBeGreaterThan(L / 2)
  })
  it('un mur trop haut pour l’image garde sa jauge sous le bandeau', () => {
    const { b, image } = scene([], [0, 3, 12], [0, 1, 0])
    b.marge = 46
    let l: ReturnType<typeof lire> = []
    for (let i = 0; i < 60; i++) {
      b.ouvrage('bat:donjon', 0, 7.5, 0, false, true, 'coeur')
      l = image()
    }
    expect(barres(l)[0].y).toBeGreaterThanOrEqual(46)
  })
})

describe('de loin', () => {
  const troupe = () => [
    ...Array.from({ length: 9 }, (_, i) => homme(`g${i}`, 'attaque', i - 4, 0, { etat: 'melee', cibleId: 'x', secteur: 0 })),
    ...Array.from({ length: 5 }, (_, i) => homme(`p${i}`, 'attaque', i - 2, 4, { type: 'pillard', etat: 'melee', cibleId: 'x', secteur: 0 })),
    homme('seul', 'attaque', 8, 8, { type: 'mercenaire', hp: 20, secteur: 0 }),
  ]
  it('une jauge par arme, avec son compte ; l’homme seul garde la sienne', () => {
    const { b, image } = scene(troupe(), [0, 60, 90])
    const l = image(90)
    expect(pastilles(l)).toHaveLength(2)
    expect(b.troupe('attaque/guerrier/0')!.nb).toBe(9)
    // deux barres dans les pastilles, et celle du mercenaire
    expect(barres(l)).toHaveLength(3)
  })
  it('une troupe intacte que rien ne touche se tait : son signe et son compte, sans barre ; elle s’ouvre au premier coup', () => {
    const l = Array.from({ length: 6 }, (_, i) => homme(`h${i}`, 'defense', i - 3, 0, { type: 'hoplite' }))
    const { b, vies, image } = scene(l, [0, 60, 90])
    const [etroite] = pastilles(image(60))
    expect(barres(image())).toHaveLength(0)
    vies.dire('h2', 0.5)
    vies.porter('h2')
    const suite = Array.from({ length: 40 }, () => (image(), b.troupe('defense/hoplite/0')!.l))
    suite.forEach((v, i) => i && expect(v - suite[i - 1]).toBeLessThan(5))
    expect(pastilles(image(20))[0].l).toBeGreaterThan(etroite.l * 1.8)
    expect(barres(image())).toHaveLength(1)
  })
  it('sa pastille se tient sur le gros des hommes, non au milieu des égarés', () => {
    const gros = Array.from({ length: 8 }, (_, i) => homme(`g${i}`, 'attaque', 33 + (i % 4), Math.floor(i / 4), { secteur: 0 }))
    const epars = [homme('x', 'attaque', -30, 5, { secteur: 0 }), homme('y', 'attaque', 0, -32, { secteur: 0 }), homme('z', 'attaque', 0, 33, { secteur: 0 })]
    const { b, image } = scene([...gros, ...epars], [40, 60, 90], [20, 0, 0])
    image(120)
    expect(Math.hypot(b.troupe('attaque/guerrier/0')!.x - 34.5, b.troupe('attaque/guerrier/0')!.z)).toBeLessThan(2)
  })
  it('la jauge d’une troupe compte aussi ceux qui sont tombés', () => {
    const l = troupe()
    const { b, image } = scene(l, [0, 60, 90])
    image(60)
    for (const h of l.slice(0, 3)) h.mort = true
    image(60)
    expect(b.troupe('attaque/guerrier/0')!.nb).toBe(6)
    expect(b.troupe('attaque/guerrier/0')!.part).toBeCloseTo(6 / 9, 2)
  })
  it('en approchant, les barres en sortent sans saut : jamais plus de quelques pixels par image', () => {
    const { b, image, cam } = scene(troupe(), [0, 60, 90])
    image(90)
    const ici = () => Array.from({ length: 9 }, (_, i) => b.jauge(`g${i}`)!).map((j) => [j.dx, j.dy, j.a * j.depli])
    let avant = ici()
    let pire = 0
    for (let k = 0; k <= 120; k++) {
      const u = 1 - (k / 120) * 0.82
      cam.oeil = [0, 60 * u, 90 * u]
      image()
      const l = ici()
      l.forEach((q, i) => {
        if (q[2] > 0.05 && avant[i][2] > 0.05) pire = Math.max(pire, Math.hypot(q[0] - avant[i][0], q[1] - avant[i][1]))
        expect(Math.abs(q[2] - avant[i][2])).toBeLessThan(0.2)
      })
      avant = l
    }
    expect(pire).toBeLessThan(9)
    const l = image(60)
    expect(pastilles(l)).toHaveLength(0)
    expect(barres(l).length).toBeGreaterThan(12)
  })
  it('sept troupes au même endroit : aucune pastille n’en couvre une autre', () => {
    const armes = ['guerrier', 'pillard', 'mercenaire', 'archer', 'hoplite', 'lancier', 'frondeur'] as const
    const { b, image } = scene(armes.flatMap((type, k) => Array.from({ length: 3 }, (_, i) => homme(`${type}${i}`, k % 2 ? 'attaque' : 'defense', i + k * 0.1, k * 0.2, { type, hp: 20 }))), [0, 60, 90])
    for (let i = 0; i < 120; i++) {
      b.ouvrage('pan:0', 0, 1, 0, true, true, 'mur')
      image()
    }
    const l = pastilles(lire(b))
    expect(l).toHaveLength(8)
    for (const [i, p] of l.entries()) for (const q of l.slice(i + 1)) expect(Math.abs(p.x - q.x) < (p.l + q.l) / 2 - 0.5 && Math.abs(p.y - q.y) < (p.h + q.h) / 2 - 0.5, `${p.x},${p.y} et ${q.x},${q.y}`).toBe(false)
  })
  it('une troupe entière derrière un mur se tait aussi', () => {
    const { image } = scene(troupe(), [0, 60, 90])
    // seul le mercenaire est de ce côté-ci
    expect(pastilles(image(90, (b) => b[0] < 7))).toHaveLength(0)
    expect(barres(image(90, (b) => b[0] < 7))).toHaveLength(1)
  })
  it('toucher la pastille désigne la troupe', () => {
    const { b, image } = scene(troupe(), [0, 60, 90])
    image(90)
    const g = b.troupe('attaque/guerrier/0')!
    expect(b.designer(g.px, g.py - g.leve)).toBe('troupe:attaque/guerrier/0')
  })
})

describe('le coup', () => {
  it('la barre baisse quand il porte, et sa traîne reste un instant', () => {
    const { vies, image } = scene([homme('a', 'attaque', 0, 0, { etat: 'melee', cibleId: 'x' })])
    image(30)
    vies.dire('a', 0.4)
    expect(barres(image(2))[0].part).toBeCloseTo(1, 2)
    vies.porter('a')
    const [q] = barres(image(2))
    expect(q.part).toBeCloseTo(0.4, 2)
    expect(q.traine).toBeCloseTo(1, 2)
    expect(barres(image(150))[0].traine).toBeCloseTo(0.4, 2)
  })
  it('trois éclats par seconde au plus, tous ensemble', () => {
    const foule = Array.from({ length: 30 }, (_, i) => homme(`h${i}`, 'attaque', (i % 10) * 1.3 - 6, Math.floor(i / 10) * 2, { etat: 'melee', cibleId: 'x' }))
    const { b, vies, image } = scene(foule)
    let eclats = 0
    const avant = foule.map(() => 0)
    for (let k = 0; k < 240; k++) {
      vies.dire(`h${k % 30}`, 0.9 - (k / 240) * 0.5)
      vies.porter(`h${k % 30}`)
      image()
      foule.forEach((h, i) => {
        const e = b.jauge(h.id)!.eclat
        if (e > avant[i]) eclats++
        avant[i] = e
      })
    }
    expect(eclats).toBeGreaterThan(6)
    expect(eclats).toBeLessThanOrEqual(Math.ceil(4 / ENTRE_ECLATS) + 1)
  })
  it('qui tombe perd sa jauge doucement', () => {
    const l = [homme('a', 'attaque', 0, 0, { hp: 20, etat: 'melee' })]
    const { image, vies } = scene(l)
    image(60)
    l[0].mort = true
    vies.dire('a', 0)
    vies.porter('a')
    expect(barres(image(5))).toHaveLength(1)
    expect(image(180)).toHaveLength(0)
  })
})

describe('la carte graphique', () => {
  it('soixante hommes, quatre troupes, un mur : un seul dessin, et rien de neuf en mémoire', () => {
    const foule = Array.from({ length: 60 }, (_, i) => homme(`h${i}`, i % 2 ? 'attaque' : 'defense', (i % 12) * 1.5 - 9, Math.floor(i / 12) * 2, { hp: 25, etat: 'melee' }))
    const { b, image } = scene(foule)
    for (let i = 0; i < 90; i++) {
      b.ouvrage('pan:0', 6, 3, 0, true, true, 'mur')
      image()
    }
    const appels: string[] = []
    const gl = new Proxy({}, { get: (_, k) => (typeof k === 'string' && k === k.toUpperCase() ? 1 : (...a: unknown[]) => void appels.push(`${String(k)}/${a.length}`)) }) as unknown as WebGL2RenderingContext
    ;(b as unknown as { gl: WebGL2RenderingContext }).gl = gl
    const { d } = b
    b.dessiner({ p: {} as WebGLProgram, u: {} }, 2340)
    expect(appels.filter((k) => k.startsWith('draw'))).toEqual(['drawArraysInstanced/4'])
    image(30)
    expect(b.d).toBe(d)
  })
  it('les deux programmes passent par le moteur, sur des entiers de 32 bits', () => {
    for (const src of [VS_BARRES, FS_BARRES]) expect(enEntiers(src).startsWith('#version 300 es\nprecision highp int;\n')).toBe(true)
    expect(moteur).toContain("P('barres', VS_BARRES, FS_BARRES)")
    // une seule planche, lue une seule fois, avant toute branche
    expect(FS_BARRES.match(/texture\(/g)).toHaveLength(1)
    expect(FS_BARRES.indexOf('texture(')).toBeLessThan(FS_BARRES.indexOf('if('))
  })
})
