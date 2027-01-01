// 座位页右上角的按钮：换座位、退出房间，AI 说书的房主多几项。点开是一个小菜单（用户 2026-12-31：放在账号页里不好找，也不要再开一页）
import { useTalking } from '../remote/talking'
import { useRef } from 'react'
import { t } from '../i18n'
import { showAlert, type AlertButton } from '../ui/Alert'
import { SFIcon } from '../ui/SFIcon'
import { usePlayer } from '../net/player'
import { askExit } from './EndView'
import { headerButton } from './styles'

export function RoomMenu({ onSeat, exitNote, host = [] }: {
  /** 现在能换座位才有 */ onSeat?: () => void
  /** 退出前多说一句 */ exitNote?: string
  /** AI 说书的房主另外能做的 */ host?: AlertButton[]
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const code = usePlayer((s) => s.code)
  const exit = () => askExit(exitNote)
  // 只有退出一项的画成门，直接问要不要退出；有几项的是三个点
  const leave = useTalking((s) => s.leave), only = !onSeat && !host.length && !leave
  const open = () => (only ? exit() : showAlert({
    title: t('房间 {code}', { code }), sheet: true, anchor: ref.current,
    buttons: [
      ...(onSeat ? [{ label: t('换座位'), role: 'plain' as const, action: onSeat }] : []),
      ...host,
      ...(leave ? [{ label: t('退出语音'), role: 'plain' as const, action: leave }] : []),
      { label: t('退出房间'), role: 'destructive', action: exit },
      { label: t('取消'), role: 'cancel' },
    ],
  }))
  return (
    <button ref={ref} data-tour="room-menu" aria-label={only ? t('退出房间') : onSeat ? t('换座位、退出房间') : host.length ? t('房主操作') : t('退出语音、退出房间')} onClick={open} style={headerButton}>
      <SFIcon name={only ? 'rectangle.portrait.and.arrow.right' : 'ellipsis'} size={19} />
    </button>
  )
}
