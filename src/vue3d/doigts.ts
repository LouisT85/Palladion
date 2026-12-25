import type { Regard } from './regard'
import type { Poste } from './vigie'

/** la hauteur d'écran pour laquelle le regard a été réglé : une même part d'écran y vaut un même angle, au pouce comme à la souris */
const HAUT = 900

/** au téléphone on commence du ciel, d'où l'on gère la cité ; qui préfère marcher y revient d'une visite à l'autre */
const CLE_REGARD = 'palladion-regard'
export function regardRetenu(): 'pied' | 'survol' {
  try {
    return localStorage.getItem(CLE_REGARD) === 'pied' ? 'pied' : 'survol'
  } catch {
    return 'survol'
  }
}
export function retenirRegard(m: string): void {
  try {
    localStorage.setItem(CLE_REGARD, m)
  } catch {
    // stockage refusé : on redemandera
  }
}
/** en expédition, on commence toujours derrière le chef, au milieu de ses hommes ; qui préfère le ciel le retrouve la fois d'après */
const CLE_RAID = 'palladion-raid'
export function raidRetenu(): 'pied' | 'survol' {
  try {
    return localStorage.getItem(CLE_RAID) === 'survol' ? 'survol' : 'pied'
  } catch {
    return 'pied'
  }
}
export function retenirRaid(m: string): void {
  try {
    localStorage.setItem(CLE_RAID, m)
  } catch {
    // stockage refusé : derrière le chef
  }
}
/** pendant un assaut, d'où l'on regarde : un choix à part, et la muraille tant que rien n'est dit */
const CLE_ASSAUT = 'palladion-assaut'
export function assautRetenu(): Poste {
  try {
    return localStorage.getItem(CLE_ASSAUT) === 'ciel' ? 'ciel' : 'muraille'
  } catch {
    return 'muraille'
  }
}
export function retenirAssaut(p: Poste): void {
  try {
    localStorage.setItem(CLE_ASSAUT, p)
  } catch {
    // stockage refusé : la muraille
  }
}

/**
 * Ce que la main demande à la caméra, dans la cité comme en expédition.
 *
 * Au doigt, vu du ciel, on tient la plaine : un doigt la déplace, elle reste dessous et
 * file un peu quand on lâche. Deux doigts pincent, tournent et penchent. À la souris, le
 * bouton gauche tourne, le droit déplace. Dans la peau du chef, un doigt tourne la tête.
 */
export class Doigts {
  private poses = new Map<number, { x: number; y: number }>()
  private trajet = 0
  private pince: { n: number; a: number; x: number; y: number } | null = null
  private vite = { x: 0, y: 0, t: 0 }
  constructor(
    private c: HTMLElement,
    private regard: () => Regard | null | undefined,
    /** le geste commence vraiment : la visite guidée s'efface */
    private debut?: () => void,
  ) {}

  /** où tombe ce point de l'écran dans la vue : de -1 à 1, et ses proportions */
  private point(x: number, y: number): [number, number, number] {
    const b = this.c.getBoundingClientRect()
    return [((x - b.left) / Math.max(1, b.width)) * 2 - 1, 1 - ((y - b.top) / Math.max(1, b.height)) * 2, b.width / Math.max(1, b.height)]
  }

  bas(e: PointerEvent): void {
    this.c.setPointerCapture(e.pointerId)
    this.poses.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.poses.size === 1) this.trajet = 0
    this.pince = null
    this.vite = { x: 0, y: 0, t: 0 }
    const r = this.regard()
    if (r) {
      r.tenu = e.pointerType !== 'mouse'
      if (r.tenu) r.saisir(...this.point(e.clientX, e.clientY))
      if (r.tenu && r.mode === 'pied') r.filer(0.07)
    }
  }

  /** faux quand aucun doigt n'est posé : le pointeur ne fait que survoler */
  bouge(e: PointerEvent): boolean {
    const d = this.poses.get(e.pointerId)
    if (!d) return false
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    const doigt = e.pointerType !== 'mouse'
    this.trajet += Math.abs(dx) + Math.abs(dy)
    // un pouce posé tremble de quelques points : ce n'est pas encore un geste
    if (this.trajet < (doigt ? 10 : 5)) return true
    this.debut?.()
    const r = this.regard()
    if (!r) return true
    const k = doigt ? Math.max(1, HAUT / Math.max(1, this.c.clientHeight)) : 1
    if (this.poses.size === 2) this.pincer(r, k)
    else if (r.mode !== 'survol') r.tourner(dx * k, dy * k)
    else if (doigt) {
      r.trainer(...this.point(e.clientX, e.clientY))
      const t = e.timeStamp
      const dt = Math.max(4, t - this.vite.t) / 1000
      const f = this.vite.t ? 0.35 : 1
      this.vite = { x: this.vite.x * (1 - f) + (f * dx * k) / dt, y: this.vite.y * (1 - f) + (f * dy * k) / dt, t }
      if (dt > 0.12) this.vite.x = this.vite.y = 0
    } else if (e.buttons & 6 || e.shiftKey) r.glisser(dx, dy)
    else r.tourner(dx, dy)
    return true
  }

  private pincer(r: Regard, k: number): void {
    const [a, b] = [...this.poses.values()]
    const p = { n: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const q = this.pince
    this.pince = p
    if (!q) return
    // ce qui est entre les deux doigts y reste, qu'on approche, qu'on tourne ou qu'on penche
    const ici = this.point(p.x, p.y)
    const pris = r.mode === 'survol' ? r.solSous(...ici) : null
    r.zoomer(q.n / p.n)
    r.pivoter(Math.atan2(Math.sin(p.a - q.a), Math.cos(p.a - q.a)))
    // deux doigts penchent la vue : un geste court ne doit pas la coucher à l'horizon
    r.tourner((p.x - q.x) * k * 0.8, (p.y - q.y) * k * (pris ? 0.5 : 1))
    if (pris) r.amener(pris, ...ici)
  }

  /** vrai si l'on n'a fait que toucher : c'est un clic */
  haut(e: PointerEvent): boolean {
    const seul = this.poses.size === 1
    this.poses.delete(e.pointerId)
    this.pince = null
    const r = this.regard()
    const doigt = e.pointerType !== 'mouse'
    if (r && !this.poses.size) r.tenu = false
    if (r && doigt && !this.poses.size && r.mode === 'pied') r.filer()
    // de deux doigts à un seul : celui qui reste reprend la plaine là où il est
    if (r && doigt) for (const q of this.poses.values()) r.saisir(...this.point(q.x, q.y))
    if (r && seul && doigt && r.mode === 'survol' && this.vite.t && e.timeStamp - this.vite.t < 60) r.lancer(this.vite.x, this.vite.y)
    this.vite = { x: 0, y: 0, t: 0 }
    return e.type === 'pointerup' && seul && this.trajet < (doigt ? 10 : 5) && e.button === 0
  }
}
