// 玩家卡片：手机和大屏都是 SeatCardView 的 CompactSeatCard，大屏大一号、写着能力
import { game, useGame } from '../game/store'
import { useSettings } from '../settings/store'
import type { Reminder } from '../game/types'
import { seemOf } from '../game/life'
import { teamIdColor } from '../game/teams'
import { getImageURL, openCharacterSelection, lifeButtons, openTagPicker } from '../game/actions'
import { useChipPress } from './chipMenu'
import { cardFont, CompactSeatCard, PlusMark, ReminderChipView } from './SeatCardView'
import { notesMode } from './notesMode'
import { SideLine } from './SideMark'
import { seemText, useSeem, useSeen } from './seatLife'
import { showAlert } from '../ui/Alert'
import { useCompact } from '../ui/compact'
import { openWhisper, seatTaken, useSeatNickname } from '../net/host'
import { t } from '../i18n'

/** 卡片下方的一个标签：点一下出菜单（移除、倒置） */
export function ReminderChip({ index, reminderIndex, reminder, fontScale, compact = false }: {
  index: number
  reminderIndex: number
  reminder: Reminder
  fontScale: number
  /** 手机版的小标签 */
  compact?: boolean
}) {
  const characters = useGame((s) => s.characters)
  const hide = useSettings((s) => s.hideTeamColors)
  const tagColor = hide ? 'var(--neutralTeam)' : teamIdColor(reminder.team)
  const imageURL = getImageURL(reminder.from, characters)
  const press = useChipPress(index, reminderIndex)
  return (
    <ReminderChipView
      {...press}
      effect={reminder.effect} imageURL={imageURL} color={tagColor} number={reminder.playerId} reversed={reminder.isReversed}
      fontScale={fontScale} compact={compact} grayscale={hide}
    />
  )
}
/** 手机上加标签的 ⊕（卡片、名册、圆桌都用） */
export function PlusButton({ index, size = 26 }: { index: number; size?: number }) {
  return (
    <button
      aria-label={t('加标记')}
      onClick={() => openTagPicker(index)}
      data-tour={index === 0 ? 'card.plus' : undefined}
      style={{ borderRadius: '50%', flexShrink: 0 }}
    >
      <PlusMark size={size} />
    </button>
  )
}

/** 点号码、点角色名都弹这个：能力，开局后加上“3号死亡 / 复活”（2026-12-23 用户定的，两处一样） */
export function showSeat(index: number, nickname: string) {
  if (notesMode().on) { notesMode().open(index); return }
  const s = game()
  const character = s.playersAssignedCharacters[index]
  const life = lifeButtons(index), seem = seemOf(s.playersIsAlive, s.seemSeats, index)
  // 还没有角色的座位：开局后照样能改死活，配板时没什么可看
  if (!character || (!character.name && !life.length)) return
  showAlert({
    title: [t('{n}号', { n: index + 1 }), nickname, character.name || t('未分配'), seem ? `（${seemText(seem)}）` : ''].filter(Boolean).join(' '),
    message: character.name ? character.ability || t('这个角色没有能力描述') : undefined,
    buttons: [
      ...(seatTaken(index) ? [{ label: t('私信'), action: () => openWhisper(index) }] : []),
      ...life.map((x) => ({ label: x.label, role: 'destructive' as const, action: x.act })),
      { label: t('知道了'), role: 'cancel' },
    ],
  })
}

/** 玩家的笔记里还没猜角色的座位：昵称写在角色名的位置 */
export const cardName = (name: string, nickname: string) => (notesMode().on && !name ? { name: '', nickname: '', empty: nickname || '\u00a0' } : { name, nickname })

export function PlayerCard({ index }: { index: number }) {
  const compact = useCompact()
  if (compact) return <CompactPlayerCard index={index} />
  return <FullPlayerCard index={index} />
}

/**
 * 手机版卡片：一行座位号、角色名、图标、⊕，有标签才多一行，夜里底下拉着夜晚顺序也看得到大半个魔典。
 * 点号码、点角色名都是看能力、改死活，点图标换角色，点 ⊕ 加标签
 */
function CompactPlayerCard({ index }: { index: number }) {
  const character = useGame((s) => s.playersAssignedCharacters[index])
  const nickname = useSeatNickname(index)
  const reminders = useGame((s) => s.playersStates[index])
  const aliveKnown = useGame((s) => index < s.playersIsAlive.length)
  const alive = useSeen(index), seem = useSeem(index)
  const hide = useSettings((s) => s.hideTeamColors)
  const size = useSettings((s) => s.scaleCards), fontScale = useSettings((s) => s.cardFontScale) * size
  const awake = useGame((s) => s.currentlyAwakePlayerIndex === index && (s.gameState === 1 || s.gameState === 3))
  if (!character) return <div style={{ flex: 1 }} />
  return (
    <CompactSeatCard
      index={index} {...cardName(character.name, nickname)} team={character.team} imageURL={character.imageURL}
      alive={alive} aliveKnown={aliveKnown} seem={seemText(seem)} hide={hide} fontScale={fontScale} size={size} first={index === 0} awake={awake}
      onNumber={() => showSeat(index, nickname)}
      onName={() => showSeat(index, nickname)}
      onIcon={() => openCharacterSelection(index)}
      below={<SideLine index={index} size={cardFont(11.5, fontScale)} />}
      extra={<PlusButton index={index} size={Math.round(26 * Math.max(0.85, size))} />}
      chips={(reminders ?? []).map((r, i) => (
        <ReminderChip key={`${i}-${r.from}-${r.effect}`} index={index} reminderIndex={i} reminder={r} fontScale={fontScale} compact />
      ))}
    />
  )
}

/** 大屏卡片：和手机一样的卡片，大一号，能力直接写在卡片上 */
function FullPlayerCard({ index }: { index: number }) {
  const character = useGame((s) => s.playersAssignedCharacters[index])
  const nickname = useSeatNickname(index)
  const reminders = useGame((s) => s.playersStates[index])
  const aliveKnown = useGame((s) => index < s.playersIsAlive.length)
  const alive = useSeen(index), seem = useSeem(index)
  const hide = useSettings((s) => s.hideTeamColors)
  const size = useSettings((s) => s.scaleCards), fontScale = useSettings((s) => s.cardFontScale) * size
  const awake = useGame((s) => s.currentlyAwakePlayerIndex === index && (s.gameState === 1 || s.gameState === 3))
  if (!character) return <div style={{ flex: 1 }} />
  return (
    <CompactSeatCard
      big ability={character.ability}
      index={index} {...cardName(character.name, nickname)} team={character.team} imageURL={character.imageURL}
      alive={alive} aliveKnown={aliveKnown} seem={seemText(seem)} hide={hide} fontScale={fontScale} size={size} first={index === 0} awake={awake}
      onNumber={() => showSeat(index, nickname)}
      onName={() => showSeat(index, nickname)}
      onIcon={() => openCharacterSelection(index)}
      below={<SideLine index={index} size={cardFont(13.5, fontScale)} />}
      extra={<PlusButton index={index} size={Math.round(32 * size)} />}
      chips={(reminders ?? []).map((r, i) => (
        <ReminderChip key={`${i}-${r.from}-${r.effect}`} index={index} reminderIndex={i} reminder={r} fontScale={fontScale} compact />
      ))}
    />
  )
}
