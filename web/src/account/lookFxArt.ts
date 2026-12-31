// 抽卡装扮的画：三套传说和头像框，还有画的时候用的小工具（稀有、史诗的单件在 lookPoolArt.ts）。每件：art 是静止的样子（小图、像素版都照它画），behind、front 是只有大图才画的特效，在人后面、前面。
// 会动的部分套一层 fx(动作, …)，动作写在 lookFx.css，外面有 .fx-on 才动。渐变写 data-p 是像素版用的颜色。编号前面的 $ 换成每个小人自己的
export const p = (f: string, d: string) => `<path fill="${f}" d="${d}"/>`
export const s = (c: string, w: number, d: string) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`
export const c = (f: string, x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`
export const e = (f: string, x: number, y: number, rx: number, ry: number) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`
export const r = (f: string, x: number, y: number, w: number, h: number, q = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}"/>`
const o = (q: number, x: string) => `<g opacity="${q}">${x}</g>`
export const m = (x: string) => x + `<g transform="matrix(-1 0 0 1 200 0)">${x}</g>`
export const at = (x: number, y: number, a: string, deg = 0, k = 1) => `<g transform="translate(${x} ${y})${deg ? ` rotate(${deg})` : ''}${k === 1 ? '' : ` scale(${k})`}">${a}</g>`
export const ring = (n: number, f: (i: number, deg: number) => string) => Array.from({ length: n }, (_, i) => f(i, (i * 360) / n)).join('')
/** 会动的一层：动作、一轮几秒、从第几秒开始 */
export const fx = (kind: string, a: string, sec: number, from = 0) => `<g class="fx fx-${kind}" style="--t:${sec}s;--d:${-from}s">${a}</g>`
/** 四角星、五角星 */
export const spark = (f: string, x: number, y: number, q: number) => p(f, `M${x} ${y - q}Q${x} ${y} ${x + q} ${y}Q${x} ${y} ${x} ${y + q}Q${x} ${y} ${x - q} ${y}Q${x} ${y} ${x} ${y - q}Z`)
export const star = (f: string, x: number, y: number, q: number) => p(f, 'M' + Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, k = i % 2 ? q * 0.45 : q; return `${(x + k * Math.sin(a)).toFixed(1)} ${(y - k * Math.cos(a)).toFixed(1)}` }).join('L') + 'Z')
/** 渐变：上下的、从中间往外的 */
export const lg = (id: string, stops: [number, string, number?][], dir = 'x1="0" y1="0" x2="0" y2="1"') => `<defs><linearGradient id="$${id}" ${dir}>${stops.map(([k, f, q]) => `<stop offset="${k}" stop-color="${f}"${q === undefined ? '' : ` stop-opacity="${q}"`}/>`).join('')}</linearGradient></defs>`
export const rg = (id: string, stops: [number, string, number?][]) => `<defs><radialGradient id="$${id}">${stops.map(([k, f, q]) => `<stop offset="${k}" stop-color="${f}"${q === undefined ? '' : ` stop-opacity="${q}"`}/>`).join('')}</radialGradient></defs>`
/** 用渐变填，flat 是像素版的颜色 */
export const g = (id: string, flat: string) => `url(#$${id})" data-p="${flat}`
export const GRIP = c('@s', 147, 178, 7)
export const arms = (f: string, cuff: string) => s(f, 16, 'M76 146Q58 160 57 174') + s(cuff, 17, 'M57 173v2') + c('@s', 56, 187, 7) + s(f, 16, 'M124 146Q142 156 145 166') + s(cuff, 16, 'M145 166v1') + c('@s', 147, 178, 7)
/** 随便撒的点，每次都一样 */
export const seeds = (n: number, seed = 120) => { let k = seed; const next = () => (k = (k * 48271) % 2147483647) / 2147483647; return Array.from({ length: n }, () => [next(), next(), next()] as const) }
/** 齿轮：中心在 0,0 */
const gear = (f: string, hole: string, R: number, teeth: number, spokes = 0) => ring(teeth, (_, d) => at(0, 0, r(f, -R * 0.13, -R * 1.18, R * 0.26, R * 0.36, 1), d)) + c(f, 0, 0, R) + c(hole, 0, 0, R * 0.7) + ring(spokes, (_, d) => at(0, 0, r(f, -R * 0.08, -R * 0.75, R * 0.16, R * 0.75), d)) + (spokes ? c(f, 0, 0, R * 0.26) + c(hole, 0, 0, R * 0.1) : '')

export interface FxArt {
  art: string
  /** 像素版的第二帧（翅膀、火苗），和 art 来回换 */
  art2?: string
  /** 细线多、缩成像素看不清的，另画一张粗的给像素版 */
  pxArt?: string
  behind?: string
  front?: string
  /** 像素版的特效：一格一格的小方块 */
  pxBehind?: string
  pxFront?: string
}
/** 像素小方块：w、h 是几格 */
export const px = (f: string, x: number, y: number, w = 1, h = 1) => r(f, x * 5, y * 5, w * 5, h * 5)
export const pxRise = (n: number, seed: number, colors: string[]) => seeds(n, seed).map(([x, a, b]) => at(0, 0, fx('prise', px(colors[Math.floor(b * colors.length)], Math.floor(x * 40), 52, b > 0.75 ? 2 : 1, b > 0.75 ? 2 : 1), 4 + a * 4, b * 9 + x * 3))).join('')
export const pxStar = (f: string, x: number, y: number) => px(f, x, y - 1, 1, 3) + px(f, x - 1, y, 3)
export const pxBlink = (n: number, seed: number, colors: string[]) => seeds(n, seed).map(([x, y, b]) => fx('turn', pxStar(colors[Math.floor(b * colors.length)], 1 + Math.floor(x * 38), -4 + Math.floor(y * 44)), 3 + b * 2, x * 5)).join('')
export const flame = (h: number, w: number) => p('#e8402c', `M0 0C${-w} ${-h * 0.3} ${-w * 0.7} ${-h * 0.6} ${-w * 0.1} ${-h}C${w * 0.1} ${-h * 0.7} ${w * 1.1} ${-h * 0.5} 0 0Z`) + p('#ff9a3a', `M0 -1C${-w * 0.6} ${-h * 0.25} ${-w * 0.4} ${-h * 0.5} 0 ${-h * 0.76}C${w * 0.1} ${-h * 0.5} ${w * 0.6} ${-h * 0.36} 0 -1Z`) + p('#ffe08a', `M0 -2C${-w * 0.3} ${-h * 0.2} ${-w * 0.2} ${-h * 0.36} 0 ${-h * 0.5}C${w * 0.1} ${-h * 0.34} ${w * 0.3} ${-h * 0.24} 0 -2Z`)
const PALE = '#ffe9a8'
/** 稀有的闪光：几个点轮流亮一下 */
export const glint = (f: string, ...at3: [number, number, number?][]): Pick<FxArt, 'front' | 'pxFront'> => ({
  front: at3.map(([x, y, q = 9], i) => at(x, y, fx('twinkle', spark(f, 0, 0, q), 2.4 + i * 0.35, i * 0.8))).join(''),
  pxFront: at3.map(([x, y], i) => fx('turn', pxStar(f, Math.round(x / 5), Math.round(y / 5)), 2.6 + i * 0.4, i * 0.9)).join(''),
})
export const legs = (f: string, shoe: string) => m(s(f, 15, 'M88 206V232') + p(shoe, 'M77 244q0-12 11-12h9v12Z'))
export const flower = (f: string, x: number, y: number, q: number, mid = PALE) => at(x, y, ring(5, (_, d) => at(0, 0, e(f, 0, -q * 0.62, q * 0.44, q * 0.56), d)) + c(mid, 0, 0, q * 0.3))
export const rose = (f: string, dark: string, x: number, y: number, q: number) => c(f, x, y, q) + s(dark, q * 0.2, `M${x - q * 0.55} ${y + q * 0.1}a${q * 0.55} ${q * 0.55} 0 1 1 ${q * 0.7} ${q * 0.45}M${x - q * 0.15} ${y + q * 0.05}a${q * 0.25} ${q * 0.25} 0 1 1 ${q * 0.35} ${q * 0.15}`)
export const petal = (f: string, k = 1) => p(f, `M0 ${-7 * k}C${6 * k} ${-4 * k} ${5 * k} ${4 * k} 0 ${7 * k}C${-5 * k} ${4 * k} ${-6 * k} ${-4 * k} 0 ${-7 * k}Z`)
export const bolt = (f: string, k = 1) => p(f, `M${4 * k} ${-18 * k}L${-9 * k} ${3 * k}H${-1 * k}L${-5 * k} ${18 * k}L${9 * k} ${-5 * k}H${1 * k}Z`)
export const butterfly = (f: string, l: string) => m2(p(f, 'M0 0C-3-13-17-17-19-8S-10 3 0 1Z') + p(l, 'M-3-2C-5-9-13-12-15-7S-8 0-3-1Z') + p(f, 'M0 1C-6 2-13 6-11 12S-2 11 0 3Z')) + s('#1a1724', 2, 'M0-5V7')
export const m2 = (x: string) => x + `<g transform="scale(-1 1)">${x}</g>`
export const shard = (h: number, w: number) => p('#8fdcff', `M0 0L${-w} ${-h * 0.6}L0 ${-h}L${w} ${-h * 0.55}Z`) + p('#d9f6ff', `M0 0L${-w} ${-h * 0.6}L0 ${-h}Z`) + s('#5fb4e8', 1.4, `M0 0V${-h}`)
export const blue = (h: number, w: number) => flame(h, w).replace('#e8402c', '#2f6fe0').replace('#ff9a3a', '#5fd0ff').replace('#ffe08a', '#e8fbff')
/** 往下飘的（花瓣、雪） */
export const falling = (n: number, seed: number, draw: (b: number) => string) => seeds(n, seed).map(([x, a, b]) => at(x * 210 - 5, -40, fx('fall', draw(b), 6 + a * 5, b * 11 + x * 3))).join('')
export const pxFalling = (n: number, seed: number, colors: string[]) => seeds(n, seed).map(([x, a, b]) => fx('pdrop', px(colors[Math.floor(b * colors.length)], Math.floor(x * 40), 52, b > 0.5 ? 2 : 1), 6 + a * 4, b * 9 + x * 3)).join('')

export const bubbles = (n: number, seed: number) => seeds(n, seed).map(([x, a, b]) => at(6 + x * 188, 256, fx('rise', `<circle r="${2 + b * 4}" fill="#c9f4ff" fill-opacity=".25" stroke="#e8fbff" stroke-width="1.3"/>`, 5 + a * 4, b * 9))).join('')
export const blink = (f: string, ...pts: [number, number][]) => pts.map(([x, y], i) => fx('turn', pxStar(f, x, y), 2.4 + i * 0.4, i * 0.8)).join('')
export const twinkles = (f: string, ...pts: [number, number, number?][]) => pts.map(([x, y, q = 10], i) => at(x, y, fx('twinkle', spark(f, 0, 0, q), 2.2 + i * 0.3, i * 0.7))).join('')

// ——— 血月恶魔 ———
const fiendWing = (up: number) => p('#19070f', `M86 152C72 ${112 - up} 44 ${62 - up} -6 ${-4 - up}C6 ${26 - up} 4 ${42 - up} -10 ${58 - up}C8 ${60 - up} 14 ${72 - up} 6 ${94 - up * 0.7}C22 ${90 - up * 0.7} 30 ${102 - up * 0.6} 24 ${124 - up * 0.5}C38 ${118 - up * 0.4} 48 ${128 - up * 0.3} 46 ${148 - up * 0.2}C60 142 74 148 86 166Z`)
  + p(g('fw', '#7d1420'), `M82 150C68 ${114 - up} 46 ${72 - up} 6 ${14 - up}C14 ${36 - up} 12 ${48 - up} 4 ${60 - up}C18 ${64 - up} 22 ${76 - up} 16 ${92 - up * 0.7}C30 ${90 - up * 0.7} 38 ${102 - up * 0.6} 33 ${118 - up * 0.5}C46 ${114 - up * 0.4} 55 ${126 - up * 0.3} 53 ${142 - up * 0.2}C64 138 74 142 82 156Z`)
  + s('#2a0a12', 3.4, `M84 150C66 ${106 - up} 40 ${56 - up} -4 ${-2 - up}M82 152C62 ${118 - up} 40 ${84 - up} 4 ${58 - up}M82 154C64 ${128 - up} 46 ${106 - up} 16 ${92 - up * 0.7}M82 156C68 ${138 - up * 0.3} 54 ${128 - up * 0.3} 33 ${118 - up * 0.5}`)
const fiendHorn = p('#1c0a12', 'M70 62C46 50 34 22 46 -14C50 -20 56 -18 55 -12C52 12 66 30 92 44Z') + p(g('fh', '#a81f2a'), 'M66 54C50 42 42 20 50 -8C52 12 64 30 82 42Z') + s('#1c0a12', 2.6, 'M45 6l8 2M46 20l9-1M53 34l9-5')
const fiend: Record<string, FxArt> = {
  'bg.bloodmoon': {
    pxBehind: pxRise(16, 31, ['#ffb04a', '#ff6a3a']) + [[4, 9, 0], [9, 13, 6]].map(([y, t, d]) => fx('pfly', fx('a', px('#12030a', 48, y, 2) + px('#12030a', 50, y + 1, 2, 2) + px('#12030a', 52, y, 2), 0.4) + fx('b', px('#12030a', 48, y + 2, 2) + px('#12030a', 50, y + 1, 2, 2) + px('#12030a', 52, y + 2, 2), 0.4), t, d)).join(''),
    pxFront: pxRise(7, 77, ['#ffd27a', '#ff7a3a']),
    art: lg('bm', [[0, '#12030a'], [0.55, '#4e0c1a'], [1, '#a5242a']]) + r(g('bm', '#3a0913'), 0, -26, 200, 286) + rg('bg', [[0.55, '#ff5a48', 0.55], [1, '#ff5a48', 0]]) + `<circle cx="100" cy="70" r="128" fill="url(#$bg)" class="px-no"/>`
      + rg('mo', [[0, '#ff8a68'], [0.6, '#e2403c'], [1, '#b3202c']]) + c(g('mo', '#dd3a3a'), 100, 70, 84) + o(0.45, c('#8e1420', 60, 22, 13) + c('#8e1420', 154, 60, 10) + c('#8e1420', 44, 92, 9) + c('#8e1420', 134, 12, 7) + c('#8e1420', 30, 60, 5) + c('#8e1420', 160, 100, 7))
      + p('#1c050c', 'M-4 260V176l8-26 8 26v14h12v-34l10-34 10 34v44h14v-18l7-20 7 20v50H-4ZM204 260V170l-8-24-8 24v16h-10v-46l-11-36-11 36v52h-12v-16l-7-18-7 18v84Z') + p('#ff9a4a', 'M31 164h6v10h-6ZM164 158h6v11h-6ZM2 188h4v8h-4ZM194 184h4v8h-4Z') + p('#0d0206', 'M0 232Q50 214 100 224T200 228V260H0Z'),
    behind: fx('glow', at(100, 70, rg('mg', [[0.6, '#ff6a50', 0], [0.78, '#ff6a50', 0.5], [1, '#ff6a50', 0]]) + `<circle r="112" fill="url(#$mg)"/>`), 4)
      + [[30, 17, 0], [104, 23, 9], [6, 28, 17]].map(([y, t, d]) => fx('drift', o(0.5, e('#1a0409', 0, y, 46, 7) + e('#1a0409', 26, y - 6, 28, 8) + e('#1a0409', -22, y + 3, 30, 6)), t, d)).join('')
      + [[14, 9, 0, 0.8], [50, 12, 5, 0.55], [2, 14, 9, 0.45]].map(([y, t, d, k]) => fx('fly', at(0, y, fx('wing', p('#12030a', 'M0 0C-5-8-14-10-22-6c4 1 6 4 6 8 4-2 7-1 9 2 2-2 5-2 7 1 2-3 5-3 7-1 2-3 5-4 9-2 0-4 2-7 6-8C14-10 5-8 0 0Z'), 0.36, d), 0, k), t, d)).join('')
      + seeds(14, 31).map(([x, a, b]) => at(8 + x * 184, 250, fx('rise', c(b > 0.5 ? '#ffb04a' : '#ff6a3a', 0, 0, 1.2 + b * 2), 3.4 + a * 3, b * 6))).join(''),
    front: seeds(8, 77).map(([x, a, b]) => at(6 + x * 188, 262, fx('rise', c(b > 0.5 ? '#ffd27a' : '#ff7a3a', 0, 0, 1.8 + b * 1.8), 2.8 + a * 2.4, b * 5))).join(''),
  },
  'back.fiendwings': {
    art: lg('fw', [[0, '#4a0b16'], [0.6, '#a01c28'], [1, '#ff5a3a']]) + m(fx('flap', fiendWing(0), 2.8)),
    art2: m(fiendWing(-14)),
  },
  'wear.fiendarmor': {
    art: p('#0f060a', 'M70 140C56 176 50 214 40 246l16-8 8 12 12-14 12 12 12-12 12 12 12-12 12 14 8-12 16 8C150 214 144 176 130 140Z') + m(s('#8e2028', 2, 'M66 150Q52 190 43 240')) + m(s('#2a1620', 15, 'M88 206V232') + p('#12080d', 'M77 244q0-12 11-12h9v12Z') + p('#c8323a', 'M80 218h16v4H80Z'))
      + p('#251219', 'M72 138q28-10 56 0l5 60q-33 12-66 0Z') + p('#3a1c26', 'M80 138q20-7 40 0l-4 34q-16 10-32 0Z') + arms('#251219', '#a81f2a') + m(p('#19090f', 'M84 136C70 126 52 128 44 142l-12-6 6 14-8 4 12 4c10 6 26 4 38-6Z') + s('#c8323a', 2.6, 'M48 148q14 4 28-6'))
      + s('#ff5a3a', 2.8, 'M100 176v20M90 184l10 8 10-8M84 200l6 6M116 200l-6 6M78 176l6 8M122 176l-6 8') + p('#d6a53a', 'M68 194q32 12 64 0v8q-32 12-64 0Z') + fx('pulse', c('#ff5a3a', 100, 158, 9) + c('#ffc05a', 100, 158, 5.4) + c('#fff0c0', 99, 157, 2.4), 1.8),
    front: at(100, 158, rg('fc', [[0, '#ff8a4a', 0.8], [1, '#ff5a3a', 0]]) + fx('glow', `<circle r="26" fill="url(#$fc)"/>`, 1.8)),
  },
  'hat.fiendcrown': {
    art: lg('fh', [[0, '#ff8a4a'], [0.5, '#c42a30'], [1, '#5a101c']]) + m(at(0, 9, fiendHorn)) + p('#19090f', 'M60 66L64 38l13 12 8-24 15 18 15-18 8 24 13-12 4 28q-40 14-80 0Z') + p('#d6a53a', 'M60 60q40 14 80 0v7q-40 14-80 0Z') + p('#ff4a3a', 'M100 46l7 10-7 11-7-11Z') + m(p('#ff7a3a', 'M79 52l4 6-4 6-4-6Z')) + at(100, 34, fx('flick', flame(46, 15), 0.9)) + m(at(50, -5, fx('flick', flame(17, 6), 0.7, 0.3))),
    art2: m(at(0, 9, fiendHorn)) + p('#19090f', 'M60 66L64 38l13 12 8-24 15 18 15-18 8 24 13-12 4 28q-40 14-80 0Z') + p('#d6a53a', 'M60 60q40 14 80 0v7q-40 14-80 0Z') + p('#ff4a3a', 'M100 46l7 10-7 11-7-11Z') + at(100, 34, flame(36, 18)) + m(at(50, -5, flame(11, 8))),
  },
  'hand.fiendscythe': {
    art: s('#1c0c12', 7, 'M151 240L147 40') + s('#6b1a22', 2.4, 'M150 236L146 60') + m('') + p('#d6a53a', 'M139 92h17v5h-17ZM141 200h17v5h-17Z') + p('#1c0c12', 'M138 30h18v26h-18Z')
      + p('#c42a30', 'M142 28C160 6 190 20 197 78C184 54 170 50 150 58Z') + p('#ff8a3a', 'M148 32C164 15 184 28 194 68C179 46 166 43 152 51Z') + p('#ffe08a', 'M154 34C166 25 178 33 188 55C176 41 166 39 156 44Z') + at(144, 32, fx('flick', flame(30, 10), 0.8)) + c('#ff4a3a', 147, 44, 5) + c('#ffd98a', 146, 42.500, 2) + GRIP,
    front: seeds(7, 5).map(([x, a, b]) => at(152 + x * 46, 60 - a * 26, fx('drop', c(b > 0.5 ? '#ffd27a' : '#ff7a3a', 0, 0, 1.4 + b * 1.6), 1.4 + a, b * 3))).join(''),
  },
}

// ——— 星空占卜师 ———
const GOLD = '#ffe08a'
const planet = (f: string, dark: string, q: number) => c(f, 0, 0, q) + p(dark, `M${-q} 0A${q} ${q} 0 0 0 ${q} 0A${q * 1.1} ${q * 0.7} 0 0 1 ${-q} 0Z`)
const seer: Record<string, FxArt> = {
  'bg.galaxy': {
    pxBehind: pxBlink(16, 55, [GOLD, '#9fe6ff', '#ffffff']) + [[44, 2, 5, 0], [52, 6, 7.5, 3]].map(([x, y, t, d]) => fx('pmeteor', px('#ffffff', x, y) + px('#c9d8ff', x + 1, y - 1) + px('#8fa0f0', x + 2, y - 2) + px('#5a64c0', x + 3, y - 3), t, d)).join(''),
    pxFront: pxRise(7, 14, [GOLD, '#c9b8ff', '#9fe6ff']),
    art: lg('ga', [[0, '#080a2c'], [0.5, '#2a1f6e'], [1, '#6b3f9e']]) + r(g('ga', '#1c1852'), 0, -26, 200, 286)
      + rg('n1', [[0, '#e26ad8', 0.75], [1, '#e26ad8', 0]]) + rg('n2', [[0, '#38c8e8', 0.7], [1, '#38c8e8', 0]]) + `<ellipse class="px-no" cx="40" cy="50" rx="92" ry="60" transform="rotate(-28 40 50)" fill="url(#$n1)"/><ellipse class="px-no" cx="166" cy="120" rx="86" ry="56" transform="rotate(-28 166 120)" fill="url(#$n2)"/>`
      + seeds(46, 9).map(([x, y, k]) => c(k > 0.8 ? GOLD : k > 0.6 ? '#9fe6ff' : '#ffffff', x * 200, -22 + y * 236, 0.6 + k * 1.2)).join('')
      + s('#b9b2ff', 1, 'M14 20L34 6 58 18 50 44 22 50 14 20M50 44L70 58M150 200L172 184 190 196M172 184L168 160') + [[14, 20], [34, 6], [58, 18], [50, 44], [22, 50], [70, 58], [150, 200], [172, 184], [190, 196], [168, 160]].map(([x, y]) => spark('#ffffff', x, y, 4.6)).join('')
      + p('#3a2c86', 'M0 226Q30 208 60 222T120 218 200 222V260H0Z') + p('#5a46b4', 'M0 238Q40 224 90 236T200 232V260H0Z') + p('#8a72e0', 'M0 250Q60 240 110 248T200 246V260H0Z'),
    behind: seeds(16, 55).map(([x, y, k]) => at(6 + x * 188, -16 + y * 210, fx('twinkle', spark(k > 0.6 ? GOLD : k > 0.3 ? '#9fe6ff' : '#ffffff', 0, 0, 4 + k * 6), 1.8 + k * 2.4, x * 4))).join('')
      + [[190, -14, 5, 0], [220, 40, 7, 2.6], [150, -24, 8.500, 5]].map(([x, y, t, d]) => at(x, y, fx('meteor', lg('mt', [[0, '#ffffff'], [1, '#ffffff', 0]], 'x1="0" y1="1" x2="1" y2="0"') + p('url(#$mt)', 'M-2 1.6L52 -32 0 -2Z') + c('#ffffff', 0, 0, 2.2), t, d))).join(''),
    front: seeds(9, 14).map(([x, a, b]) => at(8 + x * 184, 256, fx('rise', spark(b > 0.5 ? GOLD : '#c9b8ff', 0, 0, 2.6 + b * 2.4), 5 + a * 4, b * 8))).join(''),
  },
  'back.astrolabe': {
    pxArt: at(100, 92, `<circle r="84" fill="none" stroke="#f0c558" stroke-width="11"/>` + ring(8, (i, d) => at(0, 0, i % 2 ? c('#7de0ff', 0, -84, 9) : star('#fff4cf', 0, -84, 17), d + 22))),
    art2: at(100, 92, `<circle r="84" fill="none" stroke="#f0c558" stroke-width="11"/>` + ring(8, (i, d) => at(0, 0, i % 2 ? c('#7de0ff', 0, -84, 9) : star('#fff4cf', 0, -84, 17), d + 30))),
    art: at(100, 92, fx('spin', `<circle r="90" fill="none" stroke="#f0c558" stroke-width="4.5"/><circle r="77" fill="none" stroke="#f0c558" stroke-width="2"/>` + ring(24, (i, d) => at(0, 0, r(i % 2 ? '#c8953a' : GOLD, -1.2, -89, 2.4, i % 2 ? 6 : 12), d)) + ring(6, (i, d) => at(0, 0, at(0, -83.500, i % 2 ? planet('#7de0ff', '#3f8fd0', 7) : i % 4 ? planet('#ff9ad0', '#c05aa8', 8) : star(GOLD, 0, 0, 12)), d + 15)), 26))
      + at(100, 92, fx('back', `<circle r="63" fill="none" stroke="#9a8cff" stroke-width="3" stroke-dasharray="12 7"/>` + ring(3, (_, d) => at(0, 0, c('#c9f2ff', 0, -63, 5), d)), 15)),
    behind: at(100, 92, rg('as', [[0.35, '#b9a4ff', 0.6], [1, '#b9a4ff', 0]]) + fx('glow', `<circle r="104" fill="url(#$as)"/>`, 3.4)),
  },
  'wear.seerrobe': {
    art: lg('sr', [[0, '#1b1f5e'], [0.5, '#4a35a0'], [1, '#3fa8d8']]) + p('#141440', 'M80 243q0-9 9-9h8v9ZM120 243q0-9-9-9h-8v9Z') + p(g('sr', '#35308c'), 'M72 138q28-10 56 0L146 236q-46 12-92 0Z') + p('#2a2470', 'M92 140h16l12 98q-20 3-40 0Z') + p(GOLD, 'M54 229q46 13 92 0l1.500 7q-47 13-95 0Z')
      + p(g('sr', '#35308c'), 'M76 138C58 148 42 168 34 194q16 12 32 4C70 184 80 176 84 160ZM124 138C140 146 156 158 168 184q-12 14-28 8C134 180 122 172 116 160Z') + s(GOLD, 3, 'M34 194q16 12 32 4M168 184q-12 14-28 8') + c('@s', 53, 190, 7) + c('@s', 147, 178, 7)
      + p('#fff4cf', 'M74 134q26 15 52 0l5 13q-31 16-62 0Z') + p(GOLD, 'M100 143a10 10 0 1 0 8 15a8 8 0 1 1-8-15Z') + s(GOLD, 2, 'M100 166v44') + star(GOLD, 100, 178, 6) + star(GOLD, 100, 196, 6) + star(GOLD, 100, 214, 6)
      + spark('#ffffff', 74, 176, 5) + spark('#ffffff', 128, 200, 5.500) + spark('#ffffff', 68, 214, 5) + c('#9fe6ff', 80, 200, 1.800) + c('#9fe6ff', 124, 172, 1.800) + c('#9fe6ff', 134, 222, 1.800) + c('#ffffff', 48, 180, 1.500),
    front: [[74, 176], [128, 200], [68, 214], [50, 182], [150, 166], [92, 224]].map(([x, y], i) => at(x, y, fx('twinkle', spark('#ffffff', 0, 0, 8), 2.2 + i * 0.3, i * 0.7))).join(''),
  },
  'hat.seercrown': {
    art: m(p('#5a48b8', 'M58 66C44 84 40 116 46 144c8 2 12-2 14-8C56 112 60 90 68 72Z') + p('#8a78e8', 'M58 72C50 90 47 112 50 132l5-2C53 110 56 90 64 74Z')) + p('#f0c558', 'M56 66q44 15 88 0l-2-10q-42 14-84 0Z') + m(p('#f0c558', 'M66 60L58 36l16 16 4-20 12 26Z') + c('#7de0ff', 78, 32, 4) + c('#ffffff', 58, 35, 3.400)) + c('#6d5cf0', 100, 61, 7) + c('#c9f2ff', 98, 59, 2.600)
      + p('#ffe9a8', 'M100 -20a30 30 0 1 0 28 40a26 26 0 0 1-49 -14a24 24 0 0 1 21-26Z') + star('#ffffff', 104, 12, 10) + m(s('#f0c558', 1.400, 'M53 70v22') + star(GOLD, 53, 97, 6)),
    front: at(104, 12, fx('twinkle', spark('#ffffff', 0, 0, 22), 2.6)) + [[60, 10, 0.4], [146, 24, 1.3], [138, -8, 2]].map(([x, y, d]) => at(x, y, fx('twinkle', spark(GOLD, 0, 0, 8), 2.2, d))).join(''),
  },
  'hand.galaxyorb': {
    art: at(156, 146, fx('bob', rg('ob', [[0, '#ffffff'], [0.25, '#8ff0ff'], [0.6, '#6a5cf0'], [1, '#241a66']]) + c(g('ob', '#5a4ce0'), 0, 0, 22) + p('#ff9ad0', 'M-14 6C-8-8 8-10 14-4 6-4-4 2-6 12-10 12-13 10-14 6Z') + p('#c9f2ff', 'M12-10C6 4-4 8-12 4-4 4 2-2 4-12Z') + c('#ffffff', -8, -10, 3.600) + `<ellipse rx="33" ry="9" fill="none" stroke="#f0c558" stroke-width="3.400" transform="rotate(-18)"/>` + star(GOLD, 31, -10, 6) + c('#ffffff', -30, 10, 3), 2.4)) + s('#f0c558', 3, 'M139 171q8 7 17 2'),
    behind: '',
    front: at(156, 146, rg('og', [[0.3, '#9f8cff', 0.6], [1, '#9f8cff', 0]]) + fx('glow', `<circle r="38" fill="url(#$og)"/>`, 2.4)) + seeds(6, 21).map(([x, a, b]) => at(136 + x * 42, 170, fx('mote', spark(b > 0.5 ? '#ffffff' : GOLD, 0, 0, 3 + b * 2), 2 + a * 1.6, b * 4))).join(''),
  },
}

// ——— 钟楼之主 ———
const BRONZE = '#8a5a22', BRASS = '#e2ab3c', IVORY = '#fff3d0', INK = '#1d1a2e'
/** 第二帧里齿轮转过半个齿，不用 fx */
const turn = (two: boolean, kind: string, a: string, sec: number, half: number) => (two ? at(0, 0, a, half) : fx(kind, a, sec))
const clockwork = (two: boolean) => lg('cw', [[0, '#2e1f1a'], [0.6, '#6b4320'], [1, '#b87a34']]) + r(g('cw', '#4a2f1e'), 0, -26, 200, 286) + o(0.5, p('#24160f', 'M0 40h200v7H0ZM0 128h200v7H0ZM28-26h7v260h-7ZM165-26h7v260h-7Z'))
      + at(16, 12, turn(two, 'spin', gear('#b8812e', '#3a2418', 42, 14, 6), 22, 12.8571)) + at(188, 60, turn(two, 'back', gear('#96642a', '#33200f', 46, 16, 6), 26, 11.25)) + at(8, 170, turn(two, 'back', gear('#a8742c', '#3a2418', 32, 12, 4), 16, 15)) + at(184, 176, turn(two, 'spin', gear('#c98f38', '#45290f', 27, 10, 4), 13, 18)) + at(120, -20, turn(two, 'spin', gear('#7d5226', '#2c1a10', 26, 10, 4), 17, 18))
      + p('#2a1a14', 'M0 226h200v34H0Z') + p('#d9a044', 'M0 226h200v4H0Z') + p('#4a2f1e', 'M0 238h200v3H0ZM60 230l-12 30h4l12-30ZM140 230l12 30h-4l-12-30Z')
const greatclock = (two: boolean) => at(100, 90, turn(two, 'spin', ring(20, (_, d) => at(0, 0, p(BRASS, 'M-7 -88L-5 -101H5L7 -88Z'), d)), 40, 9) + c(BRASS, 0, 0, 92) + c(BRONZE, 0, 0, 86) + c(IVORY, 0, 0, 82) + `<circle r="72" fill="none" stroke="${BRASS}" stroke-width="2"/>`
      + ring(12, (i, d) => at(0, 0, i % 3 ? r(INK, -2, -79, 4, 12, 1) : p('#a5242a', 'M0 -81L6 -70 0 -56-6 -70Z'), d)) + at(0, 0, fx('spin', p(INK, 'M-4 10L-2.500 -66 0 -78 2.500 -66 4 10Z') + c(INK, 0, -58, 5) + c(IVORY, 0, -58, 2.200), 12), 34) + at(0, 0, fx('spin', p('#a5242a', 'M-5 10L-3 -58 0 -68 3 -58 5 10Z'), 72), -52))
const lord: Record<string, FxArt> = {
  'bg.clockwork': {
    pxBehind: pxRise(12, 88, ['#ffdf8a', '#fff6d0', '#e2ab3c']),
    pxFront: pxRise(5, 29, ['#ffdf8a', '#fff6d0']) + pxBlink(7, 61, ['#fffbe8']),
    art: clockwork(false),
    art2: clockwork(true),
    behind: at(100, -40, lg('bw', [[0, '#fff0b8', 0.75], [1, '#fff0b8', 0]]) + [-30, -9, 13, 33].map((d, i) => `<g transform="rotate(${d})">${fx('sweep', p('url(#$bw)', 'M-7 0H7L30 300H-30Z'), 5 + i, i * 1.4)}</g>`).join('')),
    front: seeds(16, 88).map(([x, a, b]) => at(6 + x * 188, 250, fx('rise', b > 0.7 ? spark('#fff6d0', 0, 0, 5) : c('#ffdf8a', 0, 0, 1 + b * 1.6), 5 + a * 5, b * 9))).join(''),
  },
  'back.greatclock': {
    art: greatclock(false),
    art2: greatclock(true),
    behind: at(100, 90, rg('gc', [[0.6, '#ffe39a', 0.8], [1, '#ffe39a', 0]]) + fx('glow', `<circle r="126" fill="url(#$gc)"/>`, 3)),
  },
  'wear.clockcoat': {
    art: p('#2a2440', 'M66 142C52 176 46 210 40 246q24 8 60 8t60-8C154 210 148 176 134 142Z') + s(BRASS, 3, 'M41 244q24 8 59 8t59-8') + m(s('#f4e6c0', 14, 'M88 206V232') + p(INK, 'M77 244q0-12 11-12h9v12Z') + p(BRASS, 'M80 220h16v4H80Z'))
      + p('#fff8e4', 'M72 138q28-10 56 0l9 76q-37 13-74 0Z') + p('#e8d6a4', 'M97 136h6l3 80q-6 2-12 0Z') + m(s(BRASS, 3.400, 'M86 138Q90 176 84 215') + c(BRASS, 79, 192, 2.600) + c(BRASS, 80, 178, 2.600)) + arms('#fff8e4', BRASS) + m(p(BRASS, 'M84 134C70 130 56 136 50 148q16 6 32 0Z') + s(BRONZE, 2, 'M54 148v8M60 150v8M66 151v8M72 151v8'))
      + p('#a5242a', 'M88 132h24l-6 9h-12Z') + p(BRASS, 'M66 198q34 11 68 0l1 7q-35 11-70 0Z') + at(100, 146, fx('swing', s(BRASS, 2.600, 'M0 0V28') + c(BRASS, 0, 33, 9) + c(IVORY, 0, 33, 6) + s(INK, 1.600, 'M0 33v-4M0 33l3 1'), 1)),
  },
  'hat.clockcrown': {
    pxArt: p(BRASS, 'M55 64L48 22l20 16 6-30h52l6 30 20-16-7 42q-45 14-90 0Z') + p(BRONZE, 'M57 53h86v11q-43 13-86 0Z') + m(r('#a5242a', 70, 54, 10, 8) + r(IVORY, 45, 14, 10, 10)) + c(BRONZE, 100, 22, 27) + c(IVORY, 100, 22, 21) + r(INK, 97, 4, 6, 20) + r('#a5242a', 97, 20, 16, 6),
    art: p(BRASS, 'M58 62L52 26l18 14 10-26 20 20 20-20 10 26 18-14-6 36q-42 14-84 0Z') + p(BRONZE, 'M58 54q42 14 84 0v10q-42 14-84 0Z') + p('#f8d47a', 'M62 50L58 34l12 10 12-22 18 20V52q-20 2-38-2Z') + m(c('#a5242a', 74, 61, 3.400) + c(IVORY, 52, 24, 4.600) + c(IVORY, 80, 12, 4.600))
      + at(100, 28, fx('spin', ring(10, (_, d) => at(0, 0, r(BRASS, -3, -24.500, 6, 7, 1), d)), 14) + c(BRASS, 0, 0, 20) + c(IVORY, 0, 0, 15.500) + ring(4, (_, d) => at(0, 0, r(INK, -1.200, -14, 2.400, 4), d)) + fx('spin', s(INK, 2.400, 'M0 2V-11'), 6) + s('#a5242a', 2.600, 'M0 0L6 4') + c(INK, 0, 0, 2.200)),
    front: [[52, 24, 0], [148, 24, 1], [80, 12, 2], [120, 12, 0.5]].map(([x, y, d]) => at(x, y, fx('twinkle', spark('#fffbe8', 0, 0, 10), 2.4, d))).join(''),
  },
  'hand.timekey': {
    art: s(BRONZE, 8, 'M151 238V78') + s(BRASS, 5, 'M151 236V78') + p(BRASS, 'M151 214h20v7h-6v6h-8v-6h-6ZM151 229h17v7h-17Z') + r(BRONZE, 143, 92, 16, 6, 2) + r(BRONZE, 143, 200, 16, 5, 2) + at(151, 52, fx('spin', gear(BRASS, INK, 24, 10), 9) + `<circle r="20" fill="none" stroke="${BRASS}" stroke-width="7"/><circle r="24" fill="none" stroke="${BRONZE}" stroke-width="2"/>` + at(0, -14, fx('swing', p('#f8d47a', 'M0 0C-9 3-8 14-13 21H13C8 14 9 3 0 0Z') + c(BRONZE, 0, 23, 3.600) + r(BRONZE, -13, 19, 26, 2.600), 0.9))) + GRIP,
    front: at(151, 52, fx('twinkle', spark('#fffbe8', 0, -26, 12), 2) + fx('twinkle', spark('#fffbe8', 20, 12, 9), 2, 1)),
  },
}

/** 三套传说的；稀有、史诗的在 lookPoolArt.ts */
export const SET_ART: Record<string, FxArt> = { ...fiend, ...seer, ...lord }

/** 传说套装：每套六件，抽到就整套都有，另带一个头像框 */
export const FX_SETS = {
  fiend: { bg: 'bloodmoon', back: 'fiendwings', wear: 'fiendarmor', hair: 'fiendmane', hat: 'fiendcrown', hand: 'fiendscythe' },
  seer: { bg: 'galaxy', back: 'astrolabe', wear: 'seerrobe', hair: 'moonwaves', hat: 'seercrown', hand: 'galaxyorb' },
  lord: { bg: 'clockwork', back: 'greatclock', wear: 'clockcoat', hair: 'coppercurls', hat: 'clockcrown', hand: 'timekey' },
  abyss: { bg: 'abyss', back: 'abysstentacles', wear: 'abyssarmor', hair: 'tidetresses', hat: 'abysscrown', hand: 'abysstrident' },
  frost: { bg: 'icepalace', back: 'frosthalo', wear: 'frostgown', hair: 'iciclehair', hat: 'frostcrown', hand: 'frostscepter' },
  forest: { bg: 'fairywood', back: 'fairywings', wear: 'petalgown', hair: 'blossomcurls', hat: 'antlerwreath', hand: 'vinestaff' },
  seraph: { bg: 'heaven', back: 'seraphwings', wear: 'seraphrobe', hair: 'haloringlets', hat: 'seraphcrown', hand: 'holyspear' },
  reaper: { bg: 'styx', back: 'bonewings', wear: 'reaperrobe', hair: 'gravelocks', hat: 'skullcrown', hand: 'bonestaff' },
  neon: { bg: 'neoncity', back: 'holowings', wear: 'neonjacket', hair: 'neontails', hat: 'neonvisor', hand: 'lightblade' },
  immortal: { bg: 'cloudpeaks', back: 'swordarray', wear: 'immortalrobe', hair: 'inkjade', hat: 'jadecrown', hand: 'immortalsword' },
  thunder: { bg: 'thundertemple', back: 'thunderdrums', wear: 'thunderarmor', hair: 'stormmane', hat: 'thunderhelm', hand: 'thunderhammer' },
  summer: { bg: 'lagoon', back: 'surfwave', wear: 'swimsuit', hair: 'sunsetwaves', hat: 'sunhat', hand: 'watergun' },
  patcher: { bg: 'seamnight', back: 'lostsouls', wear: 'quiltcoat', hair: 'soulbraids', face: 'sewn', hand: 'soulneedle' }, ronin: { bg: 'reedmoon', back: 'strawcape', wear: 'roninrobe', hat: 'bamboohat', face: 'blindfold', hand: 'blindblade' }, volt: { bg: 'stormgua', back: 'mechwing', wear: 'voltcoat', hair: 'voltcrop', face: 'yawn', hand: 'voltkeys' },
  phoenix: { bg: 'phoenixsky', back: 'phoenixwings', wear: 'phoenixrobe', hair: 'flameplumes', hat: 'phoenixcrown', hand: 'phoenixstaff' },
} as const
export type FxSet = keyof typeof FX_SETS

export const band = (f: string, w: number, rr = 46) => `<circle r="${rr}" fill="none" stroke="${f}" stroke-width="${w}"/>`
/** 头像框：画布 -60 到 60，中间半径 42 是头像 */
export const SET_FRAMES = {
  fiend: rg('ff', [[0.7, '#ff4a2a', 0], [0.8, '#ff4a2a', 0.7], [1, '#ff4a2a', 0]]) + fx('glow', `<circle r="60" fill="url(#$ff)"/>`, 1.8) + band('#19070f', 8) + band('#c8323a', 3) + ring(12, (i, d) => at(0, 0, p(i % 3 ? '#a81f2a' : '#ff7a3a', 'M-4 -48L0 -57 4 -48Z'), d)) + `<g transform="translate(0 -46)">${p('#19070f', 'M-13 5C-22 0-26-6-25-14c5 6 11 8 17 9Z') + p('#19070f', 'M13 5C22 0 26-6 25-14c-5 6-11 8-17 9Z') + fx('flick', flame(17, 7), 0.9) + p('#ff4a3a', 'M0 -5l5 6-5 6-5-6Z')}</g>`,
  seer: band('#2a2470', 8) + band('#f0c558', 2.4, 49) + band('#9a8cff', 1.6, 43) + fx('spin', ring(8, (i, d) => at(0, 0, i % 2 ? c('#c9f2ff', 0, -46, 2.4) : star(GOLD, 0, -46, 5.4), d)), 18) + at(0, -48, p('#ffe9a8', 'M4 -9a10 10 0 1 0 6 14a8 8 0 1 1-6-14Z')) + [[-38, 30, 0], [40, 24, 1], [32, -38, 0.5]].map(([x, y, d]) => at(x, y, fx('twinkle', spark('#ffffff', 0, 0, 9), 2, d))).join(''),
  lord: fx('spin', ring(16, (_, d) => at(0, 0, r('#e2ab3c', -4, -57, 8, 10, 1.5), d)), 24) + band('#8a5a22', 9, 46.5) + band('#e2ab3c', 5, 46.5) + ring(12, (i, d) => at(0, 0, i % 3 ? r('#5a3812', -0.8, -48.5, 1.6, 4) : p('#a5242a', 'M0 -50l2.6 3.5L0 -43l-2.6-3.5Z'), d)) + at(0, -50, p('#f8d47a', 'M-13 6L-15 -7l7 5 8-9 8 9 7-5-2 13Z') + c('#a5242a', 0, 1, 2.4)),
  phoenix: rg('fp', [[0.7, '#ffb04a', 0], [0.8, '#ffb04a', 0.75], [1, '#ffb04a', 0]]) + fx('glow', `<circle r="60" fill="url(#$fp)"/>`, 1.6) + fx('spin', ring(14, (i, d) => at(0, 0, p(i % 2 ? '#ff8a2a' : '#d8342a', 'M-6 -46Q-6 -56 0 -61 6 -56 6 -46Z') + p('#ffe08a', 'M-2 -50Q-2 -55 0 -58 2 -55 2 -50Z'), d)), 26) + band('#8e1420', 8) + band('#f0c558', 3.6) + at(0, -49, fx('flick', flame(15, 7), 0.9)) + `<g transform="translate(0 -46)">${p('#f0c558', 'M-11 5L-13-5l6 4 7-9 7 9 6-4-2 10Z')}${p('#d8342a', 'M0-3l4 4-4 5-4-5Z')}</g>`,
}
