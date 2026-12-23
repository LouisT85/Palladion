import type { BuildingId } from '../../game/types'
import { batir, type Decor } from '../cite'
import { Maillage, PAS } from '../maillage'
import type { Saison3D } from '../plantes'
import { arpenter, echafauder, retenir, type Corps } from './chantier'
import type { Finition } from './commun'
import { appreter, aussitot } from './degats'

export type Edifice = Exclude<BuildingId, 'remparts'>
/** un maillage réduit à ce qui passe d'un fil à l'autre */
interface Colis {
  data: ArrayBuffer
  n: number
  boite: [number, number, number, number, number, number]
  idx: Uint32Array
  bornes?: Maillage['bornes']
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

const emballer = (m: Maillage): Colis => {
  aussitot(appreter(m))
  return { data: (m as unknown as { data: ArrayBuffer }).data.slice(0, m.n * PAS), n: m.n, boite: m.appret!.boite, idx: m.appret!.idx, bornes: m.bornes }
}
function* deballer({ data, n, boite, idx, bornes }: Colis): Generator<void, Maillage> {
  const m = new Maillage()
  const l: number[] = []
  for (let i = 0; i < idx.length; i++) {
    l.push(idx[i])
    if (i % 40000 === 39999) yield
  }
  Object.assign(m, { data, f: new Float32Array(data), b: new Uint8Array(data), s: new Int8Array(data), w: new Uint32Array(data), n, idx: l, bornes, appret: { boite, idx } })
  return m
}

export function livrer(b: Edifice, n: number, saison: Saison3D): Rendu {
  const d = batir(b, n, saison)
  const { m, feux, fumees, postes, navires, taches } = d
  const corps = arpenter(b, n, () => m)
  return { decor: { m: emballer(m), feux, fumees, postes, navires, taches, fins: (d.fins ? aussitot(d.fins()) : []).map((f) => ({ ...f, m: emballer(f.m) })) }, corps, bois: emballer(echafauder(b, n, corps)) }
}
export function* ouvrir(b: Edifice, n: number, r: Rendu): Generator<void, Commande> {
  retenir(b, n, r.corps)
  const fins: Finition[] = []
  for (const f of r.decor.fins) fins.push({ ...f, m: yield* deballer(f.m) })
  return { decor: { ...r.decor, m: yield* deballer(r.decor.m), *fins() { return fins } }, bois: yield* deballer(r.bois) }
}

/** l'apprenti ne reste que tant qu'on lui doit de l'ouvrage */
let fil: Worker | null = null
let cles = 0
const attente = new Map<number, (r: Rendu | null) => void>()
const congedier = () => {
  fil?.terminate()
  fil = null
  for (const f of attente.values()) f(null)
  attente.clear()
}
function commander(b: Edifice, n: number, saison: Saison3D): Promise<Rendu | null> {
  return new Promise((ok) => {
    const cle = ++cles
    attente.set(cle, ok)
    try {
      if (!fil) {
        fil = new Worker(new URL('./apprenti.ts', import.meta.url), { type: 'module' })
        fil.onerror = congedier
        fil.onmessage = ({ data: [k, r] }: MessageEvent<[number, Rendu]>) => {
          attente.get(k)?.(r)
          attente.delete(k)
          if (!attente.size) congedier()
        }
      }
      fil.postMessage([cle, b, n, saison])
    } catch {
      congedier()
    }
  })
}

/** l'édifice `b` au niveau `n` et son échafaud ; rend « attend » tant que rien n'est revenu, et s'y met soi-même si l'apprenti manque */
export function* preparer(b: Edifice, n: number, saison: Saison3D): Generator<void | 'attend', Commande> {
  let r: Rendu | null | undefined
  if (typeof Worker !== 'undefined') {
    void commander(b, n, saison).then((x) => (r = x))
    // une ruine ne doit jamais attendre un apprenti qui ne revient pas
    const tard = performance.now() + 8000
    while (r === undefined && performance.now() < tard) yield 'attend'
  }
  return yield* ouvrir(b, n, r ?? livrer(b, n, saison))
}
