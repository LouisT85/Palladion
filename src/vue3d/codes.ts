/* Ce que chaque sommet dit au shader : à part, pour que le tailleur (voir tailleur.ts) n'embarque pas tout le jeu. */

export const MAT = {
  UNI: 0,
  ENDUIT: 1,
  PIERRE: 2,
  MOELLON: 3,
  TUILE: 4,
  BOIS: 5,
  CHAUME: 6,
  FEUILLE: 7,
  MARBRE: 8,
  TISSU: 9,
  FEU: 10,
  BRONZE: 11,
  SOL: 12,
  ROCHE: 13,
  FENETRE: 14,
  /** prend la teinte de l'instance : tuniques, boucliers, panaches */
  TEINTE: 15,
  HERBE: 16,
  /** la pierre de la chaussée : grain lu dans le monde, teinte par exemplaire */
  PAVE: 17,
  /** pétales : dentelle de corolles sur les arbres, facettes nues dans les talus (voir fleurs.ts) */
  PETALE: 18,
} as const

export const PAS = 32 // octets par sommet
