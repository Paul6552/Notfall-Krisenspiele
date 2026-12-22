/** Himmel, Sonne und Spiegelungen, die mehrere Szenen brauchen. */
import {
  BackSide, Color, DirectionalLight, HemisphereLight, Mesh, PMREMGenerator, PerspectiveCamera, PlaneGeometry, MeshBasicMaterial, PointLight, Scene, ShaderMaterial, SphereGeometry, Vector3,
} from 'three'
import type { Texture, WebGLRenderer } from 'three'
import type { Quality } from './engine'

/** Was eine Szene zum Aufbau braucht. */
export interface BuildContext { renderer: WebGLRenderer; quality: () => Quality }

const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 uSun; uniform float uAlt, uT, uSunSize;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 6; i++) { r += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return r; }
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.);
  float s = max(dot(d, uSun), 0.), side = pow(max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(uSun.x, 0., uSun.z))) * .5 + .5, 0.), 2.2);
  vec3 zenith = mix(vec3(.035, .085, .21), vec3(.002, .004, .012), uAlt);
  vec3 mid = mix(vec3(.16, .25, .42), vec3(.55, .36, .3), side * .8);
  vec3 low = mix(vec3(.38, .34, .4), vec3(1.7, .72, .24), side);
  vec3 c = mix(low, mid, smoothstep(0., mix(.16, .06, uAlt), y)); c = mix(c, zenith, smoothstep(.04, mix(.62, .2, uAlt), y));
  c += vec3(1., .5, .2) * pow(s, 9.) * .55 + vec3(1., .7, .4) * pow(s, 90.) * 1.6 + vec3(1., .86, .66) * smoothstep(uSunSize, uSunSize + .0006, s) * 26.;
  // Zwei Wolkenschichten, von unten angestrahlt
  if (d.y > .012) {
    vec2 p = d.xz / (d.y + .1);
    float a = fbm(p * vec2(.75, 1.9) + uT * .006), b = fbm(p * 2.6 + 9.);
    float w = smoothstep(.5, .82, a * .8 + b * .28) * smoothstep(.012, .11, d.y) * (1. - uAlt);
    vec3 lit = mix(vec3(.2, .2, .27), vec3(1.55, .62, .3), pow(side, 1.2) * (1. - smoothstep(.05, .6, y)) + pow(s, 6.) * .4);
    c = mix(c, lit * (.55 + b * .7), w * .8);
  }
  if (d.y < 0.) c = mix(low * .8, vec3(.05, .05, .055), smoothstep(0., -.12, d.y));
  gl_FragColor = vec4(c, 1.);
}`

/** Abendhimmel mit Wolken. uAlt 0 = am Boden, 1 = am Rand des Alls. */
export function createSky(sun: Vector3) {
  const material = new ShaderMaterial({
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: SKY, side: BackSide, depthWrite: false,
    uniforms: { uSun: { value: sun.clone().normalize() }, uAlt: { value: 0 }, uT: { value: 0 }, uSunSize: { value: 0.99988 } },
  })
  const mesh = new Mesh(new SphereGeometry(100, 48, 32), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -9
  return { mesh, material }
}

/** Spiegelungen aus einer Hilfsszene. */
export function bake(renderer: WebGLRenderer, scene: Scene, blur = 0): Texture {
  const pmrem = new PMREMGenerator(renderer)
  const texture = pmrem.fromScene(scene, blur, 0.1, 500).texture
  pmrem.dispose()
  return texture
}

/** Spiegelungen im All: dunkel, eine harte Sonne, dazu Widerschein eines Planeten. */
export function bakeSpace(renderer: WebGLRenderer, sun: Vector3, glow: { color: string; dir: Vector3; size?: number; gain?: number }) {
  const s = new Scene()
  s.background = new Color('#0d1118')
  const card = (dir: Vector3, w: number, color: Color) => {
    const m = new Mesh(new PlaneGeometry(w, w), new MeshBasicMaterial({ color, side: 2 }))
    m.position.copy(dir).normalize().multiplyScalar(20)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  card(sun, 13, new Color('#fff2dd').multiplyScalar(2.6))
  card(glow.dir, glow.size ?? 30, new Color(glow.color).multiplyScalar(glow.gain ?? 1))
  // Schwache Gegenkante, damit die dunkle Seite Form behält
  card(sun.clone().multiplyScalar(-1).add(new Vector3(0, 0.6, 0)), 14, new Color('#7fa4d8').multiplyScalar(0.7))
  card(new Vector3(-sun.z, 0.25, sun.x), 18, new Color('#9fb2cc').multiplyScalar(0.35))
  return bake(renderer, s, 0.02)
}

/** Grundgerüst mit einer Schatten werfenden Sonne und einem Licht für Triebwerke oder Alarm. */
export function createRig(options: { fov?: number; shadow?: number; near?: number; far?: number } = {}) {
  const scene = new Scene()
  const camera = new PerspectiveCamera(options.fov ?? 40, 16 / 9, options.near ?? 0.5, options.far ?? 20000)
  const sun = new DirectionalLight('#ffffff', 3)
  const half = options.shadow ?? 60
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 8 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.08
  const fill = new HemisphereLight('#8fb0e0', '#3a2a22', 0.3)
  const fire = new PointLight('#ff9a4a', 0, 0, 1.6)
  scene.add(sun, sun.target, fill, fire)
  return { scene, camera, sun, fill, fire }
}
