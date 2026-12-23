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
