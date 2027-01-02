// 玩家选好人以后的标记按钮（2027-01-02 从 OrderActions.tsx 拆出来，“接着唤醒”也用）
import { useGame } from '../game/store'
import type { OrderInfo } from '../game/types'
import { team2Int } from '../game/loadScript'
import { rounded } from '../ui/kit'
import { pickMarks } from '../net/choose'
import { dutyMarks, type DutyStep } from '../net/duty'
import { addSeatReminder, staleSeats, takeSeatReminder } from '../overlays/TagPicker'
import { t } from '../i18n'

const chip: React.CSSProperties = {
  ...rounded(14, 800), padding: '5px 12px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', flexShrink: 0,
}
/**
 * 玩家选好人以后，一键给他们放上这个角色的标记（投毒者的“中毒”、僧侣的“安全”）：按夜晚提示猜放哪个，
 * 都放上了就不显示
 */
export function MarkButtons({ seat, info, picks, steps = [] }: { seat: number; info: OrderInfo; picks: number[]; /** 今晚这个角色该做的事（net/duty.ts），写明了放哪个标记的照它 */ steps?: readonly DutyStep[] }) {
  const states = useGame((s) => s.playersStates)
  const alive = useGame((s) => s.playersIsAlive)
  const reminders = useGame((s) => s.allReminders)
  const firstNight = useGame((s) => s.firstNightOrder)
  const characters = useGame((s) => s.characters)
  const role = useGame((s) => s.playersAssignedCharacters[seat])
  const name = info.characterName
  const all = reminders.filter((r) => r.from === name)
  const own = all.filter((r) => !r.isGlobal)
  const card = role?.name === name ? role : characters.find((c) => c.name === name)
  // 剧本没给这个角色写标记（很多中文自制剧本不带）：按能力现做一个
  const written = dutyMarks(steps, all.map((r) => r.effect))
  const { marks, made } = written ? { marks: written, made: false } : pickMarks({ id: role?.id, name, ability: card?.ability }, info.reminder, all.map((r) => r.effect), firstNight)
  const has = (p: number, effect: string) => !!states[p]?.some((r) => r.from === name && r.effect === effect)
  const label = (list: number[]) => list.map((n) => t('{n}号', { n: n + 1 })).join(t('、'))
  // 这个角色的标记还留在以前选的人身上（投毒者换了人）：给一个按钮拿掉
  const stale = [...new Set(marks.map((m) => m.effect))].flatMap((effect) => {
    const old = staleSeats({ playersStates: states, playersIsAlive: alive }, { from: name, effect, playerId: seat }).filter((p) => !picks.includes(p))
    return old.length ? [(
      <button key={`old-${effect}`} style={chip} onClick={() => takeSeatReminder(old, { from: name, effect, playerId: seat })}>
        {t('移除 {seats} 的“{effect}”', { seats: label(old), effect })}
      </button>
    )] : []
  })
  const add = marks.flatMap(({ effect, pick, one }) => {
    // 没发牌的角色（小怪宝）标记是全局的，写明了要放就也能放在座位上
    const loose = written ? all.find((r) => r.effect === effect) : undefined
    const reminder = own.find((r) => r.effect === effect) ?? (loose ? { ...loose, isGlobal: false } : undefined)
      ?? (!made ? undefined : { from: name, effect, team: card ? team2Int(card.team) : 3, isGlobal: false, playerId: seat, isReversed: false })
    if (!reminder) return []
    const button = (targets: number[]) => (
      <button
        key={`${effect}-${targets.join('-')}`}
        style={{ ...chip, background: 'var(--ink)', color: 'var(--paper)' }}
        onClick={() => addSeatReminder(targets, { ...reminder, playerId: seat })}
      >
        {t('给 {seats} 加上“{effect}”', { seats: label(targets), effect })}
      </button>
    )
    // 按顺序的：只放在第几个点的人身上
    if (pick !== undefined) return picks[pick] !== undefined && !has(picks[pick], effect) ? [button([picks[pick]])] : []
    // 其中一人：每个人一个按钮，说书人挑；放上了就都不显示
    if (one) return picks.some((p) => has(p, effect)) ? [] : picks.map((p) => button([p]))
    const missing = picks.filter((p) => !has(p, effect))
    return missing.length ? [button(missing)] : []
  })
  return [...add, ...stale]
}
