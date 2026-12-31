import { expect, it } from 'vitest'
import { revivedOf, trackDead, type DeadLog } from './revived'

/** 8 个座位，dead 是死着的 */
const up = (dead: number[], n = 8) => Array.from({ length: n }, (_, i) => !dead.includes(i))
const run = (steps: [string, number[], number][], code = 'HKRT') => steps.reduce<DeadLog | null>((log, [phase, dead, time]) => trackDead(log, code, phase, up(dead), time), null)

it('夜里复活的人天亮才算，死活比阶段晚到也认得', () => {
  const log = run([['第2夜', [1, 4], 0], ['第2天', [1, 4], 60_000], ['第2天', [4, 6], 60_300]])
  expect(revivedOf(log, 'HKRT', '第2天', up([4, 6]))).toEqual([1])
  // 复活的人不会到下一个阶段又算一次；第2天才死、当晚复活的也认得
  const next = run([['第2天', [4], 0], ['第2天', [4, 5], 90_000], ['第3夜', [4, 5], 100_000], ['第3天', [4], 200_000]])
  expect(revivedOf(next, 'HKRT', '第3天', up([4]))).toEqual([5])
  expect(revivedOf(trackDead(next, 'HKRT', '第4夜', up([4]), 300_000), 'HKRT', '第4夜', up([4]))).toEqual([])
})
it('同一个白天点错死亡又撤销、换了房间，不算复活', () => {
  const log = run([['第2天', [], 0], ['第2天', [3], 50_000], ['第2天', [], 60_000], ['第3夜', [], 70_000]])
  expect(revivedOf(log, 'HKRT', '第3夜', up([]))).toEqual([])
  expect(revivedOf(trackDead(run([['第2天', [3], 0]]), 'MNPQ', '第1天', up([]), 9000), 'MNPQ', '第1天', up([]))).toEqual([])
})
it('有人离开座位号变了、断线错过几个阶段、退回上一个阶段，都不算复活', () => {
  const log = run([['第2天', [5], 0]])
  expect(revivedOf(trackDead(log, 'HKRT', '第3夜', up([4], 7), 9000), 'HKRT', '第3夜', up([4], 7))).toEqual([])
  expect(revivedOf(trackDead(log, 'HKRT', '第4天', up([]), 9000), 'HKRT', '第4天', up([]))).toEqual([])
  expect(revivedOf(trackDead(log, 'HKRT', '第2夜', up([]), 9000), 'HKRT', '第2夜', up([]))).toEqual([])
})
