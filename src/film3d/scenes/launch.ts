/** Start: Countdown in der Abenddämmerung, Zündung, Steigflug, dann die Erde von oben. */
import { Group, Vector3 } from 'three'
import { createAres1 } from '../ares1'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { PAD, createPad } from '../pad'
import { createSmoke } from '../particles'
import { createEarth, createStars } from '../planets'
import { bakeSpace, createRig } from '../stage'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, pulse, ramp, rng, shake, sway } from '../util'
import { IGNITION } from '../../ship/cues'

const LIFTOFF = IGNITION + 0.9
const altitude = (t: number) => (t < LIFTOFF ? 0 : 6.5 * (t - LIFTOFF) ** 2)

export async function createLaunch(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 38, shadow: 75 })
  const look = defaultLook()
  const ares = await createAres1({ dish: false })
  scene.add(ares.group)

  // --- Startplatz ---
  const duskSun = new Vector3(-0.93, 0.085, -0.36).normalize()
  const pad = await createPad(ctx, duskSun, (t) => 1 - ramp(t, IGNITION - 0.6, IGNITION + 0.5))
  const { group: ground, sky, vapor } = pad
  scene.add(ground)

  // --- Rauch ---
  const rand = rng(21)
  const seeds = Array.from({ length: 620 }, () => [rand(), rand(), rand(), rand(), rand()])
  const blast = createSmoke(430, (i, t, o) => {
    const [a, b, c, d, e] = seeds[i]
    const age = t - (IGNITION - 0.05 + (i / 430) ** 1.3 * 5.4)
    if (age < 0) return false
    // Der Strahl schießt vor allem in zwei Richtungen aus der Flammengrube
    const dir = (i % 2 ? 0 : Math.PI) + (a - 0.5) * (i % 5 ? 1.5 : 6.2) + 0.5
    const reach = (26 + b * 66) * (1 - Math.exp(-age * (0.85 + c * 0.5)))
    o.x = Math.cos(dir) * (5 + reach)
    o.z = Math.sin(dir) * (5 + reach)
    o.y = 2.5 + c * 5 + age * (1 + d * 3.4) + reach * 0.09 * d
    o.size = 5 + (7 + d * 13) * (1 - Math.exp(-age * 0.8)) + age * 1.1
    o.turn = a * 6.3 + (b - 0.5) * age * 0.5
    o.alpha = ramp(age, 0, 0.25) * (1 - ramp(age, 5, 11)) * 0.8
    // Glut nur nahe am Strahl, weiter außen heller Dampf
    o.hot = (Math.exp(-reach / 15) * 1.7 + Math.exp(-age * 3.4) * 0.9) * (1 - ramp(t, 13.4, 16)) * (0.5 + e)
    o.tint = 0.8 + e * 0.35
    return true
  }, { light: duskSun, sun: '#ffb27a', ambient: '#8a90a4', hot: '#ff8a36', sunGain: 2.8 })
  const trail = createSmoke(230, (i, t, o) => {
    const [a, b, c, d, e] = seeds[i]
    const born = LIFTOFF + 0.35 + (i / 230) * 6.4
    const age = t - born
    if (age < 0) return false
    const spread = 1 + age * 2.1
    o.x = (a - 0.5) * 3 * spread
    o.z = (b - 0.5) * 3 * spread
    o.y = Math.max(5, PAD + altitude(born) - 34 - c * 16) - age * 2
    o.size = 4 + age * 3.4 + d * 3
    o.turn = a * 6.3 + (c - 0.5) * age
    o.alpha = ramp(age, 0, 0.4) * (1 - ramp(age, 4, 8)) * 0.62
    o.hot = Math.exp(-age * 2.6) * 2
    o.tint = 0.85 + e * 0.3
    return true
  }, { light: duskSun, sun: '#ffb27a', ambient: '#444a58', hot: '#ff8a36', sunGain: 1.5 })
  ground.add(blast.mesh, trail.mesh)

  // --- Im All ---
  const space = new Group()
  const spaceSun = new Vector3(-0.72, 0.3, -0.62).normalize()
  const [stars, earth] = await Promise.all([createStars(0.85), createEarth(3000, spaceSun)])
  earth.group.position.set(-900, -3500, -1500)
  earth.group.rotation.set(0.95, 0.35, 0.25)
  space.add(stars, earth.group)
  scene.add(space)
  const spaceEnv = bakeSpace(ctx.renderer, spaceSun, { color: '#4a7dc4', dir: new Vector3(0, -1, 0), size: 34, gain: 0.9 })

  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 5.2, blend: 0.9 }, { at: 9.4, blend: 0.5 }, { at: 14.9, blend: 0.25 }, { at: 18.3, blend: 1.1 }],
    update(t, shot, aspect, live) {
      const up = shot === 4
      ground.visible = !up
      space.visible = up
      const narrow = Math.max(1, 1.5 / aspect)
      const power = up ? 0.85 : ramp(t, IGNITION - 0.05, IGNITION + 0.5)
      const alt = altitude(t)
      look.warmth = up ? 0.1 : 0.35
      look.bloom = 0.5
      look.flash = pulse(t, IGNITION, 5) * 0.3
      ares.group.rotation.set(0, 0.42, 0)

      if (!up) {
        ares.group.position.set(0, PAD + alt, 0)
        ares.set(live, power, ramp(alt, 120, 900) * 0.5)
        scene.environment = pad.env
        scene.environmentIntensity = 0.75
        scene.fog = pad.fog
        sky.material.uniforms.uT.value = t
        sky.material.uniforms.uAlt.value = ramp(t, 15.5, 19.2) * 0.55
        pad.waves(t)
        sun.color.set('#ff9d5c')
        sun.intensity = 3.4
        sun.target.position.set(0, 30, 0)
        sun.position.copy(duskSun).multiplyScalar(260).add(sun.target.position)
        fill.intensity = 0.5
        fire.position.set(0, Math.max(5, PAD + alt - 9), 0)
        fire.intensity = power * (5200 + Math.sin(t * 57) * 500 + Math.sin(t * 91) * 400)
        look.exposure = keys(t, [[0, 1.15], [IGNITION, 1.1], [IGNITION + 0.9, 0.86], [18, 0.95]])
        pad.arms(t, 8.6)
        const share = ctx.quality().particles
        const rumble = power * (0.1 + 0.16 * Math.exp(-Math.max(0, t - IGNITION) * 0.7))
        if (shot === 0) {
          camera.fov = 34 * Math.min(1.5, narrow)
          move(eye, t, -1, 7, [118, 7, -74], [96, 12, -84], 0)
          aim.set(0, lerp(34, 38, ramp(t, 0, 6)), 0)
          sway(eye, t, 0.12)
        } else if (shot === 1) {
          camera.fov = 48 * Math.min(1.35, narrow)
          move(eye, t, 4.6, 10.4, [21, 17, -9], [17.5, 24, -14], 0)
          aim.set(0, lerp(40, 47, ramp(t, 5, 10)), 0)
          sway(eye, t, 0.05)
        } else if (shot === 2) {
          camera.fov = 44 * Math.min(1.5, narrow)
          move(eye, t, 9, 15.4, [62, 5.2, -46], [70, 7, -52], 0)
          aim.set(0, 22 + alt * 0.62, 0)
          sway(eye, t, 0.05)
          shake(eye, t, rumble * 1.5)
        } else {
          camera.fov = 30 * Math.min(1.6, narrow)
          move(eye, t, 14.6, 19.4, [150, 24, -108], [158, 36, -96], 0)
          aim.set(0, PAD + alt + 10, 0)
          sway(eye, t, 0.2)
          shake(eye, t, rumble * 2)
        }
        camera.lookAt(aim)
        blast.update(t, camera, share)
        trail.update(t, camera, share)
        vapor.update(t, camera, share)
      } else {
        const q = t - 18.3
        scene.environment = spaceEnv
        scene.environmentIntensity = 1.5
        scene.fog = null
        // Das Schiff zieht schräg nach oben aus dem Bild der Erde
        ares.group.position.set(lerp(-26, 14, q / 6), lerp(-34, 2, ramp(q, -1, 7)), lerp(20, -46, q / 6))
        ares.group.rotation.set(-0.5, -0.75, -0.85, 'YXZ')
        ares.set(live, power, 0.4)
        sun.color.set('#fff1de')
        sun.intensity = 2.6
        sun.target.position.copy(ares.group.position)
        sun.position.copy(spaceSun).multiplyScalar(220).add(ares.group.position)
        fill.intensity = 0.12
        fire.position.copy(ares.group.position).add(aim.set(0, -6, 0).applyQuaternion(ares.group.quaternion))
        fire.intensity = 900
        look.exposure = 1.05
        earth.setSpin(live * 0.0005)
        earth.body.rotation.y = live * 0.0035
        camera.fov = lens(42, aspect, 0.62)
        move(eye, t, 17.8, 25, [86, 22, 92], [74, 30, 100], 0)
        aim.set(lerp(-14, -4, q / 6), -6, 0)
        sway(eye, live, 0.12)
        camera.lookAt(aim)
      }
    },
    dispose() {
      disposeScene(scene)
      pad.dispose()
      spaceEnv.dispose()
    },
  }
}
