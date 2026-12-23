import { useEffect, useRef, type RefObject } from 'react'
import type { BattleState } from '../game/types'
import { useGame } from '../game/store'
import type { Scene3D } from './scene'
import { auFront, etatPan, type PointFront } from './suivi'

/** la bande d'un front : de dix pas dans la cour à trente pas dans la plaine */
const [L, H] = [88, 34]
const [DEDANS, DEHORS, COTE] = [9, 27, 11]
const X = (d: number) => Math.max(3, Math.min(L - 3, ((d + DEDANS) / (DEDANS + DEHORS)) * L))
const Y = (l: number) => Math.max(3, Math.min(H - 3, H / 2 + (l / COTE) * (H / 2)))
const ETAT = ['#8fcf86', '#e39a3c', '#e4573a']

function peindre(c: HTMLCanvasElement, points: PointFront[], q: BattleState['secteurs'][number], t: number): void {
  const g = c.getContext('2d')!
  const k = c.width / L
  g.setTransform(k, 0, 0, k, 0, 0)
  g.clearRect(0, 0, L, H)
  const e = etatPan(q)
  const mur = X(0)
  // la cour, puis le mur : plein tant qu'il tient, ouvert au milieu dès qu'il cède
  g.fillStyle = '#ffffff12'
  g.fillRect(0, 0, mur, H)
  if (q.max > 0) {
    g.fillStyle = ETAT[e.alerte]
    if (q.breche) {
      g.fillRect(mur - 2, 0, 4, H * 0.24)
      g.fillRect(mur - 2, H * 0.76, 4, H * 0.24)
    } else g.fillRect(mur - 2, 0, 4, H)
  }
  for (const p of points) {
    const [x, y] = [X(p.d), Y(p.l)]
    g.fillStyle = p.eux ? '#ff6a4d' : '#7fc4ff'
    if (p.genre === 'belier') {
      g.fillRect(x - 4, y - 2, 8, 4)
      continue
    }
    // aux prises : il bat, pour que l'œil aille là où l'on frappe
    const r = (p.genre === 'homme' ? 1.9 : 3.1) + (p.choc ? 0.5 * Math.sin(t / 90 + p.l) : 0)
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
    if (p.genre === 'homme') continue
    g.strokeStyle = '#ffdf85'
    g.lineWidth = 1.2
    g.stroke()
  }
}

/**
 * Un front en direct : qui s'y bat, à combien, où ils en sont du mur, et ce que le mur a encore.
 * Le toucher y mène. Les points bougent avec les hommes, sans repasser par React.
 */
export function FrontDirect({ scene, rang, nom, presse, verbe, toucher }: { scene: RefObject<Scene3D | null>; rang: number; nom: string; presse: boolean; verbe: string; toucher: () => void }) {
  const toile = useRef<HTMLCanvasElement>(null)
  const compte = useRef<HTMLSpanElement>(null)
  const q = useGame((s) => s.battle?.secteurs[rang])
  useEffect(() => {
    const suivre = () => {
      const b = useGame.getState().battle
      const c = toile.current
      const s = b?.secteurs[rang]
      if (!b || !c || !s || !scene.current?.pret) return
      const f = auFront(b, rang, (id) => scene.current!.ou(id))
      peindre(c, f.points, s, performance.now())
      const [nous, eux] = compte.current!.children
      nous.textContent = String(f.nous)
      eux.textContent = String(f.eux)
    }
    suivre()
    const id = setInterval(suivre, 110)
    return () => clearInterval(id)
  }, [scene, rang])
  if (!q) return null
  const e = etatPan(q)
  return (
    <button className={`front a${e.alerte}`} style={{ ['--part' as string]: `${e.part * 100}%` }} aria-pressed={presse} aria-label={`${verbe} : ${q.nom}, ${e.mot}`} onClick={toucher}>
      <span className="quoi">
        {nom}
        <span className="compte" ref={compte}>
          <b>0</b>
          <b>0</b>
        </span>
      </span>
      <canvas ref={toile} width={L * 2} height={H * 2} aria-hidden="true" />
    </button>
  )
}
