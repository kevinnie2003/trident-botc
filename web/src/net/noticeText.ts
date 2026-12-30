// 场上情况怎么写（game/voting.ts 的 tableCount）：说书人的提名面板写成一行，玩家手机上的卡片分成几行
import { STORYTELLER_SEAT } from '../game/deathRules'
import type { TableCount } from '../game/voting'
import { t } from '../i18n'

const seatName = (i: number) => (i === STORYTELLER_SEAT ? t('说书人') : t('{n}号', { n: i + 1 }))

/** “存活 7 人，4 票上处决台”；台上有人时写几票平票 */
export const countLine = (c: TableCount) => (c.block?.length
  ? t('存活 {n} 人，{a} 票平票，{b} 票上处决台', { n: c.alive, a: c.tie ?? 0, b: c.need })
  : t('存活 {n} 人，{b} 票上处决台', { n: c.alive, b: c.need }))

export function countLines(c: TableCount): string[] {
  const { block, tie = 0, need } = c
  if (!block?.length) return [t('{n} 票上处决台', { n: need })]
  const who = block.map(seatName).join(t('、'))
  return [
    block.length > 1 ? t('{who} 平票，都不处决', { who }) : t('处决台上是 {who}，{n} 票', { who, n: tie }),
    t('{a} 票平票，{b} 票上处决台', { a: tie, b: need }),
  ]
}
