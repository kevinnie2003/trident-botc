import { describe, expect, it } from 'vitest'
import { FOLLOW, followedTonight, followKey, followSteps, nextStep, notFollowed, type FollowTable } from './nightFollow'
import { nightRowKey, tonight } from './nightOrder'
import { defaultCharacter, type Character, type GameLogEntry, type OrderInfo, type Reminder } from './types'

const card = (name: string, team = 'townsfolk'): Character => ({ ...defaultCharacter, id: name, name, team })
const seats = [card('寡妇', 'minion'), card('洗衣妇'), card('守夜人'), card('小恶魔', 'demon'), card('驱魔人'), card('落难少女', 'outsider'), card('理发师', 'outsider')]
const tag = (effect: string, from = ''): Reminder => ({ effect, from, team: 0, isGlobal: false, playerId: 0, isReversed: false })
const table = (p: Partial<FollowTable> = {}): FollowTable => ({
  seats, states: seats.map(() => []), alive: seats.map(() => true), died: new Set(), today: new Set(), firstNight: true, picksOf: () => undefined, ...p,
})
const row = (i: number, reminder = '', on = seats): OrderInfo => ({ order: i, reminder, playerID: i, imageURL: '', characterName: on[i].name, team: on[i].team })
const picks = (...list: number[]) => () => ({ seats: list, roles: [] })

describe('接着唤醒另一个人', () => {
  it('寡妇：首夜由说书人选一名善良玩家，其他夜晚没有', () => {
    expect(followSteps(row(0), table())).toMatchObject([{ seats: [], from: [1, 2, 4, 5, 6], text: '寡妇在场。', due: true }])
    expect(followSteps(row(0), table({ firstNight: false }))).toEqual([])
  })
  it('寡妇中毒：照样列着，写明可能不生效，不拦“下一个”', () => {
    const states = seats.map((_, i) => (i === 0 ? [tag('中毒')] : []))
    expect(followSteps(row(0), table({ states }))[0]).toMatchObject({ due: false, when: '寡妇中毒或醉酒，可能不生效' })
  })
  it('守夜人：选了谁就告知谁，没发动就没有，不知道选了谁先列着', () => {
    expect(followSteps(row(2), table({ picksOf: picks(1) }))).toMatchObject([{ seats: [1], text: '你被守夜人选中，3号是守夜人。', due: true }])
    expect(followSteps(row(2), table({ picksOf: picks() }))).toEqual([])
    expect(followSteps(row(2), table())[0]).toMatchObject({ seats: [], due: false })
    const states = seats.map((_, i) => (i === 5 ? [tag('已得知', '守夜人')] : []))
    expect(followSteps(row(2), table({ states }))[0].seats).toEqual([5])
  })
  it('驱魔人：选中恶魔才要告知', () => {
    expect(followSteps(row(4), table({ firstNight: false, picksOf: picks(1) }))).toEqual([])
    expect(followSteps(row(4), table({ firstNight: false, picksOf: picks(3) }))[0].seats).toEqual([3])
  })
  it('理发师：死的当晚才有，叫的是恶魔', () => {
    expect(followSteps(row(6), table({ firstNight: false }))).toEqual([])
    const alive = seats.map((_, i) => i !== 6)
    expect(followSteps(row(6), table({ firstNight: false, alive, today: new Set([6]) }))[0]).toMatchObject({ seats: [3], only: true })
    expect(followSteps(row(6), table({ firstNight: false, alive }))).toEqual([])
  })
  it('原创角色：夜间提示写着唤醒那名玩家的', () => {
    const own = [card('信使'), card('士兵')]
    const t = table({ seats: own, states: [[], []], alive: [true, true], picksOf: picks(1) })
    expect(followSteps(row(0, '信使选择一名玩家。唤醒那名玩家，告知他。', own), t)[0]).toMatchObject({ seats: [1], text: '信使的能力对你生效。' })
    expect(followSteps(row(0, '信使选择一名玩家。', own), t)).toEqual([])
  })
  it('“下一个”先停在这一步，做完再往下；落难少女自己不用叫，直接到爪牙', () => {
    const rows = [row(0), row(5), row(1)], t = table()
    const woken = new Set<string>()
    expect(nextStep(rows, -666, woken, new Set(), t)).toEqual({ row: rows[0] })
    woken.add(nightRowKey(rows[0]))
    expect(nextStep(rows, 0, woken, new Set(), t)?.follow?.role).toBe('寡妇')
    const done = new Set([followKey('寡妇', 2)])
    expect(nextStep(rows, 0, woken, done, t)?.follow).toMatchObject({ role: '落难少女', seats: [0] })
    done.add(followKey('落难少女', 0))
    expect(nextStep(rows, 0, woken, done, t)).toEqual({ row: rows[2] })
    // 说书人自己点了后面的：前面没做的不拦，天亮前再提醒
    woken.add(nightRowKey(rows[2]))
    expect(nextStep(rows, 1, woken, new Set(), t)).toBeUndefined()
    expect(notFollowed(rows, new Set(), t).map((x) => x.follow.role)).toEqual(['寡妇', '落难少女'])
  })
  it('记录里不算叫过他自己那一行，只算今晚的', () => {
    const logs = [{ type: 9 }, { type: 2, messager: 2, characterName: '洗衣妇', source: `${FOLLOW}寡妇` }] as GameLogEntry[]
    expect(tonight(logs).woken.size).toBe(0)
    expect([...followedTonight(logs)]).toEqual(['寡妇|1'])
    expect(followedTonight([...logs, { type: 10 } as GameLogEntry]).size).toBe(0)
  })
})
