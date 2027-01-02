// 能扔的道具和怎么解锁（net/protocol.ts 的 GIFTS）。单独一个文件：玩家页要用，不为它下载整份装扮清单。中转也用
import { t } from '../i18n/core'
import type { GiftKind } from '../net/protocol'
import type { LookItem } from './look'

const it = (id: GiftKind, name: () => string, unlock?: LookItem['unlock']) => ({ id, name, unlock })
/** 扔东西的面板按这个顺序排 */
export const GIFT_ITEMS = [
  it('egg', () => t('鸡蛋')), it('tomato', () => t('番茄')), it('flower', () => t('鲜花')), it('pie', () => t('奶油派')), it('confetti', () => t('彩带')), it('bucket', () => t('水桶')),
  it('highfive', () => t('击掌')), it('cheers', () => t('干杯')),
  it('pillow', () => t('枕头'), { by: 'scripts', n: 5 }),
  // 后来加的多数要抽，少数免费或靠成就（用户 2026-12-31 定的）
  it('boomerang', () => t('回旋镖'), { by: 'badge', id: 'comeback', level: 1 }), it('ducks', () => t('小鸭子'), { by: 'badge', id: 'allies', level: 1 }), it('duel', () => t('决斗手套'), { by: 'badge', id: 'rivals', level: 1 }),
  it('bomb', () => t('炸弹'), { by: 'draw', prize: 'gift.bomb', rarity: 2 }), it('crown', () => t('王冠'), { by: 'draw', prize: 'gift.crown', rarity: 2 }),
  it('ball', () => t('弹力球'), { by: 'draw', prize: 'gift.ball', rarity: 1 }), it('shrink', () => t('缩小药水'), { by: 'draw', prize: 'gift.shrink', rarity: 1 }), it('bighead', () => t('大头药水'), { by: 'draw', prize: 'gift.bighead', rarity: 1 }),
  it('frog', () => t('青蛙药水'), { by: 'draw', prize: 'gift.frog', rarity: 2 }), it('fireworks', () => t('烟花##道具'), { by: 'draw', prize: 'gift.fireworks', rarity: 2 }), it('meteor', () => t('陨石##道具'), { by: 'draw', prize: 'gift.meteor', rarity: 2 }),
  it('cappuccino', () => t('卡布奇诺'), { by: 'draw', prize: 'gift.cappuccino', rarity: 1 }),
]

/** 砸中以后又砸到谁：弹力球再弹一两个人（也可能弹回扔的人），回旋镖三次有一次砸到自己。seats 是有人坐的座位 */
export function bounces(what: GiftKind, from: number, to: number, seats: number[], rand: () => number = Math.random): number[] {
  if (what === 'boomerang') return rand() < 1 / 3 ? [from] : []
  if (what !== 'ball') return []
  const left = seats.filter((s) => s !== to), out: number[] = []
  for (let n = rand() < 0.5 ? 1 : 2; n > 0 && left.length; n--) out.push(...left.splice(Math.min(left.length - 1, Math.floor(rand() * left.length)), 1))
  return out
}
