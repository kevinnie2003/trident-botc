// 玩家页上的几条提示和计时：开通知、说书人开了新房间、账号那一行、倒计时（2026-12-21 从 PlayerApp.tsx 拆出来）
import { useState, useEffect } from 'react'
import { t } from '../i18n'
import { moveToRoom, syncPush, usePlayer } from '../net/player'
import { type PushState, pushState, askPermission } from '../net/push'
import { rounded, mono } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { clockText } from '../ui/clockText'
import { useAccount, accountAvailable } from '../net/account'
import { MePage } from './lazyParts'
import { TalkCell } from './TalkCell'
import { PlayerMicCell } from '../remote/lazyVoice'

/** 开通知：说书人找你时，就算切到别的 app 也会弹提醒 */
export function PushPrompt() {
  const [state, setState] = useState<PushState>(() => pushState())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('RoomPushHint') === state } catch { return false } })
  // 在账号页里开了、或者在系统设置里改了：跟着更新
  useEffect(() => {
    const check = () => setState(pushState())
    window.addEventListener('push-state', check)
    document.addEventListener('visibilitychange', check)
    return () => { window.removeEventListener('push-state', check); document.removeEventListener('visibilitychange', check) }
  }, [])
  if (state === 'granted' || (hidden && state === 'unsupported')) return null
  const dismiss = () => {
    try { localStorage.setItem('RoomPushHint', state) } catch { /* 存不了就算了 */ }
    setHidden(true)
  }
  const enable = async () => {
    setBusy(true)
    setError('')
    const next = await askPermission()
    if (next === 'granted' && !(await syncPush())) setError(t('开启通知失败，请稍后再试'))
    // 关过的，浏览器多半不让网页再问，只能去系统设置里开
    if (next === 'denied') setError(t('浏览器已屏蔽通知权限，请在系统设置中开启。'))
    setBusy(false)
    setState(next)
  }
  const red: React.CSSProperties = { borderRadius: 14, background: 'var(--warningRed)', color: '#fff', flexShrink: 0 }
  // 关掉以后收成一行，一直留着：没开通知的人容易错过说书人找他。点了再展开
  if (hidden) {
    return (
      <button onClick={() => setHidden(false)} style={{ ...red, display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', textAlign: 'left' }}>
        <SFIcon name="bell.slash" size={18} weight="bold" />
        <span style={{ ...rounded(15, 800), flex: 1, minWidth: 0 }}>{t('通知未开启')}</span>
        <span style={rounded(15, 900)}>{t('去开启')}</span>
      </button>
    )
  }
  const text = state === 'ios-install'
    ? t('iPhone 需先添加到主屏幕方可接收通知。请先点右上角的按钮退出房间，通过 Safari 分享菜单“添加到主屏幕”，再从主屏幕打开三叉戟重新加入房间。')
    : state === 'unsupported'
      ? t('夜间请保持此页面开启，以免错过通知。')
      : t('锁屏或切换应用时将无法收到说书人提醒。')
  return (
    <div role="alert" style={{ ...red, display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <SFIcon name="bell.slash" size={24} weight="bold" />
        <div style={{ ...rounded(19, 900), flex: 1, minWidth: 0 }}>{state === 'unsupported' ? t('当前浏览器不支持通知') : t('通知未开启')}</div>
        <button aria-label={t('收起')} onClick={dismiss} style={{ width: 32, height: 32, margin: '-4px -6px -4px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'inherit' }}>
          <SFIcon name="xmark" size={18} weight="bold" />
        </button>
      </div>
      <div style={{ ...rounded(14.5, 700), lineHeight: 1.4 }}>{error || text}</div>
      {state === 'default' || state === 'denied' ? (
        <button disabled={busy} onClick={() => { void enable() }} style={{ ...rounded(17, 900), padding: '11px 0', borderRadius: 12, background: '#fff', color: 'var(--warningRed)', opacity: busy ? 0.6 : 1 }}>{t('开启通知')}</button>
      ) : null}
    </div>
  )
}
/**
 * 说书人为下一局开了新房间（2026-12-12 删掉沿用房间后加的）：顶上一条，点“进入”离开这里的座位、进新房间。
 * 没登录、看不到好友房间的人也能直接过去
 */
export function NextRoomBar() {
  const next = usePlayer((s) => s.room?.nextRoom)
  const ai = usePlayer((s) => !!s.room?.aist)
  if (!next) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 16, background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0 }}>
      <span style={{ ...rounded(16, 800), flex: 1, minWidth: 0 }}>{ai ? t('下一局的房间 {code}', { code: next }) : t('说书人开了新房间 {code}', { code: next })}</span>
      <button onClick={() => moveToRoom(next)} style={{ ...rounded(15, 900), padding: '8px 16px', borderRadius: 999, background: 'var(--paper)', color: 'var(--ink)', flexShrink: 0 }}>{t('进入')}</button>
    </div>
  )
}
function useStatus() {
  const status = usePlayer((s) => s.status)
  const hostOnline = usePlayer((s) => s.room?.hostOnline ?? false)
  const ok = status === 'online'
  return {
    fine: ok && hostOnline, color: ok && hostOnline ? '#34c759' : ok ? '#ff9f0a' : '#ff3b30',
    label: !ok ? (status === 'connecting' ? t('连接中') : t('断线重连中')) : hostOnline ? t('已连接') : t('说书人不在线'),
  }
}
/** short：只画点，字另外写（StatusText） */
export function StatusDot({ short = false }: { short?: boolean }) {
  const { fine, color, label } = useStatus()
  return (
    <span role="status" aria-label={label} title={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, ...rounded(13, 700), opacity: 0.8, whiteSpace: 'nowrap', flexShrink: 0 }}>
      <span style={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, background: color }} />
      {/* 连上了只留绿点，省地方；有问题才写字 */}
      {fine || short ? null : <span>{label}</span>}
    </span>
  )
}
export function StatusText() {
  const { fine, label } = useStatus()
  return fine ? null : <span aria-hidden>{label}</span>
}
/** 账号那一行：登录了就说战绩记到哪，没登录就给个登录按钮；点开是“我的”（战绩在里面）。held：AI 说书的局，还没投出来计不计入战绩 */
export function AccountLine({ when, held = false }: { when: 'seat' | 'end'; held?: boolean }) {
  const user = useAccount((s) => s.user)
  const linked = usePlayer((s) => s.accountName)
  const [open, setOpen] = useState(false)
  if (!accountAvailable()) return null
  // 结算页没登录：做成一张显眼的卡片，不然玩家常常没注意到，这局就没记上（结束后才登录也能补记）
  if (!user && when === 'end') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, padding: '12px 14px', borderRadius: 18, border: '1px solid var(--line)', background: 'var(--paper)' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={rounded(17, 900)}>{t('本局尚未记入战绩')}</span>
          <span style={{ ...rounded(14, 600), color: 'color-mix(in srgb, currentColor 70%, transparent)' }}>{t('立即登录即可记录本局角色、胜负与成就')}</span>
        </div>
        <button onClick={() => setOpen(true)} style={{ ...rounded(16, 900), padding: '10px 18px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0 }}>
          {t('登录')}
        </button>
        <MePage open={open} onClose={() => setOpen(false)} />
      </div>
    )
  }
  const text = !user
    ? t('登录即可记录每局角色与胜负')
    : when === 'end' ? (linked && !held ? t('这局已记进 {name} 的战绩', { name: linked }) : t('已登录 {name}', { name: user.username }))
    : when === 'seat' ? t('已登录 {name}，入座后会记战绩', { name: user.username }) : t('已登录 {name}', { name: user.username })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
      <span style={{ ...rounded(14, 600), color: 'color-mix(in srgb, currentColor 70%, transparent)', flex: 1, minWidth: 0 }}>{text}</span>
      <button onClick={() => setOpen(true)} style={{ ...rounded(14, 800), padding: '6px 12px', borderRadius: 999, border: '1px solid var(--line)', flexShrink: 0 }}>
        {user ? t('我的战绩') : t('登录')}
      </button>
      <MePage open={open} onClose={() => setOpen(false)} />
    </div>
  )
}
/** 说书人开着倒计时（走着，或者停在中途、到点了）时剩几秒；没开倒计时、还没开始走的是 null */
export interface Countdown { left: number; total: number; running: boolean }
export function useCountdown(): Countdown | null {
  const timer = usePlayer((s) => s.room?.timer)
  const offset = usePlayer((s) => s.clockOffset)
  const [now, setNow] = useState(() => Date.now())
  const on = !!timer && timer.countdown > 0
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [on])
  if (!timer || !on) return null
  const value = timer.timerElapsed + (timer.running ? Math.floor((now + offset - timer.timerAt) / 1000) : 0)
  if (!timer.running && value <= 0) return null
  return { left: Math.max(0, timer.countdown - value), total: timer.countdown, running: timer.running }
}
/** 白天限时讨论这类：倒计时在页面中间大字显示，最后 30 秒变红，到点了写“时间到” */
export function BigCountdown({ left, total, running }: Countdown) {
  const up = left <= 0
  const urgent = !up && left <= Math.min(30, total / 4)
  const color = up || urgent ? 'var(--warningRed)' : 'var(--ink)'
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0')
  return (
    <div role="timer" aria-live="off" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center', color }}>
      <div style={{ ...rounded(18, 800), color: 'color-mix(in srgb, currentColor 65%, transparent)' }}>
        {running || up ? t('倒计时') : t('倒计时已暂停')}
      </div>
      <div style={{ ...mono(up ? 64 : 88, 800), lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
        {up ? t('时间到') : `${mm}:${ss}`}
      </div>
      <div style={{ width: 'min(260px, 70%)', height: 8, borderRadius: 4, background: 'color-mix(in srgb, currentColor 15%, transparent)', overflow: 'hidden' }}>
        <div style={{ width: `${(left / total) * 100}%`, height: '100%', background: 'currentColor', transition: 'width 0.25s linear' }} />
      </div>
    </div>
  )
}
/** 说书人那边的计时：本局时长、白天/夜晚时长、计时器（正计时或倒计时），每秒自己走。AI 说书没有人按计时器，传 plain 不显示 */
export function TimerBar({ plain = false, mic = false }: { plain?: boolean; /** 麦克风放在这一行 */ mic?: boolean }) {
  const timer = usePlayer((s) => s.room?.timer)
  const offset = usePlayer((s) => s.clockOffset)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  if (!timer) return null
  const server = now + offset
  const value = timer.timerElapsed + (timer.running ? Math.floor((server - timer.timerAt) / 1000) : 0)
  const countdown = timer.countdown > 0
  const shown = countdown ? Math.max(0, timer.countdown - value) : value
  const timeUp = countdown && value >= timer.countdown
  const cell = (label: string, text: string, alert = false) => (
    <div style={{
      flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4px 0', borderRadius: 10,
      background: alert ? 'var(--demon)' : 'transparent', color: alert ? '#fff' : 'var(--ink)',
    }}>
      <span style={{ ...rounded(12, 700), color: 'color-mix(in srgb, currentColor 65%, transparent)' }}>{label}</span>
      <span style={{ ...mono(16, 700), lineHeight: 1.2 }}>{text}</span>
    </div>
  )
  return (
    <div style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 14, background: 'var(--panel2)', flexShrink: 0 }}>
      {cell(t('本局'), clockText((server - timer.gameStart) / 1000))}
      {cell(timer.night ? t('夜晚') : t('白天'), clockText((server - timer.phaseStart) / 1000))}
      {plain ? null : cell(countdown ? t('倒计时') : t('计时器'), clockText(shown), timeUp && now % 2000 < 1000)}
      <TalkCell />
      {mic ? <PlayerMicCell /> : null}
    </div>
  )
}
