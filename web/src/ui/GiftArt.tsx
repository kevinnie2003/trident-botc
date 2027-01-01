// 道具的图：鸡蛋、番茄、鲜花，各有飞的时候和落下以后两张。自己画的，两边手机、大屏都用
import type { GiftKind } from '../net/protocol'
import { MORE_HITS, MORE_ICONS } from './giftArtMore'
import { SPECIAL_HITS, SPECIAL_ICONS } from './giftArtSpecial'

const ICONS = { ...MORE_ICONS, ...SPECIAL_ICONS }, HITS = { ...MORE_HITS, ...SPECIAL_HITS }

/** 飞的时候、按钮上 */
export function GiftIcon({ what, size }: { what: GiftKind; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden style={{ display: 'block' }}>
      {what in ICONS ? ICONS[what as keyof typeof ICONS] : what === 'egg' ? (
        <>
          <path d="M32 6C44 6 53 25 53 38C53 50 44 58 32 58S11 50 11 38C11 25 20 6 32 6Z" fill="#f7e6cf" />
          <path d="M53 38C53 50 44 58 32 58S11 50 11 38C11 36 11.2 34 11.6 32C15 44 26 49 36 48C45 47 51 40 52.3 31C52.8 33.5 53 36 53 38Z" fill="#e6c9a3" />
          <ellipse cx="24" cy="23" rx="5" ry="8" transform="rotate(22 24 23)" fill="#fffaf1" />
        </>
      ) : what === 'tomato' ? (
        <>
          <path d="M32 17C46 11 59 21 58 36C57 50 46 58 32 58S7 50 6 36C5 21 18 11 32 17Z" fill="#dc3b2a" />
          <path d="M58 36C57 50 46 58 32 58S7 50 6 36C6 34 6 32 6.5 30C11 43 22 49 34 48C46 47 55 40 57.6 30C58 32 58 34 58 36Z" fill="#b42a1d" />
          <path d="M32 18C27 12 20 12 16 14C19 19 24 22 29 21C28 25 29 29 32 31C35 29 36 25 35 21C40 22 45 19 48 14C44 12 37 12 32 18Z" fill="#4d8b3b" />
          <path d="M31 17C31 12 32 8 35 5L39 7C36 10 35 13 34.5 17Z" fill="#3c7030" />
          <ellipse cx="17" cy="31" rx="4" ry="6.5" transform="rotate(24 17 31)" fill="#f28674" />
        </>
      ) : (
        <>
          <path d="M32 34C33 44 32 52 29 61" stroke="#4d8b3b" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M31 48C37 41 45 41 50 44C46 51 38 53 31 50Z" fill="#5da049" />
          {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="32" cy="12.5" rx="8" ry="10" transform={`rotate(${a} 32 23)`} fill={a % 120 ? '#ee8aa6' : '#f5a6bb'} />)}
          <circle cx="32" cy="23" r="6.5" fill="#f3c04b" />
        </>
      )}
    </svg>
  )
}

/** 落下以后：鸡蛋、番茄摊开往下流，鲜花是一束 */
export function GiftSplat({ what, size }: { what: GiftKind; size: number }) {
  if (what === 'flower') {
    const at = [[50, 34, 1], [26, 48, 0.82], [74, 48, 0.82], [38, 64, 0.7], [64, 66, 0.7]] as const
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ display: 'block' }}>
        <path d="M50 92C49 78 50 60 50 40M50 90C42 76 32 66 27 52M50 90C58 76 68 66 73 52" stroke="#4d8b3b" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M34 70L66 70L55 96H45Z" fill="#fbf1e6" stroke="#e2cdb4" strokeWidth="1.5" strokeLinejoin="round" />
        {at.map(([x, y, k], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
            {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="0" cy="-10" rx="7.5" ry="9.5" transform={`rotate(${a + i * 14})`} fill={i % 2 ? '#f7c0cf' : a % 120 ? '#ee8aa6' : '#f5a6bb'} />)}
            <circle r="5.5" fill="#f3c04b" />
          </g>
        ))}
      </svg>
    )
  }
  if (what in HITS) return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ display: 'block', overflow: 'visible' }}>{HITS[what as keyof typeof HITS]}</svg>
  const egg = what === 'egg', main = egg ? '#fdf8ee' : '#d8392a', edge = egg ? '#e3d6bd' : '#a92619'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <g fill={main} stroke={edge} strokeWidth="1.5" strokeLinejoin="round">
        <path d="M50 14C58 9 63 17 69 19C78 16 85 24 81 32C90 38 91 50 83 55C84 60 83 66 80 69C80 77 80 84 76.5 84S73 78 73 72C68 74 65 73 62 71C61 82 62 95 57 95S52 84 52 73C47 76 42 76 38 72C37 78 37 88 33 88S29 80 30 70C22 71 15 65 18 57C8 53 8 41 17 37C12 28 20 18 30 21C35 12 43 10 50 14Z" />
        <circle cx="9" cy="24" r="3.5" /><circle cx="92" cy="20" r="3" /><circle cx="94" cy="70" r="2.5" /><circle cx="10" cy="74" r="3" />
      </g>
      {egg ? (
        <>
          <circle cx="50" cy="43" r="17" fill="#f4b12f" /><path d="M39 38C41 32 46 29 51 30" stroke="#fde2a0" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M71 26L78 22L80 30Z M22 44L15 47L20 52Z" fill="#f1dcc0" stroke="#d9bd97" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M34 30C42 24 60 24 67 34C73 45 66 58 52 59C38 60 27 47 34 30Z" fill="#ef6a55" />
          {[[42, 36], [56, 34], [62, 45], [50, 49], [40, 47]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="2.2" ry="3.6" transform={`rotate(${i * 50} ${x} ${y})`} fill="#f9d98a" />)}
        </>
      )}
    </svg>
  )
}
