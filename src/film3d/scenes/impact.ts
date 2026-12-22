/** Einschlag: ruhiger Flug, Meteoritenfeld voraus, fünf Treffer, danach treibt das Schiff leckgeschlagen im All. */
import { AdditiveBlending, Color, Group, MeshStandardMaterial, Sprite, SpriteMaterial, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { IMPACT_HITS } from '../../ship/cues'
import { createAres1, glowTexture, hullRadius } from '../ares1'
import { createWound, woundTexture } from '../damage'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { createChunks, createSmoke, createSparks, rockGeometry, rockMaterial, shardGeometry } from '../particles'
import { createEarth, createMars, createStars } from '../planets'
import { bakeSpace, createRig } from '../stage'
import type { BuildContext } from '../stage'
import { breathe, clamp01, keys, lens, lerp, move, pulse, ramp, rng, shake, sway } from '../util'

const [FIRST] = IMPACT_HITS
const LAST = IMPACT_HITS[IMPACT_HITS.length - 1]
/** Treffer am Rumpf: Höhe und Winkel, alle auf der Seite zur Kamera. */
const WOUNDS = [[21, -0.5], [31, 0.35], [12.5, 0.1], [26, 0.75], [17, -0.15]] as const

export async function createImpact(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 36, shadow: 48 })
  const look = defaultLook()
  const sunDir = new Vector3(0.62, 0.42, 0.66).normalize()
  const env = bakeSpace(ctx.renderer, sunDir, { color: '#b8603a', dir: new Vector3(-0.7, -0.5, -0.6), size: 16, gain: 0.45 })
  scene.environment = env
  scene.environmentIntensity = 1.7

  const [stars, earth, mars] = await Promise.all([createStars(0.9), createEarth(150, sunDir), createMars(700, sunDir)])
  earth.group.position.set(-900, 160, -1700)
  mars.group.position.set(4300, 700, -3600)
  scene.add(stars, earth.group, mars.group)

  // Das Schiff fliegt waagerecht in Richtung +x, die Fensterseite zeigt zur Kamera (+z)
  const ship = new Group()
  const ares = await createAres1()
  ares.group.position.y = -25
  const body = new Group()
  body.add(ares.group)
  body.rotation.set(0, -Math.PI / 2, 0)
  const lying = new Group()
  lying.add(body)
  lying.rotation.z = -Math.PI / 2
  ship.add(lying)
  scene.add(ship)

  // Schäden sitzen am Rumpf und bewegen sich mit ihm
  const holes = woundTexture()
  const wounds = WOUNDS.map(([y, a], i) => {
    const { mesh, mat } = createWound(holes, y, a, [5.4, 4.6, 5.8, 4.2, 6.4][i])
    ares.group.add(mesh)
    return { mesh, mat, at: IMPACT_HITS[i], local: new Vector3(Math.cos(a) * hullRadius(y), y, Math.sin(a) * hullRadius(y)), normal: new Vector3(Math.cos(a), 0, Math.sin(a)) }
  })
  const flares = wounds.map(() => {
    const s = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#ffac78').multiplyScalar(2.4), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))
    s.renderOrder = 9
    scene.add(s)
    return s
  })
  const place = wounds.map(() => ({ pos: new Vector3(), out: new Vector3() }))

  // --- Meteoriten ---
  const rand = rng(99)
  const rocks = Array.from({ length: 170 }, () => Array.from({ length: 8 }, rand))
  const stone = rockMaterial('#6f665c')
  const field: BufferGeometry[] = []
  for (const seed of [1, 2, 3]) {
    field.push(rockGeometry(seed, 11))
    await breathe()
  }
  const DRIFT = 95 // Einheiten je Sekunde auf das Schiff zu
  const distant = field.map((geo, g) => createChunks(56, geo, stone, (i, t, o) => {
    const s = rocks[i + g * 56]
    const near = s[6] > 0.86
    // Kommt von vorn (+x) und zieht am Schiff vorbei, nie hindurch
    o.x = 700 + s[0] * 1000 - (t - 4) * DRIFT * (0.75 + s[1] * 0.5)
    const lane = 13 + s[2] ** 1.5 * 210
    const a = s[3] * Math.PI * 2
    o.y = Math.sin(a) * lane
    o.z = Math.cos(a) * lane * 0.9 - 24
    o.size = near ? 7 + s[4] * 9 : 0.7 + s[4] ** 3 * 7
    if (lane - o.size < 11) o.size = Math.max(0.5, lane - 11)
    o.rx = s[5] * 6 + t * (s[4] - 0.5) * 1.7
    o.ry = s[1] * 6 + t * (s[2] - 0.5) * 1.5
    o.rz = s[0] * 6
    return o.x > -420
  }))
  distant.forEach((d) => { d.mesh.castShadow = false; scene.add(d.mesh) })
  // Die fünf Brocken, die treffen
  const strikers = createChunks(5, field[1], stone, (i, t, o) => {
    const left = IMPACT_HITS[i] - t
    if (left < 0 || left > 1.6) return false
    const { pos, out } = place[i]
    o.x = pos.x + left * (150 + i * 12) + out.x * left * 20
    o.y = pos.y + left * (26 - i * 13)
    o.z = pos.z + left * (46 + i * 4)
    o.size = [1.5, 1.2, 1.8, 1.1, 2.3][i]
    o.rx = t * 5 + i
    o.ry = t * 3
    o.rz = 0
    return true
  })
  scene.add(strikers.mesh)

  // Funken, Splitter und austretende Luft je Treffer
  const bits = Array.from({ length: 700 }, () => Array.from({ length: 6 }, rand))
  const burst = (i: number, per: number) => ({ k: Math.min(4, Math.floor(i / per)), s: bits[i % bits.length] })
  const sparks = createSparks(600, '#fff0c8', (i, t, o) => {
    const { k, s } = burst(i, 120)
    const age = t - IMPACT_HITS[k]
    const life = 0.35 + s[4] * 1.5
    if (age < 0 || age > life) return false
    const { pos, out } = place[k]
    const speed = 16 + s[3] ** 2 * 74
    const vx = (out.x * 0.9 + (s[0] - 0.5) * 1.9 - 0.45) * speed
    const vy = (out.y * 0.9 + (s[1] - 0.5) * 1.9) * speed
    const vz = (out.z * 0.9 + (s[2] - 0.5) * 1.5) * speed
    const tail = Math.min(age, 0.045)
    o.ax = pos.x + vx * (age - tail); o.ay = pos.y + vy * (age - tail); o.az = pos.z + vz * (age - tail)
    o.bx = pos.x + vx * age; o.by = pos.y + vy * age; o.bz = pos.z + vz * age
    o.heat = (1 - age / life) ** 1.4
    o.width = 0.0022 + s[5] * 0.003
    return true
  })
  scene.add(sparks.mesh)
  const debris = createChunks(150, shardGeometry(), new MeshStandardMaterial({ color: '#8b9096', metalness: 0.9, roughness: 0.4 }), (i, t, o) => {
    const { k, s } = burst(i, 30)
    const age = t - IMPACT_HITS[k]
    if (age < 0) return false
    const { pos, out } = place[k]
    const speed = 2 + s[3] ** 2 * 26
    const far = speed * (age + 0.4 * (1 - Math.exp(-age * 6)))
    o.x = pos.x + (out.x + (s[0] - 0.5) * 1.6 - 0.3) * far
    o.y = pos.y + (out.y + (s[1] - 0.5) * 1.6) * far
    o.z = pos.z + (out.z + (s[2] - 0.5) * 1.3) * far
    o.size = 0.12 + s[4] ** 3 * 0.85
    o.rx = s[0] * 6 + age * (s[1] - 0.5) * 9
    o.ry = s[2] * 6 + age * (s[3] - 0.5) * 8
    o.rz = age * 2 * s[5]
    return true
  })
  scene.add(debris.mesh)
  const fireballs = createSmoke(150, (i, t, o) => {
    const { k, s } = burst(i, 30)
    const age = t - IMPACT_HITS[k]
    const life = 0.6 + s[4] * 1.1
    if (age < 0 || age > life) return false
    const { pos, out } = place[k]
    const far = (3 + s[3] * 15) * (1 - Math.exp(-age * 3.6))
    o.x = pos.x + (out.x + (s[0] - 0.5) * 1.5) * far - age * 5
    o.y = pos.y + (out.y + (s[1] - 0.5) * 1.5) * far
    o.z = pos.z + (out.z + (s[2] - 0.5) * 1.2) * far
    o.size = 0.8 + (2 + s[5] * 2.6) * (1 - Math.exp(-age * 3)) + age * 0.7
    o.turn = s[0] * 6.3 + age * (s[1] - 0.5) * 2
    o.alpha = ramp(age, 0, 0.05) * (1 - age / life) ** 1.6 * 0.62
    o.hot = Math.exp(-age * 3.4) * 9
    o.tint = 0.3 + s[2] * 0.3
    return true
  }, { light: sunDir, sun: '#fff0dd', ambient: '#1c1e26', hot: '#ff8a34', sunGain: 1.2 })
  // Luft entweicht als weißer Strahl
  const leak = createSmoke(210, (i, t, o) => {
    const k = [0, 2, 4][i % 3]
    const s = bits[i]
    const life = 1.5 + s[4] * 0.8
    const shift = (i / 210) * life
    const age = (t - IMPACT_HITS[k] + shift) % life
    if (t - IMPACT_HITS[k] - age < 0.15) return false
    const { pos, out } = place[k]
    const p = age / life
    const far = 26 * p * (1 - p * 0.28)
    o.x = pos.x + out.x * far + (s[0] - 0.5) * far * 0.3 - p * p * 6
    o.y = pos.y + out.y * far + (s[1] - 0.5) * far * 0.3 + p * 1.6 * (k - 2)
    o.z = pos.z + out.z * far + (s[2] - 0.5) * far * 0.3
    o.size = 0.35 + p * 5
    o.turn = s[3] * 6.3 + p * 1.5
    o.alpha = ramp(p, 0, 0.06) * (1 - p) ** 1.5 * 0.5
    o.hot = 0
    o.tint = 1
    return true
  }, { light: sunDir, sun: '#ffffff', ambient: '#59606e', sunGain: 1.5 })
  scene.add(fireballs.mesh, leak.mesh)

  const eye = camera.position
  const aim = new Vector3()
  const alarm = new Color()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 5, blend: 0.45 }, { at: 9, blend: 0.4 }, { at: 12.1, blend: 0.25 }, { at: 16, blend: 0.9 }],
    update(t, shot, aspect, live) {
      // Jeder Treffer stößt das Schiff an, danach dreht es sich langsam weg
      let jolt = 0
      IMPACT_HITS.forEach((h, i) => { jolt += pulse(t, h, 5) * (i === 4 ? 1.7 : 1) })
      const after = Math.max(0, t - LAST)
      const roll = IMPACT_HITS.reduce((v, h, i) => v + (1 - Math.exp(-Math.max(0, t - h) * 1.3)) * [0.05, -0.04, 0.07, 0.04, 0.12][i], 0)
      ship.position.set(0, Math.sin(t * 0.5) * 0.5 - roll * 9 - after * 0.55, 0)
      ship.rotation.set(roll * 1.5 + after * 0.035, 0, Math.sin(t * 0.4) * 0.012 - roll * 0.55 - after * 0.02)
      const power = shot >= 3 ? keys(t, [[LAST - 0.1, 0.55], [LAST + 0.1, 0.1], [LAST + 0.35, 0.45], [LAST + 0.6, 0.05], [LAST + 1.4, 0]]) : 0.55
      ares.set(live, power, 1)
      ship.updateMatrixWorld(true)
      wounds.forEach((w, i) => {
        const age = t - w.at
        w.mesh.visible = age >= 0
        w.mat.emissiveIntensity = age < 0 ? 0 : 0.3 + Math.exp(-age * 0.8) * 3.4 + Math.max(0, Math.sin(t * 9 + i * 2)) * 0.12
        place[i].pos.copy(w.local).applyMatrix4(ares.group.matrixWorld)
        place[i].out.copy(w.normal).transformDirection(ares.group.matrixWorld)
        flares[i].position.copy(place[i].pos).addScaledVector(place[i].out, 1.2)
        flares[i].material.opacity = clamp01(pulse(t, w.at, 9))
        flares[i].scale.setScalar(10 + 42 * pulse(t, w.at, 6))
      })
      // Alarmlicht im Inneren: Fenster blinken rot
      const red = ramp(t, 0.9, 1.4) * (0.5 + 0.5 * Math.sin(t * 5.2))
      ares.glass.emissive.set('#ffcf8a').lerp(alarm.set('#ff2412'), red)
      ares.glass.emissiveIntensity = t > LAST ? (Math.sin(live * 23) + Math.sin(live * 31) > -0.4 ? 1.2 : 0.1) : 1.6 + red

      sun.color.set('#fff2e2')
      sun.intensity = 1.5
      sun.target.position.set(0, 0, 0)
      sun.position.copy(sunDir).multiplyScalar(180)
      fill.intensity = 0.55
      let hottest = 0
      IMPACT_HITS.forEach((h, i) => {
        const p = pulse(t, h, 5.5)
        if (p > hottest) { hottest = p; fire.position.copy(place[i].pos).addScaledVector(place[i].out, 5) }
      })
      fire.intensity = hottest * 2600
      look.exposure = 1.05
      look.bloom = 0.5
      look.flash = Math.max(pulse(t, FIRST, 8) * 0.4, pulse(t, LAST, 6) * 0.6)

      if (shot === 0) {
        camera.fov = lens(34, aspect, 0.86)
        move(eye, t, -1, 6, [-52, 12, 64], [-28, 7, 70], 0)
        aim.set(lerp(-3, 4, ramp(t, 0, 6)), 0, 0)
        sway(eye, t, 0.1)
      } else if (shot === 1) {
        // Über die Nase hinweg auf das Feld
        camera.fov = lens(46, aspect, 0.5)
        move(eye, t, 4.6, 9.6, [-44, 15, 17], [-33, 12.5, 14], 0)
        aim.set(120, 2, -14)
        sway(eye, t, 0.09)
      } else if (shot === 2) {
        camera.fov = lens(46, aspect, 0.8)
        move(eye, t, 8.8, 12.6, [50, 8, 34], [40, 4, 40], 0)
        aim.set(6, 0, -4)
        sway(eye, t, 0.12)
        shake(eye, t, 0.05)
      } else if (shot === 3) {
        camera.fov = lens(36, aspect, 0.86)
        move(eye, t, 12, 16.4, [14, 7, 52], [-8, 2, 58], 0)
        aim.set(-3, -1, 0)
        sway(eye, t, 0.15)
        shake(eye, t, jolt * 1.7)
      } else {
        camera.fov = lens(34, aspect, 0.9)
        move(eye, t, 15.6, 22, [-24, -9, 66], [-38, -13, 88], 0)
        aim.set(2, lerp(3.5, 6, ramp(t, 16, 21)), 0)
        sway(eye, live, 0.14)
      }
      camera.lookAt(aim)
      const share = ctx.quality().particles
      distant.forEach((d) => d.update(t))
      strikers.update(t)
      sparks.update(t, aspect)
      debris.update(t)
      fireballs.update(t, camera, share)
      leak.update(live, camera, share)
    },
    dispose() {
      disposeScene(scene)
      env.dispose()
      holes.map.dispose()
      holes.emissiveMap.dispose()
    },
  }
}
