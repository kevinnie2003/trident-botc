import { expect, test } from 'vitest'
import { NOMS_GAP } from './engine'
import { desk, table8 } from './desk.test-helper'
import type { Event } from './types'
import { narrator } from './ui/voice'
import { viewOf } from './view'

const kills = (e: Event) => (e.k === 'wake' && e.role === '小恶魔' ? e.reply!.seats.map((s) => ({ do: 'die', seat: s + 1 })) : e.k === 'execute' ? [{ do: 'execute', seat: e.seat + 1 }] : [])
const names = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛']

test('房主的手机按顺序播报公开的事，夜里轮到谁、谁死了不念', async () => {
  const d = desk(table8, kills), next = narrator(true), say = () => next(viewOf(d.g, 0), names)
  await d.t.start()
  expect(say()).toEqual(['入夜，第1夜'])
  await d.reply(1, { seats: [3] })
  expect(say()).toEqual([])
  await d.toDay()
  expect(say().at(-1)).toBe('天亮，第1天')
  await d.open()
  expect(say()).toEqual(['开始提名，15 秒内无人提名则结束'])
  await d.go({ t: 'nominate', from: 0, to: 6 })
  expect(say()).toEqual(['1号 甲 提名 7号 庚', '请 1号 甲 发言'])
  expect(say()).toEqual([])
  await d.go({ t: 'spoken', seat: 0 })
  expect(say()).toEqual(['请 7号 庚 发言'])
  await d.go({ t: 'spoken', seat: 6 })
  expect(say()).toEqual(['开始投票，是否处决 7号 庚'])
})

test('投票结果、处决、昨晚死亡都念；中途刷新的不补念以前的', async () => {
  const d = desk(table8, kills), next = narrator(true), say = () => next(viewOf(d.g, 0), names)
  await d.t.start(); await d.toDay(); await d.open(); say()
  await d.vote(0, 6, [0, 1, 2, 3, 5])
  expect(say()).toEqual(['1号 甲 提名 7号 庚', '7号 庚 得 5 票', '登上处决台', '继续提名'])
  await d.wait(NOMS_GAP)
  expect(say()).toEqual(['7号 庚 被处决', '入夜，第2夜'])
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [5] }); await d.reply(4, { seats: [0] })
  const back = narrator(false)
  expect(back(viewOf(d.g, 0), names)).toEqual([])
  expect(say().join()).toContain('昨晚 1号 甲 死亡')
})
