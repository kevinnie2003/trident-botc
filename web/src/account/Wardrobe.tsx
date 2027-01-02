// 装扮页（“我的”里点头像或“装扮”、结算页点新解锁的打开）：上面是现在的样子，下面按部位挑。
// 没解锁的也能点，先看上身的样子，写着怎么解锁、差多少，换掉才能保存。解锁条件在 look.ts、lookUnlock.ts，中转存的时候再核对一次
import { Maximize2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Sheet } from '../ui/Sheet'
import { showAlert } from '../ui/Alert'
import { SFIcon } from '../ui/SFIcon'
import { LoadState } from '../ui/LoadState'
import { useCompact } from '../ui/compact'
import { useBackLayer } from '../ui/backLayer'
import { AvatarZoom } from './AvatarZoom'
import { DrawPage } from './DrawPage'
import { LookCrop } from './LookCrop'
import { type DrawState, PRICE, prizeOf } from './drawPool'
import { loadDraw, useDrawState } from './drawStore'
import { askSwap, Shard } from './PrizeSheet'
import { rounded } from '../ui/kit'
import { fetchHosted, fetchPlays, setAvatar, useAccount } from '../net/account'
import { ROLES } from '../game/roleNames'
import { isEnglish, t } from '../i18n'
import { BADGES, type BadgeInfo } from './achievements'
import { type AnyPart, COLORS, DEFAULT_LOOK, decodeLook, encodeLook, FX_SET_NAMES, HAIR_COLORS, INSPIRED, LOOK_ITEMS, LOOK_SLOTS, lookItem, EXTRA_PARTS, partItems, setFrame, SKINS, TINT, tinted, type Look, type LookItem, type LookPart, type Unlock } from './look'
import { seeLooks } from './freshLooks'
import { isUnlocked, lockedIn, lookRecord, unlockProgress, type LookRecord } from './lookUnlock'
import { colorKind, MASKED } from './lookArt'
import { LookFigure } from './LookFigure'
import { PartStage, PartThumb } from './FxParts'
import { Outfits } from './Outfits'
import { rarityOf, RARITY_COLOR, RARITY_NAME, type Rarity } from './lookRarity'
import { RarityGem, RarityTag } from './RarityTag'

const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`
type Tab = AnyPart | 'outfit'
const SLOT_NAMES: Record<Tab, () => string> = {
  outfit: () => t('搭配'), move: () => t('动作'), death: () => t('死亡##装扮'), enter: () => t('登场##装扮'), accuse: () => t('提名##装扮'), accused: () => t('被提名##装扮'), raise: () => t('举手##装扮'), sleep: () => t('床##装扮'), plate: () => t('名牌##装扮'), bubble: () => t('气泡##装扮'), mvp: () => 'MVP', gift: () => t('道具'),
  hair: () => t('发型'), face: () => t('表情##装扮'), wear: () => t('衣服'), hat: () => t('帽子'), back: () => t('背饰'), hand: () => t('手持'), pet: () => t('宠物'), bg: () => t('背景##装扮'), frame: () => t('头像框'),
}
/** 两级分类：上面一排五大类，一屏放得下；下面一排是这一类里的。以后加部位放进某一大类，上面不再加 */
const NAV: { name: () => string; tabs: Tab[] }[] = [
  { name: () => t('形象##装扮'), tabs: ['hair', 'face', 'wear', 'hat', 'hand', 'back'] },
  { name: () => t('场景##装扮'), tabs: ['pet', 'bg', 'sleep', 'frame', 'plate', 'bubble'] },
  { name: () => t('特效##装扮'), tabs: ['move', 'enter', 'accuse', 'accused', 'raise', 'death', 'mvp'] },
  { name: () => t('道具'), tabs: ['gift'] },
  { name: () => t('搭配'), tabs: ['outfit'] },
]
/** 上面的大图要演一遍的 */
const STAGED = ['move', 'death', 'enter', 'accuse', 'accused', 'raise', 'sleep', 'plate', 'bubble', 'mvp', 'gift'] as const
const isStaged = (x: Tab): x is (typeof STAGED)[number] => (STAGED as readonly string[]).includes(x)
const TEAM_TEXT = {
  townsfolk: (n: number) => t('当过 {n} 次镇民', { n }), outsider: (n: number) => t('当过 {n} 次外来者', { n }), minion: (n: number) => t('当过 {n} 次爪牙', { n }),
  demon: (n: number) => t('当过 {n} 次恶魔', { n }), traveler: (n: number) => t('当过 {n} 次旅行者', { n }),
}
const badgeOf = (u: Extract<Unlock, { by: 'badge' }>): BadgeInfo => { const b = BADGES[u.id]; return Array.isArray(b) ? (b as BadgeInfo[])[u.level - 1] : b as BadgeInfo }
/** 怎么解锁，一句话 */
export function unlockText(u: Unlock): string {
  if (u.by === 'badge') { const b = badgeOf(u); return t('达成成就“{name}”：{desc}', { name: b.name(), desc: b.desc() }) }
  if (u.by === 'role') { const name = isEnglish ? ROLES[u.role]?.[1] ?? u.role : u.role; return u.n > 1 ? t('当过 {n} 次{role}', { n: u.n, role: name }) : t('当过一次{role}', { role: name }) }
  if (u.by === 'team') return TEAM_TEXT[u.team](u.n)
  if (u.by === 'draw') return FX_SET_NAMES[u.prize] ? t('抽卡或碎片兑换获得，属于传说套装“{name}”', { name: FX_SET_NAMES[u.prize]() }) : t('抽卡或碎片兑换获得')
  if (u.by === 'games') return t('玩过 {n} 局', { n: u.n })
  if (u.by === 'scripts') return t('玩过 {n} 个剧本', { n: u.n })
  return t('和 {n} 个人同过局', { n: u.n })
}

const GROUPS: { title: () => string; has: (x: LookItem) => boolean }[] = [
  { title: () => t('免费'), has: (x) => !x.unlock },
  { title: () => t('成就解锁'), has: (x) => x.unlock?.by === 'badge' },
  { title: () => t('抽卡'), has: (x) => x.unlock?.by === 'draw' },
  { title: () => t('角色和局数解锁'), has: (x) => !!x.unlock && x.unlock.by !== 'badge' && x.unlock.by !== 'draw' },
]
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

/** wear：先换上这一件；outfit：穿同款，除了脸和头发都换成这一套；draw：直接打开抽卡 */
export function Wardrobe({ onClose, wear, outfit, draw = false }: { onClose: () => void; draw?: boolean; wear?: { slot: AnyPart; id: string }; outfit?: string }) {
  const user = useAccount((s) => s.user)
  const compact = useCompact()
  useBackLayer(true, onClose)
  const saved = useMemo(() => decodeLook(user?.avatar), [user?.avatar])
  const [look, setLook] = useState<Look>(() => ({ ...sameOutfit(saved, decodeLook(outfit)), ...(wear && wear.slot !== 'gift' ? { [wear.slot]: wear.id } : {}) }))
  // 道具不穿在身上，只是看看
  const [gift, setGift] = useState(wear?.slot === 'gift' ? wear.id : 'egg')
  const [plays, setPlays] = useState(0)
  const [tab, setTab] = useState<Tab>(wear?.slot ?? (outfit ? 'wear' : 'hair'))
  // 每一大类上次看到哪一样，换回来还在那里
  const [last, setLast] = useState<Partial<Record<number, Tab>>>({}), [owned, setOwned] = useState(false)
  const [mine, setMine] = useState<Parameters<typeof lookRecord> | null>(null)
  // 等这一层的返回记录先加上再打开，不然顺序反了，一打开就被关掉
  const [drawing, setDrawing] = useState(false)
  useEffect(() => { if (draw) setDrawing(true) }, [draw])
  const drawn = useDrawState()
  const record = useMemo(() => (mine && drawn ? lookRecord(mine[0], mine[1], drawn.owned) : null), [mine, drawn])
  // 上次打开以后新解锁的：那一类和那一件上有红点，这次关掉就没了
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set()), uid = user?.id
  useEffect(() => { if (record && uid) { const got = seeLooks(uid, record); if (got.size) setFresh(got) } }, [record, uid])
  const [cropping, setCropping] = useState(false)
  const [big, setBig] = useState(false)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false), [kept, setKept] = useState(false)
  useEffect(() => {
    let alive = true
    Promise.all([fetchPlays(), fetchHosted(), loadDraw()])
      .then(([plays, hosted]) => { if (alive) { setMine([plays, hosted]); setError('') } })
      .catch((e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [tries])

  // 原来就穿着的不算没解锁
  const blocked = record ? lockedIn(look, record).filter((s) => saved?.[s] !== look[s]) : []
  // 下面写怎么解锁的那一件：正在看的部位优先
  const part: AnyPart = tab === 'outfit' ? 'wear' : tab, chosenId = (p: AnyPart) => (p === 'gift' ? gift : look[p])
  const why = tab === 'gift' ? 'gift' : blocked.find((x) => x === tab) ?? blocked[0] ?? (tab === 'outfit' ? undefined : tab)
  const same = encodeLook(look) === user?.avatar
  const ready = !busy && !same && !!record && !blocked.length
  const save = () => {
    setBusy(true)
    // 存完留在这一页，接着挑（用户 2026-12-31 要的）
    setAvatar(encodeLook(look)).then(() => setKept(true))
      .catch((e: Error) => showAlert({ title: t('保存失败'), message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  }
  const random = () => {
    const free = (s: LookPart) => partItems(s).filter((x) => isUnlocked(s, x.id, record))
    const next = { ...look, skin: Math.floor(Math.random() * 5), hairColor: Math.floor(Math.random() * HAIR_COLORS.length), wearColor: Math.floor(Math.random() * COLORS.length), hatColor: Math.floor(Math.random() * COLORS.length) }
    for (const s of [...LOOK_SLOTS, 'frame'] as const) next[s] = pick(free(s)).id
    setLook(next)
  }
  const locked = useMemo(() => LOOK_SLOTS.flatMap((s) => LOOK_ITEMS[s]).filter((x) => x.unlock), [])
  const byRarity = useMemo(() => [0, 1, 2, 3].map((k) => LOOK_SLOTS.flatMap((s) => LOOK_ITEMS[s].filter((x) => x.unlock && rarityOf(s, x.id) === k))), [])
  const opened = locked.filter((x) => unlockProgress(x.unlock, record).done).length

  const slot = LOOK_SLOTS.find((s) => s === tab), kind = slot ? colorKind(slot, look[slot]) : null
  /** 换一件衣服、帽子时回到原色 */
  const plain = (l: Look): Look => ({ ...l, ...(tab === 'wear' ? { wearColor: l.wearColor % TINT } : tab === 'hat' ? { hatColor: l.hatColor % TINT } : {}) })

  const seg = (on: boolean, label: string, onClick: () => void) => (
    <button onClick={onClick} style={{ ...rounded(14, 800), flex: 1, height: 32, padding: '0 10px', borderRadius: 999, whiteSpace: 'nowrap', background: on ? 'var(--ink)' : 'transparent', color: on ? 'var(--paper)' : 'var(--ink)' }}>{label}</button>
  )
  const colors = tab === 'hair' ? { key: 'hairColor' as const, list: HAIR_COLORS } : tab === 'face' ? { key: 'skin' as const, list: SKINS } : tab === 'wear' ? { key: 'wearColor' as const, list: COLORS }
    : tab === 'hat' || tab === 'hand' ? { key: 'hatColor' as const, list: COLORS } : null

  /** 选中的是第几个颜色；原色的一个都不选 */
  const chosen = !colors || (kind === 'tint' && !tinted(look[colors.key])) ? -1 : look[colors.key] % TINT

  const stage = (
    <div style={{ display: 'flex', flexDirection: compact ? 'row' : 'column', gap: compact ? 16 : 18, alignItems: 'center', flexShrink: 0, width: compact ? undefined : 260 }}>
      <button aria-label={t('全屏查看')} onClick={() => setBig(true)} style={{ position: 'relative', padding: 0, borderRadius: 18, flexShrink: 0, cursor: 'zoom-in' }}>
        {isStaged(tab) ? <PartStage key={`${tab} ${chosenId(tab)} ${look.style} ${plays}`} part={tab} id={chosenId(tab)} look={look} width={compact ? 132 : 230} /> : tab === 'frame' ? (
          <span style={{ width: compact ? 132 : 230, aspectRatio: '1 / 1.43', display: 'grid', placeItems: 'center', borderRadius: 18, background: 'var(--panel2)' }}><LookFigure live code={encodeLook(look)} size={compact ? 86 : 150} crop="round" /></span>
        ) : <LookFigure live code={encodeLook(look)} size={compact ? 132 : 230} radius={18} />}
        <span style={{ position: 'absolute', right: 8, bottom: 8, width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.45)', color: '#fff' }}><Maximize2 size={14} strokeWidth={2.6} /></span>
      </button>
      <div style={{ flex: compact ? 1 : undefined, width: compact ? undefined : '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', padding: 3, borderRadius: 999, background: 'var(--panel2)' }}>
          {seg(look.style === 'q', t('Q 版'), () => setLook({ ...look, style: 'q' }))}
          {seg(look.style === 'p', t('像素'), () => setLook({ ...look, style: 'p' }))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button aria-label={t('头像范围')} onClick={() => setCropping(true)} style={{ position: 'relative', padding: 0, borderRadius: '50%', flexShrink: 0, margin: look.frame === 'none' ? 0 : '5px 7px' }}>
            <LookFigure code={encodeLook(look)} size={look.frame === 'none' ? 56 : 46} crop="round" />
            <span style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--accent)', color: 'var(--accentInk)', boxShadow: '0 0 0 2px var(--mainbg)' }}><SFIcon name="pencil" size={11} weight="bold" /></span>
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', ...rounded(13, 800), color: dim(65) }}><span>{t('已解锁')}</span><span>{record ? `${opened}/${locked.length}` : '…'}</span></div>
            <Bar pct={record ? opened / locked.length : 0} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, whiteSpace: 'nowrap' }}>
          {([1, 2, 3] as Rarity[]).map((k) => {
            const all = byRarity[k]
            return (
              <span key={k} aria-label={RARITY_NAME[k]()} style={{ display: 'flex', alignItems: 'center', gap: 5, ...rounded(12.5, 800) }}>
                <span style={{ width: 9, height: 9, borderRadius: 2.5, transform: 'rotate(45deg)', background: RARITY_COLOR[k], flexShrink: 0 }} />{compact ? null : RARITY_NAME[k]()}
                <span style={{ color: dim(55) }}>{record ? all.filter((x) => unlockProgress(x.unlock, record).done).length : 0}/{all.length}</span>
              </span>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => setDrawing(true)} style={{ ...rounded(14.5, 900), flex: 1, height: 38, borderRadius: 999, background: 'var(--accent)', color: 'var(--accentInk)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap' }}>
          {t('抽卡')}{drawn?.tickets ? <span style={{ minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: 'var(--accentInk)', color: 'var(--accent)', ...rounded(12.5, 900), lineHeight: '20px', textAlign: 'center' }}>{drawn.tickets}</span> : null}
        </button>
        <button aria-label={t('随机搭配')} disabled={!record} onClick={random} style={{ ...rounded(14.5, 800), flex: compact ? '0 0 46px' : 1, height: 38, whiteSpace: 'nowrap', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: record ? 1 : 0.5 }}>
          <SFIcon name="shuffle" size={15} weight="bold" />{compact ? null : t('随机搭配')}
        </button>
        </div>
      </div>
    </div>
  )

  // 挑发型、表情时小图里不戴帽子，不然被帽子挡着看不出区别
  const bare = tab === 'hair' || (tab === 'face' && MASKED.has(look.hat))
  /** 换上这一件；凑齐一套传说就顺带戴上那一套的头像框 */
  const put = (id: string) => {
    setPlays((n) => n + 1)
    if (part === 'gift') { setGift(id); return }
    const next = { ...plain(look), [part]: id }, full = setFrame(next)
    setLook(tab !== 'frame' && full !== 'none' && full !== setFrame(look) ? { ...next, frame: full } : next)
  }
  const cell = (x: LookItem) => {
    const on = chosenId(part) === x.id, p = unlockProgress(x.unlock, record)
    return (
      <button key={x.id} onClick={() => { if (!on || isStaged(tab)) put(x.id) }} aria-pressed={on} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0, color: 'var(--ink)', padding: 0 }}>
        <span style={{ position: 'relative', borderRadius: 17, padding: 3, boxShadow: on ? '0 0 0 2.5px var(--ink)' : 'none' }}>
          <span style={{ display: 'block', filter: p.done ? undefined : 'grayscale(1)', opacity: p.done ? 1 : 0.5 }}>
            <PartThumb part={part} id={x.id} look={{ ...(on ? look : plain(look)), ...(bare ? { hat: 'none' } : {}) }} size={70} radius={14} />
          </span>
          <RarityGem rarity={rarityOf(part, x.id)} />
          {fresh.has(`${part}.${x.id}`) ? <NewMark /> : null}
          {p.done ? null : <span style={{ position: 'absolute', right: 6, bottom: 6, width: 20, height: 20, borderRadius: '50%', background: 'rgba(0,0,0,.72)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SFIcon name="lock" size={11} weight="bold" /></span>}
        </span>
        <span style={{ ...rounded(12, 700), color: dim(p.done ? 85 : 55), textAlign: 'center', lineHeight: 1.2, maxWidth: '100%' }}>{x.name()}</span>
        {!p.done && p.need > 1 ? <span style={{ ...rounded(11, 700), color: dim(50), lineHeight: 1 }}>{p.have}/{p.need}</span> : null}
      </button>
    )
  }

  const nav = NAV.findIndex((g) => g.tabs.includes(tab)), isNew = (s: Tab) => [...fresh].some((x) => x.startsWith(`${s}.`))
  const chooser = (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', padding: 3, borderRadius: 999, background: 'var(--panel2)', flexShrink: 0 }}>
        {NAV.map((g, i) => (
          <button key={i} aria-pressed={nav === i} onClick={() => { if (nav === i) return; setLast({ ...last, [nav]: tab }); setTab(last[i] ?? g.tabs[0]) }} style={{ ...rounded(14.5, 800), position: 'relative', flex: 1, height: 34, padding: 0, borderRadius: 999, whiteSpace: 'nowrap', background: nav === i ? 'var(--ink)' : 'transparent', color: nav === i ? 'var(--paper)' : 'var(--ink)' }}>{g.name()}{g.tabs.some(isNew) ? <NewMark top={4} right={isEnglish ? 2 : 8} /> : null}</button>
        ))}
      </div>
      {NAV[nav].tabs.length > 1 ? (
        <div className="scroll-hidden" style={{ display: 'flex', gap: isEnglish ? 18 : 22, overflowX: 'auto', flexShrink: 0, margin: compact ? '-4px -16px 0' : '-4px 0 0', padding: compact ? '0 16px' : '0 2px' }}>
          {NAV[nav].tabs.map((s) => (
            <button key={s} aria-pressed={tab === s} onClick={(e) => { setTab(s); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }} style={{ ...rounded(15, tab === s ? 900 : 700), position: 'relative', height: 36, padding: '0 1px', flexShrink: 0, whiteSpace: 'nowrap', color: tab === s ? 'var(--ink)' : dim(55), boxShadow: tab === s ? 'inset 0 -2.5px var(--ink)' : 'none' }}>{SLOT_NAMES[s]()}{isNew(s) ? <NewMark top={4} right={-7} /> : null}</button>
          ))}
        </div>
      ) : null}
      {/* 这一行一直在，换一件不会上下跳：能换色的放颜色，不能的写正挑着的是哪一件 */}
      {tab === 'outfit' ? null : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, height: 32, flexShrink: 0 }}>
          {colors && kind ? (
            <div className="scroll-hidden" style={{ display: 'flex', gap: 9, overflowX: 'auto', flex: 1, minWidth: 0, padding: 5, margin: -5 }}>
              {kind === 'tint' ? (
                <button aria-pressed={!tinted(look[colors.key])} onClick={() => setLook(plain(look))}
                  style={{ ...rounded(13, 800), height: 28, padding: '0 11px', borderRadius: 999, flexShrink: 0, whiteSpace: 'nowrap', background: 'var(--panel2)', color: 'var(--ink)', boxShadow: tinted(look[colors.key]) ? 'none' : '0 0 0 2px var(--mainbg), 0 0 0 4.5px var(--ink)' }}>{t('原色')}</button>
              ) : null}
              {colors.list.map((c, i) => (
                <button key={c} aria-label={t('颜色 {n}', { n: i + 1 })} aria-pressed={chosen === i} onClick={() => setLook({ ...look, [colors.key]: kind === 'tint' || (tab === 'hand' && tinted(look.hatColor)) ? i + TINT : i })}
                  style={{ width: 28, height: 28, borderRadius: '50%', background: c, flexShrink: 0, padding: 0, boxShadow: chosen === i ? '0 0 0 2px var(--mainbg), 0 0 0 4.5px var(--ink)' : `inset 0 0 0 1px ${dim(18)}` }} />
              ))}
            </div>
          ) : <span style={{ ...rounded(16, 900), flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lookItem(part, chosenId(part)).name()}</span>}
          <button aria-pressed={owned} disabled={!record} onClick={() => setOwned(!owned)} style={{ ...rounded(13, 800), height: 32, padding: '0 12px', borderRadius: 999, flexShrink: 0, whiteSpace: 'nowrap', background: owned ? 'var(--ink)' : 'var(--panel2)', color: owned ? 'var(--paper)' : 'var(--ink)' }}>{t('只看已解锁')}</button>
        </div>
      )}
      {error && !record ? <LoadState compact error={error} onRetry={() => { setError(''); setTries((n) => n + 1) }} style={{ flexShrink: 0 }} /> : null}
      {tab === 'outfit' ? <Outfits look={look} full={!blocked.length && !!record} onWear={setLook} /> : <div key={tab} className="scroll-y scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18, padding: '3px 0 20px' }}>
        {GROUPS.map((g, i) => {
          const all = partItems(part).filter(g.has), list = owned && record ? all.filter((x) => unlockProgress(x.unlock, record).done) : all
          if (!list.length) return null
          // 解锁了的排前面，再按稀有度从高到低（用户 2026-12-31 要的），一样的差得少的在前
          const rank = (x: LookItem) => { const p = unlockProgress(x.unlock, record); return (p.done ? 100 : 0) + rarityOf(part, x.id) * 10 + p.have / p.need }
          const order = i ? [...list].sort((a, b) => rank(b) - rank(a)) : list
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={rounded(16, 900)}>{g.title()}</span>
                {i && record ? <span style={{ ...rounded(13, 700), color: dim(50) }}>{all.filter((x) => unlockProgress(x.unlock, record).done).length}/{all.length}</span> : null}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: compact ? 'repeat(4, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(88px, 1fr))', gap: '14px 6px' }}>{order.map(cell)}</div>
            </div>
          )
        })}
      </div>}
      {blocked.length > 1 ? <LockList look={look} slots={blocked} tab={part} onTab={setTab} onClear={() => setLook({ ...look, ...Object.fromEntries(blocked.map((s) => [s, saved?.[s] ?? partItems(s)[0].id])) })} /> : null}
      {record && why ? <LockLine item={lookItem(why, chosenId(why))} rarity={rarityOf(why, chosenId(why))} record={record} drawn={drawn} busy={busy} setBusy={setBusy} /> : null}
    </div>
  )

  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 960px)" height="min(calc(100vh - 48px), 760px)">
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: compact ? 14 : 20, padding: compact ? '12px 16px 10px' : '26px 30px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <div style={{ ...rounded(compact ? 22 : 30, 900), flex: 1, minWidth: 0 }}>{t('装扮')}</div>
          <button data-close onClick={onClose} style={{ ...rounded(16, 800), height: 38, padding: '0 14px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }}>{same ? t('完成') : t('取消')}</button>
          <button disabled={!ready} onClick={save} style={{ ...rounded(16, 900), height: 38, padding: '0 18px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', opacity: ready ? 1 : 0.35 }}>{kept && same ? t('已保存') : t('保存')}</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: compact ? 'column' : 'row', gap: compact ? 14 : 30 }}>
          {stage}
          {chooser}
        </div>
      </div>
      {cropping ? <LookCrop look={look} onClose={() => setCropping(false)} onDone={(crop) => { setLook({ ...look, crop }); setCropping(false) }} /> : null}
      {big ? <AvatarZoom avatar={encodeLook(look)} name={user?.username ?? ''} onClose={() => setBig(false)} /> : null}
      {drawing ? <DrawPage base={look} onClose={() => setDrawing(false)} onWear={(w) => { setLook({ ...look, wearColor: look.wearColor % TINT, hatColor: look.hatColor % TINT, ...w }); setTab((Object.keys(w) as Tab[]).includes(tab) ? tab : Object.keys(w)[0] as Tab); setDrawing(false) }} /> : null}
    </Sheet>
  )
}

/** 新解锁的 */
const NewMark = ({ top = 3, right = 3 }: { top?: number; right?: number }) => <span role="img" aria-label={t('新解锁')} style={{ position: 'absolute', right, top, width: 9, height: 9, borderRadius: '50%', background: '#ff3b30' }} />

const sameOutfit = (mine: Look | null, his: Look | null): Look => {
  if (!his) return mine ?? DEFAULT_LOOK
  return mine ? { ...his, ...Object.fromEntries(EXTRA_PARTS.filter((x) => x !== 'frame').map((x) => [x, mine[x]])), style: mine.style, hair: mine.hair, face: mine.face, skin: mine.skin, hairColor: mine.hairColor, crop: mine.crop } : { ...his, crop: undefined }
}

/** 身上好几件没解锁（穿同款）：列出来，点一件看它怎么解锁；也能一次都换下来 */
function LockList({ look, slots, tab, onTab, onClear }: { look: Look; slots: LookPart[]; tab: AnyPart; onTab: (s: LookPart) => void; onClear: () => void }) {
  return (
    <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ ...rounded(14, 900), whiteSpace: 'nowrap' }}>{t('{n} 件未解锁', { n: slots.length })}</span>
      <div className="scroll-hidden" style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8, overflowX: 'auto', padding: 3 }}>
        {slots.map((s) => <button key={s} aria-label={lookItem(s, look[s]).name()} aria-pressed={tab === s} onClick={() => onTab(s)} style={{ padding: 0, borderRadius: 11, flexShrink: 0, boxShadow: tab === s ? '0 0 0 2.5px var(--ink)' : 'none' }}><PartThumb part={s} id={look[s]} look={look} size={40} radius={11} /></button>)}
      </div>
      <button onClick={onClear} style={{ ...rounded(14, 800), height: 34, padding: '0 13px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', whiteSpace: 'nowrap', flexShrink: 0 }}>{t('全部移除')}</button>
    </div>
  )
}

function Bar({ pct }: { pct: number }) {
  return <div style={{ height: 8, marginTop: 5, borderRadius: 999, background: dim(12), overflow: 'hidden' }}><div style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 999, background: 'var(--ink)' }} /></div>
}

/** 正挑着的这一件怎么来的：没解锁的写差多少，解锁了的写是哪个成就（或抽卡）送的（用户 2026-12-30 要的） */
function LockLine({ item, rarity, record, drawn, busy, setBusy }: { item: LookItem; rarity: Rarity; record: LookRecord | null; drawn: DrawState | null; busy: boolean; setBusy: (busy: boolean) => void }) {
  if (!item.unlock) return null
  const p = unlockProgress(item.unlock, record)
  // 要抽的直接在这里用碎片兑换，不用先进抽卡页（用户 2026-12-31 要的）
  const prize = item.unlock.by === 'draw' && !p.done ? prizeOf(item.unlock.prize) : undefined, price = prize ? PRICE[prize.rarity] : 0, short = (drawn?.shards ?? 0) < price
  return (
    <div className="st-raised" style={{ flexShrink: 0, padding: '11px 14px', borderRadius: 16, background: 'var(--paper)', display: 'flex', alignItems: 'center', gap: 11 }}>
      <SFIcon name={p.done ? 'checkmark' : 'lock'} size={18} weight="bold" style={{ flexShrink: 0, color: dim(60) }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, ...rounded(14.5, 900) }}><span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>{p.done ? item.name() : t('{name}未解锁', { name: item.name() })}<RarityTag rarity={rarity} size={11.5} /></span><span style={{ color: dim(55) }}>{p.done || item.unlock.by === 'draw' ? null : `${p.have}/${p.need}`}</span></div>
        <div style={{ ...rounded(13, 600), color: dim(65), lineHeight: 1.35 }}>{[prize && drawn && prize.items.length === 1 ? '' : unlockText(item.unlock), prize && drawn ? t('碎片 {have}/{need}', { have: drawn.shards, need: price }) : '', item.unlock.by === 'draw' && INSPIRED[item.unlock.prize] ? t('灵感来源：{name}', { name: INSPIRED[item.unlock.prize] }) : ''].filter(Boolean).join(' · ')}</div>
        {p.need > 1 && !p.done ? <Bar pct={p.have / p.need} /> : null}
      </div>
      {prize ? <button disabled={busy || short} onClick={() => askSwap(prize, setBusy)} style={{ ...rounded(14.5, 900), height: 36, padding: '0 15px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5, opacity: busy || short ? 0.35 : 1 }}>{t('兑换')}<Shard size={15} />{price}</button> : null}
    </div>
  )
}
