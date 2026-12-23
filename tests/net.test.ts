import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, joinTeam, reduce } from '../src/game/reducer'
import { GM } from '../src/game/types'
import type { GameState } from '../src/game/types'
import type { NetMsg, Transport } from '../src/net/transport'

/** Funknetz im Speicher: Jeder erreicht jeden, einzelne Nachrichten lassen sich abfangen. */
const net = vi.hoisted(() => ({
  nodes: new Map<string, Transport>(),
  next: 0,
  lose: null as null | ((from: string, to: string, msg: NetMsg) => boolean),
  log: [] as { from: string; to: string; msg: NetMsg }[],
}))
const stored = vi.hoisted(() => ({ clients: [] as (object | undefined)[] }))

vi.mock('../src/net/transport', () => ({
  isLocalNet: () => false,
  connect: async () => {
    const id = `p${net.next++}`
    const node: Transport = {
      onPeerJoin: null, onPeerLeave: null, onMessage: null, onError: null,
      send(msg, to) {
        for (const peer of to ? [to] : [...net.nodes.keys()].filter((p) => p !== id)) {
          net.log.push({ from: id, to: peer, msg })
          if (!net.lose?.(id, peer, msg)) queueMicrotask(() => net.nodes.get(peer)?.onMessage?.(id, structuredClone(msg)))
        }
      },
      close() {
        net.nodes.delete(id)
        for (const n of net.nodes.values()) n.onPeerLeave?.(id)
      },
    }
    setTimeout(() => {
      for (const [other, n] of net.nodes) { n.onPeerJoin?.(id); node.onPeerJoin?.(other) }
      net.nodes.set(id, node)
    }, 1)
    return node
  },
}))
vi.mock('../src/storage/db', () => ({
  clientKey: (code: string) => code,
  loadClient: async () => stored.clients.shift(),
  saveClient: async () => {},
  saveGame: async () => {},
}))

const { HostSession } = await import('../src/net/host')
const { ClientSession } = await import('../src/net/client')

const CODE = 'ARES-TEST02'
const HOST = 'p0'
const sessions: { close(): void }[] = []
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

function game(): GameState {
  let s = createGame({ code: CODE, teamCount: 3, now: Date.now(), settings: { cutscenes: false } })
  for (const name of ['1', '2', '3']) s = joinTeam(s, { name }).state
  s = { ...reduce(s, { type: 'autoAssign' }, GM, Date.now()), teams: s.teams.map((t) => ({ ...t, online: false })) }
  return reduce(s, { type: 'advance' }, GM, Date.now())
}
async function open() {
  const host = new HostSession(game())
  sessions.push(host)
  await host.start()
  await wait(10)
  host.dispatch({ type: 'resume' })
  return host
}
async function join(name: string, token?: string) {
  stored.clients.push(token ? { key: CODE, code: CODE, name, token, updatedAt: 0 } : undefined)
  const c = new ClientSession(CODE, name)
  sessions.push(c)
  await c.start()
  await wait(100)
  return c
}
const spoken = (s: Pick<GameState, 'chat'>) => s.chat.filter((m) => m.kind !== 'system').map((m) => m.text)
const texts = (c: InstanceType<typeof ClientSession>) => spoken(c.snapshot.view!)
const say = async (c: InstanceType<typeof ClientSession>, text: string) => { c.dispatch({ type: 'chat', to: 'all', text }); await wait(100) }
const online = (host: InstanceType<typeof HostSession>, name: string) => host.state.teams.find((t) => t.name === name)!.online

beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); net.nodes.clear(); net.next = 0; net.lose = null; net.log = [] })
afterEach(() => { sessions.splice(0).forEach((s) => s.close()); vi.useRealTimers() })

describe('Verbindung zwischen Spielleitung und Teams', () => {
  /** Nur die Spielleitung bemerkt den Abriss, und ihre Bitte um Anmeldung geht verloren. So verschwanden Nachrichten im Funk. */
  async function lostRegistration() {
    const host = await open()
    const team = await join('2')
    await say(team, 'vorher')
    expect(texts(team)).toEqual(['vorher'])
    let lost = 0
    net.lose = (from, _to, msg) => from === HOST && msg.t === 'host' && lost++ === 0
    const node = net.nodes.get(HOST)!
    node.onPeerLeave!('p1')
    node.onPeerJoin!('p1')
    expect(online(host, '2')).toBe(false)
    expect(lost).toBe(1)
    return { host, team }
  }

  it('verlorene Anmeldung heilt nach einem Herzschlag', async () => {
    const { host, team } = await lostRegistration()
    await wait(6500)
    expect(online(host, '2')).toBe(true)
    await say(team, 'nachher')
    expect(texts(team)).toEqual(['vorher', 'nachher'])
  })

  it('meldet dem Team, wenn eine Nachricht ohne Anmeldung ankommt, und meldet es gleich neu an', async () => {
    const { host, team } = await lostRegistration()
    await say(team, 'mitten im Abriss')
    expect(spoken(host.state)).toEqual(['vorher'])
    expect(team.snapshot.rejected?.message).toMatch(/noch einmal senden/)
    await say(team, 'noch einmal')
    expect(texts(team)).toEqual(['vorher', 'noch einmal'])
  })

  it('zwei Tabs desselben Teams senden und empfangen beide', async () => {
    const host = await open()
    const first = await join('2')
    const token = host.state.teams.find((t) => t.name === '2')!.token
    const second = await join('2', token)
    await say(first, 'aus Tab 1')
    await say(second, 'aus Tab 2')
    expect(texts(first)).toEqual(['aus Tab 1', 'aus Tab 2'])
    expect(texts(second)).toEqual(['aus Tab 1', 'aus Tab 2'])
    second.close()
    await wait(100)
    expect(online(host, '2')).toBe(true)
    first.close()
    await wait(100)
    expect(online(host, '2')).toBe(false)
  })

  it('ein gebremster Tab der Spielleitung gilt nicht als getrennt', async () => {
    await open()
    const team = await join('2')
    // Verdeckte Tabs senden Herzschläge nur noch einmal pro Minute, Nachrichten beantworten sie weiter.
    net.lose = (from, _to, msg) => from === HOST && msg.t === 'ping'
    await wait(40_000)
    expect(team.snapshot.status).toBe('joined')
    await say(team, 'kommt an')
    expect(texts(team)).toEqual(['kommt an'])
  })

  it('eine stumme Spielleitung gilt weiter als getrennt und wird mit der nächsten Ansicht wieder erreicht', async () => {
    const host = await open()
    const team = await join('2')
    net.lose = (from) => from === HOST
    await wait(20_000)
    expect(team.snapshot.status).toBe('hostLost')
    net.lose = (from, _to, msg) => from === HOST && msg.t !== 'view'
    host.dispatch({ type: 'adjustShip', key: 'hull', delta: -5 })
    await wait(100)
    expect(team.snapshot.status).toBe('joined')
    await say(team, 'wieder da')
    expect(texts(team)).toEqual(['wieder da'])
  })

  it('ein abgelehnter Name übernimmt nicht später von selbst den Platz eines getrennten Teams', async () => {
    const host = await open()
    const real = await join('2')
    const stranger = await join('2')
    expect(stranger.snapshot.joinError).toBeTruthy()
    real.close()
    await wait(20_000)
    expect(online(host, '2')).toBe(false)
    expect(stranger.snapshot.view).toBeNull()
  })
})
