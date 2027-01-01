// 房间规则：说书人写的，写了才有这个按钮，所有人看到的一样（选座位前、入座后、旁观都能看）
import { useEffect, useState } from 'react'
import { usePlayer } from '../net/player'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { useBackLayer } from '../ui/backLayer'
import { CloseButton } from '../ui/ActionSheet'
import { bigButton, headerButton, page, tabButton } from './styles'
import { t } from '../i18n'
import { HOST_SEAT } from '../account/crowd'
import { tellerOf } from './teller'

/** “3号 小鱼” */
export const playerLabel = (seat: number) => {
  if (seat === HOST_SEAT) return t('说书人')
  const name = usePlayer.getState().room?.seats[seat]?.name
  return name ? t('{n}号 {name}', { n: seat + 1, name }) : t('{n}号', { n: seat + 1 })
}

/** 被扔道具的人穿着什么 */
export const playerAvatar = (seat: number) => (seat === HOST_SEAT ? tellerOf(usePlayer.getState().room?.host?.avatar).avatar : usePlayer.getState().room?.seats[seat]?.avatar)

function RoomRulesPage({ text, onClose }: { text: string; onClose: () => void }) {
  useBackLayer(true, onClose)
  return (
    <div style={{ ...page, zIndex: 40, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ ...rounded(22, 900), flex: 1 }}>{t('房间规则')}</div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="scroll-hidden selectable-text" style={{
        ...rounded(17, 600), flex: '0 1 auto', minHeight: 0, overflowY: 'auto', padding: '14px 16px', borderRadius: 16, background: 'var(--paper)', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
      }}>{text}</div>
    </div>
  )
}

/** 顶上那排里的一个按钮。closeOn 变了（说书人发来新东西）就把打开的页面关掉 */
export function RulesButton({ round = false, closeOn = '' }: { round?: boolean; closeOn?: string }) {
  const text = usePlayer((s) => s.room?.rules ?? '')
  const [open, setOpen] = useState(false)
  useEffect(() => { if (closeOn) setOpen(false) }, [closeOn])
  if (!text) return null
  return (
    <>
      <button aria-label={t('房间规则')} onClick={() => setOpen(true)} className={round ? undefined : 'player-tab'} style={round ? headerButton : tabButton}>
        <SFIcon name="list.bullet.clipboard" size={round ? 20 : 18} />{round ? null : <span>{t('房规')}</span>}
      </button>
      {open ? <RoomRulesPage text={text} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** 选座位页上的大按钮 */
export function RulesPageButton() {
  const text = usePlayer((s) => s.room?.rules ?? '')
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <>
      <button onClick={() => setOpen(true)} style={bigButton(false)}>{t('查看房间规则')}</button>
      {open ? <RoomRulesPage text={text} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
