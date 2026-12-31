// 玩家页的底：同一座小镇铺满整个屏幕，白天、夜里各一个颜色，顶栏、按钮、人都站在上面。颜色故意淡，让人物和字显出来
// 夜里很暗：手机亮了会被旁边的人看出来
import { HORIZON, TOWN_K } from '../account/crowd'

const DAY = {
  sky: 'linear-gradient(#c0d4de, #ebe6e0)', floor: 'linear-gradient(#ded4ca, #cdc0b6)', hill: '#d2d8c9', far: '#dcdfd3', cloud: '#fff', orb: '#fbf1d6',
  walls: ['#eae0d5', '#e1d6cb', '#f0e8de'], roofs: ['#bb9c92', '#a59ca6', '#c2a891'], pane: '#a9b4bf', door: '#a58c7d', tower: '#dfd4c8', cap: '#9095a6', face: '#fdfaf4', hand: '#6e625c', line: '#5a463c',
}
const NIGHT: typeof DAY = {
  sky: 'linear-gradient(#04060d, #111729)', floor: 'linear-gradient(#090b14, #000)', hill: '#0a0e1a', far: '#0d1220', cloud: '#1a2136', orb: '#c4c9dd',
  walls: ['#0b0f1b', '#090c17', '#0c101d'], roofs: ['#070a13', '#060811', '#080b15'], pane: '#8f7643', door: '#05070d', tower: '#0b0f1b', cap: '#070a13', face: '#8f8157', hand: '#0b0f1b', line: '#8a93b8',
}
/** 房子：离正中多远、多宽、多高 */
const HOUSES: [number, number, number][] = [[-176, 46, 44], [-124, 40, 58], [-78, 38, 42], [36, 40, 46], [84, 44, 60], [136, 40, 42]]
const STREET = [-1080, -720, -360, 0, 360, 720, 1080]

export function TownBackdrop({ night }: { night: boolean }) {
  const c = night ? NIGHT : DAY
  const house = (x: number, w: number, h: number, i: number) => (
    <g key={x}>
      <rect x={x} y={190 - h} width={w} height={h} fill={c.walls[i % 3]} />
      <path d={`M${x - 5} ${190 - h}L${x + w / 2} ${190 - h - w * 0.5}L${x + w + 5} ${190 - h}Z`} fill={c.roofs[(i * 2 + 1) % 3]} />
      {[0.18, 0.6].map((k, j) => <rect key={k} x={x + w * k} y={202 - h} width={w * 0.22} height={11} rx="1.5" fill={!night || (i + j) % 5 === 0 ? c.pane : c.door} />)}
      <path d={`M${x + w / 2 - 6} 190v-15a6 6 0 0 1 12 0v15Z`} fill={c.door} />
    </g>
  )
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, overflow: 'hidden', pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, bottom: `calc(100% - ${HORIZON})`, background: c.sky }} />
      <div style={{ position: 'absolute', inset: 0, top: HORIZON, background: c.floor }}>
        <svg viewBox="0 0 200 100" preserveAspectRatio="none" width="100%" height="100%" style={{ display: 'block' }}>
          <g stroke={c.line} strokeWidth="1.2" opacity={night ? 0.1 : 0.13} fill="none">
            {[4, 11, 21, 35, 54, 78].map((y) => <path key={y} vectorEffect="non-scaling-stroke" d={`M0 ${y}H200`} />)}
            {[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((i) => <path key={i} vectorEffect="non-scaling-stroke" d={`M${100 + i * 19} 0L${100 + i * 46} 100`} />)}
          </g>
        </svg>
      </div>
      <svg viewBox="-1260 0 2520 200" width="2520" height="200" style={{ position: 'absolute', left: '50%', marginLeft: -1260, top: `calc(${HORIZON} - 190px)`, transform: `scale(${TOWN_K})`, transformOrigin: '50% 190px', display: 'block', overflow: 'visible' }}>
        <circle cx="138" cy="-60" r={night ? 11 : 17} fill={c.orb} />
        {night ? null : <g fill={c.cloud} opacity=".75">{[-700, -110, 60, 640].map((x, i) => <g key={x} transform={`translate(${x} ${i % 2 ? 26 : 74})`}><ellipse rx="29" ry="7" /><ellipse cx="9" cy="-6" rx="16" ry="8" /></g>)}</g>}
        {STREET.map((x) => <path key={x} transform={`translate(${x} 0)`} d="M-180 160Q-120 120 -50 152T80 144T180 160V190H-180Z" fill={x % 720 ? c.far : c.hill} />)}
        {STREET.flatMap((s, k) => HOUSES.map(([x, w, h], i) => house(s + x, w, h, i + k)))}
        <rect x="-21" y="82" width="42" height="108" fill={c.tower} /><path d="M-28 84L0 30L28 84Z" fill={c.cap} />
        <circle cy="107" r="14" fill={c.face} stroke={c.hand} strokeWidth="2.6" /><path d="M0 99v8l6 4" stroke={c.hand} strokeWidth="2.2" fill="none" strokeLinecap="round" /><path d="M-8 190v-20a8 8 0 0 1 16 0v20Z" fill={c.door} />
      </svg>
    </div>
  )
}
