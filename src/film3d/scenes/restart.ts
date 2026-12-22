/** Neustart: Das dunkle Schiff erwacht, zündet und fliegt auf den Mars zu. */
import { Vector3 } from 'three'
import type { FilmScene } from '../engine'
import { createFlight } from '../flight'
import { createMars } from '../planets'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, ramp, sway } from '../util'

export async function createRestart(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: false, sun: new Vector3(-0.35, 0.34, 0.72), glowDir: new Vector3(1, -0.2, -0.4) })
  const { scene, camera, look, ares, ship, sunDir, sun, fill } = f
  const mars = await createMars(1000, sunDir)
  scene.add(mars.group)
  mars.group.rotation.set(0.2, 2.2, 0.15)
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 4.3, blend: 1.1 }],
    update(t, shot, aspect, live) {
      // Notlicht flackert, dann springt der Reaktor an
      const flicker = t > 1 && t < 2.5 ? (Math.sin(t * 41) + Math.sin(t * 27) > 0.2 ? 1 : 0.05) : t >= 2.5 ? 1 : 0.02
      const burn = keys(t, [[2.9, 0], [3.1, 0.35], [3.3, 0.1], [4, 0.85], [6, 0.7]])
      ship.position.set(0, 0, 0)
      ship.rotation.set(lerp(0.25, 0, ramp(t, 2.5, 5)) + Math.sin(live * 0.3) * 0.015, 0, lerp(-0.06, 0, ramp(t, 2.5, 5)))
      ares.set(live, burn, 1)
      ares.glass.emissive.set('#ffcf8a')
      ares.glass.emissiveIntensity = flicker * 1.8
      f.follow()
      sun.intensity = 1.4
      fill.intensity = 1
      look.exposure = keys(t, [[0, 0.75], [2.6, 0.85], [3.6, 1.1]])
      if (shot === 0) {
        mars.group.position.set(5200, 600, -4600)
        camera.fov = lens(34, aspect, 0.8)
        move(eye, t, -0.5, 5.5, [30, 5, 50], [18, 2, 58], 0)
        aim.set(1, 0, 0)
      } else {
        // Der Mars füllt langsam das Bild
        mars.group.position.set(lerp(2350, 1650, ramp(t, 3.6, 13)), -120, lerp(-2300, -1500, ramp(t, 3.6, 13)))
        mars.body.rotation.y = live * 0.003
        camera.fov = lens(40, aspect, 0.62)
        move(eye, t, 3.8, 12, [-58, 12, 52], [-74, 16, 44], 0)
        aim.set(lerp(20, 34, ramp(t, 4, 11)), 1, -14)
      }
      sway(eye, live, 0.1)
      camera.lookAt(aim)
    },
    dispose: f.dispose,
  }
}
