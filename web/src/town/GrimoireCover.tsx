// 遮挡魔典时盖在座位、夜晚顺序上的那一层（ui/cover.ts）。官方魔典样式不整块盖住，token 翻到背面（RingTokens.tsx）
import { SFIcon } from '../ui/SFIcon'
import { rounded } from '../ui/kit'
import { toggleCover, useCover } from '../ui/cover'
import { seatMode, useSettings } from '../settings/store'
import { t } from '../i18n'

/** 遮挡着、要整块盖住座位。demo：教程的演示小镇固定用卡片 */
export function useCoverSeats(demo: boolean): boolean {
  const on = useCover((s) => s.on), mode = useSettings(seatMode)
  return on && (demo || mode !== 'token')
}

/** 盖住座位：中间写着已遮挡，点按钮才显示，碰到别处不会露出来 */
export function GrimoireCover() {
  return (
    <div data-tour="cover" style={{
      position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14,
      background: 'var(--mainbg)', color: 'var(--ink)', animation: 'st-fade .15s ease-out',
    }}>
      <span style={{ width: 72, height: 72, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ink)', color: 'var(--paper)' }}>
        <SFIcon name="eye.slash" size={34} weight="bold" />
      </span>
      <div style={rounded(22, 900)}>{t('魔典已遮挡')}</div>
      <button onClick={toggleCover} style={{ ...rounded(17, 800), padding: '11px 26px', borderRadius: 14, background: 'var(--accent)', color: 'var(--accentInk)' }}>{t('显示魔典')}</button>
    </div>
  )
}

/** 右栏、流程面板里写着角色的一块（配板调整、夜晚顺序）：遮挡时只写一句 */
export function PanelCover({ text }: { text: string }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, color: 'var(--muted)', ...rounded(16, 700) }}>
      <SFIcon name="eye.slash" size={18} weight="bold" />{text}
    </div>
  )
}
