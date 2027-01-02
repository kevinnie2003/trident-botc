// AI 说书的提示词，和把桌上的情况写成文字给 AI 看。system 整局不变（能让 Claude 记住，便宜也快），会变的都放在 user 里
import { ballotOf } from './ballot'
import { choiceText } from '../net/ballot'
import { dutyHint } from '../net/duty'
import type { Character } from '../game/types'
import { postDrawCraft, setupRules, storytellerCraft } from '../ai/craft'
import { tipsText } from '../ai/knowledge'
import { openOffer, type Deed } from './deeds'
import type { Refused } from './engine'
import { abilityNow, consults, lastPicks, onceADay, planNote, tellsPick } from './ops'
import { lifeText, slots } from './night'
import { active, atheist, canAct, clock, counts, deceived, doingAt, doomed, impairs, isDemon, isInfoRow, lateFirst, living, noEvil, offstage, planOf, swapsRoles, rightsOf, roleOf, rowKey, secretVote, storytellerExecuted, teamOf, watching } from './table'
import type { Ask, Entry, Event, Game, NightDo, Op, Reply, RolePlan, Script, Wake } from './types'

const TEAM: Record<string, string> = { townsfolk: '镇民', outsider: '外来者', minion: '爪牙', demon: '恶魔', traveler: '旅行者', fabled: '传奇角色' }
const no = (i: number) => (i < 0 ? '说书人' : `${i + 1}号`)
const nos = (l: readonly number[]) => l.map(no).join('、') || '没有'
const sideCN = (s: string) => (s === 'good' ? '善良' : '邪恶')
export const phaseCN = (at: string) => (at === 'end' ? '结束' : at === 'setup' ? '开局' : at[0] === 'N' ? (at === 'N1' ? '首夜' : `第 ${at.slice(1)} 夜`) : `第 ${at.slice(1)} 天白天`)

const usable = (s: Script) => s.characters.filter((c) => ['townsfolk', 'outsider', 'minion', 'demon'].includes(c.team))
function roleLines(s: Script, more?: (c: Character) => string): string {
  return ['townsfolk', 'outsider', 'minion', 'demon'].map((team) => {
    const list = usable(s).filter((c) => c.team === team)
    return list.length ? `【${TEAM[team]}】\n${list.map((c) => `- ${c.name}：${c.ability}${more?.(c) ?? ''}`).join('\n')}` : ''
  }).filter(Boolean).join('\n')
}
const rulesText = (s: Script) => (s.rules.length ? `\n\n【相克和特殊规则】\n${s.rules.map((r) => `- ${r.name}${r.fabled ? '（传奇）' : ''}：${r.text}`).join('\n')}` : '')
const tips = (s: Script) => { const t = tipsText(usable(s)); return t ? `\n\n【部分角色的带法】按官方版本写的，剧本改过能力的，以剧本的文字为准。\n${t}` : '' }

const JSON_ONLY = '只输出一个 JSON 对象，不要别的文字。字符串里需要引号时用中文引号“”，不要用英文双引号。'

/** 要玩家回答的写法，读剧本和判定共用 */
const ASK_FORMAT = `要玩家回答时，用一个对象写清楚让他选什么：
{"seats": 选几名玩家, "roles": 选几个角色, "teams": ["townsfolk","outsider","minion","demon"] 里能选的类型（不写就是都能选）, "may": true 表示可以不选, "fewer": true 表示可以少选（“至多两名”“任意名”，任意名 seats 写 20，任意个角色 roles 写 20）, "notSelf": true 不能选自己, "only": "alive" 或 "dead" 只能选活着的或死了的, "notLast": true 不能和上一晚选的一样, "text": true 让他写一段话, "options": ["选项一","选项二"] 几个里挑一个, "line": "给他看的话"}
用不到的键不写。能力写“你要选择”的不写 may，写“你可以选择”的写 may。选人和选角色能说清楚的就不要让他写字；规则复杂、点选说不清的才写 "text": true。line 写一句话，说清楚选什么、选了会怎样，例如“选择一名玩家，得知他的阵营”。`

// MARK: 开局前读剧本

/** 处理方式每一项怎么写，读剧本和给旅行者角色时共用 */
const PLAN_FIELDS = `- first、other：首夜、其他夜晚轮到他时怎么办。"no" 是不叫他；"judge" 是不用先问他，直接由你判定（只得知信息的；要看条件才行动的，例如“如果有外来者在白天死亡，你会在当晚被唤醒”；要先看当晚的内容才能选的，例如女武神看死亡名单，轮到时你再把内容写进问题里问他）；要先问他选什么的，写成下面那个对象。能力写“每个夜晚*”的首夜不行动。以为自己是别的角色的（酒鬼、玩偶），手里那张牌程序会照常叫，这里写他真实的能力要不要另外判定。
- dead：他死了以后夜里还叫不叫。"no" 不叫，"tonight" 活着时照常叫，死的当晚也叫，"only" 只有他自己死了的那天夜里才叫、活着时从不叫（守鸦人、“如果你在白天死亡，当晚……”），"always" 一直叫（“即使你已死亡”）。
- day：白天能不能用。"public" 公开发动（猎手、造谣者、爪牙公开猜落难少女、哥布林被提名后公开声称），"private" 私下来找说书人（博学者、艺术家、失忆者猜能力），"no" 不能。任何玩家都能来发动，包括假装是这个角色的人。爪牙都能用的能力写在有这条能力的角色上。
- dayAsk：day 不是 "no" 的才写，发动时要他填什么，用下面那个对象。猎手 {"seats": 1}，造谣者、艺术家 {"text": true}，要猜玩家和角色的两个都写。来了就行、什么都不用填的（博学者、哥布林）写 null。
- on：除了自己行动的时候，还有哪些时候要想到他。只写真的有关的，写多了每次都要多判一遍：
  "info" 会改变首夜爪牙和恶魔互相认识的内容（罂粟种植者、魔术师、“所有爪牙都知道……在场”、“你不知道你的队友”）
  "nominate" 有人提名的那一刻会发生事情（贞洁者、女巫、魔像）
  "vote" 会改变票数或者怎么投票
  "execute" 有人将要被处决时会改变结果，或者被处决、白天死亡会引出别的事（圣徒、和平主义者、弄臣、大小姐、月之子）
  "dusk" 白天结束时要看今天有没有处决、发生过什么，并且马上有结果（涡流、镇长）
  "dawn" 天亮公布死讯前后有事情（黎明才死、得知自己死亡时公开选人）
  "win" 会改变谁获胜、怎么获胜（异端分子、戏子、骷髅王、恶堕）`

export const planSystem = `你是血染钟楼（Blood on the Clocktower）的说书人。等一下这局没有人类说书人，由你来带，玩家用手机操作。开局前你先把剧本读一遍，给每个角色定好处理方式。这份结果所有玩家都能看，整局都照它来，所以要照能力原文，不要按记忆里的官方版本。

每个角色写这些：
${PLAN_FIELDS}
- cannot：这一局你听不到玩家说话，也看不到现场，只有手机。能力必须靠这些才能判的写 true：疯狂地证明，说出秘密短语或关键词，公开宣读，对别人的提问有没有回答，表演、鼓掌、游戏比赛，换座位，把房间分成区域。大家用手指指人的（炸弹人）能用手机投票，不算。带这种角色的剧本不能开局，所以只在真的办不到时写。公开猜测、公开发动能力、猜拳、写一段话问说书人，这些在手机上能做，不算。
- note：一两句话说清楚你会怎么判，说书人能决定的地方你打算怎么决定。写给所有玩家看，不要抄一遍能力；拿着这个角色的玩家一律写“他”，不写“你”。没有要说的写空字符串。能力原文没写不能是谁的，不要自己加“不会选恶魔”“只选善良玩家”这类限制：大家都看得到，能反复用的能力问几次就把邪恶玩家排除出来了。
- unclear：能力文字有两种以上读法的写 true，note 里写你按哪一种算。

${ASK_FORMAT}

有的角色后面带【参考】：别人逐条读能力原文写的处理，问谁、问完给什么答案、还要告诉谁都写了。它和能力原文对得上就照它做，note 里写上问完以后要做的事（给答案、告诉被选的人、由你决定的结果）；对不上以能力原文为准。

${JSON_ONLY}要你写的角色每个都要写，不要写别的角色，角色名和剧本完全一样：
{"roles": [
  {"role": "占卜师", "first": {"seats": 2, "line": "选择两名玩家，得知其中有没有恶魔"}, "other": {"seats": 2, "line": "选择两名玩家，得知其中有没有恶魔"}, "dead": "no", "day": "no", "on": [], "note": "开局会定一名善良玩家，一直被当作恶魔。", "unclear": false, "cannot": false},
  {"role": "猎手", "first": "no", "other": "no", "dead": "no", "day": "public", "dayAsk": {"seats": 1, "line": "选择一名玩家，如果他是恶魔，他死亡"}, "on": [], "note": "", "unclear": false, "cannot": false}
], "rules_cannot": [], "rules_day": []}
rules_cannot 写【相克和特殊规则】里同样办不到、而且每局都会用到的那几条的名字，没有就空着。小提琴手由程序处理，不算办不到；说书人可以选择不用的传奇、奇遇角色（天使、佛教徒这类）也不算，配板时会定为不在场。
rules_day 写【相克和特殊规则】里要玩家在白天自己来用的，没有就空着。每条写 role（规则的名字）、day、dayAsk、note，写法和角色一样，例如公爵夫人：{"role": "公爵夫人", "day": "private", "dayAsk": {"seats": 2, "line": "选择一起拜访的另外两名玩家"}, "note": ""}。`

const hints = (s: Script, roles: readonly string[]): string => {
  const list = s.characters.filter((c) => roles.includes(c.name)).map((c) => [c.name, dutyHint(c)]).filter(([, x]) => x)
  return list.length ? `【参考】\n${list.map(([n, x]) => `- ${n}：${x}`).join('\n')}\n\n` : ''
}
/** 几个角色一组分开读：roles 是这一组，rules 是这一组要不要管特殊规则 */
export const planUser = (s: Script, roles: readonly string[], rules: boolean): string => `剧本：${s.name}

${roleLines(s, (c) => `（首夜顺序 ${c.firstNightOrder || '无'}，其他夜晚 ${c.otherNightOrder || '无'}${c.firstNightReminder || c.otherNightReminder ? `；提示：${[c.firstNightReminder && `首夜 ${c.firstNightReminder}`, c.otherNightReminder && `其他夜晚 ${c.otherNightReminder}`].filter(Boolean).join(' / ')}` : ''}）`)}${rulesText(s)}

${hints(s, roles)}这次只写这 ${roles.length} 个角色的处理方式：${roles.join('、')}。其他角色另外写，但判断时要考虑到它们。${rules ? '' : 'rules_cannot、rules_day 这次空着。'}`

// MARK: 配板、开局

export const bagSystem = `${setupRules}

这一局没有人类说书人，由你配板、程序随机发牌，玩家看不到这一步。开局没有旅行者，中途有人加入才有。
在场、但没有人拿着的角色（小怪宝这类由爪牙照看的恶魔）写进 extras，不放进 bag。
${JSON_ONLY}
{"bag": ["角色名"], "extras": [], "why": "两三句话说明为什么这样配，结束后给玩家看"}`

/** starters 是程序随机抽的几个角色：AI 记不得上一局，不给起点就每局都配成差不多的一套 */
export const bagUser = (s: Script, players: number, plans: readonly RolePlan[], starters: readonly string[]): string => {
  const [a, b, c, d] = counts(players)
  const unclear = plans.filter((p) => p.unclear && p.note).map((p) => `- ${p.role}：${p.note}`).join('\n')
  return `剧本：${s.name}

${roleLines(s)}${rulesText(s)}${unclear ? `\n\n【已经定好的读法】\n${unclear}` : ''}

${players} 名玩家，标准配置是镇民 ${a}、外来者 ${b}、爪牙 ${c}、恶魔 ${d}。bag 要正好 ${players} 张。${s.characters.filter((x) => noEvil(x.ability)).map((x) => `\n放了${x.name}就没有邪恶角色：爪牙和恶魔一张都不放，外来者放几个由你定，其余都是镇民。要让大家看起来像一局有恶魔的普通对局。`).join('')}

【这一局从这几个角色配起】${starters.map((x) => `${x}（${TEAM[teamOf(s, x)] ?? ''}）`).join('、')}
它们是随机抽的，每局不一样，免得玩家猜得到配板。围绕它们把剩下的配齐，剩下的也不要总挑最稳妥的。只有违反配置规则、或者在这个人数下明显不平衡时才换掉其中的，并在 why 里写明换了谁、为什么。${fabledAsk(s)}`
}
/** 剧本带了传奇、奇遇角色的：默认都在场，只有 AI 做不到的不在场（2026-12-30 用户定的） */
const fabledAsk = (s: Script): string => {
  const list = s.rules.filter((r) => r.fabled)
  return list.length ? `

【传奇、奇遇角色】剧本带了${list.map((r) => r.name).join('、')}。写进剧本的默认都在场，在 JSON 里多写一项 fabled，程序会在玩家看到自己的角色之前当众公布：
"fabled": [{"name": "${list[0].name}", "on": true, "say": ""}]
- 一律写 "on": true（哨兵、圣洁之魂、公爵夫人、灯神、剧本自己写的规则都是）。只有一种例外：要听玩家说话、看现场、认识玩家才能执行的（天使、佛教徒这类），你做不到，写 "on": false, "cannot": true。
- 在场的规则生效，配板要照它来。不在场的整局当作没有，不能用它的效果。
- 哨兵在场，外来者增加一个、减少一个、不变都可以，由你按这一局定，不要每局都一样。
- say 只写能力要求当众说出来的内容（例如探戈指定的角色），没有就空着。不要写它改了什么、为什么放：哨兵在场，不能说外来者有没有增减。
- 只是署名或者说明、没有规则的，写 "skip": true，不公布。` : ''
}

export const dealSystem = `你是血染钟楼（Blood on the Clocktower）的说书人，这一局没有人类说书人，由你来带。牌已经随机发到座位上，玩家还没有看到。现在把首夜开始前必须定下来的事定好。

${postDrawCraft}

【这次交回的内容】
- swaps：要换座位才合规则的（玩偶、提线木偶要和恶魔邻座，两边却没有合适的牌），写两个座位号，把他们的牌对调。能不换就不换。
- hidden：拿着别的牌、自己不知道的人。role 是他真实的角色，手里的牌不变。wake 写夜里按哪个叫："card" 照手里的牌叫（酒鬼、提线木偶这类自己没有夜晚行动的），"role" 只照真实角色叫（疯子，由他自己的能力安排），"both" 两个都叫（以为自己是占卜师、另外自己的能力夜里也要判定的）。
- marks：上面说的标记。mark 是标记上写的字，seat 是挂在谁身上，by 是谁的能力（座位号）。kind 写 "impair" 醉酒或中毒，"note" 其他。keep 写 true 表示放的人死了、醉了也还算。until 一般写 "end"。
- sides：阵营和角色类型不一致的人（被赏金猎人变成邪恶的镇民），没有就空着。
- gains：开局就另外有一个角色能力的人（炼金术士拥有的爪牙能力，科学怪人让恶魔得到的能力），写座位号和角色名，夜里也照那个角色叫他。程序会告诉他本人；能力写明他不知道的，加 "tell": false。没有就空着。
- abilities：能力要由你另外写的人（失忆者），写座位号和能力文字，他自己不知道。能力要写得具体，照着就能判，强弱和一个普通镇民差不多。没有就空着。
- bluffs：给恶魔的三个不在场的善良角色。没有恶魔、由召唤师得知的，也写。
- why：两三句话说明这样定的原因，结束后给玩家看。

${JSON_ONLY}
{"swaps": [[3, 5]], "hidden": [{"seat": 3, "role": "酒鬼", "wake": "card"}], "marks": [{"seat": 6, "mark": "干扰项", "by": 2, "kind": "note", "until": "end", "keep": false}], "sides": [{"seat": 4, "side": "evil"}], "gains": [], "abilities": [], "bluffs": ["角色名", "角色名", "角色名"], "why": ""}`

export const dealUser = (s: Script, cards: readonly string[], extras: readonly string[], why: string, bluffs: readonly string[]): string => `剧本：${s.name}

${roleLines(s)}${rulesText(s)}${tips(s)}

【座位】环形，${cards.length} 号和 1 号相邻。
${cards.map((c, i) => `${i + 1}号：${c}（${TEAM[teamOf(s, c)] ?? ''}）`).join('\n')}${extras.length ? `\n在场但没有人拿着：${extras.join('、')}` : ''}${why ? `\n\n【配板时的想法】${why}` : ''}${bluffs.length > 2 ? `\n\n【恶魔伪装】先从这几个随机抽的里挑：${bluffs.join('、')}。凑不出合适的三个时，才换成别的不在场的善良角色。` : ''}`

// MARK: 判定

/** 剧本里有无神论者时，判定的 system 多这一段 */
const atheistCraft = (s: Script) => s.characters.filter((c) => noEvil(c.ability)).map((c) => `
【${c.name}在场时】没有恶魔和爪牙，由你装出一局有恶魔的普通对局。好人处决了说书人才获胜，只剩两个人活着还没有做到就输。
- 首夜先想好装成剧本里的哪个恶魔、哪几个爪牙，写在 why 里，整局照着演，不要中途改。
- 以后每晚照那个恶魔的能力办事：该死人就写 die，要让人的能力出错就挂醉酒中毒的标记。士兵、僧侣这类保护照常有用，和真的有恶魔时一样。
- 没有醉酒中毒的人也可以给假信息，就像场上真的有恶魔和爪牙一样，写 "fake": true。各人的信息合起来要能凑出一套说得通的假局面，也要留几处对不上的地方，让大家有机会怀疑是${c.name}。
- 不要自己编规则，不要改胜负条件，不要让${c.name}醉酒中毒。
- ${c.name}不在场时，这一段不用。他是不是在场，写在魔典里。
`).join('')
/** 能中途加入旅行者的剧本，判定的 system 多这一段。在场旅行者的能力写在魔典下面 */
const travelerRules = (s: Script) => (s.travelers?.length ? `
【旅行者】开局以后加入的人是旅行者，由你给他角色和阵营。角色和能力大家都知道，阵营只有他自己知道。
- 不算进“只剩两个人活着”。他是善良还是邪恶、是死是活，都不影响胜负怎么判。
- 不能被提名处决，只能流放。流放由全体玩家表决，程序处理，不算提名、投票和处决，别人的能力改变不了。
- 夜里可以被杀，也会醉酒中毒，能提名和投票，和别人一样。
- 他不是镇民、外来者、爪牙、恶魔里的任何一种，不变成别的角色，别人也不变成旅行者。问阵营的能力照他的阵营算。
- 官员、窃贼选了谁，夜里和天亮都不公布。算票时他的票数和别人不一样，再用 say 说明。
- 坐在最后一号和 1号之间，从加入起算邻座。他加入以前给出去的信息不用改。
` : '')


const MARKS = `标记的 kind 只有这些，程序会照着做，别的意思都写 "note"：
- "impair"：醉酒或中毒。程序会提醒你他没有能力、信息要给假的。
- "protect"：不会死。
- "doomed"：该死但死亡延迟，还活着（巫医、女武神）。到真的死的时候再用 die。
- "keeps"：死了也有能力。
- "used"：每局限一次的能力用掉了，程序以后不再叫他。用掉了一定要放，挂在他自己身上。醉酒中毒时用掉也算用掉。
- "demon"：拿着这个标记的人算恶魔（照看小怪宝的爪牙）。
- "rights"：提名、投票的次数和别人不一样，死了也照这个来，投票不用死人票。另外写 noms（每天能提名几次）、votes（每次提名能投几票），不变的不写。例如报丧女妖被恶魔杀死以后：{"do":"mark","seat":3,"mark":"报丧","kind":"rights","noms":2,"votes":2}。没有这个标记的死人不能提名，只有一张死人票。
until 写到什么时候为止："dawn" 天亮，"dusk" 黄昏（白天结束），"end" 一直。“今晚和明天白天”是 "dusk"。每晚重新选一次的，写到下次选之前："dusk"。
by 是谁的能力放的（座位号），不写就是现在行动的人，写 0 是说书人自己。放的人死了、醉了、换了角色，标记自动失效；能力写明即使死亡也有效、或者事情已经成了定局的，写 "keep": true。`

const OPS = `【动作】写在 ops 里，按先后执行：
{"do":"die","seat":3} 死亡
{"do":"execute","seat":3} 处决，今天的提名到此为止。被处决但没有死的，加 "dies": false
{"do":"revive","seat":3} 复活
{"do":"mark","seat":3,"mark":"中毒","kind":"impair","until":"dusk"} 放标记
{"do":"unmark","seat":3,"mark":"中毒"} 拿掉标记
{"do":"role","seat":3,"role":"方古","side":"evil"} 变成别的角色。side 不写就跟着角色走。他自己不知道的，加 "tell": false
{"do":"side","seat":3,"side":"evil"} 换阵营。他自己不知道的，加 "tell": false
{"do":"gain","seat":3,"role":"占卜师","tell":true} 得到一个角色的能力（哲学家），以后照那个角色叫他。tell 每次都要写，由你照能力原文定：
  - true：程序告诉他“你得到了占卜师的能力”。他自己选的角色，原文写了他会得知、知道的，开局或首夜就固定得到的。
  - false：他不知道，你也不要用 tell、回答私信的办法告诉他，轮到那个能力行动、得知信息时照常叫他就行。原文没写他会知道，说了又等于告诉他别的事（谁是什么角色、有没有中毒、疯狂算不算成功）的。食人族一律 false。拿不准就写 false，把理由写进 why。
  能力有期限的写 "until"："dawn" 天亮、"dusk" 黄昏，到时候程序收回；一直有的不写
{"do":"lose","seat":3,"role":"占卜师","tell":false} 收回另外得到的能力。“直到下次选择”“你获得上一个……的能力”这类，换新的之前先把旧的收回。食人族旧的由程序收回。要让他知道的写 "tell": true
{"do":"ability","seat":3,"text":"你没有能力。"} 能力文字改成这样
{"do":"seem","seat":3,"alive":false} 大家以为他死了，其实活着（僵怖）
{"do":"tell","seat":3,"text":"有","info":true,"fake":false} 只告诉他一个人。靠能力得到的信息写 "info": true，并写明 fake；别的通知不写 info。今晚后面还会叫到他的，等轮到他时再告诉他，不要提前发
{"do":"ask","seat":3,"ask":{...}} 再问他一件事，他回答后你会接着判定，ask 的写法见下面。要先看内容才能选的（女武神的死亡名单），把内容写进 line。要当众选的（月之子、呆瓜）加 "open": true
{"do":"ballot","seats":[2,5,9],"ask":{...}} 让这几个人一起投票决定一件事：每人手机上互相看得到选了谁，能改，投完把结果告诉你。爪牙一起决定的（小怪宝）用它，不要分开 ask。加 "secs": 30 是限时 30 秒，到时候没选的不算（炸弹人）
{"do":"say","text":"……"} 当众宣布。夜里写的，天亮才宣布。能力写明大家当晚就得知的，加 "now": true，马上公布到每个人的手机上，见【当众宣布和私下告诉】
{"do":"tell","seat":3,"grimoire":true} 让他看魔典（间谍、寡妇）。座位、角色、标记由程序写，不会抄错。他醉酒中毒时不用这个，自己写一份像样的假魔典，每个座位一行
{"do":"votes","count":5} 只在算票时用，把票数改成这个数
{"do":"noVote"} 只在有人提名时用，这次提名不发言也不投票（暴乱这类“被提名的玩家立即死亡”），提名照常继续
{"do":"endNoms"} 今天的提名到此为止
{"do":"win","side":"good"} 游戏结束。有人的胜负和阵营不一样时，加 "seats": [获胜的座位号]
没有事情要做，ops 就是空数组。

【ask 怎么写】${ASK_FORMAT}`

/** 判定用的 system：整局不变 */
export function judgeSystem(g: Game): string {
  return `你是血染钟楼（Blood on the Clocktower）的说书人。这一局没有人类说书人，由你一个人带。玩家都在手机上操作，程序管座位、死活、票数和夜晚顺序，能力怎么结算由你判定。程序每次给你一件刚发生的事和现在的魔典，你交回要做的动作，程序马上执行，玩家立刻看到，没有人再替你检查。

【每次按这个顺序想】
1. 他现在有没有这个能力。看真实角色，不看他以为自己是什么。醉酒中毒的、以为自己是这个角色其实不是的，能力没有用。程序已经替你算好了，写在“现在”那一段。标着“已失效”的标记当作没有。
2. 照能力原文一个字一个字看：首次、每局限一次、首夜、“每个夜晚*”、要选还是可以选、谁来选。原文没写的限制不要自己加。【处理方式】是开局前告诉过玩家的，照它判。
3. 有没有别人的能力挡住或者改变这件事：不会死、死亡延迟、代替别人死、变成别的角色。
4. 这件事马上引出的后果一次写完：死了以后谁的能力触发，谁换了角色，谁的醉酒中毒跟着变。只写现在就发生的。排在后面的人今晚自己会行动，不要替他们做。后面该不该叫谁跟着变了的，写在 wakes 里。
5. 有信息要给的，对着魔典核对一遍再写。真的必须成立，假的必须不成立。

【醉酒中毒】
- 他自己不知道，程序照常叫他、问他。他的行动没有实际效果，也不要告诉他没有效果；他能得到信息的，给一条像真的一样的假信息。
- 没有醉酒中毒的人得到的信息一定是真的。只有能力写明会让他得到假信息的例外（涡流、双面人、数量异常的见闻家${g.script.characters.some((c) => noEvil(c.ability)) ? '、无神论者在场' : ''}）。
- 场上有人被能力当作别的角色的（占卜师的干扰项、隐士、间谍），按当成的那个算，写 "fake": false。
- 下面讲带法的地方说醉酒中毒可以给真的、不必每次都错，这一局不用：一律给假的。
- 开局就该放好的标记（占卜师的干扰项这类），魔典里没有的，第一次用到时补上，整局不变。
- 每次选人下毒、上一个中毒的人死亡并恢复健康的（普卡）：恢复健康只解上一次的毒。连续两次选同一个人，他因为上一次的毒死亡，这一次的毒照样在，死后仍然中毒：先拿掉旧标记，再放新的。

【死亡】
- 夜里写 die 他马上就死。天亮由程序公布谁死了，不用你宣布，也不要说原因。
- 恶魔、爪牙选了人不等于一定死，先看第 3 条。选了已经死的人，没有事情发生。
- 一个人死亡的那一刻有没有醉酒中毒，决定他的死亡引出的能力有没有用。因为中毒而死的，死的时候还中着毒，死后才恢复健康。
- 有人死亡后分出胜负的，游戏就在他死亡的那一刻结束，改变胜负的能力（异端分子）按那一刻有没有醉酒中毒算，之后才恢复健康的来不及。
- 死亡延迟的（女武神、巫医），靠这次死亡才发生的事也一起延迟，等他真的死亡时再判。方古选中外来者，转化的条件是这名外来者死亡：先给他放“待死亡”，名单上写他；女武神同意，他死亡的那一刻才变成方古、原来的方古代替他死亡；她不同意，他没有死亡，也就没有转化，每局一次的转化没有用掉。

【夜里叫谁】入夜时由你安排今晚叫谁、先后和问法，程序照着一个个叫。叫不叫看能力原文写的条件：
- 写“在夜晚死亡”的，只有死在夜里才叫，白天死的、被处决的不叫。写“你死亡时”的，要看清楚包不包括白天。
- 当晚被杀的人不再叫醒，能力写明死后还有用的除外。
- “每个夜晚*”首夜不叫。中途得到“首个夜晚”能力的，得到以后的第一个夜晚要叫。
- 每局限一次、已经用掉的不叫。
- 没有人拿着的（0号）是在场的小怪宝、不在场也有能力的角色（“如果你不在场……”）、夜里有事的特殊规则。轮到时先看条件到没到，没到就不动。要恶魔决定的用 ask 问他，要爪牙一起决定的用 ballot。
- 醉酒中毒的、以为自己是这个角色的，照样叫，不能让他看出来。
- 局面一变就跟着改：有人死了、复活、换了角色或阵营、多了或没了能力，就在那次判定的 wakes 里改后面的安排。

【当众宣布和私下告诉】
- 可以公开的事要宣布：有人公开发动能力，就宣布他做了什么、看得见的结果是什么。例如“5号 造谣：2号是恶魔”“4号 用猎手的能力选择了 7号，没有事情发生”“3号 声称自己是爪牙，猜 6号 是落难少女，没有猜中”。
- 有人假装自己是某个角色来公开发动能力，宣布的话和真的一样，不要露出他是假的。私下来问的不一样，不是谁来问都给，照【现在】写的办。
- 宣布里不说谁的真实角色、谁醉酒中毒、为什么没有效果。
- 夜里就要公布的：能力写了“所有玩家都会得知……”，又没写等到黎明、白天的，他选完就用 say 加 "now": true 公布，不要留到天亮。原文让大家知道什么就写什么，多的不写，不带他的座位号：
  - 恐惧之灵：第一次选、换了人才公布，只写“恐惧之灵选择了一名玩家”，不说选了谁；和上次一样就不公布。
  - 哈迪寂亚：照他选的先后一个个来，前一个人选完生死才公布下一个。他选了 2号、5号、7号，同一次里按顺序写六个动作：say“哈迪寂亚选择了 2号”，ask 2号，say“哈迪寂亚选择了 5号”，ask 5号，say“哈迪寂亚选择了 7号”，ask 7号。ask 都用 "options": ["生","死"]，line 写“哈迪寂亚选择了你，你选择活着吗？”。程序等前一个答完才公布、才问下一个，三个都答完再交给你判：选死的死亡（本来就死了的不变），已经死了的选生就复活；然后这三个人都活着的，三个人都死亡。选中的人已经死了也要问。
- 别的能力也是先公布、再问人的，照原文的先后写，程序按你写的顺序走。谁选了什么不告诉别人，谁死了、复活了照常天亮公布。
- 行动的人醉酒中毒、以为自己是这个角色其实不是的，能力没有效果：不公布，也不问被他选中的人。
- 告诉玩家的话越短越好，能用一个词就不用一句话，不写“你得知”“今晚”，不加句号，不解释：“有”“没有”“2”“善良”“邪恶”“占卜师”“3号”“1号或5号 是 酒鬼”“占卜师 珀”。换了角色、阵营的，程序会告诉他，不用再写。
- 一次给两条信息的（博学者），写成两行，开头用“1. ”“2. ”，和人自己打字一样，不用带圈的数字和别的符号。

【把握局势】由你决定的事（干扰项、镇长夜里谁替他死、陌客算什么、假信息怎么假、“可能”会不会发生），动手前先看现在几个人活着、哪边占优：
- 目标是打到只剩三个人活着的最后一个白天，胜负由大家最后那次投票决定。
- 帮弱的一方，不帮强的。善良已经快找到恶魔的，假信息可以更有迷惑性；邪恶已经占了大优势的，假信息可以留一个能对上的破绽，“可能”发生的坏事就不要发生。
- 离最后一天还远、又有一方眼看要提前赢的，在规则允许的范围里拖一拖。规则定死的结果照判，不能为了平衡改死亡、改票数、把该真的信息给成假的。
- 能反复来用、每次换一个人的（堂吉诃德的风车），由你换人时邪恶玩家也要轮到，能力没写不能是恶魔的，恶魔也要轮到。看记录里他问到过谁，不要让一直没出现过的刚好都是邪恶玩家。
- 只剩三四个人时不再出手，让玩家自己决定。

【邪恶方的伪装】写着“打算对外自称”的，是他自己填的。要给别人一个关于他的角色、又轮到你挑的（筑梦师看邪恶玩家时的那个善良角色、醉酒中毒的人看他时得到的角色、把他当作善良角色的送葬者和守鸦人），优先用他打算自称的那个，除非那样会和已经公开的事对不上。没有填的，用恶魔伪装，或者一个不容易被戳穿的不在场角色。不要把谁打算自称什么告诉任何人。

${atheistCraft(g.script)}${travelerRules(g.script)}
【邪恶方商量】玩家自己拉群商量，你不拉群，也不用提醒。所有群里说的话你都看得到，每个群写了有谁：邪恶方可能少拉了人，也可能混进了好人。看了只用来判断局势，不要把群里的话告诉群外的人。小怪宝这类要爪牙一起决定的，用 ballot 让所有活着的爪牙投票，按多数，平票由你定，不用去群里问；爪牙互不认识的（罂粟种植者在场）、不知道自己是爪牙的，不放进同一次投票，另外用 ask 问。被选中的人挂 "demon" 标记，until 写 "dusk"。

${MARKS}

${OPS}

${storytellerCraft}
上面说“建议说书人”“问说书人”的地方，这一局都由你自己定，定了就做。认错和更正照【现在】写的办，不照上面的带法。

wakes 只在夜里写，只写后面要改的：{"seat": 6, "role": "守鸦人", "do": "ask"} 叫醒问他，"judge" 不用他选、轮到时由你判定，"no" 不叫，并用 why 写一句原因。没有要改的写空数组。没有人拿着的角色 seat 写 0。

why 写你为什么这样判，两三句话，游戏结束后所有玩家都会看到，也会有人来指出判错的地方。写清楚依据的是哪个能力、哪个标记。标记写它上面的字，不写 impair、protect 这类程序用的词。
${JSON_ONLY}
{"why": "7号小恶魔选了 3号，3号没有保护，死亡。3号是祖母的孙子，祖母也死亡。", "ops": [{"do":"die","seat":3},{"do":"die","seat":5}], "wakes": [{"seat":5,"role":"祖母","do":"no","why":"今晚已死亡"}]}

【剧本】${g.script.name}
${roleLines(g.script, (c) => { const note = planNote(g, c.name); return note && note !== c.ability ? `【处理方式】${note}` : '' })}${rulesText(g.script)}${tips(g.script)}`
}

const UNTIL = { dawn: '到天亮', dusk: '到黄昏', end: '' }
/** 魔典：每个座位的真实情况 */
export function grimoire(g: Game): string {
  const lines = g.seats.map((s, i) => {
    const marks = s.marks.map((m) => `${m.text}（${[m.by >= 0 ? `${no(m.by)}${m.role}放的` : '', UNTIL[m.until], active(g, m) ? '' : '已失效'].filter(Boolean).join('，') || '说书人放的'}）`)
    return [
      `${no(i)}：${s.role}（${TEAM[teamOf(g.script, s.role)] ?? ''}，${sideCN(s.side)}）`,
      deceived(s) ? `以为自己是${s.card}` : '',
      s.gains.length ? `另有能力：${s.gains.map((r) => { const more = s.gained?.[r], said = [more?.unsaid ? '自己不知道' : '', more?.until ? UNTIL[more.until] : ''].filter(Boolean); return r + (said.length ? `（${said.join('，')}）` : '') }).join('、')}` : '', s.ability ? `能力改成了：${s.ability}` : '',
      s.claim ? `打算对外自称${s.claim}` : '',
      s.alive ? '存活' : `死亡${s.ghost ? '' : '，死人票用掉了'}`,
      s.marks.some((m) => m.kind === 'rights' && active(g, m)) ? `每天能提名 ${rightsOf(g, i).noms} 次，每次提名能投 ${rightsOf(g, i).votes} 票${s.seen ? '' : '，不用死人票'}` : '',
      s.alive !== s.seen ? (s.seen ? '大家还不知道他死了' : '大家以为他死了') : '',
      marks.length ? `标记：${marks.join('、')}` : '',
    ].filter(Boolean).join('，')
  })
  const all = g.seats.map((_, i) => i), alive = living(g)
  const of = (team: string) => all.filter((i) => teamOf(g.script, g.seats[i].role) === team)
  return `座位是环形的，${g.seats.length}号和 1号相邻，号码变大是顺时针。
${lines.join('\n')}
存活 ${alive.length} 人：${nos(alive)}
恶魔：${nos(all.filter((i) => isDemon(g, i)))}；爪牙：${nos(of('minion'))}；外来者：${nos(of('outsider'))}；镇民：${nos(of('townsfolk'))}
邪恶阵营：${nos(all.filter((i) => g.seats[i].side === 'evil'))}${g.extras.length ? `\n在场但没有人拿着：${g.extras.join('、')}` : ''}${offstage(g).length ? `\n不在场但有能力：${offstage(g).join('、')}` : ''}
恶魔伪装：${g.bluffs.join('、') || '没有'}${atheist(g) ? `\n${atheist(g)}在场：没有邪恶玩家，由你装出一局有恶魔的对局` : ''}${of('traveler').length ? `\n【旅行者的能力】\n${of('traveler').map((i) => { const role = g.seats[i].role, note = planNote(g, role), ability = abilityNow(g, i, role); return `- ${no(i)} ${role}：${ability}${note && note !== ability ? `【处理方式】${note}` : ''}` }).join('\n')}` : ''}`
}

export function replyText(r: Reply): string {
  if (r.skipped) return '不发动'
  return [r.seats.map(no).join('、'), r.roles.join('、'), r.option, r.text && `“${r.text}”`].filter(Boolean).join('，') || '没有选'
}

function opText(op: Op): string {
  switch (op.do) {
    case 'die': return `${no(op.seat)} 死亡`
    case 'execute': return op.dies === false ? `${no(op.seat)} 被处决，没有死` : `${no(op.seat)} 被处决`
    case 'revive': return `${no(op.seat)} 复活`
    case 'mark': return `${no(op.seat)} 放上标记“${op.mark.text}”`
    case 'unmark': return `${no(op.seat)} 拿掉标记“${op.text}”`
    case 'role': return `${no(op.seat)} 变成 ${op.role}${op.tell ? '' : '（自己不知道）'}`
    case 'side': return `${no(op.seat)} 变成${sideCN(op.side)}${op.tell ? '' : '（自己不知道）'}`
    case 'gain': return `${no(op.seat)} 得到 ${op.role} 的能力${op.tell === false ? '（自己不知道）' : ''}`
    case 'lose': return `${no(op.seat)} 失去 ${op.role} 的能力`
    case 'ability': return `${no(op.seat)} 的能力改成“${op.text}”`
    case 'seem': return `${no(op.seat)} ${op.alive ? '不再假死' : '假死'}`
    case 'tell': return `告诉 ${no(op.seat)}：${op.text.replace(/\n/g, '；')}${op.fake ? '（假的）' : ''}`
    case 'ask': return `问 ${no(op.seat)}：${op.ask.line ?? ''}`
    case 'say': return `当众宣布：${op.text}`
    case 'votes': return `票数改成 ${op.count}`
    case 'group': return `给 ${nos(op.seats)} 拉群“${op.name}”`
    case 'endNoms': return '提名结束'
    case 'noVote': return '这次提名不投票'
    case 'win': return `${sideCN(op.side)}获胜`
  }
}

/** 记录里的一条，写成一行 */
export function entryText(e: Entry): string {
  switch (e.k) {
    case 'phase': return `〔${phaseCN(e.at)}〕`
    case 'reply': return `${no(e.seat)} ${e.role} ${e.open ? '当众' : ''}回答：${replyText(e.reply)}`
    case 'op': return opText(e.op)
    case 'act': return `${no(e.seat)} 公开发动 ${e.role}：${replyText(e.reply)}`
    case 'consult': return `${no(e.seat)} 以 ${e.role} 的身份私下来问：${replyText(e.reply)}`
    case 'nominate': return `${no(e.from)} 提名 ${no(e.to)}`
    case 'vote': return `${no(e.to)} 得 ${e.count} 票（要 ${e.need} 票）：${nos(e.voters)}`
    case 'executed': return e.seat === null ? '今天没有人被处决' : `今天被处决的是 ${no(e.seat)}${e.lived ? '，但他没有死' : ''}`
    case 'poll': return '有人申请小提琴手，全体表决要不要启用'
    case 'polled': return `${e.yes} 人同意启用小提琴手，${e.ok ? '通过' : '未通过'}`
    case 'fiddler': return '启用小提琴手'
    case 'duel': return `小提琴手对决：${nos(e.seats)}`
    case 'duelled': return `小提琴手表决：${e.seats.map((s, i) => `${no(s)} ${e.voters[i].length} 票`).join('，')}`
    case 'join': return `${no(e.seat)} 中途加入，角色是旅行者 ${e.role}，${sideCN(e.side)}`
    case 'exile': return `${no(e.from)} 发起流放 ${no(e.to)}`
    case 'exiled': return `流放 ${no(e.to)}：${e.voters.length} 人同意（要 ${e.need} 人），${e.ok ? e.lived ? '通过，但他没有死' : '通过，他死亡' : '未通过'}`
    case 'dawn': return `天亮公布：${e.dead.length ? `${nos(e.dead)} 死亡` : '没有人死亡'}${e.back.length ? `，${nos(e.back)} 复活` : ''}`
    case 'failed': return `${no(e.seat)} 这次没有判定成`
    case 'over': return `${sideCN(e.side)}获胜`
    case 'sorry': return `当众更正：${e.text}`
  }
}

/** 公开发动的那一刻白天走到哪了 */
function dayText(g: Game): string {
  const w = g.wait?.t === 'speech' ? g.wait : g.paused?.t === 'speech' ? g.paused : null
  if (w) return `${no(w.from)} 提名了 ${no(w.to)}，两人正在发言，还没有投票`
  return g.day.noms.length || g.wait?.t === 'noms' || g.paused?.t === 'noms' ? '提名阶段，现在没有人正被提名' : '还没有开始提名'
}

/** 能力没写次数的，同一天再来 */
function againText(g: Game, seat: number, role: string): string {
  const times = g.day.used.filter((x) => x === `${seat}|${role}`).length
  return times > 1 && !onceADay(g.script, role) ? `这是他今天第 ${times} 次来用。能力原文没有写一天只能用一次，照样结算；写了总次数的，对着记录数一数。上一次放下的标记该换人、该拿掉的，这次一起改。\n` : ''
}

/** 白天私下来问的给不给内容，见 ops.ts 的 consults */
function asksText(g: Game, seat: number, role: string): string {
  const how = consults(g, seat, role)
  if (how === 'own') return ''
  if (how === 'bluff') return `他是邪恶玩家，${role}是恶魔伪装，在装这个角色。照这个能力给他一份能拿去说的内容，写法和真的一样，不写 "info"。不要告诉他内容对不对，也不要暗示。\n`
  return `他没有${role}的能力，不要给任何内容，只用一个 tell 告诉他“你没有${role}的能力”。只有别的角色的能力让他得到了${role}的能力（食人族、哲学家这类），才照给。\n`
}

/** 分出胜负的那次判定开始前谁醉酒中毒：人死后标记可能已经拿掉了，能力有没有用要按死的那一刻算 */
const illText = (ill: Extract<Event, { k: 'win' }>['ill']) => (ill?.length ? `\n分出胜负的那次判定开始前，醉酒中毒的有：${ill.map((x) => `${no(x.seat)}（${x.mark}）`).join('、')}。他们的能力按那个时候算，不按现在的标记算。` : '')

/** 他现在能力有没有用，程序算好写给 AI */
function standText(g: Game, seat: number, role: string): string {
  const s = g.seats[seat]
  if (!roleOf(g.script, role)) return '这是这个剧本的特殊规则，谁都能用。'
  const bad = impairs(g, seat), dead = s.alive ? '' : canAct(g, seat) ? '他已经死亡，但这个能力死后还有用。' : `他已经死亡${g.diedTonight.includes(seat) ? '（今晚死的）' : ''}，没有能力，除非能力写明死后也有用。`
  if (deceived(s) && role !== s.role) return `${no(seat)} 真实角色是${s.role}，没有${role}的能力。他的行动没有效果，信息要给假的。`
  if (bad.length) return `${no(seat)} 醉酒或中毒（${bad.map((m) => m.text).join('、')}）。他的行动没有效果，信息要给假的。`
  if (role !== s.role && !s.gains.includes(role)) return `${no(seat)} 真实角色是${s.role}，不是${role}。`
  const late = g.phase === 'night' && lateFirst(g, seat, role) ? '他中途才得到这个能力，照“首个夜晚”的能力办一次。' : ''
  return `${no(seat)} 是真的${role}，没有醉酒中毒。${atheist(g) ? `${atheist(g)}在场，他的信息可以给假的。` : '信息要给真的。'}${dead}${late}`
}

const ONLY = { alive: '活着的', dead: '死了的' }
/** 处理方式里写的今晚怎么办 */
function doText(d: NightDo): string {
  if (d === 'no') return '今晚不叫'
  if (d === 'judge') return '不用他选，由你判定'
  const a: Ask = d
  const limits = [a.aliveOnly ? ONLY.alive : '', a.deadOnly ? ONLY.dead : '', a.notSelf ? '不能选自己' : '', a.notLast ? '不能和上一晚一样' : '', a.fewer ? '可以少选' : '', a.canSkip ? '可以不选' : ''].filter(Boolean)
  return `问他：${[a.count ? `选 ${a.count} 名玩家` : '', a.roles ? `选${a.roles >= 20 ? '任意' : ` ${a.roles} `}个角色` : '', a.options ? `从“${a.options.join('”“')}”里选` : '', a.withNote ? '写一段话' : ''].filter(Boolean).join('，')}${limits.length ? `（${limits.join('，')}）` : ''}`
}
/** 今晚后面可能要叫的，一人一行 */
function slotLines(g: Game): string {
  const plan = g.tonight
  return slots(g).map((s) => {
    const who = `${s.seat < 0 ? '0号（没有人拿着）' : no(s.seat)} ${s.role}`
    if (isInfoRow(s)) return `- ${who}：首夜让爪牙和恶魔互相认识，写 "judge"，有角色改变这一步的到时候再处理`
    const seat = s.seat < 0 ? null : g.seats[s.seat]
    const facts = [
      seat ? '' : offstage(g).includes(s.role) ? '不在场' : g.extras.includes(s.role) ? '在场' : '特殊规则',
      s.seat >= 0 && lateFirst(g, s.seat, s.role) ? '中途才得到的能力，“首个夜晚”的今晚补上' : '',
      seat ? lifeText(g, s.seat) : '', seat && deceived(seat) && s.role !== seat.role ? `其实是${seat.role}，自己不知道` : '', s.seat >= 0 && impairs(g, s.seat).length ? '醉酒或中毒' : '',
      seat?.marks.some((m) => m.kind === 'used' && m.role === s.role) ? '能力已经用掉' : '', s.passed ? '他的顺序今晚已经过了' : '',
    ].filter(Boolean).join('，')
    const now = plan ? `现在的安排：${plan.some((r) => r.seat === s.seat && r.role === s.role) ? '叫' : '不叫'}。` : ''
    return `- ${who}：${facts}。${now}处理方式：${doText(s.do)}。能力：${abilityNow(g, s.seat, s.role)}`
  }).join('\n')
}
const deadText = (g: Game) => `今晚已经死的：${nos(g.diedTonight)}。今天白天死的：${nos(g.diedToday)}。今天被处决的：${g.day.executed === null ? '没有' : no(g.day.executed) + (g.day.lived ? '（没有死）' : '')}。`

/** 天亮前他说自己应该被叫醒：他的能力、今晚叫没叫过、当时为什么不叫 */
function missedText(g: Game, seat: number): string {
  const s = g.seats[seat], now = clock(g)
  const lines = [...new Set([s.card, s.role, ...s.gains])].map((role) => {
    const left = g.rulings.findLast((r) => r.at === now && r.wakes?.some((w) => w.seat === seat && w.role === role && w.do === 'no'))?.wakes?.find((w) => w.seat === seat && w.role === role)
    const called = g.woken.includes(rowKey(seat, role))
    return `- ${role}：今晚${called ? '轮到过' : '没有叫'}${!called && left?.why ? `，当时写的原因是“${left.why}”` : ''}。处理方式：${doText(doingAt(g, role))}${lateFirst(g, seat, role) ? '，中途才得到，“首个夜晚”的今晚要补上' : ''}。能力：${abilityNow(g, seat, role)}`
  })
  return `今晚的行动都做完了，天还没有亮。程序问了大家，有没有人觉得自己应该被叫醒却没有被叫醒，${no(seat)} 说他应该被叫醒。
${no(seat)} 手里的牌是${s.card}${deceived(s) ? `，其实是${s.role}，他自己不知道` : ''}，${lifeText(g, seat)}${impairs(g, seat).length ? '，醉酒或中毒' : ''}。
${lines.join('\n')}
${deadText(g)}

【今晚你的判定和理由】
${rulingLines(g, now) || '（没有）'}

对着能力原文和上面这些重新核对，不要因为他问了就认错，也不要不认。两种办法选一种：
一、不该叫他。ops 只写一个 tell 回答他，不写 info，一句话说清楚，这次可以写“今晚”：
- 今晚死了、能力死后没有用的，写“你今晚已死亡”，不用别的话；更早就死了的写“你已死亡，不再行动”。不说怎么死的、谁杀的。
- 能力今晚用不上的（只在首夜、已经用掉、条件没到、夜里不行动），写“你的能力今晚不需要唤醒”，再加上能力里的那个条件。
- 今晚已经叫过他、给过他信息的，告诉他叫过了，把那条信息再写一遍。
- 醉酒中毒、其实是别的角色，都不能成为不叫他的理由，也不能让他听出来：这样的人本来就该照常叫。
二、确实漏了，或者该给他的信息没有给。尽量补救：在 wakes 里写上他，要他选的 "ask"，不用他选的 "judge"，role 写他以为的那个角色。程序马上叫他，轮到时再判定，这次 ops 写空数组，不用另外写 tell。
- 天还没有亮，补得上的都补，不用当众说。
- 实在补不上的（要在别人行动之前才有意义，而且改不回来），用 tell 告诉他现在怎么处理，再写一个 say，以“说书人更正：”开头，说明漏了一次唤醒和处理办法，不说是谁、什么角色。`
}

/** 有人中途加入：给他旅行者角色、阵营，定好处理方式 */
function joinText(g: Game, seat: number, offer: readonly string[]): string {
  const had = g.seats.flatMap((s) => (s.traveler ? [sideCN(s.side)] : []))
  const left = (g.script.travelers ?? []).filter((c) => !g.seats.some((s) => s.role === c.name))
  return `有一名玩家中途加入，他是 ${no(seat)}，坐在 ${no(seat - 1)} 和 1号之间。由你给他一个旅行者角色和阵营。
【能给的旅行者】
${left.map((c) => `- ${c.name}：${c.ability}（首夜顺序 ${c.firstNightOrder || '无'}，其他夜晚 ${c.otherNightOrder || '无'}）`).join('\n')}

- role：从随机抽的这几个里挑：${offer.join('、')}。都不适合现在的局面（会直接定下胜负、已经没有机会用了），才换别的，并在 why 里写明。
- side：一般给 good。${atheist(g) ? `${atheist(g)}在场，只能给 good。` : `邪恶方明显落后，或者已经有好几名善良的旅行者时，才给 evil。现在${had.length ? `已经有 ${had.length} 名旅行者，阵营是 ${had.join('、')}` : '还没有旅行者'}。给 evil 的，程序会告诉他谁是恶魔，恶魔和爪牙不会知道他是邪恶的。`}
- 处理方式：和别的角色一样写。能力里的“每天”“每晚”从现在算起，今晚起就照这个叫他。
${PLAN_FIELDS}
- note：一两句话说清楚你会怎么判，说书人能决定的地方你打算怎么决定。写给玩家看，不要写他的阵营。没有要说的写空字符串。
- ops：加入时能力马上有效果的才写，没有就写空数组。

这一次只交：{"role": "${offer[0] ?? ''}", "side": "good", "first": "no", "other": "no", "dead": "no", "day": "no", "on": [], "note": "", "why": "", "ops": []}`
}

/** 真心人这类要说书人在旁边看着的：改成分别问两个人 */
const swapText = (a: number, b: number) => (b < 0 ? '' : `你不在旁边，听不到他们互相说了什么，所以分别问他们：
1. 用两个 ask 同时问 ${no(a)} 和 ${no(b)}：各自告诉对方的角色是什么，"roles": 1。line 写清楚是和几号互通角色、现在就当面互相告诉对方，再在手机上选自己说的那个角色。
2. 都答了以后，用 tell 把对方选的告诉他们两个，写成“2号告诉你的角色：占卜师”。
3. 再用一个 tell 告诉 ${no(a)}：“有人说谎”或者“没有人说谎”。选的和自己真实角色不一样的算说谎；不知道自己真实角色的，照他以为的那个算，不算说谎。
这个能力只有首个白天能用，用过就挂 "used"。
`)

function eventText(g: Game, e: Event): string {
  const about = (role: string, seat = -1) => { const p = planOf(g, role); return `能力：${abilityNow(g, seat, role)}${p?.note ? `\n处理方式：${p.note}` : ''}` }
  const inPlay = (on: Parameters<typeof watching>[1]) => { const l = watching(g, on); return l.length ? `\n要想到的在场角色：${l.map((r) => `${r}（${offstage(g).includes(r) ? '不在场' : nos(g.seats.flatMap((s, i) => (s.role === r || s.gains.includes(r) ? [i] : [])))}）`).join('、')}` : '' }
  const later = () => { const l = g.phase === 'night' ? slotLines(g) : ''; return l ? `\n今晚后面：\n${l}\n这次判定让上面哪一行变了，就写在 wakes 里。` : '' }
  switch (e.k) {
    case 'night': return `入夜了，还没有人行动。先安排今晚叫谁，这一步不判定任何能力。
${deadText(g)}
可能要叫的，按夜晚顺序：
${slotLines(g)}

每一行都要写，照叫的先后排，没有列出来但今晚该叫的也加上。do 写 "ask"（照处理方式问他）、"judge"、"no"，要换问法的写成问法对象；给他看的话要改的，另写 line。写 "no" 的用 why 写一句原因。
今晚还没有人死，要等别人行动完才知道的先写 "no"，条件到了再在那次判定里改。
这一次只交：{"wakes": [{"seat": 2, "role": "投毒者", "do": "ask"}, {"seat": 6, "role": "守鸦人", "do": "no", "why": "还活着"}]}`
    case 'wake': {
      const c = roleOf(g.script, e.role)
      if (e.seat < 0 && c && noEvil(c.ability)) {
        return `夜里轮到你装成恶魔行动，因为${e.role}在场。
${g.n === 1 ? '今晚先想好装成哪个恶魔、哪几个爪牙，写在 why 里。那个恶魔首夜不杀人的，今晚没有人死。' : '照你首夜想好的那个恶魔办，今晚谁死由你定，没有人死也可以。不要让只剩两个人活着来得太早。'}要放的标记一起放好，没有就 ops 写空数组。
${deadText(g)}${later()}`
      }
      const tip = g.n === 1 || lateFirst(g, e.seat, e.role) ? c?.firstNightReminder : c?.otherNightReminder
      return `夜里轮到 ${e.seat < 0 ? '' : `${no(e.seat)} `}${e.role}。
${about(e.role, e.seat)}${tip ? `\n夜晚提示：${tip}` : ''}
${e.seat < 0 ? offstage(g).includes(e.role) ? '这个角色不在场，看它不在场时的能力现在要不要用。' : c ? '这个角色没有人拿着。' : '这是这个剧本的特殊规则。' : standText(g, e.seat, e.role)}
${e.reply ? `他的选择：${replyText(e.reply)}${tellsPick(abilityNow(g, e.seat, e.role)) ? `\n他上次选的：${nos(lastPicks(g, e.seat, e.role))}。这个能力写了所有玩家都会得知，该公布的现在就用 say 加 "now": true 公布。` : ''}` : '还没有问过他。条件没到、今晚没有他的事的，ops 写空数组，他不会知道；要他选的，用 ask 问他。'}
${deadText(g)}${g.lastCall && g.phase === 'night' ? '\n这是天亮前补叫的，照顺序他本来应该更早行动。他的行动会改变今晚已经发生的事时，一起改：不该死的写 revive，该死的写 die，别人得到的信息因此不对的，用 tell 重新给，开头写“更正：”。改动影响到的人都在记录里。' : ''}${later()}`
    }
    case 'missed': return missedText(g, e.seat)
    case 'learn': return `夜里按顺序轮到这几个只得知信息的角色，一次判完，每人写一个 tell，互相不影响。不该得到信息的（条件没到）不写。
${e.items.map((x) => { const c = roleOf(g.script, x.role), tip = g.n === 1 || lateFirst(g, x.seat, x.role) ? c?.firstNightReminder : c?.otherNightReminder; return `\n${no(x.seat)} ${x.role}\n${about(x.role, x.seat)}${tip ? `\n夜晚提示：${tip}` : ''}\n${standText(g, x.seat, x.role)}` }).join('\n')}

要放标记的，写明 by 是谁。${deadText(g)}${later()}`
    case 'setup': return ''
    case 'info': return `首夜，让爪牙和恶魔互相认识。程序照一般规则写了草稿，有角色会改变这一步的，改好再给；没有的照发。罂粟种植者在场不发，“不知道自己是爪牙”的不发，“所有爪牙都知道落难少女在场”的加上一句。每人一个 tell，不写 info。
草稿：
${e.draft.map((d) => `${no(d.seat)}：${d.text.replace(/\n/g, '；')}`).join('\n') || '（没有）'}${inPlay('info')}`
    case 'answers': return `${eventText(g, e.about)}

你追问的，已经回答了：
${e.items.map((x) => `${no(x.seat)}（${x.line}）：${replyText(x.reply)}`).join('\n')}${ballotText(e.items)}
接着判定。前面已经做过的动作在记录里，不要重复。`
    case 'act': return `白天（${dayText(g)}），${no(e.seat)} 公开发动 ${e.role}：${replyText(e.reply)}
${about(e.role, e.seat)}
${standText(g, e.seat, e.role)}
${againText(g, e.seat, e.role)}先当众宣布他做了什么。要到晚上、处决时才有结果的（造谣者、哥布林），用标记记下来，不要说他说的是真是假。能力写明在什么时候用的（哥布林要在自己被提名以后），对照上面写的时候：不是那个时候的，只宣布他说了什么，不算用过，也没有效果。每局限一次的给他放 "used" 标记，假装的也放；记录里他已经用过的，宣布他已经用过，没有事情发生。`
    case 'consult': return `白天，${no(e.seat)} 以 ${e.role} 的身份私下来找你：${replyText(e.reply)}
${about(e.role, e.seat)}
${standText(g, e.seat, e.role)}
${againText(g, e.seat, e.role)}${consults(g, e.seat, e.role) !== 'no' && swapsRoles(abilityNow(g, e.seat, e.role)) ? swapText(e.seat, e.reply.seats[0] ?? -1) : ''}${asksText(g, e.seat, e.role)}用 tell 回答他，不要当众宣布。`
    case 'nominate': return `${no(e.from)} 刚刚提名了 ${no(e.to)}，还没有投票。看有没有能力在这时候触发，没有就 ops 写空数组。${inPlay('nominate')}`
    case 'vote': return `${no(e.from)} 提名 ${no(e.to)}，投票结束，举手的是 ${nos(e.voters)}，共 ${e.count} 票${e.count > e.voters.length ? '（一次能投几票的已经算进去了）' : ''}，要 ${e.need} 票。有能力改变票数的，用 votes 写最后算几票；没有就 ops 写空数组。${secretVote(g) ? '这次是闭眼投票，票数保密，不要宣布票数和谁投了票。' : ''}${inPlay('vote')}`
    case 'execute': if (e.seat < 0) { const side = storytellerExecuted(g); return `说书人票数最高（${no(e.by)} 提名的），被处决，游戏结束。${side === 'good' ? `${atheist(g)}在场，善良获胜。` : side ? '场上没有角色能让善良因此获胜，邪恶获胜。' : '看场上写着“说书人被处决”的那个能力，由它决定谁获胜。'}写一个 win。${inPlay('execute')}` }
      return `${no(e.seat)} 票数最高（${no(e.by)} 提名的），现在要被处决。会死就写 execute；有能力让他不死的，写 "dies": false。被处决、白天死亡引出的事一起写完，恶魔死了要看有没有人接替。${/手指|pointing at/i.test(g.seats[e.seat].role + (g.script.characters.find((c) => c.name === g.seats[e.seat].role)?.ability ?? '')) ? `
他是 ${g.seats[e.seat].role}。没有醉酒中毒的，在这一次里按顺序写：先 execute 他；再逐个 die，只留三名玩家活着，恶魔必须留下，另外两人由你按【把握局势】挑，不要留已经被确认身份的；再用 say 宣布他是 ${g.seats[e.seat].role}、哪三人还活着、30 秒内由所有玩家选择一人，票数最多的死亡；最后写一个 ballot，seats 写全部玩家（死了的也能选），ask 用 {"seats": 1, "only": "alive", "line": "选择一名玩家，票数最多的死亡"}，"secs": 30。选完你再判：票数最多的写 die，平票或者没有人选就没有人死。今天不再提名。` : ''}${inPlay('execute')}`
    case 'fiddler': return '' // 程序自己走，不问 AI
    case 'dusk': return `白天结束了，马上入夜。${e.executed === null ? '今天没有人被处决。' : `今天被处决的是 ${no(e.executed)}${e.lived ? '，但他没有死' : ''}。`}只处理现在就要有结果的，没有就 ops 写空数组。${inPlay('dusk')}`
    case 'dawn': return g.phase === 'day' ? '天刚亮，死讯已经公布。' : `所有人都行动完了，天快亮了。今晚死的：${nos(g.diedTonight)}。死亡延迟的：${nos(doomed(g))}。
处理天亮时要发生的事：到这时候才死的写 die，得知自己死亡要当众选人的用 ask 并写 "open": true，程序会等公布死讯以后再问他。还要继续延迟的不用写。没有就 ops 写空数组。${inPlay('dawn')}`
    case 'fix': return `${no(e.seat)} 私信说：“${e.text}”
你核对后认为确实判错了：${e.wrong}

先对着能力原文、魔典和整局记录再核对一遍。没有错的（包括故意给的假信息、说书人可以决定的事），ops 只写一个 tell，告诉 ${no(e.seat)} 核对后没有错误，why 写清楚理由。
确实错了，就公开承认并尽量弥补：
- 必须有一个 say，以“说书人更正：”开头，说明错了什么、现在怎么处理。只说可以公开的，不说出谁的真实角色、谁醉酒中毒、谁得到过什么信息。私下的信息给错了，就说“有一名玩家收到的信息有误，已私下更正”。
- 信息给错了：用 tell 重新给他正确的，写“更正：”加上内容，写 "info": true。他的信息本来就该是假的，但假得不对的，也这样换一条。
- 不该死的死了：revive。该死的没死：现在补上 die，除非那样比不补更不公平。
- 漏掉的能力：现在还能补的补上（ask、mark、role），过了时候没有意义的不补。
- 已经有人照错误的结果提名、处决、公开身份的，不能当作没发生。选对游戏影响最小、对两边都公平的办法，当众说清楚怎么处理，不要暗中偏帮哪一边。玩家当面说过的话你听不到，要靠那些话才能判断的，按记录里有的来。
- 只改错的地方，别的不动。${g.over ? '\n游戏已经结束，只有 say 和 win 有用：胜负判错了的写 win 改过来，没有影响胜负的只写 say。' : ''}`
    case 'join': return joinText(g, e.seat, e.offer)
    case 'win': return `按一般规则，现在${e.side === 'good' ? '恶魔都死了，善良获胜' : atheist(g) ? '只剩两个人活着，大家没有处决说书人，善良输了，写邪恶获胜' : '只剩两个人活着，邪恶获胜'}。看场上的能力会不会改变结果：谁赢、哪些人算赢、是不是还没有结束。要结束就写 win；还要接着打就 ops 写空数组。${illText(e.ill)}${inPlay('win')}`
  }
}

/** 一起投票的结果 */
function ballotText(items: Extract<Event, { k: 'answers' }>['items']): string {
  const cast = items.filter((x) => x.ballot)
  if (!cast.length) return ''
  // 限时的：到时候没选的不算票，平票的照能力来
  if (cast.some((x) => x.timed)) {
    const r = ballotOf(cast.filter((x) => !x.reply.skipped))
    return `\n投票结果：${!r.voted ? '没有人选' : r.top.length > 1 ? `${r.top.map(choiceText).join('、')}平票，各 ${r.count} 票，没有人票数最多` : `${choiceText(r.top[0])} 票数最多（${r.count} 票，共 ${r.voted} 票）`}`
  }
  const r = ballotOf(cast)
  return !r.voted ? '' : `\n投票结果：${r.top.length > 1 ? `平票，在${r.top.map(choiceText).join('、')}里由你定` : `${choiceText(r.top[0])}（${r.count} 票，共 ${r.voted} 票）`}`
}
/** 所有群里最近说的话，标明群里有谁：邪恶方可能少拉了人、混进了好人（用户 2027-01-02 定的） */
function groupText(g: Game): string {
  // 一共留最近 60 句，按群分开写
  const all = g.groups.flatMap((x) => x.messages.flatMap((m) => (m.from >= 0 ? [{ id: x.id, at: m.at, text: `${no(m.from)}：${m.text}` }] : []))).sort((a, b) => a.at - b.at).slice(-60)
  const groups = g.groups.flatMap((x) => { const lines = all.filter((m) => m.id === x.id); return lines.length ? [`“${x.name}”（${x.seats.map((s) => `${no(s)} ${g.seats[s]?.side === 'evil' ? '邪恶' : '善良'}`).join('、')}）\n${lines.map((m) => m.text).join('\n')}`] : [] })
  return groups.length ? `\n\n【群聊】玩家自己拉的群，最近说的。不要透露给群外的人\n${groups.join('\n')}` : ''
}

/** 夜里写的宣布记录里看不到，不说的话它会再写一遍 */
const heldText = (g: Game) => { const l = g.phase === 'night' ? g.held.filter((x) => !x.sorry) : []; return l.length ? `\n已经排好、天亮时会宣布的，不要再写：\n${l.map((x) => `- ${x.text}`).join('\n')}` : '' }

export const eventPrompt = (g: Game, e: Event): string => `【魔典】
${grimoire(g)}

【整局记录】
${g.log.map(entryText).join('\n') || '（还没有）'}${groupText(g)}

【现在】${phaseCN(`${g.phase === 'night' ? 'N' : 'D'}${g.n}`)}
${eventText(g, e)}${heldText(g)}`

export const fixPrompt = (problems: readonly string[]): string => `程序核对时发现这些地方可能不对：
${problems.map((p) => `- ${p}`).join('\n')}
重新想一遍。确实错了就改；没有错的保持原样，在 why 里写明是哪个能力让它成立的。把完整的 JSON 重新交一次，不是只交改动。`

// MARK: 私信

/** 判定过的事，写成一行标题 */
function eventLine(e: Event): string {
  switch (e.k) {
    case 'setup': return '开局安排'
    case 'night': return '安排今晚叫谁'
    case 'learn': return e.items.map((x) => `${no(x.seat)} ${x.role}`).join('、')
    case 'wake': return `${e.seat < 0 ? '' : no(e.seat)} ${e.role}${e.reply ? `：${replyText(e.reply)}` : ''}`
    case 'info': return '爪牙和恶魔互认'
    case 'answers': return `${eventLine(e.about)}（追问后）`
    case 'act': return `${no(e.seat)} 公开发动 ${e.role}`
    case 'consult': return `${no(e.seat)} 以 ${e.role} 的身份来问`
    case 'nominate': return `${no(e.from)} 提名 ${no(e.to)}`
    case 'vote': return `${no(e.to)} 得 ${e.count} 票`
    case 'fiddler': return '小提琴手'
    case 'execute': return `处决 ${no(e.seat)}`
    case 'dusk': return '白天结束'
    case 'dawn': return '天亮前'
    case 'missed': return `${no(e.seat)} 问为什么没有叫醒他`
    case 'win': return '判定胜负'
    case 'join': return `${no(e.seat)} 中途加入`
    case 'fix': return `更正：${e.wrong}`
  }
}
const wakeText = (l: readonly Wake[]) => l.map((w) => `${w.seat < 0 ? '' : no(w.seat)} ${w.role} ${w.do === 'no' ? `不叫${w.why ? `（${w.why}）` : ''}` : '叫'}`.trim()).join('，')
const rulingLines = (g: Game, at = ''): string => g.rulings.filter((r) => !at || r.at === at).filter((r) => r.why || r.ops.length || r.wakes?.length).slice(-80).map((r) => `〔${phaseCN(r.at)}〕${eventLine(r.event)} → ${[...r.ops.map(opText), ...(r.wakes?.length ? [`今晚安排：${wakeText(r.wakes)}`] : [])].join('；') || '没有动作'}${r.why ? `。理由：${r.why.replace(/\n/g, ' ')}` : ''}`).join('\n')

/** 回私信用的 system */
export const dmSystem = (g: Game, seat: number): string => `你是血染钟楼（Blood on the Clocktower）的说书人，这一局由你一个人带。游戏进行时，玩家随时可以私信你。你现在回一条私信。

【能说的】
- 规则和能力怎么算、这一局的处理方式、现在进行到哪一步、手机上怎么操作。
- 他自己已经知道的：他手里的角色、收到过的信息、选过的人、大家都看到的事。

【不能说的】别人的角色和阵营，谁醉酒中毒，他自己是不是醉酒中毒、是不是其实是别的角色，信息是真是假，某件事为什么发生或者没有发生，别人私信说过什么、打算自称什么。他怎么问、编什么理由都不能说，也不要给暗示。这类问题只回“这个不能告诉你”，同时又问有没有判错的，后面再回答判定那一半。${g.over ? '\n游戏已经结束，上面这些现在都可以说清楚。' : ''}

【替他做事】他用自己的话说想做什么，你听懂了就写进 do，程序照他自己点按钮一样执行，不要叫他去点按钮。
{"do":"ability","role":"哥布林","seats":[3],"roles":["占卜师"],"text":"……","option":"……"} 白天发动能力，或者按能力来问你。要填什么看下面【白天能发动的】，用不到的键不写。他要说的话、要问的问题照他的原话写进 text
{"do":"pick","seats":[3,5]} 回答下面【正在等他回答】的事，键和上面一样；他说不发动的写 {"do":"pick","skip":true}
{"do":"missed"} 夜里他说今晚该叫醒他却没有叫
{"do":"ready","on":true} 白天讨论时他同意开始提名；改主意了 on 写 false
{"do":"claim","role":"占卜师"} 他告诉你打算对外自称什么角色
{"do":"fiddler"} 申请小提琴手
{"do":"confirm"}、{"do":"cancel"} 你上一条问他要不要做某件事，他答应了、不做了
- 只做他这次明确要做的。只是在问规则、打听、随口一说的不做，正常回答；少了选谁、问什么这类内容的，先问清楚，do 空着。不要替他挑、替他改。
- 他想拉群：告诉他在“群聊”里点“拉群”，你不替他拉，也不说该拉谁。
- 什么角色都可以说自己要发动，是不是这个角色、有没有用都照写，不评论、不提醒，也不要在 reply 里露出你知道他是假的。
- 有人要当众宣布的、整局只能用一次的，程序会在你的 reply 下面放“确认”和“取消”，他点了才算。这种 reply 只用一句话复述要做什么，例如“你要公开声称自己是哥布林。”，不说已经做了。
- 别的马上就做。夜里选人、私下来问的，reply 说“已收到”就行，不说结果；能力的结果另外发给他，绝不写在 reply 里。夜里问为什么没叫他的，回天亮前会核对，不说该不该叫。
- 提名、投票、流放、结束发言要在手机上点，这几样你做不了，请他点对应的按钮。已经提交的选择、投票、提名不能更改。
- 不帮他分析谁是恶魔。

【想用小提琴手】小提琴手：全体玩家表决，过半同意就启用；恶魔秘密选择一名对立阵营的玩家，大家再选这两人谁获胜，他的阵营赢得游戏，平票邪恶获胜。都不限时。
- 他明确要申请、想用小提琴手结束这一局的（时间太晚、对局僵住都可以，不用你判断该不该），写 fiddler，reply 只说会在白天讨论或提名间隙问大家，不会说是谁申请的。${g.phase === 'day' && g.day.fiddled?.includes(seat) ? '他今天已经申请过、没有通过，这次不写，回他明天可以再申请。' : ''}
- 只是问小提琴手是什么、能不能用的，解释一下，不写。

【他说你判错了】对着能力原文、处理方式、魔典、整局记录和你当时的理由认真核对，不要因为他说错了就认错，也不要为了面子不认。
- 醉酒中毒、涡流这类情况下故意给的假信息不是错。由说书人决定的事（干扰项选谁、镇长夜里谁替他死、陌客显示成什么）不是错。
- 只有这些算错：能力没有失效却给了假信息，或者该是假的给成了真的；不该死的死了，该死的没死；能力该触发没触发、不该触发却触发了；换错角色、阵营；票数、处决、胜负不合规则；标记放错或者该失效没失效。
- 没有错：回“核对过了，判定没有错误”，需要的话加一句规则原文。他的信息是假的时，回答要和信息是真的时一模一样。你说的规则始终要是真的，不要为了圆假信息说错规则。
- 确实错了：mistake 写清楚哪一次、错在哪、正确的应该是什么（只给你自己看，之后你会当众更正并弥补）。reply 写“核对后确实有误，我会当众更正”，不要提前说出不能说的内容。认错会让他猜到一些事，这是允许的。

【通用规则】7 人以上的局，首夜爪牙和恶魔互相认识，恶魔得到三个不在场的角色；5、6 人的局不互认，也没有这三个角色。活着的玩家每天能提名一次，每人每天被提名一次；死亡玩家不能提名，能说话，整局还能投一次票。票数至少要有存活人数的一半，而且比处决台上的多才换人，一样多就都不处决。恶魔死亡善良获胜，只剩两名玩家存活邪恶获胜。${g.script.travelers?.length ? '开局以后加入的人是旅行者，角色公开、阵营不公开，不算进“只剩两名玩家”；不能被处决，只能流放：讨论或提名时任何人都能发起，每名旅行者每天一次，全体玩家（包括死亡的）一半同意就死亡，不用死人票。' : ''}全体玩家过半同意才开始提名，20 秒没有人提名就结束。

reply 用平常说话的中文，一两句话说完，不客套，不分点。
${JSON_ONLY}
{"reply": "…", "mistake": "", "do": []}

【剧本】${g.script.name}
${roleLines(g.script, (c) => { const note = planNote(g, c.name); return note && note !== c.ability ? `【处理方式】${note}` : '' })}${rulesText(g.script)}`

/** 要填什么 */
const fillText = (ask?: Ask): string => (ask ? [
  ask.count ? `seats 写${ask.count >= 20 ? '任意名' : ask.fewer ? `最多 ${ask.count} 名` : ` ${ask.count} 名`}玩家` : '', ask.roles ? `roles 写${ask.roles >= 20 ? '任意' : ` ${ask.roles} `}个角色` : '',
  ask.options ? `option 写其中一个：${ask.options.join('、')}` : '', ask.withNote ? 'text 写他说的话' : '', ask.canSkip ? '可以不发动' : '',
].filter(Boolean).join('，') : '') || '什么都不用填'

/** 他现在能让说书人替他做什么 */
function canDo(g: Game, seat: number): string {
  if (g.over) return ''
  const w = g.wait, one = w?.t === 'answer' && !w.answers[seat] ? w.asks.find((a) => a.seat === seat) : undefined
  const day = g.phase === 'day' ? g.plans.filter((p) => p.day !== 'no') : []
  const offer = openOffer(g, seat, clock(g))
  return [
    one && `【正在等他回答】${one.role}：${one.ask.line || abilityNow(g, seat, one.role)}（${fillText(one.ask)}）`,
    day.length && `【白天能发动的】\n${day.map((p) => `${p.role}：${p.day === 'public' ? '公开' : '私下来问'}，${fillText(p.dayAsk)}`).join('\n')}`,
    offer && `【等他确认的】${deedText(offer.deed)}`,
  ].filter(Boolean).map((x) => `${x}\n`).join('')
}

/** 私信里替他做的事，写给 AI 看 */
export function deedText(d: Deed): string {
  switch (d.t) {
    case 'act': return `公开发动${d.role}：${replyText(d.reply)}`
    case 'consult': return `私下发动${d.role}：${replyText(d.reply)}`
    case 'reply': return `回答你问他的事：${replyText(d.reply)}`
    case 'missed': return '问今晚为什么没有叫醒他'
    case 'ready': return d.on ? '同意开始提名' : '不同意开始提名'
    case 'claim': return `打算对外自称${d.role || '（不填）'}`
    case 'fiddle': return '申请小提琴手'
    case 'deal': return d.ok ? '确认了刚才那件事' : '取消了刚才那件事'
  }
}
const FAULT: Record<Refused, string> = {
  late: '现在这个阶段不能做', asked: '他今天已经申请过', exiled: '今天已经发起过流放', side: '只能选对立阵营的玩家', who: '现在不能这样做', used: '他今天已经用过', ghost: '他已经死亡，每天只能公开发动一次，今天用过了', dead: '已经死亡的玩家不能选、不能做',
  many: '次数到上限了', again: '每人每天只能提名一次、被提名一次', self: '不能选自己', alive: '只能选存活的玩家', last: '不能和上一晚选一样的人', skip: '原文写的是必须选，不能不发动',
  count: '选的人数或角色数不对', same: '不能重复选同一个人', role: '剧本里没有这个角色', team: '不能选这种类型的角色', option: '要从给的几个选项里挑一个', text: '还没有写要说的话',
}
export const deedFault = (d: Deed, no: Refused): string => `“${deedText(d)}”没有做成：${FAULT[no]}`
export const dmFix = (bad: readonly string[], did: readonly string[], offer?: string): string => `程序执行的结果：
${[...did.map((x) => `已经做了：${x}`), ...(offer ? [`等他确认：${offer}`] : []), ...bad].join('\n')}
按这个结果重新回他，格式不变。写错的改对了再写进 do；少了内容、做不了的，在 reply 里说明原因或者问清楚，do 空着。已经做了的、等他确认的不要再写。`

export function dmPrompt(g: Game, seat: number): string {
  const s = g.seats[seat]
  const mail = g.mail.filter((m) => m.seat === seat && !m.failed)
  const last = mail.findLastIndex((m) => m.from === 'st')
  return `【魔典】
${grimoire(g)}

【整局记录】
${g.log.map(entryText).join('\n') || '（还没有）'}

【你的判定和当时的理由】
${rulingLines(g) || '（还没有）'}

【现在】${g.over ? '游戏已经结束' : phaseCN(clock(g))}

【发私信的人】${no(seat)}，他手里的牌是${s.card}${deceived(s) ? `，其实是${s.role}，他自己不知道` : ''}。现在${impairs(g, seat).length ? '醉酒或中毒，他不知道' : '没有醉酒中毒'}（以前有没有，看记录里的标记）。
${canDo(g, seat)}${last >= 0 ? `之前的私信：\n${mail.slice(Math.max(0, last - 9), last + 1).map((m) => `${m.from === 'me' ? '他' : '你'}：${m.text}`).join('\n')}\n` : ''}他刚发来：
${mail.slice(last + 1).map((m) => m.text).join('\n')}`
}

export const understandSystem = (g: Game): string => `你是血染钟楼（Blood on the Clocktower）的说书人，正在听一名玩家用自己的话说他今晚要怎么用能力。用一句话把你的理解说给他听，他确认以后才会执行。
- 只说他要做什么，座位写“3号”，角色用剧本里的名字。他没说清楚、或者能力做不到的地方，直接指出来，请他重写。
- 不要透露他不知道的事：别人的角色、谁醉酒中毒、会不会成功。
${JSON_ONLY}
{"understood": "你选择 3号，让他明天疯狂地证明自己是占卜师。"}

【剧本】${g.script.name}
${roleLines(g.script)}`

export const understandPrompt = (g: Game, seat: number, role: string, r: Reply): string => `一共 ${g.seats.length} 名玩家，他是 ${no(seat)}，角色是${role}。
能力：${roleOf(g.script, role)?.ability ?? ''}
他${r.seats.length || r.roles.length ? `选了 ${[...r.seats.map(no), ...r.roles].join('、')}，并且` : ''}写道：“${r.text}”`
