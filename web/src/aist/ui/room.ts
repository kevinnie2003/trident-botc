// 把 AI 说书的一局写成联机房间的样子：玩家列表、笔记、私信、群聊、角色能力、入夜天亮的提示都直接用联机玩家页的（player/）
import { t } from '../../i18n'
import type { EndedInfo, GroupInfo, RoomInfo, RoomMessage, Whisper } from '../../net/protocol'
import { phaseOf, publicState } from '../public'
import { roleOf } from '../table'
import type { Script } from '../types'
import type { View } from '../view'
import { EVIL_HELLO } from '../ops'
import { groupName, picksText, privateText, replyText, type Names } from './words'
export { inputOf, phaseOf, scriptInfo } from '../public'

/** end：结束后评的 MVP、赞踩 */
export function roomInfo(view: View, code: string, names: Names, end: Pick<EndedInfo, 'mvp' | 'rating' | 'ratingClosed'> = {}): RoomInfo {
  return {
    code, ...publicState(view), hostOnline: true,
    seats: view.seats.map((_, i) => ({ taken: true, name: names[i] ?? '', online: true })),
    ...(view.over ? { ended: { winner: view.over.side, results: view.seats.map((_, i) => view.over!.seats.includes(i)), version: 1, gameId: code, names: [...names], ...end } } : {}),
  }
}

/** 群聊。说书人拉的群，名字和开头那句存在局里是中文，显示时再翻 */
export const groupsOf = (view: View): GroupInfo[] => view.groups.map((x) => ({
  ...x, name: groupName(x.name), messages: x.messages.map((m) => (m.from < 0 && m.text === EVIL_HELLO ? { ...m, text: t('邪恶阵营可在此商量伪装和战术。') } : m)),
}))

/** 和说书人的全部往来：发来的角色和信息、问过的和我的回答、私信 */
export function inboxOf(view: View, script: Script, seat: number): { messages: RoomMessage[]; sent: Whisper[] } {
  const messages: RoomMessage[] = [], sent: Whisper[] = []
  const got = (id: string, at: string, time: number, m: Pick<RoomMessage, 'kind' | 'text'> & Partial<RoomMessage>) =>
    messages.push({ id, seat, phase: phaseOf(at), sentAt: time, seenAt: time, readAt: time, ...m })
  const role = view.card ? roleOf(script, view.card) : undefined
  if (role) got('role', 'N1', view.began, { kind: 'role', text: '', role: { name: role.name, ability: role.ability, imageURL: role.imageURL, team: role.team } })
  view.mine.forEach((e, i) => {
    const id = `e${i}`, time = e.time ?? view.began
    if (e.k !== 'mine') got(id, e.at, time, { kind: 'text', text: e.k === 'told' ? e.text : `${privateText(e).title}${t('：')}${privateText(e).text}` })
    // 说书人问的和我的回答；没有问句的是我自己去问说书人的
    else if (e.line) got(id, e.at, time, { kind: 'ask', text: e.line === e.role ? e.role : `${e.role}${t('：')}${e.line}`, reply: replyText(e.reply) })
    else sent.push({ id, seat, kind: 'ability', text: [e.role, picksText(e.reply)].filter(Boolean).join(t('，')), phase: phaseOf(e.at), sentAt: time, readAt: time })
  })
  view.mail.forEach((m, i) => {
    const id = m.id ?? `m${i}`, time = m.time ?? view.began
    if (m.from === 'st') got(id, m.at, time, { kind: 'text', text: m.failed ? t('回复失败，请重新发送') : m.text })
    // 回了才算已读
    else { const answer = view.mail.slice(i + 1).find((x) => x.from === 'st'); sent.push({ id, seat, kind: 'text', text: m.text, phase: phaseOf(m.at), sentAt: time, ...(answer ? { readAt: answer.time ?? time } : {}) }) }
  })
  return { messages, sent }
}
