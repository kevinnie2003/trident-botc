// 白天的提名和投票结果同步给玩家（player/DayView.tsx 画）：说书人的投票页选好人就是提名，点了投票多出结果。只发公开的
import { cardIs, seatIs } from '../game/rules'
import { disablingTag } from '../game/sourceTags'
import { isTravelerSeat } from '../game/traveler'
import { dayState, type DayState } from '../game/voting'
import type { GameState } from '../game/store'
import type { Trial } from './protocol'

const GRINDER = '街头风琴手' // i18n-ignore 角色名
type Table = Pick<GameState, 'gameState' | 'gameWinner' | 'gameID' | 'allLogs' | 'voteDraft' | 'aliveCount' | 'playersAssignedCharacters' | 'playersStates' | 'playersIsAlive' | 'travelers' | 'characters' | 'playableCharacters'>

/** 闭着眼投票、票数保密的时候：街头风琴手活着、没醉酒中毒。结果不能发出去 */
export const secretVote = (s: Table) => s.playersAssignedCharacters.some((c, i) => {
  const states = s.playersStates[i] ?? []
  return s.playersIsAlive[i] !== false && (cardIs(c, GRINDER) || seatIs(c, states, GRINDER)) && !states.some((r) => disablingTag(r) === 'impaired')
})

/** 今天最后一次投票的结果 */
export function voteTrial(d: DayState): Trial | null {
  const i = d.votes.length - 1, v = d.votes[i]
  if (!v) return null
  const result = v.exile ? (v.votes >= v.need ? 'up' : 'low') : d.block === i || d.executed === v.to ? 'up' : d.tied.includes(i) ? 'tie' : v.votes < v.need ? 'low' : 'less'
  return {
    from: v.from, to: v.to, ...(v.exile ? { exile: true } : {}),
    votes: [...new Set(v.voters.map((x) => x.seat).filter((n) => n >= 0 && n < 21))], count: v.votes, need: v.need, result,
  }
}

/** 现在谁站在处决台上（座位），null 是没有人；夜里、票数保密时是 -1，不公开 */
function blockSeat(s: Table): number | null {
  if (s.gameState !== 2 || s.gameWinner || secretVote(s)) return -1
  const d = dayState(s.allLogs, s.aliveCount, s.playersAssignedCharacters.length)
  return d.votes[d.block]?.to ?? null
}

/** 处决台上的人变了没有：返回 undefined 是不用发 */
export function blockTracker() {
  let seen: unknown[] = [], last: number | null = -1
  return (s: Table, fresh = false): number | null | undefined => {
    const now = [s.allLogs, s.gameState, s.gameWinner, s.playersStates, s.playersIsAlive, s.playersAssignedCharacters]
    if (!fresh && now.every((x, i) => x === seen[i])) return undefined
    seen = now
    const next = blockSeat(s)
    if (!fresh && next === last) return undefined
    last = next
    return next
  }
}

/** 跟着这一局算要不要发：返回 undefined 是不用发，null 是撤下 */
export function trialTracker() {
  let n = 0, last = 'null', game = '', logs: unknown, draft: unknown, day = false
  return (s: Table, fresh = false): Trial | null | undefined => {
    const isDay = s.gameState === 2 && !s.gameWinner
    if (!fresh && s.allLogs === logs && s.voteDraft === draft && isDay === day && s.gameID === game) return undefined
    const other = s.gameID !== game
    ;[logs, draft, day, game] = [s.allLogs, s.voteDraft, isDay, s.gameID]
    const today = isDay ? dayState(s.allLogs, s.aliveCount, s.playersAssignedCharacters.length) : null, count = today?.votes.length ?? 0
    const { from, to } = s.voteDraft
    let next: Trial | null | undefined
    if (isDay && from >= 0 && to >= 0) {
      next = { from, to, ...(to < s.playersAssignedCharacters.length && isTravelerSeat(s, to) ? { exile: true } : {}) }
      // 正在投的这次还没记下来：记录和清空草稿分两步写也认得出是新的一次
      n = Math.min(n, count)
    } else {
      const added = count > n && !other
      next = today && (added || fresh) && !secretVote(s) ? voteTrial(today) : added || fresh || count < n || other || last.includes('from') && !last.includes('votes') ? null : undefined
      n = count
    }
    if (next === undefined || (!fresh && JSON.stringify(next) === last)) return undefined
    last = JSON.stringify(next)
    return next
  }
}
