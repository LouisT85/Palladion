import { lazy, Suspense, useEffect, useState } from 'react'
import { TICK_MS } from './game/data'
import { HERO_IDS } from './game/heros'
import { missionsActives } from './game/missions'
import { herosDisponible, totalEtoiles, useGame } from './game/store'
import { VillageMap } from './components/map/VillageMap'
import { Encres } from './components/map/Vignette'
import { useTelephone } from './components/ui/feuille'
import { Paysage } from './components/ui/Paysage'
import { BarreTelephone, OrdresTelephone, VoletTelephone } from './components/ui/Telephone'
import { BandeauAlerte, BarreRessources, BoutonPleinEcran, JetonsEtat, Toasts } from './components/ui/Hud'
import { charger } from './charger'
import { HAUTS_FAITS } from './game/hautsfaits'
import { BandeauSiege, ModaleFinSiege } from './components/ui/Siege'
import { AlerteColere, PanneauOracles, PanneauReliques } from './components/ui/Divin'
import { PanneauCommerce } from './components/ui/Commerce'
import { PanneauMerveilles, PanneauTechnologies } from './components/ui/Progres'
import { PanneauEspions } from './components/ui/Espions'
import { BandeauDefi, PanneauDefi, PanneauHeritage } from './components/ui/Recommencer'
import { ModaleFinPartie, PanneauHautsFaits } from './components/ui/HautsFaits'
import { ModaleArcHeros, PanneauHeros } from './components/ui/Heros'
import { MissionsTracker, PanneauMissions } from './components/ui/Missions'
import { PanneauSauvegardes } from './components/ui/Sauvegardes'
import {
  ModaleChoixMode,
  ModaleEchecActe,
  ModaleEpilogue,
  ModaleProlologue,
  PanneauCampagne,
  SuiviActe,
} from './components/ui/Campagne'
import { Astuce } from './components/ui/Infobulle'
import { Picto } from './components/ui/Picto'
import { Compteur } from './components/ui/Compteur'
import { ControleSon, useSons } from './components/ui/Son'
import { Tutoriel } from './components/ui/Tutoriel'
import { AnimationVictoire } from './components/ui/Victoire'
import { PanneauBatiment } from './components/ui/PanneauBatiment'
import { Pantheon } from './components/ui/Pantheon'
import { ExpeditionScene, PanneauExpeditions } from './components/ui/Expeditions'
import { PanneauPlanDefense } from './components/ui/PlanDefense'
import { PanneauFlotte } from './components/ui/Flotte'
import { PanneauBlocus } from './components/ui/Blocus'
import { PanneauHecatombe } from './components/ui/Hecatombe'
import { PanneauColonies } from './components/ui/Colonies'
import { PanneauDuel } from './components/ui/Duel'
import { PanneauLazaret } from './components/ui/Lazaret'
import {
  ModaleAide,
  ModaleEvenement,
  ModaleHorsLigne,
  ModaleJournal,
  ModaleRapportBataille,
} from './components/ui/Modales'
import { PanneauAnnales } from './components/ui/Annales'

/**
 * On joue en 3D d'emblée ; la carte reste à portée de bouton, et sert de repli
 * là où la carte graphique ne suit pas. Le mode test, lui, garde la carte : les
 * parcours de bout en bout y cliquent des emplacements.
 */
const CLE_VUE = 'palladion-vue'
function vueInitiale(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined' || import.meta.env.MODE === 'test') return false
  try {
    return localStorage.getItem(CLE_VUE) !== 'carte'
  } catch {
    return true
  }
}
const Vue3D = lazy(() => charger(() => import('./vue3d/Vue3D')))

export default function App() {
  const [en3D, retenirVue] = useState(vueInitiale)
  const setEn3D = (v: boolean) => {
    retenirVue(v)
    try {
      localStorage.setItem(CLE_VUE, v ? '3d' : 'carte')
    } catch {
      // stockage refusé : on choisira de nouveau la prochaine fois
    }
  }
  const tel = useTelephone()
  const enAssaut = useGame((s) => s.battle !== null)
  const lecon = useGame((s) => s.tutoriel !== null)
  const vue3D = en3D
  const init = useGame((s) => s.init)
  const panel = useGame((s) => s.panel)
  const expedition = useGame((s) => s.expedition)
  const etoiles = useGame((s) => totalEtoiles(s.expeditions))
  // pastilles d'appel : un héros à recruter, un village qui crie au secours
  const herosARecruter = useGame((s) => HERO_IDS.filter((h) => herosDisponible(s, h)).length)
  const appel = useGame((s) => s.appelSecours !== null)
  // en campagne, le bandeau change de boutons : l'acte prime sur le fil rouge
  const campagne = useGame((s) => s.campagne !== null && !s.campagne.fini)
  // une récompense de mission qui attend est une pastille, comme un héros à recruter
  const missionsPretes = useGame((s) =>
    missionsActives(s.missionsReclamees).filter((m) => {
      const p = m.progres(s)
      return p.cur >= p.max
    }).length,
  )
  const openPanel = useGame((s) => s.openPanel)
  // la bande-son suit l'état du jeu : lyre, cors, tambour de siège
  useSons()

  useEffect(() => {
    init()
    const boucle = setInterval(() => useGame.getState().tick(), TICK_MS)
    const onCache = () => {
      if (document.visibilityState === 'hidden') useGame.getState().save()
    }
    // vitesses façon Sims : touches 1 à 4
    const onTouche = (e: KeyboardEvent) => {
      const vitesses: Record<string, number> = { '1': 1, '2': 2, '3': 4, '4': 8 }
      // on nomme son chef : ce chiffre est une lettre
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      if (e.key in vitesses) useGame.getState().setVitesse(vitesses[e.key])
    }
    window.addEventListener('visibilitychange', onCache)
    window.addEventListener('beforeunload', () => useGame.getState().save())
    window.addEventListener('keydown', onTouche)
    return () => {
      clearInterval(boucle)
      window.removeEventListener('visibilitychange', onCache)
      window.removeEventListener('keydown', onTouche)
    }
  }, [init])

  return (
    <div className={`app${tel ? ' tel' : ''}`}>
      {vue3D && <Encres />}
      <Compteur />
      {/*
        Deux rangs, deux idées : en haut ce que le village POSSÈDE, en bas ce qui
        lui ARRIVE - avec les boutons qui ouvrent les grands panneaux. Tout tenait
        sur une ligne, et rien ne s'y lisait plus.
      */}
      {tel ? (
        <BarreTelephone />
      ) : (
        <header className="hud">
          <div className="hud-rang">
            <div className="logo">
              PALLADION
              <small>guerre de Troie</small>
            </div>
            <BarreRessources />
          </div>
          <div className="hud-rang">
          {/* les libellés s'effacent sur écran étroit : les pictogrammes suffisent */}
          <div className="hud-actions">
            <Astuce
              titre="Expéditions"
              resume="Les huit places fortes de la Troade : les piller pour leur butin, ou les secourir pour en faire des alliés. Et ce que chacune pense de vous."
              note={appel ? 'Un village assiégé appelle à l’aide - la fenêtre se referme vite.' : undefined}
            >
              <button
                data-tuto="bouton-expeditions"
                onClick={() => openPanel('expeditions')}
                className={appel ? 'appelle' : undefined}
              >
                <span className="jeton t-port"><Picto id="carte" /></span><span className="lbl">Expéditions</span>
                {/* un émoji seul ne disait rien à qui ne le remarquait pas : on écrit le mot */}
                {appel ? <span className="badge-secours">SECOURS</span> : etoiles > 0 ? ` ★${etoiles}` : ''}
              </button>
            </Astuce>
            <Astuce
              titre="Le Panthéon"
              resume="Quatre Olympiens, leurs bénédictions, et l’arbre de faveur : la relation à un dieu se dépense en grâces permanentes."
            >
              <button data-tuto="bouton-pantheon" onClick={() => openPanel('pantheon')}>
                <span className="jeton t-temple"><Picto id="foudre" /></span><span className="lbl">Panthéon</span>
              </button>
            </Astuce>
            <Astuce
              titre="Les héros"
              resume="Les huit noms de la matière troyenne : les recruter, les faire monter, trancher leurs dilemmes. Ce sont des hôtes exigeants, pas une collection."
              note={herosARecruter > 0 ? `${herosARecruter} héros accepteraient de vous servir dès maintenant.` : undefined}
            >
              <button
                data-tuto="bouton-heros"
                onClick={() => openPanel('heros')}
                className={herosARecruter > 0 ? 'appelle' : undefined}
              >
                <span className="jeton t-forge"><Picto id="casque" /></span><span className="lbl">Héros</span>
                {herosARecruter > 0 ? ` ${herosARecruter}` : ''}
              </button>
            </Astuce>
            {!campagne && (
              <Astuce
                titre="Le fil rouge"
                resume="Cinquante-cinq missions à récompense, acte par acte : la main courante du bac à sable, qui vous montre ce qu’il reste à découvrir."
                note={missionsPretes > 0 ? `${missionsPretes} récompense(s) vous attendent.` : undefined}
              >
                <button
                  data-tuto="bouton-missions"
                  onClick={() => openPanel('missions')}
                  className={missionsPretes > 0 ? 'appelle' : undefined}
                >
                  <span className="jeton t-maisons"><Picto id="laurier" /></span><span className="lbl">Missions</span>
                  {missionsPretes > 0 && <span className="pastille-nb">{missionsPretes}</span>}
                </button>
              </Astuce>
            )}
            {/*
              « La Chute » se voit dans LES DEUX MODES. Auparavant ce bouton
              n'apparaissait qu'une fois la campagne commencée, et l'on n'y entrait
              que par le bas de l'aide : un joueur de bac à sable pouvait régner
              cent journées sans soupçonner qu'une campagne existe.
            */}
            <Astuce
              titre="« La Chute »"
              resume={
                campagne
                  ? 'Les cinq actes qui suivent l’Iliade, du débarquement achéen à la nuit du cheval - et où vous en êtes.'
                  : 'L’autre façon de régner : cinq chapitres écrits, des objectifs imposés, une situation héritée d’un acte à l’autre. On peut y perdre un acte - on le reprend, pas la campagne.'
              }
              note={campagne ? undefined : 'Vous jouez en bac à sable : entrer dans la campagne remplacera votre cité.'}
            >
              <button onClick={() => openPanel('campagne')} className={campagne ? undefined : 'campagne-decouverte'}>
                <span className="jeton t-remparts"><Picto id="cheval" /></span><span className="lbl">La Chute</span>
              </button>
            </Astuce>
            <Astuce
              titre="Hauts faits et prestige"
              resume={`${HAUTS_FAITS.length} hauts faits, du premier mur à la légende. C’est aussi d’ici qu’on abdique pour voir le bilan de son règne.`}
            >
              <button onClick={() => openPanel('hauts-faits')}>
                <span className="jeton t-bronze"><Picto id="etoile" /></span><span className="lbl">Hauts faits</span>
              </button>
            </Astuce>
            <Astuce
              titre="Le journal"
              resume="Rapports de bataille, dilemmes tranchés, arrivées et départs : tout ce qui s’est passé, dans l’ordre où c’est arrivé."
            >
              <button onClick={() => openPanel('journal')}>
                <span className="jeton t-carriere"><Picto id="parchemin" /></span><span className="lbl">Journal</span>
              </button>
            </Astuce>
            <Astuce
              titre="Les annales"
              resume="Les courbes du règne : greniers, menace, garnison, ambiance, prestige. Un relevé toutes les trente secondes - de quoi voir venir une pente avant qu’elle ne coûte cher."
            >
              <button onClick={() => openPanel('annales')}>
                <span className="jeton t-redoute"><Picto id="tablette" /></span><span className="lbl">Annales</span>
              </button>
            </Astuce>
            <Astuce titre="Comment jouer" resume="Toutes les règles, dans l’ordre où elles servent - et de quoi refaire la leçon de Zeus.">
              <button className="bouton-aide" onClick={() => openPanel('aide')}>?</button>
            </Astuce>
            <ControleSon />
            <BoutonPleinEcran />
            </div>
            <JetonsEtat />
          </div>
        </header>
      )}

      {/*
       * Pendant une expédition, la scène du raid occupe tout l'écran et la carte
       * du village est INTÉGRALEMENT masquée par elle. Mesuré : la carte gardait
       * pourtant ses ~4900 nœuds montés, ses animations en marche et ses filtres
       * rastérisés derrière le voile - la scène du raid, elle, n'en compte que
       * 714. On payait le village entier pour regarder un champ de bataille. Un
       * `display:none` suffit : plus de mise en page, plus de peinture, et les
       * horloges reprennent où elles étaient au retour.
       */}
      <main className={`scene${expedition ? ' scene-derriere' : ''}`}>
        {vue3D ? (
          <Suspense fallback={<div className="v3d-attente">On taille la pierre…</div>}>
            <Vue3D quitter={() => setEn3D(false)} enPause={expedition !== null} />
          </Suspense>
        ) : (
          <>
            <VillageMap />
            {!lecon && (
              <button className="v3d-entrer" onClick={() => setEn3D(true)} aria-label="Voir la cité en 3D">
                <Picto id="oeil" /> Vue 3D
              </button>
            )}
          </>
        )}
        {tel ? (
          <>
            {enAssaut && !expedition && <OrdresTelephone />}
            <VoletTelephone />
          </>
        ) : (
          <>
            <BandeauAlerte />
            {/* le siège tient son propre compte à rebours : il rend null hors du mode */}
            {!enAssaut && <BandeauSiege />}
            {/* un dieu courroucé s'annonce avant de frapper : la colère doit se voir */}
            <AlerteColere />
            {/* le défi de la semaine annonce sa graine et son objectif */}
            <BandeauDefi />
            {/* en campagne, l'acte remplace le fil rouge : c'est lui qui dit pourquoi on joue */}
            {campagne ? <SuiviActe /> : <MissionsTracker />}
          </>
        )}
        <PanneauBatiment />
        <Toasts />
      </main>

      {panel === 'aide' && <ModaleAide />}
      {panel === 'campagne' && <PanneauCampagne />}
      {panel === 'sauvegardes' && <PanneauSauvegardes />}
      {panel === 'pantheon' && <Pantheon />}
      {panel === 'heros' && <PanneauHeros />}
      {panel === 'missions' && <PanneauMissions />}
      {panel === 'hauts-faits' && <PanneauHautsFaits />}
      {panel === 'journal' && <ModaleJournal />}
      {panel === 'annales' && <PanneauAnnales />}
      {panel === 'oracles' && <PanneauOracles onFermer={() => openPanel(null)} />}
      {panel === 'reliques' && <PanneauReliques onFermer={() => openPanel(null)} />}
      {panel === 'commerce' && <PanneauCommerce onFermer={() => openPanel(null)} />}
      {panel === 'technologies' && <PanneauTechnologies onFermer={() => openPanel(null)} />}
      {panel === 'merveilles' && <PanneauMerveilles onFermer={() => openPanel(null)} />}
      {panel === 'espions' && <PanneauEspions onFermer={() => openPanel(null)} />}
      {panel === 'heritage' && <PanneauHeritage onFermer={() => openPanel(null)} />}
      {panel === 'defi' && <PanneauDefi onFermer={() => openPanel(null)} />}
      {panel === 'plandefense' && <PanneauPlanDefense onFermer={() => openPanel(null)} />}
      {panel === 'hecatombe' && <PanneauHecatombe onFermer={() => openPanel(null)} />}
      {panel === 'colonies' && <PanneauColonies onFermer={() => openPanel(null)} />}
      {panel === 'duel' && <PanneauDuel onFermer={() => openPanel(null)} />}
      {panel === 'blocus' && <PanneauBlocus onFermer={() => openPanel(null)} />}
      {panel === 'lazaret' && <PanneauLazaret onFermer={() => openPanel(null)} />}
      {panel === 'flotte' && <PanneauFlotte onFermer={() => openPanel(null)} />}
      {panel === 'expeditions' && !expedition && <PanneauExpeditions />}
      {expedition && <ExpeditionScene />}
      <ModaleHorsLigne />
      <ModaleEvenement />
      <ModaleArcHeros />
      <ModaleRapportBataille />
      <ModaleFinPartie />
      {/* en siège, c'est ce bilan qui clôt la partie, pas l'écran de fin ordinaire */}
      <ModaleFinSiege
        onFermer={() => {
          const jeu = useGame.getState()
          jeu.reset()
          jeu.choisirMode('siege')
        }}
      />
      <AnimationVictoire />
      {/* la campagne encadre la partie : choix du mode, prologue, épilogue, échec */}
      <ModaleChoixMode />
      <ModaleProlologue />
      <ModaleEpilogue />
      <ModaleEchecActe />
      {/* la leçon de Zeus passe au-dessus de tout : c'est elle qui mène la main */}
      <Tutoriel />
      <Paysage />
    </div>
  )
}
