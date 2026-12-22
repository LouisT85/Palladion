import { useEffect, useRef, useState } from 'react'
import {
  ambianceCourante,
  arreterAudio,
  audioPret,
  debloquerAudio,
  jouer,
  reglagesAudio,
  setAmbiance,
  setMuet,
  setVolume,
  setVolumeMusique,
  type Ambiance,
} from '../../game/audio'
import { CHAMPION_PAR_ID, ficheChampion } from '../../game/champions'
import { BUILDING_IDS } from '../../game/data'
import { descVague, tailleVague } from '../../game/combat'
import { avertir, basculerNotifs, etatNotifs, type EtatNotifs } from '../../game/notifications'
import { useGame } from '../../game/store'
import { Astuce } from './Infobulle'
import { Picto } from './Picto'

/*
 * Le pont entre l'état du jeu et le son. Aucune ligne de bruit dans le store :
 * on s'abonne aux transitions et on joue ce qu'elles racontent. Le contexte
 * audio n'est créé qu'au premier geste réel de l'utilisateur - politique des
 * navigateurs, et simple politesse.
 */

/** ce que la scène doit faire entendre en fond, à cet instant */
function ambianceDe(s: ReturnType<typeof useGame.getState>): Ambiance {
  if (s.battle) return 'siege'
  if (s.expedition && !s.expedition.result) return 'siege'
  return s.warned ? 'alerte' : 'paix'
}

export function useSons(): void {
  useEffect(() => {
    const geste = () => {
      debloquerAudio()
      setAmbiance(ambianceDe(useGame.getState()))
    }
    window.addEventListener('pointerdown', geste, { once: true })
    window.addEventListener('keydown', geste, { once: true })

    let prec = useGame.getState()
    let precNiveaux = BUILDING_IDS.reduce((a, b) => a + prec.buildings[b].level, 0)
    let precCooldowns = 0

    const desabonner = useGame.subscribe((s) => {
      if (!audioPret()) {
        prec = s
        return
      }
      // ── fond sonore ──
      const amb = ambianceDe(s)
      if (amb !== ambianceCourante()) setAmbiance(amb)

      // ── éclaireurs : les cors montent sur les murs ──
      if (s.warned && !prec.warned) {
        jouer('cor')
        /*
         * Et l'on prévient hors de l'onglet. C'est le seul endroit du code qui
         * sache qu'une vague vient d'être ANNONCÉE - le tick, lui, ne connaît que
         * des états, pas des transitions.
         */
        const champ = s.incomingChampion ? CHAMPION_PAR_ID[s.incomingChampion] : null
        avertir(
          'assaut',
          // un nom en tête de colonne mérite d'être dit dans le titre : c'est ce
          // qui décide si l'on revient tout de suite ou si l'on finit son café
          champ ? `${ficheChampion(champ.id).nom} marche sur votre village` : 'Assaut annoncé sur votre village',
          champ
            ? champ.presage
            : s.incomingWave
              ? `${tailleVague(s.incomingWave)} assaillants - ${descVague(s.incomingWave)}.`
              : 'Vos éclaireurs ont vu la poussière se lever.',
        )
      }
      // ── un village implore votre aide : la fenêtre est courte ──
      if (s.appelSecours && !prec.appelSecours) {
        avertir(
          'secours',
          'Un village implore votre aide',
          'Aucun butin à espérer - mais une alliance, et Zeus qui compte qui vient.',
        )
      }
      // ── l'assaut commence ──
      if (s.battle && !prec.battle) jouer('cor')
      // ── un pan de mur cède ──
      const brecheAvant = prec.battle?.secteurs.some((x) => x.breche) ?? false
      const brecheApres = s.battle?.secteurs.some((x) => x.breche) ?? false
      if (brecheApres && !brecheAvant) jouer('breche')
      const brecheExpAvant = prec.expedition?.battle.secteurs.some((x) => x.breche) ?? false
      const brecheExpApres = s.expedition?.battle.secteurs.some((x) => x.breche) ?? false
      if (brecheExpApres && !brecheExpAvant) jouer('breche')

      // ── issue d'une bataille ou d'un raid ──
      if (s.battleReport && !prec.battleReport) {
        jouer(s.battleReport.emoji === '🏆' ? 'victoire' : 'defaite')
      }
      if (s.expedition?.result && !prec.expedition?.result) {
        jouer(s.expedition.result.victoire ? 'victoire' : 'defaite')
      }

      // ── un dieu répond : le tonnerre roule ──
      const cds = Object.values(s.gods).reduce((a, g) => a + g.cooldownUntil, 0)
      if (precCooldowns > 0 && cds > precCooldowns + 1000) jouer('tonnerre')
      precCooldowns = cds

      // ── un chantier s'achève ──
      const niveaux = BUILDING_IDS.reduce((a, b) => a + s.buildings[b].level, 0)
      if (niveaux > precNiveaux) jouer('chantier')
      precNiveaux = niveaux

      // ── un haut fait tombe ──
      if ((s.hautsFaits?.length ?? 0) > (prec.hautsFaits?.length ?? 0)) jouer('piece')

      prec = s
    })

    // fracas d'armes : irrégulier, tant que la mêlée dure
    const armes = window.setInterval(() => {
      if (!audioPret()) return
      const s = useGame.getState()
      const b = s.battle ?? (s.expedition && !s.expedition.result ? s.expedition.battle : null)
      if (!b || b.phase === 'approche') return
      if (Math.random() < 0.6) jouer('fracas')
    }, 850)

    return () => {
      window.removeEventListener('pointerdown', geste)
      window.removeEventListener('keydown', geste)
      clearInterval(armes)
      desabonner()
      arreterAudio()
    }
  }, [])
}

/** haut-parleur du HUD : coupe-son et deux curseurs, persistés */
export function ControleSon() {
  const [reglages, setReglages] = useState(reglagesAudio)
  const [ouvert, setOuvert] = useState(false)
  const [notifs, setNotifs] = useState<EtatNotifs>(etatNotifs)

  // Échap et le clic à côté ferment, comme partout ailleurs
  const cadre = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: PointerEvent) => {
      if (!cadre.current?.contains(e.target as Node)) setOuvert(false)
    }
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false)
    }
    window.addEventListener('pointerdown', dehors)
    window.addEventListener('keydown', touche)
    return () => {
      window.removeEventListener('pointerdown', dehors)
      window.removeEventListener('keydown', touche)
    }
  }, [ouvert])

  const maj = (f: () => void) => {
    f()
    setReglages(reglagesAudio())
  }

  const icone = reglages.muet ? <Picto id="lyre-muette" /> : <Picto id="lyre" />

  return (
    <span className="son" ref={cadre}>
      <Astuce
        titre="Son et musique"
        resume={
          reglages.muet
            ? 'Tout est coupé. Ouvrez pour régler le volume, l’ambiance du village et les alertes.'
            : 'Volume, ambiance du village, bruits de bataille et notifications du navigateur.'
        }
      >
        <button
          className={`bouton-icone${reglages.muet ? '' : ' actif'}`}
          onClick={() => {
            debloquerAudio()
            setOuvert((o) => !o)
          }}
          aria-label="Réglages du son"
          aria-expanded={ouvert}
        >
          {icone}
        </button>
      </Astuce>
      {ouvert && (
        <div className="son-panneau">
          {/* même sortie que les grands panneaux : une croix, pas un clic dans le vide */}
          <div className="son-tete">
            <span>Son et musique</span>
            <button className="son-croix" onClick={() => setOuvert(false)} aria-label="Fermer">
              ✕
            </button>
          </div>
          <button
            className="son-muet"
            onClick={() => maj(() => setMuet(!reglages.muet))}
          >
            {reglages.muet ? 'Son coupé - rétablir' : 'Couper le son'}
          </button>
          <label>
            <span>Général</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(reglages.volume * 100)}
              onChange={(e) => maj(() => setVolume(Number(e.target.value) / 100))}
            />
          </label>
          <label>
            <span>Musique</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(reglages.musique * 100)}
              onChange={(e) => maj(() => setVolumeMusique(Number(e.target.value) / 100))}
            />
          </label>
          {/* les avertissements du navigateur : la seule chose qui prévienne
              quand l'onglet n'est pas regardé, et le jeu continue sans nous */}
          <button className="son-muet" onClick={() => void basculerNotifs().then(setNotifs)} disabled={notifs === 'indisponible' || notifs === 'refuse'}>
            {notifs === 'allume'
              ? 'Avertir hors de l’onglet - activé'
              : notifs === 'refuse'
                ? 'Avertissements bloqués par le navigateur'
                : notifs === 'indisponible'
                  ? 'Avertissements indisponibles ici'
                  : 'Avertir hors de l’onglet (assauts, secours)'}
          </button>
          <div className="son-note">
            Lyre, flûte de berger et bourdon chaud au village ; cors à l’alerte, tambour au siège. Tout est synthétisé,
            rien n’est téléchargé.
          </div>
        </div>
      )}
    </span>
  )
}
