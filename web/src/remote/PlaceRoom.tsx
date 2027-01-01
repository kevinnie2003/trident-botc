// 线上局：在一个地点里。画和站着的人（PlaceArt.tsx），选地点的卡片
import type { CSSProperties, ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { crowdLayout, stacks, tagOf } from '../account/crowd'
import { crowdTag, NameTag, Person, useBox } from '../account/LookCrowd'
import { GhostDot, GLOW, PICKED, Standing, type TownPerson } from '../account/TownStage'
import { inside, PLACES, type Place } from '../net/remote'
import type { RoomInfo } from '../net/protocol'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { placeName } from './names'
import { PLACE_TOP, PlaceScene } from './PlaceArt'
import { useTalking } from './talking'

/** 底下那一条放道具、动作 */
const TRAY = 54

export function PlaceRoom({ place, people, me, locked, picked, acts, onPick, sky, children }: {
  place: Place; people: TownPerson[]; me: number; locked?: boolean; picked?: number; acts?: ReadonlyMap<number, string>; onPick?: (p: TownPerson) => void; sky?: ReactNode; children?: ReactNode
}) {
  const { ref, w: outer, h } = useBox(), say = useTalking((s) => s.say), floor = h * 0.82
  // 宽屏：画不放大裁掉，整块收窄放中间
  const w = Math.min(outer, Math.max(340, floor * 400 / 240))
  const { size: full, rows } = crowdLayout(people.length, w, Math.max(0, h - TRAY - 92), 150, true), cell = (w - 12) / (rows.at(-1) ?? 1) - 2, stack = stacks(people, cell), size = stack ? full - 6 : full
  let from = 0
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 0, display: 'flex', justifyContent: 'center' }}>
    <div data-gift-stage style={{ position: 'relative', width: w || '100%', borderRadius: 20, overflow: 'hidden', background: PLACE_TOP[place], color: '#1d1a22' }}>
      <div style={{ position: 'absolute', left: '50%', bottom: 0, width: Math.max(w, floor * 400 / 240), transform: 'translateX(-50%)' }}><PlaceScene place={place} h={floor} /></div>
      <div style={{ position: 'absolute', left: 10, right: 10, top: 10, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <div style={{ padding: '6px 12px 7px', borderRadius: 12, background: 'rgba(255,255,255,.9)', flexShrink: 0 }}>
          <div style={{ ...rounded(18, 900), display: 'flex', alignItems: 'center', gap: 5, lineHeight: 1.25 }}>{placeName(place)}{locked ? <LockKeyhole size={16} strokeWidth={2.8} aria-label={t('已上锁')} /> : null}</div>
          <div style={{ ...rounded(13, 700), color: 'rgba(29,26,34,.65)' }}>{t('{n} 人', { n: people.length })}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>{sky}</div>
      </div>
      <div style={{ position: 'absolute', left: 6, right: 6, bottom: TRAY - 20 }}>
        {size < 20 ? null : rows.map((n, k) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'center' }}>
            {people.slice(from, from += n).map((p) => (
              <div key={p.seat} style={{ position: 'relative', width: cell, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ filter: p.seat === picked ? PICKED : say.has(p.seat) ? GLOW : undefined }}><Standing p={p} size={size} move={acts?.get(p.seat)} pets /></div>
                <NameTag p={p} width={cell} stack={stack} style={{ marginTop: -4, marginBottom: 6, zIndex: 2, ...(p.seat === me ? { background: '#fff', color: '#1d1a22' } : null) }}><GhostDot p={p} /></NameTag>
                {onPick ? <button data-seat={p.seat} aria-label={tagOf(p)} onClick={() => onPick(p)} style={{ position: 'absolute', inset: 0, padding: 0, background: 'none' }} /> : null}
              </div>
            ))}
          </div>
        ))}
      </div>
      {children ? <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '6px 16px', background: 'color-mix(in srgb, var(--mainbg) 94%, transparent)' }}>{children}</div> : null}
    </div>
    </div>
  )
}

/** 一个地点的卡片：里面有谁、锁没锁 */
function PlaceCard({ place, people, here, locked, off, onPick, h = 84 }: { place: Place | null; people: TownPerson[]; here: boolean; locked: boolean; off: boolean; onPick: () => void; h?: number }) {
  const size = people.length > 6 ? 30 : people.length > 4 ? 36 : 44
  return (
    <button disabled={off || here} onClick={onPick} aria-current={here || undefined} style={{ borderRadius: 16, overflow: 'hidden', background: 'var(--panel2)', color: 'var(--ink)', padding: 0, textAlign: 'left', minWidth: 0, opacity: off && !here ? 0.5 : 1 }}>
      <div style={{ position: 'relative', height: h, overflow: 'hidden' }}>
        <PlaceScene place={place} h={h} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 1, display: 'flex', justifyContent: 'center' }}>{people.slice(0, 8).map((p) => <div key={p.seat} style={{ width: size * 0.8, flexShrink: 0, display: 'flex', justifyContent: 'center' }}><Person avatar={p.avatar} size={size} /></div>)}</div>
        {locked ? <span style={{ position: 'absolute', right: 7, top: 7, width: 26, height: 26, borderRadius: '50%', background: 'rgba(29,26,34,.82)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LockKeyhole size={15} strokeWidth={2.6} aria-label={t('已上锁')} /></span> : null}
      </div>
      <div style={{ padding: '6px 11px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, ...rounded(16, 900) }}>
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{placeName(place)}</span>
          <span style={{ ...rounded(13, 800), color: 'var(--muted)', marginLeft: 'auto', flexShrink: 0 }}>{here ? t('你在这里') : people.length ? t('{n} 人', { n: people.length }) : ''}</span>
        </div>
        <div style={{ ...rounded(12.5, 700), color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minHeight: 17 }}>{people.map((p) => p.name || t('{n}号', { n: p.seat + 1 })).join(t('、'))}</div>
      </div>
    </button>
  )
}

/** 全部地点，广场在最前。host 是说书人：锁了也能进 */
export function PlaceGrid({ room, now, mine, who, host, onGo, style }: { room: RoomInfo; now: number; mine: Place | null; who: (seat: number) => TownPerson; host?: boolean; onGo: (p: Place | null) => void; style?: CSSProperties }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(152px, 1fr))', gap: 10, ...style }}>
      {[null, ...PLACES].map((p) => {
        const locked = !!p && !!room.remote?.locked?.includes(p), here = p === mine
        return <PlaceCard key={p ?? 'square'} place={p} people={inside(room, p, now).filter((i) => i >= 0 || p !== null || host).map(who)} here={here} locked={locked} off={!!p && (locked && !host || !!room.remote?.recall)} onPick={() => onGo(p)} />
      })}
    </div>
  )
}

export const Tag = ({ children }: { children: ReactNode }) => <span style={{ ...crowdTag, ...rounded(11, 800), lineHeight: '16px', background: 'rgba(255,255,255,.92)', color: '#1d1a22' }}>{children}</span>
