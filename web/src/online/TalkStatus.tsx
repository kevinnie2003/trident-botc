// 录音情况：录了多久、几段转成了文字、几段没转成，每一项写是什么意思（说书人和玩家共用，2026-12-23 用户要的）。
// 页面上不放整条的提示（2027-01-01 用户嫌占地方）：玩家在计时那一行的一格（player/TalkCell.tsx），说书人在麦克风按钮上（RecordButton.tsx），都是点开才看
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { showAlert } from '../ui/Alert'
import { SFIcon } from '../ui/SFIcon'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import type { TalkCount } from './talkCount'

export const RED = '#d23a3a'
const dim = 'color-mix(in srgb, var(--ink) 62%, transparent)'

/** 没转成的另外用红字写。stuck：说书人的 Key 不对、没余额，停着等 */
export function talkText(c: TalkCount, stuck = false): string[] {
  if (!c.total) return [t('每半分钟自动转写一次')]
  if (c.done === c.total) return [t('录了 {n} 段，已全部转写', { n: c.total })]
  if (c.waiting === c.total && !stuck) return [t('录了 {n} 段，正在转写', { n: c.total })]
  return [
    t('录了 {n} 段', { n: c.total }),
    c.done ? t('{n} 段已转写', { n: c.done }) : '',
    c.waiting ? (stuck ? t('{n} 段等待转写', { n: c.waiting }) : t('{n} 段正在转写', { n: c.waiting })) : '',
    c.empty ? t('{n} 段无有效语音', { n: c.empty }) : '',
  ].filter(Boolean)
}

/** “记录”的“录音”最上面那一行：地方够，写全 */
export function TalkStatus({ count, stuck, urgent, help }: { count: TalkCount; stuck?: boolean; urgent?: string; help: ReactNode }) {
  const parts = talkText(count, stuck)
  return (
    <button onClick={() => showAlert({ title: t('录音情况'), content: help })} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 36, textAlign: 'left', color: 'var(--ink)' }}>
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35, ...rounded(13, 700) }}>
        {[...parts, ...(count.failed ? [t('{n} 段转写失败', { n: count.failed })] : [])].map((x, i, all) => (
          <Fragment key={i}><span style={{ whiteSpace: 'nowrap', color: i === parts.length ? RED : undefined }}>{x}</span>{i < all.length - 1 ? t('，') : ''}</Fragment>
        ))}
        {urgent ? <span style={{ display: 'block', color: RED }}>{urgent}</span> : null}
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0, padding: '0 4px', ...rounded(13, 700), color: dim }}><SFIcon name="info.circle" size={14} />{t('说明')}</span>
    </button>
  )
}

/** 录着的时间，每秒自己走 */
export function TalkTime({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000))
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
}

export const RecDot = ({ size = 8 }: { size?: number }) => <span className="rec-dot" role="img" aria-label={t('正在录音')} style={{ width: size, height: size, borderRadius: '50%', background: RED, flexShrink: 0 }} />

/** 说明：一项一行，写有几段、是什么意思。where 是转好的文字在哪里看；没有的情况（还在转、没听到人声）不列 */
export function TalkHelp({ count, stuck, where, note }: { count: TalkCount; stuck?: boolean; where: string; note?: string }) {
  const rows: [string, string, number, boolean?][] = [
    [t('一共录了'), t('每半分钟算一段'), count.total],
    [t('已转写'), where, count.done],
    ...(count.waiting ? [[stuck ? t('等待转写') : t('正在转写'), stuck ? t('OpenAI Key 无效或余额不足，修正后自动恢复转写') : t('停止录音后仍会继续转写'), count.waiting] as [string, string, number]] : []),
    ...(count.empty ? [[t('无有效语音'), t('未检测到有效语音或距麦克风过远'), count.empty] as [string, string, number]] : []),
    [t('转写失败'), t('网络异常或多次重试失败，未能生成转写文本'), count.failed, count.failed > 0],
  ]
  return (
    <div style={{ textAlign: 'left' }}>
      {rows.map(([name, what, n, red], i) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={rounded(16, 800)}>{name}</div>
            <div style={{ ...rounded(13, 600), lineHeight: 1.4, color: dim }}>{what}</div>
          </div>
          <span style={{ ...rounded(17, 800), flexShrink: 0, color: red ? RED : undefined }}>{t('{n} 段', { n })}</span>
        </div>
      ))}
      {note ? <div style={{ ...rounded(13, 600), lineHeight: 1.4, color: dim, paddingTop: 9, borderTop: '1px solid var(--line)' }}>{note}</div> : null}
    </div>
  )
}
