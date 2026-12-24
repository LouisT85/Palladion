import type { BuildingId } from '../game/types'

/** la légende de la cité : un nom court, une couleur, la même sur le plan et autour de l'édifice que l'on touche */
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
