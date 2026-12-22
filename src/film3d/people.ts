/** Menschen: Crew im Raumanzug und Personal der Flugkontrolle. Blickrichtung ist -z, die Kamera steht meist dahinter. Maße in Metern. */
import { CanvasTexture, CapsuleGeometry, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'
import type { BufferGeometry, Material, Object3D, Texture } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { normalFromHeight } from './ares1'
import { rng } from './util'

let foldMap: Texture | null = null
/** Falten und Gewebe des Stoffs. */
function folds() {
  if (foldMap) return foldMap
  const N = 256
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#808080'
  g.fillRect(0, 0, N, N)
  const rand = rng(17)
  for (let i = 0; i < 90; i++) {
    const y = rand() * N
    const v = rand() > 0.5 ? 255 : 0
    g.strokeStyle = `rgba(${v},${v},${v},${0.05 + rand() * 0.12})`
    g.lineWidth = 3 + rand() * 10
    g.beginPath()
    g.moveTo(-10, y)
    g.bezierCurveTo(N * 0.3, y + (rand() - 0.5) * 60, N * 0.6, y + (rand() - 0.5) * 60, N + 10, y + (rand() - 0.5) * 30)
    g.stroke()
  }
  for (let i = 0; i < N; i += 3) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(i, 0, 1, N); g.fillRect(0, i, N, 1) }
  foldMap = new CanvasTexture(normalFromHeight(c, 2.4))
  foldMap.wrapS = foldMap.wrapT = RepeatWrapping
  foldMap.repeat.set(2, 2)
  return foldMap
}

export interface Limb { root: Group; joint: Group }
export interface Person { group: Group; upper: Group; head: Group; armL: Limb; armR: Limb; legL: Limb; legR: Limb }

/** `civil`: Hemd, Kopf und Headset statt Raumanzug. `accent` ist die Farbe der Sektion. */
export function createPerson({ accent, civil = false, skin = '#8a5f48', hair = '#1c1512' }: { accent: string; civil?: boolean; skin?: string; hair?: string }): Person {
  const cloth = new MeshStandardMaterial({ color: civil ? accent : '#a9aeb6', roughness: 0.82, metalness: 0, normalMap: folds(), normalScale: new Vector2(1.5, 1.5) })
  const trim = new MeshStandardMaterial({ color: accent, roughness: 0.6 })
  const dark = new MeshStandardMaterial({ color: '#23262b', roughness: 0.6, metalness: 0.2 })
  const steel = new MeshStandardMaterial({ color: '#9aa1a8', roughness: 0.35, metalness: 0.9 })
  const flesh = new MeshStandardMaterial({ color: skin, roughness: 0.55 })
  const add = (to: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    to.add(m)
    return m
  }
  const node = (to: Object3D, x: number, y: number, z: number) => {
    const g = new Group()
    g.position.set(x, y, z)
    to.add(g)
    return g
  }
  const k = civil ? 0.72 : 1
  const group = new Group()
  const upper = node(group, 0, 0.95, 0)
  // Rumpf aus zwei übereinander liegenden Körpern, breiter an den Schultern
  add(upper, new CapsuleGeometry(0.2 * (civil ? 0.86 : 1), 0.2, 8, 22), cloth, 0, 0.16, 0).scale.set(1, 1, 0.8)
  add(upper, new CapsuleGeometry(0.215 * (civil ? 0.88 : 1), 0.18, 8, 22).rotateZ(Math.PI / 2), cloth, 0, 0.42, 0).scale.set(civil ? 0.98 : 1.02, 0.95, 0.82)
  const head = node(upper, 0, civil ? 0.72 : 0.75, 0)
  if (civil) {
    add(upper, new CylinderGeometry(0.055, 0.065, 0.16, 16), flesh, 0, 0.62, 0.005)
    add(head, new SphereGeometry(0.105, 28, 22), flesh, 0, 0.03, -0.005).scale.set(0.88, 1.18, 1)
    add(head, new SphereGeometry(0.113, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.62), new MeshStandardMaterial({ color: hair, roughness: 0.75 }), 0, 0.045, 0.012).scale.set(0.9, 1.15, 1.02)
    add(head, new TorusGeometry(0.118, 0.009, 8, 32, Math.PI), dark, 0, 0.05, 0.005)
    for (const s of [-1, 1]) add(head, new CylinderGeometry(0.034, 0.034, 0.028, 18).rotateZ(Math.PI / 2), dark, s * 0.112, 0.035, 0.005)
    add(head, new CapsuleGeometry(0.005, 0.1, 4, 8).rotateX(1.2), dark, -0.105, -0.02, -0.055)
    add(upper, new TorusGeometry(0.075, 0.018, 8, 24).rotateX(Math.PI / 2), cloth, 0, 0.6, 0.004)
  } else {
    // Helm: Stoffhaube über der Schale, vergoldetes Visier, Lampen, Funkantenne
    const hood = new MeshStandardMaterial({ color: '#a7acb3', roughness: 0.88, normalMap: folds(), normalScale: new Vector2(0.55, 0.55) })
    add(head, new SphereGeometry(0.158, 40, 30), hood, 0, 0.02, 0).scale.set(0.95, 1.08, 1.06)
    add(head, new SphereGeometry(0.163, 40, 24, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.4), new MeshStandardMaterial({ color: '#c98f32', roughness: 0.08, metalness: 1, envMapIntensity: 1.6 }), 0, 0.025, -0.012)
    // Naht über den Scheitel und Farbstreifen der Sektion am Hinterkopf
    add(head, new TorusGeometry(0.163, 0.006, 6, 48).rotateY(Math.PI / 2), dark, 0, 0.022, 0).scale.set(1, 1.07, 1.05)
    add(head, new SphereGeometry(0.161, 32, 12, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.5, Math.PI * 0.075), trim, 0, 0.022, 0.001).scale.set(0.96, 1.08, 1.07)
    add(head, new TorusGeometry(0.128, 0.024, 10, 36).rotateX(Math.PI / 2), steel, 0, -0.12, 0)
    for (const s of [-1, 1]) {
      add(head, new RoundedBoxGeometry(0.035, 0.05, 0.085, 3, 0.012), dark, s * 0.155, 0.075, -0.03)
      add(head, new CylinderGeometry(0.013, 0.013, 0.012, 14).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#fff', emissive: '#dcecff', emissiveIntensity: 2.4 }), s * 0.155, 0.08, -0.075)
    }
    add(upper, new CylinderGeometry(0.004, 0.006, 0.3, 8), dark, 0.15, 0.72, 0.25)
    add(upper, new RoundedBoxGeometry(0.4, 0.56, 0.17, 4, 0.05), cloth, 0, 0.32, 0.235)
    add(upper, new RoundedBoxGeometry(0.28, 0.1, 0.02, 3, 0.01), trim, 0, 0.46, 0.323)
    add(upper, new RoundedBoxGeometry(0.3, 0.2, 0.025, 3, 0.01), dark, 0, 0.24, 0.32)
    for (const s of [-1, 1]) add(upper, new TorusGeometry(0.1, 0.017, 8, 24, Math.PI).rotateZ(-Math.PI / 2 * s).rotateY(s * 0.5), dark, s * 0.17, 0.42, 0.1)
    add(upper, new RoundedBoxGeometry(0.24, 0.15, 0.06, 3, 0.02), dark, 0, 0.36, -0.185)
    for (const s of [-1, 1]) add(upper, new TorusGeometry(0.11, 0.014, 8, 20, Math.PI * 0.9), steel, s * 0.12, 0.56, 0.24)
    add(upper, new RoundedBoxGeometry(0.44, 0.035, 0.19, 3, 0.012), dark, 0, 0.14, 0.232)
    for (const [x, y] of [[-0.09, 0.27], [0, 0.27], [0.09, 0.27]]) add(upper, new CylinderGeometry(0.02, 0.02, 0.014, 14).rotateX(Math.PI / 2), steel, x, y, 0.337)
  }
  add(upper, new TorusGeometry(0.185 * (civil ? 0.84 : 1), 0.022, 8, 32).rotateX(Math.PI / 2), dark, 0, 0.02, 0).scale.set(1, 1, 0.82)

  const arm = (s: number): Limb => {
    const root = node(upper, s * (civil ? 0.215 : 0.265), 0.46, 0)
    add(root, new SphereGeometry(0.095 * k, 18, 14), cloth)
    add(root, new CapsuleGeometry(0.078 * k, 0.2, 6, 16).translate(0, -0.14, 0), cloth)
    add(root, new CylinderGeometry(0.085 * k, 0.084 * k, 0.045, 20), trim, 0, -0.12, 0)
    const joint = node(root, 0, -0.29, 0)
    add(joint, new SphereGeometry(0.076 * k, 16, 12), cloth)
    add(joint, new CapsuleGeometry(0.066 * k, 0.17, 6, 16).translate(0, -0.12, 0), civil ? flesh : cloth)
    if (!civil) add(joint, new CylinderGeometry(0.07, 0.07, 0.035, 20), steel, 0, -0.225, 0)
    const hand = node(joint, 0, -0.29, 0)
    add(hand, new SphereGeometry(civil ? 0.043 : 0.068, 14, 12), civil ? flesh : dark).scale.set(0.8, 1.25, 0.9)
    add(hand, new CapsuleGeometry(civil ? 0.013 : 0.022, 0.05, 4, 8), civil ? flesh : dark, -s * 0.045, -0.01, -0.03).rotation.z = s * 0.7
    return { root, joint }
  }
  const leg = (s: number): Limb => {
    const root = node(group, s * 0.105, 0.92, 0)
    const pants = civil ? dark : cloth
    add(root, new CapsuleGeometry(0.1 * (civil ? 0.85 : 1), 0.3, 6, 18).translate(0, -0.18, 0), pants)
    const joint = node(root, 0, -0.42, 0)
    add(joint, new SphereGeometry(0.092 * (civil ? 0.8 : 1), 16, 12), pants)
    add(joint, new CapsuleGeometry(0.082 * (civil ? 0.8 : 1), 0.26, 6, 18).translate(0, -0.18, 0), pants)
    if (!civil) add(joint, new CylinderGeometry(0.092, 0.092, 0.04, 20), trim, 0, -0.1, 0)
    add(joint, new RoundedBoxGeometry(0.13, 0.12, 0.28, 4, 0.045), dark, 0, -0.43, -0.045)
    return { root, joint }
  }
  const person = { group, upper, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) }
  // Kleinteile werfen keinen sichtbaren Schatten, kosten aber je einen Zeichenaufruf
  group.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.geometry.computeBoundingSphere()
    if ((o.geometry.boundingSphere?.radius ?? 1) < 0.12) o.castShadow = false
  })
  return person
}

const axisX = new Vector3()
const axisY = new Vector3()
const axisZ = new Vector3()
const basis = new Matrix4()
/** Arm: `forward` 0 hängt, π/2 zeigt nach vorn, π nach oben. `out` spreizt ihn ab, `bend` beugt den Ellbogen. */
export function setArm(limb: Limb, side: -1 | 1, forward: number, out: number, bend: number) {
  axisY.set(-side * Math.sin(out), Math.cos(forward) * Math.cos(out), Math.sin(forward) * Math.cos(out))
  axisX.set(1, 0, 0).addScaledVector(axisY, -axisY.x).normalize()
  axisZ.crossVectors(axisX, axisY)
  limb.root.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ))
  limb.joint.rotation.x = bend
}
/** Bein: Oberschenkel nach vorn, Knie gebeugt. */
export function setLeg(limb: Limb, forward: number, knee: number) {
  limb.root.rotation.x = forward
  limb.joint.rotation.x = -knee
}

/** Sitzend, Hände auf dem Pult. */
export function sit(p: Person) {
  setLeg(p.legL, 1.45, 1.4)
  setLeg(p.legR, 1.45, 1.4)
  p.group.position.y = -0.42
  p.upper.rotation.x = -0.08
  setArm(p.armL, -1, 0.75, 0.12, 0.75)
  setArm(p.armR, 1, 0.8, 0.12, 0.7)
}

/** Kleine unwillkürliche Bewegungen, damit niemand wie eine Puppe wirkt. */
export function idle(p: Person, t: number, seed: number, amount = 1) {
  p.head.rotation.y = (Math.sin(t * 0.7 + seed * 2.1) * 0.22 + Math.sin(t * 0.31 + seed) * 0.2) * amount
  p.head.rotation.x = Math.sin(t * 0.53 + seed * 3.3) * 0.07 * amount
  p.upper.rotation.z = Math.sin(t * 0.43 + seed) * 0.022 * amount
  p.upper.rotation.y = Math.sin(t * 0.37 + seed * 1.7) * 0.06 * amount
}
