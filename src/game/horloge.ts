/*
 * ═══════════════════════════ L'HORLOGE DU VILLAGE ═══════════════════════════
 *
 * Le village vit à sa propre heure, et elle s'arrête dès que le jeu n'est plus à
 * l'écran : application quittée, autre onglet, téléphone en veille, page fermée.
 *
 * Avant (jusqu'au 24 décembre 2026), toutes les échéances se lisaient sur l'heure
 * réelle. Répondre à un message suffisait pour qu'un assaut parte au retour, et une
 * nuit de sommeil en résolvait trois, avec leurs morts. Le joueur n'y pouvait rien.
 *
 * Plutôt que de repousser une à une les quarante échéances du jeu (et d'en oublier),
 * on retarde l'horloge qui les lit : pour le village, il ne s'est rien passé. Seules
 * les récoltes rentrent, voir `crediterAbsence` dans store.ts.
 *
 * Tout ce qui touche au JEU lit `maintenant()`. `Date.now()` ne sert plus qu'à dater
 * pour le joueur : une sauvegarde, un règne, un fichier.
 *
 * Familles, blocus, colonies, fièvre et duel ne rattrapent jamais plus d'une journée.
 * La règle date de l'époque où une nuit d'absence en faisait passer soixante ; elle
 * reste, pour une sauvegarde reprise à la main.
 */

/** ce que le village a de retard sur l'heure réelle */
let retard = 0
/** l'heure réelle à laquelle il s'est endormi ; null quand il est éveillé */
let couche: number | null = null

/** l'heure du village */
export const maintenant = (): number => (couche ?? Date.now()) - retard

export const endormi = (): boolean => couche !== null

/** l'horloge s'arrête ; `depuis` quand on ne l'apprend qu'après coup */
export function endormir(depuis = Date.now()): void {
  couche ??= depuis
}

/** l'horloge repart d'où elle s'était arrêtée ; rend la durée réelle du sommeil */
export function reveiller(): number {
  if (couche === null) return 0
  const absence = Date.now() - couche
  retard += absence
  couche = null
  return Math.max(0, absence)
}

/** cale l'horloge : une partie rouverte reprend à l'instant où elle s'est arrêtée */
export function reprendreA(t: number): number {
  couche = null
  retard = Date.now() - t
  return t
}

/** l'heure réelle à laquelle le joueur a vu son village pour la dernière fois : à écrire dans la sauvegarde */
export const vuA = (): number => couche ?? Date.now()
