// 主网站的“对局”（/games/）：没带完的局、战绩和成就的摘要、玩过和带过的全部对局，按月排。点开看复盘。
// 玩过的在账号里；带过的本机存档和账号里的合在一起（没登录也有本机的）。全部战绩、成就、一局盖在上面，左上角返回
import { useEffect, useMemo, useState } from 'react'
import { HostedText, PlayRow, useHostedReview } from '../account/GameRow'
import type { OpenAchievements, OpenPlay } from '../account/StatsSummary'
import { quietly } from '../errorReport'
import { syncNow, useSync } from '../game/cloudSync'
import { archiveDelete, archiveList, type ArchiveEntry } from '../game/persistence'
import { phaseText } from '../game/phase'
import { accountAvailable, counted, fetchHosted, fetchPlays, useAccount } from '../net/account'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { stageText } from '../settings/ArchiveView'
import { useBackup, useSyncLine } from '../settings/backup'
import { ActionSheet, BackBar, RoundButton } from '../ui/ActionSheet'
import { showAlert } from '../ui/Alert'
import { useBackLayer } from '../ui/backLayer'
import { useCompact } from '../ui/compact'
import { lazyPart } from '../ui/lazyPart'
import { LoadState } from '../ui/LoadState'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { locale, t } from '../i18n'
import { openGame, resumeGame } from './launch'
import { openSaved } from './openSaved'
import { TAB_PAD, useCoverTabs } from './tabBar'

// 先出对局列表；战绩、成就、复盘带着徽章和像素装扮（一共一兆多），单独下载
const loadStats = () => import('../account/StatsView'), loadPlay = () => import('../account/PlayDetail')
const wait = (title: string) => ({ onBack }: { onBack: () => void }) => <><BackBar title={title} onBack={onBack} /><LoadState /></>
const StatsSummary = lazyPart(() => import('../account/StatsSummary').then((m) => m.StatsSummary), {
  silent: true,
  fallback: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={rounded(20, 900)}>{t('我的战绩')}</div>
      <div style={{ background: 'var(--paper)', borderRadius: 24, height: 128 }} />
    </div>
  ),
})
const StatsView = lazyPart(() => loadStats().then((m) => m.StatsView), { fallback: () => <LoadState /> })
const AchievementsPage = lazyPart(() => loadStats().then((m) => m.AchievementsPage), { fallback: wait(t('成就')) })
const PlayDetail = lazyPart(() => loadPlay().then((m) => m.PlayDetail), { fallback: wait('') })

type Kind = 'all' | 'play' | 'host'
/** 带过的一局：local 是这台设备上有存档，hosted 是账号里的 */
interface Host { id: string; at: number; playName: string; players: number; winner?: 'good' | 'evil'; local?: ArchiveEntry; hosted?: HostedGame }
type Item = { at: number; play: PlayRecord; host?: undefined } | { at: number; host: Host; play?: undefined }

const PAGE = 60
const winnerOf = (w?: string) => (w === 'good' || w === 'evil' ? w : undefined)

/** 本机存档和账号里的合起来，同一局只留一行 */
export function mergeHosted(local: ArchiveEntry[], hosted: HostedGame[]): Host[] {
  const map = new Map<string, Host>()
  for (const h of hosted) map.set(h.id, { id: h.id, at: h.savedAt, playName: h.playName, players: h.players, winner: h.winner, hosted: h })
  for (const e of local) map.set(e.id, { id: e.id, at: e.endedAt || e.savedAt, playName: e.playName, players: e.playerCount, winner: winnerOf(e.winner), local: e, hosted: map.get(e.id)?.hosted })
  return [...map.values()]
}

export function GamesTab({ wide = false, onHome, onStart, onLogin }: { /** 横着的 iPad、电脑：战绩放到右边一栏 */ wide?: boolean; onHome: () => void; onStart: () => void; onLogin: () => void }) {
  const compact = useCompact()
  const user = useAccount((s) => s.user)
  const noStats = useAccount((s) => !!s.user?.hideStats)
  const [plays, setPlays] = useState<PlayRecord[] | null>(null)
  const [hosted, setHosted] = useState<HostedGame[]>([])
  const [local, setLocal] = useState<ArchiveEntry[] | null>(null)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  const [kind, setKind] = useState<Kind>('all')
  const [shown, setShown] = useState(PAGE)
  const [game, setGame] = useState(openGame)
  const [menu, setMenu] = useState(false)
  const [picked, setPicked] = useState<Host | null>(null)
  // 一层盖一层：全部战绩 → 成就 → 一局。下面的藏起来不卸载，返回时停在原来的位置
  const [stats, setStats] = useState(false)
  const [badges, setBadges] = useState<OpenAchievements | null>(null)
  const [play, setPlay] = useState<OpenPlay | null>(null)
  const review = useHostedReview()
  const backup = useBackup()
  const sync = useSyncLine()
  const syncVersion = useSync((s) => s.version)
  useBackLayer(!!user && stats, () => setStats(false))
  useBackLayer(!!user && !!badges, () => setBadges(null))
  useBackLayer(!!user && !!play, () => setPlay(null))
  const covered = !!user && (stats || !!badges || !!play)
  useCoverTabs('games', covered)

  const readLocal = () => { void archiveList().then(setLocal, () => setLocal([])) }
  // 同步下来新的局就重新读
  useEffect(readLocal, [syncVersion])
  useEffect(() => { void syncNow() }, [])
  // 从魔典返回时页面可能是浏览器留着的，再看一遍
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') { setGame(openGame()); readLocal() } }
    window.addEventListener('pageshow', again)
    document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('pageshow', again); document.removeEventListener('visibilitychange', again) }
  }, [])
  const uid = user?.id
  useEffect(() => {
    setPlays(null); setHosted([]); setError('')
    if (!uid) return
    let alive = true
    fetchPlays().then((p) => { if (alive) setPlays(p) }).catch((e: Error) => { if (alive) setError(e.message) })
    fetchHosted().then((h) => { if (alive) setHosted(h) }).catch(() => { /* 本机的照样列 */ })
    return () => { alive = false }
  }, [uid, tries])

  const hosts = useMemo(() => mergeHosted(local ?? [], hosted).filter((h) => h.id !== game?.id), [local, hosted, game])
  // 隐藏了战绩的不列玩过的
  const mine = useMemo(() => (noStats ? [] : plays ?? []), [noStats, plays])
  const both = mine.length > 0 && hosts.length > 0
  const show = both ? kind : 'all'
  const items = useMemo(() => [
    ...(show === 'host' ? [] : mine.map((p): Item => ({ at: p.endedAt, play: p }))),
    ...(show === 'play' ? [] : hosts.map((h): Item => ({ at: h.at, host: h }))),
  ].sort((a, b) => b.at - a.at), [mine, hosts, show])
  const months = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const i of items.slice(0, shown)) {
      const k = new Date(i.at).toLocaleDateString(locale, { year: 'numeric', month: 'long' })
      map.set(k, [...(map.get(k) ?? []), i])
    }
    return [...map]
  }, [items, shown])
  const loading = !local || (!!uid && !plays && !error)
  const empty = !loading && !error && !items.length && !game

  // 列表出来以后趁空闲先下载好，点开就不用等
  const ready = !!plays?.length
  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => { void quietly(loadPlay).catch(() => { /* 点开时再下载 */ }); void quietly(loadStats).catch(() => { /* 同上 */ }) }, 3000)
    return () => window.clearTimeout(timer)
  }, [ready])

  const openPlay = (p: PlayRecord) => setPlay({ play: p, plays: mine, hosted: counted(hosted) })
  const openReview = (h: Host) => { void review.open({ id: h.id }) }
  const resume = (h: Host) => {
    void openSaved(h.id).then((ok) => { if (!ok) showAlert({ title: t('存档读取失败'), message: t('请检查网络后重试。'), buttons: [{ label: t('好') }] }) })
  }
  const remove = (h: Host) => showAlert({
    title: t('删除“{name}”的存档吗？', { name: h.playName || t('无名剧本') }), message: t('删除后无法恢复。'),
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('删除'), role: 'destructive', action: () => { void archiveDelete(h.id).then(() => { readLocal(); setHosted((l) => l.filter((x) => x.id !== h.id)) }) } }],
  })

  const side = compact ? 20 : 28
  const layer = (hidden: boolean, body: React.ReactNode) => (
    <div style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: 760, margin: '0 auto', boxSizing: 'border-box', padding: `${compact ? 12 : 24}px ${side}px 0`, display: hidden ? 'none' : 'flex', flexDirection: 'column', gap: compact ? 12 : 18 }}>{body}</div>
  )

  const unfinished = game ? (
    <div style={{ borderRadius: 26, padding: '18px 18px 18px 20px', color: '#fff', background: 'linear-gradient(160deg, #141a3d, #2c3a76)', display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ ...rounded(13, 600), color: 'rgba(255,255,255,.7)' }}>{t('未完成的对局')}</div>
        <div style={{ ...rounded(21, 900), margin: '3px 0 2px', overflowWrap: 'anywhere' }}>{game.name || t('无名剧本')}</div>
        <div style={{ ...rounded(14, 600), color: 'rgba(255,255,255,.8)' }}>{[phaseText(game.phase), game.seats ? t('{n} 人', { n: game.seats }) : ''].filter(Boolean).join(t('，'))}</div>
      </div>
      <button onClick={resumeGame} style={{ ...rounded(15, 900), padding: '11px 18px', borderRadius: 999, background: '#fff', color: '#151a3a', flexShrink: 0 }}>{t('继续带局')}</button>
    </div>
  ) : null
  const summary = user ? <StatsSummary onOpen={() => setStats(true)} onAchievements={setBadges} /> : accountAvailable() ? (
    <div style={{ background: 'var(--paper)', borderRadius: 24, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ flex: 1, minWidth: 0, ...rounded(15, 600), lineHeight: 1.45 }}>{t('登录后自动记录战绩并同步存档')}</div>
      <button onClick={onLogin} style={{ ...rounded(15, 900), padding: '10px 18px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0 }}>{t('登录')}</button>
    </div>
  ) : null

  const list = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      {items.length ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 34 }}>
          <div style={{ ...rounded(20, 900), flex: 1 }}>{t('全部对局')}</div>
          {both ? ([['all', t('全部')], ['play', t('玩过')], ['host', t('带过')]] as const).map(([k, name]) => (
            <button key={k} aria-pressed={show === k} onClick={() => { setKind(k); setShown(PAGE) }} style={{ ...rounded(14, show === k ? 900 : 600), padding: '7px 13px', borderRadius: 999, background: show === k ? 'var(--ink)' : 'transparent', color: show === k ? 'var(--paper)' : 'var(--muted)' }}>{name}</button>
          )) : null}
        </div>
      ) : null}
      {months.map(([m, rows]) => (
        <div key={m} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ ...rounded(13, 700), color: 'var(--muted)', paddingLeft: 4 }}>{m}</div>
          <div style={{ background: 'var(--paper)', borderRadius: 24, padding: '4px 16px' }}>
            {rows.map((i) => (i.play ? (
              <button key={`p${i.play.gameId}`} onClick={() => openPlay(i.play)} className="desk-link" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', color: 'var(--ink)' }}><PlayRow p={i.play} /></button>
            ) : (
              <HostRow key={`h${i.host.id}`} h={i.host} busy={review.opening === i.host.id} onOpen={() => openReview(i.host)} onMore={() => setPicked(i.host)} />
            )))}
          </div>
        </div>
      ))}
      {error ? <LoadState compact={items.length > 0} error={error} onRetry={() => setTries((n) => n + 1)} /> : loading ? <LoadState compact={items.length > 0} /> : null}
    </div>
  )

  return (
    <>
      {user && stats ? layer(!!play || !!badges, <>
        <BackBar title={t('我的战绩')} onBack={() => setStats(false)} />
        <div className="scroll-hidden scroll-y" style={{ display: 'flex', flexDirection: 'column', gap: 24, flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: 30 }}><StatsView lists={false} onOpen={setPlay} onAchievements={setBadges} /></div>
      </>) : null}
      {user && badges ? layer(!!play, <AchievementsPage open={badges} onBack={() => setBadges(null)} onOpen={setPlay} />) : null}
      {user && play ? layer(false, <PlayDetail open={play} onBack={() => setPlay(null)} />) : null}
      <div
        className="scroll-hidden scroll-y"
        onScroll={(e) => { const el = e.currentTarget; if (shown < items.length && el.scrollTop + el.clientHeight > el.scrollHeight - 900) setShown((n) => n + PAGE) }}
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', display: covered ? 'none' : 'flex', flexDirection: 'column', padding: `${compact ? 16 : 28}px ${side}px ${TAB_PAD}` }}
      >
        <div style={{ flex: 1, width: '100%', maxWidth: wide ? 1160 : 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ ...rounded(compact ? 30 : 32, 900), flex: 1 }}>{t('对局')}</div>
            <RoundButton icon="ellipsis" label={t('更多')} onClick={() => setMenu(true)} />
          </div>
          {sync.bad ? <div style={{ ...rounded(14, 600), color: 'var(--warningRed)' }}>{sync.text}</div> : null}
          {empty ? <Empty onHome={onHome} onStart={onStart} onLogin={user || !accountAvailable() ? undefined : onLogin} /> : wide ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: 28, alignItems: 'start' }}>
              {list}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>{unfinished}{summary}</div>
            </div>
          ) : <>{unfinished}{summary}{list}</>}
        </div>
      </div>
      {review.node}
      {backup.input}
      {menu ? (
        <ActionSheet title={t('对局存档')} sub={sync.text} onClose={() => setMenu(false)} actions={[
          { icon: 'square.and.arrow.up', title: local?.length ? t('导出全部存档（{n} 局）', { n: local.length }) : t('导出全部存档'), disabled: backup.busy, onClick: backup.exportAll },
          { icon: 'square.and.arrow.down', title: t('导入存档'), disabled: backup.busy, onClick: backup.pick },
        ]} />
      ) : null}
      {picked ? (
        <ActionSheet title={picked.playName || t('无名剧本')} sub={hostSub(picked)} onClose={() => setPicked(null)} actions={[
          { icon: 'list.bullet.clipboard', title: t('复盘'), onClick: () => openReview(picked) },
          { icon: 'play.fill', title: t('载入这一局'), sub: t('回到魔典继续'), onClick: () => resume(picked) },
          ...(picked.local ? [{ icon: 'trash', title: t('删除存档'), danger: true, onClick: () => remove(picked) }] : []),
        ]} />
      ) : null}
    </>
  )
}

const hostSub = (h: Host) => [t('{n} 人', { n: h.players }), h.local ? stageText(h.local) : h.winner ? (h.winner === 'good' ? t('善良胜') : t('邪恶胜')) : t('没结束')].join(t('，'))

function HostRow({ h, busy, onOpen, onMore }: { h: Host; busy: boolean; onOpen: () => void; onMore: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button onClick={onOpen} disabled={busy} className="desk-link" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', color: 'var(--ink)', opacity: busy ? 0.5 : 1 }}>
        <span style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--panel2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><SFIcon name="list.bullet.clipboard" size={19} /></span>
        <HostedText g={{ playName: h.playName, players: h.players, savedAt: h.at, winner: h.winner }} stage={h.local && !h.winner ? stageText(h.local) : undefined} />
        <span style={{ ...rounded(13, 700), color: 'var(--muted)', flexShrink: 0 }}>{t('说书人')}</span>
      </button>
      <button aria-label={t('更多')} onClick={onMore} style={{ width: 34, height: 44, marginRight: -8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', flexShrink: 0 }}><SFIcon name="ellipsis" size={18} weight="bold" /></button>
    </div>
  )
}

function Empty({ onHome, onStart, onLogin }: { onHome: () => void; onStart: () => void; onLogin?: () => void }) {
  const button = (on: boolean): React.CSSProperties => ({ ...rounded(15, 900), padding: '12px 22px', borderRadius: 999, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)' })
  return (
    <div style={{ margin: 'auto 0', padding: '30px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
      <SFIcon name="flag" size={46} />
      <div style={{ ...rounded(21, 900), marginTop: 6 }}>{t('暂无对局')}</div>
      <div style={{ ...rounded(15, 600), color: 'var(--muted)' }}>{t('玩过和带过的对局自动记录在此')}</div>
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button onClick={onHome} style={button(true)}>{t('进房间')}</button>
        <button onClick={onStart} style={button(false)}>{t('开始说书')}</button>
      </div>
      {onLogin ? <button onClick={onLogin} style={{ ...rounded(14.5, 700), color: 'var(--muted)', padding: 12 }}>{t('登录后查看账号中的对局')}</button> : null}
    </div>
  )
}
