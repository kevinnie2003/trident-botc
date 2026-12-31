import { describe, expect, it } from 'vitest'
import { makeLog } from '../game/log'
import { useGame } from '../game/store'
import { chatWords, stickerIn, STICKERS, stickerText } from './stickers'
import { blockTracker, trialTracker } from './trial'

type S = Parameters<ReturnType<typeof trialTracker>>[0]
const day = () => makeLog({ message: '白天', messager: 0, type: 10 })
/** 座位从 1 开始写 */
const vote = (from: number, to: number, voters: number[], exile = false) => [
  makeLog({ message: '', messager: from, type: 4, playerNumbers: [from, to], playerTeams: [0, 0], exile }),
  makeLog({ message: '', messager: from, type: 5, playerNumbers: voters, playerCharacters: voters.map(() => '厨师'), alive: 8, players: 8 }),
]
const role = (name: string) => ({ name }) as S['playersAssignedCharacters'][number]
const table = (o: Partial<S> = {}): S => ({
  ...useGame.getState(), gameState: 2, gameID: 'g0120', gameWinner: null, allLogs: [day()], aliveCount: 8, travelers: [],
  playersAssignedCharacters: Array.from({ length: 8 }, () => role('厨师')), playersStates: Array.from({ length: 8 }, () => []), playersIsAlive: Array(8).fill(true), ...o,
} as S)
const draft = (from: number, to: number) => ({ ...useGame.getState().voteDraft, from, to })

describe('提名和投票结果同步给玩家', () => {
  it('选好人是提名，投完有结果；没变化不重复发；换到夜里撤下', () => {
    const next = trialTracker(), a = table()
    expect(next(a)).toBeUndefined()
    const b = { ...a, voteDraft: draft(0, 3) }
    expect(next(b)).toEqual({ from: 0, to: 3 })
    expect(next(b)).toBeUndefined()
    const c = { ...a, allLogs: [...a.allLogs, ...vote(1, 4, [1, 2, 3, 5])] }
    expect(next(c)).toEqual({ from: 0, to: 3, votes: [0, 1, 2, 4], count: 4, need: 4, result: 'up' })
    expect(next({ ...c, gameState: 1 })).toBeNull()
  })
  it('选了人又取消就撤下', () => {
    const next = trialTracker(), a = table()
    next(a); next({ ...a, voteDraft: draft(0, 3) })
    expect(next({ ...a, voteDraft: draft(-1, -1) })).toBeNull()
  })
  it('票数不足、平票、没超过最高票、流放', () => {
    const last = (...logs: ReturnType<typeof vote>[]) => {
      const next = trialTracker(), a = table({ allLogs: [day(), ...logs.slice(0, -1).flat()] })
      next(a)
      return next({ ...a, allLogs: [...a.allLogs, ...logs.at(-1)!] })?.result
    }
    expect(last(vote(1, 2, [1, 2]))).toBe('low')
    expect(last(vote(1, 2, [1, 2, 3, 4]), vote(2, 3, [1, 2, 3, 5]))).toBe('tie')
    expect(last(vote(1, 2, [1, 2, 3, 4, 5]), vote(2, 3, [1, 2, 3, 5]))).toBe('less')
    expect(last(vote(1, 2, [1, 2, 3, 4], true))).toBe('up')
  })
  it('街头风琴手在场时票数保密，不发结果', () => {
    const next = trialTracker(), a = table({ playersAssignedCharacters: [role('街头风琴手'), ...Array.from({ length: 7 }, () => role('厨师'))] })
    next(a); next({ ...a, voteDraft: draft(0, 3) })
    expect(next({ ...a, allLogs: [...a.allLogs, ...vote(1, 4, [1, 2, 3, 5])] })).toBeNull()
  })
})

describe('处决台上是谁同步给玩家', () => {
  it('够票上台，票更多的换人，平票、处决、撤销后没有人，入夜不公开', () => {
    const next = blockTracker(), a = table(), add = (s: S, ...l: S['allLogs']) => ({ ...s, allLogs: [...s.allLogs, ...l] })
    expect(next(a)).toBeNull()
    expect(next({ ...a, voteDraft: draft(0, 3) })).toBeUndefined()
    const b = add(a, ...vote(1, 4, [1, 2, 3, 5]))
    expect(next(b)).toBe(3)
    expect(next(add(b, ...vote(2, 5, [1])))).toBeUndefined()
    const c = add(b, ...vote(2, 5, [1, 2, 3, 5, 6]))
    expect(next(c)).toBe(4)
    expect(next(add(b, ...vote(2, 5, [1, 2, 3, 6])))).toBeNull()
    expect(next(c)).toBe(4)
    expect(next(add(c, makeLog({ message: '', messager: 5, type: 6 })))).toBeNull()
    expect(next(b)).toBe(3)
    expect(next(a)).toBeNull()
    expect(next({ ...b, gameState: 1 })).toBe(-1)
    expect(next(b, true)).toBe(3)
  })
  it('流放不上台；街头风琴手在场不公开', () => {
    const next = blockTracker(), a = table()
    next(a)
    const b = { ...a, allLogs: [...a.allLogs, ...vote(1, 4, [1, 2, 3, 5], true)] }
    expect(next(b)).toBeUndefined()
    expect(next({ ...b, playersAssignedCharacters: [role('街头风琴手'), ...a.playersAssignedCharacters.slice(1)] })).toBe(-1)
  })
})

it('表情包：发出去是固定写法的文字，认得回来；普通文字不会变成表情', () => {
  for (const s of STICKERS) expect(stickerIn(stickerText(s.id))).toBe(s.id)
  expect(stickerIn('相信我')).toBeUndefined()
  expect(chatWords({ text: stickerText('trust') })).toBe('[表情：相信我]')
  expect(chatWords({ text: '你好' })).toBe('你好')
})
