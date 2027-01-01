import { describe, expect, it } from 'vitest'
import { canTalk, hears, inside, placeOf, roaming, type RemoteInfo } from './remote'
import type { SeatInfo, Trial } from './protocol'

const NOW = 1_000_000
const room = (remote: RemoteInfo | undefined, more: { night?: boolean; trial?: Trial; ended?: unknown } = {}) =>
  ({ remote, night: false, seats: Array.from({ length: 5 }, () => ({ taken: true, name: '', online: true })) as SeatInfo[], ...more })

describe('线上局：谁在哪、谁听得到谁', () => {
  it('同一个地点的互相听得到，别的地点和广场听不到', () => {
    const r = room({ voice: true, at: { 0: 'tavern', 1: 'tavern', [-1]: 'dock', 2: 'dock' } })
    expect(hears(r, 0, 1, NOW)).toBe(true)
    expect(hears(r, 0, 3, NOW)).toBe(false)
    expect(hears(r, 3, 0, NOW)).toBe(false)
    expect(hears(r, 3, 4, NOW)).toBe(true)
    expect(hears(r, -1, 2, NOW)).toBe(true)
    expect(inside(r, 'dock', NOW)).toEqual([-1, 2])
  })
  it('不用内置语音：没有声音，地点照样有', () => {
    const r = room({ at: { 0: 'tavern', 1: 'tavern' } })
    expect(hears(r, 0, 1, NOW)).toBe(false)
    expect(placeOf(r, 0, NOW)).toBe('tavern')
  })
  it('召集到点、入夜、提名时都回广场', () => {
    const m: RemoteInfo = { voice: true, at: { 0: 'tavern' } }
    expect(placeOf(room({ ...m, recall: NOW + 1 }), 0, NOW)).toBe('tavern')
    expect(placeOf(room({ ...m, recall: NOW }), 0, NOW)).toBeNull()
    expect(placeOf(room(m, { night: true }), 0, NOW)).toBeNull()
    expect(roaming(room({ ...m, noms: { from: [], to: [] } }))).toBe(false)
    expect(roaming(room(m, { trial: { from: 0, to: 1 } }))).toBe(false)
  })
  it('提名发言时只有两个人、说书人和获准的人能说；计票时只有说书人', () => {
    const trial = { from: 0, to: 1 }, r = room({ voice: true, floor: [3] }, { trial })
    expect([0, 1, 2, 3, -1].map((i) => canTalk(r, i, NOW))).toEqual([true, true, false, true, true])
    expect(hears(r, 2, 4, NOW)).toBe(false)
    const poll = { to: 1, start: NOW, order: [2, 3, 4, 0, 1], hands: [] }
    expect([0, 1, 2, -1].map((i) => canTalk(room({ voice: true, poll }, { trial }), i, NOW))).toEqual([false, false, false, true])
  })
  it('夜里谁也听不到谁，只有说书人单独通话的两个人', () => {
    const r = room({ voice: true, call: 2 }, { night: true })
    expect(hears(r, -1, 2, NOW)).toBe(true)
    expect(hears(r, 2, -1, NOW)).toBe(true)
    expect(hears(r, -1, 1, NOW)).toBe(false)
    expect(hears(r, 0, 1, NOW)).toBe(false)
    // 白天单独通话也一样，别人听不到这两个人
    expect(hears(room({ voice: true, call: 2 }), 2, 1, NOW)).toBe(false)
    expect(hears(room({ voice: true, call: 2 }), 0, 1, NOW)).toBe(true)
  })
  it('结束后所有人都能说话', () => {
    expect(hears(room({ voice: true }, { ended: {}, night: true }), 0, 1, NOW)).toBe(true)
  })
})
