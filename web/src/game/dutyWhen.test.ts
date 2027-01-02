// 夜晚顺序里的条件：记录里看得出来到没到的直接算，看不出来的照样提醒
import { expect, test } from 'vitest'
import { whenNow, type WhenTable } from './dutyWhen'
import { makeCharacter } from './types'

const seats = ['townsfolk', 'outsider', 'minion', 'demon'].map((team, i) => makeCharacter({ id: `r${i}`, name: `角色${i}`, team, ability: '' }))
const table = (p: Partial<WhenTable> = {}): WhenTable => ({ seats, states: seats.map(() => []), alive: [true, true, true, true], died: new Set<number>(), today: new Set<number>(), executed: new Set<number>(), night: 2, ...p })

test('第几夜、几样条件都要到', () => {
  expect([whenNow('第三夜', 0, table()), whenNow('第三夜', 0, table({ night: 3 }))]).toEqual([false, true])
  expect(whenNow('第二夜、昨天猜过', 0, table({ night: 3 }))).toBe(false)
  expect(whenNow('第二夜、昨天猜过', 0, table())).toBeUndefined()
})

test('今天谁死了、谁被处决', () => {
  const t = table({ alive: [true, false, true, true], today: new Set([1]), executed: new Set([1]) })
  expect(whenNow('今天有外来者死亡', 2, t)).toBe(true)
  expect(whenNow('今天有人死于处决', 0, t)).toBe(true)
  expect([whenNow('今天有人死于处决', 0, table()), whenNow('恶魔死亡', 2, table({ today: new Set([3]) }))]).toEqual([false, true])
})

test('前几天就死了的，不算今天或今晚死亡', () => {
  const t = table({ alive: [false, true, true, true] })
  expect(whenNow('今天或今晚死亡', 0, t)).toBe(false)
  expect(whenNow('今天或今晚死亡', 0, { ...t, died: new Set([0]) })).toBe(true)
})

test('看不出来的不猜', () => {
  for (const x of ['有善良玩家说出关键词', '今天的声明正确']) expect(whenNow(x, 0, table())).toBeUndefined()
})
