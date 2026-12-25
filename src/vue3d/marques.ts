import { hpAcropole, BUILDING_IDS, BUILDINGS, structureMax } from '../game/data'
import { HEROS } from '../game/heros'
import type { useGame } from '../game/store'
import type { V3 } from './maths'
import type { Scene3D } from './scene'
import { etatPan } from './suivi'
import { hauteur, LIEUX, R_MUR } from './terrain'

type Etat = ReturnType<typeof useGame.getState>

/** ce qui compte et ne se voit pas : on l'indique au bord de l'image */
interface Rappel {
  id: string
  p: V3
  texte: string
  alerte: boolean
}

/**
 * Ce qui flotte sur l'image pendant l'assaut : la santé des édifices et des
 * preux, et, au bord, la direction de ce qui se passe ailleurs. Posé soixante
 * fois par seconde : on ne passe pas par React.
 */
export class Marques {
  private jauges = new Map<string, { el: HTMLDivElement; nom: HTMLSpanElement; plein: HTMLElement; vu: number }>()
  private bords: HTMLButtonElement[] = []
  private n = 0

  constructor(private hote: HTMLElement, private suivre: (id: string) => void) {}

  image(sc: Scene3D, s: Etat, w: number, h: number): void {
    this.n++
    if (s.battle && sc.regard.mode !== 'portrait') this.sante(sc, s, w, h)
    for (const j of this.jauges.values()) j.el.style.display = j.vu === this.n ? '' : 'none'
    this.border(sc, s, w, h)
  }

  private jauge(cle: string, sc: Scene3D, p: V3, part: number, nom: string, genre: string, w: number, h: number): void {
    const [x, y, , l] = sc.projeter(p)
    if (l <= 0 || Math.abs(x) > 0.98 || Math.abs(y) > 0.98 || l > 150) return
    let j = this.jauges.get(cle)
    if (!j) {
      const el = document.createElement('div')
      const texte = document.createElement('span')
      const plein = document.createElement('i')
      el.append(texte, plein)
      this.hote.append(el)
      this.jauges.set(cle, (j = { el, nom: texte, plein, vu: 0 }))
    }
    j.vu = this.n
    const pc = Math.round(part * 100)
    const c = `v3d-jauge ${genre}${part <= 0.28 ? ' bas' : part <= 0.6 ? ' moyen' : ''}`
    if (j.el.className !== c) j.el.className = c
    if (j.nom.textContent !== nom) j.nom.textContent = nom
    const v = `${pc}%`
    if (j.plein.style.getPropertyValue('--part') !== v) j.plein.style.setProperty('--part', v)
    j.el.style.transform = `translate(-50%,-100%) translate(${((x * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - y * 0.5) * h).toFixed(1)}px)`
  }

  private sante(sc: Scene3D, s: Etat, w: number, h: number): void {
    const b = s.battle!
    // les édifices : mêmes règles que sur la carte, voir SanteBatiments.tsx
    if (b.breche)
      for (const id of BUILDING_IDS) {
        const e = s.buildings[id]
        if (id === 'remparts' || e.level <= 0 || e.ruine) continue
        const coeur = id === 'agora'
        const max = structureMax(id, e.level) + (coeur ? hpAcropole(s.defenses?.acropole ?? 0) : 0)
        const part = max > 0 ? Math.max(0, Math.min(1, (e.hp ?? max) / max)) : 1
        if (part >= 0.999 && !coeur && id !== 'redoute') continue
        const l = LIEUX[id]
        this.jauge(id, sc, [l.x, hauteur(l.x, l.z) + l.h + (coeur ? 3 : 1), l.z], part, coeur ? 'Le Palladion' : BUILDINGS[id].nom, coeur ? 'coeur' : 'lieu', w, h)
      }
    for (const f of b.fighters) {
      const chef = f.id === b.champion?.fighterId
      if ((!f.heros && !chef) || f.etat === 'mort') continue
      const p = sc.ou(f.id)
      if (p) this.jauge(f.id, sc, [p[0], p[1] + 2.05, p[2]], Math.max(0, f.hp / f.maxHp), chef ? b.champion!.nom : HEROS[f.heros!].nom, f.camp === 'attaque' ? 'adverse' : 'preux', w, h)
    }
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
