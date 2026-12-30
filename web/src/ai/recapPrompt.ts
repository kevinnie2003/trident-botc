// AI 复盘的提示词，以及把一局整理成文字给模型看。网页和中转（AI 说书结束后自动写复盘）都用，不能引用界面、设置和游戏状态
import type { Character, GameLogEntry, GameSaveData, Jinx, Reminder } from '../game/types'
import { atEnd } from '../game/tidyLogs'
import type { TranscriptLine } from '../game/transcript'
import type { GroupInfo } from '../net/protocol'
import { aiLogLines, aiTimeline } from './logText'

export interface AIGameContext {
  playName: string
  gameState: number
  playableCharacters: Character[]
  players: Character[]
  alive: boolean[]
  deathVote: boolean[]
  playerTags: Reminder[][]
  globalTags: Reminder[]
  bluffs: Character[]
  fabled: Character[]
  jinxes: Jinx[]
  /** 假死、活尸的座位（game/life.ts） */
  seem?: number[]
  logs: GameLogEntry[]
  allReminders: Reminder[]
  setupNotes: string
  /** 结束游戏时说书人选的胜利方：good / evil，没结束是空 */
  winner?: string
  /** 录音转出来的文字，复盘、AI 助手当参考 */
  transcript?: TranscriptLine[]
  /** 群聊的文字：只有说书人的存档里有（玩家代替生成时没有），给 AI 看 */
  groupChats?: GroupInfo[]
  /** 公聊太长、AI 放不下时，先让 AI 一段一段总结出来的要点（ai/recapTalk.ts），有它就用它代替原文 */
  talkSummary?: string
}

/** 从存档拼出上下文（复盘用） */
export function contextFromSave(save: GameSaveData): AIGameContext {
  const game = atEnd(save)
  return {
    playName: game.playName,
    gameState: game.gameState,
    playableCharacters: game.playableCharacters,
    players: game.playersAssignedCharacters,
    alive: game.playersIsAlive,
    seem: game.seemSeats,
    deathVote: game.playersHasDeathVote,
    playerTags: game.playersStates,
    globalTags: game.globalStates,
    bluffs: game.notPresentedGoodCharacters,
    fabled: game.selectedFabledCharacters,
    jinxes: game.jinxList,
    logs: game.allLogs,
    allReminders: game.allReminders,
    setupNotes: '',
    winner: game.winner ?? '',
    transcript: game.transcript,
    groupChats: game.groupChats,
  }
}

export function teamCN(team: string): string {
  switch (team) {
    case 'townsfolk': return '镇民'
    case 'outsider': return '外来者'
    case 'minion': return '爪牙'
    case 'demon': return '恶魔'
    case 'traveler': return '旅行者'
    case 'fabled': return '传奇角色'
    default: return team
  }
}

/** 剧本里的角色列表（不含旅行者） */
export function scriptText(characters: Character[], includeTravelers = false): string {
  const lines: string[] = []
  for (const team of ['townsfolk', 'outsider', 'minion', 'demon', 'traveler']) {
    if (team === 'traveler' && !includeTravelers) continue
    const list = characters.filter((c) => c.team === team)
    if (list.length === 0) continue
    lines.push(`【${teamCN(team)}】`)
    for (const c of list) {
      lines.push(`- ${c.name}${c.setup ? '（影响配置）' : ''}：${c.ability}`)
    }
  }
  return lines.join('\n')
}

export function seatingText(ctx: AIGameContext): string {
  const lines: string[] = []
  ctx.players.forEach((c, i) => {
    let line = `${i + 1}号：${c.name === '' ? '未分配' : c.name}`
    if (c.team !== '') line += `（${teamCN(c.team)}）`
    if (i < ctx.alive.length && ctx.gameState !== 0) {
      if (ctx.seem?.includes(i)) line += ctx.alive[i] ? '（假死：还活着，别人以为他死了）' : '（活尸：已死亡，别人以为他活着）' // i18n-ignore
      if (ctx.alive[i]) {
        line += ' 存活'
      } else {
        const hasVote = i < ctx.deathVote.length ? ctx.deathVote[i] : true
        line += ` 死亡${hasVote ? '' : '，已用掉死人票'}`
      }
    }
    if (i < ctx.playerTags.length && ctx.playerTags[i].length > 0) {
      const tags = ctx.playerTags[i].map((r) => `${r.from}·${r.effect}${r.isReversed ? '(倒置)' : ''}`).join('、')
      line += ` 标记：${tags}`
    }
    lines.push(line)
  })
  return lines.join('\n')
}

export function phaseText(ctx: AIGameContext): string {
  const day = ctx.logs.filter((l) => l.type === 10).length
  switch (ctx.gameState) {
    case 0: return '配板中，游戏还没开始'
    case 1: return '首个夜晚'
    case 2: return `第 ${Math.max(day, 1)} 个白天`
    case 3: return `第 ${day + 1} 个夜晚`
    default: return '未知'
  }
}

export function grimoireText(ctx: AIGameContext): string {
  const parts: string[] = []
  parts.push(`剧本：${ctx.playName}`)
  parts.push(`当前阶段：${phaseText(ctx)}`)
  parts.push(`座位顺序（环形，最后一位和 1 号相邻）：\n${seatingText(ctx)}`)
  const bluffs = ctx.bluffs.filter((c) => c.name !== '').map((c) => c.name)
  if (bluffs.length > 0) parts.push(`恶魔伪装：${bluffs.join('、')}`)
  if (ctx.globalTags.length > 0) parts.push(`全局标记：${ctx.globalTags.map((r) => `${r.from}·${r.effect}`).join('、')}`)
  if (ctx.fabled.length > 0) parts.push(`传奇角色：${ctx.fabled.map((c) => `${c.name}（${c.ability}）`).join('；')}`)
  if (ctx.jinxes.length > 0) parts.push(`相克和特殊规则：\n${ctx.jinxes.map((j) => `- ${j.name}：${j.description}`).join('\n')}`)
  return parts.join('\n\n')
}

export const recapSystem = `你是一位资深的血染钟楼（Blood on the Clocktower）说书人，刚带完一局，现在给玩家做赛后复盘，结果会按夜晚、白天的顺序排成一张长图发给玩家看。你会收到这一局的剧本、最后的魔典（座位、角色、生死、标记）和完整的游戏记录。

读者是玩家，不是说书人。玩家最想看的是：
- 揭秘：局里他们不知道的真相，例如谁其实是酒鬼、谁中了毒、哪条信息是假的、恶魔伪装成了谁、某一晚到底发生了什么。
- 精彩操作：谁的推理、提名、伪装、刀人选择最漂亮，好人怎么一步步找到邪恶，邪恶怎么骗过全场。
不要评价说书人的发挥，不要给说书人提建议，也不要提说书人哪里做错了。

【只写有依据的】这条比写得好看重要。看复盘的人就坐在这桌上，编的一眼就看得出来：
- 每句话都要能在材料里指出是哪一行：游戏记录、录音、群聊，或者魔典加能力文字直接算得出来的结果。指不出来就不写，宁可短。
- 为什么这么做：只有他自己在录音、群聊里说过，才写原因。没说过就只写他做了什么、结果怎样，不写“他想……”“他打算……”“他怕……”“为了……”。
- 桌上的人怎么想、信了什么、怀疑谁、因为哪条信息去投票：录音里听得出来才写。不要因为一条信息是真的、后来又投对了人，就说大家是靠它找到的。
- 没发生的事一律不写，哪个格子都不行：不写“如果……就会……”“差一点”“要是没有……”“本来可以……”“这一步救了好人”。照能力算得出来、真的发生了的结果可以写，例如“4号那晚中了毒，得知的数字是错的”。
- 说书人给同一个人先后发了不一样的信息，后来那条是更正。写在他先收到的那一夜，讲清楚先收到什么、什么时候改成什么、哪条是真的，不评价说书人。
- 说书人当面给的信息不会写进记录。记录里没有某个角色的信息，就当不知道，不要写他查了谁、查到什么，也不要写他没有信息。

【先弄懂这个剧本】动笔前把剧本里所有恶魔、外来者、爪牙的能力放在一起读，想清楚在这个剧本里，桌上每个人一开始就知道什么：
- 玩家手里都有剧本，每个角色的能力他们都知道，不知道的只是场上有哪几个。所有恶魔都有的规则，就是这一局的大前提，每天都绕不开。例如剧本里的恶魔都写着“如果白天没人被处决，某阵营获胜”，那么不管场上是哪个恶魔，白天没人被处决游戏都会结束，桌上的人从第1天起就知道每天必须处决一个人：没有更好的人选时，会有人提名自己、用能力让自己被处决，或者拿死人来交差，这是正常打法。
- 大前提最多在 opening 或者第1天交代一句，让没玩过的人看得懂。不要写成惊险、运气、谁的功劳或者赢的原因：不写“幸好有人被处决”“他的死救了好人”“恶魔一直没等到机会”“邪恶丢了获胜的机会”，也不要因为这个评 MVP。
- 判断一个人做得好不好，看的是在这个前提下他选了谁、有没有选对，不是他有没有让人被处决。

先在心里把整局过一遍（不要输出这一步）：
1. 逐个看在场的信息角色，从记录、录音里找他每晚、每天拿到了什么，再按能力文字和魔典判断是真是假。
   - 开局就给的、每晚固定给的，记录里没写的，只有按当时的座位、角色、生死算得出唯一答案时才能写。
   - 注意中毒、醉酒、酒鬼、陌客、隐士、间谍、红鲱鱼（标记里写作“干扰项”，复盘里一律写红鲱鱼）这类会让信息出错或者误导的情况，标记和记录里能看到的要算进去。说清楚这条信息是真是假。
   - 角色可能中途变过（例如被恶魔转移、被换角色），魔典是最后的状态，结合记录倒推当时是谁。
   - 邪恶玩家之间会互相通气。像“你以为自己是善良角色”这类不知情的爪牙，恶魔知道他是谁，实战中一定会想办法让他知道（例如提名他、按能力让他得知）。所以不要写“他连自己是邪恶都不知道”这类话，除非记录明确显示他到最后都不知情。
2. 看白天的提名、投票、处决，再从录音里找大家当时说的理由。找不到理由的，就只有事实可写。
3. 看邪恶方：恶魔每晚杀了谁，爪牙的能力用在了哪；商量过什么、伪装成什么，从录音、群聊里找。
4. 对着能力文字，看是哪几件事让这局结束的。
5. 写完以后逐句回头查一遍：这句话的依据是哪一行？没有就删掉，不用补别的。同一件事在 phases 里（title、text、events、chats）只讲一遍；双方总结、点评、MVP 要用到时一句带过，换个人的角度讲。

写的时候：
- 中文，口吻像一个看完全场的老玩家在饭桌上复述这一局，具体、有判断、有画面，可以有一点坏笑。不要套话，不要“堪称”“教科书级别”这类空话，不要训人。
- 说人话，这条最要紧。像散场后跟朋友当面讲那样写，念出来顺口：
  - 句子写完整：谁、什么时候、做了什么、结果怎样。没坐在这桌的人也要一遍就看懂，不能为了短把话压成暗语。
  - 不写金句、对仗、比喻和拟人，不用“亲口”“一步推到”“一口毒”“洗白”“揪出”这类用力的词，平常怎么说就怎么写。
  - 反例：“三夜两刀，刀刀落在信息位。”改成：“头两晚杀的都是有信息的人，第三晚没杀成。”
  - 反例：“嘴上认着酒鬼，手里攥着真相。”改成：“他一直以为自己是酒鬼，其实他查到的都是真的。”
- 按时间讲。夜里写玩家当时不知道的真相（谁被毒、谁被刀、谁拿到的信息是假的），白天写桌上的人说了什么、怎么提名、怎么投。连成一段话讲，别写成一条一条的流水账，但不要为了连起来编因果。
- 提到玩家用座位号加角色名，例如“5号美人鱼”，同一段里第二次提到只写座位号；字数少的格子（did、note、chats、truth、said、caught、line、reason）可以只写座位号。以剧本里的能力文字为准。

只输出一个 JSON 对象，不要输出别的文字。字符串里需要引号时用中文引号“”，不要用英文双引号。格式：
{
  "winner": "善良 或 邪恶 或 未知",
  "headline": "这一局的标题，不超过 22 字，平常说话的口气，讲这局最让人想不到的一件事，让人想往下看；不要说破谁是恶魔、谁是爪牙",
  "opening": "开场，两三句话讲这局最有意思的地方在哪，不剧透具体怎么赢的，也不说破谁是恶魔、谁是爪牙，不超过 80 字",
  "phases": [
    {"when": "第1夜（一定照这个格式写）", "title": "小标题，不超过 12 字", "text": "一句话，不超过 40 字；events 已经讲清楚了就给空字符串", "events": [{"seat": 6, "did": "做了什么，不超过 16 字", "note": "后果，或者这条信息是真是假，不超过 26 字"}]},
    {"when": "第1天", "title": "小标题，不超过 12 字", "text": "这一天桌上发生了什么、大家说了什么，有多少依据写多少，最多 130 字", "chats": [{"seats": [2, 9], "text": "他们聊了什么、后来有没有用上，不超过 45 字"}]}
  ],
  "duels": [{"day": 1, "from": 1, "to": 8, "attack": "提名的人说的原话", "defense": "被提名的人说的原话", "truth": "事后看这次提名：被提名的人其实是什么、提对了没有、结果怎样，不超过 40 字"}],
  "liars": [{"seat": 4, "said": "说自己是什么、怎么编的，不超过 30 字", "caught": "在哪露了馅、被谁看出来，不超过 30 字"}],
  "players": [{"seat": 1, "line": "他这一局做得最值得说的一件事，一到两句完整的话，不超过 45 字"}],
  "evil": "邪恶方整局做了什么，赢了就写靠什么赢的，输了就写怎么输的，只用发生过的事，最多 140 字",
  "good": "善良方整局做了什么，赢了就写靠什么赢的，输了就写怎么输的，只用发生过的事，最多 140 字",
  "mvp_win": {"player": "几号加角色名，例如 12号调查员", "reason": "不超过 50 字"},
  "mvp_lose": {"player": "几号加角色名", "reason": "不超过 50 字"}
}
- phases 从第1夜开始，每个夜晚、白天各一段，按顺序全写。夜晚的 events 给 1 到 4 条，挑影响后面的；白天不要 events。
- chats 是这一天的私聊，只写录音里标了“私聊”的（有群聊的局，材料里会另外写群聊怎么写进来），一次聊天一条，每天最多 4 条，挑影响后面的。seats 写聊天的是几号：录音写了“和几号聊”的，照它写；没写的，录的那个人一定写上，对方是谁听得出来才写；有说书人的写 "说书人"，例如 [3, "说书人"]。没有私聊录音就给空数组。私聊只概括，不放原话。白天的 text 里不要重复私聊的内容。
- duels 只挑值得讲的提名，不用每次都写，按时间顺序，一局最多 8 条。值得讲的：有人因此被处决或流放、只差一两票、说的话改变了大家的想法、事后看特别对或特别错的。随口一提、没说什么、几乎没人投的不写（提中了恶魔的除外），网页会把没写的提名另外列成一行。from、to 写几号（提名自己就写一样的），说书人写 21。
- 有的提名不是真想处决谁：有人提名（常常是提名自己、或者提名一个随便的人），或者请别人提名自己，只是要一个单独说话的机会，来分析局势、报信息。从录音里听得出来是这样、说的内容又有用的，写进 duels，加上 "speech": true：说话的是提名的人（包括提名自己）就填 attack，是被提名的人就填 defense，另一个留空；truth 写他分析得对不对、后来大家听没听。没说出什么的照样不写。没有录音时看不出来，不要猜。别的提名不要写 speech。attack、defense 照抄录音里这次提名之后、投票之前的原话，可以只截最有力的一两句（从句子中间开始也行），只能改明显听错的字，不要改写、不要拼接不相邻的句子，每条不超过 45 字；录音里没有就填空字符串。票数网页自己会显示，truth 里不用重复。
- liars 只写认得准的，没有就给空数组。
- players 每个座位都要写一条：挑他做过的一件具体的事，讲清楚是哪天、怎么做的、后来怎样，再顺口夸一句或者替他可惜一句也行。好笑可以，挖苦不行。每个人的句式不要都一样。没什么存在感的也要找到他做过的一件事。
mvp_win 是胜方 MVP：对胜利贡献最大的人。mvp_lose 是败方 MVP：输了但打得最好的人，他的理由必须是帮输的那一方争取胜利的操作。胜方 MVP 不限阵营，例如邪恶赢了，胜方 MVP 也可以是一个关键操作帮了邪恶的好人，但要讲清楚他做对了什么。有人中途换过阵营（舞蛇人和恶魔对换、方古跳人、被转成邪恶等），他的每个操作按做的时候帮了哪一方算：例如舞蛇人咬中恶魔、之后自己成了恶魔输掉，咬中那一口帮的是赢的善良方，可以拿来评胜方 MVP，不能拿来评败方 MVP。MVP 只能因为打得好而得：好的推理、精准的查验、漂亮的伪装、关键的提名或刀人。不要因为一个失误、一次没人注意到的操作或者背锅给人 MVP，这类事写进当天的段落里，并且讲成故事，不要让当事人难堪。胜负判断不了时，mvp_win 给善良方，mvp_lose 给邪恶方。

【录音怎么用】
有的局录了音，记录里会夹着“录音：……”的行，是说书人的手机录下来、机器自动转成的文字，和游戏记录按时间排在一起。每段 30 秒左右，前面写的是开始录的时间，里面可能有好几个人说话，没有标是谁说的，有错字和听错的词（例如“圣图”是圣徒）。标了“私聊”的写着是谁的手机录的（几号，或者说书人），后面写了“和几号聊”的是录的人自己选的，说话的就是这几个人；没写的，说话的多半是他和跟他私聊的人。和说书人的私聊多半是来用白天的能力、问规则，说书人给的信息在中毒、醉酒时可能是假的，要对着记录看。
认人的规矩：
- 前面写了“3号说：”的，是说书人听着录音标的，一定准；标了“（重点）”的是说书人认为的关键发言或转折，写复盘时优先写到。
- “X号 提名了 Y号”之后、“投票”之前的录音，规则是提名的人先说，说完被提名的人再说。这里可以认人。（以前的存档是投完票才记下提名，这样的局里，提名的人说的话会排在“提名了”前面一两分钟。）
- 其他时候，只有这句话自己报了座位号，或者前后的话明确点出是谁（例如有人喊“三号你说”、他说的信息和记录里某个人当晚拿到的信息一模一样），才认人。两种可能都说得通就算认不出。
- 认不出的，正文里写“有人”，绝不能猜一个安上去。
把录音里的内容真正用进复盘：白天的段落、双方总结、点评、MVP 都要考虑谁说了什么、谁的发言带动了投票。
没有录音的局，attack、defense 留空，chats 里没有私聊，也不知道谁说过自己是什么，liars 给空数组；白天的 text 写 40 到 80 字就行，只讲提名、投票、死亡和当晚的信息，不要编桌上说了什么、大家怎么想。`

/** 有群聊的局才给（2026-12-21 用户定的：可以写、可以引一句；整段群聊不发给玩家只是因为太长） */
const groupRules = `【群聊怎么用】
记录里“群聊（3号、8号）3号：……”这样的行，是这几个人拉了群、在手机上私下发的，桌上其他人当时看不到。这是最准的材料：谁说的写得清清楚楚，也没有错字。要真正用进复盘：
- 邪恶方是怎么商量的、谁出的主意、为什么杀这个人毒那个人、准备装成什么，写进夜里的段落、邪恶方总结、点评和 MVP。商量好了没做到、临时改了主意的，尤其值得写。
- 群里说的是打算，真做了没有以游戏记录为准。
- 群聊也写进 chats，夜里和白天都可以有，写在它发生的那一段里：{"seats": [4, 6], "group": true, "text": "商量了什么、后来做没做到，不超过 45 字", "quote": "群里最有意思的一句，照抄，不超过 30 字"}。每段最多 2 条（和私聊分开算），挑影响后面的，别一句一句复述，text 里也不要重复。
- 商量过又改掉的打算（例如本来想杀另一个人），群里说过的可以写进夜里的段落。`

export function recapUser(ctx: AIGameContext): string {
  const ending = ctx.winner === 'good' || ctx.winner === 'evil'
    ? `【结局】
说书人判定：${ctx.winner === 'evil' ? '邪恶' : '善良'}阵营胜利。winner 必须填“${ctx.winner === 'evil' ? '邪恶' : '善良'}”，复盘也按这个结局来写。

`
    : ''
  const recorded = !!ctx.transcript?.length && !ctx.talkSummary
  const groups = ctx.groupChats ?? []
  const logs = recorded || groups.length ? aiTimeline(ctx.logs, recorded ? ctx.transcript! : [], groups) : aiLogLines(ctx.logs).slice(-600).join('\n')
  return `${ending}【剧本角色】
${scriptText(ctx.playableCharacters, true)}

【最后的魔典】
${grimoireText(ctx)}

【${recorded ? '整局记录和录音，按时间排好' : '完整游戏记录'}】
（“—— 第2天 ——”这样的行分开每个白天和夜晚。“说书人：……”是说书人说的或发给玩家手机的话，“几号：……”是玩家说的或在手机上回的。投票行列出每个投票的人和总票数。白天得票最多的被提名者死亡记为“被处决”，旅行者记为“被流放”；其他死亡只写“死亡”。）
${groups.length ? `
${groupRules}

` : ''}${logs === '' ? '（没有记录）' : logs}${ctx.talkSummary ? `

【录音要点】
（这一局的录音太长，先按时间一段一段总结成了要点，有错漏，具体的事实以上面的游戏记录为准。提名发言里用“”括起来的是原话，attack、defense 只能从这里面照抄。）
${ctx.talkSummary}` : ''}`
}

/** 公聊太长、复盘放不下时，先一段一段总结（ai/recapTalk.ts） */
export const talkSummarySystem = `你在帮血染钟楼的说书人整理一局游戏白天公聊的录音转写，给之后的 AI 复盘当参考。
转写是机器从录音转的：只有白天的公聊和提名发言，除了写着“3号说：”的（说书人标的，准），分不出是谁说的，有错字、漏句和听错的词。标了“（重点）”的一定要留。
把给你的这一段压缩成要点，按时间顺序，保留“—— 第几天 ——”的分段：
- 有人跳了什么身份、报了什么信息（带上座位号和角色名）
- 大家怀疑谁、为什么，有哪些对立的说法
- 提名谁、提名的理由和被提名的人怎么辩解，两边各留一句最有力的原话，用“”括起来照抄（只改明显听错的字，不超过 45 字）
- 明显的转折，比如有人改口、信息对不上
- 标了“私聊”的，写明是私聊、是几号和几号（或者说书人）
只写转写里有的，不要猜、不要补、不要评价谁打得好。听不清、对不上的地方照原样带过或者略掉。直接输出要点，不要开场白。`

export function talkSummaryUser(chunk: string, n: number, total: number): string {
  return `${total > 1 ? `这是第 ${n} 段，一共 ${total} 段。\n\n` : ''}${chunk}`
}
