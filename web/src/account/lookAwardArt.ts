// 传说套装“浴火凤凰”，和最难的成就送的装扮的画（满级成就各送一件，用户 2026-12-30 定的：哪个成就都不送整套），都会动。写法同 lookFxArt.ts。
// 最后的 AURA 是原来就有的传说级装扮，画在 lookArt.ts，这里只加特效
import { at, blink, c, e, flame, fx, type FxArt, g, GRIP, lg, m, p, px, pxBlink, pxRise, r, rg, ring, s, seeds, star, twinkles } from './lookFxArt'

const GOLD = '#f0c558', PALE = '#ffe9a8', DARK = '#a87820', RED = '#d8342a', INK = '#1a1724'
const feather = (f: string, l: string, h: number, w: number) => p(f, `M0 0C${-w} ${-h * 0.3} ${-w * 0.9} ${-h * 0.8} 0 ${-h}C${w * 0.9} ${-h * 0.8} ${w} ${-h * 0.3} 0 0Z`) + p(l, `M0 ${-h * 0.45}C${-w * 0.5} ${-h * 0.6} ${-w * 0.5} ${-h * 0.85} 0 ${-h}C${w * 0.5} ${-h * 0.85} ${w * 0.5} ${-h * 0.6} 0 ${-h * 0.45}Z`) + s('#8e1420', 1.4, `M0 0V${-h * 0.8}`)
const cloud = (f: string, l: string) => p(f, 'M0 20q-14 0-14-11T0 0Q6-14 22-10 34-20 44-6 60-8 60 8 58 20 46 20Z') + s(l, 2, 'M-8 12Q-6 4 4 6 10-6 24-3M34 4Q44-4 52 8')
const embers = (n: number, seed: number, a: string, b: string, y = 250) => seeds(n, seed).map(([x, k, q]) => at(6 + x * 188, y, fx('rise', c(q > 0.5 ? a : b, 0, 0, 1.4 + q * 2), 3 + k * 3, q * 6))).join('')
const halo = (id: string, f: string, x: number, y: number, R: number, sec = 2.4) => at(x, y, rg(id, [[0, f, 0.65], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))

const phoenixWing = (up: number) => ([[-20, 74], [-37, 100], [-54, 118], [-71, 114], [-88, 96], [-106, 70], [-124, 48]] as const).map(([d, h]) => at(84, 152, feather(RED, GOLD, h, 11), d - up)).join('') + ([[-28, 50], [-48, 64], [-68, 64], [-90, 48]] as const).map(([d, h]) => at(84, 152, feather('#ff8a2a', PALE, h, 10), d - up)).join('')
const tail = ([[-168, 96], [-184, 104], [168, 96]] as const).map(([d, h]) => at(100, 158, feather(RED, GOLD, h, 9) + c('#ffd25a', 0, -h + 16, 6) + c('#2456b8', 0, -h + 16, 3), d)).join('')
const PHOENIX: Record<string, FxArt> = {
  'bg.phoenixsky': {
    art: lg('ps', [[0, '#6a1a3c'], [0.45, '#e2553a'], [1, '#ffd27a']]) + r(g('ps', '#d8583c'), 0, -26, 200, 286) + c('#ffb04a', 100, 78, 74) + c('#ffd98a', 100, 78, 64) + c('#fff4cf', 100, 78, 52) + ([[-6, 30, 0.8], [146, 8, 0.75], [140, 150, 1.15], [-24, 168, 1.25]] as const).map(([x, y, k]) => at(x, y, cloud('#ffe0a0', '#fff8e0'), 0, k)).join('') + p('#f7a85a', 'M0 226Q24 206 52 218 78 202 104 218 134 202 160 216 184 206 200 216V260H0Z') + p('#ffe0a0', 'M0 242Q30 226 60 238 92 224 122 238 156 226 200 238V260H0Z'),
    behind: at(100, 78, fx('spin', ring(12, (i, d) => at(0, 0, p('#fff4cf', 'M-5 -78L0 -150 5 -78Z').replace('fill=', `fill-opacity="${i % 2 ? 0.4 : 0.7}" fill=`), d)), 40)) + ([[44, 26, 0], [190, 34, 12]] as const).map(([y, t, d]) => fx('drift', at(0, y, cloud('#fff0c8', '#ffffff'), 0, 0.7), t, d)).join(''),
    front: seeds(8, 51).map(([x, a, b]) => at(x * 210 - 5, -40, fx('fall', feather(b > 0.5 ? RED : '#ff8a2a', PALE, 20, 5), 7 + a * 5, b * 11 + x * 3))).join(''),
    pxBehind: pxBlink(8, 51, ['#fff4cf', '#ffffff']), pxFront: seeds(8, 53).map(([x, a, b]) => fx('pdrop', px(b > 0.5 ? RED : '#ff8a2a', Math.floor(x * 40), 52, 1, 2), 7 + a * 4, b * 10)).join(''),
  },
  'back.phoenixwings': {
    art: tail + m(fx('flap', phoenixWing(0), 2.6)), art2: tail + m(phoenixWing(-7)),
    behind: halo('pg', '#ffb04a', 100, 124, 112, 2) + embers(12, 61, '#ffe08a', '#ff8a2a', 210), pxBehind: pxRise(12, 61, ['#ffe08a', '#ff8a2a']),
  },
  'wear.phoenixrobe': {
    art: p('#7d1420', 'M80 246q0-10 9-10h9v10ZM120 246q0-10-9-10h-9v10Z') + ring(9, (i) => at(100, 172, feather(i % 2 ? '#ff8a2a' : RED, GOLD, 70, 11), 180 + (i - 4) * 11)) + lg('pr', [[0, '#b01c28'], [1, '#e8502c']]) + p(g('pr', '#c42a2c'), 'M72 138q28-10 56 0L136 214q-36 12-72 0Z')
      + p(g('pr', '#c42a2c'), 'M76 138C58 148 42 168 34 194q16 12 32 4C70 184 80 176 84 160ZM124 138C140 146 156 158 168 184q-12 14-28 8C134 180 122 172 116 160Z') + s(GOLD, 4, 'M34 194q16 12 32 4M168 184q-12 14-28 8') + c('@s', 53, 190, 7) + c('@s', 147, 178, 7) + m(at(80, 140, feather('#ff8a2a', PALE, 34, 8), -68) + at(80, 142, feather(RED, GOLD, 28, 7), -92))
      + p('#fff4cf', 'M88 132h24l-12 26Z') + m(s(GOLD, 3.4, 'M87 132L100 160V210')) + p(GOLD, 'M68 184q32 11 64 0l1 11q-33 11-66 0Z') + c(RED, 100, 193, 5.5) + c('#ffb0a0', 98.5, 191, 1.8),
    front: twinkles('#fff4cf', [100, 193, 12], [72, 226], [130, 230], [60, 196, 8]), pxFront: blink('#fff4cf', [20, 43], [14, 48], [26, 49]),
  },
  'hat.phoenixcrown': {
    art: m([[-52, 40], [-32, 50], [-13, 58]].map(([d, h]) => at(94, 52, feather(RED, GOLD, h, 8), d)).join('')) + p(GOLD, 'M58 62L52 38l18 10 8-20 22 16 22-16 8 20 18-10-6 24q-42 14-84 0Z') + p(DARK, 'M58 58q42 14 84 0v8q-42 14-84 0Z') + p('#ff8a2a', 'M100 8c12 8 14 20 8 30l-8 8-8-8c-6-10-4-22 8-30Z') + p(PALE, 'M100 26l5 8-5 9-5-9Z') + m(c(INK, 95.500, 23, 1.600)) + c(RED, 100, 60, 5) + m(c('#8fdcff', 76, 61, 3)),
    front: at(100, 6, fx('flick', flame(22, 9), 0.9)) + twinkles('#fff4cf', [52, 36], [148, 36], [100, 60, 11]), pxFront: blink('#fff4cf', [10, 12], [29, 12]),
  },
  'hand.phoenixstaff': {
    art: s(DARK, 7, 'M151 240L147 84') + s(PALE, 2.4, 'M149 236L146 86') + [-74, -46, 46, 74].map((d) => at(147, 82, feather(RED, GOLD, Math.abs(d) > 60 ? 34 : 42, 7), d)).join('') + c('#ff8a2a', 147, 60, 15) + c('#ffd25a', 147, 60, 11) + c('#fff8e0', 144, 56, 4) + p(GOLD, 'M137 82h20l-5 9h-10ZM141 200h17v5h-17Z') + GRIP,
    art2: s(DARK, 7, 'M151 240L147 84') + s(PALE, 2.4, 'M149 236L146 86') + [-82, -54, 54, 82].map((d) => at(147, 82, feather(RED, GOLD, Math.abs(d) > 60 ? 34 : 42, 7), d)).join('') + c('#ffb04a', 147, 60, 15) + c('#fff0b0', 147, 60, 11) + p(GOLD, 'M137 82h20l-5 9h-10ZM141 200h17v5h-17Z') + GRIP,
    front: at(147, 50, fx('flick', flame(34, 13), 0.8)) + halo('pf', '#ffb04a', 147, 58, 36, 1.6), pxFront: blink('#fff4cf', [29, 9], [33, 16]),
  },
}

const book = (f: string) => p(f, 'M0 12L-24 5V-16L0-9 24-16V5Z') + p('#fff8e4', 'M0 8L-21 2V-17Q-8-17 0-10ZM0 8L21 2V-17Q8-17 0-10Z') + s('#b9a67c', 1.6, 'M-17-10l12 4M-17-5l12 4M17-10l-12 4M17-5l-12 4')
const books = (off: number, still: boolean) => ring(6, (i, d) => { const b = at(0, 0, book(['#a5242a', '#2f5a48', '#3a4a9c'][i % 3]), 0, 0.95); return at(0, 0, at(0, -82, at(0, 0, still ? b : fx('back', b, 24), -(d + off))), d + off) })
const heart = (f: string, k: number) => p(f, `M0 ${8 * k}C${-14 * k} ${-2 * k} ${-8 * k} ${-12 * k} 0 ${-5 * k}C${8 * k} ${-12 * k} ${14 * k} ${-2 * k} 0 ${8 * k}Z`)
const doveWing = p('#ffffff', 'M0 0C-6-22-22-36-42-36c4 8 4 12 0 18 8 2 10 6 8 12 8 0 12 4 12 10 8 2 16 2 22-4Z') + s('#b9c6dc', 1.8, 'M-34-28Q-16-22-4-4M-28-10Q-16-8-6 0')
const dove = (two: boolean) => p('#dfe6f2', 'M-14 20l-22 14 26-2Z') + e('#ffffff', 0, 12, 22, 14) + c('#ffffff', 17, -2, 12) + p('#f0a04a', 'M28-3l11 3-11 4Z') + c(INK, 20, -4, 2) + (two ? at(-2, 8, doveWing, -40, 0.85) : at(-2, 8, fx('beat2', doveWing, 0.42)))
const bellArt = p(DARK, 'M-3 -8h6v8h-6Z') + p(GOLD, 'M0 0C-16 4-16 22-24 34H24C16 22 16 4 0 0Z') + p('#ffe9a8', 'M-4 3C-12 8-12 22-17 32h7C-7 20-8 10-4 3Z') + p(DARK, 'M-25 33h50v6h-50Z') + c(DARK, 0, 42, 5) + star('#a5242a', 0, 21, 7)

const SINGLE: Record<string, FxArt> = {
  'back.godring': {
    pxArt: at(100, 92, `<circle r="78" fill="none" stroke="${GOLD}" stroke-width="12"/>` + ring(8, (_, d) => at(0, 0, p('#ffe08a', 'M-10 -82L0 -112 10 -82Z'), d))), art2: at(100, 92, `<circle r="78" fill="none" stroke="${GOLD}" stroke-width="12"/>` + ring(8, (_, d) => at(0, 0, p('#ffe08a', 'M-10 -82L0 -112 10 -82Z'), d + 22))),
    art: at(100, 92, fx('spin', ring(12, (i, d) => at(0, 0, i % 2 ? p('#ffb04a', 'M-7 -80Q-10 -96 0 -106 10 -96 7 -80Z') : p('#ffe08a', 'M-8 -80Q-14 -100 0 -120 14 -100 8 -80Z'), d)), 26) + `<circle r="78" fill="none" stroke="${DARK}" stroke-width="13"/><circle r="78" fill="none" stroke="${GOLD}" stroke-width="8"/><circle r="62" fill="none" stroke="#ffe9a8" stroke-width="2.6"/>` + fx('back', ring(8, (i, d) => at(0, 0, i % 2 ? c('#a5242a', 0, -78, 4.5) : p('#fff8e0', 'M0 -86l6 8-6 8-6-8Z'), d)), 18)),
    behind: halo('gr', '#ffd86a', 100, 92, 124, 2.8), front: twinkles('#fffbe0', [30, 50, 12], [170, 60, 12], [40, 140], [162, 138]), pxFront: blink('#fffbe0', [6, 12], [34, 14]),
  },
  'hand.goldbell': {
    art: s('#6b5535', 4, 'M147 178V190') + at(147, 192, fx('swing', at(0, 0, bellArt, 0, 1.05), 0.9)) + GRIP, art2: s('#6b5535', 4, 'M147 178V190') + at(147, 192, bellArt, 12, 1.05) + GRIP,
    front: at(147, 218, [0, 1, 2].map((i) => fx('wave', `<circle r="26" fill="none" stroke="#ffe08a" stroke-width="3"/>`, 2.4, i * 0.8)).join('')) + twinkles('#fffbe0', [128, 206], [168, 214]), pxFront: blink('#fffbe0', [23, 44], [35, 46]),
  },
  'bg.idolstage': {
    art: lg('is', [[0, '#1a0f3c'], [0.6, '#7a2f8c'], [1, '#f06aa8']]) + r(g('is', '#4a2068'), 0, -26, 200, 286) + p('#120a2a', 'M0-26H200V-8H0Z') + [24, 74, 126, 176].map((x) => r('#3a2f5c', x - 9, -10, 18, 14, 3) + e('#fff0c8', x, 5, 8, 3)).join('') + at(100, 70, ring(10, (_, d) => at(0, 0, star('#ffd86a', 0, -56, 9), d)) + heart('#ff7ab8', 3.4)) + p('#2a1448', 'M0 206H200V260H0Z') + p('#ffd86a', 'M0 204H200V209H0Z') + seeds(15, 9).map(([x, y, k], i) => at(8 + i * 13.200, 252 + y * 6, c('#0f0822', 0, 0, 9) + r('#0f0822', -9, 0, 18, 18) + (i % 2 ? s(['#7de0ff', '#ffe08a', '#ff8ac0'][i % 3], 3.4, `M${4 + x * 4} -4L${8 + k * 8} -24`) : ''))).join(''),
    behind: ([[24, '#ff8ac0', 0], [74, '#8fdcff', 1.4], [126, '#ffe08a', 0.7], [176, '#c89aff', 2.1]] as const).map(([x, f, d], i) => at(x, 4, lg(`i${i}`, [[0, f, 0.75], [1, f, 0]]) + fx('sweep', p(`url(#$i${i})`, 'M-6 0H6L34 220H-34Z'), 3.4 + i * 0.4, d), (100 - x) * 0.16)).join('') + seeds(9, 33).map(([x, a, b]) => at(8 + x * 184, 250, fx('rise', heart(b > 0.5 ? '#ff8ac0' : '#ffd2e6', 0.7 + b * 0.5), 4.5 + a * 3, b * 8))).join(''),
    front: twinkles('#fff', [40, 30], [160, 44], [100, 6]), pxBehind: pxRise(10, 33, ['#ff8ac0', '#ffe08a', '#8fdcff']), pxFront: pxBlink(5, 33, ['#ffffff']),
  },
  'back.flyingbooks': {
    art: at(100, 98, fx('spin', books(0, false), 24)), art2: at(100, 98, books(14, true)), pxArt: at(100, 98, books(0, true)),
    behind: halo('fb', '#ffe08a', 100, 98, 110) + seeds(8, 15).map(([x, a, b]) => at(x * 200, -40, fx('fall', p('#fff8e4', 'M-5-7H5V7H-5Z') + s('#b9a67c', 1.2, 'M-3-3h6M-3 0h6M-3 3h4'), 7 + a * 5, b * 11))).join(''), pxBehind: seeds(8, 15).map(([x, a, b]) => fx('pdrop', px('#fff8e4', Math.floor(x * 40), 52, 1, 2), 7 + a * 4, b * 9)).join(''),
  },
  'hand.nightlantern': {
    art: s('#1f2450', 7, 'M147 240V92') + s('#6d7ae0', 2.4, 'M145 236V94') + p(GOLD, 'M160 12a40 40 0 1 0 14 62 33 33 0 1 1-14-62Z') + s(GOLD, 2.4, 'M160 14V34') + at(160, 34, p(DARK, 'M-9 0h18l4 6h-26ZM-11 32h22l-4 6h-14Z') + p('#fff0b0', 'M-11 6h22v26h-22Z') + at(0, 31, fx('flick', flame(22, 8), 0.8)) + s(DARK, 2.4, 'M-11 6V32M11 6V32')) + p(GOLD, 'M139 88h17v6h-17Z') + GRIP,
    front: halo('nl', '#ffe08a', 160, 52, 44, 1.8) + seeds(8, 73).map(([x, a, b]) => at(120 + x * 74, 100, fx('mote', c('#fff6a8', 0, 0, 1.6 + b * 1.6), 2.4 + a * 2, b * 4))).join(''), pxFront: blink('#fff6a8', [25, 8], [36, 20], [28, 24]),
  },
  'pet.alleye': {
    art: at(34, 116, fx('bob', m2(fx('beat', p('#ffe9a8', 'M16-4C28-26 46-30 58-24c-4 4-5 8-4 12-6 0-9 3-10 8-6-1-9 1-11 6-6 0-12 0-17-2Z').replace('fill=', 'transform="scale(.62)" fill='), 0.5)) + c(DARK, 0, 0, 21) + c('#fffaf0', 0, 0, 18) + c('#6a4ad0', 0, 1, 11.500) + c('#b49cff', 0, 1, 8) + e(INK, 0, 1, 3.200, 7.500) + c('#fff', -4, -4, 2.600) + m2(s(GOLD, 2.6, 'M8-20L13-29M17-13L25-18')) + s(GOLD, 2.6, 'M0-22V-32') + p('#8fdcff', 'M0 23c-5 7-5 12 0 13 5-1 5-6 0-13Z'), 1.8)),
    art2: at(34, 114, m2(p('#ffe9a8', 'M10-2C16-6 24 0 30 10 24 10 18 10 12 8Z')) + c(DARK, 0, 0, 21) + c('#fffaf0', 0, 0, 18) + c('#6a4ad0', 0, 1, 11.500) + c('#b49cff', 0, 1, 8) + e(INK, 0, 1, 3.200, 7.500) + c('#fff', -4, -4, 2.600)),
    front: halo('ae', '#c9b0ff', 34, 116, 40, 2.2) + twinkles('#fff4cf', [12, 86, 8], [58, 92, 8], [30, 164, 7]), pxFront: blink('#fff4cf', [2, 18], [13, 19]),
  },
  'pet.dove': {
    art: at(36, 116, fx('bob', dove(false), 1.5)), art2: at(36, 116, dove(true)),
    front: seeds(10, 27).map(([x, a, b]) => at(4 + x * 70, 90, fx('drop', r(['#ff8ac0', '#8fdcff', '#ffe08a'][Math.floor(b * 3)], -2, -3, 4, 6, 1), 2 + a * 1.4, b * 4))).join(''), pxFront: blink('#ffe08a', [3, 16], [14, 28]),
  },
  'hand.chess': {
    art: s('#6a4ad0', 3, 'M128 158Q147 172 168 156') + at(147, 128, fx('bob', p('#241a3c', 'M-18 24h36v7h-36Z') + p('#3a2c5c', 'M-13 24C-6 10-8 0-11-12h22C8 0 6 10 13 24Z') + p('#c89aff', 'M-7 22C-3 10-4 0-6-10h4C-2 0-2 12-3 22Z') + p('#241a3c', 'M-15-18h30l-4 7h-22Z') + p('#3a2c5c', 'M-13-18L-17-36l9 7 8-12 8 12 9-7-4 18Z') + c(GOLD, 0, -43, 4) + p(GOLD, 'M-15-14h30v3h-30Z'), 2)) + GRIP,
    front: halo('ch', '#b48cff', 147, 124, 44) + ([[122, 122, 0], [174, 104, 1.1]] as const).map(([x, y, d]) => at(x, y, fx('bob', c('#fff8e4', 0, -8, 5) + p('#fff8e4', 'M-4-4h8l3 12h-14Z') + r('#d9c7a2', -8, 8, 16, 4, 1), 1.5, d))).join('') + twinkles('#e2d2ff', [130, 92, 8], [170, 146, 8]), pxFront: blink('#e2d2ff', [24, 20], [34, 16]),
  },
  'hat.brokenhalo': {
    art: at(100, 20, fx('bob', `<path d="M-44 0A44 13 0 0 1 -12 -12.500M2 -13A44 13 0 0 1 42 -4M44 3A44 13 0 0 1 14 12.300M-2 13A44 13 0 0 1 -41 5" fill="none" stroke="${DARK}" stroke-width="10"/><path d="M-44 0A44 13 0 0 1 -12 -12.500M2 -13A44 13 0 0 1 42 -4M44 3A44 13 0 0 1 14 12.300M-2 13A44 13 0 0 1 -41 5" fill="none" stroke="#ffe08a" stroke-width="5.500"/>` + p(GOLD, 'M-10-24l7-6 3 8-6 3ZM18-26l8 1-3 7-7-2ZM-34-20l6-3 2 6-6 2ZM48-16l6 2-4 6-4-3Z'), 2)),
    front: seeds(8, 39).map(([x, a, b]) => at(58 + x * 84, 24, fx('drop', p('#ffe08a', 'M-3-3l6-1 1 5-5 2Z'), 2 + a * 1.6, b * 4))).join('') + twinkles('#fffbe0', [58, 14, 8], [142, 26, 8]), pxFront: blink('#fffbe0', [11, 6], [28, 9]),
  },
}
function m2(x: string) { return x + `<g transform="scale(-1 1)">${x}</g>` }

const AURA: Record<string, Partial<FxArt>> = {
  'wear.gold': { front: halo('a1', '#ffd86a', 100, 194, 66) + twinkles('#fffbe0', [76, 170], [124, 200], [90, 226], [116, 160, 8]), pxFront: blink('#fffbe0', [15, 40], [25, 46], [18, 50]) },
  'wear.champion': { front: twinkles('#fffbe0', [80, 160], [122, 176], [100, 204, 12], [66, 210, 8]), pxFront: blink('#fffbe0', [16, 38], [24, 41], [20, 47]) },
  'bg.throne': { behind: twinkles('#ffe9a8', [30, 20, 12], [168, 30, 12], [100, -8, 14], [20, 120], [182, 128]) + embers(8, 11, '#ffe9a8', GOLD), pxBehind: pxBlink(9, 11, [PALE, '#ffffff']) },
  'bg.hell': { behind: embers(20, 19, '#ffd27a', '#ff6a3a'), front: embers(7, 57, '#ffd27a', '#ff7a3a'), pxBehind: pxRise(16, 19, ['#ffd27a', '#ff6a3a']), pxFront: pxRise(5, 57, ['#ffd27a']) },
  'bg.aurora': { behind: at(100, -40, (['#7af0b0', '#8fdcff', '#c88af0'] as const).map((f, i) => lg(`ar${i}`, [[0, f, 0], [0.4, f, 0.55], [1, f, 0]]) + `<g transform="rotate(${(i - 1) * 26})">${fx('sweep', p(`url(#$ar${i})`, 'M-16 0H16L40 210H-40Z'), 5 + i, i * 1.7)}</g>`).join('')) + twinkles('#fff', [26, 10], [174, 24], [60, -10, 8], [140, 60, 8]), pxBehind: pxBlink(12, 43, ['#ffffff', '#7af0b0']) },
  'back.flames': { behind: halo('a2', '#ff7a3a', 100, 120, 110, 1.4) + embers(14, 87, '#ffd27a', '#ff6a3a', 200), pxBehind: pxRise(14, 87, ['#ffd27a', '#ff6a3a']) },
  'back.aura': { behind: at(100, 96, fx('spin', ring(16, (i, d) => at(0, 0, p(i % 2 ? '#ffe9a8' : '#ffd25a', 'M-6 -40L0 -150 6 -40Z').replace('fill=', 'fill-opacity=".45" fill='), d)), 30)), front: twinkles('#fffbe0', [28, 60, 12], [172, 70, 12], [44, 150], [160, 160]), pxFront: blink('#fffbe0', [5, 16], [34, 18], [8, 34]) },
  'pet.phoenix': { behind: halo('a3', '#ff9a4a', 50, 130, 52, 1.6), front: twinkles('#fff4cf', [22, 110, 8], [78, 120, 8]), pxFront: blink('#ffe08a', [4, 24], [16, 26]) },
  'pet.owl': { behind: halo('a4', '#ffe08a', 48, 216, 50), front: twinkles('#fff4cf', [20, 184], [76, 192, 8], [30, 246, 8]), pxFront: blink('#fff4cf', [3, 40], [16, 42]) },
}
export const AWARD_ART: Record<string, FxArt> = { ...PHOENIX, ...SINGLE }
export const AURA_ART = AURA
