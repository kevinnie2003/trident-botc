// 结算页的“本局道具”：谁扔得最多、谁被扔得最多、决斗谁赢得最多（中转算好的，见 net/giftTally.ts）。没人扔过道具就没有这张卡片。
// 玩家和说书人的结算页、战绩里点开一局都用
import { HOST_SEAT, TELLER_LOOK } from '../account/crowd'
import { LazyAvatar } from '../account/LazyAvatar'
import type { GiftTally, GiftTop } from '../net/giftTally'
import { isEnglish, t } from '../i18n'
import { GiftIcon } from '../ui/GiftArt'
import { rounded } from '../ui/kit'

const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`

export function GiftTallyCard({ gifts, names, avatars }: { gifts?: GiftTally; names: string[]; avatars?: string[] }) {
  if (!gifts) return null
  const nameOf = (seat: number) => {
    if (seat === HOST_SEAT) return t('说书人')
    const name = names[seat]?.trim()
    return name ? t('{n}号 {name}', { n: seat + 1, name }) : t('{n}号', { n: seat + 1 })
  }
  const row = (title: string, top: GiftTop | undefined, count: (n: number) => string) => {
    if (!top) return null
    // 并列的最多写三个人，再多写“等几人”
    const faces = top.seats.slice(0, 3), more = top.seats.length > 3
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <span style={{ display: 'flex', flexShrink: 0 }}>
          {faces.map((seat, i) => (
            <span key={seat} style={{ display: 'flex', marginLeft: i ? -18 : 0, borderRadius: '50%', boxShadow: '0 0 0 2px var(--paper)' }}>
              <LazyAvatar avatar={seat === HOST_SEAT ? TELLER_LOOK : avatars?.[seat] || undefined} name={seat === HOST_SEAT ? t('说书人') : names[seat]?.trim() || String(seat + 1)} size={44} />
            </span>
          ))}
        </span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
          <span style={{ ...rounded(13, 700), color: dim(60) }}>{title}</span>
          {/* 一行放不下就在两个人中间换行，不拆开名字 */}
          <span style={{ ...rounded(16, 900), display: 'flex', flexWrap: 'wrap', columnGap: isEnglish ? 4 : 0 }}>
            {faces.map((seat, i) => <span key={seat} style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{nameOf(seat)}{i < faces.length - 1 ? isEnglish ? ',' : '、' : ''}</span>)}
            {more ? <span>{t('等 {n} 人##道具', { n: top.seats.length })}</span> : null}
          </span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <GiftIcon what={top.what ?? 'duel'} size={28} />
          <span style={{ ...rounded(16, 900), whiteSpace: 'nowrap' }}>{count(top.n)}</span>
        </span>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--paper)', flexShrink: 0, minWidth: 0 }}>
      <div style={rounded(18, 900)}>{t('本局道具')}</div>
      {row(t('扔得最多'), gifts.by, (n) => t('{n} 个##道具', { n }))}
      {row(t('被扔最多'), gifts.to, (n) => t('{n} 个##道具', { n }))}
      {row(t('决斗赢得最多'), gifts.duel, (n) => t('赢 {n} 次##道具', { n }))}
    </div>
  )
}
