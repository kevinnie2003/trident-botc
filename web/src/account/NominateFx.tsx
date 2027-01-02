// 提名特效、被提名特效：两个人各自在装扮里选的（look.ts 的 accuse、accused），打中以后一直演到开始投票（用户 2027-01-02 要持续的，不要一下子就没），不挡脸和名字。
// 提名特效从提名的人手里飞到对方身上；被提名特效画在被提名的人那块画布里（x 0 到 200，y -26 到 260，脚在 244）。怎么动在 nominateFx.css
import type { CSSProperties, ReactNode } from 'react'
import { Flame } from './lookEffectsMore'
import { many, Puff, spread, Star4, v } from './lookEffectKit'
import { TALL } from './crowd'
import './lookEffects.css'
import './nominateFx.css'

/** 走过来以后多少毫秒出手、多少毫秒打中 */
export const NOM_GO = 600
export const NOM_HIT = 1100
/** 被提名也不慌的几样：按着胸口，不吓一跳 */
export const CALM = new Set(['shield', 'throne'])

// ---- 提名特效：W 是从手到对方身上有多远，高 0 是胸口 ----
const crow = <><path d="M-34 4-52-4-50 4-58 8-34 12Z" fill="#15111f" /><path d="M-38 6C-26-8 0-12 16-6 20-14 32-14 36-5L50 0 36 4C30 14-10 20-38 6Z" fill="#241c33" /><path d="M36-5 52 0 36 3Z" fill="#e0a63a" /><circle cx="29" cy="-5" r="3" fill="#ff3b4e" /><g className="nm-wing"><path d="M14-2C4-30-14-46-38-52-34-44-36-40-44-38-34-32-34-28-40-24-28-20-24-10-20 2Z" fill="#37294f" /><path d="M8-2C0-20-12-32-28-38-24-26-20-12-14 2Z" fill="#4d3a6e" /></g></>
const feather = (i: number) => <path d="M0-16C7-8 6 8 0 16-6 8-7-8 0-16Z" fill={i % 2 ? '#241c33' : '#4d3a6e'} />
const arrow = <><path d="M-150 0H-20" stroke="#fff" strokeWidth="14" strokeLinecap="round" opacity=".35" /><path d="M-96 0H-6" stroke="#8a5a2c" strokeWidth="7" strokeLinecap="round" /><path d="M-96-1H-6" stroke="#c98f4e" strokeWidth="2.500" /><path d="M8 0-22-15-14 0-22 15Z" fill="#dfe6ee" stroke="#5f6b7a" strokeWidth="2.500" strokeLinejoin="round" /><path d="M-62 0-78-15H-108L-94 0-108 15H-78Z" fill="#c8283c" /><path d="M-62 0H-94L-108-15H-78Z" fill="#ee5a66" /></>
const writ = <><path d="M-40-50H40V44q-10 8-20 0t-20 0-20 0-20 0Z" fill="#f7ecd0" stroke="#b99a5e" strokeWidth="3" strokeLinejoin="round" /><path d="M-46-58H46V-44H-46Z" fill="#e2c88c" stroke="#b99a5e" strokeWidth="3" strokeLinejoin="round" /><path d="M-26-28H26M-26-15H26M-26-2H8" stroke="#8a7450" strokeWidth="4.500" strokeLinecap="round" /><path d="M14 30 6 54 18 48 26 58 30 32Z" fill="#9c1d30" /><path d="M20 6 27 10 35 10 36 18 41 24 36 30 35 38 27 38 20 42 13 38 5 38 4 30-1 24 4 18 5 10 13 10Z" fill="#c8283c" /><path d="M20 14 23 21 30 22 25 27 26 34 20 30 14 34 15 27 10 22 17 21Z" fill="#ffd9a0" /></>
/** 法槌：手柄从提名的人手里伸过去，槌头在 L */
const gavel = (L: number) => <><path d={`M4-7H${L - 20}V7H4Q-6 0 4-7Z`} fill="#6e3f1e" /><path d={`M4-6H${L - 20}V-2H2Z`} fill="#a3672f" /><path d={`M${L - 30}-46H${L + 30}V46H${L - 30}Z`} fill="#7c4722" /><path d={`M${L - 30}-46H${L - 10}V46H${L - 30}Z`} fill="#a3672f" /><g fill="#f0c558"><path d={`M${L - 36}-54H${L + 36}V-38H${L - 36}ZM${L - 36} 38H${L + 36}V54H${L - 36}Z`} /><path d={`M${L - 31}-10H${L + 31}V10H${L - 31}Z`} /></g><path d={`M${L - 36}-54H${L - 16}V-38H${L - 36}ZM${L - 36} 38H${L - 16}V54H${L - 36}Z`} fill="#fff0b4" /></>
/** 一张牌：四种花样轮着来 */
const card = (i: number) => { const dark = i % 2 === 1, f = dark ? '#f0c558' : '#2b2140'; return <><rect x="-23" y="-34" width="46" height="68" rx="6" fill={dark ? '#3b2a63' : '#fbf1d8'} stroke="#c9962f" strokeWidth="3" /><rect x="-17" y="-28" width="34" height="56" rx="3" fill="none" stroke={dark ? '#a98be0' : '#d9b866'} strokeWidth="2" />
  {[<Star4 key="s" r={17} f="#c8283c" />, <path key="m" d="M5-16A16 16 0 1 0 14 6 13 13 0 0 1 5-16Z" fill={f} />, <path key="h" d="M0 15C-22-1-14-17-5-15-2-14 0-11 0-9 0-11 2-14 5-15 14-17 22-1 0 15Z" fill="#c8283c" />, <g key="o">{many(8, (k) => <path key={k} transform={`rotate(${k * 45})`} d="M-3-11 0-19 3-11Z" fill={f} />)}<circle r="9" fill={f} /></g>][i % 4]}</> }
const WAVE = `M-8 6${Array.from({ length: 7 }, (_, i) => `q-22 ${i % 2 ? -34 : 34} -44 0`).join('')}`
const dragon = <><g fill="none" strokeLinecap="round"><path d={WAVE} stroke="#d3301a" strokeWidth="42" /><path d={WAVE} stroke="#ff7a2a" strokeWidth="28" /><path d={WAVE} stroke="#ffd45e" strokeWidth="10" /></g>
  {many(7, (i) => <g key={i} transform={`translate(${-28 - i * 42} ${i % 2 ? -14 : 2}) rotate(-70)`}><g className="ef-flick" style={v({ '--i': i })}><Flame k={0.9} /></g></g>)}
  <path d="M-6-20C-22-44-44-54-62-54-52-46-48-38-44-28ZM8-24C2-46-10-62-26-70-20-56-20-44-16-30Z" fill="#ffd45e" stroke="#b9461a" strokeWidth="2.500" strokeLinejoin="round" />
  <path d="M-30-18C-14-34 14-32 32-20L66-14C74-10 74-2 66 0L34 4 62 12C60 24 44 30 26 28 0 32-28 24-32 6Z" fill="#d3301a" /><path d="M-22-14C-8-26 12-24 28-14L60-9 30-4C12 0-12 2-24 0Z" fill="#ff7a2a" /><path d="M36 3 42 13 48 4 53 12 58 2ZM34 14 39 6 45 14Z" fill="#fff" /><path d="M2-15 22-12 12-3Z" fill="#fff6c8" /><circle cx="13" cy="-9.500" r="3" fill="#3a0c08" /><path d="M66-12C80-26 96-20 104-30M64-4C80 0 90-6 102 0" stroke="#ffd45e" strokeWidth="3.500" fill="none" strokeLinecap="round" /></>

const fly = (to: number, d: number, children: ReactNode, cls = '') => <g className={`nm-fly ${cls}`} style={v({ '--go': `${to}px`, '--d': `${d}s` })}>{children}</g>
/** 打中时溅开的 */
const burst = (x: number, n: number, r: number, piece: (i: number) => ReactNode) => many(n, (i) => <g key={`b${i}`} transform={`translate(${x} 0)`}><g className="nm-burst" style={v(spread(i, n, r))}>{piece(i)}</g></g>)

/** 隔一会儿再溅一次的 */
const again = (x: number, n: number, r: number, piece: (i: number) => ReactNode) => many(n, (i) => <g key={`a${i}`} transform={`translate(${x} 0)`}><g className="nm-burst nm-again" style={v(spread(i, n, r))}>{piece(i)}</g></g>)
const star = (i: number) => <Star4 r={10} f={i % 2 ? '#ffe58a' : '#fff'} />

const STRIKES: Partial<Record<string, (W: number) => ReactNode>> = {
  beam: (W) => <>{fly(W, 0, <><path d="M-190 0-24-17 8 0-24 17Z" fill="#fff6d2" opacity=".7" /><path d="M-130 0-20-9 6 0-20 9Z" fill="#fff" /></>, 'nm-fast')}{burst(W, 7, 62, () => <Star4 r={9} f="#fff3b8" />)}
    <g className="nm-stay"><g className="nm-pulse"><path d={`M0-3 ${W}-15Q${W + 16} 0 ${W} 15L0 3Z`} fill="#ffe28a" opacity=".6" /><path d={`M0-1.500 ${W}-7Q${W + 8} 0 ${W} 7L0 1.500Z`} fill="#fffbe8" /></g><g transform={`translate(${W} 0)`}><g className="nm-spin"><Star4 r={30} f="#fff3b8" /></g></g></g>{many(4, (i) => <g key={i} className="nm-flow" style={v({ '--go': `${W}px`, '--i': i })}><Star4 r={9} f="#fff" /></g>)}</>,
  arrow: (W) => <>{fly(W, 0, arrow, 'nm-fast')}{burst(W, 9, 76, star)}{[0, -26, 24].map((y, i) => <g key={y} transform={`translate(0 ${y}) scale(${i ? 0.8 : 1})`}><g className="nm-volley" style={v({ '--go': `${W / (i ? 0.8 : 1)}px`, '--i': i })}>{arrow}</g></g>)}{[0, 1, 2].map((k) => <g key={k} style={v({ '--k': k })}>{again(W, 7, 66, star)}</g>)}</>,
  writ: (W) => <><g className="nm-fly nm-land" style={v({ '--go': `${W}px`, '--rest': `${W * 0.5}px`, '--d': '0s' })}><g className="nm-tumble"><g className="nm-bob"><circle className="nm-pulse" r="76" fill="#fff3c0" opacity=".4" />{writ}</g></g></g>{burst(W, 8, 84, (i) => <path d="M-9-6H7L10 6H-7Z" fill={i % 3 ? '#f7ecd0' : '#c8283c'} />)}{many(5, (i) => <g key={i} transform={`translate(${W * 0.5 + (i - 2) * 30} 56)`}><g className="nm-mote" style={v({ '--i': i })}><Star4 r={8} f="#ffe58a" /></g></g>)}</>,
  gavel: (W) => <><g className="nm-gavel"><g className="nm-pound">{gavel(W - 22)}</g></g><g transform={`translate(${W - 22} 62)`}><g className="nm-stay nm-soon"><path d="M-46-6H46L54 14H-54Z" fill="#5a3218" stroke="#f0c558" strokeWidth="3" /></g>{['nm-shock', 'nm-shock nm-shock2', 'nm-shock nm-again'].map((c, i) => <ellipse key={c} className={c} rx="70" ry="17" fill="none" stroke={i === 1 ? '#f0c558' : '#fff3c0'} strokeWidth="7" />)}</g><g transform="translate(-22 52)">{burst(W, 10, 96, star)}{again(W, 8, 84, star)}</g></>,
  crows: (W) => <>{many(15, (i) => <g key={i} transform={`translate(-30 ${[-10, -58, 34, -96, 8, -36, 60, -76, 22, -118, -4, 46, -50, -20, 74][i]}) scale(${[1.1, 0.8, 0.95, 0.7, 1, 0.85, 0.75, 0.9, 1.15, 0.65, 0.8, 0.9, 1, 0.75, 0.7][i]})`}>{fly((W + 170) / 0.85, i * 0.055 - 0.12, crow, 'nm-crow')}</g>)}{burst(W, 9, 110, feather)}
    {many(6, (i) => <g key={`l${i}`} transform={`translate(-30 ${[0, 40, -14, 64, 24, 50][i]}) scale(${[0.9, 0.7, 0.75, 0.8, 0.65, 0.95][i]})`}><g className="nm-stream" style={v({ '--go': `${(W + 190) / 0.8}px`, '--i': i })}>{crow}</g></g>)}
    {many(4, (i) => <g key={`c${i}`} transform={`translate(${W + 42} ${-158 - (i % 2) * 24})`}><g className="nm-circle" style={v({ '--i': i })}><g transform={`scale(${0.72 - (i % 3) * 0.1})`}>{crow}</g></g></g>)}{many(4, (i) => <g key={`f${i}`} transform={`translate(${W - 20 + i * 42} -130)`}><g className="nm-shed" style={v({ '--i': i })}>{feather(i)}</g></g>)}</>,
  cards: (W) => <>{many(8, (i) => <g key={i} transform={`translate(0 ${[-6, -54, 30, -84, 52, -26, 12, -68][i]}) scale(.8)`}>{fly(W / 0.8, i * 0.05 - 0.15, <g className="nm-whirl">{card(i)}</g>)}</g>)}{burst(W, 10, 110, (i) => <g transform="scale(.42)">{card(i)}</g>)}
    {many(5, (i) => <g key={`l${i}`} transform={`translate(0 ${[-4, 34, -38, 14, -20][i]}) scale(.72)`}><g className="nm-stream" style={v({ '--go': `${(W + 10) / 0.72}px`, '--i': i * 1.2 })}><g className="nm-whirl">{card(i + 1)}</g></g></g>)}
    <g className="nm-stay"><g transform="translate(16 10)"><g className="nm-bob">{many(4, (i) => <g key={i} transform={`rotate(${-36 + i * 24}) translate(0 -34) scale(.82)`}>{card(i)}</g>)}</g></g></g></>,
  dragon: (W) => <><svg x="0" y="-300" width={W + 400} height="600" viewBox={`0 -300 ${W + 400} 600`} style={{ overflow: 'hidden' }}><g className="nm-emerge" style={v({ '--go': `${W + 40}px`, '--rest': `${W * 0.5}px` })}><g className="nm-lunge"><g className="nm-breath">{many(6, (i) => <g key={i} transform={`translate(${78 + i * 11} ${-2 + (i % 2 ? 9 : -9)}) rotate(90)`}><g className="ef-flick" style={v({ '--i': i })}><Flame k={0.7 + i * 0.12} /></g></g>)}</g>{dragon}</g></g></svg>
    <g className="nm-stay nm-soon">{[[15, 52, '#d3301a'], [11, 43, '#ff7a2a'], [6, 33, '#ffe07a']].map(([rx, ry, f]) => <ellipse key={f} rx={rx} ry={ry} fill={String(f)} />)}{many(5, (i) => <g key={i} transform={`translate(${i % 2 ? 7 : -7} ${-34 + i * 20})`}><g className="ef-flick" style={v({ '--i': i })}><Flame k={0.7} /></g></g>)}</g>{burst(W, 12, 112, (i) => <Flame k={0.8 + (i % 3) * 0.3} />)}</>,
}
/** 从提名的人手里到对方身上。left、width 是起点和距离，size 是人画多大 */
export function Strike({ id, size, left, width, done }: { id: string; size: number; left: number; width: number; /** 早就打中了，直接从后面持续的那段演 */ done?: boolean }) {
  const draw = STRIKES[id], W = Math.round((width / size) * 200)
  // 光和箭左边裁掉：从指尖冒出来，不从提名的人身上穿过去
  return draw && W > 8 ? <svg aria-hidden className={`ef nm-strike nm-s-${id}`} viewBox={`0 -100 ${W} 200`} width={width} height={size} style={{ position: 'absolute', left, top: size * 0.36, overflow: 'visible', pointerEvents: 'none', zIndex: 2, ...(done ? { '--n': '-60s' } : null), ...(id !== 'beam' && id !== 'arrow' ? null : { clipPath: 'inset(-300px -300px -300px 0)' }) } as CSSProperties}>{draw(W)}</svg> : null
}
/** 小图里的样子：那样东西本身 */
export function StrikeIcon({ id, size }: { id: string; size: number }) {
  const art: Record<string, [string, ReactNode]> = {
    none: ['-60 -60 120 120', <path key="n" d="M-34 0H30M8-22 32 0 8 22" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity=".75" />],
    beam: ['-130 -70 150 140', <g key="b" transform="rotate(-18 -50 0)"><path d="M-130 0-24-20 8 0-24 20Z" fill="#fff6d2" opacity=".75" /><path d="M-100 0-20-10 6 0-20 10Z" fill="#fff" /><Star4 r={26} f="#fff3b8" /></g>],
    arrow: ['-112 -66 126 132', <g key="a" transform="rotate(-28 -48 0)">{arrow}</g>],
    writ: ['-74 -76 148 148', <g key="w" transform="rotate(-9)">{writ}</g>],
    gavel: ['-10 -90 190 180', <g key="g" transform="rotate(-24 85 0)">{gavel(120)}</g>],
    crows: ['-76 -82 152 152', <g key="c"><g transform="translate(-4 20) scale(1.15)">{crow}</g><g transform="translate(26 -44) scale(.55)">{crow}</g><g transform="translate(-44 -46) scale(.42)">{crow}</g></g>],
    cards: ['-84 -98 168 168', <g key="k">{many(4, (i) => <g key={i} transform={`translate(0 52) rotate(${-39 + i * 26}) translate(0 -72)`}>{card(i)}</g>)}</g>],
    dragon: ['-112 -110 226 190', <g key="d" transform="rotate(-10)">{dragon}</g>],
  }
  const [box, draw] = art[id] ?? art.none
  return <svg aria-hidden className="ef" viewBox={box} width={size} height={size}>{draw}</svg>
}

// ---- 被提名特效 ----
/** 从地里伸出来的鬼手，手腕在 0,0 下面 */
const hand = (f: string, g: string) => <><path d="M-11 120C-16 70-12 30-10 4H10C14 30 16 70 13 120Z" fill={f} /><path d="M-10 6C-22-2-28-14-32-28-34-36-26-38-23-31L-15-15C-18-32-20-44-19-56-18-64-9-63-9-56L-5-24C-4-40-2-54 2-65 5-72 13-69 12-62L9-24C14-36 18-46 24-54 29-60 35-55 32-48L20-14C26-18 31-21 36-22 42-22 42-15 37-12 26-6 20 2 10 8Z" fill={f} /><path d="M-4 120C-6 70-4 36-2 8 2-2 8-4 12-6 8 20 10 70 13 120Z" fill={g} opacity=".55" /></>
const arm = (x: number, y: number, k: number, r: number, i: number, f = '#5a3a86', g = '#2c1a48') => <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`}><g className="nm-grow" style={v({ '--i': i })}><g className="nm-sway" style={v({ '--i': i })}>{hand(f, g)}</g></g></g>
const bar = (x: number, f: string, w: number) => <path key={x} d={`M${x} -18V238`} stroke={f} strokeWidth={w} strokeLinecap="round" />
const finial = (x: number) => <g key={x} transform={`translate(${x} -34)`}><circle r="11" fill="#f0c558" /><circle cx="-3" cy="-3" r="4" fill="#fff3c0" /><path d="M0-26 6-10H-6Z" fill="#f0c558" /></g>

/** 蛛网：十根骨架、几圈往里弯的丝 */
const web = (() => { const at = (k: number, r: number) => { const a = (k * Math.PI) / 5 + 0.2; return [Math.cos(a) * r, Math.sin(a) * r].map((n) => n.toFixed(1)).join(' ') }
  return `${Array.from({ length: 10 }, (_, k) => `M0 0L${at(k, 158)}`).join('')}${[34, 64, 96, 130].map((r) => `M${at(0, r)}${Array.from({ length: 10 }, (_, k) => `Q${at(k + 0.5, r * 0.8)} ${at(k + 1, r)}`).join('')}`).join('')}` })()
const leg = (d: string) => <><path d={d} /><path d={d} transform="scale(-1 1)" /></>
const spider = <><g fill="none" stroke="#1b1426" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">{leg('M8-6 26-20 34-4')}{leg('M9-1 31-8 42 10')}{leg('M9 5 30 6 38 26')}{leg('M7 10 22 20 24 40')}</g><ellipse cy="14" rx="17" ry="20" fill="#2e2142" /><path d="M0 4 7 14 0 24-7 14Z" fill="#e0313c" /><circle cy="-9" r="12" fill="#1b1426" /><circle cx="-5" cy="-11" r="3.500" fill="#ff5a5a" /><circle cx="5" cy="-11" r="3.500" fill="#ff5a5a" /></>

const BACK: Record<string, ReactNode> = {
  web: <g transform="translate(100 96)"><g className="nm-spun"><circle r="150" fill="#1b1426" opacity=".2" /><path d={web} fill="none" stroke="#1b1426" strokeWidth="7" strokeLinejoin="round" opacity=".3" /><path d={web} fill="none" stroke="#fff" strokeWidth="3.500" strokeLinejoin="round" /></g></g>,
  spot: <g className="nm-drop"><g className="nm-sweep"><path d="M76-150H124L190 238Q100 270 10 238Z" fill="#fff6d2" opacity=".34" /><path d="M84-150H116L164 238Q100 258 36 238Z" fill="#fff6d2" opacity=".4" /></g><ellipse cx="100" cy="242" rx="90" ry="20" fill="#fff6d2" opacity=".85" /><ellipse className="nm-ring" cx="100" cy="242" rx="90" ry="20" fill="none" stroke="#fff" strokeWidth="7" /></g>,
  rain: <g className="nm-in"><ellipse cx="100" cy="246" rx="84" ry="16" fill="#4a6a92" opacity=".65" />{many(3, (i) => <ellipse key={i} className="nm-ripple" style={v({ '--i': i })} cx={[60, 138, 100][i]} cy={[246, 244, 252][i]} rx="28" ry="6" fill="none" stroke="#cfe4fa" strokeWidth="3" />)}</g>,
  cage: <g className="nm-cage"><g className="nm-rattle"><ellipse cx="100" cy="238" rx="94" ry="17" fill="#23202b" />{[40, 72, 100, 128, 160].map((x) => bar(x, '#3a3644', 6))}</g></g>,
  shield: <g className="nm-in"><circle cx="100" cy="122" r="132" fill="#ffe28a" opacity=".16" /><ellipse cx="100" cy="246" rx="96" ry="19" fill="#ffe9a8" opacity=".6" /></g>,
  hands: <g><g className="nm-in"><ellipse cx="100" cy="246" rx="112" ry="23" fill="#170b2a" /><ellipse cx="100" cy="246" rx="92" ry="17" fill="#3d1f6b" /><ellipse cx="100" cy="246" rx="66" ry="11" fill="#7c46c9" /></g>{arm(20, 104, 1.1, -14, 0)}{arm(180, 100, 1.1, 13, 1)}{arm(52, 54, 0.95, -8, 2, '#46306a')}{arm(150, 50, 0.95, 9, 3, '#46306a')}</g>,
  eye: <g transform="translate(100 22) scale(.7)"><g className="nm-in nm-settle"><circle r="150" fill="#1a0614" opacity=".34" />{many(12, (i) => <path key={i} className="nm-ray" style={v({ '--i': i })} transform={`rotate(${i * 30 + 15})`} d="M-9-92 0-168 9-92Z" fill="#8c1230" opacity=".7" />)}</g>
    <g className="nm-open"><path d="M-148 0C-92-84 92-84 148 0 92 84-92 84-148 0Z" fill="#180510" /><path d="M-132 0C-82-70 82-70 132 0 82 70-82 70-132 0Z" fill="#f6dccb" /><path d="M-132 0C-82-70 82-70 132 0 82-48-82-48-132 0Z" fill="#a33248" opacity=".55" /><path d="M-130 0q22-8 40-2M-112 14q18-8 34 0M130 0q-22-8-40-2M112 14q-18-8-34 0" stroke="#c8283c" strokeWidth="3" fill="none" /><g className="nm-look"><circle r="56" fill="#7a0f24" /><circle r="48" fill="#e0313c" /><circle r="36" fill="#ff8a3a" /><circle r="24" fill="#ffd45e" /><path d="M0-48C15-20 15 20 0 48-15 20-15-20 0-48Z" fill="#12030a" /><circle cx="-20" cy="-26" r="9" fill="#fff" opacity=".9" /></g></g></g>,
  throne: <g><g className="nm-in" transform="translate(100 70)">{many(12, (i) => <path key={i} className="nm-ray" style={v({ '--i': i })} transform={`rotate(${i * 30})`} d="M-16-60 0-176 16-60Z" fill="#ffd45e" opacity=".4" />)}<circle r="118" fill="#ffe28a" opacity=".3" /></g>
    <g className="nm-rise"><path d="M0 232H200V256H0ZM14 214H186V234H14Z" fill="#8f1f33" /><path d="M0 232H200V238H0ZM14 214H186V219H14Z" fill="#f0c558" /><path d="M16-30H184V216H16Z" fill="#b8862c" /><path d="M16-30C40-32 70-46 100-78 130-46 160-32 184-30V-6H16Z" fill="#f0c558" /><path d="M30-12H170V214H30Z" fill="#7a1428" /><path d="M30-12H170V4Q100 34 30 4Z" fill="#a8213c" />{many(9, (i) => <circle key={i} cx={[52, 100, 148, 52, 148, 52, 148, 52, 148][i]} cy={[30, 46, 30, 76, 76, 122, 122, 168, 168][i]} r="4" fill="#f0c558" />)}<path d="M100-62 112-44 100-26 88-44Z" fill="#e0313c" stroke="#fff3c0" strokeWidth="3" /><path d="M16-30H28V216H16ZM172-30H184V216H172Z" fill="#f0c558" /><path d="M16-30H20V216H16ZM172-30H176V216H172Z" fill="#fff3c0" />{[22, 178].map(finial)}<path d="M-6 130H30V146H-6ZM170 130H206V146H170ZM-2 146H12V216H-2ZM188 146H202V216H188Z" fill="#f0c558" /></g></g>,
}
const FRONT: Record<string, ReactNode> = {
  web: <><g className="nm-in" fill="none" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" opacity=".92"><path d="M28 168Q100 196 174 158M24 190Q96 214 178 184M36 214Q104 232 168 206M44 152Q74 196 60 236M152 148Q128 190 146 236" /></g><g transform="translate(196 -120)"><g className="nm-dangle"><path d="M0-60V104" stroke="#fff" strokeWidth="3" /><g transform="translate(0 122) scale(1.1)">{spider}</g></g></g>{many(5, (i) => <g key={i} transform={`translate(${[6, 190, 40, 120, 72][i]} ${[20, 96, -34, -44, 222][i]})`}><g className="nm-glint" style={v({ '--i': i })}><Star4 r={9} f="#fff" /></g></g>)}</>,
  spot: <g className="nm-alarm">{['M100-62V-30', 'M62-46 78-24', 'M138-46 122-24'].map((d, i) => <g key={d} fill="none" strokeLinecap="round"><path d={d} stroke="#fff" strokeWidth={i ? 17 : 21} /><path d={d} stroke="#1d1a22" strokeWidth={i ? 8 : 12} /></g>)}<circle cx="100" cy="-11" r="6.500" fill="#1d1a22" stroke="#fff" strokeWidth="9" paintOrder="stroke" /></g>,
  rain: <><g className="nm-in">{many(11, (i) => <path key={i} className="nm-rain" style={v({ '--i': (i * 7) % 11 })} d={`M${16 + i * 17}-22l-5 24`} stroke="#9fd0ff" strokeWidth="4.500" strokeLinecap="round" />)}</g><path className="nm-zap" d="M112-26 86 26 104 24 84 74 130 12 110 14 126-26Z" fill="#fff3a8" stroke="#ffd23a" strokeWidth="4" strokeLinejoin="round" /><g className="nm-cloud"><g transform="translate(100 -40)"><g transform="translate(0 8)"><Puff r={34} f="#3c4356" /></g><g transform="translate(-44 12)"><Puff r={24} f="#3c4356" /></g><g transform="translate(46 12)"><Puff r={24} f="#3c4356" /></g><Puff r={31} f="#5d6780" /><g transform="translate(-40 4)"><Puff r={20} f="#5d6780" /></g><g transform="translate(40 4)"><Puff r={20} f="#5d6780" /></g><path d="M-30-22q14-14 30-12" stroke="#8b97b3" strokeWidth="6" strokeLinecap="round" fill="none" /></g></g></>,
  cage: <><g className="nm-cage"><g className="nm-rattle">{[10, 56, 144, 190].map((x) => bar(x, '#6d6a7c', 8))}{[10, 56, 144, 190].map((x) => <path key={x} d={`M${x - 2}-16V236`} stroke="#b9b6c8" strokeWidth="2.500" />)}<path d="M6-14C14-54 60-70 100-72 140-70 186-54 194-14Q100 8 6-14Z" fill="#4b4758" /><path d="M6-14C14-54 60-70 100-72 84-58 74-34 72-4Q36-6 6-14Z" fill="#6d6a7c" /><path d="M6-14Q100 10 194-14V-4Q100 20 6-4Z" fill="#8b889b" /><path d="M6 232Q100 262 194 232V246Q100 276 6 246Z" fill="#6d6a7c" /><path d="M6 232Q100 262 194 232V236Q100 266 6 236Z" fill="#b9b6c8" /><circle cx="100" cy="-84" r="11" fill="none" stroke="#8b889b" strokeWidth="6" /></g></g>{many(8, (i) => <g key={i} transform="translate(100 246)"><g className="nm-dust" style={v({ '--x': `${(i - 3.5) * 32}px`, '--y': `${-8 - (i % 3) * 10}px` })}><Puff r={11} f="#e9e0d4" /></g></g>)}</>,
  shield: <><g className="nm-dome"><ellipse cx="100" cy="112" rx="116" ry="138" fill="#fff0b8" opacity=".13" /><ellipse cx="100" cy="112" rx="116" ry="138" fill="none" stroke="#ffd45e" strokeWidth="6" /><ellipse cx="100" cy="112" rx="107" ry="129" fill="none" stroke="#fff6d2" strokeWidth="2.500" /><path d="M18 52C32 14 62-10 92-16" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity=".85" /></g>
    <g className="nm-hex" fill="none" stroke="#fff3c0" strokeWidth="4">{many(7, (i) => { const a = (i * Math.PI) / 3, r = i === 6 ? 0 : 42; return <path key={i} transform={`translate(${14 + Math.cos(a + 0.52) * r} ${112 + Math.sin(a + 0.52) * r})`} d="M0-23 20-11.500V11.500L0 23-20 11.500V-11.500Z" fill="#ffe28a" fillOpacity=".4" /> })}</g>{many(8, (i) => <g key={`s${i}`} transform="translate(6 112)"><g className="nm-burst" style={v(spread(i, 8, 84))}><Star4 r={11} f={i % 2 ? '#ffd45e' : '#fff'} /></g></g>)}</>,
  hands: <>{arm(38, 200, 0.62, 24, 4, '#7650a8', '#3a2460')}{arm(164, 204, 0.62, -26, 5, '#7650a8', '#3a2460')}{arm(104, 222, 0.5, -4, 6, '#7650a8', '#3a2460')}{many(6, (i) => <g key={`m${i}`} transform={`translate(${20 + i * 32} 250)`}><g className="nm-mist" style={v({ '--i': i })}><Puff r={13} f="#9a6ae0" /></g></g>)}</>,
  eye: <>{many(7, (i) => <g key={i} transform={`translate(${[4, 196, 30, 172, 98, -14, 212][i]} ${[150, 140, 214, 208, 244, 82, 76][i]})`}><g className="nm-mist" style={v({ '--i': i })}><circle r="7" fill="#e0313c" /><circle r="3" fill="#ffd45e" /></g></g>)}</>,
  throne: <>{many(8, (i) => <g key={i} transform={`translate(${[0, 200, 30, 170, 8, 190, 100, 60][i]} ${[20, 8, -58, -52, 110, 104, -92, 236][i]})`}><g className="nm-glint" style={v({ '--i': i })}><Star4 r={13} f={i % 2 ? '#ffe58a' : '#fff'} /></g></g>)}</>,
}
/** 盖在被提名的人前后的一层。什么时候开始由外面的 --w 定 */
const Sheet = ({ size, children }: { size: number; children: ReactNode }) => (children ? <svg className="ef nm" width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>{children}</svg> : null)
/** 被提名的人：前后各一层特效，打中时跳一下。done 是早就打中了，直接从后面持续的那段演 */
export function Accused({ id, size, hit = NOM_HIT, done, children }: { id: string; size: number; hit?: number; done?: boolean; children: ReactNode }) {
  return (
    <span className={`nm-who nm-a-${id}`} style={{ position: 'relative', display: 'block', width: size, height: size * TALL, '--w': done ? '-60s' : `${hit}ms` } as CSSProperties}>
      <Sheet size={size}>{BACK[id]}</Sheet>
      <span className={id === 'none' || CALM.has(id) ? undefined : 'nm-jump'} style={{ position: 'relative', display: 'block' }}>{children}</span>
      <Sheet size={size}>{FRONT[id]}</Sheet>
    </span>
  )
}
