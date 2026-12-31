import { beforeEach, expect, it, vi } from 'vitest'
import type { PlayRecord } from '../net/protocol'
import { checkLooks, openedLooks, seeLooks, useFreshLooks } from './freshLooks'
import { lookRecord } from './lookUnlock'

const play = (i: number): PlayRecord => ({
  gameId: `g${i}`, roomCode: '', playName: '暗流涌动', seat: 0, playerCount: 7, nickname: '', role: '厨师', team: 'townsfolk', evil: false, win: true, winner: 'good', endedAt: 1_700_000_000_000 + i * 86_400_000,
})
const some = (n: number) => Array.from({ length: n }, (_, i) => play(i))
const fresh = () => useFreshLooks.getState()
beforeEach(() => {
  const box = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) } })
})

it('解锁了没看过的亮红点，打开装扮页就灭，再解锁新的又亮', () => {
  checkLooks('a', [], [])
  expect(fresh().any).toBe(false)
  checkLooks('a', some(3), [])
  expect(fresh()).toEqual({ uid: 'a', any: true })
  const first = seeLooks('a', lookRecord(some(3), []))
  expect([...first]).toEqual(openedLooks(lookRecord(some(3), [])))
  expect(fresh().any).toBe(false)
  checkLooks('a', some(3), [])
  expect(fresh().any).toBe(false)
  checkLooks('a', some(30), [])
  expect(fresh().any).toBe(true)
  const next = seeLooks('a', lookRecord(some(30), []))
  expect(next.size).toBeGreaterThan(0)
  expect([...next].some((x) => first.has(x))).toBe(false)
})
it('换了账号另算', () => {
  seeLooks('a', lookRecord(some(3), []))
  checkLooks('b', some(3), [])
  expect(fresh()).toEqual({ uid: 'b', any: true })
})
