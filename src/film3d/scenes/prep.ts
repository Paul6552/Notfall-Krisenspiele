/** Startvorbereitung: Betankung, Triebwerke, Suchscheinwerfer bei einbrechender Nacht. */
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3 } from 'three'
import { createAres1 } from '../ares1'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { PAD, createPad } from '../pad'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { lens, lerp, move, ramp, sway } from '../util'

/** Lichtkegel eines Suchscheinwerfers. */
export function beam(length: number, radius: number, color: string) {
  const mat = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vN, vV; uniform vec3 uColor; uniform float uGain; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float d = pow(clamp(1. - vUv.y, 0., 1.), 1.7); gl_FragColor = vec4(uColor * f * d * uGain, 1.); }',
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uColor: { value: new Color(color) }, uGain: { value: 0.5 } },
  })
  // Die Spitze sitzt im Ursprung, der Kegel zeigt nach +y
  const mesh = new Mesh(new CylinderGeometry(radius, radius * 0.05, length, 40, 1, true).translate(0, length / 2, 0), mat)
  mesh.renderOrder = 6
  mesh.frustumCulled = false
  return mesh
}

export async function createPrep(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 40, shadow: 75 })
  const look = defaultLook()
  look.warmth = 0.2
  const dusk = new Vector3(-0.93, 0.035, -0.36).normalize()
  const pad = await createPad(ctx, dusk, () => 1.7)
  const ares = await createAres1({ dish: false })
  ares.group.position.y = PAD
  ares.group.rotation.y = 0.42
  const beams = [[-58, -40], [-20, -62], [54, 48], [34, -58]].map(([x, z], i) => {
    const g = new Group()
    g.position.set(x, 1, z)
    g.add(beam(130, 9, i % 2 ? '#ffe2b8' : '#cfe2ff'))
    pad.group.add(g)
    return g
  })
  scene.add(pad.group, ares.group)
  scene.environment = pad.env
  scene.environmentIntensity = 0.6
  scene.fog = pad.fog
  pad.fog.color.set('#4a3a40')
  const up = new Vector3(0, 1, 0)
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 3.3, blend: 0.8 }, { at: 6.6, blend: 0.9 }],
    update(t, shot, aspect, live) {
      pad.sky.material.uniforms.uT.value = live
      pad.sky.material.uniforms.uAlt.value = 0.3
      pad.waves(live)
      pad.arms(0, 9)
      ares.set(live, 0, 0)
      sun.color.set('#ff8648')
      sun.intensity = 1.6
      sun.target.position.set(0, 30, 0)
      sun.position.copy(dusk).multiplyScalar(260).add(sun.target.position)
      fill.intensity = 0.5
      // Flutlicht von unten auf der Kameraseite
      fire.color.set('#e8eeff')
      fire.position.set(52, 26, -48)
      fire.intensity = 5200
      look.exposure = 1.1
      beams.forEach((b, i) => {
        aim.set(Math.sin(live * 0.33 + i * 1.7) * 9, 46 + Math.sin(live * 0.27 + i) * 16, Math.cos(live * 0.3 + i * 2.1) * 9).sub(b.position).normalize()
        b.quaternion.setFromUnitVectors(up, aim)
      })
      if (shot === 0) {
        // An den Tankleitungen entlang nach oben
        camera.fov = lens(42, aspect, 0.5)
        move(eye, t, -0.4, 4.2, [25, 24, -13], [21, 40, -17], 0)
        aim.set(0, lerp(34, 47, ramp(t, -0.5, 4.4)), 2)
        sway(eye, live, 0.05)
      } else if (shot === 1) {
        // Zu den Triebwerken unter dem Starttisch
        camera.fov = lens(46, aspect, 0.5)
        move(eye, t, 2.8, 7.6, [17, 3.2, -15], [13, 5.2, -7], 0)
        aim.set(0, lerp(17, 19, ramp(t, 3, 7)), 0)
        sway(eye, live, 0.05)
        fire.position.set(4, 5, -10)
        fire.intensity = 170
      } else {
        camera.fov = lens(34, aspect, 0.42)
        move(eye, t, 6, 11, [132, 9, -124], [118, 16, -118], 0)
        aim.set(0, lerp(38, 42, ramp(t, 6, 10)), 0)
        sway(eye, live, 0.12)
      }
      camera.lookAt(aim)
      pad.vapor.update(live, camera, ctx.quality().particles)
    },
    dispose() {
      disposeScene(scene)
      pad.dispose()
    },
  }
}
