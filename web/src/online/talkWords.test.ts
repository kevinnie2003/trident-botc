import { describe, expect, it } from 'vitest'
import { shortName, talkPrompt, talkVocabulary, talkWords } from './talkWords'

describe('录音转文字的词表', () => {
  it('角色的简称：去掉口头上会省的词尾，剩不到两个字的不算', () => {
    expect(['送葬者', '堤丰之首', '气球驾驶员', '异端分子', '捕虫少年', '占卜师', '麋鹿', '疯子', '厨师'].map(shortName)).toEqual(['送葬', '堤丰', '气球', '异端', '捕虫', '占卜', '', '', ''])
  })

  it('角色名、简称、昵称都在，没起昵称的不算，去掉 OpenAI 不收的字符', () => {
    const w = talkWords(talkVocabulary({ roles: ['送葬者', '麋鹿', '送葬者', '怪<名>\n字'], names: ['沙拉', '玩家', '玩家3', '3号', ''], en: false }))
    for (const x of ['上处决台', '沙拉', '送葬', '送葬者', '麋鹿']) expect(w).toContain(x)
    expect(w.filter((x) => /玩家|3号|[<>\n]/.test(x))).toEqual([])
    expect(new Set(w).size).toBe(w.length)
  })

  it('太多时先扔常说的词，角色名一个不少', () => {
    const roles = Array.from({ length: 60 }, (_, i) => `角色${i}者`)
    const w = talkWords(talkVocabulary({ roles, names: [], en: false }))
    expect(w).toHaveLength(100)
    expect(roles.every((r) => w.includes(r))).toBe(true)
  })

  it('英文界面不给中文的词和说明', () => {
    expect(talkWords(talkVocabulary({ roles: ['Undertaker'], names: ['Zoey'], en: true }))).toEqual(['Zoey', 'Undertaker'])
    expect(talkPrompt(true)).toBe('')
  })
})
