import { lisse, mix, type V3 } from '../maths'
import type { Regard } from '../regard'

/*
 * ═══════════════════════════ L'ESCORTE ═══════════════════════════
 * Le chef accompagne ses hommes : il court derrière la colonne, se poste au plus
 * près de la mêlée la plus dense, d'où rien ne la lui cache, et n'en quitte pas
 * les yeux. L'œil se tient derrière lui et plus haut que les casques : on voit les
 * deux lignes, et ce que l'on abat, sans avoir à approcher. Au premier geste du
 * joueur, la main lui revient.
 */

/** un combattant debout, là où on le dessine */
export interface Homme {
  id: string
  p: V3
  nous: boolean
  /** il frappe, un homme ou un mur */
  choc: boolean
  /** un bélier, un char : son toit cacherait tout le reste */
  engin?: boolean
}
export interface Foyer {
  /** celui des nôtres autour de qui l'on se bat */
  id: string
  /** le milieu du combat */
  c: V3
  /** d'où sont les nôtres vers où est l'ennemi */
  face: [number, number]
  melee: boolean
}
/** ce que le chef sait du terrain */
export interface Sol {
  /** s'y tient-on, et peut-on y aller ? */
  tient: (x: number, z: number) => boolean
  /** rien n'arrête le regard d'un point à l'autre, à cette hauteur ou à celle des épaules */
  voit: (x0: number, z0: number, x1: number, z1: number, y?: number) => boolean
  /** les angles à tourner, arrivée comprise */
  chemin: (x0: number, z0: number, x1: number, z1: number) => [number, number][]
}

const loin = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2])
const milieu = (l: Homme[]): V3 => [0, 1, 2].map((i) => l.reduce((s, h) => s + h.p[i], 0) / l.length) as V3
/** qui se bat au corps à corps se tient dans ce rayon */
const PRES = 5

/** là où l'on se bat le plus ; sans ennemi au contact, la tête de la colonne en marche vers `vers` */
export function foyer(l: Homme[], tenu: string, vers: [number, number]): Foyer | null {
  const nous = l.filter((h) => h.nous)
  const eux = l.filter((h) => !h.nous)
  let mieux: Homme | null = null
  let note = -Infinity
  for (const h of nous) {
    const a = nous.filter((q) => loin(q.p, h.p) < PRES).length
    const e = eux.filter((q) => loin(q.p, h.p) < PRES).length
    // l'on ne quitte pas un corps à corps pour un autre à peine plus gros
    const n = Math.min(a, e) * 2 + (a + e) * 0.15 + (h.choc ? 3 : 0) + (h.id === tenu ? 2.5 : 0) - Math.hypot(h.p[0] - vers[0], h.p[2] - vers[1]) * 0.04
    if (n > note) [note, mieux] = [n, h]
  }
  if (!mieux) return null
  const m = mieux
  const siens = milieu(nous.filter((q) => loin(q.p, m.p) < PRES))
  const autres = eux.filter((q) => loin(q.p, m.p) < PRES + 1.5)
  const face = autres.length ? milieu(autres) : ([vers[0], 0, vers[1]] as V3)
  const [dx, dz] = [face[0] - siens[0], face[2] - siens[2]]
  const n = Math.hypot(dx, dz) || 1
  const c: V3 = autres.length ? [(siens[0] + face[0]) / 2, siens[1], (siens[2] + face[2]) / 2] : siens
  return { id: m.id, c, face: [dx / n, dz / n], melee: autres.length > 0 || m.choc }
}

/** d'où regarder ce combat : derrière les nôtres, un peu de côté, la vue franche et sans traverser le champ de bataille */
export function poste(f: Foyer, ici: [number, number], l: Homme[], sol: Sol, recul = 4.6): [number, number] | null {
  const dos = Math.atan2(-f.face[1], -f.face[0])
  let choix: [number, number] | null = null
  let prix = Infinity
  for (const d of [4.2, 5.4, 7, 9, 12])
    for (let i = -7; i <= 7; i++) {
      const a = dos + i * 0.3
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const [x, z] = [f.c[0] + c * d, f.c[2] + s * d]
      // de trois quarts, on voit les deux lignes ; droit derrière, on ne verrait que des dos
      let p = Math.abs(Math.abs(i) * 0.3 - 0.75) * 1.6 + (d - 4.2) * 0.45 + Math.hypot(x - ici[0], z - ici[1]) * 0.09
      if (p >= prix || !sol.tient(x, z)) continue
      for (const h of l) {
        const [u, v] = [(h.p[0] - f.c[0]) * c + (h.p[2] - f.c[2]) * s, (h.p[2] - f.c[2]) * c - (h.p[0] - f.c[0]) * s]
        // un ennemi à portée de lance, ou un dos en plein devant l'œil
        if (!h.nous && Math.hypot(h.p[0] - x, h.p[2] - z) < 2.2) p += 1.5
        if (u > d - 1.6 && u < d + recul + 0.6 && Math.abs(v) < 0.9) p += 0.7
      }
      if (p >= prix) continue
      if (!sol.voit(x, z, f.c[0], f.c[2])) p += 6
      // un brasier, un socle : on voit par-dessus, mais il mange la moitié de la mêlée
      else if (!sol.voit(x, z, f.c[0], f.c[2], 0.9)) p += 1.6
      // la place de la caméra, dans son dos
      if (!sol.voit(x, z, x + c * recul * 0.8, z + s * recul * 0.8)) p += 2.5
      if (p < prix) [choix, prix] = [[x, z], p]
    }
  return choix
}

/** d'où l'œil peut se tenir : de combien il tourne autour du combat, et sa hauteur ; le plus naturel d'abord */
const PLACES: [number, number][] = [4.2, 5.6, 8].flatMap((h) => [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2].map((e): [number, number] => [e, h]))
/** l'œil, derrière le chef et au-dessus, tourné vers `c` ; `cap` : de `c` vers lui */
export const derriere = (c: V3, chef: V3, cap: number, [e, h]: [number, number]): V3 => {
  // le chef tient le bas de l'image, le combat le milieu ; loin derrière la colonne, on reste avec lui
  const d = Math.min(9, Math.max(6.5, Math.hypot(chef[0] - c[0], chef[2] - c[2]) + 3.4))
  const loin = Math.max(0, Math.hypot(chef[0] - c[0], chef[2] - c[2]) + 3.4 - d)
  return [c[0] + Math.cos(cap + e) * d + Math.cos(cap) * loin, Math.max(chef[1] + h, c[1] + h - 1.5), c[2] + Math.sin(cap + e) * d + Math.sin(cap) * loin]
}

export class Escorte {
  active = true
  /** le joueur a repris la main */
  lache: (() => void) | null = null
  private f: Foyer | null = null
  /** ce que l'on regarde, sans à-coup quand le combat change de place */
  private c: V3 | null = null
  private tri = 0
  private gene = 0
  private but: [number, number] | null = null
  private depuis = 0
  /** combien de temps il court sans avancer */
  private bute = 0
  private avant: [number, number] = [0, 0]
  /** où se tient l'œil, et d'où il voit le combat */
  private place = PLACES[0]
  private cap: number | null = null
  private bouche = 0

  constructor(private sol: Sol) {}

  suivre(): void {
    this.active = true
    this.but = this.c = null
    this.tri = 0
  }
  lacher(r: Regard): void {
    if (!this.active) return
    this.active = false
    r.veille = r.suivi = null
    // tourner la tête laisse l'œil où il est ; un pas le ramène dans le dos du chef
    if (!r.libre) r.rendre(true)
    this.lache?.()
  }

  image(dt: number, r: Regard, l: () => Homme[], vers: [number, number]): void {
    if (!this.active) return
    if (r.mode === 'pied' && (r.touches.size || r.pouce[0] || r.pouce[1] || r.pousse[0] || r.pousse[1])) return this.lacher(r)
    if (r.mode !== 'pied' && r.mode !== 'survol') return
    this.tri -= dt
    this.depuis += dt
    if (this.tri <= 0) {
      this.tri = 0.3
      const hommes = l()
      const f = foyer(hommes, this.f?.id ?? '', vers)
      if (f) {
        this.f = f
        if (r.mode === 'pied') {
          this.placer(r, f, hommes)
          this.degager(r, hommes)
        }
      }
    }
    if (!this.f) return
    const but = this.f.c
    if (!this.c || Math.hypot(this.c[0] - but[0], this.c[2] - but[2]) > 24) this.c = [...but]
    const k = 1 - Math.exp(-dt * 1.8)
    for (let i = 0; i < 3; i++) this.c[i] = mix(this.c[i], but[i], k)
    const [x, y, z] = this.c
    if (r.mode === 'pied') {
      r.veille = [x, y, z]
      r.serre = this.f.melee && Math.hypot(x - r.px, z - r.pz) < 10
      this.filmer(r, dt, vers)
    }
    else {
      // du ciel : au ras de la mêlée, en tournant à peine
      r.veille = null
      const s = r.suivi
      r.suivi = { x, y: y + 1, z, lacet: (s ?? r.but).lacet + dt * 0.02, site: 0.56, dist: this.f.melee ? 17 : 24 }
    }
  }

  /** l'œil au-dessus de l'épaule du chef ; dans le champ, la mêlée, et ce vers quoi les nôtres vont */
  private filmer(r: Regard, dt: number, vers: [number, number]): void {
    const [c, f] = [this.c!, this.f!]
    const [dx, dz] = [r.px - c[0], r.pz - c[2]]
    // tout contre la mêlée, un pas de côté ferait tourner l'image : on garde le cap
    if (Math.hypot(dx, dz) > 2.5 || this.cap === null) {
      const a = Math.atan2(dz, dx)
      const e = this.cap === null ? 0 : Math.atan2(Math.sin(a - this.cap), Math.cos(a - this.cap))
      this.cap = this.cap === null ? a : this.cap + e * (1 - Math.exp(-dt * 1.4))
    }
    const but = Math.hypot(vers[0] - c[0], vers[1] - c[2])
    // en marche on regarde devant soi ; au contact, la mêlée, et un peu l'ouvrage qu'elle attaque
    const k = f.melee ? 0.3 * lisse(15, 6, but) : Math.min(0.5, 5 / (but || 1))
    const cible: V3 = [mix(c[0], vers[0], k), c[1] + (f.melee ? 0.4 : -0.4) + 1.6 * k, mix(c[2], vers[1], k)]
    const oeil = derriere(c, [r.px, r.py, r.pz], this.cap, this.place)
    const d = Math.hypot(oeil[0] - cible[0], oeil[2] - cible[2])
    const p = (r.plan ??= { oeil, cible, fov: 0.9 })
    p.oeil = oeil
    p.cible = cible
    p.fov = mix(0.92, 0.7, lisse(9, 20, d))
    p.face = [c[0], c[2]]
  }
  /** un toit, un mur entre l'œil et la mêlée : il monte, ou tourne autour, et n'y revient pas pour un rien */
  private degager(r: Regard, l: Homme[]): void {
    if (!this.c || this.cap === null) return
    const [c, cap] = [this.c, this.cap]
    const chef: V3 = [r.px, r.py, r.pz]
    const engins = l.filter((h) => h.engin && loin(h.p, chef) < 16)
    const gene = (q: [number, number]): number => {
      const o = derriere(c, chef, cap, q)
      let g = [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].some(([x, z]) => r.arrete(o[0] + x, o[1], o[2] + z)) ? 2 : 0
      for (const [p, w] of [[[c[0], c[1] + 1, c[2]], 1.6], [[chef[0], chef[1] + 1.2, chef[2]], 0.6]] as [V3, number][]) {
        const n = Math.max(4, Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) / 0.7))
        let k = 0
        for (let i = 1; i < n; i++) if (r.arrete(mix(o[0], p[0], i / n), mix(o[1], p[1], i / n), mix(o[2], p[2], i / n))) k++
        g += k ? (0.25 + k / n) * w : 0
      }
      // entre l'œil et le combat, ou tout contre l'œil
      for (const h of engins)
        for (let i = 0; i < 6; i++) if (Math.hypot(mix(o[0], c[0], i / 9) - h.p[0], mix(o[2], c[2], i / 9) - h.p[2]) < 2.6 && mix(o[1], c[1], i / 9) < h.p[1] + 4.6 - i * 0.3) g += 0.22
      return g
    }
    const ici = gene(this.place)
    this.bouche = ici > 0.2 ? this.bouche + 0.3 : 0
    // dégagé depuis un moment, il redescend vers sa place naturelle ; bouché, il en cherche une autre
    if (!this.bouche && this.place === PLACES[0]) return
    if (this.bouche && this.bouche < 0.7) return
    let [mieux, note] = [this.place, ici + this.cout(this.place) - (this.bouche ? 0.18 : 0.04)]
    for (const q of PLACES) {
      if (this.cout(q) >= note) continue
      const g = gene(q) + this.cout(q)
      if (g < note) [mieux, note] = [q, g]
    }
    this.place = mieux
  }
  private cout([e, h]: [number, number]): number {
    return Math.abs(e) * 0.22 + (h - 4.2) * 0.07
  }

  private placer(r: Regard, f: Foyer, l: Homme[]): void {
    const { sol } = this
    const d = Math.hypot(r.px - f.c[0], r.pz - f.c[2])
    const voit = sol.voit(r.px, r.pz, f.c[0], f.c[2])
    this.gene = voit ? 0 : this.gene + 0.3
    this.bute = this.but && Math.hypot(r.px - this.avant[0], r.pz - this.avant[1]) < 0.25 ? this.bute + 0.3 : 0
    this.avant = [r.px, r.pz]
    const arrive = !this.but || Math.hypot(this.but[0] - r.px, this.but[1] - r.pz) < 0.6
    if (arrive) this.but = null
    // bien placé, il ne bouge plus : c'est le combat que l'on regarde, pas lui
    if (f.melee && d > 2.6 && d < 8 && this.gene < 0.9 && arrive) return
    if (this.but && this.bute < 0.9 && this.depuis < 1.2) return
    const p = poste(f, [r.px, r.pz], l, sol, r.recul)
    if (!p || Math.hypot(p[0] - r.px, p[1] - r.pz) < 0.7) return
    this.depuis = 0
    this.but = p
    const pas = sol.chemin(r.px, r.pz, ...p)
    r.arreter()
    r.etapes = pas
    r.court = Math.hypot(p[0] - r.px, p[1] - r.pz) > 5
  }
}
