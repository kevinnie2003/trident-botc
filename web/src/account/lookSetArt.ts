// 后来加的三套传说：深海君王、冰雪女王、森林女神，还有它们的头像框。写法和工具同 lookFxArt.ts
import { arms, at, band, blink, bubbles, butterfly, c, falling, flower, fx, type FxArt, g, GRIP, lg, m, m2, p, petal, pxBlink, pxFalling, pxRise, r, rg, ring, s, seeds, star, twinkles } from './lookFxArt'

const GOLD = '#f0c558', PALE = '#ffe9a8', DARK = '#a87820'

// ——— 深海君王 ———
const tentacle = (w: number) => s('#0b2a3c', 22, `M88 176C40 ${190 + w} 20 ${150 - w} 34 ${116 - w}S${20 - w} 60 ${-2 - w} ${66 + w}`) + s('#2a8a92', 15, `M88 176C40 ${190 + w} 20 ${150 - w} 34 ${116 - w}S${20 - w} 60 ${-2 - w} ${66 + w}`) + s('#8ff0d8', 4, `M80 182C44 ${196 + w} 28 ${152 - w} 40 ${120 - w}`)
const tentacle2 = (w: number) => s('#0b2a3c', 20, `M90 150C62 ${120 - w} 40 ${90 + w} 50 ${50 - w}S${28 + w} 6 ${8 + w} ${10 - w}`) + s('#1f6f86', 13, `M90 150C62 ${120 - w} 40 ${90 + w} 50 ${50 - w}S${28 + w} 6 ${8 + w} ${10 - w}`) + s('#7adfe0', 3.4, `M86 142C66 ${116 - w} 47 ${88 + w} 56 ${56 - w}`)
const scale = (f: string, x: number, y: number) => p(f, `M${x - 7} ${y}q0 9 7 9t7-9Z`)
const TRIDENT = s('#0f3a4a', 8, 'M147 246V60') + s('#5fd8d0', 3, 'M145 244V62') + p(GOLD, 'M147 -4L139 18H143V46C132 46 128 38 128 24L122 12 118 26C118 46 130 56 143 57V70H151V57C164 56 176 46 176 26L172 12 166 24C166 38 162 46 151 46V18H155Z') + p(PALE, 'M147 -4L139 18H143V52H146Z') + c('#5fe8e0', 147, 60, 6.5) + c('#e8fffb', 145, 58, 2.2) + p(DARK, 'M140 70h14v6h-14ZM141 238h12v8h-12Z') + GRIP
const ABYSS: Record<string, FxArt> = {
  'bg.abyss': {
    art: lg('ab', [[0, '#2aa6b0'], [0.45, '#0f5a78'], [1, '#04182c']]) + r(g('ab', '#0f4a68'), 0, -26, 200, 286) + m(p('#0a3a54', 'M-4 260V40h8l4-14h14l4 14h8v220Z') + p('#13607c', 'M4 260V48h5v212ZM16 260V48h5v212Z') + p('#0a3a54', 'M-4 28h40v10H-4Z')) + p('#0a3a54', 'M20 30Q100 -40 180 30l-8 12Q100 -20 28 42Z') + c('#8ff5ea', 100, 40, 46) + c('#c9fff6', 100, 40, 34) + p('#062236', 'M0 226q26-14 52 0t50 0 50 0 48-4v38H0Z') + m(s('#e2607a', 6, 'M22 232V206M22 218l-12-10M22 214l12-12') + s('#f0a04a', 5, 'M52 236v-18l-7-8M52 220l8-8')) + star(GOLD, 78, 242, 7) + c('#f4f0ff', 126, 244, 4),
    behind: at(100, -30, [-24, 4, 30].map((d, i) => `<g transform="rotate(${d})">${fx('sweep', p('#c9fff6" fill-opacity=".16', 'M-8 0H8L36 250H-36Z'), 5 + i, i * 1.6)}</g>`).join('')) + bubbles(14, 205) + [[70, 22, 0], [120, 30, 14]].map(([y, t, d]) => fx('drift', at(0, y, p('#0a3148', 'M-16 0Q-4 -11 12 0-4 11-16 0ZM10 0l12-8v16Z')), t, d)).join(''),
    front: bubbles(6, 57), pxBehind: pxRise(14, 205, ['#c9f4ff', '#8ff5ea']), pxFront: pxRise(5, 57, ['#e8fbff']),
  },
  'back.abysstentacles': {
    art: m(fx('sway', tentacle2(0), 3.4) + fx('sway', tentacle(0), 4.2, 1)), art2: m(tentacle2(5) + tentacle(6)),
    behind: at(100, 110, rg('at', [[0, '#5fe8e0', 0.5], [1, '#5fe8e0', 0]]) + fx('glow', '<circle r="112" fill="url(#$at)"/>', 3)), pxBehind: pxRise(8, 71, ['#8ff5ea', '#c9f4ff']),
  },
  'wear.abyssarmor': {
    art: p('#0a2a44', 'M70 140C54 176 46 214 38 246q18-10 32-2 14-8 30 0 16-8 30 0 14-8 32 2C154 214 146 176 130 140Z') + p('#1a6a86', 'M76 140C68 176 64 210 60 242q20-8 40 2 20-10 40-2C136 210 132 176 124 140Z') + m([[74, 206], [88, 206], [81, 217], [95, 217], [74, 228], [88, 228]].map(([x, y], i) => scale(i % 2 ? '#3fb0ae' : '#2a8a92', x, y)).join('') + scale('#3fb0ae', 100, 206))
      + arms('#125070', GOLD) + p('#125070', 'M72 138q28-10 56 0l4 54q-32 12-64 0Z') + p(GOLD, 'M78 138l22 26 22-26 6 4-28 36-28-36Z') + m(p('#e2607a', 'M84 138C72 124 54 126 44 140c8-1 12 2 12 8 8-2 12 0 14 6 6-4 12-6 16-6Z') + s('#ffb0b8', 2.4, 'M50 138q14-6 28 6')) + p(GOLD, 'M67 188q33 12 66 0v9q-33 12-66 0Z') + fx('pulse', c('#f4f0ff', 100, 168, 7) + c('#fff', 98, 166, 2.4), 2.2),
    front: twinkles('#e8fffb', [100, 168, 12], [70, 216], [132, 226], [116, 150, 7]), pxFront: blink('#e8fffb', [20, 34], [14, 44], [27, 46]),
  },
  'hat.abysscrown': {
    art: m(s('#c84a68', 8, 'M60 56C50 40 46 26 50 6M50 28L36 14M54 40l-16-4') + s('#ff8a9c', 3.4, 'M60 54C52 40 48 26 52 8M50 28L38 16')) + p(GOLD, 'M56 62L50 36l18 12 10-22 22 18 22-18 10 22 18-12-6 26q-44 14-88 0Z') + p(DARK, 'M56 60q44 14 88 0v7q-44 14-88 0Z') + c('#5fe8e0', 100, 36, 9) + c('#e8fffb', 97, 33, 3) + m(c('#f4f0ff', 78, 28, 4.6) + c('#f4f0ff', 50, 36, 4) + c('#f4f0ff', 78, 64, 3)) + c('#f4f0ff', 100, 67, 3.4),
    front: at(100, 36, rg('ac', [[0, '#8ff5ea', 0.8], [1, '#8ff5ea', 0]]) + fx('glow', '<circle r="24" fill="url(#$ac)"/>', 2)) + twinkles('#fff', [50, 34, 8], [122, 26, 8]), pxFront: blink('#fff', [10, 6], [24, 5]),
  },
  'hand.abysstrident': {
    art: TRIDENT,
    front: at(147, 34, rg('tr', [[0, '#8ff5ea', 0.3], [1, '#8ff5ea', 0]]) + fx('glow', '<circle r="42" fill="url(#$tr)"/>', 1.8) + fx('spin', ring(3, (_, d) => at(0, 0, c('#c9fff6', 0, -34, 3.4), d)), 4)) + twinkles('#fff', [147, -2, 11], [120, 14, 8], [174, 14, 8]), pxFront: blink('#e8fffb', [29, 1], [24, 4], [35, 5]),
  },
}

// ——— 冰雪女王 ———
const flake = (f: string, R: number, w: number) => ring(6, (_, d) => at(0, 0, s(f, w, `M0 0V${-R}M0 ${-R * 0.55}L${-R * 0.2} ${-R * 0.76}M0 ${-R * 0.55}L${R * 0.2} ${-R * 0.76}M0 ${-R * 0.3}L${-R * 0.15} ${-R * 0.45}M0 ${-R * 0.3}L${R * 0.15} ${-R * 0.45}`), d))
const halo = (off: number) => at(0, 0, flake('#7ab8f0', 104, 8) + flake('#f2fbff', 102, 3.6) + ring(6, (_, d) => at(0, 0, p('#bfe8ff', 'M0 -118l8 14-8 14-8-14Z'), d)) + `<circle r="60" fill="none" stroke="#bfe8ff" stroke-width="3" stroke-dasharray="4 9"/>`, off)
const FROST: Record<string, FxArt> = {
  'bg.icepalace': {
    art: lg('ip', [[0, '#101a4a'], [0.6, '#3a5ab8'], [1, '#b8e0ff']]) + r(g('ip', '#2c4796'), 0, -26, 200, 286) + p('#7af0d0" fill-opacity=".5', 'M0 10Q50 -22 100 14T200 0V34Q150 60 100 40T0 46Z') + p('#c0a0ff" fill-opacity=".4', 'M0 -8Q60 20 120 -10T200 -16V4Q150 30 110 14T0 20Z') + m(p('#8fc4f0', 'M8 230V110l14-44 14 44v120Z') + p('#d8f0ff', 'M8 230V110l14-44v164Z') + p('#8fc4f0', 'M44 230V132l10-30 10 30v98Z') + p('#d8f0ff', 'M44 230V132l10-30v128Z')) + p('#7ab0e4', 'M62 230V96l38-90 38 90v134Z') + p('#c8e8ff', 'M62 230V96l38-90v224Z') + p('#2c4796', 'M84 230v-60q16-26 32 0v60Z') + p('#eaf6ff', 'M0 222Q50 206 100 218T200 212V260H0Z') + p('#fff', 'M0 242Q60 228 120 240T200 234V260H0Z'),
    behind: falling(16, 401, (b) => (b > 0.7 ? flake('#fff', 6, 1.4) : c('#fff', 0, 0, 1.4 + b * 2))) + twinkles('#fff', [30, 0], [170, 24], [140, -12, 8]), front: falling(7, 83, (b) => c('#fff', 0, 0, 2 + b * 2)),
    pxBehind: pxFalling(18, 401, ['#ffffff', '#d8f0ff']), pxFront: pxFalling(6, 83, ['#ffffff']),
  },
  'back.frosthalo': {
    art: at(100, 96, fx('spin', halo(0), 36)), art2: at(100, 96, halo(30)), pxArt: at(100, 96, flake('#7ab8f0', 106, 15) + flake('#f2fbff', 104, 8)),
    behind: at(100, 96, rg('fr', [[0, '#d8f4ff', 0.75], [1, '#8fc8ff', 0]]) + fx('glow', '<circle r="118" fill="url(#$fr)"/>', 3)), front: twinkles('#fff', [24, 40, 11], [176, 48, 11], [36, 158], [166, 150]), pxFront: blink('#fff', [5, 10], [35, 11], [7, 32]),
  },
  'wear.frostgown': {
    art: lg('frg', [[0, '#e8f8ff'], [0.5, '#9fd0f6'], [1, '#4f86d8']]) + p('#3f70c0', 'M76 180C60 200 40 226 30 248q70 12 140 0C160 226 140 200 124 180Z') + p(g('frg', '#9fd0f6'), 'M78 142q22-8 44 0l4 42C140 202 156 226 162 244q-62 14-124 0C44 226 60 202 74 184Z') + m(p('#e8f8ff" fill-opacity=".7', 'M92 190L74 246q-8-1-16-3Z')) + arms('#c8e8fc', '#fff') + p('#d8f2ff', 'M78 142q22 12 44 0l4 40q-26 11-52 0Z') + s('#fff', 3.4, 'M75 183q25 10 50 0') + m(p('#fff', 'M86 134C72 128 56 132 48 146q2 9 10 9 4 8 13 5 6 6 14 0 6 2 15-3v-14Z')) + at(100, 166, flake('#4f86d8', 13, 2.2)) + at(70, 226, flake('#fff', 11, 2)) + at(104, 218, flake('#fff', 9, 1.8)) + at(134, 230, flake('#fff', 11, 2)) + c('#5fb4ff', 100, 148, 5),
    front: twinkles('#fff', [100, 148, 11], [70, 226], [134, 230], [104, 218, 8], [60, 200, 7]), pxFront: blink('#fff', [14, 45], [27, 46], [21, 40]),
  },
  'hat.frostcrown': {
    art: at(100, 16, flake('#5f9ce0', 27, 7) + flake('#f2fbff', 26, 3.4) + c('#bfe8ff', 0, 0, 5)) + m(p('#8fc8f4', 'M60 60L48 28l16 14 4-24 14 28 12-6-4 26Z') + p('#e2f6ff', 'M60 60L48 28l12 14ZM68 18l2 30 8-10Z')) + p('#c8d8ea', 'M56 58q44 14 88 0v8q-44 14-88 0Z') + p('#fff', 'M56 58q44 14 88 0v3q-44 14-88 0Z') + c('#5fb4ff', 100, 65, 4.6) + m(c('#5fb4ff', 76, 62, 3)),
    front: twinkles('#fff', [100, 14, 14], [68, 20], [132, 20], [48, 30, 7]), pxFront: blink('#fff', [20, 3], [13, 5], [27, 5]),
  },
  'hand.frostscepter': {
    art: s('#5f86c0', 7, 'M147 244V74') + s('#e8f8ff', 2.6, 'M145 242V76') + p('#5fa8e8', 'M147 -14L130 24l10 40h14l10-40Z') + p('#c8ecff', 'M147 -14L130 24l10 40h7Z') + p('#f4fcff', 'M147 -14L138 24l5 30Z') + m2b(p('#8fd0f8', 'M-10 62l-18-18 4 24 14 8Z')) + p('#c8d8ea', 'M137 66h20l-4 9h-12ZM140 206h14v5h-14Z') + GRIP,
    front: at(147, 26, rg('fs', [[0, '#d8f4ff', 0.85], [1, '#8fc8ff', 0]]) + fx('glow', '<circle r="40" fill="url(#$fs)"/>', 2) + fx('spin', ring(6, (_, d) => at(0, 0, at(0, -36, flake('#fff', 6, 1.6)), d)), 9)) + twinkles('#fff', [147, -8, 12]), pxFront: blink('#fff', [29, 0], [24, 8], [35, 9]),
  },
}
function m2b(x: string) { return at(147, 0, m2(x)) }

// ——— 森林女神 ———
const leaf = (f: string, l: string, h: number) => p(f, `M0 0C${-h * 0.34} ${-h * 0.3} ${-h * 0.28} ${-h * 0.75} 0 ${-h}C${h * 0.28} ${-h * 0.75} ${h * 0.34} ${-h * 0.3} 0 0Z`) + s(l, 1.6, `M0 0V${-h * 0.8}M0 ${-h * 0.3}L${-h * 0.14} ${-h * 0.48}M0 ${-h * 0.3}L${h * 0.14} ${-h * 0.48}`)
const fairyWing = (k: number) => `<g transform="translate(92 150) scale(${k} 1)">` + p(g('w1', '#7ae0b0'), 'M0 0C-20 -60 -62 -118 -102 -112C-108 -70 -72 -10 0 6Z') + p(g('w2', '#c0a0f0'), 'M0 4C-40 -6 -84 14 -88 48C-60 78 -18 50 0 14Z') + s('#fffbe0', 2.4, 'M0 0C-30 -46 -60 -86 -92 -102M-14 -20C-44 -40 -70 -50 -92 -56M0 8C-30 14 -56 26 -78 46M-20 14Q-40 40 -50 58') + c('#fffbe0', -84, -92, 6) + c('#ff9ac8', -74, -58, 7) + c('#fffbe0', -66, 38, 6) + '</g>'
const WINGS = lg('w1', [[0, '#b8ffe0', 0.95], [1, '#3fb888', 0.9]]) + lg('w2', [[0, '#e8d0ff', 0.95], [1, '#9a78e0', 0.9]])
const vine = (x: number, y: number, h: number) => s('#3a7a48', 5, `M${x} ${y}q-10 ${h * 0.3} 0 ${h * 0.6}t0 ${h * 0.4}`)
const FOREST: Record<string, FxArt> = {
  'bg.fairywood': {
    art: lg('fy', [[0, '#0f3a3c'], [0.55, '#1f7a5c'], [1, '#a8e07a']]) + r(g('fy', '#1c6650'), 0, -26, 200, 286) + c('#d8ffb0" fill-opacity=".35', 100, 70, 84) + c('#f0ffd0', 100, 66, 48) + m(p('#0c2c2c', 'M-6 260V-26h30q-6 60 2 110 8 60 0 90 6 50 26 86Z') + p('#123c38', 'M22 40q30-6 40-34 2 28-36 50Z') + c('#1a5a44', 14, -14, 34) + c('#1a5a44', 52, -22, 26) + c('#25705a', 30, -28, 24) + vine(44, 4, 60) + vine(62, -6, 44)) + p('#1a5a3c', 'M0 218q50-20 100-4t100-6v52H0Z') + p('#2f8a4c', 'M0 240q60-16 110-4t90-6v30H0Z') + m(at(30, 236, s('#f4ead0', 5, 'M0 0v-12') + p('#e2607a', 'M-12 -10Q0 -28 12 -10Z') + c('#fff', -4, -15, 2) + c('#fff', 4, -14, 1.8)) + flower('#ffd2e6', 62, 240, 6)),
    behind: seeds(18, 311).map(([x, a, b]) => at(6 + x * 188, 30 + a * 210, fx('mote', c(b > 0.5 ? '#fffbb0' : '#c8ffb0', 0, 0, 1.6 + b * 2), 2.6 + a * 2.4, b * 5))).join('') + at(100, 66, rg('fm', [[0, '#f0ffd0', 0.7], [1, '#f0ffd0', 0]]) + fx('glow', '<circle r="92" fill="url(#$fm)"/>', 4)),
    front: falling(7, 217, (b) => petal(b > 0.5 ? '#ffb0d0' : '#c8f08a', 0.9)), pxBehind: pxBlink(14, 311, ['#fffbb0', '#c8ffb0']), pxFront: pxFalling(6, 217, ['#ffb0d0', '#c8f08a']),
  },
  'back.fairywings': {
    art: WINGS + m(fx('flap', fairyWing(1), 2.2)), art2: WINGS + m(fairyWing(0.82)),
    behind: at(100, 118, rg('fai', [[0, '#c8ffd8', 0.6], [1, '#c8ffd8', 0]]) + fx('glow', '<circle r="112" fill="url(#$fai)"/>', 2.6)), front: twinkles('#fffbe0', [14, 52, 11], [186, 52, 11], [26, 184], [174, 184]), pxFront: blink('#fffbe0', [3, 12], [36, 12], [5, 36]),
  },
  'wear.petalgown': {
    art: m(p('#e2a0c0', 'M78 244q0-8 9-8h9v8Z')) + ring(9, (i) => at(100, 178, p(i % 2 ? '#ffb0d0' : '#ff8ab8', 'M-6 0C-24 -26 -18 -58 0 -68C18 -58 24 -26 6 0Z'), 180 + (i - 4) * 16)) + ring(5, (i) => at(100, 176, leaf('#4fae5c', '#2f7a3c', 40), 180 + (i - 2) * 22)) + s('@s', 12, 'M77 148Q60 160 57 184') + s('@s', 12, 'M123 148Q142 156 146 172') + c('@s', 56, 187, 7) + c('@s', 147, 178, 7) + p('#4fae5c', 'M78 142q22-6 44 0l4 40q-26 10-52 0Z') + p('#7ad07a', 'M100 146l14 34q-14 4-28 0Z') + m(at(78, 146, leaf('#3a8a4a', '#1f5a2c', 26), -70) + at(82, 146, leaf('#7ad07a', '#3a8a4a', 22), -100) + flower('#fff', 58, 180, 7) + flower('#ffd2e6', 80, 180, 7)) + flower('#fff', 100, 180, 9) + s(GOLD, 2.6, 'M84 142Q100 158 116 142') + c('#8ff0b0', 100, 152, 4.4),
    front: twinkles('#fffbe0', [100, 152, 10], [70, 218], [130, 222], [100, 236, 8]), pxFront: blink('#fffbe0', [14, 44], [26, 45], [20, 48]),
  },
  'hat.antlerwreath': {
    art: m(s('#7a5230', 8, 'M66 54C48 36 44 12 52 -14M47 22L28 6M50 34L30 30M50 2L64 -12') + s('#d8a868', 3, 'M66 52C51 36 47 12 54 -12M47 22L30 8')) + s('#3a7a48', 9, 'M54 66Q100 38 146 66') + m(at(58, 60, leaf('#7ad07a', '#3a8a4a', 20), -60) + at(76, 52, leaf('#4fae5c', '#2f7a3c', 20), -30) + flower('#ffb0d0', 66, 58, 10) + flower('#fff', 83, 50, 9) + flower('#ffe08a', 44, 16, 6) + flower('#ffb0d0', 52, -10, 6)) + flower('#ff8ab8', 100, 46, 13),
    front: at(52, -16, fx('bob', butterfly('#8fd8ff', '#e8fbff'), 1.4)) + at(150, 4, fx('bob', butterfly('#ffb0e0', '#fff0fa'), 1.7, 0.6)) + twinkles('#fffbe0', [100, 44, 10], [40, 6, 7]), pxFront: blink('#fffbe0', [20, 9], [9, 2], [31, 2]),
  },
  'hand.vinestaff': {
    art: s('#5a3a20', 9, 'M147 246C151 190 143 130 147 74') + s('#9a6a3a', 3, 'M146 240C149 190 141 130 145 80') + s('#4fae5c', 4, 'M151 236q-14-12 0-26t-4-28 2-28-4-26 4-24') + s('#5a3a20', 8, 'M147 78C126 66 124 32 146 24M147 78C170 66 172 32 150 22') + at(147, 48, ring(6, (_, d) => at(0, 0, petal('#ff9ac8', 1.7), d) + at(0, 0, at(0, -11, petal('#ffd2e6', 1.2)), d)) + c('#fffbb0', 0, 0, 6.5)) + at(154, 206, leaf('#7ad07a', '#3a8a4a', 20), 60) + at(142, 130, leaf('#4fae5c', '#2f7a3c', 20), -60) + GRIP,
    front: at(147, 48, rg('vs', [[0, '#fff6b0', 0.85], [1, '#ffb0d0', 0]]) + fx('glow', '<circle r="38" fill="url(#$vs)"/>', 2)) + seeds(8, 91).map(([x, a, b]) => at(118 + x * 60, 84, fx('mote', c('#fffbb0', 0, 0, 1.6 + b * 1.6), 2.4 + a * 2, b * 4))).join(''), pxFront: blink('#fffbb0', [25, 6], [34, 8], [30, 14]),
  },
}
export const MORE_SETS: Record<string, FxArt> = { ...ABYSS, ...FROST, ...FOREST }

const rim = (id: string, f: string) => rg(id, [[0.7, f, 0], [0.8, f, 0.75], [1, f, 0]]) + fx('glow', `<circle r="60" fill="url(#$${id})"/>`, 2.4)
export const MORE_FRAMES = {
  abyss: rim('ra', '#5fe8e0') + fx('sway', ring(8, (i, d) => at(0, 0, s('#1f6f86', 6, i % 2 ? 'M0 -46Q8 -54 2 -60' : 'M0 -46Q-8 -54 -2 -60'), d)), 4) + band('#0b3a54', 8) + band('#5fd8d0', 3.4) + ring(8, (_, d) => at(0, 0, c('#f4f0ff', 0, -47, 2.6), d + 22)) + at(0, -46, p(GOLD, 'M0 -14l-3 6h2v6c-4 0-6-3-6-6l-3-4-2 5c0 6 5 9 11 9v4h2v-4c6 0 11-3 11-9l-2-5-3 4c0 3-2 6-6 6v-6h2Z')),
  frost: rim('rb', '#bfe8ff') + fx('spin', ring(12, (i, d) => at(0, 0, i % 2 ? p('#8fc8f4', 'M-4 -46L0 -57 4 -46Z') : p('#e8f8ff', 'M-5 -46L0 -61 5 -46Z'), d)), 40) + band('#4f86d8', 8) + band('#e8f8ff', 3.4) + at(0, -47, flake('#3f70c0', 13, 4.4) + flake('#fff', 12.5, 2)),
  forest: rim('rc', '#a8f0a0') + ring(16, (i, d) => at(0, 0, at(0, -45, leaf(i % 2 ? '#4fae5c' : '#7ad07a', '#2f7a3c', 15), i % 2 ? 28 : -28), d)) + band('#5a3a20', 7) + band('#7ad07a', 2.6) + fx('spin', ring(6, (i, d) => flowerAt(i % 2 ? '#ffb0d0' : '#fff', d)), 40),
}
function flowerAt(f: string, d: number) { return at(0, 0, flower(f, 0, -47, 7), d) }
