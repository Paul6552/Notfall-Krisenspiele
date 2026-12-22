/** Kleine Rechenhilfen für die Filme. Alles hängt nur von der Filmzeit ab, nie vom vorigen Bild. */
import { Vector3 } from 'three'

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
/** Weicher Verlauf von 0 auf 1 zwischen a und b. */
export const ramp = (t: number, a: number, b: number) => {
  const p = clamp01((t - a) / (b - a))
  return p * p * (3 - 2 * p)
}
/** Kurzer Impuls, der bei `at` einsetzt und abklingt. */
export const pulse = (t: number, at: number, decay = 6) => (t < at ? 0 : Math.exp(-(t - at) * decay))

/** Zufall mit festem Startwert: Alle Geräte sehen denselben Film. */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** Gibt dem Browser kurz die Kontrolle zurück, damit das Spiel beim Vorbereiten eines Films bedienbar bleibt. */
export const breathe = () => new Promise<void>((done) => setTimeout(done, 12))

type Key = readonly [time: number, value: number]
/** Wert aus Schlüsselbildern, dazwischen weich überblendet. */
export function keys(t: number, list: readonly Key[]) {
  if (t <= list[0][0]) return list[0][1]
  for (let i = 1; i < list.length; i++) {
    if (t < list[i][0]) return lerp(list[i - 1][1], list[i][1], ramp(t, list[i - 1][0], list[i][0]))
  }
  return list[list.length - 1][1]
}

/**
 * Bildwinkel für schmale Bildschirme: `keep` sagt, welcher Anteil der Breite eines Querformatbilds mindestens
 * zu sehen bleibt. Im Querformat gilt der gewünschte Winkel unverändert.
 */
export function lens(fov: number, aspect: number, keep: number) {
  const half = Math.tan((fov * Math.PI) / 360)
  return Math.min(96, (Math.atan(Math.max(half, (half * 1.6 * keep) / aspect)) * 360) / Math.PI)
}

export type V3 = readonly [number, number, number]
const a3 = new Vector3()
/** Fahrt von a nach b zwischen zwei Zeiten. `ease` 0 fährt gleichmäßig, 1 beschleunigt und bremst weich. */
export function move(out: Vector3, t: number, t0: number, t1: number, a: V3, b: V3, ease = 1) {
  const linear = clamp01((t - t0) / (t1 - t0))
  const p = lerp(linear, ramp(t, t0, t1), ease)
  return out.set(...a).lerp(a3.set(...b), p)
}

/** Ruhige Handkamera aus überlagerten Schwingungen. */
export function sway(out: Vector3, t: number, amount: number) {
  out.x += (Math.sin(t * 0.7) + 0.5 * Math.sin(t * 1.9 + 1)) * amount
  out.y += (Math.sin(t * 0.9 + 2) + 0.5 * Math.sin(t * 2.3)) * amount * 0.7
  out.z += Math.sin(t * 0.6 + 4) * amount * 0.6
  return out
}

/** Erschütterung: schnelles Zittern mit gegebener Stärke. */
export function shake(out: Vector3, t: number, amount: number) {
  if (amount < 1e-4) return out
  out.x += (Math.sin(t * 61) + Math.sin(t * 37 + 1.7)) * amount * 0.5
  out.y += (Math.sin(t * 53 + 0.6) + Math.sin(t * 71 + 2.1)) * amount * 0.5
  out.z += Math.sin(t * 47 + 3) * amount * 0.4
  return out
}
