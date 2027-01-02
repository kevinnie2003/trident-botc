// 给剧本库填 B站点赞数，“B站”按它排。数字不会自己更新，导入新剧本时顺便更新一次。
//   node tools/library/likes.mjs <中转地址>               只看对出来几份、哪些没有
//   node tools/library/likes.mjs <中转地址> <口令文件>      填进去，线上先问用户
// likes.tsv：文章编号、点赞数。B站不让脚本直接取（要验证码），在浏览器里打开 https://space.bilibili.com/44902471/upload/opus ，
// 在那一页翻 api.bilibili.com/x/polymer/web-dynamic/v1/opus/feed/space?host_mid=44902471&page=1&type=all&offset=<上一页给的> ，
// 每页隔一秒，取 items 的 opus_id 和 stat.like，整个文件换掉。不用登录
import { findIssue, opusOf, post, rows } from './museum.mjs'

const [base, tokenFile] = process.argv.slice(2)
if (!base) { console.error('要写中转地址'); process.exit(1) }
const api = base.replace(/\/$/, '')

const likesOf = new Map(rows('likes.tsv').map(([opus, n]) => [opus, Number(n)]))
const { list } = await (await fetch(`${api}/library`)).json()
const likes = {}, none = []
let found = 0
for (const e of list) {
  if (e.uploaded) continue
  // 0 当作没有：刚发的一期
  const n = likesOf.get(opusOf.get(findIssue(e))) || undefined
  if (n === undefined) none.push(e.name)
  else found++
  if (n !== e.likes) likes[e.id] = n ?? null
}
console.log(`${list.length} 份，有点赞数的 ${found} 份，要改 ${Object.keys(likes).length} 份，没有的 ${none.length} 份（排在最后）：\n${none.join('、')}`)
if (tokenFile) await post(api, tokenFile, 'likes', likes)
