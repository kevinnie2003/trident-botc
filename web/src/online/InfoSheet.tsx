// 给玩家发夜里的信息：这个角色该得知什么，句子已经写好，只填空（net/duty.ts 的模板）。按魔典算得出来的先填上，说书人可以改。
// 醉酒中毒、涡流在场时不填，真实的写在旁边，免得顺手把真的发出去
import { useState } from 'react'
import { game, useGame } from '../game/store'
import { falseInfo, trueInfo, type Filled } from '../game/infoTruth'
import { tonight } from '../game/nightOrder'
import { isBlank, readTemplate, type Piece, type Slot } from '../net/duty'
import { CHOOSE_TEAMS, chooseTeamLabel } from '../net/choose'
import { CachedImage } from '../ui/CachedImage'
import { PlainTextArea } from '../ui/PlainTextArea'
import { Sheet } from '../ui/Sheet'
import { useCompact } from '../ui/compact'
import { rounded, STChoice, STPageHeader } from '../ui/kit'
import { teamInk } from '../game/teams'
import { ShowBigText } from './ShowBigText'
import { t } from '../i18n'

export interface InfoKnown { me: number; picked?: readonly number[]; roles?: readonly string[] }

const no = (i: number) => t('{n}号', { n: i + 1 })
const shown = (s: Slot, v: Filled | undefined): string => (v?.length ? v.map((x) => (typeof x === 'number' && s.k === 'seat' ? no(x) : `${x}`)).join(t('、')) : '')
const emptyName = (s: Slot): string => s.k === 'seat' ? t('玩家') : s.k === 'number' ? t('数字') : s.k === 'text' ? t('内容')
  : s.k === 'pick' ? s.options.join('/') : s.teams?.length === 1 ? chooseTeamLabel(s.teams[0]) : s.teams ? (s.teams.includes('townsfolk') ? t('善良角色') : t('邪恶角色')) : t('角色')
function sentence(pieces: readonly Piece[], values: readonly (Filled | undefined)[]): string {
  let at = 0
  return pieces.map((p) => (isBlank(p) ? shown(p.slot, values[at++]) : p)).join('')
}
/** 算好的真实信息；能不能直接填上看 fake */
function start(known: InfoKnown, text: string) {
  const s = game(), { died, today } = tonight(s.allLogs)
  const table = { seats: s.playersAssignedCharacters, states: s.playersStates, alive: s.playersIsAlive, died, today, logs: s.allLogs, picks: known.picked || known.roles ? { seats: known.picked ?? [], roles: known.roles ?? [] } : undefined }
  const pieces = readTemplate(text, known)
  return { pieces, truth: trueInfo(known.me, pieces, table), fake: falseInfo(known.me, table) }
}

export function InfoSheet({ title, templates, known, onSend, onType, onClose }: {
  title: string; templates: readonly string[]; known: InfoKnown
  /** 不给就是没开房间、还没入座：只能全屏给他看 */
  onSend?: (text: string) => void
  /** 改成自己打字 */
  onType?: (text: string) => void
  onClose: () => void
}) {
  const compact = useCompact()
  const [which, setWhich] = useState(0)
  const [{ pieces, truth, fake }, setBase] = useState(() => start(known, templates[0]))
  const [values, setValues] = useState<(Filled | undefined)[]>(() => (fake ? truth.map(() => undefined) : truth))
  const slots = pieces.filter(isBlank).map((p) => p.slot)
  const firstEmpty = (v: readonly (Filled | undefined)[]) => v.findIndex((x) => !x?.length)
  const [at, setAt] = useState(() => Math.max(0, firstEmpty(values)))
  const [showing, setShowing] = useState(false)
  const choose = (i: number) => {
    const next = start(known, templates[i]), v = next.fake ? next.truth.map(() => undefined) : next.truth
    setWhich(i); setBase(next); setValues(v); setAt(Math.max(0, firstEmpty(v)))
  }
  const put = (v: Filled | undefined, stay = false) => {
    const next = values.map((x, i) => (i === at ? v : x))
    setValues(next)
    const empty = firstEmpty(next)
    if (!stay && empty >= 0) setAt(empty)
  }
  const text = sentence(pieces, values), ready = slots.every((_, i) => !!values[i]?.length)
  const known_ = truth.length > 0 && truth.every((x) => x?.length)
  const note = fake ? (known_ ? t('{why}，真实信息是：{text}', { why: fake, text: sentence(pieces, truth) }) : t('{why}，信息可能是假的', { why: fake })) : truth.some((x) => x?.length) ? t('已按魔典填写') : ''
  let index = -1
  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 560px)" height="min(calc(100vh - 48px), 720px)">
      <div data-tour="info.sheet" onPointerDown={(e) => e.stopPropagation()} style={{ flex: 1, minHeight: 0, padding: compact ? '12px 16px 0' : '28px 28px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <STPageHeader title={title} onClose={onClose} closeLabel={t('取消')} />
        {templates.length > 1 ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {templates.map((x, i) => <STChoice key={x} selected={which === i} onClick={() => choose(i)} style={{ padding: '6px 12px', borderRadius: 999 }}><span style={rounded(14, 800)}>{readTemplate(x).map((p) => (isBlank(p) ? emptyName(p.slot) : p)).join('')}</span></STChoice>)}
          </div>
        ) : null}
        <div style={{ background: 'var(--panel2)', borderRadius: 18, padding: '18px 14px', textAlign: 'center', ...rounded(text.length > 40 ? 19 : 24, 900), lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {pieces.map((p, i) => {
            if (!isBlank(p)) return <span key={i}>{p}</span>
            const mine = ++index, v = shown(p.slot, values[mine]), on = mine === at
            return (
              <button key={i} aria-pressed={on} onClick={() => setAt(mine)} style={{
                ...rounded(text.length > 40 ? 18 : 22, 900), display: 'inline-block', margin: '0 3px', padding: '2px 10px', borderRadius: 10, lineHeight: 1.35, whiteSpace: 'pre-wrap', maxWidth: '100%',
                background: on ? 'var(--ink)' : 'var(--paper)', color: on ? 'var(--paper)' : v ? 'var(--ink)' : 'var(--muted)',
              }}>{v || emptyName(p.slot)}</button>
            )
          })}
        </div>
        {note ? <div style={{ ...rounded(14, 700), marginTop: -4, textAlign: 'center', lineHeight: 1.35, color: fake ? 'var(--warningRed)' : 'var(--muted)' }}>{note}</div> : null}
        <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: 6 }}>
          {slots[at] ? <Fill key={`${which}-${at}`} slot={slots[at]} value={values[at]} me={known.me} onPut={put} /> : null}
        </div>
        <div style={{ display: 'flex', gap: 8, paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          {onType ? <STChoice selected={false} onClick={() => onType(ready ? text : '')}><span style={rounded(16, 900)}>{t('打字')}</span></STChoice> : null}
          <STChoice selected={!onSend} disabled={!ready} onClick={() => setShowing(true)} style={onSend ? undefined : { flex: 1 }}><span style={rounded(16, 900)}>{t('展示')}</span></STChoice>
          {onSend ? <STChoice selected disabled={!ready} onClick={() => onSend(text)} style={{ flex: 1, padding: '11px 14px' }}><span style={rounded(18, 900)}>{t('发送')}</span></STChoice> : null}
        </div>
      </div>
      {showing ? <ShowBigText text={text} onClose={() => setShowing(false)} /> : null}
    </Sheet>
  )
}

const cell = (on: boolean): React.CSSProperties => ({
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, minWidth: 0, borderRadius: 14, padding: '6px 4px',
  background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)',
})
const small: React.CSSProperties = { ...rounded(12.5, 700), maxWidth: '100%', lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere' }

/** 正在填的那个空能填什么 */
function Fill({ slot, value, me, onPut }: { slot: Slot; value: Filled | undefined; me: number; onPut: (v: Filled | undefined, stay?: boolean) => void }) {
  const players = useGame((s) => s.playersAssignedCharacters)
  const playable = useGame((s) => s.playableCharacters)
  const alive = useGame((s) => s.playersIsAlive)
  const now = value ?? [], many = slot.k !== 'pick' && !!slot.many, none = t('没有')
  const toggle = (x: string | number) => {
    if (!many) { onPut([x]); return }
    const kept = now.filter((y) => y !== none)
    onPut(kept.includes(x) ? kept.filter((y) => y !== x) : [...kept, x], true)
  }
  const nobody = many ? <button onClick={() => onPut([none], true)} style={{ ...cell(now[0] === none), ...rounded(16, 800), padding: '9px 16px', marginBottom: 10 }}>{none}</button> : null
  if (slot.k === 'pick' || slot.k === 'number') {
    const list: (string | number)[] = slot.k === 'pick' ? slot.options : Array.from({ length: 11 }, (_, i) => i)
    return (
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slot.k === 'number' ? 6 : list.length === 3 ? 3 : 2}, 1fr)`, gap: 8 }}>
        {list.map((x) => <button key={x} aria-pressed={now.includes(x)} onClick={() => toggle(x)} style={{ ...cell(now.includes(x)), ...rounded(20, 900), minHeight: 54 }}>{x}</button>)}
      </div>
    )
  }
  if (slot.k === 'text') return <PlainTextArea value={`${now[0] ?? ''}`} onChange={(v) => onPut(v.trim() ? [v] : undefined, true)} maxLength={300} placeholder={t('输入内容')} style={{ ...rounded(17, 700), padding: '12px 14px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--paper)', color: 'var(--ink)', lineHeight: 1.4, minHeight: 110 }} />
  if (slot.k === 'seat') {
    return (
      <>
        {nobody}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 8 }}>
          {players.map((c, i) => (
            <button key={i} aria-pressed={now.includes(i)} onClick={() => toggle(i)} style={{ ...cell(now.includes(i)), minHeight: 62, ...(alive[i] === false ? { color: now.includes(i) ? 'var(--paper)' : 'var(--muted)' } : {}) }}>
              <span style={rounded(20, 900)}>{i + 1}</span>
              <span style={small}>{i === me ? t('他自己') : c.name}{alive[i] === false ? t('（死）') : ''}</span>
            </button>
          ))}
        </div>
      </>
    )
  }
  const seatOf = new Map<string, number>()
  players.forEach((c, i) => { if (c.name && !seatOf.has(c.name)) seatOf.set(c.name, i) })
  const list = [...new Map([...playable, ...players].filter((c) => c.name).map((c) => [c.name, c])).values()]
  return (
    <>
      {nobody}
      {CHOOSE_TEAMS.filter((x) => !slot.teams || slot.teams.includes(x)).map((team) => {
        const group = list.filter((c) => c.team === team)
        return group.length ? (
          <div key={team} style={{ marginBottom: 12 }}>
            <div style={{ ...rounded(14, 900), color: teamInk(team), marginBottom: 6 }}>{chooseTeamLabel(team)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 8 }}>
              {group.map((c) => {
                const on = now.includes(c.name), seat = seatOf.get(c.name)
                return (
                  <button key={c.name} aria-pressed={on} onClick={() => toggle(c.name)} style={{ ...cell(on), minHeight: 84 }}>
                    {c.imageURL ? <CachedImage url={c.imageURL} size={40} disc /> : null}
                    <span style={{ ...small, ...rounded(13, 800) }}>{c.name}</span>
                    {seat === undefined ? null : <span style={{ ...small, fontSize: 11.5, color: on ? 'var(--paper)' : 'var(--muted)' }}>{no(seat)}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null
      })}
    </>
  )
}
