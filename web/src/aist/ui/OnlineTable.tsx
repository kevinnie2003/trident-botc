// AI 说书的联机房间，入座以后看到的：等人、配板时是等待页，开始以后是 PlayTable。
// 私信、群聊从 view 算好放回联机玩家页用的地方。房主也是玩家，多几个按钮（net/aistRoom.ts），看不到别人的身份
import { RemoteNotice } from '../../remote/RemoteBar'
import { PlayerJoin } from '../../remote/lazyVoice'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { t } from '../../i18n'
import { AISettingsView } from '../../ai/AISettingsView'
import { aistKey, aistOrder, keepPlans, openAistRoom, ownsRoom } from '../../net/aistRoom'
import { accountToken } from '../../net/account'
import { changeSeat, claimSeat, moveToRoom, putTalk, sendAist, usePlayer, whenRefused } from '../../net/player'
import type { AistOrder } from '../../net/protocol'
import { MePage, RulesPage } from '../../player/lazyParts'
import { NextRoomBar, PushPrompt } from '../../player/bars'
import { ExitRoomButton } from '../../player/EndView'
import { ScriptPage, SpectatorList } from '../../player/pages'
import { TownSquare } from '../../player/TownSquare'
import { SeatLine, SeatPage, SeatTab } from '../../player/SeatPage'
import { RoomMenu } from '../../player/RoomMenu'
import { TownNote } from '../../player/DayView'
import { bigButton, page } from '../../player/styles'
import { phaseText } from '../../game/phase'
import { dressed, type CrowdPerson } from '../../account/crowd'
import { SetStepper, SetSegments } from '../../settings/SettingsKit'
import { HOME } from '../../site'
import { showAlert } from '../../ui/Alert'
import { useBackLayer } from '../../ui/backLayer'
import { rounded } from '../../ui/kit'
import { LoadState } from '../../ui/LoadState'
import { showToast } from '../../ui/Toasts'
import { counts, roleOf } from '../table'
import { MAX_PLAYERS, MIN_PLAYERS } from './limits'
import { lacking } from '../unable'
import { PlayTable, rulingTags } from './PlayTable'
import { groupsOf, inboxOf } from './room'
import { stuckText } from './stuck'
import { refusedText } from './words'
import { useVoice } from './voice'
import { canSpeak, speak } from '../../ui/speak'
import { pickVoice } from '../../ui/VoicePicker'
import { settings, useSettings } from '../../settings/store'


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

/** 阶段、房间号、连接状态、几个人在旁观 */
function RoomLine({ code }: { code: string }) {
  const watching = usePlayer((s) => s.room?.spectators?.filter((x) => x.online).length ?? 0), phase = usePlayer((s) => s.room?.phase)
  return <SeatLine phase={phase ? phaseText(phase) : ''} code={code}>{watching ? <span className="watching" style={{ color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('旁观 {n}', { n: watching })}</span> : null}</SeatLine>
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
  // 开始了、结束了：别让“我的”盖着
  useEffect(() => { setAccount(false) }, [stage])

  const waiting = stage === 'read' || stage === 'lobby'
  const names = useMemo(() => room?.ended?.names ?? room?.seats.map((s) => s.name) ?? [], [room]), voice = useSettings((s) => s.aistVoice)
  useVoice(code, owner, waiting || stage === 'deal', view)
  const ask = (title: string, label: string, action: () => void, message?: string) => showAlert({ title, message, buttons: [{ label: t('取消'), role: 'cancel' }, { label, role: 'destructive', action }] })
  const menu = stage === 'over' ? <ExitRoomButton /> : (
    <RoomMenu onSeat={waiting ? () => { changeSeat() } : undefined} host={owner ? [
      ...(canSpeak() ? [{ label: voice ? t('关闭语音播报') : t('开启语音播报'), role: 'plain' as const, action: () => { settings().set('aistVoice', !voice); if (!voice) speak(t('语音播报已开启')) } }, ...(voice ? [{ label: t('播报音色'), role: 'plain' as const, action: pickVoice }] : [])] : []),
      ...(stage === 'play' && room?.remote?.voice ? [{ label: room.remote.rec ? t('停止录音') : t('开始录音'), role: 'plain' as const, action: () => void run({ op: 'remote', on: true, voice: true, rec: !room.remote?.rec }) }] : []),
      ...(stage === 'play' ? [
        { label: t('跳过等待'), role: 'plain' as const, action: () => ask(t('跳过等待？'), t('跳过'), () => { void run({ op: 'skip' }) }, t('未作答的玩家视为不发动能力。')) },
        { label: t('提前结束'), role: 'plain' as const, action: () => showAlert({
          title: t('提前结束对局'), message: t('选择获胜阵营，结束后公布全部身份。'),
          buttons: [{ label: t('善良获胜'), action: () => void run({ op: 'end', side: 'good' }) }, { label: t('邪恶获胜'), action: () => void run({ op: 'end', side: 'evil' }) }, { label: t('取消'), role: 'cancel' }],
        }) },
      ] : []),
      { label: t('关闭房间'), role: 'destructive', action: () => ask(t('关闭房间？'), t('关闭房间'), () => void run({ op: 'close' }), t('所有玩家都会离开，对局不会计入战绩。')) },
    ] : []} />
  )
  const accountPage = (
    <>
      <MePage open={account} onClose={() => setAccount(false)} onRules={() => setRules(true)} />
      {rules ? <Suspense fallback={null}><RulesPage overlay onClose={() => setRules(false)} /></Suspense> : null}
    </>
  )

  if (!room || waiting || stage === 'deal') return <><Lobby owner={owner} onAccount={() => setAccount(true)} corner={menu} />{accountPage}</>
  if (!view || !table) return <><div style={page}><LoadState /></div>{accountPage}</>
  return (
    <>
      <PlayTable
        key={code} id={code} view={view} script={table.script} plans={table.plans} names={names} me={seat} send={sendAist}
        line={<RoomLine code={code} />} onAccount={() => setAccount(true)} onMust={() => { setAccount(false); setRules(false) }} corner={menu}
        notice={(calm) => <>
          <Stuck code={code} owner={owner} />
          {calm ? <PushPrompt /> : null}
          <RemoteNotice bare={stage === 'over'} />
          {stage === 'over' ? <NextRoomBar /> : null}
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
    const got = await openAistRoom(table.script, room.seats.length, code, room.remote && { ...(room.remote.voice ? { voice: true } : {}) })
    setBusy(false)
    if ('error' in got) showAlert({ title: got.error, buttons: [{ label: t('好') }] })
    else moveToRoom(got.code)
  }
  return <button style={{ ...bigButton(true, busy), marginTop: 8 }} disabled={busy} onClick={() => void again()}>{t('再来一局')}</button>
}

/** 等人、读剧本、配板 */
function Lobby({ owner, onAccount, corner }: { owner: boolean; onAccount: () => void; corner: ReactNode }) {
  const code = usePlayer((s) => s.code), seat = usePlayer((s) => s.seat), name = usePlayer((s) => s.name)
  const room = usePlayer((s) => s.room), script = usePlayer((s) => s.script), table = usePlayer((s) => s.table)
  const [roles, setRoles] = useState(false)
  const { busy, run } = useOrder(code)
  const r = room?.aist, seats = room?.seats ?? [], n = seats.length, taken = seats.filter((s) => s.taken).length
  const dealing = r?.stage === 'deal', cannot = r?.cannot ?? [], reading = r?.stage === 'read' ? r.read ?? [0, 0] : null
  const short = !reading && lacking(script?.characters ?? [], cannot, counts(n))
  const why = short ? t('可用角色不足') : reading ? (r?.stuck ? t('已暂停') : reading[0] ? t('正在读取剧本 {a}/{b}', { a: reading[0], b: reading[1] }) : t('正在读取剧本…')) : taken < n ? t('等待玩家入座 {a}/{b}', { a: taken, b: n }) : ''
  const sit = useCallback((i: number) => claimSeat(i, name), [name])
  const others = (p: CrowdPerson, zoom: () => void) => showAlert({
    title: t('{n}号 {name}', { n: p.seat + 1, name: p.name }), message: t('移出后座位会空出来，对方需重新选座位。'),
    buttons: [
      ...(dressed(p.avatar) ? [{ label: t('查看装扮'), action: zoom }] : []),
      { label: t('移出'), role: 'destructive' as const, action: () => void run({ op: 'kick', seat: p.seat }) }, { label: t('取消'), role: 'cancel' as const },
    ],
  })
  const soft: React.CSSProperties = { borderRadius: 14, background: 'color-mix(in srgb, var(--mainbg) 78%, transparent)', flexShrink: 0 }
  return (
    <SeatPage
      town seat={seat} name={name} quick={null} onOpen={() => {}} corner={corner}
      line={<>{owner ? <span style={{ color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('房主')}</span> : null}</>}
      tabs={<>
        <SeatTab icon="doc.on.doc" label={t('角色')} onClick={() => setRoles(true)} />
        <SeatTab icon="person.crop.circle" label={t('我的')} onClick={onAccount} />
      </>}
      layers={roles ? <ScriptPage notes={table ? Object.fromEntries(table.plans.flatMap((x) => (x.note && x.note !== roleOf(table.script, x.role)?.ability ? [[x.role, x.note]] : []))) : undefined} tags={rulingTags(cannot)} onClose={() => setRoles(false)} /> : null}
    >
      <Stuck code={code} owner={owner} />
      <PushPrompt />
      {dealing ? <TownNote title={t('正在配板发牌…')} sub={t('完成后将在此显示你的角色。')} /> : (
        // 别人照着输的，写大
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <div style={{ flexShrink: 0 }}>
            <div style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 65%, transparent)', lineHeight: 1.2 }}>{t('房间号')}</div>
            <div style={{ ...rounded(40, 900), lineHeight: 1.05, letterSpacing: 4 }}>{code}</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
            <div style={{ ...rounded(18, 900), lineHeight: 1.25, overflow: 'hidden', overflowWrap: 'anywhere', maxHeight: 45 }}>{script?.name || t('无名剧本')}</div>
            <div style={{ ...rounded(14, 700), color: 'color-mix(in srgb, currentColor 65%, transparent)' }}>{t('AI 说书 · {n} 人', { n })}</div>
          </div>
        </div>
      )}
      <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {cannot.length && !dealing ? (
          <div style={{ ...soft, padding: '8px 14px' }}>
            <span style={{ ...rounded(13, 800), color: 'var(--muted)' }}>{t('AI 说书暂不支持，本局不会出现')}</span>
            <div style={{ ...rounded(15, 800), lineHeight: 1.4 }}>{cannot.join(t('、'))}</div>
            {short ? <div style={{ ...rounded(14, 700), color: 'var(--warningRed)', lineHeight: 1.4 }}>{t('其余角色不足 {n} 人局，请减少人数或更换剧本。', { n })}</div> : null}
          </div>
        ) : null}
        <TownSquare fill bare onSeat={dealing ? undefined : sit} onPerson={owner && !dealing ? others : undefined} style={{ minHeight: 240 }} />
        {dealing ? null : <SpectatorList />}
      </div>
      {dealing ? null : <PlayerJoin bare />}
      {dealing ? null : owner ? (
        <>
          <div style={{ ...soft, display: 'flex', alignItems: 'center', gap: 10, padding: '6px 14px' }}>
            <span style={{ ...rounded(16, 800), flex: 1 }}>{t('人数')}</span>
            <SetStepper text={n} onMinus={() => void run({ op: 'seats', count: n - 1 })} onPlus={() => void run({ op: 'seats', count: n + 1 })} minusOff={busy || n <= MIN_PLAYERS} plusOff={busy || n >= MAX_PLAYERS} />
          </div>
          <SetSegments full options={[[0, t('线下')], [1, t('线上')], ...(room?.canVoice ? [[2, t('线上+语音')] as [number, string]] : [])]} value={room?.remote ? (room.remote.voice ? 2 : 1) : 0} onChange={(v) => void run({ op: 'remote', on: v > 0, voice: v === 2 })} />
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button style={{ ...bigButton(false), flex: 1, ...rounded(16, 900) }} onClick={() => { location.href = `${HOME}library/?aist=${code}` }}>{t('更换剧本')}</button>
            <button style={{ ...bigButton(true, !!why || busy), flex: 1.8, ...rounded(16, 900) }} disabled={!!why || busy} onClick={() => void run({ op: 'start' })}>{why || t('开始')}</button>
          </div>
        </>
      ) : <div style={{ ...rounded(16, 800), textAlign: 'center', padding: '14px 0', flexShrink: 0 }}>{why || t('等待房主开始')}</div>}
      {dealing ? null : <div style={{ ...rounded(14, 600), color: 'color-mix(in srgb, currentColor 65%, transparent)', lineHeight: 1.35, textAlign: 'center', flexShrink: 0, textWrap: 'balance' }}>{reading && !r?.stuck ? t('AI 正在读取剧本，约需 1 分钟，可先邀请玩家入座。') : !room?.remote ? t('讨论当面进行，夜晚信息和提名投票在手机上完成。') : room.remote.voice ? t('玩家在手机上前往不同地点私聊，使用内置语音。') : t('玩家在手机上前往不同地点私聊，使用其他语音软件。')}</div>}
    </SeatPage>
  )
}
