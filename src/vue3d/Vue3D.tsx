import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { BUILDING_IDS, BUILDINGS, GOD_IDS, SECTEURS } from '../game/data'
import { postesPourvus, postesTotal, useGame } from '../game/store'
import { ETAPES } from '../game/tutoriel'
import type { BuildingId } from '../game/types'
import { useTelephone, useVolet } from '../components/ui/feuille'
import { Picto } from '../components/ui/Picto'
import { CreationChef } from './CreationChef'
import { aborder, famille, invite, nouvelles, placeLibre, rapport, vivant, LIEU_DIT, type Cible, type Echange, type Geste } from './paroles'
import { Doigts, regardRetenu, retenirRegard } from './doigts'
import { Marques } from './marques'
import { Plan } from './Plan'
import type { But, Mode } from './regard'
import { Scene3D } from './scene'
import { etatPan, posteDe, vuesDe, type Destination, type Vue } from './suivi'
import { SuiviBataille, type Filme } from './SuiviBataille'
import { ECHELONS, qualiteChoisie, type Qualite } from './dosage'
import { empiler } from './etiquettes'
import { Tactile } from './Tactile'
import { hauteur, LIEUX, R_MUR } from './terrain'
import './vue3d.css'

const MODES: { id: Mode; nom: string; aide: string }[] = [
  { id: 'pied', nom: 'Votre chef', aide: 'Un clic ou ZQSD pour marcher, glisser pour regarder, E pour agir' },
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
  pied: [['Z Q S D', 'marcher'], ['Clic, toucher', 'aller là, deux fois : en courant'], ['Glisser, ← →', 'regarder autour'], ['Maj', 'courir'], ['Espace', 'sauter'], ['E', 'parler, entrer, monter'], ['Molette, pincer', 'reculer la caméra'], ['G', 'se rendre à un lieu'], ['Échap', 'vue du ciel']],
  survol: [['Glisser', 'tourner'], ['Z Q S D, flèches', 'se déplacer'], ['Clic droit, 2 doigts', 'déplacer'], ['A E', 'pivoter'], ['Molette, pincer, + −', 'approcher, reculer'], ['Double-clic', 'aller à cet endroit'], ['G', 'aller voir un lieu'], ['C', 'recentrer la cité']],
  visite: [['Glisser', 'reprendre la caméra']],
  assaut: [['V', 'suivre l’action'], ['B', 'point de vue suivant'], ['F', 'rejoindre le front le plus menacé'], ['5 6 7 8', 'Zeus, Poséidon, Athéna, Arès']],
}
/** au doigt, pas de clavier : seulement les gestes */
const GESTES: typeof TOUCHES = {
  pied: [['Pouce gauche', 'marcher ; au-delà du cercle : courir'], ['Toucher le sol', 'aller là, deux fois : en courant'], ['Pouce droit', 'regarder autour'], ['Pincer', 'reculer la caméra']],
  survol: [['Un doigt', 'déplacer la cité'], ['Pincer', 'approcher, reculer'], ['Tourner à deux doigts', 'pivoter'], ['Glisser à deux doigts', 'pencher, tourner'], ['Toucher un édifice', 'l’ouvrir'], ['Toucher deux fois', 'aller à cet endroit']],
  visite: [['Glisser', 'reprendre la caméra']],
  assaut: [],
}
const RAPPEL_MS = 7000

/** ce que la carte graphique tient en ce moment : de quoi choisir sa qualité en connaissance */
function Cadence({ scene }: { scene: RefObject<Scene3D | null> }) {
  const [dit, setDit] = useState('…')
  useEffect(() => {
    const lire = () => {
      const s = scene.current
      if (s) setDit(`${Math.round(1000 / s.dosage.duree)} images/s, ${s.m.taille[0]} × ${s.m.taille[1]}, finesse ${ECHELONS.length - s.dosage.echelon}/${ECHELONS.length}`)
    }
    lire()
    const id = setInterval(lire, 1000)
    return () => clearInterval(id)
  }, [scene])
  return <p className="v3d-cadence">{dit}</p>
}

/** la cité en relief : même partie, mêmes clics, un autre regard */
export default function Vue3D({ quitter, enPause }: { quitter: () => void; enPause: boolean }) {
  const boite = useRef<HTMLDivElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  const etiquettes = useRef<Partial<Record<BuildingId, HTMLButtonElement | null>>>({})
  const pans = useRef<(HTMLDivElement | null)[]>([])
  const scene = useRef<Scene3D | null>(null)
  const appel = useRef<HTMLButtonElement>(null)
  const [echange, setEchange] = useState<(Echange & { cible: Cible }) | null>(null)
  const parole = useRef(echange)
  parole.current = echange
  const chef = useGame((s) => s.dynastie.chef)
  const [creation, setCreation] = useState(false)
  // au premier règne, et à chaque succession, le joueur donne un visage à son chef
  const aFaconner = useGame((s) => s.mode !== null && s.tutoriel === null && s.battle === null && !(s.campagne && !s.campagne.prologueVu) && s.dynastie.chef !== null && !s.dynastie.chef.faconne)
  const pause = useRef(enPause)
  pause.current = enPause
  const [mode, setMode] = useState<Mode>('pied')
  const [heure, setHeure] = useState<number | null>(null)
  const [pret, setPret] = useState(false)
  const flottants = useRef<HTMLDivElement>(null)
  const marques = useRef<Marques | null>(null)
  const [filme, setFilme] = useState<Filme>({ id: null, seul: false, dit: '' })
  const [lieux, setLieux] = useState(false)
  const [touches, setTouches] = useState(false)
  const [plus, setPlus] = useState(false)
  const [finesse, setFinesse] = useState<Qualite>(qualiteChoisie)
  const [rappel, setRappel] = useState(true)
  const [noir, setNoir] = useState(false)
  const [mot, setMot] = useState('')
  const auDoigt = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const aides = auDoigt ? GESTES : TOUCHES
  const tel = useTelephone()
  const telephone = useRef(tel)
  telephone.current = tel
  const prise = useVolet((v) => v.prise)
  const doigts = useRef<Doigts | null>(null)
  /** le nom touché au téléphone : la toile prend le geste, au cas où l'on ferait glisser */
  const nomme = useRef<BuildingId | null>(null)
  const assaut = useGame((s) => s.battle !== null)
  const [panne, setPanne] = useState<string | null>(null)

  useEffect(() => {
    const c = toile.current!
    let sc: Scene3D
    try {
      sc = new Scene3D(c)
    } catch (e) {
      console.warn('Vue 3D indisponible :', e)
      setPanne('Ce navigateur ne sait pas afficher la vue 3D (WebGL 2 requis). La carte, elle, marche partout.')
      return
    }
    scene.current = sc
    marques.current = new Marques(flottants.current!, (id) => gestes.current.rappeler(id))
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
    const boucle = (ms: number) => {
      id = requestAnimationFrame(boucle)
      const b = boite.current
      if (pause.current || !b || !b.clientWidth) return
      try {
        sc.image(ms, b.clientWidth, b.clientHeight)
      } catch (e) {
        console.warn('Vue 3D interrompue :', e)
        cancelAnimationFrame(id)
        setPanne('La vue 3D n’a pas pu démarrer sur cette carte graphique. La carte, elle, marche partout.')
        return
      }
      if (!sc.pret) return
      setPret(true)
      nommer(sc, b)
      marques.current?.image(sc, useGame.getState(), b.clientWidth, b.clientHeight)
      const c = sc.cadreur
      const id_ = c.vue?.id ?? null
      setFilme((f) => (f.id === id_ && f.seul === c.seul && f.dit === c.dit ? f : { id: id_, seul: c.seul, dit: c.dit }))
    }
    id = requestAnimationFrame(boucle)
    const perdu = (e: Event) => {
      e.preventDefault()
      cancelAnimationFrame(id)
      setPanne('La carte graphique a repris la main. Revenez à la carte, puis rouvrez la vue 3D.')
    }
    c.addEventListener('webglcontextlost', perdu)
    return () => {
      cancelAnimationFrame(id)
      c.removeEventListener('webglcontextlost', perdu)
      sc.m.detruire()
      marques.current?.detruire()
      scene.current = null
    }
  }, [])

  /** pose les étiquettes au-dessus des domaines, sans passer par React */
  function nommer(sc: Scene3D, b: HTMLDivElement) {
    const s = useGame.getState()
    const petit = Math.min(b.clientWidth, b.clientHeight) < 500
    if (image.current++ % 24 === 0) {
      // les panneaux du jeu mordent sur l'image : le sujet se tient dans ce qui reste
      const w = b.clientWidth
      const cote = (q: string, droite: boolean) => {
        const r = b.parentElement?.querySelector(q)?.getBoundingClientRect()
        if (!r || !r.width || r.height < 60) return 0
        const o = b.getBoundingClientRect()
        return droite ? o.right - r.left : r.right - o.left
      }
      // et la leçon : Zeus parle à droite de ce qu'il montre
      const parle = telephone.current && s.tutoriel !== null && !!ETAPES[s.tutoriel]?.cibles?.some((c) => c.startsWith('carte-'))
      sc.regard.marges = parle ? [0, 0.42] : w < 760 ? [0, 0] : [Math.max(cote(':scope > .missions', false), cote(':scope > .bandeau.assaut', false)) / w, cote(':scope > .panneau', true) / w].map((v) => Math.min(0.42, Math.max(0, v))) as [number, number]
    }
    // l'invite flotte au-dessus de ce qu'on peut toucher ; en survol, au-dessus de l'habitant pointé
    const el = appel.current
    if (el) {
      const pied = sc.regard.mode === 'pied' && !sc.regard.enVol
      const c: Cible | null = parole.current ? null : pied ? sc.proche : null
      const g = c?.genre === 'habitant' ? sc.gens.get(c.id) : c?.genre === 'soldat' ? sc.soldats.get(c.id)?.p : undefined
      const [x, y, , w] = g ? sc.projeter([g[0], g[1] + 1.5, g[2]]) : [0, -0.42, 0, 1]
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
      }
    }
    // la structure de chaque pan assailli : on doit voir où le mur va céder
    pans.current.forEach((el, i) => {
      if (!el) return
      const q = s.battle?.secteurs[i]
      const [x, y, , w] = q ? sc.projeter([Math.cos(q.angle) * R_MUR, 9, Math.sin(q.angle) * R_MUR]) : [9, 9, 0, -1]
      // sous le bandeau, l'étiquette ferait doublon avec lui
      if (!q || w <= 0 || Math.abs(x) > 1 || y < -1 || (0.5 - y * 0.5) * b.clientHeight < 145) {
        el.style.display = 'none'
        return
      }
      const e = etatPan(q)
      const texte = `${q.nom} : ${e.mot}`
      if (el.textContent !== texte) el.textContent = texte
      el.style.display = ''
      el.style.setProperty('--part', `${e.part * 100}%`)
      el.classList.toggle('faible', e.alerte > 0)
      // près du bord, l'étiquette se retient dans l'image au lieu d'être coupée
      const demi = Math.min(texte.length * 4.1 + 14, b.clientWidth / 2)
      const px = Math.min(b.clientWidth - demi, Math.max(demi, (x * 0.5 + 0.5) * b.clientWidth))
      el.style.transform = `translate(-50%,-100%) translate(${px.toFixed(1)}px,${((0.5 - y * 0.5) * b.clientHeight).toFixed(1)}px)`
    })
    const poses: [number, number, number][] = []
    for (const k of BUILDING_IDS) {
      const el = etiquettes.current[k]
      if (!el) continue
      const e = s.buildings[k]
      const chantier = e.targetLevel !== undefined
      const manque = e.level > 0 ? postesTotal(s, k) - postesPourvus(s, k) : 0
      const vu = sc.regard.mode === 'survol' && !s.battle && (s.tutoriel !== null || e.level === 0 || chantier || manque > 0 || sc.survol === k || s.selected === k)
      const l = LIEUX[k]
      const [x, y, , w] = sc.projeter([l.x, hauteur(l.x, l.z) + (e.level === 0 && !chantier ? 1.8 : l.h + 1.2), l.z])
      const [mg, md] = sc.regard.marges
      const px = (x * 0.5 + 0.5) * b.clientWidth
      if (!vu || w <= 0 || px < mg * b.clientWidth - 40 || px > (1 - md) * b.clientWidth + 40 || Math.abs(y) > 1.02) {
        el.style.display = 'none'
        continue
      }
      const nom = BUILDINGS[k].nom
      // au téléphone, le trait pointillé dit déjà « à bâtir » et l'orangé « il manque du monde »
      const texte = petit && !chantier && s.tutoriel === null && (e.level === 0 || manque > 0) ? (manque > 0 ? `${nom} · ${manque}` : nom) : chantier ? `${nom} : chantier niv. ${e.targetLevel}` : e.level === 0 ? `Bâtir : ${nom}` : manque > 0 ? `${nom} : ${manque} poste${manque > 1 ? 's' : ''} libre${manque > 1 ? 's' : ''}` : `${nom}, niveau ${e.level}/4`
      if (el.textContent !== texte) el.textContent = texte
      const montre = s.tutoriel !== null && !!ETAPES[s.tutoriel]?.cibles?.includes(`carte-${k}`)
      el.className = `v3d-nom${montre ? ' montre' : ''}${e.level === 0 ? ' libre' : manque > 0 && !chantier ? ' manque' : ''}`
      el.style.display = ''
      el.style.opacity = String(Scene3D.fondu(w))
      // un nom ne sort pas de l'image ni ne glisse sous un panneau : sept pixels par lettre, à peu près
      const demi = montre ? 0 : texte.length * 3.6 + 12
      const bx = Math.min((1 - md) * b.clientWidth - demi, Math.max(mg * b.clientWidth + demi, px))
      // deux noms au même endroit : le second se pose au-dessus du premier
      let by = (0.5 - y * 0.5) * b.clientHeight
      if (!montre) {
        by = empiler(poses, bx, by, demi, petit ? 38 : 28)
        poses.push([bx, by, demi])
      }
      el.style.transform = `translate(-50%,-100%) translate(${bx.toFixed(1)}px,${by.toFixed(1)}px)`
    }
  }

  const clore = () => {
    const sc = scene.current
    if (sc) {
      sc.parle = null
      sc.regard.occupe = false
    }
    setEchange(null)
  }
  const montrer = (cible: Cible, texte?: string) => {
    const sc = scene.current
    const e = sc && aborder(useGame.getState(), cible)
    if (!sc || !e) return clore()
    sc.parle = cible.genre === 'habitant' || cible.genre === 'soldat' ? cible.id : null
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
    if (c.genre === 'escalier' || c.genre === 'descente') sc.gravir(c)
    else montrer(c)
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
      // les gens du métier d'abord, puis qui veut
      const libres = jeu.villageois.filter((x) => x.poste === null).sort((x, y) => Number(y.metier === c.id) - Number(x.metier === c.id))
      const noms: string[] = []
      for (const x of libres) {
        if (!placeLibre(useGame.getState(), c.id)) break
        jeu.affecter(x.id, c.id)
        noms.push(x.nom)
      }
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
    sc?.regard.changer(m)
    // du ciel, l'assaut se filme tout seul jusqu'au premier geste
    if (m === 'survol' && useGame.getState().battle) sc?.cadreur.suivre()
    setMode(m)
    setRappel(true)
    setLieux(false)
    setPlus(false)
    if (m !== 'survol') useGame.getState().select(null)
  }
  const image = useRef(0)
  const toucher = useRef<(e: PointerEvent) => void>(() => {})
  /** se rendre quelque part : à pied le chef y va, du ciel la caméra y vole */
  const aller = (d: Destination, plan = false) => {
    const sc = scene.current
    if (!sc) return
    setLieux(false)
    clore()
    if (sc.regard.mode === 'pied') sc.regard.aller(d, true, true)
    else {
      if (sc.regard.mode !== 'survol') changer('survol')
      sc.cadreur.lacher()
      const l = d.vers && !d.ronde ? d.vers : [d.x, d.z]
      sc.regard.allerVoir(l[0], l[1], plan ? Math.min(55, sc.regard.but.dist) : 40)
    }
  }
  const regarder = (v: Vue) => {
    const sc = scene.current
    if (!sc) return
    if (sc.regard.mode !== 'survol') changer('survol')
    sc.cadreur.choisir(v)
  }
  // au téléphone, le volet couvre la droite : le bâtiment choisi vient se placer à côté
  const choisi = useGame((s) => s.selected)
  useEffect(() => {
    const r = scene.current?.regard
    if (!tel || !r || r.mode !== 'survol' || !choisi || choisi === 'remparts' || useGame.getState().tutoriel !== null) return
    r.allerVoir(LIEUX[choisi].x, LIEUX[choisi].z, Math.min(48, r.but.dist))
  }, [choisi, tel])
  const suivreAction = () => {
    const sc = scene.current
    if (!sc || !useGame.getState().battle) return
    if (sc.regard.mode === 'survol' && sc.cadreur.seul) return sc.cadreur.lacher()
    if (sc.regard.mode !== 'survol') changer('survol')
    sc.cadreur.suivre()
  }
  const rejoindre = (i: number) => {
    const sc = scene.current
    const s = useGame.getState()
    if (!sc || !s.battle) return
    if (sc.regard.mode !== 'pied') changer('pied')
    clore()
    sc.regard.aller(posteDe(s.battle, i, s.buildings.remparts.level > 0), true, true)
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
  /** la bascule du téléphone : ce choix-là se retient */
  const basculer = (m: Mode) => {
    retenirRegard(m)
    fermerVolet()
    changer(m)
  }
  const fermerVolet = () => useVolet.getState().ouvrir(null)
  const ouvrirLieux = (v: boolean) => {
    setLieux(v)
    if (v) setTouches(false)
    if (v && tel) fermerVolet()
  }
  // les écouteurs vivent aussi longtemps que la vue : ils lisent ici les gestes du moment
  const gestes = useRef({ rappeler, suivreAction, suivante, menace, lieux: () => {} })
  gestes.current = { rappeler, suivreAction, suivante, menace, lieux: () => ouvrirLieux(!lieux) }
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
  const faconner = (oui: boolean) => {
    changer(oui ? 'portrait' : tel ? regardRetenu() : 'pied')
    setCreation(oui)
    if (scene.current && !oui) scene.current.essai = null
  }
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
      if (sc.regard.mode === 'survol') {
        useGame.getState().select(nomme.current ?? viser(e))
      } else if (sc.regard.mode === 'pied') {
        if (parole.current) return clore()
        const d = sc.viserSol(...point(e))
        // un second clic au même endroit : on court
        const vite = performance.now() - dernier < 380
        dernier = performance.now()
        if (d) sc.regard.aller(d, vite)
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
      if (e.code === 'Escape') return parole.current ? clore() : changer('survol')
      if (parole.current) return
      if (e.code.startsWith('Arrow')) e.preventDefault()
      if (e.code === 'KeyE') return void (e.repeat || agir())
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
        <option value="auto">Image : auto</option>
        <option value="maximale">Image : maximale</option>
        <option value="fine">Image : fine</option>
        <option value="sobre">Image : sobre</option>
      </select>
      {(plus || tel) && <Cadence scene={scene} />}
      {tel && <button onClick={() => { fermerVolet(); changer('visite') }}>Visite guidée</button>}
      {chef && (
        <button className="v3d-apparence" onClick={() => { setPlus(false); fermerVolet(); faconner(true) }} disabled={!pret}>
          Apparence
        </button>
      )}
      <button aria-expanded={touches} onClick={() => { setTouches(!touches); setLieux(false); setPlus(false); fermerVolet() }}>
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
      {SECTEURS.map((q, i) => (
        <div key={q.id} ref={(el) => { pans.current[i] = el }} className="v3d-pan" style={{ display: 'none' }} />
      ))}
      <button ref={appel} className="v3d-appel" style={{ display: 'none' }} onClick={agir}>
        <kbd>E</kbd>
        <span> </span>
      </button>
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
        />
      )}
      {auDoigt && !enPause && pret && !panne && mode === 'pied' && !creation && !echange && <Tactile regard={() => scene.current?.regard} debut={() => setRappel(false)} toucher={(e) => toucher.current(e.nativeEvent)} />}
      {!pret && !panne && <div className="v3d-attente">On taille la pierre…</div>}
      {panne && (
        <div className="v3d-panne">
          <p>{panne}</p>
          <button onClick={quitter}>Revenir à la carte</button>
        </div>
      )}
      <div ref={flottants} />
      {!creation && pret && !panne && (
        <>
          <Plan scene={scene} mode={mode} aller={aller} ouvert={lieux} ouvrir={ouvrirLieux} changer={tel ? basculer : undefined} />
          <SuiviBataille mode={mode} filme={filme} regarder={regarder} rejoindre={rejoindre} suivre={suivreAction} tel={tel} />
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
        </section>
      )}
      {tel ? (
        <>
          {rappel && pret && !assaut && !touches && !echange && !creation && mode !== 'visite' && (
            <p className="tel-geste" role="status">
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
              <button key={m.id} aria-pressed={mode === m.id} onClick={() => changer(m.id)}>
                {m.nom}
              </button>
            ))}
          </div>
          <button className="v3d-suite" aria-expanded={plus} onClick={() => setPlus(!plus)}>
            Plus
          </button>
          <div className={`v3d-plus${plus ? ' ouvert' : ''}`}>{reglages}</div>
        </div>
      )}
    </div>
  )
}
