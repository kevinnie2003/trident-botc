// 线上局：大家不在一起，用手机在小镇里走动、私聊、提名、举手。中转和网页共用这里的规则。
// 语音是单独的开关：不用内置语音（开着别的语音软件）时，地点、召集、提名、投票照样用
import type { RoomInfo } from './protocol'

/** 能去私聊的地点。只往后加 */
export const PLACES = ['tavern', 'library', 'church', 'dock', 'grave', 'garden', 'mill', 'market', 'bakery', 'stable', 'forge', 'tower'] as const
export type Place = (typeof PLACES)[number]
export const isPlace = (v: unknown): v is Place => PLACES.includes(v as Place)
/** 说书人点了召集，多久以后所有人回到广场 */
export const RECALL_MS = 30_000
/** 邀请私聊多久有效 */
export const INVITE_MS = 30_000
/** 说书人在这些名单里写 -1 */
export const TELLER = -1

/** 普通房间里说书人开放的提名：今天提过名的、被提名过的（说书人那边的记录算的） */
export interface OpenNoms { from: number[]; to: number[] }
/** 正在计票。hands 是举着手的座位；secret 是闭眼投票，只有说书人看得到 hands */
export interface Poll { to: number; start: number; order: number[]; hands: number[]; secret?: true; /** 几票上处决台 */ goal?: number }
export interface RemoteInfo {
  /** 用内置语音 */
  voice?: true
  /** 全员录音从什么时候开始的（要开着内置语音，remote/selfTalk.ts） */
  rec?: number
  /** 谁在哪个地点，没写的在广场。键是座位，说书人是 -1 */
  at?: Record<number, Place>
  locked?: Place[]
  /** 召集：到这个时刻（中转的时钟）所有人回到广场 */
  recall?: number
  /** AI 说书到了提名、投票这些步骤，不能离开广场 */
  shut?: true
  noms?: OpenNoms
  poll?: Poll
  /** 说书人开了全体静音 */
  hush?: true
  /** 提名发言、全体静音时获准说话的，和正在申请的 */
  floor?: number[]
  asks?: number[]
  /** 说书人单独通话的座位：只发给说书人，那名玩家另外收到 call */
  call?: number
}
/** 为什么不行：locked 门锁着，shut 现在不能离开广场，used 提过名或被提名过，host 说书人不在线 */
export type RemoteNo = 'locked' | 'shut' | 'used' | 'host'

type Room = Pick<RoomInfo, 'night' | 'trial' | 'seats'> & { remote?: RemoteInfo; ended?: unknown }

/** 提名了还没投完 */
const trying = (r: Room) => !!r.trial && !r.trial.votes
/** 现在能不能离开广场 */
export const roaming = (r: Room) => !!r.remote && !r.night && !r.ended && !r.remote.shut && !r.remote.noms && !r.remote.poll && !trying(r)
/** 他现在在哪，广场是 null。召集的时刻到了就都在广场 */
export function placeOf(r: Room, seat: number, now: number): Place | null {
  const m = r.remote
  return m?.at && roaming(r) && !(m.recall && now >= m.recall) ? m.at[seat] ?? null : null
}
/** 一个地点里的人，说书人在最前 */
export const inside = (r: Room, place: Place | null, now: number): number[] =>
  [TELLER, ...r.seats.flatMap((s, i) => (s.taken ? [i] : []))].filter((i) => placeOf(r, i, now) === place)

/** 现在只有几个人能说话：提名发言、计票、全体静音 */
export const quiet = (r: Room) => !r.ended && !r.night && (!!r.remote?.hush || !!r.remote?.poll || trying(r))
/** 广场上能不能说话 */
function mayTalk(r: Room, seat: number): boolean {
  if (!quiet(r) || seat === TELLER) return true
  if (r.remote?.floor?.includes(seat)) return true
  return trying(r) && !r.remote?.poll && (seat === r.trial!.from || seat === r.trial!.to)
}
/**
 * from 说的话 to 听不听得到（只看内置语音）：同一个地点的才听得到，夜里只有说书人单独叫的那个人。
 * 中转按这个给声音，不是只在网页上静音
 */
export function hears(r: Room, from: number, to: number, now: number): boolean {
  const m = r.remote
  if (!m?.voice || from === to) return false
  if (r.ended) return true
  if (m.call !== undefined) {
    const pair = [TELLER, m.call]
    if (pair.includes(from) || pair.includes(to)) return pair.includes(from) && pair.includes(to)
  }
  if (r.night) return false
  const place = placeOf(r, from, now)
  return place === placeOf(r, to, now) && (place !== null || mayTalk(r, from))
}
/** 他现在说话有没有人可能听到：没有就不用送声音，也不转文字 */
export function canTalk(r: Room, seat: number, now: number): boolean {
  const m = r.remote
  if (!m) return false
  if (r.ended) return true
  if (m.call !== undefined && (seat === TELLER || seat === m.call)) return true
  return !r.night && (placeOf(r, seat, now) !== null || mayTalk(r, seat))
}
