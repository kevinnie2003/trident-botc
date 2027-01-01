import { describe, expect, it } from 'vitest'
import { countDuel, countThrow, type GiftCount, HOST_KEY, renameCount, tallyOf } from './giftTally'

const empty = (): GiftCount => ({ by: {}, to: {}, duel: {} })
const seatOf = (k: string) => (k === HOST_KEY ? 21 : ['a', 'b', 'c'].indexOf(k))

describe('本局道具', () => {
  it('没人扔过就没有', () => {
    expect(tallyOf(undefined, seatOf)).toBeUndefined()
    expect(tallyOf(empty(), seatOf)).toBeUndefined()
  })
  it('数谁扔得最多、被扔得最多，弹到的也算；一样多的都在', () => {
    const c = empty()
    countThrow(c, 'a', ['b'], 'egg'); countThrow(c, 'a', ['b'], 'tomato'); countThrow(c, 'a', [HOST_KEY], 'tomato')
    countThrow(c, 'b', ['c', 'b'], 'ball')
    expect(tallyOf(c, seatOf)).toEqual({ by: { seats: [0], n: 3, what: 'tomato' }, to: { seats: [1], n: 3, what: 'egg' } })
    countThrow(c, 'c', [HOST_KEY], 'egg'); countThrow(c, 'c', [HOST_KEY], 'egg')
    countDuel(c, 'b')
    expect(tallyOf(c, seatOf)).toMatchObject({ to: { seats: [1, 21], n: 3 }, duel: { seats: [1], n: 1 } })
  })
  it('换了手机、座位，次数跟着人走；不在这一局的人不算；一起坐的合起来', () => {
    const c = empty()
    countThrow(c, 'old', ['b'], 'egg'); countThrow(c, 'gone', ['a'], 'egg'); countThrow(c, 'gone', ['a'], 'egg'); countDuel(c, 'old')
    expect(tallyOf(c, seatOf)?.by).toBeUndefined()
    countThrow(c, 'a', ['b'], 'egg')
    renameCount(c, 'old', 'a')
    expect(tallyOf(c, seatOf)).toEqual({ by: { seats: [0], n: 2, what: 'egg' }, to: { seats: [0, 1], n: 2, what: 'egg' }, duel: { seats: [0], n: 1 } })
    countThrow(c, 'mate', ['b'], 'egg')
    expect(tallyOf(c, (k) => (k === 'mate' ? 0 : seatOf(k)))?.by?.n).toBe(3)
  })
})
