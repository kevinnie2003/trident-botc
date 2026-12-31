// 传说套装第四批，玩家点名要的两套：缝魂人、过客（盲眼浪人，用户 2026-12-31 定的名字）。写法和工具同 lookFxArt.ts；头发、脸不会动，在 lookArt.ts 的清单里引用
import { at, band, blink, c, e, falling, fx, type FxArt, g, GRIP, lg, m, p, pxBlink, pxFalling, pxRise, r, rg, ring, s, seeds, twinkles } from './lookFxArt'

const NAVY = '#232a45', LINE = '#4a5578', INK = '#171a2b', THREAD = '#b5653c', ASH = '#8d9ca6', ASH2 = '#6d7c88'
const glow = (id: string, f: string, x: number, y: number, R: number, sec = 2.4, q = 0.6) => at(x, y, rg(id, [[0, f, q], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))
/** 一道缝线：沿着线隔一段钉一针 */
const stitch = (x1: number, y1: number, x2: number, y2: number, n: number, k = 3.2, f = THREAD, w = 1.8) => {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = (-dy / L) * k, ny = (dx / L) * k
  return s(f, w, `M${x1} ${y1}L${x2} ${y2}` + Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, x = x1 + dx * t, y = y1 + dy * t; return `M${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}L${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}` }).join(''))
}

// ——— 缝魂人 ———
/** 灰蓝长发，两边低低地扎起来垂在肩上 */
export const SOUL_HAIR: [string, string] = [
  p(ASH2, 'M52 88C44 46 72 30 100 30s56 16 48 58l4 48q-14 12-30 4H78q-16 8-30-4Z'),
  p(ASH, 'M54 104C44 54 72 33 101 33s55 20 45 71c-3-14-8-24-15-32-3 10-6 16-11 21 0-10-3-18-8-25-4 12-10 20-18 27 1-9 0-15-2-21-6 10-13 17-21 21-6 4-12 4-17 9Z')
  + s('#b4c1c9', 2.4, 'M84 40Q66 50 62 74M112 40Q132 50 138 76M98 38Q92 48 90 60')
  + m(p(ASH, 'M54 96C40 112 38 134 46 152q8 6 16 0c6-16 6-38-2-56Z') + s('#b4c1c9', 2, 'M50 112Q46 130 51 146') + r(INK, 45, 150, 18, 7, 3) + p(ASH, 'M46 156C40 166 42 180 50 188q2-7 5-3 3 4 4-3 6-8 3-26Z')),
]
/** 一只灰眼一只蓝眼，脸上缝过 */
export const SOUL_FACE = (() => {
  const eye = (x: number, f: string) => e('#fff', x, 98, 6.4, 6.2) + c(f, x, 98.6, 4.6) + c('#15171f', x, 98.6, 2) + c('#fff', x + 1.6, 96.4, 1.5) + s('#2a2430', 2.8, `M${x - 8} 95q8-7 16 0`)
  return eye(83, '#98a39c') + eye(117, '#2f6fd6') + stitch(70, 108, 130, 108, 5, 2.6) + stitch(74, 64, 74, 92, 3, 2.6) + stitch(76, 108, 82, 122, 2, 2.4) + s('#7a3a34', 2.6, 'M88 114.500q12 9 24 0')
})()

/** 飘着的小魂：歪着的脸，嘴缝住了 */
const soul = (f: string, l: string, k = 1) => at(0, 0, p(f, 'M-15 -4C-17-20-8-27 1-27S18-19 16-3C15 8 20 12 27 11 20 21 7 19-1 14-11 9-14 4-15-4Z') + p(l, 'M-10 -8C-11-18-6-22 0-23-5-18-7-14-6-6Z') + e(INK, -5, -9, 2.8, 4) + e(INK, 7, -8, 2.4, 3.4) + s(INK, 1.6, 'M-5 2H8M-2-1v5M2-1v5M6-1v5'), 0, k)
const SOULS = [[26, 62, -10, 1], [176, 54, 8, 0.92], [18, 134, 6, 0.8], [184, 126, -8, 0.86], [58, 12, -14, 0.74], [146, 8, 12, 0.8]] as const
const quilt = 'M80 142V204M92 139V206M104 139V206M116 141V204M72 154H128M71 168H130M70 182H131M68 196H133'
const PATCHER: Record<string, FxArt> = {
  'bg.seamnight': {
    art: lg('sm', [[0, '#1c1f38'], [0.6, '#4a4a72'], [1, '#8a7a94']]) + r(g('sm', '#3a3c60'), 0, -26, 200, 286) + p('#5d5a86', 'M0 -26H86L62 30 90 78 54 128 74 176 0 200Z') + p('#39395e', 'M200 -26H140L160 40 132 92 156 146 200 158Z') + c('#e6e2d4', 118, 44, 34) + c('#c9c4b4', 108, 36, 6) + c('#c9c4b4', 130, 56, 8)
      + stitch(86, -26, 62, 30, 4, 6, '#d8a98a', 2.4) + stitch(62, 30, 90, 78, 4, 6, '#d8a98a', 2.4) + stitch(90, 78, 54, 128, 4, 6, '#d8a98a', 2.4) + stitch(54, 128, 74, 176, 4, 6, '#d8a98a', 2.4) + stitch(140, -26, 160, 40, 4, 6, '#d8a98a', 2.4) + stitch(160, 40, 132, 92, 4, 6, '#d8a98a', 2.4) + stitch(132, 92, 156, 146, 4, 6, '#d8a98a', 2.4)
      + p('#232540', 'M0 204Q50 190 100 200T200 196V260H0Z') + p('#2f3154', 'M0 222Q60 210 110 220T200 214V260H0Z'),
    behind: glow('smg', '#c8c4ff', 118, 44, 70, 3, 0.4), front: seeds(6, 41).map(([x, k, q]) => at(10 + x * 180, 250, fx('rise', c(q > 0.5 ? '#a8c8ff' : '#d8c8ff', 0, 0, 1.6 + q * 2), 4 + k * 3, q * 6))).join(''), pxBehind: pxBlink(6, 41, ['#c8c4ff', '#ffffff']), pxFront: pxRise(6, 41, ['#a8c8ff', '#d8c8ff']),
  },
  'back.lostsouls': {
    art: SOULS.map(([x, y, d, k], i) => at(x, y, fx('bob', soul(i % 2 ? '#a8b8e0' : '#c4b8e4', '#eef0ff', k), 2.2 + i * 0.3, i * 0.5), d)).join(''), art2: SOULS.map(([x, y, d, k], i) => at(x, y - 5, soul(i % 2 ? '#a8b8e0' : '#c4b8e4', '#eef0ff', k), d)).join(''),
    behind: glow('ls', '#8f9cff', 100, 96, 112, 2.8, 0.55) + `<g fill="none">${s('#b8c0ff" stroke-opacity=".55" stroke-dasharray="7 7', 2, 'M20 148C-6 90 40-6 104-10S214 92 178 150')}</g>`, front: twinkles('#dfe4ff', [40, 34, 8], [166, 92, 8], [30, 100, 7]), pxFront: blink('#dfe4ff', [8, 8], [33, 18], [6, 24]),
  },
  'wear.quiltcoat': {
    art: m(s(NAVY, 17, 'M87 204V230') + p('#f4f4f2', 'M75 245q0-14 13-14h10v14Z') + r(INK, 75, 242, 23, 4, 1.5))
      + p(NAVY, 'M74 140q26-9 52 0C132 164 134 186 136 206q-36 11-72 0C66 186 68 164 74 140Z') + s(LINE, 1.6, quilt) + p('@s', 'M88 137q12 12 24 0Z') + s(INK, 2.4, 'M87 138q13 13 26 0')
      + s('@s', 14, 'M76 146Q58 160 57 174') + p(NAVY, 'M80 140C62 146 50 158 44 174q12 12 28 8 2-14 12-24Z') + s(LINE, 1.6, 'M50 164q12 10 26 8M60 152q10 8 20 6M62 178l8-24') + c('@s', 56, 187, 7) + stitch(49, 181, 63, 183, 3, 2.4, THREAD, 1.6)
      + s('@s', 14, 'M124 146Q142 156 145 166') + s(INK, 4, 'M128 142l-6 14') + stitch(134, 146, 129, 160, 3, 2.6, THREAD, 1.6) + stitch(138, 170, 152, 165, 3, 2.4, THREAD, 1.6) + c('@s', 147, 178, 7),
    front: glow('qc', '#8f9cff', 100, 172, 30, 2.4, 0.35), pxFront: blink('#b8c0ff', [17, 38], [24, 43]),
  },
  'hand.soulneedle': {
    art: p('#e8edf6', 'M147 -22L153 6V196L147 232 141 196V6Z') + p('#a9b4c8', 'M147 -22L153 6V196L147 232Z') + `<ellipse cx="147" cy="10" rx="3" ry="11" fill="${INK}"/>` + s(THREAD, 3.4, 'M147 8C176 6 186 34 168 50S130 74 146 96 184 112 172 138 140 150 150 164') + s('#e09a6c', 1.2, 'M149 7C174 7 183 34 167 49') + s(THREAD, 5, 'M139 164l16 6M139 171l16 6M139 178l16 6') + GRIP,
    front: glow('sn', '#a8b4ff', 147, 0, 40, 2, 0.5) + twinkles('#fff', [147, -16, 12], [170, 48, 8], [172, 132, 8]) , pxFront: blink('#ffffff', [29, 0], [34, 15], [34, 31]),
  },
}

// ——— 过客 ———
const STRAW = '#c9a25c', STRAW2 = '#a07a3c', STRAW3 = '#e6c987', CLOTH = '#3c4a5e', CLOTH2 = '#2a3546', SCARF = '#a5302c'
/** 蒙眼的布，结打在右边 */
export const BLIND_FACE = p('#e9e2d2', 'M55 89Q100 80 145 89L144 105Q100 98 56 105Z') + s('#c4b99e', 1.8, 'M62 95Q100 88 138 95M66 101Q100 95 134 101') + p('#d8cfba', 'M143 90l22 2-5 8-18-2ZM142 98l17 14-9 3-10-12Z') + s('#7a3a34', 2.6, 'M92 115q8 3 15-1') + s('#b98a6c', 2, 'M70 110l9 9M74 109l3 7')
const maple = (k = 1) => at(0, 0, p('#d8542c', 'M0 -9L2.500 -4 7 -6 5.500 -1 10 1 5 4 6 8 0 6-6 8-5 4-10 1-5.500 -1-7 -6-2.500 -4Z') + s('#8a2c18', 1.2, 'M0 6V11'), 0, k)
const straws = (y: number, w: number, h: number, f: string) => p(f, `M${100 - w * 0.62} ${y}Q100 ${y - 14} ${100 + w * 0.62} ${y}L${100 + w} ${y + h}` + Array.from({ length: 12 }, (_, i) => `L${(100 + w - ((i + 0.5) * w * 2) / 12).toFixed(1)} ${y + h + (i % 2 ? 9 : 1)}`).join('') + `L${100 - w} ${y + h}Z`)
const scarf = (a: number) => p(SCARF, `M118 140C142 ${128 - a} 158 ${146 + a} 178 ${130 - a}L196 ${134 + a} 186 ${146 - a} 194 ${158 + a}C168 ${156 + a} 152 ${166 - a} 122 154Z`) + p('#7e2220', `M120 148C146 ${142 - a} 160 ${156 + a} 186 ${146 - a}L194 ${158 + a}C168 ${156 + a} 152 ${166 - a} 122 154Z`)
const reeds = (x: number, h: number, d: number) => at(x, 256, fx('sway', s('#5a4a3a', 2.6, `M0 0Q${d * 4} ${-h * 0.5} ${d * 12} ${-h}`) + at(d * 12, -h, p('#e8dcc4', 'M0 4C-7-6-5-22 2-32 9-20 7-6 0 4Z') + p('#cdbc9c', 'M0 4C2-8 2-20 2-32 9-20 7-6 0 4Z'), d * 16), 2.6 + (h % 7) * 0.2, (x % 5) * 0.4))
const RONIN: Record<string, FxArt> = {
  'bg.reedmoon': {
    art: lg('rn', [[0, '#16233c'], [0.55, '#4a5a78'], [1, '#c0906c']]) + r(g('rn', '#33435e'), 0, -26, 200, 286) + c('#f2e6c4', 100, 56, 62) + c('#fbf4de', 100, 56, 55) + p('#2f3b54', 'M0 176L40 130 78 168 122 118 164 160 200 134V260H0Z') + p('#27304a', 'M0 200Q60 182 110 196T200 188V260H0Z') + p('#1c2238', 'M0 226Q70 214 120 224T200 218V260H0Z')
      + [[14, 96, 1], [30, 74, -1], [48, 60, 1], [156, 66, -1], [172, 90, 1], [188, 72, -1], [4, 62, 1]].map(([x, h, d]) => reeds(x, h, d)).join(''),
    behind: glow('rng', '#fff0c0', 100, 56, 96, 3.4, 0.45) + [[30, 34, 0], [72, 28, 12]].map(([y, t, d]) => fx('drift', e('#c8d0e0" fill-opacity=".45', 0, y, 46, 5), t, d)).join(''), front: falling(6, 53, (b) => maple(0.7 + b * 0.4)), pxBehind: pxBlink(4, 53, ['#fff0c0']), pxFront: pxFalling(6, 53, ['#d8542c', '#f08a4a']),
  },
  'back.strawcape': {
    art: straws(136, 62, 84, STRAW2) + straws(134, 57, 58, STRAW) + straws(132, 50, 32, STRAW3) + s(STRAW2, 1.8, 'M62 150L46 206M76 150L66 212M124 150L134 212M138 150L154 206') + fx('sway', scarf(0), 1.5), art2: straws(136, 62, 84, STRAW2) + straws(134, 57, 58, STRAW) + straws(132, 50, 32, STRAW3) + scarf(7),
    behind: glow('stc', '#ffd9a0', 100, 150, 96, 3, 0.4), front: at(0, 0, falling(2, 23, () => maple(0.8))), pxFront: blink('#ffe9c0', [10, 36], [36, 28]),
  },
  'wear.roninrobe': {
    art: m(s('@s', 11, 'M89 222V236') + s('#8a6a40', 5, 'M80 244H98') + s('#8a6a40', 2.6, 'M84 236l5 7 5-7')) + p('#6a6458', 'M70 184H130L140 230q-12 6-22 2l-4 4-14-22-14 22-4-4q-10 4-22-2Z') + s('#4e493f', 2, 'M80 192L72 228M92 192L88 226M108 192L112 226M120 192L128 228')
      + p(CLOTH, 'M74 139q26-9 52 0L132 190q-32 10-64 0Z') + p('#efe8da', 'M90 135L104 158 110 152 101 135Z') + p(CLOTH2, 'M82 136L106 176l7-8-20-34ZM118 136L98 168l-7-8 16-26Z') + p(CLOTH, 'M77 139C60 146 44 164 38 190q14 12 34 6C74 180 78 170 84 160ZM123 139C140 146 158 162 168 184q-12 12-30 8C132 180 124 170 116 160Z') + p(CLOTH2, 'M38 190q14 12 34 6l1-7q-18 5-33-5ZM168 184q-12 12-30 8l-3-6q16 3 29-7Z') + c('@s', 55, 193, 7) + c('@s', 147, 178, 7)
      + p('#8a6a40', 'M68 180q32 10 64 0l1 11q-33 11-66 0Z') + s('#c9a25c', 1.8, 'M70 185q30 9 60 0') + p('#8a6a40', 'M112 188l8 22 7-3-7-21Z') + r('#6d7a8c', 74, 206, 11, 11, 1) + s('#e6e0d0', 1.2, 'M74 206h11v11h-11Z') + p(SCARF, 'M74 134Q100 152 126 134L128 146Q100 164 72 146Z') + p('#c84a40', 'M78 137Q100 151 122 137L122 141Q100 155 78 141Z'),
    front: twinkles('#ffe9c0', [100, 184, 8], [60, 176, 7]), pxFront: blink('#ffe9c0', [20, 42]),
  },
  'hat.bamboohat': {
    art: p(STRAW2, 'M22 76Q100 106 178 76Q100 92 22 76Z') + p(STRAW, 'M20 76C56 52 84 30 100 8 116 30 144 52 180 76Q100 98 20 76Z') + p(STRAW3, 'M38 71C64 52 86 32 100 8 98 40 86 64 70 81Q52 78 38 71Z') + s(STRAW2, 1.8, 'M100 9Q94 50 78 84M100 9Q106 50 122 84M100 9Q80 46 46 76M100 9Q120 46 154 76') + s(STRAW2, 1.8, 'M82 32Q100 38 118 32M64 48Q100 60 136 48M44 63Q100 82 156 63') + p(CLOTH2, 'M150 60l10 7-6 14-6-1 2-9-6-6Z') + p('#2a2018', 'M96 10l4-9 4 9Z') + m(s(SCARF, 3, 'M58 82Q60 108 74 124')) + s(SCARF, 3.4, 'M74 124Q100 138 126 124'),
    front: twinkles('#fff6d8', [100, 6, 10], [38, 68, 7]), pxFront: blink('#fff6d8', [20, 6], [8, 18]),
  },
  'hand.blindblade': {
    art: p('#eef4fa', 'M144 60L147 -18 152 -6 151 60Z') + p('#a8bccf', 'M147.500 60L147 -18 152 -6 151 60Z') + r('#d8b45c', 140, 58, 15, 6, 2) + s('#5f7a44', 10, 'M147 66V244') + s('#86a45e', 4, 'M145 68V242') + s('#3f5530', 2.4, 'M142 92h10M142 126h10M142 160h10M142 204h10M142 232h10') + s(SCARF, 2.6, 'M152 72Q166 78 164 92') + c('#e6b84c', 164, 97, 7) + c('#fff0b8', 162, 95, 2.2) + s('#7a5a1c', 1.8, 'M159 99h10M164 100v4') + GRIP,
    front: glow('bb', '#cfe6ff', 148, 20, 44, 2.2, 0.45) + twinkles('#fff', [147, -14, 13], [150, 34, 8], [164, 96, 8]) + fx('sweep', p('#ffffff" fill-opacity=".7', 'M145 56l2-60 3 3-1 57Z'), 1.8), pxFront: blink('#ffffff', [29, 0], [30, 9], [33, 24]),
  },
}
export const MORE_SETS3: Record<string, FxArt> = { ...PATCHER, ...RONIN }

const rim = (id: string, f: string, sec = 2.4) => rg(id, [[0.7, f, 0], [0.8, f, 0.75], [1, f, 0]]) + fx('glow', `<circle r="60" fill="url(#$${id})"/>`, sec)
export const MORE_FRAMES3 = {
  patcher: rim('rj', '#9fa8ff') + band(INK, 9) + band('#5d5a86', 5) + ring(16, (_, d) => at(0, 0, s('#e09a6c', 2.4, 'M-3 -51L3 -41'), d)) + at(0, -47, fx('bob', soul('#c4b8e4', '#eef0ff', 0.62), 2)),
  ronin: rim('rk', '#ffd9a0') + band('#5a4322', 9) + ring(28, (i, d) => at(0, 0, s(i % 2 ? STRAW : STRAW3, 3.4, 'M-3 -50L3 -42'), d)) + at(-34, -32, maple(1.1)) + at(-42, -20, maple(0.8)) + at(34, 34, c('#e6b84c', 0, 0, 7) + s('#7a5a1c', 1.8, 'M-5 1H5M0 2v5')),
}
