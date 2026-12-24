import { afterEach, describe, expect, it, vi } from 'vitest'
import { anneau, brins, carreau, FS_SEMIS, place, pousse, TAPIS, terresNues, VS_GAZON } from './gazon'
import { lireManette } from './manette'
import { Obstacles } from './obstacles'
import { Regard, ressort, ressortMobile, SPRINT, TROT } from './regard'

const DT = 1 / 60
/** l'écart d'un angle à l'autre, ramené au demi-tour */
const ecart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

describe('la marche du chef', () => {
  it.each([1 / 30, 1 / 60, 1 / 144])('le ressort rejoint son but sans jamais le dépasser (pas de %f s)', (dt) => {
    let [x, v] = [0, 0]
    for (let t = 0; t < 1.5; t += dt) {
      ;[x, v] = ressort(x, v, 1, 0.2, dt)
      expect(x).toBeLessThanOrEqual(1.0001)
    }
    expect(x).toBeCloseTo(1, 2)
  })

  it('derrière un but qui avance, la traîne ne dépend pas de la durée des images', () => {
    const courir = (motif: number[]) => {
      let [x, v, but] = [0, 0, 0]
      const l: number[] = []
      for (let i = 0; i < 200; i++) {
        const dt = motif[i % motif.length]
        ;[x, v] = ressortMobile(x, v, but, but + SPRINT * dt, 0.1, dt)
        but += SPRINT * dt
        if (i > 60) l.push(but - x)
      }
      return l
    }
    const l = [courir([1 / 60]), courir([1 / 60, 1 / 30]), courir([1 / 60, 1 / 60, 1 / 20])].flat()
    expect(Math.max(...l) - Math.min(...l)).toBeLessThan(1e-6)
  })

  it('le chef qui court ne tremble pas devant la caméra quand la cadence hésite', () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    r.touches.add('KeyW')
    r.touches.add('ShiftLeft')
    const loin: number[] = []
    for (let i = 0; i < 160; i++) {
      const { oeil } = r.camera(i % 2 ? 1 / 30 : 1 / 60, 1.7)
      if (i > 130) loin.push(Math.hypot(oeil[0] - r.px, oeil[2] - r.pz))
    }
    // avant : le sol parcouru en un soixantième de seconde, douze centimètres, d'une image à l'autre
    for (let i = 1; i < loin.length; i++) expect(Math.abs(loin[i] - loin[i - 1])).toBeLessThan(0.01)
  })

  it('un demi-tour brusque ne fait sauter ni la caméra ni le corps', () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    for (let i = 0; i < 120; i++) r.camera(DT, 1.7)
    let oeil = r.camera(DT, 1.7).oeil
    let corps = r.corps
    let [saut, tour, loin] = [0, 0, 0]
    const depart = [r.px, r.pz]
    for (let i = 0; i < 360; i++) {
      r.touches.clear()
      r.touches.add(i < 120 ? 'KeyW' : i < 240 ? 'KeyS' : 'KeyA')
      const c = r.camera(DT, 1.7).oeil
      saut = Math.max(saut, Math.hypot(c[0] - oeil[0], c[1] - oeil[1], c[2] - oeil[2]) / DT)
      tour = Math.max(tour, ecart(r.corps, corps) / DT)
      loin = Math.max(loin, Math.hypot(r.px - depart[0], r.pz - depart[1]))
      oeil = c
      corps = r.corps
    }
    expect(loin).toBeGreaterThan(3)
    expect(saut).toBeLessThan(20)
    expect(tour).toBeLessThan(14.1)
  })
})

/** des obstacles décrits par une formule, portés sur la même carte de cases que la ville */
class Formes extends Obstacles {
  constructor(private plein_: (x: number, z: number) => boolean) {
    super([])
  }
  bute(x: number, z: number): boolean {
    const c = (v: number) => (Math.floor(v / 0.2 + 1e-6) + 0.5) * 0.2
    return this.plein_(c(x), c(z))
  }
  sol(): number {
    return -9
  }
}
const chef = (forme: (x: number, z: number) => boolean = () => false, x = 3) => {
  const r = new Regard()
  r.mode = 'pied'
  r.obstacles = new Formes(forme)
  r.placer(x, 8)
  r.plac = 0
  return r
}
/** il court droit vers le nord : sa vitesse, image par image */
const courir = (r: Regard, images: number) => {
  const v: number[] = []
  for (let i = 0; i < images; i++) {
    const [x, z] = [r.px, r.pz]
    r.camera(DT, 1.7)
    v.push(Math.hypot(r.px - x, r.pz - z) / DT)
  }
  return v
}
const secousse = (v: number[]) => v.slice(1).reduce((a, b, i) => a + Math.abs(b - v[i]), 0) / v.length

describe('le long des murs', () => {
  const biais = (deg: number) => {
    const a = (deg * Math.PI) / 180
    return (x: number, z: number) => (z - 2) * Math.cos(a) + (x - 3) * Math.sin(a) < 0
  }
  it.each([10, 25, 45, 60])('un mur de biais (%i°) se longe, il n’arrête pas', (deg) => {
    const r = chef(biais(deg))
    r.touches.add('KeyW')
    const v = courir(r, 170).slice(30)
    // avant : collé à la première case qui dépasse, plus d'une image sur deux
    expect(Math.min(...v)).toBeGreaterThan(1)
    expect(secousse(v)).toBeLessThan(0.1)
  })

  it.each([0.1, 0.7, 2])('d’une hutte ronde, il fait le tour (abordée à %f m du milieu)', (d) => {
    const r = chef((x, z) => Math.hypot(x - 3, z - 2) < 2.6, 3 + d)
    r.touches.add('KeyW')
    const v = courir(r, 260).slice(30)
    expect(r.pz).toBeLessThan(0)
    expect(Math.min(...v)).toBeGreaterThan(0.5)
    expect(secousse(v)).toBeLessThan(0.1)
  })

  it('dans un coin il s’arrête, sans trembler', () => {
    const r = chef((x, z) => z < 2 || x > 4.6)
    r.plac = 0.3
    r.touches.add('KeyW')
    expect(Math.max(...courir(r, 260).slice(200))).toBeLessThan(0.05)
  })

  it('un passage étroit reste un passage', () => {
    const r = chef((x, z) => Math.abs(z - 2) < 0.3 && Math.abs(x - 3) > 0.4, 3.2)
    r.touches.add('KeyW')
    expect(Math.min(...courir(r, 150).slice(30))).toBeGreaterThan(3)
    expect(r.pz).toBeLessThan(1)
  })
})

describe('la vue du chef', () => {
  const vitesses = (r: Regard, images: number, geste: (i: number) => void) => {
    const w: number[] = []
    for (let i = 0; i < images; i++) {
      const l = r.plac
      geste(i)
      r.camera(DT, 1.7)
      w.push((r.plac - l) / DT)
    }
    return w
  }
  it('lisse le pas irrégulier du pouce, et finit son mouvement quand il se lève', () => {
    const r = chef()
    r.tenu = true
    const pas = [12, 7, 15, 4, 14, 9, 13, 3, 16, 8] // relevé sur l'enregistrement d'un téléphone
    const w = vitesses(r, 60, (i) => r.tourner(pas[i % 10], 0))
    const pleine = w[59]
    expect(secousse(w.slice(15))).toBeLessThan(0.15)
    // tout ce que le doigt demande est rendu, à la traîne près
    expect(r.plac).toBeGreaterThan(606 * 0.0035 * 0.88)
    r.tenu = false
    r.filer()
    const fin = vitesses(r, 60, () => {})
    for (let i = 1; i < 60; i++) expect(Math.abs(fin[i] - (fin[i - 1] ?? pleine))).toBeLessThan(pleine * 0.2)
    expect(fin[6]).toBeGreaterThan(pleine * 0.4)
    expect(Math.abs(fin[59])).toBeLessThan(0.02)
  })

  it('un pouce arrêté avant de se lever n’envoie rien filer', () => {
    const r = chef()
    r.tenu = true
    vitesses(r, 30, () => r.tourner(10, 0))
    vitesses(r, 40, () => {})
    r.tenu = false
    r.filer()
    const l = r.plac
    vitesses(r, 40, () => {})
    expect(Math.abs(r.plac - l)).toBeLessThan(0.01)
  })

  it('vient derrière qui file de côté, sans rien changer d’un coup quand le stick passe l’horizontale', () => {
    const vire = (x: number, y: number) => {
      const r = chef()
      r.pouce = [x, y, false]
      vitesses(r, 120, () => {})
      return r.plac
    }
    expect(vire(1, 0)).toBeGreaterThan(1)
    // avant : 54 degrés d'un côté de l'horizontale, zéro de l'autre
    expect(Math.abs(vire(0.99, 0.15) - vire(0.99, -0.15))).toBeLessThan(0.15)
    expect(vire(-1, 0)).toBeCloseTo(-vire(1, 0), 3)
    expect(Math.abs(vire(0, 1))).toBeLessThan(0.01)
    expect(Math.abs(vire(0, -1))).toBeLessThan(0.01)
  })

  it('un doigt posé tient la vue, même immobile', () => {
    const r = chef()
    r.pouce = [1, 0, false]
    r.tenu = true
    r.tourner(1, 0)
    vitesses(r, 120, () => {})
    expect(Math.abs(r.plac)).toBeLessThan(0.05)
  })
})

describe('le gazon', () => {
  it('un carreau porte tous ses brins, une fois chacun, et le palier le plus sobre n’en a pas', () => {
    expect(TAPIS[0]).toHaveLength(0)
    for (const t of TAPIS.flat()) {
      const l = brins(t)
      const s = t.seg * 2 + 1
      expect(Math.max(...l)).toBe(carreau(t) ** 2 * s - 1)
      expect(l.length).toBe(carreau(t) ** 2 * (s - 2) * 3)
      // aucun triangle ne relie deux brins
      for (let i = 0; i < l.length; i += 3) expect(Math.floor(l[i] / s)).toBe(Math.floor(l[i + 2] / s))
      // tous les carreaux à portée tiennent dans la liste du moteur
      expect((t.n * 1.1 / carreau(t) + 2) ** 2).toBeLessThan(4096)
    }
  })
  it('deux carreaux en vue ne prennent jamais la même place dans la réserve, de part et d’autre de zéro', () => {
    for (const t of TAPIS.flat()) {
      const [m, cote] = [anneau(t), carreau(t) * t.pas]
      const portee = t.n * t.pas * 0.55
      for (const x of [-40.3, -0.01, 0, 17.77]) {
        const pris = new Set<number>()
        for (let i = Math.floor((x - portee) / cote); i * cote < x + portee; i++) {
          const k = place(i, m)
          expect(k >= 0 && k < m && !pris.has(k)).toBe(true)
          // le shader compte comme le moteur, sans jamais diviser un nombre négatif : les cartes ne s'accordent pas là-dessus
          const c = i * carreau(t) + m * carreau(t) * 64
          expect(c).toBeGreaterThan(0)
          expect((c % (m * carreau(t))) / carreau(t)).toBe(k)
          pris.add(k)
        }
      }
    }
  })
  it('un brin lit ce que le semis a dit de lui, au lieu de le recalculer', () => {
    for (const m of ['nappes(T', 'verdure(n1', 'uSol', 'uVoute,']) {
      expect(FS_SEMIS).toContain(m)
      expect(VS_GAZON.split('void main')[1]).not.toContain(m)
    }
  })
  it('on ne sème pas sous les dalles, mais bien à leur bord', () => {
    const cote = 340
    const px = new Uint8Array(cote * cote * 4)
    // tout dallé à l'ouest de zéro
    for (let j = 0; j < cote; j++) for (let i = 0; i < cote / 2; i++) px[(j * cote + i) * 4 + 1] = 200
    const t = terresNues(px, cote)
    expect(pousse(t, 10, 10, 1)).toBe(true)
    expect(pousse(t, -10, 10, 1)).toBe(false)
    expect(pousse(t, -1.2, 10, 1)).toBe(true)
  })
})

describe('la manette', () => {
  const brancher = (axes: number[], ...boutons: number[]) =>
    vi.stubGlobal('navigator', { getGamepads: () => [null, { connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: boutons.includes(i) })) }] })
  afterEach(() => vi.unstubAllGlobals())
  const vitesse = () => {
    const r = new Regard()
    r.mode = 'pied'
    r.obstacles = new Obstacles([])
    r.placer(3, 8)
    let v = 0
    for (let i = 0; i < 90; i++) {
      const [x, z] = [r.px, r.pz]
      lireManette(r, DT, true)
      r.camera(DT, 1.7)
      v = Math.hypot(r.px - x, r.pz - z) / DT
    }
    return v
  }
  it('le stick dose le pas, la gâchette fait courir, le jeu mécanique ne compte pas', () => {
    brancher([0.05, -0.1, 0, 0])
    expect(vitesse()).toBe(0)
    brancher([0, -0.55, 0, 0])
    expect(vitesse()).toBeCloseTo(TROT * 0.493, 1)
    brancher([0, -1, 0, 0])
    expect(vitesse()).toBeCloseTo(TROT, 1)
    brancher([0, -1, 0, 0], 7)
    expect(vitesse()).toBeCloseTo(SPRINT, 1)
  })
  it('un bouton tenu ne vaut qu’un appui, et rien ne passe sous une fenêtre', () => {
    const vus: string[] = []
    const note = (e: KeyboardEvent) => vus.push(e.code)
    window.addEventListener('keydown', note)
    const r = new Regard()
    r.mode = 'pied'
    brancher([0, -1, 0, 0], 2)
    for (let i = 0; i < 5; i++) lireManette(r, DT, true)
    expect(vus).toEqual(['KeyE'])
    lireManette(r, DT, false)
    expect(r.pousse).toEqual([0, 0])
    window.removeEventListener('keydown', note)
  })
})
