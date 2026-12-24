import { Maillage } from '../maillage'
import { lisse } from '../maths'
import type { Objet } from '../moteur'
import { Atelier, type Decor } from './commun'
import type { Usure } from './macon'
import { PASU, presDe, RONDE, tracer, trancheDe, TRANCHES, type Enceinte, type Payes } from './murs'
import { retrancher } from './relais'

/*
 * L'ENCEINTE PAR TRANCHES. Refaire tout le tour prenait cinquante millisecondes :
 * chaque quart de mur perdu se payait d'un à-coup. Ici, seul le douzième touché
 * se refait, sur un autre fil, et l'ancien reste debout en attendant : même par
 * poignées de pierres, un assaut en demandait assez pour manquer des images.
 */

const cle = (t: number) => `remparts${t}`
/** ce qu'une image peut donner à recevoir l'ouvrage, en millisecondes */
const PART = 1.1
/** le temps que met un pan relevé à remonter */
const RELEVEE = 5
type Part = Pick<Decor, 'feux' | 'fumees'>
type Ouvrage = ReturnType<typeof retrancher>

export interface Commande {
  n: number
  tours: number
  breches: number[]
  usure: Usure
  payes: Payes
}

export class Pans {
  readonly decor: Decor = new Atelier(new Maillage(1))
  private faits: string[] = Array(TRANCHES).fill('')
  private voulus: string[] = Array(TRANCHES).fill('')
  private parts: (Part | null)[] = Array(TRANCHES).fill(null)
  private c: Commande = { n: 0, tours: 0, breches: [], usure: [], payes: {} }
  private chantier: { t: number; cle: string; g: Ouvrage } | null = null
  /** les tranches qu'on relève : depuis combien de temps, et la hauteur du mur */
  private montent = new Map<number, number>()
  /** ce que la brèche avait laissé : la tranche d'où elle disparaît remonte */
  private lueur = 0
  private hauts: Enceinte['guets'] = []
  private ouvertes = new Set<number>()

  constructor(private poser: (cle: string, m: Maillage | null) => Objet | null, private objet: (cle: string) => Objet | undefined) {}

  /** ce que l'on veut voir ; `tout` : sans attendre, à l'ouverture de la partie */
  vouloir(c: Commande, tout: boolean): void {
    this.c = c
    if (c.n <= 0) {
      for (let t = 0; t < TRANCHES; t++) if (this.faits[t]) this.poser(cle(t), null)
      this.faits.fill('')
      this.voulus.fill('')
      this.parts.fill(null)
      this.chantier = null
      this.reunir()
      return
    }
    const plan = tracer(c.n, c.tours, c.breches, c.payes)
    this.hauts = plan.guets
    const traits: unknown[][] = Array.from({ length: TRANCHES }, () => [c.n])
    for (const l of [plan.guets, plan.volees, plan.garnitures, plan.couverts, plan.saillant ? [plan.saillant] : []]) for (const q of l) traits[trancheDe(q.a)].push(q)
    if (plan.poterne !== null) traits[trancheDe(plan.poterne)].push('poterne')
    for (const g of plan.galeries) for (let a = g[0] + PASU / 2; a < g[1]; a += PASU) traits[trancheDe(a)].push(g)
    for (let i = 0; i < 180; i++) {
      const x = (i + 0.5) * PASU
      let mal = 0
      for (const [a, l, p] of c.usure) mal = Math.max(mal, p * (1 - lisse(l * 0.55, l, Math.abs(Math.atan2(Math.sin(x - a), Math.cos(x - a))))))
      // au-delà, une brèche ne change plus rien à ce pan ; 0,16 est la portée de `mal` dans Macon
      traits[trancheDe(x)].push(mal.toFixed(2), Math.min(0.18, presDe(c.breches, x)).toFixed(3))
    }
    this.voulus = traits.map((l) => JSON.stringify(l))
    if (tout) while (this.avancer(0, Infinity));
  }

  /** la tranche la plus pressée : celle qui vient de céder d'abord */
  private suivante(): number {
    let mieux = -1
    let note = -1
    for (let t = 0; t < TRANCHES; t++) {
      if (this.voulus[t] === this.faits[t]) continue
      const q = this.c.breches.some((b) => trancheDe(b) === t) ? 2 : t === 0 ? 1 : 0
      if (q > note) [mieux, note] = [t, q]
    }
    return mieux
  }

  /** maçonne un peu ; vrai tant qu'il reste à faire. `gerbe` lève la poussière d'un pan qui remonte */
  avancer(dt: number, part = PART, gerbe?: (a: number, y: number) => void): boolean {
    for (const [t, age] of this.montent) {
      const o = this.objet(cle(t))
      // une tour monte plus haut que le mur, et y met plus longtemps
      const h = Math.max(RONDE[this.c.n] + 1.2, ...this.hauts.filter((g) => trancheDe(g.a) === t).map((g) => g.y + 6))
      const u = Math.min(1, (age + dt) / (RELEVEE * Math.sqrt(h / (RONDE[this.c.n] + 1.2))))
      if (o) o.coupe = u < 1 ? 0.5 + h * u : 1e4
      if (u >= 1) this.montent.delete(t)
      else {
        this.montent.set(t, age + dt)
        gerbe?.((t * 15) * PASU, 0.5 + h * u)
      }
    }
    const fin = performance.now() + part
    if (this.chantier && this.voulus[this.chantier.t] !== this.chantier.cle) this.chantier = null
    if (!this.chantier) {
      const t = this.suivante()
      if (t < 0) return false
      const { n, tours, breches, usure, payes } = this.c
      this.chantier = { t, cle: this.voulus[t], g: retrancher(part === Infinity, t, n, tours, breches, usure, payes) }
    }
    const { t, cle: c, g } = this.chantier
    do {
      const q = g.next()
      if (!q.done) {
        if (q.value === 'attend') return true
        continue
      }
      this.chantier = null
      const dedans = this.c.breches.some((b) => trancheDe(b) === t)
      const o = this.poser(cle(t), q.value.m)
      if (o && this.ouvertes.has(t) && !dedans && part < Infinity) {
        o.coupe = 0.5
        this.montent.set(t, 0)
      } else if (dedans) this.montent.delete(t)
      if (dedans) this.ouvertes.add(t)
      else this.ouvertes.delete(t)
      this.faits[t] = c
      this.parts[t] = { feux: q.value.feux, fumees: q.value.fumees }
      this.reunir()
      return true
    } while (performance.now() < fin)
    return true
  }
  /** le survol éclaire l'enceinte entière */
  eclairer(but: number, dt: number): void {
    this.lueur += (but - this.lueur) * (1 - Math.exp(-dt * 12))
    for (let t = 0; t < TRANCHES; t++) {
      const o = this.objet(cle(t))
      if (o) o.survol = this.lueur
    }
  }
  /** reste-t-il des tranches à maçonner ? */
  get enTravaux(): boolean {
    return this.voulus.some((v, t) => v !== this.faits[t])
  }
  get remonte(): boolean {
    return this.montent.size > 0
  }
  private reunir(): void {
    for (const k of ['feux', 'fumees'] as const) this.decor[k] = this.parts.flatMap((d) => d?.[k] ?? [])
  }
}
