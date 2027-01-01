// 线上局，说书人这边：玩家自己提的名、举的手记进提名投票页（voteDraft），今天谁提过名告诉中转
import { nominateFrom, nominateTo } from '../game/nominate'
import { useGame, type GameState } from '../game/store'
import { dayState } from '../game/voting'
import type { ClientMessage, RoomInfo } from './protocol'
import type { OpenNoms, Poll } from './remote'

/** 今天提过名的、被提名过的。流放不算 */
export function nomsToday(s: Pick<GameState, 'allLogs' | 'aliveCount' | 'playersAssignedCharacters'>): OpenNoms {
  const votes = dayState(s.allLogs, s.aliveCount, s.playersAssignedCharacters.length).votes.filter((v) => !v.exile)
  return { from: [...new Set(votes.map((v) => v.from))], to: [...new Set(votes.map((v) => v.to))] }
}

/** 玩家提名了：没有正在记票的才收，和说书人自己点的一样 */
export function takeNomination(from: number, to: number): boolean {
  const s = useGame.getState(), n = s.playersAssignedCharacters.length, used = nomsToday(s)
  if (s.gameState !== 2 || s.gameWinner || s.voteDraft.to >= 0 || from < 0 || from >= n || !(to < n || to === 21) || used.from.includes(from) || used.to.includes(to)) return false
  nominateFrom(from)
  nominateTo(to)
  return true
}

/** 计票时玩家举手、放下：换掉草稿里的座位，说书人加的票（21 号、加减票）留着。手没变过就不动，说书人改过的才留得住 */
export function pollFollower() {
  let start = 0, last = ''
  return (poll: Poll | undefined) => {
    if (!poll) { start = 0; last = ''; return }
    const key = [...poll.hands].sort((a, b) => a - b).join()
    if (poll.start === start && key === last) return
    start = poll.start
    last = key
    useGame.setState((s) => (s.voteDraft.to === poll.to ? { voteDraft: { ...s.voteDraft, votes: [...poll.hands, ...s.voteDraft.votes.filter((v) => v >= 21)] } } : {}))
  }
}

/** 开放着提名：记录变了就把今天提过名的重新告诉中转。返回要发的消息 */
export function nomsToSend(room: RoomInfo | null): ClientMessage | null {
  const open = room?.remote?.noms
  if (!open) return null
  const now = nomsToday(useGame.getState()), same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x))
  return same(open.from, now.from) && same(open.to, now.to) ? null : { type: 'noms', noms: now }
}
