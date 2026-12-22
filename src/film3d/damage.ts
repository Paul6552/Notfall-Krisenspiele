/** Schäden an der Hülle. */
import { CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { hullRadius } from './ares1'
import { rng } from './util'

/** Aufgerissenes, glühendes Loch als Aufkleber. */
export function woundTexture() {
  const N = 256
  const paint = (glow: boolean) => {
    const c = document.createElement('canvas')
    c.width = c.height = N
    const g = c.getContext('2d')!
    const rand = rng(31)
    const blob = (r: number, rough: number) => {
      g.beginPath()
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2
        const q = r * (1 - rough / 2 + rand() * rough)
        g.lineTo(N / 2 + Math.cos(a) * q, N / 2 + Math.sin(a) * q)
      }
      g.closePath()
      g.fill()
    }
    if (glow) {
      g.fillStyle = '#000'
      g.fillRect(0, 0, N, N)
      g.shadowColor = '#ff6a1a'
      g.shadowBlur = 16
      g.fillStyle = '#ff7a24'
      blob(56, 0.36)
      g.shadowBlur = 0
      g.fillStyle = '#3a0c02'
      blob(43, 0.3)
    } else {
      const s = g.createRadialGradient(N / 2, N / 2, 34, N / 2, N / 2, N / 2)
      s.addColorStop(0, 'rgba(10,8,7,1)')
      s.addColorStop(0.35, 'rgba(18,14,12,.85)')
      s.addColorStop(1, 'rgba(24,20,18,0)')
      g.fillStyle = s
      g.fillRect(0, 0, N, N)
      g.strokeStyle = 'rgba(12,10,9,.6)'
      for (let i = 0; i < 34; i++) {
        const a = rand() * 6.3
        const r = 70 + rand() * 54
        g.lineWidth = 1 + rand() * 4
        g.beginPath()
        g.moveTo(N / 2 + Math.cos(a) * 44, N / 2 + Math.sin(a) * 44)
        g.lineTo(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r)
        g.stroke()
      }
    }
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return t
  }
  return { map: paint(false), emissiveMap: paint(true) }
}

/** Loch in der Hülle auf Höhe y und Winkel a, an die Rundung angelegt. */
export function createWound(holes: ReturnType<typeof woundTexture>, y: number, a: number, size: number) {
  const geo = new PlaneGeometry(size, size, 12, 12)
  const p = geo.getAttribute('position')
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k)
    const v = p.getY(k)
    const r = hullRadius(y + v) + 0.05
    const w = a - u / r
    p.setXYZ(k, Math.cos(w) * r, y + v, Math.sin(w) * r)
  }
  geo.computeVertexNormals()
  const mat = new MeshStandardMaterial({ ...holes, emissive: '#ffffff', emissiveIntensity: 0, transparent: true, depthWrite: false, roughness: 0.9, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 })
  const mesh = new Mesh(geo, mat)
  mesh.renderOrder = 1
  return { mesh, mat }
}
