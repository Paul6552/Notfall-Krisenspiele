/** Abspann: blaue Marsdämmerung, die ARES 1 steht, die Crew sieht in den Sonnenuntergang. */
import { AdditiveBlending, Color, Sprite, SpriteMaterial, Vector3 } from 'three'
import { createAres1, glowTexture } from '../ares1'
import { defaultLook, disposeScene } from '../engine'
import type { FilmScene } from '../engine'
import { LEG_HEIGHT, createFlag, createLegs, createMarsland, groundHeight } from '../marsland'
import { createPerson, idle, setArm } from '../people'
import { createRig } from '../stage'
import type { BuildContext } from '../stage'
import { clamp01, lens, lerp, move, ramp, sway } from '../util'
import { CREW, flagPicture, paint } from './landing'

export async function createCredits(ctx: BuildContext): Promise<FilmScene> {
  const { scene, camera, sun, fill, fire } = createRig({ fov: 40, shadow: 50, near: 0.2, far: 6000 })
  const look = defaultLook()
  const sunDir = new Vector3(0.34, 0.05, -1).normalize()
  const land = await createMarsland(ctx, sunDir, 0.82)
  scene.add(land.group)
  scene.environment = land.env
  scene.fog = land.fog
  const ares = await createAres1({ dish: false })
  const legs = createLegs()
  legs.deploy(1)
  ares.group.add(legs.group)
  ares.group.position.set(-15, LEG_HEIGHT - 0.3 + groundHeight(-15, 0), 0)
  ares.group.rotation.y = -1.1
  scene.add(ares.group)
  const flag = createFlag(flagPicture, paint)
  flag.group.position.set(-2.4, groundHeight(-2.4, 19) - 0.1, 19)
  scene.add(flag.group)
  const crew = CREW.map((accent, i) => {
    const p = createPerson({ accent })
    const x = -10.2 + i * 1.45 + (i % 2) * 0.2
    const z = 19.4 + ((i * 7) % 3) * 0.5
    p.group.position.set(x, groundHeight(x, z), z)
    p.group.rotation.y = -0.12 + ((i * 5) % 3) * 0.08
    scene.add(p.group)
    return { p, seed: i * 2.1, i }
  })
  // Die Erde als heller Abendstern
  const home = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#cfe4ff').multiplyScalar(2.4), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  home.position.set(620, 640, -2100)
  scene.add(home)
  const eye = camera.position
  const aim = new Vector3()
  return {
    scene, camera, look,
    shots: [{ at: 0, blend: 0 }],
    update(t, _shot, aspect, live) {
      ares.set(live, 0, 0)
      ares.glass.emissiveIntensity = 1.9
      sun.color.set('#a8c8ff')
      sun.intensity = 0.9
      sun.target.position.set(-6, 10, 6)
      sun.position.copy(sunDir).multiplyScalar(190).add(sun.target.position)
      fill.color.set('#a07a78')
      fill.intensity = 0.55
      fire.color.set('#ffcf90')
      fire.position.set(-9, 9, 13)
      fire.intensity = 130
      scene.environmentIntensity = 1
      look.exposure = 1.2
      look.bloom = 0.6
      home.scale.setScalar(46 + Math.sin(live * 2.3) * 5)
      flag.update(live)
      crew.forEach(({ p, seed, i }) => {
        idle(p, live, seed, 0.7)
        // Zwei legen den Arm umeinander, eine Person winkt zur Erde
        setArm(p.armL, -1, i === 3 ? 0.5 : 0.12, i === 3 ? 1.1 : 0.12, 0.2)
        const wave = i === 4 ? ramp(live, 5, 6) * (1 - ramp(live, 11, 12)) : 0
        setArm(p.armR, 1, i === 2 ? 0.5 : lerp(0.12, 2.7, wave), i === 2 ? 1.1 : 0.12 + wave * (0.25 + Math.sin(live * 5) * 0.25), 0.2)
      })
      camera.fov = lens(40, aspect, 0.42)
      move(eye, t, -3, 26, [-1.5, 1.9, 34], [3.5, 4.4, 48], 0)
      // Im Hochformat rückt das Schiff in die Mitte, sonst läge es außerhalb des Bilds
      const tall = clamp01((1.3 - aspect) / 0.7)
      aim.set(lerp(lerp(-1.5, 2.5, ramp(t, 0, 24)), -8, tall), lerp(8, 11.5, ramp(t, 0, 24)) + tall * 3, 0)
      sway(eye, live, 0.05)
      camera.lookAt(aim)
    },
    dispose() { disposeScene(scene); land.dispose() },
  }
}
