// 聊天气泡里的图片，点开看全图
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { shownSize } from '../net/images'
import type { ChatImage } from '../net/protocol'
import { t } from '../i18n'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { useChatImage } from './chatImage'

export function ChatPicture({ img, large = false }: { img: ChatImage; /** 说书人刚发来、整页就显示这一张 */ large?: boolean }) {
  const [url, again] = useChatImage(img.id)
  const [open, setOpen] = useState(false)
  const size: React.CSSProperties = large ? { width: `min(100%, 420px)`, aspectRatio: `${img.w} / ${img.h}`, maxHeight: '100%' } : shownSize(img.w, img.h)
  return (
    <>
      <button
        aria-label={url === null ? t('重新加载图片') : t('查看图片')} onClick={() => { if (url) setOpen(true); else if (url === null) again() }} onDragStart={(e) => e.preventDefault()}
        style={{ ...size, maxWidth: '100%', borderRadius: 14, overflow: 'hidden', background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, WebkitTouchCallout: 'none' }}
      >
        {url ? <img src={url} alt={t('[图片]')} draggable={false} style={{ width: '100%', height: '100%', objectFit: large ? 'contain' : 'cover', display: 'block' }} />
          : url === null ? <span style={{ ...rounded(13, 700), padding: 8, color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('图片加载失败')}</span>
          : <SFIcon name="photo" size={24} style={{ opacity: 0.35 }} />}
      </button>
      {open && url ? <FullPicture url={url} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function FullPicture({ url, onClose }: { url: string; onClose: () => void }) {
  useBackLayer(true, onClose)
  /** 点一下放大到原大小，能拖着看；再点一下缩回去 */
  const [big, setBig] = useState(false)
  return createPortal(
    <div data-alert-host onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: '#000', animation: 'st-fade .12s ease-out' }}>
      <div className="scroll-hidden" style={{ position: 'absolute', inset: 0, overflow: big ? 'auto' : 'hidden', display: 'flex' }}>
        <img
          src={url} alt={t('[图片]')} onClick={(e) => { e.stopPropagation(); setBig(!big) }}
          style={big ? { margin: 'auto', width: 'max(200vw, 100%)', maxWidth: 'none', cursor: 'zoom-out' } : { margin: 'auto', maxWidth: '100%', maxHeight: '100%', cursor: 'zoom-in' }}
        />
      </div>
      <button data-close aria-label={t('关闭')} onClick={onClose} style={{ position: 'absolute', top: 'max(14px, env(safe-area-inset-top))', right: 14, width: 40, height: 40, borderRadius: 20, background: 'rgba(60,60,60,.7)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <SFIcon name="xmark" size={20} weight="bold" />
      </button>
    </div>,
    document.body,
  )
}
