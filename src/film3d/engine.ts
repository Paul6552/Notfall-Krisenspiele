/** Zeichnet die Filme: eine Fläche für alle Szenen, Leuchten, Filmlook und weiche Übergänge. */
import {
  AdditiveBlending, HalfFloatType, LinearFilter, Mesh, NoBlending, NoToneMapping, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector2, WebGLRenderTarget, WebGLRenderer,
} from 'three'
import type { Material, Object3D, PerspectiveCamera } from 'three'
import { breathe } from './util'

/** Bildstimmung. Eine Szene darf sie in `update` laufend ändern. */
export interface Look {
  exposure: number
  bloom: number
  /** Farbstich in Tiefen und Lichtern, 0 bis 1. */
  warmth: number
  /** Weiße Blende, etwa bei Zündung oder Einschlag. */
  flash: number
  /** Bildstörung durch Strahlung, 0 bis 1. */
  glitch: number
}
export const defaultLook = (): Look => ({ exposure: 1, bloom: 0.55, warmth: 0, flash: 0, glitch: 0 })

export interface FilmScene {
  scene: Scene
  camera: PerspectiveCamera
  look: Look
  /** Beginn der Einstellungen in Sekunden. Zwischen zweien wird `blend` Sekunden überblendet. */
  shots: readonly { at: number; blend: number; kind?: TransitionKind }[]
  /**
   * Stellt die Szene für einen Zeitpunkt und eine Einstellung ein. Muss ohne Vorgeschichte auskommen.
   * `t` bleibt am Filmende stehen, `live` läuft weiter: für Rauch, Lichter und alles, was sich auch im Wartebild bewegt.
   */
  update(t: number, shot: number, aspect: number, live: number): void
  dispose?(): void
}

export type TransitionKind = 'dissolve' | 'flash' | 'dust' | 'plasma'
const KINDS: Record<TransitionKind, number> = { dissolve: 0, flash: 1, dust: 2, plasma: 3 }

/** Qualitätsstufen. Der Renderer wechselt von selbst, wenn das Bild ruckelt. */
export interface Quality { megapixels: number; samples: number; shadows: boolean; particles: number }
export const QUALITY: readonly Quality[] = [
  { megapixels: 2.4, samples: 4, shadows: true, particles: 1 },
  { megapixels: 1.3, samples: 4, shadows: true, particles: 0.7 },
  { megapixels: 0.8, samples: 2, shadows: true, particles: 0.5 },
  { megapixels: 0.55, samples: 0, shadows: false, particles: 0.35 },
]

const quad = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 o){ vec3 v = texture2D(tSrc, vUv + o * uTexel).rgb; return any(isnan(v)) || any(isinf(v)) ? vec3(0.) : clamp(v, vec3(0.), vec3(60.)); }
void main(){
  vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .125
         + (s(vec2(-2.,0.)) + s(vec2(2.,0.)) + s(vec2(0.,-2.)) + s(vec2(0.,2.))) * .0625;
  if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 1.9, l); }
  gl_FragColor = vec4(c, 1.);
}`
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain;
vec3 s(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main(){
  vec3 c = s(0.,0.) * 4. + (s(-1.,0.) + s(1.,0.) + s(0.,-1.) + s(0.,1.)) * 2. + s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.);
  gl_FragColor = vec4(c / 16. * uGain, 1.);
}`
const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tA, tB, tBloomA, tBloomB;
uniform vec4 uLookA, uLookB; uniform float uGlitchA, uGlitchB, uMix, uKind, uTime, uAspect, uDark;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float grain(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 4; i++) { r += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return r; }
vec3 aces(vec3 v){
  const mat3 m1 = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 m2 = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  v = m1 * v; vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081;
  return clamp(m2 * (a / b), 0., 1.);
}
vec3 grade(sampler2D img, sampler2D bloom, vec4 look, float g){
  vec2 uv = vUv; vec3 c;
  if (g > .001) {
    // Zeilen verrutschen, Farben laufen auseinander
    float tick = floor(uTime * 18.), row = floor(uv.y * 34.);
    float jump = step(1. - g * .5, hash(vec2(row, tick))) * (hash(vec2(row + 3., tick)) - .5) * .12 * g;
    uv.x += jump + (hash(vec2(floor(uv.y * 260.), tick)) - .5) * .006 * g;
    float s = .004 * g + abs(jump) * .2;
    c = vec3(texture2D(img, uv + vec2(s, 0.)).r, texture2D(img, uv).g, texture2D(img, uv - vec2(s, 0.)).b);
    c = mix(c, vec3(hash(floor(gl_FragCoord.xy / 2.) + tick) * .7), g * g * .15) * (1. - .22 * g * step(.5, fract(uv.y * 160.)));
  } else c = texture2D(img, uv).rgb;
  c += texture2D(bloom, uv).rgb * look.y;
  // Ein Blitz hellt zuerst das Vorhandene auf, erst bei voller Stärke wird das Bild weiß
  // Ungültige Bildpunkte einzelner Grafikkarten dürfen sich nicht als Leuchten ausbreiten
  c = max(c, vec3(0.));
  c *= mix(vec3(1.), vec3(1.12, 1., .84), look.z) * look.x * (1. + look.w * 5.);
  c = aces(c);
  return mix(c, vec3(1., .97, .92), pow(clamp(look.w, 0., 1.), 5.));
}
void main(){
  vec3 c = grade(tA, tBloomA, uLookA, uGlitchA);
  if (uMix > 0.) {
    vec3 b = grade(tB, tBloomB, uLookB, uGlitchB);
    float m = smoothstep(0., 1., uMix);
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    if (uKind > 1.5) {
      float n = fbm(p * 2.6 + vec2(uTime * .25, -uTime * .1)) * .75 + (1. - vUv.x) * .25;
      float w = smoothstep(n - .16, n + .16, m * 1.32 - .16);
      float edge = w * (1. - w) * 4.;
      vec3 tint = uKind > 2.5 ? vec3(.55, .42, 1.) : vec3(.86, .5, .3);
      c = mix(c, b, w) + tint * edge * (uKind > 2.5 ? .55 : .3);
    } else {
      c = mix(c, b, m);
      if (uKind > .5) c = mix(c, vec3(1., .96, .9), pow(1. - abs(m * 2. - 1.), 2.) * .85);
    }
  }
  vec2 q = vUv - .5;
  c *= 1. - dot(q, q) * .62;
  c += (grain(gl_FragCoord.xy + floor(fract(uTime) * 24.) * vec2(37., 71.)) - .5) * mix(.012, .03, clamp(c.g * 3., 0., 1.));
  c *= 1. - uDark;
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c, 1.);
}`

/** Zeichnet der Browser ohne Grafikkarte? Dann wäre der Film eine Diaschau, die das Spiel ausbremst. */
function isSoftware(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))
}

const LEVELS = 5

/** Zwischenbild mit eigenem Leuchten, je eines für die alte und die neue Szene. */
class Layer {
  image: WebGLRenderTarget
  mips: WebGLRenderTarget[] = []
  constructor(samples: number) {
    this.image = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples })
    for (let i = 0; i < LEVELS; i++) this.mips.push(new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }))
  }
  resize(w: number, h: number) {
    this.image.setSize(w, h)
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  dispose() {
    this.image.dispose()
    this.mips.forEach((m) => m.dispose())
  }
}

export interface Playing { film: FilmScene; clock: () => number; /** Filmlänge. Danach kommt die Kamera sanft zur Ruhe. */ end?: number }

/** Filmzeit für die Bewegung: Am Ende läuft sie weich aus, statt hart zu stoppen. */
const settle = (raw: number, end = Infinity) => (raw <= end ? raw : end + 1.2 * (1 - Math.exp((end - raw) / 1.2)))

export class FilmEngine {
  readonly renderer: WebGLRenderer
  quality: Quality
  private level: number
  private layers: [Layer, Layer]
  private stage = new Scene()
  private flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private plane = new Mesh(new PlaneGeometry(2, 2))
  private down = new ShaderMaterial({ vertexShader: quad, fragmentShader: DOWN, uniforms: { tSrc: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } }, depthTest: false, depthWrite: false, blending: NoBlending })
  private up = new ShaderMaterial({ vertexShader: quad, fragmentShader: UP, uniforms: { tSrc: { value: null }, uTexel: { value: new Vector2() }, uGain: { value: 1 } }, depthTest: false, depthWrite: false, blending: AdditiveBlending })
  private final = new ShaderMaterial({
    vertexShader: quad, fragmentShader: FINAL, depthTest: false, depthWrite: false, blending: NoBlending,
    uniforms: {
      tA: { value: null }, tB: { value: null }, tBloomA: { value: null }, tBloomB: { value: null },
      uLookA: { value: null }, uLookB: { value: null }, uGlitchA: { value: 0 }, uGlitchB: { value: 0 }, uMix: { value: 0 }, uKind: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uDark: { value: 0 },
    },
  })
  private current: Playing | null = null
  private previous: Playing | null = null
  private change = { at: 0, seconds: 0, kind: 0 }
  private frame = 0
  private width = 4
  private height = 4
  private slow = 0
  private crawl = 0
  private giveUp: () => void
  private last = 0
  private disposed = false

  constructor(readonly canvas: HTMLCanvasElement, options: { level?: number; onLost?: () => void; /** Auch ohne Grafikkarte zeichnen. */ software?: boolean } = {}) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false, failIfMajorPerformanceCaveat: !options.software })
    // Chrome meldet Zeichnen ohne Grafikkarte nicht zuverlässig als Einschränkung, deshalb zusätzlich nach Namen.
    if (!options.software && isSoftware(this.renderer.getContext())) {
      this.renderer.dispose()
      throw new Error('Keine Grafikkarte verfügbar')
    }
    this.giveUp = () => options.onLost?.()
    this.renderer.toneMapping = NoToneMapping
    this.renderer.autoClear = true
    this.level = options.level ?? 1
    this.quality = QUALITY[this.level]
    this.renderer.shadowMap.enabled = this.quality.shadows
    this.layers = [new Layer(this.quality.samples), new Layer(this.quality.samples)]
    this.plane.frustumCulled = false
    this.stage.add(this.plane)
    this.final.uniforms.uLookA.value = [1, 0, 0, 0]
    this.final.uniforms.uLookB.value = [1, 0, 0, 0]
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!this.disposed) options.onLost?.() })
  }

  resize(cssWidth: number, cssHeight: number, dpr = 1) {
    // Die Bildpunkte bestimmen den Aufwand, nicht die Fensterbreite: So bleibt auch ein kleines, feines Handybild scharf.
    const scale = Math.min(dpr, Math.sqrt((this.quality.megapixels * 1e6) / Math.max(1, cssWidth * cssHeight)))
    const w = Math.max(2, Math.round(cssWidth * scale))
    const h = Math.max(2, Math.round(cssHeight * scale))
    if (w === this.width && h === this.height) return
    this.width = w
    this.height = h
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.layers.forEach((l) => l.resize(w, h))
  }

  /** Lädt Texturen und Shader vorab auf die Grafikkarte und zeichnet jede Einstellung einmal, damit der Film nicht stockt. */
  async prepare(film: FilmScene) {
    const textures = new Set<Texture>()
    const collect = (v: unknown) => { if (v instanceof Texture && !v.isRenderTargetTexture) textures.add(v) }
    film.scene.traverse((o) => {
      const { material } = o as Mesh
      for (const m of material ? [material].flat() : []) {
        Object.values(m).forEach(collect)
        Object.values((m as ShaderMaterial).uniforms ?? {}).forEach((u) => collect(u.value))
      }
    })
    for (const t of textures) {
      this.renderer.initTexture(t)
      await breathe()
    }
    film.update(0.01, 0, this.width / this.height, 0.01)
    const target = new WebGLRenderTarget(64, 36, { type: HalfFloatType, samples: this.quality.samples })
    this.renderer.setRenderTarget(target)
    const done = this.renderer.compileAsync(film.scene, film.camera)
    this.renderer.setRenderTarget(null)
    await done
    const ends = film.shots.map((s, i) => film.shots[i + 1]?.at ?? s.at + 4)
    for (const [i, s] of film.shots.entries()) for (const t of [s.at + 0.01, (s.at + ends[i]) / 2, ends[i] - 0.05]) {
      if (this.disposed) break
      film.update(t, i, 16 / 9, t)
      this.renderer.setRenderTarget(target)
      this.renderer.render(film.scene, film.camera)
      this.renderer.setRenderTarget(null)
      await breathe()
    }
    target.dispose()
  }

  show(next: Playing, seconds: number, kind: TransitionKind) {
    this.previous = this.current && seconds > 0 ? this.current : null
    this.current = next
    this.change = { at: performance.now(), seconds, kind: KINDS[kind] }
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.current = this.previous = null
  }

  start(onQuality?: (level: number) => void) {
    if (this.frame) return
    const loop = (now: number) => {
      if (this.disposed) return
      this.frame = requestAnimationFrame(loop)
      this.watch(now, onQuality)
      this.render(now)
    }
    this.frame = requestAnimationFrame(loop)
  }

  /** Ruckelt das Bild länger, sinkt die Qualität um eine Stufe. Einzelne Aussetzer und Hintergrundtabs zählen nicht. */
  private watch(now: number, onQuality?: (level: number) => void) {
    const gap = now - this.last
    this.last = now
    if (document.hidden || gap > 3000 || this.previous) return
    // Nach Zeit gewichtet: Sehr langsame Geräte fallen nach Sekunden auf, nicht erst nach vielen Bildern.
    const weight = Math.min(0.4, gap / 700)
    this.slow += ((gap > 36 ? 1 : 0) - this.slow) * weight
    this.crawl += ((gap > 130 ? 1 : 0) - this.crawl) * Math.min(0.3, gap / 2000)
    if (this.crawl > 0.75 && this.level === QUALITY.length - 1) return this.giveUp()
    if (this.slow > 0.55 && this.level < QUALITY.length - 1) {
      this.slow = this.crawl = 0
      this.setLevel(this.level + 1)
      onQuality?.(this.level)
    }
  }

  setLevel(level: number) {
    this.level = level
    this.quality = QUALITY[level]
    this.renderer.shadowMap.enabled = this.quality.shadows
    this.layers.forEach((l) => l.dispose())
    this.layers = [new Layer(this.quality.samples), new Layer(this.quality.samples)]
    const { clientWidth, clientHeight } = this.canvas
    this.width = 0
    this.resize(clientWidth || 2, clientHeight || 2, globalThis.devicePixelRatio ?? 1)
  }

  private pass(material: ShaderMaterial, target: WebGLRenderTarget | null, clear = true) {
    this.plane.material = material
    this.renderer.autoClear = clear
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.stage, this.flat)
    this.renderer.autoClear = true
  }

  private paint({ film, end }: Playing, live: number, shot: number, layer: Layer, look: 'uLookA' | 'uLookB') {
    film.update(settle(live, end), shot, this.width / this.height, live)
    film.camera.aspect = this.width / this.height
    film.camera.updateProjectionMatrix()
    this.renderer.setRenderTarget(layer.image)
    this.renderer.render(film.scene, film.camera)
    const u = this.down.uniforms
    let src: Texture = layer.image.texture
    let size = [this.width, this.height]
    layer.mips.forEach((mip, i) => {
      u.tSrc.value = src
      u.uTexel.value.set(1 / size[0], 1 / size[1])
      u.uFirst.value = i === 0 ? 1 : 0
      this.pass(this.down, mip)
      src = mip.texture
      size = [mip.width, mip.height]
    })
    for (let i = LEVELS - 1; i > 0; i--) {
      const from = layer.mips[i]
      this.up.uniforms.tSrc.value = from.texture
      this.up.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      this.up.uniforms.uGain.value = 0.85
      this.pass(this.up, layer.mips[i - 1], false)
    }
    this.final.uniforms[look === 'uLookA' ? 'uGlitchA' : 'uGlitchB'].value = film.look.glitch
    this.final.uniforms[look].value = [film.look.exposure, film.look.bloom, film.look.warmth, film.look.flash]
  }

  render(now = performance.now()) {
    const cur = this.current
    if (!cur) return
    const u = this.final.uniforms
    const [a, b] = this.layers
    const t = cur.clock()
    let mix = 0
    u.uKind.value = 0
    const p = this.previous ? (now - this.change.at) / 1000 / this.change.seconds : 1
    if (this.previous && p < 1) {
      const old = this.previous
      const ot = old.clock()
      this.paint(old, ot, shotAt(old.film, ot).index, a, 'uLookA')
      this.paint(cur, t, shotAt(cur.film, t).index, b, 'uLookB')
      mix = Math.max(1e-4, p)
      u.uKind.value = this.change.kind
    } else {
      this.previous = null
      const { index, blend } = shotAt(cur.film, t)
      if (blend < 1) {
        this.paint(cur, t, index - 1, a, 'uLookA')
        this.paint(cur, t, index, b, 'uLookB')
        mix = Math.max(1e-4, blend)
        u.uKind.value = KINDS[cur.film.shots[index].kind ?? 'dissolve']
      } else this.paint(cur, t, index, a, 'uLookA')
    }
    u.tA.value = a.image.texture
    u.tBloomA.value = a.mips[0].texture
    u.tB.value = b.image.texture
    u.tBloomB.value = b.mips[0].texture
    u.uMix.value = mix
    u.uTime.value = (now / 1000) % 1000
    u.uAspect.value = this.width / this.height
    this.pass(this.final, null)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.layers.forEach((l) => l.dispose())
    this.plane.geometry.dispose()
    for (const m of [this.down, this.up, this.final]) m.dispose()
    this.renderer.dispose()
  }
}

/** Welche Einstellung läuft, und wie weit ist die Überblendung von der vorigen? */
export function shotAt(film: Pick<FilmScene, 'shots'>, t: number) {
  let index = 0
  for (let i = 1; i < film.shots.length; i++) if (t >= film.shots[i].at) index = i
  const { at, blend } = film.shots[index]
  return { index, blend: index === 0 || blend <= 0 ? 1 : Math.min(1, (t - at) / blend) }
}

/** Gibt Geometrien und Materialien einer Szene frei. Gemeinsam genutzte Teile sind mit `shared` markiert. */
export function disposeScene(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose()
    const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as Material[]
    for (const mat of mats) if (!mat.userData.shared) mat.dispose()
  })
}
