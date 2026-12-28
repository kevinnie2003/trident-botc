import { describe, expect, it } from 'vitest'
import { mvpWinners } from './mvpVotes'

describe('同桌评选的 MVP', () => {
  it('票最多的当选，平票并列', () => {
    expect(mvpWinners([0, 3, 1])).toEqual([1])
    expect(mvpWinners([2, 0, 2])).toEqual([0, 2])
  })
  it('最多的也只有 1 票，或者没人投：没有 MVP', () => {
    expect(mvpWinners([1, 0, 1, 1])).toEqual([])
    expect(mvpWinners([0, 0])).toEqual([])
    expect(mvpWinners([])).toEqual([])
  })
})
