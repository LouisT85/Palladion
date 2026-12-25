import { useEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { BUILDING_IDS, BUILDINGS, GOD_IDS, hpAcropole, RES, structureMax } from '../game/data'
import { useGame } from '../game/store'
import { ETAPES } from '../game/tutoriel'
import type { BuildingId } from '../game/types'
import { OUVRIR_COMPTEUR } from '../components/ui/Compteur'
import { useRetour, useTelephone, useVolet } from '../components/ui/feuille'
import { Picto } from '../components/ui/Picto'
import { choisirJauges, jaugesChoisies, MONTRES, type Montre } from './barres'
import { CreationChef } from './CreationChef'
import { Designe, type Nomme } from './designe'
import { Ordres } from './Ordres'
import { embaucher, ouvrage } from './ouvrage'
import { aborder, famille, invite, nouvelles, placeLibre, rapport, vivant, LIEU_DIT, type Cible, type Echange, type Geste } from './paroles'
import { assautRetenu, Doigts, regardRetenu, retenirAssaut, retenirRegard } from './doigts'
import { contexte, journal } from './fluidite'
import { Attente } from './Attente'
import { Marques } from './marques'
import { attendre } from './ouverture'
import { Plan } from './Plan'
import { DEPART, LOIN, memePose, type But, type Mode, type Pose } from './regard'
import { Relance } from './relance'
import { Scene3D } from './scene'
import { devant, vuesDe, type Destination, type Vue } from './suivi'
import { SuiviBataille, type Filme } from './SuiviBataille'
import { ECHELONS, qualiteChoisie, type Qualite } from './dosage'
import { Tactile } from './Tactile'
import type { Poste } from './vigie'
import { hauteur, LIEUX } from './terrain'
import './vue3d.css'

const MODES: { id: Mode; nom: string; aide: string }[] = [
  { id: 'pied', nom: 'Votre chef', aide: 'ZQSD ou clic pour avancer, Maj pour sprinter, B pour donner un ordre' },
  { id: 'survol', nom: 'Vue du ciel', aide: 'Glisser pour tourner, ZQSD pour se déplacer, molette pour approcher' },
  { id: 'visite', nom: 'Visite', aide: 'La caméra se promène seule. Un glissement rend la main.' },
]
const HEURES: { nom: string; v: number | null }[] = [
  { nom: 'Heure du jeu', v: null },
  { nom: 'Aube', v: 0.045 },
  { nom: 'Midi', v: 0.3 },
  { nom: 'Soir', v: 0.595 },
  { nom: 'Nuit', v: 0.84 },
]

/** les touches, telles qu'elles sont gravées sur un clavier français */
const TOUCHES: Record<'pied' | 'survol' | 'visite' | 'assaut', [string, string][]> = {
  pied: [['Z Q S D', 'avancer'], ['Maj', 'sprinter'], ['B', 'donner un ordre'], ['R', 'bâtir ou agrandir ici'], ['Clic, toucher', 'aller là, deux fois : en sprintant'], ['Glisser, ← →', 'regarder autour'], ['Espace', 'sauter'], ['E', 'parler, entrer, monter'], ['Molette, pincer', 'reculer la caméra'], ['G', 'se rendre à un lieu'], ['Échap', 'vue du ciel']],
  survol: [['Glisser', 'tourner'], ['Z Q S D, flèches', 'se déplacer'], ['Clic droit, 2 doigts', 'déplacer'], ['A E', 'pivoter'], ['Molette, pincer, + −', 'approcher, reculer'], ['Double-clic', 'aller à cet endroit'], ['G', 'aller voir un lieu'], ['B', 'donner un ordre'], ['C', 'recentrer la cité']],
  visite: [['Glisser', 'reprendre la caméra']],
  assaut: [['V', 'suivre l’action'], ['B', 'point de vue suivant'], ['F', 'rejoindre le front le plus menacé'], ['5 6 7 8', 'Zeus, Poséidon, Athéna, Arès']],
}
/** au doigt, pas de clavier : seulement les gestes */
const GESTES: typeof TOUCHES = {
  pied: [['Pouce gauche', 'marcher ; au-delà du cercle : sprinter'], ['Toucher le sol', 'aller là, deux fois : en sprintant'], ['Pouce droit', 'regarder autour'], ['Pincer', 'reculer la caméra']],
  survol: [['Un doigt', 'déplacer la cité'], ['Pincer', 'approcher, reculer'], ['Tourner à deux doigts', 'pivoter'], ['Glisser à deux doigts', 'pencher, tourner'], ['Toucher un édifice', 'l’ouvrir'], ['Toucher deux fois', 'aller à cet endroit']],
  visite: [['Glisser', 'reprendre la caméra']],
  assaut: [],
}
const RAPPEL_MS = 7000
/** les vues, telles que le journal de fluidité les nomme */
const VUES: Record<Mode, string> = { pied: 'chef', survol: 'ciel', visite: 'visite', portrait: 'portrait' }

/** ce que la carte graphique tient en ce moment : de quoi choisir sa qualité en connaissance */
function Cadence({ scene }: { scene: RefObject<Scene3D | null> }) {
  const [dit, setDit] = useState('…')
  useEffect(() => {
    const lire = () => {
      const s = scene.current
      if (s) setDit(`${Math.round(1000 / s.dosage.duree / s.dosage.pas)} images/s, ${s.m.taille[0]} × ${s.m.taille[1]}, finesse ${ECHELONS.length - s.dosage.echelon}/${ECHELONS.length}`)
    }
    lire()
    const id = setInterval(lire, 1000)
    return () => clearInterval(id)
  }, [scene])
  return <p className="v3d-cadence">{dit}</p>
}

/** le mur ou l'édifice dont on a touché la jauge */
function ouvrageTouche(id: string): Nomme | null {
  const s = useGame.getState()
  if (id.startsWith('pan:')) {
    const q = s.battle?.secteurs[+id.slice(4)]
    return q ? { nom: q.nom, max: q.max } : null
  }
  const b = BUILDING_IDS.find((k) => id === `bat:${k}`)
  if (!b) return null
  return b === 'agora' ? { nom: 'Le Palladion', max: structureMax(b, s.buildings[b].level) + hpAcropole(s.defenses?.acropole ?? 0) } : { nom: BUILDINGS[b].nom, max: structureMax(b, s.buildings[b].level) }
}

interface Props {
  quitter: () => void
  enPause: boolean
}

/** la cité en relief, qui se rouvre d'elle-même si elle s'arrête : voir relance.ts */
export default function Vue3D(props: Props) {
  const [essai, rouvrir] = useReducer((n: number) => n + 1, 0)
  const [relance] = useState(() => new Relance(rouvrir))
  return <Relief key={essai} {...props} relance={relance} />
}

/** même partie, mêmes clics, un autre regard */
function Relief({ quitter, enPause, relance }: Props & { relance: Relance }) {
  const boite = useRef<HTMLDivElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  const etiquettes = useRef<Partial<Record<BuildingId, HTMLButtonElement | null>>>({})
  const scene = useRef<Scene3D | null>(null)
  const attente = useRef<HTMLDivElement>(null)
  const appel = useRef<HTMLButtonElement>(null)
  const rapide = useRef<HTMLButtonElement>(null)
  const [echange, setEchange] = useState<(Echange & { cible: Cible }) | null>(null)
  const parole = useRef(echange)
  parole.current = echange
  const chef = useGame((s) => s.dynastie.chef)
  const [creation, setCreation] = useState(false)
  // au premier règne, et à chaque succession, le joueur donne un visage à son chef
  const aFaconner = useGame((s) => s.mode !== null && s.tutoriel === null && s.battle === null && !(s.campagne && !s.campagne.prologueVu) && s.dynastie.chef !== null && !s.dynastie.chef.faconne)
  const pause = useRef(enPause)
  pause.current = enPause
  // l'expédition qui prend l'écran, puis le retour à la cité : ce trou n'est pas un à-coup
  useEffect(() => journal.suspendre(), [enPause])
  const [mode, setMode] = useState<Mode>('pied')
  const [heure, setHeure] = useState<number | null>(null)
  const [pret, setPret] = useState(false)
  const flottants = useRef<HTMLDivElement>(null)
  const marques = useRef<Marques | null>(null)
  /** l'étiquette de celui que l'on touche dans la bataille */
  const designe = useRef<Designe | null>(null)
  const [filme, setFilme] = useState<Filme>({ id: null, seul: false, dit: '' })
  const [lieux, setLieux] = useState(false)
  const [touches, setTouches] = useState(false)
  const [ordres, setOrdres] = useState(false)
  const [plus, setPlus] = useState(false)
  const [finesse, setFinesse] = useState<Qualite>(qualiteChoisie)
  const [jauges, setJauges] = useState<Montre>(jaugesChoisies)
  const [poste, setPoste] = useState<Poste>(assautRetenu)
  const [rappel, setRappel] = useState(true)
  const [noir, setNoir] = useState(false)
  const [mot, setMot] = useState('')
  const auDoigt = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const aides = auDoigt ? GESTES : TOUCHES
  const tel = useTelephone()
  const telephone = useRef(tel)
  telephone.current = tel
  const prise = useVolet((v) => v.prise)
  // au téléphone, les ordres sont un volet comme les autres : un seul à la fois
  const volet = useVolet((v) => v.ouverte)
  const fiche = useGame((s) => s.selected)
  useEffect(() => {
    if (tel && (volet || fiche)) setOrdres(false)
  }, [tel, volet, fiche])
  const doigts = useRef<Doigts | null>(null)
  /** le nom touché au téléphone : la toile prend le geste, au cas où l'on ferait glisser */
  const nomme = useRef<BuildingId | null>(null)
  const assaut = useGame((s) => s.battle !== null)
  const [panne, setPanne] = useState<{ dit: string; rouvrable: boolean } | null>(null)

  useEffect(() => {
    const c = toile.current!
    const debut = performance.now()
    let sc: Scene3D
    try {
      sc = new Scene3D(c)
    } catch (e) {
      console.warn('Vue 3D indisponible :', e)
      journal.erreur('vue 3D indisponible', e)
      setPanne({ dit: 'Ce navigateur ne sait pas afficher la vue 3D (WebGL 2 requis). La carte, elle, marche partout.', rouvrable: false })
      return
    }
    scene.current = sc
    marques.current = new Marques(flottants.current!, (id) => gestes.current.rappeler(id))
    designe.current = new Designe(boite.current!)
    // trop loin ou porte close : on ferme les yeux le temps d'y être
    sc.regard.fondre = (d: But, ferme: boolean) => {
      setNoir(true)
      if (ferme) setMot('La porte est close : la garde vous fait passer par la poterne.')
      setTimeout(() => {
        sc.regard.deposer(d)
        setNoir(false)
      }, 340)
    }
    if (import.meta.env.DEV) (window as unknown as { __vue3d?: Scene3D }).__vue3d = sc
    let id = 0
    const arreter = () => {
      cancelAnimationFrame(id)
      setPret(false)
      if (relance.tenter()) journal.evenement('la vue 3D se rouvre')
      else setPanne({ dit: 'La vue 3D s’est arrêtée plusieurs fois de suite. Votre partie, elle, continue.', rouvrable: true })
    }
    const voiles = document.getElementsByClassName('voile')
    let passees = 0
    const boucle = (ms: number) => {
      id = requestAnimationFrame(boucle)
      const b = boite.current
      if (pause.current || !b || !b.clientWidth) return
      // au téléphone, une fenêtre laisse à peine deviner la cité, et les grands panneaux la cachent tout entière :
      // une image sur deux, ou sur dix, lui suffit ; la fenêtre défile sans accroc et la batterie souffle
      sc.voilee = sc.pret && telephone.current && voiles.length > 0 && !useGame.getState().battle
      passees = sc.voilee && passees < (voiles[0].firstElementChild?.classList.contains('modale-chassis') ? 9 : 1) ? passees + 1 : 0
      if (passees) return journal.image(ms, 0, sc, contexte(VUES[sc.regard.mode]))
      if (sc.pret && sc.dosage.saute(ms)) return
      const avant = performance.now()
      const etaitPret = sc.pret
      try {
        sc.image(ms, b.clientWidth, b.clientHeight)
      } catch (e) {
        console.warn('Vue 3D interrompue :', e)
        journal.erreur('vue 3D interrompue', e)
        arreter()
        return
      }
      if (!sc.pret) return attendre(attente.current, sc.ouverture)
      setPret(true)
      // une fenêtre ouverte, une conversation, un volet : l'alarme attend qu'on les referme
      const e = useGame.getState()
      if (etaitPret && !voiles.length && !e.panel && !e.popOuvert && !parole.current && sc.regard.mode !== 'portrait' && !(telephone.current && useVolet.getState().ouverte)) gestes.current.vigie()
      nommer(sc, b)
      marques.current?.image(sc, useGame.getState(), b.clientWidth, b.clientHeight)
      designe.current?.image(sc, sc.viesHommes, useGame.getState().battle, ouvrageTouche)
      const c = sc.cadreur
      const v = sc.regard.mode === 'pied' ? sc.vigie : null
      const id_ = v ? (v.tient ? `front${v.front}` : null) : (c.vue?.id ?? null)
      const seul = v ? v.tient : c.seul
      setFilme((f) => (f.id === id_ && f.seul === seul && f.dit === c.dit ? f : { id: id_, seul, dit: c.dit }))
      if (!etaitPret) journal.evenement(`cité prête en ${Math.round(performance.now() - debut)} ms`)
      journal.image(ms, performance.now() - avant, sc, contexte(VUES[sc.regard.mode]))
    }
    id = requestAnimationFrame(boucle)
    const perdu = (e: Event) => {
      e.preventDefault()
      journal.erreur('vue 3D', 'contexte graphique perdu')
      arreter()
    }
    c.addEventListener('webglcontextlost', perdu)
    return () => {
      cancelAnimationFrame(id)
      journal.suspendre()
      c.removeEventListener('webglcontextlost', perdu)
      sc.m.detruire()
      marques.current?.detruire()
      designe.current?.detruire()
      scene.current = null
    }
  }, [])

  /** pose les étiquettes au-dessus des domaines, sans passer par React */
  function nommer(sc: Scene3D, b: HTMLDivElement) {
    const s = useGame.getState()
    if (image.current++ % 24 === 0) {
      // les panneaux du jeu mordent sur l'image : le sujet se tient dans ce qui reste
      const w = b.clientWidth
      const cote = (q: string, droite: boolean) => {
        const r = b.parentElement?.querySelector(q)?.getBoundingClientRect()
        if (!r || !r.width || r.height < 60) return 0
        const o = b.getBoundingClientRect()
        return droite ? o.right - r.left : r.right - o.left
      }
      // les jauges de vie se retiennent sous le bandeau de l'assaut
      const bandeau = b.querySelector(':scope > .v3d-assaut')?.getBoundingClientRect()
      sc.barres.marge = bandeau && bandeau.top - b.getBoundingClientRect().top < 80 ? bandeau.bottom - b.getBoundingClientRect().top : 0
      // et la leçon : Zeus parle à droite de ce qu'il montre
      const parle = telephone.current && s.tutoriel !== null && !!ETAPES[s.tutoriel]?.cibles?.some((c) => c.startsWith('carte-'))
      sc.regard.marges = parle ? [0, 0.42] : (telephone.current ? w < b.clientHeight : w < 760) ? [0, 0] : [Math.max(cote(':scope > .missions', false), cote(':scope > .bandeau.assaut', false)) / w, Math.max(cote(':scope > .panneau', true), cote(':scope > .v3d > .v3d-ordres', true)) / w].map((v) => Math.min(0.42, Math.max(0, v))) as [number, number]
      // au téléphone couché, le stick et les fronts tiennent la gauche, les boutons la droite
      sc.regard.zone = telephone.current && w > b.clientHeight ? [0.21, 0.12] : sc.regard.marges
    }
    // l'invite flotte au-dessus de ce qu'on peut toucher ; en survol, au-dessus de l'habitant pointé
    const el = appel.current
    if (el) {
      const pied = sc.regard.mode === 'pied' && !sc.regard.enVol
      // de son poste il regarde : rien ne s'interpose entre lui et le front
      const c: Cible | null = parole.current || sc.regard.plan || sc.vigie.route ? null : pied ? sc.proche : null
      const g = c?.genre === 'habitant' ? sc.gens.get(c.id) : c?.genre === 'soldat' ? sc.soldats.get(c.id)?.p : undefined
      const [x, y, , w] = g ? sc.projeter([g[0], g[1] + 1.5, g[2]]) : [0, -0.42, 0, 1]
      const vite = rapide.current
      const o = c?.genre === 'lieu' && w > 0 && !s.battle ? ouvrage(s, c.id) : null
      // au téléphone, un ordre impossible ne ferait que cacher le chef : le panneau du lieu dit ce qui manque
      const pose = !!o && (o.etat === 'pret' || (o.etat === 'refus' && !telephone.current))
      if (vite && !pose) vite.style.display = 'none'
      if (!c || w <= 0) el.style.display = 'none'
      else {
        const texte = invite(s, c)
        if (el.lastChild!.textContent !== texte) el.lastChild!.textContent = texte
        el.style.display = ''
        const py = (0.5 - Math.max(-0.6, Math.min(0.8, y)) * 0.5) * b.clientHeight
        // l'invite se clique : ni coupée au bord, ni glissée sous les missions, un panneau ou la mini-carte
        const [mg, md] = sc.regard.marges
        const demi = texte.length * 4.1 + 26
        const plan = py < 260 ? 172 : 0
        const px = Math.max(mg * b.clientWidth + demi, Math.min(b.clientWidth - Math.max(md * b.clientWidth, plan) - demi, (x * 0.5 + 0.5) * b.clientWidth))
        el.style.transform = `translate(-50%,-100%) translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`
        if (vite && o && pose) {
          const mot = `${o.niveau ? `Niveau ${o.niveau + 1}` : 'Bâtir'} : ${o.etat === 'pret' ? o.cout.map(([r, n]) => `${n} ${RES[r].nom.toLowerCase()}`).join(', ') : o.mot}`
          if (vite.lastChild!.textContent !== mot) vite.lastChild!.textContent = mot
          vite.disabled = o.etat !== 'pret'
          vite.style.display = ''
          const large = mot.length * 3.8 + 26
          const vx = Math.max(mg * b.clientWidth + large, Math.min(b.clientWidth - md * b.clientWidth - large, px))
          vite.style.transform = `translate(-50%,0) translate(${vx.toFixed(1)}px,${(py + 5).toFixed(1)}px)`
        }
      }
    }
    // aucun nom sur l'image : un édifice touché se cerne de sa couleur (voir Scene3D.cerner). Seule la leçon montre du doigt
    for (const k of BUILDING_IDS) {
      const el = etiquettes.current[k]
      if (!el) continue
      const l = LIEUX[k]
      const montre = s.tutoriel !== null && !s.battle && sc.regard.mode === 'survol' && !!ETAPES[s.tutoriel]?.cibles?.includes(`carte-${k}`)
      const [x, y, , w] = montre ? sc.projeter([l.x, hauteur(l.x, l.z) + (s.buildings[k].level === 0 ? 1.8 : l.h * 0.35), l.z]) : [9, 9, 0, -1]
      if (w <= 0 || Math.abs(x) > 1.05 || Math.abs(y) > 1.02) {
        el.style.display = 'none'
        continue
      }
      const nom = s.buildings[k].level === 0 ? `Bâtir : ${BUILDINGS[k].nom}` : BUILDINGS[k].nom
      if (el.textContent !== nom) el.textContent = nom
      el.style.display = ''
      el.style.transform = `translate(-50%,-100%) translate(${((x * 0.5 + 0.5) * b.clientWidth).toFixed(1)}px,${((0.5 - y * 0.5) * b.clientHeight).toFixed(1)}px)`
    }
  }

  const clore = () => {
    const sc = scene.current
    if (sc) {
      sc.parle = null
      sc.lieu = null
      sc.regard.occupe = false
    }
    setEchange(null)
  }
  const montrer = (cible: Cible, texte?: string) => {
    const sc = scene.current
    const e = sc && aborder(useGame.getState(), cible)
    if (!sc || !e) return clore()
    sc.parle = cible.genre === 'habitant' || cible.genre === 'soldat' ? cible.id : null
    sc.lieu = cible.genre === 'lieu' ? cible.id : null
    sc.regard.occupe = true
    sc.regard.touches.clear()
    setEchange({ ...e, texte: texte ?? e.texte, cible })
  }
  /** la touche E, ou l'invite : agir sur ce qui se trouve devant soi */
  const agir = () => {
    const sc = scene.current
    if (!sc || sc.regard.mode !== 'pied') return
    const c = sc.proche
    if (!c || parole.current) return
    sc.regard.rendre()
    if (c.genre === 'escalier' || c.genre === 'descente') sc.gravir(c)
    else montrer(c)
  }
  /** la touche R : bâtir ou agrandir le lieu où l'on se tient, sans rien ouvrir */
  const batirIci = () => {
    const sc = scene.current
    if (!sc || sc.regard.mode !== 'pied' || parole.current || useGame.getState().battle) return
    if (sc.proche?.genre === 'lieu') useGame.getState().upgrade(sc.proche.id)
  }
  const ouvrirOrdres = (v: boolean) => {
    setOrdres(v)
    if (!v) return
    clore()
    setLieux(false)
    setTouches(false)
    setPlus(false)
    if (tel) fermerVolet()
    useGame.getState().select(null)
  }
  const repondre = (g: Geste) => {
    const sc = scene.current
    const e = parole.current
    if (!sc || !e) return
    const jeu = useGame.getState()
    const c = e.cible
    const v = c.genre === 'habitant' ? vivant(jeu, c.id) : undefined
    if (g === 'cite') return montrer(c, c.genre === 'habitant' ? nouvelles(jeu) : rapport(jeu))
    if (g === 'famille' && v) return montrer(c, famille(jeu, v))
    if (g === 'employer' && v) {
      if (!placeLibre(jeu, v.metier)) return montrer(c, 'Il n’y a plus de place là-bas.')
      jeu.affecter(v.id, v.metier)
      return montrer(c, `J’y vais. ${LIEU_DIT[v.metier][0].toUpperCase()}${LIEU_DIT[v.metier].slice(1)}, je serai à ma place.`)
    }
    if (g === 'atelier' && v?.poste) return montrer({ genre: 'lieu', id: v.poste })
    if (g === 'liberer' && v) {
      jeu.affecter(v.id, null)
      return montrer(c, 'Une journée à moi ? Je ne dirai pas non.')
    }
    if (c.genre === 'lieu' && g === 'embaucher') {
      const noms = embaucher(c.id)
      return montrer(c, `${noms.join(', ')} ${noms.length > 1 ? 'se mettent' : 'se met'} à l’ouvrage.`)
    }
    if (c.genre === 'lieu' && g === 'agrandir') {
      jeu.upgrade(c.id)
      const e = useGame.getState().buildings[c.id]
      return montrer(c, e.targetLevel !== undefined ? 'Les maçons dressent l’échafaudage.' : 'Le chantier n’a pas pu commencer : les raisons s’affichent en bas à gauche.')
    }
    clore()
    if (c.genre === 'lieu' && g === 'registre') jeu.select(c.id)
    if (g === 'pantheon' || g === 'expeditions' || g === 'heros') jeu.openPanel(g)
    if (g === 'recensement') jeu.ouvrirRecensement(true)
  }

  const changer = (m: Mode) => {
    const sc = scene.current
    clore()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // Espace doit sauter, pas recliquer
    if (m !== 'survol') sc?.cadreur.lacher()
    // l'alarme qui attend qu'on referme le miroir ou une fenêtre attend toujours
    if (m !== 'pied' && !sc?.vigie.attend) sc?.vigie.quitter()
    sc?.regard.changer(m)
    // du ciel, l'assaut se filme tout seul jusqu'au premier geste
    if (m === 'survol' && useGame.getState().battle) sc?.cadreur.suivre()
    setMode(m)
    setRappel(true)
    setLieux(false)
    setPlus(false)
    if (m !== 'survol') useGame.getState().select(null)
  }
  /** le chef à son poste au-dessus de la porte, ou devant ce front-là */
  const prendrePoste = (front?: number) => {
    const sc = scene.current
    const b = useGame.getState().battle
    if (!sc || !b) return
    const deja = sc.regard.mode === 'pied'
    changer('pied')
    setOrdres(false)
    setRappel(false)
    sc.vigie.prendre(b, (id) => sc.ou(id), deja, front)
  }
  /** la vue que le joueur choisit lui-même : pendant un assaut, elle se retient pour le suivant */
  const choisirVue = (m: Mode) => {
    if (tel) fermerVolet()
    if (!useGame.getState().battle || lecon) {
      if (tel) retenirRegard(m)
      return changer(m)
    }
    if (m !== 'visite') choisirPoste(m === 'pied' ? 'muraille' : 'ciel')
    if (m === 'pied') prendrePoste()
    else changer(m)
  }
  const choisirPoste = (p: Poste) => {
    setPoste(p)
    retenirAssaut(p)
  }
  /** l'alarme sonne, ou l'assaut est terminé : la vue change d'elle-même, une fois */
  const vigie = () => {
    const sc = scene.current
    if (!sc) return
    const v = sc.vigie
    if (v.attend && useGame.getState().battle) {
      // au premier coup de trompe, toujours la porte ; les autres fronts ont leurs boutons
      if (v.attend === 'muraille') return prendrePoste(0)
      v.attend = null
      return changer('survol')
    }
    if (!v.aRendre) return
    const q = v.rendre()
    if (!q) return
    changer(q.mode)
    if (q.mode !== 'survol') return
    sc.regard.poser(q.pose ?? DEPART)
    sc.regard.voler()
  }
  const image = useRef(0)
  const toucher = useRef<(e: PointerEvent) => void>(() => {})
  /** la caméra s'est approchée d'elle-même pour une fiche : à elle de reculer quand on la referme */
  const approche = useRef(false)
  /** à l'ordinateur, c'est le chantier lancé depuis la fiche qui l'approche : d'où, et jusqu'où */
  const descente = useRef<{ de: Pose; a: Pose } | null>(null)
  /** se rendre quelque part : à pied le chef y va, du ciel la caméra y vole */
  const aller = (d: Destination, plan = false) => {
    const sc = scene.current
    if (!sc) return
    setLieux(false)
    clore()
    if (sc.regard.mode === 'pied') {
      sc.regard.rendre()
      sc.regard.aller(d, true, true)
    } else {
      if (sc.regard.mode !== 'survol') changer('survol')
      sc.cadreur.lacher()
      approche.current = false
      const l = d.vers && !d.ronde ? d.vers : [d.x, d.z]
      sc.regard.allerVoir(l[0], l[1], plan ? Math.min(55, sc.regard.but.dist) : 40)
    }
  }
  /** un chantier s'ouvre : le chef s'y retrouve aussitôt ; du ciel, la caméra descend le suivre */
  const visiterChantier = (b: BuildingId) => {
    const sc = scene.current
    const r = sc?.regard
    if (!sc || !r || r.mode === 'portrait') return
    if (r.mode === 'pied') {
      r.rendre()
      setOrdres(false)
      clore()
      // un bouton qui disparaît garde le clavier : on le rend au chef
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      const d = devant(b, b === 'redoute' ? 0 : 2)
      // déjà sur place : on ne le bouscule pas
      if (Math.hypot(LIEUX[b].x - r.px, LIEUX[b].z - r.pz) > LIEUX[b].r + 5) r.fondre?.(d, false)
      return
    }
    if (r.mode === 'visite') changer('survol')
    sc.cadreur.lacher()
    const d = descente.current
    const de = d && memePose(d.a, r.but) ? d.de : { ...r.but }
    r.allerVoir(LIEUX[b].x, LIEUX[b].z, 30)
    descente.current = !tel && useGame.getState().selected ? { de, a: { ...r.but } } : null
  }
  const regarder = (v: Vue) => {
    const sc = scene.current
    if (!sc) return
    if (sc.regard.mode !== 'survol') changer('survol')
    sc.cadreur.choisir(v)
  }
  // au téléphone, le volet couvre la droite : le bâtiment choisi vient se placer à côté ;
  // la fiche refermée, on revient à la cité entière, d'où l'on était parti
  useEffect(() => {
    const r = scene.current?.regard
    const s = useGame.getState()
    const venu = approche.current
    if (!fiche) {
      approche.current = false
      // la vue rendue est celle d'avant le chantier, sauf si l'on a bougé la caméra depuis
      const d = descente.current
      descente.current = null
      if (d && r && memePose(d.a, r.but) && r.mode === 'survol' && !s.battle) r.revoir(d.de)
    }
    if (!tel || !r || r.mode !== 'survol' || s.tutoriel !== null) return
    if (!fiche) {
      if (venu && !s.battle) r.recentrer()
      return
    }
    if (fiche === 'remparts') return
    approche.current = true
    r.allerVoir(LIEUX[fiche].x, LIEUX[fiche].z, Math.min(48, r.but.dist))
  }, [fiche, tel])
  const suivreAction = () => {
    const sc = scene.current
    if (!sc || !useGame.getState().battle) return
    if (sc.regard.mode === 'pied') return prendrePoste(sc.vigie.front)
    if (sc.regard.mode === 'survol' && sc.cadreur.seul) return sc.cadreur.lacher()
    if (sc.regard.mode !== 'survol') changer('survol')
    sc.cadreur.suivre()
  }
  const rejoindre = (i: number) => {
    const sc = scene.current
    const s = useGame.getState()
    if (!sc || !s.battle) return
    if (sc.regard.mode !== 'pied' || (i === sc.vigie.front && !sc.vigie.route)) return prendrePoste(i)
    clore()
    sc.vigie.courir(s.battle, (id) => sc.ou(id), i)
  }
  const menace = () => {
    const l = useGame.getState().battle?.secteurs
    if (l) rejoindre(l.reduce((m, q, i) => (Number(q.breche) - Number(l[m].breche) || l[m].hp / l[m].max - q.hp / q.max) > 0 ? i : m, 0))
  }
  const rappeler = (id: string) => {
    const b = useGame.getState().battle
    if (!b || id === 'dest') return
    if (scene.current?.regard.mode === 'pied' && id.startsWith('front')) return rejoindre(Number(id.slice(5)))
    const v = vuesDe(b).find((v) => v.id === id)
    if (v) regarder(v)
  }
  const suivante = () => {
    const b = useGame.getState().battle
    if (!b) return
    const l = vuesDe(b)
    const i = l.findIndex((v) => v.id === scene.current?.cadreur.vue?.id)
    regarder(l[(i + 1) % l.length])
  }
  const fermerVolet = () => useVolet.getState().ouvrir(null)
  const ouvrirLieux = (v: boolean) => {
    setLieux(v)
    if (!v) return
    setTouches(false)
    setOrdres(false)
    if (tel) fermerVolet()
  }
  // les écouteurs vivent aussi longtemps que la vue : ils lisent ici les gestes du moment
  const gestes = useRef({ vigie, rappeler, suivreAction, suivante, menace, lieux: () => {}, ordres: () => {}, visiterChantier: (_: BuildingId) => {}, fermer: () => false as boolean, agir, batirIci, choisirVue })
  gestes.current = { vigie, choisirVue, rappeler, suivreAction, suivante, menace, lieux: () => ouvrirLieux(!lieux), ordres: () => ouvrirOrdres(!ordres), visiterChantier, fermer: () => ordres && (setOrdres(false), true), agir, batirIci }
  // d'où que parte l'ordre (menu, touche R, fiche, dialogue), la caméra va voir les travaux
  useEffect(
    () =>
      useGame.subscribe((s, avant) => {
        if (s.buildings === avant.buildings || s.createdAt !== avant.createdAt || s.battle || s.tutoriel !== null || pause.current) return
        const b = BUILDING_IDS.find((b) => (s.buildings[b].targetLevel ?? 0) > s.buildings[b].level && avant.buildings[b].targetLevel === undefined && !avant.buildings[b].ruine)
        if (b) gestes.current.visiterChantier(b)
      }),
    [],
  )
  useEffect(() => {
    if (!rappel || !pret) return
    const id = setTimeout(() => setRappel(false), RAPPEL_MS)
    return () => clearTimeout(id)
  }, [rappel, mode, pret])
  useEffect(() => {
    if (!mot) return
    const id = setTimeout(() => setMot(''), 4500)
    return () => clearTimeout(id)
  }, [mot])
  // Zeus montre des lieux : la leçon se suit d'en haut, tous les noms affichés
  const lecon = useGame((s) => s.tutoriel !== null)
  useEffect(() => {
    if (!pret) return
    if (lecon) return changer('survol')
    // la partie s'ouvre en plein assaut : la vigie prendra son poste, ou l'a déjà pris
    const v = scene.current?.vigie
    if (v?.attend || v?.tient) return setMode(scene.current!.regard.mode)
    // la scène s'ouvre toujours du ciel : la quitter pour la carte 2D puis y revenir laissait
    // « Votre chef » allumé sans jamais redescendre. En plein assaut, on reste au-dessus.
    if (!aFaconner) changer(useGame.getState().battle || useGame.getState().mode === null || (tel && regardRetenu() === 'survol') ? 'survol' : 'pied')
  }, [pret, lecon]) // eslint-disable-line react-hooks/exhaustive-deps
  // et la caméra va d'elle-même au lieu dont il parle
  const vise = useGame((s) => (s.tutoriel === null ? undefined : BUILDING_IDS.find((b) => ETAPES[s.tutoriel!]?.cibles?.includes(`carte-${b}`))))
  useEffect(() => {
    const r = scene.current?.regard
    if (!pret || !lecon || !r) return
    if (vise) r.but = { ...r.but, x: LIEUX[vise].x, y: hauteur(LIEUX[vise].x, LIEUX[vise].z) + 1, z: LIEUX[vise].z, site: 0.42, dist: 42 }
    else r.recentrer()
  }, [pret, lecon, vise])
  /** d'où l'on venait en ouvrant le portrait : on y retourne */
  const venu = useRef<Mode>('pied')
  const faconner = (oui: boolean) => {
    if (oui) venu.current = aFaconner || mode === 'portrait' ? 'pied' : mode
    changer(oui ? 'portrait' : tel ? regardRetenu() : venu.current)
    setCreation(oui)
    if (scene.current && !oui) scene.current.essai = null
  }
  // le geste « retour » du téléphone défait le dernier pas : un panneau, puis la promenade
  useRetour(mode === 'pied' || mode === 'visite', () => choisirVue('survol'))
  useRetour(ordres, () => setOrdres(false))
  useRetour(lieux, () => setLieux(false))
  useRetour(touches, () => setTouches(false))
  useRetour(creation && !aFaconner, () => faconner(false))
  useEffect(() => {
    if (pret && aFaconner && !creation) faconner(true)
  }, [pret, aFaconner]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── souris, doigts, clavier ────────────────────────────────────────────────
  useEffect(() => {
    const c = toile.current!
    let dernier = -1e9
    const point = (e: MouseEvent): [number, number] => {
      const r = c.getBoundingClientRect()
      return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
    }
    const viser = (e: PointerEvent): BuildingId | null => scene.current?.viser(...point(e)) ?? null
    const mains = (doigts.current = new Doigts(
      c,
      () => scene.current?.regard,
      () => {
        if (scene.current?.regard.mode === 'visite') changer('survol')
        setRappel(false)
      },
    ))
    const bas = (e: PointerEvent) => {
      nomme.current = null
      mains.bas(e)
    }
    const bouge = (e: PointerEvent) => {
      const sc = scene.current
      if (!sc) return
      if (mains.bouge(e) || e.pointerType !== 'mouse') return
      sc.survol = sc.regard.mode === 'survol' ? viser(e) : null
      c.style.cursor = sc.survol ? 'pointer' : 'grab'
    }
    const haut = (e: PointerEvent) => {
      // un clic n'est un clic que si la main n'a pas bougé
      if (mains.haut(e)) toucher.current(e)
    }
    toucher.current = (e) => {
      const sc = scene.current
      if (!sc) return
      // toucher la cité referme d'abord le volet ouvert à côté
      const volet = useVolet.getState()
      if (telephone.current && volet.ouverte) return volet.ouvrir(null)
      if (telephone.current && gestes.current.fermer()) return
      // un combattant sous le doigt : on dit qui il est. Le pouce qui marche, lui, ne désigne personne
      const o = c.getBoundingClientRect()
      if (e.target === c && !parole.current && useGame.getState().battle && designe.current?.toucher(sc, e.clientX - o.left, e.clientY - o.top)) return
      designe.current?.fermer()
      if (sc.regard.mode === 'survol') {
        useGame.getState().select(nomme.current ?? viser(e))
      } else if (sc.regard.mode === 'pied') {
        if (parole.current) return clore()
        const d = sc.viserSol(...point(e))
        // un second clic au même endroit : on court
        const vite = performance.now() - dernier < 380
        dernier = performance.now()
        // de son poste, un doigt qui effleure l'image ne l'envoie pas courir : il en faut deux
        if (sc.regard.plan && !vite) return
        if (d) sc.regard.rendre()
        if (d) sc.regard.aller(d, vite || Math.hypot(d.x - sc.regard.px, d.z - sc.regard.pz) > LOIN)
      }
    }
    const molette = (e: WheelEvent) => {
      e.preventDefault()
      const sc = scene.current
      const r = sc?.regard
      if (!r) return
      if (r.mode === 'visite') changer('survol')
      r.zoomer(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0014), r.mode === 'survol' && !r.suivi ? sc.viserPlaine(...point(e)) : null)
    }
    const quitte = () => scene.current && (scene.current.survol = null)
    const double = (e: MouseEvent) => {
      const sc = scene.current
      if (sc?.regard.mode !== 'survol') return
      const b = sc.viser(...point(e))
      const p = b && b !== 'remparts' ? [LIEUX[b].x, LIEUX[b].z] : sc.viserPlaine(...point(e))
      sc.cadreur.lacher()
      if (p && Math.hypot(p[0], p[1]) < 80) sc.regard.allerVoir(p[0], p[1], Math.min(38, sc.regard.but.dist))
    }
    const menu = (e: Event) => e.preventDefault()
    const saisie = (e: KeyboardEvent) => e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
    const touche = (e: KeyboardEvent) => {
      const r = scene.current?.regard
      const s = useGame.getState()
      // une fenêtre du jeu est ouverte : le clavier est à elle
      if (!r || pause.current || r.mode === 'portrait' || saisie(e) || s.panel || s.popOuvert || e.ctrlKey || e.metaKey || e.altKey) return
      if (s.battle && !e.repeat) {
        const dieu = GOD_IDS[['Digit5', 'Digit6', 'Digit7', 'Digit8'].indexOf(e.code)]
        if (dieu) return s.benir(dieu)
        if (e.code === 'KeyV') return gestes.current.suivreAction()
        if (e.code === 'KeyB') return gestes.current.suivante()
        if (e.code === 'KeyF') return gestes.current.menace()
      }
      if (e.code === 'Escape' && gestes.current.fermer()) return
      if (e.code === 'KeyB' && !e.repeat && s.tutoriel === null) return gestes.current.ordres()
      if (e.code === 'KeyG' && !e.repeat) return gestes.current.lieux()
      if (r.mode === 'survol') {
        if (e.code === 'Escape') return scene.current!.cadreur.lacher()
        if (e.code === 'KeyC') {
          scene.current!.cadreur.lacher()
          return r.recentrer()
        }
        if (e.code.startsWith('Arrow') || e.code.startsWith('Page')) e.preventDefault()
        r.touches.add(e.code)
        return
      }
      if (r.mode !== 'pied') return
      if (e.code === 'Escape') return parole.current ? clore() : gestes.current.choisirVue('survol')
      if (parole.current) return
      if (e.code.startsWith('Arrow')) e.preventDefault()
      if (e.code === 'KeyE') return void (e.repeat || gestes.current.agir())
      if (e.code === 'KeyR') return void (e.repeat || gestes.current.batirIci())
      if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        return r.sauter()
      }
      r.touches.add(e.code)
    }
    const lache = (e: KeyboardEvent) => scene.current?.regard.touches.delete(e.code)
    const oublie = () => scene.current?.regard.touches.clear()
    c.addEventListener('pointerdown', bas)
    c.addEventListener('pointermove', bouge)
    c.addEventListener('pointerup', haut)
    c.addEventListener('pointercancel', haut)
    c.addEventListener('pointerleave', quitte)
    c.addEventListener('wheel', molette, { passive: false })
    c.addEventListener('dblclick', double)
    c.addEventListener('contextmenu', menu)
    window.addEventListener('keydown', touche)
    window.addEventListener('keyup', lache)
    window.addEventListener('blur', oublie)
    return () => {
      c.removeEventListener('pointerdown', bas)
      c.removeEventListener('pointermove', bouge)
      c.removeEventListener('pointerup', haut)
      c.removeEventListener('pointercancel', haut)
      c.removeEventListener('pointerleave', quitte)
      c.removeEventListener('wheel', molette)
      c.removeEventListener('dblclick', double)
      c.removeEventListener('contextmenu', menu)
      window.removeEventListener('keydown', touche)
      window.removeEventListener('keyup', lache)
      window.removeEventListener('blur', oublie)
    }
  }, [])

  /** l'heure, la finesse, les commandes : derrière « Plus » à l'ordinateur, dans le menu au téléphone */
  const reglages = (
    <>
      <select
        aria-label="Heure affichée"
        value={HEURES.findIndex((h) => h.v === heure)}
        onChange={(e) => {
          const v = HEURES[Number(e.target.value)].v
          setHeure(v)
          if (scene.current) scene.current.heure = v
        }}
      >
        {HEURES.map((h, i) => (
          <option key={h.nom} value={i}>
            {h.nom}
          </option>
        ))}
      </select>
      <select
        aria-label="Qualité de l’image"
        value={finesse}
        onChange={(e) => {
          const q = e.target.value as Qualite
          setFinesse(q)
          scene.current?.dosage.choisir(q)
        }}
      >
        <option value="auto">Image : auto, 60 images/s</option>
        <option value="belle">Image : belle, 30 images/s</option>
        <option value="maximale">Image : maximale</option>
        <option value="fine">Image : fine</option>
        <option value="sobre">Image : sobre</option>
      </select>
      <select
        aria-label="Jauges de vie des combattants"
        value={jauges}
        onChange={(e) => {
          const q = e.target.value as Montre
          setJauges(q)
          choisirJauges(q)
        }}
      >
        {(Object.keys(MONTRES) as Montre[]).map((q) => (
          <option key={q} value={q}>
            {MONTRES[q]}
          </option>
        ))}
      </select>
      <select
        aria-label="Vue pendant un assaut"
        value={poste}
        onChange={(e) => {
          const p = e.target.value as Poste
          choisirPoste(p)
          if (assaut && !lecon) p === 'ciel' ? changer('survol') : prendrePoste()
        }}
      >
        <option value="muraille">Pendant un assaut : sur la muraille</option>
        <option value="ciel">Pendant un assaut : vue du ciel</option>
      </select>
      {(plus || tel) && <Cadence scene={scene} />}
      {tel && <button onClick={() => { fermerVolet(); changer('visite') }}>Visite guidée</button>}
      {chef && (
        <button className="v3d-apparence" onClick={() => { setPlus(false); setOrdres(false); fermerVolet(); faconner(true) }} disabled={!pret}>
          Apparence
        </button>
      )}
      <button aria-expanded={touches} onClick={() => { setTouches(!touches); setLieux(false); setOrdres(false); setPlus(false); fermerVolet() }}>
        Commandes
      </button>
      <button className="v3d-carte" onClick={quitter}>
        <Picto id="carte" /> Carte 2D
      </button>
    </>
  )

  return (
    <div className="v3d" ref={boite}>
      <canvas ref={toile} role="img" aria-label="Vue 3D de la cité" />
      {BUILDING_IDS.map((b) => (
        <button key={b} ref={(el) => { etiquettes.current[b] = el }} className="v3d-nom" data-tuto={`carte-${b}`} style={{ display: 'none' }} onClick={() => useGame.getState().select(b)} onPointerDown={(e) => {
          if (e.pointerType === 'mouse' || !doigts.current) return
          nomme.current = b
          doigts.current.bas(e.nativeEvent)
        }} />
      ))}
      <button ref={appel} className="v3d-appel" style={{ display: 'none' }} onClick={agir}>
        <kbd>E</kbd>
        <span> </span>
      </button>
      <button ref={rapide} className="v3d-appel v3d-rapide" style={{ display: 'none' }} onClick={batirIci}>
        <kbd>R</kbd>
        <span> </span>
      </button>
      {ordres && !assaut && !creation && !lecon && (
        <Ordres
          fermer={() => setOrdres(false)}
          aller={(b) => {
            setOrdres(false)
            aller(devant(b))
          }}
        />
      )}
      {echange && (
        <section className="v3d-echange" aria-label={echange.nom}>
          <h3>{echange.nom}</h3>
          <p className="qui">{echange.sous}</p>
          <p aria-live="polite">{echange.texte}</p>
          <div>
            {echange.choix.map((c) => (
              <button key={c.id} onClick={() => repondre(c.id)}>
                {c.nom}
              </button>
            ))}
          </div>
        </section>
      )}
      {creation && chef && scene.current && (
        <CreationChef
          chef={chef}
          essayer={(a) => scene.current && (scene.current.essai = a)}
          cadrer={(d) => scene.current && (scene.current.regard.cadre = d)}
          fermer={() => faconner(false)}
          renoncer={aFaconner ? undefined : () => faconner(false)}
        />
      )}
      {auDoigt && !enPause && pret && !panne && mode === 'pied' && !creation && !echange && <Tactile regard={() => scene.current?.regard} debut={() => setRappel(false)} toucher={(e) => toucher.current(e.nativeEvent)} />}
      {!pret && !panne && <Attente mot="On taille la pierre…" boite={attente} />}
      {panne && (
        <div className="v3d-panne">
          <p>{panne.dit}</p>
          {panne.rouvrable && <button onClick={() => relance.forcer()}>Rouvrir la vue 3D</button>}
          <button onClick={quitter}>Revenir à la carte</button>
        </div>
      )}
      <div ref={flottants} />
      {!creation && pret && !panne && (
        <>
          <Plan scene={scene} mode={mode} aller={aller} ouvert={lieux} ouvrir={ouvrirLieux} changer={tel ? choisirVue : undefined} ordonner={tel && !assaut && !lecon ? () => ouvrirOrdres(!ordres) : undefined} />
          <SuiviBataille scene={scene} mode={mode} filme={filme} regarder={regarder} rejoindre={rejoindre} suivre={suivreAction} tel={tel} />
          {tel && mode === 'survol' && (
            <button
              className="tel-tour"
              aria-label="Tourner la vue : tenir appuyé"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                scene.current?.regard.touches.add('KeyE')
              }}
              onPointerUp={() => scene.current?.regard.touches.delete('KeyE')}
              onPointerCancel={() => scene.current?.regard.touches.delete('KeyE')}
              onContextMenu={(e) => e.preventDefault()}
            >
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M19 12a7 7 0 1 1-2.2-5.1M17 3v4.4h-4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </>
      )}
      <div className={`v3d-noir${noir ? ' tire' : ''}`} aria-hidden="true" />
      <p className="v3d-mot" role="status" hidden={!mot}>{mot}</p>
      {touches && !creation && (
        <section className="v3d-touches" aria-label="Commandes">
          <dl>
            {[...aides[mode === 'portrait' ? 'pied' : mode], ...(assaut ? aides.assaut : [])].map(([t, d]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
          <button onClick={() => { setTouches(false); window.dispatchEvent(new Event(OUVRIR_COMPTEUR)) }}>
            Fluidité <kbd>I</kbd>
          </button>
        </section>
      )}
      {tel ? (
        <>
          {rappel && pret && !assaut && !touches && !echange && !creation && mode !== 'visite' && (
            <p className={`tel-geste${mode === 'pied' ? ' chef' : ''}`} role="status">
              {mode === 'pied' ? 'Pouce gauche : marcher. Pouce droit : regarder.' : 'Un doigt déplace. Deux doigts approchent et tournent.'}
            </p>
          )}
          {prise && createPortal(reglages, prise)}
        </>
      ) : (
        <div className={`v3d-barre${assaut ? ' assaut' : ''}`} hidden={creation}>
          {rappel && !touches && !echange && <p className="v3d-aide">{auDoigt && mode !== 'visite' ? (mode === 'pied' ? 'Pouce gauche : marcher, plus loin pour courir. Glisser ailleurs : regarder' : 'Glisser pour tourner, deux doigts pour se déplacer, pincer pour approcher') : MODES.find((m) => m.id === mode)?.aide}</p>}
          <div className="v3d-groupe" role="group" aria-label="Caméra">
            {MODES.map((m) => (
              <button key={m.id} aria-pressed={mode === m.id} onClick={() => choisirVue(m.id)}>
                {m.nom}
              </button>
            ))}
          </div>
          {!assaut && !lecon && (
            <button className="principal" aria-expanded={ordres} onClick={() => ouvrirOrdres(!ordres)} disabled={!pret}>
              Ordres <kbd>B</kbd>
            </button>
          )}
          <button className="v3d-suite" aria-expanded={plus} onClick={() => setPlus(!plus)}>
            Plus
          </button>
          <div className={`v3d-plus${plus ? ' ouvert' : ''}`}>{reglages}</div>
        </div>
      )}
    </div>
  )
}
