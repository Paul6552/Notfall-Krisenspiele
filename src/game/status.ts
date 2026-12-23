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

/** „Modul 07“ oder „Modul 3, 10 und 12“. Die zweite Gruppe ist der Rest der Aufzählung, Maße wie „und 8,5“ zählen nicht dazu. */
const MODULE_REF = /modul[a-zäöü]*\s*(?:nr\.?|nummer)?\s*(\d{1,2})((?:\s*,\s*\d{1,2})*\s*(?:und|\+|&|bis)\s*\d{1,2}(?!\d|[.,]\d|\s*cm))?/gi
const SHAPE = /dreieck|quadrat|parallelogramm/gi
const NUMBER = /\d+(?:[.,]\d+)?/g

/**
 * Wie viele Module beschreibt ein Funkspruch? 0: keine Maße, 1: eines, 2: mehrere.
 * Ein Modul braucht höchstens vier Zahlen: Nummer, zwei Maße und den Winkel. Mehr verrät einen längeren Teil des Plans.
 */
export function modulesInText(text: string): 0 | 1 | 2 {
  const numbers = text.match(NUMBER)?.length ?? 0
  const shapes = text.match(SHAPE)?.length ?? 0
  const named = [...text.matchAll(MODULE_REF)].reduce((n, m) => n + 1 + (m[2]?.match(NUMBER)?.length ?? 0), 0)
  const sizes = numbers - named
  if (!(shapes && numbers) && !(named && sizes > 0) && sizes < 2) return 0
  return named > 1 || (shapes > 1 && numbers > 1) || numbers > 4 ? 2 : 1
}

type RadioState = Parameters<typeof lineCut>[0] & Pick<View, 'chat' | 'phaseStartedAt'> & { e2: { planSent: boolean; repaired: boolean } }

/**
 * Ereignis 2: Maschinenraum darf je Funkspruch nur ein Modul durchgeben, egal an wen. Sonst hätte der Empfänger den ganzen Plan auf einmal.
 * Hat ein Team selbst Maschinenraum und Kommunikationsdeck, gibt es nichts durchzugeben.
 */
export const oneModuleOnly = (s: Omit<RadioState, 'chat' | 'phaseStartedAt'>, from: string, to: string) =>
  s.phase === 'e2' && s.e2.planSent && !s.e2.repaired && from !== GM && to !== GM && s.roleOwner.S6 === from && s.roleOwner.S5 !== from

/** Hat Maschinenraum diesem Empfänger ein Modul gemeldet und noch keine Antwort? Auch die Spielleitung kann antworten, damit niemand feststeckt. */
export function awaitingReply(s: RadioState, from: string, to: string): boolean {
  if (!oneModuleOnly(s, from, to)) return false
  const sent = s.chat.filter((m) => m.from === from && m.to === to && !m.kind && m.ts >= s.phaseStartedAt && modulesInText(m.text) > 0).at(-1)
  if (!sent) return false
  return !s.chat.some((m) => m.id > sent.id && m.from !== from && m.kind !== 'system' && (m.to === from || m.to === ALL) && (to === ALL || m.from === to || m.from === GM))
}

/** Sind alle Teile eingebaut, aber der Rahmen ist nicht dicht? Dann der Anteil der richtig gedeckten Fläche in Prozent. */
export function shieldGap(placed: Record<string, Placement>) {
  if (MODULES.some((m) => !placed[m.id])) return null
  const { complete, ratio } = shieldCoverage(MODULES.map((m) => piecePolygon(m.kind, placed[m.id])))
  return complete ? null : Math.floor(ratio * 100)
}
