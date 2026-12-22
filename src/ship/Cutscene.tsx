import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Cutscene, CutsceneScene } from '../game/types'
import { FilmTexts } from './FilmTexts'
import type { CrewProps } from './FilmTexts'
import { FilmView } from './FilmView'
import { isMuted, playAmbient, playFilm, setMuted, subscribeSound } from './filmSound'
import './cutscene.css'

/** Sekunde, in der die Überschrift erscheint. */
const CAPTION_AT: Record<CutsceneScene, number> = {
  intro: 2.5, prep: 3, control: 11, launch: 19.1, impact: 16, repair: 6, storm: 21, asteroids: 7.5, dish: 10, signal: 5.5, overload: 17.4, reactor: 6, restart: 6, bridge: 12.5, landing: 9.5, failure: 2.5, credits: 0,
}

interface OverlayProps extends CrewProps {
  cutscene: Cutscene | null
  offset?: number
  /** Ist die Übung pausiert (etwa nach der Rückkehr der Spielleitung), steht der Film am Ende still. Nur sie bekommt „Fortsetzen“. */
  paused?: boolean
  onResume?: () => void
  hostLost?: boolean
  /** Geht beim Überspringen sofort weiter statt zum Wartebild: bei der Spielleitung für alle, auf der Filmseite für sich. */
  onSkip?: () => void
  skipLabel?: string
  /** Titel des Ereignisses, das nach dem Film beginnt. */
  heading?: string
}

/** So lange darf der nächste Film auf sich warten lassen, bevor ein Hinweis erscheint. */
const PATIENCE_MS = 2500
/** Titelkarte zwischen Film und Spiel. */
const CARD_MS = 2900
const FADE_MS = 1300
/** Nach einem übersprungenen Film beginnt das Spiel ohne Titelkarte. */
const BRIEF_MS = 450

/** Läuft oder steht gerade ein Film vor dem Spiel? Dann ist das Spiel dahinter nicht bedienbar. */
export const filmActive = (c: Cutscene | null) => Boolean(c) && !c?.released

/**
 * Zeigt den Film bei allen gleichzeitig. Am Ende geht es von selbst weiter: Der letzte Film läuft aus, bis der nächste
 * da ist, und beide werden überblendet. Überspringt die Spielleitung, geht es bei allen sofort weiter. Überspringt ein Team
 * nur für sich oder ist die Übung pausiert, erscheint das Wartebild mit leiser Musik.
 */
export function CutsceneOverlay({ cutscene, teams, roleOwner, offset = 0, paused = false, onResume, hostLost = false, onSkip, skipLabel = 'Überspringen', heading }: OverlayProps) {
  const id = cutscene?.id ?? 0
  const active = filmActive(cutscene)
  const [skipped, setSkipped] = useState({ id: 0, at: 0 })
  const [ended, setEnded] = useState(0)
  const [late, setLate] = useState(0)
  const skip = useRef<HTMLButtonElement>(null)
  const muted = useSyncExternalStore(subscribeSound, isMuted)

  // Der vorige Film bleibt kurz über dem neuen stehen und blendet aus. Nach dem letzten folgt die Titelkarte.
  const [current, setCurrent] = useState(active ? cutscene : null)
  const [previous, setPrevious] = useState<Cutscene | null>(null)
  const [brief, setBrief] = useState(false)
  if ((active ? cutscene : null)?.id !== current?.id) {
    setPrevious(current)
    setBrief(current !== null && Date.now() + offset < current.at + current.seconds * 1000 - 500)
    setCurrent(active ? cutscene : null)
  }
  const leaving = !active && previous !== null
  useEffect(() => {
    if (!previous) return
    const timer = setTimeout(() => setPrevious(null), active ? FADE_MS : brief ? BRIEF_MS : CARD_MS)
    return () => clearTimeout(timer)
  }, [previous, active, brief])

  /** Verstrichene Filmzeit in Sekunden. Nach dem Überspringen steht der Film hinter seinem Ende. */
  const position = (c: Cutscene) => (skipped.id === c.id ? c.seconds + 4 + (Date.now() - skipped.at) / 1000 : Math.max(0, (Date.now() + offset - c.at) / 1000))
  const over = active && (skipped.id === id || ended === id)
  const waiting = active && (skipped.id === id || (ended === id && (late === id || paused || hostLost)))

  useEffect(() => {
    if (!active || !cutscene) return
    const left = cutscene.at + cutscene.seconds * 1000 - (Date.now() + offset)
    const end = setTimeout(() => setEnded(id), Math.max(0, left))
    const patience = setTimeout(() => setLate(id), Math.max(0, left) + PATIENCE_MS)
    return () => { clearTimeout(end); clearTimeout(patience) }
  }, [active, id, cutscene?.at, offset])

  // Hängt nur am Film: Der Spielstand wird laufend neu verteilt, das darf den Ton nicht neu starten.
  const sounding = active && !waiting
  useEffect(() => {
    if (!sounding || !cutscene) return
    skip.current?.focus()
    return playFilm(cutscene, () => (Date.now() + offset - cutscene.at) / 1000)
  }, [sounding, id])
  useEffect(() => (waiting ? playAmbient() : undefined), [waiting])

  const shown = active ? cutscene : previous
  if (!shown) return null
  const layer = (c: Cutscene, gone: boolean) => (
    <FilmLayer key={c.id} c={c} teams={teams} roleOwner={roleOwner} gone={gone} jump={skipped.id === c.id} from={position(c)} />
  )
  const [part, title] = splitHeading(heading)
  return (
    <div className={leaving ? `cut-wrap leaving${brief ? ' brief' : ''}` : 'cut-wrap'} {...(leaving ? { 'aria-hidden': true } : { role: 'dialog', 'aria-label': `Film: ${shown.title}`, 'data-testid': 'cutscene' })}>
      <FilmView scene={shown.scene} id={shown.id} seconds={shown.seconds} position={() => position(shown)} shown={skipped.id === shown.id ? 1 : 0} />
      {active && layer(shown, false)}
      {previous && layer(previous, true)}
      {leaving && !brief && heading && <div className="c-card">{part && <span>{part}</span>}<strong>{title}</strong></div>}
      {!leaving && (
        <div className="c-sound">
          <button className="c-skip" aria-pressed={muted} onClick={() => setMuted(!muted)}>
            <span aria-hidden>{muted ? '🔇' : '🔊'}</span> Musik {muted ? 'einschalten' : 'ausschalten'}
          </button>
        </div>
      )}
      {active && !over && <button ref={skip} className="c-skip c-skipfilm" onClick={onSkip ?? (() => setSkipped({ id, at: Date.now() }))}>{skipLabel}</button>}
      {waiting && (
        <div className="c-wait" data-testid="cutscene-wait">
          {paused && onResume
            ? <button className="btn primary" onClick={onResume}>Fortsetzen</button>
            : <p role="status">{hostLost ? 'Die Verbindung zur Spielleitung ist unterbrochen. Es geht weiter, sobald sie zurück ist.' : paused ? 'Die Übung ist pausiert. Es geht weiter, sobald die Spielleitung fortsetzt.' : 'Gleich geht es weiter …'}</p>}
        </div>
      )}
    </div>
  )
}

const splitHeading = (heading = '') => {
  const [part, ...rest] = heading.split(': ')
  return rest.length ? [part, rest.join(': ')] : ['', heading]
}

/** Schrift eines Films. Beim Wechsel blendet die alte über der neuen aus. */
function FilmLayer({ c, teams, roleOwner, gone, jump, from }: CrewProps & { c: Cutscene; gone: boolean; jump: boolean; from: number }) {
  // Filmzeit beim ersten Zeichnen und beim Überspringen festhalten, sonst sprängen laufende Einblendungen.
  const [entry, setEntry] = useState({ from, jump })
  if (entry.jump !== jump) setEntry({ from, jump })
  return (
    <div className={`cut cut-${c.scene}${gone ? ' gone' : ''}`} aria-hidden={gone || undefined}>
      {!jump && <FilmTexts c={c} from={entry.from} teams={teams} roleOwner={roleOwner} />}
      {c.scene !== 'credits' && (
        <div key={String(jump)} className={`c-caption ${c.tone}`} style={{ animationDelay: `${CAPTION_AT[c.scene] - entry.from}s` }}>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>
      )}
    </div>
  )
}
