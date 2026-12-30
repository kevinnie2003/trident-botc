// 聊天里的表情：长按一条消息加的回应，和只有表情的消息。中转也用，不能引用界面和翻译
import type { Reaction } from '../net/protocol'

/** 长按后直接能点的 */
export const QUICK_EMOJI = ['❤️', '👍', '👎', '😂', '‼️', '❓']
/** 点“更多”和输入框旁边的表情按钮里的 */
export const EMOJI = [
  '😀', '😂', '🤣', '😅', '😊', '😇', '🥰', '😘', '😎', '🤓', '🧐', '🤔', '🤨', '😏', '🙄', '😬',
  '🤥', '🤫', '🤐', '😴', '😪', '😵', '🤯', '🥶', '🥵', '😱', '😨', '😭', '😢', '😤', '😡', '🤬',
  '😈', '👿', '💀', '👻', '🤡', '🤖', '👀', '🙈', '👍', '👎', '👌', '✌️', '🤞', '🤝', '👏', '🙏',
  '💪', '🫡', '🫠', '🫣', '❤️', '💔', '🔥', '✨', '🎉', '💯', '‼️', '❓', '✅', '❌', '🗳️', '⚖️',
  '🔪', '🗡️', '🔱', '🩸', '☠️', '⚰️', '🪦', '🧪', '🍷', '🍺', '🕯️', '🔮', '🃏', '🎭', '🕵️', '🧙',
  '🧛', '🧟', '🌙', '🌚', '☀️', '⏰', '🔔', '🎻', '🐺', '🐟', '🦆', '🍎', '🧠', '💤', '💩', '🫵',
]

const ONE = String.raw`(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)`
const one = new RegExp(`^${ONE}$`, 'u')
const few = new RegExp(`^(?:${ONE}\\s*){1,3}$`, 'u')

/** 是不是一个表情（回应只收这个，别的字不收） */
export const isEmoji = (s: unknown): s is string => typeof s === 'string' && s.length <= 32 && one.test(s)
/** 只有一到三个表情的消息：放大显示，不画气泡 */
export const onlyEmoji = (s: string): boolean => s.length <= 100 && few.test(s.trim())

/** 一条消息最多记几个人的回应 */
const MAX = 40
/** 加、换、去掉（emoji 是空的）一个人的回应，一人一个。没有变化返回 false */
export function putReaction(m: { reacts?: Reaction[] }, by: string, emoji: string, name?: string): boolean {
  const old = m.reacts ?? [], had = old.find((r) => r.by === by)
  if ((had?.emoji ?? '') === emoji) return false
  const rest = old.filter((r) => r !== had)
  if (emoji && rest.length >= MAX) return false
  const next = emoji ? [...rest, { by, emoji, ...(name ? { name } : {}) }] : rest
  if (next.length) m.reacts = next
  else delete m.reacts
  return true
}

/** 气泡角上显示的：同一个表情合在一起，多的在前 */
export function countReactions(list: readonly Reaction[]): { emoji: string; n: number }[] {
  const out: { emoji: string; n: number }[] = []
  for (const r of list) {
    const had = out.find((x) => x.emoji === r.emoji)
    if (had) had.n++
    else out.push({ emoji: r.emoji, n: 1 })
  }
  return out.sort((a, b) => b.n - a.n)
}
