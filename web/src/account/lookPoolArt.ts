// 抽卡装扮的画：稀有（特别的配色，大图上有闪光）和史诗（有会动的部分）的单件。写法和工具同 lookFxArt.ts
import { UPGRADE_ART } from './lookUpgradeArt'
import { arms, at, blue, bolt, bubbles, butterfly, c, e, falling, flame, flower, fx, type FxArt, g, glint, GRIP, legs, lg, m, p, petal, px, pxFalling, pxRise, pxStar, r, rg, ring, rose, s, seeds, SET_ART, SET_FRAMES, type FxSet, shard, spark, star } from './lookFxArt'
import { AURA_ART, AWARD_ART } from './lookAwardArt'
import { AWARD_FRAMES } from './lookAwardFrames'
import { MORE_FRAMES, MORE_SETS } from './lookSetArt'
import { MORE_FRAMES2, MORE_SETS2 } from './lookSetArt2'
import { MORE_FRAMES3, MORE_SETS3 } from './lookSetArt3'
import { VOLT_FRAME, VOLT_SET } from './lookVoltArt'
import { MORE_POOL } from './lookPoolArt2'
import { POOL3, SUMMER_FRAME } from './lookPoolArt3'

const GOLD = '#f0c558', PALE = '#ffe9a8', INK = '#1a1724'
const lantern = p('#c8502c', 'M-13 -16Q0 -24 13 -16L10 16H-10Z') + p('#ffb03a', 'M-9 -13Q0 -19 9 -13L7 14H-7Z') + p('#ffe9a8', 'M-4 14Q-6 2 0 -4 6 2 4 14Z') + r('#7a3418', -10, 15, 20, 3)
const fish = p('#ffb84a', 'M-16 0Q-4 -12 12 0-4 12-16 0Z') + p('#f08a2c', 'M10 0l12-8v16Z') + c('#1a1724', -8, -2, 1.8)
const BF = [['#8fb8ff', '#dfeaff'], ['#f0a04a', '#ffe08a'], ['#f27aa8', '#ffd2e2']]

const RARE: Record<string, FxArt> = {
  'wear.gildtux': {
    art: legs('#17151f', '#0c0b12') + p('#14121c', 'M68 142C58 180 56 206 48 236l24 6 14-36h28l14 36 24-6C144 206 142 180 132 142Z') + m(s(GOLD, 2.6, 'M67 150C59 184 57 208 50 235l21 5 13-34')) + p('#221f30', 'M72 138q28-10 56 0l6 70q-34 10-68 0Z') + p('#fffaf0', 'M86 133h28l-14 46Z')
      + m(p(GOLD, 'M85 133L73 141 82 172 100 192Z') + p('#fbe3a0', 'M85 135L78 141 85 166 95 180Z')) + arms('#221f30', GOLD) + m(p('#a5242a', 'M100 143l-14-7v14Z')) + c('#7a1820', 100, 143, 3.6) + c(GOLD, 100, 198, 2.8) + m(p(GOLD, 'M72 138q-8 2-10 10l16-2Z')),
    ...glint('#fff6d0', [78, 158], [122, 146], [58, 228]),
  },
  'wear.kimono': {
    art: m(p('#f3efe6', 'M78 244q0-9 9-9h10v9Z')) + p('#f29ab6', 'M72 138q28-10 56 0L142 238q-42 10-84 0Z') + p('#d8698f', 'M100 200L112 240q-6 2-14 2Z') + p('#f29ab6', 'M76 138C58 148 42 170 36 200q14 12 32 4C70 186 80 176 84 160ZM124 138C140 146 156 158 168 188q-12 14-28 8C134 182 122 172 116 160Z') + s('#fff0f5', 3.4, 'M36 200q14 12 32 4M168 188q-12 14-28 8') + c('@s', 54, 194, 7) + c('@s', 147, 178, 7)
      + p('#fff0f5', 'M82 134L104 178l6-8-18-37ZM118 134L98 172l-6-8 16-31Z') + p('#6a3c8c', 'M69 176q31 8 62 0l3 27q-34 9-68 0Z') + s(GOLD, 4, 'M68 190q32 8 64 0') + c(GOLD, 100, 192, 5.5) + flower('#fff', 50, 176, 9) + flower('#fff', 154, 178, 8) + flower('#fff', 74, 220, 10) + flower('#ffd9e6', 126, 226, 8) + flower('#ffd9e6', 80, 156, 6),
    ...glint('#fff', [74, 220], [100, 192], [154, 172]),
  },
  'wear.moongown': {
    art: lg('mog', [[0, '#eef3ff'], [0.5, '#a9bdf2'], [1, '#5f74c8']]) + p(g('mog', '#a9bdf2'), 'M80 142q20-8 40 0l4 44C138 200 152 224 160 244q-60 14-120 0C48 224 62 200 76 186Z') + p('#dfe8ff', 'M80 142q20 14 40 0l3 36q-23 10-46 0Z') + s('#fff', 3, 'M77 180q23 10 46 0') + s('#dbe4ff', 2.4, 'M70 200Q64 222 56 242M90 192Q88 220 84 247M110 192Q112 220 116 247M130 200Q136 222 144 242')
      + s('@s', 12, 'M77 146Q60 160 57 184') + s('@s', 12, 'M123 146Q142 156 146 172') + c('@s', 56, 187, 7) + c('@s', 147, 178, 7) + m(s('#fff', 3.4, 'M80 142Q84 134 90 132')) + p(PALE, 'M100 152a9 9 0 1 0 8 13a7 7 0 1 1-8-13Z') + star('#fff', 66, 226, 5) + star('#fff', 100, 218, 6) + star('#fff', 134, 230, 5),
    ...glint('#fff', [66, 226, 8], [100, 218, 10], [134, 230, 8]),
  },
  'wear.dragonrobe': {
    art: legs('#7d1420', INK) + p('#b3202c', 'M72 138q28-10 56 0L146 236q-46 12-92 0Z') + p('#8e1420', 'M97 134h6v108h-6Z') + p('#1f4f8c', 'M56 224q44 12 88 0l3 13q-47 12-94 0Z') + s(PALE, 2.6, 'M56 226q6-9 11 1 6-8 11 2 6-9 11 1 6-9 11 0 6-9 11 0 6-10 11-1 6-10 11-2 6-9 11-1')
      + p('#b3202c', 'M76 138C58 148 42 168 34 194q16 12 32 4C70 184 80 176 84 160ZM124 138C140 146 156 158 168 184q-12 14-28 8C134 180 122 172 116 160Z') + s(GOLD, 4, 'M34 194q16 12 32 4M168 184q-12 14-28 8') + c('@s', 53, 190, 7) + c('@s', 147, 178, 7) + s(GOLD, 5, 'M78 206C72 186 124 196 122 176S82 176 84 160 106 150 112 156') + p(GOLD, 'M108 148l16-3-3 7 6 3-8 7-11-3Z') + s(GOLD, 2.4, 'M120 146l5-7M114 146l1-8M80 206l-7 5M84 198l-9-2M122 182l8 3') + c('#fff4cf', 100, 172, 5) + m(p(GOLD, 'M84 132L74 140l12 10 14-6Z')),
    ...glint('#fff4cf', [100, 172, 11], [120, 152], [60, 206]),
  },
  'hat.icecrown': {
    art: m(p('#8fdcff', 'M58 66L46 34l18 14 6-32 14 28 16-46v96Z') + p('#d9f6ff', 'M58 66L46 34l12 18ZM70 16l2 44 12-16ZM100-2L88 58h12Z') + s('#5fb4e8', 1.6, 'M64 48L70 60M84 44L86 60')) + p('#5fb4e8', 'M56 56q44 14 88 0v9q-44 14-88 0Z') + p('#fff', 'M100 48l6 9-6 10-6-10Z') + m(c('#fff', 74, 63, 2.6)),
    ...glint('#fff', [100, 2, 12], [70, 18], [142, 36]),
  },
  'hat.goldrose': {
    art: s('#6f8f4a', 5, 'M56 70Q100 34 144 70') + m(p('#8fae5a', 'M54 72q-12 2-14 14 12 2 16-10ZM70 48q-6-12-18-10 0 12 14 14Z')) + m(rose('#f0c558', '#a87820', 60, 64, 10) + rose('#ffe08a', '#b98a2c', 77, 51, 11)) + rose('#f7d069', '#a87820', 100, 45, 14),
    ...glint('#fffbe0', [100, 40, 12], [66, 58], [132, 50]),
  },
  'hat.peacock': {
    art: [-24, 4, 32].map((d, i) => at(124, 46, s('#2f7a5c', 2.6, 'M0 0V-46') + e('#2fa07a', 0, -50, 11, 17) + e('#e0b04a', 0, -53, 7.5, 10) + e('#2456b8', 0, -53, 5, 6.5) + c('#101c44', 0, -51, 2.6), d, i === 1 ? 1.12 : 1)).join('') + p('#123a4a', 'M58 58C58 26 78 18 100 18s42 8 42 40Z') + p(GOLD, 'M57 48q43 12 86 0v9q-43 12-86 0Z') + p('#0d2b38', 'M40 62q60-18 120 0-8 14-60 14T40 62Z') + c('#2fa07a', 126, 54, 7) + c(GOLD, 126, 54, 3.4),
    ...glint('#dffbea', [122, -14, 10], [156, 0], [126, 54, 7]),
  },
  'hand.icesword': {
    art: p('#7fd0fa', 'M140 158L137 58l10-32 10 32-3 100Z') + p('#e2f8ff', 'M140 158L137 58l10-32v132Z') + s('#4d9fdc', 1.6, 'M147 40V156') + p('#4d9fdc', 'M126 156q21-10 42 0l-4 9q-17-6-34 0Z') + p('#e2f8ff', 'M126 156l-6-10 14 6ZM168 156l6-10-14 6Z') + s('#2f5f9c', 7, 'M147 166V196') + p('#bff0ff', 'M147 194l7 8-7 9-7-9Z') + GRIP,
    ...glint('#fff', [147, 34, 12], [142, 92], [150, 128, 7]),
  },
  'hand.starwand': {
    art: s('#a87820', 6, 'M151 232L147 84') + s(PALE, 2, 'M149 226L146 90') + s('#f29ab6', 4, 'M147 92Q132 104 136 122T126 146') + s('#8fb8ff', 4, 'M148 92Q166 102 162 120T172 142') + star('#d99a2c', 147, 62, 28) + star('#ffd86a', 147, 61, 23) + star('#fff6d0', 145, 58, 9) + GRIP,
    ...glint('#fffbe0', [147, 32, 12], [172, 56], [124, 74, 7]),
  },
  'hand.lotuslamp': {
    art: s('#6b5535', 4, 'M147 178L150 196') + ring(3, (i) => at(150, 224, p('#e87aa4', 'M0 0C-12-6-12-20 0-30 12-20 12-6 0 0Z'), (i - 1) * 62)) + at(150, 224, p('#ffb3cc', 'M0 0C-10-6-11-18 0-27 11-18 10-6 0 0Z'), -32) + at(150, 224, p('#ffb3cc', 'M0 0C-10-6-11-18 0-27 11-18 10-6 0 0Z'), 32) + p('#ffd9e6', 'M150 226c-10-6-10-16 0-24 10 8 10 18 0 24Z') + p('#ffb03a', 'M150 220c-5-4-4-9 0-15 4 6 5 11 0 15Z') + e('#5f9a5c', 150, 227, 24, 5) + s(GOLD, 2.4, 'M150 232v9M146 232v6M154 232v6') + GRIP,
    ...glint('#fff0c8', [150, 206, 14], [130, 214, 7], [172, 212, 7]),
  },
  'hand.goldfan': {
    art: ring(9, (i) => at(147, 180, p(i % 2 ? '#e0a83a' : '#ffdf8a', 'M-3 -8C-13 -40-10 -66 0 -76 10 -66 13 -40 3 -8Z') + s('#a87820', 1.4, 'M0 -10V-68') + c('#a5242a', 0, -62, 3.4), (i - 4) * 17)) + at(147, 180, ring(9, (i) => at(0, 0, s('#7a4a24', 3, 'M0 0V-30'), (i - 4) * 17)) + c('#7a4a24', 0, 0, 5)) + s('#a5242a', 2.4, 'M147 186V206') + p('#a5242a', 'M142 204h10l2 20h-14Z') + GRIP,
    ...glint('#fffbe0', [147, 104, 11], [106, 122], [188, 122]),
  },
  'back.starcape': {
    art: lg('stc', [[0, '#1c1f66'], [0.6, '#5a3fb0'], [1, '#d06ac0']]) + p(g('stc', '#3a2f8c'), 'M70 136C40 176 18 214 6 246q20 10 34 0 14 10 30 2 14 8 30 0 16 8 30 0 16 8 30-2 14 10 34 0C182 214 160 176 130 136Z') + m(p('#141648', 'M84 140L46 96q-6 32 14 60Z') + s(GOLD, 2.6, 'M46 96q-6 32 14 60')) + s(GOLD, 2.6, 'M6 246q20 10 34 0 14 10 30 2 14 8 30 0 16 8 30 0 16 8 30-2 14 10 34 0') + m(star(PALE, 36, 214, 6) + star('#fff', 54, 184, 4) + star('#fff', 24, 232, 4) + c('#9fe6ff', 44, 230, 2.4) + c('#fff', 60, 208, 2)),
    ...glint('#fff', [36, 214, 11], [166, 188, 8], [172, 232, 9], [52, 178, 7]),
  },
  'back.velvetbow': {
    art: m(p('#8e1438', 'M92 158L56 246l22-6 8 14 16-88Z') + p('#c22a54', 'M100 156C70 84 6 82 4 126c0 40 58 52 96 30Z') + p('#8e1438', 'M96 150C74 116 38 104 26 122s26 34 70 28Z') + s('#f07a9c', 3, 'M14 112Q24 94 48 98')) + p('#e0b04a', 'M88 142h24v26H88Z'),
    ...glint('#ffe3ec', [30, 104, 10], [172, 122, 9], [60, 224, 7]),
  },
  'pet.luckycat': {
    art: e('#e0a83a', 48, 226, 25, 22) + e('#fff6dc', 48, 230, 15, 15) + m3(p('#ffd86a', 'M26 196l2-20 15 11Z') + p('#d8486a', 'M29 192l1-11 8 6Z')) + e('#ffd86a', 48, 202, 25, 20) + m3(e(INK, 39, 201, 2.8, 3.6) + s('#a87820', 1.8, 'M27 206h-9M28 211l-9 3')) + p('#d8486a', 'M45 206h6l-3 3.500Z') + s(INK, 1.8, 'M43 212q2.500 3 5 0 2.500 3 5 0') + p('#c8352e', 'M29 217q19 10 38 0v6q-19 10-38 0Z') + c('#fff3c0', 48, 226, 5) + s('#ffd86a', 12, 'M70 224Q82 208 78 188') + c('#ffd86a', 78, 186, 8) + p('#fff3c0', 'M34 234h22v14H34Z') + s('#a87820', 2.4, 'M40 238h10M45 236v10') + m3(e('#ffd86a', 34, 247, 8, 5)),
    ...glint('#fffbe0', [78, 180, 9], [48, 226, 7], [26, 188, 7]),
  },
  'pet.crystaljelly': {
    art: s('#b48cf0', 4, 'M26 132q-8 14 0 26t-2 24M40 134q6 14-1 28t2 26M54 132q8 14 0 28t4 20') + s('#8fdcff', 3, 'M33 134q-5 16 1 28M47 134q6 16-1 30') + p('#9a7cf0', 'M8 132C6 100 22 86 40 86s34 14 32 46q-8 8-16 0-8 8-16 0-8 8-16 0-8 8-16 0Z') + p('#cdbcff', 'M16 118C16 100 28 92 40 92c-10 6-14 14-15 28Z') + c('#ffffff', 30, 104, 3.4) + m4(e(INK, 32, 118, 2.6, 3.4)) + s(INK, 1.8, 'M37 123q3 3 6 0'),
    ...glint('#e8f8ff', [18, 96, 8], [60, 108, 7], [40, 160, 7]),
  },
  'bg.goldnight': {
    art: lg('gn', [[0, '#0f0d1c'], [1, '#3a2a4c']]) + r(g('gn', '#1c1730'), 0, -26, 200, 286) + c('#b98a2c', 100, 74, 66) + c('#ffdf8a', 100, 74, 60) + c('#f3c95e', 82, 56, 11) + c('#f3c95e', 122, 90, 8) + c('#f3c95e', 112, 46, 5) + [[0, 128, 1], [150, 30, 0.8], [130, 156, 1.1], [-20, 10, 0.7]].map(([x, y, k]) => at(x, y, p('#d9a53f', 'M0 20q-14 0-14-11T0 0Q6-14 22-10 34-20 44-6 60-8 60 8 58 20 46 20Z') + s('#fff0b8', 2, 'M-8 12Q-6 4 4 6 10-6 24-3M34 4Q44-4 52 8'), 0, k)).join('')
      + seeds(26, 13).map(([x, y, k]) => spark(PALE, x * 200, -20 + y * 220, 1.6 + k * 2.6)).join('') + p('#0f0d1c', 'M0 232Q40 214 84 226T200 216V260H0Z') + s('#d9a53f', 2.4, 'M0 232Q40 214 84 226T200 216'),
    ...glint('#fffbe0', [40, 40, 10], [164, 20], [24, 176], [176, 130, 8]),
  },
  'bg.crystalcave': {
    art: lg('cc', [[0, '#141232'], [1, '#3d2a70']]) + r(g('cc', '#241d50'), 0, -26, 200, 286) + p('#0e0c26', 'M0-26H200V6L182 40 166 8 142 26 124-2 98 18 72-6 50 30 30 4 14 44 0 12Z') + [[16, 236, 150, 16, 5, '#7de0ff', '#c9f4ff'], [46, 242, 92, 13, -9, '#b48cf0', '#e2d2ff'], [184, 236, 166, 17, -5, '#f08ad0', '#ffd2f0'], [152, 242, 104, 13, 9, '#7de0ff', '#c9f4ff'], [98, 244, 60, 11, 10, '#b48cf0', '#e2d2ff']].map(([x, y, h, w, d, a, l]) => at(x as number, y as number, p(a as string, `M${-w} 0V${-(h as number) * 0.8}L0 ${-h}L${w} ${-(h as number) * 0.8}V0Z`) + p(l as string, `M${-w} 0V${-(h as number) * 0.8}L0 ${-h}L${-(w as number) * 0.2} ${-(h as number) * 0.76}V0Z`), d as number)).join('') + p('#0e0c26', 'M0 236q50-14 100-4t100 0v28H0Z'),
    ...glint('#fff', [28, 90, 12], [168, 74, 12], [34, 160], [166, 146, 8]),
  },
}
/** 宠物自己的左右对称：招财猫中线在 48，水母中线在 40 */
function m3(x: string) { return x + `<g transform="matrix(-1 0 0 1 96 0)">${x}</g>` }
function m4(x: string) { return x + `<g transform="matrix(-1 0 0 1 80 0)">${x}</g>` }

const fireWing = (k: number) => ([[-18, 62], [-36, 92], [-54, 116], [-72, 112], [-91, 92], [-110, 64]] as const).map(([d, h], i) => at(84, 152, fx('flick', flame(h * (1 + (i % 2 ? -k : k)), h * 0.26), 0.9 + (i % 3) * 0.16, i * 0.3), d)).join('')
const iceWing = (up: number) => ([[-16, 56, 9], [-34, 88, 11], [-52, 112, 12], [-71, 106, 12], [-90, 84, 10], [-110, 56, 9]] as const).map(([d, h, w]) => at(84, 152, shard(h, w), d - up)).join('')
const card = (i: number) => r('#2a1a3c', -14, -20, 28, 40, 4) + r(i % 2 ? '#fbf3dc' : '#f3e2b8', -12, -18, 24, 36, 3) + [star('#c8352e', 0, 0, 9), p('#2a2440', 'M0 -10a10 10 0 1 0 8 14a8 8 0 1 1-8-14Z'), spark('#8a5ac0', 0, 0, 11), c('#e0a83a', 0, 0, 7)][i % 4]
const dragonWing = p('#7a5cf0', 'M0 0C-8-22-26-34-40-32c6 6 6 12 2 18 8 0 12 4 12 12 8-2 16 0 20 8Z') + s('#4a34b0', 2, 'M0 0Q-18-18-40-32M-2 2Q-16-8-26-2')

const EPIC: Record<string, FxArt> = {
  'back.firewings': {
    art: m(fx('flap', fireWing(0), 2.4)), art2: m(fireWing(0.12)),
    behind: at(100, 130, rg('fg', [[0, '#ff8a3a', 0.6], [1, '#ff5a2a', 0]]) + fx('glow', '<circle r="104" fill="url(#$fg)"/>', 1.8)) + seeds(12, 41).map(([x, a, b]) => at(6 + x * 188, 200, fx('rise', c(b > 0.5 ? '#ffd27a' : '#ff7a3a', 0, 0, 1.6 + b * 2), 2.6 + a * 2.4, b * 5))).join(''),
    pxBehind: pxRise(12, 41, ['#ffd27a', '#ff7a3a']),
  },
  'back.icewings': {
    art: m(fx('flap', iceWing(0), 3.6)), art2: m(iceWing(-5)),
    behind: at(100, 120, rg('ig', [[0, '#9fe6ff', 0.55], [1, '#9fe6ff', 0]]) + fx('glow', '<circle r="104" fill="url(#$ig)"/>', 2.8)),
    front: falling(9, 63, (b) => spark(b > 0.5 ? '#fff' : '#bff0ff', 0, 0, 3 + b * 3)) + glint('#fff', [22, 76, 11], [180, 80, 11], [52, 44], [150, 46]).front,
    pxFront: pxFalling(9, 63, ['#ffffff', '#bff0ff']),
  },
  'back.orbitcards': {
    art: at(100, 100, fx('spin', ring(8, (i, d) => at(0, 0, at(0, -80, card(i), i % 2 ? 9 : -9), d)), 20)), art2: at(100, 100, ring(8, (i, d) => at(0, 0, at(0, -80, card(i), i % 2 ? 9 : -9), d + 12))),
    behind: at(100, 100, rg('oc', [[0.5, '#c08cff', 0], [0.78, '#c08cff', 0.6], [1, '#c08cff', 0]]) + fx('glow', '<circle r="112" fill="url(#$oc)"/>', 2.4) + fx('back', `<circle r="58" fill="none" stroke="#d9b8ff" stroke-width="2.4" stroke-dasharray="4 10" stroke-linecap="round"/>`, 14)),
    front: glint('#fff4cf', [100, 12, 9], [22, 74, 9], [178, 126, 9]).front,
  },
  'bg.sakura': {
    art: lg('sk', [[0, '#5a4a8c'], [0.6, '#e08ab0'], [1, '#ffd2c8']]) + r(g('sk', '#b8709c'), 0, -26, 200, 286) + c('#fff4dc', 146, 36, 24) + p('#8c5a8c', 'M0 200L46 150 84 196 126 160 200 208V240H0Z') + s('#4a2c3c', 15, 'M22 250Q34 180 20 120T38 20') + s('#4a2c3c', 8, 'M26 130Q56 100 74 60M24 90Q4 70-4 44M36 40Q70 20 98 18')
      + seeds(46, 71).map(([x, y, k]) => { const a = x * Math.PI * 2, q = Math.sqrt(y); return c(k > 0.6 ? '#ffd9e6' : k > 0.3 ? '#f7a8c4' : '#ee88ae', 40 + Math.cos(a) * q * 78, 20 + Math.sin(a) * q * 50, 8 + k * 9) }).join('') + p('#e8a8bc', 'M0 234Q60 218 112 230T200 226V260H0Z') + seeds(16, 19).map(([x, y]) => e('#fff0f5', x * 200, 236 + y * 20, 4, 2)).join(''),
    behind: falling(12, 23, (b) => petal(b > 0.5 ? '#ffd9e6' : '#f7a8c4', 0.8 + b * 0.5)), front: falling(6, 47, (b) => petal('#fff0f5', 1 + b * 0.6)),
    pxBehind: pxFalling(14, 23, ['#ffd9e6', '#f7a8c4']), pxFront: pxFalling(5, 47, ['#fff0f5']),
  },
  'bg.skylanterns': {
    art: lg('sl', [[0, '#0c1230'], [0.7, '#33356e'], [1, '#8a5a6c']]) + r(g('sl', '#1f2450'), 0, -26, 200, 286) + seeds(24, 5).map(([x, y, k]) => c('#fff', x * 200, -20 + y * 150, 0.6 + k)).join('') + p('#171a3c', 'M0 196L40 150 78 190 122 144 166 186 200 160V260H0Z') + p('#2a3a6c', 'M0 214H200V260H0Z') + s('#ffb03a', 2, 'M30 224h22M70 234h30M130 226h24M20 244h26M150 244h30') + ([[34, 40, 1], [160, 16, 1.2], [96, -4, 0.7], [180, 92, 0.75], [14, 104, 0.8]] as const).map(([x, y, k]) => at(x, y, lantern, 0, k)).join(''),
    behind: seeds(8, 91).map(([x, a, b]) => at(8 + x * 184, 262, fx('float', at(0, 0, lantern, 0, 0.55 + b * 0.6), 11 + a * 8, b * 18 + x * 4))).join(''),
    front: seeds(8, 17).map(([x, a, b]) => at(8 + x * 184, 256, fx('rise', c('#ffd27a', 0, 0, 1.4 + b * 1.4), 5 + a * 4, b * 8))).join(''),
    pxBehind: pxRise(9, 91, ['#ffb03a', '#ff8a3a', '#ffe08a']), pxFront: pxRise(4, 17, ['#ffe08a']),
  },
  'bg.deepsea': {
    art: lg('ds', [[0, '#1c8ab8'], [0.55, '#12508c'], [1, '#0a1f4c']]) + r(g('ds', '#15589a'), 0, -26, 200, 286) + p('#0c2c5c', 'M0 220Q30 190 58 214T120 206 200 218V260H0Z') + p('#071838', 'M0 240Q50 222 100 236T200 232V260H0Z') + s('#2fa07a', 7, 'M18 250Q8 220 20 196T14 146M34 252Q42 226 32 204') + s('#d8486a', 6, 'M176 250V204M176 226L160 206M176 216L190 196M160 206V190M190 196V182') + s('#f0a04a', 5, 'M146 250V224M146 236L136 222M146 230L156 218') + at(158, 54, fish, 0, 1) + at(40, 26, fish, 0, 0.7),
    behind: at(100, -50, lg('dl', [[0, '#c9f4ff', 0.5], [1, '#c9f4ff', 0]]) + [-28, -6, 18, 36].map((d, i) => `<g transform="rotate(${d})">${fx('sweep', p('url(#$dl)', 'M-9 0H9L34 270H-34Z'), 5 + i, i * 1.3)}</g>`).join('')) + ([[84, 13, 2], [130, 19, 9]] as const).map(([y, t, d]) => fx('fly', at(0, y, fish, 0, 0.8), t, d)).join('') + bubbles(12, 37),
    front: bubbles(6, 83),
    pxBehind: pxRise(12, 37, ['#c9f4ff', '#8fdcff']), pxFront: pxRise(5, 83, ['#e8fbff']),
  },
  'hat.stormcrown': {
    art: m(at(70, 30, bolt(GOLD, 1.1), -24)) + at(100, 16, bolt('#ffe08a', 1.5)) + p('#3a3f5c', 'M52 66q-14-2-12-15t16-11q4-13 18-9 8-10 20-4 12-10 22 0 14-4 18 9 16-2 18 11t-12 19q-44 12-88 0Z') + p('#5a6288', 'M58 56q-10-2-7-10t14-6q5-9 16-5 8-7 18-1 9-7 18 1 12-3 15 7 12 0 11 9Z') + p('#ffe08a', 'M72 66l-6 14h5l-4 12 12-16h-6l4-10ZM128 66l-6 14h5l-4 12 12-16h-6l4-10Z'),
    art2: m(at(70, 26, bolt('#fff6d0', 1.1), -24)) + at(100, 12, bolt('#fff6d0', 1.5)) + p('#3a3f5c', 'M52 66q-14-2-12-15t16-11q4-13 18-9 8-10 20-4 12-10 22 0 14-4 18 9 16-2 18 11t-12 19q-44 12-88 0Z') + p('#6d76a0', 'M58 56q-10-2-7-10t14-6q5-9 16-5 8-7 18-1 9-7 18 1 12-3 15 7 12 0 11 9Z'),
    front: [[56, 6, -30, 0], [100, -6, 0, 0.9], [146, 8, 28, 1.7]].map(([x, y, d, w]) => at(x, y, fx('bolt', bolt('#fffbe0', 1.3), 2.6, w), d)).join('') + at(100, 40, rg('st', [[0, '#cfd8ff', 0.8], [1, '#cfd8ff', 0]]) + fx('bolt', '<ellipse rx="70" ry="40" fill="url(#$st)"/>', 2.6, 0.9)),
  },
  'hat.butterflies': {
    art: s('#5f8a4c', 5, 'M56 68Q100 38 144 68') + m(p('#7fae5a', 'M56 70q-12 4-12 16 12 0 15-12ZM74 52q-8-8-18-4 4 11 16 10Z') + flower('#fff', 66, 58, 8)) + flower('#ffd9e6', 100, 48, 10) + ([[60, 22, -18, 1.1], [104, 0, 8, 1.35], [148, 20, 20, 1]] as const).map(([x, y, d, k], i) => at(x, y, fx('bob', at(0, 0, fx('beat', butterfly(BF[i][0], BF[i][1]), 0.36, i * 0.1), d, k), 1.8 + i * 0.4, i))).join(''),
    front: ([[30, 74, 1.5, 0], [172, 60, 1.9, 1]] as const).map(([x, y, t, i]) => at(x, y, fx('bob', fx('beat', at(0, 0, butterfly(BF[i + 1][0], BF[i + 1][1]), i ? 24 : -20, 0.8), 0.32), t))).join('') + glint('#fff', [100, 28, 8], [44, 44, 7], [160, 40, 7]).front,
    pxFront: [[6, 12, '#8fb8ff', 0], [33, 10, '#f29ab6', 0.4]].map(([x, y, f, d]) => fx('a', px(f as string, (x as number) - 1, y as number, 3) + px(f as string, (x as number) - 1, (y as number) + 1, 1) + px(f as string, (x as number) + 1, (y as number) + 1), 0.6, d as number) + fx('b', px(f as string, x as number, y as number, 1, 2), 0.6, d as number)).join(''),
  },
  'hand.soullamp': {
    art: s('#2a2030', 7, 'M147 240V70Q147 44 168 46') + s('#5a4a6c', 2.4, 'M145 236V72') + s('#c9a04a', 2.6, 'M168 46V60') + p('#c9a04a', 'M154 60h28l5 9h-38ZM151 108h34l-4 9h-26Z') + p('#1c2c5c', 'M153 69h30l2 39h-34Z') + at(168, 106, fx('flick', blue(34, 13), 0.8)) + s('#c9a04a', 2.4, 'M153 69L151 108M183 69L185 108M168 69V74') + GRIP,
    front: at(168, 90, rg('sg', [[0, '#7de0ff', 0.75], [1, '#5f9cff', 0]]) + fx('glow', '<circle r="36" fill="url(#$sg)"/>', 1.6)) + seeds(6, 67).map(([x, a, b]) => at(152 + x * 34, 70, fx('mote', at(0, 0, blue(10 + b * 6, 5)), 2.2 + a * 1.6, b * 4))).join(''),
    pxFront: seeds(4, 67).map(([x, a, b]) => fx('turn', px('#bff0ff', 30 + Math.floor(x * 7), 8 + Math.floor(a * 5)), 2 + b, x * 3)).join(''),
  },
  'hand.thunderstaff': {
    art: s('#2a2440', 7, 'M151 240L147 92') + s('#6d5cc0', 2.4, 'M149 236L146 96') + m5(p(GOLD, 'M147 98C130 92 122 74 128 52c4 12 10 18 19 22Z')) + c('#3f56d8', 147, 58, 17) + c('#8fb8ff', 142, 52, 8) + at(147, 58, bolt('#fff6a8', 0.75)) + p(GOLD, 'M139 96h17v6h-17ZM141 200h17v5h-17Z') + GRIP,
    front: at(147, 58, rg('tg', [[0.3, '#9fc4ff', 0.7], [1, '#9fc4ff', 0]]) + fx('glow', '<circle r="36" fill="url(#$tg)"/>', 1.2)) + ([[-50, 0], [35, 0.7], [120, 1.4], [200, 2]] as const).map(([d, w]) => at(147, 58, at(0, -34, fx('bolt', s('#fffbe0', 3, 'M0 14L-6 4 4 -2-4 -14'), 2.6, w)), d)).join(''),
    pxFront: ([[25, 6, 0], [33, 8, 0.7], [26, 16, 1.4]] as const).map(([x, y, w]) => fx('turn', px('#fff6a8', x, y) + px('#fff6a8', x + 1, y + 1) + px('#fff6a8', x, y + 2), 1.8, w)).join(''),
  },
  'wear.aurora': {
    pxArt: p('#141c4c', 'M78 244q0-9 9-9h9v9ZM122 244q0-9-9-9h-9v9Z') + p('#1d4a86', 'M72 138q28-10 56 0L135 172H65Z') + p('#2fa8a0', 'M65 170H135L144 204H56Z') + p('#7af0b0', 'M56 202H144L150 226H50Z') + p('#c88af0', 'M50 224H150L154 238q-54 14-108 0Z') + p('#141c4c', 'M74 136q26 14 52 0l5 14q-31 16-62 0Z') + s('#bfffe0', 5, 'M69 152q31 14 62 0') + arms('#1d3f7c', '#7af0b0'),
    art: lg('au', [[0, '#1d2a6c'], [0.45, '#2fa8a0'], [0.75, '#7af0b0'], [1, '#c88af0']]) + p('#141c4c', 'M78 244q0-9 9-9h9v9ZM122 244q0-9-9-9h-9v9Z') + p(g('au', '#2f8c98'), 'M72 138q28-10 56 0L154 238q-54 14-108 0Z') + s('#bfffe0', 2.4, 'M66 176Q80 200 62 238M84 170Q96 204 86 244M116 170Q104 204 114 244M134 176Q120 200 138 238') + p('#141c4c', 'M74 136q26 14 52 0l5 14q-31 16-62 0Z') + s('#bfffe0', 3, 'M69 150q31 16 62 0') + arms(g('au', '#1d3f7c'), '#7af0b0').replace(/stroke="url\(#\$au\)" data-p="#1d3f7c"/g, 'stroke="#1d3f7c"') + spark('#fff', 100, 156, 8),
    front: seeds(9, 29).map(([x, y, k]) => at(60 + x * 80, 176 + y * 60, fx('twinkle', spark(k > 0.5 ? '#fff' : '#bfffe0', 0, 0, 5 + k * 5), 1.8 + k * 1.6, x * 4))).join('') + at(100, 210, rg('ag', [[0, '#7af0b0', 0.4], [1, '#7af0b0', 0]]) + fx('glow', '<ellipse rx="72" ry="46" fill="url(#$ag)"/>', 2.6)),
    pxFront: seeds(5, 29).map(([x, y, k]) => fx('turn', pxStar(k > 0.5 ? '#ffffff' : '#bfffe0', 12 + Math.floor(x * 15), 36 + Math.floor(y * 9)), 2 + k * 2, x * 4)).join(''),
  },
  'pet.stardragon': {
    art: at(35, 116, fx('bob', at(6, -8, fx('beat', dragonWing + `<g transform="scale(-1 1)">${dragonWing}</g>`, 0.5)) + s('#3f56d8', 11, 'M6 12Q14 34-4 40T-18 58') + p(GOLD, 'M-18 52l-10 12 14 2Z') + e('#5a74f0', 6, 6, 15, 17) + e('#cfd8ff', 6, 11, 9, 10) + e('#5a74f0', 4, -16, 19, 16) + m6(p(GOLD, 'M-8-28L-14-44 0-31Z') + e('#fff', -3, -17, 5, 6) + e(INK, -2, -16, 3, 4) + c('#fff', -3, -18, 1.3)) + s(INK, 1.8, 'M0-7q4 3 8 0') + star(GOLD, 6, 10, 6), 1.6)),
    art2: at(35, 118, at(6, -8, `<g transform="scale(.45 1.05)">${dragonWing}<g transform="scale(-1 1)">${dragonWing}</g></g>`) + s('#3f56d8', 11, 'M6 12Q14 34-4 40T-18 58') + p(GOLD, 'M-18 52l-10 12 14 2Z') + e('#5a74f0', 6, 6, 15, 17) + e('#cfd8ff', 6, 11, 9, 10) + e('#5a74f0', 4, -16, 19, 16) + m6(p(GOLD, 'M-8-28L-14-44 0-31Z') + e('#fff', -3, -17, 5, 6) + e(INK, -2, -16, 3, 4)) + s(INK, 1.8, 'M0-7q4 3 8 0') + star(GOLD, 6, 10, 6)),
    front: ([[14, 78, 0], [78, 96, 0.8], [30, 172, 1.6]] as const).map(([x, y, d]) => at(x, y, fx('twinkle', star(PALE, 0, 0, 7), 2.2, d))).join(''),
    pxFront: ([[3, 16, 0], [16, 19, 1]] as const).map(([x, y, d]) => fx('turn', pxStar(PALE, x, y), 2.2, d)).join(''),
  },
}
function m5(x: string) { return x + `<g transform="matrix(-1 0 0 1 294 0)">${x}</g>` }
function m6(x: string) { return x + `<g transform="matrix(-1 0 0 1 8 0)">${x}</g>` }

/** 所有会动的装扮。art 是空的：静止的样子画在 lookArt.ts，这里只有特效 */
export const FX_ART: Record<string, Partial<FxArt>> = { ...SET_ART, ...MORE_SETS, ...MORE_SETS2, ...MORE_SETS3, ...VOLT_SET, ...MORE_POOL, ...POOL3, ...RARE, ...EPIC, ...AWARD_ART, ...AURA_ART, ...UPGRADE_ART }
/** 头像框：整套带的、成就送的 */
export const FRAMES: Record<string, string> = { ...({ ...SET_FRAMES, ...MORE_FRAMES, ...MORE_FRAMES2, ...MORE_FRAMES3, ...VOLT_FRAME, summer: SUMMER_FRAME } satisfies Record<FxSet, string>), ...AWARD_FRAMES }
