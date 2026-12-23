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
