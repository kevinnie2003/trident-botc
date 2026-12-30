// AI 说书的房间（没有人类说书人）：整局在这里跑，用的是网页那边的同一个 Table（web/src/aist/engine.ts）。
// 这个文件管三件事：每走一步存盘、中转重启后接着跑；到点往下走（提名结束、投票的指针）；向 AI 服务商发请求，出错时停下来等房主处理。
// 座位、昵称、录音、结算、战绩都用房间原来的（index.ts）。开房的人也是玩家，看不到任何人的身份
import type { Env } from './index'
import { fakeAI, seeded } from '../../web/src/aist/simulate'
import { Table, tickAt, withTalk, type AskAI, type Refused } from '../../web/src/aist/engine'
import { inputFrom } from '../../web/src/aist/public'
import { dealGame, makePlans } from '../../web/src/aist/setup'
import { canJoin, cannotRoles } from '../../web/src/aist/table'
import type { Game, RolePlan, Script } from '../../web/src/aist/types'
import { canTravel } from '../../web/src/aist/unable'
import { viewOf, type View } from '../../web/src/aist/view'
import type { AILendStyle, AistInfo, AistKey, AistStuck, RoomError } from '../../web/src/net/protocol'
import { makeCharacter } from '../../web/src/game/types'

/** 存在房间里的：给大家看的 AistInfo，加上只有中转用的 */
export interface AistRoom extends AistInfo {
  /** 这一局的编号，战绩认它 */
  gameId: string
  /** 现在的剧本是第几份：读到一半换了剧本，前一份读完就扔掉 */
  script: string
  /** 发过几次请求、最多几次：AI 出了怪毛病一直追问也不会把房主的额度花光 */
  calls: number
  max: number
  /** 用掉的 token，写进日志 */
  used?: { in: number; out: number }
  /** 上一次结算时的结果：结束后又更正了胜负，要再结算一次 */
  settled?: string
  /** 刚停下录音的座位：手上最后一段是停了以后才传上来的 */
  heard?: { seat: number; at: number }
}

/** 一局一般几十次，人多、天数多的一百多次 */
const MAX_CALLS = 400
const MORE_CALLS = 200
/** 发的时候出错：过几秒再试，都不行就停下来 */
const WAITS = [3000, 10_000, 30_000]
const TIMEOUT = 240_000
/** 等 AI 回话时多久叫醒一次：一直没有人操作，中转会被收走，回话就丢了 */
const KEEP_MS = 30_000
/** 开局的人数：和人类说书人的局一样，5 到 15 人。开始以后加入的是旅行者，不算在里面 */
export const MIN_PLAYERS = 5
export const MAX_PLAYERS = 15
/** 借来的 Key 每天有上限时，剩的不够打完一局就先不开始 */
const NEED_CALLS = 60
const MAX_SCRIPT = 600_000

interface OwnKey { style: AILendStyle; base: string; model: string; key: string; maxCompletion?: boolean }
type Key = OwnKey | { lent: string }
interface Loaded { id: string; script: Script; plans: RolePlan[] | null }
type Failed = { why: AistStuck; now: boolean }

/** 房间那边要做的事 */
export interface AistHost {
  room(): AistRoom | undefined
  seats(): number
  /** 状态变了：存下、告诉所有人 */
  changed(): Promise<void>
  /** 重新定闹钟 */
  arm(): Promise<void>
  /** 桌面变了：每个人收到自己看得到的 */
  show(g: Game): void
  /** 剧本和处理方式读好了 */
  table(script: Script, plans: RolePlan[]): void
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : '')
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** 网页传来的剧本：角色小图不收（net/icons.ts 单独传），缺了要紧的字段不收 */
function readScript(v: unknown): Script | null {
  if (!isObj(v) || !Array.isArray(v.characters) || JSON.stringify(v).length > MAX_SCRIPT) return null
  const read = (l: unknown[]) => l.filter((c): c is Record<string, unknown> => isObj(c) && !!text(c.name, 60) && typeof c.ability === 'string' && typeof c.team === 'string')
    .map((c) => makeCharacter({ id: String(c.name), ...c, name: String(c.name), imageURL: typeof c.imageURL === 'string' && c.imageURL.startsWith('https://') ? c.imageURL.slice(0, 300) : '' }))
  const characters = read(v.characters)
  const travelers = read(Array.isArray(v.travelers) ? v.travelers : []).filter((c) => c.team === 'traveler' && canTravel(c.ability)).slice(0, 40)
  if (characters.length < MIN_PLAYERS || characters.length > 80) return null
  const rules = (Array.isArray(v.rules) ? v.rules.filter(isObj) : []).map((r) => ({ name: String(r.name ?? '').slice(0, 60), text: String(r.text ?? '').slice(0, 800), ...(Array.isArray(r.night) && r.night.length === 2 && r.night.every((x) => Number.isFinite(x)) ? { night: r.night as [number, number] } : {}) })).slice(0, 80)
  const order = Array.isArray(v.infoOrder) ? v.infoOrder.map(Number) : []
  return { name: text(v.name, 80) || '', characters, travelers, rules, infoOrder: order.length === 2 && order.every(Number.isFinite) ? [order[0], order[1]] : [0, 0] }
}
const readKey = (v: unknown): OwnKey | null => {
  if (!isObj(v)) return null
  const style = v.style === 'anthropic' || v.style === 'openAI' ? v.style : null
  const base = text(v.base, 300).replace(/\/+$/, ''), model = text(v.model, 200), key = text(v.key, 400)
  if (!style || !model || !key || !/^https:\/\/[^\s/]+/.test(base) || /[^\x21-\x7e]/.test(key)) return null
  return { style, base, model, key, ...(v.maxCompletion === true ? { maxCompletion: true } : {}) }
}

/** 拼好发给服务商的请求。写法和网页的 ai/client.ts 一样（那边引用了界面文字，这里用不了） */
export function buildRequest(k: OwnKey, q: AskAI): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const messages = q.messages.map((m) => ({ role: m.role, content: m.text }))
  if (k.style === 'openAI') {
    return {
      url: `${k.base}/chat/completions`, headers: { Authorization: `Bearer ${k.key}` },
      body: { model: k.model, messages: [{ role: 'system', content: q.system }, ...messages], [k.maxCompletion || /(^|\.)openai\.com$/.test(new URL(k.base).hostname) ? 'max_completion_tokens' : 'max_tokens']: 16_000 },
    }
  }
  const official = new URL(k.base).hostname.endsWith('anthropic.com')
  const effort = official && !/haiku-4|sonnet-4-5|sonnet-4-2|opus-4-1|opus-4-2|-4-0|-3-/.test(k.model.toLowerCase())
  return {
    url: `${k.base}/v1/messages`, headers: { 'x-api-key': k.key, 'anthropic-version': '2026-10-21' },
    body: {
      model: k.model, max_tokens: 16_000, messages,
      // 判定的提示词一局里原样发几十次：让 Claude 记住，便宜也快
      system: official ? [{ type: 'text', text: q.system, cache_control: { type: 'ephemeral' } }] : q.system,
      // 读剧本、安排今晚叫谁影响后面每一步，多想一会儿；玩家在等的用平常的
      ...(effort ? { output_config: { effort: q.kind === 'plan' || q.kind === 'night' ? 'high' : 'medium' } } : {}),
    },
  }
}

/** 从回复里取出文字和用掉的 token */
export function readAnswer(style: AILendStyle, json: unknown): { text: string; in: number; out: number } {
  const j = isObj(json) ? json : {}, u = isObj(j.usage) ? j.usage : {}
  const n = (v: unknown) => (typeof v === 'number' ? v : 0)
  if (style === 'anthropic') {
    const blocks = Array.isArray(j.content) ? j.content.filter(isObj) : []
    return { text: blocks.filter((b) => b.type === 'text').map((b) => String(b.text ?? '')).join(''), in: n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens), out: n(u.output_tokens) }
  }
  const choice = Array.isArray(j.choices) && isObj(j.choices[0]) ? j.choices[0] : {}, message = isObj(choice.message) ? choice.message : {}
  const body = Array.isArray(message.content) ? message.content.filter(isObj).map((p) => String(p.text ?? '')).join('') : String(message.content ?? '')
  return { text: body, in: n(u.prompt_tokens), out: n(u.completion_tokens) }
}

/** 服务商回的错算哪一种，要不要马上停下来 */
export function failure(status: number, raw: string): Failed {
  if (status === 401 || status === 403) return { why: 'key', now: true }
  // Claude 余额不足回的是 400，OpenAI 回的是 429
  if (status === 402 || /credit balance|insufficient_quota|insufficient balance|exceeded your current quota/i.test(raw)) return { why: 'money', now: true }
  if (status === 400 || status === 404 || status === 422) return { why: 'bad', now: true }
  return { why: 'down', now: false }
}

/** 读完剧本才发现做不到的角色、特殊规则 */
const cannotOf = (plans: readonly RolePlan[]) => { const cannot = plans.filter((p) => p.cannot).map((p) => p.role); return cannot.length ? { cannot } : {} }

export class Aist {
  private table: Table | null = null
  /** 存过的那份（判定到一半只换私信） */
  private steady = ''
  /** 正在等几个 AI 回话 */
  private flight = 0
  /** 停住时排着的请求，房主处理好了一起放行 */
  private held: (() => void)[] = []
  private timer: number | null = null
  private loading: Promise<Table | null> | null = null
  private closed = false
  private fake: ReturnType<typeof fakeAI> | null
  /** 测试时把时间走快：AI_FAKE 写几就是几倍 */
  private speed: number

  constructor(private ctx: DurableObjectState, private env: Env, private host: AistHost) {
    this.speed = Number(env.AI_FAKE) || 1
    this.fake = env.AI_FAKE ? fakeAI(seeded(120)) : null
  }

  private get accounts() { return this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('global')) }
  private now = () => Date.now() * this.speed

  // MARK: 房主做的事

  /** 选好剧本：存下，开始读 */
  async open(b: Record<string, unknown>): Promise<RoomError | AistRoom> {
    const script = readScript(b.script)
    if (!script) return { error: '剧本内容不正确' }
    const cannot = cannotRoles(script)
    if (cannot.length) return { error: 'AI 说书暂不支持此剧本' }
    const key = await this.keyFrom(b)
    if ('error' in key) return key
    const plans = Array.isArray(b.plans) && b.plans.length <= 160 && b.plans.every((p) => isObj(p) && (script.characters.some((c) => c.name === p.role) || script.rules.some((r) => r.name === p.role))) ? b.plans as RolePlan[] : null
    const id = crypto.randomUUID()
    await this.ctx.storage.put('aistKey', key satisfies Key)
    await this.ctx.storage.put('aistSet', { id, script, plans } satisfies Loaded)
    const old = this.host.room()
    if (plans) this.host.table(script, plans)
    else queueMicrotask(() => void this.read().catch(this.broke))
    return { stage: plans ? 'lobby' : 'read', gameId: id, script: id, calls: old?.calls ?? 0, max: MAX_CALLS, ...cannotOf(plans ?? []) }
  }

  /** 用谁的 Key。借来的只记是谁借的，每次请求时再去拿 */
  private async keyFrom(b: Record<string, unknown>): Promise<Key | RoomError> {
    if (!isObj(b.ai)) return { error: '尚未配置 AI' }
    if (b.ai.lent !== true) return readKey(b.ai) ?? { error: 'AI 设置不正确，请检查接口地址、模型和 Key' }
    const user = typeof b.account === 'string' ? await this.accounts.verify(b.account) : null
    const lend = user && await this.accounts.lentTo(user.id)
    if (!user || !lend) return { error: '借用已停止' }
    if (lend.limit && lend.limit - lend.used < NEED_CALLS) return { error: '今日剩余借用次数不足以完成一局' }
    return { lent: user.id }
  }

  private async loaded(): Promise<Loaded | null> { return (await this.ctx.storage.get<Loaded>('aistSet')) ?? null }

  /** 读剧本，定每个角色怎么处理 */
  private async read() {
    const set = await this.loaded()
    if (!set || set.plans) return
    const plans = await makePlans((q) => this.ask(q, set.id), set.script)
    const r = this.host.room()
    if (r?.stage !== 'read' || r.script !== set.id) return
    await this.ctx.storage.put('aistSet', { ...set, plans } satisfies Loaded)
    Object.assign(r, { stage: 'lobby' }, cannotOf(plans))
    this.host.table(set.script, plans)
    await this.host.changed()
  }

  /** 开始：配板、发牌，进第一夜 */
  start() { queueMicrotask(() => void this.deal().catch(this.broke)) }
  private async deal() {
    const set = await this.loaded(), n = this.host.seats()
    if (!set?.plans) return
    const g = await dealGame((q) => this.ask(q, set.id), set.script, set.plans, n)
    const r = this.host.room()
    if (r?.stage !== 'deal' || this.table) return
    r.stage = 'play'
    this.begin(g)
    await this.host.changed()
  }

  /** 房主处理好了：接着跑 */
  async retry(b: Record<string, unknown>): Promise<RoomError | null> {
    const r = this.host.room()
    if (!r?.stuck) return null
    if (b.ai) {
      const key = await this.keyFrom(b)
      if ('error' in key) return key
      await this.ctx.storage.put('aistKey', key satisfies Key)
    }
    delete r.stuck
    if (r.calls >= r.max) r.max = r.calls + MORE_CALLS
    await this.host.changed()
    // 停着的时候中转重启过，排着的请求没了：从存盘的地方接着
    if (!this.release()) await this.wake()
    return null
  }
  /** 停住时排着的请求放行。换了剧本、换了一局的，放行以后自己会作罢 */
  release(): boolean {
    const held = this.held.splice(0)
    held.forEach((go) => go())
    return held.length > 0
  }

  /** 不等没作答的人了。现在没有在等谁返回 false */
  async skip(): Promise<boolean> {
    const t = await this.resume()
    return !!t && new Promise((done) => { void t.input({ t: 'skip' }, (no) => done(!no)) })
  }

  async end(side: 'good' | 'evil') {
    const t = await this.resume()
    if (!t) return
    // 停在等 AI 的地方：排着的操作都过不去，直接在存盘的那份上结束
    const g = JSON.parse(this.steady) as Game
    const r = this.host.room()
    if (r) delete r.stuck
    const ended = this.begin(g, false).input({ t: 'end', side })
    this.release()
    await ended
  }

  /** 房间关了、过期了：排着的请求和到点的都不要了 */
  drop() {
    this.closed = true
    this.table = null
    clearTimeout(this.timer)
    this.release()
  }

  // MARK: 跑这一局

  /** 什么时候要闹钟叫醒，不用叫的返回 null */
  wakeAt(): number | null {
    const r = this.host.room()
    if (!r || r.stuck || r.stage === 'lobby') return null
    if (this.flight || r.stage === 'read' || r.stage === 'deal') return Date.now() + KEEP_MS
    if (r.stage === 'over') return null
    // 刚重启过，还没读出来
    if (!this.table) return Date.now() + 1000
    const at: number | null = tickAt(this.table.game)
    // 平时靠 setTimeout，中转重启过才轮到闹钟
    return at === null ? null : at / this.speed + 3000
  }

  /** 闹钟响了，或者重启后第一次用到 */
  async wake() {
    const r = this.host.room()
    if (!r || r.stuck || this.flight) return
    if (r.stage === 'read') return void this.read().catch(this.broke)
    if (r.stage === 'deal') return void this.deal().catch(this.broke)
    if (r.stage !== 'play') return
    const t = await this.resume(), at = t && tickAt(t.game)
    if (t && at !== null && this.now() >= at) void t.input({ t: 'tick' })
  }

  private resume(): Promise<Table | null> {
    if (this.table) return Promise.resolve(this.table)
    this.loading ??= (async () => {
      const raw = await this.ctx.storage.get<string>('aistGame')
      return raw && !this.closed ? this.table ?? this.begin(JSON.parse(raw) as Game) : null
    })().finally(() => { this.loading = null })
    return this.loading
  }

  private begin(g: Game, start = true): Table {
    const set = this.host.room()?.script ?? ''
    const t: Table = new Table(g, (q) => this.ask(q, set, t), { save: (now, mid) => { if (this.table === t) this.keep(now, !!mid) }, time: this.now })
    this.table = t
    this.steady = JSON.stringify(g)
    if (start) void t.start()
    return t
  }

  private keep(g: Game, mid: boolean) {
    if (this.closed) return
    const s = JSON.stringify(mid ? withTalk(JSON.parse(this.steady) as Game, g) : g)
    if (s !== this.steady) { this.steady = s; void this.ctx.storage.put('aistGame', s) }
    this.host.show(g)
    clearTimeout(this.timer)
    const at = tickAt(g)
    if (at !== null) this.timer = setTimeout(() => { void this.table?.input({ t: 'tick' }) }, Math.max(0, (at - this.now()) / this.speed) + 20)
    void this.host.arm()
  }

  /** 玩家的操作。done 在收下的那一刻叫 */
  async input(seat: number, raw: unknown, done: (no: Refused | null) => void): Promise<void> {
    const r = this.host.room(), i = inputFrom(raw, seat)
    const t = i && (r?.stage === 'play' || r?.stage === 'over') ? await this.resume() : null
    if (!i || !t) { done(i ? 'late' : 'who'); return }
    void t.input(i, done)
  }

  /** 有人中途加入，坐新的座位。能加入就在同一刻调用 seat 加上座位，免得别人插进来 */
  async join(seat: () => void): Promise<boolean> {
    const r = this.host.room(), t = r?.stage === 'play' ? await this.resume() : null
    if (!t || !canJoin(t.game)) return false
    let ok = false
    void t.input({ t: 'join', seat: this.host.seats() }, (no) => { ok = !no; if (ok) seat() })
    return ok
  }
  /** 还没拿到角色就走了：座位收回，返回 true。已经拿到的、后面还有人在等的座位留着 */
  async unjoin(seat: number, drop: () => void): Promise<void> {
    const t = this.host.room()?.stage === 'play' ? await this.resume() : null
    if (t && seat >= t.game.seats.length) void t.input({ t: 'unjoin', seat }, (no) => { if (!no) drop() })
  }

  /** 这个座位现在看到的，没在玩是 null */
  async view(seat: number): Promise<View | null> {
    const t = await this.resume()
    return t ? viewOf(t.game, seat) : null
  }
  /** 剧本和处理方式，还没读好是 null */
  async tableMsg(): Promise<{ script: Script; plans: RolePlan[] } | null> {
    const set = await this.loaded()
    // 旅行者的处理方式是加入时才定的，在这一局里
    const stage = this.host.room()?.stage, t = stage === 'play' || stage === 'over' ? await this.resume() : null
    return set?.plans ? { script: set.script, plans: t?.game.plans ?? set.plans } : null
  }

  // MARK: 问 AI

  /** set 是哪份剧本、t 是哪一局的：换了就不用再发，也不回话，那边的流程停在这里 */
  private async ask(q: AskAI, set: string, t?: Table): Promise<string> {
    const stale = () => this.closed || this.host.room()?.script !== set || (!!t && this.table !== t)
    const never = () => new Promise<string>(() => {})
    this.flight++
    try {
      for (let bad = 0; ;) {
        const r = this.host.room()
        if (!r || stale()) return never()
        if (r.stuck) { await new Promise<void>((go) => { this.held.push(go) }); continue }
        if (r.calls >= r.max) { await this.stop('many'); continue }
        r.calls++
        const got = await this.send(q, r)
        if (stale()) return never()
        if (typeof got === 'string') return got
        if (got.now || bad >= WAITS.length) { bad = 0; await this.stop(got.why); continue }
        await wait(WAITS[bad++] / this.speed)
      }
    } finally {
      this.flight--
      void this.host.arm()
    }
  }

  /** 读剧本、配板时程序自己出错：停下来写给房主看，能重试、换剧本，不要一直转圈 */
  private broke = async (e: unknown) => {
    console.error('aist broke', String((e as Error)?.stack ?? e).slice(0, 400))
    await this.stop('down')
  }

  private async stop(why: AistStuck) {
    const r = this.host.room()
    if (!r || r.stuck) return
    r.stuck = why
    await this.host.changed()
  }

  private async send(q: AskAI, r: AistRoom): Promise<string | Failed> {
    const saved = await this.ctx.storage.get<Key>('aistKey')
    if (!saved) return { why: 'key', now: true }
    let k: OwnKey
    if ('lent' in saved) {
      const lend = await this.accounts.useLent(saved.lent)
      if (typeof lend === 'string') return { why: lend === 'limit' ? 'limit' : 'lent', now: true }
      k = lend
    } else k = saved
    const fail = async (f: Failed, status = 0): Promise<Failed> => {
      if (!('lent' in saved)) return f
      await this.accounts.useLent(saved.lent, -1).catch(() => {})
      if ([401, 402, 403, 429].includes(status)) await this.accounts.noteLendError(status)
      return f.why === 'key' ? { ...f, why: 'lent' } : f
    }
    if (this.fake) {
      await wait(250 / this.speed)
      return k.key === 'bad' ? fail({ why: 'key', now: true }) : this.fake(q)
    }
    try {
      const { url, headers, body } = buildRequest(k, q)
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) })
      const raw = await res.text()
      if (!res.ok) {
        console.error('aist ai', q.kind, res.status, raw.slice(0, 300))
        return await fail(failure(res.status, raw), res.status)
      }
      const got = readAnswer(k.style, JSON.parse(raw))
      r.used = { in: (r.used?.in ?? 0) + got.in, out: (r.used?.out ?? 0) + got.out }
      // 拒绝回答、回了空的：交给引擎再问，还不行按默认办
      return got.text
    } catch (e) {
      console.error('aist ai', q.kind, String(e).slice(0, 200))
      return fail({ why: 'down', now: false })
    }
  }
}
