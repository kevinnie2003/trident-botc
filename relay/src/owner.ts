// 站长后台（2026-12-20 用户要的）：站长（社区的 owner，community.ts 的 admins 表，用 /admin/owners 设）用自己的登录口令在 app 里
// 看全站对局、看正开着的房间、替说书人结算、补 AI 复盘、看数据和剧本库反馈，不用每次找命令行。
// 删一局、按备份恢复、改座位重算这些改不回来的照旧只能用管理口令（admin.ts）。
//   GET    /me/owner                                 是不是站长（不是返回 403），带上数据统计
//   GET    /me/owner/users                           所有账号的编号和名字
//   GET    /me/owner/draws                           每个账号穿着什么、抽到了什么（drawReport.ts）
//   GET    /me/owner/games                           全站对局：说书人同步上来的存档（hosted），和只记在玩家战绩里的局（plays）
//   GET    /me/owner/games/<uid>/<gameId>            这个说书人的一局存档、AI 复盘，房间还在的话带上说书人看到的房间（结算页用）
//   POST   /me/owner/games/<uid>/<gameId>/recap {recap}   补 AI 复盘：存进说书人账号；房间还在就发给大家、记进战绩，房间没了就直接改各人的战绩
//   GET    /me/owner/plays/<gameId>?uid=<账号编号>    只记在玩家战绩里的局（AI 说书、说书人没登录）：这个账号存的精简复盘，AI 说书的带上群聊（玩家自己打开的没有）；补 AI 复盘走 /me/plays/<gameId>/recap
//   GET    /me/owner/rooms                           24 小时内开着房间的说书人：房间现在什么样
//                                                  AI 说书、说书人没登录的房间也在里面（uid 是空的）；GET /me/owner/rooms/<房间号>/game 结束后的整局（群聊、判定、录音、赞踩），
//                                                  加 ?live=1 连没结束的 AI 说书也给
//   POST   /me/owner/rooms/<房间号>/close            关掉还没开局、已经结束的房间（管理接口 POST /admin/rooms/<房间号>/close 一样）
//   POST   /me/owner/rooms/<uid>/<gameId>/final {FinalInfo}   替说书人结束（和他点结束一样），结束后的存档也存回他的账号
//   GET    /me/owner/errors                          网页出错的报告（errors.ts）；DELETE /me/owner/errors[/<key>] 删掉一条或全部
//   /me/owner/lend…                                  把 AI Key 借给别的说书人（lend.ts）
//   GET    /me/owner/feedback                        剧本库的反馈；DELETE /me/owner/feedback/<n> 删掉处理完的
import type { Env } from './index'
import type { Accounts } from './accounts'
import type { AccountUser, FinalInfo, HostedGame, PlayRecord, Winner } from '../../web/src/net/protocol'
import { communityOf } from './community'
import { drawReport } from './drawReport'
import { libraryOf } from './library'
import { spreadRecap } from './recapSpread'
import { ASR_LIMITS } from './transcribe'
import { handleOwnerLend } from './lend'

// 网页在 tridentbotc.com，中转在 api.tridentbotc.com：每个返回都要带跨域头，不然浏览器拿不到（测试里不走浏览器，看不出来）
const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
const LIST = 400

export interface OwnerHosted extends HostedGame { uid: string; host: string }
export interface OwnerPlay { gameId: string; playName: string; endedAt: number; winner: Winner; players: number; aist?: boolean; /** 投了不计入战绩，只有站长这里有 */ uncounted?: boolean; people: { uid: string; name: string; seat: number }[] }

/** 现在开着的房间：登录了的说书人开的，和没登录开的（uid 是空的） */
export async function openRooms(env: Env) {
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')) as DurableObjectStub<Accounts>
  const rows = await accounts.hostingNow()
  const names = await accounts.usernames(rows.map((r) => r.userId))
  const out = []
  for (const r of rows) {
    const info = await env.ROOM.get(env.ROOM.idFromName(r.room)).hostingInfo(r.userId)
    if (info) out.push({ ...info, uid: r.userId, host: names[r.userId] ?? '' })
  }
  for (const r of await accounts.looseRooms()) {
    const info = await env.ROOM.get(env.ROOM.idFromName(r.room)).looseInfo()
    if (info) out.push({ ...info, uid: '', host: '' })
  }
  return out
}

export async function handleOwner(request: Request, env: Env, parts: string[], user: AccountUser): Promise<Response> {
  if (!(await communityOf(env).isOwner(user.id))) return json({ error: '仅限管理员使用' }, 403)
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')) as DurableObjectStub<Accounts>
  const dataOf = (uid: string) => env.USERDATA.get(env.USERDATA.idFromName(uid))
  const method = request.method
  const url = new URL(request.url)
  const [, , what, a, b, c] = parts.map((p) => decodeURIComponent(p))

  if (!what && method === 'GET') {
    return json({
      ...(await accounts.stats()), backup: !!env.BACKUP, backupUsage: await accounts.getMeta('backupUsage') ?? null, daily: await accounts.getMeta('dailyProgress') ?? null, hosting: (await accounts.hostingNow()).length,
      asr: await accounts.asrUsage(), asrLimits: ASR_LIMITS, errors: (await accounts.clientErrors()).length,
    })
  }
  if (what === 'errors' && method === 'GET') return json(await accounts.clientErrors())
  if (what === 'errors' && method === 'DELETE') { await accounts.clearClientErrors(a || undefined); return json({ ok: true }) }
  if (what === 'users' && method === 'GET') return json(await accounts.allUsers())
  if (what === 'draws' && !a && method === 'GET') return json(await drawReport(env))
  if (what === 'lend') return handleOwnerLend(request, env, a, user)

  if (what === 'games' && !a && method === 'GET') {
    const users = await accounts.allUsers()
    const hosted: OwnerHosted[] = []
    const plays = new Map<string, OwnerPlay>()
    for (const u of users) {
      const d = dataOf(u.id)
      for (const g of await d.hosted()) hosted.push({ ...g, uid: u.id, host: u.name })
      for (const p of await d.rawPlays()) {
        const row = plays.get(p.gameId) ?? { gameId: p.gameId, playName: p.playName, endedAt: p.endedAt, winner: p.winner, players: p.playerCount, ...(p.aist ? { aist: true } : {}), people: [] }
        row.people.push({ uid: u.id, name: u.name, seat: p.seat })
        plays.set(p.gameId, row)
      }
    }
    // 说书人同步了存档的局，玩家战绩那边就不再列一遍
    const ids = new Set(hosted.map((g) => g.id))
    hosted.sort((x, y) => y.savedAt - x.savedAt)
    for (const x of await accounts.keptPlays()) { const p = JSON.parse(x) as OwnerPlay; if (!plays.has(p.gameId)) plays.set(p.gameId, p) }
    const only = [...plays.values()].filter((p) => !ids.has(p.gameId)).sort((x, y) => y.endedAt - x.endedAt)
    only.forEach((p) => p.people.sort((x, y) => x.seat - y.seat))
    return json({ hosted: hosted.slice(0, LIST), plays: only.slice(0, LIST) })
  }
  if (what === 'games' && a && b && !c && method === 'GET') {
    const g = await dataOf(a).getGame(b)
    if (!g) return json({ error: '未找到该局' }, 404)
    const recap = await dataOf(a).getRecap(b)
    // 房间还在：带上说书人看到的房间（结算页的 MVP、赞踩、成就统计、昵称），站长替他存图分享
    const code = (await accounts.hostingNow()).find((h) => h.userId === a)?.room
    const room = code ? await env.ROOM.get(env.ROOM.idFromName(code)).ownerView(b) : null
    return new Response(`{"savedAt":${g.savedAt},"game":${g.data},"recap":${recap ?? 'null'},"room":${JSON.stringify(room)}}`, { headers })
  }
  if (what === 'games' && a && b && c === 'recap' && method === 'POST') {
    const body = (await request.json().catch(() => null)) as { recap?: unknown } | null
    const recap = body?.recap
    if (!recap || typeof recap !== 'object' || Array.isArray(recap)) return json({ error: '格式不正确' }, 400)
    const text = JSON.stringify(recap)
    if (text.length > 200_000) return json({ error: '复盘内容过大' }, 400)
    if (!(await dataOf(a).getGame(b))) return json({ error: '未找到该局' }, 404)
    const saved = await dataOf(a).putRecap(b, text)
    if ('error' in saved) return json(saved, 400)
    return json({ ok: true, ...(await spreadRecap(env, a, b, text)) })
  }
  if (what === 'plays' && a && method === 'GET') {
    const kept = url.searchParams.get('uid') ? null : await accounts.keptPlay(a)
    if (kept) return new Response(kept.final, { headers })
    const raw = await dataOf(url.searchParams.get('uid') ?? '').playDetail(a)
    if (!raw) return json({ error: '未找到该局' }, 404)
    const chats = await accounts.playChats(a), final = chats && JSON.parse(raw) as FinalInfo
    return final ? json({ ...final, game: { ...(final.game as object), groupChats: JSON.parse(chats) } }) : new Response(raw, { headers })
  }

  if (what === 'rooms' && !a && method === 'GET') {
    return json(await openRooms(env))
  }
  if (what === 'rooms' && a && b === 'game' && !c && method === 'GET') {
    const raw = await env.ROOM.get(env.ROOM.idFromName(a)).looseGame(url.searchParams.get('live') === '1')
    return raw ? new Response(raw, { headers }) : json({ error: '对局尚未结束' }, 404)
  }
  if (what === 'rooms' && a && b === 'close' && !c && method === 'POST') {
    const res = await env.ROOM.get(env.ROOM.idFromName(a)).closeIdle()
    return res === 'ok' ? json({ ok: true }) : json(res, 400)
  }
  if (what === 'rooms' && a && b && c === 'final' && method === 'POST') {
    const text = await request.text()
    if (text.length > 1_800_000) return json({ error: '复盘内容过大' }, 400)
    let final: FinalInfo
    try { final = JSON.parse(text) as FinalInfo } catch { return json({ error: '格式不正确' }, 400) }
    const code = (await accounts.hostingNow()).find((h) => h.userId === a)?.room
    const res = code ? await env.ROOM.get(env.ROOM.idFromName(code)).finalFor(a, b, text) : { error: '房间不存在' }
    if (res !== 'ok') return json(res, 400)
    // 结束后的存档存回说书人的账号：他的设备同步后这一局也是结束了的
    await dataOf(a).putGame(b, Date.now(), JSON.stringify(final.game))
    return json({ ok: true, room: code })
  }

  if (what === 'feedback') {
    if (!a && method === 'GET') return json(await libraryOf(env).feedback())
    if (a && method === 'DELETE') return json({ removed: await libraryOf(env).removeFeedback(Number(a)) })
  }
  return json({ error: 'not found' }, 404)
}
