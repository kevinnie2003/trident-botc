// 小镇里的说书人：座位号按 21 算（和提名里一样），没穿装扮的戴一顶礼帽
import { HOST_SEAT, TELLER_LOOK, dressed, type CrowdPerson } from '../account/crowd'
import { usePlayer } from '../net/player'
import { t } from '../i18n'

export const tellerOf = (avatar?: string): CrowdPerson => ({ seat: HOST_SEAT, name: t('说书人'), avatar: dressed(avatar) ? avatar : TELLER_LOOK })
export const useTellerAvatar = () => usePlayer((s) => s.room?.host?.avatar)
