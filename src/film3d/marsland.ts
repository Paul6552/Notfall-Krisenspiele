/** Landeplatz auf dem Mars: Dünen, Felsen, Tafelberge, staubiger Himmel. Für Landung und Abspann. */
import {
  BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Fog, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { strut } from './pad'
import { rockGeometry, rockMaterial } from './particles'
import { bake } from './stage'
import type { BuildContext } from './stage'
import { breathe, clamp01, rng } from './util'

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = (x - i) ** 2 * (3 - 2 * (x - i))
  const v = (y - j) ** 2 * (3 - 2 * (y - j))
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
const fbm = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1 + 5, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 9) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08

/** Geländehöhe. Rund um den Landeplatz ist es eben. */
export function groundHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const flat = clamp01((r - 34) / 120)
  const dunes = (fbm(x / 95, z / 95) - 0.45) * 26 + Math.sin(x / 19 + fbm(x / 60, z / 60) * 7) * 0.7
  return dunes * flat * flat + (fbm(x / 9, z / 9) - 0.5) * 0.5
}

const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 uSun; uniform float uDusk;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 day = mix(vec3(1.05, .66, .42), vec3(.36, .2, .15), smoothstep(0., .75, y));
  vec3 dusk = mix(vec3(.42, .2, .14), vec3(.03, .02, .035), smoothstep(0., .5, y));
  vec3 c = mix(day, dusk, uDusk);
  // Auf dem Mars ist der Hof um die Sonne blau
  c += mix(vec3(.5, .42, .36), vec3(.3, .5, .85), .35 + uDusk * .65) * (pow(s, 7.) * .35 + pow(s, 40.) * .8 + pow(s, 260.) * 2.);
  c += vec3(1., .95, .9) * smoothstep(.99985, .99993, s) * mix(26., 12., uDusk);
  float w = smoothstep(.45, .85, n(d.xz / (d.y + .16) * vec2(1.4, 3.6)) * .7 + n(d.xz / (d.y + .16) * 5.) * .3) * smoothstep(.02, .2, d.y) * .16;
  c = mix(c, c * 1.5 + vec3(.05), w);
  // Sterne in der Dämmerung
  vec2 q = vec2(atan(d.z, d.x) * 90., asin(clamp(d.y, -1., 1.)) * 90.); float st = h(floor(q)); vec2 f = fract(q) - .5;
  c += step(.985, st) * smoothstep(.22, 0., length(f)) * uDusk * smoothstep(.12, .5, y) * (st - .985) * 90.;
  gl_FragColor = vec4(c, 1.);
}`

const marsSky = (sun: Vector3, dusk: number) => {
  const material = new ShaderMaterial({
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: SKY, side: BackSide, depthWrite: false, uniforms: { uSun: { value: sun }, uDusk: { value: dusk } },
  })
  const mesh = new Mesh(new SphereGeometry(100, 48, 32), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -9
  return { mesh, material }
}

/** `dusk` 0 ist Nachmittag, 1 die blaue Marsdämmerung. */
export async function createMarsland(ctx: BuildContext, sun: Vector3, dusk: number) {
  const group = new Group()
  const sky = marsSky(sun, dusk)
  const helper = new Scene()
  helper.add(marsSky(sun, dusk).mesh)
  const env = bake(ctx.renderer, helper, 0.01)

  const N = 260
  const SIZE = 1100
  const geo = new PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2)
  const p = geo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < p.count; i++) {
    // Zur Mitte hin dichter, damit der Boden vor der Kamera fein genug ist
    const x = p.getX(i) / (SIZE / 2)
    const z = p.getZ(i) / (SIZE / 2)
    const wx = Math.sign(x) * Math.abs(x) ** 1.9 * (SIZE / 2)
    const wz = Math.sign(z) * Math.abs(z) ** 1.9 * (SIZE / 2)
    p.setXYZ(i, wx, groundHeight(wx, wz), wz)
  }
  geo.computeVertexNormals()
  await breathe()
  const sand = rockMaterial('#b98566', 0.42, false)
  sand.roughness = 1
  sand.envMapIntensity = 0.6
  const ground = new Mesh(geo, sand)
  ground.receiveShadow = true

  // Tafelberge am Horizont
  const mesas: BufferGeometry[] = []
  const rand = rng(303)
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.2
    const r = 620 + rand() * 500
    const w = 60 + rand() * 170
    const h = 30 + rand() * 95
    const g = new CylinderGeometry(w * 0.62, w, h, 40, 9)
    const v = g.getAttribute('position') as BufferAttribute
    for (let k = 0; k < v.count; k++) {
      const x = v.getX(k)
      const z = v.getZ(k)
      const ang = Math.atan2(z, x)
      const y = v.getY(k)
      const f = 0.72 + fbm(ang * 2.4 + i * 9 + 20, y / 60 + i) * 0.6 + Math.sin(y * 0.24 + i) * 0.025
      v.setXYZ(k, x * f, y + (y > h * 0.4 ? (fbm(x / 40 + i, z / 40) - 0.5) * 12 : 0), z * f)
    }
    g.computeVertexNormals()
    g.translate(Math.cos(a) * r, h * 0.38 - 8, Math.sin(a) * r)
    mesas.push(g)
  }
  await breathe()
  const mountains = new Mesh(mergeGeometries(mesas), rockMaterial('#a4694c', 0.035, false))

  const stones = new InstancedMesh(rockGeometry(21, 5), rockMaterial('#855640', 4, false), 400)
  const o = new Object3D()
  let n = 0
  for (let i = 0; i < 400; i++) {
    const a = rand() * 6.3
    const r = 13 + rand() ** 1.8 * 260
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const s = 0.08 + rand() ** 5 * (r > 60 ? 4.5 : 1.1)
    o.position.set(x, groundHeight(x, z) + s * 0.25, z)
    o.rotation.set(rand() * 6, rand() * 6, rand() * 6)
    o.scale.setScalar(s)
    o.updateMatrix()
    stones.setMatrixAt(n++, o.matrix)
  }
  stones.castShadow = stones.receiveShadow = true
  stones.frustumCulled = false
  group.add(sky.mesh, ground, mountains, stones)
  const fog = new Fog(new Color('#c98a62').lerp(new Color('#3a2422'), dusk), 180, 1500)
  return { group, sky, env, fog, dispose: () => env.dispose() }
}

/** Landebeine unter dem Schiffsheck. deploy 0 eingeklappt, 1 ausgefahren. Der Schiffsboden liegt bei 0. */
export const LEG_HEIGHT = 2.7
export function createLegs() {
  const group = new Group()
  const mat = new MeshStandardMaterial({ color: '#8c939a', metalness: 0.85, roughness: 0.4 })
  const pivots = Array.from({ length: 6 }, (_, i) => {
    const turn = new Group()
    turn.rotation.y = (i / 6) * Math.PI * 2 + 0.26
    const pivot = new Group()
    pivot.position.set(3.9, 0.4, 0)
    const leg = new Mesh(mergeGeometries([
      strut(new Vector3(0, 0, 0), new Vector3(1.5, -2.9, 0), 0.34), strut(new Vector3(-0.2, -0.2, -0.7), new Vector3(1.4, -2.7, 0), 0.16), strut(new Vector3(-0.2, -0.2, 0.7), new Vector3(1.4, -2.7, 0), 0.16),
      new CylinderGeometry(0.72, 0.85, 0.2, 24).translate(1.5, -2.98, 0).toNonIndexed(),
    ].map((g) => { const x = g.index ? g.toNonIndexed() : g; return x })), mat)
    leg.castShadow = true
    pivot.add(leg)
    turn.add(pivot)
    group.add(turn)
    return pivot
  })
  return { group, deploy(v: number) { pivots.forEach((p) => { p.rotation.z = (1 - v) * -2.3; p.visible = v > 0.01 }) } }
}

/** Fahne, die sich im dünnen Wind bewegt. Der Mast steht im Ursprung. */
export function createFlag(draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, texture: (draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) => MeshStandardMaterial['map']) {
  const group = new Group()
  const mast = new Mesh(new CylinderGeometry(0.03, 0.035, 3.4, 12).translate(0, 1.7, 0), new MeshStandardMaterial({ color: '#d5dade', metalness: 0.9, roughness: 0.3 }))
  const geo = new PlaneGeometry(1.7, 1.02, 26, 14)
  const cloth = new Mesh(geo, new MeshStandardMaterial({ map: texture(draw), side: DoubleSide, roughness: 0.75, normalScale: new Vector2(1, 1) }))
  cloth.position.y = 2.82
  mast.castShadow = cloth.castShadow = true
  group.add(mast, cloth)
  const base = Float32Array.from(geo.getAttribute('position').array)
  return {
    group,
    update(t: number) {
      const q = geo.getAttribute('position') as BufferAttribute
      for (let i = 0; i < q.count; i++) {
        const u = (base[i * 3] + 0.85) / 1.7
        const y = base[i * 3 + 1]
        q.setXYZ(i, base[i * 3] + 0.88 - u * u * 0.08, y - u * u * 0.05, (Math.sin(u * 7 - t * 4.6 + y) * 0.1 + Math.sin(u * 12 - t * 7.1) * 0.035) * u)
      }
      q.needsUpdate = true
      geo.computeVertexNormals()
    },
  }
}
