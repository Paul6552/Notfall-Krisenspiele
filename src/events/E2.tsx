import { useState } from 'react'
import type { MouseEvent } from 'react'
import { benchNo, E2_BRIDGE, E2_STORY, MODULES, PLAN_SIZES, planLines, ROLES, WORKSHOPS } from '../game/content/flugZumMars'
import { decryptPlan, MAX_KEY, scrambledLines } from '../game/cipher'
import { cornerOrder, FRAME_H, FRAME_W, piecePolygon } from '../game/geometry'
import type { Pt } from '../game/geometry'
import { shieldGap } from '../game/status'
import type { PieceKind, Placement } from '../game/types'
import { Notice } from '../screens/shared'
import type { PanelProps } from './types'
import { Workshop } from './Workshop'

const COLORS: Record<PieceKind, string> = { L: '#e0a43a', M: '#4fb3a5', S: '#d9705a', Q: '#8fa8e8', P: '#b98ad9' }
/** Lichtkante und Verlauf, damit die Teile wie Kacheln wirken. Die Farben bleiben eindeutig. */
const TileDefs = () => (
  <defs>
    {Object.entries(COLORS).map(([k, c]) => (
      <linearGradient key={k} id={`v-tile-${k}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={`color-mix(in srgb, ${c} 78%, #fff)`} /><stop offset=".5" stopColor={c} /><stop offset="1" stopColor={`color-mix(in srgb, ${c} 74%, #000)`} /></linearGradient>
    ))}
  </defs>
)
const tile = (kind: PieceKind) => `url(#v-tile-${kind})`
const pts = (p: number[][]) => p.map((q) => q.join(',')).join(' ')

export function E2({ view, role, act }: PanelProps) {
  const repaired = view.e2.repaired && <Notice tone="good">Hitzeschild repariert. Der Sauerstoffverlust ist gestoppt.</Notice>
  if (role === 'LS') {
    return (
      <div className="stack">
        <p className="briefing">{E2_BRIDGE.situation}</p>
        <p>{E2_STORY}</p>
        {repaired}
        <h3>Reparatur-Protokoll (nicht teilen)</h3>
        <p>{E2_BRIDGE.target}</p>
        <Target view={view} />
        <p>{E2_BRIDGE.start}</p>
        <p>Entschlüsselungscode: <strong className="key">{view.docs.e2CipherShift}</strong></p>
        {view.e2.planSent ? <Notice tone="good">Bauplan gesendet. Auch Außeneinsatz hat das Zielbild bekommen.</Notice> : <button className="btn primary" onClick={() => act({ type: 'e2SendPlan' })}>{E2_BRIDGE.button}</button>}
        <details>
          <summary>Bauplan im Klartext (nicht teilen)</summary>
          <ul className="plan">{view.docs.e2PlanText?.map((l) => <li key={l}>{l}</li>)}</ul>
        </details>
      </div>
    )
  }
  if (role === 'S6') return <Decoder view={view} role={role} act={act} />
  if (role === 'S1') return <Assembly view={view} role={role} act={act} />
  if (WORKSHOPS.includes(role)) return <div className="stack">{repaired}<Workshop view={view} role={role} act={act} /></div>
  return <div className="stack">{repaired}<Routing view={view} /></div>
}

/** Kommunikationsdeck: kennt als Einziges die Werkbank zu jeder Modulnummer. */
function Routing({ view }: { view: PanelProps['view'] }) {
  return (
    <>
      <p>{E2_STORY}</p>
      <p>Maschinenraum meldet euch Modulnummer, Form und Maße. Sucht das Modul in der Verteilerliste und gebt Form und Maße an die richtige Werkbank weiter. <strong>Antwortet Maschinenraum auf jedes Modul und wiederholt dabei die Maße</strong>, sonst kommt das nächste nicht. Die Liste selbst bleibt bei euch.</p>
      <h3>Verteilerliste (nicht teilen)</h3>
      <div className="table-scroll">
        <table className="data routing">
          <thead><tr><th>Bauplan</th><th>Geht an</th><th>Werkbank</th><th>Stand</th></tr></thead>
          <tbody>
            {view.docs.e2Routing?.map((r) => (
              <tr key={r.id}>
                <th>{r.no}</th>
                <td>{ROLES[r.owner].section}</td>
                <td>{r.bench}</td>
                <td>{view.e2.built[r.id] ? <span className="tag good">Geliefert</span> : <span className="tag">Offen</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Decoder({ view }: PanelProps) {
  const [key, setKey] = useState(0)
  const cipher = view.docs.e2CipherPlan
  if (!cipher) return <><p>{E2_STORY}</p><Notice>Wartet auf den verschlüsselten Bauplan der Brücke.</Notice></>
  const plan = decryptPlan(cipher, key, PLAN_SIZES.length)
  const lines = key ? planLines(plan.kinds, plan.size) : scrambledLines(MODULES.length)
  return (
    <div className="stack">
      <p>{E2_STORY}</p>
      <p>Entschlüsselt den Plan mit dem Entschlüsselungscode der Brücke. Gebt dann Modulnummer, Form und Maße an das Kommunikationsdeck weiter, <strong>pro Funkspruch nur ein Modul</strong>. Das nächste erst, wenn das Kommunikationsdeck geantwortet hat. Nur das Kommunikationsdeck weiß, welche Werkbank welches Modul baut.</p>
      <Notice tone="warn">Durchprobieren hilft nicht: Jeder Code ergibt einen Plan, der echt aussieht. Nur mit dem Code der Brücke stimmen Formen und Maße.</Notice>
      <label htmlFor="key">Entschlüsselungscode: <strong>{key || 'noch nicht eingestellt'}</strong></label>
      <input id="key" type="range" min={0} max={MAX_KEY} value={key} onChange={(e) => setKey(Number(e.target.value))} />
      <ul className="plan">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
  )
}

function Target({ view }: { view: PanelProps['view'] }) {
  const target = view.docs.e2Solution
  if (!target) return null
  return (
    <figure className="target-img">
      <svg viewBox={`-0.1 -0.1 ${FRAME_W + 0.2} ${FRAME_H + 0.2}`}>
        <TileDefs />
        {target.map((t, i) => <polygon key={i} points={pts(t.pts)} fill={tile(t.kind)} stroke="#0b1622" strokeWidth={0.04} />)}
      </svg>
      <figcaption>Zielbild: Doppel-Hitzeschild, 24 x 12 cm</figcaption>
    </figure>
  )
}

const label = (m: (typeof MODULES)[number]) => `${ROLES[m.owner].section} ${benchNo(m)}`

/** Falsch geschnittenes Teil so, wie es gezeichnet wurde, passend für das kleine Bild. */
function drawn(points: Pt[]) {
  const shape = cornerOrder(points).map((i) => points[i])
  const [x0, y0] = [Math.min(...shape.map((p) => p[0])), Math.min(...shape.map((p) => p[1]))]
  const scale = 4 / Math.max(12, ...shape.map((p) => Math.max(p[0] - x0, p[1] - y0)))
  return shape.map(([x, y]) => [(x - x0) * scale, (y - y0) * scale])
}

function Assembly({ view, act }: PanelProps) {
  const [selected, setSelected] = useState<string | null>(null)
  const [rot, setRot] = useState(0)
  const [flip, setFlip] = useState(false)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const { built, placed, repaired } = view.e2
  const gap = repaired ? null : shieldGap(placed)

  const delivered = MODULES.filter((m) => built[m.id])
  const tray = delivered.filter((m) => !placed[m.id])
  const kind = MODULES.find((m) => m.id === selected)?.kind

  const cell = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: Math.floor(((e.clientX - r.left) / r.width) * FRAME_W), y: Math.floor(((e.clientY - r.top) / r.height) * FRAME_H) }
  }
  const fit = (c: { x: number; y: number }, k: PieceKind): Placement => {
    const poly = piecePolygon(k, { x: 0, y: 0, rot, flip })
    const w = Math.max(...poly.map((p) => p[0]))
    const h = Math.max(...poly.map((p) => p[1]))
    return { x: Math.min(c.x, FRAME_W - w), y: Math.min(c.y, FRAME_H - h), rot, flip }
  }
  const place = (e: MouseEvent<SVGSVGElement>) => {
    if (!selected || !kind) return
    act({ type: 'e2Place', module: selected, placement: fit(cell(e), kind) })
    setSelected(null)
  }

  return (
    <div className="stack">
      {repaired && <Notice tone="good">Hitzeschild repariert. Der Sauerstoffverlust ist gestoppt.</Notice>}
      <p>{E2_STORY}</p>
      <p>Fügt alle 14 Teile zum Doppel-Hitzeschild zusammen. Teil auswählen, drehen und im Rahmen auf die gewünschte Stelle tippen. Ein Tipp auf ein eingebautes Teil nimmt es wieder heraus.</p>
      <Target view={view} />
      <svg className="frame" data-testid="shield-frame" viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} onClick={place} onMouseMove={(e) => setHover(cell(e))} onMouseLeave={() => setHover(null)}>
        <TileDefs />
        {Array.from({ length: FRAME_W + 1 }, (_, x) => <line key={`x${x}`} x1={x} x2={x} y1={0} y2={FRAME_H} className="grid-line" />)}
        {Array.from({ length: FRAME_H + 1 }, (_, y) => <line key={`y${y}`} y1={y} y2={y} x1={0} x2={FRAME_W} className="grid-line" />)}
        {MODULES.filter((m) => placed[m.id]).map((m) => (
          <polygon
            key={m.id}
            points={pts(piecePolygon(m.kind, placed[m.id]))}
            fill={tile(m.kind)}
            stroke="#0b1622"
            strokeWidth={0.04}
            onClick={(e) => { if (!selected && !repaired) { e.stopPropagation(); act({ type: 'e2Remove', module: m.id }) } }}
          />
        ))}
        {selected && kind && hover && <polygon points={pts(piecePolygon(kind, fit(hover, kind)))} fill={COLORS[kind]} opacity={0.5} pointerEvents="none" />}
      </svg>
      {gap !== null && <Notice tone="warn">Alle 14 Teile sind eingebaut, aber das Schild ist noch nicht dicht: Erst {gap} % der Fläche sitzen richtig, es gibt Lücken und Überlappungen. Nehmt falsch liegende Teile mit einem Tipp heraus und vergleicht mit dem Zielbild.</Notice>}
      <div className="row wrap">
        <button className="btn small" onClick={() => setRot((rot + 1) % 4)}>Drehen ↻</button>
        <button className="btn small" onClick={() => setFlip(!flip)}>Spiegeln ⇋</button>
        <span className="muted small">{Object.keys(placed).length} von {MODULES.length} eingebaut</span>
      </div>
      <h3>Gelieferte Teile</h3>
      {delivered.length === 0 && <p className="muted">Noch keine Teile geliefert.</p>}
      <div className="tray">
        {tray.map((m) => {
          const b = built[m.id]
          const poly = piecePolygon(m.kind, { x: 0, y: 0, rot: selected === m.id ? rot : 0, flip: selected === m.id && flip })
          return (
            <div className={`tray-item ${selected === m.id ? 'selected' : ''}`} key={m.id}>
              <button aria-label={`Teil ${label(m)} auswählen`} disabled={!b.ok} onClick={() => setSelected(selected === m.id ? null : m.id)}>
                <svg viewBox="-0.1 -0.1 4.2 4.2"><polygon points={pts(b.ok || !b.points ? poly : drawn(b.points))} fill={b.ok ? COLORS[m.kind] : '#667'} /></svg>
                <span>{label(m)}</span>
              </button>
              {!b.ok && (
                <>
                  <span className="tag bad">Maße falsch</span>
                  <button className="btn small ghost" onClick={() => act({ type: 'e2Reject', module: m.id })}>Zurückweisen</button>
                </>
              )}
            </div>
          )
        })}
      </div>
      <p className="muted small">Die Zahl neben dem Team ist seine Werkbank. Stimmen die Maße nicht, weist das Teil zurück. Die Werkbank schneidet es dann neu.</p>
    </div>
  )
}
