// 夜里当场公布的：恐惧之灵换了目标、哈迪寂亚选了哪三个人
import { expect, test } from 'vitest'
import { c, desk, mark, script } from './desk.test-helper'
import { onlyDeaths, saidTonight, tellsPick } from './ops'
import { eventPrompt } from './prompts'
import { saveOf } from './record'
import type { Event, Script } from './types'
import { viewOf } from './view'

const FEAR = '每个夜晚，你要选择一名玩家：如果你提名他且他被处决，他的阵营落败。当你首次选择或更换目标时，所有玩家都会得知你选择了新的玩家。'
const HADI = '每个夜晚*，你要选择三名玩家（所有玩家都会得知你选了谁）：他们分别秘密决定自己的生死，然后如果他们都存活则都死亡。'
const on: Script = { ...script, characters: [...script.characters, c('恐惧之灵', 'minion', 20, 20, FEAR), c('哈迪寂亚', 'demon', 0, 30, HADI)] }
const table = ['士兵', '恐惧之灵', '贞洁者', '圣徒', '哈迪寂亚', '猎手', '博学者', '士兵']
const heard = (g: Parameters<typeof viewOf>[0], seat: number) => viewOf(g, seat).mine.flatMap((e) => (e.k === 'heard' ? [e.text] : []))
const line = '哈迪寂亚选择了你，你选择活着吗？'
const inTurn = (e: Event) => (e.k === 'wake' && e.reply ? e.reply.seats.flatMap((s) => [{ do: 'say', text: `哈迪寂亚选择了 ${s + 1}号`, now: true }, { do: 'ask', seat: s + 1, ask: { options: ['生', '死'], line } }]) : [])
type D = ReturnType<typeof desk>
const night2 = async (d: D) => { await d.t.start(); await d.toDay(); await d.open(); await d.wait(60_000); await d.reply(1, { seats: [0] }) }
const last = (d: D) => d.g.rulings.findLast((r) => r.event.k === 'wake' && r.event.role === '哈迪寂亚')!

test('哪些能力选完当晚就要公布', () => {
  expect([FEAR, HADI, '每局游戏限一次，在夜晚时*，你可以选择两名玩家，所有玩家知道你的选择。'].every(tellsPick)).toBe(true)
  expect(['每个夜晚*，你要选择一名玩家：他死亡。', '黎明时公布死亡玩家后，所有玩家得知你昨晚选择了谁。', '所有玩家都知道魂火在场。'].some(tellsPick)).toBe(false)
})

test('恐惧之灵选了人，当晚每个人都收到；旁观的只在记录里看到，不说选了谁', async () => {
  const d = desk(table, (e) => (e.k === 'wake' && e.role === '恐惧之灵' && e.reply ? [{ do: 'say', text: '恐惧之灵选择了一名玩家', now: true }] : []), undefined, undefined, { on, quiet: true })
  await d.t.start()
  await d.reply(1, { seats: [3] })
  expect(d.g.phase).toBe('night')
  for (let i = 0; i < 8; i++) expect(heard(d.g, i)).toEqual(['恐惧之灵选择了一名玩家'])
  expect(heard(d.g, -1)).toEqual([])
  expect(viewOf(d.g, -1).log.at(-1)).toMatchObject({ k: 'say', now: true })
  expect(d.g.held).toEqual([])
  expect(d.g.rulings.at(-1)?.asked).toEqual([])
})

test('写漏了、留到天亮、说出了选的是谁，都会再问一遍', async () => {
  const d = desk(table, (e, _g, turn) => (e.k === 'wake' && e.role === '恐惧之灵' && e.reply
    ? turn === 1 ? [] : turn === 2 ? [{ do: 'say', text: '恐惧之灵选择了一名玩家' }] : turn === 3 ? [{ do: 'say', text: '恐惧之灵选择了 4号', now: true }] : [{ do: 'say', text: '恐惧之灵选择了一名玩家', now: true }]
    : []), undefined, undefined, { on, quiet: true })
  await d.t.start()
  await d.reply(1, { seats: [3] })
  const asked = d.g.rulings.findLast((r) => r.event.k === 'wake')!.asked.join('\n')
  expect(asked).toContain('没有用 say'); expect(asked).toContain('"now": true')
})

test('第二晚选同一个人不用公布，代码不追问', async () => {
  const d = desk(table, (e, g) => (e.k === 'wake' && e.role === '恐惧之灵' && e.reply && g.n === 1 ? [{ do: 'say', text: '恐惧之灵选择了一名玩家', now: true }] : []), undefined, undefined, { on })
  await d.t.start()
  await d.reply(1, { seats: [3] })
  await d.toDay(); await d.open(); await d.wait(60_000)
  expect([d.g.phase, d.g.n]).toEqual(['night', 2])
  await d.reply(1, { seats: [3] })
  expect(d.g.rulings.findLast((r) => r.event.k === 'wake' && r.event.role === '恐惧之灵')?.asked).toEqual([])
  expect(heard(d.g, 0)).toHaveLength(1)
})

test('哈迪寂亚：一个人选完生死，才公布、才问下一个；都选完才判，选了什么不公开', async () => {
  const judged: Event[] = []
  const d = desk(table, (e) => {
    if (e.k === 'answers') judged.push(e)
    return e.k === 'wake' && e.role === '哈迪寂亚' ? inTurn(e) : e.k === 'answers' ? e.items.filter((x) => x.reply.option === '死' && x.seat !== 3).map((x) => ({ do: 'die', seat: x.seat + 1 })) : []
  }, (g) => { g.seats[3].alive = false; g.seats[3].seen = false }, undefined, { on })
  await night2(d)
  // 选了自己也能公布，不算说出身份；死了的也问
  await d.reply(4, { seats: [2, 3, 4] })
  expect(last(d).asked).toEqual([])
  const asking = () => d.g.seats.flatMap((_, i) => (viewOf(d.g, i).ask ? [i] : []))
  expect([heard(d.g, 7), asking()]).toEqual([['哈迪寂亚选择了 3号'], [2]])
  expect(viewOf(d.g, 2).ask?.ask).toMatchObject({ options: ['生', '死'], line })
  await d.reply(2, { option: '死' })
  expect([heard(d.g, 7).at(-1), asking(), d.g.seats[2].alive]).toEqual(['哈迪寂亚选择了 4号', [3], true])
  // 存成 JSON 再读出来也接得上
  expect(JSON.parse(JSON.stringify(d.g.wait))).toEqual(d.g.wait)
  await d.reply(3, { option: '死' })
  expect([heard(d.g, 7).length, asking(), judged.length]).toEqual([3, [4], 0])
  await d.reply(4, { option: '生' })
  expect(judged).toMatchObject([{ k: 'answers', about: { k: 'wake', role: '哈迪寂亚' }, items: [{ seat: 2, reply: { option: '死' } }, { seat: 3 }, { seat: 4, reply: { option: '生' } }] }])
  expect(d.g.seats[2].alive).toBe(false)
  expect(JSON.stringify(viewOf(d.g, 7))).not.toContain('"死"')
  const log = JSON.stringify(saveOf(d.g, ''))
  for (const n of [3, 4, 5]) expect(log).toContain(`哈迪寂亚选择了 ${n}号`)
})

test('哈迪寂亚：房主跳过一个人，照样接着公布下一个', async () => {
  const d = desk(table, (e) => (e.k === 'wake' && e.role === '哈迪寂亚' ? inTurn(e) : []), undefined, undefined, { on })
  await night2(d)
  await d.reply(4, { seats: [2, 5, 6] })
  await d.go({ t: 'skip' })
  expect(heard(d.g, 0).at(-1)).toBe('哈迪寂亚选择了 6号')
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 5 }], next: [{ asks: [{ seat: 6 }] }], had: [{ seat: 2, reply: { skipped: true } }] })
})

test('哈迪寂亚：三个人一次说完的，要改成一个个来', async () => {
  const d = desk(table, (e, _g, turn) => (e.k === 'wake' && e.role === '哈迪寂亚' && e.reply ? turn === 1 ? [{ do: 'say', text: '哈迪寂亚选择了 3号、6号、11号', now: true }] : inTurn(e) : []), undefined, undefined, { on })
  await night2(d)
  await d.reply(4, { seats: [2, 5, 6] })
  expect(last(d).asked.join()).toContain('一个个公布')
  expect(heard(d.g, 0)).toEqual(['哈迪寂亚选择了 3号'])
})

test('醉酒中毒的不公布、不问人；能力没写大家会得知的，不能当晚公布', async () => {
  const ill = (say: boolean) => desk(table, (e) => (say && e.k === 'wake' && e.role === '哈迪寂亚' ? inTurn(e) : []), (g) => { g.seats[4].marks.push(mark({})) }, undefined, { on })
  const quiet = ill(false)
  await night2(quiet); await quiet.reply(4, { seats: [2, 5, 6] })
  expect([last(quiet).asked, heard(quiet.g, 0)]).toEqual([[], []])
  const loud = ill(true)
  await night2(loud); await loud.reply(4, { seats: [2, 5, 6] })
  expect(last(loud).asked.join()).toContain('没有效果，不要公布')
  const p = desk(['占卜师', '投毒者', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e) => (e.k === 'wake' && e.reply ? [{ do: 'say', text: '有人中毒了', now: true }] : []), undefined, undefined, { quiet: true })
  await p.t.start()
  await p.reply(1, { seats: [3] })
  expect(p.g.rulings.findLast((r) => r.event.k === 'wake')?.asked.join()).toContain('不要加 "now"')
})

test('今晚公布过的、程序会公布的死活，天亮不再说一遍；还没公布的写给 AI 看', async () => {
  const again = { do: 'say', text: '哈迪寂亚昨晚选择了 3号、6号、7号' }
  const d = desk(table, (e) => (e.k === 'wake' && e.role === '哈迪寂亚' ? inTurn(e)
    : e.k === 'answers' ? [again, { do: 'say', text: '哈迪寂亚选择了 3号', now: true }, { do: 'die', seat: 6 }, { do: 'say', text: '6号 死亡' }, { do: 'say', text: '今天不能提名' }, { do: 'say', text: '今天不能提名。' }] : []), undefined, undefined, { on })
  await night2(d)
  await d.reply(4, { seats: [2, 5, 6] })
  for (const i of [2, 5, 6]) await d.reply(i, { option: i === 5 ? '死' : '生' })
  expect(d.g.rulings.findLast((r) => r.event.k === 'answers')?.asked).toEqual([])
  expect(heard(d.g, 0)).toHaveLength(4 - 1)
  expect(d.g.phase).toBe('day')
  const day = viewOf(d.g, 0).log.filter((e) => e.at === 'D2')
  expect(day.flatMap((e) => (e.k === 'say' ? [e.text] : []))).toEqual(['今天不能提名'])
  expect(day).toContainEqual(expect.objectContaining({ k: 'dawn', dead: [5] }))
  expect([onlyDeaths('1号 复活', [], [0]), onlyDeaths('1号 复活', [0], []), onlyDeaths('1号、2号死亡。', [0, 1], []), onlyDeaths('1号 被石化', [0], [])]).toEqual([true, false, true, false])
  // 谁对谁不一样的，不是同一句
  Object.assign(d.g, { phase: 'night', held: [{ text: '2号 指着 5号' }, { text: '哈迪寂亚选择了 3号' }, { text: '哈迪寂亚选择了 6号' }] })
  expect(eventPrompt(d.g, { k: 'dawn' })).toContain('不要再写：\n- 2号 指着 5号')
  expect([saidTonight(d.g, '哈迪寂亚选择了 3号、8号'), saidTonight(d.g, '哈迪寂亚昨晚选择了 6号、3号')]).toEqual([false, true])
  expect([saidTonight(d.g, '5号 指着 2号'), saidTonight(d.g, '2号指着5号')]).toEqual([false, true])
})
