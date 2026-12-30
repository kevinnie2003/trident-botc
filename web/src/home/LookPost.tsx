// 社区里和装扮有关的：晒装扮的格子、点赞、穿同款，点头像看全身
import { Maximize2 } from 'lucide-react'
import { useState } from 'react'
import { LazyLook, LazyZoom } from '../account/LazyAvatar'
import type { PostAuthor, PostSummary } from '../game/community'
import { useBackLayer } from '../ui/backLayer'
import { AccentButton } from '../ui/HomeKit'
import { rounded } from '../ui/kit'
import { lazyPart } from '../ui/lazyPart'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { oneLine, RoleBadge } from './PostParts'

/** 装扮页带着成就表，用到才下载 */
export const LazyWardrobe = lazyPart<{ onClose: () => void; outfit?: string }>(() => import('../account/Wardrobe').then((m) => m.Wardrobe))

/** “装扮”一类的列表：一格一个人 */
export function LookGrid({ posts, onOpen }: { posts: PostSummary[]; onOpen: (id: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
      {posts.map((p) => (
        <button key={p.id} onClick={() => onOpen(p.id)} style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: 10, borderRadius: 20, background: 'var(--paper)', color: 'var(--ink)', textAlign: 'left', minWidth: 0 }}>
          <span className="look-fill" style={{ width: '100%', aspectRatio: '1 / 1.43', borderRadius: 14, overflow: 'hidden', display: 'block' }}>{p.look ? <LazyLook code={p.look} size={150} radius={14} /> : null}</span>
          <span style={{ ...rounded(15, 900), ...oneLine, width: '100%', padding: '0 3px', boxSizing: 'border-box' }}>{p.title}</span>
          <span style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '0 3px 3px', boxSizing: 'border-box', ...rounded(13, 700), color: 'var(--muted)' }}>
            <span style={{ ...oneLine, flex: 1, minWidth: 0 }}>{p.author.name}</span>
            <SFIcon name={p.liked ? 'heart.fill' : 'heart'} size={14} weight="bold" color={p.liked ? 'var(--warningRed)' : undefined} />{p.likes ?? 0}
          </span>
        </button>
      ))}
    </div>
  )
}

export function LikeButton({ n, on, onClick }: { n: number; on: boolean; onClick: () => void }) {
  return (
    <button aria-label={on ? t('取消点赞') : t('点赞')} aria-pressed={on} onClick={onClick} style={{ ...rounded(16, 900), flex: 1, height: 46, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'var(--panel2)', color: 'var(--ink)' }}>
      <SFIcon name={on ? 'heart.fill' : 'heart'} size={19} weight="bold" color={on ? 'var(--warningRed)' : undefined} />{n || t('点赞')}
    </button>
  )
}

/** 穿同款：打开装扮页，衣服、帽子这些换成他的，脸和头发还是自己的；没解锁的写着怎么解锁 */
export function TryOn({ code, askLogin }: { code: string; askLogin?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <AccentButton onClick={() => { if (askLogin) askLogin(); else setOpen(true) }} style={{ flex: 1, height: 46, borderRadius: 999 }}><SFIcon name="tshirt" size={18} weight="bold" />{t('穿同款')}</AccentButton>
      {open ? <LazyWardrobe outfit={code} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** 点头像：看全身 */
export function LookPeek({ author, mine = false, onClose, onFriend, askLogin }: { author: PostAuthor; mine?: boolean; onClose: () => void; onFriend?: () => void; askLogin?: () => void }) {
  useBackLayer(true, onClose)
  const [big, setBig] = useState(false)
  return (
    <div role="dialog" aria-label={author.name} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 190, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'rgba(0,0,0,.5)' }}>
      <div className="st-raised" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: 'min(100%, 320px)', boxSizing: 'border-box', padding: 20, borderRadius: 28, background: 'var(--paper)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, animation: 'st-rise .3s cubic-bezier(.2,.8,.2,1)' }}>
        <button data-close aria-label={t('关闭')} onClick={onClose} style={{ position: 'absolute', right: 12, top: 12, zIndex: 1, width: 36, height: 36, borderRadius: '50%', background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SFIcon name="xmark" size={15} weight="bold" /></button>
        <button aria-label={t('全屏查看')} onClick={() => setBig(true)} style={{ position: 'relative', padding: 0, borderRadius: 20, cursor: 'zoom-in' }}>
          <LazyLook live code={author.avatar!} size={220} radius={20} />
          <span style={{ position: 'absolute', right: 8, bottom: 8, width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.45)', color: '#fff' }}><Maximize2 size={14} strokeWidth={2.6} /></span>
        </button>
        {big ? <LazyZoom avatar={author.avatar} name={author.name} onClose={() => setBig(false)} /> : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: '100%' }}><span style={{ ...rounded(20, 900), ...oneLine }}>{author.name}</span><RoleBadge role={author.role} /></div>
        {mine ? null : (
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            {onFriend ? <button onClick={onFriend} style={{ ...rounded(16, 900), flex: 1, height: 46, borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }}>{t('加好友')}</button> : null}
            <TryOn code={author.avatar!} askLogin={askLogin} />
          </div>
        )}
      </div>
    </div>
  )
}
