import { BlocFievre } from './Lazaret'
import { BlocTrone } from './Trone'
import { BUILDINGS, METIERS, RENDEMENT_HORS_METIER } from '../../game/data'
import { AGE_ADULTE, ageDe, motAge, pyramide, rendementAge, saisonDeVie } from '../../game/lignees'
import {
  BATIMENTS_A_POSTES,
  candidatsPour,
  efficaciteDe,
  jourDe,
  metierDe,
  enrolables,
  oisifs,
  popCap,
  postesPourvus,
  postesTotal,
  rendement,
  useGame,
} from '../../game/store'
import type { BuildingId, Villageois } from '../../game/types'
import { Astuce } from './Infobulle'
import { Modale } from './Modale'
import { Picto } from './Picto'

/**
 * Couleur d'une jauge de rendement : l'œil doit repérer d'un balayage
 * l'atelier qui tourne à vide (rouge) de celui qui est au complet (or).
 */
export function couleurRendement(r: number): string {
  if (r >= 1) return '#e8c04a'
  if (r >= 0.5) return '#5fae7d'
  if (r > 0) return '#d98a4e'
  return '#d05a41'
}

/** intitulé court d'un poste, tel qu'il apparaît dans les listes déroulantes */
function libellePoste(b: BuildingId): string {
  return METIERS[b] ?? BUILDINGS[b].nom
}

function LigneRecap({ b }: { b: BuildingId }) {
  const s = useGame()
  const total = postesTotal(s, b)
  const pourvus = postesPourvus(s, b)
  const r = rendement(s, b)
  // combien tiennent le poste sans en avoir le métier : c'est le gisement de progrès
  const malPlaces = s.villageois.filter((x) => x.poste === b && x.metier !== b).length
  const candidat = candidatsPour(s, b).find((x) => x.metier === b)
  return (
    <div className="ligne">
      <span style={{ minWidth: 138, fontSize: 13 }}>
        <Picto e={BUILDINGS[b].emoji} /> {BUILDINGS[b].nom}
        {pourvus === 0 && total > 0 && (
          <Astuce
            titre="Atelier désert"
            resume="Aucun ouvrier à ce poste : le bâtiment ne rend rien de plus que la cueillette de base. Un atelier vide est de la pierre posée pour rien."
          >
            <span>
              {' '}
              <Picto id="alerte" titre="Atelier désert" />
            </span>
          </Astuce>
        )}
      </span>
      <div className="barre">
        <div style={{ width: `${r * 100}%`, background: couleurRendement(r) }} />
      </div>
      <span
        style={{
          width: 210,
          whiteSpace: 'nowrap',
          textAlign: 'right',
          fontSize: 12,
          color: '#cfc4a8',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {pourvus}/{total} · {Math.round(r * 100)} %
        {malPlaces > 0 && <span style={{ color: '#d98a4e' }}> · {malPlaces} hors métier</span>}
        {candidat && pourvus < total && (
          <Astuce
            titre={candidat.nom}
            resume={`${candidat.nom} est ${libellePoste(b).toLowerCase()} de son métier : à ce poste, il rendra pleinement. Un clic et il y va.`}
          >
            <button
              style={{ padding: '2px 7px', fontSize: 11.5, marginLeft: 6, minHeight: 24 }}
              onClick={() => s.affecter(candidat.id, b)}
            >
              + {candidat.nom}
            </button>
          </Astuce>
        )}
      </span>
    </div>
  )
}

function LigneVillageois({ v, jour, conjoint }: { v: Villageois; jour: number; conjoint?: Villageois }) {
  const s = useGame()
  const poste = v.poste
  const sansEmploi = poste === null
  const aSonMetier = poste === v.metier
  const age = ageDe(v, jour)
  const vie = saisonDeVie(age)
  const eff = efficaciteDe(v, jour)
  return (
    <div className={`hab${sansEmploi ? ' oisif' : aSonMetier ? ' juste' : ' mal-place'}`}>
      <span className="hab-ico"><Picto e={BUILDINGS[v.metier].emoji} /></span>
      <div className="hab-corps">
        <div className="hab-nom">
          {v.nom} <span className="hab-metier">{metierDe(v)}</span>
          {/* la maison et l'âge : ce qui fait d'un jeton un habitant */}
          {v.lignee && <span className="hab-lignee">des {v.lignee}</span>}
          <Astuce
            titre={motAge(age)}
            resume={
              vie === 'enfant'
                ? `Un enfant aide sans remplacer (${Math.round(rendementAge(age) * 100)} % de ce que rend un adulte) et ne porte pas les armes. Il sera adulte dans ${Math.ceil((AGE_ADULTE - age) / 2)} journée(s).`
                : vie === 'ancien'
                  ? `Il a tout appris, mais n’a plus les bras : ${Math.round(rendementAge(age) * 100)} % du rendement d’un adulte. L’âge finira par l’emporter, et son métier s’éteindra avec lui.`
                  : 'Dans la force de l’âge : rendement plein à son métier, et enrôlable à la caserne.'
            }
            note="Une journée de jeu vaut deux ans de vie."
          >
            <span className={`hab-age ${vie}`}>{age} ans</span>
          </Astuce>
        </div>
        <div className="hab-etat">
          {sansEmploi ? (
            <span className="hab-oisif">
              {vie === 'enfant'
                ? `Encore un enfant - adulte dans ${Math.ceil((AGE_ADULTE - age) / 2)} journée(s)`
                : 'Sans emploi - enrôlable à la caserne'}
            </span>
          ) : aSonMetier ? (
            <span className="hab-juste">
              <Picto id="coche" /> à son métier, à {BUILDINGS[poste].nom} - {Math.round(eff * 100)} %
              {vie !== 'adulte' && (vie === 'enfant' ? ' (un enfant aide, il ne remplace pas)' : ' (l’âge pèse)')}
            </span>
          ) : (
            <span className="hab-mal">
              <Picto id="alerte" /> {BUILDINGS[poste].nom}, ce n’est pas son métier - il ne rend que {Math.round(eff * 100)} %
            </span>
          )}
        </div>
        <div className="hab-famille">
          {conjoint ? (
            <Astuce
              titre="Un foyer"
              resume={`${v.nom} et ${conjoint.nom} font maison commune. C’est de là que viennent les enfants — et le métier qu’ils apprendront : celui de l’un des deux.`}
              note={`Métiers du foyer : ${metierDe(v)} et ${metierDe(conjoint)}.`}
            >
              <span>marié(e) à {conjoint.nom}</span>
            </Astuce>
          ) : vie === 'adulte' ? (
            <Astuce
              titre="Sans foyer"
              resume="Sans foyer, pas de naissance. Le village ne grandit alors que par les arrivants de la côte, dont on ne choisit pas le métier."
              note="Les noces se font d’elles-mêmes, une journée sur l’autre, entre adultes de maisons différentes."
            >
              <span className="hab-celib">célibataire</span>
            </Astuce>
          ) : null}
          {v.parents && <span> · enfant de {v.parents.join(' et ')}</span>}
        </div>
      </div>
      <select
        className="hab-select"
        value={v.poste ?? ''}
        onChange={(e) => s.affecter(v.id, e.target.value === '' ? null : (e.target.value as BuildingId))}
        aria-label={`Poste de ${v.nom}`}
      >
        <option value="">Sans emploi</option>
        {BATIMENTS_A_POSTES.filter((b) => postesTotal(s, b) > 0).map((b) => {
          const total = postesTotal(s, b)
          const pourvus = postesPourvus(s, b)
          return (
            <option key={b} value={b} disabled={v.poste !== b && pourvus >= total}>
              {b === v.metier ? '★ ' : ''}
              {libellePoste(b)} ({pourvus}/{total})
            </option>
          )
        })}
      </select>
      {!sansEmploi && (
        <Astuce
          titre={`Retirer ${v.nom}`}
          resume="Il quitte son poste et redevient disponible : on peut alors le placer ailleurs, ou l’enrôler à la caserne s’il est adulte."
        >
          <button onClick={() => s.affecter(v.id, null)} style={{ padding: '3px 8px', fontSize: 12 }}>
            ✕
          </button>
        </Astuce>
      )}
    </div>
  )
}

export function PanneauPopulation({ onFermer }: { onFermer: () => void }) {
  const s = useGame()
  const cap = popCap(s)
  const libres = oisifs(s)
  const adultes = enrolables(s).length
  const enfants = libres.length - adultes
  const ateliers = BATIMENTS_A_POSTES.filter((b) => postesTotal(s, b) > 0)
  const placesLibres = ateliers.reduce((a, b) => a + Math.max(0, postesTotal(s, b) - postesPourvus(s, b)), 0)
  // les bras disponibles en tête : c'est là que le joueur a quelque chose à décider
  const rang = (v: Villageois) => (v.poste === null ? -1 : BATIMENTS_A_POSTES.indexOf(v.poste))
  const habitants = [...s.villageois].sort((a, b) => rang(a) - rang(b) || a.nom.localeCompare(b.nom, 'fr'))
  const jour = jourDe(s)
  const ages = pyramide(s.villageois, jour)
  const parId = new Map(s.villageois.map((v) => [v.id, v]))
  const foyers = s.villageois.filter((v) => v.conjoint && v.id < v.conjoint).length
  const maisons = [...new Set(s.villageois.map((v) => v.lignee).filter(Boolean))].length

  return (
    <Modale
      titre="Les habitants du village"
      dataTuto="recensement"
      onFermer={onFermer}
      sous={
        <>
          <b style={{ color: '#e8dcc0' }}>{s.pop}</b>/{cap} habitants ·{' '}
          <b style={{ color: adultes > 0 ? '#d98a4e' : '#93a7b4' }}>
            {adultes} adulte{adultes > 1 ? 's' : ''} sans emploi
          </b>{' '}
          · {enfants > 0 && `${enfants} enfant${enfants > 1 ? 's' : ''} · `}
          {placesLibres} poste{placesLibres > 1 ? 's' : ''} à pourvoir
        </>
      }
    >
      <>
        <div className="recensement-dit" style={{ fontSize: 12.5, color: '#cfc4a8', marginTop: 7, lineHeight: 1.45 }}>
          Un atelier ne produit qu’au prorata de ses postes tenus : une ferme de niveau 3 sans paysan ne rapporte rien de
          plus que la cueillette. <b style={{ color: '#e8dcc0' }}>Chaque habitant a un métier de naissance</b> : à son
          métier il rend pleinement, ailleurs seulement {Math.round(RENDEMENT_HORS_METIER * 100)} %. Personne ne prend son
          poste tout seul - c’est à vous de placer chacun. Les villageois{' '}
          <b style={{ color: '#d98a4e' }}>adultes sans emploi</b> sont aussi les seuls que la caserne peut enrôler.
          <div style={{ marginTop: 5 }}>
            Une journée de jeu vaut deux ans de vie. Les adultes libres <b style={{ color: '#e8dcc0' }}>font foyer</b>, et
            un enfant né dans un foyer <b style={{ color: '#e8dcc0' }}>apprend le métier d’un de ses parents</b> - marier
            son forgeron, c’est se donner des forgerons. Sans foyer, le village ne grandit que par les arrivants de la
            côte, dont on ne choisit pas le métier.
          </div>
        </div>

        {/*
          LE TRÔNE EN TÊTE. Quand il est vide, c'est la décision la plus lourde du
          panneau et elle ne doit pas se trouver sous trois écrans de postes. Quand
          il est tenu, le bloc dit qui règne et ce que son tempérament change - la
          même information que le joueur cherchera au moment de choisir un héritier.
        */}
        <BlocTrone />

        {/*
          LA FIÈVRE, juste après le trône. Le bloc ne s'affiche que s'il y a une
          épidémie, et il porte les noms : c'est ici que le joueur voit que son
          forgeron est celui qui est debout, et qu'il n'a plus de lit.
        */}
        <BlocFievre />

        <div className="bloc">
          <h3>Ateliers et postes</h3>
          {ateliers.length === 0 ? (
            <div style={{ fontSize: 12.5, color: '#d98a4e' }}>
              Aucun atelier bâti - construisez une ferme, un camp de bûcherons ou une carrière pour employer ces bras.
            </div>
          ) : (
            ateliers.map((b) => <LigneRecap key={b} b={b} />)
          )}
          {libres.length === 0 && placesLibres > 0 && (
            <div style={{ fontSize: 12, color: '#93a7b4', marginTop: 5 }}>
              Plus un bras de libre - attendez une naissance ou libérez un artisan.
            </div>
          )}
          {placesLibres === 0 && libres.length > 0 && ateliers.length > 0 && (
            <div style={{ fontSize: 12, color: '#93a7b4', marginTop: 5 }}>
              Tous les postes sont tenus : améliorez vos ateliers pour employer les bras qui restent.
            </div>
          )}
        </div>

        <div className="bloc">
          <h3>
            Recensement - {habitants.length} habitant{habitants.length > 1 ? 's' : ''}
          </h3>
          {/*
            La pyramide des âges, en trois cases. Elle dit d'un coup d'œil ce
            qu'aucun compteur de population ne disait : combien de bras vraiment
            disponibles, combien d'enfants à nourrir en attendant, et combien
            d'anciens dont le métier va s'éteindre.
          */}
          <div className="pyramide">
            <Astuce
              titre="Les enfants"
              resume="Moins de 16 ans. Ils mangent, aident à moitié, et ne portent pas les armes — mais ils ont appris le métier d’un de leurs parents, et c’est ainsi qu’un métier se transmet."
            >
              <span className="p-enfant">
                {ages.enfant} enfant{ages.enfant > 1 ? 's' : ''}
              </span>
            </Astuce>
            <Astuce
              titre="Les adultes"
              resume="De 16 à 55 ans : rendement plein à leur métier, et les seuls que la caserne accepte. C’est la vraie mesure de ce que le village peut faire."
            >
              <span className="p-adulte">
                {ages.adulte} adulte{ages.adulte > 1 ? 's' : ''}
              </span>
            </Astuce>
            <Astuce
              titre="Les anciens"
              resume="Au-delà de 56 ans. Ils rendent les trois quarts d’un adulte, et l’âge finit par les emporter — leur métier part avec eux s’ils n’ont pas eu d’enfants."
            >
              <span className="p-ancien">
                {ages.ancien} ancien{ages.ancien > 1 ? 's' : ''}
              </span>
            </Astuce>
            <Astuce
              titre="Les foyers"
              resume="Sans foyer, pas de naissance : le village ne grandit alors que par les arrivants de la côte, dont on ne choisit pas le métier."
              note="Deux noces au plus par journée, entre adultes de maisons différentes."
            >
              <span className="p-foyers">
                {foyers} foyer{foyers > 1 ? 's' : ''}
              </span>
            </Astuce>
            <Astuce
              titre="Les maisons"
              resume="Les lignées du village. Un enfant hérite de la maison de son père, et l’on ne marie jamais deux personnes d’une même maison — c’est ce qui fait circuler les métiers."
            >
              <span className="p-maisons">
                {maisons} maison{maisons > 1 ? 's' : ''}
              </span>
            </Astuce>
          </div>
          {habitants.length === 0 && (
            <div style={{ fontSize: 12.5, color: '#93a7b4' }}>Le village est désert. Les maisons attendent.</div>
          )}
          {habitants.map((v) => (
            <LigneVillageois key={v.id} v={v} jour={jour} conjoint={v.conjoint ? parId.get(v.conjoint) : undefined} />
          ))}
        </div>
      </>
    </Modale>
  )
}
