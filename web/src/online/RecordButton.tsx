// 提名投票面板上的录音（online/recorder.ts）：没在录是分段控件左边一个麦克风按钮，点了选录公聊还是私聊；
// 录着时这个按钮写录了多久，点开切换公聊、私聊，看转了几段，停止。不另外占一行（2027-01-01 用户嫌整条太占地方）
import { setGame, useGame } from '../game/store'
import { talkWho, talkWhoAll } from '../game/talkWho'
import { setRemotePlay, useHost } from '../net/host'
import { SetSegments } from '../settings/SettingsKit'
import { canRecord, setRecordWith, startRecording, stopRecording, switchRecording, usesGPT, useRecorder, useTalkCount } from './recorder'
import { RecDot, RED, TalkHelp, TalkStatus, TalkTime } from './TalkStatus'
import { showAlert } from '../ui/Alert'
import { SeatGrid } from '../ui/SeatGrid'
import { SFIcon } from '../ui/SFIcon'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

/** 选和几号私聊。只写昵称不写角色：来私聊的人就在旁边看着 */
function WhoWith() {
  const picked = useRecorder((s) => s.with)
  const count = useGame((s) => s.playersAssignedCharacters.length)
  const seats = useHost((s) => s.room?.seats)
  const tiles = Array.from({ length: count }, (_, i) => ({ id: i, label: talkWho(i), sub: seats?.[i]?.name }))
  return <SeatGrid tiles={tiles} picked={picked} onChange={setRecordWith} min={68} />
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <div style={{ ...rounded(14), lineHeight: 1.45, color: 'color-mix(in srgb, currentColor 70%, transparent)', whiteSpace: 'pre-wrap' }}>{children}</div>
)

/** 开始录之前：选公聊还是私聊，私聊选和几号。说明只留一句（2026-12-22 用户嫌一大段像免责声明）：收费在 AI 设置里写着，谁能看玩家手机上写着 */
function StartForm() {
  const secret = useRecorder((s) => s.secret)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
      <SetSegments full options={[[0, t('公聊和提名')], [1, t('私聊')]]} value={secret ? 1 : 0} onChange={(v) => useRecorder.setState({ secret: v === 1 })} />
      {secret ? <><div style={rounded(16, 700)}>{t('选择私聊对象（可多选，也可跳过）')}</div><WhoWith /></> : null}
      <Note>{t('录音前请告知在场所有玩家，并保持屏幕常亮。')}</Note>
    </div>
  )
}

function askStart() {
  useRecorder.setState({ secret: false })
  setRecordWith([])
  showAlert({
    title: t('录音转文字'),
    content: <StartForm />,
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('开始录音'), action: () => { void startRecording(useRecorder.getState().secret) } }],
  })
}

/** 开着内置语音：每台手机录自己的 */
const askAll = () => showAlert({
  title: t('全员录音'), message: t('每台设备只录自己的麦克风并自动转写，玩家会看到录音提示。'),
  buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('开始录音'), action: () => { setRemotePlay(true, true, true) } }],
})

/** 点“说明”看到的：开着时数也跟着变 */
function Help() {
  const { count, stuck } = useTalkCount()
  const left = useRecorder((s) => s.left)
  return (
    <TalkHelp
      count={count}
      stuck={stuck}
      where={t('点“看文字”，或者打开“记录”的“录音”')}
      note={usesGPT() ? t('当前引擎：OpenAI GPT（失败时自动回退至免费转写）') : left !== null ? t('当前引擎：免费转写（今日剩余 {n} 分钟），可在 AI 设置中切换为 GPT', { n: left }) : t('当前引擎：免费转写（每日限量），可在 AI 设置中切换为 GPT')}
    />
  )
}

/** 要马上知道的：GPT 转不了改用免费的、免费额度快用完了 */
function useUrgent(): string {
  const { fellBack, left } = useRecorder()
  return [
    usesGPT() && fellBack ? t('GPT 转写失败，已自动切换至免费转写') : '',
    !usesGPT() && left !== null && left < 30 ? t('免费转写今日仅剩 {n} 分钟', { n: left }) : '',
  ].filter(Boolean).join(t('，'))
}

/** 直接打开“记录”的“录音”那一页 */
function readTalk() {
  useRecorder.setState({ read: true })
  setGame({ showConversation: true })
}

/** 这一局录了几段、几段转成了文字、几段没转成（“记录”的“录音”最上面） */
export function RecordStatus() {
  const { count, stuck } = useTalkCount()
  return <TalkStatus count={count} stuck={stuck} urgent={useUrgent()} help={<Help />} />
}

/** 录着时点开的：切换公聊、私聊（私聊能改和几号），下面是转了几段 */
function Running() {
  const secret = useRecorder((s) => s.secret), urgent = useUrgent()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
      <SetSegments full options={[[0, t('公聊和提名')], [1, t('私聊')]]} value={secret ? 1 : 0} onChange={(v) => { if (v === 1) setRecordWith([]); switchRecording(v === 1) }} />
      {secret ? <><div style={rounded(16, 700)}>{t('和谁私聊')}</div><WhoWith /></> : null}
      {urgent ? <div style={{ ...rounded(14, 700), color: RED }}>{urgent}</div> : null}
      <Help />
    </div>
  )
}

/** 分段控件左边的麦克风：没在录时点了开始，录着时写录了多久、点了看情况和停止 */
export function RecordButton() {
  const { on, since, secret, with: withSeats } = useRecorder(), { count, stuck } = useTalkCount(), urgent = useUrgent()
  const remote = useHost((s) => (s.room?.ended ? undefined : s.room?.remote)), lines = useGame((s) => s.transcript?.length ?? 0)
  const pill = (top: string, body: React.ReactNode, onClick: () => void, alarm = false) => (
    <button data-tour="record.mic" onClick={onClick} style={{ minHeight: 40, maxWidth: 110, flexShrink: 0, borderRadius: 14, padding: '0 11px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.15, color: 'var(--warningRed)', background: `color-mix(in srgb, ${RED} 12%, var(--panel2))`, position: 'relative' }}>
      <span style={{ ...rounded(11, 800), maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{top}</span>
      <span style={{ ...rounded(14, 800), display: 'flex', alignItems: 'center', gap: 5 }}>{body}</span>
      {alarm ? <span role="img" aria-label={t('转写失败')} style={{ position: 'absolute', top: -4, right: -4, width: 17, height: 17, borderRadius: '50%', background: RED, color: '#fff', ...rounded(12, 900), lineHeight: '17px', textAlign: 'center' }}>!</span> : null}
    </button>
  )
  const sheet = (content: React.ReactNode, read: boolean, stop?: () => void) => showAlert({
    title: t('录音转文字'), content,
    buttons: [{ label: t('关闭'), role: 'cancel' }, ...(read ? [{ label: t('看文字'), role: 'plain' as const, action: readTalk }] : []), ...(stop ? [{ label: t('停止录音'), role: 'destructive' as const, action: stop }] : [])],
  })
  const alarm = !!urgent || !!count.failed || (stuck && !!count.waiting)
  if (on) return pill(secret ? (withSeats.length ? t('和 {who}', { who: withSeats.length > 2 ? t('{n} 人', { n: withSeats.length }) : talkWhoAll(withSeats) }) : t('私聊')) : t('公聊'), <><RecDot /><TalkTime since={since} /></>, () => sheet(<Running />, count.done > 0, stopRecording), alarm)
  if (remote?.rec) return pill(t('全员录音'), <><RecDot /><TalkTime since={remote.rec} /></>, () => sheet(t('每台设备只录自己的麦克风并自动转写，玩家会看到录音提示。'), lines > 0, () => setRemotePlay(true, true, false)))
  // 停了还没传完：这时候不能关页面
  if (count.sending) return pill(t('上传中'), count.sending, () => sheet(<><Note>{t('请勿关闭页面')}</Note><Help /></>, false), alarm)
  if (!canRecord()) return null
  const all = remote?.voice
  return (
    <button data-tour="record.mic" aria-label={t('录音转文字')} onClick={all ? askAll : askStart}
      style={{ width: 40, height: 40, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--panel2)', color: 'var(--ink)' }}
    >{all ? <span style={{ width: 20, height: 20, borderRadius: '50%', border: '2.5px solid currentColor', display: 'grid', placeItems: 'center' }}><span style={{ width: 9, height: 9, borderRadius: '50%', background: RED }} /></span> : <SFIcon name="mic" size={18} />}</button>
  )
}
