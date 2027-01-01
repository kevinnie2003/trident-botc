// 年度总结的定稿：第一次打开时按战绩算好存进账号，以后换装扮、补局、改规则都不再变（用户 2026-12-31 定的）
import { fetchHosted, fetchPlays, fetchYear, saveYear, useAccount } from '../net/account'
import type { SavedYear } from '../game/community'
import { lookCounts } from './achievementRates'
import { fromYearCard, toYearCard } from './yearCard'
import { yearReview, type YearReview } from './yearReview'

export function toSaved(r: YearReview, avatar?: string): Pick<SavedYear, 'card' | 'mate'> {
  const p = r.partner
  return { card: toYearCard(r, avatar), ...(p ? { mate: {
    name: p.name, ...(p.avatar ? { avatar: p.avatar } : {}), games: p.games, same: [p.same.games, p.same.wins], against: [p.against.games, p.against.wins], evilWins: p.evilWins,
  } } : {}) }
}

export function fromSaved(s: SavedYear): YearReview {
  const m = s.mate
  return { ...fromYearCard(s.card), ...(m ? { partner: {
    id: '', name: m.name, avatar: m.avatar, games: m.games, same: { games: m.same[0], wins: m.same[1] }, against: { games: m.against[0], wins: m.against[1] }, evilWins: m.evilWins,
  } } : {}) }
}

/** 我的年度总结。没有对局的不存，是 null */
export async function loadYear(): Promise<SavedYear | null> {
  const kept = await fetchYear()
  if (kept.year) return kept.year
  // 带的局没取到也算没取到：以前当成没带过，说书人的图就少了一半
  const [plays, hosted, counts] = await Promise.all([fetchPlays(), fetchHosted(), lookCounts()])
  const r = yearReview(plays, hosted, counts), me = useAccount.getState().user
  if (!r.games && !r.host) return null
  const draft = toSaved(r, me?.avatar)
  // 存不上照样给看，下次打开再存；别的设备先存了的，用先存的那份
  const saved = await saveYear(draft).then((x) => x.year, () => null)
  return saved ?? { ...draft, name: me?.username ?? '', avatar: me?.avatar }
}
