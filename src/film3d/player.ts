/** Der Filmplayer: eine Zeichenfläche für die ganze Sitzung. Er lädt Filme im Voraus und blendet zwischen ihnen über. */
import type { CutsceneScene } from '../game/types'
import { FilmEngine, QUALITY } from './engine'
import type { FilmScene, TransitionKind } from './engine'
import { FILMS } from './index'

/** Überblendung in einen Film, passend zur Handlung. */
const INTO: Partial<Record<CutsceneScene, TransitionKind>> = { credits: 'dust', storm: 'plasma' }

/** Die passende Bildqualität findet das Gerät beim ersten Film und behält sie für die Sitzung. */
const LEVEL_KEY = 'krisenuebung.bildstufe'
function storedLevel() {
  try {
    const level = Number(sessionStorage.getItem(LEVEL_KEY) ?? NaN)
    return QUALITY[level] ? level : null
  } catch {
    return null
  }
}
function storeLevel(level: number) {
  try {
    sessionStorage.setItem(LEVEL_KEY, String(level))
  } catch {
    // Ohne Speicher sucht das Gerät die Stufe beim nächsten Mal neu.
  }
}

export class FilmPlayer {
  private engine: FilmEngine
  private films = new Map<CutsceneScene, Promise<FilmScene>>()
  private showing: CutsceneScene | null = null
  private observer: ResizeObserver
  private want = 0

  constructor(readonly canvas: HTMLCanvasElement, onLost: () => void) {
    // Kleine Bildschirme sind meist Handys: dort eine Stufe tiefer beginnen.
    const small = Math.min(screen.width, screen.height) < 700
    this.engine = new FilmEngine(canvas, { level: storedLevel() ?? (small ? 2 : 1), onLost })
    this.observer = new ResizeObserver(() => this.engine.resize(canvas.clientWidth, canvas.clientHeight, devicePixelRatio))
    this.observer.observe(canvas)
  }

  load(scene: CutsceneScene) {
    let film = this.films.get(scene)
    if (!film) {
      film = FILMS[scene]({ renderer: this.engine.renderer, quality: () => this.engine.quality }).then(async (f) => {
        await this.engine.prepare(f)
        return f
      })
      film.catch(() => this.films.delete(scene))
      this.films.set(scene, film)
    }
    return film
  }

  /** Bereitet Filme nacheinander vor. */
  async preload(scenes: CutsceneScene[]) {
    for (const scene of scenes) await this.load(scene).catch(() => undefined)
  }

  /** Zeigt einen Film ab der aktuellen Filmzeit. Danach steht er in `end` Sekunden sanft still. */
  async play(scene: CutsceneScene, clock: () => number, end: number, keep: CutsceneScene[]) {
    const ticket = ++this.want
    const film = await this.load(scene)
    if (ticket !== this.want) return
    const fresh = this.showing === null
    this.engine.show({ film, clock, end }, fresh ? 0 : this.showing === scene ? 0.8 : 1.3, INTO[scene] ?? 'dissolve')
    this.showing = scene
    this.engine.start(storeLevel)
    // Der vorige Film wird noch überblendet, danach darf er weg.
    setTimeout(() => this.forget([scene, ...keep]), 2500)
  }

  private forget(keep: CutsceneScene[]) {
    for (const [scene, film] of this.films) {
      if (keep.includes(scene) || scene === this.showing) continue
      this.films.delete(scene)
      void film.then((f) => f.dispose?.())
    }
  }

  stop() {
    this.want++
    this.showing = null
    this.engine.stop()
  }

  dispose() {
    this.stop()
    this.observer.disconnect()
    this.engine.dispose()
  }
}

let player: FilmPlayer | null = null
let broken = false
/** Liefert den Player oder null, wenn der Browser kein WebGL kann oder die Grafikkarte ausgestiegen ist. */
export function getPlayer(onLost?: () => void) {
  if (broken) return null
  if (!player) {
    try {
      player = new FilmPlayer(document.createElement('canvas'), () => {
        broken = true
        player?.dispose()
        player = null
        lost.forEach((fn) => fn())
      })
    } catch {
      broken = true
      return null
    }
  }
  if (onLost) lost.add(onLost)
  return player
}
const lost = new Set<() => void>()
export const forgetLost = (fn: () => void) => { lost.delete(fn) }
