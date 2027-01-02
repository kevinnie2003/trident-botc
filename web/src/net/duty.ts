// 每个角色夜里说书人该做什么：剧本库里的角色逐条读能力原文写下来的（tools/duties/），按能力原文找，同名但改过能力的不会混。
// 没有写过的（新的原创角色、英文剧本）照旧按规则猜（guessChoose.ts）。说书人的夜晚顺序和 AI 说书都用这一份
import { ANY_COUNT, chooseTeamLabel, chooseWhat, CHOOSE_TEAMS, type ChooseSettings, type Mark } from './choose'
import { guessChoose } from './guessChoose'
import { t } from '../i18n/core'

/** 还要告诉谁、由谁来选 */
export type DutyWho = 'demon' | 'minions' | 'evil' | 'good' | 'picked' | 'first' | 'second' | 'beside' | 'any' | 'all'
export type DutyStep =
  | { k: 'when'; text: string }
  | { k: 'ask'; ask: ChooseSettings; of?: DutyWho; /** 这几个人一起决定：发投票（net/ballot.ts） */ together?: boolean }
  | { k: 'mark'; effects: string[] }
  | { k: 'info'; text: string }
  | { k: 'book' }
  | { k: 'tell'; who: DutyWho; text: string }
  | { k: 'decide'; text: string }
  | { k: 'rest' }
export interface Duty { first?: DutyStep[]; other?: DutyStep[]; day?: DutyStep[]; risk?: string }
/** 角色卡上和这件事有关的几样 */
export interface DutyCard { ability: string; firstNightReminder?: string; otherNightReminder?: string }

let data: Readonly<Record<string, string>> = {}
const read = new Map<string, Duty>()
/** 装上数据（duties.json）：网页上进魔典后才下载，中转启动时就有 */
export function setDuties(d: Readonly<Record<string, string>>) { data = d; read.clear() }

const SAME_WORDS = [['妳', '你'], ['她', '他'], ['该玩家', '他'], ['如果', ''], ['当做', '当作'], ['能够', '能'], ['询问', '拜访'], ['发动', '使用']] // i18n-ignore
/** 能力原文的编号：去掉空格、标点和不影响意思的虚字再算。剧本作者常把官方能力换几个字（“该玩家”“他”，“当你死亡时”“如果你死亡”），算同一条 */
export function abilityKey(ability: string): string {
  /* i18n-ignore-start */
  let s = ability.normalize('NFKC').replace(/[\s，。、；：！？“”‘’\x22\x27()【】[\],.;:!?·…—-]+/g, '')
  for (const [a, b] of SAME_WORDS) s = s.replaceAll(a, b)
  s = s.replace(/[的了会在时将即则就并且然后也便当若该地得]/g, '')
  /* i18n-ignore-end */
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}

/* i18n-ignore-start */
const WHO: Record<string, DutyWho> = { 恶魔: 'demon', 爪牙: 'minions', 邪恶: 'evil', 好人: 'good', 选中: 'picked', 选中1: 'first', 选中2: 'second', 邻座: 'beside', 任意: 'any', 所有人: 'all' }
const TEAM: Record<string, (typeof CHOOSE_TEAMS)[number]> = { 民: 'townsfolk', 外: 'outsider', 爪: 'minion', 恶: 'demon' }
const blank = (): ChooseSettings => ({ count: 0, roles: 0, fewer: false, oneEach: false, notSelf: false, aliveOnly: false, deadOnly: false, notLast: false, notUsed: false, canSkip: false, withNote: false })

/** “人1 活 非己 谁:恶魔”→ 让他选的设置 */
function readAsk(v: string): { ask: ChooseSettings; of?: DutyWho; together?: boolean } {
  const ask = blank()
  let of: DutyWho | undefined, together = false
  for (const x of v.match(/选\[[^\]]+\]|\S+/g) ?? []) {
    const people = /^人(\d+)$/.exec(x), roles = /^角(\d+)(?:\(([^)]+)\))?$/.exec(x), options = /^选\[([^\]]+)\]$/.exec(x)
    if (people) ask.count = +people[1]
    else if (roles) {
      ask.roles = +roles[1]
      const teams = [...(roles[2] ?? '')].map((c) => TEAM[c]).filter(Boolean)
      if (teams.length && teams.length < CHOOSE_TEAMS.length) ask.roleTeams = CHOOSE_TEAMS.filter((c) => teams.includes(c))
    } else if (options) ask.options = options[1].split('/').map((o) => o.trim()).filter(Boolean)
    else if (x === '数') ask.options = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
    else if (x === '字') ask.withNote = true
    else if (x === '少') ask.fewer = true
    else if (x === '各类') ask.oneEach = true
    else if (x === '非己') ask.notSelf = true
    else if (x === '活') ask.aliveOnly = true
    else if (x === '死') ask.deadOnly = true
    else if (x === '≠昨') ask.notLast = true
    else if (x === '≠前') ask.notUsed = true
    else if (x === '可不') ask.canSkip = true
    else if (x === '一起') together = true
    else if (x.startsWith('谁:')) of = WHO[x.slice(2)]
  }
  if ((ask.count ?? 0) >= ANY_COUNT || (ask.roles ?? 0) >= ANY_COUNT) ask.fewer = true
  return { ask, ...(of ? { of } : {}), ...(together ? { together } : {}) }
}

function readSteps(body: string, guess: () => ChooseSettings): DutyStep[] {
  return body.split(';').map((x) => x.trim()).filter(Boolean).flatMap((s): DutyStep[] => {
    if (s === '=') return [{ k: 'ask', ask: guess() }]
    if (s === '魔典') return [{ k: 'book' }]
    if (s === '不叫') return [{ k: 'rest' }]
    const [, k, v] = /^(若|问|标|知|告|断) ([\s\S]+)$/.exec(s) ?? []
    if (k === '若') return [{ k: 'when', text: v }]
    if (k === '问') return [{ k: 'ask', ...readAsk(v) }]
    if (k === '标') return [{ k: 'mark', effects: v === '无' ? [] : v.split(/[,，/、]/).map((x) => x.trim()).filter(Boolean) }]
    if (k === '知') return [{ k: 'info', text: v.replaceAll('⏎', '\n') }]
    if (k === '断') return [{ k: 'decide', text: v }]
    if (k === '告') { const at = v.indexOf(':'), who = WHO[v.slice(0, at)]; return who ? [{ k: 'tell', who, text: v.slice(at + 1).replaceAll('⏎', '\n') }] : [] }
    return []
  })
}

/** 读一条：“首[..] 他[..] 昼[..] 险[..]”，方括号里还会有“选[左/右]” */
export function readDuty(spec: string, c: DutyCard): Duty {
  const part: Record<string, string> = {}
  for (let p = 0; p < spec.length;) {
    const m = /^\s*([首他昼险])\[/.exec(spec.slice(p))
    if (!m) break
    let end = p + m[0].length, deep = 1
    const from = end
    for (; end < spec.length && deep; end++) deep += spec[end] === '[' ? 1 : spec[end] === ']' ? -1 : 0
    part[m[1]] = spec.slice(from, end - 1).trim()
    p = end
  }
  if (part.他 === '同') part.他 = part.首 ?? ''
  const night = (body: string | undefined, first: boolean) => (body ? readSteps(body, () => guessChoose(c.ability, (first ? c.firstNightReminder : c.otherNightReminder) ?? '', first)) : undefined)
  const first = night(part.首, true), other = night(part.他, false), day = part.昼 ? readSteps(part.昼, blank) : undefined
  return { ...(first ? { first } : {}), ...(other ? { other } : {}), ...(day ? { day } : {}), ...(part.险 ? { risk: part.险 } : {}) }
}

/* i18n-ignore-end */

export function dutyOf(c: DutyCard | undefined): Duty | undefined {
  if (!c?.ability) return undefined
  const key = abilityKey(c.ability), spec = Object.hasOwn(data, key) ? data[key] : undefined
  if (!spec) return undefined
  // 同一条能力的夜晚提示可能不一样，“照猜的来”的那几种会跟着变
  const id = `${key}|${c.firstNightReminder ?? ''}|${c.otherNightReminder ?? ''}`
  let d = read.get(id)
  if (!d) read.set(id, d = readDuty(spec.slice(spec.indexOf('|') + 1), c))
  return d
}
/** 写过这个角色、但这一夜没有他的事：不用叫，也不去猜 */
const REST: DutyStep[] = [{ k: 'rest' }]
export const nightDuty = (c: DutyCard | undefined, first: boolean): DutyStep[] => { const d = dutyOf(c); return d ? d[first ? 'first' : 'other'] ?? REST : [] }

/** 写好的标记：有就照它的，没有（undefined）就照规则认 */
export function dutyMarks(steps: readonly DutyStep[], effects: readonly string[]): Mark[] | undefined {
  const mark = steps.find((s) => s.k === 'mark')
  return mark && mark.effects.flatMap((x) => {
    const one = /\((?:一|(\d))\)$/.exec(x), effect = x.replace(/\((?:一|\d)\)$/, '') // i18n-ignore 数据里的写法
    return effects.includes(effect) ? [{ effect, ...(one ? (one[1] ? { pick: +one[1] - 1 } : { one: true }) : {}) }] : []
  })
}

// MARK: 信息模板

/** 信息里的空：玩家、角色（限定类型）、数字、几个里挑一个、自己打字 */
export type Slot = { k: 'seat' | 'role' | 'number' | 'text'; many?: boolean; teams?: string[] } | { k: 'pick'; options: string[]; of: 'has' | 'is' | 'side' | 'team' | 'other' }
export type Piece = string | { raw: string; slot: Slot }

/** 把“{人}或{人}：{角外}”拆开。{我}、{选中}、{选中角} 知道的先填上，不知道的当作要填的空 */
export function readTemplate(text: string, known: { me?: number; picked?: readonly number[]; roles?: readonly string[] } = {}): Piece[] {
  const seat = (i: number) => t('{n}号', { n: i + 1 })
  return text.split(/(\{[^{}]+\})/).filter((x) => x !== '').map((raw): Piece => {
    if (!raw.startsWith('{')) return raw
    const many = raw.endsWith('*}'), name = raw.slice(1, many ? -2 : -1)
    const slot = (s: Slot): Piece => ({ raw, slot: many && s.k !== 'pick' ? { ...s, many } : s })
    /* i18n-ignore-start */
    if (name === '我') return known.me === undefined ? slot({ k: 'seat' }) : seat(known.me)
    if (name === '选中') return known.picked?.length ? known.picked.map(seat).join(t('、')) : slot({ k: 'seat' })
    if (name === '选中1' || name === '选中2') { const i = known.picked?.[+name[2] - 1]; return i === undefined ? slot({ k: 'seat' }) : seat(i) }
    if (name === '选中角') return known.roles?.length ? known.roles.join(t('、')) : slot({ k: 'role' })
    if (name === '人') return slot({ k: 'seat' })
    if (name === '数') return slot({ k: 'number' })
    if (name === '有无') return slot({ k: 'pick', of: 'has', options: [t('有'), t('没有')] })
    if (name === '是否') return slot({ k: 'pick', of: 'is', options: [t('是'), t('不是')] })
    if (name === '阵营') return slot({ k: 'pick', of: 'side', options: [t('善良'), t('邪恶')] })
    if (name === '类型') return slot({ k: 'pick', of: 'team', options: CHOOSE_TEAMS.map(chooseTeamLabel) })
    if (name.startsWith('选:')) return slot({ k: 'pick', of: 'other', options: name.slice(2).split('/').map((x) => x.trim()).filter(Boolean) })
    if (name.startsWith('角')) {
      const k = name.slice(1), teams = k === '善' ? ['townsfolk', 'outsider'] : k === '邪' ? ['minion', 'demon'] : TEAM[k] ? [TEAM[k]] : undefined
      return slot({ k: 'role', ...(teams ? { teams } : {}) })
    }
    /* i18n-ignore-end */
    return slot({ k: 'text' })
  })
}
export const isBlank = (p: Piece): p is Exclude<Piece, string> => typeof p !== 'string'

// MARK: 写给 AI 说书看的

/* i18n-ignore-start */
const WHO_ZH: Record<DutyWho, string> = { demon: '恶魔', minions: '爪牙', evil: '邪恶玩家', good: '一名善良玩家（你挑）', picked: '被选的玩家', first: '选的第一名玩家', second: '选的第二名玩家', beside: '邻座', any: '相关的那名玩家（你定）', all: '所有人' }
const SLOT_ZH: Record<string, string> = { '{有无}': '有/没有', '{是否}': '是/不是', '{阵营}': '善良/邪恶', '{类型}': '角色类型', '{人}': 'X号', '{人*}': '几个座位号', '{数}': '数字', '{我}': '他的座位号', '{选中}': '被选的座位号', '{选中角}': '他选的角色', '{字}': '你写的内容' }
const plain = (text: string) => text.replace(/\{[^{}]+\}/g, (x) => SLOT_ZH[x] ?? (x.startsWith('{选:') ? x.slice(3, -1) : ({ 民: '镇民角色', 外: '外来者角色', 爪: '爪牙角色', 恶: '恶魔角色', 善: '善良角色', 邪: '邪恶角色' } as Record<string, string>)[x[2]] ?? '角色')).replaceAll('\n', ' ')
const askZh = ({ ask, of, together }: Extract<DutyStep, { k: 'ask' }>) => {
  const what = [chooseWhat(ask), ask.options ? `从“${ask.options.length > 6 ? '一个数字' : ask.options.join('/')}”里选` : '', ask.withNote && !ask.count && !ask.roles ? '打字回答' : ''].filter(Boolean).join('，')
  const limit = [ask.roleTeams && `只能是${ask.roleTeams.map(chooseTeamLabel).join('、')}`, ask.notSelf && '不能选自己', ask.aliveOnly && '只能选活着的', ask.deadOnly && '只能选死了的', ask.notLast && '不能和上一晚一样', ask.notUsed && '不能选以前选过的', ask.canSkip && '可以不选'].filter(Boolean).join('，')
  return `${of ? together ? `让${WHO_ZH[of]}投票一起决定（ballot）` : `问${WHO_ZH[of]}` : '问他'}：${what}${limit ? `（${limit}）` : ''}`
}
const stepsZh = (steps: readonly DutyStep[]) => steps.map((s) => s.k === 'when' ? `条件：${s.text}` : s.k === 'ask' ? askZh(s) : s.k === 'info' ? `告诉他“${plain(s.text)}”` : s.k === 'book' ? '给他看魔典'
  : s.k === 'tell' ? `再告诉${WHO_ZH[s.who]}“${plain(s.text)}”` : s.k === 'decide' ? `你来定：${s.text}` : s.k === 'rest' ? '他自己不用叫醒' : '').filter(Boolean).join('；')
/** 条件到了才做的几步归在一起，条件写在上面 */
export function dutyGroups(steps: readonly DutyStep[]): { when: string; steps: DutyStep[] }[] {
  const groups: { when: string; steps: DutyStep[] }[] = []
  for (const s of steps) {
    if (s.k === 'when') groups.push({ when: s.text, steps: [] })
    else if (groups.length) groups.at(-1)!.steps.push(s)
    else groups.push({ when: '', steps: [s] })
  }
  return groups
}
/** 一个角色的参考处理，写进 AI 读剧本的提示词。没有写过的是空的 */
export function dutyHint(c: DutyCard): string {
  const d = dutyOf(c)
  if (!d) return ''
  const same = d.first && d.other && stepsZh(d.first) === stepsZh(d.other)
  return [same ? `每晚 ${stepsZh(d.first!)}` : '', !same && d.first ? `首夜 ${stepsZh(d.first)}` : '', !same && d.other ? `其他夜晚 ${stepsZh(d.other)}` : '', d.day ? `白天 ${stepsZh(d.day)}` : '', d.risk ? `容易出错：${d.risk}` : ''].filter(Boolean).join('。')
}
/* i18n-ignore-end */
