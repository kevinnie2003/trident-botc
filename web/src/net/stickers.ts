// 装扮表情包：聊天里就是一条固定写法的文字（[表情：相信我]），显示时换成图。中转、AI、存档、旧网页都当普通文字，不用另外认
import { t } from '../i18n'
import { IMAGE_WORD } from './protocol'

/** word 是存下来、发出去的字，不能改；text 是图上写的 */
export const STICKERS: { id: string; word: string; text: () => string }[] = [
  { id: 'good', word: '我是好人', text: () => t('我是好人##表情') }, // i18n-ignore 数据，下同
  { id: 'trust', word: '相信我', text: () => t('相信我##表情') }, // i18n-ignore
  { id: 'doubt', word: '有点可疑', text: () => t('有点可疑##表情') }, // i18n-ignore
  { id: 'vote', word: '投他', text: () => t('投他！##表情') }, // i18n-ignore
  { id: 'laugh', word: '哈哈哈', text: () => t('哈哈哈##表情') }, // i18n-ignore
  { id: 'cry', word: '委屈', text: () => t('委屈##表情包') }, // i18n-ignore
  { id: 'rage', word: '气死我了', text: () => t('气死我了##表情') }, // i18n-ignore
  { id: 'gasp', word: '不会吧', text: () => t('不会吧##表情') }, // i18n-ignore
  { id: 'thanks', word: '谢谢', text: () => t('谢谢##表情') }, // i18n-ignore
  { id: 'hi', word: '你好', text: () => t('你好##表情') }, // i18n-ignore
  { id: 'doze', word: '困了', text: () => t('困了##表情') }, // i18n-ignore
  { id: 'dead', word: '我没了', text: () => t('我没了##表情') }, // i18n-ignore
]
const wrap = (word: string) => `[表情：${word}]` // i18n-ignore
const BY_TEXT = new Map(STICKERS.map((s) => [wrap(s.word), s]))

/** 发这张表情时发的文字 */
export const stickerText = (id: string) => wrap(STICKERS.find((s) => s.id === id)?.word ?? '')
/** 这条文字是哪张表情，不是表情就没有 */
export const stickerIn = (text: string): string | undefined => BY_TEXT.get(text)?.id

/** 一行字里怎么写：图片、表情按界面语言写 */
export function chatWords(m: { text: string; img?: unknown }): string {
  if (m.img || m.text === IMAGE_WORD) return t('[图片]')
  const s = BY_TEXT.get(m.text)
  return s ? t('[表情：{text}]', { text: s.text() }) : m.text
}
