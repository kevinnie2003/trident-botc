// 年度总结图：900 宽的一张夜空长图，和战绩分享图一样用 html-to-image 画。
// 按一局游戏的顺序排（2026-12-18 用户要的，要像血染、别像成绩单）：
//   首夜（你是谁：年度称号画成一枚角色 token、配一句能力，这一年的每一局围成一圈座位，本命角色）
//   白天（提名、投票、高光）、黄昏（命运）、黎明（这一年解锁的成就、同桌、小事、说书人）
// 颜色写死（夜空配浅色字），不跟深色模式走；角色图标先下载成 data URL（下载不到写名字第一个字）
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { IconType } from 'react-icons'
import {
  GiCandles, GiCastle, GiCrossbow, GiDevilMask, GiFangs, GiFarmer, GiFlame, GiGrimReaper, GiHouse, GiLantern,
  GiArcheryTarget, GiBrokenShield, GiHand, GiLaurelsTrophy, GiWindsock, GiMoon, GiMoonClaws, GiNightSleep, GiPointing, GiQuillInk, GiSprout, GiSun, GiSunrise, GiSunset,
} from 'react-icons/gi'
import type { AccountUser } from '../net/protocol'
import { snapshotBlob } from '../ui/snapshot'
import { rounded } from '../ui/kit'
import { teamColor } from '../game/teams'
import { cachedIcons, fetchIcons, lightVars } from '../ai/RecapPoster'
import { locale, t } from '../i18n'
import { winRate } from './stats'
import { partnerKind, type YearReview } from './yearReview'
import { YEAR_BADGES, YEAR_LOOKS } from '../game/community'
import { Avatar } from './avatars'
import { DEFAULT_LOOK, decodeLook, encodeLook, isLook, LOOK_ITEMS, LOOK_SLOTS } from './look'
import { LookFigure } from './LookFigure'
import { RARITY_COLOR, rarityOf } from './lookRarity'
import { RarityTag } from './RarityTag'
import { Star } from 'lucide-react'
import { isRare, type Achievement } from './achievements'
import { badgeOf } from './StatsSummary'
import { longWord } from './StatsView'
import { badgeFace } from './badgeLook'
import { BadgeGlyph } from './badgeIcons'
import { NIGHT_SKY } from './yearReviewSky'
import { SITE } from '../site'

const W = 900
const LIGHT = '#f6f1e2'
const SOFT = 'rgba(246,241,226,0.7)'
const GOLD = '#f0c98a'
const GOOD = '#4aa3ee', GOOD_RGB = '74,163,238'
const EVIL = '#e5533f', EVIL_RGB = '229,83,63'
const INK = '#2a2236'
const SERIF = 'ui-serif, "Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", serif'

/** 每个年度称号 token 上画的图（game-icons 的剪影） */
const TITLE_ICONS: Record<string, IconType> = {
  storyteller: GiQuillInk, teller: GiCandles, mvp: GiLaurelsTrophy, hunter: GiCrossbow, shadow: GiMoonClaws, guardian: GiLantern,
  demon: GiDevilMask, nominator: GiPointing, prey: GiFangs, gallows: GiGrimReaper, survivor: GiHouse,
  regular: GiCastle, streak: GiFlame,
  raiser: GiHand, vane: GiWindsock, target: GiArcheryTarget, undaunted: GiBrokenShield, none: GiNightSleep, newcomer: GiSprout, villager: GiFarmer,
}

/** 夜空里的星星：按 seed 固定位置，每次画出来一样 */
export function Stars({ count, seed }: { count: number; seed: number }) {
  let x = seed * 9301 + 49297
  const rand = () => { x = (x * 9301 + 49297) % 233280; return x / 233280 }
  const stars = Array.from({ length: count }, () => ({ left: rand() * 100, top: rand() * 70, size: 1.5 + rand() * 2.5, alpha: 0.35 + rand() * 0.6 }))
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {stars.map((s, i) => (
        <span key={i} style={{ position: 'absolute', left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, borderRadius: '50%', background: `rgba(255,246,216,${s.alpha})` }} />
      ))}
    </div>
  )
}

const card: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 14, padding: 24, minWidth: 0, boxSizing: 'border-box',
  background: 'rgba(255,255,255,0.08)', borderRadius: 26, border: '2px solid rgba(246,241,226,0.22)',
}
const label: React.CSSProperties = { ...rounded(17, 800), color: SOFT }

/** 阶段分隔：月亮或太阳、大字写阶段、小字写这一段讲什么 */
function Phase({ icon: Icon, name, sub }: { icon: IconType; name: string; sub: string }) {
  const line = <span style={{ flex: 1, height: 2, background: 'linear-gradient(90deg, transparent, rgba(240,201,138,0.55), transparent)' }} />
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 14 }}>
      {line}
      <Icon size={34} color={GOLD} />
      <span style={{ ...rounded(32, 900), color: GOLD, letterSpacing: 2 }}>{name}</span>
      <span style={{ ...rounded(19, 800), color: SOFT }}>{sub}</span>
      {line}
    </div>
  )
}

/**
 * 一圈圈的描边和光晕，垫在里面那一层的后面（外面的框要 position: relative）。
 * 不能用 box-shadow：iPhone、Mac 的 Safari 把页面画成图时会把阴影画偏，还切成方块
 */
function Halo({ radius, rings = [], glow }: { radius: number | '50%'; rings?: [width: number, color: string][]; glow?: { size: number; rgb: string; alpha: number } }) {
  const layer = (out: number, background: string, key: string) => (
    <span key={key} style={{ position: 'absolute', inset: -out, borderRadius: radius === '50%' ? '50%' : radius + out, background }} />
  )
  // 光晕是很多层淡淡的底叠出来的，越往外越少
  const steps = glow ? Math.max(6, Math.min(18, Math.round(glow.size / 2))) : 0
  return (
    <span aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {glow ? Array.from({ length: steps }, (_, i) => layer(glow.size * (1 - i / steps), `rgba(${glow.rgb},${(glow.alpha * 2 * (i + 1) / (steps * (steps + 1))).toFixed(4)})`, `g${i}`)) : null}
      {[...rings].sort((a, b) => b[0] - a[0]).map(([w, c]) => layer(w, c, `r${w}`))}
    </span>
  )
}

/** 一枚角色 token：羊皮纸圆片，中间是图，底下沿着弧写名字 */
function TitleToken({ id, name, size = 290 }: { id: string; name: string; size?: number }) {
  const Icon = TITLE_ICONS[id] ?? GiFarmer
  const r = size / 2
  const arc = r - size * 0.083
  // 中文一个字算 1，英文字母算 0.58，按长短定字号，弧上放得下
  const units = [...name].reduce((n, c) => n + (/[　-鿿＀-￯]/.test(c) ? 1 : 0.58), 0) // i18n-ignore
  const fs = Math.min(size * 0.124, (Math.PI * arc * 0.8) / Math.max(units, 1))
  return (
    <div style={{ position: 'relative', flexShrink: 0, width: size, height: size }}>
    <Halo radius="50%" rings={[[3, '#141834']]} glow={{ size: 34, rgb: '240,201,138', alpha: 0.4 }} />
    <div style={{
      width: size, height: size, borderRadius: '50%', position: 'relative', boxSizing: 'border-box',
      background: 'radial-gradient(circle closest-side, rgba(90,60,20,0) 80%, rgba(90,60,20,0.22) 100%), radial-gradient(circle at 40% 32%, #f7eed6 0%, #e6d4ac 58%, #c9ae7c 100%)',
      border: `6px solid ${GOLD}`,
    }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: size * 0.14, display: 'flex', justifyContent: 'center' }}>
        <Icon size={size * 0.48} color={INK} />
      </div>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: 'absolute', left: -6, top: -6 }}>
        <defs>
          <path id={`arc-${id}`} d={`M ${r - arc} ${r} A ${arc} ${arc} 0 0 0 ${r + arc} ${r}`} />
        </defs>
        <text fill={INK} fontSize={fs} fontWeight={900} fontFamily={SERIF} textAnchor="middle" letterSpacing={units < 6 ? size * 0.014 : 0}>
          <textPath href={`#arc-${id}`} startOffset="50%">{name}</textPath>
        </text>
      </svg>
    </div>
    </div>
  )
}

/** 一句话里的数字放大、上金色（按翻译后的句子找第一个这个数） */
function Said({ text, n, size = 25 }: { text: string; n: number | string; size?: number }) {
  const s = String(n)
  const i = text.indexOf(s)
  return (
    <span style={{ ...rounded(size, 800), lineHeight: 1.35, textWrap: 'balance' }}>
      {i < 0 ? text : <>{text.slice(0, i)}<span style={{ ...rounded(size * 1.7, 900), color: GOLD, margin: '0 4px', fontVariantNumeric: 'tabular-nums' }}>{s}</span>{text.slice(i + s.length)}</>}
    </span>
  )
}

/** 两列的一格格句子 */
function Sayings({ items }: { items: [string, number][] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      {items.map(([text, n]) => (
        <div key={text} style={{ ...card, justifyContent: 'center', padding: '20px 22px', ...(items.length % 2 && text === items[items.length - 1][0] ? { gridColumn: '1 / -1' } : {}) }}>
          <Said text={text} n={n} />
        </div>
      ))}
    </div>
  )
}

/**
 * 这一年的小镇广场：每一局一个座位，围成一圈，从正上方起顺时针、从早到晚；蓝善良红邪恶，实心赢空心输，
 * 当选全场 MVP 的那局座位大一点、金边发光、里面一颗星（2026-12-18 用户要的，星星放在外面看不清）
 */
function TownSquare({ r }: { r: YearReview }) {
  const n = r.seats.length
  // 局少时圈小一点，不然几个座位在大圈上显得空
  const D = n <= 6 ? 460 : n <= 16 ? 520 : 600
  const ring = D / 2 - 44
  const dot = Math.max(14, Math.min(54, ((2 * Math.PI * ring) / Math.max(n, 1)) * 0.6))
  const hasStar = r.seats.some((s) => s.star)
  return (
    <div style={{ ...card, alignItems: 'center', gap: 12, padding: '24px 24px 22px' }}>
      <span style={{ ...label, alignSelf: 'flex-start' }}>{t('你在 {year} 年坐过的每一局', { year: r.year })}</span>
      <div style={{ width: D, height: D, position: 'relative' }}>
        <div style={{ position: 'absolute', inset: 44, borderRadius: '50%', border: '2px dashed rgba(246,241,226,0.18)' }} />
        {r.seats.map((s, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2
          const size = s.star ? Math.max(24, dot * 1.4) : dot
          return <Seat key={i} x={D / 2 + Math.cos(a) * ring} y={D / 2 + Math.sin(a) * ring} size={size} evil={s.evil} win={s.win} star={s.star} />
        })}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, textAlign: 'center' }}>
          <span style={{ ...rounded(n <= 6 ? 96 : 120, 900), lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{r.games}</span>
          <span style={{ ...rounded(26, 900), whiteSpace: 'nowrap' }}>{t('局 · 胜率 {p}%', { p: winRate(r) })}</span>
          <span style={{ ...rounded(20, 800), color: SOFT, marginTop: 6, whiteSpace: 'nowrap' }}>{r.hours ? t('约 {h} 小时 · {s} 个剧本', { h: r.hours, s: r.scripts }) : t('{n} 个剧本', { n: r.scripts })}</span>
        </div>
      </div>
      <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 26px', ...rounded(20, 800) }}>
        {r.good.games > 0 && <Legend c={GOOD} fill text={t('善良 {n} 局 · 胜率 {p}%', { n: r.good.games, p: winRate(r.good) })} />}
        {r.evil.games > 0 && <Legend c={EVIL} fill text={t('邪恶 {n} 局 · 胜率 {p}%', { n: r.evil.games, p: winRate(r.evil) })} />}
      </div>
      <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: '8px 26px', ...rounded(18, 800), color: SOFT, paddingBottom: 2 }}>
        <Legend c={LIGHT} fill text={t('实心是赢')} />
        <Legend c={LIGHT} text={t('空心是输')} />
        {hasStar ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <span style={{ position: 'relative', width: 26, height: 26 }}><Seat x={13} y={13} size={26} evil={false} win star /></span>
            {t('当选全场 MVP')}
          </span>
        ) : null}
      </div>
    </div>
  )
}

/** 一个座位（x、y 是圆心） */
function Seat({ x, y, size, evil, win, star }: { x: number; y: number; size: number; evil: boolean; win: boolean; star: boolean }) {
  const c = evil ? EVIL : GOOD
  return (
    <span style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size }}>
    {star ? <Halo radius="50%" rings={[[Math.max(2, size * 0.06), c]]} glow={{ size: size * 0.45, rgb: '240,201,138', alpha: 0.75 }} /> : win ? <Halo radius="50%" glow={{ size: size * 0.3, rgb: evil ? EVIL_RGB : GOOD_RGB, alpha: 0.45 }} /> : null}
    <span style={{
      position: 'absolute', inset: 0, borderRadius: '50%', boxSizing: 'border-box',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: win ? c : star ? '#1b1d3c' : 'rgba(20,24,52,0.75)',
      border: star ? `${Math.max(3, size * 0.12)}px solid ${GOLD}` : `${Math.max(2.5, size * 0.12)}px solid ${c}`,
    }}>
      {star ? <span style={{ fontSize: size * 0.62, lineHeight: 1, color: win ? '#fff8e6' : GOLD, marginTop: -size * 0.04 }}>★</span> : null}
    </span>
    </span>
  )
}

function Legend({ c, fill, text }: { c: string; fill?: boolean; text: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
      <span style={{ width: 16, height: 16, borderRadius: '50%', boxSizing: 'border-box', border: `3px solid ${c}`, background: fill ? c : 'transparent' }} />
      {text}
    </span>
  )
}

/** 这一年解锁的一枚成就：夜空底上黑底徽章看不见，外面都加一圈，稀有的是金圈带星 */
function YearBadge({ a }: { a: Achievement }) {
  const b = badgeOf(a)
  if (!b) return null
  const rare = isRare(a.id, a.level)
  const name = b.now.name()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <span style={{
        position: 'relative', padding: 4, borderRadius: '50%', boxSizing: 'border-box',
        border: rare ? `4px solid ${GOLD}` : '3px solid rgba(246,241,226,0.45)', margin: rare ? 0 : 1,
      }}>
        <span style={{ width: 78, height: 78, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', ...badgeFace(a.id, a.level, a.levels, true, 3) }}>
          <BadgeGlyph name={b.now.icon} size={42} />
        </span>
        {rare ? (
          <span style={{ position: 'absolute', left: -7, top: -5, width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: GOLD, color: INK }}>
            <Star size={18} strokeWidth={2.5} fill="currentColor" />
          </span>
        ) : null}
      </span>
      <span style={{ ...rounded(longWord(name) ? 15 : 19, 900), maxWidth: '100%', textAlign: 'center', lineHeight: 1.2, overflowWrap: 'break-word' }}>{name}</span>
    </div>
  )
}

function RoleIcon({ r, src }: { r: NonNullable<YearReview['topRole']>; src: string | null }) {
  if (src) return <img src={src} alt="" style={{ width: 132, height: 132, objectFit: 'contain', display: 'block', flexShrink: 0 }} />
  const color = r.team ? teamColor(r.team) : r.evil ? 'var(--demon)' : 'var(--townsfolk)'
  return (
    <span style={{ width: 116, height: 116, margin: 8, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: color, color: LIGHT, ...rounded(52, 900) }}>
      {[...r.role][0] ?? '?'}
    </span>
  )
}

/** 头像画成一枚小 token */
function AvatarToken({ avatar, name }: { avatar?: string; name: string }) {
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <Halo radius="50%" rings={[[4, GOLD]]} glow={{ size: 18, rgb: '240,201,138', alpha: 0.35 }} />
      <div style={{ position: 'relative' }}><Avatar avatar={avatar} name={name} size={96} filled /></div>
    </div>
  )
}

/** 图上只写名字、画头像（社区里别人分享的也用这张图） */
type PosterUser = Pick<AccountUser, 'username' | 'avatar'>

const duration = (min: number) => (min >= 60 ? t('{h} 小时 {m} 分', { h: Math.floor(min / 60), m: min % 60 }) : t('{m} 分钟', { m: min }))

export function YearPoster({ user, r, icons }: { user: PosterUser; r: YearReview; icons: Record<string, string | null> }) {
  const played = r.games > 0
  const deaths = r.death.night + r.death.executed + r.death.day + r.death.alive
  const latest = r.latest ? new Date(2000, 0, 1, r.latest.hour, r.latest.minute).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : ''
  const hostFirst = !!r.host && r.host.games >= r.games
  const hostLine = r.host ? (
    <div style={{ ...card, padding: '22px 24px' }}>
      <span style={{ ...rounded(25, 800), lineHeight: 1.5 }}>
        {hostFirst
          ? r.host.likes ? t('这一年你带了 {n} 局，为 {p} 人次讲了故事，收到 {l} 个赞。', { n: r.host.games, p: r.host.players, l: r.host.likes }) : t('这一年你带了 {n} 局，为 {p} 人次讲了故事。', { n: r.host.games, p: r.host.players })
          : r.host.likes ? t('你还当了 {n} 局说书人，为 {p} 人次讲了故事，收到 {l} 个赞。', { n: r.host.games, p: r.host.players, l: r.host.likes }) : t('你还当了 {n} 局说书人，为 {p} 人次讲了故事。', { n: r.host.games, p: r.host.players })}
      </span>
    </div>
  ) : null
  // 一次都没有的不写（“你在夜里死去 0 次”）
  const some = (list: [string, number][]) => list.filter(([, n]) => n > 0)
  const day = some([
    [t('你举起了 {n} 次手', { n: r.votes }), r.votes],
    [t('你发起了 {n} 次提名', { n: r.nominations }), r.nominations],
    [t('你被提名了 {n} 次', { n: r.nominated }), r.nominated],
    [t('你亲手投出了 {n} 个恶魔', { n: r.votedDemon }), r.votedDemon],
    [t('大家把全场 MVP 投给了你 {n} 次', { n: r.peerMvp }), r.peerMvp],
    ...(r.bestStreak >= 2 ? [[t('你最多连赢了 {n} 局', { n: r.bestStreak }), r.bestStreak] as [string, number]] : []),
  ])
  const dusk = some([
    [t('你在夜里死去 {n} 次', { n: r.death.night }), r.death.night],
    [t('你被送上绞架 {n} 次', { n: r.death.executed }), r.death.executed],
    [t('白天你还意外死了 {n} 次', { n: r.death.day }), r.death.day],
    [t('你活着看到了 {n} 次结局', { n: r.death.alive }), r.death.alive],
  ])
  const facts: string[] = [
    ...(r.longest ? [t('最长的一局打了 {time}（{name}）', { time: duration(r.longest.minutes), name: r.longest.name })] : []),
    ...(r.biggest ? [t('人最多的一局坐了 {n} 人（{name}）', { n: r.biggest.players, name: r.biggest.name })] : []),
    ...(r.latest ? [t('最晚的一局 {time} 才散场', { time: r.latest.hour < 6 ? t('凌晨 {time}', { time: latest }) : latest })] : []),
  ]
  const p = r.partner
  const kind = p && partnerKind(p)
  const partnerText = !p ? '' : kind === 'accomplice'
    ? t('你们一起坐过 {n} 局，一起当邪恶赢了 {w} 局，是一对好共犯。', { n: p.games, w: p.evilWins })
    : kind === 'rival'
      ? t('你们一起坐过 {n} 局，当了 {a} 次对手，是一对老冤家。', { n: p.games, a: p.against.games })
      : kind === 'opposed' ? t('你们一起坐过 {n} 局，每次都是对手。', { n: p.games })
      : p.same.wins ? t('你们一起坐过 {n} 局，同一阵营 {s} 次，赢了 {w} 次。', { n: p.games, s: p.same.games, w: p.same.wins })
        : t('你们一起坐过 {n} 局，同一阵营 {s} 次，还没赢过。', { n: p.games, s: p.same.games })
  // 一共当过几个角色，其中几次恶魔、几次爪牙；unique：每个角色都只当过一次
  const roles = (unique: boolean) => {
    const v = { n: r.roles, d: r.demon, m: r.minion }
    if (r.demon && r.minion) return unique ? t('你一共当过 {n} 个角色，没有一个重样，其中恶魔 {d} 次、爪牙 {m} 次', v) : t('一共当过 {n} 个角色，其中恶魔 {d} 次、爪牙 {m} 次', v)
    if (r.demon) return unique ? t('你一共当过 {n} 个角色，没有一个重样，其中恶魔 {d} 次', v) : t('一共当过 {n} 个角色，其中恶魔 {d} 次', v)
    if (r.minion) return unique ? t('你一共当过 {n} 个角色，没有一个重样，其中爪牙 {m} 次', v) : t('一共当过 {n} 个角色，其中爪牙 {m} 次', v)
    return unique ? t('你一共当过 {n} 个角色，没有一个重样', v) : t('一共当过 {n} 个角色', v)
  }
  const badges = r.unlocked.slice(0, YEAR_BADGES)
  const base = { ...(decodeLook(user.avatar) ?? DEFAULT_LOOK), hand: 'none', pet: 'none' }
  const looks = r.looks.slice(0, YEAR_LOOKS).flatMap((k) => { const [s, id] = k.split('.'), slot = LOOK_SLOTS.find((x) => x === s), item = slot && LOOK_ITEMS[slot].find((x) => x.id === id); return slot && item ? [{ slot, item }] : [] })
  const dawn = !!(badges.length || looks.length || p || facts.length || (r.host && !hostFirst))

  return (
    <div style={{ ...lightVars, width: W, boxSizing: 'border-box', position: 'relative', overflow: 'hidden', background: NIGHT_SKY, color: LIGHT, padding: '52px 48px 40px' }}>
      <Stars count={130} seed={3} />
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* 头像、名字、年份 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <Halo radius="50%" rings={[[4, '#d4d0c8']]} />
            <div style={{ position: 'relative' }}><Avatar avatar={user.avatar} name={user.username} size={84} filled /></div>
          </div>
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
            <div style={{ ...rounded(34, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.username}</div>
            <div style={{ ...rounded(20, 800), color: SOFT }}>{t('我的钟楼之年')}</div>
          </div>
          <div style={{ ...rounded(88, 900), lineHeight: 0.9, letterSpacing: 2, color: GOLD }}>{r.year}</div>
        </div>

        <Phase icon={GiMoon} name={t('首夜')} sub={t('你是谁')} />

        {/* 年度称号：一枚 token 配一句能力 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 30, padding: '8px 4px' }}>
          {isLook(user.avatar) ? (
            // 穿了装扮的画全身，年度称号的 token 压在脚边
            <div style={{ position: 'relative', flexShrink: 0, width: 300, paddingBottom: 46 }}>
              <div style={{ position: 'relative', width: 276 }}>
                <Halo radius={30} rings={[[6, GOLD], [9, '#141834']]} glow={{ size: 38, rgb: '240,201,138', alpha: 0.4 }} />
                <div style={{ position: 'relative' }}><LookFigure code={user.avatar!} size={276} radius={30} /></div>
              </div>
              <div style={{ position: 'absolute', right: -14, bottom: 0 }}><TitleToken id={r.title.id} name={r.title.name} size={164} /></div>
            </div>
          ) : <TitleToken id={r.title.id} name={r.title.name} />}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={{ ...rounded(19, 800), color: GOLD, letterSpacing: 2 }}>{t('年度称号')}</span>
            <span style={{ ...rounded(50, 900), lineHeight: 1.1, overflowWrap: 'anywhere' }}>{r.title.name}</span>
            <span style={{ fontFamily: SERIF, fontSize: 27, fontWeight: 700, lineHeight: 1.5, paddingLeft: 16, borderLeft: `4px solid ${GOLD}`, textWrap: 'balance', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{r.title.ability}</span>
            <span style={{ ...rounded(20, 800), color: GOLD }}>{r.title.why}</span>
          </div>
        </div>

        {hostFirst ? hostLine : null}

        {played ? (
          <>
            <TownSquare r={r} />

            {/* 每个角色都只当过一次时，本命角色没有意义，只写当过几个角色 */}
            {r.topRole && r.topRole.games >= 2 ? (
              <div style={card}>
                <span style={label}>{t('本命角色')}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                  <RoleIcon r={r.topRole} src={r.topRole.icon ? icons[r.topRole.icon] ?? null : null} />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ ...rounded(46, 900), lineHeight: 1.1, overflowWrap: 'anywhere' }}>{r.topRole.role}</span>
                    <span style={{ ...rounded(22, 800), color: SOFT }}>{r.topRole.wins ? t('拿到 {n} 次，赢了 {w} 次', { n: r.topRole.games, w: r.topRole.wins }) : t('拿到 {n} 次，还没赢过', { n: r.topRole.games })}</span>
                    <span style={{ ...rounded(20, 700), color: SOFT }}>{roles(false)}</span>
                  </div>
                </div>
              </div>
            ) : r.roles >= 2 ? (
              <div style={{ ...card, padding: '20px 24px' }}>
                <span style={{ ...rounded(24, 800), lineHeight: 1.45 }}>{roles(true)}</span>
              </div>
            ) : null}

            {day.length ? (
              <>
                <Phase icon={GiSun} name={t('白天')} sub={t('提名与投票')} />
                <Sayings items={day} />
              </>
            ) : null}

            {deaths ? (
              <>
                <Phase icon={GiSunset} name={t('黄昏')} sub={t('命运')} />
                <Sayings items={dusk} />
              </>
            ) : null}
          </>
        ) : null}

        {dawn ? <Phase icon={GiSunrise} name={t('黎明')} sub={badges.length ? t('成就与同桌') : t('同桌与小事')} /> : null}

        {badges.length ? (
          <div style={{ ...card, gap: 20 }}>
            <Said text={r.rare ? t('这一年你解锁了 {n} 个成就，其中 {r} 个稀有', { n: r.unlockedCount, r: r.rare }) : t('这一年你解锁了 {n} 个成就', { n: r.unlockedCount })} n={r.unlockedCount} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '20px 12px' }}>
              {badges.map((a) => <YearBadge key={a.id} a={a} />)}
            </div>
          </div>
        ) : null}

        {looks.length ? (
          <div style={{ ...card, gap: 20 }}>
            <Said text={t('这一年你解锁了 {n} 件装扮', { n: r.lookCount })} n={r.lookCount} />
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${YEAR_LOOKS}, 1fr)`, gap: 12 }}>
              {looks.map(({ slot, item }) => (
                <div key={slot + item.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <div style={{ position: 'relative' }}><Halo radius={24} rings={[[4, RARITY_COLOR[rarityOf(slot, item.id)]]]} /><div style={{ position: 'relative' }}><LookFigure code={encodeLook({ ...base, ...(slot === 'hair' ? { hat: 'none' } : {}), [slot]: item.id })} slot={slot} size={126} radius={24} /></div></div>
                  <span style={{ ...rounded(19, 900), textAlign: 'center', lineHeight: 1.2 }}>{item.name()}</span>
                  <RarityTag rarity={rarityOf(slot, item.id)} size={15} />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {p ? (
          <div style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 22 }}>
            <div style={{ display: 'flex', flexShrink: 0 }}>
              <AvatarToken avatar={user.avatar} name={user.username} />
              <div style={{ marginLeft: -18 }}><AvatarToken avatar={p.avatar} name={p.name} /></div>
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={label}>{t('最佳同桌')}</span>
              <span style={{ ...rounded(34, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
              <span style={{ ...rounded(21, 800), color: SOFT, lineHeight: 1.45, textWrap: 'balance', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{partnerText}</span>
            </div>
          </div>
        ) : null}

        {facts.length ? (
          <div style={{ ...card, gap: 12 }}>
            {facts.map((f) => <span key={f} style={{ ...rounded(23, 800), lineHeight: 1.45 }}>{f}</span>)}
          </div>
        ) : null}

        {r.host && !hostFirst ? hostLine : null}

        {!played && !r.host ? (
          <div style={{ ...rounded(24, 800), color: SOFT, textAlign: 'center', padding: '20px 0' }}>{t('登录后入座的对局才会记进战绩，明年见！')}</div>
        ) : null}

        <div style={{ ...rounded(17, 800), color: SOFT, textAlign: 'center', marginTop: 10 }}>{t('三叉戟魔典 · {site}', { site: SITE })}</div>
      </div>
    </div>
  )
}

/** 社区的帖子里：同一张图按宽度缩小，直接显示在页面上 */
export function YearPosterView({ user, r }: { user: PosterUser; r: YearReview }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ scale: 0, height: 0 })
  const icon = r.topRole?.icon
  const [icons, setIcons] = useState(() => cachedIcons(icon ? [icon] : []))
  useEffect(() => {
    if (!icon) return
    let alive = true
    void fetchIcons([icon], 6000).then(() => { if (alive) setIcons(cachedIcons([icon])) })
    return () => { alive = false }
  }, [icon])
  useLayoutEffect(() => {
    const measure = () => {
      const scale = (box.current?.clientWidth ?? 0) / W
      setSize({ scale, height: (inner.current?.offsetHeight ?? 0) * scale })
    }
    measure()
    const ob = new ResizeObserver(measure)
    if (box.current) ob.observe(box.current)
    if (inner.current) ob.observe(inner.current)
    return () => ob.disconnect()
  }, [])
  return (
    <div ref={box} style={{ width: '100%', height: size.height, overflow: 'hidden', position: 'relative' }}>
      <div ref={inner} style={{ position: 'absolute', left: 0, top: 0, width: W, transformOrigin: '0 0', transform: `scale(${size.scale})` }}><YearPoster user={user} r={r} icons={icons} /></div>
    </div>
  )
}

/** 画成图：放在屏幕外面渲染一次，截图，拿掉 */
export async function renderYearPoster(user: PosterUser, r: YearReview): Promise<Blob | null> {
  const urls = r.topRole?.icon ? [r.topRole.icon] : []
  // 到点那会儿看的人多，图标下得慢：没下来再试一次，别画成一个字
  for (let i = 0; i < 2 && Object.values(cachedIcons(urls)).some((x) => !x); i++) await fetchIcons(urls, 7000)
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;pointer-events:none;`
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    root.render(<YearPoster user={user} r={r} icons={cachedIcons(urls)} />)
    for (let i = 0; i < 100 && !host.firstElementChild; i++) await new Promise((res) => setTimeout(res, 20))
    const node = host.firstElementChild as HTMLElement | null
    if (!node) return null
    await Promise.all([...node.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
    if (document.fonts?.ready) await document.fonts.ready
    return await snapshotBlob(node, { pixelRatio: 2, width: W, backgroundColor: '#141834', skipFonts: true, cacheBust: false })
  } catch {
    return null
  } finally {
    root.unmount()
    host.remove()
  }
}
