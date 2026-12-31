// 装扮的动作：小人自己动起来。Q 版拆成手臂、头、身子分别动，像素版一格一格动（lookMoves.css）。
// 做动作时换上配套的表情；戴着面具、眼镜这类特别的脸不换
import { t } from '../i18n/core'
import { decodeLook, type Look } from './look'
import { dollSvg, fxLayer, LAYERS, type Layer } from './lookArt'
import { pixelSvg } from './lookPixel'

/** 每个动作多久一遍（秒）、换什么表情。名字和顺序在 look.ts 的 MOVE_ITEMS */
export const MOVES: Record<string, { s: number; face?: string }> = {
  none: { s: 1 }, wave: { s: 2.6, face: 'smile' }, bow: { s: 3, face: 'calm' }, jump: { s: 1.5, face: 'smile' }, cheer: { s: 2, face: 'smile' }, cry: { s: 1.6, face: 'cry' }, rage: { s: 1.8, face: 'angry' }, doze: { s: 4, face: 'sleepy' },
  dance: { s: 1.8, face: 'wink' }, spin: { s: 2.4, face: 'smile' }, heart: { s: 2.6, face: 'love' }, swing: { s: 1.8, face: 'sly' }, float: { s: 3.6, face: 'calm' }, dead: { s: 4.6, face: 'dizzy' },
  flip: { s: 2.4, face: 'smile' }, kiss: { s: 2.8, face: 'wink' }, aura: { s: 1.6, face: 'angry' }, clones: { s: 3.2, face: 'sly' }, laugh: { s: 2.8, face: 'laugh' },
  // 只在提名、投票、表情包里用，不能选
  raise: { s: 1.8, face: 'smile' }, point: { s: 1.6, face: 'angry' }, gasp: { s: 1.2, face: 'shock' }, vow: { s: 2.6, face: 'smile' }, eye: { s: 2.4, face: 'sly' },
}
const PLAIN = new Set(['calm', 'smile', 'sly', 'shy', 'shock', 'sleepy', 'angry', 'cry', 'wink'])

const g = (cls: string, x: string, style = '') => (x ? `<g class="${cls}"${style ? ` style="${style}"` : ''}>${x}</g>` : '')
// 标准的两条手臂：从肩膀那一笔画到手。宽袖子的衣服认不出来，就整个人一起动
const LEFT = /<path [^>]*d="M7[67] 14\dQ[^"]*"\/>(?:<path [^>]*d="M5\d 17[^"]*"\/>)?<circle cx="56" cy="18\d"[^>]*\/>/
const RIGHT = /<path [^>]*d="M12[34] 14\dQ[^"]*"\/>(?:<path [^>]*d="M145 16[^"]*"\/>)?<circle cx="147" cy="178"[^>]*\/>/
const arms = (body: string) => body.replace(LEFT, (x) => g('mv-l', x)).replace(RIGHT, (x) => g('mv-r', x))

/** 像素画：一行一串字，# 是有颜色的格子 */
const dots = (rows: string, color: string, k = 5) => rows.split('/').flatMap((r, y) => [...r].map((c, x) => (c === '.' ? '' : `<rect x="${x * k}" y="${y * k}" width="${k}" height="${k}" fill="${c === 'o' ? '#fff' : color}"/>`))).join('')
const p = (f: string, d: string) => `<path fill="${f}" d="${d}"/>`
const at = (x: number, y: number, a: string) => `<g transform="translate(${x} ${y})">${a}</g>`
const heart = (px: boolean) => (px ? dots('.#.#./#o###/#####/.###./..#..', '#f0506e', 4) : p('#f0506e', 'M12 22C2 14-1 8 3 3.500 6.500 0 10.500 1.500 12 5 13.500 1.500 17.500 0 21 3.500 25 8 22 14 12 22Z') + p('#ffb3c1', 'M5 6q1-3 4-2-3 1-3 4Z'))
const zed = (px: boolean) => (px ? dots('####/..#./.#../####', '#8fb4e8') : p('#8fb4e8', 'M0 0H17V4L6 15H17V20H-1V16L10 5H0Z'))
const drop = (px: boolean) => (px ? dots('.#./###/#o#', '#6fb7f0', 4) : p('#6fb7f0', 'M6 0C10 7 12 10 12 14a6 6 0 0 1-12 0C0 10 2 7 6 0Z') + p('#d6efff', 'M3 13q0 4 4 4-6 2-4-4Z'))
const puff = (px: boolean) => (px ? dots('.##./####/.##.', '#f4f0ea') : `<circle cx="8" cy="9" r="8" fill="#f4f0ea"/><circle cx="18" cy="7" r="6" fill="#fff"/><circle cx="15" cy="14" r="6" fill="#e4ddd4"/>`)
const starlet = (px: boolean, f = '#ffd45e') => (px ? dots('..#../.###./#####/.###./..#..', f, 3.4) : p(f, 'M10 0l3 7 7 .6-5.400 4.600 1.700 7L10 15.500 3.700 19.200l1.700-7L0 7.600 7 7Z'))
const spark = (px: boolean) => (px ? dots('.#./###/.#.', '#fff4b0', 4) : p('#fff4b0', 'M7 0l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z'))
/** 笑声：往外一道一道的弧线 */
const ha = (px: boolean, side: number) => (px ? `<g transform="scale(${side} 1)">${dots('#./.#/.#/.#/#.', '#ffd45e')}</g>` : `<path d="M0 0Q${side * 11} 14 0 28" fill="none" stroke="#ffd45e" stroke-width="6" stroke-linecap="round"/>`)
const many = (n: number, cls: string, f: (i: number) => [number, number], art: string | ((i: number) => string), gap: number) =>
  Array.from({ length: n }, (_, i) => at(...f(i), g(cls, typeof art === 'string' ? art : art(i), `--i:${i};--g:${gap}s`))).join('')

/** 动作带出来的东西：爱心、眼泪、星星…… */
function extra(id: string, px: boolean): string {
  switch (id) {
    case 'heart': return many(5, 'mv-x-up', (i) => [[64, 150], [112, 160], [40, 120], [138, 124], [90, 140]][i] as [number, number], heart(px), 0.32)
    case 'doze': return many(3, 'mv-x-z', (i) => [138 + i * 7, 58 - i * 6], zed(px), 1.2)
    case 'cry': return many(3, 'mv-x-tl', (i) => [66, 104 + i], drop(px), 0.5) + many(3, 'mv-x-tr', (i) => [122, 104 + i], drop(px), 0.5)
    case 'rage': return many(2, 'mv-x-sl', () => [44, 40], puff(px), 0.5) + many(2, 'mv-x-sr', () => [132, 40], puff(px), 0.5)
    case 'cheer': return many(6, 'mv-x-pop', (i) => [[26, 60], [160, 50], [50, 14], [134, 6], [10, 104], [178, 96]][i] as [number, number], (i) => starlet(px, ['#ffd45e', '#7ed0ff', '#ff9ab8'][i % 3]), 0.12)
    case 'dead': return at(100, 60, g('mv-x-ring', many(3, 'mv-x-hold', (i) => [[-46, -8], [-8, -20], [30, -8]][i] as [number, number], starlet(px), 0)))
    case 'float': return many(6, 'mv-x-mote', (i) => [36 + i * 24, 232 - (i % 3) * 14], spark(px), 0.55)
    case 'swing': return `<path class="mv-x-slash" d="M60 74Q132 30 186 108Q196 134 190 158Q178 96 130 78Q96 66 60 74Z" fill="#fff" opacity="0"${px ? ' shape-rendering="crispEdges"' : ''}/>`
    case 'flip': return many(2, 'mv-x-dust', (i) => [i ? 122 : 60, 236], puff(px), 0) + `<path class="mv-x-arc" d="M34 214C-6 96 40-6 100-12 160-6 206 96 166 214" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="90 700"${px ? ' shape-rendering="crispEdges"' : ''}/>`
    case 'kiss': return many(4, 'mv-x-kiss', () => [66, 96], `<g transform="scale(1.7)">${heart(px)}</g>`, 0.3) + many(5, 'mv-x-pop', (i) => [[8, 40], [-14, 84], [30, 16], [14, 120], [-24, 52]][i] as [number, number], starlet(px, '#ff9ab8'), 0.14)
    case 'aura': return many(8, 'mv-x-mote', (i) => [22 + i * 21, 236 - (i % 3) * 22], spark(px), 0.2) + many(3, 'mv-x-zap', (i) => [[18, 70], [158, 44], [150, 150]][i] as [number, number], px ? dots('..##/.##./####/..#./.#..', '#fff4b0', 5) : p('#fff4b0', 'M14 0 2 18H11L6 36 24 13H14L20 0Z'), 0.42)
    case 'clones': return many(2, 'mv-x-dust', (i) => [i ? 176 : 2, 210], puff(px), 0) + many(4, 'mv-x-poof', (i) => [[-8, 60], [178, 60], [-14, 140], [184, 140]][i] as [number, number], `<g transform="scale(1.8)">${puff(px)}</g>`, 0.05)
    case 'laugh': return many(3, 'mv-x-jl', (i) => [54, 96 + i * 3], drop(px), 0.22) + many(3, 'mv-x-jr', (i) => [134, 96 + i * 3], drop(px), 0.22)
      + many(3, 'mv-x-ha', (i) => [36 - i * 17, 74 - i * 5], ha(px, -1), 0.14) + many(3, 'mv-x-ha', (i) => [164 + i * 17, 74 - i * 5], ha(px, 1), 0.14)
    default: return ''
  }
}
const FLAME = 'M100 252C40 252 6 214 10 160 12 128 30 112 28 82 44 92 46 104 46 112 54 84 46 58 62 30 68 48 76 54 80 62 86 34 84 8 104-22 108 10 122 26 124 58 132 50 136 40 136 26 154 52 148 82 156 108 160 98 162 88 172 80 172 112 188 130 190 160 194 214 160 252 100 252Z'
/** 画在人后面的：气场、分身 */
function under(id: string, px: boolean, copy: (n: number) => string): string {
  if (id === 'aura') return `<g${px ? ' shape-rendering="crispEdges"' : ''}><ellipse class="mv-x-wave" cx="100" cy="246" rx="74" ry="15" fill="none" stroke="#ffe07a" stroke-width="6"/><ellipse class="mv-x-wave mv-x-late" cx="100" cy="246" rx="74" ry="15" fill="none" stroke="#fff4b0" stroke-width="4"/><g class="mv-x-fire"><path d="${FLAME}" fill="#ffb02e" opacity=".55"/><path d="${FLAME}" fill="#ffd45e" opacity=".75" transform="translate(15 37) scale(.85)"/><path d="${FLAME}" fill="#fff6c8" opacity=".85" transform="translate(31 75) scale(.69)"/></g></g>`
  if (id === 'clones') return g('mv-x-c1', copy(1)) + g('mv-x-c2', copy(2)) + g('mv-x-c3', copy(3)) + g('mv-x-c4', copy(4))
  return ''
}

/** 会做动作的小人，不带背景。pet：点了宠物，它单独动 */
export function moveSvg(code: string, move: string, uid: string): string {
  const l0 = decodeLook(code), m = MOVES[move] ?? MOVES.none
  if (!l0) return ''
  const l: Look = m.face && PLAIN.has(l0.face) ? { ...l0, face: m.face } : l0, px = l.style === 'p'
  const swap = (f: (two: boolean) => string) => { const a = f(false), b = f(true); return a === b ? a : `<g class="fx fx-a" style="--t:.8s">${a}</g><g class="fx fx-b" style="--t:.8s">${b}</g>` }
  const glow = (where: 'pxBehind' | 'pxFront') => { const x = fxLayer(l, where); return x ? `<g shape-rendering="crispEdges">${x}</g>` : '' }
  const draw = (...layers: Layer[]) => (px ? swap((two) => pixelSvg(l, layers, two)) : dollSvg(l, uid, layers).replace(/^<ellipse[^>]*\/>/, ''))
  const cut = (side: 'l' | 'r' | 'mid') => pixelSvg(l, ['body'], false, (x, y) => { const s = y < 34 || y > 44 ? 'mid' : x <= 13 ? 'l' : x >= 27 ? 'r' : 'mid'; return s === side })
  const b = (x: string) => g('mv-b', x), h = (x: string) => g('mv-h', x)
  const body = px ? cut('mid') + g('mv-l', cut('l')) + g('mv-r', cut('r')) : arms(draw('body'))
  // 分身不带特效，远的两个画在后面
  const copy = (n: number) => px ? pixelSvg(l, LAYERS.filter((x) => x !== 'bg' && x !== 'pet')) : dollSvg(l, `${uid}c${n}`, LAYERS.filter((x) => x !== 'bg' && x !== 'pet')).replace(/^<ellipse[^>]*\/>/, '')
  return under(move, px, copy) + `<ellipse class="mv-s" cx="100" cy="244" rx="46" ry="7" fill="#000" opacity=".28"/>`
    + b(draw('back') + (px ? glow('pxBehind') : fxLayer(l, 'behind').replaceAll('$', uid)) + h(draw('hairBack')) + body) + g('mv-p', draw('pet'))
    + b(h(px ? draw('head', 'hair', 'hat') : LAYERS.filter((x) => x === 'head' || x === 'hair' || x === 'hat').map((x) => draw(x)).join('')) + g('mv-r', g('mv-i', draw('hand'))) + (px ? glow('pxFront') : fxLayer(l, 'front').replaceAll('$', `${uid}f`)))
    + g('mv-x', extra(move, px))
}

/** 点宠物时它叫什么；没有声音的冒爱心 */
export const PET_SOUNDS: Record<string, () => string> = {
  cat: () => t('喵～##宠物'), luckycat: () => t('喵～##宠物'), curlycat: () => t('喵～##宠物'), dog: () => t('汪！##宠物'), wolf: () => t('嗷呜～##宠物'), frog: () => t('呱##宠物'), duckling: () => t('嘎嘎##宠物'), chick: () => t('叽叽##宠物'), raven: () => t('嘎——##宠物'), owl: () => t('咕咕##宠物'),
  dragon: () => t('吼！##宠物'), stardragon: () => t('吼！##宠物'), trex: () => t('嗷！##宠物'), sheep: () => t('咩～##宠物'), mouse: () => t('吱吱##宠物'), snake: () => t('嘶嘶##宠物'), pony: () => t('咴～##宠物'), robot: () => t('哔哔##宠物'), ghost: () => t('呜～##宠物'), penguin: () => t('嘎！##宠物'),
}
