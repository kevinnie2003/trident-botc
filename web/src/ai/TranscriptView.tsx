// 复盘页的“公聊”（有私聊时叫“录音”）：录下来转成的文字（game/transcript.ts），按天分开，每段写几点几分；私聊的标着是谁的手机录的
import { useState, type ReactNode } from 'react'
import { fixCount, type TranscriptLine } from '../game/transcript'
import { phaseText } from '../game/phase'
import { talkWho, talkWhoAll } from '../game/talkWho'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

const time = (at: number) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** “3号 小明”“说书人” */
const recorder = (p: { seat: number; name: string }) => [talkWho(p.seat), p.name].filter(Boolean).join(' ')

/** 一段文字。compare：AI 校对改过的地方，前面划掉的是原来转写的字 */
function LineText({ line, compare }: { line: TranscriptLine; compare: boolean }) {
  if (!compare || !line.fixes?.length) return <>{line.text}</>
  const out: ReactNode[] = []
  let at = 0
  for (const f of line.fixes) {
    out.push(line.text.slice(at, f.i), <s key={f.i} style={{ opacity: 0.5 }}>{f.from}</s>, <b key={`${f.i}b`} style={{ fontWeight: 900 }}>{f.to}</b>)
    at = f.i + f.to.length
  }
  return <>{out}{line.text.slice(at)}</>
}

/** tools：说书人在复盘页里校对录音的按钮、进度（ReviewView.tsx） */
/** note：顶上的说明（旁观页用自己的，不提 AI 复盘；空的就不写，说书人在“记录”里看用） */
export function TranscriptView({ lines, note, tools }: { lines: TranscriptLine[]; note?: string; tools?: ReactNode }) {
  const [compare, setCompare] = useState(false)
  const fixed = fixCount(lines)
  const days: { phase: string; lines: TranscriptLine[] }[] = []
  for (const l of lines) {
    const last = days[days.length - 1]
    if (last && last.phase === l.phase) last.lines.push(l)
    else days.push({ phase: l.phase, lines: [l] })
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {note === '' ? null : <div style={{ ...rounded(13, 600), color: 'color-mix(in srgb, var(--ink) 60%, transparent)', lineHeight: 1.4 }}>
        {note ?? t('白天公聊录音由系统自动转写，不区分发言人，可能存在识别误差，供 AI 复盘参考。')}
        {lines.some((l) => l.private) ? ' ' + t('标有“私聊”的会注明由谁的手机录制、和谁聊。') : ''}
      </div>}
      {tools}
      {fixed ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ ...rounded(15, 700), flex: 1, minWidth: 0 }}>{t('AI 校对更正了 {n} 处', { n: fixed })}</span>
          <button aria-pressed={compare} onClick={() => setCompare(!compare)} style={{ ...rounded(15, 700), flexShrink: 0, padding: '6px 14px', borderRadius: 999, color: compare ? 'var(--paper)' : 'var(--ink)', background: compare ? 'var(--ink)' : 'var(--panel2)' }}>{compare ? t('隐藏原文') : t('对比原文')}</button>
        </div>
      ) : null}
      {days.map((d, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ ...rounded(17, 900), display: 'flex', alignItems: 'center', gap: 6 }}>
            <SFIcon name="sun.max.fill" size={17} weight="black" />{phaseText(d.phase)}
          </div>
          {d.lines.map((l) => (
            <div key={`${l.at}-${l.private?.seat ?? ''}`} className="selectable-text" style={{ display: 'flex', gap: 10, padding: '8px 12px', borderRadius: 12, background: l.private ? 'color-mix(in srgb, #7a5cc0 10%, var(--paper))' : 'var(--paper)' }}>
              <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, var(--ink) 55%, transparent)', flexShrink: 0, paddingTop: 2 }}>{time(l.at)}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                {l.private ? <span style={{ ...rounded(12, 800), color: '#7a5cc0' }}>{l.private.with?.length
                  ? t('私聊 · {name} 和 {who}', { name: recorder(l.private), who: talkWhoAll(l.private.with) })
                  : t('私聊 · {name} 的手机', { name: recorder(l.private) })}</span> : null}
                <span style={{ ...rounded(15, 500), lineHeight: 1.5 }}><LineText line={l} compare={compare} /></span>
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
