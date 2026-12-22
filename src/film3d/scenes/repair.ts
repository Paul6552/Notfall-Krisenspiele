/** Reparatur: Zwei aus der Crew setzen draußen das neue Hitzeschild ein, danach geht die Sonne über dem Schiff auf. */
import { BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, TubeGeometry, Vector3 } from 'three'
import { SHIELD_TARGET } from '../../game/geometry'
import type { PieceKind } from '../../game/types'
import { createWound, woundTexture } from '../damage'
import type { FilmScene } from '../engine'
import { createSun } from '../effects'
import { createFlight } from '../flight'
import { createSparks } from '../particles'
import { createPerson, idle, setArm, setLeg } from '../people'
import { createMars } from '../planets'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, ramp, rng, sway } from '../util'

const TILE: Record<PieceKind, string> = { L: '#a8742c', M: '#3d7f74', S: '#5a70a6', Q: '#8c4a3a', P: '#7a6a8c' }
/** Mitte des Schilds auf der Hülle. */
const AT = 21
const STEP = 0.33
const DONE = 0.5 + SHIELD_TARGET.length * STEP

export async function createRepair(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36 })
  const { scene, camera, look, ares, ship, sun, sunDir, fill, fire } = f
  const mars = await createMars(1600, sunDir)
  // Die Sonne geht über dem Rand des Mars auf
  mars.group.position.set(3400, -1330, -3850)
  const star = createSun(5200)
  scene.add(mars.group, star.mesh)

  const holes = woundTexture()
  const wound = createWound(holes, AT, 0, 7)
  wound.mat.emissiveIntensity = 0.25
  ares.group.add(wound.mesh)

  // --- Schild: 14 Teile auf einer Platte, x = Hüllennormale, y = Längsachse ---
  const plate = new Group()
  plate.position.set(4.62, AT, 0)
  ares.group.add(plate)
  const scale = 0.92
  const frame = new Mesh(new ExtrudeGeometry((() => {
    const s = new Shape()
    s.moveTo(-4.2, -2.2); s.lineTo(4.2, -2.2); s.lineTo(4.2, 2.2); s.lineTo(-4.2, 2.2); s.closePath()
    const h = new Shape()
    h.moveTo(-4, -2); h.lineTo(-4, 2); h.lineTo(4, 2); h.lineTo(4, -2); h.closePath()
    s.holes.push(h)
    return s
  })(), { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), new MeshStandardMaterial({ color: '#c08a2e', metalness: 0.8, roughness: 0.4 }))
  const toHull = (o: Mesh | Group) => { o.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ'); o.scale.setScalar(scale) }
  toHull(frame)
  frame.position.x = -0.12
  plate.add(frame)
  const tiles = SHIELD_TARGET.map(({ kind, pts }, i) => {
    const s = new Shape()
    pts.forEach(([x, y], k) => (k ? s.lineTo(x - 4, 2 - y) : s.moveTo(x - 4, 2 - y)))
    s.closePath()
    const cx = pts.reduce((a, p) => a + p[0] - 4, 0) / pts.length
    const cy = pts.reduce((a, p) => a + 2 - p[1], 0) / pts.length
    const geo = new ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelOffset: -0.05, bevelThickness: 0.04, bevelSegments: 2 })
    geo.translate(-cx, -cy, 0)
    const holder = new Group()
    toHull(holder)
    const mesh = new Mesh(geo, new MeshStandardMaterial({ color: TILE[kind], roughness: 0.42, metalness: 0.45 }))
    mesh.castShadow = mesh.receiveShadow = true
    holder.add(mesh)
    plate.add(holder)
    return { mesh, cx, cy, at: 0.5 + i * STEP, seed: i }
  })

  // --- Zwei Personen mit Sicherungsleinen ---
  const crew = [{ accent: '#e08a1e', x: -6.6, y: 0.6 }, { accent: '#3f8f6a', x: 6.4, y: -1.2 }].map(({ accent, x, y }, i) => {
    const p = createPerson({ accent })
    p.group.scale.setScalar(1.25)
    scene.add(p.group)
    const line = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ color: '#d8dade', roughness: 0.6 }))
    line.geometry = new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 1.1, 0.5), new Vector3(i ? 1.6 : -1.6, 1.8, 1.6), new Vector3(i ? 3.4 : -3.2, 0.4, 1.2), new Vector3(i ? 4.6 : -4.6, 0.2, -1.3)]), 40, 0.022, 6)
    p.group.add(line)
    return { p, x, y }
  })

  // --- Schweißpunkt wandert über die Fugen ---
  const torch = (t: number, out: Vector3) => {
    const p = ((t * 0.21) % 1 + 1) % 1
    const u = lerp(-3.7, 0.4, Math.abs(p * 2 - 1))
    return out.set(u + AT - 25, Math.sin(t * 1.9) * 1.6 + 0.2, 4.95)
  }
  const welding = (t: number) => (t > 0.3 && t < DONE + 0.4 && Math.sin(t * 5.3) + Math.sin(t * 3.1 + 1) > -0.9 ? 1 : 0)
  const rand = rng(44)
  const seeds = Array.from({ length: 260 }, () => [rand(), rand(), rand(), rand(), rand()])
  const p0 = new Vector3()
  const sparks = createSparks(260, '#fff2d0', (i, t, o) => {
    const [a, b, c, d, e] = seeds[i]
    const life = 0.35 + d * 0.75
    const age = (((t + a * life) % life) + life) % life
    const born = t - age
    if (!welding(born)) return false
    torch(born, p0)
    const v = 2 + e * e * 11
    const vx = (b - 0.5) * 2 * v
    const vy = (c - 0.5) * 2 * v
    const vz = (0.3 + d) * v
    const tail = Math.min(age, 0.05)
    o.ax = p0.x + vx * (age - tail); o.ay = p0.y + vy * (age - tail); o.az = p0.z + vz * (age - tail)
    o.bx = p0.x + vx * age; o.by = p0.y + vy * age; o.bz = p0.z + vz * age
    o.heat = (1 - age / life) ** 1.3
    o.width = 0.0022
    return true
  })
  const arc = createSparks(2, '#dff0ff', (i, t, o) => {
    if (!welding(t)) return false
    torch(t, p0)
    const s = 0.05 + Math.abs(Math.sin(t * 90 + i)) * 0.06
    o.ax = p0.x - s; o.bx = p0.x + s; o.ay = o.by = p0.y; o.az = o.bz = p0.z + 0.05
    o.heat = 4
    o.width = 0.012
    return true
  }, '#8ec8ff')
  scene.add(sparks.mesh, arc.mesh)

  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.2, blend: 0.7 }, { at: 5.9, blend: 1.2 }],
    update(t, shot, aspect, live) {
      const wide = shot === 2
      ship.position.set(0, wide ? Math.sin(live * 0.4) * 0.5 : 0, 0)
      ship.rotation.set(0, 0, wide ? Math.sin(live * 0.3) * 0.01 : 0)
      const burn = ramp(t, 8.3, 9.4)
      ares.set(live, wide ? burn * 0.6 : 0, 1)
      ares.glass.emissive.set('#ffcf8a')
      ares.glass.emissiveIntensity = 1.5
      f.follow()
      tiles.forEach(({ mesh, cx, cy, at, seed }) => {
        const p = ramp(t, at, at + 0.75)
        const q = 1 - p
        mesh.visible = t > at - 0.05
        mesh.position.set(cx + q * Math.sin(seed * 2.4) * 3.4, cy + q * Math.cos(seed * 1.9) * 3, 0.06 + q * (5 + (seed % 3) * 1.6))
        mesh.rotation.set(q * 1.9 * Math.sin(seed + 1), q * 1.7 * Math.cos(seed * 2), q * 1.5 * Math.sin(seed * 3))
      })
      crew.forEach(({ p, x, y }, i) => {
        p.group.position.set(x + AT - 25 + Math.sin(live * 0.5 + i) * 0.12, y - 1.6 + Math.sin(live * 0.7 + i * 2) * 0.14, 6.4 + Math.sin(live * 0.4 + i) * 0.1)
        p.group.rotation.set(0.12, i ? 0.75 : -0.75, i ? 0.24 : -0.2)
        idle(p, live, i * 2.2, 0.6)
        setArm(p.armL, -1, 1.45 + Math.sin(live * 1.9 + i) * 0.12, 0.2, 0.45)
        setArm(p.armR, 1, 1.35 + Math.sin(live * 1.6 + i) * 0.14, 0.1, 0.55 + Math.sin(live * 2.3) * 0.12)
        setLeg(p.legL, 0.5 + Math.sin(live * 0.8 + i) * 0.1, 0.9)
        setLeg(p.legR, 0.2 + Math.sin(live * 0.7 + i) * 0.1, 0.6)
      })
      const on = welding(t) && !wide ? 1 : 0
      torch(t, fire.position)
      fire.position.z += 0.9
      fire.color.set('#bfe0ff')
      fire.intensity = on * (22 + Math.abs(Math.sin(t * 83)) * 34)
      sparks.mesh.visible = arc.mesh.visible = !wide
      sparks.update(t, aspect)
      arc.update(t, aspect)
      if (wide) {
        // Sonnenaufgang hinter dem Schiff
        sunDir.set(0.55, lerp(-0.14, 0.085, ramp(t, 6, 10.4)), -0.62).normalize()
        fill.intensity = 0.7
        look.exposure = 1.1
        look.warmth = ramp(t, 7, 9.5) * 0.5
        look.bloom = 0.6
        camera.fov = lens(34, aspect, 0.86)
        move(eye, t, 5.5, 12, [-34, 4, 70], [-26, 9, 82], 0)
        aim.set(lerp(2, 5, ramp(t, 6, 11)), 3.5, 0)
        sun.intensity = 3 * ramp(t, 6.6, 8.6)
      } else {
        sunDir.set(0.5, 0.62, 0.62).normalize()
        look.exposure = 1.05
        look.warmth = 0
        look.bloom = 0.5
        fill.intensity = 0.4
        sun.intensity = 2.2
        camera.fov = lens(shot ? 30 : 38, aspect, 0.62)
        if (shot === 0) { move(eye, t, -0.5, 4, [9, 5.5, 19.5], [3.5, 4, 18], 0); aim.set(-3.6, 0, 4.6) } else { move(eye, t, 3, 6.8, [-15.5, 2.6, 14.6], [-14, 1.8, 13.4], 0); aim.set(-5.6, 0.1, 5.4) }
      }
      star.mesh.position.copy(sunDir).multiplyScalar(6000)
      star.mesh.visible = wide
      star.set(live, keys(t, [[6, 0.1], [9, 0.55]]))
      f.follow()
      sway(eye, live, wide ? 0.12 : 0.03)
      camera.lookAt(aim)
    },
    dispose() { f.dispose(); holes.map.dispose(); holes.emissiveMap.dispose() },
  }
}
