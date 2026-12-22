import { useEffect } from 'react'
import earth from '../assets/schiff/startseite.webp'
import mars from '../assets/standbilder/credits-1.webp'
import space from '../assets/standbilder/restart-2.webp'
import type { Phase } from '../game/types'

export type Place = 'earth' | 'space' | 'mars'
export const placeOf = (phase: Phase): Place => {
  if (phase === 'lobby' || phase === 'checkin' || phase === 'e1') return 'earth'
  if (phase === 'e7' || phase === 'lessons' || phase === 'done') return 'mars'
  return 'space'
}
const SHOTS: Record<Place, string> = { earth, space, mars }

/** Setzt das Hintergrundbild der Seite. `veil` 0 zeigt es klar, 1 verdeckt es ganz. */
export function useBackdrop(place: Place, veil: number) {
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--shot', `url("${SHOTS[place]}")`)
    root.setProperty('--veil', String(veil))
  }, [place, veil])
}

/** Ohne eigene Wahl der Seite (etwa beim Beitritt) gilt das Bild vom Startplatz. */
export function useDefaultBackdrop() {
  useEffect(() => {
    const root = document.documentElement.style
    if (root.getPropertyValue('--shot')) return
    root.setProperty('--shot', `url("${SHOTS.earth}")`)
    root.setProperty('--veil', '0.7')
  }, [])
}
