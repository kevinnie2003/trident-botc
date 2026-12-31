// 装扮的像素版：把 lookPixels.ts 里的格子一层层叠起来，每层自动加一点明暗，外面描一圈深色边
import { COVER, FULL, hatColor, LAYERS, MASKED, palette, shade, tintFor, wearColor, type Layer } from './lookArt'
import type { Look } from './look'
import { PIXELS } from './lookPixels'

const W = 40, H = 57, EDGE = '#160f18'
type Grid = (string | null)[]
const cache = new Map<string, { x: number; y: number; w: number; cells: (string | null)[] }>()
/** 解开一件东西的格子，颜色还是记号 */
function sprite(key: string) {
  const old = cache.get(key)
  if (old) return old
  const [pos, colors, data] = (PIXELS[key] ?? '0,0,1;;').split(';')
  const [x, y, w] = pos.split(',').map(Number)
  const pal = colors.split(',').map((c) => (c.startsWith('@') ? c : `#${c}`))
  const cells: (string | null)[] = []
  for (const [, n, ch] of data.matchAll(/(\d*)([a-zA-Z.])/g)) {
    const color = ch === '.' ? null : pal['abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(ch)]
    for (let i = 0; i < (n ? +n : 1); i++) cells.push(color)
  }
  const out = { x, y, w, cells }
  cache.set(key, out)
  return out
}

/** 帽子盖住头顶时，头发从第几行开始画 */
const HAIR_ROW = 15
const keysOf = (l: Look): Record<Layer, string[]> => {
  const masked = MASKED.has(l.hat)
  return {
    bg: [`bg.${l.bg}`], back: [`back.${l.back}`], hairBack: FULL.has(l.hat) ? [] : [`hairBack.${l.hair}`], body: [`wear.${l.wear}`], pet: [`pet.${l.pet}`],
    head: masked ? [] : ['head.base', `face.${l.face}`], hair: masked ? [] : [`hair.${l.hair}`], hat: [`hat.${l.hat}`], hand: [`hand.${l.hand}`],
  }
}

/** 像素版的 SVG，画布和 Q 版一样大（200×286，y 从 -26 开始） */
export function pixelSvg(l: Look, layers: Layer[] = LAYERS, two = false, /** 只画这些格子（做动作时把手臂单独拿出来） */ keep?: (x: number, y: number) => boolean): string {
  const keys = keysOf(l), bg: Grid = Array(W * H).fill(null), g: Grid = Array(W * H).fill(null)
  for (const layer of layers) {
    const pal = palette(l, layer === 'hat' || layer === 'hand' ? hatColor(l) : wearColor(l)), dye = layer === 'body' ? tintFor(l, 'wear') : layer === 'hat' ? tintFor(l, 'hat') : null, one: Grid = Array(W * H).fill(null)
    for (const key of keys[layer]) {
      const sp = sprite(two && PIXELS[`${key}~2`] ? `${key}~2` : key), top = (layer === 'hair' || layer === 'hairBack') && COVER.has(l.hat) ? HAIR_ROW : 0
      sp.cells.forEach((k, i) => {
        const x = sp.x + (i % sp.w), y = sp.y + Math.floor(i / sp.w)
        if (k && y >= top && x < W && y < H && (!keep || keep(x, y))) one[y * W + x] = pal[k] ?? dye?.(k) ?? k
      })
    }
    if (layer === 'bg') { one.forEach((k, i) => { bg[i] = k }); continue }
    const flat = layer === 'back'
    one.forEach((k, i) => {
      if (!k) {
        // 手里的东西、宠物、帽子和身后的分开：外面也描一圈
        const x = i % W
        if ((layer === 'hand' || layer === 'pet') && g[i] && ((x > 0 && one[i - 1]) || (x < W - 1 && one[i + 1]) || one[i - W] || one[i + W])) g[i] = shade(g[i]!, -0.45)
        return
      }
      const up = one[i - W], down = one[i + W], left = i % W ? one[i - 1] : null
      g[i] = flat ? k : !down ? shade(k, -0.2) : !up || (!left && layer !== 'head') ? shade(k, 0.16) : k
    })
  }
  const paths = new Map<string, string>()
  const add = (color: string, x: number, y: number, n: number) => paths.set(color, (paths.get(color) ?? '') + `M${x * 5} ${y * 5 - 26}h${n * 5}v5h-${n * 5}z`)
  for (let y = 0; y < H; y++) {
    let from = 0, last: string | null = null
    for (let x = 0; x <= W; x++) {
      const i = y * W + x
      const k = x === W ? null : g[i] ?? ((x > 0 && g[i - 1]) || (x < W - 1 && g[i + 1]) || g[i - W] || g[i + W] ? EDGE : bg[i])
      if (k === last && x < W) continue
      if (last) add(last, from, y, x - from)
      from = x; last = k
    }
  }
  return `<g shape-rendering="crispEdges">${[...paths].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('')}</g>`
}
