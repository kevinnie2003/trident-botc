// “接着唤醒另一个人”（game/nightFollow.ts）要看的东西：场上的情况，和今晚各人在手机上选了谁
import { useGame } from '../game/store'
import { nightOrder, tonight, tonightFacts } from '../game/nightOrder'
import { isNight } from '../game/rules'
import { followedTonight, followKey, followSteps, notFollowed, type FollowStep, type FollowTable } from '../game/nightFollow'
import { useHost } from '../net/host'
import type { GameLogEntry, OrderInfo } from '../game/types'
import { create } from 'zustand'
import { game } from '../game/store'

type S = ReturnType<typeof useGame.getState>
type H = ReturnType<typeof useHost.getState>

function tableOf(s: Pick<S, 'playersAssignedCharacters' | 'playersStates' | 'playersIsAlive' | 'allLogs' | 'gameState' | 'playableCharacters'>, h: Pick<H, 'messages' | 'room'>): FollowTable {
  const { died, today, night, executed } = tonightFacts(s.allLogs)
  return {
    cards: s.playableCharacters, seats: s.playersAssignedCharacters, states: s.playersStates, alive: s.playersIsAlive, died, today, night, executed, firstNight: s.gameState === 1,
    picksOf: (seat) => {
      const m = h.messages.findLast((x) => x.seat === seat && x.kind === 'choose' && !x.cancelled && !x.step?.startsWith('f-') && x.phase === h.room?.phase && (x.picks || x.rolePicks || x.skipped))
      return m && { seats: m.picks ?? [], roles: m.rolePicks ?? [] }
    },
  }
}

/** 点了“跳过”的：按这一局、第几夜记 */
const useSkips = create(() => ({ keys: [] as string[] }))
const nightKey = (logs: readonly GameLogEntry[]) => `${game().gameID}|${logs.filter((l) => l.type === 9 || l.type === 11).length}|`
export const skipFollow = (role: string) => useSkips.setState((s) => ({ keys: [...s.keys, nightKey(game().allLogs) + role] }))
function doneTonight(logs: GameLogEntry[], skips: readonly string[]) {
  const done = followedTonight(logs), head = nightKey(logs)
  for (const k of skips) if (k.startsWith(head)) done.add(followKey(k.slice(head.length), -1))
  return done
}

/** 夜里才有；白天、看另一张顺序时是 null */
export function useFollow(): { table: FollowTable; done: Set<string> } | null {
  const playersAssignedCharacters = useGame((s) => s.playersAssignedCharacters)
  const playersStates = useGame((s) => s.playersStates)
  const playersIsAlive = useGame((s) => s.playersIsAlive)
  const allLogs = useGame((s) => s.allLogs)
  const gameState = useGame((s) => s.gameState)
  const firstNight = useGame((s) => s.firstNightOrder)
  const messages = useHost((s) => s.messages)
  const skips = useSkips((s) => s.keys)
  const playableCharacters = useGame((s) => s.playableCharacters)
  const room = useHost((s) => s.room)
  if (!isNight(gameState) || firstNight !== (gameState === 1)) return null
  return { table: tableOf({ playersAssignedCharacters, playersStates, playersIsAlive, allLogs, gameState, playableCharacters }, { messages, room }), done: doneTonight(allLogs, skips) }
}

/** 天亮前：这一行其实是唤醒别人的（国王、落难少女），和还没告知的那些 */
export function leftToFollow(): { only: (r: OrderInfo) => boolean; left: { row: OrderInfo; follow: FollowStep }[] } {
  const s = useGame.getState()
  if (!isNight(s.gameState)) return { only: () => false, left: [] }
  const table = tableOf(s, useHost.getState()), done = doneTonight(s.allLogs, useSkips.getState().keys)
  const used = done.size > 0 || tonight(s.allLogs).woken.size > 0
  return {
    only: (r) => followSteps(r, table).some((x) => x.only),
    left: used ? notFollowed(nightOrder(s.playersAssignedCharacters, s.playableCharacters, table.firstNight).night, done, table) : [],
  }
}
