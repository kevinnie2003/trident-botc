// 测试用的一桌：假 AI 照测试里写的答，记下问过什么。只给 *.test.ts 用
import { expect } from 'vitest'
import { makeCharacter } from '../game/types'
import { Table, VOTE_LEAD, VOTE_STEP, VOTE_TAIL, type AI, type Input } from './engine'
import { blankGame } from './setup'
import { changedWakes, usualWakes } from './simulate'
import { guessPlan, readyNeed } from './table'
import { noReply, type Event, type Game, type Mark, type Reply, type Script } from './types'

export const c = (name: string, team: string, first: number, other: number, ability: string, setup = false) =>
  makeCharacter({ id: name, name, team, firstNightOrder: first, otherNightOrder: other, ability, setup })
export const script: Script = {
  name: '测试剧本', infoOrder: [5, 8], rules: [],
  characters: [
    c('厨师', 'townsfolk', 36, 0, '在你的首个夜晚，你会得知场上邻座的邪恶玩家有多少对。'),
    c('占卜师', 'townsfolk', 38, 53, '每个夜晚，你要选择两名玩家：你会得知他们之中是否有恶魔。'),
    c('共情者', 'townsfolk', 37, 52, '每个夜晚，你会得知与你邻近的两名存活玩家中邪恶玩家的数量。'),
    c('僧侣', 'townsfolk', 0, 12, '每个夜晚*，你要选择除你以外的一名玩家：当晚恶魔的负面能力对他无效。'),
    c('守鸦人', 'townsfolk', 0, 50, '如果你在夜晚死亡，你会被唤醒并且你要选择一名玩家：你会得知他的角色。'),
    c('猎手', 'townsfolk', 0, 0, '每局游戏限一次，你可以在白天时公开选择一名玩家：如果他是恶魔，他死亡。'),
    c('贞洁者', 'townsfolk', 0, 0, '当你首次被提名时，如果提名你的玩家是镇民，他立刻被处决。'),
    c('博学者', 'townsfolk', 0, 0, '每个白天，你可以私下从说书人处得知两条信息：一个是正确的，一个是错误的。'),
    c('士兵', 'townsfolk', 0, 0, '恶魔的负面能力对你无效。'),
    c('酒鬼', 'outsider', 0, 0, '你不知道你是酒鬼。你以为你是一个镇民角色，但其实你不是。', true),
    c('圣徒', 'outsider', 0, 0, '如果你死于处决，你的阵营落败。'),
    c('管家', 'outsider', 39, 67, '每个夜晚，你要选择除你以外的一名玩家：明天白天，只有他投票时你才能投票。'),
    c('投毒者', 'minion', 17, 7, '每个夜晚，你要选择一名玩家：他在当晚和明天白天中毒。'),
    c('洗脑师', 'minion', 18, 8, '每个夜晚，你要选择一名玩家和一个善良角色。他明天白天和夜晚需要“疯狂”地证明自己是这个角色，不然他可能被处决。'),
    c('小怪宝', 'demon', 15, 35, '每个夜晚，所有爪牙要秘密决定由哪名玩家来照看小怪宝并且“是恶魔”。每个夜晚*，可能会有一名玩家死亡。', true),
    c('小恶魔', 'demon', 0, 24, '每个夜晚*，你要选择一名玩家：他死亡。'),
  ],
}
export const plans = script.characters.map(guessPlan)
export const table8 = ['占卜师', '投毒者', '厨师', '僧侣', '小恶魔', '守鸦人', '士兵', '共情者']
export const mark = (p: Partial<Mark>): Mark => ({ text: '中毒', kind: 'impair', by: -1, role: '', until: 'end', keep: false, ...p })

/** 每种事按 plan 里写的答，没写的什么也不做；记下问过什么 */
export function desk(cards: string[], answer: (e: Event, g: Game, turn: number) => unknown = () => [], edit: (g: Game) => void = () => {}, dm: (g: Game) => string = () => '',
  { night, rest, last, quiet, on = script }: { /** 天亮前的十秒停下来，不写就直接过 */ last?: boolean; /** 夜里安静等着的时候也停下来 */ quiet?: boolean; night?: (g: Game, turn: number) => unknown[] | undefined; rest?: (e: Event, g: Game, turn: number) => unknown[] | undefined; /** 换一个剧本 */ on?: Script } = {}) {
  const dms: string[] = []
  const g = blankGame(on, on === script ? plans : on.characters.map(guessPlan), cards)
  g.bluffs = ['猎手', '贞洁者', '博学者']
  edit(g)
  let now = 1000
  const asked: Event[] = [], sent: string[][] = [], nights: string[][] = []
  const ai: AI = async (q) => {
    if (q.kind === 'understand') return '{"understood":"你选了他"}'
    if (q.kind === 'dm') { dms.push(q.messages[0].text); return dm(q.game!) }
    if (q.kind === 'night') { nights.push(q.messages.map((m) => m.text)); return JSON.stringify({ wakes: night?.(q.game!, Math.ceil(q.messages.length / 2)) ?? usualWakes(q.game!) }) }
    if (q.messages.length === 1 && q.event!.k !== 'info' && q.event!.k !== 'win') asked.push(q.event!)
    sent.push(q.messages.map((m) => m.text))
    const turn = Math.ceil(q.messages.length / 2), e = q.event!
    // 几个只得知信息的一起判：测试里还是一个个答
    const own: unknown = e.k === 'learn' ? e.items.flatMap((x) => answer({ k: 'wake', ...x }, q.game!, turn) as unknown[]) : answer(e, q.game!, turn)
    if (typeof own === 'string') return own
    // 没有特别写的：处决、胜负照一般规则，安排照处理方式跟着改
    const wrote = own as Record<string, unknown>[]
    const ops = wrote.length ? wrote : e.k === 'win' ? [{ do: 'win', side: e.side }] : e.k === 'execute' && e.seat >= 0 ? [{ do: 'execute', seat: e.seat + 1 }] : []
    return JSON.stringify({ why: 'x', ops, wakes: rest?.(e, q.game!, turn) ?? changedWakes(q.game!, ops) })
  }
  const t = new Table(g, ai, { time: () => now })
  const pass = async () => {
    for (let w = t.game.wait; (w?.t === 'rest' && !quiet) || (w?.t === 'last' && !last); w = t.game.wait) {
      if (w.t === 'rest') w.until = -1e9
      else w.since = -1e9
      await t.input({ t: 'tick' })
    }
  }
  const go = async (i: Input) => { const no = await t.input(i); await pass(); return no }
  const start = t.start.bind(t)
  t.start = async () => { await start(); await pass() }
  return {
    t, go, asked, sent, dms, nights,
    /** 等私信回完、更正做完 */
    async settle() { for (let i = 0; i < 20; i++) await go({ t: 'tick' }) },
    get g() { return t.game },
    wait: (ms: number) => { now += ms; return go({ t: 'tick' }) },
    reply: (seat: number, r: Partial<Reply>) => go({ t: 'reply', seat, reply: { ...noReply, ...r } }),
    /** 把夜里剩下的问题随便答掉，走到天亮 */
    async toDay() {
      for (let i = 0; i < 40 && t.game.phase === 'night'; i++) {
        const w = t.game.wait
        if (w?.t !== 'answer') throw new Error(JSON.stringify(w))
        const { seat, ask } = w.asks[0]
        await go({ t: 'reply', seat, reply: { ...noReply, seats: t.game.seats.map((_, k) => k).filter((k) => k !== seat).slice(0, ask.count), roles: ['厨师', '士兵'].slice(0, ask.roles) } })
      }
    },
    async open() { for (let i = 0; i < readyNeed(t.game); i++) await go({ t: 'ready', seat: i, on: true }) },
    async vote(from: number, to: number, hands: number[]) {
      expect(await go({ t: 'nominate', from, to })).toBeNull()
      if (t.game.wait?.t !== 'speech') return
      await go({ t: 'spoken', seat: from }); if (to >= 0) await go({ t: 'spoken', seat: to })
      for (const seat of hands) await go({ t: 'hand', seat, up: true })
      now += VOTE_LEAD + VOTE_STEP * t.game.seats.length + VOTE_TAIL
      await go({ t: 'tick' })
    },
  }
}
