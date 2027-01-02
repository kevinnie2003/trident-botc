// 社区帖子里共用的几块：类别、身份标、一局的结果、剧本，首页、发帖和社区都用。社区自己的版式在 FeedBlocks.tsx
import { useEffect, useState } from 'react'
import { POST_KINDS, type CommunityRole, type GameCard, type MeetInfo, type PostKind, type PostSummary } from '../game/community'
import { reviewOpen, reviewTucked } from '../account/yearReviewOpen'
import type { LibraryEntry } from '../game/scriptLibrary'
import { teamInk } from '../game/teams'
import { fetchLibrary } from '../net/library'
import { LibraryCover } from '../screens/LibraryCover'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { isEnglish, locale, t } from '../i18n'

export const KINDS: Record<PostKind, { name: string; icon: string; color: string }> = {
  meet: { name: t('组局'), icon: 'person.2', color: 'var(--inkTownsfolk)' },
  game: { name: t('对局'), icon: 'doc', color: 'var(--inkDemon)' },
  script: { name: t('剧本##导航'), icon: 'books.vertical', color: 'var(--inkTraveler)' },
  talk: { name: t('讨论'), icon: 'bubble.left.and.bubble.right', color: 'var(--inkOutsider)' },
  year: { name: t('年度总结##社区'), icon: 'sparkles', color: 'var(--inkMinion)' },
  look: { name: t('装扮'), icon: 'tshirt', color: 'var(--inkTraveler)' },
}
/** 能发、能筛的类别：年度总结只在能打开、横幅还没收起的那几天 */
export const openKinds = (): PostKind[] => POST_KINDS.filter((k) => k !== 'year' || (reviewOpen() && !reviewTucked()))
export const tint = (color: string) => `color-mix(in srgb, ${color} 14%, var(--paper))`
/** 白底上的浅灰块（深色里是稍亮一点的，--mainbg 在深色里是纯黑） */
export const SOFT = 'color-mix(in srgb, var(--ink) 5%, var(--paper))'
export const oneLine: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
export const clamp = (lines: number): React.CSSProperties => ({ display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' })

/** 置顶这类灰色小标；red 是已隐藏这类要注意的；short：手机上只画图标（英文太长，会把名字挤没） */
export function GreyTag({ icon, text, red = false, short = false }: { icon?: string; text: string; red?: boolean; short?: boolean }) {
  return <span style={{ ...rounded(12, 800), flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3, padding: '3px 7px', borderRadius: 8, background: red ? 'color-mix(in srgb, var(--warningRed) 12%, var(--paper))' : 'var(--panel2)', color: red ? 'var(--warningRed)' : 'var(--muted)' }}>{icon ? <SFIcon name={icon} size={11} weight="bold" /> : null}{short ? <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{text}</span> : text}</span>
}

/** 名字旁边的站长、管理员 */
export function RoleBadge({ role }: { role?: CommunityRole }) {
  if (!role) return null
  const owner = role === 'owner'
  return (
    <span style={{ ...rounded(11.5, 800), padding: owner ? '2px 7px' : '2px 7px 2px 5px', borderRadius: 7, flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3, background: 'var(--panel2)', color: 'var(--ink)' }}>
      {owner ? null : <SFIcon name="checkmark.shield" size={12} />}{owner ? t('站长') : t('管理员')}
    </span>
  )
}

/** 照开局那里的钟写：“12月26日 周六 14:00” */
export function meetTime(m: Pick<MeetInfo, 'when' | 'tz'>): string {
  return new Date(m.when + m.tz * 60_000).toLocaleString(locale, { timeZone: 'UTC', month: isEnglish ? 'short' : 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}
/** 还差几个人；过了时间的写已结束 */
export function meetLeft(p: Pick<PostSummary, 'meet' | 'joined'>): string {
  if (!p.meet) return ''
  if (p.meet.when < Date.now() - 3 * 3600_000) return t('已结束')
  const left = p.meet.need - p.joined
  return left > 0 ? t('还差 {n} 人', { n: left }) : t('名额已满')
}

/** 一局：哪边赢、几天、每个座位的角色。full 是帖子页里全列出来 */
export function GameBlock({ game, full = false }: { game: GameCard; full?: boolean }) {
  const good = game.winner === 'good'
  const color = good ? 'var(--inkTownsfolk)' : 'var(--inkDemon)'
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px', borderRadius: 14, background: 'var(--mainbg)' }}>
      <span style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10, rowGap: 2 }}>
        <span style={rounded(16, 900)}>{game.playName || t('无名剧本')}</span>
        <span style={{ ...rounded(14, 800), color }}>{good ? t('善良阵营胜利') : t('邪恶阵营胜利')}</span>
        <span style={{ ...rounded(13, 600), color: 'var(--muted)' }}>{[t('{n} 人', { n: game.seats.length }), game.days ? t('{n} 天', { n: game.days }) : ''].filter(Boolean).join(' · ')}</span>
      </span>
      {full ? (
        <span style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 6 }}>
          {game.seats.map((s, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, padding: '7px 9px', borderRadius: 10, background: 'var(--paper)' }}>
              <span style={{ ...rounded(12, 700), color: 'var(--muted)', flexShrink: 0 }}>{i + 1}</span>
              <span style={{ ...rounded(14, 800), color: teamInk(s.team), textDecoration: s.alive ? undefined : 'line-through', textDecorationThickness: 1, ...oneLine }}>{s.role || '？'}</span>
            </span>
          ))}
        </span>
      ) : (
        <span style={{ ...rounded(14, 700), lineHeight: 1.5, ...clamp(2) }}>
          {game.seats.filter((s) => s.evil).map((s, i) => <span key={i} style={{ color: teamInk(s.team), marginRight: 10 }}>{s.role}</span>)}
        </span>
      )}
      {full ? <span style={{ ...rounded(12.5, 600), color: 'var(--muted)' }}>{t('数字为座位号，划线表示结束时已死亡。')}</span> : null}
    </span>
  )
}

let library: Promise<LibraryEntry[]> | null = null
/** 剧本库的目录，这一页里只取一次 */
export const libraryOnce = () => (library ??= fetchLibrary().catch((e) => { library = null; throw e }))

/** 帖子里的剧本：封面、名字、作者，点开看全部角色。onOpen 不传就只是画出来（列表里点的是整张卡片） */
export function ScriptBlock({ script, onOpen }: { script: { id: string; name: string }; onOpen?: () => void }) {
  const [entry, setEntry] = useState<LibraryEntry | null>(null)
  useEffect(() => { let alive = true; libraryOnce().then((l) => { if (alive) setEntry(l.find((e) => e.id === script.id) ?? null) }, () => {}); return () => { alive = false } }, [script.id])
  const Box = onOpen ? 'button' : 'span'
  return (
    <Box onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', boxSizing: 'border-box', padding: 8, borderRadius: 18, background: SOFT, color: 'var(--ink)', textAlign: 'left' }}>
      {entry ? <LibraryCover compact entry={entry} style={{ width: 84, height: 56, borderRadius: 10, overflow: 'hidden', flexShrink: 0 }} /> : <span style={{ width: 84, height: 56, borderRadius: 10, background: 'var(--panel2)', flexShrink: 0 }} />}
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ ...rounded(15.5, 800), display: 'block', ...oneLine }}>{entry?.name ?? script.name}</span>
        <span style={{ ...rounded(13, 600), display: 'block', color: 'var(--muted)', marginTop: 2, ...oneLine }}>{entry ? entry.author || t('无名作者') : ''}</span>
      </span>
      {onOpen ? <SFIcon name="chevron.right" size={14} weight="bold" color="var(--muted)" style={{ marginRight: 6 }} /> : null}
    </Box>
  )
}
