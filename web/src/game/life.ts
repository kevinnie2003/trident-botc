// 假死、活尸：真的死活（playersIsAlive）和大家以为的死活不一样的座位，记在 seemSeats 里（从 0 数）。
// 假死：活着，但被当作死亡（僵怖首次死亡后）；活尸：死了，但被当作存活（赶尸人两边的镇民）。
// 玩家手机、票数、存活人数、死人票都按大家以为的算；夜里叫谁、谁赢按真的算。纯函数，中转也用，测试在 life.test.ts
import type { Character, GameLogEntry } from './types'
import { cardIs } from './rules'

export type Seem = 'fake' | 'undead'

/** 大家以为的死活 */
export const seenAlive = (alive: readonly boolean[], seem: readonly number[] = []): boolean[] =>
  (seem.length ? alive.map((a, i) => (seem.includes(i) ? !a : a)) : alive as boolean[])

/** 这个座位是假死还是活尸，都不是就是 null */
export const seemOf = (alive: readonly boolean[], seem: readonly number[] = [], i: number): Seem | null =>
  (i < alive.length && seem.includes(i) ? (alive[i] ? 'fake' : 'undead') : null)

/** 这条死亡、复活记录改了真的死活没有、改了大家以为的没有 */
export const realLife = (e: GameLogEntry) => e.life !== 'seen'
export const seenLife = (e: GameLogEntry) => e.life !== 'real'

const words = (c: Character | undefined) => c?.ability ?? ''
const FAKES = /(?:视为|当作|当做).{0,3}死亡|假死|活尸|regist\w* as dead|appears? (?:to be )?dead|seems? dead/i // i18n-ignore 比较的是能力文字
const UNDEAD = /(?:视为|当作|当做).{0,3}(?:存活|活着)|活尸|假死|regist\w* as alive|appears? (?:to be )?alive|seems? alive/i // i18n-ignore 同上
/** 剧本里有没有让人假死、活尸的能力：有才放出这两个按钮 */
export const hasSeem = (roles: readonly Character[]) => roles.some((c) => FAKES.test(words(c)) || UNDEAD.test(words(c)))

/** 自己首次死亡后仍存活、但被当作死亡（僵怖，和自制剧本里能力一样的） */
const SELF = /(?:首次死亡|第一次死亡|如果你?.{0,6}死).{0,12}(?:仍然?|依然|还)?存活.{0,6}(?:当作|当做|视为).{0,3}死亡|(?:1st|first) time you die.{0,20}live.{0,12}register as dead/i // i18n-ignore 同上

const diedBefore = (logs: readonly GameLogEntry[], seat: number) => logs.some((e) => e.type === 6 && e.messager === seat + 1)

export interface LifeTable { playersAssignedCharacters: Character[]; playersIsAlive: boolean[]; seemSeats?: number[]; allLogs: GameLogEntry[] }

/** 这个活着的座位现在要死，按能力可能是假死或活尸的：是哪种、因为哪个角色。只用来多给一个选项，由说书人定（中毒、醉酒时就是真死） */
export function seemWhenDying(s: LifeTable, seat: number): { kind: Seem; role: string } | null {
  const c = s.playersAssignedCharacters[seat]
  if (!c || !s.playersIsAlive[seat] || s.seemSeats?.includes(seat) || diedBefore(s.allLogs, seat)) return null
  if (SELF.test(words(c))) return { kind: 'fake', role: c.name }
  if (c.team !== 'townsfolk') return null
  // 赶尸人：往两边数，最近的一个镇民
  const n = s.playersAssignedCharacters.length
  const keeper = s.playersAssignedCharacters.findIndex((x, i) => cardIs(x, '赶尸人') && s.playersIsAlive[i]) // i18n-ignore 角色名
  if (keeper < 0) return null
  const near = (step: number) => {
    for (let k = 1; k < n; k++) {
      const i = (keeper + step * k + n * k) % n
      if (s.playersAssignedCharacters[i].team === 'townsfolk') return i
    }
    return -1
  }
  return near(1) === seat || near(-1) === seat ? { kind: 'undead', role: s.playersAssignedCharacters[keeper].name } : null
}
