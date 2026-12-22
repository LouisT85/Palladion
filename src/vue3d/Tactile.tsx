import { useEffect, useRef, type PointerEvent } from 'react'
import { stick } from './manette'
import type { Regard } from './regard'

/** le rayon du stick à l'écran, en pixels */
const RAYON = 52

/** du pouce au pas : dans l'anneau on dose la marche, au-delà du bord on court */
export function pousser(dx: number, dy: number, rayon = RAYON): [number, number, boolean] {
  const [x, y] = stick(dx / rayon, dy / rayon)
  return [x, y, Math.hypot(dx, dy) > rayon * 1.3]
}

/**
 * Les commandes au doigt : le pouce gauche marche, le droit saute. Le regard reste à la
 * toile, qui suit ses propres doigts : on marche et on tourne la tête en même temps.
 *
 * Le stick n'a pas de place à viser : il naît sous le pouce, où qu'il se pose en bas à
 * gauche. Un simple toucher au même endroit reste un toucher, rendu à la scène.
 */
export function Tactile({ regard, debut, toucher }: { regard: () => Regard | undefined; debut?: () => void; toucher?: (e: PointerEvent) => void }) {
  const socle = useRef<HTMLDivElement>(null)
  const depart = useRef({ x: 0, y: 0, t: 0, loin: 0 })
  const bouton = useRef<HTMLElement>(null)
  const doigt = useRef<number | null>(null)
  const poser = (dx: number, dy: number) => {
    const r = regard()
    const p = pousser(dx, dy)
    if (r) r.pouce = p
    const k = Math.min(1, RAYON / (Math.hypot(dx, dy) || 1))
    if (bouton.current) bouton.current.style.transform = `translate(${dx * k}px,${dy * k}px)`
    socle.current?.classList.toggle('court', p[2])
  }
  const suivre = (e: PointerEvent) => {
    if (doigt.current !== e.pointerId) return
    const d = depart.current
    d.loin = Math.max(d.loin, Math.hypot(e.clientX - d.x, e.clientY - d.y))
    poser(e.clientX - d.x, e.clientY - d.y)
  }
  const lacher = (e: PointerEvent) => {
    if (doigt.current !== e.pointerId) return
    doigt.current = null
    poser(0, 0)
    const el = socle.current
    if (el) el.style.left = el.style.top = el.style.bottom = ''
    if (e.type === 'pointerup' && depart.current.loin < 8 && e.timeStamp - depart.current.t < 260) toucher?.(e)
  }
  useEffect(() => {
    // l'appel qui arrive, l'onglet qu'on quitte : le pouce n'est plus là pour lâcher
    const oublie = () => {
      doigt.current = null
      poser(0, 0)
    }
    window.addEventListener('blur', oublie)
    document.addEventListener('visibilitychange', oublie)
    return () => {
      window.removeEventListener('blur', oublie)
      document.removeEventListener('visibilitychange', oublie)
      oublie()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div
        className="v3d-pouce"
        role="application"
        aria-label="Marcher : pousser dans une direction, plus loin pour courir"
        onPointerDown={(e) => {
          if (doigt.current !== null) return
          e.currentTarget.setPointerCapture(e.pointerId)
          doigt.current = e.pointerId
          depart.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, loin: 0 }
          const el = socle.current
          const b = e.currentTarget.getBoundingClientRect()
          if (el) {
            const m = el.offsetWidth / 2
            const x = Math.max(m, e.clientX - b.left)
            const y = Math.min(b.height - m, e.clientY - b.top)
            el.style.left = `${x - m}px`
            el.style.top = `${y - m}px`
            el.style.bottom = 'auto'
            // près d'un bord, le socle se retient dans l'écran : c'est son centre qui compte
            depart.current.x = b.left + x
            depart.current.y = b.top + y
          }
          debut?.()
          poser(e.clientX - depart.current.x, e.clientY - depart.current.y)
        }}
        onPointerMove={suivre}
        onPointerUp={lacher}
        onPointerCancel={lacher}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={socle} className="v3d-stick">
          <i ref={bouton} />
        </div>
      </div>
      <button className="v3d-saut" onPointerDown={() => regard()?.sauter()} onContextMenu={(e) => e.preventDefault()}>
        Sauter
      </button>
    </>
  )
}
