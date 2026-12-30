// 复盘页的“公聊”（有私聊时叫“录音”）：录下来转成的文字（game/transcript.ts），按天分开，每段写几点几分；私聊的标着是谁的手机录的
import { useState, type ReactNode } from 'react'
import { fixCount, partsOf, rawText, type TranscriptLine } from '../game/transcript'
import { askReplace, TalkEditor } from './TalkEditor'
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
  if (line.parts) {
    return (
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {line.parts.map((p, i) => (
          <span key={i} style={p.mark ? { fontWeight: 700 } : undefined}>
            {p.mark ? <span aria-label={t('重点')} style={{ display: 'inline-flex', verticalAlign: '-2px', marginRight: 5 }}><SFIcon name="star.fill" size={14} /></span> : null}
            {p.who ? <b style={{ fontWeight: 900 }}>{t('{who}：', { who: talkWhoAll(p.who) })}</b> : null}{p.text}
          </span>
        ))}
        {compare ? <span style={{ color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('原文：{text}', { text: rawText(line) })}</span> : null}
      </span>
    )
  }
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
/** edit：说书人能改（给了才有编辑、批量替换），onSave 收改过的几段 */
export function TranscriptView({ lines: all, note, tools, edit }: { lines: TranscriptLine[]; note?: string; tools?: ReactNode; edit?: { players: number; onSave: (changed: TranscriptLine[]) => void } }) {
  const [compare, setCompare] = useState(false)
  const [editing, setEditing] = useState<TranscriptLine | null>(null)
  const [keyOnly, setKeyOnly] = useState(false)
  const fixed = fixCount(all), byHand = all.filter((l) => l.parts).length
  const marked = all.filter((l) => l.parts?.some((p) => p.mark))
  // 只看重点：只留标了重点的那几句
  const lines = keyOnly && marked.length ? marked.map((l) => ({ ...l, parts: partsOf(l).filter((p) => p.mark) })) : all
  const chip = (on: boolean): React.CSSProperties => ({ ...rounded(14.5, 800), display: 'flex', alignItems: 'center', gap: 5, padding: '7px 13px', borderRadius: 999, color: on ? 'var(--paper)' : 'var(--ink)', background: on ? 'var(--ink)' : 'var(--panel2)' })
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
        {all.some((l) => l.private) ? ' ' + t('标有“私聊”的会注明由谁的手机录制、和谁聊。') : ''}
      </div>}
      {tools}
      {fixed || byHand || edit || marked.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {fixed ? <span style={{ ...rounded(15, 700), flex: '1 1 100%', minWidth: 0 }}>{t('AI 校对更正了 {n} 处', { n: fixed })}</span> : null}
          {edit ? <button data-tour="talk.replace" onClick={() => askReplace(all, edit.onSave)} style={chip(false)}>{t('批量替换')}</button> : null}
          {marked.length ? <button aria-pressed={keyOnly} onClick={() => setKeyOnly(!keyOnly)} style={chip(keyOnly)}><SFIcon name="star.fill" size={13} />{t('只看重点')}</button> : null}
          {fixed || byHand ? <button aria-pressed={compare} onClick={() => setCompare(!compare)} style={chip(compare)}>{compare ? t('隐藏原文') : t('对比原文')}</button> : null}
        </div>
      ) : null}
      {days.map((d, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ ...rounded(17, 900), display: 'flex', alignItems: 'center', gap: 6 }}>
            <SFIcon name="sun.max.fill" size={17} weight="black" />{phaseText(d.phase)}
          </div>
          {d.lines.map((l) => (
            <div key={`${l.at}-${l.private?.seat ?? ''}`} className="selectable-text" style={{ display: 'flex', gap: 10, padding: '8px 12px', borderRadius: 12, background: l.private ? 'color-mix(in srgb, var(--chatPrivate) 10%, var(--paper))' : 'var(--paper)' }}>
              <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, var(--ink) 55%, transparent)', flexShrink: 0, paddingTop: 2 }}>{time(l.at)}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
                {l.private ? <span style={{ ...rounded(12, 800), color: 'var(--chatPrivate)' }}>{l.private.with?.length
                  ? t('私聊 · {name} 和 {who}', { name: recorder(l.private), who: talkWhoAll(l.private.with) })
                  : t('私聊 · {name} 的手机', { name: recorder(l.private) })}</span> : null}
                <span style={{ ...rounded(15, 500), lineHeight: 1.5 }}><LineText line={l} compare={compare} /></span>
              </span>
              {edit ? (
                <button aria-label={t('编辑这一段')} onClick={() => setEditing(all.find((x) => x.at === l.at && x.private?.seat === l.private?.seat) ?? null)} style={{ marginLeft: 'auto', flexShrink: 0, width: 36, height: 36, margin: '-5px -8px -5px auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>
                  <SFIcon name="pencil" size={16} weight="bold" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ))}
      {editing && edit ? <TalkEditor key={`${editing.at}-${editing.private?.seat ?? ''}`} line={editing} players={edit.players} onSave={(l) => edit.onSave([l])} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}
