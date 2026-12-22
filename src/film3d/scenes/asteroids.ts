/** Durch das Asteroidenfeld: Die ARES 1 weicht den Brocken aus, am Ende stört Strahlung das Bild. */
import { Vector3 } from 'three'
import type { FilmScene } from '../engine'
import { createField } from '../effects'
import { createFlight } from '../flight'
import { createEarth, createMars } from '../planets'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, pulse, ramp, shake, sway } from '../util'

/** Ausweichkurs in y und z. */
const course = (t: number, out: Vector3) => out.set(0, keys(t, [[0, 0], [1.6, 0], [3.2, 13], [5.2, -11], [7.2, 6], [9.4, 0]]), keys(t, [[0.8, 0], [2.6, -9], [4.6, 8], [6.4, -6], [8.6, 0]]))

export async function createAsteroids(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 40 })
  const { scene, camera, look, ares, ship, sunDir, fill } = f
  const [earth, mars] = await Promise.all([createEarth(110, sunDir), createMars(760, sunDir)])
  earth.group.position.set(-2600, 260, -1500)
  mars.group.position.set(4200, 260, -2600)
  const field = await createField({ count: 260, speed: 105, path: course, spread: 190, ahead: 1500, big: 0.16 })
  scene.add(earth.group, mars.group, field.group)
  const eye = camera.position
  const aim = new Vector3()
  const p = ship.position
  const next = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.9, blend: 0.5 }, { at: 7.4, blend: 0.8 }],
    update(t, shot, aspect, live) {
      course(t, p)
      course(t + 0.35, next)
      const vy = next.y - p.y
      const vz = next.z - p.z
      // In die Kurve legen
      ship.rotation.set(-vz * 0.16 + Math.sin(live * 0.8) * 0.02, -vz * 0.05, vy * 0.065)
      ares.set(live, 0.75 + Math.abs(vy) * 0.05, 1)
      f.follow()
      fill.intensity = 0.6
      look.glitch = keys(t, [[10.4, 0], [10.9, 0.55], [11.2, 0.12], [11.6, 0.8], [12.4, 0.25]]) + (live > 12 ? 0.08 * Math.max(0, Math.sin(live * 1.7)) : 0)
      if (shot === 0) {
        camera.fov = lens(42, aspect, 0.7)
        move(eye, t, -0.5, 4.8, [62, 12, 44], [44, 5, 50], 0)
        aim.set(3, p.y * 0.55, p.z * 0.4)
        sway(eye, live, 0.15)
      } else if (shot === 1) {
        // Dicht hinter dem Schiff
        camera.fov = lens(54, aspect, 0.55)
        eye.set(lerp(-27, -23, ramp(t, 3.8, 8)), p.y * 0.75 + 13, p.z * 0.7 + 17)
        aim.set(48, p.y * 0.9 + 2, p.z * 0.9 - 2)
        shake(eye, t, 0.05 + pulse(t, 5.2, 2) * 0.12)
      } else {
        camera.fov = lens(36, aspect, 0.86)
        move(eye, t, 7, 13, [-26, 5, 72], [-34, 11, 84], 0)
        aim.set(4, lerp(p.y * 0.7, 5, ramp(t, 8, 10)), 0)
        sway(eye, live, 0.14)
      }
      camera.lookAt(aim)
      field.update(t + (live - t) * 0.25)
    },
    dispose: f.dispose,
  }
}
