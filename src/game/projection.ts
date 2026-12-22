import {
  DEVICES, E1_TARGETS, E3_MAP, E3_SENSORS, E5_GOALS, benchNo, E7_FRAGMENTS, LANDING_CODE, moduleNo, PLAN_MODULES, PLAN_SIZES, planLines, TRUE_SIZE,
} from './content/flugZumMars'
import { encryptPlan } from './cipher'
import { SHIELD_TARGET } from './geometry'
import { rolesOf, totalKw } from './reducer'
import { ALL, GM, PHASES } from './types'
import type { Docs, GameState, RoleId, View } from './types'

/**
 * Baut die Sicht für ein Team oder die Spielleitung. Alles, was hier nicht
 * enthalten ist, wird gar nicht erst an den Browser dieses Teams gesendet.
 */
export function project(s: GameState, viewer: string): View {
  const gm = viewer === GM
  const roles = gm ? [] : rolesOf(s, viewer)
  const has = (r: RoleId) => gm || roles.includes(r)
  const at = (p: GameState['phase']) => s.phase === p
  const after = (p: GameState['phase']) => PHASES.indexOf(s.phase) > PHASES.indexOf(p)
  const docs: Docs = {}

  if (at('e1') && has('LS')) docs.e1Targets = E1_TARGETS

  if (at('e2')) {
    if (has('LS')) docs.e2CipherShift = s.e2.cipherShift
    if (has('LS')) docs.e2PlanText = planLines()
    if (has('S6') && s.e2.planSent) docs.e2CipherPlan = encryptPlan(PLAN_MODULES.map((m) => m.kind), TRUE_SIZE, s.e2.cipherShift, PLAN_SIZES.length)
    if (has('S5')) docs.e2Routing = PLAN_MODULES.map((m) => ({ no: moduleNo(m), owner: m.owner, bench: benchNo(m), id: m.id }))
    if (has('LS') || (has('S1') && s.e2.planSent)) docs.e2Solution = SHIELD_TARGET
  }

  if (at('e3')) {
    // Die Brücke sieht nur die Sektoren, die das Labor gemeldet hat. Die Spielleitung sieht alle.
    const shown = s.e3.stormReport ?? []
    if (has('LS')) docs.e3Map = E3_MAP.map((row) => (gm ? row : row.replace(/[A-F]/g, (c) => (shown.includes(c) ? c : '.'))))
    if (has('S2')) docs.e3Sensors = E3_SENSORS
  }

  if (at('e5')) {
    const off = s.e5.off
    docs.e5Devices = DEVICES.filter((d) => has('LS') || roles.includes(d.owner)).map((d) => ({
      id: d.id,
      owner: d.owner,
      name: d.name,
      kw: d.kw,
      off: off.includes(d.id),
      info: gm || roles.includes(d.owner) ? d.info : undefined,
    }))
    docs.e5Goals = Object.fromEntries(Object.entries(E5_GOALS).filter(([r]) => gm || roles.includes(r as RoleId)))
  }

  if (at('e7')) {
    docs.e7Fragments = Object.fromEntries(Object.entries(E7_FRAGMENTS).filter(([r]) => gm || roles.includes(r as RoleId)))
    if (gm) docs.landingCode = LANDING_CODE
  }

  const decided = after('e5')
  const off = s.e5.off
  const { e1, e2, e5, teams, chat, e7, ...rest } = s
  const seesAllE1 = has('LS')
  return {
    ...rest,
    me: viewer,
    myRoles: roles,
    teams: teams.map(({ token: _token, ...t }) => t),
    chat: chat.filter((m) => gm || m.to === ALL || m.to === viewer || m.from === viewer),
    e1: {
      ...e1,
      answers: seesAllE1 ? e1.answers : Object.fromEntries(Object.entries(e1.answers).filter(([, a]) => viewer in a).map(([q, a]) => [q, { [viewer]: a[viewer] }])),
      marks: seesAllE1 ? e1.marks : {},
    },
    e2: { planSent: e2.planSent, built: e2.built, placed: e2.placed, repaired: e2.repaired },
    e5: { confirmed: e5.confirmed, totalKw: has('LS') ? totalKw(off) : undefined },
    e7: { ...e7, sent: has('LS') ? e7.sent : Object.fromEntries(Object.entries(e7.sent).filter(([r]) => roles.includes(r as RoleId))) },
    flags: {
      blurS6: decided && off.includes('light'),
      oxygenRule: decided && off.includes('oxygen'),
      delayedS3: decided && off.includes('preheat'),
      injuredS1: decided && off.includes('damper'),
    },
    docs,
  }
}
