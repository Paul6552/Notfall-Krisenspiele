/** Titelfilm: Sonnenaufgang über der Erde, dann die ARES 1 auf der Rampe. */
import { Group, Vector3 } from 'three'
import { createAres1 } from '../ares1'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { createSun } from '../effects'
import { PAD, createPad } from '../pad'
import { createEarth, createStars } from '../planets'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, ramp, sway } from '../util'

export async function createIntro(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill } = createRig({ fov: 36, shadow: 75 })
  const look = defaultLook()
  const dusk = new Vector3(-0.93, 0.085, -0.36).normalize()
  const pad = await createPad(ctx, dusk, () => 1)
  const ares = await createAres1({ dish: false })
  ares.group.position.y = PAD
  ares.group.rotation.y = 0.42
  pad.group.add(ares.group)
  const space = new Group()
  const dawn = new Vector3(0, 0.12, -1).normalize()
  const [stars, earth] = await Promise.all([createStars(1), createEarth(3000, dawn)])
  earth.group.position.set(0, -3330, -2100)
  earth.group.rotation.set(0.7, 1.1, 0.1)
  const star = createSun(2600, '#fff0dc')
  space.add(stars, earth.group, star.mesh)
  scene.add(pad.group, space)
  scene.environment = pad.env
  scene.environmentIntensity = 0.75
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.9, blend: 1.4 }],
    update(t, shot, aspect, live) {
      const orbit = shot === 0
      space.visible = orbit
      pad.group.visible = !orbit
      scene.fog = orbit ? null : pad.fog
      look.warmth = orbit ? 0.1 : 0.4
      look.bloom = orbit ? 0.8 : 0.5
      fill.intensity = 0.5
      if (orbit) {
        // Die Sonne steigt über den Horizont
        dawn.set(0.1, lerp(-0.235, -0.085, ramp(t, -0.3, 4.6)), -1).normalize()
        sun.position.copy(dawn).multiplyScalar(200)
        sun.intensity = 2
        star.mesh.position.copy(dawn).multiplyScalar(7000).add(eye)
        star.set(live, 0.5)
        earth.body.rotation.y = live * 0.004
        earth.setSpin(live * 0.0004)
        look.exposure = keys(t, [[0, 0.7], [3, 1.25]])
        camera.fov = lens(40, aspect, 0.5)
        move(eye, t, 0, 6, [0, 0, 40], [0, 40, -60], 0)
        aim.set(0, -90 + t * 6, -900)
      } else {
        pad.sky.material.uniforms.uT.value = live
        pad.waves(live)
        pad.arms(0, 9)
        ares.set(live, 0, 0)
        sun.color.set('#ff9d5c')
        sun.intensity = 3.4
        sun.target.position.set(0, 30, 0)
        sun.position.copy(dusk).multiplyScalar(260).add(sun.target.position)
        look.exposure = 1.15
        camera.fov = lens(30, aspect, 0.42)
        move(eye, t, 3.4, 10, [176, 4, -96], [138, 13, -112], 0)
        aim.set(lerp(6, 0, ramp(t, 3.4, 9)), lerp(20, 40, ramp(t, 3.4, 9.5)), 0)
        sway(eye, live, 0.1)
      }
      camera.lookAt(aim)
      if (!orbit) pad.vapor.update(live, camera, ctx.quality().particles)
    },
    dispose() {
      disposeScene(scene)
      pad.dispose()
    },
  }
}
