// 内置语音的按钮：加入、静音。开着内置语音的房间才下载（lazyVoice.tsx）
import { useEffect } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { useHost, hostRtc } from '../net/host'
import { playerRtc, usePlayer } from '../net/player'
import { TELLER } from '../net/remote'
import { joinVoice, leaveVoice, muteVoice, useVoice, voiceDown, voiceRoom, voiceUp, type VoiceLine } from '../net/voice'
import { recordSelf, selfTalkRoom } from './selfTalk'
import { bigButton } from '../player/styles'
import { showAlert } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

const playerLine: VoiceLine = {
  send: playerRtc,
  // 说书人在和谁单独通话，房间信息里不写，只告诉本人
  room: () => { const { room, call, seat } = usePlayer.getState(); return room?.remote && call ? { ...room, remote: { ...room.remote, call: seat } } : room },
  seat: () => { const { seat } = usePlayer.getState(); return seat >= 0 ? seat : null },
  now: () => Date.now() + usePlayer.getState().clockOffset,
}
const hostLine: VoiceLine = { send: hostRtc, room: () => useHost.getState().room, seat: () => (useHost.getState().code ? TELLER : null), now: () => Date.now() + useHost.getState().clockOffset }

/** 房间断了、连回来、有变化，都告诉语音那边。离开了房间就退出 */
type Snap = { status: string; room: unknown; code: string }
const follow = (s: Snap, was: Snap) => {
  if (s.code !== was.code && was.code) { leaveVoice(); return }
  if (s.status !== 'online') { if (was.status === 'online') voiceDown(); return }
  if (s.room && (was.status !== 'online' || !was.room)) voiceUp()
  voiceRoom()
  selfTalkRoom()
}
usePlayer.subscribe((s, was) => { if (s.status !== was.status || s.room !== was.room || s.seat !== was.seat || s.call !== was.call || s.code !== was.code) follow(s, was) })
useHost.subscribe((s, was) => { if (s.status !== was.status || s.room !== was.room || s.code !== was.code) follow(s, was) })

function useErrors() {
  const error = useVoice((s) => s.error)
  useEffect(() => {
    if (!error) return
    useVoice.setState({ error: '' })
    showAlert({ title: t('语音连接失败'), message: error === 'full' ? t('语音人数或本月用量已达上限，请使用其他语音软件。') : t('请检查网络后重新加入。') })
  }, [error])
}

/** 说书人点了“通话”，还没加入语音的顺便加入 */
export function joinAsHost() { if (useVoice.getState().state === 'off') { void joinVoice(hostLine); recordSelf(hostLine) } }

/** 还没加入时的整条按钮；加入以后不显示（bare 是没有别处放麦克风按钮的页面，照样显示静音） */
export function VoiceJoin({ host = false, bare = false }: { host?: boolean; bare?: boolean }) {
  const state = useVoice((s) => s.state), muted = useVoice((s) => s.muted || !s.mic), open = useVoice((s) => s.open)
  useErrors()
  if (state === 'on' && !bare) return null
  const label = state === 'off' ? t('加入语音') : state === 'joining' ? t('正在连接语音…') : muted ? t('已静音') : open ? t('麦克风已开启') : t('当前不可发言')
  return (
    <button disabled={state === 'joining'} aria-pressed={state === 'on' ? muted : undefined} onClick={() => { if (state === 'off') { const line = host ? hostLine : playerLine; void joinVoice(line); recordSelf(line) } else void muteVoice(!muted) }}
      style={{ ...bigButton(state !== 'on'), ...(host ? { height: 36, padding: '0 12px', borderRadius: 12, width: 'auto', whiteSpace: 'nowrap', ...rounded(14, 800) } : { height: 46, padding: '0 14px', borderRadius: 14, ...rounded(16, 900) }), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, flexShrink: 0, opacity: state === 'joining' ? 0.6 : 1 }}>
      {state === 'on' && muted ? <MicOff size={19} strokeWidth={2.5} /> : <Mic size={host ? 16 : 19} strokeWidth={2.5} style={{ opacity: state === 'on' && !open ? 0.35 : 1 }} />}{label}
    </button>
  )
}

/** 没有“长按查看我的角色”那一行时，麦克风放在计时那一行的一格里 */
export function VoiceCell() {
  const { state, mic, muted, open } = useVoice(), off = muted || !mic
  if (state !== 'on') return null
  return (
    <button aria-label={off ? t('开启麦克风') : t('静音')} aria-pressed={off} onClick={() => void muteVoice(!off)}
      style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4px 0', borderRadius: 10, background: off ? 'var(--ink)' : 'var(--paper)', color: off ? 'var(--paper)' : 'var(--ink)' }}>
      <span style={{ ...rounded(12, 700), whiteSpace: 'nowrap' }}>{off ? t('已静音') : t('麦克风')}</span>
      <span style={{ height: 19, display: 'flex', alignItems: 'center', opacity: off || open ? 1 : 0.35 }}>{off ? <MicOff size={16} strokeWidth={2.5} /> : <Mic size={16} strokeWidth={2.5} />}</span>
    </button>
  )
}

/** 加入以后的麦克风：点一下静音。现在没人听得到（入夜、别人在发言）时变淡 */
export function VoiceMic({ size = 58, radius = 16 }: { size?: number; radius?: number }) {
  const { state, mic, muted, open } = useVoice(), off = muted || !mic
  if (state !== 'on') return null
  return (
    <button aria-label={off ? t('开启麦克风') : t('静音')} aria-pressed={off} onClick={() => void muteVoice(!off)}
      style={{ width: size, minHeight: size === 58 ? undefined : size, flexShrink: 0, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center', background: off ? 'var(--ink)' : 'var(--panel2)', color: off ? 'var(--paper)' : 'var(--ink)' }}>
      {off ? <MicOff size={size > 50 ? 25 : 19} strokeWidth={2.4} /> : <Mic size={size > 50 ? 25 : 19} strokeWidth={2.4} style={{ opacity: open ? 1 : 0.35 }} />}
    </button>
  )
}
