// 算战绩、画时间线之前先把整局记录整理一遍：说书人在魔典上的有些操作不是局里真的发生了的事。
// 纯函数，不用翻译、不改传进来的记录；网页和中转（playMetrics.ts、timeline.ts）都用，免得两边认法不一样
import type { GameLogEntry } from './types'
import { STORYTELLER_SEAT, isExile, voteCount } from './deathRules'
import { PSEUDO, isRoleName, markedRoleName, roleKey } from './roleNames'
import { sideOf, type Side } from './side'
import { realLife, seenLife } from './life'
import { isSkip, picksOf, rolePicksOf } from './picks'

const MINION = 2, DEMON = 3, TRAVELER = 4
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : [])
const cardOf = (e: GameLogEntry) => (Array.isArray(e.playerCharacters) ? String(e.playerCharacters[0] ?? '') : '')
const isPhase = (t: number) => t === 9 || t === 10 || t === 11

/**
 * 点错了死亡：点死、紧接着（中间没有别的记录）又点复活，当没发生过；反过来，点复活、紧接着又点死（误点了死人的号码）也一样，还是原来那次死亡。
 * 局里有能当晚救活人的角色时分不清，不动
 */
export function dropMisclicks(logs: GameLogEntry[]): GameLogEntry[] {
  if (logs.some((e) => e.type === 0 && ['教授', '沙巴洛斯'].some((r) => isRoleName(cardOf(e), r)))) return logs // i18n-ignore 角色名
  const out: GameLogEntry[] = []
  for (const e of logs) {
    const last = out.at(-1)
    if (last && last.messager === e.messager && last.life === e.life && ((e.type === 12 && last.type === 6) || (e.type === 6 && last.type === 12))) out.pop()
    else out.push(e)
  }
  return out
}

/** 能让人活过来的能力：有这种角色在场，当晚死了又活的可能是真的 */
const REVIVES = /复活|起死回生|重生|反刍|resurrect|regurgitat|come(?:s)? back to life/i // i18n-ignore 匹配能力文字
/** 不是爪牙、恶魔，开局就是邪恶的角色。存档里没留能力的按名字认 */
const BORN_EVIL = /^你是邪恶/ // i18n-ignore 同上
export const bornEvil = (name: string, ability?: string): boolean =>
  (ability ? BORN_EVIL.test(ability) : ['兰斯洛特', '破誓者'].some((r) => isRoleName(name, r))) // i18n-ignore 角色名
/** 战绩的复盘里要留着的能力（整理记录时要认） */
export const keepsAbility = (ability: string): boolean => REVIVES.test(ability) || BORN_EVIL.test(ability)

/**
 * 同一个夜晚（白天）里死了又活：说书人先点了死亡，后来恶魔改刀、女武神替死、发现他死不了，才点回来的，当没死过。
 * 局里有能让人活过来的角色时分不清，不动
 */
function dropUndoneDeaths(logs: GameLogEntry[], game: Record<string, unknown>): GameLogEntry[] {
  if (logs.some((e) => e.type === 0 && ['教授', '沙巴洛斯'].some((r) => isRoleName(cardOf(e), r)))) return logs // i18n-ignore 角色名
  const abilities = ['playersAssignedCharacters', 'playableCharacters', 'characters', 'travelers'].flatMap((k) => (Array.isArray(game[k]) ? game[k] as ({ name?: unknown; ability?: unknown } | null)[] : []))
  const held = new Set(logs.flatMap((e) => (e.type === 0 ? [cardOf(e)] : [])))
  if (abilities.some((c) => held.has(String(c?.name ?? '')) && REVIVES.test(String(c?.ability ?? '')))) return logs
  const out: (GameLogEntry | null)[] = []
  /** 这个阶段里谁死了：他的死亡在 out 里的位置 */
  const died = new Map<number, number>()
  for (const e of logs) {
    if (isPhase(e.type)) died.clear()
    const at = died.get(e.messager)
    if (e.type === 12 && at !== undefined && out[at]?.life === e.life) { out[at] = null; died.delete(e.messager); continue }
    if (e.type === 6) died.set(e.messager, out.length)
    out.push(e)
  }
  return out.filter((e): e is GameLogEntry => !!e)
}

/**
 * 开局前挂的这个标记说的是不是他的真实身份：“是解离患者”“是酒鬼”，或者拿着镇民牌的双生花挂的同名标记（same，有人直接拿着这张牌就不算，调用的地方判断）。
 * 要是这个角色自己的标记，类型才对得上；魔典自带的“爪牙”“恶魔”不是角色
 */
export function secretRole(e: GameLogEntry): { name: string; team: number; same: boolean } | null {
  const from = String(e.source || e.playerCharacters?.[1] || '').trim(), team = nums(e.playerTeams)[1]
  const m = e.type === 1 ? markedRoleName(String(e.message ?? ''), from) : null
  if (!m || team === undefined || team >= TRAVELER || PSEUDO.has(m.name)) return null
  return roleKey(m.name).toLowerCase() === roleKey(from).toLowerCase() ? { ...m, team } : null
}

/** 一次发好几个人的记录，里面没写是哪几个座位 */
const isBatch = (e: GameLogEntry) => e.type === 3 && e.messager === STORYTELLER_SEAT && /^(?:把角色发到了|Dealt characters to )/.test(String(e.message ?? '')) // i18n-ignore 认记录里的文字
/** 说书人单独发给某个座位的一条：发给几号，发的是哪张牌（role），或者写了什么（text） */
function sentTo(e: GameLogEntry): { seat: number; role?: string; text: string } | null {
  if (e.type !== 3 || e.messager !== STORYTELLER_SEAT) return null
  const m = /^(?:发给(\d+)号：|To #(\d+): )([\s\S]*)$/.exec(String(e.message ?? '')) // i18n-ignore
  if (!m) return null
  const text = m[3].trim()
  // 另挑了一张发的写着“（真实是某某）”，手机上看到的是前面那张
  const role = /^(?:角色：|Character: )([\s\S]+?)(?:（真实是[\s\S]*| \(really [\s\S]*)?$/.exec(text)?.[1] // i18n-ignore
  return { seat: typeof e.sentTo === 'number' ? e.sentTo : Number(m[1] ?? m[2]), role, text }
}

/**
 * 换角色以说书人把新角色发给了那个人为准（2026-12-10 用户定的）：没发给他的是在魔典上临时改的（比如给间谍看假魔典）或者点错了，当没换过。
 * - 单独发过角色，或者写给他“你变成了某某”，就是换了；先发（先写）后改魔典的也算；
 * - 一次发给好几个人的记录里没写是谁，当时手上拿着新牌就算发了；夜里换掉、紧接着的白天又换回来的不算；
 * - 整局没用手机发过角色（举设备给玩家看）分不清，换了就算，夜里换掉、白天换回来的不算；
 * - 一个阶段里换来换去最后还是原来那张的，不算
 */
function dropUnsentRoles(logs: GameLogEntry[]): GameLogEntry[] {
  const start = logs.findIndex((e) => e.type === 8 || isPhase(e.type))
  if (start < 0) return logs
  const sent = logs.map(sentTo)
  const byPhone = logs.some((e, i) => isBatch(e) || !!sent[i]?.role)
  const drop = new Set<number>()
  let phase = 0
  const night: boolean[] = [true]
  const first = new Map<number, string>()
  /** 每个座位开局后的“获得角色”：按阶段分组（下标） */
  const gains = new Map<number, { phase: number; at: number[] }[]>()
  logs.forEach((e, i) => {
    if (isPhase(e.type)) night[++phase] = e.type !== 10
    if (e.type !== 0 || !cardOf(e)) return
    if (i < start) { first.set(e.messager, cardOf(e)); return }
    const groups = gains.get(e.messager) ?? []
    gains.set(e.messager, groups)
    if (groups.at(-1)?.phase === phase) groups.at(-1)!.at.push(i)
    else groups.push({ phase, at: [i] })
  })
  for (const [seat, groups] of gains) {
    let card = first.get(seat), since = start
    groups.forEach(({ phase: p, at }, k) => {
      const end = cardOf(logs[at.at(-1)!]), next = groups[k + 1]
      if (end === card) { at.forEach((i) => drop.add(i)); return }
      if (card !== undefined) {
        const until = next?.at[0] ?? logs.length
        const told = sent.some((s, i) => !!s && s.seat === seat && i > since && i < until
          && (s.role !== undefined ? s.role === end || (i > at[0] && s.role !== card) : s.text.includes(end) && /变|become/i.test(s.text))) // i18n-ignore
        const back = night[p] && next?.phase === p + 1 && night[p + 1] === false && next.at.some((i) => cardOf(logs[i]) === card)
        const maybe = !back && (!byPhone || logs.some((e, i) => i > at.at(-1)! && i < until && isBatch(e)))
        if (!told && !maybe) { at.forEach((i) => drop.add(i)); return }
      }
      card = end
      since = at.at(-1)!
    })
  }
  return drop.size ? logs.filter((_, i) => !drop.has(i)) : logs
}

/**
 * “善良”“邪恶”标记被移除、倒置（暂不生效）了就不再算（2026-12-22 用户定的），恢复生效又算。算战绩、画时间线只看“加标记”那条，所以：
 * - 同一个阶段里加上又移除、倒置，当没加过；倒置又恢复，当没动过；
 * - 隔了阶段的，移除、倒置那一刻起变回他自己那边（补一条“善良”或“邪恶”），恢复那一刻再变过去。
 * 开局就倒置着的“是某某”、角色自己的同名标记也当没加过，开局阵营不按它算
 */
function undoSideTags(logs: GameLogEntry[]): GameLogEntry[] {
  if (!logs.some((e) => e.type === 14 || e.type === 15)) return logs
  /** evt：让它变成现在这样的那条记录在 out 里的位置（没写记录是 -1），phase：在哪个阶段 */
  interface Tag { effect: string; side: Side | null; on: boolean; evt: number; phase: number }
  const out: (GameLogEntry | null)[] = []
  const tags = new Map<number, Tag[]>(), cards = new Map<number, number>(), real = new Map<number, number>()
  let phase = 0, started = false
  const sideNow = (who: number): Side => {
    const team = real.get(who) ?? cards.get(who)
    const own: Side = team === MINION || team === DEMON ? 'evil' : 'good', other: Side = own === 'evil' ? 'good' : 'evil'
    return (tags.get(who) ?? []).some((x) => x.on && x.side === other) ? other : own
  }
  for (const e of logs) {
    const who = e.messager, effect = String(e.message ?? '')
    if (e.type === 8 || isPhase(e.type)) { started = true; phase += isPhase(e.type) ? 1 : 0 }
    if (e.type === 0) { const t = nums(e.playerTeams)[0]; if (t !== undefined) cards.set(who, bornEvil(cardOf(e)) ? MINION : t) }
    if (e.type === 1) {
      const side = sideOf(effect), from = String(e.playerCharacters?.[1] ?? e.source ?? '')
      const role = started ? null : markedRoleName(effect, from)
      if (side || role) {
        tags.set(who, [...(tags.get(who) ?? []), { effect, side, on: true, evt: out.length, phase }])
        const t = nums(e.playerTeams)[1]
        if (role && !side && role.name === from && t !== undefined && t < TRAVELER) real.set(who, t)
      }
    }
    const tag = e.type === 14 || e.type === 15 ? (tags.get(who) ?? []).filter((x) => x.effect === effect && (e.type === 15 || x.on)).at(-1) : undefined
    if (!tag) {
      // 移除的是已经倒置的：早就不算了
      if (e.type === 14) tags.set(who, (tags.get(who) ?? []).filter((x) => x.effect !== effect))
      out.push(e)
      continue
    }
    const before = sideNow(who)
    tag.on = e.type === 15 && !tag.on
    if (tag.side === null) {
      // “是某某”：只管开局前就倒置着的
      if (!started && !tag.on) { out[tag.evt] = null; real.delete(who) }
    } else {
      const now = sideNow(who)
      if (tag.phase === phase && tag.evt >= 0) { out[tag.evt] = null; tag.evt = -1 }
      else if (now !== before) {
        tag.evt = out.length
        out.push({ ...e, id: `${e.id}-side`, type: 1, message: now === 'good' ? '善良' : '邪恶', source: '说书人' }) // i18n-ignore 记录的字段是数据
      } else tag.evt = -1
      tag.phase = phase
    }
    if (e.type === 14) tags.set(who, tags.get(who)!.filter((x) => x !== tag))
    out.push(e)
  }
  return out.filter((e): e is GameLogEntry => !!e)
}

/** 能力里写着一晚可以多选一次的（回响、食人魔“额外选择”，帕克“再选择”） */
const PICKS_AGAIN = /(?:额外|再次?|另外)选择|可叠加|choose (?:an(?:other| additional)|again)/i // i18n-ignore 匹配能力文字

/** repicked 查能力要用的：发到手的牌和剧本的角色 */
type Ability = { name?: unknown; ability?: unknown }
export const abilitiesOf = (...lists: unknown[]): Map<string, string> => new Map(lists.flatMap((l) => (Array.isArray(l) ? l as (Ability | null)[] : []))
  .flatMap((c) => (typeof c?.name === 'string' && typeof c.ability === 'string' && c.ability ? [[c.name, c.ability] as [string, string]] : [])))

/**
 * 同一晚让他重选了一次（说书人又发了一次同样的“请选”），以最后一次为准，前面选的、点的“这次不发动”当没有过。
 * 中间换了角色的（哲学家选完巫女又按巫女选人）、两次“请选”要的不一样的，是两件事，都留着。
 * 能力本来就让他一晚多选一次的，分不清是改选还是多选，也都留着；查不到能力的一样
 */
export function repicked(logs: GameLogEntry[], abilities: Map<string, string>): Set<GameLogEntry> {
  const role = new Map<number, string>()
  const drop = new Set<GameLogEntry>()
  /** 今晚每个座位选过的：shape 是让他选什么（“1 名玩家”），以前的记录没写就看选的是人还是角色 */
  let tonight = new Map<number, { e: GameLogEntry; shape: string }[]>(), night = false
  const asked = new Map<number, string>()
  for (const e of logs) {
    if (isPhase(e.type)) { night = e.type !== 10; tonight = new Map(); continue }
    if (e.type === 0) { tonight.delete(e.messager); asked.delete(e.messager); role.set(e.messager, String(e.playerCharacters?.[0] ?? '')); continue }
    const to = sentTo(e)
    if (to && /^(?:请选 |Choose )/.test(to.text)) asked.set(to.seat, to.text.split('\n')[0].trim()) // i18n-ignore 认记录里的文字
    if (!night || e.type !== 3 || e.messager < 1 || e.messager >= STORYTELLER_SEAT) continue
    const skip = isSkip(e), seats = picksOf(e).length > 0, roles = rolePicksOf(e).length > 0
    if (!skip && !seats && !roles) continue
    const ability = abilities.get(role.get(e.messager) ?? '')
    if (!ability || PICKS_AGAIN.test(ability)) continue
    const shape = asked.get(e.messager) ?? (skip ? 'seats' : seats ? (roles ? 'both' : 'seats') : 'roles'), before = tonight.get(e.messager) ?? []
    before.filter((x) => x.shape === shape).forEach((x) => drop.add(x.e))
    tonight.set(e.messager, [...before.filter((x) => x.shape !== shape), { e, shape }])
  }
  return drop
}
function dropRepicks(logs: GameLogEntry[], abilities: Map<string, string>): GameLogEntry[] {
  const drop = repicked(logs, abilities)
  return drop.size ? logs.filter((e) => !drop.has(e)) : logs
}

/**
 * 最后一天投票处决了人、游戏就此结束，说书人没点死亡就点了“结束游戏”：补上他的死亡。
 * 只认和胜负对得上的：得票最多的只有他、票数过半；他是恶魔、善良赢了，或者他不是恶魔、处决后只剩两个人、邪恶赢了
 */
function finalExecution(logs: GameLogEntry[], winner: unknown, seats: number, demonCard: (seat: number) => boolean): { logs: GameLogEntry[]; executed: number } {
  const none = { logs, executed: 0 }
  if (winner !== 'good' && winner !== 'evil') return none
  const dead = new Set<number>(), travelers = new Set<number>(), team = new Map<number, number>()
  let day = false, round: { who: number; votes: number; need: number; at: number }[] = []
  let open: { who: number; votes: number; need: number; at: number } | null = null
  logs.forEach((e, i) => {
    if (isPhase(e.type)) { day = e.type === 10; round = []; open = null }
    else if (e.type === 0) {
      const t = nums(e.playerTeams)[0]
      if (t !== undefined) team.set(e.messager, t)
      if (t === TRAVELER) travelers.add(e.messager)
      else travelers.delete(e.messager)
    } else if (e.type === 4) {
      const who = nums(e.playerNumbers)[1]
      open = who && !isExile(e) ? { who, votes: 0, need: Math.ceil((seats - dead.size) / 2), at: i } : null
      if (open) round.push(open)
    } else if (e.type === 5 && open) {
      open.votes = voteCount(e)
      if (typeof e.alive === 'number') open.need = Math.ceil(e.alive / 2)
      open.at = i
    }
    // 今天有人死了（处决了，或者别的死法）：只看之后的提名
    else if (e.type === 6) { if (seenLife(e)) dead.add(e.messager); round = []; open = null }
    else if (e.type === 12) { if (seenLife(e)) dead.delete(e.messager) }
  })
  if (!day || !round.length) return none
  const top = Math.max(...round.map((x) => x.votes))
  const tops = round.filter((x) => x.votes === top)
  const x = tops[0]
  if (tops.length !== 1 || x.need <= 0 || top < x.need || x.who < 1 || x.who > seats || dead.has(x.who) || travelers.has(x.who)) return none
  const demon = team.has(x.who) ? team.get(x.who) === DEMON : demonCard(x.who)
  const left = seats - new Set([...dead, ...travelers, x.who]).size
  if (demon ? winner !== 'good' : winner !== 'evil' || left > 2) return none
  // 记在最后一次投票后面
  const last = Math.max(...round.map((r) => r.at))
  const death = { ...logs[x.at], id: `${logs[x.at].id}-final`, type: 6, messager: x.who, message: '', playerNumbers: [x.who], playerCharacters: [], playerTeams: [], logText: '' } as GameLogEntry
  return { logs: [...logs.slice(0, last + 1), death, ...logs.slice(last + 1)], executed: x.who }
}

/**
 * 游戏结束以后说书人还在魔典上点（把人都点死、挪标记）：那些不是局里的事，记录截到“游戏结束”，死活退回结束那一刻（2026-12-30 万有引力散场后点死了 7 个人，说书战绩成了一晚死 9 人）。
 * 结束后接着玩、又结束一次的按最后一次截；接着玩、没再点结束的（后面还有白天黑夜）和没有这条记录的旧存档原样返回
 */
export function atEnd<T>(game: T): T {
  const g = (game && typeof game === 'object' ? game : {}) as { allLogs?: unknown; playersIsAlive?: unknown; winner?: unknown }
  if (!g.winner || !Array.isArray(g.allLogs)) return game
  const logs = g.allLogs as (GameLogEntry | null)[], end = logs.findLastIndex((e) => e?.source === 'end')
  if (end < 0 || end === logs.length - 1 || logs.slice(end + 1).some((e) => e && isPhase(e.type))) return game
  const alive = Array.isArray(g.playersIsAlive) ? [...g.playersIsAlive] as unknown[] : null
  for (const e of logs.slice(end + 1).reverse()) if (alive && e && realLife(e) && (e.type === 6 || e.type === 12) && e.messager >= 1 && e.messager <= alive.length) alive[e.messager - 1] = e.type === 6
  return { ...game, allLogs: logs.slice(0, end + 1), ...(alive ? { playersIsAlive: alive } : {}) }
}

/** 整理好的记录，和结束时每个座位的死活（补上了最后一次处决的；存档里没写就是 undefined） */
export function tidyGame(save: unknown): { logs: GameLogEntry[]; alive: boolean[] | undefined } {
  const game = atEnd(save)
  const g = (game && typeof game === 'object' ? game : {}) as Record<string, unknown> & { allLogs?: unknown; winner?: unknown; characters?: unknown; playersAssignedCharacters?: unknown; playersIsAlive?: unknown }
  const raw = (Array.isArray(g.allLogs) ? g.allLogs : []).filter((e): e is GameLogEntry => !!e && typeof e === 'object' && typeof (e as GameLogEntry).type === 'number')
  const cards = (Array.isArray(g.playersAssignedCharacters) ? g.playersAssignedCharacters : []) as ({ team?: unknown } | null)[]
  const done = finalExecution(undoSideTags(dropRepicks(dropUnsentRoles(dropUndoneDeaths(dropMisclicks(raw), g)), abilitiesOf(g.characters, cards))), g.winner, cards.length, (n) => cards[n - 1]?.team === 'demon')
  const alive = Array.isArray(g.playersIsAlive) && g.playersIsAlive.length ? g.playersIsAlive.map((a, i) => a === true && i !== done.executed - 1) : undefined
  return { logs: done.logs, alive }
}
