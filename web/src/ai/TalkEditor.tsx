// 说书人手动改录音转写：改字、把一段拆成几句、标是谁说的、标重点（2026-12-30 说书人要的），和整局批量替换。
// 记录里的“录音”（正开着的局）和复盘页的“录音”（存档）都用；存到哪由 onSave 定
import { useRef, useState } from 'react'
import { clockOf, countWord, editLine, partsOf, rawText, replaceWord, type TalkPart, type TranscriptLine } from '../game/transcript'
import { talkWho } from '../game/talkWho'
import { PlainTextArea } from '../ui/PlainTextArea'
import { Page } from '../ui/Page'
import { showAlert } from '../ui/Alert'
import { SFIcon } from '../ui/SFIcon'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

const box: React.CSSProperties = { ...rounded(16, 500), lineHeight: 1.5, padding: '9px 12px', borderRadius: 12, background: 'var(--panel2)', color: 'var(--ink)', overflowWrap: 'anywhere' }
const small = (on = false): React.CSSProperties => ({ ...rounded(14, 800), display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 999, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)' })

/** 光标在框里的第几个字，不在框里是 -1 */
function caretIn(el: HTMLElement | null): number {
  const sel = window.getSelection()
  if (!el || !sel?.rangeCount || !el.contains(sel.focusNode)) return -1
  const r = document.createRange()
  r.selectNodeContents(el)
  r.setEnd(sel.focusNode!, sel.focusOffset)
  return r.toString().length
}

const SENTENCE = /(?<=[。！？!?；;])\s*/

export function TalkEditor({ line, players, onSave, onClose }: { line: TranscriptLine; players: number; onSave: (l: TranscriptLine) => void; onClose: () => void }) {
  // 每一句给一个编号当 key，拆开、合并时别的输入框不重画
  const next = useRef(0)
  const keyed = (list: TalkPart[]) => list.map((p) => ({ ...p, key: next.current++ }))
  const [parts, setParts] = useState(() => keyed(partsOf(line)))
  const boxes = useRef(new Map<number, HTMLDivElement>())
  const change = (at: number, p: Partial<TalkPart>) => setParts((l) => l.map((x, i) => (i === at ? { ...x, ...p } : x)))
  const splitAt = (at: number, pos: number) => setParts((l) => {
    const p = l[at], a = p.text.slice(0, pos).trim(), b = p.text.slice(pos).trim()
    // 后半句多半是另一个人说的，不带说话人
    return a && b ? [...l.slice(0, at), { ...p, text: a }, ...keyed([{ text: b }]), ...l.slice(at + 1)] : l
  })
  const merge = (at: number) => setParts((l) => [...l.slice(0, at - 1), { ...l[at - 1], text: `${l[at - 1].text} ${l[at].text}`.trim(), mark: l[at - 1].mark || l[at].mark }, ...l.slice(at + 1)])
  const sentences = parts.length === 1 ? parts[0].text.split(SENTENCE).filter((x) => x.trim()) : []
  const save = () => { onSave(editLine(line, parts)); onClose() }
  const changed = line.raw !== undefined || !!line.fixes?.length
  return (
    <Page title={t('编辑转写 {time}', { time: clockOf(line.at) })} onClose={onClose} zIndex={130} width={640} right={<button data-tour="talk.save" onClick={save} style={{ ...small(true), fontSize: 16, padding: '8px 16px' }}>{t('保存')}</button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 14px 20px' }}>
        <div style={{ ...rounded(13.5, 600), color: 'var(--muted)', lineHeight: 1.45 }}>{t('将光标放在两人说话之间并点击“拆开”，再分别选择说话人。')}</div>
        {parts.map((p, i) => (
          <div key={p.key} style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: 12, borderRadius: 16, background: 'var(--paper)' }}>
            <PlainTextArea
              ref={(el) => { if (el) boxes.current.set(p.key, el); else boxes.current.delete(p.key) }}
              singleLine value={p.text} onChange={(text) => change(i, { text })} maxLength={2000} style={box}
              onEnter={() => { const at = caretIn(boxes.current.get(p.key) ?? null); if (at > 0) splitAt(i, at) }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label={t('说话人')}>
              {[...Array.from({ length: players }, (_, k) => k), -1].map((seat) => {
                const on = !!p.who?.includes(seat)
                return (
                  <button key={seat} aria-pressed={on} aria-label={talkWho(seat)} onClick={() => change(i, { who: on ? p.who!.filter((x) => x !== seat) : [...(p.who ?? []), seat] })} style={{
                    ...rounded(15, 800), minWidth: 36, height: 36, padding: seat < 0 ? '0 11px' : 0, borderRadius: 18, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)',
                  }}>{seat < 0 ? t('说书人') : seat + 1}</button>
                )
              })}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button aria-pressed={!!p.mark} onClick={() => change(i, { mark: !p.mark })} style={small(!!p.mark)}><SFIcon name="star.fill" size={13} />{t('重点')}</button>
              {/* 点按钮时光标不能离开输入框，不然不知道拆在哪 */}
              <button onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => {
                const at = caretIn(boxes.current.get(p.key) ?? null)
                if (at > 0 && at < p.text.length) splitAt(i, at)
                else showAlert({ title: t('请先将光标放在要拆开的位置'), buttons: [{ label: t('知道了') }] })
              }} style={small()}>{t('拆开')}</button>
              {sentences.length > 1 ? <button onClick={() => setParts(keyed(sentences.map((text) => ({ text: text.trim(), who: p.who, mark: p.mark }))))} style={small()}>{t('按句拆开')}</button> : null}
              {i ? <button onClick={() => merge(i)} style={small()}>{t('并入上一句')}</button> : null}
            </div>
          </div>
        ))}
        {changed ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, padding: '2px 4px' }}>
            <div className="selectable-text" style={{ ...rounded(14, 500), color: 'var(--muted)', lineHeight: 1.5 }}>{t('原文：{text}', { text: rawText(line) })}</div>
            <button onClick={() => setParts(keyed([{ text: rawText(line) }]))} style={small()}>{t('恢复原文')}</button>
          </div>
        ) : null}
      </div>
    </Page>
  )
}

/** 批量替换的弹框：写原来的词、换成什么，下面写着有几处 */
function ReplaceForm({ lines, words }: { lines: readonly TranscriptLine[]; words: { from: string; to: string } }) {
  const [now, setNow] = useState({ ...words })
  const put = (p: Partial<typeof now>) => { Object.assign(words, p); setNow({ ...words }) }
  const from = now.from.trim()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9, textAlign: 'left' }}>
      <PlainTextArea singleLine autoFocus value={now.from} onChange={(from) => put({ from })} placeholder={t('原来的词，例如“溺死人”')} maxLength={40} style={box} />
      <PlainTextArea singleLine value={now.to} onChange={(to) => put({ to })} placeholder={t('替换为，例如“逆时针”')} maxLength={40} style={box} />
      <div aria-live="polite" style={{ ...rounded(14, 700), color: 'var(--muted)', minHeight: 20 }}>{from ? t('共 {n} 处', { n: countWord(lines, from) }) : ''}</div>
    </div>
  )
}

export function askReplace(lines: readonly TranscriptLine[], onSave: (changed: TranscriptLine[]) => void) {
  const words = { from: '', to: '' }
  showAlert({
    title: t('批量替换'),
    content: <ReplaceForm lines={lines} words={words} />,
    buttons: [{ label: t('取消'), role: 'cancel' }, {
      label: t('全部替换'), action: () => {
        const from = words.from.trim(), to = words.to.trim()
        const changed = from && from !== to ? replaceWord(lines, from, to) : []
        if (changed.length) onSave(changed)
      },
    }],
  })
}
