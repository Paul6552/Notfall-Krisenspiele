/** Abgeleitete Werte für die Anzeige. Alle Zeiten gelten auf der Uhr der Spielleitung. */
import { E7_DELAY_SECONDS, MODULES } from './content/flugZumMars'
import { piecePolygon, shieldCoverage } from './geometry'
import type { Placement, View } from './types'

/** Restzeit des Reaktor-Neustarts in Millisekunden. In einer Pause steht sie still. null: Es läuft keiner. */
export function restartLeft(view: Pick<View, 'comms' | 'e6' | 'pausedAt' | 'settings'>, now: number) {
  const { restartStartedAt, done } = view.e6
  if (done || !view.comms.silence || restartStartedAt === null) return null
  const total = view.settings.restartSeconds * 1000
  return Math.min(total, Math.max(0, total - ((view.pausedAt ?? now) - restartStartedAt)))
}

/** Wartezeit in Millisekunden, bis Antrieb ohne Vorwärmer das nächste Zeichen senden darf. */
export function sendWait(view: Pick<View, 'e7' | 'pausedAt'>, now: number) {
  if (!view.e7.lastCharAt) return 0
  return Math.max(0, E7_DELAY_SECONDS * 1000 - ((view.pausedAt ?? now) - view.e7.lastCharAt))
}

/** Sind alle Teile eingebaut, aber der Rahmen ist nicht dicht? Dann der Anteil der richtig gedeckten Fläche in Prozent. */
export function shieldGap(placed: Record<string, Placement>) {
  if (MODULES.some((m) => !placed[m.id])) return null
  const { complete, ratio } = shieldCoverage(MODULES.map((m) => piecePolygon(m.kind, placed[m.id])))
  return complete ? null : Math.floor(ratio * 100)
}
