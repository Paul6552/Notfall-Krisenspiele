/** Reaktorraum mit Crew, Licht und Dampf. Für die Überlastung und den stabilisierten Reaktor. */
import { Group, PointLight, Vector3 } from 'three'
import { bakeRoom, createReactorHall } from './interior'
import { createSmoke } from './particles'
import { createPerson, idle, setArm } from './people'
import type { BuildContext } from './stage'
import { lerp, rng } from './util'

export function createReactorSet(ctx: BuildContext) {
  const group = new Group()
  const hall = createReactorHall()
  group.add(hall.group)
  const crew = [{ accent: '#c0563a', x: -2.9, z: 5.1, r: -0.45 }, { accent: '#3f8f6a', x: 2.6, z: 5.6, r: 0.42 }, { accent: '#d59a32', x: 3.7, z: 4.6, r: 0.75 }].map((c, i) => {
    const p = createPerson({ accent: c.accent })
    p.group.position.set(c.x, 0, c.z)
    p.group.rotation.y = -c.r
    group.add(p.group)
    return { p, ...c, seed: i * 2.3 }
  })
  const core = new PointLight('#ffffff', 0, 0, 1.5)
  core.position.set(0, 3.4, 2.6)
  const lamps = [[-6, 5.4, 4], [6, 5.4, 4]].map(([x, y, z]) => { const l = new PointLight('#dfe9ff', 0, 0, 1.7); l.position.set(x, y, z); group.add(l); return l })
  const alarm = new PointLight('#ff2412', 0, 0, 1.5)
  group.add(core, alarm)
  const rand = rng(51)
  const seeds = Array.from({ length: 130 }, () => Array.from({ length: 6 }, rand))
  const vents = Array.from({ length: 5 }, (_, i) => { const a = i * 1.257 + 0.5; return [Math.cos(a) * 3.1, i % 2 ? 6.2 : 1, Math.sin(a) * 3.1, a] })
  let pressure = 0
  const steam = createSmoke(130, (i, t, o) => {
    const s = seeds[i]
    if (s[5] > pressure) return false
    const [x, y, z, a] = vents[i % 5]
    const life = 1.1 + s[4] * 0.9
    const p = (((t + s[0] * life) % life) + life) % life / life
    const far = p * 3.6
    o.x = x + Math.cos(a) * far + (s[1] - 0.5) * p * 1.4
    o.y = y + (y > 3 ? -p * 1.6 : p * 1.8) + (s[2] - 0.5) * p
    o.z = z + Math.sin(a) * far + (s[3] - 0.5) * p * 1.4
    o.size = 0.14 + p * 1.25
    o.turn = s[1] * 6 + p * 2
    o.alpha = Math.min(1, p * 9) * (1 - p) ** 1.4 * 0.4
    o.hot = 0
    o.tint = 1
    return true
  }, { light: new Vector3(0, 0.4, 1), sun: '#ffc9a8', ambient: '#5a4038' })
  group.add(steam.mesh)
  const env = bakeRoom(ctx, '#0a0d10', [
    { pos: [0, 3, -6], size: [3, 7], color: '#ffd9b0', gain: 1.6 }, { pos: [-8, 4, 2], size: [0.6, 5], color: '#dfe9ff', gain: 3 }, { pos: [8, 4, 2], size: [0.6, 5], color: '#dfe9ff', gain: 3 }, { pos: [0, 9, 0], size: [8, 8], color: '#8fa0b4', gain: 0.25 },
  ])
  return {
    group, env, hall, crew, core, steam,
    /** heat 0 bis 1, panic 0 bis 1: Die Crew weicht zurück und reißt die Arme hoch. cheer 0 bis 1: Erleichterung. */
    update(live: number, heat: number, light: number, siren: number, panic: number, cheer = 0) {
      const { tone, beat } = hall.update(live, heat, light)
      core.color.copy(tone)
      core.intensity = (16 + heat * 60) * beat
      lamps.forEach((l) => { l.intensity = 34 * light })
      alarm.position.set(Math.sin(live * 2.6) * 7, 6, Math.cos(live * 2.6) * 7)
      alarm.intensity = siren * 90 * (0.5 + 0.5 * Math.sin(live * 5.2))
      pressure = Math.max(0, heat * 1.25 - 0.45)
      crew.forEach(({ p, x, z, r, seed }, i) => {
        idle(p, live, seed, 1 - panic * 0.4)
        const back = panic * (0.9 + i * 0.3)
        p.group.position.set(x * (1 + panic * 0.14), Math.abs(Math.sin(live * 5 + seed)) * cheer * 0.05, z + back)
        p.group.rotation.y = -r
        p.upper.rotation.x = 0.14 * panic
        const jitter = Math.sin(live * 13 + seed) * 0.05 * panic
        const lift = cheer * (0.5 + 0.5 * Math.sin(live * 4.2 + seed))
        setArm(p.armL, -1, lerp(lerp(0.35, 1.9, panic), 2.7, cheer) + jitter, lerp(0.16, 0.35, panic + cheer), lerp(lerp(0.9, 1.7, panic), 0.35 + lift * 0.4, cheer))
        setArm(p.armR, 1, lerp(lerp(0.95, 2.05, panic), i === 1 ? 2.8 : 0.4, cheer) + jitter, lerp(0.1, 0.3, panic + cheer), lerp(lerp(0.9, 1.6, panic), 0.3 + lift * 0.4, cheer))
      })
    },
  }
}
