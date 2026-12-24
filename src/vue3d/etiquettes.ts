import type { BuildingId } from '../game/types'

/** la légende de la cité : un nom court, une couleur, la même au-dessus du toit et sur le plan */
export const LEGENDE: Record<BuildingId, { nom: string; couleur: string }> = {
  agora: { nom: 'Agora', couleur: '#f2cb57' },
  remparts: { nom: 'Remparts', couleur: '#d9cdb4' },
  temple: { nom: 'Temple', couleur: '#a9c6ff' },
  forge: { nom: 'Forge', couleur: '#ff9d57' },
  caserne: { nom: 'Caserne', couleur: '#ff8175' },
  maisons: { nom: 'Maisons', couleur: '#e8b48c' },
  redoute: { nom: 'Redoute', couleur: '#c9a6e8' },
  ferme: { nom: 'Ferme', couleur: '#e6d36a' },
  scierie: { nom: 'Bûcherons', couleur: '#93cf82' },
  carriere: { nom: 'Carrière', couleur: '#c3ccd3' },
  port: { nom: 'Port', couleur: '#6fd3dd' },
}

const CLE_CONTOURS = 'palladion-contours'
/** les édifices se cernent-ils de leur couleur ? Oui, sauf si le joueur l'a refusé */
export function contoursVoulus(): boolean {
  try {
    return localStorage.getItem(CLE_CONTOURS) !== 'non'
  } catch {
    return true
  }
}
export function vouloirContours(v: boolean): void {
  try {
    localStorage.setItem(CLE_CONTOURS, v ? 'oui' : 'non')
  } catch {
    // stockage refusé : le choix vaut pour cette visite
  }
}

/** ce qu'il faut savoir d'un édifice pour décider de son contour : où l'on est, à quelle distance, sa taille */
export interface Cerne {
  mode: string
  id: BuildingId
  niveau: number
  ruine: boolean
  distance: number
  rayon: number
  designe: boolean
}
const doux = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** la force du contour, de 0 à 1. Le rempart n'en a pas : il ferait le tour de tout */
export function cerneVoulu({ mode, id, niveau, ruine, distance, rayon, designe }: Cerne): number {
  if (id === 'remparts' || niveau <= 0 || ruine) return 0
  if (designe) return 1
  if (mode === 'survol') return 0.8
  // sous le nez on sait où l'on est ; au bout de la plaine, un trait de plus ne dirait rien
  if (mode === 'pied') return 0.72 * doux(rayon * 0.45, rayon * 0.45 + 3, distance) * (1 - doux(48, 62, distance))
  return 0
}

/** une étiquette posée : son centre, son pied, sa demi-largeur */
export type Pose = readonly [x: number, y: number, demi: number]

/** la hauteur où poser une étiquette pour qu'elle n'en recouvre aucune : elle ne fait que monter */
export function empiler(poses: readonly Pose[], x: number, y: number, demi: number, pas: number, haut = -Infinity): number {
  const depart = y
  // chaque voisine ne peut la pousser qu'une fois, de la plus basse à la plus haute
  for (const [ox, oy, od] of [...poses].sort((a, b) => b[1] - a[1])) if (Math.abs(ox - x) < od + demi && Math.abs(oy - y) < pas) y = oy - pas
  if (y >= haut) return y
  // plus de place au-dessus : elle sortirait de l'image. On la descend sous celles qui la gênent
  y = Math.max(depart, haut)
  for (const [ox, oy, od] of [...poses].sort((a, b) => a[1] - b[1])) if (Math.abs(ox - x) < od + demi && Math.abs(oy - y) < pas) y = oy + pas
  return y
}
