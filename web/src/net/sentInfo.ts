// 从记录里认出说书人用手机发给谁、发了什么。时间线（timeline.ts）、个人表现（playMetrics.ts）、记录筛选（game/logSeat.ts）都用
import { STORYTELLER_SEAT } from '../game/deathRules'

const SENT = /^(?:发给(\d+)号：|To #(\d+): )([\s\S]*)$/ // i18n-ignore 认以前记下的文字
const NOT_INFO = /^(?:角色：|Character: |请选 |Choose |请发动能力|Use your ability|Use ability: )/ // i18n-ignore

/**
 * 说书人发给某个座位的一条（记录里 messager 21 的发言）：发给几号、是不是信息、内容。
 * 新的记录看 sentTo / sentKind；以前的从“发给3号：……”的文字认（中英文都认）
 */
export function sentInfo(e: { type?: unknown; messager?: unknown; message?: unknown; sentTo?: unknown; sentKind?: unknown }): { seat: number; info: boolean; text: string } | null {
  if (e.type !== 3 || e.messager !== STORYTELLER_SEAT) return null
  const m = SENT.exec(String(e.message ?? ''))
  if (!m) return null
  const seat = typeof e.sentTo === 'number' ? e.sentTo : Number(m[1] ?? m[2])
  const text = m[3].trim()
  const info = e.sentKind ? e.sentKind === 'text' : text !== '魔典' && text !== 'Grimoire' && !NOT_INFO.test(text) // i18n-ignore
  return { seat, info, text }
}
