import { assainirAllure, type Allure } from './allure'
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import {
  ALERTE_LONGUE_MS,
  ALERTE_MS,
  ANCIEN_STORAGE_KEY,
  ASSAUT_MAX_MS,
  ASSAUT_MIN_MS,
  ASSAUTS_DE_GRACE,
  MENACE_PREMIERS_ASSAUTS,
  BASE_PROD,
  BUILDINGS,
  BUILDING_IDS,
  DEFENSES_DEFS,
  hpAcropole,
  REDOUTE_MAX,
  structureMax,
  type DefenseId,
  CONSO_POP,
  CONSO_SOLDAT,
  DAY_MS,
  ENEMIES,
  FAVEUR_MAX,
  GODS,
  GOD_IDS,
  METIERS,
  METIERS_DEPART,
  metierManquant,
  MODE_TEST,
  NOMS_VILLAGEOIS,
  OFFLINE_CAP_MS,
  POP_CAP,
  POSTES,
  PREMIER_ASSAUT_MS,
  PROD,
  RENDEMENT_HORS_METIER,
  RES,
  SECTEURS,
  tirerMetier,
  multRelation,
  nbFronts,
  palierFerveur,
  STOCKAGE,
  STORAGE_KEY,
  coutEchange,
  LOT_ECHANGE,
  MARGE_PORT,
  TOURS_MAX,
  TOUR_COUTS,
  UNITS,
  UNIT_IDS,
  WALL_HP,
  troupes,
} from './data'
import {
  DELAI_ORDRE_MS,
  EFFETS_LIGNE,
  EFFETS_TIR,
  GEO_EXPEDITION,
  GEO_VILLAGE,
  ORDRES_NEUTRES,
  abattreChef,
  abriterSecteur,
  boucherBreche,
  budgetVague,
  fureurHeros,
  creerBataille,
  descVague,
  foudreDeZeus,
  genererVague,
  marqueDivine,
  pertesDefense,
  resoudreHorsLigne,
  sonnerRetraite,
  tailleVague,
  tickBataille,
  type CibleBatiment,
  uid,
} from './combat'
import { EVENTS, EVENTS_BY_ID, type EffectCtx, type GameSnap } from './events'
import {
  BUTIN_REPETE,
  EXPEDITION_TIMEOUT_MS,
  MAX_TROUPES,
  RAID_COOLDOWN_MS,
  SECOURS_FENETRE_MS,
  TRIBUT_MS,
  VILLAGES_CIBLES,
  VILLAGES_PAR_ID,
  appelsAPortee,
  assiegeants,
  garnisonEffective,
  puissanceAssiegeants,
  puissanceEffective,
  renfortsDe,
  tributDe,
  type Intention,
  type VillageCible,
} from './expeditions'
import {
  INCENDIE_VOISINS,
  TENUE_MAX,
  TRAVAUX,
  TRAVAUX_IDS,
  VOLONTE_MAX,
  accepterReddition as redditionDe,
  coutTravail,
  forceDeLaLigne,
  garnisonDesarmee,
  hommesDeLaLigne,
  leverBlocus as leveeDe,
  motTroupes,
  motifRefusBlocus,
  nouvelleDuVillage,
  ouvrirBlocus as poserLigneBlocus,
  partEngagee,
  partMurApresBlocus,
  rationDuJour,
  assainirBlocus,
  colonneDAssaut,
  refusBlocus,
  /*
   * ⚠️ ALIAS OBLIGATOIRE. `blocus.ts` et `epidemies.ts` exportent tous deux une
   * `resoudreJournee` - deux systèmes écrits en parallèle qui ont eu la même idée
   * de nom pour la même forme de chose : « ce qu'une journée fait à cet état ».
   * Sans alias, TypeScript refuse les deux imports et l'erreur ne dit pas laquelle
   * des deux on voulait. Le blocus prend l'alias parce que ses trois appels sont
   * groupés, là où la fièvre est appelée depuis deux endroits éloignés.
   */
  resoudreJournee as resoudreJourneeBlocus,
  type EtatBlocus,
  type TravailId,
} from './blocus'

import { ouvragesDe, partAbattue, type Ouvrage } from './ouvrages'
import {
  appliquerPlanHeros,
  ordresDefense,
  ordresExpedition,
  planParDefaut,
  planValide,
  type PlanDefense,
} from './plandefense'
import {
  BONUS_NEUTRE,
  HEROS,
  HERO_CONVALESCENCE_MS,
  HERO_IDS,
  NIVEAU_MAX,
  XP_ASSAUT_REPOUSSE,
  XP_EXPEDITION,
  XP_PAR_ETOILE,
  DELAI_ENTRE_NOEUDS_MS,
  DELAI_PREMIER_NOEUD_MS,
  cumulerPassifs,
  entretienTotal,
  etatHeroInitial,
  forceNiveau,
  herosEnColonne,
  noeudMur,
  peutMonter,
  xpRequise,
  type BonusHeros,
  type HeroEnColonne,
  type HeroId,
  type HeroState,
} from './heros'
import { MAX_RELEVES, PAS_RELEVE_MS, type Releve } from './annales'
import { CHAMPION_PAR_ID, chanceChampion, ficheChampion, tirerChampion } from './champions'
import {
  COUT_PILLAGE,
  COUT_PILLAGE_VOISINS,
  COUT_TRAHISON_VOISINS,
  GAIN_PRESENT,
  GAIN_SECOURS,
  GAIN_SECOURS_VOISINS,
  MULT_TRIBUT_MARIAGE,
  PARDON_PAR_JOUR,
  RELATION_NEUTRE,
  SEUIL_MARIAGE,
  SEUIL_PACTE,
  SEUIL_RUPTURE,
  borner,
  coutMariage,
  coutPacte,
  coutPresent,
  menaceDiplomatique,
  statutVillage,
  type StatutVillage,
} from './diplomatie'
import { GRACE_PAR_ID, cumulerFaveurs, dieuDe, graceSuivante, type BonusFaveurs } from './faveurs'
import {
  AGE_ADULTE,
  AGE_LIMITE,
  ainesAppeles,
  peutNaitre,
  ANS_PAR_JOUR,
  ageDe,
  estAdulte,
  foyersFeconds,
  ligneeLibre,
  metierTransmis,
  rendementAge,
  risqueDeMort,
  trouverParti,
} from './lignees'
import { HAUTS_FAITS, detailPrestige, prestige, titrePrestige, type SnapHautFait } from './hautsfaits'
import { MISSIONS_PAR_ID, missionsActives, rangMission } from './missions'
import {
  LOT_VENTE,
  caravanesEchues,
  caravanesMax,
  chargeCaravane,
  coursInitiaux,
  creerCaravane,
  deriverCours,
  prixAchat,
  prixVente,
  raisonRouteFermee,
  resoudreCaravane,
  routeOuverte,
  type Caravane,
  type Cours,
  type SnapCommerce,
} from './commerce'
import {
  BUTIN_PAR_NEF,
  NAVIRES,
  PAR_COLONNE,
  PAR_ESCORTE,
  PERTE_ESCORTE,
  chantiersEchus,
  coquesEmbarquees,
  couler,
  creerChantier,
  escorteMax,
  flotteVide,
  libres,
  motifRefusChantier,
  naufrages,
  nbCoques,
  partPerte,
  recitEscorteCoulee,
  recitNaufrage,
  recuperationDesarmement,
  refusChantier,
  relacher,
  retenir,
  retenues,
  risqueEscorte,
  verdictTraversee,
  type EtatFlotte,
  type SnapFlotte,
  type TypeNavire,
} from './flotte'
import { creerAlea, defiDeLaSemaine, poserAlea } from './defi'
import {
  CIBLES,
  missionsRentrees,
  preparerMission,
  resoudreEspion,
  snapEspion,
  type CibleEspion,
  type MissionEspion,
} from './espionnage'
import {
  appliquerHeritage,
  ecrireArchive,
  lireArchive,
  lireHeritageEnAttente,
  oublierHeritageEnAttente,
  reportRelations,
  type ChoixHeritage,
} from './ngplus'
import { MERVEILLE_PAR_ID, coutMerveille, dureeMerveille, effetEnVigueur, peutBatirMerveille } from './merveilles'
import { ORACLES, consulterOracle, type OracleId } from './oracles'
import { TECHNO_PAR_ID, coutTechno, dureeTechno, effetsTechnos, manquePourTechno } from './technologies'
import {
  GRAIN_PAR_LIT,
  ID_MORALE_FIEVRE,
  SOUCHES,
  TEMPLE_LAZARET,
  coutLazaret,
  efficaciteMalade,
  epidemieActive,
  estMalade,
  litsTotal,
  moraleFievre,
  motifAliter,
  porteOuverte,
  premiersCas,
  refusAliter,
  resoudreAbsence,
  resoudreJournee,
  resumeEpidemie,
  risqueEntreeJournee,
  risquePorte,
  type EtatEpidemie,
  type IssueJournee,
  type SnapEpidemie,
  type SoucheId,
} from './epidemies'
import {
  delaiProchaineCalamite,
  paliersColere,
  tirerCalamite,
  type EffetCalamite,
} from './colere'
import {
  RELIQUE_PAR_ID,
  butinRelique,
  effetsCumules,
  peutExposer,
  vitrineEffective,
  type EffetsReliques,
} from './reliques'
import {
  REGLES_SIEGE,
  apresVague,
  cloreSiege,
  demarrerSiege,
  lancerVague,
  vagueSiege,
  type EtatSiege,
} from './siege'
import { ACTES_CAMPAGNE, NB_ACTES, acteAccompli, type EtatActe } from './campagne'
import { cleEmplacement, emplacementActif, poserEmplacementActif } from './sauvegardes'
import { ETAPES, NB_ETAPES, type SnapTuto } from './tutoriel'
import {
  COUT_FAVEUR_HECATOMBE,
  COUT_HECATOMBE,
  DUREE_MORALE_MS as HECATOMBE_MORALE_MS,
  GAIN_RELATION as HECATOMBE_RELATION,
  RITES_HECATOMBE,
  bonusHecatombe,
  indexSaison,
  motifRefus,
  refusHecatombe,
  riteActif,
  type EtatHecatombe,
} from './hecatombe'
import {
  COUT_FONDATION,
  EPREUVES,
  LOYAUTE_REORIENTATION,
  LOYAUTE_SECOURS,
  SITES_PAR_ID,
  SURSIS_SECOURS,
  VOCATIONS,
  cargaison,
  colonieDe,
  colonsDe,
  convoiPret,
  coutSecours,
  creerColonie,
  garnisonRequise,
  issueEpreuve,
  loyauteApres,
  motifRefusColonie,
  raidRepousse,
  refusFondation,
  resumeCargaison,
  soldatsDetachables,
  soldatsSecours,
  tirerEpreuve,
  type Colonie,
  type VocationId,
} from './colonies'
import {
  COUT_RAID,
  carteValide,
  colonneValide,
  consequences as consequencesDuel,
  deroulerRaid,
  duelApresEmission,
  duelApresRaid,
  duelApresRapport,
  duelApresRevanche,
  duelJouable,
  duelSain,
  duelVide,
  emettreCarte,
  empreinteCarte,
  graineRaid,
  honneurAttaque,
  motifRefusRaid,
  motifRefusRapport,
  pansValides,
  rangDe,
  rapportDuRaid,
  rapportValide,
  refusRaid,
  refusRapport,
  resoudreRaid,
  resumeButin,
  type CarteDefense,
  type EtatDuel,
  type PanId,
  type RapportRaid,
  type SnapCarte,
  type SnapDuel,
} from './duel'
import {
  DYNASTIE_VIDE,
  MEMOIRE_MAX,
  TRAITS_PAR_ID,
  ageDuChef,
  candidats,
  coutInterregne,
  effetsChef,
  fonderChef,
  risqueDuChef,
  type Chef,
  type Dynastie,
} from './successions'
import {
  BONUS_ORAGE_ZEUS,
  DUREE_METEO_MS,
  JOURS_PAR_SAISON,
  METEOS,
  PORT_HIVER,
  SAISONS,
  SAISON_IDS,
  modsBataille,
  multProduction,
  saisonDe,
  tirerMeteo,
  type MeteoId,
  type SaisonId,
} from './saisons'
import type {
  ActiveEvent,
  Alliance,
  BattleState,
  DefensesInterieures,
  ModeJeu,
  BuildingId,
  BuildingState,
  EnemyId,
  EtatExpedition,
  GodId,
  GodState,
  MoraleModifier,
  PendingEffect,
  RecruitJob,
  Report,
  OrdreLigne,
  OrdreTir,
  OrdresBataille,
  ResourceId,
  Toast,
  UnitId,
  Villageois,
  WaveUnit,
} from './types'

// ─────────────────────────────────────────────────────────────────────────────
export interface RecompenseDef {
  bronze: number
  faveur: number
  /** +25 % si l'assaut a été déclenché volontairement */
  bonus: boolean
}

export interface ExpeditionEnCours {
  villageId: string
  /** piller ou secourir : deux façons de marcher, deux façons d'en revenir */
  intention: Intention
  envoyes: Record<UnitId, number>
  wallHp: number
  battle: BattleState
  /*
   * Les ouvrages de la place visée - tente du chef, donjon, entrepôt. La cité
   * assaillie n'était qu'un décor : on percait le mur, un homme touchait la
   * place, c'était gagné. Elle a maintenant de la matière, elle s'abat sous les
   * coups, et ses jauges se lisent comme celles de son propre village.
   *
   * Absent d'une expédition de SECOURS : on se bat en rase campagne, il n'y a
   * pas de place à démolir.
   */
  ouvrages?: Ouvrage[]
  /**
   * Le détroit a été forcé hors saison. Ce drapeau ne sert qu'au RETOUR : c'est lui
   * qui ajoute la part d'hiver au tirage de naufrage. On ne relit pas `merFermee(s)`
   * à la fin du raid parce que la saison peut avoir tourné entre-temps - une colonne
   * partie au dernier jour de l'automne rentrerait alors sous une pénalité qu'elle
   * n'a pas encourue, et l'inverse est vrai aussi.
   */
  detroitForce?: boolean
  result: { victoire: boolean; etoiles: number; lignes: string[] } | null
}

/**
 * Avancement dans la campagne. Les compteurs d'un acte sont des DIFFÉRENCES : on
 * fige à l'ouverture de l'acte ce que le règne comptait déjà, et l'acte ne mesure
 * que ce qui s'est passé depuis. Sans cela, « repoussez trois assauts » serait
 * accompli d'avance par un joueur qui en a repoussé vingt aux actes précédents.
 */
export interface EtatCampagne {
  /** index dans ACTES_CAMPAGNE */
  acte: number
  debutActe: number
  /** état des compteurs du règne au premier matin de l'acte */
  base: { repousses: number; perdus: number; evenements: number; exploits: Record<string, number> }
  /** le prologue a été lu : on ne le remontre pas à chaque rechargement */
  prologueVu: boolean
  /**
   * Objectifs déjà FRANCHIS, par id. Ils sont verrouillés : un objectif accompli
   * ne doit pas être défait par la conséquence du suivant. Le premier acte le
   * montrait cruellement - « levez trois soldats » repassait à 2/3 dès qu'un
   * lancier tombait pendant l'assaut que le même acte demande de repousser, et
   * l'acte ne s'achevait jamais.
   */
  objectifsFaits: string[]
  /** tous les objectifs obligatoires sont franchis - l'épilogue attend */
  accompli: boolean
  /** condition de défaite atteinte : l'acte est à reprendre */
  perdu: boolean
  /** les cinq actes sont derrière nous */
  fini: boolean
}

export interface GameState {
  // persistant
  createdAt: number
  lastSeen: number
  resources: Record<ResourceId, number>
  faveur: number
  pop: number
  nextPopAt: number
  buildings: Record<BuildingId, BuildingState>
  /** les habitants, nommés et affectables à un métier */
  villageois: Villageois[]
  wallHp: number
  /** tours d'archers bâties sur l'enceinte */
  tours: number
  /** les cinq ouvrages de l'intérieur : ce qui reste quand le mur est tombé */
  defenses: DefensesInterieures
  /**
   * La Redoute n'a plus de champ à elle : elle est devenue un `BuildingId` comme
   * un autre, et son niveau comme sa structure vivent dans `buildings.redoute`.
   * Les sauvegardes d'avant portent encore `redoute` et `redouteHp` : `init()`
   * les reporte une fois dans la table, puis les efface.
   */
  /** angles des pans effondrés lors du dernier assaut - visibles jusqu'à réparation */
  brechesMur: number[]
  army: Record<UnitId, number>
  recruitQueue: RecruitJob[]
  moraleMods: MoraleModifier[]
  morale: number
  gods: Record<GodId, GodState>
  threatMod: number
  threat: number
  nextAttackAt: number
  warned: boolean
  incomingWave: WaveUnit[] | null
  defRecompense: RecompenseDef | null
  eventCooldowns: Record<string, number>
  lastEventAt: number
  activeEvent: ActiveEvent | null
  eventOutcome: string[] | null
  pendingEffects: PendingEffect[]
  reports: Report[]
  stats: { repousses: number; perdus: number; evenements: number }
  expeditions: Record<string, EtatExpedition>
  tutorialDone: boolean
  droughtUntil: number
  aresBoostUntil: number
  nextDesertAt: number
  /** vitesse du jeu façon Sims (1/2/4/8) - forcée à ×1 pendant les batailles */
  vitesse: number
  /** missions dont la récompense a été réclamée */
  missionsReclamees: string[]
  /** saison en cours - déduite du jour, mémorisée pour détecter le basculement */
  saison: SaisonId
  meteo: MeteoId
  /** instant du prochain tirage de météo */
  meteoJusqua: number
  /** les héros de la matière troyenne, recrutés ou non */
  heros: Record<HeroId, HeroState>
  /** prochain rappel d'entretien impayé */
  rappelHerosAt: number
  /** secteurs que la vague qui vient va assaillir (révélés par Ulysse) */
  incomingFronts: string[] | null
  /**
   * Le champion achéen qui mènera la vague annoncée, s'il y en a un. Tiré dès
   * l'alerte : les éclaireurs reconnaissent un nom de loin, et le joueur doit
   * pouvoir s'y préparer plutôt que le découvrir à la première épée.
   */
  incomingChampion: HeroId | null
  /** ruse d'Ulysse armée : la prochaine expédition entre sans donner un coup de bélier */
  siegeGratuit: boolean
  /** part des troupes qu'Énée ramènera d'une défaite (0 = capacité non armée) */
  sauverTroupes: number
  /** un héros attend votre parole : nœud d'arc ouvert */
  arcHeros: { heros: HeroId; noeud: string } | null
  /** récit de l'issue, une fois le choix tranché */
  arcIssue: string[] | null
  /** un village assiégé appelle à l'aide - la fenêtre se referme vite */
  appelSecours: { villageId: string; expireAt: number } | null
  /** instant du prochain appel possible */
  prochainAppelAt: number
  /** villages sauvés devenus alliés : tribut régulier et renforts aux remparts */
  alliances: Record<string, Alliance>
  /**
   * Ce que chacune des huit places fortes pense de vous (−100…+100). Ce n'était
   * qu'un compteur de pillages : piller Ténédos ne changeait rien à ce que
   * pensait Lesbos, et une alliance nouée ne pouvait plus se défaire.
   */
  relations: Record<string, number>
  /** hauts faits acquis - une fois gagnés, jamais repris */
  hautsFaits: string[]
  /**
   * Les annales : un relevé chiffré toutes les trente secondes. C'est la seule
   * mémoire QUANTITATIVE du règne - le journal, lui, ne raconte que des faits.
   */
  annales: Releve[]
  /** instant du prochain relevé */
  prochainReleveAt: number
  /**
   * Dernière journée de jeu dont les familles ont vu passer les noces et les
   * enterrements. Le calendrier n'avait aucun crochet « le jour a tourné » :
   * celui-ci en tient lieu, et il se sauvegarde pour qu'une absence de six heures
   * ne déclenche pas six heures de mariages au réveil.
   */
  dernierJourVecu: number
  /** compteurs de faits ponctuels que l'état seul ne raconte pas */
  exploits: Record<string, number>
  /** écran de fin de règne, ouvert par l'abdication */
  finDePartie: { score: number; titre: string; desc: string; lignes: string[] } | null
  /** étape courante de la leçon de Zeus - null = pas de tutoriel en cours */
  tutoriel: number | null
  /**
   * Comment on joue. `null` = on ne le sait pas encore, l'écran de choix s'ouvre.
   * Une sauvegarde antérieure à la campagne est forcément un bac à sable.
   */
  mode: ModeJeu | null
  /** avancement dans « La Chute » - null hors campagne */
  campagne: EtatCampagne | null
  /** siège sans fin en cours - null dans les autres modes */
  siege: EtatSiege | null
  /** date de la prochaine consultation autorisée, par question d'oracle */
  oracles: Record<string, number>
  /** date de la prochaine calamité de chaque dieu courroucé (0 = désarmé) */
  colere: Record<GodId, number>
  /**
   * Dernier bâtiment frappé par une colère, tous dieux confondus. C'est ce champ
   * qui empêche deux calamités d'affilée sur le même toit : sans lui, un dieu
   * offensé rasait une ferme et rien d'autre.
   */
  derniereCibleColere: string | null
  /**
   * Ce que les dieux ont retiré, et jusqu'à quand. Regroupé en un objet plutôt
   * qu'éparpillé en huit champs : la surface de l'état compte.
   */
  malusDivins: {
    sagesseJusqua: number
    maladresseJusqua: number
    maladressePart: number
    toursJusqua: number
    toursPart: number
    paniqueJusqua: number
    paniquePart: number
    merFermeeJusqua: number
  }
  /**
   * Héros que l'héritage d'un règne précédent rend recrutables sans conditions :
   * on les a déjà connus, ils viennent sur un mot.
   */
  herosConnus: HeroId[]
  /**
   * Le défi de la semaine en cours, s'il y en a un. La graine est partagée : tout
   * le monde a la même Troade, donc des scores comparables.
   */
  defi: { graine: number; numero: number; contraintes: string[] } | null
  /** éclaireurs en mission - ils rentrent, ou ne rentrent pas */
  espions: MissionEspion[]
  /** découvertes acquises, par id */
  technos: string[]
  /** recherche en cours - une seule à la fois, c'est un arbitrage */
  recherche: { id: string; finAt: number } | null
  /**
   * La merveille du règne. Une SEULE par partie : c'est le choix qui définit un
   * règne, et il ne se reprend pas.
   */
  merveille: { id: string; finAt: number; faite: boolean } | null
  /** cours des marchandises, en lingots la charretée - ils dérivent lentement */
  cours: Cours
  /** convois en route vers la Troade */
  caravanes: Caravane[]
  /**
   * La flotte du règne : les coques à flot et les quilles en cale.
   *
   * AUCUNE COQUE NE PORTE D'ÉCHÉANCE - elle est retenue par une RÉFÉRENCE (l'id du
   * convoi qu'elle escorte, la colonne qui l'a emportée) et se libère quand l'objet
   * référencé se résout. Ce n'est pas une élégance : un `libreA` en millisecondes
   * aurait dû être reculé à la main dans le bloc de vitesse du tick (sans quoi une
   * escorte durerait huit fois trop longtemps à ×8) et il aurait survécu tel quel à
   * huit heures d'absence. Seul `chantiers[].finAt` est une échéance, et elle est
   * reculée dans le même bloc que les `busyUntil` des bâtiments.
   *
   * `retenue.par` est une chaîne ouverte : le blocus et la colonie, écrits en
   * parallèle, retiendront leurs coques sous leur propre nom et les rendront
   * eux-mêmes. La seule question qu'un système en aval doit poser est
   * `nbLibres(s.flotte, 'nef')` - non pas « combien en ai-je » mais « combien
   * puis-je encore engager ».
   */
  flotte: EtatFlotte
  /** reliques rapportées de Troade */
  reliques: string[]
  /** celles qui occupent une niche du temple - les seules qui agissent */
  reliquesExposees: string[]
  /** dernière réponse d'oracle, pour le panneau (runtime) */
  oracleReponse: { question: OracleId; lignes: string[]; at: number } | null
  /**
   * Meilleur nombre de vagues tenues, tous sièges confondus. Il vit à la racine
   * et NON dans `siege` : un record qui mourrait avec la cité ne serait pas un
   * record.
   */
  recordSiege: number
  /**
   * Grâces achetées dans l'arbre de faveur, par id. Elles sont ACQUISES : le prix
   * a été versé en points de relation, la relation peut retomber, le don reste.
   */
  graces: string[]
  /**
   * Le plan de défense : posture de la ligne, façon de tirer, et le pan de
   * l'enceinte que tient chaque type d'unité - réglés en temps de PAIX. Chaque
   * bataille l'adopte à son ouverture ; ses ordres en sont une copie.
   */
  planDefense: PlanDefense
  /**
   * L'hécatombe de la saison, s'il en brûle une. Elle ne porte AUCUNE échéance en
   * millisecondes, seulement l'index de sa saison : c'est ce qui la rend immune
   * au bloc de vitesse du tick comme au rattrapage de huit heures hors ligne -
   * elle expire d'elle-même quand la saison tourne, sans une ligne de code.
   */
  hecatombe: EtatHecatombe | null
  /**
   * LA LIGNE POSTÉE DEVANT UNE PLACE FORTE - un blocus à la fois.
   *
   * Il vit à côté de `s.expedition` sans jamais en être un, et c'est ce qui le
   * rend possible : `expedition` est un état RUNTIME que `init()` remet à `null`,
   * qui force la vitesse à ×1 et qui demande le joueur devant l'écran. Un blocus
   * dure des journées de jeu - quarante minutes réelles - il n'aurait donc pas
   * survécu au premier rechargement de la page, et aurait interdit l'accéléré tout
   * du long.
   *
   * Il ne porte AUCUNE échéance en millisecondes : seulement `jours`, un compteur
   * de journées tenues qu'incrémente le crochet quotidien. Rien à reculer dans le
   * bloc de vitesse du tick, et rien qui survive intact à huit heures d'absence -
   * c'est le patron de l'hécatombe, transposé aux journées.
   */
  blocus: EtatBlocus | null
  /**
   * LA DYNASTIE. Le chef qui règne, ceux qui l'ont précédé, et la vacance si le
   * trône est vide. Le chef ne figure PAS dans `villageois` et ne compte pas dans
   * `pop` : `syncVillageois` recomplète cette liste à chaque battement en retirant
   * « d'abord les oisifs », et elle aurait effacé le chef sans un mot. Couronner
   * un héritier retire donc bien un habitant du village - c'est le prix, et c'est
   * voulu : on choisit quel métier on accepte de perdre.
   */
  dynastie: Dynastie
  /**
   * LES COLONIES. UN SEUL CHAMP, et huit propriétés par colonie - tout le reste se
   * déduit (le nombre de colons EST `metiers.length`, la date du prochain convoi
   * sort de `dernierConvoi + site.journees`, le nom et la distance sortent de
   * `SITES_PAR_ID`). C'était le risque numéro un de ce chantier : un second village
   * jouable aurait doublé la surface d'état du jeu pour zéro décision nouvelle.
   *
   * Aucune propriété n'est une échéance en millisecondes : `fondeeLe` et
   * `dernierConvoi` sont des NUMÉROS DE JOURNÉE sur l'horloge de `jourDe(s)`, que le
   * bloc de vitesse du tick accélère déjà par `createdAt`. Rien à décaler, et rien
   * qui survive à huit heures d'absence en faisant rentrer vingt cargaisons.
   */
  colonies: Colonie[]
  /*
   * ═══════════ LE DUEL ═══════════
   *
   * Sept champs, et pas une échéance en millisecondes : `dernierRaid` est un NUMÉRO
   * DE JOURNÉE sur l'horloge de `jourDe(s)`, que le bloc de vitesse du tick fait
   * déjà courir (piège 2). Les quatre listes sont BORNÉES par `duel.ts` lui-même -
   * six cartes émises, douze cartes frappées, vingt-quatre rapports vus, trois
   * vengeances - parce qu'une liste qui enfle est une sauvegarde qui casse.
   *
   * Et RIEN ici ne s'y résout tout seul : aucun crochet quotidien ne le lit, aucune
   * vengeance n'expire. Huit heures d'absence avancent le calendrier de soixante
   * journées ; un joueur qui revient de son déjeuner doit retrouver ses vengeances
   * intactes, faute de quoi il aurait perdu quelque chose sans l'avoir décidé
   * (piège 4).
   */
  duel: EtatDuel

  // runtime (non sauvegardé)
  /**
   * LA FIÈVRE EN COURS - ou la MÉMOIRE de la dernière, quand `finLe` est posé.
   * Aucune échéance en millisecondes, seulement des index de journée : le bloc
   * de vitesse du tick n'a donc rien à reculer, et huit heures hors ligne ne
   * peuvent pas lui faire expédier soixante journées de contagion. Le souvenir
   * SERT : il donne au village un répit de huit journées après l'épreuve, sans
   * quoi un convoi rentré le lendemain rallumerait la même fièvre.
   */
  epidemie: EtatEpidemie | null
  /**
   * Le lazaret, 0 à 3. À la racine et non dans `buildings`, comme `tours` et
   * `defenses` : ce n'est pas un atelier à postes, et l'ajouter à `BuildingId`
   * aurait obligé à lui inventer une ligne dans POSTES, PROD, STRUCTURE et dans
   * l'art de la carte pour trois lits de branches. Il donne des LITS - trois,
   * six, dix - toujours moins que de malades : un lazaret qui suffirait à tous
   * supprimerait le triage, qui est la seule décision que ce système apporte.
   */
  lazaret: number

  // runtime (non sauvegardé)
  /** missions déjà signalées « prêtes » (toast unique) */
  missionsNotifiees: string[]
  battle: BattleState | null
  /** renforts alliés engagés dans la bataille en cours : ils tombent avant les vôtres */
  renfortsEngages: Record<UnitId, number> | null
  expedition: ExpeditionEnCours | null
  battleReport: Report | null
  /** salve de victoire à jouer par-dessus la scène (runtime, éphémère) */
  victoire: { at: number; type: 'defense' | 'expedition'; etoiles: number; detail: string } | null
  offlineSummary: ResumeAbsence | null
  toasts: Toast[]
  selected: BuildingId | null
  panel:
    | 'pantheon'
    | 'journal'
    | 'aide'
    | 'expeditions'
    | 'heros'
    | 'hauts-faits'
    | 'missions'
    | 'campagne'
    | 'sauvegardes'
    | 'annales'
    | 'oracles'
    | 'reliques'
    | 'commerce'
    | 'technologies'
    | 'merveilles'
    | 'espions'
    | 'heritage'
    | 'defi'
    | 'plandefense'
    | 'hecatombe'
    | 'blocus'
    | 'flotte'
    | 'lazaret'
    | 'colonies'
    | 'duel'
    | null
  /**
   * Recensement des habitants ouvert. C'est de l'affichage pur, mais il vit
   * dans le store et non dans le HUD : le tutoriel doit pouvoir le refermer
   * entre deux étapes, sinon il reste en travers de la cible suivante.
   */
  popOuvert: boolean

  // actions
  init: () => void
  tick: () => void
  upgrade: (b: BuildingId) => void
  recruter: (u: UnitId, n: number) => void
  reparerRemparts: () => void
  construireTour: () => void
  /** bâtit un des cinq ouvrages de l'intérieur */
  construireDefense: (id: DefenseId) => void
  /** consulte un oracle : il ne facture jamais du vide */
  /** envoie un éclaireur : un villageois, ou un homme de métier qu'on paie */
  envoyerEspion: (mission: CibleEspion, villageois: string | null, villageId?: string) => void
  /** met le conseil à l'étude d'une découverte - une seule à la fois */
  chercher: (id: string) => void
  /** ouvre le grand chantier du règne - une seule merveille par partie */
  batirMerveille: (id: string) => void
  /** vend des charretées au comptoir, au cours du jour */
  vendre: (res: ResourceId, lots: number) => void
  acheter: (res: ResourceId, lots: number) => void
  /**
   * Lève un convoi vers une place forte : meilleur prix, mais du temps et du
   * risque. `escorte` est le nombre de pentécontères qu'on lui donne - il est borné
   * par ce qui est réellement au mouillage, et il entre dans le risque FIGÉ au
   * départ, parce que c'est ce risque-là qu'on a montré au joueur avant qu'il
   * charge.
   */
  envoyerCaravane: (villageId: string, res: ResourceId, lots: number, escorte?: number) => void
  /** met une quille en cale au port : la coque n'existe qu'à l'échéance du chantier */
  batirNavire: (type: TypeNavire) => void
  /** dépèce une coque au mouillage : deux cinquièmes du bois, et la place au port */
  desarmerNavire: (id: string) => void
  poserQuestion: (q: OracleId, cible?: string | null) => void
  exposerRelique: (id: string) => void
  retirerRelique: (id: string) => void
  affecter: (villageoisId: string, poste: BuildingId | null) => void
  /** pourvoit d'un coup tous les postes libres avec les villageois oisifs */
  echanger: (donner: ResourceId, recevoir: ResourceId) => void
  sacrifier: (g: GodId) => void
  benir: (g: GodId) => void
  /** verser des points de relation contre une grâce permanente */
  acquerirGrace: (id: string) => void
  /**
   * Offrir l'hécatombe à un Olympien : cent bêtes, et la saison entière engagée.
   * Une seule par saison, et jamais dans son dernier cinquième - offrir trop tard
   * serait perdre le prix, et le refus enseigne la règle au lieu de la punir.
   */
  offrirHecatombe: (dieu: GodId) => void
  /**
   * Poster une ligne devant une place forte. Les hommes QUITTENT la garnison : ils
   * ne défendront pas le village, et c'est le prix du système.
   */
  ouvrirBlocus: (villageId: string, postes: Partial<Record<UnitId, number>>) => void
  /** couper l'eau, brûler les moissons, miner le mur - chacun une fois, tout le siège */
  ordonnerTravail: (id: TravailId) => void
  /** la place a offert de se rendre : on encaisse la rançon et on la laisse debout */
  accepterReddition: () => void
  /** on renonce. Les hommes rentrent les mains vides, et le village le voit. */
  leverBlocus: () => void
  /** on n'attend plus : la ligne devient une colonne, par le moteur d'expédition */
  donnerAssautBlocus: () => void
  /**
   * Couronner un héritier. Il quitte le village pour le sceptre : un bras de
   * moins, et son métier avec lui. C'est l'arbitrage du panneau, pas un détail.
   */
  couronner: (villageoisId: string) => void
  /** donner au chef son nom et son visage : aucun effet sur les règles */
  faconnerChef: (nom: string, allure: Allure) => void
  /**
   * Fonder une colonie : des habitants qui partent POUR DE BON avec leurs métiers,
   * une nef retenue à vie, et des soldats laissés sur place qui ne défendent plus
   * vos murs. Le geste le plus lourd du règne après la merveille.
   */
  fonderColonie: (siteId: string, vocation: VocationId, villageoisIds: string[], garnison: number) => void
  /** changer ce à quoi elle se consacre - payé en loyauté, et en convoi perdu */
  reorienterColonie: (siteId: string, vocation: VocationId) => void
  /** détacher des soldats pour tenir sa palissade : ils ne reviennent pas */
  renforcerColonie: (siteId: string, soldats: number) => void
  /** répondre à l'appel : du grain, du bronze, ou des hommes selon l'épreuve */
  secourirColonie: (siteId: string) => void
  /** la lâcher : la garnison rembarque, les colons restent là-bas */
  abandonnerColonie: (siteId: string) => void
  /** changer la posture de la ligne ou la façon de tirer, pendant la bataille */
  /** ouvrir ou agrandir le lazaret - trois, six, puis dix lits */
  batirLazaret: () => void
  /**
   * Coucher un malade au lazaret, ou le renvoyer à son poste. C'est LA décision
   * du système : couché il ne rend plus rien et mange six mesures par journée,
   * mais il vit quatre fois plus souvent et ne contamine plus personne.
   */
  aliter: (villageoisId: string, oui: boolean) => void
  /** ouvre une fièvre par une des quatre portes - refusée si une autre brûle */
  declencherFievre: (souche: SoucheId) => void
  /** résout UNE journée de fièvre (le crochet quotidien passe par le même chemin) */
  resoudreFievre: (jour: number) => void
  /** changer la posture de la ligne ou la façon de tirer, pendant la bataille */
  donnerOrdre: (quoi: 'ligne' | 'tir', valeur: OrdreLigne | OrdreTir) => void
  /** affecter un type d'unité à un secteur de l'enceinte (null = au plus pressé) */
  assignerSecteur: (u: UnitId, secteur: number | null) => void
  /** régler le plan de défense - en temps de paix seulement */
  reglerPlanDefense: (plan: PlanDefense) => void
  /** porter un présent à une place forte : cela rachète une rancune */
  offrirPresent: (villageId: string) => void
  /** acheter une alliance à qui vous voit déjà d'un bon œil */
  proposerPacte: (villageId: string) => void
  /** donner un habitant en mariage : une alliance que rien ne dénoue */
  scellerMariage: (villageId: string, villageoisId: string) => void
  recruterHeros: (h: HeroId) => void
  capaciteHeros: (h: HeroId) => void
  choisirArc: (i: number) => void
  fermerArc: () => void
  choisirEvenement: (i: number) => void
  fermerEvenement: () => void
  lancerMaintenant: () => void
  lancerExpedition: (villageId: string, troupes: Record<UnitId, number>, intention?: Intention) => void
  /**
   * Publie la carte de défense de la cité et la retient. Rend la carte : c'est
   * `encoderCarte` (cartes.ts) qui en fait un code collable - le store ne connaît
   * pas le codec, et le codec ne connaît pas le store.
   */
  publierCarte: () => CarteDefense
  /**
   * Frappe la carte d'un autre joueur. Rend le RAPPORT à lui renvoyer, ou `null` si
   * le geste a été refusé (le motif est alors passé en toast). Le combat se tranche
   * hors écran, au pas fixe : c'est la seule façon qu'il soit reproductible chez lui.
   */
  lancerRaidDuel: (carte: unknown, colonne: Partial<Record<UnitId, number>>, pans: PanId[]) => RapportRaid | null
  /** Juge le rapport d'un adversaire en rejouant l'assaut, et l'applique s'il tient */
  appliquerRapport: (rapport: unknown) => boolean
  /** Renonce à une vengeance sans la prendre */
  oublierRevanche: (ref: string) => void
  ignorerSecours: () => void
  abdiquer: () => void
  fermerFin: () => void
  demarrerTutoriel: () => void
  etapeTutoSuivante: () => void
  arreterTutoriel: () => void
  retraiteExpedition: () => void
  fermerExpedition: () => void
  attaqueTest: () => void
  setVitesse: (v: number) => void
  reclamerMission: (id: string) => void
  /** conduit le joueur là où la mission se joue : bâtiment, recensement, panneau */
  allerAMission: (id: string) => void
  /** choisit le mode de jeu au premier lancement */
  choisirMode: (m: ModeJeu) => void
  /** le prologue est lu : le compte à rebours du premier assaut démarre */
  commencerActe: () => void
  /** l'épilogue est lu : on enchaîne sur l'acte suivant, ou l'on clôt la campagne */
  acteSuivant: () => void
  /** reprendre l'acte perdu depuis son premier matin */
  rejouerActe: () => void
  /** range la partie en cours et ouvre celle d'un autre emplacement */
  changerEmplacement: (i: number) => void
  select: (b: BuildingId | null) => void
  openPanel: (p: GameState['panel']) => void
  ouvrirRecensement: (v: boolean) => void
  fermerOffline: () => void
  fermerBattleReport: () => void
  fermerVictoire: () => void
  save: () => void
  reset: () => void
}

// ── Helpers purs (exportés pour l'UI) ────────────────────────────────────────
export function stockageMax(s: Pick<GameState, 'buildings'>): number {
  return STOCKAGE[s.buildings.agora.level] ?? STOCKAGE[1]
}
export function popCap(s: Pick<GameState, 'buildings'>): number {
  return POP_CAP[s.buildings.maisons.level]
}
export function armeeTotale(army: Record<UnitId, number>): number {
  return UNIT_IDS.reduce((a, u) => a + army[u], 0)
}
export function multMorale(morale: number): number {
  return 0.5 + (morale / 100) * 0.75
}

// ── Postes de travail ────────────────────────────────────────────────────────
/** nombre de postes offerts par un bâtiment à son niveau actuel */
export function postesTotal(s: Pick<GameState, 'buildings'>, b: BuildingId): number {
  return POSTES[b]?.[s.buildings[b].level] ?? 0
}
/** villageois actuellement au travail dans ce bâtiment */
export function postesPourvus(s: Pick<GameState, 'villageois'>, b: BuildingId): number {
  return s.villageois.filter((v) => v.poste === b).length
}
/**
 * Rendement d'un bâtiment (0…1). Ce n'est plus un simple compte de têtes :
 * chaque villageois vaut 1 à SON métier, et RENDEMENT_HORS_METIER ailleurs.
 * Une carrière tenue par deux paysans tourne donc moins bien qu'une carrière
 * tenue par deux tailleurs de pierre - c'est tout l'intérêt d'affecter soi-même.
 */
export function rendement(
  s: Pick<GameState, 'buildings' | 'villageois'> & Partial<Pick<GameState, 'lastSeen' | 'createdAt'>>,
  b: BuildingId,
): number {
  const total = postesTotal(s, b)
  if (total <= 0) return 0
  /*
   * L'âge compte désormais autant que le métier : un enfant aide sans remplacer,
   * un ancien a tout appris mais n'a plus les bras. Sans calendrier sous la main
   * (un test, un instantané), on lit tout le monde comme adulte plutôt que de
   * renvoyer un rendement faux.
   */
  const jour =
    s.lastSeen !== undefined && s.createdAt !== undefined
      ? jourDe({ lastSeen: s.lastSeen, createdAt: s.createdAt })
      : 9999
  const force = s.villageois.filter((v) => v.poste === b).reduce((a, v) => a + efficaciteDe(v, jour), 0)
  return Math.min(1, force / total)
}
/** villageois de ce métier qui ne sont affectés nulle part - les meilleurs candidats */
export function candidatsPour(s: Pick<GameState, 'villageois'> & Partial<Pick<GameState, 'lastSeen' | 'createdAt'>>, b: BuildingId): Villageois[] {
  const jour = s.lastSeen !== undefined && s.createdAt !== undefined ? jourDe({ lastSeen: s.lastSeen, createdAt: s.createdAt }) : 9999
  // les adultes avant les enfants, et parmi eux le bon métier avant les bonnes volontés
  const rang = (v: Villageois) => Number(estAdulte(v, jour)) * 2 + Number(v.metier === b)
  return s.villageois.filter((v) => v.poste === null).sort((x, y) => rang(y) - rang(x))
}
/** villageois sans emploi - ceux qu'on peut enrôler ou affecter */
export function oisifs(s: Pick<GameState, 'villageois'>): Villageois[] {
  return s.villageois.filter((v) => v.poste === null)
}
/** ceux que la caserne peut lever : sans emploi, et en âge de porter les armes */
export function enrolables(s: Pick<GameState, 'villageois' | 'lastSeen' | 'createdAt'>): Villageois[] {
  const jour = jourDe(s)
  return s.villageois.filter((v) => v.poste === null && estAdulte(v, jour))
}
/** bâtiments qui offrent des postes (dans l'ordre de la carte) */
export const BATIMENTS_A_POSTES = BUILDING_IDS.filter((b) => POSTES[b] !== undefined)

/** nom du métier de naissance d'un villageois */
export function metierDe(v: Villageois): string {
  return METIERS[v.metier] ?? BUILDINGS[v.metier].nom
}

/**
 * Ce que ce villageois rend à son poste : plein à son métier, moins ailleurs -
 * et le tout pondéré par son ÂGE. Un enfant aide sans remplacer, un ancien a
 * tout appris mais n'a plus les bras. C'est ce qui fait de la pyramide des âges
 * une donnée du village, et non un ornement d'état civil.
 */
export function efficaciteDe(v: Villageois, jour = 9999): number {
  if (v.poste === null) return 0
  /*
   * ET LA FIÈVRE, en dernier facteur. Un alité rend ZÉRO (il est couché derrière
   * une palissade de branches, et son poste l'attend - `postesPourvus` le compte
   * toujours, on ne peut pas le remplacer), un fiévreux debout rend 35 % : il se
   * traîne au sillon sans tenir la journée.
   *
   * Sans ce facteur, une fièvre qui ne tue pas ne coûterait RIEN, et le meilleur
   * jeu serait de ne rien faire - ni lazaret, ni triage, ni médecine.
   */
  return (
    (v.poste === v.metier ? 1 : RENDEMENT_HORS_METIER) * rendementAge(ageDe(v, jour)) * efficaciteMalade(v)
  )
}

/**
 * Réaligne la liste des villageois sur `pop` (source de vérité numérique
 * utilisée par les événements, les missions et le recrutement).
 * Idempotent : appelé à chaque tick, il ne fait rien si tout concorde.
 */
function syncVillageois(s: GameState): void {
  const jour = jourDe(s)
  while (s.villageois.length < s.pop) {
    const utilises = new Set(s.villageois.map((v) => v.nom))
    const libres = NOMS_VILLAGEOIS.filter((n) => !utilises.has(n))
    const nom = libres.length > 0 ? libres[Math.floor(Math.random() * libres.length)] : `Habitant ${s.villageois.length + 1}`
    /*
     * Chacun naît avec un métier - et la fournée de départ est écrite d'avance :
     * un homme de chaque métier, plus un second paysan. Ensuite, chaque naissance
     * comble le plus grand manque. Le tirage purement aléatoire donnait des
     * villages à quatre paysans sans un seul prêtre : la faveur ne montait pas
     * et le joueur n'y pouvait rien.
     */
    const i = s.villageois.length
    const manquant = metierManquant(s.villageois.map((v) => v.metier))
    if (i < METIERS_DEPART.length) {
      /*
       * Les fondateurs. Tous adultes - un village qui naîtrait avec quatre
       * nourrissons serait injouable - et d'âges échelonnés, pour qu'ils ne
       * meurent pas tous le même jour trois heures plus tard.
       */
      s.villageois.push({
        id: uid('v'),
        nom,
        poste: null,
        metier: METIERS_DEPART[i],
        neLe: jour - (10 + i * 2.5),
        lignee: ligneeLibre(
          s.villageois.map((v) => v.lignee ?? ''),
          Math.random(),
        ),
      })
      continue
    }
    /*
     * Ensuite, deux façons de gagner un habitant, et elles ne se valent pas :
     *
     *  · un FOYER a un enfant. L'enfant porte la maison de son parent, apprend le
     *    métier de son père ou de sa mère, et met huit journées à devenir utile ;
     *  · à défaut de foyer, ou quand le village compte déjà son quart d'enfants,
     *    quelqu'un ARRIVE de la côte, adulte et avec le métier qui manque. C'est
     *    plus commode, mais on ne le choisit pas.
     *
     * Marier son forgeron, c'est donc se donner des forgerons. Le laisser mourir
     * célibataire, c'est perdre la forge avec lui.
     */
    const foyers = peutNaitre(s.villageois, jour) ? foyersFeconds(s.villageois, jour) : []
    const foyer = foyers.length > 0 ? foyers[Math.floor(Math.random() * foyers.length)] : null
    const conjoint = foyer ? s.villageois.find((v) => v.id === foyer.conjoint) : undefined
    if (foyer && conjoint) {
      s.villageois.push({
        id: uid('v'),
        nom,
        poste: null,
        metier: metierTransmis(foyer.metier, conjoint.metier, manquant, Math.random()),
        neLe: jour,
        lignee: foyer.lignee,
        parents: [foyer.nom, conjoint.nom],
      })
      pushToast(s, '👶', `${nom} naît chez les ${foyer.lignee} - ${foyer.nom} et ${conjoint.nom}.`)
    } else {
      s.villageois.push({
        id: uid('v'),
        nom,
        poste: null,
        metier: manquant,
        // un nouveau venu a déjà vécu : il arrive adulte, avec son métier appris
        neLe: jour - (9 + Math.random() * 8),
        lignee: ligneeLibre(
          s.villageois.map((v) => v.lignee ?? ''),
          Math.random(),
        ),
      })
    }
  }
  while (s.villageois.length > s.pop) {
    // on retire d'abord les oisifs : un artisan ne disparaît qu'en dernier
    const i = s.villageois.findIndex((v) => v.poste === null)
    const [parti] = s.villageois.splice(i >= 0 ? i : s.villageois.length - 1, 1)
    if (parti) veuvage(s, parti)
  }
  // les adultes sont tombés : les aînés n'attendent pas leurs seize ans pour les remplacer
  const aines = ainesAppeles(s.villageois, jour)
  for (const v of aines) v.neLe = jour - AGE_ADULTE / ANS_PAR_JOUR
  if (aines.length > 0) {
    const n = aines.length
    pushToast(s, '👥', n === 1 ? `Le village manque de bras : ${aines[0].nom} prend sa place d’adulte.` : `Le village manque de bras : ${n} jeunes prennent leur place d’adultes.`)
  }
  // un poste supprimé par une rétrogradation libère son occupant ; un édifice que l'on relève
  // garde les siens, qui attendent sur les décombres (voir `encaisserBatiments`)
  for (const v of s.villageois) {
    if (v.poste && s.buildings[v.poste].niveauAvant === undefined && postesPourvus(s, v.poste) > postesTotal(s, v.poste)) {
      const trop = postesPourvus(s, v.poste) - postesTotal(s, v.poste)
      if (trop > 0) v.poste = null
    }
  }
}

/** son conjoint le pleure et redevient libre - un veuf peut se remarier */
function veuvage(s: GameState, parti: Villageois): void {
  if (!parti.conjoint) return
  const reste = s.villageois.find((v) => v.id === parti.conjoint)
  if (reste) delete reste.conjoint
}

/*
 * Les hommes qu'on laisse dans une colonie, ou qu'on lui envoie. On prend les plus
 * faciles à remplacer d'abord au lieu du tirage au sort de `retirerSoldats` : ce
 * tirage convient à une DÉSERTION, pas à un ordre qu'on donne. Perdre au hasard un
 * hoplite payé trente-cinq lingots quand on voulait détacher trois lanciers, ce
 * n'est pas une décision, c'est une taxe. Les engins (bélier, char) ne partent
 * jamais : ils servent à percer une muraille, pas à tenir une palissade.
 */
const ORDRE_DETACHEMENT: UnitId[] = ['lancier', 'frondeur', 'peltaste', 'archer', 'hoplite']
function detacherSoldats(s: GameState, n: number): number {
  const veut = Math.max(0, Math.round(n))
  let pris = 0
  for (const u of ORDRE_DETACHEMENT) {
    while (pris < veut && s.army[u] > 0) {
      s.army[u]--
      pris++
    }
  }
  return pris
}

/**
 * CE QUE LA JOURNÉE FAIT AUX COLONIES.
 *
 * Appelé par le MÊME crochet quotidien que `vieDesFamilles`, et c'est tout l'enjeu :
 * ce crochet ne rattrape JAMAIS plus d'une journée. Une absence de huit heures
 * avance le calendrier de soixante journées ; elle ne fait donc rentrer qu'UN
 * convoi, ne consomme qu'UNE journée de sursis, et ne peut pas emporter une colonie
 * que le joueur n'a pas vue appeler. C'est la leçon des successions - ce qui se
 * décide ne se résout pas tout seul pendant l'absence - transposée à un flux.
 *
 * L'ordre des quatre gestes n'est pas indifférent :
 *  1. le convoi rentre AVANT que la loyauté ne bouge : la cargaison est celle que
 *     le panneau annonçait hier, pas une autre ;
 *  2. la loyauté évolue ensuite, et c'est elle qui pourra ouvrir la sécession ;
 *  3. l'épreuve en cours consomme son sursis, et se dénoue s'il est épuisé ;
 *  4. une épreuve nouvelle ne se tire que sur une colonie qui n'en porte pas.
 */
function vieDesColonies(s: GameState, jour: number): void {
  if (!s.colonies || s.colonies.length === 0) return
  const hiver = s.saison === 'hiver'
  for (const c of [...s.colonies]) {
    const site = SITES_PAR_ID[c.site]
    if (!site) continue

    // ── 1. le convoi. UNE cargaison, de taille NOMINALE ──
    if (convoiPret(c, jour)) {
      const { res, n } = cargaison(c)
      c.dernierConvoi = jour
      s.resources[res] = clampRes(s, res, s.resources[res] + n)
      noter(s, 'convoisColonies')
      pushToast(s, site.emoji, `Convoi de ${site.nom} : ${resumeCargaison(res, n)}.`)
    }

    // ── 2. la loyauté ──
    c.loyaute = loyauteApres(c)

    // ── 3. l'épreuve en cours ──
    if (c.epreuve) {
      c.epreuve.sursis -= 1
      if (c.epreuve.sursis <= 0) {
        const out = issueEpreuve(c)
        if (out.perdue) {
          s.colonies = s.colonies.filter((x) => x.site !== c.site)
          noter(s, 'coloniesPerdues')
          pushToast(s, '💔', `${site.nom} n’est plus à vous.`)
          pushReport(s, '💔', `${site.nom} est perdue`, out.recit)
        } else {
          c.metiers = out.metiers
          c.loyaute = out.loyaute
          c.epreuve = null
          noter(s, 'coloniesPillees')
          pushToast(s, EPREUVES.raid.emoji, `${site.nom} a été pillée.`)
          pushReport(s, EPREUVES.raid.emoji, `${site.nom} pillée`, out.recit)
        }
      }
      continue
    }

    // ── 4. une épreuve nouvelle ──
    const quoi = tirerEpreuve(c, { hiver, menace: s.threat }, Math.random(), Math.random())
    if (!quoi) continue
    if (quoi === 'raid' && raidRepousse(c)) {
      /*
       * La garnison a fait son office, et l'on n'ouvre AUCUNE épreuve : c'est
       * exactement ce que le joueur a acheté en laissant des soldats là-bas. Un
       * homme y reste - une palissade tenue n'est pas une palissade gratuite - et
       * la colonie s'attache à qui la couvre.
       */
      c.garnison = Math.max(0, c.garnison - 1)
      c.loyaute = Math.min(100, c.loyaute + 2)
      pushReport(s, '🛡️', `Raid repoussé à ${site.nom}`, [
        'Une bande est venue compter les défenseurs, en a trouvé assez, et s’est retirée avant l’aube.',
        `Un homme y est resté : la garnison tombe à ${c.garnison} sur ${garnisonRequise(c)}.`,
        'Les colons ont vu que le sceptre les couvrait. Ils s’en souviendront.',
      ])
      continue
    }
    const def = EPREUVES[quoi]
    c.epreuve = { id: quoi, sursis: SURSIS_SECOURS }
    pushToast(s, def.emoji, `${site.nom} : ${def.nom.toLowerCase()} !`)
    pushReport(s, def.emoji, `${site.nom} appelle - ${def.nom}`, [
      def.recit,
      def.demande,
      `Vous avez ${SURSIS_SECOURS} journées. Passé ce délai, ${def.fatale ? 'la colonie est perdue' : 'la palissade tombera'}.`,
    ])
  }
}

/**
 * Ce que le calendrier fait aux familles, une fois par journée de jeu : on marie
 * ceux qui peuvent l'être, et l'on enterre ceux que l'âge emporte.
 *
 * Le mariage n'est pas décoratif - sans foyer, un village ne fait pas d'enfants
 * et ne peut compter que sur des arrivants dont il ne choisit pas le métier.
 */
function vieDesFamilles(s: GameState, jour: number): void {
  /*
   * Les rancunes s'émoussent. Sans cela, un seul raid de la première heure
   * condamnerait le règne entier à la haine de la Troade : on veut que piller
   * coûte, pas que ce soit sans retour.
   */
  for (const v of VILLAGES_CIBLES) {
    const r = relationVillage(s, v.id)
    if (r < 0) s.relations[v.id] = borner(Math.min(0, r + PARDON_PAR_JOUR))
  }
  verifierAlliances(s, s.lastSeen)

  // ── on marie, deux foyers par journée au plus : une noce reste un événement ──
  for (let n = 0; n < 2; n++) {
    const parti = trouverParti(s.villageois, jour)
    if (!parti) break
    const [a, b] = parti
    a.conjoint = b.id
    b.conjoint = a.id
    // la femme entre dans la maison de l'époux : une seule lignée par foyer
    b.lignee = a.lignee
    pushToast(s, '💍', `${a.nom} et ${b.nom} font foyer chez les ${a.lignee}.`)
    noter(s, 'mariages')
  }

  // ── puis l'âge emporte les siens ──
  for (const v of [...s.villageois]) {
    const age = ageDe(v, jour)
    if (Math.random() >= risqueDeMort(age)) continue
    s.villageois = s.villageois.filter((x) => x.id !== v.id)
    s.pop = Math.max(0, s.pop - 1)
    veuvage(s, v)
    noter(s, 'anciensEnterres')
    pushReport(s, '⚱️', `${v.nom} des ${v.lignee ?? 'sans maison'} s’est éteint`, [
      `${v.nom} est mort à ${age} ans, ${v.poste ? `à son poste (${BUILDINGS[v.poste].nom})` : 'sans emploi'}.`,
      `Son métier - ${METIERS[v.metier] ?? BUILDINGS[v.metier].nom} - ne se transmet plus que par ses enfants.`,
    ])
  }

  /*
   * ── ET LE CHEF, comme tout le monde ──
   *
   * Il meurt dans le même crochet quotidien que ses sujets, et sur la même
   * horloge : c'est ce qui garantit qu'un règne voit passer trois générations sans
   * qu'aucun compteur ne tourne. Sa mort n'intronise PERSONNE - elle ouvre une
   * vacance. Le successeur est un choix, et ce choix attend le joueur : après huit
   * heures d'absence le calendrier a avancé de soixante journées, soit cent vingt
   * ans, et le chef est forcément mort. S'il fallait couronner sur-le-champ, on se
   * réveillerait devant un inconnu sur le trône.
   */
  const chef = s.dynastie?.chef
  if (chef && Math.random() < risqueDuChef(chef, jour)) {
    const age = ageDuChef(chef, jour)
    s.dynastie.passes.push({ nom: chef.nom, lignee: chef.lignee, jours: Math.max(1, jour - chef.depuis), mortA: age })
    // la mémoire est bornée : une liste sauvegardée ne doit pas pouvoir enfler
    if (s.dynastie.passes.length > MEMOIRE_MAX) s.dynastie.passes.splice(0, s.dynastie.passes.length - MEMOIRE_MAX)
    s.dynastie.chef = null
    s.dynastie.vacanceDepuis = jour
    noter(s, 'chefsEnterres')
    pushToast(s, '⚱️', `${chef.nom} des ${chef.lignee} est mort à ${age} ans. Le trône est vide.`)
    pushReport(s, '👑', `Mort de ${chef.nom} des ${chef.lignee}`, [
      `Il avait ${age} ans et régnait depuis ${Math.max(1, jour - chef.depuis)} journée(s).`,
      'Le village attend un héritier. Tant que le trône reste vide, l’ambiance se défait et les corvées se répartissent mal.',
      'Ouvrez le recensement pour choisir parmi les prétendants que les maisons présentent.',
    ])
  }
}
/**
 * L'hiver ferme la mer : plus une nef ne quitte le port. Sauf si l'Ébranleur du
 * sol a promis le contraire - « Mer ouverte » lève la saison morte du port.
 */
export function merFermee(s: Pick<GameState, 'saison'> & { graces?: string[] }): boolean {
  if (!SAISONS[s.saison].merFermee) return false
  return !bonusFaveurs(s).merOuverte
}

/** jour de jeu en cours (1 = jour de la fondation) */
export function jourDe(s: Pick<GameState, 'lastSeen' | 'createdAt'>): number {
  return Math.floor((s.lastSeen - s.createdAt) / DAY_MS) + 1
}

// ── LE DUEL ──────────────────────────────────────────────────────────────────
/**
 * L'instantané que publier une carte demande. UN SEUL composeur, et il est EXPORTÉ :
 * le panneau du duel montre exactement la place que l'adversaire attaquera. Deux
 * composeurs auraient fini par se contredire, et la contradiction se paierait au
 * pire endroit - la carte annoncerait un mur, l'assaut en trouverait un autre, et le
 * rapport HONNÊTE de l'adversaire serait refusé sans que personne comprenne.
 *
 * ⚠️ `murMax(s)` et non `WALL_HP[niveau]`. Six systèmes majorent l'enceinte - Hector,
 * les grâces, les reliques exposées, les technologies, la merveille, le chef - et ils
 * s'additionnent dans UNE parenthèse (piège 5). Publier la table nue aurait promis
 * une place bien plus tendre que celle qu'on croit tenir.
 */
export function snapCarteDuel(s: GameState): SnapCarte {
  const bh = bonusHeros(s)
  const chef = s.dynastie?.chef
  const niveaux: Partial<Record<BuildingId, number>> = {}
  for (const b of BUILDING_IDS) if (s.buildings[b].level > 0) niveaux[b] = s.buildings[b].level
  return {
    cite: chef ? `${chef.nom} des ${chef.lignee}` : 'Une cité sans chef',
    mur: s.buildings.remparts.level,
    murHp: murMax(s),
    tours: s.tours,
    redoute: s.buildings.redoute.level,
    garnison: { ...s.army },
    interieur: s.defenses,
    plan: s.planDefense,
    // ceux qui tiennent vraiment les murs : recrutés et vivants. Un héros qu'on rêve
    // d'avoir n'a pas à figurer sur une carte qui sert de cible.
    heros: HERO_IDS.filter((h) => s.heros?.[h]?.recrute && !s.heros[h].mort).map((h) => ({
      id: h,
      niveau: s.heros[h].niveau,
    })),
    /*
     * LES DEUX SOURCES PERMANENTES, ET SEULEMENT ELLES : les passifs de mêlée des
     * héros et le tempérament du chef. Le camp qui défend, chez lui, y ajoute
     * `bonusFaveurs(s).degatsPct` et `bonusHecatombe(...).degatsPct` (voir la ligne de
     * `bonusAtkJoueur` de la défense du village) - et on les LAISSE DEHORS exprès.
     * Une grâce dure quelques minutes, la ferveur d'une hécatombe s'éteint : gelées
     * dans une carte qui vivra des heures, elles auraient promis à l'attaquant un mur
     * qui rend des coups que le défenseur n'avait plus, sans que personne puisse le
     * vérifier. Une carte ne gèle que ce qui ne s'évapore pas.
     */
    atk: 1 + bh.degatsMeleePct + effetsChef(chef?.traits).degatsPct,
    reduc: 1 - bh.gardeDuCorpsPct,
    niveaux,
    resources: { ...s.resources },
    jour: jourDe(s),
  }
}

/** l'instantané que le juge du duel demande - un seul composeur, ici aussi */
export function snapDuel(s: GameState): SnapDuel {
  return {
    duel: s.duel ?? duelVide(),
    army: { ...s.army },
    grain: s.resources.grain,
    colonneDehors: s.expedition !== null,
    enBataille: s.battle !== null,
    assiege: s.mode === 'siege',
    jour: jourDe(s),
  }
}

// ── LA FIÈVRE ────────────────────────────────────────────────────────────────

/**
 * L'instantané que le module des épidémies demande. UN SEUL composeur, et il est
 * EXPORTÉ : le panneau du lazaret lit exactement ce que la résolution lit, donc
 * le pronostic affiché sur une fiche ne peut pas différer du tirage qui suivra.
 * Deux composeurs auraient fini par mentir au joueur - c'est déjà arrivé sur les
 * traits des héritiers, et il avait fallu regarder l'image pour s'en apercevoir.
 */
export function snapEpidemie(s: GameState): SnapEpidemie {
  return {
    jour: jourDe(s),
    saison: s.saison,
    pop: s.pop,
    popCap: popCap(s),
    grain: s.resources.grain,
    morale: s.morale,
    lazaret: s.lazaret ?? 0,
    medecine: effetsTechnos(s.technos).medecinePct,
    // un prêtre couché ne veille personne : on ne compte que ceux qui tiennent debout
    soigneurs: s.villageois.filter((v) => v.poste === 'temple' && !estMalade(v)).length,
    villageois: s.villageois,
    epidemie: s.epidemie ?? null,
  }
}

/**
 * Le poids de la fièvre sur l'ambiance : UN seul modificateur, réécrit à chaque
 * changement. On passe par `moraleMods` plutôt que d'inventer un facteur
 * « épidémie » : le canal existe, il est déjà reculé par le bloc de vitesse du
 * tick, et il porte tout seul l'épidémie dans la production, la menace et la
 * désertion. Un système qui s'ajoute à ce jeu n'invente pas son arithmétique.
 */
function majMoraleFievre(s: GameState): void {
  s.moraleMods = s.moraleMods.filter((m) => m.id !== ID_MORALE_FIEVRE)
  const nb = s.villageois.filter(estMalade).length
  if (nb === 0) return
  s.moraleMods.push({
    id: ID_MORALE_FIEVRE,
    label: 'La fièvre au village',
    delta: moraleFievre(nb),
    expiresAt: null,
  })
}

/**
 * LA FIÈVRE ENTRE. Rend `false` si la porte est fermée - une autre fièvre brûle,
 * ou le répit de huit journées court encore, ou il n'y a personne à prendre.
 *
 * `jourResolu` est posé au jour de l'entrée, et c'est la garantie centrale du
 * système : PERSONNE NE MEURT LE JOUR OÙ IL TOMBE MALADE. Le joueur a une
 * journée pleine - huit minutes réelles à ×1 - pour ouvrir le lazaret et trier.
 * Un système qui tue au tirage n'est pas un système, c'est un dé.
 */
/*
 * ⚠️ LA SIGNATURE A PERDU SON `now`, ET C'EST UN PIÈGE À NE PAS REFERMER.
 *
 * Elle s'écrivait `(s, souche, now, cas?)` et ne lisait jamais `now` : sous
 * `noUnusedParameters`, tsc l'a refusée. On a donc retiré le paramètre - mais les
 * CINQ appels continuaient de passer `now` en troisième position, où l'attendait
 * désormais `cas`. Un horodatage comme nombre de premiers malades : `Math.max(1,
 * 1.78e12)` visait mille sept cents milliards de fiévreux, et la fièvre couchait
 * TOUT le village d'un coup au lieu d'un seul homme.
 *
 * Ce que cela enseigne : `noUnusedParameters` ne protège que le paramètre qu'on
 * RETIRE, jamais les appels qu'on oublie de suivre - le compilateur voyait un
 * nombre passé à un paramètre nombre, et il avait raison. Le test qui l'a attrapé
 * comparait le nombre de malades à `SOUCHES.convoi.premiersCas` : c'est la seule
 * assertion du fichier qui pouvait le voir.
 */
function entrerFievre(s: GameState, souche: SoucheId, cas?: number): boolean {
  const jour = jourDe(s)
  if (!porteOuverte(s.epidemie, jour)) return false
  const pris = premiersCas(snapEpidemie(s), souche, Math.random, cas)
  if (pris.length === 0) return false
  for (const v of s.villageois) {
    if (pris.includes(v.id)) v.malade = { depuis: jour, alite: false }
  }
  s.epidemie = { souche, jourEntree: jour, jourResolu: jour, cas: pris.length, morts: 0, gueris: 0 }
  majMoraleFievre(s)
  const def = SOUCHES[souche]
  const noms = s.villageois
    .filter((v) => pris.includes(v.id))
    .map((v) => `${v.nom} (${METIERS[v.metier] ?? BUILDINGS[v.metier].nom})`)
    .join(', ')
  noter(s, 'epidemies')
  pushToast(s, def.emoji, `${def.nom} : ${noms} ne se lève${pris.length > 1 ? 'nt' : ''} plus.`)
  pushReport(s, def.emoji, def.nom, [
    ...def.recit,
    `${noms} : la fièvre les a pris.`,
    'Personne ne mourra aujourd’hui - vous avez la journée entière pour trier. Un lit au lazaret sauve un homme ET retire un contagieux ; un fiévreux laissé debout ne rend qu’un tiers à son poste et contamine ses voisins chaque journée.',
    def.lecon,
  ])
  return true
}

/**
 * UNE JOURNÉE DE FIÈVRE APPLIQUÉE À L'ÉTAT. Les deux gestes de chaque mort sont
 * ici, et nulle part ailleurs.
 */
function appliquerFievre(s: GameState, issue: IssueJournee, jour: number, now: number): void {
  const e = s.epidemie
  if (!e) return
  // le bouillon d'abord : sans grain, `soinDe` rendait déjà zéro - les lits ne
  // soignent plus, mais ils mangent tant qu'il reste quelque chose à manger
  if (issue.coutGrain > 0) s.resources.grain = Math.max(0, s.resources.grain - issue.coutGrain)

  for (const id of issue.morts) {
    const v = s.villageois.find((x) => x.id === id)
    if (!v) continue
    /*
     * ⚠️ LES DEUX GESTES, ENSEMBLE. `syncVillageois` recomplète `s.villageois`
     * jusqu'à `s.pop` à CHAQUE battement, en retirant « d'abord les oisifs » :
     *  · retirer l'habitant sans décrémenter `pop` le fait RENAÎTRE au battement
     *    suivant, sous un autre nom et avec un autre métier ;
     *  · décrémenter `pop` sans retirer le bon fait disparaître UN OISIF AU
     *    HASARD - et alors la peste tuerait des chômeurs, jamais le forgeron.
     * C'était exactement le défaut du dilemme `peste` que ce système remplace :
     * `ctx.pop(-3)` était un impôt sur les bras inemployés.
     */
    s.villageois = s.villageois.filter((x) => x.id !== id)
    s.pop = Math.max(0, s.pop - 1)
    // sans quoi son conjoint garde un foyer qui n'existe plus
    veuvage(s, v)
    e.morts++
    noter(s, 'mortsFievre')
    pushReport(s, '🕯️', `${v.nom} des ${v.lignee ?? 'sans maison'} emporté par la fièvre`, [
      `${v.nom} est mort à ${ageDe(v, jour)} ans, ${v.poste ? `à son poste (${BUILDINGS[v.poste].nom})` : 'sans emploi'}.`,
      `Son métier - ${METIERS[v.metier] ?? BUILDINGS[v.metier].nom} - ne se transmet plus que par ses enfants.`,
    ])
  }
  for (const id of issue.gueris) {
    const v = s.villageois.find((x) => x.id === id)
    if (!v?.malade) continue
    // il garde sa marque avec `gueriLe` : c'est ce qui l'immunise pour le reste
    // de CETTE fièvre, et donc ce qui garantit qu'elle s'éteint au lieu de
    // tourner en rond sur les mêmes maisons
    v.malade.gueriLe = jour
    v.malade.alite = false
    e.gueris++
  }
  for (const id of issue.nouveaux) {
    const v = s.villageois.find((x) => x.id === id)
    if (v && v.malade === undefined) {
      v.malade = { depuis: jour, alite: false }
      e.cas++
    }
  }
  e.jourResolu = jour
  majMoraleFievre(s)

  if (issue.finie) {
    e.finLe = jour
    /*
     * Les marques s'effacent avec la fièvre. Sans cela, un village entier resté
     * « relevé » serait immunisé à vie et la fièvre suivante n'aurait plus
     * personne à prendre - le système se serait éteint après une seule épreuve.
     */
    for (const v of s.villageois) delete v.malade
    s.moraleMods = s.moraleMods.filter((m) => m.id !== ID_MORALE_FIEVRE)
    const lignes = resumeEpidemie(e, jour)
    if (e.morts === 0 && e.cas > 0) {
      s.moraleMods.push({ id: uid('m'), label: 'Pas un bûcher', delta: 8, expiresAt: now + 10 * 60_000 })
      s.gods.athena.relation = Math.min(100, s.gods.athena.relation + 6)
      noter(s, 'fievresSansMort')
      lignes.push(
        'Pas un bûcher. Les vieux appelleront cela le miracle des linges propres. (Athéna +6, ambiance +8)',
      )
    }
    pushReport(s, SOUCHES[e.souche].emoji, `La fièvre est passée`, lignes)
    pushToast(s, '🕯️', `La fièvre est passée : ${e.morts} mort(s), ${e.gueris} relevé(s).`)
  } else if (issue.lignes.length > 0) {
    pushReport(
      s,
      SOUCHES[e.souche].emoji,
      `${SOUCHES[e.souche].nom} - ${jour - e.jourEntree}ᵉ journée`,
      issue.lignes,
    )
  }
}

/**
 * Production brute par minute : ateliers au prorata de leurs postes tenus,
 * ambiance du village, puis saison et ciel du jour. Source de vérité unique
 * pour le tick, l'affichage du HUD et la résolution hors-ligne.
 */
export function productionParMinute(s: GameState, now: number): Record<ResourceId, number> {
  const m = multMorale(s.morale)
  const drought = now < s.droughtUntil ? 0.5 : 1
  const rd = (b: BuildingId) => rendement(s, b)
  const ciel = (r: ResourceId) => multProduction(s.saison, s.meteo, r)
  // l'hiver ferme la mer : les navires marchands restent au mouillage - sauf si
  // Poséidon a rendu la mer navigable, et alors le port tourne à plein en janvier
  const port = PROD.port[s.buildings.port.level] * rd('port') * (merFermee(s) ? PORT_HIVER : 1)
  // Zeus Xenios veille sur les greniers : sa grâce grossit toutes les récoltes
  const zx = 1 + bonusFaveurs(s).recoltePct
  // les reliques exposées au temple, les découvertes du conseil, et la merveille
  const rel = bonusReliques(s)
  const tec = bonusTechnos(s)
  const mer = bonusMerveille(s)
  /*
   * Athéna offensée retire son adresse aux artisans : tout l'atelier travaille
   * moins bien, le temps que la déesse s'apaise. C'est le seul malus divin qui
   * touche l'économie, et il se voit tout de suite dans le HUD.
   */
  const maladresse = now < (s.malusDivins?.maladresseJusqua ?? 0) ? 1 - (s.malusDivins?.maladressePart ?? 0) : 1
  /*
   * LE TROUPEAU SAIGNÉ. Un facteur à lui, et non un terme de `pct` : `pct`
   * agrège les bonus de RENDEMENT (reliques, découvertes, merveille), qui disent
   * « on récolte mieux ». Le troupeau, lui, dit « il y a moins de bêtes » - ce
   * n'est pas la même chose, et les mêler ferait qu'une découverte agricole
   * compenserait exactement cent bœufs égorgés. Il ne s'applique qu'au GRAIN.
   */
  const troupeau = 1 + bonusHecatombe(s.hecatombe, now, s.createdAt).grainPct
  /*
   * LE CHEF, ET LE TRÔNE VIDE. Un même facteur pour les deux, parce qu'ils disent
   * la même chose - qui répartit les corvées, et comment. Le tempérament du chef
   * touche le GRAIN seul (un bâtisseur ne fait pas pousser le blé), l'interrègne
   * aussi : c'est aux champs que l'absence d'ordre se voit d'abord. Plancher à un
   * cinquième : un village sans chef s'étiole, il ne cesse pas de manger.
   */
  const chefEffets = effetsChef(s.dynastie?.chef?.traits)
  const troneVide = coutInterregne(s.dynastie?.vacanceDepuis ?? null, jourDe(s)).grainPct
  const sceptre = Math.max(0.2, 1 + chefEffets.grainPct + troneVide)
  const g = (base: number, atelier: number, pct: number, r: ResourceId) =>
    (base + atelier) * m * ciel(r) * zx * (1 + pct) * maladresse * (r === 'grain' ? troupeau * sceptre : 1)
  return {
    bois: g(BASE_PROD.bois, PROD.scierie[s.buildings.scierie.level] * rd('scierie'), rel.boisPct + tec.boisPct, 'bois'),
    pierre: g(
      BASE_PROD.pierre,
      PROD.carriere[s.buildings.carriere.level] * rd('carriere'),
      rel.pierrePct + tec.pierrePct,
      'pierre',
    ),
    grain: g(
      BASE_PROD.grain,
      PROD.ferme[s.buildings.ferme.level] * rd('ferme') * drought,
      rel.grainPct + tec.grainPct + (mer.grainPct ?? 0),
      'grain',
    ),
    bronze: g(
      BASE_PROD.bronze,
      PROD.forge[s.buildings.forge.level] * rd('forge') + port,
      rel.bronzePct + tec.bronzePct + (mer.bronzePct ?? 0),
      'bronze',
    ),
  }
}

/** production nette par minute pour l'affichage (production − consommation) */
export function tauxParMinute(s: GameState): Record<ResourceId, number> {
  const brut = productionParMinute(s, s.lastSeen)
  return {
    ...brut,
    grain: brut.grain - s.pop * CONSO_POP - armeeTotale(s.army) * CONSO_SOLDAT,
  }
}
// ── Héros ────────────────────────────────────────────────────────────────────
/** passifs cumulés des héros vivants et présents */
export function bonusHeros(s: Pick<GameState, 'heros'>): BonusHeros {
  return s.heros ? cumulerPassifs(s.heros) : BONUS_NEUTRE
}

/** points de structure maximaux de l'enceinte - Hector l'épaissit, Poséidon aussi */
export function murMax(
  s: Pick<GameState, 'buildings' | 'heros' | 'graces'> &
    Partial<Pick<GameState, 'reliquesExposees' | 'hecatombe' | 'createdAt'>>,
): number {
  const rel = s.reliquesExposees ? bonusReliques(s as Pick<GameState, 'reliquesExposees' | 'buildings'>).murPct : 0
  const tec = effetsTechnos((s as Partial<GameState>).technos).murPct
  const mer = effetEnVigueur((s as Partial<GameState>).merveille).murPct ?? 0
  /*
   * Les taureaux de Poséidon. Le terme s'ajoute à la MÊME somme que les autres
   * sources, jamais dans une parenthèse à lui : ces cinq-là se composent
   * additivement depuis toujours, et introduire un facteur séparé aurait changé
   * en silence les chiffres que `horsligne.test.ts` écrit en produits explicites.
   */
  const hec = bonusHecatombe(s.hecatombe, Date.now(), s.createdAt ?? 0).murPct
  // le bâtisseur et le prudent : un terme de plus dans la même somme
  const chef = effetsChef((s as Partial<GameState>).dynastie?.chef?.traits).murPct
  return Math.round(
    WALL_HP[s.buildings.remparts.level] *
      (1 + bonusHeros(s).wallHpPct + bonusFaveurs(s).murPct + rel + tec + mer + hec + chef),
  )
}

/**
 * Relation réellement pesée par un dieu : l'orgueil d'Agamemnon retranche dix
 * points à chaque Olympien tant qu'il siège à votre table.
 */
export function relationEffective(
  s: Pick<GameState, 'gods' | 'heros'> & Partial<Pick<GameState, 'dynastie'>>,
  g: GodId,
): number {
  /*
   * Le chef pèse sur ce que les dieux pensent de la cité, et cela se lit dans la
   * relation EFFECTIVE et non dans la relation brute : le pieux ne gagne pas des
   * points qu'il garderait après sa mort, il est mieux reçu tant qu'il règne. Un
   * impie couronné fait retomber Zeus le jour même - et c'est ce qui rend le choix
   * d'un héritier lourd de conséquences.
   */
  const chef = effetsChef(s.dynastie?.chef?.traits).relation[g] ?? 0
  return Math.max(-100, Math.min(100, s.gods[g].relation + bonusHeros(s).relationTous + chef))
}

export interface ConditionHero {
  txt: string
  ok: boolean
}

/** ce que la cité doit prouver pour qu'un héros daigne s'y arrêter */
export function conditionsHeros(s: GameState, h: HeroId): ConditionHero[] {
  const r = HEROS[h].requiert
  const out: ConditionHero[] = []
  if (r.batiment) {
    out.push({
      txt: `${BUILDINGS[r.batiment.id].nom} niveau ${r.batiment.niveau}`,
      ok: s.buildings[r.batiment.id].level >= r.batiment.niveau,
    })
  }
  if (r.armee !== undefined) {
    out.push({ txt: `${r.armee} soldats sous les armes`, ok: armeeTotale(s.army) >= r.armee })
  }
  if (r.relation) {
    out.push({
      txt: `Relation ${GODS[r.relation.dieu].nom} ≥ ${r.relation.min}`,
      ok: s.gods[r.relation.dieu].relation >= r.relation.min,
    })
  }
  if (r.morale !== undefined) out.push({ txt: `Ambiance ≥ ${r.morale}`, ok: s.morale >= r.morale })
  if (r.assautsRepousses !== undefined) {
    out.push({ txt: `${r.assautsRepousses} assauts repoussés`, ok: s.stats.repousses >= r.assautsRepousses })
  }
  if (r.etoiles !== undefined) {
    out.push({ txt: `${r.etoiles} ★ gagnées en expédition`, ok: totalEtoiles(s.expeditions) >= r.etoiles })
  }
  return out
}

export function herosDisponible(s: GameState, h: HeroId): boolean {
  // un héros hérité vient sur un mot : on l'a déjà connu au règne précédent
  if ((s.herosConnus ?? []).includes(h)) {
    const e = s.heros[h]
    return !!e && !e.recrute && !e.mort
  }
  const e = s.heros[h]
  return !!e && !e.recrute && !e.mort && conditionsHeros(s, h).every((c) => c.ok)
}

/** héros présents et vivants, dans l'ordre du panthéon */
export function herosActifs(s: Pick<GameState, 'heros'>): HeroId[] {
  return HERO_IDS.filter((h) => s.heros?.[h]?.recrute && !s.heros[h].mort)
}

/** entretien dû chaque minute, pour l'affichage - Arès nourrit les braves à moindre frais */
export function entretienHeros(s: Pick<GameState, 'heros' | 'graces'>): { grain: number; faveur: number } {
  if (!s.heros) return { grain: 0, faveur: 0 }
  const brut = entretienTotal(s.heros)
  const remise = 1 - bonusFaveurs(s).entretienPct
  return { grain: brut.grain * remise, faveur: brut.faveur * remise }
}

/**
 * Grâces cumulées de l'arbre de faveur. Appelée dans des chemins chauds (le tick,
 * le HUD) : on garde le dernier tableau lu en cache, car les grâces changent une
 * douzaine de fois dans un règne et jamais entre deux images.
 */
const SANS_GRACE: string[] = []
let cacheGraces: { cle: string[]; val: BonusFaveurs } | null = null
/**
 * Ce que les reliques EXPOSÉES apportent. On passe toujours par
 * `vitrineEffective` : un temple retombé en ruine perd ses niches, et il serait
 * absurde qu'il continue d'en faire rayonner six.
 */
export function bonusReliques(s: Pick<GameState, 'reliquesExposees' | 'buildings'>): EffetsReliques {
  return effetsCumules(vitrineEffective(s.reliquesExposees ?? [], s.buildings.temple.level))
}

/** ce que les découvertes acquises apportent, cumulé */
export function bonusTechnos(s: Pick<GameState, 'technos'>) {
  return effetsTechnos(s.technos)
}

/** l'effet de la merveille, s'il y en a une et qu'elle est achevée */
export function bonusMerveille(s: Pick<GameState, 'merveille'>) {
  return effetEnVigueur(s.merveille)
}

export function bonusFaveurs(s: { graces?: string[] }): BonusFaveurs {
  const g = s.graces ?? SANS_GRACE
  if (cacheGraces && cacheGraces.cle === g) return cacheGraces.val
  const val = cumulerFaveurs(g)
  cacheGraces = { cle: g, val }
  return val
}

/** grâce déjà versée ? */
export function aGrace(s: Pick<GameState, 'graces'>, id: string): boolean {
  return (s.graces ?? []).includes(id)
}

export function coutBenediction(s: Pick<GameState, 'buildings' | 'graces'>, g: GodId): number {
  const base = GODS[g].benediction.cout
  const brut = s.buildings.temple.level >= 4 ? base * 0.75 : base
  // « Le bras du roi » : Zeus fait baisser le prix de TOUTES les bénédictions
  return Math.max(5, Math.round(brut * (1 - bonusFaveurs(s).remisePct)))
}
/**
 * Ferveur : puissance des bénédictions du dieu, de ×0.4 (maudit) à ×1.6 (élu).
 * La jauge de relation devient ainsi le vrai levier du panthéon.
 */
export function ferveur(s: Pick<GameState, 'gods' | 'heros'>, g: GodId): number {
  return multRelation(relationEffective(s, g))
}
export function fmtDuree(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  if (m >= 60) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`
}
export function etoilesPour(mortsTotal: number, envoyesTotal: number): number {
  const ratio = envoyesTotal > 0 ? mortsTotal / envoyesTotal : 1
  return ratio < 0.2 ? 3 : ratio < 0.5 ? 2 : 1
}

function calcMorale(s: GameState, now: number): number {
  let m = 50 + s.buildings.agora.level * 2 + s.buildings.temple.level
  for (const mod of s.moraleMods) if (mod.expiresAt === null || mod.expiresAt > now) m += mod.delta
  if (s.resources.grain <= 0) m -= 20 // famine
  /*
   * LE CHEF ET L'INTERRÈGNE. Le tempérament du chef pèse sur l'ambiance tant qu'il
   * règne, et un trône vide la défait un peu plus chaque journée. Les deux sont
   * CALCULÉS ici plutôt que posés en `moraleMods` : un modificateur aurait dû être
   * créé au couronnement et retiré à la mort, et la moindre branche oubliée aurait
   * laissé un chef mort peser sur le moral de son successeur pour toujours.
   */
  m += effetsChef(s.dynastie?.chef?.traits).morale
  m += coutInterregne(s.dynastie?.vacanceDepuis ?? null, jourDe(s)).morale
  /*
   * La citerne secrète. Ce qui brise les nerfs d'une cité assiégée, c'est la
   * soif : une réserve d'eau taillée dans le roc pose un plancher au moral tant
   * que l'ennemi est sous les murs. Hors siège, elle ne change rien — on ne se
   * réconforte pas d'une citerne par beau temps.
   */
  if (s.defenses?.citerne && s.battle) m = Math.max(m, 30)
  return Math.max(0, Math.min(100, m))
}

function calcThreat(s: GameState, now: number): number {
  /*
   * EN CAMPAGNE, la menace est ÉCRITE, pas émergente. Chaque acte annonce la
   * sienne, calculée par son auteur pour que ses objectifs soient tenables -
   * l'acte I promet une bande qui « tâte le terrain », le V une colonne qui se
   * scinde en trois fronts. La formule du bac à sable, qui monte avec les
   * bâtiments et les minutes, écrasait cette valeur dès le premier battement : un
   * acte ne pouvait pas doser sa propre difficulté, et le premier assaut du
   * premier acte arrivait à dix pillards contre trois lanciers.
   *
   * `threatMod` continue de jouer : un pillage l'alourdit, un assaut repoussé
   * l'allège. Ce que le joueur fait compte encore, à l'intérieur de l'acte.
   */
  if (s.campagne && !s.campagne.fini) {
    const acte = ACTES_CAMPAGNE[s.campagne.acte]
    if (acte) return Math.max(5, Math.min(100, acte.menace.threat + s.threatMod))
  }
  const niveaux = BUILDING_IDS.reduce((a, b) => a + s.buildings[b].level, 0)
  const minutes = (now - s.createdAt) / 60_000
  /*
   * Chaque tour d'archers attire la convoitise, et chaque village de la Troade
   * que l'on s'est mis à dos arme contre nous. La diplomatie a donc un prix
   * MESURABLE : piller les huit places fortes, c'est doubler la taille des vagues
   * qui viennent, sans qu'on ait rien bâti de plus.
   */
  const brute = Math.max(
    5,
    Math.min(
      100,
      8 + niveaux * 1.2 + s.tours * 4 + minutes * 0.15 + s.threatMod + menaceDiplomatique(s.relations ?? {}),
    ),
  )
  /*
   * Grâce des premiers assauts. Un village sans mur ni garnison ne doit pas
   * recevoir cinq pillards à la septième minute : les deux premières bandes tâtent
   * le terrain, et c'est ce que le jeu promet depuis son premier écran.
   */
  const assauts = s.stats.repousses + s.stats.perdus
  return assauts < ASSAUTS_DE_GRACE ? Math.min(brute, MENACE_PREMIERS_ASSAUTS) : brute
}

/**
 * Rien n'entre au-delà de l'entrepôt - mais ce qui le dépasse déjà y reste. Une récompense de
 * mission peut déborder : la rogner au battement suivant reviendrait à la reprendre.
 */
function clampRes(s: GameState, res: ResourceId, val: number): number {
  return Math.max(0, Math.min(Math.max(stockageMax(s), s.resources[res]), val))
}

/** Range un butin à l'entrepôt ; rend ce qui n'y a pas trouvé place, écrit pour le compte rendu. */
function engranger(s: GameState, butin: Partial<Record<ResourceId, number>>): string | null {
  const dehors: string[] = []
  for (const [r, n] of Object.entries(butin) as [ResourceId, number][]) {
    const avant = s.resources[r]
    s.resources[r] = clampRes(s, r, avant + n)
    const perdu = Math.round(avant + n - s.resources[r])
    if (perdu > 0) dehors.push(`${perdu} ${RES[r].nom.toLowerCase()}`)
  }
  return dehors.length ? `Entrepôt plein : ${dehors.join(', ')} n’ont pas trouvé de place. L’Agora l’agrandit.` : null
}

function payer(s: GameState, cout: Partial<Record<ResourceId, number>>): boolean {
  if (MODE_TEST) return true
  for (const [r, n] of Object.entries(cout) as [ResourceId, number][]) {
    if (s.resources[r] < n) return false
  }
  for (const [r, n] of Object.entries(cout) as [ResourceId, number][]) s.resources[r] -= n
  return true
}
export function peutPayer(
  resources: Record<ResourceId, number>,
  cout: Partial<Record<ResourceId, number>>,
): boolean {
  if (MODE_TEST) return true
  return (Object.entries(cout) as [ResourceId, number][]).every(([r, n]) => resources[r] >= n)
}

function pushToast(s: GameState, emoji: string, msg: string): void {
  // le même message répété ne s'empile pas : il reste affiché un peu plus longtemps
  const deja = s.toasts.find((t) => t.msg === msg)
  if (deja) {
    deja.until = Date.now() + 6000
    return
  }
  s.toasts.push({ id: uid('t'), emoji, msg, until: Date.now() + 6000 })
  if (s.toasts.length > 5) s.toasts.shift()
}

/**
 * On se bat, ou l'on n'est pas rentré : l'heure n'est pas aux palabres. Un
 * dilemme ouvert avant l'assaut restait par-dessus le combat, qui courait
 * derrière sans qu'on puisse donner un ordre. Il attend désormais son tour, et
 * qu'on ait lu le rapport : deux fenêtres empilées, c'en est une d'illisible.
 */
export const heureDesArmes = (s: GameState): boolean =>
  s.battle !== null || s.expedition !== null || !!s.victoire || !!s.battleReport

/**
 * La bataille où le joueur a des hommes engagés : la défense du village, ou son
 * expédition tant qu'elle n'est pas résolue. Les ordres valent pour les deux -
 * ce sont les mêmes soldats, et ils obéissent des deux côtés de la plaine.
 */
function batailleDuJoueur(s: GameState): BattleState | null {
  if (s.battle) return s.battle
  return s.expedition && !s.expedition.result ? s.expedition.battle : null
}

/** les ordres d'une bataille, posés à la neutralité au premier appel */
function ordresDe(b: BattleState): OrdresBataille {
  if (!b.ordres) b.ordres = { ...ORDRES_NEUTRES, secteurs: {} }
  return b.ordres
}

function pushReport(s: GameState, emoji: string, titre: string, lignes: string[]): Report {
  const r: Report = { id: uid('r'), at: Date.now(), emoji, titre, lignes }
  s.reports.unshift(r)
  if (s.reports.length > 30) s.reports.pop()
  return r
}

function retirerSoldats(s: GameState, n: number): number {
  let retire = 0
  for (let i = 0; i < n; i++) {
    const pool = UNIT_IDS.filter((u) => s.army[u] > 0)
    if (pool.length === 0) break
    const u = pool[Math.floor(Math.random() * pool.length)]
    s.army[u]--
    retire++
  }
  return retire
}

function volerPct(s: GameState, p: number, quoi?: ResourceId[]): string {
  const cibles = quoi ?? (Object.keys(RES) as ResourceId[])
  const parts: string[] = []
  for (const r of cibles) {
    const perdu = Math.floor(s.resources[r] * p)
    if (perdu > 0) {
      s.resources[r] -= perdu
      parts.push(`${perdu} ${RES[r].nom.toLowerCase()}`)
    }
  }
  return parts.length ? parts.join(', ') : 'presque rien'
}

/**
 * Tire les fronts d'une vague : la porte de l'est est toujours visée
 * (c'est la voie royale), les autres secteurs s'ajoutent avec la menace.
 * Chaque assaut est ainsi différent - impossible de fortifier un seul côté.
 */
function choisirFronts(threat: number): typeof SECTEURS {
  const n = Math.min(nbFronts(threat), SECTEURS.length)
  const autres = SECTEURS.slice(1)
  // mélange déterministe-au-tirage des flancs
  for (let i = autres.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[autres[i], autres[j]] = [autres[j], autres[i]]
  }
  return [SECTEURS[0], ...autres.slice(0, n - 1)]
}

/**
 * Les héros qui ne peuvent PAS venir vous assiéger : les vôtres, et les morts.
 * C'est la meilleure raison d'aller chercher Achille - tant qu'il mange à votre
 * table, il ne marche pas sur vos murs.
 */
function herosHorsJeu(s: GameState): HeroId[] {
  return HERO_IDS.filter((h) => s.heros?.[h]?.recrute || s.heros?.[h]?.mort)
}

/** prépare l'alerte : vague, fronts visés, champion éventuel et récompense */
function armerAlerte(s: GameState): void {
  if (!s.incomingWave) s.incomingWave = genererVague(s.threat)
  // les fronts sont tirés dès l'alerte : c'est ce qu'Ulysse est capable de lire
  if (!s.incomingFronts) s.incomingFronts = choisirFronts(s.threat).map((f) => f.id)
  /*
   * Le champion se tire une fois pour toutes, à l'alerte. Les éclaireurs
   * reconnaissent un nom de loin : le joueur a le temps de lever des hommes, de
   * bâtir une tour ou de vider son temple avant qu'Achille ne soit à la porte.
   */
  if (s.incomingChampion === null) {
    const c = tirerChampion(s.threat, herosHorsJeu(s), chanceChampion(s.threat), Math.random(), Math.random())
    if (c) {
      s.incomingChampion = c.id
      const fiche = ficheChampion(c.id)
      pushToast(s, fiche.emoji, `${c.titre} !`)
      pushReport(s, fiche.emoji, `${fiche.nom} marche sur le village`, [
        c.presage,
        `Sa manœuvre : ${c.capacite.nom} - ${c.capacite.desc}`,
        'Abattez-le et elle meurt avec lui.',
      ])
    }
  }
  if (!s.defRecompense) {
    const puissance = budgetVague(s.incomingWave)
    // un nom en tête de colonne, c'est un butin qui en vaut la peine
    const prime = s.incomingChampion ? 1.6 : 1
    s.defRecompense = { bronze: Math.round((12 + puissance * 0.4) * prime), faveur: 8, bonus: false }
  }
  s.warned = true
}

/** secteurs réellement assaillis par la vague annoncée */
function frontsAnnonces(s: GameState): typeof SECTEURS {
  const trouves = (s.incomingFronts ?? [])
    .map((id) => SECTEURS.find((x) => x.id === id))
    .filter((x): x is (typeof SECTEURS)[number] => !!x)
  return trouves.length > 0 ? trouves : choisirFronts(s.threat)
}

/**
 * Fronts d'un assaut nocturne. On préfère ceux que les éclaireurs avaient
 * annoncés ; à défaut - un assaut tombé pendant l'absence, sans alerte - on
 * reprend la règle du jeu : c'est la menace qui décide du nombre de colonnes.
 */
function frontsDeLaNuit(s: GameState): typeof SECTEURS {
  const annonces = (s.incomingFronts ?? [])
    .map((id) => SECTEURS.find((x) => x.id === id))
    .filter((x): x is (typeof SECTEURS)[number] => !!x)
  return annonces.length > 0 ? annonces : SECTEURS.slice(0, nbFronts(s.threat))
}

/** « la porte de l'est », « la porte de l'est et le mur du nord » */
function motPans(angles: number[]): string {
  const noms = angles
    .map((a) => SECTEURS.find((x) => Math.abs(x.angle - a) < 0.01)?.nom.toLowerCase())
    .filter((n): n is string => !!n)
    .map((n) => (n.startsWith('porte') ? `la ${n}` : `le ${n}`))
  if (noms.length === 0) return 'un pan de mur'
  if (noms.length === 1) return noms[0]
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

function snap(s: GameState): GameSnap {
  return s
}

function makeCtx(s: GameState, now: number): EffectCtx {
  return {
    add: (r, n) => {
      s.resources[r] = clampRes(s, r, s.resources[r] + n)
    },
    faveur: (n) => {
      s.faveur = Math.max(0, Math.min(FAVEUR_MAX, s.faveur + n))
    },
    pop: (n) => {
      s.pop = Math.max(0, s.pop + n)
    },
    units: (u, n) => {
      s.army[u] = Math.max(0, s.army[u] + n)
    },
    relation: (g, n) => {
      s.gods[g].relation = Math.max(-100, Math.min(100, s.gods[g].relation + n))
    },
    morale: (delta, label, durMs) => {
      s.moraleMods.push({ id: uid('m'), label, delta, expiresAt: durMs ? now + durMs : null })
    },
    schedule: (type, inMs, payload) => {
      s.pendingEffects.push({ at: now + inMs, type, payload })
    },
    revealAttack: () => {
      armerAlerte(s)
    },
    stealPct: (p, quoi) => volerPct(s, p, quoi),
    damageWallPct: (p) => {
      s.wallHp = Math.max(0, Math.round(s.wallHp * (1 - p)))
    },
    loseSoldiers: (n) => retirerSoldats(s, n),
    droughtFor: (ms) => {
      s.droughtUntil = now + ms
    },
    /*
     * Ouvrir une épidémie depuis un dilemme. Un dilemme de fièvre ne retire plus
     * de la population - `ctx.pop(-3)` faisait disparaître trois OISIFS par la
     * grâce de `syncVillageois` - il décide COMBIEN d'habitants nommés on trouve
     * couchés au matin. Sans effet si une fièvre brûle déjà ou si le répit court :
     * l'option garde alors ses effets d'ambiance et de relation, et c'est très
     * préférable à deux épidémies simultanées.
     */
    epidemie: (souche, cas) => {
      entrerFievre(s, souche as SoucheId, cas)
    },
  }
}

// ── État initial ──────────────────────────────────────────────────────────────
function etatInitial(now: number): Omit<GameState, keyof ActionsOnly> {
  const buildings = {} as Record<BuildingId, BuildingState>
  for (const b of BUILDING_IDS) buildings[b] = { level: b === 'agora' ? 1 : 0 }
  return {
    // décalé d'un dixième de journée : la partie commence au matin, pas en pleine nuit
    createdAt: now - DAY_MS * 0.1,
    lastSeen: now,
    /*
     * La mise de départ, calculée sur la chaîne que le premier assaut exige :
     * ferme, camp de bûcherons, palissade, caserne et deux lances - 310 de bois
     * et 90 de pierre. À 220 de bois il fallait attendre la cueillette pour la
     * caserne, et la première bande trouvait un village sans un seul soldat. La
     * troisième lance, elle, se paie sur les premières minutes de production :
     * c'est le premier enseignement du jeu, pas une punition.
     */
    resources: { bois: 330, pierre: 180, grain: 220, bronze: 24 },
    faveur: 10,
    // sept bras au départ : de quoi tenir les premiers postes ET enrôler
    pop: 7,
    nextPopAt: now + 45_000,
    buildings,
    villageois: [],
    wallHp: 0,
    tours: 0,
    defenses: { acropole: 0, bastion: false, galeries: false, poterne: false, citerne: false },
    brechesMur: [],
    army: { lancier: 0, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0 },
    recruitQueue: [],
    moraleMods: [],
    morale: 52,
    gods: Object.fromEntries(GOD_IDS.map((g) => [g, { relation: 0, cooldownUntil: 0 } as GodState])) as Record<
      GodId,
      GodState
    >,
    threatMod: 0,
    threat: 10,
    nextAttackAt: now + PREMIER_ASSAUT_MS,
    warned: false,
    incomingWave: null,
    defRecompense: null,
    eventCooldowns: {},
    lastEventAt: now,
    activeEvent: null,
    eventOutcome: null,
    pendingEffects: [],
    reports: [],
    stats: { repousses: 0, perdus: 0, evenements: 0 },
    expeditions: {},
    tutorialDone: false,
    droughtUntil: 0,
    aresBoostUntil: 0,
    nextDesertAt: 0,
    vitesse: 1,
    missionsReclamees: [],
    saison: 'printemps',
    meteo: 'clair',
    meteoJusqua: now + DUREE_METEO_MS,
    heros: Object.fromEntries(HERO_IDS.map((h) => [h, etatHeroInitial()])) as Record<HeroId, HeroState>,
    rappelHerosAt: 0,
    incomingFronts: null,
    incomingChampion: null,
    siegeGratuit: false,
    sauverTroupes: 0,
    arcHeros: null,
    arcIssue: null,
    appelSecours: null,
    prochainAppelAt: now + 9 * 60_000,
    alliances: {},
    relations: {},
    hautsFaits: [],
    annales: [],
    prochainReleveAt: now + PAS_RELEVE_MS,
    dernierJourVecu: 1,
    exploits: {},
    finDePartie: null,
    tutoriel: null,
    mode: null,
    siege: null,
    recordSiege: 0,
    oracles: {},
    colere: { zeus: 0, poseidon: 0, athena: 0, ares: 0 },
    derniereCibleColere: null,
    malusDivins: {
      sagesseJusqua: 0,
      maladresseJusqua: 0,
      maladressePart: 0,
      toursJusqua: 0,
      toursPart: 0,
      paniqueJusqua: 0,
      paniquePart: 0,
      merFermeeJusqua: 0,
    },
    herosConnus: [],
    defi: null,
    espions: [],
    technos: [],
    recherche: null,
    merveille: null,
    cours: coursInitiaux(),
    caravanes: [],
    // une FONCTION et non une constante de module partagée : `etatInitial()` et la
    // migration se seraient passé les MÊMES tableaux, et le premier `push` d'une
    // coque aurait rempli la flotte de la partie suivante, dans la même page
    flotte: flotteVide(),
    reliques: [],
    reliquesExposees: [],
    oracleReponse: null,
    campagne: null,
    graces: [],
    planDefense: planParDefaut(),
    hecatombe: null,
    blocus: null,
    epidemie: null,
    lazaret: 0,
    dynastie: { chef: fonderChef(Math.random(), 1), vacanceDepuis: null, passes: [] },
    colonies: [],
    // `duelVide()` et non `DUEL_VIDE` : deux règnes qui partageraient les mêmes
    // tableaux verraient le second hériter des cartes publiées par le premier
    duel: duelVide(),
    missionsNotifiees: [],
    battle: null,
    renfortsEngages: null,
    expedition: null,
    battleReport: null,
    victoire: null,
    offlineSummary: null,
    toasts: [],
    selected: null,
    panel: null,
    popOuvert: false,
  }
}
type ActionsOnly = {
  init: unknown
  tick: unknown
  upgrade: unknown
  recruter: unknown
  reparerRemparts: unknown
  construireTour: unknown
  construireDefense: unknown
  envoyerEspion: unknown
  chercher: unknown
  batirMerveille: unknown
  vendre: unknown
  acheter: unknown
  envoyerCaravane: unknown
  batirNavire: unknown
  desarmerNavire: unknown
  poserQuestion: unknown
  exposerRelique: unknown
  retirerRelique: unknown
  affecter: unknown
  echanger: unknown
  sacrifier: unknown
  benir: unknown
  acquerirGrace: unknown
  offrirHecatombe: unknown
  ouvrirBlocus: unknown
  ordonnerTravail: unknown
  accepterReddition: unknown
  leverBlocus: unknown
  donnerAssautBlocus: unknown
  couronner: unknown
  faconnerChef: unknown
  fonderColonie: unknown
  reorienterColonie: unknown
  renforcerColonie: unknown
  secourirColonie: unknown
  abandonnerColonie: unknown
  batirLazaret: unknown
  aliter: unknown
  declencherFievre: unknown
  resoudreFievre: unknown
  donnerOrdre: unknown
  assignerSecteur: unknown
  reglerPlanDefense: unknown
  offrirPresent: unknown
  proposerPacte: unknown
  scellerMariage: unknown
  recruterHeros: unknown
  capaciteHeros: unknown
  choisirArc: unknown
  fermerArc: unknown
  choisirEvenement: unknown
  fermerEvenement: unknown
  lancerMaintenant: unknown
  lancerExpedition: unknown
  publierCarte: unknown
  lancerRaidDuel: unknown
  appliquerRapport: unknown
  oublierRevanche: unknown
  ignorerSecours: unknown
  abdiquer: unknown
  fermerFin: unknown
  demarrerTutoriel: unknown
  etapeTutoSuivante: unknown
  arreterTutoriel: unknown
  retraiteExpedition: unknown
  fermerExpedition: unknown
  attaqueTest: unknown
  setVitesse: unknown
  reclamerMission: unknown
  allerAMission: unknown
  choisirMode: unknown
  commencerActe: unknown
  acteSuivant: unknown
  rejouerActe: unknown
  changerEmplacement: unknown
  select: unknown
  openPanel: unknown
  ouvrirRecensement: unknown
  fermerOffline: unknown
  fermerBattleReport: unknown
  fermerVictoire: unknown
  save: unknown
  reset: unknown
}

const CHAMPS_SAUVES = [
  'createdAt',
  'lastSeen',
  'resources',
  'faveur',
  'pop',
  'nextPopAt',
  'buildings',
  'villageois',
  'wallHp',
  'tours',
  'defenses',
  'brechesMur',
  'army',
  'recruitQueue',
  'moraleMods',
  'morale',
  'gods',
  'threatMod',
  'threat',
  'nextAttackAt',
  'warned',
  'incomingWave',
  'defRecompense',
  'eventCooldowns',
  'lastEventAt',
  'activeEvent',
  'eventOutcome',
  'pendingEffects',
  'reports',
  'stats',
  'expeditions',
  'tutorialDone',
  'droughtUntil',
  'aresBoostUntil',
  'nextDesertAt',
  'vitesse',
  'missionsReclamees',
  'saison',
  'meteo',
  'meteoJusqua',
  'heros',
  'rappelHerosAt',
  'incomingFronts',
  'incomingChampion',
  'siegeGratuit',
  'sauverTroupes',
  'appelSecours',
  'prochainAppelAt',
  'alliances',
  'relations',
  'hautsFaits',
  'annales',
  'prochainReleveAt',
  'dernierJourVecu',
  'exploits',
  'tutoriel',
  'mode',
  'campagne',
  'siege',
  'recordSiege',
  'oracles',
  'colere',
  'derniereCibleColere',
  'malusDivins',
  'herosConnus',
  'defi',
  'espions',
  'technos',
  'recherche',
  'merveille',
  'cours',
  'caravanes',
  'flotte',
  'reliques',
  'reliquesExposees',
  'graces',
  'planDefense',
  'hecatombe',
  'blocus',
  'dynastie',
  'colonies',
  'epidemie',
  'lazaret',
  'duel',
] as const

export const VITESSES = [1, 2, 4, 8] as const

// ── Saisons et météo ─────────────────────────────────────────────────────────
/** ce qu'une saison change aux récoltes, en une phrase lisible */
function resumeRecoltes(saison: SaisonId): string {
  const parts: string[] = []
  for (const r of Object.keys(RES) as ResourceId[]) {
    const v = SAISONS[saison].prod[r] ?? 1
    if (Math.abs(v - 1) < 0.02) continue
    parts.push(`${RES[r].nom.toLowerCase()} ${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)} %`)
  }
  return parts.length ? `Récoltes : ${parts.join(', ')}.` : 'Les récoltes suivent leur cours.'
}

/**
 * Fait tourner le calendrier : la saison suit les journées écoulées, la météo
 * se retire toutes les DUREE_METEO_MS. Les deux pèsent sur la récolte comme sur
 * la bataille - et se voient sur la carte.
 */
function tournerCiel(s: GameState, now: number): void {
  const saison = saisonDe(Math.floor((now - s.createdAt) / DAY_MS))
  if (saison !== s.saison) {
    // sortir de l'hiver le grenier non vide, c'est déjà une victoire
    if (s.saison === 'hiver' && s.resources.grain > 0) noter(s, 'hiverTraverse')
    s.saison = saison
    s.meteo = tirerMeteo(saison)
    s.meteoJusqua = now + DUREE_METEO_MS
    const def = SAISONS[saison]
    // Énée traîne toujours une colonne de réfugiés derrière lui
    const parSaison = cumulerPassifs(s.heros).popParSaison
    if (parSaison > 0) {
      const gagnes = Math.min(parSaison, Math.max(0, popCap(s) - s.pop))
      if (gagnes > 0) {
        s.pop += gagnes
        pushToast(s, '👥', `${gagnes} réfugié${gagnes > 1 ? 's' : ''} suivent Énée jusqu’à vos portes.`)
      }
    }
    pushToast(s, def.emoji, `${def.nom} - ${def.desc}`)
    pushReport(s, def.emoji, `${def.nom} sur la Troade`, [
      def.desc,
      resumeRecoltes(saison),
      def.merFermee
        ? 'La mer se ferme : le port ne tourne plus qu’au tiers et les places d’outre-mer sont hors d’atteinte.'
        : 'La mer est ouverte : on peut porter la guerre au-delà du détroit.',
    ])
    return
  }
  if (now >= s.meteoJusqua) {
    const avant = s.meteo
    s.meteo = tirerMeteo(saison)
    s.meteoJusqua = now + DUREE_METEO_MS
    if (s.meteo !== avant) pushToast(s, METEOS[s.meteo].emoji, `${METEOS[s.meteo].nom} - ${METEOS[s.meteo].desc}`)
  }
}

// ── Héros : expérience, entretien, arcs ──────────────────────────────────────

/**
 * Les héros qui descendent sur le terrain : présents, vivants, et pas alités.
 * La règle vit dans `heros.ts` et non ici, pour que le PANNEAU d'expédition puisse
 * peser exactement la liste qui va se battre. C'était tout le défaut : il n'en
 * pesait aucun, et annonçait la même force avec et sans Hector.
 */
function herosAuCombat(s: GameState, now: number): HeroEnColonne[] {
  return herosEnColonne(s.heros, now)
}

/**
 * Après la bataille, on relève les héros tombés. Ils ne meurent pas ici - seul
 * leur arc peut les tuer - mais ils sortent blessés : capacité indisponible
 * le temps de la convalescence, et le village le sait.
 */
function relverHerosTombes(s: GameState, b: BattleState, now: number): void {
  for (const f of b.fighters) {
    if (!f.heros || f.etat !== 'mort') continue
    const e = s.heros[f.heros]
    if (!e?.recrute || e.mort) continue
    e.boudeJusqua = Math.max(e.boudeJusqua, now + HERO_CONVALESCENCE_MS)
    pushToast(s, '🩹', `${HEROS[f.heros].nom} est tombé au combat - on le relève, mais il ne se battra plus avant un moment.`)
    pushReport(s, '🩹', `${HEROS[f.heros].nom} blessé`, [
      'On l’a sorti de la mêlée le bouclier fendu et le souffle court.',
      `Sa capacité reste indisponible ${Math.round(HERO_CONVALESCENCE_MS / 60_000)} minutes, le temps qu’il se relève.`,
      'Un héros ne meurt que dans son propre récit - pas dans une échauffourée.',
    ])
  }
}

/** distribue de l'expérience aux héros présents et fait monter ceux qui le peuvent */
function gagnerXp(s: GameState, n: number): void {
  for (const h of HERO_IDS) {
    const e = s.heros[h]
    if (!e?.recrute || e.mort || !peutMonter(e)) continue
    e.xp += n
    let seuil = xpRequise(HEROS[h], e.niveau)
    while (e.xp >= seuil && peutMonter(e)) {
      e.xp -= seuil
      e.niveau++
      pushToast(s, HEROS[h].emoji, `${HEROS[h].nom} passe au niveau ${e.niveau} - sa légende grandit.`)
      seuil = xpRequise(HEROS[h], e.niveau)
    }
    if (!peutMonter(e)) e.xp = 0
  }
}

/** ouvre le prochain nœud d'arc mûr, s'il n'y a rien d'autre à l'écran */
function ouvrirArcMur(s: GameState): void {
  if (s.arcHeros || s.activeEvent || s.battle || s.expedition) return
  const now = s.lastSeen
  for (const h of HERO_IDS) {
    const n = noeudMur(HEROS[h], s.heros[h], now)
    if (n) {
      s.arcHeros = { heros: h, noeud: n.id }
      s.arcIssue = null
      return
    }
  }
}

/**
 * Un héros mange, exige des honneurs - et s'en va si on l'ignore. Trois rappels
 * sans réponse et il reprend la route : c'est ce qui empêche d'en collectionner
 * huit sans y penser.
 */
function entretenirHeros(s: GameState, now: number, dtJeu: number): void {
  // même barème que l'affichage : la grâce d'Arès allège la table des héros
  const ent = entretienHeros(s)
  if (ent.grain <= 0 && ent.faveur <= 0) {
    s.rappelHerosAt = 0
    return
  }
  const dG = (ent.grain / 60) * dtJeu
  const dF = (ent.faveur / 60) * dtJeu
  if (s.resources.grain >= dG && s.faveur >= dF) {
    s.resources.grain -= dG
    s.faveur -= dF
    s.rappelHerosAt = 0
    return
  }
  if (s.rappelHerosAt === 0) {
    s.rappelHerosAt = now + 60_000
    pushToast(s, '🍖', 'Vos héros réclament leur dû : greniers vides et autels muets.')
    return
  }
  if (now < s.rappelHerosAt) return
  s.rappelHerosAt = now + 60_000
  for (const h of HERO_IDS) {
    const e = s.heros[h]
    if (!e?.recrute || e.mort) continue
    e.impayes++
    if (e.impayes < 3) continue
    e.recrute = false
    e.impayes = 0
    pushToast(s, HEROS[h].emoji, `${HEROS[h].nom} plie bagage - on n’honore pas un héros de promesses.`)
    pushReport(s, HEROS[h].emoji, `${HEROS[h].nom} s’en va`, [
      'Trois fois il a réclamé son dû, trois fois la table est restée vide.',
      'Il reprend la route sans un mot. Rien n’interdit de le rappeler - en payant, cette fois.',
    ])
  }
}

// ── Hauts faits et prestige ──────────────────────────────────────────────────

/** vue figée de la partie, telle que la jugent les hauts faits */
export function snapHautFait(s: GameState): SnapHautFait {
  return {
    resources: s.resources,
    faveur: s.faveur,
    army: s.army,
    pop: s.pop,
    morale: s.morale,
    tours: s.tours,
    buildings: s.buildings,
    gods: s.gods,
    stats: s.stats,
    expeditions: s.expeditions,
    alliances: s.alliances,
    heros: s.heros,
    villageois: s.villageois,
    saison: s.saison,
    jour: jourDe(s),
    exploits: s.exploits ?? {},
  }
}

// ── Campagne : « La Chute » ──────────────────────────────────────────────────

/** vue que lisent les objectifs d'acte - compteurs ramenés à l'acte en cours */
export function etatActe(s: GameState): EtatActe {
  const base = s.campagne?.base
  const depuis = (cle: string) => (s.exploits[cle] ?? 0) - (base?.exploits[cle] ?? 0)
  return {
    resources: s.resources,
    faveur: s.faveur,
    pop: s.pop,
    morale: s.morale,
    threat: s.threat,
    wallHp: s.wallHp,
    tours: s.tours,
    jour: Math.floor((s.lastSeen - (s.campagne?.debutActe ?? s.createdAt)) / DAY_MS) + 1,
    buildings: s.buildings,
    army: s.army,
    villageois: s.villageois,
    gods: s.gods,
    heros: s.heros,
    alliances: Object.keys(s.alliances ?? {}),
    faits: {
      assautsRepousses: s.stats.repousses - (base?.repousses ?? 0),
      assautsPerdus: s.stats.perdus - (base?.perdus ?? 0),
      assautsMurIntact: depuis('assautMurIntact'),
      assautsSansPerte: depuis('assautSansPerte'),
      raidsReussis: depuis('raids'),
      secoursPortes: depuis('secours'),
      dilemmesTranches: s.stats.evenements - (base?.evenements ?? 0),
      benedictions: depuis('benedictions'),
      pertesCiviles: depuis('pertesCiviles'),
    },
  }
}

/** fige les compteurs du règne : l'acte ne mesurera que ce qui vient après */
function baseFaits(s: GameState) {
  return {
    repousses: s.stats.repousses,
    perdus: s.stats.perdus,
    evenements: s.stats.evenements,
    exploits: { ...s.exploits },
  }
}

/**
 * Pose l'état de départ d'un acte. Un acte de campagne ne recommence pas de
 * zéro : il HÉRITE d'une situation écrite, qui raconte à elle seule ce qui vient
 * de se passer - c'est ce qui permet à l'acte IV de s'ouvrir sur une brèche.
 */
function appliquerActe(s: GameState, i: number, now: number): void {
  const acte = ACTES_CAMPAGNE[i]
  if (!acte) return
  const d = acte.depart
  s.resources = { ...d.resources }
  s.pop = d.pop
  s.villageois = []
  for (const b of BUILDING_IDS) s.buildings[b] = { level: d.batiments[b] ?? 0 }
  s.army = { ...d.army }
  s.recruitQueue = []
  s.morale = d.morale
  s.moraleMods = []
  s.faveur = d.faveur
  s.tours = d.tours
  s.saison = d.saison
  s.meteo = d.meteo
  s.meteoJusqua = now + DUREE_METEO_MS
  for (const g of GOD_IDS) s.gods[g] = { relation: d.relations[g] ?? 0, cooldownUntil: 0 }
  // murMax lit les passifs de héros : on pose donc les héros AVANT la structure
  for (const h of HERO_IDS) s.heros[h] = etatHeroInitial()
  /*
   * Les héros que le récit impose entrent sans condition ni rançon - mais leur
   * histoire ne démarre pas au premier battement de l'acte. Ils arrivent au
   * niveau 2, donc plusieurs nœuds de leur arc sont déjà mûrs : sans ce répit,
   * on enchaînait leurs dilemmes d'affilée et Hector mourait avant d'avoir tenu
   * un seul assaut.
   */
  for (const h of acte.herosScriptes) {
    s.heros[h] = { ...etatHeroInitial(), recrute: true, niveau: 2, prochainNoeudAt: now + DELAI_PREMIER_NOEUD_MS }
  }
  s.wallHp = Math.round(murMax(s) * d.murPart)
  s.brechesMur = d.murPart <= 0.55 && (d.batiments.remparts ?? 0) > 0 ? [0] : []
  s.threat = acte.menace.threat
  s.threatMod = acte.menace.threatMod
  s.nextAttackAt = now + acte.menace.premierAssautMs
  s.warned = false
  s.incomingWave = null
  s.incomingFronts = null
  s.incomingChampion = null
  s.defRecompense = null
  /*
   * ⚠️ LE CALENDRIER REPART, DONC LE CHEF DOIT ÊTRE RÉANCRÉ.
   *
   * Un acte remet `createdAt` au premier matin de sa saison : `jourDe(s)` retombe
   * alors de quarante à cinq, et un chef né au jour quarante deviendrait un
   * NOURRISSON - `ageDe` rend zéro dès que la naissance est postérieure au jour
   * courant. On préserve donc son ÂGE, qui est ce que le joueur voit, en
   * recalculant sa date de naissance dans le nouveau calendrier. Même traitement
   * pour la journée où il a pris le sceptre, et pour une vacance en cours.
   */
  const ageAvant = s.dynastie?.chef ? ageDuChef(s.dynastie.chef, jourDe(s)) : 0
  const regneAvant = s.dynastie?.chef ? Math.max(0, jourDe(s) - s.dynastie.chef.depuis) : 0
  // le calendrier repart au premier matin de l'acte, dans la bonne saison
  s.createdAt = now - DAY_MS * (SAISON_IDS.indexOf(d.saison) * JOURS_PAR_SAISON + 0.15)
  s.lastSeen = now
  if (s.dynastie?.chef) {
    const jourNeuf = jourDe(s)
    s.dynastie.chef.neLe = jourNeuf - ageAvant / ANS_PAR_JOUR
    s.dynastie.chef.depuis = jourNeuf - regneAvant
  }
  if (s.dynastie?.vacanceDepuis !== null && s.dynastie?.vacanceDepuis !== undefined) {
    s.dynastie.vacanceDepuis = jourDe(s)
  }
  s.nextPopAt = now + 45_000
  s.battle = null
  s.expedition = null
  /*
   * ⚠️ ET LA LIGNE POSTÉE AU LOIN, QUE `choisirMode` ET `reset` LÈVENT DÉJÀ.
   *
   * Eux passent par `Object.assign(s, etatInitial(…))`, qui repose `blocus: null`.
   * `appliquerActe` non : `acteSuivant` et `rejouerActe` l'appellent SANS repartir de
   * l'état initial, et la ligne traversait l'acte - ses hommes effacés avec
   * l'ancienne armée, sa ration prélevée chaque journée sur un grenier tout neuf, et
   * le rapport du matin nommant une place forte d'un monde qui n'existe plus.
   */
  s.blocus = null
  s.activeEvent = null
  s.eventOutcome = null
  s.pendingEffects = []
  s.arcHeros = null
  s.arcIssue = null
  s.appelSecours = null
  s.prochainAppelAt = now + 6 * 60_000
  s.selected = null
  s.panel = null
  s.popOuvert = false
  s.victoire = null
  s.battleReport = null
  s.reports = []
  s.campagne = {
    acte: i,
    debutActe: now,
    base: baseFaits(s),
    prologueVu: false,
    objectifsFaits: [],
    accompli: false,
    perdu: false,
    fini: false,
  }
}

/** vue de l'état que lisent les conditions d'avancement du tutoriel */
export function snapTuto(s: GameState): SnapTuto {
  return {
    resources: s.resources,
    buildings: s.buildings,
    villageois: s.villageois,
    army: s.army,
    recruitQueue: s.recruitQueue,
    gods: s.gods,
    heros: s.heros,
    panel: s.panel,
    pop: s.pop,
    faveur: s.faveur,
  }
}

/** score de prestige de la partie en cours */
export function prestigeCourant(s: GameState): number {
  return prestige(snapHautFait(s), s.hautsFaits ?? [])
}

/**
 * Un relevé des annales. Tout y est ARRONDI : une sauvegarde n'a pas à porter
 * quinze décimales de grain, et une courbe ne se lit pas au dixième près.
 */
function releverAnnales(s: GameState, now: number): void {
  const max = murMax(s)
  s.annales.push({
    t: now,
    jour: jourDe(s),
    bois: Math.round(s.resources.bois),
    pierre: Math.round(s.resources.pierre),
    grain: Math.round(s.resources.grain),
    bronze: Math.round(s.resources.bronze),
    faveur: Math.round(s.faveur),
    pop: s.pop,
    armee: armeeTotale(s.army),
    menace: Math.round(s.threat),
    ambiance: Math.round(s.morale),
    mur: max > 0 ? Math.round((s.wallHp / max) * 100) : 0,
    prestige: prestigeCourant(s),
  })
  // le tableau est borné : on oublie les plus vieux relevés, jamais les récents
  if (s.annales.length > MAX_RELEVES) s.annales.splice(0, s.annales.length - MAX_RELEVES)
}

/** contrôle les hauts faits non encore acquis, et sacre ceux qui viennent de tomber */
function verifierHautsFaits(s: GameState): void {
  const snap = snapHautFait(s)
  for (const hf of HAUTS_FAITS) {
    if (s.hautsFaits.includes(hf.id)) continue
    if (!hf.atteint(snap)) continue
    s.hautsFaits.push(hf.id)
    pushToast(s, hf.emoji, `Haut fait : ${hf.titre} (+${hf.points} prestige)`)
    pushReport(s, '🏅', `Haut fait - ${hf.titre}`, [hf.desc, `+${hf.points} points de prestige.`])
  }
}

/** enregistre un fait ponctuel que l'état seul ne raconterait pas */
function noter(s: GameState, cle: string, n = 1): void {
  s.exploits[cle] = (s.exploits[cle] ?? 0) + n
}

// ── Appels au secours et alliances ───────────────────────────────────────────

// ── Diplomatie : ce que la Troade pense de vous ──────────────────────────────

/** relation avec un village - zéro pour celui qu'on n'a jamais approché */
export function relationVillage(s: Pick<GameState, 'relations'>, id: string): number {
  return s.relations?.[id] ?? RELATION_NEUTRE
}

/** statut diplomatique d'un village, tel que l'affiche le panneau */
export function statutDe(s: Pick<GameState, 'relations' | 'alliances'>, id: string): StatutVillage {
  const a = s.alliances?.[id]
  return statutVillage(relationVillage(s, id), !!a, !!a?.mariage)
}

/**
 * Bouger une relation. Un village lié par le sang ne se fâche plus : c'est ce
 * qu'on a payé en donnant un habitant, et le pardon perpétuel en fait partie.
 */
function bougerRelation(s: GameState, id: string, delta: number): void {
  if (delta === 0) return
  if (s.alliances[id]?.mariage && delta < 0) return
  s.relations[id] = borner(relationVillage(s, id) + delta)
}

/**
 * Ce que la côte apprend de vos actes. La Troade est petite : ce qu'on fait à
 * Lesbos se sait à Ténédos avant le soir. C'est ce qui empêche de piller les
 * huit places forte l'une après l'autre sans jamais en payer le prix.
 */
function ondeDiplomatique(s: GameState, sauf: string, delta: number): void {
  for (const v of VILLAGES_CIBLES) {
    if (v.id === sauf) continue
    bougerRelation(s, v.id, delta)
  }
}

/**
 * Une alliance ordinaire ne survit pas à une relation tombée à zéro : celui
 * qu'on a sauvé puis fâché reprend sa parole. Un mariage, lui, tient.
 */
function verifierAlliances(s: GameState, now: number): void {
  for (const [id, a] of Object.entries(s.alliances)) {
    if (a.mariage) continue
    if (relationVillage(s, id) > SEUIL_RUPTURE) continue
    delete s.alliances[id]
    const v = VILLAGES_PAR_ID[id]
    pushToast(s, '💔', `${v?.nom ?? id} reprend sa parole : l’alliance est rompue.`)
    pushReport(s, '💔', `Alliance rompue - ${v?.nom ?? id}`, [
      'On ne tient pas parole à qui ne la tient pas. Plus de tribut, plus de renforts sur vos remparts.',
      'Un présent ou deux suffiraient peut-être à renouer - un mariage, lui, aurait tenu.',
    ])
    noter(s, 'alliancesRompues')
  }
  void now
}

/**
 * Un village de la Troade est assiégé et appelle à l'aide. La fenêtre est
 * courte, il n'y a rien à rafler au bout - mais un allié vaut mieux qu'un
 * grenier plein quand la vague suivante arrive.
 */
function tirerAppelSecours(s: GameState, now: number): void {
  if (s.appelSecours || s.expedition || s.battle || !s.tutorialDone) return
  // assiégé, personne ne sort : on n'appelle pas à l'aide qui ne peut pas venir, et Zeus n'a rien à reprocher
  if (s.mode === 'siege') return
  if (now < s.prochainAppelAt) return
  // seuls les villages ni alliés ni fraîchement pillés appellent le voisin
  const pool = VILLAGES_CIBLES.filter(
    /*
     * ⚠️ `merFermee(s)` ET NON `SAISONS[s.saison].merFermee`, comme partout ailleurs
     * désormais. La grâce « Mer ouverte » de Poséidon lève la saison morte du port,
     * et cette lecture-là de la saison NUE l'ignorait : un joueur qui l'avait payée
     * voyait bien ses nefs partir en hiver, mais aucune île ne l'appelait plus au
     * secours de décembre à mars - la moitié de la Troade devenait muette sans
     * qu'aucun message ne le dise. Troisième et dernière lecture directe de la
     * saison, trouvée en câblant la flotte.
     */
    (v) => !s.alliances[v.id] && (s.expeditions[v.id]?.pillages ?? 0) === 0 && !(v.maritime && merFermee(s)),
  )
  s.prochainAppelAt = now + 7 * 60_000 + Math.random() * 5 * 60_000
  if (pool.length === 0 || armeeTotale(s.army) < 3) return
  /*
   * On n'appelle à l'aide que celui qui peut venir. Le tirage était uniforme sur
   * les huit places fortes : un chef à trois lanciers se voyait offrir la
   * délivrance de la citadelle de Ténédos, dont les assiégeants pèsent 247 - une
   * fenêtre qu'il ne pouvait qu'ignorer, et Zeus comptait son absence.
   */
  const aPortee = appelsAPortee(pool, s.army)
  if (aPortee.length === 0) return
  // le plus fort de ceux qu'on peut délivrer : un secours doit rester un risque
  const v = aPortee.reduce((a, b) => (puissanceAssiegeants(b) > puissanceAssiegeants(a) ? b : a))
  s.appelSecours = { villageId: v.id, expireAt: now + SECOURS_FENETRE_MS }
  pushToast(s, '🤝', `${v.nom} est assiégé et implore votre aide !`)
  pushReport(s, '🤝', `${v.nom} appelle au secours`, [
    `Un coureur arrive, les pieds en sang : une bande armée cerne ${v.nom}.`,
    'Aucun butin à espérer - mais Zeus veille sur qui répond aux suppliants, et un village sauvé n’oublie pas.',
    `La fenêtre se referme dans ${Math.round(SECOURS_FENETRE_MS / 60_000)} minutes.`,
  ])
}

/** l'appel expire : le village tombe, et Zeus a compté qui n'est pas venu */
function expirerAppel(s: GameState, now: number): void {
  if (!s.appelSecours || now < s.appelSecours.expireAt) return
  const v = VILLAGES_PAR_ID[s.appelSecours.villageId]
  s.appelSecours = null
  if (!v) return
  s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 4)
  s.threatMod += 3
  pushReport(s, '🔥', `${v.nom} est tombé`, [
    'Personne n’est venu. Au matin, on a vu la fumée depuis les remparts.',
    'Zeus Xenios protège les suppliants : votre relation avec lui en pâtit (−4).',
    'Une bande de plus rôde dans la région : la menace monte.',
  ])
  pushToast(s, '🔥', `${v.nom} est tombé faute de secours - Zeus s’en souviendra.`)
}

/** les alliés paient tribut, régulièrement et sans qu'on le demande */
function verserTributs(s: GameState, now: number): void {
  const snapM = snapCommerce(s, now)
  for (const [id, a] of Object.entries(s.alliances)) {
    if (now < a.tributAt) continue
    a.tributAt = now + TRIBUT_MS
    const v = VILLAGES_PAR_ID[id]
    if (!v) continue
    /*
     * Un tribut voyage par la route, comme une caravane. Route coupée - mer
     * fermée par l'hiver, menace trop haute sur un long chemin - et il n'arrive
     * pas : on le dit une fois, sans répéter à chaque échéance.
     */
    if (!routeOuverte(id, snapM)) {
      pushReport(s, '🚧', `Le tribut de ${v.nom} n’est pas passé`, [
        raisonRouteFermee(id, snapM) ?? 'La route est coupée.',
        'Rien n’a été perdu : le prochain versement reprendra dès la route rouverte.',
      ])
      continue
    }
    const parts: string[] = []
    // un village lié par le sang verse le double : c'est ce qu'on a acheté
    const mult = a.mariage ? MULT_TRIBUT_MARIAGE : 1
    for (const [r, n] of Object.entries(tributDe(v)) as [ResourceId, number][]) {
      const du = n * mult
      s.resources[r] = clampRes(s, r, s.resources[r] + du)
      parts.push(`+${du} ${RES[r].nom.toLowerCase()}`)
    }
    if (parts.length) {
      pushToast(s, a.mariage ? '💍' : '🤝', `Tribut de ${v.nom} : ${parts.join(', ')}${a.mariage ? ' (parenté)' : ''}`)
    }
  }
}

/** renforts alliés dépêchés sur vos remparts quand l'assaut sonne */
function renfortsAllies(s: GameState): Record<UnitId, number> {
  const out: Record<UnitId, number> = { lancier: 0, archer: 0, hoplite: 0, frondeur: 0, peltaste: 0, belier: 0, char: 0 }
  for (const id of Object.keys(s.alliances)) {
    const v = VILLAGES_PAR_ID[id]
    if (!v) continue
    const r = renfortsDe(v)
    for (const u of UNIT_IDS) out[u] += r[u]
  }
  return out
}

// ── Effets différés ───────────────────────────────────────────────────────────
function appliquerEffetDiffere(s: GameState, eff: PendingEffect, now: number): void {
  switch (eff.type) {
    case 'trahison-refugies': {
      const vol = volerPct(s, 0.25, ['grain', 'bronze'])
      s.pop = Math.max(0, s.pop - 4)
      s.moraleMods.push({ id: uid('m'), label: 'Trahison des réfugiés', delta: -10, expiresAt: now + 8 * 60_000 })
      pushReport(s, '🗡️', 'Les réfugiés ont trahi', [
        'À la nuit tombée, vos « réfugiés » ont vidé les réserves et filé vers les collines.',
        `Perdu : ${vol}.`,
        'Athéna l’avait peut-être murmuré à qui savait l’entendre…',
      ])
      pushToast(s, '🗡️', 'Les réfugiés vous ont trahi !')
      break
    }
    case 'promesse-mutins': {
      if (s.morale < 40) {
        const morts = retirerSoldats(s, 2)
        s.moraleMods.push({ id: uid('m'), label: 'Promesses trahies', delta: -18, expiresAt: now + 10 * 60_000 })
        pushReport(s, '🔥', 'Les promesses n’ont pas suffi', [
          'Les jours meilleurs ne sont pas venus. La colère non plus n’est pas partie.',
          `${morts} soldat(s) ont déserté avec les mutins.`,
        ])
        pushToast(s, '🔥', 'La foule n’a pas oublié vos promesses…')
      } else {
        pushReport(s, '🕊️', 'La parole tenue', [
          'L’ambiance s’est améliorée : les meneurs de la mutinerie déposent leurs torches.',
        ])
      }
      break
    }
    case 'butin-troie': {
      s.resources.bronze = clampRes(s, 'bronze', s.resources.bronze + 120)
      s.resources.grain = clampRes(s, 'grain', s.resources.grain + 60)
      pushReport(s, '🏰', 'La gratitude de Troie', [
        'Un char aux couleurs de Priam livre votre part du butin de la sortie d’Hector.',
        '+120 bronze, +60 grain. Vos soldats reviendront couverts de gloire - ceux qui reviendront.',
      ])
      pushToast(s, '🏰', 'Troie partage le butin : +120 bronze, +60 grain')
      break
    }
  }
}

// ── Fin de bataille défensive ─────────────────────────────────────────────────
/**
 * Les bâtiments encore debout, tels que la bataille les verra.
 *
 * L'agora porte la structure de la **muraille d'acropole** en plus de la sienne :
 * plutôt que de simuler une seconde enceinte avec ses propres pans, on considère
 * que le mur dans le mur et le cœur qu'il ceint tombent ensemble. C'est le même
 * effet pour le joueur — il faut percer les deux — pour un dixième du code.
 */
function ciblesBatiments(s: GameState): CibleBatiment[] {
  const out: CibleBatiment[] = []
  for (const id of BUILDING_IDS) {
    const b = s.buildings[id]
    if (id === 'remparts' || b.level <= 0 || b.ruine) continue
    const max = structureMax(id, b.level) + (id === 'agora' ? hpAcropole(s.defenses.acropole) : 0)
    if (max <= 0) continue
    if (b.hp === undefined) b.hp = max
    if (b.hp <= 0) continue
    out.push({ id, x: BUILDINGS[id].pos.x, y: BUILDINGS[id].pos.y, hp: b.hp, coeur: id === 'agora' })
  }
  return out
}

/**
 * Le pendant offensif : ce que la colonne abat chez l'autre. Pas de ruine à
 * gérer ni d'ouvriers à reclasser - une place forte qu'on démolit n'a plus
 * d'histoire - mais chaque ouvrage tombé doit se DIRE, sans quoi le joueur
 * verrait des jauges descendre sans savoir ce qu'il vient de raser.
 */
function encaisserOuvrages(
  s: GameState,
  ouvrages: Ouvrage[],
  cibles: CibleBatiment[],
  nomPlace: string,
  now: number,
): void {
  for (const c of cibles) {
    const o = ouvrages.find((x) => x.id === c.id)
    if (!o || c.hp >= o.hp) continue
    const debout = o.hp > 0
    o.hp = c.hp
    if (o.hp > 0 || !debout) continue
    if (o.coeur) {
      pushToast(s, '🏴', `${o.nom} de ${nomPlace} s’effondre : la place est prise.`)
    } else {
      pushToast(s, '🔥', `${o.nom} : la proie des flammes.`)
    }
    // la poussière du dessin suit la démolition, même sans plus personne à frapper
    s.expedition?.battle.effects.push({
      id: uid('fx'),
      type: 'breche',
      x: o.x,
      y: o.y,
      until: now + 4000,
    })
  }
}

/**
 * Reporte dans l'état les coups portés aux bâtiments, et tire les conséquences
 * d'un édifice abattu : il tombe en ruine, perd un niveau, et les assaillants
 * emportent ce qu'il contenait. Ses artisans se retrouvent sans poste.
 */
function encaisserBatiments(s: GameState, cibles: CibleBatiment[], now: number): void {
  for (const cible of cibles) {
    // `CibleBatiment.id` est libre depuis que les ouvrages ennemis empruntent la
    // même mécanique : ici on ne traite QUE les édifices du village
    const c = cible as CibleBatiment & { id: BuildingId }
    const b = s.buildings[c.id]
    if (b.hp === undefined || c.hp >= b.hp) continue
    b.hp = c.hp
    if (c.hp > 0 || c.id === 'agora') continue
    /*
     * L'ÉDIFICE S'EFFONDRE - mais plus définitivement. Le joueur devait
     * auparavant le rebâtir entièrement, en repayant le niveau perdu : une
     * caserne abattue coûtait deux fois. Ce qu'un assaut prend désormais, c'est
     * le butin emporté, le moral, et la production le temps du relèvement - pas
     * un chantier à refaire.
     *
     * `niveauAvant` est posé une seule fois : un bâtiment abattu deux fois dans
     * le même assaut - il retombe dès qu'il est relevé - doit remonter au niveau
     * qu'il avait AVANT l'attaque, pas au niveau intermédiaire.
     *
     * Et l'on ne débauche plus ses artisans. Ils attendent sur les décombres :
     * les renvoyer obligeait le joueur à refaire toutes ses affectations après
     * chaque assaut, pour un village qui va se relever tout seul en cinq
     * secondes. Un édifice en ruine ne produit rien de toute façon.
     */
    b.ruine = true
    if (b.niveauAvant === undefined) b.niveauAvant = b.level
    const perdu = BUILDINGS[c.id].nom
    b.level = Math.max(0, b.level - 1)
    b.hp = structureMax(c.id, b.level)
    const vol = volerPct(s, 0.06)
    s.moraleMods.push({ id: uid('m'), label: `${perdu} en ruine`, delta: -6, expiresAt: now + 8 * 60_000 })
    pushToast(s, '🔥', `${perdu} s’effondre ! Les pillards emportent ${vol}.`)
  }
}

/**
 * Met sur pied l'assaut annoncé : renforts alliés, garnison, fronts, champion,
 * héros et bénédictions en cours.
 *
 * Extrait du tick parce que DEUX calendriers y mènent désormais - celui du bac à
 * sable, qui laisse une fenêtre d'alerte, et celui du siège sans fin, qui envoie
 * la vague suivante dès que le répit s'achève. La bataille doit être la même dans
 * les deux cas, sinon le mode siège serait un autre jeu.
 */
function lancerAssaut(s: GameState, now: number): void {
      // un assaut se joue en temps réel : on repose ×1 DANS l'état, pas seulement
      // dans le calcul, pour que le règne ne bondisse pas au rapport de bataille
      s.vitesse = 1
      const bh = bonusHeros(s)
      // la fureur d’Arès de la saison : le rite s’ajoute aux passifs, il ne les remplace pas
      const hecDeg =
        bonusHecatombe(s.hecatombe, now, s.createdAt).degatsPct + effetsChef(s.dynastie?.chef?.traits).degatsPct
      // les alliés dépêchent des hommes : ils tomberont avant les vôtres
      const renf = renfortsAllies(s)
      const totalRenf = UNIT_IDS.reduce((a, u) => a + renf[u], 0)
      s.renfortsEngages = totalRenf > 0 ? renf : null
      if (totalRenf > 0) {
        pushToast(s, '🤝', `${totalRenf} combattant${totalRenf > 1 ? 's' : ''} envoyé${totalRenf > 1 ? 's' : ''} par vos alliés prennent place sur les remparts.`)
      }
      s.battle = creerBataille({
        attaquants: s.incomingWave!,
        // votre garnison ET les renforts alliés, unité par unité : les
        // six types y passent, y compris ceux qu'un allié n'envoie jamais
        defenseurs: troupes(
          Object.fromEntries(UNIT_IDS.map((u) => [u, s.army[u] + (renf[u] ?? 0)])) as Record<UnitId, number>,
        ),
        wallLevel: s.buildings.remparts.level,
        now,
        geo: GEO_VILLAGE,
        campJoueur: 'defense',
        tours: s.tours,
        redoute: s.buildings.redoute.level,
        fronts: frontsAnnonces(s),
        wallHpTotal: s.wallHp,
        // les alliés ferment la ligne, à leurs couleurs : on doit voir
        // qui est venu mourir pour vos murs
        renforts: totalRenf > 0 ? renf : undefined,
        // la fureur d'Arès s'ajoute aux passifs des héros
        bonusAtkJoueur: 1 + bh.degatsMeleePct + bonusFaveurs(s).degatsPct + hecDeg,
        // `gardeDuCorpsPct` porte désormais la valeur ANNONCÉE au joueur :
        // plus de division cachée par deux entre la fiche et l'usage
        reducJoueur: 1 - bh.gardeDuCorpsPct,
        // l'Ébranleur du sol allonge le tir des tours
        porteeTours: 1 + bonusFaveurs(s).porteePct,
        // le nom annoncé par les éclaireurs marche bien en tête de colonne
        champion: s.incomingChampion ? CHAMPION_PAR_ID[s.incomingChampion] : undefined,
        // les héros ne regardent pas depuis les murs : ils descendent
        herosPresents: herosAuCombat(s, now),
      })
      /*
       * LE PLAN DE DÉFENSE ENTRE EN VIGUEUR ICI, et nulle part ailleurs. Les pans
       * sont NOMMÉS dans le plan ('nord') et NUMÉROTÉS dans la bataille : la
       * traduction a besoin des secteurs réellement assaillis, donc de la bataille
       * déjà construite. Un pan qui n'est pas assailli ce soir est laissé de côté -
       * ces hommes reprennent la consigne ordinaire plutôt que d'aller tenir un
       * autre mur, où ils manqueraient là où l'on cogne.
       */
      s.battle.ordres = ordresDefense(s.planDefense, s.battle.secteurs)
      /*
       * Et les héros, NOMMÉMENT. Ils ne peuvent pas passer par `ordres.secteurs`,
       * qui est indexé par TYPE d'unité : le moteur les compte comme des hoplites,
       * donc y écrire le pan d'Hector y enverrait aussi les trente hoplites - et
       * déplacerait Ajax avec lui. Chacun est donc posté à son nom.
       */
      appliquerPlanHeros(s.battle, s.planDefense)
      if (s.buildings.ferme.level > 0) {
        s.resources.grain = Math.max(0, s.resources.grain * 0.97) // champs piétinés
      }
}

/**
 * Exécute une calamité divine. Elle ne détruit jamais complètement : un dieu
 * offensé punit, il n'efface pas la partie - d'où les planchers à 1 point de
 * structure. Ce qui doit faire mal, c'est la répétition, pas le coup unique.
 */
/**
 * L'instantané que le marché lit. Il vit dans le store et non dans commerce.ts
 * parce qu'il dépend de `merFermee`, qui dépend des grâces et de la saison :
 * l'importer là-bas nous rendrait le cycle.
 */
/** l'instantané que lisent les éclaireurs : leur rapport doit être VRAI */
function snapEspions(s: GameState, now: number) {
  return snapEspion({
    now,
    threat: s.threat,
    saison: s.saison,
    meteo: s.meteo,
    incomingWave: s.incomingWave,
    incomingFronts: s.incomingFronts,
    incomingChampion: s.incomingChampion,
    nextAttackAt: s.nextAttackAt,
    oisifs: oisifs(s).map((v) => ({ id: v.id, nom: v.nom })),
    herosActifs: HERO_IDS.filter((h) => s.heros[h]?.recrute && !s.heros[h]?.mort),
    graces: s.graces ?? [],
    reliques: vitrineEffective(s.reliquesExposees ?? [], s.buildings.temple.level),
    expeditions: s.expeditions,
    relations: s.relations ?? {},
    alliances: s.alliances ?? {},
    espions: s.espions ?? [],
    resources: s.resources,
  })
}

function snapCommerce(s: GameState, now: number): SnapCommerce {
  return {
    now,
    saison: s.saison,
    meteo: s.meteo,
    merFermee: merFermee(s),
    menace: s.threat ?? 0,
    secheresse: now < (s.droughtUntil ?? 0),
    // ce qu'il faut rebâtir fait monter la pierre : ruines et pans effondrés
    ruines: BUILDING_IDS.filter((b) => s.buildings[b].ruine).length + (s.brechesMur?.length ?? 0),
    port: s.buildings.port.level,
    relations: s.relations ?? {},
    alliances: s.alliances ?? {},
    cours: s.cours ?? coursInitiaux(),
  }
}

/**
 * L'instantané que la flotte lit. Il vit dans le store et non dans `flotte.ts`
 * parce qu'il dépend de `merFermee`, qui dépend des grâces et de la saison :
 * l'importer là-bas nous rendrait le cycle - c'est la même raison qui a mis
 * `snapCommerce` ici.
 */
function snapFlotte(s: GameState, now: number): SnapFlotte {
  return { port: s.buildings.port.level, flotte: flotteSaine(s), merFermee: merFermee(s), now }
}

/**
 * LA FLOTTE SE RECOMPOSE AVANT QU'ON LA LISE, en un seul endroit.
 *
 * Le tick la lit quatre fois par seconde et six actions y touchent : un `?? []`
 * semé dans quinze endroits aurait fini par en oublier un, et le jour où un
 * fichier repris à la main porte `flotte: null` sous cette clé, c'est le battement
 * entier qui tombe. Une fonction, appelée partout, et l'état est toujours sain.
 */
function flotteSaine(s: GameState): EtatFlotte {
  if (!s.flotte || typeof s.flotte !== 'object') s.flotte = flotteVide()
  if (!Array.isArray(s.flotte.coques)) s.flotte.coques = []
  if (!Array.isArray(s.flotte.chantiers)) s.flotte.chantiers = []
  return s.flotte
}

/**
 * LES RETENUES ORPHELINES, rendues à chaque battement.
 *
 * Une coque retenue par un convoi déjà résolu, ou par une colonne qui n'existe
 * plus, serait immobilisée POUR TOUJOURS - et le joueur lirait « il vous manque
 * une nef » en en possédant trois, sans aucun moyen de comprendre ni de corriger.
 * C'est la contrepartie de la retenue par référence : la référence est robuste au
 * temps qui s'accélère, elle ne l'est pas à la disparition de l'objet référencé.
 *
 * ⚠️ ON NE TOUCHE QUE LES DEUX MOTIFS DE CE SYSTÈME. Une coque retenue par un
 * blocus ou par une colonie appartient à un autre système, qui la rendra
 * lui-même : la balayer ici serait rendre une coque que personne n'a rappelée, et
 * la colonie se retrouverait sans la nef qui la relie au continent.
 */
function veillerFlotte(s: GameState): void {
  const f = flotteSaine(s)
  if (retenues(f, PAR_ESCORTE).length > 0) {
    const vivantes = new Set((s.caravanes ?? []).map((c) => c.id))
    f.coques = f.coques.map((c) =>
      c.retenue?.par === PAR_ESCORTE && !vivantes.has(c.retenue.ref ?? '') ? { ...c, retenue: null } : c,
    )
  }
  if (!s.expedition && retenues(f, PAR_COLONNE).length > 0) {
    f.coques = relacher(f.coques, PAR_COLONNE)
  }
}

/**
 * LES COQUES RENTRENT - OU NE RENTRENT PAS.
 *
 * Les trois causes se cumulent en UN SEUL tirage par coque (`partPerte`, qui les
 * compose en probabilité de survie et non en somme) : la mer prend son dû même
 * après un triomphe, un raid manqué se rembarque sous les traits, et le détroit
 * forcé hors saison ne pardonne pas au retour. Le pire cas laisse 44 % de chaque
 * coque au fond. C'est ce qui fait FONDRE la flotte - sans quoi elle serait un
 * achat unique, et le système mourrait au bout de dix minutes.
 */
function rentrerFlotte(s: GameState, victoire: boolean): void {
  const f = flotteSaine(s)
  const engagees = retenues(f, PAR_COLONNE)
  if (engagees.length === 0) return
  const circonstances = { echec: !victoire, hiver: !!s.expedition?.detroitForce }
  const perdues = naufrages(
    engagees,
    partPerte(circonstances),
    engagees.map(() => Math.random()),
  )
  f.coques = relacher(couler(f.coques, perdues), PAR_COLONNE)
  if (perdues.length > 0) {
    const coulees = engagees.filter((c) => perdues.includes(c.id))
    const recit = recitNaufrage(coulees, circonstances)
    pushReport(s, '🌊', `Coques perdues (${coulees.length})`, [
      ...recit,
      `Il vous reste ${nbCoques(f)} coque${nbCoques(f) > 1 ? 's' : ''} au port.`,
    ])
    pushToast(s, '🌊', recit[0])
  }
}

/** le temps de panser un édifice à demi mort : une journée de jeu dure huit minutes, il en faut deux */
export const REPARATION_MS = 120_000

/**
 * La paix répare ce que l'assaut a entamé.
 *
 * Un édifice ABATTU se relevait seul en cinq secondes, mais un édifice seulement
 * ENTAMÉ gardait ses plaies pour toujours : rien ne remontait `hp`, sinon un
 * chantier de niveau supérieur. Au niveau 4 il n'y en a plus, et la même ferme
 * tombait un peu plus vite à chaque vague sans que rien ne le dise.
 */
function panserStructures(s: GameState, ms: number): void {
  if (s.battle || ms <= 0) return
  for (const id of BUILDING_IDS) {
    const b = s.buildings[id]
    if (id === 'remparts' || b.hp === undefined || b.ruine || b.level <= 0) continue
    const max = structureMax(id, b.level) + (id === 'agora' ? hpAcropole(s.defenses.acropole) : 0)
    if (b.hp < max) b.hp = Math.min(max, b.hp + (max * ms) / REPARATION_MS)
  }
}

export function appliquerCalamite(s: GameState, e: EffetCalamite, now: number): void {
  switch (e.type) {
    case 'foudre': {
      const b = s.buildings[e.batiment]
      const max = structureMax(e.batiment, b.level)
      b.hp = Math.max(1, (b.hp ?? max) - e.degats)
      break
    }
    case 'ruine': {
      const b = s.buildings[e.batiment]
      b.level = Math.max(0, b.level - 1)
      b.ruine = true
      b.hp = structureMax(e.batiment, b.level)
      // le niveau est perdu pour de bon, mais le village déblaie : sans cela l'édifice restait en ruine tout en produisant
      if (b.level > 0 && b.targetLevel === undefined) {
        b.niveauAvant = b.level
        b.targetLevel = b.level
        b.busyUntil = now + RELEVEMENT_MS
      }
      for (const v of s.villageois) if (v.poste === e.batiment) v.poste = null
      break
    }
    case 'seisme':
      s.wallHp = Math.max(1, Math.round(s.wallHp * (1 - e.part)))
      break
    case 'serment-rompu': {
      // on ne rompt jamais une parenté scellée par mariage : elle est irréversible
      const rompable = Object.keys(s.alliances ?? {}).find((id) => !s.alliances?.[id]?.mariage)
      if (rompable) {
        delete s.alliances[rompable]
        s.relations[rompable] = Math.max(-100, (s.relations[rompable] ?? 0) - 45)
      }
      break
    }
    case 'mer-fermee':
      s.malusDivins.merFermeeJusqua = e.jusqua
      break
    case 'sagesse-retiree':
      s.malusDivins.sagesseJusqua = e.jusqua
      break
    case 'maladresse':
      s.malusDivins.maladresseJusqua = e.jusqua
      s.malusDivins.maladressePart = e.part
      break
    case 'tours-aveugles':
      s.malusDivins.toursJusqua = e.jusqua
      s.malusDivins.toursPart = e.part
      break
    case 'desertion':
      s.army[e.unite] = Math.max(0, s.army[e.unite] - e.nombre)
      break
    case 'panique':
      s.malusDivins.paniqueJusqua = e.jusqua
      s.malusDivins.paniquePart = e.part
      break
    case 'rixe':
      s.moraleMods.push({ id: uid('m'), label: 'Rixe', delta: e.delta, expiresAt: now + 6 * 60_000 })
      break
  }
}

/** cinq secondes de gravats déblayés, et le village se relève */
export const RELEVEMENT_MS = 5000

/**
 * LE VILLAGE SE RELÈVE SEUL. Un édifice abattu pendant l'assaut n'est plus un
 * chantier à repayer : dès que l'ennemi a tourné les talons, les habitants
 * remontent ce qui est tombé et l'édifice retrouve le niveau qu'il avait avant
 * l'attaque.
 *
 * On emprunte le CHANTIER ordinaire (`targetLevel` + `busyUntil`) plutôt que
 * d'inventer un second mécanisme : le joueur voit alors l'échafaudage et la
 * progression qu'il connaît déjà, la carte n'a rien de neuf à apprendre, et
 * l'achèvement passe par le code qui pose `hp` et efface `ruine`. Cinq secondes,
 * assez pour qu'on VOIE le village se relever, trop peu pour qu'on attende.
 *
 * Ce qu'un assaut coûte encore : le butin emporté, le moral, et la production
 * pendant qu'il est à terre. C'est le chantier qu'on ne fait plus payer deux fois.
 */
function releverRuines(s: GameState, now: number): void {
  for (const id of BUILDING_IDS) {
    const b = s.buildings[id]
    if (!b.ruine) continue
    // une vieille sauvegarde peut porter la ruine d'une calamité, sans niveau d'avant : on la déblaie telle quelle
    if (b.niveauAvant === undefined) {
      if (b.level <= 0) continue
      b.niveauAvant = b.level
    }
    // un chantier que le joueur avait lancé pendant l'assaut a la priorité : on
    // ne va pas ramener un édifice au niveau d'hier alors qu'il monte au suivant
    if (b.targetLevel !== undefined) continue
    b.targetLevel = b.niveauAvant
    b.busyUntil = now + RELEVEMENT_MS
  }
}

/*
 * Les chantiers qui comptent dans la limite de deux. Un RELÈVEMENT n'en est pas
 * un : le village remonte tout seul ce que l'assaut a jeté à terre, sans qu'on
 * y affecte d'ouvriers. Le compter interdirait au joueur de bâtir pendant les
 * cinq secondes qui suivent chaque attaque - et davantage si trois édifices sont
 * tombés, où il aurait lu « déjà 2 chantiers » sans en avoir lancé un seul.
 */
export function chantiersMenes(s: Pick<GameState, 'buildings'>): number {
  return BUILDING_IDS.filter((x) => s.buildings[x].targetLevel !== undefined && !s.buildings[x].ruine).length
}

function finirBataille(s: GameState, victoire: boolean, fuite: boolean, now: number): void {
  const b = s.battle
  if (!b) return
  releverRuines(s, now)
  const pertes = pertesDefense(b)
  const lignes: string[] = []
  // les héros tombés sont relevés blessés, jamais rayés de l'effectif
  relverHerosTombes(s, b, now)
  // les renforts alliés meurent en premier : c'est tout l'intérêt d'un allié
  const renf = s.renfortsEngages
  let alliesTombes = 0
  // « Prudence » : une part des tombés n'est que blessée, et rentre au village
  const epargne = bonusFaveurs(s).epargnePct
  let releves = 0
  for (const [u, n] of Object.entries(pertes) as [UnitId, number][]) {
    const parAllies = Math.min(n, renf?.[u] ?? 0)
    alliesTombes += parAllies
    const brut = n - parAllies
    const rendus = epargne > 0 ? Math.round(brut * epargne) : 0
    releves += rendus
    const miens = brut - rendus
    if (miens > 0) {
      s.army[u] = Math.max(0, s.army[u] - miens)
      lignes.push(`${miens} ${UNITS[u].nom.toLowerCase()}${miens > 1 ? 's' : ''} tombé(s)`)
    }
  }
  if (releves > 0) {
    lignes.push(`${releves} blessé${releves > 1 ? 's' : ''} relevé${releves > 1 ? 's' : ''} par la prudence d’Athéna.`)
  }
  if (alliesTombes > 0) {
    lignes.push(`${alliesTombes} allié${alliesTombes > 1 ? 's' : ''} sont tombés pour vos murs.`)
  }
  s.renfortsEngages = null
  const morts = b.fighters.filter((f) => f.camp === 'attaque' && f.hp <= 0).length
  const fuyards = b.fighters.filter((f) => f.camp === 'attaque' && f.etat === 'mort' && f.hp > 0).length
  fuite = fuite || fuyards > 0

  if (victoire) {
    s.stats.repousses++
    s.threatMod -= 5
    /*
     * ── PORTE DE LA FIÈVRE : LE CHARNIER DEVANT LE MUR ──
     * C'est celle de l'Iliade, et la plus meurtrière (souche `camp`, mortalité
     * ×1,5). Une victoire n'est donc plus gratuite : on brûle les corps au vent,
     * ou l'on paie le mois suivant. Huit pour cent par assaut repoussé, corrigés
     * de l'hygiène - et le répit de huit journées borne la fréquence, de sorte
     * que cela reste un événement de règne et non un tracas de tous les quarts
     * d'heure.
     */
    if (Math.random() < risquePorte('camp', snapEpidemie(s))) entrerFievre(s, 'camp')
    /*
     * En siège, une vague repoussée compte les points et ouvre le répit suivant.
     * C'est ici et nulle part ailleurs que le score s'écrit : la durée mesurée est
     * celle de la bataille, pas celle du répit.
     */
    if (s.mode === 'siege' && s.siege && !s.siege.fini) {
      const tombes = Object.values(pertes).reduce((a, n) => a + (n ?? 0), 0)
      Object.assign(s.siege, apresVague(s.siege, tombes, now - b.startedAt, now))
      s.nextAttackAt = s.siege.prochaineAt
      s.recordSiege = Math.max(s.recordSiege ?? 0, s.siege.tenues)
    }
    // ce que le compteur d'assauts ne dit pas : la manière
    const sansPerte = Object.keys(pertes).length === 0
    const murIntact = b.secteurs.every((sec) => !sec.breche)
    if (sansPerte) noter(s, 'assautSansPerte')
    if (sansPerte && b.secteurs.length >= 3) noter(s, 'assautTroisFronts')
    if (murIntact) noter(s, 'assautMurIntact')
    const rec = s.defRecompense ?? { bronze: 20, faveur: 8, bonus: false }
    const mult = rec.bonus ? 1.25 : 1
    const bronze = Math.round(rec.bronze * mult)
    const faveur = Math.round(rec.faveur * mult)
    s.resources.bronze = clampRes(s, 'bronze', s.resources.bronze + bronze)
    s.faveur = Math.min(FAVEUR_MAX, s.faveur + faveur)
    s.moraleMods.push({ id: uid('m'), label: 'Victoire éclatante', delta: 10, expiresAt: now + 10 * 60_000 })
    const r = pushReport(s, '🏆', fuite ? 'L’ennemi est en déroute !' : 'Assaut repoussé !', [
      `La bande (${descVague(b.wave)}) a été ${fuite ? 'mise en fuite' : 'anéantie'} : ${morts} assaillants abattus${fuyards ? `, ${fuyards} en fuite` : ''}.`,
      lignes.length ? `Vos pertes : ${lignes.join(', ')}.` : 'Aucune perte dans vos rangs - les aèdes chanteront ce jour.',
      `Récompense : +${bronze} bronze, +${faveur} faveur${rec.bonus ? ' (bonus d’audace +25 %)' : ''}. Ambiance +10.`,
    ])
    s.battleReport = r
    // la salve de victoire : trois secondes de lauriers par-dessus la scène
    s.victoire = {
      at: now,
      type: 'defense',
      etoiles: sansPerte ? 3 : murIntact ? 2 : 1,
      detail: sansPerte ? 'Pas un homme perdu' : fuite ? 'L’ennemi en déroute' : 'Assaut repoussé',
    }
  } else {
    s.stats.perdus++
    s.threatMod -= 15
    // le Palladion est tombé : le siège se clôt sur son bilan, et le record reste
    if (s.mode === 'siege' && s.siege) {
      Object.assign(s.siege, cloreSiege(s.siege))
      s.recordSiege = Math.max(s.recordSiege ?? 0, s.siege.tenues)
    }
    const vol = volerPct(s, 0.3)
    s.moraleMods.push({ id: uid('m'), label: 'Village pillé', delta: -14, expiresAt: now + 10 * 60_000 })
    const r = pushReport(s, '💀', 'Le village a été pillé', [
      `Les assaillants (${descVague(b.wave)}) ont enfoncé vos défenses.`,
      lignes.length
        ? `Vos pertes : ${lignes.join(', ')}.`
        : b.fighters.some((f) => f.camp === 'defense')
          ? 'Vos défenseurs ont été balayés.'
          : 'Pas un soldat ne gardait les murs.',
      `Pillé : ${vol}. Ambiance −14.`,
      'Repus de butin, ils vous laisseront tranquilles… un temps.',
    ])
    s.battleReport = r
  }
  // un coureur part vers le camp : la ligne au loin apprend ce qui s'est passé ici
  nouvelleAuCamp(s, victoire)
  // les héros présents apprennent de chaque assaut - même perdu, mais moins
  gagnerXp(s, victoire ? XP_ASSAUT_REPOUSSE : Math.round(XP_ASSAUT_REPOUSSE * 0.4))
  // Achille ne supporte pas d'avoir regardé la bataille sans y entrer
  const ach = s.heros.achille
  if (ach?.recrute && !ach.mort) {
    ach.inactif++
    if (ach.inactif >= 2) {
      ach.inactif = 0
      const malus = HEROS.achille.passif.maloraleSiInactif ?? 8
      s.moraleMods.push({ id: uid('m'), label: 'Achille sous sa tente', delta: -malus, expiresAt: now + 8 * 60_000 })
      pushToast(s, '⚔️', 'Deux assauts sans lâcher Achille : la troupe murmure, le moral tombe.')
    }
  }

  // les pans tombés restent à terre : le village vit avec ses brèches jusqu'à
  // ce qu'on paie la pierre pour les relever
  s.brechesMur = s.buildings.remparts.level > 0 ? b.secteurs.filter((sec) => sec.breche).map((sec) => sec.angle) : []
  if (s.brechesMur.length > 0) {
    pushToast(s, '🧱', `${s.brechesMur.length} pan${s.brechesMur.length > 1 ? 's' : ''} de mur à terre - réparez avant le prochain assaut.`)
  }

  s.battle = null
  s.warned = false
  s.incomingWave = null
  s.incomingFronts = null
  s.incomingChampion = null
  s.defRecompense = null
  s.nextAttackAt = now + ASSAUT_MIN_MS + Math.random() * (ASSAUT_MAX_MS - ASSAUT_MIN_MS)
}

// ── Fin d'expédition ──────────────────────────────────────────────────────────
function finirExpedition(s: GameState, v: VillageCible, victoire: boolean, now: number): void {
  const exp = s.expedition
  if (!exp) return
  const b = exp.battle
  const lignes: string[] = []
  // un héros mis à terre au loin rentre blessé, pas mort
  relverHerosTombes(s, b, now)

  /*
   * LES COQUES RENTRENT - ET L'ON COMPTE LES CALES AVANT DE LES RENDRE.
   *
   * Ici, en tête, et jamais dans les branches qui suivent : celle du SECOURS sort
   * par un `return`, et la flotte y serait restée en mer pour toujours, retenue par
   * une expédition qui n'existe plus. Un seul point de retour, quelle que soit
   * l'issue - c'est la même leçon que `veuvage` pour un habitant qui part.
   *
   * `nefsPortees` se lit AVANT `rentrerFlotte` parce que c'est lui qui majore le
   * butin plus bas : les cales rendues - ou coulées - ne sont plus là pour être
   * comptées.
   */
  const nefsPortees = retenues(flotteSaine(s), PAR_COLONNE).filter((c) => c.type === 'nef').length
  rentrerFlotte(s, victoire)

  // survivants (les fuyards hp>0 rentrent au village) - et ceux qu'Énée arrache
  // à la déroute : sa capacité ne joue qu'une fois, et seulement sur une défaite
  const partEnee = !victoire && s.sauverTroupes > 0 ? s.sauverTroupes : 0
  let envoyesTotal = 0
  let mortsTotal = 0
  let sauvesParEnee = 0
  const pertesTxt: string[] = []
  // « Prudence » : on relève les blessés au lieu de les laisser sur le champ
  const epargne = bonusFaveurs(s).epargnePct
  let relevesTotal = 0
  for (const u of UNIT_IDS) {
    const envoyes = exp.envoyes[u] ?? 0
    if (envoyes === 0) continue
    envoyesTotal += envoyes
    const morts = b.fighters.filter((f) => f.camp === 'attaque' && f.type === u && f.etat === 'mort' && f.hp <= 0).length
    const debout = Math.max(0, envoyes - morts)
    const releves = epargne > 0 ? Math.round(morts * epargne) : 0
    relevesTotal += releves
    const rentrent = Math.max(debout + releves, partEnee > 0 ? Math.round(envoyes * partEnee) : 0)
    // ce qu'Énée arrache en plus de ce que la déesse a déjà sauvé
    sauvesParEnee += Math.max(0, rentrent - debout - releves)
    const perdus = envoyes - rentrent
    mortsTotal += perdus
    s.army[u] += rentrent
    if (perdus > 0) pertesTxt.push(`${perdus} ${UNITS[u].nom.toLowerCase()}${perdus > 1 ? 's' : ''}`)
  }
  if (partEnee > 0) s.sauverTroupes = 0
  const noteEpargne =
    relevesTotal > 0
      ? ` La prudence d’Athéna en a fait relever ${relevesTotal} au lieu de les laisser au sol.`
      : ''

  const etat = s.expeditions[v.id]
  const deja = etat?.etoiles ?? 0
  const pillages = etat?.pillages ?? 0
  const secours = exp.intention === 'secours'

  // ── secours : rien à rafler, mais un allié pour la suite ──
  if (secours) {
    const etoiles = victoire ? etoilesPour(mortsTotal, envoyesTotal) : 0
    s.expeditions[v.id] = { etoiles: Math.max(deja, etoiles), dernierRaid: now, pillages }
    if (victoire) {
      noter(s, 'secours')
      s.alliances[v.id] = { depuis: now, tributAt: now + TRIBUT_MS }
      // la côte entière apprend qu'on est venu : lever un siège vaut du crédit partout
      bougerRelation(s, v.id, GAIN_SECOURS)
      ondeDiplomatique(s, v.id, GAIN_SECOURS_VOISINS)
      s.gods.zeus.relation = Math.min(100, s.gods.zeus.relation + 12)
      s.gods.athena.relation = Math.min(100, s.gods.athena.relation + 7)
      s.moraleMods.push({ id: uid('m'), label: 'Le village sauvé', delta: 9, expiresAt: now + 12 * 60_000 })
      gagnerXp(s, XP_EXPEDITION + etoiles * XP_PAR_ETOILE)
      const trib = (Object.entries(tributDe(v)) as [ResourceId, number][])
        .map(([r, n]) => `${n} ${RES[r].nom.toLowerCase()}`)
        .join(', ')
      const renf = renfortsDe(v)
      lignes.push(
        `Le siège de ${v.nom} est levé ! ${'★'.repeat(etoiles)}${'☆'.repeat(3 - etoiles)}`,
        'Aucun butin : on ne pille pas ceux qu’on vient de sauver.',
        pertesTxt.length ? `Vos pertes : ${pertesTxt.join(', ')}.${noteEpargne}` : 'Pas un homme perdu - les aèdes s’en empareront.',
        `${v.nom} devient votre allié : tribut de ${trib} toutes les ${Math.round(TRIBUT_MS / 60_000)} min, et ${UNIT_IDS.filter((u) => renf[u] > 0).map((u) => `${renf[u]} ${UNITS[u].nom.toLowerCase()}${renf[u] > 1 ? 's' : ''}`).join(', ')} en renfort à chaque assaut.`,
        'Zeus +12, Athéna +7, ambiance +9.',
      )
      exp.result = { victoire: true, etoiles, lignes }
      s.victoire = { at: now, type: 'expedition', etoiles, detail: `${v.nom} délivré` }
      pushReport(s, '🤝', `Secours porté - ${v.nom}`, lignes)
    } else {
      s.moraleMods.push({ id: uid('m'), label: 'Secours manqué', delta: -8, expiresAt: now + 10 * 60_000 })
      s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 3)
      gagnerXp(s, Math.round(XP_EXPEDITION * 0.4))
      lignes.push(
        `Vos hommes n’ont pas percé les lignes qui étranglent ${v.nom}.`,
        pertesTxt.length ? `Vos pertes : ${pertesTxt.join(', ')}.${noteEpargne}` : 'Vos troupes ont dû refluer.',
        ...(sauvesParEnee > 0 ? [`Énée couvre la retraite : ${sauvesParEnee} homme(s) rentrent quand même.`] : []),
        'Mourir pour rien reste mourir : ambiance −8, Zeus −3.',
      )
      exp.result = { victoire: false, etoiles: 0, lignes }
      pushReport(s, '🤝', `Secours manqué - ${v.nom}`, lignes)
    }
    if (s.appelSecours?.villageId === v.id) s.appelSecours = null
    return
  }

  if (victoire) {
    const etoiles = etoilesPour(mortsTotal, envoyesTotal)
    // « Soif de bronze » : ce qu'on prend par la lance, Arès veut qu'on le prenne entier
    /*
     * SAC EN RÈGLE. Percer et tuer suffisait au butin plein ; une place laissée
     * debout rapportait autant qu'une place rasée, et les jauges des ouvrages
     * n'auraient été qu'un ornement. Chaque ouvrage abattu ajoute donc sa part -
     * jusqu'à un quart de butin en plus quand il ne reste rien à brûler.
     */
    const rase = partAbattue(exp.ouvrages ?? [])
    const mult =
      (deja > 0 ? BUTIN_REPETE : 1) *
      (1 +
        bonusHeros(s).butinPct +
        bonusFaveurs(s).butinPct +
        // le sang sur l'autel d'Arès : la saison où l'on pille
        bonusHecatombe(s.hecatombe, Date.now(), s.createdAt).butinPct +
        // et le tempérament du chef : le pillard rapporte, le laboureur non
        effetsChef(s.dynastie?.chef?.traits).butinPct +
        // les cales de la flotte : on ne rapporte que ce qu'on peut charger, et sans
        // elles la moitié du sac reste sur la grève
        nefsPortees * BUTIN_PAR_NEF +
        rase * 0.25)
    const pris = Object.fromEntries(
      (Object.entries(v.butin) as [ResourceId, number][]).map(([r, n]) => [r, Math.round(n * mult)]),
    ) as Partial<Record<ResourceId, number>>
    const butinTxt = (Object.entries(pris) as [ResourceId, number][]).map(([r, n]) => `+${n} ${RES[r].nom.toLowerCase()}`)
    const resteDehors = engranger(s, pris)
    gagnerXp(s, XP_EXPEDITION + etoiles * XP_PAR_ETOILE)
    s.gods.ares.relation = Math.min(100, s.gods.ares.relation + 4)
    // Zeus protège l'hôte et le suppliant : piller se paie auprès de lui
    s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 5)
    s.threatMod += 4
    s.moraleMods.push({ id: uid('m'), label: 'Raid victorieux', delta: 6, expiresAt: now + 8 * 60_000 })
    s.expeditions[v.id] = { etoiles: Math.max(deja, etoiles), dernierRaid: now, pillages: pillages + 1 }
    /*
     * ── PORTE DE LA FIÈVRE : LE BUTIN ──
     * Ce qu'on rapporte d'une ville prise n'est pas seulement du bronze : les
     * linges et les jarres viennent avec. Une chance sur dix, corrigée de
     * l'hygiène du village. C'est le seul contrepoids SANITAIRE du raid - Zeus
     * retirait déjà cinq points de relation, mais rien ne touchait au village
     * lui-même, et piller restait la stratégie la moins risquée du jeu.
     */
    if (Math.random() < risquePorte('butin', snapEpidemie(s))) entrerFievre(s, 'butin')
    /*
     * Une relique, parfois. Elle ne fait RIEN tant qu'elle dort au magasin : il
     * faut lui donner une niche du temple, et le temple en compte moins qu'on
     * n'en rapporte. C'est là tout l'intérêt - choisir ce qu'on expose.
     */
    const trouvee = butinRelique(v.id, etoiles, Math.random(), s.reliques)
    if (trouvee) {
      s.reliques.push(trouvee)
      const def = RELIQUE_PAR_ID[trouvee]
      pushReport(s, def.emoji, `Relique : ${def.nom}`, [
        def.desc,
        'Elle ne rayonnera qu’exposée dans une niche du temple.',
      ])
      pushToast(s, def.emoji, `Relique rapportée : ${def.nom}`)
    }
    /*
     * Piller un allié rompt l'alliance sur-le-champ - et cela se retient. Un
     * mariage ne protège pas de cela : on peut trahir sa propre parenté, cela
     * coûte simplement bien plus cher auprès de toute la côte.
     */
    const trahison = !!s.alliances[v.id]
    if (trahison) noter(s, 'trahisons')
    delete s.alliances[v.id]
    // ce qu'on fait à l'un, les sept autres l'apprennent avant le soir
    bougerRelation(s, v.id, COUT_PILLAGE)
    ondeDiplomatique(s, v.id, trahison ? COUT_TRAHISON_VOISINS : COUT_PILLAGE_VOISINS)
    if (trahison) {
      // le sang trahi ne se rachète pas d'un présent
      s.relations[v.id] = -100
    }
    lignes.push(
      `${v.nom} est tombé ! ${'★'.repeat(etoiles)}${'☆'.repeat(3 - etoiles)}`,
      `Butin : ${butinTxt.join(', ')}${deja > 0 ? ' (village déjà pillé : butin réduit)' : ''}.`,
      ...(resteDehors ? [resteDehors] : []),
      ...(rase > 0
        ? [
            `${Math.round(rase * 100)} % des ouvrages de la place ont été abattus : +${Math.round(rase * 25)} % de butin.`,
          ]
        : []),
      pertesTxt.length ? `Vos pertes : ${pertesTxt.join(', ')}.${noteEpargne}` : 'Aucune perte - un triomphe digne d’Achille.',
      `Arès +4, ambiance +6 - mais Zeus Xenios −5, et la région retient votre nom (menace +4).`,
      `Ils s’en souviendront : à votre prochaine visite, la garnison sera plus fournie (${pillages + 1} pillage${pillages > 0 ? 's' : ''} encaissé${pillages > 0 ? 's' : ''}).`,
      ...(trahison ? ['L’alliance est rompue : on ne pille pas impunément ceux qu’on a sauvés.'] : []),
    )
    exp.result = { victoire: true, etoiles, lignes }
    s.victoire = { at: now, type: 'expedition', etoiles, detail: `${v.nom} est tombé` }
    pushReport(s, '🏴‍☠️', `Raid victorieux - ${v.nom}`, lignes)
  } else {
    s.expeditions[v.id] = { etoiles: deja, dernierRaid: now, pillages }
    s.moraleMods.push({ id: uid('m'), label: 'Raid repoussé', delta: -6, expiresAt: now + 8 * 60_000 })
    gagnerXp(s, Math.round(XP_EXPEDITION * 0.4))
    lignes.push(
      `L’assaut sur ${v.nom} a échoué.`,
      pertesTxt.length ? `Vos pertes : ${pertesTxt.join(', ')}.${noteEpargne}` : 'Vos troupes ont battu en retraite à temps.',
      ...(sauvesParEnee > 0
        ? [`Énée couvre la retraite : ${sauvesParEnee} homme${sauvesParEnee > 1 ? 's' : ''} qu’on croyait perdu${sauvesParEnee > 1 ? 's' : ''} rentre${sauvesParEnee > 1 ? 'nt' : ''} au village.`]
        : []),
      'Les survivants rentrent la tête basse. Ambiance −6.',
    )
    exp.result = { victoire: false, etoiles: 0, lignes }
    pushReport(s, '🏳️', `Raid repoussé - ${v.nom}`, lignes)
  }
}

// ── Le blocus ─────────────────────────────────────────────────────────────────
/**
 * UNE JOURNÉE DE BLOCUS. Appelée depuis le crochet quotidien du tick, celui qui ne
 * rattrape JAMAIS plus d'une journée - et c'est la réponse à « que devient un
 * blocus après huit heures d'absence » : il avance d'UNE journée, paie UNE ration,
 * et si la place est à bout elle OFFRE sa reddition et attend. Rien ne se décide
 * sans le joueur (corollaire tiré des successions).
 */
function journeeDeBlocus(s: GameState): void {
  const e = s.blocus
  if (!e) return
  const v = VILLAGES_PAR_ID[e.villageId]
  if (!v) {
    s.blocus = null
    return
  }
  const j = resoudreJourneeBlocus(
    e,
    {
      forceLigne: forceDeLaLigne(e.postes),
      puissancePlace: puissanceEffective(v, s.expeditions[e.villageId]?.pillages ?? 0),
      grain: s.resources.grain,
      nomPlace: v.nom,
    },
    Math.random(),
  )
  /*
   * ⚠️ LA RATION SORT EN DIRECT, PAS PAR `payer()`. Sous `MODE_TEST` celui-ci
   * renvoie toujours vrai : une ration payée par `payer()` serait gratuite dans
   * toute la suite de tests du dépôt, et le blocus y deviendrait un système sans
   * prix. C'est la même raison qui fait débiter directement ailleurs dans ce
   * fichier. Le module a déjà borné `grainPaye` à ce qu'il y avait en magasin.
   */
  s.resources.grain = Math.max(0, s.resources.grain - j.grainPaye)
  // les survivants d'une ligne qui se défait rentrent ; les morts ne rentrent pas
  for (const u of UNIT_IDS) {
    const n = j.rentrent[u] ?? 0
    if (n > 0) s.army[u] += n
  }
  s.blocus = j.etat
  pushReport(s, j.emoji, j.titre, j.lignes)
  if (j.offreNouvelle) pushToast(s, '🕊️', `${v.nom} offre sa reddition - votre parole les attend.`)
  if (j.fin) {
    pushToast(s, '🏳️', `La ligne devant ${v.nom} s’est défaite.`)
    s.moraleMods.push({
      id: uid('m'),
      label: 'Siège abandonné',
      delta: -6,
      expiresAt: Date.now() + 8 * 60_000,
    })
  }
}

/**
 * LE COUREUR QUI ARRIVE AU CAMP. Un assaut sur le village doit se SENTIR sur la
 * ligne au loin, autrement qu'en arithmétique : un village pillé, et les hommes
 * s'en vont - on ne garde pas la porte des autres quand la sienne brûle. Un assaut
 * repoussé sans eux, au contraire, raffermit la ligne.
 *
 * ⚠️ DEUX APPELANTS, ET LE SECOND EST CELUI QU'ON OUBLIE : `finirBataille` pour
 * l'assaut qu'on joue, `simulerHorsLigne` pour ceux qui tombent pendant la nuit -
 * jusqu'à TROIS par absence. N'en câbler qu'un, c'est laisser un joueur revenir
 * devant un village pillé deux fois dont la ligne n'a jamais rien su.
 */
function nouvelleAuCamp(s: GameState, victoire: boolean): void {
  const e = s.blocus
  if (!e) return
  const v = VILLAGES_PAR_ID[e.villageId]
  const n = nouvelleDuVillage(e, victoire)
  e.tenue = n.tenue
  e.dernier = [n.ligne, ...e.dernier].slice(0, 4)
  if (!n.rompu) {
    pushToast(s, victoire ? '🏕️' : '📨', n.ligne)
    return
  }
  for (const u of UNIT_IDS) {
    const k = e.postes[u] ?? 0
    if (k > 0) s.army[u] += k
  }
  s.blocus = null
  pushReport(s, '🏳️', `La ligne devant ${v?.nom ?? 'la place'} se défait`, [
    n.ligne,
    'Ils ont plié la palissade avant l’aube et pris la route du village. Il n’y a plus de blocus.',
  ])
}
// ── Hors-ligne ────────────────────────────────────────────────────────────────
/** ce qui s'est passé sans vous : les nombres d'un côté, les phrases de l'autre */
export interface ResumeAbsence {
  duree: string
  gains: { quoi: ResourceId | 'villageois'; n: number }[]
  nouvelles: string[]
  assauts: AssautNocturne[]
}
export interface AssautNocturne {
  vague: string
  repousse: boolean
  champion: string | null
  /** les pans enfoncés, prêts à lire ; vide si rien n'a cédé */
  pans: string
  vol: { quoi: ResourceId; n: number }[]
  morts: number
}
function simulerHorsLigne(s: GameState, now: number): void {
  const dt = Math.min(Math.max(0, now - s.lastSeen), OFFLINE_CAP_MS)
  if (dt < 30_000) return
  const resume: ResumeAbsence = { duree: fmtDuree(dt), gains: [], nouvelles: [], assauts: [] }
  const { gains, nouvelles, assauts } = resume

  /*
   * ── UNE FIÈVRE NE TRAVERSE PAS UNE ABSENCE ──
   *
   * Huit heures hors ligne avancent le calendrier de soixante journées. Les deux
   * autres issues étaient mauvaises, et il faut les avoir en tête pour ne pas
   * « corriger » celle-ci plus tard :
   *  · rejouer soixante journées de contagion aurait rasé le village pendant une
   *    nuit, en dépit de tout ce que le joueur avait bâti contre elle ;
   *  · la laisser figée dans l'état l'aurait fait brûler des HEURES de jeu au
   *    retour, puisque le crochet quotidien ne résout jamais plus d'une journée.
   * On l'éteint donc : UNE seule journée de mortalité, les autres se sont
   * relevés, les marques sont effacées, et le résumé de réveil le dit en clair.
   * Le joueur perd une décision - le triage de la fin - et c'est le prix honnête
   * d'être parti.
   *
   * Le seuil est UNE JOURNÉE DE JEU et non les trente secondes du garde-fou
   * ci-dessus : un changement d'onglet de deux minutes ne doit pas éteindre une
   * épidémie qu'on était en train de jouer.
   */
  if (dt >= DAY_MS && epidemieActive(s.epidemie)) {
    const jourRetour = Math.floor((now - s.createdAt) / DAY_MS) + 1
    const issue = resoudreAbsence({ ...snapEpidemie(s), jour: jourRetour }, Math.random)
    appliquerFievre(s, issue, jourRetour, now)
    nouvelles.push(...issue.lignes)
  }

  // production (au taux courant)
  const minutes = dt / 60_000
  const taux = tauxParMinute(s)
  for (const r of Object.keys(RES) as ResourceId[]) {
    const avant = s.resources[r]
    s.resources[r] = clampRes(s, r, s.resources[r] + taux[r] * minutes)
    const delta = Math.round(s.resources[r] - avant)
    if (delta !== 0) gains.push({ quoi: r, n: delta })
  }
  s.faveur = Math.min(
    FAVEUR_MAX,
    s.faveur +
      PROD.temple[s.buildings.temple.level] *
        minutes *
        (1 + bonusFaveurs(s).faveurPct + effetsChef(s.dynastie?.chef?.traits).faveurPct),
  )

  panserStructures(s, dt)

  // constructions terminées
  for (const bId of BUILDING_IDS) {
    const b = s.buildings[bId]
    if (b.targetLevel !== undefined && b.busyUntil !== undefined && b.busyUntil <= now) {
      const releve = b.ruine === true
      b.level = b.targetLevel
      if (bId === 'remparts') s.wallHp = murMax(s)
      b.hp = structureMax(bId, b.level)
      delete b.ruine
      delete b.niveauAvant
      nouvelles.push(
        releve
          ? `${BUILDINGS[bId].nom} de nouveau debout, au niveau ${b.level}`
          : `${BUILDINGS[bId].nom} : niveau ${b.level} achevé`,
      )
      delete b.targetLevel
      delete b.busyUntil
    }
  }

  // recrutements
  let formes = 0
  while (s.recruitQueue.length > 0 && s.recruitQueue[0].finishAt <= now) {
    const job = s.recruitQueue[0]
    s.army[job.unit]++
    formes++
    job.restant--
    if (job.restant <= 0) s.recruitQueue.shift()
    else job.finishAt += UNITS[job.unit].time * 1000
  }
  if (formes > 0) nouvelles.push(`${formes} recrue${formes > 1 ? 's ont' : ' a'} terminé ${formes > 1 ? 'leur' : 'sa'} formation`)

  // croissance de population
  const cap = popCap(s)
  const gagnes = Math.min(Math.floor(dt / 45_000), Math.max(0, cap - s.pop))
  if (gagnes > 0 && s.resources.grain > 0) {
    s.pop += gagnes
    gains.push({ quoi: 'villageois', n: gagnes })
  }

  // attaques survenues hors-ligne (max 3)
  let n = 0
  while (s.nextAttackAt <= now && n < 3) {
    n++
    const wave = s.incomingWave ?? genererVague(calcThreat(s, s.nextAttackAt))
    // les fronts annoncés la veille, ou ceux que la menace commandait cette nuit-là
    const fronts = frontsDeLaNuit(s)
    /*
     * Le champion annoncé mène la colonne, onglet fermé comme onglet ouvert.
     * Sans cela, apprendre qu'Achille marche sur le village serait devenu une
     * bonne raison de quitter la page - la nuit l'aurait effacé.
     */
    const champNuit = n === 1 ? s.incomingChampion : null
    const res = resoudreHorsLigne(
      wave,
      s.army,
      s.buildings.remparts.level,
      s.wallHp,
      s.tours,
      fronts,
      champNuit !== null,
    )
    const assaut: AssautNocturne = {
      vague: descVague(wave),
      repousse: res.victoire,
      champion: champNuit ? ficheChampion(champNuit).nom : null,
      pans: res.anglesOuverts.length > 0 ? motPans(res.anglesOuverts) : '',
      vol: [],
      morts: 0,
    }
    assauts.push(assaut)
    for (const [u, p] of Object.entries(res.pertes) as [UnitId, number][]) {
      s.army[u] = Math.max(0, s.army[u] - p)
    }
    s.wallHp = Math.max(0, s.wallHp - res.degatsRemparts)
    // au réveil, on doit voir par où ils sont passés - et sur QUELS pans
    if (res.anglesOuverts.length > 0) {
      s.brechesMur = [...new Set([...s.brechesMur, ...res.anglesOuverts])]
    }
    if (res.victoire) {
      s.stats.repousses++
    } else {
      s.stats.perdus++
      const avant = { ...s.resources }
      volerPct(s, res.volePct)
      for (const r of Object.keys(RES) as ResourceId[]) {
        const n = Math.round(avant[r] - s.resources[r])
        if (n > 0) assaut.vol.push({ quoi: r, n })
      }
      s.moraleMods.push({ id: uid('m'), label: 'Pillé pendant la nuit', delta: -10, expiresAt: now + 8 * 60_000 })
      // un sac coûte des vies, pas seulement des réserves
      const civils = Math.min(Math.max(0, s.pop - 2), 1 + Math.floor(Math.random() * 2))
      if (civils > 0) {
        s.pop -= civils
        noter(s, 'pertesCiviles', civils)
        assaut.morts = civils
      }
    }
    s.incomingWave = null
    s.incomingFronts = null
    s.incomingChampion = null
    s.warned = false
    s.defRecompense = null
    // jusqu'à trois assauts par nuit : la ligne en entend parler autant de fois
    nouvelleAuCamp(s, res.victoire)
    s.nextAttackAt += ASSAUT_MIN_MS + Math.random() * (ASSAUT_MAX_MS - ASSAUT_MIN_MS)
  }

  // effets différés échus
  const echus = s.pendingEffects.filter((e) => e.at <= now)
  s.pendingEffects = s.pendingEffects.filter((e) => e.at > now)
  for (const e of echus) appliquerEffetDiffere(s, e, now)

  s.offlineSummary = resume
}

/*
 * LE PANIER D'HÉRITAGE DÉJÀ CONSOMMÉ. `choisirMode` remet le monde à neuf, et
 * `lireHeritageEnAttente()` ne rend qu'une fois : sans cette mémoire, un joueur
 * qui choisit un mode puis un autre dans la même page - l'écran de choix, puis le
 * bouton « 🐴 Jouer la campagne » - voyait s'évaporer le prestige qu'il venait de
 * dépenser. Le prestige n'est pas remboursable.
 *
 * Le panier est une promesse faite à LA cité qu'on fonde, et l'on n'en a qu'une à
 * la fois : cette mémoire vaut donc pour la fondation EN COURS, et se vide dès
 * qu'on en ouvre une autre pour de bon (`init` charge une partie ou change
 * d'emplacement, `reset` rase la cité). Sans ces deux bornes, le même don se
 * reposait dans toutes les parties de la session - jusque dans un défi, dont le
 * score cessait alors d'être comparable.
 */
let panierConsomme: ChoixHeritage | null = null

// ─────────────────────────────────────────────────────────────────────────────
export const useGame = create<GameState>()(
  immer((set, get) => ({
    ...etatInitial(Date.now()),

    init: () => {
      /*
       * On charge l'emplacement ACTIF. La clé historique reste celle du premier :
       * un joueur qui rouvre le jeu après la mise à jour retrouve sa partie là où
       * elle a toujours été, et découvre seulement qu'il y a deux cases de plus.
       * La migration « ILION » ne vaut, elle, que pour ce premier emplacement.
       */
      // la fondation précédente est close : son panier ne se repose plus
      panierConsomme = null
      const cle = cleEmplacement(emplacementActif())
      const brut = localStorage.getItem(cle) ?? (cle === STORAGE_KEY ? localStorage.getItem(ANCIEN_STORAGE_KEY) : null)
      const now = Date.now()
      if (brut) {
        try {
          const data = JSON.parse(brut) as Partial<GameState>
          set((s) => {
            Object.assign(s, etatInitial(now), data, {
              battle: null,
              expedition: null,
              battleReport: null,
              offlineSummary: null,
              toasts: [],
              selected: null,
              panel: null,
              arcHeros: null,
              arcIssue: null,
              renfortsEngages: null,
              finDePartie: null,
            })
            // une sauvegarde antérieure aux hauts faits n'a ni liste ni compteurs
            s.hautsFaits = s.hautsFaits ?? []
            s.exploits = s.exploits ?? {}
            s.alliances = s.alliances ?? {}
            /*
             * Une sauvegarde antérieure aux colonies n'a pas la clé : `Object.assign`
             * laisse donc celle d'`etatInitial`, un tableau vide, et c'est exactement
             * ce qu'il faut. On ne fabrique rien - mais on garantit le TYPE, parce que
             * `vieDesColonies` et le panneau lisent `.length` au premier battement et
             * qu'un fichier repris à la main pourrait porter autre chose.
             */
            s.colonies = Array.isArray(s.colonies) ? s.colonies : []
            /*
             * Une sauvegarde antérieure au duel n'a pas la clé, et `Object.assign`
             * laisse alors celle d'`etatInitial` : ce cas se règle tout seul. Celui
             * qui ne se règle pas tout seul est le fichier repris à la main - le
             * panneau lit `duel.cartes.some(...)` au premier clic, et un `cartes`
             * qui serait une chaîne le ferait planter au lieu de refuser un geste.
             * `duelSain` reconstruit champ par champ et RE-BORNE les quatre listes.
             */
            s.duel = duelSain(s.duel)
            /*
             * ⚠️ L'ARMÉE, D'ABORD. `Object.assign` REMPLACE la table des effectifs
             * par celle du fichier : une sauvegarde écrite avant le frondeur, le
             * peltaste et le bélier arrive donc avec trois clés manquantes. Tout ce
             * qui somme les six unités - `armeeTotale`, la consommation de grain, la
             * puissance d'une garnison - rendait alors NaN, et le NaN se propageait
             * aux ressources dès le premier battement. C'était le bogue : une partie
             * d'avant la mise à jour affichait « NaN grain » puis se figeait.
             *
             * Même raisonnement pour tout ce qui a été ajouté depuis : on complète
             * sans jamais écraser ce qui a été joué.
             */
            s.army = troupes(s.army ?? {})
            /*
             * Même piège pour les TABLES : bâtiments, dieux, ressources. Chacune
             * est remplacée en bloc par celle du fichier, et il suffit d'une clé
             * manquante - un bâtiment ajouté depuis, un fichier écrit à la main -
             * pour que le premier rendu lise `undefined.level` et vide la page.
             * On recompose donc chaque table sur la liste de référence, en gardant
             * ce que le fichier dit et en comblant le reste.
             */
            // le `Partial` n'est pas cosmétique : le type PROMET les clés, le
            // fichier ne les tient pas - c'est tout le sujet de cette migration
            s.buildings = Object.fromEntries(
              BUILDING_IDS.map((b) => [b, { level: 0, ...((s.buildings?.[b] ?? {}) as Partial<BuildingState>) }]),
            ) as Record<BuildingId, BuildingState>
            /*
             * LA REDOUTE ENTRE DANS LA TABLE DES BÂTIMENTS. Elle a d'abord vécu
             * comme un compteur greffé sur le panneau des remparts (`s.redoute`,
             * `s.redouteHp`) ; ceux qui l'ont bâtie sous cette forme ne doivent
             * pas la perdre.
             *
             * On reporte le NIVEAU tel quel, et la structure en PROPORTION plutôt
             * qu'en points : l'ancienne échelle valait `220 + (n−1)·160`, la
             * nouvelle suit `structureMax`, et copier le nombre brut aurait donné
             * une Redoute à 380/520 sans qu'elle ait reçu un seul coup. Plancher à
             * 1 point : un ouvrage qu'on avait laissé debout ne doit pas se
             * réveiller abattu.
             *
             * La garde `level === 0` compte : sans elle, un joueur qui a depuis
             * rasé sa Redoute la verrait ressusciter à chaque ouverture du jeu.
             */
            const ancien = s as unknown as { redoute?: number; redouteHp?: number }
            if (ancien.redoute && s.buildings.redoute.level === 0) {
              const niv = Math.min(REDOUTE_MAX, Math.max(1, Math.round(ancien.redoute)))
              s.buildings.redoute.level = niv
              const avant = 220 + (niv - 1) * 160
              const part = Math.max(0, Math.min(1, (ancien.redouteHp ?? avant) / avant))
              s.buildings.redoute.hp = Math.max(1, Math.round(structureMax('redoute', niv) * part))
            }
            // les deux champs fantômes sont entrés par `Object.assign` depuis le
            // fichier, alors que `CHAMPS_SAUVES` ne les écrit plus : on les efface
            delete ancien.redoute
            delete ancien.redouteHp
            s.gods = Object.fromEntries(
              GOD_IDS.map((g) => [
                g,
                { relation: 0, cooldownUntil: 0, ...((s.gods?.[g] ?? {}) as Partial<GodState>) },
              ]),
            ) as Record<GodId, GodState>
            /*
             * ═══ LA DYNASTIE, ET LE CHEF MORT-NÉ QU'IL FALLAIT ÉVITER ═══
             *
             * `Object.assign(s, etatInitial(now), data, …)` : une sauvegarde
             * antérieure aux successions n'a pas de clé `dynastie`, elle garde donc
             * celle d'`etatInitial` - un fondateur né au jour 1. Mais `jourDe(s)` se
             * calcule sur le `createdAt` DU FICHIER : un village de quarante journées
             * aurait rendu un chef de cent vingt ans, c'est-à-dire au-delà de l'âge
             * limite, donc mort au premier battement. Le joueur se serait réveillé en
             * interrègne sans avoir rien fait, et sans comprendre pourquoi.
             *
             * On refonde donc le chef sur le jour REPRIS, et on lui donne les
             * maisons déjà portées par le village pour qu'il ne prenne pas une
             * lignée occupée. Un chef qui existait, lui, est laissé intact : son âge
             * est déjà juste, puisqu'il est écrit dans la même horloge.
             */
            const jourDuChef = Math.max(1, Math.floor((s.lastSeen - s.createdAt) / DAY_MS) + 1)
            if (!s.dynastie || typeof s.dynastie !== 'object') s.dynastie = { ...DYNASTIE_VIDE, passes: [] }
            s.dynastie.passes = Array.isArray(s.dynastie.passes) ? s.dynastie.passes : []
            if (s.dynastie.vacanceDepuis === undefined) s.dynastie.vacanceDepuis = null
            if (!s.dynastie.chef && s.dynastie.vacanceDepuis === null) {
              s.dynastie.chef = fonderChef(
                Math.random(),
                jourDuChef,
                s.villageois?.map((v) => v.lignee ?? '') ?? [],
              )
            }
            /*
             * ⚠️ ET L'ON RÉANCRE UN CHEF DONT L'ÂGE EST IMPOSSIBLE.
             *
             * C'est ici que se joue le vrai piège, et la première version le
             * manquait. `Object.assign(s, etatInitial(now), data, …)` laisse la
             * dynastie d'`etatInitial` quand le fichier n'en a pas - donc un chef
             * qui EXISTE, né au jour 1. La garde `!s.dynastie.chef` ci-dessus ne
             * voyait donc rien, et sur un village de quarante journées ce chef avait
             * cent vingt-deux ans : au-delà de l'âge limite, mort au premier
             * battement, et un interrègne que le joueur n'avait pas provoqué.
             *
             * On ne cherche pas à savoir SI le fichier portait une dynastie - on
             * regarde si l'âge est possible. Un chef réel ne peut pas dépasser l'âge
             * limite (il serait mort avant) ni être un enfant : hors de ces bornes,
             * c'est forcément un décalage de calendrier, et l'on refonde son
             * ancrage en gardant son identité. Ce test-là couvre du même coup les
             * fichiers repris à la main et tout déplacement futur du calendrier.
             */
            const chefRepris = s.dynastie.chef
            if (chefRepris) {
              const age = ageDe(chefRepris, jourDuChef)
              if (age >= AGE_LIMITE || age < AGE_ADULTE) {
                chefRepris.neLe = jourDuChef - 16
                chefRepris.depuis = Math.min(chefRepris.depuis, jourDuChef)
              }
            }
            /*
             * Une vacance ouverte AVANT une longue absence est ramenée au jour repris.
             * Sans cela, le prix de l'interrègne - plafonné, mais réel - serait celui
             * de soixante journées de trône vide pour une nuit de sommeil.
             */
            if (s.dynastie.vacanceDepuis !== null && s.dynastie.vacanceDepuis > jourDuChef) {
              s.dynastie.vacanceDepuis = jourDuChef
            }
            /*
             * Et l'on désinfecte les nombres. Un NaN écrit une fois dans le fichier
             * y reste pour toujours et contamine tout ce qu'il touche - c'est
             * exactement ce qui arrivait aux ressources d'une partie reprise après
             * l'ajout des trois unités.
             */
            const nombre = (x: unknown, defaut: number): number =>
              typeof x === 'number' && Number.isFinite(x) ? x : defaut
            for (const r of Object.keys(RES) as ResourceId[]) {
              s.resources[r] = Math.max(0, nombre(s.resources?.[r], 0))
            }
            s.faveur = Math.max(0, Math.min(FAVEUR_MAX, nombre(s.faveur, 0)))
            s.pop = Math.max(0, Math.round(nombre(s.pop, 0)))
            s.wallHp = Math.max(0, nombre(s.wallHp, 0))
            s.morale = Math.max(0, Math.min(100, nombre(s.morale, 50)))
            s.relations = s.relations ?? {}
            s.graces = Array.isArray(s.graces) ? s.graces : []
            /*
             * LA FLOTTE D'UNE SAUVEGARDE QUI N'EN A PAS.
             *
             * `Object.assign(s, etatInitial(now), data, …)` laisse la flotte
             * d'`etatInitial` - donc une flotte vide - quand le fichier est antérieur
             * au système : c'est le bon état, rien à faire. Mais un fichier repris à la
             * main peut porter n'importe quoi sous cette clé, et le tick lit la flotte
             * quatre fois par seconde : `flotteSaine` recompose les deux tableaux
             * plutôt que de semer quinze `?? []` dans le store.
             *
             * ET L'ON RELÂCHE CE QUE LA COLONNE RETENAIT. `expedition` n'est PAS dans
             * `CHAMPS_SAUVES` - elle ne survit jamais à un rechargement - tandis que
             * les coques, elles, sont sauvegardées. Sans cette ligne, un joueur qui
             * quitte pendant un raid d'outre-mer reprend une partie dont trois coques
             * sont bloquées au large POUR TOUJOURS, sans un mot et sans aucun moyen de
             * les rappeler. Les escortes ne sont pas touchées ici : leurs caravanes
             * SONT sauvegardées, et `veillerFlotte` rendra au premier battement celles
             * dont le convoi a réellement disparu.
             */
            s.flotte = flotteSaine(s)
            s.flotte.coques = relacher(s.flotte.coques, PAR_COLONNE)
            // un plan illisible - sauvegarde d'avant le plan, fichier repris à la main,
            // pan renommé depuis - vaut pas de plan : `planValide` recompose toujours
            // un plan sain sans jeter ce qui est encore valable
            s.planDefense = planValide(s.planDefense)
            /*
             * La campagne, ensuite. Une partie commencée avant le VERROUILLAGE des
             * objectifs n'a pas de liste `objectifsFaits` : le suivi d'acte lisait
             * alors `undefined.includes(...)` et vidait la page au premier rendu.
             * On recompose l'avancement au complet, en gardant ce qui a été joué.
             */
            if (s.campagne) {
              const c = s.campagne as Partial<EtatCampagne>
              s.campagne = {
                acte: Math.max(0, Math.min(NB_ACTES - 1, Math.round(nombre(c.acte, 0)))),
                debutActe: nombre(c.debutActe, now),
                base: {
                  repousses: nombre(c.base?.repousses, 0),
                  perdus: nombre(c.base?.perdus, 0),
                  evenements: nombre(c.base?.evenements, 0),
                  exploits: c.base?.exploits ?? {},
                },
                prologueVu: c.prologueVu ?? true,
                objectifsFaits: Array.isArray(c.objectifsFaits) ? c.objectifsFaits : [],
                accompli: !!c.accompli,
                perdu: !!c.perdu,
                fini: !!c.fini,
              }
            }
            s.annales = Array.isArray(s.annales) ? s.annales : []
            if (typeof s.prochainReleveAt !== 'number') s.prochainReleveAt = now + PAS_RELEVE_MS
            s.incomingChampion = s.incomingChampion ?? null
            // avant les métiers, les habitants n'en avaient pas : on leur en donne
            // un cohérent avec le poste qu'ils tiennent déjà, pour ne pas les punir
            for (const v of s.villageois) {
              if (!v.metier) v.metier = v.poste ?? tirerMetier()
            }
            /*
             * Avant les lignées, un habitant n'avait ni âge ni maison. Sans date de
             * naissance il serait lu comme un adulte de trente ans - passable - mais
             * sans MAISON, `trouverParti` refuserait de le marier à quiconque (deux
             * `undefined` se valent), et un vieux village n'aurait plus jamais un
             * seul foyer. On donne donc à chacun un âge d'adulte échelonné et une
             * maison, et le village reprend sa vie là où il en était.
             */
            const jourRepris = jourDe({ lastSeen: s.lastSeen, createdAt: s.createdAt })
            s.villageois.forEach((v, i) => {
              if (v.neLe === undefined) v.neLe = jourRepris - (9 + (i % 13))
              if (!v.lignee) {
                v.lignee = ligneeLibre(
                  s.villageois.map((x) => x.lignee ?? ''),
                  ((i * 37) % 100) / 100,
                )
              }
            })
            // on ne rejoue pas d'un coup les noces et les deuils des journées passées
            s.dernierJourVecu = jourRepris
            /*
             * ═══ UNE LIGNE FANTÔME MANGERAIT DU GRAIN SANS RIEN FERMER ═══
             *
             * Une sauvegarde d'avant le blocus n'a pas la clé et garde le `null`
             * d'`etatInitial` : ce cas-là va tout seul. Les deux qui ne vont pas - un
             * objet incomplet dont `postes` porterait `'4'` au lieu de `4` (le crochet
             * quotidien écrirait alors `NaN` dans le grain, où il resterait pour
             * toujours : c'est ce qui est arrivé aux ressources à l'ajout des trois
             * unités), et une ligne dont la place n'existe plus - sont jugés par
             * `assainirBlocus`, qui est PUR et éprouvé. Le store ne relit rien
             * lui-même : une désinfection écrite ici n'aurait pas eu de test.
             */
            s.blocus = assainirBlocus(s.blocus, jourRepris)
/*
 * ═══ UNE LIGNE FANTÔME MANGERAIT DU GRAIN SANS RIEN FERMER ═══
 *
 * Une sauvegarde d'avant le blocus n'a pas la clé et garde donc le `null`
 * d'`etatInitial` : ce cas-là va tout seul. Les deux qui ne vont pas :
 *
 *  · un fichier repris à la main, ou écrit par une version antérieure du système,
 *    peut porter un objet INCOMPLET - et le crochet quotidien lirait alors
 *    `undefined.jours` puis écrirait `NaN` dans la volonté, où il resterait pour
 *    toujours (c'est exactement ce qui est arrivé aux ressources à l'ajout des
 *    trois unités) ;
 *  · une ligne dont la place n'existe plus (table remaniée, id renommé) resterait
 *    ouverte pour l'éternité, à prélever sa ration sans qu'aucun panneau puisse
 *    l'afficher.
 *
 * On désinfecte donc la forme sans jeter ce qui a été joué, et l'on lève une ligne
 * qui n'a plus ni place ni hommes.
 */
if (s.blocus && (typeof s.blocus !== 'object' || !VILLAGES_PAR_ID[s.blocus.villageId])) s.blocus = null
if (s.blocus) {
  const bl = s.blocus as EtatBlocus
  bl.jours = Math.max(0, Math.round(nombre(bl.jours, 0)))
  bl.depuis = Math.max(1, Math.round(nombre(bl.depuis, jourRepris)))
  bl.volonte = Math.max(0, Math.min(VOLONTE_MAX, nombre(bl.volonte, VOLONTE_MAX)))
  bl.tenue = Math.max(0, Math.min(TENUE_MAX, nombre(bl.tenue, TENUE_MAX)))
  bl.postes = bl.postes ?? {}
  bl.travaux = Array.isArray(bl.travaux)
    ? (bl.travaux.filter((t) => TRAVAUX_IDS.includes(t as TravailId)) as TravailId[])
    : []
  bl.offre = !!bl.offre
  bl.sortieFaite = !!bl.sortieFaite
  bl.dernier = Array.isArray(bl.dernier) ? bl.dernier : []
  // une ligne sans un homme ne ferme rien : on ne garde pas un fantôme au budget
  if (hommesDeLaLigne(bl.postes) <= 0) s.blocus = null
}
            // une sauvegarde antérieure à la campagne est un bac à sable : on ne
            // rouvre pas l'écran de choix à un joueur qui a déjà une cité
            if (s.mode == null) s.mode = 'bac-a-sable'
            // une partie reprise qui n'est pas en pleine leçon a déjà commencé :
            // les dilemmes doivent pouvoir tomber, même sur une vieille sauvegarde
            if (s.tutoriel === null) s.tutorialDone = true
            // sauvegardes antérieures aux héros : on complète les champs manquants
            // sans jamais écraser ce qui a déjà été joué
            s.heros = Object.fromEntries(
              HERO_IDS.map((h) => [h, { ...etatHeroInitial(), ...(s.heros?.[h] ?? {}) }]),
            ) as Record<HeroId, HeroState>
            // la leçon retient l'ennemi, page fermée comme page ouverte
            if (s.tutoriel !== null) s.nextAttackAt += Math.max(0, now - s.lastSeen)
            simulerHorsLigne(s, now)
            s.lastSeen = now
            // ne jamais reprendre avec une attaque « dans le passé »
            if (s.nextAttackAt <= now + 30_000) s.nextAttackAt = now + 60_000
          })
          // écrire la nouvelle clé AVANT de retirer l'ancienne : aucune fenêtre sans sauvegarde
          get().save()
          localStorage.removeItem(ANCIEN_STORAGE_KEY)
          return
        } catch {
          // sauvegarde corrompue : nouvelle partie
        }
      }
      /*
       * Première partie : on demande d'abord COMMENT on veut jouer (bac à sable ou
       * campagne). C'est `choisirMode` qui lance la leçon de Zeus ou l'acte I -
       * démarrer le tutoriel ici le ferait passer par-dessus l'écran de choix.
       */
      set((s) => {
        Object.assign(s, etatInitial(now))
      })
    },

    tick: () => {
      const now = Date.now()
      set((s) => {
        const ecoule = Math.max(0, now - s.lastSeen)
        const dtMs = Math.min(2000, ecoule)
        const dt = dtMs / 1000
        s.lastSeen = now

        // ── vitesse du jeu (façon Sims) : ×1 forcé pendant les batailles ──
        const enBataille = s.battle !== null || (s.expedition !== null && !s.expedition.result)
        const vitesse = enBataille ? 1 : s.vitesse
        /** secondes de jeu écoulées ce tick */
        const dtJeu = dt * vitesse
        // on rapproche toutes les échéances du présent : le temps « avance » plus vite
        const avance = dtMs * (vitesse - 1)
        // Zeus parle : l'ennemi attend, à toutes les vitesses
        if (s.tutoriel !== null && !s.battle) s.nextAttackAt += ecoule + Math.max(0, avance)
        if (avance > 0) {
          s.createdAt -= avance // cycle jour/nuit et menace accélérés
          s.nextPopAt -= avance
          s.nextAttackAt -= avance
          if (s.siege) s.siege.prochaineAt -= avance
          s.lastEventAt -= avance
          if (s.nextDesertAt > 0) s.nextDesertAt -= avance
          if (s.droughtUntil > now) s.droughtUntil -= avance
          if (s.aresBoostUntil > now) s.aresBoostUntil -= avance
          s.meteoJusqua -= avance
          if (s.rappelHerosAt > now) s.rappelHerosAt -= avance
          for (const h of HERO_IDS) {
            const e = s.heros[h]
            if (!e) continue
            if (e.cooldownUntil > now) e.cooldownUntil -= avance
            if (e.boudeJusqua > now) e.boudeJusqua -= avance
          }
          for (const bId of BUILDING_IDS) {
            const b = s.buildings[bId]
            if (b.busyUntil !== undefined) b.busyUntil -= avance
          }
          for (const job of s.recruitQueue) job.finishAt -= avance
          for (const g of GOD_IDS) {
            if (s.gods[g].cooldownUntil > now) s.gods[g].cooldownUntil -= avance
          }
          for (const m of s.moraleMods) {
            if (m.expiresAt !== null) m.expiresAt -= avance
          }
          for (const e of s.pendingEffects) e.at -= avance
          for (const k of Object.keys(s.eventCooldowns)) s.eventCooldowns[k] -= avance
          for (const k of Object.keys(s.expeditions)) s.expeditions[k].dernierRaid -= avance
          for (const k of Object.keys(s.alliances)) s.alliances[k].tributAt -= avance
          s.prochainAppelAt -= avance
          if (s.appelSecours) s.appelSecours.expireAt -= avance
          /*
           * LA SEULE ÉCHÉANCE DE LA FLOTTE. Les coques, elles, sont retenues par une
           * RÉFÉRENCE et non par un instant : il n'y a rien d'autre à reculer ici, et
           * c'est précisément pourquoi elles ont été conçues ainsi.
           */
          for (const ch of s.flotte?.chantiers ?? []) ch.finAt -= avance
        }

        // les habitants suivent la population (naissances, pertes, récompenses)
        syncVillageois(s)

        // morale & menace
        s.moraleMods = s.moraleMods.filter((m) => m.expiresAt === null || m.expiresAt > now)
        s.morale = calcMorale(s, now)
        s.threatMod = s.threatMod < 0 ? Math.min(0, s.threatMod + dtJeu / 60) : s.threatMod
        s.threat = calcThreat(s, now)

        /*
         * LA COLÈRE DES DIEUX. Un Olympien bafoué ne se contentait plus de frapper
         * mou : il envoie désormais ses propres calamités, à un rythme qui se
         * resserre avec l'offense. Elle est toujours réparable — un sacrifice
         * remonte la relation et désarme le compte à rebours dans le même tick.
         */
        for (const g of GOD_IDS) {
          const palier = paliersColere(relationEffective(s, g))
          if (palier === 0) {
            s.colere[g] = 0
            continue
          }
          if (!s.colere[g]) {
            s.colere[g] = now + delaiProchaineCalamite(palier, Math.random())
            continue
          }
          if (now < s.colere[g]) continue
          const cal = tirerCalamite(
            g,
            palier,
            {
              now,
              buildings: s.buildings,
              wallHp: s.wallHp,
              wallMax: murMax(s),
              army: s.army,
              alliances: Object.keys(s.alliances ?? {}),
              morale: s.morale,
              tours: s.tours,
              derniereCible: s.derniereCibleColere,
            },
            Math.random(),
          )
          s.colere[g] = now + delaiProchaineCalamite(palier, Math.random())
          if (!cal) continue
          s.derniereCibleColere = cal.cibleId ?? null
          appliquerCalamite(s, cal.effet, now)
          pushReport(s, cal.emoji, `${GODS[g].nom} : ${cal.nom}`, cal.recit)
          pushToast(s, cal.emoji, cal.nom)
        }

        /*
         * LES ÉCLAIREURS RENTRENT - ou ne rentrent pas. Un homme pris est un
         * villageois perdu, et l'ennemi apprend qu'on l'observait.
         */
        if (!s.espions) s.espions = []
        const rentres = missionsRentrees(s.espions, now)
        if (rentres.length > 0) {
          const snapE = snapEspions(s, now)
          for (const m of rentres) {
            const issue = resoudreEspion(m, snapE, Math.random())
            if (issue.pris) {
              if (m.villageois) {
                s.villageois = s.villageois.filter((v) => v.id !== m.villageois)
                s.pop = s.villageois.length
              }
              s.threatMod += issue.menacePlus ?? 4
              pushToast(s, '💀', `${m.nom} ne rentrera pas.`)
            } else {
              pushToast(s, '🔍', `${m.nom} est rentré.`)
            }
            pushReport(s, issue.pris ? '💀' : '🔍', `Éclaireur : ${CIBLES[m.type].nom}`, issue.rapport)
          }
          s.espions = s.espions.filter((m) => now < m.rentreA)
        }

        /*
         * RECHERCHE ET GRAND CHANTIER. Les deux s'achèvent en silence : c'est le
         * rapport qui les annonce, pour qu'on puisse lire ce qu'on vient de gagner.
         */
        if (s.recherche && now >= s.recherche.finAt) {
          const id = s.recherche.id
          s.recherche = null
          if (!s.technos.includes(id)) s.technos.push(id)
          const def = TECHNO_PAR_ID[id]
          if (def) {
            pushToast(s, def.emoji, `Découverte : ${def.nom}`)
            pushReport(s, def.emoji, `Découverte : ${def.nom}`, [def.desc, def.effet])
          }
        }
        if (s.merveille && !s.merveille.faite && now >= s.merveille.finAt) {
          s.merveille.faite = true
          const def = MERVEILLE_PAR_ID[s.merveille.id]
          if (def) {
            pushToast(s, def.emoji, `${def.nom} est achevée !`)
            pushReport(s, def.emoji, def.nom, [def.desc, def.promesse, ...def.effets])
            s.moraleMods.push({ id: uid('m'), label: def.nom, delta: 12, expiresAt: null })
          }
        }
        /*
         * LE MARCHÉ. Les cours dérivent vers ce que le monde impose - saison,
         * ciel, mer fermée, ruines à rebâtir - lentement et sans tirage au sort,
         * pour qu'attendre un bon cours soit une décision et non un pari.
         */
        /*
         * LA FLOTTE. Deux gestes, et l'ordre compte : les quilles achevées touchent
         * l'eau, PUIS l'on rend les coques que plus rien ne retient - et la veille
         * passe AVANT la résolution des caravanes, sinon elle rendrait l'escorte d'un
         * convoi que ce même battement va résoudre, et le naufrage de l'escorte ne
         * serait jamais tiré.
         */
        const laFlotte = flotteSaine(s)
        const quilles = chantiersEchus(laFlotte, now)
        if (quilles.length > 0) {
          for (const q of quilles) {
            laFlotte.coques.push({ id: uid('coque'), type: q.type, retenue: null })
            const defNav = NAVIRES[q.type]
            pushToast(s, defNav.emoji, `${defNav.nom} mise à l’eau.`)
            pushReport(s, defNav.emoji, `${defNav.nom} à flot`, [defNav.desc, defNav.role])
          }
          laFlotte.chantiers = laFlotte.chantiers.filter((c) => now < c.finAt)
        }
        veillerFlotte(s)

        if (!s.cours) s.cours = coursInitiaux()
        if (!s.caravanes) s.caravanes = []
        s.cours = deriverCours(s.cours, snapCommerce(s, now), dtMs * vitesse)
        const echues = caravanesEchues(s.caravanes, now)
        if (echues.length > 0) {
          const snapMarche = snapCommerce(s, now)
          for (const car of echues) {
            const r = resoudreCaravane(car, snapMarche, Math.random())
            if (!r.perdue && r.gain.bronze) {
              s.resources.bronze = clampRes(s, 'bronze', s.resources.bronze + r.gain.bronze)
            }
            /*
             * L'ESCORTE RENTRE, OU COULE AVEC LE CONVOI. Le tirage n'a lieu que sur
             * un convoi PRIS : une galère qui a ramené sa charge n'a pas plus risqué
             * que la traversée. C'est le canal par lequel la flotte fond du côté du
             * négoce - une escorte rentable finit tout de même par se payer en coques.
             */
            const fl = flotteSaine(s)
            const escortes = retenues(fl, PAR_ESCORTE, car.id)
            if (escortes.length > 0) {
              const perdues = r.perdue
                ? naufrages(
                    escortes,
                    PERTE_ESCORTE,
                    escortes.map(() => Math.random()),
                  )
                : []
              fl.coques = relacher(couler(fl.coques, perdues), PAR_ESCORTE, car.id)
              if (perdues.length > 0) {
                r.recit.push(...recitEscorteCoulee(escortes.filter((c) => perdues.includes(c.id))))
              }
            }
            pushReport(s, r.perdue ? '💀' : '🐫', r.perdue ? 'Caravane perdue' : 'Caravane rentrée', r.recit)
            pushToast(s, r.perdue ? '💀' : '🐫', r.recit[0])
          }
          /*
           * ── PORTE DE LA FIÈVRE : LE CONVOI RENTRÉ ──
           * Un tirage par convoi arrivé, six pour cent, corrigés de l'hygiène du
           * village. C'est la porte la plus FRÉQUENTE, donc la plus douce (souche
           * `convoi` : virulence 0,85, mortalité 0,7) : aussi grave que celle du
           * camp, elle aurait fait du commerce un piège, et l'on aurait cessé de
           * lever des convois - ce que le comptoir arbitre déjà bien assez.
           */
          for (let n = 0; n < echues.length; n++) {
            if (Math.random() < risquePorte('convoi', snapEpidemie(s)) && entrerFievre(s, 'convoi')) break
          }
          s.caravanes = s.caravanes.filter((c) => now < c.retourA)
        }

        // le calendrier tourne : printemps → été → automne → hiver, et le ciel avec
        tournerCiel(s, now)
        // les héros mangent et exigent des honneurs, même en temps de paix
        if (!MODE_TEST) entretenirHeros(s, now, dtJeu)

        // la Troade vit sa vie : on appelle au secours, on paie tribut, on tombe
        tirerAppelSecours(s, now)
        expirerAppel(s, now)
        verserTributs(s, now)

        /*
         * Campagne : on relit les objectifs de l'acte à chaque battement. On ne
         * juge ni pendant une bataille ni pendant une expédition - un acte ne
         * doit pas s'achever au milieu d'une mêlée, l'épilogue passerait
         * par-dessus la scène.
         */
        if (s.campagne && !s.campagne.fini && s.campagne.prologueVu && !enBataille) {
          const acte = ACTES_CAMPAGNE[s.campagne.acte]
          const vue = etatActe(s)
          if (acte && !s.campagne.accompli && !s.campagne.perdu) {
            /*
             * On VERROUILLE chaque objectif au moment où sa jauge se remplit. Sans
             * cela, tenir tous les objectifs EN MÊME TEMPS devenait le vrai
             * objectif - et l'acte I était infinissable, puisque l'assaut qu'il
             * demande de repousser tue les lances qu'il demande de lever.
             */
            for (const o of acte.objectifs) {
              if (s.campagne.objectifsFaits.includes(o.id)) continue
              const p = o.progres(vue)
              if (p.cur >= p.max) {
                s.campagne.objectifsFaits.push(o.id)
                pushToast(s, '◆', `Objectif franchi : ${o.texte}`)
              }
            }
            if (acte.defaite?.atteinte(vue)) {
              s.campagne.perdu = true
              pushToast(s, '💀', `${acte.titre} : le village n’a pas tenu.`)
            } else if (acteAccompli(acte, s.campagne.objectifsFaits)) {
              s.campagne.accompli = true
              pushToast(s, acte.emoji, `${acte.titre} - accompli !`)
            }
          }
        }

        // mode test : coffres pleins en permanence
        if (MODE_TEST) {
          const max = stockageMax(s)
          for (const r of Object.keys(RES) as ResourceId[]) s.resources[r] = max
          s.faveur = FAVEUR_MAX
          if (s.pop < popCap(s)) s.pop = popCap(s)
        } else {
          // production - chaque atelier ne rend qu'au prorata de ses postes tenus
          const parMin = productionParMinute(s, now)
          /*
           * En siège, la reconstruction est la seule manœuvre qui reste entre deux
           * vagues : sans production doublée, on ne relève pas un pan avant que le
           * suivant n'arrive, et le mode se réduit à regarder venir la fin.
           */
          const multMode = s.mode === 'siege' ? REGLES_SIEGE.productionMult : 1
          for (const r of Object.keys(parMin) as ResourceId[]) {
            s.resources[r] = clampRes(s, r, s.resources[r] + ((parMin[r] * multMode) / 60) * dtJeu)
          }
          const conso = (s.pop * CONSO_POP + armeeTotale(s.army) * CONSO_SOLDAT) / 60
          s.resources.grain = Math.max(0, s.resources.grain - conso * dtJeu)
          // sans prêtre au temple, les dieux n'entendent rien
          s.faveur = Math.min(
            FAVEUR_MAX,
            s.faveur +
              ((PROD.temple[s.buildings.temple.level] *
                rendement(s, 'temple') *
                // le chef pieux fait monter la fumée plus haut
                (1 + bonusFaveurs(s).faveurPct + effetsChef(s.dynastie?.chef?.traits).faveurPct)) /
                60) *
                dtJeu,
          )
        }

        // désertions en cas de moral effondré
        if (s.morale <= 5 && armeeTotale(s.army) > 0) {
          if (s.nextDesertAt === 0) s.nextDesertAt = now + 60_000
          else if (now >= s.nextDesertAt) {
            retirerSoldats(s, 1)
            s.nextDesertAt = now + 60_000
            pushToast(s, '🏃', 'Un soldat déserte - le moral est au plus bas !')
          }
        } else {
          s.nextDesertAt = 0
        }

        /*
         * Population. Le grenier vide ne coûtait jusqu'ici qu'un malus de moral :
         * on pouvait laisser le grain à zéro indéfiniment sans qu'un habitant ne
         * bouge. Désormais on part - par petits groupes, la nuit, comme le
         * racontent les rapports. Jamais sous deux âmes cependant : un village
         * peut se réduire à un hameau, il ne s'éteint pas de faim.
         */
        if (now >= s.nextPopAt) {
          s.nextPopAt = now + 45_000
          if (s.resources.grain > 0 && s.morale >= 30 && s.pop < popCap(s)) s.pop++
          else if (s.resources.grain <= 0 && s.pop > 2) {
            s.pop--
            noter(s, 'pertesCiviles')
            pushToast(s, '🥖', 'Un foyer quitte le village : il n’y a plus rien dans les greniers.')
          }
        }

        panserStructures(s, dtMs * vitesse)

        // constructions
        for (const bId of BUILDING_IDS) {
          const b = s.buildings[bId]
          if (b.targetLevel !== undefined && b.busyUntil !== undefined && b.busyUntil <= now) {
            const releve = b.ruine === true
            b.level = b.targetLevel
            if (bId === 'remparts') {
              s.wallHp = murMax(s)
              s.brechesMur = []
            }
            /*
             * Un chantier achevé remet la structure à neuf et lève la ruine. Ce
             * n'était fait NULLE PART : un édifice relevé gardait les points de
             * vie de son niveau d'avant - bénin pour une ferme, fatal pour la
             * Redoute dont les traits dépendent de `hp`, qui serait restée muette.
             */
            b.hp = structureMax(bId, b.level)
            delete b.ruine
            delete b.niveauAvant
            pushToast(
              s,
              BUILDINGS[bId].emoji,
              releve
                ? `${BUILDINGS[bId].nom} relevé(e) : le village a déblayé les gravats.`
                : `${BUILDINGS[bId].nom} : niveau ${b.level} achevé !`,
            )
            delete b.targetLevel
            delete b.busyUntil
            /*
             * Le chantier ouvre des postes - mais PERSONNE ne s'y met tout seul.
             * C'est au joueur de choisir qui va où, et de préférence quelqu'un
             * dont c'est le métier. On se contente de le lui signaler.
             */
            const aPourvoir = postesTotal(s, bId) - postesPourvus(s, bId)
            if (aPourvoir > 0) {
              const nomMetier = METIERS[bId] ?? 'ouvriers'
              pushToast(
                s,
                '👷',
                `${BUILDINGS[bId].nom} : ${aPourvoir} poste${aPourvoir > 1 ? 's' : ''} de ${nomMetier.toLowerCase()} à pourvoir - sans personne, l’atelier ne rend rien.`,
              )
            }
          }
        }

        // recrutement
        if (s.recruitQueue.length > 0 && s.recruitQueue[0].finishAt <= now) {
          const job = s.recruitQueue[0]
          s.army[job.unit]++
          job.restant--
          pushToast(s, UNITS[job.unit].emoji, `${UNITS[job.unit].nom} prêt au combat`)
          if (job.restant <= 0) s.recruitQueue.shift()
          else {
            const vitesse = MODE_TEST
              ? 0.03
              : (s.buildings.caserne.level >= 4 ? 0.75 : 1) * (now < s.aresBoostUntil ? 0.5 : 1)
            job.finishAt = now + UNITS[job.unit].time * 1000 * vitesse
          }
        }

        // effets différés
        if (s.pendingEffects.some((e) => e.at <= now)) {
          const echus = s.pendingEffects.filter((e) => e.at <= now)
          s.pendingEffects = s.pendingEffects.filter((e) => e.at > now)
          for (const e of echus) appliquerEffetDiffere(s, e, now)
        }

        // ── expédition en cours ──
        if (s.expedition && !s.expedition.result) {
          const v = VILLAGES_PAR_ID[s.expedition.villageId]
          const b = s.expedition.battle
          if (now - b.startedAt > EXPEDITION_TIMEOUT_MS) sonnerRetraite(b)
          /*
           * Les ouvrages de la place ne s'offrent qu'une fois l'enceinte percée -
           * même règle que chez soi : avant la brèche, viser l'intérieur ferait
           * traverser le mur aux hommes. Le mur de valeur nulle (ruse d'Ulysse,
           * place sans enceinte) compte pour percé d'emblée.
           */
          const ouvrages = s.expedition.ouvrages
          const dansLaPlace = ouvrages && (b.breche || v.mur === 0 || s.expedition.wallHp <= 0)
          const cibles = dansLaPlace
            ? ouvrages.filter((o) => o.hp > 0).map((o) => ({ id: o.id, x: o.x, y: o.y, hp: o.hp, coeur: o.coeur }))
            : undefined
          const out = tickBataille(b, {
            now,
            dt,
            wallHp: s.expedition.wallHp,
            wallLevel: v.mur,
            mods: modsBataille(s.meteo),
            cibles,
          })
          s.expedition.wallHp = out.wallHp
          if (cibles && ouvrages) encaisserOuvrages(s, ouvrages, cibles, v.nom, now)
          if (out.brecheOuverte) pushToast(s, '💥', `Brèche dans les murs de ${v.nom} !`)
          if (out.finie) finirExpedition(s, v, out.pillage, now)
        }

        // ── attaques sur le village ──
        if (!s.battle && s.mode === 'siege' && s.siege && !s.siege.fini) {
          /*
           * Le siège tient son propre calendrier : pas d'alerte anticipée (le
           * bandeau EST le compte à rebours), pas de récompense de défense, et la
           * vague suivante part dès que le répit s'achève. On court-circuite donc
           * entièrement la logique d'assaut du bac à sable.
           */
          if (now >= s.siege.prochaineAt) {
            const n = s.siege.vague + 1
            const v = vagueSiege(n)
            Object.assign(s.siege, lancerVague(s.siege))
            s.incomingWave = v.wave
            s.incomingChampion = v.champion
            s.incomingFronts = SECTEURS.slice(0, v.fronts).map((f) => f.id)
            s.warned = true
            lancerAssaut(s, now)
            pushToast(s, '⚔️', v.annonce)
          }
        } else if (!s.battle) {
          // par la brume, les éclaireurs voient trop tard ; Ulysse et Cassandre
          // rendent au contraire de précieuses minutes
          const fenetre =
            (s.buildings.remparts.level >= 2 ? ALERTE_LONGUE_MS : ALERTE_MS) * METEOS[s.meteo].alerte +
            bonusHeros(s).alerteBonusMs
          if (!s.warned && now >= s.nextAttackAt - fenetre) {
            armerAlerte(s)
            pushToast(s, '🐎', `Éclaireurs : ${tailleVague(s.incomingWave!)} assaillants approchent par l’est !`)
          }
          if (now >= s.nextAttackAt) {
            if (s.expedition) {
              // vos troupes sont au loin : l'ennemi temporise
              s.nextAttackAt = now + 45_000
            } else {
              armerAlerte(s)
              // la vague se scinde entre les fronts tirés dès l'alerte
              lancerAssaut(s, now)
              pushToast(s, '⚔️', 'À L’ASSAUT ! Défendez le village !')
            }
          }
        } else {
          // bataille en cours
          /*
           * Les bâtiments comme cibles. On ne les expose qu'une fois l'enceinte
           * percée : avant cela, les assaillants n'ont rien à y faire, et leur
           * donner des cibles à l'intérieur les ferait traverser le mur.
           */
          const cibles = s.battle.breche ? ciblesBatiments(s) : undefined
          const out = tickBataille(s.battle, {
            now,
            dt,
            wallHp: s.wallHp,
            wallLevel: s.buildings.remparts.level,
            mods: modsBataille(s.meteo),
            cibles,
            defenses: s.defenses,
            // `hp` n'est posé qu'au premier battement où l'ouvrage devient cible :
            // sans ce repli, une Redoute neuve serait muette à sa première brèche
            redouteHp: s.buildings.redoute.hp ?? structureMax('redoute', s.buildings.redoute.level),
          })
          s.wallHp = out.wallHp
          if (cibles) encaisserBatiments(s, cibles, now)
          if (out.brecheOuverte) pushToast(s, '💥', 'BRÈCHE ! Les remparts ont cédé !')
          /*
           * Le champion lance sa manœuvre, ou tombe. Les deux se disent : l'une
           * pour qu'on sache ce qui vient de changer sous nos yeux, l'autre parce
           * qu'abattre un nom pareil est le fait d'armes d'un règne.
           */
          const champ = s.battle?.champion
          if (out.championAgit && champ) {
            const def = CHAMPION_PAR_ID[champ.id]
            pushToast(s, def.capacite.emoji, `${champ.nom} : ${def.capacite.nom} !`)
          }
          if (out.championAbattu && champ) {
            const def = CHAMPION_PAR_ID[champ.id]
            s.resources.bronze = clampRes(s, 'bronze', s.resources.bronze + def.butin.bronze)
            s.faveur = Math.min(FAVEUR_MAX, s.faveur + def.butin.faveur)
            s.gods.ares.relation = Math.min(100, s.gods.ares.relation + 10)
            noter(s, 'championsAbattus')
            pushToast(s, '💀', `${champ.nom} est tombé sous vos murs !`)
            pushReport(s, champ.emoji, `${champ.nom} est tombé`, [
              `On a dépouillé le corps d’un héros devant votre porte. Les aèdes s’en empareront.`,
              `Sa manœuvre - ${def.capacite.nom} - s’est éteinte avec lui.`,
              `Butin : +${def.butin.bronze} bronze, +${def.butin.faveur} faveur. Arès, qui aime le sang versé, vous en sait gré (+10).`,
            ])
          }
          if (out.finie) finirBataille(s, out.victoireDefense, out.fuite, now)
        }

        // ── événements ──
        if (
          !s.activeEvent &&
          !s.eventOutcome &&
          !s.arcHeros &&
          !s.battle &&
          !s.expedition &&
          // on ne délibère pas entre deux assauts : le siège ne laisse pas le temps
          s.mode !== 'siege' &&
          s.tutoriel === null &&
          s.tutorialDone &&
          now - s.lastEventAt > 60_000
        ) {
          const eligibles = EVENTS.filter(
            (e) => (s.eventCooldowns[e.id] ?? 0) <= now && (!e.condition || e.condition(snap(s))),
          )
          const crises = eligibles.filter((e) => e.priorite)
          const pool = crises.length > 0 ? crises : eligibles
          const proba = crises.length > 0 ? (dtMs * vitesse) / 20_000 : (dtMs * vitesse) / 210_000
          if (pool.length > 0 && Math.random() < proba) {
            const somme = pool.reduce((a, e) => a + e.weight, 0)
            let r = Math.random() * somme
            let choisi = pool[0]
            for (const e of pool) {
              r -= e.weight
              if (r <= 0) {
                choisi = e
                break
              }
            }
            s.activeEvent = { defId: choisi.id, roll: Math.random(), startedAt: now }
            s.lastEventAt = now
          }
        }

        // ── un héros attend votre parole (jamais pendant un dilemme ni un assaut) ──
        if (s.tutorialDone) ouvrirArcMur(s)

        // ── hauts faits : on regarde si le règne vient d'entrer dans la légende ──
        verifierHautsFaits(s)

        /*
         * ── les familles : noces et enterrements, une fois par journée ──
         * On ne rattrape jamais plus d'UNE journée : rentrer après six heures
         * d'absence ne doit pas marier la moitié du village d'un coup.
         */
        {
          const jour = jourDe(s)
          if (jour !== s.dernierJourVecu) {
            s.dernierJourVecu = jour
            vieDesFamilles(s, jour)
            /*
             * Les colonies vivent sur le MÊME crochet, et pour la même raison : il ne
             * rattrape jamais plus d'une journée. Une nuit d'absence fait donc rentrer
             * un convoi et consomme une journée de sursis - pas soixante de chaque.
             */
            vieDesColonies(s, jour)
            // et la ligne postée au loin mange sa ration : même horloge, même règle -
            // une journée par journée, jamais soixante parce qu'on est parti déjeuner
            journeeDeBlocus(s)
            /*
             * ── LA FIÈVRE : UNE JOURNÉE, ET JAMAIS DEUX ──
             *
             * Elle vit dans le MÊME crochet quotidien que les noces et les
             * enterrements, et elle hérite donc de sa règle : on ne rattrape
             * jamais plus d'une journée. C'est délibéré et c'est vital ici -
             * huit heures d'absence avancent le calendrier de soixante journées,
             * et une contagion qui les rattraperait raserait le village pendant
             * une nuit. Le retour d'absence est traité ailleurs, dans
             * `simulerHorsLigne`, et il ÉTEINT la fièvre au lieu de la rejouer.
             *
             * Quand aucune fièvre ne brûle, on tire la QUATRIÈME porte : celle
             * que le joueur s'ouvre lui-même en laissant sa population coller au
             * plafond de ses maisons. Sous 85 % d'occupation, `risqueEntreeJournee`
             * rend zéro - un village qui garde de la marge ne peut PAS engendrer
             * sa propre peste, et c'est la récompense d'une dépense qu'on aurait
             * autrement toujours reportée.
             */
            if (epidemieActive(s.epidemie)) {
              appliquerFievre(s, resoudreJournee(snapEpidemie(s), Math.random), jour, now)
            } else if (Math.random() < risqueEntreeJournee(snapEpidemie(s))) {
              entrerFievre(s, 'entassement')
            }
          }
        }

        /*
         * ── les annales : un relevé chiffré toutes les trente secondes ──
         * On rattrape au plus un pas : rentrer après huit heures d'absence ne
         * doit pas remplir le tableau de mille points identiques.
         */
        if (now >= s.prochainReleveAt) {
          releverAnnales(s, now)
          s.prochainReleveAt = now + PAS_RELEVE_MS
        }

        /*
         * Missions prêtes à réclamer (toast unique). En campagne, le fil rouge du
         * bac à sable se tait : ce sont les objectifs de l'acte qui commandent, et
         * deux séries de consignes concurrentes ne feraient qu'embrouiller.
         */
        for (const m of s.campagne ? [] : missionsActives(s.missionsReclamees)) {
          if (s.missionsNotifiees.includes(m.id)) continue
          const p = m.progres(s)
          if (p.cur >= p.max && m.id !== 'nouveau-depart') {
            s.missionsNotifiees.push(m.id)
            pushToast(s, '🏅', `Mission accomplie : ${m.titre}. La récompense vous attend.`)
          }
        }

        // toasts expirés
        s.toasts = s.toasts.filter((t) => t.until > now)
      })

      // sauvegarde périodique (toutes les ~10 s)
      const st = get()
      if (!st.battle && !st.expedition && now % 10_000 < 300) st.save()
    },

    upgrade: (bId) => {
      set((s) => {
        const b = s.buildings[bId]
        const def = BUILDINGS[bId]
        const cible = b.level + 1
        if (b.targetLevel !== undefined || cible > 4) return
        if (bId !== 'agora' && cible > s.buildings.agora.level) {
          pushToast(s, '🏛️', `L’Agora doit d’abord atteindre le niveau ${cible}.`)
          return
        }
        const chantiers = chantiersMenes(s)
        if (chantiers >= 2) {
          pushToast(s, '🏗️', 'Vos ouvriers ne peuvent mener que 2 chantiers de front.')
          return
        }
        if (!payer(s, def.costs[cible - 1])) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        b.targetLevel = cible
        /*
         * LE PÉPLOS D'ATHÉNA - et une dette réglée au passage. `chantierPct`
         * existait déjà dans l'arbre des découvertes, où deux techniques le
         * promettent (« Durée des chantiers −8 % », −12 %) ; il n'était lu QUE
         * par `merveilles.ts`. Un joueur qui avait payé les deux recherches
         * bâtissait donc exactement aussi lentement qu'avant, et l'arbre lui
         * mentait. Les deux sources s'additionnent, plancher à 40 % de la durée :
         * un chantier instantané ôterait tout arbitrage à la file d'attente.
         */
        const presse = Math.max(
          0.4,
          1 - effetsTechnos(s.technos).chantierPct - bonusHecatombe(s.hecatombe, Date.now(), s.createdAt).chantierPct,
        )
        b.busyUntil = Date.now() + (MODE_TEST ? 1500 : def.times[cible - 1] * 1000 * presse)
        pushToast(s, '🏗️', `${def.nom} : chantier du niveau ${cible} lancé.`)
      })
    },

    recruter: (u, n) => {
      set((s) => {
        const def = UNITS[u]
        if (s.buildings.caserne.level < def.caserne) return
        const cout: Partial<Record<ResourceId, number>> = {}
        for (const [r, c] of Object.entries(def.cost) as [ResourceId, number][]) cout[r] = c * n
        /*
         * On n'enrôle que des bras disponibles : un artisan reste à son poste, et
         * l'on ne met pas une lance dans les mains d'un enfant. Un village peuplé
         * de nourrissons ne lève donc pas d'armée - c'est le prix d'une natalité
         * qu'on n'a pas préparée.
         */
        const dispo = enrolables(s)
        if (dispo.length < n) {
          const enfants = oisifs(s).length - dispo.length
          pushToast(
            s,
            '👥',
            dispo.length === 0
              ? enfants > 0
                ? `Aucun adulte disponible - ${enfants} enfant${enfants > 1 ? 's' : ''} attend${enfants > 1 ? 'ent' : ''} de grandir.`
                : 'Aucun villageois disponible - libérez un artisan de son poste.'
              : `Seulement ${dispo.length} adulte(s) sans emploi.`,
          )
          return
        }
        if (!payer(s, cout)) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        // les recrues quittent le village pour la caserne
        const noms = dispo.slice(0, n).map((v) => v.nom)
        for (const v of dispo.slice(0, n)) {
          s.villageois.splice(s.villageois.indexOf(v), 1)
        }
        s.pop -= n
        pushToast(s, def.emoji, `${noms.join(', ')} prend${n > 1 ? 'nent' : ''} les armes.`)
        const now = Date.now()
        const vitesse = MODE_TEST
          ? 0.03
          : (s.buildings.caserne.level >= 4 ? 0.75 : 1) *
            (now < s.aresBoostUntil ? 0.5 : 1) *
            // « Métier » : Athéna presse les casernes, pour toujours
            (1 - bonusFaveurs(s).recruesPct) *
            // et le péplos les presse le temps d'une saison
            (1 - bonusHecatombe(s.hecatombe, now, s.createdAt).recruesPct) *
            // la main dure presse la caserne, le pieux la retarde
            Math.max(0.4, 1 - effetsChef(s.dynastie?.chef?.traits).recruesPct)
        const dernier = s.recruitQueue[s.recruitQueue.length - 1]
        const debut = dernier ? dernier.finishAt + (dernier.restant - 1) * UNITS[dernier.unit].time * 1000 * vitesse : now
        s.recruitQueue.push({ unit: u, restant: n, finishAt: debut + def.time * 1000 * vitesse })
      })
    },

    reparerRemparts: () => {
      set((s) => {
        if (s.battle) return
        const max = murMax(s)
        const manque = max - s.wallHp
        if (manque <= 0) return
        const cout = Math.ceil(manque / 8)
        if (!payer(s, { pierre: cout })) {
          pushToast(s, '❌', `Il faut ${cout} pierre pour réparer.`)
          return
        }
        s.wallHp = max
        s.brechesMur = []
        pushToast(s, '🧱', 'Remparts réparés : les pans effondrés sont relevés.')
      })
    },

    construireTour: () => {
      set((s) => {
        const max = TOURS_MAX[s.buildings.remparts.level]
        if (s.battle) return
        if (max === 0) {
          pushToast(s, '🏹', 'Il faut des remparts de niveau 2 pour asseoir une tour.')
          return
        }
        if (s.tours >= max) {
          pushToast(s, '🏹', 'L’enceinte ne peut porter davantage de tours - rehaussez les remparts.')
          return
        }
        if (!payer(s, TOUR_COUTS[s.tours])) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        s.tours++
        pushToast(s, '🏹', `Tour d’archers dressée (${s.tours}/${max}). Sa silhouette attire l’œil des pillards…`)
      })
      get().save()
    },

    envoyerEspion: (mission, villageois, villageId) => {
      set((s) => {
        const now = Date.now()
        const snap = snapEspions(s, now)
        if ((s.espions ?? []).some((m) => m.type === mission)) {
          pushToast(s, '🔍', 'Un éclaireur est déjà parti pour cette mission.')
          return
        }
        const def = CIBLES[mission]
        if (!payer(s, def.cout)) {
          pushToast(s, '❌', 'Ressources insuffisantes pour équiper l’éclaireur.')
          return
        }
        // un villageois part vraiment : c'est un bras de moins tant qu'il est dehors
        const v = villageois ? s.villageois.find((x) => x.id === villageois) : null
        const m = preparerMission(mission, snap, {
          id: uid('esp'),
          villageois: v ? v.id : null,
          nom: v ? v.nom : 'Un éclaireur de métier',
          villageId,
        })
        if (v) v.poste = null
        s.espions.push(m)
        pushToast(s, '🔍', `${m.nom} part en reconnaissance.`)
      })
      get().save()
    },

    chercher: (id) => {
      set((s) => {
        if (s.recherche) {
          pushToast(s, '📜', 'Le conseil ne mène qu’une recherche à la fois.')
          return
        }
        if (s.technos.includes(id)) return
        const snap = { buildings: s.buildings, resources: s.resources, technos: s.technos }
        const manque = manquePourTechno(id, s.technos, snap)
        if (manque.length > 0) {
          pushToast(s, '📜', manque[0])
          return
        }
        if (!payer(s, coutTechno(id))) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        s.recherche = { id, finAt: Date.now() + dureeTechno(id, snap) }
        pushToast(s, '📜', 'Le conseil se met à l’étude.')
      })
      get().save()
    },

    batirMerveille: (id) => {
      set((s) => {
        // une seule par règne : entamée ou achevée, la place est prise
        if (s.merveille) {
          pushToast(s, '🏛️', 'Votre règne a déjà choisi sa merveille.')
          return
        }
        const verdict = peutBatirMerveille(
          id,
          { buildings: s.buildings, resources: s.resources, merveille: s.merveille },
          s.technos,
        )
        if (!verdict.ok) {
          pushToast(s, '🏛️', verdict.manques[0] ?? 'Ce projet n’est pas à votre portée.')
          return
        }
        if (!payer(s, coutMerveille(id))) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        s.merveille = { id, finAt: Date.now() + dureeMerveille(id, s.technos), faite: false }
        pushToast(s, '🏛️', 'Le grand chantier du règne est ouvert.')
      })
      get().save()
    },

    vendre: (res, lots) => {
      set((s) => {
        const marge = MARGE_PORT[s.buildings.port.level]
        if (marge <= 0 || res === 'bronze') return
        const charretees = Math.max(1, Math.min(4, Math.round(lots)))
        const quantite = charretees * LOT_VENTE
        /*
         * Débit DIRECT et non par `payer()` : sous MODE_TEST celui-ci renvoie vrai
         * sans rien prélever, et le marché deviendrait une machine à lingots.
         */
        if (s.resources[res] < quantite) {
          pushToast(s, '⚓', 'Pas assez de marchandise à charger.')
          return
        }
        s.resources[res] -= quantite
        const paye = charretees * prixVente(res, s.cours, marge)
        s.resources.bronze = clampRes(s, 'bronze', s.resources.bronze + paye)
        pushToast(s, '⚓', `${quantite} ${RES[res].nom.toLowerCase()} vendus pour ${paye} bronze.`)
      })
      get().save()
    },

    acheter: (res, lots) => {
      set((s) => {
        const marge = MARGE_PORT[s.buildings.port.level]
        if (marge <= 0 || res === 'bronze') return
        const charretees = Math.max(1, Math.min(4, Math.round(lots)))
        const prix = charretees * prixAchat(res, s.cours, marge)
        if (s.resources.bronze < prix) {
          pushToast(s, '⚓', `Il faut ${prix} bronze pour cet achat.`)
          return
        }
        s.resources.bronze -= prix
        s.resources[res] = clampRes(s, res, s.resources[res] + charretees * LOT_VENTE)
        pushToast(s, '⚓', `${charretees * LOT_VENTE} ${RES[res].nom.toLowerCase()} achetés pour ${prix} bronze.`)
      })
      get().save()
    },

    envoyerCaravane: (villageId, res, lots, escorte = 0) => {
      set((s) => {
        const now = Date.now()
        const snap = snapCommerce(s, now)
        if (s.buildings.port.level <= 0) {
          pushToast(s, '🐫', 'Il faut un port pour lever une caravane.')
          return
        }
        const motif = raisonRouteFermee(villageId, snap)
        if (motif) {
          pushToast(s, '🚧', motif)
          return
        }
        if (s.caravanes.length >= caravanesMax(s.buildings.port.level)) {
          pushToast(s, '🐫', 'Tous vos convois sont déjà en route - agrandissez le port.')
          return
        }
        const charretees = Math.max(1, Math.min(4, Math.round(lots)))
        const charge = chargeCaravane(res, charretees)
        const quantite = charge[res] ?? 0
        if (s.resources[res] < quantite) {
          pushToast(s, '🐫', 'Pas assez de marchandise pour charger ce convoi.')
          return
        }
        s.resources[res] -= quantite
        /*
         * L'ESCORTE, ET POURQUOI ELLE S'APPLIQUE ICI ET NULLE PART AILLEURS.
         *
         * `Caravane.risque` est FIGÉ AU DÉPART, et son commentaire dit pourquoi : on
         * l'a MONTRÉ au joueur avant qu'il charge, il serait déloyal de le recalculer
         * au retour. L'escorte doit donc entrer dans le nombre figé, et par la MÊME
         * fonction que celle dont le panneau s'est servi (`risqueEscorte`) - deux
         * arithmétiques auraient fini par diverger d'un point, et c'est exactement ce
         * point que le joueur relit sur la carte du convoi.
         *
         * Le nombre de galères est BORNÉ par `escorteMax` : un appel direct qui en
         * demanderait cinq n'en obtient pas plus que la flotte n'en a au mouillage, et
         * une route de terre n'en obtient aucune - on n'escorte pas des mulets.
         */
        const f = flotteSaine(s)
        const galeres = Math.max(0, Math.min(Math.round(escorte), escorteMax(f, villageId)))
        const car = creerCaravane(uid('car'), villageId, charge, snap)
        if (galeres > 0) {
          car.risque = risqueEscorte(car.risque, galeres)
          f.coques = retenir(
            f.coques,
            libres(f, 'pentecontere')
              .slice(0, galeres)
              .map((c) => c.id),
            { par: PAR_ESCORTE, ref: car.id },
          )
        }
        s.caravanes.push(car)
        pushToast(
          s,
          '🐫',
          `Convoi parti pour ${VILLAGES_PAR_ID[villageId]?.nom ?? 'la Troade'}${galeres > 0 ? ` sous ${galeres} galère${galeres > 1 ? 's' : ''}` : ''}.`,
        )
      })
      get().save()
    },

    /*
     * LE CHANTIER NAVAL. Trois gestes, et l'ordre compte, comme pour l'hécatombe :
     *  1. on juge la recevabilité AVANT de toucher à quoi que ce soit, et le refus
     *     est DIT - un bouton qui ne fait rien est pire qu'un bouton absent ;
     *  2. on ne pose la quille qu'APRÈS le paiement, sinon un paiement refusé
     *     laisserait une cale occupée par une coque que personne n'a payée ;
     *  3. la coque N'EXISTE QU'À L'ÉCHÉANCE. `batirNavire` ne crée aucune coque -
     *     c'est le battement qui la met à l'eau. C'est pour cela que le plafond du
     *     port compte les chantiers (`coquesComptees`) : sans quoi on mettrait neuf
     *     quilles en cale au petit quai et le plafond ne serait plus qu'un délai.
     */
    batirNavire: (type) => {
      set((s) => {
        const now = Date.now()
        const defNav = NAVIRES[type]
        if (!defNav) return
        flotteSaine(s)
        const refus = refusChantier(snapFlotte(s, now))
        if (refus) {
          pushToast(s, '🚢', motifRefusChantier(refus, s.buildings.port.level))
          return
        }
        if (!payer(s, defNav.cout)) {
          pushToast(s, '❌', `Il faut ${defNav.cout.bois ?? 0} bois et ${defNav.cout.bronze ?? 0} bronze pour cette coque.`)
          return
        }
        s.flotte.chantiers.push(creerChantier(uid('coque'), type, now))
        pushToast(
          s,
          defNav.emoji,
          `${defNav.nom} : quille en cale, à l’eau dans ${Math.round(defNav.chantierMs / 1000)} s.`,
        )
      })
      get().save()
    },

    /*
     * DÉSARMER UNE COQUE. Ce n'est pas une commodité de rangement : sans elle, trois
     * nefs et aucune galère au petit quai forment un CUL-DE-SAC dont on ne sort qu'en
     * payant deux niveaux de port. Le plafond doit être un arbitrage, pas une
     * punition irréversible.
     *
     * On ne rend que le BOIS, et seulement les deux cinquièmes : les clous, l'éperon
     * et les ferrures sont repartis dans les armes depuis longtemps. Et l'on ne dépèce
     * jamais une coque en mer - elle est retenue par un convoi ou par la colonne, et
     * la faire disparaître laisserait un convoi escorté par un fantôme.
     */
    desarmerNavire: (id) => {
      set((s) => {
        const f = flotteSaine(s)
        const cible = f.coques.find((c) => c.id === id)
        if (!cible) return
        if (cible.retenue) {
          pushToast(s, '🚢', 'Cette coque est en mer. On ne dépèce pas un navire qu’on attend.')
          return
        }
        const defNav = NAVIRES[cible.type]
        const rendu = recuperationDesarmement(cible.type)
        f.coques = couler(f.coques, [id])
        for (const [r, n] of Object.entries(rendu) as [ResourceId, number][]) {
          s.resources[r] = clampRes(s, r, s.resources[r] + n)
        }
        pushToast(s, '🪓', `${defNav.nom} dépecée sur la grève : +${rendu.bois ?? 0} bois, un mouillage libéré.`)
      })
      get().save()
    },

    poserQuestion: (q, cible) => {
      set((s) => {
        const now = Date.now()
        const c = consulterOracle(
          q,
          { ...s, now, jour: jourDe(s), etoilesTotal: totalEtoiles(s.expeditions), cible: cible ?? null },
          { faveur: s.faveur, grain: s.resources.grain, cooldowns: s.oracles },
        )
        s.oracleReponse = { question: q, lignes: c.lignes, at: now }
        /*
         * Le contrat de l'oracle : il ne facture jamais du vide. S'il ne voit
         * rien, on ne prélève ni faveur ni grain et le cooldown ne part pas -
         * sans quoi le seul mécanisme d'information fiable du jeu deviendrait
         * une loterie.
         */
        if (!c.ok) return
        s.faveur -= c.coutFaveur
        s.resources.grain = Math.max(0, s.resources.grain - c.coutGrain)
        s.oracles[q] = c.prochainAt
        pushReport(s, ORACLES[q].emoji, `Oracle : ${ORACLES[q].nom}`, c.lignes)
      })
      get().save()
    },

    exposerRelique: (id) => {
      set((s) => {
        if (!s.reliques.includes(id)) return
        if (!peutExposer(id, s.reliquesExposees, s.buildings.temple.level)) {
          pushToast(s, '🏺', 'Aucune niche libre au temple - retirez d’abord une relique.')
          return
        }
        s.reliquesExposees.push(id)
        pushToast(s, RELIQUE_PAR_ID[id].emoji, `${RELIQUE_PAR_ID[id].nom} prend sa niche.`)
      })
      get().save()
    },

    retirerRelique: (id) => {
      set((s) => {
        s.reliquesExposees = s.reliquesExposees.filter((x) => x !== id)
      })
      get().save()
    },

    construireDefense: (id) => {
      set((s) => {
        if (s.battle) {
          pushToast(s, '⚔️', 'On ne creuse pas une poterne sous les flèches.')
          return
        }
        const def = DEFENSES_DEFS[id]
        const niveau = id === 'acropole' ? s.defenses.acropole : s.defenses[id] ? 1 : 0
        if (niveau >= def.max) return
        if (s.buildings.remparts.level < def.rempartsRequis) {
          pushToast(s, def.emoji, `Il faut des remparts de niveau ${def.rempartsRequis} pour cet ouvrage.`)
          return
        }
        if (!payer(s, def.couts[niveau])) {
          pushToast(s, '❌', 'Ressources insuffisantes.')
          return
        }
        if (id === 'acropole') s.defenses.acropole++
        else s.defenses[id] = true
        // l'acropole ceint le cœur : l'agora encaisse aussitôt la structure gagnée
        if (id === 'acropole') {
          const a = s.buildings.agora
          a.hp = structureMax('agora', a.level) + hpAcropole(s.defenses.acropole)
        }
        pushToast(s, def.emoji, `${def.nom} achevée.`)
        pushReport(s, def.emoji, def.nom, [def.desc, `Effet : ${def.effet(id === 'acropole' ? s.defenses.acropole : 1)}.`])
      })
      get().save()
    },

    affecter: (villageoisId, poste) => {
      set((s) => {
        const v = s.villageois.find((x) => x.id === villageoisId)
        if (!v) return
        if (poste === null) {
          v.poste = null
          return
        }
        if (postesTotal(s, poste) <= 0) {
          pushToast(s, '🚧', `${BUILDINGS[poste].nom} n’offre aucun poste à ce niveau.`)
          return
        }
        if (v.poste !== poste && postesPourvus(s, poste) >= postesTotal(s, poste)) {
          pushToast(s, '👥', `Tous les postes de ${BUILDINGS[poste].nom} sont déjà tenus.`)
          return
        }
        v.poste = poste
      })
      get().save()
    },

    echanger: (donner, recevoir) => {
      set((s) => {
        const niveau = s.buildings.port.level
        if (niveau < 1 || donner === recevoir) return
        // le comptoir échange à la valeur, marge du port comprise
        const coutDonne = coutEchange(niveau, donner, recevoir)
        const cout: Partial<Record<ResourceId, number>> = {}
        cout[donner] = coutDonne
        // entrepôt plein : on refuse AVANT d'encaisser, sinon le joueur paie pour rien
        if (s.resources[recevoir] >= stockageMax(s)) {
          pushToast(s, '📦', `L’entrepôt est plein de ${RES[recevoir].nom.toLowerCase()} : agrandissez l’Agora.`)
          return
        }
        if (!payer(s, cout)) {
          pushToast(s, '❌', `Il faut ${coutDonne} ${RES[donner].nom.toLowerCase()} pour cet échange.`)
          return
        }
        s.resources[recevoir] = clampRes(s, recevoir, s.resources[recevoir] + LOT_ECHANGE)
        pushToast(s, '⚓', `Échange : −${coutDonne} ${RES[donner].nom.toLowerCase()} → +${LOT_ECHANGE} ${RES[recevoir].nom.toLowerCase()}`)
      })
    },

    sacrifier: (g) => {
      set((s) => {
        if (s.buildings.temple.level < GODS[g].temple) return
        if (!payer(s, { grain: 50 })) {
          pushToast(s, '❌', 'Il faut 50 grain pour un sacrifice.')
          return
        }
        s.gods[g].relation = Math.min(100, s.gods[g].relation + 8)
        s.faveur = Math.min(FAVEUR_MAX, s.faveur + 5)
        pushToast(s, GODS[g].emoji, `La fumée du sacrifice plaît à ${GODS[g].nom}. (+8 relation, +5 faveur)`)
      })
    },

    /*
     * L'HÉCATOMBE. Tout ce qui suit est ORDONNÉ, et l'ordre compte :
     *  1. on juge la recevabilité AVANT de toucher à quoi que ce soit, et le
     *     refus est DIT - un bouton qui ne fait rien est pire qu'un bouton absent ;
     *  2. on pose l'état AVANT les effets à un coup, parce que `murRefait` lit
     *     `murMax(s)`, qui lit à son tour le `murPct` du rite : l'enceinte doit se
     *     remaçonner à sa hauteur NOUVELLE, pas à l'ancienne ;
     *  3. le répit est un `Math.max` et non une addition : deux appels ne peuvent
     *     pas empiler deux cycles, et une trêve n'avance jamais l'assaut qu'elle
     *     est censée repousser.
     */
    offrirHecatombe: (g) => {
      set((s) => {
        const now = Date.now()
        const rite = RITES_HECATOMBE[g]
        if (!rite) return
        const refus = refusHecatombe(
          {
            temple: s.buildings.temple.level,
            relation: relationEffective(s, g),
            faveur: s.faveur,
            hecatombe: s.hecatombe,
            now,
            createdAt: s.createdAt,
          },
          g,
        )
        if (refus) {
          pushToast(s, GODS[g].emoji, motifRefus(refus, g))
          return
        }
        if (!payer(s, COUT_HECATOMBE)) {
          pushToast(s, '❌', 'Il faut 350 grain et 90 bronze pour cent bêtes.')
          return
        }
        s.faveur -= COUT_FAVEUR_HECATOMBE
        s.hecatombe = { dieu: g, saison: indexSaison(now, s.createdAt) }
        s.gods[g].relation = Math.min(100, s.gods[g].relation + HECATOMBE_RELATION)
        noter(s, 'hecatombes')

        // les effets à UN COUP, une fois l'état posé (voir le point 2 ci-dessus)
        if (rite.effet.murRefait && murMax(s) > 0) s.wallHp = murMax(s)
        if (rite.effet.repitMs > 0) {
          s.nextAttackAt = Math.max(s.nextAttackAt, now + rite.effet.repitMs)
          s.warned = false
        }
        s.moraleMods.push({ id: uid('m'), label: rite.nom, delta: rite.morale, expiresAt: now + HECATOMBE_MORALE_MS })

        pushToast(s, rite.emoji, `${rite.nom} - ${rite.promesse}`)
        pushReport(s, rite.emoji, `Hécatombe à ${GODS[g].nom} - ${rite.nom}`, [
          ...rite.recit,
          `L’effet tient jusqu’au basculement de saison. Le troupeau saigné coûte un cinquième du grain.`,
        ])
      })
      get().save()
    },

    /*
     * COURONNER UN HÉRITIER. Trois gestes, et l'ordre compte.
     *
     * On vérifie d'abord que le prétendant est bien de la liste que le panneau a
     * montrée - et non n'importe quel habitant passé par un appel direct : la
     * liste des candidats est la règle, pas une commodité d'affichage.
     *
     * Puis on le RETIRE du village, en deux gestes simultanés. C'est le piège de
     * `syncVillageois`, qui recomplète la liste jusqu'à `pop` à chaque battement :
     * retirer l'habitant sans décrémenter `pop` l'aurait fait renaître au battement
     * suivant sous un autre nom, et décrémenter `pop` sans retirer le bon aurait
     * fait disparaître un oisif au hasard. Son conjoint devient veuf comme pour
     * n'importe quel départ - sans quoi il resterait un foyer qui n'existe plus.
     *
     * Enfin le trône se referme et la vacance s'éteint.
     */
    faconnerChef: (nom, allure) => {
      set((s) => {
        s.dynastie.allure = assainirAllure(allure)
        const chef = s.dynastie.chef
        if (!chef) return
        chef.nom = nom.replace(/\s+/g, ' ').trim().slice(0, 24) || chef.nom
        chef.faconne = true
      })
      get().save()
    },

    couronner: (villageoisId) => {
      set((s) => {
        if (s.dynastie.vacanceDepuis === null) return
        const jour = jourDe(s)
        const liste = candidats(s.villageois, jour, s.dynastie.passes.at(-1)?.lignee ?? null)
        const choisi = liste.find((c) => c.id === villageoisId)
        if (!choisi) {
          pushToast(s, '👑', 'Ce prétendant n’est plus de ceux que le village reconnaîtrait.')
          return
        }
        const habitant = s.villageois.find((v) => v.id === villageoisId)
        if (!habitant) return

        const chef: Chef = {
          nom: choisi.nom,
          lignee: choisi.lignee,
          neLe: habitant.neLe ?? jour - Math.round(choisi.age / 2),
          depuis: jour,
          traits: choisi.traits,
          metier: choisi.metier,
        }
        // il quitte le village pour le sceptre : les DEUX gestes, ensemble
        s.villageois = s.villageois.filter((v) => v.id !== villageoisId)
        s.pop = Math.max(0, s.pop - 1)
        veuvage(s, habitant)

        s.dynastie.chef = chef
        s.dynastie.vacanceDepuis = null
        noter(s, 'chefs')

        const noms = chef.traits.map((id) => TRAITS_PAR_ID[id]?.nom).filter(Boolean)
        pushToast(s, '👑', `${chef.nom} des ${chef.lignee} prend le sceptre. ${noms.join(', ')}.`)
        pushReport(s, '👑', `${chef.nom} des ${chef.lignee} règne`, [
          `${choisi.age} ans, ${choisi.metierNom.toLowerCase()} de son métier - le village perd ce bras.`,
          ...chef.traits.map((id) => {
            const d = TRAITS_PAR_ID[id]
            return d ? `${d.nom} - ${d.effet}` : ''
          }).filter(Boolean),
          'L’interrègne s’achève : les corvées se répartissent de nouveau.',
        ])
      })
      get().save()
    },

    /*
     * FONDER UNE COLONIE. Le geste le plus lourd du jeu après la merveille, et le
     * seul qui coûte des habitants NOMMÉS.
     *
     * ⚠️ LES DEUX GESTES, ENSEMBLE (piège de `syncVillageois`). Cette boucle tourne à
     * chaque battement et recomplète `s.villageois` jusqu'à `s.pop` en retirant
     * « d'abord les oisifs ». Retirer les colons sans décrémenter `pop` les ferait
     * renaître au battement suivant sous d'autres noms et avec d'autres métiers - le
     * joueur aurait embarqué ses tailleurs de pierre et retrouvé deux inconnus à leur
     * place. Décrémenter `pop` sans retirer les bons ferait disparaître des oisifs au
     * hasard. Et `veuvage` pour chacun, sinon le conjoint resté au village garde un
     * lien vers un absent : il n'est plus un parti possible et compte comme un foyer
     * qui ne fera jamais d'enfant - le village cesse de croître sans qu'on sache
     * pourquoi.
     */
    fonderColonie: (siteId, vocation, villageoisIds, garnison) => {
      set((s) => {
        const site = SITES_PAR_ID[siteId]
        if (!site) return
        const jour = jourDe(s)
        /*
         * On ne retient que des ADULTES, et AVANT de juger. Un enfant ne tient pas
         * une rame et ne rend rien à la carrière ; filtrer après `refusFondation`
         * aurait laissé passer une nef de quatre noms dont deux enfants, qui partait
         * donc à deux.
         */
        const partants = (villageoisIds ?? [])
          .map((id) => s.villageois.find((v) => v.id === id))
          .filter((v): v is Villageois => !!v && ageDe(v, jour) >= AGE_ADULTE)
        const refus = refusFondation(
          {
            port: s.buildings.port.level,
            colonies: s.colonies,
            pop: s.pop,
            // ⚠️ FLOTTE : remplacer par la lecture de `flotte.ts` (une nef libre)
            nefLibre: true,
          },
          siteId,
          partants.map((v) => v.metier),
        )
        if (refus) {
          pushToast(s, '🏝️', motifRefusColonie(refus))
          return
        }
        if (!payer(s, COUT_FONDATION)) {
          pushToast(s, '❌', 'Il faut une nef, ses agrès et les vivres de la première saison.')
          return
        }
        const ids = new Set(partants.map((v) => v.id))
        s.villageois = s.villageois.filter((v) => !ids.has(v.id))
        s.pop = Math.max(0, s.pop - partants.length)
        for (const v of partants) veuvage(s, v)

        // les soldats laissés là-bas quittent votre armée pour de bon
        const laisses = detacherSoldats(s, garnison)
        s.colonies.push(
          creerColonie(siteId, vocation, partants.map((v) => v.metier), laisses, jour),
        )
        noter(s, 'coloniesFondees')

        const voc = VOCATIONS[vocation]
        pushToast(s, site.emoji, `${site.nom} est fondée. ${partants.length} colons ne reverront pas le village.`)
        pushReport(s, site.emoji, `Fondation de ${site.nom}`, [
          `${partants.map((v) => v.nom).join(', ')} ont embarqué avec les vivres d’une saison.`,
          `${voc.nom} : le premier convoi est attendu dans ${site.journees} journée(s).`,
          laisses >= site.menace
            ? `${laisses} hommes tiennent la palissade : un raid sera repoussé sans vous.`
            : `${laisses} homme(s) sur ${site.menace} : la palissade ne tiendra pas seule, et ils le savent.`,
          'Ils ne reviendront pas. Une colonie ne se reprend pas - elle se perd.',
        ])
      })
      get().save()
    },

    /*
     * RÉORIENTER. Le seul arbitrage qui ne coûte rien en marchandises, et c'est
     * délibéré : arracher un homme à son sillon pour le mettre au front de taille se
     * paie par CEUX QUI LE SUBISSENT, pas par un coffre. Quinze de loyauté, et le
     * convoi en préparation est défait - on repart d'un trajet plein.
     */
    reorienterColonie: (siteId, vocation) => {
      set((s) => {
        const c = colonieDe(s.colonies, siteId)
        if (!c || c.vocation === vocation || !VOCATIONS[vocation]) return
        const site = SITES_PAR_ID[siteId]
        c.vocation = vocation
        c.loyaute = Math.max(0, c.loyaute - LOYAUTE_REORIENTATION)
        c.dernierConvoi = jourDe(s)
        noter(s, 'coloniesReorientees')
        const voc = VOCATIONS[vocation]
        const carg = cargaison(c)
        pushToast(s, '🧭', `${site?.nom ?? siteId} passe à : ${voc.nom.toLowerCase()}.`)
        pushReport(s, '🧭', `${site?.nom ?? siteId} change de main-d’œuvre`, [
          `On abandonne l’ouvrage en cours pour ${voc.nom.toLowerCase()}. Le convoi qui se chargeait est défait.`,
          `Prochain convoi dans ${site?.journees ?? 3} journée(s) : ${resumeCargaison(carg.res, carg.n)}.`,
          `Les colons l’ont pris pour ce que c’est : −${LOYAUTE_REORIENTATION} de loyauté.`,
        ])
      })
      get().save()
    },

    /*
     * RENFORCER. Des hommes qui partent tenir une palissade qu'on ne verra jamais.
     * Ils quittent `s.army` définitivement : c'est le prix de défendre là où l'on ne
     * peut pas se rendre, et c'est ce qui fait de la garnison un arbitrage plutôt
     * qu'une case à cocher.
     */
    renforcerColonie: (siteId, n) => {
      set((s) => {
        const c = colonieDe(s.colonies, siteId)
        if (!c) return
        const pris = detacherSoldats(s, Math.max(1, Math.round(n)))
        if (pris === 0) {
          pushToast(s, '🛡️', 'Aucun homme sous les armes à détacher.')
          return
        }
        c.garnison += pris
        const site = SITES_PAR_ID[siteId]
        noter(s, 'coloniesRenforcees')
        pushToast(
          s,
          '🛡️',
          `${pris} homme(s) partent tenir ${site?.nom ?? 'la colonie'} - ils ne défendront plus vos murs.`,
        )
      })
      get().save()
    },

    /*
     * SECOURIR. La famine et la révolte se paient en marchandises ; le raid se COUVRE
     * avec des hommes, et ces hommes restent là-bas.
     *
     * On vérifie l'effectif AVANT de détacher quoi que ce soit, et non après : un
     * premier jet prenait les soldats puis les « rendait » en lanciers quand le compte
     * n'y était pas - il transformait donc silencieusement un hoplite en lancier à
     * chaque secours refusé.
     */
    secourirColonie: (siteId) => {
      set((s) => {
        const c = colonieDe(s.colonies, siteId)
        if (!c || !c.epreuve) return
        const site = SITES_PAR_ID[siteId]
        const quoi = c.epreuve.id
        const def = EPREUVES[quoi]
        if (def.soldats) {
          const besoin = soldatsSecours(c)
          /*
           * ⚠️ `soldatsDetachables` ET NON `armeeTotale`, et le panneau le faisait déjà
           * bien - c'était l'action qui portait encore le mauvais calcul.
           *
           * `armeeTotale` additionne les SEPT unités, béliers et chars compris, alors
           * que `detacherSoldats` ne prend jamais un engin : ils ne montent pas sur une
           * nef pour tenir une palissade. Un règne à six béliers et zéro fantassin
           * franchissait donc le contrôle, ne détachait PERSONNE, et l'épreuve se
           * fermait quand même : le raid était couvert gratuitement.
           */
          if (soldatsDetachables(s.army) < besoin) {
            pushToast(s, '🛡️', `Il faut ${besoin} homme(s) sous les armes pour couvrir ${site?.nom ?? 'la colonie'}.`)
            return
          }
          c.garnison += detacherSoldats(s, besoin)
        } else if (!payer(s, coutSecours(quoi))) {
          pushToast(s, '❌', 'Les coffres n’y suffisent pas.')
          return
        }
        c.loyaute = Math.min(100, c.loyaute + LOYAUTE_SECOURS[quoi])
        c.epreuve = null
        noter(s, 'coloniesSecourues')
        pushToast(s, '⛵', `${site?.nom ?? siteId} est secourue.`)
        pushReport(s, '⛵', `Secours porté à ${site?.nom ?? siteId}`, [
          quoi === 'famine'
            ? 'La nef est entrée dans la baie au troisième jour. On a déchargé le grain sur la grève, devant tout le monde.'
            : quoi === 'raid'
              ? 'Les hommes détachés ont pris place sur la palissade. La bande a compté, et n’est pas revenue.'
              : 'Le présent a été porté sur la place, et la fête a duré la nuit. Personne n’a reparlé d’élire un chef.',
          `La colonie s’en souviendra : +${LOYAUTE_SECOURS[quoi]} de loyauté.`,
        ])
      })
      get().save()
    },

    /*
     * ABANDONNER. Il faut une porte de sortie : sans elle, une colonie condamnée
     * saigne le règne pour toujours et le joueur n'a que le choix de regarder.
     *
     * La garnison rembarque, les COLONS NON - et c'est tout le poids du système. Des
     * soldats obéissent à un ordre de retraite ; des familles qui ont brûlé leurs
     * nefs et enterré leurs morts là-bas ne rentrent pas. `pop` ne remonte donc pas
     * d'un seul point. Ils reviennent en LANCIERS : la garnison est un nombre et non
     * une table d'unités (voir le commentaire de `Colonie.garnison`), et leur
     * équipement est resté sur la palissade.
     */
    abandonnerColonie: (siteId) => {
      set((s) => {
        const c = colonieDe(s.colonies, siteId)
        if (!c) return
        const site = SITES_PAR_ID[siteId]
        const rentres = c.garnison
        const restes = colonsDe(c)
        s.army.lancier += rentres
        s.colonies = s.colonies.filter((x) => x.site !== siteId)
        noter(s, 'coloniesAbandonnees')
        pushToast(s, '🏳️', `${site?.nom ?? siteId} est abandonnée. ${restes} colons restent là-bas.`)
        pushReport(s, '🏳️', `${site?.nom ?? siteId} est abandonnée`, [
          `La garnison - ${rentres} homme(s) - a rembarqué et rejoint vos rangs comme lanciers.`,
          `Les ${restes} colons restent. Ils ont brûlé leurs nefs en arrivant ; ils ne rentreront pas.`,
          'La nef que la colonie retenait est rendue au mouillage.',
        ])
      })
      get().save()
    },

    benir: (g) => {
      set((s) => {
        const dieu = GODS[g]
        const now = Date.now()
        const bataille = s.battle ?? (s.expedition && !s.expedition.result ? s.expedition.battle : null)
        if (s.buildings.temple.level < dieu.temple) return
        if (s.gods[g].cooldownUntil > now) return
        if (dieu.benediction.batailleUniquement && !bataille) {
          pushToast(s, dieu.emoji, `${dieu.benediction.nom} ne peut être invoquée qu’en bataille.`)
          return
        }
        if (g === 'poseidon' && murMax(s) <= 0) {
          pushToast(s, '🔱', 'Aucun rempart à consolider - bâtissez d’abord une enceinte.')
          return
        }
        const cout = coutBenediction(s, g)
        if (s.faveur < cout) {
          pushToast(s, '❌', `Il faut ${cout} de faveur.`)
          return
        }
        s.faveur -= cout
        s.gods[g].cooldownUntil = now + dieu.benediction.cooldown / (MODE_TEST ? 12 : 1)
        s.gods[g].relation = Math.min(100, s.gods[g].relation + 2)
        noter(s, 'benedictions')
        /*
         * Ferveur : plus le dieu vous chérit, plus son bras est lourd - et plus sa
         * manifestation est spectaculaire (le palier pilote la mise en scène).
         *
         * On lit la relation EFFECTIVE, pas la brute : l'orgueil d'Agamemnon
         * (−10 sur tous les Olympiens) était jusqu'ici purement cosmétique sur les
         * bénédictions. Le panthéon annonçait ×1,24, le joueur recevait ×1,30 - et
         * le seul héros dont le passif soit un DÉFAUT ne coûtait rien.
         */
        const rel = relationEffective(s, g)
        const force = multRelation(rel)
        const palier = palierFerveur(rel)
        const pct = (x: number) => Math.round(x * 100)
        if (bataille && g !== 'zeus') marqueDivine(bataille, now, g, palier)

        switch (g) {
          case 'zeus': {
            if (bataille) {
              // le ciel gronde déjà : la foudre du maître du tonnerre tombe plus lourd
              const orage = s.meteo === 'orage' ? BONUS_ORAGE_ZEUS : 1
              const touches = foudreDeZeus(bataille, now, force * orage, palier)
              pushToast(
                s,
                '⚡',
                `La foudre de Zeus frappe ${touches} ennemis (${pct(force * orage)} % de puissance)${orage > 1 ? ' - l’orage la porte !' : ''}`,
              )
            }
            break
          }
          case 'poseidon': {
            const max = murMax(s)
            const part = 0.45 * force
            s.wallHp = Math.min(max, Math.round(s.wallHp + max * part))
            // le trident ressoude : les pans à terre se relèvent, dedans comme dehors
            s.brechesMur = []
            // en pleine bataille, les pans effondrés se relèvent aussi
            if (s.battle) {
              if (s.battle.secteurs.some((x) => x.breche)) noter(s, 'brecheRecollee')
              for (const sec of s.battle.secteurs) {
                sec.hp = Math.min(sec.max, sec.hp + sec.max * part)
                if (sec.hp > 0) sec.breche = false
              }
              s.battle.breche = s.battle.secteurs.every((x) => x.breche)
            }
            pushToast(s, '🔱', `Les pierres se ressoudent : remparts restaurés de ${pct(part)} %.`)
            break
          }
          case 'athena': {
            if (bataille) {
              // ferveur haute = réduction plus forte ET plus longue
              const reduction = Math.max(0.15, 1 - 0.6 * force)
              bataille.defBuffUntil = now + 25_000 * force
              bataille.defBuffForce = reduction
              pushToast(
                s,
                '🦉',
                `L’Égide couvre vos combattants (−${pct(1 - reduction)} % de dégâts subis, ${Math.round(25 * force)} s).`,
              )
            }
            break
          }
          case 'ares': {
            if (bataille) {
              bataille.atkBuffUntil = now + 25_000 * force
              bataille.atkBuffForce = 1 + 0.6 * force
              pushToast(
                s,
                '🐗',
                `Fureur d’Arès : +${pct(0.6 * force)} % d’attaque pendant ${Math.round(25 * force)} s !`,
              )
            } else {
              s.aresBoostUntil = now + 60_000 * force
              if (s.recruitQueue.length > 0) {
                const job = s.recruitQueue[0]
                job.finishAt = now + (job.finishAt - now) / 2
              }
              pushToast(s, '🐗', `Arès presse vos recrues : formation accélérée (${Math.round(60 * force)} s).`)
            }
            break
          }
        }
      })
    },

    /*
     * Acheter une grâce. C'est le seul endroit du jeu où la relation à un dieu
     * DESCEND par la volonté du joueur : on troque la force des bénédictions à
     * venir contre un don qui ne s'éteint jamais. L'arbitrage est tout l'intérêt.
     */
    acquerirGrace: (id: string) => {
      set((s) => {
        const grace = GRACE_PAR_ID[id]
        if (!grace) return
        if (s.graces.includes(id)) return
        const g = dieuDe(id)
        if (!g) return
        if (s.buildings.temple.level < GODS[g].temple) {
          pushToast(s, '🏛️', `Il faut un temple de niveau ${GODS[g].temple} pour approcher ${GODS[g].nom}.`)
          return
        }
        // les grâces d'un dieu se prennent dans l'ordre : pas de saut de rang
        if (graceSuivante(g, s.graces)?.id !== id) {
          pushToast(s, GODS[g].emoji, `${GODS[g].nom} n’accorde ses dons que l’un après l’autre.`)
          return
        }
        // on paie en relation EFFECTIVE : l'orgueil du roi rend les dons plus chers
        if (relationEffective(s, g) < grace.cout) {
          pushToast(s, '❌', `Il faut ${grace.cout} de relation avec ${GODS[g].nom} - la vôtre n’y suffit pas.`)
          return
        }
        s.gods[g].relation = Math.max(-100, s.gods[g].relation - grace.cout)
        s.graces.push(id)
        noter(s, 'graces')
        pushToast(
          s,
          grace.emoji,
          `${GODS[g].nom} vous accorde « ${grace.nom} » - pour toujours. (−${grace.cout} de relation)`,
        )
        pushReport(s, grace.emoji, `Grâce de ${GODS[g].nom} : ${grace.nom}`, [
          grace.desc,
          `Vous avez versé ${grace.cout} points de relation. Le don, lui, ne se reprend pas.`,
        ])
      })
    },

    /*
     * Un ordre à la troupe. Il ne se donne qu'en bataille - défense du village
     * comme expédition, ce sont les mêmes hommes - et il se TIENT : cinq secondes
     * avant d'en changer, faute de quoi on alternerait charge et mur de boucliers
     * à chaque coup porté, ce qui n'est plus une décision mais un tapotement.
     */
    donnerOrdre: (quoi, valeur) => {
      set((s) => {
        const b = batailleDuJoueur(s)
        if (!b || b.result) return
        const o = ordresDe(b)
        if (o[quoi] === valeur) return
        const now = Date.now()
        if (now < o.prochainAt) return
        if (quoi === 'ligne') {
          o.ligne = valeur as OrdreLigne
          const e = EFFETS_LIGNE[o.ligne]
          pushToast(s, e.emoji, `Ordre transmis : ${e.nom.toLowerCase()}.`)
        } else {
          o.tir = valeur as OrdreTir
          const e = EFFETS_TIR[o.tir]
          pushToast(s, e.emoji, `Ordre transmis aux tireurs : ${e.nom.toLowerCase()}.`)
        }
        o.prochainAt = now + DELAI_ORDRE_MS
      })
    },

    /*
     * Assigner un type d'unité à un pan de l'enceinte. Ces hommes-là tiennent CE
     * secteur : ils s'y postent, n'y frappent que ce qui l'assaille, et ne courent
     * plus au plus chaud. C'est la seule réponse possible à un assaut sur trois
     * fronts quand on n'a pas trois garnisons.
     */
    assignerSecteur: (u, secteur) => {
      set((s) => {
        const b = batailleDuJoueur(s)
        if (!b || b.result) return
        const o = ordresDe(b)
        if (secteur === null) delete o.secteurs[u]
        else if (secteur >= 0 && secteur < b.secteurs.length) o.secteurs[u] = secteur
        else return
        const nom = secteur === null ? 'au plus pressé' : b.secteurs[secteur].nom
        pushToast(s, UNITS[u].emoji, `${UNITS[u].nom}s : ${nom}.`)
      })
    },

    /*
     * Régler le plan de défense. En PAIX : autant de fois qu'on veut, sans délai -
     * c'est une décision de table, pas un ordre crié sous les flèches. C'était tout
     * le défaut : la barre d'ordres n'existait qu'une fois les assaillants sur la
     * ville, si bien qu'on ne pouvait préparer sa défense qu'au moment de la subir.
     *
     * En BATAILLE : refusé. La bataille a ses propres ordres, copiés du plan à son
     * ouverture, et ceux-là obéissent à `DELAI_ORDRE_MS`. Laisser le plan écrire
     * pendant l'assaut en ferait la porte de service du délai - trois postures à la
     * seconde en pleine mêlée. Le panneau le dit et se met en lecture seule ; ce
     * refus est la ceinture, la copie est la bretelle.
     */
    reglerPlanDefense: (plan) => {
      set((s) => {
        if (batailleDuJoueur(s)) return
        s.planDefense = planValide(plan)
      })
    },

    /*
     * ── Trois façons de traiter avec la Troade sans lever une lance ──
     *
     * Le jeu n'en offrait aucune : on pillait, on secourait, et c'était tout.
     * Un chef qui avait fâché un voisin ne pouvait plus rien y faire ; un chef
     * bien vu ne pouvait pas transformer cette estime en quoi que ce soit.
     */

    /** un présent rachète une rancune - et coûte cher, car réparer coûte plus que casser */
    offrirPresent: (villageId: string) => {
      set((s) => {
        const v = VILLAGES_PAR_ID[villageId]
        if (!v) return
        if (relationVillage(s, villageId) >= 100) {
          pushToast(s, v.emoji, `${v.nom} ne peut pas mieux vous vouloir.`)
          return
        }
        const cout = coutPresent(v)
        if (!payer(s, cout)) {
          pushToast(s, '❌', 'De quoi faire les présents d’usage vous manque.')
          return
        }
        bougerRelation(s, villageId, GAIN_PRESENT)
        noter(s, 'presents')
        pushToast(s, '🎁', `Présent porté à ${v.nom} (+${GAIN_PRESENT} de relation).`)
      })
    },

    /**
     * Un pacte : l'alliance achetée plutôt que méritée. Elle donne exactement ce
     * que donne un secours - tribut et renforts - mais elle se dénoue comme lui
     * si la relation retombe. C'est le chemin des riches, pas celui des braves.
     */
    proposerPacte: (villageId: string) => {
      set((s) => {
        const v = VILLAGES_PAR_ID[villageId]
        if (!v) return
        if (s.alliances[villageId]) {
          pushToast(s, '🤝', `${v.nom} est déjà votre allié.`)
          return
        }
        if (relationVillage(s, villageId) < SEUIL_PACTE) {
          pushToast(s, v.emoji, `${v.nom} ne traitera pas avec vous : il faut ${SEUIL_PACTE} de relation.`)
          return
        }
        const cout = coutPacte(v)
        if (!payer(s, cout)) {
          pushToast(s, '❌', 'Un pacte se scelle sur des présents que vous n’avez pas.')
          return
        }
        const now = Date.now()
        s.alliances[villageId] = { depuis: now, tributAt: now + TRIBUT_MS }
        noter(s, 'pactes')
        pushToast(s, '🤝', `Pacte scellé avec ${v.nom}.`)
        pushReport(s, '🤝', `Pacte - ${v.nom}`, [
          `${v.nom} entre dans votre alliance sans qu’un coup ait été porté.`,
          `Tribut toutes les ${Math.round(TRIBUT_MS / 60_000)} min et renforts sur vos remparts à chaque assaut.`,
          'Un pacte se dénoue comme il s’est noué : laissez la relation retomber et l’on reprendra sa parole.',
        ])
      })
    },

    /**
     * Un mariage. On donne un habitant - un adulte, avec son métier et sa maison -
     * et l'on reçoit une alliance que rien ne dénoue, au tribut doublé. C'est le
     * seul engagement irréversible du jeu, et le seul qui coûte un bras au village.
     */
    scellerMariage: (villageId: string, villageoisId: string) => {
      set((s) => {
        const v = VILLAGES_PAR_ID[villageId]
        if (!v) return
        if (s.alliances[villageId]?.mariage) {
          pushToast(s, '💍', `Une parenté vous lie déjà à ${v.nom}.`)
          return
        }
        if (relationVillage(s, villageId) < SEUIL_MARIAGE) {
          pushToast(s, v.emoji, `${v.nom} ne donnera pas sa main : il faut ${SEUIL_MARIAGE} de relation.`)
          return
        }
        const jour = jourDe(s)
        const promis = s.villageois.find((x) => x.id === villageoisId)
        if (!promis || !estAdulte(promis, jour)) {
          pushToast(s, '👥', 'Il faut un adulte du village pour sceller une parenté.')
          return
        }
        if (promis.conjoint) {
          pushToast(s, '💍', `${promis.nom} a déjà un foyer ici.`)
          return
        }
        const cout = coutMariage(v)
        if (!payer(s, cout)) {
          pushToast(s, '❌', 'Une dot ne se paie pas avec des promesses.')
          return
        }
        const now = Date.now()
        // le promis quitte le village : c'est LE coût, et il est définitif
        s.villageois = s.villageois.filter((x) => x.id !== villageoisId)
        s.pop = Math.max(0, s.pop - 1)
        veuvage(s, promis)
        s.alliances[villageId] = {
          depuis: now,
          tributAt: now + TRIBUT_MS,
          mariage: { villageois: promis.nom, lignee: promis.lignee, depuis: now },
        }
        s.relations[villageId] = 100
        s.gods.zeus.relation = Math.min(100, s.gods.zeus.relation + 8)
        s.moraleMods.push({ id: uid('m'), label: 'Une noce au loin', delta: 6, expiresAt: now + 10 * 60_000 })
        noter(s, 'mariagesDiplomatiques')
        pushToast(s, '💍', `${promis.nom} part pour ${v.nom} : vos maisons ne font plus qu’une.`)
        pushReport(s, '💍', `Parenté scellée - ${v.nom}`, [
          `${promis.nom}${promis.lignee ? ` des ${promis.lignee}` : ''} quitte le village pour ${v.nom}.`,
          'Le village perd un bras et un métier - mais gagne une alliance que rien ne dénoue.',
          `Tribut doublé, renforts à chaque assaut, et Zeus Xenios approuve (+8).`,
        ])
      })
    },

    recruterHeros: (h) => {
      set((s) => {
        const def = HEROS[h]
        const e = s.heros[h]
        if (!e || e.recrute || e.mort) return
        if (!(s.herosConnus ?? []).includes(h) && !conditionsHeros(s, h).every((c) => c.ok)) {
          pushToast(s, def.emoji, `${def.nom} ne se met pas au service de n’importe quelle bourgade.`)
          return
        }
        if (!payer(s, def.coutRecrutement)) {
          pushToast(s, '❌', 'De quoi faire les présents d’usage vous manque encore.')
          return
        }
        e.recrute = true
        e.impayes = 0
        e.inactif = 0
        // on le laisse d'abord servir : son premier dilemme attendra quelques minutes
        e.prochainNoeudAt = Date.now() + DELAI_PREMIER_NOEUD_MS
        const ent = [
          def.entretien.grain ? `${def.entretien.grain} grain/min` : '',
          def.entretien.faveur ? `${def.entretien.faveur} faveur/min` : '',
        ]
          .filter(Boolean)
          .join(' + ')
        pushToast(s, def.emoji, `${def.nom} entre à votre service.`)
        pushReport(s, def.emoji, `${def.nom} rejoint la cité`, [
          def.desc,
          `Passif : ${def.passif.desc}`,
          `${def.capacite.nom} - ${def.capacite.desc}`,
          `Entretien : ${ent || 'aucun'}. Un héros qu’on n’honore pas s’en va.`,
        ])
      })
      get().save()
    },

    capaciteHeros: (h) => {
      set((s) => {
        const def = HEROS[h]
        const e = s.heros[h]
        const now = Date.now()
        const bataille = s.battle ?? (s.expedition && !s.expedition.result ? s.expedition.battle : null)
        if (!e?.recrute || e.mort) return
        if (now < e.boudeJusqua) {
          pushToast(s, def.emoji, `${def.nom} reste sous sa tente : il vous garde rancune.`)
          return
        }
        if (now < e.cooldownUntil) return
        if (def.capacite.batailleUniquement && !bataille) {
          pushToast(s, def.emoji, `${def.capacite.nom} ne se joue qu’au cœur de la mêlée.`)
          return
        }
        if (s.faveur < def.capacite.cout) {
          pushToast(s, '❌', `Il faut ${def.capacite.cout} faveur pour appeler ${def.nom}.`)
          return
        }
        // la puissance d'une capacité suit le niveau du héros : ×1 puis ×1.8
        const force = forceNiveau(e.niveau)
        const eff = def.capacite.effet
        let message: string | null = null

        switch (eff.type) {
          case 'bouclier-secteur': {
            if (!bataille) return
            const nom = abriterSecteur(bataille, now, eff.duree * force, eff.absorbe, h)
            message = `${def.nom} se plante devant ${nom ?? 'la brèche'} : ${Math.round(eff.absorbe * 100)} % des coups pour lui, ${Math.round((eff.duree * force) / 1000)} s.`
            break
          }
          case 'fureur': {
            if (!bataille) return
            const n = fureurHeros(bataille, now, eff.degats * force, h)
            e.inactif = 0
            message = `Fureur du Pélide : ${n} ennemis fauchés d’un seul élan.`
            break
          }
          case 'boucher-breche': {
            if (!bataille) return
            const nom = boucherBreche(bataille, now, eff.duree * force, h)
            message = `${def.nom} comble ${nom ?? 'la brèche'} de son seul corps - infranchissable ${Math.round((eff.duree * force) / 1000)} s.`
            break
          }
          case 'tuer-chef': {
            if (!bataille) return
            const cible = abattreChef(bataille, now, h)
            if (!cible) {
              pushToast(s, def.emoji, 'Plus personne en face qui vaille sa lance.')
              return
            }
            message = `Aristie de ${def.nom} : le plus fort d’en face tombe sur place.`
            break
          }
          case 'siege-gratuit': {
            if (s.siegeGratuit) {
              pushToast(s, def.emoji, 'La ruse est déjà prête - reste à s’en servir.')
              return
            }
            s.siegeGratuit = true
            message = 'L’offrande de bois est prête : votre prochaine expédition entrera sans coup de bélier.'
            break
          }
          case 'sauver-troupes': {
            if (s.sauverTroupes > 0) return
            s.sauverTroupes = eff.part
            message = `${def.nom} veille sur la retraite : en cas de défaite, ${Math.round(eff.part * 100)} % de vos troupes rentreront.`
            break
          }
          case 'recrues': {
            const n = eff.n
            s.army[eff.unite] += n
            message = `Ordre du roi : ${n} ${UNITS[eff.unite].nom.toLowerCase()}s enrôlés et armés sur-le-champ.`
            break
          }
          case 'annuler-vague': {
            if (!s.warned || !s.incomingWave || s.battle) {
              pushToast(s, def.emoji, 'Aucune vague annoncée : il n’y a rien à conjurer.')
              return
            }
            s.incomingWave = null
            s.incomingFronts = null
            s.incomingChampion = null
            s.defRecompense = null
            s.warned = false
            s.nextAttackAt = now + ASSAUT_MIN_MS + Math.random() * (ASSAUT_MAX_MS - ASSAUT_MIN_MS)
            message = 'Cassandre décrit l’assaut avec tant de précision qu’il n’aura pas lieu.'
            break
          }
        }

        s.faveur -= def.capacite.cout
        e.cooldownUntil = now + def.capacite.cooldown / (MODE_TEST ? 8 : 1)
        if (message) pushToast(s, def.capacite.emoji, message)
      })
    },

    choisirArc: (i) => {
      set((s) => {
        if (!s.arcHeros || s.arcIssue) return
        const h = s.arcHeros.heros
        const def = HEROS[h]
        const noeud = def.arc.find((n) => n.id === s.arcHeros!.noeud)
        const e = s.heros[h]
        if (!noeud || !e) return
        const opt = noeud.options[i]
        if (!opt) return
        if (opt.cout && !payer(s, opt.cout)) {
          pushToast(s, '❌', 'Ressources insuffisantes pour ce parti-là.')
          return
        }
        const now = Date.now()
        const f = opt.effets
        const lignes: string[] = [opt.issue]

        // l'ordre compte : un plafond posé maintenant borne le gain de niveau
        if (f.plafond !== undefined) {
          e.plafond = Math.min(e.plafond, f.plafond)
          lignes.push(`${def.nom} ne dépassera plus le niveau ${e.plafond}.`)
        }
        if (f.niveau) {
          const avant = e.niveau
          e.niveau = Math.min(Math.min(NIVEAU_MAX, e.plafond), e.niveau + f.niveau)
          e.xp = 0
          if (e.niveau > avant) lignes.push(`${def.nom} passe au niveau ${e.niveau}.`)
        }
        if (f.morale) {
          s.moraleMods.push({
            id: uid('m'),
            label: f.morale.label,
            delta: f.morale.delta,
            expiresAt: f.morale.durMs ? now + f.morale.durMs : null,
          })
          lignes.push(`Ambiance ${f.morale.delta > 0 ? '+' : ''}${f.morale.delta} - ${f.morale.label}.`)
        }
        for (const r of f.relation ?? []) {
          s.gods[r.dieu].relation = Math.max(-100, Math.min(100, s.gods[r.dieu].relation + r.delta))
          lignes.push(`${GODS[r.dieu].nom} ${r.delta > 0 ? '+' : ''}${r.delta}.`)
        }
        if (f.res) {
          const parts: string[] = []
          for (const [r, n] of Object.entries(f.res) as [ResourceId, number][]) {
            s.resources[r] = clampRes(s, r, s.resources[r] + n)
            parts.push(`${n > 0 ? '+' : ''}${n} ${RES[r].nom.toLowerCase()}`)
          }
          if (parts.length) lignes.push(parts.join(', '))
        }
        if (f.faveur) {
          s.faveur = Math.max(0, Math.min(FAVEUR_MAX, s.faveur + f.faveur))
          lignes.push(`Faveur ${f.faveur > 0 ? '+' : ''}${f.faveur}.`)
        }
        if (f.pop) {
          s.pop = Math.max(0, s.pop + f.pop)
          lignes.push(`Habitants ${f.pop > 0 ? '+' : ''}${f.pop}.`)
        }
        if (f.boude) {
          e.boudeJusqua = now + f.boude
          lignes.push(`${def.nom} boude : sa capacité est indisponible ${Math.round(f.boude / 60_000)} min.`)
        }
        if (f.mort) {
          e.mort = true
          lignes.push(`${def.nom} est mort. Son nom reste ; son bras, non.`)
        }

        e.arc++
        // le nœud suivant attendra : une histoire se raconte, elle ne se déverse pas
        e.prochainNoeudAt = now + DELAI_ENTRE_NOEUDS_MS
        e.choix.push(`${noeud.id}:${opt.label}`)
        s.arcIssue = lignes
        pushReport(s, noeud.emoji, `${def.nom} - ${noeud.titre}`, lignes)
      })
      get().save()
    },

    fermerArc: () => {
      set((s) => {
        s.arcHeros = null
        s.arcIssue = null
      })
    },

    choisirEvenement: (i) => {
      set((s) => {
        if (!s.activeEvent || s.eventOutcome) return
        const def = EVENTS_BY_ID[s.activeEvent.defId]
        const choix = def.choices[i]
        if (!choix) return
        if (choix.requiert && !choix.requiert(snap(s))) return
        if (choix.cout && !payer(s, choix.cout)) return
        const now = Date.now()
        const lignes = choix.apply(makeCtx(s, now), s.activeEvent.roll)
        s.eventOutcome = lignes
        s.eventCooldowns[def.id] = now + def.cooldown
        s.stats.evenements++
        s.lastEventAt = now
        pushReport(s, def.emoji, def.titre, lignes)
      })
      get().save()
    },

    fermerEvenement: () => {
      set((s) => {
        s.activeEvent = null
        s.eventOutcome = null
      })
    },

    lancerMaintenant: () => {
      set((s) => {
        if (!s.warned || s.battle || s.expedition || !s.defRecompense) return
        s.defRecompense.bonus = true
        s.nextAttackAt = Date.now()
        pushToast(s, '⚔️', 'Vous provoquez l’ennemi : il charge ! (récompense +25 %)')
      })
    },

    lancerExpedition: (villageId, troupes, intention = 'pillage') => {
      set((s) => {
        if (s.expedition || s.battle) return
        // assiégé, on ne fait pas sortir la garnison courir la Troade
        if (s.mode === 'siege') {
          pushToast(s, '⚔️', 'Le village est assiégé : personne ne sort.')
          return
        }
        const v = VILLAGES_PAR_ID[villageId]
        if (!v) return
        /*
         * LA MER, ET LA FLOTTE QUI LA FORCE.
         *
         * La règle tenait en une ligne : l'hiver, les places d'outre-mer étaient
         * inatteignables, et c'était tout. Elle le RESTE pour qui n'a pas de flotte -
         * `verdictTraversee` rend le même refus, enrichi de ce qui manque. Ce qui
         * change, c'est qu'on peut désormais passer quand même : une cale par huit
         * hommes, une galère pour ouvrir la route, et la mer d'hiver prend son dû au
         * retour. On a tranché pour « malgré la saison » plutôt que « plus vite »
         * parce que ce moteur n'a AUCUN trajet d'expédition à raccourcir - la bataille
         * est créée dans le même geste que le départ, cinquante lignes plus bas.
         *
         * ⚠️ ON COMPTE LES HOMMES ICI, alors que leur validation se fait cinquante
         * lignes plus bas : le nombre de cales dépend de la taille de la colonne, et
         * juger la mer sans la connaître aurait laissé partir vingt hommes dans une
         * seule nef. Rien n'est RETENU à ce stade - la retenue attend que les effectifs
         * soient validés, sinon un refus tardif laisserait la flotte en mer sans
         * colonne.
         *
         * ⚠️ ET L'ON PASSE DE `SAISONS[s.saison].merFermee` À `merFermee(s)` (que
         * `snapFlotte` lit). Ce n'est pas un détail de refactorisation : le panneau des
         * expéditions jugeait déjà par `merFermee(s)`, grâce de Poséidon comprise, et le
         * store refusait par la saison nue. Un joueur qui avait payé « Mer ouverte »
         * voyait donc le bouton allumé et l'assaut refusé. Les deux disent maintenant
         * la même chose.
         */
        const hommesEmbarques = UNIT_IDS.reduce((a, u) => a + Math.max(0, troupes[u] ?? 0), 0)
        const traversee = verdictTraversee(snapFlotte(s, Date.now()), villageId, hommesEmbarques)
        if (!traversee.possible) {
          pushToast(
            s,
            '❄️',
            traversee.motif ??
              `${v.nom} est au-delà du détroit : la mer est prise, aucune nef ne partira avant le dégel.`,
          )
          return
        }
        const secours = intention === 'secours'
        if (secours && s.appelSecours?.villageId !== villageId) {
          pushToast(s, '🤝', `${v.nom} n’a rien demandé - on ne secourt pas les gens de force.`)
          return
        }
        const dernier = s.expeditions[villageId]?.dernierRaid ?? 0
        const now = Date.now()
        // porter secours n'attend pas la fin d'un cooldown de pillage
        if (!secours && now - dernier < RAID_COOLDOWN_MS / (MODE_TEST ? 10 : 1)) return
        /*
         * ZEUS XENIOS NE COUVRE PAS QUI PILLE PENDANT SA TRÊVE. Le rite du roi
         * repousse la colonne annoncée ; s'en servir comme d'un abri pour aller
         * razzier soi-même, c'est rompre le serment qu'on vient d'acheter - et le
         * dieu qui juge les serments ne laisse pas passer cela.
         *
         * On ne rompt QUE sur le pillage : secourir un allié assiégé est
         * précisément ce que la xenia demande, et le rite y survit. C'est ce qui
         * distingue les deux intentions autrement qu'en butin.
         */
        const riteEnCours = riteActif(s.hecatombe, now, s.createdAt)
        if (!secours && riteEnCours?.effet.romptSiGuerre) {
          s.hecatombe = null
          s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 12)
          pushToast(s, '⚡', 'Vous rompez la trêve que vous avez achetée. Zeus le voit. (−12 relation)')
          pushReport(s, '⚡', 'Trêve rompue', [
            `La colonne part sur ${v.nom} alors que la fumée de l’hécatombe monte encore.`,
            'Zeus Xenios juge les serments, et celui-ci était le vôtre. Le rite s’éteint sur l’autel.',
          ])
        }
        let total = 0
        for (const u of UNIT_IDS) {
          const n = troupes[u] ?? 0
          if (n < 0 || n > s.army[u]) return
          total += n
        }
        if (total === 0 || total > MAX_TROUPES) return
        for (const u of UNIT_IDS) s.army[u] -= troupes[u] ?? 0
        /*
         * LES COQUES EMBARQUENT MAINTENANT, ET PAS PLUS TÔT : tous les refus sont
         * passés (place, cooldown, effectifs). Elles sont retenues par le motif
         * `colonne` et rendues en tête de `finirExpedition`, quelle que soit l'issue -
         * et `veillerFlotte` rattrape le cas où l'expédition disparaîtrait sans
         * conclure, sans quoi elles resteraient en mer pour toujours.
         */
        const embarquees = coquesEmbarquees(flotteSaine(s), traversee)
        if (embarquees.length > 0) {
          s.flotte.coques = retenir(
            s.flotte.coques,
            embarquees.map((c) => c.id),
            { par: PAR_COLONNE, ref: null },
          )
        }
        const attaquants = UNIT_IDS.filter((u) => (troupes[u] ?? 0) > 0).map((u) => ({
          enemy: u,
          count: troupes[u],
        }))
        const bh = bonusHeros(s)
        // la fureur d’Arès de la saison : le rite s’ajoute aux passifs, il ne les remplace pas
        const hecDegExp =
          bonusHecatombe(s.hecatombe, now, s.createdAt).degatsPct + effetsChef(s.dynastie?.chef?.traits).degatsPct
        // en secours, on se bat en rase campagne contre les assiégeants : aucun mur
        /*
         * LA LIGNE QU'ON TIENT DEVANT CETTE PLACE, s'il y en a une. Elle change deux
         * choses à la bataille qui s'ouvre - la garnison a désarmé, le mur est peut-
         * être miné - et elle sera levée en fin d'action, quelle que soit la porte par
         * laquelle le joueur est arrivé.
         */
        const blocusIci = s.blocus?.villageId === villageId ? s.blocus : null
        const ruse = !secours && s.siegeGratuit
        const mur = secours ? 0 : v.mur
        s.expedition = {
          villageId,
          intention,
          envoyes: { ...troupes },
          // le retour se juge sur ce qu'on a osé au départ, pas sur la saison qu'il
          // fera dans trois minutes
          detroitForce: traversee.passage === 'flotte',
          // la sape a travaillé sous l'assise : ce n'est plus la même enceinte
          wallHp: ruse || secours ? 0 : Math.round(WALL_HP[v.mur] * partMurApresBlocus(blocusIci)),
          battle: creerBataille({
            attaquants,
            /*
             * UNE PLACE QU'ON A TENUE DES JOURNÉES ENTIÈRES N'EST PAS CELLE DE LA
             * TABLE : sa garnison a désarmé avec sa volonté, et il lui en reste un
             * tiers au plus bas - jamais rien, sinon l'assaut serait une promenade.
             * C'est ce qui donne un sens à « attendre une journée de plus » quand on
             * compte entrer par la brèche plutôt que par la porte ouverte.
             */
            defenseurs: secours
              ? assiegeants(v)
              : blocusIci
                ? garnisonDesarmee(
                    garnisonEffective(v, s.expeditions[villageId]?.pillages ?? 0),
                    blocusIci.volonte,
                  )
                : garnisonEffective(v, s.expeditions[villageId]?.pillages ?? 0),
            /*
             * ⚠️ ET IL FAUT LE DIRE DEUX FOIS. `exp.wallHp` (au-dessus) est la jauge
             * que le tick fait descendre ; `wallHpTotal` est ce que `creerBataille`
             * répartit entre les SECTEURS, et sans lui la bataille aurait opposé aux
             * hommes une enceinte pleine pendant que le panneau annonçait 55 %. Sans
             * blocus, `partMurApresBlocus` rend 1 et la valeur est celle du défaut :
             * cette ligne ne change rien à un raid ordinaire.
             */
            wallHpTotal: Math.round(WALL_HP[mur] * partMurApresBlocus(blocusIci)),
            wallLevel: mur,
            now,
            geo: GEO_EXPEDITION,
            campJoueur: 'attaque',
            sansSiege: ruse,
            bonusAtkJoueur:
              1 + bh.degatsMeleePct + bh.degatsExpeditionPct + bonusFaveurs(s).degatsPct + hecDegExp,
            // la garde d'Ajax vaut aussi loin de chez soi : sa fiche la promet sans
            // réserve, et le store l'oubliait en expédition
            reducJoueur: 1 - bh.gardeDuCorpsPct,
            // ils marchent avec la colonne, en tête
            herosPresents: herosAuCombat(s, now),
          }),
          // rien à démolir en rase campagne : le secours n'a pas de place à prendre
          ouvrages: secours ? undefined : ouvragesDe(v, GEO_EXPEDITION.place),
          result: null,
        }
        // le plan emporte la posture et le tir, jamais les pans : loin de chez soi
        // il n'y a pas de pan à tenir
        s.expedition.battle.ordres = ordresExpedition(s.planDefense)
        /*
         * L'ASSAUT ACHÈVE LE BLOCUS, PAR QUELQUE PORTE QUE LE JOUEUR SOIT PASSÉ.
         *
         * `donnerAssautBlocus` vide déjà `postes` avant d'appeler ceci - la boucle
         * n'y rend donc personne. Mais le panneau des expéditions permet aussi de
         * lancer un raid ORDINAIRE, avec d'autres hommes, sur la place qu'on tient :
         * il aurait alors profité de la garnison désarmée en laissant la ligne debout,
         * hommes et ration compris. On la lève ici, et ceux qui y restaient rentrent.
         */
        if (blocusIci) {
          for (const u of UNIT_IDS) s.army[u] += blocusIci.postes[u] ?? 0
          s.blocus = null
        }
        // même règle qu'en défense : une expédition se regarde en temps réel
        s.vitesse = 1
        if (ruse) {
          s.siegeGratuit = false
          pushToast(s, '🐎', 'La ruse d’Ulysse opère : vos hommes sont déjà dans la place.')
        }
        s.panel = null
        pushToast(
          s,
          secours ? '🤝' : '🏴‍☠️',
          secours ? `Vos troupes courent délivrer ${v.nom} !` : `Vos troupes marchent sur ${v.nom} !`,
        )
      })
    },

    /*
     * ═══════════ LE DUEL : PUBLIER, FRAPPER, JUGER ═══════════
     *
     * Trois gestes, trois codes de texte, aucun serveur. Les RÈGLES sont dans
     * `duel.ts`, qui est pur ; l'ENCODAGE est dans `cartes.ts`. Le store n'a donc que
     * ce qu'il sait faire : retirer des hommes, créditer des coffres, poser un état.
     *
     * ⚠️ LE COMBAT SE TRANCHE HORS ÉCRAN, et ce n'est pas un choix de confort.
     * `deroulerBataille` avance par pas de `TICK_MS` exactement ; le tick, lui, avance
     * au rythme de la boucle d'animation - 250 ms, puis 263 parce que l'onglet a
     * bronché. Un raid joué en temps réel dans `s.expedition` n'aurait PAS été
     * reproductible chez l'adversaire, et toute la vérification se serait effondrée.
     */
    publierCarte: () => {
      const avant = get()
      const c = emettreCarte(snapCarteDuel(avant), avant.duel.emises)
      set((s) => {
        s.duel = duelApresEmission(s.duel, c)
        pushToast(s, '📜', `Carte de défense publiée : vous mettez en jeu ${resumeButin(c.butin)}.`)
        pushReport(s, '📜', 'Carte de défense publiée', [
          `Le héraut porte la description de ${c.cite} : ses murs, sa garnison, ses héros, et le plan qui les commande.`,
          `En jeu : ${resumeButin(c.butin)}, et pas un grain de plus. Une carte est un chèque, et il ne s’encaisse qu’une fois.`,
          'Aucun secret n’y figure - ni coffres, ni faveur, ni habitants. Ce n’est pas une sauvegarde, c’est une cible.',
          'Un plan qui tient rapporte autant qu’un mur percé : publier n’est pas seulement s’exposer.',
        ])
      })
      return c
    },

    lancerRaidDuel: (brute, colonne, pans) => {
      const avant = get()
      const c = carteValide(brute)
      const refus = refusRaid(snapDuel(avant), c, colonne, pans)
      if (refus) {
        // jamais un geste refusé sans son motif : le refus enseigne la règle
        set((s) => pushToast(s, '⚔️', motifRefusRaid(refus)))
        return null
      }
      const saine = colonneValide(colonne)
      const sains = pansValides(pans)
      const out = resoudreRaid(c, saine, sains, graineRaid(empreinteCarte(c), saine, sains))
      if (!out) {
        set((s) =>
          pushToast(s, '⚔️', 'L’assaut ne s’achève pas : vos hommes n’ont rien pu trancher et rentrent au village.'),
        )
        return null
      }
      /*
       * NOTRE PROPRE CARTE PART DANS LE RAPPORT, ET ELLE EST ENREGISTRÉE ICI MÊME.
       * C'est ce qui ferme la boucle : frapper, c'est donner son adresse. Sans
       * l'enregistrer, la revanche que l'adversaire prendrait citerait une carte que
       * nous n'aurions jamais émise - notre propre client refuserait son rapport pour
       * « inconnue », et la vengeance serait impossible à RECEVOIR.
       */
      const mienne = emettreCarte(snapCarteDuel(avant), avant.duel.emises)
      const rapport = rapportDuRaid(mienne.cite, c, saine, sains, out.issue, mienne)
      set((s) => {
        payer(s, COUT_RAID)
        // le duel se tranche d'un coup : ce qui rentre rentre le jour même, et l'on
        // ne retire donc que les morts - pas la colonne entière comme une expédition
        for (const u of UNIT_IDS) s.army[u] = Math.max(0, s.army[u] - (out.pertes[u] ?? 0))
        s.duel = duelApresRevanche(
          duelApresEmission(duelApresRaid(s.duel, c, jourDe(s)), mienne),
          empreinteCarte(c),
        )
        const perdus = UNIT_IDS.filter((u) => (out.pertes[u] ?? 0) > 0)
          .map((u) => `${out.pertes[u]} ${UNITS[u].nom.toLowerCase()}${(out.pertes[u] ?? 0) > 1 ? 's' : ''}`)
          .join(', ')
        const now = Date.now()
        if (out.issue.victoire) {
          const butinTxt = (Object.entries(c.butin) as [ResourceId, number][]).map(([r, n]) => `+${n} ${RES[r].nom.toLowerCase()}`)
          const resteDehors = engranger(s, c.butin)
          const gain = honneurAttaque(out.issue)
          s.duel.honneur += gain
          noter(s, 'duelsGagnes')
          noter(s, 'honneurDuel', gain)
          s.moraleMods.push({ id: uid('m'), label: 'Raid d’honneur', delta: 6, expiresAt: now + 8 * 60_000 })
          pushReport(s, '🏆', `Raid d’honneur - ${c.cite}`, [
            `${c.cite} est tombée ! ${'★'.repeat(out.issue.etoiles)}${'☆'.repeat(3 - out.issue.etoiles)}`,
            `Butin : ${butinTxt.join(', ')}.`,
            ...(resteDehors ? [resteDehors] : []),
            perdus ? `Vos pertes : ${perdus}.` : 'Aucune perte - un triomphe digne d’Achille.',
            `Honneur +${gain} - vous êtes ${rangDe(s.duel.honneur).nom}.`,
            'Renvoyez-lui le rapport : il ne perdra ce butin qu’en le portant à son conseil, et il y trouvera votre carte pour se venger.',
            /*
             * ⚠️ ON DIT CE QU'ON MET EN JEU EN FRAPPANT. `lancerRaidDuel` ÉMET la
             * carte de l'attaquant - il faut bien, sans elle la revanche n'existerait
             * pas et notre propre client refuserait le rapport de l'adversaire pour
             * « inconnue ». Mais émettre une carte, c'est mettre douze pour cent de ses
             * greniers en jeu : sans cette ligne le joueur risquait huit cents mesures
             * à chaque raid sans qu'un mot le lui dise, et ne l'apprenait qu'en se
             * faisant piller. « On ne perd jamais ce qu'on n'a pas mis en jeu » suppose
             * qu'on SACHE ce qu'on met en jeu.
             */
            `Car frapper, c’est donner son adresse : votre carte part avec le rapport, et vous mettez donc à votre tour en jeu ${resumeButin(mienne.butin)}.`,
          ])
          pushToast(s, '🏆', `${c.cite} est tombée - honneur +${gain}`)
        } else {
          s.moraleMods.push({
            id: uid('m'),
            label: 'Raid d’honneur repoussé',
            delta: -4,
            expiresAt: now + 8 * 60_000,
          })
          pushReport(s, '🏳️', `Raid d’honneur - repoussé devant ${c.cite}`, [
            `Le plan de ${c.cite} a tenu : vos hommes n’ont pas atteint le cœur de la place.`,
            perdus ? `Vos pertes : ${perdus}.` : 'Vos troupes ont rompu le contact à temps.',
            'Renvoyez-lui tout de même le rapport - un plan qui tient vaut de l’honneur, et la courtoisie du duel est là.',
            // repoussé ou non, la carte est partie : le compte rendu chiffre la mise
            `Et votre carte est partie avec : vous mettez en jeu ${resumeButin(mienne.butin)}, qu’il viendra prendre s’il perce vos murs.`,
          ])
          pushToast(s, '🏳️', `Le plan de ${c.cite} a tenu.`)
        }
      })
      return rapport
    },

    appliquerRapport: (brut) => {
      const avant = get()
      const r = rapportValide(brut)
      /*
       * ⚠️ ON DEMANDE LA PERMISSION AVANT DE REJOUER. `resoudreRaid` pose une source
       * de hasard le temps de la bataille et la RETIRE ensuite : appelé pendant une
       * partie de défi, il effacerait la graine du classement sans qu'aucun refus ne
       * s'en plaigne, et le défi cesserait d'être comparable au milieu d'une partie.
       */
      if (!duelJouable()) {
        set((s) => pushToast(s, '📜', motifRefusRapport('defi')))
        return false
      }
      const rejoue = deroulerRaid(r.cible, r.colonne, r.pans, r.graine)
      const refus = refusRapport(snapDuel(avant), r, rejoue)
      if (refus) {
        set((s) => {
          pushToast(s, '🚫', motifRefusRapport(refus))
          pushReport(s, '🚫', `Rapport REFUSÉ - ${r.cite}`, [
            motifRefusRapport(refus),
            'Rien n’a été emporté, et aucune revanche ne s’ouvre : un rapport qu’on ne peut pas vérifier ne vaut rien.',
          ])
        })
        return false
      }
      const cons = consequencesDuel(snapDuel(avant), r, avant.resources)
      set((s) => {
        const prisTxt: string[] = []
        for (const [res, n] of Object.entries(cons.pris) as [ResourceId, number][]) {
          s.resources[res] = clampRes(s, res, s.resources[res] - n)
          prisTxt.push(`−${n} ${RES[res].nom.toLowerCase()}`)
        }
        s.duel = duelApresRapport(s.duel, r, cons, jourDe(s))
        const now = Date.now()
        if (r.issue.victoire) {
          s.moraleMods.push({ id: uid('m'), label: 'La cité pillée', delta: -6, expiresAt: now + 8 * 60_000 })
          pushReport(s, '🏴‍☠️', `Raid subi - ${r.cite}`, [
            `${r.cite} a marché sur vos murs et les a percés. ${'★'.repeat(r.issue.etoiles)}${'☆'.repeat(3 - r.issue.etoiles)}`,
            prisTxt.length > 0 ? `Emporté : ${prisTxt.join(', ')}.` : (cons.note ?? 'Ils n’ont rien trouvé à charger.'),
            `Leurs pertes : ${r.issue.morts} homme${r.issue.morts > 1 ? 's' : ''} sur ${r.issue.envoyes}.`,
            'Votre garnison n’a pas bougé d’un homme : la carte est une image, pas votre armée.',
            'Sa carte est dans le rapport. La revanche est ouverte.',
          ])
          pushToast(s, '🏴‍☠️', `${r.cite} vous a pillé - la revanche est ouverte.`)
        } else {
          noter(s, 'duelsTenus')
          noter(s, 'honneurDuel', cons.honneur)
          s.moraleMods.push({ id: uid('m'), label: 'Le mur a tenu', delta: 6, expiresAt: now + 8 * 60_000 })
          pushReport(s, '🛡️', `Raid repoussé - ${r.cite}`, [
            `${r.cite} a marché sur vos murs. Votre plan a tenu.`,
            `${r.issue.morts} de ses ${r.issue.envoyes} hommes sont restés devant l’enceinte.`,
            `Honneur +${cons.honneur} - vous êtes ${rangDe(s.duel.honneur).nom}.`,
            cons.note ?? '',
          ].filter(Boolean))
          pushToast(s, '🛡️', `Votre plan a tenu devant ${r.cite} - honneur +${cons.honneur}`)
        }
      })
      return true
    },

    oublierRevanche: (ref) => {
      set((s) => {
        s.duel = duelApresRevanche(s.duel, ref)
      })
    },

    /*
     * ═══════════ POSER UNE LIGNE ═══════════
     *
     * Le seul geste du système qui coûte des HOMMES et non des ressources. Ils
     * sortent de `s.army` exactement comme ceux d'une colonne, et c'est tout le
     * coût d'opportunité : s'ils y restaient, un blocus serait gratuit et il n'y
     * aurait rien à arbitrer. Corollaire voulu et non secondaire : ils cessent du
     * même coup de compter dans `armeeTotale(s.army) * CONSO_SOLDAT`, donc la
     * ration du camp REMPLACE leur solde au village au lieu de s'y ajouter - une
     * double facture aurait fait du blocus un système qu'on n'ouvre jamais.
     */
    ouvrirBlocus: (villageId, postes) => {
      set((s) => {
        const v = VILLAGES_PAR_ID[villageId]
        if (!v) return
        const snap = {
          place: v,
          army: s.army,
          postes,
          grain: s.resources.grain,
          blocus: s.blocus,
          enBataille: s.battle !== null,
          colonneDehors: s.expedition !== null,
          merFermee: merFermee(s),
          allie: !!s.alliances[villageId],
          assiege: s.mode === 'siege',
        }
        const refus = refusBlocus(snap)
        if (refus) {
          // jamais un geste refusé sans son motif : le refus enseigne la règle
          pushToast(s, '⛓️', motifRefusBlocus(refus, snap))
          return
        }
        for (const u of UNIT_IDS) s.army[u] -= postes[u] ?? 0
        s.blocus = poserLigneBlocus(villageId, postes, jourDe(s))
        const p = partEngagee(s.blocus.postes, s.army)
        s.panel = null
        pushToast(
          s,
          '⛓️',
          `La ligne est posée devant ${v.nom} - ${Math.round(p.partForce * 100)} % de votre force est dehors.`,
        )
        pushReport(s, '⛓️', `Blocus de ${v.nom}`, [
          ...s.blocus.dernier,
          `${motTroupes(s.blocus.postes)} y sont postés, et ils mangeront ${rationDuJour(s.blocus)} mesures par journée de jeu.`,
          'Ils ne sont plus sur vos remparts : un assaut sur le village se passera sans eux.',
        ])
        /*
         * Poser une ligne devant une porte, cela se sait avant le soir - et cela se
         * paie tout de suite, à peu près le quart d'un sac (−45) : on ne l'a pas
         * encore pillée, mais on est venu en armes.
         */
        s.threatMod += 2
        bougerRelation(s, villageId, -12)
        ondeDiplomatique(s, villageId, -3)
      })
      get().save()
    },
    /*
     * ═══════════ LES TRAVAUX DE SIÈGE ═══════════
     *
     * Chacun une seule fois, et son effet court jusqu'au bout du blocus : c'est
     * ici qu'on ACHÈTE des journées. Brûler les moissons est le seul dont le prix
     * n'est pas en bois et en bronze - il se paie en crédit auprès de toute la
     * côte, et il se paie comptant.
     */
    ordonnerTravail: (id) => {
      set((s) => {
        const e = s.blocus
        if (!e) return
        const v = VILLAGES_PAR_ID[e.villageId]
        if (!v) return
        if (e.travaux.includes(id)) return
        const cout = coutTravail(id, v)
        if (!payer(s, cout)) {
          pushToast(s, '⛏️', 'Vos réserves n’y suffisent pas : on ne creuse pas sans outils.')
          return
        }
        e.travaux.push(id)
        const def = TRAVAUX[id]
        e.dernier = [def.recit, ...e.dernier].slice(0, 4)
        pushToast(s, def.emoji, `${def.nom} : ${def.effet}`)
        pushReport(s, def.emoji, `${def.nom} - ${v.nom}`, [def.recit, def.effet])
        if (id === 'recoltes') {
          ondeDiplomatique(s, e.villageId, INCENDIE_VOISINS)
          // Zeus Xenios ne juge pas seulement l'hôte : affamer une cité entière se
          // voit de l'Olympe, et cela ne s'annule pas en acceptant sa reddition
          s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 6)
        }
      })
      get().save()
    },
    /*
     * ═══════════ ACCEPTER LA REDDITION ═══════════
     *
     * Aucune bataille, aucun mort, une place qui reste DEBOUT - et c'est là toute
     * la récompense du système :
     *
     *  · la rançon ignore `BUTIN_REPETE`. Une place razziée trois fois ne rend plus
     *    que 40 % de son butin à un raid ; elle PAIE 70 à 100 % du sien pour qu'on
     *    la laisse vivre. Sur la côte déjà pillée, le blocus rapporte le double ;
     *  · ⚠️ ON NE TOUCHE PAS À `pillages`. La place n'a pas été saccagée, sa
     *    garnison ne se renforce donc pas : on pourra la ré-assiéger l'an prochain
     *    au même prix, quand chaque raid rend la visite suivante plus chère ;
     *  · Zeus MONTE et Arès descend, c'est-à-dire l'inverse exact d'un pillage
     *    (Zeus −5, Arès +4). Le blocus n'est pas un raid plus lent : c'est l'autre
     *    bout de la table diplomatique, et la seule façon de s'enrichir sur une
     *    place forte sans que le dieu de l'hospitalité compte un village de plus.
     */
    accepterReddition: () => {
      set((s) => {
        const e = s.blocus
        if (!e || !e.offre) return
        const v = VILLAGES_PAR_ID[e.villageId]
        if (!v) return
        const r = redditionDe(e, v)
        for (const [res, n] of Object.entries(r.rancon) as [ResourceId, number][]) {
          s.resources[res] = clampRes(s, res, s.resources[res] + n)
        }
        // ils rentrent TOUS : il n'y a pas eu de bataille
        for (const u of UNIT_IDS) {
          const n = e.postes[u] ?? 0
          if (n > 0) s.army[u] += n
        }
        s.blocus = null
        s.gods.zeus.relation = Math.min(100, s.gods.zeus.relation + r.zeus)
        s.gods.ares.relation = Math.max(-100, s.gods.ares.relation + r.ares)
        bougerRelation(s, v.id, r.relation)
        ondeDiplomatique(s, v.id, r.voisins)
        s.moraleMods.push({
          id: uid('m'),
          label: 'Une place s’est rendue',
          delta: 10,
          expiresAt: Date.now() + 10 * 60_000,
        })
        noter(s, 'redditions')
        gagnerXp(s, XP_EXPEDITION)
        s.battleReport = pushReport(s, '🕊️', `Reddition - ${v.nom}`, r.lignes)
        s.victoire = { at: Date.now(), type: 'expedition', etoiles: 3, detail: `${v.nom} s’est rendu` }
      })
      get().save()
    },
    /*
     * ═══════════ LEVER LE SIÈGE ═══════════
     *
     * Il faut que renoncer soit possible - une décision dont on ne peut pas sortir
     * n'est pas une décision - et il faut que cela coûte, sinon on ouvrirait des
     * lignes à l'essai. Le prix est le grain déjà mangé, plus l'ambiance : le
     * village a vu partir huit hommes pendant cinq journées et les voit revenir les
     * mains vides.
     */
    leverBlocus: () => {
      set((s) => {
        const e = s.blocus
        if (!e) return
        const v = VILLAGES_PAR_ID[e.villageId]
        if (!v) return
        const l = leveeDe(e, v)
        for (const u of UNIT_IDS) {
          const n = e.postes[u] ?? 0
          if (n > 0) s.army[u] += n
        }
        s.blocus = null
        s.moraleMods.push({
          id: uid('m'),
          label: 'Siège levé pour rien',
          delta: l.morale,
          expiresAt: Date.now() + 10 * 60_000,
        })
        s.gods.ares.relation = Math.max(-100, s.gods.ares.relation + l.ares)
        pushReport(s, '🏳️', `Siège levé - ${v.nom}`, l.lignes)
        pushToast(s, '🏳️', `La ligne devant ${v.nom} est levée.`)
      })
      get().save()
    },
    /*
     * ═══════════ DONNER L'ASSAUT ═══════════
     *
     * L'impatience, et son prix. On n'attend pas la porte ouverte : on entre. Et
     * l'on repart par le MOTEUR EXISTANT - `lancerExpedition`, `creerBataille` -
     * sans écrire une seule ligne de combat neuve. C'était la condition du système :
     * le jeu a une bataille, il n'en aura pas deux.
     *
     * L'assaut trouve la place telle que le blocus l'a faite (garnison désarmée,
     * enceinte minée si l'on a payé la sape), mais c'est un SAC en règle : butin de
     * pillage, Zeus −5, garnison renforcée pour la prochaine fois. On échange la
     * moitié de ce que le blocus rapportait contre les journées qu'il restait à
     * tenir, et c'est l'arbitrage qu'on voulait offrir.
     *
     * ⚠️ UNE LIGNE PEUT ÊTRE PLUS GROSSE QU'UNE COLONNE, ET C'EST LE PIÈGE.
     * `refusBlocus` ne borne les hommes postés que par `PART_MAX_DEHORS` : avec
     * quarante soldats on en poste vingt-huit. `MAX_TROUPES` vaut 20 et
     * `lancerExpedition` refuse alors EN SILENCE (`if (total === 0 || total >
     * MAX_TROUPES) return`, sans un toast) - la bataille n'avait pas lieu, le joueur
     * ne lisait rien, et la ligne restait posée sans un homme jusqu'à se défaire au
     * matin. Cinq journées de grain et la place, perdues sans une phrase. On tranche
     * donc la colonne AVANT d'appeler, par le plus nombreux : les lanciers restent au
     * village, les hoplites payés en bronze montent à l'assaut.
     */
    donnerAssautBlocus: () => {
      const avant = get()
      const e = avant.blocus
      if (!e) return
      const v = VILLAGES_PAR_ID[e.villageId]
      if (!v) return
      // même garde que `lancerExpedition` : une expédition FINIE dont le rapport
      // n'est pas encore fermé la fait refuser tout autant qu'une bataille en cours
      if (avant.battle || avant.expedition) return
      // …et le même test de mer que `lancerExpedition`, au caractère près : deux
      // lectures différentes de l'hiver auraient fait passer ici ce qu'elle refuse
      if (v.maritime && SAISONS[avant.saison].merFermee) {
        set((s) => {
          pushToast(s, '❄️', `${v.nom} est au-delà du détroit et la mer est prise : la colonne ne partira pas.`)
        })
        return
      }
      const dernier = avant.expeditions[e.villageId]?.dernierRaid ?? 0
      if (Date.now() - dernier < RAID_COOLDOWN_MS / (MODE_TEST ? 10 : 1)) {
        set((s) => {
          pushToast(s, '⏳', `Vos hommes rentrent à peine de ${v.nom} : l’assaut attendra.`)
        })
        return
      }
      const { colonne, restent, trop } = colonneDAssaut(e.postes)
      const postesAvant = { ...e.postes }
      /*
       * ⚠️ ET L'ON VIDE `postes` SANS TOUCHER AU RESTE DE LA LIGNE.
       *
       * `s.blocus` doit rester posé le temps de l'appel : c'est lui que
       * `lancerExpedition` lit pour désarmer la garnison et alléger l'enceinte. Mais
       * ce même appel LÈVE la ligne en fin de course et rend ses hommes à l'armée -
       * s'ils y étaient encore, les huit hoplites seraient rendus DEUX fois et
       * l'armée se clonerait à chaque assaut. La ligne garde donc sa volonté et ses
       * travaux, et n'a plus un seul homme.
       */
      set((s) => {
        if (!s.blocus) return
        for (const u of UNIT_IDS) s.army[u] += s.blocus.postes[u] ?? 0
        s.blocus.postes = {}
      })
      get().lancerExpedition(e.villageId, troupes(colonne), 'pillage')
      /*
       * ⚠️ ET SI LA COLONNE N'EST PAS PARTIE, ON REPOSE LA LIGNE TELLE QU'ELLE ÉTAIT.
       *
       * `lancerExpedition` compte SIX `return` muets au milieu de son `set`. Les
       * quatre premiers sont pré-jugés ci-dessus, avec leur motif ; ce filet couvre
       * les autres, et surtout ceux qu'on ajoutera plus tard sans penser au blocus.
       * Sans lui, un seul refus silencieux laissait `s.blocus` sans un homme : la
       * ligne se défaisait au matin suivant, l'assaut n'avait pas eu lieu, et le
       * joueur n'avait rien lu. Le prix d'un système qui dure, c'est qu'un geste
       * avalé ne se voit qu'une heure plus tard.
       */
      if (get().expedition === null) {
        set((s) => {
          if (!s.blocus) return
          s.blocus.postes = postesAvant
          for (const u of UNIT_IDS) s.army[u] = Math.max(0, s.army[u] - (postesAvant[u] ?? 0))
          pushToast(s, '⛓️', `La colonne n’est pas partie : la ligne reste postée devant ${v.nom}.`)
        })
        get().save()
        return
      }
      if (trop > 0) {
        // le surplus est resté dans `s.army` : la boucle ci-dessus les y a remis et
        // `lancerExpedition` n'a retiré que la colonne. Il reste à le DIRE.
        set((s) => {
          pushToast(
            s,
            '⚔️',
            `Une colonne ne passe pas ${MAX_TROUPES} hommes : ${motTroupes(restent)} restent au village.`,
          )
        })
      }
      get().save()
    },
    ignorerSecours: () => {
      set((s) => {
        if (!s.appelSecours) return
        const v = VILLAGES_PAR_ID[s.appelSecours.villageId]
        s.appelSecours = null
        s.gods.zeus.relation = Math.max(-100, s.gods.zeus.relation - 4)
        pushToast(s, '🚪', `Vous fermez la porte au coureur de ${v?.nom ?? 'ce village'} - Zeus a vu.`)
      })
      get().save()
    },

    // ── Campagne « La Chute » ───────────────────────────────────────────────
    choisirMode: (m) => {
      set((s) => {
        /*
         * ═══════════ UN MODE NEUF, UN MONDE NEUF ═══════════
         *
         * C'était le bogue, et il ne se voyait pas dans les emplacements de
         * sauvegarde - ceux-là sont propres, mesuré. `choisirMode` posait le mode
         * sur l'état COURANT. Les branches qui suivent réécrivent bien le VILLAGE
         * (`appliquerActe` pour la campagne, les coffres pour le siège) mais aucune
         * ne touchait au MONDE : `expeditions` (les villages déjà pillés et leurs
         * étoiles), `alliances` (le tribut et les combattants qu'un allié prête),
         * `relations`, `technos`, `reliques`, `merveille`, `hautsFaits`, `stats`.
         *
         * Or la seule porte d'entrée de la campagne EN COURS DE PARTIE est le
         * bouton « 🐴 Jouer la campagne » du bandeau : le joueur arrivait à l'acte I
         * avec la côte déjà pillée et deux alliés au tribut. Le défi, lui, gardait
         * la cité entière - son score de la semaine n'était donc pas comparable.
         * Seul le siège s'en sortait, parce que son appelant faisait `reset()`
         * d'abord : le défaut était contourné dehors, pas corrigé.
         *
         * On repart de l'état initial, comme `reset()`, à deux détails près : on ne
         * touche pas au stockage - le `save()` de la fin de cette action écrit la
         * partie neuve, et c'est le contrat annoncé au joueur, « votre cité actuelle
         * sera remplacée » - et l'on garde ce qui appartient au JOUEUR plutôt qu'à
         * la cité : son record de siège.
         *
         * L'HÉRITAGE NG+ N'EST PAS CONCERNÉ : il est lu juste en dessous, depuis
         * localStorage, donc APRÈS cette remise à neuf. Un legs choisi traverse ;
         * l'état du monde, jamais.
         */
        const record = s.recordSiege ?? 0
        Object.assign(s, etatInitial(Date.now()))
        s.recordSiege = record
        /*
         * Et l'on rend son hasard au défi qu'on quitte. `poserAlea(null)` n'était
         * appelé NULLE PART : `source` est un état de module, il survit à tout ce
         * que fait le store, si bien qu'une campagne lancée après un défi dans la
         * même page rejouait la graine de la semaine. La branche `defi` ci-dessous
         * repose la sienne.
         */
        poserAlea(null)
        s.mode = m
        /*
         * L'HÉRITAGE d'un règne précédent, s'il en reste un en attente. Il se pose
         * AVANT le mode : la campagne comme le bac à sable en profitent, et le
         * malus de difficulté qui l'accompagne s'ajoute à ce que le mode impose.
         */
        const lu = lireHeritageEnAttente()
        const enAttente = Object.keys(lu).length > 0 ? lu : (panierConsomme ?? {})
        const modifs = appliquerHeritage(enAttente)
        if (modifs.pointsDepenses > 0) {
          for (const [r, n] of Object.entries(modifs.res) as [ResourceId, number][]) {
            s.resources[r] = clampRes(s, r, s.resources[r] + n)
          }
          s.pop += modifs.pop
          s.faveur = Math.min(FAVEUR_MAX, s.faveur + modifs.faveur)
          if (modifs.remparts > 0) {
            s.buildings.remparts.level = Math.max(s.buildings.remparts.level, modifs.remparts)
            s.wallHp = murMax(s)
          }
          s.tours = Math.max(s.tours, modifs.tours)
          for (const [b, niv] of Object.entries(modifs.batiments) as [BuildingId, number][]) {
            s.buildings[b].level = Math.max(s.buildings[b].level, niv)
          }
          for (const d of modifs.defenses) {
            if (d === 'acropole') s.defenses.acropole = Math.max(s.defenses.acropole, 1)
            else s.defenses[d] = true
          }
          for (const h of modifs.herosConnus) s.herosConnus.push(h)
          for (const g of modifs.graces) if (!s.graces.includes(g)) s.graces.push(g)
          for (const [g, v] of Object.entries(modifs.relations) as [GodId, number][]) {
            s.gods[g].relation = Math.max(-100, Math.min(100, s.gods[g].relation + v))
          }
          // la Troade se souvient : amitiés et rancunes reportées, atténuées
          const arch = lireArchive()
          if (arch.dernier?.relations) {
            s.relations = { ...s.relations, ...reportRelations(arch.dernier.relations) }
          }
          s.threatMod += modifs.malus.threatMod
          s.nextAttackAt = Date.now() + modifs.malus.premierAssautMs
          panierConsomme = enAttente
          oublierHeritageEnAttente()
          pushReport(s, '👑', 'L’héritage du règne précédent', [
            `${modifs.pointsDepenses} points d’héritage dépensés.`,
            `La Troade s’en souvient : la menace démarre plus haut (+${modifs.malus.threatMod}) et le premier assaut vient plus tôt.`,
          ])
        }
        if (m === 'campagne') {
          // l'acte I enseigne en jouant : la leçon de Zeus n'a pas sa place ici
          s.tutoriel = null
          s.tutorialDone = true
          appliquerActe(s, 0, Date.now())
        } else if (m === 'defi') {
          /*
           * LE DÉFI DE LA SEMAINE. Une graine partagée : la même Troade, les mêmes
           * vagues, les mêmes dilemmes pour tout le monde - c'est ce qui rend les
           * scores comparables. On pose l'alea déterministe AVANT toute chose,
           * sinon la première vague serait déjà tirée au hasard.
           */
          const d = defiDeLaSemaine()
          poserAlea(creerAlea(d.graine))
          s.defi = { graine: d.graine, numero: d.numero, contraintes: d.contraintes.map((c) => c.id) }
          s.tutoriel = null
          s.tutorialDone = true
          s.campagne = null
          s.siege = null
        } else if (m === 'siege') {
          /*
           * Le siège ne s'apprend pas, il se subit : pas de leçon, pas d'acte, et
           * des coffres déjà garnis - on n'a pas le loisir d'attendre la première
           * récolte quand la première vague est annoncée.
           */
          s.tutoriel = null
          s.tutorialDone = true
          s.campagne = null
          const maintenant = Date.now()
          s.siege = demarrerSiege(maintenant, s.recordSiege ?? 0)
          s.resources = { ...REGLES_SIEGE.ressourcesDepart }
          s.faveur = REGLES_SIEGE.faveurDepart
          s.pop = REGLES_SIEGE.popDepart
          s.nextAttackAt = s.siege.prochaineAt
          s.warned = false
          s.incomingWave = null
          s.incomingFronts = null
          s.incomingChampion = null
        } else {
          s.campagne = null
          s.siege = null
          s.tutoriel = 0
        }
      })
      get().save()
    },

    commencerActe: () => {
      set((s) => {
        if (!s.campagne) return
        s.campagne.prologueVu = true
        /*
         * Le compte à rebours part quand le joueur prend la main, pas quand il
         * ouvre le prologue : lire ne doit rien coûter.
         */
        const acte = ACTES_CAMPAGNE[s.campagne.acte]
        if (acte) s.nextAttackAt = Date.now() + acte.menace.premierAssautMs
      })
      get().save()
    },

    acteSuivant: () => {
      set((s) => {
        if (!s.campagne) return
        const acte = ACTES_CAMPAGNE[s.campagne.acte]
        const prochain = s.campagne.acte + 1
        if (prochain >= NB_ACTES) {
          // la campagne est close : le village reste jouable en bac à sable
          s.campagne.fini = true
          s.campagne.accompli = false
          s.mode = 'bac-a-sable'
          if (acte?.recompense.res) {
            for (const [r, n] of Object.entries(acte.recompense.res) as [ResourceId, number][]) {
              s.resources[r] = clampRes(s, r, s.resources[r] + n)
            }
          }
          pushToast(s, '👑', 'La Chute est achevée - votre village a survécu à la guerre de Troie.')
          return
        }
        appliquerActe(s, prochain, Date.now())
        // la récompense de l'acte accompli s'ajoute à la dot du suivant
        if (acte?.recompense.res) {
          for (const [r, n] of Object.entries(acte.recompense.res) as [ResourceId, number][]) {
            s.resources[r] = clampRes(s, r, s.resources[r] + n)
          }
        }
        if (acte?.recompense.faveur) s.faveur = Math.min(FAVEUR_MAX, s.faveur + acte.recompense.faveur)
        if (acte?.recompense.pop) s.pop += acte.recompense.pop
      })
      get().save()
    },

    rejouerActe: () => {
      set((s) => {
        if (!s.campagne) return
        appliquerActe(s, s.campagne.acte, Date.now())
      })
      get().save()
    },

    /**
     * Changer d'emplacement, c'est ranger sa partie et en ouvrir une autre. On
     * SAUVEGARDE d'abord, toujours : basculer ne doit jamais coûter les cinq
     * dernières minutes de jeu. Puis `init()` relit la clé du nouvel emplacement,
     * comme au premier chargement - un emplacement vide rouvre donc l'écran de
     * choix du mode, ce qui est exactement ce qu'on attend d'une case libre.
     */
    changerEmplacement: (i) => {
      get().save()
      poserEmplacementActif(i)
      get().init()
    },

    /**
     * Abdiquer, c'est choisir la fin de son règne : le score se fige, les aèdes
     * donnent un titre, puis la cité repart de zéro. Rien d'autre ne termine
     * une partie - un village peut être pillé cent fois et se relever.
     */
    abdiquer: () => {
      set((s) => {
        if (s.battle || (s.expedition && !s.expedition.result)) return
        verifierHautsFaits(s)
        const detail = detailPrestige(snapHautFait(s), s.hautsFaits)
        const score = detail.reduce((a, d) => a + d.points, 0)
        const t = titrePrestige(score)
        s.finDePartie = {
          score,
          titre: t.titre,
          desc: t.desc,
          lignes: detail.filter((d) => d.points !== 0).map((d) => `${d.label} : ${d.points}`),
        }
        pushReport(s, '👑', `Fin du règne - ${t.titre}`, [
          `${score} points de prestige, ${s.hautsFaits.length}/${HAUTS_FAITS.length} hauts faits.`,
          t.desc,
        ])
        /*
         * Le règne entre aux archives : c'est SON prestige qui paiera l'héritage
         * de la partie suivante, et ses relations que la Troade se rappellera.
         * L'archive vit hors de la sauvegarde de partie - elle traverse les règnes.
         */
        ecrireArchive({
          prestige: score,
          titre: t.titre,
          jours: jourDe(s),
          pop: s.pop,
          repousses: s.stats.repousses,
          hautsFaits: s.hautsFaits.length,
          relations: s.relations ?? {},
          finiLe: Date.now(),
        })
      })
    },

    fermerFin: () => {
      set((s) => void (s.finDePartie = null))
    },

    /*
     * La leçon de Zeus. Elle se déroule dans le jeu réel - aucune simulation à
     * part : ce que le joueur bâtit pendant le tutoriel, il le garde. Le compte à
     * rebours de l'assaut, lui, s'arrête (voir `tick`) : à ×8, quatre minutes de
     * répit n'en duraient qu'une demie, et la bataille éclatait sous la carte de
     * Zeus, dont la fenêtre d'après-pillage bloquait ensuite la leçon.
     */
    demarrerTutoriel: () => {
      set((s) => {
        s.tutoriel = 0
        s.panel = null
        s.nextAttackAt = Math.max(s.nextAttackAt, Date.now() + PREMIER_ASSAUT_MS)
      })
    },

    etapeTutoSuivante: () => {
      set((s) => {
        if (s.tutoriel === null) return
        const suivant = s.tutoriel + 1
        if (suivant >= NB_ETAPES) {
          s.tutoriel = null
          s.tutorialDone = true
          pushToast(s, '⚡', 'Zeus remonte à l’Olympe. La plaine est à vous.')
          return
        }
        // le chantier fini, on relit la suite à son rythme : ×8 viderait le grenier pendant ce temps
        if (ETAPES[s.tutoriel].id === 'chantier') s.vitesse = 1
        s.tutoriel = suivant
        /*
         * On referme TOUT ce qui pourrait couvrir la cible suivante : modale,
         * panneau de bâtiment, recensement. C'était le défaut le plus pénible
         * de la première version - le recensement restait en travers de l'étape
         * des remparts, et la leçon devenait injouable.
         */
        s.panel = null
        s.selected = null
        s.popOuvert = false
        s.nextAttackAt = Math.max(s.nextAttackAt, Date.now() + 4 * 60_000)
      })
      get().save()
    },

    arreterTutoriel: () => {
      set((s) => {
        s.tutoriel = null
        s.tutorialDone = true
        pushToast(s, '❔', 'Leçon écourtée - tout est rappelé dans l’aide, en haut à droite.')
      })
      get().save()
    },

    retraiteExpedition: () => {
      set((s) => {
        if (!s.expedition || s.expedition.result) return
        sonnerRetraite(s.expedition.battle)
        pushToast(s, '🏳️', 'Retraite ! Vos troupes refluent vers le village.')
      })
    },

    fermerExpedition: () => {
      set((s) => {
        if (s.expedition && !s.expedition.result) return // l'assaut se joue jusqu'au bout
        s.expedition = null
      })
      get().save()
    },

    attaqueTest: () => {
      set((s) => {
        if (!MODE_TEST || s.battle || s.expedition) return
        s.nextAttackAt = Date.now() + 3000
        s.warned = false
        s.incomingWave = null
        s.incomingFronts = null
        s.defRecompense = null
        pushToast(s, '🧪', 'Attaque test dans 3 secondes…')
      })
    },

    /*
     * LE TEMPS NE S'ACCÉLÈRE PAS PENDANT UN COMBAT, et il faut le dire deux fois.
     *
     * Le tick clampait déjà la vitesse à ×1 dès qu'une bataille ou une expédition
     * était en cours : la SIMULATION était donc juste. Mais l'état, lui, restait
     * libre - les boutons du bandeau sont désactivés en bataille, les RACCOURCIS
     * CLAVIER (touches 1 à 4, cf. App.tsx) ne l'étaient pas. On pouvait poser ×8
     * en pleine mêlée : rien n'accélérait sur l'instant, puis le règne bondissait
     * de huit crans à la seconde où l'assaut se concluait.
     *
     * On refuse donc le changement à la source, et l'on repose ×1 dans l'état au
     * moment où un combat s'ouvre : ce que le joueur lit correspond enfin à ce que
     * le jeu calcule, et rien ne saute au rapport de bataille.
     */
    setVitesse: (v) => {
      set((s) => {
        if (!VITESSES.includes(v as (typeof VITESSES)[number])) return
        if (s.battle || (s.expedition && !s.expedition.result)) {
          if (v !== 1) {
            pushToast(s, '⏸', 'Un combat se joue en temps réel : le temps reste à ×1.')
          }
          s.vitesse = 1
          return
        }
        s.vitesse = v
      })
    },

    reclamerMission: (id) => {
      set((s) => {
        const def = MISSIONS_PAR_ID[id]
        if (!def || s.missionsReclamees.includes(id)) return
        if (!missionsActives(s.missionsReclamees).some((m) => m.id === id)) return
        const p = def.progres(s)
        if (p.cur < p.max) return
        const rec = def.recompense
        // une récompense se touche entière, même entrepôt plein : la toute première dépassait
        // déjà celui du départ, et le joueur perdait son bois en croyant le recevoir
        const gains: string[] = []
        for (const [r, n] of Object.entries(rec.res ?? {}) as [ResourceId, number][]) {
          s.resources[r] += n
          gains.push(`+${n} ${RES[r].nom.toLowerCase()}`)
        }
        if (rec.faveur) {
          const avant = s.faveur
          s.faveur = Math.min(FAVEUR_MAX, s.faveur + rec.faveur)
          const recu = Math.round(s.faveur - avant)
          if (recu > 0) gains.push(`+${recu} faveur`)
        }
        if (rec.pop) s.pop += rec.pop
        s.missionsReclamees.push(id)
        if (rec.pop) gains.push(`+${rec.pop} habitant${rec.pop > 1 ? 's' : ''}`)
        pushReport(s, def.emoji, `Mission ${rangMission(id)} - ${def.titre}`, [
          def.desc,
          ...(gains.length ? [`Reçu : ${gains.join(' · ')}`] : []),
        ])
        pushToast(s, def.emoji, `${def.titre}${gains.length ? ` : ${gains.join(', ')}` : ''}`)
      })
      get().save()
    },

    /*
     * « Y aller » : la mission cesse d'être une consigne pour devenir un bouton.
     * On referme ce qui traîne avant d'ouvrir la bonne chose, sinon deux modales
     * se superposent et l'on ne voit plus rien.
     */
    allerAMission: (id) => {
      set((s) => {
        const cible = MISSIONS_PAR_ID[id]?.cible
        if (!cible) return
        s.panel = null
        s.selected = null
        s.popOuvert = false
        if (cible.quoi === 'batiment') s.selected = cible.id
        else if (cible.quoi === 'habitants') s.popOuvert = true
        else s.panel = cible.id
      })
    },

    select: (b) => set((s) => void (s.selected = b)),
    ouvrirRecensement: (v) => set((s) => void (s.popOuvert = v)),
    /*
     * Ouvrir un panneau n'a plus d'effet de bord sur `tutorialDone` : ce drapeau
     * appartient désormais à la leçon de Zeus. Le lever ici rallumait les
     * dilemmes EN PLEINE leçon - et une modale d'événement se plantait en
     * travers de l'étape suivante.
     */
    openPanel: (p) => set((s) => void (s.panel = p)),
    fermerOffline: () => set((s) => void (s.offlineSummary = null)),
    /*
     * OUVRIR OU AGRANDIR LE LAZARET. C'est le seul achat du système, et il se
     * décide contre une TOUR D'ARCHERS : mêmes ordres de grandeur, même moment de
     * la partie. Des murs, ou des lits.
     */
    batirLazaret: () => {
      set((s) => {
        const niveau = s.lazaret ?? 0
        const cout = coutLazaret(niveau)
        if (!cout) return
        if (s.buildings.temple.level < TEMPLE_LAZARET) {
          pushToast(
            s,
            '⛺',
            `Il faut un temple de niveau ${TEMPLE_LAZARET} : les purifications et les veilles sont l’affaire des prêtres.`,
          )
          return
        }
        if (!payer(s, cout)) {
          pushToast(s, '❌', 'Les charpentes, les jarres et la conduite d’eau du lazaret ne sont pas payées.')
          return
        }
        s.lazaret = niveau + 1
        noter(s, 'lazaret')
        pushToast(
          s,
          '⛺',
          `Lazaret niveau ${s.lazaret} : ${litsTotal(s.lazaret)} lits, l’eau conduite et les fosses reportées sous le vent.`,
        )
      })
      get().save()
    },
    /*
     * LE TRIAGE, ET C'EST TOUTE LA DÉCISION DU SYSTÈME. Coucher un malade lui
     * retire son rendement ENTIER (au lieu du tiers qu'il traînait encore),
     * divise sa mortalité et le retire de la contagion. Les lits sont moins
     * nombreux que les malades : chaque lit donné est un lit refusé à un autre,
     * et le refus porte toujours son motif.
     */
    aliter: (villageoisId, oui) => {
      set((s) => {
        const v = s.villageois.find((x) => x.id === villageoisId)
        if (!v?.malade) return
        if (!oui) {
          v.malade.alite = false
          pushToast(s, '🚶', `${v.nom} retourne à son poste - et il redonne la fièvre à ses voisins.`)
          return
        }
        const refus = refusAliter(snapEpidemie(s), villageoisId)
        if (refus) {
          pushToast(s, '⛺', motifAliter(refus))
          return
        }
        v.malade.alite = true
        pushToast(
          s,
          '🛏️',
          `${v.nom} est couché au lazaret : ${GRAIN_PAR_LIT} grain par journée, et son poste reste vide tant qu’il y est.`,
        )
      })
      get().save()
    },
    /*
     * OUVRIR LA PORTE À UNE FIÈVRE. Appelée par les quatre portes du jeu (convoi,
     * butin, assaut, entassement) et par le dilemme, jamais par un bouton :
     * l'exposer comme action sert au dilemme (`ctx.epidemie`) et aux tests, qui
     * n'ont pas à attendre qu'un convoi rentre pour éprouver le triage.
     */
    declencherFievre: (souche) => {
      set((s) => {
        entrerFievre(s, souche)
      })
      get().save()
    },
    /*
     * UNE JOURNÉE DE FIÈVRE, à la demande. Le crochet quotidien appelle le MÊME
     * `appliquerFievre` avec la même résolution : cette action n'est pas un
     * chemin parallèle, c'est le même chemin déclenché à la main - sans quoi ce
     * qu'éprouvent les tests ne serait pas ce que le jeu exécute.
     */
    resoudreFievre: (jour) => {
      set((s) => {
        if (!epidemieActive(s.epidemie)) return
        appliquerFievre(s, resoudreJournee({ ...snapEpidemie(s), jour }, Math.random), jour, Date.now())
      })
      get().save()
    },

    fermerBattleReport: () => set((s) => void (s.battleReport = null)),
    fermerVictoire: () => set((s) => void (s.victoire = null)),

    save: () => {
      const s = get()
      const data: Record<string, unknown> = {}
      for (const k of CHAMPS_SAUVES) data[k] = s[k]
      try {
        localStorage.setItem(cleEmplacement(emplacementActif()), JSON.stringify(data))
      } catch {
        // stockage plein / indisponible : tant pis pour cette fois
      }
    },

    reset: () => {
      // l'état mémoire est remis à neuf : ni l'autosave ni le `beforeunload`
      // ne peuvent ressusciter l'ancienne partie après ce point
      set((s) => {
        /*
         * On ne démarre PAS la leçon de Zeus ici. Une partie neuve commence par
         * l'écran de choix du mode (`mode` revient à null avec l'état initial),
         * et c'est `choisirMode` qui lance ensuite la leçon ou l'acte I. Poser
         * `tutoriel = 0` faisait s'afficher les deux à la fois : Zeus donnait sa
         * deuxième leçon par-dessus l'écran qui demandait encore comment jouer.
         * Ce code datait d'avant la campagne, quand « partie neuve » ne pouvait
         * vouloir dire qu'une seule chose.
         */
        // le record de siège n'est pas un bien de la cité mais du joueur : il
        // traverse les règnes, sinon ce ne serait pas un record
        const record = s.recordSiege ?? 0
        Object.assign(s, etatInitial(Date.now()))
        s.recordSiege = record
        panierConsomme = null
        pushToast(s, '🏛️', 'Une nouvelle cité s’élève - tout est à rebâtir.')
      })
      try {
        localStorage.removeItem(cleEmplacement(emplacementActif()))
        localStorage.removeItem(ANCIEN_STORAGE_KEY)
      } catch {
        // stockage indisponible : la partie repart tout de même de zéro
      }
    },
  })),
)

/*
 * Atelier de captures et de mise au point. En DÉVELOPPEMENT SEULEMENT, le store
 * est accessible depuis la console et depuis `scripts/captures.mjs`, qui pose
 * des états de jeu précis avant de photographier l'écran. `import.meta.env.DEV`
 * étant statiquement faux en production, tout ceci disparaît du bundle.
 */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __palladion?: typeof useGame }).__palladion = useGame
}

/** total d'étoiles gagnées en campagne */
export function totalEtoiles(expeditions: Record<string, EtatExpedition>): number {
  return Object.values(expeditions).reduce((a, e) => a + e.etoiles, 0)
}

/** rappel pour l'UI : l'ennemi type d'une vague village est un EnemyId */
export function estEnemyId(x: string): x is EnemyId {
  return x in ENEMIES
}
