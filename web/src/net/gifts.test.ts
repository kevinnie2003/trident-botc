import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GIFT_FLY, showGift, SPELL_MS, useGifts } from './gifts'
import { type Gift, INVITE_MS } from './protocol'

const gift = (id: string, o: Partial<Gift>): Gift => ({ id, from: 0, to: 1, what: 'egg', ...o })
const ids = (l: Gift[]) => l.map((g) => g.id)

describe('道具', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('document', { visibilityState: 'visible' }); useGifts.setState({ list: [], asks: [], spells: new Map() }) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  it('药水砸中才变样子，后来的盖掉前面的，时间到了变回来；手机没亮着也照样变', () => {
    vi.stubGlobal('document', { visibilityState: 'hidden' })
    showGift(gift('a', { what: 'frog' }))
    expect(useGifts.getState().spells.size).toBe(0)
    vi.advanceTimersByTime(GIFT_FLY)
    expect(useGifts.getState().spells.get(1)).toBe('frog')
    vi.advanceTimersByTime(SPELL_MS / 2)
    showGift(gift('b', { what: 'shrink' }))
    vi.advanceTimersByTime(SPELL_MS / 2 + GIFT_FLY)
    expect(useGifts.getState().spells.get(1)).toBe('shrink')
    vi.advanceTimersByTime(SPELL_MS / 2)
    expect(useGifts.getState().spells.size).toBe(0)
    expect(useGifts.getState().list).toEqual([])
  })
  it('邀请：对方回应了就收掉，不回应到时间自己消失；一个人同时只有一个', () => {
    showGift(gift('a', { what: 'highfive' }))
    showGift(gift('b', { what: 'duel', to: 2 }))
    showGift(gift('c', { what: 'cheers', from: 3 }))
    expect(ids(useGifts.getState().asks)).toEqual(['b', 'c'])
    showGift(gift('d', { what: 'duel', to: 2, met: true, win: 2 }))
    expect(ids(useGifts.getState().asks)).toEqual(['c'])
    expect(ids(useGifts.getState().list)).toEqual(['c', 'd'])
    vi.advanceTimersByTime(INVITE_MS)
    expect(useGifts.getState().asks).toEqual([])
  })
})
