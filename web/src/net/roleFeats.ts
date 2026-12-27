// 角色专属成就要记的个人表现：每个角色在什么时候（有人死了、有人提名、有人换了角色、一天结束、整局结束……）看什么，记哪一项。
// playMetrics.ts 的 seatPerf 走整局记录时，按“我现在拿的牌”查这张表（myGain 按我开局拿的牌查）。
// 加一个角色的成就：在 ROLE_FEATS 里加一行（键是中文名，roleNames.ts 的 ROLES 里也要有，英文剧本才认得），SeatPerf 加一项，achievements.ts 里用它。
// 非官方角色别人也会用同样的名字，要写 only（能力里一定有的字）
import type { SeatPerf } from './protocol'
import { STORYTELLER_SEAT } from '../game/deathRules'
import { isRoleName, roleKey } from '../game/roleNames'

/** 记录里的角色类型编号（loadScript.ts 的 team2Int）：0 镇民，1 外来者，2 爪牙，3 恶魔，4 旅行者 */
export const TOWNSFOLK = 0
export const OUTSIDER = 1
export const MINION = 2
export const DEMON = 3
export const TRAVELER = 4

/** F4：只在首夜得到信息的镇民（F4 成就按真实身份认，achievements.ts） */
export const F4_ROLES = ['洗衣妇', '图书管理员', '调查员', '厨师', '事务官', '骑士', '贵族', '钟表匠', '修行者'] // i18n-ignore
/** 华灯初上、奥德赛里只在首夜得到信息的镇民，也算 F4 */
const F4_MORE = ['阴阳师', '钦天监', '店小二', '治安官', '调音师', '海女', '皮匠', '天平师'] // i18n-ignore
export const isF4 = (name: string) => [...F4_ROLES, ...F4_MORE].some((r) => isRoleName(name, r))
/** 能力对不对得上。不知道能力的（以前存的复盘）、能力不是中文的（英文剧本）当作对得上 */
const fits = (only: RegExp | undefined, ability: string | undefined) => !only || !ability || !/[\u4e00-\u9fff]/.test(ability) || only.test(ability)
/** 名字是 F4，能力却不是只在首夜得到信息（别人的同名角色） */
export const fakeF4 = (name: string, ability: string | undefined) => F4_MORE.includes(name) && !fits(/^在你的首个夜晚(?!.*(?:每个夜晚|夜晚死亡))/s, ability) // i18n-ignore

/** 说书人在魔典上放的标记：放在谁身上（座位号）、哪个角色的（记录里的 source）、写的什么、第几晚（白天算前一晚）、放的时候一共有过几次提名 */
export interface Mark { who: number; from: string; effect: string; night: number; isDay: boolean; noms: number }

/** 一天里的一次提名：谁提名谁、得了几票、谁投的（其中哪些是死人）、处决要几票（活人的一半，向上取整）、投完票没有（counted，当场有人死了就不投了） */
export interface Nomination { by: number; nominee: number; votes: number; voters: number[]; dead: number[]; need: number; counted?: boolean; /** 前一晚是第几晚（当晚就是 night + 1） */ night?: number }

/** seatPerf 走到当前这条记录时的情况（座位号都从 1 开始） */
/** 我夜里用手机选的：座位从 1 开始，按点的顺序；roles 是选的角色名（照剧本写） */
export interface Pick { night: number; seats: number[]; roles: string[] }
/** 说书人用手机发给我的一条信息：文字里提到的座位（从 1 开始） */
export interface Told { night: number; isDay: boolean; text: string; seats: number[] }

export interface PerfCtx {
  me: number
  seats: number
  isDay: boolean
  /** 第几天、第几晚 */
  day: number
  night: number
  /** 已经死了的人（处理一条死亡记录时还不含这个人） */
  dead: Set<number>
  /** 今天的提名 */
  today: Nomination[]
  /** 今天的流放（提名旅行者）：不在 today 里，不算提名、处决 */
  exiles: Nomination[]
  /** 刚发起、还没投票的提名（投票前有人死了：女巫、魔像、贞洁者） */
  pending: { by: number; nominee: number } | null
  /** 今天死了几个人、这一晚死了几个人、今天处决了几个人、我今天提名了几次 */
  dayDeaths: number
  nightDeaths: number
  execsToday: number
  myNomsToday: number
  /** 上一个白天有外来者死了（教父） */
  outsiderDiedLastDay: boolean
  /** 每一晚死了谁 */
  nightDead: Map<number, number[]>
  /** 开局以后别人获得的角色（第几晚，白天算前一晚） */
  gains: { who: number; card: string; night: number }[]
  /** 每一次处决：谁被处决、谁提名的、第几天、那时是第几晚 */
  execs: { who: number; by: number; day: number; night: number }[]
  /** 我（最后一次）死的时候是第几晚、是不是白天、两边最近的活人是谁（同一晚死的也算） */
  myDeath: { night: number; isDay: boolean; near: number[] } | null
  /** 白天当场死的人（不是投票处决、流放），那时是第几晚 */
  struck: { who: number; night: number }[]
  /** 开局以后我换成过的牌，按先后 */
  past: { card: string; team: number | undefined }[]
  /** 开局以后我换了几次阵营 */
  turns: number
  /** 开局以后有别人成了恶魔 */
  othersBecameDemon: boolean
  /** 已经算好的个人表现（整局结束时 death、deathDay 都有了） */
  perf: SeatPerf
  teamOf(n: number): unknown
  /** 游戏结束时的真实身份（拿着别的牌的双生花是双生花） */
  roleOf(n: number): string
  /** 我现在这张牌的角色类型编号 */
  myTeam(): number | undefined
  isDemon(n: number): boolean
  isMinion(n: number): boolean
  /** 游戏结束时是不是邪恶（不知道就是 undefined） */
  evilOf(n: number): boolean | undefined
  /** 现在拿的牌、开局拿的牌、开局的角色类型编号 */
  cardOf(n: number): string
  startCard(n: number): string
  startTeam(n: number): number | undefined
  /** 我两边最近的活人 */
  aliveNeighbors(): number[]
  /** 放过的标记（开局就放好的 night 是 0） */
  marks: Mark[]
  /** 我夜里用手机选的人、角色 */
  picks: Pick[]
  /** 说书人用手机发给我的信息（当面说的没有） */
  told: Told[]
  /** 整局的每一次提名（today 里的也在） */
  noms: Nomination[]
  /** 第几晚是平安夜：那一晚没人死，第二天第一次提名前也没有不是处决的死亡（说书人天亮后才点死的） */
  peaceful(night: number): boolean
  /** 这一晚恶魔在手机上点了“这次不发动”（珀憋刀这类）：那晚的平安夜不是谁守护出来的 */
  demonHeld(night: number): boolean
  /** 这一晚恶魔在手机上选了谁（没选、没用手机是空的） */
  demonPicked(night: number): number[]
  /** 第几晚死的人：夜里死的，加上第二天第一次提名前不是处决死的 */
  killedAt(night: number): number[]
}

/** 能记的项：SeatPerf 里的是非项，加上麻脸巫婆的次数 */
type Flag = { [K in keyof SeatPerf]-?: NonNullable<SeatPerf[K]> extends boolean ? K : never }[keyof SeatPerf]
export type Feat = Flag | 'hagChanges'
/** 返回要记的项，不记就返回别的（false、null 之类） */
type Got = Feat | false | null | undefined | 0 | ''

export interface RoleFeat {
  /** 能力里一定有的字：别人的同名角色能力不一样，对不上就不算（非官方角色写） */
  only?: RegExp
  /** 有人死了（白天或夜里）；hit 是处决他的那次提名，不是处决的就没有 */
  death?: (c: PerfCtx, who: number, hit: Nomination | undefined) => Got
  /** 一次投票记完了（n 是今天最后一次提名，voters 已经填好） */
  vote?: (c: PerfCtx, n: Nomination) => Got
  /** 有人提名（已经记进 today） */
  nominate?: (c: PerfCtx, by: number, nominee: number) => Got
  /** 我开局是这个角色，后来拿到了别的牌 */
  myGain?: (c: PerfCtx, card: string, team: number | undefined) => Got
  /** 开局以后别人获得了角色；prev 是他之前的牌和角色类型 */
  otherGain?: (c: PerfCtx, g: { who: number; card: string; team: number | undefined; prevCard: string; prevTeam: number | undefined }) => Got
  /** 开局以后别人挂上了“邪恶”标记 */
  turnEvil?: (c: PerfCtx, who: number) => Got
  /** 别人复活了 */
  revive?: (c: PerfCtx, who: number) => Got
  /** 说书人放了一个标记（开局以后） */
  mark?: (c: PerfCtx, m: Mark) => Got
  /** 我夜里用手机选了人或角色（说书人“让他选”） */
  pick?: (c: PerfCtx, p: Pick) => Got | Got[]
  /** 一个白天结束（天黑、或者记录完了），today 还在 */
  dayEnd?: (c: PerfCtx) => Got
  /** 一天结束：得票最多的只有一个人（可能是说书人座位 21）、票数过半，当天却没人被处决 */
  block?: (c: PerfCtx, nominee: number) => Got
  /** 整局记录走完 */
  end?: (c: PerfCtx) => Got
  /** 整局记录走完，我开局是这个角色（后来换了牌也看：变脸师） */
  startEnd?: (c: PerfCtx) => Got
  /** 整局记录走完，我其实是这个角色、手上可能拿着别的牌（双生花、玩偶），见 SECRET_ROLES */
  secretEnd?: (c: PerfCtx) => Got
}

/** 白天别人死了，不是被处决、不是提名后投票前当场死的，我还活着（精神病患者、洗脑师、鹰身女妖、黑帮） */
const dayKill = (c: PerfCtx, who: number, hit?: Nomination) => c.isDay && !hit && who !== c.me && !c.pending && !c.dead.has(c.me)
/** 死的是我昨晚用手机选的人（洗脑师、鹰身女妖）；昨晚没用手机选（举设备给他看）就不管 */
const pickedLastNight = (c: PerfCtx, who: number) => {
  const last = c.picks.filter((p) => p.night === c.night)
  return !last.length || last.some((p) => p.seats.includes(who))
}
/** 处决的票没过半（维齐尔、法官） */
const short = (hit?: Nomination) => !!hit && hit.need > 0 && hit.votes < hit.need
/** 我死后（白天死的是接下来那一晚）换了角色的别人有几个（理发师、帽匠） */
const swappedAfterMe = (c: PerfCtx) => {
  if (!c.myDeath) return 0
  const target = c.myDeath.isDay ? c.myDeath.night + 1 : c.myDeath.night
  return new Set(c.gains.filter((g) => g.who !== c.me && g.night === target).map((g) => g.who)).size
}
/** 我夜里死的，同一晚还有别人死（祖母、交际花） */
const diedWithOther = (c: PerfCtx) => !!c.myDeath && !c.myDeath.isDay && (c.nightDead.get(c.myDeath.night) ?? []).some((n) => n !== c.me)
/** 我夜里死的，同一晚别人拿到了这个角色（小恶魔传位、方古跳、农夫传下去） */
const passedOn = (c: PerfCtx, role: string) => (c.perf.death === 'night' ? c.gains.filter((g) => g.who !== c.me && g.night === c.perf.deathDay && isRoleName(g.card, role)) : [])
/** 一晚死了至少三个（珀、哈迪寂亚、牙噶巴卜） */
const nightBurst = (c: PerfCtx) => !c.isDay && c.nightDeaths >= 3
/** 某个角色放的标记（标记的 source 是角色名，中英文都认） */
const marksFrom = (c: PerfCtx, role: string) => c.marks.filter((m) => isRoleName(m.from, role))
/** 这个角色第二晚起夜里放的标记，那一晚是平安夜（旅店老板、驱魔人）；恶魔自己没出手（珀憋刀）的那晚不算，2026-12-13 用户说的 */
const savedNight = (c: PerfCtx, role: string, ok: (m: Mark) => boolean) => marksFrom(c, role).some((m) => !m.isDay && m.night >= 2 && ok(m) && c.peaceful(m.night) && !c.demonHeld(m.night))
const drunkText = (s: string) => /醉|drunk/i.test(s) // i18n-ignore
/** 我死的那一晚（白天死的是接下来那一晚；天亮后才点的算昨晚） */
const nightOfDeath = (c: PerfCtx) => (!c.myDeath ? 0 : !c.myDeath.isDay || c.killedAt(c.myDeath.night).includes(c.me) ? c.myDeath.night : c.myDeath.night + 1)
/** 我每晚选了谁：手机上选的，加上说书人放的这个角色的标记 */
const targetsOf = (c: PerfCtx, role: string) => [
  ...c.picks.flatMap((p) => p.seats.map((who) => ({ who, night: p.night }))),
  ...marksFrom(c, role).filter((m) => m.who !== c.me && !m.isDay).map((m) => ({ who: m.who, night: m.night })),
]
/** 白天提名过我、当晚死了的人 */
const nominatorsKilled = (c: PerfCtx) => c.noms.flatMap((x) => (x.nominee === c.me && x.by !== c.me && c.killedAt((x.night ?? 0) + 1).includes(x.by) ? [{ who: x.by, night: (x.night ?? 0) + 1 }] : []))

/** 我第二晚起选的人里，满足条件的那一次 */
const hitTarget = (c: PerfCtx, role: string, ok: (who: number, night: number) => boolean) => targetsOf(c, role).some((x) => x.night >= 2 && ok(x.who, x.night))
/** 这个角色的标记放到过几个别人身上（开局以后放的，写着 text） */
const markedOthers = (c: PerfCtx, role: string, text: RegExp) => new Set(marksFrom(c, role).filter((m) => m.who !== c.me && m.night >= 1 && text.test(m.effect)).map((m) => m.who)).size
/** 我夜里死的那一晚（天亮后才点的也算），不是夜里死的是 0 */
const diedAtNight = (c: PerfCtx) => { const n = nightOfDeath(c); return c.killedAt(n).includes(c.me) ? n : 0 }
/** 换脸：说书人在几个晚上放过“是变脸师” */
const faces = (c: PerfCtx) => new Set(marksFrom(c, '变脸师').filter((m) => m.who === c.me && !m.isDay && m.night >= 1 && !/疯狂|mad/i.test(m.effect)).map((m) => m.night)).size

const deadText = (s: string) => /死|dead|dies/i.test(s) // i18n-ignore
const poisonText = (s: string) => /毒|poison/i.test(s) // i18n-ignore
/** 从第二晚到最后一晚，有没有哪一晚满足条件 */
const someNight = (c: PerfCtx, ok: (night: number) => boolean) => Array.from({ length: Math.max(0, c.night - 1) }, (_, i) => i + 2).some(ok)
/** 这一晚之前就死了 */
const deadBefore = (c: PerfCtx, who: number, night: number) => [...c.execs, ...c.struck].some((x) => x.who === who && x.night < night)
  || Array.from({ length: Math.max(0, night - 1) }, (_, i) => i + 1).some((n) => c.killedAt(n).includes(who))
/** 今天最后一次提名的就是他，我死了以后头一次投票就投在这次 */
const firstDeadVote = (c: PerfCtx, who: number) => {
  const last = c.today.at(-1)
  return c.isDay && who !== c.me && last?.nominee === who && last.dead.includes(c.me) && c.noms.filter((x) => x.dead.includes(c.me)).length === 1
}
/** 每晚用手机选的人，同一晚重选了以最后一次为准 */
const lastPicks = (c: PerfCtx) => [...new Map(c.picks.filter((p) => p.seats.length).map((p) => [p.night, p] as const)).values()]
/** 手上可能拿着别的牌、挂着自己标记的角色 */
export const SECRET_ROLES = ['双生花', '玩偶'] // i18n-ignore

export const ROLE_FEATS: Record<string, RoleFeat> = {
  // 我开局的角色换了牌
  舞蛇人: { myGain: (_c, _card, team) => team === DEMON && 'charmedDemon' },
  红唇女郎: { myGain: (_c, _card, team) => team === DEMON && 'scarletHeir' },
  哲学家: { myGain: () => 'philosopherGained' },
  落难少女: { myGain: (_c, _card, team) => team === TOWNSFOLK && 'damselSaved' },

  // 别人换了角色、阵营
  工程师: { otherGain: (_c, g) => g.team === DEMON && g.prevTeam === DEMON && !!g.card && g.card !== g.prevCard && 'engineerDemon' },
  巡山人: { otherGain: (c, g) => isRoleName(c.startCard(g.who), '落难少女') && 'huntsmanSave' },
  // 夜里别人换了角色，麻脸巫婆还活着；她在手机上选过人的局，只算她这一晚选的那个人或那个角色（别的是工程师、理发师这类换的）
  麻脸巫婆: { otherGain: (c, g) => !c.isDay && !c.dead.has(c.me) && (!c.picks.length || c.picks.some((p) => p.night === c.night && (p.seats.includes(g.who) || p.roles.includes(g.card)))) && 'hagChanges' },
  灵言师: { turnEvil: () => 'mezTurn' },

  // 提名
  报丧女妖: { nominate: (c, by) => by === c.me && c.isDay && c.myNomsToday >= 2 && !!c.myDeath && !c.myDeath.isDay && 'bansheeNoms' },

  // 处决
  维齐尔: { death: (_c, _who, hit) => short(hit) && 'vizierExec' },
  法官: {
    death: (_c, _who, hit) => short(hit) && 'judgeCall',
    block: (_c, n) => n < STORYTELLER_SEAT && 'judgeCall',
  },
  // 投票的除了我都是死人
  巫毒师: { death: (c, _who, hit) => !!hit && hit.voters.some((v) => v !== c.me) && hit.voters.every((v) => v === c.me || hit.dead.includes(v)) && 'voudonExec' },
  吟游诗人: { death: (c, who, hit) => !!hit && c.isMinion(who) && !c.dead.has(c.me) && 'minstrelHit' },
  屠夫: { death: (c, _who, hit) => !!hit && c.execsToday >= 2 && 'doubleExec' },
  // 第一天我提名的人被处决了，接下来那一晚没人死（天亮后才点死的也算那一晚）
  公主: { end: (c) => c.execs.some((x) => x.day === 1 && x.by === c.me && x.who !== c.me && c.day > x.day && c.peaceful(x.night + 1)) && 'princessSave' },

  // 白天死人
  送葬者: { death: (c, who, hit) => !!hit && who !== c.me && c.isDemon(who) && !c.dead.has(c.me) && 'undertakerDemon' },
  男爵: { death: (c, who, hit) => !!hit && who !== c.me && c.teamOf(who) === 'outsider' && 'baronOutsider' },
  // 奥赫每次猜的角色都在场，那个人当晚死了（天亮后、第一次提名前才点死的也算），至少猜了两晚
  奥赫: {
    end: (c) => {
      const ps = c.picks.filter((p) => p.roles.length)
      return ps.length >= 2 && ps.every((p) => c.killedAt(p.night).some((w) => w !== c.me && p.roles.some((r) => roleKey(r) === roleKey(c.cardOf(w))))) && 'ojoHit'
    },
  },
  半兽人: { death: (c, who) => !c.isDay && who !== c.me && c.evilOf(who) === false && !c.dead.has(c.me) && 'lycanKill' },
  主教: { death: (c, who, hit) => !!hit && hit.by === STORYTELLER_SEAT && who !== c.me && 'bishopExec' },
  '诺-达鲺': { death: (c, who, hit) => !!hit && who !== c.me && marksFrom(c, '诺-达鲺').some((m) => m.who === who && /毒|poison/i.test(m.effect)) && 'nodashiiExec' }, // i18n-ignore
  // 举手的人不够半数，加上多给的票（官员）过了半数，被处决了
  官员: { death: (_c, _who, hit) => !!hit && hit.need > 0 && hit.voters.length < hit.need && hit.votes >= hit.need && 'bureaucratExec' },
  // 我活着，死了的人里至少有 2 个邪恶
  神谕者: { death: (c, who) => who !== c.me && !c.dead.has(c.me) && [...c.dead, who].filter((n) => c.evilOf(n) === true).length >= 2 && 'oracleDead' },
  造谣者: { death: (c) => !c.isDay && c.nightDeaths >= 2 && 'gossipDouble' },
  // 这一晚之前已经死了的不算；有的自制剧本有同名的镇民，也不算
  刺客: { death: (c, who) => !c.isDay && c.nightDeaths >= 2 && [undefined, MINION].includes(c.myTeam()) && (!c.dead.has(c.me) || !!c.nightDead.get(c.night)?.includes(c.me) || who === c.me) && 'assassinDouble' },
  赏金猎人: { death: (c, who, hit) => !!hit && who !== c.me && c.teamOf(who) === 'townsfolk' && c.evilOf(who) === true && 'bountyEvil' },
  投毒者: { death: (c, who, hit) => !!hit && who !== c.me && c.evilOf(who) === false && marksFrom(c, '投毒者').some((m) => m.who === who) && 'poisonerExec' },
  // 占卜师的标记只有红鲱鱼（多半开局就放好）
  占卜师: {
    death: (c, who, hit) => !!hit && who !== c.me && marksFrom(c, '占卜师').some((m) => m.who === who) && 'redHerringExec',
    pick: (c, { seats }) => [
      seats.some((n) => c.isDemon(n)) && seats.some((n) => !c.isDemon(n) && marksFrom(c, '占卜师').some((m) => m.who === n)) && 'ftDemonHerring',
      c.night === 1 && seats.some((n) => c.isDemon(n)) && 'ftFirstDemon',
    ],
  },
  恐惧之灵: { death: (c, who, hit) => !!hit && who !== c.me && marksFrom(c, '恐惧之灵').at(-1)?.who === who && 'fearExec' },
  镜像双子: { death: (c, who, hit) => !!hit && who !== c.me && c.evilOf(who) === false && marksFrom(c, '镜像双子').some((m) => m.who === who) && 'twinExec' },
  猎手: { death: (c, who, hit) => c.isDay && !hit && who !== c.me && c.isDemon(who) && 'slayerShot' },
  贞洁者: { death: (c, who) => c.isDay && !!c.pending && c.pending.nominee === c.me && c.pending.by !== c.me && who === c.pending.by && 'virginKill' },
  女巫: { death: (c, who) => c.isDay && !!c.pending && who !== c.me && who === c.pending.by && 'witchCurse' },
  魔像: { death: (c, who) => c.isDay && !!c.pending && who !== c.me && c.pending.by === c.me && who === c.pending.nominee && 'golemKill' },
  侏儒: { death: (c, who) => c.isDay && !!c.pending && who !== c.me && who === c.pending.by && !c.dead.has(c.me) && 'gnomeKill' },
  // 刚投完票，投票的人死了
  枪手: { death: (c, who, hit) => c.isDay && !hit && who !== c.me && !c.pending && !!c.today.at(-1)?.voters.includes(who) && 'gunKill' },
  精神病患者: { death: (c, who, hit) => dayKill(c, who, hit) && 'psychoKill' },
  洗脑师: { death: (c, who, hit) => dayKill(c, who, hit) && pickedLastNight(c, who) && 'cerenovusExec' },
  鹰身女妖: { death: (c, who, hit) => dayKill(c, who, hit) && pickedLastNight(c, who) && 'harpyExec' },
  黑帮: { death: (c, who, hit) => dayKill(c, who, hit) && c.aliveNeighbors().includes(who) && 'gangsterKill' },
  暴乱: { death: (c) => c.isDay && c.dayDeaths >= 3 && 'riotBurst' },
  // 我白天死了，不是投票处决的，也不是自己提名当场死的
  畸形秀演员: { death: (c, who, hit) => c.isDay && !hit && who === c.me && !(c.pending && c.pending.by === c.me) && 'mutantExecuted' },
  修补匠: { death: (c, who, hit) => c.isDay && !hit && who === c.me && !c.pending && 'tinkerDeath' },
  // 我白天死了，不是处决，今天也没人提名我
  替罪羊: { death: (c, who, hit) => c.isDay && !hit && who === c.me && !c.pending && c.today.every((x) => x.nominee !== c.me) && 'scapegoatExec' },

  // 夜里死人
  教父: { death: (c) => !c.isDay && c.outsiderDiedLastDay && c.nightDeaths >= 2 && 'godfatherKill' },
  唱诗男孩: { death: (c, who) => !c.isDay && who !== c.me && isRoleName(c.cardOf(who), '国王') && 'choirKing' },
  珀: { death: (c) => nightBurst(c) && 'poBurst' },
  哈迪寂亚: { death: (c) => nightBurst(c) && 'hadikhiaBurst' },
  牙噶巴卜: { death: (c) => nightBurst(c) && 'yaggaBurst' },
  亡骨魔: { death: (c, who) => !c.isDay && c.isMinion(who) && 'vigorMinion' },

  // 复活
  教授: { revive: () => 'professorRevive' },
  沙巴洛斯: { revive: () => 'shabalothRevive' },

  // 一天结束：票数过半、得票最多的只有一个，却没人被处决
  无神论者: { block: (_c, n) => n === STORYTELLER_SEAT && 'atheistExec' },
  和平主义者: { block: (c, n) => n < STORYTELLER_SEAT && c.evilOf(n) === false && 'pacifistSave' },
  魔鬼代言人: { block: (_c, n) => n < STORYTELLER_SEAT && 'advocateSave' },
  痢蛭: { block: (c, n) => n === c.me && 'lleechSurvive' },
  弄臣: { block: (c, n) => n === c.me && 'foolSurvive' },
  僵怖: { block: (c, n) => n === c.me && 'zombuulSurvive' },
  水手: { block: (c, n) => n === c.me && 'sailorSurvive' },

  // 整局结束：我死后发生的事
  理发师: { end: (c) => swappedAfterMe(c) >= 2 && 'barberSwap' },
  帽匠: { end: (c) => swappedAfterMe(c) >= 1 && 'hatterSwap' },
  祖母: { end: (c) => diedWithOther(c) && 'grandmaPair' },
  交际花: { end: (c) => diedWithOther(c) && 'harlotPair' },
  // 我死后接下来那一晚有善良玩家死了
  月之子: { end: (c) => !!c.myDeath && (c.nightDead.get(c.myDeath.night + 1) ?? []).some((n) => n !== c.me && c.evilOf(n) === false) && 'moonchildCurse' },
  小恶魔: { end: (c) => passedOn(c, '小恶魔').length > 0 && 'starPass' },
  方古: { end: (c) => passedOn(c, '方古').some((g) => c.startTeam(g.who) === OUTSIDER) && 'fangJump' },
  农夫: { end: (c) => passedOn(c, '农夫').length > 0 && 'farmerPass' },
  召唤师: { end: (c) => c.othersBecameDemon && 'summoned' },
  共情者: { end: (c) => c.seats >= 3 && [((c.me + c.seats - 2) % c.seats) + 1, (c.me % c.seats) + 1].every((n) => { const t = c.startTeam(n); return t === MINION || t === DEMON }) && 'empathFlanked' },
  乞丐: { end: (c) => c.perf.votes > 0 && 'beggarVote' },
  // 白天结束游戏，那天没有处决，恶魔都活着（戏法师公开猜中了，善良直接获胜；输赢在 achievements.ts 里看）
  戏法师: { end: (c) => c.isDay && c.day > 0 && !c.dead.has(c.me) && !c.execs.some((x) => x.day === c.day) && ![...c.dead].some((n) => c.isDemon(n)) && 'alsaahirCall' },
  // 守护的正好是恶魔那晚在手机上选的人，他没死（2026-12-13 用户定的，代替以前的“守护那晚是平安夜”：珀憋刀那晚也算了）
  僧侣: { end: (c) => marksFrom(c, '僧侣').some((m) => !m.isDay && m.night >= 2 && m.who !== c.me && c.demonPicked(m.night).includes(m.who) && !c.killedAt(m.night).includes(m.who)) && 'monkBlock' },
  旅店老板: { end: (c) => savedNight(c, '旅店老板', (m) => !drunkText(m.effect)) && 'innkeeperSave' },
  驱魔人: { end: (c) => savedNight(c, '驱魔人', (m) => c.isDemon(m.who)) && 'exorcistSave' },
  // 跟着主人（管家最后放的“主人”标记）一起举手至少 3 次
  管家: {
    end: (c) => {
      const masters = marksFrom(c, '管家').filter((m) => m.who !== c.me)
      const master = (k: number) => masters.filter((m) => m.noms <= k).at(-1)?.who
      return c.noms.filter((x, k) => { const m = master(k); return m !== undefined && x.voters.includes(c.me) && x.voters.includes(m) }).length >= 3 && 'butlerFollow'
    },
  },

  // 放了标记
  侍臣: { mark: (c, m) => isRoleName(m.from, '侍臣') && m.who !== c.me && (c.isMinion(m.who) || c.isDemon(m.who)) && 'courtierEvil' },
  食人族: { mark: (c, m) => isRoleName(m.from, '食人族') && m.who === c.me && /毒|poison/i.test(m.effect) && 'cannibalPoisoned' }, // i18n-ignore
  村夫: { mark: (c, m) => isRoleName(m.from, '村夫') && m.who === c.me && drunkText(m.effect) && 'idiotDrunk' },

  传教士: { mark: (c, m) => isRoleName(m.from, '传教士') && c.isMinion(m.who) && 'preacherMinion' },
  // 我死了以后，心上人的醉酒放到了别人身上
  心上人: { mark: (c, m) => isRoleName(m.from, '心上人') && !!c.myDeath && m.who !== c.me && drunkText(m.effect) && 'sweetheartDrunk' },
  集骨者: { mark: (c, m) => isRoleName(m.from, '集骨者') && m.who !== c.me && c.dead.has(m.who) && 'boneCollect' },

  // 守夜人用过能力后自己身上放“失去能力”，看不出亮给了谁，只认用了能力
  守夜人: { mark: (c, m) => isRoleName(m.from, '守夜人') && m.who === c.me && 'nightwatchUsed' },
  小精灵: { mark: (c, m) => isRoleName(m.from, '小精灵') && m.who === c.me && /能力|ability/i.test(m.effect) && 'pixieGain' }, // i18n-ignore
  // 我死了以后放了瘟疫医生的标记（说书人获得爪牙能力）
  瘟疫医生: { mark: (c, m) => isRoleName(m.from, '瘟疫医生') && !!c.myDeath && 'plagueSpread' },

  巫师: { mark: (_c, m) => isRoleName(m.from, '巫师') && 'wizardWish' },
  咖啡师: { mark: (_c, m) => isRoleName(m.from, '咖啡师') && /两次|twice/i.test(m.effect) && 'baristaTwice' }, // i18n-ignore

  // 整局没被放上自己的醉酒（至少过了一个白天）
  街头风琴手: { end: (c) => c.day >= 1 && !marksFrom(c, '街头风琴手').some((m) => m.who === c.me && drunkText(m.effect)) && 'grinderSober' },

  // 提名、投票
  // 举手的人够半数，因为有负票（窃贼）没过半
  窃贼: { vote: (_c, n) => n.need > 0 && n.voters.length >= n.need && n.votes < n.need && 'thiefSteal' },
  城镇公告员: { nominate: (c, by) => by !== c.me && !c.dead.has(c.me) && c.isMinion(by) && 'crierMinion' },
  卖花女孩: { vote: (c, n) => n.voters.some((v) => v !== c.me && c.isDemon(v)) && 'flowergirlDemon' },
  // 别人夜里换了角色
  笑匠: { otherGain: (c) => !c.isDay && 'cacklejackSwap' },
  // 连着 3 晚都不是平安夜
  普卡: { end: (c) => Array.from({ length: Math.max(0, c.night - 2) }, (_, i) => i + 1).some((n) => [n, n + 1, n + 2].every((k) => !c.peaceful(k))) && 'pukkaChain' },

  狂热者: { end: (c) => c.perf.votes >= 10 && 'zealotVotes' },
  // 活到了第 4 天（第 4 天开始时还活着）
  士兵: { end: (c) => c.day >= 4 && (!c.myDeath || (c.myDeath.isDay ? c.perf.deathDay ?? 0 : c.myDeath.night) >= (c.myDeath.isDay ? 4 : 5)) && 'soldierDay4' },
  // 一天里有人票数过半，投票的全是邪恶，他当天没被处决
  军团: { dayEnd: (c) => c.today.some((x) => x.need > 0 && x.votes >= x.need && x.voters.length > 0 && x.voters.every((v) => c.evilOf(v) === true) && !c.execs.some((e) => e.day === c.day && e.who === x.nominee)) && 'legionHold' },
  // 开局两边邻座都是爪牙，都被处决了（输赢在 achievements.ts 里看）
  堤丰之首: { end: (c) => c.seats >= 3 && [((c.me + c.seats - 2) % c.seats) + 1, (c.me % c.seats) + 1].every((n) => c.startTeam(n) === MINION && c.execs.some((x) => x.who === n)) && 'typhonSacrifice' },
  杂耍艺人: { end: (c) => marksFrom(c, '杂耍艺人').length >= 3 && 'jugglerThree' },
  // 同一晚（白天算前一晚）放了至少 3 个数学家的标记
  数学家: { end: (c) => { const per = new Map<number, number>(); for (const m of marksFrom(c, '数学家')) per.set(m.night, (per.get(m.night) ?? 0) + 1); return [...per.values()].some((k) => k >= 3) && 'mathChaos' } },
  // 我夜里死了，那晚我选的人（杂技演员的标记）身上有中毒或醉酒
  杂技演员: {
    end: (c) => {
      const d = c.myDeath
      if (!d || d.isDay) return false
      const chosen = new Set(marksFrom(c, '杂技演员').filter((m) => m.who !== c.me && m.night === d.night && !m.isDay).map((m) => m.who))
      return c.marks.some((m) => chosen.has(m.who) && m.night <= d.night && /毒|醉|poison|drunk/i.test(m.effect)) && 'acrobatFall' // i18n-ignore
    },
  },
  // ——— 奥德赛 ———
  // 夜里（或天亮后）别人换了角色，是帕克这一晚选的人、选的角色，或者放了帕克的“被变化”
  帕克: {
    only: /变成该角色/, // i18n-ignore
    end: (c) => c.gains.some((g) => marksFrom(c, '帕克').some((m) => m.who === g.who && m.night === g.night && /变|是/.test(m.effect)) // i18n-ignore
      || c.picks.some((p) => p.night === g.night && (p.seats.includes(g.who) || p.roles.includes(g.card)))) && 'puckSwap',
  },
  猫猫探险队: { only: /探险/, end: (c) => new Set(marksFrom(c, '猫猫探险队').map((m) => m.who)).size >= 3 && 'catTrips' }, // i18n-ignore
  // 昨晚或今天放了“提问”的人白天死了，不是投票处决的
  斯芬克斯: { only: /是非问题/, death: (c, who, hit) => dayKill(c, who, hit) && marksFrom(c, '斯芬克斯').some((m) => m.who === who && m.night === c.night) && 'sphinxExec' }, // i18n-ignore
  // 当天第一个或最后一个提名是我提的，提的是邪恶玩家，他当晚死了
  忍者: {
    only: /发起提名/, // i18n-ignore
    end: (c) => c.noms.some((x) => {
      const day = c.noms.filter((y) => y.night === x.night)
      return x.by === c.me && x.nominee !== c.me && (day[0] === x || day.at(-1) === x) && c.evilOf(x.nominee) === true && c.killedAt((x.night ?? 0) + 1).includes(x.nominee)
    }) && 'ninjaKill',
  },
  // 风车会换人，看最后放在谁身上
  堂吉诃德: { only: /当[做作]恶魔/, death: (c, who, hit) => !!hit && who !== c.me && marksFrom(c, '堂吉诃德').at(-1)?.who === who && 'windmillExec' }, // i18n-ignore
  // 我夜里死了：说书人放了女武神的“死亡”；没放的，看恶魔那晚在手机上选的不是我、死的却只有我
  女武神: {
    only: /死亡名单/, // i18n-ignore
    end: (c) => {
      const n = nightOfDeath(c), dead = c.killedAt(n), picked = c.demonPicked(n)
      return dead.includes(c.me) && (marksFrom(c, '女武神').some((m) => m.who === c.me && m.night === n) || (dead.length === 1 && picked.length > 0 && !picked.includes(c.me))) && 'valkyrieAlone'
    },
  },
  海猫王: { only: /寻宝/, end: (c) => !!c.myDeath && new Set(marksFrom(c, '海猫王').filter((m) => m.who !== c.me).map((m) => m.who)).size >= 3 && 'pirateShare' }, // i18n-ignore
  // 拥立在白天；夜里变成恶魔的（方古跳过来）不算，除非放了“罢黜”
  地狱弃子: { only: /拥立/, myGain: (c, _card, team) => team === DEMON && (c.isDay || marksFrom(c, '地狱弃子').length > 0) && 'outcastCrown' }, // i18n-ignore
  亚瑟: { only: /交换角色/, myGain: (_c, _card, team) => team === MINION && 'arthurCastle' }, // i18n-ignore
  // 爪牙白天当场死了，不是投票处决的：我提名的，或者放了牛仔的标记（当场死了没投票，提名不一定进记录）
  牛仔: {
    only: /被对方提名/, // i18n-ignore
    death: (c, who, hit) => c.isDay && !hit && who !== c.me && c.isMinion(who)
      && (c.pending ? c.pending.by === c.me && c.pending.nominee === who : marksFrom(c, '牛仔').some((m) => m.who === who)) && 'cowboyDuel', // i18n-ignore
  },
  // 我选的人正好是恶魔那晚选的，他没死（普卡的毒第二晚才死，再看一晚）；恶魔没用手机选的，看那晚死的是不是邪恶玩家
  浪人: {
    only: /代替他/, // i18n-ignore
    end: (c) => {
      const slow = Array.from({ length: c.seats }, (_, i) => i + 1).some((n) => c.isDemon(n) && isRoleName(c.cardOf(n), '普卡'))
      return targetsOf(c, '浪人').some(({ who, night }) => {
        const picked = c.demonPicked(night), dead = c.killedAt(night)
        if (night < 2 || dead.includes(who) || (slow && c.killedAt(night + 1).includes(who))) return false
        return picked.length ? picked.includes(who) : dead.some((n) => c.evilOf(n) === true)
      }) && 'roninParry'
    },
  },
  // 提名过我的人当晚死了，那晚我选了他或者放了夜叉的标记
  夜叉: { only: /提名了你/, end: (c) => { const mine = targetsOf(c, '夜叉'); return nominatorsKilled(c).some((k) => mine.some((x) => x.who === k.who && x.night === k.night)) && 'yashaRevenge' } }, // i18n-ignore

  王牌: {
    only: /花色/, // i18n-ignore
    end: (c) => { const met = new Set(lastPicks(c).flatMap((p) => p.seats).map((n) => c.teamOf(n))); return ['townsfolk', 'outsider', 'minion', 'demon'].every((k) => met.has(k)) && 'aceFour' },
  },
  // 挡下攻击后自己身上放“失去能力”
  死眠少女: { only: /首次被恶魔攻击/, death: (c, who, hit) => !!hit && c.isDemon(who) && hit.voters.includes(c.me) && marksFrom(c, '死眠少女').some((m) => m.who === c.me) && 'sleeperWake' }, // i18n-ignore
  // 放了半人马的“死亡”；没放的，看前一晚选的是不是同一类型、恶魔那晚选的不是他
  半人马: {
    only: /上个夜晚选择/, // i18n-ignore
    end: (c) => {
      const all = targetsOf(c, '半人马')
      return hitTarget(c, '半人马', (who, night) => c.evilOf(who) === true && c.killedAt(night).includes(who)
        && (marksFrom(c, '半人马').some((m) => m.who === who && m.night === night && deadText(m.effect))
          || (!c.demonPicked(night).includes(who) && all.some((x) => x.night === night - 1 && x.who !== who && c.teamOf(x.who) === c.teamOf(who))))) && 'centaurKill'
    },
  },
  捕虫少年: { only: /是否为恶魔/, nominate: (c, by, nominee) => by === c.me && nominee !== c.me && c.isDemon(nominee) && 'bugDemon' }, // i18n-ignore
  灵媒: { only: /灵媒在场/, end: (c) => c.execs.filter((x) => x.by === c.me && x.who !== c.me && c.teamOf(x.who) === 'townsfolk').length >= 2 && 'mediumTwo' }, // i18n-ignore
  // 我提名的人当晚死了，同一晚我选的邪恶玩家也死了
  猎人: {
    only: /当晚死亡/, // i18n-ignore
    end: (c) => hitTarget(c, '猎人', (who, night) => c.evilOf(who) === true && c.killedAt(night).includes(who)
      && c.noms.some((x) => x.by === c.me && x.nominee !== c.me && x.nominee !== who && (x.night ?? 0) + 1 === night && c.killedAt(night).includes(x.nominee))) && 'trapEvil',
  },
  猎魔人: { only: /交换角色和阵营/, myGain: (c, _card, team) => !c.isDay && team === DEMON && 'witcherDemon' }, // i18n-ignore
  维京人: { only: /死后首次投票/, death: (c, who) => c.evilOf(who) === true && firstDeadVote(c, who) && 'vikingVote' }, // i18n-ignore
  木乃伊: { only: /复活/, end: (c) => !!c.perf.revived && 'mummyBack' }, // i18n-ignore
  近卫: {
    only: /当晚不会死亡/, // i18n-ignore
    end: (c) => someNight(c, (n) => c.demonPicked(n).some((w) => w !== c.me && !c.killedAt(n).includes(w) && targetsOf(c, '近卫').some((x) => x.who === w && x.night === n))) && 'vanguardSave',
  },
  月光骑士: { only: /如果他是爪牙，他死亡/, end: (c) => hitTarget(c, '月光骑士', (who, night) => c.isMinion(who) && c.killedAt(night).includes(who)) && 'lunarMinion' }, // i18n-ignore
  邪术师: {
    only: /如果恶魔杀死了你/, // i18n-ignore
    end: (c) => { const n = diedAtNight(c); return n > 0 && hitTarget(c, '邪术师', (who, night) => night > n && (c.isMinion(who) || c.isDemon(who)) && c.killedAt(night).includes(who)) && 'warlockRevenge' },
  },
  武僧: {
    only: /替代你被攻击/, // i18n-ignore
    end: (c) => someNight(c, (n) => c.demonPicked(n).includes(c.me) && (!c.myDeath || nightOfDeath(c) > n) && c.killedAt(n).some((w) => c.evilOf(w) === true)) && 'marMonkSwap',
  },
  养蜂人: { only: /因你中毒/, pick: (c, { seats }) => seats.includes(marksFrom(c, '养蜂人').filter((m) => poisonText(m.effect)).at(-1)?.who ?? 0) && 'beeCure' }, // i18n-ignore
  狼孩: { only: /其他狼孩/, myGain: (_c, _card, team) => team === MINION && 'wolfTurn' }, // i18n-ignore
  乌贼娘: { only: /所有镇民会?醉酒/, mark: (_c, m) => isRoleName(m.from, '乌贼娘') && (drunkText(m.effect) || /失去能力|no ability/i.test(m.effect)) && 'squidInk' }, // i18n-ignore
  // 换阵营看“善良”“邪恶”标记，或者几个晚上放过“变脸”
  双面人: { only: /对立的阵营/, end: (c) => (c.turns >= 2 || new Set(marksFrom(c, '双面人').filter((m) => m.who === c.me && /变脸/.test(m.effect)).map((m) => m.night)).size >= 2) && 'twoFaceTwice' }, // i18n-ignore
  猫猫合唱团: { only: /合唱/, mark: (_c, m) => isRoleName(m.from, '猫猫合唱团') && /嗨|合唱成功|high/i.test(m.effect) && 'choirHigh' }, // i18n-ignore
  // 提名他的人当场死了，提名不一定进记录，只看这天有邪恶玩家当场死了
  石像鬼: { only: /首次被其他玩家提名/, myGain: (c, _card, team) => (team === MINION || team === DEMON) && c.struck.some((x) => c.evilOf(x.who) === true && (x.night === c.night || x.night === c.night - 1)) && 'gargoyleSwap' }, // i18n-ignore
  化妆师: {
    only: /非镇民玩家提名/, // i18n-ignore
    mark: (_c, m) => isRoleName(m.from, '化妆师') && /换妆/.test(m.effect) && 'makeover', // i18n-ignore
    otherGain: (c, g) => !c.isDay && g.prevTeam === DEMON && !!g.card && g.card !== g.prevCard && c.noms.some((x) => x.nominee === c.me && (x.night ?? 0) + 1 === c.night) && 'makeover',
  },
  盗血者: {
    only: /唯一存活的邪恶玩家/, // i18n-ignore
    myGain: (_c, _card, team) => (team === MINION || team === DEMON) && 'bloodHeir',
    mark: (c, m) => isRoleName(m.from, '盗血者') && m.who === c.me && /^是/.test(m.effect.trim()) && 'bloodHeir', // i18n-ignore
  },
  // 白天死了、不是投票处决的，那天放过“被猜中”
  雪怪: { only: /猜测你是雪怪/, end: (c) => c.perf.death === 'day' && marksFrom(c, '雪怪').some((m) => /猜中/.test(m.effect) && m.night === c.myDeath?.night) && 'yetiStandIn' }, // i18n-ignore
  双生花: {
    only: /双生花/, // i18n-ignore
    secretEnd: (c) => {
      const twins = Array.from({ length: c.seats }, (_, i) => i + 1).filter((n) => isRoleName(c.roleOf(n), '双生花') || marksFrom(c, '双生花').some((m) => m.who === n))
      return twins.length >= 2 && !c.execs.some((x) => twins.includes(x.who)) && 'twinSafe'
    },
  },
  // 被多次选的是死，不算毒
  代号X: {
    only: /第X个夜晚/, // i18n-ignore
    end: (c) => (lastPicks(c).some((p) => new Set(p.seats.filter((n) => p.seats.indexOf(n) === p.seats.lastIndexOf(n))).size >= 3)
      || Array.from({ length: c.night }, (_, i) => i + 1).some((n) => new Set(marksFrom(c, '代号X').filter((m) => m.night === n && poisonText(m.effect)).map((m) => m.who)).size >= 3)) && 'codeThree',
  },
  克隆: { only: /变成他的角色/, myGain: (c, card) => !c.isDay && c.killedAt(c.night).some((w) => w !== c.me && roleKey(c.cardOf(w)) === roleKey(card)) && 'cloneSwap' }, // i18n-ignore
  玩偶: { only: /玩偶/, secretEnd: (c) => { const n = diedAtNight(c); return n > 0 && marksFrom(c, '玩偶').some((m) => m.who !== c.me && m.night === n && /新|new/i.test(m.effect)) && 'dollPass' } }, // i18n-ignore
  麻风侏儒: { only: /变成(?:胜负条件反转的)?麻风侏儒/, otherGain: (_c, g) => isRoleName(g.card, '麻风侏儒') && 'leperSpread' }, // i18n-ignore
  黑骑士: { only: /猜中/, end: (c) => marksFrom(c, '黑骑士').some((m) => m.who !== c.me && deadText(m.effect) && c.killedAt(m.night).includes(m.who)) && 'darkKnightGuess' }, // i18n-ignore
  巫医: { only: /死亡延迟/, end: (c) => marksFrom(c, '巫医').some((m) => /延迟|delay/i.test(m.effect) && someNight(c, (n) => n > m.night && c.killedAt(n).includes(m.who))) && 'voodooDelay' }, // i18n-ignore
  逆蝶: { only: /距离为X/, end: (c) => markedOthers(c, '逆蝶', /毒|poison/i) >= 3 && 'crosswingThree' }, // i18n-ignore
  // 当晚死的人里，拿着我选的角色的、放了回响的“死亡”的
  回响: {
    only: /选择一个角色/, // i18n-ignore
    end: (c) => someNight(c, (n) => new Set(c.killedAt(n)).size >= 3 && new Set(c.killedAt(n).filter((w) => w !== c.me && (marksFrom(c, '回响').some((m) => m.who === w && m.night === n && deadText(m.effect))
      || c.picks.some((p) => p.night === n && p.roles.some((r) => roleKey(r) === roleKey(c.cardOf(w))))))).size >= 3) && 'echoTriple',
  },
  百臂巨人: { only: /你是百臂巨人/, death: (c, who, hit) => !!hit && c.evilOf(who) === false && marksFrom(c, '百臂巨人').length > 0 && firstDeadVote(c, who) && 'hekatonVote' }, // i18n-ignore
  // 用手机选了角色的，看换成了他选的角色的有几个；没用手机的，看那晚放没放萨满的标记
  萨满: {
    only: /四个不同类型的角色/, // i18n-ignore
    end: (c) => Array.from({ length: c.night }, (_, i) => i + 1).some((n) => {
      const names = c.picks.filter((p) => p.night === n).flatMap((p) => p.roles.map(roleKey))
      if (!names.length && !marksFrom(c, '萨满').some((m) => m.night === n)) return false
      return new Set(c.gains.filter((g) => g.night === n && (!names.length || names.includes(roleKey(g.card)))).map((g) => g.who)).size >= 2
    }) && 'shamanSwap',
  },
  达摩: { only: /回答了你的问题/, end: (c) => marksFrom(c, '达摩').some((m) => m.who !== c.me && deadText(m.effect) && c.dead.has(m.who)) && 'darumaReply' }, // i18n-ignore
  骚客: { only: /诗词/, end: (c) => marksFrom(c, '骚客').some((m) => /失去能力|no ability/i.test(m.effect) && [...c.struck, ...c.execs].some((x) => x.night === m.night)) && 'versifierExec' }, // i18n-ignore
  刻耳柏洛斯: { only: /再选一名玩家|再次行动/, death: (c) => nightBurst(c) && 'cerberusTriple' }, // i18n-ignore
  塞壬: {
    only: /直到你攻击了/, // i18n-ignore
    mark: (_c, m) => isRoleName(m.from, '塞壬') && /谢幕/.test(m.effect) && 'sirenEncore', // i18n-ignore
    pick: (c, { seats }) => seats.some((n) => n !== c.me && c.evilOf(n) === true) && 'sirenEncore',
  },
  大巫妖: { only: /死亡玩家/, end: (c) => new Set([...lastPicks(c).flatMap((p) => p.seats.filter((n) => deadBefore(c, n, p.night))), ...marksFrom(c, '大巫妖').filter((m) => /触发|生效/.test(m.effect)).map((m) => m.who)]).size >= 2 && 'lichTwo' }, // i18n-ignore
  骷髅王: { only: /上交投票标记/, end: (c) => new Set(marksFrom(c, '骷髅王').filter((m) => /投降|倒戈|上交/.test(m.effect) && c.teamOf(m.who) === 'townsfolk').map((m) => m.who)).size >= 2 && 'skullSurrender' }, // i18n-ignore
  龙卷: { only: /黄昏/, startEnd: (c) => { const i = c.past.findIndex((x) => x.team === MINION); return i >= 0 && c.past.slice(i + 1).some((x) => x.team === DEMON) && 'tornadoBack' } }, // i18n-ignore
  海德拉: {
    only: /变成海德拉/, // i18n-ignore
    end: (c) => c.execs.some((x) => x.who === c.me) && new Set([...c.gains.filter((g) => isRoleName(g.card, '海德拉')).map((g) => g.who),
      ...marksFrom(c, '海德拉').filter((m) => m.who !== c.me && /海德拉|hydra/i.test(m.effect)).map((m) => m.who)]).size >= 2 && 'hydraHeads', // i18n-ignore
  },
  恶堕: { only: /死亡的?外来者/, end: (c) => [...c.dead].filter((n) => n !== c.me && c.teamOf(n) === 'outsider').length >= 2 && 'fallenTwo' }, // i18n-ignore
  色孽: { only: /得知你是色孽/, end: (c) => markedOthers(c, '色孽', /魅惑/) >= 3 && 'slaaneshThree' }, // i18n-ignore
  // 说书人会给他换成那张恶魔牌，或者只在手机上选
  奇美拉: {
    only: /恶魔角色/, // i18n-ignore
    startEnd: (c) => new Set([...c.past.filter((x) => x.team === DEMON).map((x) => roleKey(x.card)), ...[...new Map(c.picks.filter((p) => p.roles.length).map((p) => [p.night, p.roles[0]] as const)).values()].map(roleKey)].filter((r) => r !== '奇美拉')).size >= 3 && 'chimeraThree', // i18n-ignore
  },
  米诺陶: {
    only: /均死于处决/, // i18n-ignore
    end: (c) => { const evils = Array.from({ length: c.seats }, (_, i) => i + 1).filter((n) => c.evilOf(n) === true); return evils.length >= 2 && evils.every((n) => c.execs.some((x) => x.who === n)) && 'minotaurWin' },
  },
  劣魔: {
    only: /变成劣魔/, // i18n-ignore
    otherGain: (_c, g) => isRoleName(g.card, '劣魔') && 'dretchKin',
    mark: (c, m) => isRoleName(m.from, '劣魔') && m.who !== c.me && /是劣魔|dretch/i.test(m.effect) && 'dretchKin', // i18n-ignore
  },

  // ——— 华灯初上、山雨欲来（秉笔只看怎么死的，在 achievements.ts 里） ———
  刀客: { only: /公开选择/, death: (c, who, hit) => dayKill(c, who, hit) && c.isMinion(who) && 'bladeMinion' }, // i18n-ignore
  // 放了“善良中毒”，或者夜里死了邻座的镇民（恶魔用手机选的，要是选的那个）
  混沌: {
    only: /邻近的镇民/, // i18n-ignore
    mark: (_c, m) => isRoleName(m.from, '混沌') && /毒|poison/i.test(m.effect) && 'chaosPoison', // i18n-ignore
    death: (c, who) => !c.isDay && who !== c.me && c.teamOf(who) === 'townsfolk' && c.aliveNeighbors().includes(who) && (!c.demonPicked(c.night).length || c.demonPicked(c.night).includes(who)) && 'chaosPoison',
  },
  // 我选的人（“不共戴天”）被处决了，我变成了邪恶；没放标记也没用手机选的，只看变成邪恶之前有没有别人被处决
  逆臣: {
    only: /先死于处决/, // i18n-ignore
    end: (c) => {
      const foes = targetsOf(c, '逆臣').map((x) => x.who)
      return c.perf.turned === 'evil' && c.execs.some((x) => x.who !== c.me && (!foes.length || foes.includes(x.who))) && 'sworn'
    },
  },
  饕餮: { only: /角色类型均不相同/, death: (c) => nightBurst(c) && 'taotieFeast' }, // i18n-ignore
  煞星: { only: /邻近的存活/, end: (c) => !!c.myDeath && c.killedAt(nightOfDeath(c)).some((n) => n !== c.me && c.myDeath!.near.includes(n)) && 'omenNeighbor' }, // i18n-ignore
  // 整局第一次提名
  提刑官: { only: /首次提名/, nominate: (c, by, nominee) => by === c.me && c.perf.nominations === 1 && nominee !== c.me && c.isDemon(nominee) && 'provostDemon' }, // i18n-ignore
  养蛊人: { only: /提名你的玩家/, end: (c) => nominatorsKilled(c).length > 0 && 'guKill' }, // i18n-ignore
  // 说书人给他换成恶魔的牌，或者只放“是恶魔”
  入殓师: {
    only: /提名/, // i18n-ignore
    myGain: (c, _card, team) => team === DEMON && !!c.perf.calledDemon && 'morticianDemon',
    end: (c) => !!c.perf.calledDemon && c.evilOf(c.me) === true && 'morticianDemon',
  },
  狐媚娘: { only: /死于处决/, turnEvil: (c) => c.perf.death === 'executed' && 'foxCharm' }, // i18n-ignore

  // ——— 其他官方角色 ———
  女裁缝: { pick: (c, { seats }) => seats.length === 2 && !seats.includes(c.me) && seats.every((n) => c.evilOf(n) === true) && 'seamstressPair' },
  赌徒: { pick: (c, { seats, roles }) => seats.length === 1 && roles.length === 1 && c.isDemon(seats[0]) && roleKey(roles[0]) === roleKey(c.cardOf(seats[0])) && 'gamblerDemon' },
  // 得知过的人：说书人放的标记，加上夜里发来的“3号”
  气球驾驶员: {
    end: (c) => {
      const met = new Set([...marksFrom(c, '气球驾驶员').map((m) => m.who), ...c.told.filter((x) => !x.isDay).flatMap((x) => x.seats)].map((n) => c.teamOf(n)))
      return ['townsfolk', 'outsider', 'minion', 'demon'].every((k) => met.has(k)) && 'balloonTour'
    },
  },
  女祭司: { end: (c) => (marksFrom(c, '女祭司').some((m) => c.isDemon(m.who)) || c.told.some((x) => !x.isDay && x.seats.length === 1 && c.isDemon(x.seats[0]))) && 'priestessDemon' },
  // 夜里发来的“善良”“邪恶占优”：两边都得知过
  将军: {
    end: (c) => {
      const said = c.told.filter((x) => !x.isDay && x.text.length <= 40).map((x) => [/善良|\bgood\b/i.test(x.text), /邪恶|\bevil\b/i.test(x.text)]) // i18n-ignore
      return said.some(([g, e]) => g && !e) && said.some(([g, e]) => e && !g) && 'generalSwing'
    },
  },
  // 用过能力后自己身上放“失去能力”
  渔夫: { mark: (c, m) => isRoleName(m.from, '渔夫') && m.who === c.me && 'fisherAdvice' },
  魔术师: { death: (c, who, hit) => !!hit && c.isDemon(who) && hit.voters.some((v) => v !== c.me && c.isMinion(v)) && 'magicianFooled' },
  // 至少 3 天，场上的爪牙一个都没被处决（输赢在 achievements.ts 里看）
  卡扎力: {
    end: (c) => {
      const mins = Array.from({ length: c.seats }, (_, i) => i + 1).filter((n) => n !== c.me && c.teamOf(n) === 'minion')
      return c.day >= 3 && mins.length > 0 && !c.execs.some((x) => mins.includes(x.who)) && 'kazaliSafe'
    },
  },

  // ——— 其他常见的非官方角色（悟道者拿着外来者的牌，在 playMetrics.ts 里认） ———
  郎中: { only: /词语/, pick: (c, { seats }) => seats.some((n) => n !== c.me && c.isDemon(n)) && 'herbDemon' }, // i18n-ignore
  // 换脸的那晚牌换成了那个角色，再挂上“是变脸师”
  变脸师: { only: /疯狂/, startEnd: (c) => faces(c) >= 2 && 'twoFaces' }, // i18n-ignore
  引路人: { only: /今晚是否有邪恶玩家/, end: (c) => c.picks.some((p) => p.night >= 2 && c.demonPicked(p.night).some((n) => p.seats.includes(n))) && 'guideSensed' }, // i18n-ignore
  // 毒到下个黄昏为止，处决的是昨晚毒到的人
  蛊雕: { only: /中毒/, death: (c, who, hit) => !!hit && who !== c.me && c.evilOf(who) === false && marksFrom(c, '蛊雕').some((m) => m.who === who && m.night === c.night && /毒|poison/i.test(m.effect)) && 'hekwingExec' }, // i18n-ignore
  // 当晚死的人正好拿着我选的角色，或者放了鸩的标记
  鸩: {
    only: /如果他在场/, // i18n-ignore
    end: (c) => (hitTarget(c, '鸩', (who, night) => c.killedAt(night).includes(who))
      || c.picks.some((p) => c.killedAt(p.night).some((w) => w !== c.me && p.roles.some((r) => roleKey(r) === roleKey(c.cardOf(w)))))) && 'zhenKill',
  },
  姑获鸟: { only: /爪牙/, mark: (_c, m) => isRoleName(m.from, '姑获鸟') && /(?:获得|拥有).*能力|ability/i.test(m.effect) && 'guhorniaSteal' }, // i18n-ignore
  // 恶魔那晚选的人正好拿着我选的角色（或者放了巡察的标记），他没死
  巡察: {
    only: /两个善良角色/, // i18n-ignore
    end: (c) => Array.from({ length: Math.max(0, c.night - 1) }, (_, i) => i + 2).some((n) => c.demonPicked(n).some((w) => !c.killedAt(n).includes(w)
      && (marksFrom(c, '巡察').some((m) => m.who === w && m.night === n && !m.isDay) || c.picks.some((p) => p.night === n && p.roles.some((r) => roleKey(r) === roleKey(c.cardOf(w))))))) && 'patrolSave',
  },
  道士: { only: /恶魔/, end: (c) => hitTarget(c, '道士', (who, night) => c.isDemon(who) && c.killedAt(night).includes(c.me)) && 'dawnsealDemon' }, // i18n-ignore
  赶尸人: { only: /邻近的两名镇民/, end: (c) => markedOthers(c, '赶尸人', /活尸|存活/) >= 2 && 'corpsePair' }, // i18n-ignore
  // 一个囚犯被处决了，当晚别的囚犯也死了
  典狱长: {
    only: /处决/, // i18n-ignore
    end: (c) => {
      const jail = targetsOf(c, '典狱长')
      return c.execs.some((x) => jail.some((j) => j.who === x.who && j.night === x.night) && jail.some((j) => j.night === x.night && j.who !== x.who && c.killedAt(x.night + 1).includes(j.who))) && 'wardenChain'
    },
  },
  暴君: { only: /至多两名玩家/, death: (c) => !c.isDay && c.nightDeaths >= 2 && 'tyrantDouble' }, // i18n-ignore
  // 恶魔成了观众：自己身上放了“死亡”，或者恶魔身上放了“观众”，当晚我死了
  歌伶: {
    only: /观众/, // i18n-ignore
    end: (c) => {
      const n = diedAtNight(c)
      return n > 0 && marksFrom(c, '歌伶').some((m) => (m.isDay ? m.night + 1 : m.night) === n && (m.who === c.me ? /死|dead|dies/i.test(m.effect) : c.isDemon(m.who) && /观众|audience/i.test(m.effect))) && 'divaDemon' // i18n-ignore
    },
  },
  // 我夜里死了：放了书童的“死亡”；没放的，看恶魔那晚选的是我选的人、不是我
  书童: {
    only: /首个夜晚/, // i18n-ignore
    end: (c) => {
      const n = diedAtNight(c), ward = targetsOf(c, '书童').map((x) => x.who), picked = c.demonPicked(n)
      return n >= 2 && (marksFrom(c, '书童').some((m) => m.who === c.me && m.night === n) || (!picked.includes(c.me) && picked.some((w) => ward.includes(w)))) && 'pageDeath'
    },
  },
  书生: { only: /猜测/, mark: (c, m) => isRoleName(m.from, '书生') && (/正确|死/.test(m.effect) || (/猜/.test(m.effect) && c.isDemon(m.who))) && 'pedantCaught' }, // i18n-ignore
  酿酒师: { only: /信息/, end: (c) => markedOthers(c, '酿酒师', /醺|醉/) >= 3 && 'brewerThree' }, // i18n-ignore
  画皮: { only: /重获能力/, mark: (_c, m) => isRoleName(m.from, '画皮') && /重获/.test(m.effect) && 'huskaRegain' }, // i18n-ignore
  // 夜里我换了牌，同一晚别人拿到了狸猫，或者放了“太子”
  狸猫: { only: /交换角色/, myGain: (c) => !c.isDay && (c.gains.some((g) => g.night === c.night && isRoleName(g.card, '狸猫')) || marksFrom(c, '狸猫').some((m) => m.night === c.night && m.who !== c.me)) && 'leopardSwap' }, // i18n-ignore
  巫女: { only: /邻座|邻近/, pick: (c, { seats }) => seats.length === 2 && !seats.includes(c.me) && seats.every((n) => c.evilOf(n) === true) && 'mikoPair' }, // i18n-ignore
  驿使: { only: /公开声明/, end: (c) => marksFrom(c, '驿使').filter((m) => /^(?:得知过)?是$|^在场|正确/.test(m.effect.trim())).length >= 3 && 'courierThree' }, // i18n-ignore
  熊孩子: { only: /错误信息/, end: (c) => markedOthers(c, '熊孩子', /捣蛋/) >= 3 && 'rascalThree' }, // i18n-ignore
  // 恶魔选的人身上有我放的“警惕”，那晚除了我没人死
  打更人: {
    only: /距离/, // i18n-ignore
    end: (c) => marksFrom(c, '打更人').some((m) => m.who !== c.me && !m.isDay && m.night >= 2 && c.demonPicked(m.night).includes(m.who) && c.killedAt(m.night).every((w) => w === c.me)) && 'watchGuess',
  },
  孟婆: { only: /失去能力|没有能力/, mark: (c, m) => isRoleName(m.from, '孟婆') && m.who !== c.me && /失去能力|没有能力/.test(m.effect) && 'mengpoSoup' }, // i18n-ignore
  // 夜里：恶魔选的是我护着的人，死的是我；白天：我没被处决却死了（替他死的）
  锦衣卫: {
    only: /代替他死亡/, // i18n-ignore
    end: (c) => {
      const n = diedAtNight(c)
      if (n) return hitTarget(c, '锦衣卫', (who, night) => night === n && !c.demonPicked(n).includes(c.me) && c.demonPicked(n).includes(who) && !c.killedAt(n).includes(who)) && 'brocadeGuard'
      return c.perf.death === 'day' && hitTarget(c, '锦衣卫', (who, night) => night === c.myDeath?.night && !c.dead.has(who)) && 'brocadeGuard'
    },
  },
  梼杌: { only: /改为一名存活/, mark: (c, m) => isRoleName(m.from, '梼杌') && m.who !== c.me && /失去能力/.test(m.effect) && 'taowuShield' }, // i18n-ignore
  和尚: { only: /邻近的存活玩家/, mark: (_c, m) => isRoleName(m.from, '和尚') && /生效|庇护|保护/.test(m.effect) && 'heshangBlock' }, // i18n-ignore
  大小姐: { only: /代替你死亡/, end: (c) => markedOthers(c, '大小姐', /替死|献身/) >= 2 && 'missTwo' }, // i18n-ignore
  殉情者: { only: /另一人/, end: (c) => c.dead.has(c.me) && targetsOf(c, '殉情者').some((x) => x.night === 1 && c.dead.has(x.who)) && 'loversDead' }, // i18n-ignore
  // 夜里死了，换成了爪牙的牌
  偃师: { only: /爪牙玩家交换角色/, myGain: (c, _card, team) => team === MINION && c.killedAt(c.night).includes(c.me) && 'yanshiSwap' }, // i18n-ignore
  游侠: { only: /如果他是爪牙，他死亡/, end: (c) => hitTarget(c, '游侠', (who, night) => c.isMinion(who) && c.killedAt(night).includes(who)) && 'rangerMinion' }, // i18n-ignore
  殉教少女: { only: /爪牙死于处决/, end: (c) => c.execs.some((x) => c.isMinion(x.who) && c.killedAt(x.night + 1).includes(c.me)) && 'martyrMaiden' }, // i18n-ignore
  晓: { only: /重获能力/, mark: (c, m) => isRoleName(m.from, '晓') && /重获/.test(m.effect) && c.isDemon(m.who) && 'dawnDemon' }, // i18n-ignore

  // 一个白天结束：被提名流放，这天还活着
  怪咖: { dayEnd: (c) => [...c.exiles, ...c.today].some((x) => x.nominee === c.me) && !c.dead.has(c.me) && 'deviantSafe' },
}

/** 这张牌（中文名或英文名）在表里的那一行 */
export const featsOf = (card: string): RoleFeat | undefined => {
  const k = roleKey(card)
  return Object.hasOwn(ROLE_FEATS, k) ? ROLE_FEATS[k] : undefined
}
/** 同上，能力对不上的（别人的同名角色）当作没有 */
export function featsFor(card: string, ability: string | undefined): RoleFeat | undefined {
  const f = featsOf(card)
  return f && fits(f.only, ability) ? f : undefined
}
/** 要看能力才知道是不是这个角色：复盘里要留着能力，以后重算才对 */
export const needsAbility = (card: string): boolean => !!featsOf(card)?.only || F4_MORE.includes(card)
