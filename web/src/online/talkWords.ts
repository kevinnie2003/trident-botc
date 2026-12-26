// 录音转文字、AI 校对录音（ai/talkFix.ts）共用的词表：桌上常说的词、玩家昵称、这局的角色名和它们的简称。
// 不给的话会听成同音字：“送葬”听成“宋藏”，“上处决台”听成“上台主角”，“异端分子”听成“一袋份子”

/** 桌上常说的词。好认的（投票、好人、信息）不写，名额留给会听错的 */
const TERMS = ['提名', '处决', '上处决台', '未过半', '平票', '弃票', '死人票', '流放', '跳身份', '对跳', '刀口', '自刀', '平安夜', '首夜', '大狼', '红方', '蓝方', '板子', '镇民', '外来者', '爪牙', '恶魔', '旅行者', '中毒', '醉酒', '说书人', '私聊'] // i18n-ignore 要和录音同一种语言

/** 口头上会省掉的词尾：“送葬者”说“送葬”，“堤丰之首”说“堤丰”。长的写在前面 */
const TAILS = ['驾驶员', '少年', '分子', '之首', '女郎', '女孩', '者', '师', '人'] // i18n-ignore 比较的是角色名

/** 一个角色口头上的简称，没有就是空的 */
export function shortName(name: string): string {
  const tail = TAILS.find((x) => name.endsWith(x) && name.length - x.length >= 2)
  return tail ? name.slice(0, -tail.length) : ''
}

/** OpenAI 不收尖括号和换行，带了整个请求被拒 */
const clean = (x: string) => x.replace(/[<>\r\n]/g, ' ').trim()

export interface TalkVocabulary { terms: string[]; names: string[]; roles: string[] }

/** 角色名、昵称、常说的词。en 是英文界面：常说的词是中文的，不给 */
export function talkVocabulary(o: { roles: string[]; names: string[]; en: boolean }): TalkVocabulary {
  const roles = [...new Set(o.roles.map(clean).filter(Boolean))]
  // 没起昵称的叫“玩家”“3号”，不算
  const names = [...new Set(o.names.map(clean))].filter((x) => x.length > 1 && !/^(玩家\s*\d*|[\d\s]+号?|player\s*\d*)$/i.test(x)) // i18n-ignore 比较的是昵称
  return { terms: o.en ? [] : TERMS, names, roles }
}

/** 交给转文字的提示词，最多 max 个。角色名放最后、超了先扔前面的：Whisper 只认提示的末尾一段 */
export function talkWords(v: TalkVocabulary, max = 100): string[] {
  const shorts = v.roles.map(shortName).filter(Boolean)
  return [...new Set([...v.terms, ...v.names, ...shorts, ...v.roles])].slice(-max)
}

/** 给 GPT 的说明。不写例句：没人说话时它会把例句当成录音里说的写出来，凭空多一次投票 */
export const talkPrompt = (en: boolean): string => en ? '' : '这是线下桌游《血染钟楼》的现场录音，十几个人围坐着用普通话讨论，常有人抢话、离得远。玩家用座位号称呼彼此，比如1号、12号，说自己是什么角色、昨晚得到什么信息、该提名谁；说书人主持提名、数票、宣布处决。人数、座位号、票数写阿拉伯数字。只写录音里真的说了的话。' // i18n-ignore 给 GPT 的提示，要和录音同一种语言
