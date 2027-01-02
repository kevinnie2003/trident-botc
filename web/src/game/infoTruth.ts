// 按魔典算出该给玩家的真实信息，预先填进信息模板（net/duty.ts）里的空。只填算得准的，算不准的、要说书人挑的都留空。
// 陌客、间谍算哪边由说书人定，这里按真实阵营算；醉酒中毒、涡流在场时不填，只把真实的写在旁边（online/InfoSheet.tsx）
import { isEvil, isFakeCard, seatIs } from './rules'
import { roleKey } from './roleNames'
import { usualAbility } from './sameAbility'
import { disablingTag } from './sourceTags'
import { isDying, type NightTable } from './nightOrder'
import type { GameLogEntry } from './types'
import { chooseTeamLabel } from '../net/choose'
import { isBlank, type Piece, type Slot } from '../net/duty'
import { t } from '../i18n/core'

export interface TruthTable extends NightTable {
  /** 说书人这一局的整局记录：今天谁提名、谁投了票 */
  logs: readonly GameLogEntry[]
  picks?: { seats: readonly number[]; roles: readonly string[] }
}
/** 一个空填的东西：座位号、角色名、数字、选项 */
export type Filled = (string | number)[]

/** 他得到的信息会不会是假的、因为什么 */
export function falseInfo(me: number, { seats, states, alive }: NightTable): string {
  const mine = states[me] ?? []
  if (isFakeCard(seats[me], mine)) return t('没有这个能力')
  if (mine.some((r) => disablingTag(r) === 'impaired')) return t('醉酒或中毒')
  const vortox = seats.findIndex((c, i) => alive[i] && seatIs(c, states[i], '涡流') && !(states[i] ?? []).some((r) => disablingTag(r)))
  return vortox >= 0 && seats[me]?.team === 'townsfolk' ? t('涡流在场') : ''
}

/** 刚过去的这个白天的记录 */
function lastDay(logs: readonly GameLogEntry[]): readonly GameLogEntry[] {
  let end = logs.length
  while (end > 0 && logs[end - 1].type !== 11 && logs[end - 1].type !== 10) end--
  if (logs[end - 1]?.type === 10) return logs.slice(end)
  let from = end - 1
  while (from > 0 && logs[from - 1].type !== 10) from--
  return logs.slice(from, end - 1)
}

/** 每个空填什么，和 pieces 里的空一一对应；算不出来的是 undefined */
export function trueInfo(me: number, pieces: readonly Piece[], table: TruthTable): (Filled | undefined)[] {
  const { seats, states, alive, picks } = table
  const card = seats[me]
  const slots = pieces.filter(isBlank).map((p) => p.slot)
  const none = slots.map(() => undefined)
  if (!card || !slots.length) return none
  const n = seats.length, all = seats.map((_, i) => i), ability = card.ability
  const evil = (i: number) => isEvil(seats[i], states[i])
  const dead = (i: number) => !alive[i] || isDying(i, table)
  const demon = (i: number) => seats[i].team === 'demon' && !seatIs(seats[i], states[i], '疯子')
  const minion = (i: number) => seats[i].team === 'minion' && !seatIs(seats[i], states[i], '炼金术士')
  const has = (yes: boolean): Filled => [yes ? t('有') : t('没有')]
  const one = (v: Filled | undefined) => [v, ...none.slice(1)]
  /** 往一个方向数，第一个还活着的 */
  const next = (step: number) => { for (let k = 1; k < n; k++) { const i = (((me + step * k) % n) + n) % n; if (!dead(i)) return i } return -1 }
  const chosen = picks?.seats ?? []
  const today = lastDay(table.logs)

  switch (usualAbility(card) ? roleKey(card.name) : '') {
    /* i18n-ignore-start */
    case '共情者': { const near = [...new Set([next(-1), next(1)])].filter((i) => i >= 0); return one([near.filter(evil).length]) }
    case '厨师': return one([all.filter((i) => evil(i) && evil((i + 1) % n)).length])
    case '占卜师': return chosen.length ? one(has(chosen.some((i) => demon(i) || (states[i] ?? []).some((r) => !r.isReversed && r.from === card.name && /干扰|红鲱鱼|red herring/i.test(r.effect))))) : none
    case '神谕者': return one([all.filter((i) => dead(i) && evil(i)).length])
    case '钟表匠': {
      const d = all.filter(demon).flatMap((a) => all.filter(minion).map((b) => Math.min(Math.abs(a - b), n - Math.abs(a - b))))
      return d.length ? one([Math.min(...d)]) : none
    }
    case '女裁缝': return chosen.length === 2 && slots[0].k === 'pick' ? one([slots[0].options[evil(chosen[0]) === evil(chosen[1]) ? 0 : 1]]) : none
    case '卖花女孩': return one(has(today.some((l) => l.type === 5 && !l.exile && l.playerNumbers.some((x) => x >= 1 && x <= n && demon(x - 1)))))
    case '城镇公告员': return one(has(today.some((l) => l.type === 4 && !l.exile && l.playerNumbers[0] >= 1 && l.playerNumbers[0] <= n && minion(l.playerNumbers[0] - 1))))
    case '唱诗男孩': { const d = all.filter(demon); return d.length === 1 ? one([d[0]]) : none }
    case '筑梦师': {
      const c = seats[chosen[0]]
      return c ? slots.map((s) => (s.k === 'role' && s.teams?.includes(c.team) ? [c.name] : undefined)) : none
    }
    /* i18n-ignore-end */
  }

  const fits = (s: Slot, i: number) => s.k === 'role' && (!s.teams || s.teams.includes(seats[i].team))
  // 他放在别人身上的标记（洗衣妇的“镇民”“错误”，祖母的“孙子”）：说书人已经挑好人了
  const tagged = all.filter((i) => i !== me && (states[i] ?? []).some((r) => !r.isReversed && r.from === card.name))
  const people = slots.filter((s) => s.k === 'seat' && !s.many).length
  if (!chosen.length && people && people === tagged.length) {
    let at = 0
    const roles = slots.filter((s) => s.k === 'role')
    const owner = roles.length === 1 ? tagged.filter((i) => fits(roles[0], i)) : []
    return slots.map((s) => (s.k === 'seat' && !s.many ? [tagged[at++]] : s.k === 'role' && owner.length === 1 ? [seats[owner[0]].name] : undefined))
  }
  // 选了一名玩家、得知他的角色（守鸦人）、阵营、类型
  const target = chosen.length === 1 ? chosen[0] : table.today?.size === 1 && /死于处决|被处决/.test(ability) ? [...table.today][0] : -1 // i18n-ignore 能力原文
  if (target >= 0 && target < n && slots.length === 1) {
    const [s] = slots
    if (s.k === 'role' && !s.many && /(?:该|这|那|他|她|其|所选|被选|死于处决|被处决).{0,8}(?:角色|身份)/.test(ability) && fits(s, target)) return [[seats[target].name]] // i18n-ignore 同上
    if (s.k === 'pick' && s.of === 'side') return [[evil(target) ? t('邪恶') : t('善良')]]
    if (s.k === 'pick' && s.of === 'team') return [[chooseTeamLabel(seats[target].team)]]
  }
  // 得知在场的外来者、爪牙
  const [only] = slots
  if (slots.length === 1 && only.k === 'role' && only.teams?.length === 1 && /得知[^。]{0,12}在场/.test(ability) && !/不在场/.test(ability)) { // i18n-ignore 同上
    const names = [...new Set(all.filter((i) => seats[i].team === only.teams![0] && i !== me).map((i) => seats[i].name))]
    if (only.many || names.length === 1) return [names.length ? names : undefined]
  }
  return none
}
