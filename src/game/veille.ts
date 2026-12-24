import { endormirAudio, reveillerAudio } from './audio'
import { endormi } from './horloge'

/*
 * LE VEILLEUR. Il fait battre le jeu tant qu'on le regarde, et l'endort dès qu'il
 * quitte l'écran : voir horloge.ts pour ce que « dormir » veut dire.
 */

/** un ordinateur qu'on rabat se tait sans prévenir la page : seul ce trou entre deux battements le dit */
const TROU_MS = 30_000

interface Jeu {
  tick: () => void
  dormir: (depuis?: number) => void
  reveiller: () => void
  save: () => void
}

export function veiller(jeu: () => Jeu, pas: number): () => void {
  let battu = Date.now()
  const battre = () => {
    if (!endormi() && Date.now() - battu > TROU_MS) {
      jeu().dormir(battu)
      jeu().reveiller()
    }
    battu = Date.now()
    jeu().tick()
  }
  const suivre = () => {
    if (document.visibilityState === 'hidden') {
      jeu().dormir()
      endormirAudio()
    } else {
      battu = Date.now()
      jeu().reveiller()
      reveillerAudio()
    }
  }
  const partir = () => jeu().save()

  const boucle = setInterval(battre, pas)
  document.addEventListener('visibilitychange', suivre)
  window.addEventListener('beforeunload', partir)
  // ouvert dans un onglet qu'on ne regarde pas encore
  if (document.visibilityState === 'hidden') suivre()
  return () => {
    clearInterval(boucle)
    document.removeEventListener('visibilitychange', suivre)
    window.removeEventListener('beforeunload', partir)
  }
}
