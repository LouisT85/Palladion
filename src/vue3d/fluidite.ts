import { BUILDING_IDS } from '../game/data'
import { useGame } from '../game/store'
import { qualiteChoisie } from './dosage'

/*
 * Le journal de fluidité : ce que le joueur a vraiment vu passer à l'écran.
 *
 * Le moteur mesure déjà sa cadence pour régler sa qualité, puis oublie tout, et
 * il écarte les images de plus de 250 ms : justement celles qu'on remarque. Ici
 * on compte TOUT, un relevé toutes les cinq secondes et chaque à-coup à part.
 *
 * Rien ne quitte le navigateur : le joueur exporte un fichier s'il le veut. Tout
 * est borné, et l'écriture est rare, pour ne pas causer ce qu'on mesure.
 */

const CLE = 'palladion-fluidite'
const CLE_AVANT = 'palladion-fluidite-avant'
const PERIODE = 5000
const ECRITURE = 30000
/** une heure de relevés */
export const MAX_RELEVES_FLUIDITE = 720
export const MAX_FAITS = 200
const SESSIONS_AVANT = 2
/** au-delà, l'œil voit l'image s'arrêter */
const ACOUP = 50

/** ce qu'on lit d'une scène 3D, la cité comme l'expédition */
export interface Source {
  m: { gpu: number | null; retour?: number | null; qualite: number; puce: string; traine: { phase: number } | null; verdict?: { ombres: string; recopie: string } | null }
  dosage: { echelle: number; etalon?: object; pas?: number; motif?: string }
  regard: { mode: string; px: number; pz: number; allure: number }
}
export interface Contexte {
  vue: string
  bataille: boolean
  chantiers: number
  fenetre: string | null
  vitesse: number
  /** le temps qu'il fait et la saison : une averse a longtemps coûté les trois quarts d'une image */
  ciel: string
}
export interface Releve extends Contexte {
  /** secondes depuis l'ouverture de la session */
  t: number
  images: number
  ips: number
  mediane: number
  pire: number
  /** images de plus de 33 ms */
  lentes: number
  /** calcul du jeu par image, moyenne et pire */
  cpu: number
  cpuPire: number
  gpu: number | null
  /** faute de `gpu` : ce que la carte met à rendre une image, depuis qu'on a commencé à la commander */
  retour?: number
  qualite: number
  echelle: number
  /** le chef : allure, plus grand pas et plus grand saut d'ondulation de la cape en une image */
  allure: number
  pas: number
  cape: number
}
export interface Acoup extends Contexte {
  t: number
  ms: number
  /** à-coups rapprochés comptés ensemble */
  n: number
  cpu: number
  /** tâche longue signalée par le navigateur, hors de l'image ou non */
  tache?: number
  qualite: number
  apres?: string
}
interface Fait {
  t: number
  quoi: string
}
export interface Session {
  debut: string
  machine: Record<string, string | number | null>
  /** ce que la carte met à dessiner chaque vue, mesuré à l'ouverture : voir Dosage.etalonner */
  etalon?: object
  releves: Releve[]
  acoups: Acoup[]
  evenements: Fait[]
  erreurs: Fait[]
}
export interface Direct {
  ips: number
  pire: number
  gpu: number | null
  cpu: number
  qualite: number
  echelle: number
  acoups: number
}

const r1 = (v: number) => Math.round(v * 10) / 10
const r2 = (v: number) => Math.round(v * 100) / 100
const milieu = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0
function ajouter<T>(l: T[], v: T, max: number): void {
  l.push(v)
  if (l.length > max) l.splice(0, l.length - max)
}

/** par vue et par situation : ce qu'on lit d'abord ; les sessions d'avant ne disaient pas le temps qu'il faisait */
export function resumer(releves: Releve[]) {
  const groupes = new Map<string, Releve[]>()
  for (const r of releves) {
    const k = `${r.vue}${r.bataille ? ', bataille' : ''}${r.ciel ? `, ${r.ciel}` : ''}`
    groupes.set(k, [...(groupes.get(k) ?? []), r])
  }
  return [...groupes].map(([situation, l]) => {
    const images = l.reduce((n, r) => n + r.images, 0)
    const gpu = l.flatMap((r) => (r.gpu === null ? [] : [r.gpu]))
    const retour = l.flatMap((r) => r.retour ?? [])
    return {
      situation,
      images,
      ips: r1(images / l.reduce((s, r) => s + r.images / r.ips, 0)),
      ipsPire5s: Math.min(...l.map((r) => r.ips)),
      pire: Math.max(...l.map((r) => r.pire)),
      lentesPourCent: r1((l.reduce((n, r) => n + r.lentes, 0) / images) * 100),
      gpu: gpu.length ? r1(milieu(gpu)) : null,
      ...(retour.length ? { retour: r1(milieu(retour)) } : {}),
    }
  })
}

export class Fluidite {
  private session: Session | null = null
  private origine = 0
  private dernier = 0
  private ecrit = 0
  private normale = 16
  private cpuAvant = 0
  private durees: number[] = []
  private cumul = 0
  private cpus: number[] = []
  private recentes: number[] = []
  private pas = 0
  private cape = 0
  private chef: { x: number; z: number; phase: number | null } | null = null
  private avant: { c: Contexte; qualite: number; echelle: number } | null = null
  private mesure: { gpu: number | null; cpu: number; qualite: number; echelle: number } | null = null
  private vu = -1e9
  private finAcoup = -1e9

  private ouvrir(): Session {
    if (this.session) return this.session
    this.origine = performance.now()
    this.ecrit = this.origine
    // la session d'avant passe derrière : on peut recharger la page puis exporter
    try {
      const passee = localStorage.getItem(CLE)
      if (passee) localStorage.setItem(CLE_AVANT, JSON.stringify([...this.lire(CLE_AVANT), JSON.parse(passee)].slice(-SESSIONS_AVANT)))
    } catch {
      // stockage plein, refusé ou illisible : le journal se tient en mémoire
    }
    return (this.session = {
      debut: new Date().toISOString(),
      machine: {
        carte: null,
        navigateur: navigator.userAgent,
        coeurs: navigator.hardwareConcurrency ?? null,
        fenetre: `${innerWidth} x ${innerHeight}`,
        densite: devicePixelRatio,
      },
      releves: [],
      acoups: [],
      evenements: [],
      erreurs: [],
    })
  }
  private lire(cle: string): Session[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(cle) ?? '[]')
      return Array.isArray(v) ? v : []
    } catch {
      return []
    }
  }
  private temps(): number {
    return r1((performance.now() - this.origine) / 1000)
  }

  /** une image vient d'être dessinée : son heure, et le temps que le jeu y a passé */
  image(ms: number, cpu: number, src: Source, c: Contexte): void {
    const s = this.ouvrir()
    s.machine.carte = src.m.puce
    // ce que l'épreuve du lancement a dit des cartes d'ombre : voir epreuve.ts
    if (src.m.verdict) Object.assign(s.machine, src.m.verdict)
    // la cité et l'expédition ont chacune la leur
    s.etalon = { ...s.etalon, ...src.dosage.etalon }
    this.changements(c, src)
    this.vu = performance.now()
    const d = this.dernier ? ms - this.dernier : 0
    this.dernier = ms
    this.suivreChef(src)
    const cpuAvant = this.cpuAvant
    this.cpuAvant = cpu
    if (d <= 0) return
    // l'intervalle qui s'achève porte le travail de l'image précédente
    if (d > ACOUP && d > this.normale * 2) this.noterAcoup(ms, d, cpuAvant, src.m.qualite, c)
    this.durees.push(d)
    this.cpus.push(cpu)
    ajouter(this.recentes, d, 60)
    this.cumul += d
    this.mesure = { gpu: src.m.gpu, cpu, qualite: src.m.qualite, echelle: src.dosage.echelle }
    if (this.cumul >= PERIODE) this.relever(src, c)
    if (this.vu - this.ecrit > ECRITURE) this.ecrire()
  }

  private relever(src: Source, c: Contexte): void {
    const n = this.durees.length
    this.normale = milieu(this.durees)
    ajouter(
      this.ouvrir().releves,
      {
        t: this.temps(),
        ...c,
        images: n,
        ips: r1((n * 1000) / this.cumul),
        mediane: r1(this.normale),
        pire: Math.round(Math.max(...this.durees)),
        lentes: this.durees.filter((d) => d > ((src.dosage.pas ?? 1) > 1 ? 50 : 33.5)).length,
        cpu: r1(this.cpus.reduce((a, b) => a + b, 0) / n),
        cpuPire: r1(Math.max(...this.cpus)),
        gpu: src.m.gpu === null ? null : r1(src.m.gpu),
        ...(src.m.retour ? { retour: r1(src.m.retour) } : {}),
        qualite: src.m.qualite,
        echelle: src.dosage.echelle,
        allure: r2(src.regard.allure),
        pas: r2(this.pas),
        cape: r2(this.cape),
      },
      MAX_RELEVES_FLUIDITE,
    )
    this.vider()
  }
  private vider(): void {
    this.durees = []
    this.cpus = []
    this.cumul = this.pas = this.cape = 0
  }

  private suivreChef(src: Source): void {
    const { px: x, pz: z, mode } = src.regard
    const phase = src.m.traine?.phase ?? null
    const a = this.chef
    this.chef = mode === 'pied' ? { x, z, phase } : null
    if (!a || !this.chef) return
    const pas = Math.hypot(x - a.x, z - a.z)
    // au-delà, c'est un fondu qui l'a déposé ailleurs
    if (pas < 3) this.pas = Math.max(this.pas, pas)
    if (phase !== null && a.phase !== null) this.cape = Math.max(this.cape, Math.abs(Math.sin((phase - a.phase) / 2) * 2))
  }

  private noterAcoup(ms: number, d: number, cpu: number, qualite: number, c: Contexte): void {
    const s = this.ouvrir()
    const suite = s.acoups[s.acoups.length - 1]
    if (suite && ms - d - this.finAcoup < 500) {
      suite.n++
      if (d > suite.ms) {
        suite.ms = Math.round(d)
        suite.cpu = r1(cpu)
      }
    } else {
      const t = this.temps()
      const e = s.evenements[s.evenements.length - 1]
      ajouter(s.acoups, { t, ms: Math.round(d), n: 1, cpu: r1(cpu), qualite, ...c, ...(e && t - e.t < 2 + d / 1000 ? { apres: e.quoi } : {}) }, MAX_FAITS)
    }
    this.finAcoup = ms
  }

  private changements(c: Contexte, src: Source): void {
    const a = this.avant
    const { qualite } = src.m
    const { echelle } = src.dosage
    this.avant = { c, qualite, echelle }
    if (!a) return
    if (a.c.vue !== c.vue) this.evenement(`vue : ${a.c.vue} vers ${c.vue}`)
    if (a.c.bataille !== c.bataille) this.evenement(c.bataille ? 'la bataille commence' : 'la bataille finit')
    if (a.c.chantiers !== c.chantiers) this.evenement(c.chantiers > a.c.chantiers ? 'un chantier s’ouvre' : 'un chantier s’achève')
    if (a.c.ciel !== c.ciel) this.evenement(`ciel : ${c.ciel}`)
    if (a.c.fenetre !== c.fenetre) this.evenement(c.fenetre ? `ouvre : ${c.fenetre}` : `ferme : ${a.c.fenetre}`)
    if (a.qualite !== qualite || a.echelle !== echelle) this.evenement(`qualité ${a.qualite} (x${a.echelle}) vers ${qualite} (x${echelle}), ${qualiteChoisie() === 'auto' ? `réglage automatique${src.dosage.motif ? ` : ${src.dosage.motif}` : ''}` : 'choix du joueur'}`)
  }

  /** le jeu cesse de dessiner exprès : le trou qui suit n'est pas un à-coup */
  suspendre(): void {
    this.dernier = 0
    this.chef = null
  }
  /** le jeu quitte l'écran, ou y revient : l'à-coup du retour s'explique alors tout seul */
  ecran(parti: boolean): void {
    this.suspendre()
    if (!this.session) return
    this.evenement(parti ? 'le jeu quitte l’écran' : 'le jeu revient à l’écran')
    if (parti) this.ecrire()
  }
  evenement(quoi: string): void {
    const s = this.ouvrir()
    ajouter(s.evenements, { t: this.temps(), quoi }, MAX_FAITS)
  }
  erreur(ou: string, e: unknown): void {
    const s = this.ouvrir()
    ajouter(s.erreurs, { t: this.temps(), quoi: `${ou} : ${e instanceof Error ? `${e.message}\n${(e.stack ?? '').slice(0, 600)}` : String(e)}` }, 50)
    this.ecrire()
  }
  /** le navigateur signale, après coup, ce qui a bloqué la page */
  tacheLongue(debut: number, duree: number): void {
    const a = this.session?.acoups[this.session.acoups.length - 1]
    if (a && debut <= this.finAcoup && debut + duree > this.finAcoup - a.ms) a.tache = Math.max(a.tache ?? 0, Math.round(duree))
  }

  ecrire(): void {
    if (!this.session) return
    this.ecrit = performance.now()
    try {
      localStorage.setItem(CLE, JSON.stringify(this.session))
    } catch {
      // la place revient aux parties : on garde le journal en mémoire
      try {
        localStorage.removeItem(CLE_AVANT)
        localStorage.removeItem(CLE)
      } catch {
        // stockage refusé
      }
    }
  }

  /** pour le compteur ; null quand rien ne se dessine en 3D */
  direct(): Direct | null {
    if (!this.mesure || !this.recentes.length || performance.now() - this.vu > 2000) return null
    const total = this.recentes.reduce((a, b) => a + b, 0)
    return { ...this.mesure, ips: Math.round((this.recentes.length * 1000) / total), pire: Math.round(Math.max(...this.recentes)), acoups: this.session?.acoups.reduce((n, a) => n + a.n, 0) ?? 0 }
  }

  exporter(): string {
    const courante = this.ouvrir()
    this.ecrire()
    return JSON.stringify(
      {
        jeu: 'PALLADION',
        format: 1,
        exporte: new Date().toISOString(),
        unites: 'durées en ms ; t en secondes depuis le début de la session ; qualité de 0 à 3 ; pas en mètres, cape en radians, au pire sur une image',
        sessions: [...this.lire(CLE_AVANT), courante].map((s) => ({ ...s, resume: resumer(s.releves) })).reverse(),
      },
      null,
      1,
    )
  }
}

export const journal = new Fluidite()

/** la situation du moment, telle que le journal la retient */
export function contexte(vue: string): Contexte {
  const s = useGame.getState()
  return {
    vue,
    bataille: s.battle !== null || !!s.expedition,
    chantiers: BUILDING_IDS.filter((b) => s.buildings[b].targetLevel !== undefined).length,
    fenetre: s.panel ?? (s.selected ? `fiche ${s.selected}` : null),
    vitesse: s.vitesse,
    ciel: `${s.meteo}, ${s.saison}`,
  }
}

const PRESSIONS: Record<string, string> = { nominal: 'à l’aise', fair: 'occupé', serious: 'sous pression', critical: 'à bout' }
type Guetteur = new (f: (l: { state: string }[]) => void) => { observe: (source: string, o: { sampleInterval: number }) => Promise<void>; disconnect: () => void }
/**
 * Quand le navigateur sait dire que le processeur chauffe ou s'essouffle, on le note : une cadence qui
 * baisse au bout de dix minutes, sans rien de neuf à l'écran, ne se comprend pas autrement.
 */
function ausculter(): () => void {
  const G = (globalThis as { PressureObserver?: Guetteur }).PressureObserver
  if (!G) return () => {}
  let avant = ''
  try {
    const g = new G((l) => {
      const etat = l[l.length - 1]?.state
      if (!etat || etat === avant) return
      avant = etat
      journal.evenement(`processeur ${PRESSIONS[etat] ?? etat}`)
    })
    g.observe('cpu', { sampleInterval: 5000 }).catch(() => {})
    return () => g.disconnect()
  } catch {
    return () => {}
  }
}

/** les fautes, les blocages et la fermeture de la page ; rend de quoi tout débrancher */
export function ecouter(): () => void {
  const faute = (e: ErrorEvent) => journal.erreur('page', e.error ?? e.message)
  const promesse = (e: PromiseRejectionEvent) => journal.erreur('promesse', e.reason)
  // un onglet caché ne dessine plus : son absence n'est pas une lenteur
  const cache = () => journal.ecran(document.visibilityState === 'hidden')
  const part = () => journal.ecrire()
  window.addEventListener('error', faute)
  window.addEventListener('unhandledrejection', promesse)
  window.addEventListener('pagehide', part)
  document.addEventListener('visibilitychange', cache)
  let vigie: PerformanceObserver | null = null
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    vigie = new PerformanceObserver((l) => l.getEntries().forEach((e) => journal.tacheLongue(e.startTime, e.duration)))
    vigie.observe({ entryTypes: ['longtask'] })
  }
  const debrancher = ausculter()
  return () => {
    debrancher()
    window.removeEventListener('error', faute)
    window.removeEventListener('unhandledrejection', promesse)
    window.removeEventListener('pagehide', part)
    document.removeEventListener('visibilitychange', cache)
    vigie?.disconnect()
  }
}
