import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hasSeem, seemOf, seemWhenDying, seenAlive } from './life'
import { setLife } from './actions'
import { game, setGame } from './store'
import { publicDeaths } from './deaths'
import { tonight } from './nightOrder'
import { makeLog } from './log'
import { defaultCharacter, type Character } from './types'

// nav.ts 一加载就看网址
vi.hoisted(() => { const g = globalThis as Record<string, unknown>; g.location = { pathname: '/', search: '' }; g.window = { setTimeout: () => 0, clearTimeout: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }), addEventListener: () => {} } })

const card = (name: string, team = 'townsfolk', ability = ''): Character => ({ ...defaultCharacter, id: name, name, team, ability })
const ZOMBIE = card('僵怖', 'demon', '每个夜晚*，如果今天白天没有人死亡，你要选择一名玩家：他死亡。当你首次死亡后，你仍存活，但会被当作死亡。')
const KEEPER = card('赶尸人', 'minion', '与你最近的两名镇民首次死亡时会被当作存活。')

describe('假死、活尸', () => {
  it('大家以为的死活', () => {
    expect(seenAlive([true, true, false], [1, 2])).toEqual([true, false, true])
    expect([0, 1, 2].map((i) => seemOf([true, true, false], [1, 2], i))).toEqual([null, 'fake', 'undead'])
  })
  it('剧本里有这种能力才放出按钮', () => {
    expect(hasSeem([card('洗衣妇', 'townsfolk', '在你的首个夜晚，你会得知两名玩家和一个镇民角色')])).toBe(false)
    expect(hasSeem([ZOMBIE])).toBe(true)
    expect(hasSeem([KEEPER])).toBe(true)
  })
  it('首次死亡按能力提示：僵怖自己，赶尸人两边最近的镇民', () => {
    const table = { playersAssignedCharacters: [ZOMBIE, card('厨师'), KEEPER, card('酒鬼', 'outsider'), card('士兵'), card('市长')], playersIsAlive: Array(6).fill(true) as boolean[], allLogs: [] }
    expect(seemWhenDying(table, 0)).toEqual({ kind: 'fake', role: '僵怖' })
    expect([1, 2, 3, 4, 5].map((i) => seemWhenDying(table, i)?.kind ?? null)).toEqual(['undead', null, null, 'undead', null])
    expect(seemWhenDying({ ...table, allLogs: [makeLog({ message: '', messager: 1, type: 6 })] }, 0)).toBeNull()
  })

  beforeEach(() => setGame({
    gameState: 2, playersAssignedCharacters: [ZOMBIE, card('厨师'), card('士兵')], playersIsAlive: [true, true, true], playersHasDeathVote: [true, true, true],
    playersStates: [[], [], []], seemSeats: [], aliveCount: 3, playerCount: 3, allLogs: [makeLog({ message: '', messager: 0, type: 11 })],
  }))
  it('假死：真的还活着，公开算死了；再真正死亡时不重复宣布', () => {
    setLife(0, true, false)
    expect([game().playersIsAlive[0], game().seemSeats, game().aliveCount]).toEqual([true, [0], 2])
    expect(publicDeaths(game().allLogs, seenAlive(game().playersIsAlive, game().seemSeats))).toHaveLength(1)
    expect(tonight(game().allLogs).died.size).toBe(0)
    setLife(0, false)
    expect([game().playersIsAlive[0], game().seemSeats, game().aliveCount]).toEqual([false, [], 2])
    expect(publicDeaths(game().allLogs, seenAlive(game().playersIsAlive, game().seemSeats))).toHaveLength(1)
    expect([...tonight(game().allLogs).died]).toEqual([0])
  })
  it('活尸：真的死了，公开还活着', () => {
    setLife(1, false, true)
    expect([game().playersIsAlive[1], game().seemSeats, game().aliveCount]).toEqual([false, [1], 3])
    expect(publicDeaths(game().allLogs, seenAlive(game().playersIsAlive, game().seemSeats))).toHaveLength(0)
    expect(game().allLogs.at(-1)?.life).toBe('real')
  })
  it('普通死亡的记录和以前一样', () => {
    setLife(2, false)
    expect([game().seemSeats, game().aliveCount, game().allLogs.at(-1)?.life]).toEqual([[], 2, undefined])
  })
})
