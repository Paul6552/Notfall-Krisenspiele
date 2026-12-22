import { useEffect, useState } from 'react'
import { useBackdrop } from '../app/backdrop'
import { LicensesButton } from '../app/LicensesDialog'
import { cutsceneFor, followUpCutscene } from '../game/content/cutscenes'
import { GAME, PHASE_INFO, ROLES } from '../game/content/flugZumMars'
import { createGame } from '../game/reducer'
import { PHASES, ROLE_IDS } from '../game/types'
import type { Cutscene, CutsceneScene, GameState, Phase, RoleId } from '../game/types'
import { CutsceneOverlay, filmActive } from '../ship/Cutscene'
import { prepareFilms } from '../ship/FilmView'
import { STILLS } from '../ship/stills'

const NAMES: Record<CutsceneScene, string> = {
  intro: 'Titelfilm', prep: 'Startvorbereitung', control: 'Flugkontrolle', launch: 'Start', impact: 'Einschlag', repair: 'Reparatur', storm: 'Ionensturm', asteroids: 'Asteroidenfeld', dish: 'Treffer der Satellitenschüssel',
  signal: 'Funkkontakt', overload: 'Reaktorüberlastung', reactor: 'Reaktor stabilisiert', restart: 'Neustart', bridge: 'Auf der Brücke', landing: 'Landung', failure: 'Mission in Gefahr', credits: 'Abspann',
}

/** Spielstand, in dem alles gelungen ist. So zeigen die Filme ihren guten Ausgang. */
function solved(): GameState {
  const s = createGame({ code: 'ARES-FILME', teamCount: GAME.maxTeams, now: 0 })
  return { ...s, e2: { ...s.e2, repaired: true }, e3: { ...s.e3, arrived: true }, e6: { ...s.e6, done: true } }
}
const KW = 130

interface Chain { from: Phase; after: Phase; failed: boolean; scenes: CutsceneScene[]; seconds: number; picture: string }
/** Welches Standbild steht für die Filmkette? */
const PICTURES: [scene: CutsceneScene, still: number][] = [['intro', 1], ['launch', 1], ['repair', 1], ['dish', 2], ['overload', 3], ['reactor', 1], ['bridge', 2], ['landing', 3], ['failure', 0]]

const first = (from: Phase, failed: boolean, at: number, id: number) => cutsceneFor(from, { ...solved(), failure: failed ? 'Drei Landeversuche sind fehlgeschlagen.' : null }, KW, at, id)

function chain(from: Phase, failed = false): Chain | null {
  const after = PHASES[PHASES.indexOf(from) + 1]
  const scenes: CutsceneScene[] = []
  let seconds = 0
  for (let c = first(from, failed, 0, 1); c; c = followUpCutscene(c, 0, after)) {
    scenes.push(c.scene)
    seconds += c.seconds
  }
  const picture = PICTURES.find(([scene]) => scenes.includes(scene))
  return scenes.length && picture ? { from, after, failed, scenes, seconds, picture: STILLS[picture[0]][picture[1]][1] } : null
}
const CHAINS = [...PHASES.map((p) => chain(p)), chain('e6', true)].filter((c): c is Chain => c !== null)

/** Je Sektion ein Team, damit der Abspann vollständig ist. */
const TEAMS = ROLE_IDS.map((id) => ({ id, name: ROLES[id].section }))
const OWNERS = Object.fromEntries(ROLE_IDS.map((id) => [id, id])) as Record<RoleId, string>

/** Alle Filme zu „Flug zum Mars“ zum Ansehen ohne laufende Übung. */
export function FilmGallery() {
  useBackdrop('earth', 0.62)
  const [playing, setPlaying] = useState<Chain | null>(null)
  const [film, setFilm] = useState<Cutscene | null>(null)
  const [loading, setLoading] = useState<Chain | null>(null)

  const next = (c: Cutscene, at: number) => setFilm(followUpCutscene(c, at, playing!.after) ?? { ...c, released: true })
  useEffect(() => {
    if (!film || film.released) return
    const end = film.at + film.seconds * 1000
    const timer = setTimeout(() => next(film, end), end - Date.now())
    return () => clearTimeout(timer)
  }, [film])

  const play = async (c: Chain) => {
    if (loading) return
    setLoading(c)
    // Erst laden, dann starten: Sonst liefe der Anfang ungesehen ab.
    await prepareFilms(c.scenes)
    setLoading(null)
    setPlaying(c)
    setFilm((old) => first(c.from, c.failed, Date.now(), (old?.id ?? 0) + 1))
  }

  return (
    <div className="app">
      <CutsceneOverlay cutscene={film} teams={TEAMS} roleOwner={OWNERS} heading={playing && !playing.failed ? PHASE_INFO[playing.after].title : GAME.title} onSkip={() => film && next(film, Date.now())} />
      <main className="films" inert={filmActive(film)}>
        <header className="hero-text">
          <p className="eyebrow">{GAME.title}</p>
          <h1>Die Filme</h1>
          <p className="lead">So erzählt die Übung zwischen den Ereignissen die Reise der ARES 1. Hier laufen die Filme ohne laufendes Spiel, am besten mit Ton.</p>
        </header>
        <ul className="film-grid">
          {CHAINS.map((c) => (
            <li key={c.scenes[0]}>
              <button className="film-card" aria-busy={loading === c} disabled={loading !== null && loading !== c} onClick={() => void play(c)}>
                <img src={c.picture} alt="" loading="lazy" />
                <span className="film-info">
                  <span className="film-when">{c.failed ? 'Wenn die Mission scheitert' : `Vor ${PHASE_INFO[c.after].title}`}</span>
                  <strong>{c.scenes.map((s) => NAMES[s]).join(', ')}</strong>
                  <span className="muted small" role={loading === c ? 'status' : undefined}>{loading === c ? 'Film wird geladen …' : `${c.seconds} Sekunden`}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="footer-links">
          <a href="./">Zur Krisenübung</a>
          <LicensesButton />
        </div>
      </main>
    </div>
  )
}
