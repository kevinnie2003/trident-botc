// 传说套装“浴火凤凰”，和最难的成就送的装扮的画（满级成就各送一件，用户 2026-12-30 定的：哪个成就都不送整套），都会动。写法同 lookFxArt.ts。
// 最后的 AURA 是原来就有的传说级装扮，画在 lookArt.ts，这里只加特效
import { at, blink, c, e, flame, fx, type FxArt, g, GRIP, lg, m, p, px, pxBlink, pxRise, r, rg, ring, s, seeds, star, twinkles } from './lookFxArt'

const GOLD = '#f0c558', PALE = '#ffe9a8', DARK = '#a87820', RED = '#d8342a', INK = '#1a1724'
const feather = (f: string, l: string, h: number, w: number) => p(f, `M0 0C${-w} ${-h * 0.3} ${-w * 0.9} ${-h * 0.8} 0 ${-h}C${w * 0.9} ${-h * 0.8} ${w} ${-h * 0.3} 0 0Z`) + p(l, `M0 ${-h * 0.45}C${-w * 0.5} ${-h * 0.6} ${-w * 0.5} ${-h * 0.85} 0 ${-h}C${w * 0.5} ${-h * 0.85} ${w * 0.5} ${-h * 0.6} 0 ${-h * 0.45}Z`) + s('#8e1420', 1.4, `M0 0V${-h * 0.8}`)
const cloud = (f: string, l: string) => p(f, 'M0 20q-14 0-14-11T0 0Q6-14 22-10 34-20 44-6 60-8 60 8 58 20 46 20Z') + s(l, 2, 'M-8 12Q-6 4 4 6 10-6 24-3M34 4Q44-4 52 8')
const embers = (n: number, seed: number, a: string, b: string, y = 250) => seeds(n, seed).map(([x, k, q]) => at(6 + x * 188, y, fx('rise', c(q > 0.5 ? a : b, 0, 0, 1.4 + q * 2), 3 + k * 3, q * 6))).join('')
const halo = (id: string, f: string, x: number, y: number, R: number, sec = 2.4) => at(x, y, rg(id, [[0, f, 0.65], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))

const plume = (f: string, h: number, w: number) => p('#ffd25a', `M0 0C${-w} ${-h * 0.35} ${-w} ${-h * 0.85} 0 ${-h}C${w} ${-h * 0.85} ${w} ${-h * 0.35} 0 0Z`) + p(f, `M0 0C${-w * 0.7} ${-h * 0.34} ${-w * 0.62} ${-h * 0.72} 0 ${-h * 0.84}C${w * 0.62} ${-h * 0.72} ${w * 0.7} ${-h * 0.34} 0 0Z`) + s('#ffe9a8', 1.6, `M0 0V${-h * 0.8}`)
/** 长尾羽：一条弯弯的羽轴，尾端一个眼斑 */
const eyeTail = (d: string, x: number, y: number, deg: number, k = 1) => s('#ffd25a', 9 * k, d) + s('#e0322a', 5 * k, d) + at(x, y, p('#ffd25a', 'M0 14C-15 8-14-12 0-24 14-12 15 8 0 14Z') + p('#ff5a2a', 'M0 9C-10 5-9-8 0-16 9-8 10 5 0 9Z') + c('#1fa0a8', 0, 0, 5.5) + c('#16305c', 0, 0, 2.8), deg, k)
// 凤凰套装：天色要深，红金的翅膀才看得清；尾羽要伸到衣服外面（用户 2026-12-31 说原来的看不出是凤凰）
const phoenixWing = (up: number) => ([[-116, 66], [-100, 92], [-84, 112], [-68, 126], [-52, 136], [-37, 138], [-23, 126]] as const).map(([d, h], i) => at(82, 156, plume(i % 2 ? '#ff5a2a' : '#e0322a', h, 12), d - up)).join('') + ([[-104, 48], [-84, 66], [-64, 76], [-45, 78]] as const).map(([d, h]) => at(82, 156, plume('#ff8a2a', h, 11), d - up)).join('')
const tail = m(eyeTail('M96 176Q56 184 30 206', 18, 214, -128) + eyeTail('M98 180Q66 200 46 228', 36, 240, -140, 0.9))
/** 头上三根带金珠的冠羽 */
const CREST = s('#ff5a2a', 3.4, 'M100-4Q88-8 80-2M102-6Q92-18 82-18M106-7Q102-20 96-24') + c('#ffd25a', 79, -1, 3.6) + c('#ffd25a', 80, -18, 3.6) + c('#ffd25a', 95, -23, 3)
const PHOENIX: Record<string, FxArt> = {
  'bg.phoenixsky': {
    art: lg('ps', [[0, '#1b1038'], [0.55, '#5a1a4c'], [1, '#d8523a']]) + r(g('ps', '#4a1846'), 0, -26, 200, 286) + c('#c8443a', 100, 78, 74) + c('#ff9a4a', 100, 78, 62) + c('#ffe0a0', 100, 78, 50) + ([[-16, 2, 0.8], [150, -14, 0.8]] as const).map(([x, y, k]) => at(x, y, cloud('#7a2f5c', '#e89a7a'), 0, k)).join('') + p('#a83a4a', 'M0 226Q24 206 52 218 78 202 104 218 134 202 160 216 184 206 200 216V260H0Z') + p('#f0a05a', 'M0 244Q30 228 60 240 92 226 122 240 156 228 200 240V260H0Z'),
    behind: at(100, 78, fx('spin', ring(12, (i, d) => at(0, 0, p('#ffce8a', 'M-5 -78L0 -150 5 -78Z').replace('fill=', `fill-opacity="${i % 2 ? 0.2 : 0.4}" fill=`), d)), 40)) + fx('drift', at(0, 12, cloud('#8a3a62', '#f0a88a'), 0, 0.7), 44),
    front: seeds(8, 51).map(([x, a, b]) => at(x * 210 - 5, -40, fx('fall', feather(b > 0.5 ? '#ff5a2a' : '#ffb04a', PALE, 20, 5), 7 + a * 5, b * 11 + x * 3))).join(''),
    pxBehind: pxBlink(8, 51, ['#ffe0a0', '#ffce8a']), pxFront: seeds(8, 53).map(([x, a, b]) => fx('pdrop', px(b > 0.5 ? '#ff5a2a' : '#ffb04a', Math.floor(x * 40), 52, 1, 2), 7 + a * 4, b * 10)).join(''),
  },
  'back.phoenixwings': {
    art: tail + m(fx('flap', phoenixWing(0), 2.6)), art2: tail + m(phoenixWing(-7)),
    behind: halo('pg', '#ff8a3a', 100, 110, 116, 2) + embers(12, 61, '#ffe08a', '#ff8a2a', 210), pxBehind: pxRise(12, 61, ['#ffe08a', '#ff8a2a']),
  },
  'wear.phoenixrobe': {
    art: p('#7d1420', 'M80 246q0-10 9-10h9v10ZM120 246q0-10-9-10h-9v10Z') + ring(9, (i) => at(100, 172, feather(i % 2 ? '#ff8a2a' : RED, GOLD, 70, 11), 180 + (i - 4) * 11)) + lg('pr', [[0, '#b01c28'], [1, '#e8502c']]) + p(g('pr', '#c42a2c'), 'M72 138q28-10 56 0L136 214q-36 12-72 0Z')
      + p(g('pr', '#c42a2c'), 'M76 138C58 148 42 168 34 194q16 12 32 4C70 184 80 176 84 160ZM124 138C140 146 156 158 168 184q-12 14-28 8C134 180 122 172 116 160Z') + s(GOLD, 4, 'M34 194q16 12 32 4M168 184q-12 14-28 8') + c('@s', 53, 190, 7) + c('@s', 147, 178, 7) + m(at(80, 140, feather('#ff8a2a', PALE, 34, 8), -68) + at(80, 142, feather(RED, GOLD, 28, 7), -92))
      + p('#fff4cf', 'M88 132h24l-12 26Z') + m(s(GOLD, 3.4, 'M87 132L100 160V210')) + p(GOLD, 'M68 184q32 11 64 0l1 11q-33 11-66 0Z') + c(RED, 100, 193, 5.5) + c('#ffb0a0', 98.5, 191, 1.8),
    front: twinkles('#fff4cf', [100, 193, 12], [72, 226], [130, 230], [60, 196, 8]), pxFront: blink('#fff4cf', [20, 43], [14, 48], [26, 49]),
  },
  'hat.phoenixcrown': {
    art: m([[-60, 38], [-40, 48], [-22, 50]].map(([d, h]) => at(94, 52, plume(d === -40 ? '#ff5a2a' : '#e0322a', h, 8), d)).join('')) + p(GOLD, 'M58 62L54 42l18 8 10-12 18 8 18-8 10 12 18-8-4 20q-42 14-84 0Z') + p(DARK, 'M58 58q42 14 84 0v8q-42 14-84 0Z') + c(RED, 100, 62, 5) + m(c('#8fdcff', 76, 61, 3))
      + CREST + p('#ffd25a', 'M84 52C80 30 100 26 94 8 92-6 114-10 118 4 121 18 108 24 114 38 116 46 112 52 108 54Z') + p('#ff5a2a', 'M89 50C88 34 105 28 99 9 98-2 112-4 114 6 116 16 103 24 108 38 110 45 108 49 105 51Z') + p('#ffe9a8', 'M116 0L133 7 116 11Z') + p(DARK, 'M118 6L133 7 116 11Z') + c('#ffffff', 108, 3, 4) + c(INK, 109, 3, 2.4),
    front: twinkles('#fff4cf', [52, 36], [148, 36], [100, 62, 11], [80, -14, 8]), pxFront: blink('#fff4cf', [10, 12], [29, 12]),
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

// 凤凰：侧身扬着翅膀，三根带眼斑的长尾羽垂到脚边（用户 2026-12-31 说原来的看不出是凤凰）
const petTail = eyeTail('M30 156Q12 176 12 204', 11, 214, 184, 0.75) + eyeTail('M40 158Q50 176 47 200', 46, 210, 176, 0.75) + eyeTail('M34 158Q26 186 30 224', 30, 236, 178, 0.85)
const petWing = (up: number) => ([[-46, 38], [-35, 50], [-23, 60], [-11, 64], [1, 57]] as const).map(([d, h], i) => at(36, 148, plume(i % 2 ? '#ff5a2a' : '#e0322a', h, 9), d - up)).join('') + ([[-44, 32], [-26, 37], [-8, 35]] as const).map(([d, h]) => at(36, 148, plume('#ff8a2a', h, 8), d - up)).join('')
const PET_BODY = p('#ffd25a', 'M56 112C67 119 60 131 57 141 56 158 40 167 27 161 15 155 21 140 33 136 43 132 38 125 41 118 44 110 50 108 56 112Z') + p('#ff5a2a', 'M54 115C61 120 55 131 53 140 51 154 39 162 29 157 21 152 27 144 36 140 46 135 42 125 45 119 47 114 50 113 54 115Z') + s('#ff5a2a', 2.8, 'M47 112Q41 104 35 105M50 110Q47 99 41 95M54 110Q55 100 52 94') + c('#ffd25a', 34, 105, 3) + c('#ffd25a', 40, 94, 3) + c('#ffd25a', 52, 92, 2.8) + p('#8a4a14', 'M58 114L73 121 58 126Z') + p('#ffc02a', 'M59 116.500L69 120.600 59 123Z') + c('#ffffff', 53, 120, 3.6) + c(INK, 54, 120, 2.2)
/** 像素版：整块的颜色，细羽毛缩小了看不清 */
const petPx = (up: number) => s('#ffd25a', 6, 'M28 158V228M40 158Q48 180 46 206M20 156Q8 176 10 206') + [[10, 212], [28, 236], [46, 212]].map(([x, y]) => p('#ff5a2a', `M${x} ${y - 14}l9 14-9 12-9-12Z`) + r('#1fa0a8', x - 3, y - 4, 6, 7)).join('')
  + at(36, 150, p('#e0322a', 'M0 0L-34-26-32-44-24-42-22-62-13-58-6-72 2-62 6-40Z') + p('#ffd25a', 'M-34-26L-32-44-24-42-26-34ZM-24-42L-22-62-13-58-16-44ZM-13-58L-6-72 2-62-4-48Z') + p('#ff8a2a', 'M0-2L-20-20-10-34 2-32Z'), -up) + p('#ff5a2a', 'M44 112h14v22l-4 20-14 8H26l-4-12 18-10Z') + p('#ffc02a', 'M58 117h11v6H58Z') + r('#ffd25a', 40, 100, 5, 10) + r('#ffd25a', 50, 96, 5, 14)
const AURA: Record<string, Partial<FxArt>> = {
  'bg.throne': { behind: twinkles('#ffe9a8', [30, 20, 12], [168, 30, 12], [100, -8, 14], [20, 120], [182, 128]) + embers(8, 11, '#ffe9a8', GOLD), pxBehind: pxBlink(9, 11, [PALE, '#ffffff']) },
  'bg.aurora': { behind: at(100, -40, (['#7af0b0', '#8fdcff', '#c88af0'] as const).map((f, i) => lg(`ar${i}`, [[0, f, 0], [0.4, f, 0.55], [1, f, 0]]) + `<g transform="rotate(${(i - 1) * 26})">${fx('sweep', p(`url(#$ar${i})`, 'M-16 0H16L40 210H-40Z'), 5 + i, i * 1.7)}</g>`).join('')) + twinkles('#fff', [26, 10], [174, 24], [60, -10, 8], [140, 60, 8]), pxBehind: pxBlink(12, 43, ['#ffffff', '#7af0b0']) },
  'pet.phoenix': {
    art: petTail + PET_BODY + fx('sway', petWing(0), 1.6), pxArt: petPx(0), art2: petPx(9),
    behind: halo('a3', '#ff9a4a', 34, 146, 60, 1.6), front: twinkles('#fff4cf', [8, 84, 8], [64, 96, 8], [14, 238, 7]), pxFront: blink('#ffe08a', [2, 14], [14, 17]),
  },
}
export const AWARD_ART: Record<string, FxArt> = { ...PHOENIX, ...SINGLE }
export const AURA_ART = AURA
