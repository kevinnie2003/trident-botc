// 座位：讨论时顶上一排，提名、投票时排成一圈
import { useLayoutEffect, useRef, useState } from 'react'
import { Hand } from 'lucide-react'
import { t } from '../../i18n'
import { LABEL_H, ringPoint, seatRing } from '../../player/seatRing'
import { rounded } from '../../ui/kit'
import type { View } from '../view'
import type { Names } from './words'

type Of = { view: View; names: Names; me: number }

const face = (dead: boolean, on: boolean): React.CSSProperties => ({
  borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, position: 'relative',
  background: on ? 'var(--ink)' : dead ? 'transparent' : 'var(--panel2)', color: on ? 'var(--paper)' : dead ? 'var(--muted)' : 'var(--ink)',
  boxShadow: dead && !on ? 'inset 0 0 0 1.5px var(--line)' : undefined, textDecoration: dead ? 'line-through' : undefined,
})
/** 死人票还在的小圆点 */
const GhostDot = () => <span aria-label={t('还有死人票')} style={{ position: 'absolute', right: -1, bottom: -1, width: 11, height: 11, borderRadius: '50%', background: 'var(--ink)', border: '2px solid var(--mainbg)' }} />
const name: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }

/** 座位下面的字：我、昵称。旅行者另写角色名（大家都知道），圆桌上只放得下角色名 */
const label = (names: Names, me: number, i: number) => (i === me ? t('我') : names[i] || ' ')
const Guest = ({ role }: { role?: string }) => (role ? <span style={{ ...rounded(10.5, 800), ...name, color: 'var(--ink)', lineHeight: 1.1 }}>{role}</span> : null)

/** 一排：几号、昵称、死活。lit 是现在说话的人 */
export function SeatStrip({ view, names, me, lit = [] }: Of & { lit?: readonly number[] }) {
  const n = view.seats.length
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n > 8 ? Math.ceil(n / 2) : n}, minmax(0, 1fr))`, gap: '8px 4px', flexShrink: 0 }}>
      {view.seats.map((s, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 0 }}>
          <div style={{ ...face(!s.alive, lit.includes(i)), width: 36, height: 36, ...rounded(17, 900) }}>{i + 1}{!s.alive && s.ghost ? <GhostDot /> : null}</div>
          <div style={{ ...rounded(11, i === me ? 900 : 700), ...name, color: i === me ? 'var(--ink)' : 'var(--muted)' }}>{label(names, me, i)}</div>
          <Guest role={s.traveler} />
        </div>
      ))}
    </div>
  )
}

/** 一圈：我在最下面。提名时点座位，投票时看谁举了手、过到谁了：还没过到的只画手，算了票的整个涂黑 */
export function SeatRing({ view, names, me, picked, blocked, onPick, hands, at, locked, children }: Of & {
  picked?: number | null; blocked?: (i: number) => boolean; onPick?: (i: number) => void
  hands?: readonly number[]; /** 正在问的座位 */ at?: number; locked?: (i: number) => boolean; children?: React.ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const n = view.seats.length
  const ring = size.w ? seatRing(size.w, Math.min(size.h, size.w * 1.25), n) : null
  const point = ring && ringPoint(ring)
  const top = ring ? (size.h - Math.min(size.h, size.w * 1.25)) / 2 : 0
  return (
    <div ref={box} style={{ flex: 1, minHeight: 0, position: 'relative' }}>
      {ring && point ? view.seats.map((s, i) => {
        const p = point(0.5 + (i - Math.max(0, me)) / n)
        const votes = hands?.filter((x) => x === i).length ?? 0
        const on = picked === i || (votes > 0 && !!locked?.(i))
        const off = !!blocked?.(i)
        return (
          <button key={i} disabled={!onPick || off} onClick={() => onPick?.(i)} aria-label={`${t('{n}号', { n: i + 1 })} ${names[i] ?? ''}`} style={{
            position: 'absolute', left: ring.cx + p.x - ring.label / 2, top: top + ring.cy + p.y - ring.token / 2, width: ring.label, height: ring.token + LABEL_H,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, opacity: off ? 0.35 : 1,
          }}>
            <span style={{
              ...face(!s.alive, on), width: ring.token, height: ring.token, ...rounded(Math.round(ring.token * 0.42), 900),
              outline: at === i ? '3px solid var(--ink)' : 'none', outlineOffset: 1, opacity: locked?.(i) && !on && at !== i ? 0.4 : 1, transition: 'background .15s, color .15s, opacity .2s',
            }}>
              {votes ? <Hand size={Math.round(ring.token * 0.5)} strokeWidth={2.4} /> : i + 1}
              {votes > 1 ? <span style={{ ...rounded(12, 900), position: 'absolute', left: -4, top: -4, minWidth: 20, height: 20, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ink)', color: 'var(--paper)', border: '2px solid var(--mainbg)' }}>{votes}</span> : null}
              {!s.alive && s.ghost ? <GhostDot /> : null}
            </span>
            <span style={{ ...rounded(12, i === me ? 900 : 700), ...name, color: i === me ? 'var(--ink)' : 'var(--muted)' }}>{votes ? `${i + 1} ` : ''}{s.traveler ?? label(names, me, i)}</span>
          </button>
        )
      }) : null}
      {ring ? (
        <div style={{ position: 'absolute', left: ring.cx, top: top + ring.cy, transform: 'translate(-50%, -50%)', width: Math.max(90, 2 * ring.rx - ring.label - 10), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textAlign: 'center', pointerEvents: 'none' }}>{children}</div>
      ) : null}
    </div>
  )
}
