// 天亮、入夜的卡片里演一遍谁死了：被处决的从活板门掉下去，死亡的倒下立起墓碑，被流放的弹飞出去，最后都变成幽灵飘着；复活的从墓碑前变回来。
// 只按大家都看得到的死因来演，不能按凶手、角色变样子
import type { PublicDeath } from '../net/protocol'
import { TALL, type CrowdPerson } from './crowd'
import { crowdTag, Person, scene } from './LookCrowd'
import { LookScene } from './LookFigure'
import './deathScene.css'

export interface DeadPerson extends CrowdPerson { cause: PublicDeath['cause'] | 'revived'; text: string }

function Tomb({ size, seat }: { size: number; seat: number }) {
  return (
    <svg width={size} height={size * 0.95} viewBox="0 0 100 95" style={{ display: 'block' }} aria-hidden>
      <path d="M14 95V42C14 18 30 5 50 5s36 13 36 37v53Z" fill="#8d95a3" stroke="#4b5262" strokeWidth="4" />
      <path d="M24 95V44c0-18 11-28 26-28" fill="none" stroke="#b9c0cc" strokeWidth="5" strokeLinecap="round" />
      <path d="M4 95c4-10 14-10 18-4 5-7 14-6 17 1 6-6 15-6 19 0 5-7 14-6 18 0 6-6 16-4 20 3Z" fill="#3f5a45" />
      <text x="50" y="66" textAnchor="middle" fontSize="38" fontWeight="900" fill="#363c49" fontFamily="inherit">{seat + 1}</text>
    </svg>
  )
}

function Platform({ size }: { size: number }) {
  const plank = { fill: '#8a5a34', stroke: '#4a2c17', strokeWidth: 2 }
  return (
    <svg width={size * 1.2} height={size * 0.36} viewBox="0 0 120 36" style={{ display: 'block', overflow: 'visible' }} aria-hidden>
      <path d="M12 10v26M108 10v26" stroke="#5d3a1f" strokeWidth="8" />
      <rect x="20" y="8" width="80" height="28" fill="#1a1018" />
      <rect x="1" y="1" width="21" height="10" rx="2" {...plank} /><rect x="98" y="1" width="21" height="10" rx="2" {...plank} />
      <rect className="dt-doorL" x="22" y="1" width="38" height="8" rx="1.5" {...plank} fill="#a97445" />
      <rect className="dt-doorR" x="60" y="1" width="38" height="8" rx="1.5" {...plank} fill="#a97445" />
    </svg>
  )
}

/** 照下来的光和星星 */
function Light({ size }: { size: number }) {
  const stars = [[16, 60], [84, 48], [10, 108], [92, 102], [28, 24], [74, 18]]
  return (
    <svg className="dt-light" width={size * 1.15} height={size * 1.95} viewBox="0 0 100 170" aria-hidden>
      <defs><linearGradient id="dt-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3b8" stopOpacity=".9" /><stop offset="1" stopColor="#ffe07a" stopOpacity=".25" /></linearGradient></defs>
      <path d="M34 0H66L96 160Q50 176 4 160Z" fill="url(#dt-beam)" />
      {stars.map(([x, y], i) => <path key={i} className="dt-star" style={{ '--i': i } as React.CSSProperties} d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z`} fill="#fff" />)}
    </svg>
  )
}

export function DeathScene({ people, night }: { people: DeadPerson[]; /** 入夜（刚过去的白天死的） */ night: boolean }) {
  const size = [92, 92, 82, 66, 54][people.length - 1] ?? 54, tall = size * TALL
  // 有人站在台上就都垫高一样多，站在一条线上
  const lift = people.some((p) => p.cause === 'executed') ? size * 0.33 : 6
  // 幽灵飘在墓碑上面
  const above = (p: DeadPerson) => (p.cause === 'died' || p.cause === 'revived' ? Math.max(lift + 6, size * 0.3) : lift + 6)
  return (
    <div style={{ position: 'relative', alignSelf: 'stretch', flexShrink: 0, borderRadius: 18, overflow: 'hidden', background: '#2b2733' }}>
      <div style={{ position: 'absolute', inset: 0 }}><LookScene code={scene(night ? 'dusk' : 'grave')} part="bg" /></div>
      <div style={{ position: 'relative', display: 'flex', padding: '10px 6px 10px' }}>
        {people.map((p, i) => {
          const hang = p.cause === 'executed', body = <Person avatar={p.avatar} size={size} />
          return (
            <div key={p.seat} className={`dt dt-${p.cause}`} style={{ '--d': `${0.25 + i * 0.4}s`, '--up': `${size * 0.24}px`, '--s': i * 2 >= people.length - 1 && i ? -1 : 1 } as React.CSSProperties}>
              <div className="dt-room" style={{ height: tall + Math.max(...people.map(above)) + 6 }}>
                {p.cause === 'revived' ? <Light size={size} /> : null}
                {hang ? <div className="dt-front"><Platform size={size} /></div> : null}
                <div className={`dt-body${hang ? ' dt-clip' : ''}`} style={{ bottom: hang ? lift : 0 }}><div>{body}</div></div>
                <div className="dt-ghost" style={{ bottom: above(p) }}><div>{body}</div></div>
                {p.cause === 'died' || p.cause === 'revived' ? <div className="dt-front"><Tomb size={size * 0.5} seat={p.seat} /></div> : null}
              </div>
              <span style={{ ...crowdTag, marginTop: 6 }}>{`${p.seat + 1} ${p.name}`.trim()}</span>
              <span className="dt-cause" style={{ ...crowdTag, marginTop: 4, background: '#fff', color: '#1d1a22' }}>{p.text}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
