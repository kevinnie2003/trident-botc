// AI 说书的一局写成联机房间里大家都看得到的样子。中转和网页都用，不引用界面
import type { Character } from '../game/types'
import type { ClientMessage, RoomInfo, ScriptCharacter, ScriptInfo, Trial } from '../net/protocol'
import type { Input } from './engine'
import { noReply, type Reply, type Script } from './types'
import type { View } from './view'

/** 联机的阶段名（game/phase.ts 的 phaseLabel），是数据，不翻译 */
export const phaseOf = (at: string) => (at === 'N1' ? '第一夜' : `第${at.slice(1)}${at[0] === 'N' ? '夜' : '天'}`) // i18n-ignore 数据

export type PublicState = Required<Pick<RoomInfo, 'phase' | 'night' | 'alive' | 'deadVote' | 'deaths' | 'timer'>> & Pick<RoomInfo, 'trial' | 'block'>

/** 今天正在进行的提名、流放，或者刚投完的结果，写成联机房间的样子：旁观页的小镇用。闭眼投票的不写结果 */
function trialNow(view: View, at: string): Trial | undefined {
  const open = view.vote ?? view.speech
  if (open) return { from: open.from, to: open.to }
  if (view.exile) return { from: view.exile.from, to: view.exile.to, exile: true }
  const today = view.log.filter((e) => e.at === at), last = today.findLast((e) => e.k === 'vote' || e.k === 'exiled')
  if (last?.k === 'exiled') return { from: last.from, to: last.to, exile: true, votes: last.voters, count: last.voters.length, need: last.need, result: last.ok ? 'up' : 'low', at: last.time }
  if (last?.k !== 'vote' || last.secret) return undefined
  const top = Math.max(0, ...today.flatMap((e) => (e.k === 'vote' && e !== last && e.count >= e.need ? [e.count] : [])))
  return {
    from: last.from, to: last.to, votes: last.voters, count: last.count, need: last.need, at: last.time,
    result: last.count < last.need ? 'low' : last.count > top ? 'up' : last.count === top ? 'tie' : 'less',
  }
}
export function publicState(view: View): PublicState {
  const at = view.log.findLast((e) => e.k === 'phase')?.at ?? 'N1'
  const night = at[0] === 'N', trial = night || view.over ? undefined : trialNow(view, at)
  return {
    phase: phaseOf(at), night,
    alive: view.seats.map((s) => s.alive), deadVote: view.seats.map((s) => s.ghost), deaths: view.deaths,
    timer: { gameStart: view.began, phaseStart: view.since, night, timerAt: 0, timerElapsed: 0, running: false, countdown: 0 },
    trial, block: night || view.over || view.block === 'secret' ? undefined : view.log.some((e) => e.at === at && e.k === 'executed') ? null : view.block?.seat ?? null,
  }
}

const open = (s: Script, c: Character): ScriptCharacter => ({
  id: c.id, name: c.name, ability: c.ability, imageURL: c.imageURL, team: c.team, firstNightOrder: c.firstNightOrder, otherNightOrder: c.otherNightOrder,
  ...(s.reminders?.[c.name] ? { reminders: s.reminders[c.name] } : {}),
})
export const scriptInfo = (s: Script): ScriptInfo => ({
  name: s.name, infoOrder: s.infoOrder,
  characters: s.characters.map((c) => open(s, c)),
  ...(s.travelers?.length ? { travelers: s.travelers.map((c) => open(s, c)) } : {}),
  jinxes: s.rules.map((r) => ({ name: r.name, description: r.text, type: 0, imageURL: '' })),
})

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const seatNos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < 30).slice(0, 30) : [])
const replyOf = (v: unknown): Reply => (isObj(v) ? {
  seats: seatNos(v.seats), roles: Array.isArray(v.roles) ? v.roles.map((x) => str(x, 40)).filter(Boolean).slice(0, 30) : [],
  text: str(v.text, 600), option: str(v.option, 80), skipped: v.skipped === true,
} : noReply)

/** 玩家手机发来的操作：座位按这条连接坐的算，别的字段收拾干净。认不出、玩家不能做的是 null */
export function inputFrom(raw: unknown, seat: number): Input | null {
  if (!isObj(raw)) return null
  const id = str(raw.id, 64) || undefined
  switch (raw.t) {
    case 'reply': return { t: 'reply', seat, reply: replyOf(raw.reply) }
    case 'confirm': return { t: 'confirm', seat, ok: raw.ok === true }
    case 'ready': return { t: 'ready', seat, on: raw.on === true }
    case 'act': case 'consult': return { t: raw.t, seat, role: str(raw.role, 40), reply: replyOf(raw.reply) }
    case 'nominate': return typeof raw.to === 'number' && Number.isInteger(raw.to) ? { t: 'nominate', from: seat, to: raw.to } : null
    case 'spoken': return { t: 'spoken', seat }
    case 'missed': return { t: 'missed', seat }
    case 'fiddle': return { t: 'fiddle', seat }
    case 'poll': return { t: 'poll', seat, ok: raw.ok === true }
    case 'exile': return typeof raw.to === 'number' && Number.isInteger(raw.to) ? { t: 'exile', seat, to: raw.to } : null
    case 'back': return typeof raw.to === 'number' && Number.isInteger(raw.to) ? { t: 'back', seat, to: raw.to } : null
    case 'hand': return { t: 'hand', seat, up: raw.up === true, ...(typeof raw.votes === 'number' && raw.votes > 0 ? { votes: Math.floor(raw.votes) } : {}) }
    case 'claim': return { t: 'claim', seat, role: str(raw.role, 40) }
    case 'chat': return { t: 'chat', seat, group: str(raw.group, 64), text: str(raw.text, 500), id }
    case 'react': return { t: 'react', seat, group: str(raw.group, 64), to: str(raw.to, 64), emoji: str(raw.emoji, 32) }
    case 'group': return { t: 'group', seat, name: str(raw.name, 20), seats: seatNos(raw.seats) }
    case 'dm': return { t: 'dm', seat, text: str(raw.text, 500), id }
    case 'deal': return id ? { t: 'deal', seat, id, ok: raw.ok === true } : null
    default: return null
  }
}

/** 联机玩家页发出来的消息换成这一局里的操作，用不上的是 null */
export function inputOf(msg: ClientMessage, seat: number): Input | null {
  switch (msg.type) {
    case 'whisper': return { t: 'dm', seat, text: msg.text, id: msg.id }
    case 'groupSay': return { t: 'chat', seat, group: msg.group, text: msg.text, id: msg.id }
    case 'react': return msg.group ? { t: 'react', seat, group: msg.group, to: msg.to, emoji: msg.emoji } : null
    case 'groupAsk': return msg.ask && { t: 'group', seat, name: msg.ask.name, seats: msg.ask.seats }
    default: return null
  }
}
