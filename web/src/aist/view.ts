// 一名玩家（或旁观的人）能看到什么。服务器只发这个，真实角色、标记、判定理由在结束前不离开服务器
import { voteOf } from './ballot'
import type { BallotVote } from '../net/ballot'
import type { GroupInfo, PublicDeath } from '../net/protocol'
import { clock, exileNeed, need, readyNeed, rightsOf, secretVote, teamOf, voteOrder } from './table'
import type { Ask, Entry, FabledState, Game, Mail, Ruling, Side } from './types'

/** traveler 是中途加入的旅行者的角色，大家都知道 */
export interface PublicSeat { alive: boolean; ghost: boolean; traveler?: string }
/** 大家都看到的事 */
type Shown = Extract<Entry, { k: 'phase' | 'act' | 'nominate' | 'vote' | 'executed' | 'dawn' | 'over' | 'reply' | 'sorry' | 'poll' | 'polled' | 'fiddler' | 'duel' | 'duelled' | 'exile' | 'exiled' }> | Omit<Extract<Entry, { k: 'join' }>, 'side'> | { at: string; time?: number; k: 'say'; text: string; /** 夜里当场公布的 */ now?: true }
/** i 是全部公开的事里的第几条 */
export type PublicEntry = Shown & { i: number }
/** 只有他看到的 */
export type PrivateEntry = { time?: number } & (
  | { at: string; k: 'told'; text: string }
  | { at: string; k: 'became'; role?: string; side?: Side; ability?: string; gain?: string; /** 得到的能力到什么时候 */ until?: 'dawn' | 'dusk'; lose?: string }
  | { at: string; k: 'failed' }
  /** 中途加入，说书人给他的阵营 */
  | { at: string; k: 'joined'; side: Side }
  /** 说书人的更正，人人都收到 */
  | { at: string; k: 'sorry'; text: string }
  /** 夜里当场公布的，人人都收到 */
  | { at: string; k: 'heard'; text: string }
  | { at: string; k: 'mine'; role: string; line: string; reply: Extract<Entry, { k: 'reply' }>['reply'] }
)

/** 结束后公开的：每个人的真实角色、恶魔伪装、每一次判定和理由 */
export interface Reveal { seats: { card: string; role: string; side: Side }[]; bluffs: string[]; rulings: Ruling[] }

export interface View {
  phase: Game['phase']
  n: number
  seats: PublicSeat[]
  /** 不会在本局出现的角色 */
  excluded?: string[]
  /** 剧本带的传奇、奇遇角色在不在场 */
  fabled?: FabledState[]
  /** 死了的人是什么时候、怎么死的 */
  deaths: PublicDeath[]
  /** 这一局、这个白天或夜晚是几点开始的 */
  began: number
  since: number
  /** 他以为自己是什么；旁观的人没有 */
  card?: string
  /** 他填的打算自称的角色 */
  claim?: string
  /** 他每天能提名几次、每次提名能投几票 */
  rights?: ReturnType<typeof rightsOf>
  /** 他知道的阵营：和牌不一样时才有（被告知换了阵营），旅行者一直有 */
  side?: Side
  /** 公开的事。谁死了一直留着；发动能力、宣布、提名、投票只留现在这个白天（夜晚）的，换了就清掉，说书人不替玩家记以前的事。结束后全有 */
  log: PublicEntry[]
  mine: PrivateEntry[]
  /** 轮到他回答的；AI 复述等他确认时带 understood */
  ask?: { role: string; ask: Ask; open?: boolean; understood?: string; /** 一起投票的：每个人现在选了什么 */ votes?: BallotVote[]; /** 限时的到什么时候 */ until?: number }
  /** 正在等什么。夜里只说在进行，不说轮到谁 */
  stage: 'night' | 'busy' | 'talk' | 'noms' | 'speech' | 'vote' | 'poll' | 'exile' | 'duel' | 'over'
  /** 中途加入，还在等说书人给角色 */
  joining?: true
  /** 正在表决要不要流放他。mine 是我选的 */
  exile?: { from: number; to: number; yes: number; no: number; need: number; mine?: boolean }
  /** 今天还能流放的旅行者 */
  exiles?: number[]
  talk?: { ready: number[]; need: number }
  /** 天亮前的十秒，每个人看到的一样；asked 是他问过了 */
  last?: { since: number; asked: boolean }
  /** 能不能申请小提琴手：wait 是有人申请了、等着表决，asked 是他今天申请过了 */
  fiddle?: 'open' | 'wait' | 'asked'
  /** 表决要不要启用小提琴手，mine 是他选的 */
  poll?: { yes: number; no: number; need: number; mine?: boolean }
  /** 小提琴手：两个人里选谁获胜。mine 是他选的，done 是几个人选好了 */
  duel?: { seats: [number, number]; mine?: number; done: number }
  noms?: { since: number; done: { from: number; to: number }[] }
  speech?: { from: number; to: number; spoken: number[] }
  vote?: { from: number; to: number; start: number; order: number[]; locked: number; hands: number[]; /** 要几票才能上处决台：过线，还要比台上的多 */ goal: number; /** 闭眼投票：hands 里只有自己的 */ secret?: true }
  /** 处决台上是谁、几票。'secret' 是闭眼投的，不能说 */
  block: { seat: number; votes: number } | 'secret' | null
  groups: GroupInfo[]
  /** 和说书人的私信 */
  mail: Mail[]
  over?: { side: Side; seats: number[] }
  reveal?: Reveal
}

const openEntry = (e: Entry): Shown[] => {
  switch (e.k) {
    case 'phase': case 'act': case 'nominate': case 'vote': case 'executed': case 'dawn': case 'over': case 'sorry': case 'poll': case 'polled': case 'fiddler': case 'duel': case 'duelled': case 'exile': case 'exiled': return [e]
    case 'join': { const { side: _side, ...open } = e; return [open] }
    case 'reply': return e.open ? [e] : []
    case 'op': return e.op.do === 'say' ? [{ at: e.at, time: e.time, k: 'say', text: e.op.text, ...(e.op.now ? { now: true as const } : {}) }] : []
    default: return []
  }
}
/** 从头到尾全部公开的事（试玩局的 AI 玩家记得以前的票） */
export const openLog = (g: Game): PublicEntry[] => g.log.flatMap(openEntry).map((e, i) => ({ ...e, i }))

/** 本人手机上写哪个角色在行动：得到了能力、没告诉他的，写他自己的牌 */
const shownRole = (g: Game, seat: number, role: string) => (g.log.some((e) => e.k === 'op' && e.op.do === 'gain' && e.op.seat === seat && e.op.role === role && e.op.tell === false) ? g.seats[seat].card : role)

const ownEntry = (g: Game, e: Entry, seat: number): PrivateEntry[] => {
  const on = { at: e.at, time: e.time }
  if (e.k === 'sorry') return seat < 0 ? [] : [e]
  if (e.k === 'op' && e.op.do === 'say' && e.op.now) return seat < 0 ? [] : [{ ...on, k: 'heard', text: e.op.text }]
  if (e.k === 'join') return e.seat === seat ? [{ ...on, k: 'joined', side: e.side }] : []
  if (e.k === 'failed') return e.seat === seat ? [{ ...on, k: 'failed' }] : []
  if (e.k === 'reply') return e.seat === seat ? [{ ...on, k: 'mine', role: shownRole(g, seat, e.role), line: e.line, reply: e.reply }] : []
  if (e.k === 'consult') return e.seat === seat ? [{ ...on, k: 'mine', role: shownRole(g, seat, e.role), line: '', reply: e.reply }] : []
  if (e.k !== 'op' || !('seat' in e.op) || e.op.seat !== seat) return []
  const { op } = e
  if (op.do === 'tell') return [{ ...on, k: 'told', text: op.text }]
  if (op.do === 'role' && op.tell) return [{ ...on, k: 'became', role: op.role, ...(op.side ? { side: op.side } : {}) }]
  if (op.do === 'side' && op.tell) return [{ ...on, k: 'became', side: op.side }]
  if (op.do === 'ability') return [{ ...on, k: 'became', ability: op.text }]
  if (op.do === 'gain' && op.tell !== false) return [{ ...on, k: 'became', gain: op.role, ...(op.until ? { until: op.until } : {}) }]
  if (op.do === 'lose' && op.tell) return [{ ...on, k: 'became', lose: op.role }]
  return []
}

/** 大家看到死了的人：最后一次是怎么死的。只看已经公布的，夜里死的天亮才有 */
function deathsOf(g: Game): PublicDeath[] {
  return g.seats.flatMap((s, seat) => {
    if (s.seen) return []
    const last = g.log.findLast((e) => (e.k === 'exiled' ? e.to === seat && e.ok && !e.lived : e.k === 'executed' ? e.seat === seat && !e.lived : e.k === 'dawn' ? e.dead.includes(seat)
      : e.k === 'op' && e.at[0] === 'D' && (e.op.do === 'die' || (e.op.do === 'execute' && e.op.dies)) && e.op.seat === seat))
    const cause = last?.k === 'exiled' ? 'exiled' : last?.k === 'executed' || (last?.k === 'op' && last.op.do === 'execute') ? 'executed' : 'died'
    return [{ seat, cause, night: last?.k === 'dawn', n: Number(last?.at.slice(1)) || g.n }]
  })
}

/** 整局都留着的：哪天、谁死了、谁被处决 */
const KEPT: readonly Entry['k'][] = ['phase', 'dawn', 'executed', 'exiled', 'join', 'over']

/** seat 是 -1 的是旁观 */
export function viewOf(g: Game, seat: number): View {
  const w = g.wait
  const me = g.seats[seat]
  const mine = g.log.flatMap((e) => ownEntry(g, e, seat))
  const told = mine.findLast((e) => (e.k === 'became' && !!e.side) || e.k === 'joined')
  const ask = w?.t === 'answer' ? w.asks.find((a) => a.seat === seat && (a.ballot || !w.answers[seat])) : undefined
  const night = g.phase === 'night'
  const log = openLog(g)
  const exiling = w?.t === 'exile' ? Object.values(w.votes) : [], fiddling = w?.t === 'duel' || (w?.t === 'answer' && w.then.k === 'fiddler'), polls = w?.t === 'poll' ? Object.values(w.votes) : []
  const now = clock(g), hush = !g.over && secretVote(g)
  // 闭眼投的票：结束前不说谁投了、几票、谁用掉了死人票
  const hidden = g.over ? [] : g.log.flatMap((e) => (e.k === 'vote' && e.secret ? [e] : []))
  const spent = new Set(hidden.flatMap((e) => (e.k === 'vote' ? e.ghosts ?? [] : [])))
  return {
    phase: g.phase, n: g.n,
    seats: g.seats.map((s, i) => ({ alive: s.seen, ghost: s.ghost || (i !== seat && spent.has(i)), ...(s.traveler ? { traveler: s.role } : {}) })),
    ...(g.excluded?.length ? { excluded: g.excluded } : {}), ...(g.fabled?.length ? { fabled: g.fabled } : {}),
    deaths: deathsOf(g), began: g.log[0]?.time ?? 0, since: log.findLast((e) => e.k === 'phase')?.time ?? 0,
    ...(me ? { card: me.card, ...(me.claim ? { claim: me.claim } : {}), rights: rightsOf(g, seat) } : {}),
    ...(!me && seat >= 0 && seat < g.seats.length + (g.joins ?? 0) ? { joining: true as const } : {}),
    ...(told && 'side' in told && told.side && (me?.traveler || told.side !== (['minion', 'demon'].includes(teamOf(g.script, me.card)) ? 'evil' : 'good')) ? { side: told.side } : {}),
    log: g.over ? log.map((e) => (e.k === 'vote' ? { ...e, secret: undefined } : e)) : log.filter((e) => e.at === now || ((KEPT as readonly string[]).includes(e.k) && (e.k !== 'exiled' || e.ok))).map((e) => (e.k === 'vote' && e.secret ? { ...e, voters: [], ghosts: [], count: 0 } : e)), mine,
    ...(ask ? { ask: { role: shownRole(g, seat, ask.role), ask: ask.ask, ...(ask.open ? { open: true } : {}), ...(ask.ballot && w?.t === 'answer' ? { votes: w.asks.filter((a) => a.ballot).map((a) => voteOf(a.seat, w.answers[a.seat])), ...(w.until ? { until: w.until } : {}) } : {}) } } : w?.t === 'confirm' && w.seat === seat ? { ask: { role: shownRole(g, seat, w.role), ask: w.ask, understood: w.understood } } : {}),
    stage: g.phase === 'over' ? 'over' : night || w?.t === 'last' || w?.t === 'rest' ? 'night' : !w || w.t === 'answer' || w.t === 'confirm' ? 'busy' : w.t,
    ...(night ? (w?.t === 'last' ? { last: { since: w.since, asked: !!g.lastCall?.asked.some((x) => x.seat === seat) } } : {}) : {
      ...(w?.t === 'talk' ? { talk: { ready: w.ready, need: readyNeed(g) } } : {}),
      ...(w?.t === 'poll' ? { poll: { yes: polls.filter(Boolean).length, no: polls.filter((x) => !x).length, need: readyNeed(g), mine: w.votes[seat] } } : {}),
      ...(w?.t === 'exile' ? { exile: { from: w.from, to: w.to, yes: exiling.filter(Boolean).length, no: exiling.filter((x) => !x).length, need: exileNeed(g), mine: w.votes[seat] } } : {}),
      ...(w?.t === 'talk' || w?.t === 'noms' ? { exiles: g.seats.flatMap((s, i) => (s.traveler && s.seen && !g.day.exiled?.includes(i) ? [i] : [])) } : {}),
      ...(w?.t === 'duel' ? { duel: { seats: w.seats, mine: w.votes[seat], done: Object.keys(w.votes).length } } : {}),
      ...(w?.t === 'noms' ? { noms: { since: w.since, done: g.day.noms } } : {}),
      ...(w?.t === 'speech' ? { speech: { from: w.from, to: w.to, spoken: w.spoken } } : {}),
      ...(w?.t === 'vote' ? { vote: { from: w.from, to: w.to, start: w.start, order: voteOrder(g.seats.length, w.to), locked: w.locked, hands: hush ? w.hands.filter((x) => x === seat) : w.hands, goal: hush ? 0 : Math.max(need(g), g.day.top + 1), ...(hush ? { secret: true } : {}) } } : {}),
    }),
    ...(me && !g.over && !fiddling ? { fiddle: g.fiddle !== undefined || w?.t === 'poll' ? 'wait' as const : !night && g.day.fiddled?.includes(seat) ? 'asked' as const : 'open' as const } : {}),
    block: hidden.some((e) => e.at === now) ? 'secret' : g.day.block && { seat: g.day.block.seat, votes: g.day.block.votes },
    groups: g.groups.filter((x) => x.seats.includes(seat)),
    mail: g.mail.filter((m) => m.seat === seat),
    ...(g.over ? { over: g.over, reveal: { seats: g.seats.map(({ card, role, side }) => ({ card, role, side })), bluffs: g.bluffs, rulings: g.rulings } } : {}),
  }
}
