// 玩家页“我的”里的说书记录：每一局一张卡片，可以载入继续或复盘。主网站上在“对局”页（home/GamesTab.tsx）
import { useEffect, useState } from 'react'
import { syncNow, useSync } from '../game/cloudSync'
import { useBackup, useSyncLine } from './backup'
import { Sheet } from '../ui/Sheet'
import { showAlert } from '../ui/Alert'
import { useBackLayer } from '../ui/backLayer'
import { SFIcon } from '../ui/SFIcon'
import { useCompact } from '../ui/compact'
import { rounded, STChoice, STPageHeader } from '../ui/kit'
import { useOpened } from '../ui/useOpened'
import { lazyPart } from '../ui/lazyPart'
import { archiveDelete, archiveList, type ArchiveEntry } from '../game/persistence'
import { isEnglish, locale, t } from '../i18n'
const ReviewView = lazyPart(() => import('../ai/ReviewView').then((m) => m.ReviewView))

/** 用一圈小圆点画出这一局的座位：实心是活着，空心带叉是死了 */
export function SeatRing({ alive, size = 76 }: { alive: boolean[]; size?: number }) {
  const radius = size / 2 - 7
  const c = size / 2
  const n = Math.max(alive.length, 1)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flexShrink: 0, overflow: 'visible' }}>
      {alive.map((a, i) => {
        const angle = (2 * Math.PI * i) / n - Math.PI / 2
        const x = c + radius * Math.cos(angle)
        const y = c + radius * Math.sin(angle)
        return a ? (
          <circle key={i} cx={x} cy={y} r={5.5} fill="var(--ink)" />
        ) : (
          <g key={i}>
            <circle cx={x} cy={y} r={5.5} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
            <path
              d={`M${x - 2} ${y - 2}L${x + 2} ${y + 2}M${x + 2} ${y - 2}L${x - 2} ${y + 2}`}
              stroke="var(--ink)" strokeWidth={1.4} strokeLinecap="round"
            />
          </g>
        )
      })}
    </svg>
  )
}

function BackupBar({ count }: { count: number }) {
  const compact = useCompact()
  const { busy, exportAll, pick, input } = useBackup()
  const line = useSyncLine()
  const chip: React.CSSProperties = {
    ...rounded(compact ? 14 : 15, 800), padding: compact ? '6px 12px' : '7px 14px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)',
    display: 'flex', alignItems: 'center', gap: 6, opacity: busy ? 0.4 : 1,
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button style={chip} disabled={busy} onClick={exportAll}>
        <SFIcon name="square.and.arrow.up" size={15} weight="bold" />{count ? t('导出全部存档（{n} 局）', { n: count }) : t('导出全部存档')}
      </button>
      <button style={chip} disabled={busy} onClick={pick}>
        <SFIcon name="square.and.arrow.down" size={15} weight="bold" />{t('导入存档')}
      </button>
      {input}
      <span style={{ ...rounded(13), color: 'color-mix(in srgb, currentColor 60%, transparent)', flexBasis: '100%' }}>{line.text}</span>
    </div>
  )
}

/** 打到哪了：配板中、第几天、哪边赢 */
export function stageText(entry: ArchiveEntry): string {
  if (entry.winner === 'good' || entry.winner === 'evil') return entry.winner === 'evil' ? t('已结束，邪恶阵营胜利') : t('已结束，善良阵营胜利')
  switch (entry.gameState) {
    case 1: return t('首夜')
    case 2: return t('第 {n} 天白天', { n: Math.max(entry.dayCount, 1) })
    case 3: return t('第 {n} 夜', { n: entry.dayCount + 1 })
    default: return t('配板中')
  }
}

/** 和 iPad 上的 .month().day().hour().minute() 一样：中文是 11月27日 14:05，英文是 Nov 27, 14:05 */
function savedAtText(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  if (isEnglish) return d.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}` // i18n-ignore 中文的日期格式
}

export function ArchiveView({ open, onClose, onLoad }: {
  open: boolean
  onClose: () => void
  onLoad: (id: string) => void
}) {
  return (
    <Sheet open={open} onClose={onClose}>
      {open ? <ArchiveContent onClose={onClose} onLoad={onLoad} /> : null}
    </Sheet>
  )
}

function ArchiveContent({ onClose, onLoad }: {
  onClose: () => void
  onLoad: (id: string) => void
}) {
  const compact = useCompact()
  const [entries, setEntries] = useState<ArchiveEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [reviewing, setReviewing] = useState<ArchiveEntry | null>(null)
  const reviewUsed = useOpened(reviewing !== null)
  useBackLayer(reviewing !== null, () => setReviewing(null))

  const reload = () => {
    void archiveList().then((list) => { setEntries(list); setLoaded(true) }).catch(() => setLoaded(true))
  }
  // 登录了账号：打开时同步一次，同步下来新的局就重新读列表
  const syncVersion = useSync((s) => s.version)
  useEffect(reload, [syncVersion])
  useEffect(() => { void syncNow() }, [])

  const confirmDelete = (entry: ArchiveEntry) => showAlert({
    title: t('删除“{name}”的存档吗？', { name: entry.playName || t('无名剧本') }),
    message: t('删除后无法恢复。'),
    buttons: [
      { label: t('取消'), role: 'cancel' },
      { label: t('删除'), role: 'destructive', action: () => { void archiveDelete(entry.id).then(reload) } },
    ],
  })

  return (
    <div style={{ flex: 1, minHeight: 0, padding: compact ? '12px 16px 0' : 28, display: 'flex', flexDirection: 'column', gap: compact ? 12 : 18 }}>
      <STPageHeader title={t('说书记录')} onClose={onClose} />
      <BackupBar count={entries.length} />
      {entries.length === 0 ? (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
          visibility: loaded ? 'visible' : 'hidden',
        }}>
          <SFIcon name="tray" size={44} weight="bold" />
          <div style={rounded(22, 900)}>{t('还没有说书记录')}</div>
          <div style={{ ...rounded(16), color: 'color-mix(in srgb, var(--ink) 60%, transparent)' }}>{t('分配角色后自动保存')}</div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: compact ? 'hidden' : undefined }}>
          {/* 手机上一列 */}
          <div style={{
            display: 'grid', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(300px, 1fr))', gap: compact ? 14 : 18,
            padding: compact ? '4px 1px 24px' : '4px 4px 34px',
          }}>
            {entries.map((entry) => (
                <div key={entry.id} style={{
                  display: 'flex', flexDirection: 'column', gap: compact ? 12 : 14, padding: compact ? 13 : 15,
                  background: 'var(--paper)', borderRadius: 18,
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: compact ? 12 : 14 }}>
                    <SeatRing alive={entry.alive} size={compact ? 64 : undefined} />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ ...rounded(compact ? 20 : 22, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {entry.playName || t('无名剧本')}
                      </div>
                      <div style={rounded(compact ? 15 : 16, 600)}>{t('{n} 人，存活 {alive} 人', { n: entry.playerCount, alive: entry.aliveCount })}</div>
                      <div style={{ ...rounded(compact ? 14 : 15), color: 'color-mix(in srgb, var(--ink) 60%, transparent)' }}>
                        {entry.endedAt
                          ? t('{stage}，{time} 结束', { stage: stageText(entry), time: savedAtText(entry.endedAt) })
                          : t('{stage}，{time} 保存', { stage: stageText(entry), time: savedAtText(entry.savedAt) })}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <STChoice selected={false} onClick={() => setReviewing(entry)}>
                      <span style={rounded(17, 700)}>{t('复盘')}</span>
                    </STChoice>
                    <STChoice selected onClick={() => { onClose(); onLoad(entry.id) }}>
                      <span style={rounded(17, 700)}>{t('载入这一局')}</span>
                    </STChoice>
                    <div style={{ flex: 1 }} />
                    <button onClick={() => confirmDelete(entry)} style={{ padding: 10, color: 'var(--demonInk)' }} aria-label={t('删除')}>
                      <SFIcon name="trash" size={18} weight="bold" />
                    </button>
                  </div>
                </div>
            ))}
          </div>
        </div>
      )}
      {reviewUsed ? <ReviewView open={reviewing !== null} onClose={() => setReviewing(null)} gameID={reviewing?.id ?? ''} /> : null}
    </div>
  )
}
