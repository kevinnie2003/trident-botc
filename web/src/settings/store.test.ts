import { describe, expect, it } from 'vitest'
import { defaultNotepadTags, upToDateTags } from './store'

describe('常用词加了默认词以后', () => {
  const old = defaultNotepadTags.filter((w) => !['不是', '有', '没有'].includes(w))
  it('没改过的换成新的默认值', () => {
    expect(old.length).toBe(defaultNotepadTags.length - 3)
    expect(upToDateTags(old)).toBe(defaultNotepadTags)
  })
  it('自己改过的照旧', () => {
    for (const mine of [[...old, '今晚'], old.slice(1), []]) expect(upToDateTags(mine)).toBe(mine)
  })
})
