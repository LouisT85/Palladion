import { useEffect, useRef, useState } from 'react'
import { VILLAGES_PAR_ID } from '../../game/expeditions'
import { useGame } from '../../game/store'
import { Picto } from '../../components/ui/Picto'
import { hauteurPiece } from './decor'
import { useRetour, useTelephone } from '../../components/ui/feuille'
import { Doigts, raidRetenu, retenirRaid } from '../doigts'
import { Tactile } from '../Tactile'
import { contexte, journal } from '../fluidite'
import { Attente } from '../Attente'
import { crier } from './crier'
import { attendre } from '../ouverture'
import { SceneExpedition } from './scene'
import '../vue3d.css'

const AIDES = {
  pied: 'ZQSD ou clic : avancer · Maj : sprinter · E : parler · molette : reculer',
  survol: 'Glisser : tourner · clic droit ou Maj : déplacer · molette : approcher',
}

const AIDES_DOIGT = {
  pied: 'Pouce gauche : marcher, plus loin pour courir. Glisser ailleurs : regarder',
  survol: 'Un doigt déplace. Deux doigts tournent et approchent',
}

/** l'assaut d'une place étrangère en relief ; titre, ordres et résultat se posent par-dessus */
export default function VueExpedition({ quitter }: { quitter: () => void }) {
  const boite = useRef<HTMLDivElement>(null)
  const jauges = useRef<Record<string, HTMLDivElement | null>>({})
  const appel = useRef<HTMLButtonElement>(null)
  const scene = useRef<SceneExpedition | null>(null)
  const sortie = useRef(quitter)
  sortie.current = quitter
  const images = useRef(0)
  const dernier = useRef(-1e9)
  const viser = useRef<(e: PointerEvent) => void>(() => {})
  const [mode, setMode] = useState<'pied' | 'survol'>('pied')
  const [pret, setPret] = useState(false)
  const attente = useRef<HTMLDivElement>(null)
  // le chef suit ses hommes tant qu'on ne le fait pas marcher soi-même
  const [suit, setSuit] = useState(true)
  const [dit, setDit] = useState<{ nom: string; texte: string } | null>(null)
  const parole = useRef(dit)
  parole.current = dit
  const id = useGame((s) => s.expedition?.villageId)
  const v = id ? VILLAGES_PAR_ID[id] : null
  const fini = useGame((s) => !!s.expedition?.result)
  const tel = useTelephone()
  const auDoigt = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const ouvrages = useGame((s) => s.expedition?.ouvrages)

  const clore = () => {
    if (scene.current) scene.current.parle = null
    setDit(null)
  }
  const parler = () => {
    const sc = scene.current
    const exp = useGame.getState().expedition
    if (!sc?.proche || !exp) return
    sc.parle = sc.proche.id
    setDit(crier(exp, VILLAGES_PAR_ID[exp.villageId], sc.proche))
  }
  const changer = (m: 'pied' | 'survol') => {
    clore()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // Espace doit sauter, pas recliquer
    scene.current?.changer(m)
    setMode(m)
    // du ciel on voit d'abord la place entière ; dans la peau du chef, on est avec ses hommes
    suivre(m === 'pied')
  }
  const suivre = (oui: boolean) => {
    const sc = scene.current
    if (!sc) return
    if (oui) sc.escorte.suivre()
    else sc.escorte.lacher(sc.regard)
    setSuit(oui)
  }
  const choisir = (m: 'pied' | 'survol') => {
    retenirRaid(m)
    changer(m)
  }
  useRetour(mode === 'pied', () => changer('survol'))
  // d'abord le combat, derrière le chef ; le ciel, pour qui l'a choisi la dernière fois
  useEffect(() => {
    if (pret && raidRetenu() === 'survol') changer('survol')
  }, [pret]) // eslint-disable-line react-hooks/exhaustive-deps
  // une réplique ne reste pas : la bataille continue
  useEffect(() => {
    if (!dit) return
    const t = setTimeout(clore, 5000)
    return () => clearTimeout(t)
  }, [dit])

  useEffect(() => {
    const b = boite.current!
    const exp = useGame.getState().expedition
    if (!exp) return
    // la toile naît et meurt avec la vue : un contexte rendu ne se rouvre pas
    const c = document.createElement('canvas')
    c.setAttribute('role', 'img')
    c.setAttribute('aria-label', `Assaut sur ${VILLAGES_PAR_ID[exp.villageId].nom}, vu en relief`)
    b.prepend(c)
    let image = 0
    const debut = performance.now()
    let sc: SceneExpedition | null = null
    const panne = (e: unknown) => {
      console.warn('Expédition en 3D interrompue :', e)
      journal.erreur('expédition 3D interrompue', e)
      cancelAnimationFrame(image)
      sortie.current()
    }
    const boucle = (ms: number) => {
      image = requestAnimationFrame(boucle)
      if (!sc || !b.clientWidth) return
      const avant = performance.now()
      const etaitPret = sc.pret
      try {
        sc.image(ms, b.clientWidth, b.clientHeight)
        if (!sc.pret) return attendre(attente.current, sc.ouverture)
        setPret(true)
        nommer(sc, b)
        if (!etaitPret) journal.evenement(`expédition prête en ${Math.round(performance.now() - debut)} ms`)
        journal.image(ms, performance.now() - avant, sc, contexte(sc.regard.mode === 'pied' ? 'expédition, chef' : 'expédition, ciel'))
      } catch (e) {
        panne(e)
      }
    }
    const perdu = (e: Event) => {
      e.preventDefault()
      panne('contexte perdu')
    }
    c.addEventListener('webglcontextlost', perdu)
    // une image de répit : le navigateur affiche le titre et les ordres avant qu'on taille la pierre
    image = requestAnimationFrame(() => {
      image = requestAnimationFrame(() => {
        try {
          sc = scene.current = new SceneExpedition(c, exp)
          sc.escorte.lache = () => setSuit(false)
          sc.regard.prise = () => sc?.escorte.lacher(sc.regard)
          if (import.meta.env.DEV) (window as unknown as { __expedition?: SceneExpedition | null }).__expedition = sc
          image = requestAnimationFrame(boucle)
        } catch (e) {
          panne(e)
        }
      })
    })
    const debrancher = brancher(c)
    return () => {
      cancelAnimationFrame(image)
      journal.suspendre()
      debrancher()
      c.removeEventListener('webglcontextlost', perdu)
      sc?.detruire()
      sc?.m.gl.getExtension('WEBGL_lose_context')?.loseContext()
      scene.current = null
      if (import.meta.env.DEV) (window as unknown as { __expedition?: SceneExpedition | null }).__expedition = null
      c.remove()
    }
  }, [])

  /** jauges du mur et des ouvrages, et invite à parler : posées sans passer par React */
  function nommer(sc: SceneExpedition, b: HTMLDivElement) {
    const exp = useGame.getState().expedition
    if (!exp) return
    // debout, les ordres tiennent le bas et changent de taille : le pouce se pose juste au-dessus
    // le stick à gauche, les boutons à droite : le combat se tient au milieu de ce qui reste
    sc.regard.zone = tel && b.clientWidth > b.clientHeight ? [0.17, 0.12] : [0, 0]
    if (auDoigt && images.current++ % 20 === 0) {
      const o = b.parentElement?.querySelector('.exp3d-commandes')?.getBoundingClientRect()
      const bas = b.getBoundingClientRect().bottom
      b.style.setProperty('--bas', `${o && o.bottom > bas - 40 ? Math.round(bas - o.top + 12) : 12}px`)
    }
    const poses: [number, number, number][] = []
    const poser = (el: HTMLElement | null | undefined, p: [number, number, number] | null, texte = '', part = 1) => {
      if (!el) return
      const [x, y, , w] = p ? sc.projeter(p) : [0, 0, 0, -1]
      if (w <= 0 || Math.abs(x) > 1 || y > 0.86 || y < -1) return void (el.style.display = 'none')
      if (el.lastChild!.textContent !== texte) el.lastChild!.textContent = texte
      el.style.display = ''
      el.style.setProperty('--part', `${part * 100}%`)
      el.classList.toggle('faible', part < 0.35)
      const px = (x * 0.5 + 0.5) * b.clientWidth
      // sous la barre du haut, et jamais l'une sur l'autre
      let py = Math.max(tel ? 86 : 0, (0.5 - y * 0.5) * b.clientHeight)
      const large = 12 + texte.length * 7.4
      for (const q of poses) if (Math.abs(q[0] - px) < (q[2] + large) / 2 && Math.abs(q[1] - py) < 34) py = q[1] + 34
      poses.push([px, py, large])
      el.style.transform = `translate(-50%,-100%) translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`
    }
    const { mur, id } = VILLAGES_PAR_ID[exp.villageId]
    const q = exp.battle.secteurs[0]
    const tient = mur > 0 && exp.intention !== 'secours' && !exp.battle.breche && !exp.result && q
    poser(jauges.current.mur, tient ? [33, 9, 0] : null, tient ? `Mur ${Math.max(0, Math.round(q.hp))} / ${Math.round(q.max)}` : '', tient ? Math.max(0, q.hp / q.max) : 0)
    const entre = !exp.result && (exp.battle.breche || mur === 0 || exp.wallHp <= 0)
    for (const o of exp.ouvrages ?? []) {
      const p = sc.bourg.pieces.find((p) => p.id === o.id)
      const vu = entre && p && o.hp > 0 && (o.hp < o.max || o.coeur)
      poser(jauges.current[`${id}-${o.id}`], vu ? [p.x, hauteurPiece(p), p.z] : null, `${o.coeur ? '★ ' : ''}${o.nom} ${Math.round(o.hp)} / ${Math.round(o.max)}`, Math.max(0, o.hp / o.max))
    }
    const c = parole.current ? null : sc.proche
    poser(appel.current, c && sc.tete(c.id), c ? 'Parler' : '')
  }

  /** souris, doigts et clavier ; la cité, en pause derrière, n'entend rien de ce qu'on lui prend */
  function brancher(c: HTMLCanvasElement): () => void {
    const mains = new Doigts(c, () => scene.current?.regard)
    const bas = (e: PointerEvent) => mains.bas(e)
    const bouge = (e: PointerEvent) => void mains.bouge(e)
    const haut = (e: PointerEvent) => {
      if (mains.haut(e)) viser.current(e)
    }
    viser.current = (e) => {
      const sc = scene.current
      if (sc?.regard.mode !== 'pied') return
      if (parole.current) return clore()
      const r = c.getBoundingClientRect()
      // un doigt qui effleure l'image ne disperse pas l'escorte : il en faut deux
      const vite = performance.now() - dernier.current < 380
      dernier.current = performance.now()
      if (sc.regard.plan && !vite) return
      sc.escorte.lacher(sc.regard)
      sc.regard.rendre(true)
      sc.regard.arreter()
      sc.regard.but2 = sc.viserSol(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    }
    const molette = (e: WheelEvent) => {
      e.preventDefault()
      scene.current?.regard.zoomer(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0014))
    }
    const double = () => scene.current?.regard.mode === 'survol' && scene.current.recentrer()
    const menu = (e: Event) => e.preventDefault()
    const touche = (e: KeyboardEvent) => {
      const r = scene.current?.regard
      const s = useGame.getState()
      if (e.ctrlKey || e.metaKey || e.altKey || s.panel || (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return
      if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return
      if (!/^(Key[A-Z]|Arrow|Shift|Space|Escape)/.test(e.code)) return
      e.stopImmediatePropagation()
      if (!r || r.mode !== 'pied') return
      if (e.code === 'Escape') return parole.current ? clore() : changer('survol')
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
      if (e.code === 'KeyE') return void (e.repeat || parler())
      if (e.code === 'Space') return r.sauter()
      if (parole.current) clore()
      r.touches.add(e.code)
    }
    const lache = (e: KeyboardEvent) => scene.current?.regard.touches.delete(e.code)
    const oublie = () => scene.current?.regard.touches.clear()
    c.addEventListener('pointerdown', bas)
    c.addEventListener('pointermove', bouge)
    c.addEventListener('pointerup', haut)
    c.addEventListener('pointercancel', haut)
    c.addEventListener('wheel', molette, { passive: false })
    c.addEventListener('dblclick', double)
    c.addEventListener('contextmenu', menu)
    window.addEventListener('keydown', touche, true)
    window.addEventListener('keyup', lache)
    window.addEventListener('blur', oublie)
    return () => {
      window.removeEventListener('keydown', touche, true)
      window.removeEventListener('keyup', lache)
      window.removeEventListener('blur', oublie)
    }
  }

  return (
    <div className="v3d exp3d-vue" ref={boite}>
      <div ref={(el) => { jauges.current.mur = el }} className="v3d-pan" style={{ display: 'none' }}>
        <span> </span>
      </div>
      {v && ouvrages?.map((o) => (
        <div key={o.id} ref={(el) => { jauges.current[`${v.id}-${o.id}`] = el }} className="v3d-pan" style={{ display: 'none' }}>
          <span> </span>
        </div>
      ))}
      <button ref={appel} className="v3d-appel" style={{ display: 'none' }} onClick={parler}>
        <kbd>E</kbd>
        <span> </span>
      </button>
      {dit && (
        <section className="exp3d-parole" aria-live="polite">
          <b>{dit.nom}</b> {dit.texte}
        </section>
      )}
      {auDoigt && pret && mode === 'pied' && !fini && <Tactile regard={() => scene.current?.regard} debut={clore} toucher={(e) => viser.current(e.nativeEvent)} />}
      {!pret && <Attente mot="La colonne approche…" boite={attente} />}
      {tel && !fini && (
        <button className="tel-suivre" aria-pressed={suit} onClick={() => suivre(!suit)}>
          {suit ? 'Suivi auto' : 'Suivre'}
        </button>
      )}
      {tel ? (
        !fini && (
          <button
            className="tel-regard"
            onClick={() => {
              choisir(mode === 'pied' ? 'survol' : 'pied')
            }}
          >
            <Picto id={mode === 'pied' ? 'oeil' : 'personne'} /> {mode === 'pied' ? 'Ciel' : 'Chef'}
          </button>
        )
      ) : (
        <div className="exp3d-vues">
          <p className="v3d-aide">{auDoigt ? AIDES_DOIGT[mode] : AIDES[mode]}</p>
          <div className="v3d-groupe" role="group" aria-label="Caméra">
            <button aria-pressed={mode === 'pied'} onClick={() => choisir('pied')}>
              Votre chef
            </button>
            <button aria-pressed={mode === 'survol'} onClick={() => choisir('survol')}>
              Vue du ciel
            </button>
          </div>
          {!fini && (
            <button aria-pressed={suit} onClick={() => suivre(!suit)}>
              {suit ? 'Suivi automatique' : 'Suivre mes hommes'}
            </button>
          )}
          <button onClick={quitter}>
            <Picto id="carte" /> Carte 2D
          </button>
        </div>
      )}
    </div>
  )
}
