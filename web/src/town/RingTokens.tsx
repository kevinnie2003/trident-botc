// 摆法里的“官方魔典”（2026-12-30 加的，说书人多用电脑、iPad 开）：布局和用法照官方网页魔典（clocktower.gstonegames.com/grimoire），图样是自己画的。
// 点 token 上半截盖上、揭掉死亡的黑布，点下面换角色，点名牌在中间看这个座位（和圆桌共用，RingView.tsx）；鼠标停在上面看能力。
// 两边的号码是首夜（左）、其他夜晚（右）第几个唤醒；标记是小的圆 token，从座位往圈里排，放不下的写“+n”。遮挡时翻到背面，只留名牌和死活
import { useMemo, useState } from 'react'
import { Vote } from 'lucide-react'
import { useGame } from '../game/store'
import { useSettings } from '../settings/store'
import { isPlayerTeam, teamIdInk, teamInk } from '../game/teams'
import { getImageURL, openCharacterSelection, killSeats, openTagPicker, toggleAlive } from '../game/actions'
import { nominateTo, pickingNominee } from '../game/nominate'
import { seenAlive } from '../game/life'
import { nightRanks, tonight } from '../game/nightOrder'
import { CachedImage } from '../ui/CachedImage'
import { SFIcon } from '../ui/SFIcon'
import { showAlert } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { useCompact } from '../ui/compact'
import { toggleCover, useCover } from '../ui/cover'
import { useSeatNickname } from '../net/host'
import { useChipPress } from './chipMenu'
import { SeemBadge, useSeem } from './seatLife'
import { showSeat } from './PlayerCard'
import { NAME_H, nightDot, nightDotAt, placePlus, placeReminders, plateWidth, ringShape, TOKEN_BOX, type Point } from './ringLayout'
import type { Reminder } from '../game/types'
import { useNotesMode } from './notesMode'
import { SideStamp } from './SideMark'
import { t } from '../i18n'

export const tokenSize = (count: number) => (count <= 8 ? 78 : count <= 10 ? 70 : count <= 12 ? 62 : count <= 15 ? 54 : 46)
/** 标记的 token：字要看得清，最小 38 */
const tagSize = (size: number) => Math.max(38, Math.round(size * 0.54))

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

/** 死亡的黑布：从 token 顶上垂下来，底边剪成燕尾 */
function Shroud({ size }: { size: number }) {
  return (
    <svg className="shroud" width={size * 0.4} height={size * 0.52} viewBox="0 0 40 52" style={{ display: 'block', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' }}>
      <path d="M0 0H40V52L20 39L0 52Z" fill="#1b1b1e" />
      <path d="M4 0V44.5L20 34L36 44.5V0" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.2" />
    </svg>
  )
}

/** token 的背面：遮挡时看到的。一圈刻度，中间一把三叉戟 */
function TokenBack({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="var(--muted)" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.75 }}>
      <circle cx="50" cy="50" r="41" strokeWidth="1.5" />
      <circle cx="50" cy="50" r="35.5" strokeWidth="5" strokeDasharray="0.8 8.495" strokeLinecap="butt" />
      <path d="M50 24V77M35 33V42C35 52 42 56 50 56C58 56 65 52 65 42V33M44 77H56" strokeWidth="3.6" />
      <path d="M45.5 30L50 23L54.5 30M31 39L35 32L39 39M61 39L65 32L69 39" strokeWidth="3" />
    </svg>
  )
}

/** 鼠标停在 token、顺序号上时旁边写的字 */
type Hint = { seat: number; text: string } | null

/** 夜晚第几个唤醒：停上去、点一下看这一步的提示 */
function NightDot({ rank, first, size, name, ability, reminder, index, setHint }: { rank: number; first: boolean; size: number; name: string; ability: string; reminder: string; index: number; setHint: (h: Hint) => void }) {
  const hide = useSettings((s) => s.hideTeamColors), d = nightDot(size)
  const label = first ? t('首夜第 {n} 个唤醒', { n: rank }) : t('其他夜晚第 {n} 个唤醒', { n: rank })
  return (
    <button
      aria-label={label}
      onClick={() => showAlert({ title: name, message: [label, reminder].filter(Boolean).join('\n'), buttons: [{ label: t('知道了'), role: 'cancel' }] })}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHint({ seat: index, text: reminder ? `${label}\n${reminder}` : label }) }}
      // 移回 token 上接着写能力；整个移开的，外面那一层随后清掉
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHint(ability ? { seat: index, text: ability } : null) }}
      style={{
        ...rounded(d * 0.6, 900), position: 'absolute', left: size / 2 + (first ? -1 : 1) * nightDotAt(size) - d / 2, top: (size - d) / 2, width: d, height: d, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1, color: '#fff', zIndex: 2,
        background: hide ? '#5b5b60' : first ? '#1f63b5' : '#b3261e', boxShadow: '0 1px 4px rgba(0,0,0,.4)',
      }}
    >{rank}</button>
  )
}

function RingSeat({ index, size, selected, more, plusHere, left, ranks, onSelect, setHint }: {
  index: number; size: number; selected: boolean
  /** 圈里没放下的标记有几个 */
  more: number
  /** 圈里放不下 ⊕，写在 token 右上角 */
  plusHere: boolean
  /** 在圈的左半边：死人票画在外面那一侧，不挨着 ⊕ */
  left: boolean
  ranks: [number, number]
  onSelect: () => void
  setHint: (h: Hint) => void
}) {
  const character = useGame((s) => s.playersAssignedCharacters[index])
  const nickname = useSeatNickname(index)
  const covered = useCover((s) => s.on)
  const alive = useGame((s) => {
    const now = index < s.playersIsAlive.length ? seenAlive(s.playersIsAlive, s.seemSeats)[index] : true
    // 遮挡着、还在夜里：今晚死的人天亮才公开，先不盖黑布
    return now || (covered && (s.gameState === 1 || s.gameState === 3) && tonight(s.allLogs).died.has(index))
  })
  const seem = useSeem(index)
  const vote = useGame((s) => s.playersHasDeathVote[index] ?? true)
  const started = useGame((s) => s.gameState !== 0 && index < s.playersIsAlive.length)
  const picking = useGame((s) => pickingNominee(s))
  const awake = useGame((s) => s.currentlyAwakePlayerIndex === index && (s.gameState === 1 || s.gameState === 3)) && !covered
  const notes = useNotesMode((s) => s.on)
  const hide = useSettings((s) => s.hideTeamColors)
  if (!character) return null
  const ink = covered ? 'var(--line)' : !alive || (hide && isPlayerTeam(character.team)) ? 'var(--muted)' : teamInk(character.team)
  const first = index === 0, big = size >= 80, named = !!character.name && !covered
  const ring = selected ? ', 0 0 0 2px var(--mainbg), 0 0 0 4.5px var(--ink)' : awake ? ', 0 0 0 4px var(--accent), 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent)' : ', 0 3px 8px rgba(0,0,0,.25)'
  return (
    <div style={{ position: 'relative', width: size, height: size + NAME_H }}>
      <div
        className="on-token" style={{ position: 'relative', width: size, height: size }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse' && named && character.ability) setHint({ seat: index, text: character.ability }) }}
        onPointerLeave={() => setHint(null)}
      >
        <div
          onClick={covered ? undefined : () => { setHint(null); if (picking) nominateTo(index); else openCharacterSelection(index) }}
          data-tour={first ? 'card.icon' : undefined}
          style={{
            width: size, height: size, borderRadius: '50%', background: alive ? 'var(--token)' : 'color-mix(in srgb, var(--token) 72%, #77777c)', cursor: covered ? undefined : 'pointer', display: 'flex', justifyContent: 'center',
            boxShadow: `inset 0 0 0 2.5px ${ink}${ring}`,
          }}
        >
          {covered ? <TokenBack size={size} /> : (
            /* 还没分配角色的只画问号，放在正中 */
            <div style={{ marginTop: Math.round(size * (character.name ? 0.1 : 0.2)) }}><CachedImage url={character.imageURL} size={Math.round(size * 0.6)} grayscale={hide || !alive} /></div>
          )}
        </div>
        {named ? <CurvedText id={`ring-name-${index}`} text={character.name} size={size} font={Math.min(19, Math.max(11.5, size * 0.165))} pad={size * 0.075} color={ink} /> : null}
        {/* 上半截：点一下盖上黑布（死亡），再点揭掉（复活）。鼠标停在这里时淡淡地显示 */}
        {started && !covered && !picking ? (
          <button
            className={alive ? 'shroud-tap' : undefined}
            aria-label={alive ? t('{n}号死亡', { n: index + 1 }) : t('{n}号复活', { n: index + 1 })}
            // 假死、活尸的：盖上还是揭掉说不清，弹出来选
            onClick={() => { if (seem) showSeat(index, nickname); else if (alive) killSeats([index]); else toggleAlive(index) }}
            style={{ position: 'absolute', left: size * 0.22, right: size * 0.22, top: -size * 0.05, height: size * (alive ? 0.36 : 0.52), display: 'flex', justifyContent: 'center', alignItems: 'flex-start', zIndex: 1 }}
          ><Shroud size={size} /></button>
        ) : (started || notes) && !alive ? <div style={{ position: 'absolute', left: size * 0.3, top: -size * 0.05, pointerEvents: 'none' }}><Shroud size={size} /></div> : null}
        {named && !notes && ranks[0] ? <NightDot first rank={ranks[0]} size={size} index={index} name={character.name} ability={character.ability} reminder={character.firstNightReminder} setHint={setHint} /> : null}
        {named && !notes && ranks[1] ? <NightDot first={false} rank={ranks[1]} size={size} index={index} name={character.name} ability={character.ability} reminder={character.otherNightReminder} setHint={setHint} /> : null}
        {!alive && vote ? (
          <span aria-label={t('有死人票')} title={t('有死人票')} style={{ position: 'absolute', [left ? 'left' : 'right']: size * 0.02, bottom: size * 0.02, width: nightDot(size), height: nightDot(size), borderRadius: '50%', background: '#2c2c30', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 4px rgba(0,0,0,.4)' }}>
            <Vote size={nightDot(size) * 0.68} strokeWidth={2.4} />
          </span>
        ) : null}
        {/* 放在说书人那边写夜晚顺序的位置，不挡角色名 */}
        <SideStamp index={index} size={Math.max(20, nightDot(size))} style={{ left: size / 2 - nightDotAt(size) - Math.max(20, nightDot(size)) / 2, top: (size - Math.max(20, nightDot(size))) / 2 }} />
        {seem && !covered ? <div style={{ position: 'absolute', left: 0, right: 0, top: size * 0.42, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 2 }}><SeemBadge kind={seem} size={big ? 14 : 12} /></div> : null}
      </div>
      {/* 名牌：号码和昵称，点一下在中间看这个座位 */}
      <button
        onClick={covered ? undefined : () => { if (picking) nominateTo(index); else if (notes) showSeat(index, nickname); else onSelect() }} aria-label={`${t('{n}号', { n: index + 1 })}${nickname ? ` ${nickname}` : ''}`}
        data-tour={first ? 'card.name' : undefined}
        style={{
          ...rounded(big ? 14.5 : 12, 800), position: 'absolute', left: (size - plateWidth(size)) / 2, width: plateWidth(size), top: size + 4, height: NAME_H - 4, boxSizing: 'border-box', padding: big ? '0 9px' : '0 6px',
          borderRadius: 7, background: awake ? 'var(--accent)' : alive ? '#29292d' : 'var(--panel2)', color: awake ? 'var(--accentInk)' : alive ? '#f4f4f6' : 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4, lineHeight: 1.2, cursor: covered ? 'default' : 'pointer',
        }}
      >
        {nickname ? <span style={{ flexShrink: 0, opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>{index + 1}.</span> : null}
        <span style={{ flex: 1, minWidth: 0, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nickname || t('{n}号', { n: index + 1 })}</span>
      </button>
      {plusHere && !covered ? <div style={{ position: 'absolute', right: -6, top: -6, zIndex: 2 }}><Plus index={index} size={26} /></div> : null}
      {more > 0 && !covered ? (
        <button aria-label={t('全部标记')} onClick={onSelect} style={{ ...rounded(12, 900), position: 'absolute', [left ? 'left' : 'right']: -6, top: -4, minWidth: 26, height: 22, padding: '0 5px', borderRadius: 11, background: 'var(--ink)', color: 'var(--paper)', zIndex: 2 }}>+{more}</button>
      ) : null}
    </div>
  )
}

/** 加标记：接在这个座位的标记后面 */
function Plus({ index, size }: { index: number; size: number }) {
  return (
    <button
      className="ring-plus"
      aria-label={t('加标记')}
      onClick={() => openTagPicker(index)}
      data-tour={index === 0 ? 'card.plus' : undefined}
      style={{ width: size, height: size, borderRadius: '50%', background: 'var(--mainbg)', color: 'var(--ink)', boxShadow: 'inset 0 0 0 1.5px var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <SFIcon name="plus" size={Math.round(size * 0.52)} weight="bold" />
    </button>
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
            ) : <CurvedText id={`ring-tag-${index}-${i}`} text={reminder.effect} size={size} font={Math.min(16, Math.max(11, size * 0.24))} pad={size * 0.115} color={ink} />}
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

/** 圈中间：遮挡时是“显示魔典”，选被提名的人时写着下一步，平时大屏写剧本名（中间有标记时不写） */
function Center({ x, y, width, clear }: { x: number; y: number; width: number; /** 中间没有标记 */ clear: boolean }) {
  const covered = useCover((s) => s.on)
  const from = useGame((s) => (pickingNominee(s) ? s.voteDraft.from : -1))
  const name = useGame((s) => s.playName)
  const compact = useCompact()
  const at: React.CSSProperties = { position: 'absolute', left: x, top: y, transform: 'translate(-50%, -50%)', width, textAlign: 'center' }
  if (covered) {
    return (
      <div data-tour="cover" style={{ ...at, zIndex: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div style={rounded(20, 900)}>{t('魔典已遮挡')}</div>
        <button onClick={toggleCover} style={{ ...rounded(17, 800), padding: '11px 26px', borderRadius: 14, background: 'var(--accent)', color: 'var(--accentInk)' }}>{t('显示魔典')}</button>
      </div>
    )
  }
  if (from >= 0) {
    return (
      <div style={{ ...at, zIndex: 4, pointerEvents: 'none' }}>
        <span className="st-raised" style={{ ...rounded(16, 800), display: 'inline-block', padding: '10px 16px', borderRadius: 14, background: 'var(--paper)', boxShadow: '0 4px 14px rgba(0,0,0,.18)' }}>
          {t('{n}号提名，请点选被提名的玩家', { n: from + 1 })}
        </span>
      </div>
    )
  }
  if (compact || !name || !clear) return null
  return <div style={{ ...at, ...rounded(Math.min(34, (width / Math.max(4, textWidth(name))) * 0.95), 900), color: 'var(--muted)', opacity: 0.45, pointerEvents: 'none', lineHeight: 1.25 }}>{name}</div>
}

export function RingTokens({ count, w, h, size, selected, onSelect }: { count: number; w: number; h: number; size: number; selected: number | null; onSelect: (seat: number) => void }) {
  // 每个座位有几个标记（拼成字符串，选择器不返回新数组）
  const tags = useGame((s) => s.playersStates.map((x) => x.length).join())
  const characters = useGame((s) => s.playersAssignedCharacters)
  const turn = useNotesMode((s) => s.turn)
  const covered = useCover((s) => s.on)
  const [hint, setHint] = useState<Hint>(null)
  const ranks = useMemo(() => nightRanks(characters), [characters])
  const tag = tagSize(size), plus = Math.max(26, Math.round(tag * 0.52))
  const { seats, places, counts, pluses, center, inner } = useMemo(() => {
    const { cx, cy, rx, seats } = ringShape(count, w, h, size, TOKEN_BOX, turn), counts = tags.split(',').map(Number), center = { x: cx, y: cy }
    const places = placeReminders(seats, counts, center, size, tag)
    return { seats, counts, center, places, pluses: placePlus(seats, places, center, size, tag, plus), inner: Math.max(160, 2 * rx - size * 2.4) }
  }, [count, w, h, size, tag, tags, plus, turn])
  const clear = ![...places.flat(), ...pluses].some((p) => p && Math.abs(p.x - center.x) < 100 + tag / 2 && Math.abs(p.y - center.y) < 26 + tag / 2)
  const tip = hint && !covered ? seats[hint.seat] : undefined
  return (
    <>
      <Center x={center.x} y={center.y} width={inner} clear={clear} />
      {covered ? null : <>
        {/* 座位到它的标记连一道线，隔开了一点的也分得清是谁身上的 */}
        <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
          {seats.map((p, i) => (places[i].length ? <polyline key={i} points={[edge(p, places[i][0], size / 2), ...places[i]].map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--muted)" strokeWidth={2} strokeLinecap="round" opacity={0.6} /> : null))}
        </svg>
        {seats.map((_, i) => <SeatTags key={`tag${i}`} index={i} places={places[i]} size={tag} />)}
        {pluses.map((p, i) => (p ? <div key={`plus${i}`} style={{ position: 'absolute', left: p.x - plus / 2, top: p.y - plus / 2, zIndex: 2 }}><Plus index={i} size={plus} /></div> : null))}
      </>}
      {seats.map((p, i) => (
        <div key={i} data-seat={i} style={{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2, zIndex: 2 }}>
          <RingSeat index={i} size={size} selected={selected === i && !covered} more={counts[i] - places[i].length} plusHere={!pluses[i]} left={p.x < center.x - 1} ranks={[ranks.first[i] ?? 0, ranks.other[i] ?? 0]} onSelect={() => onSelect(i)} setHint={setHint} />
        </div>
      ))}
      {hint && tip ? (
        <div className="ring-hint" style={{
          ...rounded(14, 600), position: 'absolute', zIndex: 5, pointerEvents: 'none', width: 'max-content', maxWidth: 240, boxSizing: 'border-box', padding: '9px 12px', borderRadius: 11, lineHeight: 1.45, whiteSpace: 'pre-line',
          background: '#29292d', color: '#f4f4f6', boxShadow: '0 6px 18px rgba(0,0,0,.3)', top: Math.min(Math.max(tip.y, 70), h - 70), transform: 'translateY(-50%)',
          ...(tip.x <= center.x + 1 ? { left: tip.x + size / 2 + 18 } : { right: w - tip.x + size / 2 + 18 }),
        }}>{hint.text}</div>
      ) : null}
    </>
  )
}
