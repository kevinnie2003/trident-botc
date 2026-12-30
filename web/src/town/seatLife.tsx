// 座位上的死活怎么画：按大家以为的画（说书人报存活人数、问票时照着念），假死、活尸另外写出来（game/life.ts）
import { useGame } from '../game/store'
import { seemOf, seenAlive, type Seem } from '../game/life'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

/** 大家以为他活着没有；还没有这个座位的死活时算活着 */
export const useSeen = (index: number): boolean => useGame((s) => (index < s.playersIsAlive.length ? seenAlive(s.playersIsAlive, s.seemSeats)[index] : true))
export const useSeem = (index: number): Seem | null => useGame((s) => seemOf(s.playersIsAlive, s.seemSeats, index))
export const seemText = (k: Seem | null): string => (k === 'fake' ? t('假死') : k ? t('活尸') : '')

/** 图标上的“假死”“活尸” */
export function SeemBadge({ kind, size = 12 }: { kind: Seem; size?: number }) {
  return (
    <span style={{ ...rounded(size, 900), lineHeight: 1, padding: `${size * 0.3}px ${size * 0.55}px`, borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(0,0,0,.35)' }}>{seemText(kind)}</span>
  )
}
