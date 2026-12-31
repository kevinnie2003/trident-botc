// AI 说书的联机房间，入座以后看到的：等人、配板时是等待页，开始以后是 PlayTable。
// 私信、群聊从 view 算好放回联机玩家页用的地方。房主也是玩家，多几个按钮（net/aistRoom.ts），看不到别人的身份
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../../i18n'
import { AISettingsView } from '../../ai/AISettingsView'
import { aistKey, aistOrder, keepPlans, openAistRoom, ownsRoom } from '../../net/aistRoom'
import { accountToken } from '../../net/account'
import { changeSeat, claimSeat, leaveRoom, moveToRoom, putTalk, sendAist, usePlayer, whenRefused } from '../../net/player'
import type { AistOrder } from '../../net/protocol'
import { AccountView, RulesPage } from '../../player/lazyParts'
import { NextRoomBar, PushPrompt, RecordingNotice, StatusDot, TalkBar } from '../../player/bars'
import { ExitRoomButton } from '../../player/EndView'
import { ScriptPage, SpectatorList } from '../../player/pages'
import { TownSquare } from '../../player/TownSquare'
import { bigButton, column, page, tabButton } from '../../player/styles'
import { SetStepper } from '../../settings/SettingsKit'
import { HOME } from '../../site'
import { showAlert } from '../../ui/Alert'
import { useBackLayer } from '../../ui/backLayer'
import { rounded, STChoice, STSection } from '../../ui/kit'
import { LoadState } from '../../ui/LoadState'
import { SFIcon } from '../../ui/SFIcon'
import { showToast } from '../../ui/Toasts'
import { counts, roleOf } from '../table'
import { MAX_PLAYERS, MIN_PLAYERS } from './limits'
import { lacking } from '../unable'
import { PlayTable, rulingTags } from './PlayTable'
import { groupsOf, inboxOf } from './room'
import { stuckText } from './stuck'
import { refusedText } from './words'

const faint: React.CSSProperties = { ...rounded(15, 700), color: 'var(--muted)', lineHeight: 1.45 }
const oneLine: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }

/** 房主做一件事，不成功弹出来 */
export function useOrder(code: string) {
  const [busy, setBusy] = useState(false)
  const run = async (order: AistOrder) => {
    setBusy(true)
    const no = await aistOrder(code, order)
    setBusy(false)
    if (no) showAlert({ title: no, buttons: [{ label: t('好') }] })
    return !no
  }
  return { busy, run }
}

/** AI 停住了：大家都看得到，房主能重试、换 Key */
function Stuck({ code, owner }: { code: string; owner: boolean }) {
  const why = usePlayer((s) => s.room?.aist?.stuck)
  const { busy, run } = useOrder(code)
  const [settings, setSettings] = useState(false)
  if (!why) return null
  const retry = () => { const ai = aistKey(); void run({ op: 'retry', ...(ai ? { ai, ...('lent' in ai ? { account: accountToken() } : {}) } : {}) }) }
  const pill: React.CSSProperties = { ...rounded(15, 900), padding: '8px 14px', borderRadius: 11, flexShrink: 0 }
  return (
    <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: '11px 14px', borderRadius: 14, background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0 }}>
      <div style={{ ...rounded(15, 800), lineHeight: 1.35 }}>{t('AI 说书已暂停：{why}', { why: stuckText(why) })}{owner ? '' : t('，请等待房主处理')}</div>
      {owner ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <button disabled={busy} onClick={retry} style={{ ...pill, flex: 1, background: 'var(--paper)', color: 'var(--ink)' }}>{t('重试')}</button>
          <button onClick={() => setSettings(true)} style={{ ...pill, flex: 1, border: '1px solid color-mix(in srgb, var(--paper) 45%, transparent)' }}>{t('AI 设置')}</button>
        </div>
      ) : null}
      <AISettingsView open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}

/** 房间号、连接状态、几个人在旁观 */
function RoomLine({ code }: { code: string }) {
  const watching = usePlayer((s) => s.room?.spectators?.filter((x) => x.online).length ?? 0)
  return <><span style={{ whiteSpace: 'nowrap' }}>{t('房间 {code}', { code })}</span><StatusDot />{watching ? <span>{t('旁观 {n}', { n: watching })}</span> : null}</>
}

/** 有人来旁观：所有玩家都弹一条，免得有人偷看魔典没人知道。进房间时已经在旁观的不弹 */
function useWatcherToasts(code: string) {
  const list = usePlayer((s) => s.room?.spectators)
  const known = useRef<{ code: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (!list) return
    const before = known.current?.code === code ? known.current.ids : null
    if (before) for (const s of list) {
      if (!before.has(s.id)) showToast({ id: `watch-${s.id}`, title: t('{name} 正在旁观', { name: s.name || t('旁观的人') }) })
    }
    known.current = { code, ids: new Set([...(before ?? []), ...list.map((s) => s.id)]) }
  }, [code, list])
}

export function OnlineTable() {
  const code = usePlayer((s) => s.code), seat = usePlayer((s) => s.seat), room = usePlayer((s) => s.room)
  const view = usePlayer((s) => s.view), table = usePlayer((s) => s.table)
  const [account, setAccount] = useState(false)
  const [rules, setRules] = useState(false)
  useBackLayer(account, () => setAccount(false))
  useBackLayer(rules, () => setRules(false))
  const owner = ownsRoom(code), stage = room?.aist?.stage ?? 'read'
  const { run } = useOrder(code)
  useWatcherToasts(code)
  useLayoutEffect(() => {
    if (!view || !table) return
    const { messages, sent } = inboxOf(view, table.script, seat)
    putTalk(messages, sent, groupsOf(view))
  }, [view, table, seat])
  useEffect(() => { whenRefused((no) => showToast({ id: 'aist', group: 'aist', title: refusedText(no) })); return () => whenRefused(() => {}) }, [])
  useEffect(() => { if (owner && table) keepPlans(table.script, table.plans) }, [owner, table])
  // 开始了、结束了：别让账号页盖着
  useEffect(() => { setAccount(false) }, [stage])

  const waiting = stage === 'read' || stage === 'lobby'
  const ask = (title: string, label: string, action: () => void, message?: string) => showAlert({ title, message, buttons: [{ label: t('取消'), role: 'cancel' }, { label, role: 'destructive', action }] })
  const choice = (label: string, onClick: () => void, red = false) => (
    <STChoice selected={false} onClick={onClick} style={red ? { color: 'var(--warningRed)' } : undefined}><span style={rounded(16, 800)}>{label}</span></STChoice>
  )
  const row: React.CSSProperties = { display: 'flex', gap: 10, flexWrap: 'wrap' }
  const accountPage = (
    <>
      <AccountView open={account} onClose={() => setAccount(false)} top={<>
        <STSection title={t('你的座位')}>
          <div style={row}>
            {waiting ? choice(t('换座位'), () => { if (changeSeat()) setAccount(false) }) : null}
            {choice(t('新手规则'), () => { setAccount(false); setRules(true) })}
            {choice(t('离开座位'), () => ask(t('离开座位？'), t('离开'), () => leaveRoom(true), t('离开后座位会空出来，回来要重新选座位。')), true)}
          </div>
        </STSection>
        {owner && stage !== 'over' ? (
          <STSection title={t('房主')}>
            <div style={row}>
              {stage === 'play' ? choice(t('跳过等待'), () => ask(t('跳过等待？'), t('跳过'), () => { void run({ op: 'skip' }).then((ok) => { if (ok) setAccount(false) }) }, t('未作答的玩家视为不发动能力。'))) : null}
              {stage === 'play' ? choice(t('提前结束'), () => showAlert({
                title: t('提前结束对局'), message: t('选择获胜阵营，结束后公布全部身份。'),
                buttons: [{ label: t('善良获胜'), action: () => void run({ op: 'end', side: 'good' }) }, { label: t('邪恶获胜'), action: () => void run({ op: 'end', side: 'evil' }) }, { label: t('取消'), role: 'cancel' }],
              })) : null}
              {choice(t('关闭房间'), () => ask(t('关闭房间？'), t('关闭房间'), () => void run({ op: 'close' }), t('所有玩家都会离开，对局不会计入战绩。')), true)}
            </div>
          </STSection>
        ) : null}
      </>} />
      {rules ? <Suspense fallback={null}><RulesPage overlay onClose={() => setRules(false)} /></Suspense> : null}
    </>
  )

  if (!room || waiting || stage === 'deal') return <><Lobby owner={owner} onAccount={() => setAccount(true)} />{accountPage}</>
  if (!view || !table) return <><div style={page}><LoadState /></div>{accountPage}</>
  const names = room.ended?.names ?? room.seats.map((s) => s.name)
  return (
    <>
      <PlayTable
        key={code} id={code} view={view} script={table.script} plans={table.plans} names={names} me={seat} send={sendAist}
        line={<RoomLine code={code} />} onAccount={() => setAccount(true)} onMust={() => { setAccount(false); setRules(false) }} corner={stage === 'over' ? <ExitRoomButton /> : undefined}
        notice={(calm, busy) => <>
          <Stuck code={code} owner={owner} />
          {stage === 'over' ? null : <RecordingNotice />}
          {calm ? <PushPrompt /> : null}
          {stage === 'over' ? <NextRoomBar /> : <TalkBar quiet={busy} />}
        </>}
        end={{ owner, onReveal: owner ? (what) => void run({ op: 'reveal', what }) : undefined, foot: owner && !room.nextRoom ? <Again code={code} /> : null }}
      />
      {accountPage}
    </>
  )
}

/** 房主：同一个剧本、同样人数再开一局。别人的页面上会出现“下一局的房间” */
function Again({ code }: { code: string }) {
  const [busy, setBusy] = useState(false)
  const again = async () => {
    const { table, room } = usePlayer.getState()
    if (!table || !room) return
    setBusy(true)
    const got = await openAistRoom(table.script, room.seats.length, code)
    setBusy(false)
    if ('error' in got) showAlert({ title: got.error, buttons: [{ label: t('好') }] })
    else moveToRoom(got.code)
  }
  return <button style={{ ...bigButton(true, busy), marginTop: 8 }} disabled={busy} onClick={() => void again()}>{t('再来一局')}</button>
}

/** 等人、读剧本、配板 */
function Lobby({ owner, onAccount }: { owner: boolean; onAccount: () => void }) {
  const code = usePlayer((s) => s.code), seat = usePlayer((s) => s.seat), name = usePlayer((s) => s.name)
  const room = usePlayer((s) => s.room), script = usePlayer((s) => s.script), table = usePlayer((s) => s.table)
  const [roles, setRoles] = useState(false)
  const { busy, run } = useOrder(code)
  const r = room?.aist, seats = room?.seats ?? [], n = seats.length, taken = seats.filter((s) => s.taken).length
  const dealing = r?.stage === 'deal', cannot = r?.cannot ?? [], reading = r?.stage === 'read' ? r.read ?? [0, 0] : null
  const short = !reading && lacking(script?.characters ?? [], cannot, counts(n))
  const why = short ? t('可用角色不足') : reading ? (r?.stuck ? t('已暂停') : reading[0] ? t('正在读取剧本 {a}/{b}', { a: reading[0], b: reading[1] }) : t('正在读取剧本…')) : taken < n ? t('等待玩家入座 {a}/{b}', { a: taken, b: n }) : ''
  const kick = (i: number) => showAlert({
    title: t('移出 {n}号 {name}？', { n: i + 1, name: seats[i].name }), message: t('座位会空出来，对方需重新选座位。'),
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('移出'), role: 'destructive', action: () => void run({ op: 'kick', seat: i }) }],
  })
  return (
    <div style={{ ...page, ...column, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...rounded(24, 900) }}>{seat + 1}</div>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
          <div style={{ ...rounded(18, 900), ...oneLine }}>{name || t('{n}号', { n: seat + 1 })}</div>
          <div style={{ ...rounded(13, 700), display: 'flex', gap: 8, color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{owner ? t('房主') : null}<StatusDot /></div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        <button className="player-tab" style={tabButton} onClick={() => setRoles(true)}><SFIcon name="doc.on.doc" size={18} /><span>{t('角色')}</span></button>
        <button className="player-tab" style={tabButton} onClick={onAccount}><SFIcon name="person.crop.circle" size={18} /><span>{t('账号')}</span></button>
      </div>
      <Stuck code={code} owner={owner} />
      <PushPrompt />
      <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 6 }}>
        <div style={{ textAlign: 'center' }}>
          {/* 别人照着输的，写大 */}
          <div style={{ ...rounded(15, 700), color: 'var(--muted)' }}>{t('房间号')}</div>
          <div style={{ ...rounded(44, 900), lineHeight: 1.1, letterSpacing: 5, marginRight: -5 }}>{code}</div>
          <div style={{ ...rounded(19, 900), lineHeight: 1.3, marginTop: 10, overflowWrap: 'anywhere' }}>{script?.name || t('无名剧本')}</div>
          <div style={{ ...faint, marginTop: 1 }}>{t('AI 说书 · {n} 人', { n })}</div>
        </div>
        {cannot.length && !dealing ? (
          <div style={{ padding: '10px 14px', borderRadius: 16, background: 'var(--paper)', display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
            <span style={{ ...rounded(13, 800), color: 'var(--muted)' }}>{t('AI 说书暂不支持，本局不会出现')}</span>
            <span style={{ ...rounded(16, 800), lineHeight: 1.4 }}>{cannot.join(t('、'))}</span>
            {short ? <span style={{ ...rounded(14, 700), color: 'var(--warningRed)', lineHeight: 1.4 }}>{t('其余角色不足 {n} 人局，请减少人数或更换剧本。', { n })}</span> : null}
          </div>
        ) : null}
        {dealing ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <SFIcon name="moon" size={52} />
            <div style={rounded(22, 900)}>{t('正在配板发牌…')}</div>
            <div style={faint}>{t('完成后将在此显示你的角色。')}</div>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 8 }}>
              {seats.map((s, i) => (
                <button key={i} disabled={s.taken && (!owner || i === seat)} onClick={() => (s.taken ? kick(i) : claimSeat(i, name))} style={{
                  height: 68, borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, color: 'var(--ink)', minWidth: 0, padding: '0 4px',
                  background: s.taken ? 'var(--paper)' : 'transparent', border: s.taken ? '1px solid var(--line)' : '1.5px dashed var(--line)',
                }}>
                  <span style={{ ...rounded(21, 900), opacity: s.taken ? 1 : 0.4 }}>{i + 1}</span>
                  <span style={{ ...rounded(12, i === seat ? 900 : 700), ...oneLine, maxWidth: '100%', opacity: s.taken ? 1 : 0.5 }}>{s.taken ? s.name || t('有人') : t('空')}</span>
                </button>
              ))}
            </div>
            {taken < n ? <div style={{ ...faint, textAlign: 'center', marginTop: -6 }}>{t('点击空座位可换座位')}</div> : null}
            {owner ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 16, background: 'var(--paper)' }}>
                <span style={{ ...rounded(16, 800), flex: 1 }}>{t('人数')}</span>
                <SetStepper text={n} onMinus={() => void run({ op: 'seats', count: n - 1 })} onPlus={() => void run({ op: 'seats', count: n + 1 })} minusOff={busy || n <= MIN_PLAYERS} plusOff={busy || n >= MAX_PLAYERS} />
              </div>
            ) : null}
            <TownSquare />
            <div style={{ ...faint, textAlign: 'center' }}>{reading && !r?.stuck ? t('AI 正在读取剧本，约需 1 分钟，可先邀请玩家入座。') : t('讨论当面进行，夜晚信息和提名投票在手机上完成。')}</div>
            <SpectatorList />
          </>
        )}
      </div>
      {dealing ? null : owner ? (
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button style={{ ...bigButton(false), flex: 1, ...rounded(16, 900) }} onClick={() => { location.href = `${HOME}library/?aist=${code}` }}>{t('更换剧本')}</button>
          <button style={{ ...bigButton(true, !!why || busy), flex: 1.8, ...rounded(16, 900) }} disabled={!!why || busy} onClick={() => void run({ op: 'start' })}>{why || t('开始')}</button>
        </div>
      ) : <div style={{ ...rounded(16, 800), textAlign: 'center', padding: '14px 0', flexShrink: 0 }}>{why || t('等待房主开始')}</div>}
      {roles ? <ScriptPage notes={table ? Object.fromEntries(table.plans.flatMap((x) => (x.note && x.note !== roleOf(table.script, x.role)?.ability ? [[x.role, x.note]] : []))) : undefined} tags={rulingTags(cannot)} onClose={() => setRoles(false)} /> : null}
    </div>
  )
}
