// 特别的道具的场面：药水把人变成青蛙、缩小、大头，满天烟花，一队小鸭子，两个人击掌、干杯、决斗。装扮页的预览和对局里（ui/GiftLayer.tsx）画的是同一份
import type { CSSProperties, ReactNode } from 'react'
import type { GiftKind } from '../net/protocol'
import { DUCK, MUG, SWORD } from '../ui/giftArtSpecial'
import { dressed, TALL } from './crowd'
import { COLORS, decodeLook, encodeLook } from './look'
import { shade } from './lookArt'
import { Person } from './LookCrowd'
import { MoveFigure } from './MoveFigure'
import './giftScenes.css'

/** 青蛙：脖子上的围巾是他衣服的颜色，认得出是谁 */
function Frog({ avatar, size }: { avatar?: string; size: number }) {
  const l = dressed(avatar) ? decodeLook(avatar) : null, c = l ? COLORS[l.wearColor % COLORS.length] : '#a9a5a6', d = shade(c, -0.28)
  return (
    <svg className="sp-frog" width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden style={{ display: 'block', overflow: 'visible', flexShrink: 0 }}>
      <ellipse cx="100" cy="244" rx="58" ry="8" fill="#000" opacity=".28" />
      <g className="sp-hop">
        <path d="M52 176C20 180 14 222 34 240H76C82 214 74 188 52 176ZM148 176c32 4 38 46 18 64h-42c-6-26 2-52 24-64Z" fill="#4f9a3a" />
        <path d="M100 118c-40 0-56 44-52 88 3 28 22 38 52 38s49-10 52-38c4-44-12-88-52-88Z" fill="#6cbb4a" />
        <path d="M100 150c-24 0-34 26-32 54 2 24 14 36 32 36s30-12 32-36c2-28-8-54-32-54Z" fill="#e2f3b4" />
        <path d="M66 196c-8 14-10 30-8 44M134 196c8 14 10 30 8 44" stroke="#4f9a3a" strokeWidth="11" fill="none" strokeLinecap="round" />
        <path d="M40 243q6-9 14-4 7-6 13 0 8-1 8 6H40ZM160 243q-6-9-14-4-7-6-13 0-8-1-8 6h35Z" fill="#6cbb4a" stroke="#4f9a3a" strokeWidth="2" />
        <path d="M54 148q46 26 92 0l4 14q-50 26-100 0Z" fill={c} /><path d="M112 164l26-4 6 34-14-6-10 10Z" fill={d} />
        <circle cx="64" cy="66" r="25" fill="#6cbb4a" /><circle cx="136" cy="66" r="25" fill="#6cbb4a" />
        <path d="M100 66c-46 0-66 22-64 48 2 28 30 42 64 42s62-14 64-42c2-26-18-48-64-48Z" fill="#7bcb57" />
        <path d="M36 112c2 28 30 44 64 44s62-16 64-44c-6 20-32 30-64 30s-58-10-64-30Z" fill="#5aa940" />
        <g className="sp-blink"><circle cx="64" cy="64" r="16" fill="#fffdf2" /><circle cx="136" cy="64" r="16" fill="#fffdf2" /><circle cx="67" cy="66" r="9" fill="#1f2a1c" /><circle cx="133" cy="66" r="9" fill="#1f2a1c" /><circle cx="70" cy="62" r="3" fill="#fff" /><circle cx="136" cy="62" r="3" fill="#fff" /></g>
        <path d="M58 112q42 28 84 0" stroke="#2f5f26" strokeWidth="4.500" fill="none" strokeLinecap="round" /><circle cx="92" cy="92" r="2.400" fill="#2f5f26" /><circle cx="108" cy="92" r="2.400" fill="#2f5f26" />
        <ellipse cx="52" cy="104" rx="8" ry="5" fill="#f29a8a" opacity=".6" /><ellipse cx="148" cy="104" rx="8" ry="5" fill="#f29a8a" opacity=".6" />
      </g>
    </svg>
  )
}

/** 中了药水的人。move 是正在做的动作，青蛙不做 */
export function Spelled({ spell, avatar, size, move, pets }: { spell: GiftKind; avatar?: string; size: number; move?: string; pets?: boolean }) {
  const man = spell === 'frog' ? <Frog avatar={avatar} size={size} /> : dressed(avatar) ? <MoveFigure code={avatar} move={move ?? 'none'} size={size} pets={pets} /> : <Person avatar={avatar} size={size} />
  return <div key={spell} className={`sp sp-${spell}`}>{man}</div>
}

const HUES = ['#f0405e', '#ff9d1f', '#2f9be0', '#8a55e0', '#2fb56a', '#f25fa8']
/** 一朵朵烟花升上去、炸开。铺满外面的框，w、h 是框的大小；from 是从哪里放的 */
export function Fireworks({ w, h, from, n = 9, k = 1 }: { w: number; h: number; from?: { x: number; y: number }; n?: number; /** 一朵多大 */ k?: number }) {
  const base = from ?? { x: w / 2, y: h }
  return (
    <div className="gs" style={{ position: 'absolute', inset: 0 }}>
      {Array.from({ length: n }, (_, i) => {
        const x = w * (0.14 + ((i * 0.37 + 0.33) % 0.74)), y = h * (0.13 + ((i * 0.23) % 0.34)), s = Math.min(w * 0.5, 280) * (0.7 + ((i * 7) % 4) * 0.12) * k, c = HUES[i % HUES.length], c2 = HUES[(i + 2) % HUES.length], d = i * 0.42
        return (
          <div key={i} style={{ position: 'absolute', left: x, top: y, '--d': `${d}s`, '--dx': `${base.x - x}px`, '--dy': `${base.y - y}px` } as CSSProperties}>
            <i className="gs-rise" style={{ background: c }} />
            <svg className="gs-burst" width={s} height={s} viewBox="-100 -100 200 200" aria-hidden style={{ position: 'absolute', left: -s / 2, top: -s / 2, overflow: 'visible' }}>
              {Array.from({ length: 16 }, (_, j) => { const a = (j / 16) * 360; return <g key={j} transform={`rotate(${a})`}><path d={j % 2 ? 'M0-34V-82' : 'M0-20V-56'} stroke={j % 2 ? c : c2} strokeWidth={j % 2 ? 8 : 7} strokeLinecap="round" /><circle cy={j % 2 ? -94 : -68} r="6" fill={j % 2 ? c : c2} /></g> })}
              <circle r="9" fill="#ffe27a" />
            </svg>
          </div>
        )
      })}
    </div>
  )
}

/** 一只大鸭子带着五只小的，从左走到右。y 是脚的位置 */
export function Ducks({ w, y, size = 52 }: { w: number; y: number; size?: number }) {
  const sizes = [size, ...Array<number>(5).fill(size * 0.62)], all = sizes.reduce((n, s) => n + s * 0.92, 0)
  return (
    <div className="gs-ducks" style={{ position: 'absolute', left: 0, top: y - size, height: size, width: all, display: 'flex', flexDirection: 'row-reverse', alignItems: 'flex-end', '--from': `${-all}px`, '--to': `${w + 10}px` } as CSSProperties}>
      {sizes.map((s, i) => <svg key={i} className="gs-duck" width={s} height={s} viewBox="0 0 64 64" aria-hidden style={{ '--i': i, marginLeft: i === sizes.length - 1 ? 0 : -s * 0.08, overflow: 'visible', flexShrink: 0, filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.25))' } as CSSProperties}>{DUCK}</svg>)}
    </div>
  )
}

export interface Pal { avatar?: string; dead?: boolean; spell?: GiftKind }
/** 两个人在中间一起做。a 在左边，win 是决斗里赢的那个（0 是左边） */
export function PairScene({ what, a, b, size, win = 0 }: { what: GiftKind; a: Pal; b: Pal; size: number; win?: 0 | 1 }) {
  const h = size * TALL, item = size * 0.46
  // 宠物会挡住中间的手，先不带；输的人倒下时换成晕了的脸
  const code = (avatar?: string, dizzy = false) => { const l = dressed(avatar) ? decodeLook(avatar) : null; return l ? encodeLook({ ...l, pet: 'none', ...(dizzy ? { face: 'dizzy' } : null) }) : undefined }
  const man = (p: Pal, dizzy?: boolean) => { const c = code(p.avatar, dizzy); return p.spell ? <Spelled spell={p.spell} avatar={c} size={size} /> : c ? <MoveFigure code={c} move="none" size={size} /> : <Person size={size} /> }
  const side = (p: Pal, i: 0 | 1): ReactNode => {
    const lost = what === 'duel' && win !== i
    return (
      <div className={`gp-side ${i ? 'gp-r' : 'gp-l'}`} style={{ width: size, height: h }}>
        <div className={lost ? 'gp-lost' : what === 'duel' ? 'gp-won' : undefined} style={{ width: size, height: h, position: 'relative' }}>
          {/* 空着的那只手朝着中间：左边的人左右翻过来 */}
          <div style={{ transform: i ? undefined : 'scaleX(-1)' }}><div className={p.dead ? 'ts-ghost' : undefined}>{lost ? <><div className="gp-awake">{man(p)}</div><div className="gp-dizzy">{man(p, true)}</div></> : man(p)}</div></div>
          {what === 'highfive' ? null : (
            <svg className={`gp-item gp-${what}`} width={item} height={item} viewBox="0 0 64 64" aria-hidden style={{ position: 'absolute', top: h * (what === 'duel' ? 0.42 : 0.5), [i ? 'left' : 'right']: -item * (what === 'duel' ? 0.06 : 0.12), overflow: 'visible', transform: i ? undefined : 'scaleX(-1)' } as CSSProperties}><g className="gp-swing">{what === 'cheers' ? MUG : SWORD}</g></svg>
          )}
        </div>
      </div>
    )
  }
  const clap = size * 0.5
  return (
    <div className={`gp gp-do-${what}`} style={{ position: 'relative', display: 'flex', width: size * 1.72, height: h, '--gp': `${size}px` } as CSSProperties}>
      {side(a, 0)}{side(b, 1)}
      <svg className="gp-hit" width={clap} height={clap} viewBox="0 0 100 100" aria-hidden style={{ position: 'absolute', left: '50%', top: h * (what === 'duel' ? 0.44 : what === 'cheers' ? 0.46 : 0.36) - clap / 2, marginLeft: -clap / 2, overflow: 'visible' }}>
        {what === 'cheers' ? <g fill="#fffaf0" stroke="#e2c48a" strokeWidth="2">{[[50, 20, 9], [28, 30, 7], [73, 28, 7], [14, 50, 5], [88, 48, 5], [38, 6, 5], [64, 4, 6]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
          : <><path d="M50 0 58 32 86 14 68 42 100 50 68 58 86 86 58 68 50 100 42 68 14 86 32 58 0 50 32 42 14 14 42 32Z" fill="#ffc93c" /><path d="M50 26 55 43 72 50 55 57 50 74 45 57 28 50 45 43Z" fill="#fff" /></>}
      </svg>
    </div>
  )
}
