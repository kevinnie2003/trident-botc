// 线上局：谁在哪个地点、门锁、召集、玩家自己提名和举手、全体静音、单独通话。规则在 web/src/net/remote.ts，这里只管改房间里存的那份
import { VOTE_LATE, VOTE_LEAD, passedBy, voteOrder } from '../../web/src/game/pointer'
import { INVITE_MS, RECALL_MS, TELLER, inside, isPlace, placeOf, quiet, roaming, type OpenNoms, type Place, type RemoteInfo, type RemoteNo } from '../../web/src/net/remote'
import type { ClientMessage, RoomInfo, Trial } from '../../web/src/net/protocol'

/** 房间里和线上局有关的几项 */
export interface RemoteRoom {
  remote?: RemoteInfo
  night: boolean
  trial?: Trial | null
  ended?: unknown
  seats: { token: string | null }[]
  alive?: boolean[]
  deadVote?: boolean[]
  /** 全员录音什么时候停的：停下时手上那一段过一会儿才传到 */
  recOff?: number
  /** 单独通话是夜里还是白天接通的：换了昼夜就挂断 */
  callNight?: boolean
  /** 谁邀请谁去哪个地点私聊（座位） */
  invites?: { from: number; to: number; place: Place; at: number }[]
}
/** 换成 net/remote.ts 的规则认得的样子 */
export const asRoom = (d: RemoteRoom) => ({ remote: d.remote, night: d.night, trial: d.trial, ended: d.ended, seats: d.seats.map((s) => ({ taken: s.token !== null })) as RoomInfo['seats'] })

/** 把过期的清掉：入夜、开始提名、召集到点了都回广场；没人的地点不再锁着；离座的人不在任何地点。每次发房间信息前调用 */
export function tidy(d: RemoteRoom, now = Date.now()) {
  const m = d.remote
  if (!m) return
  if (d.night || d.ended) { delete m.noms; delete m.hush }
  if (!d.trial || d.trial.votes || d.night || d.ended) delete m.poll
  if (!quiet(asRoom(d))) { delete m.floor; delete m.asks }
  if (m.call !== undefined && (d.ended || d.callNight !== d.night || !d.seats[m.call]?.token)) delete m.call
  if (!roaming(asRoom(d)) || (m.recall && now >= m.recall)) { delete m.at; delete m.locked; delete m.recall; delete d.invites; return }
  d.invites = d.invites?.filter((x) => now - x.at < INVITE_MS)
  if (!d.invites?.length) delete d.invites
  for (const k of Object.keys(m.at ?? {})) if (Number(k) !== TELLER && !d.seats[Number(k)]?.token) delete m.at![Number(k)]
  if (m.at && !Object.keys(m.at).length) delete m.at
  const open = Object.values(m.at ?? {})
  m.locked = m.locked?.filter((p) => open.includes(p))
  if (!m.locked?.length) delete m.locked
}

/** 开关线上局、内置语音、全员录音 */
export function setRemote(d: RemoteRoom, on: unknown, voice: unknown, rec?: unknown) {
  const was = d.remote?.rec
  if (!on) delete d.remote
  else {
    d.remote ??= {}
    if (voice) d.remote.voice = true
    else delete d.remote.voice
    if (!voice || rec === false) delete d.remote.rec
    else if (rec === true) d.remote.rec ??= Date.now()
  }
  if (was && !d.remote?.rec) d.recOff = Date.now()
}

const seatList = (v: unknown, n: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x >= 0 && (x < n || x === 21)))].slice(0, 22) : [])
const toggle = (list: number[] | undefined, seat: number, on: boolean) => { const rest = (list ?? []).filter((x) => x !== seat); return on ? [...rest, seat] : rest }

type Result = 'ok' | null | { no: RemoteNo } | { ask: { from: number; to: number } } | { invite: { from: number; to: number; place: Place } }
/**
 * 处理一条线上局的消息。seat 是谁发的，说书人是 -1。返回 ok 是改了、要存要发，null 是不用管，
 * no 是告诉他为什么不行，ask 是玩家提名，转给说书人那边定，invite 是邀请私聊，只发给被邀请的人
 */
export function remoteMsg(d: RemoteRoom, seat: number, msg: ClientMessage, now = Date.now()): Result {
  const host = seat === TELLER, m = d.remote
  if (msg.type === 'remote') { if (!host) return null; setRemote(d, msg.on, msg.voice, msg.rec); return 'ok' }
  if (!m) return null
  tidy(d, now)
  const room = asRoom(d)
  switch (msg.type) {
    case 'go': {
      if (msg.place === null) {
        if (m.at?.[seat] === undefined) return null
        delete m.at[seat]
        return 'ok'
      }
      if (!isPlace(msg.place)) return null
      if (!roaming(room) || m.recall) return { no: 'shut' }
      if (m.at?.[seat] === msg.place) return null
      // 里面的人邀请的，锁了门也能进
      if (!host && m.locked?.includes(msg.place) && !d.invites?.some((x) => x.to === seat && x.place === msg.place && m.at?.[x.from] === x.place)) return { no: 'locked' }
      m.at = { ...m.at, [seat]: msg.place }
      return 'ok'
    }
    case 'lock': {
      const place = placeOf(room, seat, now)
      if (!place || !!m.locked?.includes(place) === !!msg.on) return null
      m.locked = msg.on ? [...(m.locked ?? []), place] : m.locked!.filter((p) => p !== place)
      return 'ok'
    }
    case 'invite': {
      // 邀请去我现在所在的地点
      const place = placeOf(room, seat, now), to = msg.to
      if (host || !place || m.recall || to === seat || !Number.isInteger(to) || !d.seats[to]?.token || m.at?.[to] === place) return null
      // 同一个人过一会儿才能再请
      if (d.invites?.some((x) => x.from === seat && x.to === to && x.place === place)) return null
      d.invites = [...(d.invites ?? []), { from: seat, to, place, at: now }]
      return { invite: { from: seat, to, place } }
    }
    case 'recall': {
      if (!host) return null
      if (!msg.on) { if (!m.recall) return null; delete m.recall; return 'ok' }
      // 大家都在广场就不用倒数
      if (m.recall || inside(room, null, now).length > d.seats.filter((s) => s.token !== null).length) return null
      m.recall = now + RECALL_MS
      return 'ok'
    }
    case 'noms': {
      if (!host || d.night || d.ended) return null
      if (!msg.noms) { if (!m.noms) return null; delete m.noms; return 'ok' }
      const next: OpenNoms = { from: seatList(msg.noms.from, d.seats.length), to: seatList(msg.noms.to, d.seats.length) }
      if (JSON.stringify(next) === JSON.stringify(m.noms)) return null
      m.noms = next
      return 'ok'
    }
    case 'nominate': {
      const to = msg.to
      if (host || !m.noms || !Number.isInteger(to) || !(to === 21 || d.seats[to]?.token)) return null
      // 正在提名的那次还没投完；死了的人不能提名
      if (room.trial && !room.trial.votes) return { no: 'shut' }
      if (d.alive?.[seat] === false || m.noms.from.includes(seat) || m.noms.to.includes(to)) return { no: 'used' }
      return { ask: { from: seat, to } }
    }
    case 'poll': {
      if (!host) return null
      if (!msg.on) { if (!m.poll) return null; delete m.poll; return 'ok' }
      if (!d.trial || d.trial.votes || m.poll) return null
      const to = d.trial.to < d.seats.length ? d.trial.to : -1
      m.poll = { to: d.trial.to, start: now + VOTE_LEAD, order: voteOrder(d.seats.length, to), hands: [], ...(Number.isInteger(msg.goal) && msg.goal! > 0 && msg.goal! < 99 ? { goal: msg.goal } : {}), ...(msg.secret ? { secret: true as const } : {}) }
      return 'ok'
    }
    case 'hand': {
      const p = m.poll
      if (host || !p || p.hands.includes(seat) === !!msg.up) return null
      // 指针离开才锁定；死了的人要有死人票，流放谁都能投
      if (p.order.indexOf(seat) < passedBy(p.start, now - VOTE_LATE)) return null
      if (msg.up && !d.trial?.exile && d.alive?.[seat] === false && !d.deadVote?.[seat]) return null
      p.hands = toggle(p.hands, seat, !!msg.up)
      return 'ok'
    }
    case 'hush': {
      if (!host || d.night || !!m.hush === !!msg.on) return null
      if (msg.on) m.hush = true
      else delete m.hush
      return 'ok'
    }
    case 'floor': {
      if (!quiet(room)) return null
      if (!host) {
        // 申请，或者说完了自己放下
        m.asks = toggle(m.asks, seat, !!msg.on && !m.floor?.includes(seat))
        if (!msg.on) m.floor = toggle(m.floor, seat, false)
        return 'ok'
      }
      const who = msg.seat
      if (!Number.isInteger(who) || !d.seats[who!]?.token) return null
      m.asks = toggle(m.asks, who!, false)
      m.floor = toggle(m.floor, who!, !!msg.on)
      return 'ok'
    }
    case 'call': {
      if (!host) return null
      if (msg.seat === null) { if (m.call === undefined) return null; delete m.call; return 'ok' }
      if (!m.voice || d.ended || !Number.isInteger(msg.seat) || !d.seats[msg.seat]?.token || m.call === msg.seat) return null
      m.call = msg.seat
      d.callNight = d.night
      return 'ok'
    }
    default: return null
  }
}

/** 发给玩家、旁观的那一份：说书人在和谁单独通话不能让别人知道，闭眼投票不写谁举了手 */
export function publicRemote(m: RemoteInfo): RemoteInfo {
  const { call: _, ...rest } = m
  return rest.poll?.secret ? { ...rest, poll: { ...rest.poll, hands: [] } } : rest
}
