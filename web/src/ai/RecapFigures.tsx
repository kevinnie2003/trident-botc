// 复盘长图里穿着装扮出场的人：封面、提名和处决、夜里的死亡、MVP。都是静止的，画进图片里。
// 有人穿了装扮才画；没穿的是灰色小人。角色用小图标标在脚边，不按角色改样子
import type { ReactNode } from 'react'
import { decodeLook, encodeLook } from '../account/look'
import { TALL } from '../account/crowd'
import { crowdTag, Person, scene } from '../account/LookCrowd'
import { LookFigure, LookScene } from '../account/LookFigure'
import { Platform, Tomb } from '../account/DeathScene'
import { t } from '../i18n'

/** 圆头像里的脸，头像框不画 */
export function Bust({ avatar, size }: { avatar: string; size: number }) {
  const look = decodeLook(avatar)
  return look ? <LookFigure code={encodeLook({ ...look, frame: 'none' })} size={size} crop="round" /> : null
}

const ghost: React.CSSProperties = { filter: 'grayscale(1) brightness(1.22)', opacity: 0.88, maskImage: 'linear-gradient(#000 62%, transparent 97%)', WebkitMaskImage: 'linear-gradient(#000 62%, transparent 97%)' }

/** 一个人：死了的是飘着的幽灵。badge 是脚边的角色图标 */
export function Figure({ avatar, size, dead, flip, badge }: { avatar?: string; size: number; dead?: boolean; flip?: boolean; badge?: ReactNode }) {
  return (
    <span style={{ position: 'relative', display: 'block', width: size, height: size * TALL, flexShrink: 0 }}>
      <span style={{ display: 'block', transform: flip ? 'scaleX(-1)' : undefined, ...(dead ? ghost : {}) }}><Person avatar={avatar} size={size} /></span>
      {badge ? <span style={{ position: 'absolute', right: flip ? undefined : -2, left: flip ? -2 : undefined, bottom: 0, display: 'flex' }}>{badge}</span> : null}
    </span>
  )
}

const house = (x: number, w: number, h: number, f: string, lit: string) => (
  <g key={x}><path d={`M${x} 250V${250 - h}L${x + w / 2} ${250 - h - w * 0.42}L${x + w} ${250 - h}V250Z`} fill={f} /><path d={`M${x + w * 0.22} ${250 - h + 16}h11v15h-11ZM${x + w * 0.6} ${250 - h + 16}h11v15h-11Z`} fill={lit} /></g>
)
/** 横着的布景：白天的广场、夜里的墓园。装扮的背景都是竖的，拉宽了不好看 */
function Wide({ night }: { night: boolean }) {
  return (
    <svg viewBox="0 0 670 280" preserveAspectRatio="xMidYMax slice" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
      {night ? (
        <>
          <rect width="670" height="280" fill="#2a3350" /><rect y="150" width="670" height="130" fill="#35405f" />
          <circle cx="560" cy="62" r="34" fill="#e9e4d2" /><circle cx="546" cy="54" r="30" fill="#2a3350" />
          {[[60, 40], [150, 84], [236, 30], [330, 66], [430, 34], [496, 96], [636, 120], [28, 120]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.8 : 2.8} fill="#fff" opacity=".8" />)}
          <path d="M70 250V150M70 190L38 150M70 176L104 134M70 160L56 120M104 134L100 112M104 134L126 122M38 150L20 146" stroke="#171d33" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M0 214q160-26 330-8t340-6v80H0Z" fill="#1f2a3c" />
          {[[150, 0.8], [500, 0.9], [604, 0.7]].map(([x, k]) => <path key={x} transform={`translate(${x} 214) scale(${k})`} d="M-9 0V-44H-26V-60H-9V-78H9V-60H26V-44H9V0Z" fill="#161e30" />)}
          <path d="M0 236q200-16 670 0v44H0Z" fill="#172032" />
        </>
      ) : (
        <>
          <rect width="670" height="280" fill="#f0c59a" /><rect width="670" height="110" fill="#eab08c" /><circle cx="336" cy="176" r="58" fill="#ffe6b8" />
          {[[0, 74, 96], [86, 60, 66], [470, 66, 72], [596, 80, 100]].map(([x, w, h]) => house(x, w, h, '#a8697a', '#ffd98a'))}
          <path d="M546 250V84L571 44L596 84V250Z" fill="#8f5569" /><circle cx="571" cy="106" r="15" fill="#ffe6b8" /><path d="M571 97v9l7 5" stroke="#5c3346" strokeWidth="3" fill="none" strokeLinecap="round" />
          {[[34, 84, 70], [150, 70, 54], [412, 76, 52], [640, 70, 60]].map(([x, w, h]) => house(x, w, h, '#7c4a60', '#ffcf78'))}
          <path d="M0 226H670V280H0Z" fill="#5c3a4e" /><path d="M0 226H670M0 246H670M60 226v20M190 226v20M320 226v20M450 226v20M580 226v20M125 246v34M255 246v34M385 246v34M515 246v34" stroke="#4a2d40" strokeWidth="2.5" />
        </>
      )}
    </svg>
  )
}

/** 一块布景，人站在底边上 */
export function Stage({ bg, height, radius = 20, children, style }: { bg: string; height: number; radius?: number; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ position: 'relative', height, borderRadius: radius, overflow: 'hidden', background: '#2b2733', flexShrink: 0 }}>
      <div style={{ position: 'absolute', inset: 0 }}>{bg === 'square' || bg === 'graves' ? <Wide night={bg === 'graves'} /> : <LookScene code={scene(bg)} part="bg" />}</div>
      <div style={{ position: 'absolute', inset: 0, padding: '0 20px 12px', boxSizing: 'border-box', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', ...style }}>{children}</div>
    </div>
  )
}

const Tag = ({ children, light }: { children: ReactNode; light?: boolean }) => <span style={{ ...crowdTag, fontSize: 18, lineHeight: '28px', padding: '0 12px', marginTop: 4, ...(light ? { background: '#fff', color: '#1d1a22' } : {}) }}>{children}</span>

export interface Actor { seat: number; name?: string; avatar?: string; badge: ReactNode }
const label = (a: Actor) => `${t('{n}号', { n: a.seat })}${a.name ? ` ${a.name}` : ''}`

/** 提名：左边的提名右边的。被处决的站在活板门上面，变成幽灵；没死的面对面站着。who 是出局的座位（贞洁者那样是提名的人） */
export function DuelStage({ from, to, end, who = to.seat }: { from: Actor; to: Actor; end: 'executed' | 'exiled' | null; who?: number }) {
  const size = 132, self = from.seat === to.seat
  const one = (a: Actor, right: boolean) => {
    const gone = a.seat === who && end !== null
    return (
      <div style={{ width: 250, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {gone && end === 'executed' ? (
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Figure avatar={a.avatar} size={size} dead flip={right} badge={a.badge} />
            <div style={{ marginTop: -14 }}><Platform size={150} open /></div>
          </div>
        ) : <Figure avatar={a.avatar} size={size} dead={gone} flip={right} badge={a.badge} />}
        <Tag>{label(a)}</Tag>
      </div>
    )
  }
  return <Stage bg="square" height={end === 'executed' ? 288 : 246}>{self ? null : one(from, false)}{one(to, true)}</Stage>
}

/** 夜里死了谁：墓碑和飘着的幽灵 */
export function NightDeaths({ who }: { who: Actor[] }) {
  const size = who.length > 4 ? 96 : 118
  return (
    <Stage bg="graves" height={size * TALL + 74}>
      {who.map((a) => (
        <div key={a.seat} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Figure avatar={a.avatar} size={size} dead />
            <span style={{ position: 'absolute', left: '50%', bottom: -14, transform: 'translateX(-50%)' }}><Tomb size={size * 0.52} seat={a.seat - 1} /></span>
            <span style={{ position: 'absolute', right: -8, bottom: -8, display: 'flex' }}>{a.badge}</span>
          </div>
          <div style={{ marginTop: 14, display: 'flex', maxWidth: '100%' }}><Tag>{label(a)}</Tag></div>
        </div>
      ))}
    </Stage>
  )
}
