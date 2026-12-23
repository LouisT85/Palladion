import type { Regard } from './regard'

/*
 * La manette : le stick gauche dose le pas, le droit porte le regard. Les boutons
 * rejouent les touches du clavier, et passent donc par les mêmes gardes que lui.
 */
const TOUCHES: Record<number, [string, string]> = { 0: ['Space', ' '], 2: ['KeyE', 'e'], 3: ['KeyG', 'g'] }
/** le repos d'un stick usé n'est jamais tout à fait nul ; passé ce seuil, la course repart de zéro */
const MORT = 0.16

/** un stick, centre mort retiré et course adoucie : [x, y] dans le disque unité */
export function stick(x: number, y: number, douceur = 1): [number, number] {
  const n = Math.hypot(x, y)
  if (!(n > MORT)) return [0, 0]
  const k = Math.min(1, (n - MORT) / (0.95 - MORT)) ** douceur / n
  return [x * k, y * k]
}

const avant = new Set<number>()
/** à chaque image ; `libre` : aucune fenêtre du jeu n'attend une réponse */
export function lireManette(r: Regard, dt: number, libre: boolean): void {
  const g = typeof navigator === 'undefined' || !navigator.getGamepads ? null : navigator.getGamepads().find((m) => m?.connected && m.mapping === 'standard')
  if (!g || !libre || r.mode !== 'pied') {
    r.pousse = [0, 0]
    r.presse = false
    avant.clear()
    return
  }
  r.pousse = stick(g.axes[0], g.axes[1])
  // gâchette droite, épaule droite ou stick enfoncé : au pas de course
  r.presse = [5, 7, 10].some((b) => g.buttons[b]?.pressed)
  const [x, y] = stick(g.axes[2] ?? 0, g.axes[3] ?? 0, 1.7)
  if (x || y) r.tourner(x * dt * 800, y * dt * 560)
  for (const [b, [code, key]] of Object.entries(TOUCHES)) {
    const n = Number(b)
    if (!g.buttons[n]?.pressed) avant.delete(n)
    else if (!avant.has(n)) {
      avant.add(n)
      for (const quoi of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(quoi, { code, key, bubbles: true }))
    }
  }
}
