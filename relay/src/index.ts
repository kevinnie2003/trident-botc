// 说书人的联机中转。
// 每个房间是一个 Durable Object：存座位、说书人发的信息、玩家的已读和选择，
// 用 WebSocket 推给说书人和玩家。消息格式见 web/src/net/protocol.ts
import { tally, type BallotVote } from '../../web/src/net/ballot'
import { DurableObject } from 'cloudflare:workers'
import {
  CODE_CHARS, CODE_LENGTH, ACT_GAP_MS, ACT_MAX, GIFT_GAP_MS, INVITE_MS, INVITES, GIFTS, IMAGE_WORD, normalizeCode, RULES_MAX, type Gift,
  type AchievementNote, type ChatImage, type ClientMessage, type TableNotice, type Trial, type CountInfo, type EndedInfo, type GroupAsk, type GroupInfo, type FinalInfo, type MvpInfo, type GrimoireInfo, type GrimoireReminder, type GrimoireSeat, type LiveLog, type LiveOrder, type LiveStory, type MessageKind, type PublicDeath, type PushSub, type RecapBy, type TimerInfo, type RoomInfo, type RoomMessage, type ScriptCharacter, type ScriptInfo, type ServerMessage, type WatchMessage, type Whisper,
  HostRoom, TakenRoom, type TalkLine, type TalkChunk, type TalkDone, type TalkSetup, type TalkStat, type TalkErrorCode, type RoomError, type RoomErrorCode
} from '../../web/src/net/protocol'
import { pushAllowed, sendPush } from './push'
import { bounces, GIFT_ITEMS } from '../../web/src/account/giftItems'
import { decodeLook, MOVE_ITEMS } from '../../web/src/account/look'
import { Aist, MAX_PLAYERS, MIN_PLAYERS, type AistHost, type AistRoom } from './aist'
import { publicState, scriptInfo } from '../../web/src/aist/public'
import type { OwnerPlay } from './owner'
import type { Refused } from '../../web/src/aist/engine'
import { liveOf } from '../../web/src/aist/live'
import { finalOf, tableOf } from '../../web/src/aist/record'
import { canJoin, counts } from '../../web/src/aist/table'
import { lacking } from '../../web/src/aist/unable'
import type { Team } from '../../web/src/game/types'
import { viewOf, type View } from '../../web/src/aist/view'
import type { Game } from '../../web/src/aist/types'
import { Accounts, UserData, cleanNotes } from './accounts'
import { handleAccount, handleEndNotes, viewerOf } from './accountRoutes'
import { runDaily } from './daily'
import { yearPushIfDue } from './yearPush'
import { handleAdmin } from './admin'
import { Community, handleCommunity } from './community'
import { handleLibrary, Library, noteScriptEnded, noteScriptPlayed } from './library'
import { handleErrors } from './errors'
import { publicRemote, remoteMsg, setRemote, tidy, type RemoteRoom } from './remote'
import { Voice, type VoiceState } from './voice'
import { TELLER, type RemoteInfo } from '../../web/src/net/remote'
import { handleTranscribe, gptTranscribe, whisperTranscribe } from './transcribe'
import { applyFixes, cleanTranscript, dropEcho, editLine, talkContext } from '../../web/src/game/transcript'
import { isEmoji, putReaction } from '../../web/src/game/emoji'
import { withoutGroups } from '../../web/src/game/groupChat'
import { MAX_ICONS, MAX_ICONS_TEXT, type IconMap } from '../../web/src/net/icons'
import { cleanImage, IMAGE_TEXT, MAX_IMAGES } from '../../web/src/net/images'
import { playIcon, slimFinal, slimParts, withWinner } from '../../web/src/net/playDetail'
import { mvpOf, seatPerf } from '../../web/src/net/playMetrics'
import { mvpWinners } from '../../web/src/net/mvpVotes'
import { countDuel, countThrow, type GiftCount, type GiftTally, HOST_KEY, renameCount, tallyOf } from '../../web/src/net/giftTally'

export { Accounts, Community, Library, UserData }

export interface Env {
  ROOM: DurableObjectNamespace<Room>
  /** 账号（全站一个）和每个用户的数据（存档、复盘、战绩） */
  ACCOUNTS: DurableObjectNamespace<Accounts>
  USERDATA: DurableObjectNamespace<UserData>
  /** 剧本库（全站一个，library.ts） */
  LIBRARY: DurableObjectNamespace<Library>
  /** 社区（全站一个，community.ts） */
  COMMUNITY: DurableObjectNamespace<Community>
  /** 推送用的 VAPID 公钥（base64url），私钥是 secret VAPID_PRIVATE_JWK */
  VAPID_PUBLIC?: string
  VAPID_PRIVATE_JWK?: string
  /** “用 Google 账号登录”的客户端 ID（公开的，写在 wrangler.jsonc 的 vars 里） */
  GOOGLE_CLIENT_ID?: string
  /** 测试用：Google 公钥换成这里的（JSON 格式的 JWKS），见 vitest.config.ts */
  GOOGLE_TEST_JWKS?: string
  /** 发登录验证码用的 Resend 密钥（secret，见 email.ts）；没设就没有邮箱登录 */
  RESEND_API_KEY?: string
  /** 验证码邮件的发件人 */
  EMAIL_FROM?: string
  /** 本地开发写 1：不真的发邮件，验证码印在日志里 */
  EMAIL_DEV?: string
  /** 管理接口的口令（secret，见 admin.ts）；没设就没有管理接口 */
  ADMIN_TOKEN?: string
  /** 每天备份账号数据的 R2 存储桶（见 daily.ts）；没绑定就不备份 */
  BACKUP?: R2Bucket
  /** 缩图标（thumb.ts） */
  IMAGES?: ImagesBinding
  /** 开房间限流：每个 IP 每分钟最多开几个（wrangler.jsonc 的 ratelimits） */
  ROOM_LIMIT?: RateLimit
  /** Cloudflare 自带的 AI（录音转文字，transcribe.ts） */
  AI?: Ai
  /** 测试用：不调 AI，假装转好了 */
  ASR_FAKE?: string
  /** 本机、测试时 AI 说书用假的 AI，不花钱；写大于 1 的数是把时间走快几倍（aist.ts） */
  AI_FAKE?: string
  /** 内置语音用的 Cloudflare Realtime 应用（voice.ts）：编号和口令都用 wrangler secret put 设；没设就不能开 */
  CALLS_APP_ID?: string
  CALLS_APP_SECRET?: string
  /** 测试用：换成假的转发服务 */
  CALLS_URL?: string
  /** 可选：网络拦了 UDP 的人走这个（Cloudflare TURN） */
  TURN_KEY_ID?: string
  TURN_KEY_TOKEN?: string
}

const MAX_SEATS = 20

/** 说书人发来的死亡：只留死着的座位，每个座位一条，字段检查一遍 */
function deaths(v: unknown, alive: boolean[]): PublicDeath[] {
  if (!Array.isArray(v)) return []
  const out = new Map<number, PublicDeath>()
  for (const d of v as Partial<PublicDeath>[]) {
    const seat = Number(d?.seat)
    if (!Number.isInteger(seat) || alive[seat] !== false || out.has(seat)) continue
    const cause = d.cause === 'executed' || d.cause === 'exiled' ? d.cause : 'died'
    const n = Number(d.n)
    out.set(seat, Number.isInteger(n) && n >= 0 && n < 100 ? { seat, cause, night: d.night === true, n } : { seat, cause })
  }
  return [...out.values()]
}
const MAX_MESSAGES = 500
const MAX_SPECTATORS = 30
/** 说书人开了“允许两个人坐同一个座位”时，一个座位最多坐几个人 */
const MAX_PER_SEAT = 2
const MAX_GROUPS = 12
const MAX_GROUP_MESSAGES = 300
/** 旁观聊天室最多留几条 */
const MAX_WATCH_MESSAGES = 300
/** 一天没人动的房间就删掉 */
const EXPIRE_MS = 24 * 60 * 60 * 1000
/** 游戏结束多久后自动公布 MVP 和给说书人的赞踩 */
const REVEAL_MS = 10 * 60 * 1000
/** 游戏结束多久后自动关房间（用户定的 1 小时）：页面一直开着的话，光等没人动的那 24 小时永远等不到，白占额度 */
const CLOSE_MS = 60 * 60 * 1000
/** 录音还没转完、说书人还没拿到评选结果：过这么久再看，最多等到结束后 24 小时 */
const CLOSE_AGAIN_MS = 30 * 60 * 1000
/** 这个房间已经沿用到新的一局：上一局的说书人页面不能再连 */
const REUSED: ServerMessage = { type: 'error', code: 'reused', message: '该房间已开始新对局' }
const SAW: ServerMessage = { type: 'error', code: 'bad-seat', message: '已旁观本局，无法入座' }
const MOVED: ServerMessage = { type: 'error', code: 'bad-token', message: '该房间已在其他设备接管', moved: true }

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } })

/** 房间接口报错：状态码按代号定，没有代号的是 400 */
const ROOM_ERROR_STATUS: Record<RoomErrorCode, number> = { forbidden: 403, 'not-seated': 403, 'has-recap': 409, 'too-fast': 429, 'queue-full': 429, quota: 429, taken: 409 }
const roomError = (e: RoomError) => json({ error: e.error, ...(e.code ? { code: e.code } : {}) }, e.code ? ROOM_ERROR_STATUS[e.code] : 400)

const CHOOSE_TEAMS = ['townsfolk', 'outsider', 'minion', 'demon']

/** 让玩家选：选几个人、几个角色、能选哪些角色、不能选自己、只能选活着的、能不能不发动、能不能附带一句话。人和角色都不选就是只打字回答 */
/** 一次投票里每个人现在选的 */
const ballotVotes = (messages: readonly RoomMessage[], ballot: string): BallotVote[] => messages.filter((m) => m.ballot === ballot && !m.cancelled)
  .map((m) => ({ seat: m.seat, ...(m.picks ? { picks: m.picks } : {}), ...(m.rolePicks ? { roles: m.rolePicks } : {}), ...(m.reply ? { note: m.reply } : {}), ...(m.skipped ? { skipped: true } : {}) }))
/** 投票结束：定下来，没投的也收起 */
function endBallot(messages: readonly RoomMessage[], ballot: string) {
  for (const m of messages) if (m.ballot === ballot) { m.done = true; m.readAt ??= Date.now() }
}

function chooseOptions(m: { count?: unknown; roles?: unknown; roleTeams?: unknown; fewer?: unknown; oneEach?: unknown; notSelf?: unknown; aliveOnly?: unknown; deadOnly?: unknown; notSeats?: unknown; canSkip?: unknown; withNote?: unknown; options?: unknown }) {
  const num = (v: unknown, fallback: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v ?? fallback)) || 0))
  const roles = num(m.roles, 0, 20) // 20 是“任意个”（net/choose.ts 的 ANY_COUNT）
  const count = num(m.count, 1, MAX_SEATS)
  // 人和角色都不选：只让他打字回答（以前的“要他发动”），一定收他写的话
  const textOnly = !count && !roles
  const teams = Array.isArray(m.roleTeams) ? CHOOSE_TEAMS.filter((x) => (m.roleTeams as unknown[]).includes(x)) : []
  // 不能选的座位（比如上一晚选过的）：只留座位号，去重
  const notSeats = count && Array.isArray(m.notSeats)
    ? [...new Set(m.notSeats.map((x) => Math.floor(Number(x))).filter((x) => x >= 0 && x < MAX_SEATS))].slice(0, MAX_SEATS)
    : []
  const options = Array.isArray(m.options) ? [...new Set(m.options.map((x) => String(x ?? '').trim().slice(0, 20)).filter(Boolean))].slice(0, 12) : []
  return {
    count,
    ...(options.length > 1 ? { options } : {}),
    ...(roles ? { roles } : {}),
    ...(roles && teams.length && teams.length < CHOOSE_TEAMS.length ? { roleTeams: teams } : {}),
    ...(m.fewer === true && (count > 1 || roles > 1) ? { fewer: true } : {}),
    ...(m.oneEach === true && roles > 1 ? { oneEach: true } : {}),
    ...(m.notSelf === true ? { notSelf: true } : {}),
    ...(m.aliveOnly === true ? { aliveOnly: true } : {}),
    ...(count && m.deadOnly === true ? { deadOnly: true } : {}),
    ...(notSeats.length ? { notSeats } : {}),
    ...(m.canSkip === true ? { canSkip: true } : {}),
    ...(m.withNote === true || textOnly || options.length > 1 ? { withNote: true } : {}),
  }
}

/** 说书人发来的魔典：只留认识的字段，限制长度和条数；不像样就不收（返回 undefined） */
function cleanGrimoire(g: unknown): GrimoireInfo | undefined {
  if (!g || typeof g !== 'object') return undefined
  const src = g as Partial<GrimoireInfo>
  const role = (r: unknown) => {
    const x = (r ?? {}) as Partial<GrimoireSeat['role']>
    return { name: String(x.name ?? '').slice(0, 30), imageURL: String(x.imageURL ?? '').slice(0, 300), team: String(x.team ?? '').slice(0, 20) }
  }
  const reminders = (list: unknown): GrimoireReminder[] => (Array.isArray(list) ? list : []).slice(0, 30).map((r) => ({
    from: String(r?.from ?? '').slice(0, 30), effect: String(r?.effect ?? '').slice(0, 40), ...(r?.reversed ? { reversed: true } : {}),
    ...(Number.isInteger(r?.team) && r.team >= 0 && r.team <= 9 ? { team: r.team } : {}),
    ...(Number.isInteger(r?.seat) && r.seat >= 0 && r.seat < MAX_SEATS ? { seat: r.seat } : {}),
  }))
  if (!Array.isArray(src.seats)) return undefined
  return {
    seats: src.seats.slice(0, MAX_SEATS).map((s) => ({
      role: role(s?.role), alive: s?.alive !== false, ...(s?.seem ? { seem: true } : {}), deadVote: s?.deadVote !== false, reminders: reminders(s?.reminders),
    })),
    bluffs: (Array.isArray(src.bluffs) ? src.bluffs : []).slice(0, 6).map(role),
    globals: reminders(src.globals),
  }
}

/** 旁观的人看的夜晚顺序和记录：只留要的字段、限制长短（记录太多只留最近的） */
const MAX_LIVE_LOGS = 1500
/** 玩家录的私聊：最多暂存几段等说书人取（大约两个多小时），一段最大多少字（base64） */
const MAX_TALK_CHUNKS = 120
const MAX_TALK_AUDIO = 1_800_000
/** 同一个人两段之间至少隔多久（一段 30 秒，防止脚本狂传） */
const TALK_GAP_MS = 8_000
/** 线上局里各录各的：说完一句就传，短得多 */
const OWN_GAP_MS = 1_500
/** 同一个人连着发图片至少隔多久 */
const IMAGE_GAP_MS = 1_500
/** 发给旁观的人的公聊文字最多存几段 */
const MAX_TALK_LINES = 3000
/** 一段没转成（太忙、连不上）隔几秒再试：试完这几次还不行就放弃、告诉说书人；认不出格式的只再试一次 */
const TALK_RETRY_S = [10, 30, 60, 120, 300, 300, 300, 300]
/** 第几次没转成时告诉说书人“暂时转不了，录音先存着” */
const TALK_TELL_AT = 3
/** 结束游戏以后这么久还收录音：手上最后那段是结束以后才传上来的 */
const TALK_LATE_MS = 5 * 60_000
/** 有录音等着转时，隔多久看一眼是不是停住了 */
const TALK_CHECK_MS = 2 * 60_000
/** 转好了、说书人还没收下的私聊最多留几段 */
const MAX_TALK_DONE = 600

/** 房间里存着的一段录音：from 是谁录的（说书人是 host，玩家是座位口令），转完告诉他（以前存的没有） */
type StoredChunk = TalkChunk & { from?: string }

/** 说书人发来的转文字设置：Key 只能是一行看得见的字符，关键词、提示限长 */
function cleanSetup(v: unknown): TalkSetup | null {
  const g = v as Partial<TalkSetup> | null
  if (!g || typeof g !== 'object') return null
  if (g.key !== undefined && (typeof g.key !== 'string' || !/^[\x21-\x7e]{8,300}$/.test(g.key))) return null
  const strs = (x: unknown, n: number, len: number) => Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string' && !!y && !/[<>\n]/.test(y)).map((y) => y.slice(0, len)).slice(0, n) : []
  return {
    ...(g.key ? { key: g.key } : {}),
    languages: strs(g.languages, 2, 5),
    keywords: strs(g.keywords, 100, 40),
    prompt: typeof g.prompt === 'string' ? g.prompt.slice(0, 1000) : '',
  }
}

function talkFrames(lines: TalkLine[], reset: boolean): ServerMessage[] {
  const frames: ServerMessage[] = []
  let cur: TalkLine[] = [], len = 0
  for (const l of lines) {
    const n = JSON.stringify(l).length + 1
    if (cur.length && len + n > 50_000) { frames.push({ type: 'talk', lines: cur, ...(reset && !frames.length ? { reset: true as const } : {}) }); cur = []; len = 0 }
    cur.push(l); len += n
  }
  if (cur.length || (reset && !frames.length)) frames.push({ type: 'talk', lines: cur, ...(reset && !frames.length ? { reset: true as const } : {}) })
  return frames
}
function cleanStory(v: unknown): LiveStory | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Partial<LiveStory>
  const str = (x: unknown, n: number) => String(x ?? '').slice(0, n)
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  const nums = (x: unknown, n: number) => (Array.isArray(x) ? x : []).slice(0, n).map(num)
  const order = (r: unknown): LiveOrder => {
    const x = (r ?? {}) as Partial<LiveOrder>
    return { order: num(x.order), reminder: str(x.reminder, 400), playerID: num(x.playerID), imageURL: str(x.imageURL, 300), characterName: str(x.characterName, 30), team: str(x.team, 20) }
  }
  const log = (e: unknown): LiveLog => {
    const x = (e ?? {}) as Partial<LiveLog>
    return {
      id: str(x.id, 40), timestamp: num(x.timestamp), message: str(x.message, 600), messager: num(x.messager), source: str(x.source, 30), type: num(x.type),
      characterName: str(x.characterName, 30), logText: str(x.logText, 600), playerNumbers: nums(x.playerNumbers, MAX_SEATS + 2),
      playerCharacters: (Array.isArray(x.playerCharacters) ? x.playerCharacters : []).slice(0, MAX_SEATS + 2).map((c) => str(c, 30)), playerTeams: nums(x.playerTeams, MAX_SEATS + 2),
      ...(x.exile ? { exile: true } : {}),
    }
  }
  return {
    firstNight: !!s.firstNight, awake: num(s.awake),
    night: (Array.isArray(s.night) ? s.night : []).slice(0, 80).map(order),
    idle: (Array.isArray(s.idle) ? s.idle : []).slice(0, 80).map(order),
    unassigned: (Array.isArray(s.unassigned) ? s.unassigned : []).slice(0, 60).map((n) => str(n, 30)),
    alive: (Array.isArray(s.alive) ? s.alive : []).slice(0, MAX_SEATS).map((a) => a !== false),
    logs: (Array.isArray(s.logs) ? s.logs : []).slice(-MAX_LIVE_LOGS).map(log),
  }
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}

export default {
  /** 定时任务：清口令、后台重算、备份（daily.ts） */
  async scheduled(_ctrl: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDaily(env).then(() => {}))
    // 年度总结：到点推送（发过的不再发）
    ctx.waitUntil(yearPushIfDue(env).then(() => {}, (e) => console.error('year push', String(e))))
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    const parts = url.pathname.split('/').filter(Boolean)

    // 开房间：随机一个没人用的房间号
    if (request.method === 'POST' && parts.length === 1 && parts[0] === 'rooms') {
      // 有人用脚本狂开房间会把额度吃光：同一个 IP 一分钟最多开几个
      const ip = request.headers.get('CF-Connecting-IP') ?? ''
      if (env.ROOM_LIMIT && ip && !(await env.ROOM_LIMIT.limit({ key: ip })).success) return json({ error: '创建房间过于频繁，请 1 分钟后重试' }, 429)
      const body = (await request.json().catch(() => ({}))) as { seats?: number }
      const seats = Math.max(0, Math.min(MAX_SEATS, Math.floor(body.seats ?? 0)))
      for (let i = 0; i < 30; i++) {
        const code = randomCode()
        const stub = env.ROOM.get(env.ROOM.idFromName(code))
        const res = await stub.init(code, seats)
        if (res) return json({ code, hostToken: res })
      }
      return json({ error: '暂无可用房间号，请稍后重试' }, 503)
    }

    // /rooms/<房间号> 看房间在不在；/rooms/<房间号>/ws 连上房间
    if (parts[0] === 'rooms' && parts.length >= 2) {
      const code = normalizeCode(parts[1])
      if (code.length !== CODE_LENGTH) return json({ error: '房间号无效' }, 404)
      const stub = env.ROOM.get(env.ROOM.idFromName(code))
      // 结束游戏后的复盘：说书人上传（带说书人口令），玩家读取
      if (parts[2] === 'final') {
        if (request.method === 'POST') {
          const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
          const res = await stub.setFinal(token, await request.text())
          return res === 'ok' ? json({ ok: true }) : roomError(res)
        }
        const final = await stub.getFinal()
        return final ? new Response(final, { headers: { 'Content-Type': 'application/json', ...cors } }) : json({ error: '暂无复盘' }, 404)
      }
      // 说书人为下一局开了新房间：带这个房间的说书人口令，body 是 { code: 新房间号 }
      if (parts[2] === 'next' && request.method === 'POST') {
        const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
        const body = await request.json().catch(() => null) as { code?: unknown } | null
        const res = await stub.setNext(token, String(body?.code ?? ''))
        return res === 'ok' ? json({ ok: true }) : roomError(res)
      }
      // 剧本里嵌着的角色小图（web/src/net/icons.ts）：说书人上传（带说书人口令），玩家读取
      if (parts[2] === 'icons') {
        if (request.method === 'POST') {
          const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
          const res = await stub.setIcons(token, await request.text())
          return res === 'ok' ? json({ ok: true }) : roomError(res)
        }
        return json((await stub.getIcons()) ?? {})
      }
      // 聊天里发的图片（web/src/net/images.ts）：先 POST 上来拿到编号对应的图，再发带编号的消息；GET 只给看得到那条消息的人。
      // 只存在这个房间里，跟房间一起删，不进账号、存档和备份
      if (parts[2] === 'img') {
        const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
        if (request.method === 'POST') {
          const res = await stub.putImage(token, await request.text())
          return res === 'ok' ? json({ ok: true }) : roomError(res)
        }
        const res = await stub.getImage(token, String(parts[3] ?? ''))
        return 'error' in res ? roomError(res) : json(res)
      }
      // 说书人没生成 AI 复盘：结束时坐在桌上的玩家用自己的 AI 生成了传上来（带座位口令）
      // GET 先问能不能传（生成之前问，免得白花钱），POST 传上来
      if (parts[2] === 'recap') {
        const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
        const res = request.method === 'POST' ? await stub.setRecap(token, await request.text()) : await stub.canRecap(token)
        return res === 'ok' ? json({ ok: true }) : roomError(res)
      }
      // 录音（说书人录的公聊 online/recorder.ts 带说书人口令，玩家录的私聊 player/talkRecorder.ts 带座位口令）：POST 一段，中转统一转
      if (parts[2] === 'talk' && request.method === 'POST') {
        const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
        const body = await request.json().catch(() => ({})) as { audio?: unknown; type?: unknown; seconds?: unknown; phase?: unknown; ago?: unknown }
        const res = await stub.putTalk(token, body)
        return 'error' in res ? roomError(res) : json({ ok: true, stat: res })
      }
      // AI 说书的房间：开房的人选剧本、改人数、开始、处理 AI 出错（带开房间时给的口令）
      if (parts[2] === 'aist' && request.method === 'POST') {
        const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
        const res = await stub.aistOrder(token, await request.text())
        return res === 'ok' ? json({ ok: true }) : roomError(res)
      }
      if (parts[2] === 'ws') {
        if (request.headers.get('Upgrade') !== 'websocket') return new Response('需要 WebSocket', { status: 426 })
        return stub.fetch(request)
      }
      const info = await stub.info()
      return info ? json(info) : json({ error: '房间不存在' }, 404)
    }

    // 账号：/auth/... 登录注册，/me/... 自己的存档和战绩
    if (parts[0] === 'auth' || parts[0] === 'me') return handleAccount(request, env, parts)
    if (parts[0] === 'plays' && parts.length === 3 && parts[2] === 'achievements' && request.method === 'GET') return handleEndNotes(env, decodeURIComponent(parts[1]), url.searchParams.get('tz'))
    if (parts[0] === 'community') return handleCommunity(request, env, parts, () => viewerOf(request, env))
    if (parts[0] === 'library') return handleLibrary(request, env, parts)
    if (parts[0] === 'transcribe' && parts.length === 1) return handleTranscribe(request, env)
    if (parts[0] === 'errors' && parts.length === 1) return handleErrors(request, env)
    // 管理：修正记错的战绩（admin.ts）
    if (parts[0] === 'admin') return handleAdmin(request, env, parts, url)

    // 玩家开通知时要用的公钥
    if (url.pathname === '/push-key') return env.VAPID_PUBLIC ? json({ key: env.VAPID_PUBLIC }) : json({ error: '暂未配置通知推送' }, 404)

    if (url.pathname === '/') return new Response('storyteller relay ok', { headers: cors })
    return json({ error: 'not found' }, 404)
  },
} satisfies ExportedHandler<Env>

/** userId：这个座位的玩家登录了账号，战绩记到这个账号；avatar：他挑的默认头像，玩家列表、三叉戟联机面板里显示 */
/**
 * mates：和坐下的这个人一起坐的（说书人开了 shareSeats，人多时两个人玩同一个角色，2026-12-12 用户要的）。
 * 每人自己的口令、推送、账号；信息、私信、群、选人都按座位，几个人的手机都收到，谁回都算这个座位的
 */
/** at：什么时候坐下的（坐回来、换座位接着算原来的），中途退出时看他是不是真的在玩 */
interface SeatData { token: string | null; name: string; push?: PushSub; userId?: string; avatar?: string; at?: number; mates?: SeatData[] }
/** 结算前自己离开座位的人（2026-12-18 用户要的：说书人迟迟不点结束，大家先退出了，战绩就没记上） */
interface Leaver { seat: number; token: string; name: string; userId?: string; avatar?: string; at?: number }
/** 坐下不到这么久就离开的不算在玩（旁观的人点错入座又退出来） */
const PLAYED_MS = 10 * 60 * 1000
/** 网页发来的阶段名（game/phase.ts 的 phaseLabel）：配板时还没开始 */
const SETUP_PHASE = '配版' // 界面写“配板”，这是数据，不能改

/** 坐在这个座位上的人：坐下的那个在前，一起坐的在后。没人坐是空的 */
function peopleOf(s: SeatData | undefined): SeatData[] {
  if (!s || s.token === null) return []
  return s.mates?.length ? [s, ...s.mates] : [s]
}
/** 说书人发来的提名：座位 0 到 21（21 是说书人），别的不收 */
function trialOf(v: unknown): Trial | null {
  const x = v as Trial | null, int = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max
  if (!x || !int(x.from, 21) || !int(x.to, 21)) return null
  const num = (n: unknown) => (int(n, 99) ? (n as number) : 0), result = (['up', 'tie', 'low', 'less'] as const).find((r) => r === x.result)
  return {
    from: x.from, to: x.to, ...(x.exile ? { exile: true } : {}),
    ...(Array.isArray(x.votes) && result ? { votes: [...new Set(x.votes.filter((n) => int(n, 20)))].slice(0, 21), count: num(x.count), need: num(x.need), result } : {}),
  }
}
/** 显示用的昵称：几个人一起坐时合起来（“小明、小红”） */
function seatNameOf(s: SeatData): string {
  const ps = peopleOf(s)
  return ps.length > 1 ? ps.map((p) => p.name).join('、') : s.name
}
/** 结束那一刻各座位的头像（合影用）：之后有人离座、换装扮，画的还是这一局的样子。都没有就不写 */
function avatarsOf(seats: SeatData[]): { avatars?: string[] } {
  const avatars = seats.map((s) => peopleOf(s).find((p) => p.avatar)?.avatar ?? '')
  return avatars.some(Boolean) ? { avatars } : {}
}
/** 一个座位几个人的新成就合成一份（同一个成就留级别高的），说书人的成就统计按座位显示 */
function mergeNotes(lists: (AchievementNote[] | undefined)[]): AchievementNote[] | null {
  const have = lists.filter((x): x is AchievementNote[] => !!x)
  if (have.length <= 1) return have[0] ?? null
  const byId = new Map<string, AchievementNote>()
  for (const n of have.flat()) { const o = byId.get(n.id); if (!o || n.level > o.level) byId.set(n.id, n) }
  return [...byId.values()]
}
/** 存结束名单用：只留口令、昵称、账号、头像 */
function endPerson(s: SeatData): SeatData {
  const one = (p: SeatData): SeatData => ({ token: p.token, name: p.name, ...(p.userId ? { userId: p.userId } : {}), ...(p.avatar ? { avatar: p.avatar } : {}) })
  return { ...one(s), ...(s.mates?.length ? { mates: s.mates.map(one) } : {}) }
}
interface RoomData {
  code: string
  hostToken: string
  /** 说书人登录了账号：结束一局时和登录了的玩家互相加好友，好友列表里写他在这个房间 */
  hostUserId?: string
  /** 说书人的用户名、头像：玩家和旁观的人看得到是谁在说书。还没取名字的（邮箱刚注册，默认叫“玩家”）不记 */
  host?: { name: string; avatar?: string }
  /** 说书人带的是哪个存档、以前的口令（换了设备接着带，旧设备连上来要告诉它） */
  hostGameId?: string
  /** 沿用房间开过新的一局（新网页带着 gameId 清的）：以后说书人连上必须带 gameId，旧版网页的上一局页面也连不上 */
  gameLocked?: true
  oldHostTokens?: string[]
  seats: SeatData[]
  /** 剧本里嵌着的角色小图的编号（图另存在 icons 键下） */
  icons?: string
  /** 聊天里发过的图片（图另存在 img:<编号> 键下） */
  images?: ChatImage[]
  phase: string
  night: boolean
  script?: ScriptInfo
  /** 说书人的推送订阅：玩家私信、回复时提醒说书人 */
  hostPush?: PushSub
  ended?: EndedInfo
  /** 玩家评选 MVP：votes 是座位口令 → 投给哪个座位（换了人的座位那票就不算了）；公布后存下结果，不能再改 */
  mvp?: { votes: Record<string, number>; result?: { counts: number[]; winners: number[] } }
  /** 战绩里的复盘已经存了评选结果。2026-12-05 以前公布的没存，说书人重新连上时补记一次（见 backfillMvp） */
  mvpDetail?: boolean
  /** 玩家给说书人的赞（true）、踩（false）：座位口令 → 赞还是踩（换了人的座位不算），新的一局清掉 */
  rating?: Record<string, boolean>
  /** 说书人公布了赞踩，不能再改 */
  ratingClosed?: boolean
  /** 公布那一刻的赞踩数：之后有人离座、被移出也不变（2026-12-21 以前按还坐着的人现数，走一个少一个） */
  ratingResult?: { up: number; down: number }
  /** AI 说书的局计不计入战绩：座位口令 → 计入还是不计入，定下来以后存结果和票数。没定、定了不计入时不记战绩（recordPlays） */
  count?: { votes: Record<string, boolean>; result?: boolean; yes?: number; no?: number; /** 剧本库的“开过 N 局”已经加过 */ listed?: true }
  /** 这一局谁扔了几个道具、决斗赢了几次（giftTally.ts），结束时算成 tally、从头数 */
  toss?: GiftCount
  tally?: GiftTally
  /** 到这个时刻 MVP 和赞踩还没公布就自动公布（游戏结束后 10 分钟，用户 2026-12-31 从 1 小时改的） */
  revealAt?: number
  /** 说书人为下一局开的新房间：还停在这个房间的人点一下就过去 */
  nextRoom?: string
  /** 说书人发给所有人的场上情况：换了阶段、结束了就删 */
  notice?: TableNotice
  /** 白天正在进行的提名、最后一次投票的结果，玩家的小镇上画出来：换了阶段就删 */
  trial?: Trial
  /** 站在处决台上的人，null 是没有人；没写是不公开 */
  block?: number | null
  /** 每个存档（gameID）第一次结束时的 endId：同一个存档又结束一次、endId 不一样，就是接着玩的另一局，战绩另起编号 */
  endIds?: Record<string, string>
  /**
   * 结束游戏那一刻每个座位是谁（座位口令、账号、昵称）。之后再记战绩（AI 复盘好了再传、公布 MVP、结束后才登录）只认这份名单：
   * 结束后换了座位、换了人、改了座位数，都不会把这局记到别人头上。key 认是不是同一次结束（存档编号 + 结束记录编号），新的一局清掉。
   * 座位口令不能发给别人（roomInfo 不发它）
   */
  endSeats?: { key: string; seats: SeatData[] }
  /** 这一局开始以后、结束以前自己离开座位的人：到结束时座位还空着（或者一起坐的还有空位），照样算这一局的人（withLeavers） */
  leavers?: Leaver[]
  /** 这个房间一共结束过几局：ended.version 跟着它往上加，新的一局也不从 1 重来（玩家手机按 version 认复盘，重来会拿到上一局的） */
  endedSeq?: number
  timer?: TimerInfo | null
  alive?: boolean[]
  deadVote?: boolean[]
  /** 死了的人怎么死的（白天跟着死活一起同步） */
  deaths?: PublicDeath[]
  messages: RoomMessage[]
  whispers?: Whisper[]
  /** 旁观的人：id 给说书人看（移出旁观用），token 是旁观的人自己存着重连用的 */
  spectators?: { id: string; token: string; name: string; ask?: 'wait' | 'no' }[]
  /** 旁观聊天室：旁观的人和说书人能看、能发，玩家看不到；新的一局清掉 */
  watchChat?: WatchMessage[]
  /** 说书人允许旁观的人看魔典（魔典、夜晚顺序、记录单独存在 live 键里）；live 字段是旧版本存的，不再用 */
  watchGrimoire?: boolean
  /** 说书人允许两个人坐同一个座位（见 SeatData 的 mates） */
  shareSeats?: boolean
  /** 房间规则：说书人写的，所有人都看得到，新的一局照旧 */
  rules?: string
  /** 说书人正在录公聊转文字：玩家手机上一直写着（transcribe.ts） */
  recording?: boolean
  /**
   * 说书人允许玩家录私聊（2026-12-21 用户要的，默认允许）：玩家手机每 30 秒传一段（POST /rooms/<房间号>/talk），和说书人录的公聊一样暂存在这个房间，
   * 中转转成文字（runTalk，说书人关了网页也照样转）
   */
  privateTalk?: boolean
  /** 说书人给了 GPT Key（Key 本身存在 talkSetup 键里）：没有就用免费额度转，录音要传 WAV */
  talkKey?: boolean
  /** 正在录私聊的座位（只给说书人看） */
  talking?: number[]
  /** 有录音没转成，到这个时刻再试（闹钟叫醒） */
  talkRetryAt?: number
  /** 结束后收录音收到什么时候 */
  talkUntil?: number
  /** AI 说书的房间：没有说书人，hostToken 是房主的口令，房主也坐在桌上（aist.ts） */
  aist?: AistRoom
  /** 线上局（remote.ts）。写着 call 的只发给说书人 */
  remote?: RemoteInfo
  /** 全员录音什么时候停的（remote.ts） */
  recOff?: number
  callNight?: RemoteRoom['callNight']
  invites?: RemoteRoom['invites']
  /** 内置语音里有谁（voice.ts） */
  voice?: VoiceState
  live?: GrimoireInfo | null
  /** 说书人拉的群 */
  groups?: GroupInfo[]
  /** 玩家的拉群申请（说书人同意了就变成群） */
  groupAsks?: GroupAsk[]
  /** 游戏结束后玩家发来的这局新达成的成就：座位口令 → 列表（换了人的座位不算） */
  achievements?: Record<string, AchievementNote[]>
  /** 自动关房间：这一局什么时候结束的、下次什么时候看能不能关；hostGot 是说书人的页面已经拿到评选结果（存进他的存档） */
  autoClose?: { endedAt: number; at: number; hostGot?: true }
  updatedAt: number
}

/** 每条连接自己记着是谁 */
/** 玩家的 token 是他自己的座位口令（一个座位坐了两个人时分得清是谁）；以前的连接没记，算坐下的那个 */
/** rtc 是这条连接加入内置语音的设备编号 */
type Who = { role: 'guest' } | { role: 'host'; hidden?: boolean; rtc?: string } | { role: 'player'; seat: number; token?: string; hidden?: boolean; rtc?: string } | { role: 'spectator'; id: string; hidden?: boolean }
type PlayerWho = Extract<Who, { role: 'player' }>

/** 旁观的人的编号：从他设备上的口令和房间号算，同一台设备再来旁观还是这个编号（别人拿编号推不出口令） */
/** 旁观的人看得到魔典、录音：说书人允许了，或者是 AI 说书的房间（没有说书人可问，2026-12-30 用户定的） */
const showsLive = (data: RoomData) => !!data.watchGrimoire || !!data.aist

async function spectatorId(code: string, token: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${code}:${token}`))
  return [...new Uint8Array(hash)].slice(0, 4).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 通知的标题统一是这一句，没有正文，不说是什么事（锁屏上旁边的人也看得到） */
/** 推送只写这几句，不写内容；按订阅时那台设备的语言写 */
const PUSH_TEXT = {
  nudge: { zh: '说书人拍了拍你', en: 'The Storyteller nudged you' },
  reply: { zh: '有玩家回复了你', en: 'A player replied' },
  call: { zh: '有玩家在找你', en: 'A player is looking for you' },
  group: { zh: '群里有新消息', en: 'New group message' },
  watch: { zh: '有人申请查看魔典', en: 'A spectator asked to see the Grimoire' },
  ended: { zh: '对局已结束，前往评选本局 MVP', en: 'Game over. Vote for the MVP.' },
  night: { zh: '入夜了', en: 'Night falls' },
  day: { zh: '天亮了', en: 'Dawn breaks' },
  noms: { zh: '开始提名', en: 'Nominations are open' },
} as const
const pushText = (key: keyof typeof PUSH_TEXT, sub: PushSub) => PUSH_TEXT[key][sub.lang === 'en' ? 'en' : 'zh']
/** 存订阅时只留需要的字段 */
const keepSub = (sub: PushSub): PushSub => ({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, ...(sub.lang === 'en' ? { lang: 'en' as const } : {}), ...(sub.muteGroups ? { muteGroups: true as const } : {}) })

export class Room extends DurableObject<Env> {
  private data: RoomData | null | undefined
  /** 每个座位口令上一次传私聊录音的时刻（防止狂传） */
  private talkAt = new Map<string, number>()
  /** 说书人发来的魔典、夜晚顺序和记录（旁观的人看），单独存一个键（记录可能很长，不跟着房间每次都写） */
  private liveData: { grimoire: GrimoireInfo; story: LiveStory | null } | null | undefined
  /** AI 说书的一局（data.aist 有才用得上） */
  private aist: Aist
  /** 线上局的内置语音 */
  private voice: Voice

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // 心跳不用叫醒房间
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'))
    this.aist = new Aist(ctx, env, {
      room: () => this.data?.aist,
      seats: () => this.data?.seats.length ?? 0,
      changed: async () => { if (this.data) { await this.save(); this.broadcastRoom(this.data) } },
      arm: () => this.arm(),
      show: (g) => this.showTable(g),
      ending: (g) => this.aistEnding(g),
      recap: (recap) => this.aistRecap(recap),
      table: (script, plans) => { for (const ws of this.sockets()) if (this.who(ws).role === 'player') this.send(ws, { type: 'table', script, plans }) },
    } satisfies AistHost)
    this.voice = new Voice(env, {
      data: () => this.data ?? null,
      live: () => new Map(this.sockets(this.closing).flatMap((ws) => { const w = this.who(ws); return (w.role === 'host' || w.role === 'player') && w.rtc ? [[w.rtc, w.role === 'host' ? TELLER : w.seat] as const] : [] })),
      save: () => this.save(false),
      tell: () => { if (this.data) this.broadcastRoom(this.data) },
      use: (seconds) => this.accounts.voiceUse(seconds),
      later: (p) => ctx.waitUntil(p),
    })
  }
  /** 正在断开的那条连接：已经不算在语音里 */
  private closing?: WebSocket

  private async load(): Promise<RoomData | null> {
    if (this.data === undefined) this.data = (await this.ctx.storage.get<RoomData>('room')) ?? null
    return this.data
  }

  /**
   * 存下房间。active 是真的有人在用（入座、发消息、换阶段这些），过期时间从现在重新算；
   * 打开页面自动重连时发的（登记账号、通知，说书人重发剧本、计时）传 false，不续，
   * 不然有人隔天点开一下页面，房间就又多留一天，说书人下次开房间还会问要不要接着用
   */
  private async save(active = true) {
    if (!this.data) return
    if (active) this.data.updatedAt = Date.now()
    // 结束了、还没都公布的一定有自动公布的时刻（这个功能上线前就结束的局没有，从现在起算）
    const d = this.data
    if (d.ended && !d.revealAt && !(d.mvp?.result && d.ratingClosed && (!d.count || d.count.result !== undefined))) d.revealAt = Date.now() + REVEAL_MS
    if (d.ended) d.autoClose ??= { endedAt: Date.now(), at: Date.now() + CLOSE_MS }
    else delete d.autoClose
    await this.ctx.storage.put('room', this.data)
    await this.arm()
  }

  /** 一个房间只有一个闹钟：过期、自动公布、再转录音、AI 说书到点，哪个先到定哪个 */
  private async arm() {
    const d = this.data
    if (!d) return
    await this.ctx.storage.setAlarm(Math.min(d.updatedAt + EXPIRE_MS, d.autoClose?.at ?? Infinity, d.revealAt ?? Infinity, d.talkRetryAt ?? Infinity, d.remote?.recall ?? Infinity, this.voice.wakeAt(d), (d.aist && this.aist.wakeAt()) ?? Infinity))
  }

  /** 新开房间：已经有人用这个房间号就返回 null */
  async init(code: string, seats: number): Promise<string | null> {
    if (await this.load()) return null
    const hostToken = crypto.randomUUID()
    this.data = {
      code, hostToken, phase: '', night: false, messages: [], updatedAt: Date.now(),
      seats: Array.from({ length: seats }, () => ({ token: null, name: '' })),
    }
    await this.save()
    return hostToken
  }

  async info(): Promise<RoomInfo | null> {
    const data = await this.load()
    return data ? this.publicRoom(data, false) : null
  }

  /** 是不是这个房间的说书人（录音转文字认人用） */
  async isHost(token: string): Promise<boolean> {
    const data = await this.load()
    return !!data && !!token && token === data.hostToken
  }

  /** 剧本里嵌着的角色小图：存下，房间信息里带上编号，玩家手机看到就来取 */
  /** 说书人为下一局开了新房间（带这个房间的说书人口令）：告诉还在这个房间的人 */
  async setNext(token: string, next: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (!token || token !== data.hostToken) return { error: '无权操作此房间', code: 'forbidden' }
    const code = normalizeCode(next)
    if (code.length !== CODE_LENGTH || code === data.code) return { error: '房间号无效' }
    data.nextRoom = code
    await this.save(false)
    this.broadcastRoom(data)
    return 'ok'
  }

  async setIcons(token: string, body: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (!token || token !== data.hostToken) return { error: '无权操作此房间', code: 'forbidden' }
    if (body.length > MAX_ICONS_TEXT + 10_000) return { error: '图片过大' }
    let b: { key?: unknown; icons?: unknown } | null
    try { b = JSON.parse(body) as typeof b } catch { return { error: '格式不正确' } }
    const key = String(b?.key ?? '').slice(0, 40)
    if (!key || !b?.icons || typeof b.icons !== 'object') return { error: '格式不正确' }
    const icons: IconMap = {}
    for (const [name, v] of Object.entries(b.icons).slice(0, MAX_ICONS)) {
      const icon = playIcon(v)
      if (icon && name) icons[name.slice(0, 30)] = icon
    }
    await this.ctx.storage.put('icons', icons)
    data.icons = key
    await this.save(false)
    this.broadcastRoom(data)
    return 'ok'
  }

  /** 这个账号是不是正在这个房间说书：带的哪个存档、有没有设备连着 */
  async hostedBy(userId: string): Promise<HostRoom | null> {
    const data = await this.load()
    if (!data?.hostGameId || data.hostUserId !== userId) return null
    return { code: data.code, gameId: data.hostGameId, online: this.sockets().some((ws) => this.who(ws).role === 'host') }
  }

  /** 管理接口：这个账号正在说书的房间现在什么样（补结束之前核对用） */
  async hostingInfo(userId: string) {
    const room = await this.hostedBy(userId)
    const data = this.data
    if (!room || !data) return null
    const person = (p: SeatData) => ({ name: p.name, ...(p.userId ? { userId: p.userId } : {}) })
    return {
      ...room, phase: data.phase, ended: data.ended ?? null, updatedAt: data.updatedAt, inside: this.sockets().length,
      seats: data.seats.map((s) => peopleOf(s).map(person)),
      leavers: (data.leavers ?? []).map((l) => ({ seat: l.seat, name: l.name, ...(l.userId ? { userId: l.userId } : {}) })),
    }
  }

  /**
   * 站长后台：关掉还没开局的、已经结束的房间，正在进行的只能先结束。结束了的 1 小时后也会自己关（closeEnded）。关之前先把 MVP、赞踩、计不计入都定下来，记进战绩
   */
  async closeIdle(): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (!data.ended && (data.aist ? data.aist.stage === 'play' || data.aist.stage === 'over' : data.phase && data.phase !== SETUP_PHASE)) return { error: '对局进行中，无法关闭' }
    if (data.ended && data.revealAt) await this.autoReveal(data)
    await this.wipe(data.code, '管理员关闭了房间')
    return 'ok'
  }

  /**
   * 结束 1 小时了：关掉房间，返回关了没有。战绩、AI 复盘都不靠房间（recapSpread.ts 会直接改战绩）。
   * 录音还没转完的、说书人还没拿到评选结果的（他一结束就关了网页）先不关，最多等到结束后 24 小时
   */
  private async closeEnded(data: RoomData): Promise<boolean> {
    const c = data.autoClose
    if (!data.ended || !c || Date.now() < c.at) return false
    if (data.revealAt) await this.autoReveal(data)
    const waiting = (!data.aist && !c.hostGot && !this.hostHere()) || (await this.talkIndex()).length > 0
    if (waiting && Date.now() < c.endedAt + EXPIRE_MS) { c.at = Date.now() + CLOSE_AGAIN_MS; return false }
    await this.wipe(data.code, '对局已结束，房间已自动关闭')
    return true
  }

  private hostHere() { return this.sockets().some((ws) => this.who(ws).role === 'host') }

  /** 管理接口：结束的结果没送到时替说书人补上，只认他正在带的这一局，已经结束了的不动 */
  async finalFor(userId: string, gameId: string, body: string): Promise<'ok' | RoomError> {
    const room = await this.hostedBy(userId)
    const data = this.data
    if (!room || !data || room.gameId !== gameId) return { error: '房间不存在' }
    if (data.ended) return { error: '已结束' }
    try { if ((JSON.parse(body) as { game?: { gameID?: unknown } }).game?.gameID !== gameId) return { error: '对局不匹配' } } catch { return { error: '格式不正确' } }
    return this.setFinal(data.hostToken, body)
  }

  /**
   * 说书人存了新的 AI 复盘、站长后台补 AI 复盘（recapSpread.ts）：这一局结束了才收，换掉原来的（说书人或玩家生成的都换），
   * 和说书人传的一样发给所有人、记进战绩；不写是谁生成的。和现有的一样就不动
   */
  async ownerRecap(gameId: string, body: string): Promise<string> {
    const data = await this.load()
    if (!data?.ended) return '对局尚未结束'
    if (body.length > 200_000) return '复盘内容过大'
    let final: FinalInfo
    try { final = JSON.parse((await this.ctx.storage.get<string>('final')) ?? '') as FinalInfo } catch { return '暂无复盘' }
    if ((final.game as { gameID?: unknown } | null)?.gameID !== gameId) return '对局不匹配'
    let recap: unknown
    try { recap = JSON.parse(body) } catch { return '格式不正确' }
    if (!recap || typeof recap !== 'object' || Array.isArray(recap)) return '格式不正确'
    if (JSON.stringify(final.recap ?? null) === JSON.stringify(recap)) return 'ok'
    if (final.recap) this.dropStaleMvp(data, final.recap, recap)
    const { recapBy: _by, ...rest } = final
    const next: FinalInfo = { ...rest, recap }
    await this.ctx.storage.put('final', JSON.stringify(next))
    const { recapBy: _was, ...ended } = data.ended
    data.ended = { ...ended, version: (data.endedSeq = (data.endedSeq ?? data.ended.version) + 1) }
    await this.save()
    this.broadcastRoom(data)
    await this.recordPlays(data, next, data.ended.results)
    return 'ok'
  }

  /** 站长后台看一局的结算（owner.ts）：和说书人看到的房间一样（MVP、赞踩、成就统计、座位昵称），只给这一局 */
  async ownerView(gameId: string): Promise<RoomInfo | null> {
    const data = await this.load()
    if (!data || (data.ended?.gameId ?? data.hostGameId) !== gameId) return null
    return this.roomInfo(data)
  }

    /** 说书人换一台设备接着带（同一个账号、同一个存档）：换新口令，原来那台断开，玩家不受影响 */
  async takeHost(userId: string, gameId: string): Promise<TakenRoom | null> {
    const room = await this.hostedBy(userId)
    const data = this.data
    if (!room || !data || room.gameId !== gameId) return null
    data.oldHostTokens = [...(data.oldHostTokens ?? []), data.hostToken].slice(-5)
    data.hostToken = crypto.randomUUID()
    // 通知是那台设备的，新的这台连上会再登记
    delete data.hostPush
    for (const ws of this.sockets()) {
      if (this.who(ws).role !== 'host') continue
      ws.serializeAttachment({ role: 'guest' } satisfies Who)
      this.send(ws, MOVED)
      try { ws.close(1000, 'moved') } catch { /* 已经断了 */ }
    }
    await this.save()
    this.broadcastRoom(data)
    return { code: data.code, hostToken: data.hostToken, online: room.online }
  }

  async getIcons(): Promise<IconMap | null> {
    return (await this.ctx.storage.get<IconMap>('icons')) ?? null
  }

  /** 说书人结束游戏、或者 AI 复盘好了：存下复盘，告诉所有人。第一次结束时给每个人推送提醒 */
  async setFinal(token: string, body: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (!token || token !== data.hostToken) return { error: '无权操作此房间', code: 'forbidden' }
    if (body.length > 1_800_000) return { error: '复盘内容过大' }
    let final: FinalInfo
    try { final = JSON.parse(body) as FinalInfo } catch { return { error: '格式不正确' } }
    if (final.winner !== 'good' && final.winner !== 'evil') return { error: '缺少胜利方信息' }
    // 群聊只给说书人和他的 AI 看：网页发之前已经去掉了，这里再挡一次
    final.game = withoutGroups(final.game)
    const first = !data.ended
    const gameID = (final.game as { gameID?: unknown } | null)?.gameID
    // 同一次结束再传（比如 AI 复盘好了）沿用第一次的座位名单，别的就是新的一次结束，按现在的座位记
    const key = `${typeof gameID === 'string' ? gameID.slice(0, 64) : ''}|${typeof final.endId === 'string' ? final.endId.slice(0, 64) : ''}`
    const sameEnd = !!data.ended && data.endSeats?.key === key
    if (!sameEnd || !data.endSeats) {
      if (data.ended) {
        // 接着玩、又结束了一次：上一次的 MVP、赞踩、成就不带过来，大家重新投
        await this.revealIfVoted(data)
        delete data.mvp
        delete data.mvpDetail
        delete data.rating
        delete data.ratingClosed
        delete data.ratingResult
        delete data.achievements
        delete data.count
        delete data.autoClose
      }
      if (data.aist) data.count = { votes: {} }
      const seats = this.withLeavers(data)
      data.endSeats = { key, seats }
      data.tally = tallyOf(data.toss, (k) => (k === HOST_KEY ? 21 : seats.findIndex((s) => peopleOf(s).some((p) => p.token === k))))
      delete data.toss
      delete data.leavers
      data.revealAt = Date.now() + REVEAL_MS
      data.talkUntil = Date.now() + TALK_LATE_MS
    }
    const results = Array.from({ length: data.endSeats.seats.length }, (_, i) => !!final.results?.[i])
    // 同一次结束说书人又传了一次但没带 AI 复盘：玩家代替生成的那份留着（说书人自己生成了就用说书人的）
    let recapBy: FinalInfo['recapBy']
    if (sameEnd && !final.recap && data.ended?.recapBy) {
      const old = await this.ctx.storage.get<string>('final')
      try {
        const prev = old ? JSON.parse(old) as FinalInfo : null
        if (prev?.recap && prev.recapBy) { final = { ...final, recap: prev.recap, recapBy: prev.recapBy }; recapBy = prev.recapBy }
      } catch { /* 坏了就不留 */ }
    } else delete final.recapBy
    const version = (data.endedSeq = (data.endedSeq ?? data.ended?.version ?? 0) + 1)
    data.ended = { winner: final.winner, results, version }
    const playId = this.playIdOf(data, final)
    data.ended = {
      winner: final.winner, results, version,
      ...(typeof gameID === 'string' && gameID ? { gameId: gameID.slice(0, 64) } : {}),
      ...(playId !== (typeof gameID === 'string' ? gameID.slice(0, 64) : '') ? { playId } : {}),
      ...(recapBy ? { recapBy } : {}),
    }
    // 同一次结束换了一份 AI 复盘：按旧复盘算的“AI 点赞”撤掉（见 dropStaleMvp）
    if (sameEnd) {
      try {
        const prev = JSON.parse((await this.ctx.storage.get<string>('final')) ?? 'null') as FinalInfo | null
        if (prev?.recap) this.dropStaleMvp(data, prev.recap, final.recap)
      } catch { /* 坏了就不管 */ }
    }
    // 结束那一刻各座位的昵称：复盘长图画在座位下面（之后大家离座、换人也还是这一局的人）
    const names = data.endSeats.seats.map(seatNameOf)
    await this.ctx.storage.put('final', JSON.stringify({ ...final, results, names, ...avatarsOf(data.endSeats.seats) }))
    await this.save()
    this.broadcastRoom(data)
    // 结束了：玩家、没被允许看魔典的旁观也看得到录音转的文字
    if (first) for (const ws of this.sockets()) if (this.who(ws).role === 'player' || (this.who(ws).role === 'spectator' && !showsLive(data))) await this.sendAllTalk(ws)
    if (first) data.seats.forEach((_, seat) => this.notify(data, seat, 'ended'))
    await this.recordPlays(data, final, results)
    return 'ok'
  }

  /**
   * AI 复盘换了一份（说书人重新生成）：以前被评为 MVP、现在不是的座位，手机上按旧复盘算的“AI 点赞”“双料 MVP”从成就统计里撤掉。
   * 还在结算页的人会按新复盘重算再发；已经走了的人不会，不撤的话说书人的成就统计里就留着给错了人的 AI 点赞
   */
  private dropStaleMvp(data: RoomData, oldRecap: unknown, newRecap: unknown) {
    const list = data.achievements
    if (!list) return
    ;(data.endSeats?.seats ?? data.seats).forEach((s, seat) => {
      if (!mvpOf(oldRecap, seat).length || mvpOf(newRecap, seat).length) return
      for (const p of peopleOf(s)) {
        const notes = list[p.token!]
        if (notes) list[p.token!] = notes.filter((n) => n.id !== 'mvp' && n.id !== 'doubleMvp')
      }
    })
  }

  /**
   * 说书人没设 AI、没生成复盘时，房间里坐着的玩家可以用自己的 AI 代替生成：只在还没有复盘时收下，
   * 和说书人传的一样发给所有人、记进战绩（AI 评的 MVP）。说书人之后自己生成了就换成说书人的。
   * 结束后才坐下的人也可以（比如大家都离座了，有人回来补生成）：复盘只是按存档写的，不是投票，不影响谁记这局
   */
  private async recapTarget(data: RoomData | null, token: string): Promise<RoomError | { final: FinalInfo; by: RecapBy }> {
    if (!data) return { error: '房间不存在' }
    if (!data.ended) return { error: '对局尚未结束' }
    const ends = data.endSeats?.seats ?? []
    const find = (list: SeatData[]) => {
      for (let i = 0; i < list.length; i++) {
        const p = peopleOf(list[i]).find((x) => x.token === token)
        if (p) return { seat: i, name: p.name }
      }
      return { seat: -1, name: '' }
    }
    let { seat, name } = token ? find(ends) : { seat: -1, name: '' }
    if (seat < 0 && token) ({ seat, name } = find(data.seats))
    if (seat < 0) return { error: '当前未入座此房间', code: 'not-seated' }
    const raw = await this.ctx.storage.get<string>('final')
    if (!raw) return { error: '暂无复盘' }
    let final: FinalInfo
    try { final = JSON.parse(raw) as FinalInfo } catch { return { error: '暂无复盘' } }
    return this.noRecapYet(data, final) ?? { final, by: { seat, name: name.slice(0, 40) } }
  }

  /** 已经有复盘、正在写的不收 */
  private noRecapYet(data: RoomData, final: FinalInfo): RoomError | null {
    if (data.aist?.recap === 'busy') return { error: '正在生成 AI 复盘' }
    return final.recap ? { error: '已存在 AI 复盘', code: 'has-recap' } : null
  }

  /** 这个房间结束了的是不是这一局（playId 是战绩里的编号） */
  private async endedAs(playId: string): Promise<{ data: RoomData; final: FinalInfo } | null> {
    const data = await this.load(), raw = await this.ctx.storage.get<string>('final')
    if (!data?.ended || !raw) return null
    try {
      const final = JSON.parse(raw) as FinalInfo
      return this.playIdOf(data, final) === playId ? { data, final } : null
    } catch { return null }
  }

  /**
   * 退出房间以后从战绩里、站长后台补 AI 复盘（recapSpread.ts）：房间还开着这一局就走这里，和在结算页上代替生成一样。
   * 不是这一局返回 null；recap 是 null 只问能不能补。by 是哪个玩家，站长没打这局就没有
   */
  async playRecap(playId: string, recap: string | null, by?: RecapBy): Promise<'ok' | RoomError | null> {
    const it = await this.endedAs(playId)
    if (!it) return null
    const no = this.noRecapYet(it.data, it.final)
    if (no) return no
    if (recap !== null) await this.putRecap(it.data, it.final, JSON.parse(recap), by)
    return 'ok'
  }

  /** 管理接口改胜负（admin.ts）：房间里的结算、战绩一起改 */
  async fixWinner(playId: string, winner: 'good' | 'evil'): Promise<boolean> {
    const it = await this.endedAs(playId)
    if (!it?.final.roles?.length) return false
    const { data } = it, final = withWinner(it.final, winner)
    await this.ctx.storage.put('final', JSON.stringify(final))
    data.ended = { ...data.ended!, winner, results: final.results, version: (data.endedSeq = (data.endedSeq ?? data.ended!.version) + 1) }
    await this.save()
    this.broadcastRoom(data)
    await this.recordPlays(data, final, final.results)
    return true
  }

  /** 生成之前先问一下能不能传，免得 AI 白花钱：能传返回 ok */
  async canRecap(token: string): Promise<'ok' | RoomError> {
    const res = await this.recapTarget(await this.load(), token)
    return 'error' in res ? res : 'ok'
  }

  async setRecap(token: string, body: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    const target = await this.recapTarget(data, token)
    if ('error' in target) return target
    if (!data?.ended) return { error: '对局尚未结束' }
    if (body.length > 200_000) return { error: '复盘内容过大' }
    let recap: unknown
    try { recap = JSON.parse(body) } catch { return { error: '格式不正确' } }
    if (!recap || typeof recap !== 'object' || Array.isArray(recap)) return { error: '格式不正确' }
    await this.putRecap(data, target.final, recap, target.by)
    return 'ok'
  }

  /** 存下 AI 复盘，发给所有人，记进战绩。by 是哪个玩家生成的 */
  private async putRecap(data: RoomData, old: FinalInfo, recap: unknown, by?: RecapBy) {
    if (!data.ended) return
    const more = by ? { recapBy: by } : {}
    const final: FinalInfo = { ...old, recap, ...more }
    await this.ctx.storage.put('final', JSON.stringify(final))
    data.ended = { ...data.ended, ...more, version: (data.endedSeq = (data.endedSeq ?? data.ended.version) + 1) }
    await this.save()
    this.broadcastRoom(data)
    await this.recordPlays(data, final, data.ended.results)
  }

  /** 登录了账号的玩家：把这一局记进他的战绩（同一局再传一次就更新） */
  /** only：只记这一个座位（游戏结束后才登录的人），同桌的人还是按整桌算 */
  /**
   * 这次结束记进战绩用的编号：存档的 gameID；同一个存档里接着玩的第二局（结束游戏的记录编号不一样）另起一个编号，不把上一局的盖掉。
   * 第一次见到的结束记录编号记进 data.endIds（调用的人负责存）
   */
  private playIdOf(data: RoomData, final: FinalInfo): string {
    const game = (final.game ?? {}) as { gameID?: unknown }
    const base = typeof game.gameID === 'string' && game.gameID ? game.gameID.slice(0, 64) : `${data.code}-${data.ended?.version ?? 0}`
    const endId = typeof final.endId === 'string' ? final.endId.slice(0, 64) : ''
    if (!endId) return base
    const firsts = data.endIds ?? {}
    if (!firsts[base]) {
      data.endIds = Object.fromEntries([...Object.entries(firsts), [base, endId]].slice(-20))
      return base
    }
    return firsts[base] !== endId ? `${base}-${endId.slice(0, 8)}` : base
  }

  /** 战绩、站长后台里点开一局看的复盘：录音、MVP、赞踩、AI 说书的判定都在里面 */
  private async detailOf(data: RoomData, final: FinalInfo, results: boolean[]): Promise<string> {
    const counts = data.mvp?.result?.counts, mvp = counts?.some((c) => c > 0) ? { counts, winners: mvpWinners(counts) } : undefined
    const rating = data.ratingClosed ? data.ratingResult ?? this.countRatings(data) : undefined
    const talk = (await this.ctx.storage.get<TalkLine[]>('talkText')) ?? []
    return JSON.stringify(slimFinal({
      ...final, results, names: (data.endSeats?.seats ?? data.seats).map((s) => (s.token !== null ? seatNameOf(s) ?? '' : '')), ...avatarsOf(data.endSeats?.seats ?? data.seats),
      ...(mvp ? { mvp } : {}), ...(data.tally ? { gifts: data.tally } : {}), ...(talk.length ? { talk } : {}), ...(rating && rating.up + rating.down ? { rating } : {}),
      ...(data.count?.result !== undefined ? { count: { yes: data.count.yes ?? 0, no: data.count.no ?? 0 } } : {}),
      ...(data.aist ? { aist: true, rulings: (await this.aist.game())?.rulings } : {}), ...(data.hostUserId ? {} : { noHost: true }),
    }))
  }

  /** 站长后台：没有说书人账号的房间（AI 说书、说书人没登录）现在什么样。AI 说书的不带身份和判定，站长自己可能就在这一局里 */
  async looseInfo() {
    const data = await this.load(), r = data?.aist
    if (!data || (!r && data.hostUserId)) return null
    return {
      code: data.code, gameId: data.ended?.playId ?? data.ended?.gameId ?? r?.gameId ?? '', playName: data.script?.name ?? '', online: r ? this.seatedPlayers(data).length > 0 : this.sockets().some((ws) => this.who(ws).role === 'host'), phase: !r || r.stage === 'play' || r.stage === 'over' ? data.phase : '', updatedAt: data.updatedAt,
      ended: data.ended ?? null, inside: this.sockets().length, ...(r ? { aist: { stage: r.stage, ...(r.stuck ? { stuck: r.stuck } : {}) } } : {}), seats: data.seats.map((s) => peopleOf(s).map((p) => ({ name: p.name }))),
      leavers: (data.leavers ?? []).map((l) => ({ seat: l.seat, name: l.name })),
    }
  }
  /**
   * 站长后台：没有说书人账号的房间的整局，带上群聊（玩家的战绩里没有）。结束了的都能看，投了不计入、没有人登录的也行；
   * 没结束的只有 AI 说书能看（live，网页上先问过），别的房间中转这边没有存档
   */
  async looseGame(live = false): Promise<string | null> {
    const data = await this.load()
    if (!data || (!data.aist && data.hostUserId)) return null
    const raw = data.ended && await this.ctx.storage.get<string>('final')
    const g = !raw && live && data.aist ? await this.aist.game() : null
    const final = raw ? JSON.parse(raw) as FinalInfo : g && tableOf(g, data.aist!.gameId, this.withLeavers(data).map((s) => (s.token !== null ? seatNameOf(s) : '')))
    if (!final) return null
    const slim = JSON.parse(await this.detailOf(data, final, final.results)) as FinalInfo
    const groups = await this.saidGroups(data)
    return JSON.stringify({ ...slim, ...(raw ? {} : { live: true }), ...(groups.length ? { game: { ...(slim.game as object), groupChats: groups } } : {}) })
  }

  /** 投了不计入战绩的 AI 说书：谁的战绩里都没有，整局给站长留一份，房间删了也在 */
  async keepForOwner(): Promise<boolean> {
    const data = await this.load()
    if (!data?.aist || data.count?.result !== false) return false
    try {
      const raw = await this.looseGame()
      if (!raw) return false
      const final = JSON.parse(raw) as FinalInfo, gameId = this.playIdOf(data, final), endedAt = Number((final.game as { endedAt?: unknown } | undefined)?.endedAt)
      const info: OwnerPlay = {
        gameId, playName: data.script?.name ?? '', endedAt: endedAt > 0 ? Math.round(endedAt) : data.updatedAt, winner: final.winner, players: data.seats.length, aist: true, uncounted: true,
        people: this.withLeavers(data).flatMap((s, seat) => (s.token !== null ? [{ uid: peopleOf(s).find((p) => p.userId)?.userId ?? '', name: seatNameOf(s) ?? '', seat }] : [])),
      }
      return await this.accounts.putKeptPlay(gameId, JSON.stringify(info), raw)
    } catch (e) { console.log('keep play failed', String(e)); return false }
  }

  /** 管理接口查 AI 说书的判定：结束了的才给，没计入战绩的也行。只有座位、角色和判定，不带聊天和录音 */
  async aistRulings() {
    const data = await this.load(), g = data?.aist && data.ended ? await this.aist.game() : null
    if (!data || !g) return null
    return {
      code: data.code, playName: data.script?.name ?? '', winner: data.ended!.winner, bluffs: g.bluffs,
      seats: this.withLeavers(data).map((s, i) => ({ seat: i + 1, name: s.token !== null ? seatNameOf(s) ?? '' : '', card: g.seats[i]?.card ?? '', role: g.seats[i]?.role ?? '', side: g.seats[i]?.side ?? '' })),
      rulings: g.rulings,
    }
  }

  /** 有内容的群（AI 说书的群里总有一句说明，要玩家说过话才算）。结算时存的那份（final）去掉了群聊，要从对局、房间里拿 */
  private async saidGroups(data: RoomData): Promise<GroupInfo[]> {
    if (!data.aist) return (data.groups ?? []).filter((x) => x.messages.length)
    return ((await this.aist.game())?.groups ?? []).filter((x) => x.messages.some((m) => m.from >= 0)).map(({ by: _by, ...x }) => x)
  }

  private async recordPlays(data: RoomData, final: FinalInfo, results: boolean[], only?: number) {
    const game = (final.game ?? {}) as { gameID?: unknown; playName?: unknown; endedAt?: unknown }
    const known = { ...(data.endIds ?? {}) }
    const gameId = this.playIdOf(data, final)
    if (JSON.stringify(known) !== JSON.stringify(data.endIds ?? {})) await this.save(false)
    const playName = typeof game.playName === 'string' ? game.playName.slice(0, 60) : ''
    // 结束的结果可能晚到（当时没送到，后来补发的）：按存档里点结束的时刻记，离谱的（设备时钟不对）不用
    const at = Number(game.endedAt)
    const now = at > Date.now() - 3 * 24 * 60 * 60 * 1000 && at < Date.now() ? Math.round(at) : Date.now()
    // 复盘也精简一份存到玩家账号里：房间一小时后就关了，战绩里还能点开看（画出来和结算页一样）
    // 玩家评选 MVP 的结果（公布了才有，公布时会再记一遍）和座位昵称也存进去，战绩里点开一局能看到谁当选
    // 没人投票的（到点自动公布的）不记：不然大家都记成“没当选”，拉低 MVP 率
    const counted = data.mvp?.result?.counts
    const mvpResult = counted?.some((c) => c > 0) ? { counts: counted, winners: mvpWinners(counted) } : undefined
    // 按结束时的座位名单记（以前的房间没有名单，按现在的座位）
    const seats = data.endSeats?.seats ?? data.seats
    const detail = await this.detailOf(data, final, results)
    const alive = (final.game as { playersIsAlive?: unknown } | null)?.playersIsAlive
    // 一个座位坐了两个人：两个人的战绩都记这个座位
    const people = seats.flatMap((s, seat) => peopleOf(s).map((p) => ({ p, seat })))
    // AI 说书的局，大家还没投出来、投了不计入的：不记战绩。好友、能给剧本打分照旧
    const held = !!data.count && data.count.result !== true
    // 入座以后把账号删了的不记：不然又给他存下一份，删不掉了。查不到（出错）就照记
    const ids = [...new Set(people.flatMap(({ p }) => (p.userId ? [p.userId] : [])))]
    const there = new Set(ids.length ? await this.accounts.existing(ids).catch(() => ids) : [])
    await Promise.all(people.map(async ({ p: s, seat }) => {
      if (held || !s.userId || !there.has(s.userId) || (only !== undefined && seat !== only)) return
      const role = final.roles?.[seat]
      const icon = playIcon(role?.icon)
      try {
        await this.env.USERDATA.get(this.env.USERDATA.idFromName(s.userId)).recordPlay({
          gameId, roomCode: data.code, playName, seat, playerCount: seats.length, nickname: s.name,
          role: String(role?.name ?? '').slice(0, 30), evil: !!role?.evil, win: results[seat], winner: final.winner as 'good' | 'evil', endedAt: now,
          ...(typeof role?.team === 'string' && role.team ? { team: role.team.slice(0, 20) } : {}),
          ...(icon ? { icon } : {}),
          ...(Array.isArray(alive) && typeof alive[seat] === 'boolean' ? { alive: alive[seat] as boolean } : {}),
          perf: seatPerf(final.game, seat, final.roles),
          mvp: mvpOf(final.recap, seat),
          // 评选公布了才有：没当选也记 false，好算 MVP 率
          ...(mvpResult ? { peerMvp: mvpResult.winners.includes(seat) } : {}),
          ...(mvpResult?.counts[seat] ? { peerVotes: mvpResult.counts[seat] } : {}),
          ...(mvpResult ? { peerVoters: mvpResult.counts.reduce((a, b) => a + b, 0) } : {}),
          // 间谍、寡妇在手机上看了魔典（看完了的，没看就被收回的不算）
          ...(data.messages.some((m) => m.kind === 'grimoire' && m.seat === seat && m.readAt && !m.cancelled) ? { sawGrimoire: true } : {}),
          // 和另一个人坐同一个座位（成就“同舟共济”）
          ...(peopleOf(seats[seat]).length > 1 ? { shared: true } : {}),
          ...(data.aist ? { aist: true } : {}),
          // 同桌也登录了账号的人（显示名字时按编号查，见 accountRoutes）
          mates: people.flatMap(({ p: o, seat: i }) => (o !== s && o.userId && there.has(o.userId) ? [{ id: o.userId, evil: !!final.roles?.[i]?.evil }] : [])),
        }, detail)
      } catch (e) { console.log('record play failed', String(e)) }
    }))
    // 对照表：这一局记在了哪些账号上（说书人结算页取重算的成就用）
    const users = people.flatMap(({ p: s, seat }) => (s.userId && there.has(s.userId) && (only === undefined || seat === only) ? [{ gameId, userId: s.userId }] : []))
    if (users.length && !held) {
      try { await this.accounts.addPlayUsers(users) } catch (e) { console.log('play users failed', String(e)) }
      // AI 说书的群聊留给站长看，房间删了也在
      const groups = data.aist ? await this.saidGroups(data) : []
      if (groups.length) { try { await this.accounts.putPlayChats(gameId, JSON.stringify(groups)) } catch (e) { console.log('play chats failed', String(e)) } }
    }
    // 不计入的：之后公布了 MVP、生成了复盘，站长那份也跟着换
    if (held && only === undefined) await this.keepForOwner()
    if (data.hostUserId && only === undefined) {
      try { await this.accounts.notePlayHost({ playId: gameId, gameId: String(game.gameID ?? '').slice(0, 64) || gameId, userId: data.hostUserId, room: data.code }) } catch (e) { console.log('play host failed', String(e)) }
    }
    // 剧本库的“开过 N 局”：平时由说书人的网页报（net/library.ts 的 reportPlay），AI 说书没有说书人，在这里加。和战绩一样投了不计入的不加，一局只加一次
    if (data.aist && data.count?.result && !data.count.listed) {
      data.count.listed = true
      await this.save(false)
      try { await noteScriptEnded(this.env, final.game) } catch (e) { console.log('count script failed', String(e)) }
    }
    // 玩完了这份剧本：说书人和登录了的玩家能在剧本库给它打分
    try { await noteScriptPlayed(this.env, final.game, [...new Set([...users.map((u) => u.userId), ...(data.hostUserId ? [data.hostUserId] : [])])]) } catch (e) { console.log('note script failed', String(e)) }
    // 一起玩了一局：说书人和登录了的玩家互相加好友（删过的不再加回来）。结束后才登录的人也加上
    const together = [...people.flatMap(({ p: s }) => (s.userId ? [s.userId] : [])), ...(data.hostUserId ? [data.hostUserId] : [])]
    if (together.length > 1 && (only === undefined || peopleOf(seats[only]).some((p) => p.userId))) {
      try { await this.accounts.addFriendsAmong(together) } catch (e) { console.log('friends failed', String(e)) }
    }
  }

  async getFinal(): Promise<string | null> {
    const data = await this.load()
    if (!data) return null
    const raw = (await this.ctx.storage.get<string>('final')) ?? null
    // 以前结束的局没存座位昵称（复盘长图要用）：按结束时的座位名单补上
    if (raw && data.endSeats) {
      try {
        const final = JSON.parse(raw) as FinalInfo
        if (!final.names) return JSON.stringify({ ...final, names: data.endSeats.seats.map((s) => (s.token !== null ? seatNameOf(s) ?? '' : '')) })
      } catch { /* 坏了就原样给 */ }
    }
    return raw
  }

  async alarm() {
    const data = await this.load()
    if (data && Date.now() - data.updatedAt < EXPIRE_MS) {
      if (await this.closeEnded(data)) return
      if (data.revealAt && Date.now() >= data.revealAt) await this.autoReveal(data)
      if (data.talkRetryAt && Date.now() >= data.talkRetryAt) { delete data.talkRetryAt; await this.checkTalkLater(); this.kickTalk() }
      if (data.aist) await this.aist.wake()
      await this.voice.wake()
      // 召集到点了：所有人回广场
      if (data.remote?.recall && Date.now() >= data.remote.recall) this.broadcastRoom(data)
      // 重新定闹钟：下一次自动公布、再试没转成的录音，或者房间过期
      await this.save(false)
      return
    }
    await this.wipe(data?.code)
  }

  /** 关掉房间，存的全删 */
  private async wipe(code?: string, message?: string) {
    this.closeAll(message)
    this.aist.drop()
    await this.ctx.storage.deleteAll()
    this.data = null
    this.liveData = null
    await this.roomGone(code)
  }

  async fetch(): Promise<Response> {
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ role: 'guest' } satisfies Who)
    return new Response(null, { status: 101, webSocket: client })
  }

  // ——— 连接 ———
  private who(ws: WebSocket): Who {
    return (ws.deserializeAttachment() as Who | null) ?? { role: 'guest' }
  }

  private sockets(except?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    try { ws.send(JSON.stringify(msg)) } catch { /* 已经断了 */ }
  }

  private roomInfo(data: RoomData, except?: WebSocket): RoomInfo {
    const online = new Set<number>()
    const watching = new Set<string>()
    let hostOnline = false
    for (const ws of this.sockets(except)) {
      const w = this.who(ws)
      if (w.role === 'player') online.add(w.seat)
      if (w.role === 'host') hostOnline = true
      if (w.role === 'spectator') watching.add(w.id)
    }
    const achievements = data.achievements ?? {}
    tidy(data)
    this.voice.sweep(data)
    const mics = this.voice.mics(data)
    return {
      ...(data.remote ? { remote: data.remote } : {}),
      ...(mics?.length ? { mics } : {}),
      ...(this.voice.ready ? { canVoice: true } : {}),
      code: data.code,
      ...(data.icons ? { icons: data.icons } : {}),
      phase: data.phase,
      night: data.night,
      // AI 说书的局里正在等着加入的人，座位已经有了、桌上还没有他
      alive: data.aist && data.alive ? data.seats.map((_, i) => data.alive?.[i] ?? true) : data.alive ?? [],
      deadVote: data.deadVote ?? [],
      deaths: data.deaths ?? [],
      ended: data.ended ? {
        ...data.ended, mvp: this.mvpInfo(data),
        // 按结束时坐着的人：之后有人离座，他那份成就还在（成就按座位口令存，后来坐下的人拿不到）
        achievements: (data.endSeats?.seats ?? data.seats).map((s) => mergeNotes(peopleOf(s).map((p) => achievements[p.token!]))),
        rating: data.ratingResult ?? this.countRatings(data),
        ...(data.endSeats ? { names: data.endSeats.seats.map((s) => (s.token !== null ? seatNameOf(s) : '')), ...avatarsOf(data.endSeats.seats) } : {}),
        ...(data.ratingClosed ? { ratingClosed: true } : {}),
        ...(data.tally ? { gifts: data.tally } : {}),
        ...(data.count ? { count: this.countInfo(data) } : {}),
      } : null,
      timer: data.timer ?? null,
      serverTime: Date.now(),
      // AI 说书的房间没有说书人，不写他在不在线
      hostOnline: hostOnline || !!data.aist,
      ...(data.host ? { host: data.host } : {}),
      seats: data.seats.map((s, i) => {
        const ps = peopleOf(s)
        const avatar = ps.find((p) => p.avatar)?.avatar
        // 没开通知（手机上没给权限、iPhone 没加到主屏幕）：只给说书人看，见 broadcastRoom（2026-12-20 用户要的）
        const noPush = s.token !== null && ps.some((p) => !p.push)
        return { taken: s.token !== null, name: seatNameOf(s), online: online.has(i), ...(avatar ? { avatar } : {}), ...(ps.length > 1 ? { names: ps.map((p) => p.name) } : {}), ...(noPush ? { noPush } : {}) }
      }),
      spectators: (data.spectators ?? []).map((s) => ({ id: s.id, name: s.name, online: watching.has(s.id), ...(s.ask ? { ask: s.ask } : {}) })),
      watchGrimoire: showsLive(data),
      ...(data.shareSeats ? { shareSeats: true } : {}),
      ...(data.rules ? { rules: data.rules } : {}),
      ...(data.recording ? { recording: true } : {}),
      ...(data.privateTalk ? { privateTalk: true } : {}),
      ...(data.talkKey ? {} : { talkWav: true }),
      ...(data.talking?.length ? { talking: data.talking } : {}),
      ...(data.notice && !data.ended ? { notice: data.notice } : {}),
      ...(data.trial && !data.ended ? { trial: data.trial } : {}),
      ...(data.block !== undefined && !data.ended ? { block: data.block } : {}),
      ...(data.nextRoom ? { nextRoom: data.nextRoom } : {}),
      ...(data.aist ? { aist: { stage: data.aist.stage, ...(data.aist.read ? { read: data.aist.read } : {}), ...(data.aist.stuck ? { stuck: data.aist.stuck } : {}), ...(data.aist.cannot ? { cannot: data.aist.cannot } : {}), ...(data.aist.join ? { join: true as const } : {}), ...(data.aist.recap ? { recap: data.aist.recap } : {}), ...(data.aist.recorder === undefined ? {} : { recorder: data.aist.recorder }) } } : {}),
    }
  }

  /** 现在入座的人投的票（座位口令换了的不算） */
  /** 结束时就坐着的人（座位口令认）：结束后才坐下的人没打这局，不能投 MVP、点赞点踩 */
  private playedEnd(data: RoomData): (token: string) => boolean {
    const set = data.endSeats ? new Set(data.endSeats.seats.flatMap(peopleOf).map((s) => s.token)) : null
    return (token) => !set || set.has(token)
  }

  /**
   * 能投 MVP、能给说书人评的人的口令：结束时坐着的。评过、投过以后自己离座的照样算（2026-12-21，以前走一个少一个），
   * 被说书人移出的不算（dropVotes 把他的票删掉）。以前的房间没有结束名单，按还坐着的人
   */
  private voters(data: RoomData): string[] {
    return (data.endSeats?.seats ?? data.seats).flatMap(peopleOf).flatMap((s) => (s.token ? [s.token] : []))
  }

  /** 这个人在结束名单里坐几号；没打这局（结束后才坐下）是 -1，以前的房间没有名单是 undefined */
  private endSeatOf(data: RoomData, token: string | null | undefined): number | undefined {
    return data.ended && data.endSeats ? data.endSeats.seats.findIndex((s) => peopleOf(s).some((p) => p.token === token)) : undefined
  }

  /** 投了谁、给说书人评了什么、结束时坐几号（结束后换了座位、才坐下的人和现在坐的不一样）发给这条连接 */
  private sendPicks(ws: WebSocket, data: RoomData, token: string) {
    const endSeat = this.endSeatOf(data, token)
    this.send(ws, { type: 'mvpPick', seat: data.mvp?.votes[token] ?? null, ...(endSeat === undefined ? {} : { endSeat }) })
    this.send(ws, { type: 'ratePick', up: data.rating?.[token] ?? null })
    if (data.count) this.send(ws, { type: 'countPick', yes: data.count.votes[token] ?? null })
  }

  /**
   * 结束后同一个人换了座位口令（从 Safari 换到主屏幕坐回来、换座位、离开又坐下）：结束名单、投过的票、给的赞踩、新成就都换成新口令。
   * 以前没换，投过的票不算、换来的手机上又能投一次，结束后再登录也记不进这局（2026-12-22）
   */
  private renamePerson(data: RoomData, from: string | null | undefined, to: string) {
    if (from) renameCount(data.toss, from, to)
    if (!data.ended || !from) return
    const p = data.endSeats?.seats.flatMap(peopleOf).find((x) => x.token === from)
    if (data.endSeats && !p) return
    if (p) p.token = to
    const move = (rec: Record<string, unknown> | undefined) => { if (rec && rec[from] !== undefined) { rec[to] = rec[from]; delete rec[from] } }
    move(data.mvp?.votes)
    move(data.rating)
    move(data.count?.votes)
    move(data.achievements)
  }

  private dropVotes(data: RoomData, s: SeatData | undefined) {
    for (const p of peopleOf(s)) {
      if (!p.token) continue
      if (data.rating) delete data.rating[p.token]
      if (data.mvp && !data.mvp.result) delete data.mvp.votes[p.token]
      if (data.count && data.count.result === undefined) delete data.count.votes[p.token]
      if (data.achievements) delete data.achievements[p.token]
    }
  }

  /** 给说书人的赞（true）、踩（false） */
  private ratings(data: RoomData): boolean[] {
    return this.voters(data).flatMap((t) => (data.rating?.[t] !== undefined ? [data.rating[t]] : []))
  }

  private countRatings(data: RoomData): { up: number; down: number } {
    const rated = this.ratings(data)
    return { up: rated.filter((x) => x).length, down: rated.filter((x) => !x).length }
  }

  /** 公布赞踩，数字就定下来了 */
  private closeRating(data: RoomData) {
    if (data.ratingClosed) return
    data.ratingClosed = true
    data.ratingResult = this.countRatings(data)
  }

  /** 说书人、AI 说书的房主点了公布赞踩 */
  private async revealRating(data: RoomData) {
    if (data.ratingClosed) return
    this.closeRating(data)
    await this.save()
    this.broadcastRoom(data)
    if (this.ratings(data).length) await this.recordAgain(data)
  }

  /** 还坐着的人都给说书人评过了（都走了的话，有人评过就算） */
  private allRated(data: RoomData): boolean {
    return this.ratings(data).length > 0 && this.seatedPlayers(data).every((s) => data.rating?.[s.token!] !== undefined)
  }
  private allVoted(data: RoomData): boolean {
    return this.mvpVotes(data).length > 0 && this.seatedPlayers(data).every((s) => data.mvp?.votes[s.token!] !== undefined)
  }

  /** 有人离座、被移出之后：剩下的人要是都评完了、投完了就公布（2026-12-21，以前没投的人走了会一直停在“都投完了”，要等说书人点） */
  private async settleAfterLeave(data: RoomData) {
    if (!data.ended) return
    if (this.allRated(data)) this.closeRating(data)
    if (this.countSure(data)) await this.closeCount(data)
    if (!data.mvp?.result && this.allVoted(data)) await this.revealMvp(data)
  }

  /** 投给了哪些座位 */
  private mvpVotes(data: RoomData): number[] {
    const votes = data.mvp?.votes ?? {}
    return this.voters(data).flatMap((t) => (votes[t] !== undefined ? [votes[t]] : []))
  }

  private mvpInfo(data: RoomData): MvpInfo {
    const result = data.mvp?.result
    const total = this.turnout(data, data.mvp?.votes)
    if (result) return { voted: result.counts.reduce((a, b) => a + b, 0), total, counts: result.counts, winners: mvpWinners(result.counts) }
    return { voted: this.mvpVotes(data).length, total }
  }

  /** 一共几个人能投：还坐着的，加上投完走了的 */
  private turnout(data: RoomData, votes: Record<string, unknown> | undefined): number {
    const seated = new Set(this.seatedPlayers(data).map((s) => s.token!))
    return seated.size + this.voters(data).filter((t) => !seated.has(t) && votes?.[t] !== undefined).length
  }

  /** 计不计入战绩的票 */
  private countVotes(data: RoomData): { yes: number; no: number } {
    const votes = this.voters(data).flatMap((t) => data.count?.votes[t] ?? [])
    return { yes: votes.filter((x) => x).length, no: votes.filter((x) => !x).length }
  }

  private countInfo(data: RoomData): CountInfo {
    const c = data.count!, now = this.countVotes(data)
    if (c.result === undefined) return { voted: now.yes + now.no, total: this.turnout(data, c.votes) }
    return { voted: (c.yes ?? 0) + (c.no ?? 0), total: this.turnout(data, c.votes), yes: c.yes, no: c.no, result: c.result }
  }

  /** 剩下的人怎么投都改不了结果了：一半的人投了计入（平票也算计入），或者过半投了不计入 */
  private countSure(data: RoomData): boolean {
    const { yes, no } = this.countVotes(data), total = this.turnout(data, data.count?.votes)
    return yes * 2 >= total || no * 2 > total
  }

  /** 定下来计不计入，计入的这时才记战绩 */
  private async closeCount(data: RoomData, active = true) {
    if (!data.ended || !data.count || data.count.result !== undefined) return
    const { yes, no } = this.countVotes(data)
    data.count = { ...data.count, yes, no, result: yes >= no }
    await this.save(active)
    this.broadcastRoom(data)
    if (yes >= no) await this.recordAgain(data)
    else await this.keepForOwner()
  }

  /**
   * 游戏结束 10 分钟了说书人还没公布：自动公布 MVP 和赞踩，没人投、没人评也公布（2026-12-18 用户定的，有的说书人走了就不管了）。
   * 不算有人在用，房间照样按原来的时间过期
   */
  private async autoReveal(data: RoomData) {
    delete data.revealAt
    if (!data.ended) return
    this.closeRating(data)
    await this.closeCount(data, false)
    if (data.mvp?.result) { await this.save(false); this.broadcastRoom(data) }
    else await this.revealMvp(data, false)
  }

  /** 公布 MVP：数票（谁当选见 mvpWinners），然后记进登录了的玩家的战绩 */
  private async revealMvp(data: RoomData, active = true) {
    const counts = (data.endSeats?.seats ?? data.seats).map(() => 0)
    for (const v of this.mvpVotes(data)) if (v >= 0 && v < counts.length) counts[v] += 1
    data.mvp = { votes: data.mvp?.votes ?? {}, result: { counts, winners: mvpWinners(counts) } }
    data.mvpDetail = true
    await this.save(active)
    this.broadcastRoom(data)
    await this.recordAgain(data)
  }

  /** 这一局的票要清掉了（开新的一局、关房间、接着玩又结束一次）：MVP 还没公布、有人投了就先公布，记进战绩，免得票白投 */
  private async revealIfVoted(data: RoomData) {
    await this.closeCount(data)
    if (data.ended && !data.mvp?.result && this.mvpVotes(data).length) await this.revealMvp(data)
  }

  /** 以前公布的评选结果没存进战绩里的复盘：房间还在的话补记一次（同桌登录了的人的战绩里点开这局就能看到谁当选、各几票） */
  private async backfillMvp(data: RoomData) {
    if (!data.ended || !data.mvp?.result || data.mvpDetail) return
    data.mvpDetail = true
    await this.save(false)
    await this.recordAgain(data)
  }

  private broadcastRoom(data: RoomData, except?: WebSocket) {
    const call = data.remote?.call, room = this.roomInfo(data, except)
    // 换了昼夜、结束时自动挂断的（remote.ts 的 tidy）
    if (call !== undefined && data.remote?.call === undefined) this.tellCall(data, call)
    // 入座的玩家看不到别人在不在线：夜里谁的手机亮着、谁掉线，会让人猜出谁被唤醒了。
    // 说书人照常看；还没入座的人要靠它坐回自己的座位（原来那台手机不在线才能坐回去）
    // 旁观的人名单（AI 说书的房间除外）、成就统计只给说书人；赞踩在说书人公布以后才给大家看
    const ended = room.ended ? { ...room.ended, achievements: undefined, rating: room.ended.ratingClosed ? room.ended.rating : undefined } : room.ended
    const seats = room.seats.map(({ noPush: _, ...s }) => s)
    const pub: RoomInfo = { ...room, ...(room.remote ? { remote: publicRemote(room.remote) } : {}), ended, spectators: this.watchersFor(data, room), talking: undefined, seats }
    const hidden: RoomInfo = { ...pub, seats: seats.map((s) => ({ ...s, online: s.taken })) }
    // 旁观的人看得到还有谁在旁观、在不在线（2026-12-18）；玩家在不在线照样看不到
    const watcher: RoomInfo = { ...hidden, spectators: room.spectators }
    for (const ws of this.sockets(except)) {
      const role = this.who(ws).role
      this.send(ws, { type: 'room', room: role === 'host' ? room : role === 'guest' ? pub : role === 'spectator' ? watcher : hidden })
    }
  }

  /** 发给玩家的旁观名单：AI 说书的房间没有说书人把关，谁在旁观、谁看过魔典又走了，大家都看得到（2026-12-30 用户定的）；普通房间不发 */
  private watchersFor(data: RoomData, room: RoomInfo): RoomInfo['spectators'] {
    if (!data.aist) return undefined
    const now = room.spectators ?? []
    return [...now, ...(data.aist.saw ?? []).filter((s) => !now.some((x) => x.id === s.id)).map((s) => ({ ...s, online: false, left: true }))]
  }

  /** 给说书人以外的人看的房间信息（hello 时单独发） */
  private publicRoom(data: RoomData, hide: boolean): RoomInfo {
    const room = this.roomInfo(data)
    const ended = room.ended ? { ...room.ended, achievements: undefined, rating: room.ended.ratingClosed ? room.ended.rating : undefined } : room.ended
    const seats = room.seats.map(({ noPush: _, ...s }) => s)
    return { ...room, ...(room.remote ? { remote: publicRemote(room.remote) } : {}), ended, spectators: this.watchersFor(data, room), talking: undefined, seats: hide ? seats.map((s) => ({ ...s, online: s.taken })) : seats }
  }

  /** 告诉一名玩家说书人是不是正在和他单独通话 */
  private tellCall(data: RoomData, seat: number) {
    for (const ws of this.sockets()) { const w = this.who(ws); if (w.role === 'player' && w.seat === seat) this.send(ws, { type: 'call', on: data.remote?.call === seat }) }
  }

  /** 某个座位所在的群（说书人是 -1，收到全部） */
  private groupsFor(data: RoomData, seat: number): GroupInfo[] {
    const all = data.groups ?? []
    return seat < 0 ? all : all.filter((g) => g.seats.includes(seat))
  }

  /** 群变了：说书人收到全部，每个玩家只收到自己在的群 */
  private pushGroups(data: RoomData) {
    for (const ws of this.sockets()) {
      const w = this.who(ws)
      if (w.role === 'host') this.send(ws, { type: 'groups', groups: this.groupsFor(data, -1) })
      else if (w.role === 'player') this.send(ws, { type: 'groups', groups: this.groupsFor(data, w.seat) })
    }
  }

  /** 拉群申请变了：说书人收到还没回的，申请的人收到自己的 */
  private pushGroupAsks(data: RoomData) {
    for (const ws of this.sockets()) {
      const w = this.who(ws)
      if (w.role === 'host' || w.role === 'player') this.send(ws, { type: 'groupAsks', asks: this.asksFor(data, w.role === 'host' ? -1 : w.seat) })
    }
  }

  private asksFor(data: RoomData, seat: number): GroupAsk[] {
    const all = data.groupAsks ?? []
    return seat < 0 ? all.filter((a) => !a.declined) : all.filter((a) => a.from === seat)
  }

  /** 这个座位换了人（离开、被移出）：他的拉群申请也删掉 */
  private dropTalking(data: RoomData, seat: number) {
    if (data.aist?.recorder === seat) this.stopRecorder(data.aist)
    if (!data.talking?.includes(seat)) return
    data.talking = data.talking.filter((s) => s !== seat)
    if (!data.talking.length) delete data.talking
  }

  // ——— AI 说书的房间 ———
  /** 房主对房间做的事（POST /rooms/<房间号>/aist） */
  async aistOrder(token: string, raw: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (!token || token !== data.hostToken) return { error: '无权操作此房间', code: 'forbidden' }
    let b: Record<string, unknown>
    try { b = JSON.parse(raw) as Record<string, unknown> } catch { return { error: '格式不正确' } }
    if (!b || typeof b !== 'object') return { error: '格式不正确' }
    const waiting = !data.aist || data.aist.stage === 'read' || data.aist.stage === 'lobby'
    if (b.op === 'close') {
      await this.revealIfVoted(data)
      await this.wipe(data.code)
      return 'ok'
    }
    if (b.op === 'open') {
      if (!waiting) return { error: '对局已开始' }
      const got = await this.aist.open(b)
      if ('error' in got) return got
      data.aist = got
      try { await this.accounts.noteLooseRoom(data.code) } catch (e) { console.log('note room failed', String(e)) }
      data.script = scriptInfo(b.script as Parameters<typeof scriptInfo>[0])
      for (const c of [...data.script.characters, ...(data.script.travelers ?? [])]) if (!String(c.imageURL).startsWith('https://')) c.imageURL = ''
      this.aist.release()
      if (b.talk) await this.setTalk(data, b.talk)
      await this.save()
      for (const ws of this.sockets()) if (['player', 'spectator'].includes(this.who(ws).role)) this.send(ws, { type: 'script', script: data.script })
      this.broadcastRoom(data)
      return 'ok'
    }
    const r = data.aist
    if (!r) return { error: '房间不存在' }
    switch (b.op) {
      case 'seats': {
        const n = Math.floor(Number(b.count))
        if (!waiting) return { error: '对局已开始' }
        if (!(n >= MIN_PLAYERS && n <= MAX_PLAYERS)) return { error: 'AI 说书支持 5 至 15 人' }
        await this.setSeats(data, n)
        return 'ok'
      }
      case 'kick': await this.kickSeat(data, Math.floor(Number(b.seat))); return 'ok'
      case 'start': {
        if (!waiting) return { error: '对局已开始' }
        if (r.stage !== 'lobby') return { error: '正在读取剧本，请稍候' }
        if (data.seats.length < MIN_PLAYERS || data.seats.length > MAX_PLAYERS) return { error: 'AI 说书支持 5 至 15 人' }
        if (r.cannot && lacking((data.script?.characters ?? []) as { name: string; team: Team }[], r.cannot, counts(data.seats.length))) return { error: '可用角色不足，请减少人数或更换剧本' }
        if (data.seats.some((s) => s.token === null)) return { error: '仍有座位空缺，请等待玩家入座或减少人数' }
        r.stage = 'deal'
        data.privateTalk = true
        await this.save()
        this.broadcastRoom(data)
        this.aist.start()
        return 'ok'
      }
      case 'retry': return (await this.aist.retry(b)) ?? 'ok'
      case 'remote': {
        if (data.ended) return { error: '对局已结束' }
        setRemote(data, b.on, b.voice && this.voice.ready, b.rec)
        await this.save()
        this.broadcastRoom(data)
        return 'ok'
      }
      case 'skip': return r.stage === 'play' && !r.stuck && await this.aist.skip() ? 'ok' : { error: '当前无需等待' }
      case 'end': {
        if (r.stage !== 'play') return { error: '对局未在进行' }
        await this.aist.end(b.side === 'evil' ? 'evil' : 'good')
        return 'ok'
      }
      case 'reveal': {
        if (!data.ended) return { error: '对局尚未结束' }
        if (b.what === 'rating') await this.revealRating(data)
        else if (!data.mvp?.result) await this.revealMvp(data)
        return 'ok'
      }
      default: return { error: '格式不正确' }
    }
  }

  /** 连上、坐下时：剧本的处理方式、自己看到的这一局 */
  private async aistHello(ws: WebSocket) {
    if (!this.data?.aist) return
    const table = await this.aist.tableMsg(), who = this.who(ws)
    if (table) this.send(ws, { type: 'table', ...table })
    const view = who.role === 'player' ? await this.aist.view(who.seat) : null
    if (view) this.sendView(ws, view)
  }

  private sentViews = new WeakMap<WebSocket, string>()
  private sendView(ws: WebSocket, view: View) {
    const text = JSON.stringify({ type: 'view', view } satisfies ServerMessage)
    this.sentViews.set(ws, text)
    try { ws.send(text) } catch { /* 已经断了 */ }
  }

  private watchTimer: ReturnType<typeof setTimeout> | undefined
  /** 魔典变了：发给旁观的人，和普通房间一样最多 0.8 秒发一次 */
  private showWatchers() {
    if (this.watchTimer || !this.sockets().some((ws) => this.who(ws).role === 'spectator')) return
    this.watchTimer = setTimeout(() => {
      this.watchTimer = undefined
      void (async () => {
        const data = await this.load()
        if (!data?.aist) return
        for (const ws of this.sockets()) { const w = this.who(ws); if (w.role === 'spectator') await this.sendTable(ws, data, w.id) }
      })().catch((e) => console.error('showWatchers', String(e)))
    }, 800)
  }
  /** 把 AI 说书这一局的魔典、夜晚顺序和记录发给一个旁观的人，记下他看过了：这一局里不能再入座 */
  private async sendTable(ws: WebSocket, data: RoomData, id: string) {
    const g = await this.aist.game()
    const text = JSON.stringify({ type: 'live', ...(g ? liveOf(g) : { grimoire: null, story: null }) } satisfies ServerMessage)
    if (this.sentViews.get(ws) === text) return
    if (g && !g.over && data.aist && !data.aist.saw?.some((x) => x.id === id)) {
      data.aist.saw = [...(data.aist.saw ?? []), { id, name: data.spectators?.find((x) => x.id === id)?.name ?? '' }]
      await this.save()
    }
    this.sentViews.set(ws, text)
    try { ws.send(text) } catch { /* 已经断了 */ }
  }
  /** 旁观看过这一局的魔典，还没结束：不能入座、不能中途加入 */
  private async sawTable(data: RoomData, who: Who, token?: string): Promise<boolean> {
    if (!data.aist?.saw?.length || data.ended) return false
    const id = who.role === 'spectator' ? who.id : token ? await spectatorId(data.code, token) : ''
    return data.aist.saw.some((x) => x.id === id)
  }

  private showing: Game | null = null
  /** 桌面变了。一步里常常连着变几次，合成一次发，发最后那份（刚重启就结束对局时，前后是两份） */
  private showTable(g: Game) {
    const queued = this.showing
    this.showing = g
    if (queued) return
    setTimeout(() => { const last = this.showing!; this.showing = null; void this.pushTable(last).catch((e) => console.error('pushTable', String(e))) }, 5)
  }

  /** 每个座位上一次提醒到哪了：又问了他、又告诉了他什么，才再提醒 */
  private nudged = new Map<number, string>()
  /** 上一次看到的是哪个白天（夜晚）、哪天开始过提名 */
  private staged: { at: string; noms: string } | undefined
  private async pushTable(g: Game) {
    const data = await this.load()
    if (!data?.aist) return
    const pub = viewOf(g, -1), next = publicState(pub)
    const now = { phase: data.phase, night: data.night, alive: data.alive, deadVote: data.deadVote, deaths: data.deaths, timer: data.timer, trial: data.trial, block: data.block }
    if (JSON.stringify(now) !== JSON.stringify(next)) {
      Object.assign(data, next)
      if (next.night) { delete data.talking; this.stopRecorder(data.aist) }
      await this.save()
      this.broadcastRoom(data)
    }
    // 能不能中途加入写在房间信息里，没入座的人也要看到
    if (canJoin(g) !== !!data.aist.join) {
      if (canJoin(g)) data.aist.join = true
      else delete data.aist.join
      await this.save()
      this.broadcastRoom(data)
    }
    // 旅行者加入了：处理方式多了一条，默认配置里要减掉他
    const guests = g.seats.filter((s) => s.traveler).length
    if (data.script && guests !== (data.script.travelerSeats ?? 0)) {
      data.script.travelerSeats = guests
      await this.save()
      const table = await this.aist.tableMsg()
      for (const ws of this.sockets()) {
        const { role } = this.who(ws)
        if (role === 'player' || role === 'spectator') this.send(ws, { type: 'script', script: data.script })
        if (role === 'player' && table) this.send(ws, { type: 'table', ...table })
      }
    }
    if (g.over) {
      // 还没拿到角色就结束了的人不算这一局
      if (data.seats.length > g.seats.length) await this.setSeats(data, g.seats.length)
      await this.settleTable(data, data.aist, g)
    }
    // 入夜、天亮、开始提名（一天一次）：没在看页面的推送提醒。中转刚重启时不知道提醒过没有，先不提醒
    const at = `${g.phase}${g.n}`, was = this.staged, noms = g.wait?.t === 'noms' ? at : was?.noms ?? ''
    this.staged = { at, noms }
    // 提名、投票要所有人都在广场；正在判定（busy）时不动，免得说到一半被叫回来
    if (data.remote) {
      const shut = ['noms', 'speech', 'vote', 'exile', 'duel'].includes(pub.stage)
      if (shut !== !!data.remote.shut && (shut || ['talk', 'night', 'over'].includes(pub.stage))) {
        if (shut) data.remote.shut = true
        else delete data.remote.shut
        await this.save()
        this.broadcastRoom(data)
      }
    }
    const turn = !was || g.phase === 'over' ? null : was.at !== at ? g.phase : was.noms !== noms ? 'noms' : null
    if (turn) data.seats.forEach((_, seat) => this.notify(data, seat, turn))
    this.showWatchers()
    data.seats.forEach((_, seat) => {
      const view = viewOf(g, seat), text = JSON.stringify({ type: 'view', view } satisfies ServerMessage)
      for (const ws of this.sockets()) {
        const w = this.who(ws)
        if (w.role !== 'player' || w.seat !== seat || this.sentViews.get(ws) === text) continue
        this.sentViews.set(ws, text)
        try { ws.send(text) } catch { /* 已经断了 */ }
      }
      // 轮到他、收到信息：没在看页面的推送提醒。中转刚重启时不知道提醒过没有，先不提醒
      const key = `${view.mine.filter((e) => e.k !== 'mine').length}|${view.ask ? `${view.ask.role}${view.ask.ask.line ?? ''}${view.ask.understood ?? ''}` : ''}`
      const before = this.nudged.get(seat)
      this.nudged.set(seat, key)
      if (before !== undefined && before !== key && !g.over && (view.ask || before.split('|')[0] !== key.split('|')[0])) this.notify(data, seat)
    })
  }

  /** 分出胜负：和说书人结束游戏走同一条路。结束后又更正了胜负就再结算一次 */
  private async settleTable(data: RoomData, r: AistRoom, g: Game) {
    const result = JSON.stringify(g.over)
    if (r.settled === result) return
    r.settled = result
    r.stage = 'over'
    this.stopRecorder(r)
    // 第一夜就结束的（开错了、试一下）没什么可讲，不写复盘。复盘写完才删房主的 Key，不写的现在就删
    if (g.log.some((e) => e.k === 'phase' && e.at[0] === 'D') && await this.ctx.storage.get('aistKey')) { r.recap = 'busy'; delete r.recaps }
    else { delete r.recap; await this.ctx.storage.delete('aistKey') }
    if (r.used) console.log('aist game', JSON.stringify({ calls: r.calls, ...r.used, seats: g.seats.length, n: g.n }))
    const final = await this.finalNow(data, r, g)
    const done = final && await this.setFinal(data.hostToken, JSON.stringify(final))
    if (done && done !== 'ok') console.error('aist final', done.error)
    void this.aist.review()
  }

  private async finalNow(data: RoomData, r: AistRoom, g: Game): Promise<FinalInfo | null> {
    const names = (data.endSeats?.seats ?? this.withLeavers(data)).map((s) => (s.token !== null ? seatNameOf(s) : ''))
    return finalOf(g, r.gameId, names, (await this.ctx.storage.get<TalkLine[]>('talkText')) ?? [])
  }

  /** 写复盘用的整局。录过音的先等手机传完最后一段、都转好，最多等一分半 */
  private async aistEnding(g: Game): Promise<FinalInfo | null> {
    const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms / (Number(this.env.AI_FAKE) || 1)))
    if (this.data?.aist?.heard) await pause(10_000)
    for (let i = 0; i < 16 && (await this.talkIndex()).length && !(await this.ctx.storage.get('talkBadKey')); i++) await pause(5000)
    const data = await this.load()
    return data?.ended && data.aist ? this.finalNow(data, data.aist, g) : null
  }

  /** AI 说书自动写好的复盘。玩家已经先传了一份的不换 */
  private async aistRecap(recap: unknown): Promise<void> {
    const data = await this.load(), raw = await this.ctx.storage.get<string>('final')
    if (!data?.ended || !raw) return
    const final = JSON.parse(raw) as FinalInfo
    if (!final.recap) await this.putRecap(data, final, recap)
  }

  /** 手机发来的操作做得怎么样了，按座位和编号 */
  private aistDone = new Map<string, { ws: WebSocket; no?: Refused | null }>()

  private stopRecorder(r: AistRoom) {
    if (r.recorder === undefined) return
    r.heard = { seat: r.recorder, at: Date.now() }
    delete r.recorder
  }

  private dropAsks(data: RoomData, seat: number) {
    if (data.groupAsks?.some((a) => a.from === seat)) data.groupAsks = data.groupAsks.filter((a) => a.from !== seat)
  }

  /** 群改了、解散了：加人的申请要是没用了（群没了、人已经在里面、申请的人不在群里了）就删掉 */
  private pruneAsks(data: RoomData) {
    const all = data.groupAsks ?? []
    const left = all.filter((a) => {
      const g = data.groups?.find((x) => x.id === a.group)
      return !a.group || a.declined || (!!g && g.seats.includes(a.from) && a.seats.some((s) => !g.seats.includes(s)))
    })
    if (left.length === all.length) return
    data.groupAsks = left
    this.pushGroupAsks(data)
  }

  private async loadLive() {
    if (this.liveData === undefined) this.liveData = (await this.ctx.storage.get<{ grimoire: GrimoireInfo; story: LiveStory | null }>('live')) ?? null
    return this.liveData
  }

  private async saveLive(live: { grimoire: GrimoireInfo; story: LiveStory | null } | null) {
    this.liveData = live
    if (live) await this.ctx.storage.put('live', live)
    else await this.ctx.storage.delete('live')
  }

  private liveMsg(data: RoomData, live: { grimoire: GrimoireInfo; story: LiveStory | null } | null): ServerMessage {
    return data.watchGrimoire && live ? { type: 'live', grimoire: live.grimoire, story: live.story } : { type: 'live', grimoire: null, story: null }
  }

  /** 开始旁观（或旁观的人重新连上）：发剧本和魔典、夜晚顺序、记录（说书人允许了才有） */
  private async startWatching(ws: WebSocket, data: RoomData, s: { id: string; token: string; name: string }) {
    ws.serializeAttachment({ role: 'spectator', id: s.id } satisfies Who)
    this.send(ws, { type: 'watching', id: s.id, name: s.name, watchToken: s.token })
    this.send(ws, { type: 'script', script: data.script ?? null })
    this.sentViews.delete(ws)
    if (data.aist) await this.sendTable(ws, data, s.id)
    else this.send(ws, this.liveMsg(data, await this.loadLive()))
    this.send(ws, { type: 'watchChat', messages: data.watchChat ?? [] })
    if (this.hearsTalk(ws, data)) await this.sendAllTalk(ws)
  }

  // ——— 录音转文字（说书人录的公聊、玩家录的私聊，都传到这里统一转）———
  // 说书人关了网页也照样转（2026-12-21 用户要的）。存储：talkIndex 等着转的编号，talk:<id> 录音，talkText 这一局转好的全部文字，
  // talkDone 说书人那台手机还没收下的，talkSetup 说书人给的 Key 和提示（不发给任何人），talkBadKey Key 不对或余额用完、停着等换 Key，talkWait 没转成的试了几次、什么时候再试，talkStat 每个录音的人交了几段、转好几段，talkQuota 免费额度用完的那天（UTC）

  private async talkIndex(): Promise<string[]> {
    return (await this.ctx.storage.get<string[]>('talkIndex')) ?? []
  }

  /** 告诉说书人还有几段等着转 */
  private async pushTalkQueue() {
    const n = (await this.talkIndex()).length
    for (const ws of this.sockets()) if (this.who(ws).role === 'host') this.send(ws, { type: 'talkQueue', n })
  }

  /** 这个人（说书人是 host，玩家是座位口令）录的几段怎么样了 */
  private async talkStatOf(from: string): Promise<TalkStat> {
    return (await this.ctx.storage.get<Record<string, TalkStat>>('talkStat'))?.[from] ?? { got: 0, done: 0, empty: 0, lost: 0 }
  }

  /** 记一段：收到了、转好了、没听到说话、转不出来 */
  private async countTalk(from: string, what: 'got' | 'done' | 'empty' | 'lost', id = ''): Promise<TalkStat> {
    const all = (await this.ctx.storage.get<Record<string, TalkStat>>('talkStat')) ?? {}
    const cur = all[from] ?? { got: 0, done: 0, empty: 0, lost: 0 }
    const stat = { ...cur, [what]: cur[what] + 1, ...(id ? { ids: [...(cur.ids ?? []), id].slice(-8) } : {}) }
    await this.ctx.storage.put('talkStat', { ...all, [from]: stat })
    return stat
  }

  /** 一段有结果了：不再等着转，告诉录的人（只告诉他自己，不带文字） */
  private async endChunk(id: string, chunk: StoredChunk, what: 'done' | 'empty' | 'lost') {
    await this.dropChunk(id)
    const from = chunk.from
    if (!from) return
    const stat = await this.countTalk(from, what)
    for (const ws of this.sockets()) {
      const who = this.who(ws)
      if (from === 'host' ? who.role === 'host' : who.role === 'player' && who.token === from) this.send(ws, { type: 'talkStat', stat })
    }
  }

  /** 说书人连上来：发还没收下的文字、还有几段没转、Key 是不是不对 */
  private async talkHello(ws: WebSocket) {
    this.send(ws, { type: 'talkQueue', n: (await this.talkIndex()).length })
    this.send(ws, { type: 'talkStat', stat: await this.talkStatOf('host') })
    const done = (await this.ctx.storage.get<TalkDone[]>('talkDone')) ?? []
    if (done.length) this.send(ws, { type: 'talkDone', lines: done })
    const stuck = await this.ctx.storage.get<true | 'noMoney'>('talkBadKey')
    if (stuck) this.send(ws, { type: 'talkError', code: stuck === 'noMoney' ? 'noMoney' : 'badKey' })
  }

  /**
   * 看得到转好的文字的人：旁观的人要说书人允许看魔典（私聊也在里面，不然玩家拿另一台手机旁观就能偷看，2026-12-22 用户定的），
   * 结束后玩家、旁观都看得到
   */
  private hearsTalk(ws: WebSocket, data: RoomData): boolean {
    const role = this.who(ws).role
    return (role === 'spectator' && (showsLive(data) || !!data.ended)) || (role === 'player' && !!data.ended)
  }

  /** 把这一局转好的全部文字整份发给一个人（旁观开始、结束后玩家连上） */
  private async sendAllTalk(ws: WebSocket) {
    for (const f of talkFrames((await this.ctx.storage.get<TalkLine[]>('talkText')) ?? [], true)) this.send(ws, f)
  }

  /** 今天（UTC）免费额度用完了 */
  private async quotaGone(): Promise<boolean> {
    return (await this.ctx.storage.get<string>('talkQuota')) === new Date().toISOString().slice(0, 10)
  }

  /** 口令是谁的：说书人、哪个座位、旁观的人 */
  private ownerOf(data: RoomData, token: string): Who {
    if (!token) return { role: 'guest' }
    if (token === data.hostToken) return { role: 'host' }
    const seat = data.seats.findIndex((s) => peopleOf(s).some((p) => p.token === token))
    if (seat >= 0) return { role: 'player', seat, token }
    const s = (data.spectators ?? []).find((x) => x.token === token)
    return s ? { role: 'spectator', id: s.id } : { role: 'guest' }
  }

  /** 每个座位口令上次扔道具的时刻、这一局扔了几个（只记在内存里，休眠了从头算） */
  private gifts = new Map<string, number>()
  /** 等着对方回应的击掌、干杯、决斗，每人最多一个（键是发起的座位）。只记在内存里 */
  private asks = new Map<number, { gift: Gift; at: number }>()
  private acts = new Map<string, { at: number; n: number }>()
  /** 登录的玩家有哪些道具、动作：问一次账号记十分钟，不用每次都问 */
  private owned = new Map<string, { at: number; list: string[] }>()
  private async owns(userId: string | undefined, kind: 'gifts' | 'moves', what: string): Promise<boolean> {
    if (!userId) return false
    const key = `${kind}:${userId}`
    let mine = this.owned.get(key)
    // 没有的可能是刚抽到，隔 20 秒再问一次
    if (!mine || Date.now() - mine.at > (mine.list.includes(what) ? 600_000 : 20_000)) {
      const data = this.env.USERDATA.get(this.env.USERDATA.idFromName(userId))
      mine = { at: Date.now(), list: await (kind === 'gifts' ? data.gifts() : data.moves()) }
      this.owned.set(key, mine)
    }
    return mine.list.includes(what)
  }
  /** 记进“本局道具”。攒 5 秒存一次，不每扔一个都存 */
  private tossSaving = false
  private count(data: RoomData, add: (c: GiftCount) => void) {
    add(data.toss ??= { by: {}, to: {}, duel: {} })
    if (this.tossSaving) return
    this.tossSaving = true
    this.ctx.waitUntil(new Promise((done) => setTimeout(done, 5_000)).then(() => { this.tossSaving = false; return this.save(false) }))
  }
  private showGift(gift: Gift) {
    for (const s of this.sockets()) if (this.who(s).role !== 'guest') this.send(s, { type: 'gift', gift })
  }
  /** 每个人上次发图片的时刻 */
  private imageAt = new Map<string, number>()

  /** 存一张聊天图片。AI 说书的房间不收：说书人是 AI，看不了图 */
  async putImage(token: string, body: string): Promise<'ok' | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    if (this.ownerOf(data, token).role === 'guest') return { error: '当前未入座此房间', code: 'not-seated' }
    if (data.aist) return { error: '此房间不支持发送图片' }
    if (body.length > IMAGE_TEXT + 1000) return { error: '图片过大' }
    let raw: unknown
    try { raw = JSON.parse(body) } catch { return { error: '格式不正确' } }
    const img = cleanImage(raw)
    if (!img) return { error: '图片格式不正确' }
    const images = data.images ?? (data.images = [])
    if (images.some((x) => x.id === img.id)) return 'ok'
    if (images.length >= MAX_IMAGES) return { error: '本局图片数量已达上限' }
    const now = Date.now()
    if (now - (this.imageAt.get(token) ?? 0) < IMAGE_GAP_MS) return { error: '发送过于频繁，请稍后重试', code: 'too-fast' }
    this.imageAt.set(token, now)
    images.push({ id: img.id, w: img.w, h: img.h })
    await this.ctx.storage.put(`img:${img.id}`, img.data)
    await this.save(false)
    return 'ok'
  }

  /** 取一张图：说书人都能看；玩家要是自己私信、自己群里的，旁观的人要是旁观聊天里的 */
  async getImage(token: string, id: string): Promise<{ data: string } | RoomError> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    const who = this.ownerOf(data, token)
    const has = (list: { img?: ChatImage }[] | undefined) => !!list?.some((m) => m.img?.id === id)
    const ok = who.role === 'host'
      || (who.role === 'player' && (has(data.messages.filter((m) => m.seat === who.seat && !m.cancelled)) || has(data.whispers?.filter((w) => w.seat === who.seat))
        || !!data.groups?.some((g) => g.seats.includes(who.seat) && has(g.messages))))
      || (who.role === 'spectator' && has(data.watchChat))
    const found = ok && data.images?.some((x) => x.id === id) ? await this.ctx.storage.get<string>(`img:${id}`) : undefined
    return found ? { data: found } : { error: '图片不存在' }
  }

  /** 消息里带的图：传上来过的才算 */
  private imageOf(data: RoomData, id: unknown): { img?: ChatImage } {
    const img = typeof id === 'string' && id ? data.images?.find((x) => x.id === id) : undefined
    return img ? { img } : {}
  }

  /**
   * 传一段录音：说书人口令是公聊，座位口令是私聊（要说书人允许）。成功返回这个人录的几段怎么样了，不收的返回原因。
   * phase、ago 是开始录的那一刻是第几天、离现在多少毫秒（入夜时手上那段是入夜以后才传上来的，按传到的时候算就成了夜里说的）
   */
  async putTalk(token: string, body: { audio?: unknown; type?: unknown; seconds?: unknown; phase?: unknown; ago?: unknown; with?: unknown; private?: unknown; public?: unknown; own?: unknown; id?: unknown }): Promise<RoomError | TalkStat> {
    const data = await this.load()
    if (!data) return { error: '房间不存在' }
    const host = !!token && token === data.hostToken
    let seat = -1, name = ''
    if (token && !host) {
      for (let i = 0; i < data.seats.length && seat < 0; i++) {
        const p = peopleOf(data.seats[i]).find((x) => x.token === token)
        if (p) { seat = i; name = p.name }
      }
    }
    if (!host && seat < 0) return { error: '当前未入座此房间', code: 'not-seated' }
    // AI 说书的房间没有说书人的手机，公聊由一名玩家录；刚停下、刚入夜时手上那段也收
    const r = data.aist, open = !host && body.public === true
    if (open && !(r && (r.recorder === seat || (r.heard?.seat === seat && Date.now() - r.heard.at < TALK_LATE_MS)))) return { error: '另一名玩家正在录公聊', code: 'taken' }
    // 线上局的全员录音：各录各的麦克风，square 是在广场说的
    const own = body.own === 'square' || body.own === 'here' ? body.own : ''
    if (own && !data.remote?.rec && Date.now() - (data.recOff ?? 0) > TALK_LATE_MS) return { error: '录音已停止' }
    if (!host && !open && !own && !data.privateTalk) return { error: '说书人未开启私聊录音' }
    if (data.ended && Date.now() > (data.talkUntil ?? 0)) return { error: '对局已结束' }
    // 收到过的又传来一次（上次收到了、回音没送到，手机当没传上去）：不再转一遍，免得文字重复、额度算两次
    const sent = typeof body.id === 'string' && body.id ? body.id.slice(0, 40) : ''
    const seen = sent ? (await this.ctx.storage.get<string[]>('talkSeen')) ?? [] : []
    const from = host ? 'host' : token
    if (sent && seen.includes(sent)) return this.talkStatOf(from)
    if (!data.talkKey && await this.quotaGone()) return { error: '今日转写额度已用完，请明天再试', code: 'quota' }
    const audio = typeof body.audio === 'string' ? body.audio : ''
    if (!audio || audio.length > MAX_TALK_AUDIO) return { error: '录音为空或文件过大，未能接收' }
    const now = Date.now()
    if (now - (this.talkAt.get(token) ?? 0) < (own ? OWN_GAP_MS : TALK_GAP_MS)) return { error: '上传过于频繁', code: 'too-fast' }
    const index = await this.talkIndex()
    if (index.length >= MAX_TALK_CHUNKS) return { error: '待转写队列已满，请稍后重试', code: 'queue-full' }
    this.talkAt.set(token, now)
    const seconds = Math.max(1, Math.min(120, Number(body.seconds) || 30))
    const id = crypto.randomUUID().slice(0, 8)
    const ago = Math.max(seconds * 1000, Math.min(15 * 60_000, Number(body.ago) || 0))
    // 私聊（玩家录的都是，说书人录的看 private）：录的人选的和几号聊（-1 是说书人），只留这个房间有的、不是自己的座位
    const secret = own ? own === 'here' : open ? false : !host || body.private === true
    const withSeats = secret && Array.isArray(body.with) ? [-1, ...data.seats.map((_, i) => i)].filter((i) => i !== seat && (body.with as unknown[]).includes(i)) : []
    const chunk: StoredChunk = {
      id, from, seat: open ? -1 : seat, name: open ? '' : name.slice(0, 40), ...(own ? { own: true as const } : {}), ...(secret ? { private: true as const } : {}), ...(withSeats.length ? { with: withSeats } : {}), at: now - ago, phase: typeof body.phase === 'string' && body.phase ? body.phase.slice(0, 20) : data.phase, seconds,
      type: typeof body.type === 'string' ? body.type.slice(0, 60) : 'audio/webm', audio,
    }
    await this.ctx.storage.put(`talk:${id}`, chunk)
    await this.ctx.storage.put('talkIndex', [...index, id])
    if (sent) await this.ctx.storage.put('talkSeen', [...seen, sent].slice(-MAX_TALK_CHUNKS))
    if (!data.talkRetryAt) { data.talkRetryAt = now + TALK_CHECK_MS; await this.save(false) }
    const stat = await this.countTalk(from, 'got', sent)
    await this.pushTalkQueue()
    this.kickTalk()
    return stat
  }

  private talkRunning: Promise<void> | null = null
  /** 正在转的时候又来了新的：转完再看一遍，免得正好卡在收尾时漏掉 */
  private talkAgain = false

  /** 开始转等着的录音（已经在转就不重复开） */
  private kickTalk() {
    if (this.talkRunning) { this.talkAgain = true; return }
    this.talkRunning = this.runTalk().catch(async (e) => {
      console.error('runTalk', String(e))
      await this.checkTalkLater()
    }).finally(() => {
      this.talkRunning = null
      if (this.talkAgain) { this.talkAgain = false; this.kickTalk() }
    })
    this.ctx.waitUntil(this.talkRunning)
  }

  /** 还有录音没转：过一会儿再看一眼（中转自己重启、临时出错时，正在转的那一轮就没了，不能等说书人连上来才接着转） */
  private async checkTalkLater() {
    const data = await this.load()
    if (!data || !(await this.talkIndex()).length || await this.ctx.storage.get('talkBadKey')) return
    data.talkRetryAt = Date.now() + TALK_CHECK_MS
    await this.save(false)
  }

  /** GPT 转不了的原因记进站长后台的“出错”（同样的合成一条记次数） */
  private async noteTalkFail(type: string, why: string) {
    try {
      await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('global')).addClientError({ page: '录音转文字', msg: `OpenAI ${why}`, stack: '', ua: type, ver: '' })
    } catch (e) { console.error('noteTalkFail', String(e)) }
  }

  /** 告诉说书人转不了 */
  private talkError(code: TalkErrorCode) {
    for (const ws of this.sockets()) if (this.who(ws).role === 'host') this.send(ws, { type: 'talkError', code })
  }

  /**
   * 一段一段转：有说书人的 Key 用 GPT，没有用免费额度（Whisper）。转好的存进 talkText、talkDone，发给说书人、旁观的人（结束后还有玩家）。
   * Key 不对、余额用完停下等换；免费额度用完扔掉剩下的；别的错这一段先放着、隔一会儿自己再试（TALK_RETRY_S），后面的接着转，不堵着
   */
  private async runTalk() {
    let added = false
    for (;;) {
      const wait = (await this.ctx.storage.get<Record<string, { tries: number; at: number }>>('talkWait')) ?? {}
      const id = (await this.talkIndex()).find((x) => (wait[x]?.at ?? 0) <= Date.now())
      if (!id) break
      const setup = (await this.ctx.storage.get<TalkSetup>('talkSetup')) ?? { languages: ['zh'], keywords: [], prompt: '' }
      if (setup.key && await this.ctx.storage.get('talkBadKey')) return
      const chunk = await this.ctx.storage.get<StoredChunk>(`talk:${id}`)
      if (!chunk) { await this.dropChunk(id); continue }
      // 只给 GPT：Whisper 拿到上一段会把里面的话一直重复下去
      const prompt = setup.key ? talkContext(setup.prompt, (await this.ctx.storage.get<TalkLine[]>('talkText')) ?? [], chunk.at, chunk.private || (chunk.seat >= 0 && !chunk.own) ? chunk.seat : undefined, chunk.own && !chunk.private ? chunk.seat : undefined) : ''
      const free = async () => whisperTranscribe(this.env, `r:${(await this.load())?.code ?? ''}`, setup, chunk.audio, chunk.type, chunk.seconds)
      let out = setup.key ? await gptTranscribe(this.env, { ...setup, key: setup.key, prompt }, chunk.audio, chunk.type, chunk.seconds) : await free()
      let by: 'free' | undefined
      if (setup.key && 'error' in out && (out.error === 'format' || out.error === 'other')) {
        await this.noteTalkFail(chunk.type, out.why ?? out.error)
        // GPT 说这段录音不行，或者连不上、过一会再试还是不行：这一段改用免费的转，别让说书人一段都拿不到（2026-12-22，那晚用 GPT 一段都没转出来）
        if (chunk.type.includes('wav') && (out.error === 'format' || (wait[id]?.tries ?? 0) >= 1)) {
          const second = await free()
          if ('text' in second) { out = second; by = 'free' }
        }
      }
      // 转的时候新的一局了（录音被清掉了），结果不要
      if (!(await this.talkIndex()).includes(id)) continue
      if ('text' in out) {
        const text = cleanTranscript(setup.key && !by ? dropEcho(out.text, prompt) : out.text).slice(0, 4000)
        if (text) added = true
        if (text) await this.addTalk({ id, at: chunk.at, phase: chunk.phase, text, ...(by ? { by } : {}), ...(chunk.own && !chunk.private ? { parts: [{ text, who: [chunk.seat] }] } : chunk.private || chunk.seat >= 0 ? { private: { seat: chunk.seat, name: chunk.name, ...(chunk.with ? { with: chunk.with } : {}), ...(chunk.own ? { own: true as const } : {}) } } : {}) })
        await this.endChunk(id, chunk, text ? 'done' : 'empty')
      } else if (out.error === 'badKey' || out.error === 'noMoney') {
        await this.ctx.storage.put('talkBadKey', out.error === 'badKey' ? true : 'noMoney')
        this.talkError(out.error)
        return
      } else if (out.error === 'quota') {
        await this.ctx.storage.put('talkQuota', new Date().toISOString().slice(0, 10))
        this.talkError('quota')
        await this.endChunk(id, chunk, 'lost')
      } else {
        const tries = (wait[id]?.tries ?? 0) + 1
        if (tries > (out.error === 'format' ? 1 : TALK_RETRY_S.length)) {
          await this.endChunk(id, chunk, 'lost')
          this.talkError('lost')
        } else {
          await this.ctx.storage.put('talkWait', { ...wait, [id]: { tries, at: Date.now() + TALK_RETRY_S[tries - 1] * 1000 } })
          if (tries === TALK_TELL_AT) this.talkError('down')
        }
      }
    }
    const data = await this.load()
    if (!data) return
    // 还有放着没转成的：定好闹钟再试
    const wait = (await this.ctx.storage.get<Record<string, { tries: number; at: number }>>('talkWait')) ?? {}
    const next = Math.min(...(await this.talkIndex()).map((x) => wait[x]?.at ?? Infinity))
    if (Number.isFinite(next)) { data.talkRetryAt = next; await this.save(false) }
    else if (data.talkRetryAt) { delete data.talkRetryAt; await this.save(false) }
    // 结束以后才转好的：战绩里存的复盘也补上
    if (added && data.ended) await this.recordAgain(data)
  }

  /** 按存下的复盘把战绩再记一遍（公布了 MVP、结束后才转好的录音） */
  private async recordAgain(data: RoomData) {
    const raw = await this.ctx.storage.get<string>('final')
    if (!raw || !data.ended) return
    try { await this.recordPlays(data, JSON.parse(raw) as FinalInfo, data.ended.results) } catch { /* 复盘坏了就不记 */ }
  }

  /** 转好一段：存起来，发给说书人（等他收下）、旁观的人、结束后的玩家 */
  private async addTalk(line: TalkDone) {
    const { id: _id, by: _by, ...pub } = line
    const text = [...((await this.ctx.storage.get<TalkLine[]>('talkText')) ?? []), pub].sort((a, b) => a.at - b.at).slice(-MAX_TALK_LINES)
    await this.ctx.storage.put('talkText', text)
    const done = [...((await this.ctx.storage.get<TalkDone[]>('talkDone')) ?? []), line].slice(-MAX_TALK_DONE)
    await this.ctx.storage.put('talkDone', done)
    const data = await this.load()
    for (const ws of this.sockets()) {
      if (this.who(ws).role === 'host') this.send(ws, { type: 'talkDone', lines: [line] })
      else if (data && this.hearsTalk(ws, data)) this.send(ws, { type: 'talk', lines: [pub] })
    }
  }

  /** 说书人用 AI 校对过、手动改过：把存着的文字换掉（原来的字留在 fixes 里），看得到的人重发一份，结束了的战绩也跟着改 */
  private async fixTalk(data: RoomData, raw: unknown[]) {
    const str = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40
    const edits = new Map<string, (l: TalkLine) => TalkLine>()
    for (const x of raw.slice(0, MAX_TALK_LINES)) {
      const l = x as { at?: unknown; seat?: unknown; pairs?: unknown; parts?: unknown }
      if (!l || typeof l !== 'object' || !Array.isArray(l.pairs)) continue
      const at = `${String(l.at)}/${String(l.seat ?? '')}`
      if (Array.isArray(l.parts)) { const parts = slimParts(l.parts); edits.set(at, (had) => editLine(had, parts)); continue }
      const pairs = l.pairs.filter((p): p is [string, string] => Array.isArray(p) && str(p[0]) && str(p[1])).slice(0, 50)
      if (pairs.length) edits.set(at, (had) => applyFixes(had, pairs))
    }
    const had = (await this.ctx.storage.get<TalkLine[]>('talkText')) ?? []
    let changed = false
    const text = had.map((l) => {
      const next = edits.get(`${l.at}/${l.private?.seat ?? ''}`)?.(l)
      if (!next || next.text.length > 4000 || (next.text === l.text && !next.parts && !l.parts)) return l
      changed = true
      return next
    })
    if (!changed) return
    await this.ctx.storage.put('talkText', text)
    for (const ws of this.sockets()) if (this.hearsTalk(ws, data)) await this.sendAllTalk(ws)
    if (data.ended) await this.recordAgain(data)
  }

  /** 存下说书人的转文字设置；换了 Key 的清掉“Key 不对”，接着转 */
  private async setTalk(data: RoomData, raw: unknown) {
    const setup = cleanSetup(raw)
    if (!setup) return
    // 换了 Key、换了用谁转：放着等的马上再试
    if ((await this.ctx.storage.get<TalkSetup>('talkSetup'))?.key !== setup.key) await this.ctx.storage.delete('talkWait')
    await this.ctx.storage.put('talkSetup', setup)
    await this.ctx.storage.delete(['talkBadKey', 'talkGPT'])
    if (!!setup.key !== !!data.talkKey) {
      if (setup.key) data.talkKey = true
      else delete data.talkKey
      await this.save(false)
      this.broadcastRoom(data)
    }
    this.kickTalk()
  }

  /** 删掉一段录音（转完了或者转不了） */
  private async dropChunk(id: string) {
    await this.ctx.storage.delete(`talk:${id}`)
    await this.ctx.storage.put('talkIndex', (await this.talkIndex()).filter((x) => x !== id))
    const wait = await this.ctx.storage.get<Record<string, unknown>>('talkWait')
    if (wait?.[id]) { const { [id]: _, ...rest } = wait; await this.ctx.storage.put('talkWait', rest) }
    await this.pushTalkQueue()
  }

  /** 删掉全部录音、转好的文字（新的一局）。说书人的设置留着，私聊录音还开着 */
  private async clearTalk() {
    const index = await this.talkIndex()
    if (index.length) await this.ctx.storage.delete(index.map((id) => `talk:${id}`))
    await this.ctx.storage.delete(['talkIndex', 'talkText', 'talkDone', 'talkWait', 'talkSeen', 'talkStat'])
    for (const ws of this.sockets()) if (this.who(ws).role === 'host') this.send(ws, { type: 'talkStat', stat: await this.talkStatOf('host') })
  }

  /** 旁观聊天室变了：发给说书人和旁观的人 */
  private pushWatchChat(data: RoomData) {
    const msg: ServerMessage = { type: 'watchChat', messages: data.watchChat ?? [] }
    for (const ws of this.sockets()) {
      const role = this.who(ws).role
      if (role === 'host' || role === 'spectator') this.send(ws, msg)
    }
  }

  /** 魔典、夜晚顺序、记录发给旁观的人（说书人不允许时是 null） */
  private async pushLive(data: RoomData) {
    const msg = this.liveMsg(data, await this.loadLive())
    for (const ws of this.sockets()) if (this.who(ws).role === 'spectator') this.send(ws, msg)
  }

  /**
   * 收回魔典：删掉内容（只留下“看过魔典”这条记录），还没看的标成收回、不再显示。
   * 给了 seat 只收这个座位的（发新的一份之前），不给就全部收回（天亮）。返回动过的座位
   */
  private revokeGrimoires(data: RoomData, seat?: number): Set<number> {
    const seats = new Set<number>()
    for (const m of data.messages) {
      if (m.kind !== 'grimoire' || !m.grimoire || (seat !== undefined && m.seat !== seat)) continue
      delete m.grimoire
      if (!m.readAt) { m.cancelled = true; m.readAt = Date.now() }
      seats.add(m.seat)
    }
    return seats
  }

  private inbox(data: RoomData, seat: number): RoomMessage[] {
    return data.messages.filter((m) => m.seat === seat).map((m) => (m.ballot ? { ...m, votes: ballotVotes(data.messages, m.ballot), ...(m.phase !== data.phase ? { done: true } : {}) } : m))
  }

  private inboxMsg(data: RoomData, seat: number): ServerMessage {
    return { type: 'inbox', messages: this.inbox(data, seat), sent: (data.whispers ?? []).filter((w) => w.seat === seat) }
  }

  private hostMsg(data: RoomData): ServerMessage {
    return { type: 'host', messages: data.messages, whispers: data.whispers ?? [] }
  }

  private pushInbox(data: RoomData, seat: number) {
    const msg = this.inboxMsg(data, seat)
    for (const ws of this.sockets()) {
      const w = this.who(ws)
      if (w.role === 'player' && w.seat === seat) this.send(ws, msg)
    }
  }

  private pushHost(data: RoomData) {
    const msg = this.hostMsg(data)
    for (const ws of this.sockets()) {
      if (this.who(ws).role === 'host') this.send(ws, msg)
    }
  }

  /** 把坐在某个座位上的人请下去（变回没入座） */
  private get accounts() { return this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('global')) }

  /** 好友列表里的“在哪个房间”：入座、开房间时记下，离开、被请出去、房间关了删掉。出错不影响房间 */
  private async presence(userId: string | undefined, code: string, role: 'host' | 'player' | 'noHost' | 'noPlayer') {
    if (!userId) return
    try {
      if (role === 'host' || role === 'player') await this.accounts.setPresence(userId, code, role)
      else await this.accounts.clearPresence(userId, code, role === 'noHost' ? 'host' : 'player')
    } catch (e) { console.log('presence failed', String(e)) }
  }

  private async roomGone(code: string | undefined) {
    if (!code) return
    try { await this.accounts.clearRoomPresence(code) } catch (e) { console.log('presence failed', String(e)) }
  }

  /** 这条连接是座位上的哪个人（以前的连接没记口令，算坐下的那个） */
  /** 同座位时发消息的人的昵称（私信、回复、群聊写上是谁），一个人坐的返回 undefined */
  private sharedBy(data: RoomData, who: PlayerWho): string | undefined {
    if (peopleOf(data.seats[who.seat]).length < 2) return undefined
    return this.personOf(data, who)?.name || undefined
  }

  private personOf(data: RoomData, who: PlayerWho): SeatData | undefined {
    const s = data.seats[who.seat]
    if (!s || s.token === null) return undefined
    if (!who.token || who.token === s.token) return s
    return s.mates?.find((m) => m.token === who.token)
  }

  /** 连接 w 是不是座位上的这个人 */
  private isPerson(data: RoomData, w: Who, seat: number, token: string | null): boolean {
    return w.role === 'player' && w.seat === seat && (w.token ?? data.seats[seat]?.token) === token
  }

  /** 玩家自己离开座位：游戏开始了、还没结束，坐了一阵子的就记下来，结算时照样算他这一局 */
  private noteLeaver(data: RoomData, seat: number, p: SeatData | undefined) {
    if (!p?.token || data.ended || !data.phase || data.phase === SETUP_PHASE) return
    if (p.at && Date.now() - p.at < PLAYED_MS) return
    const me: Leaver = { seat, token: p.token, name: p.name, ...(p.userId ? { userId: p.userId } : {}), ...(p.avatar ? { avatar: p.avatar } : {}), ...(p.at ? { at: p.at } : {}) }
    data.leavers = [...(data.leavers ?? []).filter((l) => l.token !== me.token && !(me.userId && l.userId === me.userId)), me].slice(-MAX_SEATS * MAX_PER_SEAT)
  }

  /** 结束时的座位名单：现在坐着的人，加上中途退出、座位没有别人来坐的人。同一个账号只算一次（换了座位的按现在坐的） */
  private withLeavers(data: RoomData): SeatData[] {
    const seats = data.seats.map(endPerson)
    const users = new Set(data.seats.flatMap(peopleOf).flatMap((p) => (p.userId ? [p.userId] : [])))
    for (const l of data.leavers ?? []) {
      const s = seats[l.seat]
      if (!s || (l.userId && users.has(l.userId)) || peopleOf(s).length >= MAX_PER_SEAT) continue
      const p: SeatData = { token: l.token, name: l.name, ...(l.userId ? { userId: l.userId } : {}), ...(l.avatar ? { avatar: l.avatar } : {}) }
      if (s.token === null) seats[l.seat] = p
      else s.mates = [...(s.mates ?? []), p]
      if (l.userId) users.add(l.userId)
    }
    return seats
  }

  /** 一个人离开座位：一起坐的人留着；坐下的那个走了，一起坐的顶上 */
  private removePerson(data: RoomData, seat: number, token: string | null) {
    const s = data.seats[seat]
    if (!s || s.token === null) return
    if (!token || token === s.token) {
      const [next, ...rest] = s.mates ?? []
      data.seats[seat] = next ? { ...next, ...(rest.length ? { mates: rest } : {}) } : { token: null, name: '' }
    } else {
      const mates = (s.mates ?? []).filter((m) => m.token !== token)
      if (mates.length) s.mates = mates
      else delete s.mates
    }
  }

  /** 同一个人开着的别的标签页（座位口令一样）：在这一页离开、换了座位，那边也变回没入座，不然会接着收到后来坐这个座位的人的角色 */
  private dropTabs(data: RoomData, ws: WebSocket, seat: number, token: string | null) {
    for (const x of this.sockets(ws)) {
      if (!this.isPerson(data, this.who(x), seat, token)) continue
      x.serializeAttachment({ role: 'guest' } satisfies Who)
      this.send(x, { type: 'kicked', reason: 'left' })
    }
  }

  /** 玩家自己空出了座位，但那条“离开”没送到（网不好）：他带着那个座位的口令来旁观、坐别的座位时，再把座位空出来 */
  private async dropLeft(data: RoomData, token: string | undefined) {
    if (!token || typeof token !== 'string') return
    const seat = data.seats.findIndex((s) => peopleOf(s).some((p) => p.token === token))
    if (seat < 0) return
    const me = peopleOf(data.seats[seat]).find((p) => p.token === token)
    for (const ws of this.sockets()) if (this.isPerson(data, this.who(ws), seat, token)) { ws.serializeAttachment({ role: 'guest' } satisfies Who); this.send(ws, { type: 'kicked', reason: 'left' }) }
    this.noteLeaver(data, seat, me)
    this.removePerson(data, seat, token)
    if (data.seats[seat].token === null) this.dropAsks(data, seat)
    await this.settleAfterLeave(data)
    await this.presence(me?.userId, data.code, 'noPlayer')
    await this.save(false)
  }

  /** 结束时就坐着、现在还坐着的人（一个座位两个人算两个） */
  private seatedPlayers(data: RoomData): SeatData[] {
    const played = this.playedEnd(data)
    return data.seats.flatMap(peopleOf).filter((s) => s.token && played(s.token))
  }

  /** 把坐在某个座位上的人请下去（变回没入座）；给了 token 只请这一个人 */
  private unseat(seat: number, reason?: 'reset', token?: string, primary?: string | null) {
    for (const ws of this.sockets()) {
      const w = this.who(ws)
      if (w.role === 'player' && w.seat === seat && (!token || (w.token ?? primary) === token)) {
        ws.serializeAttachment({ role: 'guest' } satisfies Who)
        this.send(ws, reason ? { type: 'kicked', reason } : { type: 'kicked' })
      }
    }
  }

  /** 座位上的这个人现在有没有在看页面（在看就不用推送） */
  private watching(data: RoomData, seat: number, token: string | null): boolean {
    return this.sockets().some((ws) => {
      const w = this.who(ws)
      return this.isPerson(data, w, seat, token) && !(w as PlayerWho).hidden
    })
  }

  /** 给这个座位上不在看页面的人推送一条提醒（两个人坐一起就各推各的）；订阅失效了就删掉 */
  private notify(data: RoomData, seat: number, kind: 'nudge' | 'group' | 'ended' | 'night' | 'day' | 'noms' = 'nudge') {
    if (!this.env.VAPID_PUBLIC || !this.env.VAPID_PRIVATE_JWK) return
    for (const p of peopleOf(data.seats[seat])) {
      const sub = p.push
      if (!sub || this.watching(data, seat, p.token) || (kind === 'group' && sub.muteGroups)) continue
      const task = sendPush(sub, { title: pushText(kind, sub), body: '' }, this.env.VAPID_PUBLIC, this.env.VAPID_PRIVATE_JWK)
        .then(async (gone) => {
          if (gone && p.push?.endpoint === sub.endpoint) {
            delete p.push
            await this.save()
            this.broadcastRoom(data)
          }
        })
        .catch((e) => console.log('push failed', String(e)))
      this.ctx.waitUntil(task)
    }
  }

  /** 玩家找说书人：说书人没在看页面时推送提醒；订阅失效了就删掉 */
  private notifyHost(data: RoomData, kind: 'reply' | 'call' | 'group' | 'watch') {
    const sub = data.hostPush
    if (kind === 'group' && sub?.muteGroups) return
    if (!sub || !this.env.VAPID_PUBLIC || !this.env.VAPID_PRIVATE_JWK) return
    const watching = this.sockets().some((ws) => {
      const w = this.who(ws)
      return w.role === 'host' && !w.hidden
    })
    if (watching) return
    const task = sendPush(sub, { title: pushText(kind, sub), body: '' }, this.env.VAPID_PUBLIC, this.env.VAPID_PRIVATE_JWK)
      .then(async (gone) => {
        if (gone && data.hostPush?.endpoint === sub.endpoint) {
          delete data.hostPush
          await this.save()
        }
      })
      .catch((e) => console.log('push failed', String(e)))
    this.ctx.waitUntil(task)
  }

  /** 沿用房间开新的一局：清掉信息、私信、结果和复盘，大家重新选座位 */
  private async resetRoom(data: RoomData) {
    await this.revealIfVoted(data)
    // 新的一局：清掉信息、私信、结果和复盘，大家重新选座位。
    // 以前可以沿用座位，但大家换了位置、手机上还是上一局的座位号，结算和战绩就记到别的座位上了，所以一律重新选
    data.messages = []
    data.whispers = []
    delete data.ended
    delete data.endSeats
    delete data.leavers
    delete data.mvp
    delete data.mvpDetail
    delete data.toss
    delete data.tally
    delete data.alive
    delete data.deadVote
    delete data.deaths
    delete data.achievements
    delete data.rating
    delete data.ratingClosed
    delete data.ratingResult
    delete data.count
    delete data.revealAt
    delete data.nextRoom
    delete data.notice
    data.groups = []
    data.groupAsks = []
    for (const s of data.spectators ?? []) delete s.ask
    delete data.watchChat
    if (data.images?.length) await Promise.all(data.images.map((x) => this.ctx.storage.delete(`img:${x.id}`)))
    delete data.images
    this.gifts.clear()
    this.asks.clear()
    this.acts.clear()
    delete data.trial
    delete data.block
    // 线上局、内置语音的开关留着，别的从头来
    if (data.remote) data.remote = data.remote.voice ? { voice: true, ...(data.remote.rec ? { rec: Date.now() } : {}) } : {}
    data.timer = null
    await this.ctx.storage.delete('final')
    await this.clearTalk()
    delete data.talking
    data.seats.forEach((s, i) => { if (s.token) this.unseat(i, 'reset') })
    data.seats = data.seats.map(() => ({ token: null, name: '' }))
    await this.save()
    this.broadcastRoom(data)
    data.seats.forEach((_, i) => this.pushInbox(data, i))
    this.pushHost(data)
    this.pushGroups(data)
    this.pushGroupAsks(data)
  }

  /** 改座位数，多出来的座位上的人请下去 */
  private async setSeats(data: RoomData, count: number) {
    const changed = count !== data.seats.length
    const out = data.seats.slice(count).flatMap(peopleOf)
    for (let i = count; i < data.seats.length; i++) if (data.seats[i].token) this.unseat(i)
    data.seats = Array.from({ length: count }, (_, i) => data.seats[i] ?? { token: null, name: '' })
    await this.save(changed)
    this.broadcastRoom(data)
    for (const p of out) await this.presence(p.userId, data.code, 'noPlayer')
  }

  /** 把一个座位上的人移出 */
  private async kickSeat(data: RoomData, seat: number) {
    if (!(seat >= 0 && seat < data.seats.length)) return
    const out = peopleOf(data.seats[seat])
    this.unseat(seat)
    this.dropVotes(data, data.seats[seat])
    data.seats[seat] = { token: null, name: '' }
    this.dropAsks(data, seat)
    this.dropTalking(data, seat)
    if (data.aist) await this.aist.unjoin(seat, () => data.seats.pop())
    await this.settleAfterLeave(data)
    await this.save()
    this.broadcastRoom(data)
    this.pushGroupAsks(data)
    for (const p of out) await this.presence(p.userId, data.code, 'noPlayer')
  }

  private closeAll(message = '说书人关闭了房间') {
    for (const ws of this.sockets()) {
      this.send(ws, { type: 'error', code: 'closed', message })
      try { ws.close(1000, 'closed') } catch { /* 已经断了 */ }
    }
  }

  /**
   * 入座。单独一段、重新看这条连接现在是谁：前面把以前的座位空出来时要等账号那边，等的时候同一条连接可能又发来一次（连点了两个座位），
   * 还按进来时的身份算就会一个人占两个座位
   */
  private async claim(ws: WebSocket, data: RoomData, msg: Extract<ClientMessage, { type: 'claim' }>) {
    const who = this.who(ws)
    if (who.role === 'host') return
    const seat = Math.floor(msg.seat)
    if (!(seat >= 0 && seat < data.seats.length)) {
      this.send(ws, { type: 'error', code: 'bad-seat', message: '座位不存在' })
      return
    }
    // AI 说书的一局开始以后不能换座位，不然看得到别人的身份；离开了的可以坐回来
    if (data.aist && who.role === 'player' && who.seat !== seat && ['deal', 'play'].includes(data.aist.stage)) return
    if (await this.sawTable(data, who, msg.watchToken)) { this.send(ws, SAW); return }
    // 坐回自己的座位：昵称一样、原来那台手机已经不在线（比如 iPhone 从 Safari 换到主屏幕）
    const name = String(msg.name ?? '').trim().slice(0, 20)
    const target = data.seats[seat]
    const people = peopleOf(target)
    const online = (p: SeatData) => this.sockets(ws).some((x) => this.isPerson(data, this.who(x), seat, p.token))
    const back = name !== '' ? people.find((p) => p.name.trim() === name && !online(p)) : undefined
    // 和坐着的人一起坐：说书人开了，还没坐满，不是自己已经坐着的座位
    const share = !back && people.length > 0 && msg.share === true && !!data.shareSeats && people.length < MAX_PER_SEAT && !(who.role === 'player' && who.seat === seat)
    if (people.length && !back && !share) {
      const full = msg.share === true && !!data.shareSeats
      this.send(ws, { type: 'error', code: 'seat-taken', message: full ? `${seat + 1}号座位已满` : `${seat + 1}号座位已被占用` })
      this.send(ws, { type: 'room', room: this.publicRoom(data, false) })
      return
    }
    // 换座位：先让出原来的（一起坐的人留着）；旁观的人入座了就不再旁观
    const moved = who.role === 'player' ? this.personOf(data, who) : (data.leavers ?? []).find((l) => l.token === msg.left)
    const at = back?.at ?? moved?.at ?? Date.now()
    const mine = who.role === 'player' ? this.personOf(data, who) : undefined
    if (who.role === 'player' && mine) {
      this.dropTabs(data, ws, who.seat, mine.token)
      this.removePerson(data, who.seat, mine.token)
    }
    if (who.role === 'spectator') data.spectators = (data.spectators ?? []).filter((s) => s.id !== who.id)
    // “不旁观了”没送到的（网不好），入座时按口令再清一次
    else if (msg.watchToken) data.spectators = (data.spectators ?? []).filter((s) => s.token !== msg.watchToken)
    const seatToken = crypto.randomUUID()
    const nick = String(msg.name ?? '').slice(0, 20)
    // 坐下了就不算中途退出的；别人坐了这个座位，原来退出的那个人也不算了（坐回自己座位的不影响一起坐过的人）
    if (data.leavers) data.leavers = data.leavers.filter((l) => l.token !== msg.left && (back || l.seat !== seat) && (l.userId || l.name !== nick))
    const cur = data.seats[seat]
    const again = back ? peopleOf(cur).find((p) => p.token === back.token) : undefined
    if (again === cur) data.seats[seat] = { token: seatToken, name: nick, at, ...(cur.mates?.length ? { mates: cur.mates } : {}) }
    else if (again) cur.mates = cur.mates!.map((m) => (m === again ? { token: seatToken, name: nick, at } : m))
    else if (cur.token === null) data.seats[seat] = { token: seatToken, name: nick, at }
    else cur.mates = [...(cur.mates ?? []), { token: seatToken, name: nick, at }]
    // 结束后换手机坐回来、换座位、离开又坐下：还是打了这局的那个人，票和名单跟着走
    this.renamePerson(data, back?.token ?? mine?.token ?? msg.left, seatToken)
    ws.serializeAttachment({ role: 'player', seat, token: seatToken } satisfies Who)
    await this.save()
    this.send(ws, { type: 'seated', seat, name: nick, seatToken })
    if (data.ended) this.sendPicks(ws, data, seatToken)
    this.send(ws, this.inboxMsg(data, seat))
    this.send(ws, { type: 'script', script: data.script ?? null })
    this.send(ws, { type: 'groups', groups: this.groupsFor(data, seat) })
    // 结束以后才坐下（比如从主屏幕打开、坐回自己的座位）：录音转的文字也给他，和重新连上一样
    if (data.ended) await this.sendAllTalk(ws)
    await this.aistHello(ws)
    this.send(ws, { type: 'talkStat', stat: await this.talkStatOf(seatToken) })
    this.broadcastRoom(data)
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 64_000) return
    let msg: ClientMessage
    try { msg = JSON.parse(raw) as ClientMessage } catch { return }
    const data = await this.load()
    if (!data) {
      this.send(ws, { type: 'error', code: 'no-room', message: '房间不存在，可能已关闭或过期' })
      ws.close(1000, 'no room')
      return
    }
    const who = this.who(ws)

    switch (msg.type) {
      case 'ping':
        this.send(ws, { type: 'pong' })
        return

      case 'hello': {
        if (msg.hostToken) {
          // AI 说书的房间没有说书人：房主也是玩家，不能用说书人的身份连上来
          if (msg.hostToken !== data.hostToken || data.aist) {
            this.send(ws, data.oldHostTokens?.includes(msg.hostToken) ? MOVED : { type: 'error', code: 'bad-token', message: '无权操作此房间' })
            return
          }
          // 房间认这一局的存档：沿用房间开了新的一局以后，上一局还开着的说书人页面（别的标签页、别的设备）再连上来，
          // 会把上一局的死活、阶段又发过来，玩家列表里一堆人死了，所以不让它连
          const gameId = typeof msg.gameId === 'string' ? msg.gameId.slice(0, 80) : ''
          if (gameId && msg.reset) {
            await this.resetRoom(data)
            data.hostGameId = gameId
            data.gameLocked = true
            for (const other of this.sockets(ws)) {
              if (this.who(other).role !== 'host') continue
              other.serializeAttachment({ role: 'guest' } satisfies Who)
              this.send(other, REUSED)
              try { other.close(1000, 'reused') } catch { /* 已经断了 */ }
            }
            await this.save(false)
          } else if (data.gameLocked && gameId !== data.hostGameId) {
            // 只有带着 gameId 沿用过的房间才认：以前的房间里 hostGameId 只有登录了账号才更新，可能是很早以前那一局的，不能拿来拒绝
            this.send(ws, REUSED)
            return
          } else if (gameId && gameId !== data.hostGameId) {
            data.hostGameId = gameId
            await this.save(false)
          }
          ws.serializeAttachment({ role: 'host' } satisfies Who)
          this.send(ws, this.hostMsg(data))
          this.send(ws, { type: 'groups', groups: this.groupsFor(data, -1) })
          this.send(ws, { type: 'groupAsks', asks: this.asksFor(data, -1) })
          this.send(ws, { type: 'watchChat', messages: data.watchChat ?? [] })
          await this.talkHello(ws)
          this.kickTalk()
          this.broadcastRoom(data)
          await this.backfillMvp(data)
          // 没登录的说书人不会再发 account：先记下，后来登录了的列表里会跳过（looseInfo）
          if (!data.hostUserId) { try { await this.accounts.noteLooseRoom(data.code) } catch (e) { console.log('note room failed', String(e)) } }
          return
        }
        if (msg.watchToken) {
          const s = (data.spectators ?? []).find((x) => x.token === msg.watchToken)
          if (!s) {
            this.send(ws, { type: 'kicked', reason: 'unwatch' })
            this.send(ws, { type: 'room', room: this.publicRoom(data, false) })
            return
          }
          await this.startWatching(ws, data, s)
          this.broadcastRoom(data)
          return
        }
        if (msg.seatToken) {
          const seat = data.seats.findIndex((s) => peopleOf(s).some((p) => p.token === msg.seatToken))
          if (seat < 0) {
            this.send(ws, { type: 'error', code: 'bad-token', message: '你已被说书人移出座位，请重新选择' })
            this.send(ws, { type: 'room', room: this.publicRoom(data, false) })
            return
          }
          const me = peopleOf(data.seats[seat]).find((p) => p.token === msg.seatToken)!
          ws.serializeAttachment({ role: 'player', seat, token: msg.seatToken } satisfies Who)
          this.send(ws, { type: 'seated', seat, name: me.name, seatToken: msg.seatToken })
          this.send(ws, this.inboxMsg(data, seat))
          this.send(ws, { type: 'script', script: data.script ?? null })
          this.sendPicks(ws, data, msg.seatToken)
          if (data.remote?.call === seat) this.send(ws, { type: 'call', on: true })
          if (data.ended) await this.sendAllTalk(ws)
          this.send(ws, { type: 'talkStat', stat: await this.talkStatOf(msg.seatToken) })
          this.send(ws, { type: 'groups', groups: this.groupsFor(data, seat) })
          this.send(ws, { type: 'groupAsks', asks: this.asksFor(data, seat) })
          await this.aistHello(ws)
          this.broadcastRoom(data)
          return
        }
        this.send(ws, { type: 'room', room: this.publicRoom(data, false) })
        return
      }

      case 'watch': {
        if (who.role !== 'guest') return
        await this.dropLeft(data, msg.left)
        // 等的时候可能已经坐下了
        if (this.who(ws).role !== 'guest') return
        const list = data.spectators ?? (data.spectators = [])
        const name = String(msg.name ?? '').trim().slice(0, 20)
        // 这台设备一直用同一个口令，编号从口令算：不旁观了再回来还是同一个人，名单里不会有两个我，聊天里以前说的话也认得出。
        // 旧版网页没带口令，照旧每次随机
        const token = typeof msg.token === 'string' && /^[\w-]{30,64}$/.test(msg.token) ? msg.token : crypto.randomUUID()
        let s = list.find((x) => x.token === token)
        if (s) s.name = name
        else {
          if (list.length >= MAX_SPECTATORS) list.shift()
          s = { id: await spectatorId(data.code, token), token, name }
          list.push(s)
        }
        await this.save()
        await this.startWatching(ws, data, s)
        this.broadcastRoom(data)
        return
      }

      case 'unwatch': {
        if (who.role !== 'spectator') return
        data.spectators = (data.spectators ?? []).filter((s) => s.id !== who.id)
        await this.save()
        ws.serializeAttachment({ role: 'guest' } satisfies Who)
        this.broadcastRoom(data)
        return
      }

      case 'watchAsk': {
        const s = who.role === 'spectator' ? data.spectators?.find((x) => x.id === who.id) : undefined
        if (!s || showsLive(data) || data.ended || (s.ask === 'wait') === !!msg.on) return
        if (msg.on) s.ask = 'wait'
        else delete s.ask
        await this.save()
        this.broadcastRoom(data)
        if (msg.on) this.notifyHost(data, 'watch')
        return
      }

      case 'watchRefuse': {
        const s = who.role === 'host' ? data.spectators?.find((x) => x.id === msg.id && x.ask === 'wait') : undefined
        if (!s) return
        s.ask = 'no'
        await this.save()
        this.broadcastRoom(data)
        return
      }

      case 'claim': {
        if (who.role === 'host') return
        if (who.role === 'guest') await this.dropLeft(data, msg.left)
        await this.claim(ws, data, msg)
        return
      }

      case 'seen': {
        if (who.role !== 'player') return
        const m = data.messages.find((x) => x.id === msg.id && x.seat === who.seat)
        if (!m || m.cancelled || m.seenAt || m.readAt) return
        m.seenAt = Date.now()
        await this.save(false)
        this.pushHost(data)
        return
      }

      case 'ack':
      case 'respond':
      case 'reply': {
        if (who.role !== 'player') return
        const m = data.messages.find((x) => x.id === msg.id && x.seat === who.seat)
        // 没有这条、收回了：也回一份 inbox，玩家手机等着回音（等不到会以为断线了），看到收回了就不再重发
        if (!m || m.cancelled || (m.ballot && (m.done || m.phase !== data.phase))) { this.pushInbox(data, who.seat); return }
        if (!m.readAt) m.readAt = Date.now()
        // 魔典只能看一次：看完就删掉内容，刷新页面也看不到了
        if (m.kind === 'grimoire') delete m.grimoire
        if (msg.type === 'respond') {
          // 选人：可以点“这次不发动”（说书人允许时），可以带上选的角色和一句话
          const skip = msg.skip === true && m.kind === 'choose' && !!m.canSkip
          m.picks = skip ? [] : (Array.isArray(msg.picks) ? msg.picks : []).map((p) => Math.floor(Number(p))).filter((p) => p >= 0 && p < data.seats.length).slice(0, MAX_SEATS)
          if (m.kind === 'choose') {
            if (skip) m.skipped = true
            else delete m.skipped
            const roles = skip || !m.roles ? [] : (Array.isArray(msg.roles) ? msg.roles : []).map((r) => String(r ?? '').trim().slice(0, 60)).filter(Boolean).slice(0, m.roles)
            if (roles.length) m.rolePicks = roles
            else delete m.rolePicks
            // 没收到剧本的玩家只能打字写角色，所以要选角色时也收这句话
            const note = !skip && (m.withNote || m.roles) ? String(msg.note ?? '').trim().slice(0, 500) : ''
            if (note) m.reply = note
            else delete m.reply
          }
        }
        if (msg.type === 'reply' && m.kind === 'ask') m.reply = String(msg.text ?? '').slice(0, 500)
        if (msg.type !== 'ack') {
          const by = this.sharedBy(data, who)
          if (by) m.by = by
          else delete m.by
        }
        // 一起投票的：都投了一样的就结束，不一样的等他们改或者说书人定；别人选了什么马上看得到
        const mates = m.ballot ? ballotVotes(data.messages, m.ballot) : []
        if (m.ballot && tally(mates).agreed) endBallot(data.messages, m.ballot)
        await this.save()
        for (const seat of new Set([who.seat, ...mates.map((v) => v.seat)])) this.pushInbox(data, seat)
        this.pushHost(data)
        if (msg.type !== 'ack') this.notifyHost(data, 'reply')
        return
      }

      case 'whisper': {
        if (who.role !== 'player') return
        const list = data.whispers ?? (data.whispers = [])
        // 重新连上后补发的：已经有了就只回一份 inbox
        if (list.some((w) => w.id === msg.id)) { this.pushInbox(data, who.seat); return }
        const kind = msg.kind === 'ability' || msg.kind === 'talk' ? msg.kind : 'text'
        const by = this.sharedBy(data, who)
        const pic = this.imageOf(data, msg.img)
        if (msg.img && !pic.img) { this.pushInbox(data, who.seat); return }
        list.push({ id: String(msg.id).slice(0, 64), seat: who.seat, kind, text: pic.img ? IMAGE_WORD : String(msg.text ?? '').slice(0, 500), phase: data.phase, sentAt: Date.now(), ...(by ? { by } : {}), ...pic })
        if (list.length > MAX_MESSAGES) data.whispers = list.slice(-MAX_MESSAGES)
        await this.save()
        this.pushInbox(data, who.seat)
        this.pushHost(data)
        this.notifyHost(data, 'call')
        return
      }

      case 'push': {
        const sub = msg.sub
        if (who.role === 'host') {
          if (sub && pushAllowed(sub)) data.hostPush = keepSub(sub)
          else delete data.hostPush
          await this.save(false)
          return
        }
        if (who.role !== 'player') return
        const me = this.personOf(data, who)
        if (!me) return
        const had = !!me.push
        if (sub && pushAllowed(sub)) me.push = keepSub(sub)
        else delete me.push
        await this.save(false)
        // 开没开通知变了：说书人的联机面板跟着变
        if (had !== !!me.push) this.broadcastRoom(data)
        return
      }

      case 'visible': {
        if (who.role === 'guest') return
        ws.serializeAttachment({ ...who, hidden: !msg.visible } satisfies Who)
        return
      }

      case 'account': {
        // 说书人登录了账号：一局结束时和玩家互相加好友，好友能看到他开着这个房间
        if (who.role === 'host') {
          const user = msg.token ? await this.accounts.verify(String(msg.token)) : null
          const prev = data.hostUserId
          if (user) data.hostUserId = user.id
          else delete data.hostUserId
          const shown = JSON.stringify(data.host)
          if (user && user.username !== '玩家') data.host = { name: user.username, ...(user.avatar ? { avatar: user.avatar } : {}) }
          else delete data.host
          if (typeof msg.gameId === 'string' && msg.gameId) data.hostGameId = msg.gameId.slice(0, 80)
          await this.save(false)
          if (shown !== JSON.stringify(data.host)) this.broadcastRoom(data)
          if (prev && prev !== user?.id) await this.presence(prev, data.code, 'noHost')
          await this.presence(user?.id, data.code, 'host')
          this.send(ws, { type: 'account', username: user?.username ?? null })
          return
        }
        if (who.role !== 'player') return
        const seat = who.seat
        const user = msg.token ? await this.accounts.verify(String(msg.token)) : null
        // 等账号查完，座位可能已经换人了
        const now = this.who(ws)
        const me = now.role === 'player' && now.seat === seat ? this.personOf(data, now) : undefined
        if (!me) return
        const prev = me.userId
        const prevAvatar = me.avatar
        if (user) me.userId = user.id
        else delete me.userId
        // 退出过、又在别的座位坐下登录了：按现在坐的算
        if (user && data.leavers) data.leavers = data.leavers.filter((l) => l.userId !== user.id)
        if (user?.avatar) me.avatar = user.avatar
        else delete me.avatar
        await this.save(false)
        if (prevAvatar !== me.avatar) this.broadcastRoom(data)
        if (prev && prev !== user?.id) await this.presence(prev, data.code, 'noPlayer')
        await this.presence(user?.id, data.code, 'player')
        this.send(ws, { type: 'account', username: user?.username ?? null })
        // 游戏结束以后才登录：这一局也记进去。只记结束时就坐在这个座位上的人（同一个座位口令），结束后才坐下的人没打这局
        const endSeat = this.endSeatOf(data, me.token) ?? seat
        const atEnd = peopleOf(data.endSeats?.seats[endSeat]).find((p) => p.token === me.token)
        if (user && data.ended && (!data.endSeats || atEnd)) {
          if (atEnd) { atEnd.userId = user.id; await this.save(false) }
          const raw = await this.ctx.storage.get<string>('final')
          if (raw) {
            try {
              const final = JSON.parse(raw) as FinalInfo
              await this.recordPlays(data, final, data.ended.results, endSeat)
            } catch { /* 复盘坏了就不记 */ }
          }
        }
        return
      }

      case 'mvpVote': {
        if (who.role !== 'player' || !data.ended || data.mvp?.result) return
        const token = this.personOf(data, who)?.token
        if (!token) return
        // 结束后才坐下的人没打这局，不能投（回一句，手机上不显示投票）
        if (!this.playedEnd(data)(token)) { this.sendPicks(ws, data, token); return }
        const votes = { ...(data.mvp?.votes ?? {}) }
        // 投了就不能改（2026-12-12 用户定的：玩家点“确认”才投，投完锁住），再发来的只回他投的是谁
        if (votes[token] !== undefined) { this.send(ws, { type: 'mvpPick', seat: votes[token] }); return }
        const pick = msg.seat === null ? null : Math.floor(Number(msg.seat))
        if (pick === null || !(pick >= 0 && pick < (data.endSeats?.seats ?? data.seats).length)) return
        votes[token] = pick
        data.mvp = { votes }
        this.send(ws, { type: 'mvpPick', seat: pick })
        // 打了这局、还坐着的人都投了就公布
        if (this.allVoted(data)) { await this.revealMvp(data); return }
        await this.save()
        this.broadcastRoom(data)
        return
      }

      case 'mvpReveal': {
        if (who.role !== 'host' || !data.ended || data.mvp?.result) return
        await this.revealMvp(data)
        return
      }

      case 'ratingReveal': {
        if (who.role === 'host' && data.ended) await this.revealRating(data)
        return
      }

      case 'rateHost': {
        if (who.role !== 'player' || !data.ended || data.ratingClosed) return
        const token = this.personOf(data, who)?.token
        if (!token) return
        if (!this.playedEnd(data)(token)) { this.sendPicks(ws, data, token); return }
        const rating = { ...(data.rating ?? {}) }
        // 评过就不能改（和 MVP 一样，点“确认”才发）
        if (rating[token] !== undefined) { this.send(ws, { type: 'ratePick', up: rating[token] }); return }
        if (msg.up === null) return
        rating[token] = !!msg.up
        data.rating = rating
        // 打了这局、还坐着的人都评了就自动公布（和 MVP 一样；评了不能改，结果不会再变）
        if (this.allRated(data)) this.closeRating(data)
        await this.save()
        this.send(ws, { type: 'ratePick', up: rating[token] })
        this.broadcastRoom(data)
        return
      }

      case 'countVote': {
        if (who.role !== 'player' || !data.ended || !data.count || data.count.result !== undefined) return
        const token = this.personOf(data, who)?.token
        if (!token) return
        if (!this.playedEnd(data)(token)) { this.sendPicks(ws, data, token); return }
        data.count.votes[token] = !!msg.yes
        this.send(ws, { type: 'countPick', yes: !!msg.yes })
        if (this.countSure(data)) { await this.closeCount(data); return }
        await this.save()
        this.broadcastRoom(data)
        return
      }

      case 'achievements': {
        if (who.role !== 'player' || !data.ended) return
        const token = this.personOf(data, who)?.token
        if (!token || !Array.isArray(msg.list) || !this.playedEnd(data)(token)) return
        const list = cleanNotes(msg.list)
        data.achievements = { ...(data.achievements ?? {}), [token]: list }
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // ——— 群 ———
      case 'group': {
        if (who.role !== 'host') return
        const id = String(msg.id ?? '').slice(0, 64)
        if (!id) return
        const seats = [...new Set((Array.isArray(msg.seats) ? msg.seats : []).map((s) => Math.floor(Number(s))))]
          .filter((s) => s >= 0 && s < data.seats.length).sort((a, b) => a - b)
        const name = String(msg.name ?? '').trim().slice(0, 20)
        const groups = data.groups ?? (data.groups = [])
        const g = groups.find((x) => x.id === id)
        if (g) { g.name = name; g.seats = seats }
        else if (groups.length < MAX_GROUPS) groups.push({ id, name, seats, messages: [] })
        else return
        this.pruneAsks(data)
        await this.save()
        this.pushGroups(data)
        return
      }

      case 'groupAsk': {
        if (who.role !== 'player') return
        const seat = who.seat
        const had = (data.groupAsks ?? []).some((a) => a.from === seat && !a.declined)
        this.dropAsks(data, seat)
        const ask = msg.ask
        let fresh = false
        if (ask) {
          const id = String(ask.id ?? '').slice(0, 64)
          const seats = [...new Set((Array.isArray(ask.seats) ? ask.seats : []).map((s) => Math.floor(Number(s))))]
            .filter((s) => s >= 0 && s < data.seats.length && s !== seat).sort((a, b) => a - b)
          // 往群里加人：只能加自己在的群，已经在里面的不算
          const into = ask.group ? data.groups?.find((g) => g.id === ask.group && g.seats.includes(seat)) : undefined
          const add = into ? seats.filter((s) => !into.seats.includes(s)) : seats
          if (!id || add.length === 0 || (ask.group && !into) || (data.groups ?? []).some((g) => g.id === id)) return
          const asks = data.groupAsks ?? (data.groupAsks = [])
          asks.push({ id, from: seat, name: into ? '' : String(ask.name ?? '').trim().slice(0, 20), seats: add, at: Date.now(), ...(into ? { group: into.id } : {}) })
          fresh = !had
        }
        await this.save()
        this.pushGroupAsks(data)
        if (fresh) this.notifyHost(data, 'call')
        return
      }

      case 'groupAnswer': {
        if (who.role !== 'host') return
        const ask = (data.groupAsks ?? []).find((a) => a.id === msg.id && !a.declined)
        if (!ask) return
        const groups = data.groups ?? (data.groups = [])
        if (msg.ok && ask.group) {
          const into = groups.find((g) => g.id === ask.group)
          if (into) into.seats = [...new Set([...into.seats, ...ask.seats])].filter((s) => s < data.seats.length).sort((a, b) => a - b)
          data.groupAsks = (data.groupAsks ?? []).filter((a) => a !== ask)
          this.pruneAsks(data)
        } else if (msg.ok) {
          if (groups.length >= MAX_GROUPS) return
          groups.push({ id: ask.id, name: ask.name, seats: [ask.from, ...ask.seats].filter((s) => s < data.seats.length).sort((a, b) => a - b), messages: [] })
          data.groupAsks = (data.groupAsks ?? []).filter((a) => a !== ask)
        } else {
          ask.declined = true
        }
        await this.save()
        if (msg.ok) this.pushGroups(data)
        this.pushGroupAsks(data)
        return
      }

      case 'groupDelete': {
        if (who.role !== 'host') return
        data.groups = (data.groups ?? []).filter((g) => g.id !== msg.id)
        this.pruneAsks(data)
        await this.save()
        this.pushGroups(data)
        return
      }

      case 'groupSay': {
        if (who.role !== 'host' && who.role !== 'player') return
        const from = who.role === 'host' ? -1 : who.seat
        const g = (data.groups ?? []).find((x) => x.id === msg.group)
        const pic = this.imageOf(data, msg.img)
        const text = pic.img ? IMAGE_WORD : msg.img ? '' : String(msg.text ?? '').trim().slice(0, 500)
        const id = String(msg.id ?? '').slice(0, 64)
        if (!g || !text || !id || (from >= 0 && !g.seats.includes(from)) || g.messages.some((m) => m.id === id)) return
        const by = who.role === 'player' ? this.sharedBy(data, who) : undefined
        g.messages.push({ id, from, text, at: Date.now(), ...(by ? { by } : {}), ...pic })
        if (g.messages.length > MAX_GROUP_MESSAGES) g.messages = g.messages.slice(-MAX_GROUP_MESSAGES)
        await this.save()
        this.pushGroups(data)
        for (const seat of g.seats) if (seat !== from) this.notify(data, seat, 'group')
        if (from >= 0) this.notifyHost(data, 'group')
        return
      }

      case 'react': {
        const emoji = String(msg.emoji ?? '')
        if (who.role === 'guest' || (emoji && !isEmoji(emoji))) return
        const by = who.role === 'host' ? 'host' : who.role === 'player' ? String(who.seat) : who.id
        const find = <T extends { id: string }>(list: T[] | undefined) => list?.find((m) => m.id === msg.to)
        if (msg.group) {
          const g = who.role === 'spectator' ? undefined : (data.groups ?? []).find((x) => x.id === msg.group && (who.role === 'host' || x.seats.includes(who.seat)))
          const m = find(g?.messages)
          if (!m || !putReaction(m, by, emoji)) return
          await this.save()
          this.pushGroups(data)
          return
        }
        if (msg.watch) {
          const m = who.role === 'player' ? undefined : find(data.watchChat)
          const name = who.role === 'spectator' ? (data.spectators ?? []).find((x) => x.id === who.id)?.name : undefined
          if (!m || !putReaction(m, by, emoji, name)) return
          await this.save()
          this.pushWatchChat(data)
          return
        }
        // 私信：说书人发的文字和玩家发来的，两边都能加
        const m = find(data.messages.filter((x) => x.kind === 'text' && !x.cancelled)) ?? find(data.whispers)
        if (!m || who.role === 'spectator' || (who.role === 'player' && m.seat !== who.seat) || !putReaction(m, by, emoji)) return
        await this.save()
        this.pushInbox(data, m.seat)
        this.pushHost(data)
        return
      }

      case 'watchSay': {
        if (who.role !== 'host' && who.role !== 'spectator') return
        const me = who.role === 'spectator' ? (data.spectators ?? []).find((x) => x.id === who.id) : null
        if (who.role === 'spectator' && !me) return
        const pic = this.imageOf(data, msg.img)
        const text = pic.img ? IMAGE_WORD : msg.img ? '' : String(msg.text ?? '').trim().slice(0, 500)
        const id = String(msg.id ?? '').slice(0, 64)
        const chat = data.watchChat ?? (data.watchChat = [])
        if (!text || !id || chat.some((m) => m.id === id)) return
        chat.push({ id, from: me ? me.id : 'host', name: me ? me.name : '', text, at: Date.now(), ...pic })
        if (chat.length > MAX_WATCH_MESSAGES) data.watchChat = chat.slice(-MAX_WATCH_MESSAGES)
        await this.save()
        this.pushWatchChat(data)
        if (me) this.notifyHost(data, 'group')
        return
      }

      // ——— 旁观 ———
      case 'shareSeats': {
        if (who.role !== 'host' || !!data.shareSeats === !!msg.on) return
        if (msg.on) data.shareSeats = true
        else delete data.shareSeats
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      case 'rules': {
        if (who.role !== 'host' || typeof msg.text !== 'string') return
        const text = msg.text.trim().slice(0, RULES_MAX)
        if ((data.rules ?? '') === text) return
        if (text) data.rules = text
        else delete data.rules
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // 扔道具：只在白天和配板、结束后，夜里手机不能亮。不推送，只记次数（结算页的“本局道具”），刷屏的多出来的直接丢掉
      case 'gift': {
        if (who.role !== 'player' || (data.night && !data.ended) || !GIFTS.includes(msg.what)) return
        const to = Number(msg.to), key = who.token ?? ''
        // 21 是说书人，AI 说书的房间没有
        if (!Number.isInteger(to) || to === who.seat || !(to === 21 ? !data.aist && !INVITES.includes(msg.what) : data.seats[to]?.token)) return
        const now = Date.now()
        // 路上快慢不一，放宽一点
        if (now - (this.gifts.get(key) ?? 0) < GIFT_GAP_MS - 200) return
        this.gifts.set(key, now)
        if (GIFT_ITEMS.find((x) => x.id === msg.what)?.unlock && !(await this.owns(peopleOf(data.seats[who.seat]).find((p) => p.token === who.token)?.userId, 'gifts', msg.what))) return
        const also = bounces(msg.what, who.seat, to, data.seats.flatMap((s, i) => (s.token ? [i] : [])))
        const gift: Gift = { id: crypto.randomUUID(), from: who.seat, to, what: msg.what, ...(also.length ? { also } : null) }
        if (INVITES.includes(gift.what)) this.asks.set(who.seat, { gift, at: now })
        else this.count(data, (c) => countThrow(c, key, [to, ...also].map((s) => (s === 21 ? HOST_KEY : data.seats[s].token!)), gift.what))
        this.showGift(gift)
        return
      }

      // 回应击掌、干杯、决斗：只有被邀请的人能回，过了时间就不算
      case 'giftBack': {
        if (who.role !== 'player' || (data.night && !data.ended)) return
        const ask = [...this.asks.values()].find((x) => x.gift.id === msg.id)
        if (!ask || ask.gift.to !== who.seat) return
        this.asks.delete(ask.gift.from)
        // 路上快慢不一，放宽一点
        if (Date.now() - ask.at > INVITE_MS + 1_500) return
        const { from, to, what } = ask.gift
        const win = what === 'duel' ? (Math.random() < 0.5 ? from : to) : undefined, token = win === undefined ? null : data.seats[win]?.token
        if (token) this.count(data, (c) => countDuel(c, token))
        this.showGift({ ...ask.gift, id: crypto.randomUUID(), met: true, ...(win === undefined ? null : { win }) })
        return
      }

      // 当众做动作：所有人的小镇上都看得到。和扔道具一样夜里不行、不存、限次数；只能做免费的、自己换上的和解锁了的
      case 'act': {
        if (who.role !== 'player' || (data.night && !data.ended)) return
        const key = who.token ?? '', last = this.acts.get(key), now = Date.now(), move = MOVE_ITEMS.find((x) => x.id === msg.move)
        if (!move || move.id === 'none' || (last && (now - last.at < ACT_GAP_MS - 200 || last.n >= ACT_MAX))) return
        const me = peopleOf(data.seats[who.seat]).find((p) => p.token === who.token)
        if (move.unlock && decodeLook(me?.avatar ?? '')?.move !== move.id && !(await this.owns(me?.userId, 'moves', move.id))) return
        // 问账号的时候又来了一个
        if (this.acts.get(key) !== last) return
        this.acts.set(key, { at: now, n: (last?.n ?? 0) + 1 })
        for (const s of this.sockets()) if (this.who(s).role !== 'guest') this.send(s, { type: 'act', seat: who.seat, move: move.id })
        return
      }

      // 说书人开始、停止录公聊（玩家手机上写着“说书人正在录音”）
      case 'recording': {
        // AI 说书的房间由玩家录，同时只有一台：别人在录、还在线，就不能再开
        if (who.role === 'player' && data.aist) {
          const r = data.aist, mine = r.recorder === who.seat
          const other = r.recorder !== undefined && !mine && this.sockets().some((x) => { const w = this.who(x); return w.role === 'player' && w.seat === r.recorder })
          if (mine === !!msg.on || other || (msg.on && (r.stage !== 'play' || data.night))) return
          if (msg.on) r.recorder = who.seat
          else this.stopRecorder(r)
          await this.save(false)
          this.broadcastRoom(data)
          return
        }
        if (who.role !== 'host' || !!data.recording === !!msg.on) return
        if (msg.on) data.recording = true
        else delete data.recording
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // 说书人允许、不允许玩家录私聊
      case 'privateTalk': {
        if (who.role !== 'host') return
        // 以前的网页开私聊录音时带着 Key
        if (msg.gpt) await this.setTalk(data, msg.gpt)
        if (!!data.privateTalk === !!msg.on) return
        if (msg.on) data.privateTalk = true
        else { delete data.privateTalk; delete data.talking }
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // 说书人的转文字设置（连上时、改了 AI 设置时发）：有 Key 用 GPT，没有用免费额度
      case 'talkSetup': {
        if (who.role !== 'host') return
        await this.setTalk(data, msg.setup)
        return
      }

      // 说书人用 AI 校对过录音
      case 'talkFix': {
        if (who.role !== 'host' || !Array.isArray(msg.lines)) return
        await this.fixTalk(data, msg.lines)
        return
      }

      // 说书人那台手机收下了转好的私聊
      case 'talkAck': {
        if (who.role !== 'host' || !Array.isArray(msg.ids)) return
        const ids = new Set(msg.ids.filter((x): x is string => typeof x === 'string'))
        const done = (await this.ctx.storage.get<TalkDone[]>('talkDone')) ?? []
        const left = done.filter((l) => !ids.has(l.id))
        if (left.length === done.length) return
        if (left.length) await this.ctx.storage.put('talkDone', left)
        else await this.ctx.storage.delete('talkDone')
        return
      }

      // 玩家开始、停止录私聊（说书人看得到谁在录）
      case 'talking': {
        if (who.role !== 'player') return
        const on = !!msg.on && !!data.privateTalk
        const list = (data.talking ?? []).filter((s) => s !== who.seat)
        if (on) list.push(who.seat)
        if (list.length === (data.talking ?? []).length && list.every((s) => data.talking?.includes(s))) return
        if (list.length) data.talking = list.sort((a, b) => a - b)
        else delete data.talking
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      case 'aist': {
        if (who.role !== 'player' || !data.aist) return
        const id = String(msg.id ?? '').slice(0, 64), key = `${who.seat}:${id}`
        // 断线重连后手机会把没收到回音的再发一次：做过的只回结果，还在做的回给新的连接
        const old = this.aistDone.get(key)
        if (old) {
          old.ws = ws
          if (old.no !== undefined) this.send(ws, { type: 'aistDone', id, no: old.no })
          return
        }
        const act: { ws: WebSocket; no?: Refused | null } = { ws }
        this.aistDone.set(key, act)
        if (this.aistDone.size > 300) this.aistDone.delete(this.aistDone.keys().next().value!)
        await this.aist.input(who.seat, msg.input, (no) => { act.no = no; this.send(act.ws, { type: 'aistDone', id, no }) })
        return
      }

      // AI 说书的局开始以后加入：多一个座位，当旅行者
      case 'join': {
        if (!data.aist || (who.role !== 'guest' && who.role !== 'spectator')) return
        if (await this.sawTable(data, who, msg.watchToken)) { this.send(ws, SAW); return }
        let seat = -1
        if (data.seats.length < MAX_SEATS) await this.aist.join(() => { seat = data.seats.push({ token: null, name: '' }) - 1 })
        if (seat < 0) { this.send(ws, { type: 'error', code: 'bad-seat', message: '当前无法加入' }); return }
        await this.claim(ws, data, { type: 'claim', seat, name: msg.name, watchToken: msg.watchToken })
        return
      }

      case 'watchGrimoire': {
        if (who.role !== 'host') return
        const changed = !!data.watchGrimoire !== !!msg.allow
        data.watchGrimoire = !!msg.allow
        if (msg.allow) for (const s of data.spectators ?? []) delete s.ask
        delete data.live
        if (!data.watchGrimoire) await this.saveLive(null)
        await this.save()
        await this.pushLive(data)
        // 录音转的文字跟着：允许了把前面的整份发过去，不允许了收回（结束后不收）
        if (changed && !data.ended) {
          for (const x of this.sockets()) {
            if (this.who(x).role !== 'spectator') continue
            if (data.watchGrimoire) await this.sendAllTalk(x)
            else this.send(x, { type: 'talk', lines: [], reset: true })
          }
        }
        this.broadcastRoom(data)
        return
      }

      case 'grimoireLive': {
        if (who.role !== 'host' || !data.watchGrimoire) return
        const grimoire = msg.grimoire ? cleanGrimoire(msg.grimoire) : undefined
        const story = cleanStory(msg.story)
        // 只发来后面一截记录的：接在已经有的前面那些后面
        const from = Number(msg.logsFrom)
        if (story && Number.isInteger(from) && from > 0) {
          const have = (await this.loadLive())?.story?.logs ?? []
          story.logs = [...have.slice(0, from), ...story.logs].slice(0, MAX_LIVE_LOGS)
        }
        await this.saveLive(grimoire ? { grimoire, story } : null)
        if (!msg.more) await this.pushLive(data)
        return
      }

      case 'unwatchKick': {
        if (who.role !== 'host') return
        data.spectators = (data.spectators ?? []).filter((s) => s.id !== msg.id)
        await this.save()
        for (const x of this.sockets()) {
          const w = this.who(x)
          if (w.role === 'spectator' && w.id === msg.id) {
            x.serializeAttachment({ role: 'guest' } satisfies Who)
            this.send(x, { type: 'kicked', reason: 'unwatch' })
          }
        }
        this.broadcastRoom(data)
        return
      }

      case 'leave': {
        if (who.role !== 'player') return
        const me = this.personOf(data, who)
        // 已经不是这个座位上的人了（在另一个标签页离开过、座位换了人）：只改这条连接，不动现在坐着的人
        if (!me) { ws.serializeAttachment({ role: 'guest' } satisfies Who); return }
        this.noteLeaver(data, who.seat, me)
        this.dropTabs(data, ws, who.seat, me.token)
        this.removePerson(data, who.seat, me.token)
        if (data.seats[who.seat]?.token === null) { this.dropAsks(data, who.seat); this.dropTalking(data, who.seat) }
        ws.serializeAttachment({ role: 'guest' } satisfies Who)
        if (data.aist && data.seats[who.seat]?.token === null) await this.aist.unjoin(who.seat, () => data.seats.pop())
        await this.settleAfterLeave(data)
        await this.save()
        this.broadcastRoom(data)
        this.pushGroupAsks(data)
        // 好友列表里的“在哪个房间”最后再改：等账号那边的时候，同一条连接可能已经发来“坐另一个座位”，
        // 以前先等它、再改座位，改的就是刚坐下的那个，手机上写着坐下了、中转却当他没入座（2026-12-22）
        await this.presence(me.userId, data.code, 'noPlayer')
        return
      }

      // ——— 说书人 ———
      case 'seats': {
        if (who.role === 'host') await this.setSeats(data, Math.max(0, Math.min(MAX_SEATS, Math.floor(msg.count))))
        return
      }

      case 'phase': {
        if (who.role !== 'host') return
        const changed = data.phase !== String(msg.phase).slice(0, 20), dawn = data.night && !msg.night, before = data.phase
        data.phase = String(msg.phase).slice(0, 20)
        data.night = !!msg.night
        if (changed) { delete data.notice; delete data.trial; delete data.block }
        // 回到配板：是新的一局了，上一局退出的人不算
        if (data.phase === SETUP_PHASE) delete data.leavers
        // 入夜：私聊录音玩家手机自己停，这里也不再写谁在录
        if (data.night) delete data.talking
        // 天亮了：间谍、寡妇看的魔典收回（删掉内容，还没看的也不再显示）
        const revoked = data.night ? new Set<number>() : this.revokeGrimoires(data)
        // 天亮了：夜里没回的（让他选、发动能力）收回，白天不再盖着页面（用户 2026-12-31 定的，以前到下一晚才收）。
        // 新的一晚：白天发的、没回的也收回，免得和今晚的混在一起。
        // 角色不算；说书人发的文字也不算（白天回的话、给的信息，手机锁着没看到，入夜就没了）
        if (changed && (data.night || dawn)) {
          for (const m of data.messages) {
            if (m.readAt || m.cancelled || m.kind === 'role' || m.kind === 'text' || (dawn ? m.phase !== before : m.phase === data.phase)) continue
            m.cancelled = true
            m.readAt = Date.now()
            revoked.add(m.seat)
          }
        }
        await this.save(changed)
        this.broadcastRoom(data)
        for (const seat of revoked) this.pushInbox(data, seat)
        if (revoked.size) this.pushHost(data)
        return
      }

      case 'send': {
        if (who.role !== 'host') return
        const now = Date.now()
        const seats = new Map<number, MessageKind>()
        for (const m of msg.messages.slice(0, MAX_SEATS * 2)) {
          if (!(m.seat >= 0 && m.seat < data.seats.length)) continue
          let grimoire: GrimoireInfo | undefined
          if (m.kind === 'grimoire') {
            grimoire = cleanGrimoire(m.grimoire)
            if (!grimoire) continue
            // 每个座位只留最新的一份魔典：旧的删掉内容，还没看的也不再显示
            this.revokeGrimoires(data, m.seat)
          }
          data.messages.push({
            id: String(m.id).slice(0, 64), seat: m.seat, kind: m.kind, text: String(m.text ?? '').slice(0, 2000), ...(m.kind === 'text' ? this.imageOf(data, m.img?.id) : {}),
            count: m.count, role: m.role, step: m.step, phase: data.phase, sentAt: now, ...(grimoire ? { grimoire } : {}),
            ...(m.kind === 'choose' ? chooseOptions(m) : {}), ...(m.kind === 'choose' && m.ballot ? { ballot: String(m.ballot).slice(0, 64) } : {}),
          })
          seats.set(m.seat, m.kind)
        }
        if (data.messages.length > MAX_MESSAGES) data.messages = data.messages.slice(-MAX_MESSAGES)
        // 说书人给这个座位发了东西，就算看过他之前的私信了（不管是点通知条“回复”、从夜晚顺序还是记事本发的）
        for (const w of data.whispers ?? []) if (!w.readAt && seats.has(w.seat)) w.readAt = now
        await this.save()
        for (const seat of seats.keys()) this.pushInbox(data, seat)
        this.pushHost(data)
        for (const seat of seats.keys()) this.notify(data, seat)
        return
      }

      case 'script': {
        if (who.role !== 'host') return
        const s = msg.script
        const clean = (list: ScriptCharacter[] | undefined): ScriptCharacter[] => (Array.isArray(list) ? list : []).slice(0, 120).map((c) => ({
          id: String(c.id ?? '').slice(0, 60), name: String(c.name ?? '').slice(0, 30), ability: String(c.ability ?? '').slice(0, 400),
          imageURL: String(c.imageURL ?? '').slice(0, 300), team: String(c.team ?? '').slice(0, 20),
          firstNightOrder: Number(c.firstNightOrder) || 0, otherNightOrder: Number(c.otherNightOrder) || 0,
          ...(Array.isArray(c.reminders) && c.reminders.length ? { reminders: c.reminders.slice(0, 12).map((x) => String(x).slice(0, 40)) } : {}),
        }))
        data.script = {
          name: String(s?.name ?? '').slice(0, 60), characters: clean(s?.characters), travelers: clean(s?.travelers), fabled: clean(s?.fabled),
          travelerSeats: Math.max(0, Math.min(20, Math.floor(Number(s?.travelerSeats)) || 0)),
          jinxes: (Array.isArray(s?.jinxes) ? s.jinxes : []).slice(0, 60).map((j) => ({
            name: String(j.name ?? '').slice(0, 60), description: String(j.description ?? '').slice(0, 600),
            imageURL: String(j.imageURL ?? '').slice(0, 300), type: Number(j.type) === 0 ? 0 : 1,
          })),
          ...(Array.isArray(s?.infoOrder) && s.infoOrder.length === 2 && s.infoOrder.every((n) => Number.isFinite(n)) ? { infoOrder: s.infoOrder } : {}),
        }
        await this.save(false)
        for (const ws of this.sockets()) {
          const role = this.who(ws).role
          if (role === 'player' || role === 'spectator') this.send(ws, { type: 'script', script: data.script })
        }
        return
      }

      case 'closeBallot': {
        if (who.role !== 'host') return
        const ballot = String(msg.ballot ?? ''), seats = ballotVotes(data.messages, ballot).map((v) => v.seat)
        if (!ballot || !seats.length) return
        endBallot(data.messages, ballot)
        await this.save()
        for (const seat of seats) this.pushInbox(data, seat)
        this.pushHost(data)
        return
      }

      case 'cancel': {
        if (who.role !== 'host') return
        const ids = new Set(msg.ids)
        const seats = new Set<number>()
        for (const m of data.messages) {
          if (ids.has(m.id) && !m.readAt) { m.cancelled = true; m.readAt = Date.now(); seats.add(m.seat) }
        }
        await this.save()
        for (const seat of seats) this.pushInbox(data, seat)
        this.pushHost(data)
        return
      }

      case 'whisperRead': {
        if (who.role !== 'host') return
        const ids = new Set(msg.ids)
        const seats = new Set<number>()
        for (const w of data.whispers ?? []) {
          if (ids.has(w.id) && !w.readAt) { w.readAt = Date.now(); seats.add(w.seat) }
        }
        await this.save()
        for (const seat of seats) this.pushInbox(data, seat)
        this.pushHost(data)
        return
      }

      case 'status': {
        if (who.role !== 'host') return
        const n = data.seats.length
        const before = JSON.stringify([data.alive, data.deadVote])
        data.alive = Array.from({ length: n }, (_, i) => msg.alive?.[i] !== false)
        data.deadVote = Array.from({ length: n }, (_, i) => msg.deadVote?.[i] !== false)
        data.deaths = deaths(msg.deaths, data.alive)
        await this.save(before !== JSON.stringify([data.alive, data.deadVote]))
        this.broadcastRoom(data)
        return
      }

      case 'timer': {
        if (who.role !== 'host') return
        const t = msg.timer
        const now = Date.now()
        const num = (v: unknown) => Math.max(0, Number(v) || 0)
        data.timer = t ? {
          gameStart: now - num(t.gameElapsed), phaseStart: now - num(t.phaseElapsed), night: !!t.night,
          timerAt: now, timerElapsed: num(t.timerElapsed), running: !!t.running, countdown: num(t.countdown),
        } : null
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // 提名和投票结果，都是公开的。sync 是说书人刚连上时对一遍：已经看过的结果不再演一次
      case 'trial': {
        if (who.role !== 'host' || data.night || data.ended) return
        const had = data.trial, open = !!had && !had.votes, on = data.block
        if (msg.block === null) data.block = null
        else if (msg.block !== undefined) { if (Number.isInteger(msg.block) && msg.block >= 0 && msg.block <= 21) data.block = msg.block; else delete data.block }
        if (msg.trial !== undefined) {
          const next = trialOf(msg.trial)
          if (msg.sync && next?.votes && !(open && had.from === next.from && had.to === next.to)) { if (open) delete data.trial }
          else if (next) data.trial = { ...next, at: Date.now() }
          else if (!msg.sync || open) delete data.trial
        }
        if (data.trial === had && data.block === on) return
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      // 线上局（remote.ts）：说书人、坐着的玩家都从这里走
      case 'remote': case 'go': case 'lock': case 'invite': case 'recall': case 'noms': case 'nominate': case 'poll': case 'hand': case 'hush': case 'floor': case 'call': {
        if (who.role !== 'host' && who.role !== 'player') return
        const seat = who.role === 'host' ? TELLER : who.seat, was = data.remote?.call
        const res = remoteMsg(data, seat, msg.type === 'remote' && !this.voice.ready ? { ...msg, voice: false } : msg)
        if (!res) return
        if (res === 'ok') {
          await this.save(msg.type !== 'hand')
          this.broadcastRoom(data)
          if (was !== data.remote?.call) for (const x of [was, data.remote?.call]) if (x !== undefined) this.tellCall(data, x)
          return
        }
        if ('no' in res) { this.send(ws, { type: 'remoteNo', why: res.no }); return }
        if ('invite' in res) {
          await this.save(false)
          const { from, to, place } = res.invite
          for (const x of this.sockets()) { const w = this.who(x); if (w.role === 'player' && w.seat === to) this.send(x, { type: 'invite', from, place }) }
          return
        }
        const hosts = this.sockets().filter((x) => this.who(x).role === 'host')
        if (!hosts.length) this.send(ws, { type: 'remoteNo', why: 'host' })
        for (const x of hosts) this.send(x, { type: 'nominate', ...res.ask })
        return
      }

      case 'rtc': {
        if ((who.role !== 'host' && who.role !== 'player') || !Number.isInteger(msg.n)) return
        const out = await this.voice.ask(who.role === 'host' ? TELLER : who.seat, who.rtc, msg)
        if (out.vid) {
          // 等的时候他可能离座了
          const now = this.who(ws)
          if (now.role === 'host' || now.role === 'player') ws.serializeAttachment({ ...now, rtc: out.vid } satisfies Who)
          await this.save(false)
        }
        this.send(ws, { type: 'rtc', n: msg.n, ...out })
        return
      }

      // 场上情况弹到每个人手机上：都是公开的（死活已经同步，票数按提名记录算）。只在白天，夜里的死亡还没公布
      case 'notice': {
        if (who.role !== 'host' || data.night || data.ended || typeof msg.id !== 'string') return
        const n = (v: unknown, max = 99) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0))
        const block = Array.isArray(msg.block) ? msg.block.slice(0, 25).map((x) => n(x, 21)) : []
        data.notice = { id: msg.id.slice(0, 40), at: Date.now(), alive: n(msg.alive), need: n(msg.need), ...(block.length ? { tie: n(msg.tie), block } : {}) }
        await this.save(false)
        this.broadcastRoom(data)
        return
      }

      case 'reset': {
        if (who.role !== 'host') return
        await this.resetRoom(data)
        // 以前的网页不在 hello 里带是哪一局：不知道新的一局是哪个存档，下次说书人连上时再认
        delete data.hostGameId
        delete data.gameLocked
        await this.save(false)
        return
      }

      case 'kick': {
        if (who.role === 'host') await this.kickSeat(data, Math.floor(msg.seat))
        return
      }

      case 'close': {
        if (who.role !== 'host') return
        // MVP 还没公布、有人投了：先公布，记进战绩（和沿用房间开新的一局一样）
        await this.revealIfVoted(data)
        await this.wipe(data.code)
        return
      }
    }
  }

  async webSocketClose(ws: WebSocket) { await this.gone(ws) }
  private async gone(ws: WebSocket) {
    const data = await this.load()
    if (!data) return
    const talking = !!data.voice
    this.closing = ws
    this.broadcastRoom(data, ws)
    this.closing = undefined
    // 公布以后说书人才走的：结果他已经有了，到点就能关房间
    const got = !!data.autoClose && !data.autoClose.hostGot && !data.revealAt && this.who(ws).role === 'host'
    if (got) data.autoClose!.hostGot = true
    if (talking || got) await this.save(false)
  }

  async webSocketError(ws: WebSocket) { await this.gone(ws) }
}
