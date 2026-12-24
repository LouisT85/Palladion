import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCadre, useRetour } from './feuille'
import { Astuce } from './Infobulle'

/**
 * Le voile d'une décision, sans sortie. Il s'ouvre sans prévenir, parfois sous un pouce qui
 * marchait : les premiers instants ne valent pas réponse, sinon un glissé dépensait soixante bois.
 */
export function Decision({ cle, children }: { cle: string; children: ReactNode }) {
  const ouvert = useRef(0)
  const boite = useRef<HTMLDivElement | null>(null)
  useCadre(boite)
  useLayoutEffect(() => {
    ouvert.current = performance.now()
  }, [cle])
  return (
    <div
      className="voile"
      data-cadre=""
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      ref={boite}
      onClickCapture={(e) => {
        if (e.isTrusted && performance.now() - ouvert.current < 600) e.stopPropagation()
      }}
    >
      {children}
    </div>
  )
}

/**
 * Le gabarit des fenêtres sans croix : dilemme, absence, rapport, acte, fin de règne. Le titre et
 * les boutons ne bougent pas ; si le texte dépasse, c'est lui qui défile, et rien ne le recouvre.
 */
export function Fenetre({
  titre,
  sous,
  pied,
  classe,
  children,
}: {
  titre: ReactNode
  sous?: ReactNode
  pied?: ReactNode
  classe?: string
  children: ReactNode
}) {
  return (
    <div className={`modale fenetre${classe ? ` ${classe}` : ''}`}>
      <div className="fenetre-tete">
        {typeof titre === 'string' ? <h2>{titre}</h2> : titre}
        {sous && <div className="fenetre-sous">{sous}</div>}
      </div>
      <div className="fenetre-corps">{children}</div>
      {pied && <div className="fenetre-pied">{pied}</div>}
    </div>
  )
}

/*
 * LE CHÂSSIS COMMUN DES MENUS.
 *
 * Tous les panneaux qui s'ouvrent par-dessus la carte - panthéon, héros, hauts
 * faits, expéditions, missions, journal, recensement, aide - partageaient le
 * même squelette copié six fois, et se fermaient de six façons différentes :
 * un bouton en bas de page qu'il fallait aller chercher après avoir déroulé
 * quarante-cinq hauts faits, ou un clic dans le vide que rien n'annonçait.
 *
 * Il y a maintenant trois sorties, toujours les mêmes :
 *   · la CROIX en haut à droite, visible dès l'ouverture et qui ne défile pas ;
 *   · la touche ÉCHAP ;
 *   · le clic hors du cadre.
 *
 * Les modales de DÉCISION (dilemme, arc de héros, rapport de bataille, fin de
 * règne) n'utilisent pas ce châssis : elles n'ont pas de sortie, c'est exprès.
 */
export function Modale({
  titre,
  sous,
  onFermer,
  large,
  classe,
  dataTuto,
  fermerTexte = 'Fermer',
  children,
}: {
  titre: ReactNode
  /** une ligne d'explication sous le titre */
  sous?: ReactNode
  onFermer: () => void
  /** gabarit élargi : les listes à cartes (héros, hauts faits, expéditions) */
  large?: boolean
  classe?: string
  /** cible du tutoriel, portée par le cadre lui-même */
  dataTuto?: string
  /** libellé du bouton de bas de page - `null` pour ne pas en mettre */
  fermerTexte?: string | null
  children: ReactNode
}) {
  useRetour(true, onFermer)
  const cadre = useRef<HTMLDivElement | null>(null)
  useCadre(cadre)
  // Échap ferme : c'est le réflexe de tout le monde, et cela ne coûte rien
  useEffect(() => {
    const onTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer()
    }
    window.addEventListener('keydown', onTouche)
    return () => window.removeEventListener('keydown', onTouche)
  }, [onFermer])

  /*
   * PENDANT QU'ON DÉFILE, LES VIGNETTES SVG DU CORPS S'ARRÊTENT.
   *
   * Un `<svg>` dont l'horloge SMIL tourne réinvalide son calque à CHAQUE image,
   * quoi qu'il anime. Tant qu'il est immobile, la note est petite ; mais dans un
   * conteneur qui DÉFILE, Chromium ne peut plus réutiliser de tuile et repeint
   * tout le corps à chaque image. Le panthéon monte trois de ces horloges - les
   * aperçus de manifestation divine, 88 nœuds SMIL en tout - et les payait cher :
   *
   *   panthéon, défilement à la molette, carte du village déjà gelée
   *     horloges des vignettes libres ... 66,6 ms/image = 15,0 i/s
   *     horloges arrêtées ..............  16,7 ms/image = 59,9 i/s
   *   (build de production, A/B entrelacé, 6 tours ; les hauts faits, qui n'ont
   *    aucun SVG animé dans leur corps, défilaient déjà à 16,7 ms.)
   *
   * On ne les arrête donc que LE TEMPS DU GESTE, et on les rend 180 ms après le
   * dernier cran de molette : la vignette joue toujours sa manifestation en
   * boucle - promesse de son infobulle -, simplement pas pendant qu'elle file
   * sous les yeux du joueur. Écarté, mesuré sans effet : `content-visibility:
   * auto` sur les cartes de dieu (66,6 ms, inchangé).
   */
  const corps = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = corps.current
    if (!el) return
    let repos: number | undefined
    // le filtre n'est pas de la coquetterie : jsdom, qui fait tourner les tests
    // de rendu de ces mêmes panneaux, ne connaît pas l'horloge SMIL
    const horloges = () => Array.from(el.querySelectorAll('svg')).filter((s) => typeof s.pauseAnimations === 'function')
    // on ne rend que ce qu'on a pris : les dessins figés exprès (voir Vignette) se
    // réveillaient au premier défilement, et le panneau des missions coûtait alors
    // à lui seul trois fois le travail du jeu, jusqu'à ce qu'on le ferme
    const arretees = new Set<SVGSVGElement>()
    const rendre = () => {
      arretees.forEach((s) => s.unpauseAnimations())
      arretees.clear()
    }
    const onDefile = () => {
      // on requête à chaque cran : React peut remonter une vignette en cours de
      // route, et une horloge neuve repartirait sans qu'on le sache
      horloges().forEach((s) => {
        if (s.animationsPaused()) return
        s.pauseAnimations()
        arretees.add(s)
      })
      window.clearTimeout(repos)
      repos = window.setTimeout(rendre, 180)
    }
    el.addEventListener('scroll', onDefile, { passive: true })
    return () => {
      el.removeEventListener('scroll', onDefile)
      window.clearTimeout(repos)
      rendre()
    }
  }, [])

  /*
   * Portail vers `body`. Deux raisons, et le `backdrop-filter` du panneau de
   * bâtiment - qu'on a retiré depuis - n'en était que la troisième : `.panneau`
   * porte `overflow-y: auto` (il rognerait ce qui en sort) et, positionné avec
   * `z-index: 15`, il ouvre son propre contexte d'empilement. Le recensement,
   * qui s'ouvre depuis lui, doit donc sortir du flux quoi qu'il arrive.
   */
  return createPortal(
    <div className="voile" onClick={onFermer}>
      <div
        className={`modale modale-chassis${large ? ' large' : ''}${classe ? ` ${classe}` : ''}`}
        data-tuto={dataTuto}
        data-cadre=""
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        ref={cadre}
        onClick={(e) => e.stopPropagation()}
      >
        {/* le titre ne défile pas : la croix reste sous la main même au bas de
            quarante-cinq hauts faits */}
        <div className="modale-tete">
          <h2>{titre}</h2>
          {sous && <div className="modale-sous">{sous}</div>}
          <Astuce titre="✕ Fermer" resume="La touche Échap et un clic hors du panneau font la même chose.">
            <button className="modale-croix" onClick={onFermer} aria-label="Fermer">
              ✕
            </button>
          </Astuce>
        </div>
        <div className="modale-corps" ref={corps}>
          {children}
          {fermerTexte !== null && (
            <button style={{ width: '100%', marginTop: 14 }} onClick={onFermer}>
              {fermerTexte}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
