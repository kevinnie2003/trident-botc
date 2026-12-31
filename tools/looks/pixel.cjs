// 装扮的像素版：把 web/src/account/lookArt.ts 里 Q 版的画按 5 个单位一格采样，写成 web/src/account/lookPixels.ts。脸在这里手画（一格一格照着缩看不清）。
// 改了 lookArt.ts、加了新东西就在根目录跑一遍：NODE_PATH=$(npm root -g) node tools/looks/pixel.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs')
const WEB = path.resolve(__dirname, '../../web')
const W = 40, H = 57, CELL = 5, SS = 2

// ——— 手画的脸：坐标是 40×57 的格子，头在 11–28 列、14–31 行，左右对称的中线在 20 ———
const K = '#2a1c22', L = '#a34a44', RED = '#d8343a', WHITE = '#ffffff', BLUSH = '#ee9a86', GOLD = '#f1c45a'
function face(draw) {
  const g = Array.from({ length: H }, () => Array(W).fill(null))
  const put = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = c }
  const M = (x, y, w, h, c) => { put(x, y, w, h, c); put(W - x - w, y, w, h, c) }
  const eyes = () => { M(16, 23, 2, 3, K); put(16, 23, 1, 1, WHITE); put(22, 23, 1, 1, WHITE) }
  const smile = () => { M(18, 27, 1, 1, L); M(19, 28, 1, 1, L) }
  M(13, 26, 2, 1, BLUSH)
  draw({ put, M, eyes, smile })
  return g
}
const FACES = {
  calm: ({ eyes, smile }) => { eyes(); smile() },
  smile: ({ eyes, put }) => { eyes(); put(17, 27, 6, 1, WHITE); put(18, 28, 4, 1, L); put(19, 29, 2, 1, RED) },
  sly: ({ M, put }) => { M(15, 24, 1, 1, K); M(16, 23, 2, 1, K); M(18, 24, 1, 1, K); put(18, 28, 4, 1, L); put(22, 27, 1, 1, L) },
  shy: ({ M, put }) => { M(15, 23, 1, 1, K); M(16, 24, 2, 1, K); M(18, 23, 1, 1, K); M(13, 26, 3, 1, '#e8737a'); put(19, 28, 2, 1, L) },
  shock: ({ M, put }) => { M(15, 20, 2, 1, K); M(16, 22, 2, 4, K); put(16, 22, 1, 2, WHITE); put(22, 22, 1, 2, WHITE); put(19, 28, 2, 2, L) },
  sleepy: ({ M, put }) => { M(15, 24, 3, 1, K); put(19, 28, 2, 1, L); put(30, 19, 3, 1, '#8fb4e8'); put(31, 20, 1, 1, '#8fb4e8'); put(30, 21, 3, 1, '#8fb4e8'); put(34, 15, 2, 1, '#8fb4e8'); put(34, 17, 2, 1, '#8fb4e8') },
  angry: ({ M, put }) => { M(15, 21, 1, 1, K); M(16, 22, 2, 1, K); M(16, 24, 2, 2, K); put(19, 28, 2, 1, L); M(18, 29, 1, 1, L) },
  cry: ({ M, put, eyes }) => { eyes(); M(15, 21, 2, 1, K); M(17, 20, 1, 1, K); M(15, 26, 1, 3, '#7db7ee'); put(19, 28, 2, 1, L); M(18, 29, 1, 1, L) },
  wink: ({ put }) => { put(16, 23, 2, 3, K); put(16, 23, 1, 1, WHITE); put(21, 24, 1, 1, K); put(22, 23, 2, 1, K); put(24, 24, 1, 1, K); put(18, 27, 4, 1, L); put(19, 28, 2, 1, RED) },
  glasses: ({ M, put, smile }) => { M(15, 21, 4, 1, '#4a3428'); M(15, 26, 4, 1, '#4a3428'); M(14, 22, 1, 4, '#4a3428'); M(19, 23, 1, 1, '#4a3428'); M(18, 22, 1, 4, '#4a3428'); M(16, 23, 1, 2, K); put(19, 29, 2, 1, L); M(18, 28, 1, 1, L); void smile },
  evil: ({ M }) => { M(14, 21, 2, 1, K); M(16, 22, 2, 1, K); M(16, 23, 2, 3, '#e02d35'); M(16, 24, 1, 1, '#ffd98a'); M(17, 28, 3, 1, '#5a1118'); M(16, 27, 1, 1, '#5a1118'); M(18, 29, 1, 1, WHITE) },
  monocle: ({ eyes, put }) => { eyes(); put(21, 21, 4, 1, GOLD); put(21, 26, 4, 1, GOLD); put(20, 22, 1, 4, GOLD); put(25, 22, 1, 4, GOLD); put(26, 27, 1, 3, GOLD); put(25, 30, 1, 2, GOLD); put(18, 28, 3, 1, L) },
  half: ({ eyes, put }) => { put(20, 19, 8, 6, '#fbf6ea'); put(21, 25, 6, 2, '#fbf6ea'); put(22, 27, 4, 1, '#fbf6ea'); eyes(); put(22, 23, 1, 1, K); put(22, 21, 4, 1, '#8e1f27'); put(17, 28, 3, 1, L) },
  fox: ({ M, put }) => { M(12, 21, 8, 4, '#fbf6ea'); M(13, 25, 7, 1, '#fbf6ea'); M(15, 26, 5, 1, '#fbf6ea'); M(17, 27, 3, 2, '#fbf6ea'); M(12, 21, 4, 1, RED); M(12, 22, 2, 1, RED); M(15, 23, 2, 1, K); M(17, 24, 1, 1, K); M(14, 25, 2, 1, RED); put(19, 28, 2, 1, K) },
  shades: ({ M, put }) => { M(12, 22, 8, 1, '#1f1c26'); M(14, 23, 4, 2, '#1f1c26'); M(15, 25, 2, 1, '#1f1c26'); put(15, 23, 1, 1, '#8a94a2'); put(23, 23, 1, 1, '#8a94a2'); put(18, 28, 4, 1, L); put(22, 27, 1, 1, L) },
  bandage: ({ eyes, smile, put }) => { put(12, 19, 16, 3, '#f4efe6'); put(14, 20, 2, 1, '#cfc2a8'); put(19, 20, 2, 1, '#cfc2a8'); put(24, 20, 2, 1, '#cfc2a8'); eyes(); smile(); put(23, 27, 4, 2, '#f0d8a8'); put(24, 27, 2, 2, '#d9b880') },
  blood: ({ eyes, M, put }) => { eyes(); M(16, 26, 1, 4, '#c02430'); M(15, 28, 1, 2, '#c02430'); put(19, 28, 2, 1, L); M(18, 29, 1, 1, L) },
  plague: ({ M, put }) => { M(12, 21, 8, 4, '#4a3a30'); M(14, 25, 6, 2, '#4a3a30'); M(17, 27, 3, 3, '#4a3a30'); M(18, 30, 2, 3, '#4a3a30'); M(19, 33, 1, 2, '#4a3a30'); M(14, 22, 4, 4, GOLD); M(15, 23, 2, 2, '#a9cdb8'); put(20, 26, 1, 6, '#6b5648') },
  clown: ({ M, put }) => { M(16, 21, 2, 7, '#7db7ee'); M(16, 23, 2, 3, K); put(19, 25, 2, 2, RED); M(16, 27, 1, 1, RED); M(17, 28, 3, 1, RED); M(18, 29, 2, 1, WHITE); M(18, 30, 2, 1, RED) },
  dizzy: ({ M, put }) => { M(15, 23, 1, 1, K); M(17, 23, 1, 1, K); M(16, 24, 1, 1, K); M(15, 25, 1, 1, K); M(17, 25, 1, 1, K); M(12, 27, 3, 1, '#e8737a'); put(17, 28, 1, 1, L); put(18, 29, 1, 1, L); put(19, 28, 1, 1, L); put(20, 29, 1, 1, L); put(21, 28, 1, 1, L); put(22, 29, 1, 1, L) },
  stitch: ({ eyes, put }) => { eyes(); put(16, 28, 8, 1, K); for (const x of [17, 19, 21, 23]) put(x, 27, 1, 3, K) },
  love: ({ M, put }) => { M(14, 23, 2, 1, RED); M(17, 23, 2, 1, RED); M(14, 24, 5, 1, RED); M(15, 25, 3, 1, RED); M(16, 26, 1, 1, RED); M(12, 27, 2, 1, '#e8737a'); put(18, 28, 4, 1, L); put(19, 29, 2, 1, RED) },
  patch: ({ put }) => { put(16, 23, 2, 3, K); put(16, 23, 1, 1, WHITE); put(12, 20, 5, 1, '#1f1c26'); put(17, 21, 5, 1, '#1f1c26'); put(21, 22, 6, 1, '#1f1c26'); put(21, 23, 5, 2, '#1f1c26'); put(22, 25, 3, 1, '#1f1c26'); put(18, 28, 4, 1, L) },
  gems: ({ eyes, smile, M, put }) => { eyes(); smile(); M(14, 26, 1, 3, '#ffd86a'); M(13, 27, 3, 1, '#ffd86a'); M(17, 27, 1, 1, '#8fdcff'); put(19, 18, 2, 3, '#8fdcff'); put(19, 18, 1, 1, WHITE) },
  sewn: ({ put, M }) => { M(15, 22, 3, 1, K); put(16, 23, 2, 3, '#98a39c'); put(16, 24, 1, 1, K); put(22, 23, 2, 3, '#2f6fd6'); put(23, 24, 1, 1, K); put(13, 26, 14, 1, '#b5653c'); for (const x of [14, 19, 25]) put(x, 25, 1, 3, '#b5653c'); put(14, 18, 1, 5, '#b5653c'); put(13, 19, 3, 1, '#b5653c'); M(17, 28, 1, 1, L); put(18, 29, 4, 1, L) },
  blindfold: ({ put }) => { put(11, 22, 18, 3, '#e9e2d2'); put(12, 24, 16, 1, '#c4b99e'); put(14, 23, 3, 1, '#cfc5ad'); put(28, 22, 3, 2, '#d8cfba'); put(29, 24, 2, 3, '#d8cfba'); put(18, 28, 4, 1, L); put(14, 27, 1, 1, '#b98a6c'); put(15, 28, 1, 1, '#b98a6c') },
  yawn: ({ M, put }) => { M(14, 22, 5, 1, K); M(15, 23, 3, 2, WHITE); M(16, 23, 2, 2, '#1d2c66'); put(18, 27, 4, 4, '#6e2029'); put(19, 29, 2, 2, '#ee7f86') },
  laugh: ({ M, put }) => { M(15, 24, 1, 1, K); M(16, 23, 2, 1, K); M(18, 24, 1, 1, K); M(12, 26, 2, 1, '#e8737a'); put(16, 26, 8, 1, WHITE); put(16, 27, 8, 2, L); put(17, 29, 6, 1, RED); put(18, 30, 4, 1, L) },
  asleep: ({ M, put }) => { M(15, 24, 3, 1, K); put(19, 28, 2, 1, L) },
  fangs: ({ M }) => { M(15, 21, 3, 1, K); M(16, 23, 2, 3, '#8e1f27'); M(16, 23, 1, 1, WHITE); M(16, 27, 1, 1, L); M(17, 28, 3, 1, L); M(18, 29, 1, 2, WHITE) },
}

// 宠物的眼睛、鼻子太小，缩完就没了，补上：[列, 行, 宽, 高, 颜色]
const Y = '#ffd98a', PINK = '#f0808c'
const FRUIT = [[6, 45, 7, 3, '#ffd2b4'], [6, 45, 2, 2, WHITE], [7, 45, 1, 2, K], [11, 45, 2, 2, WHITE], [11, 45, 1, 2, K]] // 六个水果的眼睛
const GRUMPY = [[6, 44, 3, 1, K], [11, 44, 3, 1, K], [6, 45, 1, 1, WHITE], [7, 45, 2, 1, K], [11, 45, 2, 1, K], [13, 45, 1, 1, WHITE], [9, 46, 2, 1, '#5d4a50'], [8, 47, 4, 1, '#4a4854']]
const PATCH = {
  'pet.cat': [[8, 45, 1, 2, Y], [11, 45, 1, 2, Y], [9, 47, 2, 1, PINK]], 'pet.dog': [[8, 45, 1, 1, K], [11, 45, 1, 1, K], [8, 46, 4, 2, '#f4e2c8'], [9, 46, 2, 1, K], [9, 48, 2, 1, RED]],
  'pet.frog': [[7, 47, 2, 2, WHITE], [11, 47, 2, 2, WHITE], [8, 48, 1, 1, K], [11, 48, 1, 1, K], [8, 51, 4, 1, '#2f5e2a']], 'pet.raven': [[11, 28, 1, 1, Y]],
 
  'pet.phoenix': [[10, 28, 1, 1, WHITE], [11, 28, 1, 1, K]], 'pet.phoenix~2': [[10, 28, 1, 1, WHITE], [11, 28, 1, 1, K]],
  'pet.chick': [[8, 49, 1, 1, K], [11, 49, 1, 1, K], [9, 50, 2, 1, '#f08a2c']], 'pet.imp': [[8, 45, 1, 1, Y], [11, 45, 1, 1, Y], [8, 47, 4, 1, '#3a0c10']],
  'pet.snake': [[8, 42, 1, 1, Y], [10, 42, 1, 1, Y]], 'pet.wolf': [[8, 45, 1, 1, Y], [11, 45, 1, 1, Y], [9, 47, 2, 1, K]], 'pet.rabbit': [[8, 45, 1, 1, K], [11, 45, 1, 1, K], [9, 46, 2, 1, PINK]],
  'pet.bat': [[6, 28, 1, 1, Y], [8, 28, 1, 1, Y]], 'pet.mouse': [[8, 50, 1, 1, K], [11, 50, 1, 1, K], [9, 52, 2, 1, PINK]],
  'pet.tendinos': [[11, 39, 2, 2, WHITE], [12, 39, 1, 2, K]], 'pet.gostones': [[4, 45, 1, 2, WHITE], [7, 45, 1, 2, WHITE]],
  'pet.panda': [[5, 41, 9, 6, WHITE], [6, 42, 2, 3, '#4a465c'], [11, 42, 2, 3, '#4a465c'], [7, 43, 1, 1, WHITE], [11, 43, 1, 1, WHITE], [9, 45, 1, 1, K], [5, 46, 1, 1, PINK], [13, 46, 1, 1, PINK]],
  'pet.orangeblade': [...FRUIT, [8, 48, 3, 1, L]], 'pet.pineblade': [...FRUIT, [8, 48, 3, 1, L]], 'pet.appleblade': [...FRUIT, [8, 48, 3, 1, L], [9, 49, 1, 1, RED]],
  'pet.berryfist': [...FRUIT, [8, 48, 3, 1, L]], 'pet.peachfist': [...FRUIT, [9, 48, 1, 1, RED]], 'pet.grapefist': [...FRUIT, [8, 48, 3, 1, L], [9, 49, 1, 1, RED]],
  'pet.curlycat': GRUMPY, 'pet.curlycat~2': GRUMPY, 'pet.sheep': [[8, 44, 1, 2, K], [11, 44, 1, 2, K]], 'pet.blossom': [[8, 42, 1, 2, K], [11, 42, 1, 2, K]], 'pet.snail': [[12, 43, 1, 1, K], [16, 43, 1, 1, K]], 'pet.leafling': [[7, 47, 1, 2, K], [11, 47, 1, 2, K]],
}

// 颜色记号先换成几个用不到的颜色，采样以后再换回来
const TOKENS = { '@c': '#01fe01', '@d': '#02fd12', '@l': '#03fc23', '@s': '#04fb34', '@k': '#05fa45', '@h': '#06f956', '@H': '#07f867' }
const back = Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [v, k]))
const lerp = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
/** 背景的渐变换成一条一条的 */
const bands = (x) => x.replace(/<defs>.*?stop-color="(#\w+)".*?stop-color="(#\w+)".*?<\/defs><rect[^>]*>/, (_, a, b) => Array.from({ length: 11 }, (_, i) => `<rect y="${-26 + i * 26}" width="200" height="27" fill="${lerp(a, b, i / 10)}"/>`).join(''))
/** 很淡的光晕不要，接近不透明的当不透明；背景里的照旧 */
const solid = (x) => x.replace(/<(\w+)([^>]*?) opacity="([.\d]+)"([^>]*)>/g, (_, tag, a, q, rest) => (+q >= 0.8 ? `<${tag}${a}${rest}>` : ''))

function encode(g) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  g.forEach((row, y) => row.forEach((k, x) => { if (k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } }))
  if (x1 < 0) return ''
  const pal = [], out = []
  let run = null, n = 0
  const flush = () => { if (n) out.push((n > 1 ? n : '') + run); n = 0 }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = g[y][x]
    let ch = '.'
    if (k) { let i = pal.indexOf(k); if (i < 0) i = pal.push(k) - 1; ch = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]; if (!ch) throw new Error('颜色太多') }
    if (ch !== run) { flush(); run = ch }
    n++
  }
  flush()
  return `${x0},${y0},${x1 - x0 + 1};${pal.map((c) => c.replace('#', '')).join(',')};${out.join('')}`
}

;(async () => {
  const { createServer } = await import(WEB + '/node_modules/vite/dist/node/index.js')
  const vite = await createServer({ root: WEB, configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } })
  const L = await vite.ssrLoadModule('/src/account/look.ts'), A = await vite.ssrLoadModule('/src/account/lookArt.ts'), F = await vite.ssrLoadModule('/src/account/lookPoolArt.ts')
  await vite.close()
  const b = await chromium.launch(), p = await b.newPage()
  await p.setContent('<canvas></canvas>')
  const arts = { 'head.base': A.HEAD }
  for (const [slot, k] of [['wear', 'WEAR'], ['hat', 'HAT'], ['back', 'BACK'], ['hand', 'HAND'], ['pet', 'PET'], ['bg', 'BG']]) for (const id of Object.keys(A[k])) arts[`${slot}.${id}`] = (slot === 'wear' ? A.NECK : '') + A[k][id]
  // 抽卡的：渐变换成 data-p 里写的一种颜色，有第二帧的多采一张
  for (const [key, x] of Object.entries(F.FX_ART)) for (const [k, art] of [['', x.art && (x.pxArt ?? x.art)], ['~2', x.art2]]) if (art) arts[key + k] = ((key.startsWith('wear') ? A.NECK : '') + art).replace(/<(circle|ellipse) class="px-no"[^>]*>|<(circle|ellipse)[^>]*class="px-no"[^>]*>/g, '').replace(/fill="url\(#[^)]*\)" data-p="([^"]+)"/g, 'fill="$1"')
  for (const it of L.LOOK_ITEMS.hair) { arts[`hairBack.${it.id}`] = A.HAIR[it.id][0]; arts[`hair.${it.id}`] = A.HAIR[it.id][1] }
  const out = {}
  for (const [key, raw] of Object.entries(arts)) {
    if (!raw) continue
    const bg = key.startsWith('bg.')
    let x = raw.replace(/@[cdlskhH]/g, (t) => TOKENS[t])
    x = bg ? bands(x) : solid(x)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -26 200 285" width="${W * CELL * SS}" height="${H * CELL * SS}" shape-rendering="crispEdges">${x}</svg>`
    const cells = await p.evaluate(async ({ svg, W, H, n, bg }) => {
      const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await img.decode()
      const cv = document.querySelector('canvas'); cv.width = W * n; cv.height = H * n
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0)
      const d = cx.getImageData(0, 0, cv.width, cv.height).data
      return Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => {
        const m = new Map(); let on = 0
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = ((y * n + j) * cv.width + x * n + i) * 4; if (d[o + 3] < 200) continue; on++; const k = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2]; m.set(k, (m.get(k) ?? 0) + 1) }
        if (on < n * n * (bg ? 0.1 : 0.34)) return null
        return '#' + [...m].sort((a, b) => b[1] - a[1])[0][0].toString(16).padStart(6, '0')
      }))
    }, { svg, W, H, n: CELL * SS, bg })
    // 耳朵最外面只有一格，看着像尖的，去掉
    if (key === 'head.base') for (const r of cells) r.forEach((_, x) => { if (x < 10 || x > 29) r[x] = null })
    for (const [x, y, w, h, k] of PATCH[key] ?? []) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) cells[j][i] = k
    const s = encode(cells.map((r) => r.map((k) => (k && back[k]) || k)))
    if (s) out[key] = s
  }
  for (const [id, f] of Object.entries(FACES)) out[`face.${id}`] = encode(face(f))
  await b.close()
  fs.writeFileSync(WEB + '/src/account/lookPixels.ts', `// 自动生成的，不要手改：tools/looks/pixel.cjs 照着 lookArt.ts 生成（脸在那个脚本里手画）。\n// 每样东西：左上角的列、行、宽；颜色；一格一格从左到右、从上到下，数字是连着几格，点是空的\nexport const PIXELS: Record<string, string> = {\n${Object.entries(out).map(([k, v]) => `  '${k}': '${v}',`).join('\n')}\n}\n`)
  console.log(Object.keys(out).length, '件', Math.round(fs.statSync(WEB + '/src/account/lookPixels.ts').size / 1024), 'KB')
})()
