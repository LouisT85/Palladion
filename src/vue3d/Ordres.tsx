import { useEffect, useRef } from 'react'
import { Vignette } from '../components/map/Vignette'
import { Montant } from '../components/ui/Icones'
import { Picto } from '../components/ui/Picto'
import { BUILDING_IDS, BUILDINGS } from '../game/data'
import { chantiersMenes, enrolables, oisifs, useGame } from '../game/store'
import type { BuildingId } from '../game/types'
import { embaucher, ouvrage } from './ouvrage'

const RANG = { pret: 0, chantier: 1, ruine: 2, refus: 3, fini: 4 }

/** tout ce que le chef peut ordonner sans se déplacer ; il continue de marcher pendant ce temps */
export function Ordres({ fermer, aller }: { fermer: () => void; aller: (b: BuildingId) => void }) {
  const s = useGame()
  const boite = useRef<HTMLElement>(null)
  // l'ordre est fixé à l'ouverture : une ligne ne doit pas glisser sous le pointeur
  const lignes = useRef<BuildingId[] | null>(null)
  lignes.current ??= [...BUILDING_IDS].sort((a, b) => RANG[ouvrage(s, a).etat] - RANG[ouvrage(s, b).etat])
  useEffect(() => boite.current?.querySelector<HTMLButtonElement>('.ordre:not(:disabled)')?.focus(), [])
  // un enfant peut tenir un poste, mais on compte les bras à part, comme dans le bandeau
  const libres = enrolables(s).length
  const enfants = oisifs(s).length - libres
  const menes = chantiersMenes(s)
  return (
    <section className="v3d-ordres" ref={boite} aria-label="Donner un ordre">
      <header>
        <h3>Donner un ordre</h3>
        <button onClick={fermer} aria-label="Fermer">
          <Picto id="croix" />
        </button>
        <p>
          <span>
            <Picto id="personne" /> {libres} adulte{libres > 1 ? 's' : ''} sans travail{enfants > 0 && `, ${enfants} enfant${enfants > 1 ? 's' : ''}`}
          </span>
          <span>
            <Picto id="marteau" /> {menes} chantier{menes > 1 ? 's' : ''} sur 2
          </span>
        </p>
      </header>
      <ul>
        {lignes.current.map((b) => {
          const o = ouvrage(s, b)
          const { nom } = BUILDINGS[b]
          const pauvre = o.cout.some(([r, n]) => s.resources[r] < n)
          return (
            <li key={b} className={`t-${b} ${o.etat}`}>
              <Vignette b={b} n={Math.min(4, o.niveau + 1)} />
              <div className="qui">
                <button className="nom" onClick={() => s.select(b)} title="Ouvrir la fiche">
                  {nom}
                </button>
                <span className="rangs" role="img" aria-label={`Niveau ${o.niveau} sur 4`}>
                  {[1, 2, 3, 4].map((n) => (
                    <i key={n} className={n <= o.niveau ? 'fait' : undefined} />
                  ))}
                </span>
                <button className="aller" onClick={() => aller(b)} aria-label={`Y aller : ${nom}`}>
                  Y aller
                </button>
              </div>
              {o.embauche > 0 && (
                <button className="bras" onClick={() => embaucher(b)} aria-label={`Embaucher ${o.embauche}`} title={`Embaucher ${o.embauche} villageois sans travail`}>
                  <Picto id="personne" />+{o.embauche}
                </button>
              )}
              {o.etat === 'pret' ? (
                <button className="ordre" onClick={() => s.upgrade(b)}>
                  {o.niveau ? `Niveau ${o.niveau + 1}` : 'Bâtir'}
                  <span>
                    {o.cout.map(([r, n]) => (
                      <Montant key={r} n={n} id={r} taille={14} />
                    ))}
                  </span>
                </button>
              ) : (
                <p className="mot" title={o.mot}>
                  {pauvre && o.mot.startsWith('Il manque') ? (
                    <>
                      {o.niveau ? `Niveau ${o.niveau + 1}` : 'Bâtir'}
                      <span>
                        {o.cout.map(([r, n]) => (
                          <span key={r} className={s.resources[r] < n ? 'manque' : undefined}>
                            <Montant n={n} id={r} taille={14} />
                          </span>
                        ))}
                      </span>
                    </>
                  ) : (
                    o.mot
                  )}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
