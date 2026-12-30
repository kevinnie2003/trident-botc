// 说书人这边分清私信和群聊：实心标签写着字，通知条、标题栏、群聊那一行整块铺淡色（只放一个小圆点看不出来，2026-12-30）。
// 私信按他的角色类型上色，和魔典一样；群聊是绿色，和哪一种角色类型都不撞
import { teamInk } from '../game/teams'
import { rounded } from './kit'
import { t } from '../i18n'

/** team：私信那个人的角色类型。隐藏阵营颜色、遮挡魔典时传空的，是灰色 */
export type ChatTone = { kind: 'private'; team: string } | { kind: 'group' }
export const GROUP: ChatTone = { kind: 'group' }
export const chatInk = (tone: ChatTone) => (tone.kind === 'group' ? 'var(--chatGroup)' : teamInk(tone.team))
export const chatTint = (tone: ChatTone, percent: number, base = 'var(--paper)') => `color-mix(in srgb, ${chatInk(tone)} ${percent}%, ${base})`

export function ChatTag({ tone, size = 13 }: { tone: ChatTone; size?: number }) {
  return (
    <span style={{ ...rounded(size, 900), flexShrink: 0, whiteSpace: 'nowrap', lineHeight: 1, padding: `${Math.round(size * 0.3)}px ${Math.round(size * 0.55)}px`, borderRadius: 7, background: chatInk(tone), color: 'var(--paper)' }}>
      {tone.kind === 'private' ? t('私信##标签') : t('群聊##标签')}
    </span>
  )
}
