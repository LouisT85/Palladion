import { useEffect, useState } from 'react'
import { qualiteChoisie } from '../../vue3d/dosage'
import { ecouter, journal, type Direct } from '../../vue3d/fluidite'

const QUALITES = ['minimale', 'basse', 'haute', 'maximale']
/** le bouton du panneau « Commandes » demande l'ouverture par là */
export const OUVRIR_COMPTEUR = 'palladion-compteur'

function exporter(): void {
  const url = URL.createObjectURL(new Blob([journal.exporter()], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `palladion-fluidite-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** la fluidité en direct, et le journal à emporter ; la touche I le montre et le range */
export function Compteur() {
  const [ouvert, setOuvert] = useState(false)
  const [d, setD] = useState<Direct | null>(null)

  useEffect(() => {
    const debrancher = ecouter()
    const basculer = () => setOuvert((v) => !v)
    const touche = (e: KeyboardEvent) => {
      if (e.code !== 'KeyI' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      basculer()
    }
    // en capture : la vue d'une expédition garde les lettres pour elle
    window.addEventListener('keydown', touche, true)
    window.addEventListener(OUVRIR_COMPTEUR, basculer)
    return () => {
      debrancher()
      window.removeEventListener('keydown', touche, true)
      window.removeEventListener(OUVRIR_COMPTEUR, basculer)
    }
  }, [])
  useEffect(() => {
    if (!ouvert) return
    const lire = () => setD(journal.direct())
    lire()
    const id = setInterval(lire, 500)
    return () => clearInterval(id)
  }, [ouvert])

  if (!ouvert) return null
  return (
    <section className="fluidite" aria-label="Fluidité">
      {d ? (
        <dl>
          <div className={d.ips < 30 ? 'lent' : d.ips < 50 ? 'moyen' : 'bon'}>
            <dt>images/s</dt>
            <dd>{d.ips}</dd>
          </div>
          <div>
            <dt>pire image</dt>
            <dd>{d.pire} ms</dd>
          </div>
          <div>
            <dt>carte graphique</dt>
            <dd>{d.gpu === null ? 'non mesurée' : `${d.gpu.toFixed(1)} ms`}</dd>
          </div>
          <div>
            <dt>qualité {qualiteChoisie() === 'auto' ? '(auto)' : '(choisie)'}</dt>
            <dd>{QUALITES[d.qualite]}</dd>
          </div>
          <div>
            <dt>à-coups</dt>
            <dd>{d.acoups}</dd>
          </div>
        </dl>
      ) : (
        <p>Rien ne se dessine en 3D pour l’instant.</p>
      )}
      <div className="fluidite-gestes">
        <button className="principal" onClick={(e) => { e.currentTarget.blur(); exporter() }}>
          Exporter le journal
        </button>
        <button onClick={() => setOuvert(false)} aria-label="Fermer le compteur">
          Fermer
        </button>
      </div>
    </section>
  )
}
