/** Bausteine der Innenräume: Wände, Bildschirme, Pulte, Serverschränke, Reaktor. Maße in Metern. */
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2,
} from 'three'
import type { BufferGeometry, Texture } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { normalFromHeight } from './ares1'
import { bake } from './stage'
import type { BuildContext } from './stage'
import { rng } from './util'

export const FONT = '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'
export const MONO = 'ui-monospace, "DejaVu Sans Mono", Consolas, monospace'

export async function loadImage(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Bild nicht geladen: ${r.status}`)
  return createImageBitmap(await r.blob())
}

/** Leuchtender Bildschirm mit gezeichnetem Inhalt. */
export function createScreen(w: number, h: number, px: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, gain = 1.3) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * px)
  c.height = Math.round(h * px)
  const g = c.getContext('2d')!
  g.fillStyle = '#04090d'
  g.fillRect(0, 0, c.width, c.height)
  draw(g, c.width, c.height)
  // Feine Zeilen wie bei einem echten Panel
  g.fillStyle = 'rgba(0,0,0,.14)'
  for (let y = 0; y < c.height; y += 3) g.fillRect(0, y, c.width, 1)
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const material = new MeshBasicMaterial({ map })
  material.color.setScalar(gain)
  const mesh = new Mesh(new PlaneGeometry(w, h), material)
  return { mesh, material, dim: (v: number) => material.color.setScalar(gain * v) }
}

/** Gestrichenes Metall mit Fugen, Schrauben und Kratzern. */
export function wallMaterial(color: string, repeat: [number, number], options: { roughness?: number; metalness?: number; seed?: number; grid?: number } = {}) {
  const N = 1024
  const rand = rng(options.seed ?? 41)
  const col = document.createElement('canvas')
  const hgt = document.createElement('canvas')
  col.width = col.height = hgt.width = hgt.height = N
  const g = col.getContext('2d')!
  const b = hgt.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, N, N)
  b.fillStyle = '#909090'
  b.fillRect(0, 0, N, N)
  const n = options.grid ?? 4
  const s = N / n
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = 205 + rand() * 45
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(x * s, y * s, s, s)
    if (rand() > 0.6) {
      const m = s * (0.12 + rand() * 0.1)
      g.fillStyle = 'rgba(0,0,0,.16)'
      g.fillRect(x * s + m, y * s + m, s - 2 * m, s - 2 * m)
      b.fillStyle = '#747474'
      b.fillRect(x * s + m, y * s + m, s - 2 * m, s - 2 * m)
      if (rand() > 0.5) for (let k = 0; k < 7; k++) { b.fillStyle = '#383838'; b.fillRect(x * s + m * 1.4, y * s + m * 1.5 + (k * (s - 3 * m)) / 7, s - 2.8 * m, 7) }
    }
    b.strokeStyle = '#303030'
    b.lineWidth = 6
    b.strokeRect(x * s, y * s, s, s)
    g.strokeStyle = 'rgba(0,0,0,.55)'
    g.lineWidth = 4
    g.strokeRect(x * s, y * s, s, s)
    for (const [cx, cy] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) {
      b.fillStyle = '#c8c8c8'
      b.beginPath(); b.arc((x + cx) * s, (y + cy) * s, 7, 0, 7); b.fill()
      g.fillStyle = 'rgba(0,0,0,.3)'
      g.beginPath(); g.arc((x + cx) * s, (y + cy) * s, 6, 0, 7); g.fill()
    }
  }
  for (let i = 0; i < 500; i++) {
    g.strokeStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.12})`
    g.lineWidth = 1 + rand() * 2
    const x = rand() * N
    const y = rand() * N
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 120, y + (rand() - 0.5) * 40); g.stroke()
  }
  const map = new CanvasTexture(col)
  map.colorSpace = SRGBColorSpace
  const normalMap = new CanvasTexture(normalFromHeight(hgt, 1.6))
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8 }
  return new MeshStandardMaterial({ color, map, normalMap, normalScale: new Vector2(0.7, 0.7), roughness: options.roughness ?? 0.55, metalness: options.metalness ?? 0.55 })
}

export const boxes = (list: readonly (readonly [w: number, h: number, d: number, x: number, y: number, z: number, ry?: number])[]) =>
  mergeGeometries(list.map(([w, h, d, x, y, z, ry = 0]) => new BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z)))

/** Spiegelungen eines Raums aus leuchtenden Flächen. */
export function bakeRoom(ctx: BuildContext, base: string, cards: readonly { pos: readonly [number, number, number]; size: readonly [number, number]; color: string; gain: number }[]): Texture {
  const s = new Scene()
  s.background = new Color(base)
  for (const c of cards) {
    const m = new Mesh(new PlaneGeometry(...c.size), new MeshBasicMaterial({ color: new Color(c.color).multiplyScalar(c.gain), side: DoubleSide }))
    m.position.set(...c.pos)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  return bake(ctx.renderer, s, 0.03)
}

/** Drehstuhl von hinten. */
export function chairGeometry(): BufferGeometry {
  return mergeGeometries([
    new RoundedBoxGeometry(0.5, 0.62, 0.09, 4, 0.04).rotateX(-0.1).translate(0, 0.86, 0.27),
    new RoundedBoxGeometry(0.52, 0.1, 0.5, 4, 0.04).translate(0, 0.5, 0.02),
    new CylinderGeometry(0.035, 0.035, 0.42, 12).translate(0, 0.27, 0.02).toNonIndexed(),
    new CylinderGeometry(0.26, 0.3, 0.05, 24).translate(0, 0.05, 0.02).toNonIndexed(),
  ].map((g) => (g.index ? g.toNonIndexed() : g)))
}

/** Pult mit schräger Oberfläche, Vorderkante bei z = 0, Bildschirme dahinter (-z). */
export function createDesk(width: number, mat: MeshStandardMaterial) {
  const group = new Group()
  const top = new Mesh(new RoundedBoxGeometry(width, 0.06, 0.85, 3, 0.02), mat)
  top.position.set(0, 0.76, -0.4)
  top.rotation.x = 0.09
  const front = new Mesh(boxes([[width, 0.72, 0.06, 0, 0.38, -0.78], [0.06, 0.74, 0.8, -width / 2 + 0.03, 0.38, -0.4], [0.06, 0.74, 0.8, width / 2 - 0.03, 0.38, -0.4]]), mat)
  // Beleuchtete Tastenfelder
  const rand = rng(Math.round(width * 100))
  const keys: BufferGeometry[] = []
  for (let x = -width / 2 + 0.2; x < width / 2 - 0.2; x += 0.055) for (let r = 0; r < 3; r++) if (rand() > 0.35) keys.push(new BoxGeometry(0.034, 0.012, 0.026).translate(x, 0, r * 0.045))
  const pad = new Mesh(mergeGeometries(keys), new MeshBasicMaterial({ color: new Color('#6fb6e8').multiplyScalar(0.5) }))
  pad.position.set(0, 0.792, -0.3)
  pad.rotation.x = 0.09
  group.add(top, front, pad)
  group.traverse((o) => { o.castShadow = o.receiveShadow = true })
  return group
}

/** Tafel mit Beschriftung und Wert, etwa „ALGORITHMUS FEHLT“. */
export const label = (title: string, value: string, color: string) => (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.strokeStyle = 'rgba(140,170,190,.5)'
  g.lineWidth = 3
  g.strokeRect(4, 4, W - 8, H - 8)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#c4d2dd'
  g.font = `700 ${H * 0.19}px ${FONT}`
  g.fillText(title, W / 2, H * 0.27)
  g.fillStyle = color
  let size = H * 0.36
  do { g.font = `800 ${size}px ${FONT}`; size *= 0.93 } while (g.measureText(value).width > W * 0.88)
  g.fillText(value, W / 2, H * 0.65)
}

/** Messkurven, Balken und Zahlen ohne lesbaren Sinn: Betriebsamkeit auf Nebenbildschirmen. */
export const telemetry = (seed: number, color = '#58d6c0') => (g: CanvasRenderingContext2D, W: number, H: number) => {
  const rand = rng(seed)
  g.strokeStyle = 'rgba(90,150,160,.22)'
  for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo((i * W) / 10, 0); g.lineTo((i * W) / 10, H); g.moveTo(0, (i * H) / 10); g.lineTo(W, (i * H) / 10); g.stroke() }
  for (let k = 0; k < 2; k++) {
    g.strokeStyle = k ? '#e8b45a' : color
    g.lineWidth = Math.max(2, H / 90)
    g.beginPath()
    let y = H * (0.3 + rand() * 0.3)
    for (let x = 0; x <= W * 0.62; x += W / 60) { y += (rand() - 0.5) * H * 0.09; y = Math.min(H * 0.9, Math.max(H * 0.08, y)); g.lineTo(x + W * 0.03, y) }
    g.stroke()
  }
  for (let i = 0; i < 9; i++) {
    g.fillStyle = rand() > 0.8 ? '#e8b45a' : color
    g.globalAlpha = 0.75
    g.fillRect(W * 0.7, H * (0.08 + i * 0.1), W * 0.26 * (0.25 + rand() * 0.75), H * 0.05)
  }
  g.globalAlpha = 1
}

/** Gang zwischen Serverschränken entlang -z. Die Lämpchen zeigen, was noch läuft. */
export function createServerAisle(length: number) {
  const group = new Group()
  const N = Math.floor(length / 0.82)
  const W = 512
  const H = 1536
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const hgt = document.createElement('canvas')
  hgt.width = W
  hgt.height = H
  const b = hgt.getContext('2d', { willReadFrequently: true })!
  const rand = rng(61)
  g.fillStyle = '#191c20'
  g.fillRect(0, 0, W, H)
  b.fillStyle = '#404040'
  b.fillRect(0, 0, W, H)
  const units: number[] = []
  for (let y = 40; y < H - 80;) {
    const h = rand() > 0.72 ? 116 : 58
    units.push(y + h / 2)
    const v = 34 + rand() * 24
    g.fillStyle = `rgb(${v},${v + 2},${v + 6})`
    g.fillRect(34, y, W - 68, h - 6)
    b.fillStyle = '#a0a0a0'
    b.fillRect(34, y, W - 68, h - 6)
    // Lüftungslöcher und Einschübe
    if (h > 60) for (let k = 0; k < 8; k++) { g.fillStyle = '#101215'; g.fillRect(150 + k * 40, y + 10, 34, h - 26); b.fillStyle = '#6a6a6a'; b.fillRect(150 + k * 40, y + 10, 34, h - 26) }
    else for (let k = 0; k < 60; k++) { g.fillStyle = '#0c0d10'; g.fillRect(170 + (k % 30) * 9.4, y + 10 + Math.floor(k / 30) * 18, 6, 12); b.fillStyle = '#505050'; b.fillRect(170 + (k % 30) * 9.4, y + 10 + Math.floor(k / 30) * 18, 6, 12) }
    y += h
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const rackMat = new MeshStandardMaterial({ map, normalMap: new CanvasTexture(normalFromHeight(hgt, 1.8)), metalness: 0.6, roughness: 0.42 })
  const side = new MeshStandardMaterial({ color: '#15181c', metalness: 0.6, roughness: 0.5 })
  const fronts = new InstancedMesh(new PlaneGeometry(0.76, 2.3), rackMat, N * 2)
  const cases = new InstancedMesh(new BoxGeometry(1, 2.36, 0.8), side, N * 2)
  const leds: { x: number; y: number; z: number; ry: number; rack: number; r: number }[] = []
  const o = new Object3D()
  for (let i = 0; i < N * 2; i++) {
    const s = i % 2 ? 1 : -1
    const z = -Math.floor(i / 2) * 0.82
    o.position.set(s * 0.95, 1.2, z)
    o.rotation.set(0, -s * (Math.PI / 2), 0)
    o.updateMatrix()
    fronts.setMatrixAt(i, o.matrix)
    o.position.set(s * 1.46, 1.19, z)
    o.rotation.set(0, 0, 0)
    o.updateMatrix()
    cases.setMatrixAt(i, o.matrix)
    for (const u of units) for (let k = 0; k < 3; k++) if (rand() > 0.22) leds.push({ x: s * 0.943, y: 1.2 + 1.15 - (u / H) * 2.3, z: z + s * (0.27 - k * 0.036), ry: -s * (Math.PI / 2), rack: Math.floor(i / 2), r: rand() })
  }
  const lights = new InstancedMesh(new PlaneGeometry(0.02, 0.012), new MeshBasicMaterial({ side: DoubleSide }), leds.length)
  leds.forEach((l, i) => { o.position.set(l.x, l.y, l.z); o.rotation.set(0, l.ry, 0); o.updateMatrix(); lights.setMatrixAt(i, o.matrix); lights.setColorAt(i, new Color('#fff')) })
  for (const m of [fronts, cases, lights]) m.frustumCulled = false
  group.add(fronts, cases, lights)
  const end = -N * 0.82
  const floorMat = wallMaterial('#3a3f45', [3, length / 1.8], { roughness: 0.28, metalness: 0.75, grid: 3 })
  const floor = new Mesh(new PlaneGeometry(5, length + 6), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0, end / 2)
  floor.receiveShadow = true
  const wall = wallMaterial('#5a636c', [2, 1])
  const back = new Mesh(new PlaneGeometry(5, 3.2), wall)
  back.position.set(0, 1.6, end - 0.2)
  const ceiling = new Mesh(new PlaneGeometry(5, length + 6), wallMaterial('#2a2f35', [2, length / 2.5], { seed: 9 }))
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 3.1, end / 2)
  // Kabeltrassen und Lichtbänder
  const trays: BufferGeometry[] = []
  for (const x of [-0.75, -0.62, -0.5, 0.52, 0.66, 0.78]) trays.push(new CylinderGeometry(0.035, 0.035, length + 4, 8).rotateX(Math.PI / 2).translate(x, 2.72 + Math.abs(x) * 0.1, end / 2))
  for (let z = 1; z > end; z -= 1.4) trays.push(new BoxGeometry(1.9, 0.03, 0.06).translate(0, 2.68, z))
  const cable = new Mesh(mergeGeometries(trays.map((t) => t.toNonIndexed())), new MeshStandardMaterial({ color: '#14161a', roughness: 0.7, metalness: 0.2 }))
  const strips: BufferGeometry[] = []
  for (let z = 0.4; z > end; z -= 2.05) strips.push(new BoxGeometry(0.16, 0.03, 1.3).translate(0, 3.02, z))
  const strip = new MeshBasicMaterial({ color: '#dff0ff' })
  group.add(floor, back, ceiling, cable, new Mesh(mergeGeometries(strips), strip))
  const green = new Color('#39ff9a').multiplyScalar(1.6)
  const blue = new Color('#58b4ff').multiplyScalar(1.6)
  const red = new Color('#ff2a18').multiplyScalar(2.6)
  const amber = new Color('#ffa030').multiplyScalar(1.8)
  const off = new Color('#050505')
  const color = new Color()
  return {
    group, end,
    /** fail 0: alles läuft, 1: alles ausgefallen. Der Ausfall läuft durch den Gang. Helligkeit der Deckenlichter: power. */
    update(t: number, fail: number, power: number) {
      leds.forEach((l, i) => {
        const dead = fail * (N + 3) > l.rack + l.r * 2.4
        const blink = Math.sin(t * (3 + l.r * 16) + l.r * 40)
        if (dead) color.copy(blink > 0.35 ? red : l.r > 0.86 ? amber : off)
        else color.copy(l.r > 0.72 ? blue : green).multiplyScalar(blink > -0.55 ? 1 : 0.15)
        lights.setColorAt(i, color)
      })
      lights.instanceColor!.needsUpdate = true
      strip.color.set('#dff0ff').multiplyScalar(0.05 + power * 2.4)
    },
  }
}

const CORE = /* glsl */ `
varying vec2 vUv; varying vec3 vN, vV; uniform float uT, uHeat; uniform vec3 uColor;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.3);
  vec2 p = vec2(vUv.x * 12., vUv.y * 7.);
  float s = mix(.7, 4.2, uHeat);
  float a = n(p + vec2(uT * .6 * s, uT * s)) * .6 + n(p * 2.3 - vec2(uT * .9 * s, uT * 1.6 * s)) * .4;
  float v = pow(a, mix(2.2, 1.1, uHeat)) * 1.7 + .22;
  gl_FragColor = vec4(uColor * v * f * mix(1.5, 4.6, uHeat) + vec3(1.) * pow(a, 5.) * uHeat * 2.6 * f, 1.);
}`

/** Strahlenzeichen. */
function trefoil(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#e2a51c'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#15130c'
  g.lineWidth = W * 0.04
  g.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9)
  g.fillStyle = '#15130c'
  const cx = W / 2
  const cy = H * 0.42
  const r = W * 0.29
  for (const a of [-90, 30, 150]) {
    g.beginPath()
    g.arc(cx, cy, r, ((a - 30) * Math.PI) / 180, ((a + 30) * Math.PI) / 180)
    g.arc(cx, cy, r * 0.3, ((a + 30) * Math.PI) / 180, ((a - 30) * Math.PI) / 180, true)
    g.fill()
  }
  g.beginPath(); g.arc(cx, cy, r * 0.19, 0, 7); g.fill()
  g.font = `800 ${H * 0.11}px ${FONT}`
  g.textAlign = 'center'
  g.fillText('ATOMREAKTOR', cx, H * 0.87)
}

/** Reaktorhalle: leuchtender Kern im Glaszylinder, Ringe, Rohre, Laufsteg. Mitte bei (0, 0, 0). */
export function createReactorHall() {
  const group = new Group()
  const metal = wallMaterial('#6b747d', [6, 3], { seed: 77, roughness: 0.42, metalness: 0.75 })
  const darkMetal = new MeshStandardMaterial({ color: '#2b3036', metalness: 0.8, roughness: 0.4 })
  const steel = new MeshStandardMaterial({ color: '#aab2ba', metalness: 1, roughness: 0.28 })
  const coreMat = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: CORE, uniforms: { uT: { value: 0 }, uHeat: { value: 0 }, uColor: { value: new Color() } },
  })
  const profile = Array.from({ length: 40 }, (_, i) => { const p = i / 39; return new Vector2(0.5 + 0.55 * Math.sin(p * Math.PI) ** 1.4 + 0.06 * Math.cos(p * Math.PI * 10), 0.9 + p * 5.4) })
  const core = new Mesh(new LatheGeometry(profile, 64), coreMat)
  const halo = new Mesh(new SphereGeometry(3.3, 32, 24), new ShaderMaterial({
    vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vV; uniform vec3 uColor; uniform float uGain; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 3.4); gl_FragColor = vec4(uColor * f * uGain, 1.); }',
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uColor: { value: new Color() }, uGain: { value: 0.3 } },
  }))
  halo.position.y = 3.6
  const glass = new Mesh(new CylinderGeometry(1.75, 1.75, 5.6, 64, 1, true), new MeshStandardMaterial({ color: '#9fc4d8', metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.13, side: DoubleSide, depthWrite: false }))
  glass.position.y = 3.6
  const solid: BufferGeometry[] = []
  for (const y of [0.75, 6.45]) solid.push(new CylinderGeometry(2.1, 2.35, 0.62, 48).translate(0, y, 0), new TorusGeometry(2.2, 0.16, 12, 64).rotateX(Math.PI / 2).translate(0, y + (y < 2 ? 0.3 : -0.3), 0))
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; solid.push(new CylinderGeometry(0.085, 0.085, 5.6, 14).translate(Math.cos(a) * 1.95, 3.6, Math.sin(a) * 1.95)) }
  for (const y of [2.2, 3.6, 5]) solid.push(new TorusGeometry(1.95, 0.07, 10, 64).rotateX(Math.PI / 2).translate(0, y, 0))
  solid.push(new CylinderGeometry(1.5, 2, 2.4, 40).translate(0, 7.9, 0))
  // Kühlrohre vom Kern zu den Wänden
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.35
    const y = i % 2 ? 0.72 : 6.5
    solid.push(new CylinderGeometry(0.2, 0.2, 7.4, 18).rotateZ(Math.PI / 2).translate(5.6, 0, 0).rotateY(-a).translate(0, y, 0))
    for (const r of [3, 4.6, 6.4]) solid.push(new CylinderGeometry(0.28, 0.28, 0.14, 18).rotateZ(Math.PI / 2).translate(r, 0, 0).rotateY(-a).translate(0, y, 0))
  }
  const body = new Mesh(mergeGeometries(solid), steel)
  const shell = new Mesh(new CylinderGeometry(9.2, 9.2, 10, 48, 1, true), metal)
  metal.side = DoubleSide
  shell.position.y = 4.4
  const ribs: BufferGeometry[] = []
  for (let i = 0; i < 16; i++) ribs.push(new BoxGeometry(0.5, 10, 0.55).translate(9, 4.4, 0).rotateY((i / 16) * Math.PI * 2))
  ribs.push(new TorusGeometry(9, 0.2, 10, 64).rotateX(Math.PI / 2).translate(0, 7.6, 0), new TorusGeometry(9, 0.2, 10, 64).rotateX(Math.PI / 2).translate(0, 2.4, 0))
  const floor = new Mesh(new CylinderGeometry(9.2, 9.2, 0.1, 64), wallMaterial('#444a51', [7, 7], { seed: 5, roughness: 0.26, metalness: 0.8 }))
  floor.position.y = -0.05
  const roof = new Mesh(new CylinderGeometry(9.2, 9.2, 0.1, 48), darkMetal)
  roof.position.y = 9.3
  // Laufsteg mit Geländer auf halber Höhe hinten
  const walk: BufferGeometry[] = [new TorusGeometry(7.7, 0.045, 8, 64, Math.PI).rotateX(-Math.PI / 2).translate(0, 4.3, 0), new TorusGeometry(7.7, 0.035, 8, 64, Math.PI).rotateX(-Math.PI / 2).translate(0, 3.85, 0)]
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; walk.push(new CylinderGeometry(0.03, 0.03, 1, 8).translate(Math.cos(a) * 7.7, 3.8, -Math.sin(a) * 7.7)) }
  const deck = new Mesh(new CylinderGeometry(9.1, 9.1, 0.12, 64, 1, false, Math.PI / 2, Math.PI), darkMetal)
  deck.position.y = 3.3
  deck.visible = false
  const lamps: BufferGeometry[] = []
  for (let i = 0; i < 16; i += 2) lamps.push(new BoxGeometry(0.1, 2.2, 0.14).translate(8.68, 5, 0).rotateY(((i + 0.5) / 16) * Math.PI * 2))
  const lamp = new MeshBasicMaterial({ color: '#dfeeff' })
  const sign = createScreen(1.5, 1.7, 260, trefoil, 0.55)
  sign.mesh.position.set(-3.3, 5.6, -8.2)
  sign.mesh.lookAt(0, 5, 0)
  group.add(shell, new Mesh(mergeGeometries(ribs), darkMetal), floor, roof, new Mesh(mergeGeometries(walk), steel), deck, body, core, halo, glass, new Mesh(mergeGeometries(lamps), lamp), sign.mesh)
  group.traverse((o) => { if (o !== glass && o !== halo && o !== core && o !== shell) o.castShadow = o.receiveShadow = true })
  const cool = new Color('#3dffb4')
  const warm = new Color('#ffb02e')
  const hot = new Color('#ff3a12')
  const tone = new Color()
  return {
    group,
    /** heat 0 ruhig bis 1 vor der Explosion, light Helligkeit der Wandlampen. Gibt die Farbe des Kerns zurück. */
    update(t: number, heat: number, light: number) {
      if (heat < 0.5) tone.copy(cool).lerp(warm, heat * 2)
      else tone.copy(warm).lerp(hot, heat * 2 - 1)
      const beat = 1 + Math.sin(t * (2 + heat * 13)) * (0.08 + heat * 0.16)
      coreMat.uniforms.uT.value = t
      coreMat.uniforms.uHeat.value = heat
      coreMat.uniforms.uColor.value.copy(tone).multiplyScalar(beat)
      halo.material.uniforms.uColor.value.copy(tone)
      halo.material.uniforms.uGain.value = (0.16 + heat * 0.5) * beat
      core.scale.set(beat * 0.5 + 0.5, 1, beat * 0.5 + 0.5)
      lamp.color.set('#dfeeff').multiplyScalar(0.05 + light * 2)
      return { tone, beat }
    },
  }
}
