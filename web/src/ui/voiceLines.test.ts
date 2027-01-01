import { expect, test } from 'vitest'
import { clipName, LINES } from './voiceLines'

test('播报的句子男声女声都录了，没有多余的录音（重录见 tools/voice/README.md）', () => {
  const files = Object.keys(import.meta.glob('../../public/voice/*/*.mp3')), have = new Set(files.map((f) => f.split('/').slice(-2).join('/')))
  expect(new Set(LINES.map(clipName)).size).toBe(LINES.length)
  expect(['f', 'm'].flatMap((v) => LINES.filter((l) => !have.has(`${v}/${clipName(l)}.mp3`)))).toEqual([])
  expect(files).toHaveLength(LINES.length * 2)
})
