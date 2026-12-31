// 抽卡页（从装扮页、“我的”打开）：整屏一套传说当主角，左右滑换一套，下面抽一次、抽十次。奖品和概率在 PrizeSheet.tsx，规则在 drawPool.ts，结果由中转定。
// 不跟深浅色走，一直是暗的，和抽卡动画（DrawStage.tsx）接得上
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './draw.css'
import { showAlert } from '../ui/Alert'
import { SFIcon } from '../ui/SFIcon'
import { LoadState } from '../ui/LoadState'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { type Drawn, EPIC_PITY, LEGEND_PITY, POOL, PRICE, type Prize, prizeOf, type DrawRarity } from './drawPool'
import { PrizeSheet, wearOf } from './PrizeSheet'
import { draw, exchange, loadDraw, useDrawState } from './drawStore'
import { type DrawPrize, DrawStage } from './DrawStage'
import { encodeLook, INSPIRED, type Look } from './look'
import { LookFigure, LookScene } from './LookFigure'
import type { FxSet } from './lookFxArt'
import { RARITY_COLOR } from './lookRarity'
import { RarityTag } from './RarityTag'

const SETS = POOL.filter((p) => p.rarity === 3)
const stagePrize = (g: Drawn): DrawPrize[] => {
  const p = prizeOf(g.prize)
  if (!p) return []
  return [{ name: p.name(), rarity: p.rarity, wear: wearOf(p), shards: g.shards, ...(p.items.length > 1 ? { set: p.id.slice(4) as FxSet } : { slot: p.items[0].slot, id: p.items[0].id }) }]
}
const Ticket = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M3 6.500h18v3.600a2 2 0 0 0 0 3.800v3.600H3v-3.600a2 2 0 0 0 0-3.800Z" fill="#ffd46a" /><path d="M14.500 8.500v7" stroke="#6b4a10" strokeWidth="1.700" strokeDasharray="1.700 1.500" /></svg>
const Shard = () => <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden><path d="M12 2l6.500 7L12 22 5.500 9Z" fill="#8fd8ff" /><path d="M12 2l6.500 7H12Z" fill="#d8f3ff" /><path d="M12 9v13L5.500 9Z" fill="#5fb0e8" /></svg>

export function DrawPage({ base, onWear, onClose }: { base: Look; onWear: (wear: Partial<Look>) => void; onClose: () => void }) {
  const state = useDrawState()
  const [error, setError] = useState(''), [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pool, setPool] = useState(false)
  const [stage, setStage] = useState<{ n: number; times: 1 | 10; prizes: DrawPrize[] } | null>(null)
  const owned = useMemo(() => new Set(state?.owned), [state])
  // 先看还没有的那一套
  const [at, setAt] = useState(() => Math.max(0, SETS.findIndex((p) => !owned.has(p.id))))
  const slides = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null)
  useBackLayer(true, onClose)
  useBackLayer(!!stage, () => setStage(null))
  useEffect(() => {
    let alive = true
    loadDraw().then(() => { if (alive) setError('') }).catch((e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [tries])
  const show = (i: number, smooth = false) => {
    const el = slides.current, to = (i + SETS.length) % SETS.length
    setAt(to)
    el?.scrollTo({ left: to * el.clientWidth, behavior: smooth && Math.abs(to - at) === 1 ? 'smooth' : 'instant' })
  }
  const first = useRef(at)
  useLayoutEffect(() => { const el = slides.current; el?.scrollTo({ left: first.current * el.clientWidth, behavior: 'instant' }) }, [])
  useEffect(() => {
    const el = strip.current, on = el?.children[at] as HTMLElement | undefined
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.clientWidth) / 2, behavior: 'smooth' })
  }, [at])

  const run = (title: string, job: () => Promise<unknown>) => {
    setBusy(true)
    job().catch((e: Error) => showAlert({ title, message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  }
  const go = (times: 1 | 10) => run(t('抽卡失败'), async () => {
    const got = await draw(times)
    setStage((s) => ({ n: (s?.n ?? 0) + 1, times, prizes: got.flatMap(stagePrize) }))
  })
  const swap = (p: Prize) => showAlert({
    title: t('兑换“{name}”', { name: p.name() }), message: t('使用 {n} 片碎片。', { n: PRICE[p.rarity] }),
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('兑换'), action: () => run(t('兑换失败'), () => exchange(p.id)) }],
  })
  const cur = SETS[at], code = (p: Prize) => encodeLook({ ...base, ...wearOf(p) }), has = owned.has(cur.id)

  const button = (times: 1 | 10) => (
    <button className={times === 10 ? 'dp-go dp-ten' : 'dp-go'} disabled={busy || !state || state.tickets < times} onClick={() => go(times)}>
      <span style={rounded(19, 900)}>{times === 1 ? t('抽一次') : t('抽十次')}</span>
      <span className="dp-cost" style={rounded(14, 900)}><Ticket />{times}</span>
    </button>
  )
  const pity = (rarity: DrawRarity, left: number) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: 7, ...rounded(13, 700) }}>
      <i style={{ width: 8, height: 8, borderRadius: 2, transform: 'rotate(45deg)', background: RARITY_COLOR[rarity], flexShrink: 0 }} />
      {rarity === 3 ? t('{n} 抽内必得传说', { n: left }) : t('{n} 抽内必得史诗', { n: left })}
    </span>
  )

  return createPortal(
    <div className="dp" role="dialog" aria-label={t('抽卡')}>
      <div key={cur.id} className="dp-ambient"><LookScene stretch code={code(cur)} part="bg" /></div>
      <div ref={slides} className="dp-slides scroll-hidden" onScroll={(e) => { const el = e.currentTarget, i = Math.round(el.scrollLeft / el.clientWidth); if (i !== at && SETS[i]) setAt(i) }}>
        {SETS.map((p, i) => (
          <div key={p.id} className="dp-slide">
            {Math.abs(i - at) <= 1 ? <><div className="dp-bg"><LookScene code={code(p)} part="bg" /></div><div className="dp-man"><LookScene code={code(p)} part="man" /></div></> : null}
          </div>
        ))}
      </div>
      <div className="dp-top">
        <button data-close aria-label={t('关闭')} className="dp-round" onClick={onClose}><SFIcon name="xmark" size={15} weight="bold" /></button>
        <span style={{ flex: 1 }} />
        <span className="dp-pill" aria-label={t('抽卡券')} style={rounded(16, 900)}><Ticket />{state?.tickets ?? '…'}</span>
        <span className="dp-pill" aria-label={t('碎片')} style={rounded(16, 900)}><Shard />{state?.shards ?? '…'}</span>
      </div>
      <button className="dp-round dp-arrow dp-prev" aria-label={t('上一套')} onClick={() => show(at - 1, true)}><SFIcon name="chevron.left" size={20} weight="bold" /></button>
      <button className="dp-round dp-arrow dp-next" aria-label={t('下一套')} onClick={() => show(at + 1, true)}><SFIcon name="chevron.right" size={20} weight="bold" /></button>
      <div className="dp-foot">
        <div className="dp-head">
          <div style={{ minWidth: 0 }}>
            <div className="dp-title">{cur.name()}</div>
            {INSPIRED[cur.id] ? <div className="dp-from">{t('灵感来源：{name}', { name: INSPIRED[cur.id] })}</div> : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <RarityTag rarity={3} size={13} />
            {has ? <button className="dp-small" style={rounded(13, 900)} onClick={() => onWear(wearOf(cur))}>{t('换上##装扮')}</button> : null}
          </div>
        </div>
        <div ref={strip} className="dp-strip scroll-hidden">
          {SETS.map((p, i) => (
            <button key={p.id} aria-label={p.name()} aria-pressed={i === at} onClick={() => show(i, true)}>
              <LookFigure code={code(p)} crop="round" size={46} />
              {owned.has(p.id) ? <span className="dp-has"><SFIcon name="checkmark" size={11} weight="bold" /></span> : null}
            </button>
          ))}
        </div>
        {error && !state ? <LoadState compact error={error} onRetry={() => { setError(''); setTries((n) => n + 1) }} /> : (
          <div className="dp-pity">{state ? <>{pity(3, LEGEND_PITY - state.sinceLegend)}{pity(2, EPIC_PITY - state.sinceEpic)}</> : null}</div>
        )}
        <div className="dp-acts">{button(1)}{button(10)}</div>
        <button className="dp-more" style={rounded(14.5, 800)} onClick={() => setPool(true)}>{t('卡池和概率')}<SFIcon name="chevron.right" size={13} weight="bold" /></button>
      </div>
      {pool ? <PrizeSheet base={base} state={state} busy={busy} onSwap={swap} onWear={onWear} onClose={() => setPool(false)} /> : null}
      {stage ? createPortal(<DrawStage key={stage.n} started={stage.n > 1} base={base} prizes={stage.prizes} onClose={() => setStage(null)} onAgain={!busy && (state?.tickets ?? 0) >= stage.times ? () => go(stage.times) : undefined} />, document.body) : null}
    </div>, document.body)
}
