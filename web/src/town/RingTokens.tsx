// 圆桌的“官方魔典”样式（2026-12-30 加的，设置里选，默认不用）：座位是大的角色 token，角色名沿着底边写；
// 标记是小的圆 token，从座位往圈里排，放不下的写“+n”。点角色名后中间那一块和平时的圆桌共用（RingView.tsx）
import { useMemo } from 'react'
import { useGame } from '../game/store'
import { useSettings } from '../settings/store'
import { isPlayerTeam, teamIdInk, teamInk } from '../game/teams'
import { getImageURL, openCharacterSelection, openTagPicker } from '../game/actions'
import { CachedImage } from '../ui/CachedImage'
import { SFIcon } from '../ui/SFIcon'
import { rounded } from '../ui/kit'
import { useSeatNickname } from '../net/host'
import { useChipPress } from './chipMenu'
import { BADGE_OUT, badgeSize, NAME_H, placeReminders, ringShape, TOKEN_BOX, type Point } from './ringLayout'
import { showSeat } from './PlayerCard'
import type { Reminder } from '../game/types'
import { t } from '../i18n'

export const tokenSize = (count: number) => (count <= 8 ? 78 : count <= 10 ? 70 : count <= 12 ? 62 : count <= 15 ? 54 : 46)
/** 标记的 token：字要看得清，最小 38 */
const tagSize = (size: number) => Math.max(38, Math.round(size * 0.62))

/** 一行字大概多宽（几个字号）：汉字算 1，拉丁字母算 0.58 */
const textWidth = (text: string) => [...text].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.58), 0)

/** 沿着 token 底边写的字：太长的缩小，还放不下的多绕一点 */
function CurvedText({ id, text, size, font, pad, color }: { id: string; text: string; size: number; font: number; pad: number; color: string }) {
  const r = size / 2 - pad
  // 字往圈里倒，留一点字距，免得上半截挤在一起
  const width = textWidth(text) * 1.09 || 1
  // 平时占底下 150 度，长的最多 210 度
  const fit = (deg: number) => (r * deg * Math.PI) / 180 / width
  const px = Math.max(Math.min(font, fit(150)), Math.min(font * 0.72, fit(210)))
  const a = (110 * Math.PI) / 180, c = size / 2
  return (
    <svg width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
      <path id={id} fill="none" d={`M ${c - r * Math.sin(a)} ${c + r * Math.cos(a)} A ${r} ${r} 0 1 0 ${c + r * Math.sin(a)} ${c + r * Math.cos(a)}`} />
      <text style={{ ...rounded(px, 800), letterSpacing: '0.09em', fill: color }} textAnchor="middle"><textPath href={`#${id}`} startOffset="50%">{text}</textPath></text>
    </svg>
  )
}

function RingSeat({ index, size, selected, more, onSelect }: { index: number; size: number; selected: boolean; /** 圈里没放下的标记有几个 */ more: number; onSelect: () => void }) {
  const character = useGame((s) => s.playersAssignedCharacters[index])
  const nickname = useSeatNickname(index)
  const alive = useGame((s) => (index < s.playersIsAlive.length ? s.playersIsAlive[index] : true))
  const awake = useGame((s) => s.currentlyAwakePlayerIndex === index && (s.gameState === 1 || s.gameState === 3))
  const hide = useSettings((s) => s.hideTeamColors)
  if (!character) return null
  const ink = hide && isPlayerTeam(character.team) ? 'var(--muted)' : teamInk(character.team)
  const first = index === 0
  const badge = badgeSize(size)
  const corner: React.CSSProperties = { position: 'absolute', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }
  return (
    <div style={{ position: 'relative', width: size, height: size + NAME_H }}>
      <div className="on-token" style={{ position: 'relative', width: size, height: size, opacity: alive ? 1 : 0.45 }}>
        <div
          onClick={() => openCharacterSelection(index)}
          data-tour={first ? 'card.icon' : undefined}
          style={{
            width: size, height: size, borderRadius: '50%', background: 'var(--token)', cursor: 'pointer', display: 'flex', justifyContent: 'center',
            boxShadow: `inset 0 0 0 2.5px ${ink}${selected ? ', 0 0 0 2px var(--mainbg), 0 0 0 4.5px var(--ink)' : awake ? ', 0 0 0 3px var(--accent), 0 0 16px color-mix(in srgb, var(--accent) 55%, transparent)' : ', 0 3px 8px rgba(0,0,0,.2)'}`,
          }}
        >
          {/* 还没分配角色的只画问号，放在正中 */}
          <div style={{ marginTop: Math.round(size * (character.name ? 0.1 : 0.2)) }}><CachedImage url={character.imageURL} size={Math.round(size * 0.6)} grayscale={hide || !alive} /></div>
        </div>
        {character.name ? <CurvedText id={`ring-name-${index}`} text={character.name} size={size} font={Math.min(15, Math.max(11.5, size * 0.175))} pad={size * 0.075} color={ink} /> : null}
      </div>
      {/* 角色名、昵称：点一下在中间看这个座位 */}
      <button
        onClick={onSelect} aria-label={character.name || t('未分配')}
        data-tour={first ? 'card.name' : undefined}
        style={{
          position: 'absolute', left: -10, right: -10, top: Math.round(size * 0.68), bottom: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
          ...rounded(12, 700), color: 'var(--ink)', lineHeight: `${NAME_H - 2}px`, opacity: alive ? 1 : 0.55,
        }}
      ><span style={{ maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nickname}</span></button>
      {/* 号码：点一下看能力、改死活 */}
      <button
        onClick={() => showSeat(index, nickname)}
        data-tour={first ? 'card.number' : undefined}
        style={{
          ...rounded(badge * 0.52, 900), ...corner, left: -BADGE_OUT, top: -BADGE_OUT, width: badge, height: badge,
          background: awake ? 'var(--accent)' : 'var(--mainbg)', color: awake ? 'var(--accentInk)' : 'var(--ink)',
          boxShadow: awake ? undefined : 'inset 0 0 0 1.5px var(--ink)', textDecoration: alive ? undefined : 'line-through',
        }}
      >{index + 1}</button>
      {/* 加标记：和号码对称放在右上角（2026-12-19，以前要先点角色名、在中间点 ⊕，用户找不到） */}
      <button
        aria-label={t('加标记')}
        onClick={() => openTagPicker(index)}
        data-tour={first ? 'card.plus' : undefined}
        style={{ ...corner, right: 1.5 - BADGE_OUT, top: 1.5 - BADGE_OUT, width: badge - 3, height: badge - 3, background: 'var(--mainbg)', color: 'var(--ink)', boxShadow: 'inset 0 0 0 1.5px var(--muted)' }}
      >
        <SFIcon name="plus" size={12} weight="bold" />
      </button>
      {more > 0 ? (
        <button aria-label={t('全部标记')} onClick={onSelect} style={{ ...rounded(12, 900), ...corner, right: -7, top: Math.round(size * 0.44), minWidth: 26, height: 22, padding: '0 5px', borderRadius: 11, background: 'var(--ink)', color: 'var(--paper)' }}>+{more}</button>
      ) : null}
    </div>
  )
}

/** 一个标记的 token：来源角色的图标，字沿着底边写，左上角是来源的座位号。点一下出菜单（移除、倒置） */
function RingTag({ index, i, reminder, size }: { index: number; i: number; reminder: Reminder; size: number }) {
  const hide = useSettings((s) => s.hideTeamColors)
  const characters = useGame((s) => s.characters)
  const press = useChipPress(index, i)
  const ink = hide ? 'var(--muted)' : teamIdInk(reminder.team)
  const imageURL = getImageURL(reminder.from, characters)
  // 没有图标的、字太长沿边写不下的（自己写的标记）：横着写在中间
  const width = textWidth(reminder.effect), plain = !imageURL || width > 8
  // 两三个汉字的沿弧线写上半截会叠在一起，横着写在下半截
  const flat = width <= 3 && /[^\x20-\x7e]/.test(reminder.effect)
  return (
    <div {...press} className="on-token" aria-label={reminder.effect} style={{ position: 'relative', width: size, height: size, cursor: 'pointer' }}>
      <div style={{
        position: 'relative', width: size, height: size, borderRadius: '50%', background: 'var(--token)', boxShadow: `inset 0 0 0 1.5px ${ink}, 0 2px 6px rgba(0,0,0,.25)`,
        display: 'flex', justifyContent: 'center', alignItems: plain ? 'center' : undefined, transform: reminder.isReversed ? 'rotate(180deg)' : undefined,
      }}>
        {plain ? (
          <span style={{ ...rounded(size * 0.23, 800), color: ink, lineHeight: 1.1, textAlign: 'center', width: size * 0.8, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, overflow: 'hidden', overflowWrap: 'anywhere' }}>{reminder.effect}</span>
        ) : (
          <>
            <div style={{ marginTop: Math.round(size * (flat ? 0.06 : 0.1)) }}><CachedImage url={imageURL} size={Math.round(size * 0.5)} grayscale={hide} /></div>
            {flat ? (
              <span style={{ ...rounded(size * (width > 2 ? 0.265 : 0.31), 800), position: 'absolute', left: 0, right: 0, bottom: size * 0.13, color: ink, lineHeight: 1, textAlign: 'center', whiteSpace: 'nowrap' }}>{reminder.effect}</span>
            ) : <CurvedText id={`ring-tag-${index}-${i}`} text={reminder.effect} size={size} font={Math.min(14, Math.max(11, size * 0.255))} pad={size * 0.115} color={ink} />}
          </>
        )}
      </div>
      {reminder.playerId >= 0 ? (
        <span style={{ ...rounded(10.5, 900), position: 'absolute', left: -2, top: -2, minWidth: 17, height: 17, boxSizing: 'border-box', padding: '0 3px', borderRadius: 9, background: ink, color: 'var(--token)', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>{reminder.playerId + 1}</span>
      ) : null}
    </div>
  )
}

/** 一个座位在圈里的标记，一个挨一个 */
function SeatTags({ index, places, size }: { index: number; places: Point[]; size: number }) {
  const reminders = useGame((s) => s.playersStates[index]) ?? []
  return reminders.slice(0, places.length).map((r, i) => (
    <div key={`${i}-${r.from}-${r.effect}`} style={{ position: 'absolute', left: places[i].x - size / 2, top: places[i].y - size / 2, zIndex: 3 }}>
      <RingTag index={index} i={i} reminder={r} size={size} />
    </div>
  ))
}

/** 从 a 往 b 走 r 那么远的点 */
const edge = (a: Point, b: Point, r: number): Point => {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: a.x + ((b.x - a.x) * r) / len, y: a.y + ((b.y - a.y) * r) / len }
}

export function RingTokens({ count, w, h, size, selected, onSelect }: { count: number; w: number; h: number; size: number; selected: number | null; onSelect: (seat: number) => void }) {
  // 每个座位有几个标记（拼成字符串，选择器不返回新数组）
  const tags = useGame((s) => s.playersStates.map((x) => x.length).join())
  const tag = tagSize(size)
  const { seats, places, counts } = useMemo(() => {
    const { cx, cy, seats } = ringShape(count, w, h, size, TOKEN_BOX), counts = tags.split(',').map(Number)
    return { seats, counts, places: placeReminders(seats, counts, { x: cx, y: cy }, size, tag) }
  }, [count, w, h, size, tag, tags])
  return (
    <>
      {/* 座位到它的标记连一道线，隔开了一点的也分得清是谁身上的。从 token 边上画起，死了的变淡后看不到线穿过去 */}
      <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
        {seats.map((p, i) => (places[i].length ? <polyline key={i} points={[edge(p, places[i][0], size / 2), ...places[i]].map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--muted)" strokeWidth={2} strokeLinecap="round" opacity={0.6} /> : null))}
      </svg>
      {seats.map((_, i) => <SeatTags key={`tag${i}`} index={i} places={places[i]} size={tag} />)}
      {seats.map((p, i) => (
        <div key={i} data-seat={i} style={{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2, zIndex: 2 }}>
          <RingSeat index={i} size={size} selected={selected === i} more={counts[i] - places[i].length} onSelect={() => onSelect(i)} />
        </div>
      ))}
    </>
  )
}
