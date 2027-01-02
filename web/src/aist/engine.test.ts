import { expect, test } from 'vitest'
import { ACTS_A_DAY, GROUPS_EACH, LAST_GAP, MAIL_A_PHASE, NIGHT_LEAD, NIGHT_TAIL, NOMS_GAP, STORYTELLER, TALK_GAP, TALK_MORE, Table, nightLeast, tickAt, VOTE_LEAD, VOTE_STEP, VOTE_TAIL, withTalk, type AI } from './engine'
import { readOps } from './ops'
import { blankGame, dealGame, makePlans, starters } from './setup'
import { fakeAI, play, seeded, usualWakes } from './simulate'
import { c, desk, mark, plans, script, table8 } from './desk.test-helper'
import { active, guessPlan, readyNeed, rightsOf, rowsLeft, standing, cannotRoles } from './table'
import { noReply, type Event, type Game, type Mark } from './types'
import type { Character } from '../game/types'
import { saveOf } from './record'
import { cannotOpen, lacking } from './unable'
import { publicState } from './public'
import { inboxOf, inputOf, roomInfo } from './ui/room'
import { atText, setupLines } from './ui/words'
import { openLog, viewOf } from './view'

/** 恶魔选谁谁死，其他什么也不做 */
/** 互认照草稿发 */
const meets = (e: Event) => (e.k === 'info' ? e.draft.map((x) => ({ do: 'tell', seat: x.seat + 1, text: x.text })) : kills(e))
const kills = (e: Event) => (e.k === 'wake' && e.role === '小恶魔' ? e.reply!.seats.map((s) => ({ do: 'die', seat: s + 1 })) : e.k === 'execute' ? [{ do: 'execute', seat: e.seat + 1 }] : [])

test('夜里按顺序一个个叫，前一个答完才问下一个', async () => {
  const d = desk(table8)
  await d.t.start()
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 1, role: '投毒者' }] })
  // 没轮到的人答不了
  expect(await d.reply(0, { seats: [1, 2] })).toBe('who')
  expect(await d.reply(1, { seats: [0, 2] })).toBe('count')
  await d.reply(1, { seats: [0] })
  // 厨师、共情者只得知信息，不用问；占卜师要选两个人
  expect(d.g.wait).toMatchObject({ asks: [{ seat: 0, role: '占卜师' }] })
  expect(d.asked.map((e) => (e.k === 'wake' ? e.role : e.k))).toEqual(['投毒者', 'learn'])
  await d.reply(0, { seats: [1, 2] })
  expect(d.g).toMatchObject({ phase: 'day', n: 1, wait: { t: 'talk' } })
})

test('被恶魔杀了的不再叫醒，死后有能力的照样叫', async () => {
  const d = desk(table8, kills)
  await d.t.start(); await d.toDay()
  await d.open(); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [6] })
  await d.reply(4, { seats: [0] })
  // 占卜师死了：后面只剩共情者（不用问），直接天亮
  expect(d.g).toMatchObject({ phase: 'day', n: 2 })
  expect(d.g.log.findLast((e) => e.k === 'dawn')).toMatchObject({ dead: [0] })
  await d.open(); await d.wait(NOMS_GAP)
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [6] }); await d.reply(4, { seats: [5] })
  // 守鸦人死在夜里，照样叫他
  expect(d.g.log.at(-1)).toMatchObject({ k: 'op', op: { do: 'die', seat: 5 } })
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 5, role: '守鸦人' }] })
  await d.reply(5, { seats: [4] })
  expect(d.asked.slice(-2)).toMatchObject([{ k: 'wake', role: '守鸦人' }, { k: 'wake', role: '共情者' }])
  // 活着的时候一次也没叫过他
  expect(d.asked.filter((e) => e.k === 'wake' && e.role === '守鸦人')).toHaveLength(1)
})

test('夜里死的人天亮才公布，别人看到的只有“夜里”', async () => {
  const d = desk(table8, kills)
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [6] })
  expect(viewOf(d.g, 4).ask).toBeTruthy()
  for (const i of [0, 1, 2, 3, 5, 6, 7, -1]) expect(viewOf(d.g, i)).toMatchObject({ stage: 'night' })
  for (const i of [0, 1, 2, 3, 5, 6, 7, -1]) expect(viewOf(d.g, i).ask).toBeUndefined()
  // 两个人死了一个：守鸦人被叫醒时，大家还看不到有人死了
  const e = desk(table8, kills)
  await e.t.start(); await e.toDay(); await e.open(); await e.wait(NOMS_GAP)
  await e.reply(1, { seats: [3] }); await e.reply(3, { seats: [6] }); await e.reply(4, { seats: [5] })
  expect(e.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 5 }] })
  expect(e.g.seats[5].alive).toBe(false)
  expect(viewOf(e.g, 0).seats[5].alive).toBe(true)
  await e.reply(5, { seats: [4] }); await e.reply(0, { seats: [1, 2] })
  expect(viewOf(e.g, 0).seats[5].alive).toBe(false)
})

test('玩家看到的东西里没有别人的角色、标记和判定理由', async () => {
  const d = desk(table8, (e) => (e.k === 'wake' && e.role === '投毒者' ? [{ do: 'mark', seat: 1, mark: '中毒', kind: 'impair', until: 'dusk' }] : e.k === 'wake' && e.role === '厨师' ? [{ do: 'tell', seat: 3, text: '1', info: true, fake: false }] : []))
  await d.t.start(); await d.toDay()
  for (let i = -1; i < 8; i++) {
    const v = viewOf(d.g, i), text = JSON.stringify(v)
    // 投毒者自己的能力原文里有“中毒”
    if (i !== 1) expect(text).not.toContain('中毒')
    expect(text).not.toMatch(/"why"|"marks"|"fake"|"rulings"/)
    for (const role of table8) if (role !== table8[i]) expect(text).not.toContain(role)
    expect(v.mine.some((x) => x.k === 'told' && x.text === '1')).toBe(i === 2)
  }
})

test('全体玩家过半同意才开始提名，15 秒没有人提名就入夜', async () => {
  const d = desk(table8)
  await d.t.start(); await d.toDay()
  expect(readyNeed(d.g)).toBe(5)
  for (let i = 0; i < 4; i++) await d.go({ t: 'ready', seat: i, on: true })
  expect(await d.go({ t: 'nominate', from: 0, to: 1 })).toBe('late')
  await d.go({ t: 'ready', seat: 3, on: false }); await d.go({ t: 'ready', seat: 4, on: true })
  expect(d.g.wait).toMatchObject({ t: 'talk', ready: [0, 1, 2, 4] })
  await d.go({ t: 'ready', seat: 5, on: true })
  expect(d.g.wait?.t).toBe('noms')
  expect(tickAt(d.g)).toBe(1000 + NOMS_GAP)
  await d.wait(NOMS_GAP - 1)
  expect(d.g.phase).toBe('day')
  await d.wait(1)
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  expect(d.g.log.some((e) => e.k === 'executed' && e.seat === null)).toBe(true)
})

test('投票：指着谁时他还能举、能放，指针离开才锁定', async () => {
  const d = desk(table8, kills)
  await d.t.start(); await d.toDay(); await d.open()
  // 提名自己：说完一次就开始投票，从下一位问起，自己最后
  await d.go({ t: 'nominate', from: 0, to: 0 }); await d.go({ t: 'spoken', seat: 0 })
  expect(d.g.wait).toMatchObject({ t: 'vote', from: 0, to: 0, locked: 0 })
  await d.go({ t: 'hand', seat: 2, up: true }); await d.go({ t: 'hand', seat: 3, up: true })
  // 指着 2号：他这时才举手也算，到离开前都能改。3号还没到，这时放下，不算
  await d.wait(VOTE_LEAD)
  expect(d.g.wait).toMatchObject({ locked: 0 })
  expect(tickAt(d.g)).toBe(1000 + VOTE_LEAD + VOTE_STEP)
  expect(await d.go({ t: 'hand', seat: 1, up: true })).toBeNull()
  expect(await d.go({ t: 'hand', seat: 1, up: false })).toBeNull()
  await d.wait(VOTE_STEP - 1)
  expect(await d.go({ t: 'hand', seat: 1, up: true })).toBeNull()
  expect(await d.go({ t: 'hand', seat: 2, up: false })).toBeNull()
  // 离开了就锁定，路上慢了半秒以内的还算
  await d.wait(VOTE_STEP + 1)
  expect(d.g.wait).toMatchObject({ locked: 2 })
  expect(await d.go({ t: 'hand', seat: 1, up: false })).toBe('late')
  await d.wait(501)
  expect(await d.go({ t: 'hand', seat: 2, up: true })).toBe('late')
  await d.wait(VOTE_STEP * 5)
  expect(await d.go({ t: 'hand', seat: 0, up: true })).toBeNull()
  await d.wait(VOTE_STEP)
  // 最后一个人也锁定了，停一下才公布
  expect(await d.go({ t: 'hand', seat: 0, up: false })).toBe('late')
  expect(d.g.wait).toMatchObject({ t: 'vote', locked: 8 })
  await d.wait(VOTE_TAIL)
  expect(d.g.log.findLast((e) => e.k === 'vote')).toMatchObject({ voters: [1, 3, 0], count: 3, ghosts: [] })
})

test('报丧女妖这类死后还能提名、投票的：不用死人票，一天提名两次，一次投两票', async () => {
  const rights = (p: Partial<Mark> = {}) => mark({ text: '报丧', kind: 'rights', by: 7, role: '共情者', noms: 2, votes: 2, ...p })
  const d = desk(table8, kills, (g) => { for (const i of [6, 7]) g.seats[i].alive = g.seats[i].seen = g.seats[i].ghost = false; g.seats[7].marks = [rights()] })
  await d.t.start(); await d.toDay(); await d.open()
  expect(viewOf(d.g, 7).rights).toEqual({ noms: 2, votes: 2, free: true })
  // 死人票用掉了又没有标记的，不能提名也不能投票
  expect(viewOf(d.g, 6).rights).toEqual({ noms: 0, votes: 0, free: false })
  expect(await d.go({ t: 'nominate', from: 6, to: 1 })).toBe('dead')
  await d.vote(7, 1, [7, 3])
  expect(d.g.log.findLast((e) => e.k === 'vote')).toMatchObject({ voters: [3, 7], count: 3, ghosts: [] })
  await d.go({ t: 'nominate', from: 7, to: 2 }); await d.go({ t: 'spoken', seat: 7 }); await d.go({ t: 'spoken', seat: 2 })
  // 也可以只投一票
  await d.go({ t: 'hand', seat: 7, up: true, votes: 1 }); expect(await d.go({ t: 'hand', seat: 6, up: true })).toBe('dead')
  await d.wait(VOTE_LEAD + VOTE_STEP * 8 + VOTE_TAIL)
  expect(d.g.log.findLast((e) => e.k === 'vote')).toMatchObject({ voters: [7], count: 1 })
  expect(await d.go({ t: 'nominate', from: 7, to: 3 })).toBe('again')
  // AI 写的动作里带得出次数，没写次数的会被追问
  const read = (x: object) => readOps({ ops: [{ do: 'mark', seat: 8, mark: '报丧', kind: 'rights', ...x }] }, d.g, 7, '共情者')
  expect(read({ noms: 2, votes: 2 }).ops).toEqual([{ do: 'mark', seat: 7, mark: rights() }])
  expect(read({}).bad).toHaveLength(1)
  // 他中毒了，或者换了角色，标记就不算
  d.g.seats[7].marks = [rights(), mark({})]
  expect(rightsOf(d.g, 7)).toEqual({ noms: 0, votes: 0, free: false })
  d.g.seats[7].marks = [rights({ role: '士兵' })]
  expect(rightsOf(d.g, 7).votes).toBe(0)
})

test('提名和投票结果写进房间信息，旁观页的小镇用；夜里没有', async () => {
  const d = desk(table8, kills), pub = () => publicState(viewOf(d.g, -1))
  await d.t.start()
  expect(pub().block).toBeUndefined()
  await d.toDay()
  expect(pub()).toMatchObject({ block: null }); expect(pub().trial).toBeUndefined()
  await d.open()
  await d.go({ t: 'nominate', from: 0, to: 2 })
  expect(pub().trial).toEqual({ from: 0, to: 2 })
  await d.go({ t: 'spoken', seat: 0 }); await d.go({ t: 'spoken', seat: 2 })
  expect(pub().trial).toEqual({ from: 0, to: 2 })
  for (const seat of [0, 1, 3, 5]) await d.go({ t: 'hand', seat, up: true })
  await d.wait(VOTE_LEAD + VOTE_STEP * 9 + VOTE_TAIL)
  expect(pub()).toMatchObject({ block: 2, trial: { from: 0, to: 2, votes: [3, 5, 0, 1], count: 4, need: 4, result: 'up' } })
  await d.vote(1, 3, [0, 1])
  expect(pub()).toMatchObject({ block: 2, trial: { to: 3, count: 2, result: 'low' } })
  await d.vote(3, 4, [0, 1, 3, 5])
  expect(pub()).toMatchObject({ block: null, trial: { to: 4, count: 4, result: 'tie' } })
  await d.wait(NOMS_GAP)
  expect(d.g.phase).toBe('night')
  expect(pub().trial).toBeUndefined(); expect(pub().block).toBeUndefined()
})

test('投票：从被提名的人下一个开始，过了的改不了；死人票只有一张', async () => {
  const d = desk(table8, kills, (g) => { g.seats[7].alive = g.seats[7].seen = false })
  await d.t.start(); await d.toDay(); await d.open()
  await d.go({ t: 'nominate', from: 0, to: 2 })
  expect(await d.go({ t: 'nominate', from: 1, to: 3 })).toBe('late')
  await d.go({ t: 'spoken', seat: 0 })
  expect(d.g.wait?.t).toBe('speech')
  await d.go({ t: 'spoken', seat: 2 })
  for (const i of [3, 4, 7, 0]) expect(await d.go({ t: 'hand', seat: i, up: true })).toBeNull()
  await d.wait(VOTE_LEAD + VOTE_STEP + 500)
  // 3号（4号座位）、4 已经过了
  expect(await d.go({ t: 'hand', seat: 3, up: false })).toBe('late')
  expect(await d.go({ t: 'hand', seat: 0, up: false })).toBeNull()
  await d.wait(VOTE_STEP * 7 + VOTE_TAIL)
  expect(d.g.log.findLast((e) => e.k === 'vote')).toMatchObject({ to: 2, count: 3, need: 4, voters: [3, 4, 7] })
  expect(d.g.day.block).toBeNull()
  expect(d.g.seats[7].ghost).toBe(false)
  // 同一个人一天只能提名一次、被提名一次，死了的不能提名
  expect(await d.go({ t: 'nominate', from: 0, to: 3 })).toBe('again')
  expect(await d.go({ t: 'nominate', from: 1, to: 2 })).toBe('again')
  expect(await d.go({ t: 'nominate', from: 7, to: 3 })).toBe('dead')
  await d.go({ t: 'nominate', from: 1, to: 3 }); await d.go({ t: 'spoken', seat: 1 }); await d.go({ t: 'spoken', seat: 3 })
  expect(await d.go({ t: 'hand', seat: 7, up: true })).toBe('dead')
})

test('平票都不处决，票数更高的处决', async () => {
  const d = desk(table8, kills)
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, 2, [0, 1, 2, 3])
  expect(d.g.day.block).toMatchObject({ seat: 2, votes: 4 })
  await d.vote(1, 3, [0, 1, 2, 3])
  expect(d.g.day.block).toBeNull()
  // 平票以后要比平的那个票数更高
  await d.vote(2, 6, [0, 1, 2, 3])
  expect(d.g.day.block).toBeNull()
  await d.vote(3, 7, [0, 1, 2, 3, 4])
  await d.wait(NOMS_GAP)
  expect(d.g.seats[7].alive).toBe(false)
  expect(d.g.log.findLast((e) => e.k === 'executed')).toMatchObject({ seat: 7 })
  expect(d.g.phase).toBe('night')
})

test('处决恶魔善良获胜，只剩两个人邪恶获胜', async () => {
  const d = desk(table8, kills)
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, 4, [0, 1, 2, 3, 5]); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'over', over: { side: 'good', seats: [0, 2, 3, 5, 6, 7] } })
  expect(await d.go({ t: 'ready', seat: 0, on: true })).toBe('late')
  const e = desk(table8, kills, (g) => { for (const i of [0, 2, 3, 5, 6]) g.seats[i].alive = g.seats[i].seen = false; g.n = 2 })
  await e.t.start(); await e.toDay(); await e.open()
  await e.vote(1, 7, [1, 4]); await e.wait(NOMS_GAP)
  expect(e.g.over).toMatchObject({ side: 'evil', seats: [1, 4] })
})

test('处决了但没有死（弄臣）：照样算今天处决过，大家看得到他没有死', async () => {
  const d = desk(table8, (e) => (e.k === 'execute' ? [{ do: 'execute', seat: e.seat + 1, dies: false }] : []), (g) => { g.plans = g.plans.map((p) => (p.role === '士兵' ? { ...p, on: ['execute'] } : p)) })
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, 6, [0, 1, 2, 3]); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  expect(d.g.seats[6].alive).toBe(true)
  expect(viewOf(d.g, 0).log.findLast((e) => e.k === 'executed')).toMatchObject({ seat: 6, lived: true })
})

test('提名的那一刻触发处决（贞洁者）：不用投票，当天结束', async () => {
  const cards = ['贞洁者', '投毒者', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者']
  const d = desk(cards, (e) => (e.k === 'nominate' ? [{ do: 'execute', seat: e.from + 1 }] : []))
  await d.t.start(); await d.toDay(); await d.open()
  await d.go({ t: 'nominate', from: 2, to: 0 })
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  expect(d.g.seats[2].alive).toBe(false)
  expect(d.g.log.some((e) => e.k === 'vote')).toBe(false)
  expect(d.g.log.findLast((e) => e.k === 'executed')).toMatchObject({ seat: 2 })
})

test('白天公开发动、私下来问：谁都能来，一个角色一天一次', async () => {
  const d = desk(table8, (e) => (e.k === 'act' ? [{ do: 'say', text: `${e.seat + 1}号选择了${e.reply.seats[0] + 1}号，没有事情发生` }] : e.k === 'consult' ? [{ do: 'tell', seat: e.seat + 1, text: '两条信息' }] : []))
  await d.t.start(); await d.toDay()
  const r = { ...noReply, seats: [4] }
  // 小恶魔假装猎手，和真的一样宣布
  expect(await d.go({ t: 'act', seat: 4, role: '猎手', reply: r })).toBeNull()
  expect(viewOf(d.g, 0).log.at(-1)).toMatchObject({ k: 'say', text: '5号选择了5号，没有事情发生' })
  expect(d.g.wait?.t).toBe('talk')
  expect(await d.go({ t: 'act', seat: 4, role: '猎手', reply: r })).toBe('used')
  expect(await d.go({ t: 'act', seat: 4, role: '厨师', reply: r })).toBe('who')
  expect(await d.go({ t: 'consult', seat: 3, role: '博学者', reply: noReply })).toBeNull()
  expect(viewOf(d.g, 3).mine.at(-1)).toMatchObject({ k: 'told', text: '两条信息' })
  expect(JSON.stringify(viewOf(d.g, 0))).not.toContain('两条信息')
  expect(ACTS_A_DAY).toBe(3)
})

test('有人被提名、正在发言时也能公开发动（哥布林），判完接着发言；投票时不行', async () => {
  const d = desk(table8, (e) => (e.k === 'act' ? [{ do: 'say', text: `${e.seat + 1}号 声称了` }] : []))
  await d.t.start(); await d.toDay()
  for (let s = 0; s < 8; s++) await d.go({ t: 'ready', seat: s, on: true })
  const r = { ...noReply, seats: [4] }
  expect(await d.go({ t: 'act', seat: 5, role: '猎手', reply: r })).toBeNull()
  expect(d.g.wait?.t).toBe('noms')
  await d.go({ t: 'nominate', from: 0, to: 2 })
  await d.go({ t: 'spoken', seat: 0 })
  expect(await d.go({ t: 'act', seat: 2, role: '猎手', reply: r })).toBeNull()
  expect(d.sent.at(-1)!.join('')).toContain('1号 提名了 3号，两人正在发言')
  expect(viewOf(d.g, 0).log.at(-1)).toMatchObject({ k: 'say', text: '3号 声称了' })
  expect(d.g.wait).toMatchObject({ t: 'speech', from: 0, to: 2, spoken: [0] })
  await d.go({ t: 'spoken', seat: 2 })
  expect(d.g.wait?.t).toBe('vote')
  expect(await d.go({ t: 'act', seat: 6, role: '猎手', reply: r })).toBe('late')
})

test('白天追问完，回到刚才的讨论', async () => {
  const d = desk(table8, (e) => (e.k === 'act' ? [{ do: 'ask', seat: 4, ask: { seats: 1, line: '选一个人' } }] : e.k === 'answers' ? [{ do: 'say', text: '好' }] : []))
  await d.t.start(); await d.toDay()
  await d.go({ t: 'ready', seat: 0, on: true })
  await d.go({ t: 'act', seat: 1, role: '猎手', reply: { ...noReply, seats: [4] } })
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 3 }] })
  await d.reply(3, { seats: [0] })
  expect(d.asked.at(-1)).toMatchObject({ k: 'answers', about: { k: 'act' }, items: [{ seat: 3, line: '选一个人' }] })
  expect(d.g.wait).toMatchObject({ t: 'talk', ready: [0] })
})

test('写了一段话的，AI 先复述，确认了才执行', async () => {
  const d = desk(table8, () => [], (g) => { g.plans = g.plans.map((p) => (p.role === '投毒者' ? { ...p, first: { count: 0, roles: 0, withNote: true, canSkip: true, fewer: false, oneEach: false, notSelf: false, aliveOnly: false, deadOnly: false, roleTeams: undefined } } : p)) })
  await d.t.start()
  expect(await d.reply(1, {})).toBe('text')
  await d.reply(1, { text: '毒 1号' })
  expect(d.g.wait).toMatchObject({ t: 'confirm', seat: 1, understood: '你选了他' })
  expect(viewOf(d.g, 1).ask?.understood).toBe('你选了他')
  await d.go({ t: 'confirm', seat: 1, ok: false })
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 1 }] })
  await d.reply(1, { text: '毒 3号' }); await d.go({ t: 'confirm', seat: 1, ok: true })
  expect(d.asked.find((e) => e.k === 'wake' && e.role === '投毒者')).toMatchObject({ reply: { text: '毒 3号' } })
})

test('说不通的先问一次：没中毒却给假信息、有保护还死；第二次还坚持就照办', async () => {
  const d = desk(table8, (e, _g, turn) => (e.k === 'wake' && e.role === '厨师' ? [{ do: 'tell', seat: 3, text: turn === 1 ? '3' : '1', info: true, fake: turn === 1 }] : []))
  await d.t.start(); await d.reply(1, { seats: [0] })
  expect(d.g.rulings.find((r) => r.event.k === 'learn')).toMatchObject({ asked: [expect.stringContaining('没有醉酒中毒')], ops: [{ do: 'tell', text: '1', fake: false }] })
  const e = desk(table8, kills, (g) => { g.seats[0].marks.push(mark({ text: '受保护', kind: 'protect', by: 3, role: '僧侣' })); g.n = 2 })
  await e.t.start(); await e.toDay(); await e.open(); await e.wait(NOMS_GAP)
  await e.reply(1, { seats: [7] }); await e.reply(3, { seats: [6] }); await e.reply(4, { seats: [0] })
  expect(e.g.rulings.findLast((r) => r.event.k === 'wake' && r.event.role === '小恶魔')?.asked).toEqual([expect.stringContaining('受保护')])
  expect(e.g.seats[0].alive).toBe(false)
})

test('AI 没有回应：恶魔照样杀人，别的能力当没有发生，局还能往下走', async () => {
  const g = blankGame(script, plans, table8)
  let now = 0
  const t = new Table(g, async () => { throw new Error('timeout') }, { time: () => now })
  await t.start()
  await t.input({ t: 'reply', seat: 1, reply: { ...noReply, seats: [0] } })
  await t.input({ t: 'reply', seat: 0, reply: { ...noReply, seats: [1, 2] } })
  now = tickAt(g)!; await t.input({ t: 'tick' })
  now += LAST_GAP; await t.input({ t: 'tick' })
  expect(g.phase).toBe('day')
  expect(viewOf(g, 0).mine.at(-1)).toMatchObject({ k: 'failed' })
  // 互认照一般规则发
  expect(viewOf(g, 1).mine[0]).toMatchObject({ k: 'told', text: '恶魔是 5号' })
  for (let i = 0; i < 5; i++) await t.input({ t: 'ready', seat: i, on: true })
  now += NOMS_GAP; await t.input({ t: 'tick' })
  now += NIGHT_LEAD; await t.input({ t: 'tick' })
  await t.input({ t: 'reply', seat: 1, reply: { ...noReply, seats: [0] } })
  await t.input({ t: 'reply', seat: 3, reply: { ...noReply, seats: [0] } })
  await t.input({ t: 'reply', seat: 4, reply: { ...noReply, seats: [0] } })
  expect(g.seats[0].alive).toBe(false)
})

test('放毒的人死了，毒就没有了；醉了的人放的也不算', () => {
  const g = blankGame(script, plans, table8)
  g.seats[0].marks.push(mark({ by: 1, role: '投毒者' }))
  g.seats[0].card = '占卜师'
  expect(viewOf(g, 0).card).toBe('占卜师')
  g.seats[2].marks.push(mark({ by: 0, role: '占卜师' }))
  // 1号（投毒者）毒了 0号，0号放的就不算；投毒者一死，0号放的又算了
  expect([0, 2].map((i) => g.seats[i].marks.filter((m) => active(g, m)).length)).toEqual([1, 0])
  g.seats[1].alive = false
  expect([0, 2].map((i) => g.seats[i].marks.filter((m) => active(g, m)).length)).toEqual([0, 1])
  // 互相毒：不会没完没了
  g.seats[1].alive = true
  g.seats[1].marks.push(mark({ by: 0, role: '占卜师' }))
  expect(() => active(g, g.seats[0].marks[0])).not.toThrow()
})

test('夜里换了角色：换到别人身上的角色今晚不再叫，顺序过了的也不叫', () => {
  const g = blankGame(script, plans, table8)
  g.n = 2
  g.woken = ['1|投毒者', '3|僧侣', '4|小恶魔']; g.cursor = [24, 4]
  // 恶魔换到 7号身上：7号今晚不再当恶魔叫一次
  Object.assign(g.seats[7], { role: '小恶魔', card: '小恶魔' }); Object.assign(g.seats[4], { role: '共情者', card: '共情者' })
  expect(rowsLeft(g)[0]).toMatchObject({ seat: 4, role: '共情者' })
  Object.assign(g.seats[4], { role: '投毒者', card: '投毒者' })
  expect(rowsLeft(g)[0]).toMatchObject({ seat: 0, role: '占卜师' })
})

test('酒鬼照手里的牌叫，给他真信息会被问一次', async () => {
  const d = desk(table8, (e, _g, turn) => (e.k === 'wake' && e.role === '厨师' ? [{ do: 'tell', seat: 3, text: '1', info: true, fake: turn > 1 }] : []), (g) => { g.seats[2].role = '酒鬼' })
  await d.t.start(); await d.reply(1, { seats: [0] })
  const r = d.g.rulings.find((x) => x.event.k === 'learn')
  expect(r?.asked[0]).toContain('其实是酒鬼')
  expect(viewOf(d.g, 2).card).toBe('厨师')
})

test('小怪宝：爪牙一起投票，互相看得到、能改，不一样的等一会按多数，夜里没选好不算恶魔死了', async () => {
  const cards = ['占卜师', '投毒者', '厨师', '僧侣', '洗脑师', '守鸦人', '士兵', '共情者']
  const d = desk(cards, (e) => {
    if (e.k === 'execute') return [{ do: 'execute', seat: e.seat + 1 }]
    if (e.k === 'wake' && e.seat < 0) return [{ do: 'ballot', seats: [2, 5], ask: { seats: 1, line: '由谁照看小怪宝' } }]
    return e.k === 'answers' ? [{ do: 'mark', seat: e.items[0].reply.seats[0] + 1, mark: '照看小怪宝', kind: 'demon', until: 'dusk', by: 0 }] : []
  }, (g) => { g.extras = ['小怪宝'] })
  await d.t.start()
  expect(standing(d.g)).toBeNull()
  expect(d.g.groups).toEqual([])
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 1 }, { seat: 4 }] })
  await d.reply(4, { seats: [4] })
  expect(d.g.wait).toMatchObject({ t: 'answer' })
  expect(viewOf(d.g, 1).ask?.votes).toEqual([{ seat: 1 }, { seat: 4, picks: [4], roles: [] }])
  expect(viewOf(d.g, 0).ask).toBeUndefined()
  // 都投了但不一样：留时间改，改成一样的马上结束
  await d.reply(1, { seats: [1] })
  expect(d.g.wait).toMatchObject({ t: 'answer' })
  expect(tickAt(d.g)).toBeGreaterThan(0)
  await d.reply(4, { seats: [1] })
  expect(d.sent.at(-1)![0]).toContain('投票结果：2号（2 票，共 2 票）')
  expect(d.g.seats[1].marks[0]).toMatchObject({ kind: 'demon' })
  await d.toDay(); await d.open()
  await d.vote(0, 1, [0, 2, 3, 5, 6]); await d.wait(NOMS_GAP)
  expect(d.g.over?.side).toBe('good')
})

test('炸弹人被处决：炸到剩三人，所有人限时投票，票最多的死；平票没有人死，直接入夜', async () => {
  const cards = ['占卜师', '炸弹人', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者']
  const play = async () => {
    const d = desk(cards, (e, g) => {
      if (e.k === 'execute') return [{ do: 'execute', seat: 2 }, ...[1, 4, 6, 7].map((seat) => ({ do: 'die', seat })), { do: 'say', text: '炸弹人爆炸' }, { do: 'ballot', seats: g.seats.map((_, i) => i + 1), secs: 30, ask: { seats: 1, only: 'alive', line: '选择一名玩家' } }]
      if (e.k !== 'answers') return []
      const votes = new Map<number, number>()
      for (const x of e.items) for (const s of x.reply.seats) votes.set(s, (votes.get(s) ?? 0) + 1)
      const most = Math.max(0, ...votes.values()), top = [...votes].filter(([, n]) => n === most)
      return top.length === 1 ? [{ do: 'die', seat: top[0][0] + 1 }] : []
    })
    await d.t.start(); await d.toDay(); await d.open()
    await d.vote(0, 1, [0, 2, 3, 5, 6]); await d.wait(NOMS_GAP)
    expect(d.g.wait).toMatchObject({ t: 'answer', asks: { length: 8 } })
    expect(d.g.seats.filter((s) => s.alive)).toHaveLength(3)
    return d
  }
  const d = await play()
  expect(viewOf(d.g, 0).ask?.until).toBe(tickAt(d.g))
  // 死了的也能选，只能选活着的
  expect(await d.go({ t: 'reply', seat: 0, reply: { ...noReply, seats: [3] } })).not.toBeNull()
  await d.reply(0, { seats: [4] }); await d.reply(1, { seats: [4] }); await d.reply(2, { seats: [7] })
  expect(d.g.wait).toMatchObject({ t: 'answer' })
  await d.wait(30_000)
  expect(d.sent.some((x) => x[0].includes('5号 票数最多（2 票，共 3 票）'))).toBe(true)
  expect(d.g.over?.side).toBe('good')
  const e = await play()
  await e.reply(0, { seats: [4] }); await e.reply(1, { seats: [7] })
  await e.wait(30_000)
  expect(e.sent.some((x) => x[0].includes('5号、8号平票') && x[0].includes('没有人票数最多'))).toBe(true)
  expect(e.g).toMatchObject({ phase: 'night', over: null })
  expect(e.g.seats.filter((s) => s.alive)).toHaveLength(3)
})

test('说书人从不拉群：互认以后没有，AI 想拉也拉不了；邪恶玩家夜里自己拉，别人看不到', async () => {
  const d = desk(table8, (e) => (e.k === 'info' ? e.draft.map((x) => ({ do: 'tell', seat: x.seat + 1, text: x.text })) : []))
  await d.t.start()
  expect(d.g).toMatchObject({ phase: 'night', groups: [] })
  expect(readOps({ why: '', ops: [{ do: 'group', seats: [2, 5], name: '' }] }, d.g, -1, '').bad).toHaveLength(1)
  expect(await d.go({ t: 'group', seat: 4, name: '', seats: [1] })).toBeNull()
  // 所有群 AI 都看得到，写明群里有谁
  expect(await d.go({ t: 'group', seat: 0, name: '', seats: [2] })).toBeNull()
  expect(await d.go({ t: 'chat', seat: 0, group: '2', text: '我是占卜师' })).toBeNull()
  expect(await d.go({ t: 'chat', seat: 4, group: '1', text: '我跳猎手' })).toBeNull()
  expect(await d.go({ t: 'chat', seat: 0, group: '1', text: '让我看看' })).toBe('who')
  const said = d.t.game.groups.find((x) => x.id === '1')!.messages[0]
  expect(await d.go({ t: 'react', seat: 0, group: '1', to: said.id, emoji: '👀' })).toBe('who')
  expect(await d.go({ t: 'react', seat: 4, group: '1', to: said.id, emoji: '👍' })).toBeNull()
  expect(said.reacts).toEqual([{ by: '4', emoji: '👍' }])
  expect(viewOf(d.g, 1).groups).toMatchObject([{ id: '1', messages: [{ from: 4, text: '我跳猎手' }] }])
  expect(viewOf(d.g, 0).groups).toMatchObject([{ id: '2' }])
  await d.reply(1, { seats: [0] })
  expect(d.sent.at(-1)![0]).toContain('5号：我跳猎手')
  expect(d.sent.at(-1)![0]).toContain('1号：我是占卜师')
  expect(d.sent.at(-1)![0]).toMatch(/1号 善良、3号 善良/)
  // 说书人自己说的那句不用给 AI 看
  expect(d.sent.at(-1)![0]).not.toContain('可在此商量')
})

test('随时能私信说书人：夜里等别人选时也能回，只有自己看得到', async () => {
  const d = desk(table8, () => [], undefined, () => '{"reply":"这个不能告诉你","mistake":""}')
  await d.t.start()
  expect(d.g.wait?.t).toBe('answer')
  expect(await d.go({ t: 'dm', seat: 6, text: '2号是不是恶魔' })).toBeNull()
  await d.settle()
  expect(d.dms[0]).toContain('2号是不是恶魔')
  expect(viewOf(d.g, 6).mail.map((m) => [m.from, m.text])).toEqual([['me', '2号是不是恶魔'], ['st', '这个不能告诉你']])
  expect(JSON.stringify(viewOf(d.g, 5))).not.toContain('2号是不是恶魔')
  expect(d.g.fixes).toEqual([])
  expect(await d.go({ t: 'dm', seat: 6, text: ' ' })).toBe('who')
  for (let i = 1; i < MAIL_A_PHASE; i++) expect(await d.go({ t: 'dm', seat: 6, text: `${i}` })).toBeNull()
  expect(await d.go({ t: 'dm', seat: 6, text: '再来' })).toBe('many')
})

/** 私信里让说书人做事：第几次问 AI 就回第几个 */
const dmDesk = (replies: object[], ...more: [Parameters<typeof desk>[1]?, Parameters<typeof desk>[2]?, unknown?, Parameters<typeof desk>[4]?]) => {
  let n = 0
  return desk(table8, more[0], more[1], () => JSON.stringify({ reply: '已收到', mistake: '', do: [], ...replies[Math.min(n++, replies.length - 1)] }), more[3])
}

test('私信里发动能力：会当众宣布的先问一声，点了确认才算；私下来问的直接做', async () => {
  const d = dmDesk([{ reply: '你要公开发动猎手，选择 5号。', do: [{ do: 'ability', role: '猎手', seats: [5] }] }, { do: [{ do: 'ability', role: '博学者' }] }],
    (e) => (e.k === 'act' ? [{ do: 'say', text: '没有事情发生' }] : e.k === 'consult' ? [{ do: 'tell', seat: e.seat + 1, text: '两条信息', info: true, fake: false }] : []))
  await d.t.start(); await d.toDay()
  await d.go({ t: 'dm', seat: 3, text: '我是猎手，我要射 5号' }); await d.settle()
  const offer = viewOf(d.g, 3).mail.at(-1)!.offer!
  expect(offer).toMatchObject({ deed: { t: 'act', role: '猎手', reply: { seats: [4] } } })
  expect(d.asked.some((e) => e.k === 'act')).toBe(false)
  // 别人看不到，也替他点不了
  expect(JSON.stringify(viewOf(d.g, 2))).not.toContain('猎手，选择')
  expect(await d.go({ t: 'deal', seat: 2, id: offer.id, ok: true })).toBe('late')
  expect(await d.go({ t: 'deal', seat: 3, id: offer.id, ok: true })).toBeNull()
  expect(d.asked.filter((e) => e.k === 'act')).toMatchObject([{ seat: 3, role: '猎手', reply: { seats: [4] } }])
  expect(await d.go({ t: 'deal', seat: 3, id: offer.id, ok: true })).toBe('late')
  await d.go({ t: 'dm', seat: 6, text: '我是博学者，来拿今天的信息' }); await d.settle()
  expect(viewOf(d.g, 6).mail.at(-1)!.offer).toBeUndefined()
  expect(viewOf(d.g, 6).mine.some((e) => e.k === 'told' && e.text === '两条信息')).toBe(true)
})

test('私信里发动能力：用文字也能确认、取消；换了阶段就过期', async () => {
  const shoot = { do: [{ do: 'ability', role: '猎手', seats: [5] }] }
  const d = dmDesk([shoot, { do: [{ do: 'cancel' }] }, shoot, { do: [{ do: 'confirm' }] }, { do: [{ do: 'confirm' }] }, { reply: '现在没有要确认的事' }])
  await d.t.start(); await d.toDay()
  const say = async (text: string) => { await d.go({ t: 'dm', seat: 3, text }); await d.settle() }
  await say('射 5号'); await say('算了')
  expect(d.g.mail.find((m) => m.offer)!.offer!.done).toBe('no')
  await say('还是射吧')
  expect(d.asked.some((e) => e.k === 'act')).toBe(false)
  await say('对')
  expect(d.asked.filter((e) => e.k === 'act')).toHaveLength(1)
  // 没有等着确认的：退给 AI 重新回
  await say('确认')
  expect(d.g.mail.at(-1)!.text).toBe('现在没有要确认的事')
  const e = dmDesk([shoot])
  await e.t.start(); await e.toDay()
  await e.go({ t: 'dm', seat: 3, text: '射 5号' }); await e.settle()
  const id = e.g.mail.at(-1)!.offer!.id
  await e.open(); await e.wait(NOMS_GAP)
  expect(e.g.phase).toBe('night')
  expect(await e.go({ t: 'deal', seat: 3, id, ok: true })).toBe('late')
})

test('私信里回答夜里的选择；选错了告诉 AI 原因，让它重新回', async () => {
  const d = dmDesk([{ do: [{ do: 'pick', seats: [3] }] }, { reply: '要选两名玩家，你还想选谁？' }, { do: [{ do: 'pick', seats: [3, 5] }] }])
  await d.t.start()
  for (let i = 0; i < 5 && !(d.g.wait?.t === 'answer' && d.g.wait.asks[0].role === '占卜师'); i++) await d.go({ t: 'reply', seat: d.g.wait?.t === 'answer' ? d.g.wait.asks[0].seat : 0, reply: { ...noReply, seats: [2] } })
  await d.go({ t: 'dm', seat: 0, text: '我选 3号' }); await d.settle()
  expect(d.g.mail.at(-1)!.text).toBe('要选两名玩家，你还想选谁？')
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0 }] })
  await d.go({ t: 'dm', seat: 0, text: '3号和 5号' }); await d.settle()
  expect(d.g.log.findLast((e) => e.k === 'reply' && e.seat === 0)).toMatchObject({ reply: { seats: [2, 4] } })
  // 不归他答的，答不了
  const other = dmDesk([{ do: [{ do: 'pick', seats: [3] }] }, { reply: '现在不用你选择' }])
  await other.t.start()
  await other.go({ t: 'dm', seat: 6, text: '我选 3号' }); await other.settle()
  expect(other.g.mail.at(-1)!.text).toBe('现在不用你选择')
  expect(other.g.log.some((e) => e.k === 'reply' && e.seat === 6)).toBe(false)
})

test('夜里私信问为什么没叫他：记下来，天亮前第一个核对；后来叫到了就不用', async () => {
  const d = dmDesk([{ do: [{ do: 'missed' }] }], undefined, undefined, undefined, { last: true })
  await d.t.start()
  await d.go({ t: 'dm', seat: 6, text: '怎么没叫我' }); await d.settle()
  await d.go({ t: 'dm', seat: 7, text: '怎么没叫我' }); await d.settle()
  expect(Object.keys(d.g.early ?? {})).toEqual(['6', '7'])
  for (let i = 0; i < 20 && d.g.wait?.t !== 'last'; i++) await d.go(d.g.wait?.t === 'answer' ? { t: 'reply', seat: d.g.wait.asks[0].seat, reply: { ...noReply, seats: d.g.wait.asks[0].ask.count === 2 ? [2, 4] : [2] } } : { t: 'tick' })
  // 7号是士兵，没人叫；8号共情者后来轮到了
  expect(d.asked.filter((e) => e.k === 'missed')).toMatchObject([{ seat: 6 }])
  expect(d.g.early).toBeUndefined()
})

test('说书人核实自己判错了：当众更正并弥补，夜里的天亮再说', async () => {
  const wrong = '{"reply":"核对后确实有误，我会当众更正","mistake":"3号不该死"}'
  const d = desk(table8, (e) => (e.k === 'fix' ? [{ do: 'say', text: '说书人更正：3号 不应死亡，现已复活。' }, { do: 'revive', seat: 3 }]
    : e.k === 'wake' && e.role === '小恶魔' ? [{ do: 'die', seat: 3 }] : []), undefined, () => wrong)
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  expect(d.g).toMatchObject({ phase: 'day', n: 2 })
  expect(viewOf(d.g, 0).seats[2].alive).toBe(false)
  await d.go({ t: 'dm', seat: 2, text: '我被僧侣保护了，不该死' })
  await d.settle()
  expect(d.g.seats[2]).toMatchObject({ alive: true, seen: true, ghost: true })
  // 每个人都收到，旁观的看得到公开的那一条
  for (let i = 0; i < 8; i++) expect(viewOf(d.g, i).mine.at(-1)).toMatchObject({ k: 'sorry', text: '说书人更正：3号 不应死亡，现已复活。' })
  expect(viewOf(d.g, -1).log.at(-1)).toMatchObject({ k: 'sorry' })
  expect(d.g.wait?.t).toBe('talk')
})

test('更正不打断发言和投票；AI 回不了的私信提示重发', async () => {
  let reply = '{"reply":"有误","mistake":"票数"}'
  const d = desk(table8, (e) => (e.k === 'fix' ? [{ do: 'say', text: '说书人更正：已处理。' }] : []), undefined, () => reply)
  await d.t.start(); await d.toDay(); await d.open()
  await d.go({ t: 'nominate', from: 0, to: 3 })
  await d.go({ t: 'dm', seat: 0, text: '算错了' })
  await d.settle()
  expect(d.g.fixes.length).toBe(1)
  expect(d.asked.some((e) => e.k === 'fix')).toBe(false)
  await d.go({ t: 'spoken', seat: 0 }); await d.go({ t: 'spoken', seat: 3 })
  await d.wait(VOTE_LEAD + VOTE_STEP * 8 + VOTE_TAIL)
  await d.settle()
  expect(d.g.fixes.length).toBe(0)
  expect(d.g.log.some((e) => e.k === 'sorry')).toBe(true)
  reply = '听不懂'
  await d.go({ t: 'dm', seat: 5, text: '在吗' })
  await d.settle()
  expect(viewOf(d.g, 5).mail.at(-1)).toMatchObject({ from: 'st', failed: true })
})

test('结束以后发现胜负判错了，也能改过来', async () => {
  const d = desk(table8, (e) => (e.k === 'fix' ? [{ do: 'say', text: '说书人更正：应为善良获胜。' }, { do: 'win', side: 'good' }] : []), undefined, () => '{"reply":"有误","mistake":"胜负"}')
  await d.t.start(); await d.toDay()
  Object.assign(d.g, { phase: 'over', wait: null, over: { side: 'evil', seats: [1, 4] } })
  await d.go({ t: 'dm', seat: 0, text: '恶魔已经死了' })
  await d.settle()
  expect(d.g.over).toEqual({ side: 'good', seats: [0, 2, 3, 5, 6, 7] })
  expect(viewOf(d.g, 0).reveal?.rulings.at(-1)?.event.k).toBe('fix')
})

test('打算自称的角色只给 AI 看', async () => {
  const d = desk(table8)
  await d.t.start()
  expect(await d.go({ t: 'claim', seat: 4, role: '不存在' })).toBe('role')
  expect(await d.go({ t: 'claim', seat: 4, role: '贞洁者' })).toBeNull()
  await d.reply(1, { seats: [0] })
  expect(d.sent.at(-1)![0]).toContain('打算对外自称贞洁者')
  expect(viewOf(d.g, 4).claim).toBe('贞洁者')
  expect(JSON.stringify([0, 1, 2, 3, 5, 6, 7, -1].map((i) => viewOf(d.g, i)))).not.toContain('贞洁者')
  await d.go({ t: 'claim', seat: 4, role: '' })
  expect(viewOf(d.g, 4).claim).toBeUndefined()
})

test('要听玩家说话的角色列得出来：疯狂、秘密短语、关键词', () => {
  expect(cannotRoles(script)).toEqual(['洗脑师'])
  const more = [
    c('牙噶巴卜', 'demon', 1, 1, '在你的首个夜晚，你会得知一段秘密短语。每次你在白天公开说出这段短语，当天便可能会有一名玩家在这之后死亡。'),
    c('灵言师', 'minion', 1, 0, '在你的首个夜晚，你会得知一个关键词。首个说出该关键词的善良玩家会在当晚转变为邪恶阵营。'),
    c('造谣者', 'townsfolk', 0, 1, '每个白天，你可以公开发表一个声明。如果该声明正确，在当晚会有一名玩家死亡。'),
    c('博学者', 'townsfolk', 0, 0, '每个白天，你可以私下从说书人处得知两条信息：一个是正确的，一个是错误的。'),
  ]
  expect(cannotRoles({ ...script, characters: more })).toEqual(['牙噶巴卜', '灵言师'])
})

test('只有写着“说书人被处决”的剧本能提名说书人', async () => {
  const d = desk(table8)
  await d.t.start(); await d.toDay(); await d.open()
  expect(await d.go({ t: 'nominate', from: 0, to: STORYTELLER })).toBe('who')
})

test('会改变胜负的角色在场，胜负让 AI 定', async () => {
  const more = { ...script, characters: [...script.characters, c('异端分子', 'outsider', 0, 0, '对调胜负结果，即使你已死亡。')] }
  const g = blankGame(more, more.characters.map(guessPlan), ['占卜师', '投毒者', '厨师', '异端分子', '小恶魔', '守鸦人', '士兵', '共情者'])
  g.seats[4].alive = false
  const t = new Table(g, async (q) => JSON.stringify({ why: 'x', ops: q.event?.k === 'win' ? [{ do: 'win', side: 'evil' }] : [] }))
  await t.start(); await t.input({ t: 'reply', seat: 1, reply: { ...noReply, seats: [0] } })
  expect(g.over).toMatchObject({ side: 'evil', seats: [1, 4] })
})

test('读剧本：分几组同时读，漏了的再问一次，读过的不重读，顺序照剧本', async () => {
  const asked: string[][] = [], steps: number[] = []
  const ai: AI = async (q) => {
    const mine = /只写这 \d+ 个角色的处理方式：(.*?)。/.exec(q.messages[0].text)![1].split('、')
    asked.push(mine)
    // 第一组头一次漏一个，再问时只补漏的
    const first = mine.includes(script.characters[0].name), again = q.messages.length > 1
    if (again) expect(q.messages.at(-1)!.text).toContain(`漏了 ${mine[1]}`)
    return JSON.stringify({ roles: (again ? [mine[1]] : first ? mine.filter((_, i) => i !== 1) : mine).map((role) => ({ role, note: `读过${role}` })), rules_cannot: [] })
  }
  const plans = await makePlans(ai, script, [], (d) => steps.push(d.length))
  expect(plans.map((p) => p.role)).toEqual(script.characters.map((c) => c.name))
  // 能力文字就看得出做不到的不用读
  expect(plans.filter((p) => p.note !== `读过${p.role}`).map((p) => p.role)).toEqual(['洗脑师'])
  expect(plans.find((p) => p.role === '洗脑师')!.cannot).toBe(true)
  expect(asked.every((x) => x.length <= 5)).toBe(true)
  expect(asked).toHaveLength(steps.length + 1)
  expect(steps.at(-1)).toBe(plans.length - 1)
  asked.length = 0
  expect(await makePlans(ai, script, plans)).toEqual(plans)
  expect(asked).toEqual([])
})

test('做不到的角色不配进本局：提示词里没有，开局当众说，存战绩时角色列表还是全的', async () => {
  const plans = await makePlans(async () => '{}', script), seen: string[] = [], s = { ...script, rules: [...script.rules, { name: '洗脑师&占卜师', text: '相克' }] }
  const g = await dealGame(async (q) => { seen.push(q.messages[0].text); return '{}' }, s, plans, 9, seeded(120))
  expect(g.excluded).toEqual(['洗脑师'])
  expect(seen.join('')).not.toContain('洗脑师')
  expect(g.script.characters.some((x) => x.name === '洗脑师') || g.script.rules.some((r) => r.name.includes('洗脑师')) || g.plans.some((p) => p.cannot)).toBe(false)
  const t = new Table(g, async () => '{}')
  await t.start()
  expect(JSON.stringify(g.log)).toContain('本局不会出现：洗脑师')
  expect(viewOf(g, 0).excluded).toEqual(['洗脑师'])
  expect(saveOf(g, 'x', []).playableCharacters.map((x) => x.name).sort()).toEqual(script.characters.map((x) => x.name).sort())
})

test('去掉做不到的角色以后不够配的才开不了，剧本自己没写够的不管', () => {
  const role = (name: string, team: string, ability = '') => ({ name, team, ability }) as Pick<Character, 'name' | 'team' | 'ability'>
  const mad = '他需要“疯狂”地证明自己是某个角色。', base = [...'甲乙丙'].map((x) => role(x, 'townsfolk')).concat(role('丁', 'demon'))
  expect(cannotOpen([...base, role('戊', 'minion', mad)])).toBe(true)
  expect(cannotOpen([...base, role('戊', 'minion', mad), role('己', 'minion')])).toBe(false)
  expect(cannotOpen(base)).toBe(false)
  expect(lacking([...base, role('庚', 'outsider')], ['庚'], [3, 0, 1, 1])).toBe(false)
  expect(lacking([...base, role('庚', 'outsider')], ['庚'], [3, 1, 1, 1])).toBe(true)
})

test('AI 配不出能用的，代码随机配一套，人数对、伪装不在场', async () => {
  const ai: AI = async () => '我不知道'
  const g = await dealGame(ai, script, await makePlans(ai, script), 9, seeded(120))
  expect(g.seats).toHaveLength(9)
  expect(g.seats.filter((s) => s.side === 'evil')).toHaveLength(2)
  expect(g.bluffs).toHaveLength(3)
  expect(g.bluffs.some((b) => g.seats.some((s) => s.role === b))).toBe(false)
})

test('配板的起点每局随机抽，写给 AI；伪装的候选不在场', async () => {
  const team = (n: string) => script.characters.find((x) => x.name === n)!.team
  const all = Array.from({ length: 60 }, (_, i) => starters(script, 9, seeded(i)))
  // 9 人：1 恶魔、1 爪牙、2 个外来者里先抽 1 个、镇民 2 个
  for (const x of all) expect(x.map(team)).toEqual(['demon', 'minion', 'outsider', 'townsfolk', 'townsfolk'])
  expect(new Set(all.map((x) => x[1]))).toEqual(new Set(['投毒者', '洗脑师']))
  expect(starters(script, 7, seeded(1)).map(team)).not.toContain('outsider')
  const seen: string[] = []
  await dealGame(async (q) => { seen.push(q.messages[0].text); return q.kind === 'bag' ? JSON.stringify({ bag: table8, extras: [], why: '' }) : '{}' }, script, plans, 8, seeded(120))
  expect(seen[0]).toContain(`【这一局从这几个角色配起】${starters(script, 8, seeded(120))[0]}`)
  const pool = /【恶魔伪装】.*?：(.*?)。/.exec(seen[1])![1].split('、')
  expect(pool.length).toBeGreaterThan(2)
  expect(pool.filter((x) => table8.includes(x))).toEqual([])
})

test('开局安排记下随机抽到的和最后的配板，以前的局没有也不出错', async () => {
  const g = await dealGame(async (q) => (q.kind === 'bag' ? JSON.stringify({ bag: table8, extras: [], why: '换了一个' }) : JSON.stringify({ swaps: [], bluffs: ['猎手', '博学者', '圣徒'], why: '' })), script, plans, 8, seeded(120))
  const r = g.rulings.find((x) => x.event.k === 'setup')
  if (!r || r.event.k !== 'setup') throw new Error('没有开局安排')
  const { drawn = [], bag } = r.event
  // 1 恶魔、1 爪牙、1 外来者、2 镇民
  expect(drawn).toHaveLength(5)
  expect(bag).toEqual(table8)
  const [first, ...rest] = setupLines(r), of = (label: string) => rest.find((x) => x.label === label)?.roles ?? []
  expect(first).toEqual({ label: '随机抽到', roles: drawn })
  expect([...of('AI 换掉')].sort()).toEqual(drawn.filter((x) => !table8.includes(x)).sort())
  expect([...of('AI 补上')].sort()).toEqual(table8.filter((x) => !drawn.includes(x)).sort())
  expect(atText('setup')).toBe('开局')
  expect(setupLines({ ...r, event: { k: 'setup' } })).toEqual([])
})

test('恶魔伪装不用罂粟种植者：互认过就知道不在场；在场有人让他们不认识的才可以', async () => {
  const poppy = { ...script.characters[0], name: '罂粟种植者', team: 'townsfolk' as const, ability: '爪牙和恶魔互相不认识。如果你死亡，当晚他们会互相认识。' }
  const code = { ...poppy, name: '密码学家', ability: '爪牙和恶魔互相不认识。首个夜晚，他们会得知同一个关键词。' }
  const two = { ...script, characters: [...script.characters, poppy, code] }
  const deal = async (bag: string[], bluffs: string[]) => {
    const asked: string[] = []
    const g = await dealGame(async (q) => {
      if (q.kind === 'bag') return JSON.stringify({ bag, extras: [], why: '' })
      asked.push(q.messages.map((m) => m.text).join('\n'))
      return JSON.stringify({ bluffs: asked.length === 1 ? bluffs : ['猎手', '贞洁者', '博学者'], marks: [], why: '' })
    }, two, plans, 8, seeded(120))
    return { g, asked }
  }
  const a = await deal(table8, ['罂粟种植者', '贞洁者', '博学者'])
  expect(a.g.bluffs).toEqual(['猎手', '贞洁者', '博学者'])
  expect(a.asked[1]).toContain('一看就知道“罂粟种植者”不在场')
  const b = await deal(table8.map((x) => (x === '厨师' ? '密码学家' : x)), ['罂粟种植者', '贞洁者', '博学者'])
  expect(b.g.bluffs).toContain('罂粟种植者')
  // 随机抽的候选、代码配的都不会有
  for (let i = 0; i < 30; i++) {
    const g = await dealGame(async () => '我不知道', two, plans, 8, seeded(i))
    if (!g.seats.some((s) => s.role === '密码学家' || s.role === '罂粟种植者')) expect(g.bluffs).not.toContain('罂粟种植者')
  }
})

test('AI 定的开局：换座位、酒鬼、标记；伪装在场的要重写', async () => {
  let n = 0
  const ai: AI = async (q) => {
    if (q.kind === 'bag') return JSON.stringify({ bag: table8, extras: [], why: '试试' })
    n++
    const at = (role: string) => Number(new RegExp(`(\\d+)号：${role}`).exec(q.messages[0].text)![1])
    return JSON.stringify({
      swaps: [[at('厨师'), at('士兵')]], hidden: [{ seat: at('厨师'), role: '酒鬼', wake: 'card' }],
      marks: [{ seat: at('僧侣'), mark: '干扰项', by: at('占卜师'), kind: 'note' }], bluffs: ['猎手', '贞洁者', n === 1 ? '占卜师' : '博学者'], why: '',
    })
  }
  const g = await dealGame(ai, script, plans, 8, seeded(120))
  expect(n).toBe(2)
  // 对调以后，厨师原来的座位上是士兵牌，他其实是酒鬼
  expect(g.seats.find((s) => s.role === '酒鬼')).toMatchObject({ card: '士兵', side: 'good', wake: 'card' })
  expect(g.seats.find((s) => s.role === '僧侣')?.marks).toMatchObject([{ text: '干扰项', role: '占卜师' }])
  expect(g.bluffs).toEqual(['猎手', '贞洁者', '博学者'])
})

test.each([0, 0.3, 1])('随便玩很多局，AI 出错比例 %s：不会卡住，存盘重开一样能接着', async (chaos) => {
  for (let i = 0; i < 25; i++) {
    const r = seeded(120 + i), ai = fakeAI(r, chaos)
    const g = await dealGame(ai, script, plans, 5 + (i % 5), r)
    const { game } = await play(g, ai, r, {
      reload: i % 2 === 0, step: (now) => {
        for (let k = -1; k < now.seats.length; k++) expect(JSON.stringify(viewOf(now, k))).not.toMatch(/"marks"|"rulings"|"why"|"fake"/)
      },
    })
    // 故意出错时会把人乱换成不会杀人的恶魔，可能一直打到天数上限，也算没有卡住
    if (chaos < 1 && !(chaos && game.n > 25)) expect(game.over).not.toBeNull()
    for (const d of new Set(game.log.map((e) => e.at))) expect(game.log.filter((e) => e.at === d && e.k === 'op' && e.op.do === 'execute' && e.op.dies).length).toBeLessThanOrEqual(1)
  }
})

test('入夜就清掉白天的提名和投票，死亡和处决一直在，结束后全有', async () => {
  const d = desk(table8, (e) => (e.k === 'wake' && e.role === '小恶魔' ? [{ do: 'die', seat: 2 }] : []))
  const kinds = () => viewOf(d.g, 0).log.map((e) => e.k)
  await d.t.start(); await d.toDay(); await d.open(); await d.vote(0, 3, [0, 1, 2, 4, 6])
  expect(kinds()).toContain('vote')
  await d.wait(NOMS_GAP)
  expect(d.g.phase).toBe('night')
  expect(kinds()).not.toContain('vote'); expect(kinds()).not.toContain('nominate')
  expect(kinds()).toContain('executed')
  await d.toDay()
  expect(d.g).toMatchObject({ phase: 'day', n: 2 })
  expect(kinds()).not.toContain('vote'); expect(kinds()).not.toContain('nominate')
  // 处决和死亡一直在；去掉几条以后编号不变
  expect(kinds()).toContain('executed')
  expect(viewOf(d.g, 0).log.at(-1)!.i).toBe(openLog(d.g).length - 1)
  await d.open(); await d.vote(4, 6, [0])
  expect(viewOf(d.g, 0).log.flatMap((e) => (e.k === 'vote' ? [[e.at, e.to]] : []))).toEqual([['D2', 6]])
  d.g.over = { side: 'good', seats: [] } as unknown as Game['over']
  expect(viewOf(d.g, 0).log.filter((e) => e.k === 'vote').length).toBe(2)
})

test('玩家白天夜里都能拉群，不用批准：同样的人不重复建，别人看不到', async () => {
  const d = desk(table8)
  await d.t.start()
  expect(await d.go({ t: 'group', seat: 0, name: '', seats: [2] })).toBeNull()
  await d.toDay()
  const had = d.g.groups.length
  expect(await d.go({ t: 'group', seat: 0, name: '', seats: [0] })).toBe('who')
  expect(await d.go({ t: 'group', seat: 0, name: '邪恶阵营', seats: [2, 5] })).toBeNull()
  expect(await d.go({ t: 'group', seat: 2, name: '再来', seats: [0, 5] })).toBeNull()
  expect(d.g.groups.length).toBe(had + 1)
  const g = d.g.groups.at(-1)!
  expect(g).toMatchObject({ name: '邪恶阵营', seats: [0, 2, 5], by: 0 })
  await d.go({ t: 'chat', seat: 2, group: g.id, text: '我是厨师，1 对', id: 'a' })
  await d.go({ t: 'chat', seat: 2, group: g.id, text: '我是厨师，1 对', id: 'a' })
  expect(viewOf(d.g, 5).groups.at(-1)!.messages.map((m) => m.text)).toEqual(['我是厨师，1 对'])
  expect(JSON.stringify(viewOf(d.g, 1))).not.toContain('1 对')
  for (let i = 2; i < GROUPS_EACH; i++) expect(await d.go({ t: 'group', seat: 0, name: '', seats: [i, 7] })).toBeNull()
  expect(await d.go({ t: 'group', seat: 0, name: '', seats: [1] })).toBe('many')
})

test('写成联机房间的数据：死因、私信往来、玩家页发来的操作', async () => {
  const d = desk(table8, (e) => (e.k === 'wake' && e.role === '小恶魔' ? [{ do: 'die', seat: 2 }] : e.k === 'learn' ? e.items.map((x) => ({ do: 'tell', seat: x.seat + 1, text: '1' })) : []), undefined, () => '{"reply":"可以"}')
  await d.t.start()
  expect(roomInfo(viewOf(d.g, 0), 'x', [])).toMatchObject({ phase: '第一夜', night: true, deaths: [] })
  await d.toDay(); await d.open(); await d.vote(0, 3, [0, 1, 2, 4, 6]); await d.wait(NOMS_GAP)
  // 夜里死的，天亮才写出来
  await d.toDay()
  const room = roomInfo(viewOf(d.g, 0), 'x', ['甲'])
  expect(room).toMatchObject({ phase: '第2天', night: false, deaths: [{ seat: 1, cause: 'died', night: true, n: 2 }, { seat: 3, cause: 'executed', night: false, n: 1 }] })
  expect(room.seats[0].name).toBe('甲')
  const ask = inputOf({ type: 'whisper', id: 'w1', kind: 'text', text: '能提名自己吗' }, 0)!
  expect(await d.go(ask)).toBeNull()
  expect(await d.go(ask)).toBeNull()
  await d.settle()
  const { messages, sent } = inboxOf(viewOf(d.g, 0), script, 0)
  expect(messages[0]).toMatchObject({ kind: 'role', role: { name: '占卜师' } })
  expect(messages.some((m) => m.kind === 'ask' && m.phase === '第一夜')).toBe(true)
  expect(messages.at(-1)).toMatchObject({ kind: 'text', text: '可以' })
  expect(sent).toMatchObject([{ id: 'w1', text: '能提名自己吗', phase: '第2天' }])
  expect(sent[0].readAt).toBeTruthy()
  expect(inputOf({ type: 'groupAsk', ask: { id: 'q', name: '', seats: [1] } }, 0)).toEqual({ t: 'group', seat: 0, name: '', seats: [1] })
})

test('守鸦人只在夜里死才叫醒，白天死的不叫', () => {
  const at = (p: Partial<Game>) => {
    const g = blankGame(script, plans, table8)
    Object.assign(g, { phase: 'night', n: 2, cursor: [-1, -9], woken: [] }, p)
    g.seats[5].alive = false
    const roles: string[] = []
    for (let r = rowsLeft(g)[0]; r && roles.length < 20; r = rowsLeft(g)[0]) { roles.push(r.role); g.woken.push(`${r.seat}|${r.role}`); g.cursor = [r.order, r.seat] }
    return roles
  }
  expect(at({ diedTonight: [5] })).toContain('守鸦人')
  expect(at({ diedToday: [5] })).not.toContain('守鸦人')
})

/** 第 2 夜，5号（小恶魔）已经选了人 */
const secondNight = async (d: ReturnType<typeof desk>, pick: number) => {
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [6] }); await d.reply(4, { seats: [pick] })
}

test('叫谁由 AI 安排：它说不叫就不叫，写明原因；先后照它写的', async () => {
  const d = desk(table8, () => [], undefined, undefined, { night: (g) => usualWakes(g).map((w) => (w.role === '投毒者' ? { ...w, do: 'no', why: '试试' } : w)) })
  await d.t.start()
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0, role: '占卜师' }] })
  const plan = d.g.rulings.find((r) => r.event.k === 'night')
  expect(plan?.asked).toEqual([])
  expect(plan?.wakes).toContainEqual({ seat: 1, role: '投毒者', do: 'no', why: '试试' })
  // 结束前不给玩家看
  expect(JSON.stringify(viewOf(d.g, 0))).not.toContain('试试')
})

test('漏了人、没写原因就不叫，会反问一次；还坚持就照它的', async () => {
  const d = desk(table8, () => [], undefined, undefined, { night: (g, turn) => (turn === 1 ? usualWakes(g).filter((w) => w.role !== '占卜师') : usualWakes(g).map((w) => (w.role === '占卜师' ? { ...w, do: 'no', why: '' } : w))) })
  await d.t.start()
  expect(d.g.rulings.find((r) => r.event.k === 'night')?.asked).toEqual([expect.stringContaining('没有写 1号 占卜师')])
  await d.reply(1, { seats: [0] })
  expect(d.g).toMatchObject({ phase: 'day', n: 1 })
})

test('白天死的守鸦人：AI 要叫会被反问，改了就不叫', async () => {
  const d = desk(table8, kills, undefined, undefined, { night: (g, turn) => (g.n === 2 && turn === 1 ? usualWakes(g).map((w) => (w.role === '守鸦人' ? { ...w, do: 'ask' } : w)) : undefined) })
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, 5, [0, 1, 2, 3]); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  expect(d.nights.at(-1)![0]).toContain('6号 守鸦人：今天白天被处决死亡（不是死在夜里）')
  expect(d.g.rulings.findLast((r) => r.event.k === 'night')?.asked).toEqual([expect.stringMatching(/守鸦人 今天白天被处决死亡.*确定今晚还要叫他吗/)])
  await d.reply(1, { seats: [3] }); await d.reply(3, { seats: [6] }); await d.reply(4, { seats: [6] }); await d.reply(0, { seats: [1, 2] })
  expect(d.g).toMatchObject({ phase: 'day', n: 2 })
  expect(d.g.log.some((e) => e.k === 'reply' && e.seat === 5)).toBe(false)
})

test('夜里有人死了，后面的安排由 AI 改；忘了改会被反问', async () => {
  const d = desk(table8, kills, undefined, undefined, { rest: (e, _g, turn) => (e.k === 'wake' && e.role === '小恶魔' && turn === 1 ? [] : undefined) })
  await secondNight(d, 5)
  const r = d.g.rulings.findLast((x) => x.event.k === 'wake' && x.event.role === '小恶魔')
  expect(r?.asked).toEqual([expect.stringContaining('6号 守鸦人 今晚应该接着叫')])
  expect(r?.wakes).toMatchObject([{ seat: 5, role: '守鸦人' }])
  expect(d.g.wait).toMatchObject({ asks: [{ seat: 5, role: '守鸦人' }] })
  // 被杀的占卜师：后面还排着他，会被反问
  const f = desk(table8, kills, undefined, undefined, { rest: (e, _g, turn) => (e.k === 'wake' && e.role === '小恶魔' && turn === 1 ? [] : undefined) })
  await secondNight(f, 0)
  expect(f.g.rulings.findLast((x) => x.event.k === 'wake' && x.event.role === '小恶魔')?.asked).toEqual([expect.stringContaining('今晚后面还安排了叫他：1号 占卜师 今晚刚死')])
  expect(f.g).toMatchObject({ phase: 'day', n: 2 })
})

test('中毒马上算数：同一晚后面的人看到的就是中毒以后的情况', async () => {
  const d = desk(table8, (e) => (e.k === 'wake' && e.role === '投毒者' ? [{ do: 'mark', seat: e.reply!.seats[0] + 1, mark: '中毒', kind: 'impair', until: 'dusk' }] : []))
  await d.t.start(); await d.reply(1, { seats: [0] }); await d.reply(0, { seats: [1, 2] })
  expect(d.sent.at(-1)![0]).toContain('1号 醉酒或中毒（中毒）。他的行动没有效果，信息要给假的')
  // 照样叫他，不让他看出来
  expect(d.g.log.some((e) => e.k === 'reply' && e.seat === 0)).toBe(true)
})

test('处决和胜负都先问 AI：恶魔被处决、有人接替，游戏接着打', async () => {
  const d = desk(table8, (e, g) => (e.k === 'execute' ? [{ do: 'execute', seat: e.seat + 1 }, { do: 'role', seat: 2, role: '小恶魔' }] : e.k === 'win' ? (g.seats[1].role === '小恶魔' ? [] : [{ do: 'win', side: e.side }]) : []))
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, 4, [0, 1, 2, 3]); await d.wait(NOMS_GAP)
  expect(d.asked.some((e) => e.k === 'execute')).toBe(true)
  expect(d.g).toMatchObject({ phase: 'night', n: 2, over: null })
  expect(d.g.wait).toMatchObject({ asks: [{ seat: 3, role: '僧侣' }] })
})

test('房主提前结束：照宣布的一方算胜负，之后什么也不收', async () => {
  const d = desk(table8)
  await d.t.start()
  let took: unknown = 'x'
  expect(await d.t.input({ t: 'end', side: 'evil' }, (no) => { took = no })).toBeNull()
  expect(took).toBeNull()
  expect(d.g.over).toEqual({ side: 'evil', seats: [1, 4] })
  expect(await d.t.input({ t: 'ready', seat: 0, on: true })).toBe('late')
})

test('AI 判定时：群聊、自称马上收，别的操作马上回“晚了”；存盘的那份只换这些', async () => {
  const g = blankGame(script, plans, table8), saved: [Game, boolean][] = []
  let go: (() => void) | undefined
  const table = new Table(g, async (q) => {
    if (q.kind === 'night') await new Promise<void>((r) => { go = r })
    return fakeAI(seeded(120))(q)
  }, { save: (now, mid) => saved.push([structuredClone(now), !!mid]) })
  void table.start()
  await expect.poll(() => !!go).toBe(true)
  const steady = saved.at(-1)![0]
  g.groups.push({ id: '1', name: '邪恶阵营', seats: [1, 4], messages: [] })
  expect(await table.input({ t: 'chat', seat: 1, group: '1', text: '我跳士兵', id: 'a' })).toBeNull()
  expect(await table.input({ t: 'claim', seat: 1, role: '士兵' })).toBeNull()
  expect(await table.input({ t: 'ready', seat: 0, on: true })).toBe('late')
  const [now, mid] = saved.at(-1)!
  expect(mid).toBe(true)
  const kept = withTalk({ ...steady, groups: [{ id: '1', name: '邪恶阵营', seats: [1, 4], messages: [] }] }, now)
  expect(kept.groups[0].messages.map((m) => m.text)).toEqual(['我跳士兵'])
  expect(kept.seats[1].claim).toBe('士兵')
  // 判定时玩家新拉的群也带上
  expect(withTalk(steady, now).groups).toMatchObject([{ id: '1' }])
  go!()
})

test('房主跳过等待：没作答的当作不发动，讨论、发言直接往下走', async () => {
  const d = desk(table8)
  await d.t.start()
  let skips = 0
  for (; d.g.wait && d.g.wait.t !== 'noms' && skips < 30; skips++) {
    // 夜里在等时间，没有在等谁，跳不过去
    const resting = d.g.wait.t === 'rest'
    expect(await d.t.input({ t: 'skip' })).toBe(resting ? 'late' : null)
    if (resting) await d.wait(0)
  }
  expect(d.g.wait?.t).toBe('noms')
  expect(d.g.log.filter((e) => e.k === 'reply').every((e) => e.k === 'reply' && e.reply.skipped)).toBe(true)
  expect(await d.t.input({ t: 'skip' })).toBe('late')
  await d.t.input({ t: 'nominate', from: 0, to: 2 })
  expect(d.g.wait?.t).toBe('speech')
  await d.t.input({ t: 'skip' })
  expect(d.g.wait?.t).toBe('vote')
})

// MARK: 天亮前问有没有漏叫的

/** 走到第二夜刚开始 */
async function lastCall(answer: Parameters<typeof desk>[1] = kills, more: Parameters<typeof desk>[4] = {}, edit?: Parameters<typeof desk>[2]) {
  const d = desk(table8, answer, edit, undefined, { ...more, last: true })
  const skip = async () => { await d.wait(LAST_GAP) }
  await d.t.start(); await d.reply(1, { seats: [6] }); await d.reply(0, { seats: [1, 2] })
  expect(d.g).toMatchObject({ phase: 'night', n: 1, wait: { t: 'last' } })
  await skip()
  await d.open(); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'night', n: 2 })
  return { ...d, skip }
}
/** 第二夜：投毒者、僧侣都选士兵，小恶魔选 victim */
const night2 = async (d: Awaited<ReturnType<typeof lastCall>>, victim: number) => { await d.reply(1, { seats: [6] }); await d.reply(3, { seats: [6] }); await d.reply(4, { seats: [victim] }) }

test('天亮前留十秒问大家：每个人看到的一样，没有人问就天亮', async () => {
  const d = await lastCall()
  await night2(d, 2); await d.reply(0, { seats: [1, 2] })
  expect(d.t.game.wait?.t).toBe('last')
  // 死了的（3号）、活着的、旁观的看到的一样，看不出谁死了
  const seen = [0, 2, 4, 7].map((i) => { const { phase, stage, last, seats } = viewOf(d.t.game, i); return { phase, stage, last, seats } })
  expect(seen[0]).toMatchObject({ stage: 'night', last: { asked: false } })
  for (const x of seen) expect(x).toEqual(seen[0])
  const since = d.t.game.wait?.t === 'last' ? d.t.game.wait.since : 0
  expect(tickAt(d.t.game)).toBe(since + LAST_GAP)
  await d.wait(LAST_GAP - 1)
  expect(d.t.game.phase).toBe('night')
  await d.wait(1)
  expect(d.t.game).toMatchObject({ phase: 'day', n: 2 })
  expect(viewOf(d.t.game, 0).last).toBeUndefined()
  expect(await d.go({ t: 'missed', seat: 2 })).toBe('late')
})

test('天亮前来问的：今晚死了的告诉他死了，只有他看得到，天亮照常公布', async () => {
  const d = await lastCall((e) => (e.k === 'missed' ? [{ do: 'tell', seat: e.seat + 1, text: '你今晚已死亡' }] : kills(e)))
  await night2(d, 0)
  expect(await d.go({ t: 'missed', seat: 0 })).toBeNull()
  // 点两次只问一次
  expect(await d.go({ t: 'missed', seat: 0 })).toBeNull()
  expect(d.asked.filter((e) => e.k === 'missed')).toEqual([{ k: 'missed', seat: 0 }])
  const said = d.sent.findLast((m) => m[0].includes('说他应该被叫醒'))![0]
  expect(said).toContain('今晚刚死')
  expect(said).toContain('- 占卜师：今晚没有叫')
  expect(viewOf(d.t.game, 0)).toMatchObject({ last: { asked: true } })
  expect(viewOf(d.t.game, 0).mine.at(-1)).toMatchObject({ k: 'told', text: '你今晚已死亡' })
  expect(viewOf(d.t.game, 1)).toMatchObject({ last: { asked: false } })
  expect(JSON.stringify(viewOf(d.t.game, 1))).not.toContain('今晚已死亡')
  // 时间照走，不重新算
  await d.skip()
  expect(d.t.game).toMatchObject({ phase: 'day', n: 2 })
  expect(d.t.game.log.findLast((e) => e.k === 'dawn')).toMatchObject({ dead: [0] })
})

test('天亮前来问的确实漏了：马上补叫，补完再问一遍才天亮', async () => {
  const forget = (g: Game) => usualWakes(g).map((w) => (g.n === 2 && w.role === '占卜师' ? { ...w, do: 'no', why: '他只在首夜行动' } : w))
  const d = await lastCall(kills, { night: forget, rest: (e) => (e.k === 'missed' ? [{ seat: e.seat + 1, role: '占卜师', do: 'ask' }] : undefined) })
  await night2(d, 2)
  expect(d.t.game.wait?.t).toBe('last')
  await d.go({ t: 'missed', seat: 0 })
  expect(d.sent.findLast((m) => m[0].includes('说他应该被叫醒'))![0]).toContain('当时写的原因是“他只在首夜行动”')
  expect(d.t.game.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0, role: '占卜师' }] })
  // 别人这时候看不出在补叫谁
  expect(viewOf(d.t.game, 5)).toMatchObject({ stage: 'night' })
  expect(viewOf(d.t.game, 5).last).toBeUndefined()
  await d.reply(0, { seats: [1, 4] })
  expect(d.asked.at(-1)).toMatchObject({ k: 'wake', seat: 0, role: '占卜师', reply: { seats: [1, 4] } })
  expect(d.sent.at(-1)![0]).toContain('这是天亮前补叫的')
  // 重新留十秒，别人还能问，他问过了
  expect(d.t.game.wait?.t).toBe('last')
  expect(viewOf(d.t.game, 0).last).toMatchObject({ asked: true })
  expect(viewOf(d.t.game, 5).last).toMatchObject({ asked: false })
  await d.skip()
  expect(d.t.game).toMatchObject({ phase: 'day', n: 2 })
})

test('漏叫了僧侣：补上以后，不该死的人不死', async () => {
  const forget = (g: Game) => usualWakes(g).map((w) => (w.role === '僧侣' && g.n === 2 ? { ...w, do: 'no', why: '忘了' } : w))
  const d = await lastCall((e) => (e.k === 'wake' && e.role === '僧侣' ? [{ do: 'mark', seat: e.reply!.seats[0] + 1, mark: '被保护', kind: 'protect', until: 'dawn' }, { do: 'revive', seat: e.reply!.seats[0] + 1 }] : kills(e)),
    { night: forget, rest: (e) => (e.k === 'missed' ? [{ seat: e.seat + 1, role: '僧侣', do: 'ask' }] : undefined) })
  await d.reply(1, { seats: [6] }); await d.reply(4, { seats: [2] }); await d.reply(0, { seats: [1, 2] })
  expect(d.t.game.seats[2].alive).toBe(false)
  await d.go({ t: 'missed', seat: 3 }); await d.reply(3, { seats: [2] }); await d.skip()
  expect(d.t.game).toMatchObject({ phase: 'day', n: 2 })
  expect(d.t.game.log.findLast((e) => e.k === 'dawn')).toMatchObject({ dead: [], back: [] })
  expect(viewOf(d.t.game, 0).seats[2].alive).toBe(true)
})

test('天亮前的回答核对一遍：不能不回答，不能说出他不知道的事', async () => {
  const wrong = [[], [{ do: 'tell', seat: 1, text: '你中毒了，所以没有叫你' }], [{ do: 'tell', seat: 1, text: '你今晚已死亡' }]]
  for (const [i, words] of ['没有回答1号', '他不知道的事', '1号 还活着'].entries()) {
    const d = await lastCall((e, _g, turn) => (e.k === 'missed' ? (turn === 1 ? wrong[i] : [{ do: 'tell', seat: 1, text: '你的能力今晚不需要唤醒' }]) : kills(e)))
    await night2(d, 2); await d.reply(0, { seats: [1, 2] })
    await d.go({ t: 'missed', seat: 0 })
    expect(d.sent.at(-1)!.at(-1)).toContain(words)
    expect(viewOf(d.t.game, 0).mine.at(-1)).toMatchObject({ text: '你的能力今晚不需要唤醒' })
  }
  // AI 一直没有回应：今晚死了的照实说
  const d = await lastCall((e) => (e.k === 'missed' ? '……' : kills(e)))
  await night2(d, 0); await d.go({ t: 'missed', seat: 0 })
  expect(viewOf(d.t.game, 0).mine.at(-1)).toMatchObject({ k: 'told', text: '你今晚已死亡' })
})

test('天亮前几个人一起问：说书人正在核对时照样收下，重启后没核对完的接着核对', async () => {
  let open = () => {}
  const g = blankGame(script, plans, table8)
  Object.assign(g, { phase: 'night', n: 2, tonight: [], log: [{ at: 'N2', k: 'phase' }], dusk: g.seats.map(() => true), wait: { t: 'last', since: 1000 }, lastCall: { asked: [] } })
  const heard: Event[] = []
  let hold: Promise<void> | null = new Promise<void>((r) => { open = r })
  const ai: AI = async (q) => { heard.push(q.event!); await hold; return JSON.stringify({ why: 'x', ops: q.event!.k === 'missed' ? [{ do: 'tell', seat: q.event!.seat + 1, text: '你的能力今晚不需要唤醒' }] : [] }) }
  let now = 2000
  let steady = structuredClone(g), kept = steady
  const t = new Table(g, ai, { time: () => now, save: (x, mid) => { if (mid) kept = structuredClone(withTalk(steady, x)); else kept = steady = structuredClone(x) } })
  const got: unknown[] = []
  const all = [t.input({ t: 'missed', seat: 2 }, (no) => got.push(no))]
  await new Promise((r) => setTimeout(r, 5))
  all.push(t.input({ t: 'missed', seat: 6 }, (no) => got.push(no)))
  expect(got).toEqual([null, null])
  // 这时候重启：两个人都要重新核对
  expect(kept.lastCall).toEqual({ asked: [{ seat: 2 }, { seat: 6 }] })
  now += LAST_GAP
  expect(await t.input({ t: 'missed', seat: 7 })).toBe('late')
  open(); hold = null
  await Promise.all(all); await t.input({ t: 'tick' })
  expect(heard.filter((e) => e.k === 'missed').map((e) => (e.k === 'missed' ? e.seat : -1))).toEqual([2, 6])
  expect(t.game).toMatchObject({ phase: 'day', n: 2 })
  const again = new Table(structuredClone(kept), ai, { time: () => now })
  heard.length = 0
  await again.start(); await again.input({ t: 'tick' })
  expect(again.game.phase).toBe('day')
})

// MARK: 夜晚的时长

test('首夜从互认起至少留三分钟；最后一个人行动完再等一会儿才天亮，别人看不出来', async () => {
  const d = desk(table8, meets, undefined, undefined, { last: true, quiet: true })
  await d.t.start()
  const asking = viewOf(d.g, 5)
  await d.reply(1, { seats: [6] }); await d.reply(0, { seats: [1, 2] })
  expect(d.g.wait).toMatchObject({ t: 'rest', until: 1000 + nightLeast(8, 1) })
  // 没轮到的人，看到的和还在叫人的时候一样
  expect({ ...viewOf(d.g, 5), mine: [], log: [] }).toEqual({ ...asking, mine: [], log: [] })
  expect(viewOf(d.g, 5).last).toBeUndefined()
  // 房主也跳不过去
  expect(await d.go({ t: 'skip' })).toBe('late')
  expect(await d.go({ t: 'missed', seat: 0 })).toBe('late')
  await d.wait(nightLeast(8, 1) - 1)
  expect(d.g.wait?.t).toBe('rest')
  await d.wait(1)
  expect(d.g.wait?.t).toBe('last')
  await d.wait(LAST_GAP)
  expect(d.g).toMatchObject({ phase: 'day', n: 1 })
})

test('以后的夜晚先留时间给邪恶方商量，再叫第一个人；叫得久了，最后也要再等半分钟', async () => {
  const e = desk(table8, kills, undefined, undefined, { quiet: true, last: true })
  await e.t.start(); await e.reply(1, { seats: [6] }); await e.reply(0, { seats: [1, 2] })
  await e.wait(nightLeast(8, 1)); await e.wait(LAST_GAP); await e.open(); await e.wait(NOMS_GAP)
  expect(e.g).toMatchObject({ phase: 'night', n: 2, wait: { t: 'rest', lead: true }, woken: [] })
  expect(e.nights).toHaveLength(2)
  await e.wait(NIGHT_LEAD - 1)
  expect(e.g.wait?.t).toBe('rest')
  await e.wait(1)
  expect(e.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 1 }] })
  await e.wait(300_000)
  await e.reply(1, { seats: [6] }); await e.reply(3, { seats: [6] }); await e.reply(4, { seats: [2] }); await e.reply(0, { seats: [1, 2] })
  expect(e.g.wait?.t).toBe('rest')
  await e.wait(NIGHT_TAIL - 1)
  expect(e.g.wait?.t).toBe('rest')
  await e.wait(NIGHT_TAIL)
  expect(e.g.wait?.t).toBe('last')
})

test('有群还在说话就多等一会儿，有上限，不分谁的群', async () => {
  const d = desk(table8, meets, undefined, undefined, { last: true, quiet: true })
  await d.t.start(); await d.reply(1, { seats: [6] }); await d.reply(0, { seats: [1, 2] })
  await d.go({ t: 'group', seat: 4, name: '', seats: [1] })
  const { id } = d.g.groups[0], least = nightLeast(8, 1)
  await d.wait(least - 5000)
  await d.go({ t: 'chat', seat: 4, group: id, text: '我说自己是厨师' })
  expect(tickAt(d.g)).toBe(1000 + least - 5000 + TALK_GAP)
  await d.wait(5000)
  expect(d.g.wait?.t).toBe('rest')
  // 一直说下去也只多等这么久
  for (let i = 0; i < 6; i++) { await d.go({ t: 'chat', seat: 1, group: id, text: `好 ${i}` }); await d.wait(10_000) }
  expect(d.g.wait?.t).toBe('last')
  expect(TALK_MORE).toBe(60_000)
})

test('5、6 人的局不互认，夜晚短一些，入夜就叫人', async () => {
  expect([nightLeast(6, 1), nightLeast(6, 2), nightLeast(7, 1), nightLeast(12, 3)]).toEqual([120_000, 60_000, 180_000, 120_000])
  const d = desk(table8.slice(0, 6), kills, undefined, undefined, { last: true, quiet: true })
  await d.t.start(); await d.reply(1, { seats: [5] }); await d.reply(0, { seats: [1, 2] })
  expect(d.g.groups).toEqual([])
  expect(d.g.wait).toMatchObject({ t: 'rest', until: 1000 + nightLeast(6, 1) })
  await d.wait(nightLeast(6, 1)); await d.wait(LAST_GAP); await d.open(); await d.wait(NOMS_GAP)
  expect(d.g).toMatchObject({ phase: 'night', n: 2, wait: { t: 'answer' } })
})
