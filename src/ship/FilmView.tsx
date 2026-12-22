import { useEffect, useRef, useState } from 'react'
import { upcomingScene } from '../game/content/cutscenes'
import type { CutsceneScene, Phase } from '../game/types'
import { preloadSound } from './filmSound'
import { STILLS } from './stills'

const loadPlayer = () => import('../film3d/player')
/** Ein Film und alle, die ihm unmittelbar folgen. */
function filmChain(scene: CutsceneScene) {
  const chain = [scene]
  for (let next = upcomingScene('lobby', scene); next; next = upcomingScene('lobby', next)) chain.push(next)
  return chain
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Lädt den voraussichtlich nächsten Film, während noch gespielt wird. */
export function usePreload(phase: Phase, running: CutsceneScene | null, enabled: boolean) {
  // Die ganze Kette vorab, damit während eines Films nichts mehr zu laden ist.
  const first = enabled ? (running ?? upcomingScene(phase, null)) : null
  useEffect(() => {
    if (!first) return
    // Erst wenn die Seite zur Ruhe gekommen ist, damit das Spiel sofort bedienbar bleibt.
    const timer = setTimeout(() => {
      const chain = filmChain(first)
      preloadSound(chain)
      if (!calm()) void loadPlayer().then((m) => m.getPlayer()?.preload(chain)).catch(() => undefined)
    }, running ? 1500 : 4000)
    return () => clearTimeout(timer)
  }, [first, Boolean(running)])
}

/** Lädt eine Filmkette. Fertig, sobald der erste Film bereitsteht. Klappt das nicht, laufen später Standbilder. */
export async function prepareFilms(scenes: CutsceneScene[]) {
  preloadSound(scenes)
  if (calm()) return
  try {
    const player = (await loadPlayer()).getPlayer()
    await player?.load(scenes[0])
    void player?.preload(scenes)
  } catch (e) {
    console.error(e)
  }
}

/** Zeigt den laufenden 3D-Film. Die Zeichenfläche bleibt über Filmwechsel hinweg stehen, damit überblendet werden kann. */
export function FilmView({ scene, id, seconds, position, shown }: { scene: CutsceneScene; id: number; seconds: number; position: () => number; shown: number }) {
  const holder = useRef<HTMLDivElement>(null)
  const [flat, setFlat] = useState(calm)
  const clock = useRef(position)
  clock.current = position

  useEffect(() => {
    if (flat) return
    let live = true
    // Eine eigene Uhr: Die Systemuhr kann springen und löst nur in Millisekunden auf.
    const start = performance.now() - clock.current() * 1000
    void loadPlayer().then(({ getPlayer }) => {
      if (!live) return
      const player = getPlayer()
      if (!player) return setFlat(true)
      holder.current?.append(player.canvas)
      return player.play(scene, () => (performance.now() - start) / 1000, seconds, filmChain(scene).slice(1))
    }).catch((e) => {
      console.error(e)
      if (live) setFlat(true)
    })
    return () => { live = false }
  }, [flat, scene, id, seconds, shown])

  useEffect(() => {
    if (flat) return
    const lost = () => setFlat(true)
    let release = () => {}
    let live = true
    void loadPlayer().then((m) => {
      if (!live) return
      m.getPlayer(lost)
      release = () => { m.forgetLost(lost); m.getPlayer()?.stop() }
    })
    return () => { live = false; release() }
  }, [flat])

  if (flat) return <Stills key={id} scene={scene} position={position} />
  return <div className="film" ref={holder} aria-hidden />
}

/** Ersatz ohne WebGL und bei reduzierter Bewegung: Bilder aus dem Film, die weich wechseln. */
function Stills({ scene, position }: { scene: CutsceneScene; position: () => number }) {
  const [now, setNow] = useState(position)
  useEffect(() => {
    const timer = setInterval(() => setNow(position()), 250)
    return () => clearInterval(timer)
  }, [position])
  const list = STILLS[scene]
  return (
    <div className="film" aria-hidden>
      {list.map(([at, src], i) => <img key={src} src={src} alt="" className={now >= at || i === 0 ? 'on' : ''} />)}
    </div>
  )
}
