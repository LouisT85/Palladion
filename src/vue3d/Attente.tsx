import type { RefObject } from 'react'

/** ce qu'on lit pendant que la vue se prépare : ce qui se fait, et une jauge */
export function Attente({ mot, boite }: { mot: string; boite: RefObject<HTMLDivElement> }) {
  return (
    <div className="v3d-attente" ref={boite} role="status">
      <p>{mot}</p>
      <div className="v3d-attente-jauge" aria-hidden="true">
        <i />
      </div>
    </div>
  )
}
