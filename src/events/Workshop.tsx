import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { benchNo, E2_STORY, MODULES, PLATE } from '../game/content/flugZumMars'
import { cornerOrder, measure } from '../game/geometry'
import type { Pt } from '../game/geometry'
import { Notice } from '../screens/shared'
import type { PanelProps } from './types'

const SNAP = 0.25
const CUT_MS = 900
const LETTERS = ['A', 'B', 'C', 'D']
/** Zeichnungen bleiben erhalten, wenn ein Team zwischen seinen Rollen wechselt. */
const drafts = new Map<string, Pt[]>()

const cm = (n: number) => n.toFixed(2).replace('.', ',')
const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))
const snap = ([x, y]: Pt): Pt => [clamp(Math.round(x / SNAP) * SNAP, PLATE.w), clamp(Math.round(y / SNAP) * SNAP, PLATE.h)]
const path = (pts: Pt[]) => `M${pts.map((p) => p.join(' ')).join('L')}Z`

/** Werkstatt von Labor, Antrieb und Versorgung: Teile zeichnen, ausschneiden, liefern. */
export function Workshop({ view, role, act }: PanelProps) {
  const benches = MODULES.filter((m) => m.owner === role)
  const [bench, setBench] = useState(benches[0].id)
  const [, redraw] = useState(0)
  /** Schon einmal geliefert. Fehlt das Teil danach wieder, hat Außeneinsatz es zurückgewiesen. */
  const [sent, setSent] = useState<string[]>([])
  const [reopened, setReopened] = useState<string | null>(null)
  const [cutting, setCutting] = useState<string | null>(null)

  const key = `${view.code}/${bench}`
  const built = view.e2.built[bench]
  const locked = view.e2.repaired || cutting === bench || Boolean(built && reopened !== bench)
  const points = (built && reopened !== bench ? built.points : drafts.get(key)) ?? []
  const change = (next: Pt[]) => { drafts.set(key, next); redraw((n) => n + 1) }
  const rejected = !built && sent.includes(bench) && cutting !== bench

  const cut = () => {
    const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : CUT_MS
    setCutting(bench)
    setTimeout(() => {
      act({ type: 'e2Build', module: bench, points })
      setSent((s) => [...new Set([...s, bench])])
      setReopened(null)
      setCutting(null)
    }, wait)
  }
  const reopen = () => {
    if (built?.points) drafts.set(key, built.points)
    setReopened(bench)
  }

  return (
    <div className="stack">
      <p>{E2_STORY}</p>
      <p>Schneidet eure Teile am Schneidetisch und liefert sie an Außeneinsatz. Form, Maße und Werkbank nennt euch das Kommunikationsdeck.</p>
      <div className="tabs benches" role="tablist" aria-label="Werkbänke">
        {benches.map((m) => (
          <button key={m.id} role="tab" aria-selected={m.id === bench} onClick={() => setBench(m.id)}>
            Werkbank {benchNo(m)} {view.e2.built[m.id] && <span className="done" title="Geliefert">✓</span>}
          </button>
        ))}
      </div>
      {rejected && <Notice tone="warn">Außeneinsatz hat dieses Teil zurückgewiesen. Prüft Form und Maße und schneidet es neu.</Notice>}
      <CuttingTable key={bench} points={points} onChange={change} locked={locked} cutting={cutting === bench} />
      <div className="row wrap">
        {built && reopened !== bench ? (
          <>
            <span className="tag good">Geliefert</span>
            {!view.e2.repaired && <button className="btn small" onClick={reopen}>Neu schneiden</button>}
          </>
        ) : (
          <>
            <button className="btn primary" disabled={points.length < 3 || locked} onClick={cut}>{cutting === bench ? 'Wird geschnitten …' : 'Ausschneiden und liefern'}</button>
            <button className="btn small ghost" disabled={!points.length || locked} onClick={() => change(points.slice(0, -1))}>Letzte Ecke entfernen</button>
            <button className="btn small ghost" disabled={!points.length || locked} onClick={() => change([])}>Platte leeren</button>
          </>
        )}
      </div>
    </div>
  )
}

function CuttingTable({ points, onChange, locked, cutting }: { points: Pt[]; onChange: (p: Pt[]) => void; locked: boolean; cutting: boolean }) {
  const drag = useRef<number | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const order = cornerOrder(points)
  const shape = order.map((i) => points[i])
  const { sides, angles } = measure(shape)
  const closed = points.length >= 3
  const cut = locked && !cutting && closed

  const at = (e: PointerEvent<SVGSVGElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * PLATE.w, ((e.clientY - r.top) / r.height) * PLATE.h]
  }
  const move = (i: number, p: Pt) => onChange(points.map((q, j) => (j === i ? snap(p) : q)))
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (locked) return
    const p = at(e)
    const reach = e.pointerType === 'mouse' ? 0.6 : 1.1
    const far = points.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))
    let i = far.length ? far.indexOf(Math.min(...far)) : -1
    if (i < 0 || far[i] > reach) {
      if (points.length >= LETTERS.length) return
      i = points.length
      onChange([...points, snap(p)])
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = i
    setActive(i)
  }
  const stop = () => { drag.current = null; setActive(null) }
  const onKey = (i: number) => (e: KeyboardEvent) => {
    if (locked) return
    const step = e.shiftKey ? 1 : SNAP
    const by: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (by[e.key]) { e.preventDefault(); move(i, [points[i][0] + by[e.key][0], points[i][1] + by[e.key][1]]) }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onChange(points.filter((_, j) => j !== i)) }
  }
  /** Für die Bedienung ohne Maus: Die neue Ecke erscheint an einem freien Platz und lässt sich mit den Pfeiltasten schieben. */
  const add = () => onChange([...points, ([[3, 3], [9, 3], [9, 9], [3, 9]] as Pt[]).find((p) => !points.some((q) => q[0] === p[0] && q[1] === p[1]))!])

  const centre = shape.length ? shape.reduce((a, p) => [a[0] + p[0] / shape.length, a[1] + p[1] / shape.length], [0, 0]) : [0, 0]
  const name = (k: number) => LETTERS[order[k % order.length]]
  return (
    <>
      <svg
        className={`plate ${locked ? 'locked' : ''}`} data-testid="cutting-plate" viewBox={`0 0 ${PLATE.w} ${PLATE.h}`}
        onPointerDown={down} onPointerMove={(e) => { if (drag.current !== null) move(drag.current, at(e)) }} onPointerUp={stop} onPointerCancel={stop}
      >
        <defs>
          <linearGradient id="v-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#66788a" /><stop offset=".45" stopColor="#495a6a" /><stop offset="1" stopColor="#35434f" /></linearGradient>
        </defs>
        <rect width={PLATE.w} height={PLATE.h} fill="url(#v-plate)" />
        {Array.from({ length: PLATE.w - 1 }, (_, i) => i + 1).map((x) => <line key={`x${x}`} x1={x} x2={x} y1={0} y2={PLATE.h} className={x % 3 ? 'plate-line' : 'plate-line bold'} />)}
        {Array.from({ length: PLATE.h - 1 }, (_, i) => i + 1).map((y) => <line key={`y${y}`} y1={y} y2={y} x1={0} x2={PLATE.w} className={y % 3 ? 'plate-line' : 'plate-line bold'} />)}
        {[3, 6, 9, 12, 15].map((x) => <text key={`tx${x}`} x={x + 0.1} y={0.5} className="plate-no">{x}</text>)}
        {[3, 6, 9].map((y) => <text key={`ty${y}`} x={0.1} y={y - 0.12} className="plate-no">{y}</text>)}
        {closed && <path d={path(shape)} className={cut ? 'piece cut' : 'piece'} />}
        {!closed && shape.length === 2 && <path d={path(shape)} className="piece" />}
        {cutting && <path d={path(shape)} pathLength={1} className="cut-line" />}
        {closed && !cut && sides.map((s, k) => {
          const [a, b] = [shape[k], shape[(k + 1) % shape.length]]
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
          const away = Math.hypot(mid[0] - centre[0], mid[1] - centre[1]) || 1
          return <text key={k} x={clamp(mid[0] + ((mid[0] - centre[0]) / away) * 0.85, PLATE.w - 0.9) || 0.9} y={clamp(mid[1] + ((mid[1] - centre[1]) / away) * 0.7, PLATE.h - 0.4) + 0.18} className="plate-size">{cm(s)}</text>
        })}
        {!cut && !cutting && points.map((p, i) => (
          <g key={i} className={`corner ${active === i ? 'active' : ''}`} tabIndex={0} role="button" aria-label={`Ecke ${LETTERS[i]}: ${cm(p[0])} cm von links, ${cm(p[1])} cm von oben. Mit den Pfeiltasten verschieben.`} onKeyDown={onKey(i)}>
            <circle cx={p[0]} cy={p[1]} r={0.34} />
            <text x={p[0]} y={p[1]}>{LETTERS[i]}</text>
          </g>
        ))}
      </svg>
      {cut ? null : (
        <>
          <p className="measure" data-testid="measure">
            {closed
              ? <><span>{sides.map((s, k) => <b key={k}>{name(k)}–{name(k + 1)} {cm(s)} cm</b>)}</span><span>{angles.map((a, k) => <b key={k}>∠ {name(k)} {Math.round(a)}°</b>)}</span></>
              : 'Setzt 3 oder 4 Ecken. Danach seht ihr hier Seitenlängen und Winkel.'}
          </p>
          <div className="row wrap between">
            <p className="muted small hint">Auf die Platte tippen setzt eine Ecke, Ziehen verschiebt sie. Dünne Linien liegen 1 cm auseinander, Ecken rasten alle 2,5 mm ein. Bis 1 mm Abweichung ist erlaubt.</p>
            <button className="btn small ghost" disabled={locked || points.length >= LETTERS.length} onClick={add}>Ecke hinzufügen</button>
          </div>
        </>
      )}
    </>
  )
}
