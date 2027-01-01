import { expect, test } from 'vitest'
import { seatPerf } from '../net/playMetrics'
import { gameTimeline } from '../net/timeline'
import { slimFinal } from '../net/playDetail'
import { contextFromSave, recapUser } from '../ai/recapPrompt'
import { isEvil } from '../game/rules'
import { makeCharacter } from '../game/types'
import { apply, expire } from './ops'
import { liveOf } from './live'
import { finalOf, saveOf } from './record'
import { blankGame, dealGame, makePlans } from './setup'
import { fakeAI, play, seeded } from './simulate'
import { guessPlan } from './table'
import { noReply, type Entry, type Game, type Mark, type Op, type Script } from './types'

const c = (name: string, team: string, ability: string, first = 0, other = 0) => makeCharacter({ id: name, name, team, ability, firstNightOrder: first, otherNightOrder: other })
const script: Script = {
  name: '测试剧本', infoOrder: [5, 8], rules: [],
  characters: [
    c('占卜师', 'townsfolk', '每个夜晚，你要选择两名玩家：你会得知他们之中是否有恶魔。', 38, 53),
    c('厨师', 'townsfolk', '在你的首个夜晚，你会得知场上邻座的邪恶玩家有多少对。', 36),
    c('贞洁者', 'townsfolk', '当你首次被提名时，如果提名你的玩家是镇民，他立刻被处决。'),
    c('士兵', 'townsfolk', '恶魔的负面能力对你无效。'), c('镇长', 'townsfolk', '如果只有三名玩家存活且白天没有人被处决，你的阵营获胜。'),
    c('共情者', 'townsfolk', '每个夜晚，你会得知与你邻近的两名存活玩家中邪恶玩家的数量。', 37, 52),
    c('酒鬼', 'outsider', '你不知道你是酒鬼。'), c('圣徒', 'outsider', '如果你死于处决，你的阵营落败。'),
    c('投毒者', 'minion', '每个夜晚，你要选择一名玩家：他在当晚和明天白天中毒。', 17, 7), c('猩红女郎', 'minion', '如果恶魔死亡，你变成那个恶魔。'),
    c('小恶魔', 'demon', '每个夜晚*，你要选择一名玩家：他死亡。', 0, 24),
  ],
}
const plans = script.characters.map(guessPlan)
const mark = (text: string, role: string, by: number): Mark => ({ text, role, by, kind: 'impair', until: 'end', keep: false })

const T0 = Date.UTC(2026, 0, 20)
/** 照写的几步搭一局：[阶段, 记录] */
function made(cards: string[], steps: [string, Entry extends infer E ? (E extends { at: string } ? Omit<E, 'at' | 'time'> : never) : never][], edit: (g: Game) => void = () => {}): Game {
  const g = blankGame(script, plans, cards)
  g.bluffs = ['士兵', '镇长', '圣徒']
  edit(g)
  g.start = structuredClone(g.seats)
  let time = T0
  for (const [at, e] of steps) {
    g.log.push({ ...e, at, time: (time += 60_000) } as Entry)
    if (e.k === 'op') apply(g, [e.op as Op])
    if (e.k === 'over') { g.over = { side: e.side, seats: e.seats }; g.phase = 'over' }
  }
  return g
}
const cards = ['占卜师', '投毒者', '贞洁者', '小恶魔', '猩红女郎', '厨师', '共情者']
const pick = (...seats: number[]) => ({ ...noReply, seats })

test('选人、信息、提名、投票、处决、夜里死亡都记成普通存档的样子', () => {
  const g = made(cards, [
    ['N1', { k: 'phase' }],
    ['N1', { k: 'reply', seat: 0, role: '占卜师', line: '', reply: pick(1, 3) }],
    ['N1', { k: 'op', op: { do: 'tell', seat: 0, text: '有恶魔', info: true, fake: false } }],
    ['D1', { k: 'phase' }],
    ['D1', { k: 'nominate', from: 0, to: 1 }],
    ['D1', { k: 'vote', from: 0, to: 1, voters: [0, 2, 5, 6], count: 4, need: 4 }],
    ['D1', { k: 'op', op: { do: 'execute', seat: 1, dies: true } }],
    ['D1', { k: 'executed', seat: 1 }],
    ['N2', { k: 'phase' }],
    ['N2', { k: 'reply', seat: 3, role: '小恶魔', line: '', reply: pick(0) }],
    ['N2', { k: 'op', op: { do: 'die', seat: 0 } }],
    ['D2', { k: 'phase' }],
    ['D2', { k: 'nominate', from: 5, to: 3 }],
    ['D2', { k: 'vote', from: 5, to: 3, voters: [0, 2, 5, 6], count: 4, need: 3 }],
    ['D2', { k: 'op', op: { do: 'execute', seat: 3, dies: true } }],
    ['D2', { k: 'over', side: 'good', seats: [0, 2, 5, 6] }],
  ])
  const f = finalOf(g, 'game-0120', ['甲', '乙', '丙', '丁', '戊', '己', '庚'])!
  expect(f).toMatchObject({ winner: 'good', results: [true, false, true, false, false, true, true] })
  expect(f.roles![3]).toMatchObject({ name: '小恶魔', evil: true, team: 'demon' })
  const seer = seatPerf(f.game, 0, f.roles!)!
  expect(seer).toMatchObject({ nominations: 1, votes: 2, votedOut: 2, votedDemon: 1, death: 'night', deathDay: 2, deadVotes: 1, days: 2, nights: 2, minutes: 15 })
  expect(seatPerf(f.game, 3, f.roles!)).toMatchObject({ nominated: 1, death: 'executed', deathDay: 2 })
  const line = gameTimeline(f.game)
  expect(line[0].seats[0]).toMatchObject([{ k: 'pick', seats: [2, 4] }, { k: 'info', text: '有恶魔' }])
  expect(line[1].seats[1]).toEqual(expect.arrayContaining([expect.objectContaining({ k: 'nominated', by: 1, votes: 4, out: 'executed' }), { k: 'death', how: 'executed' }]))
  expect((f.game as { startedAt: number }).startedAt).toBe(T0 + 60_000)
})

test('猩红女郎接任、转阵营都算进表现', () => {
  const g = made(cards, [
    ['N1', { k: 'phase' }], ['D1', { k: 'phase' }],
    ['D1', { k: 'nominate', from: 0, to: 3 }], ['D1', { k: 'vote', from: 0, to: 3, voters: [0, 2, 5, 6], count: 4, need: 4 }],
    ['D1', { k: 'op', op: { do: 'execute', seat: 3, dies: true } }],
    ['D1', { k: 'op', op: { do: 'role', seat: 4, role: '小恶魔', tell: true } }],
    ['N2', { k: 'phase' }], ['N2', { k: 'op', op: { do: 'side', seat: 5, side: 'evil', tell: true } }],
    ['D2', { k: 'phase' }], ['D2', { k: 'over', side: 'evil', seats: [1, 3, 4, 5] }],
  ])
  const f = finalOf(g, 'x', [])!
  expect(seatPerf(f.game, 4, f.roles!)).toMatchObject({ roleChanges: 1, becameDemon: true })
  expect(seatPerf(f.game, 3, f.roles!)).toMatchObject({ passedDemon: true })
  expect(seatPerf(f.game, 5, f.roles!)).toMatchObject({ turned: 'evil' })
  expect(f.roles![5]).toMatchObject({ name: '厨师', evil: true })
})

test('酒鬼、开局就有的标记、提名贞洁者当场被处决', () => {
  const g = made(['占卜师', '投毒者', '贞洁者', '小恶魔', '猩红女郎', '厨师', '共情者'], [
    ['N1', { k: 'phase' }], ['D1', { k: 'phase' }],
    ['D1', { k: 'nominate', from: 0, to: 2 }],
    ['D1', { k: 'op', op: { do: 'execute', seat: 0, dies: true } }],
    ['D1', { k: 'op', op: { do: 'mark', seat: 2, mark: mark('失去能力', '贞洁者', 2) } }],
    ['D1', { k: 'executed', seat: 0 }],
    ['N2', { k: 'phase' }], ['N2', { k: 'over', side: 'evil', seats: [1, 3, 4] }],
  ], (g) => { Object.assign(g.seats[5], { role: '酒鬼' }); g.seats[6].marks.push(mark('干扰项', '占卜师', 0)) })
  const f = finalOf(g, 'x', [])!, save = f.game as ReturnType<typeof saveOf>
  expect(f.roles![5].name).toBe('酒鬼')
  expect(save.playersAssignedCharacters[5].name).toBe('厨师')
  expect(save.playersStates[5]).toMatchObject([{ from: '酒鬼', effect: '是酒鬼' }])
  expect(save.allLogs.some((e) => e.type === 1 && e.message === '干扰项' && e.messager === 7)).toBe(true)
  expect(seatPerf(f.game, 0, f.roles!)).toMatchObject({ nominations: 1, death: 'executed' })
  expect(seatPerf(f.game, 2, f.roles!)).toMatchObject({ nominated: 1 })
})

test('随便玩的局都能换算，死活、胜负和这一局对得上', async () => {
  for (let i = 0; i < 40; i++) {
    const r = seeded(120 + i), ai = fakeAI(r, i % 2 ? 0.25 : 0)
    const { game: g } = await play(await dealGame(ai, script, await makePlans(ai, script), 7, r), ai, r)
    if (!g.over) continue
    const f = finalOf(g, 'x', [])!, save = f.game as ReturnType<typeof saveOf>
    expect(save.playersIsAlive).toEqual(g.seats.map((s) => s.alive))
    // 照记录从头数一遍死活
    const alive = g.seats.map(() => true)
    for (const e of save.allLogs) { if (e.type === 6) alive[e.messager - 1] = false; if (e.type === 12) alive[e.messager - 1] = true }
    expect(alive).toEqual(save.playersIsAlive)
    for (let k = 0; k < 7; k++) expect(seatPerf(f.game, k, f.roles!)!.days).toBe(g.log.filter((e) => e.k === 'phase' && e.at[0] === 'D').length)
    expect(save.allLogs.map((e) => e.timestamp)).toEqual([...save.allLogs.map((e) => e.timestamp)].sort((a, b) => a - b))
  }
})

test('战绩里存的够写 AI 复盘：退出房间以后补的，发给 AI 的内容和结束时一样', async () => {
  const talk = [{ at: T0 + 60_000, phase: '第1天', text: '我是占卜师' }]
  const r = seeded(120), ai = fakeAI(r), { game: g } = await play(await dealGame(ai, script, await makePlans(ai, script), 7, r), ai, r), f = finalOf(g, 'x', [], talk)!
  const kept = slimFinal({ ...f, talk, aist: true, noHost: true }), again = slimFinal(kept)
  const user = (game: unknown) => recapUser(contextFromSave(game as ReturnType<typeof saveOf>))
  expect(user({ ...(kept.game as object), transcript: kept.talk })).toBe(user(f.game))
  // 管理接口改了记录会再精简一遍，不能越存越少
  expect(again).toEqual(kept)
  // 说书人账号里有存档的不多存
  expect((slimFinal({ ...f, talk }).game as ReturnType<typeof saveOf>).playersStates).toBeUndefined()
})

test('旁观看到的魔典：每个座位的牌、真实身份的标记、死活，夜里写着正在问谁；同一条记录编号不变', () => {
  const g = made(['占卜师', '厨师', '贞洁者', '士兵', '共情者', '投毒者', '小恶魔'], [['N1', { k: 'phase' }]], (x) => { x.seats[0].role = '酒鬼'; x.seats[2].alive = false })
  Object.assign(g, { phase: 'night', n: 1, wait: { t: 'answer', asks: [{ seat: 5, role: '投毒者', ask: {} }], answers: {}, then: { t: 'dusk' } } })
  const a = liveOf(g)
  expect(a.grimoire.seats.map((s) => s.role.name)).toEqual(['占卜师', '厨师', '贞洁者', '士兵', '共情者', '投毒者', '小恶魔'])
  expect(a.grimoire.seats[0].reminders).toEqual([expect.objectContaining({ from: '酒鬼', effect: '是酒鬼' })])
  expect(a.grimoire.bluffs.map((b) => b.name)).toEqual(['士兵', '镇长', '圣徒'])
  expect(a.story).toMatchObject({ firstNight: true, awake: 5, alive: [true, true, false, true, true, true, true] })
  // 爪牙、恶魔信息排在剧本写的位置
  expect(a.story.night.filter((r) => r.playerID >= 0 || r.playerID > -4).map((r) => r.playerID)).toEqual([-2, -3, 5, 1, 4, 0].map((x) => expect.toSatisfy((y) => x < 0 ? y < 0 : y === x)))
  g.log.push({ k: 'phase', at: 'D1', time: T0 + 600_000 } as Entry)
  Object.assign(g, { phase: 'day', wait: { t: 'talk', ready: [] } })
  const b = liveOf(g)
  expect(b.story).toMatchObject({ firstNight: false, awake: -666 })
  expect(b.story.logs.slice(0, a.story.logs.length)).toEqual(a.story.logs)
})

test('得到能力：哲学家、炼金术士换成那张牌、挂“是哲学家”，真实角色不变；食人族的牌不换', () => {
  const on: Script = { ...script, characters: [...script.characters, c('哲学家', 'townsfolk', '每局游戏限一次，在夜晚时，你可以选择一个善良角色：你获得该角色的能力。如果这个角色在场，他醉酒。', 3, 3), c('炼金术士', 'townsfolk', '你拥有一个爪牙角色的能力。'), c('食人族', 'townsfolk', '你拥有上个死于处决的玩家的能力。')] }
  const g = made(['哲学家', '炼金术士', '食人族', '小恶魔', '猩红女郎', '厨师', '共情者'], [
    ['N1', { k: 'op', op: { do: 'gain', seat: 1, role: '投毒者', tell: true } }],
    ['N1', { k: 'phase' }],
    ['N1', { k: 'op', op: { do: 'gain', seat: 0, role: '占卜师', tell: true } }],
    ['D1', { k: 'phase' }],
    ['D1', { k: 'op', op: { do: 'gain', seat: 2, role: '厨师', tell: false } }],
    ['D1', { k: 'over', side: 'good', seats: [0, 1, 2, 5, 6] }],
  ], (x) => { x.script = on; x.seats[1].gains = ['投毒者'] })
  const f = finalOf(g, 'x', [])!, save = f.game as ReturnType<typeof saveOf>
  expect(save.playersAssignedCharacters.slice(0, 3).map((x) => x.name)).toEqual(['占卜师', '投毒者', '食人族'])
  expect(save.playersStates.slice(0, 3).map((x) => x.map((m) => m.effect))).toEqual([['是哲学家'], ['是炼金术士'], []])
  expect(f.roles!.slice(0, 3)).toMatchObject([{ name: '哲学家', evil: false }, { name: '炼金术士', evil: false }, { name: '食人族', evil: false }])
  expect(isEvil(save.playersAssignedCharacters[1], save.playersStates[1])).toBe(false)
  // 炼金术士开局就是那张牌，只记一次；哲学家中途才换
  const got = (seat: number) => save.allLogs.filter((l) => l.messager === seat + 1 && l.type === 0).map((l) => l.playerCharacters[0])
  expect([got(0), got(1), got(2)]).toEqual([['哲学家', '占卜师'], ['投毒者'], ['食人族']])
  expect(save.allLogs.some((l) => l.message === '3号 得到 厨师 的能力')).toBe(true)
  expect(seatPerf(save, 0, f.roles).philosopherGained).toBe(true)
})

test('剧本自己写了“是某某”标记的也换牌；换能力只换牌，到期了换回来、摘掉标记', () => {
  const on: Script = { ...script, characters: [...script.characters, c('天才', 'townsfolk', '每个夜晚，你可以选择一个善良角色：你获得他的能力，直到你下次选择。', 3, 3)], reminders: { 天才: ['是天才'] } }
  const g = made(['天才', '投毒者', '贞洁者', '小恶魔', '猩红女郎', '厨师', '共情者'], [
    ['N1', { k: 'phase' }],
    ['N1', { k: 'op', op: { do: 'gain', seat: 0, role: '占卜师', tell: true } }],
    ['D1', { k: 'phase' }],
    ['N2', { k: 'phase' }],
    ['N2', { k: 'op', op: { do: 'lose', seat: 0, role: '占卜师', tell: false } }],
    ['N2', { k: 'op', op: { do: 'gain', seat: 0, role: '士兵', tell: true, until: 'dusk' } }],
    ['D2', { k: 'phase' }],
  ], (x) => { x.script = on })
  expect(saveOf(g, 'x').playersAssignedCharacters[0].name).toBe('士兵')
  const mine = (x: Game) => saveOf(x, 'x').allLogs.filter((l) => l.messager === 1 && [0, 1, 14].includes(l.type)).map((l) => (l.type === 0 ? l.playerCharacters[0] : `${l.type === 14 ? '-' : '+'}${l.message}`))
  const first = ['天才', '占卜师', '+是天才', '天才', '-是天才', '士兵', '+是天才']
  expect(mine(g)).toEqual(first)
  // 天黑到期
  const later: Game = { ...g, log: [...g.log, { k: 'phase', at: 'N3', time: T0 + 9e6 }] }
  expire(later, 'dusk')
  expect(mine(later)).toEqual([...first, '天才', '-是天才'])
  expect(saveOf(later, 'x').playersAssignedCharacters[0].name).toBe('天才')
})
