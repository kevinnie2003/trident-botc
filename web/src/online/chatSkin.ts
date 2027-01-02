// 聊天气泡的样子，装扮里选的。聊天不带装扮那一大包，直接从存下的那串字里读出编号（在哪一位由 look.test.ts 核对）；样子在 chatSkin.css
import './chatSkin.css'
import { emojiStyle } from './Reactions'

/** 和 look.ts 的 BUBBLE_ITEMS 同一个顺序 */
export const SKINS = ['none', 'paper', 'note', 'cloud', 'pixel', 'wax', 'starry', 'candy']
const AT = 54
export const skinOf = (avatar?: string): string => (avatar?.startsWith('look-') && SKINS[parseInt(avatar.slice(AT, AT + 2), 36)]) || 'none'
/** 一句话用的 class；只发表情的没有气泡，照旧 */
export function skinClass(avatar: string | undefined, text: string): string {
  const id = skinOf(avatar)
  return id === 'none' || emojiStyle(text).background ? 'selectable-text' : `selectable-text cb cb-${id}`
}
