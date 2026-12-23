import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { BUILDING_IDS } from '../game/data'
import { HEROS } from '../game/heros'
import { useGame } from '../game/store'
import { Picto } from '../components/ui/Picto'
import { LEGENDE } from './etiquettes'
import type { Mode } from './regard'
import type { Scene3D } from './scene'
import { destinations, etatPan, type Destination } from './suivi'
import { LIEUX, R_MUR } from './terrain'

const DEMI = 66
const arc = (a: number, d: number) => {
  const p = (b: number) => `${(Math.cos(b) * R_MUR).toFixed(1)} ${(Math.sin(b) * R_MUR).toFixed(1)}`
  return `M ${p(a - d)} A ${R_MUR} ${R_MUR} 0 0 1 ${p(a + d)}`
}

/** le plan de la cité, nord en haut : où l'on est, où l'on se bat, où l'on peut aller */
export function Plan({ scene, mode, aller, ouvert, ouvrir, changer, ordonner }: { scene: RefObject<Scene3D | null>; mode: Mode; aller: (d: Destination, plan?: boolean) => void; ouvert: boolean; ouvrir: (v: boolean) => void; changer?: (m: Mode) => void; ordonner?: () => void }) {
  const chef = useRef<SVGGElement>(null)
  const oeil = useRef<SVGGElement>(null)
  const but = useRef<SVGCircleElement>(null)
  const liste = useRef<HTMLDivElement>(null)
  const buildings = useGame((s) => s.buildings)
  const secteurs = useGame((s) => s.battle?.secteurs)
  const breches = useGame((s) => s.brechesMur)
  const [preux, setPreux] = useState<{ id: string; x: number; z: number; ennemi: boolean; nom: string }[]>([])
  const mur = buildings.remparts.level > 0

  useEffect(() => {
    const suivre = () => {
      const sc = scene.current
      if (!sc?.pret) return
      const r = sc.regard
      chef.current?.setAttribute('transform', `translate(${r.px.toFixed(1)} ${r.pz.toFixed(1)}) rotate(${((r.plac * 180) / Math.PI).toFixed(0)})`)
      const c = sc.camera
      if (oeil.current && c) {
        oeil.current.style.display = r.mode === 'survol' ? '' : 'none'
        const a = Math.atan2(c.cible[0] - c.oeil[0], c.oeil[2] - c.cible[2])
        oeil.current.setAttribute('transform', `translate(${c.cible[0].toFixed(1)} ${c.cible[2].toFixed(1)}) rotate(${((a * 180) / Math.PI).toFixed(0)})`)
      }
      if (but.current) {
        but.current.style.display = r.dest ? '' : 'none'
        if (r.dest) {
          but.current.setAttribute('cx', r.dest.x.toFixed(1))
          but.current.setAttribute('cy', r.dest.z.toFixed(1))
        }
      }
      const b = useGame.getState().battle
      const l = (b?.fighters ?? []).flatMap((f) => {
        const champion = f.id === b!.champion?.fighterId
        if ((!f.heros && !champion) || f.etat === 'mort') return []
        const p = sc.ou(f.id)
        return p && Math.hypot(p[0], p[2]) < DEMI ? [{ id: f.id, x: Math.round(p[0]), z: Math.round(p[2]), ennemi: f.camp === 'attaque', nom: champion ? b!.champion!.nom : HEROS[f.heros!].nom }] : []
      })
      setPreux((avant) => (JSON.stringify(avant) === JSON.stringify(l) ? avant : l))
    }
    const id = setInterval(suivre, 120)
    return () => clearInterval(id)
  }, [scene])
  useEffect(() => {
    if (ouvert) liste.current?.querySelector('button')?.focus()
  }, [ouvert])

  const cliquer = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * DEMI * 2 - DEMI
    const z = ((e.clientY - r.top) / r.height) * DEMI * 2 - DEMI
    aller({ id: 'plan', nom: 'ce point', x, z }, true)
  }
  const verbe = mode === 'pied' ? 'Se rendre à' : 'Aller voir'
  return (
    <div className="v3d-plan">
      <svg viewBox={`${-DEMI} ${-DEMI} ${DEMI * 2} ${DEMI * 2}`} role="img" aria-label="Plan de la cité, le nord en haut" onClick={cliquer}>
        <title>{mode === 'pied' ? 'Un clic : votre chef s’y rend' : 'Un clic : la caméra s’y rend'}</title>
        <circle r={DEMI} className="terre" />
        <path d={`M -132 -47 L 42 117 L -60 200 L -250 40 Z`} className="mer" />
        <path d="M 33 0 L 60 3 M 43 1 L 44 12 L 38 25 L 24 37 L 8 42 L -19 43 L -35 44 M 43 -1 L 46 -14 L 44 -26 L 30 -39 L 8 -45 L -18 -44 L -44 -32" className="route" />
        {mur && <circle r={R_MUR} className="mur" />}
        {mur && <path d={arc(0, 0.07)} className="porte" />}
        {BUILDING_IDS.filter((b) => b !== 'remparts' && buildings[b].level > 0).map((b) => (
          <rect key={b} x={LIEUX[b].x - 3} y={LIEUX[b].z - 3} width={6} height={6} rx={1} className={buildings[b].ruine ? 'ruine' : undefined} fill={LEGENDE[b].couleur} />
        ))}
        {secteurs?.map((q) => <path key={q.nom} d={arc(q.angle, 0.3)} className={`front a${etatPan(q).alerte}`} />)}
        {(secteurs ? secteurs.filter((q) => q.breche).map((q) => q.angle) : breches).map((a) => (
          <path key={a} d={arc(a, 0.11)} className="breche" />
        ))}
        <g ref={oeil} className="oeil">
          <path d="M 0 0 L -13 -24 A 27 27 0 0 1 13 -24 Z" />
        </g>
        {preux.map((p) => (
          <circle key={p.id} cx={p.x} cy={p.z} r={3} className={p.ennemi ? 'adverse' : 'preux'}>
            <title>{p.nom}</title>
          </circle>
        ))}
        <circle ref={but} r={4} className="but" style={{ display: 'none' }} />
        <g ref={chef} className="chef">
          <path d="M 0 -6.5 L 4.6 5 L 0 2.4 L -4.6 5 Z" />
        </g>
        <text x={0} y={-56} className="nord">N</text>
      </svg>
      {/* au téléphone, les deux façons de voir tiennent en un bouton, sous le plan */}
      {changer && (
        <button className="v3d-bascule" onClick={() => changer(mode === 'pied' ? 'survol' : 'pied')}>
          <Picto id={mode === 'pied' ? 'oeil' : 'personne'} /> {mode === 'pied' ? 'Ciel' : 'Chef'}
        </button>
      )}
      {ordonner && (
        <button className="principal" onClick={ordonner}>
          Ordres
        </button>
      )}
      <button aria-expanded={ouvert} aria-label={verbe} onClick={() => ouvrir(!ouvert)}>
        {changer ? 'Lieux' : <>{verbe} <kbd>G</kbd></>}
      </button>
      {ouvert && (
        <div className="v3d-lieux" ref={liste} role="group" aria-label={verbe} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), ouvrir(false))}>
          {destinations(useGame.getState()).map((d) => (
            <button key={d.id} onClick={() => aller(d)}>
              {d.nom}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
