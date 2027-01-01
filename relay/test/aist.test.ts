// AI 说书的房间：没有说书人，整局在中转里跑。AI 是假的（vitest.config.ts 的 AI_FAKE，时间走快 100 倍），几个模拟玩家照自己手机上看到的操作
import { env, exports } from 'cloudflare:workers'
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { anyReply, seeded } from '../../web/src/aist/simulate'
import type { Script, Game } from '../../web/src/aist/types'
import type { View } from '../../web/src/aist/view'
import { makeCharacter, type GameSaveData } from '../../web/src/game/types'
import type { AistOrder, AuthResult, ClientMessage, FinalInfo, PlayRecord, RoomInfo, ServerMessage } from '../../web/src/net/protocol'
import { buildRequest, failure, readAnswer } from '../src/aist'
import { googleToken } from './googleTestKey'

const BASE = 'https://relay.test'
const c = (name: string, team: string, first: number, other: number, ability: string) => makeCharacter({ id: name, name, team, firstNightOrder: first, otherNightOrder: other, ability })
const script: Script = {
  name: '测试剧本', infoOrder: [5, 8], rules: [],
  characters: [
    c('厨师', 'townsfolk', 36, 0, '在你的首个夜晚，你会得知场上邻座的邪恶玩家有多少对。'),
    c('占卜师', 'townsfolk', 38, 53, '每个夜晚，你要选择两名玩家：你会得知他们之中是否有恶魔。'),
    c('共情者', 'townsfolk', 37, 52, '每个夜晚，你会得知与你邻近的两名存活玩家中邪恶玩家的数量。'),
    c('僧侣', 'townsfolk', 0, 12, '每个夜晚*，你要选择除你以外的一名玩家：当晚恶魔的负面能力对他无效。'),
    c('士兵', 'townsfolk', 0, 0, '恶魔的负面能力对你无效。'),
    c('镇长', 'townsfolk', 0, 0, '如果只有三名玩家存活且白天没有人被处决，你的阵营获胜。'),
    c('圣徒', 'outsider', 0, 0, '如果你死于处决，你的阵营落败。'),
    c('管家', 'outsider', 39, 67, '每个夜晚，你要选择除你以外的一名玩家：明天白天，只有他投票时你才能投票。'),
    c('投毒者', 'minion', 17, 7, '每个夜晚，你要选择一名玩家：他在当晚和明天白天中毒。'),
    c('小恶魔', 'demon', 0, 24, '每个夜晚*，你要选择一名玩家：他死亡。'),
  ],
}
const KEY = { style: 'anthropic', base: 'https://ai.test', model: 'claude', key: 'good' } as const

class Phone {
  log: ServerMessage[] = []
  seat = -1
  token = ''
  private n = 0
  constructor(public ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data)) as ServerMessage
      this.log.push(m)
      if (m.type === 'seated') { this.seat = m.seat; this.token = m.seatToken }
    })
  }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)) }
  last<T extends ServerMessage['type']>(type: T) { return this.log.findLast((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined }
  get room(): RoomInfo { return this.last('room')!.room }
  get view(): View | undefined { return this.last('view')?.view }
  async until<T>(f: () => T | undefined | false | null, what = f.toString()): Promise<T> {
    for (let i = 0; i < 500; i++) {
      const got = f()
      if (got) return got
      await new Promise((r) => setTimeout(r, 10))
    }
    throw new Error(`等不到 ${what}：${JSON.stringify(this.last('room')?.room.aist)}`)
  }
  /** 做一个操作，等回音 */
  async act(input: Extract<ClientMessage, { type: 'aist' }>['input']) {
    const id = `${this.seat}-${++this.n}`
    this.send({ type: 'aist', id, input })
    return (await this.until(() => this.log.findLast((m) => m.type === 'aistDone' && m.id === id) as Extract<ServerMessage, { type: 'aistDone' }> | undefined, `回音 ${JSON.stringify(input)}`)).no
  }
}

async function phone(code: string) {
  const ws = (await exports.default.fetch(`${BASE}/rooms/${code}/ws`, { headers: { Upgrade: 'websocket' } })).webSocket
  if (!ws) throw new Error('没连上 WebSocket')
  ws.accept()
  return new Phone(ws)
}
const order = async (code: string, token: string, body: AistOrder) => {
  const res = await exports.default.fetch(`${BASE}/rooms/${code}/aist`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  return { status: res.status, ...(await res.json() as { ok?: true; error?: string }) }
}
const opened: { code: string; hostToken: string }[] = []
async function open(n: number, seated = n, ai: AistOrder & { op: 'open' } = { op: 'open', script, ai: KEY }) {
  const { code, hostToken } = await (await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: n }) })).json() as { code: string; hostToken: string }
  opened.push({ code, hostToken })
  expect(await order(code, hostToken, ai)).toMatchObject({ ok: true })
  const phones: Phone[] = []
  for (let seat = 0; seat < seated; seat++) {
    const p = await phone(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
    await p.until(() => p.seat === seat, '入座')
    phones.push(p)
  }
  return { code, hostToken, phones }
}
async function start(n: number) {
  const g = await open(n)
  await g.phones[0].until(() => g.phones[0].room.aist?.stage === 'lobby', '读完剧本')
  expect(await order(g.code, g.hostToken, { op: 'start' })).toMatchObject({ ok: true })
  await Promise.all(g.phones.map((p) => p.until(() => p.view, '发牌')))
  return g
}
const stub = (code: string) => env.ROOM.get(env.ROOM.idFromName(code))
/** 中转重启：内存里的一局没了，只剩存盘的，网页的连接还在 */
const restart = (code: string) => evictDurableObject(stub(code))
async function api<T = unknown>(path: string, token: string, body?: unknown): Promise<{ status: number; body: T }> {
  const res = await exports.default.fetch(`${BASE}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, body: await res.json() as T }
}
const login = async () => (await api<AuthResult>('/auth/google', '', { credential: await googleToken({ sub: `g-${crypto.randomUUID()}`, name: '玩家' }) })).body
async function until<T>(get: () => Promise<T>, what: string): Promise<NonNullable<T>> {
  for (let i = 0; i < 200; i++) { const v = await get(); if (v) return v; await new Promise((x) => setTimeout(x, 20)) }
  throw new Error(`等不到 ${what}`)
}
const gameOf = (code: string) => runInDurableObject(stub(code), async (_, ctx) => JSON.parse((await ctx.storage.get<string>('aistGame'))!) as Game)

const finalOf = async (code: string) => await (await exports.default.fetch(`${BASE}/rooms/${code}/final`)).json() as FinalInfo
const keyOf = (code: string) => runInDurableObject(stub(code), (_, ctx) => ctx.storage.get('aistKey'))

/** 照自己看到的操作一步，没事可做返回 false */
async function move(p: Phone, r: () => number): Promise<boolean> {
  const v = p.view!
  if (v.ask) {
    if (v.ask.understood) return (await p.act({ t: 'confirm', seat: 0, ok: true })) === null
    const g = { seats: v.seats.map((s) => ({ seen: s.alive })), script } as unknown as Game
    return (await p.act({ t: 'reply', seat: 0, reply: anyReply(g, p.seat, v.ask.ask, r) })) === null
  }
  if (v.stage === 'talk' && !v.talk!.ready.includes(p.seat)) return (await p.act({ t: 'ready', seat: 0, on: true })) === null
  if (v.stage === 'noms' && v.seats[p.seat].alive && r() < 0.5) return (await p.act({ t: 'nominate', from: 0, to: Math.floor(r() * v.seats.length) })) === null
  if (v.stage === 'speech' && [v.speech!.from, v.speech!.to].includes(p.seat) && !v.speech!.spoken.includes(p.seat)) return (await p.act({ t: 'spoken', seat: 0 })) === null
  if (v.stage === 'vote' && !v.vote!.hands.includes(p.seat) && r() < 0.7) return (await p.act({ t: 'hand', seat: 0, up: true })) === null
  return false
}
/** 大家一直玩到结束（或者 stop 说停） */
async function playOn(phones: Phone[], r: () => number, stop: () => unknown = () => false) {
  for (let i = 0; i < 3000 && !stop(); i++) {
    if (phones[0].view?.over) return
    let did = false
    for (const p of phones) { if (stop()) return; did = await move(p, r) || did }
    if (!did) await new Promise((x) => setTimeout(x, 10))
  }
  if (!stop() && !phones[0].view?.over) throw new Error(`没玩完：${phones[0].view?.stage} ${phones[0].view?.n}`)
}

afterEach(async () => { for (const g of opened.splice(0)) await order(g.code, g.hostToken, { op: 'close' }) })

describe('AI 说书：开房和开始', () => {
  it('入夜、天亮、开始提名：每个阶段给每个座位提醒一次', async () => {
    const { code, phones } = await start(5)
    const calls: string[] = []
    await runInDurableObject(stub(code), (room) => {
      const host = room as unknown as { notify(data: unknown, seat: number, kind?: string): void }, old = host.notify.bind(host)
      host.notify = (data, seat, kind) => { if (kind) calls.push(`${kind}${seat}`); old(data, seat, kind) }
    })
    await playOn(phones, seeded(120), () => calls.filter((x) => x.startsWith('noms')).length)
    expect(calls).toEqual([...phones.map((_, i) => `day${i}`), ...phones.map((_, i) => `noms${i}`)])
    // 有人提名、投完票再回到提名，不再提醒
    expect(await phones[0].act({ t: 'nominate', from: 0, to: 1 })).toBeNull()
    await playOn(phones, () => 0.99, () => calls.length > 10)
    expect(calls.slice(10)).toEqual(phones.map((_, i) => `night${i}`))
  })

  it('剧本读完、坐满了才能开始；别人没有房主口令，什么也做不了', async () => {
    const { code, hostToken, phones: [a] } = await open(5, 4)
    expect((await order(code, 'x', { op: 'start' })).status).toBe(403)
    await a.until(() => a.room.aist?.stage === 'lobby', '读完剧本')
    expect(a.last('table')!.plans.map((p) => p.role)).toEqual(script.characters.map((x) => x.name))
    expect(await order(code, hostToken, { op: 'start' })).toMatchObject({ error: '仍有座位空缺，请等待玩家入座或减少人数' })
    expect(await order(code, hostToken, { op: 'seats', count: 4 })).toMatchObject({ error: 'AI 说书支持 5 至 15 人' })
    expect(await order(code, hostToken, { op: 'seats', count: 6 })).toMatchObject({ ok: true })
    await a.until(() => a.room.seats.length === 6)
  })

  it('剧本里角色的标记发给玩家，笔记里的魔典要用', async () => {
    const [a] = script.characters
    const { phones } = await open(5, 1, { op: 'open', script: { ...script, reminders: { [a.name]: ['中毒', '死亡'] } }, ai: KEY })
    await phones[0].until(() => phones[0].last('script')?.script?.characters.some((x) => x.name === a.name && x.reminders?.join() === '中毒,死亡'), '收到标记')
  })

  it('角色缺了字段的剧本照样能读', async () => {
    const bare = { ...script, characters: script.characters.map(({ name, team, ability, firstNightOrder, otherNightOrder }) => ({ name, team, ability, firstNightOrder, otherNightOrder })) } as unknown as Script
    const { phones } = await open(5, 1, { op: 'open', script: bare, ai: KEY })
    await phones[0].until(() => phones[0].room.aist?.stage === 'lobby', '读完剧本')
  })

  it('要听玩家说话的角色不配进本局，读剧本时就告诉大家；去掉以后不够配的才不收', async () => {
    const { code, hostToken } = await open(5, 0)
    const mad = { ...script, characters: [...script.characters, c('洗脑师', 'minion', 18, 8, '每个夜晚，你要选择一名玩家和一个善良角色。他明天白天和夜晚需要“疯狂”地证明自己是这个角色，不然他可能被处决。')] }
    const only = { ...mad, characters: mad.characters.filter((x) => x.name !== '投毒者') }
    expect(await order(code, hostToken, { op: 'open', script: only, ai: KEY })).toMatchObject({ error: 'AI 说书暂不支持此剧本' })
    const g = await open(5, 5, { op: 'open', script: mad, ai: KEY }), [p] = g.phones
    await p.until(() => p.room.aist?.stage === 'lobby', '读完剧本')
    expect(p.room.aist!.cannot).toEqual(['洗脑师'])
    expect(await order(g.code, g.hostToken, { op: 'start' })).toMatchObject({ ok: true })
    await p.until(() => p.view, '发牌')
    expect(p.view!.excluded).toEqual(['洗脑师'])
    expect(JSON.stringify((await gameOf(g.code)).script.characters)).not.toContain('洗脑师')
    expect(await order(code, hostToken, { op: 'open', script, ai: { ...KEY, base: 'http://ai.test' } })).toMatchObject({ error: 'AI 设置不正确，请检查接口地址、模型和 Key' })
  })

  it('去掉做不到的角色以后，人数配不够不能开始', async () => {
    // 两个爪牙里只剩一个，10 人局要两个
    const list = [...script.characters.filter((x) => x.team !== 'townsfolk'), ...Array.from({ length: 8 }, (_, i) => c(`镇民${i}`, 'townsfolk', 0, 0, '恶魔的负面能力对你无效。')), c('洗脑师', 'minion', 18, 8, '他明天需要“疯狂”地证明自己是这个角色。')]
    const { code, hostToken, phones } = await open(10, 1, { op: 'open', script: { ...script, characters: list }, ai: KEY })
    await phones[0].until(() => phones[0].room.aist?.stage === 'lobby', '读完剧本')
    expect(await order(code, hostToken, { op: 'start' })).toMatchObject({ error: '可用角色不足，请减少人数或更换剧本' })
    await order(code, hostToken, { op: 'seats', count: 7 })
    expect(await order(code, hostToken, { op: 'start' })).toMatchObject({ error: '仍有座位空缺，请等待玩家入座或减少人数' })
  })

  it('房主口令不能用说书人的身份连上来，也看不到别人的身份', async () => {
    const { code, hostToken, phones } = await start(5)
    const spy = await phone(code)
    spy.send({ type: 'hello', hostToken })
    await spy.until(() => spy.last('error') ?? spy.last('kicked'), '拒绝')
    expect(spy.log.some((m) => m.type === 'host' || m.type === 'view')).toBe(false)
    const g = await gameOf(code)
    for (const p of phones) {
      const text = JSON.stringify(p.log.filter((m) => m.type !== 'table' && m.type !== 'script'))
      expect(p.view!.card).toBe(g.seats[p.seat].card)
      expect(text).not.toContain('"marks"')
      expect(text).not.toContain('"rulings"')
      expect(text).not.toContain('"bluffs"')
    }
    // Key 不发给任何人
    expect(JSON.stringify(phones.map((p) => p.log))).not.toContain(KEY.key)
  })

  it('开始以后不能换座位，离开了能坐回来', async () => {
    const { code, phones } = await start(5)
    phones[1].send({ type: 'claim', seat: 3, name: '玩家2' })
    await new Promise((r) => setTimeout(r, 60))
    expect(phones[1].seat).toBe(1)
    const again = await phone(code)
    again.send({ type: 'hello', seatToken: phones[1].token })
    await again.until(() => again.view, '接着看到自己的')
    expect(again.view!.card).toBe(phones[1].view!.card)
  })
})

describe('AI 说书：玩一局', () => {
  it('从第一夜玩到结束，战绩和说书人的局一样结算', async () => {
    const { phones } = await start(7)
    await playOn(phones, seeded(120))
    const p = phones[0], room = await p.until(() => (p.room.ended ? p.room : null), '结算')
    expect(room.aist!.stage).toBe('over')
    expect(room.ended!.results).toHaveLength(7)
    expect(p.view!.reveal!.seats).toHaveLength(7)
    expect(room.seats.every((s) => s.taken)).toBe(true)
    // 评 MVP 和正常的一样
    p.send({ type: 'mvpVote', seat: 2 })
    await p.until(() => p.last('mvpPick')?.seat === 2, 'MVP')
    // 房主的 AI 自动写复盘，大家都收得到，写完 Key 就删了
    const v = p.room.ended!.version
    await p.until(() => p.room.aist!.recap === undefined, '复盘写完')
    const final = await finalOf(opened[0].code)
    expect(final.recap).toMatchObject({ winner: room.ended!.winner === 'evil' ? '邪恶' : '善良', headline: '测试复盘' })
    expect(final.recapBy).toBeUndefined()
    expect(p.room.ended!.version).toBeGreaterThanOrEqual(v)
    expect(await keyOf(opened[0].code)).toBeUndefined()
  }, 60_000)

  it('每走几步就重启一次，照样接着玩到结束', async () => {
    const { code, phones } = await start(5), r = seeded(7)
    for (let i = 0; i < 12 && !phones[0].view!.over; i++) {
      let steps = 0
      await playOn(phones, r, () => ++steps > 6)
      await restart(code)
      // 重启后没有人操作：闹钟叫醒，接着判没判完的、把到点的往下走
      await runDurableObjectAlarm(stub(code))
    }
    await playOn(phones, r)
    await phones[0].until(() => phones[0].room.ended, '结算')
  }, 60_000)

  it('房主提前结束：照宣布的一方结算', async () => {
    const { code, hostToken, phones: [p] } = await start(5)
    expect(await order(code, hostToken, { op: 'end', side: 'evil' })).toMatchObject({ ok: true })
    await p.until(() => p.room.ended, '结算')
    expect(p.room.ended!.winner).toBe('evil')
    expect(p.room.ended!.results.filter(Boolean)).toHaveLength(2)
    expect(await order(code, hostToken, { op: 'end', side: 'good' })).toMatchObject({ error: '对局未在进行' })
    // 第一夜就结束的不写复盘，Key 马上删
    expect(p.room.aist!.recap).toBeUndefined()
    expect(await keyOf(code)).toBeUndefined()
  })
})

describe('AI 说书：结束后写复盘', () => {
  /** 玩到第一个白天，再由房主结束 */
  const day = async () => {
    const g = await start(5), p = g.phones[0]
    await playOn(g.phones, seeded(120), () => p.view?.phase === 'day')
    return { ...g, p, end: () => order(g.code, g.hostToken, { op: 'end', side: 'good' }) }
  }
  const upload = async (code: string, p: Phone) => (await exports.default.fetch(`${BASE}/rooms/${code}/recap`, { method: 'POST', headers: { Authorization: `Bearer ${p.token}` }, body: JSON.stringify({ summary: '试' }) })).status

  it('没写成：删掉 Key，玩家可以用自己的 AI 生成', async () => {
    const { code, p, end } = await day()
    await runInDurableObject(stub(code), (_, ctx) => ctx.storage.put('aistKey', { ...KEY, key: 'bad' }))
    await end()
    await p.until(() => p.room.aist!.recap === 'failed', '写失败')
    expect(p.room.aist!.stuck).toBeUndefined()
    expect(await keyOf(code)).toBeUndefined()
    expect(await upload(code, p)).toBe(200)
    await p.until(() => p.room.ended?.recapBy, '玩家生成的复盘')
  })

  /** 开着的房间、关掉了的房间各一次 */
  it.each([['房间还开着', true], ['房间已经没了', false]])('退出房间以后在战绩里补 AI 复盘（%s）', async (_name, live) => {
    const { code, phones, p, end } = await day()
    const users = await Promise.all([0, 1, 2].map(() => login()))
    for (const i of [0, 1]) {
      phones[i].send({ type: 'account', token: users[i].token })
      await phones[i].until(() => phones[i].last('account')?.username, '登录')
    }
    expect(await p.act({ t: 'group', name: '密谋', seats: [1] })).toBeFalsy()
    await p.until(() => p.view!.groups.length, '拉群')
    await p.act({ t: 'chat', group: p.view!.groups[0].id, text: '你是谁' })
    await runInDurableObject(stub(code), (_, ctx) => ctx.storage.put('aistKey', { ...KEY, key: 'bad' }))
    await end()
    await p.until(() => p.room.aist!.recap === 'failed', '写失败')
    for (const x of phones) x.send({ type: 'countVote', yes: true })
    await p.until(() => p.room.ended!.count!.result, '计入战绩')
    const [me, mate, other] = users
    const play = await until(async () => (await api<PlayRecord[]>('/me/plays', me.token)).body[0], '记进战绩')
    expect(play).toMatchObject({ aist: true, playName: script.name, winner: 'good' })
    const url = `/me/plays/${play.gameId}`
    // 存的比说书人带的局全：写复盘要的角色能力、伪装都在
    const saved = (await api<FinalInfo>(url, me.token)).body, game = saved.game as GameSaveData
    expect(saved).toMatchObject({ aist: true, noHost: true, count: { yes: 3, no: 0 } })
    // 判定跟着战绩存，房间没了也看得到
    expect(saved.rulings!.length).toBeGreaterThan(0)
    expect(game.playableCharacters.map((c) => c.ability)).toEqual(script.characters.map((c) => c.ability))

    // 上线前打的局：战绩里没有判定，房间还在就补得上
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
    await accounts.removePlayChats(play.gameId)
    const store = env.USERDATA.get(env.USERDATA.idFromName(me.user.id)), { rulings, ...bare } = saved
    await store.replacePlay((await store.rawPlays())[0], JSON.stringify(bare))
    expect((await api<FinalInfo>(url, me.token)).body.rulings).toBeUndefined()
    expect((await api<{ changed: string[] }>(`/admin/plays/${play.gameId}/rulings`, 'test-admin', {})).body).toMatchObject({ changed: { length: 2 }, groups: 1 })
    expect((await api<FinalInfo>(url, me.token)).body).toEqual({ ...bare, rulings })

    // 站长后台的列表认得出是 AI 说书的
    await api('/admin/owners', 'test-admin', { id: other.user.id, on: true })
    const list = (await api<{ plays: { gameId: string; aist?: boolean }[] }>('/me/owner/games', other.token)).body
    expect(list.plays.find((x) => x.gameId === play.gameId)).toMatchObject({ aist: true })
    expect((await api(`${url}/recap`, other.token)).status).toBe(200)
    await api('/admin/owners', 'test-admin', { id: other.user.id, on: false })
    expect((await api(`${url}/recap`, other.token)).status).toBe(404)

    // 改胜负：房间里的一起改，之后补复盘再记一遍战绩也不会变回去
    expect((await api(`/admin/plays/${play.gameId}/winner`, 'test-admin', { winner: 'evil' })).status).toBe(200)
    await p.until(() => p.room.ended!.winner === 'evil', '房间里改了胜负')
    if (!live) { await runInDurableObject(stub(code), (_, ctx) => ctx.storage.deleteAll()); await restart(code) }

    expect((await api(`${url}/recap`, me.token)).status).toBe(200)
    expect((await api(`${url}/recap`, me.token, { recap: '不是复盘' })).status).toBe(400)
    expect((await api(`${url}/recap`, me.token, { recap: { summary: '补的' } })).status).toBe(200)
    expect((await api(`${url}/recap`, mate.token, { recap: { summary: '又一份' } })).status).toBe(409)
    for (const u of [me, mate]) {
      expect((await api<FinalInfo>(url, u.token)).body).toMatchObject({ winner: 'evil', recap: { summary: '补的' }, noHost: true })
      expect((await api<PlayRecord[]>('/me/plays', u.token)).body[0].winner).toBe('evil')
    }
    if (live) await p.until(() => p.room.ended?.recapBy?.seat === 0, '房间里的人也收到')
    // 群聊只给站长，房间没了也在；玩家自己打开的没有。打了这局的账号都删了才清掉
    await api('/admin/owners', 'test-admin', { id: other.user.id, on: true })
    const whole = async () => (await api<FinalInfo>(`/me/owner/plays/${play.gameId}?uid=${me.user.id}`, other.token)).body.game as GameSaveData
    expect((await whole()).groupChats).toMatchObject([{ name: '密谋', messages: [{ from: 0, text: '你是谁' }] }])
    expect(JSON.stringify((await api<FinalInfo>(url, me.token)).body)).not.toContain('你是谁')
    await api('/admin/owners', 'test-admin', { id: other.user.id, on: false })
    await accounts.deleteUser(mate.user.id)
    expect(await accounts.playChats(play.gameId)).not.toBeNull()
    await accounts.deleteUser(me.user.id)
    expect(await accounts.playChats(play.gameId)).toBeNull()
  }, 60_000)

  it('写到一半中转重启：接着写；正在写时玩家不能再传一份', async () => {
    const { code, p, end } = await day()
    await runInDurableObject(stub(code), (room) => { (room as unknown as { aist: { write: unknown } }).aist.write = () => new Promise(() => {}) })
    await end()
    await p.until(() => p.room.aist!.recap === 'busy', '正在写')
    expect(await upload(code, p)).not.toBe(200)
    await restart(code)
    await runDurableObjectAlarm(stub(code))
    await p.until(() => p.room.aist!.recap === undefined, '重启后写完')
    expect((await finalOf(code)).recap).toMatchObject({ winner: '善良' })
  })

  it('流式收：断了再来，太长先总结录音', async () => {
    const { code, p, end } = await day()
    const asks: { stream?: boolean; max_tokens: number; system: string }[] = []
    const sse = (text: string, stop = 'end_turn') => new Response([
      { type: 'content_block_delta', delta: { type: 'text_delta', text } }, ...(stop ? [{ type: 'message_delta', delta: { stop_reason: stop } }] : []),
    ].map((x) => `data: ${JSON.stringify(x)}\n\n`).join(''))
    const replies = [
      () => new Response('{"error":{"message":"overloaded"}}', { status: 529 }),
      () => new Response('{"error":{"message":"prompt is too long: 250000 tokens > 200000 maximum"}}', { status: 400 }),
      () => sse('1号说自己是厨师'),
      () => sse('不是 JSON'),
      () => sse('{"headline":"重写好了"}'),
    ]
    await runInDurableObject(stub(code), async (room, ctx) => {
      (room as unknown as { aist: { fake: unknown } }).aist.fake = null
      await ctx.storage.put('talkText', [{ at: Date.now(), phase: '第1天 白天', text: '我是厨师' }])
    })
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => { asks.push(JSON.parse(String(init!.body))); return replies[asks.length - 1]() })
    try {
      await end()
      await p.until(() => p.room.aist!.recap === undefined && p.room.ended, '写完')
    } finally { spy.mockRestore() }
    expect(asks).toHaveLength(5)
    expect(asks.every((x) => x.stream)).toBe(true)
    expect(asks.map((x) => x.max_tokens)).toEqual([32000, 32000, 8000, 32000, 32000])
    expect((await finalOf(code)).recap).toMatchObject({ headline: '重写好了' })
  })
})

describe('AI 说书：等人和断线', () => {
  it('房主可以不等没作答的人；别人不能，没在等谁时也不行', async () => {
    const { code, hostToken, phones } = await start(7), p = phones[0]
    await p.until(() => phones.some((x) => x.view!.ask), '夜里有人被叫')
    expect(await order(code, 'x', { op: 'skip' })).toMatchObject({ error: '无权操作此房间' })
    for (let i = 0; i < 40 && p.view!.phase === 'night'; i++) {
      await p.until(() => phones.some((x) => x.view!.ask) || p.view!.phase !== 'night', '下一个')
      if (p.view!.phase === 'night') await order(code, hostToken, { op: 'skip' })
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(p.view!.phase).toBe('day')
    expect((await gameOf(code)).log.some((e) => e.k === 'reply' && !e.reply.skipped)).toBe(false)
  }, 30_000)

  it('断线重连后把没收到回音的再发一次：只做一次，照样回结果', async () => {
    const { code, phones } = await start(5), r = seeded(9)
    await playOn(phones, r, () => phones[0].view!.stage === 'talk')
    const p = phones[0], id = 'same', input = { t: 'dm', seat: 0, text: '占卜师能选自己吗' } as const
    p.send({ type: 'aist', id, input })
    p.send({ type: 'aist', id, input })
    await p.until(() => p.log.filter((m) => m.type === 'aistDone' && m.id === id).length === 2, '两次回音')
    // 换一条连接再发也一样
    const again = await phone(code)
    again.send({ type: 'hello', seatToken: p.token })
    await again.until(() => again.seat === 0, '坐回去')
    again.send({ type: 'aist', id, input })
    await again.until(() => again.log.some((m) => m.type === 'aistDone' && m.id === id && m.no === null), '新连接的回音')
    await again.until(() => again.view!.mail.some((m) => m.from === 'st'), '说书人回复')
    expect(again.view!.mail.filter((m) => m.from !== 'st')).toHaveLength(1)
  }, 30_000)
})

describe('AI 说书：AI 出错', () => {
  it('Key 无效就停下来，换一个接着跑，不丢进度', async () => {
    const { code, hostToken, phones } = await start(5)
    await runInDurableObject(stub(code), (_, ctx) => ctx.storage.put('aistKey', { ...KEY, key: 'bad' }))
    const p = phones[0], n = p.view!.n
    await playOn(phones, seeded(4), () => p.room.aist?.stuck)
    expect(p.room.aist!.stuck).toBe('key')
    // 停着的时候重启，也停着，不再发请求
    await restart(code)
    await runDurableObjectAlarm(stub(code))
    await new Promise((r) => setTimeout(r, 60))
    expect(p.room.aist!.stuck).toBe('key')
    expect(await order(code, hostToken, { op: 'retry', ai: KEY })).toMatchObject({ ok: true })
    await p.until(() => !p.room.aist!.stuck, '接着跑')
    await playOn(phones, seeded(5), () => p.view!.n > n || p.view!.over)
  }, 30_000)

  it('读剧本时停住，能换剧本重来', async () => {
    const { code, hostToken, phones: [p] } = await open(5, 1, { op: 'open', script, ai: { ...KEY, key: 'bad' } })
    await p.until(() => p.room.aist?.stuck === 'key', '停住')
    expect(await order(code, hostToken, { op: 'open', script: { ...script, name: '另一个' }, ai: KEY })).toMatchObject({ ok: true })
    await p.until(() => p.room.aist?.stage === 'lobby' && !p.room.aist.stuck, '读完剧本')
    expect(p.last('table')!.script.name).toBe('另一个')
  })

  it('读剧本超时：马上停下来，不默默重试；重启后重试只读没读好的', async () => {
    const { code, hostToken } = await (await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 5 }) })).json() as { code: string; hostToken: string }
    opened.push({ code, hostToken })
    // 这一个房间不用假的 AI，真的发请求，请求由下面回
    const unfake = () => runInDurableObject(stub(code), (room) => { (room as unknown as { aist: { fake: unknown } }).aist.fake = null })
    await unfake()
    const real = globalThis.fetch, asked: string[] = []
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const text = String((JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages[0].content), mine = /只写这 \d+ 个角色的处理方式：(.*?)。/.exec(text)![1].split('、')
      asked.push(mine[0])
      if (asked.length === 2) throw new DOMException('timeout', 'TimeoutError')
      return Response.json({ content: [{ type: 'text', text: JSON.stringify({ roles: mine.map((role) => ({ role, note: `读过${role}` })) }) }] })
    }) as typeof fetch
    try {
      const p = await phone(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat: 0, name: '房主' })
      expect(await order(code, hostToken, { op: 'open', script, ai: KEY })).toMatchObject({ ok: true })
      await p.until(() => p.room.aist?.stuck === 'slow' && p.room.aist.read?.[0], '停住')
      expect(p.room.aist).toMatchObject({ stage: 'read', read: [5, 10] })
      expect(asked).toEqual(['厨师', '镇长'])
      await restart(code)
      await unfake()
      await runDurableObjectAlarm(stub(code))
      expect(asked).toHaveLength(2)
      expect(await order(code, hostToken, { op: 'retry', ai: KEY })).toMatchObject({ ok: true })
      await p.until(() => p.room.aist?.stage === 'lobby', '读完剧本')
      expect(p.room.aist).not.toHaveProperty('read')
      const plans = p.last('table')!.plans
      expect(plans.map((x) => x.role)).toEqual(script.characters.map((x) => x.name))
      expect(plans.every((x) => x.note === `读过${x.role}`)).toBe(true)
      expect(asked).toEqual(['厨师', '镇长', '镇长'])
    } finally { globalThis.fetch = real }
  })

  it('服务商的错误分得清：Key、余额、模型名、暂时的', () => {
    expect(failure(401, '')).toEqual({ why: 'key', now: true })
    expect(failure(400, 'Your credit balance is too low')).toEqual({ why: 'money', now: true })
    expect(failure(429, '{"error":{"code":"insufficient_quota"}}')).toEqual({ why: 'money', now: true })
    expect(failure(404, 'model not found')).toEqual({ why: 'bad', now: true })
    expect(failure(429, 'rate limited')).toEqual({ why: 'down', now: false })
    expect(failure(529, 'overloaded')).toEqual({ why: 'down', now: false })
  })

  it('两种接口的请求和回复', () => {
    const q = { kind: 'judge' as const, system: '规则', messages: [{ role: 'user' as const, text: '判一下' }] }
    const a = buildRequest({ ...KEY, base: 'https://api.anthropic.com', model: 'claude-opus-5' }, q)
    expect(a.url).toBe('https://api.anthropic.com/v1/messages')
    expect(a.body).toMatchObject({ output_config: { effort: 'medium' }, messages: [{ role: 'user', content: '判一下' }] })
    expect(buildRequest({ ...KEY, model: 'x' }, q).body).not.toHaveProperty('output_config')
    const o = buildRequest({ style: 'openAI', base: 'https://api.deepseek.com', model: 'm', key: 'k' }, q)
    expect(o.url).toBe('https://api.deepseek.com/chat/completions')
    expect(o.body).toMatchObject({ max_tokens: 16_000, messages: [{ role: 'system', content: '规则' }, { role: 'user' }] })
    expect(readAnswer('anthropic', { content: [{ type: 'thinking' }, { type: 'text', text: '好' }], usage: { input_tokens: 5, cache_read_input_tokens: 90, output_tokens: 2 } })).toEqual({ text: '好', in: 95, out: 2 })
    expect(readAnswer('openAI', { choices: [{ message: { content: '好' } }], usage: { prompt_tokens: 9, completion_tokens: 1 } })).toEqual({ text: '好', in: 9, out: 1 })
  })
})

describe('AI 说书：录公聊', () => {
  const chunk = (code: string, token: string, body: object) => exports.default.fetch(`${BASE}/rooms/${code}/talk`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ audio: btoa('0120'.repeat(50)), type: 'audio/wav', seconds: 20, phase: '第1天', at: 1000, id: crypto.randomUUID(), ...body }),
  })
  it('白天同时只有一台能录公聊，入夜自动停；没在录的传不上来', async () => {
    const { code, phones } = await start(5), [a, b] = phones
    a.send({ type: 'recording', on: true })
    await new Promise((r) => setTimeout(r, 40))
    expect(a.room.aist!.recorder).toBeUndefined()
    await playOn(phones.slice(0, 5), seeded(9), () => a.view!.stage === 'talk')
    a.send({ type: 'recording', on: true })
    await b.until(() => b.room.aist!.recorder === 0, '1 号在录')
    b.send({ type: 'recording', on: true })
    await new Promise((r) => setTimeout(r, 40))
    expect(b.room.aist!.recorder).toBe(0)
    expect((await chunk(code, a.token, { public: true })).status).toBe(200)
    expect((await chunk(code, b.token, { public: true })).status).toBe(409)
    // 私聊照旧，谁都能录
    expect((await chunk(code, b.token, { with: [2] })).status).toBe(200)
    await playOn(phones, seeded(9), () => a.view!.stage === 'night')
    await b.until(() => b.room.aist!.recorder === undefined, '入夜停了')
    const said = () => runInDurableObject(stub(code), async (_, ctx) => (await ctx.storage.get<{ private?: object }[]>('talkText')) ?? [])
    await vi.waitFor(async () => expect((await said()).map((l) => !!l.private).sort()).toEqual([false, true]), 3000)
  }, 30_000)
})

describe('AI 说书：中途加入', () => {
  const guests = [c('官员', 'traveler', 1, 1, '每个夜晚，你要选择除你以外的一名玩家：明天白天，他的投票算作三票。'), c('枪手', 'traveler', 0, 0, '每个白天，当首次投票被统计后，你可以选择一名刚投过票的玩家：他死亡。')]
  const party = { ...script, travelers: guests }

  it('旁观直接看得到魔典、夜晚顺序和记录，跟着对局更新；玩家收不到魔典，看得到谁在旁观；看过的人这一局不能再入座', async () => {
    const { code, hostToken, phones } = await open(5)
    const w = await phone(code)
    w.send({ type: 'hello' })
    const token = crypto.randomUUID()
    w.send({ type: 'watch', name: '路人', token })
    // 开始以前没有魔典，也不算看过
    expect((await w.until(() => w.last('live'), '旁观'))).toMatchObject({ grimoire: null, story: null })
    expect(w.room.watchGrimoire).toBe(true)
    const watchers = () => phones[0].room.spectators?.map(({ name, online, left }) => ({ name, online: !!online, left: !!left }))
    await phones[0].until(() => watchers()?.length === 1, '玩家看到旁观的人')
    expect(watchers()).toEqual([{ name: '路人', online: true, left: false }])
    expect(JSON.stringify(phones[0].room.spectators)).not.toContain(token)
    await phones[0].until(() => phones[0].room.aist?.stage === 'lobby', '读完剧本')
    expect(await order(code, hostToken, { op: 'start' })).toMatchObject({ ok: true })
    const live = await w.until(() => { const m = w.last('live'); return m?.grimoire && m }, '魔典')
    const g = await gameOf(code)
    expect(live.grimoire!.seats.map((s) => s.role.name)).toEqual(g.seats.map((s) => s.card))
    expect(live.grimoire!.bluffs).toHaveLength(g.bluffs.length)
    expect(live.story).toMatchObject({ firstNight: true, alive: [true, true, true, true, true] })
    expect(live.story!.night.length).toBeGreaterThan(0)
    const seats = phones.map((p) => p.seat)
    // 有人作答，记录跟着多；同一条的编号不变
    const asked = await phones[0].until(() => phones.find((p) => p.view?.ask), '有人被唤醒')
    await w.until(() => w.last('live')?.story?.awake === asked.seat, '写着正在唤醒谁')
    const count = w.last('live')!.story!.logs.length
    expect(await asked.act({ t: 'reply', seat: 0, reply: anyReply(await gameOf(code), asked.seat, asked.view!.ask!.ask, seeded(120)) })).toBeNull()
    const more = (await w.until(() => { const m = w.last('live'); return (m?.story?.logs.length ?? 0) > count && m }, '记录变多')).story!.logs
    expect(more.map((l) => l.id)).toEqual(more.map((_, i) => String(i)))
    for (const p of phones) expect(p.log.some((m) => m.type === 'live')).toBe(false)
    // 不旁观了，想坐空出来的座位、想中途加入都不行；没旁观过的可以
    phones[4].send({ type: 'leave' })
    await w.until(() => !w.room.seats[4].taken, '空出一个座位')
    w.send({ type: 'claim', seat: seats[4], name: '路人' })
    await w.until(() => w.log.findLast((m) => m.type === 'error' && m.message === '已旁观本局，无法入座'), '旁观着入座')
    w.send({ type: 'unwatch' })
    // 走了，玩家照样看得到他看过
    await phones[0].until(() => watchers()?.[0]?.left, '看过的人走了')
    expect(watchers()).toEqual([{ name: '路人', online: false, left: true }])
    const again = await phone(code)
    again.send({ type: 'hello' })
    again.send({ type: 'claim', seat: seats[4], name: '路人', watchToken: token })
    await again.until(() => again.last('error'), '换个连接入座')
    again.send({ type: 'join', name: '路人', watchToken: token })
    await again.until(() => again.log.filter((m) => m.type === 'error').length === 2, '中途加入')
    expect(again.seat).toBe(-1)
    // 重启以后再来旁观，照样看得到
    await restart(code)
    again.send({ type: 'watch', name: '路人', token })
    await again.until(() => again.last('live')?.grimoire, '再来旁观')
    await phones[0].until(() => watchers()?.length === 1 && !watchers()![0].left, '又在旁观')
    const other = await phone(code)
    other.send({ type: 'hello' })
    other.send({ type: 'claim', seat: seats[4], name: '玩家5' })
    await other.until(() => other.seat === seats[4], '别人能坐')
  })

  it('开始以后来的人多一个座位，拿到旅行者角色；大家都看得到角色，看不到阵营；结算把他算进去', async () => {
    const { code, hostToken, phones } = await open(5, 5, { op: 'open', script: party, ai: KEY })
    await phones[0].until(() => phones[0].room.aist?.stage === 'lobby', '读完剧本')
    const guest = await phone(code)
    guest.send({ type: 'hello' })
    await guest.until(() => guest.last('room'), '房间')
    // 还没开始，照平常的办法入座
    guest.send({ type: 'join', name: '小明' })
    await guest.until(() => guest.last('error'), '拒绝')
    expect(guest.seat).toBe(-1)
    await order(code, hostToken, { op: 'start' })
    await Promise.all(phones.map((p) => p.until(() => p.view, '发牌')))
    await guest.until(() => guest.room.aist?.join, '能加入')
    guest.send({ type: 'join', name: '小明' })
    await guest.until(() => guest.seat === 5, '入座')
    expect(guest.room.seats).toHaveLength(6)
    expect(guest.room.alive).toHaveLength(6)
    const r = seeded(120)
    await playOn(phones, r, () => guest.view?.card)
    expect(guests.map((x) => x.name)).toContain(guest.view!.card)
    expect(guest.view!.side).toBeTruthy()
    const { view } = phones[0]
    expect(view!.seats[5].traveler).toBe(guest.view!.card)
    expect(view!.log.find((e) => e.k === 'join')).not.toHaveProperty('side')
    await phones[0].until(() => phones[0].last('script')?.script?.travelerSeats === 1, '默认配置减掉旅行者')
    expect(phones[0].last('table')!.plans.map((p) => p.role)).toContain(guest.view!.card)
    // 中转重启以后还在
    await restart(code)
    expect(await order(code, hostToken, { op: 'end', side: 'good' })).toMatchObject({ ok: true })
    const room = await guest.until(() => (guest.room.ended ? guest.room : null), '结算')
    expect(room.ended!.results).toHaveLength(6)
    expect(room.ended!.results[5]).toBe(guest.view!.side !== 'evil')
    expect(room.aist!.join).toBeUndefined()
  }, 30_000)

  it('夜里来了又走：座位收回，不影响这一局', async () => {
    const { code, hostToken, phones } = await open(5, 5, { op: 'open', script: party, ai: KEY })
    await phones[0].until(() => phones[0].room.aist?.stage === 'lobby', '读完剧本')
    await order(code, hostToken, { op: 'start' })
    await Promise.all(phones.map((p) => p.until(() => p.view, '发牌')))
    const guest = await phone(code)
    guest.send({ type: 'hello' })
    await guest.until(() => guest.last('room')?.room.aist?.join, '能加入')
    if (phones[0].view!.phase !== 'night') return
    guest.send({ type: 'join', name: '小明' })
    await guest.until(() => guest.view?.joining, '等着')
    guest.send({ type: 'leave' })
    await phones[0].until(() => phones[0].room.seats.length === 5, '座位收回')
    await playOn(phones, seeded(120), () => phones[0].view?.phase === 'day')
    expect((await gameOf(code)).seats).toHaveLength(5)
  }, 30_000)
})

describe('AI 说书：计不计入战绩', () => {
  /** 五个人都登录了，房主提前结束 */
  async function ended() {
    const g = await open(5)
    const tokens: string[] = []
    for (const p of g.phones) {
      const credential = await googleToken({ sub: `g-${crypto.randomUUID()}`, name: `玩家${p.seat + 1}` })
      const { token } = await (await exports.default.fetch(`${BASE}/auth/google`, { method: 'POST', body: JSON.stringify({ credential }) })).json() as AuthResult
      p.send({ type: 'account', token })
      await p.until(() => p.last('account'), '登录')
      tokens.push(token)
    }
    await g.phones[0].until(() => g.phones[0].room.aist?.stage === 'lobby', '读完剧本')
    await order(g.code, g.hostToken, { op: 'start' })
    await Promise.all(g.phones.map((p) => p.until(() => p.view, '发牌')))
    await order(g.code, g.hostToken, { op: 'end', side: 'evil' })
    await Promise.all(g.phones.map((p) => p.until(() => p.room.ended, '结算')))
    const vote = async (seat: number, yes: boolean) => {
      const p = g.phones[seat], from = p.log.length
      p.send({ type: 'countVote', yes })
      await p.until(() => p.log.slice(from).some((m) => m.type === 'countPick' && m.yes === yes), '投票的回音')
    }
    const plays = async (i: number) => (await exports.default.fetch(`${BASE}/me/plays`, { headers: { Authorization: `Bearer ${tokens[i]}` } })).json<PlayRecord[]>()
    /** 每个人有几局战绩 */
    const kept = async () => (await Promise.all(tokens.map((_, i) => plays(i)))).map((x) => x.length)
    const count = () => g.phones[0].room.ended!.count!
    return { ...g, tokens, vote, kept, plays, count }
  }
  const all = [1, 1, 1, 1, 1], none = [0, 0, 0, 0, 0]

  it('站长看进行中的 AI 说书：要写明 live 才给', async () => {
    const g = await open(8), boss = await login()
    await g.phones[0].until(() => g.phones[0].room.aist?.stage === 'lobby', '读完剧本')
    await order(g.code, g.hostToken, { op: 'start' })
    await Promise.all(g.phones.map((p) => p.until(() => p.view, '发牌')))
    const url = `/me/owner/rooms/${g.code}/game`
    expect((await api(`${url}?live=1`, boss.token)).status).toBe(403)
    await api('/admin/owners', 'test-admin', { id: boss.user.id, on: true })
    expect((await api(url, boss.token)).status).toBe(404)
    const got = (await api<FinalInfo>(`${url}?live=1`, boss.token)).body
    expect(got).toMatchObject({ aist: true, live: true, winner: '', names: g.phones.map((_, k) => `玩家${k + 1}`) })
    expect(got.roles).toHaveLength(8)
    // 群聊、私信都看得到，结束后也在；发给玩家的那份没有群聊
    const evil = g.phones[0]
    await evil.act({ t: 'group', name: '', seats: [1] })
    await evil.until(() => evil.view!.groups.length, '拉群')
    await evil.act({ t: 'chat', group: evil.view!.groups[0].id, text: '你是谁' })
    await g.phones[2].act({ t: 'dm', text: '能选死人吗' })
    const said = (f: FinalInfo) => (f.game as GameSaveData).groupChats?.[0].messages.find((m) => m.from === evil.seat)?.text
    const now = (await api<FinalInfo>(`${url}?live=1`, boss.token)).body
    expect(said(now)).toBe('你是谁')
    expect(JSON.stringify(now)).toContain('能选死人吗')
    await order(g.code, g.hostToken, { op: 'end', side: 'good' })
    await g.phones[0].until(() => g.phones[0].room.ended, '结束')
    const over = (await api<FinalInfo>(url, boss.token)).body
    expect(over.winner).toBe('good')
    expect(said(over)).toBe('你是谁')
    expect(JSON.stringify(await finalOf(g.code))).not.toContain('你是谁')
    await api('/admin/owners', 'test-admin', { id: boss.user.id, on: false })
  }, 30_000)

  it('剧本库的“开过 N 局”：计入的加一次，之后公布 MVP、生成复盘不再加；投了不计入的不加', async () => {
    await exports.default.fetch(`${BASE}/admin/library`, { method: 'POST', headers: { Authorization: 'Bearer test-admin' }, body: JSON.stringify({ scripts: [{ name: script.name, author: '', items: script.characters }] }) })
    const times = () => runInDurableObject(env.LIBRARY.get(env.LIBRARY.idFromName('global')), (_, state) => state.storage.sql.exec<{ n: number }>('SELECT plays.n AS n FROM plays JOIN scripts ON scripts.id = plays.id WHERE scripts.name = ?', script.name).toArray()[0]?.n ?? 0)
    const before = await times(), g = await ended()
    expect(await times()).toBe(before)
    for (const i of [0, 1, 2]) await g.vote(i, true)
    await vi.waitFor(async () => expect(await times()).toBe(before + 1))
    for (const p of g.phones) p.send({ type: 'mvpVote', seat: 1 })
    await g.phones[0].until(() => g.phones[0].room.ended!.mvp?.winners, '公布 MVP')
    await vi.waitFor(async () => expect((await g.plays(1))[0].peerMvp).toBe(true))
    expect(await times()).toBe(before + 1)
    const no = await ended()
    for (const i of [0, 1, 2]) await no.vote(i, false)
    await no.phones[0].until(() => no.count().result === false, '定下来')
    expect(await times()).toBe(before + 1)
  }, 60_000)

  it('没定以前不记，能改；过半投了计入就马上记下', async () => {
    const g = await ended()
    expect(g.count()).toEqual({ voted: 0, total: 5 })
    await g.vote(0, false)
    await g.vote(0, true)
    await g.vote(1, true)
    expect(g.count()).toEqual({ voted: 2, total: 5 })
    expect(await g.kept()).toEqual(none)
    await g.vote(2, true)
    await g.phones[0].until(() => g.count().result, '定下来')
    expect(g.count()).toEqual({ voted: 3, total: 5, yes: 3, no: 0, result: true })
    await vi.waitFor(async () => expect(await g.kept()).toEqual(all))
    expect((await g.plays(0))[0]).toMatchObject({ seat: 0, winner: 'evil', nickname: '玩家1' })
  }, 30_000)

  it('过半投了不计入：谁都不记，之后公布 MVP、生成复盘也不会补记', async () => {
    const g = await ended()
    for (const i of [0, 1, 2]) await g.vote(i, false)
    await g.phones[0].until(() => g.count().result === false, '定下来')
    // 定了就不能再改
    g.phones[3].send({ type: 'countVote', yes: true })
    for (const p of g.phones) p.send({ type: 'mvpVote', seat: 1 })
    await g.phones[0].until(() => g.phones[0].room.ended!.mvp?.winners, '公布 MVP')
    await exports.default.fetch(`${BASE}/rooms/${g.code}/recap`, { method: 'POST', headers: { Authorization: `Bearer ${g.phones[0].token}` }, body: JSON.stringify({ summary: '试' }) })
    await g.phones[0].until(() => g.phones[0].room.ended!.recapBy, '复盘')
    expect(g.count()).toEqual({ voted: 3, total: 5, yes: 0, no: 3, result: false })
    expect(await g.kept()).toEqual(none)
    // 站长在“房间”里看得到整局，别人不行
    const boss = await login()
    expect((await api(`/me/owner/rooms/${g.code}/game`, boss.token)).status).toBe(403)
    await api('/admin/owners', 'test-admin', { id: boss.user.id, on: true })
    const row = (await api<{ code: string; ended: unknown; aist?: unknown; seats: unknown[] }[]>('/me/owner/rooms', boss.token)).body.find((x) => x.code === g.code)
    expect(row).toMatchObject({ aist: { stage: 'over' }, ended: { winner: 'evil' } })
    const got = (await api<FinalInfo>(`/me/owner/rooms/${g.code}/game`, boss.token)).body
    expect(got).toMatchObject({ aist: true, winner: 'evil', count: { yes: 0, no: 3 }, mvp: { winners: [1] } })
    expect(got.rulings!.length).toBeGreaterThan(0)
    // 管理接口也查得到判定，只有座位、角色和判定；没有口令、对局没结束的不给
    const path = `/admin/rooms/${g.code}/rulings`, info = (await api<Record<string, unknown>>(path, 'test-admin')).body
    expect(Object.keys(info).sort()).toEqual(['bluffs', 'code', 'playName', 'rulings', 'seats', 'winner'])
    expect(info).toMatchObject({ code: g.code, winner: 'evil', rulings: { length: got.rulings!.length }, seats: { length: 5 } })
    expect((await api(path, boss.token)).status).toBeGreaterThanOrEqual(401)
    await runInDurableObject(stub(g.code), async (room) => { const d = (room as unknown as { data: { ended?: unknown } }).data, was = d.ended; delete d.ended; expect(await (room as unknown as { aistRulings(): Promise<unknown> }).aistRulings()).toBeNull(); d.ended = was })
    // 房间删了，站长的“对局”里还在，能打开、能补一份复盘；别人看不到
    const gid = (await api<{ plays: { gameId: string; uncounted?: boolean }[] }>('/me/owner/games', boss.token)).body.plays.find((x) => x.uncounted && x.gameId)!.gameId
    await runInDurableObject(stub(g.code), (room) => (room as unknown as { wipe(): Promise<void> }).wipe())
    expect((await api(`/me/owner/rooms/${g.code}/game`, boss.token)).status).toBe(404)
    const list = (await api<{ plays: unknown[] }>('/me/owner/games', boss.token)).body.plays
    expect(list).toContainEqual(expect.objectContaining({ gameId: gid, aist: true, uncounted: true, winner: 'evil', players: 5 }))
    const kept = (await api<FinalInfo>(`/me/owner/plays/${gid}?uid=`, boss.token)).body
    expect(kept).toMatchObject({ winner: 'evil', count: { yes: 0, no: 3 }, mvp: { winners: [1] }, recap: { summary: '试' } })
    expect(kept.rulings!.length).toBe(got.rulings!.length)
    expect((await api(`/me/plays/${gid}/recap`, boss.token, { recap: { summary: '又一份' } })).status).toBe(409)
    expect((await api(`/me/plays/${gid}`, g.tokens[0])).status).toBe(404)
    expect((await api(`/admin/rooms/${g.code}/keep`, 'test-admin', {})).status).toBe(400)
    // 打了这局的账号全删了才清掉
    const left = async () => (await api(`/me/owner/plays/${gid}?uid=`, boss.token)).status
    const drop = (tk: string) => exports.default.fetch(`${BASE}/me/delete`, { method: 'POST', headers: { Authorization: `Bearer ${tk}` } })
    for (const tk of g.tokens.slice(1)) expect((await drop(tk)).status).toBe(200)
    expect(await left()).toBe(200)
    expect((await drop(g.tokens[0])).status).toBe(200)
    expect(await left()).toBe(404)
    await api('/admin/owners', 'test-admin', { id: boss.user.id, on: false })
  }, 30_000)

  it('房主提前公布 MVP 和赞踩：不等大家投完，结束以前、别人都不行', async () => {
    const g = await ended(), end = () => g.phones[0].room.ended!
    expect(await order(g.code, 'someone', { op: 'reveal', what: 'mvp' })).toMatchObject({ code: 'forbidden' })
    g.phones[1].send({ type: 'mvpVote', seat: 3 }); g.phones[2].send({ type: 'mvpVote', seat: 3 }); g.phones[1].send({ type: 'rateHost', up: true })
    await g.phones[0].until(() => end().mvp?.voted === 2, '投票')
    expect(end()).toMatchObject({ mvp: { voted: 2, total: 5 } })
    expect(end().rating).toBeUndefined()
    expect(await order(g.code, g.hostToken, { op: 'reveal', what: 'mvp' })).toMatchObject({ ok: true })
    await g.phones[0].until(() => end().mvp?.winners, '公布 MVP')
    expect(end()).toMatchObject({ mvp: { counts: [0, 0, 0, 2, 0], winners: [3] } })
    expect(end().ratingClosed).toBeUndefined()
    await g.phones[1].until(() => g.phones[1].last('ratePick'), '评价')
    expect(await order(g.code, g.hostToken, { op: 'reveal', what: 'rating' })).toMatchObject({ ok: true })
    await g.phones[0].until(() => end().ratingClosed, '公布赞踩')
    expect(end().rating).toEqual({ up: 1, down: 0 })
    // 计不计入战绩还没定：不能因为公布就记了
    expect(await g.kept()).toEqual(none)
    for (const i of [0, 1, 2]) await g.vote(i, true)
    await vi.waitFor(async () => expect(await g.kept()).toEqual(all))
    expect((await g.plays(3))[0]).toMatchObject({ peerMvp: true })
  }, 30_000)

  it('平票算计入；没投就走了的人不算在总数里', async () => {
    const g = await ended()
    await g.vote(0, false)
    await g.vote(1, false)
    await g.vote(2, true)
    g.phones[3].send({ type: 'leave' })
    await g.phones[0].until(() => g.count().total === 4, '走了一个')
    expect(g.count().result).toBeUndefined()
    await g.vote(4, true)
    await g.phones[0].until(() => g.count().result, '定下来')
    expect(g.count()).toMatchObject({ yes: 2, no: 2, result: true })
    // 走了的人打了这局，也记
    await vi.waitFor(async () => expect(await g.kept()).toEqual(all))
  }, 30_000)

  it('没人投票：一小时后自动计入，关了房间也计入', async () => {
    const g = await ended()
    await runInDurableObject(stub(g.code), (o) => { (o as unknown as { data: { revealAt: number } }).data.revealAt = Date.now() - 1 })
    await runDurableObjectAlarm(stub(g.code))
    await g.phones[0].until(() => g.count().result, '自动定')
    expect(g.count()).toEqual({ voted: 0, total: 5, yes: 0, no: 0, result: true })
    await vi.waitFor(async () => expect(await g.kept()).toEqual(all))
    const h = await ended()
    await order(h.code, h.hostToken, { op: 'close' })
    expect(await h.kept()).toEqual(all)
  }, 30_000)
})
