import type { useGame } from '../game/store'
import type { V3 } from './maths'
import type { Scene3D } from './scene'
import { etatPan } from './suivi'
import { R_MUR } from './terrain'

type Etat = ReturnType<typeof useGame.getState>

/** ce qui compte et ne se voit pas : on l'indique au bord de l'image */
interface Rappel {
  id: string
  p: V3
  texte: string
  alerte: boolean
}

/**
 * Ce qui flotte au bord de l'image pendant l'assaut : la direction de ce qui se
 * passe ailleurs. Posé soixante fois par seconde : on ne passe pas par React.
 * La vie des hommes, des murs et des édifices, elle, est dans l'image : voir barres.ts.
 */
export class Marques {
  private bords: HTMLButtonElement[] = []

  constructor(private hote: HTMLElement, private suivre: (id: string) => void) {}

  image(sc: Scene3D, s: Etat, w: number, h: number): void {
    this.border(sc, s, w, h)
  }

  private rappels(sc: Scene3D, s: Etat): Rappel[] {
    const r = sc.regard
    const b = s.battle
    const l: Rappel[] = []
    if (r.mode === 'pied' && r.dest && !r.plan) l.push({ id: 'dest', p: [r.dest.x, r.py + 0.5, r.dest.z], texte: 'Destination', alerte: false })
    if (!b || (r.mode !== 'pied' && r.mode !== 'survol')) return l
    b.secteurs.forEach((q, i) => {
      const e = etatPan(q)
      // du ciel on ne rappelle que ce qui presse ; à pied, tout front assailli
      if (r.mode === 'survol' && (!e.alerte || sc.cadreur.vue)) return
      // celui que la vigie montre est déjà sous les yeux
      if (r.mode === 'pied' && sc.vigie.tient && sc.vigie.front === i) return
      if (!q.breche && !b.fighters.some((f) => f.camp === 'attaque' && f.secteur === i && f.etat !== 'mort')) return
      l.push({ id: `front${i}`, p: [Math.cos(q.angle) * R_MUR, 3, Math.sin(q.angle) * R_MUR], texte: `${q.nom} : ${e.mot}`, alerte: e.alerte > 0 })
    })
    const ch = b.champion
    const p = ch && !ch.abattu && r.mode === 'pied' ? sc.ou(ch.fighterId) : null
    if (p) l.push({ id: 'champion', p, texte: ch!.nom, alerte: true })
    return l
  }

  private border(sc: Scene3D, s: Etat, w: number, h: number): void {
    const l = this.rappels(sc, s)
    // téléphone couché : les fronts à gauche, les ordres en bas, le plan à droite ; encoche déduite, il fait moins de 760
    const couche = h < 460 && w > h
    const etroit = w < 760 && !couche
    const g = sc.regard.marges[0] * w + (couche && s.battle ? 172 : 12)
    const d = w - (etroit ? 12 : couche ? 106 : Math.max(168, sc.regard.marges[1] * w + 12))
    const haut = couche ? (s.battle ? 40 : 24) : s.battle ? (etroit ? 290 : 118) : etroit ? 165 : 20
    const bas = h - (couche ? (s.battle ? 76 : 24) : etroit ? (s.battle ? 290 : 110) : 66)
    const pris: [number, number][] = []
    let n = 0
    for (const q of l) {
      const [x, y, , k] = sc.projeter(q.p)
      if (k > 0 && Math.abs(x) < 0.96 && Math.abs(y) < 0.94) continue
      const sens = k > 0 ? 1 : -1
      // de son poste, le bas de l'image est au chef et à ses hommes : les autres fronts se disent sur les côtés
      const a = Math.atan2(-y * sens * h * (sc.regard.plan ? 0.3 : 1), x * sens * w)
      // derrière soi, on indique le côté le plus court, jamais le plafond
      const [cx, cy] = [(g + d) / 2, (haut + bas) / 2]
      const u = Math.min(Math.abs((d - g) / 2 / (Math.cos(a) || 1e-6)), Math.abs((bas - haut) / 2 / (Math.sin(a) || 1e-6)))
      const px = cx + Math.cos(a) * u
      let py = cy + Math.sin(a) * u
      const pas = py > cy ? -34 : 34
      for (let i = 0; i < l.length && pris.some(([ax, ay]) => Math.abs(ax - px) < 190 && Math.abs(ay - py) < 34); i++) py += pas
      pris.push([px, py])
      let el = this.bords[n]
      if (!el) {
        el = document.createElement('button')
        el.append(document.createElement('i'), document.createElement('span'))
        el.addEventListener('click', () => this.suivre(el.dataset.id!))
        this.hote.append(el)
        this.bords.push(el)
      }
      n++
      const t = el.lastChild!
      if (t.textContent !== q.texte) t.textContent = q.texte
      el.dataset.id = q.id
      const c = `v3d-bord${q.alerte ? ' alerte' : ''}`
      if (el.className !== c) el.className = c
      el.style.display = ''
      const cote = (px - g) / (d - g)
      el.style.transform = `translate(${(-cote * 100).toFixed(0)}%,-50%) translate(${px.toFixed(0)}px,${py.toFixed(0)}px)`
      ;(el.firstChild as HTMLElement).style.transform = `rotate(${a.toFixed(2)}rad)`
    }
    for (let i = n; i < this.bords.length; i++) this.bords[i].style.display = 'none'
  }

  detruire(): void {
    this.hote.replaceChildren()
  }
}
