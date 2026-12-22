/** Landung: Sinkflug durch die dünne Luft, Aufsetzen im Staub, dann feiert die Crew neben der ARES 1. */
import { CanvasTexture, SRGBColorSpace, Vector3 } from 'three'
import { TOUCHDOWN } from '../../ship/cues'
import { createAres1 } from '../ares1'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { LEG_HEIGHT, createFlag, createLegs, createMarsland, groundHeight } from '../marsland'
import { createSmoke, createSparks } from '../particles'
import { createPerson, idle, setArm, setLeg } from '../people'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { keys, lens, lerp, move, ramp, rng, shake, sway } from '../util'

export const flagPicture = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#e08a1e'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#1a1d22'
  g.fillRect(0, H * 0.74, W, H * 0.09)
  g.font = `800 ${H * 0.36}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`
  g.textAlign = 'center'
  g.fillText('ARES 1', W / 2, H * 0.56)
}
export const paint = (draw: typeof flagPicture) => {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 307
  draw(c.getContext('2d')!, c.width, c.height)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** Höhe des Schiffsbodens über Grund. */
const height = (t: number) => (t >= TOUCHDOWN ? 0 : keys(t, [[0, 520], [3, 260], [6, 60], [TOUCHDOWN, 0]]) * (1 - ramp(t, TOUCHDOWN - 1.2, TOUCHDOWN) * 0.35))
export const CREW = ['#4a5a78', '#3f6fb5', '#b5563f', '#3f8f6a', '#8a5fb5']

export async function createLanding(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 40, shadow: 46, near: 0.2, far: 6000 })
  const look = defaultLook()
  const sunDir = new Vector3(-0.66, 0.27, 0.42).normalize()
  const land = await createMarsland(ctx, sunDir, 0.5)
  scene.add(land.group)
  scene.environment = land.env
  scene.fog = land.fog
  const ares = await createAres1({ dish: false })
  const legs = createLegs()
  ares.group.add(legs.group)
  ares.group.rotation.y = -1.25
  scene.add(ares.group)

  const rand = rng(404)
  const seeds = Array.from({ length: 460 }, () => Array.from({ length: 6 }, rand))
  // Staub, den der Strahl radial wegbläst
  const dust = createSmoke(460, (i, t, o) => {
    const s = seeds[i]
    const born = TOUCHDOWN - 2.6 + (i / 460) * 3.1
    const age = t - born
    const life = 3.2 + s[4] * 3
    if (age < 0 || age > life) return false
    const a = s[0] * 6.3
    const reach = (18 + s[1] * 62) * (1 - Math.exp(-age * (0.7 + s[2] * 0.4)))
    o.x = Math.cos(a) * (4 + reach)
    o.z = Math.sin(a) * (4 + reach)
    o.y = 0.6 + s[3] * 2.4 + age * (0.5 + s[5] * 1.7) + reach * 0.05
    o.size = 2 + (5 + s[5] * 8) * (1 - Math.exp(-age * 0.7))
    o.turn = s[3] * 6.3 + (s[1] - 0.5) * age * 0.4
    o.alpha = ramp(age, 0, 0.35) * (1 - ramp(age, life * 0.3, life)) * 0.44
    // Vor der feiernden Crew ist die Luft wieder klar: Dort kosten große Ballen am meisten Zeit
    if (t > 11.2 && o.z > 8) return false
    o.hot = Math.exp(-reach / 9) * (t < TOUCHDOWN ? 0.7 : 0)
    o.tint = 0.78 + s[2] * 0.35
    return true
  }, { light: sunDir, sun: '#ffe0c0', ambient: '#b08a74', hot: '#ffb060', tint: '#d9a282', sunGain: 1.15 })
  scene.add(dust.mesh)

  // --- Feier ---
  const place = [[-3.6, 20.4], [-1.5, 19.3], [0.7, 18.9], [2.9, 19.5], [5, 20.6]]
  const crew = CREW.map((accent, i) => {
    const p = createPerson({ accent })
    const [x, z] = place[i]
    p.group.position.set(x, groundHeight(x, z), z)
    scene.add(p.group)
    return { p, x, z, seed: i * 1.7 }
  })
  const flag = createFlag(flagPicture, paint)
  flag.group.position.set(7.4, groundHeight(7.4, 17.4) - 0.1, 17.4)
  scene.add(flag.group)
  const colors = ['#ffd36b', '#5be08a', '#8fa8ff', '#ff7a5a']
  const PER = 70
  const works = colors.map((color, c) => {
    const s = createSparks(PER * 4, color, (i, t, o) => {
      const k = Math.floor(i / PER)
      const at = TOUCHDOWN + 3.4 + (k * 4 + c) * 0.62
      const loop = 10.4
      const since = t - at
      if (since < 0) return false
      const age = since % loop
      const n = k * 4 + c
      const cx = (n % 2 ? 1 : -1) * (20 + ((n * 37) % 34))
      const cz = -34 - ((n * 23) % 30)
      const cy = 25 + ((n * 17) % 22)
      if (age < 0.7) {
        // Aufstieg
        if (i % PER > 5) return false
        const q = age / 0.7
        o.ax = o.bx = cx; o.az = o.bz = cz; o.by = 4 + (cy - 4) * (1 - (1 - q) ** 2); o.ay = o.by - 3
        o.heat = 1.2; o.width = 0.003
        return true
      }
      const b = age - 0.7
      const life = 1.6 + seeds[i][4] * 0.8
      if (b > life) return false
      const s1 = seeds[i]
      const u = s1[0] * 2 - 1
      const a = s1[1] * 6.3
      const r = Math.sqrt(1 - u * u)
      const v = 30 * (0.85 + s1[2] * 0.3)
      const go = (q: number) => (v / 1.7) * (1 - Math.exp(-q * 1.7))
      const d0 = go(Math.max(0, b - 0.09))
      const d1 = go(b)
      o.ax = cx + Math.cos(a) * r * d0; o.ay = cy + u * d0 - 0.9 * b * b; o.az = cz + Math.sin(a) * r * d0
      o.bx = cx + Math.cos(a) * r * d1; o.by = cy + u * d1 - 0.9 * b * b; o.bz = cz + Math.sin(a) * r * d1
      o.heat = (1 - b / life) ** 0.9 * 2.6
      o.width = 0.0042
      return true
    }, color)
    scene.add(s.mesh)
    return s
  })

  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.6, blend: 0.9 }, { at: 7.2, blend: 0.6 }, { at: 11.4, blend: 1.3, kind: 'dust' }],
    update(t, shot, aspect, live) {
      const h = height(t)
      const settle = t >= TOUCHDOWN ? Math.exp(-(t - TOUCHDOWN) * 3) * Math.cos((t - TOUCHDOWN) * 9) * 0.28 : 0
      const base = LEG_HEIGHT - 0.3 + groundHeight(0, 0)
      ares.group.position.set(keys(t, [[0, -60], [5, -8], [TOUCHDOWN - 1, 0]]), base + h - settle, 0)
      ares.group.rotation.z = keys(t, [[0, 0.16], [5, 0.05], [TOUCHDOWN - 0.8, 0]])
      legs.deploy(ramp(t, 4.6, 6.2))
      const power = keys(t, [[0, 0.6], [4, 0.75], [TOUCHDOWN - 0.2, 0.85], [TOUCHDOWN + 0.15, 0]])
      ares.set(live, power, 0.25)
      ares.glass.emissiveIntensity = 1.4
      sun.color.set('#ffd0a4')
      sun.intensity = 3.6
      sun.target.position.set(0, h > 60 ? h : 14, shot === 3 ? 12 : 0)
      sun.position.copy(sunDir).multiplyScalar(190).add(sun.target.position)
      fill.color.set('#e0a888')
      fill.intensity = 0.75
      scene.environmentIntensity = 0.8
      fire.position.set(ares.group.position.x, Math.max(2.4, base + h - 7), 0)
      fire.color.set('#ff9a4a')
      fire.intensity = power * 4200
      look.exposure = 1.05
      look.bloom = 0.45
      look.warmth = 0.25
      if (shot === 0) {
        // Hoch über der Ebene, das Schiff sinkt ins Bild
        camera.fov = lens(38, aspect, 0.5)
        eye.set(ares.group.position.x + lerp(74, 62, t / 4), base + h + lerp(34, 6, ramp(t, 0, 4)), lerp(78, 66, t / 4))
        aim.set(ares.group.position.x, base + h + 20, 0)
        shake(eye, t, 0.14)
      } else if (shot === 1) {
        // Vom Boden aus nach oben
        camera.fov = lens(36, aspect, 0.42)
        move(eye, t, 3, 8.2, [58, 3, 88], [52, 3.2, 80], 0)
        eye.y += groundHeight(55, 84)
        aim.set(ares.group.position.x * 0.8, 14 + h * 0.86, 0)
        sway(eye, live, 0.06)
      } else if (shot === 2) {
        camera.fov = lens(42, aspect, 0.5)
        move(eye, t, 6.6, 12.6, [46, 2.8, 62], [52, 4.6, 70], 0)
        eye.y += groundHeight(49, 66)
        aim.set(0, lerp(22, 25, ramp(t, 8, 12)) + h * 0.5, 0)
        sway(eye, live, 0.05)
        shake(eye, t, ramp(t, 6.6, TOUCHDOWN) * 0.12 * (t < TOUCHDOWN ? 1 : Math.exp(-(t - TOUCHDOWN) * 2.4)))
      } else {
        camera.fov = lens(54, aspect, 0.5)
        move(eye, t, 10.4, 23, [-3, 1.5, 27.5], [2.5, 2.3, 37], 0.3)
        aim.set(lerp(0.4, 1, ramp(t, 11, 20)), lerp(5.5, 11.5, ramp(t, 11, 19)), 0)
        sway(eye, live, 0.03)
      }
      const party = shot === 3
      flag.group.visible = party
      if (party) {
        flag.update(live)
        flag.group.scale.y = Math.max(0.02, ramp(t, 11.4, 12.4))
      }
      crew.forEach(({ p, x, z, seed }, i) => {
        p.group.visible = party
        if (!party) return
        idle(p, live, seed)
        const hop = Math.abs(Math.sin(live * 2.5 + seed)) // hüpfen bei einem Drittel der Schwerkraft
        const joy = ramp(t, 11.6 + i * 0.2, 12.6 + i * 0.2)
        p.group.position.set(x, groundHeight(x, z) + hop * 0.42 * joy, z)
        p.group.rotation.y = Math.sin(live * 0.6 + seed) * 0.35 + (i - 2) * -0.1
        setLeg(p.legL, 0.24 * hop * joy, 0.5 * hop * joy)
        setLeg(p.legR, 0.1 * hop * joy, 0.4 * hop * joy)
        const wave = Math.sin(live * 5.2 + seed) * 0.28
        setArm(p.armL, -1, lerp(0.2, 2.85, joy), 0.3 + wave * 0.5 * joy, 0.25 + wave * joy * 0.4)
        setArm(p.armR, 1, lerp(0.2, 2.75, joy), 0.3 - wave * 0.5 * joy, 0.25 - wave * joy * 0.4)
      })
      camera.lookAt(aim)
      dust.update(t + (live - t), camera, ctx.quality().particles)
      works.forEach((w) => w.update(live, aspect))
    },
    dispose() { disposeScene(scene); land.dispose() },
  }
}
