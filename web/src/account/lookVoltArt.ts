// 传说套装“苍雷行者”，照着玩家 Rakan 给的图画的（用户 2026-12-31）。写法和工具同 lookFxArt.ts；头发、脸不会动，在 lookArt.ts 的清单里引用
import { at, band, blink, bolt, c, e, fx, type FxArt, g, GRIP, lg, m, p, pxBlink, pxRise, r, rg, ring, s, seeds, twinkles } from './lookFxArt'

const INK = '#12141d', COAT = '#1c2030', COAT2 = '#2c3247', BLUE = '#2a62ff', SKY = '#6fb4ff', PALE = '#dcebff', STEEL = '#e3e9f5', YEL = '#ffdf3a'
const HAIR = '#f1f3fa', HAIR2 = '#c5cde2'
const glow = (id: string, f: string, x: number, y: number, R: number, sec = 2.4, q = 0.6) => at(x, y, rg(id, [[0, f, q], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))
/** 一道闪电：外面蓝，中间亮 */
const arc = (d: string, w = 6) => s(BLUE, w, d) + s(SKY, w * 0.6, d) + s('#ffffff', w * 0.26, d)
const yellow = (k: number) => bolt('#f0a81c', k * 1.16) + bolt(YEL, k) + bolt('#fff8c4', k * 0.5)

/** 银白的碎发，发梢是蓝的，别一枚闪电发夹 */
export const VOLT_HAIR: [string, string] = [
  p(BLUE, 'M56 70C42 88 44 106 32 122q10 1 17-5-1 11-9 19 14 0 21-12 1 8-2 14 11-2 15-14h52q4 12 15 14-3-6-2-14 7 12 21 12-8-8-9-19 7 6 17 5-12-16-10-34-6-18-12-22Z') + p(HAIR2, 'M58 66C48 84 50 98 44 110q9 0 14-7 2 8 0 14 9-3 12-12h60q3 9 12 12-2-6 0-14 5 7 14 7-6-12-4-26-4-16-10-20Z'),
  p(HAIR, 'M56 108C47 98 43 84 46 72L31 75Q41 66 45 57L33 50Q47 48 55 40L49 26Q62 32 72 29L73 12Q83 19 92 24 98 12 112 7 108 17 110 22 121 16 135 18 129 25 130 31 143 29 155 37 147 42 148 48L167 54Q156 60 154 68L165 79Q156 80 153 83C154 92 150 100 145 108 146 96 143 88 139 79L132 90Q127 82 123 71L115 88Q109 79 106 67L99 94Q91 83 87 69L78 88Q73 82 72 75 63 84 58 94 56 108Z')
  + p(HAIR2, 'M72 77Q72 62 79 46 78 62 80 82ZM87 71Q87 56 94 38 92 56 93 78ZM106 69Q104 52 108 34 111 54 112 76ZM123 73Q121 56 118 40 127 54 129 78ZM139 81Q138 68 133 54 143 62 145 84ZM48 64Q56 54 66 48 56 60 54 78ZM74 28Q82 30 90 30 82 34 74 36Z') + s('#ffffff', 2.4, 'M84 42Q76 54 74 66M101 36Q97 50 98 64')
  + p(BLUE, 'M56 108C49 100 45 91 45 81Q53 89 64 87 58 96 56 108ZM145 108C151 100 154 91 153 82Q147 88 140 85 145 95 145 108ZM31 75Q39 69 43 62L46 72ZM33 50Q43 49 50 45L46 57ZM49 26Q57 30 65 30L56 39ZM167 54L150 49Q149 58 154 67 158 59 167 54ZM165 79L154 69 153 83Q157 80 165 79ZM155 37Q144 31 134 31 142 37 148 46 149 41 155 37Z') + p('#8fb4ff', 'M78 88Q75 85 73.500 81L81 79ZM99 94Q94 88 92 81L101.500 84ZM115 88Q111 83 109.500 78L118 80ZM132 90Q129 86 127 81L135 85Z')
  + at(136, 54, bolt('#0c1c5c', 0.98) + bolt(BLUE, 0.82) + bolt('#9fd0ff', 0.4), 14),
]
/** 眼皮耷拉着，张嘴打哈欠 */
export const VOLT_FACE = m(p('#ffffff', 'M74 98H92Q91 107.500 83 107.500T74 98Z')) + [83, 117].map((x) => p('#1d2c66', `M${x - 5} 98h10q0 8.500-5 8.500t-5-8.500Z`) + c('#ffffff', x + 1.8, 100.6, 1.5)).join('') + m(s('#1c1a26', 3.8, 'M72 98.500Q82 95 93 98') + s('#8f7a78', 1.6, 'M76 92.500q7-2 14 0'))
  + e('#6e2029', 100, 117, 7, 8.4) + e('#ee7f86', 100, 121.4, 4.6, 3.6)

const pants = m(s(INK, 18, 'M87 202V230') + s(COAT2, 2, 'M80 210v14') + s(STEEL, 3.4, 'M80 226l14-6') + s(BLUE, 1.8, 'M80 230l14-6') + p(INK, 'M73 243q0-13 13-13h12v13Z') + s(BLUE, 2, 'M80 236l8-2M79 240l10-2') + r('#eef2fb', 72, 242, 27, 5, 2.4) + r(BLUE, 78, 243, 9, 2.6, 1))
const cup = (x: number) => e(INK, x, 143, 9.5, 11.5) + `<ellipse cx="${x}" cy="143" rx="6.200" ry="8" fill="none" stroke="${BLUE}" stroke-width="2.400"/>` + e(SKY, x, 143, 2.4, 3.6)

/** 机械翅膀：一片一片的黑刃，里面嵌着蓝光 */
const blade = (d: string, core: string, edge: string) => p('#070a16', d) + p(g('vw', BLUE), core) + s('#c9dcff', 2.6, edge)
const wing = (u: number) => blade(`M84 164L46 160 4 ${144 - u} 18 170 48 180 84 176Z`, `M54 165L15 ${152 - u} 23 167 50 175Z`, `M46 160L4 ${144 - u}`)
  + blade(`M84 162L40 142 2 ${88 - u} 6 ${126 - u} 34 158 84 172Z`, `M44 152L8 ${104 - u} 11 ${124 - u} 37 154Z`, `M40 142L2 ${88 - u}`)
  + blade(`M86 162L48 108 2 ${10 - u} 3 ${66 - u} 32 128 80 168Z`, `M42 122L7 ${36 - u} 8 ${66 - u} 35 125Z`, `M48 108L2 ${10 - u}`)
  + p(COAT2, 'M56 132L70 138 84 156 78 172 60 160Z') + s(SKY, 2.4, 'M61 139L76 159') + c(INK, 77, 162, 8.5) + c(SKY, 77, 162, 4)
const arcs = ['M118 156L136 126 132 114 158 84 154 70 180 40 178 26 196 2', 'M120 158L146 138 146 128 172 112 174 100 197 84', 'M122 162L152 156 158 146 178 150 196 136']
const arcs2 = ['M118 156L140 130 138 116 162 92 162 76 178 50 184 30 190 6', 'M120 158L148 144 150 130 174 120 180 106 194 94', 'M122 162L150 160 162 152 176 158 194 146']

/** 像素版的闪电要粗，细的缩完就断了 */
const pxArc = (d: string) => s(BLUE, 12, d) + s(PALE, 6, d)

/** 八卦，按先天八卦从顶上顺时针排，每个从里往外三爻 */
const GUA = ['111', '011', '010', '001', '000', '100', '101', '110']
const gua = (bits: string, f: string, k = 1) => [...bits].map((b, i) => { const y = (8 - i * 8) * k - 3 * k; return b === '1' ? r(f, -15 * k, y, 30 * k, 5 * k) : r(f, -15 * k, y, 12.5 * k, 5 * k) + r(f, 2.5 * k, y, 12.5 * k, 5 * k) }).join('')
/** 顶上那个让给太极 */
const guas = (R: number, k: number, f: (i: number) => string, wrap: (x: string, i: number) => string = (x) => x, skip = 0) => ring(8, (i, d) => (i && i !== skip ? at(0, 0, at(0, -R, wrap(gua(GUA[i], f(i), k), i)), d) : ''))
const taiji = (R: number) => c('#e8f1ff', 0, 0, R) + p('#0b1130', `M0 ${-R}A${R} ${R} 0 0 1 0 ${R}A${R / 2} ${R / 2} 0 0 1 0 0A${R / 2} ${R / 2} 0 0 0 0 ${-R}Z`) + c('#0b1130', 0, -R / 2, R * 0.15) + c('#e8f1ff', 0, R / 2, R * 0.15) + `<circle r="${R}" fill="none" stroke="${SKY}" stroke-width="2"/>`
const hoop = (R: number, f: string, w: number) => `<circle r="${R}" fill="none" stroke="${f}" stroke-width="${w}"/>`

const FUR = '#a6a5b3', FUR2 = '#858393', FUR3 = '#c3c2cd'
const curls = (f: string, k: number, ...at2: [number, number][]) => at2.map(([x, y]) => c(f, x, y, k)).join('')
const tail = (u: number) => s(FUR2, 9, `M24 238C${6 - u} 242 ${3 - u} ${226 - u} ${11 - u} ${219 - u}`) + s(FUR, 5.5, `M24 237C${7 - u} 241 ${4 - u} ${226 - u} ${11 - u} ${219 - u}`)
const cat = curls(FUR2, 9, [32, 224], [66, 224], [29, 236], [69, 236]) + e(FUR, 49, 230, 22, 17) + curls(FUR, 7, [34, 222], [64, 222], [31, 233], [67, 233]) + curls(FUR3, 3.6, [40, 232], [58, 234], [36, 226], [62, 226])
  + e(FUR3, 40, 244, 8, 5) + e(FUR3, 58, 244, 8, 5) + s(FUR2, 1.6, 'M38 243v4M42 243v4M56 243v4M60 243v4')
  + p(FUR2, 'M31 198L23 166 48 184ZM67 198L75 166 50 184Z') + p('#b98d86', 'M33 192L28 174 43 186ZM65 192L70 174 55 186Z')
  + e(FUR, 49, 200, 24, 18) + curls(FUR, 6.5, [27, 200], [71, 200], [31, 210], [67, 210], [38, 185], [49, 182], [60, 185]) + curls(FUR3, 3.2, [42, 186], [50, 184], [57, 187], [30, 203], [68, 203])
  + p(BLUE, 'M29 211Q49 224 69 211L71 219Q49 232 27 219Z') + p('#1b45c4', 'M42 221L56 221 58 242 49 238 40 242Z') + at(49, 230, bolt(PALE, 0.42))
  + [39, 59].map((x) => p('#f4f1e6', `M${x - 6} 199h12q0 6-6 6t-6-6Z`) + p('#23222c', `M${x - 2.6} 199h5.200q0 5-2.600 5t-2.600-5Z`)).join('') + s('#3a3844', 3, 'M32 198.500L46 200M66 198.500L52 200') + p('#5d4a50', 'M46 206h6l-3 3.500Z') + s('#4a4854', 1.8, 'M42 213q4-3.500 7-3.500t7 3.500')

const key = (f: string, L: number) => r(f, -7, 0, 14, 15, 5) + c('#4a5470', 0, 5, 2.6) + r('#cfd6e6', -2.6, 14, 5.2, L, 1) + r('#cfd6e6', 1, 14 + L - 11, 6.5, 3.6) + r('#cfd6e6', 1, 14 + L - 5, 5, 3.6)
const keys = at(0, 0, `<circle cy="11" r="10" fill="none" stroke="#dfe6f4" stroke-width="3.400"/>` + at(6, 20, key(INK, 24), -26) + at(1, 21, key(COAT2, 26), -4) + s('#dfe6f4', 2.4, 'M-7 19l-6 7') + at(-14, 42, bolt('#1b45c4', 1.16) + bolt(YEL, 0.98) + bolt('#fff8c4', 0.46), 10))

const pxKeys = s('#dfe6f4', 6, 'M0 2V20') + bolt(YEL, 1.5).replace('<path', '<path transform="translate(-14 42)"') + r('#5b6690', 8, 18, 16, 16) + r('#eef2fb', 13, 34, 6, 32) + r('#eef2fb', 18, 48, 7, 6) + r('#eef2fb', 18, 60, 7, 6)

const VOLT: Record<string, FxArt> = {
  'bg.stormgua': {
    art: lg('vg', [[0, '#050818'], [0.6, '#0c1a4a'], [1, '#17368c']]) + r(g('vg', '#0a1338'), 0, -26, 200, 286) + p('#0a1130', 'M0 206Q100 190 200 206V260H0Z') + e('#1c48b8', 100, 246, 84, 9) + e('#3f7cff', 100, 246, 52, 4.5)
      + at(100, 108, c('#0a1238', 0, 0, 100) + hoop(100, BLUE, 6) + hoop(100, SKY, 2.4) + hoop(66, '#1f3f9c', 3) + guas(83, 0.94, (i) => (GUA[i] === '100' ? YEL : '#5b8dff')) + at(0, -86, taiji(20)))
      + arc('M22 -26L34 4 26 14 48 48 42 58 60 92', 5) + arc('M34 4L52 12 56 26', 3) + arc('M186 34L170 62 176 72 154 98 158 110 146 128', 5) + arc('M170 62L156 60 146 70', 3),
    pxArt: lg('vg', [[0, '#050818'], [1, '#17368c']]) + r(g('vg', '#0a1338'), 0, -26, 200, 286) + r('#0a1130', 0, 205, 200, 60) + r('#1c48b8', 25, 239, 150, 15) + at(100, 108, c('#101d56', 0, 0, 97) + hoop(97, BLUE, 8) + c('#0a1238', 0, 0, 62) + guas(80, 1.1, (i) => (GUA[i] === '100' ? YEL : '#6f9cff')) + at(0, -86, taiji(22))) + s(SKY, 6, 'M24 -26L34 6 24 18 46 48') + s(SKY, 6, 'M190 -26L176 4 186 18 166 44'),
    behind: at(100, 108, rg('vgr', [[0.6, SKY, 0], [0.86, SKY, 0.5], [1, SKY, 0]]) + fx('glow', '<circle r="118" fill="url(#$vgr)"/>', 2.8) + guas(83, 0.94, (i) => (GUA[i] === '100' ? '#fff6b0' : '#cfe2ff'), (x, i) => fx('twinkle', x, 4, i * 0.5)))
      + fx('bolt', arc('M60 -26L52 10 66 22 40 74 50 84 30 140', 6), 5.2, 1) + fx('bolt', arc('M150 -26L160 14 146 26 170 78 160 90 182 150', 6), 6.4, 4),
    front: seeds(8, 27).map(([x, k, q]) => at(8 + x * 184, 252, fx('rise', c(q > 0.7 ? YEL : SKY, 0, 0, 1.4 + q * 1.8), 3 + k * 3, q * 6))).join(''), pxBehind: pxBlink(7, 27, [SKY, '#ffffff']), pxFront: pxRise(8, 27, [SKY, PALE, YEL]),
  },
  'back.mechwing': {
    art: lg('vw', [[0, '#7cc0ff'], [0.5, BLUE], [1, '#1230a0']]) + arcs.map((d, i) => fx('flick', arc(d, 6 - i * 0.8), 1.4 + i * 0.3, i * 0.4)).join('') + fx('flap', wing(0), 2.8) + at(24, 192, fx('bob', yellow(1.05), 1.8), 14),
    pxArt: arcs.map(pxArc).join('') + wing(0) + at(24, 192, yellow(1.05), 14),
    art2: arcs2.map(pxArc).join('') + wing(8) + at(24, 190, yellow(1.05), 14),
    behind: glow('vb', '#3f7cff', 46, 104, 92, 2.6, 0.6) + glow('vb2', '#3f7cff', 156, 96, 84, 2.2, 0.55) + glow('vb3', YEL, 24, 190, 34, 1.8, 0.55),
    front: fx('bolt', arc('M8 20L20 52 14 64 34 96', 3.4), 2.6, 0.6) + fx('bolt', arc('M196 10L182 52 188 64 170 92', 3.4), 3.1, 1.7) + twinkles(PALE, [4, 12, 11], [192, 8, 10], [8, 98, 8]), pxFront: blink(PALE, [2, 9], [37, 4], [3, 23]),
  },
  'wear.voltcoat': {
    art: pants + p('#f7f8fc', 'M82 137h36l3 58H79Z') + s('#d3d9e8', 2, 'M92 160q8 6 16 0M88 186q12 5 24 0')
      + s(COAT2, 3.6, 'M68 194v20M132 194v17') + r(STEEL, 65, 206, 6, 5, 1) + r(STEEL, 129, 203, 6, 5, 1)
      + m(p(COAT, 'M75 139Q82 134 90 137L88 199Q74 203 62 197C62 176 66 156 75 139Z') + s(BLUE, 3, 'M90 140L88 198') + p(STEEL, 'M66.500 165L89 168 88.800 173.500 65.300 170.500Z') + s(BLUE, 2, 'M65 174L88.500 177') + p(BLUE, 'M62 193Q74 199 88 195L88 199Q74 203 62 197Z'))
      + s(COAT, 17, 'M76 147Q57 160 58 178') + p(STEEL, 'M50.500 158L65 165 63 170 49 163.500Z') + s(BLUE, 2.2, 'M49 167l13 6') + e('@s', 63, 187, 7, 5) + p(COAT2, 'M55 188L79 182 83 199Q70 206 58 201Z') + s(BLUE, 2.4, 'M55 188L79 182')
      + s(COAT, 17, 'M124 147Q142 156 145 165') + p(STEEL, 'M137.500 149L148.500 157.500 144 161.500 133.500 153.500Z') + s(BLUE, 5, 'M139 171l13-3') + GRIP
      + at(111, 158, bolt(SKY, 0.34)) + s(STEEL, 2.6, 'M88 180v9')
      + m(p(COAT2, 'M70 143L76 128 94 137 89 152Z') + s(BLUE, 2.2, 'M76 129L94 138')) + s(INK, 6, 'M78 146Q100 158 122 146') + s(BLUE, 1.8, 'M84 149Q100 156 116 149') + cup(75) + cup(125),
    front: glow('vc', SKY, 100, 172, 30, 2.4, 0.22) + twinkles('#ffffff', [75, 143, 7], [125, 143, 7]), pxFront: blink(PALE, [15, 34], [25, 34]),
  },
  'hand.voltkeys': {
    art: at(150, 180, fx('swing', keys, 0.9)) + GRIP, pxArt: at(150, 180, pxKeys) + GRIP, art2: at(150, 180, pxKeys, 10) + GRIP,
    behind: glow('vk', YEL, 150, 216, 44, 1.8, 0.45),
    front: fx('bolt', arc('M128 206L136 216 132 222 142 236', 2.6), 2.2, 0.4) + fx('bolt', arc('M176 196L170 210 176 216 168 232', 2.6), 2.7, 1.5) + twinkles('#fff8c4', [134, 224, 9], [168, 204, 8]), pxFront: blink('#fff8c4', [27, 49], [34, 45]),
  },
  'pet.curlycat': {
    art: at(24, 238, fx('sway', at(-24, -238, tail(0)), 1.8)) + cat, art2: tail(4) + cat,
    behind: glow('vp', '#3f7cff', 48, 212, 50, 2.8, 0.45), front: twinkles(PALE, [82, 180, 8], [12, 190, 7]), pxFront: blink(PALE, [16, 40], [2, 42]),
  },
}
export const VOLT_SET: Record<string, FxArt> = VOLT

export const VOLT_FRAME = {
  volt: rg('vr', [[0.7, SKY, 0], [0.8, SKY, 0.8], [1, SKY, 0]]) + fx('glow', '<circle r="60" fill="url(#$vr)"/>', 2) + band('#0a1130', 11) + hoop(51.5, BLUE, 2.4) + hoop(40.5, BLUE, 1.8) + guas(46, 0.42, () => '#8fb8ff', undefined, 5) + at(0, -46, taiji(8.5)) + at(-37, 33, fx('bob', yellow(0.85), 1.6), 16) + fx('bolt', arc('M34 -44L42 -32 38 -28 50 -14', 2.6), 2.4) + fx('bolt', arc('M44 20L38 32 43 36 30 48', 2.6), 3, 1.2),
}
