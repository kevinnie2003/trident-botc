// 给剧本库填剧本发布的时间，“最新”按它排。往库里加了一批旧剧本以后跑一次；刚出的新剧本不用，没填的按加进来的时间排。
//   node tools/library/dates.mjs <中转地址>               只看对出来几份、哪些没对上
//   node tools/library/dates.mjs <中转地址> <口令文件>      填进去，线上先问用户
// museum.tsv：B站“钟楼剧本博物馆”的期号、文章编号、剧本名，发布日期从文章编号里算。有新的一期要补就在后面加一行。
// dates.tsv：名字对不上的，写“剧本名、作者、期号或日期（2024-11-01），依据”，比 museum.tsv 优先；写 0 的排在最后
import fs from 'node:fs'

const [base, tokenFile] = process.argv.slice(2)
if (!base) { console.error('要写中转地址'); process.exit(1) }
const api = base.replace(/\/$/, '')
const rows = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'))

/** B站动态的编号前 32 位是时间 */
const posted = (opus) => (Number(BigInt(opus) >> 32n) + 1_498_838_400) * 1000
/** 只留到那一天（北京时间）：同一天的算一起出的 */
const dayOf = (ms) => Date.parse(`${new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)}T00:00:00+08:00`)
/** 去掉标点、末尾的版本号 */
const plain = (s) => s.normalize('NFKC').replace(/[\s·\-—:!?,。.()《》“”"'&]+/g, '').replace(/v?\d+$/i, '').toLowerCase()
/** 只比汉字：库里的名字常带英文名、版本号 */
const hanzi = (s) => (s.replace(/[（(].*?[）)]/g, '').match(/[一-鿿]/g) ?? []).join('')

const issues = new Map(), byName = new Map()
for (const [n, opus, name] of rows('museum.tsv')) {
  issues.set(n, dayOf(posted(opus)))
  for (const k of new Set([`=${name}`, plain(name), `汉${hanzi(name)}`])) if (k && k !== '汉' && !byName.has(k)) byName.set(k, n)
}
const own = new Map(rows('dates.tsv').map(([name, author, when]) => [`${name}\t${author}`, when]))
/** 用户和朋友的原创剧本：按第一次加进剧本库的时间排，博物馆有期号也不用（2027-01-01 用户定的） */
const OWN_AUTHORS = ['过客', '小鸭鸭']
/** 找不到是 undefined */
function dateOf({ name, author }) {
  if (OWN_AUTHORS.some((a) => author?.includes(a))) return undefined
  const when = own.get(`${name}\t${author ?? ''}`)
  if (when === '0') return 0
  if (when?.includes('-')) return Date.parse(`${when}T00:00:00+08:00`)
  return issues.get(when ?? byName.get(`=${name}`) ?? byName.get(plain(name) || ' ') ?? byName.get(`汉${hanzi(name)}`))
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
if (!tokenFile) process.exit(0)
const token = fs.readFileSync(tokenFile, 'utf8').trim().replace(/^ADMIN_TOKEN=/, '')
const res = await fetch(`${api}/admin/library/dates`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ dates }) })
if (!res.ok) { console.error(`${res.status} ${await res.text()}`); process.exit(1) }
console.log(await res.json())
