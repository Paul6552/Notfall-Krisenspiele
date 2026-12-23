import { describe, expect, it } from 'vitest'
import {
  DEVICES, E2_IMPACT_HULL, E3_MAP, E3_MAX_ENERGY, E3_STORM_SECTORS, E3_SENSORS, E3_THRESHOLD, LANDING_CODE, MODULES, PIECE_SPECS, PLAN_MODULES, PLAN_SIZES, PLATE, planLines, PLAY_PHASES, PHASE_INFO, TOTAL_MINUTES, TRUE_SIZE,
} from '../src/game/content/flugZumMars'
import { cutsceneFor, upcomingScene } from '../src/game/content/cutscenes'
import { decryptPlan, encryptPlan, MAX_KEY, scrambledLines } from '../src/game/cipher'
import { isEmojiOnly } from '../src/game/emoji'
import { CM_PER_UNIT, cornerOrder, fitsPiece, FRAME_H, FRAME_W, measure, piecePolygon, polygonArea, shieldCoverage } from '../src/game/geometry'
import { project } from '../src/game/projection'
import { advanceWarnings, canStart, stormReportCorrect, createGame, joinTeam, makeGameCode, pauseAfterHostReturn, reduce, setHostTeam, tick, totalKw, upgradeGame } from '../src/game/reducer'
import { awaitingReply, lineCut, modulesInText, oxygenOut, restartLeft, sendWait, shieldGap } from '../src/game/status'
import { ALL, GM, RuleError, ROLE_IDS } from '../src/game/types'
import type { Action, GameState, PieceKind, Placement } from '../src/game/types'
import type { Pt } from '../src/game/geometry'
import { drawPiece, solveShield } from './solveShield'

function setup(teams: number, cutscenes = false) {
  let s = createGame({ code: 'ARES-TEST01', teamCount: teams, now: 0, settings: { cutscenes } })
  for (let i = 0; i < teams; i++) s = joinTeam(s, { name: `Org ${i}` }).state
  s = reduce(s, { type: 'autoAssign' }, GM, 0)
  return s
}
const owner = (s: GameState, r: keyof GameState['roleOwner']) => s.roleOwner[r]!
const toPhase = (s: GameState, phase: GameState['phase']): GameState => {
  let t = 1
  while (s.phase !== phase) s = reduce(s, { type: 'advance' }, GM, t++)
  return { ...s, failure: null }
}

describe('Rechenwerte aus der Excel', () => {
  it('Geräte ergeben 410 kW', () => expect(DEVICES.reduce((a, d) => a + d.kw, 0)).toBe(410))
  it('Gesamtdauer ist 245 Minuten', () => {
    expect(TOTAL_MINUTES).toBe(245)
    expect(PLAY_PHASES.map((p) => PHASE_INFO[p].minutes)).toEqual([10, 30, 30, 60, 10, 20, 10, 45, 30])
  })
  it('Lande-Code hat 12 Ziffern', () => expect(LANDING_CODE).toMatch(/^\d{12}$/))
  it('14 Teile ergeben zusammen 288 cm²', () => {
    const area = MODULES.reduce((a, m) => a + polygonArea(piecePolygon(m.kind, { x: 0, y: 0, rot: 0, flip: false })) * CM_PER_UNIT ** 2, 0)
    expect(area).toBe(288)
    expect(FRAME_W * FRAME_H * CM_PER_UNIT ** 2).toBe(288)
  })
  it('Maße der Teile passen zur Geometrie', () => {
    for (const kind of Object.keys(PIECE_SPECS) as PieceKind[]) {
      const pts = piecePolygon(kind, { x: 0, y: 0, rot: 0, flip: false })
      const sides = pts.map(([x, y], i) => Math.hypot(x - pts[(i + 1) % pts.length][0], y - pts[(i + 1) % pts.length][1]) * CM_PER_UNIT)
      for (const d of PIECE_SPECS[kind].dims.filter((v) => v !== 45)) expect(sides.some((l) => Math.abs(l - d) < 0.05)).toBe(true)
    }
  })
  it('Sturmsektoren passen zu den Sensorwerten', () => {
    const hot = E3_SENSORS.filter((r) => r.values.reduce((a, b) => a + b, 0) / r.values.length > E3_THRESHOLD).map((r) => r.sector)
    expect(hot).toEqual(E3_STORM_SECTORS)
  })
})

describe('Trümmerfeld', () => {
  const start = () => {
    const y0 = E3_MAP.findIndex((r) => r.includes('S'))
    return [E3_MAP[y0].indexOf('S'), y0]
  }
  /** Kürzester Weg, der die Felder in `avoid` meidet. */
  const path = (avoid: string[] = ['#', ...E3_STORM_SECTORS]) => {
    const s0 = start()
    const seen = new Map<string, number[][]>([[s0.join(), []]])
    const queue = [s0]
    while (queue.length) {
      const [x, y] = queue.shift()!
      const cur = seen.get(`${x},${y}`)!
      if (E3_MAP[y][x] === 'G') return cur
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = E3_MAP[y + dy]?.[x + dx]
        if (!c || avoid.includes(c) || seen.has(`${x + dx},${y + dy}`)) continue
        seen.set(`${x + dx},${y + dy}`, [...cur, [dx, dy]])
        queue.push([x + dx, y + dy])
      }
    }
    return null
  }
  /** Fasst gleiche Richtungen zu Schüben zusammen: [dx, dy, Felder]. */
  const bursts = (moves: number[][]) => {
    const out: number[][] = []
    for (const [dx, dy] of moves) {
      const last = out[out.length - 1]
      if (last && last[0] === dx && last[1] === dy) last[2]++
      else out.push([dx, dy, 1])
    }
    return out
  }
  const charge = (s: GameState, n: number) => {
    for (const amount of [5, 3, 1]) {
      while (n >= amount) {
        s = reduce(s, { type: 'e3Energy', amount }, owner(s, 'S4'), 5)
        n -= amount
      }
    }
    return s
  }
  it('hat einen sicheren Weg innerhalb der Energiereserve', () => {
    const p = path()
    expect(p).not.toBeNull()
    expect(p!.length).toBeLessThanOrEqual(E3_MAX_ENERGY)
    expect(p!.length).toBeGreaterThan(path(['#'])!.length) // Der kürzeste Weg führt durch den Sturm.
    expect(E3_MAP.every((r) => r.length === E3_MAP[0].length)).toBe(true)
  })
  it('wer alle Sektoren meidet, kommt nicht durch', () => {
    expect(path(['#', 'A', 'B', 'C', 'D', 'E', 'F'])).toBeNull()
  })
  it('lässt sich mit Schüben von Versorgung abfliegen, ohne Treffer', () => {
    let s = toPhase(setup(6), 'e3')
    for (const [dx, dy, n] of bursts(path()!)) {
      s = charge(s, n)
      expect(s.e3.energy).toBe(n)
      s = reduce(s, { type: 'e3Move', dx, dy }, owner(s, 'S3'), 5)
      expect(s.e3.energy).toBe(0)
    }
    expect(s.e3.arrived).toBe(true)
    expect(s.e3.collisions).toBe(0)
    expect(s.e3.stormHits).toBe(0)
  })
  it('ein Klick fliegt so viele Felder, wie Schub geladen ist', () => {
    let s = toPhase(setup(6), 'e3')
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    const from = s.e3.pos
    s = reduce(s, { type: 'e3Move', dx: 0, dy: -1 }, owner(s, 'S3'), 5)
    expect(s.e3.pos).toEqual({ x: from.x, y: from.y - 2 })
    expect(s.e3.energyUsed).toBe(2)
  })
  it('lehnt Schübe ab, die aus dem Feld führen, ohne Energie zu verbrauchen', () => {
    let s = toPhase(setup(6), 'e3')
    s = reduce(s, { type: 'e3Energy', amount: 5 }, owner(s, 'S4'), 5)
    expect(() => reduce(s, { type: 'e3Move', dx: -1, dy: 0 }, owner(s, 'S3'), 5)).toThrow(/hinaus/)
    expect(s.e3.energy).toBe(5)
  })
  it('Asteroid: Treffer und Alarm für alle', () => {
    let s = toPhase(setup(6), 'e3')
    // Von S (0,3) zwei nach oben auf (0,1), dann rechts in den Asteroiden (1,1).
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    s = reduce(s, { type: 'e3Move', dx: 0, dy: -1 }, owner(s, 'S3'), 5)
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    const hull = s.ship.hull
    s = reduce(s, { type: 'e3Move', dx: 1, dy: 0 }, owner(s, 'S3'), 7000)
    expect(s.e3.collisions).toBe(1)
    expect(s.ship.hull).toBe(hull - 5)
    expect(project(s, owner(s, 'S5')).e3.lastHit).toEqual({ at: 7000, kind: 'rock' })
  })
  it('Sturm: Das Schiff bleibt im ersten Sturmfeld stehen, Moral sinkt sofort', () => {
    let s = toPhase(setup(6), 'e3')
    // Mitten durch Sektor B: S (0,3) → (0,4) und dann nach rechts bis (6,4) im Sturm.
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    s = reduce(s, { type: 'e3Move', dx: 0, dy: 1 }, owner(s, 'S3'), 5)
    for (const amount of [5, 5]) s = reduce(s, { type: 'e3Energy', amount }, owner(s, 'S4'), 5)
    const morale = s.ship.morale
    s = reduce(s, { type: 'e3Move', dx: 1, dy: 0 }, owner(s, 'S3'), 9000)
    expect(s.e3.pos).toEqual({ x: 6, y: 4 })
    expect(s.e3.stormHits).toBe(1)
    expect(s.e3.energy).toBe(0)
    expect(s.ship.morale).toBe(morale - 3)
    expect(s.e3.lastHit).toEqual({ at: 9000, kind: 'storm' })
  })
  it('zu viel Schub ist keine Sackgasse: Versorgung kann ihn ablassen, die Energie bleibt in der Reserve', () => {
    let s = toPhase(setup(6), 'e3')
    for (const amount of [5, 5, 5]) s = reduce(s, { type: 'e3Energy', amount }, owner(s, 'S4'), 5)
    // Mit 15 Feldern Schub führt jede Richtung hinaus.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(() => reduce(s, { type: 'e3Move', dx, dy }, owner(s, 'S3'), 5)).toThrow(/hinaus/)
    expect(() => reduce(s, { type: 'e3Vent' }, owner(s, 'S3'), 5)).toThrow(/nur Versorgung/)
    s = reduce(s, { type: 'e3Vent' }, owner(s, 'S4'), 5)
    expect(s.e3.energy).toBe(0)
    expect(s.e3.energyUsed).toBe(0)
    expect(() => reduce(s, { type: 'e3Vent' }, owner(s, 'S4'), 5)).toThrow(/kein Schub/i)
    s = reduce(s, { type: 'e3Energy', amount: 1 }, owner(s, 'S4'), 5)
    s = reduce(s, { type: 'e3Move', dx: 0, dy: -1 }, owner(s, 'S3'), 5)
    expect(s.e3.trail).toHaveLength(1)
  })
  it('verlangt Energie für jede Bewegung', () => {
    const s = toPhase(setup(6), 'e3')
    expect(() => reduce(s, { type: 'e3Move', dx: 1, dy: 0 }, owner(s, 'S3'), 5)).toThrow(/Energie/)
  })
})

describe('Hitzeschild', () => {
  it('ist mit den 14 Teilen lösbar und wird erkannt', () => {
    const solution = solveShield()
    expect(solution).not.toBeNull()
    let s = toPhase(setup(6), 'e2')
    for (const m of MODULES) s = reduce(s, { type: 'e2Build', module: m.id, points: drawPiece(m.kind) }, owner(s, m.owner), 5)
    for (const m of MODULES) s = reduce(s, { type: 'e2Place', module: m.id, placement: solution![m.id] }, owner(s, 'S1'), 6)
    expect(s.e2.repaired).toBe(true)
  })
  it('lehnt falsche Maße beim Einbau ab', () => {
    let s = toPhase(setup(6), 'e2')
    const m = MODULES[0]
    s = reduce(s, { type: 'e2Build', module: m.id, points: [[0, 0], [11, 0], [5.5, 6.5]] }, owner(s, m.owner), 5)
    const placement: Placement = { x: 0, y: 0, rot: 0, flip: false }
    expect(() => reduce(s, { type: 'e2Place', module: m.id, placement }, owner(s, 'S1'), 6)).toThrow(/Maße/)
  })
  it('erkennt Überlappung', () => {
    const p = { x: 0, y: 0, rot: 0, flip: false }
    expect(shieldCoverage([piecePolygon('L', p), piecePolygon('L', p)]).overlaps).toBeGreaterThan(0)
  })
  it('Der Bauplan nennt genau die Maße, die beim Bauen geprüft werden', () => {
    expect(PLAN_MODULES.map((m) => m.no)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
    planLines().forEach((line, i) => {
      const { label, dims } = PIECE_SPECS[PLAN_MODULES[i].kind]
      expect(line).toContain(`MODUL ${String(i + 1).padStart(2, '0')} ${label.toUpperCase()} `)
      expect(line).not.toMatch(/S[234]-/) // Der Plan verrät nicht, wer das Teil baut.
      expect([...line.slice(8).matchAll(/\d+(,\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))).toEqual(dims)
    })
  })
  it('Nur der richtige Code ergibt den Bauplan, jeder andere einen glaubwürdigen Täuschplan', () => {
    const kinds = PLAN_MODULES.map((m) => m.kind)
    const real = planLines()
    const form = /^MODUL \d\d (GROSSES DREIECK|MITTLERES DREIECK|KLEINES DREIECK) BASIS [\d,]+ CM SCHENKEL [\d,]+ CM$|^MODUL \d\d QUADRAT SEITE [\d,]+ CM$|^MODUL \d\d PARALLELOGRAMM GRUNDSEITE [\d,]+ CM SEITE [\d,]+ CM WINKEL 45 GRAD$/
    for (let key = 1; key <= MAX_KEY; key++) {
      const cipher = encryptPlan(kinds, TRUE_SIZE, key, PLAN_SIZES.length)
      const open = (k: number) => { const p = decryptPlan(cipher, k, PLAN_SIZES.length); return planLines(p.kinds, p.size) }
      expect(open(key)).toEqual(real)
      for (let k = 1; k <= MAX_KEY; k++) {
        const lines = open(k)
        for (const l of lines) expect(l).toMatch(form)
        if (k !== key) expect(lines.filter((l, i) => l !== real[i]).length).toBeGreaterThanOrEqual(5)
      }
    }
    expect(scrambledLines(14).join()).not.toMatch(/DREIECK|QUADRAT/)
  })
})

describe('Schneidetisch', () => {
  const kinds = Object.keys(PIECE_SPECS) as PieceKind[]
  /** So zeichnet jemand, der nur die genannten Maße kennt: Basis waagrecht, Ecken auf 2,5 mm gerundet. */
  const fromDims = (kind: PieceKind): Pt[] => {
    const [a, b] = PIECE_SPECS[kind].dims
    const r = (v: number) => Math.round(v * 4) / 4
    if (kind === 'Q') return [[0, 0], [a, 0], [a, a], [0, a]]
    if (kind === 'P') return [[0, 0], [a, 0], [r(a + b * Math.SQRT1_2), r(b * Math.SQRT1_2)], [r(b * Math.SQRT1_2), r(b * Math.SQRT1_2)]]
    return [[0, 0], [a, 0], [r(a / 2), r(Math.sqrt(b * b - (a * a) / 4))]]
  }
  it('Jedes Teil lässt sich allein aus den Maßen des Bauplans zeichnen', () => {
    for (const k of kinds) expect(fitsPiece(k, fromDims(k)), k).toBe(true)
  })
  it('Lage, Drehung, Spiegelung und Reihenfolge der Ecken sind egal', () => {
    for (const k of kinds) {
      const p = drawPiece(k)
      expect(fitsPiece(k, [...p].reverse())).toBe(true)
      expect(fitsPiece(k, [p[1], p[0], ...p.slice(2)])).toBe(true) // über Kreuz gesetzt
      expect(fitsPiece(k, p.map(([x, y]): Pt => [y, x]))).toBe(true)
      const [c, s] = [Math.cos(0.4), Math.sin(0.4)]
      expect(fitsPiece(k, p.map(([x, y]): Pt => [x * c - y * s + 5, x * s + y * c]))).toBe(true)
    }
  })
  it('Falsche Form oder Größe passt nicht, auch nicht um einen Rasterschritt', () => {
    for (const k of kinds) for (const other of kinds) if (k !== other) expect(fitsPiece(k, drawPiece(other)), `${k}/${other}`).toBe(false)
    for (const k of kinds) expect(fitsPiece(k, drawPiece(k).map(([x, y], i): Pt => (i ? [x, y] : [x - 0.25, y])))).toBe(false)
    // Raute mit richtigen Seiten, aber falschem Winkel
    expect(fitsPiece('Q', [[0, 0], [4.25, 0], [5.72, 3.99], [1.47, 3.99]])).toBe(false)
  })
  it('Seiten und Winkel der Anzeige stimmen', () => {
    const p = drawPiece('P')
    const { sides, angles } = measure(cornerOrder(p).map((i) => p[i]))
    expect(sides.map((v) => v.toFixed(2)).sort()).toEqual(['4.24', '4.24', '6.00', '6.00'])
    expect(angles.map(Math.round).sort((a, b) => a - b)).toEqual([45, 45, 135, 135])
  })
  it('Auch das größte Teil aus einem Täuschplan passt auf die Platte', () => {
    const big = Math.max(...PLAN_SIZES)
    expect(PLATE.w).toBeGreaterThanOrEqual(big)
    expect(PLATE.h).toBeGreaterThanOrEqual(big / 2)
  })
  it('nimmt nur 3 oder 4 Ecken auf der Platte an, ein falsches Teil fliegt aus dem Rahmen', () => {
    let s = toPhase(setup(6), 'e2')
    const m = MODULES[0]
    const build = (points: unknown) => reduce(s, { type: 'e2Build', module: m.id, points: points as Pt[] }, owner(s, m.owner), 5)
    for (const bad of [undefined, [], [[0, 0], [1, 1]], [[0, 0], [1, 1], [99, 1]], [[0, 0], [1, 1], [Number.NaN, 1]]]) expect(() => build(bad)).toThrow(RuleError)
    s = build(drawPiece(m.kind))
    s = reduce(s, { type: 'e2Place', module: m.id, placement: { x: 0, y: 0, rot: 0, flip: false } }, owner(s, 'S1'), 6)
    s = build([[0, 0], [5, 0], [5, 5]])
    expect(s.e2.built[m.id].ok).toBe(false)
    expect(s.e2.placed[m.id]).toBeUndefined()
  })
})

describe('Zerstörte Leitung in Ereignis 2', () => {
  const say = (s: GameState, from: string, to: string) => reduce(s, { type: 'chat', to, text: 'Modul 07' }, from, 5)
  it('Maschinenraum erreicht die Werkstätten nur über das Kommunikationsdeck', () => {
    const s = toPhase(setup(7), 'e2')
    const s6 = owner(s, 'S6')
    for (const r of ['S2', 'S3', 'S4'] as const) {
      expect(() => say(s, s6, owner(s, r))).toThrow(/Kommunikationsdeck/)
      expect(() => say(s, owner(s, r), s6)).toThrow(/Kommunikationsdeck/)
      expect(say(s, owner(s, 'S5'), owner(s, r)).chat).toHaveLength(1)
      expect(say(s, owner(s, r), ALL).chat).toHaveLength(1)
    }
    expect(() => say(s, s6, ALL)).toThrow(/Kommunikationsdeck/)
    for (const to of [owner(s, 'S5'), owner(s, 'LS'), owner(s, 'S1'), GM]) expect(say(s, s6, to).chat).toHaveLength(1)
  })
  it('gilt nur, bis das Hitzeschild sitzt, und nur in Ereignis 2', () => {
    const s = toPhase(setup(7), 'e2')
    const [from, to] = [owner(s, 'S6'), owner(s, 'S3')]
    expect(lineCut(s, from, to)).toBe(true)
    expect(lineCut({ ...s, e2: { ...s.e2, repaired: true } }, from, to)).toBe(false)
    expect(lineCut({ ...s, phase: 'e1' }, from, to)).toBe(false)
  })
  it.each([2, 3, 4, 5, 6, 7])('mit %i Teams kommt jedes Team an alle Informationen', (n) => {
    const s = toPhase(setup(n), 'e2')
    const s5 = owner(s, 'S5')
    expect(s5).not.toBe(owner(s, 'S6'))
    expect(lineCut(s, owner(s, 'S6'), s5)).toBe(false)
    for (const r of ['S2', 'S3', 'S4'] as const) expect(lineCut(s, s5, owner(s, r))).toBe(false)
  })
  it('Nur das Kommunikationsdeck bekommt die Verteilerliste', () => {
    const s = toPhase(setup(7), 'e2')
    const list = project(s, owner(s, 'S5')).docs.e2Routing!
    expect(list).toHaveLength(14)
    expect(list[0]).toEqual({ no: 'Modul 01', owner: 'S3', bench: '3', id: 'S3-3' })
    for (const r of ['LS', 'S1', 'S2', 'S3', 'S4', 'S6'] as const) expect(project(s, owner(s, r)).docs.e2Routing).toBeUndefined()
  })
})

describe('Ein Modul pro Funkspruch in Ereignis 2', () => {
  const start = (n = 7) => { const s = toPhase(setup(n), 'e2'); return reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 100) }
  const say = (s: GameState, from: string, to: string, text: string, at = 200) => reduce(s, { type: 'chat', to, text }, from, at)
  const lines = planLines()

  it('jede Zeile des Plans ist ein Modul, zwei Zeilen und der ganze Plan sind mehrere', () => {
    for (const l of lines) expect(modulesInText(l), l).toBe(1)
    for (let i = 1; i < lines.length; i++) expect(modulesInText(`${lines[i - 1]} ${lines[i]}`)).toBe(2)
    expect(modulesInText(lines.join(' '))).toBe(2)
  })
  it.each([
    ['Modul 07: großes Dreieck, Basis 12 cm, Schenkel 8,5 cm', 1], ['Modul 07, 12 und 8,5', 1], ['Modul 1 Parallelogramm 6 x 4,25, 45 Grad', 1], ['Nr. 3 Quadrat 4,25', 1],
    ['Modul 3 und 10: Quadrat 4,25', 2], ['Modul 3, 10 und 12 Quadrat', 2], ['7 L 12/8,5, 12 L 12/8,5', 2], ['7 Dreieck groß, 3 Quadrat', 2],
    ['Modul 07 angekommen?', 0], ['Habt ihr Modul 3 und 10 bekommen?', 0], ['Schlüssel 14?', 0], ['Verstanden, das Dreieck ist fertig', 0], ['Wie viele Module fehlen noch?', 0],
  ] as const)('„%s“ zählt als %i', (text, count) => expect(modulesInText(text)).toBe(count))

  it('Maschinenraum bekommt den ganzen Plan nirgends durch, auch nicht über die Brücke', () => {
    const s = start()
    for (const r of ['S5', 'LS', 'S1'] as const) expect(() => say(s, owner(s, 'S6'), owner(s, r), lines.join(' '))).toThrow(/nur ein Modul/)
  })
  it('das nächste Modul geht erst nach einer Antwort des Empfängers oder der Spielleitung hinaus', () => {
    let s = start()
    const [s6, s5] = [owner(s, 'S6'), owner(s, 'S5')]
    s = say(s, s6, s5, lines[0])
    expect(awaitingReply(s, s6, s5)).toBe(true)
    // Beide Seiten sehen denselben Stand, obwohl jede nur ihre eigenen Nachrichten bekommt.
    expect(awaitingReply(project(s, s6), s6, s5)).toBe(true)
    expect(awaitingReply(project(s, s5), s6, s5)).toBe(true)
    expect(() => say(s, s6, s5, lines[1])).toThrow(/Antwort von/)
    expect(say(s, s6, s5, 'Seid ihr da?').chat).toHaveLength(2)
    // Eine Nachricht an jemand anderen ist keine Antwort.
    expect(() => say(say(s, s5, owner(s, 'S4'), lines[0]), s6, s5, lines[1])).toThrow(/Antwort von/)
    for (const [from, to] of [[s5, s6], [s5, ALL], [GM, s6]]) {
      const answered = say(s, from, to, 'Verstanden')
      expect(awaitingReply(answered, s6, s5)).toBe(false)
      expect(say(answered, s6, s5, lines[1]).chat).toHaveLength(3)
    }
  })
  it('gilt nur für Maschinenraum und nur, bis das Hitzeschild sitzt', () => {
    const s = start()
    const both = lines.slice(0, 2).join(' ')
    expect(say(s, owner(s, 'S5'), owner(s, 'S4'), both).chat).toHaveLength(1)
    expect(say(s, GM, owner(s, 'S5'), both).chat).toHaveLength(1)
    expect(say(s, owner(s, 'S6'), GM, both).chat).toHaveLength(1)
    expect(say({ ...s, e2: { ...s.e2, repaired: true } }, owner(s, 'S6'), owner(s, 'S5'), both).chat).toHaveLength(1)
  })
  it('Zahlen aus Ereignis 1 blockieren das erste Modul nicht', () => {
    let s = toPhase(setup(7), 'e1')
    const [s6, ls] = [owner(s, 'S6'), owner(s, 'LS')]
    s = say(s, s6, ls, 'Tank 3,6 bis 4,0 mm', 50)
    s = reduce(reduce(s, { type: 'advance' }, GM, 90), { type: 'e2SendPlan' }, ls, 100)
    expect(say(s, s6, ls, lines[0]).chat).toHaveLength(2)
  })
  it.each([2, 3, 4, 5, 6, 7])('mit %i Teams gehen alle 14 Module nacheinander durch', (n) => {
    let s = start(n)
    for (const l of lines) {
      s = say(s, owner(s, 'S6'), owner(s, 'S5'), l)
      s = say(s, owner(s, 'S5'), owner(s, 'S6'), `Wiederhole: ${l}`)
    }
    expect(s.chat).toHaveLength(28)
  })
})

describe('Sauerstoff aufgebraucht', () => {
  const empty = (phase: GameState['phase'] = 'e2', films = false) => {
    const s = toPhase(setup(7), phase)
    return { ...s, settings: { ...s.settings, cutscenes: films }, ship: { ...s.ship, oxygen: 0 } }
  }
  it('Die Spielleitung kann Sauerstoff geben, das Leck läuft weiter', () => {
    let s = toPhase(setup(7), 'e2')
    s = reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 0)
    s = tick(s, 30 * 60_000)
    expect(oxygenOut(s)).toBe(true)
    expect(() => reduce(s, { type: 'addOxygen', amount: 25 }, owner(s, 'LS'), 5)).toThrow(/Spielleitung/)
    s = reduce(s, { type: 'addOxygen', amount: 25 }, GM, 30 * 60_000)
    expect(s.ship.oxygen).toBe(25)
    expect(oxygenOut(s)).toBe(false)
    expect(tick(s, 33 * 60_000).ship.oxygen).toBe(15)
    expect(oxygenOut(tick(s, 38 * 60_000))).toBe(true)
  })
  it('Die Spielleitung kann das Spiel beenden: Film des Scheiterns, Abspann, Lessons Learned', () => {
    let s = reduce(empty('e2', true), { type: 'endMission' }, GM, 1000)
    expect(s.phase).toBe('lessons')
    expect(s.failure).toMatch(/Sauerstoff/)
    expect(s.cutscene).toMatchObject({ scene: 'failure', released: false })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 20_000)
    expect(s.cutscene).toMatchObject({ scene: 'credits', released: false })
  })
  it('Danach können alle wieder schreiben, egal in welchem Ereignis Schluss war', () => {
    for (const phase of ['e2', 'e3', 'e4', 'e6'] as const) {
      const s = reduce(empty(phase), { type: 'endMission' }, GM, 9)
      expect(s.comms).toMatchObject({ emojiOnly: false, silence: false })
      expect(reduce(s, { type: 'chat', to: ALL, text: 'Was lief gut?' }, owner(s, 'S4'), 10).chat.at(-1)!.text).toBe('Was lief gut?')
    }
  })
  it('Beenden geht nur ohne Sauerstoff und nur für die Spielleitung', () => {
    const s = empty()
    expect(() => reduce(s, { type: 'endMission' }, owner(s, 'LS'), 5)).toThrow(/Spielleitung/)
    expect(() => reduce({ ...s, ship: { ...s.ship, oxygen: 1 } }, { type: 'endMission' }, GM, 5)).toThrow(/noch Sauerstoff/)
  })
})

describe('Leck in Ereignis 2', () => {
  const min = 60_000
  const start = () => {
    const s = toPhase(setup(6), 'e2')
    return reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 0)
  }
  it('beginnt erst, wenn die Brücke den Bauplan sendet, und zählt dann volle 30 Minuten', () => {
    let s = toPhase(setup(6), 'e2')
    expect(tick(s, 20 * min)).toBe(s)
    s = reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 20 * min)
    expect(s.phaseStartedAt).toBe(20 * min)
    expect(tick(s, 20 * min)).toBe(s)
    expect(tick(s, 35 * min).ship.oxygen).toBe(50)
    expect(tick(s, 50 * min).ship.oxygen).toBe(0)
    // Ein zweites Senden startet die Uhr nicht neu.
    expect(reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 30 * min).phaseStartedAt).toBe(20 * min)
  })
  it('Sendet die Spielleitung in einer Pause, zählt erst die Zeit nach dem Fortsetzen', () => {
    let s = reduce(toPhase(setup(6), 'e2'), { type: 'pause' }, GM, 5 * min)
    s = reduce(s, { type: 'e2SendPlan' }, GM, 10 * min)
    s = reduce(s, { type: 'resume' }, GM, 12 * min)
    expect(tick(s, 12 * min).ship.oxygen).toBe(100)
    expect(tick(s, 27 * min).ship.oxygen).toBe(50)
  })
  it('Der Einschlag beschädigt die Hülle', () => {
    const before = toPhase(setup(6), 'e1')
    expect(before.ship.hull).toBe(100)
    expect(reduce(before, { type: 'advance' }, GM, 9).ship.hull).toBe(100 - E2_IMPACT_HULL)
  })
  it('Der Sauerstoff sinkt laufend und ist nach 30 Minuten bei 0, die Meldung kommt einmal', () => {
    let s = start()
    const seen: number[] = []
    for (let t = 0; t <= 31 * min; t += 1000) {
      s = tick(s, t)
      if (t % (10 * min) === 0) seen.push(s.ship.oxygen)
      if (t === 30 * min - 1000) expect(s.ship.oxygen).toBe(1)
    }
    expect(seen).toEqual([100, 67, 34, 0])
    expect(s.ship.oxygen).toBe(0)
    expect(s.log.filter((l) => l.text.includes('aufgebraucht'))).toHaveLength(1)
  })
  it('steht in der Pause und nach der Reparatur still', () => {
    let s = tick(start(), 6 * min)
    expect(s.ship.oxygen).toBe(80)
    s = reduce(s, { type: 'pause' }, GM, 6 * min)
    expect(tick(s, 20 * min).ship.oxygen).toBe(80)
    s = reduce(s, { type: 'resume' }, GM, 20 * min)
    expect(tick(s, 20 * min).ship.oxygen).toBe(80)
    expect(tick(s, 23 * min).ship.oxygen).toBe(70)
    const fixed = { ...s, e2: { ...s.e2, repaired: true } }
    expect(tick(fixed, 40 * min)).toBe(fixed)
  })
  it('beginnt erst nach den Filmen und übernimmt Korrekturen der Spielleitung', () => {
    const film = { id: 1, scene: 'impact' as const, title: '', subtitle: '', tone: 'bad' as const, at: 0, seconds: 3600, released: false }
    const held = { ...start(), cutscene: film }
    expect(tick(held, 10 * min)).toBe(held)
    let s = tick(start(), 15 * min)
    expect(s.ship.oxygen).toBe(50)
    s = reduce(s, { type: 'adjustShip', key: 'oxygen', delta: 5 }, GM, 15 * min)
    expect(tick(s, 18 * min).ship.oxygen).toBe(45)
  })
})

describe('Lobby', () => {
  it('erzeugt eindeutig aussehende Codes', () => expect(makeGameCode()).toMatch(/^ARES-[A-Z2-9]{6}$/))
  it('startet erst, wenn alle Rollen und Teams vollständig sind', () => {
    let s = createGame({ code: 'X', teamCount: 2, now: 0 })
    s = joinTeam(s, { name: 'A' }).state
    expect(canStart(s).length).toBeGreaterThan(0)
    expect(() => reduce(s, { type: 'advance' }, GM, 1)).toThrow()
    s = joinTeam(s, { name: 'B' }).state
    s = reduce(s, { type: 'autoAssign' }, GM, 1)
    expect(canStart(s)).toEqual([])
    expect(reduce(s, { type: 'advance' }, GM, 1).phase).toBe('checkin')
  })
  it.each([2, 3, 6, 7])('verteilt alle Rollen auf %i Teams', (n) => {
    const s = setup(n)
    expect(canStart(s)).toEqual([])
    expect(new Set(ROLE_IDS.map((r) => s.roleOwner[r])).size).toBe(n)
    expect(s.roleOwner.LS).not.toBe(s.roleOwner.S6) // Sonst wäre die Bauplan-Übergabe sinnlos.
    expect(s.roleOwner.S3).not.toBe(s.roleOwner.S4) // Antrieb und Versorgung müssen sich absprechen.
  })
  it('lässt im Brücken-Modus den Spielleiter die Brücke spielen', () => {
    let s = createGame({ code: 'X', teamCount: 2, now: 0, settings: { gmMode: 'bridge' } })
    s = setHostTeam(s, 'Leitstelle')
    s = joinTeam(s, { name: 'B' }).state
    s = reduce(s, { type: 'autoAssign' }, GM, 1)
    expect(s.teams.find((t) => t.isHost)!.id).toBe(s.roleOwner.LS)
    expect(canStart(s)).toEqual([])
    expect(() => reduce(s, { type: 'assignRole', role: 'LS', teamId: s.teams[1].id }, GM, 1)).toThrow()
  })
  it('nimmt Teams über ihr Token und ihren Namen wieder auf', () => {
    let s = setup(2)
    s = reduce(s, { type: 'advance' }, GM, 1)
    const t = s.teams[0]
    expect(() => joinTeam(s, { name: 'Neu' })).toThrow()
    expect(joinTeam(s, { name: '', token: t.token }).team.id).toBe(t.id)
  })
})

describe('Kommunikationsregeln', () => {
  const chat = (text: string): Action => ({ type: 'chat', to: 'all', text })
  it('Emoji-Erkennung', () => {
    expect(isEmojiOnly('⬆️ 🚀 ❗')).toBe(true)
    expect(isEmojiOnly('3️⃣ ➡️')).toBe(true)
    expect(isEmojiOnly('links 🚀')).toBe(false)
    expect(isEmojiOnly('3')).toBe(false)
    expect(isEmojiOnly('  ')).toBe(false)
  })
  it('erzwingt Emojis in Ereignis 3', () => {
    const s = toPhase(setup(6), 'e3')
    expect(() => reduce(s, chat('Kurs links'), owner(s, 'S3'), 5)).toThrow(/Emojis/)
    expect(reduce(s, chat('⬅️'), owner(s, 'S3'), 5).chat.length).toBe(1)
  })
  it('sperrt den Hauptkanal in Ereignis 4 und öffnet den Notkanal nach der Anmeldung', () => {
    let s = toPhase(setup(6), 'e4')
    const team = owner(s, 'S3')
    expect(() => reduce(s, chat('Hallo'), team, 5)).toThrow(/ausgefallen/)
    s = reduce(s, { type: 'e4Activate' }, owner(s, 'LS'), 5)
    expect(() => reduce(s, chat('Hallo'), team, 5)).toThrow(/Notkanal/)
    s = reduce(s, { type: 'e4CheckIn' }, team, 5)
    expect(reduce(s, chat('Hallo'), team, 5).chat.at(-1)!.net).toBe('backup')
  })
  it('Nachricht in Ereignis 6 unterbricht den Neustart, Spielleitung und S5 nicht', () => {
    let s = toPhase(setup(6), 'e6')
    s = reduce(s, { type: 'e6Start' }, owner(s, 'LS'), 1000)
    s = reduce(s, { type: 'inject', text: 'Gerücht', label: 'Unbekannt', to: 'all' }, GM, 2000)
    s = reduce(s, { type: 'statement', text: 'Das stimmt nicht.' }, owner(s, 'S5'), 3000)
    expect(s.e6.interrupts).toBe(0)
    s = { ...s, e4: { ...s.e4, checkedIn: s.teams.map((t) => t.id) } }
    s = reduce(s, chat('Das ist eine Frechheit!'), owner(s, 'S4'), 4000)
    expect(s.e6.interrupts).toBe(1)
    expect(s.e6.restartStartedAt).toBe(4000)
    expect(tick(s, 4000 + 299_000).e6.done).toBe(false)
    expect(tick(s, 4000 + 300_000).e6.done).toBe(true)
  })
  it('Drei Unterbrechungen führen zum Ausfall', () => {
    let s = toPhase(setup(6), 'e6')
    s = reduce(s, { type: 'e6Start' }, owner(s, 'LS'), 1000)
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'flagViolation' }, GM, 2000)
    expect(s.failure).toMatch(/drei Unterbrechungen/)
    // Hebt die Spielleitung das Scheitern auf, zählen die Unterbrechungen wieder von vorn.
    s = reduce(s, { type: 'clearFailure' }, GM, 3000)
    s = reduce(s, { type: 'flagViolation' }, GM, 4000)
    expect(s.failure).toBeNull()
    expect(s.e6.interrupts).toBe(1)
  })
  it('sperrt den Chat bei externer Kommunikation', () => {
    let s = setup(2)
    s = reduce(s, { type: 'setSettings', settings: { comm: 'external' } }, GM, 0)
    expect(() => reduce(s, chat('Hallo'), s.teams[0].id, 1)).toThrow(/extern/)
  })
})

describe('Reaktor und Folgen', () => {
  const run = (off: string[]) => {
    let s = toPhase(setup(6), 'e5')
    for (const d of off) s = reduce(s, { type: 'e5Toggle', device: d }, owner(s, 'LS'), 5)
    return reduce(s, { type: 'advance' }, GM, 6)
  }
  const keep = (ids: string[]) => DEVICES.filter((d) => !ids.includes(d.id)).map((d) => d.id)
  it('nur die Brücke schaltet', () => {
    const s = toPhase(setup(7), 'e5')
    expect(() => reduce(s, { type: 'e5Toggle', device: 'light' }, owner(s, 'S6'), 5)).toThrow()
  })
  it('über 150 kW explodiert das Schiff', () => expect(run(['light']).failure).toMatch(/explodierte/))
  it('ohne Kühlung kommt die Kernschmelze', () => expect(run(['cooling']).failure).toMatch(/Kernschmelze/))
  it('150 kW sichern die Mission ohne Bonus', () => {
    const off = keep(['cooling', 'oxygen', 'hydro', 'water'])
    expect(totalKw(off)).toBe(150)
    const s = run(off)
    expect(s.failure).toBeNull()
    expect(s.e7.attempts).toBe(3)
  })
  it('100 kW geben den Bonus', () => {
    const off = keep(['cooling', 'preheat'])
    expect(totalKw(off)).toBeLessThanOrEqual(105)
    const s = run(keep(['cooling', 'gravity', 'light']))
    expect(totalKw(s.e5.off)).toBe(100)
    expect(s.e7.attempts).toBe(4)
  })
  it('Folgen kommen in Ereignis 7 an', () => {
    const s = run(['light', 'preheat', 'oxygen', 'damper', 'gravity', 'hydro', 'water', 'freezer', 'probe', 'robots', 'airlock'].concat(['monitor', 'coffee', 'display']))
    const v = project(s, owner(s, 'S6'))
    expect(v.flags).toEqual({ blurS6: true, oxygenRule: true, delayedS3: true, injuredS1: true })
  })
  it('Vorwärmer aus: Antrieb überträgt Zeichen einzeln mit 5 Minuten Pause', () => {
    let s = run(['preheat', 'light', 'damper', 'gravity', 'hydro', 'water', 'freezer', 'probe', 'robots', 'airlock', 'monitor', 'coffee', 'display'])
    s = { ...s, failure: null, phase: 'e7' }
    const a = owner(s, 'S3')
    expect(() => reduce(s, { type: 'e7Send', role: 'S3', code: '56' }, a, 10)).toThrow(/ein Zeichen/)
    s = reduce(s, { type: 'e7Send', role: 'S3', code: '5' }, a, 10_000)
    expect(() => reduce(s, { type: 'e7Send', role: 'S3', code: '6' }, a, 20_000)).toThrow(/Pause/)
    s = reduce(s, { type: 'e7Send', role: 'S3', code: '6' }, a, 310_000)
    expect(s.e7.sent.S3).toBe('56')
  })
})

describe('Landung', () => {
  it('Richtiger Code landet, falsche kosten Versuche', () => {
    let s = toPhase(setup(6), 'e7')
    const ls = owner(s, 'LS')
    const attempts = s.e7.attempts
    s = reduce(s, { type: 'e7Land', code: LANDING_CODE.replace(/^14/, '99') }, ls, 5)
    expect(s.e7.attempts).toBe(attempts - 1)
    expect(s.e7.lastFeedback).toMatch(/5 von 6/)
    s = reduce(s, { type: 'e7Land', code: LANDING_CODE }, ls, 6)
    expect(s.e7.landed).toBe(true)
  })
  it('Ohne Versuche stürzt das Schiff ab', () => {
    let s = toPhase(setup(6), 'e7')
    s = { ...s, ship: { ...s.ship, hull: 100 }, e7: { ...s.e7, attempts: 1 } }
    s = reduce(s, { type: 'e7Land', code: '000000000000' }, owner(s, 'LS'), 5)
    expect(s.failure).toMatch(/abgestürzt/)
    // Hebt die Spielleitung das Scheitern auf, bleibt ein Versuch für die Landung.
    s = reduce(s, { type: 'clearFailure' }, GM, 6)
    expect(s.e7.attempts).toBe(1)
    s = reduce(s, { type: 'e7Land', code: LANDING_CODE }, owner(s, 'LS'), 7)
    expect(s.e7.landed).toBe(true)
    expect(s.failure).toBeNull()
  })
})

describe('Ereignis 1: Antworten', () => {
  const answer = (s: GameState, team: string, text: string, q = 0) => reduce(s, { type: 'e1Answer', q, text }, team, 5)

  it('Antworten verschiedener Teams überschreiben sich nicht', () => {
    let s = toPhase(setup(3), 'e1')
    const [a, b] = [s.teams[1].id, s.teams[2].id]
    s = answer(s, a, 'Antwort A')
    s = answer(s, b, 'Antwort B')
    expect(s.e1.answers[0]).toEqual({ [a]: 'Antwort A', [b]: 'Antwort B' })
    s = answer(s, a, 'Antwort A korrigiert')
    expect(s.e1.answers[0]).toEqual({ [a]: 'Antwort A korrigiert', [b]: 'Antwort B' })
  })
  it('Teams sehen nur ihre eigene Antwort, die Brücke sieht alle', () => {
    let s = toPhase(setup(3), 'e1')
    const [a, b] = [s.teams[1].id, s.teams[2].id]
    s = answer(answer(s, a, 'Antwort A'), b, 'Antwort B')
    expect(project(s, a).e1.answers[0]).toEqual({ [a]: 'Antwort A' })
    expect(project(s, b).e1.answers[0]).toEqual({ [b]: 'Antwort B' })
    expect(project(s, owner(s, 'LS')).e1.answers[0]).toEqual({ [a]: 'Antwort A', [b]: 'Antwort B' })
  })
  it('Spielstände mit dem alten Format bleiben lesbar', () => {
    const s = toPhase(setup(3), 'e1')
    const team = s.teams[1].id
    const old = { ...s, e1: { ...s.e1, answers: { 2: { text: 'Alt', by: team } } } } as unknown as GameState
    const up = upgradeGame(old)
    expect(up.e1.answers[2]).toEqual({ [team]: 'Alt' })
    expect(upgradeGame(up)).toBe(up)
  })
})

describe('Ereignis 1: NO-GO', () => {
  it('kostet 10 Minuten, informiert alle und die Brücke kann danach neu entscheiden', () => {
    let s = toPhase(setup(3), 'e1')
    const buffer = s.ship.timeBuffer
    const bridge = owner(s, 'LS')
    s = reduce(s, { type: 'e1Decide', go: false }, bridge, 5)
    expect(s.ship.timeBuffer).toBe(buffer - 10)
    expect(s.e1).toMatchObject({ decision: null, noGos: 1 })
    expect(s.chat.at(-1)).toMatchObject({ kind: 'system', to: ALL })
    expect(s.chat.at(-1)!.text).toContain('NO-GO')
    expect(project(s, s.teams[1].id).e1.noGos).toBe(1)

    s = reduce(s, { type: 'e1Answer', q: 0, text: 'Korrigiert' }, s.teams[1].id, 6)
    s = reduce(s, { type: 'e1Decide', go: true }, bridge, 7)
    expect(s.e1.decision).toBe('go')
    expect(() => reduce(s, { type: 'e1Decide', go: false }, bridge, 8)).toThrow(RuleError)
  })
  it('nach einem NO-GO zeigt der Film den verspäteten Start', () => {
    let s = toPhase(setup(3), 'e1')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    const bridge = owner(s, 'LS')
    s = reduce(s, { type: 'e1Decide', go: false }, bridge, 5)
    s = reduce(s, { type: 'e1Decide', go: true }, bridge, 6)
    expect(reduce(s, { type: 'advance' }, GM, 9).cutscene).toMatchObject({ title: 'Gestartet mit Verspätung', tone: 'warn' })
  })
})

describe('Filme', () => {
  it('Start zeigt je nach Entscheidung den passenden Ausgang', () => {
    let s = toPhase(setup(7), 'e1')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    // Ohne GO schaltet die Spielleitung weiter: kein verspäteter Start und keine Zeitstrafe
    const forced = reduce(s, { type: 'advance' }, GM, 9)
    expect(forced.cutscene).toMatchObject({ scene: 'launch', title: 'Erfolgreich gestartet', tone: 'good' })
    expect(forced.ship.timeBuffer).toBe(s.ship.timeBuffer)
    s = reduce(s, { type: 'e1Decide', go: true }, owner(s, 'LS'), 5)
    for (let q = 0; q < 5; q++) s = reduce(s, { type: 'e1Mark', q, ok: true }, owner(s, 'LS'), 5)
    expect(reduce(s, { type: 'advance' }, GM, 9).cutscene).toMatchObject({ scene: 'launch', title: 'Erfolgreich gestartet', tone: 'good' })
  })
  it('jeder Übergang hat einen Film, nummeriert und zeitgestempelt', () => {
    let s = setup(7, true)
    s = { ...s, e5: { ...s.e5, off: DEVICES.filter((d) => !['cooling', 'oxygen', 'hydro'].includes(d.id)).map((d) => d.id) } }
    const seen: (string | undefined)[] = []
    for (let t = 1; s.phase !== 'done'; t++) {
      s = reduce(s, { type: 'advance' }, GM, t * 1000)
      if (s.failure) s = reduce(s, { type: 'clearFailure' }, GM, t * 1000)
      if (s.phase === 'done') {
        expect(s.cutscene).toBeNull() // Der Abspann lief schon nach der Landung
        break
      }
      if (s.phase === 'checkin') {
        expect(s.cutscene).toBeNull() // Der Titelfilm wartet, bis alle eingeloggt sind
        continue
      }
      seen.push(s.cutscene?.scene)
      expect(s.cutscene!.at).toBe(t * 1000)
      const id = s.cutscene!.id
      s = reduce(s, { type: 'releaseCutscene' }, GM, t * 1000)
      for (let next = id + 1; !s.cutscene!.released; next++) {
        seen.push(s.cutscene!.scene)
        expect(s.cutscene!.id).toBe(next)
        s = reduce(s, { type: 'releaseCutscene' }, GM, t * 1000)
      }
    }
    expect(seen).toContain('reactor')
    expect(seen.at(-1)).toBe('credits')
    expect(seen).toHaveLength(16)
    expect(seen).not.toContain('servers')
    expect(seen.at(-2)).toBe('failure') // Ohne Lande-Code scheitert die Landung, der Abspann folgt trotzdem
    expect(seen.indexOf('storm')).toBe(seen.indexOf('repair') + 1)
    expect(seen.indexOf('control')).toBe(seen.indexOf('prep') + 1)
    expect(seen.indexOf('prep')).toBe(seen.indexOf('intro') + 1)
    expect(seen.indexOf('bridge')).toBe(seen.indexOf('restart') + 1)
    expect(seen.indexOf('overload')).toBe(seen.indexOf('signal') + 1)
    expect(seen.indexOf('dish')).toBe(seen.indexOf('asteroids') + 1)
    expect(seen.indexOf('impact')).toBe(seen.indexOf('launch') + 1)
  })
  it('Reaktor nennt die erreichte Last, Scheitern zeigt den Gefahrenfilm', () => {
    let s = toPhase(setup(7), 'e5')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    const fail = reduce(s, { type: 'advance' }, GM, 9)
    expect(fail.cutscene).toMatchObject({ scene: 'failure', tone: 'bad' })
    for (const d of DEVICES.filter((x) => !['cooling', 'oxygen', 'hydro'].includes(x.id))) s = reduce(s, { type: 'e5Toggle', device: d.id }, owner(s, 'LS'), 5)
    expect(reduce(s, { type: 'advance' }, GM, 9).cutscene).toMatchObject({ scene: 'reactor', kw: 135 })
  })
  it('nach dem Film geht es erst weiter, wenn die Spielleitung freigibt', () => {
    let s = reduce(setup(2, true), { type: 'advance' }, GM, 500)
    expect(s.cutscene).toBeNull() // Beim Start in den Check-in läuft noch kein Film
    s = reduce(s, { type: 'advance' }, GM, 1000)
    const team = s.teams[0].id
    expect(() => reduce(s, { type: 'chat', to: ALL, text: 'Hallo' }, team, 2000)).toThrow(RuleError)
    expect(() => reduce(s, { type: 'releaseCutscene' }, team, 2000)).toThrow(RuleError)
    expect(() => reduce(s, { type: 'advance' }, GM, 2000)).toThrow(RuleError)

    while (!s.cutscene!.released) s = reduce(s, { type: 'releaseCutscene' }, GM, 60_000)
    expect(s.cutscene).toMatchObject({ id: 3, scene: 'control', released: true })
    expect(s.phaseStartedAt).toBe(60_000) // Die Wartezeit zählt nicht zum Ereignis
    expect(reduce(s, { type: 'advance' }, GM, 61_000).cutscene).toMatchObject({ id: 4, released: false })
  })
  it('nach dem Start folgt der Einschlag, erst dessen Freigabe öffnet Ereignis 2', () => {
    let s = toPhase(setup(3), 'e1')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    s = reduce(s, { type: 'releaseCutscene' }, GM, 30_000)
    expect(s.phase).toBe('e2')
    expect(s.cutscene).toMatchObject({ scene: 'impact', title: 'WIR SIND GETROFFEN – HÜLLENSCHADEN', tone: 'bad', released: false, at: 30_000 })
    expect(() => reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 31_000)).toThrow(RuleError)
    s = reduce(s, { type: 'releaseCutscene' }, GM, 90_000)
    expect(s.cutscene).toMatchObject({ scene: 'impact', released: true })
    expect(s.phaseStartedAt).toBe(90_000)
  })
  it('nach dem Asteroidenfeld fällt die Schüssel aus, erst deren Freigabe öffnet Ereignis 4', () => {
    let s = toPhase(setup(3), 'e3')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    s = reduce(s, { type: 'releaseCutscene' }, GM, 20_000)
    expect(s.phase).toBe('e4')
    expect(s.cutscene).toMatchObject({ scene: 'dish', title: 'Kommunikationskanal ausgefallen', tone: 'bad', released: false })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 50_000)
    expect(s.cutscene).toMatchObject({ scene: 'dish', released: true })
    expect(s.phaseStartedAt).toBe(50_000)
  })
  it('vor Ereignis 5 steigt der Reaktor, erst die zweite Freigabe öffnet das Ereignis', () => {
    let s = toPhase(setup(3), 'e4')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    expect(s.cutscene).toMatchObject({ scene: 'signal' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 20_000)
    expect(s.phase).toBe('e5')
    expect(s.cutscene).toMatchObject({ scene: 'overload', title: 'Atomreaktor kurz vor der Explosion!', subtitle: 'Stromverbrauch muss sofort reduziert werden', tone: 'bad', released: false })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 50_000)
    expect(s.cutscene).toMatchObject({ scene: 'overload', released: true })
    expect(s.phaseStartedAt).toBe(50_000)
  })
  it('vor Ereignis 7 zeigt der Film die Crew, erst die zweite Freigabe öffnet das Ereignis', () => {
    let s = toPhase(setup(3), 'e6')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    expect(s.cutscene).toMatchObject({ scene: 'restart' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 20_000)
    expect(s.phase).toBe('e7')
    expect(s.cutscene).toMatchObject({ scene: 'bridge', title: 'Wir können ohne den richtigen Algorithmus nicht landen', tone: 'bad', released: false })
    expect(s.cutscene!.subtitle).toContain('zerschellen')
    s = reduce(s, { type: 'releaseCutscene' }, GM, 50_000)
    expect(s.cutscene).toMatchObject({ scene: 'bridge', released: true })
    expect(s.phaseStartedAt).toBe(50_000)
  })
  it('vor Ereignis 1 meldet sich die Flugkontrolle, erst die zweite Freigabe öffnet das Ereignis', () => {
    let s = toPhase(setup(3), 'checkin')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    // Erst der Titelfilm, damit ihn alle sehen, dann die Startvorbereitung.
    expect(s.cutscene).toMatchObject({ scene: 'intro' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 5000)
    expect(s.cutscene).toMatchObject({ scene: 'prep' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 10_000)
    expect(s.phase).toBe('e1')
    expect(s.cutscene).toMatchObject({ scene: 'control', title: 'GO oder NO-GO?', released: false })
    expect(s.cutscene!.subtitle).toContain('Leiter der Brücke')
    s = reduce(s, { type: 'releaseCutscene' }, GM, 40_000)
    expect(s.cutscene).toMatchObject({ scene: 'control', released: true })
    expect(s.phaseStartedAt).toBe(40_000)
  })
  it('vor Ereignis 3 trifft der Ionensturm, erst die zweite Freigabe öffnet das Ereignis', () => {
    let s = toPhase(setup(3), 'e2')
    s = { ...s, settings: { ...s.settings, cutscenes: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    expect(s.cutscene).toMatchObject({ scene: 'repair' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 10_000)
    expect(s.phase).toBe('e3')
    expect(s.cutscene).toMatchObject({ scene: 'storm', title: 'Sonnen-Ionensturm!', tone: 'bad', released: false })
    expect(s.cutscene!.subtitle).toContain('alle Teams')
    expect(s.cutscene!.subtitle).toContain('Kommunikationsserver')
    s = reduce(s, { type: 'releaseCutscene' }, GM, 40_000)
    expect(s.cutscene).toMatchObject({ scene: 'storm', released: true })
    expect(s.phaseStartedAt).toBe(40_000)
  })
  it('nach der Landung folgt der Abspann, erst dessen Freigabe öffnet Lessons Learned', () => {
    let s = toPhase(setup(3), 'e7')
    s = { ...s, settings: { ...s.settings, cutscenes: true }, e7: { ...s.e7, landed: true } }
    s = reduce(s, { type: 'advance' }, GM, 1000)
    expect(s.cutscene).toMatchObject({ scene: 'landing', title: 'Touchdown!', tone: 'good' })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 30_000)
    expect(s.phase).toBe('lessons')
    expect(s.cutscene).toMatchObject({ scene: 'credits', released: false, at: 30_000 })
    s = reduce(s, { type: 'releaseCutscene' }, GM, 60_000)
    expect(s.cutscene).toMatchObject({ scene: 'credits', released: true })
    expect(reduce(s, { type: 'advance' }, GM, 61_000).cutscene).toBeNull()
  })
  it('alte Spielstände mit dem Serverfilm zeigen den Sturmfilm', () => {
    let s = toPhase(setup(3), 'e3')
    s = { ...s, cutscene: { id: 9, scene: 'servers' as never, title: 'Alt', subtitle: '', tone: 'bad', at: 0, seconds: 13, released: false } }
    expect(upgradeGame(s).cutscene).toMatchObject({ scene: 'storm', id: 9 })
  })
  it('Filme laufen ohne Halt: Am Ende startet von selbst der nächste Film, dann das Ereignis', () => {
    let s = reduce(toPhase(setup(2, true), 'checkin'), { type: 'advance' }, GM, 1000)
    expect(s.cutscene).toMatchObject({ scene: 'intro', released: false })
    const end = (c = s.cutscene!) => c.at + c.seconds * 1000
    expect(tick(s, end() - 1)).toBe(s) // Vor dem Ende passiert nichts
    s = tick(s, end())
    expect(s.cutscene).toMatchObject({ scene: 'prep', released: false })
    s = tick(s, end())
    expect(s.cutscene).toMatchObject({ scene: 'control', released: false })
    const t = end()
    s = tick(s, t)
    expect(s.cutscene).toMatchObject({ scene: 'control', released: true })
    expect(s.phase).toBe('e1')
    expect(s.phaseStartedAt).toBe(t) // Die Uhr des Ereignisses läuft ab Filmende
    expect(tick(s, t + 60_000).cutscene).toBe(s.cutscene)
  })
  it('Eine Pause hält den Film am Ende fest, Fortsetzen lässt ihn weiterlaufen', () => {
    let s = reduce(toPhase(setup(2, true), 'checkin'), { type: 'advance' }, GM, 1000)
    s = reduce(s, { type: 'pause' }, GM, 2000)
    const end = s.cutscene!.at + s.cutscene!.seconds * 1000
    expect(tick(s, end + 30_000)).toBe(s)
    s = reduce(s, { type: 'resume' }, GM, end + 30_000)
    s = tick(s, end + 31_000)
    expect(s.cutscene).toMatchObject({ scene: 'prep', at: end + 31_000 })
  })
  it('Freigabe in einer Pause lässt die Uhr des Ereignisses bei null beginnen', () => {
    let s = reduce(toPhase(setup(2, true), 'checkin'), { type: 'advance' }, GM, 1000)
    s = reduce(s, { type: 'pause' }, GM, 2000)
    while (!s.cutscene!.released) s = reduce(s, { type: 'releaseCutscene' }, GM, 50_000)
    s = reduce(s, { type: 'resume' }, GM, 70_000)
    expect(s.pausedAt).toBeNull()
    expect(70_000 - s.phaseStartedAt - s.pausedMs).toBe(0)
  })
  it('lassen sich abschalten', () => {
    let s = setup(2, true)
    s = reduce(s, { type: 'setSettings', settings: { cutscenes: false } }, GM, 0)
    expect(reduce(s, { type: 'advance' }, GM, 1).cutscene).toBeNull()
  })
})

describe('Filmwechsel', () => {
  const film = (at: number) => {
    const s = toPhase(setup(6), 'e1')
    return { ...s, cutscene: { ...cutsceneFor('e1', s, 0, at, 1)! } }
  }
  it('schließt bei leichter Verspätung nahtlos an', () => {
    const s = film(100_000)
    const end = 100_000 + s.cutscene.seconds * 1000
    expect(tick(s, end - 1)).toBe(s)
    const next = tick(s, end + 900)
    expect(next.cutscene).toMatchObject({ scene: 'impact', at: end, released: false })
    expect(next.phaseStartedAt).toBe(end)
  })
  it('beginnt nach langer Verspätung von vorn, damit niemand den Anfang verpasst', () => {
    const s = film(100_000)
    const late = 100_000 + s.cutscene.seconds * 1000 + 20_000
    expect(tick(s, late).cutscene).toMatchObject({ scene: 'impact', at: late })
  })
  it('kennt den nächsten Film im Voraus', () => {
    expect(upcomingScene('e1', null)).toBe('launch')
    expect(upcomingScene('e2', 'launch')).toBe('impact')
    expect(upcomingScene('e2', 'impact')).toBeNull()
  })
})

describe('Abgeleitete Anzeigen', () => {
  it('Countdown des Neustarts steht in der Pause still und bleibt im Rahmen', () => {
    let s = toPhase(setup(6), 'e6')
    expect(restartLeft(project(s, GM), 0)).toBeNull()
    s = reduce(s, { type: 'e6Start' }, owner(s, 'LS'), 10_000)
    expect(restartLeft(project(s, GM), 70_000)).toBe(240_000)
    expect(restartLeft(project(s, GM), 5_000)).toBe(300_000)
    s = reduce(s, { type: 'pause' }, GM, 70_000)
    expect(restartLeft(project(s, GM), 200_000)).toBe(240_000)
  })
  it('Wartezeit ohne Vorwärmer zählt herunter', () => {
    const s = toPhase(setup(6), 'e7')
    const view = project({ ...s, e7: { ...s.e7, lastCharAt: 10_000 } }, owner(s, 'S3'))
    expect(sendWait(view, 70_000)).toBe(240_000)
    expect(sendWait(view, 400_000)).toBe(0)
    expect(sendWait(project(s, GM), 0)).toBe(0)
  })
  it('meldet ein Schild, das voll, aber undicht ist', () => {
    const solution = solveShield()!
    expect(shieldGap(solution)).toBeNull()
    const { [MODULES[0].id]: _first, ...rest } = solution
    expect(shieldGap(rest)).toBeNull()
    const gap = shieldGap({ ...solution, [MODULES[0].id]: solution[MODULES[1].id] })
    expect(gap).toBeGreaterThan(50)
    expect(gap).toBeLessThan(100)
  })
})

describe('Zeitleiste', () => {
  it('Korrekturen der Spielleitung stehen auf Deutsch darin', () => {
    let s = toPhase(setup(6), 'e2')
    for (const key of ['hull', 'oxygen', 'morale', 'timeBuffer'] as const) s = reduce(s, { type: 'adjustShip', key, delta: -5 }, GM, 5)
    expect(s.log.slice(-4).map((l) => l.text)).toEqual(['Hülle', 'Sauerstoff', 'Moral', 'Zeitpuffer'].map((n) => `Spielleitung korrigiert ${n} um −5.`))
  })
})

describe('Warnungen vor dem Weiterschalten', () => {
  const pct = (s: GameState) => [s.ship.hull, s.ship.oxygen, s.ship.timeBuffer]
  it('nennen genau die Strafe, die danach eintritt', () => {
    const s = toPhase(setup(7), 'e2')
    expect(advanceWarnings(s).join()).toMatch(/−15 Hülle und −25 Sauerstoff/)
    const [hull, oxygen] = pct(s)
    const after = reduce(s, { type: 'advance' }, GM, 9)
    expect(pct(after).slice(0, 2)).toEqual([hull - 15, oxygen - 25])
  })
  it('warnen vor dem Scheitern im Reaktor', () => {
    const s = toPhase(setup(7), 'e5')
    expect(advanceWarnings(s).join()).toMatch(/410 kW.*Explosion/)
    const off = reduce(s, { type: 'e5Toggle', device: 'cooling' }, owner(s, 'LS'), 5)
    expect(advanceWarnings(off).join()).toMatch(/Kernschmelze/)
  })
  it('sind leer, wenn alles erledigt ist', () => {
    const s = toPhase(setup(7), 'e6')
    expect(advanceWarnings({ ...s, e6: { ...s.e6, done: true } })).toEqual([])
    expect(advanceWarnings(toPhase(setup(7), 'checkin'))).toEqual([])
  })
})

describe('Wiederaufnahme nach Ausfall der Spielleitung', () => {
  const restart = () => {
    let s = toPhase(setup(7), 'e6')
    s = reduce(s, { type: 'e6Start' }, owner(s, 'LS'), 1000)
    return { ...s, hostSeenAt: 61_000 }
  }
  it('Spiel steht ab dem letzten Lebenszeichen still', () => {
    const s = pauseAfterHostReturn(restart(), 3_600_000)
    expect(s.pausedAt).toBe(61_000)
  })
  it('Neustart gilt nach einer Stunde Ausfall nicht als geschafft und läuft mit der Restzeit weiter', () => {
    let s = pauseAfterHostReturn(restart(), 3_600_000)
    expect(tick(s, 3_600_000).e6.done).toBe(false)
    s = reduce(s, { type: 'resume' }, GM, 3_600_000)
    expect(s.pausedAt).toBeNull()
    expect(tick(s, 3_600_000).e6.done).toBe(false)
    expect(tick(s, 3_600_000 + 239_000).e6.done).toBe(false)
    expect(tick(s, 3_600_000 + 240_000).e6.done).toBe(true)
  })
  it('Phasenzeit zählt die Ausfallzeit nicht mit', () => {
    let s = pauseAfterHostReturn({ ...restart(), phaseStartedAt: 1000 }, 3_600_000)
    s = reduce(s, { type: 'resume' }, GM, 3_600_000)
    expect(3_600_000 - s.phaseStartedAt - s.pausedMs).toBe(60_000)
  })
  it('Chat während der Pause unterbricht den Neustart nicht', () => {
    let s = pauseAfterHostReturn(restart(), 3_600_000)
    s = { ...s, e4: { ...s.e4, checkedIn: s.teams.map((t) => t.id) } }
    s = reduce(s, { type: 'chat', to: 'all', text: 'Seid ihr noch da?' }, owner(s, 'S4'), 3_600_000)
    expect(s.e6.interrupts).toBe(0)
  })
  it('Bereits pausiertes Spiel, Lobby und Ende bleiben unverändert', () => {
    const paused = reduce(restart(), { type: 'pause' }, GM, 5000)
    expect(pauseAfterHostReturn(paused, 9000)).toBe(paused)
    const lobby = createGame({ code: 'X', teamCount: 2, now: 0 })
    expect(pauseAfterHostReturn(lobby, 9000)).toBe(lobby)
  })
})

describe('Rollenfilter', () => {
  const json = (s: GameState, team: string) => JSON.stringify(project(s, team))
  it('enthält nie Tokens fremder Teams', () => {
    const s = setup(3)
    for (const t of s.teams) for (const o of s.teams) expect(json(s, t.id)).not.toContain(o.token)
  })
  it('Sollwerte in Ereignis 1 nur für die Brücke', () => {
    const s = toPhase(setup(7), 'e1')
    expect(json(s, owner(s, 'LS'))).toContain('3,6 und 4,0')
    expect(json(s, owner(s, 'S3'))).not.toContain('3,6 und 4,0')
  })
  it('Bauplan im Klartext nur für die Brücke, Maschinenraum bekommt ihn verschlüsselt und ohne Schlüssel', () => {
    let s = toPhase(setup(7), 'e2')
    expect(project(s, owner(s, 'S6')).docs.e2CipherPlan).toBeUndefined()
    s = reduce(s, { type: 'e2SendPlan' }, owner(s, 'LS'), 5)
    const v = project(s, owner(s, 'S6'))
    expect(v.docs.e2PlanText).toBeUndefined()
    expect(v.docs.e2CipherPlan!.kinds).not.toEqual(PLAN_MODULES.map((m) => m.kind))
    expect(v.docs.e2CipherShift).toBeUndefined()
    expect(JSON.stringify(v)).not.toContain('cipherShift')
    expect(project(s, owner(s, 'S4')).docs.e2CipherPlan).toBeUndefined()
  })
  it('Karte nur für die Brücke, Sturm erst nach der Analyse', () => {
    let s = toPhase(setup(7), 'e3')
    expect(project(s, owner(s, 'S3')).docs.e3Map).toBeUndefined()
    expect(project(s, owner(s, 'LS')).docs.e3Map!.join('')).not.toMatch(/[A-F]/)
    s = reduce(s, { type: 'e3Sectors', sectors: ['D', 'B'] }, owner(s, 'S2'), 5)
    const map = project(s, owner(s, 'LS')).docs.e3Map!.join('')
    expect(map).toContain('B')
    expect(map).toContain('D')
    expect(map).not.toMatch(/[ACEF]/)
    expect(stormReportCorrect(s.e3.stormReport)).toBe(true)
  })
  it('Falsche Meldung des Labors: Die Brücke sieht die falschen Sektoren, die Spielleitung erkennt den Fehler', () => {
    let s = toPhase(setup(7), 'e3')
    s = reduce(s, { type: 'e3Sectors', sectors: ['B', 'E'] }, owner(s, 'S2'), 5)
    const map = project(s, owner(s, 'LS')).docs.e3Map!.join('')
    expect(map).toContain('E')
    expect(map).not.toContain('D')
    expect(stormReportCorrect(s.e3.stormReport)).toBe(false)
    expect(advanceWarnings(s).some((w) => w.includes('falsche Sturmsektoren'))).toBe(true)
    expect(project(s, GM).docs.e3Map!.join('')).toContain('D')
    // Das Labor kann korrigieren.
    s = reduce(s, { type: 'e3Sectors', sectors: ['B', 'D'] }, owner(s, 'S2'), 6)
    expect(stormReportCorrect(s.e3.stormReport)).toBe(true)
  })
  it('Kommunikationsdeck informiert die Crew über den Funk an alle', () => {
    let s = toPhase(setup(7), 'e3')
    const morale = s.ship.morale
    s = reduce(s, { type: 'chat', to: 'all', text: '🚀☄️👍' }, owner(s, 'S5'), 5)
    expect(s.e3.emojiStatement).toBe(true)
    expect(s.ship.morale).toBe(Math.min(100, morale + 5))
  })
  it('alte Spielstände ohne Labor-Meldung werden übernommen', () => {
    const s = toPhase(setup(3), 'e3')
    const { stormReport: _r, lastHit: _h, ...e3 } = s.e3
    const old = { ...s, e3: { ...e3, stormKnown: true } } as unknown as GameState
    const up = upgradeGame(old)
    expect(up.e3.stormReport).toEqual(['B', 'D'])
    expect(up.e3.lastHit).toBeNull()
  })
  it('Die Brücke sieht bei Geräten nur Name und kW, Teams nur ihre eigenen', () => {
    const s = toPhase(setup(7), 'e5')
    const ls = project(s, owner(s, 'LS')).docs.e5Devices!
    expect(ls).toHaveLength(15)
    expect(ls.every((d) => d.info === undefined)).toBe(true)
    const s4 = project(s, owner(s, 'S4')).docs.e5Devices!
    expect(s4.map((d) => d.id)).toEqual(['oxygen', 'hydro', 'water'])
    expect(s4[1].info).toContain('Pflanzen')
  })
  it('Fragmente nur für die eigene Rolle, Lande-Code nur für die Spielleitung', () => {
    const s = toPhase(setup(7), 'e7')
    expect(Object.keys(project(s, owner(s, 'S1')).docs.e7Fragments!)).toEqual(['S1'])
    expect(json(s, owner(s, 'LS'))).not.toContain(LANDING_CODE)
    expect(project(s, GM).docs.landingCode).toBe(LANDING_CODE)
  })
  it('Direktnachrichten sehen nur Absender und Empfänger', () => {
    let s = toPhase(setup(3), 'checkin')
    const [a, b, c] = s.teams.map((t) => t.id)
    s = reduce(s, { type: 'chat', to: b, text: 'geheim' }, a, 5)
    expect(project(s, a).chat).toHaveLength(1)
    expect(project(s, b).chat).toHaveLength(1)
    expect(project(s, c).chat).toHaveLength(0)
  })
})
