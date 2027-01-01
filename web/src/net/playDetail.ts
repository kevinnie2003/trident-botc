// 战绩里每一局存的复盘（纯函数）：中转记战绩时把结束游戏传上来的 FinalInfo 精简一下存进玩家账号。
// 只留结算页的时间线（ai/ReviewTimeline）和 AI 复盘长图（ai/RecapStory、ai/RecapPoster）用得到的：
// 剧本名、各座位的角色和死活、整局记录、AI 复盘。剧本全部角色的能力、提示标记这些不留，画出来和结算页一模一样。
// 没有说书人存着的局（noHost）多留写 AI 复盘要的（recapFields）：退出房间以后玩家还能在战绩里补复盘。
// 测试在 relay/test/account.test.ts
import type { FinalInfo, TalkLine } from './protocol'
import type { Ruling } from '../aist/types'
import type { TalkPart } from '../game/transcript'
import { mvpWinners } from './mvpVotes'
import { realRoles, seatInText } from './playMetrics'
import { needsAbility } from './roleFeats'
import { keepsAbility } from '../game/tidyLogs'

/** 战绩里记的角色图标：网址，或者剧本里直接嵌着的小图（1 万字以内；再大的不记，战绩列表一次全下载会很慢） */
export function playIcon(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  if (/^https?:\/\//.test(v)) return v.length <= 500 ? v : undefined
  return v.length <= 10_000 && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v) ? v : undefined
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

const nums = (v: unknown): number[] => list(v).map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0))

/** 角色只留名字、阵营、图标（时间线和长图上显示的），有同名不同能力的、能让人活过来的、开局就是邪恶的留着能力（重算成就时认） */
function slimCharacter(v: unknown) {
  const c = obj(v)
  return {
    id: c.id ?? '', name: c.name ?? '', team: c.team ?? '', imageURL: c.imageURL ?? '',
    ...(typeof c.name === 'string' && typeof c.ability === 'string' && (needsAbility(c.name) || keepsAbility(c.ability)) ? { ability: c.ability.slice(0, 300) } : {}),
  }
}

/** 写 AI 复盘还要的（ai/recapPrompt 的 contextFromSave）：剧本每个角色的能力、标记、恶魔伪装、特殊规则 */
function recapFields(g: Obj) {
  const full = (v: unknown) => { const c = obj(v); return { ...slimCharacter(c), imageURL: playIcon(c.imageURL) ?? '', ability: String(c.ability ?? '').slice(0, 600), setup: !!c.setup } }
  const marks = (v: unknown) => list(v).map(obj).map(({ from = '', effect = '', team = 5, playerId = -1, isGlobal = false, isReversed = false }) => ({ from, effect, team, playerId, isGlobal, isReversed }))
  return {
    gameState: g.gameState ?? 0, playableCharacters: list(g.playableCharacters).map(full), playersHasDeathVote: list(g.playersHasDeathVote),
    playersStates: list(g.playersStates).map(marks), globalStates: marks(g.globalStates), allReminders: [],
    notPresentedGoodCharacters: list(g.notPresentedGoodCharacters).map(slimCharacter), selectedFabledCharacters: list(g.selectedFabledCharacters).map(full),
    jinxList: list(g.jinxList).map(obj).map(({ name = '', description = '', type = 0 }) => ({ name, description, type, imageURL: '' })),
  }
}

/** 记录只留时间线要的字段，不要录音地址、时间戳（timed：写复盘要和录音对上先后，留着时间戳） */
function slimLog(v: unknown, timed = false) {
  const e = obj(v)
  return {
    id: e.id ?? '', type: e.type ?? 0, message: e.message ?? '', messager: e.messager ?? 0, characterName: e.characterName ?? '',
    logText: e.logText ?? '', playerNumbers: list(e.playerNumbers), playerCharacters: list(e.playerCharacters), playerTeams: list(e.playerTeams),
    ...(e.exile ? { exile: true } : {}),
    ...(timed && typeof e.timestamp === 'number' ? { timestamp: e.timestamp, ...(typeof e.at === 'number' ? { at: e.at } : {}) } : {}),
    // 投票时活着几个、一共几个、谁用了死人票（复盘长图写差几票、画死人票）
    ...(e.type === 5 ? { ...(typeof e.alive === 'number' ? { alive: e.alive } : {}), ...(typeof e.players === 'number' ? { players: e.players } : {}), ...(list(e.ghosts).length ? { ghosts: nums(e.ghosts) } : {}) } : {}),
    // 标记是哪个角色放的（僧侣、占卜师这些角色专属成就认它）
    ...(e.type === 1 && e.source ? { source: e.source } : {}),
    // 说书人发给了谁、发的是什么（时间线列出每个人收到的信息）
    ...(e.type === 3 && typeof e.sentTo === 'number' ? { sentTo: e.sentTo, sentKind: e.sentKind } : {}),
  }
}

/** 说书人手动改过的一段：分成的几句，只留该有的字段 */
export const slimParts = (v: unknown): TalkPart[] => list(v).slice(0, 60).map(obj).filter((p) => typeof p.text === 'string' && p.text).map((p) => {
  const who = list(p.who).filter((n): n is number => Number.isInteger(n) && (n as number) >= -1 && (n as number) < 30).slice(0, 30)
  return { text: (p.text as string).slice(0, 4000), ...(who.length ? { who } : {}), ...(p.mark ? { mark: true } : {}) }
})

/** 录音转的文字：只留该有的字段，最多 3000 段 */
function slimTalk(v: unknown): TalkLine[] {
  return list(v).slice(-3000).flatMap((x) => {
    const l = obj(x)
    if (typeof l.at !== 'number' || typeof l.text !== 'string' || !l.text) return []
    const p = obj(l.private)
    return [{
      at: l.at, phase: String(l.phase ?? '').slice(0, 20), text: l.text.slice(0, 4000),
      ...(list(l.parts).length ? { parts: slimParts(l.parts) } : {}), ...(typeof l.raw === 'string' ? { raw: l.raw.slice(0, 4000) } : {}),
      ...(list(l.fixes).length ? { fixes: list(l.fixes).slice(0, 50).map(obj).filter((f) => typeof f.i === 'number' && typeof f.from === 'string' && typeof f.to === 'string').map((f) => ({ i: f.i as number, from: f.from as string, to: f.to as string })) } : {}),
      ...(typeof p.seat === 'number' ? { private: { seat: p.seat, name: String(p.name ?? '').slice(0, 40), ...(list(p.with).length ? { with: nums(p.with).slice(0, 30) } : {}) } } : {}),
    }]
  })
}

/** AI 说书的判定：什么都没发生的不存，核对时的问答（asked）也不存 */
const slimRulings = (v: unknown): Ruling[] => (list(v) as Ruling[]).filter((r) => r?.event?.k && (r.why || r.ops?.length || r.wakes?.length || r.failed)).slice(-600)
  .map((r) => ({ at: r.at, event: r.event, why: r.why, ...(r.wakes ? { wakes: r.wakes } : {}), ops: r.ops ?? [], asked: [], ...(r.failed ? { failed: true } : {}), ...(r.ms ? { ms: r.ms } : {}) }))

/** 中途换掉的角色（现在没人拿着了）：复盘长图前面几夜要画它的图标 */
function goneCards(g: Obj) {
  const had = new Set(list(g.allLogs).flatMap((e) => (obj(e).type === 0 ? list(obj(e).playerCharacters) : [])))
  for (const c of list(g.playersAssignedCharacters)) had.delete(obj(c).name)
  return [...list(g.playableCharacters), ...list(g.characters), ...list(g.travelers)].map(slimCharacter)
    .filter((c) => had.has(c.name) && had.delete(c.name))
}

export function slimFinal(final: FinalInfo): FinalInfo {
  const g = obj(final.game), gone = goneCards(g)
  return {
    winner: final.winner,
    results: final.results,
    roles: realRoles(final.game, final.roles),
    recap: final.recap ?? null,
    // 玩家评选 MVP、座位昵称（战绩里点开一局显示谁当选）
    ...(final.mvp ? { mvp: { counts: nums(final.mvp.counts), winners: mvpWinners(nums(final.mvp.counts)) } } : {}),
    ...(final.names ? { names: list(final.names).map((n) => String(n ?? '').slice(0, 40)) } : {}),
    ...(final.avatars ? { avatars: list(final.avatars).map((a) => String(a ?? '').slice(0, 80)) } : {}),
    // 录下来转成的文字（公聊、私聊）：战绩里点开一局的“录音”分页
    ...(final.talk?.length ? { talk: slimTalk(final.talk) } : {}),
    ...(final.gifts ? { gifts: final.gifts } : {}),
    ...(final.aist ? { aist: true } : {}),
    ...(final.rating ? { rating: { up: Number(final.rating.up) || 0, down: Number(final.rating.down) || 0 } } : {}),
    ...(final.count ? { count: { yes: Number(final.count.yes) || 0, no: Number(final.count.no) || 0 } } : {}),
    ...(list(final.rulings).length ? { rulings: slimRulings(final.rulings) } : {}),
    ...(final.noHost ? { noHost: true } : {}),
    game: {
      playName: g.playName ?? '', gameID: g.gameID ?? '', winner: g.winner ?? '', aliveCount: g.aliveCount ?? 0,
      playersIsAlive: list(g.playersIsAlive),
      playersAssignedCharacters: list(g.playersAssignedCharacters).map(slimCharacter),
      ...(gone.length ? { playableCharacters: gone } : {}),
      ...(final.noHost ? recapFields(g) : {}),
      // 分享图上写几点开始、玩了多久
      ...(typeof g.startedAt === 'number' ? { startedAt: g.startedAt } : {}), ...(typeof g.endedAt === 'number' ? { endedAt: g.endedAt } : {}),
      allLogs: list(g.allLogs).map((e) => slimLog(e, final.noHost)),
    },
  }
}

/** 胜负改了，AI 复盘选的胜方、败方 MVP 跟着对调（已经对得上的不动，再改一次也不会换回去） */
function swapMVPs(recap: NonNullable<FinalInfo['recap']>, evil: (seat: number) => boolean | undefined, won: boolean) {
  const r = recap as Obj, win = evil(seatInText(r.mvpWinPlayer)), lose = evil(seatInText(r.mvpLosePlayer))
  if (win === undefined || lose === undefined || win === won || lose !== won) return {}
  return { mvpWinPlayer: r.mvpLosePlayer, mvpWinReason: r.mvpLoseReason, mvpLosePlayer: r.mvpWinPlayer, mvpLoseReason: r.mvpWinReason }
}

/** 改胜负（判错了时用，relay/src/admin.ts）：输赢按座位的阵营重算，记录里“游戏结束”那句、AI 复盘写的胜方和 MVP 一起改 */
export function withWinner(final: FinalInfo, winner: 'good' | 'evil'): FinalInfo {
  const side = winner === 'evil' ? '邪恶' : '善良' // i18n-ignore 存下的数据值
  const said = (x: unknown) => (typeof x === 'string' ? x.replace(/(游戏结束：)(善良|邪恶)(阵营胜利)/, `$1${side}$3`) : x) // i18n-ignore 同上
  const g = obj(final.game)
  return {
    ...final, winner, results: (final.roles ?? []).map((r) => !!r.evil === (winner === 'evil')),
    ...(final.recap ? { recap: { ...final.recap, winner: side, ...swapMVPs(final.recap, (n) => final.roles?.[n - 1] && !!final.roles[n - 1].evil, winner === 'evil') } } : {}),
    game: { ...g, winner, ...(Array.isArray(g.allLogs) ? { allLogs: g.allLogs.map((e) => (String(obj(e).message ?? '').startsWith('游戏结束：') ? { ...obj(e), message: said(obj(e).message), logText: said(obj(e).logText) } : e)) } : {}) }, // i18n-ignore 同上
  }
}
