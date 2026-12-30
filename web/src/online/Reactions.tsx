// 聊天里长按一条消息加表情回应（像 iMessage，2026-12-30 用户要的）：电脑上点气泡旁边的笑脸，或者右键。
// 私信、群聊、旁观聊天，说书人和玩家两边都用。回应不发通知、不算未读
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { countReactions, EMOJI, onlyEmoji, QUICK_EMOJI } from '../game/emoji'
import type { Reaction } from '../net/protocol'
import { useBackLayer } from '../ui/backLayer'
import { showAlert } from '../ui/Alert'
import { usePress } from '../ui/gestures'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

/** 只有表情的消息：放大，不画气泡。接在气泡的样式后面 */
export const emojiStyle = (text: string): React.CSSProperties =>
  onlyEmoji(text) ? { fontSize: 44, lineHeight: 1.15, padding: '0 2px', background: 'none', border: 'none' } : {}

const faces: React.CSSProperties = { fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif', lineHeight: 1 }

export function EmojiGrid({ onPick, picked }: { onPick: (emoji: string) => void; picked?: string }) {
  return (
    <div className="scroll-hidden" style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 36px)', gap: 2, maxHeight: 228, overflowY: 'auto' }}>
      {EMOJI.map((e) => (
        <button key={e} aria-label={e} onClick={() => onPick(e)} className="hover-fill" style={{ ...faces, fontSize: 25, width: 36, height: 36, borderRadius: 10, background: picked === e ? 'color-mix(in srgb, var(--ink) 16%, transparent)' : undefined }}>{e}</button>
      ))}
    </div>
  )
}

interface Props {
  /** 我这边发的（靠右） */
  mine: boolean
  /** 消息的字，“复制”用；图片是空的 */
  text: string
  reacts?: readonly Reaction[]
  /** 我在回应里的编号（座位号、host、旁观的编号） */
  me: string
  nameOf: (r: Reaction) => string
  /** 返回 false 是没发出去 */
  onReact: (emoji: string) => boolean | void
  children: React.ReactNode
}

export function Reactable({ mine, text, reacts = [], me, nameOf, onReact, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<DOMRect | null>(null)
  const open = () => setAt(box.current?.getBoundingClientRect() ?? null)
  const press = usePress({ onLongPress: open, longPressSeconds: 0.35 })
  const side = mine ? 'left' : 'right'
  return (
    <div
      ref={box} className="react-line" {...press}
      // 鼠标按着是在选字，不算长按
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') press.onPointerDown(e) }}
      onContextMenu={(e) => {
        if (window.getSelection()?.toString()) return
        e.preventDefault()
        open()
      }}
      style={{ position: 'relative', maxWidth: '100%', minWidth: 0, display: 'flex', marginTop: reacts.length ? 15 : 0 }}
    >
      {children}
      {reacts.length ? (
        <button aria-label={t('表情回应')} onClick={open} style={{
          position: 'absolute', top: -19, [side]: -10, height: 26, padding: '0 6px', borderRadius: 13, display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
          background: 'var(--panel2)', color: 'var(--ink)', border: '2px solid var(--mainbg)', boxSizing: 'border-box',
        }}>
          {countReactions(reacts).slice(0, 4).map((x) => <span key={x.emoji} style={{ ...faces, fontSize: 14 }}>{x.emoji}</span>)}
          {reacts.length > 1 ? <span style={rounded(12, 800)}>{reacts.length}</span> : null}
        </button>
      ) : null}
      <button aria-label={t('表情回应')} onClick={open} className="react-more" style={{ position: 'absolute', top: '50%', marginTop: -15, [side]: -36, width: 30, height: 30, alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}>
        <SFIcon name="face.smiling" size={19} />
      </button>
      {at ? <ReactMenu {...{ mine, text, reacts, me, nameOf, onReact, at }} onClose={() => setAt(null)}>{children}</ReactMenu> : null}
    </div>
  )
}

const GAP = 12

function ReactMenu({ mine, text, reacts = [], me, nameOf, onReact, at, onClose, children }: Props & { at: DOMRect; onClose: () => void }) {
  useBackLayer(true, onClose)
  const [more, setMore] = useState(false)
  const picked = reacts.find((r) => r.by === me)?.emoji
  // 长按弹出来时手指还没松，松手那一下会点在这层上：按下是在这层里的才算点空白处
  const pressed = useRef(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  const box = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number | null>(null)
  // 气泡留在原来的地方，上面放表情、下面放“复制”；放不下就整个挪一挪
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const bubble = el.querySelector<HTMLElement>('[data-bubble]')!
    const safe = Number.parseFloat(getComputedStyle(el).paddingTop) || GAP
    setTop(Math.max(safe, Math.min(at.top - bubble.offsetTop, window.innerHeight - el.offsetHeight - GAP)))
  }, [at, more])
  const pick = (emoji: string) => {
    onClose()
    if (onReact(emoji === picked ? '' : emoji) === false) showAlert({ title: t('网络异常，恢复连接后重试。'), buttons: [{ label: t('好') }] })
  }
  const copy = () => { void navigator.clipboard?.writeText(text).catch(() => {}); onClose() }
  const card: React.CSSProperties = { background: 'var(--paper)', color: 'var(--ink)', boxShadow: '0 8px 30px rgba(0,0,0,.22)' }
  return createPortal(
    <div
      data-alert-host onClick={() => { if (pressed.current) onClose() }} onPointerDown={(e) => { e.stopPropagation(); pressed.current = true }} onContextMenu={(e) => e.preventDefault()}
      style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,.32)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)', animation: 'st-fade .12s ease-out' }}
    >
      <div ref={box} style={{
        position: 'absolute', top: top ?? 0, visibility: top === null ? 'hidden' : undefined, display: 'flex', flexDirection: 'column', gap: 8, alignItems: mine ? 'flex-end' : 'flex-start',
        ...(mine ? { right: Math.max(GAP, window.innerWidth - at.right) } : { left: Math.max(GAP, Math.min(at.left, window.innerWidth - 330)) }), maxWidth: `calc(100vw - ${GAP * 2}px)`,
      }}>
        <div className="st-raised" onClick={(e) => e.stopPropagation()} style={{ ...card, borderRadius: more ? 20 : 26, padding: more ? 8 : 5, display: 'flex', gap: 2, animation: 'st-pop .14s ease-out' }}>
          {more ? <EmojiGrid onPick={pick} picked={picked} /> : (
            <>
              {(picked && !QUICK_EMOJI.includes(picked) ? [picked, ...QUICK_EMOJI.slice(0, 5)] : QUICK_EMOJI).map((e) => (
                <button key={e} aria-label={e} onClick={() => pick(e)} className="hover-fill" style={{ ...faces, fontSize: 25, width: 42, height: 42, borderRadius: 21, background: picked === e ? 'color-mix(in srgb, var(--ink) 16%, transparent)' : undefined }}>{e}</button>
              ))}
              <button aria-label={t('更多表情')} onClick={() => setMore(true)} className="hover-fill" style={{ width: 42, height: 42, borderRadius: 21, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}>
                <SFIcon name="plus" size={20} weight="bold" />
              </button>
            </>
          )}
        </div>
        <div data-bubble style={{ width: at.width, display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', maxHeight: '45vh', overflow: 'hidden', borderRadius: 14, color: 'var(--ink)', background: !text || onlyEmoji(text) ? undefined : 'var(--mainbg)' }}>{children}</div>
        <div className="st-raised" onClick={(e) => e.stopPropagation()} style={{ ...card, borderRadius: 16, minWidth: 160, maxWidth: 280, overflow: 'hidden' }}>
          {reacts.length ? (
            <div className="scroll-hidden" style={{ maxHeight: 180, overflowY: 'auto', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              {reacts.map((r) => (
                <div key={r.by} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 14px', ...rounded(15, 700) }}>
                  <span style={{ ...faces, fontSize: 18 }}>{r.emoji}</span>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.by === me ? t('我') : nameOf(r)}</span>
                </div>
              ))}
            </div>
          ) : null}
          {text ? <button onClick={copy} className="hover-fill" style={{ ...rounded(16, 700), width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', color: 'var(--ink)' }}>
            {t('复制')}<SFIcon name="doc.on.doc" size={16} />
          </button> : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}
