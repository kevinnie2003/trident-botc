// 桌上的情况：谁有什么能力、标记还算不算、今晚下一个叫谁、一般规则下谁赢了。都是纯函数
import { isUnable, unableRoles } from './unable'
import { restsWhenDead, wakesWhenDying } from '../game/nightOrder'
import { defaultSetup } from '../game/defaultSetup'
import type { Character } from '../game/types'
import { nightDuty } from '../net/duty'
import { guessChoose } from '../net/guessChoose'
import { isRoleName } from '../game/roleNames'
import type { Ask, Game, Mark, NightDo, RolePlan, Script, Seat, Side, Trigger } from './types'

export const roleOf = (s: Script, name: string): Character | undefined => s.characters.find((c) => c.name === name) ?? s.travelers?.find((c) => c.name === name)
export const teamOf = (s: Script, name: string) => roleOf(s, name)?.team ?? ''
/** 配板用的四种（旅行者是中途加入的） */
export const PLAYED: readonly string[] = ['townsfolk', 'outsider', 'minion', 'demon']
export const evilTeam = (team: string) => team === 'minion' || team === 'demon'
export const planOf = (g: Pick<Game, 'plans'>, role: string) => g.plans.find((p) => p.role === role)
/** 记录里写的时间：N1 第一夜，D2 第二天 */
export const clock = (g: Pick<Game, 'phase' | 'n'>) => (g.phase === 'over' ? 'end' : `${g.phase === 'night' ? 'N' : 'D'}${g.n}`)

/** 拿着别的牌、自己不知道的（酒鬼、玩偶、疯子） */
export const deceived = (seat: Seat) => seat.card !== seat.role
/** 食人族：得到谁的能力不告诉他，只有上个死于处决的那一个，旧的不留 */
export const isCannibal = (seat: Seat) => isRoleName(seat.role, '食人族') || isRoleName(seat.card, '食人族') // i18n-ignore 角色名
/** 得到能力就换成那个角色的牌、挂“是某某”的：剧本给这个角色写了“是某某”标记的，和没带标记的剧本里这几个 */
const SWAPS = ['哲学家', '炼金术士', '学徒'] // i18n-ignore 角色名
export const swaps = (script: Script, card: string) => SWAPS.some((r) => isRoleName(card, r)) || !!script.reminders?.[card]?.some((x) => x === `是${card}` || x.toLowerCase() === `is the ${card.toLowerCase()}`) // i18n-ignore 标记是数据
/** 魔典和记录里摆哪张牌（和说书人在魔典上的摆法一样）：was 是换牌以前的角色，挂“是某某”用。同时有几个能力的摆不下，牌不换。程序自己判定还是看 role 和 gains */
export const shownAs = (script: Script, seat: Seat): { card: string; was?: string } =>
  seat.gains.length === 1 && swaps(script, seat.card) ? { card: seat.gains[0], was: seat.card } : { card: seat.card }

/**
 * 这枚标记现在算不算：放的人死了、醉了、换了角色就不算，写明一直有效的除外。
 * 两个人互相影响时（我毒你、你毒我）绕回来的那一层当作有效，不会没完没了
 */
export function active(g: Pick<Game, 'seats' | 'plans'>, m: Mark, seen: Mark[] = []): boolean {
  if (m.keep || m.by < 0 || seen.includes(m)) return true
  const by = g.seats[m.by]
  if (!by) return true
  if (m.role && by.role !== m.role && !by.gains.includes(m.role)) return false
  // 报丧女妖给自己放的：本来就是死了以后才用的
  const own = m.kind === 'rights' && by.marks.includes(m)
  if (!by.alive && !own && !hasAbilityDead(g, by, m.role, [...seen, m])) return false
  return !by.marks.some((x) => x.kind === 'impair' && x !== m && active(g, x, [...seen, m]))
}
const marksOf = (g: Pick<Game, 'seats' | 'plans'>, seat: Seat, kind: Mark['kind'], seen: Mark[] = []) => seat.marks.filter((m) => m.kind === kind && active(g, m, seen))
function hasAbilityDead(g: Pick<Game, 'seats' | 'plans'>, seat: Seat, role: string, seen: Mark[] = []) {
  return planOf(g, role || seat.role)?.dead === 'always' || marksOf(g, seat, 'keeps', seen).length > 0
}

/** 活着，或者死了也有能力 */
export const canAct = (g: Game, i: number) => {
  const s = g.seats[i]
  return s.alive || hasAbilityDead(g, s, s.role) || (justDied(g, i, s.role) && diesTonight(planOf(g, s.role)))
}
/** 刚死的，当晚还能行动。写明“在夜晚死亡”的（守鸦人）白天死了不算 */
const justDied = (g: Game, i: number, role: string) =>
  !g.seats[i].alive && (g.diedTonight.includes(i) || (g.diedToday.includes(i) && !/夜[晚里间]死|die at night/i.test(roleOf(g.script, role)?.ability ?? ''))) // i18n-ignore 认能力原文
const diesTonight = (p?: RolePlan) => p?.dead === 'tonight' || p?.dead === 'only'

/** 醉酒、中毒的标记，没有就是空的 */
export const impairs = (g: Game, seat: number) => marksOf(g, g.seats[seat], 'impair')
export const protects = (g: Game, seat: number) => marksOf(g, g.seats[seat], 'protect')
export const doomed = (g: Game) => g.seats.map((_, i) => i).filter((i) => g.seats[i].alive && marksOf(g, g.seats[i], 'doomed').length)
/** 他靠能力得到的信息该不该是假的 */
export const misled = (g: Game, seat: number) => deceived(g.seats[seat]) || impairs(g, seat).length > 0

export const isDemon = (g: Game, seat: number) => teamOf(g.script, g.seats[seat].role) === 'demon' || marksOf(g, g.seats[seat], 'demon').length > 0
export const living = (g: Game) => g.seats.map((_, i) => i).filter((i) => g.seats[i].alive)
/**
 * 每天能提名几次、每次提名能投几票，free 是投票不用死人票。死活按大家看到的算（僵怖假死以后也只剩一张死人票）。
 * 死了的平时不能提名，只能用死人票；有 rights 标记的照标记
 */
export function rightsOf(g: Pick<Game, 'seats' | 'plans'>, i: number): { noms: number; votes: number; free: boolean } {
  const s = g.seats[i], marks = marksOf(g, s, 'rights')
  const noms = marks.findLast((m) => m.noms !== undefined)?.noms, votes = marks.findLast((m) => m.votes !== undefined)?.votes
  return { noms: noms ?? (s.seen ? 1 : 0), votes: votes ?? (s.seen || s.ghost ? 1 : 0), free: s.seen || !!votes }
}
/** 处决要几票：活着的人的一半 */
export const need = (g: Game) => Math.ceil(living(g).length / 2)
/** 流放要几票：全体玩家的一半 */
export const exileNeed = (g: Game) => Math.ceil(g.seats.length / 2)
/** 最多几名旅行者，场上至少还有几个别的玩家活着才让人加入 */
export const TRAVELERS = 5
const JOIN_ALIVE = 5
export const canJoin = (g: Game) => g.phase !== 'over' && !!g.script.travelers?.length && g.seats.filter((s) => s.traveler).length + (g.joins ?? 0) < TRAVELERS
  && g.seats.filter((s) => s.alive && !s.traveler).length >= JOIN_ALIVE
/** 开始提名要几个人同意：全体玩家过半 */
export const readyNeed = (g: Game) => Math.floor(g.seats.length / 2) + 1

/** 真心人：和一名玩家互通角色，说书人在手机上分别问两个人，发动时只要选和谁 */
export const swapsRoles = (ability: string) => /互通角色/.test(ability) // i18n-ignore 匹配能力文字
/** 要先看当晚的内容才能选的（女武神看死亡名单）：不能提前定好问题，轮到时由 AI 把内容写进去再问 */
export const showsFirst = (ability: string, first: boolean) => ability.split(/[。；]/).some((x) => /死亡名单|向你展示.*选择|得知[^：]*，(?:然后|随后|再|并且?)?你?(?:可以|要|必须)?选择/.test(x) // i18n-ignore 匹配能力文字
  && !(first ? !/首个夜晚/.test(x) && /夜晚时?\*/.test(x) : /首个夜晚/.test(x) && !/夜晚时?\*/.test(x))) // i18n-ignore 同上
const FIRST_DAY = /首个白天|第一个?白天|first day/i // i18n-ignore 匹配能力文字
/** 今天是谁的首个白天、他自己知道有只能在首个白天用的能力。照他以为的角色来（酒鬼也提醒），没告诉他得到能力的（食人族）不算 */
export function lastChance(g: Game): { seat: number; role: string }[] {
  const since = [`N${g.n}`, `D${g.n - 1}`]
  const fresh = (seat: number, role: string, how: 'role' | 'gain') => g.n === 1 || g.log.some((e) => since.includes(e.at) && e.k === 'op' && e.op.do === how && e.op.seat === seat && e.op.role === role)
  return g.seats.flatMap((s, seat) => (s.seen && s.alive ? [
    ...(fresh(seat, s.card, 'role') ? [s.card] : []), ...s.gains.filter((r) => !s.gained?.[r]?.unsaid && fresh(seat, r, 'gain')),
  ] : []).filter((role) => (planOf(g, role)?.day ?? 'no') !== 'no' && FIRST_DAY.test(roleOf(g.script, role)?.ability ?? '') && !s.marks.some((m) => m.kind === 'used' && m.role === role)).map((role) => ({ seat, role })))
}
/** 没有邪恶玩家、由说书人装出一局的角色（无神论者） */
export const noEvil = (ability: string) => /无邪恶角色在场|no evil characters/i.test(ability) // i18n-ignore 匹配能力文字
/** 这一局有没有他，没有是空的。死了也算 */
export const atheist = (g: Pick<Game, 'seats' | 'script'>): string => g.seats.find((s) => noEvil(roleOf(g.script, s.role)?.ability ?? ''))?.role ?? ''
/** 说书人被处决哪方获胜：无神论者在场是善良，别的角色也写了这一条的由 AI 看（null），都没有就是邪恶 */
export const storytellerExecuted = (g: Game): Side | null => (atheist(g) ? 'good' : g.seats.some((s) => aboutStoryteller(roleOf(g.script, s.role)?.ability ?? '')) ? null : 'evil')

/** 一般规则：恶魔都死了好人赢，只剩两个人活着邪恶赢。没有恶魔的局不这样算，只看邪恶方是不是都死了（召唤师没来得及召唤） */
export function standing(g: Game): Side | null {
  // 旅行者不算在里面
  const alive = living(g).filter((i) => !g.seats[i].traveler)
  // 无神论者：好人要在只剩两个人以前处决说书人
  if (atheist(g)) return alive.length <= 2 ? 'evil' : null
  if (g.odd) return g.seats.some((s) => s.side === 'evil' && !s.traveler) && !alive.some((i) => g.seats[i].side === 'evil') ? 'good' : null
  // 小怪宝每晚重新选人照看，夜里还没选好时不算恶魔死了
  const undecided = g.phase === 'night' && g.extras.some((r) => teamOf(g.script, r) === 'demon')
  if (!undecided && !alive.some((i) => isDemon(g, i))) return 'good'
  return alive.length <= 2 ? 'evil' : null
}

/** 在场、现在有能力的角色里，要在这种时候想到的 */
export function watching(g: Game, on: Trigger): string[] {
  const out = new Set<string>()
  g.seats.forEach((s) => {
    for (const role of [s.role, ...s.gains]) {
      const p = planOf(g, role)
      if (p?.on.includes(on) && (s.alive || p.dead !== 'no' || on === 'win' || on === 'execute' || hasAbilityDead(g, s, role))) out.add(role)
    }
  })
  for (const role of [...g.extras, ...offstage(g)]) if (planOf(g, role)?.on.includes(on)) out.add(role)
  return [...out]
}

/** 不在场也有事的角色（“如果你不在场，恶魔可以……变为重力”），现在没有人拿着的 */
export const offstage = (g: Game): string[] => g.script.characters
  .filter((c) => /[若果当]你不在场|初始不在(?:游戏|场)/.test(c.ability) && !g.extras.includes(c.name) && !g.seats.some((s) => s.role === c.name || s.gains.includes(c.name))) // i18n-ignore 匹配能力文字
  .map((c) => c.name)

/** 所有人闭眼投票、票数保密（街头风琴手）：有这个能力的人在场、没有醉酒 */
export const secretVote = (g: Game) => g.seats.some((s, i) => {
  const a = roleOf(g.script, s.role)?.ability ?? ''
  return /投票.{0,4}闭眼|闭眼.{0,4}投票|票数.{0,4}秘密/.test(a) && (s.alive || /即使你已死亡/.test(a) || canAct(g, i)) && !impairs(g, i).length // i18n-ignore 同上
})

export interface Row { seat: number; role: string; order: number; do: NightDo }
const INFO = '爪牙和恶魔互认' // i18n-ignore 只在记录和提示词里
/** 几个人起首夜互认 */
export const INFO_FROM = 7
export const isInfoRow = (r: { role: string }) => r.role === INFO
export const rowKey = (seat: number, role: string) => `${seat}|${role}`

/** 今晚的顺序，剧本没写的是 0。无神论者的局，说书人在最早的恶魔那个位置装成恶魔行动，首夜最先（要先想好装成谁） */
export const orderOf = (g: Game, role: string): number => {
  const c = roleOf(g.script, role), at = (x?: Character) => (g.n === 1 ? x?.firstNightOrder : x?.otherNightOrder) || 0
  if (!c || !noEvil(c.ability)) return at(c)
  if (g.n === 1) return 0.1
  const demons = g.script.characters.filter((x) => x.team === 'demon').map(at).filter(Boolean)
  return demons.length ? Math.min(...demons) : LAST
}
/** 中途得到的、写着“首个夜晚”的能力（夜里变成厨师）：以后的夜里也要补一次 */
export const lateFirst = (g: Game, seat: number, role: string) => {
  const p = planOf(g, role)
  return !!p && p.first !== 'no' && p.other === 'no' && !!g.fresh?.includes(rowKey(seat, role))
}
const owed = (g: Game, seat: number, role: string) => lateFirst(g, seat, role) && !g.woken.includes(rowKey(seat, role))
/** 剧本没写顺序的排在最后 */
export const LAST = 99999
/** 处理方式里写的今晚怎么办 */
export const doingAt = (g: Game, role: string): NightDo => { const p = planOf(g, role); return (g.n === 1 ? p?.first : p?.other) ?? 'no' }
/** 照处理方式今晚要行动的，按顺序。死了不叫的不在里面 */
export function rows(g: Game): Row[] {
  const first = g.n === 1
  const out: Row[] = []
  const doing = (seat: number, role: string): NightDo => {
    const s = g.seats[seat], usual = owed(g, seat, role) ? planOf(g, role)!.first : doingAt(g, role)
    // 能力是说书人另外写的（失忆者）、中途改过的：处理方式不算数，由 AI 看
    if (s?.ability && role === s.role) return /没有.{0,3}能力/.test(s.ability) ? 'no' : usual === 'no' ? 'judge' : usual // i18n-ignore 同上
    return usual
  }
  const add = (seat: number, role: string) => {
    if (seat >= 0 && noEvil(roleOf(g.script, role)?.ability ?? '')) return
    const act = doing(seat, role), order = orderOf(g, role) || LAST
    if (act !== 'no' && !out.some((r) => r.seat === seat && r.role === role)) out.push({ seat, role, order: owed(g, seat, role) && (!first || order <= g.cursor[0]) ? LAST : order, do: act })
  }
  g.seats.forEach((s, i) => {
    const wake = !deceived(s) ? 'role' : s.wake ?? (doing(i, s.role) !== 'no' ? 'both' : 'card')
    const roles = [...(wake === 'role' ? [] : [s.card]), ...(wake === 'card' ? [] : [s.role]), ...s.gains]
    for (const role of roles) if (awakeDead(g, i, role) && !s.marks.some((m) => m.kind === 'used' && m.role === role)) add(i, role)
  })
  for (const role of g.extras) add(-1, role)
  const fake = atheist(g)
  if (fake) out.push({ seat: -1, role: fake, order: orderOf(g, fake), do: 'judge' })
  // 没有人拿着、今晚也可能有事的：等别人都行动完再看
  for (const role of offstage(g)) out.push({ seat: -1, role, order: LAST + 1, do: 'judge' })
  for (const r of g.script.rules) { const order = r.night?.[first ? 0 : 1]; if (order) out.push({ seat: -1, role: r.name, order, do: 'judge' }) }
  // 七个人以上才有互认。没有恶魔的局，几个爪牙还是要互相认识
  if (first && g.seats.length >= INFO_FROM && (!g.odd || g.seats.filter((s) => s.side === 'evil').length > 1)) out.push({ seat: -1, role: INFO, order: g.script.infoOrder[0], do: 'judge' })
  return out.sort((a, b) => a.order - b.order || a.seat - b.seat)
}

/** 活着的都叫，只在自己死时行动的（守鸦人）除外；死了的看他的能力死后还有没有用 */
function awakeDead(g: Game, i: number, role: string): boolean {
  const s = g.seats[i], p = planOf(g, role)
  const just = justDied(g, i, role)
  if (p?.dead === 'only') return just
  return s.alive || hasAbilityDead(g, s, role) || (just && diesTonight(p))
}

/** 只得知信息、不用问他、也不会改变别人的角色（厨师、共情者）：几个连着的可以一起判 */
export function justLearns(g: Game, r: { seat: number; role: string; do: NightDo }): boolean {
  const c = roleOf(g.script, r.role)
  return r.seat >= 0 && r.do === 'judge' && !!c && !g.seats[r.seat].ability && planOf(g, r.role)?.dead !== 'only'
    && /得知|learn/i.test(c.ability) && !/选择|变成|成为|死亡|被杀|中毒|醉酒|疯狂|choose|become|\bdie|poison|drunk|\bmad/i.test(c.ability) // i18n-ignore 匹配能力文字
}
/**
 * 照处理方式今晚还会叫的（叫不叫由 AI 定，这里用来列给它看、核对它的安排）。只往后走：换了角色以后，新角色的顺序已经过了就不叫；
 * 今晚已经行动过的角色换到了别人身上（方古、舞蛇人），也不再叫一次
 */
export function rowsLeft(g: Game): Row[] {
  const list = rows(g)
  const now = new Set(list.map((r) => rowKey(r.seat, r.role)))
  const moved = new Set(g.woken.filter((k) => !now.has(k) && holderGone(g, k)).map((k) => k.slice(k.indexOf('|') + 1)))
  // 刚变成的角色，今晚已经有人用它行动过（小恶魔自杀传给爪牙）：明晚才行动
  const acted = (r: Row) => !!g.fresh?.includes(rowKey(r.seat, r.role)) && g.woken.some((k) => k.slice(k.indexOf('|') + 1) === r.role)
  return list.filter((r) => !g.woken.includes(rowKey(r.seat, r.role)) && (owed(g, r.seat, r.role) || (!moved.has(r.role) && !acted(r)))
    && (r.order > g.cursor[0] || (r.order === g.cursor[0] && r.seat > g.cursor[1])))
}
/** 叫过的那个座位现在已经不是这个角色了（死了的不算换） */
const holderGone = (g: Game, key: string) => {
  const s = g.seats[Number(key.slice(0, key.indexOf('|')))], role = key.slice(key.indexOf('|') + 1)
  return !!s && s.role !== role && s.card !== role && !s.gains.includes(role)
}
export const wokenKey = (r: Row) => rowKey(r.seat, r.role)

/** 过投票：从被提名的人的下一个开始，最后是他自己 */
export { voteOrder } from '../game/pointer'

/** 标准人数：镇民、外来者、爪牙、恶魔 */
export const counts = (players: number) => defaultSetup(players) ?? [3, 0, 1, 1]

const TRIGGER_WORDS: [Trigger, RegExp][] = [
  ['nominate', /提名/], ['vote', /投票|票数|投票标记/], ['execute', /处决|白天死亡|死亡时|首次.{0,6}死|替你死/], // i18n-ignore 匹配能力文字
  ['dusk', /没有(?:人|玩家)(?:被|死于)?处决|无人.{0,4}处决/], ['dawn', /黎明|得知你死亡/], // i18n-ignore 同上
  ['win', /胜负|获胜|落败/], ['info', /所有爪牙都知道|不知道.{0,10}队友|互相不知道|得知该恶魔/], // i18n-ignore 同上
]

/** 白天发动时要填什么，按能力文字猜：要说内容的写一段话，选人的照选人的来，博学者这类什么都不用填 */
export function guessDayAsk(c: Character): Ask | undefined {
  if (swapsRoles(c.ability)) return { ...guessChoose('你要选择除你以外的一名玩家', '', false), canSkip: false } // i18n-ignore 同上
  const words = /询问|提问|问题|猜测|猜中|猜对|声明|发表|宣布|预言|造谣|描述|话题|关键词/.test(c.ability) // i18n-ignore 同上
  const day = c.ability.split(/[。；]/).filter((x) => /白天|公开|私下|说书人处|拜访/.test(x)).join('。') // i18n-ignore 同上
  if (/选/.test(day)) return { ...guessChoose(day, '', false), canSkip: false } // i18n-ignore 同上
  return words ? { count: 0, roles: 0, fewer: false, oneEach: false, notSelf: false, aliveOnly: false, deadOnly: false, notLast: false, notUsed: false, canSkip: false, withNote: true } : undefined
}

/** AI 没读到、读坏了的角色，按能力文字猜一个处理方式 */
export function guessPlan(c: Character): RolePlan {
  const night = (first: boolean): NightDo => {
    // 读过能力写下来的那一份：第一步就是问他本人的照它问，别的（看条件、得知、问别人、由说书人定）让 AI 当场判
    const duty = nightDuty(c, first)[0]
    if (duty) return duty.k === 'ask' && !duty.of ? { ...duty.ask } : 'judge'
    if (!(first ? c.firstNightOrder : c.otherNightOrder)) return 'no'
    const ask = guessChoose(c.ability, first ? c.firstNightReminder : c.otherNightReminder, first)
    // 有条件才行动的、要当众选的，先让 AI 看条件到了没有
    if ((!first && /当晚.{0,4}被唤醒|公开选择/.test(c.ability)) || showsFirst(c.ability, first)) return 'judge' // i18n-ignore 同上
    // guessChoose 认不出来时也会给“选一名玩家”，能力里没写选的就不问
    return /选|choose/i.test(c.ability) ? { ...ask } : 'judge' // i18n-ignore 同上
  }
  const day = /白天.{0,12}(?:私下|询问|从说书人处)|从说书人处|(?:拜访|找|邀请)说书人/.test(c.ability) ? 'private' : /公开/.test(c.ability) || (c.team === 'traveler' && /白天限一次/.test(c.ability)) ? 'public' : 'no' // i18n-ignore 同上
  const dayAsk = day === 'no' ? undefined : guessDayAsk(c)
  return {
    role: c.name, first: night(true), other: night(false),
    dead: !restsWhenDead(c.ability, []) ? 'always' : /^(?:如果|当)你[^，。]{0,8}死/.test(c.ability) && c.otherNightOrder ? 'only' : wakesWhenDying(c.ability, []) ? 'tonight' : 'no', // i18n-ignore 同上
    day, ...(dayAsk ? { dayAsk } : {}),
    on: TRIGGER_WORDS.filter(([, re]) => re.test(c.ability)).map(([k]) => k),
    note: '', unclear: false, cannot: isUnable(c.ability),
  }
}

/** 剧本里 AI 说书做不到的角色（unable.ts） */
export const cannotRoles = (s: Script) => unableRoles(s.characters)

const aboutStoryteller = (ability: string) => /说书人被处决|storyteller is executed|storyteller can break/i.test(ability) // i18n-ignore 同上
/** 剧本里有没有角色能让说书人被处决 */
export const canNominateStoryteller = (s: Script) => s.characters.some((c) => aboutStoryteller(c.ability))
