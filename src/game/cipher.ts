import type { CipherPlan, PieceKind } from './types'

/** Schlüssel 0 heißt: noch keiner eingestellt. */
export const MAX_KEY = 25

/** Zufallsfolge mit festem Startwert. Derselbe Schlüssel ergibt auf jedem Gerät dieselbe Folge. */
function seeded(seed: number) {
  let a = Math.imul(seed + 1, 0x9e3779b1)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Was ein Schlüssel tut: Er mischt die Formen und verschiebt die Größe. */
function keyEffect(key: number, count: number, sizes: number) {
  const next = seeded(key)
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return { order, shift: (key * 3) % sizes }
}

/**
 * Verschlüsselt den Bauplan so, dass jeder Schlüssel einen glaubwürdigen Plan ergibt:
 * dieselben 14 Formen, aber anders auf die Module verteilt und meist in anderer Größe.
 * Durchprobieren verrät deshalb nicht, welcher Schlüssel der richtige ist.
 */
export function encryptPlan(kinds: PieceKind[], size: number, key: number, sizes: number): CipherPlan {
  const { order, shift } = keyEffect(key, kinds.length, sizes)
  const mixed: PieceKind[] = []
  order.forEach((to, i) => (mixed[to] = kinds[i]))
  return { kinds: mixed, size: (size + shift) % sizes }
}

export function decryptPlan(plan: CipherPlan, key: number, sizes: number): CipherPlan {
  const { order, shift } = keyEffect(key, plan.kinds.length, sizes)
  return { kinds: order.map((from) => plan.kinds[from]), size: (plan.size - shift + sizes) % sizes }
}

/** Zeichensalat, solange kein Schlüssel eingestellt ist. Er enthält keinen Hinweis auf den Plan. */
export function scrambledLines(count: number) {
  const next = seeded(MAX_KEY + 1)
  const signs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: count }, () =>
    Array.from({ length: 8 }, () => Array.from({ length: 4 }, () => signs[Math.floor(next() * signs.length)]).join('')).join(' '))
}
