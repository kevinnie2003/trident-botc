// AI 说书对局里写给玩家看的字：公开的事、发给他的信息、结束后每次判定做了什么
import { t } from '../../i18n'
import { sideName } from './side'
import type { Refused } from '../engine'
import type { PrivateEntry, PublicEntry } from '../view'
import type { Event, Op, Reply, Ruling, Wake } from '../types'

export type Names = readonly string[]
export const seatText = (names: Names, i: number) => (i < 0 ? t('说书人') : names[i] ? t('{n}号 {name}', { n: i + 1, name: names[i] }) : t('{n}号', { n: i + 1 }))
const no = (i: number) => (i < 0 ? t('说书人') : t('{n}号', { n: i + 1 }))
const nos = (l: readonly number[]) => l.map(no).join(t('、'))
/** N1、D2 这种阶段 */
export const atText = (at: string) => (at === 'end' ? t('结束') : at === 'setup' ? t('开局') : at[0] === 'N' ? t('第{n}夜', { n: at.slice(1) }) : t('第{n}天', { n: at.slice(1) }))
/** 群名、阵营名是存在局里的中文 */
export const groupName = (name: string) => (name === '邪恶阵营' ? t('邪恶阵营') : name) // i18n-ignore 左边比较的是数据

export function replyText(r: Reply): string {
  return r.skipped ? t('不发动') : picksText(r) || t('没有选择')
}
/** 选的、写的内容，什么都不用填的（博学者、堂吉诃德）是空的 */
export const picksText = (r: Reply) => [nos(r.seats), r.roles.join(t('、')), r.option, r.text].filter(Boolean).join(t('，'))
/** 他白天公开发动了什么 */
const actText = (who: string, role: string, r: Reply) => (picksText(r) ? t('{who} 公开发动 {role}：{what}', { who, role, what: picksText(r) }) : t('{who} 公开发动 {role}', { who, role }))

/** 公开的事写成一行，strong 是要突出的（死亡、处决、上处决台） */
export function publicText(e: PublicEntry, names: Names): { text: string; strong?: boolean } | null {
  const who = (i: number) => seatText(names, i)
  switch (e.k) {
    case 'phase': return null
    case 'say': return { text: e.text }
    case 'act': return { text: actText(who(e.seat), e.role, e.reply) }
    case 'reply': return { text: t('{who} 选择了 {what}', { who: who(e.seat), what: replyText(e.reply) }) }
    case 'nominate': return { text: e.from === e.to ? t('{a} 提名自己', { a: who(e.from) }) : t('{a} 提名 {b}', { a: who(e.from), b: who(e.to) }), strong: true }
    case 'vote': return { text: e.secret ? t('{who} 的投票结束，票数保密', { who: who(e.to) }) : e.voters.length ? t('{who} 得 {n} 票：{voters}', { who: who(e.to), n: e.count, voters: nos(e.voters) }) : t('{who} 得 0 票', { who: who(e.to) }) }
    case 'executed': return e.seat === null ? { text: t('今天没有人被处决') } : { text: e.lived ? t('{who} 被处决，没有死亡', { who: who(e.seat) }) : t('{who} 被处决', { who: who(e.seat) }), strong: true }
    case 'poll': return { text: t('有玩家申请启用小提琴手，由全体玩家表决'), strong: true }
    case 'polled': return { text: e.ok ? t('{n} 人同意，启用小提琴手', { n: e.yes }) : t('{n} 人同意，未启用小提琴手', { n: e.yes }) }
    case 'join': return { text: t('{who} 中途加入，旅行者 {role}：{ability}', { who: who(e.seat), role: e.role, ability: e.ability }), strong: true }
    case 'exile': return { text: t('{a} 发起流放 {b}', { a: who(e.from), b: who(e.to) }), strong: true }
    case 'exiled': return e.ok
      ? { text: e.lived ? t('{n} 人同意，{who} 被流放，没有死亡', { n: e.voters.length, who: who(e.to) }) : t('{n} 人同意，{who} 被流放', { n: e.voters.length, who: who(e.to) }), strong: true }
      : { text: t('{n} 人同意，{who} 未被流放', { n: e.voters.length, who: who(e.to) }) }
    case 'fiddler': return { text: t('说书人启用小提琴手：恶魔秘密选择一名对立阵营的玩家，由全体玩家决定两人中谁的阵营获胜，平票时邪恶阵营获胜'), strong: true }
    case 'duel': return { text: t('小提琴手对决：{a} 与 {b}', { a: who(e.seats[0]), b: who(e.seats[1]) }), strong: true }
    case 'duelled': return { text: t('{a} 得 {x} 票，{b} 得 {y} 票', { a: who(e.seats[0]), x: e.voters[0].length, b: who(e.seats[1]), y: e.voters[1].length }), strong: true }
    case 'dawn': return { text: [e.dead.length ? t('昨晚 {who} 死亡', { who: e.dead.map(who).join(t('、')) }) : e.at === 'D1' ? '' : t('昨晚是平安夜'), e.back.length ? t('{who} 复活', { who: e.back.map(who).join(t('、')) }) : ''].filter(Boolean).join(t('，')), strong: e.dead.length > 0 }
    case 'sorry': return { text: e.text, strong: true }
    case 'over': return { text: e.side === 'evil' ? t('邪恶阵营获胜') : t('善良阵营获胜'), strong: true }
  }
}

/** 只发给他的一条：小字说明和大字内容 */
export function privateText(e: PrivateEntry): { title: string; text: string } {
  switch (e.k) {
    case 'told': return { title: t('说书人给你的信息'), text: e.text }
    case 'joined': return { title: t('你的阵营'), text: sideName(e.side) }
    case 'failed': return { title: t('说书人给你的信息'), text: t('这次没有得到结果') }
    case 'sorry': return { title: t('说书人更正'), text: e.text.replace(/^说书人更正[：:]\s*/, '') } // i18n-ignore 左边匹配的是 AI 写的字
    case 'heard': return { title: t('说书人公告'), text: e.text }
    case 'mine': return { title: e.role, text: replyText(e.reply) }
    case 'became': {
      const lines = [e.role && t('你变成了 {role}', { role: e.role }), e.side && t('你现在属于{side}阵营', { side: sideName(e.side) }), e.gain && (e.until ? t('你得到了 {role} 的能力，{when}失效', { role: e.gain, when: e.until === 'dawn' ? t('天亮时') : t('黄昏时') }) : t('你得到了 {role} 的能力', { role: e.gain })), e.lose && t('你失去了 {role} 的能力', { role: e.lose }), e.ability && t('你的能力变成：{text}', { text: e.ability })]
      return { title: t('你的角色有变化'), text: lines.filter(Boolean).join('\n') }
    }
  }
}

const root = (e: Event): Exclude<Event, { k: 'answers' }> => (e.k === 'answers' ? root(e.about) : e)
/** 这次判定判的是什么事 */
export function rulingTitle(r: Ruling): string {
  const e = root(r.event)
  switch (e.k) {
    case 'setup': return t('开局安排')
    case 'learn': return e.items.map((x) => `${no(x.seat)} ${x.role}`).join(t('、'))
    case 'wake': return `${e.seat < 0 ? '' : `${no(e.seat)} `}${e.role}${e.reply ? t('：{what}', { what: replyText(e.reply) }) : ''}`
    case 'night': return t('安排今晚的行动')
    case 'info': return t('爪牙和恶魔互认')
    case 'act': return actText(no(e.seat), e.role, e.reply)
    case 'consult': return t('{who} 以 {role} 的身份询问说书人：{what}', { who: no(e.seat), role: e.role, what: replyText(e.reply) })
    case 'nominate': return e.from === e.to ? t('{a} 提名自己', { a: no(e.from) }) : t('{a} 提名 {b}', { a: no(e.from), b: no(e.to) })
    case 'vote': return t('{who} 得 {n} 票', { who: no(e.to), n: e.count })
    case 'execute': return t('处决 {who}', { who: no(e.seat) })
    case 'fiddler': return t('小提琴手')
    case 'join': return t('{who} 中途加入', { who: no(e.seat) })
    case 'dusk': return t('白天结束')
    case 'dawn': return t('天亮前')
    case 'missed': return t('{who} 询问今晚为何未被唤醒', { who: no(e.seat) })
    case 'win': return t('判定胜负')
    case 'fix': return t('更正：{what}', { what: e.wrong })
  }
}
/** 开局安排：程序随机抽了哪几个，AI 换掉、补上了哪些。以前的局没记，是空的 */
export function setupLines(r: Ruling): { label: string; roles: string[] }[] {
  const e = root(r.event)
  if (e.k !== 'setup' || !e.drawn?.length || !e.bag) return []
  const { drawn, bag } = e, rest = [...bag]
  // 同一个角色可能放了不止一张，一张张对
  const kept = drawn.filter((x) => { const i = rest.indexOf(x); if (i >= 0) rest.splice(i, 1); return i >= 0 })
  return [
    { label: t('随机抽到'), roles: drawn },
    { label: t('AI 换掉'), roles: drawn.filter((x) => !kept.includes(x)) },
    { label: t('AI 补上'), roles: rest },
  ].filter((x) => x.roles.length)
}
/** 夜里叫不叫他 */
export function wakeLine(w: Wake): string {
  // 爪牙恶魔互认不属于哪个座位
  const who = w.seat < 0 ? w.role : `${no(w.seat)} ${w.role}`
  return w.do === 'no' ? t('{who}：不唤醒', { who }) : t('{who}：唤醒', { who })
}
/** 判定后做了什么 */
export function opLine(op: Op): string {
  switch (op.do) {
    case 'die': return t('{who} 死亡', { who: no(op.seat) })
    case 'revive': return t('{who} 复活', { who: no(op.seat) })
    case 'execute': return op.dies ? t('{who} 被处决', { who: no(op.seat) }) : t('{who} 被处决，没有死亡', { who: no(op.seat) })
    case 'mark': return t('{who} 加上标记“{mark}”', { who: no(op.seat), mark: op.mark.text })
    case 'unmark': return t('{who} 移除标记“{mark}”', { who: no(op.seat), mark: op.text })
    case 'role': return op.tell ? t('{who} 变成 {role}', { who: no(op.seat), role: op.role }) : t('{who} 变成 {role}，本人不知道', { who: no(op.seat), role: op.role })
    case 'side': return op.tell ? t('{who} 转为{side}阵营', { who: no(op.seat), side: sideName(op.side) }) : t('{who} 转为{side}阵营，本人不知道', { who: no(op.seat), side: sideName(op.side) })
    case 'gain': return op.tell === false ? t('{who} 得到 {role} 的能力，本人不知道', { who: no(op.seat), role: op.role }) : t('{who} 得到 {role} 的能力', { who: no(op.seat), role: op.role })
    case 'lose': return t('{who} 失去 {role} 的能力', { who: no(op.seat), role: op.role })
    case 'ability': return t('{who} 的能力变成：{text}', { who: no(op.seat), text: op.text })
    case 'seem': return op.alive ? t('{who} 看起来活着', { who: no(op.seat) }) : t('{who} 看起来死亡', { who: no(op.seat) })
    case 'tell': return op.fake ? t('告诉 {who}（假信息）：{text}', { who: no(op.seat), text: op.text.replace(/\n/g, t('；')) }) : t('告诉 {who}：{text}', { who: no(op.seat), text: op.text.replace(/\n/g, t('；')) })
    case 'ask': return t('询问 {who}：{text}', { who: no(op.seat), text: op.ask.line ?? '' })
    case 'say': return t('当众宣布：{text}', { text: op.text })
    case 'votes': return t('票数改为 {n}', { n: op.count })
    case 'group': return t('{who} 加入群聊“{name}”', { who: nos(op.seats), name: groupName(op.name) })
    case 'endNoms': return t('提名结束')
    case 'noVote': return t('这次提名不投票')
    case 'win': return op.side === 'evil' ? t('邪恶阵营获胜') : t('善良阵营获胜')
  }
}

/** 操作没有收下时的提示 */
export function refusedText(r: Refused): string {
  switch (r) {
    case 'late': return t('当前阶段无法操作')
    case 'asked': return t('今天已申请过')
    case 'exiled': return t('今天已发起过流放')
    case 'side': return t('只能选择对立阵营的玩家')
    case 'who': return t('当前无法进行此操作')
    case 'used': return t('今天已使用过')
    case 'ghost': return t('死亡玩家每天只能公开发动一次能力')
    case 'dead': return t('死亡玩家无法进行此操作')
    case 'many': return t('次数已达上限，请稍后再试')
    case 'again': return t('每名玩家每天只能提名一次、被提名一次')
    case 'self': return t('不能选择自己')
    case 'alive': return t('只能选择存活玩家')
    case 'last': return t('不能与上一晚选择相同玩家')
    default: return t('选择不符合要求，请重新选择')
  }
}
