// 自己选头像照哪一块：直接拖动、双指缩放那个圆头像，看到的就是保存后的样子
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { clampCrop, encodeLook, MAX_CROP, MIN_CROP, type Crop, type Look } from './look'
import { headCrop, LookFigure } from './LookFigure'

export function LookCrop({ look, onDone, onClose }: { look: Look; onDone: (crop: Crop | undefined) => void; onClose: () => void }) {
  useBackLayer(true, onClose)
  const [crop, setCrop] = useState(look.crop)
  const size = Math.min(300, window.innerWidth - 72)
  const box = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  // 拖动时不取整：手指慢慢移也跟得上
  const at = useRef<Crop>(look.crop ?? headCrop(look))
  const put = (c: Crop) => {
    const s = Math.min(MAX_CROP, Math.max(MIN_CROP, c.s)), keep = clampCrop({ ...c, s })
    // 到边了就停在边上，往回拖马上能动
    at.current = { x: Math.abs(keep.x - c.x) > 1 ? keep.x : c.x, y: Math.abs(keep.y - c.y) > 1 ? keep.y : c.y, s }
    setCrop(keep)
  }
  /** 绕着圆心缩放 */
  const zoom = (s: number) => { const c = at.current, to = Math.min(MAX_CROP, Math.max(MIN_CROP, s)); put({ x: c.x + (c.s - to) / 2, y: c.y + (c.s - to) / 2, s: to }) }
  const wheel = useRef(zoom)
  useEffect(() => { wheel.current = zoom })
  useEffect(() => {
    const el = box.current
    // React 的 onWheel 拦不住页面滚动
    const on = (e: WheelEvent) => { e.preventDefault(); wheel.current(at.current.s * (1 + e.deltaY / 600)) }
    el?.addEventListener('wheel', on, { passive: false })
    return () => el?.removeEventListener('wheel', on)
  }, [])
  const move = (e: React.PointerEvent) => {
    const all = fingers.current, was = all.get(e.pointerId)
    if (!was) return
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1], now = { x: e.clientX, y: e.clientY }
    all.set(e.pointerId, now)
    const c = at.current
    if (other) {
      const far = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y))
      zoom(c.s * far(was) / far(now))
    } else put({ ...c, x: c.x - (now.x - was.x) * c.s / size, y: c.y - (now.y - was.y) * c.s / size })
  }
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId) }
  const pill: React.CSSProperties = { ...rounded(16, 900), flex: 1, height: 46, borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }
  const now = crop?.s ?? headCrop(look).s
  return createPortal(
    <div role="dialog" aria-label={t('头像范围')} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1100, padding: 16, background: 'var(--sheetdim)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'st-fade .15s ease-out' }}>
      <div className="st-raised" onClick={(e) => e.stopPropagation()} style={{ width: size + 40, maxWidth: '100%', boxSizing: 'border-box', padding: 20, borderRadius: 28, background: 'var(--paper)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={rounded(20, 900)}>{t('头像范围')}</span>
          <button disabled={!crop} onClick={() => { at.current = headCrop({ ...look, crop: undefined }); setCrop(undefined) }} style={{ ...rounded(14, 800), color: 'var(--ink)', opacity: crop ? 1 : 0.35, padding: '6px 0' }}>{t('恢复默认')}</button>
        </div>
        <div ref={box} data-crop onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', touchAction: 'none', cursor: 'grab' }}>
          <LookFigure code={encodeLook({ ...look, crop })} size={size} crop="head" radius={0} />
        </div>
        {/* 往右是放大 */}
        <input type="range" aria-label={t('缩放')} min={MIN_CROP} max={MAX_CROP} value={MIN_CROP + MAX_CROP - now} onChange={(e) => zoom(MIN_CROP + MAX_CROP - Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--ink)' }} />
        <div style={{ display: 'flex', gap: 10, width: '100%' }}>
          <button data-close onClick={onClose} style={pill}>{t('取消')}</button>
          <button onClick={() => onDone(crop)} style={{ ...pill, background: 'var(--ink)', color: 'var(--paper)' }}>{t('完成')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
