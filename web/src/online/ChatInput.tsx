// 聊天的输入框（私信、群聊、旁观聊天）：回车直接发送，Shift+回车换行，设置里能改成回车换行、Ctrl 或 Shift 加回车发送；左边是发图片，电脑上再多一个表情按钮，手机用自己键盘上的表情。
// 电脑上也能直接粘贴图片
import { useRef, useState } from 'react'
import { PlainTextArea } from '../ui/PlainTextArea'
import { SFIcon } from '../ui/SFIcon'
import { EmojiGrid } from './Reactions'
import { LazyStickerGrid } from '../account/LazyAvatar'
import { useSettings } from '../settings/store'
import { t } from '../i18n'

export function ChatInput({ value, onChange, onSend, onImage, onSticker, avatar, placeholder, style }: { value: string; onChange: (v: string) => void; onSend: () => void; /** 发图片，不给就没有这个按钮（AI 说书的房间、演示房间） */ onImage?: (file: Blob) => void; /** 发装扮表情包，不给就没有；avatar 是自己的头像 */ onSticker?: (id: string) => void; avatar?: string; placeholder: string; style: React.CSSProperties }) {
  const files = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const enterSends = useSettings((s) => s.enterSends)
  return (
    <>
      {onImage ? (
        <>
          <input ref={files} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImage(f) }} />
          <button aria-label={t('发送图片')} title={t('发送图片')} onClick={() => files.current?.click()} style={{ width: 30, height: style.minHeight as number, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)', flexShrink: 0 }}>
            <SFIcon name="photo" size={24} />
          </button>
        </>
      ) : null}
      <div className={onSticker ? undefined : 'mouse-only'} style={{ position: 'relative', flexShrink: 0 }}>
        <button aria-label={t('表情##输入')} aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(!open); input.current?.focus() }} style={{ width: 34, height: style.minHeight as number, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}>
          <SFIcon name="face.smiling" size={24} />
        </button>
        {open ? (
          <>
            <div onMouseDown={(e) => { e.preventDefault(); setOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
            {/* 点表情时光标留在输入框里，选完直接回车 */}
            <div className="st-raised" onMouseDown={(e) => e.preventDefault()} style={{ position: 'absolute', left: onSticker && onImage ? -38 : 0, bottom: 'calc(100% + 8px)', zIndex: 21, padding: 8, borderRadius: 20, background: 'var(--paper)', boxShadow: '0 8px 30px rgba(0,0,0,.22)', animation: 'st-pop .14s ease-out' }}>
              {onSticker ? <div style={{ width: 'min(327px, calc(100vw - 48px))' }}><LazyStickerGrid avatar={avatar} onPick={(id) => { setOpen(false); onSticker(id) }} /></div> : null}
              <div className="mouse-only"><EmojiGrid onPick={(e) => onChange(`${value}${e}`.slice(0, 500))} /></div>
            </div>
          </>
        ) : null}
      </div>
      <PlainTextArea ref={input} value={value} onChange={onChange} maxLength={500} placeholder={placeholder} enterKeyHint={enterSends ? 'send' : 'enter'} enterBreaks={!enterSends} onEnter={() => { setOpen(false); onSend() }} onImage={onImage} style={style} />
    </>
  )
}
