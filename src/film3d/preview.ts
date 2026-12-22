/** Nur für die Entwicklung: zeigt einen Film ab einer Sekunde oder steht auf Zuruf still. */
import { FilmEngine } from './engine'
import type { FilmScene, TransitionKind } from './engine'
import type { CutsceneScene } from '../game/types'
import { FILMS } from './index'

const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!
const engine = new FilmEngine(canvas, { level: Number(query.get('q') ?? 1), software: query.has('software') })
const size = () => engine.resize(innerWidth, innerHeight, devicePixelRatio)
size()
addEventListener('resize', size)

const films = new Map<string, FilmScene>()
async function load(name: string) {
  let film = films.get(name)
  if (!film) {
    film = await FILMS[name as CutsceneScene]({ renderer: engine.renderer, quality: () => engine.quality })
    await engine.prepare(film)
    films.set(name, film)
  }
  return film
}

const api = {
  /** Zugriff auf die Szene, um einzelne Teile zum Messen auszublenden. */
  raw: load,
  /** Zeichnet ein einzelnes Bild und wartet, bis die Grafikkarte fertig ist. `empty` lässt das Schiff weg. */
  async still(name: string, t: number, empty = false, shift = 0) {
    const film = await load(name)
    // Bildausschnitt verschieben, damit links Platz für Text bleibt
    if (shift) film.camera.setViewOffset(innerWidth, innerHeight, -shift * innerWidth, 0, innerWidth, innerHeight)
    else film.camera.clearViewOffset()
    film.scene.getObjectByName('ares1')?.scale.setScalar(empty ? 1e-4 : 1)
    engine.show({ film, clock: () => t }, 0, 'dissolve')
    engine.render()
    engine.renderer.getContext().finish()
  },
  /** Rendert einen Abschnitt des Schiffs freigestellt und ohne Perspektive, für die Anzeige der Teamräume. */
  async part(y0: number, y1: number, half: number, pixels: number) {
    const { createAres1 } = await import('./ares1')
    const { bakeSpace, createRig } = await import('./stage')
    const three = await import('three')
    const c = document.createElement('canvas')
    const r = new three.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true })
    r.setSize(pixels, Math.round((pixels * (y1 - y0)) / (half * 2)), false)
    r.toneMapping = three.ACESFilmicToneMapping
    r.toneMappingExposure = 1.15
    const { scene, sun, fill } = createRig()
    const dir = new three.Vector3(0.75, 0.35, -0.6)
    scene.environment = bakeSpace(r, dir, { color: '#aab3bf', dir: new three.Vector3(0.4, -0.2, 0.9), size: 26, gain: 0.8 })
    scene.environmentIntensity = 1.9
    sun.position.copy(dir).multiplyScalar(100)
    sun.intensity = 0.9
    fill.intensity = 1.6
    const ares = await createAres1({ dish: false })
    ares.set(0.5, 0, 0)
    scene.add(ares.group)
    const cam = new three.OrthographicCamera(-half, half, (y1 - y0) / 2, -(y1 - y0) / 2, 1, 200)
    cam.position.set(90, (y0 + y1) / 2, 0)
    cam.lookAt(0, (y0 + y1) / 2, 0)
    r.render(scene, cam)
    r.render(scene, cam)
    const url = c.toDataURL('image/png')
    r.dispose()
    return url
  },
  /** Bild mitten in der Überblendung zweier Filme. */
  async between(a: string, ta: number, b: string, tb: number, p: number, kind: TransitionKind) {
    const [fa, fb] = [await load(a), await load(b)]
    engine.show({ film: fa, clock: () => ta }, 0, 'dissolve')
    engine.show({ film: fb, clock: () => tb }, 1, kind)
    engine.render(performance.now() + p * 1000)
  },
  /** Spielt Abschnitte nacheinander in Echtzeit ab und meldet Aussetzer als [Film, Sekunde, Dauer in ms]. */
  async run(parts: [name: string, from: number, seconds: number][]) {
    const slow: [string, number, number][] = []
    let frames = 0
    let total = 0
    const began = performance.now()
    let block = 0
    const watch = new PerformanceObserver((list) => { for (const e of list.getEntries()) block = Math.max(block, e.duration) })
    watch.observe({ type: 'longtask' })
    for (const [n] of parts) await load(n)
    watch.disconnect()
    const loading = performance.now() - began
    for (const [n, from, seconds] of parts) {
      const film = await load(n)
      const start = performance.now()
      const clock = () => from + (performance.now() - start) / 1000
      engine.show({ film, clock }, 1.3, 'dissolve')
      let last = 0
      await new Promise<void>((done) => {
        const step = (now: number) => {
          engine.render(now)
          if (last) { frames++; total += now - last; if (now - last > 60) slow.push([n, Math.round(clock() * 10) / 10, Math.round(now - last)]) }
          last = now
          if (clock() < from + seconds) requestAnimationFrame(step)
          else done()
        }
        requestAnimationFrame(step)
      })
    }
    return { fps: Math.round((frames / total) * 1000), slow, ladenMs: Math.round(loading), laengsteBlockade: Math.round(block) }
  },
  /** Mittlere Zeit je Bild in Millisekunden, einschließlich Grafikkarte. */
  async measure(name: string, times: number[], repeat = 12) {
    const film = await load(name)
    const gl = engine.renderer.getContext()
    const px = new Uint8Array(4)
    return times.map((t) => {
      let x = t
      engine.show({ film, clock: () => x }, 0, 'dissolve')
      engine.render()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const start = performance.now()
      for (let i = 0; i < repeat; i++) { x = t + i / 60; engine.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
      return Math.round(((performance.now() - start) / repeat) * 10) / 10
    })
  },
}
Object.assign(globalThis, { film: api })

const name = query.get('film')
if (name) {
  const film = await load(name)
  const start = performance.now() - Number(query.get('t') ?? 0) * 1000
  engine.show({ film, clock: () => (performance.now() - start) / 1000 }, 0, 'dissolve')
  engine.start((level) => console.log('Qualitätsstufe', level))
}
document.title = 'bereit'
