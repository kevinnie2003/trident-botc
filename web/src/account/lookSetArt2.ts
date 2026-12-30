// 传说套装第三批：炽天使、幽冥死神、霓虹骇客、云海剑仙、雷霆战神，还有它们的头像框（用户 2026-12-30 要再多几套）。写法和工具同 lookFxArt.ts
import { arms, at, band, blink, c, e, falling, flame, fx, type FxArt, g, GRIP, legs, lg, m, m2, p, petal, pxBlink, pxFalling, pxRise, r, rg, ring, s, seeds, star, twinkles } from './lookFxArt'

const GOLD = '#f0c558', PALE = '#ffe9a8', DARK = '#a87820', INK = '#1a1724'
const sky = (id: string, a: string, b: string, d: string, flat: string) => lg(id, [[0, a], [0.55, b], [1, d]]) + r(g(id, flat), 0, -26, 200, 286)
const glow = (id: string, f: string, x: number, y: number, R: number, sec = 2.4, q = 0.65) => at(x, y, rg(id, [[0, f, q], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))
const rising = (n: number, seed: number, a: string, b: string, y = 254) => seeds(n, seed).map(([x, k, q]) => at(6 + x * 188, y, fx('rise', c(q > 0.5 ? a : b, 0, 0, 1.4 + q * 2), 3.2 + k * 3, q * 6))).join('')
const puff = (f: string, x: number, y: number, k = 1) => at(x, y, e(f, 0, 0, 30, 11) + c(f, -10, -8, 11) + c(f, 7, -11, 14), 0, k)
const plume = (f: string, l: string, h: number, w: number) => p(f, `M0 0C${-w} ${-h * 0.3} ${-w * 0.9} ${-h * 0.8} 0 ${-h}C${w * 0.9} ${-h * 0.8} ${w} ${-h * 0.3} 0 0Z`) + p(l, `M${-w * 0.42} ${-h * 0.8}Q${-w * 0.2} ${-h * 0.95} 0 ${-h}Q${w * 0.2} ${-h * 0.95} ${w * 0.42} ${-h * 0.8}Q0 ${-h * 0.7} ${-w * 0.42} ${-h * 0.8}Z`) + s(l, 1.4, `M0 ${-h * 0.15}V${-h * 0.75}`)
const zig = (f: string, k = 1) => p(f, `M${5 * k} ${-22 * k}L${-10 * k} ${3 * k}H${-1 * k}L${-6 * k} ${22 * k}L${10 * k} ${-6 * k}H${1 * k}Z`)

// ——— 炽天使 ———
const seraphWing = (up: number) => ([[-128, 74], [-112, 88], [-98, 84], [-74, 98], [-60, 116], [-46, 112], [-28, 104], [-16, 116], [-5, 104]] as const).map(([d, h], i) => at(84, i < 3 ? 160 : i < 6 ? 146 : 130, plume(i % 2 ? '#ffffff' : '#e6eefc', GOLD, h, 12), d - up)).join('')
const SERAPH: Record<string, FxArt> = {
  'bg.heaven': {
    art: sky('hv', '#4a8fe0', '#a8d4ff', '#fff0cf', '#9accf8') + c('#fff6d8', 100, 66, 70) + c('#ffffff', 100, 66, 52) + m(r('#f4ead0', 12, 70, 22, 150) + r('#ffffff', 15, 70, 6, 150) + r(GOLD, 7, 60, 32, 12, 2) + r(GOLD, 7, 212, 32, 10, 2)) + p('#f4ead0', 'M4 60Q100 -44 196 60H180Q100 -14 20 60Z') + s(GOLD, 3, 'M6 58Q100 -44 194 58') + puff('#ffffff', 26, 232, 1.4) + puff('#ffffff', 176, 230, 1.4) + puff('#f4f8ff', 100, 244, 1.8) + puff('#ffffff', 60, 250, 1.2) + puff('#ffffff', 146, 252, 1.2),
    behind: at(100, 66, fx('spin', ring(14, (i, d) => at(0, 0, p(`#fff6cf" fill-opacity="${i % 2 ? 0.3 : 0.55}`, 'M-5 -66L0 -150 5 -66Z'), d)), 44)) + [[20, 34, 0], [150, 26, 12]].map(([y, t, d]) => fx('drift', puff('#ffffff', 0, y, 0.8), t, d)).join(''),
    front: falling(7, 131, () => at(0, 0, plume('#ffffff', GOLD, 20, 5), 30)) + twinkles('#fff', [40, 20], [162, 34]), pxBehind: pxBlink(10, 131, ['#ffffff', '#fff6cf']), pxFront: pxFalling(6, 131, ['#ffffff', GOLD]),
  },
  'back.seraphwings': {
    art: m(fx('flap', seraphWing(0), 3)), art2: m(seraphWing(-6)),
    behind: glow('sw', '#fff0b8', 100, 120, 114, 2.8), front: twinkles('#fffbe0', [20, 54, 11], [180, 54, 11], [24, 196], [176, 196]) + falling(4, 57, () => plume('#ffffff', GOLD, 16, 4)), pxFront: blink('#fffbe0', [4, 12], [35, 12], [5, 38]),
  },
  'wear.seraphrobe': {
    art: lg('sr', [[0, '#ffffff'], [1, '#d4e2fa']]) + p(g('sr', '#eef4ff'), 'M74 138q26-9 52 0C134 180 144 214 150 242q-50 12-100 0C56 214 66 180 74 138Z') + p('#c4d6f4', 'M84 200L76 246q-6 0-12-2ZM116 200L124 246q6 0 12-2Z') + p('#ffffff', 'M76 138C58 148 42 170 34 198q16 10 32 2C70 184 80 176 84 160ZM124 138C140 146 158 160 172 190q-14 10-30 6C134 180 122 172 116 160Z') + s(GOLD, 4, 'M34 198q16 10 32 2M172 190q-14 10-30 6M50 242q50 12 100 0') + c('@s', 52, 193, 7) + c('@s', 147, 178, 7)
      + p('#3f7ad8', 'M90 136L88 244h24L110 136Z') + p('#6fa4f2', 'M95 136L94 245h12L105 136Z') + m(p(GOLD, 'M98 134L74 138 70 152 98 160Z') + p(PALE, 'M96 138L78 141 76 149 96 154Z')) + s(GOLD, 4.5, 'M72 186q28 10 56 0') + c(GOLD, 100, 148, 8) + c('#8fdcff', 100, 148, 4.6) + at(100, 216, p(GOLD, 'M-3 -14h6v9h9v6h-9v15h-6v-15h-9v-6h9Z')),
    front: glow('srg', '#8fdcff', 100, 148, 24, 2) + twinkles('#fff', [100, 148, 10], [100, 214, 9], [60, 226], [142, 222]), pxFront: blink('#fff', [20, 29], [13, 45], [28, 45]),
  },
  'hat.seraphcrown': {
    art: `<ellipse cx="100" cy="18" rx="50" ry="14" fill="none" stroke="${DARK}" stroke-width="9"/><ellipse cx="100" cy="17" rx="50" ry="14" fill="none" stroke="#ffe08a" stroke-width="5"/>` + ring(7, (i) => at(100 + 50 * Math.cos(((i + 0.5) / 7) * Math.PI * 2), 17 + 14 * Math.sin(((i + 0.5) / 7) * Math.PI * 2), star('#fffbe0', 0, 0, 6))) + s(GOLD, 6, 'M56 64Q100 38 144 64') + m(at(60, 60, plume('#ffffff', GOLD, 32, 8), -56) + at(62, 58, plume('#e6eefc', GOLD, 26, 7), -28)) + p(GOLD, 'M100 36l9 13-9 13-9-13Z') + p('#8fdcff', 'M100 41l5.500 8-5.500 8-5.500-8Z'),
    front: glow('sh', '#fff0b8', 100, 18, 62, 2.2, 0.5) + twinkles('#fff', [50, 18, 10], [150, 18, 10], [100, 2, 8], [100, 48, 9]), pxFront: blink('#fff', [10, 3], [30, 3], [20, 9]),
  },
  'hand.holyspear': {
    art: s(DARK, 8, 'M147 246V60') + s(PALE, 3, 'M145 244V62') + p('#ffffff', 'M147 -20L134 22l13 34 13-34Z') + p('#c4d6f4', 'M147 -20L160 22 147 56Z') + m2at(147, p(GOLD, 'M0 50C-10 52-24 44-26 24C-20 32-12 34-6 30Z')) + c(GOLD, 147, 52, 8) + c('#8fdcff', 147, 52, 4.4) + p('#3f7ad8', 'M150 64q20 6 14 26 10 6 4 20-4-12-14-14 4-16-8-24Z') + r(GOLD, 141, 238, 12, 8, 2) + GRIP,
    front: glow('hs', '#fff0b8', 147, 20, 44, 1.8, 0.45) + twinkles('#fff', [147, -14, 13], [134, 30, 8], [147, 52, 9]), pxFront: blink('#fff', [29, -1], [26, 7], [33, 5]),
  },
}
function m2at(x: number, a: string) { return at(x, 0, m2(a)) }

// ——— 幽冥死神 ———
const soulFire = (h: number, w: number) => flame(h, w).replace('#e8402c', '#0f8a6a').replace('#ff9a3a', '#3fe0a0').replace('#ffe08a', '#e0ffe8')
const skull = (k: number) => at(0, 0, p('#e8ecdc', 'M-13 4C-20 -16 -10 -26 0 -26S20 -16 13 4L9 6V14H-9V6Z') + m2(e('#12241f', -6.5, -6, 4.8, 5.6) + c('#3fe0a0', -6.5, -5, 2)) + p('#12241f', 'M0 0l-3 6h6Z') + s('#8a927f', 1.6, 'M-4 8v6M0 8v6M4 8v6'), 0, k)
const wisp = p('#7af0c0" fill-opacity=".75', 'M-9 8C-12 -8 -4 -16 0 -16S12 -8 9 8Q14 22 2 34 4 20 -9 8Z') + c('#0a3a30', -3.5, -4, 2) + c('#0a3a30', 3.5, -4, 2)
const boneWing = (up: number) => `<g transform="rotate(${up} 86 152)">` + s('#12241f', 13, 'M86 152C70 118 54 82 22 34M66 112L-4 78M74 128L2 118M80 142L24 154M22 34L-4 26') + s('#e8ecdc', 7.5, 'M86 152C70 118 54 82 22 34M66 112L-4 78M74 128L2 118M80 142L24 154M22 34L-4 26') + p('#1f7a5c" fill-opacity=".6', 'M24 40L66 112 0 78ZM64 114L74 128 4 116 0 82ZM76 130L80 142 26 152 6 120Z') + [[22, 34], [66, 112], [74, 128], [44, 74]].map(([x, y]) => c('#e8ecdc', x, y, 6)).join('') + '</g>'
const grave = (x: number, y: number) => at(x, y, p('#2a4640', 'M-11 0V-24Q-11 -36 0 -36T11 -24V0Z') + s('#5f8a7c', 2.4, 'M0 -28v14M-5 -23h10'))
const REAPER: Record<string, FxArt> = {
  'bg.styx': {
    art: sky('sx', '#04100f', '#0f3a34', '#2a8a6c', '#0f3a34') + c('#c8ffdc" fill-opacity=".3', 100, 44, 64) + c('#dcffe8', 100, 44, 46) + c('#a8e8c4', 84, 34, 8) + c('#a8e8c4', 122, 56, 6) + m(p('#06201c', 'M-4 212L16 110l14 40 14-30 22 92Z')) + p('#0a2a26', 'M0 200H200V260H0Z') + p('#3fd8a0', 'M84 200h32Q96 216 134 228T160 260H56Q92 244 84 230T84 200Z') + s('#c8ffdc', 2.4, 'M94 206h14M96 222h20M88 240h30M82 252h22') + grave(24, 232) + grave(178, 236) + grave(52, 252) + s('#06201c', 5, 'M186 214V120M186 150l-20-20M186 136l14-18M172 136l-2-14'),
    behind: [[70, 15, 0], [120, 20, 7], [40, 24, 15]].map(([y, t, d]) => fx('drift', at(0, y, wisp, 40), t, d)).join('') + glow('sm', '#7af0c0', 100, 44, 92, 4), front: rising(9, 141, '#7af0c0', '#3fe0a0'), pxBehind: pxRise(12, 141, ['#7af0c0', '#3fe0a0']), pxFront: pxRise(5, 43, ['#c8ffdc']),
  },
  'back.bonewings': {
    art: m(fx('flap', boneWing(0), 3.2)), art2: m(boneWing(7)),
    behind: glow('bnw', '#3fe0a0', 100, 112, 108, 2.4, 0.5) + rising(8, 67, '#7af0c0', '#1f9a70', 200), front: twinkles('#c8ffdc', [22, 34, 10], [178, 34, 10]), pxBehind: pxRise(8, 67, ['#7af0c0', '#1f9a70']),
  },
  'wear.reaperrobe': {
    art: p('#0c1614', 'M72 138q28-10 56 0C138 180 148 212 156 240l-10-4-8 10-10-10-9 11-9-11-10 11-10-11-9 11-10-10-8 10-10-10-10 4C52 212 62 180 72 138Z') + p('#1a302b', 'M82 140q18-6 36 0L126 232l-8-6-9 10-9-10-9 10-9-10-8 6Z') + p('#0c1614', 'M76 138C56 148 38 174 30 206l10-4 5 10 8-9 9 7C68 190 80 176 84 160ZM124 138C142 146 160 162 176 196l-9-2-4 10-8-8-9 5C136 184 122 172 116 160Z') + c('#e8ecdc', 52, 194, 6.5) + c('@s', 147, 178, 7)
      + s('#e8ecdc', 3.6, 'M100 152v38M84 158q16 8 32 0M85 168q15 8 30 0M87 178q13 7 26 0') + s('#8a927f', 5, 'M72 196q28 10 56 0') + c('#3fe0a0', 100, 200, 5) + m(p('#1a302b', 'M88 132C72 130 60 138 58 152q14 2 22-4l20 2Z')) + fx('pulse', c('#3fe0a0', 100, 147, 5) + c('#e0ffe8', 100, 147, 2.4), 1.8),
    front: glow('rr', '#3fe0a0', 100, 160, 40, 2, 0.4) + rising(7, 97, '#7af0c0', '#3fe0a0', 246), pxFront: blink('#c8ffdc', [20, 29], [16, 44], [25, 46]),
  },
  'hat.skullcrown': {
    art: p('#0c1614', 'M44 104C36 50 62 24 100 24S164 50 156 104C150 84 146 72 136 64Q100 50 64 64C54 72 50 84 44 104Z') + p('#1a302b', 'M56 62Q100 40 144 62L140 68Q100 50 60 68Z') + m(p('#e8ecdc', 'M80 40L62 8 74 16 78 -6 90 34Z') + p('#b8bfa8', 'M80 40L62 8 72 20Z')) + p('#e8ecdc', 'M88 32L100 -18 112 32Z') + at(100, 46, skull(0.95)),
    pxArt: p('#0c1614', 'M44 104C36 50 62 24 100 24S164 50 156 104C150 84 146 72 136 64Q100 50 64 64C54 72 50 84 44 104Z') + m(p('#e8ecdc', 'M72 36L56 -2 84 18Z')) + p('#e8ecdc', 'M75 20Q75 -4 100 -4T125 20V42H115V56H85V42H75Z') + r('#12241f', 85, 16, 10, 15) + r('#12241f', 105, 16, 10, 15) + r('#3fe0a0', 85, 21, 5, 5) + r('#3fe0a0', 110, 21, 5, 5) + r('#12241f', 95, 46, 5, 10) + r('#12241f', 105, 46, 5, 10),
    front: ([[84, 0], [100, -8], [116, 0]] as const).map(([x, y], i) => at(x + (i - 1) * 12, y + (i === 1 ? -6 : 6), fx('flick', soulFire(i === 1 ? 24 : 17, i === 1 ? 9 : 7), 0.8 + i * 0.15))).join('') + glow('skl', '#3fe0a0', 100, 40, 30, 1.8, 0.4), pxFront: blink('#7af0c0', [14, 1], [26, 1], [20, -3]),
  },
  'hand.bonestaff': {
    art: s('#12241f', 9, 'M147 246V64') + s('#e8ecdc', 5, 'M147 244V66') + [92, 124, 156, 206, 232].map((y) => e('#e8ecdc', 147, y, 6, 4)).join('') + s('#12241f', 7, 'M130 62Q147 78 164 62') + s('#e8ecdc', 4, 'M130 62Q147 78 164 62M130 62l-4-14M164 62l4-14') + at(147, 24, soulFire(40, 15)) + at(147, 46, skull(1.1)) + s('#8a927f', 2, 'M160 66v18') + at(160, 92, skull(0.4)) + GRIP,
    front: at(147, 22, fx('flick', soulFire(44, 17), 0.8)) + glow('bs', '#3fe0a0', 147, 30, 42, 1.6, 0.5), pxFront: blink('#c8ffdc', [29, -1], [32, 3], [26, 4]),
  },
}

// ——— 霓虹骇客 ———
const P = '#ff3fa8', C = '#3ff0ff'
const holo = (up: number) => ([[-22, 96], [-42, 116], [-64, 118], [-88, 100], [-112, 74]] as const).map(([d, h], i) => at(86, 150, p(`${i % 2 ? P : C}" fill-opacity=".5`, `M-3 -18L-13 ${-h * 0.7} 0 ${-h} 9 ${-h * 0.62} 4 -18Z`) + s(i % 2 ? '#ffc0e4' : '#d8fcff', 2.4, `M-3 -18L-13 ${-h * 0.7} 0 ${-h} 9 ${-h * 0.62} 4 -18Z`), d - up)).join('')
const holoPx = (up: number) => ([[-26, 96], [-52, 118], [-80, 112], [-108, 78]] as const).map(([d, h], i) => at(86, 150, p(i % 2 ? '#ff6abc' : '#5ae4f4', `M-3 -18L-17 ${-h * 0.7} 0 ${-h} 13 ${-h * 0.62} 4 -18Z`) + p(i % 2 ? '#ffc0e4' : '#d8fcff', `M0 -30L-5 ${-h * 0.7} 0 ${-h} 4 ${-h * 0.6}Z`), d - up)).join('')
const tower = (x: number, y: number, w: number, f: string, l: string, n: number) => r(f, x, y, w, 260 - y) + seeds(n, x * 7 + 11).map(([a, b]) => r(l, x + 4 + Math.floor(a * ((w - 8) / 7)) * 7, y + 8 + Math.floor(b * 14) * 10, 4, 5)).join('')
const NEON: Record<string, FxArt> = {
  'bg.neoncity': {
    art: sky('nc', '#0a0628', '#3a1068', '#e03a9a', '#3a1068') + c('#ff8a5a', 100, 66, 76) + c('#ffc06a', 100, 52, 60) + ring(6, (i) => r('#5a1878', 20, 70 + i * 13, 160, 2 + i * 1.5)) + tower(-4, 90, 34, '#1a1048', C, 16) + tower(166, 74, 38, '#1a1048', P, 18) + tower(30, 130, 30, '#0f0a34', P, 9) + tower(140, 122, 28, '#0f0a34', C, 10) + r(P, 8, 104, 10, 46, 2) + r('#1a1048', 11, 110, 4, 34) + r(C, 178, 92, 14, 14, 2) + r('#1a1048', 181, 95, 8, 8) + p('#0a0628', 'M0 212H200V260H0Z') + s(C, 1.6, 'M0 212H200M0 224H200M0 240H200M100 212V260M70 212L40 260M130 212L160 260M36 212L-20 260M164 212L220 260'),
    behind: [[30, 9, 0], [58, 13, 5]].map(([y, t, d]) => fx('drift', at(0, y, p('#0a0628', 'M-16 0l6-7H10l8 7-4 5h-26Z') + r(C, 12, -2, 5, 3) + r(P, -17, -2, 5, 3)), t, d)).join('') + glow('ng', '#ff8a5a', 100, 60, 104, 3, 0.4),
    front: seeds(9, 23).map(([x, a, b]) => at(x * 200, -40, fx('fall', s(b > 0.5 ? C : P, 1.6, 'M0 0v14'), 1.6 + a, b * 3))).join(''), pxBehind: pxBlink(8, 23, [C, P]), pxFront: pxFalling(8, 23, [C, P]),
  },
  'back.holowings': {
    art: m(fx('flap', holo(0), 2.4)), art2: m(holoPx(-7)),
    pxArt: m(holoPx(0)),
    behind: glow('hw', P, 100, 116, 108, 2, 0.4), front: twinkles('#fff', [18, 48, 10], [182, 48, 10], [8, 116, 8], [192, 116, 8]), pxBehind: pxRise(8, 81, [C, P]), pxFront: blink('#ffffff', [4, 10], [35, 10]),
  },
  'wear.neonjacket': {
    art: legs('#12101f', '#e8ecff') + m(s(C, 2.4, 'M95 206v26')) + p('#e8ecff', 'M84 136h32v66H84Z') + p('#12101f', 'M100 150l-9 16h7l-4 14 15-18h-8l5-12Z') + m(p('#1d1838', 'M92 132L70 138 62 204 90 208 88 160Z') + s(P, 3, 'M90 134L87 160 89 206') + s(C, 2.6, 'M66 178L88 182M65 190L88 194')) + arms('#1d1838', P) + s(C, 3, 'M70 156Q61 164 58 170M130 153Q138 158 141 163') + m(p('#2f2860', 'M90 130L76 134 78 148 94 142Z')) + r(P, 70, 204, 60, 5, 2),
    front: fx('pulse', m(s('#ffc0e4', 1.4, 'M90 134L87 160 89 206') + s('#d8fcff', 1.2, 'M66 178L88 182M65 190L88 194')), 1.2) + glow('nj', C, 100, 168, 48, 1.8, 0.3) + twinkles('#fff', [70, 180], [132, 192]), pxFront: blink('#ffffff', [14, 36], [26, 38]),
  },
  'hat.neonvisor': {
    art: p('#1d1838', 'M46 78Q48 72 56 72H144Q152 72 154 78L150 98Q148 102 142 102H118L108 94H92L82 102H58Q52 102 50 98Z') + p(P, 'M52 79H148L145 96H120L110 89H90L80 96H55Z') + p('#ff9ad4', 'M56 81H104L98 87H89L80 93H58Z') + m(r('#1d1838', 38, 70, 12, 34, 5) + r(C, 41, 76, 5, 22, 2)) + s('#1d1838', 8, 'M46 72C46 36 72 26 100 26S154 36 154 72') + s(C, 2.6, 'M48 70C48 38 74 29 100 29S152 38 152 70') + m(p('#1d1838', 'M58 44L42 14 72 32Z') + p(P, 'M58 40L48 22 66 33Z')),
    front: glow('nv', P, 100, 86, 56, 1.6, 0.35) + twinkles('#fff', [66, 84, 8], [44, 86, 8], [156, 86, 8], [100, 28, 8]), pxFront: blink('#ffffff', [12, 16], [27, 17]),
  },
  'hand.lightblade': {
    art: s('#0a8aa8', 15, 'M147 158V4') + s(C, 10, 'M147 158V4') + s('#f0ffff', 4.4, 'M147 158V6') + r('#2f2860', 140, 160, 14, 48, 3) + r(P, 140, 168, 14, 4) + r('#c8ccd8', 136, 156, 22, 7, 2) + r(P, 140, 194, 14, 4) + r('#c8ccd8', 142, 206, 10, 6, 2) + GRIP,
    front: at(147, 80, rg('lb', [[0, C, 0.6], [1, C, 0]]) + fx('glow', `<ellipse rx="24" ry="96" fill="url(#$lb)"/>`, 0.9)) + twinkles('#fff', [147, 2, 12], [147, 70, 8]) + rising(5, 33, C, '#ffffff', 150), pxFront: blink('#ffffff', [29, 0], [29, 14]),
  },
}

// ——— 云海剑仙 ———
const sword = (h: number) => p('#dff6ff', `M-4 0V${-h}L0 ${-h - 10} 4 ${-h}V0Z`) + p('#9fd4e8', `M0 0V${-h - 10}L4 ${-h}V0Z`) + r(GOLD, -9, 0, 18, 4, 1.5) + r('#2f7a7a', -2.5, 4, 5, 13, 1)
const swords = (off: number) => ring(9, (_, d) => at(0, 0, at(0, -58, sword(38)), d + off))
const peak = (x: number, y: number, w: number, f: string, l: string) => p(f, `M${x - w} 240L${x - w * 0.35} ${y + 22} ${x} ${y} ${x + w * 0.3} ${y + 30} ${x + w} 240Z`) + p(l, `M${x - w * 0.35} ${y + 22}L${x} ${y} ${x + w * 0.12} ${y + 14} ${x - w * 0.02} ${y + 40} ${x - w * 0.18} ${y + 30} ${x - w * 0.5} ${y + 60}Z`)
const crane = (up: number) => p('#fff', `M-20 2Q-4 -8 12 0L26 -4 14 4Q0 10 -20 2Z`) + p('#fff', `M-4 0Q-10 ${-18 * up} -22 ${-22 * up}Q0 ${-22 * up} 6 0Z`) + p(INK, `M-22 ${-22 * up}Q-12 ${-22 * up} -8 ${-17 * up}L-12 ${-12 * up}Z`) + c('#e2405a', 25, -4, 2.4)
const SWORDSMAN: Record<string, FxArt> = {
  'bg.cloudpeaks': {
    art: sky('cp', '#7ac8d8', '#c8ecec', '#fff4e0', '#b8e4e8') + c('#ff9a7a', 150, 20, 22) + peak(34, 40, 48, '#4f9a9a', '#8fd0c4') + peak(172, 74, 44, '#4f9a9a', '#8fd0c4') + peak(100, 96, 60, '#7ab8b8', '#b4e0d8') + s('#2f6a5a', 3, 'M20 66q8-10 20-6M18 74q10-8 22-2') + p('#a5402c', 'M14 128h28l5 7H9Z') + r('#fff4e0', 15, 135, 26, 16) + p('#a5402c', 'M18 118h20l4 6H14Z') + puff('#ffffff', 30, 176, 1.5) + puff('#ffffff', 164, 184, 1.5) + puff('#f0fbfb', 100, 204, 2) + puff('#ffffff', 24, 236, 1.7) + puff('#ffffff', 176, 240, 1.7) + puff('#ffffff', 96, 250, 2),
    behind: [[14, 17, 0, 0.9], [44, 21, 6, 0.7], [70, 25, 14, 0.6]].map(([y, t, d, k]) => fx('fly', at(0, y, fx('wing', crane(1), 0.9, d), 0, k), t, d)).join('') + [[150, 40, 0], [200, 30, 11]].map(([y, t, d]) => fx('drift', puff('#ffffff', 0, y, 1.1), t, d)).join(''),
    front: falling(6, 77, (b) => petal(b > 0.5 ? '#ffc0cc' : '#ffffff', 0.8)), pxBehind: pxBlink(5, 77, ['#ffffff']), pxFront: pxFalling(6, 77, ['#ffc0cc', '#ffffff']),
  },
  'back.swordarray': {
    art: at(100, 100, fx('spin', swords(0), 24)), art2: at(100, 100, swords(20)),
    behind: glow('sa', '#8ff0f0', 100, 100, 118, 2.4, 0.6) + at(100, 100, '<circle r="54" fill="none" stroke="#c8ffff" stroke-width="2" stroke-dasharray="10 6"/>'), front: twinkles('#fff', [100, -8, 11], [22, 56], [178, 56], [30, 160]), pxFront: blink('#ffffff', [20, 0], [4, 14], [35, 14]),
  },
  'wear.immortalrobe': {
    art: m(p(INK, 'M80 246q0-8 9-8h9v8Z')) + p('#f4fbfa', 'M72 138q28-10 56 0C134 180 144 214 152 240q-52 12-104 0C56 214 66 180 72 138Z') + p('#8fd4cc', 'M48 240q52 12 104 0l-5-18q-14 12-26 4-12 12-24 2-12 10-24-2-10 6-20-4Z') + p('#d4f0ec', 'M100 160L110 246q-10 1-20 0Z') + p('#f4fbfa', 'M76 138C56 148 36 172 26 208q20 16 42 2C70 188 80 176 84 160ZM124 138C142 146 162 164 178 200q-18 14-38 4C134 184 122 172 116 160Z') + p('#8fd4cc', 'M26 208q20 16 42 2l1-9q-20 11-39-3ZM178 200q-18 14-38 4l-3-9q18 9 37-3Z') + c('@s', 50, 200, 7) + c('@s', 147, 178, 7)
      + p('#3f9a94', 'M82 134L104 178l6-8-18-38ZM118 134L98 172l-6-8 16-32Z') + p('#2f7a7a', 'M70 178q30 9 60 0l2 13q-32 10-64 0Z') + s(GOLD, 2, 'M70 184q30 9 60 0') + p('#8fd4cc', 'M96 190l-6 40 8-3 5 6 3-43Z') + c('#c8ffe0', 100, 186, 5) + s('#5fb4ac', 2.2, 'M58 206q8-8 14 0t14 0M118 214q8-8 14 0'),
    front: twinkles('#fff', [100, 186, 10], [56, 220], [146, 222], [30, 200, 8]) + falling(3, 19, () => petal('#ffc0cc', 0.7)), pxFront: blink('#ffffff', [20, 37], [11, 44], [29, 45]),
  },
  'hat.jadecrown': {
    art: p('#c8a060', 'M50 34L150 22l2 5L51 40Z') + c('#8fe8c8', 152, 24, 6) + p('#2a8a74', 'M78 52L72 14Q86 22 88 6 100 -14 112 6 114 22 128 14L122 52Q100 62 78 52Z') + p('#a8f0d4', 'M84 48L80 24Q92 26 94 10 100 0 106 10 108 26 120 24L116 48Q100 55 84 48Z') + p('#e8fff4', 'M88 46L86 30Q95 30 98 12L99 50Q93 49 88 46Z') + p(GOLD, 'M76 48q24 11 48 0l1 9q-25 11-50 0Z') + c('#e2405a', 100, 56, 4.4) + m(s('#8fd4cc', 5, 'M78 56C62 66 52 90 46 122') + s('#e8fff4', 1.8, 'M78 56C62 66 52 90 46 122')),
    front: glow('jc', '#a8f0d4', 100, 26, 40, 2.4, 0.5) + twinkles('#fff', [100, 4, 11], [152, 24, 9], [82, 34, 7]), pxFront: blink('#ffffff', [20, 1], [30, 5]),
  },
  'hand.immortalsword': {
    art: p('#e8fbff', 'M141 160L143 8 147 -14 151 8 153 160Z') + p('#8fd0e0', 'M147 160V-14L151 8 153 160Z') + s('#5fb4c8', 1.6, 'M147 150V20') + p(GOLD, 'M128 158Q147 172 166 158L162 170Q147 178 132 170Z') + c('#8fe8c8', 147, 165, 4) + r('#2f7a7a', 142.5, 170, 9, 34, 2) + s(GOLD, 1.8, 'M143 182l8 4M143 190l8 4') + c(GOLD, 147, 208, 5) + s('#e2405a', 3, 'M147 212Q160 222 152 246M147 212Q142 226 146 244') + GRIP,
    front: glow('is2', '#8ff0f0', 147, 70, 56, 2, 0.35) + twinkles('#fff', [147, -10, 13], [147, 60, 8], [147, 120, 8]) + at(147, 80, fx('bob', s('#c8ffff" stroke-opacity=".7', 3, 'M-22 40Q-36 0 -14 -50M22 40Q36 0 14 -50'), 1.8)), pxFront: blink('#ffffff', [29, -1], [32, 12], [27, 20]),
  },
}

// ——— 雷霆战神 ———
const drum = c('#2a2350', 0, 0, 17) + c(GOLD, 0, 0, 15) + c('#fff4d8', 0, 0, 11) + p('#5a5ae0', 'M0 -7a7 7 0 0 1 0 14 3.500 3.500 0 0 1 0-7 3.500 3.500 0 0 0 0-7Z') + c('#5a5ae0', 0, 0, 1)
const DRUMS = [-112, -80, -48, -16, 16, 48, 80, 112]
const THUNDER: Record<string, FxArt> = {
  'bg.thundertemple': {
    art: sky('tt', '#15123c', '#3f3a8c', '#a89ae8', '#3a3580') + p('#231f52', 'M-10 34Q10 6 44 20 70 -10 108 8 150 -16 176 12 214 14 212 44 160 56 100 46T-10 34Z') + p('#2f2a68', 'M-10 10Q24 -16 60 0 100 -26 140 -6 176 -22 212 -2V-26H-10Z') + m(r('#8a84c8', 8, 84, 24, 140) + r('#c4c0ee', 11, 84, 6, 140) + r('#c4c0ee', 23, 84, 3, 140) + r('#5f5aa4', 4, 76, 32, 10, 2) + r('#5f5aa4', 4, 216, 32, 10, 2)) + p('#5f5aa4', 'M-4 78L100 34 204 78Z') + p('#8a84c8', 'M24 74L100 43 176 74Z') + at(100, 62, zig(GOLD, 0.62)) + p('#3a3578', 'M0 224H200V260H0Z') + p('#5f5aa4', 'M34 224H166L180 236H20Z') + p('#4a4590', 'M20 236H180L196 260H4Z'),
    behind: ([[46, 0, 0], [156, 10, 1.7], [100, -10, 3.1]] as const).map(([x, y, d]) => at(x, y + 40, fx('bolt', p('#ffe98a', 'M8 -20L-12 34H2L-8 90 22 22H6L18 -20Z') + p('#ffffff', 'M7 -14L-7 30H5L-2 70 16 25H3L13 -14Z'), 4.8, d))).join('') + glow('tpg', '#b0a0ff', 100, 90, 100, 3, 0.4),
    front: rising(6, 87, '#ffe98a', '#c8c0ff'), pxBehind: pxBlink(8, 87, ['#ffe98a', '#ffffff']), pxFront: pxRise(5, 87, ['#ffe98a']),
  },
  'back.thunderdrums': {
    art: at(100, 98, `<path d="M${-82 * Math.sin(2)} ${-82 * Math.cos(2)}A82 82 0 1 1 ${82 * Math.sin(2)} ${-82 * Math.cos(2)}" fill="none" stroke="#5a5ae0" stroke-width="6"/>` + DRUMS.map((d, i) => at(0, 0, at(0, -82, fx('pulse', at(0, 0, drum, -d), 0.9, i * 0.23)), d)).join('')),
    behind: glow('td', '#8a8aff', 100, 98, 116, 1.8, 0.6), front: ([[24, 60, 0], [176, 60, 1.3], [60, 6, 2.2], [142, 8, 3]] as const).map(([x, y, d]) => at(x, y, fx('bolt', zig('#fff6b0', 0.9), 3.6, d))).join(''), pxFront: blink('#fff6b0', [4, 12], [35, 12], [12, 1], [28, 1]),
  },
  'wear.thunderarmor': {
    art: m(s('#3a3578', 15, 'M88 206V232') + p(GOLD, 'M77 244q0-12 11-12h9v12Z')) + p('#c8303c', 'M68 144C56 180 50 212 42 240q16-8 28 0l10-60h40l10 60q12-8 28 0C150 212 144 180 132 144Z') + p('#3a3578', 'M72 138q28-10 56 0l5 58q-33 12-66 0Z') + p('#8a84e0', 'M80 140q20-7 40 0l-3 34q-17 9-34 0Z') + p('#c4c0ff', 'M84 143q8-3 14-3v33q-6 0-12-3Z') + ring(5, (i) => at(76 + i * 12, 198, p(i % 2 ? '#5f5ac0' : GOLD, 'M-7 -2h14l-2 20-5 4-5-4Z'))) + arms('#3a3578', GOLD) + m(p(GOLD, 'M84 134C66 122 46 128 40 146q10 6 20 0 10 4 22-4Z') + p(PALE, 'M80 136C68 128 54 132 48 142q8 2 14-2 8 2 16-2Z')) + p(GOLD, 'M67 190q33 11 66 0v8q-33 11-66 0Z') + fx('pulse', at(100, 158, zig('#ffe98a', 0.72)), 1),
    front: glow('ta', '#ffe98a', 100, 158, 34, 1, 0.45) + ([[60, 190, 0.6], [142, 170, 2]] as const).map(([x, y, d]) => at(x, y, fx('bolt', zig('#fff6b0', 0.7), 3, d))).join('') + twinkles('#fff', [54, 140], [146, 140]), pxFront: blink('#fff6b0', [20, 31], [11, 28], [28, 28]),
  },
  'hat.thunderhelm': {
    art: m(at(56, 56, plume('#ffffff', '#8a84e0', 58, 10), -30) + at(54, 60, plume('#e4e2ff', '#8a84e0', 50, 9), -50) + at(54, 66, plume('#ffffff', '#8a84e0', 38, 8), -70)) + p('#8a84e0', 'M50 70C48 34 72 20 100 20s52 14 50 50Q100 50 50 70Z') + p('#c4c0ff', 'M60 60C62 38 78 27 96 25V50Q76 52 60 60Z') + p(GOLD, 'M48 66Q100 44 152 66l-2 10Q100 54 50 76Z') + p(GOLD, 'M94 16h12l3 40-9 8-9-8Z') + at(100, 36, zig('#fff6d8', 0.56)) + m(c(GOLD, 56, 62, 6) + c('#fff4d8', 56, 62, 3)),
    front: ([[74, 10, 0], [128, 8, 1.6]] as const).map(([x, y, d]) => at(x, y, fx('bolt', zig('#fff6b0', 0.8), 3.2, d))).join('') + twinkles('#fff', [100, 20, 10], [28, 22, 8], [172, 22, 8]), pxFront: blink('#fff6b0', [14, 2], [26, 2], [20, 5]),
  },
  'hand.thunderhammer': {
    art: s('#2a2350', 10, 'M147 222V70') + s('#8a5a3a', 6, 'M147 220V72') + s('#c89a5a', 2, 'M143 90l8 6M143 106l8 6M143 122l8 6M143 138l8 6M143 154l8 6M143 194l8 6') + r(GOLD, 140, 216, 14, 10, 3) + p('#2a2350', 'M112 14H182L190 24V66L182 76H112L104 66V24Z') + p('#8a84e0', 'M115 19H179L185 26V64L179 71H115L109 64V26Z') + p('#c4c0ff', 'M115 19H179L185 26V34H109V26Z') + m2at(147, r(GOLD, -30, 16, 9, 58)) + at(147, 45, zig('#ffe98a', 0.95)) + GRIP,
    front: glow('th', '#ffe98a', 147, 45, 44, 0.9, 0.5) + ([[112, 6, 0], [186, 10, 0.9], [176, 84, 1.8], [118, 86, 2.5]] as const).map(([x, y, d]) => at(x, y, fx('bolt', zig('#fffbe0', 0.75), 2.8, d))).join(''), pxFront: blink('#fff6b0', [22, 1], [37, 2], [36, 16]),
  },
}
export const MORE_SETS2: Record<string, FxArt> = { ...SERAPH, ...REAPER, ...NEON, ...SWORDSMAN, ...THUNDER }

const rim = (id: string, f: string, sec = 2.4) => rg(id, [[0.7, f, 0], [0.8, f, 0.75], [1, f, 0]]) + fx('glow', `<circle r="60" fill="url(#$${id})"/>`, sec)
export const MORE_FRAMES2 = {
  seraph: rim('rd', '#ffe9a8') + m2([-62, -84, -106].map((d, i) => at(0, 0, at(0, -40, plume('#ffffff', GOLD, 22 - i * 2, 6)), d)).join('')) + band(DARK, 8) + band('#ffe08a', 3.6) + at(0, -48, star('#fffbe0', 0, 0, 10) + c('#8fdcff', 0, 0, 3)),
  reaper: rim('re', '#3fe0a0', 1.8) + ring(6, (i, d) => (i ? at(0, 0, at(0, -47, fx('flick', soulFire(14, 6), 0.8, i * 0.2)), d) : '')) + band('#0c1614', 8) + band('#7ab89c', 2.8) + at(0, -46, skull(0.62)),
  neon: rim('rf', P, 1.4) + band('#1d1838', 9) + `<circle r="49" fill="none" stroke="${C}" stroke-width="2.6"/><circle r="44.500" fill="none" stroke="${P}" stroke-width="2.6"/>` + fx('spin', ring(4, (i, d) => at(0, 0, r(i % 2 ? P : C, -9, -54, 18, 5, 2), d)), 14),
  immortal: rim('rh', '#8ff0f0') + fx('spin', ring(12, (_, d) => at(0, 0, at(0, -45, at(0, 0, sword(9), 0, 0.72)), d)), 30) + band('#2f7a7a', 7) + band('#c8ffe0', 2.8),
  thunder: rim('ri', '#b0a0ff', 1.2) + band('#2a2350', 9) + band('#8a84e0', 3.6) + ring(6, (i, d) => at(0, 0, at(0, -47, i % 2 ? fx('bolt', zig('#ffe98a', 0.6), 2.8, i * 0.5) : at(0, 0, drum, 0, 0.5)), d + 30)),
}
