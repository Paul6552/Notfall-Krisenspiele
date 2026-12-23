import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { placeOf, useBackdrop } from '../app/backdrop'
import { E3_DIFFS, E3_STORM_SECTORS, PHASE_INFO, ROLES, SECTOR_ORDER, SHIP_LABELS, roleLabel } from '../game/content/flugZumMars'
import { Lessons } from '../events/Lessons'
import { project } from '../game/projection'
import { advanceWarnings, stormReportCorrect } from '../game/reducer'
import { leaking, oxygenOut } from '../game/status'
import { GM, PHASES, ROLE_IDS } from '../game/types'
import type { Action, GameState, ShipStatus, View } from '../game/types'
import { ShipScene } from '../ship/Ship'
import { Chat } from './Chat'
import { Banners, HitAlert, RoleWorkspace, StatusBar } from './GameRoom'
import { Notice } from './shared'

const download = (state: GameState) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `spielstand-${state.code}.json`
  a.click()
  URL.revokeObjectURL(url)
}

const labReport = (report: string[] | null) =>
  !report
    ? `Labor-Meldung: noch keine (richtig wären ${E3_STORM_SECTORS.join(', ')})`
    : stormReportCorrect(report)
      ? `Labor-Meldung: ${report.join(', ')} – richtig ✅`
      : `Labor-Meldung: ${report.join(', ')} – falsch ❌ (richtig wären ${E3_STORM_SECTORS.join(', ')})`

function progress(view: View, state: GameState): string[] {
  switch (view.phase) {
    case 'e1': return [`Beantwortete Fragen: ${Object.keys(state.e1.answers).length} von 5`, `Entscheidung: ${state.e1.decision ?? 'offen'}`]
    case 'e2': return [`Bauplan gesendet: ${state.e2.planSent ? 'ja' : 'nein'}`, `Geliefert: ${Object.keys(state.e2.built).length} von 14`, `Eingebaut: ${Object.keys(state.e2.placed).length} von 14`, `Repariert: ${state.e2.repaired ? 'ja' : 'nein'}`]
    case 'e3': return [`Position: Spalte ${state.e3.pos.x + 1}, Zeile ${state.e3.pos.y + 1}`, `Kollisionen: ${state.e3.collisions}`, `Sturmfelder: ${state.e3.stormHits}`, `Durchquert: ${state.e3.arrived ? 'ja' : 'nein'}`, labReport(state.e3.stormReport), `Funkmast: ${state.e3.found.mast.length} von ${E3_DIFFS.mast.length}`, `Schaltpult: ${state.e3.found.panel.length} von ${E3_DIFFS.panel.length}`, `Crew-Meldung per Funk: ${state.e3.emojiStatement ? 'ja' : 'nein'}`]
    case 'e4': return [`Notkanal: ${state.comms.net === 'backup' ? 'aktiv' : 'nicht aktiv'}`, `Angemeldet: ${state.e4.checkedIn.length} von ${state.teams.length}`]
    case 'e5': return [`Abgeschaltete Geräte: ${state.e5.off.length}`, `Bestätigt: ${state.e5.confirmed ? 'ja' : 'nein'}`]
    case 'e6': return [`Neustart: ${state.e6.done ? 'fertig' : state.comms.silence ? 'läuft' : 'nicht gestartet'}`, `Unterbrechungen: ${state.e6.interrupts}`]
    case 'e7': return [`Gesendete Sektoren-Codes: ${SECTOR_ORDER.filter((r) => state.e7.sent[r]).length} von 6`, `Versuche übrig: ${state.e7.attempts}`, `Gelandet: ${state.e7.landed ? 'ja' : 'nein'}`]
    default: return []
  }
}

/** Eigener Dialog statt window.confirm: Der würde den Browser anhalten und damit auch Herzschlag und Speichern. */
function ConfirmDialog({ title, yes, danger, children, onCancel, onConfirm }: { title: string; yes: string; danger?: boolean; children: ReactNode; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    cancel.current?.focus()
  }, [])
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" onCancel={onCancel}>
      <div className="stack">
        <h2 id="confirm-title">{title}</h2>
        {children}
        <div className="row wrap between">
          <button ref={cancel} className="btn" onClick={onCancel}>Abbrechen</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>{yes}</button>
        </div>
      </div>
    </dialog>
  )
}

function ConfirmAdvance({ state, onCancel, onConfirm }: { state: GameState; onCancel: () => void; onConfirm: () => void }) {
  const next = PHASES[PHASES.indexOf(state.phase) + 1]
  const warnings = advanceWarnings(state)
  return (
    <ConfirmDialog title={`Wirklich weiter zu „${PHASE_INFO[next].short}“?`} yes={`Ja, weiter zu ${PHASE_INFO[next].short}`} onCancel={onCancel} onConfirm={onConfirm}>
      <p>Alle Teams wechseln sofort in den nächsten Schritt. Das lässt sich nicht rückgängig machen.</p>
      {warnings.length > 0 ? (
        <Notice tone="warn">
          <strong>Noch offen in „{PHASE_INFO[state.phase].short}“:</strong>
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </Notice>
      ) : state.phase !== 'checkin' && <Notice tone="good">Alle Aufgaben dieses Schritts sind erledigt.</Notice>}
    </ConfirmDialog>
  )
}

/** Bei 0 % Sauerstoff entscheidet die Spielleitung: nachgeben oder beenden. */
function OxygenDecision({ state, act }: { state: GameState; act: (a: Action) => void }) {
  const [ending, setEnding] = useState(false)
  const minutes = (pct: number) => `${String((pct / 100) * PHASE_INFO.e2.minutes).replace('.', ',')} min`
  return (
    <div className="notice bad stack" role="alert">
      <p><strong>Sauerstoff aufgebraucht.</strong> Gebt mehr Sauerstoff oder beendet das Spiel. Die Teams arbeiten weiter, bis ihr entscheidet.</p>
      <div className="row wrap">
        {[10, 25, 50].map((n) => <button key={n} className="btn small" onClick={() => act({ type: 'addOxygen', amount: n })}>+{n} %{leaking(state) && ` (${minutes(n)})`}</button>)}
        <button className="btn small danger" onClick={() => setEnding(true)}>Spiel beenden</button>
      </div>
      {ending && (
        <ConfirmDialog title="Das Spiel wirklich beenden?" yes="Ja, Spiel beenden" danger onCancel={() => setEnding(false)} onConfirm={() => { setEnding(false); act({ type: 'endMission' }) }}>
          <p>Die Mission gilt als gescheitert. Alle Teams wechseln sofort zu „Lessons Learned“, die übrigen Ereignisse entfallen. Das lässt sich nicht rückgängig machen.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

export function Console({ state, act, error }: { state: GameState; act: (a: Action) => void; error: { message: string } | null }) {
  useBackdrop(placeOf(state.phase), 0.84)
  const view = useMemo(() => project(state, GM), [state])
  const [reveal, setReveal] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const paused = Boolean(state.pausedAt)
  const next = PHASES[PHASES.indexOf(state.phase) + 1]
  const debrief = state.phase === 'lessons' || state.phase === 'done'

  const adjust = (key: keyof ShipStatus, delta: number) => act({ type: 'adjustShip', key, delta })

  return (
    <div className="room-layout console">
      <StatusBar view={view} />
      <HitAlert view={view} />
      <aside className="ship-col">
        <ShipScene
          teams={state.teams}
          teamCount={state.teamCount}
          roleOwner={state.roleOwner}
          phase={state.phase}
          ignition={state.phase === 'e1' && state.e1.decision === 'go'}
          landed={state.e7.landed}
          alert={state.phase === 'e2' && !state.e2.repaired}
        />
      </aside>
      <div className="work stack">
        <section className="card stack">
          <h2>Spielleitung</h2>
          <Banners view={view} />
          {error && <Notice tone="bad">{error.message}</Notice>}
          <p className="briefing">{[PHASE_INFO[state.phase].briefing, PHASE_INFO[state.phase].gmHint].filter(Boolean).join(' ')}</p>
          {progress(view, state).length > 0 && <ul className="progress">{progress(view, state).map((p) => <li key={p}>{p}</li>)}</ul>}
          {state.phase !== 'checkin' && (
            <details>
              <summary>Schiffswerte korrigieren</summary>
              <div className="adjust">
                {(['hull', 'oxygen', 'morale', 'timeBuffer'] as const).map((k) => (
                  <div className="row" key={k}>
                    <span>{SHIP_LABELS[k]}</span>
                    <button className="btn small" onClick={() => adjust(k, -5)}>−5</button>
                    <button className="btn small" onClick={() => adjust(k, 5)}>+5</button>
                  </div>
                ))}
              </div>
            </details>
          )}
          {state.phase === 'e6' && (
            <label className="field">Dauer des Neustarts (Sekunden)
              <input type="number" min={10} value={state.settings.restartSeconds} onChange={(e) => act({ type: 'setSettings', settings: { restartSeconds: Math.max(10, Number(e.target.value)) } })} />
            </label>
          )}
          <button className="btn small ghost" onClick={() => download(state)}>Spielstand als Datei sichern</button>
        </section>

        {debrief && <section className="card"><Lessons view={view} act={act} /></section>}

        {!debrief && state.phase !== 'checkin' && (
          <section className="card">
            <div className="row between">
              <h2>Rollenansichten und Lösungen</h2>
              <button className="btn small" aria-expanded={reveal} onClick={() => setReveal(!reveal)}>{reveal ? 'Verbergen' : 'Anzeigen'}</button>
            </div>
            {reveal ? (
              <>
                <Notice tone="warn">Hier seht ihr geheime Daten aller Rollen und könnt für ein Team eingreifen.</Notice>
                {view.docs.landingCode && <p>Lande-Code: <strong className="mono">{view.docs.landingCode}</strong></p>}
                <RoleWorkspace view={view} roles={[...ROLE_IDS]} act={act} />
              </>
            ) : <p className="muted small">Verdeckt, damit niemand versehentlich Lösungen sieht.</p>}
          </section>
        )}

        <section className="card">
          <h2>Besetzung</h2>
          <ul className="team-list">
            {state.teams.map((t) => (
              <li key={t.id}>
                <span><span className={`dot ${t.online ? 'on' : ''}`} /> {t.name}</span>
                <span className="muted small">{ROLE_IDS.filter((r) => state.roleOwner[r] === t.id).map((r) => ROLES[r].code).join(', ')}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">{ROLE_IDS.map(roleLabel).join(' · ')}</p>
        </section>
      </div>
      <aside className="side-col">
        <Chat view={view} act={act} error={error} />
        <section className="card flow">
          <h2>Ablauf</h2>
          {oxygenOut(state) && <OxygenDecision state={state} act={act} />}
          {state.failure && <button className="btn" onClick={() => act({ type: 'clearFailure' })}>Scheitern aufheben und weiterspielen</button>}
          {state.phase === 'e6' && state.comms.silence && <button className="btn danger" onClick={() => act({ type: 'flagViolation' })}>Verstoß erfassen</button>}
          <div className="row">
            <button className="btn" onClick={() => act({ type: paused ? 'resume' : 'pause' })}>{paused ? 'Fortsetzen' : 'Pausieren'}</button>
            {next && <button className="btn primary grow" onClick={() => setConfirming(true)}>Weiter: {PHASE_INFO[next].short}</button>}
          </div>
        </section>
      </aside>
      {confirming && next && (
        <ConfirmAdvance
          state={state}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            act({ type: 'advance' })
          }}
        />
      )}
    </div>
  )
}
