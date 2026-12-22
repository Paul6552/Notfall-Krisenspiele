/** Der Notkanal steht: Funkwellen laufen von der ARES 1 bis zur fernen Erde. */
import { AdditiveBlending, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Sprite, SpriteMaterial, Vector3 } from 'three'
import { glowTexture } from '../ares1'
import type { FilmScene } from '../engine'
import { createShell } from '../effects'
import { createFlight } from '../flight'
import { createEarth } from '../planets'
import type { BuildContext } from '../stage'
import { lens, lerp, move, ramp, sway } from '../util'

export async function createSignal(ctx: BuildContext): Promise<FilmScene> {
  const f = await createFlight(ctx, { fov: 36, dish: false, sun: new Vector3(-0.3, 0.5, 0.75), glow: '#3f78c8', stars: 1.2 })
  const { scene, camera, look, ares, ship, sunDir, fill, fire } = f
  const earth = await createEarth(150, sunDir)
  earth.group.position.set(-820, 170, -1250)
  scene.add(earth.group)
  // Ausgefahrene Notantenne
  const steel = new MeshStandardMaterial({ color: '#c9ced3', metalness: 0.9, roughness: 0.3 })
  const antenna = new Group()
  for (const [r, h, y] of [[0.09, 3, 1.5], [0.055, 2.6, 4.2], [0.03, 1.8, 6.3]]) { const m = new Mesh(new CylinderGeometry(r * 0.85, r, h, 12), steel); m.position.y = y; antenna.add(m) }
  for (const y of [3.6, 4.4, 5.2]) { const m = new Mesh(new CylinderGeometry(0.025, 0.025, 1.9 - (y - 3.6) * 0.5, 8).rotateZ(Math.PI / 2), steel); m.position.y = y; antenna.add(m) }
  antenna.position.copy(ares.at(31, 0.5))
  antenna.rotation.set(Math.PI / 2, 0, -Math.PI / 2 - 0.5, 'ZYX')
  antenna.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.cos(0.5), 0, Math.sin(0.5)))
  ares.group.add(antenna)
  const tip = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#5dffa0').multiplyScalar(2), blending: AdditiveBlending, depthWrite: false, transparent: true }))
  scene.add(tip)
  const waves = Array.from({ length: 5 }, () => { const w = createShell('#46f0a0'); scene.add(w.mesh); return w })
  const top = new Vector3()
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }, { at: 4, blend: 1.1 }],
    update(t, shot, aspect, live) {
      const grow = ramp(t, 0.2, 1.6)
      antenna.scale.set(1, 0.05 + grow * 0.95, 1)
      ship.position.y = Math.sin(live * 0.5) * 0.5
      ship.rotation.set(Math.sin(live * 0.3) * 0.02, 0, Math.sin(live * 0.4) * 0.012)
      ares.set(live, 0.5, 1)
      ares.glass.emissiveIntensity = 0.5 + ramp(t, 1.4, 2.4) * 1.3
      f.follow()
      antenna.localToWorld(top.set(0, 7.2, 0))
      const on = ramp(t, 1.5, 2)
      const beat = Math.max(0, Math.sin(live * 4.4))
      tip.position.copy(top)
      tip.scale.setScalar(on * (1.2 + beat * 2.6))
      fire.position.copy(top)
      fire.color.set('#5dffa0')
      fire.intensity = on * (30 + beat * 90)
      waves.forEach((w, i) => {
        const q = ((live * 0.36 + i / 5) % 1 + 1) % 1
        w.mesh.position.copy(top)
        w.set(1 + (shot ? q ** 1.5 * 560 : q * 34), on * (1 - q) * (shot ? 0.5 : 0.24), live, 0.45)
      })
      fill.intensity = 0.55
      if (shot === 0) {
        camera.fov = lens(38, aspect, 0.55)
        move(eye, t, -0.5, 5.2, [18, 9.5, 25], [15, 7, 28], 0)
        aim.set(5.5, 2.2, 5.5)
      } else {
        camera.fov = lens(38, aspect, 0.8)
        move(eye, t, 3.6, 11, [34, 4, 66], [46, 10, 88], 0)
        aim.set(lerp(-3, -14, ramp(t, 4, 10)), 6, -14)
      }
      sway(eye, live, 0.08)
      camera.lookAt(aim)
    },
    dispose: f.dispose,
  }
}
