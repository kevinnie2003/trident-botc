// 社区的赞和踩：帖子、回复都能点，再点一次取消，只能选一个
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import type { PostAuthor, Vote, Votes } from '../game/community'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { Face } from './FeedBlocks'

const label = (v: Vote, on: boolean) => (v === 1 ? on ? t('取消点赞') : t('点赞') : on ? t('取消点踩') : t('点踩'))

function Thumb({ v, on, size }: { v: Vote; on: boolean; size: number }) {
  const Icon = v === 1 ? ThumbsUp : ThumbsDown
  return <Icon aria-hidden size={size} strokeWidth={2.4} fill={on ? 'currentColor' : 'none'} fillOpacity={0.35} style={{ flexShrink: 0 }} />
}

const SIZES = { s: { icon: 15, font: 13, gap: 14 }, m: { icon: 18, font: 14, gap: 20 }, l: { icon: 23, font: 15, gap: 16 } }
/** 赞和踩两个按钮。s 是回复旁边的，m 是列表里的，l 是帖子页底下的 */
export function VoteButtons({ of, size = 'm', onVote }: { of: Votes; size?: keyof typeof SIZES; onVote: (v: Vote) => void }) {
  const z = SIZES[size]
  return (
    <div style={{ display: 'flex', gap: z.gap, flexShrink: 0 }}>
      {([1, -1] as const).map((v) => {
        const on = of.vote === v, n = v === 1 ? of.likes : of.dislikes
        return (
          <button key={v} aria-label={n ? `${label(v, on)} ${n}` : label(v, on)} aria-pressed={on} onClick={() => onVote(v)} style={{
            display: 'flex', alignItems: 'center', justifyContent: size === 's' ? 'flex-end' : undefined, gap: 5, ...rounded(z.font, on ? 900 : 700), padding: '7px 0', minWidth: 26, color: on || size === 'l' ? 'var(--ink)' : 'var(--muted)',
          }}><Thumb v={v} on={on} size={z.icon} />{n ?? null}</button>
        )
      })}
    </div>
  )
}

/** 谁点了赞，谁都看得到；踩只有总数。先写前两个人，点开列全部 */
export function Likers({ list = [], total = 0, small = false }: { list?: readonly PostAuthor[]; total?: number; /** 每条回复旁边的，只写名字 */ small?: boolean }) {
  const [all, setAll] = useState(false)
  if (!list.length) return null
  const n = Math.max(total, list.length), few = n <= 2
  const names = (l: readonly PostAuthor[]) => l.map((p) => p.name).join(t('、'))
  const text = few || (small && all) ? t('{names} 赞过', { names: names(list) }) : t('{names} 等 {n} 人赞过', { names: names(list.slice(0, 2)), n })
  const dim: React.CSSProperties = { ...rounded(small ? 13 : 14, 600), color: 'var(--muted)', lineHeight: 1.5, textAlign: 'left', minWidth: 0, overflowWrap: 'anywhere' }
  if (small) return few || all ? <span style={dim}>{text}</span> : <button onClick={() => setAll(true)} style={{ ...dim, padding: 0 }}>{text}</button>
  if (all) {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '9px 14px' }}>
        {list.map((p) => <span key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, ...rounded(14, 700) }}><Face author={p} size={24} />{p.name}</span>)}
        <span style={dim}>{n > list.length ? t('等 {n} 人赞过', { n }) : t('赞过')}</span>
      </div>
    )
  }
  return (
    <button onClick={() => setAll(true)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: 0, alignSelf: 'flex-start', maxWidth: '100%' }}>
      <span style={{ display: 'flex', flexShrink: 0 }}>{list.slice(0, 3).map((p, i) => <span key={p.name} style={{ marginLeft: i ? -7 : 0, borderRadius: '50%', background: 'var(--paper)', border: '2px solid var(--paper)', display: 'flex' }}><Face author={p} size={24} /></span>)}</span>
      <span style={dim}>{text}</span>
    </button>
  )
}

/** 只显示有几个（装扮的格子上） */
export function VoteCounts({ of }: { of: Votes }) {
  return (<>{([1, -1] as const).map((v) => {
    const n = v === 1 ? of.likes : of.dislikes
    return n ? <span key={v} style={{ display: 'flex', alignItems: 'center', gap: 4, color: of.vote === v ? 'var(--ink)' : undefined }}><Thumb v={v} on={of.vote === v} size={14} />{n}</span> : null
  })}</>)
}
