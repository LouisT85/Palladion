import type { UnitId } from '../game/types'
import { garde } from './armurerie'
import { COMBAT, selonDistance } from './engins'
import type { File12 } from './file'
import { anonyme, signer } from './individus'
import { borne, type V3 } from './maths'
import type { Homme } from './releve'
import type { Allees } from './seuils'

/*
 * L'EXERCICE. En temps de paix, la garnison s'entraîne devant la caserne : un
 * instructeur passe entre les rangs, trois hommes frappent le mannequin, les
 * autres croisent la lance deux à deux, l'un portant le coup que l'autre pare.
 */
const X0 = 19.4
/** ce qui distingue ceux de la caserne de la garde des remparts, voir `anonyme` */
const CASERNE = 0.53
const RANGS = [5.1, 6.9, 3.3, 1.7]
const COLONNES = 4
const PAS = 2.5
/** deux lances se croisent à cette distance, sans percer celui d'en face */
const FACE = 1.75
const MANNEQUINS = [19.6, 21.4, 23.2]
const Z_MANNEQUIN = 9.4
/** durée d'un coup, et d'un échange complet */
const COUP = 0.82
const ECHANGE = 3.4
const BOIS = [1, 1, 1]

export interface Terrain {
  files: Record<string, File12>
  soldats: Map<string, { p: V3; unite: UnitId }>
  teinte: number[]
  oeil: V3 | null
  obstacles: { libre: (x: number, z: number, pieds: number) => boolean } | null
  /** à qui le chef parle, et où il se tient */
  parle: string | null
  chef: { px: number; pz: number }
  /** ceux qui rentrent du combat gardent leur casque et leur étoffe */
  hommes?: Homme[]
  /** l'heure où ils ont pris leur place : nul n'est surpris au milieu d'un coup */
  origine?: number
  /** qui sort de la caserne, y rentre ou change de place */
  allees?: Allees
}

// l'aire d'exercice a ses arbres et ses bancs : on ne garde que les places dégagées
let vues: Terrain['obstacles'] | undefined
let places: [number, number][] = []
function reperer(o: Terrain['obstacles']): void {
  if (o === vues) return
  vues = o
  const libre = (x: number, z: number) => !o || [-0.35, 0, 0.35].every((d) => o.libre(x + d, z, 0) && o.libre(x, z + d, 0))
  places = RANGS.flatMap((z) => Array.from({ length: COLONNES }, (_, c): [number, number] => [X0 + c * PAS, z])).filter(([x, z]) => libre(x, z) && libre(x + FACE, z))
}

/** les places de l'exercice, dans l'ordre où l'on les prend : c'est là que rentrent ceux qui ont combattu */
export function rangsDExercice(o: Terrain['obstacles'], n: number, nuit: boolean): [number, number, number][] {
  reperer(o)
  const nb = Math.min(24, nuit ? Math.min(2, n) : n)
  const l: [number, number, number][] = nb >= 5 && !nuit ? [[X0, 6, Math.PI / 2]] : []
  if (!nuit) MANNEQUINS.slice(0, Math.min(3, Math.floor((nb - l.length) / 3))).forEach((x) => l.push([x, Z_MANNEQUIN - 1.25, 0]))
  for (const [x, z] of places) l.push([x, z, l.length + 1 >= nb ? Math.PI : Math.PI / 2], [x + FACE, z, -Math.PI / 2])
  return l.slice(0, nb)
}

export function exercer(n: number, heure: number, nuit: boolean, o: Terrain): void {
  const t = heure - (o.origine ?? 0)
  // un coup commencé avant leur arrivée n'a pas lieu
  const la = (i: number) => heure - Math.max(o.origine ?? 0, o.allees?.arrivee(i) ?? -1e9)
  const vu = (d: number, i: number, j = i) => d <= la(i) && d <= la(j)
  // la nuit, l'aire est rendue à deux veilleurs
  reperer(o.obstacles)
  const nb = Math.min(24, nuit ? Math.min(2, n) : n)
  const chef = nb >= 5 && !nuit ? 1 : 0
  const frappeurs = nuit ? 0 : Math.min(3, Math.floor((nb - chef) / 3))
  // qui revient d'un assaut garde ses armes ; les autres ont celles de leur rang
  const arme = (i: number) => {
    const h = o.hommes?.[i]
    return h ? { k: h.modele, t: h.teinte } : garde(i === 0 || i % 3 === 2 ? 'veteran' : 'soldat', i, signer(o.teinte, anonyme(i, CASERNE)))
  }
  const poser = (i: number, x: number, z: number, lacet: number, geste: number, marche = 0, phase = i * 1.7, k = 1) => {
    const id = `e${i}`
    const va = o.allees?.ou(i, heure)
    if (va) [x, z, lacet, geste, marche, phase] = [va.x, va.z, va.lacet, 0, va.marche, va.phase]
    const ecoute = o.parle === id
    o.soldats.set(id, { p: [x, 0, z], unite: 'hoplite' })
    const h = o.hommes?.[i]
    const g = arme(i)
    o.files[selonDistance(g.k, o.oeil, x, 0, z)].mettre(x, 0, z, ecoute ? Math.atan2(o.chef.px - x, o.chef.pz - z) : lacet, g.t, h?.taille ?? k, phase, ecoute ? 0 : marche, ecoute ? 0 : geste)
  }
  let i = 0
  if (chef) {
    // il longe les rangs, s'arrête, regarde, repart dans l'autre sens
    const u = (t * 0.045) % 2
    const s = u < 1 ? u : 2 - u
    const pas = s * 4
    const e = pas - Math.floor(pas)
    const va = e < 0.55 && s < 0.999
    const x = X0 + ((Math.floor(pas) + borne(e / 0.55, 0, 1)) / 4) * 4.4
    poser(i++, x, 6, va ? (u < 1 ? Math.PI / 2 : -Math.PI / 2) : Math.floor(pas) % 2 ? 0 : Math.PI, 0, va ? 0.6 : 0, 0, 1.06)
  }
  MANNEQUINS.forEach((x, k) => {
    const c = (t + k * 0.9) % 2.3
    // le poteau encaisse, vibre et se calme
    const depuis = c - COUP * 0.52
    const choc = k < frappeurs && depuis > 0 && vu(c, i) ? 0.06 * Math.exp(-depuis * 4) * Math.abs(Math.cos(depuis * 16)) : 0
    o.files.mannequin.mettre(x, 0, Z_MANNEQUIN, Math.PI, BOIS, 1, 0, 0, 0, choc)
    if (k < frappeurs) poser(i++, x, Z_MANNEQUIN - 1.25, 0, c < COUP && vu(c, i - 1) ? COMBAT.ESTOC + c / COUP : COMBAT.GARDE + 0.99)
  })
  for (let p = 0; i < nb && p < places.length; p++) {
    const [x, z] = places[p]
    const seul = i + 1 >= nb
    const c = (t + p * 1.31) % ECHANGE
    for (let s = 0; s < 2 && i < nb; s++) {
      const d = (c + s * (ECHANGE / 2)) % ECHANGE
      const j = seul ? i : i + (s ? -1 : 1)
      const recu = (d - ECHANGE / 2 - COUP * 0.42) / 0.45
      const g = nuit || seul ? 0 : d < COUP && vu(d, i, j) ? COMBAT.ESTOC + d / COUP : recu > 0 && recu < 1 && vu(d - ECHANGE / 2, i, j) ? COMBAT.TOUCHE + recu * 0.99 : COMBAT.GARDE + 0.99
      poser(i++, x + s * FACE, z, seul ? Math.PI : s ? -Math.PI / 2 : Math.PI / 2, g)
    }
  }
  for (const q of o.allees?.sortants(heure) ?? []) {
    const g = arme(q.rang)
    o.files[selonDistance(g.k, o.oeil, q.x, 0, q.z)].mettre(q.x, 0, q.z, q.lacet, g.t, 1, q.phase, q.marche, 0)
  }
}
