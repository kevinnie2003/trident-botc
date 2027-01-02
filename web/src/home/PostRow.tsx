// 社区列表里的一条：头像在左，别的对齐在右，一条条用细线分开
import type { PostSummary, Vote } from '../game/community'
import { isLook } from '../account/look'
import { listTimeText } from '../online/gameTime'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { MessageCircle } from 'lucide-react'
import { t } from '../i18n'
import { Blocks, Face } from './FeedBlocks'
import { clamp, GreyTag, KINDS, oneLine, RoleBadge } from './PostParts'
import { VoteButtons } from './Votes'

interface Props {
  post: PostSummary
  /** 管理员看到的藏起来的帖子多半是别人的，写“已隐藏”；写的人自己看到“已隐藏，仅自己可见” */
  admin: boolean
  /** 右上角写类别：只看一类的时候不写 */
  kind: boolean
  /** 电脑上右边正开着这一条 */
  on: boolean
  first: boolean
  onOpen: () => void
  onPeek: () => void
  onVote: (v: Vote) => void
  onJoin: () => void
  onShare: () => void
}

/** 整条点了都是打开帖子；里面的按钮各做各的。标题是真的按钮，键盘也能选中 */
export function PostRow({ post: p, admin, kind, on, first, onOpen, onPeek, onVote, onJoin, onShare }: Props) {
  const only = (work: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); work() }
  const meetOver = !!p.meet && p.meet.when < Date.now() - 3 * 3600_000
  const join = !p.meet || p.mine || meetOver || (!p.in && p.joined >= p.meet.need) ? null
    : p.in ? <span style={{ ...rounded(14, 800), color: 'var(--muted)', flexShrink: 0 }}>{t('已报名')}</span>
      : <button onClick={only(onJoin)} style={{ ...rounded(14.5, 900), height: 34, padding: '0 16px', borderRadius: 999, background: 'var(--accent)', color: 'var(--accentInk)', flexShrink: 0 }}>{t('报名')}</button>
  const face = <Face author={p.author} size={42} />
  return (
    <article className="post-row" aria-current={on || undefined} onClick={onOpen} style={{ display: 'flex', gap: 12, padding: '17px 16px 9px', borderTop: first ? undefined : '1px solid var(--line)', cursor: 'pointer' }}>
      <div style={{ flexShrink: 0 }}>{isLook(p.author.avatar) ? <button aria-label={p.author.name} onClick={only(onPeek)} style={{ padding: 0, borderRadius: '50%', display: 'flex' }}>{face}</button> : face}</div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <span style={{ ...rounded(15, 800), ...oneLine }}>{p.author.name}</span>
          <RoleBadge role={p.author.role} />
          <span style={{ ...rounded(13, 600), color: 'var(--muted)', flexShrink: 0 }}>{listTimeText(p.at)}</span>
          <span style={{ flex: 1 }} />
          {p.hidden ? <GreyTag red text={admin ? t('已隐藏') : t('已隐藏，仅自己可见')} /> : null}
          {p.pinned ? <span style={{ ...rounded(13, 700), color: 'var(--muted)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 3 }}><SFIcon name="pin" size={12} weight="bold" />{t('置顶##标签')}</span>
            : kind ? <span style={{ ...rounded(13, 700), color: 'var(--muted)', flexShrink: 0 }}>{KINDS[p.kind].name}</span> : null}
        </div>
        <button onClick={only(onOpen)} style={{ ...rounded(17, 800), lineHeight: 1.4, textAlign: 'left', padding: 0, marginTop: -2, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{p.title}</button>
        {p.text ? <div style={{ ...rounded(15, 500), lineHeight: 1.55, color: 'color-mix(in srgb, var(--ink) 76%, var(--paper))', marginTop: -3, overflowWrap: 'anywhere', ...clamp(3) }}>{p.text}</div> : null}
        <Blocks post={p} meetRight={join} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, color: 'var(--muted)' }}>
          <div onClick={(e) => e.stopPropagation()}><VoteButtons of={p} onVote={onVote} /></div>
          <span aria-label={t('{n} 条回复', { n: p.comments })} style={{ ...rounded(14, 700), display: 'flex', alignItems: 'center', gap: 5, padding: '7px 0' }}><MessageCircle aria-hidden size={18} strokeWidth={2.4} />{p.comments || null}</span>
          <span style={{ flex: 1 }} />
          <button aria-label={t('分享')} onClick={only(onShare)} style={{ padding: 7, marginRight: -7, color: 'var(--muted)', display: 'flex' }}><SFIcon name="square.and.arrow.up" size={17} weight="bold" /></button>
        </div>
      </div>
    </article>
  )
}
