// 账号（Google 登录）、说书人存档同步、玩家战绩：在本机模拟的 Workers 里调接口、连房间（npm test）
import { DEFAULT_LOOK, encodeLook, type Look } from '../../web/src/account/look'
import { POOL, PRICE, prizeOf, WELCOME_SHARDS } from '../../web/src/account/drawPool'
import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthResult, ClientMessage, FinalInfo, PlayRecord, ServerMessage, SyncPlan } from '../../web/src/net/protocol'
import { planSync } from '../../web/src/net/accountSync'
import { batchOf } from '../src/daily'
import { HOSTED_VERSION, PERF_VERSION } from '../../web/src/net/playMetrics'
import { googleToken } from './googleTestKey'

const BASE = 'https://relay.test'
let n = 0
const uniq = (p = '玩家') => `${p}${Date.now() % 100000}${n++}`

async function call<T = unknown>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<{ status: number; body: T }> {
  const res = await exports.default.fetch(`${BASE}${path}`, {
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : JSON.stringify(init.body),
  })
  const text = await res.text()
  let body: unknown = text
  try { body = JSON.parse(text) } catch { /* 文本 */ }
  return { status: res.status, body: body as T }
}

const googleLogin = async (claims: Record<string, unknown>) =>
  call<AuthResult & { newUser: boolean; error?: string }>('/auth/google', { body: { credential: await googleToken(claims) } })

/** 一个登录好的账号（每次一个新的 Google 账号） */
async function register(name = uniq()) {
  const sub = `g-${crypto.randomUUID()}`
  const r = await googleLogin({ sub, name })
  expect(r.status).toBe(200)
  return { sub, username: r.body.user.username, token: r.body.token, user: r.body.user }
}

describe('邮箱登录', () => {
  type Login = AuthResult & { newUser: boolean; error?: string }
  let mails: { to: string[]; from: string; subject: string; text: string }[] = []
  let fail: { status: number; name: string } | null = null
  beforeEach(() => {
    mails = []
    fail = null
    const real = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input) !== 'https://api.resend.com/emails') return real(input as RequestInfo, init)
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-key')
      if (fail) return Response.json({ name: fail.name }, { status: fail.status })
      mails.push(JSON.parse(String(init?.body)))
      return Response.json({ id: 'x' })
    })
  })
  afterEach(() => { vi.restoreAllMocks() })
  const address = () => `p${crypto.randomUUID().slice(0, 12)}@example.com`
  const send = async (email: string, token?: string) => call<{ id: string; error?: string }>(token ? '/me/email' : '/auth/email', { body: { email }, token })
  const codeIn = (i = mails.length - 1) => /\d{6}/.exec(mails[i].subject)![0]
  const login = (id: string, code: string) => call<Login>('/auth/email/verify', { body: { id, code } })
  const byEmail = async (email: string) => { const r = await send(email); return (await login(r.body.id, codeIn())).body }
  /** 当作过了一会儿：把发过的时间往前拨 */
  const later = (email: string, ms: number) => runInDurableObject(env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')), (_, state) => { state.storage.sql.exec('UPDATE email_codes SET at = at - ? WHERE email = ?', ms, email) })

  it('收到验证码，第一次登录新建账号，再登录还是这个账号；用户名里没有邮箱', async () => {
    expect((await call<{ on: boolean }>('/auth/email')).body).toEqual({ on: true })
    const email = address()
    const sent = await send(`  ${email.toUpperCase()} `)
    expect(sent.status).toBe(200)
    expect(Object.keys(sent.body)).toEqual(['id'])
    expect(mails[0].to).toEqual([email])
    const first = await login(sent.body.id, codeIn())
    expect(first.body.newUser).toBe(true)
    expect(first.body.user).toMatchObject({ username: '玩家', email })
    expect(first.body.user.google).toBeUndefined()
    // 用过的不能再用
    expect((await login(sent.body.id, codeIn())).status).toBe(400)
    await later(email, 61_000)
    const again = await byEmail(email)
    expect(again.newUser).toBe(false)
    expect(again.user.id).toBe(first.body.user.id)
  })

  it('猜错 5 次、过了 10 分钟、编号不对，都登录不了', async () => {
    const a = address()
    const s = await send(a)
    const wrong = codeIn() === '000000' ? '000001' : '000000'
    // 同时发很多个也只算 5 次
    const tries = await Promise.all(Array.from({ length: 8 }, () => login(s.body.id, wrong)))
    expect(tries.every((r) => r.status === 400)).toBe(true)
    expect((await login(s.body.id, codeIn())).body.error).toBe('验证码已失效，请重新发送')
    const b = address()
    const t = await send(b)
    expect((await login('nope', codeIn())).status).toBe(400)
    await later(b, 10 * 60_000 + 1000)
    expect((await login(t.body.id, codeIn())).status).toBe(400)
  })

  it('一分钟只发一封，一小时最多 5 封；邮箱格式不对不发', async () => {
    const email = address()
    expect((await send(email)).status).toBe(200)
    expect((await send(email)).status).toBe(429)
    for (let i = 0; i < 4; i++) { await later(email, 61_000); expect((await send(email)).status).toBe(200) }
    await later(email, 61_000)
    expect((await send(email)).body.error).toBe('该邮箱请求过于频繁，请 1 小时后重试')
    expect(mails.length).toBe(5)
    for (const bad of ['', 'abc', 'a@b', 'a b@c.com', 'a@c.com,d@e.com', 'a@c.com\nBcc: x@y.com']) expect((await send(bad)).status).toBe(400)
  })

  it('邮件没发出去：说清楚原因，不算发过', async () => {
    const email = address()
    fail = { status: 429, name: 'daily_quota_exceeded' }
    expect((await send(email)).body.error).toContain('请明天再试')
    fail = { status: 500, name: 'application_error' }
    expect((await send(email)).body.error).toBe('邮件发送失败，请稍后再试')
    fail = null
    expect((await send(email)).status).toBe(200)
  })

  it('Google 账号绑定邮箱后，两种都能登录', async () => {
    const g = await register()
    expect(g.user.google).toBe(true)
    const email = address()
    const s = await send(email, g.token)
    // 绑定用的验证码不能拿来登录，别的账号也用不了
    expect((await login(s.body.id, codeIn())).status).toBe(400)
    const other = await register()
    expect((await call('/me/email/verify', { body: { id: s.body.id, code: codeIn() }, token: other.token })).status).toBe(400)
    const bound = await call<{ email: string }>('/me/email/verify', { body: { id: s.body.id, code: codeIn() }, token: g.token })
    expect(bound.body.email).toBe(email)
    await later(email, 61_000)
    expect((await byEmail(email)).user.id).toBe(g.user.id)
    // 好友看不到邮箱
    expect((await call('/me/friends', { body: { code: g.user.friendCode }, token: other.token })).status).toBe(200)
    expect(JSON.stringify((await call('/me/friends', { token: other.token })).body)).not.toContain(email)
  })

  it('已经有账号的邮箱、Google 不能绑到另一个账号；邮箱账号能绑上 Google', async () => {
    const email = address()
    const mine = await byEmail(email)
    const g = await register()
    await later(email, 61_000)
    const s = await send(email, g.token)
    expect((await call<{ error: string }>('/me/email/verify', { body: { id: s.body.id, code: codeIn() }, token: g.token })).body.error).toBe('该邮箱已绑定其他账号')
    const taken = await call<{ error: string }>('/me/google', { body: { credential: await googleToken({ sub: g.sub }) }, token: mine.token })
    expect(taken.body.error).toBe('该 Google 账号已绑定其他账号')
    const sub = `g-${crypto.randomUUID()}`
    expect((await call('/me/google', { body: { credential: await googleToken({ sub }) }, token: mine.token })).body).toMatchObject({ google: true, email })
    expect((await googleLogin({ sub, name: 'x' })).body.user.id).toBe(mine.user.id)
  })

  it('同一个邮箱算同一个账号：先 Google 后邮箱、先邮箱后 Google 都是', async () => {
    const gmail = () => `P${crypto.randomUUID().slice(0, 12)}@gmail.com`
    const a = gmail()
    const g = (await googleLogin({ sub: `g-${a}`, name: '小明', email: a, email_verified: true })).body
    expect(g.user.email).toBe(a.toLowerCase())
    expect(await byEmail(a.toLowerCase())).toMatchObject({ newUser: false, user: { id: g.user.id, username: '小明' } })
    const b = address().replace('example.com', 'ucsd.edu')
    const m = await byEmail(b)
    const linked = (await googleLogin({ sub: `g-${b}`, name: 'x', email: b, email_verified: true, hd: 'ucsd.edu' })).body
    expect(linked).toMatchObject({ newUser: false, user: { id: m.user.id, google: true } })
    // 以前就有的 Google 账号：再登录一次就记上邮箱
    const old = await register()
    const c = gmail()
    expect((await googleLogin({ sub: old.sub, email: c, email_verified: true })).body.user).toMatchObject({ id: old.user.id, email: c.toLowerCase() })
  })

  it('Google 给的邮箱不确定归他时不认：没验证过的、别家邮箱注册的；已经绑了别的 Google 的也不动', async () => {
    const email = address()
    const mine = await byEmail(email)
    for (const claims of [{ email, email_verified: true }, { email, email_verified: false, hd: 'example.com' }]) {
      const r = (await googleLogin({ sub: `g-${crypto.randomUUID()}`, name: 'x', ...claims })).body
      expect(r.newUser).toBe(true)
      expect(r.user.id).not.toBe(mine.user.id)
      expect(r.user.email).toBeUndefined()
    }
    const hd = { email, email_verified: true, hd: 'example.com' }
    expect((await googleLogin({ sub: `g-1-${email}`, ...hd })).body.user.id).toBe(mine.user.id)
    const second = (await googleLogin({ sub: `g-2-${email}`, name: 'y', ...hd })).body
    expect(second.user.id).not.toBe(mine.user.id)
    expect(second.user.email).toBeUndefined()
  })
})

describe('Google 登录', () => {
  it('第一次登录新建账号，用户名取 Google 上的名字；再登录还是这个账号', async () => {
    const sub = `g-${crypto.randomUUID()}`
    const name = uniq('小明')
    const first = await googleLogin({ sub, name })
    expect(first.status).toBe(200)
    expect(first.body.newUser).toBe(true)
    expect(first.body.user.username).toBe(name)
    const again = await googleLogin({ sub, name: '改了名字' })
    expect(again.body.newUser).toBe(false)
    expect(again.body.user.id).toBe(first.body.user.id)
    expect((await call<{ username: string }>('/me', { token: again.body.token })).body.username).toBe(name)
  })

  it('重名也可以；名字里不能用的字符去掉，剩不到两个字就叫“玩家”', async () => {
    const name = uniq('Alice')
    const a = await register(name)
    const b = await register(name)
    expect(a.username).toBe(name)
    expect(b.username).toBe(name)
    expect((await register('Bob Smith!')).username).toBe('BobSmith')
    expect((await register('!')).username).toBe('玩家')
  })

  it('签名不对、不是给我们的、过期了、签发方不对，都登录不了', async () => {
    const sub = `g-${crypto.randomUUID()}`
    const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
    const forged = await googleToken({ sub, name: 'x' }, { key: await crypto.subtle.exportKey('jwk', other.privateKey) as JsonWebKey })
    const bad = async (credential: string) => (await call<{ error: string }>('/auth/google', { body: { credential } })).status
    expect(await bad(forged)).toBe(400)
    expect(await bad(await googleToken({ sub, aud: 'someone-else' }))).toBe(400)
    expect(await bad(await googleToken({ sub, exp: Math.floor(Date.now() / 1000) - 3600 }))).toBe(400)
    expect(await bad(await googleToken({ sub, iss: 'https://evil.example' }))).toBe(400)
    expect(await bad(await googleToken({ sub }, { kid: 'unknown' }))).toBe(400)
    expect(await bad('not-a-token')).toBe(400)
  })

  it('退出后口令就不能用了；没带口令或者口令不对，/me 都不给看', async () => {
    const a = await register()
    await call('/auth/logout', { method: 'POST', token: a.token })
    expect((await call('/me', { token: a.token })).status).toBe(401)
    expect((await call('/me')).status).toBe(401)
    expect((await call('/me/plays', { token: 'nope' })).status).toBe(401)
  })

  it('退出登录：这台的推送地址从账号上摘掉，别人的不动；退出所有设备全摘掉', async () => {
    const a = await register()
    const phone2 = (await googleLogin({ sub: a.sub, name: a.username })).body.token
    const tablet = (await googleLogin({ sub: a.sub, name: a.username })).body.token
    const b = await register()
    const sub = (id: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys: { p256dh: 'a', auth: 'b' } })
    const mine = `${a.user.id}-1`, mine2 = `${a.user.id}-2`, theirs = `${b.user.id}-1`
    await call('/me/push', { token: a.token, body: { sub: sub(mine) } })
    await call('/me/push', { token: phone2, body: { sub: sub(mine2) } })
    await call('/me/push', { token: b.token, body: { sub: sub(theirs) } })
    const endpoints = () => runInDurableObject(env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')), (_, state) =>
      state.storage.sql.exec<{ endpoint: string }>('SELECT endpoint FROM push_subs WHERE user_id IN (?, ?)', a.user.id, b.user.id).toArray().map((r) => r.endpoint.split('/').pop()).sort())
    expect(await endpoints()).toEqual([mine, mine2, theirs].sort())
    // 带着别人的推送地址退出：不动别人的
    await call('/auth/logout', { token: a.token, body: { endpoint: sub(theirs).endpoint } })
    expect(await endpoints()).toEqual([mine, mine2, theirs].sort())
    await call('/auth/logout', { token: phone2, body: { endpoint: sub(mine2).endpoint } })
    expect(await endpoints()).toEqual([mine, theirs].sort())
    expect((await call('/auth/logout-all', { token: tablet, body: {} })).status).toBe(200)
    expect(await endpoints()).toEqual([theirs])
  })

  it('改用户名：可以和别人重名；太短、有不能用的字符不行', async () => {
    const a = await register()
    const b = await register()
    expect((await call<{ error: string }>('/me/username', { token: a.token, body: { username: 'x' } })).body.error).toContain('2 至 20')
    expect((await call<{ error: string }>('/me/username', { token: a.token, body: { username: '有 空格' } })).body.error).toContain('仅支持')
    const r = await call<{ username: string }>('/me/username', { token: a.token, body: { username: b.username } })
    expect(r.status).toBe(200)
    expect((await call<{ username: string }>('/me', { token: a.token })).body.username).toBe(b.username)
    expect((await call<{ username: string }>('/me', { token: b.token })).body.username).toBe(b.username)
  })

  it('隐藏战绩：记在账号上，换设备登录也是隐藏的；可以再打开；别人不受影响', async () => {
    const a = await register()
    const b = await register()
    expect((await call<{ hideStats?: boolean }>('/me', { token: a.token })).body.hideStats).toBeUndefined()
    const r = await call<{ hideStats?: boolean; username: string }>('/me/prefs', { token: a.token, body: { hideStats: true } })
    expect(r.body).toMatchObject({ hideStats: true, username: a.username })
    expect((await call<{ hideStats?: boolean }>('/me', { token: a.token })).body.hideStats).toBe(true)
    const other = await googleLogin({ sub: a.sub, name: 'x' })
    expect(other.body.user.hideStats).toBe(true)
    expect((await call<{ hideStats?: boolean }>('/me', { token: b.token })).body.hideStats).toBeUndefined()
    await call('/me/prefs', { token: a.token, body: { hideStats: false } })
    expect((await call<{ hideStats?: boolean }>('/me', { token: other.body.token })).body.hideStats).toBeUndefined()
  })

  it('删除账号：数据和登录都没了，同一个 Google 账号再登录是新账号', async () => {
    const a = await register()
    await call('/me/games/g1', { method: 'PUT', token: a.token, body: { savedAt: 1, data: '{"gameID":"g1"}' } })
    expect((await call('/me/delete', { method: 'POST', token: a.token })).status).toBe(200)
    expect((await call('/me', { token: a.token })).status).toBe(401)
    const again = await googleLogin({ sub: a.sub, name: 'x' })
    expect(again.body.newUser).toBe(true)
    expect((await call('/me/games/g1', { token: again.body.token })).status).toBe(404)
  })

  it('管理接口删除账号：只删这一个，同名的不动；站长、记了战绩的不删', async () => {
    const admin = 'test-admin'
    const name = uniq('重名')
    const old = await register(name)
    const now = await register(name)
    for (const x of [old, now]) await call('/me/games/g1', { method: 'PUT', token: x.token, body: { savedAt: 1, data: '{"gameID":"g1"}' } })
    const del = (id: string, token = admin) => call(`/admin/users/${id}`, { method: 'DELETE', token })
    expect((await del(old.user.id, now.token)).status).toBe(404)
    expect((await del('没有这个')).status).toBe(404)
    await call('/admin/owners', { token: admin, body: { id: now.user.id } })
    expect((await del(now.user.id)).status).toBe(400)
    await call('/admin/owners', { token: admin, body: { id: now.user.id, on: false } })
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(now.user.id)), (o) => o.recordPlay({ gameId: 'p1', roomCode: '', playName: '暗流涌动', playerCount: 5, winner: 'good', endedAt: 1, nickname: '', seat: 0, role: '厨师', evil: false, win: true }))
    expect((await del(now.user.id)).status).toBe(400)
    expect(await del(old.user.id)).toMatchObject({ status: 200, body: { removed: old.user.id } })
    expect((await call('/me', { token: old.token })).status).toBe(401)
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(old.user.id)), (_o, state) => {
      expect(state.storage.sql.exec('SELECT id FROM games').toArray()).toEqual([])
    })
    expect((await call('/me/games/g1', { token: now.token })).status).toBe(200)
    expect((await del(old.user.id)).status).toBe(404)
  })
})

describe('同步规则', () => {
  it('本机有、云端没有的上传；云端有、本机没有的下载；两边都有的看谁新', () => {
    const plan = planSync(
      { games: [{ id: 'a', savedAt: 5 }, { id: 'b', savedAt: 5 }, { id: 'c', savedAt: 9 }], recaps: ['a'] },
      { games: [{ id: 'b', savedAt: 8 }, { id: 'c', savedAt: 3 }, { id: 'd', savedAt: 1 }], recaps: ['d'] },
    )
    expect(plan.push).toEqual(['a', 'c'])
    expect(plan.pull).toEqual(['b', 'd'])
    expect(plan.recapPush).toEqual(['a'])
    expect(plan.recapPull).toEqual(['d'])
  })
  it('别的设备上删掉的局：这台没有再玩过就跟着删，又玩过就留着重新上传', () => {
    // 一边结束了、一边没结束：留结束了的，不管保存时间（停在半路的旧页面醒来存了一次，不能盖掉结束了的）
    const ended = planSync(
      { games: [{ id: 'a', savedAt: 50, ended: false }, { id: 'b', savedAt: 5, ended: true }, { id: 'c', savedAt: 50, ended: false }, { id: 'd', savedAt: 50, ended: true }, { id: 'e', savedAt: 50 }], recaps: [] },
      { games: [{ id: 'a', savedAt: 10, ended: true }, { id: 'b', savedAt: 10, ended: false }, { id: 'c', savedAt: 10, ended: false }, { id: 'd', savedAt: 10, ended: true }, { id: 'e', savedAt: 10, ended: true }], recaps: [] },
    )
    expect(ended.pull).toEqual(['a'])
    expect(ended.push).toEqual(['b', 'c', 'd', 'e'])
    const plan = planSync(
      { games: [{ id: 'a', savedAt: 5 }, { id: 'b', savedAt: 20 }], recaps: ['a'] },
      { games: [{ id: 'a', savedAt: 0, deletedAt: 10 }, { id: 'b', savedAt: 0, deletedAt: 10 }, { id: 'c', savedAt: 0, deletedAt: 10 }], recaps: [] },
    )
    expect(plan.remove).toEqual(['a'])
    expect(plan.push).toEqual(['b'])
    expect(plan.pull).toEqual([])
    expect(plan.recapPush).toEqual([])
  })
})

describe('说书人存档同步', () => {
  it('上传、下载一局，别人看不到', async () => {
    const a = await register()
    const b = await register()
    const data = JSON.stringify({ gameID: 'x1', playName: '暗流涌动', playersAssignedCharacters: [{ name: '厨师' }], allLogs: Array.from({ length: 200 }, (_, i) => ({ i, text: '一大段记录'.repeat(5) })) })
    expect((await call('/me/games/x1', { method: 'PUT', token: a.token, body: { savedAt: 100, data } })).status).toBe(200)
    const got = await call<{ savedAt: number; data: string }>('/me/games/x1', { token: a.token })
    expect(got.body.savedAt).toBe(100)
    expect(got.body.data).toBe(data)
    expect((await call('/me/games/x1', { token: b.token })).status).toBe(404)
    // 管理接口：列出这个账号的存档、拿整份存档和复盘（只读）
    await call('/me/recaps/x1', { method: 'PUT', token: a.token, body: '{"headline":"复盘"}' })
    const list = await call<{ id: string }[]>(`/admin/games?user=${encodeURIComponent(a.username)}`, { token: 'test-admin' })
    expect(list.body.map((g) => g.id)).toEqual(['x1'])
    const one = await call<{ savedAt: number; save: { gameID: string }; recap: { headline: string } }>(`/admin/games/x1?user=${encodeURIComponent(a.username)}`, { token: 'test-admin' })
    expect(one.body).toMatchObject({ savedAt: 100, save: { gameID: 'x1' }, recap: { headline: '复盘' } })
    expect((await call('/admin/games/x1?user=nobody-here', { token: 'test-admin' })).status).toBe(404)
    expect((await call(`/admin/games?user=${encodeURIComponent(a.username)}`, { token: 'wrong' })).status).toBe(404)
  })

  it('同步计划：两台设备之间', async () => {
    const a = await register()
    await call('/me/games/g1', { method: 'PUT', token: a.token, body: { savedAt: 10, data: '{}' } })
    await call('/me/recaps/g1', { method: 'PUT', token: a.token, body: '{"title":"复盘"}' })
    const plan = (await call<SyncPlan>('/me/sync', { token: a.token, body: { games: [{ id: 'g2', savedAt: 5 }], recaps: [] } })).body
    expect(plan.pull).toEqual(['g1'])
    expect(plan.push).toEqual(['g2'])
    expect(plan.recapPull).toEqual(['g1'])
    expect(await (await call('/me/recaps/g1', { token: a.token })).body).toEqual({ title: '复盘' })
  })

  it('没网时删的，联网后补删：云端那份后来又存过就不删', async () => {
    const a = await register()
    await call('/me/games/g1', { method: 'PUT', token: a.token, body: { savedAt: 100, data: '{"gameID":"g1"}' } })
    expect((await call<{ deleted: boolean }>('/me/games/g1?at=50', { method: 'DELETE', token: a.token })).body.deleted).toBe(false)
    expect((await call('/me/games/g1', { token: a.token })).status).toBe(200)
    expect((await call<{ deleted: boolean }>('/me/games/g1?at=100', { method: 'DELETE', token: a.token })).body.deleted).toBe(true)
    expect((await call('/me/games/g1', { token: a.token })).status).toBe(404)
  })

  it('删掉的局：别的设备同步时跟着删，复盘也删', async () => {
    const a = await register()
    await call('/me/games/g1', { method: 'PUT', token: a.token, body: { savedAt: 10, data: '{}' } })
    await call('/me/recaps/g1', { method: 'PUT', token: a.token, body: '{}' })
    await call('/me/games/g1', { method: 'DELETE', token: a.token })
    expect((await call('/me/games/g1', { token: a.token })).status).toBe(404)
    const plan = (await call<SyncPlan>('/me/sync', { token: a.token, body: { games: [{ id: 'g1', savedAt: 10 }], recaps: ['g1'] } })).body
    expect(plan.remove).toEqual(['g1'])
    expect(plan.recapPull).toEqual([])
  })
})

// ——— 房间里的玩家战绩 ———
class Client {
  log: ServerMessage[] = []
  constructor(public ws: WebSocket) { ws.addEventListener('message', (e) => { this.log.push(JSON.parse(String(e.data)) as ServerMessage) }) }
  send(msg: ClientMessage) { this.ws.send(JSON.stringify(msg)) }
  async waitFor<T extends ServerMessage['type']>(type: T, pred: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true, since = 0) {
    for (let i = 0; i < 300; i++) {
      const hit = this.log.slice(since).reverse().find((m) => m.type === type && pred(m as Extract<ServerMessage, { type: T }>))
      if (hit) return hit as Extract<ServerMessage, { type: T }>
      await new Promise((r) => setTimeout(r, 10))
    }
    throw new Error(`等不到 ${type}`)
  }
}
async function connect(code: string) {
  const res = await exports.default.fetch(`${BASE}/rooms/${code}/ws`, { headers: { Upgrade: 'websocket' } })
  const ws = res.webSocket!
  ws.accept()
  return new Client(ws)
}

describe('玩家战绩', () => {
  it('玩家和旁观的人看得到说书人的用户名、头像；没登录、退出登录就没有', async () => {
    const host = await register(uniq('说书的'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const h = await connect(code)
    h.send({ type: 'hello', hostToken })
    const p = await connect(code)
    p.send({ type: 'hello' })
    expect((await p.waitFor('room')).room.host).toBeUndefined()
    h.send({ type: 'account', token: host.token, gameId: 'who-1' })
    expect((await p.waitFor('room', (m) => !!m.room.host)).room.host).toEqual({ name: host.username })
    // 换了头像再发一次
    await call('/me/prefs', { token: host.token, body: { avatar: 'owl' } })
    h.send({ type: 'account', token: host.token, gameId: 'who-1' })
    expect((await p.waitFor('room', (m) => !!m.room.host?.avatar)).room.host).toEqual({ name: host.username, avatar: 'owl' })
    // 后来才进来旁观的也看得到
    const w = await connect(code)
    w.send({ type: 'hello' })
    w.send({ type: 'watch', name: '路人' })
    expect((await w.waitFor('room', (m) => !!m.room.spectators?.length)).room.host?.name).toBe(host.username)
    h.send({ type: 'account', token: null })
    await p.waitFor('room', (m) => !m.room.host)
  })

  it('登录的玩家结束游戏后记下角色、阵营、输赢；没登录的不记；同一局再传不重复', async () => {
    const alice = await register(uniq('爱丽丝'))
    const bob = await register(uniq('鲍勃'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const players: Client[] = []
    for (let seat = 0; seat < 3; seat++) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
      await p.waitFor('seated')
      players.push(p)
    }
    players[0].send({ type: 'account', token: alice.token })
    expect((await players[0].waitFor('account')).username).toBe(alice.username)
    players[2].send({ type: 'account', token: bob.token })
    await players[2].waitFor('account')
    // 口令不对就不记
    players[1].send({ type: 'account', token: 'nope' })
    expect((await players[1].waitFor('account')).username).toBeNull()

    const final = {
      winner: 'evil', results: [false, false, true], recap: null,
      game: { gameID: 'game-42', playName: '暗流涌动', playersIsAlive: [false, true, true] },
      roles: [{ name: '酒鬼', evil: false, team: 'outsider', icon: 'https://example.com/drunk.png' }, { name: '洗衣妇', evil: false }, { name: '小恶魔', evil: true, team: 'demon', icon: 'javascript:alert(1)' }],
    }
    const up = () => exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    expect((await up()).status).toBe(200)
    // 真人说书人带的局直接记，没有“是否计入战绩”的投票（只有 AI 说书的房间有）
    players[0].send({ type: 'countVote', yes: false })
    expect((await up()).status).toBe(200)
    const late = await connect(code)
    late.send({ type: 'hello' })
    const { room } = await late.waitFor('room')
    expect(room.ended).toBeTruthy()
    expect(room.ended!.count).toBeUndefined()

    const a = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ gameId: 'game-42', playName: '暗流涌动', seat: 0, role: '酒鬼', evil: false, win: false, winner: 'evil', nickname: '玩家1', playerCount: 3, team: 'outsider', icon: 'https://example.com/drunk.png', alive: false })
    const b = (await call<PlayRecord[]>('/me/plays', { token: bob.token })).body
    expect(b[0]).toMatchObject({ seat: 2, role: '小恶魔', evil: true, win: true, team: 'demon', alive: true })
    // 不是网址的图标不记
    expect(b[0].icon).toBeUndefined()
    // 同桌也登录了的人：显示现在的用户名
    expect(a[0].mates).toEqual([{ id: bob.user.id, evil: true, name: bob.username }])
    expect(b[0].mates).toEqual([{ id: alice.user.id, evil: false, name: alice.username }])
    // 挑了头像的带上头像
    await call('/me/prefs', { token: bob.token, body: { avatar: 'owl' } })
    expect((await call<PlayRecord[]>('/me/plays', { token: alice.token })).body[0].mates).toEqual([{ id: bob.user.id, evil: true, name: bob.username, avatar: 'owl' }])
    expect(a[0].perf).toMatchObject({ nominations: 0, votes: 0, days: 0 })
    expect(a[0].mvp).toEqual([])
  })

  it('每局存一份精简的复盘，战绩里点开看：时间线和 AI 复盘要用的都在，用不到的不存', async () => {
    const alice = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '玩家1' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: alice.token })
    await p.waitFor('account')
    const chef = { id: 'chef', name: '厨师', team: 'townsfolk', imageURL: 'chef.png', ability: '很长的能力', firstNightOrder: 3 }
    const imp = { id: 'imp', name: '小恶魔', team: 'demon', imageURL: 'imp.png', ability: '很长的能力', firstNightOrder: 0 }
    const log = { id: 'l1', timestamp: 1, type: 6, message: '1号玩家 厨师 死亡', messager: 0, source: '', characterName: '厨师', logText: '', audioURL: 'x', playerNumbers: [0], playerCharacters: ['厨师'], playerTeams: [0] }
    const final = {
      winner: 'evil', results: [false, true], recap: { headline: '恶魔赢了' }, roles: [{ name: '厨师', evil: false }, { name: '小恶魔', evil: true }],
      game: { gameID: 'detail-1', playName: '暗流涌动', aliveCount: 1, playersIsAlive: [false, true], playersAssignedCharacters: [chef, imp], characters: [chef, imp], allReminders: [{ from: '厨师' }], allLogs: [log] },
    }
    const post = () => exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    await post()
    // 说书人没登录：没有人存着这一局，写 AI 复盘要的也留着
    const bare = (await call<FinalInfo>('/me/plays/detail-1', { token: alice.token })).body
    expect(bare).toMatchObject({ noHost: true, game: { allLogs: [{ id: 'l1', timestamp: 1 }], playersStates: [] } })
    // 登录了的说书人自己有存档，玩家这边不存
    const st = await connect(code), storyteller = await register()
    st.send({ type: 'hello', hostToken })
    await st.waitFor('host')
    st.send({ type: 'account', token: storyteller.token })
    const hostId = () => runInDurableObject(env.ROOM.get(env.ROOM.idFromName(code)), async (_o, state) => (await state.storage.get<{ hostUserId?: string }>('room'))?.hostUserId)
    for (let i = 0; i < 50 && !(await hostId()); i++) await new Promise((r) => setTimeout(r, 10))
    await post()

    const plays = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(plays[0]).toMatchObject({ gameId: 'detail-1', detail: true })
    expect((await call('/me/plays/detail-1/recap', { token: alice.token })).status).toBe(400)
    const d = await call<{ winner: string; results: boolean[]; recap: unknown; game: Record<string, unknown> }>('/me/plays/detail-1', { token: alice.token })
    expect(d.status).toBe(200)
    expect(d.body).toMatchObject({ winner: 'evil', results: [false, true], recap: { headline: '恶魔赢了' } })
    expect(d.body.game).toMatchObject({ playName: '暗流涌动', aliveCount: 1, playersIsAlive: [false, true] })
    expect(d.body.game.playersAssignedCharacters).toEqual([
      { id: 'chef', name: '厨师', team: 'townsfolk', imageURL: 'chef.png' },
      { id: 'imp', name: '小恶魔', team: 'demon', imageURL: 'imp.png' },
    ])
    expect(d.body.game.allLogs).toEqual([{ id: 'l1', type: 6, message: '1号玩家 厨师 死亡', messager: 0, characterName: '厨师', logText: '', playerNumbers: [0], playerCharacters: ['厨师'], playerTeams: [0] }])
    expect(d.body.game.characters).toBeUndefined()
    expect(d.body.game.allReminders).toBeUndefined()
    expect(d.body).not.toHaveProperty('noHost')
    // 别人看不到，没有的局 404
    const bob = await register()
    expect((await call('/me/plays/detail-1', { token: bob.token })).status).toBe(404)
    expect((await call('/me/plays/nope', { token: alice.token })).status).toBe(404)

    // 玩家不能设“不计入战绩”
    expect((await call('/me/plays/detail-1/hidden', { method: 'POST', token: alice.token, body: { hidden: true } })).status).toBe(404)
  })

  it('结束后换了座位、改了座位数，再记战绩（重新登录、AI 复盘再传、公布 MVP）也按结束时的座位记', async () => {
    const users = [await register(), await register(), await register()]
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const ps: Client[] = []
    for (let seat = 0; seat < 3; seat++) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
      await p.waitFor('seated')
      p.send({ type: 'account', token: users[seat].token })
      await p.waitFor('account')
      ps.push(p)
    }
    const st = await connect(code)
    st.send({ type: 'hello', hostToken })
    await st.waitFor('host')
    const final = { winner: 'good', results: [false, true, true], recap: null, endId: 'end-a', game: { gameID: 'shift-1', playName: '归乡' }, roles: [{ name: '小恶魔', evil: true }, { name: '厨师', evil: false }, { name: '僧侣', evil: false }] }
    const post = () => exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    await post()
    // 结束后：说书人把座位改成 2 个（3 号被请下去），1 号、2 号互换位置（新的座位口令），各自又登录了一次
    st.send({ type: 'seats', count: 2 })
    ps[0].send({ type: 'leave' })
    await st.waitFor('room', (m) => m.room.seats.length === 2 && !m.room.seats[0].taken)
    ps[1].send({ type: 'claim', seat: 0, name: '玩家2' })
    await st.waitFor('room', (m) => m.room.seats[0].taken && !m.room.seats[1].taken)
    // 离开座位后再坐下：网页会带上原来的座位口令
    ps[0].send({ type: 'claim', seat: 1, name: '玩家1', left: (ps[0].log.find((m) => m.type === 'seated') as { seatToken: string }).seatToken })
    await st.waitFor('room', (m) => m.room.seats[1].taken)
    const accounts = (p: Client) => p.log.filter((m) => m.type === 'account').length
    ps[1].send({ type: 'account', token: users[1].token })
    ps[0].send({ type: 'account', token: users[0].token })
    for (let i = 0; i < 100 && (accounts(ps[0]) < 2 || accounts(ps[1]) < 2); i++) await new Promise((r) => setTimeout(r, 20))
    // 换了座位还是打了这局的人，投的 MVP 照样算（2026-12-22，以前不算）
    ps[0].send({ type: 'mvpVote', seat: 1 })
    ps[1].send({ type: 'mvpVote', seat: 1 })
    await ps[0].waitFor('mvpPick', (m) => m.seat === 1)
    await ps[1].waitFor('mvpPick', (m) => m.seat === 1)
    await post()
    st.send({ type: 'mvpReveal' })
    await st.waitFor('room', (m) => !!m.room.ended?.mvp?.winners)
    expect((await st.waitFor('room', (m) => !!m.room.ended?.mvp?.winners)).room.ended?.mvp?.voted).toBe(2)
    for (let seat = 0; seat < 3; seat++) {
      let plays: PlayRecord[] = []
      for (let i = 0; i < 50 && plays[0]?.peerMvp === undefined; i++) {
        plays = (await call<PlayRecord[]>('/me/plays', { token: users[seat].token })).body
        if (plays[0]?.peerMvp === undefined) await new Promise((r) => setTimeout(r, 20))
      }
      expect(plays).toHaveLength(1)
      expect(plays[0]).toMatchObject({ gameId: 'shift-1', seat, playerCount: 3, nickname: `玩家${seat + 1}`, role: final.roles[seat].name, win: final.results[seat], peerMvp: seat === 1 })
    }
  })

  it('连着发“离开座位”和“坐另一个座位”：坐下的座位留着，不会写着坐下了、其实没入座', async () => {
    const user = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code } = (await res.json()) as { code: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '玩家1' })
    const first = await p.waitFor('seated')
    p.send({ type: 'account', token: user.token })
    await p.waitFor('account')
    const n = p.log.length
    p.send({ type: 'leave' })
    p.send({ type: 'claim', seat: 2, name: '玩家1', left: first.seatToken })
    p.send({ type: 'whisper', id: 'w-0120', kind: 'text', text: '我换到 3号 了' })
    await p.waitFor('seated', (m) => m.seat === 2, n)
    expect((await p.waitFor('inbox', (m) => !!m.sent?.length, n)).sent).toMatchObject([{ seat: 2, text: '我换到 3号 了' }])
    const room = p.log.filter((m) => m.type === 'room').at(-1) as Extract<ServerMessage, { type: 'room' }>
    expect(room.room.seats.map((s) => s.taken)).toEqual([false, false, true])
  })

  describe('结算前中途退出的人', () => {
    const roles = [{ name: '小恶魔', evil: true }, { name: '厨师', evil: false }, { name: '僧侣', evil: false }]
    /** 三个登录了的玩家坐好、游戏开始，坐下的时刻改成一小时前 */
    async function game(gameID: string, phase = '第1天') {
      const users = [await register(), await register(), await register()]
      const { code, hostToken } = (await (await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })).json()) as { code: string; hostToken: string }
      const host = await connect(code)
      host.send({ type: 'hello', hostToken })
      await host.waitFor('host')
      const sit = async (seat: number, name: string, token?: string, extra: { left?: string; share?: true } = {}) => {
        const p = await connect(code)
        p.send({ type: 'hello' })
        p.send({ type: 'claim', seat, name, ...extra })
        const { seatToken } = await p.waitFor('seated')
        if (token) { p.send({ type: 'account', token }); await p.waitFor('account') }
        return { p, seatToken }
      }
      const ps = []
      for (let i = 0; i < 3; i++) ps.push(await sit(i, `玩家${i + 1}`, users[i].token))
      const inRoom = <T>(f: (d: { seats: { at?: number }[]; leavers?: unknown[] }) => T) =>
        runInDurableObject(env.ROOM.get(env.ROOM.idFromName(code)), async (o) => f((o as unknown as { data: { seats: { at?: number }[]; leavers?: unknown[] } }).data))
      const aged = () => inRoom((d) => { for (const s of d.seats) if (s.at) s.at -= 3600e3 })
      await aged()
      host.send({ type: 'phase', phase, night: false })
      await host.waitFor('room', (m) => m.room.phase === phase)
      const leave = async (i: number, seat = i) => {
        const since = host.log.length
        ps[i].p.send({ type: 'leave' })
        await host.waitFor('room', (m) => !m.room.seats[seat].taken, since)
      }
      const end = () => exports.default.fetch(`${BASE}/rooms/${code}/final`, {
        method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
        body: JSON.stringify({ winner: 'good', results: [false, true, true], recap: null, endId: 'e1', game: { gameID, playName: '死有对证' }, roles }),
      })
      const plays = async (i: number) => (await call<PlayRecord[]>('/me/plays', { token: users[i].token })).body
      return { code, host, users, ps, sit, aged, inRoom, leave, end, plays }
    }

    it('座位还空着就照样记战绩，复盘里有昵称；结束时没走的人不受影响，再传一次也不变', async () => {
      const g = await game('gone-1')
      await g.leave(0)
      await g.leave(1)
      await g.end()
      await g.end()
      for (const i of [0, 1, 2]) {
        const list = await g.plays(i)
        expect(list).toHaveLength(1)
        expect(list[0]).toMatchObject({ seat: i, role: roles[i].name, win: i !== 0, nickname: `玩家${i + 1}`, playerCount: 3 })
        expect(list[0].mates?.map((m) => m.id).sort()).toEqual(g.users.filter((_, k) => k !== i).map((u) => u.user.id).sort())
      }
      const final = await (await exports.default.fetch(`${BASE}/rooms/${g.code}/final`)).json() as FinalInfo
      expect(final.names).toEqual(['玩家1', '玩家2', '玩家3'])
      // 结束以后再走的人，下一次不用再记
      expect(await g.inRoom((d) => d.leavers)).toBeUndefined()
    })

    it('别人坐了他的座位：记给坐着的人，退出的人不记', async () => {
      const g = await game('gone-2')
      const other = await register()
      await g.leave(0)
      await g.sit(0, '新来的', other.token)
      await g.end()
      expect(await g.plays(0)).toEqual([])
      expect((await call<PlayRecord[]>('/me/plays', { token: other.token })).body[0]).toMatchObject({ seat: 0, nickname: '新来的' })
    })

    it('退出后换了座位的，只按现在坐的记一次（带着旧口令，或者同一个账号）', async () => {
      const g = await game('gone-3')
      await g.leave(0)
      await g.leave(1)
      await g.leave(2)
      await g.sit(1, '玩家1', undefined, { left: g.ps[0].seatToken })
      await g.sit(0, '换了昵称', g.users[2].token)
      await g.end()
      expect(await g.plays(0)).toEqual([]) // 换过去以后没登录
      expect(await g.plays(1)).toEqual([]) // 座位被别人坐了
      expect((await g.plays(2)).map((p) => p.seat)).toEqual([0])
    })

    it('配板时退出的、坐下没多久就退出的、被说书人移出的不记', async () => {
      const a = await game('gone-4', '配版')
      await a.leave(0)
      await a.end()
      expect(await a.plays(0)).toEqual([])
      const b = await game('gone-5')
      await b.leave(0)
      await b.inRoom((d) => { delete d.leavers })
      const late = await register()
      const x = await b.sit(0, '点错了', late.token)
      const since = b.host.log.length
      x.p.send({ type: 'leave' })
      await b.host.waitFor('room', (m) => !m.room.seats[0].taken, since)
      b.host.send({ type: 'kick', seat: 1 })
      await b.host.waitFor('room', (m) => !m.room.seats[0].taken && !m.room.seats[1].taken, since)
      await b.end()
      expect((await call<PlayRecord[]>('/me/plays', { token: late.token })).body).toEqual([])
      expect(await b.plays(1)).toEqual([])
      expect(await b.plays(2)).toHaveLength(1)
    })

    it('两个人坐一个座位，走了一个：两个人都记', async () => {
      const g = await game('gone-6')
      const mate = await register()
      g.host.send({ type: 'shareSeats', on: true })
      await g.host.waitFor('room', (m) => !!m.room.shareSeats)
      await g.sit(0, '搭档', mate.token, { share: true })
      const since = g.host.log.length
      g.ps[0].p.send({ type: 'leave' })
      await g.host.waitFor('room', (m) => m.room.seats[0].name === '搭档', since)
      await g.end()
      expect((await g.plays(0))[0]).toMatchObject({ seat: 0, nickname: '玩家1', shared: true })
      expect((await call<PlayRecord[]>('/me/plays', { token: mate.token })).body[0]).toMatchObject({ seat: 0, nickname: '搭档', shared: true })
    })
  })

  it('游戏结束以后才登录，这一局也记进去', async () => {
    const alice = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 1, name: '玩家2' })
    await p.waitFor('seated')
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, {
      method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ winner: 'good', results: [false, true], recap: null, game: { gameID: 'late-1', playName: '黯月初升' }, roles: [{ name: '小恶魔', evil: true }, { name: '厨师', evil: false }] }),
    })
    p.send({ type: 'account', token: alice.token })
    await p.waitFor('account')
    let plays: PlayRecord[] = []
    for (let i = 0; i < 50 && !plays.length; i++) {
      plays = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
      if (!plays.length) await new Promise((r) => setTimeout(r, 20))
    }
    expect(plays[0]).toMatchObject({ gameId: 'late-1', seat: 1, role: '厨师', win: true })
  })

  it('玩家评选的 MVP 公布后记进战绩（和 AI 的 MVP 分开），得的票也记', async () => {
    const alice = await register()
    const bob = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const players: Client[] = []
    for (let seat = 0; seat < 3; seat++) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
      await p.waitFor('seated')
      players.push(p)
    }
    players[0].send({ type: 'account', token: alice.token })
    players[1].send({ type: 'account', token: bob.token })
    await players[0].waitFor('account')
    await players[1].waitFor('account')
    // 1号（间谍）看了说书人发的魔典，2号的那份没看
    const st = await connect(code)
    st.send({ type: 'hello', hostToken })
    await st.waitFor('host')
    st.send({ type: 'send', messages: [
      { id: 'g1', seat: 0, kind: 'grimoire', text: '', grimoire: { seats: [], bluffs: [], globals: [] } },
      { id: 'g2', seat: 1, kind: 'grimoire', text: '', grimoire: { seats: [], bluffs: [], globals: [] } },
    ] })
    await players[0].waitFor('inbox', (m) => m.messages.some((x) => x.id === 'g1'))
    players[0].send({ type: 'ack', id: 'g1' })
    await st.waitFor('host', (m) => m.messages.some((x) => x.id === 'g1' && !!x.readAt))
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, {
      method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ winner: 'good', results: [true, true, false], recap: null, game: { gameID: 'peer-1' }, roles: [{ name: '厨师', evil: false }, { name: '僧侣', evil: false }, { name: '小恶魔', evil: true }] }),
    })
    players[0].send({ type: 'mvpVote', seat: 0 })
    players[1].send({ type: 'mvpVote', seat: 0 })
    players[2].send({ type: 'mvpVote', seat: 1 })
    let a: PlayRecord[] = []
    for (let i = 0; i < 50 && !a[0]?.peerMvp; i++) {
      a = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
      if (!a[0]?.peerMvp) await new Promise((r) => setTimeout(r, 20))
    }
    expect(a[0]).toMatchObject({ gameId: 'peer-1', peerMvp: true, peerVotes: 2, peerVoters: 3, mvp: [], sawGrimoire: true })
    const b = (await call<PlayRecord[]>('/me/plays', { token: bob.token })).body
    expect(b[0].sawGrimoire).toBeUndefined()
    expect(b[0].peerMvp).toBe(false)
    expect(b[0].peerVotes).toBe(1)
    // 战绩里点开这一局：存着评选结果和各座位的昵称
    const d = (await call<FinalInfo>('/me/plays/peer-1', { token: alice.token })).body
    expect(d.mvp).toEqual({ counts: [2, 1, 0], winners: [0] })
    expect(d.names).toEqual(['玩家1', '玩家2', '玩家3'])

    // 以前的版本公布时没把评选结果存进战绩里的复盘：房间还在的话，说书人重新连上时补记一次
    await runInDurableObject(env.ROOM.get(env.ROOM.idFromName(code)), async (room, state) => {
      const data = (room as unknown as { data: Record<string, unknown> }).data
      delete data.mvpDetail
      await state.storage.put('room', data)
    })
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(alice.user.id)), (_, state) => {
      state.storage.sql.exec('DELETE FROM play_details')
    })
    expect((await call('/me/plays/peer-1', { token: alice.token })).status).toBe(404)
    const host = await connect(code)
    host.send({ type: 'hello', hostToken })
    let back: FinalInfo | undefined
    for (let i = 0; i < 50 && !back?.mvp; i++) {
      const r = await call<FinalInfo>('/me/plays/peer-1', { token: alice.token })
      if (r.status === 200) back = r.body
      if (!back?.mvp) await new Promise((r2) => setTimeout(r2, 20))
    }
    expect(back?.mvp).toEqual({ counts: [2, 1, 0], winners: [0] })
    // 战绩的时间不变（还是当时结束的时间）
    const after = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(after[0].endedAt).toBe(a[0].endedAt)

    // 以前各 1 票并列也记成当选的：读的时候按票数改过来，票数不动
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(alice.user.id)), async (_, state) => {
      const old = { ...after[0], detail: undefined, peerMvp: true, peerVotes: 1, perf: { ...after[0].perf, v: PERF_VERSION - 1 } }
      state.storage.sql.exec('UPDATE plays SET json = ?', JSON.stringify(old))
      const final = JSON.stringify({ ...back, mvp: { counts: [1, 1, 1], winners: [0, 1, 2] } })
      const gz = await new Response(new Blob([final]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
      state.storage.sql.exec('UPDATE play_details SET data = ?', gz)
    })
    const fixed = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(fixed[0]).toMatchObject({ peerMvp: false, peerVotes: 1, perf: { v: PERF_VERSION } })
  })

  it('记下个人表现和 AI 复盘里的 MVP', async () => {
    const alice = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 1, name: '玩家2' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: alice.token })
    await p.waitFor('account')
    const L = (type: number, messager: number, playerNumbers: number[] = [], playerCharacters: string[] = []) => ({ id: `${type}-${messager}-${Math.random()}`, timestamp: 1, type, messager, playerNumbers, playerCharacters })
    const game = {
      gameID: 'perf-1', playName: '暗流涌动', playersIsAlive: [false, true], playersAssignedCharacters: [{ name: '小恶魔', team: 'demon' }, { name: '厨师', team: 'townsfolk' }],
      allLogs: [L(9, 0), L(10, 0), L(4, 2, [2, 1]), L(5, 2, [2], ['厨师']), L(6, 1, [1])],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, {
      method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ winner: 'good', results: [false, true], recap: { mvpWinPlayer: '2号 厨师' }, game, roles: [{ name: '小恶魔', evil: true, team: 'demon' }, { name: '厨师', evil: false, team: 'townsfolk' }] }),
    })
    const plays = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(plays[0].perf).toMatchObject({ nominations: 1, votes: 1, votedOut: 1, votedDemon: 1, days: 1, nights: 1 })
    expect(plays[0].perf?.death).toBeUndefined()
    expect(plays[0].mvp).toEqual(['win'])
    // 游戏结束时活着 1 个
    expect(plays[0].perf).toMatchObject({ aliveEnd: 1, v: PERF_VERSION })
    // 旧版本算的表现（没有 v）：读的时候从存下的复盘重算
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(alice.user.id)), (_, state) => {
      state.storage.sql.exec('UPDATE plays SET json = ?', JSON.stringify({ ...plays[0], detail: undefined, perf: { nominations: 0, nominated: 0, votes: 0, votedOut: 0, votedDemon: 0, days: 0, nights: 0, minutes: 42 } }))
    })
    const again = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body
    expect(again[0].perf).toMatchObject({ nominations: 1, aliveEnd: 1, v: PERF_VERSION })
    // 精简过的复盘没有时间戳：时长用以前记的
    expect(again[0].perf?.minutes).toBe(42)
  })

  it('退出登录（发 null）以后不再记', async () => {
    const alice = await register()
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 1 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '玩家1' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: alice.token })
    await p.waitFor('account', (m) => m.username !== null)
    p.send({ type: 'account', token: null })
    await p.waitFor('account', (m) => m.username === null)
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, {
      method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ winner: 'good', results: [true], recap: null, game: { gameID: 'g9' }, roles: [{ name: '厨师', evil: false }] }),
    })
    expect((await call<PlayRecord[]>('/me/plays', { token: alice.token })).body).toHaveLength(0)
  })
})

describe('重算过的“这局新达成的成就”', () => {
  it('中转按登录了的玩家现在的战绩算，说书人不用登录就能取；隐藏战绩的不给', async () => {
    const alice = await register(uniq('爱丽丝'))
    const bob = await register(uniq('鲍勃'))
    const gameId = `notes-${crypto.randomUUID()}`
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    for (const [seat, who] of [[0, alice], [2, bob]] as const) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
      await p.waitFor('seated')
      p.send({ type: 'account', token: who.token })
      await p.waitFor('account')
    }
    const final = { winner: 'good', results: [true, true, false], recap: null, game: { gameID: gameId, playName: '暗流涌动' }, roles: [{ name: '厨师', evil: false }, { name: '洗衣妇', evil: false }, { name: '小恶魔', evil: true }] }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })

    const get = async (id = gameId) => (await call<{ seats: Record<string, { id: string; change: string }[]> }>(`/plays/${encodeURIComponent(id)}/achievements`)).body.seats
    const seats = await get()
    expect(Object.keys(seats).sort()).toEqual(['0', '2'])
    // 两个人都是第一局：初到小镇；爱丽丝赢了还有首胜，鲍勃输了没有
    const ids = (k: string) => seats[k].map((a) => a.id)
    expect(ids('0')).toEqual(expect.arrayContaining(['games', 'wins']))
    expect(ids('2')).toContain('games')
    expect(ids('2')).not.toContain('wins')
    expect(await get('no-such-game')).toEqual({})
    // “天亮了”按那桌的本地时间（说书人设备带来的时差）算，不按服务器的 UTC
    const tzFor = (hour: number) => ((((new Date().getUTCHours() - hour) % 24) + 36) % 24 - 12) * 60
    const at = async (hour: number) => (await call<{ seats: Record<string, { id: string }[]> }>(`/plays/${encodeURIComponent(gameId)}/achievements?tz=${tzFor(hour)}`)).body.seats['0'].map((a) => a.id)
    expect(await at(8)).toContain('earlyBird')
    expect(await at(15)).not.toContain('earlyBird')
    expect(await at(15)).not.toContain('nightOwl')
    // 隐藏了战绩：不给
    await call('/me/prefs', { token: bob.token, body: { hideStats: true } })
    expect(Object.keys(await get())).toEqual(['0'])
  })
})

describe('成就有多少玩家达成', () => {
  it('按所有有战绩的账号算，没玩过的不算；只有人数；一小时内用算好的；没登录不给', async () => {
    const [alice, bob, host, idle] = [await register(uniq('甲')), await register(uniq('乙')), await register(uniq('丙')), await register(uniq('丁'))]
    type Rates = { players: number; done: Record<string, number[]>; looks: Record<string, number> }
    const rates = async (token?: string) => call<Rates>('/me/achievement-rates?tz=480', token ? { token } : {})
    const play = async (seats: [number, { token: string }][]) => {
      const { code, hostToken } = (await (await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })).json()) as { code: string; hostToken: string }
      for (const [seat, who] of seats) {
        const p = await connect(code)
        p.send({ type: 'hello' })
        p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
        await p.waitFor('seated')
        p.send({ type: 'account', token: who.token })
        await p.waitFor('account')
      }
      const final = { winner: 'good', results: [true, false], recap: null, game: { gameID: `rates-${crypto.randomUUID()}`, playName: '暗流涌动' }, roles: [{ name: '厨师', evil: false }, { name: '小恶魔', evil: true }] }
      await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    }
    const before = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')).allUsers()
    let others = 0
    for (const u of before) if (![alice, bob, host, idle].some((x) => x.id === u.id) && await env.USERDATA.get(env.USERDATA.idFromName(u.id)).achievementLevels(null)) others++
    await play([[0, alice], [1, bob]])
    await call('/me/games/rh', { method: 'PUT', token: host.token, body: { savedAt: 10, data: JSON.stringify({ gameID: 'rh', playName: '暗流涌动', winner: 'good', playersAssignedCharacters: [{}, {}, {}, {}, {}], allLogs: [{ type: 9 }, { type: 10 }] }) } })
    expect((await rates()).status).toBe(401)
    const first = (await rates(idle.token)).body
    // 玩过的甲、乙和带过的丙；丁什么都没有
    expect(first.players).toBe(others + 3)
    expect(first.done.games[0]).toBeGreaterThanOrEqual(2)
    expect(first.done.wins[0]).toBeGreaterThanOrEqual(1)
    expect(first.done.wins[0]).toBeLessThan(first.players)
    expect(first.done.host[0]).toBeGreaterThanOrEqual(1)
    expect(Object.keys(first).sort()).toEqual(['done', 'looks', 'players'])
    // 装扮只有人数：玩过一局的甲、乙都有嫩芽；免费的、抽卡的不数
    expect(first.looks['hat.sprout']).toBeGreaterThanOrEqual(2)
    expect(first.looks['hat.sprout']).toBeLessThanOrEqual(first.players)
    expect(first.looks['hat.beret']).toBeUndefined()
    await play([[0, idle]])
    expect((await rates(alice.token)).body).toEqual(first)
  })
})

describe('说书人战绩', () => {
  it('同步上来的存档算出摘要；删掉的局不算', async () => {
    const alice = await register()
    const game = (winner: string) => JSON.stringify({ gameID: 'x', playName: '暗流涌动', winner, playersAssignedCharacters: [{}, {}, {}, {}, {}, {}, {}], allLogs: [{ type: 9 }, { type: 10 }, { type: 11 }, { type: 10 }] })
    expect((await call('/me/games/h1', { method: 'PUT', token: alice.token, body: { savedAt: 10, data: game('good') } })).status).toBe(200)
    expect((await call('/me/games/h2', { method: 'PUT', token: alice.token, body: { savedAt: 20, data: game('') } })).status).toBe(200)
    expect((await call('/me/games/h3', { method: 'PUT', token: alice.token, body: { savedAt: 30, data: game('evil') } })).status).toBe(200)
    await call('/me/games/h3', { method: 'DELETE', token: alice.token })
    const hosted = (await call<{ id: string }[]>('/me/hosted', { token: alice.token })).body
    expect(hosted).toEqual([
      { id: 'h2', savedAt: 20, playName: '暗流涌动', players: 7, days: 2, nights: 2, calmNights: 1, v: HOSTED_VERSION },
      { id: 'h1', savedAt: 10, playName: '暗流涌动', players: 7, winner: 'good', days: 2, nights: 2, calmNights: 1, v: HOSTED_VERSION },
    ])
    // 说书人也不能设“不计入战绩”了
    expect((await call('/me/hosted/h1/hidden', { method: 'POST', token: alice.token, body: { hidden: true } })).status).toBe(404)
  })
  it('云端结束了的局，不收没结束的旧版本；同步计划留结束了的', async () => {
    const alice = await register()
    const game = (winner: string, logs: number) => JSON.stringify({ gameID: 'k1', playName: '冰与火之歌', winner, playersAssignedCharacters: [{}, {}, {}], allLogs: Array(logs).fill({ type: 3 }) })
    expect((await call('/me/games/k1', { method: 'PUT', token: alice.token, body: { savedAt: 10, data: game('evil', 9) } })).status).toBe(200)
    // 停在第 3 天的旧页面醒来，保存时间更新，但没有胜负：不收
    const stale = await call<{ error: string }>('/me/games/k1', { method: 'PUT', token: alice.token, body: { savedAt: 50, data: game('', 5) } })
    expect(stale.status).toBe(400)
    expect((await call<{ savedAt: number }>('/me/games/k1', { token: alice.token })).body.savedAt).toBe(10)
    // 结束后接着玩、再结束：照常收
    expect((await call('/me/games/k1', { method: 'PUT', token: alice.token, body: { savedAt: 60, data: game('good', 12) } })).status).toBe(200)
    // 新版网页带 ended：本机没结束、比云端新，改成下载云端结束了的
    const plan = (await call<SyncPlan>('/me/sync', { token: alice.token, body: { games: [{ id: 'k1', savedAt: 90, ended: false }], recaps: [] } })).body
    expect(plan.pull).toEqual(['k1'])
    expect(plan.push).toEqual([])
    // 管理接口修存档：照样写进去
    expect((await call(`/admin/games/k1?uid=${alice.user.id}`, { method: 'POST', token: 'test-admin', body: JSON.parse(game('', 3)) })).status).toBe(200)
    // 换掉之前的旧版本留着（新的在前，最多 3 份），能取回整份
    const versions = (await call<{ n: number; savedAt: number; winner?: string; logs: number }[]>(`/admin/games/k1/versions?uid=${alice.user.id}`, { token: 'test-admin' })).body
    expect(versions.map((v) => [v.savedAt, v.winner, v.logs])).toEqual([[60, 'good', 12], [10, 'evil', 9]])
    const back = (await call<{ savedAt: number; save: { winner: string; allLogs: unknown[] } }>(`/admin/games/k1/versions/${versions[0].n}?uid=${alice.user.id}`, { token: 'test-admin' })).body
    expect([back.savedAt, back.save.winner, back.save.allLogs.length]).toEqual([60, 'good', 12])
    for (let i = 0; i < 4; i++) await call(`/admin/games/k1?uid=${alice.user.id}`, { method: 'POST', token: 'test-admin', body: JSON.parse(game('good', 20 + i)) })
    expect((await call<unknown[]>(`/admin/games/k1/versions?uid=${alice.user.id}`, { token: 'test-admin' })).body.length).toBe(3)
    expect((await call(`/admin/games/k2?uid=${alice.user.id}`, { method: 'POST', token: 'test-admin', body: JSON.parse(game('', 3)) })).status).toBe(400)
    // 连 AI 复盘一起放进去
    const withRecap = { ...JSON.parse(game('evil', 30)), gameID: 'k3' }
    expect((await call(`/admin/games/k3?uid=${alice.user.id}`, { method: 'POST', token: 'test-admin', body: { save: withRecap, recap: { headline: '复盘' } } })).body).toEqual({ ok: true, recap: true })
    const k3 = (await call<{ save: { gameID: string }; recap: { headline: string } }>(`/admin/games/k3?uid=${alice.user.id}`, { token: 'test-admin' })).body
    expect(k3.save.gameID).toBe('k3')
    expect(k3.recap.headline).toBe('复盘')
  })
  it('旧版本的摘要读的时候重算', async () => {
    const alice = await register()
    const data = JSON.stringify({ gameID: 'x', playName: '暗流涌动', winner: 'good', playersIsAlive: [true, false, true], playersAssignedCharacters: [{}, {}, {}], allLogs: [] })
    await call('/me/games/h1', { method: 'PUT', token: alice.token, body: { savedAt: 10, data } })
    // 改成旧版本（没有 v、没有 aliveEnd）的摘要
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(alice.user.id)), (_, state) => {
      state.storage.sql.exec('UPDATE game_summaries SET json = ?', JSON.stringify({ id: 'h1', savedAt: 10, playName: '暗流涌动', players: 3, winner: 'good', days: 0, nights: 0 }))
    })
    const hosted = (await call<{ aliveEnd?: number; v?: number }[]>('/me/hosted', { token: alice.token })).body
    expect(hosted[0]).toMatchObject({ aliveEnd: 2, v: HOSTED_VERSION })
  })
})

describe('管理接口：修正记错的战绩', () => {
  const admin = 'test-admin'
  it('没有口令就当没有；按实际座位重算角色、输赢、同桌，昵称跟着人；也能整局删掉', async () => {
    expect((await call('/admin/plays?name=x')).status).toBe(404)
    expect((await call('/admin/plays?name=x', { token: 'wrong' })).status).toBe(404)
    const alice = await register(uniq('爱丽丝'))
    const bob = await register(uniq('鲍勃'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    // 手机上爱丽丝坐 0 号、鲍勃坐 2 号，实际是反过来的
    for (const [seat, who] of [[0, alice], [2, bob]] as const) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: who.username })
      await p.waitFor('seated')
      p.send({ type: 'account', token: who.token })
      await p.waitFor('account')
    }
    const gameId = `fix-${uniq()}`
    const final = {
      winner: 'evil', results: [false, false, true], recap: null,
      game: { gameID: gameId, playName: '归乡邀约', playersIsAlive: [true, false, true] },
      roles: [{ name: '洗衣妇', evil: false, team: 'townsfolk' }, { name: '厨师', evil: false }, { name: '小恶魔', evil: true, team: 'demon' }],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })

    const list = await call<{ username: string; seat: number; role: string }[]>(`/admin/plays?id=${gameId}`, { token: admin })
    expect(list.body.map((x) => [x.username, x.seat, x.role]).sort()).toEqual([[alice.username, 0, '洗衣妇'], [bob.username, 2, '小恶魔']].sort())
    expect((await call(`/admin/plays/${gameId}/reseat`, { token: admin, body: { map: { 0: 2, 2: 2 } } })).status).toBe(400)
    const fixed = await call<{ fixed: unknown[] }>(`/admin/plays/${gameId}/reseat`, { token: admin, body: { map: { 0: 2, 2: 0 } } })
    expect(fixed.status).toBe(200)

    const a = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body.find((p) => p.gameId === gameId)!
    expect(a).toMatchObject({ seat: 2, role: '小恶魔', evil: true, win: true, team: 'demon', alive: true, nickname: alice.username })
    expect(a.mates).toEqual([{ id: bob.user.id, evil: false, name: bob.username }])
    const b = (await call<PlayRecord[]>('/me/plays', { token: bob.token })).body.find((p) => p.gameId === gameId)!
    expect(b).toMatchObject({ seat: 0, role: '洗衣妇', evil: false, win: false, team: 'townsfolk', nickname: bob.username })
    // 换角色图标：战绩和复盘里都换，别的不动；太大的、不是图片的不收
    const small = `data:image/png;base64,${'A'.repeat(5000)}`
    expect((await call(`/admin/plays/${gameId}/icons`, { token: 'wrong', body: { icons: { 小恶魔: small } } })).status).toBe(404)
    for (const bad of [`data:image/png;base64,${'A'.repeat(20_000)}`, 'data:text/html;base64,AAAA', 'javascript:1']) {
      expect((await call(`/admin/plays/${gameId}/icons`, { token: admin, body: { icons: { 小恶魔: bad } } })).status).toBe(400)
    }
    expect((await call(`/admin/plays/${gameId}/icons`, { token: admin, body: { icons: { 小恶魔: small } } })).status).toBe(200)
    expect((await call<PlayRecord[]>('/me/plays', { token: alice.token })).body.find((p) => p.gameId === gameId)).toEqual({ ...a, icon: small })
    expect((await call<PlayRecord[]>('/me/plays', { token: bob.token })).body.find((p) => p.gameId === gameId)).toEqual(b)
    const withIcon = (await call<FinalInfo>(`/me/plays/${gameId}`, { token: bob.token })).body
    expect(withIcon.roles!.map((r) => r.icon)).toEqual([undefined, undefined, small])
    expect(withIcon).toMatchObject({ winner: 'evil', results: [false, false, true] })
    // 复盘里的座位昵称也换过来
    const d = await call<FinalInfo>(`/me/plays/${gameId}`, { token: alice.token })
    expect(d.body.names).toEqual([bob.username, '', alice.username])

    const del = await call<{ deleted: string[] }>(`/admin/plays/${gameId}`, { method: 'DELETE', token: admin })
    expect(del.body.deleted.sort()).toEqual([alice.username, bob.username].sort())
    expect((await call<PlayRecord[]>('/me/plays', { token: alice.token })).body.some((p) => p.gameId === gameId)).toBe(false)
    expect((await call(`/me/plays/${gameId}`, { token: bob.token })).status).toBe(404)
  })
})

describe('同一个存档里接着玩的第二局', () => {
  const admin = 'test-admin'
  it('结束游戏的记录编号不一样就另起战绩编号，不盖掉上一局；管理接口能把盖掉的局分开、按别人的复盘恢复', async () => {
    const alice = await register(uniq('爱丽丝'))
    const bob = await register(uniq('鲍勃'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    let last: Client | null = null
    for (const [seat, who] of [[0, alice], [1, bob]] as const) {
      const p = last = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: who.username })
      await p.waitFor('seated')
      p.send({ type: 'account', token: who.token })
      await p.waitFor('account')
    }
    const gameID = `same-${uniq()}`
    const up = (endId: string | undefined, evilSeat: number) => exports.default.fetch(`${BASE}/rooms/${code}/final`, {
      method: 'POST', headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({
        winner: 'evil', results: [evilSeat === 0, evilSeat === 1], recap: null, game: { gameID, playName: '归乡邀约' },
        roles: [{ name: evilSeat === 0 ? '小恶魔' : '厨师', evil: evilSeat === 0 }, { name: evilSeat === 1 ? '小恶魔' : '厨师', evil: evilSeat === 1 }],
        ...(endId ? { endId } : {}),
      }),
    })
    await up('end-aaaaaaaa-1', 0)
    await up('end-aaaaaaaa-1', 0) // AI 复盘好了又传一次：还是同一局
    expect((await last!.waitFor('room', (m) => (m.room.ended?.version ?? 0) >= 2)).room.ended?.playId).toBeUndefined()
    await up('end-bbbbbbbb-2', 1) // 接着玩的第二局
    // 玩家页按 playId 找这一局的战绩（算这局新达成的成就），不拿到第一局的
    const ended = await last!.waitFor('room', (m) => !!m.room.ended?.playId)
    expect(ended.room.ended?.playId).toBe(`${gameID}-end-bbbb`)
    const plays = (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body.filter((p) => p.gameId.startsWith(gameID))
    expect(plays.map((p) => [p.gameId, p.role]).sort()).toEqual([[gameID, '小恶魔'], [`${gameID}-end-bbbb`, '厨师']].sort())

    // 以前的中转没分开：第二局把第一局盖掉了。模拟：鲍勃只剩第二局（编号是第一局的），爱丽丝还有第一局
    await call(`/admin/plays/${gameID}-end-bbbb`, { method: 'DELETE', token: admin })
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(bob.user.id)), (_, state) => {
      state.storage.sql.exec('DELETE FROM plays WHERE game_id = ?', gameID)
      state.storage.sql.exec('INSERT INTO plays (game_id, ended_at, json) VALUES (?, 1, ?)', gameID, JSON.stringify({ gameId: gameID, seat: 1, role: '小恶魔', playerCount: 2 }))
    })
    const d = await call<{ names: string[]; roles: string[] }>(`/admin/plays/${gameID}/detail?user=${alice.user.id}`, { token: admin })
    expect(d.body.names).toEqual([alice.username, bob.username])
    expect(d.body.roles).toEqual(['小恶魔（邪恶）', '厨师'])
    // ?all=1 列出所有记过的局
    const all = await call<{ gameId: string; users: string[] }[]>('/admin/plays?all=1', { token: admin })
    expect(all.body.find((g) => g.gameId === gameID)?.users.sort()).toEqual([alice.username, bob.username].sort())
    // ?raw=1 拿整份精简复盘（全部记录）
    const raw = await call<{ game: { allLogs: unknown[] } }>(`/admin/plays/${gameID}/detail?user=${alice.user.id}&raw=1`, { token: admin })
    expect(raw.body.game.allLogs).toEqual([])
    expect((await call<{ moved: string[] }>(`/admin/plays/${gameID}/move`, { token: admin, body: { users: [bob.user.id], to: `${gameID}-2` } })).body.moved).toEqual([bob.username])
    // 已经有这一局的不能重记
    expect((await call(`/admin/plays/${gameID}/rebuild`, { token: admin, body: { from: alice.user.id, seats: { [alice.user.id]: 0 } } })).status).toBe(400)
    const r = await call<{ rebuilt: { seat: number; role: string; nickname: string }[] }>(`/admin/plays/${gameID}/rebuild`, { token: admin, body: { from: alice.user.id, seats: { [bob.user.id]: 1 } } })
    expect(r.body.rebuilt).toEqual([{ username: bob.username, seat: 1, role: '厨师', nickname: bob.username }])
    const b = (await call<PlayRecord[]>('/me/plays', { token: bob.token })).body
    expect(b.find((p) => p.gameId === gameID)).toMatchObject({ seat: 1, role: '厨师', win: false, playName: '归乡邀约', detail: true, mates: [{ id: alice.user.id, evil: true }] })
    expect(b.find((p) => p.gameId === `${gameID}-2`)).toMatchObject({ role: '小恶魔' })

    // 结束前就离开座位的人：昵称是空的，补上；已经有的昵称不改，同桌名单按记了这一局的账号重算
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(bob.user.id)), async (o) => {
      const play = (await o.rawPlays()).find((p) => p.gameId === gameID)!
      await o.replacePlay({ ...play, nickname: '', mates: [] }, JSON.stringify({ ...JSON.parse((await o.playDetail(gameID))!), names: [alice.username, ''] }))
    })
    expect((await call(`/admin/plays/${gameID}/names`, { token: admin, body: { names: { 5: '小红' } } })).status).toBe(400)
    const named = await call<{ changed: { username: string; nickname: string; names: string[] }[] }>(`/admin/plays/${gameID}/names`, { token: admin, body: { names: { 0: '别的', 1: '小红' } } })
    expect(named.body.changed.find((x) => x.username === bob.username)).toMatchObject({ nickname: '小红', names: [alice.username, '小红'] })
    expect((await call<PlayRecord[]>('/me/plays', { token: bob.token })).body.find((p) => p.gameId === gameID)).toMatchObject({ nickname: '小红', role: '厨师', mates: [{ id: alice.user.id, evil: true }] })
    expect((await call<{ id: string; name: string }[]>('/admin/users', { token: admin })).body).toContainEqual({ id: bob.user.id, name: bob.username })
    expect((await call('/admin/users', { token: alice.token })).status).toBe(404)
  })

  it('补上漏记的提名：每个人的复盘都换、表现重算，胜负昵称不动；少了原来的记录不收', async () => {
    const alice = await register(uniq('爱丽丝'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '小红' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: alice.token })
    await p.waitFor('account')
    const gameId = `logs-${uniq()}`
    const log = (id: string, type: number, messager: number, playerNumbers: number[] = []) => ({ id, type, messager, playerNumbers, playerCharacters: [], playerTeams: [], message: '', characterName: '', logText: '' })
    const logs = [log('a', 8, 0), log('b', 9, 0), log('c', 10, 0), log('d', 6, 2, [2])]
    const final = {
      winner: 'good', results: [true, true, false], recap: null,
      game: { gameID: gameId, playName: '归乡邀约', playersIsAlive: [true, false, true], playersAssignedCharacters: [{ name: '刀客', team: 'townsfolk' }, { name: '敲钟人', team: 'townsfolk' }, { name: '小恶魔', team: 'demon' }], allLogs: logs },
      roles: [{ name: '刀客', evil: false, team: 'townsfolk' }, { name: '敲钟人', evil: false, team: 'townsfolk' }, { name: '小恶魔', evil: true, team: 'demon' }],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    const mine = async () => (await call<PlayRecord[]>('/me/plays', { token: alice.token })).body.find((x) => x.gameId === gameId)!
    expect((await mine()).perf?.nominations).toBe(0)
    const url = `/admin/plays/${gameId}/logs`
    expect((await call(url, { token: alice.token, body: { logs } })).status).toBe(404)
    expect((await call(url, { token: admin, body: {} })).status).toBe(400)
    expect((await call(url, { token: admin, body: { logs: logs.slice(1) } })).status).toBe(400)
    const fixed = await call<{ changed: unknown[] }>(url, { token: admin, body: { logs: [...logs.slice(0, 3), log('new', 4, 1, [1, 2]), logs[3]] } })
    expect(fixed.body.changed).toEqual([{ username: alice.username, seat: 0, added: 1, nominations: 1, nominated: 0 }])
    expect(await mine()).toMatchObject({ nickname: '小红', role: '刀客', win: true, alive: true, perf: { nominations: 1 } })
    const raw = await call<{ game: { allLogs: { id: string }[] } }>(`/admin/plays/${gameId}/detail?user=${alice.user.id}&raw=1`, { token: admin })
    expect(raw.body.game.allLogs.map((l) => l.id)).toEqual(['a', 'b', 'c', 'new', 'd'])
  })
  it('改胜负：每个人的输赢按阵营重算，记录里最后那句也改（AI 说书判错了，2026-12-29）', async () => {
    const [alice, bob] = [await register(uniq('爱丽丝')), await register(uniq('鲍勃'))]
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    for (const [seat, who] of [alice, bob].entries()) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: who.username })
      await p.waitFor('seated')
      p.send({ type: 'account', token: who.token })
      await p.waitFor('account')
    }
    const gameId = `winner-${uniq()}`, text = '游戏结束：善良阵营胜利'
    const final = {
      winner: 'good', results: [true, false], recap: null,
      game: { gameID: gameId, playName: '静物', winner: 'good', allLogs: [{ id: 'z', type: 3, messager: 21, message: text, logText: `21号玩家：${text}`, playerNumbers: [], playerCharacters: [], playerTeams: [], characterName: '说书人' }] },
      roles: [{ name: '哲学家', evil: false, team: 'townsfolk' }, { name: '普卡', evil: true, team: 'demon' }],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    const url = `/admin/plays/${gameId}/winner`
    expect((await call(url, { token: alice.token, body: { winner: 'evil' } })).status).toBe(404)
    expect((await call(url, { token: admin, body: { winner: '邪恶' } })).status).toBe(400)
    const { body } = await call<{ changed: { username: string; win: boolean }[] }>(url, { token: admin, body: { winner: 'evil' } })
    expect(Object.fromEntries(body.changed.map((x) => [x.username, x.win]))).toEqual({ [alice.username]: false, [bob.username]: true })
    const play = (await call<PlayRecord[]>('/me/plays', { token: bob.token })).body.find((x) => x.gameId === gameId)!
    expect(play).toMatchObject({ winner: 'evil', win: true, role: '普卡', nickname: bob.username })
    const raw = await call<{ winner: string; results: boolean[]; game: { winner: string; allLogs: { message: string; logText: string }[] } }>(`/admin/plays/${gameId}/detail?user=${alice.user.id}&raw=1`, { token: admin })
    expect(raw.body).toMatchObject({ winner: 'evil', results: [false, true], game: { winner: 'evil', allLogs: [{ message: '游戏结束：邪恶阵营胜利', logText: '21号玩家：游戏结束：邪恶阵营胜利' }] } })
  })
  it('改一个座位的阵营，他的输赢和同桌的战绩一起重算（忘了改阵营的双面人，2026-12-28）', async () => {
    const [alice, bob] = [await register(uniq('爱丽丝')), await register(uniq('鲍勃'))]
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    for (const [seat, who] of [alice, bob].entries()) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: who.username })
      await p.waitFor('seated')
      p.send({ type: 'account', token: who.token })
      await p.waitFor('account')
    }
    const gameId = `side-${uniq()}`
    const final = {
      winner: 'good', results: [true, false, false], recap: null, game: { gameID: gameId, playName: '归乡邀约' },
      roles: [{ name: '刀客', evil: false, team: 'townsfolk' }, { name: '双面人', evil: true, team: 'outsider' }, { name: '小恶魔', evil: true, team: 'demon' }],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    const mine = async (token: string) => (await call<PlayRecord[]>('/me/plays', { token })).body.find((x) => x.gameId === gameId)!
    expect(await mine(bob.token)).toMatchObject({ evil: true, win: false })
    const fixed = await call<{ changed: unknown[] }>(`/admin/plays/${gameId}/roles`, { token: admin, body: { roles: { 1: { name: '双面人', team: 'outsider', evil: false } } } })
    expect(fixed.body.changed).toHaveLength(2)
    expect(await mine(bob.token)).toMatchObject({ role: '双面人', evil: false, win: true })
    expect(await mine(alice.token)).toMatchObject({ role: '刀客', win: true, mates: [{ id: bob.user.id, evil: false }] })
    const d = await call<{ results: boolean[] }>(`/admin/plays/${gameId}/detail?user=${alice.user.id}`, { token: admin })
    expect(d.body.results).toEqual([true, true, false])
  })
})

describe('登录口令过期、退出所有设备', () => {
  it('90 天没用的口令失效，定时任务清掉；退出所有设备后几台都要重新登录', async () => {
    const sub = `g-${crypto.randomUUID()}`
    const a = await googleLogin({ sub, name: uniq('甲') })
    const b = await googleLogin({ sub, name: uniq('甲') })
    expect((await call('/me', { token: a.body.token })).status).toBe(200)
    // 把 a 的口令改成 91 天前用过
    await runInDurableObject(env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')), async (_, state) => {
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(a.body.token))), (x) => x.toString(16).padStart(2, '0')).join('')
      state.storage.sql.exec('UPDATE sessions SET used_at = ? WHERE hash = ?', Date.now() - 91 * 24 * 3600e3, hash)
    })
    expect((await call('/me', { token: a.body.token, method: 'POST' })).status).not.toBe(200)
    expect((await call('/me', { token: b.body.token })).status).toBe(200)
    const c = await googleLogin({ sub, name: uniq('甲') })
    expect((await call('/auth/logout-all', { token: c.body.token, body: {} })).status).toBe(200)
    expect((await call('/me', { token: b.body.token })).status).toBe(401)
    expect((await call('/me', { token: c.body.token })).status).toBe(401)
  })
})

describe('开房间限流', () => {
  it('同一个 IP 一分钟最多开 10 个', async () => {
    const open = () => exports.default.fetch(`${BASE}/rooms`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify({ seats: 5 }) })
    const codes = []
    for (let i = 0; i < 10; i++) codes.push((await open()).status)
    expect(codes.every((s) => s === 200)).toBe(true)
    expect((await open()).status).toBe(429)
    // 别的 IP 不受影响
    expect((await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.10' }, body: '{}' })).status).toBe(200)
  })
})

describe('定时任务：备份和恢复', () => {
  it('备份每个账号的数据，恢复后回到备份时的样子', async () => {
    const a = await register()
    await call('/me/games/bk1', { token: a.token, method: 'PUT', body: { savedAt: 1000, data: JSON.stringify({ gameID: 'bk1', playName: '备份测试' }) } })
    let report = await call<{ finished: boolean; backedUp: number; day: string }>('/admin/daily', { token: 'test-admin', body: {} })
    while (!report.body.finished) report = await call('/admin/daily', { token: 'test-admin', body: {} })
    const day = report.body.day
    expect((await call<string[]>('/admin/backups', { token: 'test-admin' })).body).toContain(day)
    // 删掉存档，再从备份恢复
    await call('/me/games/bk1', { token: a.token, method: 'DELETE' })
    expect((await call('/me/games/bk1', { token: a.token })).status).toBe(404)
    expect((await call('/admin/restore', { token: 'test-admin', body: { user: a.user.id, day } })).status).toBe(200)
    const got = await call<{ data: string }>('/me/games/bk1', { token: a.token })
    expect(got.status).toBe(200)
    expect(JSON.parse(got.body.data).playName).toBe('备份测试')
    const stats = await call<{ users: number; backup: boolean }>('/admin/stats', { token: 'test-admin' })
    expect(stats.body.users).toBeGreaterThan(0)
    expect(stats.body.backup).toBe(true)
  })
})

describe('备份不会超出 R2 免费额度', () => {
  it('这个月写入到了上限就停止备份，记下原因', async () => {
    await register()
    const month = new Date().toISOString().slice(0, 7)
    await runInDurableObject(env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')), async (_, state) => {
      await state.storage.put('dailyProgress', { day: '', done: 0 })
      await state.storage.put('backupUsage', { month, writes: 200_000, bytes: 0 })
    })
    const before = (await env.BACKUP.list()).objects.length
    const r = await call<{ backedUp: number; blocked?: string }>('/admin/daily', { token: 'test-admin', body: {} })
    expect(r.body.backedUp).toBe(0)
    expect(r.body.blocked).toContain('上限')
    expect((await env.BACKUP.list()).objects.length).toBe(before)
    const stats = await call<{ backupUsage: { blocked?: string } }>('/admin/stats', { token: 'test-admin' })
    expect(stats.body.backupUsage.blocked).toContain('上限')
  })
})

describe('好友', () => {
  type Friend = { id: string; name: string; privateStats?: boolean; room?: { code: string; role: string } }
  const friends = async (token: string) => (await call<Friend[]>('/me/friends', { token })).body
  /** 房间那边查账号是异步的，等到条件成立 */
  async function until(fn: () => Promise<boolean>) {
    for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)) }
    throw new Error('等不到')
  }

  it('管理接口替说书人补上没送到的结束：只认他正在带的这一局，玩家进结算，战绩按存档里的结束时刻记，不能补两次', async () => {
    const host = await register(uniq('说书人'))
    const player = await register(uniq('玩家'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const h = await connect(code)
    h.send({ type: 'hello', hostToken })
    await h.waitFor('host')
    h.send({ type: 'account', token: host.token, gameId: 'late-1' })
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 1, name: '小红' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: player.token })
    type Info = { code: string; gameId: string; ended: unknown; seats: { name: string; userId?: string }[][] } | null
    const info = async () => (await call<Info>(`/admin/hosting?uid=${host.user.id}`, { token: 'test-admin' })).body
    const all = async () => (await call<{ uid: string; gameId: string }[]>('/admin/hosting', { token: 'test-admin' })).body
    await until(async () => (await info())?.seats[1][0]?.userId === player.user.id)
    expect(await info()).toMatchObject({ code, gameId: 'late-1', ended: null, seats: [[], [{ name: '小红' }]] })
    // 不写 uid：所有开着的房间一次列出
    expect((await all()).find((r) => r.uid === host.user.id)).toMatchObject({ code, gameId: 'late-1' })
    const endedAt = Date.now() - 5 * 60 * 60 * 1000
    const final = (gameID: string) => ({ winner: 'evil', results: [true, false], recap: null, endId: 'e1', roles: [{ name: '小恶魔', evil: true }, { name: '洗衣妇', evil: false }], game: { gameID, playName: '晚到的局', endedAt } })
    const send = async (id: string, gameID = id, token = 'test-admin') => (await call(`/admin/hosting/${id}/final?uid=${host.user.id}`, { token, body: final(gameID) })).status
    expect(await send('late-1', 'late-1', 'wrong')).toBe(404)
    expect(await send('other')).toBe(400)
    expect(await send('late-1', 'other')).toBe(400)
    expect(await send('late-1')).toBe(200)
    expect((await p.waitFor('room', (m) => !!m.room.ended)).room.ended).toMatchObject({ winner: 'evil', gameId: 'late-1' })
    const plays = (await call<{ plays: { gameId: string; endedAt: number; role: string; win: boolean }[] }>('/me/plays', { token: player.token })).body
    const list = Array.isArray(plays) ? plays : plays.plays
    expect(list.find((x) => x.gameId === 'late-1')).toMatchObject({ role: '洗衣妇', win: false, endedAt })
    expect(await send('late-1')).toBe(400)
  })

  it('网页出错的报告：谁都能发，同样的错只记一行、数次数；只有站长和管理口令看得到，站长能删', async () => {
    const owner = await register(uniq('站长'))
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id } })
    const err = { page: '/online/', msg: 'TypeError: x is undefined', stack: 'at f (boot.js:1:2)', ua: 'iPhone', ver: 'v0120' }
    expect((await call('/errors', { body: err })).status).toBe(200)
    expect((await call('/errors', { body: err })).status).toBe(200)
    expect((await call('/errors', { body: { ...err, msg: '' } })).status).toBe(400)
    expect((await call('/errors', { body: 'not json' })).status).toBe(400)
    expect((await call('/me/owner/errors', { token: (await register(uniq('玩家'))).token })).status).toBe(403)
    const list = (await call<{ key: string; msg: string; count: number }[]>('/me/owner/errors', { token: owner.token })).body
    const mine = list.find((x) => x.msg === err.msg)
    expect(mine?.count).toBe(2)
    expect((await call<{ errors: number; asr: unknown[] }>('/me/owner', { token: owner.token })).body.errors).toBeGreaterThan(0)
    expect((await call<{ key: string }[]>('/admin/errors', { token: 'test-admin' })).body.some((x) => x.key === mine!.key)).toBe(true)
    expect((await call('/admin/errors', { token: owner.token })).status).toBe(404)
    expect((await call('/admin/errors', { token: 'test-admin', method: 'DELETE' })).status).toBe(404)
    await call('/me/owner/errors/' + encodeURIComponent(mine!.key), { token: owner.token, method: 'DELETE' })
    expect((await call<{ msg: string }[]>('/me/owner/errors', { token: owner.token })).body.some((x) => x.msg === err.msg)).toBe(false)
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id, on: false } })
  })

  it('站长自动和所有人是好友：设的时候和已有的人互相加上（删过的也恢复），之后新注册的也加上；撤了不再加新的', async () => {
    const old = await register(uniq('老玩家'))
    const owner = await register(uniq('站长'))
    type F = { id: string }[]
    const friendsOf = async (token: string) => (await call<F>('/me/friends', { token })).body.map((f) => f.id)
    await call('/me/friends', { token: old.token, body: { code: owner.user.friendCode } })
    await call(`/me/friends/${owner.user.id}/remove`, { token: old.token, body: {} })
    expect(await friendsOf(old.token)).not.toContain(owner.user.id)
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id } })
    expect(await friendsOf(owner.token)).toContain(old.user.id)
    expect(await friendsOf(old.token)).toContain(owner.user.id)
    const fresh = await register(uniq('新玩家'))
    expect(await friendsOf(fresh.token)).toContain(owner.user.id)
    expect(await friendsOf(owner.token)).toContain(fresh.user.id)
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id, on: false } })
    const later = await register(uniq('更新的玩家'))
    expect(await friendsOf(later.token)).not.toContain(owner.user.id)
    expect(await friendsOf(owner.token)).toContain(fresh.user.id)
  })

  it('站长后台：只有站长能用；看全站对局、开着的房间，替说书人结束、补 AI 复盘', async () => {
    const owner = await register(uniq('站长'))
    const host = await register(uniq('说书人'))
    const player = await register(uniq('玩家'))
    expect((await call('/me/owner', { token: owner.token })).status).toBe(403)
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id } })
    expect((await call<{ users: number }>('/me/owner', { token: owner.token })).body.users).toBeGreaterThan(0)
    // 网页和中转不在同一个域名：返回要带跨域头，不然浏览器拿不到（2026-12-20 上线后入口一直不出来）
    for (const path of ['/me/owner', '/me/owner/games', '/me/owner/rooms', '/me/owner/users', '/me/owner/draws', '/me/owner/feedback']) {
      const res = await exports.default.fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${owner.token}` } })
      expect(res.headers.get('Access-Control-Allow-Origin'), path).toBe('*')
    }
    expect((await call('/me/owner', { token: host.token })).status).toBe(403)
    // 说书人没登录的房间也列出来，结束后看得到整局和群聊
    const loose = (await (await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })).json()) as { code: string; hostToken: string }
    const lh = await connect(loose.code)
    lh.send({ type: 'hello', hostToken: loose.hostToken })
    await lh.waitFor('host')
    lh.send({ type: 'group', id: 'g1', name: '密谋', seats: [0, 1] })
    lh.send({ type: 'groupSay', group: 'g1', id: 'm1', text: '醒了' })
    await until(async () => (await call<{ code: string; uid: string }[]>('/me/owner/rooms', { token: owner.token })).body.some((r) => r.code === loose.code && !r.uid))
    const whole = `/me/owner/rooms/${loose.code}/game`
    expect((await call(`${whole}?live=1`, { token: owner.token })).status).toBe(404)
    const looseFinal = { winner: 'good', results: [true, true], recap: null, endId: 'e0', roles: [{ name: '洗衣妇', evil: false }, { name: '厨师', evil: false }], game: { gameID: 'loose-1', playName: '没登录的局', allLogs: [] } }
    await exports.default.fetch(`${BASE}/rooms/${loose.code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${loose.hostToken}` }, body: JSON.stringify(looseFinal) })
    await until(async () => (await call(whole, { token: owner.token })).status === 200)
    expect((await call(whole, { token: owner.token })).body).toMatchObject({ winner: 'good', game: { playName: '没登录的局', groupChats: [{ name: '密谋', messages: [{ text: '醒了' }] }] } })
    // 说书人同步了一局没结束的存档、开着房间，玩家坐着
    const save = { gameID: 'owner-1', playName: '站长帮忙的局', playersAssignedCharacters: [{ name: '小恶魔' }, { name: '洗衣妇' }], allLogs: [] }
    expect((await call('/me/games/owner-1', { token: host.token, method: 'PUT', body: { savedAt: Date.now() - 60_000, data: JSON.stringify(save) } })).status).toBe(200)
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const h = await connect(code)
    h.send({ type: 'hello', hostToken })
    await h.waitFor('host')
    h.send({ type: 'account', token: host.token, gameId: 'owner-1' })
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 1, name: '小红' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: player.token })
    type Room = { code: string; gameId: string; uid: string; host: string; ended: unknown; seats: { name: string }[][] }
    const rooms = async () => (await call<Room[]>('/me/owner/rooms', { token: owner.token })).body
    await until(async () => (await rooms()).some((r) => r.code === code))
    expect((await rooms()).find((r) => r.code === code)).toMatchObject({ gameId: 'owner-1', uid: host.user.id, host: host.user.username, ended: null })
    // 还没开局的能直接关；开了局的不能，不是站长的也不能
    const idle = (await call<{ code: string; hostToken: string }>('/rooms', { body: { seats: 5 } })).body
    const lazy = await connect(idle.code)
    lazy.send({ type: 'hello', hostToken: idle.hostToken })
    await lazy.waitFor('host')
    lazy.send({ type: 'phase', phase: '配版', night: false })
    await lazy.waitFor('room', (m) => m.room.phase === '配版')
    expect((await call(`/me/owner/rooms/${idle.code}/close`, { token: host.token, body: {} })).status).toBe(403)
    expect((await call(`/me/owner/rooms/${idle.code}/close`, { token: owner.token, body: {} })).status).toBe(200)
    expect(await lazy.waitFor('error')).toMatchObject({ code: 'closed', message: '管理员关闭了房间' })
    expect((await call(`/me/owner/rooms/${idle.code}/close`, { token: owner.token, body: {} })).status).toBe(400)
    h.send({ type: 'phase', phase: '第1夜', night: true })
    await h.waitFor('room', (m) => !!m.room.night)
    expect((await call(`/me/owner/rooms/${code}/close`, { token: owner.token, body: {} })).status).toBe(400)
    // 替说书人结束：玩家进结算、战绩记上，结束了的存档存回说书人账号
    const ended = { ...save, winner: 'evil', endedAt: Date.now() }
    const final = { winner: 'evil', results: [true, false], recap: null, endId: 'e1', roles: [{ name: '小恶魔', evil: true }, { name: '洗衣妇', evil: false }], game: ended }
    expect((await call('/me/owner/rooms/' + host.user.id + '/owner-1/final', { token: host.token, body: final })).status).toBe(403)
    expect((await call('/me/owner/rooms/' + host.user.id + '/owner-1/final', { token: owner.token, body: final })).status).toBe(200)
    expect((await p.waitFor('room', (m) => !!m.room.ended)).room.ended).toMatchObject({ winner: 'evil', gameId: 'owner-1' })
    const one = await call<{ game: { winner?: string }; recap: unknown }>('/me/owner/games/' + host.user.id + '/owner-1', { token: owner.token })
    expect(one.body).toMatchObject({ game: { winner: 'evil' }, recap: null })
    const games = (await call<{ hosted: { id: string; uid: string }[]; plays: { gameId: string }[] }>('/me/owner/games', { token: owner.token })).body
    expect(games.hosted.find((g) => g.id === 'owner-1')).toMatchObject({ uid: host.user.id })
    expect(games.plays.find((g) => g.gameId === 'owner-1')).toBeUndefined()
    // 补 AI 复盘：发给房间里的人，记进玩家战绩，存进说书人账号
    const recap = { winner: '邪恶', mvp: [{ seat: 2, reason: '好' }] }
    expect((await call<{ room?: string }>('/me/owner/games/' + host.user.id + '/owner-1/recap', { token: owner.token, body: { recap } })).body.room).toBe(code)
    expect((await call<FinalInfo>('/me/plays/owner-1', { token: player.token })).body.recap).toMatchObject(recap)
    expect((await call<{ recap: unknown }>('/me/owner/games/' + host.user.id + '/owner-1', { token: owner.token })).body.recap).toMatchObject(recap)
    // 结束了的也能关，有人还开着页面也一样：投了的 MVP 先公布、记进战绩，所有人退出，战绩还在
    p.send({ type: 'mvpVote', seat: 0 })
    await p.waitFor('room', (m) => m.room.ended?.mvp?.voted === 1)
    expect((await rooms()).find((r) => r.code === code)).toMatchObject({ inside: 2 })
    expect((await call(`/me/owner/rooms/${code}/close`, { token: owner.token, body: {} })).status).toBe(200)
    expect(await p.waitFor('error')).toMatchObject({ code: 'closed', message: '管理员关闭了房间' })
    expect((await rooms()).some((r) => r.code === code)).toBe(false)
    expect((await call<FinalInfo>('/me/plays/owner-1', { token: player.token })).body.mvp).toMatchObject({ counts: [1, 0] })
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id, on: false } })
  })

  it('开了下一局以后才生成的 AI 复盘：同步到说书人账号时，玩家的战绩里也有；别人塞不进来', async () => {
    const host = await register(uniq('说书人')), player = await register(uniq('玩家')), other = await register(uniq('别人'))
    const open = async (gameId: string, by: { token: string }) => {
      const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
      const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
      const h = await connect(code)
      h.send({ type: 'hello', hostToken })
      await h.waitFor('host')
      h.send({ type: 'account', token: by.token, gameId })
      await until(async () => (await call<{ gameId: string } | null>('/me/room', { token: by.token })).body?.gameId === gameId)
      return { code, hostToken }
    }
    const final = (gameID: string, recap: unknown = null) => ({ winner: 'evil', results: [true, false], recap, endId: 'e1', roles: [{ name: '小恶魔', evil: true }, { name: '洗衣妇', evil: false }], game: { gameID, playName: '连着带', winner: 'evil', endedAt: Date.now(), allLogs: [], playersAssignedCharacters: [{ name: '小恶魔' }, { name: '洗衣妇' }] } })
    const end = (r: { code: string; hostToken: string }, gameID: string) => exports.default.fetch(`${BASE}/rooms/${r.code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${r.hostToken}` }, body: JSON.stringify(final(gameID)) })
    const first = await open('after-1', host)
    const p = await connect(first.code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 1, name: '小红' })
    await p.waitFor('seated')
    p.send({ type: 'account', token: player.token })
    await p.waitFor('account')
    expect((await end(first, 'after-1')).status).toBe(200)
    const mine = async () => (await call<FinalInfo>('/me/plays/after-1', { token: player.token })).body.recap
    expect(await mine()).toBeNull()
    // 说书人开了下一局：房间换了
    await open('after-2', host)
    const put = (token: string, recap: unknown) => call('/me/recaps/after-1', { method: 'PUT', token, body: JSON.stringify(recap) })
    const a = { headline: '一', mvpWinPlayer: '1号', mvpLosePlayer: '2号' }
    expect((await put(host.token, a)).status).toBe(200)
    expect(await mine()).toEqual(a)
    // 停在结算页的玩家也收到新的一份
    expect((await (await exports.default.fetch(`${BASE}/rooms/${first.code}/final`)).json() as FinalInfo).recap).toEqual(a)
    expect((await call<PlayRecord[]>('/me/plays', { token: player.token })).body.find((x) => x.gameId === 'after-1')?.mvp).toEqual(['lose'])
    // 不是他带的：拿着局编号传、另开房间结束同一个编号，都改不了别人的战绩
    expect((await put(other.token, { headline: '假的' })).status).toBe(200)
    expect(await mine()).toEqual(a)
    expect((await end(await open('after-1', other), 'after-1')).status).toBe(200)
    await put(other.token, { headline: '假的' })
    expect(await mine()).toEqual(a)
    // 房间没了（一天后）：直接改战绩
    await runInDurableObject(env.ROOM.get(env.ROOM.idFromName(first.code)), async (o, state) => { await state.storage.deleteAll(); (o as unknown as { data: unknown }).data = null })
    const b = { headline: '二', mvpWinPlayer: '1号' }
    await put(host.token, b)
    expect(await mine()).toEqual(b)
  })

  it('说书人换一台设备接着带：同一个账号、同一个存档才能接；原来那台断开、口令作废，玩家还在座位上', async () => {
    const host = await register(uniq('说书人'))
    const other = await register(uniq('别人'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const mine = async (token: string) => (await call<{ code: string; gameId: string; online: boolean } | null>('/me/room', { token })).body
    const h = await connect(code)
    h.send({ type: 'hello', hostToken })
    await h.waitFor('host')
    expect(await mine(host.token)).toBeNull()
    h.send({ type: 'account', token: host.token, gameId: 'game-1' })
    await until(async () => !!(await mine(host.token)))
    expect(await mine(host.token)).toEqual({ code, gameId: 'game-1', online: true })
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '小红' })
    await p.waitFor('seated')

    const take = (token: string | undefined, gameId: string) => call<{ code: string; hostToken: string; online: boolean }>('/me/room/take', { body: { gameId }, token })
    expect((await take(undefined, 'game-1')).status).toBe(401)
    expect((await take(other.token, 'game-1')).status).toBe(404)
    expect((await take(host.token, 'game-2')).status).toBe(404)
    expect(await mine(other.token)).toBeNull()

    const taken = await take(host.token, 'game-1')
    expect(taken.body).toMatchObject({ code, online: true })
    expect(taken.body.hostToken).not.toBe(hostToken)
    expect(await h.waitFor('error')).toMatchObject({ code: 'bad-token', moved: true })
    expect(await mine(host.token)).toMatchObject({ code, online: false })

    const h2 = await connect(code)
    h2.send({ type: 'hello', hostToken: taken.body.hostToken })
    await h2.waitFor('host')
    expect((await h2.waitFor('room')).room.seats[0]).toMatchObject({ taken: true, name: '小红' })
    // 原来那台后来再打开：告诉它房间换到别处了，不给它说书人的东西
    const old = await connect(code)
    old.send({ type: 'hello', hostToken })
    expect(await old.waitFor('error')).toMatchObject({ code: 'bad-token', moved: true })
    expect(old.log.some((m) => m.type === 'host')).toBe(false)
    // 随便写的口令只说不是说书人
    const fake = await connect(code)
    fake.send({ type: 'hello', hostToken: 'nope' })
    expect((await fake.waitFor('error')).moved).toBeUndefined()
    // 房间关了就没有了
    h2.send({ type: 'close' })
    await until(async () => (await mine(host.token)) === null)
  })

  it('一起玩完一局，说书人和登录了的玩家互相加好友；好友能看到谁在哪个房间、看战绩；删了不再自动加回来，好友链接能加回来', async () => {
    const host = await register(uniq('说书人'))
    const alice = await register(uniq('爱丽丝'))
    const bob = await register(uniq('鲍勃'))
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
    const h = await connect(code)
    h.send({ type: 'hello', hostToken })
    await h.waitFor('host')
    h.send({ type: 'account', token: host.token })
    const players: Client[] = []
    for (const [seat, who] of [[0, alice], [1, bob], [2, null]] as const) {
      const p = await connect(code)
      p.send({ type: 'hello' })
      p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
      await p.waitFor('seated')
      if (who) { p.send({ type: 'account', token: who.token }); await p.waitFor('account') }
      players.push(p)
    }
    // 还没一起玩完一局：不是好友
    expect(await friends(alice.token)).toEqual([])
    await call('/me/prefs', { token: alice.token, body: { avatar: 'owl' } })
    players[0].send({ type: 'account', token: alice.token })
    await h.waitFor('room', (m) => m.room.seats[0].avatar === 'owl')
    // 用的是剧本库里的剧本：结束后说书人和登录了的玩家都能给它打分
    const script = Array.from({ length: 6 }, (_, i) => ({ id: `rate${i}`, name: `评分角色${i}`, team: i === 5 ? 'demon' : 'townsfolk', ability: `能力${i}` }))
    const { id: scriptId } = (await call<{ id: string }>('/me/library', { token: host.token, body: { name: '评分剧本', author: '', items: script } })).body
    const played = async (token: string) => (await call<{ played: string[] }>('/me/library', { token })).body.played
    expect(await played(alice.token)).toEqual([])

    const final = {
      winner: 'good', results: [true, true, false], recap: null,
      game: { gameID: 'friends-1', playName: '暗流涌动', playableCharacters: script },
      roles: [{ name: '洗衣妇', evil: false }, { name: '厨师', evil: false }, { name: '小恶魔', evil: true }],
    }
    await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    await until(async () => (await friends(alice.token)).length === 2)
    // 结束那一刻的头像留在这一局里（合影、结算图用），之后换头像、离座都不变
    const wore = ['owl', '', '']
    expect((await h.waitFor('room', (m) => !!m.room.ended)).room.ended?.avatars).toEqual(wore)
    await call('/me/prefs', { token: alice.token, body: { avatar: 'cat' } })
    players[0].send({ type: 'account', token: alice.token })
    expect((await h.waitFor('room', (m) => m.room.seats[0].avatar === 'cat')).room.ended?.avatars).toEqual(wore)
    expect(((await call<{ avatars?: string[] }>('/me/plays/friends-1', { token: bob.token })).body).avatars).toEqual(wore)
    await call('/me/prefs', { token: alice.token, body: { avatar: null } })
    players[0].send({ type: 'account', token: alice.token })
    await h.waitFor('room', (m) => !!m.room.ended && !m.room.seats[0].avatar)
    for (const who of [host, alice, bob]) expect(await played(who.token)).toEqual([scriptId])
    const fa = await friends(alice.token)
    expect(fa.find((f) => f.id === host.user.id)).toMatchObject({ name: host.username, room: { code, role: 'host' } })
    expect(fa.find((f) => f.id === bob.user.id)).toMatchObject({ name: bob.username, room: { code, role: 'player' } })
    expect((await friends(host.token)).map((f) => f.id).sort()).toEqual([alice.user.id, bob.user.id].sort())

    // 好友的战绩
    const s = await call<{ name: string; plays: PlayRecord[]; hosted: unknown[] }>(`/me/friends/${alice.user.id}/plays`, { token: bob.token })
    expect(s.status).toBe(200)
    expect(s.body.name).toBe(alice.username)
    expect(s.body.plays).toHaveLength(1)
    expect(s.body.plays[0]).toMatchObject({ gameId: 'friends-1', win: true })
    // 不带同桌是谁（编号、名字）、房间号，只留“第几个人”好算成就；自己的战绩里照旧有。也不能看好友某一局的复盘
    expect(s.body.plays[0].mates?.length).toBeGreaterThan(0)
    expect(s.body.plays[0].roomCode).toBe('')
    expect(JSON.stringify(s.body)).not.toContain(bob.user.id)
    expect(JSON.stringify(s.body)).not.toContain(bob.username)
    expect(JSON.stringify((await call('/me/plays', { token: alice.token })).body)).toContain(bob.user.id)
    expect((await call('/me/plays/friends-1', { token: alice.token })).status).toBe(200)
    expect((await call(`/me/friends/${alice.user.id}/plays/friends-1`, { token: bob.token })).status).toBe(404)
    // 不是好友的看不到
    const stranger = await register()
    expect((await call(`/me/friends/${alice.user.id}/plays`, { token: stranger.token })).status).toBe(403)
    // 不给好友看
    const priv = await call<{ privateStats?: boolean }>('/me/prefs', { token: alice.token, body: { privateStats: true } })
    expect(priv.body.privateStats).toBe(true)
    expect((await friends(bob.token)).find((f) => f.id === alice.user.id)?.privateStats).toBe(true)
    expect((await call(`/me/friends/${alice.user.id}/plays`, { token: bob.token })).status).toBe(403)
    // 改 privateStats 不动 hideStats
    const both = await call<{ privateStats?: boolean; hideStats?: boolean }>('/me/prefs', { token: alice.token, body: { hideStats: true } })
    expect(both.body).toMatchObject({ privateStats: true, hideStats: true })
    // 头像：好友列表里带着；格式不对的不收；null 是不用头像
    expect((await call<{ avatar?: string }>('/me/prefs', { token: alice.token, body: { avatar: 'owl' } })).body.avatar).toBe('owl')
    expect((await friends(bob.token)).find((f) => f.id === alice.user.id)).toMatchObject({ avatar: 'owl' })
    // 换了头像再发一次 account：房间里她的座位带上头像，大家的玩家列表里显示
    players[0].send({ type: 'account', token: alice.token })
    await h.waitFor('room', (m) => m.room.seats[0].avatar === 'owl')
    expect((await players[1].waitFor('room', (m) => m.room.seats[0].avatar === 'owl')).room.seats[1].avatar).toBeUndefined()
    expect((await call('/me/prefs', { token: alice.token, body: { avatar: '<script>' } })).status).toBe(400)
    // 装扮：免费的直接能穿，没解锁的、编号不对的不收，当过厨师就能戴厨师帽
    const wear = async (o: Partial<Look>, token = bob.token) => (await call<{ avatar?: string }>('/me/prefs', { token, body: { avatar: encodeLook({ ...DEFAULT_LOOK, ...o }), tz: 480 } })).status
    expect(await wear({ hat: 'top', style: 'p' })).toBe(200)
    expect(await wear({ hat: 'chefhat' }, stranger.token)).toBe(400)
    expect((await call('/me/prefs', { token: bob.token, body: { avatar: `${encodeLook(DEFAULT_LOOK).slice(0, -2)}zz` } })).status).toBe(400)
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(stranger.user.id)), (o) => o.recordPlay({ gameId: 'look1', roomCode: '', playName: '暗流涌动', playerCount: 5, winner: 'good', endedAt: 1, nickname: '', seat: 0, role: '厨师', evil: false, win: true }))
    expect(await wear({ hat: 'chefhat' }, stranger.token)).toBe(200)
    // 和 5 个人玩过才有的蝙蝠：中转存的同桌只有编号没有名字，也要数得出来（2026-12-30 修的）
    const five = (n: number) => runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(stranger.user.id)), (o) => o.recordPlay({ gameId: `look-mates${n}`, roomCode: '', playName: '暗流涌动', playerCount: n + 1, winner: 'good', endedAt: 2, nickname: '', seat: 0, role: '厨师', evil: false, win: true, mates: Array.from({ length: n }, (_, i) => ({ id: `mate${i}`, evil: false })) }))
    await five(4)
    expect(await wear({ pet: 'bat' }, stranger.token)).toBe(400)
    await five(5)
    expect(await wear({ pet: 'bat' }, stranger.token)).toBe(200)
    expect((await friends(alice.token)).find((f) => f.id === bob.user.id)?.avatar).toBe(encodeLook({ ...DEFAULT_LOOK, hat: 'top', style: 'p' }))
    expect((await call<{ avatar?: string }>('/me/prefs', { token: alice.token, body: { avatar: null } })).body.avatar).toBeUndefined()

    // 离开座位：好友那边不再写他在这个房间
    players[1].send({ type: 'leave' })
    await until(async () => !(await friends(alice.token)).find((f) => f.id === bob.user.id)?.room)

    // 邀请好友进房间：在同一个房间里的不用邀请；离开了的能邀请，同一个人一分钟内只能一次；不是好友的不行
    expect((await call<{ error: string }>(`/me/friends/${host.user.id}/invite`, { method: 'POST', token: alice.token })).body.error).toBe('对方已在当前房间中')
    // 存推送订阅：只收几家浏览器的推送服务
    expect((await call('/me/push', { token: bob.token, body: { sub: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } } })).status).toBe(400)
    expect((await call('/me/push', { token: bob.token, body: { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'a', auth: 'b' } } } })).status).toBe(200)
    const inv = await call<{ sent: number }>(`/me/friends/${bob.user.id}/invite`, { method: 'POST', token: alice.token })
    expect(inv.status).toBe(200)
    expect((await call<{ error: string }>(`/me/friends/${bob.user.id}/invite`, { method: 'POST', token: alice.token })).body.error).toBe('刚邀请过，请稍后再邀请')
    const passer = await register(uniq('路人'))
    expect((await call<{ error: string }>(`/me/friends/${passer.user.id}/invite`, { method: 'POST', token: alice.token })).body.error).toBe('双方还不是好友')
    // 不在房间里的人邀请不了
    expect((await call<{ error: string }>(`/me/friends/${alice.user.id}/invite`, { method: 'POST', token: bob.token })).body.error).toBe('当前不在房间中')

    // 删好友：两边都没了；再结束一次也不自动加回来
    expect((await call(`/me/friends/${bob.user.id}/remove`, { method: 'POST', token: alice.token })).status).toBe(200)
    expect((await friends(bob.token)).map((f) => f.id)).toEqual([host.user.id])
    // 好友链接（随机码）：手动加回来；拿账号编号加不了，也查不到是谁
    const link = alice.user.friendCode!
    expect(link).toMatch(/^[a-z0-9]{12}$/)
    expect((await call('/me/friends', { token: bob.token, body: { id: alice.user.id } })).status).toBe(400)
    expect((await call('/me/friends', { token: bob.token, body: { code: alice.user.id } })).status).toBe(400)
    expect((await call(`/me/users/${alice.user.id}`, { token: bob.token })).status).toBe(404)
    expect((await call(`/me/friend-code/${alice.user.id}`, { token: bob.token })).status).toBe(404)
    expect(JSON.stringify(await friends(host.token))).not.toContain(link)
    expect((await call<{ name: string }>(`/me/friend-code/${link}`, { token: bob.token })).body).toEqual({ name: alice.username })
    expect((await call<{ self?: boolean }>(`/me/friend-code/${link}`, { token: alice.token })).body.self).toBe(true)
    expect((await call('/me/friends', { token: bob.token, body: { code: link } })).status).toBe(200)
    expect((await friends(alice.token)).map((f) => f.id).sort()).toEqual([host.user.id, bob.user.id].sort())
    expect((await call('/me/friends', { token: bob.token, body: { code: bob.user.friendCode } })).status).toBe(400)
    expect((await call('/me/friends', { token: bob.token, body: { code: 'nope' } })).status).toBe(400)

    // 关掉房间：都不在房间里了
    h.send({ type: 'close' })
    await until(async () => (await friends(alice.token)).every((f) => !f.room))
  })

  it('删了好友以后又一起玩了一局：不自动加回来', async () => {
    const alice = await register()
    const bob = await register()
    const play = async (gameID: string) => {
      const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 2 }) })
      const { code, hostToken } = (await res.json()) as { code: string; hostToken: string }
      for (const [seat, who] of [[0, alice], [1, bob]] as const) {
        const p = await connect(code)
        p.send({ type: 'hello' })
        p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
        await p.waitFor('seated')
        p.send({ type: 'account', token: who.token })
        await p.waitFor('account')
      }
      const final = { winner: 'good', results: [true, false], recap: null, game: { gameID }, roles: [{ name: '厨师', evil: false }, { name: '小恶魔', evil: true }] }
      await exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })
    }
    await play('again-1')
    await until(async () => (await friends(alice.token)).length === 1)
    await call(`/me/friends/${alice.user.id}/remove`, { method: 'POST', token: bob.token })
    expect(await friends(alice.token)).toEqual([])
    await play('again-2')
    expect((await call<PlayRecord[]>('/me/plays', { token: alice.token })).body).toHaveLength(2)
    expect(await friends(alice.token)).toEqual([])
  })
})

describe('年度总结推送', () => {
  const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const ec = (name: 'ECDH' | 'ECDSA', use: 'deriveBits' | 'sign') => crypto.subtle.generateKey({ name, namedCurve: 'P-256' }, true, [use]) as Promise<CryptoKeyPair>
  /** 假装是一台手机：给出订阅的公钥，收到推送后解开（RFC 8291 反过来做一遍） */
  async function phone() {
    const keys = await ec('ECDH', 'deriveBits')
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey) as ArrayBuffer)
    const auth = crypto.getRandomValues(new Uint8Array(16))
    const hkdf = async (salt: Uint8Array, ikm: ArrayBuffer, info: Uint8Array, n: number) => crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8)
    const text = (s: string) => new TextEncoder().encode(s)
    const open = async (body: Uint8Array) => {
      const salt = body.slice(0, 16), sender = body.slice(21, 21 + body[20])
      const from = await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
      const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: from } as unknown as SubtleCryptoDeriveKeyAlgorithm, keys.privateKey, 256)
      const ikm = await hkdf(auth, shared, new Uint8Array([...text('WebPush: info\0'), ...pub, ...sender]), 32)
      const cek = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt'])
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, text('Content-Encoding: nonce\0'), 12) }, cek, body.slice(21 + body[20])))
      return JSON.parse(new TextDecoder().decode(plain.slice(0, -1))) as { title: string; body: string; url: string; tag: string }
    }
    return { keys: { p256dh: b64u(pub), auth: b64u(auth) }, open }
  }

  it('到点前不发；到点后一批批发完，同一年只发一次；隐藏了战绩的不发，失效的订阅删掉；手机解得开，文字按设备语言', async () => {
    const { yearPushIfDue } = await import('../src/yearPush')
    const { REVIEW_OPENS, REVIEW_YEAR } = await import('../../web/src/account/yearReviewTime')
    const [a, hidden, device, vapid] = [await register(), await register(), await phone(), await ec('ECDSA', 'sign')]
    await call('/me/prefs', { token: hidden.token, body: { hideStats: true } })
    const at = (name: string) => `https://fcm.googleapis.com/fcm/send/year-${name}`
    const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
    const secret = JSON.stringify(await crypto.subtle.exportKey('jwk', vapid.privateKey))
    // 比一批（40 台）多，要发两批以上
    await runInDurableObject(stub, (o, s) => {
      const add = (user: string, name: string, lang?: string) => s.storage.sql.exec('INSERT INTO push_subs (endpoint, user_id, sub, at) VALUES (?, ?, ?, ?)', at(name), user, JSON.stringify({ endpoint: at(name), keys: device.keys, lang }), Date.now())
      for (let i = 0; i < 90; i++) add(a.user.id, `zh-${i}`)
      add(a.user.id, 'en', 'en'); add(a.user.id, 'gone'); add(hidden.user.id, 'hidden')
      Object.assign((o as unknown as { env: object }).env, { VAPID_PRIVATE_JWK: secret })
    })
    const got = new Map<string, { headers: Headers; body: Uint8Array }>()
    const fake = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const name = String(url).replace(at(''), '')
      expect(got.has(name)).toBe(false)
      got.set(name, { headers: new Headers(init?.headers), body: init?.body as Uint8Array })
      return new Response(null, { status: name === 'gone' ? 410 : 201 })
    })
    try {
      expect(await yearPushIfDue(env, REVIEW_OPENS - 1)).toBe(false)
      expect(got.size).toBe(0)
      expect(await yearPushIfDue(env, REVIEW_OPENS)).toBe(true)
      expect(await yearPushIfDue(env, REVIEW_OPENS + 3600_000)).toBe(false)
      for (let i = 0; i < 20 && await runDurableObjectAlarm(stub); i++) { /* 一批批发完 */ }
    } finally { fake.mockRestore() }
    const state = await runInDurableObject(stub, (_, s) => s.storage.get<{ done: boolean; sent: number; gone: number }>(`yearPush:${REVIEW_YEAR}`))
    expect(state).toMatchObject({ done: true, gone: 1 })
    expect(got.has('hidden')).toBe(false)
    expect([...got.keys()].filter((k) => k.startsWith('zh-'))).toHaveLength(90)
    // 跨年夜没连网的手机，三天内连上也收得到
    expect(got.get('zh-0')!.headers.get('TTL')).toBe(String(3 * 24 * 3600))
    expect(got.get('zh-0')!.headers.get('Authorization')).toMatch(/^vapid t=.+, k=.+/)
    expect(await device.open(got.get('zh-0')!.body)).toEqual({ title: '你的 2026 年度总结来了', body: '点开看看你在钟楼里的这一年', url: '?review=2026', tag: 'year-review' })
    expect(await device.open(got.get('en')!.body)).toMatchObject({ title: 'Your 2026 in Review is here', url: '?review=2026' })
    const left = await runInDurableObject(stub, (_, s) => s.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM push_subs WHERE endpoint = ?", at('gone')).one().n)
    expect(left).toBe(0)
  })

  it('新功能的推送：管理接口发，只发一次，隐藏了战绩的也推；和年度总结撞上时两条都发完', async () => {
    const [a, hidden, device, vapid] = [await register(), await register(), await phone(), await ec('ECDSA', 'sign')]
    await call('/me/prefs', { token: hidden.token, body: { hideStats: true } })
    const at = (name: string) => `https://fcm.googleapis.com/fcm/send/news-${name}`
    const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
    const secret = JSON.stringify(await crypto.subtle.exportKey('jwk', vapid.privateKey))
    await runInDurableObject(stub, (o, s) => {
      s.storage.sql.exec('DELETE FROM push_subs')
      const add = (user: string, name: string, lang?: string) => s.storage.sql.exec('INSERT INTO push_subs (endpoint, user_id, sub, at) VALUES (?, ?, ?, ?)', at(name), user, JSON.stringify({ endpoint: at(name), keys: device.keys, ...(lang ? { lang } : {}) }), 1)
      add(a.user.id, 'zh'); add(a.user.id, 'en', 'en'); add(hidden.user.id, 'hidden')
      Object.assign((o as unknown as { env: object }).env, { VAPID_PRIVATE_JWK: secret })
    })
    const news = (method: string, id = 'looks') => call<{ devices: number; users: number; body: string; state: object | null }>(`/admin/news/${id}`, { token: 'test-admin', method })
    const got: { name: string; body: Uint8Array }[] = []
    const fake = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => { got.push({ name: String(url).replace(at(''), ''), body: init?.body as Uint8Array }); return new Response(null, { status: 201 }) })
    try {
      expect((await news('GET')).body).toMatchObject({ zh: '装扮系统已上线，快来试试吧', devices: 3, users: 2, state: null })
      expect((await news('POST', 'nothing')).status).toBe(404)
      expect(got).toHaveLength(0)
      expect((await news('POST')).status).toBe(200)
      await stub.startYearPush(2099)
      expect((await news('POST')).status).toBe(400)
      for (let i = 0; i < 20 && await runDurableObjectAlarm(stub); i++) { /* 一批批发完 */ }
      expect((await news('POST')).status).toBe(400)
    } finally { fake.mockRestore() }
    const sent = await Promise.all(got.map(async (g) => ({ name: g.name, ...await device.open(g.body) })))
    expect(sent.filter((x) => x.tag === 'news-looks').map((x) => x.name).sort()).toEqual(['en', 'hidden', 'zh'])
    expect(sent.filter((x) => x.tag === 'year-review').map((x) => x.name).sort()).toEqual(['en', 'zh'])
    expect(sent.find((x) => x.name === 'zh' && x.tag === 'news-looks')).toMatchObject({ body: '装扮系统已上线，快来试试吧', url: '/me/?looks=1' })
    expect(sent.find((x) => x.name === 'en' && x.tag === 'news-looks')!.body).toContain('Outfits')
    expect((await news('GET')).body.state).toMatchObject({ done: true, sent: 3 })
  })
})

describe('站长借 AI Key', () => {
  type State = { lend: { provider: string; model: string; error?: number } | null; limit: number; people: { id: string; today: number; week: number }[] }
  const KEY = 'sk-test-0120'
  const claude = { provider: 'anthropic', style: 'anthropic', base: 'https://ai.example.com/', model: 'big-model', key: KEY }
  const ask = { model: 'expensive', max_tokens: 999_999, stream: true, system: '说中文', tools: [{ type: 'web_search' }], messages: [{ role: 'user', content: '你好' }] }
  let sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = []
  let answer: () => Response = () => new Response('data: 好\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
  beforeEach(() => {
    sent = []
    answer = () => new Response('data: 好\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
    const real = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (!String(input).startsWith('https://ai.example.com')) return real(input as RequestInfo, init)
      sent.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
      return answer()
    })
  })
  afterEach(() => { vi.restoreAllMocks() })
  async function people() {
    const [owner, friend, other] = [await register(), await register(), await register()]
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id } })
    return { owner, friend, other }
  }
  const post = (token: string, path = 'v1/messages', body: unknown = ask) => exports.default.fetch(`${BASE}/me/ai/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })

  it('只有站长能借；借了的人能用，模型由站长定，Key 不发给任何人；停了就不能用', async () => {
    const { owner, friend, other } = await people()
    expect((await call('/me/owner/lend', { token: friend.token, body: claude })).status).toBe(403)
    expect((await call('/me/owner/lend', { token: owner.token, body: { ...claude, base: 'http://ai.example.com' } })).status).toBe(400)
    expect((await call('/me/owner/lend', { token: owner.token, body: { ...claude, key: '' } })).status).toBe(400)
    expect((await call<State>('/me/owner/lend', { token: owner.token, body: claude })).body).toMatchObject({ lend: { provider: 'anthropic', model: 'big-model' }, limit: 50, people: [] })
    expect((await call('/me/ai', { token: friend.token })).body).toBeNull()
    expect((await call('/me/owner/lend/people', { token: owner.token, body: { id: '没有这个人' } })).status).toBe(400)
    const state = await call<State>('/me/owner/lend/people', { token: owner.token, body: { id: friend.user.id } })
    expect(state.body.people).toEqual([{ id: friend.user.id, today: 0, week: 0 }])
    expect((await call('/me/ai', { token: friend.token })).body).toEqual({ from: owner.username, provider: 'anthropic', model: 'big-model', official: false, limit: 50, used: 0 })

    const res = await post(friend.token)
    expect([res.status, res.headers.get('Content-Type'), res.headers.get('Access-Control-Allow-Origin'), await res.text()]).toEqual([200, 'text/event-stream', '*', 'data: 好\n\n'])
    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe('https://ai.example.com/v1/messages')
    expect([sent[0].headers.get('x-api-key'), sent[0].headers.get('Authorization')]).toEqual([KEY, null])
    // 换成站长的模型、长度封顶，另外收费的工具不带过去
    expect(sent[0].body).toEqual({ model: 'big-model', max_tokens: 64_000, stream: true, system: '说中文', messages: ask.messages })
    expect((await call<State>('/me/owner/lend', { token: owner.token })).body.people).toEqual([{ id: friend.user.id, today: 1, week: 1 }])

    // 没借的人、没登录的人用不了
    expect(await (await post(other.token)).json()).toMatchObject({ code: 'lent-off' })
    expect((await post('x')).status).toBe(401)
    for (const [path, token] of [['/me/ai', friend.token], ['/me/owner/lend', owner.token], ['/me/owner', owner.token]]) expect(JSON.stringify((await call(path, { token })).body)).not.toContain(KEY)
    // 备份里没有
    const gz = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')).exportGz()
    expect(await new Response(new Response(gz).body!.pipeThrough(new DecompressionStream('gzip'))).text()).not.toContain(KEY)

    expect((await call<State>('/me/owner/lend', { token: owner.token, method: 'DELETE' })).body).toMatchObject({ lend: null, people: [{ id: friend.user.id }] })
    expect((await call('/me/ai', { token: friend.token })).body).toBeNull()
    expect((await post(friend.token)).status).toBe(403)
    expect(sent).toHaveLength(1)
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id, on: false } })
  })

  it('每人每天限次数，没成的退回去；Key 失效时借用的人看不到服务商回的话，站长看得到', async () => {
    const { owner, friend } = await people()
    await call('/me/owner/lend', { token: owner.token, body: claude })
    await call('/me/owner/lend/people', { token: owner.token, body: { id: friend.user.id } })
    expect((await call('/me/owner/lend/limit', { token: owner.token, body: { limit: 9999 } })).status).toBe(400)
    expect((await call<State>('/me/owner/lend/limit', { token: owner.token, body: { limit: 20 } })).body.limit).toBe(20)
    const used = async () => (await call<{ used: number }>('/me/ai', { token: friend.token })).body.used

    answer = () => Response.json({ error: { message: `bad key ${KEY}` } }, { status: 401 })
    const bad = await post(friend.token)
    const text = await bad.text()
    expect([bad.status, JSON.parse(text).code, text.includes(KEY)]).toEqual([502, 'lent-key', false])
    expect(await used()).toBe(0)
    expect((await call<State>('/me/owner/lend', { token: owner.token })).body.lend?.error).toBe(401)
    // 别的错原样给他，好知道怎么办
    answer = () => Response.json({ error: { message: 'too long' } }, { status: 400 })
    const long = await post(friend.token)
    expect([long.status, await long.json()]).toEqual([400, { error: { message: 'too long' } }])

    answer = () => Response.json({ ok: true })
    const all = await Promise.all(Array.from({ length: 23 }, () => post(friend.token)))
    expect(all.filter((r) => r.status === 200)).toHaveLength(20)
    expect(await all.find((r) => r.status === 429)!.json()).toMatchObject({ code: 'lent-limit' })
    expect(await used()).toBe(20)
    expect((await call<State>('/me/owner/lend', { token: owner.token })).body.lend?.error).toBeUndefined()
    // 不限：照样用，次数照记
    expect((await call<State>('/me/owner/lend/limit', { token: owner.token, body: { limit: 0 } })).body.limit).toBe(0)
    expect((await post(friend.token)).status).toBe(200)
    expect((await call('/me/ai', { token: friend.token })).body).toMatchObject({ limit: 0, used: 21 })
    await call('/me/owner/lend/limit', { token: owner.token, body: { limit: 20 } })
    expect((await post(friend.token)).status).toBe(429)
    // 第二天重新算
    await runInDurableObject(env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')), async (a) => {
      expect(await a.useLent(friend.user.id, 1, Date.now() + 24 * 3600_000)).toMatchObject({ model: 'big-model' })
    })
    // 换成 OpenAI 兼容的：旧页面还按 Claude 的写法发，让它重新问
    await call('/me/owner/lend/limit', { token: owner.token, body: { limit: 50 } })
    await call('/me/owner/lend', { token: owner.token, body: { ...claude, provider: 'deepseek', style: 'openAI', base: 'https://ai.example.com/v1', model: 'm2' } })
    expect(await (await post(friend.token)).json()).toMatchObject({ code: 'lent-changed' })
    expect((await post(friend.token, 'chat/completions')).status).toBe(200)
    expect(sent.at(-1)).toMatchObject({ url: 'https://ai.example.com/v1/chat/completions', body: { model: 'm2' } })
    expect(sent.at(-1)!.headers.get('Authorization')).toBe(`Bearer ${KEY}`)
    // 不再是站长：借出的 Key 一起收回
    await call('/admin/owners', { token: 'test-admin', body: { id: owner.user.id, on: false } })
    expect((await call('/me/ai', { token: friend.token })).body).toBeNull()
  })
})

describe('录音转文字', () => {
  const audio = btoa('假装是一段录音'.repeat(10).replace(/[^\x00-\x7f]/g, 'a'))
  it('开着房间带说书人口令、或者登录了才能转；转的是这一段，不存', async () => {
    expect((await call('/transcribe', { body: { audio, seconds: 30 } })).status).toBe(401)
    const { token } = await register()
    const r = await call<{ text: string; left: number }>('/transcribe', { body: { audio, seconds: 30 }, token })
    expect(r.status).toBe(200)
    expect(r.body.text).toBe('转好了 30 秒')
    const room = (await call<{ code: string; hostToken: string }>('/rooms', { body: { seats: 5 } })).body
    expect((await call('/transcribe', { body: { audio, seconds: 12.3, room: room.code }, token: room.hostToken })).body).toMatchObject({ text: '转好了 13 秒' })
    expect((await call('/transcribe', { body: { audio, seconds: 12, room: room.code }, token: 'x' })).status).toBe(401)
    expect((await call('/transcribe', { body: { audio: '不是 base64', seconds: 12 }, token })).status).toBe(400)
    expect((await call('/transcribe', { body: 'x', token })).status).toBe(400)
    const res = await exports.default.fetch(`${BASE}/transcribe`, { method: 'POST', body: JSON.stringify({ audio }) })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('每天的额度：只有全站上限，一个人能用满，转失败的退回去', async () => {
    const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
    const limits = { all: 100 }
    const now = Date.UTC(2026, 0, 20, 1)
    await runInDurableObject(stub, async (a) => {
      expect(await a.asrUse('a', 50, limits, now)).toBe(50)
      expect(await a.asrUse('a', 40, limits, now)).toBe(10)
      expect(await a.asrUse('b', 20, limits, now)).toBeNull()
      expect(await a.asrUse('a', -40, limits, now)).toBe(50)
      expect(await a.asrUse('b', 20, limits, now)).toBe(30)
      // 第二天重新算
      expect(await a.asrUse('a', 100, limits, now + 24 * 3600_000)).toBe(0)
    })
  })
})

describe('2026-12-22 检查出来的', () => {
  const accounts = () => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
  async function room(seats: number) {
    const res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats }) })
    return (await res.json()) as { code: string; hostToken: string }
  }
  async function sit(code: string, seat: number, token: string) {
    const p = await connect(code)
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat, name: `玩家${seat + 1}` })
    await p.waitFor('seated')
    p.send({ type: 'account', token })
    await p.waitFor('account')
    return p
  }
  const end = (code: string, hostToken: string, final: unknown) => exports.default.fetch(`${BASE}/rooms/${code}/final`, { method: 'POST', headers: { Authorization: `Bearer ${hostToken}` }, body: JSON.stringify(final) })

  it('复盘在别的设备上重新生成过：带着时间的设备下次同步再下载，旧版网页照旧', async () => {
    const a = await register()
    const put = (text: string) => call<{ at: number }>('/me/recaps/r1', { method: 'PUT', token: a.token, body: text })
    await call('/me/games/r1', { method: 'PUT', token: a.token, body: { savedAt: 10, data: '{}' } })
    const first = (await put('{"v":1}')).body.at
    const sync = (extra: object) => call<SyncPlan>('/me/sync', { token: a.token, body: { games: [{ id: 'r1', savedAt: 10 }], recaps: ['r1'], ...extra } }).then((r) => r.body)
    expect(await sync({ recapAt: { r1: first } })).toMatchObject({ recapPull: [], recapAt: { r1: first } })
    await new Promise((r) => setTimeout(r, 5))
    const second = (await put('{"v":2}')).body.at
    expect(second).toBeGreaterThan(first)
    expect((await sync({ recapAt: { r1: first } })).recapPull).toEqual(['r1'])
    // 不知道自己那份是什么时候的：先不下载，只告诉它云端的时间
    expect(await sync({ recapAt: {} })).toMatchObject({ recapPull: [], recapAt: { r1: second } })
    const old = await sync({})
    expect(old.recapPull).toEqual([])
    expect(old.recapAt).toBeUndefined()
  })

  it('说书人用同一个账号又坐进自己的房间：还算在带这个房间，离开座位也不丢', async () => {
    const a = await register()
    const { code, hostToken } = await room(2)
    const host = await connect(code)
    host.send({ type: 'hello', hostToken })
    await host.waitFor('host')
    host.send({ type: 'account', token: a.token })
    const role = () => runInDurableObject(accounts(), async (_o, state) => state.storage.sql.exec<{ role: string }>('SELECT role FROM presence WHERE user_id = ?', a.user.id).toArray().map((r) => r.role))
    for (let i = 0; i < 50 && !(await role()).length; i++) await new Promise((r) => setTimeout(r, 10))
    const p = await sit(code, 0, a.token)
    expect(await role()).toEqual(['host'])
    p.send({ type: 'leave' })
    await host.waitFor('room', (m) => !m.room.seats[0].taken, host.log.length)
    expect(await role()).toEqual(['host'])
  })

  it('入座以后删了账号：结束时不再给他记战绩', async () => {
    const a = await register()
    const b = await register()
    const { code, hostToken } = await room(2)
    await sit(code, 0, a.token)
    await sit(code, 1, b.token)
    expect((await call('/me/delete', { token: a.token, method: 'POST', body: {} })).status).toBe(200)
    await end(code, hostToken, { winner: 'good', results: [true, true], recap: null, roles: [{ name: '厨师', evil: false }, { name: '洗衣妇', evil: false }], game: { gameID: 'gone-1', playName: '暗流涌动' } })
    expect((await call<PlayRecord[]>('/me/plays', { token: b.token })).body[0].mates).toEqual([])
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(a.user.id)), async (_o, state) => {
      expect(state.storage.sql.exec('SELECT game_id FROM plays').toArray()).toEqual([])
    })
  })

  it('以前把“邪恶”标记记成了角色名：读战绩时换回手上那张牌，点开的复盘也改', async () => {
    const a = await register()
    const { code, hostToken } = await room(2)
    await sit(code, 0, a.token)
    const cards = [{ id: '1', name: '政客', team: 'outsider', imageURL: 'https://example.com/p.png' }, { id: '2', name: '小恶魔', team: 'demon', imageURL: '' }]
    await end(code, hostToken, { winner: 'evil', results: [true, true], recap: null, roles: [{ name: '政客', evil: true, team: 'outsider' }, { name: '小恶魔', evil: true, team: 'demon' }], game: { gameID: 'pseudo-1', playName: '暗流涌动', playersAssignedCharacters: cards, allLogs: [] } })
    // 改成以前存的样子
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(a.user.id)), async (o, state) => {
      const u = o as unknown as { playDetail(id: string): Promise<string>; recordPlay(p: unknown, d: string): Promise<void> }
      const p = JSON.parse(state.storage.sql.exec<{ json: string }>('SELECT json FROM plays').toArray()[0].json) as PlayRecord
      const d = JSON.parse(await u.playDetail('pseudo-1')) as { roles: object[] }
      d.roles[0] = { name: '邪恶', evil: true, team: 'misc', icon: 'https://example.com/evil.png' }
      await u.recordPlay({ ...p, role: '邪恶', team: 'misc', icon: 'https://example.com/evil.png', perf: { ...p.perf, v: 16 } }, JSON.stringify(d))
    })
    expect((await call<PlayRecord[]>('/me/plays', { token: a.token })).body[0]).toMatchObject({ role: '政客', team: 'outsider', icon: 'https://example.com/p.png', evil: true, perf: { v: PERF_VERSION } })
    expect((await call<{ roles: object[] }>('/me/plays/pseudo-1', { token: a.token })).body.roles[0]).toEqual({ name: '政客', evil: true, team: 'outsider', icon: 'https://example.com/p.png' })
  })

  it('每日备份：总大小超过上限停了以后，第二天重新量，降下来就接着备份；没做完的第二天从后面接着做', async () => {
    await register()
    const month = new Date().toISOString().slice(0, 7)
    const daily = () => call<{ backedUp: number; blocked?: string; finished: boolean }>('/admin/daily', { token: 'test-admin', body: {} })
    await runInDurableObject(accounts(), async (_o, state) => {
      await state.storage.put('dailyProgress', { day: '2000-01-01', done: 3, total: 3 })
      await state.storage.put('backupUsage', { month, writes: 0, bytes: 100 * 1024 ** 3, blocked: '备份总大小 100.00 GB，超过上限' })
    })
    const r = (await daily()).body
    expect(r.blocked).toBeUndefined()
    expect(r.backedUp).toBeGreaterThan(0)
    // 昨天只做到一半：今天先做排在后面的
    const ids = await runInDurableObject(accounts(), async (_o, state) => state.storage.sql.exec<{ id: string }>('SELECT id FROM users').toArray().map((u) => u.id).sort())
    const mid = ids[Math.floor(ids.length / 2)]
    await runInDurableObject(accounts(), async (_o, state) => { await state.storage.put('dailyProgress', { day: '2000-01-01', done: 1, total: ids.length, last: mid }) })
    await daily()
    const prog = await runInDurableObject(accounts(), async (_o, state) => state.storage.get<{ start?: string; last?: string; done: number; failed?: number }>('dailyProgress'))
    const order = [...ids.filter((x) => x > mid), ...ids.filter((x) => x <= mid)]
    expect(prog).toMatchObject({ start: mid, last: order[prog!.done - 1], failed: 0 })
  })

  it('一次备份几个账号跟着人数走', () => {
    expect([1, 27, 240, 500, 5000].map(batchOf)).toEqual([10, 10, 12, 25, 40])
  })

  it('抽卡：新手 20 张，券不能用超，抽到的才能穿，碎片不够不能换', async () => {
    const { token } = await register()
    interface State { tickets: number; shards: number; owned: string[]; sinceEpic: number; sinceLegend: number }
    const draw = (times: number) => call<{ got: { prize: string; shards?: number }[]; state: State }>('/me/draw', { token, body: { times } })
    expect((await call<State>('/me/draw?tz=480', { token })).body).toMatchObject({ tickets: 20, shards: WELCOME_SHARDS, owned: [], sinceEpic: 0, sinceLegend: 0 })
    // 再读一次不会再送
    expect((await call<State>('/me/draw', { token })).body.tickets).toBe(20)
    expect((await draw(3)).status).toBe(400)
    // 同时点三次十连，只有两次成
    const all = await Promise.all([draw(10), draw(10), draw(10)]), ok = all.filter((r) => r.status === 200)
    expect(ok).toHaveLength(2)
    for (const r of ok) { expect(r.body.got).toHaveLength(10); expect(r.body.got.some((g) => prizeOf(g.prize)!.rarity >= 2)).toBe(true) }
    const got = ok.flatMap((r) => r.body.got), state = (await call<State>('/me/draw', { token })).body
    expect(state.tickets).toBe(0)
    expect(new Set(state.owned)).toEqual(new Set(got.map((g) => g.prize)))
    expect(state.shards).toBe(got.reduce((n, g) => n + (g.shards ?? 0), WELCOME_SHARDS))
    expect(got.filter((g) => g.shards)).toHaveLength(got.length - state.owned.length)
    expect((await draw(1)).status).toBe(400)
    // 换：没有这一份的、已经有的、碎片不够的都不行
    const swap = (prize: string) => call<State>('/me/draw/exchange', { token, body: { prize } })
    expect((await swap('hat.nope')).status).toBe(400)
    expect((await swap(state.owned[0])).status).toBe(400)
    // 送的碎片正好换一件传说，换完就不够再换一件
    const [first, lacking] = POOL.filter((p) => p.rarity === 3 && !state.owned.includes(p.id))
    expect((await swap(first.id)).status).toBe(200)
    expect((await swap(lacking.id)).status).toBe(400)
    // 穿：抽到的能存，没抽到的不能
    const wear = async (id: string) => (await call('/me/prefs', { token, body: { avatar: encodeLook({ ...DEFAULT_LOOK, ...Object.fromEntries(prizeOf(id)!.items.map((x) => [x.slot, x.id])) }), tz: 480 } })).status
    expect(await wear(state.owned[0])).toBe(200)
    expect(await wear(lacking.id)).toBe(400)
    expect((await call('/me/draw')).status).toBe(401)
  })

  it('年度总结定稿：开放以后才能存，只有第一次存得进去；名字、头像按账号的；管理接口能删掉重算', async () => {
    const { REVIEW_OPENS, REVIEW_YEAR } = await import('../../web/src/account/yearReviewTime')
    const { token, user } = await register(), look = encodeLook(DEFAULT_LOOK)
    await call('/me/prefs', { token, body: { avatar: look } })
    const card = (games: number) => ({ year: REVIEW_YEAR, title: 'villager', n: { games }, seats: '2', badges: [] })
    const save = (body: unknown) => call<{ year: { card: { n: { games: number } }; name: string; avatar?: string; mate?: unknown } | null }>('/me/year', { token, body })
    const clock = vi.spyOn(Date, 'now')
    try {
      const real = REVIEW_OPENS + 60_000
      clock.mockReturnValue(REVIEW_OPENS - 1)
      expect((await save({ card: card(3) })).status).toBe(400)
      clock.mockReturnValue(real)
      expect((await call('/me/year', { token })).body).toEqual({ year: null })
      for (const bad of [null, {}, { card: card(0) }, { card: { ...card(3), year: REVIEW_YEAR + 1 } }]) expect((await save(bad)).status).toBe(400)
      const first = (await save({ card: card(3), name: '冒充', avatar: 'x', mate: { name: '小红', games: 3, same: [2, 1], against: [1, 0], evilWins: 0 } })).body.year!
      expect(first).toMatchObject({ card: { n: { games: 3 } }, name: user.username, avatar: look, mate: { name: '小红', games: 3, same: [2, 1] } })
      expect((await save({ card: card(4) })).body.year).toEqual(first)
      expect((await call('/me/year', { token })).body).toEqual({ year: first })
      expect((await call('/me/year')).status).toBe(401)
      expect((await call(`/admin/users/${user.id}/year`, { token: 'test-admin', method: 'DELETE' })).body).toEqual({ dropped: true })
      expect((await save({ card: card(4) })).body.year!.card.n.games).toBe(4)
    } finally { clock.mockRestore() }
  })

  it('搭配：整份存、整份换，格式不对的不收；道具只列能扔的', async () => {
    const { token, user } = await register(), look = encodeLook(DEFAULT_LOOK)
    const save = (list: unknown) => call<{ name: string; look: string }[]>('/me/outfits', { token, body: { list } })
    expect((await call('/me/outfits', { token })).body).toEqual([])
    const two = [{ name: '武将', look }, { name: ' 海边 ', look: encodeLook({ ...DEFAULT_LOOK, move: 'wave' }) }]
    expect((await save(two)).body).toEqual([two[0], { ...two[1], name: '海边' }])
    for (const bad of [null, 'x', [{ name: '', look }], [{ name: '一'.repeat(11), look }], [{ name: '一', look: 'look:zz' }], Array(13).fill(two[0]), [null]]) expect((await save(bad)).status).toBe(400)
    expect((await call<unknown[]>('/me/outfits', { token })).body).toHaveLength(2)
    expect((await save([])).body).toEqual([])
    expect((await call('/me/outfits')).status).toBe(401)
    expect((await call<string[]>('/me/gifts', { token })).body).toEqual(['egg', 'tomato', 'flower', 'pie', 'confetti', 'bucket', 'highfive', 'cheers'])
    await call(`/admin/users/${user.id}/gift`, { token: 'test-admin', body: { prize: 'gift.bomb' } })
    expect((await call<string[]>('/me/gifts', { token })).body).toContain('bomb')
    // 对局里能做的动作：抽到的没换上也有
    expect((await call<string[]>('/me/moves', { token })).body).not.toContain('laugh')
    await call(`/admin/users/${user.id}/gift`, { token: 'test-admin', body: { prize: 'move.laugh' } })
    expect((await call<string[]>('/me/moves', { token })).body).toEqual(expect.arrayContaining(['wave', 'laugh']))
  })

  it('对局里当众做动作：抽到的没换上也能做，没有的做不了', async () => {
    const { token, user } = await register(), res = await exports.default.fetch(`${BASE}/rooms`, { method: 'POST', body: JSON.stringify({ seats: 3 }) })
    const { code } = (await res.json()) as { code: string }, p = await connect(code)
    await call(`/admin/users/${user.id}/gift`, { token: 'test-admin', body: { prize: 'move.laugh' } })
    p.send({ type: 'hello' })
    p.send({ type: 'claim', seat: 0, name: '玩家1' })
    await p.waitFor('seated')
    p.send({ type: 'account', token })
    await p.waitFor('account')
    p.send({ type: 'act', move: 'laugh' })
    expect(await p.waitFor('act')).toMatchObject({ seat: 0, move: 'laugh' })
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10_000)
    try {
      p.send({ type: 'act', move: 'kiss' })
      p.send({ type: 'act', move: 'wave' })
      await vi.waitFor(() => expect(p.log.filter((m) => m.type === 'act')).toMatchObject([{ move: 'laugh' }, { move: 'wave' }]))
    } finally { clock.mockRestore() }
  })

  it('兑换调低以后：以前多花的碎片自动补回来，只补一次，抽到重复得的碎片不动', async () => {
    const { token, user } = await register(), of = (r: number) => POOL.filter((p) => p.rarity === r)
    const [legend, epic, rare] = [of(3)[0], of(2)[0], of(1)[0]]
    await runInDurableObject(env.USERDATA.get(env.USERDATA.idFromName(user.id)), (_, state) => {
      for (const [prize, shards] of [[rare.id, 500], [legend.id, -400], [epic.id, -80], [rare.id, -PRICE[1]]] as const) state.storage.sql.exec('INSERT INTO draws (at, prize, paid, shards) VALUES (1, ?, 0, ?)', prize, shards)
    })
    const have = async () => (await call<{ shards: number }>('/me/draw', { token })).body.shards, right = WELCOME_SHARDS + 500 - PRICE[3] - PRICE[2] - PRICE[1]
    expect(await have()).toBe(right)
    expect(await have()).toBe(right)
    // 补回来的能接着换
    expect((await call<{ shards: number }>('/me/draw/exchange', { token, body: { prize: of(3)[1].id } })).body.shards).toBe(right - PRICE[3])
    expect(await have()).toBe(right - PRICE[3])
  })

  it('站长看抽卡情况：抽了几次、剩几张、有哪些、穿着什么；只读，不替人补券；别人看不了', async () => {
    const [a, b] = [await register(), await register()], legend = POOL.find((p) => p.rarity === 3)!
    type Row = { id: string; name: string; avatar?: string; drawn: number; tickets: number | null; shards: number; owned: string[] }
    const all = async (token = 'test-admin') => call<Row[]>('/admin/draws', { token }), of = async (id: string) => (await all()).body.find((r) => r.id === id)
    expect((await all(a.token)).status).toBe(404)
    expect((await call('/me/owner/draws', { token: a.token })).status).toBe(403)
    const got = (await call<{ got: { prize: string }[]; state: { shards: number } }>('/me/draw', { token: a.token, body: { times: 10 } })).body
    await call(`/admin/users/${a.user.id}/gift`, { token: 'test-admin', body: { prize: legend.id } })
    const avatar = encodeLook({ ...DEFAULT_LOOK, hat: 'beret' })
    await call('/me/prefs', { token: a.token, body: { avatar, tz: 480 } })
    const row = (await of(a.user.id))!
    expect(row).toMatchObject({ name: a.username, avatar, drawn: 10, tickets: 10, shards: got.state.shards })
    expect([...row.owned].sort()).toEqual([...new Set([...got.got.map((x) => x.prize), legend.id])].sort())
    expect(await of(b.user.id)).toEqual({ id: b.user.id, name: b.username, drawn: 0, tickets: null, shards: 0, owned: [] })
    expect((await of(b.user.id))!.tickets).toBeNull()
  })

  it('送碎片：同一批只给一次，不算抽卡和装扮，能拿去兑换', async () => {
    const { token, user } = await register(), legend = POOL.find((p) => p.rarity === 3)!
    const give = (who: string, body: unknown, as = 'test-admin') => call<{ given: boolean }>(`/admin/users/${who}/shards`, { token: as, body })
    const state = async () => (await call<{ tickets: number; shards: number; owned: string[]; sinceLegend: number }>('/me/draw', { token })).body
    const before = await state()
    expect((await give(user.id, { id: 'test', n: 200 }, token)).status).not.toBe(200)
    expect((await give('nobody', { id: 'test', n: 200 })).status).toBe(404)
    for (const body of [{ n: 200 }, { id: 'test', n: 0 }, { id: 'test', n: 1.5 }, { id: 'test', n: 2000 }, { id: 'a b', n: 200 }]) expect((await give(user.id, body)).status).toBe(400)
    expect((await give(user.id, { id: 'test', n: 200 })).body).toEqual({ given: true })
    expect((await give(user.id, { id: 'test', n: 200 })).body).toEqual({ given: false })
    expect(await state()).toEqual({ ...before, shards: WELCOME_SHARDS + 200 })
    expect((await call('/me/draw/exchange', { token, body: { prize: legend.id } })).status).toBe(200)
    expect(await state()).toMatchObject({ shards: WELCOME_SHARDS, owned: [legend.id] })
    // 新账号的那一批打开抽卡时自动给，这里再送也不会重复
    expect((await give(user.id, { id: 'welcome', n: 200 })).body).toEqual({ given: false })
  })

  it('送装扮：不花券、不动保底，送了就能穿，再送一次不变；头像范围跟着存', async () => {
    const { token, user } = await register()
    const gift = (id: string, prize: string, as = 'test-admin') => call<{ given: boolean }>(`/admin/users/${id}/gift`, { token: as, body: { prize } })
    const look = { ...DEFAULT_LOOK, pet: 'cabbage' }, save = (l: typeof look & { crop?: { x: number; y: number; s: number } }) => call('/me/prefs', { token, body: { avatar: encodeLook(l), tz: 480 } })
    expect((await save(look)).status).toBe(400)
    expect((await gift(user.id, 'pet.cabbage', token)).status).not.toBe(200)
    expect((await gift(user.id, 'pet.nope')).status).toBe(400)
    expect((await gift('nobody', 'pet.cabbage')).status).toBe(404)
    expect((await gift(user.id, 'pet.cabbage')).body).toEqual({ given: true })
    expect((await gift(user.id, 'pet.cabbage')).body).toEqual({ given: false })
    expect((await call('/me/draw', { token })).body).toMatchObject({ tickets: 20, shards: WELCOME_SHARDS, owned: ['pet.cabbage'], sinceEpic: 0, sinceLegend: 0 })
    const crop = { x: 10, y: 20, s: 100 }
    expect((await save({ ...look, crop })).status).toBe(200)
    expect((await call<{ avatar: string }>('/me', { token })).body.avatar).toBe(encodeLook({ ...look, crop }))
    // 头像框：有那一套才能戴，穿什么都行
    expect((await save({ ...look, crop, frame: 'neon' })).status).toBe(400)
    expect((await gift(user.id, 'set.neon')).body).toEqual({ given: true })
    expect((await save({ ...look, crop, frame: 'neon' })).status).toBe(200)
    expect((await save({ ...look, frame: 'seer' })).status).toBe(400)
  })

})

