// 给剧本库填剧本发布的时间，“最新”按它排。往库里加了一批旧剧本以后跑一次；刚出的新剧本不用，没填的按加进来的时间排。
//   node tools/library/dates.mjs <中转地址>               只看对出来几份、哪些没对上
//   node tools/library/dates.mjs <中转地址> <口令文件>      填进去，线上先问用户
// 发布日期从博物馆的文章编号里算，对不上的看 museum.mjs
import { findIssue, opusOf, post } from './museum.mjs'

const [base, tokenFile] = process.argv.slice(2)
if (!base) { console.error('要写中转地址'); process.exit(1) }
const api = base.replace(/\/$/, '')

/** B站动态的编号前 32 位是时间 */
const posted = (opus) => (Number(BigInt(opus) >> 32n) + 1_498_838_400) * 1000
/** 只留到那一天（北京时间）：同一天的算一起出的 */
const dayOf = (ms) => Date.parse(`${new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)}T00:00:00+08:00`)

/** 用户和朋友的原创剧本：按第一次加进剧本库的时间排，博物馆有期号也不用（2027-01-01 用户定的） */
const OWN_AUTHORS = ['过客', '小鸭鸭']
/** 找不到是 undefined */
function dateOf(e) {
  if (OWN_AUTHORS.some((a) => e.author?.includes(a))) return undefined
  const when = findIssue(e)
  if (when === '0') return 0
  if (when?.includes('-')) return Date.parse(`${when}T00:00:00+08:00`)
  return opusOf.has(when) ? dayOf(posted(opusOf.get(when))) : undefined
}

const { list } = await (await fetch(`${api}/library`)).json()
const dates = {}, none = []
for (const e of list) {
  if (e.uploaded) continue
  const at = dateOf(e)
  if (at === undefined) { none.push(e); if (e.born !== undefined) dates[e.id] = null }
  else if (e.born !== at) dates[e.id] = at
}
console.log(`${list.length} 份，要填 ${Object.keys(dates).length} 份，没对上的 ${none.length} 份（按加进来的时间排）：`)
for (const e of none) console.log(`${e.name}\t${e.author ?? ''}\t${new Date(e.at).toISOString().slice(0, 10)}`)
if (tokenFile) await post(api, tokenFile, 'dates', dates)
