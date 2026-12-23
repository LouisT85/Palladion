import { useEffect, useState } from 'react'
import { EVENTS_BY_ID } from '../../game/events'
import { HAUTS_FAITS } from '../../game/hautsfaits'
import { bonusHeros, heureDesArmes, peutPayer, useGame, type AssautNocturne } from '../../game/store'
import { Colore } from './Colore'
import { useTelephone } from './feuille'
import { Icone, Montant } from './Icones'
import { Decision, Fenetre, Modale } from './Modale'
import { RES } from '../../game/data'
import type { ResourceId } from '../../game/types'
import { lie } from './nombre'
import { Picto } from './Picto'

export function ModaleEvenement() {
  const s = useGame()
  const ev = s.activeEvent
  if (!ev || heureDesArmes(s)) return null
  const def = EVENTS_BY_ID[ev.defId]
  if (!def) return null
  // Athéna souffle la vérité à qui l'honore ; Cassandre la voit toute seule
  const sagesse = s.gods.athena.relation >= 25 || bonusHeros(s).revelerDilemmes

  return (
    <Decision cle={ev.defId}>
      <Fenetre
        classe="parchemin"
        titre={
          <h2>
            <Picto e={def.emoji} /> {def.titre}
          </h2>
        }
        pied={
          s.eventOutcome && (
            <button className="principal" onClick={() => s.fermerEvenement()}>
              Continuer
            </button>
          )
        }
      >
        {s.eventOutcome ? (
          <div className="issue">
            {s.eventOutcome.map((l, i) => (
              <p key={i}>
                <Colore>{l}</Colore>
              </p>
            ))}
          </div>
        ) : (
          <div className="dilemme">
            <div className="recit">
              <Colore>{def.texte}</Colore>
            </div>
            <div className="choix">
              {def.choices.map((c, i) => {
                const coutOk = !c.cout || peutPayer(s.resources, c.cout)
                const manque = (Object.entries(c.cout ?? {}) as [ResourceId, number][]).filter(([r, n]) => s.resources[r] < n)
                const reqOk = !c.requiert || c.requiert(s)
                const indice = sagesse && c.hint ? c.hint(ev.roll) : null
                return (
                  <button key={i} disabled={!coutOk || !reqOk} onClick={() => s.choisirEvenement(i)}>
                    <Colore>{c.label}</Colore>
                    {manque.length > 0 && ` - il manque ${manque.map(([r, n]) => `${Math.ceil(n - s.resources[r])} ${RES[r].nom.toLowerCase()}`).join(', ')}`}
                    {!reqOk && c.requiertLabel ? ` - ${c.requiertLabel}` : ''}
                    {indice && (
                      <span className="murmure">
                        <Picto id="chouette" /> {lie(indice)}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {!sagesse && def.choices.some((c) => c.hint) && (
              <p className="dilemme-note">
                Avec la confiance d’Athéna (relation ≥ 25) - ou Cassandre à votre table - la vérité cachée de ce
                dilemme vous serait murmurée…
              </p>
            )}
          </div>
        )}
      </Fenetre>
    </Decision>
  )
}

function TempsRelatif({ at, now }: { at: number; now: number }) {
  const min = Math.floor((now - at) / 60_000)
  return <span className="quand">{min < 1 ? 'à l’instant' : `il y a ${min} min`}</span>
}

export function ModaleJournal() {
  const s = useGame()
  return (
    <Modale
      titre="Journal du village"
      onFermer={() => s.openPanel(null)}
      sous={`${s.stats.repousses} assaut(s) repoussé(s) · ${s.stats.perdus} pillage(s) subi(s) · ${s.stats.evenements} dilemme(s) tranché(s)`}
    >
      <>
        {s.reports.length === 0 && (
          <p style={{ color: '#93a7b4' }}>Rien à signaler pour l’instant. Les aèdes attendent vos exploits.</p>
        )}
        {s.reports.map((r) => (
          <div key={r.id} className="rapport">
            <TempsRelatif at={r.at} now={s.lastSeen} />
            <h4>
              <Picto e={r.emoji} /> {r.titre}
            </h4>
            {r.lignes.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        ))}
      </>
    </Modale>
  )
}

function Nuit({ a }: { a: AssautNocturne }) {
  return (
    <div className={`nuit${a.repousse ? ' tenue' : ''}`}>
      <h3>
        <Picto id={a.repousse ? 'bouclier' : 'flamme'} /> {a.repousse ? 'Assaut repoussé' : 'Village pillé'}
      </h3>
      <p>
        {a.vague}
        {a.champion && `, menés par ${a.champion}`}
      </p>
      {a.pans && <p>{a.repousse ? `À relever : ${a.pans}.` : `Entrés par ${a.pans}.`}</p>}
      {(a.vol.length > 0 || a.morts > 0) && (
        <div className="nuit-pertes">
          {a.vol.map((v) => (
            <Montant key={v.quoi} n={-v.n} id={v.quoi} />
          ))}
          {a.morts > 0 && (
            <span>
              {a.morts} mort{a.morts > 1 ? 's' : ''}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function ModaleHorsLigne() {
  const s = useGame()
  if (!s.offlineSummary) return null
  const { duree, gains, nouvelles, assauts } = s.offlineSummary
  return (
    <div className="voile">
      <Fenetre
        classe="absence"
        titre="Pendant votre absence…"
        sous={duree}
        pied={
          <button className="principal" onClick={() => s.fermerOffline()}>
            Reprendre les rênes
          </button>
        }
      >
        {gains.length > 0 && (
          <div className="absence-gains">
            {gains.map((g) =>
              g.quoi === 'villageois' ? (
                <span key={g.quoi}>+{g.n} villageois</span>
              ) : (
                <Montant key={g.quoi} n={g.n} id={g.quoi} taille={19} signe />
              ),
            )}
          </div>
        )}
        {nouvelles.length > 0 && (
          <div className="absence-nouvelles">
            {nouvelles.map((l, i) => (
              <span key={i}>{lie(l)}</span>
            ))}
          </div>
        )}
        {assauts.length > 0 && (
          <div className="absence-nuits">
            {assauts.map((a, i) => (
              <Nuit key={i} a={a} />
            ))}
          </div>
        )}
        {gains.length + nouvelles.length + assauts.length === 0 && (
          <p>Rien à signaler - le village a dormi en paix.</p>
        )}
      </Fenetre>
    </div>
  )
}

export function ModaleRapportBataille() {
  const s = useGame()
  const r = s.battleReport
  // en relief, la garnison acclame parmi les corps : on laisse voir avant de raconter
  const [vu, setVu] = useState<typeof r>(null)
  const relief = !!r && !!document.querySelector('.v3d canvas')
  useEffect(() => {
    if (!r || !relief) return
    const id = window.setTimeout(() => setVu(r), 3500)
    return () => clearTimeout(id)
  }, [r, relief])
  // la fanfare d'abord, le rapport ensuite : l'un sur l'autre, aucun des deux ne se lisait
  if (!r || s.victoire || (relief && vu !== r)) return null
  return (
    <div className="voile">
      <Fenetre
        classe="bataille"
        titre={
          <h2>
            <Picto e={r.emoji} /> {r.titre}
          </h2>
        }
        pied={
          <button className="principal" onClick={() => s.fermerBattleReport()}>
            {r.emoji === '🏆' ? 'Gloire au village !' : 'Panser les plaies'}
          </button>
        }
      >
        {r.lignes.map((l, i) => (
          <p key={i}>
            <Colore>{l}</Colore>
          </p>
        ))}
      </Fenetre>
    </div>
  )
}

export function ModaleAide() {
  const s = useGame()
  const tel = useTelephone()
  const [confirmeReset, setConfirmeReset] = useState(false)
  return (
    <Modale
      titre="PALLADION - survivre à l’ombre de Troie"
      onFermer={() => s.openPanel(null)}
      fermerTexte={null}
    >
      <>
        <div className="aide-section">
          <h3>Votre village</h3>
          <p>
            Le <i>Palladion</i> est la statue d’Athéna tombée du ciel : tant qu’elle se tient dans la cité, la cité ne
            peut pas tomber. Votre village est votre Palladion - la guerre fait rage sous les murs de Troie, et vous
            êtes sur la route des armées. Bâtissez, prospérez, survivez.{' '}
            <b>Chaque niveau de bâtiment change réellement son apparence</b> - regardez vos remparts passer de la
            palissade aux hautes murailles.
          </p>
        </div>
        <div className="aide-section">
          <h3>Les assauts</h3>
          <p>
            Des bandes armées attaquent régulièrement - la richesse attire les convoitises (la menace). Vos éclaireurs
            vous préviennent ~5 minutes avant, avec la <b>récompense</b> promise si vous tenez ; les impatients peuvent{' '}
            <b>lancer l’assaut immédiatement (+25 % de butin)</b>. Les archers tirent depuis les remparts ; si la
            muraille cède, la mêlée se joue dans le village. Dès les remparts de niveau 2, bâtissez des{' '}
            <b>tours d’archers</b> sur l’enceinte : elles tirent d’elles-mêmes sur tout ennemi à portée - mais leur
            silhouette attire des assauts plus fournis. Le jeu continue même onglet fermé.
          </p>
          <p>
            Passé une certaine menace, un <b>nom</b> prend la tête de la colonne : Achille, Hector, Ajax, Agamemnon…
            l’un des huit héros que vous auriez pu recruter - et c’est précisément parce qu’il n’est <i>pas</i> à votre
            table qu’il marche sur vos murs. Vos éclaireurs l’annoncent avec sa <b>manœuvre</b>, et le bandeau d’assaut
            en donne le décompte : sa fureur, son bouclier, sa sape ou sa réserve tombent à l’heure dite. Vous avez
            jusque-là pour <b>l’abattre</b> - sa manœuvre meurt avec lui, et son cadavre vaut du bronze, de la faveur et
            la reconnaissance d’Arès.
          </p>
        </div>
        <div className="aide-section">
          <h3>Piller ou secourir</h3>
          <p>
            Envoyez jusqu’à 20 soldats contre les 8 places fortes de la Troade. <b>Piller</b> rapporte gros - mais Zeus
            Xenios n’aime pas cela, la menace monte, et le village renforce sa garnison pour votre prochaine visite.
            Quand un village assiégé <b>appelle à l’aide</b>, vous avez quelques minutes pour trancher : aucun butin,
            mais la faveur des dieux et une <b>alliance</b> - tribut régulier et renforts sur vos remparts à chaque
            assaut. Moins de pertes = plus d’étoiles (★★★ sous 20 % de pertes).
          </p>
          <p>
            Chaque place forte tient sa propre <b>relation</b> avec vous, de −100 à +100, et la Troade est petite : ce
            que vous faites à l’une, les sept autres l’apprennent avant le soir. Un village <b>hostile</b> arme contre
            vous - chacun grossit la menace qui pèse sur vos murs. Trois façons de traiter sans lever une lance :
            un <b>présent</b> rachète une rancune (mais réparer coûte plus cher que casser), un <b>pacte</b> s’achète à
            qui vous voit déjà d’un bon œil et donne tribut et renforts, et un <b>mariage</b> - qui coûte un habitant,
            définitivement - scelle une alliance que rien ne dénoue, au tribut doublé. Les rancunes s’émoussent avec les
            journées ; une alliance ordinaire, elle, se rompt si la relation retombe.
          </p>
        </div>
        <div className="aide-section">
          <h3>⚑ Commander la bataille</h3>
          <p>
            Pendant un assaut - chez vous comme en expédition - la <b>barre d’ordres</b> commande vos hommes. Trois
            postures pour la ligne : <b>tenir</b> (au plus proche, à pleine force), <b>mur de boucliers</b> (on encaisse
            presque moitié moins, on frappe mou, on ne poursuit plus, et la ligne ne rompt quasiment jamais),{' '}
            <b>charger</b> (+40 % de dégâts et l’on <i>sort</i> crever les béliers sous le mur - mais on encaisse tout,
            et la ligne casse vite). Deux façons de tirer : <b>tendu</b> sur l’homme le plus proche, ou{' '}
            <b>en cloche</b> - moitié plus loin, sur le plus gros tas, mais la flèche arrive amortie. Enfin, sur un
            assaut à plusieurs fronts, <b>assignez un pan à un type d’unité</b> : ces hommes-là tiendront ce mur et n’en
            bougeront plus. Un ordre donné se tient <b>cinq secondes</b> avant qu’on puisse en changer.
          </p>
        </div>
        <div className="aide-section">
          <h3>Les héros</h3>
          <p>
            Huit héros de la matière troyenne peuvent entrer à votre service - mais seulement si la cité en est digne :
            Hector veut des remparts de niveau 3, Ulysse un port et la confiance d’Athéna, Achille du sang déjà versé.
            Chacun apporte un <b>passif permanent</b> et une <b>capacité</b> à invoquer, gagne des niveaux en
            combattant, <b>mange chaque minute</b> - et s’en va si on l’ignore trois fois. Leur <b>arc narratif</b>{' '}
            pose des choix sans retour : certains y perdent la vie, d’autres n’en sortent plus jamais grandis.
          </p>
        </div>
        <div className="aide-section">
          <h3>Saisons et météo</h3>
          <p>
            Quatre journées de jeu par saison. Le printemps fait lever les blés, l’été durcit la terre et ouvre la mer,
            l’automne remplit les greniers, l’<b>hiver ferme la mer</b> (port au tiers, îles inaccessibles). Par-dessus,
            un ciel qui tourne : la <b>pluie</b> détend les cordes d’arc, la <b>brume</b> rogne la portée des tours et
            aveugle vos éclaireurs, l’<b>orage</b> rend la foudre de Zeus plus lourde, la <b>neige</b> ralentit les
            colonnes. Tout se voit sur la carte.
          </p>
        </div>
        <div className="aide-section">
          <h3>Hauts faits et prestige</h3>
          <p>
            {HAUTS_FAITS.length} hauts faits jalonnent le règne - « tenir un assaut sur trois fronts sans perdre un homme »,
            « élu des quatre Olympiens », « trois étoiles sur les huit places fortes ». Ils alimentent votre{' '}
            <b>prestige</b>, la seule note finale. Quand vous jugez le règne accompli, <b>abdiquez</b> : le score se
            fige, les aèdes vous donnent un titre - de « Roi de pacotille » à « Égal des dieux ».
          </p>
        </div>
        <div className="aide-section">
          <h3>Les dieux</h3>
          <p>
            Le temple génère la <b>faveur</b> (<Icone id="faveur" taille={15} />) qui alimente les bénédictions : foudre de Zeus, remparts de Poséidon,
            égide d’Athéna, fureur d’Arès. Vos choix dans les dilemmes forgent vos <b>relations</b> : Zeus punit qui
            viole l’hospitalité, Athéna souffle la vérité à qui l’honore, un dieu bafoué se venge. La relation ne fait
            pas que régler la puissance d’un bras divin : elle se <b>dépense</b>. Chaque Olympien offre trois{' '}
            <b>grâces permanentes</b> - récoltes de Zeus Xenios, murs et mer de Poséidon, métier et prudence d’Athéna,
            butin et fureur d’Arès - payées en points de relation, prises dans l’ordre, et jamais reprises. Monter sa
            ferveur ou l’échanger contre un don définitif est l’un des vrais arbitrages du règne.
          </p>
        </div>
        <div className="aide-section">
          <h3>Familles et lignées</h3>
          <p>
            Une journée de jeu vaut <b>deux ans de vie</b>. Un <b>enfant</b> (moins de 16 ans) aide sans remplacer et ne
            porte pas les armes ; un <b>ancien</b> (plus de 56 ans) rend moins, et l’âge finit par l’emporter - son
            métier s’éteint alors avec lui. Chaque habitant appartient à une <b>maison</b>, et deux adultes libres de
            maisons différentes <b>font foyer</b>. Un enfant né dans un foyer <b>apprend le métier d’un de ses
            parents</b> : marier son forgeron, c’est se donner des forgerons. Sans foyer, ou quand un habitant sur quatre
            est déjà un enfant, le village grandit par les arrivants de la côte, adultes, dont on ne choisit pas le
            métier. Si la guerre emporte les adultes, les aînés prennent leur place sans attendre. Le recensement montre la pyramide des âges, les
            foyers et les maisons.
          </p>
        </div>
        <div className="aide-section">
          <h3>Les annales</h3>
          <p>
            Des scribes relèvent le village <b>toutes les trente secondes</b> : greniers, garnison, menace, ambiance,
            faveur, remparts, prestige. Le panneau <b>Annales</b> en trace les courbes et donne la <b>pente par
            minute</b> de chaque série - c’est elle qui répond à la seule question qui compte : est-ce que ça monte ?
            Une menace qui s’écarte durablement de la courbe de garnison annonce l’assaut de trop.
          </p>
        </div>
        <div className="aide-section">
          <h3>L’ambiance</h3>
          <p>
            Fêtes, victoires et greniers pleins exaltent le village (production accrue). Famine, défaites et choix
            cruels le minent - sous 25, gare à la <b>mutinerie</b>.
          </p>
        </div>
        <div className="aide-section">
          <h3>La vitesse du temps</h3>
          <p>
            Comme dans les Sims : les boutons <b>×1 ×2 ×4 ×8</b>{tel ? '' : ' (ou les touches 1-4)'} accélèrent tout - production,
            chantiers, recrues, cycle du jour… et le compte à rebours des attaques. Le jeu repasse automatiquement en
            ×1 pendant les batailles.
          </p>
        </div>
        {tel && (
          <div className="aide-section">
            <h3>Au doigt</h3>
            <p>
              <b>Un doigt</b> déplace la cité, <b>deux doigts</b> l’approchent, la tournent et la penchent. Touchez un
              lieu pour voir ce qu’on peut y faire. Avec <b>Chef</b>, vous marchez dans vos rues : pouce gauche pour
              avancer, pouce droit pour regarder. En haut, vos réserves ouvrent l’état du village, et le bandeau du
              milieu dit toujours ce qui presse.
            </p>
          </div>
        )}
        <div className="aide-section" hidden={tel}>
          <h3>Regarder de plus près</h3>
          <p>
            <b>Molette</b> pour approcher là où pointe le curseur, <b>glisser</b> pour tourner autour de la cité,{' '}
            <b>double-clic</b> pour aller à un endroit, <b>C</b> pour revoir la cité entière (sur la carte 2D, glisser la
            déplace). Pendant un assaut, la vue se rapproche seule du front le plus menacé - jusqu’à ce que vous y
            touchiez. Le bouton <Picto id="lyre" /> règle la lyre, les cors et le tambour de siège.
            Tout menu se referme par sa <b>croix</b>, par <b>Échap</b>, ou d’un clic à côté.
          </p>
        </div>
        <div className="aide-section">
          <h3>Les missions</h3>
          <p>
            {tel ? 'Le bandeau du haut dit la mission en cours' : 'Le suivi en haut à gauche affiche les trois missions ouvertes'} ; le bouton <b>Missions</b> {tel ? 'du menu' : 'du bandeau'}{' '}
            déroule le fil entier - <b>cinquante-cinq objectifs en cinq actes</b>, du premier toit à la cité de légende.
            Chacun rapporte une <b>récompense</b> (ressources, faveur, villageois) et laisse une ligne au journal. Si
            vous ne savez pas où agir, le bouton de la mission (« Recensement », « Agora », « Expéditions »…){' '}
            <b>vous emmène directement à l’écran concerné</b>.
          </p>
        </div>
        <div className="aide-section">
          <h3>Les métiers</h3>
          <p>
            Chaque habitant naît avec un métier - paysan, bûcheron, tailleur de pierre, forgeron, prêtre, docker - et
            les sept premiers en couvrent un de chaque. <b>Personne ne prend son poste tout seul</b> : c’est à vous
            d’ouvrir le recensement (bouton <b>Habitants</b>) et de placer chacun. À son métier il rend pleinement, ailleurs seulement 55 %.
            Un atelier dont les postes ne sont pas tenus produit au prorata - un <Picto id="alerte" /> le signale.
          </p>
        </div>
        <div className="aide-section">
          <h3>Le comptoir du port</h3>
          <p>
            Le port échange <b>à la valeur</b>, pas au tas : le bronze vaut quatre charretées de bois, la pierre un peu
            plus qu’une. Les marchands prélèvent une marge - <b>+70 % au petit quai, +15 % au port franc</b> -, donc
            monter le port est le seul moyen de commercer sans se faire tondre.
          </p>
        </div>
        <div className="aide-section">
          <h3>« La Chute » - la campagne</h3>
          <p>
            Cinq actes qui suivent l’Iliade, du débarquement achéen à la nuit du cheval. Chaque acte{' '}
            <b>impose son village de départ</b> (bâtiments debout, garnison, saison, jusqu’à un pan de mur déjà à terre),
            ses objectifs - qui portent sur la <i>manière</i> de tenir plus que sur des totaux - et parfois un héros que
            le récit vous met à la porte sans rançon. <b>Un acte peut se perdre</b> : on le reprend, pas la campagne. Le
            bouton se trouve tout en bas de cette aide.
          </p>
        </div>
        <div className="aide-section">
          <h3>Premiers pas</h3>
          <p>
            1. {tel ? 'Touchez' : 'Cliquez'} un emplacement en pointillés pour construire. 2. Ferme, camp de bûcherons et carrière d’abord. 3. Puis
            remparts et caserne - le premier assaut n’attendra pas. 4. L’Agora limite le niveau des autres bâtiments.
          </p>
        </div>
        <button className="principal" style={{ width: '100%', marginTop: 14 }} onClick={() => s.openPanel(null)}>
          Prendre la tête du village
        </button>
        <button
          style={{ width: '100%', marginTop: 8 }}
          onClick={() => {
            s.openPanel(null)
            s.demarrerTutoriel()
          }}
        >
          Refaire la leçon de Zeus
        </button>
        <button style={{ width: '100%', marginTop: 8 }} onClick={() => s.openPanel('sauvegardes')}>
          Vos parties - trois emplacements, export et import
        </button>
        {/*
          Un seul chemin vers la campagne, et il est ailleurs : le bouton 🐴 du
          bandeau du haut, présent dans les deux modes. Cette porte-ci vivait au
          bas de huit sections d'aide - personne ne la trouvait.
        */}
        <button style={{ width: '100%', marginTop: 8 }} onClick={() => s.openPanel('campagne')}>
          {s.campagne && !s.campagne.fini ? 'Relire les cinq actes de' : 'Jouer la campagne'} « La Chute »
        </button>
        <div className="aide-reset">
          {confirmeReset ? (
            <>
              <span>Abandonner la cité ? Cette partie sera perdue à jamais.</span>
              <button
                className="danger"
                onClick={() => {
                  setConfirmeReset(false)
                  s.reset()
                }}
              >
                Tout effacer
              </button>
              <button onClick={() => setConfirmeReset(false)}>Garder ma partie</button>
            </>
          ) : (
            <button className="danger" onClick={() => setConfirmeReset(true)}>
              Recommencer une nouvelle partie
            </button>
          )}
        </div>
      </>
    </Modale>
  )
}
