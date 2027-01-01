// 结算页的“本局道具”：谁扔得最多、谁被扔得最多、决斗谁赢得最多。中转记次数、结束时算好发给大家，网页只管画。
// 只数次数，不进战绩和成就。击掌、干杯、决斗不算扔，鲜花、烟花这些也算“被扔”
import type { GiftKind } from './protocol'

/** 中转记的次数，键是座位口令（说书人是 HOST_KEY）：结束前换了座位、换了手机也还是这个人的 */
export interface GiftCount { by: Record<string, Partial<Record<GiftKind, number>>>; to: Record<string, Partial<Record<GiftKind, number>>>; duel: Record<string, number> }
export const HOST_KEY = 'host'
/** 次数最多的人：座位从 0 开始，21 是说书人，一样多的都在。what 是排第一的人扔（被扔）得最多的那样 */
export interface GiftTop { seats: number[]; n: number; what?: GiftKind }
export interface GiftTally { by?: GiftTop; to?: GiftTop; duel?: GiftTop }

const add = (rec: GiftCount['by'], key: string, what: GiftKind) => { const m = (rec[key] ??= {}); m[what] = (m[what] ?? 0) + 1 }
/** 扔了一个：by 是谁扔的，to 是砸到了谁（弹力球弹到的人、回旋镖飞回来砸到的自己也算） */
export function countThrow(c: GiftCount, by: string, to: string[], what: GiftKind) {
  add(c.by, by, what)
  for (const t of to) add(c.to, t, what)
}
export const countDuel = (c: GiftCount, winner: string) => { c.duel[winner] = (c.duel[winner] ?? 0) + 1 }
/** 同一个人换了口令：次数挪过去 */
export function renameCount(c: GiftCount | undefined, from: string, to: string) {
  if (!c || from === to) return
  for (const rec of [c.by, c.to]) for (const [what, n] of Object.entries(rec[from] ?? {})) { const m = (rec[to] ??= {}); m[what as GiftKind] = (m[what as GiftKind] ?? 0) + n }
  if (c.duel[from]) c.duel[to] = (c.duel[to] ?? 0) + c.duel[from]
  delete c.by[from]; delete c.to[from]; delete c.duel[from]
}

const sum = (m: Partial<Record<GiftKind, number>>) => Object.values(m).reduce((a, b) => a + b, 0)
/** seatOf：这个口令坐几号，不在这一局的人是 -1。一个座位坐两个人的合起来算 */
export function tallyOf(c: GiftCount | undefined, seatOf: (key: string) => number): GiftTally | undefined {
  if (!c) return undefined
  const top = (rec: Record<string, Partial<Record<GiftKind, number>> | number>): GiftTop | undefined => {
    const seats = new Map<number, { n: number; kinds: Partial<Record<GiftKind, number>> }>()
    for (const [key, v] of Object.entries(rec)) {
      const seat = seatOf(key)
      if (seat < 0) continue
      const s = seats.get(seat) ?? { n: 0, kinds: {} }
      s.n += typeof v === 'number' ? v : sum(v)
      if (typeof v !== 'number') for (const [what, n] of Object.entries(v)) s.kinds[what as GiftKind] = (s.kinds[what as GiftKind] ?? 0) + n
      seats.set(seat, s)
    }
    const n = Math.max(0, ...[...seats.values()].map((s) => s.n))
    if (!n) return undefined
    const best = [...seats].filter(([, s]) => s.n === n).sort(([a], [b]) => a - b)
    const what = Object.entries(best[0][1].kinds).sort(([, a], [, b]) => b - a)[0]?.[0] as GiftKind | undefined
    return { seats: best.map(([seat]) => seat), n, ...(what ? { what } : {}) }
  }
  const by = top(c.by), to = top(c.to), duel = top(c.duel)
  return by || to || duel ? { ...(by ? { by } : {}), ...(to ? { to } : {}), ...(duel ? { duel } : {}) } : undefined
}
