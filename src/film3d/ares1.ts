/** Die ARES 1: Edelstahlhülle mit Hitzekacheln, dem Starship nachempfunden wie in Ereignis 1 beschrieben. Maße in Metern. */
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace, ShaderMaterial, Shape, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector2, Vector3,
} from 'three'
import type { BufferGeometry, Texture } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { breathe, rng } from './util'

export const HULL_RADIUS = 4.5
export const HULL_LENGTH = 50
/** Ab hier verjüngt sich die Nase. */
const NOSE_FROM = 33

/** Hüllenradius auf Höhe y. */
export function hullRadius(y: number) {
  if (y <= NOSE_FROM) return HULL_RADIUS
  const p = Math.min(1, (y - NOSE_FROM) / (HULL_LENGTH - NOSE_FROM))
  return HULL_RADIUS * Math.sqrt(Math.max(0, 1 - p ** 2.15)) ** 1.12
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** Anteil des Umfangs mit Kacheln: u zwischen 0,5 und 1, also die halbe Hülle. */
const TILE_FROM = 0.52
const TILE_TO = 0.98

interface HullMaps { color: Texture; orm: Texture; normal: Texture }
let hullMaps: Promise<HullMaps> | null = null
const loadHull = () => (hullMaps ??= paintHull())

async function paintHull(): Promise<HullMaps> {
  const W = 2048
  const H = 4096
  const rand = rng(7)
  const col = canvas(W, H)
  const g = col.getContext('2d')!
  // Höhenbild für Fugen, Beulen und Kacheln in halber Auflösung
  const hw = W / 2
  const hh = H / 2
  const bump = canvas(hw, hh)
  const b = bump.getContext('2d', { willReadFrequently: true })!
  const orm = canvas(hw, hh)
  const o = orm.getContext('2d')!
  const y = (m: number) => H - (m / HULL_LENGTH) * H

  g.fillStyle = '#b9bfc5'
  g.fillRect(0, 0, W, H)
  b.fillStyle = '#808080'
  b.fillRect(0, 0, hw, hh)
  o.fillStyle = 'rgb(255,58,255)' // AO, Rauheit, Metall
  o.fillRect(0, 0, hw, hh)

  // Stahlringe mit leicht verschiedenem Ton, senkrechte Bürstspuren
  const ring = 1.83
  for (let m = 0, i = 0; m < HULL_LENGTH; m += ring, i++) {
    const top = y(m + ring)
    const h = (ring / HULL_LENGTH) * H
    const tone = 158 + rand() * 30
    g.fillStyle = `rgb(${tone},${tone + 3},${tone + 7})`
    g.fillRect(0, top, W, h)
    o.fillStyle = `rgb(255,${44 + rand() * 34},255)`
    o.fillRect(0, top / 2, hw, h / 2)
    // Weiche Beulen im dünnen Blech
    for (let k = 0; k < 16; k++) {
      const x = rand() * hw
      const r = 18 + rand() * 46
      const cy = top / 2 + (rand() * h) / 2
      const grad = b.createRadialGradient(x, cy, 0, x, cy, r)
      const s = rand() > 0.5 ? 255 : 0
      grad.addColorStop(0, `rgba(${s},${s},${s},.2)`)
      grad.addColorStop(1, `rgba(${s},${s},${s},0)`)
      b.fillStyle = grad
      b.fillRect(x - r, cy - r, r * 2, r * 2)
    }
    // Schweißnaht
    g.fillStyle = 'rgba(70,74,80,.75)'
    g.fillRect(0, top, W, 3)
    g.fillStyle = 'rgba(235,240,245,.35)'
    g.fillRect(0, top + 3, W, 2)
    b.fillStyle = '#5a5a5a'
    b.fillRect(0, top / 2, hw, 2)
    const seam = rand() * W
    g.fillStyle = 'rgba(80,84,90,.6)'
    g.fillRect(seam, top, 2, h)
    b.fillStyle = '#666'
    b.fillRect(seam / 2, top / 2, 1, h / 2)
  }
  for (let i = 0; i < 2600; i++) {
    const v = rand() > 0.5 ? 255 : 40
    g.fillStyle = `rgba(${v},${v},${v},${0.02 + rand() * 0.05})`
    g.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 60 + rand() * 420)
  }
  // Wartungsklappen und Nietreihen
  for (let i = 0; i < 26; i++) {
    const x = rand() * W * 0.46
    const m = 3 + rand() * 32
    const w = 40 + rand() * 90
    const h = 36 + rand() * 80
    g.strokeStyle = 'rgba(60,64,70,.7)'
    g.lineWidth = 2
    g.strokeRect(x, y(m), w, h)
    g.fillStyle = `rgba(${rand() > 0.5 ? 255 : 90},${rand() > 0.5 ? 255 : 95},100,.07)`
    g.fillRect(x, y(m), w, h)
    b.strokeStyle = '#4c4c4c'
    b.strokeRect(x / 2, y(m) / 2, w / 2, h / 2)
    g.fillStyle = 'rgba(50,54,60,.7)'
    for (let k = 0; k <= 8; k++) {
      g.fillRect(x + 4 + (k * (w - 10)) / 8, y(m) + 4, 2, 2)
      g.fillRect(x + 4 + (k * (w - 10)) / 8, y(m) + h - 6, 2, 2)
    }
  }
  // Ruß und Hitzefarben am Heck
  const soot = g.createLinearGradient(0, y(0), 0, y(9))
  soot.addColorStop(0, 'rgba(38,30,26,.8)')
  soot.addColorStop(0.35, 'rgba(110,80,70,.35)')
  soot.addColorStop(1, 'rgba(120,120,140,0)')
  g.fillStyle = soot
  g.fillRect(0, y(9), W, H - y(9))

  await breathe()

  // Hitzekacheln: Sechsecke in Reihen
  const tx0 = TILE_FROM * W
  const tx1 = TILE_TO * W
  g.fillStyle = '#15171a'
  g.fillRect(tx0, 0, tx1 - tx0, H)
  o.fillStyle = 'rgb(255,178,8)'
  o.fillRect(tx0 / 2, 0, (tx1 - tx0) / 2, hh)
  b.fillStyle = '#5c5c5c'
  b.fillRect(tx0 / 2, 0, (tx1 - tx0) / 2, hh)
  const hexPath = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, sy: number) => {
    c.beginPath()
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6
      c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy)
    }
    c.closePath()
    c.fill()
  }
  // Pixel sind in der Höhe etwas gröber als im Umfang
  const sy = (H / HULL_LENGTH) / (W / (2 * Math.PI * HULL_RADIUS))
  const r = 19
  const dx = r * Math.sqrt(3)
  const dy = r * 1.5 * sy
  for (let j = 0, cy = 0; cy < H + r; j++, cy += dy) {
    if (j % 24 === 23) await breathe()
    for (let cx = tx0 + (j % 2 ? dx / 2 : 0) + r; cx < tx1 - r * 0.4; cx += dx) {
      const v = 18 + rand() * 15 + (rand() > 0.985 ? 34 : 0)
      g.fillStyle = `rgb(${v},${v + 1},${v + 4})`
      hexPath(g, cx, cy, r - 1.6, sy)
      const e = 150 + rand() * 26
      b.fillStyle = `rgb(${e},${e},${e})`
      hexPath(b, cx / 2, cy / 2, (r - 2.2) / 2, sy)
    }
  }

  // Kennung und Zierstreifen auf der Stahlseite
  g.save()
  g.translate(W * 0.25, y(20.5))
  g.rotate(-Math.PI / 2)
  g.fillStyle = '#14181d'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '800 236px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'
  g.fillText('ARES 1', 0, 0)
  g.restore()
  for (const u of [0.02, 0.44]) {
    g.fillStyle = '#d98a1f'
    g.fillRect(W * u, y(31), W * 0.04, y(11.5) - y(31))
  }
  g.fillStyle = '#14181d'
  g.font = '700 44px Arial, sans-serif'
  g.textAlign = 'center'
  g.fillText('MISSION RED PLANET', W * 0.25, y(8.6))

  await breathe()
  const color = new CanvasTexture(col)
  color.colorSpace = SRGBColorSpace
  const ormTex = new CanvasTexture(orm)
  const normal = new CanvasTexture(normalFromHeight(bump, 2.2))
  for (const t of [color, ormTex, normal]) {
    t.wrapS = RepeatWrapping
    t.anisotropy = 8
  }
  return { color, orm: ormTex, normal }
}

/** Rechnet ein Graustufenbild in eine Normalenkarte um. */
export function normalFromHeight(src: HTMLCanvasElement, strength: number) {
  const { width: w, height: h } = src
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data
  const out = canvas(w, h)
  const c = out.getContext('2d')!
  const img = c.createImageData(w, h)
  const px = img.data
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w
    const dn = ((y + 1) % h) * w
    const row = y * w
    for (let x = 0; x < w; x++) {
      const l = d[(row + ((x + w - 1) % w)) * 4]
      const r = d[(row + ((x + 1) % w)) * 4]
      const nx = ((l - r) / 255) * strength
      const ny = ((d[(dn + x) * 4] - d[(up + x) * 4]) / 255) * strength
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1)
      const i = (row + x) * 4
      px[i] = (nx * inv * 0.5 + 0.5) * 255
      px[i + 1] = (ny * inv * 0.5 + 0.5) * 255
      px[i + 2] = (inv * 0.5 + 0.5) * 255
      px[i + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
  return out
}

const PLUME_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
uniform float uT, uPower, uVacuum, uFade; uniform vec3 uCore, uEdge;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  float along = clamp(1. - vUv.y, 0., 1.);
  float facing = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), mix(1.6, 2.6, uVacuum));
  float flow = n(vec2(vUv.x * 14., along * 9. - uT * 16.)) * .55 + n(vec2(vUv.x * 30., along * 24. - uT * 34.)) * .45;
  float body = pow(1. - along, mix(1.25, 2.4, uVacuum)) * mix(.55 + flow * .75, .8 + flow * .3, uVacuum);
  float shock = (1. - uVacuum) * pow(.5 + .5 * cos(along * 44.), 6.) * exp(-along * 5.) * .9;
  float a = (body + shock) * facing * uPower * smoothstep(0., uFade, along);
  vec3 c = mix(uEdge, uCore, clamp(pow(1. - along, 2.4) + shock, 0., 1.));
  gl_FragColor = vec4(c * a, 1.);
}`
const PLUME_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
uniform float uWide;
void main(){ vUv = uv; float s = 1. + uWide * sqrt(max(0., 1. - uv.y)); vec4 p = modelViewMatrix * vec4(position * vec3(s, 1., s), 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`

/** Triebwerksstrahl: mehrere ineinander liegende, leuchtende Mäntel. */
function makePlume() {
  const group = new Group()
  const layers: ShaderMaterial[] = []
  const cones: Mesh[] = []
  const add = (r0: number, r1: number, length: number, core: string, edge: string, gain: number) => {
    // Bauchiges Profil statt eines geraden Kegels
    const pts = Array.from({ length: 24 }, (_, i) => {
      const p = i / 23
      return new Vector2(r0 + (r1 - r0) * Math.sin(p * Math.PI * 0.62) ** 0.9, -p * length)
    }).reverse()
    const mat = new ShaderMaterial({
      vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { uT: { value: 0 }, uPower: { value: 0 }, uVacuum: { value: 0 }, uWide: { value: 0 }, uFade: { value: 0.002 + layers.length * 0.05 }, uCore: { value: new Color(core) }, uEdge: { value: new Color(edge) } },
    })
    mat.userData.gain = gain
    const mesh = new Mesh(new LatheGeometry(pts, 40), mat)
    mesh.frustumCulled = false
    layers.push(mat)
    cones.push(mesh)
    group.add(mesh)
  }
  add(2.4, 3.1, 34, '#fff3d6', '#ff9a3c', 3.4)
  add(2.8, 5.2, 58, '#ffc069', '#ff5a1e', 1.5)
  add(3, 8.5, 80, '#ff8a3a', '#a8280a', 0.45)
  const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), blending: AdditiveBlending, depthWrite: false, transparent: true, color: '#ffb066' }))
  glow.position.y = -4
  group.add(glow)
  return {
    group,
    /** power 0 bis 1, vacuum 0 (dichte Luft) bis 1 (All). */
    set(t: number, power: number, vacuum: number) {
      group.visible = power > 0.001
      layers.forEach((m, i) => {
        m.uniforms.uT.value = t
        m.uniforms.uPower.value = power * m.userData.gain * (1 - vacuum * 0.45) * (0.94 + 0.06 * Math.sin(t * 73))
        m.uniforms.uVacuum.value = vacuum
        m.uniforms.uWide.value = vacuum * (0.8 + i * 0.9)
      })
      cones.forEach((c) => c.scale.set(1, (0.25 + power * 0.75) * (1 - vacuum * 0.35), 1))
      ;(glow.material as SpriteMaterial).opacity = Math.min(1, power) * (0.85 - vacuum * 0.4)
      glow.scale.setScalar(26 + 10 * power)
    },
  }
}

let glowTex: Texture | null = null
/** Weicher Lichtpunkt für Lampen und Triebwerke. */
export function glowTexture() {
  if (glowTex) return glowTex
  const c = canvas(128, 128)
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.08, 'rgba(255,255,255,.7)')
  grad.addColorStop(0.2, 'rgba(255,255,255,.22)')
  grad.addColorStop(0.45, 'rgba(255,255,255,.05)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  glowTex = new CanvasTexture(c)
  return glowTex
}

const steel = () => new MeshStandardMaterial({ color: '#aeb5bc', metalness: 1, roughness: 0.34 })
const dark = () => new MeshStandardMaterial({ color: '#1b1e22', metalness: 0.2, roughness: 0.75 })

/** Klappe mit abgeschrägten Kanten. */
function flap(w: number, h: number, taper: number) {
  const s = new Shape()
  s.moveTo(0, 0)
  s.lineTo(w, h * taper * 0.35)
  s.lineTo(w, h * (1 - taper))
  s.lineTo(0, h)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3, steps: 1 })
  g.translate(0, 0, -0.18)
  return g
}

export type Ares1 = Awaited<ReturnType<typeof createAres1>>

export async function createAres1(options: { dish?: boolean } = {}) {
  const group = new Group()
  group.name = 'ares1'
  const maps = await loadHull()

  const profile: Vector2[] = []
  for (let i = 0; i <= 160; i++) {
    const y = (i / 160) * HULL_LENGTH
    profile.push(new Vector2(Math.max(0.0001, hullRadius(y)), y))
  }
  const hullMat = new MeshStandardMaterial({ map: maps.color, metalness: 1, metalnessMap: maps.orm, roughness: 1, roughnessMap: maps.orm, normalMap: maps.normal, normalScale: new Vector2(0.7, 0.7), envMapIntensity: 1.15 })
  const hull = new Mesh(new LatheGeometry(profile, 128), hullMat)
  hull.castShadow = hull.receiveShadow = true
  group.add(hull)

  // Fensterband der Brücke auf der Stahlseite
  const glass = new MeshStandardMaterial({ color: '#0a0d12', emissive: '#ffcf8a', emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.12 })
  const frame = steel()
  const frames: BufferGeometry[] = []
  const panes: BufferGeometry[] = []
  for (let row = 0; row < 2; row++) {
    const y = 38.2 + row * 2.5
    const r = hullRadius(y)
    const tilt = Math.atan2(hullRadius(y - 0.6) - hullRadius(y + 0.6), 1.2)
    const n = row ? 7 : 9
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.27
      for (const [list, w, h, lift] of [[frames, 0.98, 1.62, 0.015], [panes, 0.74, 1.36, 0.075]] as const) {
        const box = new BoxGeometry(w, h, 0.12)
        box.rotateX(-tilt)
        box.translate(0, y, r + lift)
        box.rotateY(a)
        list.push(box)
      }
    }
  }
  group.add(new Mesh(mergeGeometries(frames), frame), new Mesh(mergeGeometries(panes), glass))

  // Klappen vorn und hinten
  const flapMat = dark()
  const flaps: Mesh[] = []
  for (const side of [Math.PI / 2, -Math.PI / 2]) {
    const aft = new Mesh(flap(5.2, 13.5, 0.3), flapMat)
    aft.position.set(Math.cos(side) * 4.2, 1.2, -Math.sin(side) * 4.2)
    aft.rotation.y = side
    const fore = new Mesh(flap(3.7, 7.6, 0.34), flapMat)
    const fy = 36
    fore.position.set(Math.cos(side) * (hullRadius(fy + 4) - 0.35), fy, -Math.sin(side) * (hullRadius(fy + 4) - 0.35))
    fore.rotation.y = side
    flaps.push(aft, fore)
    // Scharnierleiste
    const hinge = new Mesh(new CylinderGeometry(0.42, 0.42, 13.2, 14), steel())
    hinge.position.set(Math.cos(side) * 4.55, 8, -Math.sin(side) * 4.55)
    group.add(hinge)
  }
  flaps.forEach((f) => { f.castShadow = f.receiveShadow = true; group.add(f) })

  // Heck: Schürze, Boden, Triebwerke
  const rim = new Mesh(new TorusGeometry(HULL_RADIUS - 0.06, 0.12, 10, 96), steel())
  rim.rotation.x = Math.PI / 2
  const skirt = new Mesh(new CylinderGeometry(4.36, 4.36, 3.4, 64, 1, true), new MeshStandardMaterial({ color: '#2a2c30', metalness: 0.8, roughness: 0.6, side: DoubleSide }))
  skirt.position.y = 1.75
  const floor = new Mesh(new CircleGeometry(4.36, 48), dark())
  floor.rotation.x = Math.PI / 2
  floor.position.y = 3.2
  group.add(rim, skirt, floor)
  const bell = (r0: number, r1: number, h: number) => {
    const pts = Array.from({ length: 22 }, (_, i) => {
      const p = i / 21
      return new Vector2(r0 + (r1 - r0) * Math.sin((p * Math.PI) / 2) ** 0.72, -p * h)
    })
    return new LatheGeometry(pts.reverse(), 36)
  }
  const bellMat = new MeshStandardMaterial({ color: '#8d6a55', metalness: 1, roughness: 0.36, side: DoubleSide, emissive: '#ff5a1a', emissiveIntensity: 0 })
  const bells: Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const inner = new Mesh(bell(0.32, 0.82, 2.4), bellMat)
    inner.position.set(Math.cos(a) * 1.15, 2.5, Math.sin(a) * 1.15)
    const outer = new Mesh(bell(0.4, 1.28, 3.3), bellMat)
    outer.position.set(Math.cos(a + Math.PI / 3) * 2.75, 3, Math.sin(a + Math.PI / 3) * 2.75)
    bells.push(inner, outer)
  }
  bells.forEach((m) => group.add(m))

  // Funkmast und Satellitenschüssel, nur im All ausgefahren
  const mast = new Group()
  const bowl = new Group()
  if (options.dish !== false) {
    const white = new MeshStandardMaterial({ color: '#dfe4e8', metalness: 0.15, roughness: 0.45, side: DoubleSide })
    const arm = new Mesh(new CylinderGeometry(0.14, 0.2, 4.4, 12), steel())
    arm.rotation.z = -Math.PI / 2
    arm.position.x = 2.2
    const pts = Array.from({ length: 16 }, (_, i) => new Vector2((i / 15) * 2.1 + 0.001, ((i / 15) * 2.1) ** 2 * 0.17))
    const dish = new Mesh(new LatheGeometry(pts, 48), white)
    const horn = new Mesh(new CylinderGeometry(0.05, 0.05, 1.6, 8), steel())
    horn.position.y = 0.8
    const head = new Mesh(new SphereGeometry(0.2, 16, 12), new MeshStandardMaterial({ color: '#d98a1f', roughness: 0.4 }))
    head.position.y = 1.6
    bowl.add(dish, horn, head)
    bowl.position.set(4.4, 0.2, 0)
    bowl.rotation.set(0.3, 0, -0.7)
    mast.add(arm, bowl)
    mast.position.set(0, 27.5, 0)
    // Zwischen Fensterband und Klappe, auf der Stahlseite
    mast.rotation.y = 0.55
    arm.translateY(HULL_RADIUS - 0.1)
    bowl.position.x += HULL_RADIUS - 0.1
    mast.traverse((m) => { m.castShadow = true })
    group.add(mast)
  }

  // Positionslichter
  const lamp = (color: string, x: number, y: number, z: number) => {
    const s = new Sprite(new SpriteMaterial({ map: glowTexture(), color, blending: AdditiveBlending, depthWrite: false, transparent: true }))
    s.position.set(x, y, z)
    s.scale.setScalar(2.2)
    group.add(s)
    return s
  }
  const lamps = [lamp('#ff3b30', 0, 6, -9.6), lamp('#3be06a', 0, 6, 9.6), lamp('#ffffff', 0, HULL_LENGTH + 0.3, 0)]

  const plume = makePlume()
  plume.group.position.y = -0.4
  group.add(plume.group)

  return {
    group, hull, glass, mast, bowl,
    /** Zustand der Triebwerke und Lichter zur Filmzeit t. */
    set(t: number, power: number, vacuum: number) {
      plume.set(t, power, vacuum)
      bellMat.emissiveIntensity = power * 1.4
      lamps.forEach((l, i) => { l.scale.setScalar(((t * 0.8 + i * 0.13) % 1 < 0.12 ? 3 : 0.55)) })
    },
    /** Punkt auf der Hülle: Höhe y und Winkel a im Bogenmaß. 0 ist die Fensterseite (+x), ein Viertelkreis führt zur Klappe. */
    at(y: number, a: number, lift = 0) {
      const r = hullRadius(y) + lift
      return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    },
  }
}
