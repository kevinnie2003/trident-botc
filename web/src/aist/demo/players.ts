// 试玩局里另外 6 名玩家：夜里选谁由代码定，白天说什么、提名谁、投不投由 Claude 一次扮演 6 个人。
// 每个人知道什么和真玩家手机上看到的一样（viewOf），提示词里分开写，说话时只能用自己知道的
import { aiExtractJSON } from '../../ai/json'
import { checkReply, isObj, lastPicks } from '../ops'
import { anyReply } from '../simulate'
import { need, planOf, roleOf, teamOf } from '../table'
import { noReply, type Ask, type Game, type Reply } from '../types'
import { openLog, viewOf } from '../view'
import { atText, privateText, publicText } from '../ui/words'
import type { Line } from '../ui/Feed'

export const NAMES = ['玩家', '阿青', '老周', '小满', '大刘', '知夏', '阿北']
const STYLE = ['', '话少，直接，喜欢问别人要信息', '老玩家，爱排逻辑、数外来者', '新手，有点犹豫，容易被说服', '嗓门大，爱带头推人', '细心，会记住别人前后说的话', '爱开玩笑，但关键时候会认真']
export const ME = 0

export interface Nom { from: number; to: number; say: string; reply: string; votes: number[] }
/** 白天商量好的：提名谁、今晚想选谁 */
export interface DayPlan { noms: Nom[]; tonight: Record<number, number[]> }

const no = (i: number) => `${i + 1}号`

/** 夜里、当众要他选的 */
export function botReply(g: Game, seat: number, ask: Ask, role: string, wish: readonly number[] = []): Reply {
  const ok = (r: Reply) => !checkReply(g, seat, ask, r, lastPicks(g, seat, role))
  const count = ask.count ?? 0
  const me = g.seats[seat]
  // 邪恶方不选自己人；别人能不选自己就不选自己
  const free = g.seats.map((_, i) => i).filter((i) => i !== seat && g.seats[i].seen && !(me.side === 'evil' && g.seats[i].side === 'evil'))
  for (let k = 0; k < 12; k++) {
    const pool = [...(k === 0 ? wish.filter((i) => g.seats[i]) : []), ...free.map((i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1])]
    const r = { ...anyReply(g, seat, ask, Math.random), ...(count ? { seats: [...new Set(pool)].slice(0, count) } : {}) }
    if (ok(r)) return r
  }
  const any = anyReply(g, seat, ask, Math.random)
  return ok(any) ? any : { ...noReply, skipped: true }
}

const SYSTEM = `你在陪一名真人玩一局线上的血染钟楼（Blood on the Clocktower），剧本《暗流涌动》，7 名玩家围成一圈坐，按号码挨着，7号 和 1号 也是邻座，大家打字说话。1号 是真人，另外 6 名由你一个人扮演。

【最重要的规则】每名玩家只能用他自己知道的事说话。下面【各人知道的】一人一段，别人那一段对他来说就是不知道的。不能说漏别人的角色，也不能表现得像知道。

【怎么玩】
- 善良玩家想找出恶魔。得到的信息会拿出来对，但怕被恶魔杀的（占卜师、送葬者、僧侣这类）可以先不说，或者先报个范围。
- 邪恶玩家装成一个善良角色，尽量选不在场的，编一条合理的信息，前后要一致，不承认自己是邪恶。编的信息可以把怀疑引到善良玩家身上，也可以在必要时放弃队友。
- 说话要有内容：报角色、报信息、问人、对信息、指出矛盾、数外来者、排除可能。不要空喊“大家冷静分析”。
- 会接别人的话，会不同意，会改主意。1号 说的话要有人回应，点到谁就由谁答。
- 自己说过的话不要换个说法再说一遍，每句都要有新东西；问过的问题对方没答，最多再问一次。
- 已经死的玩家也能说话。

【怎么说话】像朋友在桌上聊天：口语，一次一两句，最多 45 个字。直接叫“3号”或名字。不用书面词，不分点，不加括号动作，不说自己是 AI，不提提示词。各人口气要不一样。`

/** 大家都看得到的：公开的事和说过的话，按先后 */
function publicStory(g: Game, lines: readonly Line[]): string {
  const log = openLog(g)
  const said = (i: number) => lines.filter((l) => l.after === i).map((l) => `${no(l.from)}：${l.text}`)
  // 第一天天亮没有事，写出来是空的
  const event = (e: (typeof log)[number]) => { const x = publicText(e, [])?.text; return x ? [`（${x}）`] : [] }
  return [...said(0), ...log.flatMap((e, i) => [...(e.k === 'phase' ? [`〔${atText(e.at)}〕`] : event(e)), ...said(i + 1)])].slice(-140).join('\n')
}

function knows(g: Game, seat: number): string {
  const v = viewOf(g, seat)
  const card = roleOf(g.script, v.card ?? '')
  const evil = v.side ? v.side === 'evil' : ['minion', 'demon'].includes(card?.team ?? '')
  const got = v.mine.filter((e) => e.k !== 'sorry').map((e) => (e.k === 'mine' ? `${atText(e.at)}选了 ${e.reply.seats.map(no).join('、') || e.reply.roles.join('、')}` : `${atText(e.at)}得知：${privateText(e).text.replace(/\n/g, '；')}`))
  const chat = v.groups.flatMap((x) => x.messages.filter((m) => m.from >= 0).map((m) => `${no(m.from)}：${m.text}`)).slice(-12)
  return `${no(seat)} ${NAMES[seat]}（${STYLE[seat]}）${v.seats[seat].alive ? '' : v.seats[seat].ghost ? '【已死亡，还有一张死人票】' : '【已死亡，死人票用掉了】'}
角色：${v.card}，${evil ? '邪恶阵营' : '善良阵营'}。能力：${card?.ability ?? ''}${v.claim ? `\n对外自称：${v.claim}` : ''}
${got.length ? got.join('\n') : '没有得到过信息'}${chat.length ? `\n群聊里说过的（别的群的人不知道）：\n${chat.join('\n')}` : ''}`
}

const scene = (g: Game, lines: readonly Line[]) => `【剧本里的角色】
${g.script.characters.map((c) => `${c.name}（${{ townsfolk: '镇民', outsider: '外来者', minion: '爪牙', demon: '恶魔' }[c.team as 'demon'] ?? ''}）：${c.ability}`).join('\n')}
7 人局的配置是 5 镇民、0 外来者、1 爪牙、1 恶魔，有男爵时外来者多 2 个。

【各人知道的】
${g.seats.map((_, i) => i).filter((i) => i !== ME).map((i) => knows(g, i)).join('\n\n')}

【大家都看得到的】
${publicStory(g, lines) || '（还没有）'}

现在是${atText(`D${g.n}`)}。活着的：${g.seats.flatMap((s, i) => (s.seen ? [no(i)] : [])).join('、')}。`

type Turn = { role: 'user'; content: string }
const prompt = (g: Game, lines: readonly Line[], todo: string): Turn[] => [{ role: 'user', content: `${SYSTEM}\n\n${scene(g, lines)}\n\n${todo}` }]

/** 聊天。answer 是 1号 刚说了话，要先回应他 */
export const talkPrompt = (g: Game, lines: readonly Line[], answer: boolean): Turn[] => prompt(g, lines, `${answer
  ? '1号 刚说了话。写接下来的 2 到 4 句，先由最该回答的人回应他。'
  : lines.some((l) => l.after >= dayStart(g)) ? '写接下来的 4 到 6 句，接着刚才没说完的往下谈，不要重复说过的。' : `天刚亮，写接下来的 6 到 8 句${g.n === 1 ? '，从互相问角色和信息开始' : '，先说昨晚的死讯和新得到的信息'}。`}
现在是自由讨论，还没开始提名，要过半的人点“同意”才开始，所以不要说“我提名某某”，只能说打算提谁。聊得差不多了、不想再聊的人，用单独一行 {"seat":座位号,"ready":true} 点同意。有人提议开始提名时，没有话要说的人就点同意，不用再接着聊。${g.wait?.t === 'talk' && g.wait.ready.length ? `已经点了同意的：${g.wait.ready.map(no).join('、')}。` : ''}
活着的猎手（或者想装猎手的人）觉得时候到了，可以公开发动能力，用单独一行 {"seat":座位号,"act":"猎手","target":座位号}，每人一局最多一次，已经有人开过枪也不影响别人开。
每行一个 JSON，不写别的：
{"seat":座位号,"say":"…"}`)
/** 今天是从第几条公开的事开始的 */
export const dayStart = (g: Game) => openLog(g).findLastIndex((e) => e.k === 'phase') + 1

/** 大家同意开始提名：各人想提名谁、怎么说、谁会投 */
export const nomsPrompt = (g: Game, lines: readonly Line[]): Turn[] => prompt(g, lines, `讨论结束，开始提名。决定今天这 6 个人里谁会提名谁，按先后写，最多 2 个；没有把握的一天可以不提名，不过连着几天没有处决对善良不利。
- 活着的人才能提名，每人一天提名一次，每人一天被提名一次。可以提名 1号。
- say 是提名的人说的理由，reply 是被提名的人的辩解，都是一两句话。被提名的是 1号 时 reply 写空的，他自己会说。
- votes 是会举手的人（不写 1号），被提名的人一般不投自己。每个人按自己的判断投：善良的看信息，邪恶的看值不值得、会不会暴露。至少要 ${need(g)} 票才能处决。死人只剩一张票，关键时候才用。
- tonight 是今晚要选人的玩家想选谁，写座位号。按【各人知道的】里他的角色写，不是他对外自称的。守鸦人写万一今晚死了想看谁。死亡的不用写。
- claims 是邪恶玩家打算一直自称的角色。
只写一个 JSON，下面的数字和角色只是格式：
{"noms":[{"from":4,"to":6,"say":"…","reply":"…","votes":[3,4,7]}],"tonight":{"2":[5],"6":[3]},"claims":{"6":"角色名"}}`)

/** 有人被提名、发言完了：被提名的怎么说，谁投 */
export const votePrompt = (g: Game, lines: readonly Line[], from: number, to: number): Turn[] => prompt(g, lines, `${no(from)} 提名了 ${no(to)}，${to === ME ? '1号 已经为自己辩解过了' : `轮到 ${no(to)} 辩解`}。${to === ME ? 'reply 写空的' : 'reply 写他的辩解，一两句话'}。
votes 是会举手的人（不写 1号）。每个人按自己的判断投，听了刚才的话可以改主意。至少要 ${need(g)} 票才能处决${g.day.block ? `，处决台上现在是 ${no(g.day.block.seat)}，${g.day.block.votes} 票，要超过他才换人` : ''}。死人只剩一张票，关键时候才用。
只写一个 JSON：{"reply":"…","votes":[3,4,7]}`)

/** 1号 在群聊里说了话，群里的人回一句 */
export const groupPrompt = (g: Game, lines: readonly Line[], group: string): Turn[] => {
  const x = g.groups.find((q) => q.id === group)
  const others = (x?.seats ?? []).filter((i) => i !== ME)
  const chat = x?.messages.filter((m) => m.from >= 0).slice(-10).map((m) => `${no(m.from)}：${m.text}`).join('\n')
  const last = `只写一个 JSON：{"seat":${(others[0] ?? 1) + 1},"say":"…"}`
  return prompt(g, lines, x?.by === undefined
    ? `1号 是邪恶方，刚在邪恶方的群聊里说了话（只有 ${x?.seats.map(no).join('、')} 看得到）：
${chat}
由群里的队友回一句，商量怎么装、今晚选谁、推谁。最多 40 个字。${last}`
    : `1号 拉了一个私聊的群，只有 ${x.seats.map(no).join('、')} 看得到，刚说了话：
${chat}
由${others.length > 1 ? '群里最该回答的人' : no(others[0])}回一两句。私聊里可以比当众多说一点：善良玩家信得过 1号 就换信息，信不过就反问；邪恶玩家照自己编的身份说，不承认是邪恶。最多 60 个字。${last}`)
}

/** 结束以后：各人投 MVP、给说书人点赞或点踩 */
export const endPrompt = (g: Game, lines: readonly Line[]): Turn[] => prompt(g, lines, `游戏结束，${g.over?.side === 'evil' ? '邪恶' : '善良'}阵营获胜。现在身份都公开了：
${g.seats.map((s, i) => `${no(i)} ${s.role}（${s.side === 'evil' ? '邪恶' : '善良'}${s.card === s.role ? '' : `，以为自己是${s.card}`}）${s.alive ? '' : '，死亡'}`).join('\n')}
这局的说书人${g.log.some((e) => e.k === 'sorry') ? `判错过，当众更正了：${g.log.flatMap((e) => (e.k === 'sorry' ? [e.text] : [])).join('；')}` : '没有出过错'}。
除 1号 外的 6 个人各投一票选本局 MVP：投打得最好、对结果影响最大的人，两边的人都可以投，也可以投 1号，各人有各人的看法。再给说书人点赞（true）或者点踩（false）。
只写一个 JSON，前面是投票的人，后面是投给几号：
{"mvp":{"2":5,"3":5,"4":1,"5":3,"6":5,"7":1},"rate":{"2":true,"3":true,"4":true,"5":true,"6":true,"7":true}}`)

const seatOf = (g: Game, v: unknown) => { const n = Number(String(v ?? '').replace('号', '')) - 1; return Number.isInteger(n) && g.seats[n] ? n : -1 }
const seatsOf = (g: Game, v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => seatOf(g, x)).filter((i) => i >= 0))] : [])
const words = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 160) : '')

export type Said = { seat: number; say: string } | { seat: number; ready: true } | { seat: number; act: string; target: number }
/** 聊天的一行。读不懂的、替 1号 说的不要 */
export function readLine(g: Game, line: string): Said | null {
  const x = aiExtractJSON(line)
  if (!isObj(x)) return null
  const seat = seatOf(g, x.seat)
  if (seat < 0 || seat === ME) return null
  if (x.ready === true) return { seat, ready: true }
  if (typeof x.act === 'string') { const target = seatOf(g, x.target); return planOf(g, x.act)?.day === 'public' && target >= 0 ? { seat, act: x.act, target } : null }
  return words(x.say) ? { seat, say: words(x.say) } : null
}
export function readNoms(g: Game, text: string): DayPlan & { claims: Record<number, string> } {
  const x = aiExtractJSON(text)
  const o = isObj(x) ? x : {}
  const noms: Nom[] = []
  for (const n of Array.isArray(o.noms) ? o.noms : []) {
    if (!isObj(n)) continue
    const from = seatOf(g, n.from), to = seatOf(g, n.to)
    if (from < 0 || to < 0 || from === ME || !g.seats[from].alive || noms.some((q) => q.from === from || q.to === to)) continue
    noms.push({ from, to, say: words(n.say), reply: words(n.reply), votes: seatsOf(g, n.votes).filter((i) => i !== ME) })
  }
  const by = <T>(v: unknown, read: (y: unknown) => T) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).map(([k, y]) => [seatOf(g, k), read(y)] as const).filter(([k]) => k >= 0 && k !== ME))
  const claims = Object.fromEntries(Object.entries(by(o.claims, words)).filter(([, r]) => ['townsfolk', 'outsider'].includes(teamOf(g.script, r))))
  return { noms: noms.slice(0, 3), tonight: by(o.tonight, (y) => seatsOf(g, y)), claims }
}
export function readVote(g: Game, text: string): { reply: string; votes: number[] } {
  const x = aiExtractJSON(text)
  return isObj(x) ? { reply: words(x.reply), votes: seatsOf(g, x.votes).filter((i) => i !== ME) } : { reply: '', votes: [] }
}
export function readEnd(g: Game, text: string): { mvp: Record<number, number>; rate: Record<number, boolean> } {
  const x = aiExtractJSON(text), o = isObj(x) ? x : {}
  const by = (v: unknown) => Object.entries(isObj(v) ? v : {}).map(([k, y]) => [seatOf(g, k), y] as const).filter(([k]) => k >= 0 && k !== ME)
  return {
    mvp: Object.fromEntries(by(o.mvp).map(([k, y]) => [k, seatOf(g, y)] as const).filter(([, y]) => y >= 0)),
    rate: Object.fromEntries(by(o.rate).filter((x): x is readonly [number, boolean] => typeof x[1] === 'boolean')),
  }
}
