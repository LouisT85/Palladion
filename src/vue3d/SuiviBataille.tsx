import { useEffect, useRef } from 'react'
import { useGame } from '../game/store'
import { Picto } from '../components/ui/Picto'
import type { Mode } from './regard'
import { etatPan, PHASES, vuesDe, type Vue } from './suivi'

export interface Filme {
  id: string | null
  seul: boolean
  dit: string
}

/** l'assaut d'un coup d'œil : les deux camps, chaque front, et d'où le regarder */
export function SuiviBataille({ mode, filme, regarder, rejoindre, suivre, tel = false }: { mode: Mode; filme: Filme; regarder: (v: Vue) => void; rejoindre: (i: number) => void; suivre: () => void; tel?: boolean }) {
  const b = useGame((s) => s.battle)
  const ambiance = useGame((s) => Math.round(s.morale))
  const rang = useRef<HTMLDivElement>(null)
  // au téléphone la rangée défile : le point de vue du moment reste sous les yeux
  useEffect(() => {
    const r = rang.current
    const e = r?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (r && e) r.scrollTo({ left: e.offsetLeft - r.offsetLeft - (r.clientWidth - e.offsetWidth) / 2, behavior: 'smooth' })
  }, [filme.id])
  if (!b) return null
  const debout = (camp: string) => b.fighters.filter((f) => f.camp === camp && f.etat !== 'mort' && f.etat !== 'fuite').length
  const eux = debout('attaque')
  const nous = debout('defense')
  const pied = mode === 'pied'
  const vues = vuesDe(b)
  const fronts = vues.filter((v) => v.genre === 'front')
  const autres = vues.filter((v) => v.genre !== 'front')
  // au téléphone, une seule ligne : où l'on en est, à combien, quel mur tient, et l'œil sur l'action
  if (tel)
    return (
      <section className="tel-suivi" aria-label="Suivi de l’assaut">
        <b>{PHASES[b.phase]}</b>
        <span className="forces" role="img" aria-label={`${nous} défenseurs contre ${eux} assaillants`}>
          <span>{nous}</span>
          <i style={{ ['--part' as string]: `${(nous / Math.max(1, nous + eux)) * 100}%` }} />
          <span>{eux}</span>
        </span>
        <span className="fronts">
          {fronts.map((v, i) => {
            const e = etatPan(b.secteurs[i])
            return (
              <button key={v.id} className={`front a${e.alerte}`} style={{ ['--part' as string]: `${e.part * 100}%` }} aria-pressed={!pied && filme.id === v.id} aria-label={`${pied ? 'Rejoindre' : 'Regarder'} : ${b.secteurs[i].nom}, ${e.mot}`} onClick={() => (pied ? rejoindre(i) : regarder(v))}>
                {v.nom} <small>{e.mot}</small>
              </button>
            )
          })}
        </span>
        <button aria-pressed={filme.seul} onClick={suivre}>
          <Picto id="oeil" /> Suivre
        </button>
      </section>
    )
  return (
    <section className="v3d-assaut" aria-label="Suivi de l’assaut">
      <div className="tete">
        <b>{PHASES[b.phase]}</b>
        <span className="forces" role="img" aria-label={`${nous} défenseurs contre ${eux} assaillants`}>
          <span>{nous}</span>
          <i style={{ ['--part' as string]: `${(nous / Math.max(1, nous + eux)) * 100}%` }} />
          <span>{eux}</span>
        </span>
        <span className="ambiance">Ambiance {ambiance}</span>
        <button aria-pressed={filme.seul} onClick={suivre}>
          Suivre l’action <kbd>V</kbd>
        </button>
      </div>
      <div className="vues" ref={rang} role="group" aria-label={pied ? 'Rejoindre un front ou regarder l’assaut' : 'Points de vue'}>
        {fronts.map((v, i) => {
          const q = b.secteurs[i]
          const e = etatPan(q)
          return (
            <button key={v.id} className={`front a${e.alerte}`} style={{ ['--part' as string]: `${e.part * 100}%` }} aria-pressed={!pied && filme.id === v.id} aria-label={`${pied ? 'Rejoindre' : 'Regarder'} : ${q.nom}, ${e.mot}`} onClick={() => (pied ? rejoindre(i) : regarder(v))}>
              {pied && 'Aller : '}
              {v.nom} <small>{e.mot}</small>
            </button>
          )
        })}
        {autres.map((v) => (
          <button key={v.id} className={v.genre} aria-pressed={!pied && filme.id === v.id} aria-label={`Regarder : ${v.nom}`} onClick={() => regarder(v)}>
            {v.nom}
          </button>
        ))}
      </div>
      <p className="dit" aria-live="polite">
        {!pied && filme.dit}
      </p>
    </section>
  )
}
