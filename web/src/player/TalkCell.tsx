// 录音：只占计时那一行最右边的一格，点开才看说明、选和谁聊、停止（2027-01-01 用户嫌整条太占地方）。
// 别人在录时也一直看得到这一格：录音要让在场的人知道
import type { ReactNode } from 'react'
import { talkWho, talkWhoAll } from '../game/talkWho'
import { usePlayer } from '../net/player'
import { RecDot, RED, TalkHelp, TalkTime } from '../online/TalkStatus'
import { showAlert } from '../ui/Alert'
import { mono, rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { SeatPick } from './SeatPick'
import { publicAllowed, publicRecorder, setTalkWith, startTalk, stopTalk, talkAllowed, useMyTalkCount, useTalk } from './talkRecorder'

const Dim = ({ children }: { children: ReactNode }) => <div style={{ ...rounded(14), lineHeight: 1.45, color: 'color-mix(in srgb, currentColor 70%, transparent)', whiteSpace: 'pre-wrap', marginTop: 4 }}>{children}</div>

/** 选和几号私聊：开始录之前、录着时都能选。note 是录之前要看的说明 */
function TalkWith({ note }: { note?: string }) {
  const picked = useTalk((s) => s.with), ai = usePlayer((s) => !!s.room?.aist)
  return (
    <>
      <div style={{ ...rounded(16, 700), marginTop: 2 }}>{note ? t('选择私聊对象（可多选，也可跳过）') : t('可多选，中途可随时更改')}</div>
      <SeatPick picked={picked} onChange={setTalkWith} min={68} storyteller={!ai} />
      {note ? <Dim>{note}</Dim> : null}
    </>
  )
}

/** 开着时数也跟着变。文字游戏中只给说书人看，玩家只看得到成没成 */
function MyTalkHelp() {
  return <TalkHelp count={useMyTalkCount()} where={t('游戏结束后，在复盘的“录音”里看')} />
}

const cancel = () => ({ label: t('取消'), role: 'cancel' as const })

function askSecret() {
  const ai = !!usePlayer.getState().room?.aist
  setTalkWith([])
  showAlert({
    title: t('录私聊'),
    content: <TalkWith note={ai ? t('转写文字对旁观者实时可见，对局结束后全员可见。录音前请告知对方，并保持屏幕常亮。') : t('转写文字对说书人及授权旁观者实时可见，对局结束后全员可见。录音前请告知对方，并保持屏幕常亮。')} />,
    buttons: [cancel(), { label: t('开始录音'), action: () => { void startTalk() } }],
  })
}
const askOpen = () => showAlert({
  title: t('录公聊'), message: t('录音前请告知在场所有玩家，并保持屏幕常亮。'),
  buttons: [cancel(), { label: t('开始录音'), action: () => { void startTalk(true) } }],
})

export function TalkCell() {
  const { on, open, since, with: withSeats } = useTalk(), count = useMyTalkCount()
  // 开着内置语音时统一用全员录音，不另外抢麦克风
  const shared = usePlayer((s) => !!s.room?.remote?.voice), seated = usePlayer((s) => s.seat >= 0)
  const secret = usePlayer((s) => talkAllowed(s.room)) && seated && !shared
  const canOpen = usePlayer((s) => publicAllowed(s.room) && publicRecorder(s.room) === null) && seated && !shared
  const host = usePlayer((s) => !!s.room?.recording && !s.room.ended)
  const who = usePlayer((s) => { const x = publicRecorder(s.room); return x === s.seat ? null : x })
  const all = usePlayer((s) => !!s.room?.remote?.rec && !s.room.night && !s.room.ended)
  const cell = (label: string, value: ReactNode, onClick: () => void, red = true, tour?: string) => (
    <button data-tour={tour} onClick={onClick} style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4px 0', borderRadius: 10, color: red ? RED : 'var(--ink)', background: red ? `color-mix(in srgb, ${RED} 12%, transparent)` : 'var(--paper)' }}>
      <span style={{ ...rounded(12, red ? 800 : 700), maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      <span style={{ ...mono(16, 700), lineHeight: 1.2, height: 19, display: 'flex', alignItems: 'center', gap: 5 }}>{value}</span>
    </button>
  )
  if (on) {
    const stop = { label: t('停止录音'), role: 'destructive' as const, action: stopTalk }
    return cell(open ? t('录公聊') : withSeats.length ? t('和 {who}', { who: talkWhoAll(withSeats) }) : t('录私聊'), <><RecDot /><TalkTime since={since} /></>,
      () => showAlert({ title: open ? t('录公聊') : t('和谁私聊'), content: <>{open ? null : <TalkWith />}<MyTalkHelp /></>, buttons: [{ label: t('关闭'), role: 'cancel' }, stop] }))
  }
  // 停了还没传完：这时候不能关页面
  if (count.sending) return cell(t('上传中'), count.sending, () => showAlert({ title: t('请勿关闭页面'), content: <MyTalkHelp /> }))
  // 别人在录。自己也能录私聊的，点开时放在一起
  const other = all ? t('正在录音并自动转写，对局结束后全员可见。') : host ? t('说书人正在录音并自动转写，对局结束后全员可见。') : who !== null ? t('{who} 正在录公聊并自动转写，对局结束后全员可见。', { who: talkWho(who) }) : ''
  const mine = [...(canOpen ? [{ label: t('录公聊'), role: 'plain' as const, action: askOpen }] : []), ...(secret ? [{ label: t('录私聊'), role: 'plain' as const, action: askSecret }] : [])]
  if (other) return cell(t('录音中'), <RecDot size={11} />, () => showAlert({ title: t('录音中'), message: other, ...(mine.length ? { sheet: true, buttons: [...mine, { label: t('关闭'), role: 'cancel' }] } : {}) }))
  if (!mine.length) return null
  const mic = <SFIcon name="mic" size={16} />
  return mine.length > 1 ? cell(t('录音'), mic, () => showAlert({ title: t('录音'), sheet: true, buttons: [...mine, cancel()] }), false, 'talk-button')
    : cell(mine[0].label, mic, mine[0].action, false, 'talk-button')
}
