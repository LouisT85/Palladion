import { useEffect, useRef, useState } from 'react'
import { BUILDING_IDS, BUILDINGS, SECTEURS } from '../game/data'
import { postesPourvus, postesTotal, useGame } from '../game/store'
import { ETAPES } from '../game/tutoriel'
import type { BuildingId } from '../game/types'
import { Picto } from '../components/ui/Picto'
import { CreationChef } from './CreationChef'
import { aborder, famille, invite, nouvelles, placeLibre, rapport, vivant, LIEU_DIT, type Cible, type Echange, type Geste } from './paroles'
import type { Mode } from './regard'
import { Scene3D } from './scene'
import { hauteur, LIEUX, R_MUR } from './terrain'
import './vue3d.css'

const MODES: { id: Mode; nom: string; aide: string }[] = [
  { id: 'pied', nom: 'Votre chef', aide: 'ZQSD ou clic : marcher · Maj : courir · Espace : sauter · E : agir · molette : reculer' },
  { id: 'survol', nom: 'Vue du ciel', aide: 'Glisser : tourner · clic droit ou Maj : déplacer · molette : approcher' },
  { id: 'visite', nom: 'Visite', aide: 'La caméra se promène seule. Un glissement rend la main.' },
]
const HEURES: { nom: string; v: number | null }[] = [
  { nom: 'Heure du jeu', v: null },
  { nom: 'Aube', v: 0.045 },
  { nom: 'Midi', v: 0.3 },
  { nom: 'Soir', v: 0.595 },
  { nom: 'Nuit', v: 0.84 },
]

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
      scene.current = null
    }
  }, [])

  /** pose les étiquettes au-dessus des domaines, sans passer par React */
  function nommer(sc: Scene3D, b: HTMLDivElement) {
    const s = useGame.getState()
    // l'invite flotte au-dessus de ce qu'on peut toucher ; en survol, au-dessus de l'habitant pointé
    const el = appel.current
    if (el) {
      const pied = sc.regard.mode === 'pied'
      const c: Cible | null = parole.current ? null : pied ? sc.proche : null
      const g = c?.genre === 'habitant' ? sc.gens.get(c.id) : c?.genre === 'soldat' ? sc.soldats.get(c.id)?.p : undefined
      const [x, y, , w] = g ? sc.projeter([g[0], g[1] + 1.5, g[2]]) : [0, -0.42, 0, 1]
      if (!c || w <= 0) el.style.display = 'none'
      else {
        const texte = invite(s, c)
        if (el.lastChild!.textContent !== texte) el.lastChild!.textContent = texte
        el.style.display = ''
        const bx = Math.max(-0.85, Math.min(0.85, x))
        const by = Math.max(-0.6, Math.min(0.8, y))
        el.style.transform = `translate(-50%,-100%) translate(${((bx * 0.5 + 0.5) * b.clientWidth).toFixed(1)}px,${((0.5 - by * 0.5) * b.clientHeight).toFixed(1)}px)`
      }
    }
    // la structure de chaque pan assailli : on doit voir où le mur va céder
    pans.current.forEach((el, i) => {
      if (!el) return
      const q = s.battle?.secteurs[i]
      const [x, y, , w] = q ? sc.projeter([Math.cos(q.angle) * R_MUR, 9, Math.sin(q.angle) * R_MUR]) : [9, 9, 0, -1]
      if (!q || w <= 0 || Math.abs(x) > 1 || Math.abs(y) > 1) {
        el.style.display = 'none'
        return
      }
      const texte = q.breche ? `${q.nom} : brèche !` : `${q.nom} ${Math.max(0, Math.round(q.hp))} / ${Math.round(q.max)}`
      if (el.textContent !== texte) el.textContent = texte
      el.style.display = ''
      el.style.setProperty('--part', `${q.breche ? 0 : Math.max(0, (q.hp / q.max) * 100)}%`)
      el.classList.toggle('faible', q.breche || q.hp < q.max * 0.35)
      el.style.transform = `translate(-50%,-100%) translate(${((x * 0.5 + 0.5) * b.clientWidth).toFixed(1)}px,${((0.5 - y * 0.5) * b.clientHeight).toFixed(1)}px)`
    })
    for (const k of BUILDING_IDS) {
      const el = etiquettes.current[k]
      if (!el) continue
      const e = s.buildings[k]
      const chantier = e.targetLevel !== undefined
      const manque = e.level > 0 ? postesTotal(s, k) - postesPourvus(s, k) : 0
      const vu = sc.regard.mode === 'survol' && !s.battle && (s.tutoriel !== null || e.level === 0 || chantier || manque > 0 || sc.survol === k || s.selected === k)
      const l = LIEUX[k]
      const [x, y, , w] = sc.projeter([l.x, hauteur(l.x, l.z) + (e.level === 0 && !chantier ? 1.8 : l.h + 1.2), l.z])
      if (!vu || w <= 0 || Math.abs(x) > 1.05 || Math.abs(y) > 1.05) {
        el.style.display = 'none'
        continue
      }
      const nom = BUILDINGS[k].nom
      const texte = chantier ? `${nom} : chantier niv. ${e.targetLevel}` : e.level === 0 ? `Bâtir : ${nom}` : manque > 0 ? `${nom} : ${manque} poste${manque > 1 ? 's' : ''} libre${manque > 1 ? 's' : ''}` : `${nom}, niveau ${e.level}/4`
      if (el.textContent !== texte) el.textContent = texte
      const montre = s.tutoriel !== null && !!ETAPES[s.tutoriel]?.cibles?.includes(`carte-${k}`)
      el.className = `v3d-nom${montre ? ' montre' : ''}${e.level === 0 ? ' libre' : manque > 0 && !chantier ? ' manque' : ''}`
      el.style.display = ''
      el.style.opacity = String(Scene3D.fondu(w))
      el.style.transform = `translate(-50%,-100%) translate(${((x * 0.5 + 0.5) * b.clientWidth).toFixed(1)}px,${((0.5 - y * 0.5) * b.clientHeight).toFixed(1)}px)`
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
    sc?.regard.changer(m)
    setMode(m)
    if (m !== 'survol') useGame.getState().select(null)
  }
  // Zeus montre des lieux : la leçon se suit d'en haut, tous les noms affichés
  const lecon = useGame((s) => s.tutoriel !== null)
  useEffect(() => {
    if (pret && lecon) changer('survol')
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
    changer(oui ? 'portrait' : 'pied')
    setCreation(oui)
    if (scene.current && !oui) scene.current.essai = null
  }
  useEffect(() => {
    if (pret && aFaconner && !creation) faconner(true)
  }, [pret, aFaconner]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── souris, doigts, clavier ────────────────────────────────────────────────
  useEffect(() => {
    const c = toile.current!
    const doigts = new Map<number, { x: number; y: number }>()
    let trajet = 0
    let ecart = 0
    const viser = (e: PointerEvent): BuildingId | null => {
      const r = c.getBoundingClientRect()
      return scene.current?.viser(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2) ?? null
    }
    const bas = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (doigts.size === 1) trajet = 0
      ecart = 0
    }
    const bouge = (e: PointerEvent) => {
      const sc = scene.current
      if (!sc) return
      const d = doigts.get(e.pointerId)
      if (!d) {
        sc.survol = sc.regard.mode === 'survol' ? viser(e) : null
        c.style.cursor = sc.survol ? 'pointer' : 'grab'
        return
      }
      const dx = e.clientX - d.x
      const dy = e.clientY - d.y
      d.x = e.clientX
      d.y = e.clientY
      trajet += Math.abs(dx) + Math.abs(dy)
      if (trajet < 5) return
      if (sc.regard.mode === 'visite') changer('survol')
      if (doigts.size === 2) {
        const [a, b] = [...doigts.values()]
        const n = Math.hypot(a.x - b.x, a.y - b.y)
        if (ecart) sc.regard.zoomer(ecart / n)
        ecart = n
        sc.regard.glisser(dx / 2, dy / 2)
      } else if (sc.regard.mode === 'survol' && (e.buttons & 6 || e.shiftKey)) sc.regard.glisser(dx, dy)
      else sc.regard.tourner(dx, dy)
    }
    const haut = (e: PointerEvent) => {
      const seul = doigts.size === 1
      doigts.delete(e.pointerId)
      ecart = 0
      // un clic n'est un clic que si la main n'a pas bougé
      const sc = scene.current
      if (e.type !== 'pointerup' || !seul || trajet >= 5 || e.button !== 0 || !sc) return
      if (sc.regard.mode === 'survol') {
        useGame.getState().select(viser(e))
      } else if (sc.regard.mode === 'pied') {
        if (parole.current) return clore()
        const r = c.getBoundingClientRect()
        sc.regard.but2 = sc.viserSol(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
      }
    }
    const molette = (e: WheelEvent) => {
      e.preventDefault()
      const r = scene.current?.regard
      if (!r) return
      if (r.mode === 'visite') changer('survol')
      r.zoomer(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0014))
    }
    const quitte = () => scene.current && (scene.current.survol = null)
    const double = () => scene.current?.regard.mode === 'survol' && scene.current.regard.recentrer()
    const menu = (e: Event) => e.preventDefault()
    const saisie = (e: KeyboardEvent) => e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
    const touche = (e: KeyboardEvent) => {
      const r = scene.current?.regard
      const s = useGame.getState()
      // une fenêtre du jeu est ouverte : le clavier est à elle
      if (!r || r.mode !== 'pied' || saisie(e) || s.panel || s.popOuvert || e.ctrlKey || e.metaKey || e.altKey) return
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

  return (
    <div className="v3d" ref={boite}>
      <canvas ref={toile} role="img" aria-label="Vue 3D de la cité" />
      {BUILDING_IDS.map((b) => (
        <button key={b} ref={(el) => { etiquettes.current[b] = el }} className="v3d-nom" data-tuto={`carte-${b}`} style={{ display: 'none' }} onClick={() => useGame.getState().select(b)} />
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
      {!pret && !panne && <div className="v3d-attente">On taille la pierre…</div>}
      {panne && (
        <div className="v3d-panne">
          <p>{panne}</p>
          <button onClick={quitter}>Revenir à la carte</button>
        </div>
      )}
      <div className="v3d-barre" hidden={creation}>
        <p className="v3d-aide">{MODES.find((m) => m.id === mode)?.aide}</p>
        <div className="v3d-groupe" role="group" aria-label="Caméra">
          {MODES.map((m) => (
            <button key={m.id} aria-pressed={mode === m.id} onClick={() => changer(m.id)}>
              {m.nom}
            </button>
          ))}
        </div>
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
        {chef && (
          <button onClick={() => faconner(true)} disabled={!pret}>
            Apparence
          </button>
        )}
        <button className="v3d-carte" onClick={quitter}>
          <Picto id="carte" /> Carte 2D
        </button>
      </div>
    </div>
  )
}
