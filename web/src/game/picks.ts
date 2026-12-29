// 从记录里认玩家用手机选了谁（算战绩、画时间线、整理记录都用；网页和中转共用，不用翻译）
import { STORYTELLER_SEAT } from './deathRules'

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : [])

/** 他点了“这次不发动” */
export const isSkip = (e: { message?: unknown }) => /^(这次不发动|Not this time)$/.test(String(e.message ?? '').trim()) // i18n-ignore 记录里的数据

/**
 * 玩家用手机选了的座位（从 1 开始）：记录里的 playerNumbers；以前的记录没有，从“选了 3号、5号”“Chose #3, #5”里认（附言不算）
 */
export function picksOf(e: { message?: unknown; playerNumbers?: unknown }): number[] {
  const n = nums(e.playerNumbers).filter((x) => x > 0 && x < STORYTELLER_SEAT)
  if (n.length) return n
  const text = typeof e.message === 'string' ? e.message : ''
  if (!/^(选了|Chose) /.test(text)) return [] // i18n-ignore 记录里的文字
  const body = text.split(/，附言：|, note: /)[0] // i18n-ignore
  return seatNumbers(body)
}

/** 文字里提到的座位号：“3号、5号”“#3” */
export const seatNumbers = (text: string): number[] => [...text.matchAll(/(\d{1,2})\s*号|#(\d{1,2})/g)].map((m) => Number(m[1] ?? m[2])) // i18n-ignore

/** 玩家用手机选了的角色：只记在文字里，“选了 3号、洗衣妇”去掉座位号就是（附言不算） */
export function rolePicksOf(e: { message?: unknown }): string[] {
  const text = typeof e.message === 'string' ? e.message : ''
  const m = /^(?:选了|Chose) (.*)$/s.exec(text) // i18n-ignore 记录里的文字
  if (!m) return []
  return m[1].split(/，附言：|, note: /)[0].split(/、|, /).map((x) => x.trim()) // i18n-ignore
    .filter((x) => x && !/^(\d{1,2}\s*号|#\d{1,2})/.test(x) && x !== '没有人' && x !== 'nobody') // i18n-ignore
}
