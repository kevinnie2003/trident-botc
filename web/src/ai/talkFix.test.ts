// AI 校对录音（ai/talkFix.ts）：AI 说要换的，由代码核对过才换
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameSaveData } from '../game/types'
import type { TranscriptLine } from '../game/transcript'

const h = vi.hoisted(() => ({ asked: [] as string[], answer: (_user: string): unknown => ({ fixes: [] }) }))
vi.mock('./common', () => ({
  aiRequestJSON: async (_system: string, user: string) => { h.asked.push(user); return h.answer(user) },
  isObject: (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v),
}))
vi.mock('../net/host', () => ({ sendTalkFix: () => {} }))

const { checkPairs, checkTalk, mergeChecked } = await import('./talkFix')
const { talkVocabulary } = await import('../online/talkWords')

const v = talkVocabulary({ roles: ['送葬者', '投毒者', '异端分子', '堤丰之首', '麋鹿'], names: ['沙拉', '小明'], en: false })
const ok = (raw: string, from: unknown, to: unknown) => checkPairs(raw, [{ from, to }], v).length === 1

describe('AI 说要换的，哪些能换', () => {
  it('听成同音字的角色、简称、昵称、用语', () => {
    expect(ok('我是宋藏', '宋藏', '送葬')).toBe(true)
    expect(ok('他是一袋份子', '一袋份子', '异端分子')).toBe(true)
    expect(ok('提丰在场', '提丰', '堤丰')).toBe(true)
    expect(ok('莎拉说的', '莎拉', '沙拉')).toBe(true)
    expect(ok('五号上台主角', '上台主角', '上处决台')).toBe(true)
  })

  it('原文里没有的、不认识的词、整句改写不换', () => {
    expect(ok('我是宋藏', '宋葬', '送葬')).toBe(false)
    expect(ok('我觉得不对', '不对', '很对')).toBe(false)
    expect(ok('我是宋藏', '我是宋藏', '我昨晚的身份其实是送葬者')).toBe(false)
    expect(ok('我是宋藏', 1, null)).toBe(false)
  })

  it('不把一个角色换成另一个，不把简称补成全名', () => {
    expect(ok('他是投毒者', '投毒者', '送葬者')).toBe(false)
    expect(ok('他是投毒者吧', '是投毒者', '是送葬者')).toBe(false)
    expect(ok('我是送葬', '送葬', '送葬者')).toBe(false)
  })

  it('不动座位号、票数', () => {
    expect(ok('5号宋藏', '5号宋藏', '6号送葬')).toBe(false)
    expect(ok('五号宋藏', '五号宋藏', '六号送葬')).toBe(false)
    expect(ok('5号宋藏', '5号宋藏', '5号送葬')).toBe(true)
  })
})

describe('校对一局', () => {
  const line = (at: number, text: string, more: Partial<TranscriptLine> = {}): TranscriptLine => ({ at, phase: '第1天', text, ...more })
  const save = (transcript: TranscriptLine[]) => ({
    gameID: 'g', transcript, allLogs: [], travelers: [], selectedFabledCharacters: [],
    playableCharacters: [{ name: '送葬者', team: 'townsfolk' }, { name: '枪手', team: 'traveler' }, { name: '乞丐', team: 'traveler' }],
    playersAssignedCharacters: [{ name: '送葬者', team: 'townsfolk' }, { name: '枪手', team: 'traveler' }],
  }) as unknown as GameSaveData
  const io = (signal = new AbortController().signal) => ({ progress: () => {}, signal })
  beforeEach(() => { h.asked.length = 0; h.answer = () => ({ fixes: [] }) })

  it('只问没校对过的，一处没改的也算校对过；没来的旅行者不给', async () => {
    h.answer = () => ({ fixes: [{ n: 1, from: '宋藏', to: '送葬' }, { n: 9, from: '你好', to: '送葬' }, '乱写'] })
    const out = await checkTalk(save([line(1, '早就看过', { fixes: [] }), line(2, '我是宋藏'), line(3, '你好')]), ['沙拉', ''], io())
    expect(out.map((l) => [l.at, l.text, l.fixes?.length])).toEqual([[2, '我是送葬', 1], [3, '你好', 0]])
    expect(h.asked).toHaveLength(1)
    expect(h.asked[0]).toContain('枪手')
    expect(h.asked[0]).not.toContain('乞丐')
    expect(h.asked[0]).toContain('1号 沙拉')
    expect(h.asked[0]).not.toContain('早就看过')
  })

  it('长的分几份；有一份没成，别的照样算，没成的下次还能再校对', async () => {
    const lines = Array.from({ length: 6 }, (_, i) => line(i, `${i}`.repeat(2000)))
    h.answer = (user) => { if (user.includes('00000')) throw new Error('断了'); return { fixes: [] } }
    const out = await checkTalk(save(lines), [], io())
    expect(h.asked.length).toBeGreaterThan(1)
    expect(out.length).toBeGreaterThan(0)
    expect(out.length).toBeLessThan(6)
    h.answer = () => { throw new Error('断了') }
    await expect(checkTalk(save(lines), [], io())).rejects.toThrow('断了')
  })

  it('放回去时：校对的时候新转好的、别人录的同一刻的不动', () => {
    const a = line(1, '我是宋藏'), mine = line(1, '我是宋藏', { private: { seat: 2, name: '' } }), late = line(5, '刚转好')
    const out = mergeChecked([a, mine, late], [{ ...a, text: '我是送葬', fixes: [{ i: 2, from: '宋藏', to: '送葬' }] }])
    expect(out.map((l) => l.text)).toEqual(['我是送葬', '我是宋藏', '刚转好'])
    expect(out[2]).toBe(late)
  })
})
