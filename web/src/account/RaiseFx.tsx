// 举手特效：投票时举着手，手里举着装扮里选的那一样（look.ts 的 raise），手放下才没。只占头的左边，不挡脸、名字，头顶上那块举手的牌子盖在它上面。
// 都按手心是 0,0 画，往上是负的；手心在哪里跟着 lookMoves.css 的 mv-raise 走。怎么动在 raiseFx.css
import type { CSSProperties, ReactNode } from 'react'
import { Flame } from './lookEffectsMore'
import { many, Star4, v } from './lookEffectKit'
import { TALL } from './crowd'
import './lookEffects.css'
import './raiseFx.css'

const BLUE = ['#2f6bff', '#58c4ff', '#e2fbff']
const balloon = (f: string, g: string) => <><path d="M-4 27 0 20 4 27Z" fill={g} /><path d="M0-24C17-24 24-10 20 4 17 15 7 22 0 22-7 22-17 15-20 4-24-10-17-24 0-24Z" fill={f} /><path d="M12-18C22-10 22 6 12 15 8 19 4 21 0 22 7 22 17 15 20 4 23-7 20-15 12-18Z" fill={g} /><ellipse cx="-9" cy="-10" rx="4" ry="7" fill="#fff" opacity=".75" transform="rotate(24 -9 -10)" /></>
/** 柔一点的光晕：三层叠起来 */
const halo = (x: number, y: number, k: number, f: string) => <g transform={`translate(${x} ${y})`}><g className="rs-pulse" fill={f}><circle r={k} opacity=".14" /><circle r={k * 0.76} opacity=".18" /><circle r={k * 0.52} opacity=".26" /></g></g>
const BALLOONS: [number, number, string, string][] = [[-48, -66, '#4b8df0', '#2c68c4'], [-10, -90, '#ffc53d', '#dd9316'], [-38, -114, '#f0524f', '#c22f38']]

/** 手里的东西，跟着手轻轻晃 */
const HELD: Record<string, ReactNode> = {
  glow: <g transform="translate(-10 -22)">{halo(0, 0, 66, '#ffdf7a')}<g className="rs-turn">{many(8, (i) => <path key={i} transform={`rotate(${i * 45})`} d={`M-5-26 0-${i % 2 ? 46 : 60} 5-26Z`} fill="#ffd45e" />)}</g><circle r="22" fill="#fff" stroke="#ffcf4a" strokeWidth="5" /></g>,
  flag: <><path d="M4 30-10-112" stroke="#5a3218" strokeWidth="9" strokeLinecap="round" /><path d="M3 30-11-110" stroke="#c98f4e" strokeWidth="4" strokeLinecap="round" /><circle cx="-10" cy="-116" r="8" fill="#f0c558" stroke="#a8761c" strokeWidth="2.500" />
    <g transform="translate(-10 -104) scale(.76 .9)"><g className="rs-flap"><path d="M0 0C-18-12-34 10-56-4-66-10-74-8-82-4L-72 22-76 52C-64 44-54 46-46 52-28 62-16 42 5 52Z" fill="#d8323f" stroke="#8c1724" strokeWidth="3.500" strokeLinejoin="round" /><path d="M0 0C-18-12-34 10-56-4L-52 12C-34 22-18 4 2 14Z" fill="#f2676b" /><g transform="translate(-37 27)"><Star4 r={18} f="#ffe28a" /></g></g></g></>,
  balloon: <>{BALLOONS.map(([x, y]) => <path key={x} d={`M0 4C${x * 0.2} ${y * 0.3} ${x} ${y * 0.4} ${x} ${y + 26}`} stroke="#fff" strokeWidth="3" fill="none" opacity=".9" />)}{BALLOONS.map(([x, y, f, g], i) => <g key={x} transform={`translate(${x} ${y}) scale(1.16)`}><g className="rs-float" style={v({ '--i': i })}>{balloon(f, g)}</g></g>)}</>,
  torch: <>{halo(-8, -76, 70, '#ffa33a')}<path d="M10 34-2-42H-16L0 36Z" fill="#7a4a26" stroke="#4a2a14" strokeWidth="3" strokeLinejoin="round" /><path d="M-26-54H8L2-34H-20Z" fill="#c8983a" stroke="#7d5614" strokeWidth="3" strokeLinejoin="round" /><path d="M-26-54H8L6-47H-24Z" fill="#f6d77c" /><g transform="translate(-9 -50)"><g className="rs-flame"><Flame k={1.55} /></g></g></>,
  wisp: <g transform="translate(-10 -14)">{halo(0, -40, 72, '#4fa8ff')}<g transform="translate(0 -4)"><g className="rs-flame"><Flame k={1.7} f={BLUE} /></g></g><g fill="#10224e"><ellipse cx="-7" cy="-27" rx="4.500" ry="6.500" /><ellipse cx="9" cy="-27" rx="4.500" ry="6.500" /><ellipse cx="1" cy="-13" rx="4" ry="5" /></g></g>,
  sword: <><g transform="rotate(-9)"><g className="rs-pulse" fill="#ffe9a0"><ellipse cy="-96" rx="46" ry="102" opacity=".22" /><ellipse cy="-96" rx="30" ry="90" opacity=".38" /></g><path d="M0-172 14-150V-26H-14V-150Z" fill="#eef4fb" stroke="#7f8ea3" strokeWidth="3" strokeLinejoin="round" /><path d="M0-172 14-150V-26H0Z" fill="#c3d0e0" /><path d="M0-148V-34" stroke="#ffd45e" strokeWidth="5" strokeLinecap="round" /><path d="M-38-30C-30-24-22-24-14-30H14C22-24 30-24 38-30L34-12C20-4-20-4-34-12Z" fill="#f0c558" stroke="#9c6b16" strokeWidth="3" strokeLinejoin="round" /><circle cy="-20" r="7" fill="#e0313c" stroke="#fff3c0" strokeWidth="2.500" /><path d="M-5-8H5V22H-5Z" fill="#6b3a1c" /><circle cy="27" r="8" fill="#f0c558" stroke="#9c6b16" strokeWidth="2.500" /><path className="rs-shine" d="M-14-60 14-76V-62L-14-46Z" fill="#fff" /></g></>,
  sparkler: <><path d="M6 30-14-66" stroke="#4a4652" strokeWidth="6" strokeLinecap="round" />{halo(-15, -72, 62, '#ffe08a')}</>,
}
/** 会飞散的，不跟着手晃 */
const LOOSE: Record<string, ReactNode> = {
  glow: many(6, (i) => <g key={i} transform={`translate(${[-34, 26, -12, 40, -44, 8][i]} ${[-20, -34, -50, 0, 16, -62][i]})`}><g className="rs-rise" style={v({ '--i': i })}><Star4 r={i % 2 ? 8 : 12} f={i % 2 ? '#fff' : '#ffe58a'} /></g></g>),
  torch: many(6, (i) => <g key={i} transform={`translate(${[-26, 12, -8, 24, -38, 4][i]} ${[-104, -98, -130, -70, -72, -116][i]})`}><circle className="rs-rise" style={v({ '--i': i })} r={i % 2 ? 4 : 5.5} fill={i % 2 ? '#ffd45e' : '#ff8a2e'} /></g>),
  wisp: many(3, (i) => <g key={i} transform={`translate(${[-46, 34, -22][i]} ${[-18, -58, -96][i]})`}><g className="rs-float" style={v({ '--i': i })}><Flame k={0.5} f={BLUE} /></g></g>),
  sword: <>{many(7, (i) => <g key={i} transform={`translate(${[-46, 12, -30, 30, -58, -8, 20][i]} ${[-60, -120, -140, -70, -104, -186, -20][i]})`}><g className="rs-glint" style={v({ '--i': i })}><Star4 r={i % 2 ? 10 : 15} f={i % 2 ? '#ffe58a' : '#fff'} /></g></g>)}</>,
  sparkler: <g transform="translate(-15 -72)">{many(14, (i) => <g key={i} transform={`rotate(${i * 25.7 + 8})`}><g className="rs-spit" style={v({ '--i': (i * 5) % 14 })}><path d={`M0-10V-${i % 2 ? 40 : 54}`} stroke={['#fff6d2', '#ffc53d', '#ff8fb4', '#8fe3ff'][i % 4]} strokeWidth="4.500" strokeLinecap="round" /><g transform={`translate(0 -${i % 2 ? 46 : 62})`}><Star4 r={8} f={['#fff', '#ffe58a', '#ffc2d8', '#d2f4ff'][i % 4]} /></g></g></g>)}<circle r="10" fill="#fff" /></g>,
}
/** 脚下的 */
const GROUND: Record<string, ReactNode> = {
  sword: <g transform="translate(100 246)"><ellipse className="rs-ring" rx="96" ry="19" fill="none" stroke="#ffd45e" strokeWidth="6" /><ellipse className="rs-ring" style={v({ '--i': 1 })} rx="96" ry="19" fill="none" stroke="#fff3c0" strokeWidth="4" /><ellipse rx="86" ry="16" fill="#ffe9a8" opacity=".55" /></g>,
}
const sheet = (size: number): CSSProperties => ({ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' as const, width: size, height: size * TALL })

/** 举着手的人。没有背饰时东西画在人后面，手握在外面；有翅膀这类背饰会把它挡住，改画在前面 */
export function Raised({ id, size, pixel, front, children }: { id: string; size: number; pixel?: boolean; front?: boolean; children: ReactNode }) {
  const at = pixel ? 'translate(42 98)' : 'translate(36 84)'
  const draw = (what: ReactNode) => <svg aria-hidden className="ef rs" viewBox="0 -26 200 286" style={sheet(size)}>{what}</svg>, held = <g transform={at}><g className="rs-in"><g className="rs-sway">{HELD[id]}</g>{LOOSE[id]}</g></g>
  return (
    <span style={{ position: 'relative', display: 'block', width: size, height: size * TALL }}>
      {HELD[id] ? draw(<>{GROUND[id]}{front ? null : held}</>) : null}
      <span style={{ position: 'relative', display: 'block' }}>{children}</span>
      {HELD[id] && front ? draw(held) : null}
    </span>
  )
}

/** 小图里的样子：那样东西本身，不动 */
const BOXES: Record<string, string> = { glow: '-82 -94 144 144', flag: '-104 -136 172 172', balloon: '-116 -156 178 178', torch: '-94 -140 176 176', wisp: '-76 -118 152 152', sword: '-130 -206 244 244', sparkler: '-92 -148 156 156' }
export function RaiseIcon({ id, size }: { id: string; size: number }) {
  return (
    <svg aria-hidden className="ef rs rs-still" viewBox={BOXES[id] ?? '0 0 24 24'} width={size} height={size}>
      {HELD[id] ? <>{HELD[id]}{LOOSE[id]}</> : <path d="M8 13V6.500a1.500 1.500 0 0 1 3 0V11m0-6.500a1.500 1.500 0 0 1 3 0V11m0-5a1.500 1.500 0 0 1 3 0v8a6 6 0 0 1-6 6c-2.500 0-4-1-5.200-3L4.300 13.500a1.500 1.500 0 0 1 2.500-1.600L8 13.500" fill="none" stroke="#fff" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" opacity=".75" />}
    </svg>
  )
}
