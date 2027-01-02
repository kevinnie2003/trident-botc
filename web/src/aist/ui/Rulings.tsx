// 结算页“判定”那一页：说书人每一次判定做了什么、为什么，夜里叫了谁、没叫谁
import { t } from '../../i18n'
import { rounded } from '../../ui/kit'
import type { Ruling } from '../types'
import { atText, opLine, rulingTitle, setupLines, wakeLine } from './words'

const small: React.CSSProperties = { ...rounded(13, 700), color: 'var(--muted)', lineHeight: 1.45 }

export function Rulings({ list }: { list: readonly Ruling[] }) {
  // 什么都没发生的判定不列
  const shown = list.filter((r) => r.why || r.ops.length || r.wakes?.length || r.failed)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {shown.map((r, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '10px 14px', borderRadius: 14, background: 'var(--paper)', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
            <span style={{ ...rounded(15, 900), flex: 1, minWidth: 0, lineHeight: 1.35 }}>{rulingTitle(r)}</span>
            <span style={{ ...small, flexShrink: 0 }}>{atText(r.at)}</span>
          </div>
          {setupLines(r).map((x) => (
            <div key={x.label} style={{ ...rounded(14, 700), lineHeight: 1.45, display: 'flex', gap: 10 }}>
              <span style={{ ...small, flexShrink: 0, minWidth: 54, lineHeight: 'inherit' }}>{x.label}</span><span style={{ minWidth: 0 }}>{x.roles.join(t('、'))}</span>
            </div>
          ))}
          {r.ops.map((op, k) => <div key={k} style={{ ...rounded(14, 700), lineHeight: 1.4 }}>{opLine(op)}</div>)}
          {r.wakes?.map((w, k) => (
            <div key={`w${k}`} style={{ ...rounded(14, 700), lineHeight: 1.4 }}>{wakeLine(w)}{w.why ? <span style={{ ...small, marginLeft: 6 }}>{w.why}</span> : null}</div>
          ))}
          {r.failed ? <div style={small}>{t('判定失败，按默认规则处理')}</div> : r.why ? <div style={small}>{r.why}</div> : null}
        </div>
      ))}
    </div>
  )
}
