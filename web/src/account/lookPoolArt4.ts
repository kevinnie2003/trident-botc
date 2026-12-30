// 《果宝特攻》的六位主角，免费的宠物（用户 2026-12-30 要的）。样子照动画里的特征，画是自己画的：果皮兜帽露着脸，拳头飘在两边
import { at, c, e, fx, type FxArt, glint, m2, p, petal, ring, s, spark, twinkles, blink } from './lookFxArt'

const INK = '#1f1a24', SKIN = '#ffd2b4'
/** 站在 0,0 的胖水果，脚在 y=29。眼睛离中线 10，像素版才对得准格子 */
const body = (f: string, dark: string, light: string, tall = 0) =>
  m2(e(dark, -11, 27, 9, 4)) + p(f, `M0 ${-31 - tall}C19 ${-31 - tall} 31 -14 31 7 31 22 25 28 14 28H-14C-25 28 -31 22 -31 7 -31 -14 -19 ${-31 - tall} 0 ${-31 - tall}Z`)
  + p(dark, 'M31 7C31 22 25 28 14 28H-4C14 26 24 18 27 -6 30 -2 31 2 31 7Z') + e(light, -17, -21 - tall * 0.6, 6, 3.4)
const face = (rim: string) => e(rim, 0, -6, 23, 17.5) + e(SKIN, 0, -5, 20.500, 15) + m2(e('#ff8f86', -14, 1.5, 4.6, 3))
const eyes = (iris = INK, look = 1.4) => at(-10, -7.5, c('#ffffff', 0, 0, 6.6) + c(iris, look, 0.4, 3.9) + c('#ffffff', look - 1.2, -1.2, 1.4)) + at(10, -7.5, c('#ffffff', 0, 0, 6.6) + c(iris, look, 0.4, 3.9) + c('#ffffff', look - 1.2, -1.2, 1.4))
const smile = s(INK, 2, 'M-4 3.500q4 4 8 0')
const laugh = p('#8e2430', 'M-6 1.500H6Q6 10 0 10T-6 1.500Z') + e('#ff7a86', 0, 7.6, 3, 1.8)
const fist = (f: string, dark: string, x: number, y: number, d: number) => at(x, y, fx('bob', c(f, 0, 0, 8.5) + s(dark, 2, 'M-3 3q5 1 5-4') + e('#ffffff', -3, -4, 2.2, 1.4), 1.4, d))
const fists = (f: string, dark: string) => fist(f, dark, -36, 9, 0) + fist(f, dark, 36, 6, 0.7)
/** 神剑，剑柄在 0,0 */
const sword = (blade: string, edge: string, gem: string) => p(edge, 'M-4 -6V-42L0 -50 4 -42V-6Z') + p(blade, 'M0 -6V-50L4 -42V-6Z') + p('#f0c558', 'M-10 -8H10v5H-10Z') + s('#7a4a24', 5, 'M0 -2V7') + c(gem, 0, -5.5, 2.8)
const put = (x: string) => at(47.5, 214, x)
/** 三位男主角的剑举在身后，会发光 */
const hero = (x: string, blade: string, edge: string, gem: string, glow: string): FxArt => ({
  art: put(at(35, 4, sword(blade, edge, gem), 14) + x),
  front: at(47.5, 214, at(47, -44, fx('twinkle', spark('#ffffff', 0, 0, 13), 1.8))) + twinkles(glow, [92, 200, 8], [14, 176, 9], [22, 236, 7]),
  behind: at(82, 192, fx('glow', e(`${glow}" fill-opacity=".4`, 4, -4, 20, 34), 1.3)), pxFront: blink('#ffffff', [18, 39], [2, 41], [4, 51]),
})

// 橙留香：头顶一大片叶子
const cheng = body('#f5821e', '#cf5c0c', '#ffb866') + ring(5, (i) => c('#cf5c0c', [-22, -18, 20, -8, 8][i], [12, 19, 14, 21, 18][i], 1.1)) + face('#d9660f')
  + p('#1f7f34', 'M4 -28q8-3 12-9l4 3q-4 8-13 11Z') + p('#35a845', 'M-26 -32C-22 -50 4 -58 17 -36 12 -28 -10 -24 -26 -32Z') + p('#7ad05a', 'M-20 -36C-14 -46 0 -49 8 -42 -4 -42 -12 -39 -20 -36Z')
  + m2(s('#8a3c10', 2.6, 'M-15 -17q4-3 9-1')) + eyes() + smile + fists('#f5821e', '#cf5c0c')
// 菠萝吹雪：紫色斜刘海、菠萝叶
const bolu = ring(7, (i) => at(3, -34, p(i % 2 ? '#2f9a3c' : '#4fc04a', 'M-4 0Q-6 -12 0 -23 6 -12 4 0Z'), (i - 3) * 24)) + body('#f8dc22', '#d9ae0c', '#fff29a', 4) + face('#dcb40e')
  + p('#4c1f9e', 'M-26 -8C-30 -26 -8 -36 24 -10 14 -14 4 -19 -6 -18 -16 -18 -20 -14 -26 -8Z') + p('#7a4ad0', 'M-23 -14C-20 -24 -8 -27 4 -21 -8 -22 -16 -20 -23 -14Z') + s('#5a3a10', 2.4, 'M5 -16l9 2') + eyes(INK, -1) + s(INK, 2, 'M-4 4q5 3 8-1') + fists('#f8dc22', '#d9ae0c')
// 陆小果：粗眉毛、发髻、青布褂子红腰带
const lu = p('#7fd23a', 'M2 -44C8 -58 24 -58 32 -46 24 -40 12 -40 2 -44Z') + s('#4a9a24', 3, 'M0 -38q0-6 6-8') + p('#5f8a78', 'M-8 -30v-9q8-5 16 0v9Z') + body('#76cc28', '#4d9a16', '#c4f07a')
  + p('#2f8580', 'M-30 10Q-12 18 0 23 14 17 30 7 32 24 22 28H-22Q-32 24 -30 10Z') + p('#fff6e0', 'M-28 9Q-10 14 2 24 14 15 28 6L29 10Q14 18 2 28 -10 18 -29 13Z') + p('#d9523a', 'M-29 19Q0 30 30 17V22Q0 34 -28 23Z') + face('#55a81c')
  + m2(s('#1c2350', 5, 'M-17 -17q6-5 12-1')) + eyes() + laugh + fists('#8fe03a', '#4d9a16')
// 上官子怡：草莓兜帽、齐刘海、粉白裙子
const ziyi = body('#dc2434', '#a8121f', '#ff8a8a') + p('#dc2434', 'M-12 -27Q2 -42 8 -40 10 -32 14 -26Z') + ([[-22, -14], [22, -16], [4, -31], [-9, -28], [15, -26]] as const).map(([x, y]) => e('#ffd84a', x, y, 1.4, 2)).join('')
  + p('#fbf3ee', 'M-30 8Q0 26 30 8 32 26 22 28H-22Q-32 26 -30 8Z') + p('#ee7ac0', 'M-31 15Q0 28 31 15L30 26 22 22 14 29 6 24 -2 30 -10 24 -18 28 -29 25Z') + s('#f0782a', 4, 'M-30 15Q0 28 30 15') + s('#ffd84a', 2, 'M-12 21q-5-5-6 0t6 0q1-6 6-3t-6 3l-2 6M-12 21l3 6') + face('#b81626')
  + p('#e8303c', 'M-20 -9Q-20 -23 0 -23T20 -9L15 -14 11 -11 7 -15 3 -12 -1 -15 -5 -12 -9 -15 -13 -11Z') + eyes('#23408f') + smile + fists('#dc2434', '#a8121f')
// 梨花诗：水蜜桃，吐舌头
const lihua = p('#2f9a3c', 'M-6 -30C-22 -50 -42 -36 -44 -20 -28 -18 -14 -20 -6 -30Z') + s('#8fdc6a', 2, 'M-38 -24Q-24 -30 -10 -31') + p('#4fb84a', 'M4 -30q12-10 20-2-6 8-18 6Z') + body('#ff9cab', '#ee6f86', '#ffd6dc') + p('#ff9cab', 'M-10 -27Q0 -44 6 -41 8 -34 12 -27Z') + s('#ee6f86', 2, 'M0 14Q-4 22 1 28') + face('#ee7a8c')
  + p('#f0485e', 'M-20 -12Q-14 -25 4 -23 16 -22 20 -12 8 -19 -2 -16 -12 -17 -20 -12Z') + eyes() + smile + p('#ff5a70', 'M0 5.500h6q0 6-3 6t-3-6Z') + fists('#ffb0bc', '#ee6f86')
// 花如意：葡萄，藤蔓弹簧、金色刘海
const ruyi = s('#3faa46', 3, 'M-2 -32q-8-3-2-6t6-3q-8-3-2-6t7-2') + at(16, -52, p('#3faa46', 'M-12 2L-6 -7 -1 -4 3 -11 7 -4 14 -6 11 1 16 6 8 7 5 12 -1 7 -8 9Z')) + body('#7a3aa8', '#562280', '#b884e0') + p('#7a3aa8', 'M-12 -27Q-4 -40 0 -36 6 -34 12 -27Z') + face('#5f2a8c')
  + p('#ffe04a', 'M-20 -9Q-20 -23 0 -23T20 -9L17 -15H-17Z') + s('#d8ae1c', 1.4, 'M-11 -20v5M-5 -21v6M1 -22v7M7 -21v6M13 -19v4') + m2(s(INK, 2.4, 'M-15 -19q4-4 9-1')) + eyes() + laugh + fists('#d85ab4', '#a83a8a')

export const GUOBAO: Record<string, FxArt> = {
  'pet.chengliuxiang': hero(cheng, '#fff6cf', '#ffd86a', '#ff7a2a', '#ffb84a'),
  'pet.boluochuixue': hero(bolu, '#ffd0c0', '#f0583a', '#8a4ae0', '#ff8a6a'),
  'pet.luxiaoguo': hero(lu, '#e8fff0', '#8fdcb8', '#d9523a', '#a8f07a'),
  'pet.shangguanziyi': { art: put(ziyi), ...glint('#ffe0ea', [10, 180], [86, 184, 8], [74, 238, 7]) },
  'pet.lihuashi': { art: put(lihua), front: twinkles('#fff0f4', [84, 180, 9], [12, 232, 7]) + ([0, 1.1, 2.2] as const).map((t, i) => at(20 + i * 28, 176, fx('drop', petal('#ffc0cc', 0.8), 3.3, t))).join(''), pxFront: blink('#ffd6e0', [17, 40], [2, 49]) },
  'pet.huaruyi': { art: put(ruyi), ...glint('#f0d8ff', [12, 178], [88, 186, 8], [20, 238, 7]) },
}
