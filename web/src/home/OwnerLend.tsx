// 站长后台的“AI”：把自己的 AI Key 借给别的说书人用（relay/src/lend.ts）。
// 借出的是这台设备上 AI 设置里填的 Key 和模型，存在中转上，借用的人看不到
import { useAccount } from '../net/account'
import { useEffect, useState } from 'react'
import type { AILendState } from '../net/protocol'
import { lendKey, lendLimit, lendState, lendTo, ownerGames, ownerUsers, stopLending } from '../net/owner'
import { AISettings, aiProviders, useAISettings } from '../ai/providers'
import { trimmedBase } from '../ai/client'
import { SetButton, SetGroup, SetRow, SetSegments, SetSwitch } from '../settings/SettingsKit'
import { showAlert } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { LoadState } from '../ui/LoadState'
import { PlainTextArea } from '../ui/PlainTextArea'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

interface Person { id: string; name: string; hosted: number }
const nameOf = (provider: string) => aiProviders.find((p) => p.id === provider)?.name ?? provider

export function OwnerLend() {
  const [state, setState] = useState<AILendState | null>(null)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  useAISettings((s) => s.version)
  const me = useAccount((s) => s.user?.id)
  useEffect(() => {
    Promise.all([lendState(), ownerUsers(), ownerGames()]).then(([now, users, games]) => {
      const hosted = new Map<string, number>()
      for (const g of games.hosted) hosted.set(g.uid, (hosted.get(g.uid) ?? 0) + 1)
      const on = new Set(now.people.map((p) => p.id))
      // 已经借了的在前，再按带过几局。之后开关不再重排，免得点着点着换了位置
      setPeople(users.filter((u) => u.id !== me).map((u) => ({ ...u, hosted: hosted.get(u.id) ?? 0 })).sort((a, b) => Number(on.has(b.id)) - Number(on.has(a.id)) || b.hosted - a.hosted))
      setState(now)
    }, (e: Error) => setError(e.message))
  }, [me])
  if (!state || !people) return <LoadState error={error} />

  const act = (work: Promise<AILendState>) => {
    setBusy(true)
    work.then(setState, (e: Error) => showAlert({ title: t('操作失败'), message: e.message, buttons: [{ label: t('好') }] })).finally(() => setBusy(false))
  }
  const own = AISettings.own
  const ready = own.apiKey !== '' && own.model !== '' && own.baseURL !== ''
  const upload = () => act(lendKey({ provider: own.provider.id, style: own.provider.style, base: trimmedBase(own.baseURL), model: own.model, key: own.apiKey }))
  const { lend } = state
  const word = q.trim().toLowerCase()
  const used = (p: Person) => state.people.find((x) => x.id === p.id)
  const hint = (p: Person) => {
    const n = used(p)
    return [p.hosted ? t('带过 {n} 局', { n: p.hosted }) : '', n ? t('今日 {n} 次，近 7 天 {all} 次', { n: n.today, all: n.week }) : ''].filter(Boolean).join(' · ') || undefined
  }
  return (<>
    <SetGroup title={t('借出 AI')} footer={t('Key 保存在联机服务，仅用于转发 AI 请求，借用的人无法查看。录音转文字和生成图标不在借用范围内。')}>
      {lend ? (<>
        <SetRow title={nameOf(lend.provider)} hint={<>
          <div>{lend.model}</div>
          {lend.error ? <div style={{ color: 'var(--warningRed)' }}>{lend.error === 401 || lend.error === 403 ? t('Key 已失效，请更新。') : t('额度不足或请求过于频繁。')}</div> : null}
        </>} right={<SetButton danger disabled={busy} onClick={() => act(stopLending())}>{t('停止借出')}</SetButton>} />
        <SetRow title={t('更新 Key 和模型')} hint={ready ? `${own.provider.name} · ${own.model}` : t('请先在 AI 设置中填写 Key 和模型。')} right={<SetButton disabled={busy || !ready} onClick={upload}>{t('更新')}</SetButton>} />
      </>) : (
        <SetRow title={own.provider.name} hint={ready ? own.model : t('请先在 AI 设置中填写 Key 和模型。')} right={<SetButton disabled={busy || !ready} onClick={() => showAlert({
          title: t('借出 AI Key？'), message: t('Key 将上传至联机服务，费用由你承担。'),
          buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('借出'), action: upload }],
        })}>{t('借出')}</SetButton>} />
      )}
      <SetRow title={t('每人每日次数')} right={<SetSegments options={[[20, '20'], [50, '50'], [100, '100'], [0, t('不限')]]} value={state.limit} onChange={(n) => act(lendLimit(n))} />} />
    </SetGroup>
    <SetGroup title={t('可使用的人')}>
      <SetRow title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <SFIcon name="magnifyingglass" size={16} color="var(--muted)" />
          <PlainTextArea singleLine value={q} onChange={setQ} placeholder={t('搜名字')} style={{ flex: 1, ...rounded(15, 600) }} />
        </div>
      } />
      {people.filter((p) => !word || p.name.toLowerCase().includes(word)).slice(0, 200).map((p) => (
        <SetRow key={p.id} title={p.name} hint={hint(p)} right={<SetSwitch on={!!used(p)} label={p.name} onChange={(on) => act(lendTo(p.id, on))} />} />
      ))}
    </SetGroup>
  </>)
}
