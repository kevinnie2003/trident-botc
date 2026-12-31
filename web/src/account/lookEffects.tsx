// 死亡特效、登场特效：玩家自己选的，盖在小人上面的一层画。死亡特效接在公开死因的动画后面，换的是变成幽灵那一步，
// 大家还是先看到处决、死亡、流放，特效跟死因、角色都没关系。有哪些、怎么解锁在 look.ts
import type { CSSProperties, ReactNode } from 'react'
import { TALL } from './crowd'
import './lookEffects.css'

const many = (n: number, f: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => f(i))
const v = (o: Record<string, string | number>) => o as CSSProperties
/** 一圈里的第 i 个，方向和远近错开 */
const spread = (i: number, n: number, r: number) => { const a = (i / n) * Math.PI * 2 + (i % 3) * 0.3, k = r * (0.72 + (i % 4) * 0.12); return { '--x': `${Math.round(Math.cos(a) * k)}px`, '--y': `${Math.round(Math.sin(a) * k)}px`, '--i': i } }

const Bat = ({ f = '#2a1d3a' }: { f?: string }) => <g className="ef-flap"><path d="M0 2C-5-7-15-12-25-9-21-5-21 0-22 5-17 1-13 2-11 6-8 3-4 4 0 9 4 4 8 3 11 6 13 2 17 1 22 5 21 0 21-5 25-9 15-12 5-7 0 2Z" fill={f} /><path d="M-5-3-4-10 0-6 4-10 5-3Z" fill={f} /><circle cx="-2" cy="-2" r="1.2" fill="#ffd45e" /><circle cx="2" cy="-2" r="1.2" fill="#ffd45e" /></g>
const Star4 = ({ r = 8, f = '#fff' }: { r?: number; f?: string }) => <path d={`M0 ${-r}Q${r * 0.18} ${-r * 0.18} ${r} 0Q${r * 0.18} ${r * 0.18} 0 ${r}Q${-r * 0.18} ${r * 0.18} ${-r} 0Q${-r * 0.18} ${-r * 0.18} 0 ${-r}Z`} fill={f} />
const Petal = ({ f }: { f: string }) => <path d="M0-9C7-6 7 5 0 9-7 5-7-6 0-9Z" fill={f} />
const Puff = ({ r, f = '#ece7f2' }: { r: number; f?: string }) => <g fill={f}><circle r={r} /><circle cx={r * 0.8} cy={r * 0.3} r={r * 0.7} /><circle cx={-r * 0.8} cy={r * 0.25} r={r * 0.72} /><circle cy={-r * 0.6} r={r * 0.7} /></g>

/** 画在人后面 */
export function EffectBack({ id, size }: { id: string; size: number }) {
  return (
    <Layer size={size}>
      {id === 'angel' ? <g className="ef-fade"><path d="M70-26H130L176 262H24Z" fill="#fff6cf" opacity=".34" /><g className="ef-wing" fill="#fff" stroke="#e8dcc0" strokeWidth="1.5">{[-1, 1].map((s) => <path key={s} transform={`translate(100 168) scale(${s} 1)`} d="M16 6C34-40 66-52 92-46 88-36 90-30 86-24 92-22 90-12 82-8 84 0 78 6 70 6 68 16 56 18 48 14 40 22 26 20 16 6Z" />)}</g></g> : null}
      {id === 'stars' ? <g className="ef-fade"><circle cx="100" cy="120" r="96" fill="#5b6bd8" opacity=".28" /><circle cx="100" cy="120" r="66" fill="#8f9cff" opacity=".26" /></g> : null}
      {id === 'portal' ? <g className="ef-portal"><ellipse cx="100" cy="240" rx="82" ry="20" fill="#7a3df0" /><ellipse cx="100" cy="240" rx="66" ry="15" fill="#b98aff" /><ellipse cx="100" cy="240" rx="46" ry="9.5" fill="#f2e6ff" /></g> : null}
      {id === 'bolt' ? <path className="ef-bolt" d="M126-60 74 92 108 86 66 244 152 58 112 66 160-60Z" fill="#fff3a8" stroke="#ffd23a" strokeWidth="5" strokeLinejoin="round" /> : null}
    </Layer>
  )
}

/** 画在人前面 */
export function EffectFront({ id, size }: { id: string; size: number }) {
  return (
    <Layer size={size}>
      {id === 'bats' ? <>{many(14, (i) => <g key={i} transform="translate(100 130)"><g className="ef-out" style={v(spread(i, 14, 150))}><g transform={`scale(${0.8 + (i % 3) * 0.3})`}><Bat f={i % 2 ? '#2a1d3a' : '#4a2f66'} /></g></g></g>)}
        {many(3, (i) => <g key={`o${i}`} className="ef-orbit" style={v({ '--i': i })}><g transform={`translate(${100 + (i - 1) * 74} ${[70, 6, 88][i]})`}><Bat f="#5b3d80" /></g></g>)}</> : null}
      {id === 'pumpkin' ? <g className="ef-pump"><g transform="translate(100 206)"><path d="M-6-40q2-18 16-22l6 8q-10 4-10 14Z" fill="#4f7a36" /><ellipse rx="60" ry="42" fill="#e8762a" /><ellipse cx="-32" rx="26" ry="38" fill="#f08a3a" /><ellipse cx="32" rx="26" ry="38" fill="#d9661e" /><ellipse rx="22" ry="42" fill="#f79a48" /><g className="ef-glow" fill="#ffe07a"><path d="M-34-4-20-22-8-4ZM34-4 20-22 8-4Z" /><path d="M-38 8Q0 38 38 8L28 9 22 17 14 11 6 20 0 13-6 20-14 11-22 17-28 9Z" /></g></g></g> : null}
      {id === 'pumpkin' ? many(8, (i) => <g key={i} transform="translate(100 200)"><g className="ef-out" style={v(spread(i, 8, 110))}><Puff r={13} f="#f3b27a" /></g></g>) : null}
      {id === 'petals' ? <>{many(18, (i) => <g key={i} transform="translate(100 130)"><g className="ef-out" style={v(spread(i, 18, 140))}><Petal f={['#ffb3cd', '#ff8fb4', '#ffd9e6'][i % 3]} /></g></g>)}
        {many(9, (i) => <g key={`f${i}`} transform={`translate(${12 + i * 22} -20)`}><g className="ef-fall" style={v({ '--i': i })}><Petal f={['#ffb3cd', '#ff8fb4', '#ffd9e6'][i % 3]} /></g></g>)}</> : null}
      {id === 'ice' ? <><g className="ef-ice"><path d="M36 250 26 96 54 12 118-10 164 26 176 130 162 250Z" fill="#a9e2ff" opacity=".5" stroke="#e8faff" strokeWidth="4" strokeLinejoin="round" /><path d="M54 12 74 104 36 250M74 104 26 96M118-10 134 92 74 104M134 92 176 130M134 92 162 250" stroke="#e8faff" strokeWidth="2.5" fill="none" opacity=".8" /><path d="M46 60 58 28 66 30 54 66ZM142 40l14 10 4 40-8-6Z" fill="#fff" opacity=".8" /></g>
        {many(10, (i) => <g key={i} transform="translate(100 130)"><g className="ef-out" style={v(spread(i, 10, 130))}><path d="M0-12 6 0 0 12-6 0Z" fill="#d8f4ff" /></g></g>)}</> : null}
      {id === 'angel' ? <><g className="ef-halo"><ellipse cx="100" cy="2" rx="36" ry="10" fill="none" stroke="#ffd65e" strokeWidth="7" /><ellipse cx="100" cy="0" rx="36" ry="10" fill="none" stroke="#fff3b8" strokeWidth="2.5" /></g>{many(7, (i) => <g key={i} transform={`translate(${22 + i * 26} ${230 - (i % 3) * 50})`}><g className="ef-rise" style={v({ '--i': i })}><Star4 r={8} f="#fff3b0" /></g></g>)}</> : null}
      {id === 'stars' ? <>{many(16, (i) => <g key={i} transform="translate(100 130)"><g className="ef-out" style={v(spread(i, 16, 150))}><Star4 r={9} f={['#fff', '#ffe58a', '#a9c4ff'][i % 3]} /></g></g>)}
        {many(9, (i) => <g key={`t${i}`} transform={`translate(${[30, 172, 58, 140, 14, 186, 96, 40, 160][i]} ${[60, 44, 8, 0, 128, 132, -14, 200, 204][i]})`}><g className="ef-twinkle" style={v({ '--i': i })}><Star4 r={10} f={i % 2 ? '#ffe58a' : '#fff'} /></g></g>)}</> : null}

      {id === 'drop' ? <>{many(8, (i) => <g key={i} transform="translate(100 244)"><g className="ef-dust" style={v({ '--x': `${(i - 3.5) * 28}px`, '--y': `${-6 - (i % 3) * 9}px`, '--i': i })}><Puff r={10} f="#e9e0d4" /></g></g>)}<ellipse className="ef-ring" cx="100" cy="246" rx="70" ry="13" fill="none" stroke="#fff" strokeWidth="5" /></> : null}
      {id === 'smoke' ? many(13, (i) => <g key={i} transform={`translate(100 ${90 + (i % 5) * 34})`}><g className="ef-smoke" style={v(spread(i, 13, 96))}><Puff r={30} f={['#f4f1f8', '#d9d3e4', '#bfb7d0'][i % 3]} /></g></g>) : null}
      {id === 'portal' ? many(9, (i) => <g key={i} transform={`translate(${30 + i * 17} 238)`}><g className="ef-spark" style={v({ '--i': i })}><Star4 r={8} f={i % 2 ? '#e6d0ff' : '#b98aff'} /></g></g>) : null}
      {id === 'swarm' ? many(18, (i) => <g key={i} transform="translate(100 120)"><g className="ef-in" style={v(spread(i, 18, 210))}><g transform={`scale(${1 + (i % 3) * 0.35})`}><Bat f={i % 2 ? '#2a1d3a' : '#4a2f66'} /></g></g></g>) : null}
      {id === 'bolt' ? <><radialGradient id="ef-flash"><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor="#fff" stopOpacity=".6" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient><circle className="ef-flash" cx="100" cy="120" r="230" fill="url(#ef-flash)" />{many(10, (i) => <g key={i} transform="translate(100 226)"><g className="ef-out ef-soon" style={v(spread(i, 10, 120))}><Star4 r={10} f="#ffe06a" /></g></g>)}</> : null}
    </Layer>
  )
}

const Layer = ({ size, children }: { size: number; children: ReactNode }) => <svg className="ef" width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>{children}</svg>

/** 登场：人怎么出来，前后各一层特效 */
export function Entrance({ id, size, children }: { id: string; size: number; children: ReactNode }) {
  return <span className={`en en-${id}`} style={{ position: 'relative', display: 'block', width: size, height: size * TALL }}><EffectBack id={id} size={size} /><span className={id === 'portal' ? 'en-clip' : undefined} style={{ display: 'block' }}><span className="en-body">{children}</span></span><EffectFront id={id} size={size} /></span>
}
