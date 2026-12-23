import { memo } from 'react'
import type { BuildingId } from '../../game/types'
import { DefsArt } from './art'
import { BatimentArt, DefsBatiments } from './Batiments'
import { Murailles } from './Murailles'

/** les dégradés des dessins : sans la carte 2D, personne d'autre ne les fournit */
export const Encres = memo(function Encres() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <DefsArt />
        <DefsBatiments />
      </defs>
    </svg>
  )
})

/** fumées et feux arrêtés : une image, pas une scène de plus à repeindre par-dessus la 3D */
const figer = (svg: SVGSVGElement | null) => {
  svg?.pauseAnimations?.()
  svg?.setCurrentTime?.(2)
}

/** le dessin d'un bâtiment de la carte, cadré pour un menu ; mémoïsé, il ne change qu'avec son niveau */
export const Vignette = memo(function Vignette({ b, n }: { b: BuildingId; n: number }) {
  const l = [104, 128, 150, 176][n - 1] * (b === 'remparts' ? 2.1 : 1)
  const h = l * 0.68
  const mur = { niveau: n, hp: 1, max: 1, breche: false, tours: 0, geo: { cx: 0, cy: -h * 0.24, rx: l * 0.4, ry: l * 0.17 } }
  return (
    <svg ref={figer} className="vignette" viewBox={`${-l / 2} ${-h * 0.76} ${l} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <ellipse cy={h * 0.3} rx={l * 0.8} ry={h * 0.46} fill="#b9b070" />
      {b === 'remparts' ? (
        <>
          <Murailles {...mur} layer="back" />
          <Murailles {...mur} layer="front" />
        </>
      ) : (
        <BatimentArt id={b} level={n} />
      )}
    </svg>
  )
})
