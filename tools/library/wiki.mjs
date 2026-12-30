// 哪些角色在百科里有页面：角色资料里的“钟楼百科”“奥德赛百科”链接用。百科出了新角色时跑一次，再提交、部署网页：
//   node tools/library/wiki.mjs
// 只取目录、角色名和类型，不取百科的内容（钟楼百科归集石和 TPI 所有，奥德赛百科是作者自己的语雀，只链过去）
import { writeFileSync } from 'node:fs'

const API = 'https://clocktower-wiki.gstonegames.com/api.php?format=json&action=query&'
const ODYSSEY = 'https://www.yuque.com/u48069482/taiyi'
const TEAMS = { 镇民: 'townsfolk', 外来者: 'outsider', 爪牙: 'minion', 恶魔: 'demon', 旅行者: 'traveler', 传奇: 'fabled', 奇遇: 'fabled' }
// 这几页没写角色类型
const UNTYPED = { 亡魂: 'minion' }
// 奥德赛百科里这几个和剧本库里同名同类型的能力不一样（别人的角色，或者改过版），链过去对不上
const SKIP = new Set(['守望者', '石像鬼', '阴阳师'])
const teamOf = (text) => TEAMS[Object.keys(TEAMS).find((k) => text?.startsWith(k))]
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r }
const sorted = (o) => Object.fromEntries([...new Set(Object.values(TEAMS))].map((t) => [t, o[t]]).filter(([, v]) => v))

const titles = []
for (let from = ''; from !== undefined;) {
  const r = await (await get(`${API}list=allpages&aplimit=500&apfilterredir=nonredirects${from && `&apcontinue=${encodeURIComponent(from)}`}`)).json()
  titles.push(...r.query.allpages.map((p) => p.title))
  from = r.continue?.apcontinue
}
const clocktower = {}
for (let i = 0; i < titles.length; i += 50) {
  const r = await (await get(`${API}prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(titles.slice(i, i + 50).join('|'))}`)).json()
  for (const p of Object.values(r.query.pages)) {
    const text = p.revisions?.[0].slots.main['*'] ?? ''
    if (!/==\s*角色能力\s*==/.test(text)) continue
    // “角色类型：[[镇民]]”，冒号、加粗、链接的写法不一
    const team = teamOf(text.match(/角色类型['\s]*[：:]['\s]*\[*:?([^\]|\n<]+)/)?.[1].trim()) ?? UNTYPED[p.title]
    if (team) (clocktower[team] ??= []).push(p.title)
    else console.log('没认出类型，要写进 UNTYPED：', p.title)
  }
}
for (const list of Object.values(clocktower)) list.sort((a, b) => a.localeCompare(b, 'zh'))

const page = await (await get(ODYSSEY)).text()
const { book } = JSON.parse(decodeURIComponent(page.match(/appData = JSON\.parse\(decodeURIComponent\("([^"]+)"\)\)/)[1]))
const odyssey = {}
let team
for (const x of book.toc) {
  if (x.type === 'TITLE') { team = teamOf(x.title); continue }
  // “090 半人马 Centaur”
  const name = x.title.match(/^\d+\s+(\S+)/)?.[1]
  if (team && name && x.url && !SKIP.has(name)) (odyssey[team] ??= {})[name] = x.url
}
const count = (o) => Object.values(o).reduce((n, v) => n + (Array.isArray(v) ? v : Object.keys(v)).length, 0)
if (count(clocktower) < 200 || count(odyssey) < 100) throw new Error(`取到的太少，没有写：钟楼百科 ${count(clocktower)}，奥德赛 ${count(odyssey)}`)
writeFileSync(new URL('../../web/src/roles/wikiPages.json', import.meta.url), `${JSON.stringify({ clocktower: sorted(clocktower), odyssey: sorted(odyssey) }, null, 1)}\n`)
console.log('钟楼百科', count(clocktower), '奥德赛', count(odyssey))
