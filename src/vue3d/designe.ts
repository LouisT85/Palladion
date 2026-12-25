import { ENEMIES, UNITS } from '../game/data'
import { HEROS } from '../game/heros'
import type { BattleState, EnemyId, Fighter, UnitId } from '../game/types'
import type { Barres } from './barres'
import type { Vies } from './vies'

/** ce qu'une scène sait dire de ceux qui s'y battent */
export interface Champ {
  barres: Barres
  contre(id: string): Fighter | undefined
}
/** un ouvrage ou un pan de mur que l'on touche : son nom, et ce qu'il tenait entier */
export interface Nomme {
  nom: string
  max: number
}
export interface Dit {
  nom: string
  vie: string
  suite: string
  ton: 'nous' | 'eux' | 'allie' | 'or'
}

const metier = (f: Fighter): string => ENEMIES[f.type as EnemyId]?.nom ?? UNITS[f.type as UnitId]?.nom ?? 'Combattant'
/** son nom s'il en a un, sinon son métier */
export function nomDe(f: Fighter, b: BattleState): string {
  if (b.champion?.fighterId === f.id) return b.champion.nom
  return f.heros ? HEROS[f.heros].nom : metier(f)
}
const plusieurs = (type: string): string => ENEMIES[type as EnemyId]?.pluriel ?? { belier: 'béliers de siège', char: 'chars de guerre' }[type] ?? `${(UNITS[type as UnitId]?.nom ?? 'combattant').toLowerCase()}s`

/** ce qu'il fait, et contre qui */
function occupation(f: Fighter, b: BattleState, contre: Fighter | undefined): string {
  if (f.etat === 'fuite') return 'en fuite'
  if (contre && f.etat === 'melee') return `contre ${b.champion?.fighterId === contre.id || contre.heros ? nomDe(contre, b) : `un ${metier(contre).toLowerCase()}`}`
  if (f.etat === 'siege') return f.camp === 'attaque' ? 'à l’assaut du mur' : 'tient le rempart'
  return f.etat === 'melee' ? (f.camp === 'attaque' ? 'saccage la place' : 'cherche un adversaire') : f.camp === 'attaque' ? 'en marche' : 'attend l’ennemi'
}

/** l'étiquette de ce que l'on a touché ; null quand il n'y a plus rien à en dire */
export function decrire(id: string, sc: Champ, vies: Pick<Vies, 'vue'>, b: BattleState, ouvrage: (id: string) => Nomme | null): Dit | null {
  const camp = (c: string): Dit['ton'] => (c === sc.barres.nous ? 'nous' : 'eux')
  if (id.startsWith('troupe:')) {
    const g = sc.barres.troupe(id.slice(7))
    if (!g || g.nb < 1) return null
    return { nom: `${g.nb} ${plusieurs(g.type)}`, vie: `${Math.ceil(g.part * 100)} %`, suite: g.prises ? 'dans la mêlée' : '', ton: g.cle.includes('/allie/') ? 'allie' : camp(g.camp) }
  }
  const f = sc.barres.source.qui(id)
  if (f) {
    // la vie que l'œil lui a vu perdre : la même que sur sa barre
    const vie = vies.vue(id)
    const mort = vie <= 0.001 || f.etat === 'mort'
    const nomme = !!f.heros || b.champion?.fighterId === f.id
    const suite = mort ? 'à terre' : occupation(f, b, sc.contre(id))
    return { nom: `${nomDe(f, b)}${f.allie ? ' allié' : ''}`, vie: mort ? '0' : `${Math.max(1, Math.round(vie * f.maxHp))} / ${Math.round(f.maxHp)}`, suite: nomme ? `${metier(f).toLowerCase()}, ${suite}` : suite, ton: nomme ? 'or' : f.allie ? 'allie' : camp(f.camp) }
  }
  const o = ouvrage(id)
  if (!o || o.max <= 0) return null
  const part = sc.barres.source.viesOuvrages.vue(id)
  return { nom: o.nom, vie: `${Math.round(part * o.max)} / ${Math.round(o.max)}`, suite: part <= 0.001 ? 'à terre' : '', ton: sc.barres.nous === 'defense' ? 'nous' : 'eux' }
}

/** combien de secondes elle suit celui que l'on a touché ; un peu moins s'il tombe */
const DUREE = 6
const ADIEU = 1.6

/** l'étiquette, une seule pour toute la vue : elle suit celui que l'on a touché, puis s'en va d'elle-même */
export class Designe {
  private el: HTMLDivElement | null = null
  private id: string | null = null
  private reste = 0
  private avant = 0
  private lu = 0
  /** sa demi-largeur et sa hauteur : on ne les demande au navigateur que quand les mots changent */
  private taille = [0, 0]

  constructor(private hote: HTMLElement) {}

  /** touche-t-on quelqu'un ici ? `x`, `y` : dans la vue, en pixels de l'interface */
  toucher(sc: Champ, x: number, y: number): boolean {
    const id = sc.barres.designer(x, y)
    if (id === null) return false
    // toucher le même une seconde fois referme
    if (id === this.id) this.fermer()
    else {
      this.id = id
      this.reste = DUREE
      this.lu = 0
    }
    return true
  }
  fermer(): void {
    this.id = null
    if (this.el) this.el.style.display = 'none'
  }

  image(sc: Champ, vies: Pick<Vies, 'vue'>, b: BattleState | null, ouvrage: (id: string) => Nomme | null): void {
    const t = performance.now()
    const dt = Math.min(0.2, (t - this.avant) / 1000)
    this.avant = t
    if (this.id === null) return
    this.reste -= dt
    if (!b || this.reste <= 0) return this.fermer()
    // les mots ne changent que cinq fois par seconde ; la place, à chaque image
    if (t - this.lu > 200) {
      this.lu = t
      const d = decrire(this.id, sc, vies, b, ouvrage)
      if (!d) return this.fermer()
      if (d.vie === '0') this.reste = Math.min(this.reste, ADIEU)
      this.ecrire(d)
    }
    const el = this.el!
    const { barres } = sc
    const g = this.id.startsWith('troupe:') ? barres.troupe(this.id.slice(7)) : undefined
    const j = g ? undefined : barres.jauge(this.id)
    const [x, y, dehors] = g ? [g.px, g.py - g.leve - 8, g.dehors] : j ? [j.genre === 'ouvrage' ? j.dx : j.sx, (j.genre === 'ouvrage' ? j.dy : Math.min(j.dy || j.sy, j.sy)) - 5, j.dehors && j.genre !== 'ouvrage'] : [0, 0, true]
    if (dehors) return void (el.style.display = 'none')
    el.style.display = ''
    if (!this.taille[0]) this.taille = [el.offsetWidth / 2 + 4, el.offsetHeight]
    const [demi, haut] = this.taille
    const px = Math.max(demi, Math.min(barres.l - demi, x))
    // trop haut, elle passerait sous le bandeau : elle se met dessous
    const sous = y - haut < barres.marge + 2
    el.style.transform = `translate(-50%,${sous ? '0' : '-100%'}) translate(${px.toFixed(1)}px,${(sous ? y + 16 : y).toFixed(1)}px)`
  }

  private ecrire(d: Dit): void {
    if (!this.el) {
      this.el = document.createElement('div')
      this.el.append(document.createElement('b'), document.createElement('span'), document.createElement('small'))
      this.el.setAttribute('role', 'status')
      this.hote.append(this.el)
    }
    const { el } = this
    const c = `v3d-designe ${d.ton}`
    if (el.className !== c) el.className = c
    ;[d.nom, d.vie, d.suite].forEach((mot, i) => {
      if (el.children[i].textContent === mot) return
      el.children[i].textContent = mot
      this.taille[0] = 0
    })
  }
  detruire(): void {
    this.el?.remove()
    this.el = null
  }
}
