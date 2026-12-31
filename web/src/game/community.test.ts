import { expect, it } from 'vitest'
import { voted } from './community'

it('赞和踩：再点一次取消，点另一个换过去，数字跟着变', () => {
  expect(voted({}, 1)).toEqual({ likes: 1, vote: 1 })
  expect(voted({ likes: 3, dislikes: 1, vote: 1 }, 1)).toEqual({ likes: 2, dislikes: 1 })
  expect(voted({ likes: 3, dislikes: 1, vote: 1 }, -1)).toEqual({ likes: 2, dislikes: 2, vote: -1 })
  expect(voted({ dislikes: 1, vote: -1 }, -1)).toEqual({})
})
