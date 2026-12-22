/** Spielt Musik und Geräusche der Filme ab, blendet zwischen ihnen über und merkt sich die Stummschaltung. */
import type { Cutscene, CutsceneScene } from '../game/types'
import { IGNITION } from './cues'
import { RECORDINGS, WAITING_MUSIC } from './recordings'

// Die Stummschaltung gilt nur für dieses Gerät. Die Lautstärke regelt jede Person am Betriebssystem.
const MUTE_KEY = 'krisenuebung.stumm'
/** Fester Pegel, auf den die Mischung abgestimmt ist. */
const LEVEL = 0.8
const FX_LEVEL = 0.85
/** So lange klingt ein Film aus, während der nächste schon beginnt. */
const CROSSFADE = 1.4

const inBrowser = typeof window !== 'undefined'
const readMuted = () => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}
let muted = inBrowser && readMuted()
const listeners = new Set<() => void>()
let context: AudioContext | null = null
let master: GainNode | null = null
const waiting = new Set<() => void>()

export const isMuted = () => muted
export const subscribeSound = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setMuted(value: boolean) {
  muted = value
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // Ohne Speicher gilt die Einstellung nur bis zum Neuladen.
  }
  if (context && master) master.gain.setTargetAtTime(muted ? 0 : LEVEL, context.currentTime, 0.02)
  listeners.forEach((l) => l())
}

function audio() {
  if (!context && typeof AudioContext !== 'undefined') {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = muted ? 0 : LEVEL
    master.connect(context.createDynamicsCompressor()).connect(context.destination)
    context.onstatechange = () => {
      if (context?.state !== 'running') return
      const starts = [...waiting]
      waiting.clear()
      starts.forEach((start) => start())
    }
  }
  return context
}

// Browser erlauben Ton erst nach einer Bedienung. Der erste Klick im Spiel schaltet ihn frei.
if (inBrowser) {
  const unlock = () => { void audio()?.resume().catch(() => undefined) }
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
  window.addEventListener('keydown', unlock, { capture: true, passive: true })
}

/** Startet, sobald der Ton freigeschaltet ist. Gibt eine Funktion zum Abbrechen zurück. */
function whenRunning(start: () => void) {
  if (audio()?.state === 'running') start()
  else waiting.add(start)
  return () => { waiting.delete(start) }
}

const buffers = new Map<string, Promise<AudioBuffer>>()
function loadBuffer(url: string) {
  let hit = buffers.get(url)
  if (!hit) {
    hit = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Ton nicht geladen: ${r.status}`)
      return r.arrayBuffer()
    }).then((data) => {
      const ac = audio()
      if (!ac) throw new Error('Kein Ton möglich')
      return ac.decodeAudioData(data)
    })
    // Nach einem Netzfehler darf es der nächste Film erneut versuchen. Ohne Ton läuft der Film trotzdem.
    hit.catch(() => buffers.delete(url))
    buffers.set(url, hit)
  }
  return hit
}

/** Lädt die Spuren der nächsten Filme im Voraus und vergisst die übrigen, damit der Speicher klein bleibt. */
export function preloadSound(scenes: CutsceneScene[]) {
  const keep = new Set([WAITING_MUSIC, ...scenes.flatMap((s) => [RECORDINGS[s].music, RECORDINGS[s].fx])])
  for (const url of buffers.keys()) if (!keep.has(url)) buffers.delete(url)
  for (const url of keep) loadBuffer(url).catch(() => undefined)
}

/** Eine laufende Aufnahme. `position` ist ihre Stelle im Stück. */
interface Voice { url: string; position: () => number; fade: () => void; fading?: ReturnType<typeof setTimeout> }
const voices = new Set<Voice>()

/** Startet eine Aufnahme an der passenden Stelle. Gibt eine Funktion zurück, die sie ausblendet. */
function play(url: string, position: () => number, { level = 1, loop = false, fadeIn = 0.03 } = {}) {
  let voice: Voice | null = null
  let ended = false
  const stop = () => {
    ended = true
    cancel()
    const v = voice
    // Kurz warten: Setzt der nächste Film dasselbe Stück fort, spielt es ohne Schnitt weiter.
    if (v) v.fading = setTimeout(v.fade, 60)
  }
  for (const v of voices) {
    if (v.url !== url || !v.fading || Math.abs(v.position() - position()) > 0.3) continue
    clearTimeout(v.fading)
    v.fading = undefined
    voice = v
  }
  const cancel = voice ? () => {} : whenRunning(() => {
    loadBuffer(url).then((buffer) => {
      const ac = context
      if (ended || !ac || !master) return
      const at = Math.max(0, position())
      if (!loop && at >= buffer.duration) return
      const gain = ac.createGain()
      const source = ac.createBufferSource()
      source.buffer = buffer
      source.loop = loop
      source.connect(gain).connect(master)
      const now = ac.currentTime
      gain.gain.setValueAtTime(0, now)
      // Wer später einsteigt, bekommt eine Blende statt eines harten Einsatzes.
      gain.gain.linearRampToValueAtTime(level, now + (at > 0.4 && !loop ? 0.6 : fadeIn))
      source.start(now, loop ? at % buffer.duration : at)
      const own: Voice = {
        url,
        position: () => at + ac.currentTime - now,
        fade: () => {
          const t = ac.currentTime
          gain.gain.cancelScheduledValues(t)
          gain.gain.setValueAtTime(gain.gain.value, t)
          gain.gain.linearRampToValueAtTime(0, t + CROSSFADE)
          source.stop(t + CROSSFADE + 0.05)
        },
      }
      source.onended = () => { gain.disconnect(); voices.delete(own) }
      voices.add(own)
      voice = own
    }).catch(() => undefined)
  })
  return stop
}

/** Spielt Musik und Geräusche eines Films und gibt eine Funktion zum Beenden zurück. */
export function playFilm(film: Pick<Cutscene, 'scene'>, elapsedSeconds: () => number) {
  const { music, fx, from = 0 } = RECORDINGS[film.scene]
  const stops = [play(music, () => elapsedSeconds() + from), play(fx, elapsedSeconds, { level: FX_LEVEL })]
  return () => stops.forEach((stop) => stop())
}

/** Ruhige Musik im Wartebild. Läuft als Schleife, bis die zurückgegebene Funktion sie beendet. */
export const playAmbient = () => play(WAITING_MUSIC, () => 0, { loop: true, fadeIn: 2.5 })

const SAMPLE_SECONDS = 9

/** Musiktest: spielt den Einsatz der Startmusik an. Muss aus einem Klick heraus aufgerufen werden. */
export function playSample(onEnd: () => void) {
  const ac = audio()
  if (!ac) {
    onEnd()
    return () => undefined
  }
  void ac.resume().catch(() => undefined)
  const stop = play(RECORDINGS.launch.music, () => IGNITION - 0.1)
  const timer = setTimeout(() => { stop(); onEnd() }, SAMPLE_SECONDS * 1000)
  return () => {
    clearTimeout(timer)
    stop()
  }
}
