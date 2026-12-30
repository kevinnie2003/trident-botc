// 整理整局记录：说书人在魔典上的操作哪些不算局里发生了的事。从真实的一局（血染阿瓦隆，2026-12-10）里认出来的
import { describe, expect, it } from 'vitest'
import { hostedSummary, seatPerf } from '../net/playMetrics'
import { timelineOf } from '../net/timeline'
import { abilitiesOf, atEnd, repicked, tidyGame } from './tidyLogs'

let n = 0
const L = (type: number, messager = 0, extra: Record<string, unknown> = {}) => ({ id: `l${n++}`, type, messager, message: '', playerNumbers: [], playerCharacters: [], playerTeams: [], ...extra })
const role = (who: number, card: string, team: number) => L(0, who, { playerCharacters: [card], playerTeams: [team] })
const nom = (by: number, who: number) => L(4, by, { playerNumbers: [by, who] })
const vote = (...voters: number[]) => L(5, 0, { playerNumbers: voters, playerCharacters: voters.map(() => '') })
const mark = (who: number, message: string, source = message) => L(1, who, { message, source })
const told = (who: number, text: string, sentKind = 'text') => L(3, 21, { message: `发给${who}号：${text}`, sentTo: who, sentKind })
const over = (side: string) => L(3, 21, { message: `游戏结束：${side}阵营胜利` })
const TEAM = ['townsfolk', 'outsider', 'minion', 'demon', 'traveler']
/** 1号镇民、2号外来者、3号爪牙、4号恶魔、5号镇民 */
const start = () => [role(1, '洗衣妇', 0), role(2, '政客', 1), role(3, '梅林', 2), role(4, '亚瑟', 3), role(5, '刺客', 0), L(8)]
const game = (logs: ReturnType<typeof L>[], extra: Record<string, unknown> = {}) => ({
  playersAssignedCharacters: [0, 1, 2, 3, 0].map((t) => ({ name: '', team: TEAM[t] })), allLogs: [...start(), ...logs], ...extra,
})
const evs = (g: unknown, seat: number) => timelineOf(g).phases.flatMap((p) => p.seats[seat - 1])

describe('换角色以发给了玩家为准', () => {
  const batch = () => L(3, 21, { message: '把角色发到了 5 名玩家的手机' })
  it('给间谍看假魔典临时换的牌：没发给他，不算换角色、换阵营', () => {
    // 天亮后全部重发了一遍，那时 1号的牌还没换回来
    const g = game([L(9), batch(), told(4, '不在场的角色：梦魇'), role(4, '梦魇', 0), role(4, '亚瑟', 3), role(4, '梦魇', 0), role(1, '白龙', 0), L(10), role(4, '亚瑟', 3), batch(), role(1, '洗衣妇', 0), told(1, '角色：洗衣妇', 'role')])
    expect(seatPerf(g, 3).roleChanges).toBeUndefined()
    expect(seatPerf(g, 3).turned).toBeUndefined()
    expect(seatPerf(g, 0).roleChanges).toBeUndefined()
    expect(evs(g, 4).filter((e) => e.k === 'role')).toEqual([])
    // 换回恶魔不算“恶魔换成了别人”
    expect(seatPerf(g, 2).passedDemon).toBeUndefined()
  })
  it('没发给他的，隔了几天才换回来、一直没换回来也不算', () => {
    expect(seatPerf(game([L(9), batch(), role(1, '僧侣', 0), L(10), L(11), role(1, '洗衣妇', 0)]), 0).roleChanges).toBeUndefined()
    expect(seatPerf(game([L(9), batch(), role(1, '僧侣', 0), L(10)]), 0).roleChanges).toBeUndefined()
  })
  it('发给他了就算：单独发、写“你变成了”、先发后改、过了一晚才发、和别人一起发', () => {
    const one = (...l: ReturnType<typeof L>[]) => seatPerf(game([L(9), batch(), ...l]), 0).roleChanges
    expect(one(role(1, '僧侣', 0), told(1, '角色：僧侣', 'role'), L(10))).toBe(1)
    expect(one(role(1, '僧侣', 0), told(1, '你变成了僧侣'), L(10))).toBe(1)
    expect(one(told(1, '角色：僧侣（真实是洗衣妇）', 'role'), role(1, '僧侣', 0), L(10))).toBe(1)
    expect(one(role(1, '僧侣', 0), L(10), L(11), told(1, '角色：僧侣', 'role'))).toBe(1)
    expect(one(role(1, '僧侣', 0), batch(), L(10))).toBe(1)
    // 先写给他，再改魔典，改的时候还点错了一张（沙滩之子，2026-12-28）
    expect(one(L(10), told(1, '你变成了邪恶的方古'), role(1, '亡骨魔', 3), role(1, '方古', 3))).toBe(1)
    // 发的和魔典上最后那张不一样：他也知道自己换了
    expect(one(role(1, '无常', 3), told(1, '角色：无常', 'role'), role(1, '痢蛭', 3), L(10))).toBe(1)
    // 重发了一遍原来的角色、发给了别人都不算
    expect(one(role(1, '僧侣', 0), told(1, '角色：洗衣妇', 'role'), told(2, '角色：僧侣', 'role'), L(10))).toBeUndefined()
    // 发过了又换回来、也发了：两次
    expect(one(role(1, '僧侣', 0), told(1, '角色：僧侣', 'role'), L(10), role(1, '洗衣妇', 0), told(1, '角色：洗衣妇', 'role'))).toBe(2)
  })
  it('临时换过，后来真的换了只算一次', () => {
    const g = game([L(9), batch(), role(4, '梦魇', 0), L(10), role(4, '亚瑟', 3), L(11), role(4, '凯', 2), role(3, '亚瑟', 3), told(4, '你变成了凯'), told(3, '你变成了亚瑟')])
    expect(seatPerf(g, 3)).toMatchObject({ roleChanges: 1, passedDemon: true, startRole: '亚瑟' })
    expect(seatPerf(g, 2)).toMatchObject({ roleChanges: 1, becameDemon: true })
  })
  it('整局没用手机发过角色：换了就算，夜里换掉、天亮换回来的不算', () => {
    expect(seatPerf(game([L(9), role(1, '僧侣', 0), L(10)]), 0).roleChanges).toBe(1)
    expect(seatPerf(game([L(9), role(1, '僧侣', 0), L(10), role(1, '洗衣妇', 0)]), 0).roleChanges).toBeUndefined()
  })
})

describe('方古跳到酒鬼身上', () => {
  const g = game([L(9), L(3, 21, { message: '把角色发到了 5 名玩家的手机' }), L(10), L(11), L(6, 4), L(10), told(1, '你变成了邪恶的方古'), role(1, '方古', 3)])
  g.allLogs.splice(1, 0, L(1, 1, { message: '是酒鬼', source: '酒鬼', playerCharacters: ['洗衣妇', '酒鬼'], playerTeams: [0, 1] }))
  g.allLogs.splice(g.allLogs.findIndex((e) => e.type === 0 && e.messager === 4), 1, role(4, '方古', 3))
  const roles = [['方古', 'demon'], ['政客', 'outsider'], ['梅林', 'minion'], ['方古', 'demon'], ['刺客', 'townsfolk']].map(([name, team]) => ({ name, team, evil: team === 'minion' || team === 'demon' }))
  it('他算被附身，开局写酒鬼；原来的方古算移魂换体', () => {
    expect(seatPerf(g, 0, roles)).toMatchObject({ possessed: true, becameDemon: true, startRole: '酒鬼', turned: 'evil' })
    expect(seatPerf(g, 3, roles)).toMatchObject({ fangJump: true, passedDemon: true })
  })
})

describe('点错死亡又点复活', () => {
  it('紧接着复活的当没发生过', () => {
    const g = game([L(9), L(10), L(11), L(6, 1), L(12, 1), L(6, 2)])
    expect(seatPerf(g, 0).revived).toBeUndefined()
    expect(evs(g, 1)).toEqual([])
    expect(tidyGame(g).logs.filter((e) => e.type === 6).map((e) => e.messager)).toEqual([2])
  })
  it('隔了别的记录，或者有教授在场，还算救活', () => {
    expect(seatPerf(game([L(9), L(6, 1), L(10), L(11), L(12, 1)]), 0).revived).toBe(1)
    expect(seatPerf(game([L(9), L(10), role(5, '教授', 0), L(11), L(6, 1), L(12, 1)]), 0).revived).toBe(1)
  })
})

describe('当晚死了又点回来', () => {
  const pick = (who: number, ...seats: number[]) => L(3, who, { message: `选了 ${seats.map((x) => `${x}号`).join('、')}`, playerNumbers: seats })
  const say = (who: number, text: string) => L(3, who, { message: `私信：${text}` })
  const night = (...l: ReturnType<typeof L>[]) => game([L(9), L(10), L(11), ...l, L(10)])
  it('女武神替死：另外两个没死过，恶魔选中的那个算逃过一刀', () => {
    const g = night(pick(4, 1), L(6, 1), mark(3, '死亡', '夜叉'), L(6, 3), L(12, 3), L(12, 1), L(6, 2))
    expect(seatPerf(g, 0)).toMatchObject({ dodgedDemon: 1 })
    expect(seatPerf(g, 0).revived).toBeUndefined()
    expect(tidyGame(g).logs.filter((e) => e.type === 6).map((e) => e.messager)).toEqual([2])
  })
  it('恶魔改刀：原来选的没死过，也不算逃过一刀', () => {
    const g = night(pick(4, 1), L(6, 1), say(4, '可以改人吗'), L(12, 1), say(4, '2号'), L(6, 2))
    expect(seatPerf(g, 0).revived).toBeUndefined()
    expect(seatPerf(g, 0).dodgedDemon).toBeUndefined()
    expect(seatPerf(night(pick(4, 1), pick(4, 2), L(6, 2)), 0).dodgedDemon).toBeUndefined()
    // 说的是别的事，还算
    expect(seatPerf(night(pick(4, 1), say(4, '2'), L(6, 2)), 0).dodgedDemon).toBe(1)
  })
  it('有能让人活过来的角色在场就不动', () => {
    const l = [pick(4, 1), L(6, 1), L(6, 2), L(12, 1)]
    const cards = (ability: string) => ({ playersAssignedCharacters: ['洗衣妇', '政客', '梅林', '亚瑟', '刺客'].map((name, i) => ({ name, team: TEAM[[0, 1, 2, 3, 0][i]], ability: i === 2 ? ability : '' })) })
    expect(seatPerf({ ...night(...l), ...cards('每个夜晚*，你可以选择一名死亡玩家：他复活。') }, 0).revived).toBe(1)
    expect(seatPerf({ ...night(...l), ...cards('每个夜晚，你要选择一名玩家：他中毒。') }, 0).revived).toBeUndefined()
  })
  it('解离患者选几个人只死一个，没死的不算逃过一刀', () => {
    const g = { ...night(pick(4, 1, 2), L(6, 2)), playersAssignedCharacters: ['洗衣妇', '政客', '梅林', '亚瑟', '刺客'].map((name, i) => ({ name, team: TEAM[[0, 1, 2, 3, 0][i]] })) }
    const roles = (demon: string) => ['洗衣妇', '政客', '梅林', demon, '刺客'].map((name, i) => ({ name, team: TEAM[[0, 1, 2, 3, 0][i]], evil: i === 2 || i === 3 }))
    expect(seatPerf(g, 0, roles('亚瑟')).dodgedDemon).toBe(1)
    expect(seatPerf(g, 0, roles('解离患者')).dodgedDemon).toBeUndefined()
  })
})

it('开局就是邪恶的外来者（兰斯洛特）：结算前挂“邪恶”不算换阵营，变成善良才算', () => {
  const lancelot = (...l: ReturnType<typeof L>[]) => ({ ...game([]), allLogs: [role(2, '兰斯洛特', 1), role(4, '亚瑟', 3), L(8), L(9), L(10), ...l] })
  expect(seatPerf(lancelot(mark(2, '邪恶'), over('邪恶')), 1).turned).toBeUndefined()
  expect(evs(lancelot(mark(2, '邪恶')), 2).some((e) => e.k === 'turned')).toBe(false)
  expect(seatPerf(lancelot(L(11), mark(2, '善良'), L(10)), 1).turned).toBe('good')
})

it('结束游戏前才挂的“邪恶”照样算换了阵营（比如政客最后变邪恶赢了）', () => {
  expect(seatPerf(game([L(9), L(10), nom(1, 3), vote(1), mark(2, '邪恶'), over('邪恶')]), 1).turned).toBe('evil')
})

describe('最后一天漏点的处决', () => {
  // 1号、2号先死了，剩 3、4、5 三个人，2 票过半
  const last = [L(9), L(10), L(11), L(6, 1), L(6, 2), L(10)]
  const alive = [false, false, true, true, true]
  it('处决后只剩两个人、邪恶赢了：补上死亡', () => {
    const g = game([...last, nom(5, 3), vote(4, 5), over('邪恶')], { winner: 'evil', playersIsAlive: alive })
    expect(seatPerf(g, 2)).toMatchObject({ death: 'executed', deathDay: 2, aliveEnd: 2 })
    expect(seatPerf(g, 2).blockSaved).toBeUndefined()
    expect(seatPerf(g, 2).noExecEnd).toBeUndefined()
    expect(seatPerf(g, 4)).toMatchObject({ votedOut: 1, nomExecuted: 1 })
    expect(evs(g, 3).filter((e) => e.k === 'death')).toEqual([{ k: 'death', how: 'executed' }])
  })
  it('票投中恶魔、善良赢了：算处决了恶魔', () => {
    const g = game([...last, nom(5, 4), vote(3, 5), over('善良')], { winner: 'good', playersIsAlive: alive })
    expect(seatPerf(g, 4)).toMatchObject({ votedDemon: 1, calledDemon: 1 })
  })
  it('票不够、平票、和胜负对不上的、已经点了死亡的都不补', () => {
    const deaths = (logs: ReturnType<typeof L>[], winner: string) => tidyGame(game([...last, ...logs], { winner, playersIsAlive: alive })).logs.filter((e) => e.type === 6).length
    expect(deaths([nom(5, 3), vote(5)], 'evil')).toBe(2)
    expect(deaths([nom(5, 3), vote(4, 5), nom(3, 5), vote(3, 4)], 'evil')).toBe(2)
    // 镇长：没处决恶魔以外的人，善良赢
    expect(deaths([nom(5, 3), vote(4, 5)], 'good')).toBe(2)
    expect(deaths([nom(5, 4), vote(3, 5)], 'evil')).toBe(2)
    expect(deaths([nom(5, 3), vote(4, 5), L(6, 3)], 'evil')).toBe(3)
    // 第一天 5 个人都活着：处决了也没结束
    expect(tidyGame(game([L(9), L(10), nom(5, 3), vote(1, 2, 5)], { winner: 'evil' })).logs.some((e) => e.type === 6)).toBe(false)
  })
})

describe('刺客', () => {
  const two = [L(9), L(10), L(11), L(6, 1), L(6, 2)]
  const assassin = (team: number, logs: ReturnType<typeof L>[]) => seatPerf({ ...game([]), allLogs: [role(5, '刺客', team), L(8), ...logs] }, 4).assassinDouble
  it('活着的爪牙刺客算；早就死了的、自制剧本里同名的镇民不算', () => {
    expect(assassin(2, two)).toBe(true)
    expect(assassin(0, two)).toBeUndefined()
    expect(assassin(2, [L(9), L(10), L(6, 5), L(11), L(6, 1), L(6, 2)])).toBeUndefined()
    // 同一晚自己也死了还算
    expect(assassin(2, [L(9), L(10), L(11), L(6, 5), L(6, 1)])).toBe(true)
  })
})

describe('误点复活', () => {
  it('点复活、紧接着又点死：还是原来那次死亡；有教授的局分不清，不动', () => {
    const l = [L(9), L(10), L(11), L(6, 5), L(10), L(12, 5), L(6, 5)]
    expect(tidyGame(game(l)).logs.filter((e) => e.type === 6 || e.type === 12)).toHaveLength(1)
    expect(seatPerf(game(l), 4)).toMatchObject({ death: 'night', deathDay: 2 })
    expect(seatPerf(game(l), 4).revived).toBeUndefined()
    expect(tidyGame(game([role(5, '教授', 0), ...l])).logs.filter((e) => e.type === 6 || e.type === 12)).toHaveLength(3)
  })
})

describe('阵营标记被移除、倒置了就不再算（2026-12-22 用户定的）', () => {
  const off = (who: number, message: string) => L(14, who, { message })
  const flip = (who: number, message: string) => L(15, who, { message })
  const turns = (g: unknown, seat: number) => evs(g, seat).flatMap((e) => (e.k === 'turned' ? [e.side] : []))
  it('加错了，同一个阶段里又移除或倒置：当没加过', () => {
    for (const undo of [off, flip]) {
      const g = game([L(9), L(10), mark(1, '邪恶', '说书人'), undo(1, '邪恶')])
      expect(turns(g, 1)).toEqual([])
      expect(seatPerf(g, 0).turned).toBeUndefined()
    }
  })
  it('隔了阶段才移除或倒置：变回他自己那边，恢复了再变过去', () => {
    const g = game([L(9), mark(1, '邪恶', '说书人'), L(10), flip(1, '邪恶')])
    expect(turns(g, 1)).toEqual(['evil', 'good'])
    expect(seatPerf(g, 0).turned).toBe('good')
    expect(turns(game([L(9), mark(1, '邪恶', '说书人'), L(10), off(1, '邪恶')]), 1)).toEqual(['evil', 'good'])
    const back = game([L(9), mark(1, '邪恶', '说书人'), L(10), flip(1, '邪恶'), L(11), flip(1, '邪恶')])
    expect(turns(back, 1)).toEqual(['evil', 'good', 'evil'])
    expect(seatPerf(back, 0).turned).toBe('evil')
  })
  it('倒置了马上又恢复：当没动过', () => {
    expect(turns(game([L(9), mark(1, '邪恶', '说书人'), L(10), flip(1, '邪恶'), flip(1, '邪恶')]), 1)).toEqual(['evil'])
  })
  it('标记和他自己那边一样、或者还有一个一样的，移除不算换阵营；移除已经倒置的也不算', () => {
    expect(turns(game([L(9), mark(4, '邪恶', '说书人'), L(10), off(4, '邪恶')]), 4)).toEqual([])
    expect(turns(game([L(9), mark(1, '邪恶', '说书人'), mark(1, '转为邪恶', '某角色'), L(10), off(1, '邪恶')]), 1)).toEqual(['evil'])
    expect(turns(game([L(9), mark(1, '邪恶', '说书人'), L(10), flip(1, '邪恶'), L(11), off(1, '邪恶')]), 1)).toEqual(['evil', 'good'])
  })
  it('别的标记（中毒这类）移除、倒置不受影响', () => {
    const g = game([L(9), mark(1, '中毒', '投毒者'), flip(1, '中毒'), L(10)])
    expect(tidyGame(g).logs.some((e) => e.type === 1 && e.message === '中毒')).toBe(true)
  })
  it('开局时就倒置着的：阵营标记、角色自己的同名标记都当没加过', () => {
    const g = { ...game([L(9), L(10)]), allLogs: [role(1, '洗衣妇', 0), L(1, 1, { message: '双生花', source: '双生花', playerCharacters: ['洗衣妇', '双生花'], playerTeams: [0, 2] }), flip(1, '双生花'), role(2, '厨师', 0), mark(2, '邪恶', '说书人'), flip(2, '邪恶'), L(8), L(9), L(10)] }
    expect(timelineOf(g).start.slice(0, 2)).toEqual(['good', 'good'])
  })
})

describe('同一晚重选了：以最后一次为准（红苹果派，2026-12-28）', () => {
  const pick = (who: number, text: string, playerNumbers: number[] = [], playerCharacters: string[] = []) => L(3, who, { message: text, playerNumbers, playerCharacters })
  const seats = (who: number, ...p: number[]) => pick(who, `选了 ${p.map((x) => `${x}号`).join('、')}`, p)
  const ask = (who: number, what: string) => told(who, `请选 ${what}`, 'choose')
  const skip = (who: number) => pick(who, '这次不发动')
  const DEMON = { name: '亚瑟', ability: '每个夜晚*，你要选择一名玩家：他死亡。' }, PHIL = { name: '哲学家', ability: '每局游戏限一次，在夜晚时，你可以选择一个善良角色：你获得他的能力。' }
  const OGRE = { name: '食人魔', ability: '每个夜晚*，你要选择一名玩家：他死亡。如果今天白天有爪牙死于处决，你可以额外选择一名与你邻近的存活玩家：他死亡。' }
  const table = [role(1, '哲学家', 0), role(3, '亚瑟', 3), role(4, '亚瑟', 3), role(5, '食人魔', 3), role(2, '不认识的角色', 3)]
  const dropped = (...l: ReturnType<typeof L>[]) => { const drop = repicked([...table, ...l] as never, abilitiesOf([DEMON, PHIL, OGRE])); return l.map((e, i) => (drop.has(e as never) ? i : -1)).filter((i) => i >= 0) }
  it('重选、先点了不发动再选、选了再改成不发动', () => {
    expect(dropped(L(11), ask(4, '1 名玩家'), seats(4, 2), ask(4, '1 名玩家'), seats(4, 3))).toEqual([2])
    expect(dropped(L(11), ask(4, '1 名玩家'), skip(4), skip(4), seats(4, 3))).toEqual([2, 3])
    expect(dropped(L(11), ask(4, '1 名玩家'), seats(4, 3), skip(4))).toEqual([2])
  })
  it('不同的晚上、不同的人、白天选的，都留着', () => {
    expect(dropped(L(9), seats(4, 2), seats(3, 2), L(10), seats(4, 1), seats(4, 5), L(11), seats(4, 3))).toEqual([])
  })
  it('先选角色再选人是两件事；中间换了角色也是', () => {
    expect(dropped(L(9), ask(1, '1 个角色'), pick(1, '选了 女巫', [], ['女巫']), ask(1, '1 名玩家'), seats(1, 3))).toEqual([])
    expect(dropped(L(9), ask(1, '1 个角色'), pick(1, '选了 女巫', [], ['女巫']), ask(1, '1 名玩家'), skip(1))).toEqual([])
    expect(dropped(L(11), seats(1, 3), role(1, '亚瑟', 3), seats(1, 5))).toEqual([])
  })
  it('让他选的东西不一样（杀 1 个人、再换 2 个人）、能力写着“额外选择”、查不到能力的，都留着', () => {
    expect(dropped(L(11), ask(4, '1 名玩家'), seats(4, 2), ask(4, '2 名玩家'), seats(4, 1, 3))).toEqual([])
    expect(dropped(L(11), ask(5, '1 名玩家'), seats(5, 2), ask(5, '1 名玩家'), seats(5, 4))).toEqual([])
    expect(dropped(L(11), ask(2, '1 名玩家'), seats(2, 3), ask(2, '1 名玩家'), seats(2, 4))).toEqual([])
  })
  it('时间线里只剩最后选的那次', () => {
    const g = game([L(9), L(10), L(11), ask(4, '1 名玩家'), seats(4, 2), ask(4, '1 名玩家'), seats(4, 5), L(10)], { characters: [DEMON] })
    const said = JSON.stringify(evs(g, 4))
    expect(said).toContain('5')
    expect(evs(g, 4).filter((e) => e.k === 'pick')).toHaveLength(1)
  })
})

it('游戏结束以后在魔典上点死、复活、挪标记：都不算，死活按结束那一刻', () => {
  const end = () => L(3, 21, { message: '游戏结束：善良阵营胜利', source: 'end' }), done = [L(9), L(6, 5), L(10), end()]
  const saved = game([...done, L(6, 1), L(12, 1), L(6, 2), L(6, 3), L(12, 5), L(14, 2)], { winner: 'good', playersIsAlive: [true, false, false, true, true] })
  expect(atEnd(saved)).toMatchObject({ playersIsAlive: [true, true, true, true, false] })
  expect(atEnd(saved).allLogs.at(-1)).toMatchObject({ source: 'end' })
  expect(tidyGame(saved).alive).toEqual([true, true, true, true, false])
  expect(hostedSummary('g', 1, saved)).toMatchObject({ bloodiest: 1, aliveEnd: 4 })
  // 结束后接着玩（又到了白天）的、还没结束的不截
  const more = game([...done, L(11), L(6, 1), L(10)], { winner: 'good' })
  expect(atEnd(more)).toBe(more)
  const open = game([L(9), L(6, 1)])
  expect(atEnd(open)).toBe(open)
})
