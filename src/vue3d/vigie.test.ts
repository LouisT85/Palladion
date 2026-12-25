import { describe, expect, it, vi } from 'vitest'
import type { BattleState } from '../game/types'
import { tracer } from './cite/murs'
import { assautRetenu, retenirAssaut } from './doigts'
import type { V3 } from './maths'
import { Regard } from './regard'
import { R_MUR } from './terrain'
import { APRES, cadresDe, duFront, lire, replier, Vigie } from './vigie'

const DT = 1 / 30
const deg = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** dix assaillants à `v` pas du mur, devant le front `i` ; on les avance à la main */
function assaut(angles = [0]) {
  const places = new Map<string, V3>()
  const fighters = angles.flatMap((_, i) => Array.from({ length: 10 }, (_, k) => ({ id: `${i}-${k}`, camp: 'attaque', secteur: i, etat: 'marche', type: 'pillard', hp: 10, maxHp: 10 })))
  const b = { phase: 'approche', secteurs: angles.map((angle, i) => ({ nom: `front ${i}`, angle, hp: 100, max: 100, breche: false })), fighters, champion: null, effects: [], startedAt: 1 } as unknown as BattleState
  const mettre = (i: number, v: number) => fighters.forEach((f, k) => f.secteur === i && places.set(f.id, duFront(angles[i], (k % 10) - 4.5, v + (k % 3), 0)))
  angles.forEach((_, i) => mettre(i, 40))
  return { b, mettre, ou: (id: string) => places.get(id) ?? null }
}
function cite(n: number, tours = 0) {
  const r = new Regard()
  r.ronde = n ? tracer(n, tours, []) : null
  r.mur = n > 0
  r.douve = n >= 3
  const v = new Vigie(r)
  r.prise = () => v.lacher()
  return { r, v }
}
/** la porte s'effondre : la ronde est retaillée, et le chef reposé sur ce qui tient, comme le fait la scène */
function rompre(r: Regard, b: BattleState, n: number) {
  b.secteurs[0].breche = true
  if (!n) return
  r.ronde = tracer(n, 0, [0])
  const a = replier(r.ronde, Math.atan2(r.pz, r.px))
  r.placer(Math.cos(a) * R_MUR, Math.sin(a) * R_MUR, r.corps, true)
}
/** l'alarme, puis le poste, comme le fait la vue */
function monter(n: number, a = assaut(), depuis: 'survol' | 'pied' = 'survol') {
  const { r, v } = cite(n)
  r.changer(depuis)
  if (depuis === 'pied') r.placer(4, 9)
  r.camera(DT, 2.1)
  v.sonner('muraille')
  const deja = r.mode === 'pied'
  r.changer('pied')
  v.prendre(a.b, a.ou, deja)
  const jouer = (s: number) => {
    let c = r.camera(0, 2.1)
    for (let t = 0; t < s; t += DT) {
      v.image(a.b, DT, a.ou)
      c = r.camera(DT, 2.1)
    }
    return c
  }
  return { ...a, r, v, jouer }
}
const devant = (c: { oeil: V3; cible: V3 }) => {
  const d = [c.cible[0] - c.oeil[0], c.cible[1] - c.oeil[1], c.cible[2] - c.oeil[2]]
  const l = Math.hypot(...d)
  return d.map((x) => x / l) as V3
}
const angleVers = (c: { oeil: V3; cible: V3 }, p: V3) => {
  const d = devant(c)
  const q = devant({ oeil: c.oeil, cible: p })
  return Math.acos(Math.min(1, d[0] * q[0] + d[1] * q[1] + d[2] * q[2]))
}

describe('le chef à son poste', () => {
  for (const n of [0, 1, 2, 3, 4])
    it(`niveau ${n} : derrière lui, l’ennemi au milieu de l’image, l’œil hors de la pierre, de l’approche à la brèche`, () => {
      const { r, v, b, ou, mettre, jouer } = monter(n)
      const juger = (quand: string) => {
        const c = jouer(6)
        expect(v.tient, quand).toBe(true)
        expect(r.arrete(...c.oeil), `${quand} : l’œil dans un mur`).toBe(false)
        const l = lire(b, 0, ou)
        // une demi-hauteur d'image fait 0,37 à 0,47 radian
        expect(angleVers(c, duFront(0, l.u, l.v, 0.8)), `${quand} : l’ennemi hors du cadre`).toBeLessThan(0.42)
        // le chef est devant l'œil, et dans l'image
        expect(angleVers(c, [r.px, r.py + 1, r.pz]), `${quand} : le chef hors du cadre`).toBeLessThan(0.95)
      }
      juger('au loin')
      expect(v.moment).toBe('loin')
      if (n >= 2) expect(r.guet?.sorte).toBe('porte')
      expect(Math.abs(Math.atan2(r.pz, r.px))).toBeLessThan(0.25)
      mettre(0, 2)
      juger('au pied du mur')
      if (n) expect(v.moment).toBe('mur')
      if (!n) return
      b.secteurs[0].breche = true
      r.ronde = tracer(n, 0, [0])
      mettre(0, -5)
      juger('dans la cour')
      expect(v.moment).toBe('cour')
      // la brèche s'est ouverte à côté de lui, pas sous lui
      expect(r.perche).toBe(true)
      expect(r.py).toBeCloseTo(r.ronde.h, 1)
    })

  it('le vol est court, continu, et passe par-dessus les tours', () => {
    const { r, v, b, ou } = monter(4, assaut(), 'pied')
    let avant = r.camera(0, 2.1)
    let n = 0
    while (r.enVol && n++ < 200) {
      v.image(b, DT, ou)
      const c = r.camera(DT, 2.1)
      expect(Math.hypot(...[0, 1, 2].map((i) => c.oeil[i] - avant.oeil[i]))).toBeLessThan(3)
      // la tête tourne, elle ne bascule jamais d'un coup
      expect(Math.acos(Math.min(1, devant(c).reduce((s, x, i) => s + x * devant(avant)[i], 0)))).toBeLessThan(0.25)
      avant = c
    }
    expect(n * DT).toBeGreaterThan(0.9)
    expect(n * DT).toBeLessThan(2.6)
  })

  for (const n of [0, 1, 2, 3, 4])
    it(`niveau ${n} : s’ils vont au fond de la ville, on les suit par-dessus l’épaule du chef`, () => {
      const { r, v, b, ou, mettre, jouer } = monter(n)
      rompre(r, b, n)
      mettre(0, -4)
      jouer(6)
      expect(v.moment).toBe('cour')
      const ici = [r.px, r.pz]
      for (const p of [-19, -30]) {
        mettre(0, p)
        const c = jouer(7)
        expect(v.moment).toBe('fond')
        expect(r.arrete(...c.oeil)).toBe(false)
        const l = lire(b, 0, ou)
        expect(angleVers(c, duFront(0, l.u, l.v, 0.8)), `à ${p}`).toBeLessThan(0.25)
        // au téléphone, un homme fait au moins trente points de haut ; et le chef reste au premier plan
        const q = duFront(0, l.u, l.v, 0)
        const loin = Math.hypot(q[0] - c.oeil[0], q[1] - c.oeil[1], q[2] - c.oeil[2])
        expect((360 * 1.8) / loin / (2 * Math.tan(c.fov / 2)), `à ${p}`).toBeGreaterThan(30)
        expect(angleVers(c, [r.px, r.py + 1.5, r.pz])).toBeLessThan(0.45)
      }
      // sur le mur, il n'a pas changé de côté pour autant
      if (n) expect(Math.hypot(r.px - ici[0], r.pz - ici[1])).toBeLessThan(3)
    })

  it('des maisons les cachent : l’œil passe au-dessus des toits, tout près, et revient au chef dès qu’il fait un pas', () => {
    const { r, v, b, ou, mettre, jouer } = monter(3)
    rompre(r, b, 3)
    mettre(0, -4)
    jouer(5)
    // un anneau de maisons autour de la place où ils pillent
    const place = duFront(0, 0, -23, 0)
    const dans = (x: number, z: number) => Math.hypot(x - place[0], z - place[2])
    r.arrete = (x, y, z) => y < 4.6 && dans(x, z) > 6.5 && dans(x, z) < 9.5
    mettre(0, -24)
    const avant = r.camera(0, 2.1)
    let [p, pas] = [avant, 0]
    for (let t = 0; t < 6; t += DT) {
      v.image(b, DT, ou)
      const c = r.camera(DT, 2.1)
      pas = Math.max(pas, Math.hypot(...[0, 1, 2].map((i) => c.oeil[i] - p.oeil[i])))
      p = c
    }
    // un vol, pas une coupe
    expect(pas).toBeLessThan(1.2)
    const l = lire(b, 0, ou)
    const q = duFront(0, l.u, l.v, 0.8)
    expect(Math.hypot(p.oeil[0] - q[0], p.oeil[2] - q[2])).toBeLessThan(12)
    expect(angleVers(p, q)).toBeLessThan(0.12)
    for (let i = 1; i < 40; i++) expect(r.arrete(...([0, 1, 2].map((k) => p.oeil[k] + ((q[k] - p.oeil[k]) * i) / 40) as V3))).toBe(false)
    r.pouce = [0, -1, false]
    r.camera(DT, 2.1)
    r.pouce = [0, 0, false]
    expect(v.tient).toBe(false)
    const c = jouer(3)
    expect(Math.hypot(c.oeil[0] - r.px, c.oeil[2] - r.pz)).toBeLessThan(5)
  })
  it('entrés, ils se séparent : on regarde la bande la plus serrée, et l’on ne saute pas de l’une à l’autre', () => {
    const { b, ou } = assaut()
    const l = b.fighters.map((f) => ou(f.id)!)
    const poser = (i: number, u: number, v: number) => Object.assign(l[i], duFront(0, u, v, 0))
    // six devant la forge, quatre devant la caserne, de l'autre côté de la rue
    for (let i = 0; i < 10; i++) i < 6 ? poser(i, -20 + (i % 3), -15 + (i % 2)) : poser(i, 24 + (i % 2), -16 + (i % 2))
    const q = lire(b, 0, ou)
    expect(Math.hypot(q.u + 19, q.v + 14.5)).toBeLessThan(2)
    // un homme passe de l'autre côté : cinq contre cinq, on reste où l'on était ; à sept contre trois, on change
    poser(5, 24, -15)
    expect(lire(b, 0, ou, q.chef).u).toBeLessThan(0)
    poser(4, 25, -15)
    poser(3, 24, -14)
    expect(lire(b, 0, ou, q.chef).u).toBeGreaterThan(0)
  })

  it('le mur relevé et la cour vide, on se remet à regarder dehors', () => {
    const { v, b, mettre, jouer } = monter(3)
    b.secteurs[0].breche = true
    mettre(0, -4)
    jouer(2)
    expect(v.moment).toBe('cour')
    b.secteurs[0].breche = false
    mettre(0, 5)
    jouer(5)
    expect(v.moment).toBe('mur')
  })
})

describe('la main du joueur', () => {
  it('tourner la tête ne déplace pas l’image d’un pas, et la vigie ne revient pas d’elle-même', () => {
    const { r, v, jouer } = monter(3)
    const avant = jouer(5)
    r.tourner(1, 0)
    const c = r.camera(DT, 2.1)
    expect(Math.hypot(...[0, 1, 2].map((i) => c.oeil[i] - avant.oeil[i]))).toBeLessThan(0.02)
    expect(angleVers(c, avant.cible)).toBeLessThan(0.02)
    expect(v.tient).toBe(false)
    r.tourner(300, 0)
    const tourne = jouer(1)
    expect(angleVers(tourne, avant.cible)).toBeGreaterThan(0.6)
    expect(angleVers(jouer(12), tourne.cible)).toBeLessThan(0.05)
  })
  it('le stick ramène la caméra dans le dos du chef, dans le même cap', () => {
    const { r, v, jouer } = monter(3)
    const avant = devant(jouer(5))
    r.pouce = [0, -1, false]
    r.camera(DT, 2.1)
    expect(r.plan).toBeNull()
    expect(v.tient).toBe(false)
    expect(Math.cos(r.plac - Math.atan2(avant[0], -avant[2]))).toBeGreaterThan(0.98)
    r.pouce = [0, 0, false]
    const c = jouer(2)
    expect(Math.hypot(c.oeil[0] - r.px, c.oeil[2] - r.pz)).toBeLessThan(4.5)
  })
  it('un bouton rend le point de vue, sans bousculer le chef qui n’a pas bougé', () => {
    const { r, v, b, ou, jouer } = monter(3)
    const avant = jouer(5)
    r.tourner(300, 40)
    jouer(1)
    const [x, z] = [r.px, r.pz]
    v.prendre(b, ou, true, 0)
    const c = jouer(4)
    expect([r.px, r.pz]).toEqual([x, z])
    expect(v.fantome).toBeNull()
    expect(Math.hypot(...[0, 1, 2].map((i) => c.oeil[i] - avant.oeil[i]))).toBeLessThan(0.2)
  })
  it('pincer resserre le champ sans quitter le poste', () => {
    const { r, jouer } = monter(3)
    const f = jouer(5).fov
    r.zoomer(0.6)
    expect(jouer(1).fov).toBeLessThan(f * 0.75)
    expect(r.plan).not.toBeNull()
  })
})

describe('un autre front', () => {
  it('le chef y court par la ronde, la caméra dans son dos, puis la vue s’y installe', () => {
    const a = assaut([0, 1.5])
    const { r, v, jouer } = monter(3, a)
    a.mettre(0, 2)
    a.mettre(1, 2)
    jouer(8)
    r.itineraire = null
    v.courir(a.b, a.ou, 1)
    expect(r.plan).toBeNull()
    jouer(2)
    expect(r.perche).toBe(true)
    const c = jouer(12)
    expect(v.front).toBe(1)
    expect(v.tient).toBe(true)
    expect(Math.abs(deg(Math.atan2(r.pz, r.px) - 1.5))).toBeLessThan(0.3)
    expect(angleVers(c, duFront(1.5, 0, 3, 0.8))).toBeLessThan(0.35)
  })
  it('le joueur qui l’arrête en route garde la main', () => {
    const a = assaut([0, 1.5])
    const { r, v, jouer } = monter(1, a)
    jouer(3)
    v.courir(a.b, a.ou, 1)
    jouer(1.5)
    r.pouce = [0, 1, false]
    jouer(0.2)
    r.pouce = [0, 0, false]
    jouer(2)
    expect(v.tient).toBe(false)
    expect(r.plan).toBeNull()
  })
  it('si une brèche barre la ronde, le temps du fondu ne fait pas perdre la vue', () => {
    const a = assaut([0, 1.5])
    const { r, v, jouer } = monter(3, a)
    a.mettre(1, 2)
    jouer(3)
    // plus aucun chemin : le fondu le dépose là-bas un tiers de seconde plus tard
    let va: (() => void) | null = null
    r.fondre = (d) => void (va = () => r.deposer(d))
    r.aller = (d) => {
      r.arreter()
      r.fondre!(d, false)
    }
    v.courir(a.b, a.ou, 1)
    jouer(0.34)
    va!()
    jouer(3)
    expect(v.tient).toBe(true)
    expect(r.plan).not.toBeNull()
    expect(Math.abs(deg(Math.atan2(r.pz, r.px) - 1.5))).toBeLessThan(0.3)
  })
  it('une brèche qui refait la ronde sous ses pas ne l’arrête pas en route, ni la fois d’après', () => {
    const a = assaut([0, 1.5, -1.5])
    const { r, v, jouer } = monter(3, a)
    for (const i of [0, 1, 2]) a.mettre(i, 2)
    jouer(8)
    v.courir(a.b, a.ou, 1)
    jouer(2)
    // la scène repose le chef là où il est : son chemin est perdu
    r.placer(r.px, r.pz, r.corps, true)
    expect(r.enMarche).toBe(false)
    jouer(12)
    expect(v.tient).toBe(true)
    expect(r.plan).not.toBeNull()
    expect(Math.abs(deg(Math.atan2(r.pz, r.px) - 1.5))).toBeLessThan(0.3)
    // toute route coupée, et personne pour fermer les yeux : l'œil y va d'un trait
    r.aller = () => r.arreter()
    v.courir(a.b, a.ou, 2)
    jouer(7)
    expect(v.tient).toBe(true)
    expect(v.front).toBe(2)
    expect(Math.abs(deg(Math.atan2(r.pz, r.px) + 1.5))).toBeLessThan(0.3)
  })
  it('sa tour a disparu : il ne cherche pas sans fin à en descendre', () => {
    const { r, jouer } = monter(3)
    jouer(3)
    expect(r.guet).not.toBeNull()
    r.ronde = tracer(3, 0, [0])
    r.aller({ x: Math.cos(0.6) * R_MUR, z: Math.sin(0.6) * R_MUR, ronde: true })
    r.camera(DT, 2.1)
    expect(r.guet).toBeNull()
  })
  it('de sa tour, il ne refait pas l’escalier : il part du pied, dans le sens de la course', () => {
    for (const angle of [1.5, -1.5]) {
      const a = assaut([0, angle])
      const { r, v, jouer } = monter(3, a)
      jouer(4)
      expect(r.guet).not.toBeNull()
      v.courir(a.b, a.ou, 1)
      expect(r.guet).toBeNull()
      expect(r.trajet).toBeNull()
      expect(r.perche).toBe(true)
      expect(v.fantome).not.toBeNull()
      const depart = Math.atan2(r.pz, r.px)
      const c = jouer(3)
      expect((deg(Math.atan2(r.pz, r.px)) - depart) * angle).toBeGreaterThan(0.2)
      expect(r.arrete(...c.oeil)).toBe(false)
      // la caméra regarde où il va
      const [x, , z] = devant(c)
      const la = deg(Math.atan2(r.pz, r.px))
      expect((-Math.sin(la) * x + Math.cos(la) * z) * Math.sign(angle)).toBeGreaterThan(0.5)
      expect(v.fantome).toBeNull()
    }
  })
  it('la route est trop longue : passé neuf secondes, l’œil y va d’un trait', () => {
    const a = assaut([0, 1.5])
    const { r, v, jouer } = monter(3, a)
    a.mettre(1, 2)
    jouer(3)
    // il court toujours, et n'approche pas
    r.aller = () => void (r.dest = { x: 0, z: 0 })
    v.courir(a.b, a.ou, 1)
    jouer(8)
    expect(v.route).toBe(true)
    jouer(4)
    expect([v.route, v.tient, v.front]).toEqual([false, true, 1])
    expect(Math.abs(deg(Math.atan2(r.pz, r.px) - 1.5))).toBeLessThan(0.3)
  })
  it('à l’alarme, on va où cela presse, et à la porte si rien ne départage', () => {
    const a = assaut([0, 1.5, -1.5])
    const { v } = cite(3)
    expect(v.menace(a.b)).toBe(0)
    a.b.secteurs[2].breche = true
    expect(v.menace(a.b)).toBe(2)
  })
})

describe('la fin de l’assaut', () => {
  const finir = (m: ReturnType<typeof monter>, s: number) => {
    m.v.finir()
    for (let t = 0; t < s; t += DT) {
      m.v.image(null, DT, () => null)
      m.r.camera(DT, 2.1)
    }
  }
  it('la vue du ciel revient telle qu’elle était, une fois la victoire montrée', () => {
    const { r, v } = cite(3)
    r.poser({ x: 5, z: 7, dist: 60, lacet: 0.3 })
    r.camera(DT, 2.1)
    const a = assaut()
    v.sonner('muraille')
    r.changer('pied')
    v.prendre(a.b, a.ou)
    const m = { ...a, r, v, jouer: () => r.camera(DT, 2.1) }
    finir(m, APRES - 1)
    expect(v.aRendre).toBe(false)
    finir(m, APRES + 1)
    expect(v.aRendre).toBe(true)
    expect(v.rendre()).toMatchObject({ mode: 'survol', pose: { x: 5, z: 7, dist: 60, lacet: 0.3 } })
    expect(v.aRendre).toBe(false)
  })
  it('à pied, le chef retrouve sa place ; mais s’il se promène déjà ailleurs, on l’y laisse', () => {
    const m = monter(3, assaut(), 'pied')
    m.jouer(4)
    finir(m, APRES + 1)
    expect(m.v.rendre()).toBeNull()
    expect([m.r.px, m.r.pz]).toEqual([4, 9])
    expect(m.v.fantome).not.toBeNull()

    const l = monter(3, assaut(), 'pied')
    l.jouer(4)
    l.r.pouce = [0.6, 0, false]
    l.jouer(0.5)
    l.r.pouce = [0, 0, false]
    finir(l, APRES + 5)
    const [x, z] = [l.r.px, l.r.pz]
    expect(l.v.rendre()).toBeNull()
    expect([l.r.px, l.r.pz]).toEqual([x, z])
  })
  it('passé au ciel de son plein gré, il n’est ramené nulle part de force', () => {
    const m = monter(3, assaut(), 'pied')
    m.jouer(3)
    m.v.quitter()
    m.r.changer('survol')
    m.r.tourner(50, 0)
    finir(m, APRES + 1)
    expect(m.r.mode).toBe('survol')
    expect(m.v.rendre()).toBeNull()
  })
})

describe('le mur qui s’effondre', () => {
  for (const n of [1, 2, 3, 4])
    it(`niveau ${n} : le chef recule sur ce qui tient`, () => {
      const ronde = tracer(n, 4, [0])
      for (const a of [-0.17, -0.05, 0, 0.1, 0.17]) {
        const b = replier(ronde, a)
        expect(ronde.coupes.some(([c, d, plein]) => plein && Math.abs(deg(b - c)) < d)).toBe(false)
        expect(Math.abs(deg(b - a)) * R_MUR).toBeLessThan(14)
      }
      expect(replier(ronde, 0.62)).toBe(0.62)
    })
})

describe('les cadres', () => {
  it('aucun feu entre l’œil et le chef : au pied du mur, les flammes lui mangeaient les jambes', () => {
    for (const n of [1, 2, 3, 4]) {
      const plan = tracer(n, 9, [])
      const feux = plan.garnitures.filter((g) => g.quoi === 'brasero')
      expect(feux.length).toBeGreaterThan(0)
      for (const a of [0, 1.5, -1.5])
        for (const c of cadresDe('mur', plan, a)) for (const g of feux) {
          const u = Math.atan2(Math.sin(g.a - a), Math.cos(g.a - a)) * R_MUR
          // 0 : au chef, 1 : à l’œil
          const t = (u - c.chef[0]) / (c.oeil[0] - c.chef[0])
          expect(t < -0.17 || t > 1).toBe(true)
        }
    }
  })
  it('au droit de chaque front, avec ou sans tours, il y a une vue franche', () => {
    for (const n of [1, 2, 3, 4])
      for (const tours of [0, 4])
        for (const angle of [0, 1.5, -1.5])
          for (const m of ['loin', 'mur', 'cour'] as const) {
            const { r, v } = cite(n, tours)
            ;(v as unknown as { angle: number }).angle = angle
            const l = cadresDe(m, r.ronde, angle).map((c) => v.gener(c, c.cible))
            expect(Math.min(...l), `niveau ${n}, ${tours} tours, front ${angle}, ${m}`).toBeLessThan(0.3)
          }
  })
})

describe('le choix du joueur', () => {
  it('la muraille par défaut ; le ciel, s’il l’a choisi, se retient', () => {
    const tiroir = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => tiroir.get(k) ?? null, setItem: (k: string, v: string) => void tiroir.set(k, v) })
    expect(assautRetenu()).toBe('muraille')
    retenirAssaut('ciel')
    expect(assautRetenu()).toBe('ciel')
    expect(tiroir.has('palladion-regard')).toBe(false)
    vi.unstubAllGlobals()
  })
})
