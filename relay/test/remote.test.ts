// 线上局：地点、门锁、召集、玩家自己提名和举手、单独通话。规则见 .claude/rules/online.md
import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import type { ClientMessage, RoomInfo, RoomMessage, ServerMessage } from '../../web/src/net/protocol'
import { VOTE_STEP } from '../../web/src/game/pointer'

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
  inbox(): RoomMessage[] { return (this.log.filter((m) => m.type === 'inbox').at(-1) as { messages: RoomMessage[] } | undefined)?.messages ?? [] }
  hostMessages(): RoomMessage[] { return (this.log.filter((m) => m.type === 'host').at(-1) as { messages: RoomMessage[] } | undefined)?.messages ?? [] }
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

const remote = (c: Client) => c.room()?.remote
/** 开一局线上的，已经是第一天白天 */
async function online(seats = 4, voice = true) {
  const r = await openRoom(seats)
  r.host.send({ type: 'phase', phase: '第1天', night: false })
  r.host.send({ type: 'remote', on: true, voice })
  await r.players[0].waitFor('room', (m) => !!m.room.remote && m.room.phase === '第1天')
  return r
}
type Inside = { data: { remote: { recall?: number; poll?: { start: number } } } }
const inRoom = <T>(code: string, f: (d: Inside['data']) => T) => runInDurableObject(env.ROOM.get(env.ROOM.idFromName(code)), (o) => f((o as unknown as Inside).data))

describe('线上局', () => {
  it('只有说书人能开关；没开时去不了地点', async () => {
    const { host, players } = await openRoom(2)
    players[0].send({ type: 'remote', on: true, voice: true })
    players[0].send({ type: 'go', place: 'tavern' })
    await host.settle()
    expect(remote(host)).toBeUndefined()
    host.send({ type: 'remote', on: true, voice: false })
    expect((await players[0].waitFor('room', (m) => !!m.room.remote)).room.remote).toEqual({})
  })

  it('去地点、锁门：玩家进不去，说书人照样能进；人都走了门就开了', async () => {
    const { host, players: [a, b, c] } = await online()
    a.send({ type: 'go', place: 'tavern' })
    b.send({ type: 'go', place: 'tavern' })
    await c.waitFor('room', (m) => m.room.remote?.at?.[1] === 'tavern')
    // 不在里面的人锁不了
    c.send({ type: 'lock', on: true })
    await c.settle()
    expect(remote(c)?.locked).toBeUndefined()
    b.send({ type: 'lock', on: true })
    await c.waitFor('room', (m) => m.room.remote?.locked?.[0] === 'tavern')
    c.send({ type: 'go', place: 'tavern' })
    expect(await c.waitFor('remoteNo')).toMatchObject({ why: 'locked' })
    host.send({ type: 'go', place: 'tavern' })
    await c.waitFor('room', (m) => m.room.remote?.at?.[-1] === 'tavern')
    c.send({ type: 'go', place: 'nowhere' as never })
    for (const x of [a, b, host]) x.send({ type: 'go', place: null })
    await c.waitFor('room', (m) => !m.room.remote?.at && !m.room.remote?.locked)
    c.send({ type: 'go', place: 'tavern' })
    await host.waitFor('room', (m) => m.room.remote?.at?.[2] === 'tavern')
  })

  it('召集：到点所有人回广场；入夜、离座也会清掉', async () => {
    const { code, host, players: [a, b] } = await online()
    a.send({ type: 'go', place: 'dock' })
    b.send({ type: 'recall', on: true })
    await host.waitFor('room', (m) => m.room.remote?.at?.[0] === 'dock')
    expect(remote(host)?.recall).toBeUndefined()
    host.send({ type: 'recall', on: true })
    await a.waitFor('room', (m) => !!m.room.remote?.recall)
    b.send({ type: 'go', place: 'dock' })
    expect(await b.waitFor('remoteNo')).toMatchObject({ why: 'shut' })
    await inRoom(code, (d) => { d.remote.recall = Date.now() - 1 })
    const n = a.log.length
    await runDurableObjectAlarm(env.ROOM.get(env.ROOM.idFromName(code)))
    expect((await a.waitFor('room', () => true, n)).room.remote).toEqual({ voice: true })
    a.send({ type: 'go', place: 'dock' })
    await host.waitFor('room', (m) => m.room.remote?.at?.[0] === 'dock', n)
    host.send({ type: 'phase', phase: '第2夜', night: true })
    await host.waitFor('room', (m) => m.room.night && !m.room.remote?.at)
    b.send({ type: 'go', place: 'dock' })
    await b.settle()
    expect(remote(host)?.at).toBeUndefined()
  })

  it('开放提名：玩家提名转给说书人；提过名的、死了的、正在提名时不行', async () => {
    const { host, players: [a, b, c] } = await online()
    a.send({ type: 'nominate', to: 1 })
    await a.settle()
    expect(host.log.some((m) => m.type === 'nominate')).toBe(false)
    a.send({ type: 'go', place: 'mill' })
    await host.waitFor('room', (m) => !!m.room.remote?.at)
    host.send({ type: 'noms', noms: { from: [2], to: [3] } })
    await a.waitFor('room', (m) => !!m.room.remote?.noms && !m.room.remote.at)
    a.send({ type: 'nominate', to: 1 })
    expect(await host.waitFor('nominate')).toMatchObject({ from: 0, to: 1 })
    c.send({ type: 'nominate', to: 1 })
    expect(await c.waitFor('remoteNo')).toMatchObject({ why: 'used' })
    a.send({ type: 'nominate', to: 3 })
    expect(await a.waitFor('remoteNo')).toMatchObject({ why: 'used' })
    host.send({ type: 'trial', trial: { from: 0, to: 1 } })
    await b.waitFor('room', (m) => !!m.room.trial)
    b.send({ type: 'nominate', to: 0 })
    expect(await b.waitFor('remoteNo')).toMatchObject({ why: 'shut' })
  })

  it('计票：自己举手，指针离开就锁定；没有死人票的不能举；记下结果就收起', async () => {
    const { code, host, players: [a, b, c, d] } = await online()
    host.send({ type: 'status', alive: [true, true, false, false], deadVote: [true, true, true, false] })
    host.send({ type: 'poll', on: true })
    host.send({ type: 'trial', trial: { from: 0, to: 1 } })
    await a.waitFor('room', (m) => !!m.room.trial)
    expect(remote(a)?.poll).toBeUndefined()
    host.send({ type: 'poll', on: true })
    expect((await a.waitFor('room', (m) => !!m.room.remote?.poll)).room.remote!.poll).toMatchObject({ to: 1, order: [2, 3, 0, 1], hands: [] })
    for (const x of [a, c, d]) x.send({ type: 'hand', up: true })
    await host.waitFor('room', (m) => m.room.remote?.poll?.hands.length === 2)
    expect([...remote(host)!.poll!.hands].sort()).toEqual([0, 2])
    // 指针过了 3 号、正指着 4 号：3 号锁定了，1 号还能放下
    const n = host.log.length
    await inRoom(code, (x) => { x.remote.poll!.start = Date.now() - VOTE_STEP * 1.6 })
    c.send({ type: 'hand', up: false })
    a.send({ type: 'hand', up: false })
    await host.waitFor('room', (m) => m.room.remote?.poll?.hands.length === 1, n)
    expect(remote(host)!.poll!.hands).toEqual([2])
    host.send({ type: 'trial', trial: { from: 0, to: 1, votes: [2], count: 1, need: 1, result: 'up' } })
    await b.waitFor('room', (m) => !!m.room.trial?.votes && !m.room.remote?.poll)
  })

  it('闭眼投票：只有说书人看得到谁举了手', async () => {
    const { host, players: [a, b] } = await online()
    host.send({ type: 'trial', trial: { from: 0, to: 1 } })
    host.send({ type: 'poll', on: true, secret: true })
    await a.waitFor('room', (m) => !!m.room.remote?.poll)
    a.send({ type: 'hand', up: true })
    await host.waitFor('room', (m) => m.room.remote?.poll?.hands[0] === 0)
    await b.settle()
    expect(b.log.some((m) => m.type === 'room' && !!m.room.remote?.poll?.hands.length)).toBe(false)
  })

  it('发言：提名时申请，说书人同意才能说；单独通话只有说书人和那个人知道', async () => {
    const { host, players: [a, b, c] } = await online()
    c.send({ type: 'floor', on: true })
    await c.settle()
    expect(remote(host)?.asks).toBeUndefined()
    host.send({ type: 'trial', trial: { from: 0, to: 1 } })
    c.send({ type: 'floor', on: true })
    await host.waitFor('room', (m) => m.room.remote?.asks?.[0] === 2)
    b.send({ type: 'floor', on: true, seat: 2 })
    host.send({ type: 'floor', on: true, seat: 2 })
    await c.waitFor('room', (m) => m.room.remote?.floor?.[0] === 2)
    host.send({ type: 'phase', phase: '第2夜', night: true })
    host.send({ type: 'call', seat: 1 })
    expect(await b.waitFor('call')).toMatchObject({ on: true })
    await host.waitFor('room', (m) => m.room.remote?.call === 1)
    await a.settle()
    for (const x of [a, b]) expect(x.log.some((m) => m.type === 'room' && m.room.remote?.call !== undefined)).toBe(false)
    expect(a.log.some((m) => m.type === 'call')).toBe(false)
    host.send({ type: 'call', seat: null })
    await b.waitFor('call', (m) => !m.on)
  })

  it('单独通话：天亮、入夜自动挂断，两边都知道', async () => {
    const { host, players: [, b] } = await online()
    host.send({ type: 'phase', phase: '第2夜', night: true })
    host.send({ type: 'call', seat: 1 })
    await b.waitFor('call', (m) => m.on)
    let n = b.log.length
    host.send({ type: 'phase', phase: '第2天', night: false })
    await b.waitFor('call', (m) => !m.on, n)
    await host.waitFor('room', (m) => m.room.phase === '第2天' && m.room.remote?.call === undefined)
    // 白天接通的，入夜也挂断
    host.send({ type: 'call', seat: 1 })
    await host.waitFor('room', (m) => m.room.remote?.call === 1 && !m.room.night)
    n = b.log.length
    host.send({ type: 'phase', phase: '第3夜', night: true })
    await b.waitFor('call', (m) => !m.on, n)
  })

  it('邀请私聊：只有被邀请的人知道，锁了门也能进；人不在地点里不能邀请', async () => {
    const { host, players: [a, b, c] } = await online()
    a.send({ type: 'invite', to: 1 })
    await b.settle()
    expect(b.log.some((m) => m.type === 'invite')).toBe(false)
    a.send({ type: 'go', place: 'tavern' })
    a.send({ type: 'lock', on: true })
    a.send({ type: 'invite', to: 1 })
    expect(await b.waitFor('invite')).toMatchObject({ from: 0, place: 'tavern' })
    // 30 秒内再请一次不重复弹
    a.send({ type: 'invite', to: 1 })
    c.send({ type: 'go', place: 'tavern' })
    expect(await c.waitFor('remoteNo')).toMatchObject({ why: 'locked' })
    b.send({ type: 'go', place: 'tavern' })
    await host.waitFor('room', (m) => m.room.remote?.at?.[1] === 'tavern')
    expect(b.log.filter((m) => m.type === 'invite')).toHaveLength(1)
    for (const x of [a, c, host]) expect(x.log.some((m) => m.type === 'invite')).toBe(false)
  })

  it('不用内置语音时不能单独通话，别的照样能用；沿用房间开新的一局，开关留着', async () => {
    const { host, players: [a, b] } = await online(3, false)
    host.send({ type: 'call', seat: 1 })
    a.send({ type: 'go', place: 'forge' })
    await host.waitFor('room', (m) => m.room.remote?.at?.[0] === 'forge')
    expect(remote(host)?.call).toBeUndefined()
    expect(b.log.some((m) => m.type === 'call')).toBe(false)
    const n = host.log.length
    host.send({ type: 'reset' })
    expect((await host.waitFor('room', (m) => !m.room.seats[0].taken, n)).room.remote).toEqual({})
  })
})

describe('全员录音', () => {
  const put = (code: string, token: string, body: object) => exports.default.fetch(`${BASE}/rooms/${code}/talk`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: 'AAAA', type: 'audio/wav', phase: '第1天', ...body }),
  })
  it('各录各的：公聊写着是谁说的，在别的地点是私聊；没开始不收，停了以后手上那段还收', async () => {
    const { code, hostToken, host, players } = await openRoom(5)
    const token = async (i: number) => runInDurableObject(env.ROOM.get(env.ROOM.idFromName(code)), async (o) => (o as unknown as { data: { seats: { token: string }[] } }).data.seats[i].token)
    const a = await token(0), b = await token(1)
    host.send({ type: 'remote', on: true, voice: true })
    await host.settle()
    expect((await put(code, a, { seconds: 3, own: 'square' })).status).toBe(400)
    host.send({ type: 'remote', on: true, voice: true, rec: true })
    await players[0].waitFor('room', (m) => !!m.room.remote?.rec)
    expect((await put(code, a, { seconds: 3, own: 'square' })).status).toBe(200)
    expect((await put(code, b, { seconds: 4, own: 'here', with: [2, 1, 99] })).status).toBe(200)
    expect((await put(code, hostToken, { seconds: 5, own: 'square' })).status).toBe(200)
    const line = async (sec: number) => (await host.waitFor('talkDone', (m) => m.lines.some((l) => l.text === `转好了 ${sec} 秒`))).lines[0]
    const open = await line(3), secret = await line(4), teller = await line(5)
    expect(open.private).toBeUndefined()
    expect(open.parts).toEqual([{ text: '转好了 3 秒', who: [0] }])
    expect(secret.private).toEqual({ seat: 1, name: '玩家2', with: [2], own: true })
    expect(secret.parts).toBeUndefined()
    expect(teller.parts?.[0].who).toEqual([-1])
    // 游戏中玩家收不到文字
    expect(players[2].log.some((m) => m.type === 'talk' && m.lines.length)).toBe(false)
    // 只改内置语音以外的不影响录音；关掉录音后手上那段照收
    host.send({ type: 'remote', on: true, voice: true })
    await host.settle()
    expect(host.room()?.remote?.rec).toBeTruthy()
    host.send({ type: 'remote', on: true, voice: true, rec: false })
    await host.settle()
    expect(host.room()?.remote?.rec).toBeUndefined()
    await new Promise((r) => setTimeout(r, 1600))
    expect((await put(code, a, { seconds: 6, own: 'square' })).status).toBe(200)
  })
})
