// 社区列表和帖子页里的几块：头像、组局的日历卡、一局的角色图标。只有社区用，不放进首页也要用的 PostParts
import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { LazyAvatar, LazyLook } from '../account/LazyAvatar'
import { decodeLook } from '../account/look'
import type { GameCard, PostAuthor, PostSummary } from '../game/community'
import { teamInk } from '../game/teams'
import { RoleIcon } from '../maker/parts'
import { catalogImage } from '../net/library'
import { rounded } from '../ui/kit'
import { isEnglish, locale, t } from '../i18n'
import { meetLeft, oneLine, ScriptBlock, SOFT } from './PostParts'
import { YearBlock } from './YearBlock'

/** 头像框画在头像外面一圈：带框的缩一点，和没框的占一样大，左边对得齐 */
export function Face({ author, size }: { author: PostAuthor; size: number }) {
  const look = decodeLook(author.avatar)
  return (
    <span style={{ width: size, height: size, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
      <LazyAvatar avatar={author.avatar} name={author.name} size={look && look.frame !== 'none' ? Math.round(size * 0.78) : size} />
    </span>
  )
}

const box: React.CSSProperties = { display: 'flex', boxSizing: 'border-box', width: '100%', borderRadius: 18, background: SOFT }

/** 组局：左边一张日历，右边时间、地点、还差几人。right 是列表里的报名按钮 */
export function MeetCard({ post, full = false, right }: { post: Pick<PostSummary, 'meet' | 'joined'>; full?: boolean; right?: React.ReactNode }) {
  if (!post.meet) return null
  const at = new Date(post.meet.when + post.meet.tz * 60_000)
  const part = (o: Intl.DateTimeFormatOptions) => at.toLocaleString(locale, { timeZone: 'UTC', ...o })
  return (
    <div style={{ ...box, alignItems: 'center', gap: 14, padding: 13 }}>
      <div style={{ width: 58, flexShrink: 0, textAlign: 'center', borderRadius: 14, overflow: 'hidden', background: 'var(--paper)', border: '1px solid var(--line)' }}>
        <div style={{ ...rounded(11.5, 800), padding: '3px 0', background: 'var(--ink)', color: 'var(--paper)' }}>{part({ month: 'short' })}</div>
        <div style={{ ...rounded(25, 900), lineHeight: 1.15, paddingTop: 3 }}>{at.getUTCDate()}</div>
        <div style={{ ...rounded(11.5, 700), color: 'var(--muted)', paddingBottom: 5 }}>{part({ weekday: 'short' })}</div>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={rounded(16, 900)}>{part({ hour: '2-digit', minute: '2-digit', hour12: false })}</span>
        <span style={{ ...rounded(13.5, 600), lineHeight: 1.4, color: 'var(--muted)', display: 'flex', gap: 4 }}>
          <MapPin aria-hidden size={14} style={{ flexShrink: 0, marginTop: 2.5 }} /><span style={full ? { overflowWrap: 'anywhere' } : oneLine}>{post.meet.place}</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: right ? -4 : 0 }}><span style={{ ...rounded(13.5, 800), flex: 1, minWidth: 0 }}>{meetLeft(post)}</span>{right}</span>
      </div>
    </div>
  )
}

type Icons = (name: string, team: string) => string
/** 帖子里只存了角色名字：有对局帖的时候才去取角色大全的图标，没取到先画名字第一个字 */
function useRoleIcons(): Icons {
  const [find, setFind] = useState<Icons>(() => () => '')
  useEffect(() => {
    let alive = true
    void import('../roles/roleData').then(async (m) => {
      await m.loadRoles()
      const { roles } = m.useRoles.getState()
      if (alive && roles.length) setFind(() => (name: string, team: string) => catalogImage(m.findRole(roles, name, team)?.image))
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  return find
}

/** 一局：列表里是一排角色图标，邪恶的在前、带圈；帖子页里按座位写出名字 */
export function GameShot({ game, full = false }: { game: GameCard; full?: boolean }) {
  const icon = useRoleIcons()
  const good = game.winner === 'good'
  const seats = game.seats.map((s, i) => ({ ...s, n: i + 1 }))
  return (
    <div style={{ ...box, flexDirection: 'column', gap: 11, padding: '13px 14px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 8px' }}>
        <span style={{ ...rounded(16, 900), overflowWrap: 'anywhere' }}>{game.playName || t('无名剧本')}</span>
        <span style={{ ...rounded(13, 600), color: 'var(--muted)', whiteSpace: 'nowrap' }}>{[t('{n} 人', { n: game.seats.length }), game.days ? t('{n} 天', { n: game.days }) : ''].filter(Boolean).join(isEnglish ? ', ' : ' ')}</span>
        <span style={{ ...rounded(14, 900), marginLeft: 'auto', color: good ? 'var(--inkTownsfolk)' : 'var(--inkDemon)', whiteSpace: 'nowrap' }}>{good ? t('善良阵营胜利') : t('邪恶阵营胜利')}</span>
      </div>
      {full ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: 6 }}>
          {seats.map((s) => (
            <span key={s.n} style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, padding: '6px 9px', borderRadius: 12, background: 'var(--paper)' }}>
              <span style={{ ...rounded(12, 700), color: 'var(--muted)', flexShrink: 0, minWidth: 14 }}>{s.n}</span>
              <RoleIcon image={icon(s.role, s.team)} name={s.role || '？'} team={s.team} size={28} />
              <span style={{ ...rounded(14, 800), color: teamInk(s.team), textDecoration: s.alive ? undefined : 'line-through', textDecorationThickness: 1, ...oneLine }}>{s.role || '？'}</span>
            </span>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {[...seats.filter((s) => s.evil), ...seats.filter((s) => !s.evil)].map((s) => (
            <span key={s.n} role="img" aria-label={s.role} title={s.role} style={{ display: 'flex', borderRadius: '50%', border: `2px solid ${s.evil ? 'var(--inkDemon)' : 'transparent'}` }}><RoleIcon image={icon(s.role, s.team)} name={s.role || '？'} team={s.team} size={32} /></span>
          ))}
        </div>
      )}
      {full ? <span style={{ ...rounded(12.5, 600), color: 'var(--muted)' }}>{t('数字为座位号，划线表示结束时已死亡。')}</span> : null}
    </div>
  )
}

/** 帖子带的东西。组局的报名按钮由外面给 */
export function Blocks({ post, full = false, meetRight, onScript }: { post: PostSummary; full?: boolean; meetRight?: React.ReactNode; onScript?: (id: string) => void }) {
  const s = post.script
  return (
    <>
      {post.meet ? <MeetCard post={post} full={full} right={meetRight} /> : null}
      {post.game ? <GameShot game={post.game} full={full} /> : null}
      {post.year ? <div style={{ width: '100%', maxWidth: full ? 440 : undefined }}><YearBlock card={post.year} author={post.author} full={full} /></div> : null}
      {post.look ? <div style={{ display: 'flex' }}><LazyLook live={full} code={post.look} size={full ? 250 : 168} radius={18} /></div> : null}
      {s ? <ScriptBlock script={s} onOpen={onScript ? () => onScript(s.id) : undefined} /> : null}
    </>
  )
}
