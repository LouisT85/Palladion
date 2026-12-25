import { useEffect, useState } from 'react'

/** le relief se joue si la machine le permet, et si le joueur n'a pas choisi la carte */
export const reliefPossible = () => typeof WebGL2RenderingContext !== 'undefined' && import.meta.env.MODE !== 'test'
export function reliefVoulu(): boolean {
  if (!reliefPossible()) return false
  try {
    return localStorage.getItem('palladion-vue') !== 'carte'
  } catch {
    return true
  }
}

/** le temps que met le cœur d'une place à craquer, brûler et s'abattre : la fanfare et le bilan attendent qu'on l'ait vu */
export const CHUTE_MS = 3500

/** vrai quand `depuis` date de plus de `ms` ; sans attente, tout de suite */
export function useApres(depuis: unknown, ms: number): boolean {
  const [vu, setVu] = useState<unknown>(null)
  useEffect(() => {
    if (!depuis || !ms) return
    const id = setTimeout(() => setVu(depuis), ms)
    return () => clearTimeout(id)
  }, [depuis, ms])
  return !!depuis && (!ms || vu === depuis)
}
