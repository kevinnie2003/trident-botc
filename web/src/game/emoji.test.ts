import { expect, it } from 'vitest'
import { countReactions, EMOJI, isEmoji, onlyEmoji, putReaction, QUICK_EMOJI } from './emoji'
import type { Reaction } from '../net/protocol'

it('认得出表情：列出来的都算，字、好几个表情、一长串都不算', () => {
  for (const e of [...QUICK_EMOJI, ...EMOJI, '👨‍👩‍👧', '👍🏽', '🇨🇳', '1️⃣']) expect(isEmoji(e), e).toBe(true)
  for (const e of ['', '1', '好', 'ok', '👍👍', '👍 ', '<b>', undefined, 5]) expect(isEmoji(e), String(e)).toBe(false)
  expect(new Set(EMOJI).size).toBe(EMOJI.length)
})

it('只有一到三个表情的消息才放大', () => {
  for (const s of ['😂', '😂😂 😂', ' 👍🏽 ', '❤️']) expect(onlyEmoji(s), s).toBe(true)
  for (const s of ['', '3', '12', '2号😂', '😂😂😂😂', '?']) expect(onlyEmoji(s), s).toBe(false)
})

it('一人一个回应：换一个是替换，空的是去掉，没变化返回 false', () => {
  const m: { reacts?: Reaction[] } = {}
  expect(putReaction(m, '0', '😂')).toBe(true)
  expect(putReaction(m, '0', '😂')).toBe(false)
  expect(putReaction(m, 'host', '👍')).toBe(true)
  expect(putReaction(m, '1', '👍')).toBe(true)
  expect(countReactions(m.reacts!)).toEqual([{ emoji: '👍', n: 2 }, { emoji: '😂', n: 1 }])
  expect(putReaction(m, '0', '👍')).toBe(true)
  expect(m.reacts).toHaveLength(3)
  for (const by of ['0', '1', 'host']) putReaction(m, by, '')
  expect(m).toEqual({})
  expect(putReaction(m, '0', '')).toBe(false)
})
