// 把 AI 说书的试玩局打包成一个网页文件（发布成 claude.ai 的私人页面用），图标下载下来写进网页，不进仓库。
// 用法：node scripts/build-aist-demo.mjs 输出的文件.html
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { roundGameIcons } from './roundPaths.mjs'

const root = resolve(import.meta.dirname, '..')
// --fake：不问 Claude，用模拟的 AI，看流程和截图用
const fake = process.argv.includes('--fake')
const out = resolve(process.argv[2] ?? 'aist-demo.html')
const cache = join(tmpdir(), 'aist-demo-icons')
mkdirSync(cache, { recursive: true })
mkdirSync(dirname(out), { recursive: true })

const icon = (url, name) => {
  const file = join(cache, `${name}.webp`)
  if (!existsSync(file)) execFileSync('curl', ['-sf', '-m', '30', '-o', file, `${url}?x-oss-process=image/resize,w_160/format,webp`])
  const data = readFileSync(file)
  return `data:image/${data[0] === 0x89 ? 'png' : 'webp'};base64,${data.toString('base64')}`
}
const items = JSON.parse(readFileSync(join(root, 'public/grimoire/demo-trouble-brewing.json'), 'utf8')).filter((x) => x.team !== 'traveler')
for (const x of items) {
  if (x.image) x.image = icon(x.image, x.id)
}
// 联机玩家页用到时才下载的部分直接打进去；账号、成就、剧本打分要连中转，试玩页里没有
const lazyParts = `
import { createElement } from 'react'
import { CharacterInfosPage as Infos } from '../overlays/AllCharacterInfos'
export { SeatNotes } from './SeatNotes'
export { FinalReview } from '../ai/FinalReview'
export { PerfFromFinal, PerfCard } from '../online/PerfCard'
export { ShareEnd } from '../online/ShareEnd'
export const RateScript = () => null, EndAchievements = () => null, PlayerRecapMaker = () => null, AccountView = () => null
export const CharacterInfosPage = (p) => createElement(Infos, { ...p, plain: true })`
const slim = {
  name: 'aist-demo-slim', enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/src/player/lazyParts.tsx')) return lazyParts
    if (/\/src\/(maker\/SheetTab|roles\/RoleSheet)\.tsx$/.test(id)) return 'export const ScriptSheetPage = () => null, RoleSheet = () => null'
    // 夜晚顺序里的“所有爪牙”“恶魔”两个图标
    if (id.endsWith('/src/game/builtins.ts')) {
      const wiki = /const WIKI = '([^']+)'/.exec(code)[1]
      return code.replace(/(const (MINION|DEMON)_ICON = )`\$\{WIKI\}([^`]+)`/g, (_, head, team, path) => `${head}"${icon(wiki + path, team.toLowerCase())}"`)
    }
  },
}

const result = await build({
  root, configFile: false, logLevel: 'warn', publicDir: false,
  plugins: [slim, roundGameIcons(), react()],
  define: { __BUILD_ID__: '"demo"' },
  build: { write: false, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { input: join(root, `src/aist/demo/${fake ? 'fake' : 'main'}.tsx`), output: { format: 'es', codeSplitting: false } } },
})
const files = (Array.isArray(result) ? result[0] : result).output
const js = files.filter((f) => f.type === 'chunk')
if (js.length !== 1) throw new Error(`应该只有一个脚本，现在有 ${js.length} 个`)
const css = files.filter((f) => f.fileName.endsWith('.css')).map((f) => f.source).join('\n')
writeFileSync(out, `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>AI 说书试玩：暗流涌动 7 人局</title>
<meta name="claude:search" content="血染钟楼暗流涌动 7 人试玩局：玩家坐 1号，其余 6 名玩家由 AI 扮演，配板、发身份、夜晚行动、提名投票和判定都由 AI 说书人完成。用来体验没有人类说书人的模式。">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<style>${css}</style>
<style>html, body { margin: 0; background: var(--mainbg) }</style>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="script-data">${JSON.stringify(items).replace(/</g, '\\u003c')}</script>
<script type="module">${js[0].code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>
</body>
</html>
`)
console.log(out, `${Math.round(readFileSync(out).length / 1024)} KB`)
