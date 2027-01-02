// 夜晚顺序每一行下面的联机按钮：发信息、让他选（人和角色都不选就是让他打字回答），间谍和寡妇还能发魔典；首夜的爪牙信息和恶魔信息预先写好、改完再发
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../game/store'
import type { Character, OrderInfo } from '../game/types'
import { isRoleName } from '../game/roleNames'
import { bluffLine, firstNightInfo, hasBlankLine, NO_BLUFFS, seatIs } from '../game/rules'
import { wakeIfTonight } from '../game/actions'
import { rounded, STChoice, STPageHeader } from '../ui/kit'
import { Sheet } from '../ui/Sheet'
import { useCompact } from '../ui/compact'
import { showAlert } from '../ui/Alert'
import { PlainTextArea } from '../ui/PlainTextArea'
import { infoMessages, lastMessageFor, messageStatus, openWhisper, sendGrimoire, sendText, sendTexts, useHost, type ChooseOptions, type InfoKind } from '../net/host'
import { chooseWhat } from '../net/choose'
import { isBlank, nightDuty, readTemplate, type DutyStep, dutyGroups } from '../net/duty'
import { guessChoose } from '../net/guessChoose'
import { whenNow } from '../game/dutyWhen'
import { useFollow } from './follow'
import { isGrimoireViewer } from '../net/grimoire'
import { t } from '../i18n'
import { openNotepadWith } from '../overlays/Notepad'
import { Bluffs } from '../mobile/InfoPage'
import { NightLine, useNightReady } from './NightAI'
import { ChooseSheet, rememberedChoose } from './ChooseSheet'
import { InfoSheet } from './InfoSheet'
import { MarkButtons } from './MarkButtons'
import { writeTo } from './drafts'
import { nightSent } from '../ai/nightAuto'
import { CallChip } from './RemoteHost'

const chip: React.CSSProperties = {
  ...rounded(14, 800), padding: '5px 12px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', flexShrink: 0,
}

interface Draft {
  kind: InfoKind
  title: string
  notes: string[]
  items: { seat: number; text: string }[]
}

/** 关掉夜晚顺序里打开的“让他选”“发到手机”设置页（新手教程换步骤、点“帮我做”时用，免得盖着下一步） */
export function closeOrderSheets() {
  window.dispatchEvent(new Event(CLOSE_EVENT))
}
const CLOSE_EVENT = 'st-close-order-sheets'

/**
 * 首夜的爪牙信息、恶魔信息。罂粟种植者在场时爪牙信息“下一个”不会叫到，但说书人要发照样能发（他可能中了毒，或者是还没挂标记的酒鬼）：
 * 内容照常写好，旁边和发送前都写着 held 这句提醒
 */
function infoFor(kind: 'minion' | 'demon', table: Parameters<typeof firstNightInfo>[1]) {
  const info = firstNightInfo(kind, table)
  if (kind === 'demon' || !info.poppy) return { ...info, held: '' }
  const held = t('罂粟种植者在场，爪牙不知道恶魔是谁')
  const all = firstNightInfo(kind, table, false)
  return { ...all, notes: [held, ...all.notes], held }
}

/**
 * 不开房间（举设备给玩家看）时，首夜的爪牙信息、恶魔信息一键写进记事本。
 * 爪牙一起唤醒，写一份：恶魔是谁，爪牙不止一个时再写全部爪牙；恶魔和疯子各写一份
 */
function NotepadInfo({ kind, stop }: { kind: 'minion' | 'demon'; stop: (e: React.PointerEvent | React.MouseEvent) => void }) {
  const players = useGame((s) => s.playersAssignedCharacters)
  const states = useGame((s) => s.playersStates)
  const alive = useGame((s) => s.playersIsAlive)
  const bluffs = useGame((s) => s.notPresentedGoodCharacters)
  const playable = useGame((s) => s.playableCharacters)
  const { items, notes } = infoFor(kind, { players, states, alive, bluffs })
  const seats = (list: number[]) => list.map((i) => t('{n}号', { n: i + 1 })).join(t('、'))
  const texts = kind === 'minion'
    ? (items.length ? [{ label: '', text: items[0].text.split('\n')[0] + (items.length > 1 ? '\n' + t('爪牙：{seats}', { seats: seats(items.map((x) => x.seat)) }) : '') }] : [])
    : items.map((x) => ({ label: items.length > 1 ? t('{n}号', { n: x.seat + 1 }) : '', text: x.text }))
  const dim: React.CSSProperties = { ...rounded(13, 600), color: 'color-mix(in srgb, currentColor 60%, transparent)' }
  return (
    <div onPointerDown={stop} onPointerUp={stop} onClick={stop} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 5 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {texts.map((x, i) => (
          <button key={i} style={chip} onClick={() => openNotepadWith(x.text)}>
            {x.label ? t('{who} 写进记事本', { who: x.label }) : t('写进记事本')}
          </button>
        ))}
        {!texts.length ? <span style={dim}>{kind === 'demon' ? noDemonText(players, playable) : t('场上没有这类角色')}</span> : null}
      </div>
      {texts.length ? notes.map((n, i) => <span key={i} style={dim}>{n}</span>) : null}
    </div>
  )
}

/** 没有人拿着恶魔牌，剧本里有小怪宝：首夜跳过爪牙信息、恶魔信息，也没有伪装（官方写法），说明一句，免得以为漏发 */
const noDemonText = (players: Character[], playable: Character[]) =>
  (!players.some((c) => c.team === 'demon') && playable.some((c) => isRoleName(c.name, '小怪宝')) ? t('小怪宝在场时，邪恶阵营没有伪装') : t('场上没有这类角色')) // i18n-ignore 角色名

export function OrderActions({ info }: { info: OrderInfo }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  useEffect(() => {
    const close = () => setDraft(null)
    window.addEventListener(CLOSE_EVENT, close)
    return () => window.removeEventListener(CLOSE_EVENT, close)
  }, [])
  const online = useHost((s) => s.status === 'online')
  const room = useHost((s) => s.room)
  const messages = useHost((s) => s.messages)
  const players = useGame((s) => s.playersAssignedCharacters)
  const states = useGame((s) => s.playersStates)
  const alive = useGame((s) => s.playersIsAlive)
  const bluffs = useGame((s) => s.notPresentedGoodCharacters)
  const playable = useGame((s) => s.playableCharacters)
  const stop = (e: React.PointerEvent | React.MouseEvent) => e.stopPropagation()
  // 没开房间（断线重连时房间还在，按钮留着、变灰）
  if (!room && info.playerID < 0) return info.playerID === -2 || info.playerID === -3 ? <NotepadInfo kind={info.playerID === -2 ? 'minion' : 'demon'} stop={stop} /> : null

  // 首夜：爪牙信息、恶魔信息
  if (room && (info.playerID === -2 || info.playerID === -3)) {
    // 谁收什么信息的规则在 game/rules.ts
    const kind: InfoKind = info.playerID === -2 ? 'minion' : 'demon'
    const { items, notes, held } = infoFor(kind, { players, states, alive, bluffs })
    const seated = items.length > 0 && items.every((x) => room.seats[x.seat]?.taken)
    const ready = online && seated
    // 发过了：每个人读了没有
    const sent = infoMessages(messages, kind, room.phase)
    const latest = new Map(sent.map((m) => [m.seat, m]))
    const status = [...latest].sort(([a], [b]) => a - b).map(([seat, m]) => `${t('{n}号', { n: seat + 1 })} ${messageStatus(m)}`).join(t('，'))
    const open = () => setDraft({ kind, title: info.playerID === -2 ? t('发给爪牙：恶魔是谁') : t('发给恶魔：爪牙和伪装'), notes, items })
    return (
      <div onPointerDown={stop} onPointerUp={stop} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 5 }}>
        <button style={{ ...chip, opacity: ready ? 1 : 0.35 }} disabled={!ready} onClick={open}>{sent.length ? t('再发一次…') : t('发到手机…')}</button>
        {status ? <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 70%, transparent)' }}>{status}</span> : null}
        {!seated ? <span style={{ ...rounded(13, 600), color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{items.length ? t('有人还没入座') : kind === 'demon' ? noDemonText(players, playable) : t('场上没有这类角色')}</span> : null}
        {held && items.length ? <span style={{ ...rounded(13, 600), color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{held}</span> : null}
        {draft ? <DraftSheet draft={draft} info={info} onClose={() => setDraft(null)} /> : null}
      </div>
    )
  }

  return info.playerID < 0 ? null : <SeatActions info={info} stop={stop} />
}


/** 一个座位的按钮：照这个角色今晚该做的事排（net/duty.ts），该点的那个是黑的；没写过的角色是“发信息”“让他选” */
function SeatActions({ info, stop }: { info: OrderInfo; stop: (e: React.PointerEvent | React.MouseEvent) => void }) {
  const [choosing, setChoosing] = useState<{ guess: ChooseOptions; key: string } | null>(null)
  const [telling, setTelling] = useState<string[] | null>(null)
  useEffect(() => {
    const close = () => { setChoosing(null); setTelling(null) }
    window.addEventListener(CLOSE_EVENT, close)
    return () => window.removeEventListener(CLOSE_EVENT, close)
  }, [])
  const online = useHost((s) => s.status === 'online')
  const room = useHost((s) => s.room)
  const messages = useHost((s) => s.messages)
  const players = useGame((s) => s.playersAssignedCharacters)
  const characters = useGame((s) => s.characters)
  const firstNight = useGame((s) => s.firstNightOrder)
  const seat = info.playerID, name = info.characterName
  const card = players[seat]?.name === name ? players[seat] : characters.find((c) => c.name === name) ?? players[seat]
  const table = useFollow()?.table
  // 条件到没到，记录里看得出来的直接算：到了的不用写，没到的那几步不催
  const steps = nightDuty(card, firstNight), groups = dutyGroups(steps).map((g) => ({ ...g, now: !g.when || (table && whenNow(g.when, seat, table)) }))
  const can = online && !!room?.seats[seat]?.taken
  // 只看这一晚（这个阶段）发的，新的一晚从头开始
  const last = room ? lastMessageFor(messages, seat, room.phase) : undefined
  const tonight = room ? messages.filter((m) => m.seat === seat && m.phase === room.phase && !m.cancelled && !m.step?.startsWith('f-')) : []
  const answer = tonight.findLast((m) => m.kind === 'choose' && (m.picks || m.skipped))
  const known = { me: seat, ...(answer ? { picked: answer.picks ?? [], roles: answer.rolePicks ?? [] } : {}) }

  const openChat = () => openWhisper(seat, false, info)
  // AI 已经写好的，“发信息”直接带出那句；没写好、不准了才按魔典填空
  const written = useNightReady(info)
  const asks = steps.flatMap((s) => (s.k === 'ask' && !s.of ? [s.ask] : []))
  const dueAsks = groups.flatMap((g) => g.steps.flatMap((s) => (s.k === 'ask' && !s.of ? [!!g.now] : []))).flatMap((due, i) => (due ? [i] : []))
  const due = (k: DutyStep['k']) => groups.some((g) => g.now && g.steps.some((s) => s.k === k))
  const infos = steps.flatMap((s) => (s.k === 'info' ? [s.text] : []))
  const guess = guessChoose(players[seat]?.ability ?? '', info.reminder, firstNight)
  const book = isGrimoireViewer(name, players[seat]?.ability, info.reminder) || steps.some((s) => s.k === 'book')
  // 做到第几步了：发过魔典、让他选过几次（他回了才算）、发过信息。下一步的按钮是黑的
  const asked = tonight.filter((m) => m.kind === 'choose' && (m.picks || m.skipped)).length
  const todo = book && due('book') && !tonight.some((m) => m.kind === 'grimoire') ? 'book'
    : dueAsks.length > asked ? `ask${dueAsks[asked]}` : due('info') && !tonight.some((m) => m.kind === 'text') ? 'info' : ''
  const button = (key: string, label: string, onClick: () => void, on = can) => (
    <button key={key} style={{ ...chip, opacity: on ? 1 : 0.35, ...(todo === key ? { background: 'var(--ink)', color: 'var(--paper)' } : {}) }} disabled={!on} onClick={onClick}>{label}</button>
  )
  const line = (key: string, text: string) => <span key={key} style={{ ...rounded(14, 700), flexBasis: '100%', lineHeight: 1.35, color: 'color-mix(in srgb, currentColor 66%, transparent)' }}>{text}</span>
  const bookButton = button('book', t('发魔典'), () => confirmGrimoire(seat, info))
  let at = -1, told = false
  const body = groups.map((g, i) => [
    g.when && g.now !== true ? line(`when${i}`, g.now === false ? t('条件未到：{text}', { text: g.when }) : t('条件：{text}', { text: g.when })) : null,
    ...g.steps.map((s, j) => {
      if (s.k === 'decide') return line(`decide${i}-${j}`, s.text)
      if (s.k === 'book') return room ? bookButton : null
      if (s.k === 'tell' && s.who === 'all') return line(`all${i}-${j}`, t('公布：{text}', { text: readTemplate(s.text, known).map((p) => (isBlank(p) ? '＿＿' : p)).join('') }))
      if (s.k === 'ask' && !s.of) {
        const n = ++at
        if (!room) return null
        const what = s.ask.options && !s.ask.count && !s.ask.roles ? s.ask.options.length > 4 ? t('数字') : s.ask.options.join('/') : chooseWhat(s.ask)
        return button(`ask${n}`, asks.length > 1 && what ? t('让他选 {what}', { what }) : t('让他选'), () => setChoosing({ guess: s.ask, key: n ? `${name}#${n}` : name }))
      }
      // 有几种说法的只放一个按钮，进去再挑
      if (s.k === 'info' && !told) { told = true; return button('info', room ? t('发信息') : t('写信息'), () => (room && written ? openChat() : setTelling(infos)), can || !room) }
      return null
    }),
  ])
  if (!room) return body.flat().some(Boolean) ? (
    <div onPointerDown={stop} onPointerUp={stop} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 5 }}>
      {body}
      {telling ? <InfoSheet title={t('{n}号 {name}', { n: seat + 1, name })} templates={telling} known={known} onClose={() => setTelling(null)} /> : null}
    </div>
  ) : null
  const status = !room.seats[seat]?.taken ? t('没入座') : !last ? '' : messageStatus(last)
  return (
    <div onPointerDown={stop} onPointerUp={stop} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 5 }}>
      {body}
      {infos.length ? null : button('chat', t('发信息'), openChat)}
      {asks.length ? null : button('choose', t('让他选'), () => setChoosing({ guess, key: name }))}
      <CallChip seat={seat} style={chip} />
      {book && !steps.some((s) => s.k === 'book') ? bookButton : null}
      {status ? <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 70%, transparent)' }}>{status}</span> : null}
      {answer?.picks?.length ? <MarkButtons seat={seat} info={info} picks={answer.picks} steps={steps} /> : null}
      <NightLine info={info} onOpen={can ? openChat : undefined} />
      {choosing ? (
        <ChooseSheet
          seat={seat} name={choosing.key.split('#')[0]} remembered={rememberedChoose(seat, choosing.key, choosing.guess)} memory={choosing.key} guess={choosing.guess}
          onSend={() => wakeIfTonight(info)} onClose={() => setChoosing(null)}
        />
      ) : null}
      {telling ? (
        <InfoSheet
          title={t('发给 {n}号 {name}', { n: seat + 1, name })} templates={telling} known={known} onClose={() => setTelling(null)}
          onType={(text) => { setTelling(null); if (text) writeTo(seat, text, undefined, info); else openChat() }}
          onSend={(text) => { wakeIfTonight(info); if (sendText(seat, text)) { nightSent(info); setTelling(null) } }}
        />
      ) : null}
    </div>
  )
}

/** 给间谍、寡妇看魔典：发错人就全漏了，先确认一次 */
function confirmGrimoire(seat: number, info: OrderInfo) {
  showAlert({
    title: t('把魔典发给 {n}号 {name}？', { n: seat + 1, name: info.characterName }),
    message: t('对方将看到当前魔典全部内容（含角色、生死、标记与伪装）。如需调整请先修改魔典。天亮后自动收回。'),
    buttons: [
      { label: t('取消'), role: 'cancel' },
      { label: t('发魔典'), action: () => { wakeIfTonight(info); sendGrimoire(seat) } },
    ],
  })
}

/** 预先写好的信息：每个人一条，说书人可以改，改完再发 */
function DraftSheet({ draft, info, onClose }: { draft: Draft; info: OrderInfo; onClose: () => void }) {
  const compact = useCompact()
  const [texts, setTexts] = useState(() => draft.items.map((x) => x.text))
  const players = useGame((s) => s.playersAssignedCharacters)
  const states = useGame((s) => s.playersStates)
  // 有一行写到冒号就没了（比如疯子的伪装还没填），填好或者整条清空才能发
  const blank = texts.map((x) => !!x.trim() && hasBlankLine(x.trim()))
  const noBluffs = texts.some((x) => x.includes(NO_BLUFFS))
  const ready = texts.some((x) => x.trim()) && !blank.some(Boolean) && !noBluffs
  const bluffs = useGame((s) => s.notPresentedGoodCharacters).filter((c) => c.name)
  // 打开时还没选伪装的，选的那一栏一直留着（选错了能改）
  const [picking] = useState(draft.kind === 'demon' && noBluffs)
  // 选好、换了伪装：正文里那一行跟着换
  const line = bluffLine(bluffs)
  const written = useRef(line)
  useEffect(() => {
    const before = written.current
    if (before === line) return
    written.current = line
    setTexts((v) => v.map((x) => x.split('\n').map((l) => (l === before ? line : l)).join('\n')))
  }, [line])
  const send = () => {
    const items = draft.items.map((x, i) => ({ seat: x.seat, text: texts[i].trim() })).filter((x) => x.text)
    // 发了就算唤醒了这一行，和“让他选”一样；记录里“被唤醒”排在“发给几号”前面
    wakeIfTonight(info)
    if (sendTexts(items, draft.kind)) onClose()
  }
  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 600px)" height="min(calc(100vh - 48px), 720px)">
      <div
        data-tour="draft.sheet"
        onPointerDown={(e) => e.stopPropagation()}
        style={{ flex: 1, minHeight: 0, padding: compact ? '12px 16px 0' : '28px 28px 0', display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <STPageHeader title={draft.title} onClose={onClose} closeLabel={t('取消')} />
        <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {draft.notes.map((n) => (
            <div key={n} style={{ ...rounded(15, 700), lineHeight: 1.4, color: 'var(--warningRed)' }}>{n}</div>
          ))}
          {picking ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
              <span style={rounded(15, 800)}>{t('恶魔伪装')}</span>
              <Bluffs />
            </div>
          ) : null}
          <div style={{ ...rounded(14, 600), opacity: 0.65 }}>{t('已按场上情况写好，可以修改。清空的那条不发。')}</div>
          {draft.items.map((x, i) => (
            <div key={x.seat} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={rounded(16, 900)}>
                {t('{who} 会看到', { who: `${t('{n}号', { n: x.seat + 1 })}${players[x.seat]?.name ? ` ${players[x.seat].name}` : ''}${seatIs(players[x.seat], states[x.seat], '疯子') ? t('（疯子）') : ''}` })}
              </div>
              <PlainTextArea
                value={texts[i]}
                onChange={(text) => setTexts((v) => v.map((x, j) => (j === i ? text : x)))}
                maxLength={2000}
                style={{
                  ...rounded(17, 700), width: '100%', padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)',
                  background: 'var(--paper)', color: 'var(--ink)', lineHeight: 1.4, outline: 'none', minHeight: '6.2em', flexShrink: 0,
                }}
              />
              {texts[i].includes(NO_BLUFFS) ? <div style={{ ...rounded(14, 700), color: 'var(--warningRed)' }}>{t('请先选择恶魔伪装后再发送')}</div> : null}
              {blank[i] ? <div style={{ ...rounded(14, 700), color: 'var(--warningRed)' }}>{t('存在未填完的行，请补全或清空后再发送。')}</div> : null}
            </div>
          ))}
        </div>
        <div style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <STChoice selected disabled={!ready} onClick={send} style={{ width: '100%' }}>
            <span style={rounded(18, 900)}>{t('发送')}</span>
          </STChoice>
        </div>
      </div>
    </Sheet>
  )
}
