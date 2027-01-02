// 联机系统的消息格式：网页（说书人、玩家）和中转服务（relay/）共用这一份
import type { BallotVote } from './ballot'
import type { OpenNoms, Place, RemoteInfo, RemoteNo } from './remote'
import type { TalkEdit, TalkPart } from '../game/transcript'
import type { TableCount } from '../game/voting'
import type { Input, Refused } from '../aist/engine'
import type { RolePlan, Ruling, Script } from '../aist/types'
import type { View } from '../aist/view'
import type { GiftTally } from './giftTally'

/** 发给玩家的一条东西 */
export type MessageKind =
  /** 说书人发的文字信息 */
  | 'text'
  /** 让玩家选几个座位 */
  | 'choose'
  /** 告诉玩家他的角色 */
  | 'role'
  /** 说书人要你发动能力：打字告诉说书人你的选择 */
  | 'ask'
  /** 给你看魔典（间谍、寡妇）：只能看一次，看完、有了新的一份或者天亮就收回 */
  | 'grimoire'

export interface RoleInfo {
  name: string
  ability: string
  imageURL: string
  team: string
}

/** 魔典上的一个标记：哪个角色的、写的什么、是不是倒置 */
export interface GrimoireReminder {
  from: string
  effect: string
  reversed?: boolean
  /** 来源角色的类型（0 镇民……4 旅行者，标签底色），旧版没有 */
  team?: number
  /** 标签上写的座位号（从 0 开始），没有就不写 */
  seat?: number
}

/** 魔典上的一个座位（昵称玩家页自己有） */
export interface GrimoireSeat {
  role: Pick<RoleInfo, 'name' | 'imageURL' | 'team'>
  alive: boolean
  /** 假死（alive 是 true）、活尸（alive 是 false）：大家以为的死活和真的相反 */
  seem?: boolean
  deadVote: boolean
  reminders: GrimoireReminder[]
}

/** 夜晚顺序里的一行（game/types 的 OrderInfo）：playerID 是座位（从 0 开始），不在场的角色是 -4 往下，爪牙、恶魔信息那两行是 -1、-2 这类 */
export interface LiveOrder {
  order: number
  reminder: string
  playerID: number
  imageURL: string
  characterName: string
  team: string
}

/** 说书人的一条记录（game/types 的 GameLogEntry，去掉录音） */
export interface LiveLog {
  id: string
  timestamp: number
  message: string
  messager: number
  source: string
  type: number
  characterName: string
  logText: string
  playerNumbers: number[]
  playerCharacters: string[]
  playerTeams: number[]
  exile?: boolean
}

/**
 * 旁观的人看到的说书人那边的夜晚顺序和记录（说书人允许旁观看魔典时，和魔典一起随时发过来）。
 * 夜晚顺序是说书人那边排好的（game/nightOrder.ts），和他屏幕上一样：firstNight 是他现在看的第一晚还是其他晚，
 * night 要唤醒的、idle 不需要唤醒的，unassigned 是不在场的角色名（显示得淡一些），awake 是当前唤醒的 playerID（没有是 -666）
 */
export interface LiveStory {
  firstNight: boolean
  awake: number
  night: LiveOrder[]
  idle: LiveOrder[]
  unassigned: string[]
  alive: boolean[]
  logs: LiveLog[]
}

/** 发给间谍、寡妇看的魔典：说书人点“发魔典”那一刻的样子 */
export interface GrimoireInfo {
  seats: GrimoireSeat[]
  /** 恶魔伪装（不在场的角色） */
  bluffs: Pick<RoleInfo, 'name' | 'imageURL' | 'team'>[]
  /** 全局标记 */
  globals: GrimoireReminder[]
}

/** 一条消息上的表情回应，一人一个 */
export interface Reaction {
  /** 座位号（从 0 开始）、说书人是 host、旁观的人是他的编号 */
  by: string
  emoji: string
  /** 旁观的人的昵称 */
  name?: string
}

/** 聊天里的一张图：图存在房间里，按编号取（net/images.ts）。带图的消息 text 固定是“[图片]”，看不懂 img 的旧网页也有字看 */
export interface ChatImage { id: string; w: number; h: number }
export const IMAGE_WORD = '[图片]' // i18n-ignore 存下来的，显示时翻

export interface RoomMessage {
  id: string
  img?: ChatImage
  reacts?: Reaction[]
  seat: number
  kind: MessageKind
  /** 同座位（两个人坐一个座位）时是谁回的：那个人的昵称 */
  by?: string
  /** 文字信息的内容，或者选人时的提示 */
  text: string
  /** 选几个人（选人时可以是 0：只选角色） */
  count?: number
  /** 选人时还要从剧本里选几个角色（比如麻脸巫婆选一名玩家和一个角色、哲学家只选角色） */
  roles?: number
  /** 可以少选（至多三名、任意名）；不写就是要选满 */
  fewer?: boolean
  /** 选的几个角色类型要各不相同（萨满的“四个不同类型的角色”） */
  oneEach?: boolean
  /** 能选哪些种类的角色（townsfolk、outsider、minion、demon），不写就是都能选 */
  roleTeams?: string[]
  /** 选人时不能选自己 */
  notSelf?: boolean
  /** 选人时只能选活着的 */
  aliveOnly?: boolean
  /** 选人时只能选死了的（比如教授、集骨者） */
  deadOnly?: boolean
  /** 选人时不能选的座位（比如驱魔人、魔鬼代言人不能选上一晚选过的），说书人发的时候算好 */
  notSeats?: number[]
  /** 选人时可以点“这次不发动” */
  canSkip?: boolean
  /** 选人时可以附带一句话（写在 reply 里） */
  withNote?: boolean
  /** 几个选项里挑一个（左、右，生、死），选的写在 reply 里。没刷新的旧网页不认，看到的是打字回答 */
  options?: string[]
  /** 几个人一起投票决定的（net/ballot.ts）：同一次投票的几条编号一样。done 是结束了，在这之前可以改 */
  ballot?: string
  done?: boolean
  /** 同一次投票里每个人选了什么，中转发给投票的人时才有 */
  votes?: BallotVote[]
  role?: RoleInfo
  /** 魔典（kind 是 grimoire）。玩家看完、有了更新的一份或者天亮了，中转会把它删掉，只留下“看过魔典”这条记录 */
  grimoire?: GrimoireInfo
  /** 同一次唤醒发出去的一批用同一个 step */
  step?: string
  /** 第几夜、第几天，发的时候说书人那边的阶段 */
  phase: string
  sentAt: number
  /** 玩家的手机上已经显示出来了（还没回复，可能正在想） */
  seenAt?: number
  readAt?: number
  /** 玩家选的座位（从 0 开始） */
  picks?: number[]
  /** 玩家选的角色（角色名） */
  rolePicks?: string[]
  /** 选人时玩家点了“这次不发动”（picks 是空的） */
  skipped?: boolean
  /** 说书人收回了，玩家那边不再显示 */
  cancelled?: boolean
  /** 发动能力：玩家写的回复；选人时附带的一句话 */
  reply?: string
}

/** 玩家主动发给说书人的：文字、申请发动能力、申请私聊 */
export type WhisperKind = 'text' | 'ability' | 'talk'

export interface Whisper {
  id: string
  img?: ChatImage
  reacts?: Reaction[]
  seat: number
  kind: WhisperKind
  text: string
  phase: string
  sentAt: number
  /** 说书人看过了 */
  readAt?: number
  /** 同座位（两个人坐一个座位）时是谁发的：那个人的昵称；一个人坐的没有 */
  by?: string
}

export interface SeatInfo {
  /** 有人坐了 */
  taken: boolean
  name: string
  online: boolean
  /** 坐在这里的人登录了账号、挑了默认头像（account/avatars.tsx 的编号） */
  avatar?: string
  /**
   * 两个人坐同一个座位（说书人在设置里开了“允许两个人坐同一个座位”）：每个人的昵称。
   * 只有一个人时没有；name 是合起来的（“小明、小红”），显示用 name 就行
   */
  names?: string[]
  /** 坐在这里的人（两个人坐一起时其中一个）没开通知：只有说书人收到（2026-12-20 用户要的） */
  noPush?: true
}

export type Winner = 'good' | 'evil'

/** 说书人结束了游戏：哪一方赢了、每个座位是赢是输。version 每次更新复盘就加一 */
export interface EndedInfo {
  winner: Winner
  results: boolean[]
  version: number
  /** 结束的是哪一局（存档的 gameID）：说书人打开别的存档时不拿这一局的 MVP、成就。以前的没有 */
  gameId?: string
  /** 记进战绩用的编号：同一个存档里结束第二次时是 gameId 加结束记录的编号（relay 的 playIdOf），玩家页按它找这局的战绩。以前的没有，就是 gameId */
  playId?: string
  /** 玩家评选 MVP：中转按房间里的票算好再发（见 MvpInfo） */
  mvp?: MvpInfo
  /** 每个座位这局新达成的成就（登录了的玩家手机上算好发来的，按座位排，没发是 null）；只发给说书人 */
  achievements?: (AchievementNote[] | null)[]
  /** 玩家给说书人点的赞、踩（匿名，只有数量）；公布前只发给说书人，公布后大家都看得到 */
  rating?: { up: number; down: number }
  /** 说书人公布了赞踩：玩家不能再改，也看得到数量 */
  ratingClosed?: boolean
  /** 本局道具：谁扔得最多、被扔得最多、决斗赢得最多。没人扔过就没有 */
  gifts?: GiftTally
  /** AI 说书的局：大家投票决定这局计不计入战绩（见 CountInfo）。别的局没有，一律计入 */
  count?: CountInfo
  /** 结束那一刻每个座位的昵称（空着是 ''）：之后有人离座、换人，结算页和存档照样写这一局的人。2026-12-21 以前的中转没有 */
  names?: string[]
  /** 结束那一刻每个座位的头像（没有的是 ''），合影、MVP 登场用。都没有就不写 */
  avatars?: string[]
  /** AI 复盘是玩家代替说书人生成的（说书人没设 AI）：哪个座位、昵称。说书人那边看到就取来存进这一局 */
  recapBy?: RecapBy
}

/**
 * AI 说书的局结束后，打了这局的人投票决定计不计入战绩（2026-12-29 用户要的，免得 AI 判得不好也弄脏战绩）。
 * 得票多的算，平票、没人投都是计入。定下来以前不记，result 定了才有，那时才有两边的票数
 */
export interface CountInfo {
  voted: number
  total: number
  yes?: number
  no?: number
  result?: boolean
}

/** 代替说书人生成 AI 复盘的玩家 */
export interface RecapBy {
  seat: number
  name: string
}

/** 玩家这局新达成的一个成就（account/stats.ts 的 gameAchievements 算的） */
export interface AchievementNote {
  id: string
  level: number
  change: 'new' | 'up'
}

/** 有战绩的玩家一共几人、每个成就各级有几人达成（分级的 done 里是每一级的人数，没人达成的不写）、每件要解锁的装扮（“部位.编号”）有几人解锁（抽卡的不算） */
export interface AchievementRates {
  players: number
  done: Record<string, number[]>
  looks?: Record<string, number>
}

/** 旁观的人：说书人和旁观的人都收到这份名单，带在不在线（2026-12-18）；玩家只有在 AI 说书的房间才收到（2026-12-30） */
export interface SpectatorInfo {
  id: string
  name: string
  online?: boolean
  /** 申请看魔典：wait 等说书人答复，no 说书人没同意（可以再申请）；同意了就是 watchGrimoire，不再记 */
  ask?: 'wait' | 'no'
  /** 看过这一局的魔典，已经不旁观了（只发给 AI 说书房间的玩家） */
  left?: boolean
}

/** 旁观聊天室的一条：旁观的人和说书人都能发，玩家看不到（2026-12-13） */
export interface WatchMessage {
  id: string
  img?: ChatImage
  reacts?: Reaction[]
  /** 旁观的人的 id，说书人是 'host' */
  from: string
  /** 发的时候的昵称（说书人是空的） */
  name: string
  text: string
  at: number
}

/** 说书人拉的群：成员是座位号（从 0 开始），成员和说书人都能发；新的一局清掉 */
export interface GroupInfo {
  id: string
  name: string
  seats: number[]
  messages: GroupMessage[]
}

/** 玩家申请拉群，或者往自己在的群里加人（group）：说书人同意后才建群、加进去。只有说书人和申请的人看得到，每个座位同时只有一个申请 */
export interface GroupAsk {
  id: string
  /** 谁申请的（座位号，从 0 开始），建群时自动算在群里 */
  from: number
  name: string
  /** 想拉进群的其他座位 */
  seats: number[]
  /** 往哪个群里加人；没有就是拉一个新群 */
  group?: string
  at: number
  /** 说书人没同意：留着给申请的人看一眼，他点“知道了”才删；说书人那边不再显示 */
  declined?: boolean
}

export interface GroupMessage {
  id: string
  img?: ChatImage
  reacts?: Reaction[]
  /** 谁发的：座位号，说书人是 -1 */
  from: number
  text: string
  at: number
  /** 同座位（两个人坐一个座位）时是谁发的：那个人的昵称；一个人坐的没有 */
  by?: string
}

/**
 * 玩家评选的全场 MVP（和 AI 复盘的 MVP 分开）：游戏结束后入座的玩家每人投一票，可以投自己，公布前能改。
 * 公布前只看得到几个人投了；所有入座的人都投了、或者说书人点“公布”，才有票数和当选的人（平票就并列）。说书人不投
 */
export interface MvpInfo {
  voted: number
  /** 入座的人数 */
  total: number
  /** 公布了才有：每个座位得了几票、当选的座位（从 0 开始；没人投就是空的） */
  counts?: number[]
  winners?: number[]
}

/**
 * 结束游戏后给玩家看的复盘（GET /rooms/<房间号>/final）：整局存档和 AI 复盘。
 * game 是 GameSaveData，recap 是 RecapData（还没生成是 null）；中转不看里面的内容
 */
export interface FinalInfo {
  winner: Winner
  results: boolean[]
  game: unknown
  recap: unknown
  /** 每个座位最后的真实身份（挂着“是酒鬼”的写酒鬼）和是不是邪恶，记进登录玩家的战绩 */
  roles?: SeatRole[]
  /** AI 复盘是玩家代替说书人生成的（POST /rooms/<房间号>/recap） */
  recapBy?: RecapBy
  /** 玩家评选 MVP 的结果（公布了才有）：只有战绩里存的复盘有（中转记战绩时加上） */
  mvp?: { counts: number[]; winners: number[] }
  /** 本局道具（中转记战绩时加上） */
  gifts?: GiftTally
  /** 结束那一刻各座位的昵称（中转加上；复盘长图画在座位下面） */
  names?: string[]
  /** 结束那一刻各座位的头像（中转加上，没有的是 ''）：结算图里的合影 */
  avatars?: string[]
  /**
   * 这次“结束游戏”的记录编号：同一个存档里结束了第二次（说书人没开新的一局，减了人、重新发牌接着玩），
   * 中转看到编号变了就另起一个战绩编号，不把上一局的战绩盖掉
   */
  endId?: string
  /** 这一局录下转成的文字（公聊和玩家录的私聊）：中转记战绩时加上，战绩里点开一局能看 */
  talk?: TalkLine[]
  /** AI 说书的局（中转记战绩时加上） */
  aist?: boolean
  /** AI 说书的每一次判定和理由（中转记战绩时加上）：战绩、站长后台里点开一局能看 */
  rulings?: Ruling[]
  /** 给说书人的赞和踩、计不计入战绩的票数：定下来以后才有 */
  rating?: { up: number; down: number }
  count?: { yes: number; no: number }
  /** 还没结束（站长后台看进行中的 AI 说书）：没有输赢 */
  live?: boolean
  /** 没有哪个说书人的账号存着这一局（AI 说书、说书人没登录）：战绩里存得全一些，玩过的人能在战绩里用自己的 AI 补复盘 */
  noHost?: boolean
}

export interface SeatRole {
  name: string
  evil: boolean
  /** 真实身份的角色类型和图标（挂着“是酒鬼”的是酒鬼的），战绩里显示。旧版没有 */
  team?: string
  icon?: string
}

// ——— 账号（用 Google 账号或邮箱验证码登录）和战绩 ———

export interface AccountUser {
  id: string
  username: string
  createdAt: number
  /** 不想看战绩：账号页和结算页不显示（战绩照样记） */
  hideStats?: boolean
  /** 不给好友看我的战绩 */
  privateStats?: boolean
  /** 头像：一批默认头像里挑的编号（account/avatars.tsx），没挑的显示名字第一个字 */
  avatar?: string
  /** 绑定的邮箱（只给本人看） */
  email?: string
  /** 我的好友链接里的随机码（只给本人看） */
  friendCode?: string
  /** 绑定了 Google 账号。旧版中转没有，没邮箱的就当是 Google 登录的 */
  google?: boolean
}

/** 好友（GET /me/friends）。一起玩过一局的自动互相加上，也能打开好友链接加 */
export interface FriendInfo {
  id: string
  name: string
  avatar?: string
  /** 什么时候成的好友 */
  since: number
  /** 不给好友看战绩 */
  privateStats?: boolean
  /** 现在在哪个房间（入座、开房间时记下，12 小时内的），能直接进 */
  room?: { code: string; role: 'host' | 'player'; at: number }
}

/** 别人发给我的好友申请（GET /me/friends/requests）。id 是这个申请的编号，不是账号编号 */
export interface FriendRequest { id: string; name: string; avatar?: string; at: number }

/** 好友的战绩（GET /me/friends/<id>/plays）。同桌的编号换成了“第几个人”，没有名字和房间号 */
export interface FriendStats { name: string; plays: PlayRecord[]; hosted: HostedGame[] }

/** 登录后拿到的：token 放在请求头 Authorization: Bearer 里 */
export interface AuthResult {
  token: string
  user: AccountUser
}

/** 登录的玩家打完一局，记下的一条战绩 */
export interface PlayRecord {
  gameId: string
  roomCode: string
  playName: string
  seat: number
  playerCount: number
  nickname: string
  /** 真实身份（挂着“是酒鬼”的写酒鬼） */
  role: string
  evil: boolean
  win: boolean
  winner: Winner
  endedAt: number
  /** 存了这一局的复盘，可以点开看（/me/plays/<gameId>）。以前记的没有 */
  detail?: boolean
  /** 真实身份的角色类型（townsfolk / outsider / minion / demon / traveler）和图标、游戏结束时是否活着。以前记的没有 */
  team?: string
  icon?: string
  alive?: boolean
  /** 这一局的个人表现（net/playMetrics.ts 的 seatPerf）。以前记的、存了复盘的，读战绩时补算 */
  perf?: SeatPerf
  /** AI 复盘里当了 MVP：win 胜方、lose 败方、mvp 旧版的 MVP */
  mvp?: ('win' | 'lose' | 'mvp')[]
  /** 玩家评选：当选了全场 MVP（谁当选见 mvpVotes.ts），没当选是 false；得了几票。评选公布了才有 */
  peerMvp?: boolean
  peerVotes?: number
  /** 这局一共几个人投了 MVP（以前记的没有，存了复盘的读战绩时补上） */
  peerVoters?: number
  /** 在手机上看了说书人发的魔典（间谍、寡妇） */
  sawGrimoire?: boolean
  /** 和另一个人坐同一个座位 */
  shared?: boolean
  /** AI 说书的局 */
  aist?: boolean
  /** 同桌也登录了账号的人：账号编号、是不是邪恶。name、avatar 是读战绩时按编号查的现在的用户名、头像，删了账号的没有 */
  mates?: { id: string; evil: boolean; name?: string; avatar?: string }[]
}

/** 一个座位一局的表现（记录里算出来的） */
export interface SeatPerf {
  /** 发起提名、被提名、投票（举手）几次 */
  nominations: number
  nominated: number
  votes: number
  /** 投的票最后处决了人几次，其中处决的是恶魔几次 */
  votedOut: number
  votedDemon: number
  /** 怎么死的：夜里、被处决、被流放（旅行者；PERF_VERSION 8 以前流放也记成 executed）、白天别的原因；活到最后没有 */
  death?: 'night' | 'executed' | 'exiled' | 'day'
  /** 死在第几天（白天）或第几夜 */
  deathDay?: number
  /** 这局有几天几夜、多少分钟 */
  days: number
  nights: number
  minutes?: number
  /** 算法的版本（net/playMetrics.ts 的 PERF_VERSION）：以前记的旧版本，读战绩时从复盘重算 */
  v?: number
  /** 下面这些只有发生了才有（省地方） */
  /** 被救活了几次 */
  revived?: number
  /** 死了以后用死人票投票几次，其中投出恶魔几次 */
  deadVotes?: number
  deadVoteDemon?: number
  /** 投票处决了自己几次 */
  selfVote?: number
  /** 游戏结束时还活着几个人 */
  aliveEnd?: number
  /** 游戏中途换了几次角色；换成了恶魔 */
  roleChanges?: number
  becameDemon?: boolean
  /** 游戏中途被挂上“善良”或“邪恶”标记（最后一次） */
  turned?: 'good' | 'evil'
  /** 开局是恶魔，后来恶魔换成了别人（自杀传位、红唇女郎接手） */
  passedDemon?: boolean
  /** 这局第一天就处决了恶魔（不管是谁投的） */
  demonDay1?: boolean
  /** 提名了自己、被处决几次 */
  selfNomExecuted?: number
  /** 票数过半上了处决台、当天却没被处决（平票、后面有人票更多）几次 */
  blockSaved?: number
  /** 自己提名的恶魔被处决几次 */
  calledDemon?: number
  /** 自己提名的人（不算自己）被处决几次 */
  nomExecuted?: number
  /** 游戏结束时善良阵营只有你还活着（你是善良） */
  soleGood?: boolean
  /** 你是邪恶，游戏结束时邪恶玩家（至少 2 个）全都活着（输赢另看） */
  evilIntact?: boolean
  /** 这局一共几次提名；有提名的白天几天、其中第一个提名的是你几天 */
  nomsTotal?: number
  nomDays?: number
  firstNoms?: number
  /** 你是善良，被处决时投你的人大多是善良的 */
  executedByTeam?: boolean
  /** 被全票处决：所有人都投了票，包括你自己，死了的也交了死人票 */
  unanimousOut?: boolean
  /** 你提名了别人，结果只有你自己投了票，几次 */
  soloNoms?: number
  /** 同一天里你提名了他，他也提名了你 */
  faceOff?: boolean
  /** 差一票就够处决你，那天你没被处决，几次 */
  oneShort?: number
  /** 你是善良，投过票的提名，被提名的全是邪恶（按游戏结束时的阵营） */
  evilOnlyVotes?: boolean
  /** 你提名的对面阵营的人被处决几个 */
  enemyNomExecuted?: number
  /** 同一晚最多被几个别人用手机选中（至少 3 个才记） */
  chosenBy?: number
  /** 同一晚你用手机选了他，他也选了你 */
  mutualPick?: boolean
  /** 只剩 4 人以内时你提名的恶魔被处决几次 */
  clutchDemon?: number
  /** 当猎手时恶魔白天死了、不是被处决的（开枪打中） */
  slayerShot?: boolean
  /** 当贞洁者被提名，提名的人当场死了 */
  virginKill?: boolean
  /** 开局是舞蛇人，后来变成了恶魔（舞到了恶魔） */
  charmedDemon?: boolean
  /** 开局是恶魔，被舞蛇人换成了舞蛇人 */
  charmedAway?: boolean
  /** 开局是外来者，后来变成了恶魔（方古跳到身上） */
  possessed?: boolean
  /** 开局是红唇女郎，后来变成了恶魔 */
  scarletHeir?: boolean
  /** 开局是哲学家，后来获得了别的角色 */
  philosopherGained?: boolean
  /** 中途换过角色时开局拿的牌，开局是酒鬼的写酒鬼（全场表现写“洗衣妇 → 小恶魔”，只用来显示） */
  startRole?: string
  /** 当麻脸巫婆时，别人夜里换了几次角色 */
  hagChanges?: number
  /** 当女巫时，有人发起提名后（投票前）当场死了 */
  witchCurse?: boolean
  /** 当魔像时，你提名的人（投票前）当场死了 */
  golemKill?: boolean
  /** 当教授时，有别人被救活了 */
  professorRevive?: boolean
  /** 当枪手时，投完票后有投票的人当场死了 */
  gunKill?: boolean
  /** 这局有恶魔被处决 */
  demonExecuted?: boolean
  /** 当小恶魔夜里死了，同一晚有别人变成了小恶魔（传位） */
  starPass?: boolean
  /** 当方古夜里死了，同一晚有开局是外来者的人变成了方古（跳了） */
  fangJump?: boolean
  /** 当农夫夜里死了，同一晚有别人变成了农夫 */
  farmerPass?: boolean
  /** 记录停在一个没有处决的白天之后（涡流：白天没人被处决，邪恶获胜） */
  noExecEnd?: boolean
  /** 当精神病患者（活着）时，白天有别人死了，不是被处决、不是提名当场死的 */
  psychoKill?: boolean
  /** 当畸形秀演员，白天死了，不是投票上处决台、也不是提名当场死的（说书人判他被处决） */
  mutantExecuted?: boolean
  /** 游戏结束时我和左右两边邻座都活着 */
  neighborsAlive?: boolean
  /** 当珀时，一晚死了 3 个以上的人 */
  poBurst?: boolean
  /** 当屠夫时，同一天处决了两个人 */
  doubleExec?: boolean
  /** 当报丧女妖在夜里死了，之后同一天里提名了两次 */
  bansheeNoms?: boolean
  /** 当公主时，第一天你提名的人被处决了，当晚没人死 */
  princessSave?: boolean
  /** 当维齐尔时，有人票数没过半就被处决了 */
  vizierExec?: boolean
  /** 当沙巴洛斯时，有别人被救活了 */
  shabalothRevive?: boolean
  /** 当吟游诗人（活着）时，有爪牙被处决了 */
  minstrelHit?: boolean
  /** 当修补匠，白天死了：没人提名你，也不是被处决的 */
  tinkerDeath?: boolean
  /** 当理发师死了，当晚有两个以上的人换了角色 */
  barberSwap?: boolean
  /** 当巡山人时，开局是落难少女的人后来换了角色 */
  huntsmanSave?: boolean
  /** 开局是落难少女，后来变成了镇民 */
  damselSaved?: boolean
  /** 当召唤师时，有别人变成了恶魔 */
  summoned?: boolean
  /** 当暴乱时，一天里死了 3 个以上的人 */
  riotBurst?: boolean
  /** 当唱诗男孩时，国王在夜里死了 */
  choirKing?: boolean
  /** 当教父时，白天有外来者死了，当晚死了两个以上的人 */
  godfatherKill?: boolean
  /** 当洗脑师时，白天有人死了：不是被处决、不是提名当场死的（说书人判他被处决） */
  cerenovusExec?: boolean
  /** 当祖母，在夜里和另一个人同一晚死了 */
  grandmaPair?: boolean
  /** 当帽匠死了，当晚有人换了角色 */
  hatterSwap?: boolean
  /** 当替罪羊（旅行者），白天死了：今天没人提名你，也不是提名当场死的 */
  scapegoatExec?: boolean
  /** 当哈迪寂亚时，一晚死了 3 个以上的人 */
  hadikhiaBurst?: boolean
  /** 当工程师时，恶魔换成了别的恶魔角色 */
  engineerDemon?: boolean
  /** 当亡骨魔时，夜里死了一个爪牙 */
  vigorMinion?: boolean
  /** 当月之子死了，接下来那一晚有善良玩家死了 */
  moonchildCurse?: boolean
  /** 当交际花，在夜里和另一个人同一晚死了 */
  harlotPair?: boolean
  /** 当黑帮（活着）时，邻座（两边最近的活人）在白天死了，不是被处决、不是提名当场死的 */
  gangsterKill?: boolean
  /** 一天里得票最多的人票数过半，当天却没被处决（没人被处决）：当和平主义者时他是善良的、当魔鬼代言人时、当法官时 */
  pacifistSave?: boolean
  advocateSave?: boolean
  /** 当法官：有人票数过半却没被处决，或者票数没过半却被处决了 */
  judgeCall?: boolean
  /** 我票数过半（得票最多）却没被处决：当痢蛭、弄臣、僵怖时 */
  lleechSurvive?: boolean
  foolSurvive?: boolean
  zombuulSurvive?: boolean
  /** 当灵言师时，有别人挂上了“邪恶”标记 */
  mezTurn?: boolean
  /** 当无神论者时，说书人被提名、票数过半（说书人被处决） */
  atheistExec?: boolean
  /** 没有无神论者的局，说书人被提名、票数过半、得票最多（说书人成就“无辜的上帝”用，胜负看这一局） */
  godExec?: boolean
  /** 第二晚起恶魔在手机上选了我（我活着），我没在那晚死（普卡、哈迪寂亚、痢蛭这类选人不当晚杀的除外；那晚我换了角色的不算） */
  dodgedDemon?: number
  /** 我是邪恶，被处决时投票的人里至少 2 个邪恶队友 */
  soldOut?: boolean
  /** 我是邪恶，投票处决了邪恶队友（不是恶魔） */
  votedMinion?: boolean
  /** 我因为他的提名被处决，死后用死人票处决了他 */
  deadRevenge?: boolean
  /** 当巫毒师时，有人被处决，投票的除了我都是死人 */
  voudonExec?: boolean
  /** 当鹰身女妖（活着）时，白天有人死了：不是被处决、不是提名当场死的 */
  harpyExec?: boolean
  /** 当牙噶巴卜时，一晚死了 3 个以上的人 */
  yaggaBurst?: boolean
  /** 当侏儒（活着）时，有人发起提名后、投票前当场死了 */
  gnomeKill?: boolean
  /** 拿着 F4（只在首夜得到信息的镇民）的牌，其实是酒鬼 */
  f4Drunk?: boolean
  /** 名字和 F4 一样，能力却不是（别人的同名角色） */
  notF4?: boolean
  /** 当共情者，开局两边邻座都是爪牙或恶魔 */
  empathFlanked?: boolean
  /** 当送葬者（活着）时，恶魔被处决了 */
  undertakerDemon?: boolean
  /** 当水手，票数过半（得票最多）却没被处决 */
  sailorSurvive?: boolean
  /** 当男爵时，有外来者被处决了 */
  baronOutsider?: boolean
  /** 当奥赫时，每晚猜的角色都在场，那个人当晚死了（至少猜了两晚） */
  ojoHit?: boolean
  /** 当怪咖，被提名流放，那天还活着 */
  deviantSafe?: boolean
  /** 当乞丐投了票 */
  beggarVote?: boolean
  /** 当戏法师（活着），游戏在白天结束，那天没有处决，恶魔都活着 */
  alsaahirCall?: boolean
  /** 当僧侣：第二晚起你守护的人正好是恶魔那晚在手机上选的人，他没死 */
  monkBlock?: boolean
  /** 当旅店老板、驱魔人（驱魔人选的是恶魔）：第二晚起你放了标记的那一晚是平安夜（要说书人在魔典上放了标记），恶魔没点“这次不发动” */
  innkeeperSave?: boolean
  exorcistSave?: boolean
  /** 当占卜师时，红鲱鱼（占卜师的标记）被处决了 */
  redHerringExec?: boolean
  /** 当占卜师时，一晚同时验了恶魔和红鲱鱼 */
  ftDemonHerring?: boolean
  /** 当占卜师，第一晚就选中了恶魔 */
  ftFirstDemon?: boolean
  /** 当侍臣时，你的标记放在了爪牙或恶魔身上 */
  courtierEvil?: boolean
  /** 当食人族，你被放上了食人族的“中毒” */
  cannibalPoisoned?: boolean
  /** 当村夫，你被放上了村夫的“醉酒” */
  idiotDrunk?: boolean
  /** 当管家，跟着主人（管家的标记）一起举手至少 3 次 */
  butlerFollow?: boolean
  /** 当恐惧之灵时，你最后选中的人（恐惧之灵的标记）被处决了 */
  fearExec?: boolean
  /** 当镜像双子时，你的双子（镜像双子的标记，善良的）被处决了 */
  twinExec?: boolean
  /** 当城镇公告员时，有爪牙发起了提名 */
  crierMinion?: boolean
  /** 当卖花女孩时，恶魔举手投了票 */
  flowergirlDemon?: boolean
  /** 当赏金猎人时，有邪恶的镇民被处决了 */
  bountyEvil?: boolean
  /** 当造谣者、刺客时，一晚死了至少两个人 */
  gossipDouble?: boolean
  assassinDouble?: boolean
  /** 当笑匠时，有人在夜里换了角色 */
  cacklejackSwap?: boolean
  /** 当普卡时，连着 3 晚都有人死（不是平安夜） */
  pukkaChain?: boolean
  /** 当传教士时，你的标记放在了爪牙身上 */
  preacherMinion?: boolean
  /** 当投毒者时，你下过毒（投毒者的标记）的善良玩家被处决了 */
  poisonerExec?: boolean
  /** 当心上人，你死了以后有人被放上心上人的醉酒 */
  sweetheartDrunk?: boolean
  /** 当集骨者时，你的标记放在了死了的玩家身上 */
  boneCollect?: boolean
  /** 当半兽人（活着）时，有善良玩家在夜里死了 */
  lycanKill?: boolean
  /** 当军团时，有人票数过半、投票的全是邪恶，当天却没被处决 */
  legionHold?: boolean
  /** 当主教时，说书人提名的人被处决了 */
  bishopExec?: boolean
  /** 当狂热者，一局里投了至少 10 次票 */
  zealotVotes?: boolean
  /** 当士兵，活到了第 4 天 */
  soldierDay4?: boolean
  /** 当守夜人，用了能力（自己身上放了守夜人的标记） */
  nightwatchUsed?: boolean
  /** 当小精灵，获得了能力（小精灵的标记） */
  pixieGain?: boolean
  /** 当瘟疫医生，你死了以后放了瘟疫医生的标记（说书人获得了爪牙能力） */
  plagueSpread?: boolean
  /** 当诺-达鲺时，被你毒到的邻座（诺-达鲺的中毒标记）被处决了 */
  nodashiiExec?: boolean
  /** 一次提名举手的人够半数，因为负票没过半：当窃贼时 */
  thiefSteal?: boolean
  /** 举手的人不够半数，加上多给的票过了半数，被处决了：当官员时 */
  bureaucratExec?: boolean
  /** 当堤丰之首，开局两边的爪牙都被处决了 */
  typhonSacrifice?: boolean
  /** 当神谕者（活着）时，死了的人里至少有 2 个邪恶 */
  oracleDead?: boolean
  /** 当杂耍艺人，放了至少 3 个杂耍艺人的标记（猜中了） */
  jugglerThree?: boolean
  /** 当数学家，同一晚放了至少 3 个数学家的标记（能力出了异常） */
  mathChaos?: boolean
  /** 当杂技演员在夜里死了，那晚你选的人身上有中毒或醉酒 */
  acrobatFall?: boolean
  /** 当巫师，放了巫师的标记（愿望实现了） */
  wizardWish?: boolean
  /** 当咖啡师，放了咖啡师“生效两次”的标记 */
  baristaTwice?: boolean
  /** 当街头风琴手，整局没被放上街头风琴手的醉酒 */
  grinderSober?: boolean
  /** 小怪宝局里所有邪恶玩家都照看过小怪宝（身上放过小怪宝的标记） */
  monstaAll?: boolean
  /** 当帕克，把别人变成了你选的角色 */
  puckSwap?: boolean
  /** 当猫猫探险队，至少 3 个人放过“探险者” */
  catTrips?: boolean
  /** 当斯芬克斯（活着）时，被提问的人白天死了，不是投票处决的 */
  sphinxExec?: boolean
  /** 当忍者，你当天第一个或最后一个提名的邪恶玩家当晚死了 */
  ninjaKill?: boolean
  /** 当堂吉诃德时，风车（堂吉诃德的标记）被处决了 */
  windmillExec?: boolean
  /** 当女武神，夜里替别人死了 */
  valkyrieAlone?: boolean
  /** 当海猫王死了，至少 3 个人放过“寻宝人” */
  pirateShare?: boolean
  /** 开局是地狱弃子，白天被拥立成了恶魔 */
  outcastCrown?: boolean
  /** 开局是亚瑟，和爪牙换了角色 */
  arthurCastle?: boolean
  /** 当牛仔，你提名的人（投票前）当场死了 */
  cowboyDuel?: boolean
  /** 当浪人，你选的人被恶魔选中，没死 */
  roninParry?: boolean
  /** 当夜叉，当晚杀了提名过你的人 */
  yashaRevenge?: boolean
  /** 当刀客（活着）时，白天有爪牙死了，不是被处决的 */
  bladeMinion?: boolean
  /** 当混沌，夜里杀了邻座的镇民（善良中毒） */
  chaosPoison?: boolean
  /** 当逆臣，你选的人先被处决，你变成了邪恶 */
  sworn?: boolean
  /** 当饕餮时，一晚死了 3 个以上的人 */
  taotieFeast?: boolean
  /** 当煞星死了，当晚邻座也死了 */
  omenNeighbor?: boolean
  /** 当提刑官，第一次提名就提了恶魔 */
  provostDemon?: boolean
  /** 当养蛊人，白天提名你的人当晚死了 */
  guKill?: boolean
  /** 当入殓师，提名处决了恶魔，自己变成了恶魔 */
  morticianDemon?: boolean
  /** 当狐媚娘被处决，之后有人变成了邪恶 */
  foxCharm?: boolean
  /** 当王牌，镇民、外来者、爪牙、恶魔都用手机选到过 */
  aceFour?: boolean
  /** 当死眠少女，挡下恶魔第一次攻击以后，投票处决了恶魔 */
  sleeperWake?: boolean
  /** 当半人马，用能力杀死了邪恶玩家 */
  centaurKill?: boolean
  /** 当捕虫少年，提名了恶魔 */
  bugDemon?: boolean
  /** 当灵媒，至少 2 个镇民死于我发起的提名处决 */
  mediumTwo?: boolean
  /** 当猎人，我提名的人当晚死了，又用能力带走了邪恶玩家 */
  trapEvil?: boolean
  /** 当猎魔人，夜里变成了恶魔 */
  witcherDemon?: boolean
  /** 当维京人，死后第一次投票，邪恶玩家当场被处决 */
  vikingVote?: boolean
  /** 当木乃伊，死后复活了 */
  mummyBack?: boolean
  /** 当近卫，恶魔选了我护着的邻座，他没死 */
  vanguardSave?: boolean
  /** 当月光骑士，夜里选中爪牙，他死了 */
  lunarMinion?: boolean
  /** 当邪术师，夜里死了以后，又杀了爪牙或恶魔 */
  warlockRevenge?: boolean
  /** 当武僧，恶魔选了我，我没死，死的是邪恶玩家 */
  marMonkSwap?: boolean
  /** 当养蜂人，选中了因我中毒的人 */
  beeCure?: boolean
  /** 当狼孩，变成了爪牙 */
  wolfTurn?: boolean
  /** 当乌贼娘，该死的时候没死，镇民醉酒 */
  squidInk?: boolean
  /** 当双面人，至少换了两次阵营 */
  twoFaceTwice?: boolean
  /** 当猫猫合唱团，合唱成功了 */
  choirHigh?: boolean
  /** 当石像鬼，白天有邪恶玩家当场死了，我变成了爪牙或恶魔 */
  gargoyleSwap?: boolean
  /** 当化妆师，被提名的当晚恶魔换了角色 */
  makeover?: boolean
  /** 当盗血者，变成了恶魔（或爪牙） */
  bloodHeir?: boolean
  /** 当雪怪，被恶魔猜中，替他死了 */
  yetiStandIn?: boolean
  /** 其实是双生花，两朵双生花都没被处决（输赢另看） */
  twinSafe?: boolean
  /** 当代号X，一晚毒了至少 3 个人 */
  codeThree?: boolean
  /** 当克隆，杀了人，变成了他的角色 */
  cloneSwap?: boolean
  /** 其实是玩偶，夜里死了，同一晚别人成了新玩偶 */
  dollPass?: boolean
  /** 当麻风侏儒，有人变成了麻风侏儒 */
  leperSpread?: boolean
  /** 当黑骑士，猜中了死去外来者的角色，当晚有人因此死了 */
  darkKnightGuess?: boolean
  /** 当巫医，有人死亡延迟，之后的晚上才死 */
  voodooDelay?: boolean
  /** 当逆蝶，毒过至少 3 个人 */
  crosswingThree?: boolean
  /** 当回响，一晚杀了至少 3 个人 */
  echoTriple?: boolean
  /** 当百臂巨人，死后第一次投票，处决了善良玩家 */
  hekatonVote?: boolean
  /** 当萨满，一晚让至少 2 个人换了角色 */
  shamanSwap?: boolean
  /** 当达摩，有人因为回答问题死了 */
  darumaReply?: boolean
  /** 当骚客，有人念出那句诗，当场被处决 */
  versifierExec?: boolean
  /** 当刻耳柏洛斯，一晚死了至少 3 个人 */
  cerberusTriple?: boolean
  /** 当塞壬，攻击过邪恶玩家（输赢另看） */
  sirenEncore?: boolean
  /** 当大巫妖，选过至少 2 个死人 */
  lichTwo?: boolean
  /** 当骷髅王，至少 2 个镇民上交了投票标记（输赢另看） */
  skullSurrender?: boolean
  /** 开局是龙卷，换成爪牙以后又换回了恶魔 */
  tornadoBack?: boolean
  /** 当海德拉被处决，有两个人变成了海德拉 */
  hydraHeads?: boolean
  /** 当恶堕，至少 2 个外来者死了（输赢另看） */
  fallenTwo?: boolean
  /** 当色孽，魅惑过至少 3 个人 */
  slaaneshThree?: boolean
  /** 当奇美拉，用过至少 3 种恶魔的能力 */
  chimeraThree?: boolean
  /** 当米诺陶，邪恶玩家全都被处决了（输赢另看） */
  minotaurWin?: boolean
  /** 当劣魔，喊来了同伴 */
  dretchKin?: boolean
  /** 当女裁缝，一次选的两个人都是邪恶 */
  seamstressPair?: boolean
  /** 当赌徒，猜中了恶魔拿的是什么角色 */
  gamblerDemon?: boolean
  /** 当气球驾驶员，四种角色类型的人都得知过 */
  balloonTour?: boolean
  /** 当女祭司，得知的人是恶魔 */
  priestessDemon?: boolean
  /** 当将军，善良占优、邪恶占优都得知过 */
  generalSwing?: boolean
  /** 当渔夫，用了能力（自己身上放了渔夫的标记） */
  fisherAdvice?: boolean
  /** 当魔术师时，恶魔被处决，爪牙也投了票 */
  magicianFooled?: boolean
  /** 当卡扎力，至少 3 天，爪牙一个都没被处决 */
  kazaliSafe?: boolean
  /** 当郎中，选中了恶魔 */
  herbDemon?: boolean
  /** 当变脸师，在至少两个晚上获得过能力 */
  twoFaces?: boolean
  /** 当引路人，你选的人里有恶魔那晚选的人 */
  guideSensed?: boolean
  /** 其实是悟道者，从外来者变成了镇民 */
  enlightened?: boolean
  /** 当蛊雕时，昨晚被你毒到的善良玩家被处决了 */
  hekwingExec?: boolean
  /** 当鸩，你选的镇民当晚死了 */
  zhenKill?: boolean
  /** 当姑获鸟，获得了爪牙的能力 */
  guhorniaSteal?: boolean
  /** 当巡察，恶魔选的人正好被你护着，没死 */
  patrolSave?: boolean
  /** 当道士，选中恶魔，当晚自己死了 */
  dawnsealDemon?: boolean
  /** 当赶尸人，至少两个人成了活尸 */
  corpsePair?: boolean
  /** 当典狱长，一个囚犯被处决，当晚别的囚犯也死了 */
  wardenChain?: boolean
  /** 当暴君时，一晚死了至少两个人 */
  tyrantDouble?: boolean
  /** 当歌伶，恶魔当了观众，当晚你死了 */
  divaDemon?: boolean
  /** 当书童，因为你选的人在夜里死了 */
  pageDeath?: boolean
  /** 当书生，被恶魔猜中了 */
  pedantCaught?: boolean
  /** 当酿酒师，至少 3 个人喝过你的酒（微醺） */
  brewerThree?: boolean
  /** 当画皮，重获了能力 */
  huskaRegain?: boolean
  /** 开局是狸猫，夜里和别人换了角色 */
  leopardSwap?: boolean
  /** 当巫女，一次选的两个人都是邪恶 */
  mikoPair?: boolean
  /** 当驿使，至少 3 次报中在场的角色 */
  courierThree?: boolean
  /** 当熊孩子，给至少 3 个人捣过蛋 */
  rascalThree?: boolean
  /** 当打更人，猜中了距离，那晚除了你没人死 */
  watchGuess?: boolean
  /** 当孟婆，有人选了失去能力 */
  mengpoSoup?: boolean
  /** 当锦衣卫，替你护着的人死了 */
  brocadeGuard?: boolean
  /** 当梼杌，有爪牙替你失去了能力 */
  taowuShield?: boolean
  /** 当和尚，挡住了一次邪恶玩家的能力 */
  heshangBlock?: boolean
  /** 当大小姐，至少两个人替你死了 */
  missTwo?: boolean
  /** 当殉情者，你和恋人都死了 */
  loversDead?: boolean
  /** 开局是偃师，夜里死了，换成了爪牙 */
  yanshiSwap?: boolean
  /** 当游侠，夜里杀了爪牙 */
  rangerMinion?: boolean
  /** 当殉教少女，爪牙被处决，当晚你死了 */
  martyrMaiden?: boolean
  /** 当晓时，被处决的恶魔重获了能力 */
  dawnDemon?: boolean
}

/** 说书人带的一局（同步上来的存档算出的摘要） */
export interface HostedGame {
  id: string
  /** 以前说书人设了不计入说书人战绩的（现在不能设了） */
  hidden?: boolean
  /** 结束了的是结束的时刻（存档的 endedAt），没结束的是保存时间 */
  savedAt: number
  playName: string
  players: number
  /** 结束了才有 */
  winner?: 'good' | 'evil'
  days: number
  nights: number
  minutes?: number
  /** 结束时还活着几个人 */
  aliveEnd?: number
  /** 玩家给说书人的赞、踩（联机结束后存进存档的） */
  up?: number
  down?: number
  /** 挂过传奇角色“失败的上帝” */
  fiasco?: boolean
  /** 没有无神论者的局，说书人被处决了，邪恶赢了 */
  innocentGod?: boolean
  /** 有几个平安夜（第二晚起，没人死，天亮后第一次提名前也没点死人） */
  calmNights?: number
  /** 死人最多的一晚死了几个 */
  bloodiest?: number
  /** 几个人中途换过角色（旅行者入场不算） */
  swapped?: number
  /** 一共提名了几次（流放不算） */
  noms?: number
  /** 结束了的局：结束时在场的角色、其中的恶魔（不重复，官方角色统一成中文名） */
  cast?: string[]
  demons?: string[]
  /** 海之子赢了（说书人有爪牙能力，要帮他赢） */
  seaWin?: boolean
  /** 有无神论者，说书人被处决，善良赢了 */
  atheistWin?: boolean
  /** 瘟疫医生死了（说书人获得爪牙能力），邪恶赢了 */
  plagueWin?: boolean
  /** 算法的版本（HOSTED_VERSION）：旧的读的时候重算 */
  v?: number
}

/** 说书人同步存档：本机有哪些局（保存时间）和哪些复盘 */
export interface SyncRequest {
  /** ended：这一局点过结束游戏（有胜负）。没结束的版本不能盖掉结束了的，见 accountSync 的 planSync */
  games: { id: string; savedAt: number; ended?: boolean }[]
  recaps: string[]
  /** 本机的复盘是云端哪个时刻的那一份（毫秒）：云端的更新就再下载。不知道的不写 */
  recapAt?: Record<string, number>
}

/** 中转告诉网页：哪些要上传、哪些要下载、哪些在别的设备上删掉了 */
export interface SyncPlan {
  push: string[]
  pull: string[]
  remove: string[]
  recapPush: string[]
  recapPull: string[]
  /** 云端每份复盘的时间（带了 recapAt 才给） */
  recapAt?: Record<string, number>
}

/** 说书人那边的计时（中转按自己的时钟换算成时间点，玩家用 serverTime 校准本机时钟） */
export interface TimerInfo {
  /** 本局开始、这个白天/夜晚开始的时间点 */
  gameStart: number
  phaseStart: number
  night: boolean
  /** 计时器：timerAt 那一刻走了 timerElapsed 秒，running 表示还在走；countdown 大于 0 是倒计时的总秒数 */
  timerAt: number
  timerElapsed: number
  running: boolean
  countdown: number
}

/** 说书人发给中转的计时：各项已经走了多久 */
export interface TimerReport {
  gameElapsed: number
  phaseElapsed: number
  night: boolean
  timerElapsed: number
  running: boolean
  countdown: number
}

/**
 * 一个死了的座位（从 0 开始）怎么死的，公开信息，和死活一起只在白天同步：被处决、被流放、别的原因。
 * night、n：第几夜（night）或第几天死的；天亮后马上记下的死亡（还没人提名、天亮 3 分钟内）算前一晚的，那是说书人在宣布昨晚死的人。
 * 以前的存档里没有死亡记录的就没有 night、n
 */
export interface PublicDeath {
  seat: number
  cause: 'executed' | 'exiled' | 'died'
  night?: boolean
  n?: number
}

/** 房间的公开信息：没加入的人也能看到哪些座位空着 */
/** 说书人点“发给所有人”那一刻的场上情况：活着几个、几票上处决台（game/voting.ts 的 tableCount）。at 是中转收到的时刻 */
export interface TableNotice extends TableCount { id: string; at: number }

/** 内置语音：网页请中转开会话、交换连接信息。sdp 是浏览器给的，中转原样转给转发服务 */
export type RtcAsk = { op: 'join' } | { op: 'push'; sdp: string; mid: string; off?: boolean } | { op: 'pull'; ids: string[] } | { op: 'answer'; sdp: string } | { op: 'mute'; off: boolean } | { op: 'leave' }
/** off 房间没开内置语音，full 人满了或这个月的用量到了，gone 中转已经不认这台设备（重新加入），fail 转发服务出错 */
export interface RtcReply { type: 'rtc'; n: number; error?: 'off' | 'full' | 'gone' | 'fail'; vid?: string; ice?: unknown[]; sdp?: string; tracks?: { id: string; mid: string }[] }

/** 白天的提名：谁提名谁（座位，21 是说书人；exile 是流放）；投完票多了举手的座位、票数和结果（登上处决台或流放、平票、票数不足、没超过最高票）。at 是中转收到的时刻 */
export interface Trial { from: number; to: number; exile?: boolean; votes?: number[]; count?: number; need?: number; result?: 'up' | 'tie' | 'low' | 'less'; at?: number }

export interface RoomInfo {
  code: string
  seats: SeatInfo[]
  /** 剧本里嵌着的角色小图的编号（net/icons.ts）：变了玩家手机就取一次 GET /rooms/<房间号>/icons */
  icons?: string
  /** 说书人那边现在是第几夜、第几天 */
  phase: string
  night: boolean
  hostOnline: boolean
  /** 说书人的用户名、头像：登录了账号才有，玩家和旁观的人都看得到（2026-12-29 用户要的） */
  host?: { name: string; avatar?: string }
  /** 白天站在处决台上的人（座位，21 是说书人），null 是台上没有人；票数保密、夜里没有这一项 */
  block?: number | null
  /** 谁活着、谁还有死人票（公开信息，说书人那边同步过来） */
  alive?: boolean[]
  deadVote?: boolean[]
  /** 死了的人怎么死的、哪一天哪一晚死的（玩家页的玩家列表、入夜天亮的提示用） */
  deaths?: PublicDeath[]
  /** 游戏结束了（没结束是 null） */
  ended?: EndedInfo | null
  /** 说书人记下的提名：投完票才有 votes（举手的座位）。换阶段后没有了 */
  trial?: Trial | null
  /** 计时（还没开始游戏是 null） */
  timer?: TimerInfo | null
  /** 中转发这条消息时的时间，玩家拿来校准本机时钟 */
  serverTime?: number
  /** 旁观的人（发给说书人和旁观的人；AI 说书的房间也发给玩家） */
  spectators?: SpectatorInfo[]
  /** 旁观的人看得到魔典：说书人允许了，AI 说书的房间一直是 */
  watchGrimoire?: boolean
  /** 说书人允许两个人坐同一个座位 */
  shareSeats?: boolean
  /** 说书人正在录公聊转文字（白天），玩家手机上一直写着 */
  recording?: boolean
  /** 说书人允许玩家用自己的手机录私聊（默认允许；中转转，说书人关了网页也照样转） */
  privateTalk?: boolean
  /** 这个房间用免费额度转（说书人没给 GPT Key）：录音先换成 16k 的 WAV 再传，Cloudflare 的 Whisper 才认得 */
  talkWav?: boolean
  /** 正在录私聊的座位（从 0 开始，只发给说书人） */
  talking?: number[]
  /** 说书人发给所有人的场上情况，换阶段后没有了 */
  notice?: TableNotice
  /** 房间规则：说书人写的，所有人随时能看 */
  rules?: string
  /** 说书人为下一局开的新房间（还停在这个房间的人点一下就过去） */
  nextRoom?: string
  /** AI 说书的房间：没有说书人 */
  aist?: AistInfo
  /** 线上局（net/remote.ts）：没写就是大家坐在一起 */
  remote?: RemoteInfo
  /** 加入了内置语音、开着麦克风的设备（同一座位可能有两台）；off 是自己静音 */
  mics?: { id: string; seat: number; off?: true }[]
  /** 中转设好了转发服务，能开内置语音 */
  canVoice?: true
}

/** 玩家互相扔着玩的道具。哪几样要解锁在 account/look.ts 的 GIFT_ITEMS，中转收到时核对 */
export const GIFTS = ['egg', 'tomato', 'flower', 'pie', 'confetti', 'pillow', 'bucket', 'bomb', 'crown',
  'frog', 'shrink', 'bighead', 'ball', 'boomerang', 'fireworks', 'meteor', 'ducks', 'highfive', 'cheers', 'duel', 'cappuccino'] as const
export type GiftKind = (typeof GIFTS)[number]
/** 要对方回应的：先问一声，对方点了，两个人一起做；不点就自己消失。不能对说书人用 */
export const INVITES: readonly GiftKind[] = ['highfive', 'cheers', 'duel']
/** 等对方回应多久 */
export const INVITE_MS = 10_000
/** 存下来的一套搭配：look 是装扮那串字 */
export interface Outfit { name: string; look: string }
/** 最多存几套、名字最长几个字 */
export const OUTFIT_MAX = 12
export const OUTFIT_NAME = 10
export interface Gift { id: string; from: number; to: number; what: GiftKind; /** 后来又砸到谁（弹力球弹到的人、回旋镖飞回来砸到自己），中转抽的，大家看到的一样 */ also?: number[]; /** 对方回应了 */ met?: true; /** 决斗谁赢了，也是中转抽的 */ win?: number }
/** 同一个人隔多久才能再扔，次数不限（半秒时满屏都是道具；只盖住小人以后，用户 2027-01-02 定的三秒） */
export const GIFT_GAP_MS = 3_000
/** 当众做动作：同一个人两次之间最少隔多久，一局最多几次 */
export const ACT_GAP_MS = 4_000
export const ACT_MAX = 60
/** 房间规则最多几个字 */
export const RULES_MAX = 1000

// ——— AI 说书的房间（relay/src/aist.ts、aist/）———
/**
 * AI 停住了，要房主处理：key Key 无效，money 余额不足，bad 服务商不认这个请求（多半是模型名不对），lent 借用停了，
 * limit 今天借用的次数用完了，many 这一局的请求次数到上限了，down 一直连不上
 */
export type AistStuck = 'key' | 'money' | 'bad' | 'lent' | 'limit' | 'many' | 'slow' | 'down'
/** read 正在读剧本，lobby 可以开始了，deal 正在配板发牌 */
export interface AistInfo {
  stage: 'read' | 'lobby' | 'deal' | 'play' | 'over'
  /** 正在读剧本：读好几个角色、一共几个 */
  read?: [number, number]
  stuck?: AistStuck
  /** 结束后用房主的 AI 写复盘：正在写、没写成 */
  recap?: 'busy' | 'failed'
  /** 做不到的角色、特殊规则：不会配进本局 */
  cannot?: string[]
  /** 开始以后还能不能加入（当旅行者） */
  join?: true
  /** 哪个座位的手机在录公聊（同时只有一台） */
  recorder?: number
}
/** AI 说书用谁的 Key：自己的，或者站长借的 */
export type AistKey = { style: AILendStyle; base: string; model: string; key: string; maxCompletion?: boolean } | { lent: true }
/** 房主对房间做的事：POST /rooms/<房间号>/aist，带房主口令（开房间时给的 hostToken）。account 是登录口令，用借来的 Key 时要 */
export type AistOrder =
  /** 选好剧本（读剧本、在等人的时候能换）。plans 是同一个剧本以前读好的 */
  | { op: 'open'; script: Script; plans?: RolePlan[]; ai: AistKey; account?: string; talk?: TalkSetup }
  | { op: 'seats'; count: number }
  | { op: 'kick'; seat: number }
  | { op: 'start' }
  /** 停住以后接着跑，可以换一个 Key */
  | { op: 'retry'; ai?: AistKey; account?: string }
  /** 不等了：没作答的当作不发动 */
  | { op: 'skip' }
  /** 提前结束，宣布哪方获胜 */
  | { op: 'end'; side: 'good' | 'evil' }
  /** 开关线上局、内置语音 */
  | { op: 'remote'; on: boolean; voice: boolean; rec?: boolean }
  /** 结束后不等大家投完，先公布 MVP 或者说书人的赞踩 */
  | { op: 'reveal'; what: 'mvp' | 'rating' }
  | { op: 'close' }

/** 剧本里的一个角色：能力加上夜晚顺序（0 是不在夜里行动） */
export interface ScriptCharacter extends RoleInfo {
  id: string
  firstNightOrder: number
  otherNightOrder: number
  /** 这个角色的标记写什么：玩家在笔记里放标记用。旧版说书人不发 */
  reminders?: string[]
}

/** 这一局的剧本：玩家在手机上看到和说书人一样的“全部角色能力” */
export interface ScriptInfo {
  name: string
  /** 剧本角色（说书人那边的 playableCharacters） */
  characters: ScriptCharacter[]
  travelers?: ScriptCharacter[]
  fabled?: ScriptCharacter[]
  /** 几个座位是旅行者（公开的）：玩家页按其余人数显示默认配置 */
  travelerSeats?: number
  /** 相克规则和剧本写的特殊状态（type 1 相克，0 状态） */
  jinxes?: ScriptJinx[]
  /** “所有爪牙”“恶魔”在首夜顺序里的位置 */
  infoOrder?: [number, number]
}

export interface ScriptJinx {
  name: string
  description: string
  imageURL: string
  type: number
}

/** 转出来的一段文字：说书人录的公聊，或者说书人、玩家录的私聊（private 写着是谁的手机录的，seat -1 是说书人）。旁观的人要说书人允许看魔典，玩家结束后看得到 */
export interface TalkLine {
  at: number
  /** 第几天（中文阶段名，是数据不翻译） */
  phase: string
  text: string
  /** with：录的人自己选的和谁私聊（从 0 开始，-1 是说书人），没选就没有 */
  private?: { seat: number; name: string; with?: number[]; own?: true }
  /** AI 校对改过的地方（game/transcript.ts），没校对过的没有 */
  fixes?: TalkEdit[]
  /** 说书人手动改过的（game/transcript.ts）：分成几句，写着谁说的、是不是重点 */
  parts?: TalkPart[]
  raw?: string
}

/**
 * 一段录音（POST /rooms/<房间号>/talk）：说书人录的公聊、私聊（seat 是 -1）或者玩家录的私聊。中转暂存着，
 * 有说书人给的 GPT Key 用 GPT 转，没有用 Cloudflare 的免费额度转，转完就删。
 * audio 是 base64；at、phase 是开始录的那一刻（网页告诉中转离现在多久、是第几天，at 按中转的时钟算）
 */
export interface TalkChunk {
  id: string
  /** 几号的手机录的；-1 是说书人 */
  seat: number
  name: string
  /** 私聊（没有就是说书人录的公聊） */
  private?: true
  /** 私聊：和谁（从 0 开始，-1 是说书人） */
  with?: number[]
  /** 线上局里他自己的麦克风录的：说话的就是 seat */
  own?: true
  at: number
  phase: string
  seconds: number
  type: string
  audio: string
}

/**
 * 我录的几段怎么样了（2026-12-23 用户要的）：中转按录音的人记，只发给本人，不带文字。
 * got 收到的段数，done 转出文字的，empty 没听到说话的，lost 转不出来、放弃了的；剩下的还在转。
 * ids 最近收到的几段的编号（录音的那台手机自己编的），它认得出正在传的那段是不是已经收到了
 */
export interface TalkStat { got: number; done: number; empty: number; lost: number; ids?: string[] }

/**
 * 房间接口（/rooms/<房间号>/…）报错的代号：中转按它定状态码，网页按它决定怎么办。
 * error 是给人看的字，随时会改文案，不要拿它判断
 */
export type RoomErrorCode = 'forbidden' | 'not-seated' | 'has-recap' | 'too-fast' | 'queue-full' | 'quota'
  /** AI 说书的房间里另一名玩家正在录公聊 */
  | 'taken'
export interface RoomError { error: string; code?: RoomErrorCode }
/** 录音这一段没收下，但过一会儿再传就行（传得太快、还有很多没转完） */
export const talkRetryLater = (code?: RoomErrorCode) => code === 'too-fast' || code === 'queue-full'

/** 中转转好的一段，等说书人那台手机收下（talkAck）再删 */
export interface TalkDone extends TalkLine {
  id: string
  /** 说书人选了 GPT，但 GPT 没转出来，这一段是免费的转的 */
  by?: 'free'
}

/**
 * 说书人交给中转的转文字设置：key 是说书人的 OpenAI Key（AI 设置里选了 GPT 才有，只存在这个房间里，不发给任何人，
 * 换成不用 GPT、房间过期时删掉），没有就用 Cloudflare 的免费额度；语言、角色名（认得准一些）、提示两种都用
 */
export interface TalkSetup {
  key?: string
  languages: string[]
  keywords: string[]
  prompt: string
}

/** 浏览器给的推送订阅（PushSubscription.toJSON()） */
export interface PushSub {
  endpoint: string
  keys: { p256dh: string; auth: string }
  /** 这台设备的界面语言，推送的文字照它写（没有就是中文） */
  lang?: 'zh' | 'en'
  /** 群聊、旁观聊天的新消息不推送 */
  muteGroups?: true
}

// ——— 网页发给中转 ———
export type ClientMessage =
  /** 说书人带上这是哪一局（gameID）：房间只认这一局，上一局还开着的说书人页面连不上来；reset 是沿用房间开新的一局 */
  | { type: 'hello'; hostToken?: string; seatToken?: string; watchToken?: string; gameId?: string; reset?: true }
  | { type: 'ping' }
  // 玩家（还没入座）
  /**
   * share：和已经坐在这里的人一起坐（说书人开了 shareSeats 才行）。
   * left：刚空出来的座位的口令，watchToken：刚才旁观用的口令。网不好时“离开”“不旁观了”可能没送到，中转照它们再清一次，免得名单里有两个我
   */
  | { type: 'claim'; seat: number; name: string; share?: boolean; left?: string; watchToken?: string }
  /** 旁观（不入座，不能发言、投票）；说书人允许了才看得到魔典 */
  /** token 是这台设备旁观用的口令，一直不变：不旁观了、换房间再回来还是同一个人，聊天里以前说的话认得出是自己的。left 同上 */
  | { type: 'watch'; name: string; token?: string; left?: string }
  /** AI 说书的局开始以后加入，当旅行者。中转加一个座位，回的和 claim 一样 */
  | { type: 'join'; name: string; watchToken?: string }
  | { type: 'unwatch' }
  /** 旁观的人申请看魔典，on 是 false 就是撤回 */
  | { type: 'watchAsk'; on: boolean }
  // 玩家
  | { type: 'ack'; id: string }
  /** 这条已经显示在玩家手机上、他在看（选人、发动能力要想一会儿，说书人知道他收到了） */
  | { type: 'seen'; id: string }
  | { type: 'respond'; id: string; picks: number[]; roles?: string[]; skip?: boolean; note?: string }
  | { type: 'whisper'; id: string; kind: WhisperKind; text: string; /** 发的是图片：传上去的编号 */ img?: string }
  | { type: 'reply'; id: string; text: string }
  /** 扔道具给几号 */
  | { type: 'gift'; to: number; what: GiftKind }
  /** 回应击掌、干杯、决斗 */
  | { type: 'giftBack'; id: string }
  /** 白天在小镇上当众做一个动作（look.ts 的 MOVE_ITEMS） */
  | { type: 'act'; move: string }
  | { type: 'leave' }
  /** 游戏结束后投全场 MVP（座位从 0 开始，null 是撤回） */
  | { type: 'mvpVote'; seat: number | null }
  /** 登录了账号：这个座位的战绩记到这个账号（null 是退出登录，不再记）。说书人还带上带的是哪个存档（gameId），换一台设备时按它找房间 */
  | { type: 'account'; token: string | null; gameId?: string }
  /** 开通知：说书人找你、你又不在看这个页面时，推送一条提醒；null 是关掉 */
  | { type: 'push'; sub: PushSub | null }
  /** 页面在不在前台（在看就不推送） */
  | { type: 'visible'; visible: boolean }
  /** 游戏结束后，这局新达成的成就（说书人那边做成就统计） */
  | { type: 'achievements'; list: AchievementNote[] }
  /** 游戏结束后给说书人点赞（true）、点踩（false），null 是撤回。匿名，说书人只看到数量 */
  | { type: 'rateHost'; up: boolean | null }
  /** AI 说书的局结束后：这局计不计入战绩。没定下来以前可以改 */
  | { type: 'countVote'; yes: boolean }
  /** 在群里发言（成员和说书人） */
  | { type: 'groupSay'; group: string; id: string; text: string; img?: string }
  /** 给一条消息加表情回应，emoji 是空的就是去掉。写了 group 是群里的，watch 是旁观聊天的，都不写是私信 */
  | { type: 'react'; to: string; emoji: string; group?: string; watch?: true }
  /** 旁观聊天室发一句（说书人或旁观的人） */
  | { type: 'watchSay'; id: string; text: string; img?: string }
  /** 玩家申请拉群，或者往一个群里加人（seats 是要拉进来的其他座位）；再发一个就换掉原来的，null 是撤回或者看过了“没同意” */
  | { type: 'groupAsk'; ask: { id: string; name: string; seats: number[]; group?: string } | null }
  /** 玩家开始、停止录私聊（说书人那边看得到谁在录） */
  | { type: 'talking'; on: boolean }
  // 说书人
  | { type: 'seats'; count: number }
  | { type: 'phase'; phase: string; night: boolean }
  /** 结束一次投票：票就定下来，玩家手机上收起 */
  | { type: 'closeBallot'; ballot: string }
  | { type: 'send'; messages: Omit<RoomMessage, 'sentAt' | 'seenAt' | 'readAt' | 'picks' | 'rolePicks' | 'skipped' | 'phase' | 'cancelled' | 'reply'>[] }
  | { type: 'cancel'; ids: string[] }
  | { type: 'script'; script: ScriptInfo }
  | { type: 'timer'; timer: TimerReport | null }
  /** 把场上情况弹到每个人手机上（白天） */
  | ({ type: 'notice'; id: string } & TableCount)
  /** 白天的提名和投票结果，null 是撤下。sync 是刚连上时补的：只用来了结房间里还停在“等待投票”的那次 */
  /** 提名和处决台，没变的那一项不写。block：座位，null 是台上没有人，-1 是不公开 */
  | { type: 'trial'; trial?: Trial | null; block?: number | null; sync?: boolean }
  /** 下一局继续用这个房间：清掉上一局的信息和结果，大家重新选座位（reseat 是旧版发的，以前可以选 false 沿用座位，现在不看，一律重新选） */
  | { type: 'reset'; reseat?: boolean }
  | { type: 'whisperRead'; ids: string[] }
  | { type: 'status'; alive: boolean[]; deadVote: boolean[]; deaths?: PublicDeath[] }
  | { type: 'kick'; seat: number }
  /** 公布 MVP 评选的结果（还有人没投也公布） */
  | { type: 'mvpReveal' }
  /** 公布赞踩：之后玩家不能再改 */
  | { type: 'ratingReveal' }
  /** 拉群、改群（按 id，没有就新建）、解散 */
  | { type: 'group'; id: string; name: string; seats: number[] }
  | { type: 'groupDelete'; id: string }
  /** 同意（建群、加人）或不同意玩家的拉群申请 */
  | { type: 'groupAnswer'; id: string; ok: boolean }
  /** 允许旁观的人看魔典；允许时说书人把魔典、夜晚顺序、记录随时发过来（grimoireLive） */
  | { type: 'watchGrimoire'; allow: boolean }
  /** 不同意某个旁观的人看魔典的申请（同意就发 watchGrimoire） */
  | { type: 'watchRefuse'; id: string }
  /** 允许两个人坐同一个座位（人多时两个人玩同一个角色）；关掉以后已经一起坐的不动 */
  | { type: 'shareSeats'; on: boolean }
  /** 房间规则，空的是不要了 */
  | { type: 'rules'; text: string }
  /** 开始、停止录公聊转文字 */
  | { type: 'recording'; on: boolean }
  /** 允许、不允许玩家录私聊（关掉时还在录的玩家手机自己停） */
  | { type: 'privateTalk'; on: boolean; gpt?: TalkSetup }
  | { type: 'talkSetup'; setup: TalkSetup }
  | { type: 'talkAck'; ids: string[] }
  /** 说书人用 AI 校对过录音：哪一段（开始的时刻、谁录的私聊）的哪几个字换成什么。中转自己换，不收整段文字 */
  | { type: 'talkFix'; lines: { at: number; seat?: number; pairs: [from: string, to: string][]; /** 手动改成的几句；空的是退回原文 */ parts?: TalkPart[] }[] }
  /** 转好的公聊文字发给旁观的人：reset 是整份重来（连上房间时），不然接在后面 */
  /**
   * logsFrom：story.logs 从第几条开始，前面的用中转已经有的（不写就是整份，以前的网页）；more：后面还有，收齐了再给旁观的人看。
   * 记录整份发会超过一条消息的上限（net/live.ts）
   */
  | { type: 'grimoireLive'; grimoire: GrimoireInfo | null; story?: LiveStory; logsFrom?: number; more?: true }
  | { type: 'unwatchKick'; id: string }
  | { type: 'close' }
  // 线上局（net/remote.ts）
  /** 开关线上局、内置语音（说书人；AI 说书的房主走 AistOrder） */
  | { type: 'remote'; on: boolean; voice: boolean; /** 全员录音，不写就不变 */ rec?: boolean }
  /** 去一个地点，null 是回广场。说书人不受门锁限制 */
  | { type: 'go'; place: Place | null }
  /** 锁上、打开我所在地点的门 */
  | { type: 'lock'; on: boolean }
  /** 邀请一名玩家来我所在的地点 */
  | { type: 'invite'; to: number }
  /** 召集所有人回广场（说书人） */
  | { type: 'recall'; on: boolean }
  /** 开放、结束玩家自己提名（说书人），带上今天提过名的、被提名过的 */
  | { type: 'noms'; noms: OpenNoms | null }
  /** 提名几号 */
  | { type: 'nominate'; to: number }
  /** 开始计票、停下（说书人），计的是 trial 里的那次 */
  | { type: 'poll'; on: boolean; secret?: true; goal?: number }
  | { type: 'hand'; up: boolean }
  /** 全体静音（说书人） */
  | { type: 'hush'; on: boolean }
  /** 玩家申请发言；说书人同意、收回（seat） */
  | { type: 'floor'; on: boolean; seat?: number }
  /** 内置语音（net/voice.ts、relay/src/voice.ts）：n 对回音用 */
  | ({ type: 'rtc'; n: number } & RtcAsk)
  /** 说书人单独和一名玩家通话，null 是挂断 */
  | { type: 'call'; seat: number | null }
  /** AI 说书的房间里玩家的操作（座位按连接算）。id 对上回音 aistDone */
  | { type: 'aist'; id: string; input: Input }

// ——— 中转发给网页 ———
/** GET /me/room：我这个账号正开着的房间（说书人），带的是哪个存档、有没有设备连着 */
export interface HostRoom { code: string; gameId: string; online: boolean }
/** POST /me/room/take {gameId}：在这台设备上接着带，原来那台的口令作废 */
export interface TakenRoom { code: string; hostToken: string; online: boolean }

export type ServerMessage =
  | { type: 'room'; room: RoomInfo }
  | { type: 'error'; code: 'no-room' | 'bad-token' | 'seat-taken' | 'bad-seat' | 'closed' | 'reused'; message: string; /** 说书人在另一台设备上把房间接过去了 */ moved?: true }
  | { type: 'pong' }
  | { type: 'script'; script: ScriptInfo | null }
  // 给玩家
  | { type: 'seated'; seat: number; name: string; seatToken: string }
  | { type: 'inbox'; messages: RoomMessage[]; sent?: Whisper[] }
  | { type: 'kicked'; reason?: 'reset' | 'unwatch' | 'left' }
  /** 这个座位的战绩记到哪个账号（null 是不记） */
  | { type: 'account'; username: string | null }
  /**
   * 我投了谁（MVP 评选），重新连上时也发。endSeat：结束时我坐几号，结束后换了座位的和现在不一样；-1 是没打这局（结束后才坐下的），
   * 不能投票、给说书人评价。没写就按现在坐的
   */
  | { type: 'mvpPick'; seat: number | null; endSeat?: number }
  /** 我给说书人点的赞（true）、踩（false），没点是 null，重新连上时也发 */
  | { type: 'ratePick'; up: boolean | null }
  /** 我投的计不计入战绩，没投是 null（AI 说书的房间才发） */
  | { type: 'countPick'; yes: boolean | null }
  /** 我所在的群（说书人收到全部） */
  | { type: 'groups'; groups: GroupInfo[] }
  /** 拉群申请：说书人收到还没回的全部，玩家只收到自己的（包括没同意的） */
  | { type: 'groupAsks'; asks: GroupAsk[] }
  // 给旁观的人
  | { type: 'watching'; id: string; name: string; watchToken: string }
  /** 旁观聊天室的全部消息（说书人和旁观的人收到） */
  | { type: 'watchChat'; messages: WatchMessage[] }
  /** 有人扔了道具：所有人都收到，不存 */
  | { type: 'gift'; gift: Gift }
  | { type: 'act'; seat: number; move: string }
  /** 说书人允许看魔典时是魔典、夜晚顺序和记录，不允许是 null */
  | { type: 'live'; grimoire: GrimoireInfo | null; story?: LiveStory | null }
  /** 录音转出来的文字（说书人允许看魔典的旁观、结束后的玩家和旁观收到）：reset 是整份重来，不然接在后面 */
  | { type: 'talk'; lines: TalkLine[]; reset?: true }
  /** 我自己录的几段怎么样了（说书人、录私聊的玩家各收各的） */
  | { type: 'talkStat'; stat: TalkStat }
  // 线上局
  /** 刚才的操作不行 */
  | { type: 'remoteNo'; why: RemoteNo }
  /** 说书人正在和我单独通话 */
  | { type: 'call'; on: boolean }
  /** 有人邀请你去一个地点私聊，只发给被邀请的人 */
  | { type: 'invite'; from: number; place: Place }
  | RtcReply
  /** 给说书人：几号要提名几号 */
  | { type: 'nominate'; from: number; to: number }
  // AI 说书的房间
  /** 我看到的这一局 */
  | { type: 'view'; view: View }
  /** 剧本和每个角色的处理方式 */
  | { type: 'table'; script: Script; plans: RolePlan[] }
  /** 操作收下了（no 是空的），或者为什么不行 */
  | { type: 'aistDone'; id: string; no: Refused | null }
  // 给说书人
  | { type: 'host'; messages: RoomMessage[]; whispers?: Whisper[] }
  /** 玩家录的私聊还有几段等着说书人取走去转 */
  | { type: 'talkQueue'; n: number }
  | { type: 'talkDone'; lines: TalkDone[] }
  | { type: 'talkError'; code: TalkErrorCode }

/** 站长借出的 AI（relay/src/lend.ts）：Claude 的接口，或 OpenAI 兼容的接口 */
export type AILendStyle = 'anthropic' | 'openAI'
/** 借给我的 AI：谁借的、哪家的哪个模型、是不是 Claude 官方接口、每天几次、今天用了几次 */
export interface AILend { from: string; provider: string; model: string; official: boolean; limit: number; used: number }
/** 站长看到的：error 是服务商最近一次回的错误状态（401 是 Key 失效） */
export interface AILendState {
  lend: { provider: string; model: string; at: number; error?: number } | null
  limit: number
  people: { id: string; today: number; week: number }[]
}
/** 借用出错：停了、今天用完了、换了模型、Key 失效、服务商连不上 */
export type LentErrorCode = 'lent-off' | 'lent-limit' | 'lent-changed' | 'lent-key' | 'lent-down'

/**
 * 录音转不了：badKey 说书人给的 GPT Key 不对、noMoney OpenAI 的余额用完了（录音存着，换了 Key 再发 talkSetup 就接着转），
 * quota 今天全站的免费额度用完了，down 暂时转不了（录音存着，自己会再试），lost 有一段一直转不出来，放弃了
 */
export type TalkErrorCode = 'badKey' | 'noMoney' | 'quota' | 'down' | 'lost'

/** 房间号用的字符：去掉了 0 O 1 I L 这些容易看错的 */
export const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 4

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, CODE_LENGTH)
