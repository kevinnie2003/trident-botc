// 能扔的道具和怎么解锁（net/protocol.ts 的 GIFTS）。单独一个文件：玩家页要用，不为它下载整份装扮清单。中转也用
import { t } from '../i18n/core'
import type { GiftKind } from '../net/protocol'
import type { LookItem } from './look'

const it = (id: GiftKind, name: () => string, unlock?: LookItem['unlock']) => ({ id, name, unlock })
/** 扔东西的面板按这个顺序排 */
export const GIFT_ITEMS = [
  it('egg', () => t('鸡蛋')), it('tomato', () => t('番茄')), it('flower', () => t('鲜花')), it('snow', () => t('雪球')), it('pie', () => t('奶油派')), it('confetti', () => t('彩带')), it('bucket', () => t('水桶')),
  it('water', () => t('水球'), { by: 'mates', n: 10 }), it('pillow', () => t('枕头'), { by: 'scripts', n: 5 }), it('coin', () => t('金币'), { by: 'draw', prize: 'gift.coin', rarity: 1 }),
  // 后来加的都要抽（用户 2026-12-31 定的）
  it('melon', () => t('西瓜'), { by: 'draw', prize: 'gift.melon', rarity: 1 }), it('banana', () => t('香蕉皮'), { by: 'draw', prize: 'gift.banana', rarity: 1 }), it('fish', () => t('咸鱼'), { by: 'draw', prize: 'gift.fish', rarity: 1 }),
  it('bomb', () => t('炸弹'), { by: 'draw', prize: 'gift.bomb', rarity: 2 }), it('crown', () => t('王冠'), { by: 'draw', prize: 'gift.crown', rarity: 2 }),
]
