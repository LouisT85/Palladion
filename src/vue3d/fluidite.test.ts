import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ecouter, Fluidite, journal, MAX_FAITS, MAX_RELEVES_FLUIDITE, type Contexte, type Source } from './fluidite'

const calme: Contexte = { vue: 'chef', bataille: false, chantiers: 0, fenetre: null, vitesse: 1, ciel: 'clair, ete' }
const scene = (): Source => ({ m: { gpu: 5, qualite: 3, puce: 'Carte d’essai', traine: { phase: 0 } }, dosage: { echelle: 1 }, regard: { mode: 'pied', px: 0, pz: 0, allure: 0 } })

describe('le journal de fluidité', () => {
  let t = 0
  let j: Fluidite
  let src: Source
  const jouer = (n: number, d = 16, c = calme) => {
    for (let i = 0; i < n; i++) j.image((t += d), 3, src, c)
  }
  const lire = () => JSON.parse(j.exporter()).sessions
  beforeEach(() => {
    localStorage.clear()
    t = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => t)
    j = new Fluidite()
    src = scene()
  })

  it('relève la cadence toutes les cinq secondes', () => {
    jouer(700)
    const [s] = lire()
    expect(s.releves).toHaveLength(2)
    expect(s.releves[0]).toMatchObject({ ips: 62.5, pire: 16, lentes: 0, gpu: 5, vue: 'chef' })
    expect(s.machine.carte).toBe('Carte d’essai')
    expect(s.resume[0]).toMatchObject({ situation: 'chef, clair, ete', ips: 62.5 })
  })
  it('dit ce que l’épreuve du lancement a pensé des ombres', () => {
    jouer(3)
    expect(lire()[0].machine).not.toHaveProperty('ombres')
    src.m.verdict = { ombres: 'saines', recopie: 'couche 0' }
    jouer(3)
    expect(lire()[0].machine).toMatchObject({ carte: 'Carte d’essai', ombres: 'saines', recopie: 'couche 0' })
  })
  it('retient un gros à-coup, même au-delà de 250 ms, et ce qui le précède', () => {
    jouer(50)
    jouer(1, 16, { ...calme, chantiers: 1 })
    jouer(1, 400, { ...calme, chantiers: 1 })
    jouer(1, 80, { ...calme, chantiers: 1 })
    const [s] = lire()
    expect(s.acoups).toHaveLength(1)
    expect(s.acoups[0]).toMatchObject({ ms: 400, n: 2, chantiers: 1, apres: 'un chantier s’ouvre' })
  })
  it('ne prend pas une pause pour un à-coup', () => {
    jouer(50)
    j.suspendre()
    jouer(1, 60000)
    jouer(5)
    expect(lire()[0].acoups).toHaveLength(0)
  })
  it('note les changements de qualité et les erreurs', () => {
    jouer(5)
    src.m.qualite = 2
    jouer(1)
    j.erreur('essai', new Error('la toile brûle'))
    const [s] = lire()
    expect(s.evenements[0].quoi).toBe('qualité 3 (x1) vers 2 (x1), réglage automatique')
    expect(s.erreurs[0].quoi).toContain('la toile brûle')
  })
  it('mesure le pas du chef et le saut de sa cape, sans compter un fondu', () => {
    jouer(5)
    src.regard.px = 0.4
    src.m.traine = { phase: 0.5 }
    jouer(1)
    src.regard.px = 60
    jouer(320)
    const r = lire()[0].releves[0]
    expect(r.pas).toBe(0.4)
    expect(r.cape).toBeCloseTo(0.49, 2)
  })
  it('garde la session précédente après un rechargement, et pas plus de trois', () => {
    for (let i = 0; i < 5; i++) {
      j = new Fluidite()
      j.evenement(`session ${i}`)
      j.ecrire()
    }
    expect(lire().map((s: { evenements: { quoi: string }[] }) => s.evenements[0].quoi)).toEqual(['session 4', 'session 3', 'session 2'])
  })
  it('reste borné', () => {
    jouer(MAX_RELEVES_FLUIDITE + 20, 5001)
    for (let i = 0; i < MAX_FAITS + 20; i++) j.evenement('x')
    const [s] = lire()
    expect(s.releves).toHaveLength(MAX_RELEVES_FLUIDITE)
    expect(s.evenements).toHaveLength(MAX_FAITS)
    expect(localStorage.getItem('palladion-fluidite')!.length).toBeLessThan(300000)
  })
  it('note l’essoufflement du processeur quand le navigateur sait le dire, une fois par état', () => {
    let dire: (l: { state: string }[]) => void = () => {}
    const debrancher = vi.fn()
    vi.stubGlobal('PressureObserver', class {
      constructor(f: typeof dire) { dire = f }
      observe = () => Promise.reject(new Error('refusé'))
      disconnect = debrancher
    })
    const note = vi.spyOn(journal, 'evenement').mockImplementation(() => {})
    const fin = ecouter()
    for (const state of ['nominal', 'nominal', 'serious', 'serious', 'nominal']) dire([{ state }])
    dire([])
    expect(note.mock.calls.map(([q]) => q)).toEqual(['processeur à l’aise', 'processeur sous pression', 'processeur à l’aise'])
    fin()
    expect(debrancher).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
    note.mockRestore()
    // un navigateur qui ne sait rien en dire n'empêche rien
    expect(() => ecouter()()).not.toThrow()
  })
  it('dit le temps qu’il fait, et sépare l’averse du beau temps', () => {
    jouer(320)
    jouer(320, 25, { ...calme, ciel: 'pluie, ete' })
    const [s] = lire()
    expect(s.evenements.map((e: { quoi: string }) => e.quoi)).toEqual(['ciel : pluie, ete'])
    expect(s.resume.map((r: { situation: string }) => r.situation)).toEqual(['chef, clair, ete', 'chef, pluie, ete'])
  })
  it('note que le jeu quitte l’écran puis y revient, sans compter le trou', () => {
    // rien ne s'est encore dessiné : il n'y a pas de session à commenter
    j.ecran(true)
    jouer(5)
    j.ecran(true)
    t += 60000
    j.ecran(false)
    jouer(5)
    jouer(1, 120)
    const [s] = lire()
    expect(s.evenements.map((e: { quoi: string }) => e.quoi)).toEqual(['le jeu quitte l’écran', 'le jeu revient à l’écran'])
    expect(s.acoups).toHaveLength(1)
    expect(s.acoups[0]).toMatchObject({ ms: 120, apres: 'le jeu revient à l’écran' })
  })
  it('un stockage plein ne casse rien', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('plein')
    })
    jouer(400)
    expect(lire()[0].releves).toHaveLength(1)
  })
})
