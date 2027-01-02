// 照角色数据（net/duties.json）核对 AI 说书写的判定：选完以后还要问别人、告诉别人、一起决定的，漏了会追问
import { afterAll, beforeAll, expect, test } from 'vitest'
import { setDuties } from '../net/duty'
import data from '../net/duties.json'
import { c, desk, mark, script } from './desk.test-helper'
import type { Event, Script } from './types'
import { viewOf } from './view'

beforeAll(() => setDuties(data as Record<string, string>))
afterAll(() => setDuties({}))

const MENGPO = '每个夜晚*，你要选择一名玩家：如果他存活，那么他要选择让自己失去能力，或死亡并保留能力直到下个黄昏。'
const LIUYING = '每个夜晚*，你要选择一名存活的玩家：如果他同意，你会得知他的角色，但是你们两个可能同时死亡。'
const MONSTA = '每个夜晚，所有爪牙要秘密决定由哪名玩家来照看小怪宝并且“是恶魔”。每个夜晚*，可能会有一名玩家死亡。[+1爪牙]'
const on: Script = { ...script, characters: [...script.characters.map((x) => (x.name === '小怪宝' ? { ...x, ability: MONSTA } : x)), c('孟婆', 'demon', 0, 30, MENGPO), c('流莺', 'townsfolk', 0, 60, LIUYING)] }
const table = ['流莺', '投毒者', '贞洁者', '圣徒', '孟婆', '猎手', '博学者', '士兵']
type D = ReturnType<typeof desk>
const wake = (e: Event, role: string) => e.k === 'wake' && e.role === role && !!e.reply
const night2 = async (d: D) => { await d.t.start(); await d.toDay(); await d.open(); await d.wait(60_000) }
/** 投毒者选 8号，一直答到轮到这个角色 */
const upTo = async (d: D, role: string) => { for (let i = 0; i < 9 && d.g.wait?.t === 'answer' && d.g.wait.asks[0].role !== role; i++) await d.reply(d.g.wait.asks[0].seat, { seats: [7] }) }
const asked = (d: D, role: string) => d.g.rulings.findLast((r) => r.event.k === 'wake' && r.event.role === role && r.event.reply)!.asked.join('\n')

test('孟婆：被选中的人自己选失去能力还是死亡，漏了会追问，选完才判', async () => {
  const d = desk(table, (e, _g, turn) => (wake(e, '孟婆') ? (turn === 1 ? [{ do: 'die', seat: 7 }] : [{ do: 'ask', seat: 7, ask: { options: ['失去能力', '死亡'], line: '孟婆选择了你' } }])
    : e.k === 'answers' ? e.items.filter((x) => x.reply.option === '死亡').map((x) => ({ do: 'die', seat: x.seat + 1 })) : []), undefined, undefined, { on })
  await night2(d); await upTo(d, '孟婆')
  await d.reply(4, { seats: [6] })
  expect(asked(d, '孟婆')).toContain('没有用 ask 问7号')
  expect(viewOf(d.g, 6).ask?.ask).toMatchObject({ options: ['失去能力', '死亡'] })
  expect(d.g.seats[6].alive).toBe(true)
  await d.reply(6, { option: '死亡' })
  expect(d.g.seats[6].alive).toBe(false)
})

test('流莺：先问被选中的人同不同意；中毒了没有效果，不追问', async () => {
  const play = (e: Event) => (wake(e, '流莺') ? [{ do: 'ask', seat: 3, ask: { options: ['同意', '拒绝'], line: '流莺选择了你' } }] : e.k === 'answers' && e.items[0].reply.option === '同意' ? [{ do: 'tell', seat: 1, text: '贞洁者', info: true }] : [])
  const d = desk(table, play, undefined, undefined, { on })
  await night2(d); await upTo(d, '流莺')
  await d.reply(0, { seats: [2] })
  expect(asked(d, '流莺')).toBe('')
  await d.reply(2, { option: '同意' })
  expect(viewOf(d.g, 0).mine.flatMap((e) => (e.k === 'told' ? [e.text] : []))).toContain('贞洁者')
  const ill = desk(table, () => [], (g) => { g.seats[0].marks.push(mark({ text: '醉酒', keep: true })) }, undefined, { on })
  await night2(ill); await upTo(ill, '流莺')
  await ill.reply(0, { seats: [2] })
  expect(asked(ill, '流莺')).not.toContain('自己决定')
})

test('小怪宝：爪牙分开问的，要改成一起投票', async () => {
  const d = desk(['占卜师', '投毒者', '厨师', '洗脑师', '僧侣', '守鸦人', '士兵', '共情者'], (e, _g, turn) => (e.k === 'wake' && e.role === '小怪宝'
    ? turn === 1 ? [2, 4].map((seat) => ({ do: 'ask', seat, ask: { seats: 1, line: '由谁照看小怪宝' } })) : [{ do: 'ballot', seats: [2, 4], ask: { seats: 1, line: '由谁照看小怪宝' } }] : []), (g) => { g.extras = ['小怪宝'] }, undefined, { on })
  await d.t.start()
  expect(d.g.rulings.findLast((r) => r.event.k === 'wake' && r.event.role === '小怪宝')?.asked.join('')).toContain('用 ballot')
})
