// 战绩里的一局、带过的一局画成一行：对局列表、成就详情里“哪一局达成的”共用。
// 另外是成就详情要的那份战绩（BadgeHistory）和点开带过的局（useHostedReview）
import { createContext, lazy, Suspense, useState } from 'react'
import { Crown } from 'lucide-react'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { CachedImage } from '../ui/CachedImage'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { inkOf as colorInk, teamColor } from '../game/teams'
import { locale, t } from '../i18n'
import type { RoleTally } from './stats'

/** 点开看这一局的记录：和说书记录里的“复盘”是同一个页面，用到才下载 */
const ReviewView = lazy(() => import('../ai/ReviewView').then((m) => ({ default: m.ReviewView })))

const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`
/** 文字用的阵营色：深色模式下恶魔的底色太暗，字用 demonInk */
export const inkOf = (evil: boolean) => (evil ? 'var(--demonInk)' : 'var(--ink)')
const shortDate = (ms: number) => new Date(ms).toLocaleDateString(locale, { month: 'numeric', day: 'numeric' })

/** 成就徽章点开后找“哪一局达成的”要的战绩；onPlay、onHosted 点开那一局（好友的不给点开）。没有就不显示那一节 */
export interface BadgeHistory {
  plays: PlayRecord[]
  /** 不含设了不计入的 */
  hosted: HostedGame[]
  onPlay?: (p: PlayRecord) => void
  onHosted?: (g: HostedGame) => void
}
export const BadgeHistoryContext = createContext<BadgeHistory | null>(null)

/** 角色图标：没记图标的（以前的战绩）用名字第一个字 */
export function RoleIcon({ role, size }: { role: Pick<RoleTally, 'role' | 'icon' | 'team' | 'evil'>; size: number }) {
  if (role.icon) return <CachedImage url={role.icon} size={size} style={{ flexShrink: 0 }} />
  const ink = colorInk(role.team ? teamColor(role.team) : role.evil ? 'var(--demon)' : 'var(--townsfolk)')
  return (
    <span style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in srgb, ${ink} 15%, var(--paper))`, color: ink, ...rounded(size * 0.42, 900),
    }}>{[...role.role][0] ?? '?'}</span>
  )
}

/** 玩过的一局：角色、剧本、人数、日期、胜负 */
export function PlayRow({ p }: { p: PlayRecord }) {
  return (
    <>
      <RoleIcon role={{ role: p.role || t('未知角色'), icon: p.icon, team: p.team, evil: p.evil }} size={40} />
      <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3, textAlign: 'left' }}>
        <div style={{ ...rounded(16, 900), color: inkOf(p.evil), display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.role || t('未知角色')}</span>
          {/* 同桌玩家评选的 MVP */}
          {p.peerMvp ? <Crown size={15} strokeWidth={2.6} aria-label={t('玩家评选 MVP')} style={{ flexShrink: 0, color: 'var(--ink)' }} /> : null}
        </div>
        <div style={{ ...rounded(12, 600), color: dim(60), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {p.playName || t('无名剧本')} · {t('{n} 人', { n: p.playerCount })} · {shortDate(p.endedAt)}
        </div>
      </div>
      <span style={{
        ...rounded(14, 900), minWidth: 34, padding: '3px 8px', borderRadius: 999, textAlign: 'center', flexShrink: 0,
        background: p.win ? 'var(--ink)' : 'var(--panel2)', color: p.win ? 'var(--paper)' : dim(60), 
      }}>{p.win ? t('胜') : t('负')}</span>
    </>
  )
}

/** 带过的一局：剧本、人数、日期、哪边赢；stage 是没结束的打到哪了 */
export function HostedText({ g, stage }: { g: Pick<HostedGame, 'playName' | 'players' | 'savedAt' | 'winner'>; stage?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, textAlign: 'left', lineHeight: 1.3 }}>
      <div style={{ ...rounded(15.5, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.playName || t('无名剧本')}</div>
      <div style={{ ...rounded(12, 600), color: dim(60) }}>
        {t('{n} 人', { n: g.players })} · {shortDate(g.savedAt)}
        {g.winner ? ` · ${g.winner === 'good' ? t('善良胜') : t('邪恶胜')}` : ` · ${stage ?? t('没结束')}`}
      </div>
    </div>
  )
}

/** 点开带过的一局：open 打开，opening 是正在取的那一局，node 放在页面里 */
export function useHostedReview() {
  const [reviewing, setReviewing] = useState('')
  useBackLayer(!!reviewing, () => setReviewing(''))
  const [opening, setOpening] = useState('')
  // 存档在本机（IndexedDB）里才看得了；这台设备还没同步下来的先同步一次
  const open = async (g: Pick<HostedGame, 'id'>) => {
    setOpening(g.id)
    try {
      const { archiveLoad } = await import('../game/persistence')
      if (!await archiveLoad(g.id).catch(() => null)) {
        const { syncNow } = await import('../game/cloudSync')
        await syncNow().catch(() => {})
      }
      setReviewing(g.id)
    } finally {
      setOpening('')
    }
  }
  const node = reviewing ? <Suspense fallback={null}><ReviewView open onClose={() => setReviewing('')} gameID={reviewing} /></Suspense> : null
  return { open, opening, node }
}
