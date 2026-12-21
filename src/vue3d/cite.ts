import type { BuildingId } from '../game/types'
import { Atelier, type Batir, type Decor } from './cite/commun'
import { carriere, forge, scierie } from './cite/metiers'
import { ferme, port } from './cite/rivage'
import { agora, caserne, maisons, redoute, temple } from './cite/ville'
import { C, MAT, Maillage } from './maillage'
import { hauteur, LIEUX } from './terrain'
import { GESTE, type Tache } from './travail'

export type { Decor }
export { batirRemparts, coupures, ESCALIERS, RONDE } from './cite/murs'
export { navire } from './cite/rivage'

const PLANS: Record<Exclude<BuildingId, 'remparts'>, Batir> = { agora, temple, maisons, ferme, scierie, carriere, forge, caserne, port, redoute }

export function batir(id: Exclude<BuildingId, 'remparts'>, n: number): Decor {
  const m = new Maillage(n * 17 + id.length * 5 + id.charCodeAt(0))
  const a = new Atelier(m)
  const l = LIEUX[id]
  const y = id === 'scierie' || id === 'carriere' ? hauteur(l.x, l.z) : 0
  if (n > 0) a.dans(l.x, y, l.z, l.lacet, () => PLANS[id](a, n))
  return a
}

/** l'emplacement à bâtir : quatre piquets et leur cordeau */
export function piqueter(id: BuildingId): Maillage {
  const m = new Maillage(2)
  const l = LIEUX[id]
  const r = Math.min(3.6, l.r * 0.6)
  const y = id === 'port' ? 0 : hauteur(l.x, l.z)
  m.dans(l.x, y, l.z, l.lacet, () => {
    const c: [number, number][] = [[-r, -r * 0.7], [r, -r * 0.7], [r, r * 0.7], [-r, r * 0.7]]
    c.forEach(([x, z], i) => {
      const [u, v] = c[(i + 1) % 4]
      m.poutre([x, -0.2, z], [x, 0.9, z], 0.07, MAT.BOIS, C.boisClair)
      m.poutre([x, 0.7, z], [u, 0.7, v], 0.02, MAT.UNI, C.creme, 4)
    })
    for (let i = 0; i < 4; i++) m.poutre([-0.8, 0.12 + (i % 2) * 0.2, -0.3 + i * 0.16], [0.9, 0.12 + (i % 2) * 0.2, -0.3 + i * 0.16], 0.1, MAT.BOIS, C.bois)
  })
  return m
}

/** l'échafaudage d'un chantier, à la taille de l'édifice */
export function echafauder(id: BuildingId): Maillage {
  const m = new Maillage(4)
  const l = LIEUX[id]
  const r = id === 'remparts' ? 4.6 : l.r * 0.72
  const y = id === 'port' ? 0.2 : hauteur(l.x, l.z)
  m.dans(l.x, y, l.z, l.lacet, () => {
    const H = l.h * 0.85
    const nb = Math.max(3, Math.round(r / 1.3))
    for (const s of [-1, 1]) {
      for (let i = 0; i <= nb; i++) {
        const x = -r + (2 * r * i) / nb
        for (const d of [0, 1]) m.poutre([x, -0.2, s * (r * 0.8 + d)], [x, H, s * (r * 0.8 + d)], 0.065, MAT.BOIS, C.bois, 5)
        if (i < nb) m.poutre([x, 0, s * (r * 0.8 + 1)], [x + (2 * r) / nb, H * 0.5, s * (r * 0.8 + 1)], 0.04, MAT.BOIS, C.boisSombre, 4)
      }
      for (const k of [0.4, 0.8]) m.boite(0, H * k, s * (r * 0.8 + 0.5), 2 * r + 0.4, 0.08, 1.1, MAT.BOIS, C.boisClair, true)
    }
  })
  return m
}

/** ceux qui bâtissent : deux sur les planches, deux à porter les blocs */
export function ouvriers(id: BuildingId): Tache[] {
  const a = new Atelier(new Maillage(1))
  const l = LIEUX[id]
  const r = id === 'remparts' ? 4.6 : l.r * 0.72
  const y = id === 'port' ? 0.2 : hauteur(l.x, l.z)
  const H = l.h * 0.85 * 0.4 + 0.08
  a.dans(l.x, y, l.z, l.lacet, () => {
    const z = r * 0.8 + 0.6
    for (const s of [-1, 1]) {
      const face = s > 0 ? Math.PI : 0
      a.tache([-r * 0.5, s * z, face, 5, GESTE.FRAPPER, 'marteau', null, H], [r * 0.4, s * z, face, 6, GESTE.FRAPPER, 'marteau', null, H])
      a.tache([-r * 0.9, s * (z + 2.4), face + Math.PI / 2, 2, GESTE.REPOS, null, 'bloc'], [r * 0.6, s * (z + 1.4), face, 3, GESTE.FRAPPER, 'marteau', null])
    }
  })
  return a.taches
}
