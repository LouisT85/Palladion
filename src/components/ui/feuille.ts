import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { useGame } from '../../game/store'

/**
 * L'écran d'un téléphone, tenu couché ou debout. Ce n'est pas une largeur : une
 * petite fenêtre d'ordinateur a une souris, et garde le bandeau complet.
 */
export const TELEPHONE = '(pointer: coarse) and (max-height: 500px), (pointer: coarse) and (max-width: 760px)'

const lire = () => typeof window !== 'undefined' && (window.matchMedia?.(TELEPHONE).matches ?? false)
export function useTelephone(): boolean {
  const [oui, dire] = useState(lire)
  useEffect(() => {
    const m = window.matchMedia?.(TELEPHONE)
    if (!m?.addEventListener) return
    const maj = () => dire(m.matches)
    m.addEventListener('change', maj)
    return () => m.removeEventListener('change', maj)
  }, [])
  return oui
}

export type Feuille = 'menu' | 'missions' | 'alerte' | 'temps' | 'lieux'

/**
 * Un seul volet à la fois, toujours à droite : la moitié gauche de l'écran reste à la
 * cité et au pouce. Ouvrir un volet referme le bâtiment choisi, et l'inverse.
 */
interface Volet {
  ouverte: Feuille | null
  /** là où la vue 3D dépose ses propres réglages quand le menu est ouvert */
  prise: HTMLElement | null
  ouvrir: (f: Feuille | null) => void
  brancher: (el: HTMLElement | null) => void
}
export const useVolet = create<Volet>((set, get) => ({
  ouverte: null,
  prise: null,
  ouvrir: (f) => {
    if (f === get().ouverte) return
    if (f) useGame.getState().select(null)
    set({ ouverte: f })
  },
  brancher: (el) => {
    if (el !== get().prise) set({ prise: el })
  },
}))
