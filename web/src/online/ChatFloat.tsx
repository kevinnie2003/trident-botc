// 聊天小窗（2026-12-30 说书人要的，参考微信）：私信、群聊、旁观聊天放进一个小窗，后面的魔典照样能点。
// 电脑、iPad 上拖标题栏挪位置，手机上停在底下半屏。收起后是右下角一个圆钮，写着几条未读；收起、遮挡魔典时不算看过。
// 要不要用小窗在聊天的标题栏上切换，记住上次的（settings.chatFloat）
import { createContext, use, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { grimoireAsks, useHost } from '../net/host'
import { useNav } from '../nav'
import { settings } from '../settings/store'
import { chatTint, ChatTag, type ChatTone } from '../ui/ChatTag'
import { useCompact } from '../ui/compact'
import { useCover } from '../ui/cover'
import { useKeyboardInset } from '../ui/keyboard'
import { rounded, STPageHeader } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

const Floating = createContext(false)
/** 画在小窗里：地方小，少写几行 */
export const useFloating = () => use(Floating)

/** 对方发来的气泡铺多浓。旁观聊天还是灰的 */
export const BUBBLE = 26

const W = 360, H = 500, EDGE = 12
type Chat = Pick<ReturnType<typeof useHost.getState>, 'chatList' | 'chatSeat' | 'chatInPanel' | 'chatRow' | 'chatFollow' | 'openGroup' | 'openWatch'>
/** pos 是拖到哪（左上角），没拖过在右下角；kept 是收起前开着的那个聊天 */
const useFloat = create<{ pos: { x: number; y: number } | null; kept: Chat | null }>(() => ({ pos: null, kept: null }))

const NONE = { showPanel: false, chatList: false, chatSeat: -1, openGroup: '', openWatch: false }
const closeAll = () => useHost.setState({ ...NONE, chatFollow: undefined })
/** 收起：和关掉一样，新消息照样弹通知条；记着开的是哪个，点圆钮接着看 */
function minimize() {
  const { chatList, chatSeat, chatInPanel, chatRow, chatFollow, openGroup, openWatch } = useHost.getState()
  useFloat.setState({ kept: { chatList, chatSeat, chatInPanel, chatRow, chatFollow, openGroup, openWatch } })
  useHost.setState(NONE)
}
function restore() {
  const { kept } = useFloat.getState()
  if (kept) useHost.setState({ ...kept, showPanel: true, ...(kept.openGroup && !useHost.getState().groups.some((g) => g.id === kept.openGroup) ? { openGroup: '', chatList: true } : {}) })
}

const iconButton: React.CSSProperties = { width: 34, height: 34, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }

/** 聊天页的标题栏。tone：整条铺淡色，标题前放标签；back：小窗里左边放“返回” */
export function ChatHeader({ title, onClose, tone, back = false }: { title: string; onClose: () => void; tone?: ChatTone; back?: boolean }) {
  const floating = useFloating(), demo = useNav((s) => s.demo)
  const compact = useCompact()
  const tint = tone ? chatTint(tone, 22, 'var(--mainbg)') : undefined
  if (!floating) {
    return (
      <div style={tone ? { background: tint, borderRadius: 18, padding: compact ? '7px 8px 7px 10px' : '10px 12px 10px 16px', flexShrink: 0 } : undefined}>
      <STPageHeader title={title} mark={tone ? <ChatTag tone={tone} size={compact ? 14 : 19} /> : null} onClose={onClose} extra={demo ? null : (
        // 从联机面板里点开的也收进小窗，面板关掉
        <button aria-label={t('切换为小窗')} title={t('切换为小窗')} onClick={() => { settings().set('chatFloat', true); useHost.setState({ chatInPanel: false }) }} style={{ ...iconButton, width: 38, height: 38, background: 'var(--panel2)' }}><SFIcon name="pip.enter" size={18} /></button>
      )} />
      </div>
    )
  }
  return (
    <div data-float-bar style={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0, ...(tone ? { background: tint, margin: '-8px -14px 0', padding: '8px 6px' } : { margin: '0 -8px' }), touchAction: 'none', cursor: 'grab', flexShrink: 0 }}>
      {back ? <button aria-label={t('返回')} onClick={onClose} style={iconButton}><SFIcon name="chevron.left" size={18} weight="bold" /></button> : <span style={{ width: 8 }} />}
      <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 7, userSelect: 'none' }}>
        {tone ? <ChatTag tone={tone} /> : null}<span style={{ ...rounded(17, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
      </span>
      <button aria-label={t('切换为整页')} title={t('切换为整页')} onClick={() => settings().set('chatFloat', false)} style={iconButton}><SFIcon name="pip.exit" size={16} /></button>
      <button aria-label={t('收起')} title={t('收起')} onClick={minimize} style={iconButton}><SFIcon name="minus" size={17} weight="bold" /></button>
      <button data-close aria-label={t('关闭')} title={t('关闭')} onClick={closeAll} style={iconButton}><SFIcon name="xmark" size={16} weight="bold" /></button>
    </div>
  )
}

/** 拖着标题栏挪窗口，不出屏幕 */
function useDrag(box: React.RefObject<HTMLDivElement | null>, on: boolean) {
  useEffect(() => {
    const el = box.current
    if (!el || !on) return
    const clamp = (x: number, y: number) => ({ x: Math.max(EDGE, Math.min(innerWidth - el.offsetWidth - EDGE, x)), y: Math.max(EDGE, Math.min(innerHeight - el.offsetHeight - EDGE, y)) })
    let grab: { dx: number; dy: number } | null = null
    const down = (e: PointerEvent) => {
      const target = e.target as HTMLElement
      if (e.button || !target.closest('[data-float-bar]') || target.closest('button')) return
      const r = el.getBoundingClientRect()
      grab = { dx: e.clientX - r.left, dy: e.clientY - r.top }
      el.setPointerCapture(e.pointerId)
      e.preventDefault()
    }
    const move = (e: PointerEvent) => { if (grab) useFloat.setState({ pos: clamp(e.clientX - grab.dx, e.clientY - grab.dy) }) }
    const up = () => { grab = null }
    const fit = () => { const { pos } = useFloat.getState(); if (pos) useFloat.setState({ pos: clamp(pos.x, pos.y) }) }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    window.addEventListener('resize', fit)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      window.removeEventListener('resize', fit)
    }
  }, [box, on])
}

export function ChatFloat({ open, children }: { open: boolean; children: ReactNode }) {
  const compact = useCompact()
  const covered = useCover((s) => s.on)
  const online = useHost((s) => !!s.code)
  const showPanel = useHost((s) => s.showPanel)
  const { pos, kept } = useFloat()
  const box = useRef<HTMLDivElement>(null)
  const key = useKeyboardInset(compact && open)
  useDrag(box, open && !compact)
  // 遮挡魔典时私信里也有角色名，一起收起来
  useLayoutEffect(() => { if (open && covered) minimize() }, [open, covered])
  // 又打开了别的聊天、联机面板，或者房间没了：圆钮不要了
  useEffect(() => { if (showPanel || !online) useFloat.setState({ kept: null }) }, [showPanel, online])
  if (!open) return kept && online && !covered && !showPanel ? <Bubble /> : null
  return createPortal(
    <Floating value>
      <div ref={box} role="dialog" aria-label={t('聊天小窗')} className="st-raised" style={{
        position: 'fixed', zIndex: 960, background: 'var(--mainbg)', color: 'var(--ink)', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--line)',
        boxShadow: '0 12px 40px rgba(0,0,0,.28)', animation: 'st-fade .15s ease-out',
        ...(compact
          // 手机：停在底下，键盘弹起来时挪到键盘上面
          ? { left: 8, right: 8, bottom: key.bottom ? key.bottom + 6 : 'calc(env(safe-area-inset-bottom) + 8px)', height: key.bottom ? `min(300px, calc(100dvh - ${key.bottom + 60}px))` : 'min(52dvh, 440px)' }
          : { width: W, height: `min(${H}px, calc(100dvh - ${EDGE * 2}px))`, ...(pos ? { left: pos.x, top: pos.y } : { right: 20, bottom: 20 }) }),
      }}>
        {/* 聊天页铺满这一层，留白也从这里拿（padding: inherit） */}
        <div style={{ position: 'absolute', inset: 0, padding: '8px 14px 0' }}>{children}</div>
      </div>
    </Floating>,
    document.body,
  )
}

/** 收起后的圆钮 */
function Bubble() {
  const compact = useCompact()
  const waiting = useHost((s) => s.whispers.filter((w) => !w.readAt).length + s.groupAsks.length + grimoireAsks(s.room))
  return createPortal(
    <button aria-label={waiting ? t('打开聊天，{n} 条未读', { n: waiting }) : t('打开聊天')} onClick={restore} className="st-raised" style={{
      position: 'fixed', zIndex: 960, right: compact ? 12 : 20, bottom: compact ? 'calc(env(safe-area-inset-bottom) + 132px)' : 20, width: 54, height: 54, borderRadius: '50%',
      background: 'var(--ink)', color: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 20px rgba(0,0,0,.3)', animation: 'st-fade .15s ease-out',
    }}>
      <SFIcon name="bubble.left.and.bubble.right" size={24} />
      {waiting ? <span style={{ ...rounded(13, 900), position: 'absolute', right: -3, top: -3, minWidth: 22, height: 22, boxSizing: 'border-box', padding: '0 6px', borderRadius: 11, background: 'var(--warningRed)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{waiting}</span> : null}
    </button>,
    document.body,
  )
}
