import { describe, expect, it } from 'vitest'
import { makeReminder } from '../game/types'
import { isEmpty, parseNotes, withSeat, type Notes } from './notesData'

const none: Notes = { seats: {}, bluffs: [] }

describe('玩家笔记里的魔典', () => {
  it('以前存的只有角色和阵营，照样读得出', () => {
    const old = JSON.stringify({ code: 'ABCD', seats: { 2: { role: '投毒者', side: 'evil', note: '报士兵' } } })
    expect(parseNotes(old, 'ABCD')).toEqual({ seats: { 2: { role: '投毒者', side: 'evil', note: '报士兵' } }, bluffs: [] })
  })

  it('别的房间的、读不懂的算没有', () => {
    for (const raw of [null, '', '{', '[]', '{"code":"ABCD"}', '{"code":"WXYZ","seats":{"1":{"side":"good"}},"bluffs":["僧侣"]}']) expect(parseNotes(raw, 'ABCD')).toEqual(none)
  })

  it('恶魔伪装最多三个', () => {
    expect(parseNotes(JSON.stringify({ code: 'ABCD', seats: {}, bluffs: ['甲', '乙', '丙', '丁'] }), 'ABCD').bluffs).toEqual(['甲', '乙', '丙'])
  })

  it('座位只有标记也留着，什么都没有的去掉', () => {
    const tagged = withSeat(none, 3, { tags: [makeReminder('投毒者', '中毒', 2)] })
    expect(Object.keys(tagged.seats)).toEqual(['3'])
    expect(isEmpty(tagged)).toBe(false)
    expect(isEmpty(withSeat(tagged, 3, { tags: [] }))).toBe(true)
    expect(isEmpty({ seats: {}, bluffs: ['僧侣'] })).toBe(false)
  })
})
