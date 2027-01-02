// 剧本库里的一份对应博物馆的哪一期，dates.mjs、likes.mjs 共用。
// museum.tsv：B站“钟楼剧本博物馆”的期号、文章编号、剧本名。有新的一期要补就在后面加一行。
// dates.tsv：名字对不上的，写“剧本名、作者、期号或日期（2024-11-01），依据”，比 museum.tsv 优先；写 0 的是查不到日期
import fs from 'node:fs'

export const rows = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'))

/** 去掉标点、末尾的版本号 */
const plain = (s) => s.normalize('NFKC').replace(/[\s·\-—:!?,。.()《》“”"'&]+/g, '').replace(/v?\d+$/i, '').toLowerCase()
/** 只比汉字：库里的名字常带英文名、版本号 */
const hanzi = (s) => (s.replace(/[（(].*?[）)]/g, '').match(/[一-鿿]/g) ?? []).join('')

/** 期号 → 文章编号 */
export const opusOf = new Map()
const byName = new Map()
for (const [n, opus, name] of rows('museum.tsv')) {
  opusOf.set(n, opus)
  for (const k of new Set([`=${name}`, plain(name), `汉${hanzi(name)}`])) if (k && k !== '汉' && !byName.has(k)) byName.set(k, n)
}
const own = new Map(rows('dates.tsv').map(([name, author, when]) => [`${name}\t${author}`, when]))

/** 期号；dates.tsv 里写了日期（或者 0）的是那个日期；都找不到是 undefined */
export const findIssue = ({ name, author }) => own.get(`${name}\t${author ?? ''}`) ?? byName.get(`=${name}`) ?? byName.get(plain(name) || ' ') ?? byName.get(`汉${hanzi(name)}`)

/** 口令文件里的口令 */
const tokenIn = (file) => fs.readFileSync(file, 'utf8').trim().replace(/^ADMIN_TOKEN=/, '')
/** 填进剧本库：what 是 dates 或 likes */
export async function post(api, tokenFile, what, values) {
  const res = await fetch(`${api}/admin/library/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenIn(tokenFile)}` }, body: JSON.stringify({ [what]: values }) })
  if (!res.ok) { console.error(`${res.status} ${await res.text()}`); process.exit(1) }
  console.log(await res.json())
}
