// 一个成就是哪一局达成的：战绩里不存，点开成就时现找（从旧到新一局局加上去，第一次到了这一级的那一局）。测试在 stats.test.ts
import type { HostedGame, PlayRecord } from '../net/protocol'
import { achievementLevel } from './achievements'

/** 玩的一局或者带的一局，at 是什么时候结束的 */
export type Unlock = { at: number; play: PlayRecord; hosted?: undefined } | { at: number; hosted: HostedGame; play?: undefined }

/** 从旧到新排好：同一时间的先算带的局（gameAchievements 也是这么算的）。plays、hosted 从新到旧 */
function timeline(plays: PlayRecord[], hosted: HostedGame[]): Unlock[] {
  return [
    ...[...hosted].reverse().map((g): Unlock => ({ at: g.savedAt, hosted: g })),
    ...[...plays].reverse().map((p): Unlock => ({ at: p.endedAt, play: p })),
  ].sort((a, b) => a.at - b.at)
}

/** 第 1 级到第 level 级各是哪一局达成的。成就只会越来越高，所以对半找，几千局也很快 */
export function unlocksOf(id: string, level: number, plays: PlayRecord[], hosted: HostedGame[]): (Unlock | null)[] {
  const all = timeline(plays, hosted)
  const known = new Map<number, number>()
  const after = (n: number): number => {
    let l = known.get(n)
    if (l === undefined) {
      const upto = all.slice(0, n).reverse()
      l = achievementLevel(id, upto.flatMap((u) => u.play ?? []), upto.flatMap((u) => u.hosted ?? []))
      known.set(n, l)
    }
    return l
  }
  return Array.from({ length: level }, (_, i) => {
    let lo = 1, hi = all.length
    if (!hi || after(hi) <= i) return null
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (after(mid) > i) hi = mid
      else lo = mid + 1
    }
    return all[lo - 1]
  })
}
