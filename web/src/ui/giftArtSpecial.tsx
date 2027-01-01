// 会变样子、会反弹、全场一起看、要两个人的那 11 种道具的图。飞的时候画在 64×64 里，砸中以后画在 100×100 里；动起来的场面在 account/GiftScenes.tsx
import type { ReactNode } from 'react'

const ring = (n: number, f: (a: number, i: number) => ReactNode) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i))
const star = (x: number, y: number, r: number, fill: string, key?: string | number) => <path key={key} transform={`translate(${x} ${y}) scale(${r / 10})`} d="M0-10 2.600-2.600 10 0 2.600 2.600 0 10-2.600 2.600-10 0-2.600-2.600Z" fill={fill} />

/** 药水瓶：颜色和瓶肚上的图案不一样 */
const potion = (main: string, dark: string, light: string, mark: ReactNode) => (
  <>
    <path d="M25 5h14v6H25Z" fill="#8a5a34" /><path d="M25 5h14v2.500H25Z" fill="#b57f4e" />
    <path d="M26 11h12v11q16 6 16 20 0 17-22 17T10 42Q10 28 26 22Z" fill="#e9f4fb" stroke="#9fb6c6" strokeWidth="2.500" strokeLinejoin="round" />
    <path d="M13 38Q22 33 32 38T51 38q.600 2 .600 4Q51 56 32 56T12.500 42q0-2 .500-4Z" fill={main} />
    <path d="M51.500 41Q51 56 32 56T12.600 43q6 8 20 8T51.500 41Z" fill={dark} opacity=".55" />
    <circle cx="20" cy="33" r="2.200" fill={light} /><circle cx="43" cy="31" r="1.700" fill={light} /><circle cx="37" cy="26" r="1.300" fill={light} />
    {mark}
    <path d="M17 33q2-6 7-8" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
  </>
)
/** 砸中以后的一团烟 */
const puff = (main: string, dark: string, light: string) => (
  <>
    <g fill={dark} opacity=".85">{ring(9, (a, i) => <circle key={i} cx={50 + Math.cos(a) * 32} cy={52 + Math.sin(a) * 30} r={12 + (i % 3) * 3} />)}</g>
    <g fill={main}>{ring(8, (a, i) => <circle key={i} cx={50 + Math.cos(a + 0.3) * 23} cy={50 + Math.sin(a + 0.3) * 21} r={13 + (i % 2) * 3} />)}<circle cx="50" cy="50" r="20" /></g>
    <g fill={light} opacity=".8"><circle cx="39" cy="38" r="9" /><circle cx="60" cy="34" r="6" /><circle cx="66" cy="55" r="5" /></g>
    {star(12, 16, 8, '#ffe27a', 'a')}{star(90, 24, 10, '#ffe27a', 'b')}{star(84, 88, 7, '#fff', 'c')}{star(16, 84, 9, '#fff', 'd')}
  </>
)
/** 撞上去的那一下 */
const bump = (main: string, light: string) => (
  <><path d="M50 4 58 30 78 12 72 36 98 34 76 50 96 68 71 65 78 90 57 72 48 97 41 71 20 88 28 64 3 64 24 48 5 30 30 34 24 10 43 29Z" fill={main} /><path d="M50 24 56 40 70 32 65 45 80 50 65 56 70 68 56 61 50 76 44 61 30 68 35 55 20 50 35 44 30 32 44 40Z" fill={light} /></>
)

/** 一只小鸭子，脸朝右，脚在 y=60 */
export const DUCK = (
  <>
    <path d="M27 50v8M37 50v8" stroke="#e8842a" strokeWidth="3.500" strokeLinecap="round" /><path d="M24 60h9M34 60h9" stroke="#e8842a" strokeWidth="4" strokeLinecap="round" />
    <path d="M5 30Q12 36 22 33 32 28 46 33 52 46 40 52 20 56 11 46 6 40 5 30Z" fill="#ffd23e" />
    <path d="M46 34Q52 46 40 52 20 56 11 46 24 52 36 48 45 44 46 34Z" fill="#eeb01f" />
    <circle cx="42" cy="21" r="14" fill="#ffd23e" /><path d="M41 7q-1-6 5-6-3 3-2 6Z" fill="#eeb01f" />
    <path d="M54 19q9-1 9 3-2 5-10 4Z" fill="#f0862a" /><path d="M54 23q5 0 9-1-2 5-10 4Z" fill="#cf6a17" />
    <circle cx="47" cy="17" r="2.600" fill="#2a2028" /><circle cx="48" cy="16" r=".9" fill="#fff" /><circle cx="42" cy="25" r="2.600" fill="#ffa86a" opacity=".7" />
    <path d="M18 36q12-3 17 4-6 8-15 4Z" fill="#fff0a8" />
  </>
)
export const MUG = (
  <>
    <path d="M44 27h9q6 0 6 7v7q0 8-7 8h-8" fill="none" stroke="#a9743a" strokeWidth="5" />
    <path d="M10 22H46V54Q46 60 40 60H16Q10 60 10 54Z" fill="#f2a93a" /><path d="M36 22H46V54Q46 60 40 60H33Q37 56 36 48Z" fill="#d4841f" />
    <path d="M10 36H46M10 50H46" stroke="#a9743a" strokeWidth="4" /><path d="M17 27v26" stroke="#ffd98a" strokeWidth="4" strokeLinecap="round" />
    <path d="M8 24Q4 14 13 13 15 4 25 7 34 1 39 9 50 9 49 19 50 26 43 26 42 33 37 27 30 30 25 26 14 30 8 24Z" fill="#fffaf0" stroke="#e8dcc4" strokeWidth="1.500" />
  </>
)
/** 决斗用的木剑，剑尖朝上，手握在 (32, 52) */
export const SWORD = (
  <><path d="M32 2 37 9V41H27V9Z" fill="#d9a868" /><path d="M32 2 37 9V41H32Z" fill="#b98345" /><path d="M20 39H44V45H20Z" fill="#8a5a34" /><path d="M29 45h6v13h-6Z" fill="#6d4426" /><circle cx="32" cy="60" r="3.500" fill="#8a5a34" /></>
)
const hand = (fill: string, dark: string) => (
  <><path d="M20 58V40L11 30q-3-5 1-7 4-1 7 3l3 4V11q0-4 3.500-4T29 11V8q0-4 3.500-4T36 8v3q0-3 3.500-3T43 12v5q0-3 3-3t3 3V38Q49 47 43 50v8Z" fill={fill} stroke={dark} strokeWidth="2.200" strokeLinejoin="round" /><path d="M29 11V27M36 11V27M43 17V28" stroke={dark} strokeWidth="2" strokeLinecap="round" /></>
)
const FIVE = <><g transform="translate(-6 6) rotate(-10 32 32) scale(.86)">{hand('#f3cba6', '#b98a62')}</g><g transform="translate(64 6) scale(-1 1) rotate(-10 32 32) scale(.86)">{hand('#c98d5e', '#8a5a34')}</g>{star(32, 9, 9, '#ffd23e')}</>
const GLOVE = <><path d="M15 38 9 27q-2-5 2-7 4-1 6 3l5 8V13q0-4 4-4t4 4v-3q0-4 4-4t4 4v4q0-3 3.500-3T45 14v5q0-3 3-3t3 3V36q0 8-6 11H21q-4-3-6-9Z" fill="#c8453b" stroke="#7d1f2b" strokeWidth="2.200" strokeLinejoin="round" /><path d="M30 13V28M38 13V28M45 19V28" stroke="#7d1f2b" strokeWidth="2" strokeLinecap="round" /><path d="M17 45H49L53 59H13Z" fill="#8f2a2a" stroke="#7d1f2b" strokeWidth="2.200" strokeLinejoin="round" /><path d="M15 52H51" stroke="#f0c04a" strokeWidth="3" /></>
const ROCK = <><path d="M4 4 30 14 40 26 24 40 14 30Z" fill="#ff7a1f" opacity=".75" /><path d="M10 12 32 22 36 28 27 36 22 32Z" fill="#ffd23e" /><circle cx="42" cy="42" r="18" fill="#6b5a55" /><path d="M60 42a18 18 0 0 1-33 10q14 6 24-3 7-7 6-17 3 4 3 10Z" fill="#463a38" /><circle cx="37" cy="37" r="4.500" fill="#463a38" /><circle cx="48" cy="45" r="3.200" fill="#463a38" /><circle cx="39" cy="50" r="2.300" fill="#463a38" /><path d="M27 33q4-7 12-8" stroke="#ff9a4a" strokeWidth="3.500" fill="none" strokeLinecap="round" /></>
const BOOMERANG = <><path d="M8 10Q14 2 22 10L34 26Q38 30 48 32L56 34Q64 38 58 45L52 50Q46 54 38 50 24 44 18 34L8 20Q5 15 8 10Z" fill="#d9813a" /><path d="M9 19 18 34Q24 44 38 50 46 54 52 50L58 45Q59 43 59 41 50 46 40 43 28 38 21 28L8 11Q6 15 9 19Z" fill="#a9561f" /><path d="M13 15 19 11M17 21 24 16M45 45 48 36M51 44 54 38" stroke="#fff0cc" strokeWidth="3" strokeLinecap="round" /></>
const BALL = <><circle cx="32" cy="32" r="25" fill="#ff5a7a" /><path d="M32 7a25 25 0 0 1 22 13Q38 26 28 56 10 52 7.500 36 12 14 32 7Z" fill="#ffc93c" /><path d="M32 7Q12 14 7.500 36 7 28 10 21 17 9 32 7ZM54 20Q38 26 28 56.700 40 59 49 50 59 40 56.500 27Z" fill="#38b6e8" /><path d="M56.500 27A25 25 0 0 1 14 49q18 8 32-5 8-8 10.500-17Z" fill="#1d1a22" opacity=".16" /><ellipse cx="21" cy="19" rx="6" ry="4" transform="rotate(-36 21 19)" fill="#fff" opacity=".9" /></>
const ROCKET = <><path d="M30 46 24 62M34 46v14" stroke="#c9a26a" strokeWidth="3" strokeLinecap="round" /><path d="M20 20H44V48H20Z" fill="#e0384e" /><path d="M36 20H44V48H36Z" fill="#b02238" /><path d="M20 27 44 21V28L20 34ZM20 41 44 35V42L20 48Z" fill="#ffd45e" /><path d="M32 2 48 21H16Z" fill="#3f7fd0" /><path d="M32 2 48 21H34Z" fill="#2b5fa6" />{star(54, 12, 7, '#ffd23e', 'a')}{star(9, 34, 6, '#ff8fb0', 'b')}{star(56, 44, 5, '#7fd0f5', 'c')}</>

/** 邀请飞到对方头顶，停在那里等着 */
const bubble = (art: ReactNode) => <><circle cx="50" cy="48" r="40" fill="#fff" stroke="#1d1a22" strokeWidth="3" /><path d="M42 85 50 98 58 85Z" fill="#fff" stroke="#1d1a22" strokeWidth="3" strokeLinejoin="round" /><path d="M41 82h18v5H41Z" fill="#fff" /><g transform="translate(20 17) scale(.94)">{art}</g></>

export type SpecialGift = 'frog' | 'shrink' | 'bighead' | 'ball' | 'boomerang' | 'fireworks' | 'meteor' | 'ducks' | 'highfive' | 'cheers' | 'duel'
export const SPECIAL_ICONS: Record<SpecialGift, ReactNode> = {
  frog: potion('#6cc04a', '#2f7a34', '#c9f2a8', <><circle cx="25" cy="40" r="4.500" fill="#d8f7b8" /><circle cx="39" cy="40" r="4.500" fill="#d8f7b8" /><circle cx="25" cy="40.500" r="2" fill="#1f3d1c" /><circle cx="39" cy="40.500" r="2" fill="#1f3d1c" /><path d="M24 48q8 5 16 0" stroke="#1f3d1c" strokeWidth="2.200" fill="none" strokeLinecap="round" /></>),
  shrink: potion('#58b4ee', '#2a6fb0', '#cdeaff', <path d="M20 41 28 46 20 51M44 41 36 46 44 51" stroke="#fff" strokeWidth="3.600" fill="none" strokeLinecap="round" strokeLinejoin="round" />),
  bighead: potion('#ffa23a', '#cf6418', '#ffe3b8', <path d="M24 46h16M27 41 21 46 27 51M37 41 43 46 37 51" stroke="#fff" strokeWidth="3.600" fill="none" strokeLinecap="round" strokeLinejoin="round" />),
  ball: BALL, boomerang: BOOMERANG, fireworks: ROCKET, meteor: ROCK, ducks: DUCK, highfive: FIVE, cheers: MUG, duel: GLOVE,
}
export const SPECIAL_HITS: Record<SpecialGift, ReactNode> = {
  frog: puff('#8fd46a', '#4c9a3e', '#d3f5b4'), shrink: puff('#8accf5', '#4a92cf', '#dff2ff'), bighead: puff('#ffbf6a', '#e0852c', '#ffe9c8'),
  ball: bump('#38b6e8', '#fff'), boomerang: bump('#ffc93c', '#fff6cf'),
  fireworks: <>{ring(12, (a, i) => <path key={i} d={`M${50 + Math.cos(a) * 14} ${50 + Math.sin(a) * 14}L${50 + Math.cos(a) * 44} ${50 + Math.sin(a) * 44}`} stroke={['#f0506e', '#ffb81f', '#38b6e8'][i % 3]} strokeWidth="5" strokeLinecap="round" />)}{star(50, 50, 12, '#fff')}</>,
  meteor: <><g fill="#5b4d49">{ring(9, (a, i) => <circle key={i} cx={50 + Math.cos(a) * 40} cy={56 + Math.sin(a) * 30} r={9 + (i % 3) * 3} />)}</g>{bump('#ff5a1f', '#ffc93c')}<g transform="translate(26 26) scale(.76)"><circle cx="32" cy="32" r="20" fill="#6b5a55" /><path d="M52 32a20 20 0 0 1-37 10q16 6 27-4 7-7 6-17 4 5 4 11Z" fill="#463a38" /><circle cx="26" cy="27" r="5" fill="#463a38" /><circle cx="39" cy="35" r="3.600" fill="#463a38" /><path d="M16 24q4-8 13-10" stroke="#ff9a4a" strokeWidth="4" fill="none" strokeLinecap="round" /></g></>,
  ducks: <><g transform="translate(18 26)">{DUCK}</g>{star(14, 20, 8, '#ffe27a', 'a')}{star(88, 26, 7, '#ffe27a', 'b')}</>,
  highfive: bubble(FIVE), cheers: bubble(MUG), duel: bubble(GLOVE),
}
