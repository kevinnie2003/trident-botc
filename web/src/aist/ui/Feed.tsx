// 白天的记录：公开的事按顺序排，试玩局里大家打字说的话插在中间
import { useEffect, useRef } from 'react'
import { t } from '../../i18n'
import { rounded } from '../../ui/kit'
import { SFIcon } from '../../ui/SFIcon'
import type { PublicEntry } from '../view'
import { atText, publicText, type Names } from './words'

/** 一句话。after 是说的时候公开的事有几条（openLog 的长度），排在它们后面 */
export interface Line { id: string; from: number; text: string; after: number }

const divider: React.CSSProperties = { ...rounded(12, 800), color: 'var(--muted)', alignSelf: 'center', padding: '6px 0 2px' }

export function Bubble({ from, text, names, me }: { from: number; text: string; names: Names; me: number }) {
  const mine = from === me
  return (
    <div style={{ display: 'flex', gap: 7, alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', flexDirection: mine ? 'row-reverse' : 'row' }}>
      <span style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0, background: 'var(--panel2)', display: 'flex', alignItems: 'center', justifyContent: 'center', ...rounded(13, 900) }}>{from < 0 ? <SFIcon name="moon.fill" size={13} /> : from + 1}</span>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, alignItems: mine ? 'flex-end' : 'flex-start' }}>
        {mine ? null : <span style={{ ...rounded(11, 700), color: 'var(--muted)' }}>{from < 0 ? t('说书人') : names[from]}</span>}
        <span className="selectable-text" style={{
          ...rounded(15, 600), lineHeight: 1.4, padding: '7px 11px', borderRadius: 14, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap',
          background: mine ? 'var(--ink)' : 'var(--paper)', color: mine ? 'var(--paper)' : 'var(--ink)',
        }}>{text}</span>
      </div>
    </div>
  )
}

/** 只留今天的：换了天，前面的就不显示了 */
export const today = (log: PublicEntry[]) => log.slice(log.findLastIndex((e) => e.k === 'phase'))

/** 上下还有没露出来的，那一头就淡出 */
function fade(el: HTMLElement) {
  const up = el.scrollTop > 2, more = el.scrollHeight - el.scrollTop - el.clientHeight > 2
  el.style.maskImage = up || more ? `linear-gradient(${up ? 'transparent, #000 22px' : '#000, #000'}, ${more ? '#000 calc(100% - 22px), transparent' : '#000'})` : ''
}

export function Feed({ log, lines = [], names, me, foot, stick = true, brief }: { /** 地方小：提名和票数并成一行，谁投的看记录页 */ brief?: boolean; log: PublicEntry[]; lines?: readonly Line[]; names: Names; me: number; foot?: React.ReactNode; stick?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  // 原来就在最底下的才跟着往下滚，往上翻的时候不打断
  const low = useRef(true)
  useEffect(() => {
    const el = box.current
    if (!el || !stick) return
    const down = () => { if (low.current) el.scrollTop = el.scrollHeight; if (brief) fade(el) }
    down()
    // 框变矮了也停在最新的一条
    const seen = new ResizeObserver(down)
    seen.observe(el)
    return () => seen.disconnect()
  })
  const said = (i: number) => lines.filter((l) => l.after === i).map((l) => <Bubble key={l.id} from={l.from} text={l.text} names={names} me={me} />)
  return (
    <div ref={box} onScroll={(e) => { const el = e.currentTarget; low.current = el.scrollHeight - el.scrollTop - el.clientHeight < (brief ? 8 : 60); if (brief) fade(el) }}
      className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column', gap: brief ? 3 : 8 }}>
      {log.length === 0 && !lines.length ? <div style={{ ...rounded(15, 600), color: 'var(--muted)' }}>{t('暂无记录')}</div> : null}
      {log.map((e, i) => {
        const full = publicText(e, names), vote = brief && e.k === 'nominate' ? log.slice(i + 1).find((v) => v.k === 'vote' && v.from === e.from && v.to === e.to) : undefined
        if (brief && e.k === 'vote' && !e.secret) return null
        const x = full && vote?.k === 'vote' && !vote.secret ? { ...full, text: t('{what}，{n} 票', { what: full.text, n: vote.count }) } : full
        return [
          // 这一夜没有公开的事就不写标题
          e.k === 'phase' && log[i + 1]?.k === 'phase' && !lines.some((l) => l.after === e.i + 1) ? null
            : e.k === 'phase' ? <span key={`p${i}`} style={divider}>{atText(e.at)}</span>
            : x?.text ? <span key={`e${i}`} style={{ ...rounded(14, x.strong ? 900 : 700), color: x.strong ? 'var(--ink)' : 'var(--muted)', alignSelf: 'center', textAlign: 'center', lineHeight: 1.4, maxWidth: '92%', wordBreak: 'keep-all', overflowWrap: 'anywhere', ...(x.strong ? { background: 'var(--panel2)', padding: '5px 12px', borderRadius: 999 } : {}) }}>{x.text}</span> : null,
          ...said(e.i + 1),
        ]
      })}
      {foot}
    </div>
  )
}
