// 把写好的“说书人该做什么”（格式见 README.md）并进 web/src/net/duties.json：
//   node tools/duties/merge.mjs 角色.json 结果1.txt 结果2.txt ...
// 角色.json 是数组，结果里的 #编号 就是数组下标（每项要有 name、ability）。已有的能力会被新的盖掉
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const OUT = fileURLToPath(new URL('../../web/src/net/duties.json', import.meta.url))
// 和 web/src/net/duty.ts 的 abilityKey 一样（duty.test.ts 里核对）
function abilityKey(ability) {
  let s = ability.normalize('NFKC').replace(/[\s，。、；：！？“”‘’\x22\x27()【】[\],.;:!?·…—-]+/g, '')
  for (const [a, b] of [['妳', '你'], ['她', '他'], ['该玩家', '他'], ['如果', ''], ['当做', '当作'], ['能够', '能'], ['询问', '拜访'], ['发动', '使用']]) s = s.replaceAll(a, b)
  s = s.replace(/[的了会在时将即则就并且然后也便当若该地得]/g, '')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}
const [rolesFile, ...files] = process.argv.slice(2)
const roles = JSON.parse(readFileSync(rolesFile, 'utf8'))
const data = JSON.parse(readFileSync(OUT, 'utf8'))
const mine = new Map()
let same = 0
for (const f of files) for (const line of readFileSync(f, 'utf8').split('\n')) {
  const m = /^#(\d+) (.+)$/.exec(line.trim()), r = m && roles[+m[1]]
  if (!r?.ability) continue
  const key = abilityKey(r.ability)
  let spec = m[2].trim()
  // 公开发动的在白天大家面前做，“昼”只留给私下找说书人拿信息的
  if (!/私下|拜访|询问|提问|说书人处|找说书人/.test(r.ability)) spec = spec.replace(/\s*昼\[知 \{字\}\]/, '')
  // 和规则猜的一样的不用存。写“-”的要存：夜里没有他的事，不能再去猜
  if (!spec || spec === 'ok' || /^(?:\s*[首他]\[(?:=|同)\])+$/.test(spec)) { if (!mine.has(key)) delete data[key]; same++; continue }
  if (mine.has(key) && mine.get(key) !== spec) console.log('编号相同、写法不同，留先写的：', r.name, mine.get(key), '≠', spec)
  if (mine.has(key)) continue
  mine.set(key, spec)
  data[key] = `${r.name}|${spec}`
}
const sorted = Object.entries(data).sort(([, a], [, b]) => (a < b ? -1 : 1))
writeFileSync(OUT, `{\n${sorted.map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`)
console.log(`新写 ${mine.size} 条，和猜的一样 ${same} 条，一共 ${sorted.length} 条`)
