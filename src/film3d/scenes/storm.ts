/** Ionensturm: Die Sonne bricht aus, die Welle trifft die ARES 1. Die Kamera fliegt durch die Fenster bis in den Serverraum. */
import { Group, PointLight, Vector3 } from 'three'
import { STORM_INSIDE, STORM_SURGE, STORM_ZOOM } from '../../ship/cues'
import type { FilmScene } from '../engine'
import { createArcs, createField, createShell, createSun } from '../effects'
import { createFlight } from '../flight'
import { bakeRoom, createServerAisle } from '../interior'
import { createSmoke, createSparks } from '../particles'
import { createPerson, idle, setArm } from '../people'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, pulse, ramp, rng, shake, sway } from '../util'

/** Die Welle erreicht das Schiff. */
const HIT = 4.9

export async function createStorm(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: true, sun: new Vector3(-0.86, 0.16, 0.34), glow: '#4a86d0' })
  const { scene, camera, look, ares, ship, sun, fill, fire, stars } = f
  const outside = new Group()
  const star = createSun(4600)
  star.mesh.position.set(-4200, 420, -3300)
  const front = [createShell('#8fd0ff'), createShell('#7a9cff'), createShell('#8fd0ff')]
  const field = await createField({ count: 120, speed: 24, spread: 150, ahead: 700, from: 3, path: (_t, o) => { o.set(0, 0, 0) } })
  outside.add(star.mesh, ...front.map((w) => w.mesh), field.group)
  const rand = rng(88)
  const seeds = Array.from({ length: 520 }, () => Array.from({ length: 6 }, rand))
  const ions = createSparks(520, '#cfeeff', (i, t, o) => {
    const s = seeds[i]
    const strength = keys(t, [[3, 0], [HIT, 1], [9.5, 0.75], [12, 0.6]])
    if (s[5] > strength) return false
    const v = 190 + s[3] * 160
    const span = 420
    const x = -210 + (((s[0] * span + t * v) % span) + span) % span
    const a = s[1] * 6.3
    const r = 7 + s[2] ** 0.7 * 75
    o.ay = o.by = Math.sin(a) * r + x * -0.05
    o.az = o.bz = Math.cos(a) * r + x * 0.1
    o.ax = x - 9 - s[4] * 12
    o.bx = x
    o.heat = 0.32 + s[4] * 0.5
    o.width = 0.0012 + s[4] * 0.0012
    return true
  }, '#5f8dff')
  const spots = [[12, 0.4, 20, -0.2], [20, 0.9, 29, 0.3], [28, -0.6, 35, 0.1], [8, -0.9, 17, -0.4], [31, 0.8, 38, 0.2], [15, 0, 23, 0.5]]
  const arcs = createArcs(spots.map(() => ({ from: new Vector3(), to: new Vector3() })))
  outside.add(ions.mesh, arcs.mesh)
  scene.add(outside)

  // --- Serverraum ---
  const inside = new Group()
  const aisle = createServerAisle(19)
  inside.add(aisle.group)
  const roomEnv = bakeRoom(ctx, '#07090c', [
    { pos: [0, 3, -3], size: [1.2, 14], color: '#dcecff', gain: 4 }, { pos: [-1, 1.2, -4], size: [8, 2], color: '#2f8f6a', gain: 0.35 }, { pos: [1, 1.2, -4], size: [8, 2], color: '#2f6a8f', gain: 0.35 },
  ])
  const lamps = [-1, -5.5, -10.5].map((z) => { const l = new PointLight('#d6e8ff', 0, 0, 1.8); l.position.set(0, 2.7, z); inside.add(l); return l })
  const alarm = new PointLight('#ff2a14', 0, 0, 1.6)
  inside.add(alarm)
  const tech = createPerson({ accent: '#5a70a6' })
  tech.group.position.set(-0.28, 0, -6.4)
  inside.add(tech.group)
  const breaks = [[-0.9, 1.7, -2.6, 0], [0.9, 1.1, -4.4, 0.35], [-0.9, 0.8, -5.9, 0.9], [0.9, 1.9, -7.4, 1.5], [-0.9, 1.5, -9.4, 2.1], [0.9, 1.3, -11.4, 2.8]]
  const zap = createSparks(300, '#fff0cc', (i, t, o) => {
    const s = seeds[i]
    const [x, y, z, late] = breaks[i % breaks.length]
    const life = 0.3 + s[4] * 0.7
    const age = (((t + s[5] * life) % life) + life) % life
    const born = t - age
    const since = born - STORM_SURGE - late
    if (since < 0 || (since > 0.5 && Math.sin(born * 5 + late * 9) + Math.sin(born * 8.3 + late) < 0.75)) return false
    const v = 1.2 + s[3] ** 2 * 5
    const vx = -Math.sign(x) * (0.4 + s[0]) * v
    const vy = (s[1] - 0.25) * 1.6 * v
    const vz = (s[2] - 0.5) * 1.6 * v
    const at = (q: number): [number, number, number] => [x + vx * q, Math.max(0.01, y + vy * q - 4.4 * q * q), z + vz * q]
    ;[o.ax, o.ay, o.az] = at(Math.max(0, age - 0.035))
    ;[o.bx, o.by, o.bz] = at(age)
    o.heat = (1 - age / life) ** 1.2
    o.width = 0.0022
    return true
  })
  const smoke = createSmoke(110, (i, t, o) => {
    const s = seeds[i]
    const [x, y, z, late] = breaks[i % breaks.length]
    const life = 3.4 + s[4] * 2
    const age = (((t + s[5] * life) % life) + life) % life
    if (t - age < STORM_SURGE + late + 0.1) return false
    const p = age / life
    o.x = x * (1 - p * 0.5) + (s[0] - 0.5) * p * 0.7
    o.y = Math.min(2.7, y + p * 1.9)
    o.z = z + (s[2] - 0.5) * p * 1.6
    o.size = 0.1 + p * 0.85
    o.turn = s[3] * 6 + p * 2
    o.alpha = ramp(p, 0, 0.15) * (1 - p) ** 1.1 * 0.34
    o.hot = 0
    o.tint = 0.7
    return true
  }, { light: new Vector3(0, 1, 0.3), sun: '#c8b8b0', ambient: '#4a3c3c' })
  inside.add(zap.mesh, smoke.mesh)
  scene.add(inside)

  const spaceEnv = scene.environment
  const eye = camera.position
  const aim = new Vector3()
  const window = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3, blend: 0.9 }, { at: STORM_INSIDE, blend: 0.55, kind: 'flash' }],
    update(t, shot, aspect, live) {
      const room = shot === 2
      outside.visible = ship.visible = stars.visible = !room
      inside.visible = room
      // Drinnen scheint keine Sonne: spart die Schattenberechnung
      sun.visible = !room
      camera.near = room ? 0.04 : 0.5
      scene.environment = room ? roomEnv : spaceEnv
      const share = ctx.quality().particles
      if (!room) {
        const gust = t < HIT ? 0 : Math.exp(-(t - HIT) * 0.42)
        ship.position.set(gust * 3.5, Math.sin(t * 2.1) * gust * 1.6 + Math.sin(live * 0.5) * 0.3, 0)
        ship.rotation.set(Math.sin(t * 3.1) * gust * 0.2, 0, Math.sin(t * 2.4 + 1) * gust * 0.1)
        const cut = t > HIT && Math.sin(t * 29) + Math.sin(t * 17) > 0.9
        ares.set(live, cut ? 0.12 : 0.6, 1)
        ares.glass.emissive.set('#ffcf8a')
        ares.glass.emissiveIntensity = t > HIT && Math.sin(t * 37) + Math.sin(t * 23) > 0.7 ? 0.1 : 1.6
        f.follow()
        const flare = keys(t, [[0, 0.1], [1.2, 0.15], [2.4, 1], [7, 0.6]])
        star.set(live, flare)
        front.forEach((w, i) => {
          const q = (t - 2.2 - i * 1.15) / 3.1
          w.mesh.position.copy(star.mesh.position)
          w.set(700 + q * 5400, q > 0 && q < 1.6 ? 2.4 * Math.min(1, q * 4) * (1 - q / 1.6) : 0, t, 1)
        })
        ions.update(t, aspect)
        spots.forEach(([y0, a0, y1, a1], i) => { f.spot(y0, a0, 0.15, arcs.paths[i].from); f.spot(y1, a1, 0.15, arcs.paths[i].to) })
        arcs.update(t, aspect, keys(t, [[HIT - 0.1, 0], [HIT, 1], [7, 0.55], [9, 0.75], [11.6, 0.9]]))
        field.update(t)
        sun.color.set('#ffe6c8')
        sun.intensity = 1.6 + flare * 1.6
        fill.intensity = 0.55
        f.spot(24, 0, 10, fire.position)
        fire.color.set('#9fd4ff')
        fire.intensity = t > HIT ? 500 * Math.max(0, Math.sin(t * 23) * Math.sin(t * 11)) + 900 * pulse(t, HIT, 4) : 0
        look.exposure = 1.05
        look.bloom = 0.55
        look.warmth = 0
        look.flash = pulse(t, HIT, 5) * 0.6 + pulse(t, 6.1, 9) * 0.25 + pulse(t, 7.3, 9) * 0.22 + ramp(t, STORM_INSIDE - 0.3, STORM_INSIDE) * 0.9
        look.glitch = t > HIT ? 0.16 + pulse(t, HIT, 2) * 0.5 : 0
        if (shot === 0) {
          // Blick zur Sonne, das Schiff zieht davor vorbei
          camera.fov = lens(34, aspect, 0.72)
          move(eye, t, -0.5, 4.2, [62, 3, 66], [54, -1, 62], 0)
          aim.set(lerp(-14, -20, ramp(t, 0, 4)), 5, -14)
        } else {
          camera.fov = lens(38, aspect, lerp(0.86, 0.3, ramp(t, STORM_ZOOM, STORM_ZOOM + 1.6)))
          move(eye, t, 2.6, 9.4, [26, 9, 66], [12, 3, 62], 0)
          aim.set(3, 0, 0)
          // Zoom auf das Schiff: Die Kamera fliegt bis an die Fenster heran
          const p = ramp(t, STORM_ZOOM, STORM_INSIDE + 0.2)
          f.spot(39.4, 0, 1.4, window)
          eye.lerp(window, p ** 1.5)
          aim.lerp(f.spot(39.4, 0, -4), Math.min(1, p * 1.7))
          shake(eye, t, (0.12 + pulse(t, HIT, 1.6) * 0.9) * (t > HIT ? 1 - p : 0))
        }
        sway(eye, live, 0.05)
      } else {
        const since = t - STORM_SURGE
        const fail = ramp(t, STORM_SURGE + 0.15, STORM_SURGE + 3.4)
        const flick = since < 0 ? 1 : since < 2.4 ? (Math.sin(t * 43) + Math.sin(t * 29) > 0.1 ? 0.8 : 0.08) : 0.04
        aisle.update(live, fail, flick)
        lamps.forEach((l) => { l.intensity = 9 * flick })
        const red = since < 0.4 ? 0 : 0.45 + 0.55 * Math.max(0, Math.sin(live * 4.4))
        alarm.position.set(0, 2.4, -4.5 + Math.sin(live * 1.1) * 2)
        alarm.intensity = red * 15
        const [bx, by, bz] = breaks[Math.floor(Math.abs(t * 3)) % breaks.length]
        fire.position.set(bx * 0.7, by, bz)
        fire.color.set('#bfe0ff')
        fire.intensity = since > 0 ? Math.max(0, Math.sin(t * 31) * Math.sin(t * 13)) * 12 + pulse(t, STORM_SURGE, 4) * 60 : 0
        sun.intensity = 0
        fill.intensity = since < 0 ? 0.25 : 0.08
        scene.environmentIntensity = 0.12 + flick * 0.8
        look.exposure = 1.2
        look.bloom = 0.6
        look.warmth = 0
        look.flash = pulse(t, STORM_SURGE, 6) * 0.65
        look.glitch = since < 0 ? 0 : Math.min(0.7, pulse(t, STORM_SURGE, 1.7) * 0.7 + (Math.sin(live * 2.1) + Math.sin(live * 5.7) > 1.5 ? 0.35 : 0))
        // Die Person prüft einen Schrank, schreckt zurück und fasst sich an den Helm
        idle(tech, live, 2)
        const shock = ramp(t, STORM_SURGE, STORM_SURGE + 0.3)
        tech.group.rotation.y = lerp(1.15, 0.35, ramp(t, STORM_SURGE + 0.1, STORM_SURGE + 0.9))
        tech.group.position.x = lerp(-0.28, 0.12, ramp(t, STORM_SURGE, STORM_SURGE + 0.6))
        const down = ramp(t, STORM_SURGE + 2.6, STORM_SURGE + 3.8)
        setArm(tech.armL, -1, lerp(lerp(1.2, 2.5, shock), 0.35, down), lerp(0.1, 0.5, shock), lerp(lerp(0.6, 1.9, shock), 0.4, down))
        setArm(tech.armR, 1, lerp(lerp(1.35, 2.5, shock), 0.3, down), lerp(0.05, 0.5, shock), lerp(lerp(0.4, 1.9, shock), 0.4, down))
        tech.upper.rotation.x = -0.12 * shock * (1 - down)
        camera.fov = lens(58, aspect, 0.5)
        move(eye, t, STORM_INSIDE - 0.6, 25, [0.16, 1.62, 1.5], [-0.05, 1.5, -2.7], 0.3)
        aim.set(0, 1.42, -9)
        sway(eye, live, 0.012)
        shake(eye, t, pulse(t, STORM_SURGE, 3) * 0.06)
        zap.update(t < 26 ? t : live, aspect)
        smoke.update(live, camera, share)
      }
      scene.environmentIntensity = room ? scene.environmentIntensity : 1.7
      camera.lookAt(aim)
    },
    dispose() { f.dispose(); roomEnv.dispose() },
  }
}
