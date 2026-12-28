// 说书人账号里的 AI 复盘有了新的一份：发给还在结算页的玩家、记进大家的战绩。
// 说书人的网页只在这一局还开着时才把复盘发到房间（web/src/online/endGame.ts 的 sendFinal）；生成要几分钟，
// 这期间开了下一局、或者之后从说书记录里生成的，靠这里送到（以前玩家战绩里就一直没有这局的复盘，2026-12-28）
import type { Env } from './index'
import type { FinalInfo, PlayRecord } from '../../web/src/net/protocol'
import { mvpOf } from '../../web/src/net/playMetrics'
import { findPlaysOf } from './admin'

/** uid 是带这一局的说书人，text 是复盘 JSON（调用的地方查过格式）。返回发到了哪个房间，或者改了几个人的战绩 */
export async function spreadRecap(env: Env, uid: string, gameId: string, text: string): Promise<{ room: string } | { plays: number }> {
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
  const hosted = await accounts.playHosted(gameId, uid)
  // 房间还在（一天内）：和说书人传的一样处理。开了下一局的，这一局的房间记在 playHosted 里
  const now = (await accounts.hostingNow()).find((h) => h.userId === uid)?.room
  for (const room of new Set([hosted?.room, now])) {
    if (room && (await env.ROOM.get(env.ROOM.idFromName(room)).ownerRecap(gameId, text)) === 'ok') return { room }
  }
  // 房间没了：直接改记了这一局的人的战绩（复盘和 AI 评的 MVP）
  const recap = JSON.parse(text) as unknown
  let plays = 0
  for (const f of await findPlaysOf(env, hosted?.playId ?? gameId)) {
    const data = env.USERDATA.get(env.USERDATA.idFromName(f.userId))
    const raw = await data.playDetail(f.play.gameId)
    if (!raw) continue
    const old = JSON.parse(raw) as FinalInfo
    if (JSON.stringify(old.recap ?? null) === JSON.stringify(recap)) continue
    const final = { ...old, recap }
    delete final.recapBy
    const play: PlayRecord = { ...f.play, mvp: mvpOf(recap, f.play.seat) }
    await data.replacePlay(play, JSON.stringify(final))
    plays++
  }
  return { plays }
}

/** 说书人自己同步上来的复盘（PUT /me/recaps）：是他带的局才送，不能往别人的局里塞 */
export async function spreadOwnRecap(env: Env, uid: string, gameId: string, text: string): Promise<void> {
  if (text.length > 200_000) return
  const recap = JSON.parse(text) as unknown
  if (!recap || typeof recap !== 'object' || Array.isArray(recap)) return
  if (await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')).playHosted(gameId, uid)) await spreadRecap(env, uid, gameId, text)
}
