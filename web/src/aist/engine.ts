// AI 说书的流程：什么时候叫谁、问什么、什么时候交给 AI 判定、提名投票怎么走。
// 整局的状态是 game（能存成 JSON），服务器重启后接着跑。玩家的操作一个个排队处理，AI 判定时进来的操作等它判完
import { ballotOf } from './ballot'
import { INFO_FROM, atheist, canJoin, canNominateStoryteller, clock, deceived, doomed, exileNeed, guessPlan, isDemon, isInfoRow, justLearns, lastChance, living, need, planOf, protects, readyNeed, rightsOf, roleOf, rowKey, secretVote, standing, teamOf, voteOrder, watching } from './table'
import { abilityNow, apply, checkReply, expire, fallback, isObj, lastPicks, onlyDeaths, readOps, readPlans, review, saidTonight, type Read, type ReplyFault, illNow, onceADay } from './ops'
import { arrange, readWakes, reviewMissed, reviewNight, reviewRest, slots, usualNight } from './night'
import { mustAsk, openOffer, readDeeds, type Deed } from './deeds'
import { deedFault, deedText, dmFix, dmPrompt, dmSystem, eventPrompt, fixPrompt, judgeSystem, understandPrompt, understandSystem } from './prompts'
import { aiExtractJSON } from '../ai/json'
import { isEmoji, putReaction } from '../game/emoji'
import { VOTE_LATE, VOTE_LEAD, VOTE_STEP, VOTE_TAIL } from '../game/pointer'
import { noReply, type Asked, type Entry, type Event, type Game, type Mail, type Op, type Planned, type Reply, type RolePlan, type Side, type Turn, type Wait, type Wake } from './types'

/** 没有人提名，过多久结束今天的提名 */
export const NOMS_GAP = 15_000
/**
 * 夜里的时间。AI 判得快，不留时间的话首夜半分钟就结束，大家猜得出少了哪些角色，邪恶方也来不及商量。
 * 每晚至少多久：首夜、其他夜晚。5、6 人的局不互认，短一些（人数大家都知道，看不出什么）
 */
export const NIGHT_LEAST = { full: [180_000, 120_000], small: [120_000, 60_000] } as const
export const nightLeast = (players: number, n: number) => NIGHT_LEAST[players >= INFO_FROM ? 'full' : 'small'][n === 1 ? 0 : 1]
/** 首夜以外，入夜后先留多久再叫人：恶魔选人之前，邪恶方要能先商量 */
export const NIGHT_LEAD = 40_000
/** 最后一个人行动完，至少再过多久，加上随机的一段：看不出最后一个行动的是谁 */
export const NIGHT_TAIL = 30_000
const TAIL_MORE = 15_000
/** 有群还在说话就再等，不分是谁的群，免得看出邪恶方在商量：最后一句过去多久才算说完，最多多等多久 */
export const TALK_GAP = 20_000
export const TALK_MORE = 60_000
/** 天亮前留多久，让没被叫醒的人问 */
export const LAST_GAP = 10_000
/** 一起投票的都投了、选的不一样：留多久给他们改，一样的马上结束 */
export const BALLOT_GAP = 20_000
export { VOTE_LEAD, VOTE_STEP, VOTE_TAIL }
/** 一个人一天最多公开发动、来问几次（装别的角色也算） */
export const ACTS_A_DAY = 3
/** 死了的人每天能公开发动几次（用户定的：死人反复假发动，真消息被淹没，每次还要问一次 AI） */
export const GHOST_ACTS = 1
/** 每人每夜、每天最多私信几条 */
export const MAIL_A_PHASE = 10
/** 每人一局最多拉几个群 */
export const GROUPS_EACH = 6
/** 小提琴手问恶魔时写的角色名 */
const FIDDLER = '小提琴手' // i18n-ignore 存在局里的数据
/** 被提名的是说书人（无神论者） */
export const STORYTELLER = -1

/** 发给 AI 的一次请求。event 只给测试用的假 AI 看 */
export interface AskAI {
  kind: 'plan' | 'bag' | 'deal' | 'night' | 'judge' | 'understand' | 'dm'
  system: string
  messages: { role: 'user' | 'assistant'; text: string }[]
  game?: Game
  event?: Event
}
export type AI = (req: AskAI) => Promise<string>

/** 玩家能做的事。座位从 0 开始 */
export type Input =
  | { t: 'reply'; seat: number; reply: Reply }
  /** AI 复述的对不对，不对就重新写 */
  | { t: 'confirm'; seat: number; ok: boolean }
  | { t: 'ready'; seat: number; on: boolean }
  | { t: 'act'; seat: number; role: string; reply: Reply }
  | { t: 'consult'; seat: number; role: string; reply: Reply }
  | { t: 'nominate'; from: number; to: number }
  | { t: 'spoken'; seat: number }
  /** votes：能投两票的人这次投几票，不写就是全投 */
  | { t: 'hand'; seat: number; up: boolean; votes?: number }
  /** 天亮前：我今晚应该被叫醒，但是没有 */
  | { t: 'missed'; seat: number }
  /** 申请小提琴手，什么时候都能发；同不同意启用；两个人里选谁获胜（to 是座位） */
  | { t: 'fiddle'; seat: number }
  | { t: 'poll'; seat: number; ok: boolean }
  | { t: 'back'; seat: number; to: number }
  /** 流放旅行者，讨论和提名时都能发起，死了的也能。同不同意用 poll */
  | { t: 'exile'; seat: number; to: number }
  /** 中途加入，seat 是接在最后面的新座位；还没拿到角色就走了 */
  | { t: 'join'; seat: number }
  | { t: 'unjoin'; seat: number }
  /** 打算对外自称的角色，空的是不填 */
  | { t: 'claim'; seat: number; role: string }
  | { t: 'chat'; seat: number; group: string; text: string; id?: string }
  /** 给群里的一条消息加表情回应 */
  | { t: 'react'; seat: number; group: string; to: string; emoji: string }
  /** 拉几个人进群，白天夜里都行，说书人不拦也不替人拉（用户定的） */
  | { t: 'group'; seat: number; name: string; seats: number[] }
  /** 私信说书人，什么时候都能发 */
  | { t: 'dm'; seat: number; text: string; id?: string }
  /** 私信里说书人要替他做的事，他点了确认或取消 */
  | { t: 'deal'; seat: number; id: string; ok: boolean }
  /** 到点了：提名结束、投票往下过 */
  | { t: 'tick' }
  /** 不接着玩了，房主宣布哪方获胜（邪恶方投降这类） */
  | { t: 'end'; side: Side }
  /** 房主：不等了，没作答的当作不发动（有人中途离开、手机没电） */
  | { t: 'skip' }
/** asked：今天已经申请过；exiled：今天已经对他发起过流放 */
export type Refused = 'asked' | 'ghost' | 'exiled' | 'late' | 'who' | 'used' | 'dead' | 'again' | 'many' | ReplyFault

/** 什么时候要叫一次 tick，不用等时间的返回 null。服务器照这个设闹钟 */
export function tickAt(g: Game): number | null {
  const w = g.wait
  if (w?.t === 'noms') return w.since + NOMS_GAP
  if (w?.t === 'last') return w.since + LAST_GAP
  if (w?.t === 'rest') return restEnds(g, w)
  if (w?.t === 'answer') return w.until ? w.until : w.voted && w.asks.every((a) => w.answers[a.seat]) ? w.voted + BALLOT_GAP : null
  return w?.t !== 'vote' ? null : w.locked < g.seats.length ? w.start + VOTE_STEP * (w.locked + 1) : w.start + VOTE_STEP * g.seats.length + VOTE_TAIL
}

/** 夜里安静等着的到什么时候 */
function restEnds(g: Game, w: Extract<Wait, { t: 'rest' }>): number {
  if (w.lead) return w.until
  const said = g.groups.flatMap((x) => x.messages.flatMap((m) => (m.from >= 0 ? [m.at] : [])))
  return Math.max(w.until, Math.min(Math.max(0, ...said) + TALK_GAP, w.until + TALK_MORE))
}

export const blankDay = (): Game['day'] => ({ noms: [], block: null, top: 0, executed: null, ended: false, used: [] })
/** 连着追问几次就不再问了，免得没完没了 */
const MAX_FOLLOW = 4

/** mid 是判定到一半存的：桌面还没停稳，只有玩家之间说的话和私信能信，存盘时用 withTalk 换进上一次停稳的那份 */
export type Save = (g: Game, mid?: boolean) => void
export function withTalk(steady: Game, g: Game): Game {
  const now = new Map(g.groups.map((x) => [x.id, x]))
  return {
    ...steady, mail: g.mail, ...(g.early ? { early: g.early } : {}), ...(g.fiddle === undefined ? {} : { fiddle: g.fiddle }), joins: g.seats.length + (g.joins ?? 0) - steady.seats.length || undefined,
    // 核对到一半的不算核对过，接着跑时重新来
    ...(steady.lastCall && g.lastCall ? { lastCall: { ...steady.lastCall, asked: g.lastCall.asked.map(({ seat }) => steady.lastCall!.asked.find((x) => x.seat === seat) ?? { seat }) } } : {}),
    fixes: [...steady.fixes, ...g.fixes.filter((f) => !steady.fixes.some((x) => x.seat === f.seat && x.wrong === f.wrong))],
    seats: steady.seats.map((s, i) => { const { claim: _, ...rest } = s, claim = g.seats[i].claim; return claim ? { ...rest, claim } : rest }),
    groups: [...steady.groups.map((x) => now.get(x.id) ?? x), ...g.groups.filter((x) => !steady.groups.some((y) => y.id === x.id))],
  }
}
const groupId = (g: Game) => String(Math.max(0, ...g.groups.map((x) => Number(x.id))) + 1)

export class Table {
  game: Game
  private ai: AI
  private save: Save
  private time: () => number
  private queue: Promise<unknown> = Promise.resolve()

  /** save：每走一步存一次，服务器重启后从那里接着 */
  constructor(game: Game, ai: AI, { save = () => {}, time = Date.now }: { save?: Save; time?: () => number } = {}) {
    this.game = game
    this.ai = ai
    this.save = save
    this.time = time
  }

  /** 开始第一夜，或者重启以后接着跑 */
  start() { void this.answerMail(); return this.line(async () => { if (!this.game.log.length) { this.open() } await this.run() }) }

  private open() {
    const g = this.game
    g.start = structuredClone(g.seats)
    this.nightfall(1)
    // 传奇、奇遇角色在不在场大家都要知道（2026-12-30 用户提的）。玩家页另外弹一张卡片，看自己的角色之前先看到
    const on = g.fabled?.filter((f) => f.on) ?? [], off = g.fabled?.filter((f) => !f.on) ?? []
    if (g.excluded?.length) this.note({ k: 'op', op: { do: 'say', text: `本局不会出现：${g.excluded.join('、')}` } }) // i18n-ignore 当众宣布的话
    if (on.length || off.length) {
      const named = (l: typeof on) => [...new Set(l.map((f) => f.name))].join('、')
      const says = [on.length && `${named(on)}在场`, off.length && `${named(off)}不在场`].filter(Boolean).join('，') // i18n-ignore 当众宣布的话
      this.note({ k: 'op', op: { do: 'say', text: [`传奇、奇遇角色：${says}`, ...on.flatMap((f) => (f.say ? [`${f.name}：${f.say.replace(/。+$/, '')}`] : []))].join('。') } }) // i18n-ignore 同上
    }
    // 开局就另有能力的（炼金术士、科学怪人的恶魔），本人要知道是哪个
    g.seats.forEach((s, seat) => s.gains.forEach((role) => this.note({ k: 'op', op: { do: 'gain', seat, role, tell: !s.gained?.[role]?.unsaid } })))
  }

  /** 玩家的操作。返回空是收下了，否则是为什么不行。taken 在收下（没收）的那一刻就叫，不等 AI 判完 */
  input(i: Input, taken: (no: Refused | null) => void = () => {}): Promise<Refused | null> {
    // 私信不排队：说书人正在判别的事时也能发、能回
    if (i.t === 'dm') { const no = this.mail(i.seat, i.text, i.id); taken(no); return Promise.resolve(no) }
    // 申请小提琴手也是：先记下，手上的事停下来再问大家
    if (i.t === 'fiddle') { const no = this.take(i); taken(no); return no ? Promise.resolve(no) : this.line(() => this.run()).then(() => null) }
    // 天亮前来问的、中途加入的也先记下：正在核对别人的，时间也照走
    if (i.t === 'missed' || i.t === 'join' || i.t === 'unjoin') { const no = this.take(i); taken(no); if (no) return Promise.resolve(no); this.save(this.game, this.working); return this.line(() => this.run()).then(() => null) }
    // 群聊、拉群、填自称也不用等
    const talk = i.t === 'chat' || i.t === 'react' || i.t === 'group' || i.t === 'claim'
    if (talk || (this.working && !this.game.wait && i.t !== 'end' && i.t !== 'tick')) {
      // 正在判别的事、没有在等谁：他是看着上一步的样子点的
      const no = talk ? this.take(i) : 'late'
      if (!no) this.save(this.game, this.working)
      taken(no)
      return Promise.resolve(no)
    }
    return this.line(async () => {
      if (i.t === 'end') { taken(this.done() ? 'late' : null); this.finish(i.side); return null }
      const refused = this.take(i)
      taken(refused)
      if (!refused) await this.run()
      return refused
    })
  }

  /** 正在处理一个操作（多半在等 AI） */
  private working = false
  private line<T>(f: () => Promise<T>): Promise<T> {
    const p = this.queue.then(async () => {
      this.working = true
      // 做完再存一次：最后换了在等什么（开始提名、指针往前走）时没有另外存
      try { return await f() } finally { this.working = false; this.save(this.game) }
    })
    this.queue = p.catch(() => {})
    return p
  }

  // MARK: 私信

  private mail(seat: number, text: string, id?: string): Refused | null {
    const g = this.game, at = clock(g)
    if (!g.seats[seat] || !text.trim()) return 'who'
    if (id && g.mail.some((m) => m.id === id)) return null
    if (g.mail.filter((m) => m.seat === seat && m.at === at && m.from === 'me').length >= MAIL_A_PHASE) return 'many'
    g.mail.push({ ...(id ? { id } : {}), seat, from: 'me', text: text.trim().slice(0, 500), at, time: this.time() })
    this.save(g, this.working)
    void this.answerMail()
    return null
  }

  private mailing = false
  /** 一个个回。核实确实判错了的，排进 fixes，等手上的事停下来当众更正 */
  private async answerMail() {
    if (this.mailing) return
    this.mailing = true
    const g = this.game
    for (;;) {
      const seat = g.seats.findIndex((_, i) => g.mail.findLast((m) => m.seat === i)?.from === 'me')
      if (seat < 0) break
      const asked = g.mail.filter((m) => m.seat === seat).length
      const messages: AskAI['messages'] = [{ role: 'user', text: dmPrompt(g, seat) }]
      let got: Record<string, unknown> | null = null, offer: Mail['offer'], more = false
      // 听懂了他要做什么就替他做，没做成的把原因告诉 AI，让它重新回
      for (let i = 0; i < 3; i++) {
        const w = g.wait, next = await this.request('dm', dmSystem(g, seat), messages)
        // 等的时候他又发了一条：连新的一起重新回
        more = g.mail.filter((m) => m.seat === seat).length > asked
        if (more) break
        if (!next) { if (i) got = null; break }
        got = next
        const { deeds, bad } = readDeeds(got, g, seat), did: string[] = []
        for (const d of i < 2 ? deeds : []) {
          const ask = !offer && mustAsk(g, d), no = d.t === 'reply' && g.wait !== w ? 'late' : ask ? await this.refuses(d) : await this.carry(d)
          if (no) bad.push(deedFault(d, no))
          else if (ask) { offer = { id: `o${g.mail.length}`, deed: d } } else did.push(deedText(d))
        }
        if (!bad.length || i === 2) break
        messages.push({ role: 'assistant', text: JSON.stringify(got) }, { role: 'user', text: dmFix(bad, did, offer && deedText(offer.deed)) })
      }
      // 事情已经替他做了，又发来新的一条：先把这条回掉
      if (more && !offer && messages.length === 1) continue
      const text = typeof got?.reply === 'string' ? got.reply.trim().slice(0, 400) : ''
      // 上一件还没点的不用再点
      if (offer) for (const m of g.mail) if (m.seat === seat && m.offer && !m.offer.done) m.offer.done = 'no'
      g.mail.push({ seat, from: 'st', text, at: clock(g), time: this.time(), ...(text || offer ? {} : { failed: true }), ...(offer ? { offer } : {}) })
      this.save(g, this.working)
      const wrong = text && typeof got?.mistake === 'string' ? got.mistake.trim().slice(0, 300) : ''
      if (!wrong) continue
      const last = g.mail.findLastIndex((m) => m.seat === seat && m.from === 'st' && m !== g.mail.at(-1))
      g.fixes.push({ k: 'fix', seat, wrong, text: g.mail.slice(last + 1).filter((m) => m.seat === seat && m.from === 'me').map((m) => m.text).join('\n') })
      this.save(g, this.working)
      void this.line(async () => { if (this.done()) await this.amend(); else await this.run() })
    }
    this.mailing = false
  }

  /** 替他做一件事：手上的事判完了才轮到，收下了就往下走，不等判完 */
  private carry(d: Deed): Promise<Refused | null> {
    const g = this.game
    // 夜里还没到天亮前那一步就来问的：先记下，到时候第一个核对
    if (d.t === 'missed' && g.phase === 'night' && !g.lastCall) { g.early = { [d.seat]: this.woke(d.seat), ...g.early }; return Promise.resolve(null) }
    // 申请小提琴手这些不用等
    if (d.t === 'fiddle' || d.t === 'claim' || d.t === 'missed') return new Promise((done) => { void this.input(d, done) })
    return new Promise((done) => { void this.line(async () => { const no = this.take(d); done(no); if (!no) await this.run() }) })
  }
  /** 先看看行不行，不真的做 */
  private refuses(d: Deed): Promise<Refused | null> {
    return this.line(async () => {
      const kept = this.game
      this.game = structuredClone(kept)
      try { return this.take(d) } finally { this.game = kept }
    })
  }

  /** 游戏已经结束才发现判错了：说明错在哪，该改胜负的改胜负 */
  private async amend() {
    const g = this.game
    for (const e of g.fixes.splice(0)) await this.judge(e)
    this.save(g)
  }

  private note(e: Omit<Entry, 'at'> & Record<string, unknown>) { this.game.log.push({ at: clock(this.game), time: this.time(), ...e } as Entry) }

  // MARK: 收玩家的操作

  private take(i: Exclude<Input, { t: 'dm' | 'end' }>): Refused | null {
    const g = this.game, w = g.wait
    if (g.phase === 'over') return 'late'
    switch (i.t) {
      case 'claim': {
        const s = g.seats[i.seat]
        if (!s || (i.role && !roleOf(g.script, i.role))) return 'role'
        if (i.role) s.claim = i.role; else delete s.claim
        return null
      }
      case 'react': {
        const m = g.groups.find((x) => x.id === i.group && x.seats.includes(i.seat))?.messages.find((x) => x.id === i.to)
        if (!m || (i.emoji && !isEmoji(i.emoji))) return 'who'
        putReaction(m, String(i.seat), i.emoji)
        return null
      }
      case 'chat': {
        const group = g.groups.find((x) => x.id === i.group && x.seats.includes(i.seat))
        if (!group || !i.text.trim()) return 'who'
        if (i.id && group.messages.some((m) => m.id === i.id)) return null
        group.messages.push({ id: i.id ?? `${g.log.length}-${group.messages.length}`, at: this.time(), from: i.seat, text: i.text.trim().slice(0, 500) })
        return null
      }
      case 'group': {
        const seats = [...new Set([i.seat, ...i.seats])].filter((s) => g.seats[s]).sort((a, b) => a - b)
        if (!g.seats[i.seat] || seats.length < 2) return 'who'
        // 同样几个人已经有群了，不再建一个
        if (g.groups.some((x) => x.seats.join() === seats.join())) return null
        if (g.groups.filter((x) => x.by === i.seat).length >= GROUPS_EACH) return 'many'
        g.groups.push({ id: groupId(g), name: i.name.trim().slice(0, 20), seats, messages: [], by: i.seat })
        return null
      }
      case 'reply': {
        if (w?.t !== 'answer') return 'late'
        const one = w.asks.find((a) => a.seat === i.seat)
        if (!one || (w.answers[i.seat] && !one.ballot)) return 'who'
        const fault = checkReply(g, i.seat, one.ask, i.reply, lastPicks(g, i.seat, one.role))
        if (fault) return fault
        // 小提琴手：恶魔要选对立阵营的
        if (w.then.k === 'fiddler' && g.seats[i.reply.seats[0]].side === g.seats[i.seat].side) return 'side'
        w.answers[i.seat] = i.reply
        // 投票的结束前能改，结束时才记
        if (one.ballot) { w.voted = this.time(); return null }
        this.note({ k: 'reply', seat: i.seat, role: one.role, line: one.ask.line ?? '', reply: i.reply, ...(one.open ? { open: true } : {}) })
        return null
      }
      case 'confirm': {
        if (w?.t !== 'confirm' || w.seat !== i.seat) return 'late'
        // 重新写的时候，还没有答案
        const again: Event = w.then.k === 'wake' ? { k: 'wake', seat: w.then.seat, role: w.then.role } : w.then
        if (i.ok) { g.todo.unshift(w.then); g.wait = null } else g.wait = { t: 'answer', asks: [{ seat: w.seat, role: w.role, ask: w.ask }], answers: {}, then: again }
        return null
      }
      case 'ready':
        if (w?.t !== 'talk') return 'late'
        w.ready = w.ready.filter((s) => s !== i.seat).concat(i.on ? [i.seat] : [])
        return null
      case 'act': case 'consult': {
        // 有人被提名、正在发言时也能用：哥布林要在被提名以后声称
        if (g.phase !== 'day' || (w?.t !== 'talk' && w?.t !== 'noms' && w?.t !== 'speech')) return 'late'
        const plan = planOf(g, i.role)
        if (plan?.day !== (i.t === 'act' ? 'public' : 'private')) return 'who'
        // 旅行者的角色是公开的，别人装不了
        if (teamOf(g.script, i.role) === 'traveler' && g.seats[i.seat]?.role !== i.role) return 'who'
        const key = `${i.seat}|${i.role}`
        const mine = g.day.used.filter((x) => x.startsWith(`${i.seat}|`))
        if (mine.includes(key) ? onceADay(g.script, i.role) : new Set(mine).size >= ACTS_A_DAY) return 'used'
        if (mine.length >= MAIL_A_PHASE) return 'many'
        // 真有这个能力的也一样，不然看得出谁是真的
        if (i.t === 'act' && !g.seats[i.seat].seen && mine.filter((x) => planOf(g, x.slice(x.indexOf('|') + 1))?.day === 'public').length >= GHOST_ACTS) return 'ghost'
        const fault = plan.dayAsk ? checkReply(g, i.seat, plan.dayAsk, i.reply) : null
        if (fault) return fault
        g.day.used.push(key)
        this.note({ k: i.t, seat: i.seat, role: i.role, reply: i.reply })
        g.todo.push({ k: i.t, seat: i.seat, role: i.role, reply: i.reply })
        return null
      }
      case 'nominate': {
        if (w?.t !== 'noms' || g.day.ended) return 'late'
        if (!g.seats[i.from]) return 'who'
        const { noms } = rightsOf(g, i.from)
        if (!noms) return 'dead'
        // 旅行者只能流放
        if (i.to === STORYTELLER ? !canNominateStoryteller(g.script) : !g.seats[i.to] || g.seats[i.to].traveler) return 'who'
        if (g.day.noms.some((x) => x.to === i.to) || g.day.noms.filter((x) => x.from === i.from).length >= noms) return 'again'
        g.day.noms.push({ from: i.from, to: i.to })
        this.note({ k: 'nominate', from: i.from, to: i.to })
        g.wait = null
        if (watching(g, 'nominate').length) g.todo.push({ k: 'nominate', from: i.from, to: i.to })
        return null
      }
      case 'deal': {
        const offer = g.mail.find((m) => m.seat === i.seat && m.offer?.id === i.id)?.offer
        if (!offer || offer.done || openOffer(g, i.seat, clock(g)) !== offer) return 'late'
        const no = i.ok ? this.take(offer.deed) : null
        if (!no) offer.done = i.ok ? 'yes' : 'no'
        return no
      }
      case 'missed': {
        if (w?.t !== 'last' || !g.lastCall || this.time() >= w.since + LAST_GAP) return 'late'
        if (!g.seats[i.seat]) return 'who'
        if (!g.lastCall.asked.some((x) => x.seat === i.seat)) g.lastCall.asked.push({ seat: i.seat })
        return null
      }
      case 'fiddle': return this.fiddle(i.seat)
      case 'join':
        if (!canJoin(g)) return 'late'
        if (i.seat !== g.seats.length + (g.joins ?? 0)) return 'who'
        g.joins = (g.joins ?? 0) + 1
        return null
      case 'unjoin':
        // 正在给他配角色的，来不及了
        if (!g.joins || (this.admitting && g.joins === 1)) return 'late'
        if (i.seat !== g.seats.length + g.joins - 1) return 'who'
        if (!--g.joins) delete g.joins
        return null
      case 'exile': {
        if (g.day.ended || (w?.t !== 'talk' && w?.t !== 'noms')) return 'late'
        if (!g.seats[i.seat] || !g.seats[i.to]?.traveler) return 'who'
        if (!g.seats[i.to].seen) return 'alive'
        if (g.day.exiled?.includes(i.to)) return 'exiled'
        g.day.exiled = [...(g.day.exiled ?? []), i.to]
        this.note({ k: 'exile', from: i.seat, to: i.to })
        g.paused = w
        g.wait = { t: 'exile', from: i.seat, to: i.to, votes: { [i.seat]: true } }
        return null
      }
      case 'poll':
        if (w?.t !== 'poll' && w?.t !== 'exile') return 'late'
        if (!g.seats[i.seat]) return 'who'
        w.votes[i.seat] = i.ok
        return null
      case 'back':
        if (w?.t !== 'duel') return 'late'
        if (!g.seats[i.seat] || !w.seats.includes(i.to)) return 'who'
        w.votes[i.seat] = i.to
        return null
      case 'spoken':
        if (w?.t !== 'speech' || (i.seat !== w.from && i.seat !== w.to)) return 'late'
        if (!w.spoken.includes(i.seat)) w.spoken.push(i.seat)
        // 被提名的是说书人、已经死了的，不用等他
        if (w.spoken.includes(w.from) && (w.to < 0 || w.spoken.includes(w.to))) this.openVote(w)
        return null
      case 'skip':
        if (w?.t === 'answer') {
          if (w.voted) w.voted = 1
          if (w.until) w.until = 1
          for (const a of w.asks) if (!w.answers[a.seat]) {
            w.answers[a.seat] = { ...noReply, skipped: true }
            this.note({ k: 'reply', seat: a.seat, role: a.role, line: a.ask.line ?? '', reply: w.answers[a.seat], ...(a.open ? { open: true } : {}) })
          }
        } else if (w?.t === 'confirm') { g.todo.unshift(w.then); g.wait = null } else if (w?.t === 'talk') w.ready = g.seats.map((_, s) => s)
        else if (w?.t === 'speech') this.openVote(w)
        else if (w?.t === 'duel' || w?.t === 'poll' || w?.t === 'exile') w.closed = true
        else if (w?.t === 'last' && g.lastCall) { g.lastCall.closed = true; g.wait = null }
        else return 'late'
        return null
      case 'hand': {
        if (w?.t !== 'vote') return 'late'
        this.sweep()
        if (!g.seats[i.seat] || voteOrder(g.seats.length, w.to).indexOf(i.seat) < Math.floor((this.time() - VOTE_LATE - w.start) / VOTE_STEP)) return 'late'
        const { votes } = rightsOf(g, i.seat)
        if (!votes) return 'dead'
        w.hands = w.hands.filter((x) => x !== i.seat).concat(i.up ? Array.from({ length: Math.min(votes, Math.max(1, i.votes ?? votes)) }, () => i.seat) : [])
        return null
      }
      case 'tick': return null
    }
  }

  /** 他今晚被叫过几次 */
  private woke(seat: number) { return this.game.woken.filter((k) => k.startsWith(`${seat}|`)).length }

  private openVote({ from, to }: { from: number; to: number }) { this.game.wait = { t: 'vote', from, to, start: this.time() + VOTE_LEAD, hands: [], locked: 0 } }

  /** 投票过到第几个座位了：指着谁时他还能改，离开了才锁定（用户 2027-01-01 定的） */
  private sweep() {
    const w = this.game.wait
    if (w?.t === 'vote') w.locked = Math.max(w.locked, Math.min(this.game.seats.length, Math.floor((this.time() - w.start) / VOTE_STEP)))
  }

  // MARK: 往下走

  private async run() {
    const g = this.game
    for (let step = 0; step < 500 && g.phase !== 'over'; step++) {
      this.save(g)
      const w = g.wait
      if (w?.t === 'answer') {
        const same = () => ballotOf(w.asks.filter((a) => a.ballot).map((a) => ({ seat: a.seat, reply: w.answers[a.seat] }))).agreed
        if (w.until) {
          if (this.time() < w.until && !same()) return
          for (const a of w.asks) w.answers[a.seat] ??= { ...noReply, skipped: true }
        }
        if (w.asks.some((a) => !w.answers[a.seat])) return
        if (!w.until && w.voted && this.time() < w.voted + BALLOT_GAP && !same()) return
        await this.answered(w)
        continue
      }
      if (w?.t === 'confirm') return
      // 更正不打断发言和投票
      if (g.fixes.length && !g.todo.length && w?.t !== 'speech' && w?.t !== 'vote' && w?.t !== 'poll' && w?.t !== 'exile' && w?.t !== 'duel') g.todo.push(g.fixes.shift()!)
      const next = g.todo.shift()
      // 判定要花时间，提名的倒计时从判完重新算
      if (next) { await this.judge(next); if (g.wait?.t === 'noms') g.wait.since = this.time(); continue }
      if (g.phase === 'night') {
        if (!g.tonight) await this.planNight()
        else if (this.leading()) return
        else if (!this.nextAtNight()) { if (!(await this.lastStep())) return }
        continue
      }
      if (!(await this.dayStep())) return
    }
    // 投票时核实的错误，还没来得及更正就结束了
    if (this.done()) await this.amend()
    this.save(g)
  }

  /** 问的人都回答了：写了一段话的先复述给他确认，别的接着判定 */
  private async answered(w: Extract<Wait, { t: 'answer' }>) {
    const g = this.game
    const [one] = w.asks
    const r = w.answers[one.seat]
    g.wait = null
    if (w.voted) for (const a of w.asks) if (a.ballot && !w.answers[a.seat].skipped) this.note({ k: 'reply', seat: a.seat, role: a.role, line: a.ask.line ?? '', reply: w.answers[a.seat] })
    if (w.then.k === 'fiddler') { this.duel(one.seat, r); return }
    const items = [...(w.had ?? []), ...w.asks.map((a) => ({ seat: a.seat, line: a.ask.line ?? '', reply: w.answers[a.seat], ...(a.ballot ? { ballot: true as const } : {}), ...(a.secs ? { timed: true as const } : {}) }))]
    const next = [...(w.next ?? [])]
    for (let turn = next.shift(); turn; turn = next.shift()) {
      for (const text of turn.says) this.note({ k: 'op', op: { do: 'say', text, now: true } })
      if (turn.asks.length) { g.wait = { t: 'answer', asks: turn.asks, answers: {}, then: w.then, next, had: items }; return }
    }
    if (w.then.k !== 'wake' || w.asks.length > 1 || items.length > 1 || w.then.reply || w.then.seat !== one.seat) { g.todo.unshift({ k: 'answers', about: w.then, items }); return }
    const then: Event = { ...w.then, reply: r }
    if (!r.text.trim() || r.skipped) { g.todo.unshift(then); return }
    const said = await this.request('understand', understandSystem(g), [understandPrompt(g, one.seat, one.role, r)])
    const text = said && typeof said.understood === 'string' ? said.understood.trim().slice(0, 200) : ''
    // AI 没有回应就不复述了，直接照他写的判
    if (text) g.wait = { t: 'confirm', seat: one.seat, role: one.role, ask: one.ask, reply: r, understood: text, then }
    else g.todo.unshift(then)
  }

  // MARK: 小提琴手

  /** 有人申请（点按钮，或者私信里说）。每人每天一次，正在等表决的不重复问 */
  private fiddle(seat: number): Refused | null {
    const g = this.game, w = g.wait
    if (g.phase === 'over' || w?.t === 'duel' || (w?.t === 'answer' && w.then.k === 'fiddler')) return 'late'
    if (!g.seats[seat]) return 'who'
    if (g.fiddle !== undefined || w?.t === 'poll') return null
    if (g.phase === 'day' && g.day.fiddled?.includes(seat)) return 'asked'
    g.fiddle = seat
    return null
  }
  /** 问大家要不要启用，申请的人算同意 */
  private openPoll(seat: number) {
    const g = this.game
    delete g.fiddle
    g.day.fiddled = [...(g.day.fiddled ?? []), seat]
    this.note({ k: 'poll' })
    g.paused = g.wait
    g.wait = { t: 'poll', votes: { [seat]: true } }
  }
  /** 过半同意就启用，凑不够了就算没通过，回到刚才的讨论、提名。还在等的返回 false */
  private settlePoll(w: Extract<Wait, { t: 'poll' }>): boolean {
    const g = this.game, cast = Object.values(w.votes), yes = cast.filter(Boolean).length, ok = yes >= readyNeed(g)
    if (!ok && !w.closed && yes + g.seats.length - cast.length >= readyNeed(g)) return false
    g.wait = null
    this.note({ k: 'polled', yes, ok })
    if (ok) this.askDemon()
    return true
  }
  /** 启用：恶魔选一名对立阵营的玩家 */
  private askDemon() {
    const g = this.game, demon = living(g).find((i) => isDemon(g, i))
    this.note({ k: 'fiddler' })
    g.paused = null
    if (demon === undefined || !g.seats.some((s) => s.side !== g.seats[demon].side)) { this.oddDuel(); return }
    const line = '选择一名对立阵营的玩家与你对决，由全体玩家决定谁获胜' // i18n-ignore 和别的问法一样存在局里
    g.wait = { t: 'answer', asks: [{ seat: demon, role: FIDDLER, ask: { count: 1, roles: 0, fewer: false, oneEach: false, notSelf: true, aliveOnly: false, deadOnly: false, notLast: false, notUsed: false, canSkip: false, withNote: false, line } }], answers: {}, then: { k: 'fiddler' } }
  }
  /** 没有活着的恶魔（无神论者、召唤师）：程序在两个阵营里各挑一人，都是一个阵营的就随便两人。不说是谁挑的 */
  private oddDuel() {
    const g = this.game, all = g.seats.map((_, i) => i).sort((a, b) => Number(g.seats[b].seen) - Number(g.seats[a].seen))
    const one = all.find((i) => g.seats[i].side === 'evil') ?? all[0]
    const two = all.find((i) => g.seats[i].side !== g.seats[one].side) ?? all.find((i) => i !== one)!
    this.openDuel(one, two)
  }
  private duel(demon: number, r: Reply) {
    const g = this.game
    // 房主不等恶魔了：替他选一个活着的
    const foes = g.seats.map((_, i) => i).filter((i) => g.seats[i].side !== g.seats[demon].side), up = foes.filter((i) => g.seats[i].alive)
    const pick = r.skipped ? (up.length ? up : foes)[g.log.length % (up.length || foes.length)] : r.seats[0]
    this.openDuel(demon, pick)
  }
  private openDuel(a: number, b: number) {
    const g = this.game, seats: [number, number] = a < b ? [a, b] : [b, a]
    this.note({ k: 'duel', seats })
    g.wait = { t: 'duel', seats, votes: {} }
  }
  /** 票多的那个人的阵营获胜，一样多邪恶获胜 */
  private settleDuel(w: Extract<Wait, { t: 'duel' }>) {
    const g = this.game
    const voters = w.seats.map((s) => g.seats.map((_, i) => i).filter((i) => w.votes[i] === s)) as [number[], number[]]
    const [a, b] = voters.map((l) => l.length)
    this.note({ k: 'duelled', seats: w.seats, voters })
    this.finish(a === b ? 'evil' : g.seats[w.seats[a > b ? 0 : 1]].side)
  }

  // MARK: 旅行者

  /** 过半（正好一半也算）就流放，凑不够了就算没通过。还在等的返回 false */
  private settleExile(w: Extract<Wait, { t: 'exile' }>): boolean {
    const g = this.game, cast = Object.values(w.votes), voters = g.seats.map((_, i) => i).filter((i) => w.votes[i]), needs = exileNeed(g), ok = voters.length >= needs
    if (!ok && !w.closed && voters.length + g.seats.length - cast.length >= needs) return false
    g.wait = null
    const lived = ok && protects(g, w.to).length > 0
    this.note({ k: 'exiled', from: w.from, to: w.to, voters, need: needs, ok, ...(lived ? { lived: true } : {}) })
    // 流放不受别人的能力影响，不用问 AI。流放而死的没有死人票
    if (ok && !lived) { apply(g, [{ do: 'die', seat: w.to }]); g.seats[w.to].ghost = false }
    return true
  }

  /** 正在给中途加入的人配角色 */
  private admitting = false
  /** 中途加入的人：由 AI 给旅行者角色和阵营，讨论、提名间隙才发 */
  private async admit() {
    const g = this.game, seat = g.seats.length
    const left = (g.script.travelers ?? []).filter((c) => !g.seats.some((s) => s.role === c.name))
    if (!left.length) { delete g.joins; return }
    this.admitting = true
    const offer = left.map((c) => ({ c, at: Math.random() })).sort((a, b) => a.at - b.at).slice(0, 3).map((x) => x.c.name)
    const event: Event = { k: 'join', seat, offer }, asking = this.time()
    const make = (role: string, side: Side, plan: RolePlan): Game => ({ ...g, plans: [...g.plans.filter((p) => p.role !== role), plan], seats: [...g.seats, { card: role, role, side, alive: true, seen: true, ghost: true, marks: [], gains: [], traveler: true }] })
    type Pick = { role: string; side: Side; plan: RolePlan; ops: Op[]; why: string }
    const got = await this.settle<Pick | null>('judge', event, (reply) => {
      const r = isObj(reply) ? reply : {}, name = String(r.role ?? '').trim(), c = left.find((x) => x.name === name)
      const side = r.side === 'good' || r.side === 'evil' ? r.side : null
      const bad = [...(c ? [] : [`能给的旅行者里没有“${name}”`]), ...(side ? [] : ['side 要写 good 或 evil']), ...(side === 'evil' && atheist(g) ? [`${atheist(g)}在场，没有邪恶玩家，只能给善良`] : [])] // i18n-ignore 问 AI 的
      if (!c || !side || bad.length) return { value: null, broken: true, problems: bad }
      const [plan] = readPlans({ roles: [r] }, g.script, [guessPlan(c)]), then = make(name, side, plan)
      const read = readOps({ ...r, ops: Array.isArray(r.ops) ? r.ops : [] }, then, seat, name)
      return { value: { role: name, side, plan, ops: read.ops, why: read.why }, broken: false, problems: [...read.bad, ...review(then, event, read.ops)] }
    })
    const first = left.find((c) => c.name === offer[0])!
    const ms = this.time() - asking
    const pick: Pick = got?.value ?? { role: first.name, side: 'good', plan: guessPlan(first), ops: [], why: '' }
    this.admitting = false
    const { plans, seats } = make(pick.role, pick.side, pick.plan)
    Object.assign(g, { plans, seats, dusk: [...g.dusk, true], fresh: [...(g.fresh ?? []), rowKey(seat, pick.role)] })
    if (g.joins && !--g.joins) delete g.joins
    this.note({ k: 'join', seat, role: pick.role, ability: roleOf(g.script, pick.role)?.ability ?? '', side: pick.side })
    g.rulings.push({ at: clock(g), event, why: pick.why, ops: pick.ops, asked: got?.asked ?? [], ms, ...(got ? {} : { failed: true }) })
    // 邪恶的旅行者知道恶魔是谁，不知道爪牙；恶魔不知道他
    const demons = g.seats.map((_, i) => i).filter((i) => isDemon(g, i))
    if (pick.side === 'evil') this.note({ k: 'op', op: { do: 'tell', seat, text: demons.length ? `恶魔是 ${demons.map((i) => `${i + 1}号`).join('、')}` : '没有恶魔在场', info: false, fake: false } }) // i18n-ignore 和 AI 写的话一样存在局里
    await this.perform(pick.ops, event)
    if (g.wait?.t === 'noms') g.wait.since = this.time()
  }

  private nightfall(n: number) {
    const g = this.game
    expire(g, 'dusk')
    Object.assign(g, { phase: 'night', n, woken: [], cursor: [-1, -9], tonight: null, declined: [], dusk: g.seats.map((s) => s.seen), diedTonight: [], wait: null })
    delete g.lastCall
    delete g.early
    this.note({ k: 'phase' })
  }

  /** 入夜先想好今晚叫谁、按什么顺序、怎么问。想的时候还没有人行动，后面有变化再改 */
  private async planNight() {
    const g = this.game, list = slots(g)
    if (!list.length) { g.tonight = []; return }
    const event: Event = { k: 'night' }, asking = this.time()
    const got = await this.settle('night', event, (reply) => {
      const { wakes, bad } = readWakes(isObj(reply) ? reply.wakes : null, g)
      return { value: wakes, broken: !wakes.length, problems: [...bad, ...reviewNight(g, list, wakes)] }
    })
    // 按它写的先后叫
    const plan = got ? got.value.flatMap((w): Planned[] => arrange(g, [], [w])) : usualNight(g)
    g.tonight = plan
    g.declined = list.map((s) => rowKey(s.seat, s.role)).filter((k) => !plan.some((r) => rowKey(r.seat, r.role) === k))
    g.rulings.push({ at: clock(g), event, why: '', ops: [], asked: got?.asked ?? [], ms: this.time() - asking, ...(got ? { wakes: got.value } : { failed: true }) })
  }

  /** 今晚是几点开始的 */
  private nightStart() { return this.game.log.findLast((e) => e.k === 'phase')?.time ?? 0 }
  private players() { return this.game.seats.filter((s) => !s.traveler).length }

  /** 入夜先留一会儿再叫第一个人。首夜不用，第一件事就是互认 */
  private leading(): boolean {
    const g = this.game, w = g.wait, until = this.nightStart() + NIGHT_LEAD
    if (w?.t === 'rest') return !!w.lead && this.time() < w.until
    if (g.n === 1 || g.woken.length || g.lastCall || this.players() < INFO_FROM || this.time() >= until) return false
    g.wait = { t: 'rest', until, lead: true }
    return true
  }
  /** 今晚最早什么时候能天亮：每晚至少多久、最后一个人行动完再留一会儿 */
  private restUntil(): number {
    const g = this.game, start = this.nightStart(), least = nightLeast(this.players(), g.n)
    return Math.max(this.time() + NIGHT_TAIL + Math.floor(Math.random() * TAIL_MORE), start + least)
  }

  /** 叫今晚的下一个，没有了返回 false */
  private nextAtNight(): boolean {
    const g = this.game, left = g.tonight ?? []
    const row = left.shift()
    if (!row) return false
    if (g.wait?.t === 'rest') g.wait = null
    const called = (r: Planned) => {
      g.woken.push(rowKey(r.seat, r.role))
      // 说书人可以不照顺序叫，指针只往后走
      if (r.order > g.cursor[0] || (r.order === g.cursor[0] && r.seat > g.cursor[1])) g.cursor = [r.order, r.seat]
    }
    called(row)
    if (isInfoRow(row)) { g.todo.push({ k: 'info', draft: this.infoDraft() }); return true }
    if (justLearns(g, row)) {
      const items = [{ seat: row.seat, role: row.role }]
      while (left[0] && !isInfoRow(left[0]) && justLearns(g, left[0])) { const next = left.shift()!; called(next); items.push({ seat: next.seat, role: next.role }) }
      if (items.length > 1) { g.todo.push({ k: 'learn', items }); return true }
    }
    const event: Event = { k: 'wake', seat: row.seat, role: row.role }
    if (row.seat >= 0 && row.do !== 'judge') g.wait = { t: 'answer', asks: [{ seat: row.seat, role: row.role, ask: { ...row.do, line: row.do.line || abilityNow(g, row.seat, row.role) } }], answers: {}, then: event }
    else g.todo.push(event)
    return true
  }

  /** 没有要叫的了：先等到今晚的时间够了，再问大家有没有漏叫的，一个个核对，时间到了再天亮。还在等的返回 false */
  private async lastStep(): Promise<boolean> {
    const g = this.game, w = g.wait
    if (!g.lastCall) {
      if (w?.t !== 'rest' || w.lead) { g.wait = { t: 'rest', until: this.restUntil() }; return false }
      if (this.time() < restEnds(g, w)) return false
    }
    // 问过以后已经叫到他的，不用核对
    const call: NonNullable<Game['lastCall']> = (g.lastCall ??= { asked: Object.entries(g.early ?? {}).filter(([seat, n]) => this.woke(Number(seat)) === n).map(([seat]) => ({ seat: Number(seat) })) })
    delete g.early
    const one = call.asked.find((x) => !x.done)
    if (one) { one.done = true; await this.judge({ k: 'missed', seat: one.seat }); return true }
    if (!call.closed) {
      // 补叫过人的，局面可能变了，重新问一遍
      if (w?.t !== 'last') { g.wait = { t: 'last', since: this.time() }; return false }
      if (this.time() < w.since + LAST_GAP) return false
      call.closed = true
      g.wait = null
    }
    await this.dawn()
    return true
  }

  /** 爪牙和恶魔互认，按一般规则写好，有例外的由 AI 改 */
  private infoDraft(): { seat: number; text: string }[] {
    const g = this.game
    const seats = g.seats.map((_, i) => i)
    const demons = seats.filter((i) => isDemon(g, i))
    const minions = seats.filter((i) => teamOf(g.script, g.seats[i].role) === 'minion' && g.seats[i].side === 'evil')
    const nos = (l: number[]) => l.map((i) => `${i + 1}号`).join('、') || '没有' // i18n-ignore 写给 AI 的草稿，发给玩家前由 AI 定稿
    return [
      ...minions.filter((i) => !deceived(g.seats[i])).map((seat) => ({ seat, text: `${demons.length ? `恶魔是 ${nos(demons)}` : '没有恶魔在场'}${minions.length > 1 ? `\n其他爪牙：${nos(minions.filter((m) => m !== seat))}` : ''}` })), // i18n-ignore 同上
      ...demons.filter((i) => !deceived(g.seats[i])).map((seat) => ({ seat, text: `你的爪牙：${nos(minions)}\n不在场的角色：${g.bluffs.join('、')}` })), // i18n-ignore 同上
    ]
  }

  private async dawn() {
    const g = this.game
    if ((doomed(g).length || watching(g, 'dawn').length) && !this.judged('dawn')) { await this.judge({ k: 'dawn' }); if (this.done() || g.wait) return }
    this.publish()
    expire(g, 'dawn')
    Object.assign(g, { phase: 'day', diedToday: [], fresh: [], day: blankDay(), wait: { t: 'talk', ready: [] } })
    this.note({ k: 'phase' })
    const { dead, back } = this.changes()
    this.note({ k: 'dawn', dead, back })
    for (const x of g.held.splice(0)) if (x.sorry || !onlyDeaths(x.text, dead, back)) this.note(x.sorry ? { k: 'sorry', text: x.text } : { k: 'op', op: { do: 'say', text: x.text } })
    // 只有首个白天能用的，天亮就告诉他：提名只等 15 秒，那时再说来不及
    for (const { seat, role } of lastChance(g)) this.note({ k: 'op', op: { do: 'tell', seat, text: `${role}的能力只能在今天使用`, info: false, fake: false } }) // i18n-ignore 和 AI 写的话一样存在局里
    this.askHeld()
  }
  /** 天亮后一个个来，前一个答完、判完再问下一个 */
  private askHeld(): boolean {
    const g = this.game
    const one = g.heldAsks.shift()
    if (!one) return false
    g.paused ??= g.wait
    g.wait = { t: 'answer', asks: [{ seat: one.seat, role: one.role, ask: one.ask, open: true }], answers: {}, then: one.then }
    return true
  }
  /** 夜里死的、复活的，这时候大家才知道。假死的（僵怖）seen 是 AI 定的，不动 */
  private publish() {
    const g = this.game
    const back = new Set(g.log.flatMap((x) => (x.at === clock(g) && x.k === 'op' && x.op.do === 'revive' ? [x.op.seat] : [])))
    g.seats.forEach((s, i) => { if (g.diedTonight.includes(i)) s.seen = false; else if (back.has(i) && s.alive) s.seen = true })
  }
  private changes() {
    const g = this.game
    const all = g.seats.map((_, i) => i)
    return { dead: all.filter((i) => g.dusk[i] && !g.seats[i].seen), back: all.filter((i) => !g.dusk[i] && g.seats[i].seen) }
  }

  /** 白天往下走一步，要等人就返回 false */
  private async dayStep(): Promise<boolean> {
    const g = this.game
    if (!g.wait && !g.day.ended && this.askHeld()) return true
    // 追问的人答完了，回到刚才的讨论、提名
    if (!g.wait && g.paused && !g.day.ended) g.wait = g.paused.t === 'noms' ? { t: 'noms', since: this.time() } : g.paused
    // 表决时 paused 记着表决完回到哪
    if (g.wait?.t !== 'poll' && g.wait?.t !== 'exile') g.paused = null
    if (g.fiddle !== undefined && !g.day.ended && (g.wait?.t === 'talk' || g.wait?.t === 'noms')) { this.openPoll(g.fiddle); return true }
    if (g.joins && !g.day.ended && (g.wait?.t === 'talk' || g.wait?.t === 'noms')) { await this.admit(); return true }
    const w = g.wait
    if (w?.t === 'talk') {
      if (w.ready.length < readyNeed(g)) return false
      g.wait = { t: 'noms', since: this.time() }
      return false
    }
    if (g.day.ended) { await this.dusk(); return true }
    if (w?.t === 'noms') {
      if (this.time() - w.since < NOMS_GAP) return false
      g.day.ended = true
      g.wait = null
      return true
    }
    if (w?.t === 'speech') return false
    if (w?.t === 'poll') return this.settlePoll(w)
    if (w?.t === 'exile') return this.settleExile(w)
    if (w?.t === 'duel') {
      if (!w.closed && g.seats.some((_, i) => w.votes[i] === undefined)) return false
      this.settleDuel(w)
      return true
    }
    if (w?.t === 'vote') {
      this.sweep()
      // 最后一个人也要停一下，看得到自己那票算没算
      if (this.time() < w.start + VOTE_STEP * g.seats.length + VOTE_TAIL) return false
      await this.count(w)
      if (!g.wait && !this.done() && !g.day.ended) g.wait = { t: 'noms', since: this.time() }
      return true
    }
    // 刚提名、能力判完了：发言，再投票。提名的人当场死了也照样投
    const last = g.day.noms.at(-1)
    if (last && !last.skip && !g.log.some((e) => e.at === clock(g) && e.k === 'vote' && e.to === last.to)) { g.wait = { t: 'speech', from: last.from, to: last.to, spoken: [] }; return false }
    g.wait = { t: 'noms', since: this.time() }
    return false
  }

  private async count(w: Extract<Wait, { t: 'vote' }>) {
    const g = this.game
    const voters = voteOrder(g.seats.length, w.to).filter((i) => w.hands.includes(i))
    const ghosts = voters.filter((i) => !rightsOf(g, i).free)
    for (const i of ghosts) g.seats[i].ghost = false
    const vote = { from: w.from, to: w.to, voters, count: w.hands.length, need: need(g) }, secret = secretVote(g)
    g.wait = null
    if (watching(g, 'vote').length) {
      const ops = await this.judge({ k: 'vote', ...vote })
      const fixed = ops.findLast((x) => x.do === 'votes')
      if (fixed?.do === 'votes') vote.count = fixed.count
      if (this.done()) return
    }
    this.note({ k: 'vote', ...vote, ghosts, ...(secret ? { secret: true } : {}) })
    const d = g.day
    if (d.ended || vote.count < vote.need || vote.count < 1) return
    // 票数更高的换上去；一样高的，两个人都不处决
    if (vote.count > d.top) { d.top = vote.count; d.block = { seat: w.to, by: w.from, votes: vote.count } } else if (vote.count === d.top) d.block = null
  }

  /** 白天结束：处决，再入夜 */
  private async dusk() {
    const g = this.game
    // 每一步做完会回到 run，靠记录知道做到哪了
    const today = (k: Event['k']) => this.judged(k)
    const settled = g.log.some((e) => e.at === clock(g) && e.k === 'executed')
    if (!settled) {
      const b = g.day.block
      if (g.day.executed === null && b) {
        // 处决会牵出很多能力（圣徒、弄臣、猩红女郎、说书人放的标记），每次都先让 AI 想过再执行
        const event: Event = { k: 'execute', seat: b.seat, by: b.by }
        if (!today('execute')) { await this.judge(event); return }
        // 问过两次都没有写处决：票数够了就得处决，照规则来
        await this.perform(fallback(g, event).ops, event)
        if (this.done()) return
      }
      this.note({ k: 'executed', seat: g.day.executed, ...(g.day.lived ? { lived: true } : {}) })
      return
    }
    if (watching(g, 'dusk').length && !today('dusk')) { await this.judge({ k: 'dusk', executed: g.day.executed, ...(g.day.lived ? { lived: true } : {}) }); return }
    this.nightfall(g.n + 1)
  }

  // MARK: 判定

  /** 今晚（今天）已经判过这种事了 */
  private judged(k: Event['k']) { return this.game.rulings.some((r) => r.at === clock(this.game) && r.event.k === k) }

  private done() { return this.game.phase === 'over' }

  private async request(kind: AskAI['kind'], system: string, messages: AskAI['messages'] | string[], event?: Event): Promise<Record<string, unknown> | null> {
    for (let i = 0; i < 2; i++) {
      try {
        const reply = aiExtractJSON(await this.ai({ kind, system, messages: messages.map((m) => (typeof m === 'string' ? { role: 'user' as const, text: m } : m)), game: this.game, event }))
        if (isObj(reply)) return reply
      } catch { /* 断网、超时：再试一次，还不行就按默认办 */ }
    }
    return null
  }

  /** 问 AI 怎么定。说不通的地方反问它，第二次还这么写就照它的 */
  private async settle<T>(kind: 'judge' | 'night', event: Event, read: (reply: unknown) => { value: T; broken: boolean; problems: string[] }): Promise<{ value: T; asked: string[] } | null> {
    const g = this.game, system = judgeSystem(g)
    const messages: AskAI['messages'] = [{ role: 'user', text: eventPrompt(g, event) }]
    let best: { value: T } | null = null
    const asked: string[] = []
    for (let i = 0; i < 3; i++) {
      let text = ''
      try { text = await this.ai({ kind, system, messages: [...messages], game: g, event }) } catch { continue }
      const { value, broken, problems } = read(aiExtractJSON(text))
      // 已经问过一次的，第二次照它的办（读不懂的动作丢掉）；第二次整个读不懂就用第一次的
      if (best) { if (!broken) best = { value }; break }
      if (!broken) best = { value }
      if (!problems.length) break
      asked.push(...problems)
      messages.push({ role: 'assistant', text }, { role: 'user', text: fixPrompt(problems) })
    }
    return best && { ...best, asked }
  }

  /** 交给 AI 判定一件事，核对过再执行。返回执行了的动作 */
  private async judge(event: Event): Promise<Op[]> {
    const g = this.game
    const act = event.k === 'answers' ? event.about : event
    const by = act.k === 'wake' || act.k === 'act' || act.k === 'consult' ? act.seat : -1
    const role = act.k === 'wake' || act.k === 'act' || act.k === 'consult' ? act.role : ''
    const night = g.phase === 'night', asking = this.time()
    const got = await this.settle<Read & { wakes: Wake[] }>('judge', event, (reply) => {
      const r = readOps(reply, g, by, role), w = night && isObj(reply) ? readWakes(reply.wakes, g) : { wakes: [], bad: [] }
      const value = { ...r, wakes: w.wakes }
      return { value, broken: r.bad.length > 0 && !r.ops.length, problems: [...r.bad, ...w.bad, ...review(g, event, r.ops), ...(event.k === 'missed' ? reviewMissed(g, event.seat, r.ops, w.wakes) : []), ...(night ? reviewRest(g, r.ops, arrange(g, g.tonight ?? [], w.wakes)) : [])] }
    })
    const best = got?.value
    const plan = best ? { ops: best.ops, failed: -2 } : fallback(g, event)
    g.rulings.push({ at: clock(g), event, why: best?.why ?? '', ...(best?.wakes.length ? { wakes: best.wakes } : {}), ops: plan.ops, asked: got?.asked ?? [], ms: this.time() - asking, ...(best ? {} : { failed: true }) })
    if (!best && event.k === 'learn') for (const x of event.items) this.note({ k: 'failed', seat: x.seat })
    if (!best && plan.failed >= 0) {
      this.note({ k: 'failed', seat: plan.failed })
      // 没判成的不算用过，可以再来一次
      if (event.k === 'act' || event.k === 'consult') {
        const last = g.day.used.lastIndexOf(`${event.seat}|${event.role}`)
        g.day.used = g.day.used.filter((_, i) => i !== last)
      }
    }
    const depth = (e: Event): number => (e.k === 'answers' ? 1 + depth(e.about) : 0)
    await this.perform(depth(event) >= MAX_FOLLOW ? plan.ops.filter((x) => x.do !== 'ask') : plan.ops, event)
    // 今晚后面该叫谁跟着改；没有判成的照处理方式来
    if (night && g.phase === 'night') g.tonight = best ? arrange(g, g.tonight ?? [], best.wakes) : usualNight(g)
    return plan.ops
  }

  private async perform(ops: readonly Op[], event?: Event) {
    const g = this.game, ill = illNow(g)
    const asks: Asked[] = [], next: Turn[] = []
    let win: Extract<Op, { do: 'win' }> | undefined
    const about = event?.k === 'answers' ? event.about : event, fixing = about?.k === 'fix' || about?.k === 'missed'
    if (this.done()) return this.afterwards(ops)
    for (const x of ops) {
      // 夜里没有处决，一天也只有一次：多出来的只当死亡
      const op: Op = x.do === 'execute' && (g.phase !== 'day' || g.day.executed !== null) ? { do: 'die', seat: x.seat } : x
      if (x.do === 'execute' && !x.dies && op !== x) continue
      if (op.do === 'win') { win = op; continue }
      if (op.do === 'ask') {
        const act = event?.k === 'answers' ? event.about : event
        // 不知道自己其实是谁的，写他以为的那个
        const s = g.seats[op.seat], own = deceived(s) ? s.card : s.role
        const role = act && 'role' in act ? act.role : act?.k === 'learn' ? act.items.find((q) => q.seat === op.seat)?.role ?? own : own
        if (op.open && g.phase === 'night' && event) g.heldAsks.push({ seat: op.seat, role, ask: op.ask, then: event })
        else if (!(next.at(-1)?.asks ?? asks).some((a) => a.seat === op.seat)) (next.at(-1)?.asks ?? asks).push({ seat: op.seat, role, ask: op.ask, ...(op.open ? { open: true } : {}), ...(op.ballot ? { ballot: true } : {}), ...(op.secs ? { secs: op.secs } : {}) })
        continue
      }
      if (op.do === 'noVote') { const last = g.day.noms.at(-1); if (last && g.phase === 'day') last.skip = true; continue }
      // 今晚已经公布过、排好天亮公布的，不再说一遍
      if (op.do === 'say' && g.phase === 'night' && !fixing && saidTonight(g, op.text)) continue
      // 公布、问人、再公布：后面的等前一个人答完（哈迪寂亚）
      if (op.do === 'say' && op.now && !fixing && asks.length) { const last = next.at(-1); if (last && !last.asks.length) last.says.push(op.text); else next.push({ says: [op.text], asks: [] }); continue }
      if (op.do === 'say' && g.phase === 'night' && (fixing || !op.now)) { g.held.push({ text: op.text, ...(fixing ? { sorry: true } : {}) }); continue }
      if (op.do === 'say' && fixing) { this.note({ k: 'sorry', text: op.text }); continue }
      if (op.do === 'endNoms' || op.do === 'execute') { g.day.ended = true; if (g.wait?.t === 'noms' || g.wait?.t === 'talk' || g.wait?.t === 'speech') g.wait = null }
      if (op.do === 'execute') { g.day.executed = op.seat; if (!op.dies) g.day.lived = true }
      const dead = 'seat' in op && op.seat !== undefined && !g.seats[op.seat]?.alive
      if ((op.do === 'die' && dead) || (op.do === 'revive' && !dead)) continue
      apply(g, [op])
      this.note({ k: 'op', op })
    }
    if (event?.k === 'execute' && event.seat < 0 && win) this.note({ k: 'executed', seat: STORYTELLER })
    if (win) return this.finish(win.side, win.seats)
    const secs = Math.max(0, ...asks.map((a) => a.secs ?? 0))
    // 炸弹炸完已经分出胜负的，不用再投
    if (asks.length && event && !(secs && standing(g))) {
      // 白天追问时，讨论、提名和发言先停下，答完再接着
      if (g.wait?.t === 'talk' || g.wait?.t === 'noms' || g.wait?.t === 'speech') g.paused = g.wait
      g.wait = { t: 'answer', asks, answers: {}, then: event, ...(secs ? { until: this.time() + secs * 1000 } : {}), ...(next.length ? { next } : {}) }
      return
    }
    await this.checkWin(ill)
  }

  /** 结束以后的更正：只有说明和胜负还能改 */
  private afterwards(ops: readonly Op[]) {
    const g = this.game
    for (const op of ops) {
      if (op.do === 'say') this.note({ k: 'sorry', text: op.text })
      if (op.do === 'win' && g.over && op.side !== g.over.side) g.over = { side: op.side, seats: op.seats ?? g.seats.flatMap((s, i) => (s.side === op.side ? [i] : [])) }
    }
  }

  /** 每次有变化后看是不是分出胜负了。真的要结束时让 AI 再想一遍，免得漏了猩红女郎这类 */
  private async checkWin(ill = illNow(this.game)) {
    const g = this.game
    const side = standing(g)
    if (!side || this.done()) return
    if (g.rulings.at(-1)?.event.k === 'win') return
    // 说还没结束的就接着打，下次有变化再问
    await this.judge({ k: 'win', side, ...(ill.length ? { ill } : {}) })
  }

  private finish(side: Side, seats?: number[]) {
    const g = this.game
    if (this.done()) return
    if (g.phase === 'night') { this.publish(); const { dead, back } = this.changes(); if (dead.length || back.length) this.note({ k: 'dawn', dead, back }) }
    const won = seats?.length ? seats : g.seats.map((_, i) => i).filter((i) => g.seats[i].side === side)
    g.over = { side, seats: won }
    this.note({ k: 'over', side, seats: won })
    Object.assign(g, { phase: 'over', wait: null, todo: [] })
    this.save(g)
  }
}
