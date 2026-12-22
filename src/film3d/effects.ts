/** Sonne, Wellen, Blitze und Asteroidenfeld. */
import { AdditiveBlending, BackSide, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import type { Material, Object3D } from 'three'
import { createChunks, createSparks, rockGeometry, rockMaterial } from './particles'
import { breathe, rng } from './util'

const SUN = /* glsl */ `
varying vec2 vUv; uniform float uT, uFlare; uniform vec3 uTint;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 p = (vUv - .5) * 2.; float r = length(p), a = atan(p.y, p.x);
  const float R = .2;
  float rays = n(vec2(a * 5., r * 3. - uT * .22)) * .6 + n(vec2(a * 17. + 4., r * 7. - uT * .5)) * .4;
  // Naht des Winkels verdecken
  rays = mix(rays, .5, smoothstep(2.9, 3.14, abs(a)));
  float corona = exp(-(r - R) * mix(7.5, 4.2, uFlare)) * (.4 + rays * (.9 + uFlare * 1.2)) * step(R * .9, r);
  float disc = 1. - smoothstep(R - .006, R + .006, r);
  float grain = n(p * 34. + uT * .12) * .5 + n(p * 80. - uT * .2) * .5;
  vec3 c = mix(vec3(1., .42, .1), vec3(1., .82, .5), clamp(disc + corona * .5, 0., 1.)) * uTint;
  float fade = 1. - smoothstep(.5, 1., r);
  gl_FragColor = vec4(c * (disc * (3.4 + grain * 3.2) + corona * (1.3 + uFlare * 1.6) * fade), 1.);
}`

/** Sonne als Scheibe mit Korona, immer zur Kamera gedreht. `size` ist die Kantenlänge, die Scheibe selbst nimmt ein Fünftel ein. */
export function createSun(size: number, tint = '#ffffff') {
  const material = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * vec2(length(modelMatrix[0].xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: SUN, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: { value: 0 }, uFlare: { value: 0 }, uTint: { value: new Color(tint) } },
  })
  const mesh = new Mesh(new PlaneGeometry(size, size), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -8
  return { mesh, set(t: number, flare = 0) { material.uniforms.uT.value = t; material.uniforms.uFlare.value = flare } }
}

/** Dünne leuchtende Kugelschale, etwa Plasmafront oder Funkwelle. */
export function createShell(color: string, inside = false) {
  const material = new ShaderMaterial({
    vertexShader: 'varying vec3 vN, vV, vO; void main(){ vO = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 vN, vV, vO; uniform vec3 uColor; uniform float uGain, uT, uRough;
      float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ float d = clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.); float rim = pow(1. - d, 5.) * smoothstep(0., .06, d);
        float w = mix(1., n(vO * 9. + uT * .3) * n(vO * 23. - uT * .4) * 3., uRough); gl_FragColor = vec4(uColor * rim * w * uGain, 1.); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: inside ? BackSide : 0, uniforms: { uColor: { value: new Color(color) }, uGain: { value: 0 }, uT: { value: 0 }, uRough: { value: 0 } },
  })
  const mesh = new Mesh(new SphereGeometry(1, 96, 64), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return {
    mesh,
    set(radius: number, gain: number, t = 0, rough = 0) {
      mesh.visible = gain > 0.002 && radius > 0
      mesh.scale.setScalar(Math.max(0.001, radius))
      material.uniforms.uGain.value = gain
      material.uniforms.uT.value = t
      material.uniforms.uRough.value = rough
    },
  }
}

/** Blitze zwischen Punktpaaren. Jeder Blitz springt alle 60 Millisekunden um. */
export function createArcs(paths: { from: Vector3; to: Vector3 }[], color = '#a8dcff', steps = 11) {
  const wild = (seed: number) => { const x = Math.sin(seed * 127.1) * 43758.5453; return x - Math.floor(x) - 0.5 }
  let strength = 0
  const node = (k: number, i: number, tick: number, size: number, out: Vector3) => {
    const p = paths[k]
    out.copy(p.from).lerp(p.to, i / steps)
    const loose = Math.sin((i / steps) * Math.PI) * size
    return out.set(out.x + wild(k * 91 + i * 7.7 + tick) * loose, out.y + wild(k * 53 + i * 3.1 + tick * 1.7) * loose, out.z + wild(k * 29 + i * 5.3 + tick * 2.3) * loose)
  }
  const a = new Vector3()
  const b = new Vector3()
  const sparks = createSparks(paths.length * steps, color, (n, t, o) => {
    const k = Math.floor(n / steps)
    const i = n % steps
    const tick = Math.floor(t * 17)
    if (wild(k * 17 + tick * 3.7) + 0.5 > strength * 0.8) return false
    const size = paths[k].from.distanceTo(paths[k].to) * 0.34
    node(k, i, tick, size, a)
    node(k, i + 1, tick, size, b)
    o.ax = a.x; o.ay = a.y; o.az = a.z; o.bx = b.x; o.by = b.y; o.bz = b.z
    o.heat = 1
    o.width = 0.0035
    return true
  }, color)
  return { mesh: sparks.mesh, paths, update(t: number, aspect: number, power: number) { strength = power; sparks.mesh.visible = power > 0.01; if (power > 0.01) sparks.update(t, aspect) } }
}

/** Asteroidenfeld, das dem Schiff entgegenkommt (-x). `path` ist die Bahn des Schiffs: Kein Brocken trifft es. */
export async function createField(options: { count: number; speed: number; path?: (t: number, out: Vector3) => void; from?: number; big?: number; material?: Material; spread?: number; ahead?: number }) {
  const { count, speed, path, big = 0.12, spread = 200, ahead = 900, from = 0 } = options
  const rand = rng(1234)
  const seeds = Array.from({ length: count }, () => Array.from({ length: 8 }, rand))
  const material = options.material ?? rockMaterial('#6f665c')
  const group = new Group()
  const at = new Vector3()
  const parts: ReturnType<typeof createChunks>[] = []
  for (let g = 0; g < 3; g++) {
    const geo = rockGeometry(g + 11, 11)
    await breathe()
    const part = createChunks(Math.ceil(count / 3), geo, material, (i, t, o) => {
      const s = seeds[(i * 3 + g) % count]
      const v = speed * (0.75 + s[1] * 0.5)
      const x0 = 60 + s[0] * ahead
      o.x = x0 - (t - from) * v
      if (o.x < -520) return false
      o.size = s[6] < big ? 8 + s[4] * 13 : 0.7 + s[4] ** 3 * 6.5
      const angle = s[3] * Math.PI * 2
      const lane = 10 + s[2] ** 1.5 * spread
      o.y = Math.sin(angle) * lane
      o.z = Math.cos(angle) * lane
      if (path) {
        // Wo ist das Schiff, wenn dieser Brocken an ihm vorbeizieht? Dort Abstand halten.
        path(from + x0 / v, at)
        const dy = o.y - at.y
        const dz = o.z - at.z
        const d = Math.hypot(dy, dz) || 1
        const need = o.size * 1.35 + 13
        if (d < need) { o.y = at.y + (dy / d) * need; o.z = at.z + (dz / d) * need }
      }
      o.rx = s[5] * 6 + t * (s[4] - 0.5) * 1.6
      o.ry = s[1] * 6 + t * (s[2] - 0.5) * 1.4
      o.rz = s[0] * 6
      return true
    })
    part.mesh.castShadow = false
    parts.push(part)
    group.add(part.mesh as Object3D)
  }
  return { group, update(t: number) { parts.forEach((p) => p.update(t)) } }
}
