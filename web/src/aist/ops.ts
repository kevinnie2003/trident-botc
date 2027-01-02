// AI 判定的结果：读成能用的动作、核对有没有问题、执行。不合规则的动作在这里拦下，不会进到局里
import { isRoleName } from '../game/roleNames'
import type { ChooseSettings } from '../net/choose'
import { ANY_COUNT, CHOOSE_TEAMS } from '../net/choose'
import { dutyGroups, nightDuty } from '../net/duty'
import { active, atheist, canAct, clock, deceived, impairs, isCannibal, isDemon, lateFirst, living, planOf, protects, roleOf, rowKey, showsFirst, standing, storytellerExecuted, swaps, teamOf, evilTeam } from './table'
import { MARK_KINDS, TRIGGERS, type Ask, type Event, type Game, type MarkKind, type NightDo, type Op, type Reply, type RolePlan, type Script, type Seat, type Side } from './types'

type Obj = Record<string, unknown>
export const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
/** AI 写的座位号（从 1 开始，可能带“号”），不对就是 -1 */
export function seatNo(v: unknown, players: number): number {
  const n = Number(String(v ?? '').replace(/[号#\s]/g, '')) // i18n-ignore 认 AI 写的座位号
  return Number.isInteger(n) && n >= 1 && n <= players ? n - 1 : -1
}
const sideNo = (v: unknown): Side | undefined => (v === 'good' || v === 'evil' ? v : undefined)

/** 要玩家回答的：选几个人、几个角色、写一段话、几个选项里挑一个。什么都不要的不算 */
export function readAsk(v: unknown): Ask | null {
  if (!isObj(v)) return null
  const count = Math.max(0, Math.min(ANY_COUNT, Math.floor(Number(v.seats) || 0)))
  const roles = Math.max(0, Math.min(ANY_COUNT, Math.floor(Number(v.roles) || 0)))
  const options = list(v.options).map((x) => str(x, 30)).filter(Boolean).slice(0, 8)
  const withNote = v.text === true
  if (!count && !roles && !withNote && options.length < 2) return null
  const teams = list(v.teams).filter((x): x is string => (CHOOSE_TEAMS as readonly unknown[]).includes(x))
  const ask: ChooseSettings & Ask = {
    count, roles, roleTeams: roles && teams.length ? teams : undefined,
    fewer: v.fewer === true, oneEach: false, notSelf: v.notSelf === true, aliveOnly: v.only === 'alive', deadOnly: v.only === 'dead',
    notLast: v.notLast === true, notUsed: false, canSkip: v.may === true, withNote,
  }
  const line = str(v.line, 120)
  if (line) ask.line = line
  if (options.length > 1) ask.options = options
  return ask
}

/** seen：要先看内容才能选的，到时候再问 */
const nightDo = (v: unknown, seen: boolean): NightDo | undefined => (v === 'no' || v === 'judge' ? v : (readAsk(v) && seen ? 'judge' : readAsk(v)) ?? undefined)

/** 开局前读剧本的结果。没写到的、读不出来的角色用 fallback */
export function readPlans(reply: unknown, script: Script, fallback: RolePlan[]): RolePlan[] {
  const got = isObj(reply) ? list(reply.roles).filter(isObj) : []
  return fallback.map((base) => {
    const x = got.find((r) => str(r.role, 40) === base.role)
    if (!x) return base
    const c = roleOf(script, base.role), seen = (first: boolean) => showsFirst(c?.ability ?? '', first)
    // 顺序写着这一夜不行动的，AI 说要叫也可以（死眠少女这类没写顺序的），说不叫就不叫
    return {
      role: base.role,
      first: nightDo(x.first, seen(true)) ?? base.first,
      other: nightDo(x.other, seen(false)) ?? base.other,
      dead: x.dead === 'no' || x.dead === 'tonight' || x.dead === 'only' || x.dead === 'always' ? x.dead : base.dead,
      day: x.day === 'no' || x.day === 'public' || x.day === 'private' ? x.day : base.day,
      ...dayAskOf(x, base),
      on: Array.isArray(x.on) ? TRIGGERS.filter((t) => (x.on as unknown[]).includes(t)) : base.on,
      note: str(x.note, 200) || c?.ability || '',
      unclear: x.unclear === true,
      // 能力文字里看得出来的，AI 漏了也算
      cannot: x.cannot === true || base.cannot,
    }
  }).concat(isObj(reply) ? [...badRules(reply.rules_cannot, script), ...dayRules(reply.rules_day, script).filter((p) => !list(reply.rules_cannot).includes(p.role))] : [])
}
/** 白天发动时要填什么：写了 null 的是什么都不用填，没写的照猜的 */
function dayAskOf(x: Obj, base: RolePlan): Pick<RolePlan, 'dayAsk'> {
  const ask = 'dayAsk' in x ? readAsk(x.dayAsk) : base.dayAsk
  // 不想发动就不来，用不着“可以不选”
  return ask ? { dayAsk: { ...ask, canSkip: false } } : {}
}
/** 做不到的特殊规则也当成一条写着 cannot 的处理方式，开房时一起列出来 */
const badRules = (v: unknown, script: Script): RolePlan[] => script.rules.filter((r) => list(v).includes(r.name))
  .map((r) => ({ ...rulePlan(r.name), cannot: true }))
const rulePlan = (role: string): RolePlan => ({ role, first: 'no', other: 'no', dead: 'no', day: 'no', on: [], note: '', unclear: false, cannot: false })
/** 要玩家白天自己来用的特殊规则（公爵夫人的三人拜访）：在“发动能力”里和角色一样能选 */
const dayRules = (v: unknown, script: Script): RolePlan[] => script.rules.flatMap((r) => {
  const x = list(v).filter(isObj).find((l) => str(l.role, 60) === r.name)
  if (!x || (x.day !== 'public' && x.day !== 'private') || roleOf(script, r.name)) return []
  return [{ ...rulePlan(r.name), day: x.day, ...dayAskOf(x, rulePlan(r.name)), note: str(x.note, 200) }]
})

/** 一次判定读出来的：动作、理由，bad 是读不懂的地方（写给 AI 看，让它改） */
export interface Read { ops: Op[]; why: string; bad: string[] }

/** 带圈的数字没人会用手机打出来，一看就知道是说书人给的（2026-12-30 用户提的）：换成平常打的“1. ”，一条一行 */
export const plainList = (text: string) => text.replace(/[；;]?\s*([①-⑨])\s*/g, (_, c: string) => `\n${c.charCodeAt(0) - 0x245f}. `).replace(/[；;]\s*(?=[2-9][.．、]\s*\D)/g, '\n').trim()

/** 同一个人身上先放新标记、再拿掉同名的旧标记：拿掉的是旧的，换成先拿再放，免得把新的也拿掉 */
function oldFirst(ops: Op[]): Op[] {
  const out: Op[] = []
  for (const op of ops) {
    const at = op.do === 'unmark' ? out.findIndex((x) => x.do === 'mark' && x.seat === op.seat && x.mark.text === op.text) : -1
    if (at < 0) out.push(op)
    else out.splice(at, 0, op)
  }
  return out
}

/** by 是这次判定里行动的人：放标记的人没写就是他 */
export function readOps(reply: unknown, g: Game, by: number, role: string): Read {
  if (!isObj(reply) || !Array.isArray(reply.ops)) return { ops: [], why: '', bad: ['没有 ops 数组'] }
  const ops: Op[] = [], bad: string[] = []
  const n = g.seats.length
  reply.ops.slice(0, 40).forEach((x, i) => {
    const say = (what: string) => { bad.push(`第 ${i + 1} 个动作：${what}`) }
    if (!isObj(x)) return say('不是对象')
    const seat = seatNo(x.seat, n)
    const needSeat = !['say', 'votes', 'endNoms', 'noVote', 'win', 'ballot'].includes(String(x.do))
    if (needSeat && seat < 0) return say(`座位号 ${str(x.seat, 10) || '没写'} 不对`)
    const roleName = str(x.role, 40)
    const known = () => !!roleOf(g.script, roleName) || (say(`剧本里没有角色“${roleName}”`), false)
    switch (x.do) {
      case 'die': case 'revive': ops.push({ do: x.do, seat }); break
      case 'execute': ops.push({ do: 'execute', seat, dies: x.dies !== false }); break
      case 'mark': {
        const text = str(x.mark, 30), kind = (MARK_KINDS as readonly unknown[]).includes(x.kind) ? (x.kind as MarkKind) : 'note'
        if (!text) return say('标记没有写字')
        const from = x.by === 0 || x.by === '0' ? -1 : seatNo(x.by, n)
        const owner = x.by === undefined ? by : from
        const own = owner === by && role ? role : owner >= 0 ? g.seats[owner].role : ''
        const until = x.until === 'dawn' || x.until === 'dusk' ? x.until : 'end'
        const times = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 9 ? (v as number) : undefined)
        const noms = kind === 'rights' ? times(x.noms) : undefined, votes = kind === 'rights' ? times(x.votes) : undefined
        if (kind === 'rights' && noms === undefined && votes === undefined) return say('rights 标记要写 noms（每天能提名几次）或 votes（每次提名能投几票）')
        ops.push({ do: 'mark', seat, mark: { text, kind, by: owner, role: own, until, keep: x.keep === true, ...(noms === undefined ? {} : { noms }), ...(votes === undefined ? {} : { votes }) } })
        break
      }
      case 'unmark': { const text = str(x.mark, 30); if (!text) return say('没有写移除哪个标记'); ops.push({ do: 'unmark', seat, text }); break }
      case 'role': if (teamOf(g.script, roleName) === 'traveler' || g.seats[seat].traveler) return say('旅行者不变成别的角色，别人也不变成旅行者'); if (known()) ops.push({ do: 'role', seat, role: roleName, side: sideNo(x.side), tell: x.tell !== false }); break
      case 'gain': {
        if (!known()) return
        // 告不告诉本人由 AI 定，漏写了打回去重写；一直不写的，只告诉自己选的、能力本来就是这样换来的。食人族一律不告诉（用户定的）
        if (typeof x.tell !== 'boolean') say('gain 要写 tell：true 告诉他本人得到了什么，false 不告诉')
        const tell = typeof x.tell === 'boolean' ? x.tell : by === seat || swaps(g.script, g.seats[seat].card)
        ops.push({ do: 'gain', seat, role: roleName, tell: tell && !isCannibal(g.seats[seat]), ...(x.until === 'dawn' || x.until === 'dusk' ? { until: x.until } : {}) })
        break
      }
      case 'lose':
        if (!g.seats[seat].gains.includes(roleName)) return say(`他没有另外得到过“${roleName}”的能力`)
        ops.push({ do: 'lose', seat, role: roleName, tell: x.tell === true && !g.seats[seat].gained?.[roleName]?.unsaid }); break
      case 'side': { const side = sideNo(x.side); if (!side) return say('side 要写 good 或 evil'); ops.push({ do: 'side', seat, side, tell: x.tell !== false }); break }
      case 'ability': { const text = str(x.text, 200); if (!text) return say('没有写新的能力文字'); ops.push({ do: 'ability', seat, text }); break }
      case 'seem': ops.push({ do: 'seem', seat, alive: x.alive === true }); break
      case 'tell': {
        // 看魔典的：真的由程序写，免得抄错抄漏
        if (x.grimoire === true && x.fake !== true) { ops.push({ do: 'tell', seat, text: grimoireText(g), info: true, fake: false, grimoire: true }); break }
        const text = plainList(str(x.text, 900))
        if (!text) return say('没有写告诉他什么')
        ops.push({ do: 'tell', seat, text, info: x.info === true, fake: x.fake === true })
        break
      }
      case 'ask': { const ask = readAsk(x.ask); if (!ask) return say('ask 没有写要他选什么'); ops.push({ do: 'ask', seat, ask, open: x.open === true }); break }
      case 'ballot': {
        const ask = readAsk(x.ask), who = [...new Set((Array.isArray(x.seats) ? x.seats : []).map((v) => Number(v) - 1))]
        if (!ask) return say('ballot 没有写要他们选什么')
        if (!who.length || who.some((s) => !g.seats[s])) return say('ballot 的 seats 要写投票的人的座位号')
        const secs = Number(x.secs)
        for (const s of who) ops.push({ do: 'ask', seat: s, ask, open: false, ballot: true, ...(secs > 0 ? { secs: Math.min(120, Math.max(10, Math.round(secs))) } : {}) })
        break
      }
      case 'say': { const text = str(x.text, 200); if (!text) return say('没有写宣布什么'); ops.push({ do: 'say', text, ...(x.now === true && g.phase === 'night' ? { now: true as const } : {}) }); break }
      case 'votes': { const count = Number(x.count); if (!Number.isInteger(count)) return say('count 要写整数'); ops.push({ do: 'votes', count }); break }
      case 'endNoms': case 'noVote': ops.push({ do: x.do }); break
      case 'win': {
        const side = sideNo(x.side)
        if (!side) return say('side 要写 good 或 evil')
        const seats = [...new Set(list(x.seats).map((s) => seatNo(s, n)).filter((s) => s >= 0))]
        ops.push({ do: 'win', side, ...(seats.length ? { seats } : {}) })
        break
      }
      default: say(`不认识的动作“${str(x.do, 20)}”`)
    }
  })
  return { ops: oldFirst(ops), why: str(reply.why, 300), bad }
}

const no = (seat: number) => `${seat + 1}号`

/** 给能看魔典的人看的：每个座位的真实角色、死活、身上的标记 */
export const grimoireText = (g: Game): string => [
  ...g.seats.map((s, i) => `${no(i)} ${s.role}${deceived(s) ? `（以为自己是${s.card}）` : ''}${s.alive ? '' : '，死亡'}${s.marks.length ? `，${s.marks.map((m) => m.text).join('、')}` : ''}`),
  ...(g.bluffs.length ? [`恶魔伪装：${g.bluffs.join('、')}`] : []),
].join('\n')

/**
 * 照规则看有没有说不通的地方，问 AI 一次“确定吗”。只问，不改它的结果：剧本里总有例外（刺客无视保护、涡流让信息全错），
 * 第二次还这么写就照办
 */
/** 能力写明选完大家当晚就得知的（恐惧之灵、哈迪寂亚）。写着黎明、白天才公布的不算 */
export const tellsPick = (ability: string) => ability.split(/[。；;]/).some((x) => /所有(玩家|人).{0,8}(得知|知道).*选/.test(x) && !/黎明|天亮|昨晚|白天/.test(x))
/** 话里提到的座位 */
const seatsIn = (text: string) => [...text.matchAll(/(\d+)\s*号/g)].map((m) => Number(m[1]) - 1)
/** 一串座位换成 #，去掉标点和“昨晚”，看是不是同一句话 */
const stem = (text: string) => text.replace(/\d+\s*号(?:[\s、，和]*\d+\s*号)*/g, '#').replace(/[\s、，。和！!,.]|昨晚|今晚|昨夜|夜里/g, '')
/** 今晚已经当场公布过，或者排好天亮公布的。一个个公布过的，合起来再说一遍也算 */
export function saidTonight(g: Game, text: string): boolean {
  const at = clock(g), before = [...g.log.flatMap((e) => (e.at === at && e.k === 'op' && e.op.do === 'say' && e.op.now ? [e.op.text] : [])), ...g.held.flatMap((x) => (x.sorry ? [] : [x.text]))]
  const s = stem(text), same = before.filter((x) => stem(x) === s), seats = new Set(same.flatMap(seatsIn))
  // 提到两拨人的（2号 对 5号 做了什么），谁对谁要一样
  return s.split('#').length > 2 ? same.some((x) => seatsIn(x).join() === seatsIn(text).join()) : same.length > 0 && seatsIn(text).every((i) => seats.has(i))
}
/** 只是说谁死了、谁复活了：天亮时程序已经公布过 */
export function onlyDeaths(text: string, dead: readonly number[], back: readonly number[]): boolean {
  const s = stem(text), seats = seatsIn(text), list = /^#死亡?了?$/.test(s) ? dead : /^#复活了?$/.test(s) ? back : []
  return seats.length > 0 && seats.every((i) => list.includes(i))
}
/** 夜里当场公布的写得对不对：该公布的没写、留到了天亮，不该公布的写了 */
function reviewNow(g: Game, event: Event, act: Event, ops: readonly Op[]): string[] {
  if (g.phase !== 'night' || act.k !== 'wake') return []
  const out: string[] = [], ability = abilityNow(g, act.seat, act.role), says = ops.flatMap((x) => (x.do === 'say' && !saidTonight(g, x.text) ? [x] : [])), now = says.filter((x) => x.now)
  const r = act.reply, s = g.seats[act.seat]
  if (now.length && !/所有(玩家|人)|大家|公开|当众|宣布/.test(ability)) out.push(`${act.role}的能力没有写大家当晚会得知，say 不要加 "now": true`)
  if (/选择了新的/.test(ability) && now.some((x) => seatsIn(x.text).length)) out.push(`${act.role}的能力只让大家得知他选择了新的玩家，不能说出选了谁`)
  if (isRoleName(act.role, '哈迪寂亚') && now.some((x) => new Set(seatsIn(x.text)).size > 1)) out.push('哈迪寂亚选的三个人要一个个公布：公布第一个、问他生死，再公布第二个、问他，再到第三个')
  if (!r || r.skipped || !r.seats.length || !tellsPick(ability)) return out
  // 能力没有效果的，公布这件事也没有
  if (s && (impairs(g, act.seat).length || (deceived(s) && s.role !== act.role))) {
    if (says.length || ops.some((x) => x.do === 'ask' && x.seat !== act.seat)) out.push(`${no(act.seat)}的能力现在没有效果，不要公布，也不要去问被他选中的人`)
  } else if (event.k === 'wake' && says.length > now.length) out.push(`${act.role}的能力写了所有玩家都会得知，这是当晚就公布的，say 要加 "now": true`)
  else if (event.k === 'wake' && !says.length) {
    const last = lastPicks(g, act.seat, act.role)
    if (r.seats.length !== last.length || r.seats.some((i) => !last.includes(i))) out.push(`${act.role}的能力写了所有玩家都会得知，他这次选的和上次不一样，却没有用 say 加 "now": true 公布`)
  }
  return out
}

/** 选完以后还有别人的事：选中的人要自己决定（孟婆、流莺）、要告诉他、几个人一起决定（小怪宝）。能力写明了却没写的问一次。有条件才发生的不问 */
function reviewDuty(g: Game, event: Event, ops: readonly Op[]): string[] {
  if (g.phase !== 'night' || event.k !== 'wake') return []
  const card = roleOf(g.script, event.role), s = g.seats[event.seat], r = event.reply
  if (!card || (s && (impairs(g, event.seat).length || (deceived(s) && s.role !== event.role)))) return []
  const steps = dutyGroups(nightDuty(card, g.n === 1 || lateFirst(g, event.seat, event.role))).flatMap((x) => (x.when ? [] : x.steps)), out: string[] = []
  const asks = ops.flatMap((x) => (x.do === 'ask' ? [x] : [])), asked = asks.map((x) => x.seat), told = ops.flatMap((x) => (x.do === 'tell' ? [x.seat] : []))
  const picked = r && !r.skipped ? r.seats : []
  for (const x of steps) {
    if (x.k === 'ask' && x.together && !asks.some((o) => o.ballot) && asked.length !== 1) out.push(`${event.role}的能力要几个人一起决定，用 ballot 让他们投票`)
    if (!picked.length) continue
    if (x.k === 'ask' && x.of === 'picked' && !picked.some((i) => asked.includes(i))) out.push(`${event.role}的能力要被选中的人自己决定，没有用 ask 问${picked.map(no).join('、')}`)
    if (x.k === 'tell' && x.who === 'picked' && !picked.some((i) => told.includes(i) || asked.includes(i))) out.push(`${event.role}的能力要让被选中的人得知，没有用 tell 告诉${picked.map(no).join('、')}`)
  }
  return out
}

export function review(g: Game, event: Event, ops: Op[]): string[] {
  const out: string[] = []
  const dying = new Set<number>()
  // 追问回来的那一次，行动的人还是原来那个
  const act = event.k === 'answers' ? event.about : event
  // 靠真实角色的能力行动的（疯子、解离患者），不算“没有这个能力”
  const off = (seat: number) => impairs(g, seat).length > 0 || (deceived(g.seats[seat]) && !(act.k === 'wake' && act.seat === seat && act.role === g.seats[seat].role))
  const why = (seat: number) => { const m = impairs(g, seat)[0]; return m ? `身上有“${m.text}”` : `其实是${g.seats[seat].role}，没有这个能力` }
  if (act.k === 'wake' && act.seat >= 0 && off(act.seat) && ops.some((x) => ['die', 'role', 'gain', 'side', 'revive', 'win'].includes(x.do) || (x.do === 'mark' && x.mark.by === act.seat && x.mark.kind !== 'used' && x.mark.kind !== 'note'))) {
    out.push(`${no(act.seat)}${why(act.seat)}，他的行动不应该有实际效果`)
  }
  out.push(...reviewNow(g, event, act, ops), ...reviewDuty(g, event, ops))
  // 连着两晚选同一个人的（普卡）：旧的毒解了，今晚新下的还在
  if (act.k === 'wake' && act.reply) for (const op of ops) {
    const old = op.do === 'unmark' && act.reply.seats.includes(op.seat) && g.seats[op.seat].marks.find((m) => m.text === op.text && m.kind === 'impair' && m.by === act.seat)
    if (old && op.do === 'unmark' && !ops.some((x) => x.do === 'mark' && x.seat === op.seat && x.mark.kind === 'impair')) out.push(`${no(act.seat)}今晚又选了${no(op.seat)}，拿掉的“${old.text}”是上一次的，这一次新下的还要不要放`)
  }
  // 白天私下来问的：没有这个能力的人不给内容，在装的邪恶玩家不告诉他对不对
  if (act.k === 'consult') {
    const how = consults(g, act.seat, act.role), said = ops.flatMap((x) => (x.do === 'tell' && x.seat === act.seat ? [x] : []))
    if (how === 'no' && said.some((x) => x.info || /^\s*[1-9][.．、]/m.test(x.text))) out.push(`${no(act.seat)}没有${act.role}的能力，不要给他内容，除非有别的角色的能力让他得到了这个能力`)
    if (how === 'bluff' && said.some((x) => /(?:是|为|都|全)(?:真|假|对|错)的|正确|错误|仅供|瞎编|伪装/.test(x.text))) out.push(`不要告诉${no(act.seat)}这些内容对不对，也不要提他在伪装`)
  }
  for (const op of ops) {
    if (op.do === 'die' || (op.do === 'execute' && op.dies)) {
      if (!g.seats[op.seat].alive && op.do === 'die') out.push(`${no(op.seat)}已经死了，不能再死一次`)
      const guard = protects(g, op.seat)
      if (guard.length && !ops.some((x) => x.do === 'unmark' && x.seat === op.seat)) out.push(`${no(op.seat)}身上有“${guard[0].text}”，还是会死吗`)
      dying.add(op.seat)
    }
    if (op.do === 'revive' && g.seats[op.seat].alive) out.push(`${no(op.seat)}还活着，不用复活`)
    if (op.do === 'tell' && op.info) {
      if (off(op.seat) && !op.fake) out.push(`${no(op.seat)}${why(op.seat)}，他得到的信息应该是假的`)
      if (!off(op.seat) && op.fake && !atheist(g)) out.push(`${no(op.seat)}没有醉酒中毒，他得到的信息应该是真的，除非别的角色的能力写明会让他得到假信息`)
    }
    if (op.do === 'tell' && op.fake && /醉酒|中毒|假信息|错误信息/.test(op.text)) out.push(`告诉${no(op.seat)}的话里露出了他的信息是假的`)
    if (op.do === 'say') {
      // 当众宣布里带出了某个座位的真实角色
      g.seats.forEach((s, i) => { if (!s.traveler && op.text.includes(no(i)) && op.text.includes(s.role) && !(event.k === 'act' && event.seat === i && event.role === s.role) && !(op.now && act.k === 'wake' && act.role === s.role && act.reply?.seats.includes(i))) out.push(`当众宣布里说出了${no(i)}的真实角色`) })
    }
    if (op.do === 'win' && event.k === 'execute' && event.seat < 0) {
      const side = storytellerExecuted(g)
      if (side && side !== op.side) out.push(side === 'good' ? `${atheist(g)}在场，说书人被处决是善良获胜` : '场上没有角色让说书人被处决时善良获胜，应该是邪恶获胜')
    } else if (op.do === 'win') {
      const usual = standing(trial(g, ops.filter((x) => x.do !== 'win')))
      // 胜负按人死亡的那一刻算：死的人那时候醉酒中毒，他改变胜负的能力就没有用
      const ill = event.k === 'win' ? event.ill ?? [] : illNow(g), then = ill.length ? `判定开始前醉酒中毒的有 ${ill.map((x) => `${no(x.seat)} ${g.seats[x.seat].role}（${x.mark}）`).join('、')}，` : ''
      if (usual !== op.side && (event.k !== 'win' || then)) out.push(usual ? `按一般规则这时是${usual === 'good' ? '善良' : '邪恶'}获胜。${then}改变结果的那个能力，在分出胜负的那一刻有没有因为醉酒中毒失效` : '按一般规则游戏还没有结束，是哪个角色的能力让游戏现在结束的')
    }
  }
  // 夜里不叫死了的人，除非他的能力死后还有用，或者刚被选中、要他自己决定生死（哈迪寂亚）
  if (g.phase === 'night') for (const op of ops) if (op.do === 'ask' && !op.open && !g.seats[op.seat].alive && !canAct(g, op.seat) && !(act.k === 'wake' && act.reply?.seats.includes(op.seat))) out.push(`${no(op.seat)}已经死了，夜里不再叫他`)
  if (g.day.executed !== null && g.phase === 'day' && ops.some((x) => x.do === 'execute')) out.push('今天已经处决过了，一天只处决一个人')
  if (event.k === 'execute' && event.seat >= 0 && !ops.some((x) => x.do === 'execute' || x.do === 'win')) out.push(`没有写 execute。${no(event.seat)}被处决了但没有死的，也要写，加 "dies": false`)
  if (event.k === 'execute' && event.seat < 0 && !ops.some((x) => x.do === 'win')) out.push('说书人被处决，游戏结束，要写 win')
  if (ops.filter((x) => x.do === 'execute').length > 1) out.push('一次只能处决一个人')
  // 首夜没有人死
  if (g.phase === 'night' && g.n === 1 && dying.size) out.push('首夜一般不会有人死亡')
  return [...new Set(out)]
}

/** 现在醉酒中毒的人和标记 */
export const illNow = (g: Game): { seat: number; mark: string }[] => g.seats.flatMap((_, seat) => { const m = impairs(g, seat)[0]; return m ? [{ seat, mark: m.text }] : [] })

/** 能力原文写了次数的（每个白天、每局限一次）一天只能用一次；没写次数的（堂吉诃德问风车）能一直来问，写了两三次的由 AI 数 */
const ONCE_A_DAY = /每个?(?:白天|早晨|上午|下午)|每[天日]|首个?白天|第[^，。：]{1,3}个?白天|首次|(?<![上下每])一次|\b(?:each|every|per|1st|first) (?:day|game)\b|\bonce\b/i
export const onceADay = (script: Script, role: string): boolean => ONCE_A_DAY.test(roleOf(script, role)?.ability ?? script.rules.find((r) => r.name === role)?.text ?? '')

/** 白天私下来问的给不给内容（2026-12-30 用户定的）：有这个能力的、以为自己有的给；邪恶玩家在用恶魔伪装的给，不说对不对；别人不给 */
export function consults(g: Game, seat: number, role: string): 'own' | 'bluff' | 'no' {
  const s = g.seats[seat]
  if (!roleOf(g.script, role) || [s.role, s.card, ...s.gains].includes(role)) return 'own'
  return s.side === 'evil' && g.bluffs.includes(role) ? 'bluff' : 'no'
}

/** 在一份抄下来的局上试着执行，看会变成什么样 */
export const trial = (g: Game, ops: readonly Op[]): Game => apply({ ...g, seats: g.seats.map((s) => ({ ...s, marks: [...s.marks] })), diedToday: [...g.diedToday], diedTonight: [...g.diedTonight] }, ops)

/** 换角色时阵营跟着角色走，除非另外写明 */
const sideFor = (g: Game, role: string, now: Side): Side => { const team = teamOf(g.script, role); return !team ? now : evilTeam(team) ? 'evil' : 'good' }

/**
 * 执行。改的是传进来的 g，返回它。不成立的（死人再死、活人复活）直接跳过。
 * say、tell、ask、votes、endNoms、noVote、win、group 不在这里管，见 engine.ts
 */
export function apply(g: Game, ops: readonly Op[]): Game {
  for (const op of ops) {
    if (!('seat' in op) || op.seat === undefined) continue
    const s = g.seats[op.seat]
    if (!s) continue
    switch (op.do) {
      case 'die': case 'execute':
        if (!s.alive || (op.do === 'execute' && !op.dies)) break
        s.alive = false
        s.marks = s.marks.filter((m) => m.kind !== 'doomed')
        ;(g.phase === 'night' ? g.diedTonight : g.diedToday).push(op.seat)
        if (g.phase === 'day') s.seen = false
        break
      case 'revive':
        if (s.alive) break
        s.alive = true
        s.ghost = true
        g.diedTonight = g.diedTonight.filter((i) => i !== op.seat)
        g.diedToday = g.diedToday.filter((i) => i !== op.seat)
        if (g.phase === 'day') s.seen = true
        break
      case 'mark':
        // 同一个人放的同一种标记只留一个：重放就是换新的
        s.marks = [...s.marks.filter((m) => !(m.text === op.mark.text && m.by === op.mark.by)), op.mark]
        break
      case 'unmark': s.marks = s.marks.filter((m) => m.text !== op.text); break
      case 'role':
        s.role = op.role
        s.side = op.side ?? sideFor(g, op.role, s.side)
        if (op.tell) s.card = op.role
        delete s.wake
        delete s.ability
        s.gains = []
        delete s.gained
        s.marks = s.marks.filter((m) => m.kind !== 'used')
        g.fresh = [...(g.fresh ?? []), rowKey(op.seat, op.role)]
        break
      case 'side': s.side = op.side; break
      case 'gain':
        if (!s.gains.includes(op.role) && s.role !== op.role) g.fresh = [...(g.fresh ?? []), rowKey(op.seat, op.role)]
        if (s.role === op.role) break
        if (isCannibal(s)) Object.assign(s, { gains: [], gained: {} })
        s.gains = [...s.gains.filter((r) => r !== op.role), op.role]
        s.gained = { ...s.gained, [op.role]: { ...(op.until ? { until: op.until } : {}), ...(op.tell === false ? { unsaid: true as const } : {}) } }
        break
      case 'lose': ungain(s, (r) => r === op.role); break
      case 'ability': s.ability = op.text; break
      case 'seem': s.seen = op.alive; break
    }
    // 召唤师把人变成了恶魔：从现在起照一般规则判胜负
    if (g.odd && (op.do === 'role' || op.do === 'mark') && isDemon(g, op.seat)) g.odd = false
  }
  return g
}

/** 收回另外得到的能力 */
function ungain(s: Seat, off: (role: string) => boolean) {
  if (!s.gains.some(off)) return
  s.gains = s.gains.filter((r) => !off(r))
  s.gained = Object.fromEntries(Object.entries(s.gained ?? {}).filter(([r]) => !off(r)))
}
/** 天亮、黄昏时到期的能力 */
export const expireGains = (g: Game, when: 'dawn' | 'dusk') => g.seats.forEach((s) => ungain(s, (r) => s.gained?.[r]?.until === when))
/** 天亮、黄昏时到期的标记和能力，都拿掉 */
export function expire(g: Game, when: 'dawn' | 'dusk') {
  g.seats.forEach((s) => { s.marks = s.marks.filter((m) => m.until !== when) })
  expireGains(g, when)
}

/** AI 一直没给出能用的结果时怎么办：恶魔选了人就让他死，处决照常，别的当没有发生 */
export function fallback(g: Game, event: Event): { ops: Op[]; failed: number } {
  if (event.k === 'execute') return { ops: event.seat < 0 ? [{ do: 'win', side: storytellerExecuted(g) ?? 'good' }] : [{ do: 'execute', seat: event.seat, dies: true }], failed: -1 }
  if (event.k === 'win') return { ops: [{ do: 'win', side: event.side }], failed: -1 }
  if (event.k === 'info') return { ops: event.draft.map((d) => ({ do: 'tell', seat: d.seat, text: d.text, info: false, fake: false })), failed: -1 }
  if (event.k === 'dawn') return { ops: living(g).filter((i) => g.seats[i].marks.some((m) => m.kind === 'doomed' && m.until === 'dawn' && active(g, m))).map((seat) => ({ do: 'die', seat })), failed: -1 }
  if (event.k === 'wake' && event.reply && event.seat >= 0) {
    const s = g.seats[event.seat]
    const kills = !deceived(s) && isDemon(g, event.seat) && /死亡/.test(roleOf(g.script, event.role)?.ability ?? '') && !impairs(g, event.seat).length // i18n-ignore 匹配能力文字
    const ops: Op[] = kills ? event.reply.seats.filter((i) => g.seats[i]?.alive && !protects(g, i).length).map((seat) => ({ do: 'die', seat })) : []
    return { ops, failed: kills ? -1 : event.seat }
  }
  if (event.k === 'missed' && !g.seats[event.seat].alive && !canAct(g, event.seat)) return { ops: [{ do: 'tell', seat: event.seat, text: g.diedTonight.includes(event.seat) ? '你今晚已死亡' : '你已死亡，不再行动', info: false, fake: false }], failed: -1 } // i18n-ignore 和 AI 写的话一样存在局里
  return { ops: [], failed: event.k === 'wake' || event.k === 'missed' || event.k === 'act' || event.k === 'consult' ? event.seat : -1 }
}

/** 玩家的回答合不合要求，不合就是原因 */
export type ReplyFault = 'count' | 'side' | 'self' | 'alive' | 'dead' | 'same' | 'last' | 'role' | 'team' | 'option' | 'text' | 'skip'
export function checkReply(g: Game, seat: number, ask: Ask, r: Reply, last: readonly number[] = []): ReplyFault | null {
  if (r.skipped) return ask.canSkip ? null : 'skip'
  const size = (have: number, want: number, fewer?: boolean) => (fewer || want >= ANY_COUNT ? have <= want && (want >= ANY_COUNT || have >= 1) : have === want)
  if (!size(r.seats.length, ask.count ?? 0, ask.fewer) || !size(r.roles.length, ask.roles ?? 0, ask.fewer)) return 'count'
  if (new Set(r.seats).size !== r.seats.length && !ask.fewer) return 'same'
  if (r.seats.some((i) => !g.seats[i])) return 'count'
  if (ask.notSelf && r.seats.includes(seat)) return 'self'
  // 死活按大家看到的算：夜里刚死的人还没公布，照样能选
  if (ask.aliveOnly && r.seats.some((i) => !g.seats[i].seen)) return 'alive'
  if (ask.deadOnly && r.seats.some((i) => g.seats[i].seen)) return 'dead'
  if (ask.notLast && r.seats.some((i) => last.includes(i))) return 'last'
  if (r.roles.some((x) => !roleOf(g.script, x))) return 'role'
  if (ask.roleTeams && r.roles.some((x) => !ask.roleTeams!.includes(teamOf(g.script, x)))) return 'team'
  if (ask.options && !ask.options.includes(r.option)) return 'option'
  if (ask.withNote && !r.text.trim()) return 'text'
  return null
}

/** 这个角色现在的能力文字；特殊规则是规则原文 */
export const abilityNow = (g: Game, seat: number, role: string) => (seat >= 0 && g.seats[seat].role === role && g.seats[seat].ability) || roleOf(g.script, role)?.ability || g.script.rules.find((r) => r.name === role)?.text || ''
/** 他上一次夜里选了谁（“不能和上一晚一样”用） */
export function lastPicks(g: Game, seat: number, role: string): number[] {
  const now = clock(g)
  const e = g.log.findLast((x) => x.k === 'reply' && x.seat === seat && x.role === role && x.at !== now)
  return e?.k === 'reply' ? e.reply.seats : []
}
export const planNote = (g: Game, role: string) => planOf(g, role)?.note ?? ''
