// 每个成就有百分之几的玩家达成了（中转按所有有战绩的账号算，relay/src/achievementRates.ts）。读不到就不显示
import { create } from 'zustand'
import type { AchievementRates } from '../net/protocol'
import { accountToken, fetchAchievementRates } from '../net/account'

const useRates = create<{ rates: AchievementRates | null }>(() => ({ rates: null }))
let loadedAt = 0
/** 打开有成就的界面时叫一次，10 分钟内不重复读；没登录的不读 */
export function loadRates() {
  if (!accountToken() || Date.now() - loadedAt < 600_000) return
  loadedAt = Date.now()
  fetchAchievementRates().then((rates) => useRates.setState({ rates }), () => { loadedAt = 0 })
}

/** 每件装扮有几人解锁（年度总结挑哪几件用）；读不到、太慢就算了 */
export function lookCounts(): Promise<Record<string, number> | undefined> {
  const kept = useRates.getState().rates?.looks
  if (kept) return Promise.resolve(kept)
  return Promise.race([
    fetchAchievementRates().then((rates) => { useRates.setState({ rates }); return rates.looks }, () => undefined),
    new Promise<undefined>((r) => setTimeout(() => r(undefined), 5000)),
  ])
}

/** 写成“12%”。mine：我自己达成了，刚达成、中转还没重新算的也至少有我一个 */
export function rateText(rates: AchievementRates, id: string, level: number, mine: boolean): string {
  const n = Math.max(rates.done[id]?.[level - 1] ?? 0, mine ? 1 : 0)
  if (!n || !rates.players) return '0%'
  const pct = Math.min(100, (n / rates.players) * 100)
  if (pct < 1) return '<1%'
  return `${pct < 100 ? Math.min(99, Math.round(pct)) : 100}%`
}

/** 达成第 level 级的玩家占百分之几；还没读到是空的 */
export function useRate(id: string): (level: number, mine: boolean) => string {
  const rates = useRates((s) => s.rates)
  return (level, mine) => (rates?.players ? rateText(rates, id, level, mine) : '')
}
