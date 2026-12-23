import { useEffect, useRef, useState, type RefObject } from 'react'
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

interface Veilleur {
  onclose: (() => void) | null
  destroy: () => void
}
/**
 * Le geste « retour » d'Android referme ce qui est ouvert, du plus récent au plus ancien ;
 * sans cela il quittait le jeu. Le navigateur tient lui-même la pile (`CloseWatcher`) ; là où
 * il ne la connaît pas, la croix et Échap restent. À l'ordinateur, Échap a déjà ses écouteurs.
 */
export function useRetour(actif: boolean, fermer: () => void): void {
  const geste = useRef(fermer)
  geste.current = fermer
  useEffect(() => {
    const Veille = (window as { CloseWatcher?: new () => Veilleur }).CloseWatcher
    if (!actif || !Veille || !lire()) return
    let v: Veilleur
    try {
      v = new Veille()
    } catch {
      return
    }
    v.onclose = () => geste.current()
    return () => {
      v.onclose = null
      v.destroy()
    }
  }, [actif])
}

const TOUCHABLES = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])'
/**
 * Tab fait le tour de la fenêtre ouverte au lieu de filer sur la barre cachée derrière, et
 * le clavier revient d'où il venait quand elle se ferme. Zeus reste joignable par-dessus.
 */
export function useCadre(boite: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const avant = document.activeElement
    const el = boite.current
    if (el && !el.contains(avant)) el.focus({ preventScroll: true })
    const tab = (e: KeyboardEvent) => {
      const b = boite.current
      if (e.key !== 'Tab' || !b || document.querySelector('.tuto-carte')) return
      // deux fenêtres l'une sur l'autre : la dernière ouverte mène
      if ([...document.querySelectorAll('[data-cadre]')].at(-1) !== b) return
      const l = [...b.querySelectorAll<HTMLElement>(TOUCHABLES)].filter((x) => x.getClientRects().length > 0)
      if (!l.length) return e.preventDefault()
      const ici = document.activeElement
      const bord = e.shiftKey ? l[0] : l[l.length - 1]
      if (b.contains(ici) && ici !== b && ici !== bord) return
      e.preventDefault()
      ;(e.shiftKey ? l[l.length - 1] : l[0]).focus()
    }
    window.addEventListener('keydown', tab)
    return () => {
      window.removeEventListener('keydown', tab)
      if (avant instanceof HTMLElement && avant.isConnected) avant.focus({ preventScroll: true })
    }
  }, [boite])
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
