// AI 说书（没有人类说书人的模式）的数据。整局在服务器上跑，所以都是能直接存成 JSON 的纯数据；
// 这个文件夹里的代码不引用界面、不引用 i18n/index，中转也能用。
// 分工：代码管座位、死活、标记、票数、谁先谁后；能力怎么结算由 AI 判定，代码核对过再执行
import type { Deed } from './deeds'
import type { Character } from '../game/types'
import type { Side } from '../game/side'
import type { ChooseSettings } from '../net/choose'
import type { GroupInfo } from '../net/protocol'
export type { Side } from '../game/side'

export interface Script {
  name: string
  characters: Character[]
  /** 这一局不用的角色：AI 说书做不到的（unable.ts）。只在存战绩时用，好认出是哪份剧本 */
  banned?: Character[]
  /** 中途加入的人能拿到的旅行者：剧本自己写的，没写就是官方的。手机上走不了的不在里面 */
  travelers?: Character[]
  /** 相克、传奇角色、剧本自己的规则。night 是夜里也有事的（暴风捕手），首夜和其他夜晚的顺序 */
  rules: { name: string; text: string; night?: [number, number]; /** 传奇、奇遇角色：默认在场，开局当众公布 */ fabled?: true }[]
  /** “所有爪牙”“恶魔”在首夜顺序里的位置 */
  infoOrder: [number, number]
  /** 每个角色的标记写什么：玩家在笔记里用 */
  reminders?: Record<string, string[]>
}

/** 问玩家的一件事。选人、选角色和“让他选”是同一套设置，玩家页能直接用；withNote 是写一段话，options 是几个选项里挑一个 */
export type Ask = ChooseSettings & { line?: string; options?: string[] }
/** 玩家的回答，座位从 0 开始 */
export interface Reply { seats: number[]; roles: string[]; text: string; option: string; skipped: boolean }
export const noReply: Reply = { seats: [], roles: [], text: '', option: '', skipped: false }

/** 夜里轮到他时：不叫；直接交给 AI（得知信息、要看条件的）；先问他 */
export type NightDo = 'no' | 'judge' | Ask
/** 今晚安排好要叫的一个 */
export interface Planned { seat: number; role: string; order: number; do: 'judge' | Ask }
/** AI 写的安排里的一行：叫不叫、怎么问、为什么 */
export interface Wake { seat: number; role: string; do: NightDo; why: string }
export const TRIGGERS = ['info', 'nominate', 'vote', 'execute', 'dusk', 'dawn', 'win'] as const
/** 除了自己的夜晚行动，什么时候还要想到这个角色：爪牙恶魔互认、有人提名、算票、处决、白天结束、天亮、判胜负 */
export type Trigger = (typeof TRIGGERS)[number]

/** 开局前读剧本定下的处理方式，所有人都能看，全局照这个来 */
export interface RolePlan {
  role: string
  first: NightDo
  other: NightDo
  /** 死了以后还叫不叫：不叫、只有死的当晚、一直叫 */
  dead: 'no' | 'tonight' | 'only' | 'always'
  /** 白天能不能用：公开发动、私下问说书人 */
  day: 'no' | 'public' | 'private'
  /** 白天发动时要填什么：猎手选一名玩家，造谣者写造谣的内容。博学者这类不用填的没有 */
  dayAsk?: Ask
  on: Trigger[]
  /** 怎么处理 */
  note: string
  /** 能力写得不清楚，按 note 定的来 */
  unclear: boolean
  /** 这一局做不到的（要听玩家说了什么、要看现场），unable.ts 的能力文字判断看不出来、AI 读剧本才发现的也写在这里。这一局不用它 */
  cannot: boolean
}

/**
 * 标记的种类，代码要认的只有这些：impair 醉酒或中毒，protect 不会死，doomed 该死但还没死（死亡延迟），
 * keeps 死了也有能力，used 每局一次的用掉了，demon 拿着这个标记的算恶魔（小怪宝），
 * rights 提名、投票的次数和别人不一样，死了也算（报丧女妖），note 其他
 */
export const MARK_KINDS = ['impair', 'protect', 'doomed', 'keeps', 'used', 'demon', 'rights', 'note'] as const
export type MarkKind = (typeof MARK_KINDS)[number]
export interface Mark {
  text: string
  kind: MarkKind
  /** 谁的能力放的，-1 是说书人 */
  by: number
  role: string
  /** 到什么时候为止：天亮、黄昏、一直 */
  until: 'dawn' | 'dusk' | 'end'
  /** 放标记的人死了、醉了、换了角色，还算不算 */
  keep: boolean
  /** 只有 rights 有：每天能提名几次，每次提名能投几票。没写的照平时 */
  noms?: number
  votes?: number
}

export interface Seat {
  /** 他以为自己是什么 */
  card: string
  /** 真实角色 */
  role: string
  side: Side
  alive: boolean
  /** 大家看到他是死是活。夜里死的天亮才公布，僵怖这类假死的一直不一样 */
  seen: boolean
  /** 死人票还在不在 */
  ghost: boolean
  marks: Mark[]
  /** 哲学家这类另外得到的角色能力。魔典、记录里换成那张牌、挂“是哲学家”，见 table.ts 的 shownAs */
  gains: string[]
  /** 得到的能力什么时候收回，本人知不知道。没写的一直有、本人知道 */
  gained?: Record<string, { until?: 'dawn' | 'dusk'; unsaid?: true }>
  /** 能力文字被改掉了（孟婆） */
  ability?: string
  /** 他打算对外自称什么（邪恶方填的，好人也能填，免得看出谁是邪恶）。筑梦师、送葬者这类信息照它来，假身份才说得圆 */
  claim?: string
  /** 中途加入的旅行者：角色公开，用流放离场，不算进“只剩两人” */
  traveler?: true
  /** 以为自己是别的角色的（疯子、解离患者），夜里按哪张牌叫：手里那张、真实的、两个都叫 */
  wake?: 'card' | 'role' | 'both'
}

/** AI 判定后要做的事。座位从 0 开始（AI 那边从 1 开始，readOps 换过来） */
export type Op =
  /** 这次提名不投票（暴乱：被提名的人立刻死亡） */
  | { do: 'noVote' }
  | { do: 'die'; seat: number }
  | { do: 'revive'; seat: number }
  /** 处决：算今天的处决，提名结束。dies 是 false 的被处决了但没死 */
  | { do: 'execute'; seat: number; dies: boolean }
  | { do: 'mark'; seat: number; mark: Mark }
  | { do: 'unmark'; seat: number; text: string }
  /** 换角色；tell 是他自己知不知道 */
  | { do: 'role'; seat: number; role: string; side?: Side; tell: boolean }
  | { do: 'side'; seat: number; side: Side; tell: boolean }
  /** 得到、失去一个角色的能力。tell 由 AI 定，false 是不告诉本人；以前存的没有这一项，都告诉过。until 到时候程序收回，不写是一直 */
  | { do: 'gain'; seat: number; role: string; tell?: boolean; until?: 'dawn' | 'dusk' }
  | { do: 'lose'; seat: number; role: string; tell: boolean }
  /** 能力文字改成这样 */
  | { do: 'ability'; seat: number; text: string }
  /** 让大家以为他死了（活着） */
  | { do: 'seem'; seat: number; alive: boolean }
  /** 私下告诉一个人。info 是能力得来的信息，要写是真是假 */
  | { do: 'tell'; seat: number; text: string; info: boolean; fake: boolean; /** text 是程序写的整本魔典（间谍） */ grimoire?: true }
  | { do: 'ask'; seat: number; ask: Ask; open: boolean; ballot?: true; /** 限时几秒，到时候没选的不算（炸弹人） */ secs?: number }
  /** 当众宣布。夜里的天亮再说；now 是能力写明大家当晚就得知的（恐惧之灵、哈迪寂亚），马上公布 */
  | { do: 'say'; text: string; now?: true }
  /** 算票时把票数改成这个 */
  | { do: 'votes'; count: number }
  /** 拉群：现在只由玩家自己拉，以前的局的记录里有 */
  | { do: 'group'; seats: number[]; name: string }
  /** 今天的提名到此为止 */
  | { do: 'endNoms' }
  | { do: 'win'; side: Side; seats?: number[] }

/** 要 AI 判定的事 */
export type Event =
  /** 连着几个只得知信息的，一次判完（少等几次） */
  | { k: 'learn'; items: { seat: number; role: string }[] }
  /** 配板、开局安排：只用来在记录里写理由，不判定 */
  /** 开局配板。drawn 程序随机抽来当起点的角色，bag 最后放进去的（含没有人拿着的）；以前的局没有 */
  | { k: 'setup'; drawn?: string[]; bag?: string[] }
  /** 入夜后先想好今晚叫谁、怎么问 */
  | { k: 'night' }
  /** 夜里轮到一个角色。seat 是 -1 的没有人拿着：小怪宝，不在场也有事的角色（重力），夜里有事的特殊规则 */
  | { k: 'wake'; seat: number; role: string; reply?: Reply }
  /** 首夜的爪牙、恶魔互认 */
  | { k: 'info'; draft: { seat: number; text: string }[] }
  /** 追问的回答都到了 */
  | { k: 'answers'; about: Event; items: { seat: number; line: string; reply: Reply; ballot?: true; timed?: true }[] }
  /** 有人公开发动能力（也可能是假装的）、私下来问 */
  | { k: 'act'; seat: number; role: string; reply: Reply }
  | { k: 'consult'; seat: number; role: string; reply: Reply }
  | { k: 'nominate'; from: number; to: number }
  | { k: 'vote'; from: number; to: number; voters: number[]; count: number; need: number }
  /** 小提琴手在等恶魔选人。流程由程序走，不交给 AI */
  | { k: 'fiddler' }
  | { k: 'execute'; seat: number; by: number }
  | { k: 'dusk'; executed: number | null; lived?: boolean }
  | { k: 'dawn' }
  /** 按一般规则该分胜负了，side 是一般规则的结果 */
  /** ill 是分出胜负的那次判定开始前醉酒中毒的人和标记 */
  | { k: 'win'; side: Side; ill?: { seat: number; mark: string }[] }
  /** 天亮前问大家有没有该叫醒却没有叫的，他说他应该被叫醒 */
  | { k: 'missed'; seat: number }
  /** 有人中途加入，给他旅行者角色和阵营。offer 是随机抽的几个角色，先从里面挑 */
  | { k: 'join'; seat: number; offer: string[] }
  /** 玩家私信指出判错了，核实过确实错了：当众说明并弥补。text 是玩家说的，wrong 是错在哪 */
  | { k: 'fix'; seat: number; text: string; wrong: string }

/** 整局记录，按发生的顺序。time 是几点记的 */
export type Entry = { at: string; time?: number } & (
  | { k: 'phase' }
  | { k: 'reply'; seat: number; role: string; line: string; reply: Reply; open?: boolean }
  | { k: 'op'; op: Op }
  | { k: 'act'; seat: number; role: string; reply: Reply }
  | { k: 'consult'; seat: number; role: string; reply: Reply }
  | { k: 'nominate'; from: number; to: number }
  /** ghosts 是这次用掉死人票的人；secret 是闭眼投的，结束前票数不给玩家看 */
  | { k: 'vote'; from: number; to: number; voters: number[]; count: number; need: number; ghosts?: number[]; secret?: true }
  /** 有人申请小提琴手，全体表决要不要启用（不说是谁申请的）；表决结果 */
  | { k: 'poll' }
  | { k: 'polled'; yes: number; ok: boolean }
  /** 启用小提琴手；恶魔选好了，哪两个人对决（按座位排，不露出谁是恶魔）；各得几票 */
  | { k: 'fiddler' }
  | { k: 'duel'; seats: [number, number] }
  | { k: 'duelled'; seats: [number, number]; voters: [number[], number[]] }
  /** 中途加入的旅行者。角色和能力公开，阵营只给他自己看 */
  | { k: 'join'; seat: number; role: string; ability: string; side: Side }
  /** 有人发起流放；全体表决的结果，ok 是流放了，lived 是有能力让他没有死 */
  | { k: 'exile'; from: number; to: number }
  | { k: 'exiled'; from: number; to: number; voters: number[]; need: number; ok: boolean; lived?: true }
  /** lived：被处决了但没有死 */
  | { k: 'executed'; seat: number | null; lived?: boolean }
  | { k: 'dawn'; dead: number[]; back: number[] }
  /** AI 一直没给出能用的结果，这一步按默认办了 */
  | { k: 'failed'; seat: number }
  /** 说书人当众更正：每个人都弹出来看到 */
  | { k: 'sorry'; text: string }
  | { k: 'over'; side: Side; seats: number[] }
)

/** 剧本带的传奇、奇遇角色这一局在不在场，玩家看自己的角色之前公布。say 是能力要求当众说的（探戈指定的角色） */
export interface FabledState { name: string; on: boolean; say?: string; /** 同名的第几个（几条相克都叫“灯神”），第一个不写 */ no?: number }
/** 剧本里和它对应的那条规则 */
export const sameRule = (rules: Script['rules'], i: number, f: FabledState) => rules[i].name === f.name && rules.slice(0, i).filter((r) => r.name === f.name).length === (f.no ?? 0)

/** 一次判定：结束后所有人能看到，也能说哪条判错了。wakes 是 AI 安排今晚叫谁、不叫谁 */
export interface Ruling { at: string; event: Event; why: string; wakes?: Wake[]; ops: Op[]; /** 代码核对时提过的问题 */ asked: string[]; failed?: boolean; /** 从问 AI 到判完用了多少毫秒，重问、等 Key 修好的时间都算 */ ms?: number }

/** 问了谁什么 */
export interface Asked { seat: number; role: string; ask: Ask; open?: boolean; /** 和同一轮里别的人一起投票决定（net/ballot.ts）：互相看得到，结束前能改 */ ballot?: true; secs?: number }
/** 一轮：先当场公布，再问 */
export interface Turn { says: string[]; asks: Asked[] }

/** 在等什么 */
export type Wait =
  /** 等这几个人回答，answers 按座位存。next 是答完再公布、再问的（哈迪寂亚：一个人选完生死才公布下一个），had 是前面几轮的回答 */
  | { t: 'answer'; asks: Asked[]; answers: Record<number, Reply>; then: Event; /** 一起投票的：最后一次有人投、改票是什么时候 */ voted?: number; /** 限时的投票到什么时候 */ until?: number; next?: Turn[]; had?: Extract<Event, { k: 'answers' }>['items'] }
  /** 他写了一段话，AI 说说自己的理解，等他点对或者重写 */
  | { t: 'confirm'; seat: number; role: string; ask: Ask; reply: Reply; understood: string; then: Event }
  /** 夜里没有在叫谁，安静等着：lead 是入夜后还没开始叫人，别的是都行动完了、今晚的时间还没够。玩家看不出来 */
  | { t: 'rest'; until: number; lead?: true }
  /** 今晚都行动完了，天亮前留十秒：觉得自己该被叫醒却没有的可以问 */
  | { t: 'last'; since: number }
  /** 自由讨论，ready 是同意开始提名的人 */
  | { t: 'talk'; ready: number[] }
  /** 等人提名，since 起 15 秒没有人提名就结束 */
  | { t: 'noms'; since: number }
  /** 提名的人、被提名的人先后发言，spoken 是说完了的 */
  | { t: 'speech'; from: number; to: number; spoken: number[] }
  /** 要不要启用小提琴手，死了的也表决。closed 是房主不等了 */
  | { t: 'poll'; votes: Record<number, boolean>; closed?: true }
  /** 流放旅行者，全体表决，死了的也算，不用死人票 */
  | { t: 'exile'; from: number; to: number; votes: Record<number, boolean>; closed?: true }
  /** 小提琴手：每个人选这两个人里谁获胜，死了的也选。votes 是谁选了哪个座位，closed 是房主不等了 */
  | { t: 'duel'; seats: [number, number]; votes: Record<number, number>; closed?: true }
  /** 从 start 起按座位一个个过，指到时举着手才算票，过了就锁定。一次能投两票的人在 hands 里出现两次 */
  | { t: 'vote'; from: number; to: number; start: number; hands: number[]; locked: number }

/** by：谁拉的。以前说书人会给邪恶方拉，那种没有 */
export type Group = GroupInfo & { by?: number }
export interface Mail { id?: string; seat: number; from: 'me' | 'st'; text: string; at: string; time?: number; failed?: true; /** 说书人要替他做、先等他点头的事 */ offer?: { id: string; deed: Deed; done?: 'yes' | 'no' } }

export interface Day {
  /** skip 是没有投票的 */
  noms: { from: number; to: number; skip?: true }[]
  block: { seat: number; by: number; votes: number } | null
  /** 要上处决台得超过的票数 */
  top: number
  executed: number | null
  /** 被处决的人没有死 */
  lived?: boolean
  ended: boolean
  /** 今天公开发动过、来问过的：座位|角色 */
  used: string[]
  /** 今天申请过小提琴手、已经表决过的座位 */
  fiddled?: number[]
  /** 今天发起过流放的旅行者 */
  exiled?: number[]
}

export interface Game {
  script: Script
  plans: RolePlan[]
  seats: Seat[]
  /** 发完牌、还没开始时的座位，结束后照它重放整局 */
  start?: Seat[]
  bluffs: string[]
  /** 没有人拿着、但在场的角色 */
  extras: string[]
  /** 没有恶魔在场（无神论者、召唤师）：不按一般规则判胜负。中途有了恶魔就恢复 */
  odd: boolean
  phase: 'night' | 'day' | 'over'
  /** 第几夜、第几天 */
  n: number
  /** 中途换来的角色、得到的能力：座位|角色。写着“首个夜晚”的，得到以后要补一次。天亮清掉 */
  fresh?: string[]
  /** 今晚叫过的：座位|角色，和叫到哪个顺序了 */
  woken: string[]
  cursor: [number, number]
  /** 今晚后面要叫的，AI 安排的。null 是还没有安排 */
  tonight: Planned[] | null
  /** 今晚想过、决定不叫的 */
  declined: string[]
  /** 今晚天亮前问过大家了：谁说自己该被叫醒，done 是核对过的；closed 是时间到了、马上天亮。每人每晚一次 */
  lastCall?: { asked: { seat: number; done?: true }[]; closed?: true }
  /** 今晚还没到天亮前就来问为什么没叫他的：座位 → 那时候他今晚被叫过几次。之后叫到他了就不用核对 */
  early?: Record<number, number>
  /** 入夜前谁活着，天亮时对比 */
  dusk: boolean[]
  /** 今天白天死的、今晚死的 */
  diedToday: number[]
  diedTonight: number[]
  day: Day
  wait: Wait | null
  /** 讨论、提名到一半要追问人，答完回到哪 */
  paused: Wait | null
  /** 谁申请了小提琴手，等到能表决的时候（讨论、提名间隙）再问大家 */
  fiddle?: number
  /** 不会在本局出现的角色和规则，开局前告诉过大家 */
  excluded?: string[]
  /** 传奇、奇遇角色在不在场。不在场的已经从 script.rules 里去掉，整局当作没有 */
  fabled?: FabledState[]
  /** 几个人在等着中途加入，座位接在最后面。讨论、提名间隙才发角色 */
  joins?: number
  /** 接下来依次要判定的 */
  todo: Event[]
  /** 夜里要当众说的、要人当众选的（月之子），天亮公布死讯以后再来 */
  held: { text: string; sorry?: true }[]
  heldAsks: { seat: number; role: string; ask: Ask; then: Event }[]
  log: Entry[]
  rulings: Ruling[]
  /** 群聊，都是玩家自己拉的 */
  groups: Group[]
  /** 和说书人的私信，随时能发。from 是 'st' 的是说书人；failed 是没回成 */
  mail: Mail[]
  /** 核实过的错误，等手上的事停下来再更正 */
  fixes: Extract<Event, { k: 'fix' }>[]
  over: { side: Side; seats: number[] } | null
}
