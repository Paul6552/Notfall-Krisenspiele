/** Rauch, Funken und Trümmer. Jede Bahn wird aus Startwerten und Filmzeit berechnet, nichts wird mitgezählt. */
import {
  AdditiveBlending, BufferAttribute, CanvasTexture, Color, DodecahedronGeometry, DoubleSide, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Mesh, MeshStandardMaterial,
  NormalBlending, Object3D, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from './util'

let puff: Texture | null = null
/** Wolkenballen mit weichem Rand. Rot trägt die Dichte, Grün die Höhe für die Beleuchtung. */
function puffTexture() {
  if (puff) return puff
  const N = 256
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const img = g.createImageData(N, N)
  const rand = rng(11)
  const grid = Array.from({ length: 64 * 64 }, () => rand())
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const at = (a: number, b: number) => grid[((b % 64) + 64) % 64 * 64 + (((a % 64) + 64) % 64)]
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy
  }
  const fbm = (x: number, y: number) => {
    let a = 0.5
    let r = 0
    for (let i = 0; i < 4; i++) { r += a * noise(x, y); x = x * 2 + 3.1; y = y * 2 + 1.7; a *= 0.5 }
    return r
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * 2 - 1
    const v = (y / N) * 2 - 1
    const warp = fbm(x / 26, y / 26)
    const r = Math.hypot(u, v) + (warp - 0.5) * 0.62
    const dense = Math.max(0, 1 - r)
    const i = (y * N + x) * 4
    img.data[i] = 255 * Math.min(1, dense * 1.7) * (0.5 + 0.55 * fbm(x / 30 + 9, y / 30))
    img.data[i + 1] = 255 * Math.min(1, Math.sqrt(Math.max(0, 1 - Math.min(1, r) ** 2)) * (0.62 + 0.5 * warp))
    img.data[i + 2] = 0
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  puff = new CanvasTexture(c)
  return puff
}

const SMOKE_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec4 iData; attribute vec4 iTint; // iData: Größe, Drehung, Deckkraft, Glut
varying vec2 vUv; varying vec4 vTint; varying vec2 vRot; varying float vHot, vAlpha;
void main(){
  vUv = uv; vTint = iTint; vHot = iData.w; vAlpha = iData.z;
  float c = cos(iData.y), s = sin(iData.y); vRot = vec2(c, s);
  vec2 q = position.xy; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iData.x;
  vec4 p = modelViewMatrix * vec4(iPos, 1.); p.xy += q;
  // Direkt vor der Linse ausblenden, sonst schneidet die Kamera durch Kanten
  vAlpha *= smoothstep(1., 1. + iData.x * .8, -p.z);
  gl_Position = projectionMatrix * p;
}`
const SMOKE_FRAG = /* glsl */ `
uniform sampler2D tPuff; uniform vec3 uLight, uSunColor, uAmbient, uHot;
varying vec2 vUv; varying vec4 vTint; varying vec2 vRot; varying float vHot, vAlpha;
void main(){
  vec2 t = texture2D(tPuff, vUv).rg;
  float a = t.r * vAlpha; if (a < .004) discard;
  vec2 e = vec2(1. / 96., 0.);
  float hx = texture2D(tPuff, vUv + e.xy).g - texture2D(tPuff, vUv - e.xy).g, hy = texture2D(tPuff, vUv + e.yx).g - texture2D(tPuff, vUv - e.yx).g;
  vec2 g = vec2(hx, hy) * -1.7; g = vec2(g.x * vRot.x - g.y * vRot.y, g.x * vRot.y + g.y * vRot.x);
  vec3 n = normalize(vec3(g, .62));
  float l = clamp(dot(n, uLight) * .6 + .4, 0., 1.);
  // Heiße Mitte, kühler Rand
  vec3 c = vTint.rgb * (uAmbient + uSunColor * l * l) + uHot * vHot * (.12 + t.g * t.g * t.r * 1.5);
  gl_FragColor = vec4(c, a);
}`

export interface Puff { x: number; y: number; z: number; size: number; turn: number; alpha: number; hot: number; tint?: number }

/** Rauchwolke aus vielen Ballen. `place` liefert für jeden Ballen den Zustand zur Filmzeit. */
export function createSmoke(count: number, place: (i: number, t: number, out: Puff) => boolean, look: { light: Vector3; sun: string; ambient: string; hot?: string; tint?: string; sunGain?: number }) {
  const base = new PlaneGeometry(2, 2)
  const geo = new InstancedBufferGeometry()
  geo.index = base.index
  geo.setAttribute('position', base.getAttribute('position'))
  geo.setAttribute('uv', base.getAttribute('uv'))
  const pos = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const data = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage)
  const tint = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage)
  geo.setAttribute('iPos', pos)
  geo.setAttribute('iData', data)
  geo.setAttribute('iTint', tint)
  const mat = new ShaderMaterial({
    vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, blending: NormalBlending,
    uniforms: {
      tPuff: { value: puffTexture() }, uLight: { value: new Vector3() },
      uSunColor: { value: new Color(look.sun).multiplyScalar(look.sunGain ?? 1) }, uAmbient: { value: new Color(look.ambient) }, uHot: { value: new Color(look.hot ?? '#000') },
    },
  })
  const mesh = new Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  const color = new Color(look.tint ?? '#ffffff')
  const state: Puff[] = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, size: 0, turn: 0, alpha: 0, hot: 0 }))
  const view = new Vector3()
  return {
    mesh, material: mat,
    /** share: Anteil der Ballen, den schwache Rechner zeichnen. */
    update(t: number, camera: Object3D & { matrixWorldInverse: { elements: number[] } }, share = 1) {
      const n = Math.round(count * share)
      const alive: Puff[] = []
      for (let i = 0; i < n; i++) if (place(i, t, state[i]) && state[i].alpha > 0.012) alive.push(state[i])
      camera.updateMatrixWorld()
      const e = camera.matrixWorldInverse.elements
      const depth = (p: Puff) => e[2] * p.x + e[6] * p.y + e[10] * p.z
      alive.sort((a, b) => depth(a) - depth(b))
      alive.forEach((p, i) => {
        pos.setXYZ(i, p.x, p.y, p.z)
        data.setXYZW(i, p.size, p.turn, p.alpha, p.hot)
        const k = p.tint ?? 1
        tint.setXYZW(i, color.r * k, color.g * k, color.b * k, 1)
      })
      geo.instanceCount = alive.length
      pos.needsUpdate = data.needsUpdate = tint.needsUpdate = true
      view.copy(look.light).transformDirection(camera.matrixWorldInverse as never)
      mat.uniforms.uLight.value.copy(view)
    },
  }
}

const SPARK_VERT = /* glsl */ `
attribute vec3 iA, iB; attribute vec4 iC; varying vec4 vC; varying vec2 vQ; uniform float uAspect;
void main(){
  // Strich zwischen zwei Punkten, immer zur Kamera gedreht
  vec4 a = projectionMatrix * modelViewMatrix * vec4(iA, 1.), b = projectionMatrix * modelViewMatrix * vec4(iB, 1.);
  vC = iC; vQ = position.xy;
  if (a.w < .05 || b.w < .05) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 d = (b.xy / b.w - a.xy / a.w) * vec2(uAspect, 1.); d = length(d) > 1e-5 ? normalize(d) : vec2(0., 1.);
  vec4 p = mix(a, b, position.y * .5 + .5);
  // Mal p.w: So bleibt die Strichstärke auf dem Bildschirm in jeder Entfernung gleich
  p.xy += (vec2(-d.y, d.x) * position.x + d * position.y) / vec2(uAspect, 1.) * iC.w * p.w;
  gl_Position = p;
}`
const SPARK_FRAG = /* glsl */ `varying vec4 vC; varying vec2 vQ; void main(){ float f = (1. - abs(vQ.x)); gl_FragColor = vec4(vC.rgb * f * f, 1.); }`

export interface Spark { ax: number; ay: number; az: number; bx: number; by: number; bz: number; heat: number; width: number }
/** Leuchtende Striche: Funken, Regen aus Glut, Ionen. */
export function createSparks(count: number, color: string, place: (i: number, t: number, out: Spark) => boolean, cool = '#ff4a10') {
  const base = new PlaneGeometry(2, 2)
  const geo = new InstancedBufferGeometry()
  geo.index = base.index
  geo.setAttribute('position', base.getAttribute('position') as BufferAttribute)
  const a = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const b = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const c = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage)
  geo.setAttribute('iA', a)
  geo.setAttribute('iB', b)
  geo.setAttribute('iC', c)
  const mat = new ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uAspect: { value: 1.7 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
  const mesh = new Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 8
  const hot = new Color(color)
  const cold = new Color(cool)
  const mixed = new Color()
  const s: Spark = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, heat: 0, width: 0 }
  return {
    mesh,
    update(t: number, aspect: number) {
      let n = 0
      for (let i = 0; i < count; i++) {
        if (!place(i, t, s) || s.heat <= 0.003) continue
        a.setXYZ(n, s.ax, s.ay, s.az)
        b.setXYZ(n, s.bx, s.by, s.bz)
        mixed.copy(cold).lerp(hot, Math.min(1, s.heat))
        const k = Math.min(1, s.heat * 2) * (1 + s.heat * 3)
        c.setXYZW(n, mixed.r * k, mixed.g * k, mixed.b * k, s.width)
        n++
      }
      geo.instanceCount = n
      a.needsUpdate = b.needsUpdate = c.needsUpdate = true
      mat.uniforms.uAspect.value = aspect
    },
  }
}

/** Zerklüfteter Brocken aus einer verformten Kugel. */
export function rockGeometry(seed: number, detail = 3): BufferGeometry {
  const rand = rng(seed)
  const raw = new IcosahedronGeometry(1, detail)
  raw.deleteAttribute('uv')
  raw.deleteAttribute('normal')
  const g = mergeVertices(raw, 1e-4)
  const waves = Array.from({ length: 9 }, (_, i) => ({ d: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), f: 1.4 + i * 0.95, p: rand() * 6.3, a: 0.24 / (1 + i * 0.75) }))
  const craters = Array.from({ length: 7 }, () => ({ d: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), r: 0.2 + rand() * 0.42 }))
  const v = new Vector3()
  const p = g.getAttribute('position')
  const stretch = new Vector3(0.78 + rand() * 0.5, 0.7 + rand() * 0.4, 0.8 + rand() * 0.5)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p as BufferAttribute, i).normalize()
    let r = 1
    for (const w of waves) r += Math.abs(Math.sin(v.dot(w.d) * w.f * 2 + w.p)) * w.a - w.a * 0.5
    for (const c of craters) {
      const d = v.distanceTo(c.d) / c.r
      if (d < 1.25) r += d < 1 ? (d * d - 1) * c.r * 0.32 : (1.25 - d) * c.r * 0.22
    }
    v.multiplyScalar(r).multiply(stretch)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

export interface Chunk { x: number; y: number; z: number; rx: number; ry: number; rz: number; size: number }
/** Viele gleichartige Brocken oder Trümmerteile. */
export function createChunks(count: number, geometry: BufferGeometry, material: Material, place: (i: number, t: number, out: Chunk) => boolean) {
  const mesh = new InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  const o = new Object3D()
  const c: Chunk = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, size: 0 }
  return {
    mesh,
    update(t: number) {
      let n = 0
      for (let i = 0; i < count; i++) {
        if (!place(i, t, c) || c.size <= 0) continue
        o.position.set(c.x, c.y, c.z)
        o.rotation.set(c.rx, c.ry, c.rz)
        o.scale.setScalar(c.size)
        o.updateMatrix()
        mesh.setMatrixAt(n++, o.matrix)
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

const NOISE3 = /* glsl */ `
float r3h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float r3n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(r3h(i), r3h(i+vec3(1,0,0)), f.x), mix(r3h(i+vec3(0,1,0)), r3h(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(r3h(i+vec3(0,0,1)), r3h(i+vec3(1,0,1)), f.x), mix(r3h(i+vec3(0,1,1)), r3h(i+vec3(1,1,1)), f.x), f.y), f.z); }
float r3f(vec3 p){
  float v = r3n(p) * .5 + r3n(p * 2.3) * .27 + r3n(p * 5.1) * .15;
#ifdef ROCK_FINE
  return v + r3n(p * 11.) * .08;
#else
  return v + .04;
#endif
}`

/** Gestein: Körnung und Dellen entstehen im Shader, damit auch nahe Brocken nicht glatt wirken. */
export function rockMaterial(color = '#575049', scale = 4, fine = true) {
  const mat = new MeshStandardMaterial({ color, roughness: 0.97, metalness: 0.02 })
  mat.onBeforeCompile = (s) => {
    // Ohne eigenen Schlüssel würde three.js das Programm eines anderen Maßstabs wiederverwenden
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRock = position * ${scale.toFixed(3)};`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRock;${NOISE3}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat rk = r3f(vRock); diffuseColor.rgb *= .45 + rk * 1.15;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hx = dFdx(rk), hy = dFdy(rk);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det) * normal + sign(det) * (hx * r1 + hy * r2) * .55 * length(dFdx(vViewPosition)) / max(length(dFdx(vRock)), 1e-5)); }`)
  }
  // Feinste Körnung nur, wo man sie sieht: Große Flächen kosten sonst zu viel Zeit
  if (fine) mat.defines = { ...mat.defines, ROCK_FINE: '' }
  mat.customProgramCacheKey = () => `fels${scale}`
  return mat
}
export const shardGeometry = () => new DodecahedronGeometry(1, 0).scale(1, 0.22, 0.7)
