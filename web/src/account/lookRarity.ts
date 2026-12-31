// 装扮的稀有度（用户 2026-12-31 定的）：普通是一开始就有的，其余按解锁的难度分。中转也用，不能引用 React 和界面
import { t } from '../i18n/core'
import { lookItem, type LookPart, type Unlock } from './look'

/** 0 普通、1 稀有、2 史诗、3 传说 */
export type Rarity = 0 | 1 | 2 | 3
export const RARITY_NAME = [() => t('普通##稀有度'), () => t('稀有##稀有度'), () => t('史诗##稀有度'), () => t('传说##稀有度')]
export const RARITY_COLOR = ['#8f959e', '#3f8ae0', '#a155e6', '#eda21f']

/** 只有一级的成就里比较难的 */
const EPIC = new Set(['snakeCharmer', 'peerEvilMvp', 'peerGoodMvp', 'peerBothSides', 'nineLives', 'ironWall', 'disguise', 'invisible', 'turncoat', 'ftFirstDemon', 'slayerShot', 'deadRevenge', 'professorRevive',
  'hostAllLikes', 'hostBalance', 'goldenCicada', 'roles20', 'dayStreak', 'survivor', 'evilWin10', 'goodWin10', 'tearfulCut', 'shapeshifter', 'spotlight', 'epic', 'closeCall', 'king', 'atheist', 'mastermind', 'alsaahir'])
/** 分级的成就按第几级算，这几个比同级的难 */
const HARDER: Record<string, Rarity> = { 'streak 2': 2, 'host 2': 2, 'host 3': 3, 'peerMvp 2': 2, 'peerVotes 2': 2, 'hostHours 2': 2, 'hours 2': 2, 'demonWin 2': 2 }

const byUnlock = (u: Unlock | undefined): Rarity => {
  if (!u) return 0
  if (u.by === 'draw') return u.rarity
  if (u.by === 'badge') return HARDER[`${u.id} ${u.level}`] ?? (u.level >= 4 ? 3 : u.level === 3 || EPIC.has(u.id) ? 2 : 1)
  return u.n >= 10 ? 2 : 1
}
export const rarityOf = (slot: LookPart, id: string): Rarity => byUnlock(lookItem(slot, id).unlock)
