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
 */
export function Tactile({ regard, debut }: { regard: () => Regard | undefined; debut?: () => void }) {
  const socle = useRef<HTMLDivElement>(null)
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
    const b = socle.current?.getBoundingClientRect()
    if (b && doigt.current === e.pointerId) poser(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2)
  }
  const lacher = (e: PointerEvent) => {
    if (doigt.current !== e.pointerId) return
    doigt.current = null
    poser(0, 0)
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
        ref={socle}
        className="v3d-stick"
        role="application"
        aria-label="Marcher : pousser dans une direction, plus loin pour courir"
        onPointerDown={(e) => {
          if (doigt.current !== null) return
          e.currentTarget.setPointerCapture(e.pointerId)
          doigt.current = e.pointerId
          debut?.()
          suivre(e)
        }}
        onPointerMove={suivre}
        onPointerUp={lacher}
        onPointerCancel={lacher}
        onContextMenu={(e) => e.preventDefault()}
      >
        <i ref={bouton} />
      </div>
      <button className="v3d-saut" onPointerDown={() => regard()?.sauter()} onContextMenu={(e) => e.preventDefault()}>
        Sauter
      </button>
    </>
  )
}
