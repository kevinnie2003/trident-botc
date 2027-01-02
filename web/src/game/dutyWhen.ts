// “今晚死亡”“第三夜”“今天有人死于处决”这类条件，从记录里就看得出到没到：没到的，“下一个”不叫他；到了的不用再写一行条件。
// 看不出来的（猜对没有、说没说关键词）是 undefined，照旧由说书人看
import { isDeathTag } from './phasePrompts'
import type { Character, Reminder } from './types'

export interface WhenTable {
  seats: readonly Character[]
  states: readonly Reminder[][]
  alive: readonly boolean[]
  died: ReadonlySet<number>
  today?: ReadonlySet<number>
  /** 第几夜，从 1 数。没有就什么都不判断 */
  night?: number
  /** 入夜前的那个白天死的人里，记录里看得出是处决死的 */
  executed?: ReadonlySet<number>
}

const NIGHTS = '零一二三四五六七八九' // i18n-ignore

/* i18n-ignore-start 比较的是 duties.json 里的写法 */
export function whenNow(text: string, me: number, t: WhenTable): boolean | undefined {
  if (!t.night || me < 0) return undefined
  const s = text.replace(/\s/g, '').replace(/她/g, '他')
  // “第二夜、昨天猜过”：几样都到了才算，有一样没到就是没到
  if (s.includes('、')) {
    const parts = s.split('、').map((x) => whenNow(x, me, t))
    return parts.includes(false) ? false : parts.every(Boolean) ? true : undefined
  }
  const nth = /^第([二三四五六七八九])夜$/.exec(s)
  if (nth) return t.night === NIGHTS.indexOf(nth[1])
  if (!t.today || !t.executed) return undefined
  const dying = (i: number) => t.died.has(i) || (!!t.alive[i] && (t.states[i] ?? []).some(isDeathTag))
  const day = [...t.today], killed = t.executed
  // 今晚还没记谁死，也许是说书人留到天亮才标，不能算没死
  const tonight = dying(me) ? true : !t.alive[me] ? false /* 以前就死了 */ : t.seats.some((_, i) => dying(i)) ? false : undefined
  if (/^他?今晚死亡$/.test(s)) return tonight
  if (/^他?今天死亡$/.test(s)) return t.today.has(me)
  if (/^(?:他?今天或今晚死亡|他死亡(?:的当晚)?)$/.test(s)) return t.today.has(me) || tonight
  // 死了但没记提名投票的，看不出是不是处决
  if (/^(?:他今天(?:被处决|死于处决)|今天他(?:被处决|死于处决))$/.test(s)) return killed.has(me) || (t.today.has(me) ? undefined : false)
  if (/^今天有(?:人|玩家)(?:死于处决|被处决)$/.test(s)) return killed.size ? true : day.length || /被处决/.test(s) ? undefined : false
  if (/^今天没有(?:人|玩家)死于处决$/.test(s)) return killed.size ? false : day.length ? undefined : true
  if (/^今天有(?:人|玩家)死亡$/.test(s)) return day.length > 0
  if (/^今天没有(?:人|玩家)死亡$/.test(s)) return !day.length
  if (s === '恶魔死亡') return t.seats.some((c, i) => c.team === 'demon' && (t.today!.has(i) || dying(i))) || (t.seats.some((_, i) => dying(i)) ? false : undefined)
  const team = /^今天有(外来者|爪牙|镇民)死亡$/.exec(s)
  if (team) return day.some((i) => t.seats[i]?.team === { 外来者: 'outsider', 爪牙: 'minion', 镇民: 'townsfolk' }[team[1]])
  return undefined
}
/* i18n-ignore-end */
