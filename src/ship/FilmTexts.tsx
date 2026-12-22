import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { creditLines } from '../game/content/credits'
import { E5_LIMIT_KW, E5_START_KW, ROLES } from '../game/content/flugZumMars'
import { ROLE_IDS } from '../game/types'
import type { Cutscene, RoleId } from '../game/types'
import { BRIDGE_ALERT, COUNTDOWN, COUNTDOWN_STEP, DISH_HIT, METEORS_AHEAD, OVERLOAD_ALARM, OVERLOAD_FROM, REACTOR_CALM, REACTOR_FROM, STORM_INSIDE, STORM_SURGE, STORM_ZOOM, TOUCHDOWN, countdownAt } from './cues'

export interface CrewProps {
  teams: { id: string; name: string }[]
  roleOwner: Record<RoleId, string | null>
}

/** Verbrauch, bei dem der Anstieg im Film beginnt. */
const RISE_FROM_KW = 120
const SIGNAL_BARS = 5

/** Aktuelle Filmzeit. Läuft nur, solange sie gebraucht wird. */
function useFilmTime(from: number, until: number) {
  const [now, setNow] = useState(from)
  useEffect(() => {
    const start = performance.now() - from * 1000
    let frame = 0
    const step = () => {
      const t = (performance.now() - start) / 1000
      setNow(t)
      if (t < until) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [from, until])
  return now
}
const part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))

/** Reaktorlast als Balken mit Grenzwert, passend zur Glut im Bild. */
function LoadMeter({ from }: { from: number }) {
  const t = useFilmTime(from, OVERLOAD_ALARM)
  const kw = Math.round(RISE_FROM_KW + (E5_START_KW - RISE_FROM_KW) * part(t, OVERLOAD_FROM, OVERLOAD_ALARM) ** 1.6)
  const tone = kw > E5_LIMIT_KW * 1.5 ? 'bad' : kw > E5_LIMIT_KW ? 'warn' : 'good'
  return (
    <>
      <span className="f-hudname">Reaktorlast</span>
      <strong className={`f-kw ${tone}`}>{kw} kW</strong>
      <span className="f-bar"><i className={tone} style={{ width: `${(kw / E5_START_KW) * 100}%` }} /><b style={{ left: `${(E5_LIMIT_KW / E5_START_KW) * 100}%` }}>Grenzwert {E5_LIMIT_KW} kW</b></span>
    </>
  )
}

function CalmMeter({ from, kw }: { from: number; kw: number }) {
  const t = useFilmTime(from, REACTOR_CALM)
  const value = Math.round(E5_START_KW + (kw - E5_START_KW) * (1 - (1 - part(t, REACTOR_FROM, REACTOR_CALM)) ** 3))
  return <><span className="f-hudname">Reaktorlast</span><strong className={`f-kw ${value > E5_LIMIT_KW ? 'bad' : 'good'}`}>{value} kW</strong></>
}

/** Erst steht das Bild allein, dann rollt der Abspann. */
const CREDITS_START = 2.2

function Credits({ c, from, teams, roleOwner }: CrewProps & { c: Cutscene; from: number }) {
  return (
    <div className="f-credits" style={{ animationDuration: `${c.seconds - CREDITS_START}s`, animationDelay: `${CREDITS_START - from}s` }}>
      <h2>{c.title}</h2>
      <p>Die Crew der ARES 1</p>
      {teams.map((t) => (
        <div key={t.id} className="f-credit">
          <strong>{t.name}</strong>
          <span>{ROLE_IDS.filter((r) => roleOwner[r] === t.id).map((r) => ROLES[r].section).join(' · ')}</span>
        </div>
      ))}
      <h2>{c.subtitle}</h2>
      <div className="f-credit"><span>Entwickler</span><strong>Christoph Paul Pedretscher</strong></div>
      {creditLines().map((l) => <div key={l.kind} className="f-credit small"><span>{l.kind}</span><strong>{l.names}</strong></div>)}
    </div>
  )
}

/** Schrift über den Filmen. `from` ist die Filmzeit beim Einblenden: So stimmt sie auch nach dem Neuladen. */
export function FilmTexts({ c, from, teams, roleOwner }: CrewProps & { c: Cutscene; from: number }) {
  const at = (start: number, length: number): CSSProperties => ({ animationDelay: `${start - from}s`, animationDuration: `${length}s` })
  /** Bis zum Filmende sichtbar. */
  const rest = (start: number) => at(start, c.seconds - start)
  const red = (start: number, length: number) => <i className="f-red" style={{ animationDelay: `${start - from}s`, animationIterationCount: Math.max(1, Math.round(length / 1.9)) }} />
  const voice = (start: number, length: number, who: string, text: ReactNode) => (
    <div className="f-voice" style={at(start, length)}>{who && <span>{who}</span>}<p>{text}</p></div>
  )
  switch (c.scene) {
    case 'prep':
      return <div className="f-clock" style={at(0.6, 9)}>T − 30:00</div>
    case 'control':
      return (
        <>
          {voice(1.2, 4.6, 'Flugkontrolle an ARES 1', 'Die letzte Überprüfung vor dem Start muss durchgeführt werden.')}
          {voice(6, 4.6, 'Flugkontrolle an ARES 1', 'Leiter der Brücke, meldet uns das Ergebnis. Wir brauchen ein GO oder NO-GO.')}
        </>
      )
    case 'launch':
      return <>{COUNTDOWN.map((n, i) => <div key={n} className="f-count" style={at(countdownAt(i), COUNTDOWN_STEP)}>{n}</div>)}</>
    case 'impact':
      return (
        <>
          {red(0.9, 15)}
          <div className="f-msg f-alarm" style={at(1, 4)}>ALARM</div>
          <div className="f-msg f-ahead" style={at(METEORS_AHEAD, 3.4)}>METEORITEN VORAUS</div>
          <div className="f-msg f-hold" style={at(8.8, 4.2)}><strong>Ausweichen unmöglich.</strong><span>Wir können nichts tun. DURCHHALTEN!</span></div>
        </>
      )
    case 'storm':
      return (
        <>
          <div className="f-place" style={at(STORM_ZOOM + 0.2, 3)}><strong>ARES 1</strong><span>An Bord: Kommunikationsserver</span></div>
          <div className="f-sign" style={rest(STORM_INSIDE + 0.3)}>ARES 1 · Serverraum Kommunikation</div>
          {red(STORM_SURGE, 11)}
        </>
      )
    case 'dish':
      return red(DISH_HIT + 0.3, 5)
    case 'signal':
      return <div className="f-signal" aria-hidden>{Array.from({ length: SIGNAL_BARS }, (_, i) => <i key={i} style={{ height: `${20 + i * 20}%`, animationDelay: `${1.6 + i * 0.7 - from}s` }} />)}</div>
    case 'overload':
      return (
        <>
          {red(OVERLOAD_ALARM, 6.5)}
          <div className="f-hud" style={rest(OVERLOAD_FROM)}><LoadMeter from={from} /></div>
          <div className="f-msg f-alarm" style={at(OVERLOAD_ALARM, 3.9)}>ALARM</div>
        </>
      )
    case 'reactor':
      return <div className="f-hud" style={rest(0.4)}><CalmMeter from={from} kw={c.kw ?? 150} /></div>
    case 'bridge':
      return (
        <>
          {voice(5.8, 2.9, '', 'Wo bleibt der Algorithmus?')}
          {voice(8.8, 2.9, '', 'Der Mars kommt immer näher!')}
          {red(BRIDGE_ALERT, 5.7)}
        </>
      )
    case 'landing':
      return (
        <>
          {voice(TOUCHDOWN + 3.6, 2.2, '', 'Geschafft!')}
          {voice(TOUCHDOWN + 6, 3, '', 'Wir sind auf dem Mars!')}
        </>
      )
    case 'failure':
      return red(0.4, 8.5)
    case 'credits':
      return <Credits c={c} from={from} teams={teams} roleOwner={roleOwner} />
    default:
      return null
  }
}
