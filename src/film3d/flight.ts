/** Die ARES 1 im All: Schiff liegt waagerecht, Nase nach +x, Fensterseite zur Kamera (+z). Grundlage vieler Szenen. */
import { Group, Vector3 } from 'three'
import { createAres1 } from './ares1'
import { defaultLook, disposeScene } from './engine'
import { createStars } from './planets'
import { bakeSpace, createRig } from './stage'
import type { BuildContext } from './stage'

export async function createFlight(ctx: BuildContext, options: { sun?: Vector3; glow?: string; glowDir?: Vector3; fov?: number; stars?: number; dish?: boolean; shadow?: number } = {}) {
  const rig = createRig({ fov: options.fov ?? 36, shadow: options.shadow ?? 48 })
  const { scene, sun, fill } = rig
  const look = defaultLook()
  look.bloom = 0.5
  look.exposure = 1.05
  const sunDir = (options.sun ?? new Vector3(0.62, 0.42, 0.66)).clone().normalize()
  const env = bakeSpace(ctx.renderer, sunDir, { color: options.glow ?? '#b8603a', dir: options.glowDir ?? new Vector3(-0.7, -0.5, -0.6), size: 16, gain: 0.45 })
  scene.environment = env
  scene.environmentIntensity = 1.7
  sun.color.set('#fff2e2')
  sun.intensity = 1.5
  sun.position.copy(sunDir).multiplyScalar(180)
  fill.intensity = 0.55

  const stars = await createStars(options.stars ?? 0.9)
  const ares = await createAres1({ dish: options.dish })
  ares.group.position.y = -25
  const body = new Group()
  body.add(ares.group)
  body.rotation.y = -Math.PI / 2
  const lying = new Group()
  lying.add(body)
  lying.rotation.z = -Math.PI / 2
  const ship = new Group()
  ship.add(lying)
  scene.add(stars, ship)
  return {
    ...rig, look, sunDir, ares, ship, stars,
    /** Punkt auf der Hülle in Weltkoordinaten. */
    spot(y: number, a: number, lift: number, out = new Vector3()) {
      return out.copy(ares.at(y, a, lift)).applyMatrix4(ares.group.matrixWorld)
    },
    /** Sonne und Schatten dem Schiff nachführen. */
    follow() {
      sun.target.position.copy(ship.position)
      sun.position.copy(sunDir).multiplyScalar(180).add(ship.position)
      ship.updateMatrixWorld(true)
    },
    dispose() {
      disposeScene(scene)
      env.dispose()
    },
  }
}
