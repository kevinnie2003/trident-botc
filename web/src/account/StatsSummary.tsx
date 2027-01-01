// 战绩和成就的摘要（首页、“对局”、“我的”），和全部战绩共用的几样小东西。首页和“对局”一打开就要，所以不引用装扮、抽卡这些大块的，徽章图标也单独下载
import { lazy, Suspense, useEffect, useState } from 'react'
import { achievements, BADGES, isRare, type Achievement, type BadgeInfo } from './achievements'
import { badgeFace, rareRing } from './badgeLook'
import { checkLooks } from './freshLooks'
import { hostedStats, playStats, winRate } from './stats'
import { t } from '../i18n'
import { counted, fetchHosted, fetchPlays, useAccount } from '../net/account'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'

const BadgeGlyph = lazy(() => import('./badgeIcons').then((m) => ({ default: m.BadgeGlyph })))

export const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`
export const card: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12, padding: 14, minWidth: 0,
  background: 'var(--paper)', borderRadius: 24, border: 'none',
}
const heading: React.CSSProperties = { ...rounded(20, 900) }
export const label: React.CSSProperties = { ...rounded(13, 700), color: dim(60) }

/** 战绩里点开的一局，带上全部战绩（算那一局达成的成就） */
export interface OpenPlay { play: PlayRecord; plays: PlayRecord[]; hosted: HostedGame[] }
/** 打开的全部成就，带上算它们的战绩（hosted 不含不计入的）；friend 是好友的，里面的对局不能点开 */
export interface OpenAchievements { list: Achievement[]; plays: PlayRecord[]; hosted: HostedGame[]; friend?: boolean }

export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      {action ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><div style={heading}>{title}</div>{action}</div>
      ) : <div style={heading}>{title}</div>}
      {children}
    </div>
  )
}

/** 这个成就现在显示哪一级（还没达成的显示第一级）；不分级的就是它自己 */
export const badgeOf = (a: Achievement): { now: BadgeInfo; tiers: readonly BadgeInfo[] } | null => {
  const b = BADGES[a.id]
  if (!b) return null
  const tiers = Array.isArray(b) ? b : [b]
  return { now: tiers[Math.max(0, Math.min(a.level, tiers.length) - 1)], tiers }
}

/** 成就按达成的在前（稀有的排最前，2026-12-12 用户要的）、没达成的按进度排 */
const rareFirst = (x: Achievement, y: Achievement) => Number(isRare(y.id, y.level)) - Number(isRare(x.id, x.level))
export const sortBadges = (list: Achievement[]) => list
  .map((a, i) => ({ a, i }))
  .sort((x, y) => Number(y.a.done) - Number(x.a.done) || (x.a.done ? rareFirst(x.a, y.a) : y.a.have / y.a.need - x.a.have / x.a.need) || x.i - y.i)
  .map((x) => x.a)
  .filter((a) => BADGES[a.id])

/** 主网站“我的”和首页里的摘要：几局、胜率、全场 MVP、带过几局，和几枚最好的成就。点开是全部战绩、全部成就。inCard：外面已经是一张卡片，标题也在里面 */
export function StatsSummary({ onOpen, onAchievements, inCard = false }: { onOpen: () => void; onAchievements: (a: OpenAchievements) => void; inCard?: boolean }) {
  const hidden = useAccount((s) => !!s.user?.hideStats), uid = useAccount((s) => s.user?.id)
  const [data, setData] = useState<{ plays: PlayRecord[]; hosted: HostedGame[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (hidden) return
    let alive = true
    Promise.all([fetchPlays(), fetchHosted().catch(() => [])])
      .then(([plays, hosted]) => { if (alive) { setData({ plays, hosted: counted(hosted) }); if (uid) checkLooks(uid, plays, hosted) } })
      .catch((e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [hidden, uid])
  const more = (
    <button onClick={onOpen} style={{ ...rounded(14, 700), display: 'flex', alignItems: 'center', gap: 3, color: 'var(--muted)', padding: '4px 0 4px 10px' }}>
      {t('全部战绩')}<SFIcon name="chevron.right" size={13} weight="bold" />
    </button>
  )
  const box: React.CSSProperties = inCard ? { display: 'flex', flexDirection: 'column', minWidth: 0, paddingTop: 6 } : card
  const line = (text: string) => <div style={box}><div style={{ ...rounded(15), color: dim(60), lineHeight: 1.5 }}>{text}</div></div>
  if (hidden) return <Section title={t('我的战绩')} action={more}>{line(t('战绩已隐藏'))}</Section>
  if (error) return <Section title={t('我的战绩')}>{line(error)}</Section>
  if (!data) return <Section title={t('我的战绩')}>{line(t('正在读取…'))}</Section>
  const { plays, hosted } = data
  if (!plays.length && !hosted.length) return <Section title={t('我的战绩')}>{line(t('暂无战绩。登录后入座，对局结束时自动记录。'))}</Section>
  const s = playStats(plays)
  const h = hosted.length ? hostedStats(hosted) : null
  const list = achievements(s, h, plays)
  const done = sortBadges(list).filter((a) => a.done)
  const fact = (value: React.ReactNode, name: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...rounded(26, 900), lineHeight: 1.1 }}>{value}</div>
      <div style={label}>{name}</div>
    </div>
  )
  return (
    <Section title={t('我的战绩')} action={more}>
      <div style={{ ...box, gap: inCard ? 22 : 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          {plays.length ? <>
            {fact(s.games, t('总场次'))}
            {fact(`${winRate(s)}%`, t('胜率'))}
            {fact(s.peerMvp.mvp, t('全场 MVP'))}
          </> : null}
          {hosted.length ? fact(hosted.length, t('带过的局')) : null}
        </div>
        <button onClick={() => onAchievements({ list, plays, hosted })} style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--ink)', minWidth: 0 }}>
          {/* 放不下的图标换到第二行，被裁掉，不会挤出卡片；四周留 4 给稀有的那一圈 */}
          <span style={{ flex: '1 1 0', minWidth: 0, boxSizing: 'content-box', height: 38, padding: 4, margin: -4, overflow: 'hidden', display: 'flex', flexWrap: 'wrap', gap: 9 }}>
            {done.slice(0, 5).map((a) => {
              const ring = rareRing(a.id, a.level, true, 2, 2)
              return (
                <span key={a.id} style={{ position: 'relative', width: 38, height: 38, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...badgeFace(a.id, a.level, a.levels, true, 2) }}>
                  {ring ? <span style={ring} /> : null}
                  <Suspense fallback={null}><BadgeGlyph name={badgeOf(a)!.now.icon} size={19} /></Suspense>
                </span>
              )
            })}
          </span>
          <span style={{ ...rounded(14, 700), color: 'var(--muted)', flexShrink: 0, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>
            {t('成就 {done}/{all}', { done: done.length, all: list.filter((a) => BADGES[a.id]).length })}<SFIcon name="chevron.right" size={13} weight="bold" />
          </span>
        </button>
      </div>
    </Section>
  )
}
