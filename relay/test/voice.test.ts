// 线上局的内置语音：谁能拿到谁的声音由中转定，走开、断线就收回来。转发服务是假的。规则见 .claude/rules/online.md
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientMessage, RoomInfo, RtcAsk, ServerMessage } from '../../web/src/net/protocol'
import { VOICE_LIMIT } from '../src/voice'

const BASE = 'https://relay.test'

/** 一个连上房间的人：收到的消息都记下来，可以等某条消息出现 */
class Client {
  log: ServerMessage[] = []
  constructor(public ws: WebSocket) {
    ws.addEventListener('message', (e) => { this.log.push(JSON.parse(String(e.data)) as ServerMessage) })
  }
  send(msg: ClientMessage) { this.ws.send(JSON.stringify(msg)) }
  /** 等到收到一条满足条件的消息（只看 since 之后的），返回它 */
  async waitFor<T extends ServerMessage['type']>(type: T, pred: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true, since = 0) {
    for (let i = 0; i < 300; i++) {
      const hit = this.log.slice(since).reverse().find((m) => m.type === type && pred(m as Extract<ServerMessage, { type: T }>))
      if (hit) return hit as Extract<ServerMessage, { type: T }>
      await new Promise((r) => setTimeout(r, 10))
    }
    throw new Error(`等不到 ${type}`)
  }
  /** 最近一次收到的房间信息、收件箱、说书人看到的消息 */
  room(): RoomInfo | undefined { return (this.log.filter((m) => m.type === 'room').at(-1) as { room: RoomInfo } | undefined)?.room }
  /** 等一会儿，让中转把该发的都发完 */
  async settle() { await new Promise((r) => setTimeout(r, 80)) }
  close() { this.ws.close() }
}

async function connect(code: string): Promise<Client> {
  const res = await exports.default.fetch(`${BASE}/rooms/${code}/ws`, { headers: { Upgrade: 'websocket' } })
  const ws = res.webSocket
  if (!ws) throw new Error('没连上 WebSocket')
  ws.accept()
  return new Client(ws)
}

/** 开房间：说书人连上，seats 个玩家入座（昵称是 玩家1、玩家2…） */
/** 开房间：说书人连上，seats 个玩家入座 */
async function openRoom(seats: number, seated = seats) {
  const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats }) })
  const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
  const host = await connect(code)
  host.send({ type: 'hello', hostToken })
  await host.waitFor('host')
  const players: Client[] = []
  for (let seat = 0; seat < seated; seat++) {
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
    await p.waitFor('seated')
    players.push(p)
  }
  await host.settle()
  return { code, hostToken, host, players }
}

/** 假的转发服务：记下每个会话正在收谁的 */
const open = new Map<string, Map<string, string>>()
/** 被转发服务关掉的会话 */
const shut = new Set<string>()
let next = 0, secret = ''
beforeEach(() => {
  open.clear(); shut.clear(); next = 0
  const real = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    if (!url.startsWith('https://calls.test/test-app/')) return real(input, init)
    secret = new Headers(init?.headers).get('Authorization') ?? ''
    const path = url.slice('https://calls.test/test-app/'.length), body = init?.body ? JSON.parse(String(init.body)) as { tracks?: { location?: string; mid?: string; sessionId?: string }[]; sessionDescription?: { sdp: string } } : {}
    if (path === 'sessions/new') { const sessionId = `s${++next}`; open.set(sessionId, new Map()); return Response.json({ sessionId }, { status: 201 }) }
    const me = open.get(path.split('/')[1])!
    if (shut.has(path.split('/')[1])) return Response.json({ errorCode: 'session_error' }, { status: 410 })
    if (path.endsWith('/tracks/close')) { for (const t of body.tracks!) me.delete(t.mid!); return Response.json({ tracks: body.tracks }) }
    if (path.endsWith('/renegotiate')) return Response.json({})
    const tracks = body.tracks!.map((t) => { if (t.location === 'local') return { mid: t.mid }; const mid = `m${++next}`; me.set(mid, t.sessionId!); return { mid } })
    return Response.json({ tracks, sessionDescription: { type: 'x', sdp: body.sessionDescription ? 'answer' : 'offer' }, requiresImmediateRenegotiation: !body.sessionDescription })
  })
})
afterEach(() => { vi.restoreAllMocks() })

let ask = 0
async function rtc(c: Client, a: RtcAsk) {
  const n = ++ask
  c.send({ type: 'rtc', n, ...a })
  return c.waitFor('rtc', (m) => m.n === n)
}
/** 加入并打开麦克风，返回设备编号 */
async function talk(c: Client) {
  const { vid } = await rtc(c, { op: 'join' })
  expect((await rtc(c, { op: 'push', sdp: 'offer', mid: '0' })).sdp).toBe('answer')
  return vid!
}
const pulling = () => [...open.values()].reduce((n, m) => n + m.size, 0)

describe('内置语音', () => {
  it('没开时不能加入；开了以后同在广场的互相听得到，口令不发给网页', async () => {
    const { host, players: [a, b] } = await openRoom(2)
    expect((await rtc(a, { op: 'join' })).error).toBe('off')
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice && !!m.room.canVoice)
    const va = await talk(a), vb = await talk(b)
    await a.waitFor('room', (m) => m.room.mics?.length === 2)
    expect((await rtc(a, { op: 'pull', ids: [vb, va] })).tracks?.map((t) => t.id)).toEqual([vb])
    expect((await rtc(a, { op: 'answer', sdp: 'x' })).error).toBeUndefined()
    expect(secret).toBe('Bearer test-secret')
    expect(JSON.stringify([...a.log, ...host.log])).not.toContain('test-secret')
  })

  it('走进别的地点：声音马上收回来，门外的人要也要不到；同一地点的听得到', async () => {
    const { host, players: [a, b, c] } = await openRoom(3)
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice)
    const vb = await talk(b)
    await talk(a); await talk(c)
    await rtc(a, { op: 'pull', ids: [vb] }); await rtc(c, { op: 'pull', ids: [vb] })
    expect(pulling()).toBe(2)
    b.send({ type: 'go', place: 'tavern' })
    await a.waitFor('room', (m) => m.room.remote?.at?.[1] === 'tavern')
    await a.settle()
    expect(pulling()).toBe(0)
    expect((await rtc(a, { op: 'pull', ids: [vb] })).tracks).toEqual([])
    c.send({ type: 'go', place: 'tavern' })
    await c.waitFor('room', (m) => m.room.remote?.at?.[2] === 'tavern')
    expect((await rtc(c, { op: 'pull', ids: [vb] })).tracks).toHaveLength(1)
  })

  it('第一个加入的人等了很久：第一次要声音时才开收的会话；会话被关掉就让他重新加入', async () => {
    const { host, players: [a, b] } = await openRoom(2)
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice)
    await talk(a)
    expect(open.size).toBe(1)
    const vb = await talk(b)
    expect(open.size).toBe(2)
    expect((await rtc(a, { op: 'pull', ids: [vb] })).tracks).toHaveLength(1)
    const sub = [...open.keys()].at(-1)!
    shut.add(sub)
    expect((await rtc(a, { op: 'answer', sdp: 'x' })).error).toBe('gone')
    expect((await rtc(a, { op: 'pull', ids: [vb] })).error).toBe('gone')
    await talk(a)
    expect((await rtc(a, { op: 'pull', ids: [vb] })).tracks).toHaveLength(1)
  })

  it('夜里互相听不到，说书人单独通话的那个人可以', async () => {
    const { host, players: [a, b] } = await openRoom(2)
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice)
    const va = await talk(a), vh = await talk(host)
    await talk(b)
    await rtc(b, { op: 'pull', ids: [va, vh] })
    expect(pulling()).toBe(2)
    host.send({ type: 'phase', phase: '第1夜', night: true })
    await a.waitFor('room', (m) => m.room.night)
    await a.settle()
    expect(pulling()).toBe(0)
    host.send({ type: 'call', seat: 0 })
    await a.waitFor('call', (m) => m.on)
    expect((await rtc(a, { op: 'pull', ids: [vh] })).tracks).toHaveLength(1)
    expect((await rtc(host, { op: 'pull', ids: [va] })).tracks).toHaveLength(1)
    expect((await rtc(b, { op: 'pull', ids: [va, vh] })).tracks).toEqual([])
  })

  it('断线、关掉语音：不再送；静音别人看得到', async () => {
    const { host, players: [a, b, c] } = await openRoom(3)
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice)
    await talk(a)
    const vb = await talk(b), vc = await talk(c)
    await rtc(a, { op: 'pull', ids: [vb, vc] })
    await rtc(b, { op: 'mute', off: true })
    await a.waitFor('room', (m) => !!m.room.mics?.find((x) => x.seat === 1)?.off)
    const n = a.log.length
    c.close()
    await a.waitFor('room', (m) => m.room.mics?.length === 2, n)
    await a.settle()
    expect(pulling()).toBe(1)
    host.send({ type: 'remote', on: true, voice: false })
    await a.waitFor('room', (m) => !!m.room.remote && !m.room.remote.voice)
    await a.settle()
    expect(pulling()).toBe(0)
    expect((await rtc(b, { op: 'mute', off: false })).error).toBe('off')
  })

  it('这个月的用量到了：不再让人加入', async () => {
    const { host, players: [a] } = await openRoom(1)
    host.send({ type: 'remote', on: true, voice: true })
    await a.waitFor('room', (m) => !!m.room.remote?.voice)
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
    expect(await accounts.voiceUse(VOICE_LIMIT)).toBeGreaterThanOrEqual(VOICE_LIMIT)
    expect((await rtc(a, { op: 'join' })).error).toBe('full')
  })
})
