// 抽卡：卡池、概率、保底、碎片，和一局给几张抽卡券。中转按这里抽、按这里发，网页只显示，不能引用 React 和界面。
// 用户 2026-12-30 定的：不花钱，每个账号先送 20 张，玩一局或带一局 1 张，MVP 再加 1 张，每个新成就 1 张、稀有的 2 张，以前达成的成就也补；概率公开、有保底；卡池不限时；成就解锁的装扮不进卡池
import type { HostedGame, PlayRecord } from '../net/protocol'
import { achievements, gameAchievements, hostGameAchievements, isRare } from './achievements'
import { hostedStats, playStats } from './stats'
import { type AnyPart, FX_SET_NAMES, LOOK_SLOTS, partItems } from './look'

export type DrawRarity = 1 | 2 | 3
/** 一份奖品：稀有、史诗是一件，传说是一整套。id 是存下来的编号，不能改 */
export interface Prize { id: string; rarity: DrawRarity; items: { slot: AnyPart; id: string }[]; name: () => string }

export const POOL: Prize[] = (() => {
  const out = new Map<string, Prize>()
  // 头像框跟着整套送，不单独算
  for (const slot of [...LOOK_SLOTS, 'move', 'death', 'enter', 'accuse', 'accused', 'raise', 'sleep', 'plate', 'bubble', 'mvp', 'gift'] as const) for (const x of partItems(slot)) {
    if (x.unlock?.by !== 'draw') continue
    const { prize: id, rarity } = x.unlock, old = out.get(id)
    if (old) old.items.push({ slot, id: x.id })
    else out.set(id, { id, rarity, items: [{ slot, id: x.id }], name: FX_SET_NAMES[id] ?? x.name })
  }
  // 传说按出的先后排，新的在后面
  const sets = Object.keys(FX_SET_NAMES)
  return [...out.values()].sort((a, b) => b.rarity - a.rarity || sets.indexOf(a.id) - sets.indexOf(b.id))
})()
export const prizeOf = (id: string): Prize | undefined => POOL.find((p) => p.id === id)

/** 每抽的概率（百分之几） */
export const ODDS: Record<DrawRarity, number> = { 1: 82, 2: 15, 3: 3 }
/** 最多多少抽必出 */
export const EPIC_PITY = 10
export const LEGEND_PITY = 50
/** 抽到已经有的换几片碎片、兑换一份要几片 */
export const SHARDS: Record<DrawRarity, number> = { 1: 5, 2: 20, 3: 100 }
export const PRICE: Record<DrawRarity, number> = { 1: 10, 2: 40, 3: 200 }

/** 抽一次。rand 返回 0 到 1；sinceEpic、sinceLegend 是连着几抽没出史诗以上、没出传说。传说没集齐之前不重复 */
export function drawOne(rand: () => number, sinceEpic: number, sinceLegend: number, owned: ReadonlySet<string>): Prize {
  const x = rand() * 100
  const rarity: DrawRarity = x < ODDS[3] || sinceLegend + 1 >= LEGEND_PITY ? 3 : x < ODDS[3] + ODDS[2] || sinceEpic + 1 >= EPIC_PITY ? 2 : 1
  const all = POOL.filter((p) => p.rarity === rarity), fresh = rarity === 3 ? all.filter((p) => !owned.has(p.id)) : []
  const list = fresh.length ? fresh : all
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]
}

/** 每个账号都送的、玩一局或带一局给的 */
export const WELCOME_TICKETS = 20
/** 每个账号送一次的碎片，正好换一件传说（用户 2027 新年定的，新账号也送） */
export const WELCOME_SHARDS = 200
export const GAME_TICKETS = 1
export const MVP_TICKETS = 1
/** 每个新成就给几张：普通的、稀有的（最高一级也算稀有） */
export const BADGE_TICKETS = [1, 2] as const
/** 一天最多几张；太短、人太少的局不给（防刷） */
export const DAILY_TICKETS = 40
export const MIN_MINUTES = 10
export const MIN_PLAYERS = 5
/** 上线以前的局一次补上（局数、MVP、那时已经达成的成就），最多几张 */
export const OLD_TICKETS = 300
/** 这个时刻以后结束的局一局一局地给 */
export const DRAW_SINCE = Date.UTC(2026, 11, 31, 8)
const DAY = 86_400_000
/** 刚结束的几天里再算一遍：MVP 评选、AI 复盘是结束以后才有的 */
const SETTLE = 3 * DAY

/** 给过的券。id：new 是新手送的，old 是上线以前的，p: 开头是玩的局，h: 开头是带的局；at 是那一局结束的时刻 */
export interface TicketRow { id: string; at: number; n: number }

const badges = (l: { id: string; level: number }[]) => l.reduce((n, a) => n + BADGE_TICKETS[isRare(a.id, a.level) ? 1 : 0], 0)

/** 到那时一共达成了多少：有几级的，一级一级都算 */
function oldBadges(plays: PlayRecord[], hosted: HostedGame[]): number {
  if (!plays.length && !hosted.length) return 0
  const l = achievements(playStats(plays), hosted.length ? hostedStats(hosted) : null, plays)
  return badges(l.flatMap((a) => Array.from({ length: a.done ? a.level : 0 }, (_, i) => ({ id: a.id, level: i + 1 }))))
}

/** 要新加、要改多的券。只加不减：局被删了、改了，给过的不收回 */
export function ticketsDue(plays: PlayRecord[], hosted: HostedGame[], have: TicketRow[], now: number): TicketRow[] {
  const was = new Map(have.map((r) => [r.id, r.n])), counts = (players: number, minutes: number | undefined) => players >= MIN_PLAYERS && (minutes ?? MIN_MINUTES) >= MIN_MINUTES
  const mine = hosted.filter((g) => !g.hidden && g.winner)
  const games = [
    ...plays.filter((p) => counts(p.playerCount, p.perf?.minutes)).map((p) => ({ id: `p:${p.gameId}`, at: p.endedAt, base: GAME_TICKETS + (p.peerMvp || p.mvp?.length ? MVP_TICKETS : 0), fresh: () => badges(gameAchievements(plays, mine, p.gameId)) })),
    ...mine.filter((g) => counts(g.players, g.minutes)).map((g) => ({ id: `h:${g.id}`, at: g.savedAt, base: GAME_TICKETS, fresh: () => badges(hostGameAchievements(mine, g)) })),
  ].filter((g) => g.at <= now + DAY).sort((a, b) => a.at - b.at)
  const out: TicketRow[] = was.has('new') ? [] : [{ id: 'new', at: now, n: WELCOME_TICKETS }]
  const old = Math.min(OLD_TICKETS, games.filter((g) => g.at < DRAW_SINCE).reduce((n, g) => n + g.base, 0) + oldBadges(plays.filter((p) => p.endedAt < DRAW_SINCE), mine.filter((g) => g.savedAt < DRAW_SINCE)))
  if (old > (was.get('old') ?? 0)) out.push({ id: 'old', at: DRAW_SINCE, n: old })
  const days = new Map<number, number>(), day = (at: number) => Math.floor(at / DAY)
  for (const r of have) if (r.id !== 'old' && r.id !== 'new') days.set(day(r.at), (days.get(day(r.at)) ?? 0) + r.n)
  for (const g of games) {
    const got = was.get(g.id)
    if (g.at < DRAW_SINCE || (got !== undefined && g.at < now - SETTLE)) continue
    const used = days.get(day(g.at)) ?? 0, n = Math.min(g.base + g.fresh(), (got ?? 0) + Math.max(0, DAILY_TICKETS - used))
    if (got !== undefined && n <= got) continue
    out.push({ id: g.id, at: g.at, n })
    days.set(day(g.at), used + n - (got ?? 0))
  }
  return out
}

/** 抽卡页要的：还有几张券、几片碎片、有了哪些、离保底多远、最近几局各给了几张 */
export interface DrawState { tickets: number; shards: number; owned: string[]; sinceEpic: number; sinceLegend: number; recent: TicketRow[] }
/** 站长看的一个账号：穿着什么、抽过几次、有哪些（含兑换和送的）；tickets 是 null 的还没打开过抽卡页，券没补 */
export interface DrawReportRow { id: string; name: string; avatar?: string; drawn: number; tickets: number | null; shards: number; owned: string[] }
/** 抽到一份：shards 是已经有了换成的碎片 */
export interface Drawn { prize: string; shards?: number }
