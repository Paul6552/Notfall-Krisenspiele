/** Überlastung: Von außen ins Heck, dann heizt sich der Reaktor bis zum Alarm auf. */
import { Vector3 } from 'three'
import { OVERLOAD_ALARM, OVERLOAD_FROM } from '../../ship/cues'
import type { FilmScene } from '../engine'
import { createFlight } from '../flight'
import { createReactorSet } from '../reactorSet'
import type { BuildContext } from '../stage'
import { clamp01, lens, lerp, move, pulse, ramp, shake, sway } from '../util'

export async function createOverload(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: false })
  const { scene, camera, look, ares, ship, sun, fill, fire, stars } = f
  const set = createReactorSet(ctx)
  scene.add(set.group)
  const spaceEnv = scene.environment
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 4.7, blend: 0.9 }, { at: 9.2, blend: 0.8 }, { at: OVERLOAD_ALARM - 0.1, blend: 0.3 }],
    update(t, shot, aspect, live) {
      const room = shot > 0
      ship.visible = stars.visible = !room
      set.group.visible = room
      // Drinnen scheint keine Sonne: spart die Schattenberechnung
      sun.visible = !room
      camera.near = room ? 0.05 : 0.5
      scene.environment = room ? set.env : spaceEnv
      const heat = clamp01((t - OVERLOAD_FROM) / (OVERLOAD_ALARM - OVERLOAD_FROM)) ** 1.6
      if (!room) {
        ship.position.y = Math.sin(live * 0.5) * 0.4
        ship.rotation.set(0, 0, Math.sin(live * 0.4) * 0.01)
        ares.set(live, 0.7 + ramp(t, 2.5, 4.5) * 0.35 * (0.7 + 0.3 * Math.sin(t * 19)), 1)
        f.follow()
        scene.environmentIntensity = 1.7
        sun.intensity = 1.5
        fill.intensity = 0.55
        fire.intensity = 0
        look.exposure = 1.05
        look.bloom = 0.5
        look.warmth = 0
        look.flash = 0
        // Von der Seite zum Heck, dorthin, wo der Reaktor sitzt
        camera.fov = lens(36, aspect, 0.8)
        const p = ramp(t, 1, 5.6)
        eye.set(lerp(-12, -21, p), lerp(8, 1.2, p), lerp(72, 13, p))
        aim.set(lerp(1, -21, ramp(t, 0.8, 4.4)), 0, 0)
        sway(eye, live, 0.08)
      } else {
        const siren = ramp(t, OVERLOAD_ALARM - 0.1, OVERLOAD_ALARM + 0.3)
        const light = siren > 0 ? 0.12 : 0.75 - heat * 0.35 + (Math.sin(live * 31) > 0.6 ? -0.2 * heat : 0)
        set.update(live, heat, Math.max(0.04, light), siren, ramp(t, OVERLOAD_ALARM - 0.4, OVERLOAD_ALARM + 0.7))
        scene.environmentIntensity = 0.3 + light * 0.5
        sun.intensity = 0
        fill.intensity = 0.2
        fire.position.set(0, 2.2, 3.4)
        fire.color.copy(set.core.color)
        fire.intensity = heat * 14
        look.exposure = 1.05
        look.bloom = 0.5 + heat * 0.22
        look.warmth = heat * 0.4
        look.flash = pulse(t, OVERLOAD_ALARM, 5) * 0.35
        const rumble = ramp(t, 9.5, OVERLOAD_ALARM) * 0.02 + siren * 0.02
        if (shot === 1) {
          camera.fov = lens(58, aspect, 0.55)
          move(eye, t, 4.2, 10.4, [-1.4, 2.5, 8.6], [-0.7, 2.1, 7.9], 0)
          aim.set(0, 3.2, 0)
        } else if (shot === 2) {
          camera.fov = lens(48, aspect, 0.5)
          move(eye, t, 8.6, 14, [2.6, 1.5, 5.4], [1.5, 1.7, 4.2], 0)
          aim.set(0, 3.7, 0)
        } else {
          camera.fov = lens(62, aspect, 0.58)
          move(eye, t, 13, 21, [0.3, 1.9, 8.3], [0, 2.2, 8.8], 0)
          aim.set(0, 3.4, 0)
        }
        sway(eye, live, 0.015)
        shake(eye, live, rumble)
        set.steam.update(live, camera, ctx.quality().particles)
      }
      camera.lookAt(aim)
    },
    dispose() { f.dispose(); set.env.dispose() },
  }
}
