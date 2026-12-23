import { charger } from '../../charger'
import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { GEO_EXPEDITION } from '../../game/combat'
import { BUILDINGS, MODE_TEST, UNITS, UNIT_IDS, WALL_HP, troupes as troupes0 } from '../../game/data'
import {
  MAX_TROUPES,
  RAID_COOLDOWN_MS,
  TRIBUT_MS,
  VILLAGES_CIBLES,
  VILLAGES_PAR_ID,
  assiegeants,
  garnisonEffective,
  puissanceAssiegeants,
  puissanceEffective,
  type Intention,
  detailPuissanceColonne,
} from '../../game/expeditions'
import {
  GAIN_PRESENT,
  SEUIL_MARIAGE,
  SEUIL_PACTE,
  STATUTS,
  coutMariage,
  coutPacte,
  coutPresent,
  motRelation,
  type StatutVillage,
} from '../../game/diplomatie'
import { herosEnColonne } from '../../game/heros'
import { ageDe, estAdulte } from '../../game/lignees'
import {
  type ExpeditionEnCours,
  bonusFaveurs,
  bonusHeros,
  fmtDuree,
  jourDe,
  merFermee,
  relationVillage,
  statutDe,
  totalEtoiles,
  useGame,
} from '../../game/store'
import type { Cost, ResourceId, UnitId } from '../../game/types'
import type { VillageCible } from '../../game/expeditions'
import { useTelephone } from './feuille'
import { Icone, Montant } from './Icones'
import { Modale } from './Modale'
import { Picto } from './Picto'
import { BatailleLayer } from '../map/BatailleLayer'
import { SanteOuvrages } from '../map/SanteOuvrages'
import { useCamera, type VueScene } from '../map/camera'
import { DefsArt } from '../map/art'
import { DefsBatiments } from '../map/Batiments'
import { Meteo, VoileSaison } from '../map/Ciel'
import { Murailles } from '../map/Murailles'
import { CoeurVillage, DecorExpedition, signatureAbattus } from '../map/VillageEnnemi'
import { DieuxRapides } from './Hud'
import { verdictTraversee } from '../../game/flotte'
import { BlocTraversee, flotteDe } from './Flotte'
import { Astuce } from './Infobulle'
import { dec } from './nombre'
import { BlocDuel } from './Duel'
import { BarreOrdres } from './Ordres'
import '../../vue3d/expedition/expedition.css'

/**
 * La relation avec une place forte, de −100 à +100. Le curseur seul suffit à
 * dire où l'on en est ; les deux repères marquent les seuils qui ouvrent le
 * mariage puis le pacte, pour qu'on sache ce qu'il reste à gagner.
 */
function JaugeRelation({ valeur, couleur, statut }: { valeur: number; couleur: string; statut: StatutVillage }) {
  const pos = ((Math.max(-100, Math.min(100, valeur)) + 100) / 200) * 100
  return (
    <Astuce
      titre={`Relation : ${motRelation(valeur)}`}
      resume={STATUTS[statut].desc}
      lignes={[
        { label: 'Mariage possible à partir de', valeur: motRelation(SEUIL_MARIAGE), fort: valeur >= SEUIL_MARIAGE },
        { label: 'Pacte possible à partir de', valeur: motRelation(SEUIL_PACTE), fort: valeur >= SEUIL_PACTE },
      ]}
      note="Ce que vous faites à l’un, les sept autres l’apprennent. Les rancunes s’émoussent avec les journées."
    >
      <div className="jauge-diplo">
        {/* la piste porte ses propres coordonnées : les repères se placent en % de
            ELLE, jamais de la ligne entière - sinon le curseur déborde sur le chiffre */}
        <span className="jd-piste">
          <span className="jd-rail" />
          <span className="jd-zero" />
          <span className="jd-seuil" style={{ left: `${((SEUIL_MARIAGE + 100) / 200) * 100}%` }} />
          <span className="jd-seuil" style={{ left: `${((SEUIL_PACTE + 100) / 200) * 100}%` }} />
          <span
            className="jd-curseur"
            style={{ left: `${pos}%`, background: couleur, boxShadow: `0 0 7px ${couleur}` }}
          />
        </span>
        <span className="jd-valeur" style={{ color: couleur }}>
          {motRelation(valeur)}
        </span>
      </div>
    </Astuce>
  )
}

/** un coût, écrit avec les icônes du jeu */
function Prix({ cout }: { cout: Cost }) {
  return (
    <>
      {(Object.entries(cout) as [ResourceId, number][]).map(([r, n]) => (
        <Montant key={r} n={-n} id={r} taille={12} />
      ))}
    </>
  )
}

/**
 * Ce qu'on peut faire d'une place forte sans lever une lance : lui porter un
 * présent, lui acheter un pacte, ou lui donner un des siens en mariage. Les
 * trois sont visibles en permanence - un bouton grisé qui dit POURQUOI il l'est
 * apprend au joueur qu'il existe une voie qu'il n'a pas encore ouverte.
 */
function DiplomatieVillage({
  v,
  relation,
  allie,
  marie,
}: {
  v: VillageCible
  relation: number
  allie: boolean
  marie: boolean
}) {
  const s = useGame()
  const [choisirPromis, setChoisirPromis] = useState(false)
  const jour = jourDe(s)
  const promis = s.villageois.filter((x) => x.poste === null && !x.conjoint && estAdulte(x, jour))
  const present = coutPresent(v)
  const pacte = coutPacte(v)
  const dot = coutMariage(v)

  return (
    <div className="diplo">
      <Astuce
        titre="Porter un présent"
        resume={`+${GAIN_PRESENT} de relation avec ${v.nom}, et rien pour les autres. Réparer coûte plus cher que casser : il faut plus de deux présents pour effacer un seul pillage.`}
        note={relation >= 100 ? `${v.nom} ne peut pas mieux vous vouloir.` : undefined}
      >
        <button onClick={() => s.offrirPresent(v.id)} disabled={relation >= 100}>
          Présent (<Prix cout={present} />)
        </button>
      </Astuce>
      {!allie && (
        <Astuce
          titre="Négocier un pacte"
          resume="L’alliance achetée plutôt que méritée : tribut régulier et renforts sur vos remparts, sans qu’un coup soit porté."
          note={
            relation < SEUIL_PACTE
              ? `Il faut ${motRelation(SEUIL_PACTE)} de relation - vous en êtes à ${motRelation(relation)}.`
              : 'Elle se dénoue comme elle se noue : laissez la relation retomber et l’on reprendra sa parole.'
          }
        >
          <button onClick={() => s.proposerPacte(v.id)} disabled={relation < SEUIL_PACTE}>
            Pacte (<Prix cout={pacte} />)
          </button>
        </Astuce>
      )}
      {!marie && (
        <Astuce
          titre="Sceller une parenté"
          resume="Vous donnez un habitant - définitivement - et recevez une alliance que rien ne dénoue, au tribut doublé. Le seul engagement irréversible du jeu."
          note={
            relation < SEUIL_MARIAGE
              ? `Il faut ${motRelation(SEUIL_MARIAGE)} de relation - vous en êtes à ${motRelation(relation)}.`
              : promis.length === 0
                ? 'Il faut un adulte sans emploi et sans foyer à donner.'
                : `${promis.length} habitant(s) pourraient partir.`
          }
        >
          <button
            onClick={() => setChoisirPromis((x) => !x)}
            disabled={relation < SEUIL_MARIAGE || promis.length === 0}
          >
            Mariage (<Prix cout={dot} /> + 1 habitant)
          </button>
        </Astuce>
      )}
      {choisirPromis && !marie && (
        <div className="diplo-promis">
          <span>Qui part pour {v.nom} ?</span>
          {promis.slice(0, 8).map((x) => (
            <Astuce
              key={x.id}
              titre={`${x.nom}${x.lignee ? ` des ${x.lignee}` : ''}`}
              resume={`${BUILDINGS[x.metier].nom} de son métier, ${ageDe(x, jour)} ans. Il quittera le village pour toujours : c’est un bras et un métier de moins.`}
            >
              <button
                onClick={() => {
                  s.scellerMariage(v.id, x.id)
                  setChoisirPromis(false)
                }}
              >
                <Picto e={BUILDINGS[x.metier].emoji} /> {x.nom}
              </button>
            </Astuce>
          ))}
        </div>
      )}
    </div>
  )
}

function Etoiles({ n, taille = 16 }: { n: number; taille?: number }) {
  return (
    <span className="etoiles" style={{ fontSize: taille }}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? 'pleine' : 'vide'}>
          ★
        </span>
      ))}
    </span>
  )
}

// ── Panneau : liste des villages + sélection des troupes ─────────────────────
export function PanneauExpeditions() {
  const s = useGame()
  const tel = useTelephone()
  const [cibleId, setCibleId] = useState<string | null>(null)
  const [intention, setIntention] = useState<Intention>('pillage')
  const [troupes, setTroupes] = useState<Record<UnitId, number>>(troupes0({}))
  const now = s.lastSeen
  const cooldown = RAID_COOLDOWN_MS / (MODE_TEST ? 10 : 1)

  const cible = cibleId ? VILLAGES_PAR_ID[cibleId] : null
  const total = UNIT_IDS.reduce((a, u) => a + troupes[u], 0)
  const appel = s.appelSecours ? VILLAGES_PAR_ID[s.appelSecours.villageId] : null

  const ouvrir = (id: string, quoi: Intention) => {
    setTroupes(troupes0({}))
    setIntention(quoi)
    setCibleId(id)
  }

  if (cible) {
    /*
     * Les héros MARCHENT avec la colonne : `herosPresents` de `creerBataille` les y
     * pose et ils y frappent. Mesuré sur la forteresse mysienne, à graine égale,
     * deux héros font passer la même colonne de 0 à 179 dégâts portés - et le
     * panneau annonçait la MÊME force dans les deux cas. C'était le reproche du
     * joueur, mot pour mot.
     *
     * `heros` et `bonus` sont deux entrées distinctes à dessein : un héros qui
     * boude ne marche pas, mais son passif reste acquis. C'est ce que fait le
     * store ; l'estimation doit dire la même chose.
     */
    const force = detailPuissanceColonne({
      troupes,
      heros: herosEnColonne(s.heros, now),
      bonus: bonusHeros(s),
      // la même somme que `lancerExpedition` : la fureur d'Arès compte aussi
      faveurDegatsPct: bonusFaveurs(s).degatsPct,
    })
    const maPuissance = force.total
    const secours = intention === 'secours'
    const pillages = s.expeditions[cible.id]?.pillages ?? 0
    // en secours on affronte les assiégeants en rase campagne, pas la garnison
    const face = secours ? assiegeants(cible) : garnisonEffective(cible, pillages)
    const leurPuissance = secours ? puissanceAssiegeants(cible) : puissanceEffective(cible, pillages)
    return (
      <Modale
        titre={secours ? `Délivrer ${cible.nom}` : `Marcher sur ${cible.nom}`}
        onFermer={() => setCibleId(null)}
        fermerTexte={null}
      >
        <>
          <div className="desc-exp">{cible.desc}</div>
          <div className={`intention ${intention}`}>
            {secours ? (
              <>
                <b>Secourir</b> - aucun butin, mais Zeus et Athéna vous en sauront gré, et {cible.nom} deviendra un
                allié : tribut régulier et renforts à chaque assaut sur vos murs. Vous pouvez y perdre des hommes pour
                rien.
              </>
            ) : (
              <>
                <b>Piller</b> - butin élevé, mais Zeus Xenios n’aime pas cela (−5), la menace monte, et le village
                s’en souviendra : sa garnison sera plus fournie la prochaine fois.
              </>
            )}
          </div>
          <div className="bloc">
            <h3>{secours ? 'Les assiégeants' : 'Leur défense'}</h3>
            <div className="ligne-exp">
              {secours ? 'Rase campagne - aucun mur à briser' : `Remparts niveau ${cible.mur} (${WALL_HP[cible.mur]} pts)`}{' '}
              ·{' '}
              {UNIT_IDS.filter((u) => face[u] > 0).map((u, i) => (
                <Fragment key={u}>
                  {i > 0 && ' '}
                  <Montant n={face[u]} id={u} taille={16} />
                </Fragment>
              ))}
              {' '}· puissance ≈ <b>{leurPuissance}</b>
              {!secours && pillages > 0 && (
                <span style={{ color: '#d98a4e' }}> (garnison renforcée : {pillages} pillage{pillages > 1 ? 's' : ''} encaissé{pillages > 1 ? 's' : ''})</span>
              )}
            </div>
          </div>
          <div className="bloc">
            <h3>
              Vos troupes ({total}/{MAX_TROUPES}) - puissance ≈ {Math.round(maPuissance)}
            </h3>
            {(force.heros > 0 || force.passifs > 0) && (
              <div style={{ fontSize: 11.5, color: '#93a7b4' }}>
                dont {Math.round(force.troupes)} de troupes
                {force.heros > 0 && <> · {Math.round(force.heros)} de héros en colonne</>}
                {Math.round(force.passifs) > 0 && <> · {Math.round(force.passifs)} de leurs passifs</>}
              </div>
            )}
            {UNIT_IDS.map((u) => (
              <div key={u} className="unite">
                <Icone id={u} taille={22} />
                <div className="infos">
                  <div className="nom">{UNITS[u].nom}</div>
                  <div className="stats">
                    disponibles : {s.army[u]} · <Picto id="epee" titre="attaque" /> {UNITS[u].atk} <Picto id="coeur" titre="vie" /> {UNITS[u].hp}
                    {u === 'archer' ? ' · peu efficace contre les murs' : ''}
                  </div>
                </div>
                <div className="actions">
                  <button onClick={() => setTroupes({ ...troupes, [u]: Math.max(0, troupes[u] - 1) })}>−</button>
                  <span className="compteur">{troupes[u]}</span>
                  <button
                    onClick={() => setTroupes({ ...troupes, [u]: Math.min(s.army[u], troupes[u] + 1) })}
                    disabled={total >= MAX_TROUPES || troupes[u] >= s.army[u]}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            <div style={{ fontSize: 12, color: maPuissance >= leurPuissance ? '#5fae7d' : '#d98a4e', marginTop: 6 }}>
              {maPuissance >= leurPuissance * 1.3
                ? 'Rapport de force très favorable.'
                : maPuissance >= leurPuissance
                  ? 'Rapport de force favorable - mais la guerre a ses caprices.'
                  : 'Rapport de force défavorable : vos troupes risquent d’y rester.'}
            </div>
          </div>
          {/*
            LA TRAVERSÉE. Elle ne s'affiche que pour une place d'outre-mer, et elle dit
            les trois choses que le joueur ne peut pas deviner : combien de cales SA
            colonne demande, ce que les cales ajoutent au butin, et ce que la mer risque
            de prendre au retour. Elle est placée juste au-dessus du bouton d'assaut,
            parce que c'est la dernière chose à lire avant de le presser.
          */}
          <BlocTraversee villageId={cible.id} hommes={total} />
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button style={{ flex: 1 }} onClick={() => setCibleId(null)}>
              Retour
            </button>
            <button
              className="principal"
              style={{ flex: 2 }}
              disabled={total === 0 || s.battle !== null || s.expedition !== null}
              onClick={() => s.lancerExpedition(cible.id, troupes, intention)}
            >
              {secours ? 'Courir à leur secours' : 'Lancer l’assaut'}
            </button>
          </div>
        </>
      </Modale>
    )
  }

  return (
    <Modale
      titre="Expéditions - la Troade à feu et à sang"
      dataTuto="modale-expeditions"
      large
      onFermer={() => s.openPanel(null)}
      sous={
        <>
          Envoyez vos troupes piller les places fortes de la région - ou les sauver. Moins de pertes = plus d’étoiles.{' '}
          <b style={{ color: '#e8c04a' }}>{totalEtoiles(s.expeditions)}</b>/24 ★
        </>
      }
    >
      <>
        {/* un village assiégé appelle : richesse contre réseau, il faut trancher */}
        {appel && s.appelSecours && (
          <div className="appel-secours">
            <div className="appel-titre">
              {appel.nom} est assiégé et implore votre aide
              <span className="appel-compte">{fmtDuree(Math.max(0, s.appelSecours.expireAt - now))}</span>
            </div>
            <div className="appel-texte">
              Aucun butin à espérer. En échange : Zeus +12, Athéna +7, et une alliance - tribut toutes les{' '}
              {Math.round(TRIBUT_MS / 60_000)} min et des renforts sur vos remparts à chaque assaut.
            </div>
            <div className="appel-actions">
              <button
                className="principal"
                disabled={s.battle !== null || s.expedition !== null}
                onClick={() => ouvrir(appel.id, 'secours')}
              >
                Porter secours
              </button>
              <Astuce
                titre="Fermer la porte"
                resume="Zeus Xenios protège les suppliants : refuser son aide se paie auprès de lui, et le village tombera sans vous."
                note="Une bande de plus rôdera dans la région : la menace monte."
              >
                <button className="danger" onClick={() => s.ignorerSecours()}>
                  Fermer la porte (Zeus −4)
                </button>
              </Astuce>
            </div>
          </div>
        )}
        {/*
          LA NEUVIÈME CIBLE N'EST PAS DANS LA TROADE : c'est la cité d'un autre
          joueur, et c'est la seule qui rende les coups. Elle est en tête de la
          liste et non en bas, parce que c'est ici qu'on choisit qui frapper - un
          système qu'on ne découvre qu'en déroulant huit places fortes n'est
          découvert par personne.
        */}
        {!tel && <BlocDuel />}
        {VILLAGES_CIBLES.map((v) => {
          const etat = s.expeditions[v.id]
          const resteCd = Math.max(0, (etat?.dernierRaid ?? 0) + cooldown - now)
          const pillages = etat?.pillages ?? 0
          const garnison = garnisonEffective(v, pillages)
          const allie = s.alliances[v.id]
          const relation = relationVillage(s, v.id)
          const statut = statutDe(s, v.id)
          const fiche = STATUTS[statut]
          return (
            <div key={v.id} className={`exp-village${allie ? ' allie' : ''}`}>
              <div className="embleme"><Picto e={v.emoji} /></div>
              <div className="corps">
                <div className="ligne-titre">
                  <h3>{v.nom}</h3>
                  <Etoiles n={etat?.etoiles ?? 0} />
                  <Astuce
                    titre={fiche.nom}
                    resume={fiche.desc}
                    note={allie ? `Allié depuis ${fmtDuree(now - allie.depuis)}.` : undefined}
                  >
                    <span className="badge-statut" style={{ color: fiche.couleur, borderColor: `${fiche.couleur}66` }}>
                      {fiche.nom}
                    </span>
                  </Astuce>
                  {allie?.mariage && (
                    <Astuce
                      titre={`Parenté : ${allie.mariage.villageois}`}
                      resume={`${allie.mariage.villageois}${allie.mariage.lignee ? ` des ${allie.mariage.lignee}` : ''} y vit désormais. Cette parenté ne se dénoue pas, et le tribut en est doublé.`}
                    >
                      <span className="badge-allie"><Picto id="anneau" titre="marié(e) à" /> {allie.mariage.villageois}</span>
                    </Astuce>
                  )}
                </div>
                <div className="desc-exp">{v.desc}</div>
                {/*
                  La relation, en clair. C'était le grand absent : on pillait sans
                  jamais savoir ce que la côte en pensait, et une alliance nouée ne
                  pouvait plus bouger.
                */}
                <JaugeRelation valeur={relation} couleur={fiche.couleur} statut={statut} />
                <DiplomatieVillage v={v} relation={relation} allie={!!allie} marie={!!allie?.mariage} />
                <div className="ligne-exp">
                  Puissance ≈ <b>{puissanceEffective(v, pillages)}</b> · remparts niv. {v.mur} ·{' '}
                  {UNIT_IDS.filter((u) => garnison[u] > 0).map((u, i) => (
                    <Fragment key={u}>
                      {i > 0 && ' '}
                      <Montant n={garnison[u]} id={u} taille={16} />
                    </Fragment>
                  ))}
                  {'  ·  '}butin{' '}
                  {(Object.entries(v.butin) as [ResourceId, number][]).map(([r, n]) => (
                    <Montant key={r} n={Math.round(n * (etat?.etoiles ? 0.4 : 1))} id={r} />
                  ))}
                  {etat?.etoiles ? ' (déjà pillé)' : ''}
                  {pillages > 0 && <span style={{ color: '#d98a4e' }}> · garde renforcée ×{pillages}</span>}
                </div>
              </div>
              <div className="action-exp">
                {v.maritime &&
                merFermee(s) &&
                /*
                  ON JUGE LA PLACE SUR UNE COLONNE MINIMALE (un homme, donc une cale et
                  une galère). La liste répond « peut-on y aller », l'écran de
                  préparation répond « avec combien d'hommes » - et c'est lui qui dira
                  qu'il manque une cale pour en emmener vingt. L'inverse aurait barré
                  Ténédos à un joueur qui pouvait parfaitement y jeter six hoplites.
                */
                !verdictTraversee(
                  { port: s.buildings.port.level, flotte: flotteDe(s), merFermee: true, now: Date.now() },
                  v.id,
                  1,
                ).possible ? (
                  <Astuce
                    titre="La mer est prise"
                    resume="L’hiver ferme la mer : les places d’outre-mer sont hors d’atteinte jusqu’au printemps - à moins d’avoir la flotte pour forcer le détroit."
                    note="Une nef de charge et une pentécontère suffisent à passer. La grâce « Mer ouverte » de Poséidon lève la saison morte sans une seule coque."
                  >
                    <span className="cd"><Picto id="flocon" /> mer prise</span>
                  </Astuce>
                ) : resteCd > 0 ? (
                  <Astuce
                    titre="Trop tôt"
                    resume={`Vos hommes rentrent à peine. On ne remarche pas sur ${v.nom} avant ${fmtDuree(resteCd)}.`}
                  >
                    <span className="cd"><Picto id="sablier" /> {fmtDuree(resteCd)}</span>
                  </Astuce>
                ) : (
                  <Astuce
                    titre={allie ? 'Trahir un allié' : `Piller ${v.nom}`}
                    resume={
                      allie
                        ? 'L’alliance est rompue sur-le-champ, la relation tombe au plus bas, et TOUTE la côte l’apprend. Le butin est là, le prix aussi.'
                        : 'Le butin est immédiat - mais Zeus Xenios n’aime pas cela, la menace monte, la côte s’en souvient et la garnison sera plus fournie à votre prochaine visite.'
                    }
                    note={s.mode === 'siege' ? 'Le village est assiégé : personne ne sort.' : `Puissance de la place : ≈ ${puissanceEffective(v, pillages)}.`}
                  >
                    <button
                      className="principal"
                      disabled={s.battle !== null || s.expedition !== null || s.mode === 'siege'}
                      onClick={() => ouvrir(v.id, 'pillage')}
                    >
                      {allie ? 'Trahir' : 'Piller'}
                    </button>
                  </Astuce>
                )}
                {/*
                  LE TROISIÈME VERBE. Il est HORS du ternaire au-dessus, et à
                  dessein : un raid en cooldown est précisément le moment où l'on
                  songe à fermer la place au lieu de la frapper, et le cacher là
                  aurait rendu le système invisible pendant les huit minutes où il
                  est le plus utile.
                */}
                <Astuce
                  titre={`Assiéger ${v.nom}`}
                  resume="Aucune bataille : on poste des hommes devant la place, ils y mangent votre grain des journées entières, et elle finit par offrir sa reddition. Ils ne défendront pas le village pendant ce temps."
                  lignes={[
                    { label: 'Rançon d’une reddition', valeur: 'de 70 à 100 % du butin, même si la place a déjà été pillée' },
                    { label: 'Zeus Xenios', valeur: '+4 - on a tenu une supplication', fort: true },
                    { label: 'Arès', valeur: '−6 - il ne compte pas les victoires sans lance' },
                  ]}
                  note="Un blocus à la fois, et jamais pendant qu’une colonne est dehors."
                >
                  <button
                    disabled={s.battle !== null || s.expedition !== null || s.blocus !== null || s.mode === 'siege'}
                    onClick={() => s.openPanel('blocus')}
                  >
                    Assiéger
                  </button>
                </Astuce>
              </div>
            </div>
          )
        })}
        {/* au téléphone, les places fortes d’abord : c’est elles qu’on vient voir */}
        {tel && <BlocDuel />}
      </>
    </Modale>
  )
}

// ── Scène : l'assaut du village ennemi, joué en direct ───────────────────────

/** la scène d'expédition est plus petite que la carte : on serre un peu moins fort */
const VUE_EXPEDITION: VueScene = { w: 900, h: 560, zMin: 1.6, zMax: 2.05 }
const lireBatailleExpedition = () => useGame.getState().expedition?.battle ?? null

const VueExpedition = lazy(() => charger(() => import('../../vue3d/expedition/VueExpedition')))

/** le relief se joue si la machine le permet, et si le joueur n'a pas choisi la carte */
const reliefPossible = () => typeof WebGL2RenderingContext !== 'undefined' && import.meta.env.MODE !== 'test'
function reliefVoulu(): boolean {
  if (!reliefPossible()) return false
  try {
    return localStorage.getItem('palladion-vue') !== 'carte'
  } catch {
    return true
  }
}

const titreExpedition = (exp: ExpeditionEnCours) => {
  const { nom } = VILLAGES_PAR_ID[exp.villageId]
  return exp.intention === 'secours' ? `Délivrance de ${nom}` : `Assaut sur ${nom}`
}

export function ExpeditionScene() {
  const exp = useGame((s) => s.expedition)
  const [relief, setRelief] = useState(reliefVoulu)
  const tel = useTelephone()
  if (!exp) return null
  if (!relief) return <CarteExpedition reprendre={reliefPossible() ? () => setRelief(true) : undefined} />
  return (
    <div className="exp3d" role="dialog" aria-label={titreExpedition(exp)}>
      {!tel && <h2>{titreExpedition(exp)}</h2>}
      <Suspense fallback={<div className="v3d-attente">La colonne approche…</div>}>
        <VueExpedition quitter={() => setRelief(false)} />
      </Suspense>
      {tel ? (
        <CommandesTelephone exp={exp} />
      ) : (
        <div className="exp3d-commandes">
          <CommandesExpedition exp={exp} />
        </div>
      )}
    </div>
  )
}

/** au téléphone, l'assaut se lit sur une ligne en haut et se commande sur une rangée en bas ; le bilan passe en pied d'écran */
function CommandesTelephone({ exp }: { exp: ExpeditionEnCours }) {
  const retraite = useGame((s) => s.retraiteExpedition)
  const fermer = useGame((s) => s.fermerExpedition)
  // une retraite ne se sonne pas d'un pouce maladroit : le premier toucher demande, le second décide
  const [sur, setSur] = useState(false)
  useEffect(() => {
    if (!sur) return
    const id = setTimeout(() => setSur(false), 3500)
    return () => clearTimeout(id)
  }, [sur])
  const v = VILLAGES_PAR_ID[exp.villageId]
  if (exp.result)
    return (
      <section className="tel-bilan" aria-label="Bilan">
        <div className="etoiles-resultat" role="img" aria-label={`${exp.result.etoiles} étoiles sur 3`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < exp.result!.etoiles ? 'pleine' : 'vide'}>
              ★
            </span>
          ))}
        </div>
        <div className="tel-bilan-texte">
          {/* la première ligne redit les étoiles : elles sont déjà dessinées à côté */}
          {exp.result.lignes.map((l, i) => (
            <p key={i}>{l.replace(/\s*★+$/, '')}</p>
          ))}
        </div>
        <button className="principal" onClick={() => fermer()}>
          Rentrer
        </button>
      </section>
    )
  const nous = exp.battle.fighters.filter((f) => f.camp === 'attaque' && f.etat !== 'mort' && f.etat !== 'fuite').length
  const eux = exp.battle.fighters.filter((f) => f.camp === 'defense' && f.etat !== 'mort').length
  return (
    <>
      <section className="tel-suivi" aria-label="Suivi de l’assaut">
        <b>{titreExpedition(exp)}</b>
        <span className="forces" role="img" aria-label={`${nous} des vôtres contre ${eux} défenseurs`}>
          <span>{nous}</span>
          <i style={{ ['--part' as string]: `${(nous / Math.max(1, nous + eux)) * 100}%` }} />
          <span>{eux}</span>
        </span>
        {v.mur > 0 && exp.battle.breche && <span className="tel-breche">Brèche ouverte</span>}
        <button className={sur ? 'danger' : undefined} onClick={() => (sur ? retraite() : setSur(true))}>
          {sur ? 'Confirmer la retraite' : 'Retraite'}
        </button>
      </section>
      <div className="tel-ordres">
        <div className="tel-rang">
          <BarreOrdres />
          <DieuxRapides />
        </div>
      </div>
    </>
  )
}

/** l'état des troupes, les ordres et la retraite ; puis le bilan, quand tout est joué */
function CommandesExpedition({ exp }: { exp: ExpeditionEnCours }) {
  const retraite = useGame((s) => s.retraiteExpedition)
  const fermer = useGame((s) => s.fermerExpedition)
  const v = VILLAGES_PAR_ID[exp.villageId]
  const vivantsJoueur = exp.battle.fighters.filter((f) => f.camp === 'attaque' && f.etat !== 'mort' && f.etat !== 'fuite').length
  const vivantsEnnemis = exp.battle.fighters.filter((f) => f.camp === 'defense' && f.etat !== 'mort').length
  if (exp.result)
    return (
      <div className="resultat-exp">
        <div className="etoiles-resultat">
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < exp.result!.etoiles ? 'pleine' : 'vide'}>
              ★
            </span>
          ))}
        </div>
        {exp.result.lignes.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        <button className="principal" style={{ width: '100%', marginTop: 10 }} onClick={() => fermer()}>
          Rentrer au village
        </button>
      </div>
    )
  return (
    <>
      <div className="statut-exp">
        Vos troupes : <b>{vivantsJoueur}</b> · Défenseurs : <b>{vivantsEnnemis}</b>
        {v.mur > 0 && exp.battle.breche && ' · brèche ouverte !'}
      </div>
      {/* les mêmes hommes obéissent aux mêmes ordres, loin de chez eux */}
      <BarreOrdres />
      <DieuxRapides />
      <button className="danger" style={{ width: '100%', marginTop: 8 }} onClick={() => retraite()}>
        Sonner la retraite
      </button>
    </>
  )
}

/** la même bataille sur la carte peinte : sans WebGL 2, ou pour qui la préfère */
function CarteExpedition({ reprendre }: { reprendre?: () => void }) {
  const s = useGame()
  const exp = s.expedition
  const svgRef = useRef<SVGSVGElement | null>(null)
  const scene = useRef<SVGGElement | null>(null)
  // la scène d'assaut se manipule aussi : molette, glisser, double-clic
  const camera = useCamera(svgRef, scene, VUE_EXPEDITION, lireBatailleExpedition)
  if (!exp) return null
  const v = VILLAGES_PAR_ID[exp.villageId]
  const geo = GEO_EXPEDITION
  const wallMax = WALL_HP[v.mur]
  /*
   * Ce que le décor doit montrer à terre. Une CHAÎNE et non un `Set` : la scène
   * se re-rend quatre fois par seconde, et `CoeurVillage` est mémoïsé sur cette
   * valeur - le décor n'est donc recalculé qu'au moment où un ouvrage tombe
   * vraiment, alors qu'il l'était à chaque battement jusqu'ici.
   */
  const abattus = signatureAbattus((exp.ouvrages ?? []).filter((o) => o.hp <= 0).map((o) => o.id))

  return (
    <div className="voile">
      {/* la scène mérite de la place à l'écran : on desserre le gabarit des modales */}
      <div
        className="modale scene-exp"
        style={{ maxWidth: 'min(1080px, 94vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{titreExpedition(exp)}</h2>
        {/* hauteur pilotée, largeur déduite du ratio 900×560 : aucune bande noire */}
        <svg
          ref={svgRef}
          viewBox="0 0 900 560"
          className="carte-exp"
          style={{ height: 'min(58vh, 86vh - 290px, 56vw)', width: 'auto', maxWidth: '100%', margin: '0 auto' }}
          role="img"
          aria-label={`Assaut sur ${v.nom}`}
        >
          <defs>
            <DefsArt />
            <DefsBatiments />
          </defs>
          {/* la caméra se rapproche de la mêlée pendant l'assaut */}
          <g ref={scene}>
            {/* chaque place forte a son cadre : plaine, colline, grève ou île */}
            <DecorExpedition v={v} saison={s.saison} />

            <Murailles niveau={v.mur} hp={exp.wallHp} max={wallMax} breche={exp.battle.breche} layer="back" geo={geo} />

            {/* l'intérieur du village visé, peint selon son archétype */}
            <g transform={`translate(${geo.place.x},${geo.place.y})`}>
              <CoeurVillage decor={v.decor} abattus={abattus} />
            </g>

            {/*
              * Ce qu'on est en train de raser, et ce qu'il en reste. Posé AVANT
              * les murs de devant pour que les gravats restent dans l'enceinte,
              * et avant les combattants pour que personne ne disparaisse
              * derrière une volute de fumée.
              */}
            <SanteOuvrages ouvrages={exp.ouvrages} actif={exp.battle.breche || v.mur === 0 || exp.wallHp <= 0} />

            <Murailles niveau={v.mur} hp={exp.wallHp} max={wallMax} breche={exp.battle.breche} layer="front" geo={geo} />

            <BatailleLayer battle={exp.battle} now={s.lastSeen} wallHp={exp.wallHp} wallMax={wallMax} />
          </g>
          {/* le ciel du jour vaut aussi loin de chez soi */}
          <Meteo meteo={s.meteo} w={900} h={560} />
          <VoileSaison saison={s.saison} w={900} h={560} />
        </svg>
        {camera.manuel && (
          <button className="exp-recentrer" onClick={camera.recentrer}>
            ⤢ recentrer la vue (×{dec(camera.zoom)})
          </button>
        )}

        <CommandesExpedition exp={exp} />
        {reprendre && !exp.result && (
          <button style={{ width: '100%', marginTop: 8 }} onClick={reprendre}>
            Voir l’assaut en 3D
          </button>
        )}
      </div>
    </div>
  )
}
