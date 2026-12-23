/**
 * Charge un morceau du jeu à la demande. Une page restée ouverte pendant une mise en ligne
 * réclame des fichiers qui n'existent plus : on recharge (voir index.html) en laissant l'écran
 * d'attente, au lieu d'annoncer une panne. Si cela vient d'être tenté, la faute remonte.
 */
export async function charger<T>(morceau: () => Promise<T>): Promise<T> {
  try {
    return await morceau()
  } catch (e) {
    if ((window as { recharger?: () => boolean }).recharger?.()) return new Promise<T>(() => {})
    throw e
  }
}
