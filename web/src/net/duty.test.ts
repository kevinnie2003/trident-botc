import { beforeAll, describe, expect, it } from 'vitest'
import { abilityKey, dutyHint, dutyMarks, isBlank, nightDuty, readDuty, readTemplate, setDuties } from './duty'
import { tally } from './ballot'
import duties from './duties.json'
import { defaultCharacter, type Character, type OrderInfo, type Reminder } from '../game/types'
import { followSteps, heldByAll, type FollowTable } from '../game/nightFollow'
import { falseInfo, trueInfo } from '../game/infoTruth'

const card = (name: string, team = 'townsfolk', ability = ''): Character => ({ ...defaultCharacter, id: name, name, team, ability })
const tag = (effect: string, from = ''): Reminder => ({ effect, from, team: 0, isGlobal: false, playerId: 0, isReversed: false })
const EMPATH = '每个夜晚，你会得知与你邻近的两名存活的玩家中邪恶玩家的数量。'
const MONSTA = Object.entries(duties as Record<string, string>).find(([, v]) => v.startsWith('小怪宝|') && v.includes('一起'))!

beforeAll(() => setDuties(duties as Record<string, string>))

describe('每个角色该做什么的数据', () => {
  it('每一条都读得出东西，写法都认得', () => {
    const bad = Object.values(duties as Record<string, string>).filter((v) => {
      if (v.endsWith('|-')) return false // 没有说书人的事
      const d = readDuty(v.slice(v.indexOf('|') + 1), { ability: '' })
      const steps = [...(d.first ?? []), ...(d.other ?? []), ...(d.day ?? [])]
      return (!steps.length && !d.risk) || steps.some((s) => (s.k === 'info' || s.k === 'tell') && /[{}]/.test(readTemplate(s.text).filter((p) => !isBlank(p)).join('')))
    })
    expect(bad).toEqual([])
  })
  it('只差标点、空格的是同一条能力', () => {
    expect(abilityKey('每个夜晚，你要选择一名玩家：他死亡。')).toBe(abilityKey('每个夜晚, 你要选择一名玩家:他死亡'))
    expect(abilityKey('他死亡')).not.toBe(abilityKey('他中毒'))
    // 官方能力常被换几个字
    expect(abilityKey('当你死亡时，该玩家会中毒')).toBe(abilityKey('如果你死亡，他中毒'))
    expect(abilityKey('你可以选择三名玩家')).not.toBe(abilityKey('你要选择三名玩家'))
  })
  it('条件、问人、几项里选一个、标记、告诉别人', () => {
    const d = readDuty('首[问 人1 活 非己;标 中毒(一)] 他[若 今晚死亡;问 选[左/右] 谁:恶魔;告 爪牙:{我}在场] 险[要听玩家说话]', { ability: '' })
    expect(d.first![0]).toMatchObject({ k: 'ask', ask: { count: 1, aliveOnly: true, notSelf: true } })
    expect(dutyMarks(d.first!, ['中毒', '死亡'])).toEqual([{ effect: '中毒', one: true }])
    expect(d.other).toMatchObject([{ k: 'when', text: '今晚死亡' }, { k: 'ask', of: 'demon', ask: { options: ['左', '右'] } }, { k: 'tell', who: 'minions' }])
    expect(d.risk).toBe('要听玩家说话')
  })
  it('没写过的角色是空的', () => {
    expect(nightDuty(card('某人', 'townsfolk', '一条没有人写过的能力0120'), true)).toEqual([])
    expect(dutyHint(card('某人', 'townsfolk', '一条没有人写过的能力0120'))).toBe('')
  })
})

describe('按魔典填信息', () => {
  const seats = [card('小恶魔', 'demon'), card('共情者', 'townsfolk', EMPATH), card('投毒者', 'minion'), card('洗衣妇'), card('厨师')]
  const table = (states = seats.map((): Reminder[] => [])) => ({ seats, states, alive: seats.map(() => true), died: new Set<number>(), today: new Set<number>(), logs: [] })
  it('共情者、厨师算得出，洗衣妇照说书人放的标记', () => {
    expect(trueInfo(1, readTemplate('{数}'), table())).toEqual([[2]])
    expect(trueInfo(4, readTemplate('{数}'), table())).toEqual([[0]])
    const states = seats.map((_, i) => (i === 4 ? [tag('镇民', '洗衣妇')] : i === 2 ? [tag('错误', '洗衣妇')] : []))
    expect(trueInfo(3, readTemplate('{人}或{人}：{角民}'), table(states))).toEqual([[2], [4], ['厨师']])
  })
  it('醉酒中毒的写明信息可能是假的', () => {
    expect(falseInfo(1, table())).toBe('')
    expect(falseInfo(1, table(seats.map((_, i) => (i === 1 ? [tag('中毒', '投毒者')] : []))))).toBe('醉酒或中毒')
  })
})

describe('由几名爪牙一起决定的恶魔', () => {
  const monsta: Character = { ...card('小怪宝', 'demon'), ability: '' }
  const seats = [card('投毒者', 'minion'), card('男爵', 'minion'), card('厨师'), card('洗衣妇')]
  const row: OrderInfo = { order: 1, reminder: '', playerID: -5, imageURL: '', characterName: '小怪宝', team: 'demon' }
  const table = (p: Partial<FollowTable> = {}): FollowTable => ({ seats, cards: [monsta], states: seats.map(() => []), alive: seats.map(() => true), died: new Set(), today: new Set(), firstNight: true, picksOf: () => undefined, ...p })
  beforeAll(() => { setDuties({ ...(duties as Record<string, string>), [abilityKey('由爪牙照看0120')]: MONSTA[1] }); monsta.ability = '由爪牙照看0120' })
  it('没有人拿着也算在场，所有爪牙一起投票；发了别的恶魔牌就不在场', () => {
    expect(heldByAll(monsta, seats)).toBe(true)
    expect(followSteps(row, table())).toMatchObject([{ seats: [0, 1], together: true, ask: { count: 1 } }])
    expect(heldByAll(monsta, [...seats, card('小恶魔', 'demon')])).toBe(false)
  })
  it('罂粟种植者在场时爪牙互不认识：分开问，不能互相看到', () => {
    const more = [...seats, card('罂粟种植者')]
    expect(followSteps(row, table({ seats: more, states: more.map(() => []), alive: more.map(() => true) }))[0]?.together).toBeUndefined()
  })
  it('计票：先后不算，平票列出来', () => {
    expect(tally([{ seat: 0, picks: [3, 1] }, { seat: 1, picks: [1, 3] }])).toMatchObject({ agreed: true, count: 2 })
    expect(tally([{ seat: 0, picks: [3] }, { seat: 1, picks: [1] }]).top).toHaveLength(2)
    expect(tally([{ seat: 0, picks: [3] }, { seat: 1 }])).toMatchObject({ agreed: false, voted: 1, total: 2 })
  })
})
