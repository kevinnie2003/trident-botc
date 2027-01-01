// 装扮解锁了没有、还差多少、这一局新解锁了什么。中转存头像时也用它核对，不能引用 React 和界面
import { isRoleName } from '../game/roleNames'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { achievements, type Achievement, BADGES } from './achievements'
import { ALL_PARTS, type AnyPart, decodeLook, EXTRA_PARTS, LOOK_SLOTS, lookItem, MOVE_ITEMS, partItems, type Look, type LookItem, type LookPart, type Unlock } from './look'
import { GIFT_ITEMS } from './giftItems'
import { hostedStats, playStats, type PlayStats } from './stats'

/** 算解锁要用的：他的战绩和带过的局（不计入的去掉） */
export interface LookRecord { badges: Map<string, Achievement>; stats: PlayStats; plays: PlayRecord[]; /** 抽卡抽到、兑换到的 */ prizes: Set<string> }
export function lookRecord(plays: PlayRecord[], hosted: HostedGame[], prizes: string[] = []): LookRecord {
  const mine = hosted.filter((g) => !g.hidden), stats = playStats(plays), h = mine.length ? hostedStats(mine) : null
  return { badges: new Map(achievements(stats, h, plays).map((a) => [a.id, a])), stats, plays, prizes: new Set(prizes) }
}
/** 差多少：have / need。没有战绩（没登录）时 r 传 null */
export function unlockProgress(u: Unlock | undefined, r: LookRecord | null): { have: number; need: number; done: boolean } {
  if (!u) return { have: 1, need: 1, done: true }
  const of = (have: number, need: number) => ({ have: Math.min(have, need), need, done: have >= need })
  if (u.by === 'draw') return of(r?.prizes.has(u.prize) ? 1 : 0, 1)
  if (u.by === 'badge') {
    const a = r?.badges.get(u.id)
    if (a && a.level >= u.level) return { have: 1, need: 1, done: true }
    const b = BADGES[u.id]
    // 分级的按这一级要的数算进度，一次性的看它自己的进度
    return { ...of(a?.have ?? 0, Array.isArray(b) ? (b as { need: number }[])[u.level - 1]?.need ?? 1 : a?.need ?? 1), done: false }
  }
  if (!r) return of(0, u.n)
  if (u.by === 'role') return of(r.plays.filter((p) => isRoleName(p.role, u.role)).length, u.n)
  if (u.by === 'team') return of(r.stats.byTeam[u.team].games, u.n)
  return of(u.by === 'games' ? r.stats.games : u.by === 'scripts' ? r.stats.scripts : r.stats.mates.length, u.n)
}
/** 靠战绩解锁了的装扮（“部位.编号”），免费的、抽卡的不算 */
export const earnedLooks = (r: LookRecord): string[] => LOOK_SLOTS.flatMap((s) => partItems(s).filter((x) => x.unlock && x.unlock.by !== 'draw' && unlockProgress(x.unlock, r).done).map((x) => `${s}.${x.id}`))
export const isUnlocked = (slot: AnyPart, id: string, r: LookRecord | null): boolean => unlockProgress(lookItem(slot, id).unlock, r).done
/** 穿在身上、还没解锁的 */
export const lockedIn = (l: Look, r: LookRecord | null): LookPart[] => [...LOOK_SLOTS, ...EXTRA_PARTS].filter((s) => !isUnlocked(s, l[s], r))

/** 这一局打完新解锁的东西（结算页用）：去掉这一局算一遍，再加上算一遍 */
export function newLooks(plays: PlayRecord[], hosted: HostedGame[], gameId: string): { slot: AnyPart; item: LookItem }[] {
  const before = lookRecord(plays.filter((p) => p.gameId !== gameId), hosted.filter((g) => g.id !== gameId)), after = lookRecord(plays, hosted)
  return ALL_PARTS.flatMap((slot) => partItems(slot).filter((x) => x.unlock && unlockProgress(x.unlock, after).done && !unlockProgress(x.unlock, before).done).map((item) => ({ slot, item })))
}

/** 能扔的道具有哪些 */
export const myGifts = (r: LookRecord): string[] => GIFT_ITEMS.filter((x) => unlockProgress(x.unlock, r).done).map((x) => x.id)
/** 对局里能做的动作有哪些 */
export const myMoves = (r: LookRecord): string[] => MOVE_ITEMS.filter((x) => x.id !== 'none' && unlockProgress(x.unlock, r).done).map((x) => x.id)

/** 中转存之前核对：新换上的东西都解锁了没有（原来就穿着的不查，局被删了也不扒下来） */
export function canWear(avatar: string, old: string | undefined, plays: PlayRecord[], hosted: HostedGame[], prizes: string[] = []): boolean {
  const look = decodeLook(avatar, true), was = decodeLook(old)
  return !!look && lockedIn(look, lookRecord(plays, hosted, prizes)).every((s) => was?.[s] === look[s])
}
