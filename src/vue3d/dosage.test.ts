import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Dosage, ECHELONS, moderer, prix, tailler, trancher } from './dosage'

/** une carte d'une puissance donnée : son temps suit le palier et le nombre de pixels */
function carte(force: number, chrono = true) {
  const m = { qualite: 3, force: false, gpu: null as number | null, regler: (q: number) => void (m.qualite = q), oublierMesures: () => void (m.gpu = null) }
  const d = new Dosage(m)
  const e = { force, d, m, changements: 0 }
  const jouer = (s: number) => {
    for (let t = 0; t < s; ) {
      const [q, k] = ECHELONS[Math.max(0, d.echelon)]
      const ms = ((2 + q * 1.3) * k * k * 2) / e.force
      const avant = d.echelon
      if (chrono) m.gpu = ms
      const image = Math.ceil(ms / 16.67) * 16.67
      d.doser(image)
      if (avant >= 0 && avant !== d.echelon) e.changements++
      t += image / 1000
    }
  }
  return { ...e, jouer, poser: (f: number) => (e.force = f), bouge: () => e.changements }
}

describe('le réglage automatique', () => {
  beforeEach(() => localStorage.clear())
  it('une carte puissante monte au plus beau et n’en bouge plus', () => {
    const c = carte(3)
    c.jouer(60)
    expect(c.d.echelon).toBe(0)
  })
  it('une gêne passagère ne condamne pas la partie', () => {
    const c = carte(3)
    c.jouer(30)
    c.poser(0.25)
    c.jouer(20)
    expect(c.d.echelon).toBeGreaterThan(2)
    c.poser(3)
    c.jouer(120)
    expect(c.d.echelon).toBe(0)
  })
  it('une carte trop juste ne fait pas la navette : elle retente de moins en moins', () => {
    const c = carte(0.62)
    c.jouer(300)
    const a = c.bouge()
    c.jouer(600)
    expect(c.bouge() - a).toBeLessThanOrEqual(6)
  })
  it('sans chronomètre de carte, on descend, puis on remonte par essais', () => {
    const c = carte(0.4, false)
    c.jouer(30)
    expect(c.d.echelon).toBeGreaterThan(2)
    c.poser(5)
    c.jouer(400)
    expect(c.d.echelon).toBe(0)
  })
  it('une lenteur qui ne vient pas de la carte ne coûte pas la finesse', () => {
    // un téléphone puissant, mais tenu à trente images par la chaleur ou l'économie d'énergie
    const c = carte(3, false)
    c.jouer(20)
    const avant = c.d.echelon
    let bas = 0
    let total = 0
    for (let t = 0; t < 600; t += 1 / 30) {
      c.d.doser(1000 / 30)
      total++
      if (c.d.echelon > avant + 1) bas++
    }
    expect(c.d.echelon).toBeLessThanOrEqual(avant + 1)
    expect(bas / total).toBeLessThan(0.12)
  })
  it('une carte vraiment faible descend, elle, jusqu’à tenir la cadence', () => {
    const c = carte(0.16, false)
    c.jouer(60)
    expect(c.d.echelon).toBeGreaterThan(5)
    expect(c.d.duree).toBeLessThan(23)
  })
  it('sans chronomètre et trop juste, les essais s’espacent', () => {
    const c = carte(0.62, false)
    c.jouer(300)
    const a = c.bouge()
    c.jouer(600)
    expect(c.bouge() - a).toBeLessThanOrEqual(6)
  })
  it('la qualité choisie tient et se retrouve à la visite suivante', () => {
    const c = carte(3)
    c.jouer(5)
    c.d.choisir('sobre')
    c.jouer(60)
    expect(c.d.echelon).toBe(6)
    const d = carte(3)
    d.jouer(30)
    expect(d.d.echelon).toBe(6)
    d.d.choisir('auto')
    d.jouer(60)
    expect(d.d.echelon).toBe(0)
  })
  it('au téléphone la toile garde la taille de l’écran, et seule l’image peinte suit la finesse', () => {
    const peinte = (e: number, w: number, h: number, dense: number) => { const [a, b, k, agrandit] = tailler(w, h, e, dense); return [a, b, Math.round(a * k), Math.round(b * k), agrandit] }
    // un S25 Ultra : 780 × 360 points, trois pixels par point
    expect(peinte(1, 780, 360, 3)).toEqual([2340, 1080, 1560, 720, true])
    expect(peinte(0.85, 780, 360, 3)).toEqual([2340, 1080, 1326, 612, true])
    expect(tailler(780, 360, 1.5, 3).slice(0, 3)).toEqual([2340, 1080, 1])
    expect(peinte(1, 400, 800, 3.5)).toEqual([1400, 2800, 800, 1600, true])
    expect(peinte(1.5, 400, 800, 3.5)).toEqual([1400, 2800, 1200, 2400, true])
  })
  it('un ordinateur garde la toile et les points qu’il avait, même quand son affichage est grossi', () => {
    expect(tailler(1600, 900, 0.85, 1)).toEqual([1600, 900, 0.85, false])
    expect(tailler(1440, 900, 1, 2)).toEqual([2880, 1800, Math.sqrt(4.6e6 / (2880 * 1800)), false])
    // un portable 4K à 250 %
    expect(tailler(1536, 864, 1, 2.5).slice(0, 2)).toEqual([3072, 1728])
    expect(tailler(1536, 864, 1, 2.5)[3]).toBe(false)
    const [w, , k] = tailler(1600, 900, 1.5, 1)
    expect([w, k]).toEqual([1600, 1.5])
    const [a, b, q] = tailler(1600, 900, 1.5, 2)
    expect(a * b * q * q).toBeLessThan(4.7e6)
  })
  it('chaque vue garde son échelon : le ciel ne dicte pas sa finesse au chef', () => {
    const c = carte(0.16, false)
    c.jouer(60)
    const ciel = c.d.echelon
    expect(ciel).toBeGreaterThan(5)
    // derrière le chef, la même carte a de la marge
    c.d.regarder('pied')
    c.poser(3)
    expect(c.d.echelon).toBeLessThan(3)
    c.jouer(60)
    const chef = c.d.echelon
    c.d.regarder('ciel')
    c.poser(0.16)
    expect(c.d.echelon).toBe(ciel)
    c.d.regarder('pied')
    expect(c.d.echelon).toBe(chef)
  })
  it('à la visite suivante, on repart de l’échelon qui tenait', () => {
    const c = carte(0.16, false)
    c.jouer(90)
    const d = carte(0.16, false)
    d.jouer(0.1)
    expect(d.d.echelon).toBe(c.d.echelon)
    localStorage.setItem('palladion-finesse', '{"ciel":99}')
    const e = carte(3)
    e.jouer(0.1)
    expect(e.d.echelon).toBe(2)
  })
  it('une image qui rame vraiment descend deux fois plus vite', () => {
    const c = carte(3, false)
    c.d.doser(16)
    for (let i = 0; i < 50; i++) c.d.doser(90)
    expect(c.d.echelon).toBe(4)
  })
  it('un palier imposé ne bouge pas', () => {
    const c = carte(0.2)
    c.m.force = true
    c.jouer(20)
    expect(c.bouge()).toBe(0)
  })
})

/** une carte qui ne donne pas son temps, devant un écran à soixante tours par seconde : ce qui déborde d'un tour attend le suivant. `gene` : ce qui s'ajoute, à cet instant, et ne vient pas de l'image */
function etalonner(cout: (palier: number, pixels: number) => number, vues = ['pied', 'ciel'], points = 2.5e6, reveil = 0, gene: (t: number) => number = () => 0, tour = 1000 / 60) {
  const m = { qualite: 2, force: false, gpu: null as number | null, retour: null as number | null, sondable: true, hate: false, chronometree: false, regler: (q: number) => void (m.qualite = q), oublierMesures: () => {} }
  const d = new Dosage(m)
  let t = 0
  const horloge = vi.spyOn(performance, 'now').mockImplementation(() => t)
  const mesurer = d.ignore('puce', points, vues)
  let images = 0
  const prise = (vue: string, k: number) => ({ vue, dessiner: () => { images++; t += cout(m.qualite, d.echelle ** 2) * k * (t < reveil ? 3 : 1) + gene(t) } })
  if (mesurer) for (const _ of d.etalonner(vues.map((v) => prise(v, v === 'pied' ? 1 : 2.2)), () => {}, () => {})) t = Math.max(1, Math.ceil(t / tour - 1e-6)) * tour + 1e-3
  horloge.mockRestore()
  return { d, m, mesurer, images, duree: t }
}
/** joue `s` secondes à raison d'une image toutes les `ms(i)` ; rend le nombre de changements */
function jouer(d: Dosage, s: number, ms: (i: number) => number): number {
  let [n, i] = [0, 0]
  for (let t = 0; t < s; i++) {
    const avant = d.echelon
    const pas = ms(i)
    d.doser(pas)
    if (avant >= 0 && avant !== d.echelon) n++
    t += pas / 1000
  }
  return n
}

describe('un téléphone, que l’on mesure à l’ouverture', () => {
  beforeEach(() => localStorage.clear())
  const puissant = (q: number, k: number) => (1.5 + q) * k + 2
  /** ce que montre l'écran : une image sur deux manque son tour quand l'échelon passe `max` */
  const ecran = (d: Dosage, max: number) => (i: number) => (d.echelon < max && i % 2 ? 33.3 : 16.7)
  const rang = (nom?: string) => ECHELONS.findIndex((e) => e.join(' x') === nom)
  it('puissant, il part au plus beau que sa carte tienne avec de la réserve', () => {
    const { d } = etalonner(puissant)
    d.regarder('pied')
    d.doser(16.7)
    expect(rang(d.etalon.pied.pointe)).toBeLessThanOrEqual(1)
    expect(d.echelon).toBe(moderer(rang(d.etalon.pied.pointe)))
    expect(prix(d.echelon)).toBeLessThan(prix(rang(d.etalon.pied.pointe)) / 1.7)
    // la vue du ciel coûte plus : elle a son propre échelon
    d.regarder('ciel')
    expect(d.echelon).toBeGreaterThan(1)
  })
  it('une puce qui dort au début n’est pas prise pour une puce faible', () => {
    const [a, b] = [etalonner(puissant), (localStorage.clear(), etalonner(puissant, ['pied', 'ciel'], 2.5e6, 1400))]
    expect(b.d.etalon.pied.echelon).toBe(a.d.etalon.pied.echelon)
    expect(b.m.sondable && !b.m.hate).toBe(true)
  })
  it('la mesure n’est pas un plafond : il tente mieux, et garde ce qui tient d’une visite à l’autre', () => {
    const { d } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const depart = d.echelon
    expect(depart).toBeGreaterThan(1)
    jouer(d, 29, () => 16.7)
    expect(d.echelon).toBe(depart)
    jouer(d, 10, () => 16.7)
    expect(d.echelon).toBe(depart - 1)
    // une puce tient deux secondes ce qu'elle ne tient pas vingt : on ne retient l'essai que s'il dure
    expect(d.etalon.ciel.echelon).toBe(depart)
    jouer(d, 20, () => 16.7)
    expect(d.etalon.ciel.echelon).toBe(depart - 1)
    const b = etalonner(puissant)
    expect(b.mesurer).toBe(false)
    b.d.regarder('ciel')
    b.d.doser(16)
    expect(b.d.echelon).toBe(depart - 1)
    // la carte ne suit plus, tout un moment : la visite d'après repart d'où l'on tient
    jouer(b.d, 25, ecran(b.d, depart))
    const la = etalonner(puissant).d.etalon.ciel.echelon
    expect(la).toBeGreaterThanOrEqual(depart)
    expect(la).toBeLessThanOrEqual(depart + 1)
  })
  it('un essai qui ne dure pas ne se retient pas, et l’on revient d’où l’on vient', () => {
    const { d } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const depart = d.echelon
    let t = 0
    let monte = 0
    jouer(d, 60, () => {
      t += 1
      if (!monte && d.echelon < depart) monte = t
      // la puce tient six secondes au-dessus, puis s'essouffle
      return d.echelon < depart && t - monte > 360 && t % 2 ? 33.3 : 16.7
    })
    expect(monte).toBeGreaterThan(0)
    expect(d.etalon.ciel.echelon).toBe(depart)
    expect(d.echelon).toBe(depart)
  })
  it('quand la carte rend ses images en avance, il n’attend pas ; en pleine bataille, il ne tente rien', () => {
    const { d, m } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const depart = d.echelon
    m.retour = 6
    d.charge = true
    expect(jouer(d, 100, () => 16.7)).toBe(0)
    d.charge = false
    jouer(d, 3, () => 16.7)
    expect(d.echelon).toBe(depart - 1)
  })
  it('un essai manqué ne dure pas deux secondes, et le suivant attend deux fois plus', () => {
    const { d } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const depart = d.echelon
    let [dessus, tours] = [0, 0]
    for (let t = 0, i = 0; t < 900; i++) {
      const avant = d.echelon
      const ms = ecran(d, depart)(i)
      if (d.echelon < depart) dessus += ms / 1000
      d.doser(ms)
      if (d.echelon < avant) tours++
      t += ms / 1000
    }
    expect(d.echelon).toBe(depart)
    expect(tours).toBeGreaterThan(1)
    expect(tours).toBeLessThan(6)
    expect(dessus / tours).toBeLessThan(2)
  })
  it('une image en retard de temps en temps ne lui coûte rien', () => {
    const { d } = etalonner(puissant)
    d.regarder('pied')
    d.doser(16)
    const haut = d.echelon
    jouer(d, 300, (i) => (i % 8 ? 16.7 : 33.3))
    expect(d.echelon).toBeLessThanOrEqual(haut)
  })
  it('s’il chauffe et manque une image sur deux, il descend ; puis il remonte', () => {
    const { d } = etalonner(puissant)
    d.regarder('pied')
    d.doser(16)
    const haut = d.echelon
    // il ne tient plus que deux échelons plus bas
    expect(jouer(d, 30, (i) => (d.echelon < haut + 2 && i % 2 ? 33.3 : 16.7))).toBeLessThanOrEqual(3)
    expect(d.echelon).toBeGreaterThanOrEqual(haut + 2)
    expect(d.echelon).toBeLessThanOrEqual(haut + 3)
    jouer(d, 400, ecran(d, haut))
    expect(d.echelon).toBe(haut)
  })
  it('l’averse passée, il retrouve sa finesse en vingt secondes, pas en trois minutes', () => {
    const { d } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const haut = d.echelon
    const averse = ecran(d, haut + 2)
    d.charge = true
    jouer(d, 60, averse)
    const bas = d.echelon
    expect(bas).toBeGreaterThanOrEqual(haut + 2)
    expect(bas).toBeLessThanOrEqual(haut + 3)
    // l'averse n'est pas la règle : la prochaine visite ne partira pas de là
    expect(d.etalon.ciel.echelon).toBe(haut)
    d.charge = false
    d.soulager()
    jouer(d, 24, () => 16.7)
    expect(d.echelon).toBe(haut)
    // et si l'image manque encore son tour, l'élan retombe : on patiente comme avant
    d.charge = true
    jouer(d, 60, averse)
    d.soulager()
    jouer(d, 20, averse)
    expect(d.echelon).toBeGreaterThanOrEqual(haut + 2)
    const la = d.echelon
    jouer(d, 20, () => 16.7)
    expect(d.echelon).toBe(la)
  })
  it('l’averse passée, la vue qu’on ne regardait pas repart près de sa mesure', () => {
    const { d } = etalonner(puissant)
    d.regarder('ciel')
    d.doser(16)
    const haut = d.echelon
    d.charge = true
    jouer(d, 60, (i) => (d.echelon < haut + 3 && i % 2 ? 33.3 : 16.7))
    d.regarder('pied')
    d.charge = false
    d.soulager()
    d.regarder('ciel')
    expect(d.echelon).toBeLessThanOrEqual(haut + 1)
  })
  it('une lenteur qui ne vient pas de l’image ne le fait pas sombrer', () => {
    const { d } = etalonner(puissant)
    d.regarder('pied')
    d.doser(16)
    const haut = d.echelon
    let bas = 0
    jouer(d, 600, () => {
      bas = Math.max(bas, d.echelon)
      return 33.3
    })
    expect(bas).toBeLessThanOrEqual(haut + 6)
    expect(d.echelon).toBeLessThanOrEqual(haut + 1)
  })
  it('la carte attend, et l’image est en retard : ce n’est pas elle, on ne touche à rien', () => {
    const { d, m } = etalonner(puissant)
    d.regarder('pied')
    d.doser(16)
    m.retour = 9
    expect(jouer(d, 120, () => 33.3)).toBe(0)
  })
  it('quand baisser ne rend rien, on garde ce qui est beau', () => {
    expect(trancher(new Map([[3, 21], [4, 20.4], [6, 20], [10, 19]]))).toBe(3)
    expect(trancher(new Map([[3, 40], [5, 24], [7, 15], [6, 11]]))).toBe(6)
    // l'économie d'énergie tient l'écran à trente images par seconde quoi qu'on dessine : on ne descend pas jusqu'en bas pour rien
    const { d } = etalonner(() => 20)
    expect(d.etalon.pied.echelon).toBe(3)
    expect(Object.keys(d.etalon.pied.couts).length).toBeLessThan(7)
  })
  it('ce qui tient à l’écran suffit : une image de quinze millisecondes n’est pas trop lourde', () => {
    const { d } = etalonner((q) => (q > 1 ? 40 : 15), ['pied'])
    expect(d.etalon.pied.pointe).toMatch(/^1 /)
    expect(d.etalon.pied.couts[d.etalon.pied.pointe!]).toBeCloseTo(16.7, 0)
  })
  it('un accroc pendant l’épreuve ne condamne pas un échelon', () => {
    const calme = etalonner(puissant).d.etalon.pied.echelon
    localStorage.clear()
    // un quart de seconde où autre chose prend la carte, au beau milieu
    expect(etalonner(puissant, ['pied', 'ciel'], 2.5e6, 0, (t) => (t > 1300 && t < 1550 ? 20 : 0)).d.etalon.pied.echelon).toBe(calme)
  })
  it('à cent vingt tours par seconde, on ne demande toujours que soixante images', () => {
    const { d } = etalonner(() => 13, ['pied'], 2.5e6, 0, () => 0, 1000 / 120)
    expect(rang(d.etalon.pied.pointe)).toBe(0)
  })
  it('l’épreuve de deux vues ne fait pas attendre dix secondes, même sur une puce faible', () => {
    for (const c of [puissant, (q: number, k: number) => (6 + 5 * q) * k + 6]) {
      localStorage.clear()
      expect(etalonner(c).duree).toBeLessThan(10000)
    }
  })
  it('la cité et l’expédition gardent chacune leur mesure, même si leurs images n’ont pas la même hauteur', () => {
    expect(etalonner(puissant).mesurer).toBe(true)
    expect(etalonner(puissant, ['expedition'], 2.9e6).mesurer).toBe(true)
    expect(etalonner(puissant).mesurer).toBe(false)
    expect(etalonner(puissant, ['expedition'], 2.9e6).mesurer).toBe(false)
  })
  it('une barre d’adresse qui se replie n’est pas un autre écran ; un écran deux fois plus grand, si', () => {
    etalonner(puissant)
    expect(etalonner(puissant, ['pied', 'ciel'], 2.8e6).mesurer).toBe(false)
    expect(etalonner(puissant, ['pied', 'ciel'], 2.1e6).mesurer).toBe(false)
    expect(etalonner(puissant, ['pied', 'ciel'], 5e6).mesurer).toBe(true)
  })
  it('on ne mesure qu’une fois, jamais une carte qui dit son temps, ni contre l’avis du joueur', () => {
    expect(etalonner(puissant).images).toBeGreaterThan(10)
    const b = etalonner(puissant)
    expect(b.mesurer).toBe(false)
    b.d.regarder('pied')
    b.d.doser(16)
    expect(b.d.echelon).toBe(moderer(rang(b.d.etalon.pied.pointe)))
    // rendre la main au jeu, c'est lui demander de mesurer de nouveau
    b.d.choisir('auto')
    expect(etalonner(puissant).mesurer).toBe(true)
    b.d.choisir('fine')
    localStorage.removeItem('palladion-etalon')
    expect(etalonner(puissant).mesurer).toBe(false)
  })
})

describe('le palier que l’on tentera', () => {
  beforeEach(() => localStorage.clear())
  it('se dessine une fois derrière le rideau, et l’on revient d’où l’on vient', () => {
    const vus: number[] = []
    const m = { qualite: 1, force: false, gpu: null, hate: false, regler: (q: number) => void (m.qualite = q), oublierMesures: () => {} }
    const d = new Dosage(m)
    d.doser(16)
    const [la, dessiner] = [d.echelon, () => void vus.push(m.qualite)]
    expect(ECHELONS[la]).toEqual([1, 1])
    d.devancer(() => {}, dessiner, () => {})
    expect(vus).toEqual([2, 1])
    expect([d.echelon, m.qualite, m.hate]).toEqual([la, 1, false])
    // le palier du dessus est le même, ou le joueur a choisi : rien à préparer
    d.choisir('sobre')
    d.devancer(() => {}, dessiner, () => {})
    expect(vus).toHaveLength(2)
  })
})

describe('une belle image, trente fois par seconde', () => {
  beforeEach(() => localStorage.clear())
  const tel = (q: number, k: number) => (3 + 2.4 * q) * k + 5
  it('dessine toujours au même pas, que l’écran batte à soixante, à quatre-vingt-dix ou à cent vingt', () => {
    localStorage.setItem('palladion-qualite', 'belle')
    for (const hz of [60, 90, 120]) {
      const d = new Dosage({ qualite: 1, force: false, gpu: null, regler: () => {}, oublierMesures: () => {} })
      const vues: number[] = []
      for (let i = 1; i < 400; i++) {
        const ms = i * (1000 / hz) + (i % 3) * 0.4
        if (!d.saute(ms)) vues.push(ms)
      }
      const ecarts = vues.slice(1).map((v, i) => v - vues[i])
      expect(Math.max(...ecarts) - Math.min(...ecarts)).toBeLessThan(2)
      expect(1000 / (ecarts.reduce((a, b) => a + b) / ecarts.length)).toBeCloseTo(30, 0)
    }
  })
  it('à soixante, aucune image ne se saute', () => {
    const d = new Dosage({ qualite: 1, force: false, gpu: null, regler: () => {}, oublierMesures: () => {} })
    for (let i = 1; i < 50; i++) expect(d.saute(i * 16.7)).toBe(false)
  })
  it('la même mesure donne les deux échelons, et la belle monte plus haut', () => {
    const { d } = etalonner(tel)
    for (const v of ['pied', 'ciel']) expect(d.etalon[v].belle!).toBeLessThan(d.etalon[v].echelon)
  })
  it('choisie d’avance, elle s’éprouve à trente images par seconde', () => {
    const soixante = etalonner(tel).d.etalon.pied.echelon
    localStorage.clear()
    localStorage.setItem('palladion-qualite', 'belle')
    const { d } = etalonner(tel)
    expect(d.etalon.pied.belle!).toBeLessThan(soixante)
    // à cet échelon, une image déborde d'un tour d'écran et tient dans deux
    const [q, e] = ECHELONS[d.etalon.pied.belle!]
    expect(tel(q, e * e)).toBeLessThan(33.4)
  })
  it('le joueur la choisit en pleine partie : elle s’applique aussitôt, et elle tient à trente images par seconde', () => {
    const { d } = etalonner(tel)
    jouer(d, 3, () => 16.7)
    const avant = d.echelon
    d.choisir('belle')
    expect(d.echelon).toBe(d.etalon.ciel.belle)
    expect(d.echelon).toBeLessThan(avant)
    const la = d.echelon
    // trente images par seconde bien tenues ne sont pas des images en retard
    jouer(d, 30, () => 33.4)
    expect(d.echelon).toBeLessThanOrEqual(la)
    d.choisir('auto')
    expect(d.echelon).toBe(d.etalon.ciel.echelon)
  })
  it('elle redescend si la carte ne tient pas trente images par seconde', () => {
    const { d } = etalonner(tel)
    jouer(d, 1, () => 16.7)
    d.choisir('belle')
    const la = d.echelon
    // un tour d'écran manqué sur deux, jusqu'à ce que l'image soit deux fois moins lourde
    jouer(d, 40, (i) => (d.echelon < la + 2 && i % 2 ? 66.7 : 33.4))
    expect(d.echelon).toBeGreaterThan(la)
  })
})

describe('ce que pèse chaque couche', () => {
  beforeEach(() => localStorage.clear())
  it('se lit en centièmes de l’image, même si la puce change de régime pendant la pesée', () => {
    for (const regime of [() => 1, (t: number) => 1 + t / 4000]) {
      localStorage.clear()
      let t = 0
      const horloge = vi.spyOn(performance, 'now').mockImplementation(() => t)
      const m = { qualite: 1, force: false, gpu: null, retour: null, sondable: true, hate: false, chronometree: false, sans: new Set<string>() as ReadonlySet<string>, regler: (q: number) => void (m.qualite = q), oublierMesures: () => {} }
      const d = new Dosage(m)
      d.ignore('puce', 2.5e6, ['pied', 'ciel'])
      const cout = () => (4 + (m.sans.has('ombres') ? 0 : 2) + (m.sans.has('gazon') ? 0 : 1) + (m.sans.has('solide') ? 0 : 3)) * regime(t)
      for (const _ of d.etalonner(['pied', 'ciel'].map((vue) => ({ vue, dessiner: () => void (t += cout()) })), () => {}, () => {})) t = Math.ceil(t / 16.7 + 1e-6) * 16.7
      horloge.mockRestore()
      const p = d.etalon.ciel.poids!
      expect(p['image entière, ms']).toBeGreaterThan(9)
      for (const [nom, v] of [['ombres', 20], ['bâti', 30], ['herbe', 10], ['gens', 0], ['tout le décor', 60], ['neuf points sur dix', 0]] as const) expect(Math.abs(p[nom] - v), nom).toBeLessThan(3)
      expect(d.etalon.pied.poids).toBeUndefined()
      expect(m.sans.size).toBe(0)
      expect(m.sondable).toBe(true)
    }
  })
})
