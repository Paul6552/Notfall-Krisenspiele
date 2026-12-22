/** Auf der Brücke: Der Mars wächst in den Fenstern, der Lande-Algorithmus fehlt. */
import { BoxGeometry, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BRIDGE_ALERT } from '../../ship/cues'
import type { FilmScene } from '../engine'
import { createFlight } from '../flight'
import { bakeRoom, boxes, chairGeometry, createDesk, createScreen, label, telemetry, wallMaterial } from '../interior'
import { createPerson, idle, setArm, setLeg, sit } from '../people'
import { createMars } from '../planets'
import type { BuildContext } from '../stage'
import { lens, lerp, move, ramp, shake, sway } from '../util'

export async function createBridge(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: false, sun: new Vector3(-0.35, 0.34, 0.72), glowDir: new Vector3(1, -0.2, -0.4) })
  const { scene, camera, look, ares, ship, sun, fill, fire, stars } = f
  const marsSun = new Vector3(-0.35, 0.34, 0.72).normalize()
  const mars = await createMars(1000, marsSun)
  mars.group.rotation.set(0.2, 2.2, 0.15)
  scene.add(mars.group)

  // --- Brücke ---
  const room = new Group()
  scene.add(room)
  const wall = wallMaterial('#56606a', [4, 1.4], { seed: 29, metalness: 0.5, roughness: 0.5 })
  const dark = new MeshStandardMaterial({ color: '#1d2126', metalness: 0.7, roughness: 0.42 })
  // Fensterband aus fünf Feldern im Bogen, Mittelpunkt bei z = 1
  const R = 6.4
  const FIELDS = 5
  const STEP = 0.4
  const frame: BufferGeometry[] = []
  const at = (a: number, y: number, r = R) => new Vector3(Math.sin(a) * r, y, 1 - Math.cos(a) * r)
  for (let i = 0; i <= FIELDS; i++) {
    const a = (i - FIELDS / 2) * STEP
    const p = at(a, 2.1)
    frame.push(new BoxGeometry(0.2, 2.1, 0.26).rotateY(-a).translate(p.x, p.y, p.z))
  }
  for (let i = 0; i < FIELDS; i++) {
    const a = (i - FIELDS / 2 + 0.5) * STEP
    const w = 2 * R * Math.sin(STEP / 2) + 0.12
    for (const [y, h, d] of [[1.08, 0.24, 0.42], [3.14, 0.26, 0.42]]) { const p = at(a, y, R * Math.cos(STEP / 2)); frame.push(new BoxGeometry(w, h, d).rotateY(-a).translate(p.x, p.y, p.z)) }
  }
  room.add(new Mesh(mergeGeometries(frame), dark))
  const skirts: BufferGeometry[] = []
  for (let i = 0; i < FIELDS; i++) {
    const a = (i - FIELDS / 2 + 0.5) * STEP
    const w = 2 * R * Math.sin(STEP / 2) + 0.1
    for (const [y, h] of [[0.5, 1.05], [3.62, 0.85]]) { const p = at(a, y, R * Math.cos(STEP / 2) + 0.05); skirts.push(new BoxGeometry(w, h, 0.12).rotateY(-a).translate(p.x, p.y, p.z)) }
  }
  room.add(new Mesh(mergeGeometries(skirts), wall))
  const side = R * Math.sin((FIELDS / 2) * STEP)
  const zf = 1 - R * Math.cos((FIELDS / 2) * STEP)
  const plane = (w: number, h: number, x: number, y: number, z: number, rx: number, ry: number, m: MeshStandardMaterial) => {
    const p = new Mesh(new PlaneGeometry(w, h), m)
    p.position.set(x, y, z)
    p.rotation.set(rx, ry, 0)
    p.receiveShadow = true
    room.add(p)
  }
  plane(9, 4.1, -side, 2, zf + 4.5, 0, Math.PI / 2, wall)
  plane(9, 4.1, side, 2, zf + 4.5, 0, -Math.PI / 2, wall)
  plane(14, 16, 0, 4, 0, Math.PI / 2, 0, wallMaterial('#2a3037', [4, 5], { seed: 31, metalness: 0.4 }))
  plane(14, 16, 0, 0, 0, -Math.PI / 2, 0, wallMaterial('#383f47', [6, 7], { seed: 33, metalness: 0.75, roughness: 0.28, grid: 2 }))
  const strip = new MeshBasicMaterial({ color: '#cfe0f4' })
  room.add(new Mesh(boxes([[0.1, 0.03, 6, -2.6, 3.97, 1.4], [0.1, 0.03, 6, 2.6, 3.97, 1.4]]), strip))
  room.add(new Mesh(boxes([[0.24, 0.24, 7, -4.3, 3.8, 1.4], [0.24, 0.24, 7, 4.3, 3.8, 1.4], [0.16, 0.16, 7, -4.9, 3.6, 1.4], [0.16, 0.16, 7, 4.9, 3.6, 1.4]]), dark))

  // Pulte im Bogen unter den Fenstern, darüber die drei Anzeigen
  const deskMat = new MeshStandardMaterial({ color: '#59636d', metalness: 0.5, roughness: 0.42 })
  const pictures = [21, 23, 25, 27].map((s) => createScreen(0.62, 0.38, 400, telemetry(s, s % 4 === 1 ? '#58d6c0' : '#7fb6ff'), 1))
  const boards = [
    { a: -0.8, title: 'LANDECODE', value: '– – – – – –' }, { a: 0, title: 'ALGORITHMUS', value: 'FEHLT' }, { a: 0.8, title: 'MARS', value: 'KOLLISIONSKURS' },
  ].map(({ a, title, value }) => {
    const desk = createDesk(2.7, deskMat)
    const p = at(a, 0, R - 1.15)
    desk.position.copy(p)
    desk.rotation.y = -a
    room.add(desk)
    for (const s of [-1.02, 1.02]) {
      const m = new Mesh(pictures[0].mesh.geometry, pictures[Math.abs(Math.round(a * 3 + s * 2)) % 4].material)
      m.position.set(s, 1.02, -0.66)
      m.rotation.x = -0.35
      desk.add(m)
    }
    const board = createScreen(1.34, 0.66, 380, label(title, value, '#ff6a58'), 1.9)
    board.mesh.position.set(0, 1.2, -0.66)
    board.mesh.rotation.x = -0.3
    desk.add(board.mesh, new Mesh(boxes([[1.42, 0.74, 0.03, 0, 0, -0.02]]), dark))
    desk.children[desk.children.length - 1].position.copy(board.mesh.position)
    desk.children[desk.children.length - 1].rotation.copy(board.mesh.rotation)
    return board
  })
  const chairs = new InstancedMesh(chairGeometry(), new MeshStandardMaterial({ color: '#171a1e', roughness: 0.6, metalness: 0.3 }), 2)
  const o = new Object3D()
  ;[-0.8, 0.8].forEach((a, i) => { const p = at(a, 0, R - 1.75); o.position.copy(p); o.rotation.set(0, -a, 0); o.updateMatrix(); chairs.setMatrixAt(i, o.matrix) })
  chairs.castShadow = true
  room.add(chairs)

  const pilots = [-0.8, 0.8].map((a, i) => {
    const p = createPerson({ accent: i ? '#5a70a6' : '#d59a32' })
    sit(p)
    const s = at(a, p.group.position.y, R - 1.75)
    p.group.position.copy(s)
    p.group.rotation.y = -a
    room.add(p.group)
    return { p, seed: 3 + i * 2 }
  })
  const [chief, panic, pacer] = ['#3f6fb5', '#b5563f', '#3f8f6a'].map((accent) => { const p = createPerson({ accent }); room.add(p.group); return p })

  const lamps = [[-2.4, 3.6, 1.6], [2.4, 3.6, 1.6]].map(([x, y, z]) => { const l = new PointLight('#d6e4f6', 0, 0, 1.7); l.position.set(x, y, z); room.add(l); return l })
  const glow = new PointLight('#ff8a58', 0, 0, 1.4)
  glow.position.set(0, 2.2, -3.9)
  const alarm = new PointLight('#ff2412', 0, 0, 1.6)
  alarm.position.set(0, 3.7, 0.6)
  room.add(glow, alarm)
  const roomEnv = bakeRoom(ctx, '#0b0e12', [
    { pos: [0, 2, -6], size: [9, 2.2], color: '#c8693f', gain: 0.9 }, { pos: [-2.6, 4, 1.4], size: [0.4, 6], color: '#dfeaf8', gain: 4 }, { pos: [2.6, 4, 1.4], size: [0.4, 6], color: '#dfeaf8', gain: 4 }, { pos: [0, 0.9, -4.6], size: [7, 0.4], color: '#58b8d0', gain: 1 },
  ])
  const spaceEnv = scene.environment
  const eye = camera.position
  const aim = new Vector3()
  const window = new Vector3()
  const white = new Color('#cfe0f4')
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 4.4, blend: 0.8, kind: 'flash' }, { at: 8.5, blend: 0.8 }, { at: BRIDGE_ALERT - 0.2, blend: 0.6 }],
    update(t, shot, aspect, live) {
      const inside = shot > 0
      ship.visible = !inside
      room.visible = inside
      // Drinnen scheint keine Sonne: spart die Schattenberechnung
      sun.visible = !inside
      camera.near = inside ? 0.05 : 0.5
      scene.environment = inside ? roomEnv : spaceEnv
      const near = ramp(t, 4, 19)
      mars.body.rotation.y = live * 0.003
      if (!inside) {
        mars.group.position.set(1750, -140, -1650)
        ship.position.y = Math.sin(live * 0.5) * 0.4
        ares.set(live, 0.6, 1)
        f.follow()
        scene.environmentIntensity = 1.7
        sun.intensity = 1.4
        fill.intensity = 0.9
        fire.intensity = 0
        look.warmth = 0
        look.exposure = 1.05
        look.bloom = 0.5
        look.flash = ramp(t, 4.1, 4.5) * 0.5
        const p = ramp(t, 1.4, 5)
        camera.fov = lens(38, aspect, lerp(0.8, 0.3, p))
        f.spot(39.4, 0.1, 1.6, window)
        move(eye, t, -0.5, 4.5, [-44, 13, 58], [-14, 7, 52], 0)
        eye.lerp(window, p ** 1.6)
        aim.set(lerp(14, 14.5, p), 0, lerp(-8, 0, p))
        sway(eye, live, 0.08)
      } else {
        // Der Mars füllt die Fenster immer mehr
        mars.group.position.set(lerp(260, 60, near), lerp(-330, -560, near), lerp(-5200, -1900, near))
        const red = ramp(t, BRIDGE_ALERT, BRIDGE_ALERT + 0.4)
        const beat = 0.5 + 0.5 * Math.sin(live * 5.2)
        const light = lerp(0.8, 0.16, red)
        strip.color.copy(white).multiplyScalar(light * 1.6)
        lamps.forEach((l) => { l.intensity = 46 * light })
        glow.intensity = 5 + near * 26
        alarm.intensity = red * beat * 34
        sun.intensity = 0
        fill.intensity = 0.5
        fire.intensity = 0
        scene.environmentIntensity = 0.5 + light
        look.exposure = 1.15
        look.bloom = 0.46
        look.warmth = 0.1
        look.flash = 0
        const blink = Math.sin(live * 7.8) > -0.2 ? 1 : 0.22
        boards.forEach((b) => b.dim(blink))
        pilots.forEach(({ p, seed }) => {
          idle(p, live, seed)
          p.armL.joint.rotation.x = 0.75 + Math.sin(live * 9 + seed) * 0.09
          p.armR.joint.rotation.x = 0.7 + Math.sin(live * 10.3 + seed) * 0.09
        })
        // Leitung steht und zeigt nach vorn, eine Person fasst sich an den Helm, eine läuft auf und ab
        chief.group.position.set(-0.75, 0, -1.5)
        chief.group.rotation.y = 0.05 + Math.sin(live * 0.5) * 0.12
        idle(chief, live, 1)
        const point = ramp(t, 9, 9.5) * (1 - ramp(t, 11, 11.7))
        setArm(chief.armR, 1, lerp(0.18, 1.45, point), 0.12, lerp(0.35, 0.08, point))
        setArm(chief.armL, -1, 0.35, 0.3, 1.2)
        panic.group.position.set(1.05, Math.abs(Math.sin(live * 6)) * 0.012, -1.1)
        panic.group.rotation.y = -0.2 + Math.sin(live * 0.9) * 0.3
        idle(panic, live, 4, 1.3)
        const jitter = Math.sin(live * 12) * 0.04
        setArm(panic.armL, -1, 2.55 + jitter, 0.55, 2)
        setArm(panic.armR, 1, 2.55 - jitter, 0.55, 2)
        const walk = live * 0.55
        const swing = Math.sin(walk * Math.PI)
        pacer.group.position.set(2.9 + swing * 0.7, 0, -0.5)
        pacer.group.rotation.y = lerp(1.5, -1.5, ramp(Math.cos(walk * Math.PI), -0.25, 0.25))
        const stride = Math.sin(live * 6.4) * Math.min(1, Math.abs(Math.cos(walk * Math.PI)) * 1.6)
        setLeg(pacer.legL, stride * 0.42, Math.max(0, -stride) * 0.7)
        setLeg(pacer.legR, -stride * 0.42, Math.max(0, stride) * 0.7)
        setArm(pacer.armL, -1, -stride * 0.35 + 0.1, 0.12, 0.4)
        setArm(pacer.armR, 1, stride * 0.35 + 0.1, 0.12, 0.4)
        if (shot === 1) {
          camera.fov = lens(54, aspect, 0.55)
          move(eye, t, 3.9, 9.6, [-0.4, 1.9, 4.6], [0.2, 1.85, 3.5], 0.3)
          aim.set(0.1, 1.9, -5)
        } else if (shot === 2) {
          camera.fov = lens(40, aspect, 0.5)
          move(eye, t, 7.8, 13, [1.5, 1.72, 1.9], [0.9, 1.74, 1.5], 0)
          aim.set(-0.35, 1.66, -4.4)
        } else {
          camera.fov = lens(50, aspect, 0.55)
          move(eye, t, 11.4, 19, [0, 2.1, 3.6], [0, 1.95, 1.7], 0.2)
          aim.set(0, 1.85, -5)
        }
        sway(eye, live, 0.014)
        shake(eye, live, red * 0.006)
      }
      camera.lookAt(aim)
      stars.visible = true
    },
    dispose() { f.dispose(); roomEnv.dispose() },
  }
}
