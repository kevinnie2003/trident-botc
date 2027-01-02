// 特殊的角色：没有恶魔的局、看魔典、中途换来的能力、不在场也有用的、暴乱、闭眼投票。能力文字照真实剧本写
import { expect, test } from 'vitest'
import { MAIL_A_PHASE, NOMS_GAP, VOTE_LEAD, VOTE_STEP, VOTE_TAIL, type AI } from './engine'
import { readWakes } from './night'
import { apply, consults, expire, onceADay, plainList, readOps, readPlans, review, trial } from './ops'
import { dealGame, readFabled, reviewBag, withFabled } from './setup'
import { seeded } from './simulate'
import { cannotRoles, guessPlan, offstage, rowsLeft, showsFirst, standing } from './table'
import { c, desk, mark, plans, script, table8 } from './desk.test-helper'
import { publicText } from './ui/words'
import { isUnable } from './unable'
import { viewOf } from './view'
import { noReply, type Event, type Script } from './types'

const more = (...add: Script['characters']): Script => ({ ...script, characters: [...script.characters, ...add] })
const kills = (e: Event) => (e.k === 'wake' && e.role === '小恶魔' ? e.reply!.seats.map((s) => ({ do: 'die', seat: s + 1 })) : [])
const became = (d: ReturnType<typeof desk>, seat: number) => viewOf(d.g, seat).mine.filter((e) => e.k === 'became')

test('发动能力：要选人的必须选，博学者什么都不用填', async () => {
  const d = desk(table8)
  await d.t.start(); await d.toDay()
  const blank = { seats: [], roles: [], text: '', option: '', skipped: false }
  expect(await d.go({ t: 'act', seat: 0, role: '猎手', reply: blank })).toBe('count')
  expect(await d.go({ t: 'act', seat: 0, role: '猎手', reply: { ...blank, seats: [3] } })).toBeNull()
  expect(await d.go({ t: 'consult', seat: 2, role: '博学者', reply: blank })).toBeNull()
})

test('公开发动的能力、宣布只留到这个白天结束', async () => {
  const d = desk(table8, (e) => (e.k === 'act' ? [{ do: 'say', text: '1号 用猎手的能力选择了 4号，没有事情发生' }] : []))
  await d.t.start(); await d.toDay()
  await d.go({ t: 'act', seat: 0, role: '猎手', reply: { seats: [3], roles: [], text: '', option: '', skipped: false } })
  const kinds = () => viewOf(d.g, 5).log.map((e) => e.k)
  expect(kinds()).toEqual(expect.arrayContaining(['act', 'say']))
  await d.open(); await d.wait(NOMS_GAP)
  expect(d.g.phase).toBe('night')
  expect(kinds()).not.toContain('act'); expect(kinds()).not.toContain('say')
})

test('舞蛇人选中恶魔：两个人换角色和阵营，老恶魔今晚不再行动，新恶魔接着行动，两个人都收到通知', async () => {
  const on = more(c('舞蛇人', 'townsfolk', 20, 11, '每个夜晚，你要选择一名存活玩家：如果你选中了恶魔，你和他交换角色和阵营，然后他中毒。'))
  const d = desk(['舞蛇人', '投毒者', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e, g) => (e.k === 'wake' && e.role === '舞蛇人' && g.n === 2 ? [
    { do: 'role', seat: 1, role: '小恶魔', side: 'evil' }, { do: 'role', seat: 5, role: '舞蛇人', side: 'good' }, { do: 'mark', seat: 5, mark: '中毒', kind: 'impair', until: 'end', by: 1, keep: true },
  ] : kills(e)), undefined, undefined, { on })
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  while (d.g.wait?.t === 'answer' && d.g.wait.asks[0].role !== '舞蛇人') await d.reply(d.g.wait.asks[0].seat, { seats: [2] })
  await d.reply(0, { seats: [4] })
  while (d.g.wait?.t === 'answer' && d.g.wait.asks[0].role !== '小恶魔') await d.reply(d.g.wait.asks[0].seat, { seats: [2] })
  // 现在叫的是新恶魔（1号），不是老恶魔（5号）
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0, role: '小恶魔' }] })
  await d.reply(0, { seats: [6] })
  expect(d.g.seats[6].alive).toBe(false)
  expect(became(d, 0)).toMatchObject([{ role: '小恶魔', side: 'evil' }])
  expect(became(d, 4)).toMatchObject([{ role: '舞蛇人', side: 'good' }])
  expect(became(d, 2)).toEqual([])
})

const VALKYRIE = '每个夜晚*，死亡延迟到你同意死亡名单之后才会发生。如果你不同意，当晚有且只有你死亡。'
test('女武神：先判定名单，问她的时候带上名单，处理方式和安排里写成直接问也一样', async () => {
  const on = more(c('女武神', 'townsfolk', 0, 90, VALKYRIE)), blind = { options: ['同意', '不同意'], line: '看过今晚的死亡名单后选择：同意或不同意' }
  const got = readPlans({ roles: [{ role: '女武神', first: 'no', other: blind }] }, on, on.characters.map(guessPlan)).find((p) => p.role === '女武神')!
  expect(got).toMatchObject({ first: 'no', other: 'judge' })
  let asked = false
  const d = desk(['女武神', '厨师', '投毒者', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e) => {
    if (e.k === 'wake' && e.role === '小恶魔') return [{ do: 'mark', seat: 7, mark: '死亡名单', kind: 'doomed', until: 'dawn' }]
    if (e.k === 'wake' && e.role === '女武神') { asked = true; return [{ do: 'ask', seat: 1, ask: { options: ['同意', '不同意'], line: '死亡名单：7号。同意则名单上的玩家死亡，不同意则只有你死亡' } }] }
    return []
  }, undefined, undefined, { on })
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  while (d.g.wait?.t === 'answer' && d.g.wait.asks[0].role !== '女武神') await d.reply(d.g.wait.asks[0].seat, { seats: [d.g.wait.asks[0].role === '小恶魔' ? 6 : 1] })
  expect(asked).toBe(true)
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0, ask: { line: '死亡名单：7号。同意则名单上的玩家死亡，不同意则只有你死亡' } }] })
  // 夜里改安排时直接写了问法（写在 ask 里的也读得到），她仍然轮到时再问
  expect(readWakes([{ seat: 1, role: '女武神', do: 'ask', ask: blind }], d.g)).toMatchObject({ wakes: [{ seat: 0, do: 'judge' }], bad: [] })
  expect(readWakes([{ seat: 6, role: '守鸦人', do: 'ask', ask: { seats: 1, line: '选择一名玩家' } }], d.g)).toMatchObject({ wakes: [{ do: { count: 1, line: '选择一名玩家' } }], bad: [] })
})

test('要先看内容才能选的：只算写着的那一夜，普通选人的不算', () => {
  expect([true, false].map((f) => showsFirst(VALKYRIE, f))).toEqual([false, true])
  expect([true, false].map((f) => showsFirst('每个夜晚，说书人会向你展示两种能力，你可以选择其中一种：它替代你的原能力。', f))).toEqual([true, true])
  expect([true, false].map((f) => showsFirst('在你的首个夜晚，你得知所有的外来者玩家，然后选择其中一名玩家：他中毒。每个夜晚*，你要选择一名玩家：他死亡。', f))).toEqual([true, false])
  for (const x of ['每个夜晚，你要选择两名玩家：你会得知他们之中是否有恶魔。', '在你的首个夜晚，你会得知有哪些外来者角色在场。如果有外来者在白天死亡，你会在当晚被唤醒并且你要选择一名玩家：他死亡。', '每局游戏限一次，在夜晚时，你可以选择一名其他玩家：你会得知两名玩家。'])
    expect([true, false].map((f) => showsFirst(x, f))).toEqual([false, false])
})

test('小恶魔自杀传给座位在后面的爪牙：今晚不再杀一次，明晚才行动', async () => {
  const d = desk(['小恶魔', '厨师', '投毒者', '僧侣', '占卜师', '守鸦人', '士兵', '共情者'], (e, g) => (e.k === 'wake' && e.role === '小恶魔' && g.n === 2 ? [{ do: 'die', seat: 1 }, { do: 'role', seat: 3, role: '小恶魔' }] : []))
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  while (d.g.wait?.t === 'answer' && d.g.wait.asks[0].role !== '小恶魔') await d.reply(d.g.wait.asks[0].seat, { seats: [4, 5].slice(0, d.g.wait.asks[0].ask.count) })
  await d.reply(0, { seats: [0] })
  expect(d.g.seats[2].role).toBe('小恶魔')
  expect(rowsLeft(d.g).some((r) => r.seat === 2)).toBe(false)
  await d.toDay()
  expect(d.g).toMatchObject({ phase: 'day', n: 2, over: null })
  await d.open(); await d.wait(NOMS_GAP)
  expect(rowsLeft(d.g).some((r) => r.seat === 2 && r.role === '小恶魔') || d.g.woken.includes('2|小恶魔')).toBe(true)
})

test('夜里变成厨师：“首个夜晚”的能力当晚补上，只补一次', async () => {
  const d = desk(['占卜师', '投毒者', '士兵', '僧侣', '小恶魔', '守鸦人', '贞洁者', '共情者'], (e, g) => (e.k === 'wake' && e.role === '投毒者' && g.n === 2 ? [{ do: 'role', seat: 3, role: '厨师' }] : e.k === 'wake' && e.role === '厨师' ? [{ do: 'tell', seat: 3, text: '1', info: true }] : []))
  await d.t.start(); await d.toDay(); await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  const told = () => viewOf(d.g, 2).mine.filter((e) => e.k === 'told')
  expect(told()).toMatchObject([{ text: '1' }])
  expect(d.sent.some((m) => m[0].includes('中途才得到这个能力'))).toBe(true)
  await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  expect(told().length).toBe(1)
})

test('间谍看魔典：座位、角色、标记由程序写', async () => {
  const on = more(c('间谍', 'minion', 49, 69, '每个夜晚，你能查看魔典。你可能会被当作善良阵营、镇民角色或外来者角色。'))
  const d = desk(['占卜师', '间谍', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e) => (e.k === 'wake' && e.role === '间谍' ? [{ do: 'tell', seat: 2, grimoire: true }] : []),
    (g) => { Object.assign(g.seats[6], { role: '酒鬼' }) }, undefined, { on })
  await d.t.start(); await d.toDay()
  const text = viewOf(d.g, 1).mine.flatMap((e) => (e.k === 'told' ? [e.text] : [])).at(-1)!
  expect(text.split('\n').length).toBe(9)
  expect(text).toContain('7号 酒鬼（以为自己是士兵）')
  expect(JSON.stringify(viewOf(d.g, 2))).not.toContain('以为自己是')
})

const summoner = c('召唤师', 'minion', 17, 5, '你会得知三个伪装。在第三个夜晚，你要选择一名玩家：他变成你选择的一个邪恶恶魔。[无恶魔在场]')
test('召唤师：开局没有恶魔，召唤以后照一般规则判胜负；邪恶都死了善良获胜', async () => {
  const on = more(summoner), bag = ['占卜师', '召唤师', '厨师', '僧侣', '贞洁者', '守鸦人', '士兵', '共情者']
  const ai: AI = async (q) => (q.kind === 'bag' ? JSON.stringify({ bag, extras: [], why: '' }) : JSON.stringify({ bluffs: ['猎手', '博学者', '圣徒'], marks: [] }))
  const g = await dealGame(ai, on, on.characters.map(guessPlan), 8, seeded(120))
  expect(g).toMatchObject({ odd: true, bluffs: ['猎手', '博学者', '圣徒'] })
  const d = desk(bag, () => [], (x) => { x.odd = true }, undefined, { on })
  await d.t.start(); await d.toDay()
  expect(standing(d.g)).toBeNull()
  d.g.seats[1].alive = false
  expect(standing(d.g)).toBe('good')
  d.g.seats[1].alive = true
  apply(d.g, [{ do: 'role', seat: 4, role: '小恶魔', side: 'evil', tell: true }])
  expect(d.g.odd).toBe(false)
  d.g.seats[4].alive = false
  expect(standing(d.g)).toBe('good')
})

test('失忆者的能力由说书人写，漏了要重写；炼金术士开局就知道自己有哪个爪牙的能力', async () => {
  const on = more(c('失忆者', 'townsfolk', 0, 0, '你不知道你的能力。每个白天，你可以询问说书人一次来猜测你的能力，你会得知你的猜测有多准确。'), c('炼金术士', 'townsfolk', 0, 0, '你拥有一个爪牙角色的能力。当你使用该能力时，说书人可能会要求你重新选择。'))
  let n = 0
  const ai: AI = async (q) => {
    if (q.kind === 'bag') return JSON.stringify({ bag: ['失忆者', '投毒者', '厨师', '炼金术士', '小恶魔', '守鸦人', '士兵', '共情者'], extras: [], why: '' })
    n++
    const at = (role: string) => Number(new RegExp(`(\\d+)号：${role}`).exec(q.messages[0].text)![1])
    return JSON.stringify({ bluffs: ['猎手', '贞洁者', '博学者'], gains: [{ seat: at('炼金术士'), role: '投毒者' }], ...(n > 1 ? { abilities: [{ seat: at('失忆者'), text: '每个夜晚，你会得知一名玩家今晚有没有醒来。' }] } : {}) })
  }
  const g = await dealGame(ai, on, on.characters.map(guessPlan), 8, seeded(120))
  expect(n).toBe(2)
  const lost = g.seats.findIndex((s) => s.role === '失忆者'), alch = g.seats.findIndex((s) => s.role === '炼金术士')
  expect(g.seats[lost].ability).toContain('有没有醒来')
  expect(g.seats[alch].gains).toEqual(['投毒者'])
  const d = desk(g.seats.map((s) => s.card), () => [], (x) => { x.seats[lost].ability = g.seats[lost].ability; x.seats[alch].gains = ['投毒者'] }, undefined, { on })
  await d.t.start()
  expect(d.g.wait?.t === 'answer' && [alch, g.seats.findIndex((s) => s.role === '投毒者')].includes(d.g.wait.asks[0].seat)).toBe(true)
  await d.toDay()
  // 失忆者每晚交给 AI 看，但他看不到自己的能力是什么
  expect(d.asked.some((e) => e.k === 'wake' && e.seat === lost)).toBe(true)
  expect(JSON.stringify(viewOf(d.g, lost))).not.toContain('有没有醒来')
  expect(became(d, alch)).toMatchObject([{ gain: '投毒者' }])
})

test('重力不在场：等所有人行动完再问恶魔，阻止死亡并变成重力', async () => {
  const on = more(c('重力', 'demon', 0, 26, '每个夜晚*，你要选择两名玩家：他们死亡。如果你不在场，恶魔可以阻止当晚全部死亡，变为重力。[一名爪牙失去能力]'))
  const d = desk(table8, (e, g) => {
    if (e.k === 'wake' && e.role === '重力') return g.n === 1 ? [] : [{ do: 'ask', seat: 5, ask: { options: ['阻止', '不阻止'], line: '是否阻止今晚的死亡并变成重力' } }]
    if (e.k === 'answers') return e.items[0].reply.option === '阻止' ? [{ do: 'revive', seat: 7 }, { do: 'role', seat: 5, role: '重力' }] : []
    return kills(e)
  }, undefined, undefined, { on })
  await d.t.start()
  expect(offstage(d.g)).toEqual(['重力'])
  await d.toDay(); await d.open(); await d.wait(NOMS_GAP)
  while (d.g.wait?.t === 'answer' && !d.g.wait.asks[0].ask.options) await d.reply(d.g.wait.asks[0].seat, { seats: d.g.wait.asks[0].role === '小恶魔' ? [6] : [2, 3].slice(0, d.g.wait.asks[0].ask.count) })
  expect(d.g.seats[6].alive).toBe(false)
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 4 }] })
  await d.reply(4, { option: '阻止' })
  // 今晚没有人死，重力明晚才行动，也不再算不在场
  expect(d.g).toMatchObject({ phase: 'day', n: 2 })
  expect(d.g.seats.every((s) => s.alive)).toBe(true)
  expect(viewOf(d.g, 0).log.findLast((e) => e.k === 'dawn')).toMatchObject({ dead: [] })
  expect(d.g.seats[4].role).toBe('重力'); expect(offstage(d.g)).toEqual([])
})

test('夜里有事的特殊规则也叫；做不到的特殊规则列出来', async () => {
  const on: Script = { ...script, rules: [{ name: '暴风捕手', text: '游戏开始时，宣布一个善良角色。如果该角色在场，他只能死于处决，但所有邪恶玩家会在首个夜晚得知他是哪一名玩家。', night: [3, 0] }, { name: '决斗环节', text: '每个白天，两名玩家掷骰子决斗。' }] }
  const d = desk(table8, () => [], undefined, undefined, { on })
  await d.t.start()
  expect(d.asked[0]).toMatchObject({ k: 'wake', seat: -1, role: '暴风捕手' })
  expect(d.sent[0][0]).toContain('他只能死于处决')
  const read = readPlans({ roles: [], rules_cannot: ['决斗环节', '没有这条'] }, on, plans)
  expect(read.filter((p) => p.cannot).map((p) => p.role)).toEqual(['洗脑师', '决斗环节'])
})

test('暴乱：被提名的人立刻死亡，不发言也不投票，接着提名', async () => {
  const d = desk(table8, (e) => (e.k === 'nominate' ? [{ do: 'die', seat: e.to + 1 }, { do: 'noVote' }] : []), (g) => { g.plans = g.plans.map((p) => (p.role === '小恶魔' ? { ...p, on: ['nominate'] } : p)) })
  await d.t.start(); await d.toDay(); await d.open()
  expect(await d.go({ t: 'nominate', from: 0, to: 2 })).toBeNull()
  expect(d.g.wait?.t).toBe('noms'); expect(d.g.seats[2].alive).toBe(false)
  expect(await d.go({ t: 'nominate', from: 3, to: 5 })).toBeNull()
  expect(d.g.wait?.t).toBe('noms')
  expect(d.g.log.some((e) => e.k === 'vote')).toBe(false)
})

test('街头风琴手：别人看不到谁举手、几票、谁在处决台上，结束后才公开', async () => {
  const on = more(c('街头风琴手', 'minion', 0, 0, '所有玩家在投票时闭眼，且票数会秘密统计。每个夜晚，你可以选择让自己醉酒直到下个黄昏。'))
  const d = desk(['占卜师', '街头风琴手', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], () => [], (g) => { g.seats[7].alive = g.seats[7].seen = false }, undefined, { on })
  await d.t.start(); await d.toDay(); await d.open()
  await d.go({ t: 'nominate', from: 0, to: 3 }); await d.go({ t: 'spoken', seat: 0 }); await d.go({ t: 'spoken', seat: 3 })
  for (const seat of [0, 1, 2, 5, 7]) await d.go({ t: 'hand', seat, up: true })
  expect(viewOf(d.g, 6).vote).toMatchObject({ hands: [], secret: true })
  expect(viewOf(d.g, 0).vote?.hands).toEqual([0])
  await d.wait(VOTE_LEAD + VOTE_STEP * 8 + VOTE_TAIL)
  const seen = viewOf(d.g, 6)
  expect(seen.block).toBe('secret')
  expect(seen.log.findLast((e) => e.k === 'vote')).toMatchObject({ voters: [], ghosts: [], count: 0, secret: true })
  // 死人票用掉了也只有他自己知道
  expect(seen.seats[7].ghost).toBe(true); expect(viewOf(d.g, 7).seats[7].ghost).toBe(false)
  await d.wait(NOMS_GAP)
  expect(d.g.seats[3].alive).toBe(false)
  d.g.over = { side: 'good', seats: [] }
  expect(viewOf(d.g, 6).log.findLast((e) => e.k === 'vote')).toMatchObject({ voters: [5, 7, 0, 1, 2], count: 5 })
})

test('配板人数对不上、放了两张一样的，问一次；酒鬼不放进去、写了会改人数的不问', () => {
  const seven = ['占卜师', '厨师', '僧侣', '士兵', '共情者', '投毒者', '小恶魔']
  expect(reviewBag(script, seven, [], 7)).toEqual([])
  expect(reviewBag(script, [...seven.slice(0, 4), '圣徒', '投毒者', '小恶魔'], [], 7).length).toBe(1)
  expect(reviewBag(script, [...seven.slice(0, 4), '占卜师', '投毒者', '小恶魔'], [], 7).join()).toContain('占卜师 放了不止一张')
  // 九人局有两个外来者的位置，酒鬼手里是镇民牌
  expect(reviewBag(script, [...seven, '守鸦人', '圣徒'], [], 9)).toEqual([])
  const baron = more(c('男爵', 'minion', 0, 0, '会有额外的外来者在场。[+2外来者]'))
  expect(reviewBag(baron, ['占卜师', '厨师', '僧侣', '圣徒', '管家', '男爵', '小恶魔'], [], 7)).toEqual([])
})

test('做不到的角色：要听的、要看现场的；猜拳、问说书人的能带', () => {
  const list = [
    c('歌伶', 'townsfolk', 0, 0, '每局游戏限一次，在白天时，你可以提议所有玩家观看你的演出，并从同意参加的玩家中选择你的观众。如果恶魔成为了观众，你会在当晚死亡。'),
    c('谜语人', 'townsfolk', 0, 0, '如果白天有玩家对你的公开提问保持沉默或拒绝回答，他可能会在当晚死亡。'),
    c('送报童', 'townsfolk', 0, 0, '每个白天，你可以私下询问说书人以得知一条“新闻”，如果你公开宣读了该“新闻”，当天晚上你会得知它是否正确。'),
    c('将军', 'townsfolk', 0, 0, '每个夜晚，你会得知说书人认为哪个阵营更有优势：善良、邪恶或均势。'),
    c('艺术家', 'townsfolk', 0, 0, '每局游戏限一次，你可以在白天时私下询问说书人一个是非问题，你会得知该问题的答案。'),
    c('造谣者', 'townsfolk', 0, 1, '每个白天，你可以公开发表一个声明。如果该声明正确，在当晚会有一名玩家死亡。'),
  ]
  expect(cannotRoles({ ...script, characters: list })).toEqual(['歌伶', '谜语人', '送报童'])
  expect(guessPlan(list[4])).toMatchObject({ day: 'private', dayAsk: { withNote: true } })
  expect(guessPlan(list[5])).toMatchObject({ day: 'public', dayAsk: { withNote: true } })
  expect(plans.find((p) => p.role === '博学者')).not.toHaveProperty('dayAsk')
})

/** 第一天讨论时，座位 0 申请，凑够 yes 个人同意（申请的人算一个） */
async function fiddling(yes: number, seat = 0) {
  const d = desk(table8, () => [])
  await d.t.start(); await d.toDay()
  expect(await d.go({ t: 'fiddle', seat })).toBeNull()
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => x !== seat).slice(0, yes - 1)) expect(await d.go({ t: 'poll', seat: i, ok: true })).toBeNull()
  return d
}

test('小提琴手：随时能申请，全体表决，没过半回到刚才的讨论，每人每天申请一次', async () => {
  const d = desk(table8, () => [])
  await d.t.start(); await d.toDay()
  await d.go({ t: 'ready', seat: 6, on: true })
  expect(viewOf(d.g, 0).fiddle).toBe('open')
  expect(await d.go({ t: 'fiddle', seat: 0 })).toBeNull()
  // 大家看到有人申请，不知道是谁；申请的人算同意
  expect(viewOf(d.g, 1).log.at(-1)).toMatchObject({ k: 'poll' })
  expect(JSON.stringify(viewOf(d.g, 1).log.at(-1))).not.toContain('seat')
  expect(viewOf(d.g, 1)).toMatchObject({ stage: 'poll', fiddle: 'wait', poll: { yes: 1, no: 0, need: 5, mine: undefined } })
  // 选了还能改；凑不够五个人了就结束
  await d.go({ t: 'poll', seat: 1, ok: false }); await d.go({ t: 'poll', seat: 1, ok: true })
  for (const seat of [2, 3, 4]) await d.go({ t: 'poll', seat, ok: false })
  expect(d.g.wait?.t).toBe('poll')
  await d.go({ t: 'poll', seat: 5, ok: false })
  expect(d.g.wait).toMatchObject({ t: 'talk', ready: [6] })
  expect(viewOf(d.g, 1).log.at(-1)).toMatchObject({ k: 'polled', yes: 2, ok: false })
  expect(await d.go({ t: 'fiddle', seat: 0 })).toBe('asked')
  expect([viewOf(d.g, 0).fiddle, viewOf(d.g, 3).fiddle]).toEqual(['asked', 'open'])
  expect(await d.go({ t: 'fiddle', seat: 3 })).toBeNull()
  expect(d.g.wait?.t).toBe('poll')
})

test('小提琴手：夜里申请的，天亮以后再问大家；提名间隙问的，没通过接着提名', async () => {
  const d = desk(table8, () => [])
  await d.t.start(); await d.toDay()
  await d.open()
  expect(d.g.wait?.t).toBe('noms')
  await d.go({ t: 'fiddle', seat: 2 })
  // 表决不限时，提名的倒计时不走
  await d.wait(NOMS_GAP * 9)
  expect(d.g.wait?.t).toBe('poll')
  expect(await d.go({ t: 'nominate', from: 0, to: 1 })).toBe('late')
  await d.go({ t: 'skip' })
  expect(d.g.wait?.t).toBe('noms'); expect(d.g.n).toBe(1)
  await d.wait(NOMS_GAP)
  expect(d.g.phase).toBe('night')
  expect(await d.go({ t: 'fiddle', seat: 2 })).toBeNull()
  expect(viewOf(d.g, 5)).toMatchObject({ stage: 'night', fiddle: 'wait' })
  await d.toDay()
  expect(d.g.wait).toMatchObject({ t: 'poll', votes: { 2: true } })
})

test('小提琴手：过半同意就启用，恶魔选对立阵营的，全体（死人也算）选谁获胜，票多的阵营赢，平票邪恶赢', async () => {
  for (const good of [5, 4]) {
    const d = await fiddling(4)
    d.g.seats[7].alive = d.g.seats[7].seen = false
    expect(await d.go({ t: 'poll', seat: 7, ok: true })).toBeNull()
    expect(viewOf(d.g, 0).log.slice(-2)).toMatchObject([{ k: 'polled', yes: 5, ok: true }, { k: 'fiddler' }])
    // 恶魔（5号）选人，选同阵营的不行；别人不知道在等谁
    expect(viewOf(d.g, 4).ask).toBeDefined(); expect(viewOf(d.g, 0).ask).toBeUndefined()
    expect(await d.reply(4, { seats: [1] })).toBe('side')
    // 恶魔慢慢选，不限时
    await d.wait(3600_000)
    expect(await d.reply(4, { seats: [2] })).toBeNull()
    expect(viewOf(d.g, 0).duel).toEqual({ seats: [2, 4], mine: undefined, done: 0 })
    // 对决开始以后不能再发动能力、再申请
    expect(await d.go({ t: 'act', seat: 0, role: '猎手', reply: { seats: [4], roles: [], text: '', option: '', skipped: false } })).toBe('late')
    expect(await d.go({ t: 'fiddle', seat: 3 })).toBe('late')
    expect(await d.go({ t: 'back', seat: 0, to: 3 })).toBe('who')
    // 选了还能改，不限时
    await d.go({ t: 'back', seat: 0, to: 4 })
    await d.wait(3600_000)
    for (let i = 0; i < 8; i++) { expect(d.g.over).toBeNull(); expect(await d.go({ t: 'back', seat: i, to: i < good ? 2 : 4 })).toBeNull() }
    expect(d.g.over?.side).toBe(good > 4 ? 'good' : 'evil')
    expect(d.g.log.findLast((e) => e.k === 'duelled')).toMatchObject({ voters: [expect.any(Array), expect.arrayContaining([7])] })
  }
})

test('小提琴手：恶魔不选、有人不表决，房主可以跳过等待', async () => {
  const d = await fiddling(5)
  expect(await d.go({ t: 'skip' })).toBeNull()
  expect(d.g.wait?.t).toBe('duel')
  const w = d.g.wait?.t === 'duel' ? d.g.wait.seats : [0, 0]
  expect(d.g.seats[w.find((s) => s !== 4)!].side).toBe('good')
  await d.go({ t: 'back', seat: 0, to: w.find((s) => s !== 4)! })
  expect(await d.go({ t: 'skip' })).toBeNull()
  expect(d.g.over?.side).toBe('good')
})

test('小提琴手：没有活着的恶魔时程序挑两个人，不露出来', async () => {
  const d = await fiddling(4)
  for (const s of d.g.seats) s.side = 'good'
  d.g.odd = true; d.g.seats[4].role = d.g.seats[4].card = '猎手'
  await d.go({ t: 'poll', seat: 7, ok: true })
  expect(d.g.wait).toMatchObject({ t: 'duel' })
  for (let i = 0; i < 8; i++) await d.go({ t: 'back', seat: i, to: d.g.wait?.t === 'duel' ? d.g.wait.seats[0] : 0 })
  expect(d.g.over?.side).toBe('good')
})

test('小提琴手：私信里说也行', async () => {
  const d = desk(table8, () => [], () => {}, () => JSON.stringify({ reply: '好的，白天讨论时会问大家', mistake: '', do: [{ do: 'fiddler' }] }))
  await d.t.start(); await d.toDay()
  await d.go({ t: 'dm', seat: 3, text: '太晚了，想用小提琴手结束' })
  await d.settle()
  expect(d.g.wait).toMatchObject({ votes: { 3: true } })
})

test('许愿的（巫师）做不到，失忆者可以', () => {
  expect(isUnable('每局游戏限一次，你可以向说书人许愿。如果愿望被实现，可能会伴随着代价和线索。')).toBe(true)
  // 镇民版的谜语人只是来听一条谜语，不用听他说话
  // 炸弹人用限时投票
  expect(isUnable('如果你被处决，除三名玩家以外的其他所有玩家均会死亡。倒数十声后，被最多玩家手指指着的玩家死亡。')).toBe(false)
  // 要看动作的做不到；公开猜测的玩家自己点“发动能力”，能做
  expect(isUnable('一名与你握手的玩家可能会醉酒直到明天黄昏。')).toBe(true)
  expect(isUnable('每局游戏限一次，说书人会在关于你的事情上打破规则。')).toBe(false)
  expect(isUnable('每个白天，你可以公开猜测每名玩家的角色：如果你都猜对了，你的阵营获胜。')).toBe(false)
  expect(isUnable('每个白天，你可以从说书人处得知一条谜语。谜语的谜底指向一个在场角色。')).toBe(false)
  expect(isUnable('你不知道你的能力是什么。每个白天你可以找说书人猜测一次，你会得知你的猜测有多准确。')).toBe(false)
})

const say = (ops: unknown[], g: Parameters<typeof readOps>[1], by = 0) => readOps({ ops, why: '' }, g, by, '').ops

test('普卡连着两晚选同一个人：先放新毒再解旧毒，新的还在；忘了放新的会被问', async () => {
  const { t } = desk(['普卡', '厨师', '僧侣', '投毒者', '士兵', '守鸦人', '共情者', '占卜师'], () => [], undefined, undefined, { on: more(c('普卡', 'demon', 30, 30, '每个夜晚，你要选择一名玩家：他中毒。上个因你的能力中毒的玩家会死亡并恢复健康。')) })
  const g = t.game
  g.phase = 'night'; g.n = 3
  const poison = { do: 'mark', seat: 5, mark: '普卡中毒', kind: 'impair', by: 1 }
  apply(g, say([poison], g))
  const next = trial(g, say([poison, { do: 'die', seat: 5 }, { do: 'unmark', seat: 5, mark: '普卡中毒' }], g))
  expect(next.seats[4]).toMatchObject({ alive: false, marks: [{ text: '普卡中毒' }] })
  const e: Event = { k: 'wake', seat: 0, role: '普卡', reply: { ...noReply, seats: [4] } }
  expect(review(g, e, say([{ do: 'die', seat: 5 }, { do: 'unmark', seat: 5, mark: '普卡中毒' }], g)).join()).toContain('这一次新下的还要不要放')
  expect(review(g, e, say([poison, { do: 'die', seat: 5 }, { do: 'unmark', seat: 5, mark: '普卡中毒' }], g))).toEqual([])
})

test('分出胜负时，死的人那一刻醉酒中毒，会告诉 AI；改了一般结果的再问一次', async () => {
  const d = desk(table8, (e) => (e.k === 'execute' ? [{ do: 'unmark', seat: 5, mark: '中毒' }, { do: 'execute', seat: 5 }] : e.k === 'win' ? [{ do: 'win', side: 'evil' }] : []))
  await d.t.start(); await d.toDay()
  d.g.seats[4].marks.push(mark({}))
  await d.open(); await d.vote(0, 4, [0, 1, 2, 3, 5])
  await d.wait(NOMS_GAP)
  const last = d.g.rulings.findLast((r) => r.event.k === 'win')!
  expect(last.event).toMatchObject({ side: 'good', ill: [{ seat: 4, mark: '中毒' }] })
  expect(last.asked.join()).toContain('5号 小恶魔（中毒）')
})

test('博学者：真的、醉酒的给内容，邪恶玩家拿到恶魔伪装的给，别人不给；编号写成 1. 2.', () => {
  const g = desk(table8).t.game
  g.bluffs = ['博学者', '士兵', '洗衣妇']
  const ask = (seat: number, text: string, info = true) => review(g, { k: 'consult', seat, role: '博学者', reply: noReply }, say([{ do: 'tell', seat: seat + 1, text, info }], g))
  expect(consults(g, 0, '博学者')).toBe('no')
  expect(ask(0, '1. 1号和2号里有恶魔\n2. 3号是外来者')).toHaveLength(1)
  expect(ask(0, '你没有博学者的能力', false)).toEqual([])
  expect(consults(g, 4, '博学者')).toBe('bluff')
  expect(ask(4, '1. 1号和2号里有恶魔\n2. 3号是外来者', false)).toEqual([])
  expect(ask(4, '1. 甲\n2. 乙\n这两条都是假的', false)).toHaveLength(1)
  g.seats[0].gains.push('博学者')
  expect(consults(g, 0, '博学者')).toBe('own')
  expect(plainList('①恶魔和外来者相邻；②恰好两名邪恶玩家相邻')).toBe('1. 恶魔和外来者相邻\n2. 恰好两名邪恶玩家相邻')
  expect(plainList('1. 甲；2. 乙')).toBe('1. 甲\n2. 乙')
  expect(plainList('3号；2、5号')).toBe('3号；2、5号')
})

test('传奇角色开局当众公布；要玩家自己来用的特殊规则能在白天发动', async () => {
  const s: Script = { ...script, rules: [{ name: '公爵夫人', text: '每个白天，三名玩家可以一起拜访你。', fabled: true }, { name: '猎手&小恶魔', text: '相克' }] }
  const read = readPlans({ roles: [], rules_day: [{ role: '公爵夫人', day: 'private', dayAsk: { seats: 2, line: '选择一起拜访的另外两名玩家' }, note: '' }, { role: '没有的', day: 'private' }] }, s, plans)
  expect(read.slice(plans.length)).toMatchObject([{ role: '公爵夫人', day: 'private', dayAsk: { count: 2 }, cannot: false }])
  const d = desk(table8, () => [], undefined, undefined, { on: s })
  d.g.plans = read
  await d.t.start()
  expect(viewOf(d.g, 3).log).toContainEqual(expect.objectContaining({ k: 'say', text: '传奇、奇遇角色：公爵夫人在场' }))
  await d.toDay()
  expect(await d.go({ t: 'consult', seat: 0, role: '公爵夫人', reply: { ...noReply, seats: [1, 2] } })).toBeNull()
  expect(d.asked.at(-1)).toMatchObject({ k: 'consult', role: '公爵夫人' })
})

test('写进剧本的传奇、奇遇角色默认在场，只有做不到的不在场：不在场的整局当作没有，说书人要当众说的写在规则后面', async () => {
  const s: Script = { ...script, rules: [
    { name: '哨兵', text: '初始设置时，可能会额外增加或减少一个外来者。', fabled: true }, { name: '探戈', text: '指定两个角色。', fabled: true },
    { name: '圣洁之魂', text: '邪恶玩家的总数最多能多一名。', fabled: true }, { name: '天使', text: '对新玩家的死亡负最大责任的人，可能会遭遇一些不好的事情。', fabled: true }, { name: '某某', text: '剧本作者。', fabled: true }, { name: '猎手&小恶魔', text: '相克' }] }
  const said = [{ name: '哨兵', on: false }, { name: '探戈', on: true, say: '1号的朋友' }, { name: '圣洁之魂', on: false }, { name: '天使', on: false, cannot: true }, { name: '某某', skip: true }]
  const { list, bad } = readFabled(said, s)
  expect(bad).toEqual([])
  expect(list).toEqual([{ name: '哨兵', on: true }, { name: '探戈', on: true, say: '1号的朋友' }, { name: '圣洁之魂', on: true }, { name: '天使', on: false }])
  expect(withFabled(s, list).rules.map((r) => r.name)).toEqual(['哨兵', '探戈', '圣洁之魂', '猎手&小恶魔'])
  expect(withFabled(s, list).rules[1].text).toContain('1号的朋友')
  // 漏写的要再问，问不出来算在场
  expect(readFabled(said.slice(1), s)).toMatchObject({ bad: [expect.stringContaining('哨兵')], list: [{ name: '哨兵', on: true }, {}, {}, {}] })

  const out = s.characters.filter((x) => x.team === 'townsfolk' && !table8.includes(x.name)).slice(0, 3).map((x) => x.name)
  const g = await dealGame(async (q) => JSON.stringify(q.kind === 'bag' ? { bag: table8, extras: [], why: '', fabled: said } : { swaps: [], bluffs: out, why: '' }), s, s.characters.map(guessPlan), 8, seeded(120))
  expect(viewOf(g, 0).fabled).toEqual(list)
  expect(g.script.rules.map((r) => r.name)).toEqual(['哨兵', '探戈', '圣洁之魂', '猎手&小恶魔'])
})

test('能力没写次数的，同一天能一直来问；写了每个白天、每局一次的只能一次', async () => {
  const QUIXOTE = '一名玩家会被镇民玩家的能力当做恶魔角色（风车），即使你已死亡。你可以从说书人处得知风车是谁，然后风车会改为另一名玩家。'
  const on = more(c('堂吉诃德', 'outsider', 0, 0, QUIXOTE))
  expect(['堂吉诃德', '猎手', '博学者'].map((x) => onceADay(on, x))).toEqual([false, true, true])
  let at = 5
  const d = desk(['占卜师', '投毒者', '堂吉诃德', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e) => (e.k === 'consult' && e.role === '堂吉诃德' ? [{ do: 'tell', seat: 3, text: `${at++}号` }] : []), (g) => {
    g.plans = [...g.plans.filter((p) => p.role !== '堂吉诃德'), { role: '堂吉诃德', first: 'no', other: 'no', dead: 'always', day: 'private', on: [], note: '', unclear: false, cannot: false }]
  }, undefined, { on })
  await d.t.start(); await d.toDay()
  const ask = (seat = 2, role = '堂吉诃德') => d.go({ t: 'consult', seat, role, reply: noReply })
  expect(await ask()).toBeNull()
  expect(d.sent.at(-1)![0]).not.toContain('次来用')
  expect(await ask()).toBeNull()
  expect(d.sent.at(-1)![0]).toContain('这是他今天第 2 次来用')
  expect(viewOf(d.g, 2).mine.filter((e) => e.k === 'told').map((e) => e.k === 'told' && e.text)).toEqual(['5号', '6号'])
  // 同一个人还能再装别的角色，写了每个白天的照样一次
  expect(await ask(2, '博学者')).toBeNull()
  expect(await ask(2, '博学者')).toBe('used')
  // 一天最多十次，免得一直花房主的额度
  for (let i = d.g.day.used.length; i < MAIL_A_PHASE; i++) expect(await ask()).toBeNull()
  expect(await ask()).toBe('many')
})

test('没填内容的能力只写角色名', () => {
  expect(publicText({ i: 0, k: 'act', at: 'D1', seat: 0, role: '堂吉诃德', reply: noReply }, [])?.text).toBe('1号 公开发动 堂吉诃德')
  expect(publicText({ i: 0, k: 'act', at: 'D1', seat: 0, role: '猎手', reply: { ...noReply, seats: [4] } }, [])?.text).toBe('1号 公开发动 猎手：5号')
})

/** AI 交回一个动作：核对、执行、记下来 */
const act = (d: ReturnType<typeof desk>, op: object, by = -1) => {
  const { ops, bad } = readOps({ ops: [op] }, d.g, by, '')
  apply(d.g, ops)
  d.g.log.push(...ops.map((x) => ({ at: 'D1', time: 0, k: 'op' as const, op: x })))
  return { op: ops[0], bad }
}
const gainers = [
  c('食人族', 'townsfolk', 0, 0, '你拥有上个死于处决的玩家的能力。如果该玩家属于邪恶阵营，你中毒直到下个善良玩家死于处决。'),
  c('哲学家', 'townsfolk', 3, 3, '每局游戏限一次，在夜晚时，你可以选择一个善良角色：你获得该角色的能力。如果这个角色在场，他醉酒。'),
  c('变脸师', 'townsfolk', 0, 0, '每个白天，如果你“疯狂”地证明自己是一个善良角色（与之前不同），你可能会在当晚获得那个角色的能力，直到下个黄昏。'),
]

test('食人族得到能力：不告诉他，只留上个死于处决的那一个，轮到那个能力时照常叫他', async () => {
  const d = desk(['食人族', '哲学家', ...table8.slice(2)], () => [], undefined, undefined, { on: more(...gainers) })
  await d.t.start()
  // AI 写了要告诉也不告诉
  expect(act(d, { do: 'gain', seat: 1, role: '共情者', tell: true }).op).toMatchObject({ tell: false })
  act(d, { do: 'gain', seat: 1, role: '士兵', tell: false })
  expect(d.g.seats[0].gains).toEqual(['士兵'])
  expect(became(d, 0)).toEqual([])
  act(d, { do: 'gain', seat: 1, role: '共情者', tell: false })
  expect(rowsLeft({ ...d.g, woken: [], cursor: [0, -1] }).some((r) => r.seat === 0 && r.role === '共情者')).toBe(true)
  // 叫他行动时，手机上写的是他自己的牌
  d.g.wait = { t: 'answer', asks: [{ seat: 0, role: '共情者', ask: { seats: 1, may: false } }], answers: {}, then: { k: 'wake', seat: 0, role: '共情者' } } as never
  expect(viewOf(d.g, 0).ask?.role).toBe('食人族')
  expect(JSON.stringify(viewOf(d.g, 0).mine)).not.toMatch(/共情者|士兵/)
})

test('别的角色得到能力：告不告诉由 AI 定，漏写了打回去；有期限的到时候收回，也能提前收回', async () => {
  const d = desk(['变脸师', '哲学家', ...table8.slice(2)], () => [], undefined, undefined, { on: more(...gainers) })
  await d.t.start()
  // 漏写：打回去重写；一直不写的，只有自己选的、本来就会换牌的才告诉
  const left = act(d, { do: 'gain', seat: 1, role: '共情者' })
  expect(left.bad.join()).toContain('tell')
  expect(left.op).toMatchObject({ tell: false })
  expect(readOps({ ops: [{ do: 'gain', seat: 1, role: '士兵' }] }, d.g, 0, '变脸师').ops[0]).toMatchObject({ tell: true })
  expect(act(d, { do: 'gain', seat: 2, role: '占卜师' }).op).toMatchObject({ tell: true })
  // 说了的带上期限
  act(d, { do: 'gain', seat: 1, role: '士兵', tell: true, until: 'dusk' })
  expect(became(d, 0)).toMatchObject([{ gain: '士兵', until: 'dusk' }])
  expect(d.g.seats[0].gains).toEqual(['共情者', '士兵'])
  expire(d.g, 'dawn')
  expect(d.g.seats[0].gains).toEqual(['共情者', '士兵'])
  expire(d.g, 'dusk')
  expect(d.g.seats[0].gains).toEqual(['共情者'])
  // 不知道自己有的，收回也不告诉
  expect(act(d, { do: 'lose', seat: 1, role: '共情者', tell: true }).op).toMatchObject({ tell: false })
  expect(d.g.seats[0].gains).toEqual([])
  expect(act(d, { do: 'lose', seat: 1, role: '共情者' }).bad).toHaveLength(1)
  act(d, { do: 'lose', seat: 2, role: '占卜师', tell: true })
  expect(became(d, 1)).toMatchObject([{ gain: '占卜师' }, { lose: '占卜师' }])
})

test('死了的人每天只能公开发动一次，私下来问不算，活着的不受影响', async () => {
  const on = more(c('杀手', 'townsfolk', 0, 0, '每局游戏限一次，你可以在白天时公开选择一名玩家：如果他是恶魔，他死亡。'))
  const d = desk(table8, (e) => (e.k === 'act' ? [{ do: 'say', text: '没有事情发生' }] : e.k === 'consult' ? [{ do: 'tell', seat: e.seat + 1, text: '信息' }] : []), undefined, undefined, { on })
  await d.t.start(); await d.toDay()
  Object.assign(d.g.seats[3], { alive: false, seen: false })
  const r = { ...noReply, seats: [4] }
  expect(await d.go({ t: 'consult', seat: 3, role: '博学者', reply: noReply })).toBeNull()
  expect(await d.go({ t: 'act', seat: 3, role: '猎手', reply: r })).toBeNull()
  expect(await d.go({ t: 'act', seat: 3, role: '杀手', reply: r })).toBe('ghost')
  expect(await d.go({ t: 'act', seat: 5, role: '猎手', reply: r })).toBeNull()
  expect(await d.go({ t: 'act', seat: 5, role: '杀手', reply: r })).toBeNull()
  // 每次判定都记下用了多久
  expect(d.g.rulings.filter((x) => x.event.k !== 'setup').every((x) => typeof x.ms === 'number')).toBe(true)
  // 第二天又能用一次
  await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  expect(await d.go({ t: 'act', seat: 3, role: '杀手', reply: r })).toBeNull()
})

test('只有首个白天能用的能力，天亮时私下告诉本人：只说一次，中途变成的从第二天算，没告诉他的不说', async () => {
  const juggle = '在你的首个白天，你可以公开猜测任意玩家的角色最多五次。在当晚，你会得知猜测正确的角色数量。'
  const on = more(c('杂耍艺人', 'townsfolk', 0, 61, juggle), c('捣蛋鬼', 'outsider', 0, 0, '在你的首个夜晚与首个白天，镇民玩家的能力一定会产生错误信息。'))
  // 1号是酒鬼，以为自己是杂耍艺人；第二夜 7号变成杂耍艺人，8号得到能力但没告诉他
  const d = desk(['杂耍艺人', '投毒者', '捣蛋鬼', '僧侣', '小恶魔', '守鸦人', '士兵', '圣徒'], (e, g) => (e.k === 'wake' && e.role === '投毒者' && g.n === 2
    ? [{ do: 'role', seat: 7, role: '杂耍艺人' }, { do: 'gain', seat: 8, role: '杂耍艺人', tell: false }] : []), (g) => { g.seats[0].role = '酒鬼' }, undefined, { on })
  await d.t.start(); await d.toDay()
  const told = (seat: number) => viewOf(d.g, seat).mine.flatMap((e) => (e.k === 'told' && e.text.includes('只能在今天') ? [`${e.at} ${e.text}`] : []))
  const all = () => d.g.seats.map((_, i) => told(i))
  expect(all()).toEqual([['D1 杂耍艺人的能力只能在今天使用'], [], [], [], [], [], [], []])
  await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  expect(d.g.n).toBe(2)
  expect(all()).toEqual([['D1 杂耍艺人的能力只能在今天使用'], [], [], [], [], [], ['D2 杂耍艺人的能力只能在今天使用'], []])
})

test('几条相克都叫灯神：各说各的，不都写成第一条', async () => {
  const s: Script = { ...script, rules: [1, 2, 3].map((n) => ({ name: '灯神', text: `规则${n}`, fabled: true as const })) }
  const said = [1, 2, 3].map((n) => ({ name: '灯神', on: true, say: `相克${n}。` }))
  const { list, bad } = readFabled(said, s)
  expect([bad, list.map((f) => f.say)]).toEqual([[], ['相克1。', '相克2。', '相克3。']])
  expect(withFabled(s, list).rules.map((r) => r.text)).toEqual(['规则1（开局已公布：相克1。）', '规则2（开局已公布：相克2。）', '规则3（开局已公布：相克3。）'])
  // 只写了一条的，别的也在场，不用再问
  expect(readFabled(said.slice(0, 1), s)).toEqual({ bad: [], list: [{ name: '灯神', on: true, say: '相克1。' }, { name: '灯神', on: true, no: 1 }, { name: '灯神', on: true, no: 2 }] })
  const d = desk(table8, undefined, (g) => { g.fabled = list }, undefined, { on: s })
  await d.t.start()
  expect(viewOf(d.g, 3).log).toContainEqual(expect.objectContaining({ k: 'say', text: '传奇、奇遇角色：灯神在场。灯神：相克1。灯神：相克2。灯神：相克3' }))
})
