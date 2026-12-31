// 站长后台“数据”里的抽卡情况：每套传说有几人拥有，每个人穿着什么、抽了几次、抽到了什么（relay/src/drawReport.ts）
import { useState } from 'react'
import { type DrawReportRow, type DrawRarity, POOL, prizeOf } from '../account/drawPool'
import { LazyAvatar, LazyZoom } from '../account/LazyAvatar'
import { RARITY_COLOR, RARITY_NAME } from '../account/lookRarity'
import { ownerDraws } from '../net/owner'
import { showAlert } from '../ui/Alert'
import { HomeCard } from '../ui/HomeKit'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

const muted: React.CSSProperties = { ...rounded(13.5, 600), color: 'var(--muted)', lineHeight: 1.5 }
const namesOf = (row: DrawReportRow, rarity: DrawRarity) => row.owned.flatMap((id) => { const p = prizeOf(id); return p?.rarity === rarity ? [p.name()] : [] })

export function OwnerDraws() {
  const [rows, setRows] = useState<DrawReportRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState('')
  const [zoom, setZoom] = useState<DrawReportRow | null>(null)
  const load = () => {
    setBusy(true)
    ownerDraws().then((l) => setRows([...l].sort((a, b) => namesOf(b, 3).length - namesOf(a, 3).length || b.drawn - a.drawn)))
      .catch((e: Error) => showAlert({ title: t('抽卡情况加载失败'), message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  }
  if (!rows) return <button disabled={busy} style={{ ...rounded(14, 800), height: 34, padding: '0 13px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', alignSelf: 'flex-start' }} onClick={load}>{busy ? t('正在读取…') : t('看抽卡情况')}</button>
  const sets = POOL.filter((p) => p.rarity === 3).map((p) => ({ name: p.name(), n: rows.filter((r) => r.owned.includes(p.id)).length })).sort((a, b) => b.n - a.n)
  const drew = rows.filter((r) => r.drawn > 0 || r.owned.length > 0)
  return (<>
    <HomeCard style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 16px' }}>
      <div style={rounded(16, 800)}>{t('每套传说的拥有人数')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: '6px 18px' }}>
        {sets.map((s) => <div key={s.name} style={{ ...rounded(14, 700), display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{s.name}</span><span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{s.n}</span></div>)}
      </div>
      <div style={muted}>{t('{all} 个账号中，{n} 个抽过卡，共抽 {times} 次。', { all: rows.length, n: rows.filter((r) => r.drawn > 0).length, times: rows.reduce((n, r) => n + r.drawn, 0) })}</div>
    </HomeCard>
    <div style={{ background: 'var(--paper)', borderRadius: 16, padding: '4px 14px' }}>
      {drew.map((r, i) => (
        <div key={r.id} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
          <button aria-label={t('查看 {name} 的头像', { name: r.name })} style={{ flexShrink: 0, alignSelf: 'flex-start' }} onClick={() => setZoom(r)}><LazyAvatar avatar={r.avatar} name={r.name} size={44} /></button>
          <button aria-expanded={open === r.id} style={{ flex: 1, minWidth: 0, textAlign: 'left', color: 'var(--ink)' }} onClick={() => setOpen(open === r.id ? '' : r.id)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ ...rounded(15, 800), flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
              {([3, 2, 1] as const).map((k) => <span key={k} aria-label={`${RARITY_NAME[k]()} ${namesOf(r, k).length}`} style={{ ...rounded(12.5, 800), minWidth: 26, textAlign: 'center', padding: '2px 7px', borderRadius: 999, background: RARITY_COLOR[k], color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{namesOf(r, k).length}</span>)}
            </div>
            <div style={muted}>{r.tickets === null ? t('没有打开过抽卡页') : t('抽了 {n} 次，剩 {m} 张券、{k} 片碎片', { n: r.drawn, m: r.tickets, k: r.shards })}</div>
            {([3, 2, 1] as const).map((k) => { const l = namesOf(r, k); return l.length && (k === 3 || open === r.id) ? <div key={k} style={{ ...rounded(13.5, 700), lineHeight: 1.5 }}><span style={{ color: 'var(--muted)' }}>{RARITY_NAME[k]()} </span>{l.join(t('、'))}</div> : null })}
          </button>
        </div>
      ))}
    </div>
    {zoom ? <LazyZoom avatar={zoom.avatar} name={zoom.name} onClose={() => setZoom(null)} /> : null}
  </>)
}
