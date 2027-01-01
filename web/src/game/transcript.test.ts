import { describe, expect, it } from 'vitest'
import { addLine, applyFixes, cleanTranscript, countWord, dropEcho, editLine, putLines, rawText, replaceWord, similarity, spokenText, talkContext, transcriptChunks, type TranscriptLine } from './transcript'

const transcriptForAI = (lines?: TranscriptLine[]) => transcriptChunks(lines, Infinity)[0] ?? ''

describe('公聊转写整理', () => {
  it('扔掉 Whisper 编出来的视频结尾话', () => {
    expect(cleanTranscript('请不吝点赞 订阅 转发 打赏支持明镜与点点栏目')).toBe('')
    expect(cleanTranscript('字幕由Amara.org社区提供')).toBe('')
    expect(cleanTranscript('谢谢大家观看。')).toBe('')
    expect(cleanTranscript('我觉得3号是恶魔。谢谢观看！')).toBe('我觉得3号是恶魔。')
    expect(cleanTranscript('嗯嗯嗯')).toBe('')
  })
  it('同一句连着重复的只留一遍，正常的话不动', () => {
    expect(cleanTranscript('我是好人。我是好人。我是好人。你信我。')).toBe('我是好人。 你信我。')
    expect(cleanTranscript('我提名五号我提名五号我提名五号我提名五号')).toBe('我提名五号')
    expect(cleanTranscript('  5号昨天说他是厨师，得到了1  ')).toBe('5号昨天说他是厨师，得到了1')
  })
  it('按时间排、给 AI 的文字按天分开', () => {
    let lines = addLine([], { at: new Date(2026, 0, 20, 21, 5).getTime(), phase: '第2天', text: '后说的' })
    lines = addLine(lines, { at: new Date(2026, 0, 20, 20, 1).getTime(), phase: '第1天', text: '先说的' })
    expect(lines.map((l) => l.text)).toEqual(['先说的', '后说的'])
    expect(transcriptForAI(lines)).toBe('—— 第1天 ——\n[20:01] 先说的\n—— 第2天 ——\n[21:05] 后说的')
    expect(transcriptForAI(undefined)).toBe('')
    // 多长都整段给，不截
    const many = Array.from({ length: 2000 }, (_, i) => ({ at: new Date(2026, 0, 20, 20, 0).getTime() + i * 1000, phase: i < 1000 ? '第1天' : '第2天', text: '我觉得3号是恶魔，因为他昨天跳了厨师' }))
    expect(transcriptForAI(many)).toContain(`—— 第2天 ——`)
    expect(transcriptForAI(many).split('\n')).toHaveLength(2002)
    // 放不下时切成几段：每段不超过这么长、开头写着第几天，合起来一句不少
    const parts = transcriptChunks(many, 5000)
    expect(parts.length).toBeGreaterThan(5)
    for (const p of parts) { expect(p.length).toBeLessThanOrEqual(5000); expect(p.startsWith('—— 第')).toBe(true) }
    expect(parts.join('\n').split('\n').filter((l) => l.startsWith('[')).length).toBe(2000)
    expect(transcriptChunks(lines, Infinity)).toEqual([transcriptForAI(lines)])
  })
  it('私聊两个人都在录：别的座位一分钟内录到的同一段话只留字多的', () => {
    const at = new Date(2026, 0, 20, 20, 1).getTime()
    const a = { at, phase: '第1天', text: '我是厨师，第一晚得到了1', private: { seat: 3, name: '小明' } }
    const b = { at: at + 5000, phase: '第1天', text: '我是厨师，第一晚得到了1，你呢', private: { seat: 5, name: '小红' } }
    expect(similarity(a.text, b.text)).toBeGreaterThan(0.5)
    expect(similarity('我是厨师', '今天投谁')).toBe(0)
    let lines = addLine([], a)
    lines = addLine(lines, b)
    expect(lines.map((l) => l.text)).toEqual([b.text])
    // 字少的后到，不放
    expect(addLine(lines, { ...a, at: at + 9000 })).toEqual(lines)
    // 同一个座位、隔了一分钟以上、公聊的，都照常放
    expect(addLine(lines, { ...a, private: { seat: 5, name: '小红' } })).toHaveLength(2)
    expect(addLine(lines, { ...a, at: at + 120_000 })).toHaveLength(2)
    expect(addLine(lines, { at, phase: '第1天', text: a.text })).toHaveLength(2)
  })
  it('录的人选了和几号聊：合并时把两边的人凑齐，给 AI 的文字写上', () => {
    const at = new Date(2026, 0, 20, 20, 1).getTime()
    const a = { at, phase: '第1天', text: '我是厨师，第一晚得到了1', private: { seat: 3, name: '小明', with: [5, 0] } }
    const b = { at: at + 5000, phase: '第1天', text: '我是厨师，第一晚得到了1，你呢', private: { seat: 5, name: '小红' } }
    const lines = addLine(addLine([], a), b)
    expect(lines).toEqual([{ ...b, private: { ...b.private, with: [0, 3] } }])
    expect(transcriptForAI(lines)).toContain('（私聊，6号小红的手机录的，和1号、4号聊）')
    expect(transcriptForAI([{ ...b }])).toContain('（私聊，6号小红的手机录的）')
  })
})

describe('转写时带上一段的结尾', () => {
  const line = (at: number, text: string, seat?: number): TranscriptLine => ({ at, phase: '第1天', text, ...(seat === undefined ? {} : { private: { seat, name: '' } }) })
  const lines = [line(1000, '我觉得三号'), line(2000, '悄悄话', 4), line(31_000, '昨晚我得到的信息是')]

  it('只接同一个人刚录的上一段，公聊、私聊不混', () => {
    expect(talkContext('说明', lines, 61_000)).toContain('昨晚我得到的信息是')
    expect(talkContext('说明', lines, 32_000, 4)).toContain('悄悄话')
    expect(talkContext('说明', lines, 32_000, -1)).toBe('说明')
    // 停了很久再录的不算紧接着
    expect(talkContext('说明', lines, 200_000)).toBe('说明')
  })

  it('把说明、上一段的结尾抄了一遍的扔掉，真说的留着', () => {
    const prompt = talkContext('这是桌游的现场录音。只写真的说了的话。', lines, 61_000)
    expect(dropEcho('这是桌游的现场录音。只写真的说了的话。', prompt)).toBe('')
    expect(dropEcho('昨晚我得到的信息是，五号是爪牙。', prompt)).toBe('昨晚我得到的信息是，五号是爪牙。')
    expect(dropEcho('昨晚我得到的信息是。五号是爪牙。', prompt)).toBe('五号是爪牙。')
    expect(dropEcho('真的。我是厨师。', prompt)).toBe('真的。我是厨师。')
  })
})

describe('AI 校对改过的地方', () => {
  const line: TranscriptLine = { at: 1, phase: '第1天', text: '我是宋藏，他也说宋藏者死了' }

  it('换掉听错的词，原文算得回来；重新校对从原文算起', () => {
    const a = applyFixes(line, [['宋藏', '送葬'], ['宋藏者', '送葬者']])
    expect(a.text).toBe('我是送葬，他也说送葬者死了')
    expect(a.fixes).toEqual([{ i: 2, from: '宋藏', to: '送葬' }, { i: 8, from: '宋藏者', to: '送葬者' }])
    expect(rawText(a)).toBe(line.text)
    const b = applyFixes(a, [['死了', '被处决了']])
    expect(b.text).toBe('我是宋藏，他也说宋藏者被处决了')
    expect(rawText(b)).toBe(line.text)
  })

  it('长短不一样的改几处也算得回来；没有要改的记成校对过', () => {
    const l = { ...line, text: '一袋份子上台主角一袋份子' }
    const a = applyFixes(l, [['一袋份子', '异端分子'], ['上台主角', '上处决台了']])
    expect(a.text).toBe('异端分子上处决台了异端分子')
    expect(rawText(a)).toBe(l.text)
    expect(applyFixes(line, [])).toEqual({ ...line, fixes: [] })
  })
})

describe('说书人手动改转写', () => {
  const line: TranscriptLine = { at: 1, phase: '第1天', text: '我是溺死人。那你昨晚的信息呢？', fixes: [{ i: 2, from: '你是', to: '溺死' }] }
  const raw = '我是你是人。那你昨晚的信息呢？'
  it('拆成几句、标说话人和重点，原文留着，能退回去', () => {
    const next = editLine(line, [{ text: ' 我是逆时针。 ', who: [3], mark: true }, { text: '' }, { text: '那你昨晚的信息呢？', who: [-1, 1] }])
    expect(next).toMatchObject({ text: '我是逆时针。 那你昨晚的信息呢？', raw, fixes: [] })
    expect(next.parts).toHaveLength(2)
    expect(rawText(next)).toBe(raw)
    expect(spokenText(next)).toBe('（重点）4号说：我是逆时针。 说书人、2号说：那你昨晚的信息呢？')
    const back = editLine(next, [{ text: raw }])
    expect([back.text, back.parts, back.raw]).toEqual([raw, undefined, undefined])
  })
  it('AI 校对只换词，不动手动标的说话人，也不退回原文', () => {
    const next = applyFixes(editLine(line, [{ text: '我是圣图', who: [3] }]), [['圣图', '圣徒']])
    expect(next.parts).toEqual([{ text: '我是圣徒', who: [3] }])
    expect(next.raw).toBe(raw)
  })
  it('批量替换整局的', () => {
    const lines: TranscriptLine[] = [line, { at: 2, phase: '第1天', text: '没有' }, { at: 2, phase: '第1天', text: '溺死人和溺死人', private: { seat: 1, name: '' } }]
    expect(countWord(lines, '溺死人')).toBe(3)
    const changed = replaceWord(lines, '溺死人', '逆时针')
    expect(putLines(lines, changed).map((l) => l.text)).toEqual(['我是逆时针。那你昨晚的信息呢？', '没有', '逆时针和逆时针'])
  })
})

describe('线上局各录各的', () => {
  it('两个人说了一样的话也各留各的，不合并', () => {
    const a: TranscriptLine = { at: 1000, phase: '第1天', text: '好的好的我知道了', private: { seat: 0, name: '甲', with: [1], own: true } }
    const b: TranscriptLine = { at: 9000, phase: '第1天', text: '好的好的我知道了', private: { seat: 1, name: '乙', with: [0], own: true } }
    expect(addLine(addLine([], a), b)).toEqual([a, b])
  })
  it('接着上一段转时只看同一个人说的', () => {
    const say = (at: number, who: number, text: string): TranscriptLine => ({ at, phase: '第1天', text, parts: [{ text, who: [who] }] })
    const lines = [say(1000, 0, '我是占卜师'), say(5000, 1, '我不信')]
    expect(talkContext('说明', lines, 9000, undefined, 0)).toContain('我是占卜师')
    expect(talkContext('说明', lines, 9000, undefined, 2)).toBe('说明')
  })
})
