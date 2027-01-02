// 夜里叫完一个角色，还要再唤醒（告知）另一个人的那一步：寡妇让一名善良玩家得知她在场，守夜人、洗脑师选的人要被告知（2026-12-30 说书人要的，以前容易忘）。
// 纯函数：夜晚顺序（panels/OrderView、online/FollowRow）和天亮前的提醒用。写好的话只是预填，发不发、改不改都由说书人定
import type { Character, GameLogEntry, OrderInfo } from './types'
import { usualAbility } from './sameAbility'
import { cardIs, isFakeCard, isRoleName, poppyInPlay, seatIs } from './rules'
import { disablingTag } from './sourceTags'
import { sideOf } from './side'
import { isAwakeRow, isDying, nextToWake, nightRowKey, skipsTonight, type NightTable } from './nightOrder'
import { whenNow } from './dutyWhen'
import { nightDuty, readTemplate, isBlank, type DutyWho } from '../net/duty'
import { chooseWhat, type ChooseSettings } from '../net/choose'
import { t } from '../i18n/core'

export interface FollowTable extends NightTable {
  firstNight: boolean
  /** 今晚这个座位在手机上选了谁、哪些角色；没问过、没回应是 undefined */
  picksOf: (seat: number) => { seats: number[]; roles: string[] } | undefined
  /** 剧本里的角色：没有人拿着的（小怪宝）按名字找 */
  cards?: readonly Character[]
}

/** 没有人拿着也在场的：恶魔牌一张都没发，剧本里又有由别人一起照看的恶魔（小怪宝） */
export const heldByAll = (c: Character | undefined, seats: readonly Character[]): boolean =>
  // 召唤师、无神论者在场的那局本来就没有恶魔
  c?.team === 'demon' && seats.some((x) => x.name) && !seats.some((x) => x.team === 'demon' || cardIs(x, '召唤师') || cardIs(x, '无神论者')) && // i18n-ignore
  nightDuty(c, true).some((s) => s.k === 'ask' && !!s.together)

export interface FollowStep {
  /** 是哪个角色的这一步，存在记录的 source 里（FOLLOW + 角色名） */
  role: string
  /** 要唤醒谁；空的是说书人自己选 */
  seats: number[]
  /** 说书人自己选时，先列出来的几个人 */
  from?: number[]
  /** 预填的话 */
  text: string
  /** 话里还有要填的空：点“发信息”先填（online/InfoSheet.tsx） */
  template?: string
  /** 不是告诉他，是要他来选（理发师死后恶魔选两人） */
  ask?: ChooseSettings
  /** seats 这几个人一起投票决定 */
  together?: boolean
  /** 什么情况下才要（“选中恶魔时”、“寡妇中毒或醉酒，可能不生效”） */
  when?: string
  /** 一定要做的：“下一个”停在这一步，天亮前没做会提醒 */
  due: boolean
  /** 这个角色自己不用醒（国王、落难少女）：“下一个”不叫他，直接到这一步 */
  only?: boolean
}

export const FOLLOW = 'follow:'
export const followKey = (role: string, seat: number) => `${role}|${seat}`

/** 今晚做过的这些步骤：最后一次入夜之后的唤醒记录里，source 是 FOLLOW 开头的 */
export function followedTonight(logs: readonly GameLogEntry[]): Set<string> {
  const done = new Set<string>()
  for (let i = logs.length - 1; i >= 0 && logs[i].type !== 9 && logs[i].type !== 10 && logs[i].type !== 11; i--) {
    if (logs[i].type === 2 && logs[i].source?.startsWith(FOLLOW)) done.add(followKey(logs[i].source.slice(FOLLOW.length), logs[i].messager - 1))
  }
  return done
}
/** 说书人点了“跳过”的（只在这台设备上记着，online/follow.ts） */
export const isSkipped = (s: FollowStep, done: Set<string>) => done.has(followKey(s.role, -1))
/** 这一步做完了没有：跳过了，指定了人的都叫过，自己选的叫过任何一个 */
export const isFollowed = (s: FollowStep, done: Set<string>) => isSkipped(s, done) ||
  (s.seats.length ? s.seats.every((i) => done.has(followKey(s.role, i))) : [...done].some((k) => k.startsWith(`${s.role}|`)))

/** 要他选什么：“选 1 名玩家”“选：左 / 右” */
const askText = (ask: ChooseSettings) => (ask.options && !ask.count && !ask.roles ? t('选一项：{list}', { list: ask.options.join(' / ') }) : chooseWhat(ask) ? t('选 {what}', { what: chooseWhat(ask) }) : t('请发动能力'))

const no = (seat: number) => t('{n}号', { n: seat + 1 })
const BLANK = '＿＿'
/** 夜间提示里写着“（选好以后）唤醒那名玩家”的原创角色 */
const TELLS = /唤醒(?:并告知)?(?:那名|该|这名|被\S{0,8}?选(?:中|择)的?)玩家|将其唤醒|wake (?:that|the chosen|the selected) player/i // i18n-ignore 比较的是剧本里的字

/** 夜晚顺序的这一行后面还要唤醒谁 */
export function followSteps(row: OrderInfo, table: FollowTable): FollowStep[] {
  const { seats, states, alive, firstNight } = table
  const loose = row.playerID < 0 ? table.cards?.find((c) => c.name === row.characterName) : undefined
  const me = row.playerID, card = seats[me] ?? (heldByAll(loose, seats) ? loose : undefined)
  if (!card) return []
  const role = card.name
  const usual = usualAbility(card)
  const is = (name: string) => usual && isRoleName(role, name)
  const all = seats.map((_, i) => i)
  const live = (i: number) => !!alive[i] && !isDying(i, table)
  const demons = all.filter((i) => seats[i].team === 'demon' && !seatIs(seats[i], states[i], '疯子') && live(i)) // i18n-ignore
  const minions = all.filter((i) => seats[i].team === 'minion' && !seatIs(seats[i], states[i], '提线木偶') && !seatIs(seats[i], states[i], '炼金术士') && live(i)) // i18n-ignore
  const sideTag = (i: number) => (states[i] ?? []).filter((r) => !r.isReversed).map((r) => sideOf(r.effect)).findLast((x) => x)
  const good = all.filter((i) => i !== me && live(i) && (sideTag(i) ?? (seats[i].team === 'townsfolk' || seats[i].team === 'outsider' ? 'good' : 'evil')) === 'good')
  /** 这个角色放在别人身上的标记 */
  const tagged = (re?: RegExp) => all.filter((i) => i !== me && (states[i] ?? []).some((r) => !r.isReversed && r.from === role && (!re || re.test(r.effect))))
  const mine = states[me] ?? []
  const weak = isFakeCard(card, mine) ? t('{role}没有这个能力', { role }) : mine.some((r) => disablingTag(r) === 'impaired') ? t('{role}中毒或醉酒，可能不生效', { role }) : ''
  const picked = table.picksOf(me)
  // 没在手机上问：看他放了标记的人
  const chosen = picked?.seats ?? (tagged().length ? tagged() : undefined)
  const diedNow = isDying(me, table) || (!alive[me] && (table.died.has(me) || !!table.today?.has(me)))
  const diedTonight = isDying(me, table) || table.died.has(me)

  const step = (s: Omit<FollowStep, 'role' | 'due'> & { due?: boolean }): FollowStep[] => {
    const when = weak || s.when
    // 指定的人都不在了就没有这一步
    return s.seats.length || s.from?.length ? [{ role, due: true, ...s, ...(when ? { when } : {}), ...(weak ? { due: false } : {}) }] : []
  }
  /** 选中的人（符合条件的）要被告知；还不知道选了谁就先列着，不拦“下一个” */
  const told = (text: string, among?: number[], when?: string) => {
    const others = all.filter((i) => i !== me)
    if (chosen) return step({ seats: chosen.filter((i) => i !== me && (!among || among.includes(i))), text })
    return step({ seats: [], from: among ?? others, text, when: when ?? t('选中其他玩家时'), due: false })
  }
  const asleep = diedNow || (!alive[me] && !firstNight)

  /** 读过能力写下来的那一份（net/duty.ts）：还要告诉谁、由谁来选。没写过是 undefined */
  const byDuty = (): FollowStep[] | undefined => {
    const duty = nightDuty(card, firstNight)
    if (!duty.length) return undefined
    // 已经死了的不用管，能力写明死后还有用的、看条件的除外
    if (me >= 0 && asleep && !duty.some((s) => s.k === 'when') && skipsTonight(row, table)) return []
    const others = all.filter((i) => i !== me), near = [-1, 1].map((d) => { for (let k = 1; k < seats.length; k++) { const i = (((me + d * k) % seats.length) + seats.length) % seats.length; if (live(i)) return i } return -1 }).filter((i) => i >= 0 && i !== me)
    const sortUp = (list: number[]) => [...new Set(list)].sort((a, b) => a - b)
    const whom = (w: DutyWho): { seats: number[]; from?: number[] } => {
      if (w === 'demon') return { seats: demons.filter((i) => i !== me) }
      if (w === 'minions') return { seats: minions.filter((i) => i !== me) }
      if (w === 'evil') return { seats: sortUp([...demons, ...minions]).filter((i) => i !== me) }
      if (w === 'good') return { seats: [], from: good }
      if (w === 'beside') return { seats: [], from: sortUp(near) }
      if (w === 'picked') return chosen ? { seats: chosen.filter((i) => i !== me) } : { seats: [], from: others }
      if (w === 'first' || w === 'second') { const i = picked?.seats[w === 'first' ? 0 : 1]; return i === undefined ? { seats: [], from: others } : { seats: [i] } }
      return { seats: [], from: others }
    }
    const known = { me, ...(picked ? { picked: picked.seats, roles: picked.roles } : {}) }
    const rest = me < 0 || duty.some((s) => s.k === 'rest')
    // 罂粟种植者在场：爪牙互不认识，分开问
    const strangers = poppyInPlay({ players: seats, states, alive })
    const selfToo = me >= 0 && !duty.some((s) => s.k === 'ask' && !s.of && s.ask.notSelf)
    let when = '', off = false, n = 0
    return duty.flatMap((s): FollowStep[] => {
      if (s.k === 'when') { const now = whenNow(s.text, me, table); when = now ? '' : s.text; off = now === false; return [] }
      if (off) return []
      if (!(s.k === 'tell' && s.who !== 'all') && !(s.k === 'ask' && s.of)) return []
      // 要被选的人回应的（哈迪寂亚的生死）：选了自己也要问自己
      const to = s.k === 'ask' && s.of === 'picked' && chosen ? { seats: chosen } : s.k === 'ask' && s.of === 'picked' && selfToo ? { seats: [], from: all } : whom(s.k === 'tell' ? s.who : s.of!), unsure = s.k === 'tell' && ['picked', 'first', 'second'].includes(s.who) && !chosen
      if (!to.seats.length && !to.from?.length) return []
      const pieces = s.k === 'tell' ? readTemplate(s.text, known) : []
      const text = s.k === 'tell' ? pieces.map((p) => (isBlank(p) ? BLANK : p)).join('') : askText(s.ask)
      const note = [weak, when && t('条件：{text}', { text: when }), unsure ? t('选中其他玩家时') : ''].filter(Boolean).join(t('，'))
      // 条件到没到由说书人看，不拦“下一个”；他自己不用醒的，“下一个”直接到这一步
      return [{ role: n++ ? `${role}#${n}` : role, ...to, text, ...(pieces.some(isBlank) && s.k === 'tell' ? { template: s.text } : {}), ...(s.k === 'ask' ? { ask: s.ask } : {}), ...(s.k === 'ask' && s.together && to.seats.length > 1 && !strangers ? { together: true } : {}), ...(note ? { when: note } : {}), due: !note, ...(rest && !note ? { only: true } : {}) }]
    })
  }

  if (is('守夜人')) return asleep ? [] : told(t('你被守夜人选中，{n}号是守夜人。', { n: me + 1 })) // i18n-ignore
  if (is('驱魔人')) return asleep ? [] : told(t('你被驱魔人选中，{n}号是驱魔人。', { n: me + 1 }), demons, t('选中恶魔时')) // i18n-ignore
  if (is('传教士')) return asleep ? [] : told(t('你被传教士选中了。'), minions, t('选中爪牙时')) // i18n-ignore
  if (is('洗脑师')) return asleep ? [] : told(t('你被洗脑师选中，你需要“疯狂”地证明自己是{role}。', { role: picked?.roles[0] ?? BLANK })) // i18n-ignore
  if (is('鹰身女妖')) { // i18n-ignore
    if (asleep) return []
    const [first, second] = picked?.seats ?? []
    return first === undefined
      ? step({ seats: [], from: all.filter((i) => i !== me), text: t('你被鹰身女妖选中，你需要“疯狂”地证明{n}号是邪恶的。', { n: BLANK }), when: t('选中的第一名玩家'), due: false })
      : step({ seats: [first], text: t('你被鹰身女妖选中，你需要“疯狂”地证明{n}号是邪恶的。', { n: second === undefined ? BLANK : second + 1 }) })
  }
  if (is('狐媚娘')) { // i18n-ignore
    if (firstNight) return told(t('狐媚娘在场。'))
    return table.today?.has(me) && !alive[me] ? step({ seats: tagged(), from: good, text: t('你变成了邪恶阵营。'), when: t('狐媚娘死于处决时') }) : []
  }
  if (is('流莺')) return asleep ? [] : told(t('流莺选中了你，是否同意让他得知你的角色？')) // i18n-ignore
  if (is('孟婆')) return asleep ? [] : told(t('孟婆选中了你，请选择：失去能力，或者死亡并保留能力到下个黄昏。')) // i18n-ignore
  if (is('宝箱怪')) return asleep ? [] : told(t('宝箱怪选中了你，是否打开宝箱？')) // i18n-ignore
  if (is('寡妇')) return firstNight ? step({ seats: [], from: good, text: t('寡妇在场。') }) : [] // i18n-ignore
  if (is('国王')) return firstNight ? step({ seats: demons, text: t('{n}号是国王。', { n: me + 1 }), only: true }) : [] // i18n-ignore
  if (is('书生')) return firstNight ? step({ seats: demons, text: t('书生在场。'), only: true }) : [] // i18n-ignore
  if (is('落难少女')) return firstNight ? step({ seats: minions, text: t('落难少女在场。'), only: true }) : [] // i18n-ignore
  if (is('告密者')) return firstNight ? step({ seats: minions, text: t('这三个角色不在场：{roles}', { roles: BLANK + t('、') + BLANK + t('、') + BLANK }), only: true }) : [] // i18n-ignore
  if (is('牛仔')) return firstNight ? step({ seats: [], from: minions, text: t('牛仔在场。'), only: true }) : [] // i18n-ignore
  if (is('疯子') || seatIs(card, mine, '疯子')) { // i18n-ignore
    if (firstNight || asleep) return []
    // 疯子的能力不看中毒、冒牌
    return demons.length ? [{ role, seats: demons, text: t('疯子选择了{seats}。', { seats: picked?.seats.length ? picked.seats.map(no).join(t('、')) : BLANK }), due: !!picked?.seats.length }] : []
  }
  if (is('镜像双子')) { // i18n-ignore
    if (!firstNight) return []
    const twin = tagged()
    const evil = (sideTag(me) ?? (card.team === 'minion' || card.team === 'demon' ? 'evil' : 'good')) === 'evil'
    return step({ seats: twin.slice(0, 1), from: evil ? good : all.filter((i) => i !== me && !good.includes(i)), text: t('你的对立双子是{n}号，他是{role}。', { n: me + 1, role }) })
  }
  if (is('赏金猎人')) return firstNight ? step({ seats: all.filter((i) => seats[i].team === 'townsfolk' && i !== me && sideTag(i) === 'evil'), from: good.filter((i) => seats[i].team === 'townsfolk'), text: t('你变成了邪恶阵营。') }) : [] // i18n-ignore
  if (is('科学怪人')) return firstNight ? step({ seats: demons, text: t('科学怪人让你拥有{role}的能力。', { role: BLANK }) }) : [] // i18n-ignore
  // 死的那天晚上才有的
  if (is('理发师')) return !firstNight && diedNow ? step({ seats: demons, text: t('理发师死亡，你可以选择两名玩家交换角色。'), only: true }) : [] // i18n-ignore
  if (is('帽匠')) return !firstNight && diedNow ? step({ seats: [...demons, ...minions].sort((a, b) => a - b), text: t('帽匠死亡，你可以选择变成新的爪牙或恶魔角色。'), only: true }) : [] // i18n-ignore
  if (is('农夫')) return !firstNight && diedTonight ? step({ seats: [], from: good, text: t('你变成了农夫。'), only: true }) : [] // i18n-ignore
  const written = byDuty()
  if (written) return written
  if (!asleep && TELLS.test(row.reminder)) return told(t('{role}的能力对你生效。', { role }))
  return []
}

/** “下一个”：先做完正在叫的这一行（和后面不用叫、直接跳过的几行）的这一步，再叫下一个角色。说书人自己点了后面的，前面没做的不拦 */
export function nextStep(rows: OrderInfo[], awake: number, woken: Set<string>, followed: Set<string>, table: FollowTable): { row: OrderInfo; follow?: FollowStep } | undefined {
  const steps = new Map(rows.map((r) => [r, followSteps(r, table)]))
  const skip = (r: OrderInfo) => skipsTonight(r, table) || steps.get(r)!.some((s) => s.only)
  const next = nextToWake(rows, awake, woken, skip)
  const nextAt = next ? rows.indexOf(next) : rows.length
  // 做到哪一行了：正在叫的，没有就是叫过的最后一个；做过“接着唤醒”的那一行也算
  let at = rows.findIndex((r) => isAwakeRow(r, awake, woken) && woken.has(nightRowKey(r)))
  if (at < 0) at = rows.findLastIndex((r) => woken.has(nightRowKey(r)))
  for (let i = Math.max(0, at); i < nextAt; i++) {
    const todo = steps.get(rows[i])!.find((s) => s.due && !isFollowed(s, followed))
    if (todo && (woken.has(nightRowKey(rows[i])) || skip(rows[i]))) return { row: rows[i], follow: todo }
  }
  return next ? { row: next } : undefined
}

/** 天亮前还没做的 */
export const notFollowed = (rows: OrderInfo[], followed: Set<string>, table: FollowTable): { row: OrderInfo; follow: FollowStep }[] =>
  rows.flatMap((row) => followSteps(row, table).filter((s) => s.due && !isFollowed(s, followed)).map((follow) => ({ row, follow })))
