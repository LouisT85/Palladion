import { BUILDINGS, RES, UNITS } from '../game/data'
import { estMalade } from '../game/epidemies'
import { HEROS } from '../game/heros'
import { ageDe, AGE_ADULTE, AGE_ANCIEN } from '../game/lignees'
import { jourDe, metierDe, postesPourvus, postesTotal, type useGame } from '../game/store'
import type { BuildingId, HeroId, ResourceId, UnitId, Villageois } from '../game/types'

/*
 * CE QUE DISENT LES GENS. Aucune réplique n'est décorative : chacune lit la
 * partie en cours. On apprend donc réellement quelque chose en se promenant.
 * Les tournures évitent l'accord en genre, que le jeu ne connaît pas.
 */
type Etat = ReturnType<typeof useGame.getState>
export type Cible =
  | { genre: 'habitant'; id: string }
  | { genre: 'heros'; id: HeroId }
  | { genre: 'soldat'; id: string; unite: UnitId }
  | { genre: 'lieu'; id: BuildingId }
  | { genre: 'escalier'; a: number; tour?: boolean }
  | { genre: 'descente'; tour?: boolean }
  | { genre: 'mouton' }
export type Geste = 'cite' | 'famille' | 'employer' | 'liberer' | 'registre' | 'embaucher' | 'agrandir' | 'atelier' | 'pantheon' | 'expeditions' | 'heros' | 'recensement' | 'clore'
export interface Echange {
  nom: string
  sous: string
  texte: string
  choix: { id: Geste; nom: string }[]
}


/** « à la forge », « au temple », « à l'agora » */
const A: Record<BuildingId, string> = {
  agora: 'à l’agora', remparts: 'aux remparts', maisons: 'aux habitations', ferme: 'à la ferme', scierie: 'au camp de bûcherons', carriere: 'à la carrière', forge: 'à la forge', caserne: 'à la caserne', temple: 'au temple', port: 'au port', redoute: 'à la redoute',
}
/** « de la forge », « du temple », « de l'agora » */
const DE: Record<BuildingId, string> = {
  agora: 'de l’agora', remparts: 'des remparts', maisons: 'des habitations', ferme: 'de la ferme', scierie: 'du camp de bûcherons', carriere: 'de la carrière', forge: 'de la forge', caserne: 'de la caserne', temple: 'du temple', port: 'du port', redoute: 'de la redoute',
}
const METIER_DIT: Partial<Record<BuildingId, string>> = {
  ferme: 'La terre d’ici est dure, mais elle rend ce qu’on lui donne.',
  scierie: 'Un pin bien choisi, c’est trois poutres et du feu pour l’hiver.',
  carriere: 'Chaque bloc du rempart est passé entre nos mains.',
  forge: 'Le bronze n’attend pas : trop chaud il coule, trop froid il casse.',
  temple: 'Les dieux écoutent. Reste à savoir lesquels.',
  port: 'Le vent tourne. On aura des voiles, ou on n’en aura pas.',
}

export const vivant = (s: Etat, id: string | null) => s.villageois.find((v) => v.id === id)
export const placeLibre = (s: Etat, b: BuildingId) => postesTotal(s, b) > postesPourvus(s, b)

export function sousTitre(s: Etat, v: Villageois): string {
  return `${metierDe(v)}, ${ageDe(v, jourDe(s))} ans${v.lignee ? `, maison ${v.lignee}` : ''}`
}

function salut(s: Etat, v: Villageois): string {
  const chef = s.dynastie.chef
  const age = ageDe(v, jourDe(s))
  if (estMalade(v)) return v.malade!.alite ? 'Ne t’approche pas trop. On m’a donné un lit au lazaret, j’y retourne.' : 'La fièvre me tient. Je travaille comme je peux, c’est-à-dire mal.'
  if (s.battle) return 'Les Achéens sont aux murs ! Ne restez pas là !'
  if (age < AGE_ADULTE) return 'Plus tard, je monterai la garde sur le rempart !'
  if (chef && v.lignee === chef.lignee && v.poste === v.metier) return `Salut, ${chef.nom}. Le nom des ${chef.lignee} est en bonnes mains.`
  if (v.poste === null) return `Personne ne m’a donné d’ouvrage. Mon métier, pourtant, c’est ${metierDe(v).toLowerCase()}.`
  if (v.poste !== v.metier) return `On m’a mis ${A[v.poste]}. Mon vrai métier, c’est ${metierDe(v).toLowerCase()} : j’y rendrais bien mieux.`
  if (age >= AGE_ANCIEN) return 'J’ai tout appris de ce métier. Il ne me manque que les bras de mes vingt ans.'
  return METIER_DIT[v.metier] ?? 'La journée est longue, mais la cité tient debout.'
}

/** l'humeur de la rue : ce qui presse le plus, en premier */
export function nouvelles(s: Etat): string {
  const malades = s.villageois.filter(estMalade).length
  const libres = s.villageois.filter((v) => v.poste === null).length
  const l: string[] = []
  if (s.brechesMur.length) l.push('Le rempart est ouvert, et on dort mal derrière un mur ouvert.')
  if (malades) l.push(malades > 1 ? `${malades} des nôtres ont la fièvre.` : 'Quelqu’un a la fièvre au village.')
  if (s.resources.grain < s.pop * 5) l.push(`Les greniers sont bas : ${Math.floor(s.resources.grain)} mesures pour ${s.pop} bouches.`)
  if (s.morale < 40) l.push('Les gens grondent. Ça se sent jusque sur la place.')
  if (s.threat >= 50) l.push('Les guetteurs disent que l’ennemi se rassemble en nombre.')
  if (libres > 3) l.push(`Nous sommes ${libres} sans ouvrage.`)
  if (s.saison === 'hiver') l.push('La mer est fermée jusqu’au printemps.')
  if (l.length < 2) l.push(s.morale >= 65 ? 'Pour le reste, on vit bien ici.' : 'Pour le reste, on se débrouille.')
  return l.slice(0, 3).join(' ')
}

export function famille(s: Etat, v: Villageois): string {
  const c = vivant(s, v.conjoint ?? null)
  const enfants = s.villageois.filter((x) => x.parents?.includes(v.nom)).map((x) => x.nom)
  const l: string[] = []
  if (c) l.push(`Je partage mon toit avec ${c.nom}${c.poste ? `, qui travaille ${A[c.poste]}` : ''}.`)
  if (enfants.length) l.push(`Mes enfants : ${enfants.join(', ')}.`)
  if (v.parents) l.push(`Mes parents s’appellent ${v.parents.join(' et ')}.`)
  if (!l.length) l.push('Je vis sans conjoint ni enfants. Pour l’instant.')
  return l.join(' ')
}

/** ce que dit un homme d'armes : l'état des murs, l'ennemi, la garnison */
export function rapport(s: Etat): string {
  if (s.battle) {
    const enn = s.battle.fighters.filter((f) => f.camp === 'attaque' && f.etat !== 'mort').length
    const pire = [...s.battle.secteurs].sort((a, b) => a.hp / a.max - b.hp / b.max)[0]
    return `${enn} ennemi${enn > 1 ? 's' : ''} encore debout. ${pire.breche ? `${pire.nom} : le mur est ouvert !` : `${pire.nom} souffre le plus : ${Math.round((pire.hp / pire.max) * 100)} % de structure.`}`
  }
  const l: string[] = []
  if (s.brechesMur.length) l.push(`Il y a ${s.brechesMur.length > 1 ? `${s.brechesMur.length} brèches` : 'une brèche'} dans l’enceinte.`)
  l.push(s.threat >= 60 ? 'L’ennemi est nombreux, cette fois.' : s.threat >= 25 ? 'On a vu des feux dans la plaine.' : 'La plaine est calme.')
  const n = Object.values(s.army).reduce((a, b) => a + (b ?? 0), 0)
  l.push(n < 8 ? `Nous ne sommes que ${n} sous les armes.` : `Nous sommes ${n} sous les armes.`)
  return l.join(' ')
}

const prix = (c: Partial<Record<ResourceId, number>>) => (Object.entries(c) as [ResourceId, number][]).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${RES[r].nom.toLowerCase()}`).join(', ')

/** ouvre la conversation avec ce qui se trouve devant le chef */
export function aborder(s: Etat, c: Cible): Echange | null {
  const fin = { id: 'clore' as const, nom: 'S’en aller' }
  if (c.genre === 'habitant') {
    const v = vivant(s, c.id)
    if (!v) return null
    const choix: Echange['choix'] = [{ id: 'cite', nom: 'Quelles nouvelles ?' }, { id: 'famille', nom: 'Et les vôtres ?' }]
    if (v.poste !== v.metier && placeLibre(s, v.metier)) choix.push({ id: 'employer', nom: `L’envoyer ${A[v.metier]}` })
    if (v.poste !== null) choix.push({ id: 'atelier', nom: `Parler ${DE[v.poste]}` })
    if (v.poste !== null) choix.push({ id: 'liberer', nom: 'Lui rendre sa journée' })
    choix.push(fin)
    return { nom: v.nom, sous: sousTitre(s, v), texte: salut(s, v), choix }
  }
  if (c.genre === 'soldat') {
    return { nom: UNITS[c.unite]?.nom ?? 'Garde', sous: s.battle ? 'Au combat' : 'Garnison de la cité', texte: s.battle ? 'On tient, chef ! Restez derrière nous !' : s.morale < 40 ? 'La solde est maigre et le pain aussi, chef. Mais on tient le poste.' : 'Rien à signaler, chef.', choix: [{ id: 'cite', nom: 'Au rapport' }, fin] }
  }
  if (c.genre === 'heros') {
    const h = HEROS[c.id]
    return { nom: h.nom, sous: `${h.titre}, niveau ${s.heros[c.id].niveau}`, texte: h.desc, choix: [{ id: 'cite', nom: 'Votre avis ?' }, { id: 'heros', nom: 'Voir les héros' }, fin] }
  }
  if (c.genre === 'lieu') {
    const b = c.id
    const e = s.buildings[b]
    const total = postesTotal(s, b)
    const choix: Echange['choix'] = []
    const libres = s.villageois.filter((v) => v.poste === null).length
    if (placeLibre(s, b) && libres > 0) choix.push({ id: 'embaucher', nom: 'Pourvoir les postes' })
    if (e.targetLevel === undefined && e.level < 4) choix.push({ id: 'agrandir', nom: e.level ? `Agrandir au niveau ${e.level + 1}` : 'Lancer le chantier' })
    choix.push({ id: 'registre', nom: 'Ouvrir le registre' })
    if (e.level > 0 && b === 'temple') choix.push({ id: 'pantheon', nom: 'S’adresser aux dieux' })
    if (e.level > 0 && b === 'port') choix.push({ id: 'expeditions', nom: 'Préparer une expédition' })
    if (e.level > 0 && b === 'caserne') choix.push({ id: 'heros', nom: 'Voir les héros' })
    if (e.level > 0 && b === 'agora') choix.push({ id: 'recensement', nom: 'Consulter le recensement' })
    choix.push(fin)
    const pris = s.villageois.filter((v) => v.poste === b).map((v) => v.nom)
    const l = [e.level === 0 ? 'Quatre piquets et une corde. L’emplacement attend ses maçons.' : total > 0 ? (pris.length ? `À l’ouvrage : ${pris.join(', ')}. ${pris.length} poste${pris.length > 1 ? 's' : ''} sur ${total}.` : `Personne à l’ouvrage : ${total} poste${total > 1 ? 's' : ''} à pourvoir.`) : BUILDINGS[b].desc]
    if (e.targetLevel !== undefined) l.push(`Le chantier du niveau ${e.targetLevel} est en cours.`)
    else if (e.level < 4) l.push(`Niveau ${e.level + 1} : ${prix(BUILDINGS[b].costs[e.level])}.`)
    return { nom: BUILDINGS[b].nom, sous: e.level ? `Niveau ${e.level} sur 4` : 'À bâtir', texte: l.join(' '), choix }
  }
  if (c.genre === 'mouton') return { nom: 'Un mouton', sous: 'Enclos de la ferme', texte: 'Il se laisse faire. Sa laine sent le thym.', choix: [fin] }
  return null
}

export function invite(s: Etat, c: Cible): string {
  switch (c.genre) {
    case 'habitant': return `Parler à ${vivant(s, c.id)?.nom ?? '…'}`
    case 'soldat': return s.battle ? 'Interpeller le combattant' : `Parler au garde`
    case 'heros': return `Saluer ${HEROS[c.id].nom}`
    case 'lieu': return BUILDINGS[c.id].nom
    case 'escalier': return c.tour ? 'Monter à la tour' : 'Monter sur le rempart'
    case 'descente': return c.tour ? 'Descendre de la tour' : 'Redescendre'
    case 'mouton': return 'Caresser le mouton'
  }
}
export { A as LIEU_DIT }
