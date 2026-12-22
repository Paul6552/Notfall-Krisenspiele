/** Flugkontrolle auf der Erde: Pultreihen im Halbdunkel, vorn die große Bildwand mit der ARES 1 auf der Rampe. */
import { BoxGeometry, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, Vector3 } from 'three'
import launchPad from '../../assets/standbilder/launch-1.webp'
import earthMap from '../../assets/texturen/erde-tag.webp'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { FONT, MONO, bakeRoom, boxes, chairGeometry, createDesk, createScreen, label, loadImage, telemetry, wallMaterial } from '../interior'
import { createPerson, idle, sit } from '../people'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { breathe, lens, lerp, move, ramp, rng, sway } from '../util'

const SHIRTS = ['#4a5a78', '#3f6fb5', '#3f8f6a', '#8a6a3f', '#7a4a52', '#4d6f78', '#6a5f86', '#55606b']
const SKINS = ['#8a5f48', '#c48e6e', '#5b3b2c', '#b07b5c', '#d3a081']
const HAIR = ['#1c1512', '#3a2618', '#0f0d0c', '#5a4632', '#2a2320']

export async function createControl(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 38, shadow: 14, near: 0.05, far: 120 })
  const look = defaultLook()
  const [photo, map] = await Promise.all([loadImage(launchPad), loadImage(earthMap)])
  await breathe()

  // --- Bildwand ---
  const wall = new Group()
  const main = createScreen(12, 6.2, 110, (g, W, H) => {
    g.drawImage(photo, 0, photo.height * 0.06, photo.width, photo.height * 0.88, 0, 0, W, H)
    const shade = g.createLinearGradient(W * 0.5, 0, W, 0)
    shade.addColorStop(0, 'rgba(3,8,14,0)')
    shade.addColorStop(0.45, 'rgba(3,8,14,.62)')
    g.fillStyle = shade
    g.fillRect(0, 0, W, H)
    g.textAlign = 'left'
    g.fillStyle = '#5be08a'
    g.font = `800 ${H * 0.12}px ${FONT}`
    g.fillText('ARES 1', W * 0.66, H * 0.26)
    g.fillStyle = '#ffd88a'
    g.font = `700 ${H * 0.15}px ${MONO}`
    g.fillText('T − 30:00', W * 0.66, H * 0.46, W * 0.31)
    g.strokeStyle = 'rgba(120,220,200,.55)'
    g.lineWidth = 3
    g.strokeRect(W * 0.375, H * 0.1, W * 0.2, H * 0.78)
    g.fillStyle = '#9fd8d0'
    g.font = `600 ${H * 0.036}px ${MONO}`
    ;['RAMPE 1', 'DRUCK LOX   NORMAL', 'DRUCK CH4   NORMAL', 'WIND        2,1 M/S', 'STROM       INTERN'].forEach((s, i) => g.fillText(s, W * 0.665, H * (0.6 + i * 0.062)))
  }, 1.25)
  const check = createScreen(4.4, 0.62, 200, (g, W, H) => {
    g.fillStyle = '#3a140c'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#ff9a78'
    g.font = `800 ${H * 0.62}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('LETZTE ÜBERPRÜFUNG', W / 2, H / 2 + 4, W * 0.92)
  }, 1.6)
  const track = createScreen(5, 2.95, 130, (g, W, H) => {
    g.globalAlpha = 0.6
    g.filter = 'grayscale(1) contrast(1.5) brightness(.8)'
    g.drawImage(map, 0, 0, W, H)
    g.filter = 'none'
    g.globalAlpha = 1
    g.fillStyle = 'rgba(10,60,80,.55)'
    g.fillRect(0, 0, W, H)
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = k ? 'rgba(120,220,210,.45)' : '#ffd88a'
      g.lineWidth = k ? 2 : 4
      g.beginPath()
      for (let x = 0; x <= W; x += 6) g.lineTo(x, H * 0.5 + Math.sin((x / W) * Math.PI * 2 + k * 0.55) * H * 0.3)
      g.stroke()
    }
  })
  const boards = (['TREIBSTOFF', 'WETTER', 'BRÜCKE'] as const).map((n, i) => {
    const s = createScreen(1.6, 0.92, 260, label(n, 'WARTET', '#ffd88a'), 1.35)
    s.mesh.position.set(8.9 + (i - 1) * 1.72, 5.55, 0.02)
    return s
  })
  const extra = createScreen(5, 2.95, 130, telemetry(12))
  main.mesh.position.set(0, 4.75, 0)
  check.mesh.position.set(3.3, 2.12, 0.05)
  track.mesh.position.set(-8.9, 5.0, 0)
  extra.mesh.position.set(8.9, 3.35, 0)
  const frame = new MeshStandardMaterial({ color: '#0f1215', metalness: 0.6, roughness: 0.45 })
  wall.add(new Mesh(boxes([[12.3, 6.5, 0.12, 0, 4.75, -0.08], [5.25, 3.2, 0.12, -8.9, 5, -0.08], [5.25, 3.2, 0.12, 8.9, 3.35, -0.08], [5.25, 1.1, 0.12, 8.9, 5.55, -0.08]]), frame))
  wall.add(main.mesh, check.mesh, track.mesh, extra.mesh, ...boards.map((b) => b.mesh))
  wall.position.z = -11
  scene.add(wall)
  await breathe()

  // --- Raum ---
  const room = wallMaterial('#39424b', [7, 3], { seed: 19, metalness: 0.2, roughness: 0.7 })
  const add = (w: number, h: number, x: number, y: number, z: number, rx: number, ry: number, m = room) => {
    const p = new Mesh(new PlaneGeometry(w, h), m)
    p.position.set(x, y, z)
    p.rotation.set(rx, ry, 0)
    p.receiveShadow = true
    scene.add(p)
  }
  add(26, 9, 0, 4.5, -11.4, 0, 0)
  add(26, 9, -13, 4.5, 0, 0, Math.PI / 2)
  add(26, 9, 13, 4.5, 0, 0, -Math.PI / 2)
  add(26, 26, 0, 8.6, 0, Math.PI / 2, 0, wallMaterial('#20262c', [6, 6], { seed: 3, metalness: 0.1, roughness: 0.9 }))
  add(26, 26, 0, 0, 0, -Math.PI / 2, 0, wallMaterial('#23282e', [9, 9], { seed: 8, metalness: 0.5, roughness: 0.3, grid: 2 }))
  const strips = new Mesh(boxes([-8, -2.7, 2.7, 8].map((x) => [0.14, 0.03, 15, x, 8.5, 1.5] as const)), new MeshBasicMaterial({ color: new Color('#9db8d8').multiplyScalar(0.55) }))
  scene.add(strips)

  // --- Pultreihen auf Stufen, hinten höher ---
  const deskMat = new MeshStandardMaterial({ color: '#4a525b', metalness: 0.4, roughness: 0.48 })
  const chairs: [number, number, number][] = []
  const people: { p: ReturnType<typeof createPerson>; seed: number; row: number }[] = []
  const rand = rng(8)
  const pictures = [3, 5, 7, 9, 13, 17].map((s) => createScreen(0.56, 0.34, 420, telemetry(s, s % 2 ? '#58d6c0' : '#7fb6ff'), 0.95))
  const bezel = new InstancedMesh(new BoxGeometry(0.6, 0.38, 0.03), frame, 80)
  const o = new Object3D()
  let n = 0
  for (let row = 0; row < 3; row++) {
    const z = -4.6 + row * 3.5
    const y = row * 0.42
    if (row) {
      const step = new Mesh(boxes([[24, 0.42 * row, 3.5, 0, 0.21 * row, z + 0.55]]), new MeshStandardMaterial({ color: '#23282e', roughness: 0.6, metalness: 0.3 }))
      step.receiveShadow = true
      scene.add(step)
    }
    for (const x of row === 1 ? [-4.2, 4.2] : [-7.4, 0, 7.4]) {
      const desk = createDesk(row === 1 ? 7 : 6.2, deskMat)
      desk.position.set(x, y, z)
      scene.add(desk)
      const seats = row === 1 ? [-2.3, 0, 2.3] : [-1.9, 0.1, 2.1]
      for (const s of seats) {
        for (const side of [-0.31, 0.31]) {
          const m = new Mesh(pictures[Math.floor(rand() * pictures.length)].mesh.geometry, pictures[Math.floor(rand() * pictures.length)].material)
          o.position.set(x + s + side, y + 1.13, z - 0.62)
          o.rotation.set(-0.06, -side * 0.5, 0)
          o.updateMatrix()
          bezel.setMatrixAt(n++, o.matrix)
          m.position.copy(o.position).add(new Vector3(side * -0.008, 0, 0.018))
          m.rotation.copy(o.rotation)
          scene.add(m)
        }
        chairs.push([x + s, y, z + 0.45])
        // Zwei Plätze bleiben frei, das wirkt natürlicher als eine volle Reihe
        if (rand() < 0.12 && row !== 2) continue
        const i = people.length
        const p = createPerson({ accent: SHIRTS[i % SHIRTS.length], civil: true, skin: SKINS[(i * 3) % SKINS.length], hair: HAIR[(i * 2) % HAIR.length] })
        sit(p)
        p.group.position.add(new Vector3(x + s, y, z + 0.5))
        scene.add(p.group)
        people.push({ p, seed: i * 1.37, row })
      }
    }
    await breathe()
  }
  bezel.count = n
  scene.add(bezel)
  const seat = new InstancedMesh(chairGeometry(), new MeshStandardMaterial({ color: '#15181c', roughness: 0.65, metalness: 0.2 }), chairs.length)
  chairs.forEach(([x, y, z], i) => { o.position.set(x, y, z + 0.08); o.rotation.set(0, (rand() - 0.5) * 0.3, 0); o.updateMatrix(); seat.setMatrixAt(i, o.matrix) })
  seat.castShadow = true
  scene.add(seat)

  // --- Licht: fast alles kommt von der Bildwand ---
  scene.environment = bakeRoom(ctx, '#05070a', [
    { pos: [0, 3.2, -11], size: [12, 6], color: '#c99a78', gain: 1.6 }, { pos: [-9, 3.4, -10], size: [5, 3], color: '#4aa0a8', gain: 1.4 },
    { pos: [9, 3, -10], size: [5, 4], color: '#58c0b0', gain: 1.2 }, { pos: [0, 8, 2], size: [16, 14], color: '#8fa8c8', gain: 0.16 },
  ])
  const env = scene.environment
  scene.environmentIntensity = 1
  const glow = new PointLight('#e0a988', 260, 0, 1.7)
  glow.position.set(-2, 4.4, -8)
  const cool = new PointLight('#6fc4d8', 150, 0, 1.7)
  cool.position.set(8, 4, -8)
  scene.add(glow, cool)

  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 5.7, blend: 0.8 }, { at: 10.7, blend: 1 }],
    update(t, shot, aspect, live) {
      look.exposure = 1.25
      look.bloom = 0.42
      look.warmth = 0.12
      sun.color.set('#9fb8dc')
      sun.intensity = 0.55
      sun.position.set(3, 16, -9)
      sun.target.position.set(0, 0, 1)
      fill.intensity = 0.7
      fire.color.set('#ffb07a')
      fire.intensity = 14
      fire.position.set(-5, 3.6, 3)
      people.forEach(({ p, seed }, i) => {
        idle(p, live, seed)
        // Einige tippen, andere schauen zur Bildwand hoch
        const typing = i % 3 ? 1 : 0.25
        p.armL.joint.rotation.x = 0.75 + Math.sin(live * 7 + seed) * 0.05 * typing
        p.armR.joint.rotation.x = 0.7 + Math.sin(live * 8.3 + seed * 2) * 0.05 * typing
        p.head.rotation.x += lerp(-0.12, 0.22, ramp(t, 9.8 + (i % 5) * 0.16, 11 + (i % 5) * 0.16))
      })
      const blink = Math.sin(live * 7.8) > -0.2 ? 1 : 0.28
      check.dim(blink)
      boards[2].dim(t > 11 ? 0.6 + blink * 0.9 : 1)
      if (shot === 0) {
        camera.fov = lens(44, aspect, 0.62)
        move(eye, t, -0.6, 7, [-5.6, 3.5, 8.2], [-3.2, 2.9, 6.6], 0.4)
        aim.set(lerp(0.6, 1.2, ramp(t, 0, 6)), 2.5, -8)
      } else if (shot === 1) {
        // Über die Schulter der hinteren Reihe
        camera.fov = lens(40, aspect, 0.55)
        move(eye, t, 5, 11.4, [1.9, 2.42, 4.5], [0.9, 2.36, 4.25], 0)
        aim.set(lerp(0.5, 0.1, ramp(t, 5, 11)), 2.42, -4)
      } else {
        camera.fov = lens(42, aspect, 0.62)
        move(eye, t, 10, 17.5, [2.2, 3, 5.2], [3, 3.5, 1.4], 0.5)
        aim.set(3.2, 3.9, -11)
      }
      sway(eye, live, 0.012)
      camera.lookAt(aim)
    },
    dispose() {
      disposeScene(scene)
      env.dispose()
    },
  }
}
