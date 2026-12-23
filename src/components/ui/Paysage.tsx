import { useEffect, useState } from 'react'

const DEBOUT = '(pointer: coarse) and (orientation: portrait) and (max-width: 760px)'
type Verrou = ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> }

/** plein écran, puis couché : un navigateur n'accorde le second qu'avec le premier, et sur un geste */
export async function coucher(): Promise<boolean> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    const o = screen.orientation as Verrou
    if (!o?.lock) return false
    await o.lock('landscape')
    return true
  } catch {
    return false
  }
}

/** le jeu se joue couché : tenu debout, le téléphone le propose avant tout le reste */
export function Paysage() {
  const [debout, setDebout] = useState(() => window.matchMedia?.(DEBOUT).matches ?? false)
  const [refus, setRefus] = useState(false)
  const [garde, setGarde] = useState(false)
  useEffect(() => {
    const m = window.matchMedia?.(DEBOUT)
    if (!m?.addEventListener) return
    const maj = () => setDebout(m.matches)
    m.addEventListener('change', maj)
    return () => m.removeEventListener('change', maj)
  }, [])
  if (!debout || garde) return null
  return (
    <div className="paysage" role="dialog" aria-modal="true" aria-label="Jouer en paysage">
      <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <rect x="42" y="14" width="36" height="66" rx="6" className="avant" />
        <rect x="20" y="66" width="80" height="42" rx="6" className="apres" />
        <path d="M88 26a30 30 0 0 1 12 26m-7-6 7 8 7-8" />
      </svg>
      <h2>Palladion se joue couché</h2>
      <p>{refus ? 'Ce navigateur ne tourne pas l’écran tout seul : tournez le téléphone, rotation automatique activée.' : 'L’écran bascule de lui-même, en plein écran.'}</p>
      <button className="principal" onClick={async () => setRefus(!(await coucher()))}>
        Jouer en paysage
      </button>
      <button className="paysage-debout" onClick={() => setGarde(true)}>
        Rester debout
      </button>
    </div>
  )
}
