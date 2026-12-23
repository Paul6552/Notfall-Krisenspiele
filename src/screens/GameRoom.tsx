import { useEffect, useState } from 'react'
import { placeOf, useBackdrop } from '../app/backdrop'
import { clock, useNow } from '../app/hooks'
import { E1 } from '../events/E1'
import { E2 } from '../events/E2'
import { E3 } from '../events/E3'
import { E4, E5, E6 } from '../events/E4toE6'
import { E7 } from '../events/E7'
import { Lessons } from '../events/Lessons'
import type { PanelProps } from '../events/types'
import { PHASE_INFO, ROLES, SHIP_LABELS, TOTAL_MINUTES, formatDuration } from '../game/content/flugZumMars'
import { notStarted, oxygenOut } from '../game/status'
import { GM } from '../game/types'
import type { Action, RoleId, ShipStatus, View } from '../game/types'
import { ShipScene } from '../ship/Ship'
import { Chat } from './Chat'
import { Notice } from './shared'

const GAUGES: { key: keyof ShipStatus; unit: string; max: number }[] = [
  { key: 'hull', unit: '%', max: 100 },
  { key: 'oxygen', unit: '%', max: 100 },
  { key: 'morale', unit: '%', max: 100 },
  { key: 'timeBuffer', unit: ' min', max: 30 },
]

export function StatusBar({ view, offset = 0 }: { view: View; offset?: number }) {
  const now = useNow(offset)
  const info = PHASE_INFO[view.phase]
  const elapsed = notStarted(view) ? 0 : (view.pausedAt ?? now) - view.phaseStartedAt - view.pausedMs
  const over = info.minutes > 0 && elapsed > info.minutes * 60_000
  return (
    <div className="statusbar">
      <div>
        <p className="eyebrow">{view.code} · Gesamt {formatDuration(TOTAL_MINUTES)}</p>
        <h1 data-testid="phase-title">{info.title}</h1>
      </div>
      {info.minutes > 0 && (
        <div className={`timer ${over ? 'over' : ''}`} title="Richtwert, die Spielleitung startet das nächste Ereignis">
          {view.pausedAt ? 'Pause' : clock(elapsed)} <span>/ {info.minutes} min</span>
        </div>
      )}
      <div className="gauges">
        {GAUGES.map((g) => {
          const v = view.ship[g.key]
          return (
            <div key={g.key} className={`gauge ${v / g.max < 0.34 ? 'low' : ''}`}>
              <span>{SHIP_LABELS[g.key]}</span>
              <strong data-testid={`gauge-${g.key}`}>{v}{g.unit}</strong>
              <div className="gauge-bar"><i style={{ width: `${Math.min(100, (v / g.max) * 100)}%` }} /></div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** So lange bleibt der Alarm nach einem Asteroidentreffer stehen. */
const HIT_ALERT_MS = 8000

/** Rahmen mit Hinweis für alle, wenn die ARES 1 in Ereignis 3 einen Meteoriten trifft (rot) oder in den Sturm fliegt (violett). */
export function HitAlert({ view, offset = 0 }: { view: View; offset?: number }) {
  const now = useNow(offset)
  const last = view.phase === 'e3' ? view.e3.lastHit : null
  if (!last || now - last.at > HIT_ALERT_MS) return null
  return (
    <div className={`hit-alert ${last.kind}`} key={last.at}>
      <div className="hit-alert-msg" role="alert">
        {last.kind === 'rock'
          ? '☄️ Meteorit getroffen! Die ARES 1 ist beschädigt (Hülle −5 %).'
          : '⚡ Ionensturm! Die Triebwerke setzen aus, der restliche Schub ist verloren (Moral −3 %).'}
      </div>
    </div>
  )
}

function RolePanel(props: PanelProps) {
  const { view, role } = props
  switch (view.phase) {
    case 'checkin':
      return (
        <div className="stack">
          <h3>{ROLES[role].section} – {ROLES[role].code} {ROLES[role].skkm}</h3>
          <p>{ROLES[role].game}</p>
          <p className="muted">Im Stab: {ROLES[role].skkmText}</p>
        </div>
      )
    case 'e1': return <E1 {...props} />
    case 'e2': return <E2 {...props} />
    case 'e3': return <E3 {...props} />
    case 'e4': return <E4 {...props} />
    case 'e5': return <E5 {...props} />
    case 'e6': return <E6 {...props} />
    case 'e7': return <E7 {...props} />
    default: return null
  }
}

export function RoleWorkspace({ view, roles, act, clockOffset }: { view: View; roles: RoleId[]; act: (a: Action) => void; clockOffset?: number }) {
  const [picked, setPicked] = useState<RoleId | null>(null)
  const role = picked && roles.includes(picked) ? picked : roles[0]
  if (!role) return null
  return (
    <>
      {roles.length > 1 && (
        <div className="tabs" role="tablist" aria-label="Rollen">
          {roles.map((r) => <button key={r} role="tab" aria-selected={r === role} onClick={() => setPicked(r)}>{ROLES[r].section} <span>{ROLES[r].code}</span></button>)}
        </div>
      )}
      <RolePanel key={role} view={view} role={role} act={act} clockOffset={clockOffset} />
    </>
  )
}

export function Banners({ view }: { view: View }) {
  const rule = PHASE_INFO[view.phase].rule
  return (
    <>
      {view.pausedAt && <Notice tone="warn">Die Übung ist pausiert. Die Uhr steht, bis die Spielleitung fortsetzt.</Notice>}
      {view.failure && <Notice tone="bad"><strong>Mission gescheitert.</strong> {view.failure} Die Spielleitung entscheidet, wie es weitergeht.</Notice>}
      {view.me !== GM && oxygenOut(view) && <Notice tone="bad"><strong>Der Sauerstoff ist aufgebraucht.</strong> Die Spielleitung entscheidet, wie es weitergeht. Arbeitet bis dahin weiter.</Notice>}
      {rule && <Notice tone="warn">{rule}</Notice>}
    </>
  )
}

export function GameRoom({ view, act, error, clockOffset }: { view: View; act: (a: Action) => void; error: { message: string; at: number } | null; clockOffset?: number }) {
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => {
    if (!error) return
    setToast(error.message)
    const id = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(id)
  }, [error])

  // Ein neues Ereignis beginnt oben, egal wie weit im vorigen gescrollt war.
  // Klammern nötig: Neuere Browser geben hier ein Promise zurück, das React für eine Aufräumfunktion hielte.
  useEffect(() => { void scrollTo(0, 0) }, [view.phase])

  useBackdrop(placeOf(view.phase), 0.84)

  const info = PHASE_INFO[view.phase]
  const debrief = view.phase === 'lessons' || view.phase === 'done'
  return (
    <div className="room-layout">
      <StatusBar view={view} offset={clockOffset} />
      <HitAlert view={view} offset={clockOffset} />
      <aside className="ship-col">
        <ShipScene
          teams={view.teams}
          teamCount={view.teamCount}
          roleOwner={view.roleOwner}
          phase={view.phase}
          me={view.me}
          ignition={view.phase === 'e1' && view.e1.decision === 'go'}
          landed={view.e7.landed}
          alert={view.phase === 'e2' && !view.e2.repaired}
        />
      </aside>
      <section className="work card">
        <Banners view={view} />
        <p className="briefing">{info.briefing}</p>
        {debrief ? <Lessons view={view} act={act} /> : <RoleWorkspace view={view} roles={view.myRoles} act={act} clockOffset={clockOffset} />}
      </section>
      <Chat view={view} act={act} error={error} />
      {toast && <div className="toast" role="alert">{toast}</div>}
    </div>
  )
}
