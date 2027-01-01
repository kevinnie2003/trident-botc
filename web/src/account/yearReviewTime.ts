// 年度总结是哪一年、什么时候能打开。网页和中转（relay/src/yearPush.ts 到点推送）共用，所以这个文件不能引用别的文件
/** 今年的年度总结 */
export const REVIEW_YEAR = 2026
/** 美西时间 2026-12-31 18:00（太平洋标准时间 UTC-8）才能打开，中转同一刻推送通知（用户定的）。改了要一起改 relay/wrangler.jsonc 的 cron */
const OPENS: Record<number, number> = { 2026: Date.UTC(2027, 0, 1, 2, 0) }
export const REVIEW_OPENS = OPENS[REVIEW_YEAR]
/** 美西时间 2027-01-10 0 点起：“我的”的横幅收成战绩页最底下的一行（用户不要放最上面），社区不再能发年度总结（用户定的）。通知里的链接一直能打开 */
export const REVIEW_TUCKED = Date.UTC(2027, 0, 10, 8, 0)

/** 某一年算到什么时候：本地时间的跨年，或者年度总结开放那一刻，取早的（打开看到的就是定稿，用户 2026-12-31 定的） */
const yearEnd = (year: number) => Math.min(new Date(year + 1, 0, 1).getTime(), OPENS[year] ?? Infinity)
/** 某一年的毫秒范围。开放以后到跨年之间的局算下一年的，不会两边都漏掉 */
export const yearRange = (year: number): [number, number] => [yearEnd(year - 1), yearEnd(year)]
