/** Sterne, Erde und Mars. Die Karten stammen von Solar System Scope (CC BY 4.0). */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Points, Color, FrontSide, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace, ShaderMaterial, SphereGeometry, Texture, Vector3,
} from 'three'
import earthClouds from '../assets/texturen/erde-wolken.webp'
import earthDay from '../assets/texturen/erde-tag.webp'
import earthNight from '../assets/texturen/erde-nacht.webp'
import marsMap from '../assets/texturen/mars.webp'
import starMap from '../assets/texturen/sterne.webp'
import { rng } from './util'

const cache = new Map<string, Promise<Texture>>()
/** Lädt ein Bild einmal. Schlägt es fehl, darf es ein späterer Film erneut versuchen. */
export function loadTexture(url: string, srgb = true) {
  let hit = cache.get(url)
  if (!hit) {
    // ImageBitmap wird im Hintergrund entpackt, ein normales Bild würde das Spiel dafür kurz anhalten.
    const options = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const
    hit = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`Bild nicht geladen: ${r.status}`)))).then((b) => createImageBitmap(b, options)).then((image) => {
      const t = new Texture(image)
      t.flipY = false
      t.needsUpdate = true
      t.colorSpace = srgb ? SRGBColorSpace : ''
      t.wrapS = RepeatWrapping
      t.anisotropy = 8
      t.minFilter = LinearMipmapLinearFilter
      return t
    })
    hit.catch(() => cache.delete(url))
    cache.set(url, hit)
  }
  return hit
}

/** Sternenhimmel als große Kugel um die Kamera. */
export async function createStars(gain = 1) {
  const map = await loadTexture(starMap)
  const mat = new MeshBasicMaterial({ map, side: BackSide, depthWrite: false, fog: false })
  mat.color.setScalar(gain)
  const mesh = new Mesh(new SphereGeometry(9000, 48, 32), mat)
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  mesh.rotation.set(0.5, 1.2, 0.3)
  // Einzelne scharfe Sterne vor der Milchstraße, die das Bild allein nicht scharf zeigt
  const rand = rng(77)
  const N = 2600
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 4)
  for (let i = 0; i < N; i++) {
    const z = rand() * 2 - 1
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(1 - z * z)
    pos.set([Math.cos(a) * r * 8800, z * 8800, Math.sin(a) * r * 8800], i * 3)
    const m = rand() ** 7
    const heat = rand()
    const k = (0.12 + m * 2.6) * gain
    col.set([k * (heat > 0.7 ? 1 : 0.82), k * 0.9, k * (heat > 0.7 ? 0.74 : 1), 1.3 + m * 2.2], i * 4)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('aStar', new BufferAttribute(col, 4))
  const points = new Points(geo, new ShaderMaterial({
    vertexShader: 'attribute vec4 aStar; varying vec3 vC; void main(){ vC = aStar.rgb; gl_PointSize = aStar.a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 vC; void main(){ vec2 q = gl_PointCoord - .5; gl_FragColor = vec4(vC * smoothstep(.5, .1, length(q)), 1.); }',
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  }))
  points.renderOrder = -9
  points.frustumCulled = false
  mesh.add(points)
  return mesh
}

const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

const EARTH = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
uniform sampler2D tDay, tNight, tCloud; uniform vec3 uSun; uniform float uSpin;
void main(){
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  float d = dot(n, uSun), day = smoothstep(-.12, .22, d);
  vec3 land = texture2D(tDay, vUv).rgb;
  float sea = smoothstep(.02, .16, land.b - max(land.r, land.g) * .82);
  float cloud = texture2D(tCloud, vUv + vec2(uSpin, 0.)).r;
  float shade = texture2D(tCloud, vUv + vec2(uSpin + .0016, .0011)).r;
  vec3 c = land * (1. - shade * .45) * max(d, 0.) * 2.1;
  c += sea * pow(max(dot(n, normalize(uSun + v)), 0.), 70.) * vec3(1., .86, .66) * 1.5 * (1. - cloud);
  c = mix(c, vec3(1.) * (max(d, 0.) * 2. + .015), cloud * .92);
  c += texture2D(tNight, vUv).r * vec3(1., .66, .32) * (1. - day) * (1. - cloud * .75) * 1.9;
  float rim = pow(1. - clamp(dot(n, v), 0., 1.), 2.6);
  c = mix(c, vec3(.3, .56, 1.) * 1.5 * day, rim * .72);
  c += vec3(1., .42, .16) * exp(-pow(d / .1, 2.)) * .1;
  gl_FragColor = vec4(c, 1.);
}`
const MARS = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
uniform sampler2D tDay; uniform vec3 uSun;
void main(){
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  float d = dot(n, uSun);
  // Relief aus der Helligkeit der Karte
  vec2 e = vec2(1. / 4096., 1. / 2048.);
  float h = texture2D(tDay, vUv).g;
  float dx = texture2D(tDay, vUv + vec2(e.x * 1.5, 0.)).g - h, dy = texture2D(tDay, vUv + vec2(0., e.y * 1.5)).g - h;
  float lit = max(d - (dx + dy) * 1.6 * smoothstep(-.1, .5, d), 0.);
  vec3 c = texture2D(tDay, vUv).rgb; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .72) * lit * 1.9;
  float rim = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
  c = mix(c, vec3(1., .62, .4) * max(d + .15, 0.) * 1.3, rim * .6);
  gl_FragColor = vec4(c, 1.);
}`
const AIR = /* glsl */ `
varying vec3 vN; varying vec3 vP; uniform vec3 uSun, uTint; uniform float uGain;
void main(){
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  float rim = pow(clamp(-dot(n, v) * 2.7, 0., 1.), 3.2);
  float day = smoothstep(-.25, .35, dot(n, uSun));
  gl_FragColor = vec4(uTint * rim * day * uGain, 1.);
}`

export interface Planet { group: Group; body: Mesh; sun: Vector3; setSpin(v: number): void }

const air = (radius: number, thickness: number, sun: Vector3, tint: string, gain: number) =>
  new Mesh(new SphereGeometry(radius * thickness, 128, 96), new ShaderMaterial({
    vertexShader: VERT, fragmentShader: AIR, side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uSun: { value: sun }, uTint: { value: new Color(tint) }, uGain: { value: gain } },
  }))

/** Erde mit Wolken, Stadtlichtern und Lufthülle. `sun` zeigt zur Sonne. */
export async function createEarth(radius: number, sun: Vector3): Promise<Planet> {
  const [tDay, tNight, tCloud] = await Promise.all([loadTexture(earthDay), loadTexture(earthNight), loadTexture(earthClouds)])
  const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: EARTH, side: FrontSide, uniforms: { tDay: { value: tDay }, tNight: { value: tNight }, tCloud: { value: tCloud }, uSun: { value: sun }, uSpin: { value: 0 } } })
  const body = new Mesh(new SphereGeometry(radius, 192, 128), mat)
  const group = new Group()
  group.add(body, air(radius, 1.035, sun, '#4a8cff', 1.5))
  return { group, body, sun, setSpin: (v) => { mat.uniforms.uSpin.value = v } }
}

export async function createMars(radius: number, sun: Vector3): Promise<Planet> {
  const tDay = await loadTexture(marsMap)
  const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: MARS, uniforms: { tDay: { value: tDay }, uSun: { value: sun } } })
  const body = new Mesh(new SphereGeometry(radius, 192, 128), mat)
  const group = new Group()
  group.add(body, air(radius, 1.02, sun, '#ff9a66', 0.8))
  return { group, body, sun, setSpin: () => undefined }
}
