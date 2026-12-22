/** Ein Meteorit zerschlägt die Satellitenschüssel. */
import { AdditiveBlending, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Sprite, SpriteMaterial, Vector2, Vector3 } from 'three'
import { DISH_HIT } from '../../ship/cues'
import { glowTexture } from '../ares1'
import type { FilmScene } from '../engine'
import { createField, createShell } from '../effects'
import { createFlight } from '../flight'
import { createChunks, createSmoke, createSparks, rockGeometry, rockMaterial, shardGeometry } from '../particles'
import { createMars } from '../planets'
import type { BuildContext } from '../stage'
import { lens, lerp, move, pulse, ramp, rng, shake, sway } from '../util'

export async function createDish(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36 })
  const { scene, camera, look, ares, ship, sunDir, fill, fire } = f
  const mars = await createMars(900, sunDir)
  mars.group.position.set(2600, -300, -4200)
  const field = await createField({ count: 90, speed: 60, spread: 260, big: 0.08 })
  scene.add(mars.group, field.group)
  const wave = createShell('#5dffb0')
  const wave2 = createShell('#5dffb0')
  scene.add(wave.mesh, wave2.mesh)

  // Bruchstücke: dieselbe Schüssel, in Segmente geteilt
  const white = new MeshStandardMaterial({ color: '#dfe4e8', metalness: 0.15, roughness: 0.45, side: DoubleSide })
  const pieces = new Group()
  pieces.position.copy(ares.bowl.position)
  pieces.rotation.copy(ares.bowl.rotation)
  ares.mast.add(pieces)
  const rand = rng(5)
  const parts = Array.from({ length: 22 }, (_, i) => {
    const outer = i >= 8
    const n = outer ? 14 : 8
    const k = outer ? i - 8 : i
    const [r0, r1] = outer ? [1.05, 2.1] : [0.02, 1.05]
    const pts = Array.from({ length: 6 }, (_, j) => { const r = r0 + ((r1 - r0) * j) / 5; return new Vector2(r, r * r * 0.17) })
    const geo = new LatheGeometry(pts, 5, (k / n) * Math.PI * 2, (Math.PI * 2) / n)
    geo.computeBoundingSphere()
    const c = geo.boundingSphere!.center.clone()
    geo.translate(-c.x, -c.y, -c.z)
    const mesh = new Mesh(geo, white)
    mesh.castShadow = true
    pieces.add(mesh)
    const out = c.clone().normalize().multiplyScalar(2 + rand() * 6).add(new Vector3((rand() - 0.5) * 5, 1 + rand() * 6, (rand() - 0.5) * 5))
    return { mesh, c, out, spin: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(9) }
  })

  const hub = new Vector3()
  const up = new Vector3()
  const rock = createChunks(1, rockGeometry(77, 14), rockMaterial('#6a5c50'), (_, t, o) => {
    const left = DISH_HIT - t
    if (left < 0 || left > 2.2) return false
    o.x = hub.x + left * 74
    o.y = hub.y + left * 34
    o.z = hub.z + left * 21
    o.rx = t * 2.4; o.ry = t * 3.1; o.rz = 0
    o.size = 1.15
    return true
  })
  const seeds = Array.from({ length: 420 }, () => Array.from({ length: 6 }, rand))
  const sparks = createSparks(420, '#fff0c8', (i, t, o) => {
    const s = seeds[i]
    // Erst der Einschlag, später sprüht der abgerissene Mast weiter
    const burst = i < 260
    const life = burst ? 0.4 + s[4] * 1.6 : 0.25 + s[4] * 0.5
    const age = burst ? t - DISH_HIT : (t + s[5] * life) % life
    if (age < 0 || age > life || (!burst && (t < DISH_HIT + 0.3 || Math.sin((t - age) * 4.1) + Math.sin((t - age) * 6.7) < 0.2))) return false
    const v = burst ? 8 + s[3] ** 2 * 60 : 2 + s[3] * 8
    const dx = (s[0] - 0.5) * 2 - (burst ? 0.5 : 0)
    const dy = (s[1] - 0.5) * 2
    const dz = (s[2] - 0.35) * 1.6
    const tail = Math.min(age, 0.05)
    o.ax = hub.x + dx * v * (age - tail); o.ay = hub.y + dy * v * (age - tail); o.az = hub.z + dz * v * (age - tail)
    o.bx = hub.x + dx * v * age; o.by = hub.y + dy * v * age; o.bz = hub.z + dz * v * age
    o.heat = (1 - age / life) ** 1.4
    o.width = 0.002 + s[5] * 0.002
    return true
  })
  const bits = createChunks(70, shardGeometry(), new MeshStandardMaterial({ color: '#c3c9cf', metalness: 0.7, roughness: 0.4 }), (i, t, o) => {
    const age = t - DISH_HIT
    if (age < 0) return false
    const s = seeds[i]
    const v = 1.5 + s[3] ** 2 * 17
    o.x = hub.x + ((s[0] - 0.5) * 2 - 0.4) * v * age
    o.y = hub.y + (s[1] - 0.5) * 2 * v * age
    o.z = hub.z + (s[2] - 0.35) * 1.7 * v * age
    o.size = 0.05 + s[4] ** 3 * 0.32
    o.rx = s[0] * 6 + age * 5; o.ry = s[1] * 6 + age * 4; o.rz = 0
    return true
  })
  const smoke = createSmoke(60, (i, t, o) => {
    const s = seeds[i]
    const age = t - DISH_HIT
    const life = 0.7 + s[4] * 1.3
    if (age < 0 || age > life) return false
    const far = (1 + s[3] * 6) * (1 - Math.exp(-age * 4))
    o.x = hub.x + (s[0] - 0.6) * 2 * far
    o.y = hub.y + (s[1] - 0.5) * 2 * far
    o.z = hub.z + (s[2] - 0.4) * 2 * far
    o.size = 0.5 + (1 + s[5] * 2) * (1 - Math.exp(-age * 3))
    o.turn = s[0] * 6 + age
    o.alpha = ramp(age, 0, 0.04) * (1 - age / life) ** 1.6 * 0.6
    o.hot = Math.exp(-age * 4.5) * 7
    o.tint = 0.5
    return true
  }, { light: sunDir, sun: '#fff0dd', ambient: '#20222a', hot: '#ff8a34' })
  const flare = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#ffc08a').multiplyScalar(2.4), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))
  flare.renderOrder = 9
  scene.add(rock.mesh, sparks.mesh, bits.mesh, smoke.mesh, flare)

  const eye = camera.position
  const aim = new Vector3()
  const alarm = new Color()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.7, blend: 0.9 }, { at: 10.1, blend: 0.9 }],
    update(t, shot, aspect, live) {
      const hit = pulse(t, DISH_HIT, 4)
      const after = ramp(t, DISH_HIT, DISH_HIT + 1.6)
      ship.position.set(0, Math.sin(live * 0.5) * 0.3 - after * 1.4, 0)
      ship.rotation.set(after * 0.16 + hit * 0.03, 0, Math.sin(live * 0.4) * 0.008 - after * 0.05)
      ares.set(live, 0.55, 1)
      f.follow()
      const broken = t >= DISH_HIT
      ares.bowl.visible = !broken
      pieces.visible = broken
      ares.bowl.getWorldPosition(hub)
      up.set(0, 1, 0).transformDirection(ares.bowl.matrixWorld)
      hub.addScaledVector(up, 0.4)
      const age = Math.max(0, t - DISH_HIT)
      parts.forEach(({ mesh, c, out, spin }) => {
        mesh.position.copy(c).addScaledVector(out, age * 1.4 + 0.5 * (1 - Math.exp(-age * 7)))
        mesh.rotation.set(spin.x * age, spin.y * age, spin.z * age)
      })
      // Sendesignal, solange die Schüssel noch lebt
      for (const [w, o] of [[wave, 0], [wave2, 0.8]] as const) {
        const q = ((live + o) % 1.6) / 1.6
        w.mesh.position.copy(hub)
        w.set(0.6 + q * 13, broken ? 0 : (1 - q) ** 1.6 * 0.42 * ramp(t, 3.9, 4.6), live)
      }
      const red = ramp(t, DISH_HIT + 0.3, DISH_HIT + 0.7) * (0.5 + 0.5 * Math.sin(live * 5.2))
      ares.glass.emissive.set('#ffcf8a').lerp(alarm.set('#ff2412'), red)
      ares.glass.emissiveIntensity = 1.6 + red
      fire.position.copy(hub)
      fire.color.set('#ffa25a')
      fire.intensity = hit * 900 + (broken ? Math.max(0, Math.sin(live * 31)) * 14 : 0)
      flare.position.copy(hub)
      flare.material.opacity = Math.min(1, pulse(t, DISH_HIT, 8))
      flare.scale.setScalar(5 + 20 * hit)
      fill.intensity = 0.55
      look.flash = pulse(t, DISH_HIT, 7) * 0.5
      look.glitch = broken ? Math.min(0.9, pulse(t, DISH_HIT + 0.9, 2.2) * 0.75 + (Math.sin(live * 2.3) + Math.sin(live * 5.1) > 1.35 ? 0.4 : 0)) : 0
      if (shot === 0) {
        camera.fov = lens(34, aspect, 0.86)
        move(eye, t, -0.5, 4.8, [-40, 9, 70], [-10, 0, 52], 0.6)
        aim.set(lerp(-2, 3, ramp(t, 0, 4)), -1, 0)
      } else if (shot === 1) {
        camera.fov = lens(38, aspect, 0.55)
        move(eye, t, 3.2, 11, [hub.x - 12.5, hub.y - 1.6, hub.z + 15], [hub.x - 9.5, hub.y + 2.4, hub.z + 13], 0)
        aim.copy(hub).add(new Vector3(0.6, 0.7, -1.2))
        shake(eye, t, hit * 0.7)
      } else {
        camera.fov = lens(36, aspect, 0.84)
        move(eye, t, 9.6, 15, [-22, -7, 48], [-34, -12, 70], 0.4)
        aim.set(3, 3.4, 0)
      }
      sway(eye, live, 0.05)
      camera.lookAt(aim)
      const share = ctx.quality().particles
      field.update(t + (live - t) * 0.3)
      rock.update(t)
      sparks.update(live < 14 ? t : live, aspect)
      bits.update(t)
      smoke.update(t, camera, share)
    },
    dispose: f.dispose,
  }
}
