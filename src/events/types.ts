import type { Action, RoleId, View } from '../game/types'

export interface PanelProps {
  view: View
  role: RoleId
  act: (a: Action) => void
  /** Abstand der eigenen Uhr zur Uhr der Spielleitung in Millisekunden. */
  clockOffset?: number
}
