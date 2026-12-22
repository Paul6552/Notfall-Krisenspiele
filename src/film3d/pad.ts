/** Startplatz in der Dämmerung: Rampe, Turm, Meer, Himmel. Für Titelfilm, Startvorbereitung und Start. */
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, Fog, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, Scene, Sprite, SpriteMaterial, TorusGeometry, Vector2, Vector3,
} from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glowTexture, normalFromHeight } from './ares1'
import { createSmoke } from './particles'
import { bake, createSky } from './stage'
import type { BuildContext } from './stage'
import { breathe, ramp, rng } from './util'

/** Höhe des Schiffsbodens auf dem Starttisch. */
export const PAD = 15

/** Stab zwischen zwei Punkten. */
export function strut(a: Vector3, b: Vector3, w: number) {
  const d = b.clone().sub(a)
  const g = new BoxGeometry(w, d.length(), w)
  g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()), new Vector3(1, 1, 1)))
  return g
}

/** Gittermast mit quadratischem Grundriss. */
export function lattice(height: number, half: number, step: number, w: number) {
  const parts: BufferGeometry[] = []
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new Vector2(x * half, z * half))
  for (const p of c) parts.push(strut(new Vector3(p.x, 0, p.y), new Vector3(p.x, height, p.y), w * 1.7))
  for (let y = 0, k = 0; y < height; y += step, k++) for (let i = 0; i < 4; i++) {
    const a = c[i]
    const b = c[(i + 1) % 4]
    const [p, q] = (k + i) % 2 ? [a, b] : [b, a]
    parts.push(strut(new Vector3(p.x, y, p.y), new Vector3(q.x, Math.min(height, y + step), q.y), w * 0.8))
    parts.push(strut(new Vector3(a.x, Math.min(height, y + step), a.y), new Vector3(b.x, Math.min(height, y + step), b.y), w))
  }
  return parts
}

function concrete() {
  const N = 1024
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const rand = rng(5)
  g.fillStyle = '#77736d'
  g.fillRect(0, 0, N, N)
  for (let i = 0; i < 5200; i++) {
    const v = rand() > 0.5 ? 150 : 45
    g.fillStyle = `rgba(${v},${v - 4},${v - 10},${rand() * 0.09})`
    g.beginPath()
    g.ellipse(rand() * N, rand() * N, 2 + rand() * 46, 2 + rand() * 20, rand() * 3, 0, 7)
    g.fill()
  }
  g.strokeStyle = 'rgba(28,26,24,.75)'
  g.lineWidth = 2.5
  for (let i = 0; i <= 8; i++) {
    g.beginPath(); g.moveTo((i * N) / 8, 0); g.lineTo((i * N) / 8, N); g.stroke()
    g.beginPath(); g.moveTo(0, (i * N) / 8); g.lineTo(N, (i * N) / 8); g.stroke()
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  const normalMap = new CanvasTexture(normalFromHeight(c, 2))
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(9, 9); t.anisotropy = 8 }
  return { map, normalMap }
}

function waves() {
  const N = 512
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const img = g.createImageData(N, N)
  const rand = rng(3)
  const set = Array.from({ length: 26 }, () => ({ x: Math.round((rand() - 0.5) * 26), y: Math.round(4 + rand() * 24), p: rand() * 6.3 }))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0
    for (const s of set) v += Math.sin(((x * s.x + y * s.y) / N) * Math.PI * 2 + s.p)
    const i = (y * N + x) * 4
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 128 + v * 9
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new CanvasTexture(normalFromHeight(c, 3))
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(220, 220)
  return t
}

/** `amount` steuert den Dampf der Betankung über die Filmzeit. */
export async function createPad(ctx: BuildContext, duskSun: Vector3, amount: (t: number) => number) {
  const ground = new Group()
  const sky = createSky(duskSun)
  ground.add(sky.mesh)
  const envScene = new Scene()
  envScene.add(createSky(duskSun).mesh)
  const duskEnv = bake(ctx.renderer, envScene)

  const slab = concrete()
  const apron = new Mesh(new CircleGeometry(150, 96), new MeshStandardMaterial({ ...slab, roughness: 0.82, metalness: 0, normalScale: new Vector2(0.6, 0.6) }))
  apron.rotation.x = -Math.PI / 2
  apron.receiveShadow = true
  const land = new Mesh(new CircleGeometry(620, 80), new MeshStandardMaterial({ color: '#2c2a1e', roughness: 1 }))
  land.rotation.x = -Math.PI / 2
  land.position.y = -0.3
  land.receiveShadow = true
  await breathe()
  const waveMap = waves()
  await breathe()
  const sea = new Mesh(new PlaneGeometry(16000, 16000), new MeshStandardMaterial({ color: '#0b1a28', roughness: 0.16, metalness: 0.1, normalMap: waveMap, normalScale: new Vector2(0.5, 0.5), envMapIntensity: 1.4 }))
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -1.2
  ground.add(apron, land, sea)

  const iron = new MeshStandardMaterial({ color: '#4d5056', metalness: 0.75, roughness: 0.5 })
  const tower = new Mesh(mergeGeometries(lattice(84, 4.6, 7, 0.42)), iron)
  tower.position.set(-4, 0, 17.5)
  const rod = new Mesh(new CylinderGeometry(0.12, 0.3, 16, 8), iron)
  rod.position.set(-4, 92, 17.5)
  const platforms: BufferGeometry[] = []
  for (let y = 7; y <= 84; y += 14) platforms.push(new BoxGeometry(10.4, 0.35, 10.4).translate(-4, y, 17.5))
  ground.add(tower, rod, new Mesh(mergeGeometries(platforms), iron))
  // Haltearme schwenken kurz vor der Zündung weg
  const arms = [30, 44, 56].map((y, i) => {
    const pivot = new Group()
    pivot.position.set(-4 + 4.4, y, 13)
    const parts = [strut(new Vector3(0, 0, 0), new Vector3(0, 0, -8), 0.5), strut(new Vector3(0, 2.2, 0), new Vector3(0, 0.4, -8), 0.35), strut(new Vector3(0, 1.1, -3.6), new Vector3(0, 0, -3.6), 0.25), new BoxGeometry(1.7, 1.5, 1.2).translate(0, 0.2, -8)]
    const m = new Mesh(mergeGeometries(parts), iron)
    m.castShadow = true
    pivot.add(m)
    ground.add(pivot)
    return { pivot, delay: i * 0.35 }
  })
  // Starttisch auf sechs Beinen
  const table: BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    table.push(strut(new Vector3(Math.cos(a) * 9.5, 0, Math.sin(a) * 9.5), new Vector3(Math.cos(a) * 6.3, PAD - 1.8, Math.sin(a) * 6.3), 1.5))
  }
  const ring = new Mesh(new TorusGeometry(6.1, 1.15, 14, 64).rotateX(Math.PI / 2), iron)
  ring.position.y = PAD - 1.3
  const legs = new Mesh(mergeGeometries(table), new MeshStandardMaterial({ color: '#6a665f', roughness: 0.85, metalness: 0.1 }))
  ground.add(ring, legs)
  // Tanks und Flutlichter
  const white = new MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.45, metalness: 0.25 })
  const tanks = [[-62, 38, 7, 22], [-48, 50, 7, 22], [-74, 56, 6, 17], [58, 66, 9, 14]].map(([x, z, r, h]) => new CylinderGeometry(r, r, h, 40).translate(x, h / 2, z))
  ground.add(new Mesh(mergeGeometries(tanks), white))
  const flood: Sprite[] = []
  const poles: BufferGeometry[] = []
  for (const [x, z] of [[-62, -46], [-16, -66], [58, 52], [-30, 66]]) {
    poles.push(...lattice(38, 1, 4, 0.16).map((g) => g.translate(x, 0, z)))
    poles.push(new BoxGeometry(5, 2.6, 0.6).translate(x, 39, z))
    for (let i = -1; i <= 1; i++) {
      const s = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#fff1d8').multiplyScalar(1.5), blending: AdditiveBlending, depthWrite: false, transparent: true }))
      s.position.set(x + i * 1.7, 39, z)
      s.scale.setScalar(11)
      flood.push(s)
    }
  }
  ground.add(new Mesh(mergeGeometries(poles), iron), ...flood)
  ground.traverse((o) => { if (o instanceof Mesh && o !== sky.mesh && o !== sea && o !== land && o !== apron) o.castShadow = o.receiveShadow = true })
  const fog = new Fog('#8a5a48', 260, 5200)

  const rand = rng(23)
  const seeds = Array.from({ length: 90 }, () => [rand(), rand(), rand(), rand()])
  // Kalter Dampf beim Betanken
  const vapor = createSmoke(90, (i, t, o) => {
    const [a, b, c, d] = seeds[i]
    const life = 3.4 + b * 2
    const age = (t + a * life) % life
    const level = [17, 31, 43][i % 3]
    const p = age / life
    o.x = 4.6 + p * (5 + d * 6)
    o.z = (c - 0.5) * 3.4 + p * 3
    o.y = level + 0.6 - p * (4 + b * 6)
    o.size = 0.7 + p * 4.2
    o.turn = a * 6.3 + p * (b - 0.5) * 2
    o.alpha = ramp(p, 0, 0.12) * (1 - ramp(p, 0.35, 1)) * 0.36 * amount(t)
    o.hot = 0
    o.tint = 1
    return true
  }, { light: duskSun, sun: '#ffc79a', ambient: '#5b6070', sunGain: 1.4 })
  ground.add(vapor.mesh)

  return {
    group: ground, sky, env: duskEnv, fog, vapor, flood,
    waves(t: number) { waveMap.offset.set(t * 0.006, t * 0.01) },
    /** Haltearme schwenken ab `from` weg. */
    arms(t: number, from: number) { arms.forEach(({ pivot, delay }) => { pivot.rotation.y = ramp(t, from + delay, from + 2.6 + delay) * -1.25 }) },
    dispose() {
      duskEnv.dispose()
      for (const x of [slab.map, slab.normalMap, waveMap]) x.dispose()
    },
  }
}
