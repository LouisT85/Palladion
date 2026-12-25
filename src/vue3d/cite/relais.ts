import type { BuildingId } from '../../game/types'
import { batir, batirRemparts, inachever, type Decor } from '../cite'
import { Maillage, orienterBois, PAS } from '../maillage'
import { decouper, lieu, maniere, pieu, type Decoupe, type Mode } from '../morceaux'
import type { Saison3D } from '../plantes'
import { arpenter, echafauder, retenir, type Corps } from './chantier'
import type { Finition } from './commun'
import { appreter, aussitot } from './degats'
import { maconner } from './enceintes'
import type { Usure } from './macon'
import type { Payes } from './murs'

export type Edifice = Exclude<BuildingId, 'remparts'>
/** un maillage réduit à ce qui passe d'un fil à l'autre */
export interface Colis {
  data: ArrayBuffer
  n: number
  boite: [number, number, number, number, number, number]
  idx: Uint32Array
  bornes?: Maillage['bornes']
  /** le fil du bois est écrit, les triangles sont rangés : le fil de l'image n'a plus qu'à envoyer le tout à la carte */
  d?: Omit<Decoupe, 'ou'>
}
export interface Rendu {
  decor: Omit<Decor, 'm' | 'fins'> & { m: Colis; fins: { m: Colis; x: number; z: number }[] }
  corps: Corps[]
  bois: Colis
}
export interface Commande {
  decor: Decor
  bois: Maillage
}

export const emballer = (m: Maillage, range = false, mode?: Mode): Colis => {
  aussitot(appreter(m))
  let d: Colis['d']
  if (range) {
    orienterBois(m)
    const { boite, idx } = m.appret!
    // une fonction ne passe pas d'un fil à l'autre : `lieu` la refait de l'autre côté
    const { ou: _, ...reste } = decouper(m.tampon(), idx, idx.length, boite, m.bornes?.[2] === idx.length ? m.bornes : undefined, mode ?? maniere(boite, idx.length, 'bati'), true)
    d = reste
  }
  return { data: (m as unknown as { data: ArrayBuffer }).data.slice(0, m.n * PAS), n: m.n, boite: m.appret!.boite, idx: m.appret!.idx, bornes: m.bornes, d }
}
export function* deballer({ data, n, boite, idx, bornes, d }: Colis): Generator<void, Maillage> {
  const m = new Maillage()
  const l: number[] = []
  for (let i = 0; i < idx.length; i++) {
    l.push(idx[i])
    if (i % 40000 === 39999) yield
  }
  Object.assign(m, { data, f: new Float32Array(data), b: new Uint8Array(data), s: new Int8Array(data), w: new Uint32Array(data), n, idx: l, bornes, oriente: !!d, appret: { boite, idx, d: d && { ...d, ou: d.pieux ? pieu : lieu(d.grille) } } })
  return m
}

export function livrer(b: Edifice, n: number, saison: Saison3D): Rendu {
  const d = batir(b, n, saison)
  const { m, feux, fumees, postes, navires, taches } = d
  const corps = arpenter(b, n, () => m)
  return { decor: { m: emballer(m, true), feux, fumees, postes, navires, taches, fins: (d.fins ? aussitot(d.fins()) : []).map((f) => ({ ...f, m: emballer(f.m) })) }, corps, bois: emballer(echafauder(b, n, corps), true) }
}
export function* ouvrir(b: Edifice, n: number, r: Rendu): Generator<void, Commande> {
  retenir(b, n, r.corps)
  const fins: Finition[] = []
  for (const f of r.decor.fins) fins.push({ ...f, m: yield* deballer(f.m) })
  return { decor: { ...r.decor, m: yield* deballer(r.decor.m), *fins() { return fins } }, bois: yield* deballer(r.bois) }
}

/**
 * L'ouvrage en cours, à la part `p` : ce qui en est déjà posé. La palissade arrive entière, rangée
 * pieu après pieu : on n'en montre que ce qui est planté. La refaire à chaque pieu, trente fois en
 * quarante secondes, arrêtait l'image un quart de seconde à chaque fois.
 */
export const entamer = (b: BuildingId, n: number, saison: Saison3D, p: number): Colis =>
  b === 'remparts' ? emballer(batirRemparts(n, 0, []).m, true, 'pieux') : emballer(inachever(batir(b, n, saison).m, p), true)

/** l'enceinte d'une place étrangère, d'un tenant, telle que `batirRemparts` la dresse */
export interface Muraille {
  m: Colis
  feux: Decor['feux']
  fumees: Decor['fumees']
}
type Mur = [n: number, breches: number[], barree: boolean, usure: Usure]
function murer(...[n, breches, barree, usure]: Mur): Muraille {
  const { m, feux, fumees } = batirRemparts(n, 0, breches, barree, usure)
  return { m: emballer(m, true), feux, fumees }
}

/** un douzième de l'enceinte de la cité, vantaux ôtés : voir pans.ts */
type Tranche = [t: number, n: number, tours: number, breches: number[], usure: Usure, payes: Payes]
const batirTranche = (...[t, n, tours, breches, usure, payes]: Tranche) => maconner(n, tours, breches, false, usure, { payes, vifs: true, tranche: t })
function trancher(...o: Tranche): Muraille {
  const { m, feux, fumees } = aussitot(batirTranche(...o))
  return { m: emballer(m, true), feux, fumees }
}

/** l'échafaud du rempart, de part et d'autre de la porte : les autres viennent avec le plan de leur édifice */
const etager = (n: number): Colis => emballer(echafauder('remparts', n), true)

/** ce qu'on sait demander à l'apprenti */
const METIERS = { plan: livrer, ouvrage: entamer, muraille: murer, tranche: trancher, echafaud: etager }
type Metiers = typeof METIERS
export type Ordre = { [K in keyof Metiers]: [quoi: K, ...Parameters<Metiers[K]>] }[keyof Metiers]
export type Fait = ReturnType<Metiers[keyof Metiers]>
export const executer = ([quoi, ...reste]: Ordre): Fait => (METIERS[quoi] as (...a: unknown[]) => Fait)(...reste)
/** les colis d'une réponse : leurs tableaux changent de fil sans qu'on les recopie */
export const colis = (r: Fait): Colis[] => ('bois' in r ? [r.decor.m, r.bois] : 'm' in r ? [r.m] : [r])

/** l'apprenti reste un moment après l'ouvrage : pendant un assaut, un pan de mur en suit un autre, et le faire revenir prend plus de temps que le pan */
const REPOS = 12000
let oisif: ReturnType<typeof setTimeout> | undefined
let fil: Worker | null = null
let cles = 0
const attente = new Map<number, (r: Fait | null) => void>()
const congedier = () => {
  clearTimeout(oisif)
  fil?.terminate()
  fil = null
  for (const f of attente.values()) f(null)
  attente.clear()
}
function commander(o: Ordre): Promise<Fait | null> {
  return new Promise((ok) => {
    const cle = ++cles
    attente.set(cle, ok)
    clearTimeout(oisif)
    try {
      if (!fil) {
        fil = new Worker(new URL('./apprenti.ts', import.meta.url), { type: 'module' })
        fil.onerror = congedier
        fil.onmessage = ({ data: [k, r] }: MessageEvent<[number, Fait]>) => {
          attente.get(k)?.(r)
          attente.delete(k)
          if (!attente.size) oisif = setTimeout(congedier, REPOS)
        }
      }
      fil.postMessage([cle, o])
    } catch {
      congedier()
    }
  })
}

/** rend « attend » tant que rien n'est revenu ; null si l'apprenti manque ou ne répond pas */
function* demander(o: Ordre): Generator<'attend', Fait | null> {
  if (typeof Worker === 'undefined') return null
  let r: Fait | null | undefined
  void commander(o).then((x) => (r = x))
  // une ruine ne doit jamais attendre un apprenti qui ne revient pas
  const tard = performance.now() + 8000
  while (r === undefined && performance.now() < tard) yield 'attend'
  return r ?? null
}
/** ce que rend l'apprenti ; s'il manque, on s'y met soi-même. `soi` : sans rien lui demander */
function* obtenir(o: Ordre, soi = false): Generator<void | 'attend', Fait> {
  return (soi ? null : yield* demander(o)) ?? executer(o)
}
/** l'édifice `b` au niveau `n` et son échafaud */
export function* preparer(b: Edifice, n: number, saison: Saison3D): Generator<void | 'attend', Commande> {
  return yield* ouvrir(b, n, (yield* obtenir(['plan', b, n, saison])) as Rendu)
}
/** l'ouvrage en cours à la part `p`, prêt pour la carte graphique : voir `entamer` */
export function* poursuivre(b: BuildingId, n: number, saison: Saison3D, p: number, soi = false): Generator<void | 'attend', Maillage> {
  return yield* deballer((yield* obtenir(['ouvrage', b, n, saison, p], soi)) as Colis)
}
export function* echafauderRemparts(n: number): Generator<void | 'attend', Maillage> {
  return yield* deballer((yield* obtenir(['echafaud', n])) as Colis)
}
/** la tranche `t` de l'enceinte ; `soi` : sur ce fil, à l'ouverture de la partie. Sans apprenti, quelques pierres à la fois */
export function* retrancher(soi: boolean, ...o: Tranche): Generator<void | 'attend', Omit<Muraille, 'm'> & { m: Maillage }> {
  const r = soi ? null : ((yield* demander(['tranche', ...o])) as Muraille | null)
  if (r) return { ...r, m: yield* deballer(r.m) }
  const a = yield* batirTranche(...o)
  yield* appreter(a.m)
  yield
  return a
}
/** la muraille d'une place étrangère : à chaque tiers perdu, la refaire sur place arrêtait l'assaut un sixième de seconde */
export function* remparer(...o: Mur): Generator<void | 'attend', Omit<Muraille, 'm'> & { m: Maillage }> {
  const r = (yield* obtenir(['muraille', ...o])) as Muraille
  return { ...r, m: yield* deballer(r.m) }
}
