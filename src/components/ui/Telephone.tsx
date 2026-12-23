import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GOD_IDS, RES } from '../../game/data'
import { ACTES_CAMPAGNE } from '../../game/campagne'
import { EFFETS_LIGNE, ORDRES_NEUTRES, PHASES, SEUIL_PANIQUE, SEUIL_PANIQUE_HEROS } from '../../game/combat'
import { paliersColere } from '../../game/colere'
import { HERO_IDS } from '../../game/heros'
import { missionsActives } from '../../game/missions'
import { METEOS, SAISONS } from '../../game/saisons'
import { armeeTotale, enrolables, etatActe, herosDisponible, popCap, stockageMax, tauxParMinute, totalEtoiles, useGame } from '../../game/store'
import { ETAPES } from '../../game/tutoriel'
import type { ResourceId } from '../../game/types'
import { SuiviActe } from './Campagne'
import { AlerteColere } from './Divin'
import { useRetour, useVolet, type Feuille } from './feuille'
import { BandeauAlerte, BoutonPleinEcran, DieuxRapides, EtatAssaut, JetonsEtat } from './Hud'
import { Icone } from './Icones'
import { MissionsTracker } from './Missions'
import { dec } from './nombre'
import { BarreOrdres } from './Ordres'
import { Picto, type PictoId } from './Picto'
import { PanneauPopulation } from './Population'
import { BandeauDefi } from './Recommencer'
import { BandeauSiege, mmss, useMaintenant, useSiege } from './Siege'
import { ControleSon } from './Son'

/*
 * LE JEU AU TÉLÉPHONE, TENU COUCHÉ.
 *
 * Quatre cents pixels de haut, deux pouces, et une cité à regarder. Le bandeau de
 * l'ordinateur y faisait défiler vingt-cinq jetons, trois cadres couvraient la
 * scène, et il ne restait nulle part où poser le doigt pour bouger la caméra.
 *
 * D'où trois règles :
 *   · une seule barre, qui ne défile pas : ce qu'on a, ce qui presse, le menu ;
 *   · le reste s'ouvre à la demande, un volet à la fois, toujours à droite ;
 *   · rien ne s'ouvre tout seul. Une menace fait battre son jeton, sans plus.
 */

const court = (n: number) => (n >= 10000 ? `${Math.floor(n / 1000)}k` : String(Math.floor(n)))

/** la leçon de Zeus montre des boutons rangés dans un volet : c'est au volet de s'ouvrir */
const RANGE: Record<string, Feuille> = {
  ambiance: 'temps',
  menace: 'temps',
  vitesses: 'temps',
  missions: 'missions',
  'bouton-pantheon': 'menu',
  'bouton-expeditions': 'menu',
  'bouton-heros': 'menu',
}

/** la mission la plus avancée : c'est celle qu'on finira la première */
function useMission(): { titre: string; compte: string; pretes: number } | null {
  const s = useGame()
  if (s.campagne && !s.campagne.fini) {
    const acte = ACTES_CAMPAGNE[s.campagne.acte]
    if (!acte) return null
    const vue = etatActe(s)
    const faits = s.campagne.objectifsFaits ?? []
    const reste = acte.objectifs.filter((o) => !o.facultatif && !faits.includes(o.id))
    if (!reste.length) return { titre: acte.titre, compte: '', pretes: 0 }
    const p = reste[0].progres(vue)
    return { titre: reste[0].texte, compte: p.max > 1 ? `${p.cur}/${p.max}` : '', pretes: 0 }
  }
  const l = missionsActives(s.missionsReclamees).map((m) => ({ m, p: m.progres(s) }))
  if (!l.length) return null
  const pretes = l.filter(({ p }) => p.cur >= p.max).length
  if (pretes) return { titre: pretes > 1 ? `${pretes} à prendre` : 'Récompense', compte: '', pretes }
  const { m, p } = l.reduce((a, b) => (b.p.cur / b.p.max > a.p.cur / a.p.max ? b : a))
  return { titre: m.titre, compte: p.max > 1 ? `${p.cur}/${p.max}` : '', pretes }
}

/** ce qui presse, le plus grave d'abord : un seul jeton, jamais une pile */
function usePresse(): { mot: string; picto: PictoId; genre: 'attaque' | 'secours'; vite: boolean; dit: string } | null {
  const enCours = useGame((s) => s.battle !== null)
  const vague = useGame((s) => s.warned && s.incomingWave !== null)
  const dans = useGame((s) => Math.max(0, s.nextAttackAt - s.lastSeen))
  const appel = useGame((s) => s.appelSecours)
  const now = useGame((s) => s.lastSeen)
  const fache = useGame((s) => GOD_IDS.some((g) => paliersColere(s.gods[g]?.relation ?? 0) > 0))
  const siege = useSiege()
  const horloge = useMaintenant(!!siege && !siege.fini)
  if (enCours) return null
  if (siege && !siege.fini && Number.isFinite(siege.prochaineAt)) {
    const r = Math.max(0, siege.prochaineAt - horloge)
    return { mot: mmss(r), picto: 'epees', genre: 'attaque', vite: r < 20000, dit: `Vague ${siege.vague + 1} dans ${mmss(r)}` }
  }
  if (vague) return { mot: mmss(dans), picto: 'epees', genre: 'attaque', vite: dans < 30000, dit: `Attaque ennemie dans ${mmss(dans)}` }
  if (appel) return { mot: mmss(appel.expireAt - now), picto: 'etendard', genre: 'secours', vite: false, dit: 'Un village appelle au secours' }
  if (fache) return { mot: 'Colère', picto: 'foudre', genre: 'attaque', vite: false, dit: 'Un dieu est en colère' }
  return null
}

export function BarreTelephone() {
  const s = useGame()
  const { ouverte, ouvrir } = useVolet()
  const taux = tauxParMinute(s)
  const libres = enrolables(s).length
  const mission = useMission()
  const presse = usePresse()
  const herosPrets = HERO_IDS.some((h) => herosDisponible(s, h))
  const basculer = (f: Feuille) => ouvrir(ouverte === f ? null : f)

  useRetour(ouverte !== null, () => ouvrir(null))
  useRetour(s.selected !== null, () => s.select(null))

  // choisir un bâtiment, ouvrir un grand panneau ou se battre range le volet
  const occupe = s.selected !== null || s.panel !== null || s.battle !== null || s.expedition !== null
  useEffect(() => {
    if (occupe) ouvrir(null)
  }, [occupe, ouvrir])

  // Zeus parle d'un bouton : on ouvre le volet où il se range, et on le referme après
  const lecon = s.tutoriel
  const enScene = s.mode !== null && s.panel === null
  useEffect(() => {
    if (lecon === null || !enScene) return
    const c = ETAPES[lecon]?.cibles?.map((c) => RANGE[c]).find(Boolean)
    ouvrir(c ?? null)
  }, [lecon, enScene, ouvrir])

  return (
    <header className="tel-barre">
      <button className="tel-res" data-tuto="ressources" onClick={() => basculer('temps')} aria-label="Réserves du village">
        {(Object.keys(RES) as ResourceId[]).map((r) => (
          <span key={r} className={taux[r] < 0 || s.resources[r] <= 0 ? 'baisse' : undefined}>
            <Icone id={r} taille={17} />
            {court(s.resources[r])}
          </span>
        ))}
        <span>
          <Icone id="faveur" taille={17} />
          {Math.floor(s.faveur)}
        </span>
      </button>
      <button className="tel-gens" data-tuto="habitants" onClick={() => s.ouvrirRecensement(true)} aria-label={`${s.pop} habitants sur ${popCap(s)}, ${libres} sans emploi, ${armeeTotale(s.army)} soldats`}>
        <Picto id="groupe" />
        <b>{s.pop}</b>
        {libres > 0 && <i className="tel-pastille">{libres}</i>}
        <Picto id="epees" />
        <b>{armeeTotale(s.army)}</b>
      </button>
      {mission && !s.battle ? (
        <button className={`tel-mission${mission.pretes ? ' prete' : ''}`} data-tuto="bouton-missions" aria-expanded={ouverte === 'missions'} onClick={() => basculer('missions')}>
          <Picto id={mission.pretes ? 'coffre' : 'laurier'} />
          <span>{mission.titre}</span>
          {mission.compte && <b>{mission.compte}</b>}
        </button>
      ) : s.battle ? (
        <Forces />
      ) : (
        <span className="tel-creux" />
      )}
      {presse && (
        <button className={`tel-presse ${presse.genre}${presse.vite ? ' vite' : ''}`} aria-label={presse.dit} aria-expanded={ouverte === 'alerte'} onClick={() => basculer('alerte')}>
          <Picto id={presse.picto} />
          <b>{presse.mot}</b>
        </button>
      )}
      <button className="tel-temps" aria-label={`Le temps : ${SAISONS[s.saison].nom}, vitesse ×${s.vitesse}`} aria-expanded={ouverte === 'temps'} onClick={() => basculer('temps')}>
        <Picto e={SAISONS[s.saison].emoji} />
        <b>×{s.battle ? 1 : s.vitesse}</b>
      </button>
      <button className={`tel-menu${herosPrets ? ' appelle' : ''}`} aria-expanded={ouverte === 'menu'} onClick={() => basculer('menu')}>
        Menu
      </button>
      {s.popOuvert && <PanneauPopulation onFermer={() => s.ouvrirRecensement(false)} />}
    </header>
  )
}

function Tuile({ picto, teinte, nom, badge, tuto, agir }: { picto: PictoId; teinte?: string; nom: string; badge?: ReactNode; tuto?: string; agir: () => void }) {
  return (
    <button className="tel-tuile" data-tuto={tuto} onClick={agir}>
      <span className={`jeton${teinte ? ` t-${teinte}` : ''}`}>
        <Picto id={picto} />
      </span>
      <span>{nom}</span>
      {badge && <i className="tel-pastille">{badge}</i>}
    </button>
  )
}

function Menu() {
  const s = useGame()
  const ouvrir = useVolet((v) => v.ouvrir)
  const brancher = useVolet((v) => v.brancher)
  const va = (p: Parameters<typeof s.openPanel>[0]) => () => {
    ouvrir(null)
    s.openPanel(p)
  }
  const heros = HERO_IDS.filter((h) => herosDisponible(s, h)).length
  const etoiles = totalEtoiles(s.expeditions)
  return (
    <>
      <div className="tel-tuiles">
        <Tuile picto="carte" teinte="port" nom="Expéditions" tuto="bouton-expeditions" badge={s.appelSecours ? '!' : etoiles > 0 ? `★${etoiles}` : null} agir={va('expeditions')} />
        <Tuile picto="foudre" teinte="temple" nom="Panthéon" tuto="bouton-pantheon" agir={va('pantheon')} />
        <Tuile picto="casque" teinte="forge" nom="Héros" tuto="bouton-heros" badge={heros || null} agir={va('heros')} />
        {!(s.campagne && !s.campagne.fini) && <Tuile picto="laurier" teinte="maisons" nom="Missions" agir={va('missions')} />}
        <Tuile picto="bouclier" teinte="caserne" nom="Défense" agir={va('plandefense')} />
        <Tuile picto="cheval" teinte="remparts" nom="La Chute" agir={va('campagne')} />
        <Tuile picto="etoile" teinte="bronze" nom="Hauts faits" agir={va('hauts-faits')} />
        <Tuile picto="parchemin" teinte="carriere" nom="Journal" agir={va('journal')} />
        <Tuile picto="tablette" teinte="redoute" nom="Annales" agir={va('annales')} />
        <Tuile picto="lampe" teinte="scierie" nom="Aide" agir={va('aide')} />
      </div>
      <h3>La vue</h3>
      <div className="tel-reglages" ref={brancher} />
      <h3>L’appareil</h3>
      <div className="tel-reglages">
        <span className="tel-ligne">
          Son et musique <ControleSon />
        </span>
        <span className="tel-ligne">
          Plein écran <BoutonPleinEcran />
        </span>
      </div>
    </>
  )
}

/** ce que le village possède et ce qui lui arrive, en clair : la barre n'en montre que les chiffres */
function Temps() {
  const s = useGame()
  const taux = tauxParMinute(s)
  return (
    <>
      <JetonsEtat />
      <h3>Les réserves</h3>
      <dl className="tel-reserves">
        {(Object.keys(RES) as ResourceId[]).map((r) => (
          <div key={r}>
            <dt>
              <Icone id={r} taille={18} /> {RES[r].nom}
            </dt>
            <dd className={s.resources[r] >= stockageMax(s) ? 'plein' : undefined}>
              {Math.floor(s.resources[r])} <small>/ {stockageMax(s)}</small>
            </dd>
            <dd className={taux[r] < 0 ? 'baisse' : undefined}>
              {taux[r] >= 0 ? '+' : ''}
              {dec(taux[r])} par min
            </dd>
          </div>
        ))}
        <div>
          <dt>
            <Icone id="faveur" taille={18} /> Faveur
          </dt>
          <dd>{Math.floor(s.faveur)}</dd>
          <dd>sur 100</dd>
        </div>
      </dl>
      {(Object.keys(RES) as ResourceId[]).some((r) => s.resources[r] >= stockageMax(s)) && (
        <p className="tel-note plein">Entrepôt plein : ce qui rentre est perdu. Agrandissez l’Agora.</p>
      )}
      <p className="tel-note">
        Ciel : {METEOS[s.meteo].nom.toLowerCase()}. {SAISONS[s.saison].desc}
      </p>
    </>
  )
}

const TITRES: Record<Exclude<Feuille, 'lieux'>, string> = { menu: 'Menu', missions: 'À faire', alerte: 'Alerte', temps: 'Le village' }

/** le volet de droite : un seul à la fois, la cité reste visible à côté */
export function VoletTelephone() {
  const { ouverte, ouvrir } = useVolet()
  const campagne = useGame((s) => s.campagne !== null && !s.campagne.fini)
  const corps = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (corps.current) corps.current.scrollTop = 0
  }, [ouverte])
  if (!ouverte || ouverte === 'lieux') return null
  return (
    <aside className={`tel-volet v-${ouverte}`} aria-label={TITRES[ouverte]}>
      <header>
        <h2>{TITRES[ouverte]}</h2>
        <button className="fermer" onClick={() => ouvrir(null)} aria-label="Fermer">
          ✕
        </button>
      </header>
      <div className="tel-corps" ref={corps}>
        {ouverte === 'menu' && <Menu />}
        {ouverte === 'temps' && <Temps />}
        {ouverte === 'missions' && (campagne ? <SuiviActe deplie /> : <MissionsTracker deplie />)}
        {ouverte === 'alerte' && (
          <>
            <BandeauAlerte />
            <BandeauSiege />
            <AlerteColere />
            <BandeauDefi />
          </>
        )}
      </div>
    </aside>
  )
}

/** la barre du haut n'a que la place d'un mot ; la phrase entière reste pour qui écoute l'écran */
const BREF: typeof PHASES = { approche: 'Approche', siege: 'Au mur', melee: 'Mêlée', fini: 'Fin' }

/** les deux camps, dans la barre du haut : le champ de bataille n'a plus à les porter */
function Forces() {
  const b = useGame((s) => s.battle)
  if (!b) return null
  const debout = (camp: string) => b.fighters.filter((f) => f.camp === camp && f.etat !== 'mort' && f.etat !== 'fuite').length
  const [nous, eux] = [debout('defense'), debout('attaque')]
  return (
    <span className="tel-forces" role="img" aria-label={`${PHASES[b.phase]} : ${nous} défenseurs contre ${eux} assaillants`}>
      <b>{nous}</b>
      <i style={{ ['--part' as string]: `${(nous / Math.max(1, nous + eux)) * 100}%` }} />
      <b>{eux}</b>
      <span>{BREF[b.phase]}</span>
    </span>
  )
}

const CLE_ORDRES = 'palladion-ordres-deplies'

/** ce qu'il reste des ordres une fois repliés : la posture tenue, le moral, le champion d'en face */
function OrdresReplies({ deplier }: { deplier: () => void }) {
  const b = useGame((s) => s.battle ?? s.expedition?.battle ?? null)
  // loin de chez soi, ce sont les nôtres qui attaquent
  const camp = useGame((s) => (s.battle ? 'defense' : 'attaque'))
  if (!b) return null
  const ligne = EFFETS_LIGNE[(b.ordres ?? ORDRES_NEUTRES).ligne]
  const nous = b.fighters.filter((f) => f.camp === camp && f.etat !== 'mort' && f.etat !== 'fuite')
  const moral = nous.length ? (b.moral?.[camp] ?? 1) : 0
  const rompt = nous.length > 0 && moral < (nous.some((f) => f.heros) ? SEUIL_PANIQUE_HEROS : SEUIL_PANIQUE)
  const ch = b.champion && !b.champion.abattu ? b.champion : null
  return (
    <button className="tel-replie" aria-expanded={false} aria-label={`Ordres : ${ligne.nom}, moral ${Math.round(moral * 100)} %`} onClick={deplier}>
      <Picto e={ligne.emoji} /> {ligne.nom.split(' ')[0]}
      <span className={`moral-jauge${rompt ? ' rompt' : ''}`}>
        <div style={{ width: `${Math.round(moral * 100)}%` }} />
      </span>
      {rompt && <b>La ligne rompt</b>}
      {ch && <b>{ch.nom}</b>}
      <span className="pli">Ordres ▴</span>
    </button>
  )
}

/** pendant l'assaut, en bas : une pastille, qui se déplie en rangée d'ordres, de dieux et de héros */
export function OrdresTelephone({ children }: { children?: ReactNode }) {
  const [deplies, setDeplies] = useState(() => localStorage.getItem(CLE_ORDRES) === '1')
  const plier = (v: boolean) => {
    setDeplies(v)
    localStorage.setItem(CLE_ORDRES, v ? '1' : '0')
  }
  if (!deplies)
    return (
      <div className="tel-ordres">
        <OrdresReplies deplier={() => plier(true)} />
      </div>
    )
  return (
    <div className="tel-ordres">
      <div className="tel-etat">
        <EtatAssaut />
        <button className="tel-plier" aria-expanded onClick={() => plier(false)}>
          Replier ▾
        </button>
      </div>
      <div className="tel-rang">
        <BarreOrdres />
        <DieuxRapides />
        {children}
      </div>
    </div>
  )
}

