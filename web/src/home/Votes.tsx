// 社区的赞和踩：帖子、回复都能点，再点一次取消，只能选一个
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import type { Vote, Votes } from '../game/community'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

const label = (v: Vote, on: boolean) => (v === 1 ? on ? t('取消点赞') : t('点赞') : on ? t('取消点踩') : t('点踩'))

function Thumb({ v, on, size }: { v: Vote; on: boolean; size: number }) {
  const Icon = v === 1 ? ThumbsUp : ThumbsDown
  return <Icon aria-hidden size={size} strokeWidth={2.4} fill={on ? 'currentColor' : 'none'} fillOpacity={0.35} style={{ flexShrink: 0 }} />
}

/** 帖子下面的两个大按钮；small 是每条回复下面的 */
export function VoteButtons({ of, small = false, onVote }: { of: Votes; small?: boolean; onVote: (v: Vote) => void }) {
  return (
    <div style={{ display: 'flex', gap: small ? 14 : 8, flexShrink: 0 }}>
      {([1, -1] as const).map((v) => {
        const on = of.vote === v, n = v === 1 ? of.likes : of.dislikes
        return (
          <button key={v} aria-label={n ? `${label(v, on)} ${n}` : label(v, on)} aria-pressed={on} onClick={() => onVote(v)} style={{
            display: 'flex', alignItems: 'center', justifyContent: small ? 'flex-start' : 'center', gap: small ? 5 : 7,
            ...(small ? { ...rounded(13, on ? 900 : 700), padding: '4px 0', minWidth: 24, color: on ? 'var(--ink)' : 'var(--muted)' }
              : { ...rounded(15.5, 900), height: 46, minWidth: 62, padding: '0 16px', borderRadius: 999, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)' }),
          }}><Thumb v={v} on={on} size={small ? 15 : 19} />{n ?? null}</button>
        )
      })}
    </div>
  )
}

/** 列表里只显示有几个，点进帖子才能点 */
export function VoteCounts({ of }: { of: Votes }) {
  return (<>{([1, -1] as const).map((v) => {
    const n = v === 1 ? of.likes : of.dislikes
    return n ? <span key={v} style={{ display: 'flex', alignItems: 'center', gap: 4, color: of.vote === v ? 'var(--ink)' : undefined }}><Thumb v={v} on={of.vote === v} size={14} />{n}</span> : null
  })}</>)
}
