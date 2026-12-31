// 抽卡页的第二层：怎么得抽卡券、全部奖品和概率、用碎片兑换。规则在 drawPool.ts
import { useMemo, useState } from 'react'
import { showAlert } from '../ui/Alert'
import { Sheet } from '../ui/Sheet'
import { SFIcon } from '../ui/SFIcon'
import { useCompact } from '../ui/compact'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { BADGE_TICKETS, DAILY_TICKETS, type DrawState, GAME_TICKETS, MIN_MINUTES, MIN_PLAYERS, MVP_TICKETS, ODDS, POOL, PRICE, type Prize, prizeOf, SHARDS } from './drawPool'
import { exchange } from './drawStore'
import { encodeLook, INSPIRED, LOOK_ITEMS, type Look, type LookSlot } from './look'
import { LookFigure } from './LookFigure'
import { PartStage, PartThumb } from './FxParts'
import { RARITY_COLOR, RARITY_NAME } from './lookRarity'
import { RarityTag } from './RarityTag'

export const Shard = ({ size = 17 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden><path d="M12 2l6.500 7L12 22 5.500 9Z" fill="#8fd8ff" /><path d="M12 2l6.500 7H12Z" fill="#d8f3ff" /><path d="M12 9v13L5.500 9Z" fill="#5fb0e8" /></svg>
const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`
/** 换上这一份的样子；整套的连头像框一起，道具不穿在身上 */
export const wearOf = (p: Prize): Partial<Look> => ({ ...Object.fromEntries(p.items.filter((x) => x.slot !== 'gift').map((x) => [x.slot, x.id])), ...(p.items.length > 1 ? { frame: p.id.slice(4) } : {}) })

/** 问一句再用碎片兑换（抽卡页、装扮页都用） */
export const askSwap = (p: Prize, setBusy: (busy: boolean) => void) => showAlert({
  title: t('兑换“{name}”', { name: p.name() }), message: t('使用 {n} 片碎片。', { n: PRICE[p.rarity] }),
  buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('兑换'), action: () => {
    setBusy(true)
    exchange(p.id).catch((e: Error) => showAlert({ title: t('兑换失败'), message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  } }],
})

export function PrizeSheet({ base, state, busy, onSwap, onWear, onClose }: { base: Look; state: DrawState | null; busy: boolean; onSwap: (p: Prize) => void; onWear: (wear: Partial<Look>) => void; onClose: () => void }) {
  const compact = useCompact()
  const [sel, setSel] = useState<string | null>(null)
  useBackLayer(true, onClose)
  const owned = useMemo(() => new Set(state?.owned), [state]), picked = sel ? prizeOf(sel) : undefined, first = picked?.items[0]
  const line = (label: string, n: string) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, ...rounded(14.5, 700) }}><span style={{ flex: 1, minWidth: 0, color: dim(75) }}>{label}</span><span style={rounded(15, 900)}>{n}</span></div>
  )
  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 820px)" height="min(calc(100vh - 48px), 800px)">
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 14, padding: compact ? '12px 16px 10px' : '26px 30px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div style={{ ...rounded(compact ? 22 : 30, 900), flex: 1, minWidth: 0 }}>{t('卡池')}</div>
          {state ? <span aria-label={t('碎片')} style={{ ...rounded(16, 900), display: 'flex', alignItems: 'center', gap: 5, marginRight: 4 }}><Shard />{state.shards}</span> : null}
          <button data-close onClick={onClose} style={{ ...rounded(16, 800), height: 38, padding: '0 16px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }}>{t('完成')}</button>
        </div>
        <div className="scroll-y scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 22, padding: '0 7px', margin: '0 -7px' }}>
          <div style={{ padding: '14px 16px', borderRadius: 18, background: 'var(--panel2)', display: 'flex', flexDirection: 'column', gap: 7, flexShrink: 0 }}>
            <div style={{ ...rounded(16, 900), marginBottom: 2 }}>{t('获得抽卡券')}</div>
            {line(t('参加或主持一局'), `+${GAME_TICKETS}`)}
            {line(t('获评 MVP'), `+${MVP_TICKETS}`)}
            {line(t('达成成就'), `+${BADGE_TICKETS[0]}`)}
            {line(t('达成稀有成就'), `+${BADGE_TICKETS[1]}`)}
            <div style={{ ...rounded(12.5, 600), color: dim(55), lineHeight: 1.5, marginTop: 2 }}>{t('限 {p} 人以上、{m} 分钟以上的对局，每天最多 {n} 张', { p: MIN_PLAYERS, m: MIN_MINUTES, n: DAILY_TICKETS })}</div>
          </div>
          <div style={{ padding: '14px 16px', borderRadius: 18, background: 'var(--panel2)', display: 'flex', flexDirection: 'column', gap: 7, flexShrink: 0, marginTop: -8 }}>
            <div style={{ ...rounded(16, 900), marginBottom: 2 }}>{t('碎片兑换')}</div>
            <div style={{ ...rounded(14.5, 700), color: dim(75), lineHeight: 1.5 }}>{t('抽到已拥有的装扮会转为碎片，碎片可兑换卡池中的任意一件。')}</div>
            {([3, 2, 1] as const).map((k) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, ...rounded(14.5, 700) }}>
                <span style={{ flex: 1, minWidth: 0, color: dim(75) }}>{RARITY_NAME[k]()}</span>
                <span style={{ color: dim(60) }}>{t('重复得 {n}', { n: SHARDS[k] })}</span>
                <span style={{ ...rounded(15, 900), minWidth: 62, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}><Shard size={15} />{PRICE[k]}</span>
              </div>
            ))}
          </div>
          {([3, 2, 1] as const).map((k) => {
            const list = POOL.filter((p) => p.rarity === k)
            return (
              <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <i style={{ width: 11, height: 11, borderRadius: 3, transform: 'rotate(45deg)', background: RARITY_COLOR[k], margin: '0 3px', flexShrink: 0 }} />
                  <span style={rounded(18, 900)}>{RARITY_NAME[k]()}</span>
                  <span style={{ ...rounded(13.5, 700), color: dim(55) }}>{t('概率 {n}%', { n: ODDS[k] })}</span>
                  <span style={{ flex: 1 }} />
                  {state ? <span style={{ ...rounded(13.5, 700), color: dim(55) }}>{list.filter((p) => owned.has(p.id)).length}/{list.length}</span> : null}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${k === 3 ? (compact ? 3 : 6) : compact ? 4 : 8}, minmax(0, 1fr))`, gap: compact ? '14px 10px' : '16px 12px' }}>
                  {list.map((p) => {
                    const has = owned.has(p.id), { slot, id } = p.items[0], bg = slot === 'bg', worn = slot in LOOK_ITEMS
                    return (
                      <button key={p.id} className="dp-item" aria-pressed={sel === p.id} onClick={() => setSel(p.id)} style={{ '--c': RARITY_COLOR[k] } as React.CSSProperties}>
                        <span className={k === 3 ? 'dp-tile dp-tall' : 'dp-tile'}>
                          {worn ? <LookFigure code={encodeLook({ ...base, ...(slot === 'hair' || slot === 'face' ? { hat: 'none' } : {}), ...wearOf(p) })} {...(k === 3 ? {} : { slot: slot as LookSlot, bare: !bg })} size={100} radius={0} />
                            : <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', borderRadius: 17, overflow: 'hidden' }}><PartThumb part={slot} id={id} look={base} size={100} radius={0} bare /></span>}
                          {has ? <span className="dp-has"><SFIcon name="checkmark" size={12} weight="bold" /></span> : null}
                        </span>
                        <span style={{ ...rounded(k === 3 ? 13.5 : 12, 800), textAlign: 'center', lineHeight: 1.2 }}>{p.name()}</span>
                        {has ? null : <span style={{ ...rounded(12.5, 900), display: 'flex', alignItems: 'center', gap: 3, marginTop: -2, opacity: (state?.shards ?? 0) >= PRICE[k] ? 1 : 0.5 }}><Shard size={13} />{PRICE[k]}</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
          <div style={{ ...rounded(12.5, 600), color: dim(55), lineHeight: 1.5, paddingBottom: 14 }}>{t('集齐全部传说之前，传说不会重复。')}</div>
        </div>
        {picked ? (
          <div className="st-raised" style={{ flexShrink: 0, padding: 12, borderRadius: 18, background: 'var(--paper)', display: 'flex', alignItems: 'center', gap: 13 }}>
            {first && first.slot !== 'frame' && !(first.slot in LOOK_ITEMS) ? <PartStage key={picked.id} part={first.slot as 'move'} id={first.id} look={base} width={74} /> : <LookFigure key={picked.id} live code={encodeLook({ ...base, ...wearOf(picked) })} size={74} radius={12} />}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 5 }}>
              <div style={rounded(16, 900)}>{picked.name()}</div>
              <RarityTag rarity={picked.rarity} size={11.5} />
              <div style={{ ...rounded(13, 700), color: dim(60) }}>{owned.has(picked.id) ? t('已拥有') : t('碎片 {have}/{need}', { have: state?.shards ?? 0, need: PRICE[picked.rarity] })}</div>
              {INSPIRED[picked.id] ? <div style={{ ...rounded(13, 700), color: dim(60) }}>{t('灵感来源：{name}', { name: INSPIRED[picked.id] })}</div> : null}
            </div>
            {owned.has(picked.id)
              ? first?.slot === 'gift' ? null : <button onClick={() => onWear(wearOf(picked))} style={{ ...rounded(15.5, 900), height: 42, padding: '0 18px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap' }}>{t('换上##装扮')}</button>
              : <button disabled={busy || (state?.shards ?? 0) < PRICE[picked.rarity]} onClick={() => onSwap(picked)} style={{ ...rounded(15.5, 900), height: 42, padding: '0 18px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap', opacity: busy || (state?.shards ?? 0) < PRICE[picked.rarity] ? 0.35 : 1 }}>{t('兑换')}</button>}
          </div>
        ) : null}
      </div>
    </Sheet>
  )
}
