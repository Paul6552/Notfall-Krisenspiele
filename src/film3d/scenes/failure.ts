/** Mission in Gefahr: Die ARES 1 treibt ohne Antrieb, nur das Notlicht blinkt. */
import { AdditiveBlending, Color, MeshStandardMaterial, Sprite, SpriteMaterial, Vector3 } from 'three'
import { glowTexture } from '../ares1'
import { createWound, woundTexture } from '../damage'
import type { FilmScene } from '../engine'
import { createArcs } from '../effects'
import { createFlight } from '../flight'
import { createChunks, createSmoke, shardGeometry } from '../particles'
import { createMars } from '../planets'
import type { BuildContext } from '../stage'
import { lens, lerp, move, ramp, rng, sway } from '../util'

export async function createFailure(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: false, sun: new Vector3(-0.6, 0.35, -0.35) })
  const { scene, camera, look, ares, ship, sunDir, sun, fill, fire } = f
  const mars = await createMars(1100, sunDir)
  mars.group.position.set(1900, -700, -3300)
  scene.add(mars.group)
  const holes = woundTexture()
  const spots = [[21, -0.4, 6], [31, 0.4, 4.5], [11, 0.15, 6.5]].map(([y, a, s]) => { const w = createWound(holes, y, a, s); ares.group.add(w.mesh); return { ...w, y, a, pos: new Vector3() } })
  const rand = rng(71)
  const seeds = Array.from({ length: 160 }, () => Array.from({ length: 6 }, rand))
  const debris = createChunks(110, shardGeometry(), new MeshStandardMaterial({ color: '#8b9096', metalness: 0.9, roughness: 0.4 }), (i, t, o) => {
    const s = seeds[i]
    const r = 9 + s[3] * 46
    const a = s[0] * 6.3 + t * 0.02
    o.x = (s[1] - 0.5) * 95 + t * (s[2] - 0.5) * 1.2
    o.y = Math.sin(a) * r * 0.6
    o.z = Math.cos(a) * r * 0.7
    o.size = 0.12 + s[4] ** 3 * 1
    o.rx = s[0] * 6 + t * (s[1] - 0.5) * 1.4; o.ry = s[2] * 6 + t * (s[3] - 0.5); o.rz = 0
    return true
  })
  const leak = createSmoke(90, (i, t, o) => {
    const s = seeds[i]
    const w = spots[i % 3]
    const life = 2.4 + s[4] * 1.4
    const p = ((t + s[5] * life) % life) / life
    o.x = w.pos.x + (s[0] - 0.5) * p * 5
    o.y = w.pos.y + (s[1] - 0.2) * p * 6
    o.z = w.pos.z + p * 9
    o.size = 0.4 + p * 4
    o.turn = s[3] * 6 + p
    o.alpha = ramp(p, 0, 0.1) * (1 - p) ** 1.4 * 0.3
    o.hot = 0
    o.tint = 0.8
    return true
  }, { light: sunDir, sun: '#cfd6e2', ambient: '#3a3f4a' })
  const arcs = createArcs([0, 1, 2].map(() => ({ from: new Vector3(), to: new Vector3() })))
  const lamps = [[34, 0.9], [8, -0.8]].map(([y, a]) => {
    const s = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#ff3a24').multiplyScalar(2.4), blending: AdditiveBlending, depthWrite: false, transparent: true }))
    scene.add(s)
    return { s, y, a }
  })
  scene.add(debris.mesh, leak.mesh, arcs.mesh)
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }],
    update(t, _shot, aspect, live) {
      ship.position.set(0, -1 - live * 0.05, 0)
      ship.rotation.set(0.35 + live * 0.06, 0.12, -0.22 - live * 0.035)
      ares.set(live, 0, 1)
      f.follow()
      spots.forEach((w, i) => { f.spot(w.y, w.a, 0.4, w.pos); w.mat.emissiveIntensity = 0.35 + 0.2 * Math.sin(live * 5 + i * 2) })
      arcs.paths.forEach((p, i) => { p.from.copy(spots[i].pos); f.spot(spots[i].y + 3 - i, spots[i].a + 0.35, 0.3, p.to) })
      const beat = Math.max(0, Math.sin(live * 2.9)) ** 2
      lamps.forEach(({ s, y, a }) => { f.spot(y, a, 0.7, s.position); s.scale.setScalar(2 + beat * 9) })
      f.spot(24, 0.2, 9, fire.position)
      fire.color.set('#ff2a14')
      fire.intensity = 60 + beat * 700
      ares.glass.emissive.set('#ff2412')
      ares.glass.emissiveIntensity = 0.15 + beat * 1.5
      sun.intensity = 2.4
      fill.intensity = 0.2
      look.exposure = 0.95
      look.glitch = Math.sin(live * 1.9) + Math.sin(live * 4.3) > 1.5 ? 0.3 : 0
      camera.fov = lens(36, aspect, 0.86)
      move(eye, t, -1, 11, [22, 6, 56], [-6, 10, 74], 0)
      aim.set(lerp(2, 0, t / 9), 3, 0)
      sway(eye, live, 0.14)
      camera.lookAt(aim)
      debris.update(live)
      leak.update(live, camera, ctx.quality().particles)
      arcs.update(live, aspect, Math.sin(live * 1.7) + Math.sin(live * 3.7) > 0.7 ? 0.7 : 0)
    },
    dispose() { f.dispose(); holes.map.dispose(); holes.emissiveMap.dispose() },
  }
}
