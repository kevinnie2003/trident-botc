// AI 说书：选好剧本以后开房间（人数、用哪个 AI），或者给已经开着的房间换剧本
import { useState } from 'react'
import { t } from '../../i18n'
import { AISettingsView } from '../../ai/AISettingsView'
import { AISettings, useAISettings } from '../../ai/providers'
import { loadGameData } from '../../game/loadScript'
import { joinOnline } from '../../home/launch'
import { changeScript, openAistRoom } from '../../net/aistRoom'
import { SetGroup, SetRow, SetStepper, SetSwitch } from '../../settings/SettingsKit'
import { showAlert } from '../../ui/Alert'
import { useBackLayer } from '../../ui/backLayer'
import { CloseButton } from '../../mobile/MobilePage'
import { useCompact } from '../../ui/compact'
import { bigButton } from '../../player/styles'
import { rounded } from '../../ui/kit'
import { Sheet } from '../../ui/Sheet'
import { cannotOpen, lacking, unableRoles } from '../unable'
import { counts } from '../table'
import { toScript } from '../setup'
import { MAX_PLAYERS, MIN_PLAYERS } from './limits'

export function CreateAist({ items, room, onClose }: { items: Record<string, unknown>[]; /** 给这个房间换剧本，新开的是空的 */ room: string; onClose: () => void }) {
  useBackLayer(true, onClose)
  const compact = useCompact()
  const [script] = useState(() => toScript(loadGameData(items as Parameters<typeof loadGameData>[0])))
  const [seats, setSeats] = useState(7), [online, setOnline] = useState(false), [voice, setVoice] = useState(true)
  const [busy, setBusy] = useState(false)
  const [settings, setSettings] = useState(false)
  useAISettings((s) => s.version)
  const cannot = unableRoles(script.characters), ready = AISettings.isConfigured
  const none = cannotOpen(script.characters), short = none || (!room && lacking(script.characters, cannot, counts(seats)))
  const { provider, model, lent } = AISettings.config
  const off = busy || !ready || short
  const go = async () => {
    setBusy(true)
    let error: string | null
    if (room) { error = await changeScript(room, script); if (!error) joinOnline(room) }
    else { const got = await openAistRoom(script, seats, undefined, online ? (voice ? { voice: true } : {}) : undefined); error = 'error' in got ? got.error : null; if ('code' in got) joinOnline(got.code) }
    if (error) { setBusy(false); showAlert({ title: error, buttons: [{ label: t('好') }] }) }
  }
  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 520px)" height="min(calc(100vh - 48px), 560px)">
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: compact ? '12px 16px 8px' : '20px 24px 10px', flexShrink: 0 }}>
          <div style={{ ...rounded(compact ? 22 : 26, 900), flex: 1, minWidth: 0 }}>{room ? t('更换剧本') : t('AI 说书')}</div>
          <CloseButton onClick={onClose} />
        </div>
        <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20, padding: compact ? '8px 16px 20px' : '8px 24px 24px' }}>
          <SetGroup title={t('剧本')} footer={cannot.length ? <>{t('AI 说书暂不支持以下角色，本局不会出现：{roles}', { roles: cannot.join(t('、')) })}{short ? <span style={{ display: 'block', color: 'var(--warningRed)' }}>{none ? t('其余角色不足以开局，请更换剧本。') : t('其余角色不足 {n} 人局，请减少人数或更换剧本。', { n: seats })}</span> : null}</> : undefined}>
            <SetRow title={script.name || t('无名剧本')} />
          </SetGroup>
          {room ? null : <SetGroup title={t('对局##一局')} footer={!online ? t('讨论当面进行，夜晚信息和提名投票在手机上完成。') : voice ? t('玩家在手机上前往不同地点私聊，使用内置语音。') : t('玩家在手机上前往不同地点私聊，使用其他语音软件。')}>
            <SetRow title={t('人数')} right={<SetStepper text={seats} onMinus={() => setSeats(seats - 1)} onPlus={() => setSeats(seats + 1)} minusOff={seats <= MIN_PLAYERS} plusOff={seats >= MAX_PLAYERS} />} />
            <SetRow title={t('线上游玩')} right={<SetSwitch on={online} onChange={setOnline} label={t('线上游玩')} />} />
            {online ? <SetRow title={t('内置语音')} right={<SetSwitch on={voice} onChange={setVoice} label={t('内置语音')} />} /> : null}
          </SetGroup>}
          <SetGroup title={t('AI')} footer={!ready ? undefined : lent ? t('由 {name} 提供，计入每日借用次数。', { name: lent.from }) : t('7 人局约 30 至 60 次请求，结束后自动生成 AI 复盘，费用由你的 Key 承担。Key 暂存于房间，复盘完成后删除。')}>
            <SetRow title={ready ? provider.name : t('尚未配置 AI')} hint={ready ? model : undefined} detail={ready ? undefined : t('AI 设置')} chevron onClick={() => setSettings(true)} />
          </SetGroup>
        </div>
        <div style={{ padding: compact ? '10px 16px 14px' : '12px 24px 20px', flexShrink: 0, display: 'flex' }}>
          <button disabled={off} onClick={() => void go()} style={{ ...bigButton(true, off), flex: 1 }}>{busy ? t('正在创建…') : room ? t('换成这个剧本') : t('创建房间')}</button>
        </div>
      </div>
      <AISettingsView open={settings} onClose={() => setSettings(false)} />
    </Sheet>
  )
}
