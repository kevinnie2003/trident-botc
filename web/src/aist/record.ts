// 结束后把 AI 说书的一局写成普通存档的样子（GameSaveData、FinalInfo），结算页、我的表现、时间线、AI 复盘、战绩都直接用普通对局的。
// 从开局的座位起照整局记录重放一遍，写法和说书人在魔典上带局时记下的一样（game/seats.ts 的 openingLogs、voteRecord.ts、net/host.ts 的 sentLog）
import { makeLog, type LogParams } from '../game/log'
import { isRoleName } from '../game/roleNames'
import type { TranscriptLine } from '../game/transcript'
import { makeCharacter, type Character, type GameLogEntry, type GameSaveData, type Reminder } from '../game/types'
import { t } from '../i18n/core'
import { chooseResult } from '../net/choose'
import type { FinalInfo, SeatRole } from '../net/protocol'
import { apply, expireGains } from './ops'
import { active, evilTeam, roleOf, shownAs, teamOf } from './table'
import type { Entry, Game, Reply, Seat, Side } from './types'

const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon', 'traveler']
/** 角色类型的编号，和 game/loadScript.ts 的 team2Int 一样（那边带着界面的 i18n，中转不能引用） */
const teamInt = (team: string) => { const i = TEAMS.indexOf(team); return i < 0 ? 5 : i }
const ST = 21
const HOST = '说书人' // i18n-ignore 记录的字段是数据
const SIDE_MARK: Record<Side, string> = { good: '善良', evil: '邪恶' } // i18n-ignore 同上

const picked = (r: Reply) => chooseResult({ picks: r.seats, rolePicks: r.roles, skipped: r.skipped, reply: [r.option, r.text].filter(Boolean).join(t('，')) })
/** 手机上的回答记成的那句话，和 net/host.ts 的 responseText 一样 */
const replied = (r: Reply) => (r.skipped ? t('这次不发动') : r.seats.length || r.roles.length ? t('选了 {picks}', { picks: picked(r) }) : t('发动能力：{reply}', { reply: picked(r) }))

function logsOf(g: Game): GameLogEntry[] {
  const out: GameLogEntry[] = []
  const s: Game = { ...g, seats: (g.start ?? g.seats).map((x) => ({ ...x, marks: [...x.marks], gains: [...x.gains] })), phase: 'night', diedTonight: [], diedToday: [] }
  let now = g.log[0]?.time ?? 0
  const put = (p: LogParams) => { const e = makeLog(p); e.timestamp = now; out.push(e); return e }
  const team = (role: string) => teamInt(teamOf(g.script, role))
  /** 这个座位说的话、做的事 */
  const from = (seat: number, message: string, more: Partial<LogParams> = {}) => put({ message, messager: seat + 1, type: 3, characterName: s.seats[seat].card, playerCharacters: [s.seats[seat].card], playerTeams: [team(s.seats[seat].card)], ...more })
  const host = (message: string, more: Partial<LogParams> = {}) => put({ message, messager: ST, type: 3, characterName: t('说书人'), playerCharacters: [t('说书人')], playerTeams: [5], ...more })
  const send = (seat: number, text: string, kind: 'text' | 'role' = 'text') => host(t('发给{n}号：{text}', { n: seat + 1, text }), { sentTo: seat + 1, sentKind: kind })
  const card = (seat: number) => put({ message: `获得角色：${s.seats[seat].card}`, messager: seat + 1, source: HOST, type: 0, playerCharacters: [s.seats[seat].card], playerTeams: [team(s.seats[seat].card)] }) // i18n-ignore 同上
  const tag = (seat: number, effect: string, by: string, type = 1) => put({ message: effect, messager: seat + 1, source: by, type, characterName: s.seats[seat].card, playerNumbers: [type === 14 ? seat + 1 : -1], playerCharacters: [s.seats[seat].card, by], playerTeams: [team(s.seats[seat].card), by === HOST ? 5 : team(by)] })
  /** 照记录看他是哪边：最后一次挂的阵营标记，没挂过就看角色。和实际不一样就补挂一个 */
  const marked: (Side | undefined)[] = []
  const side = (seat: number) => {
    const { side: is, role } = s.seats[seat]
    if (is === (marked[seat] ?? (evilTeam(teamOf(g.script, role)) ? 'evil' : 'good'))) return
    marked[seat] = is
    tag(seat, SIDE_MARK[is], HOST)
  }

  /** 各人自己的牌。得到了能力的哲学家、炼金术士换成那张牌、挂“是哲学家”，能力收回了再换回来 */
  const own = s.seats.map((x) => x.card)
  const swap = (seat: number) => {
    const x = s.seats[seat], before = x.card, { card: now, was } = shownAs(s.script, { ...x, card: own[seat] })
    if (now === before) return false
    x.card = now
    card(seat)
    // 挂、摘“是哲学家”，换成另一个能力的不用再挂
    if (was ? before === was : before !== own[seat]) tag(seat, `是${own[seat]}`, own[seat], was ? 1 : 14) // i18n-ignore 同上
    return true
  }

  s.seats.forEach((x, i) => {
    const fake = x.card !== x.role
    if (!swap(i)) card(i)
    if (fake) tag(i, `是${x.role}`, x.role) // i18n-ignore 同上
    side(i)
    for (const m of x.marks) tag(i, m.text, m.role || HOST)
  })
  for (const b of g.bluffs) put({ message: '', messager: 0, source: HOST, type: 13, playerCharacters: [b], playerTeams: [team(b)] })
  put({ message: '游戏开始', messager: 0, source: HOST, type: 8 }) // i18n-ignore 同上

  /** 提名了、还没投票的 */
  let open: { from: number; to: number; at: number } | null = null
  const death = (seat: number) => put({ message: '', messager: seat + 1, type: 6, characterName: s.seats[seat].card, playerNumbers: [seat + 1], playerCharacters: [s.seats[seat].card], playerTeams: [team(s.seats[seat].card)] })
  const num = (i: number) => (i < 0 ? ST : i + 1)
  const name = (i: number) => (i < 0 ? t('说书人') : s.seats[i].card)
  const kind = (i: number) => (i < 0 ? 5 : team(s.seats[i].card))

  const story: (Entry | { k: 'mail'; m: Game['mail'][number]; time: number })[] = [...g.log]
  // 私信另外存着，按时间排进来
  for (const m of g.mail) {
    if (m.failed) continue
    const time = m.time ?? 0, at = story.findIndex((e) => (e.time ?? 0) > time)
    story.splice(at < 0 ? story.length : at, 0, { k: 'mail', m, time })
  }

  story.forEach((e, i) => {
    now = e.time ?? now
    switch (e.k) {
      case 'mail': if (e.m.from === 'me') from(e.m.seat, t('{label}：{text}', { label: t('私信'), text: e.m.text })); else send(e.m.seat, e.m.text); break
      case 'phase': {
        open = null
        const day = e.at[0] === 'D'
        Object.assign(s, { phase: day ? 'day' : 'night', ...(day ? { diedToday: [] } : { diedTonight: [] }) })
        put({ message: day ? '白天' : e.at === 'N1' ? '第一夜' : '夜晚', messager: 0, source: HOST, type: day ? 10 : e.at === 'N1' ? 9 : 11 }) // i18n-ignore 同上
        if (e.at !== 'N1') { expireGains(s, day ? 'dawn' : 'dusk'); s.seats.forEach((_, k) => swap(k)) }
        break
      }
      case 'reply': from(e.seat, replied(e.reply), e.reply.seats.length && !e.reply.skipped ? { playerNumbers: e.reply.seats.map((x) => x + 1) } : {}); break
      case 'act': from(e.seat, t('公开发动 {role}：{what}', { role: e.role, what: picked(e.reply) })); break
      case 'consult': from(e.seat, t('私下发动 {role}：{what}', { role: e.role, what: picked(e.reply) })); break
      case 'nominate': open = { from: e.from, to: e.to, at: now }; break
      case 'vote': {
        const alive = s.seats.filter((x) => x.alive).length, extra = e.count - e.voters.length
        const ghosts = e.ghosts ?? e.voters.filter((x) => !s.seats[x].alive)
        for (const x of ghosts) s.seats[x].ghost = false
        put({ message: '', messager: num(e.from), type: 4, characterName: name(e.from), playerNumbers: [num(e.from), num(e.to)], playerCharacters: [name(e.from), name(e.to)], playerTeams: [kind(e.from), kind(e.to)], at: open?.at ?? now })
        const more = Array.from({ length: Math.abs(extra) }, () => (extra > 0 ? '正' : '负')) // i18n-ignore 票的标记是数据
        put({
          message: '', messager: num(e.from), type: 5, characterName: name(e.from), alive, players: s.seats.length, ghosts,
          playerNumbers: [...e.voters.map((x) => x + 1), ...more.map(() => ST)], playerCharacters: [...e.voters.map(name), ...more], playerTeams: [...e.voters.map(kind), ...more.map(() => 5)],
        })
        open = null
        break
      }
      case 'join':
        own.push(e.role)
        s.seats.push({ card: e.role, role: e.role, side: e.side, alive: true, seen: true, ghost: true, marks: [], gains: [], traveler: true })
        put({ message: '', messager: e.seat + 1, source: HOST, type: 7, playerNumbers: [e.seat + 1] })
        card(e.seat)
        // 旅行者的阵营看不出来，入场时一律挂上（战绩把头一个阵营标记当作入场时定的）
        marked[e.seat] = e.side
        tag(e.seat, SIDE_MARK[e.side], HOST)
        break
      // 平时的流放也是先记一条提名、再记一条投票，流放不用死人票
      case 'exiled': {
        const alive = s.seats.filter((x) => x.alive).length
        put({ message: '', messager: num(e.from), type: 4, characterName: name(e.from), exile: true, playerNumbers: [num(e.from), num(e.to)], playerCharacters: [name(e.from), name(e.to)], playerTeams: [kind(e.from), kind(e.to)], at: now })
        put({ message: '', messager: num(e.from), type: 5, characterName: name(e.from), alive, players: s.seats.length, ghosts: [], playerNumbers: e.voters.map((x) => x + 1), playerCharacters: e.voters.map(name), playerTeams: e.voters.map(kind) })
        if (e.ok && !e.lived) { apply(s, [{ do: 'die', seat: e.to }]); s.seats[e.to].ghost = false; death(e.to) }
        break
      }
      case 'sorry': host(e.text); break
      case 'polled': host(e.ok ? t('{n} 人同意，启用小提琴手', { n: e.yes }) : t('{n} 人同意，未启用小提琴手', { n: e.yes })); break
      case 'duel': host(t('小提琴手对决：{a} 与 {b}', { a: t('{n}号', { n: e.seats[0] + 1 }), b: t('{n}号', { n: e.seats[1] + 1 }) })); break
      case 'duelled': host(t('{a} 得 {x} 票，{b} 得 {y} 票', { a: t('{n}号', { n: e.seats[0] + 1 }), x: e.voters[0].length, b: t('{n}号', { n: e.seats[1] + 1 }), y: e.voters[1].length })); break
      case 'over': host(t('游戏结束：{winner}', { winner: e.side === 'evil' ? t('邪恶阵营胜利') : t('善良阵营胜利') }), { source: 'end' }); break
      case 'op': {
        const { op } = e
        const was = 'seat' in op && op.seat !== undefined ? s.seats[op.seat]?.alive : undefined
        const by = op.do === 'unmark' ? s.seats[op.seat]?.marks.find((m) => m.text === op.text)?.role : ''
        apply(s, [op])
        switch (op.do) {
          case 'die': if (was) death(op.seat); break
          case 'revive': if (!was) put({ message: '', messager: op.seat + 1, type: 12, characterName: s.seats[op.seat].card }); break
          case 'execute':
            if (!op.dies || !was) { host(t('{n}号 被处决，没有死亡', { n: op.seat + 1 })); break }
            death(op.seat)
            // 提名贞洁者当场被处决：没有投票，记录靠紧跟在死亡后面的贞洁者标记认出这次提名（game/deathRules.ts 的 virginAfter）
            if (open && open.from === op.seat && open.to >= 0 && isRoleName(s.seats[open.to].role, '贞洁者')) { // i18n-ignore 角色名
              const { to } = open, by = s.seats[to].role
              const before = out.findLastIndex((x) => x.type === 1 && x.messager === to + 1 && x.source === by && x.timestamp >= open!.at)
              const later = story.slice(i + 1).find((x) => x.k === 'phase' || x.k === 'nominate' || (x.k === 'op' && x.op.do === 'mark' && x.op.seat === to))
              if (before >= 0) out.push(...out.splice(before, 1))
              else if (later?.k !== 'op') tag(to, '失去能力', by) // i18n-ignore 标记是数据
              open = null
            }
            break
          case 'mark': tag(op.seat, op.mark.text, op.mark.role || HOST); break
          case 'unmark': tag(op.seat, op.text, by || HOST, 14); break
          case 'role':
            if (op.tell) { card(op.seat); send(op.seat, t('角色：{name}', { name: op.role }), 'role') } else tag(op.seat, `是${op.role}`, op.role) // i18n-ignore 标记是数据
            if (op.tell) own[op.seat] = op.role
            else swap(op.seat)
            side(op.seat)
            break
          case 'side': side(op.seat); break
          // 开局就有的已经换好了牌，不再记一次
          case 'gain': if (s.seats[op.seat].card !== op.role && !swap(op.seat)) host(t('{n}号 得到 {role} 的能力', { n: op.seat + 1, role: op.role })); break
          case 'lose': if (!swap(op.seat)) host(t('{n}号 失去 {role} 的能力', { n: op.seat + 1, role: op.role })); break
          case 'ability': host(t('{n}号 的能力变成：{text}', { n: op.seat + 1, text: op.text })); break
          case 'tell': send(op.seat, op.text); break
          case 'say': host(op.text); break
        }
      }
    }
  })
  return out
}

/** 结束时身上的标记：和牌不一样的真实身份、和角色不一样的阵营，再加上还算数的标记 */
function statesOf(g: Game, x: Seat): Reminder[] {
  const make = (from: string, effect: string, team = 5): Reminder => ({ from, effect, team, isGlobal: false, playerId: -1, isReversed: false })
  const natural: Side = evilTeam(teamOf(g.script, x.role)) ? 'evil' : 'good'
  const { was } = shownAs(g.script, x)
  return [
    ...(x.card !== x.role ? [make(x.role, `是${x.role}`, teamInt(teamOf(g.script, x.role)))] : []), // i18n-ignore 标记是数据
    ...(was ? [make(was, `是${was}`, teamInt(teamOf(g.script, was)))] : []), // i18n-ignore 标记是数据
    ...(x.traveler || x.side !== natural ? [make(HOST, SIDE_MARK[x.side])] : []),
    ...x.marks.filter((m) => active(g, m)).map((m) => make(m.role || HOST, m.text, m.role ? teamInt(teamOf(g.script, m.role)) : 5)),
  ]
}

/** talk 是录下来的公聊（试玩局是打字说的），AI 复盘要看 */
export function saveOf(g: Game, id: string, talk: readonly TranscriptLine[] = []): GameSaveData {
  const cards = (name: string): Character => roleOf(g.script, name) ?? makeCharacter({ id: name, name })
  const all = [...g.script.characters, ...(g.script.banned ?? [])]
  return {
    playName: g.script.name, playAuthor: '', gameState: 2, characters: all, playableCharacters: all, travelers: [...(g.script.travelers ?? [])], fabled: [],
    playersAssignedCharacters: g.seats.map((x) => cards(shownAs(g.script, x).card)), playersIsAlive: g.seats.map((x) => x.alive), playersHasDeathVote: g.seats.map((x) => x.ghost),
    aliveCount: g.seats.filter((x) => x.alive).length, notPresentedGoodCharacters: g.bluffs.map(cards),
    jinxList: g.script.rules.map((r) => ({ name: r.name, description: r.text, type: 0, imageURL: '' })), infoOrder: g.script.infoOrder,
    allReminders: [], playersStates: g.seats.map((x) => statesOf(g, x)), currentSelectedPlayerID: -1, selectNewCharacter: false, currentSelectedPlayerIDForReminder: -1,
    selectNewReminder: false, selectedReminderIndex: -1, allLogs: logsOf(g), firstNightOrder: g.n === 1, currentlyAwakePlayerIndex: -1, selectedFabledCharacters: [], globalStates: [],
    gameID: id, winner: g.over?.side ?? '', startedAt: g.log[0]?.time, endedAt: g.log.findLast((e) => e.k === 'over')?.time,
    ...(talk.length ? { transcript: [...talk] } : {}),
    ...(g.groups.some((x) => x.messages.some((m) => m.from >= 0)) ? { groupChats: g.groups.map(({ by: _by, since: _since, ...x }) => x) } : {}),
  }
}

/** 结算页要的一份。没结束是 null */
export const finalOf = (g: Game, id: string, names: readonly string[], talk: readonly TranscriptLine[] = []): FinalInfo | null => (g.over ? tableOf(g, id, names, talk) : null)
/** 整桌现在的样子，没结束也能要（站长后台看进行中的局），那时 winner 是空的 */
export function tableOf(g: Game, id: string, names: readonly string[], talk: readonly TranscriptLine[] = []): FinalInfo {
  const roles: SeatRole[] = g.seats.map((x) => { const c = roleOf(g.script, x.role); return { name: x.role, evil: x.side === 'evil', team: c?.team, icon: c?.imageURL } })
  return { winner: g.over?.side ?? ('' as FinalInfo['winner']), results: g.seats.map((_, i) => !!g.over?.seats.includes(i)), roles, recap: null, names: [...names], game: saveOf(g, id, talk) }
}
