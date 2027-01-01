// 没有邪恶玩家的局（无神论者）、中途加入的旅行者、流放、真心人
import { expect, test } from 'vitest'
import { seatPerf } from '../net/playMetrics'
import { NOMS_GAP, withTalk } from './engine'
import { finalOf, saveOf } from './record'
import { reviewBag } from './setup'
import { atheist, canJoin, cannotRoles, exileNeed, standing } from './table'
import { c, desk, script, table8 } from './desk.test-helper'
import { canTravel, isUnable } from './unable'
import { inputFrom, publicState } from './public'
import { noReply, type Event, type Game, type Script } from './types'
import { viewOf } from './view'

const more = (...add: Script['characters']): Script => ({ ...script, characters: [...script.characters, ...add] })
const ATHEIST = c('无神论者', 'townsfolk', 0, 0, '说书人可以打破游戏规则。如果说书人被处决，善良阵营获胜，即使你已死亡。[无邪恶角色在场]')
const TRUTH = c('真心人', 'townsfolk', 0, 0, '在你的首个白天，你可以邀请说书人见证你与一名玩家互通角色，随后你会私下得知是否有人说谎。')
const guests = [
  c('官员', 'traveler', 1, 1, '每个夜晚，你要选择除你以外的一名玩家：明天白天，他的投票算作三票。'),
  c('枪手', 'traveler', 0, 0, '每个白天，当首次投票被统计后，你可以选择一名刚投过票的玩家：他死亡。'),
  c('替罪羊', 'traveler', 0, 0, '如果你的阵营的一名玩家被处决，你可能会代替他被处决。'),
]
const party: Script = { ...script, travelers: guests }
const kills = (e: Event, g: Game) => (e.k === 'wake' && e.role === '小恶魔' && g.n > 1 && e.reply ? e.reply.seats.map((s) => ({ do: 'die', seat: s + 1 })) : [])
/** 来的人都给官员，side 是给哪边 */
const host = (side: 'good' | 'evil', role = '官员') => (e: Event, g: Game) => (e.k === 'join'
  ? JSON.stringify({ role, side, first: { seats: 1, line: '选择一名玩家' }, other: { seats: 1, line: '选择一名玩家' }, dead: 'no', day: 'no', on: [], note: '他举手一次算三票。', why: '人多', ops: [] }) : kills(e, g))
const goodTable = ['无神论者', '占卜师', '厨师', '僧侣', '猎手', '守鸦人', '士兵', '共情者']
test('无神论者：每晚轮到说书人装成恶魔，首夜不杀；处决说书人善良获胜', async () => {
  const d = desk(goodTable, (e, g) => (e.k === 'wake' && e.role === '无神论者' && g.n === 2 ? [{ do: 'die', seat: 7 }] : []), undefined, undefined, { on: more(ATHEIST) })
  expect(atheist(d.g)).toBe('无神论者')
  await d.t.start()
  const mine = () => d.asked.filter((e) => e.k === 'wake' && e.role === '无神论者')
  expect(mine()).toMatchObject([{ seat: -1 }])
  await d.toDay()
  expect(d.g.wait?.t).toBe('talk')
  await d.open(); await d.wait(NOMS_GAP); await d.toDay()
  expect(mine()).toHaveLength(2)
  expect(d.g.seats[6].alive).toBe(false)
  await d.open(); await d.vote(0, -1, [0, 1, 2, 3]); await d.wait(NOMS_GAP)
  expect(d.g.over).toEqual({ side: 'good', seats: [0, 1, 2, 3, 4, 5, 6, 7] })
  expect(viewOf(d.g, 0).log.map((e) => e.k)).toContain('executed')
})

test('无神论者：没有醉酒中毒也能给假信息，只剩两个人活着就输', async () => {
  const d = desk(goodTable, (e) => (e.k === 'wake' && e.role === '占卜师' ? [{ do: 'tell', seat: 2, text: '有', info: true, fake: true }] : []), undefined, undefined, { on: more(ATHEIST) })
  await d.t.start(); await d.toDay()
  expect(d.sent.some((s) => s.length > 1)).toBe(false)
  expect(standing(d.g)).toBeNull()
  d.g.seats.forEach((s, i) => { s.alive = i < 2 })
  expect(standing(d.g)).toBe('evil')
})

test('没有无神论者时处决说书人，邪恶获胜；AI 写反了会追问', async () => {
  const d = desk(table8, (e, _g, turn) => (e.k === 'execute' && e.seat < 0 ? [{ do: 'win', side: turn === 1 ? 'good' : 'evil' }] : []), undefined, undefined, { on: more(ATHEIST) })
  await d.t.start(); await d.toDay(); await d.open()
  await d.vote(0, -1, [0, 1, 2, 3]); await d.wait(NOMS_GAP)
  expect(d.g.over?.side).toBe('evil')
  expect(d.sent.at(-1)![2]).toContain('应该是邪恶获胜')
})

test('无神论者在场时不能配爪牙和恶魔', () => {
  const on = more(ATHEIST)
  expect(reviewBag(on, ['无神论者', '占卜师', '厨师', '僧侣', '猎手'], [], 5)).toEqual([])
  expect(reviewBag(on, ['无神论者', '占卜师', '厨师', '投毒者', '小恶魔'], [], 5).join()).toContain('没有邪恶角色')
})

test('真心人能开：选一个人来问，说书人分别问两个人', async () => {
  expect(isUnable(TRUTH.ability)).toBe(false)
  expect(cannotRoles(more(TRUTH))).not.toContain('真心人')
  expect(cannotRoles(more({ ...TRUTH, ability: '在你的首个白天，你可以邀请说书人见证你与一名玩家互通角色，说书人会秘密告诉你是否有人说谎。' }))).not.toContain('真心人')
  const d = desk(['真心人', '投毒者', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者'], (e) => {
    if (e.k === 'consult') return [0, 2].map((s) => ({ do: 'ask', seat: s + 1, ask: { roles: 1, line: '你告诉对方的角色' } }))
    if (e.k === 'answers' && e.about.k === 'consult') return [{ do: 'tell', seat: 1, text: '有人说谎', info: true, fake: false }]
    return []
  }, undefined, undefined, { on: more(TRUTH) })
  await d.t.start(); await d.toDay()
  expect(await d.go({ t: 'consult', seat: 0, role: '真心人', reply: noReply })).toBe('count')
  expect(await d.go({ t: 'consult', seat: 0, role: '真心人', reply: { ...noReply, seats: [2] } })).toBeNull()
  expect(d.g.wait).toMatchObject({ t: 'answer', asks: [{ seat: 0 }, { seat: 2 }] })
  await d.reply(0, { roles: ['真心人'] }); await d.reply(2, { roles: ['士兵'] })
  expect(viewOf(d.g, 0).mine.at(-1)).toMatchObject({ k: 'told', text: '有人说谎' })
  expect(d.g.wait?.t).toBe('talk')
})

test('中途加入：坐在最后面，角色公开、阵营只有自己知道，当晚起照处理方式叫他', async () => {
  const d = desk(table8, host('good'), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay()
  expect(canJoin(d.g)).toBe(true)
  expect(await d.go({ t: 'join', seat: 8 })).toBeNull()
  expect(d.g.seats[8]).toMatchObject({ role: '官员', card: '官员', side: 'good', traveler: true, alive: true })
  expect(d.g.joins).toBeUndefined()
  expect(d.g.wait?.t).toBe('talk')
  const other = viewOf(d.g, 0), own = viewOf(d.g, 8)
  expect(other.seats[8].traveler).toBe('官员')
  expect(other.log.find((e) => e.k === 'join')).toMatchObject({ seat: 8, role: '官员' })
  expect(JSON.stringify(other)).not.toContain('"side"')
  expect(own).toMatchObject({ card: '官员', side: 'good' })
  expect(own.mine).toMatchObject([{ k: 'joined', side: 'good' }])
  expect(publicState(other).alive).toHaveLength(9)
  // 提名开始要的人数跟着变，当晚轮到他选人
  await d.open(); await d.wait(NOMS_GAP)
  expect(d.g.phase).toBe('night')
  const called: string[] = []
  while (d.g.phase === 'night' && d.g.wait?.t === 'answer') { const a = d.g.wait.asks[0]; called.push(`${a.seat}${a.role}`); await d.reply(a.seat, { seats: [2, 3].slice(0, a.ask.count) }) }
  expect(called).toContain('8官员')
})

test('夜里来的人等天亮再发角色；等的时候看到的和旁观一样', async () => {
  const d = desk(table8, host('evil'), undefined, undefined, { on: party })
  await d.t.start()
  expect(await d.go({ t: 'join', seat: 9 })).toBe('who')
  expect(await d.go({ t: 'join', seat: 8 })).toBeNull()
  expect(await d.go({ t: 'join', seat: 9 })).toBeNull()
  expect(await d.go({ t: 'unjoin', seat: 9 })).toBeNull()
  expect(d.g.joins).toBe(1)
  expect(viewOf(d.g, 8)).toMatchObject({ joining: true, mine: [] })
  expect(viewOf(d.g, 8).card).toBeUndefined()
  await d.toDay()
  expect(d.g.seats).toHaveLength(9)
  // 邪恶的旅行者知道恶魔，不知道爪牙
  expect(viewOf(d.g, 8).mine).toMatchObject([{ k: 'joined', side: 'evil' }, { k: 'told', text: '恶魔是 5号' }])
  expect(d.g.over).toBeNull()
})

test('AI 给的角色不在名单里、阵营没写：追问，还不行就给随机抽的第一个、善良', async () => {
  const d = desk(table8, (e, g) => (e.k === 'join' ? '{"role":"小恶魔"}' : kills(e, g)), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay(); await d.go({ t: 'join', seat: 8 })
  expect(d.sent.at(-1)!.length).toBeGreaterThan(1)
  expect(guests.map((x) => x.name)).toContain(d.g.seats[8].role)
  expect(d.g.seats[8].side).toBe('good')
})

test('流放：死了的也能发起、也算一票，全体一半同意就死，没有死人票，不影响处决', async () => {
  const d = desk(table8, host('good'), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay(); await d.go({ t: 'join', seat: 8 })
  d.g.seats[3].alive = d.g.seats[3].seen = false
  expect(exileNeed(d.g)).toBe(5)
  expect(await d.go({ t: 'nominate', from: 0, to: 8 })).toBe('late')
  expect(await d.go({ t: 'exile', seat: 0, to: 2 })).toBe('who')
  expect(viewOf(d.g, 0).exiles).toEqual([8])
  expect(await d.go({ t: 'exile', seat: 3, to: 8 })).toBeNull()
  expect(viewOf(d.g, 0)).toMatchObject({ stage: 'exile', exile: { from: 3, to: 8, yes: 1, need: 5 } })
  for (const seat of [0, 1, 2]) await d.go({ t: 'poll', seat, ok: true })
  expect(d.g.wait?.t).toBe('exile')
  await d.go({ t: 'poll', seat: 5, ok: true })
  expect(d.g.wait?.t).toBe('talk')
  expect(d.g.seats[8]).toMatchObject({ alive: false, seen: false, ghost: false })
  expect(d.g.seats[3].ghost).toBe(true)
  expect(d.g.day.executed).toBeNull()
  expect(viewOf(d.g, 0).deaths.find((x) => x.seat === 8)).toMatchObject({ cause: 'exiled' })
  // 提名阶段不能提名旅行者
  await d.open()
  expect(await d.go({ t: 'nominate', from: 0, to: 8 })).not.toBeNull()
  expect(await d.go({ t: 'nominate', from: 0, to: 1 })).toBeNull()
})

test('流放没通过：一天只能对他发起一次，回到原来的阶段', async () => {
  const d = desk(table8, host('good'), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay(); await d.go({ t: 'join', seat: 8 }); await d.open()
  expect(d.g.wait?.t).toBe('noms')
  await d.go({ t: 'exile', seat: 0, to: 8 })
  for (const seat of [1, 2, 3, 4]) await d.go({ t: 'poll', seat, ok: false })
  expect(d.g.wait?.t).toBe('exile')
  await d.go({ t: 'poll', seat: 5, ok: false })
  expect(d.g.wait?.t).toBe('noms')
  expect(d.g.seats[8].alive).toBe(true)
  expect(viewOf(d.g, 0).exiles).toEqual([])
  expect(await d.go({ t: 'exile', seat: 1, to: 8 })).toBe('exiled')
  // 当天看得到结果，天黑就清掉；加入的那条一直留着
  await d.wait(NOMS_GAP)
  const kinds = viewOf(d.g, 0).log.map((e) => e.k)
  expect(kinds).toContain('join'); expect(kinds).not.toContain('exiled')
})

test('只剩两个人活着时旅行者不算；人太少、已经有五名旅行者时不能再加入', async () => {
  const d = desk(table8, host('good'), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay(); await d.go({ t: 'join', seat: 8 })
  d.g.seats.forEach((s, i) => { s.alive = [0, 4, 8].includes(i) })
  expect(standing(d.g)).toBe('evil')
  expect(canJoin(d.g)).toBe(false)
  expect(await d.go({ t: 'join', seat: 9 })).toBe('late')
})

test('判定到一半有人加入：重启后还在等', () => {
  const d = desk(table8, () => [], undefined, undefined, { on: party })
  const steady = JSON.parse(JSON.stringify(d.g)) as Game
  d.g.joins = 2
  expect(withTalk(steady, d.g).joins).toBe(2)
  // 存盘以后又给第一个人发了角色：读回来要重新给，两个人都还在等
  d.g.joins = 1; d.g.seats.push({ ...d.g.seats[0], traveler: true })
  expect(withTalk(steady, d.g).joins).toBe(2)
})

test('战绩：旅行者按说书人给的阵营算输赢，流放记成流放', async () => {
  const d = desk(table8, host('evil'), undefined, undefined, { on: party })
  await d.t.start(); await d.toDay(); await d.go({ t: 'join', seat: 8 })
  await d.go({ t: 'exile', seat: 0, to: 8 })
  for (const seat of [1, 2, 3, 5]) await d.go({ t: 'poll', seat, ok: true })
  await d.go({ t: 'end', side: 'evil' })
  const f = finalOf(d.g, 'x', d.g.seats.map((_, i) => `玩家${i + 1}`))!
  expect(f.results[8]).toBe(true)
  expect(f.roles![8]).toMatchObject({ name: '官员', evil: true, team: 'traveler' })
  const save = saveOf(d.g, 'x')
  expect(save.playersAssignedCharacters).toHaveLength(9)
  expect(save.allLogs.find((e) => e.type === 4)).toMatchObject({ exile: true })
  const p = seatPerf(f.game, 8, f.roles)
  expect(p.death).toBe('exiled')
  // 入场时定的阵营不算转阵营，流放不算提名
  expect(p.turned).toBeUndefined()
  expect(p.nominated).toBe(0)
})

test('哪些旅行者能用', () => {
  expect(guests.every((x) => canTravel(x.ability))).toBe(true)
  for (const ability of ['每个白天，你可以选择至多三对玩家交换座位。玩家不能离开座位私聊。', '只有你和死亡的玩家可以投票，且投票不需要使用投票标记。忽略票数需要过半的要求。', '如果你表现得很有趣，当天你不能被流放。', '只有说书人可以发起提名。每个白天说书人至少要提名一名你对立阵营的玩家。']) expect(canTravel(ability)).toBe(false)
})

test('手机发来的流放', () => {
  expect(inputFrom({ t: 'exile', to: 8 }, 2)).toEqual({ t: 'exile', seat: 2, to: 8 })
  expect(inputFrom({ t: 'exile', to: 'x' }, 2)).toBeNull()
  // 加入由中转按座位安排，手机不能直接发
  expect(inputFrom({ t: 'join' }, 8)).toBeNull()
  // 私信里点确认：座位按连线的人算，别人的编号写了也没用
  expect(inputFrom({ t: 'deal', seat: 5, id: 'o3', ok: true }, 2)).toEqual({ t: 'deal', seat: 2, id: 'o3', ok: true })
  expect(inputFrom({ t: 'deal', ok: true }, 2)).toBeNull()
})
