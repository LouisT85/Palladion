import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ANCIEN_STORAGE_KEY,
  BUILDING_IDS,
  FAVEUR_MAX,
  OFFLINE_CAP_MS,
  RES,
  STOCKAGE,
  STORAGE_KEY,
} from './data'
import { HERO_IDS } from './heros'
import { maintenant } from './horloge'
import { demarrerSiege } from './siege'
import { jourDe, rendement, tauxParMinute, useGame, type GameState } from './store'
import type { BuildingId, BuildingState, ResourceId, Villageois } from './types'

/*
 * Le village dort quand le joueur n'est pas là (voir horloge.ts) : au retour, ses
 * récoltes sont rentrées et RIEN d'autre n'a bougé. Ce fichier recharge de vraies
 * sauvegardes et vérifie les deux moitiés de cette promesse.
 *
 * Deux règles de conduite s'y appliquent :
 *
 * - Chaque chargement repart d'un store et d'un disque neufs (`rechargerApres`
 *   remet tout à zéro avant de poser sa sauvegarde), pour qu'aucun test ne
 *   dépende de celui qui l'a précédé ni de l'ordre du fichier.
 *
 * - Les nombres attendus sont écrits en clair (« 3,5 de cueillette × 0,89
 *   d'ambiance × 1,05 de printemps ») plutôt que recalculés depuis les tables :
 *   un test qui rappelle la formule qu'il vérifie ne vérifie rien.
 *
 * Note d'environnement : sous Vitest, `import.meta.env.MODE` vaut 'test', donc
 * MODE_TEST est VRAI. Cela ne concerne que `payer()` et le tick (qui remplit les
 * coffres à ras bord) ; `crediterAbsence` n'en tient aucun compte, et les
 * montants exacts vérifiés plus bas le prouvent : si la résolution hors-ligne se
 * mettait à recopier le tick, les stocks sauteraient au plafond de l'agora et
 * la moitié de ce fichier rougirait.
 */

/** bâtiments au complet - sans agora debout, la capacité de stockage serait nulle */
function niveaux(n: Partial<Record<BuildingId, number>>): Record<BuildingId, BuildingState> {
  const out = {} as Record<BuildingId, BuildingState>
  for (const b of BUILDING_IDS) out[b] = { level: n[b] ?? (b === 'agora' ? 1 : 0) }
  return out
}

/**
 * Village de référence : greniers spacieux, printemps clair, aucun assaut à
 * l'horizon et une population déjà au plafond des maisons - de sorte que rien
 * ne bouge sinon ce que le test cherche à éprouver.
 *
 * Le ciel et la date de fondation sont posés explicitement : `crediterAbsence`
 * ne fait pas tourner le calendrier, toute la production d'une absence sort donc
 * à la saison et à la météo du moment du départ. Les figer est la seule façon
 * d'obtenir deux fois le même chiffre.
 */
function socle(): Partial<GameState> {
  const now = Date.now()
  return {
    createdAt: now - 60_000,
    buildings: niveaux({ agora: 4 }),
    resources: { bois: 100, pierre: 100, grain: 100, bronze: 100 },
    faveur: 0,
    pop: 7,
    villageois: [],
    army: { lancier: 0, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0 },
    recruitQueue: [],
    morale: 52,
    moraleMods: [],
    saison: 'printemps',
    meteo: 'clair',
    wallHp: 0,
    tours: 0,
    brechesMur: [],
    incomingWave: null,
    incomingFronts: null,
    defRecompense: null,
    warned: false,
    pendingEffects: [],
    reports: [],
    stats: { repousses: 0, perdus: 0, evenements: 0 },
    droughtUntil: 0,
    nextAttackAt: now + 6 * 3_600_000,
    nextPopAt: now + 6 * 3_600_000,
    lastEventAt: now,
    nextDesertAt: 0,
    tutoriel: 0,
  }
}

/**
 * Cueillette de base au socle, par minute : 3,5 🪵 (BASE_PROD) × 0,89
 * d'ambiance (moral 52) × 1,05 de printemps clair. Sert de référence aux
 * quelques montants vérifiés au centième - si l'un de ces trois facteurs bouge,
 * on veut le savoir ici aussi, car le hors-ligne promet au joueur le taux que
 * le HUD affiche.
 */
const BOIS_PAR_MIN = 3.5 * 0.89 * 1.05

/** remet le store et le disque à neuf */
function reinitialiser(): void {
  useGame.getState().reset()
  localStorage.clear()
}

/** le joueur ferme la page, et la rouvre plus tard */
function rouvrirApres(absenceMs: number): GameState {
  useGame.getState().save()
  vi.setSystemTime(Date.now() + absenceMs)
  useGame.getState().init()
  return useGame.getState()
}

/** pose l'état voulu sur un village neuf, puis l'abandonne pendant `absenceMs` */
function rechargerApres(absenceMs: number, patch: Partial<GameState>): GameState {
  reinitialiser()
  useGame.setState({ mode: 'bac-a-sable', ...patch })
  return rouvrirApres(absenceMs)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  reinitialiser()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('production pendant l’absence', () => {
  it('ne crédite jamais plus de huit heures de récolte', () => {
    const quatreHeures = rechargerApres(4 * 3_600_000, socle()).resources.bois - 100
    const huitHeures = rechargerApres(OFFLINE_CAP_MS, socle()).resources.bois - 100
    const troisJours = rechargerApres(3 * 24 * 3_600_000, socle()).resources.bois - 100

    // en deçà du plafond la récolte est strictement proportionnelle à l'absence
    expect(huitHeures).toBeCloseTo(quatreHeures * 2, 1)
    // et au-delà, plus rien ne s'ajoute : c'est la seule chose qui empêche une
    // semaine de vacances de remplir les greniers d'un coup
    expect(troisJours).toBe(huitHeures)
    // l'agora de niveau 4 est assez vaste pour que rien ne soit écrêté ici :
    // le plafond mesuré est bien celui du temps, pas celui du stock
    expect(100 + huitHeures).toBeLessThan(STOCKAGE[4])
  })

  it('compte les bras au travail, comme le fait le HUD', () => {
    /*
     * Le tick ne fait produire un atelier qu'au prorata de ses postes tenus. Si
     * la résolution hors-ligne l'oubliait, dormir vaudrait mieux que jouer : un
     * camp de bûcherons désert rapporterait la nuit ce qu'il ne rapporte pas le
     * jour. On compare donc deux villages qui ne diffèrent que par UN poste.
     */
    const bucheron: Villageois = { id: 'v1', nom: 'Nikandros', poste: 'scierie', metier: 'scierie' }
    const village = { ...socle(), buildings: niveaux({ agora: 4, scierie: 2 }) }

    const tenu = rechargerApres(10 * 60_000, { ...village, villageois: [bucheron] })
    // deux postes ouverts au niveau 2, un seul pourvu : l'atelier tourne à moitié
    expect(rendement(tenu, 'scierie')).toBe(0.5)
    const gainTenu = tenu.resources.bois - 100

    const desert = rechargerApres(10 * 60_000, { ...village, villageois: [{ ...bucheron, poste: null }] })
    expect(rendement(desert, 'scierie')).toBe(0)
    const gainDesert = desert.resources.bois - 100

    /*
     * 3,5 de cueillette seule contre 3,5 + la moitié des 17 🪵/min d'une scierie
     * de niveau 2. Le rapport ne dépend ni de l'ambiance ni de la saison, qui se
     * simplifient : il ne mesure que la prise en compte du poste.
     */
    expect(gainTenu / gainDesert).toBeCloseTo((3.5 + 17 * 0.5) / 3.5, 2)
  })

  it('rend exactement le taux par minute affiché dans le HUD', () => {
    const absence = 20 * 60_000
    reinitialiser()
    useGame.setState({ ...socle(), mode: 'bac-a-sable' })
    // le HUD promet ce taux au joueur : l'absence doit tenir cette promesse
    const taux = tauxParMinute(useGame.getState())
    const avant = { ...useGame.getState().resources }
    const apres = rouvrirApres(absence).resources
    for (const r of Object.keys(RES) as ResourceId[]) {
      expect(apres[r]).toBeCloseTo(avant[r] + taux[r] * 20, 1)
    }

    // et ce taux est bien celui des tables, pas un raccourci maison
    expect(apres.bois - avant.bois).toBeCloseTo(BOIS_PAR_MIN * 20, 1)
    /*
     * Les bouches à nourrir se retranchent APRÈS la saison : sept villageois
     * mangent 1,75 🌾/min, et pas 1,75 × 1,3 sous prétexte que le printemps est
     * généreux. Confondre les deux fausserait tout l'équilibre du grenier.
     */
    expect(apres.grain - avant.grain).toBeCloseTo((3.5 * 0.89 * 1.3 - 7 * 0.25) * 20, 1)
    // sans forge ni port, le bronze ne sort pas de terre tout seul
    expect(apres.bronze).toBe(avant.bronze)
  })

  it('n’entasse pas au-delà de ce que l’agora peut garder', () => {
    const maigre = rechargerApres(OFFLINE_CAP_MS, {
      ...socle(),
      buildings: niveaux({ agora: 2 }),
      resources: { bois: 10, pierre: 10, grain: 10, bronze: 10 },
    })
    expect(maigre.resources.bois).toBe(STOCKAGE[2])
    expect(maigre.resources.pierre).toBe(STOCKAGE[2])

    /*
     * Le même village avec une agora de plus : le bois butte sur le nouveau
     * plafond, la pierre - qui sort deux fois moins vite - n'y arrive pas. Sans
     * ce second chargement, un écrêtage figé sur une constante passerait.
     */
    const vaste = rechargerApres(OFFLINE_CAP_MS, {
      ...socle(),
      buildings: niveaux({ agora: 3 }),
      resources: { bois: 10, pierre: 10, grain: 10, bronze: 10 },
    })
    expect(vaste.resources.bois).toBe(STOCKAGE[3])
    expect(vaste.resources.pierre).toBeGreaterThan(STOCKAGE[2])
    expect(vaste.resources.pierre).toBeLessThan(STOCKAGE[3])
  })

  it('partir ne coûte jamais rien : une garnison affamée n’entame pas le grenier', () => {
    // quarante lanciers mangent 20 🌾/min : les champs ne suivent pas
    const s = rechargerApres(4 * 3_600_000, {
      ...socle(),
      resources: { bois: 50, pierre: 50, grain: 80, bronze: 0 },
      army: { lancier: 40, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0 },
    })
    expect(tauxParMinute(s).grain).toBeLessThan(0)
    expect(s.resources.grain).toBe(80)
    expect(s.offlineSummary!.gains.map((g) => g.quoi)).toEqual(['bois', 'pierre'])
  })

  it('écrête la faveur du temple à la jauge, et ne l’invente pas sans temple', () => {
    // temple de niveau 1 : 1,2 faveur par minute
    const dixMinutes = rechargerApres(10 * 60_000, {
      ...socle(),
      buildings: niveaux({ agora: 2, temple: 1 }),
    })
    expect(dixMinutes.faveur).toBeCloseTo(1.2 * 10, 1)

    // huit heures en donneraient 576 : la jauge ne dépasse jamais son maximum
    const nuitEntiere = rechargerApres(OFFLINE_CAP_MS, {
      ...socle(),
      buildings: niveaux({ agora: 2, temple: 1 }),
    })
    expect(nuitEntiere.faveur).toBe(FAVEUR_MAX)

    // sans autel, les dieux n'ont rien à entendre : la faveur ne bouge pas
    const sansTemple = rechargerApres(OFFLINE_CAP_MS, { ...socle(), faveur: 17 })
    expect(sansTemple.faveur).toBe(17)
  })

  it('ne fabrique rien quand la sauvegarde vient du futur', () => {
    /*
     * Un joueur qui remet son horloge en arrière (ou une machine qui se
     * resynchronise) relit une sauvegarde postérieure au présent. Sans le
     * plancher à zéro sur `dt`, l'écart négatif retirerait des ressources et
     * ferait reculer les chantiers - une partie détruite par un fuseau horaire.
     */
    const s = rechargerApres(-3_600_000, socle())
    expect(s.offlineSummary).toBeNull()
    expect(s.resources).toEqual({ bois: 100, pierre: 100, grain: 100, bronze: 100 })
    expect(s.faveur).toBe(0)
  })
})

describe('une réserve qui déborde l’entrepôt', () => {
  it('garde ce qui dépasse, sans rien y ajouter : une récompense ne se reprend pas', () => {
    const s = rechargerApres(120_000, {
      ...socle(),
      buildings: niveaux({ agora: 1 }),
      resources: { bois: 480, pierre: 340, grain: 100, bronze: 100 },
    })
    expect(s.resources.bois).toBe(480)
    // l'autre se remplit, et s'arrête au bord
    expect(s.resources.pierre).toBeGreaterThan(340)
    expect(s.resources.pierre).toBeLessThanOrEqual(350)
  })
})

describe('le village a dormi : rien d’autre n’a bougé', () => {
  /** tout ce qui peut échoir pendant une nuit, échéances comprises */
  function nuitChargee(): Partial<GameState> {
    const now = Date.now()
    const buildings = niveaux({ agora: 3, remparts: 1, caserne: 2, maisons: 2 })
    buildings.remparts = { level: 1, targetLevel: 2, busyUntil: now + 60_000 }
    return {
      ...socle(),
      buildings,
      tutoriel: null,
      wallHp: 30,
      army: { lancier: 6, archer: 0, hoplite: 5, frondeur: 0, peltaste: 0, belier: 0, char: 0 },
      recruitQueue: [{ unit: 'archer', restant: 5, finishAt: now + 10_000 }],
      incomingWave: [{ enemy: 'guerrier', count: 30 }],
      incomingFronts: ['porte'],
      incomingChampion: 'achille',
      warned: true,
      nextAttackAt: now + 90_000,
      nextPopAt: now + 20_000,
      droughtUntil: now + 120_000,
      pendingEffects: [{ at: now + 30_000, type: 'trahison-refugies' }],
      moraleMods: [{ id: 'm-deuil', label: 'Deuil', delta: -10, expiresAt: now + 60_000 }],
    }
  }

  it('l’assaut attendait le joueur : ni mort, ni vol, ni brèche, et le même délai au retour', () => {
    const s = rechargerApres(OFFLINE_CAP_MS, nuitChargee())
    expect(s.stats).toMatchObject({ repousses: 0, perdus: 0 })
    expect([s.army.lancier, s.army.hoplite, s.pop, s.wallHp]).toEqual([6, 5, 7, 30])
    expect(s.brechesMur).toEqual([])
    expect(s.incomingWave).toEqual([{ enemy: 'guerrier', count: 30 }])
    expect(s.incomingChampion).toBe('achille')
    expect(s.nextAttackAt - maintenant()).toBeCloseTo(90_000, -2)

    // et le premier battement du retour ne rattrape rien non plus
    useGame.getState().tick()
    expect(useGame.getState().battle).toBeNull()
  })

  it('chantier, recrues, naissance, sécheresse et trahison reprennent où on les avait laissés', () => {
    const s = rechargerApres(OFFLINE_CAP_MS, nuitChargee())
    expect(s.buildings.remparts.level).toBe(1)
    const restent = [s.buildings.remparts.busyUntil!, s.recruitQueue[0].finishAt, s.nextPopAt, s.droughtUntil, s.pendingEffects[0].at, s.moraleMods[0].expiresAt!]
    expect(restent.map((t) => Math.round((t - maintenant()) / 1000))).toEqual([60, 10, 20, 120, 30, 60])
    expect(s.recruitQueue[0].restant).toBe(5)
    // le calendrier aussi : on rentre le jour où l'on est parti
    expect(jourDe(s)).toBe(1)
  })

  it('un assaut imminent laisse le temps de reprendre ses esprits', () => {
    const s = rechargerApres(OFFLINE_CAP_MS, { ...nuitChargee(), nextAttackAt: Date.now() + 2_000 })
    expect(s.nextAttackAt - maintenant()).toBeCloseTo(60_000, -2)
  })

  it('le siège sans fin ne récolte pas dans le dos de ses vagues', () => {
    const s = rechargerApres(OFFLINE_CAP_MS, { ...socle(), mode: 'siege', siege: demarrerSiege(Date.now(), 0) })
    expect(s.resources.bois).toBe(100)
    expect(s.offlineSummary).toBeNull()
  })

  it('quitter et revenir dix fois rapporte autant qu’une seule absence', () => {
    const une = rechargerApres(20 * 60_000, socle()).resources.bois
    let s = rechargerApres(2 * 60_000, socle())
    for (let i = 0; i < 9; i++) s = rouvrirApres(2 * 60_000)
    expect(s.resources.bois).toBeCloseTo(une, 1)
  })
})

describe('la fenêtre du retour', () => {
  it('se tait pour un message lu, mais la récolte rentre quand même', () => {
    const bref = rechargerApres(50_000, socle())
    expect(bref.offlineSummary).toBeNull()
    expect(bref.resources.bois).toBeGreaterThan(100)
    expect(rechargerApres(70_000, socle()).offlineSummary).not.toBeNull()
  })

  it('énumère ce qui a poussé, et rien d’autre', () => {
    const { ms, gains } = rechargerApres(3 * 60_000, socle()).offlineSummary!
    expect(ms).toBeCloseTo(3 * 60_000, -2)
    // le bronze n'a pas bougé d'une unité : « +0 » ferait douter du reste
    expect(gains.map((g) => g.quoi)).toEqual(['bois', 'pierre', 'grain'])
  })

  it('ne s’ouvre pas pour ne rien dire', () => {
    const s = rechargerApres(2 * 60_000, {
      ...socle(),
      buildings: niveaux({ agora: 1 }),
      resources: { bois: STOCKAGE[1], pierre: STOCKAGE[1], grain: STOCKAGE[1], bronze: STOCKAGE[1] },
    })
    expect(s.offlineSummary).toBeNull()
  })
})

describe('chargement de la sauvegarde', () => {
  it('recharge une sauvegarde de deux champs sans perdre le reste du village', () => {
    // c'est le contrat sur lequel repose scripts/captures.mjs : poser deux
    // champs, recharger, et retrouver une partie complète et jouable
    const now = Date.now()
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ pop: 12, faveur: 42 }))
    useGame.getState().init()
    const s = useGame.getState()

    expect(s.pop).toBe(12)
    expect(s.faveur).toBe(42)
    expect(Object.keys(s.buildings).sort()).toEqual([...BUILDING_IDS].sort())
    expect(s.buildings.agora.level).toBe(1)
    expect(Object.keys(s.heros).sort()).toEqual([...HERO_IDS].sort())
    // le village est jouable : de quoi bâtir, de quoi manger, un moral, et le
    // temps de souffler avant le premier assaut
    expect(s.resources).toEqual({ bois: 330, pierre: 180, grain: 220, bronze: 24 })
    expect(s.morale).toBe(52)
    expect(s.nextAttackAt).toBeGreaterThan(now + 6 * 60_000)
    // sans `lastSeen`, il n'y a pas d'absence à raconter
    expect(s.offlineSummary).toBeNull()
    // sans `tutoriel`, la partie est réputée commencée : les dilemmes peuvent tomber
    expect(s.tutorialDone).toBe(true)

    // et le disque contient de nouveau une sauvegarde entière
    const resauve = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Partial<GameState>
    expect(resauve.pop).toBe(12)
    expect(Object.keys(resauve.buildings!).sort()).toEqual([...BUILDING_IDS].sort())
    expect(Object.keys(resauve.heros!).sort()).toEqual([...HERO_IDS].sort())
  })

  it('compte l’absence d’une sauvegarde d’avant l’horloge, qui n’a que son dernier battement', () => {
    const parti = Date.now() - 2 * 60_000
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lastSeen: parti, pop: 3, morale: 70 }))
    useGame.getState().init()
    const s = useGame.getState()

    /*
     * La cueillette tourne même sur un village entièrement neuf, et au moral
     * SAUVÉ (70 → ×1,025), pas à celui de l'état initial : 3,5 🪵/min × 1,025 ×
     * 1,05 de printemps, deux minutes durant.
     */
    expect(s.resources.bois).toBeCloseTo(330 + 3.5 * 1.025 * 1.05 * 2, 1)
    expect(s.offlineSummary!.ms).toBe(2 * 60_000)
    expect([s.pop, s.morale]).toEqual([3, 70])
    expect(s.lastSeen).toBe(parti)
  })

  it('reprend une sauvegarde de l’époque ILION et la migre sous la nouvelle clé', () => {
    /*
     * Le jeu s'est appelé ILION. Les parties de ces joueurs doivent survivre au
     * changement de nom : on lit l'ancienne clé, on réécrit sous la nouvelle, et
     * l'ancienne disparaît seulement APRÈS - jamais de fenêtre sans sauvegarde.
     */
    localStorage.setItem(ANCIEN_STORAGE_KEY, JSON.stringify({ pop: 9, faveur: 33, tours: 2 }))
    useGame.getState().init()
    const s = useGame.getState()

    expect(s.pop).toBe(9)
    expect(s.faveur).toBe(33)
    expect(s.tours).toBe(2)
    expect(localStorage.getItem(ANCIEN_STORAGE_KEY)).toBeNull()
    const migree = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Partial<GameState>
    expect(migree.pop).toBe(9)
    expect(migree.tours).toBe(2)
  })

  it('repart sur une partie neuve plutôt que de planter sur une sauvegarde illisible', () => {
    localStorage.setItem(STORAGE_KEY, '{ceci n’est pas du JSON')
    // un état de jeu bien avancé, qui ne doit rien laisser derrière lui
    useGame.setState({ pop: 99, faveur: 88, tutoriel: 5, resources: { bois: 9, pierre: 9, grain: 9, bronze: 9 } })
    expect(() => useGame.getState().init()).not.toThrow()

    const s = useGame.getState()
    expect(s.pop).toBe(7)
    expect(s.faveur).toBe(10)
    expect(s.resources).toEqual({ bois: 330, pierre: 180, grain: 220, bronze: 24 })
    /*
     * Et l'on repose la question du mode : bac à sable ou campagne. C'est le
     * choix qui lance ensuite la leçon de Zeus ou l'acte I - d'où un tutoriel
     * encore à `null` à cet instant précis.
     */
    expect(s.mode).toBeNull()
    expect(s.tutoriel).toBeNull()
    expect(s.offlineSummary).toBeNull()
  })
})
