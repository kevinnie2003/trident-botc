import { expect, test } from 'vitest'
import { rankVoices } from './speak'

const v = (name: string, lang: string, voiceURI = name) => ({ name, lang, voiceURI })
test('朗读：避开 iOS 的机器音，普通话、自然的在前', () => {
  const ios = [v('Eddy (中文（中国大陆）)', 'zh-CN', 'com.apple.eloquence.zh-CN.Eddy'), v('善怡', 'zh-HK'), v('美佳', 'zh-TW'), v('婷婷', 'zh-CN', 'com.apple.voice.compact.zh-CN.Tingting'), v('Samantha', 'en-US')]
  expect(rankVoices(ios, 'zh').map((x) => x.name)).toEqual(['婷婷', '善怡', '美佳'])
  expect(rankVoices(ios, 'en').map((x) => x.name)).toEqual(['Samantha'])
  expect(rankVoices([v('Microsoft Huihui', 'zh-CN'), v('Microsoft Xiaoxiao Online (Natural)', 'zh-CN')], 'zh')[0].name).toContain('Xiaoxiao')
  // 只有机器音时也得出声
  expect(rankVoices(ios.slice(0, 1), 'zh')).toHaveLength(1)
})
