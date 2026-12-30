// 试玩局：1 名真人加 6 名 AI 玩家，整局在这个页面里跑（联机时在服务器上跑，用的是同一个 Table）
import { create } from 'zustand'
import { tickAt, Table, VOTE_LEAD, type AI, type Input, type Refused } from '../engine'
import { aiExtractJSON } from '../../ai/json'
import { isObj } from '../ops'
import { dealGame } from '../setup'
import { readyNeed } from '../table'
import { noReply, type Game, type RolePlan, type Script } from '../types'
import { openLog } from '../view'
import type { Line } from '../ui/Feed'
import { backup, backupOld } from './cloud'
import { ask, usage } from './claude'
import { botReply, endPrompt, groupPrompt, ME, NAMES, nomsPrompt, readEnd, readLine, readNoms, readVote, talkPrompt, votePrompt, type DayPlan, type Nom, type Said } from './players'
import { contextFromSave } from '../../ai/context'
import { recapSystem, recapUser } from '../../ai/prompts'
import { recapFrom } from '../../ai/recapData'
import { groupLines } from '../../game/groupChat'
import type { TranscriptLine } from '../../game/transcript'
import { mvpWinners } from '../../net/mvpVotes'
import type { EndedInfo } from '../../net/protocol'
import { saveOf } from '../record'
import { phaseOf } from '../ui/room'

const KEY = 'aist-trial-2'
/** 结束以后评的：每个座位投给谁、赞还是踩，AI 玩家投完了没有，AI 复盘 */
interface End { mvp: Record<number, number>; rate: Record<number, boolean>; voted: boolean; recap: unknown }
const blankEnd: End = { mvp: {}, rate: {}, voted: false, recap: null }
interface Saved { id: string; game: Game; lines: Line[]; plan: DayPlan; verdict: typeof verdict; used: typeof usage; end?: End }
interface State {
  id: string; game: Game | null; lines: Line[]; dealing: string; talking: boolean; thinking: string; version: number; end: End
  /** 正在生成复盘：从什么时候开始的，没在生成是 0 */
  recap: { since: number; error: string }
}
const idle = { dealing: '', talking: false, thinking: '', recap: { since: 0, error: '' } }
export const useTrial = create<State>(() => ({ id: '', game: null, lines: [], version: 0, end: blankEnd, ...idle }))
const get = useTrial.getState, set = useTrial.setState
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** 念一句话要多久 */
const reading = (s: string) => Math.min(4200, 900 + s.length * 55)

/** 要用好一点的模型：除了复述玩家写的话，说书人的每一步都是 */
const hard = (q: Parameters<AI>[0]) => q.kind !== 'understand'
/** 说书人问 Claude：提示词和联机时一样 */
const storyteller: AI = (q) => {
  const fake = (window as unknown as { fakeStoryteller?: AI }).fakeStoryteller
  if (fake) return fake(q)
  const [first, ...rest] = q.messages
  return ask([{ role: 'user', content: `${q.system}\n\n————\n\n${first.text}` }, ...rest.map((m) => ({ role: m.role, content: m.text }))], { modelTier: hard(q) ? 'complex' : 'default' })
}

let table: Table | null = null
let plan: DayPlan = { noms: [], tonight: {} }
/** 这次提名谁会举手 */
let verdict: { key: string; votes: number[] } | null = null
let run = 0

let stored = ''
const save = () => {
  const { id, game, lines, end } = get()
  set((s) => ({ version: s.version + 1 }))
  if (!game) return
  const all = { id, game, lines, plan, verdict, used: usage, end } satisfies Saved
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* 存不了就算了，刷新会重新开始 */ }
  // 换了白天黑夜、在等的事变了、又聊了几句、结束后有更正、投完了 MVP，才往数据库存：卡住的时候也看得到停在哪
  const at = `${id}|${game.phase}${game.n}|${game.wait?.t ?? ''}|${Math.floor(lines.length / 6)}|${game.over ? `${game.log.length}|${end.voted}` : ''}`
  if (at !== stored) { stored = at; backup(all) }
}
export function loadTrial(): boolean {
  backupOld([KEY, 'aist-trial'])
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    if (!s?.game) return false
    plan = s.plan
    verdict = s.verdict
    Object.assign(usage, s.used)
    // 上一版存下的没有夜里的安排，接着玩时由 AI 重新排
    begin(s.id, Object.assign({ cursor: [-1, -9], tonight: null, declined: [] }, s.game), s.lines, s.end)
    return true
  } catch { return false }
}
export function endTrial() {
  const { id, game, lines, end } = get()
  const all = game && { id, game, lines, plan, verdict, used: usage, end } satisfies Saved
  if (all) backup(all)
  run++
  chat?.abort()
  chat = null
  stopRecap()
  table = null
  try { localStorage.removeItem(KEY) } catch { /* 同上 */ }
  set({ id: '', game: null, lines: [], end: blankEnd, ...idle })
}

/** 配板、发牌、安排干扰项和恶魔伪装，再开始第一夜 */
export async function startTrial(script: Script, plans: RolePlan[]) {
  const mine = ++run
  Object.assign(usage, { calls: 0, ms: 0 })
  plan = { noms: [], tonight: {} }
  set({ dealing: '正在配板' })
  const game = await dealGame((q) => { if (q.kind === 'deal') set({ dealing: '正在发牌' }); return storyteller(q) }, script, plans, NAMES.length)
  if (mine !== run) return
  begin(String(Date.now()), game, [])
}

function begin(id: string, game: Game, lines: Line[], end = blankEnd) {
  const mine = ++run
  set({ id, game, lines, end, ...idle })
  const t = new Table(game, storyteller, { save: () => { if (mine === run) { save(); queueMicrotask(() => { if (mine === run) follow() }) } } })
  table = t
  done.clear()
  void t.start().then(() => { if (mine === run) { save(); follow() } })
  const clock = setInterval(() => {
    if (mine !== run) { clearInterval(clock); return }
    const at = tickAt(game)
    if (at !== null && Date.now() >= at) void put({ t: 'tick' })
  }, 200)
}

const put = async (i: Input): Promise<Refused | null> => {
  const mine = run
  const r = await table?.input(i) ?? null
  if (mine === run) { save(); follow() }
  return r
}

const say = (from: number, text: string) => {
  const { game, lines } = get()
  if (!game || !text) return
  set({ lines: [...lines, { id: `${lines.length}-${from}`, from, text, after: openLog(game).length }] })
  save()
}

/** 这一步已经安排过了，不再安排第二次 */
const done = new Set<string>()
const once = (key: string, f: () => Promise<void> | void) => {
  if (done.has(key)) return
  done.add(key)
  const mine = run
  void (async () => { try { await f() } catch { if (mine === run) done.delete(key) } })()
}
const live = (mine: number) => mine === run

/** 每次局面有变化看一遍：该哪个 AI 玩家动了 */
function follow() {
  const { game: g } = get()
  const w = g?.wait
  const mine = run
  if (!g || g.phase === 'over') { if (g) { stopTalk(); if (!get().end.voted) once('end', () => finalVotes(g, mine)) } return }
  const day = `${g.phase}${g.n}`
  if (w?.t !== 'talk') stopTalk()
  if (!w) return
  if (w.t === 'answer') {
    for (const a of w.asks) {
      if (a.seat === ME || w.answers[a.seat]) continue
      once(`${day}|answer|${a.seat}|${a.role}|${g.log.length}`, async () => {
        await wait(500)
        const foes = g.seats.map((_, i) => i).filter((i) => g.seats[i].side !== g.seats[a.seat].side)
        if (live(mine)) await put({ t: 'reply', seat: a.seat, reply: w.then.k === 'fiddler' ? { ...noReply, seats: [foes[Math.floor(Math.random() * foes.length)]] } : botReply(g, a.seat, a.ask, a.role, plan.tonight[a.seat]) })
      })
    }
  } else if (w.t === 'confirm') {
    if (w.seat !== ME) once(`${day}|confirm|${w.seat}|${g.log.length}`, () => put({ t: 'confirm', seat: w.seat, ok: true }).then(() => {}))
  } else if (w.t === 'talk') {
    // 有人公开发动了能力，接着说
    once(`${day}|talk|${g.day.used.length}`, async () => { if (!g.day.used.length) { plan = { noms: [], tonight: {} }; planned = -1; eager.clear() } await wait(900); if (live(mine) && !chat && !get().thinking) await talk(false) })
    void agree(mine)
  } else if (w.t === 'noms') {
    once(`${day}|noms|${g.day.noms.length}|${w.since}`, async () => {
      await wait(g.day.noms.length ? 4000 : 5000)
      const next = plan.noms.find((x) => g.seats[x.from].alive && !g.day.noms.some((y) => y.from === x.from || y.to === x.to))
      if (live(mine) && g.wait === w && next) await put({ t: 'nominate', from: next.from, to: next.to })
    })
  } else if (w.t === 'speech') void speak(g, w, mine)
  else if (w.t === 'poll') once(`${day}|poll|${g.log.length}`, async () => {
    for (let i = 0; i < g.seats.length; i++) if (i !== ME && live(mine) && g.wait === w && w.votes[i] === undefined) { await wait(700); await put({ t: 'poll', seat: i, ok: Math.random() < 0.85 }) }
  })
  else if (w.t === 'duel') once(`${day}|duel`, async () => {
    for (let i = 0; i < g.seats.length; i++) if (i !== ME) {
      await wait(600)
      // 邪恶的都选自己人，善良的多数猜得对
      const own = w.seats.find((s) => g.seats[s].side === g.seats[i].side)!
      if (live(mine)) await put({ t: 'back', seat: i, to: g.seats[i].side === 'evil' || Math.random() < 0.6 ? own : w.seats.find((s) => s !== own)! })
    }
  })
  else if (w.t === 'vote') once(`${day}|vote|${w.to}`, async () => {
    const votes = verdict?.key === `${day}|${w.from}|${w.to}` ? verdict.votes : []
    const can = votes.filter((i) => g.seats[i].alive || g.seats[i].ghost)
    for (const i of can.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
      await wait(Math.random() * (VOTE_LEAD - 600) / Math.max(1, can.length))
      if (!live(mine) || g.wait !== w) return
      await put({ t: 'hand', seat: i, up: true })
    }
  })
}

// MARK: 讨论

let chat: AbortController | null = null
const stopTalk = () => { chat?.abort(); chat = null; if (get().talking) set({ talking: false }) }

/** 大家说一轮话：一边写一边一句句放出来 */
async function talk(answer: boolean) {
  const { game: g, lines } = get()
  if (!g || g.wait?.t !== 'talk') return
  chat?.abort()
  const me = (chat = new AbortController()), mine = run
  const on = () => chat === me && !me.signal.aborted
  set({ talking: true })
  const queue: Said[] = []
  let rest = '', over = false
  const eat = (text: string, last = false) => {
    const parts = (rest + text).split('\n')
    rest = last ? '' : parts.pop() ?? ''
    for (const p of parts) { const x = p.trim() && readLine(g, p); if (x) queue.push(x) }
  }
  const show = (async () => {
    while (on()) {
      const x = queue.shift()
      if (!x) { if (over) return; await wait(150); continue }
      if ('ready' in x) { eager.add(x.seat); void agree(mine); continue }
      if ('act' in x) { await put({ t: 'act', seat: x.seat, role: x.act, reply: { ...noReply, seats: [x.target] } }); return }
      say(x.seat, x.say)
      await wait(reading(x.say))
    }
  })()
  try {
    await ask(talkPrompt(g, lines, answer), { signal: me.signal, onText: (u) => eat(u.delta) })
    eat('', true)
  } catch { /* 被打断 */ }
  over = true
  await show
  if (chat === me) { chat = null; set({ talking: false }) }
}
export const talkMore = () => { void talk(false) }

/** 聊天里说了可以开始提名的 AI 玩家 */
const eager = new Set<number>()
/** 今天的打算是聊到第几句时想的 */
let planned = -1
/** 正在走下面这一段的是哪一局（run），没有是 0 */
let agreeing = 0
const NOMS = '其他玩家正在考虑提名'
/** 点同意。真人点了，其他人先想好提名谁，再一个个跟上；真人没点，只有聊天里说了要开始的人点，最后一个留给真人 */
async function agree(mine: number) {
  const g = get().game
  const asked = () => (g?.wait?.t === 'talk' ? g.wait.ready.includes(ME) : false)
  if (asked()) { stopTalk(); if (get().thinking !== NOMS) set({ thinking: NOMS }) }
  if (!g || agreeing === mine) return
  agreeing = mine
  try {
    for (let thought = false; live(mine) && g.wait?.t === 'talk';) {
      const { ready } = g.wait, yes = asked()
      const next = g.seats.findIndex((_, i) => i !== ME && !ready.includes(i) && (yes || eager.has(i)))
      if (next < 0 || (!yes && ready.length >= readyNeed(g) - 1)) return
      const { lines } = get()
      if (yes && !thought && lines.length !== planned) {
        const got = readNoms(g, await ask(nomsPrompt(g, lines)))
        if (!live(mine)) return
        thought = true
        plan = got
        planned = lines.length
        for (const [seat, role] of Object.entries(got.claims)) await put({ t: 'claim', seat: Number(seat), role })
        continue
      }
      await wait(350)
      // 等的时候真人又取消了，就不跟了
      if (live(mine) && asked() === yes) await put({ t: 'ready', seat: next, on: true })
    }
  } finally {
    if (agreeing === mine) agreeing = 0
    if (live(mine) && get().thinking === NOMS) set({ thinking: '' })
  }
}

// MARK: 提名、发言

async function speak(g: Game, w: { from: number; to: number; spoken: number[] }, mine: number) {
  const key = `${g.phase}${g.n}|${w.from}|${w.to}`
  const own: Nom | undefined = plan.noms.find((x) => x.from === w.from && x.to === w.to)
  if (!w.spoken.includes(w.from)) {
    if (w.from !== ME) once(`${key}|from`, async () => { await wait(700); if (!live(mine)) return; say(w.from, own?.say ?? ''); await wait(reading(own?.say ?? '')); if (live(mine)) await put({ t: 'spoken', seat: w.from }) })
    return
  }
  if (w.to === ME || w.spoken.includes(w.to)) return
  once(`${key}|to`, async () => {
    let reply = own?.reply ?? ''
    if (own) verdict = { key, votes: own.votes }
    else {
      set({ thinking: `${w.to + 1}号 正在想怎么说` })
      const got = readVote(g, await ask(votePrompt(g, get().lines, w.from, w.to)))
      if (!live(mine)) return
      set({ thinking: '' })
      verdict = { key, votes: got.votes }
      reply = got.reply || reply
    }
    await wait(500)
    say(w.to, reply)
    await wait(reading(reply))
    if (live(mine)) await put({ t: 'spoken', seat: w.to })
  })
}

/** 真人的操作 */
export async function act(i: Input): Promise<Refused | null> {
  const { game: g } = get()
  if (!g) return 'late'
  const w = g.wait
  // 真人为自己辩解完了：大家听完再决定投不投，想好了才开始投票
  if (i.t === 'spoken' && w?.t === 'speech' && w.to === ME && (w.from === ME || w.spoken.includes(w.from))) {
    const mine = run
    set({ thinking: '其他玩家正在考虑' })
    const got = readVote(g, await ask(votePrompt(g, get().lines, w.from, ME)))
    if (!live(mine)) return null
    set({ thinking: '' })
    verdict = { key: `${g.phase}${g.n}|${w.from}|${w.to}`, votes: got.votes }
  }
  const r = await put(i)
  if (!r && i.t === 'chat') void answerGroup(i.group)
  return r
}
/** 真人说话：讨论时有人回应，发言时只记下来 */
export function speakUp(text: string) {
  say(ME, text)
  if (get().game?.wait?.t === 'talk' && !get().thinking) void talk(true)
}
async function answerGroup(group: string) {
  const { game: g, lines } = get()
  const x = g?.groups.find((q) => q.id === group)
  if (!g || !x || x.seats.length < 2) return
  const mine = run
  const got = aiExtractJSON(await ask(groupPrompt(g, lines, group)))
  const seat = isObj(got) ? Number(got.seat) - 1 : -1
  if (live(mine) && isObj(got) && typeof got.say === 'string' && seat !== ME && x.seats.includes(seat)) await put({ t: 'chat', seat, group, text: got.say })
}

// MARK: 结束以后

/** 其他 6 人投 MVP、给说书人点赞或点踩 */
async function finalVotes(g: Game, mine: number) {
  const got = readEnd(g, await ask(endPrompt(g, get().lines)))
  if (!live(mine)) return
  set(({ end }) => ({ end: { ...end, mvp: { ...got.mvp, ...end.mvp }, rate: { ...got.rate, ...end.rate }, voted: true } }))
  save()
}
export const castMvp = (seat: number) => { set(({ end }) => ({ end: { ...end, mvp: { ...end.mvp, [ME]: seat } } })); save() }
export const castRate = (up: boolean) => { set(({ end }) => ({ end: { ...end, rate: { ...end.rate, [ME]: up } } })); save() }

/** 写成中转发给结算页的样子：都投完了才公布，AI 玩家没投的不等 */
export function endInfo({ mvp, rate, voted }: End): Pick<EndedInfo, 'mvp' | 'rating' | 'ratingClosed'> {
  const votes = Object.values(mvp), counts = NAMES.map((_, i) => votes.filter((x) => x === i).length)
  const rated = Object.values(rate), up = rated.filter(Boolean).length
  return {
    mvp: { voted: votes.length, total: voted ? votes.length + (ME in mvp ? 0 : 1) : NAMES.length, ...(voted && ME in mvp ? { counts, winners: mvpWinners(counts) } : {}) },
    ...(voted && ME in rate ? { rating: { up, down: rated.length - up }, ratingClosed: true } : {}),
  }
}

/** 大家打字说的话，当成录下来的公聊给复盘看 */
export function talkOf(g: Game, lines: readonly Line[]): TranscriptLine[] {
  const log = openLog(g)
  return lines.map((l) => { const e = log[Math.max(0, l.after - 1)]; return { at: e?.time ?? 0, phase: phaseOf(e?.at ?? 'D1'), text: `${l.from + 1}号：${l.text}` } })
}

let recapping: AbortController | null = null
export function stopRecap() { recapping?.abort(); recapping = null; set({ recap: { since: 0, error: '' } }) }
export async function makeRecap() {
  const { id, game: g, lines } = get()
  if (!g?.over || recapping) return
  const me = (recapping = new AbortController())
  set({ recap: { since: Date.now(), error: '' } })
  const ctx = contextFromSave(saveOf(g, id, talkOf(g, lines)))
  try {
    const got = aiExtractJSON(await ask([{ role: 'user', content: `${recapSystem}\n\n————\n\n${recapUser(ctx)}\n\n这一局是打字聊天，“录音”每行开头写的几号就是说这句话的人，没有错字，照着认人。` }], { modelTier: 'complex', signal: me.signal }))
    if (recapping !== me) return
    recapping = null
    if (!isObj(got)) { set({ recap: { since: 0, error: '复盘生成失败，请重试' } }); return }
    const recap = { ...recapFrom(got, ctx.transcript, groupLines(ctx.groupChats ?? [], ctx.logs)), winner: g.over.side === 'evil' ? '邪恶' : '善良' }
    set(({ end }) => ({ end: { ...end, recap }, recap: { since: 0, error: '' } }))
    save()
  } catch { /* 点了停止 */ }
}
