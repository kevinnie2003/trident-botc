// 首页的夜景：一座大钟楼，右边是月亮（不和钟楼叠、不被卡片挡住，用户定的），后面两层屋顶和远山。钟上是现在的时间。
// 画面按 390×330 排，屏幕宽就往两边接着画，所以外面那层要自己裁掉（overflow: hidden）
import { useEffect, useState } from 'react'

/** 天和最底下的地面，页面接着地面的颜色往下 */
export const NIGHT_TOP = '#070a1a'
export const SKY = `linear-gradient(180deg, ${NIGHT_TOP} 0%, #16204c 45%, #3f5b9e 92%)`
export const GROUND = '#070b1b'
const W = 390, H = 330

/** 固定种子，每次打开都是同一片星空 */
const STARS = (() => {
  let n = 120
  const next = () => { n = (n * 16807) % 2147483647; return n / 2147483647 }
  return Array.from({ length: 250 }, () => ({ x: next() * 1640 - 920, y: next() ** 1.25 * 205, r: 0.4 + next() * 0.8, o: 0.25 + next() * 0.7 })).filter((s) => Math.hypot(s.x - 312, s.y - 128) > 46)
})()

/** 一排房子：[左边、宽、墙高、屋脊再高出多少、烟囱在哪（0 没有）] */
type House = readonly [number, number, number, number, number]
const BACK: House[] = [[-12, 44, 52, 22, 0], [30, 36, 64, 20, .7], [64, 46, 48, 24, 0], [112, 40, 60, 22, .25], [150, 30, 46, 20, 0], [234, 46, 50, 26, 0], [278, 34, 66, 18, .7], [310, 46, 52, 24, 0], [354, 48, 62, 24, .3]]
const FRONT: House[] = [[-20, 60, 30, 26, .72], [44, 46, 40, 22, 0], [92, 40, 26, 20, .3], [136, 44, 36, 24, .7], [224, 30, 30, 20, 0], [256, 42, 24, 24, 0], [298, 42, 40, 20, .28], [344, 62, 28, 28, .7]]
const row = (list: House[], base: number) => list.map(([x, w, h, r, c]) => {
  const top = base - h
  const chimney = c ? `M${x + w * c - 3} ${top}V${top - r * (1 - Math.abs(c - .5) * 2) - 9}h6V${top}Z` : ''
  // 屋檐比墙宽一点
  return `M${x} ${H}V${top}h-3L${x + w / 2} ${top - r}L${x + w + 3} ${top}h-3V${H}Z${chimney}`
}).join('')
const windows = (list: House[], base: number, lit: number[]) => list.flatMap(([x, w, h], i) => lit.includes(i) ? [[x + w * .3 - 2, base - h + 9], ...(i % 2 ? [[x + w * .66 - 2, base - h + 9]] : [])] : [])

/** 同一排房子往两边接着画：每排多宽接一次 */
const Repeat = ({ every, children }: { every: number; children: React.ReactNode }) => [-2, -1, 0, 1].map((i) => <g key={i} transform={i ? `translate(${i * every})` : undefined}>{children}</g>)

export function TownNight({ style }: { style?: React.CSSProperties }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(timer) }, [])
  const m = now.getMinutes(), h = now.getHours() % 12 + m / 60
  const hand = (turn: number, len: number) => `M138 150L${138 + Math.sin(turn * 2 * Math.PI) * len} ${150 - Math.cos(turn * 2 * Math.PI) * len}`
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" style={{ display: 'block', width: '100%', overflow: 'visible', pointerEvents: 'none', ...style }}>
      <defs>
        <radialGradient id="tn-halo"><stop offset="0" stopColor="#c9d8ff" stopOpacity=".55" /><stop offset=".35" stopColor="#9db6f4" stopOpacity=".2" /><stop offset="1" stopColor="#9db6f4" stopOpacity="0" /></radialGradient>
        <radialGradient id="tn-moon" cx=".38" cy=".34"><stop offset="0" stopColor="#fffef6" /><stop offset=".6" stopColor="#eceef0" /><stop offset="1" stopColor="#c2cbdd" /></radialGradient>
        <radialGradient id="tn-glow"><stop offset="0" stopColor="#ffdd94" stopOpacity=".6" /><stop offset="1" stopColor="#ffdd94" stopOpacity="0" /></radialGradient>
        <linearGradient id="tn-tower" x1="0" x2="1"><stop offset="0" stopColor="#060916" /><stop offset=".68" stopColor="#0c1230" /><stop offset="1" stopColor="#33437c" /></linearGradient>
        <linearGradient id="tn-mist" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8fa8e6" stopOpacity="0" /><stop offset="1" stopColor="#8fa8e6" stopOpacity=".3" /></linearGradient>
      </defs>
      {STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />)}
      <circle cx="312" cy="128" r="104" fill="url(#tn-halo)" />
      <circle cx="312" cy="128" r="33" fill="url(#tn-moon)" />
      <g fill="#aab5cc" opacity=".34"><circle cx="301" cy="119" r="6.5" /><circle cx="321" cy="135" r="8.5" /><circle cx="319" cy="112" r="3.8" /><circle cx="303" cy="142" r="4" /></g>
      <Repeat every={390}><path d={`M0 ${H}V222C40 204 74 222 112 212S196 190 236 208S340 206 390.5 222V${H}Z`} fill="#2f437c" /></Repeat>
      <rect x="-920" y="196" width="1640" height="70" fill="url(#tn-mist)" />
      <Repeat every={414}>
      <path d={row(BACK, 300)} fill="#182450" />
      <g fill="#ffd98a" opacity=".55">{windows(BACK, 300, [0, 1, 3, 6, 8]).map(([x, y], i) => <rect key={i} x={x} y={y} width="4" height="6" rx=".8" />)}</g>
      </Repeat>
      <rect x="-920" y="250" width="1640" height="60" fill="url(#tn-mist)" />
      <g transform="translate(60)">
      {/* 钟楼：塔身、钟面那一层、四角小尖塔、钟室、尖顶 */}
      <g fill="url(#tn-tower)">
        <path d={`M114 ${H}V182h48V${H}Z`} />
        <path d="M110 176h56v8h-56Z" />
        <path d="M112 122h52v56h-52Z" />
        <path d="M108 115h60v8h-60Z" />
        <path d="M109 116V104l4-15l4 15v12ZM159 116V104l4-15l4 15v12Z" />
        <path d="M119 116V90h38v26Z" />
        <path d="M115 91L138 24L161 91Z" />
        <path d="M137.2 8h1.6v20h-1.6ZM133.5 14h9v1.6h-9Z" />
      </g>
      {/* 钟室的拱窗、塔身的窄窗 */}
      <path d="M125 115V103a4.5 4.5 0 0 1 9 0V115ZM142 115V103a4.5 4.5 0 0 1 9 0V115Z" fill="#ffd98a" opacity=".8" />
      <path d="M135 212V201a3 3 0 0 1 6 0V212ZM135 246V235a3 3 0 0 1 6 0V246Z" fill="#ffd98a" opacity=".62" />
      <circle cx="138" cy="150" r="48" fill="url(#tn-glow)" />
      <circle cx="138" cy="150" r="21" fill="#0a0f26" />
      <circle cx="138" cy="150" r="18.5" fill="#ffe6ab" />
      {Array.from({ length: 12 }, (_, i) => <rect key={i} x="137.4" y="133.4" width={i % 3 ? 1 : 1.5} height={i % 3 ? 2.2 : 3.6} fill="#3a2b12" transform={`rotate(${i * 30} 138 150)`} />)}
      <path d={hand(h / 12, 8.5)} stroke="#2b1f0c" strokeWidth="2.3" strokeLinecap="round" />
      <path d={hand(m / 60, 13)} stroke="#2b1f0c" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="138" cy="150" r="1.8" fill="#2b1f0c" />
      </g>
      <Repeat every={426}>
      <path d={row(FRONT, 330)} fill={GROUND} />
      <g fill="#ffd98a" opacity=".85">{windows(FRONT, 330, [0, 1, 3, 4, 6, 7]).map(([x, y], i) => <rect key={i} x={x} y={y} width="4.4" height="6.6" rx=".8" />)}</g>
      </Repeat>
      <rect x="-920" y="320" width="1640" height="12" fill={GROUND} />
    </svg>
  )
}
