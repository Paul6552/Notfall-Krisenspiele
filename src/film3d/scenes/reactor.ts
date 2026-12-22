/** Der Reaktor beruhigt sich: Die Glut weicht einem gleichmäßigen Leuchten, die Crew atmet auf. */
import { Vector3 } from 'three'
import { REACTOR_CALM, REACTOR_FROM } from '../../ship/cues'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { createReactorSet } from '../reactorSet'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { lens, move, ramp, shake, sway } from '../util'

export async function createReactor(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 50, shadow: 14, near: 0.05, far: 200 })
  const look = defaultLook()
  const set = createReactorSet(ctx)
  scene.add(set.group)
  scene.environment = set.env
  // Drinnen scheint keine Sonne: spart die Schattenberechnung
  sun.visible = false
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 5.4, blend: 1.2 }],
    update(t, shot, aspect, live) {
      const calm = ramp(t, REACTOR_FROM, REACTOR_CALM)
      const heat = 1 - calm
      const light = 0.12 + ramp(t, REACTOR_CALM - 1.2, REACTOR_CALM + 0.4) * 0.75
      set.update(live, heat * 0.98 + 0.02, light, heat > 0.3 ? heat : 0, heat * 0.8, ramp(t, 5.7, 6.4) * (1 - ramp(live, 10.5, 13) * 0.7))
      fill.intensity = 0.25 + calm * 0.25
      fire.position.set(0, 2.2, 3.4)
      fire.color.copy(set.core.color)
      fire.intensity = 5 + heat * 12
      scene.environmentIntensity = 0.3 + light * 0.6
      look.exposure = 1.08
      look.bloom = 0.52 + heat * 0.2
      look.warmth = heat * 0.4
      if (shot === 0) {
        camera.fov = lens(50, aspect, 0.5)
        move(eye, t, -0.4, 6.8, [1.7, 1.7, 4.4], [0.9, 2.1, 5.9], 0.4)
        aim.set(0, 3.7, 0)
      } else {
        camera.fov = lens(58, aspect, 0.55)
        move(eye, t, 4.8, 12, [-1.2, 2, 7.9], [-1.7, 2.6, 8.7], 0)
        aim.set(0, 3.1, 0)
      }
      sway(eye, live, 0.015)
      shake(eye, t, heat * 0.025)
      camera.lookAt(aim)
      set.steam.update(live, camera, ctx.quality().particles)
    },
    dispose() { disposeScene(scene); set.env.dispose() },
  }
}
