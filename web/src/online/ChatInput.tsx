// 聊天的输入框（私信、群聊、旁观聊天）：回车直接发送，Shift+回车换行；电脑上左边多一个表情按钮，手机用自己键盘上的表情
import { useRef, useState } from 'react'
import { PlainTextArea } from '../ui/PlainTextArea'
import { SFIcon } from '../ui/SFIcon'
import { EmojiGrid } from './Reactions'
import { t } from '../i18n'

export function ChatInput({ value, onChange, onSend, placeholder, style }: { value: string; onChange: (v: string) => void; onSend: () => void; placeholder: string; style: React.CSSProperties }) {
  const input = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="mouse-only" style={{ position: 'relative', flexShrink: 0 }}>
        <button aria-label={t('表情##输入')} aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(!open); input.current?.focus() }} style={{ width: 34, height: style.minHeight as number, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}>
          <SFIcon name="face.smiling" size={24} />
        </button>
        {open ? (
          <>
            <div onMouseDown={(e) => { e.preventDefault(); setOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
            {/* 点表情时光标留在输入框里，选完直接回车 */}
            <div className="st-raised" onMouseDown={(e) => e.preventDefault()} style={{ position: 'absolute', left: 0, bottom: 'calc(100% + 8px)', zIndex: 21, padding: 8, borderRadius: 20, background: 'var(--paper)', boxShadow: '0 8px 30px rgba(0,0,0,.22)', animation: 'st-pop .14s ease-out' }}>
              <EmojiGrid onPick={(e) => onChange(`${value}${e}`.slice(0, 500))} />
            </div>
          </>
        ) : null}
      </div>
      <PlainTextArea ref={input} value={value} onChange={onChange} maxLength={500} placeholder={placeholder} enterKeyHint="send" onEnter={() => { setOpen(false); onSend() }} style={style} />
    </>
  )
}
