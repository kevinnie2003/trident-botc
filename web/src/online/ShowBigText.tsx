import { createPortal } from 'react-dom'
import { rounded } from '../ui/kit'

/** 全屏大字：把拼好的话举给玩家看，点哪里都关掉。字少就大一些 */
export function ShowBigText({ text, onClose }: { text: string; onClose: () => void }) {
  const size = text.length <= 8 ? 64 : text.length <= 20 ? 50 : text.length <= 40 ? 40 : 30
  return createPortal(
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 3000, background: 'var(--mainbg)', color: 'var(--ink)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20,
      padding: 'max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom))', animation: 'st-fade .15s ease-out',
    }}>
      <div className="scroll-hidden" style={{ ...rounded(size, 800), lineHeight: 1.25, textAlign: 'center', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '85%', overflowY: 'auto' }}>{text}</div>
    </div>,
    document.body,
  )
}
