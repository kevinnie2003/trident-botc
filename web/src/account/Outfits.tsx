// 装扮页的“搭配”：存下几套，点一套就换上，不用再点保存。跟着账号走
import { useEffect, useState } from 'react'
import { fetchOutfits, saveOutfits, setAvatar } from '../net/account'
import { OUTFIT_MAX, OUTFIT_NAME, type Outfit } from '../net/protocol'
import { t } from '../i18n'
import { alertInputValue, showAlert } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { LoadState } from '../ui/LoadState'
import { SFIcon } from '../ui/SFIcon'
import { decodeLook, encodeLook, type Look } from './look'
import { LookFigure } from './LookFigure'

/** full：身上的都解锁了，才能存、才能换 */
export function Outfits({ look, full, onWear }: { look: Look; full: boolean; onWear: (l: Look) => void }) {
  const [list, setList] = useState<Outfit[] | null>(null), [error, setError] = useState(''), [tries, setTries] = useState(0), [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    fetchOutfits().then((x) => { if (alive) setList(x) }).catch((e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [tries])
  const now = encodeLook(look)
  const run = (title: string, job: () => Promise<unknown>) => {
    setBusy(true)
    job().catch((e: Error) => showAlert({ title, message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  }
  const store = (next: Outfit[]) => run(t('保存失败'), () => saveOutfits(next).then(setList))
  const wear = (o: Outfit) => {
    const l = decodeLook(o.look)
    if (l) run(t('更换失败'), () => setAvatar(o.look).then(() => onWear(l)))
  }
  if (!list) return <LoadState error={error} onRetry={() => { setError(''); setTries((n) => n + 1) }} />
  const free = () => { for (let i = 1; ; i++) { const name = t('搭配 {n}', { n: i }); if (!list.some((o) => o.name === name)) return name } }
  const naming = (title: string, value: string, done: (name: string) => void) => showAlert({
    title, input: { placeholder: value, value },
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('保存'), action: () => done([...(alertInputValue().trim() || value)].slice(0, OUTFIT_NAME).join('')) }],
  })
  const more = (o: Outfit, i: number) => showAlert({
    title: o.name, sheet: true,
    buttons: [
      { label: t('重命名'), role: 'plain', action: () => naming(t('重命名'), o.name, (name) => store(list.map((x, k) => (k === i ? { ...x, name } : x)))) },
      { label: t('删除'), role: 'destructive', action: () => store(list.filter((_, k) => k !== i)) },
      { label: t('取消'), role: 'cancel' },
    ],
  })
  const has = list.some((o) => o.look === now), can = full && !has && !busy
  const tall = { width: '100%', aspectRatio: '1 / 1.43', borderRadius: 14, overflow: 'hidden', display: 'block' } as const
  return (
    <div className="scroll-y scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '3px 3px 20px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '16px 12px' }}>
        {list.map((o, i) => (
          <div key={i} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button aria-label={o.name} aria-pressed={o.look === now} disabled={busy} onClick={() => wear(o)} style={{ padding: 0, borderRadius: 14, boxShadow: o.look === now ? '0 0 0 2.5px var(--ink)' : 'none' }}>
              <span className="look-fill" style={tall}><LookFigure code={o.look} size={120} radius={14} /></span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <span style={{ ...rounded(13.5, 800), flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.name}</span>
              <button aria-label={t('更多')} disabled={busy} onClick={() => more(o, i)} style={{ width: 30, height: 30, padding: 0, flexShrink: 0, display: 'grid', placeItems: 'center', color: 'var(--ink)' }}><SFIcon name="ellipsis" size={16} weight="bold" /></button>
            </div>
          </div>
        ))}
        {list.length < OUTFIT_MAX && !has ? (
          <button disabled={!can} onClick={() => naming(t('保存这套搭配'), free(), (name) => store([...list, { name, look: now }]))} style={{ minWidth: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4, color: 'var(--ink)', opacity: can ? 1 : 0.4 }}>
            <span style={{ ...tall, background: 'var(--panel2)', display: 'grid', placeItems: 'center' }}><SFIcon name="plus" size={26} weight="bold" /></span>
            <span style={{ ...rounded(13.5, 800), lineHeight: '30px', alignSelf: 'stretch', textAlign: 'left', whiteSpace: 'nowrap' }}>{t('保存这套搭配')}</span>
          </button>
        ) : null}
      </div>
    </div>
  )
}
