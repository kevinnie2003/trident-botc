// 只给测试、试玩局、本地中转（relay 的 AI_FAKE）用：随便玩的玩家，和一个照能力文字乱判、还会故意出错的假 AI。线上不会用到
import { ANY_COUNT } from '../net/choose'
import { LAST_GAP, NOMS_GAP, Table, VOTE_LEAD, VOTE_STEP, VOTE_TAIL, tickAt, type AI, type Input } from './engine'
import { counts, deceived, impairs, isDemon, living, planOf, protects, roleOf, storytellerExecuted, teamOf } from './table'
import { slots } from './night'
import { trial, readOps } from './ops'
import { rowsLeft } from './table'
import type { Ask, Event, Game, Reply, Script } from './types'

export type Rand = () => number
/** 固定的随机数，出错时能原样重来 */
export function seeded(seed: number): Rand {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const pickN = <T>(list: readonly T[], n: number, r: Rand): T[] => { const a = [...list]; const out: T[] = []; while (out.length < n && a.length) out.push(...a.splice(Math.floor(r() * a.length), 1)); return out }

/** 照要求随便答一个 */
export function anyReply(g: Game, seat: number, ask: Ask, r: Rand): Reply {
  const blank: Reply = { seats: [], roles: [], text: '', option: '', skipped: false }
  if (ask.canSkip && r() < 0.4) return { ...blank, skipped: true }
  const who = g.seats.map((_, i) => i).filter((i) => !(ask.notSelf && i === seat) && !(ask.aliveOnly && !g.seats[i].seen) && !(ask.deadOnly && g.seats[i].seen))
  const want = (n: number) => (n >= ANY_COUNT ? Math.floor(r() * 3) : ask.fewer ? 1 + Math.floor(r() * n) : n)
  const roles = g.script.characters.filter((c) => !ask.roleTeams || ask.roleTeams.includes(c.team)).map((c) => c.name)
  return { ...blank, seats: pickN(who, want(ask.count ?? 0), r), roles: pickN(roles, want(ask.roles ?? 0), r), text: ask.withNote ? '照我说的做' : '', option: ask.options ? pickN(ask.options, 1, r)[0] : '' } // i18n-ignore 测试用
}

type Raw = Record<string, unknown>
/** 今晚照处理方式安排 */
export const usualWakes = (g: Game): Raw[] => slots(g).map((s) => ({ seat: s.seat + 1, role: s.role, do: !s.usual || s.do === 'no' ? 'no' : s.do === 'judge' ? 'judge' : 'ask', why: '照处理方式' })) // i18n-ignore 测试用
/** 判定后照处理方式改后面的安排：死了的不叫，该接着叫的加上 */
export function changedWakes(g: Game, ops: Raw[]): Raw[] {
  if (g.phase !== 'night') return []
  const before = new Set(rowsLeft(g).map((x) => `${x.seat}|${x.role}`))
  const then = rowsLeft(trial(g, readOps({ ops }, g, -1, '').ops)), key = (x: { seat: number; role: string }) => `${x.seat}|${x.role}`
  const now = new Set(then.map(key)), plan = g.tonight ?? [], had = new Set(plan.map(key))
  return [
    ...plan.filter((x) => !now.has(key(x))).map((x) => ({ seat: x.seat + 1, role: x.role, do: 'no', why: '局面变了' })), // i18n-ignore 测试用
    ...then.filter((x) => !had.has(key(x)) && !before.has(key(x))).map((x) => ({ seat: x.seat + 1, role: x.role, do: x.do === 'judge' ? 'judge' : 'ask' })),
  ]
}
/** 照能力文字粗粗判一下，只求流程走得动。chaos 是故意出错的比例 */
export function fakeAI(r: Rand, chaos = 0): AI {
  const judge = (g: Game, e: Event): Raw[] => {
    const at = (i: number) => i + 1
    switch (e.k) {
      case 'setup': case 'night': return []
      case 'learn': return e.items.map((x) => ({ do: 'tell', seat: at(x.seat), text: '1', info: true, fake: impairs(g, x.seat).length > 0 || deceived(g.seats[x.seat]) }))
      case 'info': return e.draft.map((d) => ({ do: 'tell', seat: at(d.seat), text: d.text }))
      case 'execute': return e.seat < 0 ? [{ do: 'win', side: storytellerExecuted(g) ?? 'good' }] : [{ do: 'execute', seat: at(e.seat), ...(r() < 0.1 ? { dies: false } : {}) }]
      case 'win': return r() < 0.8 ? [{ do: 'win', side: e.side }] : []
      case 'act': return [{ do: 'say', text: `${at(e.seat)}号发动了能力，没有事情发生` }] // i18n-ignore 测试用
      case 'consult': return [{ do: 'tell', seat: at(e.seat), text: '也许吧' }] // i18n-ignore 测试用
      case 'fix': return [{ do: 'say', text: '说书人更正：判定有误，已处理' }, ...(r() < 0.3 ? [{ do: g.seats[e.seat].alive ? 'die' : 'revive', seat: at(e.seat) }] : [])] // i18n-ignore 测试用
      case 'fiddler': case 'join': return []
      // 多半回答一句，有时算漏了，补叫他（见下面的 wakes）
      case 'missed': return r() < 0.7 ? [{ do: 'tell', seat: at(e.seat), text: '你的能力今晚不需要唤醒' }] : [] // i18n-ignore 测试用
      case 'nominate': return r() < 0.1 ? [{ do: 'die', seat: at(e.from) }] : r() < 0.05 ? [{ do: 'execute', seat: at(e.from) }] : []
      case 'vote': return r() < 0.2 ? [{ do: 'votes', count: e.count + 1 }] : []
      case 'dusk': case 'dawn': return r() < 0.1 ? [{ do: 'ask', seat: at(Math.floor(r() * g.seats.length)), open: true, ask: { seats: 1, line: '选一个人' } }] : [] // i18n-ignore 测试用
      case 'answers': case 'wake': {
        const w = e.k === 'answers' ? e.about : e
        if (w.k !== 'wake') return []
        if (w.seat < 0) {
          const minions = g.seats.map((_, i) => i).filter((i) => g.seats[i].alive && g.seats[i].side === 'evil')
          if (e.k === 'wake') return minions.map((seat) => ({ do: 'ask', seat: at(seat), ask: { seats: 1, line: '由谁照看' } })) // i18n-ignore 测试用
          const who = minions[0]
          return who === undefined ? [] : [{ do: 'mark', seat: at(who), mark: '照看小怪宝', kind: 'demon', until: 'dusk', by: 0 }, ...(g.n > 1 ? pickN(living(g), 1, r).map((s) => ({ do: 'die', seat: at(s) })) : [])] // i18n-ignore 测试用
        }
        const reply = e.k === 'answers' ? e.items[0].reply : w.reply
        const off = impairs(g, w.seat).length > 0 || (deceived(g.seats[w.seat]) && w.role !== g.seats[w.seat].role)
        const ability = roleOf(g.script, w.role)?.ability ?? ''
        const picked = reply?.seats ?? []
        if (!reply && /选/.test(ability) && r() < 0.3) return [{ do: 'ask', seat: at(w.seat), ask: { seats: 1, line: '选一个人' } }] // i18n-ignore 测试用
        if (isDemon(g, w.seat) && !off) return picked.filter((i) => g.seats[i].alive && !protects(g, i).length).map((i) => ({ do: 'die', seat: at(i) }))
        if (/得知/.test(ability)) return [{ do: 'tell', seat: at(w.seat), text: '有', info: true, fake: off }] // i18n-ignore 测试用
        if (/中毒|醉酒/.test(ability) && !off) return picked.map((i) => ({ do: 'mark', seat: at(i), mark: '中毒', kind: 'impair', until: 'dusk' })) // i18n-ignore 测试用
        if (/限一次/.test(ability) && reply && !reply.skipped) return [{ do: 'mark', seat: at(w.seat), mark: '已用', kind: 'used' }] // i18n-ignore 测试用
        return []
      }
    }
  }
  const mess = (g: Game): string => {
    const x = Math.floor(r() * 8), seat = 1 + Math.floor(r() * g.seats.length)
    if (x === 0) throw new Error('timeout')
    if (x === 1) return '我觉得应该没有事情发生。' // i18n-ignore 测试用
    if (x === 2) return '{"why":"x","ops":[{"do":"die","seat":99},{"do":"fly","seat":1}]}'
    if (x === 3) return '{"why":"x","ops":[{"do":"role","seat":1,"role":"不存在"},{"do":"mark","seat":2}]}'
    if (x === 4) return JSON.stringify({ why: 'x', ops: [{ do: 'die', seat }, { do: 'die', seat }, { do: 'revive', seat }] })
    if (x === 5) return JSON.stringify({ why: 'x', ops: [{ do: 'role', seat, role: pickN(g.script.characters, 1, r)[0].name }, { do: 'seem', seat, alive: r() < 0.5 }] })
    if (x === 6) return JSON.stringify({ why: 'x', ops: [{ do: 'ask', seat, ask: { seats: 1, may: true } }, { do: 'ability', seat, text: '你没有能力。' }, { do: 'endNoms' }] })
    return JSON.stringify({ why: 'x', ops: [{ do: 'gain', seat, role: pickN(g.script.characters, 1, r)[0].name }, { do: 'execute', seat }, { do: 'say', text: '有事情发生' }] })
  }
  return async (req) => {
    if (req.kind === 'understand') return '{"understood":"你选了这个人"}'
    if (req.kind === 'dm') {
      const g = req.game!, said = req.messages[0].text.split('他刚发来：').at(-1)!, role = g.plans.find((p) => p.day !== 'no' && said.includes(p.role)) // i18n-ignore 测试用
      if (role) return JSON.stringify({ reply: role.day === 'public' ? `你要公开发动${role.role}的能力。` : '已收到。', mistake: '', do: req.messages.length > 1 ? [] : [{ do: 'ability', role: role.role, seats: role.dayAsk?.count ? pickN(living(g), role.dayAsk.count, r).map((s) => s + 1) : [], roles: [], text: said.trim() }] }) // i18n-ignore 测试用
      if (r() < 0.3) return JSON.stringify({ reply: '已收到。', mistake: '', do: [pickN([{ do: 'missed' }, { do: 'ready' }, { do: 'confirm' }, { do: 'pick', seats: [1] }, { do: 'pick', skip: true }, { do: 'group', seats: [2, 99] }, { do: 'claim', role: g.script.characters[0].name }, { do: 'fly' }], 1, r)[0]] }) // i18n-ignore 测试用
    }
    if (req.kind === 'dm') return JSON.stringify(r() < 0.5 ? { reply: '核对过了，判定没有错误', mistake: '' } : { reply: '核对后确实有误，我会当众更正', mistake: '算错了' }) // i18n-ignore 测试用
    if (!req.game || !req.event || (req.kind !== 'judge' && req.kind !== 'night')) return '{}'
    if (r() < chaos) return mess(req.game)
    if (req.kind === 'night') return JSON.stringify({ wakes: usualWakes(req.game) })
    if (req.event.k === 'join') return JSON.stringify({ role: pickN(req.event.offer, 1, r)[0], side: r() < 0.7 ? 'good' : 'evil', first: 'no', other: 'no', dead: 'no', day: 'no', on: [], note: '', why: '随便给一个', ops: [] }) // i18n-ignore 测试用
    const ops = judge(req.game, req.event)
    return `好的：\n${JSON.stringify({ why: '照能力原文', ops, wakes: req.event.k === 'missed' && !ops.length ? [{ seat: req.event.seat + 1, role: req.game.seats[req.event.seat].card, do: 'judge' }] : changedWakes(req.game, ops) })}`
  }
}

export interface PlayHooks { step?: (g: Game) => void; /** 每走一步都存盘再读回来，像服务器重启 */ reload?: boolean; maxDays?: number }

/** 从头玩到分出胜负。玩家都随便选、随便投，返回最后的局；maxDays 天没分出胜负就停 */
export async function play(game: Game, ai: AI, r: Rand, { step, reload, maxDays = 25 }: PlayHooks = {}): Promise<{ game: Game; steps: number }> {
  let now = 1000
  let table = new Table(game, ai, { time: () => now })
  await table.start()
  let steps = 0
  const send = (i: Input) => table.input(i)
  for (; steps < 6000 && table.game.phase !== 'over' && table.game.n <= maxDays; steps++) {
    if (reload) { table = new Table(JSON.parse(JSON.stringify(table.game)) as Game, ai, { time: () => now }) }
    const g = table.game, w = g.wait
    step?.(g)
    if (!w) throw new Error('没有在等人，却停下来了')
    const seats = g.seats.map((_, i) => i)
    if (r() < 0.05) {
      await send({ t: 'dm', seat: pickN(seats, 1, r)[0], text: pickN(['是不是判错了', ...g.plans.filter((p) => p.day !== 'no').map((p) => p.role)], 1, r)[0] }) // i18n-ignore 测试用
      for (let k = 0; k < 6; k++) await send({ t: 'tick' })
      continue
    }
    if (w.t === 'answer') {
      const one = w.asks.find((a) => !w.answers[a.seat])!
      const no = await send({ t: 'reply', seat: one.seat, reply: w.then.k === 'fiddler' ? { ...anyReply(g, one.seat, one.ask, r), seats: pickN(seats.filter((i) => g.seats[i].side !== g.seats[one.seat].side), 1, r) } : anyReply(g, one.seat, one.ask, r) })
      // 没有合适的人可选（都死了）时只能跳过这一问
      if (no) { one.ask = { ...one.ask, canSkip: true }; await send({ t: 'reply', seat: one.seat, reply: { seats: [], roles: [], text: '', option: '', skipped: true } }) }
    } else if (w.t === 'confirm') await send({ t: 'confirm', seat: w.seat, ok: r() < 0.8 })
    else if (w.t === 'rest') { now = tickAt(g)!; await send({ t: 'tick' }) }
    else if (w.t === 'last') {
      if (r() < 0.15) await send({ t: 'missed', seat: pickN(seats, 1, r)[0] })
      now += LAST_GAP
      await send({ t: 'tick' })
    } else if (w.t === 'poll') await send({ t: 'poll', seat: seats.find((i) => w.votes[i] === undefined)!, ok: r() < 0.6 })
    else if (w.t === 'exile') await send({ t: 'poll', seat: seats.find((i) => w.votes[i] === undefined)!, ok: r() < 0.6 })
    else if (w.t === 'duel') await send({ t: 'back', seat: seats.find((i) => w.votes[i] === undefined)!, to: pickN(w.seats, 1, r)[0] })
    else if (w.t === 'talk') {
      if (r() < 0.03) await send({ t: 'fiddle', seat: pickN(seats, 1, r)[0] })
      if (g.wait === w && r() < 0.03) await send({ t: 'join', seat: g.seats.length })
      const guest = g.seats.findIndex((s) => s.traveler && s.seen)
      if (g.wait === w && guest >= 0 && r() < 0.05) await send({ t: 'exile', seat: pickN(seats, 1, r)[0], to: guest })
      if (g.wait !== w) continue
      if (r() < 0.3) {
        const role = pickN(g.plans.filter((p) => p.day !== 'no'), 1, r)[0]
        if (role) await send({ t: role.day === 'public' ? 'act' : 'consult', seat: pickN(seats, 1, r)[0], role: role.role, reply: { seats: pickN(seats, 1, r), roles: [], text: '', option: '', skipped: false } })
      }
      const next = seats.find((i) => g.wait?.t === 'talk' && !g.wait.ready.includes(i))
      if (next !== undefined) await send({ t: 'ready', seat: next, on: true })
    } else if (w.t === 'noms') {
      const from = pickN(living(g), 1, r)[0]
      if (r() < 0.6) await send({ t: 'nominate', from, to: pickN(seats, 1, r)[0] })
      else { now += NOMS_GAP; await send({ t: 'tick' }) }
    } else if (w.t === 'speech') {
      for (const i of [w.from, w.to]) if (i >= 0) await send({ t: 'spoken', seat: i })
    } else {
      for (const i of seats) if (r() < 0.55) await send({ t: 'hand', seat: i, up: true })
      now += VOTE_LEAD + VOTE_STEP * g.seats.length + VOTE_TAIL
      await send({ t: 'tick' })
    }
  }
  return { game: table.game, steps }
}

/** 剧本能不能配出这么多人的标准配置（测试挑人数用） */
export const fits = (s: Script, players: number) => (['townsfolk', 'outsider', 'minion', 'demon'] as const).every((t, i) => s.characters.filter((c) => c.team === t).length >= counts(players)[i])
export { planOf, teamOf }
