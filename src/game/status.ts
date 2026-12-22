/** Abgeleitete Werte für die Anzeige. Alle Zeiten gelten auf der Uhr der Spielleitung. */
import { E7_DELAY_SECONDS, MODULES, WORKSHOPS } from './content/flugZumMars'
import { piecePolygon, shieldCoverage } from './geometry'
import { ALL, GM } from './types'
import type { Placement, RoleId, View } from './types'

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

/** Ereignis 2 beginnt für alle erst, wenn die Brücke den Bauplan gesendet hat. Bis dahin steht die Uhr. */
export const notStarted = (s: Pick<View, 'phase'> & { e2: { planSent: boolean } }) => s.phase === 'e2' && !s.e2.planSent

/** Entweicht gerade Sauerstoff? */
export const leaking = (s: Pick<View, 'phase'> & { e2: { planSent: boolean; repaired: boolean } }) => s.phase === 'e2' && s.e2.planSent && !s.e2.repaired

/** Ist der Sauerstoff während eines Ereignisses aufgebraucht? Dann entscheidet die Spielleitung. */
export const oxygenOut = (s: Pick<View, 'phase' | 'ship'>) => s.ship.oxygen <= 0 && !['lobby', 'lessons', 'done'].includes(s.phase)

/**
 * Ereignis 2: Die direkte Leitung zwischen Maschinenraum und den Werkstätten ist zerstört, bis das Hitzeschild sitzt.
 * Brücke und Kommunikationsdeck erreichen weiterhin alle, auch wenn dasselbe Team noch andere Rollen hat.
 */
export function lineCut(s: { phase: View['phase']; roleOwner: View['roleOwner']; teams: { id: string }[]; e2: { repaired: boolean } }, from: string, to: string): boolean {
  if (s.phase !== 'e2' || s.e2.repaired || from === GM || to === GM) return false
  const plays = (id: string, roles: RoleId[]) => roles.some((r) => s.roleOwner[r] === id)
  if (to === ALL) return plays(from, ['S6']) && s.teams.some((t) => t.id !== from && lineCut(s, from, t.id))
  if (plays(from, ['LS', 'S5']) || plays(to, ['LS', 'S5'])) return false
  return (plays(from, ['S6']) && plays(to, WORKSHOPS)) || (plays(to, ['S6']) && plays(from, WORKSHOPS))
}

/** Sind alle Teile eingebaut, aber der Rahmen ist nicht dicht? Dann der Anteil der richtig gedeckten Fläche in Prozent. */
export function shieldGap(placed: Record<string, Placement>) {
  if (MODULES.some((m) => !placed[m.id])) return null
  const { complete, ratio } = shieldCoverage(MODULES.map((m) => piecePolygon(m.kind, placed[m.id])))
  return complete ? null : Math.floor(ratio * 100)
}
