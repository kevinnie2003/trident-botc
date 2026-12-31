// 谁复活了：中转只发现在谁死着，手机自己记下每个阶段刚开始时谁死着，换阶段时比一比。只用公开的存活情况
import { phaseOrder } from '../game/phase'

export interface DeadLog { code: string; /** 几个座位：有人离开、加入后座位号会变，不能接着比 */ seats: number; phase: string; /** 这个阶段几点开始的（毫秒） */ at: number; /** 这个阶段刚开始时死着的 */ now: number[]; /** 上个阶段刚开始时死着的 */ before: number[] }

const deadSeats = (alive: boolean[]) => alive.flatMap((x, i) => (x ? [] : [i]))
const step = (phase: string) => { const at = phaseOrder(phase); return at ? at.n * 2 + (at.night ? 0 : 1) : 0 }
/** 紧挨着的下一个阶段：断线错过几个阶段、说书人退回去的不比 */
const follows = (a: string, b: string) => step(a) > 0 && step(b) === step(a) + 1

/** 换阶段后，说书人那边的死活隔一会儿才到，这段时间里到的都算“刚开始时” */
const SETTLE_MS = 3000

export function trackDead(log: DeadLog | null, code: string, phase: string, alive: boolean[], time: number): DeadLog {
  const dead = deadSeats(alive), seats = alive.length
  if (log?.code !== code || log.seats !== seats) return { code, seats, phase, at: time, now: dead, before: [] }
  if (log.phase !== phase) return { code, seats, phase, at: time, now: dead, before: follows(log.phase, phase) ? log.now : [] }
  return time - log.at < SETTLE_MS && log.now.join() !== dead.join() ? { ...log, now: dead } : log
}

/** 上个阶段死着、现在活着的 */
export const revivedOf = (log: DeadLog | null, code: string, phase: string, alive: boolean[]): number[] =>
  log?.code === code && log.phase === phase && log.seats === alive.length ? log.before.filter((s) => alive[s]) : []

const KEY = 'RoomPhaseDead'
export function readDeadLog(): DeadLog | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as DeadLog | null
    return v && Array.isArray(v.now) && Array.isArray(v.before) ? v : null
  } catch { return null }
}
export function writeDeadLog(v: DeadLog) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 存不了就算了 */ }
}
