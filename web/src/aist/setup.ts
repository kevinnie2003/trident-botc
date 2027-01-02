// AI 说书开局：读剧本定处理方式、配板、随机发牌、定酒鬼干扰项和恶魔伪装。每一步 AI 交不出能用的，就用代码配的一套
import { aiExtractJSON } from '../ai/json'
import { isPseudoRole } from '../game/roleNames'
import type { AI, AskAI } from './engine'
import { blankDay } from './engine'
import { apply, isObj, readOps, readPlans, seatNo } from './ops'
import { bagSystem, bagUser, dealSystem, dealUser, fixPrompt, planSystem, planUser } from './prompts'
import { counts, deceived, evilTeam, guessPlan, isCannibal, isDemon, noEvil, PLAYED, roleOf, teamOf } from './table'
import { canTravel } from './unable'
import { tagTexts } from '../game/tagChoices'
import type { Character, Reminder } from '../game/types'
import type { FabledState, Game, RolePlan, Script, Seat, Side } from './types'
import { sameRule } from './types'

type Rand = () => number

/** 剧本自己写了旅行者就用它的，一个能用的都没有就用官方的 */
const travelersOf = (l: readonly Character[]) => { const out = l.filter((c, i) => c.team === 'traveler' && canTravel(c.ability) && l.findIndex((x) => x.name === c.name) === i); return out.length ? out : null }

/** 读好的剧本里 AI 说书要用的：角色、相克、剧本带的传奇角色 */
export const toScript = (d: { playName: string; characters: Character[]; travelers?: Character[]; jinxList: { name: string; description: string }[]; fabled: Character[]; infoOrder: [number, number]; allReminders?: Reminder[] }): Script => ({
  name: d.playName,
  // 旅行者另外放；读剧本时补上的官方传奇、“善良”“邪恶”这些不要
  characters: d.characters.filter((c, i) => PLAYED.includes(c.team) && !isPseudoRole(c.name) && d.characters.findIndex((x) => x.name === c.name) === i),
  travelers: travelersOf(d.travelers ?? []) ?? travelersOf(d.characters) ?? [],
  // 相克写了夜晚顺序的，读剧本时留在角色里（team 不是玩家的四种）
  rules: [...d.fabled.map((c) => ({ name: c.name, text: c.ability, fabled: true as const })), ...d.jinxList.map((j) => ({ name: j.name, text: j.description }))].filter((r) => r.text).map((r) => {
    const c = [...d.fabled, ...d.characters].find((x) => x.name === r.name && !PLAYED.includes(x.team) && (x.firstNightOrder || x.otherNightOrder))
    return c ? { ...r, night: [c.firstNightOrder, c.otherNightOrder] as [number, number] } : r
  }),
  infoOrder: d.infoOrder, reminders: tagTexts(d.allReminders ?? []),
})

const shuffled = <T>(list: readonly T[], rand: Rand): T[] => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out
}
/** 去掉这一局不用的角色、特殊规则，和提到它们的相克 */
export const without = (s: Script, out: readonly string[]): Script => (out.length ? {
  ...s, characters: s.characters.filter((c) => !out.includes(c.name)), banned: s.characters.filter((c) => out.includes(c.name)),
  rules: s.rules.filter((r) => !out.includes(r.name) && !r.name.split(/[&＆]/).some((x) => out.includes(x.trim()))),
} : s)
const inTeam = (s: Script, team: string) => s.characters.filter((c) => c.team === team)
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()) : [])

/** 问一次，读不懂或者有问题就带着问题再问一次。read 返回问题的列表，空的就是能用了 */
async function twice(ai: AI, kind: AskAI['kind'], system: string, user: string, read: (reply: Record<string, unknown>) => string[]): Promise<boolean> {
  const messages: AskAI['messages'] = [{ role: 'user', text: user }]
  for (let i = 0; i < 2; i++) {
    let text = ''
    try { text = await ai({ kind, system, messages: [...messages] }) } catch { continue }
    const reply = aiExtractJSON(text)
    const bad = isObj(reply) ? read(reply) : ['不是合法的 JSON 对象'] // i18n-ignore 写给 AI 的
    if (!bad.length) return true
    messages.push({ role: 'assistant', text }, { role: 'user', text: fixPrompt(bad) })
  }
  return false
}

/** 一组最多几个角色。整份一次读要一两分钟，还容易写到一半被截断 */
const GROUP = 5
/** 读剧本：分几组同时读。had 是上次读到一半存下的，got 每读好一组叫一次 */
export async function makePlans(ai: AI, script: Script, had: readonly RolePlan[] = [], got?: (done: RolePlan[]) => void): Promise<RolePlan[]> {
  const all = script.characters.filter((c) => PLAYED.includes(c.team)).map(guessPlan)
  // 能力文字就看得出做不到的，不用再读
  const base = all.filter((p) => !p.cannot), here = without(script, all.filter((p) => p.cannot).map((p) => p.role))
  const size = Math.ceil(base.length / Math.max(1, Math.ceil(base.length / GROUP)))
  const groups = Array.from({ length: Math.ceil(base.length / (size || 1)) }, (_, i) => base.slice(i * size, (i + 1) * size))
  const done = [...had]
  await Promise.all(groups.map(async (group, i) => {
    if (group.every((p) => done.some((x) => x.role === p.role))) return
    let plans = group
    const wrote = new Set<string>()
    await twice(ai, 'plan', planSystem, planUser(here, group.map((p) => p.role), i === 0), (r) => {
      // 第二次只补了漏的也行：上次读到的留着
      plans = readPlans(i ? { ...r, rules_cannot: [] } : r, here, plans)
      if (!Array.isArray(r.roles)) return ['没有 roles 数组'] // i18n-ignore 写给 AI 的
      const roles = r.roles.filter(isObj).map((x) => String(x.role).trim()), missed = group.filter((p) => !roles.includes(p.role) && !wrote.has(p.role))
      roles.forEach((x) => wrote.add(x))
      return missed.length ? [`漏了 ${missed.map((p) => p.role).join('、')}，角色名要和剧本完全一样`] : [] // i18n-ignore 写给 AI 的
    })
    done.push(...plans)
    got?.([...done])
  }))
  // 照剧本的顺序排，特殊规则放最后
  return [...all.map((p) => done.find((x) => x.role === p.role) ?? p), ...done.filter((x) => !all.some((p) => p.role === x.role))]
}

/** 代码自己配的一套：不碰会改人数、要替牌的角色 */
export function plainBag(script: Script, players: number, rand: Rand): string[] {
  return (['townsfolk', 'outsider', 'minion', 'demon'] as const).flatMap((team, i) => {
    const all = shuffled(inTeam(script, team).filter((c) => !noEvil(c.ability)), rand)
    return [...all.filter((c) => !c.setup), ...all.filter((c) => c.setup)].slice(0, counts(players)[i]).map((c) => c.name)
  })
}

const seatOf = (script: Script, card: string): Seat => ({ card, role: card, side: evilTeam(teamOf(script, card)) ? 'evil' : 'good', alive: true, seen: true, ghost: true, marks: [], gains: [] })

const allFabled = (s: Script): FabledState[] => s.rules.filter((r) => r.fabled).map((r, i, l) => { const no = l.slice(0, i).filter((x) => x.name === r.name).length; return { name: r.name, on: true, ...(no ? { no } : {}) } })
/** 读传奇、奇遇角色在不在场。写进剧本的都在场，AI 只能把做不到的（cannot）写成不在场。没写到的算在场，漏了的、写错的放进 bad */
export function readFabled(v: unknown, script: Script): { list: FabledState[]; bad: string[] } {
  const got = Array.isArray(v) ? v.filter(isObj) : [], bad: string[] = []
  const list = allFabled(script).flatMap((f): FabledState[] => {
    // 同名的按先后一个对一个，少写的算在场
    const same = got.filter((r) => typeof r.name === 'string' && r.name.trim() === f.name), x = same[f.no ?? 0]
    if (!x) { if (!same.length) bad.push(`fabled 里没有写“${f.name}”在不在场`); return [f] }
    const say = typeof x.say === 'string' ? x.say.trim().slice(0, 120) : ''
    const on = x.on !== false || x.cannot !== true
    return x.skip === true ? [] : [{ ...f, on, ...(on && say ? { say } : {}) }]
  })
  return { list, bad }
}
/** 这一局用的剧本：不在场的、只是署名的传奇角色去掉，当众说过的写在规则后面 */
export const withFabled = (script: Script, list: readonly FabledState[]): Script => ({
  ...script, rules: script.rules.flatMap((r, i) => {
    const f = list.find((x) => sameRule(script.rules, i, x))
    return !r.fabled ? [r] : !f?.on ? [] : [f.say ? { ...r, text: `${r.text}（开局已公布：${f.say}）` } : r] // i18n-ignore 写给 AI 的
  }),
})

export function blankGame(script: Script, plans: RolePlan[], cards: readonly string[]): Game {
  return {
    script, plans, seats: cards.map((c) => seatOf(script, c)), bluffs: [], extras: [], odd: false, phase: 'night', n: 1, ...(allFabled(script).length ? { fabled: allFabled(script) } : {}), woken: [], cursor: [-1, -9], tonight: null, declined: [], dusk: cards.map(() => true),
    diedToday: [], diedTonight: [], day: blankDay(), wait: null, paused: null, todo: [], held: [], heldAsks: [], mail: [], fixes: [], log: [], rulings: [], groups: [], over: null,
  }
}

/** 配板的起点：爪牙、恶魔全部随机抽，镇民抽两个，有外来者的抽一个。剩下的由 AI 配 */
export function starters(script: Script, players: number, rand: Rand): string[] {
  const [, outsiders, minions, demons] = counts(players)
  const some = (team: string, n: number) => shuffled(inTeam(script, team), rand).slice(0, n).map((c) => c.name)
  // 抽到无神论者的，这一局没有爪牙和恶魔
  const good = some('townsfolk', 4)
  const lone = good.slice(0, 2).find((x) => noEvil(roleOf(script, x)?.ability ?? ''))
  if (lone) return [lone, ...good.filter((x) => x !== lone), ...some('outsider', 1)]
  return [...some('demon', demons), ...some('minion', minions), ...some('outsider', Math.min(1, outsiders)), ...good.slice(0, 2)]
}

/** 让爪牙和恶魔互相不认识的能力（罂粟种植者、密码学家这类） */
const STRANGERS = /(?:爪牙|恶魔|邪恶)[^。；]{0,8}(?:互相不|互不|不再互相|不会互相)认识|(?:do not|don['’]t) know each other/i // i18n-ignore 匹配能力文字
const strangers = (script: Script, name: string) => STRANGERS.test(roleOf(script, name)?.ability ?? '')
/** 首夜互认过，邪恶方就知道这个角色不在场，拿来当伪装没有用（用户 2027-01-01）。本来就有人让他们不认识的，看不出来，不算 */
const seenThrough = (script: Script, used: readonly string[], name: string) =>
  strangers(script, name) && !used.some((x) => strangers(script, x)) && !script.rules.some((r) => STRANGERS.test(r.text))

/** 随机几个不在场的镇民，当恶魔伪装 */
const absent = (script: Script, used: readonly string[], n: number, rand: Rand): string[] =>
  shuffled(inTeam(script, 'townsfolk').filter((c) => !used.includes(c.name) && !seenThrough(script, used, c.name)), rand).slice(0, n).map((c) => c.name)

/** 按 AI 定的布置桌子，返回不对的地方 */
function arrange(g: Game, r: Record<string, unknown>): string[] {
  const bad: string[] = [], n = g.seats.length
  for (const pair of Array.isArray(r.swaps) ? r.swaps : []) {
    const [a, b] = Array.isArray(pair) ? pair.map((x) => seatNo(x, n)) : [-1, -1]
    if (a < 0 || b < 0 || a === b) { bad.push('swaps 里的座位号不对'); continue }
    ;[g.seats[a], g.seats[b]] = [g.seats[b], g.seats[a]]
  }
  for (const h of Array.isArray(r.hidden) ? r.hidden.filter(isObj) : []) {
    const at = seatNo(h.seat, n), role = roleOf(g.script, String(h.role ?? '').trim())
    if (at < 0 || !role) { bad.push(`hidden 里的座位或角色不对：${JSON.stringify(h)}`); continue }
    const s = g.seats[at]
    s.role = role.name
    s.side = evilTeam(role.team) ? 'evil' : 'good'
    if (deceived(s) && (h.wake === 'card' || h.wake === 'role' || h.wake === 'both')) s.wake = h.wake
  }
  for (const x of Array.isArray(r.sides) ? r.sides.filter(isObj) : []) {
    const at = seatNo(x.seat, n)
    if (at < 0 || (x.side !== 'good' && x.side !== 'evil')) { bad.push('sides 写得不对'); continue }
    g.seats[at].side = x.side as Side
  }
  // 开局就另有一个角色的能力（炼金术士、科学怪人让恶魔得到的），说书人另外写的能力（失忆者）
  for (const x of Array.isArray(r.gains) ? r.gains.filter(isObj) : []) {
    const at = seatNo(x.seat, n), role = roleOf(g.script, String(x.role ?? '').trim())
    if (at < 0 || !role) { bad.push(`gains 里的座位或角色不对：${JSON.stringify(x)}`); continue }
    const s = g.seats[at]
    if (s.gains.includes(role.name) || s.role === role.name) continue
    s.gains.push(role.name)
    if (x.tell === false || isCannibal(s)) s.gained = { ...s.gained, [role.name]: { unsaid: true } }
  }
  for (const x of Array.isArray(r.abilities) ? r.abilities.filter(isObj) : []) {
    const at = seatNo(x.seat, n), text = typeof x.text === 'string' ? x.text.trim().slice(0, 200) : ''
    if (at < 0 || !text) { bad.push('abilities 要写座位号和能力文字'); continue }
    g.seats[at].ability = text
  }
  const marks = readOps({ ops: (Array.isArray(r.marks) ? r.marks.filter(isObj) : []).map((m) => ({ ...m, do: 'mark' })) }, g, -1, '')
  bad.push(...marks.bad)
  apply(g, marks.ops)
  g.odd = !g.seats.some((_, i) => isDemon(g, i)) && !g.extras.some((x) => teamOf(g.script, x) === 'demon')
  if (g.odd && !g.seats.some((s) => /无(?:邪恶角色|恶魔)在场|no (?:evil|demon)/i.test(roleOf(g.script, s.role)?.ability ?? ''))) bad.push('没有人是恶魔') // i18n-ignore 匹配能力文字
  // 要另外写能力、另外给一个角色的，漏了整局都没有这个能力
  g.seats.forEach((s, i) => { if (s.role === s.card && !s.ability && /不知道你的能力/.test(roleOf(g.script, s.role)?.ability ?? '')) bad.push(`${i + 1}号 ${s.role} 的能力要由你写，写进 abilities`) }) // i18n-ignore 同上
  const inPlay = new Set(g.seats.flatMap((s) => [s.card, s.role]))
  g.bluffs = names(r.bluffs).slice(0, 3)
  if (g.seats.some((s) => s.side === 'evil') && new Set(g.bluffs).size < 3) bad.push('bluffs 要写三个不同的角色')
  for (const b of g.bluffs) if (!['townsfolk', 'outsider'].includes(teamOf(g.script, b)) || inPlay.has(b)) bad.push(`恶魔伪装“${b}”要是不在场的善良角色`)
  for (const b of g.bluffs) if (seenThrough(g.script, [...inPlay, ...g.extras], b)) bad.push(`恶魔和爪牙首夜会互相认识，一看就知道“${b}”不在场，换一个伪装`)
  return bad
}

const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon'] as const
/**
 * 这一套的人数和标准对不对得上，对不上就问一次（剧本里会改人数的写法太多，只问不拦）。
 * 会改人数的写在方括号里；手里拿着别的牌的（酒鬼、疯子）自己不在 bag 里，那一种少一张是对的
 */
export function reviewBag(script: Script, bag: readonly string[], extras: readonly string[], players: number): string[] {
  const lone = bag.find((x) => noEvil(roleOf(script, x)?.ability ?? ''))
  if (lone) {
    const evil = bag.filter((x) => evilTeam(teamOf(script, x)))
    return evil.length ? [`${lone} 在场时没有邪恶角色，bag 里却有 ${evil.join('、')}。要么去掉爪牙和恶魔，要么换掉 ${lone}；除非这张牌是给酒鬼这类角色替的`] : []
  }
  const out: string[] = [], want = counts(players), have = TEAMS.map((t) => bag.filter((x) => teamOf(script, x) === t).length)
  const all = [...bag, ...extras].map((x) => roleOf(script, x)?.ability ?? '')
  const hidden = (team: string) => script.characters.filter((c) => c.team === team && !bag.includes(c.name) && /不知道你是|你以为你是|you think you are/i.test(c.ability)).length // i18n-ignore
  const off = have.some((n, i) => n !== want[i]) && !(have.every((n, i) => n >= want[i] - hidden(TEAMS[i])))
  // 哨兵、探戈在场的，外来者可以多一个少一个
  const ruled = script.rules.some((r) => r.fabled && /外来者|人数|初始设置|outsider/i.test(r.text)) // i18n-ignore 匹配能力文字
  if (off && !ruled && !all.some((a) => /[[【［]/.test(a))) out.push(`标准配置是镇民 ${want[0]}、外来者 ${want[1]}、爪牙 ${want[2]}、恶魔 ${want[3]}，这一套是 ${have.join('、')}，也没有会改变人数的角色，确定吗`)
  const twice = [...new Set(bag.filter((x, i) => bag.indexOf(x) !== i))].filter((x) => !all.some((a) => a.includes(x) || /重复|多名|多个|都是|半数|复数/.test(a))) // i18n-ignore
  if (twice.length) out.push(`${twice.join('、')} 放了不止一张，能力里没有写可以重复，确定吗`)
  return out
}

/** 配板、发牌，摆好一桌，等 Table.start 开始第一夜。做不到的角色先去掉：配板、伪装、变成别的角色都碰不到它们 */
export async function dealGame(ai: AI, full: Script, read: RolePlan[], players: number, rand: Rand = Math.random): Promise<Game> {
  const excluded = read.filter((p) => p.cannot).map((p) => p.role), plans = read.filter((p) => !p.cannot)
  const g = await dealFrom(ai, without(full, excluded), plans, players, rand)
  return excluded.length ? { ...g, excluded } : g
}
async function dealFrom(ai: AI, script: Script, plans: RolePlan[], players: number, rand: Rand): Promise<Game> {
  let bag: string[] = [], extras: string[] = [], why = '', sure = false, fabled = allFabled(script)
  const drawn = starters(script, players, rand)
  const bagged = await twice(ai, 'bag', bagSystem, bagUser(script, players, plans, drawn), (r) => {
    bag = names(r.bag); extras = names(r.extras); why = typeof r.why === 'string' ? r.why.slice(0, 300) : ''
    const bad = [...bag, ...extras].filter((x) => !PLAYED.includes(teamOf(script, x))).map((x) => `剧本里没有角色“${x}”`)
    if (bag.length !== players) bad.push(`bag 要正好 ${players} 张，现在是 ${bag.length} 张`)
    const said = readFabled(r.fabled, script)
    fabled = said.list
    // 只问一次，第二次还这么配就照它的
    if (!bad.length && !sure) { bad.push(...said.bad, ...reviewBag(withFabled(script, fabled), bag, extras, players)); sure = true }
    return bad
  })
  if (bagged) {
    const cards = shuffled(bag, rand)
    let g: Game | null = null
    const all = script.rules.filter((r) => r.fabled).map((r) => r.name), here = withFabled(script, fabled)
    // 不在场的，白天也不能来用
    const used = plans.filter((p) => !all.includes(p.role) || here.rules.some((r) => r.name === p.role))
    const dealt = await twice(ai, 'deal', dealSystem, dealUser(here, cards, extras, why, absent(script, [...cards, ...extras], 5, rand)), (r) => {
      g = { ...blankGame(here, used, cards), extras, ...(fabled.length ? { fabled } : {}) }
      const bad = arrange(g, r)
      if (!bad.length) g.rulings.push({ at: 'setup', event: { k: 'setup', drawn, bag: [...bag, ...extras] }, why: [why, typeof r.why === 'string' ? r.why.slice(0, 300) : ''].filter(Boolean).join('\n'), ops: [], asked: [] })
      return bad
    })
    if (dealt && g) return g
  }
  // AI 没配成：代码随机配一套，牌都是真的，没有替牌
  const g = blankGame(script, plans, shuffled(plainBag(script, players, rand), rand))
  g.bluffs = absent(script, g.seats.flatMap((s) => [s.card, s.role]), 3, rand)
  g.odd = !g.seats.some((_, i) => isDemon(g, i))
  return g
}
