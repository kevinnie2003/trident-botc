// 史诗、传说里早先画得太简单的，重画成配得上稀有度的样子（用户 2026-12-31：稀有度越高越要有气派，一眼看得出是什么）。写法同 lookFxArt.ts。
// 新加史诗、传说时照这个标准：剪影要大，和夜景的深色分得开，有层次和金边，缩成像素还认得出（细节多的另写 pxArt）
import { arms, at, blink, c, e, fx, type FxArt, g, GRIP, legs, lg, m, m2, p, px, pxBlink, pxRise, r, rg, ring, s, seeds, shard, star, twinkles } from './lookFxArt'

const GOLD = '#f0c558', PALE = '#ffe9a8', DARK = '#a87820', RED = '#c8303a', INK = '#1a1724'
const glow = (id: string, f: string, x: number, y: number, R: number, sec = 2.4) => at(x, y, rg(id, [[0, f, 0.65], [1, f, 0]]) + fx('glow', `<circle r="${R}" fill="url(#$${id})"/>`, sec))
const embers = (n: number, seed: number, a: string, b: string, y = 250) => seeds(n, seed).map(([x, k, q]) => at(6 + x * 188, y, fx('rise', c(q > 0.5 ? a : b, 0, 0, 1.4 + q * 2), 3 + k * 3, q * 6))).join('')
/** 一根羽毛：外面一圈边，里面的颜色 */
const quill = (edge: string, f: string, h: number, w: number) => p(edge, `M0 0C${-w} ${-h * 0.3} ${-w} ${-h * 0.85} 0 ${-h}C${w} ${-h * 0.85} ${w} ${-h * 0.3} 0 0Z`) + p(f, `M0 0C${-w * 0.72} ${-h * 0.3} ${-w * 0.66} ${-h * 0.76} 0 ${-h * 0.88}C${w * 0.66} ${-h * 0.76} ${w * 0.72} ${-h * 0.3} 0 0Z`)
/** 大翅膀的左半边：两层羽毛 */
const plumage = (edge: string, a: string, b: string, inner: string, up: number) => ([[-122, 62], [-108, 86], [-93, 106], [-78, 118], [-63, 126], [-49, 126], [-36, 112]] as const).map(([d, h], i) => at(83, 154, quill(edge, i % 2 ? a : b, h, 12), d - up)).join('') + ([[-108, 46], [-88, 62], [-68, 70], [-50, 68]] as const).map(([d, h]) => at(83, 154, quill(edge, inner, h, 12), d - up)).join('')
const wings = (edge: string, a: string, b: string, inner: string): Pick<FxArt, 'art' | 'art2'> => ({ art: m(fx('flap', plumage(edge, a, b, inner, 0), 2.6)), art2: m(plumage(edge, a, b, inner, -7)) })

// ——— 宠物 ———
const owlWing = ([[-78, 38], [-98, 44], [-118, 44], [-138, 38]] as const).map(([d, h], i) => at(-10, -8, quill(GOLD, i % 2 ? '#6a55b0' : '#4c3a8c', h, 8), d)).join('')
const owlBody = p(GOLD, 'M-38 20Q0 58 38 20 30 46 0 46T-38 20Z') + e('#4c3a8c', 0, 8, 20, 27) + e('#f4e2b4', 0, 13, 13, 19) + s('#b08a44', 2.4, 'M-7 6l3 4 4-4 4 4 3-4M-7 16l3 4 4-4 4 4 3-4M-4 26l4 4 4-4') + e('#5a469c', 0, -20, 23, 18) + m2(p('#4c3a8c', 'M-21-24L-26-48-5-35Z') + p(GOLD, 'M-20-31L-24-43-13-36Z') + c('#f4e2b4', -9, -18, 10.5) + c(GOLD, -9, -18, 7.6) + c(INK, -9, -18, 4.6) + c('#ffffff', -10.5, -20, 1.7) + p(GOLD, 'M-11 30h7v7h-7Z')) + p('#f0932c', 'M-4-13h8l-4 8Z') + p(PALE, 'M0-38l4 6-4 6-4-6Z')
/** 像素版的翅膀：三大片，不描边 */
const owlPx = (k: number) => at(42, 206, `<g transform="scale(${k} 1)">` + m2(p('#6a55b0', 'M-10-10L-30-34-42-30-40-6-34 14-12 12Z') + p('#4c3a8c', 'M-12-2L-34-12-38 4-32 14-12 12Z') + p(GOLD, 'M-30-36L-44-32-42-24-28-28Z')) + '</g>' + owlBody)
const drakeWing = p('#1f5a40', 'M-6-2C-14-18-28-32-44-38-42-26-44-20-46-12-38-13-34-8-33-1-26-4-20 0-15 8Z') + p('#58c08a', 'M-9-2C-16-14-26-24-38-31-37-22-38-17-39-14-32-13-29-9-28-5-22-6-17-2-13 5Z') + s(GOLD, 2.4, 'M-6-1Q-20-28-44-38')
const drake = s('#2f8a5e', 11, 'M12 30Q36 38 34 14') + p(GOLD, 'M34 4l9 13-18 1Z') + p('#2f8a5e', 'M-18 38Q-26 6 0 2 26 6 18 38Z') + p('#f6e2a4', 'M-10 38Q-14 14 0 10 14 14 10 38Z') + s('#d0a850', 1.8, 'M-10 20h20M-11 28h22') + m2(p(GOLD, 'M-10-26L-20-46-2-32Z') + e('#2f8a5e', -13, 37, 7, 5)) + e('#3fa572', 0, -14, 21, 17) + e('#7ed0a0', 0, -5, 13, 8) + m2(c('#fff8dc', -9, -17, 6) + c('#d8452c', -8.5, -17, 4) + c(INK, -8.5, -17, 2.2) + c('#fff', -10, -19, 1.4) + c('#1f5a40', -4, -6, 1.5)) + p(GOLD, 'M-4-34L0-42 4-34Z')
const wisp = p('#7fb0ff', 'M-24-4C-24-34 24-34 24-4 24 14 30 22 24 38 18 30 14 32 10 44 4 32-2 34-8 46-10 34-16 32-26 36-20 24-24 14-24-4Z') + p('#eaf4ff', 'M-20-4C-20-28 20-28 20-4 20 12 24 20 20 28 14 24 10 26 8 34 2 26-4 26-8 34-10 26-14 26-20 28-17 18-20 10-20-4Z') + e(INK, -8, -4, 3.8, 5.4) + e(INK, 7, -4, 3.8, 5.4) + c('#fff', -9, -6, 1.5) + c('#fff', 6, -6, 1.5) + e('#ff9ab8', -14, 4, 4, 2.4) + e('#ff9ab8', 13, 4, 4, 2.4) + e('#5a78c0', 0, 6, 3, 4)
  + at(-6, -24, p('#3a2468', 'M-13 0L-11-22H11L13 0Z') + r(GOLD, -12.5, -8, 25, 5) + e('#3a2468', 0, 1, 21, 4.6), -14) + s(GOLD, 2.4, 'M22 8Q34 4 34 14') + p(GOLD, 'M27 14h14l2 4H25Z') + r('#ffb03a', 27, 18, 14, 14, 2) + p('#fff4c0', 'M34 19q6 7 0 12-6-5 0-12Z') + r(GOLD, 26, 32, 16, 4, 1)
const jadeTurtle = p('#6fc48a', 'M24-6Q46-22 48-4 46 12 24 10Z') + c(INK, 38, -6, 2.6) + c('#fff', 37, -7, 1) + s('#2f7a4c', 1.8, 'M40 3q4 0 6-3') + m2(p('#6fc48a', 'M-28 16h14v14h-12q-6-6-2-14Z')) + p('#6fc48a', 'M-28 14l-12 8 14 2Z') + at(-13, -10, shard(24, 7), -24) + at(12, -10, shard(22, 7), 22) + at(0, -14, shard(34, 9)) + p(DARK, 'M-34 20Q-34-20 0-20T34 20Z') + p('#1f7a5c', 'M-29 15Q-28-15 0-15T29 15Z') + p('#3fb58a', 'M0-12l11 7-3 13H-8l-3-13Z') + s(GOLD, 2.6, 'M0-12l11 7-3 13H-8l-3-13ZM11-5l13-1M-11-5l-13-1M8 8l6 7M-8 8l-6 7') + r(GOLD, -35, 15, 70, 7, 3.5) + c(RED, 0, 18.500, 3)
const redFox = p('#c85f1c', 'M12 34C48 38 52-4 24-28 34-4 22 12 8 18Z') + p('#f08a3a', 'M12 31C40 32 44 0 27-22 34 0 24 14 10 20Z') + p('#fff6e6', 'M24-28C40-18 44-6 41 2 34-2 31-10 24-28Z') + p('#f08a3a', 'M-22 34Q-26 4-6 2 14 4 10 34Z') + p('#fff6e6', 'M-15 34Q-16 12-6 8 4 12 3 34Z') + r('#4a2a1c', -19, 27, 9, 8, 3) + r('#4a2a1c', -2, 27, 9, 8, 3) + p(RED, 'M-22 4Q-6 14 10 4L8 11Q-6 19-20 11Z') + c(GOLD, -6, 14, 4.4) + c(DARK, -6, 15, 1.4) + p('#f08a3a', 'M-28-34L-26-10Q-20 8-6 8T14-10L16-34-1-25H-11Z') + p('#4a2a1c', 'M-26-30L-25-18-16-25ZM14-30L13-18 4-25Z') + p('#fff6e6', 'M-25-9Q-14-8-6 2 2-8 13-9 10 8-6 8T-25-9Z') + c(INK, -15, -11, 3) + c(INK, 3, -11, 3) + c('#fff', -16, -12.500, 1.1) + c('#fff', 2, -12.500, 1.1) + c(INK, -6, 1, 2.6)
const kingSlime = p('#5a35b8', 'M-32 32Q-40 24-30 8-24-20 0-20T30 8Q40 24 32 32Z') + p('#9a6cf0', 'M-28 28Q-34 22-25 8-20-15 0-15T25 8Q34 22 28 28Z') + p('#c9a8ff', 'M-22 8Q-18-12-2-13-14-4-16 10-17 15-22 8Z') + star(PALE, 15, 18, 5) + c('#e2d2ff', -18, 20, 3) + c('#e2d2ff', 20, 5, 2.4) + e(INK, -9, 5, 4, 6) + e(INK, 9, 5, 4, 6) + c('#fff', -10.500, 2, 1.8) + c('#fff', 7.500, 2, 1.8) + s(INK, 2.6, 'M-5 15q5 5 10 0') + p(GOLD, 'M-17-15L-21-36-9-27 0-42 9-27 21-36 17-15Q0-9-17-15Z') + p(DARK, 'M-17-19Q0-13 17-19V-14Q0-8-17-14Z') + c(RED, 0, -25, 3.6) + c('#8fdcff', -21, -36, 2.6) + c('#8fdcff', 21, -36, 2.6) + c('#ff8ac0', 0, -42, 3)
const doveWing = p('#b9c8e4', 'M-7-2C-10-24-26-36-42-36-38-28-40-22-38-16-32-14-32-10-29-5-22-4-20 0-15 6Z') + p('#ffffff', 'M-7-2C-11-20-24-31-36-32-33-25-34-20-31-16-26-14-26-9-23-6-17-6-15-2-12 4Z')
const doveBody = p('#dfe8f6', 'M-8 12L-13 28H13L8 12Z') + e('#ffffff', 0, 2, 12, 17) + c('#ffffff', 0, -17, 11.5) + m2(c(INK, -4.5, -18, 2.2) + e('#ffc0cc', -7.5, -13, 2.4, 1.5)) + p('#f0932c', 'M-3-15h6l-3 6Z') + s(RED, 3, 'M-7-7Q0-3 7-7') + p(RED, 'M0-4l-8-4v8ZM0-4l8-4v8Z')
const magicHat = p('#251a44', 'M-20 0L-15 30Q0 35 15 30L20 0Z') + p(RED, 'M-19 5L-18 12Q0 18 18 12L19 5Q0 11-19 5Z') + e('#4a3a7c', 0, 0, 29, 7) + e(INK, 0, 0, 19, 4.4) + s(GOLD, 2, 'M-29 0Q-28 7 0 7T29 0')

// ——— 背饰 ———
/** 从脚下往上窜的火：中间高两边低，每条火舌各跳各的 */
const tongue = (h: number, w: number) => p('#d8321e', `M${-w} 0C${-w * 1.3} ${-h * 0.34} ${-w * 0.2} ${-h * 0.5} ${-w * 0.5} ${-h * 0.72}C${-w * 0.3} ${-h * 0.8} 0 ${-h * 0.86} ${w * 0.12} ${-h}C${w * 0.7} ${-h * 0.76} ${w * 0.3} ${-h * 0.62} ${w * 0.8} ${-h * 0.46}C${w * 1.3} ${-h * 0.28} ${w * 1.1} ${-h * 0.1} ${w} 0Z`)
const core = (f: string, k: number, q: number) => (h: number, w: number) => tongue(h * k, w * q).replace('#d8321e', f)
const HEAT = [tongue, core('#ff7a1e', 0.84, 0.76), core('#ffc23a', 0.62, 0.52)]
const blaze = (k: number[]) => HEAT.map((draw, n) => k.map((h, i) => at(100 + (i - 5) * 15.5, 242, fx('flick', at(0, 0, draw(h, 17)), 0.9 + ((i + n) % 3) * 0.17, i * 0.21), (i - 5) * 4)).join('')).join('')
const FIRE1 = [96, 152, 134, 196, 216, 262, 226, 206, 142, 160, 92], FIRE2 = [112, 134, 152, 180, 236, 246, 244, 186, 160, 142, 108]
const ray = (h: number, w: number) => p('#fff0b8', `M0-52L${-w}-60 0${-h}Z`) + p('#f0b43c', `M0-52L${w}-60 0${-h}Z`)
const sunDisc = ring(16, (i, d) => at(0, 0, i % 2 ? ray(92, 8) : ray(122, 11), d)) + c(DARK, 0, 0, 66) + c('#ffd25a', 0, 0, 63) + c('#fff4cf', 0, 0, 54) + ring(16, (i, d) => at(0, 0, c(i % 2 ? '#fff8e0' : RED, 0, -58.500, 2.8), d))
const batHalf = (up: number) => p('#24123a', `M86 152C74 ${118 - up} 46 ${72 - up} 2 ${34 - up}C10 ${56 - up} 8 ${72 - up} -2 ${90 - up}C14 ${88 - up} 22 ${98 - up} 18 ${120 - up * 0.7}C32 ${114 - up * 0.7} 42 ${124 - up * 0.6} 40 ${146 - up * 0.5}C54 ${138 - up * 0.4} 66 ${148 - up * 0.3} 84 174Z`)
  + p(g('bwm', '#7a4ab0'), `M82 150C68 ${120 - up} 46 ${82 - up} 14 ${50 - up}C18 ${66 - up} 16 ${76 - up} 10 ${86 - up}C22 ${88 - up} 28 ${98 - up} 26 ${112 - up * 0.7}C38 ${110 - up * 0.7} 48 ${120 - up * 0.6} 47 ${136 - up * 0.5}C58 ${132 - up * 0.4} 70 ${142 - up * 0.3} 81 164Z`)
  + s('#d0a4ff', 3, `M85 150C66 ${112 - up} 42 ${70 - up} 4 ${36 - up}`) + s('#24123a', 2.6, `M82 152C58 ${124 - up} 34 ${104 - up} 10 ${88 - up}M82 155C64 ${140 - up * 0.6} 46 ${126 - up * 0.6} 27 ${113 - up * 0.6}`) + p('#ffe9a8', `M2 ${36 - up}l-3-14 11 9Z`)
const batwings = (up: number) => lg('bwm', [[0, '#a468e0'], [1, '#4a2474']]) + m(batHalf(up))
/** 像素版的黑羽翼：细描边会糊，羽尖一段亮的 */
const featherPx = (up: number) => m(([[-118, 74], [-96, 102], [-74, 116], [-52, 122]] as const).map(([d, h], i) => at(83, 154, p('#a49ae8', `M-6 0L-11 ${-h * 0.8} 0 ${-h} 11 ${-h * 0.8} 6 0Z`) + p(i % 2 ? '#4e4486' : '#3a3166', `M-7 0L-12 ${-h * 0.76} 12 ${-h * 0.76} 7 0Z`), d - up)).join('') + ([[-100, 54], [-70, 66]] as const).map(([d, h]) => at(83, 154, p('#7a70c4', `M-6 0L-9 ${-h}H9L6 0Z`), d - up)).join(''))
const backSword = p('#f0f6ff', 'M-7 60V-96H0V60Z') + p('#9fb4d0', 'M0 60V-96H7V60Z') + r('#3a2468', -9, -92, 18, 176, 3) + s(GOLD, 2.4, 'M-6-60L6-48M6-60L-6-48M-6-20L6-8M6-20L-6-8') + p(GOLD, 'M-10 74H10L0 96Z') + r(GOLD, -11, -96, 22, 7, 2) + p(GOLD, 'M-24-104Q0-94 24-104L20-94Q0-86-20-94Z') + r('#7a1f2b', -4.500, -130, 9, 28, 2) + s(GOLD, 1.8, 'M-4-124l8 5M-4-116l8 5M-4-108l8 5') + c(GOLD, 0, -136, 8) + c('#e8404a', 0, -136, 4.6) + c('#ffb8b0', -1.500, -138, 1.500) + c('#8fdcff', 0, -99, 3.6)
const crow = p('#1b1430', 'M-20 4Q-8-12 8-10L22-4 10 1Q4 13-10 11L-28 17Z') + p('#7a68c8', 'M-10-2C-14-26 4-36 16-38 13-24 9-10 2 1Z') + p('#4a3c86', 'M-7-3C-9-21 4-28 11-31 9-20 6-9 1-1Z') + s('#7a68c8', 2, 'M-18 6Q-8 9 4 5') + c('#ffd25a', 9, -6, 2.4) + p('#f0a04a', 'M15-7L24-4 14-1Z')
const crowRing = (off: number, still: boolean) => ring(6, (_, d) => at(0, 0, at(0, -80, still ? at(0, 0, crow, -(d + off)) : fx('back', at(0, 0, crow, -(d + off)), 22)), d + off))

// ——— 衣服 ———
const goldRobe = p('#8e1f2a', 'M70 140C44 164 30 206 28 244H172C170 206 156 164 130 140Z') + s(GOLD, 3.4, 'M70 142C46 166 32 206 30 243M130 142C154 166 168 206 170 243') + lg('gr1', [[0, '#f4cf66'], [0.6, '#d9a53a'], [1, '#b47c24']]) + p(g('gr1', '#d9a53a'), 'M72 138q28-10 56 0L146 242q-46 9-92 0Z') + p('#fff4d2', 'M88 134h24l8 109q-20 3-40 0Z') + m(s(DARK, 2, 'M88 138L80 241')) + p(GOLD, 'M100 196l8 12-8 12-8-12ZM100 224l6 8-6 8-6-8Z') + c(RED, 100, 208, 3.4) + p(RED, 'M100 150l7 10-7 10-7-10Z') + s(GOLD, 2, 'M100 146l10 14-10 14-10-14Z') + s('#fff0c0', 3.4, 'M56 232q44 9 88 0') + arms('#d9a53a', '#fff4d2') + p('#8e1f2a', 'M66 180q34 11 68 0l1 11q-35 11-70 0Z') + s(GOLD, 1.8, 'M66 181q34 11 68 0M65 191q35 11 70 0') + p(GOLD, 'M100 177l10 10-10 10-10-10Z') + c('#ff6a5a', 100, 187, 4.4)
  + m(p(DARK, 'M88 134C70 128 48 136 42 154 58 150 70 152 80 158Z') + p('#ffe08a', 'M88 133C70 128 52 134 46 148 60 145 72 147 82 152Z') + c(RED, 64, 143, 3.2) + p('#fff4d2', 'M82 126L98 142 86 154 72 134Z') + s(GOLD, 2.2, 'M82 126L98 142 86 154'))
const championCoat = p('#8e1f2a', 'M74 140C52 162 36 200 34 238Q56 232 66 240H134Q144 232 166 238C164 200 148 162 126 140Z') + p('#c8303a', 'M70 150C54 172 44 204 42 232L62 234ZM130 150C146 172 156 204 158 232L138 234Z') + legs('#fbf6ea', '#3a2418') + m(s(GOLD, 2.6, 'M83 210V230') + r(GOLD, 78, 230, 19, 4, 1)) + p('#fbf6ea', 'M74 138q26-10 52 0l8 74q-34 11-68 0Z') + p('#dcd2bc', 'M66 212q34 11 68 0l-1-8q-33 10-66 0Z') + arms('#fbf6ea', GOLD) + s(GOLD, 2.4, 'M100 140V211') + m(s(GOLD, 2.6, 'M98 150H84M98 162H82M98 174H81') + c(GOLD, 82, 150, 2.6) + c(GOLD, 80, 162, 2.6) + c(GOLD, 79, 174, 2.6)) + p('#2f5ac0', 'M78 134L128 196 120 206 68 142Z') + s(GOLD, 2, 'M78 134L128 196M68 142L120 206') + p(GOLD, 'M67 190q33 10 66 0v8q-33 10-66 0Z')
  + c(DARK, 122, 202, 13) + c(GOLD, 122, 202, 11) + star('#fff8e0', 122, 202, 8.5) + m(p(DARK, 'M86 134Q64 126 50 146L54 154 84 150Z') + p('#ffd86a', 'M86 133Q66 127 54 144L84 146Z') + [54, 60, 66, 72].map((x) => s(GOLD, 3, `M${x} 150V160`)).join('') + p('#fff4d2', 'M84 128L98 138 88 148 76 136Z') + s(GOLD, 2, 'M84 128L98 138 88 148'))

// ——— 帽子 ———
const saintHalo = ring(24, (i, d) => { const a = (d * Math.PI) / 180, R = i % 2 ? 1.28 : 1.5; return p(i % 2 ? '#ffd98a' : '#fff3b8', `M${(38 * Math.cos(a - 0.09)).toFixed(1)} ${(11 * Math.sin(a - 0.09)).toFixed(1)}L${(42 * R * Math.cos(a)).toFixed(1)} ${(15 * R * Math.sin(a)).toFixed(1)} ${(38 * Math.cos(a + 0.09)).toFixed(1)} ${(11 * Math.sin(a + 0.09)).toFixed(1)}Z`) }) + `<ellipse rx="41" ry="12" fill="none" stroke="${DARK}" stroke-width="9"/><ellipse rx="41" ry="12" fill="none" stroke="#ffd98a" stroke-width="6.5"/><ellipse rx="41" ry="11.5" fill="none" stroke="#fffbe0" stroke-width="2"/>`
const antlerHalf = s('#5a3c22', 10, 'M78 48Q54 30 58-4M62 24Q44 18 34-4M68 36Q46 36 34 24M59 8Q70-4 70-16') + s('#8a6440', 6.500, 'M78 48Q54 30 58-4M62 24Q44 18 34-4M68 36Q46 36 34 24M59 8Q70-4 70-16') + [[58, -5], [34, -5], [33, 23], [70, -17]].map(([x, y]) => c(GOLD, x, y, 4)).join('') + s(GOLD, 4, 'M71 38l-7 9') + ([[46, 40, '#8fdcff'], [40, 8, '#ff8ac0'], [66, 4, '#ffe08a']] as const).map(([x, y, f]) => s(GOLD, 1.4, `M${x} ${y - 6}v6`) + p(f, `M${x} ${y}l4 6-4 7-4-7Z`)).join('')
const kitty = m(p('@H', 'M54 72L46 12 94 44Z') + p('#f0a0a8', 'M60 60L54 26 82 45Z') + p('#ffd2d8', 'M62 54L59 36 74 46Z') + s(GOLD, 3, 'M49 34l8-3') + c(GOLD, 47, 40, 4.4)) + s(RED, 5, 'M66 54Q100 38 134 54') + m(p(RED, 'M70 52C58 44 50 50 52 62 58 66 66 62 72 56Z')) + m(c('#ff8a90', 60, 55, 3)) + c(GOLD, 100, 47, 8) + s(DARK, 2, 'M93 47h14M100 48v5') + c('#fff8e0', 97, 43, 2)

// ——— 手里 ———
const goldMic = at(150, 178, p('#2a1c4c', 'M-7-22H7L5 34Q0 38-5 34Z') + s(GOLD, 2, 'M-5-8H5M-5 24H5') + r(GOLD, -10, -30, 20, 9, 3) + c(DARK, 0, -44, 18) + c(GOLD, 0, -44, 16) + s('#fff4cf', 2, 'M-14-50H14M-16-44H16M-14-37H14M-8-58Q-12-44-8-31M0-60V-28M8-58Q12-44 8-31') + c('#fff8e0', -6, -51, 3.4), 14) + GRIP
const sandglass = at(150, 170, p('#bfe4ff', 'M-15-28H15Q15-8 4 0 15 8 15 28H-15Q-15 8-4 0-15-8-15-28Z') + p('#ffd25a', 'M-12-16H12Q10-6 0 0-10-6-12-16ZM0 6Q12 14 12 26H-12Q-12 14 0 6Z') + s('#ffd25a', 2.4, 'M0-2V12') + s('#ffffff', 2.4, 'M-11-24Q-11-12-6-7') + m2(s(DARK, 5, 'M-20-30V30') + s(GOLD, 2.6, 'M-20-30V30') + c(GOLD, -20, 0, 4)) + r(DARK, -26, -39, 52, 11, 4) + r(GOLD, -26, -39, 52, 7, 3) + r(DARK, -26, 28, 52, 11, 4) + r(GOLD, -26, 28, 52, 7, 3) + p(RED, 'M0-46l6 8-6 6-6-6Z')) + GRIP
const crystalBall = p(DARK, 'M126 206H174L166 192H134Z') + r(GOLD, 122, 204, 56, 7, 3) + lg('cb', [[0, '#b8a0ff'], [0.55, '#6d5ae0'], [1, '#2f2a8c']]) + c('#2a2470', 150, 166, 28) + c(g('cb', '#6d5ae0'), 150, 166, 25) + p('#d8a8ff', 'M130 170Q142 152 156 160 164 166 170 158 172 176 156 178 140 174 130 170Z') + star('#fff4cf', 152, 168, 7) + c('#ffffff', 140, 152, 5) + c('#ffffff', 149, 147, 2.2) + p(GOLD, 'M124 196Q122 180 128 172L133 180 136 196ZM176 196Q178 180 172 172L167 180 164 196ZM145 196l5-9 5 9Z') + c('@s', 128, 192, 6)

// ——— 背景 ———
const zap = (d: string, w: number) => s('#8fb0ff', w + 5, d) + s('#ffffff', w, d)
const RAIN = seeds(26, 77).map(([x, y, k]) => { const a = x * 210, b = -10 + y * 220, h = 9 + k * 9; return s('#7f98d8', 1.6, `M${a.toFixed(1)} ${b.toFixed(1)}l${(-h * 0.35).toFixed(1)} ${h.toFixed(1)}`) }).join('')

export const UPGRADE_ART: Record<string, FxArt> = {
  'pet.owl': {
    art: at(42, 206, fx('beat', m2(owlWing), 1.4) + owlBody), pxArt: owlPx(1), art2: owlPx(0.72),
    behind: glow('a4', '#c8a8ff', 42, 200, 58), front: twinkles('#fff4cf', [8, 168], [76, 166, 8], [18, 244, 8], [42, 160, 9]), pxFront: blink('#fff4cf', [2, 36], [16, 35]),
  },
  'pet.dragon': {
    art: at(42, 204, fx('beat', m2(drakeWing), 1.1) + drake), art2: at(42, 204, `<g transform="scale(.7 1.08)">${m2(drakeWing)}</g>` + drake),
    front: at(42, 206, seeds(6, 41).map(([x, a, b]) => at(-10 + x * 20, 0, fx('rise', c(b > 0.5 ? '#ffd27a' : '#ff7a3a', 0, 0, 1.4 + b * 1.4), 2.6 + a * 2, b * 5))).join('')) + twinkles('#ffe9a8', [10, 176, 8], [78, 206, 8]), pxFront: blink('#ffd27a', [3, 36], [15, 37]),
  },
  'pet.ghost': {
    art: at(32, 130, fx('bob', wisp, 1.8)), art2: at(32, 127, wisp),
    behind: glow('pgh', '#8fc0ff', 32, 130, 56), front: glow('pgl', '#ffc060', 66, 154, 24, 1.3) + twinkles('#e8f4ff', [8, 98, 8], [56, 92, 7], [14, 178, 7]), pxFront: blink('#e8f4ff', [2, 22], [13, 20]),
  },
  'pet.turtle': {
    art: at(40, 212, jadeTurtle), front: twinkles('#e8fbff', [40, 170, 10], [22, 184, 7], [60, 186, 7], [40, 210, 7]), behind: glow('ptu', '#7af0c8', 40, 200, 52), pxFront: blink('#e8fbff', [8, 34], [4, 38], [12, 37]),
  },
  'pet.fox': { art: at(38, 208, redFox), front: twinkles('#ffe9a8', [32, 222, 7], [74, 180, 8], [10, 176, 7]), pxFront: blink('#ffe9a8', [15, 37], [2, 38]) },
  'pet.slime': {
    art: at(42, 210, fx('squash', kingSlime, 1)), art2: at(42, 213, `<g transform="scale(1.07 .92)">${kingSlime}</g>`),
    front: seeds(5, 23).map(([x, a, b]) => at(20 + x * 44, 228, fx('mote', c('#e2d2ff', 0, 0, 1.6 + b * 1.6), 2 + a, b * 3))).join('') + twinkles('#fff4cf', [42, 168, 8], [22, 176, 7]), pxFront: blink('#fff4cf', [8, 33], [13, 36]),
  },
  'pet.dove': {
    art: at(40, 211, magicHat) + at(40, 166, fx('beat', m2(doveWing), 0.5) + doveBody), art2: at(40, 211, magicHat) + at(40, 164, `<g transform="scale(.75 1.1)">${m2(doveWing)}</g>` + doveBody),
    front: seeds(12, 27).map(([x, a, b]) => at(6 + x * 70, 140, fx('drop', r(['#ff8ac0', '#8fdcff', '#ffe08a'][Math.floor(b * 3)], -2, -3, 4, 6, 1), 2 + a * 1.4, b * 4))).join('') + twinkles('#fff4cf', [12, 196, 8], [70, 200, 8]), pxFront: blink('#ffe08a', [2, 38], [14, 39]),
  },
  'back.flames': {
    art: blaze(FIRE1), art2: blaze(FIRE2),
    behind: glow('a2', '#ff7a3a', 100, 120, 120, 1.4) + embers(20, 87, '#ffd27a', '#ff6a3a', 200), pxBehind: pxRise(18, 87, ['#ffd27a', '#ff6a3a']),
  },
  'back.aura': {
    art: at(100, 96, fx('spin', sunDisc, 40)), art2: at(100, 96, sunDisc, 11.25),
    behind: glow('a5', '#ffd86a', 100, 96, 130, 2.6), front: twinkles('#fffbe0', [28, 40, 12], [172, 50, 12], [40, 150], [160, 160]), pxFront: blink('#fffbe0', [5, 12], [34, 14], [8, 34]),
  },
  'back.batwings': { art: lg('bwm', [[0, '#a468e0'], [1, '#4a2474']]) + m(fx('flap', batHalf(0), 2.4)), art2: batwings(9), behind: glow('bwg', '#8a4ad0', 100, 112, 100), pxBehind: pxBlink(6, 83, ['#d0a4ff']) },
  'back.feathers': { art: wings('#8f86d8', '#2a2348', '#3a3166', '#4e4486').art, pxArt: featherPx(0), art2: featherPx(-8), front: seeds(5, 64).map(([x, a, b]) => at(x * 200, -30, fx('fall', at(0, 0, quill('#8f86d8', '#3a3166', 20, 5)), 7 + a * 4, b * 10))).join(''), pxFront: blink('#c8c0ff', [4, 18], [35, 20]) },
  'back.angel': { ...wings('#b8ccec', '#ffffff', '#f2f7ff', '#ffffff'), behind: glow('ang', '#dcebff', 100, 112, 108, 2.8), front: twinkles('#ffffff', [20, 70], [180, 74], [34, 170, 7], [166, 172, 7]), pxFront: blink('#ffffff', [4, 12], [35, 13]) },
  'back.swords': { art: at(100, 146, backSword, 41) + at(100, 146, backSword, -41), front: twinkles('#fff4cf', [11, 44, 9], [189, 44, 9], [34, 70, 7], [166, 70, 7]), pxFront: blink('#fff4cf', [2, 13], [37, 14]) },
  'back.ravens': {
    art: at(100, 96, fx('spin', crowRing(0, false), 22)), art2: at(100, 96, crowRing(12, true)), pxArt: at(100, 96, crowRing(0, true)),
    behind: glow('rv', '#8a6ad0', 100, 92, 116, 3), front: seeds(7, 87).map(([x, a, b]) => at(x * 210 - 5, -40, fx('fall', p('#7a68c8', 'M0 -8Q5 0 0 8 -5 0 0 -8Z'), 6 + a * 5, b * 11))).join(''), pxFront: seeds(6, 87).map(([x, a, b]) => fx('pdrop', px('#7a68c8', Math.floor(x * 40), 52, 1, 2), 6 + a * 4, b * 9)).join(''),
  },
  'wear.gold': { art: goldRobe, front: glow('a1', '#ffd86a', 100, 194, 66) + twinkles('#fffbe0', [64, 143, 9], [136, 143, 9], [100, 187, 11], [84, 228, 8], [122, 214, 8]), pxFront: blink('#fffbe0', [12, 33], [27, 33], [20, 42]) },
  'wear.champion': { art: championCoat, front: twinkles('#fffbe0', [122, 202, 13], [62, 140, 8], [138, 140, 8], [88, 222, 7]), pxFront: blink('#fffbe0', [24, 45], [12, 33], [27, 33]) },
  'hat.halo': { art: at(100, 12, fx('bob', saintHalo, 2.2)), art2: at(100, 10, saintHalo), front: glow('hh', '#fff3b8', 100, 8, 34, 2) + twinkles('#fffbe0', [56, 6, 9], [146, 14, 9], [100, -6, 8]), pxFront: blink('#fffbe0', [10, 5], [30, 8]) },
  'hat.antlers': { art: m(antlerHalf), front: twinkles('#fff4cf', [58, -5, 8], [142, -5, 8], [34, 22, 7], [166, 22, 7]), pxFront: blink('#fff4cf', [6, 4], [33, 4]) },
  'hat.catears': { art: kitty, front: twinkles('#fff4cf', [100, 47, 9], [46, 40, 7], [154, 40, 7]), pxFront: blink('#fff4cf', [20, 14]) },
  'hand.mic': { art: goldMic, front: glow('mc', '#ffe08a', 160, 136, 34) + ([[182, 120, 0], [138, 108, 1.1]] as const).map(([x, y, d]) => at(x, y, fx('float', s('#ff8ac0', 2.6, 'M0 0V-14L9-17V-3') + e('#ff8ac0', -3, 0, 4, 3) + e('#ff8ac0', 6, -3, 4, 3), 4, d))).join(''), pxFront: blink('#fff4cf', [35, 29], [29, 31]) },
  'hand.hourglass': { art: sandglass, front: glow('hg', '#ffe08a', 150, 172, 44) + at(150, 172, [0, 0.5, 1].map((d) => fx('mote', c('#ffd25a', 0, 22, 1.8), 1.5, d)).join('')) + twinkles('#fff4cf', [130, 134, 8], [172, 206, 8]), pxFront: blink('#fff4cf', [25, 31], [34, 46]) },
  'hand.orb': { art: crystalBall, front: glow('ob', '#b48cff', 150, 166, 50, 2) + twinkles('#ffffff', [132, 142, 8], [172, 150, 8], [152, 168, 10]), pxFront: blink('#ffffff', [26, 32], [34, 36]) },
  'bg.hell': {
    art: lg('hl', [[0, '#1c0508'], [0.6, '#7a1a10'], [1, '#f0641e']]) + r(g('hl', '#5a120c'), 0, -26, 200, 286) + c('#5c140e', 100, 20, 78) + c('#8a2010', 100, 26, 54) + HEAT.map((draw) => [-58, -34, -12, 12, 34, 58].map((d, i) => at(100, 46, draw([58, 74, 88, 80, 76, 54][i], 11), d)).join('')).join('') + p('#3a100e', 'M22 224L78 34Q100 44 122 34L178 224Z') + p('#ff7a1e', 'M80 36Q100 46 120 36L114 58 122 92 110 86 104 124 96 80 84 104 86 60Z') + p('#ffd24a', 'M86 40Q100 47 114 40L108 58 112 76 103 72 99 96 94 62Z') + p('#ff7a1e', 'M44 150L38 176 48 190 40 224H56L54 186 46 172ZM156 146L164 176 152 192 162 224H146L144 188 154 172Z')
      + p('#140405', 'M0 40L16 120 26 96 36 226H0ZM200 30L186 116 174 88 164 226H200Z') + s('#ff5a1e', 2.4, 'M8 84L14 130 8 160M192 78L186 126 192 158') + s('#5a4a4c', 3.4, 'M14-26Q26 10 60-26M186-26Q174 10 140-26') + p('#e8481a', 'M0 214q20-18 40-2 20-20 40-2 20-16 40 2 20-20 40 0 20-16 40 2V260H0Z') + p('#ffb02c', 'M0 230q20-14 40 0 20-14 40 0 20-14 40 0 20-14 40 0 20-14 40 0V260H0Z') + p('#ffe88a', 'M0 246q25-10 50 0 25-10 50 0 25-10 50 0 25-10 50 0V260H0Z'),
    behind: glow('hlg', '#ffb04a', 100, 22, 84, 1.5) + seeds(12, 35).map(([x, a, b]) => at(84 + x * 32, 34, fx('rise', c(b > 0.5 ? '#ffd24a' : '#ff6a2a', 0, 0, 2 + b * 2), 2 + a * 1.6, b * 4))).join('') + embers(18, 19, '#ffd27a', '#ff6a3a'), front: embers(7, 57, '#ffd27a', '#ff7a3a'), pxBehind: pxRise(16, 19, ['#ffd27a', '#ff6a3a']), pxFront: pxRise(5, 57, ['#ffd27a']),
  },
  'bg.storm': {
    art: lg('stm', [[0, '#141a3c'], [0.6, '#33407c'], [1, '#6a78b8']]) + r(g('stm', '#28336a'), 0, -26, 200, 286) + zap('M40 30L24 74 42 72 22 128 38 124 26 176', 3.4) + zap('M164 26L178 66 162 64 180 112 166 112 176 150', 2.8) + p('#0d1230', 'M-10-26H210V18Q192 38 172 24 154 46 130 28 108 44 86 26 62 48 40 28 16 42-10 20Z') + p('#3c4a8c', 'M-10-26H210V0Q186 18 164 4 140 22 116 6 92 22 66 4 40 22 16 4 0 14-10 6Z') + p('#0a0e24', 'M0 216L30 186 58 208 92 182 128 210 162 184 200 212V260H0Z') + p('#1c2450', 'M0 236Q50 224 100 236T200 234V260H0Z') + RAIN,
    behind: fx('bolt', r('#c8d8ff" fill-opacity=".45', 0, -26, 200, 286), 4.2) + fx('bolt', zap('M104 20L88 62 106 60 84 118', 4), 5.4, 2), front: seeds(16, 91).map(([x, a, b]) => at(x * 220, -40, fx('rain', s('#b8ccff', 1.8, 'M0 0l-6 18'), 1 + a * 0.6, b * 2))).join(''), pxFront: seeds(12, 91).map(([x, a, b]) => fx('pfall', px('#b8ccff', Math.floor(x * 40), -4 + Math.floor(b * 30), 1, 3), 1 + a, b * 3)).join(''),
  },
}
